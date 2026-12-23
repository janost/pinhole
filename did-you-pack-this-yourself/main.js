// The belt, the camera and the conversation.
import { V, M, mix, clamp, smooth, TAU } from './rig.js';
import { renderer, load } from './gl.js';
import * as S from './scenes.js';
import { sound } from './sound.js';

const $ = q => document.querySelector(q), body = document.body, canvas = $('#view'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const R = renderer(canvas); if (!R) { body.classList.add('dead'); throw Error('no WebGL 2 with half-float targets'); }
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(() => location.reload(), 1200); });

// ---------- what is said. [seconds after it stops, who, words]
const Q = 'Did you pack this yourself?', SAY = [
  [[0, 'ask', Q], [1.5, 'answer', 'Yes.']],
  [[.2, 'ask', Q], [1.5, 'answer', 'My mother helped.']],
  [[.2, 'ask', Q], [1.7, 'answer', 'No.']],
  [[.2, 'ask', 'Would you mind opening it?'], [3.6, 'answer', 'Sorry. First date.']],
  [[.2, 'ask', 'How long have you been carrying this?'], [2.4, 'answer', 'Since 1987.']],
  [[.4, 'ask', 'And him?'], [2.2, 'answer', 'He comes with it.']],
  [[.6, 'ask', 'Is that everything?'], [2.8, 'answer', 'It\u2019s all I could carry.']],
  [[.4, 'ask', Q], [2.2, 'answer', 'I had some help.']],
  [[.6, 'answer', 'Please make sure you have all your belongings with you.']],
  [],
  [[4.4, 'ask', Q], [13.5, 'ask', ''], [14.2, 'answer', 'You can\u2019t take it with you.'], [19, 'ask', ' '], [19.6, 'answer', 'Take your time.']],
];
const NEXT = [2.6, 2.6, 2.8, 5, 4.4, 5, 5, 4.6, 7, 7, 27];
// what the machine thinks it has found: [from, to, centre, half size, words]
const X = S.X, BOX = [
  [[3.4, 9, [X[0] - 1.02, 1.06, .55], [.36, .72, .34], 'Liquid, 90 ml']],
  [[3.2, 10, [X[1] - .05, 2.35, -.3], [1.12, .78, .8], 'Liquid, 2.6 litres']],
  [[3.0, 9, [X[2] + .05, 1.5, .75], [1.95, .4, 1.95], 'Cat']],
  [[5.4, 11, [X[3], 5, 0], [2.6, 1.6, .6], '130 butterflies']],
  [[3.8, 99, null, null, 'Unknown']],
  [[3.6, 9.5, [X[5] - .5, 7.3, .2], [2.9, 6, 2], 'Cellist']], [], [], [], [],
  [[5.4, 13.4, [0, 3.75, 0], [3.4, 3.4, 3.4], 'Liquid, 1 335 000 000 km\u00b3'], [7.4, 13.4, [16.4, 2.2, .5], [5, 1.7, 4.4], 'Rings'], [8.4, 13.4, [-14.6, .7, 0], [5.8, .4, 2.2], 'Belt']],
];

// ---------- where we are. pos runs through the stops, a trip takes it from one to another
const FOV = 21 * Math.PI / 180, LAST = 10, TRIP = [2.6, 2.6, 2.6, 2.6, 3.2, 3.4, 3, 7.5, 7, 9]; let lensSeen = 0, pos = 0, goal = 0, trip = null, since = 0, armed = 0, booted = false, lit = 0, time = 0, travel = 0, speed = 0;
const got = new Set(), wait = {}; const need = i => { const n = S.PACKS[i]; return wait[n] ||= load(`models/${n}.bin`, R).then(async h => { if (h.joints) S.setRig(n === 'cat' ? 'cat' : 'person', h.joints); if (h.smoke) S.homeStop.smoke = h.smoke; if (n === 'trays') await R.globe('models/land.png', 'models/cities.json'); got.add(n); }).catch(e => { delete wait[n]; throw e; }); };
const deps = i => i === 6 ? [5, 6] : i >= 8 ? [2, 3, 5, 6, 8].concat(i > 9 ? [10] : []) : [i], ready = i => deps(i).every(k => got.has(S.PACKS[k]));
const state = { cat: { wake: 0, look: [0, 0] }, date: { open: 0, poke: null }, song: { bow: 3, string: 1, finger: .4 }, cabin: { wide: 0, x0: 0, x1: 0, gear: 1, roll: 0 }, trays: { show: 0 } };
const user = { yaw: 0, pitch: 0, vy: 0, vp: 0 }, ptr = { x: -1e4, y: -1e4, on: 0, power: 0, down: null, moved: 0, touch: false }, on = [1, 1, 1, 1], onNow = [1, 1, 1, 1]; let neg = 0, negNow = 0;
const snd = sound();

async function go(i) {
  i = clamp(i, 0, LAST); if (i === goal || (trip && trip.locked)) return; goal = i; hush(); armed = 0; $('#next').classList.remove('on'); since = -1; const from = pos, my = trip = { from, to: i, t: 0, d: 0, locked: true, waiting: true };
  try { await Promise.all(deps(i).map(need)); } catch { await new Promise(r => setTimeout(r, 1500)); trip = null; goal = Math.round(pos); since = 0; return go(i); }
  my.waiting = false; my.d = Math.abs(i - from) > 1.01 ? 3.4 : TRIP[Math.min(i, Math.round(from))] * (i < from ? .6 : 1); if (still) my.d = .8; snd.leave(Math.round(from), i);
}
const enter = () => { pos = -.75; goal = 0; since = -1; user.yaw = user.pitch = lensSeen = 0; body.classList.add('up'); say('ask', Q); line = 1; trip = { from: -.75, to: 0, t: 0, d: still ? .8 : 3, locked: true }; };
function again() { if (trip) return; hush(); armed = 0; $('#next').classList.remove('on'); body.classList.remove('up'); trip = { from: LAST, to: LAST, t: 0, d: 1e9, locked: true, waiting: true }; snd.leave(LAST, 0); setTimeout(enter, 1300); }
const next = () => goal === LAST ? again() : go(goal + 1);

// ---------- captions
let line = 0; const say = (id, words) => { $('#side').className = goal === 8 ? 'plate' : goal === LAST ? 'broad' : ''; const e = $('#' + id); e.classList.remove('on'); clearTimeout(e.t); e.t = setTimeout(() => { e.textContent = words; if (words.trim()) e.classList.add('on'); }, e.textContent ? 260 : 20); };
const hush = () => { line = 0; for (const id of ['ask', 'answer']) { const e = $('#' + id); clearTimeout(e.t); e.classList.remove('on'); } for (const f of finds) f.on(false); };
const finds = [0, 1, 2].map(() => { const e = document.createElement('div'), b = document.createElement('b'); e.className = 'find'; e.append(b); $('#finds').append(e); return { e, b, on(v) { if (v !== this.v) { e.classList.toggle('on', this.v = v); if (v) snd.found(); } } }; });

// ---------- camera
const E = i => W < H ? { ...S.STOPS[i].view, ...S.STOPS[i].tall } : S.STOPS[i].view, lerpLog = (a, b, t) => Math.exp(mix(Math.log(a), Math.log(b), t));
function view(p, aspect) {
  if (p >= LAST) p = LAST - 1e-9; const last = p > LAST - 1e-6, i = clamp(Math.floor(p), 0, LAST - 1), f = last ? 1 : Math.max(p, 0) - i, a = E(i), b = E(i + 1), e = f * f * (3 - 2 * f), v = { yaw: mix(a.yaw, b.yaw, e), pitch: mix(a.pitch, b.pitch, e), at: V.mix(a.at, b.at, e), w: lerpLog(a.w, b.w, e), h: lerpLog(a.h, b.h, e) }; if (p < 0) v.at = V.add(v.at, [p * 13, 0, 0]);
  if (i === 7) { v.at = V.mix(a.at, b.at, f); v.pitch = mix(a.pitch, b.pitch, f); } if (i === 8) { v.w = lerpLog(a.w, b.w, f); v.h = lerpLog(a.h, b.h, f); }
  if (i === 9 && !last) { const k = clamp(f / .5), z = Math.exp(5.2 * k * k); v.at = V.add(a.at, [0, 0, 0]); v.w = a.w * z; v.h = a.h * z; v.yaw = a.yaw; v.pitch = a.pitch; v.plane = 1 - smooth(.34, .5, f); }
  if (p >= 8 && p < 9) v.at[0] += drift * (1 - f); const t = Math.tan(FOV / 2), portrait = aspect < 1; const q = smooth(7.2, 8, p) * (1 - smooth(9.4, 10, p)), room = mix(portrait ? .62 : .86, 1, q), wide = portrait ? 1 : mix(mix(.68, 1, q), .86, smooth(9.4, 10, p)); v.dist = Math.max(v.h / room / 2 / t, v.w / wide / 2 / (t * aspect) * 1.04); v.sy = portrait ? (room - 1) * .55 : (room - 1) * .3; v.sx = wide - 1; return v; // the words stand to the left of the picture, on a phone below it
}
function camera(at, dir, dist, up, aspect, shiftY = 0, shiftX = 0) { const z = dir, x = V.norm(V.cross(up, z)), y = V.cross(z, x), e = V.mad(at, z, dist), n = Math.max(.02, dist * .02), far = dist * 40 + 100, t = 1 / Math.tan(FOV / 2); return { eye: e, x, y, z, tan: [Math.tan(FOV / 2) * aspect, Math.tan(FOV / 2)], shiftY, shiftX, view: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]), proj: new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, shiftX, shiftY, -(far + n) / (far - n), -1, 0, 0, -2 * far * n / (far - n), 0]) }; }
const project = (c, p, w, h) => { const d = V.sub(p, c.eye), z = -V.dot(d, c.z), t = c.tan; return [((V.dot(d, c.x) / z / t[0] - c.shiftX) * .5 + .5) * w, (.5 - (V.dot(d, c.y) / z / t[1] - c.shiftY) * .5) * h, z]; };
const ray = (c, x, y) => V.norm(V.add(V.add(V.mul(c.x, (x * 2 - 1 + c.shiftX) * c.tan[0]), V.mul(c.y, (1 - y * 2 + c.shiftY) * c.tan[1])), V.mul(c.z, -1)));

let W = 0, H = 0, scale = 0, samples = 4, drift = 0, cam = null;
const resize = () => { W = Math.max(1, innerWidth); H = Math.max(1, innerHeight); const cap = Math.sqrt(2.3e6 / (W * H)); if (!scale) scale = Math.min(devicePixelRatio || 1, 1.6, cap); scale = Math.min(scale, cap); R.size(Math.round(W * scale), Math.round(H * scale), samples); }; resize();
// the picture gets coarser if the frames come too slowly
const pace = { n: 0, sum: 0, cool: 0 }; function keepUp(dt) { if (document.visibilityState !== 'visible' || dt > .4) return; pace.cool -= dt; pace.n++; pace.sum += dt; if (pace.n < 45) return; const avg = pace.sum / pace.n; pace.n = pace.sum = 0; if (pace.cool > 0) return; if (avg > .026) { if (samples > 2) samples = 2; else if (scale > .5) scale = Math.max(.5, scale * .8); else return; pace.cool = 1.5; resize2(); } }
const resize2 = () => R.size(Math.round(W * scale), Math.round(H * scale), samples);

// ---------- one frame
const spinM = a => { const c = Math.cos(a), s = Math.sin(a), q = Math.cos(.28), r = Math.sin(.28); return new Float32Array([c, 0, -s, s * r, q, c * r, s * q, -r, c * q]); };
let earthTurn = 0, last = 0;
function frame(now) {
  requestAnimationFrame(frame); if (W !== innerWidth || H !== innerHeight) { scale = 0; resize(); } now /= 1000; const raw = Math.max(0, now - last), dt = Math.min(raw, .05); last = now; keepUp(raw); time += dt; const p0 = pos;
  if (trip && !trip.waiting) { trip.t += dt / trip.d; const u = clamp(trip.t), e = trip.d > 6 ? mix(u, smooth(0, 1, u), .85) : u * u * u * (u * (6 * u - 15) + 10); pos = mix(trip.from, trip.to, e); if (u >= 1) { pos = trip.to; trip = null; since = 0; snd.arrive(pos); } } else if (!trip && booted) since += dt;
  speed = mix(speed, Math.abs(pos - p0) / Math.max(dt, .001), .2); snd.belt(pos < 7.6 ? speed : 0);
  const i = Math.max(0, Math.round(pos)), aspect = W / H, st = trip ? -1 : i;
  // turning by hand, with a little sway when nobody is
  if (!ptr.down) { user.yaw += user.vy * dt; user.pitch += user.vp * dt; const k = Math.exp(-dt * 2.6); user.vy *= k; user.vp *= k; } if (trip) { const k = Math.exp(-dt * 3); user.yaw = Math.atan2(Math.sin(user.yaw), Math.cos(user.yaw)) * k; user.pitch *= k; }
  if (goal === 8 && !trip) drift = 32 * (1 - Math.cos(since * .055)); const v = view(pos, aspect), sway = still ? 0 : 1, yaw = v.yaw + user.yaw + sway * .13 * Math.sin(time * .31), pitch = clamp(v.pitch + user.pitch + sway * .025 * Math.sin(time * .23), pos > 2.6 ? -.35 : -.1, 1.45); user.pitch = clamp(user.pitch, -.6 - v.pitch, 1.45 - v.pitch);
  const dir = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], small = W < H; cam = camera(v.at, dir, v.dist, [0, 1, 0], aspect, v.sy, v.sx);
  R.begin(); const half = v.dist * Math.tan(FOV / 2) * aspect * (1.25 - v.sx);
  if (pos < 8 && booted) belt(v.at[0], half, 1 - smooth(7.25, 7.6, pos)); const t = time; if (pos < 8.6) for (let k = 0; k < 8; k++) { const r = E(k); if (Math.abs(r.at[0] - v.at[0]) < half + r.w * .8 && ready(k)) act(k, t, dt, k === goal && !trip); }
  if (pos > 7.02 && pos < 9.62 && ready(8)) { const c = state.cabin, f = pos - 8; c.wide = clamp(f * 1.6); c.gear = 1 - smooth(.55, .95, f); c.x0 = v.at[0] - half * (1 + c.wide * 9); c.x1 = v.at[0] + half * (1 + c.wide * 9); c.roll += dt * mix(.6, 9, smooth(0, .8, f)); if ((v.plane ?? 1) > .02) S.cabin.draw(v.plane !== undefined && v.plane < 1 ? { ...R, put: (n, m, d = 1, ...a) => R.put(n, m, d * v.plane, ...a) } : R, t, c); }
  // the Earth comes up under the aeroplane, and later the light goes on
  let earth = null; if (pos > 9 && ready(10)) { const f = pos - 9, z = smooth(.02, 1, f), o = E(LAST), e = S.EARTH, asp = aspect, y0 = o.yaw + user.yaw * z + sway * .13 * Math.sin(time * .31), p1 = clamp(o.pitch + user.pitch * z, -.05, 1.45), D = [Math.sin(y0) * Math.cos(p1), Math.sin(p1), Math.cos(y0) * Math.cos(p1)], ev = view(LAST, asp), end = camera(o.at, D, ev.dist, [0, 1, 0], asp, ev.sy, ev.sx);
    if (pos >= LAST) { cam = end; earth = end; } else { const far = V.sub(end.eye, e.c), dEnd = V.len(far), dn = V.norm(far), alt = e.r * lerpLog(.05, dEnd / e.r - 1, z), eye = V.mad(e.c, dn, e.r + alt), tan = V.norm(V.mad([0, 1, 0], dn, -dn[1])), dip = Math.acos(e.r / (e.r + alt)), look0 = V.add(V.mul(tan, Math.cos(dip - .1)), V.mul(dn, -Math.sin(dip - .1))), k = smooth(.25, .95, f), look = V.norm(V.mix(look0, V.mul(end.z, -1), k)), c2 = camera(V.add(eye, look), V.mul(look, -1), 1, V.norm(V.mix(dn, tan, k)), asp, ev.sy * k, ev.sx * k); earth = { ...c2, eye }; }
    earthTurn = f < .01 ? 1.15 : earthTurn - dt * .05; const a = smooth(.04, .22, f), b = earth; earth = { view: b.view, proj: b.proj, eye: V.sub(b.eye, e.c), tan: b.tan, r: e.r, c: e.c, spin: spinM(earthTurn), amt: a, basis: shear(b) }; }
  const lightOn = pos >= LAST && since > 2.6; lit = clamp(lit + (lightOn ? dt * 5 : -dt * 3)); if (lightOn && !state.lamp) { state.lamp = true; snd.lamp(); } if (pos < LAST) state.lamp = false; state.trays.show = pos >= LAST ? smooth(0, .4, lit) : 0; if (pos >= LAST && ready(10)) { S.trayStop.draw(R, t, state.trays); if (lit > 0) belt(0, half, lit, 0); }
  for (let k = 0; k < 4; k++) onNow[k] = mix(onNow[k], on[k], 1 - Math.exp(-dt * 9)); const auto = pos > 8.995 ? 1 - lit : 0, flip = clamp(neg); negNow = mix(negNow, flip, 1 - Math.exp(-dt * 10)); const wipe = pos > 8 && pos < 9 ? smooth(.3, .72, pos - 8) : 0, night = Math.abs(auto - negNow), dark = pos > 8 && pos < 9 ? wipe > .55 !== neg > .5 : night > .5; body.classList.toggle('night', dark);
  // if nobody looks into the grudge by themselves, the machine does
  const find = i === 4 && !trip && cam ? project(cam, [X[4], 1.5, 0], W, H) : null, peek = find && since > 6.5 && lensSeen < .5 && !ptr.on || state.peek && find && !ptr.on; if (peek && !state.peek) { ptr.x = find[0] - W * .3; ptr.y = find[1] + H * .1; } state.peek = !!peek; if (peek) { ptr.x = mix(ptr.x, find[0], 1 - Math.exp(-dt * 1.6)); ptr.y = mix(ptr.y, find[1], 1 - Math.exp(-dt * 1.6)); }
  ptr.power = mix(ptr.power, (ptr.on || peek) && !trip ? 1 : 0, 1 - Math.exp(-dt * (peek ? 3 : 8))); const rad = Math.min(W, H) * (small ? .16 : .13) * (i === 4 ? 1.25 : 1);
  R.draw(cam, earth, { lens: [ptr.x * scale, (H - ptr.y) * scale, rad * scale, ptr.power], on: onNow, night, wipe: negNow > .5 ? 0 : wipe, time: still ? 0 : t, soft: pos > 7.3 && pos < 9 ? mix(.12, mix(.3, .1, smooth(8.1, 8.8, pos)), smooth(7.3, 7.8, pos)) : .12, stars: smooth(8.3, 8.9, pos) * (1 - lit), gain: pos > 8 && pos < 9.6 ? mix(1, .62, smooth(8, 8.8, pos)) : 1, pan: [time * .02 + user.yaw * 9, pos > 9 ? (pos - 9) * -20 : 0] });
  talk(st);
}
const shear = b => { const s = b.shiftY * b.tan[1], r = b.shiftX * b.tan[0]; return new Float32Array([...b.x, ...b.y, ...V.mad(V.mad(b.z, b.y, -s), b.x, -r)]); }; // the picture is off centre, so the rays are too
function belt(x, half, d, run = x) { const n = Math.ceil(Math.min(half, 34) / 1.9) + 2; R.put('band', M.t(x, -.03, 0), d * .3); const j = R.joints([M.id(), M.rz(-run / .55)]); for (let k = -n; k <= n; k++) R.put('belt', M.t(x + k * 1.9, -.62, 0), d * .1, -1, j); }

// ---------- the things that react
function act(k, t, dt, here) {
  let c = null; const near = here && ptr.on, u = ptr.x / W, w = ptr.y / H;
  if (k === 2) { c = state.cat; const h = project(cam, [X[2] + .9, 1.7, 1.65], W, H), d = Math.hypot(ptr.x - h[0], ptr.y - h[1]) / Math.min(W, H), wake = near && since > 1.2 && (ptr.moved > 6 || c.wake > .3) ? 1 : 0; c.wake = mix(c.wake, wake, 1 - Math.exp(-dt * (wake ? 3 : .7))); if (near) { const r = ray(cam, u, w), s = (1.9 - cam.eye[1]) / r[1], g = V.mad(cam.eye, r, s), a = clamp(Math.atan2(g[2] - 1.65, -(g[0] - X[2] - .9)), -1.5, 1.5); c.look[0] = mix(c.look[0], a, 1 - Math.exp(-dt * 5)); } c.near = d; snd.purr(here ? 1 - smooth(.05, .5, near ? d : .34) : 0); if (!here) snd.purr(0); }
  if (k === 3) { c = state.date; c.open = here ? smooth(1.7, 3.2, since) : Math.max(0, c.open - dt * .35); if (near) { const r = ray(cam, u, w), s = -cam.eye[2] / r[2], g = V.mad(cam.eye, r, s); c.poke = [g[0] - X[3], g[1], g[2]]; } else c.poke = null; S.dateStop.step(t, dt, c); }
  if (k === 5) { c = state.song; state.songT = goal === 5 ? (state.songT ?? -1.6) + dt : undefined; Object.assign(c, snd.song(Math.max(0, state.songT ?? t), state.songT > 0)); } // he starts before he is in the picture
  S.STOPS[k].draw(R, t, c); if (here) snd.tick(k, t);
}

// ---------- captions and boxes, once things have stopped
function talk(i) {
  if (i < 0) return; const L = SAY[i]; while (line < L.length && since >= L[line][0]) { say(L[line][1], L[line][2]); if (L[line][2].trim()) snd.word(L[line][1]); line++; } if (!armed && since > NEXT[i]) { armed = 1; $('#next').classList.add('on'); } $('#next').classList.toggle('nudge', i === 0 && since > 9);
  finds.forEach((f, n) => { let b = BOX[i][n]; if (!b || since < b[0] || since > b[1]) return f.on(false); let [, , c, s, words] = b; if (i === 4) { const near = (ptr.on || state.peek) && ptr.power > .6 && (() => { const q = project(cam, [X[4], 1.55, 0], W, H); return Math.hypot(q[0] - ptr.x, q[1] - ptr.y) < Math.min(W, H) * .17; })(); lensSeen = near ? lensSeen + 1 / 60 : Math.max(0, lensSeen - .004); if (lensSeen > .5) { if (!state.bell) { state.bell = 1; snd.bell(); } c = [X[4], 1.5, 0]; s = [.8, .5, .2]; words = 'Bicycle'; } else { state.bell = 0; c = [X[4], 1.52, 0]; s = [1.52, 1.3, .9]; } }
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let k = 0; k < 8; k++) { const q = project(cam, [c[0] + (k & 1 ? s[0] : -s[0]), c[1] + (k & 2 ? s[1] : -s[1]), c[2] + (k & 4 ? s[2] : -s[2])], W, H); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    f.on(x1 > 30 && x0 < W - 30); if (f.b.textContent !== words) f.b.textContent = words; x0 = Math.max(x0, 4); x1 = Math.min(x1, W - 4); const k = f.r = f.r && f.i === i ? f.r.map((q, m) => mix(q, [x0, y0, x1 - x0, y1 - y0][m], .3)) : [x0, y0, x1 - x0, y1 - y0]; f.i = i; f.e.style.transform = `translate(${k[0].toFixed(1)}px,${k[1].toFixed(1)}px)`; f.e.style.width = k[2].toFixed(1) + 'px'; f.e.style.height = k[3].toFixed(1) + 'px'; f.e.classList.toggle('low', k[1] < 40); f.e.classList.toggle('end', k[0] + 260 > W); });
}

// ---------- hands
canvas.addEventListener('pointerdown', e => { snd.start(); canvas.setPointerCapture(e.pointerId); ptr.down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; ptr.touch = e.pointerType === 'touch'; point(e); ptr.on = 1; body.classList.add('held'); user.vy = user.vp = 0; });
const point = e => { ptr.moved += ptr.x > -9e3 ? Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y) : 0; ptr.x = e.clientX; ptr.y = e.clientY; };
canvas.addEventListener('pointermove', e => { if (ptr.down && e.pointerId !== ptr.down.id) return; if (ptr.down) { const d = ptr.down, now = performance.now(), dt = Math.max(8, now - d.t) / 1000, k = 3.4 / Math.min(W, 900), dx = (e.clientX - d.x) * k, dy = (e.clientY - d.y) * k * .8; user.yaw -= dx; user.pitch += dy; user.vy = mix(user.vy, -dx / dt, .3); user.vp = mix(user.vp, dy / dt, .3); d.x = e.clientX; d.y = e.clientY; d.t = now; } point(e); ptr.on = 1; });
const up = e => { if (!ptr.down || e.pointerId !== ptr.down.id) return; if (performance.now() - ptr.down.t > 90) user.vy = user.vp = 0; ptr.down = null; body.classList.remove('held'); if (ptr.touch) ptr.on = 0; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { if (!ptr.down) ptr.on = 0; });
let acc = 0, quiet = 0, locked = false, lockT = 0; addEventListener('wheel', e => { e.preventDefault(); const now = performance.now(), d = (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 400 : 1); if (now - quiet > 400) acc = 0; if (locked && (now - quiet > 170 || (now - lockT > 1600 && !trip))) { locked = false; acc = 0; } quiet = now; if (locked || trip) return; acc += d; if (Math.abs(acc) > 60) { locked = true; lockT = now; const s = Math.sign(acc); acc = 0; if (s > 0) { if (goal < LAST) go(goal + 1); } else go(goal - 1); } }, { passive: false });
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key, b = e.target.closest?.('button'); if (b && (k === ' ' || k === 'Enter')) return; if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); snd.start(); if (!e.repeat) (goal < LAST || armed) && next(); } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(k)) { e.preventDefault(); snd.start(); if (!e.repeat) go(goal - 1); } else if (k === 'm') $('#snd').click(); });
$('#next').addEventListener('click', () => { snd.start(); next(); canvas.focus({ preventScroll: true }); });
for (const b of document.querySelectorAll('[data-on]')) b.addEventListener('click', () => { const k = +b.dataset.on; on[k] = on[k] ? 0 : 1; b.setAttribute('aria-pressed', !!on[k]); snd.start(); snd.key(k); });
$('#neg').addEventListener('click', e => { neg = 1 - neg; e.currentTarget.setAttribute('aria-pressed', !!neg); snd.start(); snd.key(3); }); $('#snd').addEventListener('click', e => { const b = e.currentTarget, v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v); snd.start(); snd.mute(!v); });
document.addEventListener('visibilitychange', () => snd.hidden(document.hidden));

// ---------- start: the question first, then the bag rolls in
const jump = +(new URLSearchParams(location.search).get('at') || 0); if (!jump) say('ask', Q); requestAnimationFrame(frame);
(async () => { for (let n = 0; ; n++) try { await Promise.all(deps(jump).map(need)); break; } catch (e) { if (n > 5) throw e; await new Promise(r => setTimeout(r, 1000 * (n + 1))); } booted = true; if (jump) { pos = goal = clamp(jump, 0, LAST); since = 0; body.classList.add('up'); } else enter(); for (let i = 0; i <= LAST; i++) try { await need(i); } catch { /* asked for again when it is due */ } })();
window.__xray = { async set(p, s = 0) { for (const d of deps(Math.ceil(p))) await need(d); trip = null; hush(); goal = Math.round(p); pos = p; since = s; armed = 0; }, ptr, user, get pos() { return pos; }, get since() { return since; }, go, R, state, get scale() { return [scale, samples]; } };
