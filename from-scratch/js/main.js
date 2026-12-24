import { Paper, STEPS_WIDE } from './paper.js';
import { load, PLANET } from './body.js';
import { box } from './build.js';
import { Creature, SINK } from './creature.js';
import { start, busy } from './school.js';
import { Stick } from './stick.js';
import { Stranger } from './stranger.js';
import * as sound from './sound.js';

const canvas = document.querySelector('canvas'), say = t => { const p = document.querySelector('#say'); p.textContent = t; p.hidden = !t; };
const BEAT = 1.6, RINGS = 24;   // strides a second, which is also the beat of the music; rings of footprints a second
const LINE = 8, lines = new Float32Array(60000 * LINE), fills = new Float32Array(1 << 17), crumbData = new Float32Array(700 * 8);
let paper, W = 0, H = 0, dpr = 1, wide = 1, count = 0, fillCount = 0, runs = [], tally = { of: null, n: 0, gone: 1 }, last = 0, spare = 0, time = 0, slow = 0, quality = 1;
let creatures = [], drawings = [], stars = [], crumbs = [], rings = 0, ring = new Uint8Array(STEPS_WIDE * 2), ringRow = 0, ticks = 0, firstStep;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cam = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, light = { x: 0, y: 0, lit: 1 }, pointer = { x: 0, y: 0, seen: -99, down: null, touch: false };
let focus = null, drawn = 0, golden = Math.random(), watching = 0;
const nextHue = () => (golden = (golden + .618034) % 1);

const see = (x, y) => [cam.x + (x - W / 2) / cam.z, cam.y - (y - H / 2) / cam.z];          // sheet to world
const px = x => W / 2 + (x - cam.x) * cam.z, py = y => H / 2 - (y - cam.y) * cam.z;        // world to sheet

function size() {
  const w = innerWidth, h = innerHeight, was = dpr; dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.3e6 / (w * h))) * quality; dpr = Math.max(.6, dpr); W = Math.round(w * dpr); H = Math.round(h * dpr); paper.resize(W, H);
  const old = wide; wide = Math.min(H * .292, W * .34) / PLANET; if (!cam.z) { cam.z = wide; light.x = W * .7; light.y = H * .25; } else { // what is being drawn keeps its place
    cam.z *= wide / old; const f = dpr / was; for (const o of [pointer, light, stranger, ...crumbs]) { o.x *= f; o.y *= f; } for (const d of drawings) for (const q of d.strokes) for (const p of q) { p[0] *= f; p[1] *= f; } stranger.scale(f); }
}

// ---- what is on the sheet ----
function line(ax, ay, bx, by, w, k, hue, u) { if (count >= 60000) return; const o = count++ * LINE; lines[o] = ax; lines[o + 1] = ay; lines[o + 2] = bx; lines[o + 3] = by; lines[o + 4] = w; lines[o + 5] = k; lines[o + 6] = hue; lines[o + 7] = u; }
// A creature's line. a is how far between the last two ticks we are.
function trace(c, was, now, a, w, k, hue, skip) {
  for (const p of c.plan.parts) { const end = p.to - 1; for (let i = p.from; i < end; i += skip) { const j = Math.min(end, i + skip), b = 1 - a, taper = Math.min(1, .55 + .09 * Math.min(i - p.from, end - i)); line(px(was[2 * i] * b + now[2 * i] * a), py(was[2 * i + 1] * b + now[2 * i + 1] * a), px(was[2 * j] * b + now[2 * j] * a), py(was[2 * j + 1] * b + now[2 * j + 1] * a), w * taper, k, hue, c.seed + i); } }
}
function hide(c, a) { // the outline as triangles, turned the same way round whatever way it was drawn
  const from = fillCount; for (const p of c.plan.parts) { if (!p.solid) continue; const X = i => px(c.was[2 * i] * (1 - a) + c.now[2 * i] * a), Y = i => py(c.was[2 * i + 1] * (1 - a) + c.now[2 * i + 1] * a), x0 = X(p.from), y0 = Y(p.from); let lx = X(p.from + 1), ly = Y(p.from + 1); for (let i = p.from + 3; i < p.to; i += 2) { const x = X(i), y = Y(i); if (fillCount > 65000) break; const o = fillCount * 2; fills[o] = x0; fills[o + 1] = y0; if (p.solid > 0) { fills[o + 2] = lx; fills[o + 3] = ly; fills[o + 4] = x; fills[o + 5] = y; } else { fills[o + 2] = x; fills[o + 3] = y; fills[o + 4] = lx; fills[o + 5] = ly; } fillCount += 3; lx = x; ly = y; } }
  if (fillCount > from) runs.push({ fill: from, count: fillCount - from });
}
const batch = f => { const from = count; f(); if (count > from) runs.push({ from, to: count }); };

function scratch(a) {
  count = fillCount = 0; runs = []; const near = Math.pow(cam.z / wide, .7), thin = dpr * 2.9 * near * Math.min(1, Math.max(.62, wide / dpr / 95));
  const back = c => c === focus || !focus ? 1 : 1 - .62 * watching; // while one is learning the others step back
  batch(() => {
    for (const s of stars) { const x = s.x * W, y = s.y * H, t = time - s.born, r = s.r * dpr * Math.min(1, t * 6) * (1 + .22 * Math.sin(time * s.f + s.p)), k = .55 + .4 * Math.sin(time * s.f + s.p); for (let i = 0; i < 4; i++) { const q = s.t + i * Math.PI / 4, l = r * [1.35, .42, 1, .42][i]; line(x - Math.sin(q) * l, y - Math.cos(q) * l, x + Math.sin(q) * l, y + Math.cos(q) * l, dpr * (i % 2 ? 1 : 1.35), k * (i % 2 ? .75 : 1), s.h, s.p * 50 + i * 9); } }
    for (const c of creatures) if (c.state === 'sinking') trace(c, c.was, c.now, a, thin * Math.max(.4, Math.min(1, c.deep * 1.15)), Math.min(1, .35 + .65 * c.deep), c.hue, 1);
    for (const c of creatures) { if (c.state !== 'sinking') c.echoes.forEach((e, n) => trace(c, e, e, 1, thin * .7, .5 * Math.pow(.64, n) * (n ? 1 : .8) * back(c), c.hue + .03 * (n + 1), 2)); for (const g of c.ghosts) { const k = c.ghostStrength(g); g.pts.forEach((p, l) => trace(c, p, p, 1, thin * .75, k * back(c) * [.8, .6, .5, .42][l], c.hue + .12 + l * .16, 2)); } }
  });
  for (const c of creatures) { if (c.state === 'sinking') continue; hide(c, a); const t = c.state === 'falling' ? Math.min(1, c.t / .9) : 1, w = dpr * 6.2 * Math.pow(thin / (dpr * 6.2), t); batch(() => trace(c, c.was, c.now, a, w * (c.mine ? 1.2 : 1), back(c), c.hue, 1)); }
  batch(count5);
  batch(() => { for (const d of drawings) { const left = d.due - time, tremble = d.open ? 0 : Math.max(0, 1 - left / .45) * 1.5 * dpr; let u = d.hue * 500; for (const s of d.strokes) { const j = i => tremble * Math.sin(i * 7.3 + time * 61); if (s.length === 1) line(s[0][0] - 1, s[0][1], s[0][0] + 1, s[0][1], dpr * 5, 1, d.hue, u); for (let i = 1; i < s.length; i++) { const p = s[i - 1], q = s[i]; line(p[0] + j(i - 1), p[1] + j(i + 40), q[0] + j(i), q[1] + j(i + 41), dpr * 6.2 * Math.min(1, .5 + .12 * Math.min(i, (s.open ? 9 : s.length - i))), 1, d.hue, u += .8); } } } });
}

// While we watch somebody learn, every round of tries is a mark on the sheet, in fives, like days on the wall of a cell.
function count5() {
  const f = focus, on = f && f.state === 'thinking' && !f.brain; if (on && tally.of !== f) { tally.of = f; tally.n = 0; tally.at = []; tally.gone = 0; } if (!tally.of) return; if (on) { const to = Math.min(200, tally.of.rounds); while (tally.n < to) { tally.at.push(time + Math.random() * .1); tally.n++; } } else tally.gone += 1 / 40; if (tally.gone >= 1) { tally.of = null; return; }
  const h = 17 * dpr * (W > H ? 1 : .8), gap = h * .36, group = gap * 6.6, row = Math.max(4, Math.min(10, Math.floor(W * .7 / group))), x0 = W / 2 - row * group / 2 + gap, y0 = H * (W > H ? .085 : .1), r = i => Math.sin(i * 12.9898) * 43758.5453 % 1;
  for (let i = 0; i < tally.n; i++) { const g = Math.floor(i / 5), k = i % 5, x = x0 + (g % row) * group, y = y0 + Math.floor(g / row) * h * 1.75, t = Math.min(1, Math.max(0, time - tally.at[i]) * 12); if (!t) continue; const a = k < 4 ? [x + k * gap + r(i) * 1.6 * dpr, y + r(i + 7) * 2 * dpr, x + k * gap + r(i + 3) * 2.4 * dpr, y + h + r(i + 5) * 2.4 * dpr] : [x - gap * .7, y + h * .82 + r(i) * 2 * dpr, x + gap * 3.7, y + h * .2 + r(i + 1) * 2 * dpr]; line(a[0], a[1], a[0] + (a[2] - a[0]) * t, a[1] + (a[3] - a[1]) * t, dpr * 2.3, (1 - tally.gone) * .8, .1 + g * .02, i * 31); }
}

// ---- crumbs ----
const spectrum = t => [.02, .36, .66].map(o => { const c = .5 + .5 * Math.cos(6.2832 * (t - o)); return Math.min(1, c * c * (3 - 2 * c) + .25); });
function crumb(x, y, vx, vy, s, bright, life) { if (crumbs.length > 690) crumbs.shift(); crumbs.push({ x, y, vx, vy, s, a: Math.random() * 6, va: (Math.random() - .5) * 14, c: bright, life, r: Math.random() }); }
function flake(x, y, n, force = 1) { for (let i = 0; i < n; i++) crumb(x, y, (Math.random() - .5) * 130 * dpr * force, (-Math.random() * 110 * force - 10) * dpr, dpr * (1 + Math.random() * 1.9), null, 3); }
function sparks(x, y, hue) { const q = Math.random() * 6.3, v = (30 + Math.random() * 120) * dpr; crumb(px(x), py(y), Math.cos(q) * v, Math.sin(q) * v - 40 * dpr, dpr * (.6 + Math.random() * .9), spectrum(hue + Math.random() * .4), .3 + Math.random() * .6); }
function dust(angle, r, n, force, hue) { const x = px(Math.cos(angle) * r), y = py(Math.sin(angle) * r), k = cam.z / wide; if (x < -50 || x > W + 50 || y < -50 || y > H + 50) return; for (let i = 0; i < n; i++) { const q = -angle + (Math.random() - .5) * 2.4, v = (40 + Math.random() * 90) * dpr * force * Math.sqrt(k); crumb(x, y, Math.cos(q) * v, Math.sin(q) * v, dpr * (.5 + Math.random() * .6) * Math.sqrt(k), spectrum(hue + Math.random() * .3), .25 + Math.random() * .35); } }
function moveCrumbs(dt) {
  let n = 0; crumbs = crumbs.filter(c => (c.life -= dt) > 0 && c.y < H + 20); for (const c of crumbs) { c.vy += (c.c ? 260 : 900) * dpr * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.va * dt; const o = n++ * 8; crumbData[o] = c.x; crumbData[o + 1] = c.y; crumbData[o + 2] = c.s; crumbData[o + 3] = c.a; const [r, g, b] = c.c ?? [0, 0, 0]; crumbData[o + 4] = r; crumbData[o + 5] = g; crumbData[o + 6] = b; crumbData[o + 7] = c.r; }
  return n;
}

// ---- drawing ----
// A drawing collects strokes. When the hand has been away from it for a moment it is finished, and comes off the sheet.
function begin(x, y, who) {
  let d = drawings.find(d => d.who === who); if (d) { const b = box(d.strokes), m = Math.max(90 * dpr, b.size * .7); if (x < b.x - m || x > b.x + b.w + m || y < b.y - m || y > b.y + b.h + m) { finish(d); d = null; } }
  if (!d) { d = { who, strokes: [], hue: nextHue(), due: 1e9, open: true }; drawings.push(d); } d.open = true; d.due = 1e9; const s = [[x, y]]; s.open = true; d.strokes.push(s); return d;
}
function draw(d, x, y) {
  const s = d.strokes.at(-1), p = s.at(-1), l = Math.hypot(x - p[0], y - p[1]); if (l < 2.2 * dpr) return; if (d.strokes.reduce((n, q) => n + q.length, 0) > 2600) return; s.push([x, y]); d.shed = (d.shed ?? 0) + l; if (d.shed > 9 * dpr) { flake(x, y, Math.min(4, d.shed / (9 * dpr))); d.shed = 0; } sound.scrape(l / dpr, x / W);
}
function lift(d, wait = 1.25) { d.open = false; d.strokes.at(-1).open = false; d.due = time + wait; }
const smooth = s => { for (let k = 0; k < 2; k++) s = s.map((p, i) => i && i < s.length - 1 ? [(s[i - 1][0] + 2 * p[0] + s[i + 1][0]) / 4, (s[i - 1][1] + 2 * p[1] + s[i + 1][1]) / 4] : p); return s; };
function finish(d) {
  drawings.splice(drawings.indexOf(d), 1); const b = box(d.strokes), mine = d.who === 'you';
  if (b.size < 14 * dpr) { star(b.x + b.w / 2, b.y + b.h / 2, d.hue); return; }
  const strokes = d.strokes.map(s => s.length > 1 ? smooth(s) : [s[0], [s[0][0] + 1.5 * dpr, s[0][1] + dpr]]), side = Math.max(-1, Math.min(1, (b.x + b.w / 2 - W / 2) / (W * .4)));
  const big = Math.min(1.5, Math.max(.78, .5 + 1.65 * b.size / Math.min(W, H))), dice = Math.random(), beat = big > 1.08 ? (dice < .62 ? BEAT / 2 : BEAT) : big < .95 && dice < .3 ? BEAT * 2 : BEAT; // large ones take slower steps, and some small ones very quick ones
  const c = new Creature(strokes, big, see, Math.PI / 2 - side * .5, d.hue, mine, beat); for (const p of c.plan.parts) p.solid = solid(c, p); creatures.push(c);
  for (const s of strokes) for (let i = 0; i < s.length; i += 7) flake(...s[i], 1, .7); sound.lift(); if (mine || d.watch) focus = c; crowd();
}
function solid(c, p) { if (p.size < .12 * c.plan.size || p.to - p.from < 8) return 0; const f = c.flat, a = p.from, z = p.to - 1; let l = 0, area = 0; for (let i = a; i < z; i++) { l += Math.hypot(f.x[i + 1] - f.x[i], f.y[i + 1] - f.y[i]); area += f.x[i] * f.y[i + 1] - f.x[i + 1] * f.y[i]; } return Math.hypot(f.x[a] - f.x[z], f.y[a] - f.y[z]) < .3 * l ? Math.sign(area) : 0; }
function star(x, y, h) { stars.push({ x: x / W, y: y / H, r: 4.5 + Math.random() * 5, p: Math.random() * 6, t: (Math.random() - .5) * .5, f: .7 + Math.random() * 1.6, h, born: time }); if (stars.length > 70) stars.shift(); flake(x, y, 5); sound.star(x / W); }
function crowd() { const room = W > H ? 9 : 7, up = creatures.filter(c => c.state !== 'sinking' && !c.dead); if (up.length <= room) return; const old = up.filter(c => c.state === 'walking' || c.state === 'resting').sort((a, b) => a.mine - b.mine || b.age - a.age)[0]; old?.retire(); }

// ---- the visitor ----
const at = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
const stick = new Stick(document.querySelector('#stick'), canvas), other = new Stick(document.querySelector('#other'), canvas);
canvas.addEventListener('pointerdown', e => { if (e.button || pointer.down || !paper?.ready) return; e.preventDefault(); try { canvas.setPointerCapture(e.pointerId); } catch {} [pointer.x, pointer.y] = at(e); pointer.seen = time; pointer.touch = e.pointerType === 'touch'; pointer.id = e.pointerId; pointer.down = begin(pointer.x, pointer.y, 'you'); stranger.away(time, 15); sound.wake(); });
canvas.addEventListener('pointermove', e => {
  if (pointer.down && e.pointerId !== pointer.id) return; const list = pointer.down && e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]; for (const q of list) { [pointer.x, pointer.y] = at(q); if (pointer.down) draw(pointer.down, pointer.x, pointer.y); }
  pointer.seen = time; pointer.touch = e.pointerType === 'touch'; const d = drawings.find(d => d.who === 'you' && !d.open); if (d) d.due = Math.min(Math.max(d.due, time + .9), d.due + .5, (d.limit ??= time + 3)); });
const up = e => { if (!pointer.down || e.pointerId !== pointer.id) return; sound.wake(); // a finger may only start sound when it leaves
  lift(pointer.down); pointer.down.limit = undefined; pointer.down = null; pointer.seen = time; stranger.away(time, 15); };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { if (!pointer.down) pointer.seen = -99; });
addEventListener('keydown', e => { if (e.key === 'm' && !e.ctrlKey && !e.metaKey && !e.altKey) sound.toggle(); if (e.key === ' ' && e.target === document.body) { sound.wake(); stranger.hurry(); } }); document.querySelector('#sound').addEventListener('click', () => sound.toggle());
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---- time ----
const stranger = new Stranger({ begin, draw, lift, star, shed: (x, y, l) => { flake(x, y, 1 + Math.floor(l / (22 * dpr))); sound.scrape(l / dpr, x / W); }, room: () => ({ W, H, dpr, wide }), ready: () => !focus && busy() < 5 && !drawings.length && cam.z < wide * 1.35, count: () => creatures.filter(c => c.state !== 'sinking').length });
function tick() {
  const tell = c => (angle, strength, what) => {
    if (what === 'step') { firstStep ??= rings / RINGS; dust(angle, PLANET, 2 + Math.round(strength * 2), 1, c.hue); sound.step(angle, strength, c); }
    else if (what === 'land') { dust(angle, PLANET, 26, 1.8, c.hue); sound.land(angle); }
    else { for (let i = 0; i < c.flat.n; i += 5) sparks(c.now[2 * i], c.now[2 * i + 1], c.hue); sound.go(c); } };
  const mark = (i, k, h) => { const o = ((i % STEPS_WIDE) + STEPS_WIDE) % STEPS_WIDE * 2; if (k > ring[o]) { ring[o] = k; ring[o + 1] = k * h; } };
  // a foot leaves a broad print, and every part of a body a thin thread, from where it was over the ground to where it is
  const print = (angle, strength, hue) => { const u = angle / 6.283185 * STEPS_WIDE, h = ((hue % 1) + 1) % 1, half = 6; for (let i = Math.floor(u - half); i <= u + half; i++) { const k = strength * Math.min(1, (half - Math.abs(i - u)) * .4) * 255; if (k > 0) mark(i, k, h); } };
  const thread = (a, b, strength, hue) => { if (Math.abs(a - b) > 1) return; const h = ((hue % 1) + 1) % 1, u = Math.min(a, b) / 6.283185 * STEPS_WIDE, v = Math.max(a, b) / 6.283185 * STEPS_WIDE, k = strength * 255 / Math.max(1, (v - u) * .6); for (let i = Math.floor(u); i <= v; i++) mark(i, k, h); };
  const beat = Math.floor(++ticks / 60 * BEAT) !== Math.floor((ticks - 1) / 60 * BEAT); for (const c of creatures) c.tick(beat, tell(c), print, thread); for (const c of creatures) if (c.dead) { if (c.body) c.body.drop(); if (focus === c) focus = null; } creatures = creatures.filter(c => !c.dead);
  rings += RINGS / 60; const row = Math.floor(rings), full = row !== ringRow; paper.footprints(ringRow, ring, full); if (full) { ring.fill(0); ringRow = row; }
}
function look(dt) {
  if (focus && (focus.state === 'sinking' || focus.dead || (focus.state === 'walking' && focus.t > 2.6))) focus = null;
  watching += ((focus && focus.state !== 'walking' ? 1 : 0) - watching) * (1 - Math.exp(-dt * 3)); const hold = pointer.down || drawings.some(d => d.who === 'you'); let x = 0, y = 0, z = wide; if (focus && !hold && !(focus.state === 'falling' && focus.t < .25)) { const f = focus.angle, r = PLANET + .5; x = Math.cos(f) * r; y = Math.sin(f) * r; z = wide * (calm ? 1.3 : W > H ? 2.35 : 2); }
  if (hold) { x = cam.x; y = cam.y; z = cam.z; cam.vx = cam.vy = cam.vz = 0; return; }
  const k = focus ? 2.6 : 1.7, pull = (p, v, to, s = 1) => { const a = k * k * (to - p) - 2 * k * v; v += a * dt; return [p + v * dt, v]; }; [cam.x, cam.vx] = pull(cam.x, cam.vx, x); [cam.y, cam.vy] = pull(cam.y, cam.vy, y); let l; [l, cam.vz] = pull(Math.log(cam.z), cam.vz, Math.log(z)); cam.z = Math.exp(l);
}
function frame(now) {
  requestAnimationFrame(frame); if (paper.g.isContextLost()) return; if (!paper.compiled()) return; now /= 1000; if (!last) { last = now; size(); drawn = 0; say(''); canvas.style.cursor = 'none'; }
  const real = now - last, dt = Math.min(.05, Math.max(.001, real)); last = now; time += dt; pace(real);
  if (W !== paper.w || H !== paper.h) size(); spare = Math.min(spare + dt, .05); while (spare >= 1 / 60) { spare -= 1 / 60; tick(); }
  look(dt); drawn = stranger.move(time, dt, drawn); for (const d of [...drawings]) if (!d.open && time >= d.due) finish(d);
  const away = time - pointer.seen > 6, lx = stranger.busy ? stranger.x : W * (.5 + .36 * Math.cos(time * .13 + 1)), ly = stranger.busy ? stranger.y : H * (.4 + .3 * Math.sin(time * .17)), tx = away ? lx : pointer.x, ty = away ? ly : pointer.y, e = 1 - Math.exp(-dt * (away ? 1.6 : 7)); light.x += (tx - light.x) * e; light.y += (ty - light.y) * e;
  const old = rings / RINGS - (firstStep ?? 1e9) - SINK * 2.6, core = old > 0 ? .02 + .05 * (1 - Math.exp(-old / 200)) : 0, n = moveCrumbs(dt); scratch(spare * 60); paper.scratches(lines, count, runs, fills, fillCount);
  paper.show({ light: [light.x, light.y], globe: [px(0), py(0), PLANET * cam.z, core], layers: [SINK, rings, RINGS], time, dpr, drawn, lit: 1 }, crumbData, n);
  stick.put(pointer.x / dpr, pointer.y / dpr, !!pointer.down, time - pointer.seen < 40 && (!pointer.touch || !!pointer.down), dt); other.put(stranger.x / dpr, stranger.y / dpr, stranger.down, stranger.busy, dt); sound.tend(dt, (ticks + spare * 60) / 60 * BEAT, creatures.filter(c => c.state === 'walking').length);
}
// Fewer pixels when frames are slow, for as long as that helps. When it does not, the screen is just like that.
const speed = { sum: 0, n: 0, before: 0, done: false };
function pace(real) {
  if (speed.done || real > .25 || time < 1) return; speed.sum += real; if (++speed.n < 80) return; const mean = speed.sum / speed.n; speed.sum = speed.n = 0;
  if (speed.before && mean > speed.before * .86) { quality = Math.min(1, quality / .8); speed.done = true; size(); return; }
  if (mean > .0225 && quality > .45) { speed.before = mean; quality *= .8; size(); } else speed.before = 0;
}

canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); say('The graphics card let go of this page. Reload it to go on.'); });
addEventListener('resize', () => { if (paper?.ready && last) size(); });
try { paper = new Paper(canvas); start(); await Promise.all([load(new URL('./body.wasm', import.meta.url)), stranger.load(new URL('../doodles.json', import.meta.url))]); requestAnimationFrame(frame); }
catch (e) { console.error(e); say(paper ? 'This did not load. Try once more.' : 'This piece needs WebGL2.'); }
