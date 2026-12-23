import { start, target, texture } from './gl.js';
import { TAU, add, clamp, cross, ease, frame, invert, lerp, lookAt, mix, mul, norm, perspective, project, random, smooth, sub } from './maths.js';
import { Sea } from './sea.js';
import { Sky } from './sky.js';
import { Roller } from './roller.js';
import { Things } from './things.js';
import { Title } from './title.js';
import { Flecks } from './flecks.js';
import { Back, pin } from './back.js';
import { Post } from './post.js';
import { Sound } from './sound.js';
import { Story, SHADES, FROST, COPPER } from './story.js';

const $ = s => document.querySelector(s);
const canvas = $('canvas'), words = $('#words'), label = $('#shade'), hint = $('#hint'), again = $('#again');
const gl = start(canvas);
if (!gl) { document.body.className = 'broken'; throw new Error('WebGL2 with float render targets is not available'); }

const sea = new Sea(gl), sky = new Sky(gl), roller = new Roller(gl), things = new Things(gl), title = new Title(gl), flecks = new Flecks(gl), back = new Back(gl), post = new Post(gl);
sea.shape = roller.shape;
const story = new Story(location.hash.slice(1));

// The swell: heading, length and height of each wave train. The first is the one the hair takes its curl from.
const TRAINS = [[.1, 88, 1.25], [-.25, 46, .85], [.3, 27, .56], [-.12, 17, .36], [.45, 11, .18], [-.5, 7, .09], [.2, 4.6, .045]];
const waves = new Float32Array(28), phase = new Float32Array(7);

const fixed = new URLSearchParams(location.search).get('quality'); // ?quality=1 holds the picture at one quality, and lets a script look inside
let W, H, portrait, image;
const LEVELS = [[.42, .35], [.55, .5], [.7, .65], [.85, .82], [1, 1]], gaps = [];
let level = 1, ceiling = LEVELS.length - 1, raised = 0, calm = 0;
const quality = { scale: +fixed || LEVELS[level][0], hair: +fixed || LEVELS[level][1] };
function size() {
  const r = Math.min(devicePixelRatio, 1.5) * quality.scale;
  W = canvas.width = Math.max(2, Math.round(innerWidth * r)); H = canvas.height = Math.max(2, Math.round(innerHeight * r));
  portrait = clamp(1.25 - innerWidth / innerHeight, 0, .8) / .8;
  post.resize(W, H, 4);
  image?.free(); image = target(gl, texture(gl, W, H, 'r11'));
}
size(); addEventListener('resize', size);

const still = matchMedia('(prefers-reduced-motion: reduce)').matches; // then the camera does not ride the swell

/* ---------- the visitor ---------- */
const pointer = { x: 0, y: -.35, idle: 1e9, down: false, dx: 0, dy: 0, moved: false };
const place = e => {
  const x = e.clientX / innerWidth * 2 - 1, y = 1 - e.clientY / innerHeight * 2;
  if (pointer.down) { pointer.dx += x - pointer.x; pointer.dy += y - pointer.y; }
  pointer.x = x; pointer.y = y; pointer.idle = 0; pointer.moved = true;
};
canvas.addEventListener('pointermove', place);
canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = 1 - e.clientY / innerHeight * 2; } place(e); pointer.down = true; canvas.setPointerCapture?.(e.pointerId); if (story.name === 'colour') nextShade(); });
for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, () => { pointer.down = false; });
const keys = new Set();
addEventListener('keydown', e => { if (e.key.startsWith('Arrow')) { keys.add(e.key); e.preventDefault(); } else if (e.key === ' ' && e.target === document.body && story.name === 'colour') nextShade(); });
addEventListener('keyup', e => keys.delete(e.key));

/* ---------- what is in the sea ---------- */
const ship = { at: [-9, -22], vel: [0, 0], dir: [0, 1], face: 0, lean: 0, y: 0, up: [0, 1, 0], aim: [0, -14] };
const KNOTS = [[-12, -22, 6.5, 8], [11, -30, 8, -9], [-6, -48, 9, 9], [15, -11, 5, 7.5]];
const knots = KNOTS.map(k => ({ at: k, wound: k[3], out: false }));
let shade = 0, shadeTime = 0, used = [];
const rand = random(12);
const clips = Array.from({ length: 7 }, (_, i) => ({ s: rand() * 50, r: 3 + rand() * 6, h: 3.5 + rand() * 5, tint: [[1, .45, .7], [.45, .8, 1], [1, .85, .35], [.7, .55, 1], [.45, 1, .75]][i % 5] }));
const grips = Array.from({ length: 5 }, (_, i) => ({ t: -i * .5, off: [(i % 2 ? 1 : -1) * (3 + i * .7), -i * 1.6], from: null }));
const big = { x: 0, z: -100, h: 0, half: 26, stage: 0, sleeve: 0, spin: 0 };

function nextShade() { shade = (shade + 1) % SHADES.length; shadeTime = 0; showShade(); sound?.shade(shade); }
function showShade() {
  const [code, name, c] = SHADES[shade];
  label.innerHTML = `<i style="background:rgb(${c.map(v => Math.round(255 * v ** (1 / 2.2)))})"></i>${code} ${name}`;
  used = [c, ...used.filter(u => u !== c)].slice(0, 6);
}

/** Height and slope of the swell at x, z. */
function surface(x, z) {
  let y = 0, sx = 0, sz = 0;
  for (let i = 0; i < 7; i++) {
    const o = i * 4, p = (waves[o] * x + waves[o + 1] * z) * waves[o + 2] - phase[i], s = Math.sin(p) * waves[o + 3] * waves[o + 2];
    y += waves[o + 3] * Math.cos(p); sx -= waves[o] * s; sz -= waves[o + 1] * s;
  }
  return { y, n: norm([-sx, 1, -sz]) };
}

/* ---------- time ---------- */
let last = 0, time = 0, clock = 0, rate = 1, flood = 1, written = 0, pulled = 0, yaw = 0, mistAge = 0, orbit = { yaw: 0, pitch: 0, vy: 0, vp: 0 }, moonAt = [0, .1], headPhase = 0, fadeIn = 1, eye = [0, 6, 14], look = [0, 2, -20];

function steer(dt, name) {
  pointer.idle += dt;
  const held = name === 'held';
  if (keys.size) {
    ship.aim = add(ship.aim, [(keys.has('ArrowRight') - keys.has('ArrowLeft')) * 22 * dt, (keys.has('ArrowDown') - keys.has('ArrowUp')) * 26 * dt]);
    pointer.idle = 0; pointer.moved = true;
  } else if (pointer.idle < 8 && !held && unview) {
    // where the pointer's ray meets the sea
    const d = unproject(pointer.x, Math.min(pointer.y, .2)), t = d[1] < -.02 ? -eye[1] / d[1] : 90;
    ship.aim = [eye[0] + d[0] * t, eye[2] + d[2] * t];
  } else {
    const k = name === 'knots' && knots.filter(k => !k.out).sort((a, b) => Math.hypot(a.at[0] - ship.at[0], a.at[1] - ship.at[1]) - Math.hypot(b.at[0] - ship.at[0], b.at[1] - ship.at[1]))[0];
    const c = clock * .42;
    ship.aim = k ? [k.at[0] + Math.sin(clock * 1.7) * 3.4, k.at[1] + Math.cos(clock * 1.7) * 3.4] : [Math.sin(c) * 15 * (1 - portrait * .6), -21 + Math.sin(c * 2 + .6) * 10];
  }
  const wide = (24 - ship.at[1]) * .62 * (1 - portrait * .62);
  ship.aim = [clamp(ship.aim[0], -wide, wide), clamp(ship.aim[1], -58, -3)];
  // when the big one comes, the comb runs ahead of it
  const run = smooth(17, 24, name === 'rollers' ? story.t : name === 'held' ? 99 : 0);
  if (run) ship.aim = mix(ship.aim, [-3, Math.min(-4, big.z + big.h * 1.12 + 1.5)], run);
  let a = sub(ship.aim, ship.at).map((v, i) => v * 3.2 - ship.vel[i] * 2.6);
  ship.vel = add(ship.vel, a, dt);
  const v = Math.hypot(...ship.vel), top = 17; if (v > top) ship.vel = ship.vel.map(x => x * top / v);
  ship.at = add(ship.at, ship.vel, dt);
  if (v > .6) {
    ship.dir = ship.vel.map(x => x / v);
    // either face of a comb will do, and it never turns edge-on to the camera
    let d = Math.atan2(ship.dir[0], ship.dir[1]); d -= Math.round(d / Math.PI) * Math.PI; d = lerp(clamp(d, -.85, .85), -.85, run) - ship.face;
    ship.face += d * (1 - Math.exp(-dt * (Math.min(v, 6) * .5 + run)));
    ship.lean = ease(ship.lean, clamp(d, -.4, .4) * .4, 3, dt);
  }
  const s = surface(...ship.at); ship.y = ease(ship.y, s.y, 9, dt); ship.up = norm(mix(ship.up, s.n, 1 - Math.exp(-dt * 4)));
}

let unview = null; // from the screen back into the world, once there has been a frame
function unproject(x, y) {
  const at = z => { const p = [x, y, z, 1], o = [0, 1, 2, 3].map(r => p.reduce((s, v, c) => s + v * unview[c * 4 + r], 0)); return o.slice(0, 3).map(v => v / o[3]); };
  return norm(sub(at(1), at(-1)));
}

function comb(dt, name) {
  // knots come out as the comb goes through them
  const v = Math.hypot(...ship.vel);
  for (const k of knots) {
    if (name === 'title' || name === 'hello' || name === 'knots') {
      const d = Math.hypot(ship.at[0] - k.at[0], ship.at[1] - k.at[1]);
      if (name === 'knots' && !k.out) k.wound -= Math.sign(k.wound) * Math.min(Math.abs(k.wound), dt * v * .7 * Math.exp(-((d / k.at[2]) ** 4)));
      if (!k.out && Math.abs(k.wound) < 1.1) { k.out = true; const left = knots.filter(k => !k.out).length; if (left === 2) story.say('That’s it.'); if (!left) story.say('There. That’s all of them out.'); sound?.knot(left); }
    } else k.out = true;
    if (k.out) k.wound = ease(k.wound, 0, 1.6, dt);
  }
  let dye = [0, 0, 0, 0];
  if (name === 'colour' && story.t > 1.5) {
    shadeTime += dt * clamp(v / 6);
    if (!used.length) showShade(); else if (shadeTime > 5) nextShade();
    dye = [...SHADES[shade][2], (1 - Math.exp(-dt * 5)) * clamp(v / 4)];
  }
  if (name === 'rollers') flood = Math.min(flood, .03 * dt);
  sea.step(dt, { at: ship.at, dir: norm(ship.dir), vel: ship.vel }, [2.7, .95], name === 'hello' || name === 'knots' ? .28 : .4, { shade: dye, flood });
  flood = 0;
}

function bigWave(dt, name) {
  if (name === 'rollers') {
    const t = story.t;
    big.h = 15.5 * smooth(13, 32, t); big.z = lerp(-104, -27, smooth(9, 36, t)); big.stage = smooth(23, 35.5, t); big.sleeve = smooth(17, 24, t);
  } else if (name === 'held') {
    big.h = 15.5; big.z = -27; big.stage = 1; big.sleeve = 1;
  } else if (name === 'drop') {
    big.h = 15.5 * (1 - smooth(.5, 7.5, story.t)); big.z += dt * 5 * rate; big.sleeve = 0;
  } else big.h = 0;
  big.spin -= dt * rate * big.h * .05;
}

/** Works out the camera for this frame. */
function camera(dt, name, l) {
  const t = story.t, fov = lerp(.8, 1.12, portrait);
  const bob = still ? 0 : surface(0, 14).y;
  let e = [Math.sin(clock * .11) * 1.2, 5.6 + portrait * 1.6 + bob * .55, 14], a = [ship.at[0] * .2, 3.1 + portrait * .5, -22];
  if (name === 'title') { e[1] += .6; a[1] += 1.7; }
  if (name === 'knots') { e[1] += 4.4; e[2] += 2; a[1] -= .6; }
  if (name === 'colour') { e[1] += 3; e[2] += 1; a[1] += .1; }
  if (name === 'rollers') { const g = smooth(18, 34, t); e = mix(e, [0, 7.6 + bob * .5, 18], g); a = mix(a, [0, 6.4, -22], g); }
  if (name === 'held') {
    const go = smooth(1.2, 17, t), drift = Math.max(0, t - 15) * -.0022;
    const w = go * -1.24 + drift + orbit.yaw, p = lerp(.02, .06, go) + orbit.pitch, r = lerp(37, 34, go) * (1 - .1 * smooth(16, 48, t)) * (1 + portrait * .25), c = [lerp(0, -1, go), 6.5, lerp(-22, -19, go)];
    e = [c[0] + Math.sin(w) * r * Math.cos(p), Math.max(2.6, c[1] + lerp(1.1, -1.5, go) + Math.sin(p) * r), c[2] + Math.cos(w) * r * Math.cos(p)];
    a = c;
  }
  const under = surface(e[0], e[2]).y + 2.6; e[1] = Math.max(e[1], under);
  const k = name === 'held' ? 5 : name === 'drop' ? .55 : .8;
  eye = eye.map((v, i) => ease(v, e[i], k, dt)); look = look.map((v, i) => ease(v, a[i], k, dt));
  if (time < .1 || cut) { eye = e; look = a; cut = false; }
  const s = still ? 0 : Math.sin(clock * .4) * .006 * l.swell;
  return { fov, view: lookAt(eye, look, [s, 1, 0]) };
}
let cut = true;

/* ---------- a frame ---------- */
function tick(now) {
  requestAnimationFrame(tick);
  timed(() => paint(now));
}
function paint(now) {
  const real = Math.min(.1, (now - last) / 1000 || 0); last = now;
  adapt(now);
  time += real;
  const name = story.name, t = story.t;
  const stop = name === 'rollers' ? 1 - smooth(34.6, 36, t) : name === 'held' ? 0 : name === 'drop' ? smooth(0, 2, t) : 1;
  rate = stop;
  const dt = Math.min(real, .045) * rate; clock += dt;
  const l = story.look;

  // the sea goes quiet round the big one
  const hush = 1 - .45 * (name === 'rollers' ? smooth(17, 31, t) : name === 'held' ? 1 : name === 'drop' ? 1 - smooth(1, 8, t) : 0);
  waves.set(TRAINS.flatMap(([a, len, amp]) => [Math.sin(a), Math.cos(a), TAU / len, amp * l.swell * hush]));
  for (let i = 0; i < 7; i++) phase[i] += Math.sqrt(9.8 * waves[i * 4 + 2]) * dt * .72;
  if (rate > .001) { steer(dt, name); comb(dt, name); } else pointer.idle += real;
  bigWave(dt, name);

  // dragging turns the picture when there is something to go round
  if (pointer.down && (name === 'held' || name === 'back')) { orbit.vy = -pointer.dx * 1.6 / Math.max(real, .004); orbit.vp = -pointer.dy * .7 / Math.max(real, .004); }
  pointer.dx = pointer.dy = 0;
  orbit.vy *= Math.exp(-real * 3.2); orbit.vp *= Math.exp(-real * 3.2);
  orbit.yaw += orbit.vy * real; orbit.pitch = clamp(orbit.pitch + orbit.vp * real, -.12, .75);
  if (name !== 'held' && name !== 'back') orbit = { yaw: 0, pitch: 0, vy: 0, vp: 0 };

  const cam = camera(real, name, l);
  yaw = Math.atan2(look[0] - eye[0], eye[2] - look[2]);
  const proj = perspective(cam.fov, W / H, .35, 2600), uView = mul(proj, cam.view); unview = invert(uView);
  const half = Math.atan(Math.tan(cam.fov / 2) * W / H), slope = Math.atan2(look[1] - eye[1], Math.hypot(look[0] - eye[0], look[2] - eye[2]));

  // the Moon goes where the comb goes
  const want = [l.moonX - (name === 'held' ? .17 * portrait : 0) + (name === 'held' || name === 'title' ? 0 : clamp(ship.at[0] / 90, -.2, .2)), l.moonY];
  moonAt = moonAt.map((v, i) => ease(v, want[i], .5, real)); if (time < .1) moonAt = want;
  const aim = (x, y) => [Math.sin(x) * Math.cos(y), Math.sin(y), -Math.cos(x) * Math.cos(y)];
  const lift = name === 'colour' ? 1 + .8 * smooth(33, 36, t) * (1 - smooth(41, 44, t)) : 1;
  const polar = [32 * (1 - portrait * .72), 0, -70 + portrait * 12], turn = clock * .55, lampY = surface(polar[0], polar[2]).y * .15 + 14.4;

  const world = {
    uView, uUnview: unview, uEye: eye, uPixel: 2 * Math.tan(cam.fov / 2) / H, uTime: clock,
    uWave: waves, uPhase: phase, uKnot: [...knots.flatMap(k => [k.at[0], k.at[1], k.at[2], Math.abs(k.wound) < .02 ? 0 : k.wound * (1 + .08 * Math.sin(clock * .9 + k.at[0]))]), 0, 0, 0, 0],
    uMarcel: l.marcel, uTeeth: 1, uFrizz: l.frizz, uGust: l.gust, uFoam: l.foam, uFrost: FROST, uFar: l.base,
    uKeyDir: aim(moonAt[0], moonAt[1] + .2), uKey: l.key.map(v => v * lift), uSkyUp: l.skyUp, uSkyLow: l.skyLow, uWet: l.wet,
    uLampAt: [polar[0], lampY, polar[2]], uLampDir: [Math.sin(turn), 0, Math.cos(turn)], uLamp: [2.6 * l.lamp, 1.9 * l.lamp, 1.1 * l.lamp],
    uHaze: mix(l.horizon, l.glow, .15), uFog: l.fog, uZenith: l.zenith, uHorizon: l.horizon, uGlow: l.glow, uMoonDir: aim(...moonAt), uMoonCol: l.moon, uMoonSize: l.moonSize * (1 - portrait * .25) * (name === 'mirror' ? 1 - .98 * smooth(0, .3, t) : 1),
    uCloud: l.cloud, uStars: l.stars, uWind: clock * .012, uCloudCol: l.clouds, uFan: [yaw, Math.min(6.28, half * 2 + 1.7)], uRoll: [big.x, big.z, big.h, big.half], uBreak: [big.stage, 0],
    uSpin: clock * .22, uPole: l.pole, uGlowing: 1.4 * l.lamp + .4, uLather: l.lather, uRain: l.rain,
    uMist: name === 'held' ? smooth(0, .4, t) * (1 - .55 * smooth(4, 16, t)) : name === 'drop' ? .45 * (1 - smooth(0, 3, t)) : 0, uMistAge: name === 'held' ? mistAge += real : mistAge = 0,
  };

  // the glass comes down over the Moon, turns round, and grows until it is all there is
  const glass = name === 'mirror' ? t : name === 'back' ? 99 : -1, showSea = glass < 10.5, showBack = glass > 1;
  if (showBack) paintBack(real, name, t);
  if (showSea) {
    sea.scatter(eye, yaw, half + .06, 1 / quality.hair, knots);
    sea.lay(world);
    if (big.h > .3) roller.lay(world, sea.maps, quality.hair);
    if (written < 1 || pulled < 1) layTitle(world, cam, real, name);
    post.begin();
    if (big.h > .3) roller.draw(world, sea.maps);
    sea.draw(world);
    things.draw(world, props(world, lampY, polar));
    if (pulled < 1) title.draw(world);
    flecks.drawLather(world, sea.maps, quality.hair);
    sky.draw(world);
    flecks.drawAir(world);
    if (glass >= 0) {
      const m = project(uView, add(eye, world.uMoonDir)), asp = W / H, k = smooth(0, 3.2, t), g = smooth(6.4, 10.6, t), r0 = Math.tan(l.moonSize * (1 - portrait * .25)) / Math.tan(cam.fov / 2);
      const rest = Math.min(.5, .38 * asp), rad = lerp(lerp(r0, rest, k), Math.hypot(asp, 1) * 1.15, g ** 1.6), c = [lerp(m[0] * asp, 0, k), lerp(m[1], .12, k) * (1 - g)];
      back.drawGlass(world, { uImage: image, uMoonMap: sky.map, uDisc: [...c, rad, lerp(-.5, .12 * (1 - g), k) + Math.sin(time * .8) * .02 * (1 - g)], uAspect: [asp, 1], uTurn: smooth(2.2, 4.8, t), uFrame: smooth(.2, 2, t), uGlare: 1 - smooth(5, 8, t) });
    }
    finish(l.expose, real);
  }
  overlay(uView, name, t);
  if (sound?.ctx.state === 'running') sound.follow({ name, t, speed: Math.hypot(...ship.vel) * rate, x: ship.at[0] / 30, swell: l.swell, rain: l.rain * rate, gust: l.gust * rate, rate, big: big.h / 15.5, act: story.act });
  if (story.step(real, name === 'knots' && knots.every(k => k.out))) sound?.act(story.name);
}

function finish(expose, step) {
  fadeIn = Math.max(0, fadeIn - step / 1.8);
  post.finish({ uTime: time, uExpose: expose, uFade: fadeIn * fadeIn, uFadeTo: [0, 0, 0], uGlowAmount: .11 }, W, H);
}

function layTitle(world, cam, dt, name) {
  written = name === 'title' ? smooth(.3, 5.8, story.t) * 1.02 : 1.02;
  pulled = name === 'title' ? smooth(8, 11.6, story.t) : name === 'hello' ? smooth(-3, .6, story.t) : 1;
  const f = norm(sub(look, eye)), right = norm(cross(f, [0, 1, 0])), up = cross(right, f), far = 40, span = 2 * far * Math.tan(cam.fov / 2) * W / H;
  title.lay(world, { centre: add(add(eye, f, far), up, far * Math.tan(cam.fov / 2) * lerp(.6, .5, portrait)), right, up, width: Math.min(span * .84, 40), to: written, from: pulled * 1.03 - .02 });
}

/** Everything afloat or in the air this frame. */
function props(world, lampY, polar) {
  const list = [], up = norm(add(ship.up, [0, 1.2, 0]));
  let z = [Math.sin(ship.face), 0, Math.cos(ship.face)], x = norm(cross(up, z)); z = cross(x, up);
  const tilt = ship.lean, x2 = add(x.map(v => v * Math.cos(tilt)), up, Math.sin(tilt)), y2 = cross(z, x2);
  list.push(['comb', frame([ship.at[0], ship.y + 1.25, ship.at[1]], x2, y2, z, 1.12)]);
  const s = surface(polar[0], polar[2]).y * .15;
  list.push(['pole', frame([polar[0], s - 2.9, polar[2]], [1, 0, 0], [0, 1, 0], [0, 0, 1], 1)]);
  const calm = clamp((1.7 - story.look.swell) * 3) * (1 - story.look.rain);
  if (['hello', 'knots', 'colour', 'drop'].includes(story.name) && calm > .5) for (const g of grips) {
    g.t += rate * (1 / 62);
    if (g.t > 1.5 || !g.from) { if (g.t > 1.5) g.t = -1.6 - rand() * 2.2; const v = ship.dir; g.from = [ship.at[0] - v[1] * g.off[0] + v[0] * (g.off[1] + 3), ship.at[1] + v[0] * g.off[0] + v[1] * (g.off[1] + 3)]; g.go = [...v]; }
    if (g.t < 0) { if (g.t < -.1) g.from = null; continue; }
    const k = g.t / 1.5, p = add(g.from, g.go, k * 9), b = surface(...p).y, h = Math.sin(k * Math.PI) * 3.4 - 1.1, d = norm([g.go[0] * 9, Math.cos(k * Math.PI) * Math.PI * 3.4, g.go[1] * 9]), side = norm(cross(d, [0, 1, 0]));
    list.push(['grip', frame([p[0], b + h, p[1]], d, norm(cross(side, d)), side, .8)]);
  }
  const wings = ['colour', 'rollers', 'held'].includes(story.name) ? 1 : 0;
  if (wings) for (const c of clips) {
    const a = clock * .5 + c.s, in1 = story.name === 'colour' ? smooth(3 + c.s * .1, 9 + c.s * .1, story.t) : 1, far = (1 - in1) * 60;
    const p = [ship.at[0] + Math.sin(a) * c.r + far, ship.y + c.h + Math.sin(a * 2.3) * 1.2 + far * .3, ship.at[1] + Math.cos(a * .8) * c.r * .7], v = norm([Math.cos(a) * c.r * .5 - (1 - in1) * 6, .1, -Math.sin(a * .8) * c.r * .3]), r = norm(cross([0, 1, 0], v));
    list.push(['clip', frame(p, r, cross(v, r), v.map(q => -q), .62), { uTint: c.tint, uFlap: .35 + .75 * Math.sin(clock * 11 + c.s) }]);
  }
  if (big.sleeve && big.h > 2) {
    const out = story.name === 'held' ? smooth(3, 11, story.t) ** 2 * 190 : 0;
    if (out < 185) { const r = big.h * .29, c = Math.cos(big.spin), n = Math.sin(big.spin), L = 17 * big.sleeve; list.push(['sleeve', new Float32Array([L, 0, 0, 0, 0, c * r, n * r, 0, 0, -n * r, c * r, 0, big.x + out, big.h * .41, big.z + big.h * .27, 1])]); }
  }
  return list;
}

/** Draws the hairdo from behind into the picture, or into the glass while the sea is still showing. */
function paintBack(dt, name, t) {
  const inGlass = name === 'mirror', asp = W / H, fov = .62;
  headPhase += dt * .22;
  const away = name === 'back' ? t : 0, dist = lerp(6, 7.2, smooth(0, 30, away)) * (1 + portrait * .72), sway = Math.sin(time * .16) * .16 + clamp(orbit.yaw, -1.1, 1.1), p = .05 + clamp(orbit.pitch, -.1, .5);
  if (name === 'back' && !pointer.down) orbit.yaw *= Math.exp(-dt * .5);
  const at = [0, -.3, 0], e = [Math.sin(sway) * dist * Math.cos(p), at[1] + .3 + Math.sin(p) * dist, Math.cos(sway) * dist * Math.cos(p)];
  const uView = mul(perspective(fov, asp, .1, 200), lookAt(e, at)), moonAng = [.4 + .03 * smooth(0, 30, away), .19 + .015 * smooth(0, 30, away)];
  // the Moon hangs behind her shoulder, and gets a little further away
  const f = norm(sub(at, e)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), wide = lerp(1, .22, portrait);
  const moonDir = norm(add(add(f, r, Math.tan(moonAng[0]) * wide), u, Math.tan(moonAng[1]) + portrait * .12));
  const colours = [...used, ...[COPPER, [.75, .42, .14], [.3, .06, .015], [.6, .2, .05], [.84, .6, .32], [.36, .09, .03]]].slice(0, 6);
  const world = {
    uView, uUnview: invert(uView), uEye: e, uPixel: 2 * Math.tan(fov / 2) / H, uTime: time, uWet: .35,
    uKeyDir: norm(add(add(f.map(v => v * .55), r, .75), u, .75)), uKey: [3.4, 3.2, 2.9], uSkyUp: [.1, .13, .22], uSkyLow: [.03, .035, .06], uHaze: [0, 0, 0], uFog: 0,
    uLampAt: add(add(e, r, -4), u, 3), uLampDir: norm(sub([0, 0, 0], add(add(e, r, -4), u, 3))).map((v, i) => i === 1 ? 0 : v), uLamp: [.22, .24, .3],
    uZenith: [.0025, .004, .012], uHorizon: [.006, .012, .035], uGlow: [.10, .10, .11], uMoonDir: moonDir, uMoonCol: [1.5, 1.42, 1.3], uMoonSize: lerp(.062, .05, smooth(4, 32, away)), uCloud: 0, uStars: 1.3, uWind: 0, uCloudCol: [0, 0, 0],
    uGlowing: 1.4, uSpin: time * .22, uPole: .9,
  };
  const ll = Math.hypot(world.uLampDir[0], world.uLampDir[2]); world.uLampDir = world.uLampDir.map(v => v / ll);
  const values = { uPalette: colours.flat(), uBreath: Math.sin(headPhase) * .5 };
  back.lay(world, values, quality.hair);
  post.begin();
  back.draw(world, values);
  // the comb was only ever a comb
  const stuck = (name, a, b, z, s, spin, extra) => { const p = pin(a, b, z), n = norm([p[0], p[1] * .8, p[2]]), y0 = norm(add([Math.sin(spin), Math.cos(spin), 0], n, -(n[0] * Math.sin(spin) + n[1] * Math.cos(spin)))), x = cross(y0, n); return [name, frame(p, x, y0, n, s), extra]; };
  things.draw(world, [
    stuck('comb', 2.05, .4, .09, .135, .42), stuck('grip', .85, .52, .10, .09, .3), stuck('grip', .78, .56, .10, .09, .36),
    ...[[1.25, .42, 0], [1.02, .3, 1], [.62, .4, 3], [2.72, .55, 2]].map(([a, b, i]) => { const m = stuck('clip', a, b, .12, .13, 0, { uTint: clips[i].tint, uFlap: .5 + .22 * Math.sin(time * (1.1 + i * .2) + i) }); const M = m[1]; return ['clip', new Float32Array([M[0], M[1], M[2], 0, M[8], M[9], M[10], 0, -M[4], -M[5], -M[6], 0, M[12], M[13], M[14], 1]), m[2]]; }),
  ]);
  sky.draw(world);
  if (inGlass && t < 10.5) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, post.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, image.fbo);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  } else finish(1.1, dt);
}

/* ---------- words ---------- */
let shown = '';
function overlay(uView, name, t) {
  const [text, a] = story.line();
  if (text !== shown) { words.textContent = shown = text; }
  words.style.opacity = a;
  const p = project(uView, [ship.at[0], ship.y + 1, ship.at[1]]), on = name === 'colour' && used.length ? smooth(0, 1, t - 1.5) * (1 - smooth(42, 44, t)) : 0;
  label.style.opacity = on;
  if (on) label.style.transform = `translate(${clamp((p[0] * .5 + .5) * innerWidth, label.offsetWidth / 2 + 12, innerWidth - label.offsetWidth / 2 - 12)}px,${clamp((.5 - p[1] * .5) * innerHeight + 46, 0, innerHeight - 40)}px) translate(-50%,0)`;
  const silent = !muted && sound?.ctx.state !== 'running';
  const tell = name === 'title' ? 'Press for sound' : name === 'hello' || name === 'knots' ? 'You have the comb' : name === 'colour' ? 'Press for another shade' : name === 'held' ? 'Drag to walk round it' : '';
  if (tell && hint.textContent !== tell) hint.textContent = tell;
  hint.classList.toggle('on', name === 'title' && t > 4.5 && t < 10.3 && silent || name === 'hello' && t > 1.5 && !(pointer.moved && t > 9) || name === 'knots' && !pointer.moved && t < 14 || name === 'colour' && t > 6 && t < 16 || name === 'held' && t > 16 && t < 24 && !orbit.vy);
  again.classList.toggle('on', name === 'back' && t > 27);
  canvas.style.cursor = name === 'held' || name === 'back' ? (pointer.down ? 'grabbing' : 'grab') : name === 'colour' ? 'pointer' : 'none';
}
again.onclick = () => {
  story.again(); cut = true; fadeIn = 1; flood = 1; used = []; shade = 0; written = pulled = 1; big.z = -100; big.h = 0;
  knots.forEach((k, i) => { k.wound = KNOTS[i][3]; k.out = false; });
  ship.at = [-9, -22]; ship.vel = [0, 0]; again.blur(); sound?.act('hello');
};

/* ---------- sound ---------- */
let sound = null, muted = false;
const horn = $('#sound');
function listen() {
  if (!sound) {
    const Context = window.AudioContext || window.webkitAudioContext; if (!Context) return;
    sound = new Sound(new Context({ latencyHint: 'playback' }));
    if (story.name === 'held') sound.hold(sound.ctx.currentTime + .1); else if (story.name !== 'title') sound.act(story.name);
  }
  if (!muted && !document.hidden) sound.ctx.resume();
  tellSound();
}
const tellSound = () => { const on = sound?.ctx.state === 'running' && !muted; horn.classList.toggle('on', on); horn.setAttribute('aria-pressed', on); };
horn.onclick = () => { const on = sound?.ctx.state === 'running' && !muted; muted = on; if (on) sound.ctx.suspend().then(tellSound); else listen(); };
for (const type of ['pointerup', 'keydown']) addEventListener(type, e => { if (!muted && !horn.contains(e.target)) listen(); });
document.addEventListener('visibilitychange', () => { if (sound && !muted) document.hidden ? sound.ctx.suspend() : sound.ctx.resume(); });
setInterval(tellSound, 500);

/* ---------- keeping up ---------- */
// The picture starts coarse and gets finer while there is room: a frame should take the graphics chip well under 16 ms,
// so that the rest of the desktop stays quick. Where the chip cannot be timed, the gaps between frames have to do.
const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
let query = null, cost = 0, count = 0;
function timed(draw) {
  if (query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) { cost = lerp(cost || 8, gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6, .4); gl.deleteQuery(query); query = null; }
  const start = timer && !query && ++count % 6 === 0;
  if (start) { query = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, query); }
  draw();
  if (start) gl.endQuery(timer.TIME_ELAPSED_EXT);
}
function adapt(now) {
  gaps.push(now); if (gaps.length < 40 || fixed) return;
  const mid = gaps.slice(1).map((v, i) => v - gaps[i]).sort((a, b) => a - b)[20]; gaps.length = 0;
  if (time < .8) return;
  if ((mid > 21 || cost > 15) && level > 0) { if (now - raised < 4000) ceiling = level - 1; setLevel(level - 1); calm = 0; }
  else if (mid < 17.6 && level < ceiling && (timer ? cost < 7.5 : level < 3) && ++calm >= 2) { calm = 0; raised = now; setLevel(level + 1); }
}
function setLevel(n) { level = n; [quality.scale, quality.hair] = LEVELS[n]; size(); gaps.length = 0; }

canvas.addEventListener('webglcontextlost', e => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => location.reload());
if (fixed) window.__w = { size, gl, sea, sky, roller, things, title, flecks, back, post, knots, story, quality, ship, big, get count() { return [sea.count, big.h]; } };
requestAnimationFrame(t => { last = t; tick(t); });
