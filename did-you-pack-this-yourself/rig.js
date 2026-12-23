// 3x4 matrices (row major) and posing: every joint turns about its rest position, arms and legs can reach for a point.
export const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
export const M = {
  mul(a, b) { return [a[0] * b[0] + a[1] * b[4] + a[2] * b[8], a[0] * b[1] + a[1] * b[5] + a[2] * b[9], a[0] * b[2] + a[1] * b[6] + a[2] * b[10], a[0] * b[3] + a[1] * b[7] + a[2] * b[11] + a[3], a[4] * b[0] + a[5] * b[4] + a[6] * b[8], a[4] * b[1] + a[5] * b[5] + a[6] * b[9], a[4] * b[2] + a[5] * b[6] + a[6] * b[10], a[4] * b[3] + a[5] * b[7] + a[6] * b[11] + a[7], a[8] * b[0] + a[9] * b[4] + a[10] * b[8], a[8] * b[1] + a[9] * b[5] + a[10] * b[9], a[8] * b[2] + a[9] * b[6] + a[10] * b[10], a[8] * b[3] + a[9] * b[7] + a[10] * b[11] + a[11]]; },
  id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], t: (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z], s: (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0],
  rx: a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; }, ry: a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; }, rz: a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; },
  chain: (...m) => m.reduce((a, b) => M.mul(a, b)), p: (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[3], m[4] * v[0] + m[5] * v[1] + m[6] * v[2] + m[7], m[8] * v[0] + m[9] * v[1] + m[10] * v[2] + m[11]], d: (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[4] * v[0] + m[5] * v[1] + m[6] * v[2], m[8] * v[0] + m[9] * v[1] + m[10] * v[2]],
  inv(m) { const [a, b, c, x, d, e, f, y, g, h, i, z] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C), r = [A * k, (c * h - b * i) * k, (b * f - c * e) * k, 0, B * k, (a * i - c * g) * k, (c * d - a * f) * k, 0, C * k, (b * g - a * h) * k, (a * e - b * d) * k, 0]; r[3] = -(r[0] * x + r[1] * y + r[2] * z); r[7] = -(r[4] * x + r[5] * y + r[6] * z); r[11] = -(r[8] * x + r[9] * y + r[10] * z); return r; },
  // columns
  cols: (x, y, z, p = [0, 0, 0]) => [x[0], y[0], z[0], p[0], x[1], y[1], z[1], p[1], x[2], y[2], z[2], p[2]],
  tr3: m => [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0],
  // turn that takes +y to the direction d
  yto: d => { d = V.norm(d); let x = V.cross(d, [0, 0, 1]); if (V.len(x) < 1e-3) x = [1, 0, 0]; x = V.norm(x); return M.cols(x, d, V.cross(x, d)); },
};
export const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { let m = M.t(x, y, z); if (ry) m = M.mul(m, M.ry(ry)); if (rx) m = M.mul(m, M.rx(rx)); if (rz) m = M.mul(m, M.rz(rz)); if (s !== 1) m = M.mul(m, M.s(s)); return m; };

export class Rig {
  constructor(joints) { this.j = joints; this.n = joints.length; this.i = Object.fromEntries(joints.map((q, i) => [q.name, i])); this.W = joints.map(() => M.id()); this.out = new Float32Array(this.n * 12); }
  // pose: { root, name: [rx, ry, rz], ... }, size: { name: scale } scales a joint and what hangs on it, reach: [[arm joint, target, pole, hand turn]]
  solve(pose, reach = null, size = null) {
    const { j, W } = this; const Z = [];
    for (let i = 0; i < this.n; i++) { const q = j[i], P = q.parent, e = pose[q.name]; let R; if (P < 0) { R = M.mul(pose.root || M.id(), M.t(...q.at)); Z[i] = 1; } else { const o = V.sub(q.at, j[P].at); R = M.mul(W[P], M.t(...o)); } if (e) { if (e[1]) R = M.mul(R, M.ry(e[1])); if (e[0]) R = M.mul(R, M.rx(e[0])); if (e[2]) R = M.mul(R, M.rz(e[2])); } const s = size && size[q.name]; if (s) R = M.mul(R, M.s(s)); W[i] = R; if (reach) for (const r of reach) { const u = this.i[r[0]]; if (u + 1 === i) { this.ik(r, u); break; } if (u + 2 === i && this.hand) { const h = this.hand, w = W[i]; for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) w[k] = h[k]; this.hand = null; break; } } }
    for (let i = 0; i < this.n; i++) { const a = j[i].at, w = W[i], o = i * 12; for (let k = 0; k < 3; k++) { const r = k * 4; this.out[o + r] = w[r]; this.out[o + r + 1] = w[r + 1]; this.out[o + r + 2] = w[r + 2]; this.out[o + r + 3] = w[r + 3] - w[r] * a[0] - w[r + 1] * a[1] - w[r + 2] * a[2]; } }
    return this.out;
  }
  // two bones from joint u to a point. The knee or elbow bends towards the pole direction
  ik([name, target, pole, turn], u) {
    const { j, W } = this, s = V.len([W[u][0], W[u][4], W[u][8]]), S = [W[u][3], W[u][7], W[u][11]], up = V.sub(j[u + 1].at, j[u].at), lo = V.sub(j[u + 2].at, j[u + 1].at), a = V.len(up) * s, b = V.len(lo) * s; let T = V.sub(target, S), d = V.len(T); const D = V.norm(T), dd = clamp(d, Math.abs(a - b) * 1.02 + 1e-4, (a + b) * .999); T = V.mul(D, dd);
    const c = clamp((a * a + dd * dd - b * b) / (2 * a * dd), -1, 1), h = a * Math.sqrt(1 - c * c); let p = V.norm(V.mad(pole, D, -V.dot(pole, D))); const E = V.mad(V.mul(D, a * c), p, h), d1 = V.norm(E), d2 = V.norm(V.sub(T, E)); let n = V.cross(d1, d2); n = V.len(n) < 1e-4 ? V.norm(V.cross(d1, V.mul(p, -1))) : V.norm(n);
    const fwd = /thigh/.test(name) ? [0, 0, -1] : [0, 0, 1], r0 = V.norm(up), n0 = V.norm(V.cross(r0, fwd)), rest = M.tr3(M.cols(r0, n0, V.cross(r0, n0))), f = (dir, pos) => { const R = M.mul(M.cols(dir, n, V.cross(dir, n)), rest), m = M.mul(R, M.s(s)); m[3] = pos[0]; m[7] = pos[1]; m[11] = pos[2]; return m; };
    W[u] = f(d1, S); W[u + 1] = f(d2, V.add(S, E)); this.hand = null; if (Array.isArray(turn)) { // [where the fingers point, where the palm faces]
      const L = /L$/.test(name) ? 1 : -1, h0 = V.norm(lo), p = V.norm([L * h0[1], -L * h0[0], 0]), dir = V.norm(turn[0]), pm = V.norm(V.mad(turn[1], dir, -V.dot(turn[1], dir))), R = M.mul(M.cols(dir, pm, V.cross(dir, pm)), M.tr3(M.cols(h0, p, V.cross(h0, p)))); this.hand = M.mul(R, M.s(s)); // the forearm rolls with the palm
      const now = M.d(W[u + 1], p), a1 = V.mad(now, d2, -V.dot(now, d2)), a2 = V.mad(pm, d2, -V.dot(pm, d2)); if (V.len(a2) > .05) { const ang = Math.atan2(V.dot(V.cross(a1, a2), d2), V.dot(a1, a2)); W[u + 1] = M.mul(W[u + 1], axis(h0, ang)); }
    } else if (turn) { const k = V.norm(V.sub(j[u + 2].at, j[u + 1].at)); W[u + 1] = M.mul(W[u + 1], axis(k, turn)); } this.fixed = u + 1;
  }
}
export const axis = (k, a) => { const c = Math.cos(a), s = Math.sin(a), t = 1 - c, [x, y, z] = k; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0, t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0, t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0]; };
