// Mesh builder. Everything solid that is not a cat or a hand is put together with this.
import { add, sub, mul, cross, norm, len, TAU } from './math.js';

export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.t = null; this.col = [1, 1, 1]; this.mat = 0; this.prm = 0; this.ao = 1; this.hh = 0; this.group = 0; }
  // Frame for what follows: position, yaw, optional scale.
  at(pos, yaw = 0, s = 1) { const c = Math.cos(yaw) * s, d = Math.sin(yaw) * s; this.t = { pos, c, d, s }; return this; }
  P(v) { const t = this.t; return t ? [t.pos[0] + v[0] * t.c + v[2] * t.d, t.pos[1] + v[1] * t.s, t.pos[2] - v[0] * t.d + v[2] * t.c] : v; }
  N(v) { const t = this.t; return t ? [(v[0] * t.c + v[2] * t.d) / t.s, v[1], (-v[0] * t.d + v[2] * t.c) / t.s] : v; }
  // Paint for what follows. prm is a per-material parameter 0..1.
  use(col, mat = 0, prm = 0) { this.col = col; this.mat = mat; this.prm = prm; return this; }
  v(p, n, ao = this.ao, hh = this.hh) {
    const q = this.P(p), m = this.N(n), c = this.col;
    this.p.push(q[0], q[1], q[2]); this.n.push(m[0] * 127, m[1] * 127, m[2] * 127, 0);
    this.c.push(c[0] * 255, c[1] * 255, c[2] * 255, ao * 255); this.m.push(this.mat, this.prm * 255, hh * 255, this.group);
    return this.p.length / 3 - 1;
  }
  quad(a, b, c, d, ao = [1, 1, 1, 1]) {
    const n = norm(cross(sub(b, a), sub(d, a))), k = ao.map ? ao : [ao, ao, ao, ao];
    const i = this.v(a, n, k[0] * this.ao); this.v(b, n, k[1] * this.ao); this.v(c, n, k[2] * this.ao); this.v(d, n, k[3] * this.ao);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  tri(a, b, c, ao = 1) { const n = norm(cross(sub(b, a), sub(c, a))); const i = this.v(a, n, ao * this.ao); this.v(b, n, ao * this.ao); this.v(c, n, ao * this.ao); this.i.push(i, i + 1, i + 2); return this; }
  // Axis-aligned box, centre and full size. aoB darkens the bottom edge.
  box(x, y, z, sx, sy, sz, aoB = 1) {
    const a = x - sx / 2, b = x + sx / 2, c = y - sy / 2, d = y + sy / 2, e = z - sz / 2, f = z + sz / 2, k = [aoB, aoB, 1, 1];
    this.quad([a, c, f], [b, c, f], [b, d, f], [a, d, f], k); this.quad([b, c, e], [a, c, e], [a, d, e], [b, d, e], k);
    this.quad([b, c, f], [b, c, e], [b, d, e], [b, d, f], k); this.quad([a, c, e], [a, c, f], [a, d, f], [a, d, e], k);
    this.quad([a, d, f], [b, d, f], [b, d, e], [a, d, e]); this.quad([a, c, e], [b, c, e], [b, c, f], [a, c, f], aoB);
    return this;
  }
  // Box with rounded edges, for things seen up close.
  rbox(x, y, z, sx, sy, sz, r, seg = 3) {
    const h = [sx / 2 - r, sy / 2 - r, sz / 2 - r], N = seg * 2 + 2;
    const face = (ax, u, v, s) => {
      const base = this.p.length / 3;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const ang = k => k <= seg ? -TAU / 8 + k / seg * TAU / 8 : (k - seg - 1) / seg * TAU / 8;
        const sg = k => k <= seg ? -1 : 1;
        const d = [0, 0, 0]; d[ax] = s; d[u] = Math.tan(ang(i)); d[v] = Math.tan(ang(j)); const n = norm(d);
        const q = [n[0] * r, n[1] * r, n[2] * r]; q[ax] += h[ax] * s; q[u] += h[u] * sg(i); q[v] += h[v] * sg(j);
        this.v([x + q[0], y + q[1], z + q[2]], n);
      }
      for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = base + j * N + i; s > 0 ? this.i.push(a, a + 1, a + N + 1, a, a + N + 1, a + N) : this.i.push(a, a + N + 1, a + 1, a, a + N, a + N + 1); }
    };
    face(0, 1, 2, 1); face(0, 1, 2, -1); face(1, 2, 0, 1); face(1, 2, 0, -1); face(2, 0, 1, 1); face(2, 0, 1, -1);
    return this;
  }
  // Smooth sheet over fn(u, v) -> position. Normals from differences. hh(u, v) is the sinkable snow depth.
  sheet(fn, nu, nv, { wrapU = false, flip = false, ao = null, hh = null, col = null } = {}) {
    const base = this.p.length / 3, e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = fn(u, v);
      const u0 = wrapU ? u - e : Math.max(0, u - e), u1 = wrapU ? u + e : Math.min(1, u + e), v0 = Math.max(0, v - e), v1 = Math.min(1, v + e);
      let n = cross(sub(fn(u1, v), fn(u0, v)), sub(fn(u, v1), fn(u, v0)));
      if (len(n) < 1e-12) n = [0, 1, 0]; n = norm(n); if (flip) n = mul(n, -1);
      if (col) this.col = col(u, v);
      this.v(p, n, ao ? ao(u, v) : this.ao, hh ? hh(u, v) : this.hh);
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * w + i; flip ? this.i.push(a, a + w + 1, a + 1, a, a + w, a + w + 1) : this.i.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); }
    return this;
  }
  // Surface of revolution about y through (x, z). prof: [[r, y], ...] bottom to top.
  lathe(x, y, z, prof, seg = 16, { ao = null } = {}) {
    const n = prof.length - 1, base = this.p.length / 3;
    for (let j = 0; j <= n; j++) {
      const a = prof[Math.max(0, j - 1)], b = prof[Math.min(n, j + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1;
      for (let i = 0; i <= seg; i++) { const t = i / seg * TAU, c = Math.cos(t), s = Math.sin(t); this.v([x + prof[j][0] * c, y + prof[j][1], z + prof[j][0] * s], [c * dy / l, -dr / l, s * dy / l], ao ? ao(j / n) : this.ao); }
    }
    const w = seg + 1;
    for (let j = 0; j < n; j++) for (let i = 0; i < seg; i++) { const a = base + j * w + i; this.i.push(a, a + w + 1, a + 1, a, a + w, a + w + 1); }
    return this;
  }
  ball(x, y, z, r, seg = 12, sy = 1) { const p = []; const n = Math.max(4, seg >> 1); for (let k = 0; k <= n; k++) { const t = -TAU / 4 + k / n * TAU / 2; p.push([Math.cos(t) * r, Math.sin(t) * r * sy]); } return this.lathe(x, y, z, p, seg); }
  // Tube through points. r may be a function of 0..1.
  tube(pts, r, seg = 8, cap = true) {
    const base = this.p.length / 3, n = pts.length - 1, R = typeof r === 'function' ? r : () => r; let u = null;
    for (let j = 0; j <= n; j++) {
      const d = norm(sub(pts[Math.min(n, j + 1)], pts[Math.max(0, j - 1)]));
      if (!u) u = norm(cross(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])); else u = norm(sub(u, mul(d, u[0] * d[0] + u[1] * d[1] + u[2] * d[2])));
      const w = cross(d, u), rr = R(j / n);
      for (let i = 0; i <= seg; i++) { const t = i / seg * TAU, m = add(mul(u, Math.cos(t)), mul(w, Math.sin(t))); this.v(add(pts[j], mul(m, rr)), m); }
    }
    const w = seg + 1;
    for (let j = 0; j < n; j++) for (let i = 0; i < seg; i++) { const a = base + j * w + i; this.i.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); }
    if (cap) for (const [j, s] of [[0, -1], [n, 1]]) { const d = mul(norm(sub(pts[Math.min(n, j + 1)], pts[Math.max(0, j - 1)])), s), c = this.v(pts[j], d); for (let i = 0; i < seg; i++) { const a = base + j * w + i; s > 0 ? this.i.push(c, a, a + 1) : this.i.push(c, a + 1, a); } }
    return this;
  }
  done() {
    return { attrs: { aPos: [new Float32Array(this.p), 3], aNor: [new Int8Array(this.n), 4, true], aCol: [new Uint8Array(this.c.map(v => v < 0 ? 0 : v > 255 ? 255 : v)), 4, true], aMat: [new Uint8Array(this.m), 4] }, index: new Uint32Array(this.i), tris: this.i.length / 3 };
  }
}
