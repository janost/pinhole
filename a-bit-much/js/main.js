import { context, target, perspective, lookAt, mul, clamp } from './gl.js';
import { Train, STEP } from './plumage.js';
import { Bird } from './birds.js';
import { Garden } from './garden.js';
import { Heavens, Sparks } from './heavens.js';
import { Post } from './post.js';
import { Story } from './acts.js';
import { Sound } from './sound.js';
import { UI } from './ui.js';

const canvas = document.getElementById('c'), gl = context(canvas);
if (!gl) { document.getElementById('sorry').hidden = false; throw new Error('WebGL2 with float targets is required'); }
canvas.addEventListener('webglcontextlost', e => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => location.reload());
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;

const s = {
  t: 0,
  // the fan
  raise: 0, spread: 0, arc: .6, rows: 7, flow: 0, flowing: 0, lids: 0, wind: 1, flutter: 0, bloomAmt: 0, spinAmt: 0, waveAmt: 0, hue: 0,
  // the light
  gain: 1, amb: [.10, .12, .16], key: [1.5, 1.35, 1.1], rim: [.10, .10, .13], light: [0, 1, 2.6], glow: .07, wide: .9, exposure: 1.15, fade: 1, vignette: .45,
  glowCol: [0, 0, 0], shine: 0,
  // the garden
  dark: 0, lift: 1, lamp: .16, grass: 1,
  // the camera
  eye: [0, .62, 4.9], at: [0, .72, 0], fov: .4, shake: 0,
  heavens: 0, travel: 0, look: null, dive: null, mirror: 0,
};
const train = new Train(gl, phone ? .7 : 1), cock = new Bird(gl, 'cock'), hen = new Bird(gl, 'hen'), garden = new Garden(gl), heavens = new Heavens(gl, phone ? 900 : 2200), sparks = new Sparks(gl, 4000), post = new Post(gl);
s.cock = cock; s.hen = hen;
const him = target(gl, 512, 512, { mips: true, format: gl.RGBA16F, base: gl.RGBA });
const HUB = [0, .375, -.17];

/* ── size and quality ── */
let scene, W = 0, H = 0, scale = 1;
function size() {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
  // start from about two megapixels, then let the frame rate decide
  const want = Math.min(dpr, Math.sqrt(2.3e6 / Math.max(1, w * h))) * scale;
  const nw = Math.max(2, Math.round(w * want)), nh = Math.max(2, Math.round(h * want));
  if (nw === W && nh === H) return;
  W = canvas.width = nw; H = canvas.height = nh;
  scene?.free(); scene = target(gl, W, H); post.size(W, H); garden.size(W, H);
}
size();
addEventListener('resize', size);

/* ── pointer: where it is on the plane of the fan ── */
const ptr = { x: .25, y: .35, inside: false, lx: .25, ly: .35 };   // lx, ly lag behind
for (const type of ['pointermove', 'pointerdown']) addEventListener(type, e => { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = 1 - e.clientY / innerHeight * 2; ptr.inside = true; });

function camera(eye, at, fov, res, roll = 0) {
  const aspect = res[0] / res[1], tan = Math.tan(fov / 2) * Math.max(1, 1.16 / aspect);
  const P = perspective(Math.atan(tan) * 2, aspect, .0005 + .02 * Math.min(1, Math.hypot(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2])), 400);
  const V = lookAt(eye, at, [Math.sin(roll), Math.cos(roll), 0]);
  return { vp: mul(P, V), eye, res, focal: P[5], tan: [tan * aspect, tan], right: [V[0], V[4], V[8]], up: [V[1], V[5], V[9]], back: [V[2], V[6], V[10]] };
}

const story = new Story(s, { back: v => garden.drawBack(v, s, scene), train, cock, hen, sparks, HUB });

/* ── sound starts with the first thing she says ── */
let loud = true;
function wake() {
  if (!story.sound) try { story.sound = new Sound(); } catch { return; }
  const { c } = story.sound; if (c.state !== 'running' && !document.hidden) c.resume();
}
story.ui = new UI({
  wake, say: () => story.say(), again: () => story.again(),
  mute: () => { loud = !loud; if (story.sound) { const { out, c } = story.sound; out.gain.setTargetAtTime(loud ? .9 : 0, c.currentTime, .05); } return loud; },
});
document.addEventListener('visibilitychange', () => { const c = story.sound?.c; if (c) document.hidden ? c.suspend() : c.resume(); });
addEventListener('resize', () => story.place());

const model = b => ({ pos: b.pose.pos, yaw: b.pose.yaw, scale: b.pose.scale, hub: HUB });

let brushAng = 0, brushR = 0, lastNote = 0;
function brush(dt, view) {
  const p = ptr;
  p.lx += (p.x - p.lx) * Math.min(1, dt * 9); p.ly += (p.y - p.ly) * Math.min(1, dt * 9);
  // where the ray through the pointer meets the plane he displays in
  const d = [0, 1, 2].map(k => view.right[k] * p.x * view.tan[0] + view.up[k] * p.y * view.tan[1] - view.back[k]);
  const c = s.dive?.child ?? { pos: cock.pose.pos, scale: cock.pose.scale };
  const pz = c.pos[2] + HUB[2] * c.scale, k = (pz - view.eye[2]) / Math.min(d[2], -1e-4), x = view.eye[0] + d[0] * k, y = view.eye[1] + d[1] * k;
  s.look = p.inside ? [x, y] : [hen.head?.[0] ?? 0, hen.head?.[1] ?? 0];
  const rx = (x - c.pos[0]) / c.scale - HUB[0], ry = (y - c.pos[1]) / c.scale - HUB[1], r = Math.hypot(rx, ry), a = Math.atan2(rx, ry);
  let da = a - brushAng; if (Math.abs(da) > 1.5) da = 0; const dr = Math.abs(r - brushR) < 1 ? r - brushR : 0;
  if (p.inside && s.spread > .5 && dt > 0) {
    const reach = .11 + .02 * r;
    for (const f of train.feathers) {
      if (f.on <= 0 || f.loose || f.len < r * .85) continue;
      const w = Math.abs(f.ang - a) * r, h = f.len - r;
      if (w > reach * 2.4) continue;
      const g = Math.exp(-w * w / (reach * reach)) * Math.exp(-h * 1.1);
      f.vx += clamp(da * r, -.12, .12) * g * 46; f.vz -= clamp(Math.abs(da * r) + Math.abs(dr), 0, .12) * g * 26;
      f.glow = Math.min(1.2, f.glow + g * clamp(Math.abs(da * r) + Math.abs(dr), 0, .1) * (Math.abs(h) < .12 * Math.max(1, f.len) ? 9 : 2));
    }
    // a feather is as good as a string
    const i0 = Math.floor(brushAng / .0873 + .5), i1 = Math.floor(a / .0873 + .5);
    if (i0 !== i1 && r > .25 && r < rim() && Math.abs(a) < s.arc * Math.PI && s.t - lastNote > .035) { lastNote = s.t; story.sound?.pluck(i1, clamp(r), clamp(Math.abs(da) * 6, .15, 1)); }
  }
  brushAng = a; brushR = r;
}
const rim = () => STEP ** (s.rows - 7) * 1.15;

/** Moves everything on by dt seconds. */
function step(dt) {
  s.t += dt;
  story.step(dt);
  story.sound?.tick(Math.max(0, 1 - s.dark * 1.5) * (story.act === 3 ? .4 : 1));
  s.flow += s.flowing * dt; s.travel += (s.warp ?? 0) * s.heavens * dt * 9;
  if (story.orbit) { const o = story.orbit, a = s.t * .23; s.eye = [Math.sin(a) * 9 * o, .4 + Math.sin(a * .7) * 5 * o, 21 - 5 * o]; s.roll = Math.sin(a * .5) * .25 * o; }
  train.update(dt, s);
  view = camera(eyeNow(), s.at, s.fov, [W, H], s.roll);
  brush(dt, view);
}
const eyeNow = () => [s.eye[0] + ptr.lx * .12 * s.par + Math.sin(s.t * 31) * s.shake, s.eye[1] + ptr.ly * .06 * s.par + Math.sin(s.t * 37 + 1) * s.shake, s.eye[2]];
let view = camera(s.eye, s.at, s.fov, [W, H]);

function lights(m) {
  // the light is wherever the pointer is, a little in front of him
  const c = m.pos, k = m.scale, R = Math.max(1, STEP ** (s.rows - 7) * .7);
  s.light = [c[0] + (ptr.lx * 2.6) * k * R, c[1] + (.9 + ptr.ly * 1.5) * k * R, c[2] + 2.5 * k * R];
}

/** The bird and his fan at m, for any scene. */
function drawHim(v, m, opt = {}) {
  if (opt.fade < .004) return;
  lights(m);
  const save = { ...cock.pose };
  Object.assign(cock.pose, { pos: m.pos, yaw: m.yaw, scale: m.scale });
  s.birdFade = opt.fade ?? 1;
  train.draw(v, s, m, opt);
  cock.update(s.t, v.eye); cock.draw(v, s);
  Object.assign(cock.pose, save); s.birdFade = 1;
}

function draw() {
  train.drawn = [0, 0, 0, 0];
  const m = model(cock);
  if (s.heavens > .003 && (frames++ % 3 === 0)) portrait();
  gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo); gl.viewport(0, 0, W, H);
  if (s.dive) story.drawDive(gl, view, drawHim);
  else {
    if (s.dark < .999) garden.drawBack(view, s, scene); else { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    if (s.heavens > .003) heavens.draw(view, him.tex, s.travel, s.heavens, s.t);
    const g = s.grass * (1 - s.dark), cz = cock.pose.pos[2], hz = hen.pose.pos[2];
    if (g > .01) garden.drawGrass(view, s, -9, cz, g);
    if (s.mirror > .003) drawHim(reflection(view), m, { floor: 0, sink: .75, fade: .42 * s.mirror });
    drawHim(view, m, { floor: s.dark < .5 || s.mirror > .5 ? 0 : undefined, hue: story.hue, glow: story.glow });
    story.drawSparks();
    garden.drawGrass(view, s, cz, hz, g);
    if (s.dark < .5) { hen.update(s.t, view.eye); hen.draw(view, s); }
    garden.drawGrass(view, s, hz, 9, g);
  }
  sparks.draw(view);
  post.run(scene, s, W, H);
}
let frames = 0;

/** The same view from under the floor, for when the floor is black glass. */
const reflection = v => ({ ...v, vp: mul(v.vp, new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])), eye: [v.eye[0], -v.eye[1], v.eye[2]], back: [v.back[0], -v.back[1], v.back[2]] });

/** One picture of him on nothing, small, for the sky to be full of. */
function portrait() {
  gl.bindFramebuffer(gl.FRAMEBUFFER, him.fbo); gl.viewport(0, 0, 512, 512); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  const keep = { rows: s.rows, flow: s.flow, arc: s.arc, bloom: s.bloom, spin: s.spin, look: s.look };
  Object.assign(s, { rows: 7, flow: 0, arc: 1.05, bloom: null, spin: null, look: null });
  const feathers = train.feathers.map(f => [f.len, f.on, f.kind, f.ke]);
  train.update(0, s);
  drawHim(camera([0, .375, 6.6], [0, .375, 0], .4, [512, 512]), { pos: [0, 0, 0], yaw: 0, scale: 1, hub: HUB });
  Object.assign(s, keep); train.feathers.forEach((f, i) => { [f.len, f.on, f.kind, f.ke] = feathers[i]; });
  gl.bindTexture(gl.TEXTURE_2D, him.tex); gl.generateMipmap(gl.TEXTURE_2D);
}

/* ── clock, with a governor on the resolution ── */
let last = 0, slow = 0, fast = 0, best = 1.02;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000; last = now;
  if (raw > .5) return;                       // back from another tab
  if (raw > 1 / 42) { slow++; fast = 0; } else { slow = Math.max(0, slow - .34); fast++; }
  if (slow > 40 && scale > .45) { best = Math.min(best, scale) * .99; scale *= .85; slow = 0; size(); }
  else if (fast > 700 && scale / .85 <= best + .001) { scale /= .85; fast = 0; size(); }   // it may only have been a hiccup
  step(Math.min(raw, .05)); draw();
  canvas.classList.add('on');
}

/** Draws one of everything where nobody can see it, so the shaders are ready before they are needed. */
function rehearse() {
  size(); step(0); portrait();
  gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo); gl.viewport(0, 0, W, H);
  heavens.draw(view, him.tex, 0, .01, 0); sparks.put(0, 0, 0, .01, 0, 0, 0, 0); sparks.draw(view);
  draw();
}
rehearse(); requestAnimationFrame(frame);
