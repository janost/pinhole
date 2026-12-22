// Meshes. Everything is generated; there are no model files.
const TAU = Math.PI * 2;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];

class Mesh {
  constructor() { this.v = []; this.i = []; }
  get count() { return this.v.length; }
  push(p, n, a, b) { this.v.push([...p, ...n, a, b]); return this.v.length - 1; }
  // Stitch a (rows x cols) grid of vertices already pushed from `base`.
  grid(base, rows, cols) {
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const a = base + r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      this.i.push(a, d, b, b, d, e);
    }
  }
  add(m) { const b = this.count; this.v.push(...m.v); for (const k of m.i) this.i.push(k + b); return this; }
  done() { return { v: new Float32Array(this.v.flat()), i: new Uint32Array(this.i) }; }
}

// Tuning fork of height 1 standing at the origin, tines in the xy plane.
export function fork(lod) {
  const m = new Mesh();
  const seg = [[7, 7, 6], [3, 3, 2], [1, 2, 1]][lod];
  const g = 0.052, yc = 0.40, hw = 0.0205, hd = 0.027;
  const path = [];
  for (let k = 0; k <= seg[0]; k++) path.push([g, 1 - (1 - yc) * k / seg[0]]);
  for (let k = 1; k < seg[1] * 2; k++) { const a = Math.PI * k / (seg[1] * 2); path.push([g * Math.cos(a), yc - g * 1.15 * Math.sin(a)]); }
  for (let k = 0; k <= seg[0]; k++) path.push([-g, yc + (1 - yc) * k / seg[0]]);
  const c = 0.30;
  const ring = lod < 2
    ? [[1, 1 - c], [1 - c, 1], [c - 1, 1], [-1, 1 - c], [-1, c - 1], [c - 1, -1], [1 - c, -1], [1, c - 1]]
    : [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const R = ring.length, base = m.count;
  path.forEach((p, k) => {
    const a = path[Math.max(0, k - 1)], b = path[Math.min(path.length - 1, k + 1)];
    let t = [b[0] - a[0], b[1] - a[1]]; const l = Math.hypot(...t); t = [t[0] / l, t[1] / l];
    const n = [-t[1], t[0]];
    for (let j = 0; j <= R; j++) {
      const [u, w] = ring[j % R];
      const nn = lod < 2 ? norm([n[0] * Math.sign(u) * Math.pow(Math.abs(u), 5), n[1] * Math.sign(u) * Math.pow(Math.abs(u), 5), Math.sign(w) * Math.pow(Math.abs(w), 5)]) : norm([n[0] * u, n[1] * u, w]);
      m.push([p[0] + n[0] * u * hw, p[1] + n[1] * u * hw, w * hd], nn, Math.sign(p[0]), 0);
    }
  });
  m.grid(base, path.length, R + 1);
  for (const end of [0, path.length - 1]) {       // flat caps on the tine tips
    const p = path[end], cc = m.push([p[0], p[1] + .004, 0], [0, 1, 0], Math.sign(p[0]), 0);
    const st = m.count;
    for (let j = 0; j <= R; j++) { const [u, w] = ring[j % R]; m.push([p[0] + u * hw, p[1], w * hd], [0, 1, 0], Math.sign(p[0]), 0); }
    for (let j = 0; j < R; j++) m.i.push(cc, st + j, st + j + 1);
  }
  const S = [10, 6, 3][lod], prof = lod < 2
    ? [[0.017, -0.12], [0.017, 0.20], [0.026, 0.235], [0.018, 0.262], [0.017, 0.35]]
    : [[0.018, -0.12], [0.018, 0.35]];
  const sb = m.count;
  for (const [r, y] of prof) for (let j = 0; j <= S; j++) {
    const a = j / S * TAU; m.push([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], 0, 0);
  }
  m.grid(sb, prof.length, S + 1);
  return m.done();
}

// Unit strip for the groove shaders: q runs along the groove, t across it, side is which wall.
export function strip(nq, ts, sides) {
  const m = new Mesh();
  for (const side of sides) {
    const b = m.count;
    for (let k = 0; k <= nq; k++) for (const t of ts) m.push([k / nq * 2 - 1, t, side], [0, 1, 0], 0, 0);
    m.grid(b, nq + 1, ts.length);
  }
  return m.done();
}

// Surface of revolution round +y. prof: [radius, y, material]. Sharp where a point is repeated.
export function lathe(prof, seg = 96) {
  const m = new Mesh();
  for (let k = 0; k < prof.length - 1; k++) {
    const [r0, y0, mat] = prof[k], [r1, y1] = prof[k + 1];
    if (r0 === r1 && y0 === y1) continue;
    const at = q => {
      const a = prof[Math.max(0, q - 1)], b = prof[Math.min(prof.length - 1, q + 1)], c = prof[q];
      const d0 = norm([c[0] - a[0], c[1] - a[1], 0]), d1 = norm([b[0] - c[0], b[1] - c[1], 0]);
      const own = norm([r1 - r0, y1 - y0, 0]);
      const o = q === k ? d0 : d1, len = q === k ? Math.hypot(c[0] - a[0], c[1] - a[1]) : Math.hypot(b[0] - c[0], b[1] - c[1]);
      const smooth = len > 0 && own[0] * o[0] + own[1] * o[1] > 0.6;
      const t = smooth ? norm([own[0] + o[0], own[1] + o[1], 0]) : own;
      return [t[1], -t[0]];
    };
    const n0 = at(k), n1 = at(k + 1), b = m.count;
    for (const [r, y, n] of [[r0, y0, n0], [r1, y1, n1]]) for (let j = 0; j <= seg; j++) {
      const a = j / seg * TAU, c = Math.cos(a), s = Math.sin(a);
      m.push([c * r, y, s * r], [c * n[0], n[1], s * n[0]], mat, j / seg);
    }
    m.grid(b, 2, seg + 1);
  }
  return m;
}

export function box(cx, cy, cz, hx, hy, hz, r, mat, n = 6) {
  // Rounded box: a cube sphere pushed out to the corners.
  const m = new Mesh();
  const faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
  const g = []; for (let k = 0; k <= n; k++) { const t = Math.tan((k / n * 2 - 1) * Math.PI / 4); g.push(t); }
  const gs = [...g.slice(0, n / 2 + 1), ...g.slice(n / 2)];
  for (const [f, u, v] of faces) {
    const b = m.count;
    gs.forEach((a, ia) => gs.forEach((c, ic) => {
      const d = norm([f[0] + u[0] * a + v[0] * c, f[1] + u[1] * a + v[1] * c, f[2] + u[2] * a + v[2] * c]);
      const s = [0, 1, 2].map(q => {
        const w = f[q] || (u[q] ? (ia <= n / 2 ? -1 : 1) : (ic <= n / 2 ? -1 : 1)); return w;
      });
      const h = [hx - r, hy - r, hz - r];
      m.push([cx + s[0] * h[0] + d[0] * r, cy + s[1] * h[1] + d[1] * r, cz + s[2] * h[2] + d[2] * r], d, mat, 0);
    }));
    m.grid(b, gs.length, gs.length);
  }
  return m;
}

const catmull = (P, t) => {
  const n = P.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), f = x - i;
  const p = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(n, i + 2)]];
  return P[0].map((_, k) => 0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * f + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * f * f + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * f * f * f));
};

// Sweep circles along a curve. radius(t, angle) may flute the section; b carries t for the shader.
export function sweep(points, radius, rows, seg, mat, tail) {
  const m = new Mesh(), P = [];
  let nrm = null;
  const frames = [];
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1), c = catmull(points, t);
    const T = norm(sub(catmull(points, Math.min(1, t + .004)), catmull(points, Math.max(0, t - .004))));
    if (!nrm) nrm = norm(cross(T, Math.abs(T[1]) < .9 ? [0, 1, 0] : [1, 0, 0]));
    nrm = norm(mad(nrm, T, -(nrm[0] * T[0] + nrm[1] * T[1] + nrm[2] * T[2])));
    frames.push([c, T, nrm, cross(T, nrm)]);
  }
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1), [c, T, N, B] = frames[r], row = [];
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * TAU, R = radius(t, a), push = tail ? tail(t, a) : 0;
      row.push(mad(mad(mad(c, N, Math.cos(a) * R), B, Math.sin(a) * R), T, push));
    }
    P.push(row);
  }
  for (let r = 0; r < rows; r++) for (let j = 0; j <= seg; j++) {
    const du = sub(P[Math.min(rows - 1, r + 1)][j], P[Math.max(0, r - 1)][j]);
    const jl = j === 0 ? seg - 1 : j - 1, jr = j === seg ? 1 : j + 1;
    const dv = sub(P[r][jr], P[r][jl]);
    m.push(P[r][j], norm(cross(dv, du)), mat + (tail ? j / seg * .999 : 0), r / (rows - 1));
  }
  m.grid(0, rows, seg + 1);
  return m;
}

// Flat rings centred on the disc axis: [r0, r1, y, material]
export function rings(list, seg = 200) {
  const m = new Mesh();
  for (const [r0, r1, y, mat, y1 = y] of list) {
    const b = m.count, n = y === y1 ? [0, 1, 0] : null;
    for (const [r, yy] of [[r0, y], [r1, y1]]) for (let j = 0; j <= seg; j++) {
      const a = j / seg * TAU; m.push([Math.cos(a) * r, yy, Math.sin(a) * r], n || [Math.cos(a), 0, Math.sin(a)], mat, j / seg);
    }
    m.grid(b, 2, seg + 1);
  }
  return m;
}

// Faceted stylus tip: planes for the refraction shader plus a hull to draw it with.
export function gem() {
  const planes = [];
  const pl = (n, d) => planes.push([...norm(n), d / Math.hypot(...n)]);
  const K = 8;
  for (let k = 0; k < K; k++) {
    const a = (k + .5) / K * TAU, c = Math.cos(a), s = Math.sin(a);
    pl([c, -0.36, s], 0.006);            // long lower facets, meeting at the tip
  }
  for (let k = 0; k < K; k++) {
    const a = k / K * TAU, c = Math.cos(a), s = Math.sin(a);
    pl([c, -0.12, s], 0.108);
    pl([c, 0.75, s], 0.735);
  }
  pl([0, 1, 0], 0.80);
  return planes;                        // points p with dot(n, p) <= d are inside
}
export function gemHull() {
  return lathe([[0, -.02, 0], [.05, 0, 0], [.33, .62, 0], [.34, .7, 0], [.2, .84, 0], [0, .84, 0]], 12);
}
export { Mesh };
