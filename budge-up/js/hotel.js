// The arithmetic. Rooms are numbered from 1, the lobby. Floor k holds rooms 2^k … 2^(k+1) − 1, each half the size of those on the floor below, so room n
// has rooms 2n and 2n + 1 standing on it. All of it is six metres tall. Numbers are BigInts, because people will go and look.
import { clamp, lerp, smooth } from './geo.js';
import { W, H, LANE, BED, SETS } from './rooms.js';
import { V, LOBBY } from './view.js';
import { guest, you, put, hash, rng, bits, HOLDS } from './guests.js';
import { PART } from './puppet.js';
import { LANTERNS } from './outside.js';
const { sin, cos, PI, abs, max, min, floor, exp, pow } = Math;
export const floorOf = n => n.toString(2).length - 1;
const rooms = new Map();
export function room(n) {
  let r = rooms.get(n); if (r) return r; if (rooms.size > 9000) rooms.clear();
  const k = floorOf(n), base = 1n << BigInt(k), i = n - base, h = hash('room' + n), q = rng(h); const last = i === base - 1n;
  r = { n, k, i, first: i === 0n, last, dir: k & 1 ? 1 : -1, set: n === 1n ? SETS.length - 1 : q() * (SETS.length - 1) | 0, pal: n === 1n ? LOBBY : q() * LOBBY | 0, paper: q() * 8 | 0, mir: n === 1n ? 1 : q() < .5 ? -1 : 1, u: q(), rank: q(), off: q(), kind: q(), note: Number(n % 15n) };
  r.end = r.dir > 0 ? r.last : r.first; if (n === 1n) r.paper = 0; if (n === 2n) { r.set = 1; r.mir = 1; r.pal = 1; r.paper = 5; r.rank = .99; } if (n === 3n) { r.set = 5; r.mir = 1; r.pal = 10; r.paper = 5; r.rank = .3; } if (n === 4n) { r.set = 3; r.pal = 2; r.paper = 3; } if (n === 5n) { r.set = 2; r.pal = 4; r.paper = 2; } if (n === 6n) { r.set = 4; r.pal = 8; r.paper = 4; } if (n === 7n) { r.set = 7; r.pal = 3; r.paper = 7; }
  rooms.set(n, r); return r;
}
// "One along": odd floors go right, even floors go left, and whoever runs out of corridor goes up a floor by the fire escape.
export const next = n => { const r = room(n); return r.end ? (r.dir > 0 ? 2n * n + 1n : 2n * n) : n + BigInt(r.dir); };
export const prev = n => { const r = room(n); if (r.dir > 0) return r.first ? (r.k === 1 ? null : n / 2n) : n - 1n; return r.last ? (n - 1n) / 2n : n + 1n; };

// Some lamps stand too near the wall for their own good.
const BRIGHT = [.62, .82, .72, 1, 1.05, 1, .74, .72, 1];
export const T = { ops: [], now: 0, night: .42, k0: 0, floorDelay: .13, wakes: [], hush: 0, touched: new Map(), caller: null };
// ops: 'one' sends everybody next door; 'all' sends everybody upstairs to the left-hand room, which leaves infinitely many right-hand ones.
const memo = new Map();
export function occupant(n, m = T.ops.length) { // guest key, after the first m moves
  const id = n + ':' + m; let g = memo.get(id); if (g !== undefined) return g; if (memo.size > 20000) memo.clear(); let k = n; g = null;
  for (let j = m - 1; j >= 0; j--) { const o = T.ops[j]; if (o.type === 'one') { if (k === 2n) { g = 'a:' + o.id; break; } k = prev(k); } else { if (k > 2n && !(k & 1n)) k /= 2n; else { g = 'u:' + o.id + ':' + k; break; } } }
  g ??= 'g:' + k; memo.set(id, g); return g;
}
export const target = (n, o) => o.type === 'one' ? next(n) : 2n * n;
export const source = (n, o) => o.type === 'one' ? prev(n) : n > 2n && !(n & 1n) ? n / 2n : null;
export const delay = (k, o) => T.floorDelay * clamp(k - (o?.k0 ?? T.k0), 0, 16);

const X = (r, x) => r.mir < 0 ? W - x : x;
const who = key => key === 'a:0' ? you() : guest(key);
// How awake a room is without being rung for.
const restless = r => r.n === 1n ? 1 : smooth(-.012, .0, T.night - r.rank);
const KIND = (r) => r.rank < .11 ? (r.kind < .35 ? 'dance' : r.kind < .7 ? 'pace' : 'stand') : 'bed';
const wake = (r, t) => { let w = 0; for (const o of T.wakes) { const a = t - o.t - delay(r.k, o) - r.off * .35; if (a > 0 && t < o.until + r.off * 9) w = max(w, clamp(a * 5)); } return w; };
export function lamp(r, t) {
  if (r.n === 1n) return 1.05; let l = max(restless(r) * (.75 + .25 * r.u), wake(r, t)); const m = T.touched.get(r.n); if (m) { const a = t - m.t; if (a > 0) l = max(l, clamp(a * 8) * smooth(m.stay, m.stay - 1.5, a)); if (a > m.stay) T.touched.delete(r.n); }
  l *= 1 - T.hush; if (l > .02 && l < .98) l *= .75 + .25 * sin(t * 70 + r.u * 9); return l;
}
const twos = (t, g) => floor(t * 12 + g.u) / 12;

// Where somebody is when nobody is being moved. Coordinates are the room's own metres.
function idle(g, r, t) {
  const kind = r.n === 1n ? 'stand' : KIND(r), q = twos(t, g), d = r.mir;
  if (kind === 'bed') {
    const up = max(restless(r) * (r.rank < .3 ? 1 : 0), wake(r, t), T.touched.get(r.n)?.t < t ? 1 : 0) * (1 - T.hush), s = smooth(0, 1, up);
    const len = 1.18 * g.H + .17 * g.head, foot = X(r, 2.19 - len), hip = X(r, 1.86);
    return { x: lerp(foot, hip, s), y: lerp(.59, .585, s), z: BED.z + .02, s: 1, yaw: -d * .45 * s, lie: d * (1 - s), sink: s, eyes: s > .5 ? (sin(q * 1.7 + g.u * 40) > -.985 ? 1 : 0) : 0, breath: (1 - s) * sin(q * 1.35 + r.u * 40) + s * .4 * sin(q * 2), turn: s * .5 * sin(floor(q * .5 + g.u * 7) * 2.4), nod: s * .06 * sin(q * 1.1), bed: 1 + s, armL: s * .15 };
  }
  const a = q * (kind === 'dance' ? 2.1 : .55) + g.u * 9;
  if (kind === 'dance') return { x: 2 + .55 * sin(a * .5), y: 0, z: LANE + .1 * cos(a * .5), s: 1, yaw: a, walk: .7, phase: a * 3, eyes: 0, breath: 0, bed: 0, candle: 0, tilt: .12 * sin(a), armL: .25 };
  if (kind === 'pace') { const p = a % (2 * PI), x = 2 + 1.1 * (2 / PI * Math.asin(sin(p))), dir = cos(p) > 0 ? 1 : -1; return { x, y: 0, z: LANE, s: 1, yaw: dir * 1.35, walk: .8, phase: q * 6, eyes: 1, breath: 0, bed: 0, candle: 1, nod: .2 }; }
  return { x: 2 + (g.u - .5) * 1.4, y: 0, z: LANE - .1, s: 1, yaw: (g.u - .5) * .9, walk: 0, phase: 0, eyes: sin(q * 1.3 + g.u * 40) > -.98 ? 1 : 0, breath: sin(q * 2), turn: .5 * sin(floor(q * .4 + g.u * 7) * 2.1), bed: 0, candle: .0 };
}
const SPEED = 1.7, HOP = .5;
// A route through the building in the first room's metres: legs of [seconds, x, y, z, scale, how].
function route(g, r, o) {
  const key = o.id + '|' + r.n; let c = o.routes.get(key); if (c) return c; const to = room(target(r.n, o)), v = SPEED * g.brisk * (g.kid ? 1.25 : 1), legs = [];
  const from = X(r, 1.7), into = X(to, 1.7); let x = from; const walk = (nx, y, z, s, how = 'walk') => { const d = abs(nx - x) / s; legs.push([d / v, nx, y, z, s, how]); x = nx; };
  if (o.type === 'one' && !r.end) walk(into + r.dir * W, 0, LANE, 1);
  else if (o.type === 'one') { const out = r.dir > 0 ? W + .68 : -.68, side = r.dir > 0 ? 2 : 0; walk(out, 0, LANE, 1); legs.push([.25, out, 0, LANE, 1, 'climb']); legs.push([2.1, out, H, LANE / 2, .5, 'climb']); walk(side + into / 2, H, LANE / 2, .5); }
  else { walk(1, 0, LANE, 1); legs.push([.2, 1, 0, LANE + .1, 1, 'climb']); legs.push([1.9, 1, H, LANE / 2 + .02, .5, 'climb']); walk(into / 2, H, LANE / 2, .5); }
  const start = .12 + g.late * .45; let len = start + HOP + .3; for (const l of legs) len += l[0]; c = { to, legs, from, start, len: len + HOP + .35, off: o.type === 'one' ? (r.end ? [r.dir > 0 ? 2 : 0, H, .5] : [r.dir * W, 0, 1]) : [0, H, .5] }; o.routes.set(key, c); return c;
}
const mix = (a, b, t) => { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = lerp(a[k] || 0, b[k] || 0, t); return o; };
function moving(g, r, o, t) {
  const c = route(g, r, o); let a = twos(t - o.t - delay(r.k, o), g) - c.start; if (a <= 0) return idle(g, r, t); const A = idle(g, r, t);
  const stand = (x, y, z, s, yaw) => ({ x, y, z, s, yaw, lie: 0, sink: 0, eyes: 1, walk: 0, phase: 0, breath: 0, turn: 0, nod: 0, armL: 0, candle: 1, bed: 0, tilt: 0 });
  if (a < HOP) { const k = a / HOP, e = smooth(0, 1, k), p = mix(A, stand(c.from, 0, LANE, 1, 0), e); p.y += .32 * 4 * k * (1 - k); p.candle = k > .6 ? 1 : 0; p.bed = k < .3 ? A.bed : 0; p.eyes = 1; return p; } a -= HOP;
  let px = c.from, py = 0, pz = LANE, ps = 1; const face = c.legs[0][1] > px ? 1 : -1;
  if (a < .3) { const p = stand(px, 0, LANE, 1, face * 1.5 * smooth(0, 1, a / .3)); p.turn = -.3; return p; } a -= .3; let hold = 0;
  for (const [d, x, y, z, s, how] of c.legs) {
    if (a < d) { const k = d ? a / d : 1, p = stand(lerp(px, x, k), lerp(py, y, k), lerp(pz, z, k), how === 'climb' ? lerp(ps, s, k) : s, 0);
      if (how === 'walk') { p.yaw = x > px ? 1.45 : -1.45; p.walk = 1; p.phase = a * 7.2 * g.brisk + g.u * 6; p.nod = .1; } else { p.yaw = PI; p.walk = .75; p.phase = a * 7.5; p.armL = 1.4 + .5 * sin(a * 7.5); p.nod = -.25; }
      return p; }
    a -= d; px = x; py = y; pz = z; ps = s;
  }
  const B0 = idle(g, c.to, t), B = { ...B0, x: c.off[0] + B0.x * c.off[2], y: c.off[1] + B0.y * c.off[2], z: B0.z * c.off[2], s: c.off[2] };
  if (a < HOP + .35) { const k = clamp(a / HOP), e = smooth(0, 1, k), p = mix(stand(px, py, pz, ps, 0), B, e); p.y += .3 * ps * 4 * k * (1 - k); p.candle = 1 - k; p.bed = k > .8 ? B.bed : 0; return p; }
  B.arrived = true; return B;
}
// Somebody new. By the front door, or out of the sky.
function arriving(g, r, o, t) {
  const B = idle(g, r, t);
  if (o.type === 'one') { // from the pavement, through the lobby, up the ladder; first-room metres of room 2 (half the lobby's)
    const a0 = twos(t - o.t, g), walkIn = o.first ? 3.4 : 2.2, L = (x, y, z, s) => ({ x: x * 2, y: (y - H) * 2, z: z * 2, s: s * 2 }); const base = { coat: 1, eyes: 1, candle: 0, bed: 0, armL: 0, armR: .05 };
    const path = o.first ? [[walkIn, 2, 0, 1.15, 0], [.9, 2, 0, LANE, 1], [.7, 1, 0, LANE + .1, 1], [2.3, 1, H, LANE / 2, 2], [.2, .85, H, LANE / 2, 1]] : [[1.1, .8, 0, 1.0, 1], [.55, 2, 0, .9, 1], [.9, 2, 0, LANE, 1], [.7, 1, 0, LANE + .1, 1], [2.3, 1, H, LANE / 2, 2], [.2, .85, H, LANE / 2, 1]];
    let [px, py, pz, ps] = o.first ? [2, 0, 1.15, 1] : [-3.2, 0, 1.0, 1], a = a0; if (a < 0 && !o.first) return null;
    for (const [d, x, y, z, how] of path) { if (a < d) { const k = clamp(a / d), s = how === 2 ? lerp(1, .5, k) : ps; const p = { ...base, ...L(lerp(px, x, k), lerp(py, y, k), lerp(pz, z, k), s) }; if (how === 0) { p.yaw = PI; p.turn = a > .6 && a < 2.2 ? .6 : 0; } else if (how === 1) { p.yaw = Math.atan2(x - px, z - pz); p.walk = 1; p.phase = a * 7; } else { p.yaw = PI; p.walk = .8; p.phase = a * 7; p.armL = 1.3 + .5 * sin(a * 7); } return p; } a -= d; px = x; py = y; pz = z; if (how === 2) ps = .5; }
    if (a < HOP) { const k = a / HOP, e = smooth(0, 1, k), p = mix({ ...base, x: 1.7, y: 0, z: LANE, s: 1, yaw: 0 }, B, e); p.y += .32 * 4 * k * (1 - k); p.coat = k < .5 ? 1 : 0; p.bed = k > .8 ? B.bed : 0; return p; } return B;
  }
  const tx = X(r, 2.1), b = fallen(g, o, r.k, t); if (b < 0) return null; const base = { coat: 1, eyes: 1, candle: 1, bed: 0, armL: 0, s: 1 };
  if (b < .5) return { ...base, x: tx, y: 0, z: LANE, yaw: 0, brolly: b < .3 ? 1 : 0 };
  if (b < .5 + HOP) { const q = (b - .5) / HOP, e = smooth(0, 1, q), p = mix({ ...base, x: tx, y: 0, z: LANE, yaw: 0 }, B, e); p.y += .32 * 4 * q * (1 - q); p.coat = q < .5 ? 1 : 0; p.brolly = 0; p.candle = 1 - q; p.bed = q > .8 ? B.bed : 0; return p; } return B;
}
// By umbrella: from somewhere above the picture and in front of it, down on to the point (x, y), getting smaller on the way as everybody does here.
const DROP = g => 6 + g.snore * 2.2, fallen = (g, o, k, t) => twos(t - o.t - 3.6 - g.late * 5 - delay(k, o) * .4, g) - DROP(g);
function falling(g, o, k, t, x, y, s, cam, aspect) {
  const e = -fallen(g, o, k, t) / DROP(g); if (e > 1 || e <= 0) return null; const v = cam.v, q = t * 1.1 + g.u * 9, big = max(s, v / 7.7 * (.24 + .62 * g.u * g.u)), far = Math.pow(e, .75), sway = sin(q) * .035 * v * min(1, e * 4) * Math.sqrt(big / v * 7.7);
  return { coat: 1, brolly: 1, eyes: 1, candle: 1, bed: 0, armL: 0, x: lerp(x, cam.x + (g.snore * 7 % 1 - .5) * 1.12 * v * aspect, far) + sway, y: lerp(y, cam.y + (.58 + .4 * g.snore) * v, Math.pow(e, 1.05)), z: lerp(LANE * s, (.12 + .75 * g.late) * v, Math.pow(e, .8)), s: s * Math.pow(big / s, smooth(0, .75, e)), yaw: .5 * sin(q * .8 + g.u), walk: .25, phase: q * 2.6, nod: .15, tilt: .05 * cos(q) };
}

// ── one frame ───────────────────────────────────────────────────────────────
export class Camera { // at x, y in the metres of room (K, I), looking at v metres of height
  constructor() { this.K = 0; this.I = 0n; this.x = 2; this.y = 3; this.v = 8; }
  get level() { return this.K + Math.log2(8 / this.v); }
  up(c) { this.x = this.x * 2 - 4 * c; this.y = (this.y - 3) * 2; this.v *= 2; this.K++; this.I = 2n * this.I + BigInt(c); }
  down() { const c = Number(this.I & 1n); this.x = this.x / 2 + 2 * c; this.y = this.y / 2 + 3; this.v /= 2; this.K--; this.I >>= 1n; }
  settle() { for (let i = 0; i < 1200; i++) { if (this.v < 3.6) this.up(this.x > 2 ? 1 : 0); else if (this.v >= 7.3 && this.K > 0) this.down(); else break; } const d = floor(this.x / 4); if (d) { let i = this.I + BigInt(d); const m = (1n << BigInt(this.K)) - 1n; i = i < 0n ? 0n : i > m ? m : i; this.x -= Number(i - this.I) * 4; this.I = i; } }
  // where room n is, from here: [x of its left wall, y of its floor, scale]
  place(k, i) { const d = this.K - k, s = 2 ** d, a = d >= 0 ? (i << BigInt(d)) - this.I : i - (this.I << BigInt(-d)); return [d >= 0 ? Number(a) * 4 : ratio(a, -d) * 4, 6 * (1 - s), s]; }
  // room under a point
  find(x, y) { if (y < -6 * (2 ** this.K - 1) || y >= 6) return null; const d = floor(Math.log2(6 / (6 - y))) , k = this.K + d; if (k < 0) return null; const s = 2 ** -d; let i; if (d >= 0) i = (this.I << BigInt(d)) + BigInt(floor(x / (4 * s))); else { const b = this.I >> BigInt(-d), left = -Number(this.I - (b << BigInt(-d))) * 4; i = b + BigInt(floor((x - left) / (4 * s))); } const base = 1n << BigInt(k); return i < 0n || i >= base ? null : base + i; }
}
export const ratio = (a, bits) => { if (bits < 40) return Number(a) / 2 ** bits; const neg = a < 0n; if (neg) a = -a; const l = a.toString(2).length, cut = max(0, l - 53); const v = Number(a >> BigInt(cut)) * 2 ** (cut - bits); return neg ? -v : v; };

const PORTER = { H: 1.0, G: 1.12, head: 1, u: .175, tilt: 0, special: null, hold: [.25, 1.3, .1], masks: bits([0, 1, 2, 3, 4, 5, 6, 7, PART.cap, PART.coat, PART.tache, PART.tufts]), col: [0xe2ab84, 0xc9c5bd, 0x7c1f2a, 0xd9a02f] };
export const porter = { armR: .05, nod: 0, turn: -.3, yaw: 0 };
export const view = { list: new Map(), least: 7, mid: 60, fine: 210, top: 6 };
T.fold = 0; // 0 standing, π/2 flat on its face in the street
export function fill(cam, aspect, px, t) { // px: pixels per metre at the plane of the open fronts
  const hw = cam.v * aspect / 2 + .1, hh = cam.v / 2 + .1, x0 = cam.x - hw, x1 = cam.x + hw, y0 = cam.y - hh, y1 = cam.y + hh, seen = view.list; seen.clear();
  const E = V.ext; for (const l of V.rooms) for (const { inst } of l) inst.clear(); for (const p of V.pups) p.inst.clear(); for (const e of [E.side, E.escape, E.street, E.porch, E.ladder, ...E.front]) e.inst.clear(); E.blob.clear(); E.num.clear();
  let k = max(0, cam.K - 4), top = 6;
  for (; ; k++) {
    const d = cam.K - k, s = 2 ** d, y = 6 * (1 - s), wpx = 4 * s * px; if (wpx < view.least) { top = y; break; } if (y > y1) { top = y; break; } if (y + 3 * s < y0) continue;
    let b, left; if (d >= 0) { b = cam.I >> BigInt(d); left = -Number(cam.I - (b << BigInt(d))) * 4; } else { b = cam.I << BigInt(-d); left = 0; }
    const base = 1n << BigInt(k); let a = b + BigInt(floor((x0 - left) / (4 * s))), z = b + BigInt(floor((x1 - left) / (4 * s))); if (a < 0n) a = 0n; if (z >= base) z = base - 1n;
    for (let i = a; i <= z; i++) { const n = base + i, r = room(n); seen.set(n, { r, x: left + Number(i - b) * 4 * s, y, s, lod: wpx > view.fine ? 2 : wpx > view.mid ? 1 : 0, lamp: lamp(r, t) * BRIGHT[r.set], occ: 0, dl: 0, dr: 0, hatch: -1, c: [], seenBy: 0 }); }
  }
  view.top = top; view.y1 = y1;
  // people
  const m = T.ops.length, o = m && T.ops[m - 1], live = o && t < o.end; const done = new Set();
  const show = (key, r, box, p, bedRoom) => {
    if (!p) return; const g = key === 'porter' ? PORTER : who(key), wx = box[0] + p.x * box[2], wy = box[1] + p.y * box[2], wz = p.z * box[2], ws = p.s * box[2], big = ws * px; if (wx < x0 - ws || wx > x1 + ws || wy > y1 + ws || wy + 2 * ws < y0 || big * 4 < view.least) return;
    // which room are they in just now?
    const at = cam.find(wx, wy + .1 * ws), rec = at && wz < 0 ? seen.get(at) : null; let L = null;
    if (rec) { const b = V.bulbs[rec.r.set], bx = rec.r.mir < 0 ? W - b[0] : b[0], q = rec.s / ws; L = [(rec.x + bx * rec.s - wx) / ws, (rec.y + b[1] * rec.s - wy) / ws, (b[2] * rec.s - wz) / ws, rec.lamp / max(.25, q * q) * (q > .9 ? 1 : .6)];
      if (p.candle > .05) rec.c.push([(wx - rec.x + ws * .28 * sin(p.yaw)) / rec.s, (wy - rec.y + .98 * g.H * ws) / rec.s, (wz + ws * .28 * cos(p.yaw)) / rec.s, p.candle * (.52 + .05 * sin(t * 11 + g.u * 60) + .04 * sin(t * 27 + g.u * 20))]); }
    if (bedRoom && p.bed) bedRoom.occ = max(bedRoom.occ, p.bed);
    if (p.coat > .5) { p.plain = 1; p.masks = p.brolly > .5 ? (g.sky ??= bits([...g.coat, PART.brolly])) : (g.bag ??= bits([...g.coat, PART.suitcase])); p.col = g.coatCol; p.hold = p.brolly > .5 ? HOLDS.brolly : HOLDS.suitcase; }
    if (!L) { const c = cam.place(0, 0n); p.gain = 1.6; if (wz > 0) L = [(c[0] + 2 * c[2] - wx) / ws, (c[1] + 2.2 * c[2] - wy) / ws, (-1.2 * c[2] - wz) / ws, 1.1 * min(1, (c[2] / ws) ** 2)]; }
    p.lamp = L; const q = big * 4 > view.fine ? 2 : big * 4 > view.mid ? 1 : 0; put(V.pups[q].inst, g, { ...p, x: wx, y: wy, z: wz, s: ws });
    if (big > 14 && !p.lie && !p.sink && p.y < 3.2) { const i = E.blob.push(), d = E.blob.data, gy = rec ? rec.y + .016 * rec.s : wy + .02 * ws; d[i] = wx; d[i + 1] = gy; d[i + 2] = wz; d[i + 3] = ws * (.36 * g.G + .05); d[i + 4] = .62 * clamp(1 - (wy - gy) / ws * 1.6); }
  };
  const boxOf = r => { const s = seen.get(r.n); return s ? [s.x, s.y, s.s] : cam.place(r.k, r.i); };
  const swing = (a, x) => smooth(.95, .35, abs(a - x));
  for (const s of [...seen.values()]) {
    const r = s.r; if (r.n === 1n) { const q = floor(t * 12) / 12; show('porter', r, [s.x, s.y, s.s], { x: 3.0, y: 0, z: -2.28, s: 1, plain: 1, yaw: porter.yaw, eyes: sin(q * 1.9) > -.97 ? 1 : 0, breath: sin(q * 1.8), turn: porter.turn, nod: porter.nod, armR: porter.armR, armL: 0, candle: 0 }); if (T.caller) show(T.caller, r, [s.x, s.y, s.s], { x: 2, y: 0, z: 1.15, s: 1, coat: 1, yaw: PI, turn: .5 * sin(q * .9), eyes: 1, breath: sin(q * 2), nod: -.12 + .1 * sin(q * .6), armR: T.reach || .05, candle: 0, armL: 0 }); continue; }
    if (!live) { show(occupant(r.n), r, [s.x, s.y, s.s], idle(who(occupant(r.n)), r, t), s); continue; }
    const from = source(r.n, o); for (const [n, a] of [[from, 1], [r.n, 0]]) { if (n === null) { const key = occupant(r.n); if (!done.has(key)) { done.add(key); const g = who(key), f = o.type === 'all' && falling(g, o, r.k, t, s.x + X(r, 2.1) * s.s, s.y, s.s, cam, aspect); if (f) show(key, r, [0, 0, 1], f); else show(key, r, [s.x, s.y, s.s], arriving(g, r, o, t), s); } continue; }
      const q = room(n), key = occupant(n, m - 1); if (done.has(key)) continue; done.add(key); const p = moving(who(key), q, o, t), to = room(target(n, o)); show(key, q, boxOf(q), p, seen.get(p.arrived || p.s !== 1 || abs(p.x - 2) > 2 ? to.n : n)); }
  }
  if (live && o.type === 'all' && y1 > 5) { const [lx, , ls] = cam.place(0, 0n), a = max(lx, x0), b = min(lx + 4 * ls, x1); for (let i = 0; i < 130; i++) { const g = guest('u:' + o.id + ':up' + i), s = .012 * cam.v / 7.7, f = falling(g, o, cam.K + 6, t, lerp(a, b, g.snore * 13 % 1), 5.99, s, cam, aspect); if (f) show('u:' + o.id + ':up' + i, null, [0, 0, 1], f); } }
  // doors, hatches and ladders follow whoever is going through them
  if (live) for (const s of seen.values()) {
    const r = s.r, door = (n) => { // progress of guest from room n across their first wall
      const c = route(who(occupant(n, m - 1)), room(n), o), a = twos(t - o.t - delay(room(n).k, o), who(occupant(n, m - 1))) - c.start - HOP - .3, q = room(n), w = c.legs[0], x = lerp(c.from, w[1], clamp(a / w[0])); return q.dir > 0 ? swing(x, W + .1) : swing(x, -.1); };
    if (r.n === 1n) continue;
    if (o.type === 'one') {
      const mine = door(r.n); if (r.dir > 0) s.dr = mine; else s.dl = mine; const p = prev(r.n);
      if (p !== null) { if (room(p).k === r.k) { if (r.dir > 0) s.dl = door(p); else s.dr = door(p); } else { const q = room(p), c = route(who(occupant(p, m - 1)), q, o), a = t - o.t - delay(q.k, o) - c.start - HOP - .3 - c.legs[0][0] - c.legs[1][0] - c.legs[2][0], open = smooth(-.7, -.2, a) * smooth(1.1, .5, a); if (r.dir > 0) s.dl = open; else s.dr = open; } }
      if (r.n === 2n) { const a = t - o.t; s.hatch = smooth(o.first ? 5.4 : 5.2, o.first ? 5.9 : 5.7, a) * smooth(9.4, 8.9, a) || -1; }
    } else { const a = t - o.t; if (!(r.n & 1n)) { const q = r.n > 2n ? room(r.n / 2n) : null; if (q) s.hatch = smooth(.35, .8, a - delay(q.k, o)) * smooth(7.6, 7, a - delay(q.k, o)) || -1; } const q = a - delay(r.k, o), l = smooth(.5, .95, q) * smooth(7.4, 6.8, q); if (l > .01) s.ladder = l; }
  }
  for (const s of seen.values()) {
    const r = s.r, l = V.rooms[r.set][s.lod].inst, i = l.push(), d = l.data, c = s.c; d[i] = s.x; d[i + 1] = s.y; d[i + 2] = s.s; d[i + 3] = r.mir; d[i + 4] = s.lamp; s.at = i + 4; d[i + 5] = r.u; d[i + 6] = r.pal; d[i + 7] = r.paper;
    d[i + 8] = r.mir < 0 ? s.dr : s.dl; d[i + 9] = r.mir < 0 ? s.dl : s.dr; d[i + 10] = s.occ; d[i + 11] = s.hatch; for (let j = 0; j < 2; j++) { const q = c[j]; d[i + 12 + j * 4] = q ? q[0] : 0; d[i + 13 + j * 4] = q ? q[1] : 0; d[i + 14 + j * 4] = q ? q[2] : 0; d[i + 15 + j * 4] = q ? q[3] : 0; }
    const bit = (inst, mir, a = 0, light = 0) => { const j = inst.push(), e = inst.data; e.fill(0, j, j + 20); e[j] = s.x; e[j + 1] = s.y; e[j + 2] = s.s; e[j + 3] = mir; e[j + 4] = light; e[j + 5] = r.u; e[j + 6] = r.pal; e[j + 8] = a; for (let q = 0; q < 2 && c[q]; q++) e.set(c[q], j + 12 + q * 4); };
    if (r.n === 1n) bit(E.ladder.inst, 1, 1, 1); else if (s.ladder) bit(E.ladder.inst, 1, s.ladder, s.lamp);
    if (s.s * px * 4 > 9) { if (r.first) bit(E.side.inst, 1); if (r.last) bit(E.side.inst, -1); if (r.end && r.k > 0) bit(E.escape.inst, -r.dir); }
    const tall = .2 * s.s * px; if (r.k > 0 && tall > 6) { const str = r.str ??= String(r.n).replace(/\B(?=(\d{3})+$)/g, ','); let w = 0; for (const c of str) w += V.digits[c][2]; const e = min(.24, 3.3 / w) * s.s; if (e * px < 4) continue; const a = smooth(6, 10, tall) * (r.k < 40 ? 1 : .8); let gx = s.x + 2 * s.s - w * e / 2; for (const c of str) { const g = V.digits[c], j = E.num.push(), f = E.num.data; f[j] = gx; f[j + 1] = s.y - .335 * s.s + (.24 * s.s - e) * .4; f[j + 2] = g[2] * e; f[j + 3] = e * 128 / 104; f[j + 4] = g[0]; f[j + 5] = 0; f[j + 6] = g[1]; f[j + 7] = a; gx += g[2] * e; } }
  }
  outdoors(cam, px);
}
const LAMPS = LANTERNS.map(x => [x, 1.95, .95]), POSTS = [[-3.1, 3.13, 1.15], [8.2, 3.13, 1.15]];
function outdoors(cam, px) { // everything on the street, and the front of the building for as long as it is one
  const E = V.ext, [lx, ly, ls] = cam.place(0, 0n), up = T.fold < 1.57; view.ground = [T.fold, ly, .36 * ls]; if (cam.K > 9 && !up) return;
  const lit = (inst, x, y, s, r, fold, own) => { const j = inst.push(), e = inst.data, c = cos(fold), n = sin(fold); e.fill(0, j, j + 20); e[j] = x; e[j + 1] = y; e[j + 2] = s; e[j + 3] = 1; e[j + 4] = own ? .5 : 1; e[j + 5] = r?.u ?? .3; e[j + 6] = r?.pal ?? 0; for (let q = 0; q < 2; q++) { const p = own ? LAMPS[q] : POSTS[q], Y = p[1] * ls, Z = p[2] * ls, yf = Y * c + Z * n, zf = Z * c - Y * n; e[j + 12 + q * 4] = (lx + p[0] * ls - x) / s; e[j + 13 + q * 4] = (yf + ly - y) / s; e[j + 14 + q * 4] = zf / s; e[j + 15 + q * 4] = (own ? 1.35 : 2.6) * (ls / s) ** 2; } };
  if (cam.K < 10) lit(E.street.inst, lx, ly, ls, null, 0);
  if (up) for (const s of view.list.values()) lit(s.r.n === 1n ? E.porch.inst : E.front[s.lod].inst, s.x, s.y, s.s, s.r, T.fold, up);
  else if (cam.K < 3) for (let k = 0; k < 8; k++) for (let i = 0; i < 2 ** k; i++) { const s = ls / 2 ** k; if (s * 4 * px < 8) return; lit(k ? E.front[s * px * 4 > view.fine ? 2 : 1].inst : E.porch.inst, lx + i * 4 * s, ly + 6 * (1 - 2 ** -k) * ls, s, null, T.fold); }
}
