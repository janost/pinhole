// Things made of cards that are worked out once: the town, and the rabbit's coat.
import { PI, TAU, sin, cos, sqrt, abs, floor, min, max, hypot, norm, cross, facing, rng, ramp, clamp, spin, qmul, turn, add } from './math.js';
import { ROW } from './shaders.js';

/** Where every card in the town stands. The nearest houses come first, so a machine that can't draw them all loses the far ones. */
export function town(n) {
  const r = rng(27), out = [], H = 1, LEAN = .43, STEP = 2 * sin(LEAN), UP = cos(LEAN) + .03, D = .74;
  let list, base = [0, 0, 0], way = 0;
  const put = (p, up, out3) => { const z = norm(out3), x = norm(cross(up, z)), y = cross(z, x), c = cos(way), s = sin(way), w = v => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; list.push([add(w(p), base), facing(w(x), w(y), w(z))]); };
  const build = (x, z, turned, f) => { list = []; base = [x, 0, z]; way = turned; f(); out.push({ d: hypot(x, z + 6), list }); };
  const tent = (x, y, z) => { for (const s of [-1, 1]) put([x + s * STEP / 4, y + UP / 2, z], [-s * sin(LEAN), cos(LEAN), 0], [s * cos(LEAN), sin(LEAN), 0]); };
  const flat = (x, y, z, long = 'x') => put([x, y, z], long === 'x' ? [1, 0, 0] : [0, 0, 1], [0, r() < .5 ? 1 : -1, 0]);
  /* the kind everybody builds, several cards deep */
  const pyramid = (rows, deep, top = 0) => { for (let j = 0; j < rows - top; j++) for (let k = 0; k < deep; k++) for (let i = 0; i < rows - j; i++) { const x = (i - (rows - j - 1) / 2) * STEP, z = (k - (deep - 1) / 2) * D; tent(x, j * UP, z); if (i < rows - j - 1) flat(x + STEP / 2, (j + 1) * UP - .015, z); } };
  /* four walls and a floor, over and over */
  const tower = (floors, w = 1, hat = 3) => { for (let j = 0; j < floors; j++) for (let k = 0; k < 4 * w; k++) { const a = floor(k / w) * PI / 2, o = (k % w - (w - 1) / 2) * .73, c = cos(a), s = sin(a), R = w * .365; put([c * R - s * o, j * 1.02 + .5, s * R + c * o], [0, 1, 0], [c, 0, s]); if (k < w * w) flat((k % w - (w - 1) / 2) * .73, j * 1.02 + 1.01, (floor(k / w) - (w - 1) / 2) * .9, 'z'); } const y = floors * 1.02; for (let i = 0; i < 4; i++) { const a = i * PI / 2; for (let h = 0; h < hat; h++) put([cos(a) * .22, y + .46 + h * .8, sin(a) * .22], [-cos(a) * .4, 1, -sin(a) * .4], [cos(a), .4, sin(a)]); } };
  /* fins round a pole, each layer turned a little more than the one below */
  const twist = (floors, arms, wide, k) => { for (let j = 0; j < floors; j++) for (let i = 0; i < arms; i++) { const a = i / arms * TAU + j * k, R = wide * (1 - .55 * j / floors) + .12 * sin(j * .9); put([cos(a) * R, j * .5 + .5, sin(a) * R], [cos(a + 1.3) * .35, 1, sin(a + 1.3) * .35], [-sin(a), .1, cos(a)]); } };
  /* rings of arches, with a floor between each and the next */
  const ring = (R, floors, n) => { for (let j = 0; j < floors; j++) for (let i = 0; i < n; i++) { const a = i / n * TAU, c = cos(a), s = sin(a); for (const k of [-1, 1]) { const b = a + k * PI / n * .5, cc = cos(b), ss = sin(b); put([cc * R, j * UP + UP / 2, ss * R], [k * sin(LEAN) * s, cos(LEAN), -k * sin(LEAN) * c], [-ss * k, .4, cc * k]); } put([c * R + 0, (j + 1) * UP - .015, s * R], [c, 0, s], [0, 1, 0]); } };
  /* shingles on a half ball */
  const dome = (R, y0 = 0) => { for (let e = 0; e < 1.5; e += .62 / R) { const n = max(3, floor(TAU * R * cos(e) / .62)); for (let i = 0; i < n; i++) { const a = (i + (floor(e * R / .62) & 1) * .5) / n * TAU, o = [cos(a) * cos(e), sin(e), sin(a) * cos(e)], up = [-cos(a) * sin(e), cos(e), -sin(a) * sin(e)]; put([o[0] * R, y0 + o[1] * R + .3, o[2] * R], add(up, o, -.28), add(o, up, .28)); } } };

  /* the square has three houses in it, and the winner's nine windows go on the front of each */
  for (const i of [-1, 0, 1]) build(i * 9.4, -12 - (i ? 0 : 1.2), -i * .26, () => { pyramid(9, 4); });
  const spots = []; const room = (x, z, R) => { if (abs(x) < 17 + R && z > -21 - R) return false; if (abs(x) < 3 + R && z > -34) return false; for (const s of spots) if (hypot(x - s[0], z - s[1]) < R + s[2] + .8) return false; spots.push([x, z, R]); return true; };
  for (let tries = 0, count = out.reduce((a, b) => a + b.list.length, 0); tries < 9000 && count < n * 1.06; tries++) {
    const a = -PI / 2 + (r() - .5) * 2.9, d = 14 + 105 * r() ** .8, x = cos(a) * d * 1.05, z = sin(a) * d + 2, kind = r(), far = ramp(20, 100, d), t = r() * TAU;
    const [R, f] = kind < .40 ? (k => [k * .5, () => pyramid(k, 2 + floor(r() * 4 + far * 2))])(4 + floor(r() * 6 + far * 9)) : kind < .62 ? (k => [1.4, () => tower(k, 1 + floor(r() * 2.2))])(6 + floor(r() * 9 + far * 14)) : kind < .82 ? (k => [2.2, () => twist(k, 5 + floor(r() * 5), 1 + r() * .9, .1 + r() * .16)])(12 + floor(r() * 18 + far * 30)) : kind < .93 ? (k => [k + 1, () => dome(k)])(3 + r() * 2.5 + far * 4) : (k => [k + 1, () => ring(k, 3 + floor(r() * 3 + far * 4), floor(k * 7))])(4 + r() * 2 + far * 3);
    if (!room(x, z, R)) continue; build(x, z, kind < .4 ? (r() - .5) * 1.2 : t, f); count += list.length;
  }
  out.sort((a, b) => a.d - b.d); const all = out.flatMap(b => b.list), rows = Math.ceil(n / ROW), P = new Float32Array(ROW * rows * 4), Q = new Float32Array(ROW * rows * 4);
  for (let i = 0; i < n; i++) { const [p, q] = all[i % all.length]; P.set([...p, i < all.length ? 1 : 0], i * 4); Q.set(q, i * 4); }
  return { P, Q, rows, count: min(n, all.length), near: out.findIndex(b => b.d > 50) < 0 ? n : out.slice(0, out.findIndex(b => b.d > 50)).reduce((a, b) => a + b.list.length, 0) };
}

/* ---- the rabbit, looking along z ---- */
const [HIP, CHEST, HEAD, EARL, EARR, THIL, THIR, FOOL, FOOR, ARML, ARMR, TAIL] = [...Array(12).keys()];
const PARTS = [   // bone, middle, radii, lean about x, share of cards
  [HIP, [0, 3.7, -2.4], [2.15, 2.35, 2.6], 0, 1], [CHEST, [0, 3.7, 1.0], [1.65, 1.85, 2.3], 0, 1], [CHEST, [0, 5.0, 2.7], [1.25, 1.7, 1.35], .45, .8], [CHEST, [0, 4.4, 1.9], [1.6, 1.7, 1.75], .3, .9], [HEAD, [0, 6.4, 3.9], [1.42, 1.42, 1.65], 0, 1.3], [HEAD, [0, 5.85, 5.15], [.88, .78, .85], 0, 1.3], [HEAD, [-.5, 5.6, 5.0], [.6, .6, .7], 0, 1], [HEAD, [.5, 5.6, 5.0], [.6, .6, .7], 0, 1],
  [EARL, [-.72, 9.6, 3.0], [.62, 2.6, .24], -.12, 1.7], [EARR, [.72, 9.6, 3.0], [.62, 2.6, .24], -.12, 1.7], [THIL, [-1.75, 3.0, -2.6], [.85, 2.0, 1.8], .3, 1], [THIR, [1.75, 3.0, -2.6], [.85, 2.0, 1.8], .3, 1], [FOOL, [-1.75, .5, -1.7], [.52, .46, 2.0], 0, 1.2], [FOOR, [1.75, .5, -1.7], [.52, .46, 2.0], 0, 1.2],
  [ARML, [-.9, 1.7, 2.1], [.48, 1.8, .5], 0, 1.2], [ARMR, [.9, 1.7, 2.1], [.48, 1.8, .5], 0, 1.2], [ARML, [-.9, .4, 2.5], [.46, .38, .75], 0, 1.2], [ARMR, [.9, .4, 2.5], [.46, .38, .75], 0, 1.2], [TAIL, [0, 4.5, -5.0], [.95, .95, .9], 0, 1.2]
];
export const PIVOT = [[0, 3.7, -1.2], [0, 3.7, -.8], [0, 5.0, 2.6], [-.6, 7.3, 3.2], [.6, 7.3, 3.2], [-1.6, 3.6, -3.0], [1.6, 3.6, -3.0], [-1.75, .7, -3.3], [1.75, .7, -3.3], [-.85, 3.1, 1.6], [.85, 3.1, 1.6], [0, 4.3, -4.5]];
const BLEND = { [HIP]: [CHEST, p => ramp(-2.4, .2, p[2])], [CHEST]: [HIP, p => 1 - ramp(-2.0, .8, p[2])], [HEAD]: [CHEST, p => 1 - ramp(4.7, 6, p[1])], [EARL]: [HEAD, p => 1 - ramp(7.0, 8, p[1])], [EARR]: [HEAD, p => 1 - ramp(7.0, 8, p[1])], [THIL]: [HIP, p => ramp(2.6, 4.6, p[1])], [THIR]: [HIP, p => ramp(2.6, 4.6, p[1])], [FOOL]: [THIL, p => 1 - ramp(-3.6, -2.4, p[2])], [FOOR]: [THIR, p => 1 - ramp(-3.6, -2.4, p[2])], [ARML]: [CHEST, p => ramp(2, 3.4, p[1])], [ARMR]: [CHEST, p => ramp(2, 3.4, p[1])], [TAIL]: [HIP, () => 0] };

/** n points on the rabbit: place, two bones and how they share it; which way is out, and what colour (1 white, 2 pink, 3 black, 4 the glint in his eye). */
export function coat(n, size) {
  const r = rng(5), rows = Math.ceil(n / ROW), P = new Float32Array(ROW * rows * 4), N = new Float32Array(ROW * rows * 4); let i = 0;
  const area = ([, , [a, b, c], , k]) => ((a * b) ** 1.6 / 3 + (a * c) ** 1.6 / 3 + (b * c) ** 1.6 / 3) ** (1 / 1.6) * k, sum = PARTS.reduce((s, p) => s + area(p), 0), inv = PARTS.map(p => turn([1, 0, 0], -p[3]));
  const put = (p, o, bone, tint) => { const [other, f] = BLEND[bone], w = clamp(f(p), 0, .995); P.set([p[0] * size, p[1] * size, p[2] * size, bone + other * 16 + w], i * 4); N.set([...norm(o), tint], i * 4); i++; };
  const ball = () => { for (;;) { const v = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1], l = hypot(...v); if (l < 1 && l > .1) return v.map(x => x / l); } };
  for (const s of [-1, 1]) { const share = floor(n * .012), out = norm([s * .8, .25, .62]), shine = norm([s * .15, .62, .8]), d3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; for (let k = 0; k < share && i < n; k++) { const v = ball(); if (d3(v, out) < 0) { k--; continue; } put([s * 1.0 + v[0] * .5, 6.95 + v[1] * .58, 4.72 + v[2] * .5], v, HEAD, d3(v, shine) > .93 ? 4 : 3); } }
  for (let k = 0; k < n * .005 && i < n; k++) { const v = ball(); if (v[2] < 0) { k--; continue; } put([v[0] * .3, 6.12 + v[1] * .2, 5.95 + v[2] * .16], [v[0] * .4, v[1] * .3, 1], HEAD, 2); }
  while (i < n) {
    let u = r() * sum, k = 0; while ((u -= area(PARTS[k])) > 0 && k < PARTS.length - 1) k++; const [bone, c, [a, b, d], lean] = PARTS[k], v = ball(), q = turn([1, 0, 0], lean), o = spin(q, [v[0] / a, v[1] / b, v[2] / d]), p = add(c, spin(q, [v[0] * a, v[1] * b, v[2] * d]));
    if (PARTS.some(([, m, [x, y, z]], j) => { if (j === k) return false; const l = spin(inv[j], add(p, m, -1)); return hypot(l[0] / x, l[1] / y, l[2] / z) < .9; })) continue;
    const ear = bone === EARL || bone === EARR; put(p, o, bone, ear && norm(o)[2] > .3 && abs(p[0] - c[0]) < .42 && p[1] < 11.6 ? 2 : 1);
  }
  return { P, N, rows };
}

/** The rabbit's bones at one moment of a hop. `h` is how far through it he is: he pushes off at .3 and lands at 1. `sit` is how far he has sat up,
 *  and `peer` tips and turns his head, `ear` waggles his ears. */
export function hop(h, size, at, way, { leap = 3, sit = 0, peer = [0, 0], ear = 0 } = {}) {
  const X = [1, 0, 0], stand = 1 - sit, air = clamp((h - .3) / .7), fold = (1 - ramp(.06, .3, h)) * stand, out = ramp(.16, .36, h) * (1 - ramp(.5, .8, h)) * stand, down = ramp(.62, .96, h) * stand;
  const pitch = -.36 * ramp(.14, .36, h) * stand + .66 * ramp(.42, .95, h) * stand - .30 * (h >= 1 ? 1 : 0) * stand - 1.02 * sit, curl = .34 * fold - .22 * out + .30 * sit, y = 4 * air * (1 - air) * leap * stand - .25 * fold - .1 + .15 * sit;
  const B = [], root = qmul(turn([0, 1, 0], way), turn(X, pitch)), mid = add(at, spin(turn([0, 1, 0], way), [0, (y + 3.7) * size, -1.4 * sit * size]));
  const hang = (i, parent, q) => { const p = PIVOT[i]; if (parent < 0) B[i] = { q: qmul(root, q), p: add(mid, spin(root, add(p, [0, 3.7, -1.0], -1).map(v => v * size))) }; else { const P = B[parent]; B[i] = { q: qmul(P.q, q), p: add(P.p, spin(P.q, add(p, PIVOT[parent], -1).map(v => v * size))) }; } };
  hang(HIP, -1, turn(X, -curl)); hang(CHEST, -1, turn(X, curl * .7)); hang(HEAD, CHEST, qmul(turn([0, 1, 0], peer[0]), turn(X, -pitch * .85 - curl * .7 + peer[1])));
  const flap = (-.75 - .30 * sin(h * TAU + .4)) * stand - .10 * sit; for (const [e, s] of [[EARL, 1], [EARR, -1]]) hang(e, HEAD, qmul(turn([0, 0, 1], s * (.13 + .05 * sin(h * TAU * 2) * stand) + ear * .22 * (s > 0 ? 1 : .35)), turn(X, flap + abs(ear) * .25)));
  for (const [t, f, lag] of [[THIL, FOOL, 0], [THIR, FOOR, .04]]) { const g = clamp(h - lag), k = ramp(.14, .36, g) * (1 - ramp(.52, .82, g)) * stand, r = ramp(.62, .95, g) * stand; hang(t, HIP, turn(X, 1.05 * k - .75 * r - .2 * fold + .55 * sit)); hang(f, t, turn(X, .75 * k + .45 * r + .25 * fold - pitch * (1 - k) * .4 * stand + .18 * sit)); }
  for (const [m, lag] of [[ARML, 0], [ARMR, .05]]) { const g = clamp(h + lag); hang(m, CHEST, turn(X, -1.15 * ramp(.30, .72, g) * (1 - .75 * ramp(.86, 1, g)) * stand + .75 * ramp(.04, .24, g) * (1 - ramp(.26, .48, g)) * stand - .55 * sit)); }
  hang(TAIL, HIP, turn(X, -.2 + .3 * sin(h * TAU)));
  return { p: B.flatMap(b => b.p).concat(Array(48 - B.length * 3).fill(0)), q: B.flatMap(b => b.q).concat(Array(64 - B.length * 4).fill(0)) };
}
export const pivots = size => PIVOT.flatMap(p => p.map(v => v * size)).concat(Array(48 - PIVOT.length * 3).fill(0));
