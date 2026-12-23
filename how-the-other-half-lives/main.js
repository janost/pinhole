import { gl, start } from './gl.js';
import { World } from './render.js';
import { score } from './score.js';
import { LENGTH, shapeAt, sunAt, sunColour, square, afar, above, blend, dive, follow, ss, mix, TOWNS, flockAt } from './story.js';

const $ = s => document.querySelector(s), canvas = $('#c'), title = $('h1'), say = $('#say'), bar = $('#bar'), go = $('#go'), how = $('#how'), views = [...document.querySelectorAll('[data-from]')];
const debug = location.search.includes('debug'), small = Math.min(innerWidth, innerHeight) < 600;

/* ───────────── what is said ─────────────
   [from, until, words, which half is talking]. Times are seconds into each part. */
const OUT = 'out', IN = 'in';
const SAID = {
  intro: [
    [8.5, 13, 'Outside, it has always been midnight.', OUT],
    [15, 20, 'There is a well in the square, with a light at the bottom.', OUT],
    [20.7, 25, 'They haul it up in buckets, to see by.', OUT],
    [25.7, 30, 'There is also a sundial. It has never said anything.', OUT],
    [40, 44, 'Inside, it has always been noon.', IN],
    [44.7, 49.5, 'There is a well in the square, with the dark at the bottom.', IN],
    [50.2, 54.5, 'They haul it up in buckets, to sleep in.', IN],
    [55.2, 60, 'There are also lamp-posts. Nobody knows what they are for.', IN],
    [60.7, 67, 'They are the same wells. The two halves have never met.', IN],
  ],
  turn: [
    [2.5, 8.5, 'A sphere can be turned inside out without tearing it, and without one crease.', IN],
    [9.2, 14.5, 'This was proved in 1957. It was not proved with people living on it.', IN],
    [15.2, 20.5, 'The ground is allowed to pass through the ground. That is the only liberty taken.', IN],
    [22.5, 27.5, 'There has always been a light at the bottom of the well.', OUT],
    [34, 37, 'The sundial goes off.', OUT],
    [37.7, 41.5, 'Nobody had ever told them about colour.', OUT],
    [42, 46.5, 'For a moment, the two squares are the same square.', OUT],
    [47, 52, 'One half says good morning. The other half says good night.', IN],
    [53.5, 57.5, 'The sun goes down the other well.', IN],
    [59.5, 64, 'So that is what the lamp-posts are for.', IN],
    [71, 76, 'The rest is just straightening it out.', IN],
    [96, 102, 'Nobody has been creased.', IN],
  ],
  outro: [
    [3, 10, 'They had always supposed the dark would be empty.', OUT],
    [24, 28, 'Inside, it is noon.', IN],
    [28.7, 33.5, 'There is a well in the square, with the dark at the bottom.', IN],
    [34.2, 40, 'They have started hauling it up in buckets.', IN],
  ],
  back: [
    [54, 58, 'They had only just got used to the stars.', OUT],
    [47.5, 52, 'One half says good night. The other half says good morning.', IN],
    [25, 30, 'The sundial has nothing further to say.', OUT],
  ],
  home: [
    [2, 7, 'Outside, it is midnight again.', OUT],
    [7.7, 14, 'They know about green now.', OUT],
  ],
};

/* ───────────── state ─────────────
   part is where in the story we are and t how long we have been there; x is how far the turning has got, in seconds.
   from and mixT carry the camera out of its last view; climb takes it back up a well, 1 at the bottom. */
const S = { part: 'intro', t: 0, x: 0, dir: 1, playing: true, view: 'follow', time: 0, cam: null, from: null, mixT: 1, mixLen: 1, look: [0, 0], lookT: 0, zoom: 1, climb: 0 };

const done = () => S.x >= LENGTH;
function camera() {
  const k = shapeAt(S.x), [ly, lp] = S.look, wide = Math.max(1, 1.12 / (innerWidth / innerHeight)), far = (az, el, D) => afar(az - ly * 1.4, Math.min(1.35, Math.max(-1.35, el + lp * 1.2)), D * S.zoom * Math.min(1.75, wide));
  const near = c => ({ ...c, yaw: c.yaw + ly, pitch: Math.min(1.45, Math.max(-1.5, c.pitch + lp)) });
  const N = near(square(TOWNS.night, k, { up: done() ? .10 : -.06 })), D = near(square(TOWNS.noon, k, { back: .27, high: .088, up: done() ? -.05 : .10 }));
  if (S.view === 'night') return N;
  if (S.view === 'noon') return D;
  const spin = S.time * .035;
  if (S.view === 'afar') return far(1.15 + spin, .42, 3.6);
  const t = S.t;
  if (S.part === 'intro') {
    if (t < 15) { const a = far(1.9 + t * .05, .30 + .14 * ss(0, 14, t), mix(5.5, 3.3, ss(1, 13, t))); a.pitch -= .06 * (1 - ss(6, 10, t)); return t < 9 ? a : blend(a, N, ss(9, 15.5, t), [N.eye[0] * 2.2, N.eye[1] + .3, 1.9]); }
    if (t < 31) return { ...N, eye: [N.eye[0] * mix(1.05, .97, ss(15, 31, t)), N.eye[1], N.eye[2]] };
    return dive(N, D, ss(31, 41, t) * .5 + .5 * Math.min(1, Math.max(0, (t - 31) / 10)));
  }
  if (S.part === 'outro') {
    if (t < 13) return far(1.15 + .028 * LENGTH + .012 * S.time, .34 + .15 * ss(4, 12, t), mix(3.9, 3.3, ss(0, 10, t)));
    if (t < 17) return blend(far(1.15 + .028 * LENGTH + .012 * S.time, .49, 3.3), D, ss(13, 17, t), [D.eye[0] * 2.2, D.eye[1] * 2.2, 1.9]);
    return dive(D, N, Math.min(1, (t - 17) / 9) * .5 + .5 * ss(17, 26, t));
  }
  if (S.part === 'home') return far(1.15 + .012 * S.time, .42, 3.7);
  if (S.climb > 0) return done() ? dive(D, N, S.climb) : dive(N, D, S.climb);
  return follow(S.x, S.dir > 0, S.time, { near, far });
}
// Change where the camera is going without a jump.
function ease(len = 2.6) { S.from = S.cam; S.mixT = 0; S.mixLen = len; }

function set(part) { S.part = part; S.t = 0; }
function turn(dir) {
  // whoever is standing inside goes up the well first
  const inside = S.view === 'follow' && (S.x <= 0 || done()) && Math.hypot(...S.cam.eye) < .97;
  S.dir = dir; S.playing = true; S.climb = inside ? 1 : 0; S.wait = inside ? 0 : 2.2;
  if (!inside && S.view === 'follow') ease(dir > 0 ? 5 : 3);
  if (S.part !== 'turn') set('turn');
  bar.classList.add('on'); title.classList.remove('on');
}
function press() {
  if (S.part === 'turn' && S.playing) S.playing = false;
  else if (S.part === 'turn' && S.x > 0 && !done()) S.playing = true;
  else turn(done() ? -1 : 1);
}
function look(from) { if (S.view !== from) { ease(); S.view = from; S.look = [0, 0]; S.zoom = 1; } }

go.onclick = press;
for (const b of views) b.onclick = () => look(b.dataset.from);
how.oninput = () => { if (S.part !== 'turn') { ease(3); set('turn'); S.dir = S.x >= LENGTH ? -1 : 1; } S.playing = false; S.climb = 0; S.goal = how.value / 1000 * LENGTH; title.classList.remove('on'); };
addEventListener('keydown', e => { if (e.key === ' ' && e.target === document.body) { e.preventDefault(); press(); } });

/* ── looking about ── */
const fingers = new Map(); let pinch = 0;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; });
canvas.addEventListener('pointermove', e => {
  const p = fingers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p[0], dy = e.clientY - p[1];
  p[0] = e.clientX; p[1] = e.clientY;
  if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; }
  const k = 1.9 / Math.max(500, innerHeight);
  S.look[0] += dx * k; S.look[1] = Math.min(1.5, Math.max(-1.5, S.look[1] + dy * k)); S.lookT = 0;
});
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { fingers.delete(e.pointerId); pinch = 0; });
const zoom = f => { S.zoom = Math.min(2, Math.max(.42, S.zoom * f)); S.lookT = 0; };
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0011)); }, { passive: false });

/* ───────────── one moment ───────────── */
let line = '';
function words() {
  const list = SAID[S.part === 'turn' ? (S.dir > 0 ? 'turn' : 'back') : S.part] ?? [], t = S.part === 'turn' ? S.x : S.t, l = S.view === 'follow' || S.part === 'turn' ? list.find(([a, b]) => t >= a && t < b) : null;
  const w = l?.[2] ?? '';
  if (w !== line) { line = w; say.classList.toggle('on', !!w); if (w) { say.textContent = w; say.classList.toggle('out', l[3] === OUT); } }
  title.classList.toggle('on', S.part === 'intro' && S.t > .8 && S.t < 7);
  if (S.t > 5) bar.classList.add('on');
  const label = S.part === 'turn' ? (S.playing ? 'Hold it there' : S.x > 0 && S.x < LENGTH ? 'Carry on' : S.x > 0 ? 'Turn it back' : 'Turn it inside out') : done() ? 'Turn it back' : 'Turn it inside out';
  if (go.textContent !== label) go.textContent = label;
  go.classList.toggle('now', (S.part === 'intro' && S.t > 60) || (S.part === 'outro' && S.t > 40));
  const v = String(Math.round(S.x / LENGTH * 1000));
  if (S.goal == null && how.value !== v) how.value = v;
  how.style.setProperty('--at', S.x / LENGTH * 100 + '%');
  for (const b of views) b.setAttribute('aria-pressed', b.dataset.from === S.view);
}

function step(dt) {
  S.time += dt; S.t += dt;
  if (S.part === 'turn') {
    if (S.goal != null) { S.x += (S.goal - S.x) * (1 - Math.exp(-dt * 7)); if (Math.abs(S.goal - S.x) < .02) { S.x = S.goal; S.goal = null; if (done()) { set('outro'); ease(3); } } }
    else if (S.playing) {
      if (S.climb > 0) { S.climb = Math.max(0, S.climb - dt / 7); if (!S.climb && S.dir < 0) ease(3); }
      else if (S.wait > 0) S.wait -= dt;
      else S.x = Math.min(LENGTH, Math.max(0, S.x + dt * S.dir));
      if (S.dir > 0 && S.x >= LENGTH) { set('outro'); ease(3); }
      if (S.dir < 0 && S.x <= 0) { set('home'); ease(3); }
    }
  }
  // let go of the view and it drifts back
  S.lookT += dt;
  if (!fingers.size && S.view !== 'afar' && S.lookT > 5) { const k = Math.exp(-dt * .5); S.look[0] *= k; S.look[1] *= k; S.zoom = 1 + (S.zoom - 1) * k; }
  let c = camera();
  if (S.mixT < 1 && S.from) { S.mixT = Math.min(1, S.mixT + dt / S.mixLen); const n = S.from.near > c.near ? S.from : c; c = blend(S.from, c, ss(0, 1, S.mixT), Math.abs(S.from.near - c.near) > .5 ? above(n) : null); }
  S.cam = c;
  return c;
}

function frame(c, dt) {
  const k = shapeAt(S.x), r = Math.hypot(...c.eye), a = canvas.width / canvas.height;
  const dir = [Math.cos(c.pitch) * Math.cos(c.yaw), Math.cos(c.pitch) * Math.sin(c.yaw), Math.sin(c.pitch)], up = [-Math.sin(c.pitch) * Math.cos(c.yaw), -Math.sin(c.pitch) * Math.sin(c.yaw), Math.cos(c.pitch)];
  const fov = 2 * Math.atan(Math.tan(c.fov / 2) * Math.min(1.5, Math.max(1, 1.15 / a)));
  // how much daylight the camera is standing in, and how close the sun is to one of the squares
  const inside = k[0] < .02 ? 1 - ss(.95, 1.08, r) : c.near * ss(0, .15, sunAt(S.x)[2] - c.ground), close = ss(20, 30, S.x) * (1 - ss(64, 74, S.x));
  return {
    k, sun: sunAt(S.x), sunCol: sunColour(S.x), power: 3.2, eye: c.eye, dir, up, fov, time: S.time, dt, focus: c.focus, blur: c.blur,
    air: mix(mix(1.5, .17, close), .055, inside), blue: mix(.03, .22, inside), haze: mix(.03, .10, inside), range: [.05, 4], key: .34 + .10 * inside * (1 - ss(0, 12, S.x)), sunLow: S.x > 18 && S.x < 68, near: .004,
    flock: flockAt(S.x), motes: inside > .5 ? 0 : .8 * (1 - ss(24, 30, S.x) * (1 - ss(60, 66, S.x))),
  };
}

/* ───────────── sound ───────────── */
let music, loud = true;
function wake() {
  if (!music && loud) music = score();
  music?.on(loud);
  $('#sound').setAttribute('aria-pressed', !!music && loud);
}
$('#sound').onclick = e => { e.stopPropagation(); loud = music ? !loud : true; wake(); };
for (const n of ['pointerup', 'keydown']) addEventListener(n, e => { if (!music && e.target.id !== 'sound') wake(); });
document.addEventListener('visibilitychange', () => { if (music && loud) document.hidden ? music.ctx.suspend() : music.ctx.resume(); });
let wasX = 0, moving = 0;
function listen(c, dt) {
  const high = sunAt(S.x)[2] - c.ground, settled = S.mixT >= 1 && c.near > .99 && S.part === 'turn' && S.goal == null;
  const bright = mix(.12, ss(-.03, .05, high), c.near);
  moving += (Math.min(1, Math.abs(S.x - wasX) / dt / 1.5) * ss(0, 4, S.x) * (1 - ss(LENGTH - 6, LENGTH, S.x)) - moving) * (1 - Math.exp(-dt * 2)); wasX = S.x;
  music?.hear({ bright, moving, together: c.near * ss(39, 43, S.x) * (1 - ss(51, 54, S.x)), sun: settled ? high + .015 : null });
}

/* ───────────── running ───────────── */
let world, last = 0, scale = 1, best = 1, slow = 0, quick = 0;
function size() {
  const d = Math.min(devicePixelRatio || 1, small ? 2 : 1.75) * scale, w = Math.round(innerWidth * d), h = Math.round(innerHeight * d), top = small ? 1.6e6 : 4.2e6, s = Math.min(1, Math.sqrt(top / (w * h)));
  const W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s));
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  world.resize(W, H);
}
function tick(now) {
  requestAnimationFrame(tick);
  const raw = (now - last) / 1000; last = now;
  const dt = Math.min(.05, Math.max(.001, raw));
  // give up pixels before giving up smoothness
  if (raw < .2 && S.time > 2) {
    slow = raw > .024 ? slow + 1 : Math.max(0, slow - .5); quick = raw < .0185 ? quick + 1 : 0;
    if (slow > 24 && scale > .5) { best = scale * .93; scale *= .85; slow = quick = 0; }
    else if (quick > 400) { if (scale < best) scale = Math.min(best, scale * 1.12); best = Math.min(1, best * 1.04); quick = 0; }
  }
  size();
  const c = step(dt);
  words();
  world.draw(frame(c, dt));
  listen(c, dt);
}

async function main() {
  if (!start(canvas)) { document.body.classList.add('nogl'); return; }
  world = new World(small ? { amount: .45, faces: 512, shade: 512, cols: 384, rows: 110 } : {});
  const t0 = performance.now(), times = [];
  for (const _ of world.build()) { times.push(performance.now() - t0 | 0); if (!debug) await new Promise(r => setTimeout(r)); }
  size();
  world.draw({ ...frame(step(.001), .5), snap: true });
  if (debug) return bench(times);
  await Promise.race([document.fonts?.ready, new Promise(r => setTimeout(r, 1500))]);
  document.body.classList.add('ready');
  last = performance.now(); S.t = 0;
  requestAnimationFrame(tick);
}

// For looking at any moment without waiting for it: ?debug, then half.shot({ part, t, x, view }).
function bench(times) {
  window.half = { S, world, times, gl, frame, camera, step, shot(s, W, H, over = {}) {
    canvas.width = W; canvas.height = H; world.resize(W, H);
    Object.assign(S, { part: 'intro', t: 0, x: 0, dir: 1, view: 'follow', mixT: 1, from: null, look: [0, 0], zoom: 1, climb: 0, time: 30 }, s);
    for (let i = 0; i < 14; i++) world.draw({ ...frame(camera(), .5), ...over, snap: i < 13 });
    return [gl.getError(), canvas.toDataURL('image/jpeg', .88)];
  } };
}
main();
