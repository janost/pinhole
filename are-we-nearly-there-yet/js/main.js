import { init, gl, program, use, texture, target, into, quad, drop, ready } from './gl.js';
import { fix, num } from './fixed.js';
import { Survey, SLOPE, SUN_AZ, MOON_AZ, measure } from './survey.js';
import { LAND, LAND_HOME, DOWN, UP, FINISH } from './land.js';
import { Cars } from './cars.js';
import { Drive, S0, R0, scaleAt, smooth } from './drive.js';
import { Story, fact } from './story.js';
import { Sound } from './sound.js';

const $ = id => document.getElementById(id), canvas = $('c'), Q = new URLSearchParams(location.search), LAB = Q.has('lab'), root = document.body.classList;
const shut = () => root.add('closed');
if (!init(canvas)) { shut(); throw new Error('no WebGL2'); }
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); shut(); });

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const dpr = () => Math.min(devicePixelRatio || 1, 2), points = innerWidth * innerHeight * dpr() ** 2;
const survey = new Survey(LAB && +Q.get('n') || (points > 6e5 ? 1024 : 768)), cars = new Cars(Math.round(Math.sqrt(Math.min(2.2e6, points) / 42)));
const land = program(LAND), landHome = program(LAND_HOME), down = program(DOWN), up = program(UP), finish = program(FINISH);
const copy = program('uniform sampler2D src; out vec4 o; void main() { o = texelFetch(src, ivec2(gl_FragCoord.xy) * 2, 0); }');
const all = [land, landHome, down, up, finish, copy, cars.move, cars.show];

// ── the picture ──
// It is drawn small to begin with, and gets sharper for as long as the graphics card keeps up.
let W = 0, H = 0, scene, half, chain = [], quality = LAB ? 1 : .5;
function size() {
  const d = dpr(); canvas.width = Math.round(innerWidth * d); canvas.height = Math.round(innerHeight * d);
  const q = Math.min(quality, Math.sqrt(2.6e6 / (canvas.width * canvas.height))), w = Math.max(160, Math.round(canvas.width * q)), h = Math.max(160, Math.round(canvas.height * q));
  if (scene && w === W && h === H) return;
  for (const c of [scene, half, ...chain, ...chain.map(c => c.up)]) if (c) { drop(c.t); gl.deleteFramebuffer(c.f.fbo); }
  W = w; H = h;
  const mk = (w, h, f, o) => { const t = texture(w, h, f, o); return { t, f: target(t), w, h }; };
  scene = mk(W, H, 'rgba16f'); half = mk(W >> 1, H >> 1, 'rgba16f', { filter: 'NEAREST' }); chain = [];
  for (let k = 1, w = W >> 1, h = H >> 1; k < 8 && h > 6; k++, w >>= 1, h >>= 1) chain.push({ ...mk(w, h, 'r11'), up: mk(w, h, 'r11') });
}
size(); addEventListener('resize', () => { size(); place(); });

const pace = { sum: 0, n: 0, hold: 0 };
function keepUp(dt) {
  pace.sum += dt; if (++pace.n < 45 && (pace.sum < 1 || pace.n < 4)) return;
  const ms = pace.sum / pace.n * 1000; pace.sum = pace.n = 0; let q = quality;
  if (ms > 21) { q = Math.max(.35, quality * (ms > 60 ? .6 : ms > 34 ? .75 : .88)); pace.hold = performance.now() + (quality > .5 ? 12000 : 5000); }
  else if (ms < 17.8 && performance.now() > pace.hold) q = Math.min(1, quality * 1.12);
  if (q !== quality) { quality = q; size(); }
}

// ── where we are ──
const drive = new Drive(innerHeight > innerWidth * 1.1 ? 0 : -Math.PI / 2), story = new Story($('say'));
const NOWHERE = { x: 0n, y: 0n, period: 1, orbit: new Float64Array(2), size: 1, turn: 0 };       // what the island is surveyed from before we have an address
const state = { phase: 'top', u: 0, speed: 0, push: 0, time: 0, since: 0, need: 0, needs: [0, 0, 0, 0], tick: 0, lookX: 0, lookY: 0, wantX: 0, wantY: 0, rush: 0,
  home: { car: [-60, 16.5, 0, 0], door: 0, lampsOn: 1, smoke: 1 } };
const visited = [];
const CRUISE = 1.05, BACK = 13, DIST = 2.6, FOV = .9, MILES = 230;
const TALL = !drive.start;                                                                        // on a tall screen the island is laid out lengthways
/** How much further back to stand on a narrow screen. */
const shape = () => { const a = innerWidth / innerHeight, deep = Math.max(1, Math.min(1.45, 1.25 / a)), top = TALL ? Math.max(1.35, Math.min(2.4, 1.02 / a)) : Math.max(1, 1.5 / a); return top + (deep - top) * smooth(0, 5, state.u); };

// ── the survey ──
const LOG = Math.log2(S0 * 1.15 / R0), depthOf = n => Math.max(0, LOG + n), finestAt = u => Math.max(0, Math.ceil(u - LOG));
function sheetPlace(n) {
  const u = depthOf(n), c = drive.centre(u), y = drive.yaw(u), k = smooth(2, 5, u) * .5 * scaleAt(u);
  return { x: c.x - fix(Math.cos(y) * k), y: c.y - fix(Math.sin(y) * k) };
}
function order(share) {
  if (!survey.job) {
    const f = finestAt(state.u), last = drive.house ? finestAt(drive.end + .5) : 2;
    let n = null; for (const k of state.phase === 'back' ? [2, 1, 0, 3, 4, 5] : [f, f - 1, f - 2, f + 1, f + 2, f - 3, f - 4, f - 5, f + 3]) if (k >= 0 && k <= last && !survey.sheets.has(k)) { n = k; break; }
    if (n === null) return;
    const t = drive.at(depthOf(n)); survey.begin(n, sheetPlace(n), R0 * 2 ** -n, t ? t.house : NOWHERE);
  }
  survey.work(share);
}

// ── the view ──
/** How steeply we must look down at depth u to see over the hills between us and the road. */
function clearance(u, yaw, pitch) {
  const s = scaleAt(u), t = drive.at(u); if (!t || u < 2) return 0;
  const c = drive.centre(u), ox = num(c.x - t.house.x), oy = num(c.y - t.house.y), D = DIST * shape(); let need = 0;
  for (const f of [.2, .4, .7, 1]) {
    const r = D * f * Math.cos(pitch), [, d] = measure(t.house, ox - Math.cos(yaw) * r * s, oy - Math.sin(yaw) * r * s, 6000);
    need = Math.max(need, Math.atan2(Math.max(d, 0) / s * SLOPE * 1.1 + .12, r));
  }
  return need;
}
function camera() {
  const { u } = state, high = 1 - smooth(.3, 5.5, u), left = drive.house ? drive.end - u : 99;
  const near = 1 - smooth(0, 3.2, left), above = (1 - smooth(5, 8.5, left)) * smooth(1, 3.6, left);       // up over the garden to see the shape of it, then down to the gate
  const pitch = Math.min(1.545, Math.max(.44 - .29 * near + .62 * above + state.lookY, state.need * (1 - near)) * (1 - high) + (1.5 + state.lookY * .3) * high);
  return { yaw: drive.yaw(u) + state.lookX * (1 - high * .8), pitch, dist: DIST * shape(), rise: .30 * near };
}
function view() {
  const { yaw, pitch, dist, rise } = camera(), s = scaleAt(state.u), C = drive.centre(state.u), lv = [], lay = [], old = state.old, from = old ? survey.filed : survey.sheets, now = performance.now();
  let f = finestAt(state.u); while (f > 0 && !from.has(f)) f--;
  if (from.has(f + 1)) f++;                                                 // the next one down is ready: lean on it early
  let first = null;
  for (let k = f; k > f - 12 && k >= 0; k--) { const q = from.get(k); if (!q) { if (first) break; continue; } first = first || q;
    lv.push(num(C.x - q.centre.x) / s, num(C.y - q.centre.y) / s, s / q.R, 0); lay.push(q.layer); }
  const count = lay.length; while (lay.length < 14) { lay.push(0); lv.push(0, 0, 0, 0); }
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const fw = [cy * cp, -sp, sy * cp], rt = [-sy, 0, cy], upv = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]];
  return { ...(old ? { hT: survey.far, sT: survey.farS, pT: survey.farP } : { hT: survey.H, sT: survey.S, pT: survey.P }), lv, lay, count, finest: Math.max(0, 1 - (now - first.born) / 500), texelView: 2 / (old ? 256 : survey.N) / lv[2], pix: 2 * Math.tan(FOV / 2) / H,
    eye: [-fw[0] * dist, -fw[1] * dist + rise, -fw[2] * dist], look: [...rt, ...upv, ...fw.map(v => -v)], fw, rt, upv, res: [W, H] };
}
const dirOf = (az, tan) => { const l = Math.hypot(1, tan); return [Math.cos(az) / l, tan / l, Math.sin(az) / l]; };
/** Dusk at the top, dark by the time we are well in. */
function light() {
  const k = drive.house ? state.u / Math.max(drive.end, 20) : 0, low = drive.house ? smooth(drive.end - 9, drive.end - 1, state.u) : 0;
  // The Moon sinks as we arrive, and comes round to hang over her roof.
  const round = low && Math.atan2(Math.sin(drive.turns.at(-1).yaw1 - .36 - MOON_AZ), Math.cos(drive.turns.at(-1).yaw1 - .36 - MOON_AZ));
  return { sunDir: dirOf(SUN_AZ, .2 - .17 * smooth(0, .3, k)), moonDir: dirOf(MOON_AZ + round * low, .62 - .45 * low), night: smooth(.08, .5, k), sunset: smooth(.12, .34, k), lampW: .8 + .25 * smooth(0, .3, k) };
}
function garden() {
  const h = drive.house; if (!h) return [0, 0, 1e6, 0];
  const s = scaleAt(state.u), c = drive.centre(state.u); return [num(h.x - c.x) / s, num(h.y - c.y) / s, s / h.size, drive.turns.at(-1).yaw1 + Math.PI / 2 + .5];       // her front door looks at us, a little to one side
}

let was = null, seen = null;
function draw(dt) {
  const v = seen = view(), l = light(), g = garden(), { door, lampsOn, smoke, car } = state.home, nearby = drive.house && g[2] < 20;
  // In bands, so that no one job keeps the graphics card for long.
  const bands = Math.max(3, Math.ceil(W * H / (nearby ? 1.3e5 : 4.5e5))); into(scene.f); gl.enable(gl.SCISSOR_TEST);
  use(nearby ? landHome : land, { ...v, ...l, time: state.time, unit: scaleAt(state.u), over: state.u < 9 ? [num(drive.centre(state.u).x), num(drive.centre(state.u).y)] : [0, 0], garden: g, door, lampsOn, smoke, car });
  for (let b = 0; b < bands; b++) { const y0 = Math.floor(H * b / bands), y1 = Math.floor(H * (b + 1) / bands); gl.scissor(0, y0, W, y1 - y0); quad(); gl.flush(); }
  gl.disable(gl.SCISSOR_TEST);
  into(half.f); use(copy, { src: scene.t }); quad();                        // colour and distance, to read while the traffic is drawn over them
  const s = scaleAt(state.u), C = drive.centre(state.u);
  cars.update(v, half.t, was ? [num(was.C.x - C.x) / was.s, num(was.C.y - C.y) / was.s, was.s / s, 0] : [0, 0, 1, 0], dt); was = { s, C };
  into(scene.f); gl.colorMask(true, true, true, false);
  if (state.rush < .2) cars.draw(v, half.t, Math.max(2.2, H / 330), 1.15);
  gl.colorMask(true, true, true, true);
  let src = scene.t;
  chain.forEach((c, i) => { into(c.f); use(down, { src, px: [.5 / c.w, .5 / c.h], first: i ? 0 : 1 }); quad(); src = c.t; });
  for (let i = chain.length - 2; i >= 0; i--) { const c = chain[i]; into(c.up.f); use(up, { src, base: c.t, px: [1 / c.w, 1 / c.h], mixIn: .62 }); quad(); src = c.up.t; }
  into(null, canvas.width, canvas.height); use(finish, { src: scene.t, glow: src, res: [canvas.width, canvas.height], time: state.time, bloom: .16, rush: calm ? 0 : state.rush }); quad();
}

/** Screen position of a point of the map, in CSS pixels, and the other way about. */
function project(x, y) {
  const s = scaleAt(state.u), C = drive.centre(state.u), v = [(x - num(C.x)) / s - seen.eye[0], -seen.eye[1], (y - num(C.y)) / s - seen.eye[2]], d = a => a[0] * v[0] + a[1] * v[1] + a[2] * v[2], z = d(seen.fw), k = innerHeight / 2 / Math.tan(FOV / 2) / z;
  return [innerWidth / 2 + d(seen.rt) * k, innerHeight / 2 - d(seen.upv) * k];
}
function pointAt(px, py) {
  const k = 2 * Math.tan(FOV / 2) / innerHeight, a = (px - innerWidth / 2) * k, b = (innerHeight / 2 - py) * k, r = [0, 1, 2].map(i => seen.fw[i] + a * seen.rt[i] + b * seen.upv[i]);
  const t = Math.min(12, r[1] < -.02 ? -seen.eye[1] / r[1] : 12), s = scaleAt(state.u), C = drive.centre(state.u);
  return { x: C.x + fix((seen.eye[0] + r[0] * t) * s), y: C.y + fix((seen.eye[2] + r[2] * t) * s), r: s * .05 * t / 2.6 };
}

// ── finding her ──
const worker = new Worker(new URL('worker.js', import.meta.url), { type: 'module' }), waiting = new Map(); let asked = 0;
worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data.house); waiting.delete(data.id); };
const findHouse = (x, y, r, depth, seed = 11) => new Promise(done => { waiting.set(++asked, done); worker.postMessage({ id: asked, x, y, r, depth, seed }); });

let looking = false;
async function setOff(x, y, r, seed) {
  if (looking) return; looking = true; hear();
  const u0 = state.u, first = state.phase === 'top'; let house = await findHouse(x, y, r, first ? 1e-17 : Math.max(1e-29, Math.min(1e-17, scaleAt(u0) * 1e-9)), seed);
  if (!house && first) house = await findHouse(fix(-.748), fix(.105), .05, 1e-17, 11);
  looking = false; if (!house || (!first && house.size > scaleAt(state.u) * 1e-4)) return false;
  drive.turn(first ? 0 : state.u, house, drive.yaw(state.u)); survey.tearOff(finestAt(state.u));
  if (first) { state.phase = 'away'; state.since = 0; state.speed = 0; root.remove('top'); root.add('away'); story.begin(house.period, drive.end, drive.end / CRUISE); if (!visited.length) $('hint').textContent = matchMedia('(pointer: coarse)').matches ? 'Pinch to go faster. Tap to turn off.' : 'Scroll to go faster. Click to turn off.'; }
  else { story.facts.period = house.period; story.turning(); }
  sound?.setHouse(house);
  return true;
}
function goHome() {
  if (state.phase !== 'home') return;
  state.phase = 'back'; state.since = 0; state.from = state.u; root.remove('home'); story.homeward(); sound?.rush(BACK);
  visited.push([num(drive.house.x), num(drive.house.y)]);
}

// ── sound ──
let sound = null, muted = false;
function hear() {
  if (sound || muted) return; const A = window.AudioContext; if (!A) return;
  const ctx = new A(); ctx.resume(); sound = new Sound(ctx); if (drive.house) sound.setHouse(drive.house);
}
$('snd').onclick = () => { muted = !muted; $('snd').classList.toggle('off', muted); if (!sound) hear(); sound?.mute(muted); };
document.addEventListener('visibilitychange', () => sound?.ctx[document.hidden ? 'suspend' : 'resume']());

// ── signs ──
function noughts() { const d = DIST * scaleAt(state.u) * MILES; return d >= 1 ? 0 : Math.floor(-Math.log10(d)); }
function sign() {
  if (state.phase === 'home') return '0 miles';
  const d = DIST * scaleAt(state.u) * MILES; if (d >= 10) return Math.round(d) + ' miles'; if (d >= 1) return d.toFixed(1) + ' miles';
  const n = noughts(); return `0.${'0'.repeat(n)}${Math.min(99, Math.round(d * 10 ** (n + 2)))} miles`;
}
const PLACES = [['Seahorse Valley', -.748, .105, 'l', .1], ['Elephant Valley', .29, .012, 'r', .02], ['Triple Spiral Valley', -.09, TALL ? .655 : -.655, 'r', .02], ['Douady’s Rabbit', -.16, -1.033, 'r', .02], ['The Airplane', -1.7686, .002, 'l', .01], ['Feigenbaum Point', -1.402, .002, 'b', .02], ['Misiurewicz Point', -.1011, .9563, 'r', .02]];
const labels = PLACES.map(([name, x, y, side, r], i) => {
  const b = document.createElement('button'); b.className = side; b.textContent = name; b.onclick = () => setOff(fix(x), fix(y), r * .5, 11 + i + visited.length * 7); if (TALL && /Feig|Misi/.test(name)) b.hidden = true; $('map').append(b); return b;
});
const pins = [];
/** Puts the names where they belong. */
function place() {
  if (!seen || state.phase !== 'top') return;
  PLACES.forEach(([, x, y, side], i) => { const [px, py] = project(x, y), b = labels[i]; b.style.transform = `translate(${px}px, ${py}px) translate(${side === 'l' ? '-100%' : side === 'b' ? '-50%' : '0'}, ${side === 'b' ? '0' : '-50%'}) translate(${side === 'l' ? -10 : side === 'b' ? 0 : 10}px, ${side === 'b' ? 9 : 0}px)`; });
  visited.forEach(([x, y], i) => { const [px, py] = project(x, y); if (!pins[i]) { pins[i] = document.createElement('i'); $('map').append(pins[i]); } pins[i].style.transform = `translate(${px}px, ${py}px)`; });
}

// ── hands ──
let press = null, pinch = 0;
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { state.wantX = (e.clientX / innerWidth - .5) * .55; state.wantY = (e.clientY / innerHeight - .5) * .22; }
  else if (press) { state.wantX = Math.max(-.6, Math.min(.6, press.x0 - (e.clientX - press.x) / innerWidth * 1.4)); state.wantY = Math.max(-.12, Math.min(.35, press.y0 + (e.clientY - press.y) / innerHeight * .8)); }
});
canvas.addEventListener('pointerdown', e => { if (e.isPrimary) press = { x: e.clientX, y: e.clientY, x0: state.wantX, y0: state.wantY, t: performance.now() }; });
canvas.addEventListener('pointerup', e => {
  if (!press || !e.isPrimary) return; const still = Math.hypot(e.clientX - press.x, e.clientY - press.y) < 10 && performance.now() - press.t < 600; press = null;
  if (!still || !seen) return; const p = pointAt(e.clientX, e.clientY);
  if (state.phase === 'top') setOff(p.x, p.y, p.r, 1 + Math.floor(Math.random() * 1e4));
  else if (state.phase === 'away') { if (drive.end - state.u < 14 || scaleAt(state.u) < 1e-21) story.late(); else if (state.u > 3) setOff(p.x, p.y, p.r * 1.5, 1 + Math.floor(Math.random() * 1e4)); }
});
addEventListener('pointercancel', () => press = null);
// Scrolling is the accelerator, the same way round as on a map: forwards to get there sooner, back to brake.
addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); const px = e.deltaY * (e.deltaMode ? 24 : 1); state.push = Math.max(-1, Math.min(2.4, state.push - px * .0022)); }, { passive: false });
addEventListener('touchmove', e => { if (e.touches.length !== 2) return; const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) state.push = Math.max(-1, Math.min(2.4, state.push + (d - pinch) * .012)); pinch = d; }, { passive: true });
addEventListener('touchend', () => pinch = 0);
const keys = new Set(); addEventListener('keydown', e => { keys.add(e.key); if (e.key === 'm') $('snd').click(); }); addEventListener('keyup', e => keys.delete(e.key));
$('back').onclick = goHome;

// ── time ──
function step(dt) {
  const st = state; st.time += dt; st.since += dt; st.tick++;
  if (keys.has('ArrowUp')) st.push = Math.min(2.4, st.push + dt * 2.5); if (keys.has('ArrowDown')) st.push = Math.max(-1, st.push - dt * 2.5);
  if (keys.has('ArrowLeft')) st.wantX = Math.max(-.6, st.wantX - dt * .5); if (keys.has('ArrowRight')) st.wantX = Math.min(.6, st.wantX + dt * .5);
  st.push *= Math.exp(-dt * .55);
  st.lookX += (st.wantX - st.lookX) * Math.min(1, dt * 1.8); st.lookY += (st.wantY - st.lookY) * Math.min(1, dt * 1.8);
  const h = st.home, k = drive.house ? st.u / drive.end : 0;
  if (st.phase === 'away') {
    const left = drive.end - st.u, want = Math.min(CRUISE * (1.4 - .4 * smooth(5, 9, st.u)) * (1 + st.push * (st.push > 0 ? 1 : .95)), .045 + left * .42) * smooth(0, 3.5, st.since + .3);
    st.speed += (want - st.speed) * Math.min(1, dt * 1.7);
    if (!survey.sheets.has(finestAt(st.u + .04))) st.speed *= Math.exp(-dt * 7);          // never outrun the survey
    st.u = Math.min(drive.end, st.u + st.speed * dt);
    const i = st.tick & 3, ahead = [0, .5, 1, 1.6][i]; st.needs[i] = clearance(Math.min(drive.end, st.u + ahead), drive.yaw(st.u) + st.lookX, .44);
    st.need += (Math.max(...st.needs) - st.need) * Math.min(1, dt * 1.7);
    story.update(dt, k, noughts());
    if (left < 1.5) { st.phase = 'home'; st.since = 0; story.script = null; sound?.arrive(); }
  } else if (st.phase === 'home') {
    st.u += Math.min(drive.end - st.u, dt * (.045 + (drive.end - st.u) * .42));
    const t = st.since, e = Math.min(1, t / 6.2), roll = 1 - (1 - e) ** 2.4;
    h.car = [-46 + 42.4 * roll, 16.5, 0, smooth(0, 1, t) * (1 - smooth(7, 7.5, t))]; h.door = smooth(8.6, 9.8, t);
    if (once('car', t > 7.1)) sound?.carDoor();
    if (once('door', t > 8.5)) { sound?.frontDoor(); story.door(); }
    if (once('card', t > 15)) { $('fact').textContent = fact(drive.house); root.add('home'); }
    if (!story.queue.length || t > 8.5) story.update(dt, 0, 0);
  } else if (st.phase === 'back') {
    // Everything we passed, backwards, in a few seconds.
    const e = Math.min(1, st.since / BACK), ease = e < .5 ? 4 * e ** 3 : 1 - (2 - 2 * e) ** 3 / 2, u = st.from * (1 - ease);
    st.rush = Math.min(.16, Math.max(0, (st.u - u) / Math.max(dt, .001) * .016)); st.speed = 0; st.u = u; st.old = st.u > 3.2 || !survey.sheets.has(2);
    st.need += (clearance(st.u, drive.yaw(st.u), .44) * smooth(4, 8, st.u) - st.need) * Math.min(1, dt * 5);
    h.door = Math.min(h.door, 1 - smooth(0, .8, st.since)); h.car[3] = smooth(0, .3, st.since);
    story.update(dt, 0, 0);
    if (e === 1) { st.phase = 'top'; st.since = 0; st.old = false; st.rush = 0; st.need = 0; st.needs = [0, 0, 0, 0]; drive.turns = []; marks.clear(); h.car = [-60, 16.5, 0, 0]; h.door = 0; root.remove('away'); root.add('top'); $('hint').textContent = 'Take any road. She lives down all of them.'; place(); }
  }
  if (st.phase === 'away' && !visited.length) root.toggle('tip', st.since > 7 && st.since < 15);
  if (st.phase !== 'top' && st.tick % 6 === 0) $('dist').lastElementChild.textContent = sign();
  if (st.phase === 'top' && st.tick % 2 === 0) place();
  sound?.update(st.phase === 'away' ? st.speed : st.phase === 'home' ? Math.max(0, 1 - st.since / 6) * .6 : 0, st.phase === 'home' ? 1 : drive.house ? smooth(.93, 1, k) : 0, 1 - smooth(0, 4, st.u));
  order(1); if (st.phase === 'top' || st.speed < .4) order(1);
}
const marks = new Set(), once = (name, when) => when && !marks.has(name) && !!marks.add(name);

let last = 0, begun = false;
function frame(now) {
  requestAnimationFrame(frame);
  const gap = (now - last) / 1000, dt = Math.min(.05, gap || .016); last = now;
  if (!survey.compiled || !all.every(ready)) return;
  step(dt);
  if (!begun && !(begun = survey.sheets.has(1))) return;                    // only at the start: later on, finer sheets take its place
  draw(dt); if (gap < 2) keepUp(gap);
  if (!root.contains('ready') && survey.sheets.has(2)) root.add('ready');
}
if (!LAB) requestAnimationFrame(frame);
else import('../workshop/bench.js').then(m => m.bench({ scaleAt, state, drive, survey, step, draw, setOff, goHome, order, clearance, finestAt, depthOf, sheetPlace, NOWHERE, R0, fix, gl, root, place, ready: () => survey.compiled && all.every(ready), get quality() { return quality; } }));
