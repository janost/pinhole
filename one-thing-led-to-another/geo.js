// A small modelling kit. Vertices are position 3, normal 3, colour 3, material 1.
// Materials: 0 plain, 1 wall with windows, 2 lit, 3 glazed, 4 leaves, 5 glass.
export function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const lin = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
export const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(c => lin(c / 255));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export class Geo {
  constructor() { this.v = []; this.i = []; this.m = p => p; this.n = p => p; }
  // Everything added inside fn is moved: yaw about y, then roll about z, then offset.
  at(x, y, z, fn, { yaw = 0, roll = 0, pitch = 0, s = 1 } = {}) {
    const [m0, n0] = [this.m, this.n], [cy, sy, cr, sr, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(roll), Math.sin(roll), Math.cos(pitch), Math.sin(pitch)];
    const r = ([a, b, c]) => { [a, b] = [a * cr - b * sr, a * sr + b * cr]; [b, c] = [b * cp - c * sp, b * sp + c * cp]; return [a * cy + c * sy, b, -a * sy + c * cy]; };
    this.m = p => { const q = r(p); return m0([q[0] * s + x, q[1] * s + y, q[2] * s + z]); }; this.n = p => n0(r(p));
    fn(this); this.m = m0; this.n = n0; return this;
  }
  vert(p, n, c, mat) { const q = this.m(p), k = this.n(n); this.v.push(q[0], q[1], q[2], k[0], k[1], k[2], c[0], c[1], c[2], mat); return this.v.length / 10 - 1; }
  tri(a, b, c, col, mat = 0) { const n = nrm(crs(sub(b, a), sub(c, a))); this.i.push(this.vert(a, n, col, mat), this.vert(b, n, col, mat), this.vert(c, n, col, mat)); }
  quad(a, b, c, d, col, mat = 0) { const n = nrm(crs(sub(c, a), sub(d, b))), k = [a, b, c, d].map(p => this.vert(p, n, col, mat)); this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); }
  // y is the bottom of the box
  box(x, y, z, w, h, d, col, mat = 0) {
    const [a, b, c, e, f, g] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
    this.quad([a, c, g], [b, c, g], [b, e, g], [a, e, g], col, mat); this.quad([b, c, f], [a, c, f], [a, e, f], [b, e, f], col, mat);
    this.quad([b, c, g], [b, c, f], [b, e, f], [b, e, g], col, mat); this.quad([a, c, f], [a, c, g], [a, e, g], [a, e, f], col, mat);
    this.quad([a, e, g], [b, e, g], [b, e, f], [a, e, f], col, mat === 1 ? 0 : mat); return this;
  }
  gable(x, y, z, w, h, d, col, wall, over = 0) { // ridge along x
    const a = x - w / 2, b = x + w / 2, f = z - d / 2, g = z + d / 2, o = over, k = o * h / (d / 2);
    this.quad([a, y - k, g + o], [b, y - k, g + o], [b, y + h, z], [a, y + h, z], col); this.quad([b, y - k, f - o], [a, y - k, f - o], [a, y + h, z], [b, y + h, z], col);
    this.tri([b, y, g], [b, y, f], [b, y + h, z], wall); this.tri([a, y, f], [a, y, g], [a, y + h, z], wall); return this;
  }
  // profile: [[radius, y, colour?, material?], ...]
  lathe(p, seg, col, mat = 0, wob = null) {
    const base = [], N = p.length;
    for (let i = 0; i < N; i++) {
      const a = p[Math.max(i - 1, 0)], b = p[Math.min(i + 1, N - 1)], t = nrm([b[1] - a[1], a[0] - b[0], 0]), row = [];
      for (let j = 0; j <= seg; j++) { const th = j / seg * Math.PI * 2, c = Math.cos(th), s = Math.sin(th), k = wob ? wob(th, i / (N - 1)) : 1; row.push(this.vert([p[i][0] * c * k, p[i][1], p[i][0] * s * k], [t[0] * c, t[1], t[0] * s], p[i][2] ?? col, p[i][3] ?? mat)); }
      base.push(row);
    }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < seg; j++) { const [a, b, c, d] = [base[i][j], base[i][j + 1], base[i + 1][j + 1], base[i + 1][j]]; this.i.push(a, c, b, a, d, c); }
    return this;
  }
  tube(pts, r, col, mat = 0, sides = 6) {
    const rows = []; let up = [.13, .97, .21];
    pts.forEach((p, i) => {
      const t = nrm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])), a = nrm(crs(t, up)), b = crs(a, t), rr = typeof r === 'function' ? r(i / (pts.length - 1)) : r; up = b;
      const row = []; for (let j = 0; j <= sides; j++) { const th = j / sides * Math.PI * 2, n = add([a[0] * Math.cos(th), a[1] * Math.cos(th), a[2] * Math.cos(th)], b, Math.sin(th)); row.push(this.vert(add(p, n, rr), n, col, mat)); } rows.push(row);
    });
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < sides; j++) this.i.push(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i][j], rows[i + 1][j + 1], rows[i + 1][j]);
    return this;
  }
  ball(x, y, z, rx, ry, rz, col, mat = 0, seg = 10) { const p = []; for (let i = 0; i <= seg / 2 + 1; i++) { const a = -Math.PI / 2 + Math.PI * i / (seg / 2 + 1); p.push([Math.cos(a), Math.sin(a)]); } const [m0, n0] = [this.m, this.n]; this.m = q => m0([q[0] * rx + x, q[1] * ry + y, q[2] * rz + z]); this.n = q => n0(nrm([q[0] / rx, q[1] / ry, q[2] / rz])); this.lathe(p, seg, col, mat); this.m = m0; this.n = n0; return this; }
  done() { return { v: new Float32Array(this.v), i: new Uint32Array(this.i), n: this.i.length }; }
}

// The domino itself: height 1, bevelled all round.
export function domino(W, T) {
  const r = .017, v = [], idx = [], e = [T / 2 - r, .5 - r, W / 2 - r], S = 4;
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const b = (ax + 1) % 3, c = (ax + 2) % 3, start = v.length / 6, steps = []; // each face runs out over half the bevel
    for (let i = 0; i <= S; i++) steps.push([-1, -Math.PI / 4 * (1 - i / S)]); for (let i = 0; i <= S; i++) steps.push([1, Math.PI / 4 * i / S]);
    const L = steps.length;
    for (const [sb, ab] of steps) for (const [sc, ac] of steps) { const n = [0, 0, 0]; n[ax] = s; n[b] = Math.tan(ab); n[c] = Math.tan(ac); const l = Math.hypot(...n), q = n.map(k => k / l), p = [0, 0, 0]; p[ax] = s * e[ax] + q[ax] * r; p[b] = sb * e[b] + q[b] * r; p[c] = sc * e[c] + q[c] * r; v.push(...p, ...q); }
    for (let i = 0; i < L - 1; i++) for (let j = 0; j < L - 1; j++) { const a = start + i * L + j, d = [a, a + L, a + L + 1, a + 1]; if (s > 0) idx.push(d[0], d[1], d[2], d[0], d[2], d[3]); else idx.push(d[0], d[2], d[1], d[0], d[3], d[2]); }
  }
  return { v: new Float32Array(v), i: new Uint32Array(idx), n: idx.length };
}
