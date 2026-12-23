import { texture, target, persp, mul, view, ortho, program } from './gl.js';
import { createWall, motifsIn } from './wall.js';
import { createBirds, quat, STRIDE } from './bird.js';
import { BIRD, W, H } from './pattern.js';
import { WAYS } from './inks.js';
import { finishFS, screenVS } from './shaders.js';
import { createOutdoors } from './outdoors.js';
import { createSound, PHRASE, STEP, LOOP } from './sound.js';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (dt, k) => 1 - Math.exp(-dt * k);
const nlerp = (a, b, t) => {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const q = a.map((v, i) => mix(v, b[i] * s, t)), l = Math.hypot(...q);
  return q.map(v => v / l);
};
// Shortest vector from any lattice point to (x, y).
const nearest = (x, y) => {
  const r = (a, b) => [a - Math.round(a / (2 * W)) * 2 * W, b - Math.round(b / (2 * H)) * 2 * H];
  const a = r(x, y), b = r(x - W, y - H);
  return a[0] * a[0] + a[1] * a[1] < b[0] * b[0] + b[1] * b[1] ? a : b;
};
const slotXY = (m, n, k) => [m * W + k * BIRD.x, n * H + BIRD.y];
const slotAt = (x, y) => {
  let best = null;
  for (const k of [1, -1]) {
    const v = nearest(x - k * BIRD.x, y - BIRD.y), d = Math.hypot(...v);
    if (!best || d < best.d) best = { d, k, m: Math.round((x - v[0] - k * BIRD.x) / W), n: Math.round((y - v[1] - BIRD.y) / H) };
  }
  return best;
};
const key = (m, n, k) => m + ',' + n + ',' + k;

const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FOV = 35 * Math.PI / 180, GAP = 4.6, MAXB = 480, WALLS = WAYS.length;
// Which ink sets each block carries, and when it comes down.
const BLOCKS = [
  { at: 0, sets: [0] },
  { at: .8, sets: [1, 3] },
  { at: 1.6, sets: [2, 9] },
  { at: 2.4, sets: [5, 6, 8] },
  { at: 3.2, sets: [4, 7, 15] },
  { at: 4.2, sets: [10, 11, 12, 13] },
];
const LAG = .1;

const canvas = document.getElementById('c'), label = document.getElementById('label');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });

let wall, birds, outdoors, finish, main, bakeA, bakeB, sound, scale = 1, vw = 0, vh = 0, aspect = 1;

const S = {
  t: 0, phase: 'bare', pt: 0, round: 0,
  cam: { x: 0, y: 0, z: 5, yaw: 0, pitch: 0, roll: 0, fov: FOV },
  walls: [], birds: [], rogue: null, near: 0,
  ptr: { x: .35, y: .5, sx: .5, sy: .5, power: 0, last: -99, used: false, wx: 0, wy: 0 },
  ring: { x: 0, y: 0, r: 0, a: 0 },
  look: { yaw: 0, pitch: 0 }, pressed: -9, bloom: 0, slant: .6, lamp: .8, shake: 0, sky: { x: 0, y: 0, t: 0, travel: 0 },
};

// ---------- walls ----------

function makeWall(z, way, printed) {
  const tex = texture(gl, 64, 64, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, { min: gl.NEAREST, mag: gl.NEAREST });
  return { z, way, tex, vac: new Uint8Array(64 * 64 * 4), dirty: true, slots: new Map(), alive: 0, wave: [0, 0, 0, 0], hit: -1, open: false,
    printAt: new Float32Array(16).fill(printed ? -99 : 1e9), origin: [0, 0] };
}
const cell = (m, n) => ((((n % 64) + 64) % 64) * 64 + ((m % 64) + 64) % 64) * 4;
function vacate(w, m, n, k, gone = true) { w.gone = true; w.vac[cell(m, n) + (k > 0 ? 0 : 1)] = gone ? 255 : 0; w.dirty = true; }
function eat(w, m, n, k, bits) { w.vac[cell(m, n) + (k > 0 ? 2 : 3)] = bits; w.dirty = true; }
function dropWall(w) { gl.deleteTexture(w.tex); }

// ---------- birds ----------

let seats = 0;
function makeBird(o) {
  return {
    mode: 'wall', x: 0, y: 0, z: 0, q: [0, 0, 0, 1], scale: BIRD.scale, flat: 1, spread: 0, flap: 0, tail: 0, phase: Math.random() * TAU, rate: mix(.85, 1.2, Math.random()),
    yaw: 0, pitch: 0, beak: 0, blink: 0, way: 0, puff: 0, berry: 0, printed: 1, t: 0, hidden: false,
    ang: Math.random() * TAU, rad: Math.sqrt(Math.random()), wob: Math.random() * 100, vx: 0, vy: 0, vz: 0, roll: 0, lag: Math.floor(Math.random() * 8) * 2, lot: Math.random(), seat: seats++, ...o,
  };
}
function fillSlots(w, x0, y0, x1, y1) {
  for (const [mx, my, k] of motifsIn(x0, y0, x1, y1)) {
    const m = Math.round(mx / W), n = Math.round(my / H), id = key(m, n, k);
    if (w.slots.has(id) || w.vac[cell(m, n) + (k > 0 ? 0 : 1)] || S.birds.length >= MAXB) continue;
    const [x, y] = slotXY(m, n, k);
    const b = makeBird({ w, m, n, k, x, y, way: w.way, q: quat(k > 0 ? Math.PI : 0, .35, 0) });
    w.slots.set(id, b);
    S.birds.push(b);
  }
}
// Keeps the flock to a size the machine can carry, losing only birds that are out of sight.
function thin() {
  const count = {};
  S.birds = S.birds.filter(b => b === S.rogue || b.mode !== 'fly' || b.seen || (count[b.way] = (count[b.way] || 0) + 1) < 58);
}
function viewRect(z, pad = 0) {
  const c = S.cam, d = Math.max(.05, c.z - z), hh = Math.tan(c.fov / 2) * d + pad, hw = Math.tan(c.fov / 2) * d * aspect + pad;
  const x = c.x - Math.tan(c.yaw) * d, y = c.y + Math.tan(c.pitch) * d;
  return [x - hw, y - hh, x + hw, y + hh];
}

// How far the foliage has lifted at a slot, so the bird on it lifts too. Mirrors the vertex shader.
function liftAt(w, x, y) {
  let a = w.alive;
  if (w === S.walls[S.near]) {
    const p = S.ptr, r = S.ring, sq = v => v * v;
    let d = 1e9, g = 1e9;
    for (const s of [1, -1]) { d = Math.min(d, Math.hypot(...nearest(x - s * p.wx, y - p.wy))); g = Math.min(g, Math.hypot(...nearest(x - s * r.x, y - r.y))); }
    a += Math.exp(-d * d * 14) * p.power * .6 + Math.exp(-sq((g - r.r) * 9)) * r.a * .8;
  }
  if (w.wave[3]) {
    const d = w.wave[2] - Math.hypot(x - w.wave[0], y - w.wave[1]);
    a += smooth(0, .9, d) + Math.exp(-(((d - .3) * 2.2) ** 2)) * .8;
  }
  return a;
}

// ---------- words ----------

let said = '';
function say(html, cls = '') {
  if (said === html) return;
  said = html;
  label.classList.remove('on');
  clearTimeout(say.t);
  say.t = setTimeout(() => {
    if (!html) return;
    label.firstElementChild.innerHTML = html;
    label.className = 'on ' + cls;
  }, label.firstElementChild.innerHTML ? 260 : 0);
}

// ---------- story ----------

const go = (phase) => { S.phase = phase; S.pt = 0; enter[phase]?.(); };
const at = (t, dt) => S.pt >= t && S.pt - dt < t;
const wideH = () => Math.max(5.8, 3.3 / aspect), closeH = () => Math.max(2.7, 1.9 / aspect);
const camZ = h => h / (2 * Math.tan(FOV / 2));

function reset() {
  S.walls = Array.from({ length: WALLS }, (_, i) => makeWall(-GAP * i, (i + S.round) % WALLS, i > 0));
  S.near = 0;
  S.birds.length = 0;
  const w = S.walls[0], [x, y] = slotXY(0, 0, -1);
  S.rogue = makeBird({ w, m: 0, n: 0, k: -1, x, y, way: w.way, q: quat(0, .35, 0) });
  w.slots.set(key(0, 0, -1), S.rogue);
  S.birds.push(S.rogue);
  w.alive = .5;
  w.origin = [x, y];
  Object.assign(S.cam, { x: x + .06, y: y - .12, z: camZ(closeH()), yaw: 0, pitch: 0, roll: 0, fov: FOV });
  S.bakedFor = null;
}

const enter = {
  bare() {
    say(S.round ? '<p style="margin:0">Press the bird.</p>' : '<h1>Repeat offender</h1><p>Press the bird.</p>', S.round ? '' : 'title');
  },
  print() {
    const w = S.walls[0];
    for (const b of BLOCKS) for (const s of b.sets) w.printAt[s] = S.t + b.at + .25;
    const c = S.cam, hh = wideH() / 2 + .3, hw = wideH() * aspect / 2 + .3;
    fillSlots(w, c.x - hw, c.y - hh, c.x + hw, c.y + hh);
    // The first bird joins the others: from here on he is one of them.
    S.rogue = null;
  },
  unison() { say('Every bird guaranteed identical.'); },
  late() {
    // Somewhere easy to see, not under the label, not the first bird.
    const c = S.cam, h = wideH(), w = h * aspect;
    const ok = S.birds.filter(b => {
      const x = (b.x - c.x) / w, y = (b.y - c.y) / h, r = Math.hypot(x, y);
      return Math.abs(x) < .4 && y < .38 && y > -.24 && r > .14;
    });
    S.rogue = ok[Math.floor(Math.random() * ok.length)] || S.birds[1];
    say('One of them is late.');
  },
  thief() {
    const b = S.rogue, to = tileFor(b, 2.2, 4);
    S.crime = to;
    hop(b, to.x * W, to.y * H - .02, 0, 1.25, () => { });
    say('That’s him.');
  },
  form() {
    const b = S.rogue, host = tileFor(b, 2, 3.6), k = b.x > host.x * W ? 1 : -1;
    const [x, y] = slotXY(host.x, host.y, k);
    S.host = S.walls[0].slots.get(key(host.x, host.y, k));
    hop(b, x - k * .06, y + .46, k > 0 ? Math.PI : 0, 1.2, () => { });
    say('Same bird.');
  },
  riot() {
    say('Now they’ve all seen him.');
    S.host = null;
  },
  outdoors() { S.sky.t = 0; say('Also available out of doors.'); },
  home() {
    // Renumber the world so that the slot he came out of is the first one, just behind the camera.
    const c = S.cam, v = nearest(c.x + BIRD.x, c.y - BIRD.y), dx = c.x + BIRD.x - v[0], dy = c.y - BIRD.y - v[1], dz = c.z + .3;
    c.x -= dx; c.y -= dy; c.z -= dz;
    for (const b of S.birds) { b.x -= dx; b.y -= dy; b.z -= dz; }
    S.sky.x += dx; S.sky.y += dy;
    S.walls.forEach(dropWall);
    const w = makeWall(0, (S.round + 1) % WALLS, false);
    w.alive = .5; w.open = true;
    vacate(w, 0, 0, -1);
    S.walls = [w]; S.near = 0;
    S.from = { ...c };
    sound.quiet();
  },
};

// A lattice tile near the middle of the view, between dMin and dMax from the bird.
function tileFor(b, dMin, dMax) {
  const c = S.cam, h = wideH(), w = h * aspect, out = [];
  for (const [mx, my, k] of motifsIn(c.x - w / 2, c.y - h / 2, c.x + w / 2, c.y + h / 2)) {
    if (k < 0) continue;
    const u = (mx - c.x) / w, v = (my + .3 - c.y) / h, d = Math.hypot(mx - b.x, my - b.y);
    if (Math.abs(u) > .36 || v > .3 || v < -.2) continue;
    out.push({ x: Math.round(mx / W), y: Math.round(my / H), cost: (d < dMin ? dMin - d : d > dMax ? d - dMax : 0) + Math.random() * .3 });
  }
  out.sort((p, q) => p.cost - q.cost);
  return out[0] || { x: 0, y: 0 };
}

// Flies a bird across the front of the wall and sets it down.
function hop(b, x, y, yaw, dur, then) {
  if (b.mode === 'wall') { vacate(b.w, b.m, b.n, b.k); b.w.slots.delete(key(b.m, b.n, b.k)); }
  b.mode = 'hop';
  b.hop = { a: [b.x, b.y, b.z], b: [x, y, S.walls[S.near].z + .16], q0: b.q, q1: quat(yaw, .35, 0), t: 0, dur, then, side: x > b.x ? 1 : -1 };
  sound.flutter(S.ptr, b);
}

// Sends the flock out from under the pointer.
function scatter() {
  const c = S.cam, p = S.ptr, h = Math.tan(c.fov / 2);
  sound.scatter();
  for (const b of S.birds) {
    const d = c.z - b.z;
    if (b.mode !== 'fly' || d < .2) continue;
    const x = (b.x - c.x + Math.tan(c.yaw) * d) / (h * d) - (p.sx - .5) * 2 * aspect, y = (b.y - c.y - Math.tan(c.pitch) * d) / (h * d) - (.5 - p.sy) * 2;
    const r = Math.hypot(x, y) + .02, f = 3.4 * Math.sqrt(d) * Math.exp(-r * r * 1.4);
    b.vx += x / r * f; b.vy += y / r * f; b.vz -= f * .4;
  }
}

function press(touch) {
  const p = S.ptr;
  const w = S.walls[S.near];
  if (S.phase === 'bare') { if (S.pt > .3) { S.pt = Math.max(S.pt, 900); } return; }
  if (!['unison', 'late', 'thief', 'form'].includes(S.phase)) { if (S.phase === 'outdoors' || S.phase === 'flight') scatter(); return; }
  const v = nearest(p.wx, p.wy);
  Object.assign(S.ring, { x: v[0], y: v[1], r: 0, a: 1 });
  S.pressed = S.t;
  const b = S.rogue, reach = touch ? .5 : .4;
  const found = b && b.mode !== 'hop' && Math.hypot(b.x - p.wx, b.y - p.wy) < reach && S.pt > .8;
  sound.press(found);
  if (found) S.found = true;
}

function story(dt) {
  const c = S.cam, w0 = S.walls[0];
  S.pt += dt;
  switch (S.phase) {
    case 'bare': {
      w0.alive = mix(w0.alive, .5, ease(dt, 1));
      c.z = mix(c.z, camZ(closeH()), ease(dt, 1.2));
      if (S.pt > (S.round ? 14 : 7)) go('print');
      break;
    }
    case 'print': {
      const T = S.pt;
      for (const b of BLOCKS) if (at(b.at + .25, dt)) { S.shake = 1; sound.thump(BLOCKS.indexOf(b)); const i = BLOCKS.indexOf(b); say(WAYS[w0.way].blocks[i] + (i < 5 ? ',' : '.'), 'inks'); }
      w0.alive = mix(w0.alive, .0, ease(dt, 5));
      c.z = mix(camZ(closeH()), camZ(wideH()), smooth(.2, 5.4, T));
      if (T > 6) go('unison');
      break;
    }
    case 'unison':
      w0.alive = mix(w0.alive, .2, ease(dt, .8));
      if (at(1.1, dt)) S.blinkAt = S.t;
      if (at(5.5, dt)) say('What you do to one, you do to all.');
      if (S.pt > 12) go('late');
      break;
    case 'late': case 'thief': case 'form': {
      const b = S.rogue, limit = { late: 24, thief: 13, form: 9 }[S.phase];
      if (S.phase === 'thief') {
        if (at(2.4, dt)) say('He has had a strawberry.');
        [2.2, 4.4, 6.6].forEach((s, i) => { if (at(s, dt)) { eat(w0, S.crime.x, S.crime.y, 1, (2 << i) - 1); b.berry = 1; sound.pluck(b); } if (at(s + 1.1, dt)) { b.berry = 0; b.puff = 1; } });
        if (at(7, dt)) say('He has had three strawberries.');
      }
      if (S.phase === 'form' && at(2.2, dt)) say('He has form.');
      if (S.found || S.pt > limit) { S.found = false; go({ late: 'thief', thief: 'form', form: 'riot' }[S.phase]); }
      break;
    }
    case 'riot': {
      const b = S.rogue;
      if (at(.4, dt)) sound.solo();
      if (at(3, dt)) { w0.wave = [b.x, b.y, 0, 1]; sound.riot(); w0.hit = S.t; }
      if (S.pt > 3) w0.wave[2] += dt * (1.2 + (S.pt - 3) * 1.6);
      if (at(4.6, dt)) say('');
      const k = smooth(3, 7, S.pt);
      c.fov = mix(FOV, 1.08, k);
      c.z = mix(camZ(wideH()), Math.max(4.4, 1.9 / aspect), k);
      if (S.pt > 6.6) go('flight');
      break;
    }
    case 'flight': flight(dt); break;
    case 'outdoors': outside(dt); break;
    case 'home': home(dt); break;
  }
}

// Through one wall after another.
function flight(dt) {
  const c = S.cam, p = S.ptr;
  const w = S.walls[S.near];
  c.speed = mix(c.speed || 0, (1.15 + S.near * .16) * (CALM ? .6 : 1), ease(dt, .9));
  c.z -= c.speed * dt;
  const d = c.z - w.z;
  if (!w.goal && d < GAP * .8) {
    const h = Math.tan(c.fov / 2) * d * .55;
    const s = slotAt(c.x + (p.sx - .5) * 2 * h * Math.min(aspect, 1.6), c.y + (.5 - p.sy) * 2 * h);
    const [x, y] = slotXY(s.m, s.n, s.k);
    w.goal = [x + s.k * .0, y - .02, c.x, c.y, d];
    vacate(w, s.m, s.n, s.k);
  }
  if (w.goal) {
    const g = w.goal, k = smooth(g[4], .35, d), ox = c.x;
    c.x = mix(g[2], g[0], k); c.y = mix(g[3], g[1], k);
    if (!CALM) c.roll = mix(c.roll, clamp((c.x - ox) / dt * -.22, -.3, .3), ease(dt, 3));
  }
  c.yaw = mix(c.yaw, (.5 - p.sx) * .22, ease(dt, 2.5));
  c.pitch = mix(c.pitch, (.5 - p.sy) * .14, ease(dt, 2.5));
  if (d < .02) {
    S.near++;
    sound.pass(S.near);
    if (S.near >= WALLS) { go('outdoors'); return; }
    say('Also available in ' + WAYS[S.walls[S.near].way].name + '.');
  }
}

function outside(dt) {
  const c = S.cam, p = S.ptr;
  c.speed = mix(c.speed, .5, ease(dt, .8));
  c.z -= c.speed * dt;
  S.sky.travel += c.speed * dt;
  c.roll = mix(c.roll, 0, ease(dt, 1));
  c.yaw = mix(c.yaw, (.5 - p.sx) * .5, ease(dt, 1.6));
  c.pitch = mix(c.pitch, (.5 - p.sy) * .2 + .04, ease(dt, 1.6));
  if (at(5, dt)) say('');
  if (S.pt > 24) go('home');
}

// Back out through the hole, and wait for him.
function home(dt) {
  const c = S.cam, f = S.from, T = S.pt, [gx, gy] = slotXY(0, 0, -1), k = smooth(0, 1.6, T), u = smooth(.3, 7, T);
  c.x = mix(f.x, gx + .06, k); c.y = mix(f.y, gy - (T > 3 ? .1 * smooth(3, 7, T) : 0), k);
  c.yaw = mix(f.yaw, 0, k); c.pitch = mix(f.pitch, 0, k); c.roll = mix(f.roll, 0, k);
  c.z = mix(f.z, camZ(closeH()), u); c.fov = mix(f.fov, FOV, u);
  if (at(5.4, dt)) {
    // One of them has come back.
    S.birds.length = 0;
    const b = S.rogue = makeBird({ x: gx + 2.2, y: gy + 1.4, z: -17, way: S.walls[0].way, mode: 'return', flat: 0, spread: 1, tail: .5, q: quat(-1.2, 0, 0) });
    b.from = [b.x, b.y, b.z];
    S.birds.push(b);
  }
  if (at(9, dt)) {
    const b = S.rogue;
    vacate(S.walls[0], 0, 0, -1, false);
    Object.assign(b, { mode: 'wall', w: S.walls[0], m: 0, n: 0, k: -1, x: gx, y: gy, q: quat(0, .35, 0), spread: 0, flat: 1, flap: 0, tail: 0, oy: 0, roll: 0 });
    S.walls[0].slots.set(key(0, 0, -1), b);
    for (let i = 1; i < WALLS; i++) S.walls.push(makeWall(-GAP * i, (i + S.round + 1) % WALLS, true));
    S.walls[0].origin = [gx, gy];
    S.shake = .5;
    sound.land();
  }
  if (at(10, dt)) { S.solo = S.t; sound.alone(); say('<q>That’s the wise thrush; he sings each song twice over.</q><cite>Browning</cite>', 'verse'); }
  if (T > 18) { S.round++; S.solo = null; go('bare'); }
}

// ---------- movement ----------

function sing(t) {
  // Beak opens on each note of the phrase.
  const s = ((t / STEP) % LOOP + LOOP) % LOOP;
  let o = 0;
  for (const [at, , len] of PHRASE) if (s >= at && s < at + len) { const u = (s - at) / len; o = Math.max(o, Math.sin(Math.PI * Math.min(1, u * 1.15 + .05))); }
  return clamp(o) ** .6;
}

function moveBirds(dt) {
  const c = S.cam, p = S.ptr, near = S.walls[S.near], t = S.t;
  // One look for everybody, worked out on the first bird.
  {
    let v = null;
    for (const s of [1, -1]) { const q = nearest(s * p.wx - (BIRD.x - .2), p.wy - (BIRD.y + .15)); if (!v || Math.hypot(...q) < Math.hypot(...v)) v = q; }
    const fwd = -v[0], yaw = Math.atan2(.3, fwd), el = Math.atan2(v[1], Math.hypot(fwd, .3));
    const k = ease(dt, 9), on = p.power;
    S.look.yaw = mix(S.look.yaw, clamp(yaw, 0, 1.9) * on, k);
    S.look.pitch = mix(S.look.pitch, clamp(el - .12, -.75, .6) * on, k);
  }
  const blinkU = at0 => { const u = (t - at0) / .2; return u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0; };
  if (t > (S.blinkAt || 0) + 4.4 && ['unison', 'late', 'thief', 'form'].includes(S.phase)) S.blinkAt = t;
  const singing = ['unison', 'late', 'thief', 'form'].includes(S.phase) && !(S.phase === 'unison' && S.pt < 2.2);
  const songT = sound.time(S.t), beakU = singing ? sing(songT) : 0;
  S.bloom = mix(S.bloom, beakU * .3, ease(dt, 14));
  let joined = 0;

  for (let i = S.birds.length - 1; i >= 0; i--) {
    const b = S.birds[i], rogue = b === S.rogue;
    b.t += dt;
    if (b.mode === 'wall') {
      const w = b.w, lift = Math.max(liftAt(w, b.x, b.y), liftAt(w, b.x - b.k * .2, b.y + .14));
      b.z = w.z + .062 + lift * .34;
      b.flat = 1 - clamp(lift - .3) * .25;
      b.printed = clamp((t - w.printAt[10] - Math.hypot(b.m * W - w.origin[0], b.n * H - w.origin[1]) * LAG) / .05);
      b.hidden = !(t - w.printAt[0] - Math.hypot(b.m * W - w.origin[0], b.n * H - w.origin[1]) * LAG > 0);
      if (rogue && (S.phase === 'bare' || S.phase === 'home')) { b.printed = 1; b.hidden = false; }
      if (S.phase === 'print' && b.m === 0 && b.n === 0 && b.k === -1) { b.printed = 1; b.hidden = false; }
      // A press startles the whole wall: up, wings out, down again. A late bird is late for this too, which is the easiest way to catch him.
      const f = (t - S.pressed - (rogue && S.phase === 'late' ? .5 : 0)) * 1.35, startle = f > 0 && f < 1 && S.phase !== 'riot' ? smooth(0, .12, f) * (1 - smooth(.55, 1, f)) : 0;
      let yaw = S.look.yaw, pitch = S.look.pitch, beak = beakU, blink = blinkU(S.blinkAt || 0), hopY = startle * .07;
      b.spread = startle * .95; b.tail = startle * .5; b.flap = startle * (.35 + Math.sin(f * 34) * .75);
      b.flat -= startle * .85; b.z += startle * .12;
      if (S.phase === 'bare' || S.phase === 'home') {
        // Alone, he looks at the pointer itself.
        const dx = p.wx - (b.x + .2), dy = p.wy - (b.y + .15), on = p.power;
        yaw = clamp(Math.atan2(.35, dx), 0, 1.9) * on + (1 - on) * (.5 + .5 * Math.sin(t * .7)) * 1.1;
        pitch = clamp(Math.atan2(dy, Math.hypot(dx, .35)) - .12, -.7, .6) * on;
        blink = blinkU(Math.floor(t / 2.9) * 2.9 + .4);
        b.yaw = mix(b.yaw, yaw, ease(dt, 8)); b.pitch = mix(b.pitch, pitch, ease(dt, 8));
        beak = S.solo && S.t - S.solo < LOOP * 2 * STEP ? sing(S.t - S.solo) : 0; hopY = 0;
        if (beak) b.pitch = mix(b.pitch, .3, ease(dt, 6));
      } else if (rogue && S.phase === 'late') {
        // A beat behind, and looking at you.
        blink = blinkU((S.blinkAt || 0) + .55);
        beak = sing(songT - STEP * 2);
        const e = smooth(5, 12, S.pt);
        b.yaw = mix(b.yaw, mix(S.look.yaw, 1.25, e), ease(dt, 4)); b.pitch = mix(b.pitch, mix(S.look.pitch, .05, e), ease(dt, 4));
        hopY += Math.max(0, Math.sin(t * 7)) * .035 * smooth(12, 16, S.pt);
      } else if (S.phase === 'riot' || S.phase === 'form' && S.host === b || S.phase === 'thief' && S.pt > 1.4 && Math.hypot(S.rogue.x - b.x, S.rogue.y - b.y) < .9) {
        // Everybody looks at him.
        const r = S.rogue, f = b.k > 0 ? -1 : 1, dx = (r.x - b.x) * f, dy = r.y - b.y - .1;
        const k = S.phase === 'riot' ? ease(dt, 7) * step(S.pt, Math.hypot(r.x - b.x, dy) * .13 + .5) : ease(dt, 6);
        b.yaw = mix(b.yaw, clamp(Math.atan2(.25, dx), 0, 2.5), k); b.pitch = mix(b.pitch, clamp(Math.atan2(dy, Math.hypot(dx, .2)) - .2, -.8, .9), k);
        beak *= S.phase === 'riot' ? 0 : 1; hopY = 0;
      } else { b.yaw = yaw; b.pitch = pitch; }
      b.beak = beak; b.blink = blink; b.puff = beak * .5;
      b.oy = hopY;
      // The wave gets here.
      if (w.wave[3] && w.wave[2] - .25 > Math.hypot(b.x - w.wave[0], b.y - w.wave[1])) {
        b.wait = b.wait ?? Math.random() * .35;
        if ((b.wait -= dt) < 0) leave(b);
      }
    } else if (b.mode === 'hop') {
      const h = b.hop; h.t += dt / h.dur;
      const u = clamp(h.t), s = u * u * (3 - 2 * u), arc = Math.sin(Math.PI * u);
      b.x = mix(h.a[0], h.b[0], s); b.y = mix(h.a[1], h.b[1], s) + arc * .35; b.z = mix(h.a[2], h.b[2] + near.alive * .3, s) + arc * .75;
      const air = smooth(0, .16, u) * (1 - smooth(.86, 1, u));
      b.spread = air; b.tail = air; b.flat = 1 - smooth(0, .12, u) * (1 - smooth(.9, 1, u));
      const face = quat(h.side > 0 ? -.35 : Math.PI + .35, .3 + .3 * Math.cos(u * Math.PI), h.side * -.25);
      b.q = nlerp(nlerp(h.q0, face, smooth(0, .25, u)), h.q1, smooth(.75, 1, u));
      b.phase += dt * 62; b.flap = Math.sin(b.phase) * 1.05 + .2;
      b.beak = 0; b.blink = 0; b.yaw = mix(b.yaw, 0, ease(dt, 8)); b.pitch = mix(b.pitch, 0, ease(dt, 8)); b.oy = 0;
      if (u >= 1) { b.mode = 'perch'; b.t = 0; b.spread = 0; b.flap = 0; h.then(); }
    } else if (b.mode === 'perch') {
      b.oy = Math.max(0, Math.sin(t * 9)) * .03 * (Math.sin(t * 1.3) > .6 ? 1 : 0);
      b.blink = blinkU(Math.floor(t / 2.3) * 2.3 + .7);
      b.puff *= Math.exp(-dt * 2);
      const look = Math.sin(t * 1.1) > 0 ? 1.3 : .3;
      b.yaw = mix(b.yaw, look, ease(dt, 7)); b.pitch = mix(b.pitch, b.berry ? .5 : Math.sin(t * .8) * .25, ease(dt, 7));
      b.beak = b.berry ? .55 : S.phase === 'riot' && S.pt > .4 && S.pt < 3 ? sing((S.pt - .4)) : sing(songT - STEP * 3);
      if (S.phase === 'riot' && S.pt > 3.1) leave(b);
    } else if (b.mode === 'return') {
      const u = clamp((S.pt - 5.4) / 3.6), e = 1 - (1 - u) ** 1.7, [gx, gy] = slotXY(0, 0, -1);
      b.x = mix(b.from[0], gx, e) + Math.sin(u * 9) * .5 * (1 - u); b.y = mix(b.from[1], gy, e) + Math.sin(u * 7) * .35 * (1 - u); b.z = mix(b.from[2], .1, e);
      const down = smooth(.9, 1, u);
      b.spread = 1 - down; b.tail = .6 * (1 - down); b.flat = smooth(.92, 1, u);
      b.q = nlerp(quat(mix(-1.5, -.9, u), .1 + .25 * u, Math.sin(u * 9) * .3), quat(0, .35, 0), smooth(.72, .97, u));
      b.phase += dt * 40; b.flap = mix(Math.sin(b.phase) * .95 + .15, .2, smooth(.3, .45, u) * (1 - smooth(.6, .7, u)));
    } else fly(b, dt, joined++);
  }
  // Indoors, the ones in view give each other room.
  if (S.phase === 'riot' || S.phase === 'flight') {
    const f = S.birds.filter(b => b.mode === 'fly' && b.seen);
    for (let i = 0; i < f.length; i++) for (let j = 0; j < i; j++) {
      const a = f[i], b = f[j], dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > .36 || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), k = (.6 - d) / d * 14 * dt;
      a.vx += dx * k; a.vy += dy * k; a.vz += dz * k * .5; b.vx -= dx * k; b.vy -= dy * k; b.vz -= dz * k * .5;
    }
  }
}
const step = (a, b) => a >= b ? 1 : 0;

function leave(b) {
  if (b.mode === 'wall') { vacate(b.w, b.m, b.n, b.k); b.w.slots.delete(key(b.m, b.n, b.k)); }
  b.mode = 'fly'; b.t = 0; b.oy = 0;
  b.vx = (Math.random() - .5) * 1.2; b.vy = .5 + Math.random() * .5; b.vz = 1.2 + Math.random();
  b.seat = seats++;
  b.ang = b.way * TAU / WALLS + Math.random() * 1.15;   // out of doors each colourway keeps together
  sound.flutter(S.ptr, b, .3);
}

function fly(b, dt, rank) {
  const c = S.cam, t = S.t, p = S.ptr, out = S.phase === 'outdoors' || S.phase === 'home';
  const up = smooth(0, .25, b.t), wide = Math.min(aspect, 1.7);
  b.flat = 1 - up; b.spread = mix(b.spread, 1, ease(dt, 9)); b.tail = mix(b.tail, .55, ease(dt, 3));
  // Where this bird would like to be. Indoors: in a loose turning ring ahead of the camera, so the way through stays clear,
  // with the overflow keeping pace out of sight. Outdoors: all together in one folding cloud.
  let x, y, z;
  const half = Math.tan(c.fov / 2);
  if (out) {
    const u = b.ang + S.sky.t * (.42 + .06 * b.rad), v = b.wob, far = S.phase === 'home' ? S.pt * 5 : 0;
    const dep = 9 + 5 * smooth(0, 12, S.pt) + far + Math.sin(v * 3 + t * .5) * 2.6, s = half * dep;
    const fold = Math.sin(t * .6 + b.rad * 5), R = (.3 + .7 * b.rad) * s * .62;
    x = c.x - Math.sin(c.yaw) * dep + (p.sx - .5) * s * 1.9 * wide + Math.cos(u) * R * 1.5 + Math.sin(u * 2 + t * .7) * R * .4;
    y = c.y + Math.sin(c.pitch) * dep + (.42 - p.sy) * s * 1.5 + s * .22 + Math.sin(u) * R * .62 * fold + Math.sin(u + t * .5) * R * .25;
    z = c.z - dep - Math.cos(u) * R * .5;
  } else {
    const seen = b.seen = rank < 30 || b.lot < 14 / S.birds.length, i = b.seat;
    const dep = 1.5 + 2.9 * ((i * .618034) % 1), turn = i * 2.39996 + t * .3 + .3 * Math.sin(b.wob + t * .5), s = half * dep;
    const rad = seen ? (.52 + .42 * b.rad) * s : (1.9 + .5 * b.rad) * s;
    x = c.x - Math.sin(c.yaw) * dep + (p.sx - .5) * s * .5 * wide + Math.cos(turn) * rad * Math.max(.9, wide);
    y = c.y + Math.sin(c.pitch) * dep + (.5 - p.sy) * s * .5 + Math.sin(turn) * rad;
    z = c.z - dep + Math.sin(turn * 2 + b.wob) * .25;
    if (S.phase === 'riot') z = Math.min(z, 3.4);
    for (let i = S.near; i < S.walls.length; i++) {
      const w = S.walls[i];
      if (!w.open && z < w.z + .6) z = w.z + .6 + Math.sin(b.wob + t * 3) * .12;
      const near = Math.exp(-(((b.z - w.z) * 2.1) ** 2));
      if (w.open && near > .02 && b.z > w.z - .5) {
        const s = slotAt(b.x, b.y), [hx, hy] = slotXY(s.m, s.n, s.k);
        x = mix(x, hx, near); y = mix(y, hy - .02, near);
      }
    }
  }
  const k = 1.6 + 2.6 * smooth(0, 1.6, b.t);
  const ax2 = (x - b.x) * k * 2.2 - b.vx * 3.4, ay2 = (y - b.y) * k * 2.2 - b.vy * 3.4, az2 = (z - b.z) * k * 2.2 - (b.vz + (c.speed || 0) * (S.phase === 'flight' || out ? 1 : 0)) * 3.4;
  const lim = v => clamp(v, -16, 16);
  b.vx += lim(ax2) * dt; b.vy += lim(ay2) * dt; b.vz += lim(az2) * dt;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  // Head for where it is going, but always partly onward.
  const dx = b.vx, dy = b.vy * .6, dz = b.vz - 1.1, l = Math.hypot(dx, dy, dz) || 1;
  b.roll = mix(b.roll, clamp(-lim(ax2) * .09, -1, 1), ease(dt, 5));
  b.q = nlerp(b.q, quat(Math.atan2(-dz, dx), Math.asin(dy / l), b.roll), ease(dt, 7) * up);
  const glide = smooth(.35, .75, Math.sin(b.wob + t * (.6 + b.rad * .5)));
  b.phase += dt * 27 * b.rate; b.flap = mix(Math.sin(b.phase) * .95 + .12, .16 + Math.sin(b.phase * .2) * .06, glide * smooth(1, 2, b.t));
  b.yaw *= Math.exp(-dt * 5); b.pitch *= Math.exp(-dt * 5); b.blink = 0;
  b.beak = sing(sound.time(t) - STEP * b.lag) * .9;
  b.puff = 0;
}

// ---------- frame ----------

// Where the pointer falls on the nearest wall.
function aim() {
  const c = S.cam, p = S.ptr, w = S.walls[Math.min(S.near, S.walls.length - 1)], h = Math.tan(c.fov / 2) * Math.max(.1, c.z - w.z);
  p.wx = c.x + (p.sx - .5) * 2 * h * aspect; p.wy = c.y + (.5 - p.sy) * 2 * h;
}

function update(dt) {
  S.t += dt; S.sky.t += dt;
  const c = S.cam, p = S.ptr;
  // Before anyone touches it, a hand wanders over the wall by itself.
  const idle = S.t - p.last > 5;
  if (idle && S.phase !== 'bare') {
    const u = S.t * .5;
    p.sx = mix(p.sx, .5 + .2 * Math.sin(u * 1.1) + .06 * Math.sin(u * 2.7), ease(dt, 1.5)); p.sy = mix(p.sy, .48 + .16 * Math.sin(u * 1.7 + 1), ease(dt, 1.5));
  } else { p.sx = mix(p.sx, p.x, ease(dt, 16)); p.sy = mix(p.sy, p.y, ease(dt, 16)); }
  const lively = { bare: idle ? 0 : 1, print: .0 }[S.phase] ?? 1;
  p.power = mix(p.power, lively, ease(dt, 3));
  story(dt);
  aim();
  S.ring.r += dt * 1.25; S.ring.a *= Math.exp(-dt * 1.5);
  S.shake *= Math.exp(-dt * 9);
  if (S.phase === 'flight' || S.phase === 'riot') {
    for (let i = S.near; i < WALLS; i++) {
      const v = S.walls[i];
      if (i > 0 && i === S.near && v.hit < 0) {
        thin();
        fillSlots(v, ...viewRect(v.z, 1));
        const lead = S.birds.filter(b => b.mode === 'fly' && b.z < v.z + .9);
        if (lead.length > 3) {
          v.hit = S.t; v.wave = [lead.reduce((a, b) => a + b.x, 0) / lead.length, lead.reduce((a, b) => a + b.y, 0) / lead.length, 0, 1];
          sound.burst(i);
        }
      }
      if (v.hit >= 0) {
        if (i > 0) v.wave[2] += dt * (2.2 + (S.t - v.hit) * 3);
        if (!v.open && S.t - v.hit > (i ? .55 : 1.6)) v.open = true;
        v.alive = mix(v.alive, .3, ease(dt, 1));
      }
    }
  }
  moveBirds(dt);
  // Birds left behind the camera are gone.
  for (let i = S.birds.length - 1; i >= 0; i--) { const b = S.birds[i]; if (b.z > c.z + 1.5 && b !== S.rogue) S.birds.splice(i, 1); }
}

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight;
  let k = dpr * scale;
  k = Math.min(k, Math.sqrt(2.1e6 / (w * h)));
  const pw = Math.max(2, Math.round(w * k)), ph = Math.max(2, Math.round(h * k));
  aspect = w / h;
  if (pw === vw && ph === vh) return;
  vw = pw; vh = ph;
  canvas.width = vw; canvas.height = vh;
  main?.free();
  main = target(gl, vw, vh, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)));
}

function render() {
  const c = S.cam, far = 60, near = clamp(Math.abs(c.z - (S.walls[S.near]?.z ?? c.z)) * .07, .02, .3);
  const jolt = CALM ? 0 : S.shake * .05;
  const eye = [c.x, c.y, c.z - jolt], P = persp(c.fov, aspect, near, far), V = view(eye, c.yaw, c.pitch, c.roll), vp = mul(P, V);
  const folded = nearest(S.ptr.wx, S.ptr.wy);
  const base = {
    vp, eye, time: S.t, light: [-.5, .62, .62], ptr: [...folded, S.ptr.power, 0], ring: [S.ring.x, S.ring.y, S.ring.r, S.ring.a], part: 0,
  };
  const forWall = (w, first) => ({
    ...base, way: w.way, wallZ: w.z, vac: w.tex, alive: w.alive, wave: w.wave, printAt: w.printAt, print: [S.t, w.origin[0], w.origin[1], LAG],
    bloom: first ? S.bloom : 0, ptr: first ? base.ptr : [0, 0, 0, 0], ring: first ? base.ring : [0, 0, 0, 0], holes: w.gone, part: first && (S.phase === 'flight' || S.phase === 'home' && S.pt < 6) ? 1 : 0,
  });
  for (const w of S.walls) if (w.dirty) {
    gl.bindTexture(gl.TEXTURE_2D, w.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, w.vac);
    w.dirty = false;
  }
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  const n = S.near, next = S.walls[n + 1];
  if (next && S.bakedFor !== next) {
    wall.bake(bakeA, { ...forWall(next, false), alive: .25, print: [1e3, 0, 0, 0], berries: true });
    S.bakedFor = next;
  }

  // While every repeat is doing the same thing, one repeat is all there is to draw.
  const same = ['unison', 'late', 'thief', 'form'].includes(S.phase) || S.phase === 'riot' && S.pt < 3;
  if (same) {
    const px = Math.min(1024, Math.round(1.2 * vh / (2 * Math.tan(c.fov / 2) * (c.z - S.walls[0].z)) * 2 * W / 32) * 32);
    if (bakeB?.w !== px) { bakeB?.free(); bakeB = tile(px); }
    wall.bake(bakeB, { ...forWall(S.walls[0], true), print: [1e6, 0, 0, 0] });
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, main.ms);
  gl.viewport(0, 0, vw, vh);
  gl.clearColor(.05, .04, .05, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  // Birds first: cheap, near, and they hide a lot of wall.
  let k = 0;
  for (const b of S.birds) {
    if (b.hidden || k >= MAXB) continue;
    if (b.mode === 'fly') {
      const d = c.z - b.z, h = Math.max(0, d) * Math.tan(c.fov / 2) + .5;
      if (d < .1 || Math.abs(b.y - c.y - Math.tan(c.pitch) * d) > h || Math.abs(b.x - c.x + Math.tan(c.yaw) * d) > h * aspect + .3) continue;
    }
    birds.data.set([b.x, b.y + (b.oy || 0), b.z, b.scale, b.q[0], b.q[1], b.q[2], b.q[3], b.flat, b.spread, b.flap, b.tail,
      (b.mode === 'fly' || b.q[1] * b.q[1] < .5 ? 1 : -1) * b.yaw, b.pitch, b.beak, b.blink, b.way, b.puff, b.berry, b.printed], STRIDE * k++);
  }
  birds.draw(base, k, { distant: !S.walls[n] || S.phase === 'home' && S.pt < 5 });
  if (S.walls[n]) {
    const w = S.walls[n], s = forWall(w, true), r = viewRect(w.z, .3);
    if (same) {
      wall.leaves(s, motifsIn(...r), [3]);
      wall.baked(bakeB, s, r);
    } else if (c.z > w.z + .01) {
    s.coarse = c.z - w.z > 5.5 * vw / 1900 * Math.tan(FOV / 2) / Math.tan(c.fov / 2);
    wall.leaves(s, motifsIn(...r));
    wall.ground(s, r);
    }
  }
  if (next) wall.baked(bakeA, forWall(next, false), viewRect(next.z, 2));
  else outdoors.draw({ cam: c, aspect, time: S.t, travel: S.sky.travel, x: S.sky.x, y: S.sky.y });
  main.resolve();

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, vw, vh);
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(finish.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, main.color); gl.uniform1i(finish.u.uCol, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, main.depth); gl.uniform1i(finish.u.uDep, 1);
  gl.uniform4f(finish.u.uLens, near, far, Math.tan(c.fov / 2), aspect);
  S.slant = mix(S.slant, S.phase === 'outdoors' ? .12 : .62, .05);
  gl.uniform3f(finish.u.uSlant, -.52, .62, S.slant);
  const fly = S.phase === 'flight' || S.phase === 'outdoors' ? 1 : S.phase === 'riot' ? smooth(3, 6, S.pt) : 0;
  gl.uniform4f(finish.u.uLamp, mix(S.ptr.sx, .5, .4), mix(1 - S.ptr.sy, .6, .4), S.lamp * (1 - fly * .55), .22);
    const out = S.phase === 'outdoors' || S.phase === 'home';
  if (out) gl.uniform4f(finish.u.uFog, .93, .84, .66, .03); else gl.uniform4f(finish.u.uFog, .07, .055, .08, mix(.04, .12, fly));
  gl.uniform2f(finish.u.uFogAt, out ? 6 : S.phase === 'flight' ? 3.2 : c.z - S.walls[n].z + .5, out ? .6 : .8);
  gl.bindVertexArray(wall.quad);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.bindVertexArray(null);
}

const tile = w => target(gl, w, Math.round(w * H / W), 4, { mips: true, wrap: gl.REPEAT });

function init() {
  wall = createWall(gl);
  birds = createBirds(gl, wall.palTex, MAXB);
  outdoors = createOutdoors(gl, wall.quad);
  finish = program(gl, screenVS, finishFS);
  sound = createSound(S);
  // The thrush-shaped die: a bird pressed flat, white on black.
  const m = target(gl, 512, 512, 4, { mips: true }), box = .46;
  gl.bindFramebuffer(gl.FRAMEBUFFER, m.ms);
  gl.viewport(0, 0, 512, 512);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  birds.data.set([0, 0, 0, BIRD.scale, ...quat(Math.PI, .35, 0), 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  birds.draw({ vp: ortho(-box, box, -box, box, -2, 2), eye: [0, 0, 5], light: [0, 0, 1] }, 1, { silhouette: 1 });
  m.resolve();
  gl.bindTexture(gl.TEXTURE_2D, m.color);
  gl.generateMipmap(gl.TEXTURE_2D);
  wall.setMask(m.color);
  bakeA = tile(1024);
  resize();
  reset();
  go('bare');
}

// Trades resolution for frame rate, slowly and in steps.
const SIZES = [1, .84, .7, .58];
let size = 0, slow = 0, fast = 0, ups = 0;
function pace(gap) {
  if (gap > 250 || S.t < 2) return;
  slow = mix(slow, gap > 21 ? 1 : 0, .03); fast = mix(fast, gap < 17.5 ? 1 : 0, .01);
  if (slow > .6 && size < SIZES.length - 1) { size++; slow = fast = 0; }
  else if (fast > .97 && size > 0 && ups < 3) { size--; ups++; slow = fast = 0; }
  scale = SIZES[size];
}

function start() {
  init();
  let last = performance.now();
  const loop = now => {
    const gap = now - last, dt = Math.min(.05, gap / 1000); last = now;
    pace(gap);
    resize(); update(dt); render();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  addEventListener('pointermove', e => point(e));
  addEventListener('pointerdown', e => { point(e); S.ptr.sx = S.ptr.x; S.ptr.sy = S.ptr.y; aim(); sound.unlock(); press(e.pointerType === 'touch'); });
  addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ' || e.repeat) return;
    // From the keyboard, a press always lands on the right bird.
    const p = S.ptr, b = S.rogue; sound.unlock();
    if (b && b.mode !== 'hop') { p.wx = b.x; p.wy = b.y; }
    press(false);
  });
}
function point(e) { const p = S.ptr; p.x = e.clientX / innerWidth; p.y = e.clientY / innerHeight; p.last = S.t; if (!p.used) { p.used = true; p.sx = p.x; p.sy = p.y; } }

if (gl) {
  start();
  // If the GPU goes away and comes back, begin again.
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => location.reload());
} else {
  document.getElementById('sorry').style.display = 'grid';
  label.remove();
}
