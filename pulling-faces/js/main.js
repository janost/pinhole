// One head, or a wall of them. It always looks at the pointer, and since everybody here was painted looking one way only, it has to be somebody else all the time.
import { build, complete, POINTS, SIDE, DOWN, S } from './mesh.js';
import { start, FIELDS, MAX, SLOTS } from './draw.js';
import { Skin } from './rubber.js';
import { Choir, vowel } from './choir.js';
import { TURNS } from './turns.js';

const $ = s => document.querySelector(s), canvas = $('canvas'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), step = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1)), D = Math.PI / 180, some = (a, b) => a + Math.random() * (b - a);
const CELL = [31.6, 39.6], SMALL = 160, KEEP = Math.min(innerWidth, innerHeight) < 600 ? 14 : 34; // cm from one head to the next, side of a small picture, big pictures kept

// ---- who there is ----------------------------------------------------------------------------------------------
const sorry = text => { $('#sorry').textContent = text; $('#sorry').hidden = false; };
const get = async (u, as) => { const r = await fetch('faces/' + u); if (!r.ok) throw new Error(u); return r[as](); };
const [standard, people, raw, score] = await Promise.all([get('standard.json', 'json'), get('heads.json', 'json'), get('heads.bin', 'arrayBuffer').then(b => new Int16Array(b)), get('score.json', 'json')]).catch(e => { sorry('The paintings did not arrive. Reload to send for them again.'); throw e; });
const mesh = build(standard), view = start(canvas, mesh), COUNT = people.length, choir = new Choir(score);
if (!view) { sorry('This needs a browser with WebGL 2.'); throw new Error('no WebGL 2'); }
const W = POINTS + 2, table = new Float32Array(W * 4 * 2 * COUNT);
people.forEach((p, n) => {
  const at = W * 4 * 2 * n, R = p.turn; p.n = n; p.P = table.subarray(at, at + POINTS * 4); p.blink = table.subarray(at + W * 4, at + W * 4 + POINTS * 4); complete(mesh, raw.subarray(n * 478 * 3, (n + 1) * 478 * 3), p.P, p.blink);
  p.skin.forEach((c, k) => table[at + (POINTS + 1) * 4 + k] = c / 255);
  p.yaw = Math.atan2(R[2], R[8]); p.pitch = Math.asin(R[5]); const Q = matrix(p.yaw, p.pitch, 0); let a = 0, b = 0; for (let r = 0; r < 3; r++) { a += Q[r * 3] * R[r * 3]; b += Q[r * 3 + 1] * R[r * 3]; } p.roll = Math.atan2(b, a); table.set(quaternion(p.yaw, p.pitch, p.roll), at + POINTS * 4);
  p.used = -1e9; p.zeal = some(.7, 1.2); p.part = { f: n % 5 < 3 ? 0 : 1, m: n % 2 ? 2 : 3, c: n % 3 ? 0 : 1 }[p.voice]; p.note = { f: 385, m: 172, c: 560 }[p.voice] * 2 ** (some(-3, 3) / 12); p.size = { f: 1.15, m: .98, c: 1.32 }[p.voice] * some(.96, 1.04);
});
{ const s = people.map(p => p.pitch).sort((a, b) => a - b); people.level = s[s.length >> 1]; for (const p of people) p.tilt = p.pitch - people.level; }
view.heads(table, COUNT);
function matrix(yaw, pitch, roll) { // row by row; the nose points to +x for yaw, up for pitch
  const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(-pitch), d = Math.sin(-pitch), e = Math.cos(roll), f = Math.sin(roll);
  const m = [a, b * d, b * c, 0, c, -d, -b, a * d, a * c]; return [m[0] * e + m[1] * f, -m[0] * f + m[1] * e, m[2], m[3] * e + m[4] * f, -m[3] * f + m[4] * e, m[5], m[6] * e + m[7] * f, -m[6] * f + m[7] * e, m[8]];
}
function quaternion(yaw, pitch, roll) {
  const m = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  return m(m([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], [Math.sin(-pitch / 2), 0, 0, Math.cos(-pitch / 2)]), [0, 0, Math.sin(roll / 2), Math.cos(roll / 2)]);
}

// ---- pictures --------------------------------------------------------------------------------------------------
const big = new Map(), arrived = [], hung = new Set(); let loading = 0; // person -> { texture, have }
{ view.room(SMALL, COUNT); const sheets = Math.ceil(COUNT / 256); for (let k = 0; k < sheets; k++) get(`small-${k}.avif`, 'blob').then(createImageBitmap).then(im => arrived.push(...view.sheet(im, k * 256, Math.min(256, COUNT - k * 256), SMALL), () => { im.close(); hung.add(k); })).catch(() => sorry('The paintings did not arrive. Reload to send for them again.')); }
function want(p) {
  let b = big.get(p.n); if (b) { b.last = now; return b; } if (loading > 3) return null;
  b = { texture: null, have: 0, last: now }; big.set(p.n, b); loading++;
  get(p.id + '.avif', 'blob').then(createImageBitmap).then(im => arrived.push(() => {
    let old = null; if ([...big.values()].filter(x => x.texture).length >= KEEP) { let k = null; for (const [n, x] of big) if (x.texture && x.last < now - .5 && (k === null || x.last < big.get(k).last)) k = n; if (k !== null) { old = big.get(k).texture; big.delete(k); } }
    b.texture = view.picture(im, old); im.close(); loading--;
  })).catch(() => { loading--; b.failed = true; setTimeout(() => big.delete(p.n), 8000); });
  return b;
}

// ---- the heads -------------------------------------------------------------------------------------------------
let now = 0, width = 0, height = 0, ratio = 1, swaps = 0;
const heads = new Map(), camera = { x: 0, y: 0, s: 20, S: 20 }, pointer = { x: 0, y: 0, last: -99, seen: false, here: false, down: new Map() }, showing = new Set();
const single = () => Math.min(height * .0249, width * .052), wall = () => Math.max(Math.sqrt(width * height / (400 * CELL[0] * CELL[1])), 1.7 * ratio), close = () => step(.72, .97, camera.s / single());
function head(i, j) {
  const key = i + ',' + j; let h = heads.get(key); if (h) return h;
  h = { key, i, j, x: i * CELL[0], y: -j * CELL[1], A: null, B: null, t: 0, long: .8, yaw: 0, pitch: 0, roll: 0, w: new Float32Array(12), to: new Float32Array(12), blink: some(0, 4), shut: 0, gaze: [0, 0, 0, 0], skin: null, slot: -1, since: 0, sway: some(0, 100), tired: some(5, 11), turn: null, began: 0, bored: some(1, 9), shy: 0, howl: -1, ouch: 0 };
  heads.set(key, h); return h;
}
const first = people.find(p => p.id === 'wdQ12418'); let focus = head(0, 0), opened = false; want(first); // everybody knows her

// The person who was painted looking most like this, if possible somebody who has not been on for a while.
function cast(yaw, pitch, h) {
  let best = null, cost = 1e9; for (const p of people) {
    if (showing.has(p.n) || !hung.has(p.n >> 8)) continue; const a = (p.yaw - yaw) / D, b = (p.tilt - pitch) / D * 1.25, have = h.near && big.get(p.n);
    const c = Math.hypot(a, b) + 14 * Math.exp((p.used - now) / 45) + Math.random() * 5 + (h.near && !(have && have.texture) ? 3 : 0) + (h.A && p.voice === h.A.voice ? 2 : 0); if (c < cost) { cost = c; best = p; }
  } return best || people[Math.random() * Math.min(256, COUNT) | 0];
}
function become(h, p, long) { if (h.B) showing.delete(h.B.n); h.B = p; h.t = 0; h.long = long; h.since = now; h.tired = some(7, 14); showing.add(p.n); p.used = now; }
// How far a painted head can be turned: not far towards us when it was painted from the side, because there is only paint on this side of it.
const reach = (base, want) => { const inward = Math.abs(want) < Math.abs(base) && want * base > -.02, far = inward ? mix(14, 6, step(8, 30, Math.abs(base) / D)) : 12; return clamp(want, base - far * D, base + far * D); };

function live(h, dt, px, py) { // px, py: the pointer in cm from this head
  const held = h.skin && h.skin.grabs.size > 0, w = h.w, to = h.to, me = h.B || h.A;
  // Where to look. The eyes go there at once, the head follows, and if this person was not painted looking that way somebody else takes over.
  if (h.turn) { const t = now - h.began; if (t > h.turn.long || held) h.turn = null; else if (h.turn.look) { const g = h.turn.look(t); px = g[0]; py = g[1]; } }
  if (h.shy > now) { px = h.away * 40; py = 14; } // looking innocent
  const yaw = Math.atan(px / 25 * (1 - .25 * Math.min(1, Math.abs(px) / 60))) * .95, pitch = Math.atan((py - 1) / 34) * .72;
  if (!h.A) { h.A = !opened && first || cast(yaw, pitch, h); opened = true; showing.add(h.A.n); h.A.used = now; h.yaw = h.A.yaw; h.pitch = h.A.tilt; h.roll = h.A.roll; h.since = now < .1 ? 2.5 : now; if (now < .1) h.bored = 14; }
  if (h.B) { h.t += dt / h.long; if (h.t >= 1) { showing.delete(h.A.n); h.A = h.B; h.B = null; h.t = 0; } }
  const p = h.B || h.A, k = h.B ? ease(h.t) : 0, by = mix(h.A.yaw, p.yaw, k), bt = mix(h.A.tilt, p.tilt, k), br = mix(h.A.roll, p.roll, k);
  const off = Math.hypot((yaw - reach(p.yaw, yaw)) / D, (pitch - clamp(pitch, p.tilt - 10 * D, p.tilt + 10 * D)) / D), age = now - h.since;
  if (!h.B && swaps >= 1 && age > (h.near ? .4 : .9) && (off > 3 || age > h.tired * (h.near ? 1 : 2.5) * (calm ? 4 : 1))) { const q = cast(yaw, pitch, h), better = Math.hypot((q.yaw - yaw), (q.tilt - pitch)) < Math.hypot((p.yaw - yaw), (p.tilt - pitch)) - 2 * D; if (off > 3 ? better : true) { become(h, q, h.near ? (off > 3 ? .8 : 1.6) : 1); swaps--; } else h.since = now - .2; }
  const beat = choir.playing ? Math.sin(choir.time() * 94 / 60 * Math.PI) * 1.6 * D * p.zeal : 0, sway = .8 * D, lag = 1 - Math.exp(-dt * 7);
  h.yaw = mix(h.yaw, reach(by, yaw) + sway * Math.sin(now * .53 + h.sway), lag); h.pitch = mix(h.pitch, clamp(pitch, bt - 10 * D, bt + 10 * D) + sway * Math.sin(now * .71 + h.sway * 2) + beat, lag); h.roll = mix(h.roll, br * .8 + sway * Math.sin(now * .37 + h.sway * 3), lag);
  // Each eye looks at the point by itself, so near the nose they cross.
  const quick = 1 - Math.exp(-dt * 26); [-3.1, 3.1].forEach((ex, e) => { const a = Math.atan((px - ex) / 13) * .8 - h.yaw * .8, b = Math.atan((py - 3.6) / 26) - h.pitch * .7; h.gaze[e * 2] = mix(h.gaze[e * 2], clamp(a / (55 * D), -.62, .62), quick); h.gaze[e * 2 + 1] = mix(h.gaze[e * 2 + 1], clamp(b / (75 * D), -.3, .3), quick); });

  // The face. Singing, or pulling one, or being pulled.
  to.fill(0); let fast = 9; const line = choir.playing && wide() ? choir.mouth(p.part) : null;
  if (line && !held) { fast = 24; to[S.jaw] = line.jaw * p.zeal * (.55 + .45 * line.k); to[S.pucker] = line.pucker; to[S.smile] = line.smile * .8; to[S.browL] = to[S.browR] = .55 * line.k * line.jaw * p.zeal; }
  else if (h.turn) { fast = 13; h.turn.face(now - h.began, to, h.sway); }
  if (h.ouch > now) { const o = Math.min(1, (h.ouch - now) * 3); to[S.browL] += o; to[S.browR] += o; to[S.jaw] += .35 * o; to[0] -= .3 * o; to[1] -= .3 * o; }
  if (held) { let l = 0, ax = 0; for (const g of h.skin.grabs.values()) { l = Math.max(l, Math.hypot(g.dx, g.dy)); ax += g.dx; } const o = Math.min(1, l / 6); fast = 14; to[S.jaw] = .12 + .5 * o; to[S.browL] = .9 * o; to[S.browR] = .9 * o; to[S.frown] = .5 * o; to[ax > 0 ? 1 : 0] = o > .85 ? .75 : 0; }
  h.blink -= dt; if (h.blink < 0) { h.blink = some(2, 7); h.shut = 1; } h.shut = Math.max(0, h.shut - dt / .17); const lid = Math.sin(Math.min(1, h.shut) * Math.PI) * 1.05 + Math.max(0, -h.gaze[1]) * .8 - Math.max(0, h.gaze[1]) * .3, f = 1 - Math.exp(-dt * fast);
  h.lids ||= [1, 1]; for (let n = 2; n < 12; n++) w[n] += (to[n] - w[n]) * f; for (const n of [0, 1]) { if (now > 1.5) h.lids[n] += (to[n] - h.lids[n]) * f; w[n] = clamp(lid + h.lids[n], -.55, 1.05); }
}
const wide = () => camera.s < single() * .55; // a wall, not a head

function fingersOnly() { return matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) < 4; } // half the singers on small machines

// ---- behaviour -------------------------------------------------------------------------------------------------
// They behave while you look. Away from the pointer they pull faces, and when it comes back they were not doing anything.
function mischief(h, px, py, dt) {
  const d = Math.hypot(px, py), away = !pointer.here || now - pointer.last > 7, watched = !away && d < (wide() ? 62 : 1e9);
  if (h.turn && watched) { if (!h.skin) { h.shy = now + some(.5, 1.3); h.away = Math.random() < .5 ? -1 : 1; } h.turn = null; h.bored = some(3, 14); }
  if (!h.turn && !watched && !choir.playing && !(h.skin && h.skin.grabs.size) && !(calm && !wide())) { h.bored -= dt * (h === focus && !wide() ? 2.2 : 1); if (h.bored < 0) { h.turn = TURNS[Math.random() * TURNS.length | 0]; h.began = now; h.bored = some(2.5, 9); } }
}
// The choir. It starts when you stand back far enough to see it, stops when you lay hands on somebody, and picks the phrase up again when you have finished.
const few = fingersOnly(), music = { rest: 1.3, first: true };
function conduct(dt) {
  const busy = pointer.down.size > 0 || [...heads.values()].some(h => h.skin && h.skin.energy > 6);
  if (busy || !wide()) { if (choir.playing) { choir.stop(); choir.from = choir.phrase(choir.from); } music.rest = busy ? 2.6 : 1.3; return; }
  if (choir.playing) { if (choir.time() > choir.end + 4) { choir.stop(); choir.from = 0; music.rest = 16; } }
  else if ((music.rest -= dt) < 0) choir.play(choir.from);
  if (!choir.ready || !choir.playing || (music.mix = (music.mix || 0) - dt) > 0) return; music.mix = .09;
  // Every voice belongs to a head on the screen. The nearer the pointer is to it, the louder.
  const seats = [[], [], [], []], [px, py] = world(pointer.x, pointer.y); for (const h of order) if (h.A) seats[(h.B || h.A).part].push(h);
  const list = []; seats.forEach(s => { s.sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py)); for (let i = 0; i < 4; i++) { const h = s[i < 2 ? i : Math.floor(s.length * (i - 1) / 3)]; if (!h || few && i > 1) { list.push([0, 0]); continue; } const d = Math.hypot(h.x - px, h.y - py), here = pointer.here ? .5 + 1.1 * Math.exp(-((d / 60) ** 2)) : .8; list.push([here * (few ? 1.4 : 1), clamp((h.x - camera.x) * camera.s / width * 1.7, -1, 1)]); } }); choir.mix(list);
}
// What a head sounds like while it is pulled: the mouth decides the vowel, up is up, and it goes on wobbling as long as the skin does.
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12].map(n => n), lines = [null, null, null];
function howl(h, dt) {
  const held = h.skin && h.skin.grabs.size > 0, e = h.skin ? h.skin.energy : 0; if (h.howl < 0) { if (!held || !choir.ready) return; h.howl = lines.findIndex(x => !x); if (h.howl < 0) return; lines[h.howl] = h; h.fresh = true; h.loud = 0; }
  let up = 0, far = 0; if (held) for (const g of h.skin.grabs.values()) { up += g.dy; far = Math.max(far, Math.hypot(g.dx, g.dy)); }
  const P = placed(h), Y = i => P[i * 4 + 1], X = i => P[i * 4], p = h.B || h.A, rest = Math.hypot(p.P[13 * 4] - p.P[14 * 4], p.P[13 * 4 + 1] - p.P[14 * 4 + 1]), gap = Math.hypot(X(13) - X(14), Y(13) - Y(14)) - rest, across = Math.hypot(X(61) - X(291), Y(61) - Y(291)) / Math.max(2.5, Math.hypot(p.P[61 * 4] - p.P[291 * 4], p.P[61 * 4 + 1] - p.P[291 * 4 + 1]));
  h.up = mix(h.up || 0, held ? up : 0, 1 - Math.exp(-dt * 12)); const chin = h.skin ? h.skin.u[152 * 3 + 1] + h.skin.u[1 * 3 + 1] : 0;
  const tone = h.up * 1.35 + (held ? 0 : chin * 2.2), oct = Math.floor(tone / 12), into = tone - oct * 12, near = SCALE.reduce((a, b) => Math.abs(b - into) < Math.abs(a - into) ? b : a), f0 = p.note * 2 ** ((oct * 12 + mix(into, near, held ? .7 : 0)) / 12);
  h.loud = mix(h.loud, held ? step(.4, 3.5, far) * (.45 + .55 * Math.min(1, far / 8)) : Math.min(.7, Math.sqrt(e) / 14), 1 - Math.exp(-dt * (held ? 14 : 9))); const v = vowel(gap / 2.3, (across - 1) * 2.4 - .1);
  choir.solo(h.howl, { ...v, f0: clamp(f0, 70, 1500), voice: h.loud, breath: h.loud * .06, hiss: 0, ring: .5, still: !held }, p.size, clamp((h.x - camera.x) * camera.s / width * 1.6, -1, 1), h.fresh); h.fresh = false;
  if (!held && (!h.skin || h.loud < .02)) { choir.solo(h.howl, { voice: 0, breath: 0, hiss: 0 }, p.size); lines[h.howl] = null; h.howl = -1; }
}

// ---- hands -----------------------------------------------------------------------------------------------------
const world = (x, y) => [(x * ratio - width / 2) / camera.s + camera.x, (height / 2 - y * ratio) / camera.s + camera.y];
const under = (x, y) => { const [a, b] = world(x, y); return close() > .5 ? focus : head(Math.round(a / CELL[0]), Math.round(-(b + DOWN) / CELL[1])); };
function placed(h) { // all points of a head where they are now, in cm from its pivot
  const out = placed.out ||= new Float32Array(POINTS * 4), t = h.B ? ease(h.t) : 0, R = matrix(h.yaw, h.pitch + people.level, h.roll), delta = p => { const m = p.turn, d = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) d.push(R[r * 3] * m[c * 3] + R[r * 3 + 1] * m[c * 3 + 1] + R[r * 3 + 2] * m[c * 3 + 2]); return d; };
  const parts = h.B ? [[h.A, 1 - t], [h.B, t]] : [[h.A, 1]]; out.fill(0);
  for (const [p, k] of parts) { const d = delta(p), P = p.P; for (let i = 0; i < POINTS; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2], w = mesh.turn[i]; for (let r = 0; r < 3; r++) { const q = d[r * 3] * x + d[r * 3 + 1] * y + d[r * 3 + 2] * z, v = P[i * 4 + r]; out[i * 4 + r] += k * (v + (q - v) * w); } } }
  for (let i = 0; i < 478 + 72; i++) { let x = 0, y = 0, z = 0; for (let n = 2; n < 12; n++) if (h.w[n]) { const o = (n * POINTS + i) * 4; x += mesh.moves[o] * h.w[n]; y += mesh.moves[o + 1] * h.w[n]; z += mesh.moves[o + 2] * h.w[n]; } for (let r = 0; r < 3; r++) out[i * 4 + r] += R[r * 3] * x + R[r * 3 + 1] * y + R[r * 3 + 2] * z; }
  if (h.skin) for (let i = 0; i < POINTS; i++) for (let r = 0; r < 3; r++) out[i * 4 + r] += h.skin.u[i * 3 + r];
  return out;
}
const pinch = { on: false, d: 0 };
// How the light falls on pulled skin, compared with how it fell before.
const fold = new Float32Array(POINTS), normals = [new Float32Array(POINTS * 3), new Float32Array(POINTS * 3)], LIGHT = [-.45, .6, .66];
function relief(h) {
  const P = placed(h), u = h.skin.u, T = mesh.index, p = mesh.point; for (const n of normals) n.fill(0);
  for (let t = 0; t < T.length; t += 3) { const a = p[T[t]], b = p[T[t + 1]], c = p[T[t + 2]]; if (a >= 550 || b >= 550 || c >= 550) continue; for (let k = 0; k < 2; k++) {
    const g = (i, x) => P[i * 4 + x] - (k ? 0 : u[i * 3 + x]), ax = g(b, 0) - g(a, 0), ay = g(b, 1) - g(a, 1), az = g(b, 2) - g(a, 2), bx = g(c, 0) - g(a, 0), by = g(c, 1) - g(a, 1), bz = g(c, 2) - g(a, 2), n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], N = normals[k]; for (const i of [a, b, c]) for (let x = 0; x < 3; x++) N[i * 3 + x] += n[x];
  } }
  for (let i = 0; i < 550; i++) { const [a, b] = normals.map(N => { const x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2], l = Math.hypot(x, y, z) || 1; return (x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]) / l; }), v = Math.min(1, Math.hypot(u[i * 3], u[i * 3 + 1]) / 1.5); fold[i] = (b - a) * .6 * v; }
}
function lips(h) { // how far apart the lips are, more than when they were painted, and how far the lower one has gone down
  let x = 0, y = 0, low = 0; for (let n = 2; n < 12; n++) { const a = (n * POINTS + 13) * 4, b = (n * POINTS + 14) * 4, w = h.w[n]; x += (mesh.moves[a] - mesh.moves[b]) * w; y += (mesh.moves[a + 1] - mesh.moves[b + 1]) * w; low += mesh.moves[b + 1] * w; }
  if (h.skin) { const u = h.skin.u; x += u[13 * 3] - u[14 * 3]; y += u[13 * 3 + 1] - u[14 * 3 + 1]; low += u[14 * 3 + 1]; } return [y > 0 ? Math.hypot(x, y) : 0, low];
}
function look(e) { pointer.x = e.clientX; pointer.y = e.clientY; pointer.last = now; pointer.seen = pointer.here = true; }
canvas.addEventListener('pointermove', e => {
  const d = pointer.down.get(e.pointerId); if (d) { d.px = e.clientX; d.py = e.clientY; }
  if (pinch.on) { const [a, b] = [...pointer.down.values()]; if (a && b) { const l = Math.hypot(a.px - b.px, a.py - b.py); zoom(l / pinch.d); pinch.d = l; pointer.x = (a.px + b.px) / 2; pointer.y = (a.py + b.py) / 2; } return; }
  look(e); if (!d || !d.h) return; const [x, y] = world(e.clientX, e.clientY); d.far = Math.max(d.far, Math.hypot(e.clientX - d.sx, e.clientY - d.sy)); d.h.skin?.pull(e.pointerId, x - d.x, y - d.y); if (d.far > 14) told('touch');
});
canvas.addEventListener('pointerdown', e => {
  choir.open().catch(() => {}); try { canvas.setPointerCapture(e.pointerId); } catch {} look(e); const d = { px: e.clientX, py: e.clientY, sx: e.clientX, sy: e.clientY, at: now, far: 0, h: null }; pointer.down.set(e.pointerId, d);
  const others = [...pointer.down.values()].filter(x => x !== d); if (e.pointerType === 'touch' && others.length === 1 && now - others[0].at < .35 && others[0].far < 24) { pinch.on = true; pinch.d = Math.hypot(others[0].px - d.px, others[0].py - d.py); for (const [id, o] of pointer.down) { o.h?.skin?.drop(id); o.h = null; } return; }
  const h = under(e.clientX, e.clientY); if (!h.A) return; const [x, y] = world(e.clientX, e.clientY); h.skin ||= new Skin(mesh); h.turn = null; h.shy = 0; h.skin.grab(e.pointerId, x - h.x, y - h.y, placed(h)); Object.assign(d, { h, x, y });
});
const release = e => {
  const d = pointer.down.get(e.pointerId); if (!d) return; pointer.down.delete(e.pointerId); if (pinch.on) { if (!pointer.down.size) pinch.on = false; return; } choir.open().catch(() => {}); if (!d.h) return; d.h.skin?.drop(e.pointerId);
  if (d.far < 6 && now - d.at < .35) { if (close() < .5) { camera.S = single(); focus = d.h; camera.go = true; } else { d.h.skin?.poke(d.x - d.h.x, d.y - d.h.y, placed(d.h)); d.h.ouch = now + .7; } } // a tap: come closer, or a finger in the cheek
};
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, release);
addEventListener('wheel', e => { e.preventDefault(); look(e); zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : e.ctrlKey ? 5 : 1), -160, 160) * .0022)); }, { passive: false }); // ctrlKey: a pinch on a trackpad
let spread = 1; for (const t of ['gesturestart', 'gesturechange']) addEventListener(t, e => { e.preventDefault(); if (t === 'gesturechange') zoom(e.scale / spread); spread = e.scale; }, { passive: false }); // the same in Safari
document.addEventListener('pointerleave', () => pointer.here = false); document.addEventListener('mouseleave', () => pointer.here = false);
function zoom(k) { const S = camera.S; camera.S = clamp(camera.S * k, wall(), single()); camera.go = false; if (camera.S < S * .97) told('zoom'); }
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key, go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
  if (k === 'm' && !choir.ready) return choir.open().catch(() => {}); if (k === '-' || k === '_') zoom(.6); else if (k === '+' || k === '=') zoom(1.7); else if (k === 'm') sound(); else if (go) { if (!pointer.seen) { pointer.x = innerWidth / 2; pointer.y = innerHeight / 2; } pointer.x = clamp(pointer.x + go[0] * innerWidth * .07, 0, innerWidth); pointer.y = clamp(pointer.y + go[1] * innerHeight * .09, 0, innerHeight); pointer.seen = pointer.here = true; pointer.last = now; e.preventDefault(); }
});

// ---- cards on the wall -----------------------------------------------------------------------------------------
const card = $('#who'), sign = $('#sign'), done = new Set(), fingers = matchMedia('(pointer: coarse)').matches; let shown = null, steady = 0;
function told(what) { if (done.has(what)) return; done.add(what); sign.classList.remove('on'); if (what === 'touch') setTimeout(() => { if (!done.has('zoom')) { sign.textContent = `${COUNT - 1} more behind this one. ${fingers ? 'Pinch' : 'Scroll out'}.`; sign.classList.add('on'); } }, 6000); }
function label(dt) { // who this is, once it has been the same person for a moment
  const h = wide() ? (pointer.here && !fingers ? order.find(h => Math.abs(h.x - label.x) < CELL[0] / 2 && Math.abs(h.y - DOWN - label.y) < CELL[1] / 2) : null) : focus, p = h && !(h.B && h.t < .5) ? h.B || h.A : null; steady = p && p === label.p ? steady + dt : 0; label.p = p;
  if (steady > .45 && shown !== p) { shown = p; const [a, b, c, l] = ['b', 'span', 'small', 'a'].map(t => card.querySelector(t)); a.textContent = p.title; b.textContent = [p.by, p.when].filter(Boolean).join(', '); c.textContent = p.at; l.href = p.page; card.classList.add('on'); } else if (shown && shown !== p) { shown = null; card.classList.remove('on'); }
}
function sound() { if (choir.ready) { choir.mute(!choir.muted); choir.onready(); } else choir.open().catch(() => {}); } // the first time it only switches on
$('#sound').addEventListener('click', sound);
$('#all').addEventListener('click', () => { choir.open().catch(() => {}); const out = camera.S > single() * .6; pointer.x = innerWidth / 2; pointer.y = innerHeight / 2; camera.S = out ? wall() * 1.5 : single(); if (out) told('zoom'); });

// ---- the picture -----------------------------------------------------------------------------------------------
const quality = { r: Math.min(devicePixelRatio || 1, 1.5), slow: 0 };
function resize() { ratio = quality.r; const w = Math.max(2, Math.round(innerWidth * ratio)), h = Math.max(2, Math.round(innerHeight * ratio)); if (w === width && h === height) return; const was = width ? camera.S / single() : 1, now_ = width ? camera.s / single() : 1; width = canvas.width = w; height = canvas.height = h; camera.S = Math.max(wall(), was * single()); camera.s = now_ * single(); }
addEventListener('resize', resize); resize(); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (choir.playing) { choir.stop(); choir.from = choir.phrase(choir.from); } music.rest = 1.5; } choir.sleep(document.hidden); }); choir.onready = () => $('#sound').setAttribute('aria-pressed', !choir.muted);

const order = [];
function draw(dt) {
  // The point under the pointer stays where it is while the wall gets smaller or bigger. All the way in, one head is the only one.
  const s0 = camera.s, [wx, wy] = world(pointer.x, pointer.y); camera.s *= Math.exp(Math.log(camera.S / camera.s) * (1 - Math.exp(-dt * (camera.go ? 5 : 7))));
  if (pointer.seen && !camera.go && Math.abs(camera.s / s0 - 1) > 1e-5) { const [a, b] = world(pointer.x, pointer.y); camera.x += wx - a; camera.y += wy - b; }
  const c = close(); if (c < .4 && !camera.go) focus = head(Math.round(camera.x / CELL[0]), Math.round(-camera.y / CELL[1])); if (c > .99) camera.go = false;
  const pull = 1 - Math.exp(-dt * (camera.go ? 6 : 2 + 9 * c)); if (c > 0 || camera.go) { camera.x = mix(camera.x, focus.x, pull); camera.y = mix(camera.y, focus.y - DOWN * .2, pull); }

  const halfW = width / 2 / camera.s, halfH = height / 2 / camera.s; order.length = 0; order.push(focus);
  if (c < .999) for (let j = Math.floor((-camera.y - halfH) / CELL[1] - .5); j <= Math.ceil((-camera.y + halfH) / CELL[1] + .5); j++) for (let i = Math.floor((camera.x - halfW) / CELL[0] - .5); i <= Math.ceil((camera.x + halfW) / CELL[0] + .5); i++) {
    if (Math.abs(i * CELL[0] - camera.x) > halfW + CELL[0] / 2 || Math.abs(-j * CELL[1] - DOWN - camera.y) > halfH + CELL[1] / 2) continue; const h = head(i, j); if (h !== focus) order.push(h);
  }
  for (const h of heads.values()) h.seen = false; for (const h of order) h.seen = true;
  for (const [key, h] of heads) if (!h.seen && h !== focus && !(h.skin && h.skin.grabs.size)) { if (h.howl >= 0) { choir.solo(h.howl, { voice: 0, breath: 0, hiss: 0 }, 1); lines[h.howl] = null; } if (h.A) showing.delete(h.A.n); if (h.B) showing.delete(h.B.n); heads.delete(key); }
  const near = camera.s * SIDE > 340; for (const h of order) h.near = near; if (order.length > MAX) order.length = MAX; swaps = Math.min(near ? 3 : 8, swaps + dt * (near ? 9 : 26));
  let slots = 0; const pictures = [], idle = now * .35; let [px, py] = world(pointer.x, pointer.y); label.x = px; label.y = py; if (!pointer.seen) { px = camera.x + 16 * Math.sin(idle) / (camera.s / single()); py = camera.y + 6 * Math.sin(idle * 1.7) / (camera.s / single()); }
  order.forEach((h, n) => {
    mischief(h, px - h.x, py - h.y, dt); live(h, dt, px - h.x, py - h.y); h.slot = -1;
    if (h.skin) { const e = h.skin.step(dt); if (slots < SLOTS) { relief(h); h.slot = slots++; const o = h.slot * POINTS * 4, u = h.skin.u; for (let i = 0; i < POINTS; i++) { view.rubber[o + i * 4] = u[i * 3]; view.rubber[o + i * 4 + 1] = u[i * 3 + 1]; view.rubber[o + i * 4 + 2] = u[i * 3 + 2]; view.rubber[o + i * 4 + 3] = fold[i]; } } howl(h, dt); if (e < .01 && !h.skin.grabs.size) { h.skin = null; howl(h, dt); } }
    let a = null, b = null; if (h.near) { a = want(h.A); b = h.B ? want(h.B) : a; for (const x of new Set([a, b])) if (x && x.texture) x.have = Math.min(1, x.have + dt * 3); pictures.push([a && a.texture, b && b.texture]); }
    const x = (h.x - camera.x) * camera.s + width / 2, y = height / 2 - (h.y - camera.y) * camera.s, me = h === focus ? c : 0, hw = (CELL[0] / 2 - .3) * camera.s, hh = (CELL[1] / 2 - .3) * camera.s, yy = y + DOWN * camera.s;
    const q = quaternion(h.yaw, h.pitch + people.level, h.roll), B = h.B || h.A;
    const [open, jaw] = lips(h);
    view.now.set([h.A.n + 2048 * B.n, h.B ? ease(h.t) : 0, h.slot, jaw, x, y, camera.s, open, ...q, mix(x - hw, 0, me), mix(yy - hh, 0, me), mix(x + hw, width, me), mix(yy + hh, height, me), ...h.gaze, ...h.w, (h === focus ? 1 : 1 - c) * wake, a ? a.have : 0, b ? b.have : 0, me], n * FIELDS * 4);
  });
  conduct(dt); label(dt); view.frame(pictures, order.length, slots, camera.s);
}

let last = 0, wake = 0;
function frame(t) {
  requestAnimationFrame(frame); const real = (t - last) / 1000, dt = clamp(real, 0, .05); last = t; if (!view.ready()) return; if (arrived.length) arrived.shift()(); if (!hung.has(0) || !big.get(first.n)?.texture && t < 9000) return;
  if (!now) { sign.textContent = 'Please touch.'; document.body.classList.add('open'); } now += dt; wake = Math.min(1, wake + dt / 1.6); draw(dt);
  // Fewer pixels when this machine can't keep up.
  quality.slow = real > .024 && real < .2 ? quality.slow + 1 : Math.max(0, quality.slow - .5); if (quality.slow > 50 && quality.r > .6) { quality.slow = 0; quality.r *= .8; resize(); }
}
requestAnimationFrame(frame);
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); choir.stop(); sorry('The graphics card has let go of the paintings. Reload to hang them again.'); });
