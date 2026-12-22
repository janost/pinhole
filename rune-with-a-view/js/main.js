// The director: night shift -> the rune opens -> through the ice -> a short summer -> night again.
'use strict';

const $ = (s) => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PALETTES = [
  [[1, .93, .95], [1, .42, .62], [.86, .10, .38]], [[1, .86, .30], [1, .96, .86], [1, .40, .22]], [[.62, .36, .95], [.86, .72, 1], [1, 1, 1]],
  [[1, .16, .10], [1, .52, .10], [1, .92, .74]], [[.96, .97, 1], [1, .74, .84], [1, .88, .42]], [[1, .30, .52], [1, .66, .36], [.72, .22, .78]],
];
const GROUND = [[[.095, .150, .034], [.150, .085, .125]], [[.115, .165, .03], [.26, .21, .04]], [[.08, .145, .045], [.15, .135, .05]]];
const PAINTS = [[.95, .43, .012], [.96, .50, .015], [.93, .35, .010]];
const FORECAST = ['SUMMER ON ALL ROUTES', 'JULY, BRIEFLY', 'NO GRITTING EXPECTED', 'LILIES. DRIVE WITH CARE', 'MILD, WITH LARKS', 'HARD SHOULDER IN BLOOM'];

const S = {
  side: 1, phase: 'intro', t: 0, time: 0, sim: 0, dt: 0, bt: 0, moon: V.norm([-.42, .50, -.80]), pal: PALETTES[0], paint: PAINTS[0],
  cur: null, oth: null, truck: new Truck(), truckOn: true, lit: 1, susp: 0, lights: {}, poles: true, lilies: false, shardsOn: false, shardSide: -1, hitW: [0, 0], hit: [0, 0],
  guide: 0, winK: .66, cov: .5, pulse: 0, hole: [0, 0, 0, 0], shaft: 1.35, vk: .5, nearF: 34, volOn: true, flakes: 1, fluff: 0, drift: [0, 0, 0], wind: [3, -3, 1],
  exp: 1, wet: 0, flash: 0, bloom: .05, fade: 0, warm: 0, field: {}, wave: {}, cam: null,
};
let R, job, order, night = 0;
const half = (day) => ({ day, snow: day ? 0 : 1, ice: day ? 0 : 1, elev: 45, az: .8, mix: 0, slot: 0, autumn: 0, ceil: .55, grass: GROUND[0][0], heath: GROUND[0][1], deep: [.006, .030, .032] });

/* ---------- camera: a critically damped rig with a roll of its own ---------- */
const cam = { eye: [-7.5, 1.7, 50], vel: [0, 0, 0], tgt: [0, 1.6, 64], tv: [0, 0, 0], roll: 0, fov: .92, fovT: .92, shake: 0, yaw: Math.PI };
function chaseTo(eye, tgt, w, dt, wt = w) {
  for (const [p, v, g, k] of [['eye', 'vel', eye, w], ['tgt', 'tv', tgt, wt]]) for (let i = 0; i < 3; i++) {
    const e = Math.exp(-k * dt), d = cam[p][i] - g[i], q = (cam[v][i] + k * d) * dt; cam[v][i] = (cam[v][i] - k * q) * e; cam[p][i] = g[i] + (d + q) * e;
  }
}
function finishCam(dt) {
  cam.fov += (cam.fovT - cam.fov) * Math.min(1, dt * 2.2);
  cam.shake *= Math.exp(-dt * 2.4);
  const s = calm ? 0 : cam.shake, n = (k) => (Math.sin(S.time * 31 + k * 9) + Math.sin(S.time * 47 + k * 5)) * .5 * s, eye = V.add(cam.eye, [n(1) * .5, n(2) * .5, n(3) * .5]);
  if (Math.abs(eye[1]) < .35) eye[1] = .35 * Math.sign(eye[1] || 1);
  const b = V.norm(V.sub(eye, V.add(cam.tgt, [n(4), n(5), 0]))), r0 = V.norm(V.cross([0, 1, 0], b)), u0 = V.cross(b, r0), c = Math.cos(cam.roll + n(6) * .02), q = Math.sin(cam.roll + n(6) * .02);
  const r = V.add(V.mul(r0, c), V.mul(u0, q)), u = V.sub(V.mul(u0, c), V.mul(r0, q));
  const asp = innerWidth / innerHeight; // tall screens get a taller lens
  S.cam = { eye, r, u, b, fov: 2 * Math.atan(Math.tan(cam.fov / 2) * clamp(1.15 / asp, 1, 1.65)) };
}

/* ---------- input ---------- */
const input = { held: false, x: 0, y: 0, keys: {}, last: -1e9, any: false };
const now = () => performance.now() / 1000;
function touch() { input.last = now(); if (!input.any) { input.any = true; Sound.start(); if (S.phase === 'intro') S.go = true; } }
addEventListener('pointerdown', (e) => { if (e.button) return; input.held = true; input.x = e.clientX; input.y = e.clientY; touch(); });
addEventListener('pointermove', (e) => { input.x = e.clientX; input.y = e.clientY; if (input.held) touch(); });
for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, () => { input.held = false; });
const KEYS = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b' };
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (KEYS[e.code]) { input.keys[KEYS[e.code]] = true; touch(); e.preventDefault(); }
  else if (e.code === 'Space' || e.code === 'KeyH') { if (!e.repeat) { touch(); Sound.horn(); cam.shake = Math.max(cam.shake, .06); } e.preventDefault(); }
  else if (e.code === 'KeyM') { touch(); Sound.mute(); }
});
addEventListener('keyup', (e) => { if (KEYS[e.code]) input.keys[KEYS[e.code]] = false; });
addEventListener('contextmenu', (e) => e.preventDefault());

// Where the pointer meets the ice, in the current side's frame.
function aim() {
  const c = S.cam, asp = innerWidth / innerHeight, x = (input.x / innerWidth * 2 - 1) * Math.tan(c.fov / 2) * asp, y = (1 - input.y / innerHeight * 2) * Math.tan(c.fov / 2);
  const d = V.norm(V.add(V.add(V.mul(c.r, x), V.mul(c.u, y)), V.mul(c.b, -1)));
  const t = d[1] < -.02 ? Math.min(-c.eye[1] / d[1], 160) : 160; return [c.eye[0] + d[0] * t, c.eye[2] + d[2] * t];
}
// Lane assist: the heading error to untreated road just ahead, if the driver is already more or less on it.
function lane(T, e) {
  let best = null, bd = 17;
  if (S.phase === 'drive') for (const s of job.samples) if (!s.done) { const dx = s.x - T.x, dz = s.z - T.z, d = Math.hypot(dx, dz); if (d < bd && d > 7 && Math.abs(wrapPi(Math.atan2(dx, dz) - T.yaw)) < .55) { bd = d; best = wrapPi(Math.atan2(dx, dz) - T.yaw); } }
  return best === null || Math.abs(e) > .6 ? e : lerp(e, best, .55);
}
function controls(dt) {
  const T = S.truck, k = input.keys, keyed = k.l || k.r || k.f || k.b;
  if (S.phase === 'drive' && night === 0 && S.t < 2.4) return job.autopilot(T, dt); // the camera is still coming round
  if (keyed || input.held) job.route = []; // whoever takes over next plans from here
  if (keyed) return [k.l || k.r ? (k.l ? 1 : 0) - (k.r ? 1 : 0) : clamp(lane(T, 0) * 2, -.6, .6), k.b ? -1 : k.f ? 1 : .7];
  if (input.held) { const p = aim(), e = lane(T, wrapPi(Math.atan2(p[0] - T.x, p[1] - T.z) - T.yaw)), d = Math.hypot(p[0] - T.x, p[1] - T.z); return [clamp(e * 2.4, -1, 1), d < 4 ? 0 : Math.abs(e) > 1.6 ? .5 : clamp(d / 14, .35, 1)]; }
  if (now() - input.last < 5 && input.any) return [0, 0];
  if (S.phase === 'drive') return job.autopilot(T, dt);
  // summer: wander in long curves
  const a = S.t * .13 + 2, tx = Math.sin(a * 1.7) * 62, tz = Math.cos(a * 1.1) * 62, e = wrapPi(Math.atan2(tx - T.x, tz - T.z) - T.yaw); return [clamp(e * 1.5, -.7, .7), .75];
}

/* ---------- words ---------- */
let sayTimer;
function say(html, secs, cls = '') { const el = $('#say'); clearTimeout(sayTimer); el.className = ''; el.innerHTML = html; void el.offsetWidth; el.className = 'on ' + cls; sayTimer = setTimeout(() => el.classList.remove('on'), secs * 1000); }
const gl2 = $('#glyph').getContext('2d');
function drawGlyph() {
  const c = gl2, W = 132, H = 168, r = job.rune; c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, W, H); c.save(); c.translate(W / 2, H / 2);
  const k = 128 / RUNE_SIZE, day = S.cur.day; c.lineJoin = 'miter'; c.lineCap = 'butt'; c.strokeStyle = 'rgba(235,240,245,.26)'; c.lineWidth = 5;
  for (const p of job.paths) { c.beginPath(); p.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](x * k, z * k)); c.stroke(); }
  c.strokeStyle = '#ffe2a6'; c.beginPath();
  for (let i = 1; i < job.samples.length; i++) { const a = job.samples[i - 1], b = job.samples[i]; if (a.stroke === b.stroke && a.done && b.done) { c.moveTo(a.x * k, a.z * k); c.lineTo(b.x * k, b.z * k); } } c.stroke();
  if (S.phase === 'drive' && day < .5) { c.fillStyle = '#ff9a1f'; c.save(); c.translate(clamp(S.truck.x * k, -62, 62), clamp(S.truck.z * k, -80, 80)); c.rotate(-S.truck.yaw); c.beginPath(); c.moveTo(0, 7); c.lineTo(4.6, -5); c.lineTo(-4.6, -5); c.fill(); c.restore(); }
  c.restore();
}

/* ---------- one night ---------- */
function pickSummer(o, n) {
  const r = rng(n * 7919 + 13); Object.assign(o, { elev: n === 0 ? 36 : 30 + r() * 26, az: n === 0 ? .62 : (r() < .5 ? 1 : -1) * (.45 + r() * .55), cover: n === 0 ? .44 : .30 + r() * .30, seed: n === 0 ? 3.1 : r() * 40 });
  [o.grass, o.heath] = GROUND[n % GROUND.length]; o.autumn = 0; o.mix = 0; o.slot = 0;
}
function bakeFor(h, o, elev, done) { R.bakeSky(R.sky[h][o.slot], sunDir(elev, o.az), o.cover, o.seed, done); }
const worldSun = (h, o) => { const d = sunDir(Math.max(o.elev, 3), o.az); return [d[0] * h, d[1], d[2]]; };

function beginNight() {
  const rune = FUTHARK[order[night % 24]]; job = new Job(rune);
  R.setRune(job.paths, S.side); R.paint(rune.truck, 'GRITTING'); R.lightStone(-1, 0, rune.id);
  S.paint = PAINTS[night % 3]; S.poles = true; S.poleUp = 0; R.updPoles(0); S.cov = .38 + .22 * rng(night + 5)(); S.jobT = 0;
}
function placeAtStart() {
  const p = job.paths[0], d = V.norm([p[1][0] - p[0][0], 0, p[1][1] - p[0][1]]), T = S.truck; T.x = p[0][0] - d[0] * 3; T.z = p[0][1] - d[2] * 3; T.yaw = Math.atan2(d[0], d[2]);
}
function setPhase(p) { S.phase = p; S.t = 0; }

function chaseCam(dt, tight = 1.5) {
  const T = S.truck, f = [Math.sin(T.yaw), Math.cos(T.yaw)];
  cam.yaw = wrapPi(cam.yaw + wrapPi(T.yaw - cam.yaw) * Math.min(1, dt * 1.35));
  const s = [Math.sin(cam.yaw), Math.cos(cam.yaw)], wide = S.phase === 'drive' ? job.progress : .2, D = 16.5 + wide * 6, Hh = 5.8 + wide * 4.6 + (S.phase === 'summer' ? -.8 : 0);
  chaseTo([T.x - s[0] * D, Hh, T.z - s[1] * D], [T.x + f[0] * 4 + s[0] * 5, 1.2, T.z + f[1] * 4 + s[1] * 5], tight * 1.6, dt, tight * 2.4); cam.fovT = .92 + T.speed * .006;
}

function stepIntro(dt) {
  const T = S.truck, a = S.t * .045; cam.fovT = .80;
  const e = [T.x - 5.6 - a * 3.2, 1.55 + S.t * .035, T.z - 12.5 + a * 1.5]; chaseTo(e, [T.x + 1.4, 2.15, T.z], 1.2, dt);
  S.guide = sstep(1, 4, S.t) * .8;
  if (S.go || S.t > 9) { setPhase('drive'); $('#title').classList.remove('on'); cam.yaw = T.yaw; announce(); }
}
let nameTimer;
function announce() {
  const r = job.rune, el = $('#name'); clearTimeout(nameTimer); el.className = '';
  el.innerHTML = `<div>${svgText(r.name, 34)}</div><div>${svgText(r.meaning, 16)}</div><div class="low">${svgText("TONIGHT'S GRITTER: " + r.truck, 13)}</div>`;
  void el.offsetWidth; el.className = 'on'; nameTimer = setTimeout(() => el.classList.remove('on'), 9000); $('#hud').classList.add('on');
}

function salt(dt, T, amount) {
  const rear = T.point(-3.85); S.saltAcc = (S.saltAcc || 0) + dt * 620 * amount;
  while (S.saltAcc > 1) { S.saltAcc--; const a = Math.random() * 6.2832, v = 3.5 + Math.random() * 6; if (Math.cos(a - T.yaw) > .55) continue;
    R.emit([rear[0] + Math.sin(a) * .35, .64, rear[1] + Math.cos(a) * .35], S.sim - Math.random() * dt, [Math.sin(a) * v + T.vx * .55, .5 + Math.random() * 2.3, Math.cos(a) * v + T.vz * .55], 0, .014 + Math.random() * .016, 1.1 + Math.random() * .8); }
}
function sow(dt, T) {
  const rear = T.point(-3.85); S.saltAcc = (S.saltAcc || 0) + dt * 130 * clamp(T.speed / 8);
  while (S.saltAcc > 1) { S.saltAcc--; const a = Math.random() * 6.2832, v = 4 + Math.random() * 9; if (Math.cos(a - T.yaw) > .5) continue; R.emit([rear[0], .9, rear[1]], S.sim, [Math.sin(a) * v + T.vx * .4, 2 + Math.random() * 5, Math.cos(a) * v + T.vz * .4], 2, .035 + Math.random() * .04, 3 + Math.random() * 3); }
}

function stepDrive(dt) {
  const T = S.truck, [st, g] = controls(dt); T.drive(dt, st, g, S.side, false); S.jobT += dt;
  T.spin += dt * (10 + T.speed); const sp = clamp(T.speed / 4); salt(dt, T, sp * .9 + .1); S.spread = sp;
  const q = T.point(-3.85), hit = job.cover(q[0], q[1]);
  if (hit.length) { S.pinged = (S.pinged || 0) + hit.length; if (S.pinged >= 2) { S.pinged = 0; const h = hit[0]; Sound.note(.5 - h.z / RUNE_SIZE, clamp(h.x / 60, -1, 1), job.progress); } }
  S.guide += (.8 - S.guide) * Math.min(1, dt * .8); S.vk += (.42 + job.progress * .3 - S.vk) * dt;
  chaseCam(dt);
  if (job.complete) { setPhase('rite'); S.liftX = T.x; S.liftZ = T.z; $('#hud').classList.remove('on'); Sound.rise(DROP); R.lightStone(job.rune.id, 1, -1); }
}

const LIFT = 17, DROP = 8.9, G1 = 26, FALL = Math.sqrt(2 * LIFT / G1);
function stepRite(dt) {
  const T = S.truck, t = S.t; S.spread = 0; T.speed *= Math.exp(-dt * 2); T.vx *= Math.exp(-dt * 1.4); T.vz *= Math.exp(-dt * 1.4); T.x += T.vx * dt; T.z += T.vz * dt; T.wheel += T.speed * dt * 2; T.steer *= Math.exp(-dt * 3);
  S.fill = sstep(0, .5, t); S.guide *= Math.exp(-dt * 2); S.pulse = sstep(0, 1.2, t) * (.5 + .22 * Math.sin(t * 5)) + sstep(DROP - 1.4, DROP, t) * .5; S.winK = lerp(.66, .8, sstep(DROP, DROP + .8, t)); S.cur.ceil = lerp(.55, 1, sstep(.5, 3, t));
  S.vk = lerp(S.vk, t > DROP - .3 ? 0 : t < 2.6 ? .5 : 1.3, Math.min(1, dt * (t > DROP - .3 ? 5 : 1.6))); S.nearF = lerp(S.nearF, 8, Math.min(1, dt)); S.shaft = 1.35 + .75 * sstep(0, 3, t);
  const up = sstep(1.6, 7.4, t); S.wind = V.mix([3, -3, 1], [.4, 5.2, .2], sstep(.6, 2.6, t)); S.poleUp = Math.max(0, t - 2.2) * 2.4; R.updPoles(S.poleUp);
  if (t > 1.4 && !S.led) { S.led = 1; R.paint(job.rune.truck, 'BACK IN JULY'); }
  T.y = LIFT * up + Math.sin(t * 1.7) * .35 * up; T.pitch = Math.sin(t * 1.1) * .10 * up; T.roll = Math.sin(t * .83 + 1) * .13 * up; T.yaw += dt * .10 * up; S.susp = .16 * up; T.wheel += dt * .4 * up;
  // over the whole loch, then down beside the hanging truck
  const out = Math.atan2(T.x || .01, T.z || .01), close = [T.x + Math.sin(out + .5) * 13.5, T.y + 7.5, T.z + Math.cos(out + .5) * 13.5];
  if (t < .5) chaseCam(dt);
  else if (t < 2.9) { cam.fovT = 1.12; chaseTo([-10, 112, 92], [0, 0, 6], 2.1, dt, 2.6); }
  else if (t < 6.9) { cam.fovT = 1.24; chaseTo([Math.sin((t - 2.9) * .03) * 118 - 14, 54 - (t - 2.9) * 2, 146], [0, 40 + (t - 2.9) * 2, 0], 1.45, dt, 1.35); }
  else if (t < DROP + .28) { cam.fovT = .88; chaseTo(close, [T.x, T.y - 1, T.z], 2.7, dt, 3.6); }
  if (t > 7.1 && !S.named) { S.named = 1; say(`<div class="huge">${svgText(job.rune.meaning, 58)}</div>`, 1.8); }
  if (t > DROP) {
    const f = t - DROP; if (!S.dropped) { S.dropped = 1; Sound.hush(); S.wind = [.4, -9, .2]; }
    T.y = LIFT - .5 * G1 * f * f; T.pitch *= Math.exp(-dt * 6); T.roll *= Math.exp(-dt * 6);
    const cf = f - .28;
    if (cf > 0) { const v = -G1 * .5 * cf * cf; if (!S.diveY) S.diveY = cam.eye[1]; const y = S.diveY + v, k = Math.min(1, dt * 1.7); const ny = [cam.eye[0] + (T.x + (cam.eye[0] - T.x) * .55 - cam.eye[0]) * k, y, cam.eye[2] + (T.z + (cam.eye[2] - T.z) * .55 - cam.eye[2]) * k];
      cam.vel = V.mul(V.sub(ny, cam.eye), 1 / Math.max(dt, 1e-3)); cam.eye = ny; chaseTo2(T, dt); }
    if (T.y <= 0 && !S.shardsOn) impact();
    if (S.shardsOn) { S.bt += dt; S.hole = [S.hitW[0], S.hitW[1], 2.5 + S.bt * 42, 1]; T.y = -(24 * S.bt - 4.9 * S.bt * S.bt); if (cam.eye[1] < .4) cross(); }
  }
}
function chaseTo2(T, dt) { const k = 9, e = Math.min(1, k * dt); const g = [T.x, Math.min(T.y, cam.eye[1] - 6), T.z]; for (let i = 0; i < 3; i++) { cam.tv[i] = 0; cam.tgt[i] += (g[i] - cam.tgt[i]) * e; } }

function impact() {
  const T = S.truck; S.hit = [T.x, T.z]; S.hitW = [T.x * S.side, T.z]; S.shardsOn = true; S.shardSide = -S.side; S.bt = 0; cam.shake = 1; S.flash = .28; Sound.impact();
  for (let i = 0; i < 420; i++) { const a = Math.random() * 6.28, v = 3 + Math.random() * 16; R.emit([T.x + Math.sin(a) * 1.5, .1, T.z + Math.cos(a) * 1.5], S.sim, [Math.sin(a) * v, 3 + Math.random() * 13, Math.cos(a) * v], 3, .012 + Math.random() * .035, 2.5); }
}
// The eye goes through the hole: same place, same direction, other frame. x and y change sign, the roll is half a turn off.
function cross() {
  const T = S.truck, f = (v) => { v[0] *= -1; v[1] *= -1; };
  [cam.eye, cam.vel, cam.tgt, cam.tv].forEach(f); cam.eye[1] = Math.max(cam.eye[1], .5); cam.roll = Math.PI;
  T.x *= -1; T.vx *= -1; T.y *= -1; T.yaw = -T.yaw; T.tumble = Math.PI; T.pitch = 0; T.roll = 0; S.hit[0] *= -1; S.side *= -1; [S.cur, S.oth] = [S.oth, S.cur];
  R.clearGrit(); S.drift = [-S.drift[0], -S.drift[1], S.drift[2]]; S.hole = [0, 0, 0, 0]; S.poles = false; S.guide = 0; S.pulse = 0; S.fill = 0; S.wet = 1; S.expX = 1.9; cam.shake = .7;
  S.cur.ice = 0; S.lilies = true; S.wind = [.5, .15, .3]; S.ring = [S.hitW[0], S.hitW[1], 1.1, 1]; S.nearF = 34;
  for (let i = 0; i < 4200; i++) { const a = Math.random() * 6.28, q = Math.random(), v = 1 + q * 11, u = (1 - q * .62) * (9 + Math.random() * 18), r = Math.random() * 3.5; R.emit([S.hit[0] + Math.sin(a) * r, 0, S.hit[1] + Math.cos(a) * r], S.sim - S.bt * (.6 + .4 * Math.random()), [Math.sin(a) * v, u, Math.cos(a) * v], 1, Math.random() < .06 ? .5 + Math.random() * 1.1 : .014 + Math.random() * Math.random() * .05, 7); }
  setPhase('flight'); S.orbit = Math.atan2(cam.eye[0] - T.x, cam.eye[2] - T.z); Sound.summer();
}
const AIR = 24 / 4.9;
function stepFlight(dt, real) {
  const T = S.truck; S.bt += dt; const b = S.bt, u = clamp(b / AIR);
  T.y = Math.max(0, 24 * b - 4.9 * b * b); T.x += T.vx * dt; T.z += T.vz * dt; T.tumble = Math.PI + 3 * Math.PI * (u * u * (3 - 2 * u) * .55 + u * .45); T.pitch = Math.sin(u * Math.PI) * -.32; T.yaw += dt * .32; T.wheel += dt * 9 * (1 - u); S.susp = .2 * Math.sin(u * Math.PI);
  // swing round under it, looking up into the sun
  const sun = sunDir(S.cur.elev, S.cur.az), want = Math.atan2(-sun[0], -sun[2]); S.orbit = wrapPi(S.orbit + wrapPi(want + .35 - S.orbit) * Math.min(1, real * .9) + real * .06);
  const low = sstep(.66, 1, u), ecl = sstep(.12, .42, u) * (1 - low), D = lerp(15, 25, low), ey = lerp(clamp(T.y - 8, 2.2, 30), 6.5, low);
  const a = V.mix([Math.sin(S.orbit) * D, ey - T.y, Math.cos(S.orbit) * D], [-sun[0] * 14.5 + Math.cos(S.t * .5) * 1.6, Math.max(-sun[1] * 14.5, 2 - T.y), -sun[2] * 14.5 + Math.sin(S.t * .5) * 1.6], ecl);
  const w = lerp(1.7, 2.6, low); chaseTo([T.x + a[0], T.y + a[1], T.z + a[2]], [T.x, Math.max(1.5, T.y + .8), T.z], w, real, 5.5); cam.fovT = lerp(.86, .95, low);
  cam.roll = Math.PI * (1 - sstep(0, calm ? .15 : 2.1, S.t)) ;
  if (u >= 1) land();
}
function land() {
  const T = S.truck; T.y = 0; T.tumble = 0; T.pitch = 0; T.roll = 0; S.susp = 0; cam.shake = .55; cam.roll = 0; S.heave = -1.15; S.heaveV = -4; Sound.splash(); S.ring = [T.x * S.side, T.z, 1.7, 1.5];
  for (let i = 0; i < 3600; i++) { const a = Math.random() * 6.28, q = Math.random(), v = 3 + q * 10, u = 2 + (1 - q * .5) * Math.random() * 13; R.emit([T.x + Math.sin(a) * (1.5 + q * 2), .05, T.z + Math.cos(a) * (1.5 + q * 2)], S.sim, [Math.sin(a) * v, u, Math.cos(a) * v], 1, Math.random() < .07 ? .5 + Math.random() * 1.0 : .012 + Math.random() * Math.random() * .05, 4); }
  S.shardsOn = false; T.vx = Math.sin(T.yaw) * 5; T.vz = Math.cos(T.yaw) * 5; cam.yaw = Math.atan2(T.x - cam.eye[0], T.z - cam.eye[2]); setPhase('summer');
  R.paint(job.rune.truck, 'SOWING'); S.led = S.named = S.dropped = S.diveY = 0; S.skyK = 0; S.pal = PALETTES[night % PALETTES.length];
  say(`<div class="big">${svgText(FORECAST[night % FORECAST.length], 26)}</div>`, 5.5, 'high'); S.elev0 = S.cur.elev;
}

// [seconds into summer when the crossfade starts, length, sun elevation]
const DAYFALL = [[9, 11, 17], [22, 10, 6], [33, 8, 0], [42, 7, -6]];
const DUSK = 45, FROST = 47, NIGHTFALL = 60;
function stepSummer(dt) {
  const T = S.truck, t = S.t, c = S.cur, frozen = c.ice > .7, [st, g] = controls(dt); T.drive(dt, st, t < 1.2 ? 0 : g, S.side, !frozen); T.spin += dt * 9; if (t > 1.5 && t < DUSK) sow(dt, T); S.spread = 0;
  S.bloomK = t > 1.2 && t < DUSK + 2 ? clamp(T.speed / 6) : 0;
  // afloat
  S.heaveV += (-S.heave * 26 - S.heaveV * 2.6) * dt; S.heave += S.heaveV * dt; const fl = 1 - sstep(.4, .9, c.ice); T.y = (S.heave - .34 + Math.sin(t * 1.5) * .05) * fl; T.pitch += (Math.sin(t * 1.2) * .018 + S.heave * .08) * fl * dt * 5;
  // the sun goes down through a chain of baked skies
  const k = S.skyK, key = DAYFALL[k];
  if (key) {
    if (S.keyBaked !== k && !R.jobs.length) { S.keyBaked = k; S.keyReady = false; const o = { ...c, slot: 1 - c.slot }; bakeFor(S.side, o, key[2], () => { S.keyReady = true; }); }
    if (t > key[0] && S.keyReady && S.keyBaked === k) { if (S.fadeK !== k) { S.fadeK = k; S.fade0 = t; S.e0 = c.elev; } const q = clamp((t - S.fade0) / key[1]), s = sstep(0, 1, q); c.mix = c.slot ? 1 - s : s; c.elev = lerp(S.e0, key[2], s); if (q >= 1) { c.slot = 1 - c.slot; S.skyK++; } }
  }
  c.autumn = sstep(20, 44, t); c.day = 1 - sstep(DUSK, DUSK + 9, t); c.snow = sstep(DUSK + 4, NIGHTFALL + 1, t); c.ice = sstep(FROST, NIGHTFALL - 1, t); S.kill = t > DUSK + 5 ? .16 : 0; S.lilies = t < NIGHTFALL;
  S.warm = .5 * sstep(14, 26, t) * (1 - sstep(38, 47, t)); S.fluff = t < DUSK + 3 ? 1 : 0; S.flakes = t < DUSK ? .16 * (1 - sstep(DUSK - 6, DUSK, t)) : sstep(DUSK + 4, NIGHTFALL + 2, t); S.wind = V.mix([.5, .1, .3], [3, -3, 1], sstep(DUSK, DUSK + 6, t));
  if (c.day < .5) S.lit = 1;
  // while the ice closes, the far side turns to summer unseen
  if (t > FROST + 3 && !S.nextBaked && !R.jobs.length) { S.nextBaked = 1; const o = S.oth; pickSummer(o, night + 1); bakeFor(-S.side, o, o.elev, () => { S.nextReady = 1; }); }
  if (S.nextReady && t > NIGHTFALL - 2) { Object.assign(S.oth, { day: 1, snow: 0, ice: 0 }); S.shaft = 1.35; }
  if (t > 40 && !S.warned) { S.warned = 1; say(`<div class="big">${svgText('TEMPERATURES FALLING TONIGHT', 22)}</div>`, 6, 'high'); Sound.dusk(); }
  chaseCam(dt, 1.2);
  if (t > NIGHTFALL && S.nextReady) { Object.assign(S, { nextReady: 0, nextBaked: 0, warned: 0, keyBaked: -1, fadeK: -1, vk: .42, guide: 0 }); night++; beginNight(); setPhase('drive'); announce(); Sound.winter(); }
}

/* ---------- each frame ---------- */
function step(real) {
  // slow the world, not the camera, while the truck hangs in the air
  let rate = 1; if (S.phase === 'flight') { const b = S.bt; rate = lerp(1, .30, sstep(.75, 1.35, b)); rate = lerp(rate, 1, sstep(3.0, 3.9, b)); }
  const dt = real * rate; S.dt = dt; S.t += real; S.time += dt; S.sim += dt;
  const T = S.truck, wx0 = S.lastRear || [T.x * S.side, T.z], side0 = S.side;
  ({ intro: stepIntro, drive: stepDrive, rite: stepRite, summer: stepSummer }[S.phase] || (() => stepFlight(dt, real)))(dt);
  finishCam(real);

  S.tkM = M.mul(M.trs([T.x, T.y + 1.4, T.z], T.yaw, T.pitch, T.roll + T.tumble), M.trs([0, -1.4 + S.susp * .3, 0])); S.tkI = M.inv(S.tkM); S.tkC = S.phase === 'flight' ? [T.x, T.y + 1.4, T.z] : [-T.x, -T.y, T.z];
  // lights ride on the truck
  const on = S.lit, a = S.time * 6.6, dirOf = (ang) => { const l = [Math.cos(ang), 0, Math.sin(ang)], w = M.pt(S.tkM, l, 0); return Math.atan2(w[2], w[0]); }, pow = lerp(.35, 1, 1 - S.cur.day);
  S.lights = { uTkOn: T.y > -2 ? 1 : 0, uHeadP: M.pt(S.tkM, [0, 1.3, 4.25]), uHeadD: V.norm(M.pt(S.tkM, [0, -.12, 1], 0)), uHeadC: V.mul([1.5, 1.34, 1.06], on * (1 - S.cur.day * .92)), uBea0: M.pt(S.tkM, [0, 3.5, 2.75]), uBea1: M.pt(S.tkM, [0, 3.1, -3.4]), uBeaA: [dirOf(a), dirOf(a + 2.6)], uBeaC: V.mul([2.5, .95, .10], pow) };

  const r = T.point(-3.85), wr = [r[0] * S.side, r[1]], moved = side0 === S.side && T.y < 1.5, wp = T.point(S.cur.day > .5 ? -2 : 4.2), W = [wp[0] * S.side, wp[1]], fromR = moved && S.lastRear ? wx0 : wr;
  const right = [-Math.cos(T.yaw) * S.side, Math.sin(T.yaw)];
  S.field = { uTrail: [...fromR, ...wr], uDir: [0, 1, ...right], uDt: dt, uSpread: moved ? S.spread || 0 : 0, uPlough: moved && T.speed > .6 ? 1 : 0, uFill: S.fill || 0, uWinter: S.cur.ice > .6 ? 1 : 0, uHeal: S.phase === 'drive' ? 1 : 0, uKill: S.kill || 0, uBloomK: S.bloomK || 0, uSeedA: S.time * 60 };
  S.lastRear = wr;
  const rg = S.ring || [0, 0, 0, 0]; S.wave = { uPush: [W[0], W[1], S.cur.day > .02 && T.y < 1 ? T.speed * .0042 : 0, 0], uRing: rg, uDamp: .9965, uAmp: 1 - S.cur.ice }; S.ring = null;
  S.volOn = S.cur.day < .6;
  const want = lerp(1.0, .80, S.cur.day) + (S.phase === 'summer' ? .75 * sstep(38, 48, S.t) * (1 - sstep(52, NIGHTFALL, S.t)) : 0); S.expX = lerp(S.expX || 1, 1, Math.min(1, real * 1.1)); S.exp = want * S.expX;
  S.wet *= Math.exp(-real * 2.3); if (S.wet < .004) S.wet = 0; S.flash *= Math.exp(-real * 5);
  S.fade = Math.min(1, S.fade + real * .7); S.bloom = lerp(.052, .022, S.cur.day);
  S.drift = V.add(S.drift, V.mul(S.wind, dt));
  if (S.oth.day > .3 || S.cur.day > .3) R.updBirds(S.time);
  // terrain shadows follow whichever sun is up
  if (S.phase === 'summer' && S.cur.day > .4) R.workShadow(worldSun(S.side, S.cur)); else if (S.oth.day > .5 && (S.shTodo = (S.shTodo ?? 32)) > 0) { S.shTodo--; R.workShadow(worldSun(-S.side, S.oth)); }
  if (S.phase === 'drive' && S.t < .1) S.shTodo = 32;
  Sound.frame({ speed: T.speed, gas: T.gas, winter: 1 - S.cur.day, phase: S.phase, salt: S.spread || 0, open: job.progress, height: T.y, rate });
}

/* ---------- running ---------- */
const canvas = $('#c'), qual = { k: 1, avg: 17, hold: 60, since: 0, wait: 5, up: false };
function fit() {
  const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2), cap = Math.min(1, Math.sqrt(1.5e6 / (w * d * h * d))), k = d * cap * qual.k;
  canvas.width = Math.round(w * d * Math.min(1, cap * 1.25)); canvas.height = Math.round(h * d * Math.min(1, cap * 1.25)); R.resize(Math.max(320, Math.round(w * k)), Math.max(180, Math.round(h * k)));
}
let last = 0, resizeT;
// Drop resolution when frames run long, then try to climb back, waiting longer after each failed attempt.
function adapt(ms) {
  const q = qual; q.avg += (Math.min(ms, 80) - q.avg) * .04; q.since += ms / 1000; if (--q.hold > 0) return;
  if (q.avg > 21 && q.k > .6) { if (q.up && q.since < 6) q.wait = Math.min(q.wait * 2, 90); q.k = Math.max(.6, q.k * (q.avg > 30 ? .8 : .9)); q.up = false; }
  else if (q.avg < 17.6 && q.k < 1 && q.since > q.wait) { q.k = Math.min(1, q.k * 1.14); q.up = true; }
  else return;
  R.samples = q.k < .75 ? 2 : 4; q.hold = 45; q.avg = 17; q.since = 0; fit();
}
function frame(t) {
  requestAnimationFrame(frame); const ms = t - last; last = t; if (ms > 400) { qual.hold = 60; } else adapt(ms);
  const dt = clamp(ms / 1000, 0, 1 / 20); step(dt); const busy = R.workSky(2); R.draw(S); if (!busy && R.frame % 3 === 0 && S.phase === 'drive') drawGlyph();
}
function boot() {
  if (!initGL(canvas)) { document.body.classList.add('nogl'); return; }
  R = new Renderer(canvas);
  $('#title').innerHTML = `<h1>${svgText('RUNE WITH A VIEW', 54, .66)}</h1><p>${svgText('HOLD TO DRIVE. THE ROAD IS LIT FROM BELOW', 14)}</p><p>${svgText('SPACE FOR THE HORN, M FOR QUIET', 11)}</p>`;
  const start = () => {
    R.bake(); S.cur = half(0); S.oth = half(1); pickSummer(S.oth, 0);
    const r = rng(Date.now()), rest = FUTHARK.map((f) => f.id).filter((i) => i !== 10 && i !== 23); // ice first, home last
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; } order = [10, ...rest, 23];
    beginNight(); placeAtStart(); fit(); step(0); bakeFor(-1, S.oth, S.oth.elev);
    addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(fit, 120); });
  };
  $('#title').classList.add('on');
  const warm = () => { if (R.workSky(12)) requestAnimationFrame(warm); else { last = performance.now(); requestAnimationFrame(frame); } };
  const wait = () => { if (R.compiled()) { start(); warm(); } else setTimeout(wait, 50); };
  requestAnimationFrame(() => setTimeout(wait, 60));
}
