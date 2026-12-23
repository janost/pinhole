// The runners: one smooth body, thirteen bones, and a dozen ways to get away.
import { TAU, PI, min, max, abs, floor, ceil, sin, cos, exp, sqrt, hypot, clamp, mix, mod, ramp } from './gl.js';

// Joints of the body at rest, arms half lowered. +y is up and it faces +z.
const J = { pelvis: [0, .93, 0], chest: [0, 1.12, 0], neck: [0, 1.47, -.005], head: [0, 1.655, .012], shoulder: [.165, 1.40, -.005], elbow: [.365, 1.20, -.005], wrist: [.555, 1.01, 0], hand: [.615, .95, .005], hip: [.092, .90, 0], knee: [.12, .50, .012], ankle: [.135, .085, -.02], toe: [.15, .035, .16], heel: [.133, .04, -.055] };
const side = (p, s) => [p[0] * s, p[1], p[2]], BONES = 13;
export const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11];
const PIVOT = [J.pelvis, J.chest, J.neck, ...[1, -1].flatMap(s => [side(J.shoulder, s), side(J.elbow, s)]), ...[1, -1].flatMap(s => [side(J.hip, s), side(J.knee, s), side(J.ankle, s)])];
const TIP = [J.chest, J.neck, [0, 1.8, .01], ...[1, -1].flatMap(s => [side(J.elbow, s), side(J.hand, s)]), ...[1, -1].flatMap(s => [side(J.knee, s), side(J.ankle, s), side(J.toe, s)])];

/* ---- the skin: a soft union of round cones, turned into triangles ---- */
const cone = (p, a, b, r0, r1) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2])); return hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t) - mix(r0, r1, t); };
const ball = (p, c, r) => { const q = [(p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]], k = hypot(...q), g = hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]); return k * (k - 1) / (g || 1e-6); };
const join = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
function skin(p) {
  const x = [abs(p[0]), p[1], p[2]];
  let d = ball(p, [0, .96, -.012], [.145, .13, .112]); d = join(d, ball(p, [0, 1.12, 0], [.115, .15, .085]), .1); d = join(d, ball(p, [0, 1.31, 0], [.165, .15, .105]), .08);
  d = join(d, cone(x, [.05, 1.41, -.008], [.16, 1.395, -.008], .062, .056), .07); d = join(d, cone(p, [0, 1.4, -.01], [0, 1.56, 0], .05, .045), .05); d = join(d, ball(p, J.head, [.105, .135, .122]), .035);
  let arm = cone(x, J.shoulder, J.elbow, .054, .038); arm = join(arm, cone(x, J.elbow, J.wrist, .039, .028), .03); arm = join(arm, ball(x, [.6, .965, .005], [.052, .056, .032]), .04); arm = join(arm, cone(x, [.57, .985, .02], [.6, .955, .065], .017, .014), .025);
  let leg = cone(x, J.hip, J.knee, .088, .052); leg = join(leg, cone(x, [.122, .42, -.012], J.ankle, .054, .033), .05); leg = join(leg, cone(x, J.heel, J.toe, .038, .036), .045);
  return join(join(d, arm, .06), leg, .06);
}
/** Surface nets: one corner in every cell the skin passes through, joined up across the edges it cuts. */
function net(cell) {
  const lo = [-.72, -.03, -.2], n = [ceil(1.44 / cell), ceil(1.86 / cell), ceil(.48 / cell)], D = new Float32Array((n[0] + 1) * (n[1] + 1) * (n[2] + 1)), at = (i, j, k) => (k * (n[1] + 1) + j) * (n[0] + 1) + i;
  const pos = (i, j, k) => [lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell]; // measured in blocks of 4 first: a block far from the skin needs no closer look
  for (let c = 0; c <= n[2]; c += 4) for (let b = 0; b <= n[1]; b += 4) for (let a = 0; a <= n[0]; a += 4) { const mid = skin(pos(a + 1.5, b + 1.5, c + 1.5)), far = abs(mid) > cell * 4.6; for (let k = c; k < min(c + 4, n[2] + 1); k++) for (let j = b; j < min(b + 4, n[1] + 1); j++) for (let i = a; i < min(a + 4, n[0] + 1); i++) D[at(i, j, k)] = far ? mid : skin(pos(i, j, k)); }
  const V = [], id = new Map(), F = [];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    let inside = 0; for (let a = 0; a < 8; a++) if (D[((k + (a >> 2)) * (n[1] + 1) + j + (a >> 1 & 1)) * (n[0] + 1) + i + (a & 1)] < 0) inside++; if (!inside || inside === 8) continue;
    let s = [0, 0, 0], c = 0; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) { const A = [i + (a & 1), j + (a >> 1 & 1), k + (a >> 2)], e = a | b, B = [i + (e & 1), j + (e >> 1 & 1), k + (e >> 2)], u = D[at(...A)], v = D[at(...B)]; if (u < 0 !== v < 0) { const t = u / (u - v); s = s.map((x, m) => x + A[m] + (B[m] - A[m]) * t); c++; } }
    if (c) { let p = pos(...s.map(x => x / c)); for (let r = 0; r < 2; r++) { const g = grad(p), d = skin(p); p = p.map((x, m) => x - g[m] * d * .9); } id.set(at(i, j, k), V.push(p) - 1); }
  }
  for (let k = 1; k < n[2]; k++) for (let j = 1; j < n[1]; j++) for (let i = 1; i < n[0]; i++) if (abs(D[at(i, j, k)]) < cell * 1.5) [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((e, m) => {
    const u = D[at(i, j, k)], v = D[at(i + e[0], j + e[1], k + e[2])]; if (u < 0 === v < 0) return; const o = [[[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]], [[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0]], [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]][m].map(q => id.get(at(i - q[0], j - q[1], k - q[2])));
    if (o.some(x => x == null)) return; u < 0 ? F.push(o[0], o[1], o[2], o[0], o[2], o[3]) : F.push(o[0], o[2], o[1], o[0], o[3], o[2]);
  });
  return { V, F, N: V.map(grad) };
}
function grad(p) { const e = .004, g = [0, 1, 2].map(m => { const a = [...p], b = [...p]; a[m] += e; b[m] -= e; return skin(a) - skin(b); }), l = hypot(...g) || 1; return g.map(x => x / l); }
/** The cheap body for the far distance: tubes, four sides to a limb. */
function tubes() {
  const V = [], N = [], F = [], tube = (pts, sides) => { const o = V.length; pts.forEach(([c, rx, rz], i) => { const a = pts[max(0, i - 1)][0], b = pts[min(pts.length - 1, i + 1)][0], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d), t = d.map(x => x / l), u = abs(t[2]) > .8 ? [1, 0, 0] : [0, 0, 1], x = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], xl = hypot(...x), X = x.map(k => k / xl), Z = [X[1] * t[2] - X[2] * t[1], X[2] * t[0] - X[0] * t[2], X[0] * t[1] - X[1] * t[0]];
    for (let s = 0; s < sides; s++) { const q = s / sides * TAU + PI / sides, n = [0, 1, 2].map(m => X[m] * cos(q) + Z[m] * sin(q)); V.push([0, 1, 2].map(m => c[m] + X[m] * cos(q) * rx + Z[m] * sin(q) * rz)); N.push(n); } });
    for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < sides; s++) { const a = o + i * sides + s, b = o + i * sides + (s + 1) % sides; F.push(a, a + sides, b, b, a + sides, b + sides); } };
  tube([[[0, .84, 0], .06, .05], [[0, .95, 0], .15, .12], [[0, 1.12, 0], .125, .095], [[0, 1.33, 0], .18, .115], [[0, 1.46, 0], .06, .055], [[0, 1.55, 0], .07, .07], [[0, 1.65, .01], .125, .135], [[0, 1.79, .01], .04, .04]], 6);
  for (const s of [1, -1]) { tube([[side(J.shoulder, s), .06, .06], [side(J.elbow, s), .046, .046], [side(J.wrist, s), .035, .035], [side([.6, .965, 0], s), .06, .045], [side([.65, .915, 0], s), .02, .02]], 4); tube([[side(J.hip, s), .1, .1], [side(J.knee, s), .062, .062], [side([.13, .3, -.02], s), .06, .06], [side(J.ankle, s), .042, .042]], 4); tube([[side(J.heel, s), .045, .05], [side(J.toe, s), .05, .035]], 4); }
  return { V, N, F };
}
/** Ties every corner to the two bones nearest to it. */
function rig({ V, N, F }) {
  const out = new Float32Array(V.length * 9); V.forEach((p, i) => {
    const w = PIVOT.map((a, b) => { const left = (b === 3 || b === 4 || b >= 7 && b < 10), right = (b === 5 || b === 6 || b >= 10); if (left && p[0] < 0 || right && p[0] > 0) return 0; const d = max(0, cone(p, a, TIP[b], 0, 0) - [.1, .12, .1, .05, .035, .05, .035, .08, .045, .035, .08, .045, .035][b]); return exp(-d / .018) + 1e-9; });
    // legs begin below the hips, arms outside the shoulders
    for (const b of [7, 10]) w[b] *= ramp(1.0, .86, p[1]); for (const b of [3, 5]) w[b] *= ramp(.10, .19, abs(p[0])); w[0] *= ramp(.74, .88, p[1]); w[1] *= ramp(1.0, 1.16, p[1]) * ramp(.24, .15, abs(p[0])); w[2] *= ramp(1.45, 1.53, p[1]);
    for (const b of [9, 12]) w[b] *= ramp(.15, .07, p[1] - max(0, p[2]) * .4); for (const b of [8, 11]) w[b] *= ramp(.56, .46, p[1]); for (const b of [7, 10]) w[b] *= ramp(.44, .54, p[1]);
    for (const [u, l] of [[3, 4], [5, 6]]) { const t = ramp(.33, .40, abs(p[0])); w[l] *= t; if (abs(p[0]) > .22) w[u] *= 1 - t; }
    const o = w.map((x, b) => [x, b]).sort((a, b) => b[0] - a[0]), s = o[0][0] + o[1][0] || 1; out.set([...p, ...N[i], o[0][1], o[1][1], o[0][0] / s], i * 9);
  }); return { verts: out, index: F };
}
export const bodies = () => [rig(net(.03)), rig(net(.05)), rig(tubes())];

/* ---- the moves ---- */
const R = PI / 180;
/** Reads a loop of [phase, value] keys with a smooth curve. */
const key = (t, k) => { t = mod(t, 1); const n = k.length; let i = 0; while (i < n - 1 && k[i + 1][0] <= t) i++; const g = j => [k[mod(j, n)][0] + floor(j / n), k[mod(j, n)][1]], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)], h = c[0] - b[0], u = (t - b[0]) / h, m0 = (c[1] - a[1]) / (c[0] - a[0]) * h, m1 = (d[1] - b[1]) / (d[0] - b[0]) * h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * b[1] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * c[1] + (u3 - u2) * m1; };
const wave = (t, a = 0) => sin(TAU * (t + a));
const HIP = [[0, 38], [.14, 18], [.34, -24], [.46, -18], [.6, 28], [.76, 62], [.88, 56]], KNEE = [[0, 18], [.12, 42], [.33, 14], [.46, 62], [.6, 112], [.76, 88], [.9, 34]], FOOT = [[0, 6], [.12, -16], [.33, 34], [.5, 26], [.72, 0], [.9, -6]];
const air = t => { t = mod(t, .5); return t > .33 ? sin(PI * (t - .33) / .17) : 0; };
// A pose gives angles in degrees. l(t, s) is a leg: [hip, out, turn, knee, foot]. a(t, s) is an arm: [forward, out, turn, elbow]. s is 1 on the left and -1 on the right.
const legs = (h = 1, k = 1, lift = 0) => t => [key(t, HIP) * h + lift, 2, 0, key(t, KNEE) * k, key(t, FOOT)];
export const MOVES = {
  sprint: { l: legs(1.12, 1.08), a: (t, s) => [-46 * wave(t, .2) + 2, 9, 0, 96 - 18 * wave(t, .2)], lean: 13, hop: .13, twist: 11, speed: 6.2 },
  jog: { l: legs(.72, .85), a: (t, s) => [-26 * wave(t, .2) - 4, 14, -18, 84], lean: 5, hop: .07, twist: 8, speed: 4.2 },
  panic: { l: legs(.95, 1.1), a: (t, s) => [18 * wave(t * 2, s * .13), 150 + 22 * wave(t * 2, .3 * s), 0, 28 + 30 * wave(t * 2, .1 + .2 * s)], lean: -4, hop: .1, twist: 6, nod: -14, speed: 5.4 },
  skip: { l: t => [key(t, [[0, 24], [.2, 0], [.4, -26], [.55, 10], [.7, 86], [.86, 70]]), 3, 0, key(t, [[0, 8], [.2, 14], [.4, 12], [.55, 70], [.7, 96], [.86, 60]]), key(t, [[0, 0], [.4, 48], [.7, 36]])], a: (t, s) => [-62 * wave(t, .2), 18, 0, 22], lean: -3, hop: .3, twist: 14, speed: 4 },
  leap: { l: (t, s) => s > 0 ? [key(t, [[0, 30], [.15, 0], [.3, -30], [.5, -74], [.7, -60], [.85, 20]]), 4, 0, key(t, [[0, 20], [.15, 34], [.3, 8], [.5, 6], [.7, 14], [.85, 70]]), key(t, [[0, 0], [.3, 50], [.5, 56], [.85, 10]])] : [key(t, [[0, -20], [.12, 40], [.3, 88], [.5, 82], [.72, 44], [.88, 4]]), 4, 0, key(t, [[0, 60], [.12, 90], [.3, 30], [.5, 4], [.72, 22], [.88, 24]]), key(t, [[0, 20], [.3, 30], [.5, 50], [.72, 0]])], a: (t, s) => [s > 0 ? 40 + 40 * wave(t, -.25) : 0, s > 0 ? 40 : 95 + 25 * wave(t, -.2), 0, 14], lean: 0, hop: .0, big: .95, twist: 8, nod: -10, speed: 7 },
  arrow: { l: legs(1, 1.15), a: (t, s) => [-62 + 5 * wave(t * 2), 22, 0, 6], lean: 34, hop: .06, twist: 4, nod: -26, speed: 7 },
  wheel: { l: (t, s) => [0, 38, 0, 2, 40], a: (t, s) => [0, 158, 0, 4], lean: 0, hop: 0, roll: 1, twist: 0, speed: 5.6 },
  prance: { l: t => [key(t, [[0, 10], [.3, -8], [.5, 40], [.7, 98], [.88, 60]]), 6, 10, key(t, [[0, 4], [.3, 4], [.5, 80], [.7, 118], [.88, 40]]), key(t, [[0, 30], [.3, 20], [.7, 60]])], a: (t, s) => [58 + 14 * wave(t, .2), 28, 40, 100 + 24 * wave(t, .1)], lean: -9, hop: .12, twist: 5, speed: 4.4 },
  tumble: { l: (t, s) => [30 + 60 * wave(t, .25 * s), 24 + 12 * wave(t, .1), 0, 60 + 46 * wave(t * 2, .2 * s), 30], a: (t, s) => [60 * wave(t, .3 * s + .1), 105 + 45 * wave(t, .25 * s), 0, 34 + 30 * wave(t * 2, .2 * s)], lean: 10, float: 1, twist: 16, speed: 5 },
  stand: { l: (t, s) => [2, 4, 8, 4, 0], a: (t, s) => [4 + 3 * wave(t), 12, 0, 14], lean: 0, hop: 0, twist: 0, look: 1, speed: 0 },
  dive: { l: (t, s) => [-16 + 4 * wave(t * 2, .25 * s), 9, 0, 14, 60], a: (t, s) => [40, 150, 0, 6], lean: 64, float: 1, twist: 0, nod: -30, speed: 5 },
  stride: { l: t => [key(t, [[0, 34], [.25, 6], [.5, -24], [.62, -6], [.78, 48], [.9, 46]]), 2, 0, key(t, [[0, 6], [.12, 20], [.3, 8], [.5, 28], [.65, 72], [.82, 44]]), key(t, [[0, -10], [.12, 6], [.4, -10], [.54, 34], [.75, 0]])], a: (t, s) => [-34 * wave(t, .25), 10, 0, 24 - 12 * wave(t, .25)], lean: 5, hop: 0, twist: 10, speed: 3 },
};
export const NAMES = Object.keys(MOVES), FRAMES = 32;

const mul = (A, B) => { const o = new Array(12); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = A[r * 4] * B[c] + A[r * 4 + 1] * B[4 + c] + A[r * 4 + 2] * B[8 + c] + (c === 3 ? A[r * 4 + 3] : 0); return o; };
const rx = a => { const c = cos(a), s = sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; }, ry = a => { const c = cos(a), s = sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; }, rz = a => { const c = cos(a), s = sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };
const move = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z], put = (M, p) => [0, 1, 2].map(r => M[r * 4] * p[0] + M[r * 4 + 1] * p[1] + M[r * 4 + 2] * p[2] + M[r * 4 + 3]);
const about = (r, p) => mul(mul(move(...p), r), move(-p[0], -p[1], -p[2]));
/** The bones of a move at phase t, as thirteen 3 x 4 matrices that carry the body at rest into the pose. */
export function pose(m, t) {
  const tw = (m.twist || 0) * R * wave(t, .2), local = new Array(BONES).fill(null);
  local[0] = mul(ry(-tw * .6), rx((m.lean || 0) * .55 * R)); local[1] = mul(ry(tw * 1.5), rx((m.lean || 0) * .45 * R)); local[2] = mul(ry(-tw * .9 + (m.look ? 62 * R * key(t, [[0, 0], [.12, 0], [.2, 1], [.4, 1], [.5, -1], [.75, -1], [.86, 0]]) : 0)), rx(((m.nod || 0) - (m.lean || 0) * .55 + 3 * wave(t * 2)) * R));
  [[1, 3, 7, 0], [-1, 5, 10, .5]].forEach(([s, A, L, o]) => {
    const [f, out, turn, el] = m.a(t + (m.float || m.look ? 0 : o), s), hang = rz(s * -45 * R); local[A] = mul(mul(mul(rz(s * out * R), rx(-f * R)), ry(-s * turn * R)), hang); local[A + 1] = mul(mul(rz(s * 45 * R), rx(-el * R)), rz(s * -45 * R));
    const [h, lo, lt, k, a] = m.l(t + (m.float || m.look || m.big ? 0 : o), s); local[L] = mul(mul(rz(s * lo * R), rx(-h * R)), ry(s * lt * R)); local[L + 1] = rx(k * R); local[L + 2] = rx(a * R);
  });
  const M = []; for (let b = 0; b < BONES; b++) { const l = about(local[b], PIVOT[b]); M[b] = PARENT[b] < 0 ? l : mul(M[PARENT[b]], l); }
  let G = null; if (m.roll) G = about(rz(-TAU * t), [0, .98, 0]);
  let low = 9; for (const [b, p, r] of [[9, J.toe, .035], [9, J.heel, .038], [12, side(J.toe, -1), .035], [12, side(J.heel, -1), .038], ...(m.roll ? [[4, J.hand, .05], [6, side(J.hand, -1), .05]] : [])]) low = min(low, put(G ? mul(G, M[b]) : M[b], p)[1] - r);
  const up = m.float ? 0 : -low + (m.hop || 0) * air(t) + (m.big ? m.big * max(0, sin(PI * clamp((mod(t, 1) - .22) / .56))) : 0), T = move(0, up, 0); return M.map(x => mul(T, G ? mul(G, x) : x));
}
/** Every frame of every move as a picture: 39 texels wide, one row to a frame. */
export function reel() {
  const d = new Float32Array(39 * FRAMES * NAMES.length * 4); NAMES.forEach((n, g) => { for (let f = 0; f < FRAMES; f++) pose(MOVES[n], f / FRAMES).forEach((m, b) => d.set(m, ((g * FRAMES + f) * 39 + b * 3) * 4)); });
  return { data: d, w: 39, h: FRAMES * NAMES.length };
}
