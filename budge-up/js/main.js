import { gl, canvas, hdr } from './gl.js';
import { V, load, resize, lens, frame } from './view.js';
import { T, Camera, fill, view, porter, room, occupant } from './hotel.js';
import { clamp, lerp, smooth } from './geo.js';
import { entry, comma } from './names.js';
import { CHIMNEYS } from './outside.js';
import * as A from './sound.js';
const { sin, cos, PI, max, min, abs, floor, exp, log, LN2 } = Math, $ = id => document.getElementById(id), body = document.body;
const cam = new Camera(); let t = 0, last = 0, W = 1, Hh = 1, dpr = 1, budget = 9e5, shake = 0, free = false, idle = 0; const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── clock ───────────────────────────────────────────────────────────────────
const waits = []; const wait = s => new Promise(r => waits.push([t + s, r])); const until = f => new Promise(r => waits.push([f, r]));

// ── camera moves ────────────────────────────────────────────────────────────
// A move is planned in the metres of where it ends. Height of view goes from one to the other exponentially, by way of a wider view if there is far to go,
// and sideways speed is kept in proportion to it, so that it always looks like the same speed.
let flight = null; const vel = { x: 0, y: 0, z: 0 };
function at(n, o = {}) { const r = room(n), c = new Camera(); c.K = r.k; c.I = r.i; c.x = o.x ?? 2; c.v = max(o.v ?? 4.1, (o.w ?? 5) / (W / Hh)); c.y = (o.y ?? 1.42) - (o.sink ?? (W > Hh ? .10 : .12)) * c.v; return c; }
const wide = () => { // the whole hotel, with room underneath for the pavement and whatever is written on it
  const c = new Camera(), a = W / Hh; c.x = 2; if (a > 1) { c.v = max(7.7, 5.4 / a); c.y = c.v * .39; } else { c.v = max(8.4, 5.1 / a); c.y = c.v * (.5 - min(.34, 262 / Hh)); } return c; };
function fly(B, dur) {
  const [px, py, ps] = B.place(cam.K, cam.I), dx = px + cam.x * ps - B.x, dy = py + cam.y * ps - B.y, la = log(cam.v) + (B.K - cam.K) * LN2, lb = log(B.v), dist = Math.hypot(dx, dy), N = 240; let h = 0, R, l;
  const time = () => dur ?? clamp(1.1 + .34 * (abs(la - lb) + 2 * h) / LN2, 1.2, 15);
  for (; ; h += .35) { l = Float64Array.from({ length: N + 1 }, (_, i) => lerp(la, lb, i / N) + h * 4 * i / N * (1 - i / N)); R = new Float64Array(N + 1); for (let i = N - 1; i >= 0; i--) R[i] = R[i + 1] + part(l[i], l[i + 1]) / N; if (dist / R[0] < 1.15 * time() + .4 || h > 60) break; }
  flight = { B, dx, dy, l, R, N, t0: t, dur: time() }; vel.x = vel.y = vel.z = 0; return flight.dur;
}
const part = (a, b) => abs(b - a) < 1e-6 ? exp(a) : (exp(b) - exp(a)) / (b - a);
function steer(dt) {
  if (flight) {
    const f = flight, q = clamp((t - f.t0) / f.dur), e = q * q * q * (q * (q * 6 - 15) + 10), u = lerp(q, e, .8) * f.N, i = min(f.N - 1, floor(u)), k = u - i, lv = lerp(f.l[i], f.l[i + 1], k), rest = (f.R[i + 1] + part(lv, f.l[i + 1]) * (1 - k) / f.N) / f.R[0];
    cam.K = f.B.K; cam.I = f.B.I; cam.x = f.B.x + f.dx * rest; cam.y = f.B.y + f.dy * rest; cam.v = exp(lv); if (q >= 1) flight = null;
  } else { cam.x += vel.x * cam.v * dt; cam.y += vel.y * cam.v * dt; const k = exp(-dt * 5); vel.x *= k; vel.y *= k; if (abs(vel.z) > 1e-4) { zoom(exp(vel.z * dt * 6), aim.x, aim.y); vel.z *= exp(-dt * 6); } }
  cam.settle(); bounds();
}
function bounds() { // stay in reach of the building
  const m = wide(), most = m.v * 1.22; if (cam.K === 0 && cam.v > most) cam.v = most; const [lx, , ls] = cam.place(0, 0n), a = W / Hh, hw = cam.v * a / 2; const lo = lx - (cam.K ? .3 * cam.v : .4), hi = lx + 4 * ls + (cam.K ? .3 * cam.v : .4);
  if (!flight) { cam.x = hi - lo < 1.2 * hw ? lerp(cam.x, clamp(cam.x, (lo + hi) / 2 - .7, (lo + hi) / 2 + .7), .1) : clamp(cam.x, min(lo + hw * .5, (lo + hi) / 2), max(hi - hw * .5, (lo + hi) / 2)); cam.y = min(cam.y, 6 - .02 * cam.v); const [, ly] = cam.place(0, 0n); cam.y = max(cam.y, ly + m.y / m.v * cam.v * .985); }
}
const aim = { x: 0, y: 0 }; const metres = (x, y) => [cam.x + (x / W - .5) * cam.v * W / Hh, cam.y + (.5 - y / Hh) * cam.v];
function zoom(k, x, y) { const [mx, my] = metres(x, y); cam.v *= k; const [nx, ny] = metres(x, y); cam.x += mx - nx; cam.y += my - ny; cam.settle(); }

// ── words ───────────────────────────────────────────────────────────────────
const sayEl = $('say'); let sayNo = 0; async function say(text, s = 0) { const me = ++sayNo; card(null); sayEl.classList.remove('on'); if (sayEl.textContent) await wait(.25); if (me !== sayNo) return; sayEl.textContent = text; sayEl.classList.toggle('on', !!text); if (s) { await wait(s); if (me === sayNo) sayEl.classList.remove('on'); } }
const cardEl = $('card'); let shown = null; function card(n) {
  if (n === null) { shown = null; cardEl.hidden = true; return; } if (shown === n + ':' + T.ops.length) return; shown = n + ':' + T.ops.length; const [h, a, b] = cardEl.children;
  h.style.fontSize = n > 10n ** 40n ? '11px' : ''; h.textContent = n === 1n ? 'Lobby' : 'Room ' + comma(n); if (n === 1n) { a.textContent = 'The porter.'; b.textContent = T.ops.length > 6 ? 'Has stopped apologising.' : 'On nights. It has always been nights.'; } else { const key = occupant(n); [a.textContent, b.textContent] = entry(key, n, moved(key, n)); } sayNo++; sayEl.classList.remove('on'); cardEl.hidden = false;
}
const moved = key => { const o = T.ops.length; if (key[0] === 'g') return o; const id = +key.split(':')[1]; return o - T.ops.findIndex(q => q.id === id) - 1; };
// The order goes up the building by word of mouth, at half the size and twice the pitch each time.
const echoes = []; function shout(text, voice) { const k0 = max(0, floor(cam.level + .01)); for (let i = 0; i < 9; i++) { const e = document.createElement('span'); e.textContent = text; e.style.opacity = 0; $('echo').append(e); e._w = e.offsetWidth / 100; echoes.push({ e, k: k0 + i, t: t + i * .16, life: 1.5 - i * .04 }); } if (voice) for (let i = 0; i < 6; i++) A.shout(i, i * .2, .9 / (1 + i * .5), voice); }
function placeEchoes() {
  for (let i = echoes.length - 1; i >= 0; i--) { const q = echoes[i], a = t - q.t; if (a > q.life) { q.e.remove(); echoes.splice(i, 1); continue; } const s = 2 ** (cam.K - q.k), y = 6 * (1 - s) + 1.62 * s, px = Hh / cam.v; let cx = cam.x; if (q.k === 0) cx = 2; const [lx, , ls] = cam.place(0, 0n); cx = clamp(cx, lx, lx + 4 * ls);
    const pop = a < 0 ? 0 : 1 + .25 * exp(-a * 9) * cos(a * 20), size = min(1.05 * s * px, W * .92 / q.e._w) / 100 * pop, x = W / 2 + (cx - cam.x) * px - q.e._w * 100 * size / 2, Y = Hh / 2 - (y - cam.y) * px - 50 * size; q.e.style.transform = `translate(${x}px,${Y}px) scale(${size})`; q.e.style.opacity = a < 0 || size < .02 ? 0 : smooth(q.life, q.life - .4, a); }
}
const UP = [[1, .16, 700, 1180], [.92, .07, 500, 1700], [1.28, .24, 690, 1120]], STAIRS = [[1, .12, 560, 1500], [.95, .1, 420, 2000], [1.1, .12, 560, 1000], [1.05, .1, 420, 2000], [1.3, .13, 700, 1150], [1.2, .3, 520, 1700]];

// ── moving people about ─────────────────────────────────────────────────────
let queue = 0, busy = false;
async function budge(type, o = {}) {
  const k0 = o.k0 ?? max(0, floor(cam.level) - 1), w = o.awake || { t, until: t + 30, k0 }; if (!o.awake) { T.wakes.push(w); if (T.wakes.length > 3) T.wakes.shift(); A.lightsUp(); } await wait(o.lead ?? 1.5);
  porter.armR = 2.3; porter.nod = -.35; shout(type === 'one' ? 'Budge up!' : 'Everybody upstairs!', type === 'one' ? UP : STAIRS); await wait(.9);
  const op = { type, id: T.ops.length, first: !T.ops.length, t, end: t + (type === 'one' ? 12.8 : 19.6), K: cam.K, v: cam.v, k0, routes: new Map() }; T.caller = null; T.ops.push(op); w.until = op.end - 3; A.shuffle(type === 'one' ? 5 : 6, type); wait(1.2).then(() => { porter.armR = .05; porter.nod = 0; }); if (type === 'all') { wait(5).then(() => A.whoosh()); } return op;
}
const SORRY = ['Sorry about this.', 'It is only ever one along.', 'Nobody minds. We have checked, as far as we got.', 'Mind the step.', 'You would do the same for them.', 'Room for one more. There is always room for one more.', 'Thank you. Thank you. Thank you. And so on.'];
async function ring() {
  if (busy) { if (queue < 2 && T.ops.length) queue++; return; } busy = true; desk(); if (T.ops.length === 0) await opening(); else { const n = T.ops.length; say(['We are full, I’m afraid.', 'Full.', 'Still full.', 'Full, as ever.', 'You’ll never guess.'][min(4, n - 1) % 5] + ' One moment.'); if (cam.level < 2.2 && !flight && !touching) fly(wide(), 1.8); const op = await budge('one'); say(SORRY[(n - 1) % SORRY.length], 4); await until(() => t > op.end - 2.6); }
  busy = false; desk(); if (queue) { queue--; bell(); }
}
async function party() {
  if (busy) return; busy = true; desk(); say('How many of you? … I see. Infinitely.'); { const c = wide(); if (W > Hh) { c.v *= 1.2; c.y = c.v * .455; } fly(c, cam.level < 3 ? 3 : undefined); } await wait(2.6); const op = await budge('all', { lead: .5, k0: 0 }); await wait(1.2); say('Up one floor, left-hand door. That leaves every right-hand room free.', 5); await until(() => t > op.t + 8); say('They came by umbrella. There was no booking.', 5); await until(() => t > op.end - 2); say('That is everybody. It is also still full.', 4); busy = false; desk(); if (queue) { queue--; bell(); }
}
async function opening() {
  body.classList.add('rung'); fly((() => { const c = wide(); c.v *= .95; c.y -= .08; return c; })(), 5); const w = { t: t + .35, until: t + 60, k0: 0 }; T.wakes.push(w); wait(.35).then(A.lightsUp); await wait(2.5);
  A.creak(2.3); let a = .012, v = 0; T.fold = a; await until(dt => { v += (2.6 * sin(a) + .10) * dt; a = min(PI / 2, a + v * dt); T.fold = a; return a >= PI / 2; }); T.fold = PI / 2; A.thud(); shake = 1; T.puff = t; navigator.vibrate?.(60); T.jolt = t;
  await wait(1.7); say('We’re full, I’m afraid.'); porter.turn = .15; await wait(2.6); say('Infinitely many rooms, and every one of them taken.'); await wait(3.3); say('One moment.'); porter.turn = -.3; await wait(1.3); say('');
  const c = wide(); if (W > Hh) { c.v = 5.6; c.y = 3.72; } fly(c, 3.2); const op = await budge('one', { lead: .2, awake: w }); await wait(3.4); say('Room 2. Up the ladder. The bed will still be warm.', 4.4); await wait(1.4); fly(at(2n), 3.6); await until(() => t > op.t + 9.6);
  say('Good night.', 3); T.dusk = [t, T.night, .10]; w.until = t; await wait(1.2); hushTo = 1; A.click(0); await wait(2.4); desk(true); fly(wide(), 9); await wait(9.5);
  if (T.ops.length < 2) { A.ding(); await wait(1.4); hushTo = 0; say('Ah.'); await wait(.9); fly(at(2n, { x: 4, v: 4.6, w: 8 }), 2.6); await wait(1.2); const op2 = await budge('one', { lead: .4 }); T.dusk = [t, T.night, .30]; say('Sorry about this.', 3); await wait(5); fly(at(3n), 2.4); await wait(4.2); say('Room 3. The same, but slightly further along.', 4); await wait(4.6);
    say('People do ask what it is like at the top.', 3.4); await wait(2.2); T.dusk = [t, T.night, .66]; const far = 174480n, d = fly(at(far), 12); // a bear, dancing
     await wait(5.4); say('We send somebody up to look, now and then.', 3.6); await wait(d - 5); card(far); await wait(6); T.dusk = [t, T.night, .5]; }
  free = true; busy = false; idle = 0; desk(); say('Look round. Ring as often as you like. We are always full, and there is always room.', 7);
}
let hushTo = 0;
function bell() { A.start(); A.ding(); $('bell').classList.add('hit'); setTimeout(() => $('bell').classList.remove('hit'), 160); idle = 0; $('mute').hidden = false; ring(); }
function desk(early) { const f = free; $('bell').disabled = busy && !T.ops.length; $('party').hidden = !f; $('party').disabled = busy; $('find').hidden = !f; $('street').hidden = !(f && cam.level > 1.3); body.style.setProperty('--desk', $('desk').offsetHeight + 14 + 'px'); }

// ── hands ───────────────────────────────────────────────────────────────────
const ptr = new Map(); let touching = false, moved_ = 0, pinch = 0, over = null; const par = { x: 0, y: 0, tx: 0, ty: 0 }; const can = () => free;
const grab = () => { if (flight) flight = null; idle = 0; };
canvas.addEventListener('pointerdown', e => { ptr.set(e.pointerId, [e.clientX, e.clientY]); moved_ = 0; touching = true; try { canvas.setPointerCapture(e.pointerId); } catch { } canvas.classList.add('held'); pinch = 0; });
canvas.addEventListener('pointermove', e => {
  par.tx = e.clientX / W - .5; par.ty = e.clientY / Hh - .5; const p = ptr.get(e.pointerId); if (!p) { hover(e.clientX, e.clientY); return; } const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved_ += abs(dx) + abs(dy); p[0] = e.clientX; p[1] = e.clientY; if (moved_ < 6 || !can()) return; grab(); const s = cam.v / Hh;
  if (ptr.size === 1) { cam.x -= dx * s; cam.y += dy * s; vel.x = lerp(vel.x, -dx / Hh * 60, .3); vel.y = lerp(vel.y, dy / Hh * 60, .3); cam.settle(); bounds(); }
  else { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; cam.x -= dx * s / 2; cam.y += dy * s / 2; if (pinch) zoom(pinch / d, mx, my); pinch = d; vel.x = vel.y = 0; bounds(); }
});
const lift = e => { const one = ptr.size === 1; ptr.delete(e.pointerId); pinch = 0; if (!ptr.size) { touching = false; canvas.classList.remove('held'); } if (one && moved_ < 6 && e.type === 'pointerup') poke(e.clientX, e.clientY); };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('pointerleave', () => { over = null; canvas.classList.remove('on'); });
canvas.addEventListener('wheel', e => { e.preventDefault(); if (!can()) return; grab(); aim.x = e.clientX; aim.y = e.clientY; const d = clamp(e.deltaY * (e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? 300 : 1), -160, 160); vel.z = clamp(vel.z + d * (e.ctrlKey ? .006 : .0021), -.9, .9); }, { passive: false });
const under = (x, y) => { const m = metres(x, y); return m[1] > 6 ? null : cam.find(m[0], m[1]); };
function hover(x, y) { if (!can() || flight) return; const n = under(x, y); over = n; canvas.classList.toggle('on', !!n); if (n && 4 * 2 ** (cam.K - room(n).k) * Hh / cam.v > 60 && !busy) card(n); }
function poke(x, y) {
  idle = 0; if (!T.ops.length && !busy) { if (body.classList.contains('ready')) bell(); return; } if (!can()) return; const n = under(x, y); if (!n) return; visit(n);
}
function visit(n, quick) { // go there, and put the light on as we arrive
  const r = room(n), s = 2 ** (cam.K - r.k), here = !flight && abs(at(n).v * s / cam.v - 1) < .25 && abs(cam.place(r.k, r.i)[0] + 2 * s - cam.x) < 1.2 * s, d = here && !quick ? 0 : fly(n === 1n ? wide() : at(n));
  if (n !== 1n) { T.touched.delete(n); T.touched.set(n, { t: t + max(.15, d - 1.4), stay: 9 }); if (T.touched.size > 40) T.touched.delete(T.touched.keys().next().value); A.click(2); play(r, .9, 0, A.S.now + .05); } if (!busy) card(n);
}
$('bell').addEventListener('click', bell); $('party').addEventListener('click', () => { A.start(); A.ding(); A.ding(.16, 1.06); A.ding(.29, .97); idle = 0; party(); });
$('street').addEventListener('click', () => { idle = 0; card(null); fly(wide()); });
$('number').addEventListener('input', e => { const v = e.target.value.replace(/\D/g, ''); if (v !== e.target.value) e.target.value = v; });
$('find').addEventListener('submit', e => { e.preventDefault(); const v = $('number').value.replace(/\D/g, ''); if (!v) return; const n = BigInt(v); idle = 0; $('number').blur(); if (n < 1n) { say('There is no room 0. That would be the pavement.', 4); return; } A.start(); visit(n, true); });
$('mute').addEventListener('click', () => { const on = $('mute').getAttribute('aria-pressed') === 'true'; $('mute').setAttribute('aria-pressed', !on); A.mute(on); });
addEventListener('keydown', e => {
  if (e.target.id === 'number' || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key; if (k === 'b' || (k === ' ' && e.target === body) || (k === 'Enter' && e.target === body)) { e.preventDefault(); if (body.classList.contains('ready')) bell(); return; } if (!can()) return; const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k];
  if (m) { grab(); vel.x += m[0] * .9; vel.y += m[1] * .9; e.preventDefault(); } if (k === '+' || k === '=' || k === '-') { grab(); aim.x = W / 2; aim.y = Hh / 2; vel.z += k === '-' ? .35 : -.35; }
});

// ── the tune ────────────────────────────────────────────────────────────────
// Room n plays note n mod 15, and doubling carries 1 2 4 8 round to 1, 3 6 12 9 round to 3 and so on: a room always has the same note as the room above it on
// the left. So each floor plays the floor below's tune an octave up and twice as fast with new notes in between, all the way up, and it never clashes.
const ORBIT = [4, 0, 0, 1, 0, 2, 1, 3, 0, 1, 2, 3, 1, 3, 3], KEY = [[0, 4, 7, 9, 14], [-3, 0, 4, 7, 11], [-7, 0, 5, 9, 7], [-5, 2, 7, 5, 9]], BAR = 13; const tune = { on: 0, x: 0, bar: 0, done: new Set() };
function play(r, v, pan, at) { const o = r.k - cam.level, oct = Math.round(o) + 2 + (o < -.5 ? 1 : 0); A.note(KEY[tune.bar % 4][ORBIT[r.note]], clamp(r.k - floor(cam.level + .5) + 2, 0, 7), at, v, pan); }
function sweep(dt) { // a line crosses the hotel from left to right, and every room sounds as it passes
  const [lx, , ls] = cam.place(0, 0n), hw = cam.v * W / Hh / 2, x0 = max(lx, cam.x - hw), x1 = min(lx + 4 * ls, cam.x + hw), ph = (t / BAR) % 1, bar = floor(t / BAR), look = .09 / BAR; if (bar !== tune.bar) { tune.bar = bar; tune.done.clear(); } tune.x = lerp(x0, x1, ph); const ahead = lerp(x0, x1, ph + look), speed = (x1 - x0) / BAR;
  tune.on += ((T.ops.length && T.fold > 1.5 ? 1 : 0) - tune.on) * min(1, dt * .4); if (tune.on < .02) return;
  for (const s of view.list.values()) { const r = s.r; if (r.n === 1n) continue; const o = r.k - cam.level; if (o < -1.2 || o > 5.4) continue; const since = (tune.x - s.x) / speed;
    if (since >= 0 && since < 3) s.lamp += tune.on * exp(-since * 2.1) * (.16 + 1.05 * T.hush) * min(1, since * 12 + .2) * smooth(-1.2, .2, o);
    if (A.S.ready && s.x >= tune.x - speed * .03 && s.x < ahead && !tune.done.has(r.n)) { tune.done.add(r.n); const v = exp(-((o - 1.4) ** 2) / 4.2) * (o > 3 ? .5 : 1) * tune.on * (.55 + .35 * T.hush) * (busy && T.hush < .5 ? .6 : 1); play(r, v * (.75 + .5 * r.u), (s.x - cam.x) / hw * .8, A.S.now + max(0, (s.x - tune.x) / speed) + .02); if (T.hush > .5 && r.k === floor(cam.level + .5) + 1 + (r.note & 1)) A.snore(r.k - cam.level, (s.x - cam.x) / hw, T.hush); } }
}

// ── frame ───────────────────────────────────────────────────────────────────
function size() { W = innerWidth; Hh = innerHeight; dpr = min(devicePixelRatio || 1, 2, Math.sqrt(budget / (W * Hh))); resize(max(2, Math.round(W * dpr)), max(2, Math.round(Hh * dpr))); }
// Start small, and take more pixels only while the frames keep coming on time. One step too far is taken back for good.
let slow = 17, seen = 0, ceiling = 2.7e6;
function pace(ms) {
  if (ms > 250 || document.hidden) { seen = 0; return; } slow = lerp(slow, ms, .05); if (++seen < 70) return; seen = 0;
  if (slow > 23) { if (budget > 4.5e5) { ceiling = budget * .8; budget *= .72; size(); } else view.fine = 420; } else if (slow < 18.5 && budget * 1.4 < ceiling && V.w * V.h > budget * .97) { budget *= 1.4; size(); }
}
const motes = Array.from({ length: 64 }, (_, i) => [((i * .618034) % 1), ((i * .7548777) % 1), ((i * .5698403) % 1)]);
function tick(now) {
  requestAnimationFrame(tick); if (!V.ready) return; const ms = now - last; last = now; const dt = clamp(ms / 1000, 0, .1); pace(ms); t += dt; T.now = t; idle += dt; if (innerWidth !== W || innerHeight !== Hh) size();
  for (let i = waits.length - 1; i >= 0; i--) { const [a, r] = waits[i]; if (typeof a === 'function' ? a(dt) : t >= a) { waits.splice(i, 1); r(); } }
  if (T.dusk) T.night = lerp(T.dusk[1], T.dusk[2], smooth(0, 5, t - T.dusk[0])); T.hush += clamp(hushTo - T.hush, -dt * 1.6, dt * .38);
  steer(dt); shake *= exp(-dt * 4.2); par.x += (par.tx - par.x) * min(1, dt * 3); par.y += (par.ty - par.y) * min(1, dt * 3);
  const px = V.h / cam.v; fill(cam, W / Hh, px, t); sweep(dt); if (tune.on > .02) relight();
  const s = still ? 0 : shake, cx = cam.x + s * .012 * cam.v * sin(t * 61), cy = cam.y + s * .02 * cam.v * sin(t * 47), c = lens(cx, cy, cam.v, W / Hh, still ? 0 : par.x * .34, still ? 0 : -par.y * .10), [lx, ly, ls] = cam.place(0, 0n), w = T.wakes.at(-1), hw = cam.v * W / Hh / 2 + .4;
  sparks(lx, ls, hw);
  frame({ cam: c, time: t, amb: [.075, .085, .19].map(v => v * (1 + .25 * T.hush)), high: smooth(0, 16, cam.level), pan: [cam.x * .004 * min(1, 1 / cam.v), 0], fade: 1, horizon: clamp((ly + 3.9 * ls - cam.y) / cam.v + .5, -.5, .62), neon: T.ops.length ? 1 : .55 + .45 * (sin(t * 3) > -.6 ? 1 : .2), fold: view.ground,
    dust: view.top < 6 && view.y1 > view.top ? { rect: [max(lx, cam.x - hw * 1.4), view.top, min(lx + 4 * ls, cam.x + hw * 1.4), 6], px, night: T.night, hush: T.hush, K: cam.K, I: Number(cam.I & 0xffffffffn), wave: w ? [t - w.t, w.k0, T.floorDelay, t - w.until] : [-9, 0, .1, 99] } : null });
  placeEchoes(); if (((t * 4) | 0) !== ((t - dt) * 4 | 0)) { desk(); if (cam.level < 1.2) $('street').hidden = true; }
  if (free && !busy && idle > 70 && !document.hidden) { idle = 0; if (!cardEl.hidden) card(null); bellByOther(); }
}
function bellByOther() { A.ding(); ring(); }
function relight() { for (const s of view.list.values()) if (s.at !== undefined) V.rooms[s.r.set][s.lod].inst.data[s.at] = s.lamp; }
function sparks(lx, ls, hw) { // light getting out at the top, and dust getting up off the road
  const M = V.ext.mote; M.clear(); const put = (x, y, z, r, c, a, k) => { const i = M.push(), d = M.data; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = r; d[i + 4] = c[0] * k; d[i + 5] = c[1] * k; d[i + 6] = c[2] * k; d[i + 7] = a; };
  const v = cam.v, x0 = max(lx, cam.x - hw), x1 = min(lx + 4 * ls, cam.x + hw), span = x1 - x0, glow = .35 + .65 * (T.wakes.length ? smooth(0, 1.5, t - T.wakes.at(-1).t) * (1 - smooth(0, 6, t - T.wakes.at(-1).until)) : 0);
  if (span > 0 && cam.y + v / 2 > 6 - .01) for (const [a, b, c] of motes) { const p = (t * (.035 + .05 * b) + c) % 1, x = x0 + ((a + (still ? 0 : .02 * sin(t * .7 + b * 40)) + p * .03) % 1) * span, y = 6 + p * v * (.05 + .16 * c); put(x, y, 0, v * (.0011 + .0016 * b), [1, .62, .26], 0, 2.2 * glow * smooth(0, .12, p) * smooth(1, .3, p)); }
  if (cam.K < 2) { const [, ly, s] = cam.place(0, 0n); CHIMNEYS.forEach(([x, y], j) => { for (let i = 0; i < 7; i++) { const p = (t * .055 + i / 7 + j * .13) % 1; put(lx + (x + p * p * 1.5 + .12 * sin(p * 9 + j)) * s, ly + (y + p * 2.4) * s, -1.7 * s, (.10 + p * .55) * s, [.20, .13, .15], .16 * smooth(0, .1, p) * (1 - p), .16 * smooth(0, .1, p) * (1 - p)); } }); }
  if (T.puff && t - T.puff < 4) { const q = t - T.puff, [, ly, s] = cam.place(0, 0n); for (const [a, b, c] of motes) { const e = 1 - exp(-q * (1.2 + b)), side = a < .5 ? -1 : 1, front = c > .55; const x = front ? lx + (a * 6 - 1) * s : lx + (side < 0 ? -.2 - e * (1 + b * 1.6) : 4.2 + e * (1 + b * 1.6)) * s, z = (front ? 5.4 + e * 1.4 : .4 + b * 4.6) * s; put(x, ly + (.15 + e * (.3 + c * .8)) * s, z, (.35 + e * (.7 + b * .7)) * s, [.30, .22, .20], .5 * exp(-q * 1.1) * .34, exp(-q * 1.1) * .20); } }
}
function sorry(e) { console.error(e); body.classList.remove('loading'); $('title').querySelector('p').textContent = 'The hotel is shut. It needs WebGL 2, which this browser would not provide.'; $('bell').hidden = true; }
if (!gl || !hdr) sorry('no WebGL 2 with float targets');
else { cam.settle(); size(); Object.assign(cam, { K: 0, I: 0n }, (({ x, y, v }) => ({ x, y, v }))(wide())); T.caller = 'a:0'; canvas.addEventListener('webglcontextlost', () => { V.ready = false; body.classList.remove('rung'); $('title').querySelector('p').textContent = 'The lights have gone out. Reload to put them back on.'; });
  load().then(() => { size(); last = performance.now(); requestAnimationFrame(tick); setTimeout(() => { body.classList.remove('loading'); body.classList.add('ready'); $('bell').disabled = false; }, 250); }).catch(sorry); }
