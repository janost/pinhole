// The space everybody lives in. One formula covers the ball, the floor and the hyperbolic plane:
//   ds = 2|dz| / (1 + k|z|^2),  k > 0 ball, k = 0 floor, k < 0 more room than there should be.
// The pattern is made by two moves: a turn by 2pi/p about P = 0 and a half turn about R = 1. The unit is chosen so that R stays
// at 1 for every p; k then follows from p. Points are [x, y] and stand for complex numbers.

export const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const div = (a, b) => { const n = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / n, (a[1] * b[0] - a[0] * b[1]) / n]; };
export const conj = a => [a[0], -a[1]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const polar = (r, t) => [r * Math.cos(t), r * Math.sin(t)];

/** Curvature for p creatures round a point; p need not be whole. */
export const curvature = p => { const h = .5 / Math.sin(Math.PI / p); return (1 - h) / (1 + h); };

/**
 * Every creature is drawn once, in the flat pattern (p = 6). This gives the angle-keeping map from the triangle of any p to the
 * flat one, as w = z^(p/6) * (g0 + g1 z^p + g2 z^2p + ...). The far side of the triangle has to land on the line Re w = 1.
 */
export function straighten(p, N = 7) {
  const k = curvature(p), A = [], S = 40, m = (1 - k) / 2; let top = 0;
  const pts = Array.from({ length: S + 1 }, (_, i) => { const f = Math.PI / p * i / S, B = 2 * m * Math.cos(f); return [2 / (B + Math.sqrt(Math.max(0, B * B + 4 * k))), f]; });
  for (const [r] of pts) top = Math.max(top, r ** p);
  for (const [r, f] of pts) A.push([...Array.from({ length: N }, (_, j) => r ** (p / 6) * (r ** p / top) ** j * Math.cos(f * (p / 6 + p * j))), 1]);
  // least squares by normal equations with pivoting
  const M = Array.from({ length: N }, (_, i) => Array.from({ length: N + 1 }, (_, j) => A.reduce((s, a) => s + a[i] * a[j], 0) + (i === j ? 1e-15 : 0)));
  for (let i = 0; i < N; i++) {
    let b = i; for (let j = i + 1; j < N; j++) if (Math.abs(M[j][i]) > Math.abs(M[b][i])) b = j; [M[i], M[b]] = [M[b], M[i]];
    for (let j = 0; j < N; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let q = i; q <= N; q++) M[j][q] -= f * M[i][q]; }
  }
  return M.map((r, i) => r[N] / r[i] / top ** i);
}

/** z (inside the triangle at P) to flat coordinates. */
export function toFlat(z, p, g) {
  const r = Math.hypot(...z), t = Math.atan2(z[1], z[0]), q = polar(r ** p, p * t); let s = [0, 0];
  for (let i = g.length - 1; i >= 0; i--) s = add(mul(s, q), [g[i], 0]);
  return mul(polar(r ** (p / 6), t * p / 6), s);
}

/** Folds a point into the triangle at P. Returns the point and the state of whoever stands there. */
export function fold(z, p, k, state, flip) {
  const al = 2 * Math.PI / p, P = Math.ceil(p - 1e-6), m = (1 - k) / 2; let moves = 0;
  for (let i = 0; i < 60; i++) {
    const j = Math.round(Math.atan2(z[1], z[0]) / al);
    z = mul(z, polar(1, -j * al)); state = turn(state, j, P); moves = i;
    if (k * (z[0] * z[0] + z[1] * z[1]) + 2 * m * z[0] - 1 <= 1e-9) break;
    z = div([1 - m * z[0], -m * z[1]], [k * z[0] + m, k * z[1]]); state = flip[state];
  }
  return { z, state, moves };
}
export const turn = (s, j, p) => s - s % p + (((s % p + j) % p) + p) % p;

/**
 * The camera: view -> world is z -> (a z + b) / (-k conj(b) z + conj(a)), with |a|^2 + k|b|^2 = 1.
 * It is kept near the origin: walking far turns into a change of `state`, so nobody ever reaches the end of the numbers.
 */
export class Camera {
  a = [1, 0]; b = [0, 0]; state = 0;
  at(z, k) { return div(add(mul(this.a, z), this.b), add(mul([-k, 0], mul(conj(this.b), z)), conj(this.a))); }
  back(z, k) { return div(sub(mul(conj(this.a), z), this.b), add(mul([k, 0], mul(conj(this.b), z)), this.a)); }
  /** Puts another move, given as {a, b}, before this one. */
  after({ a, b }, k) {
    const A = sub(mul(this.a, a), mul([k, 0], mul(this.b, conj(b)))), B = add(mul(this.a, b), mul(this.b, conj(a)));
    this.a = A; this.b = B; this.settle(k);
  }
  settle(k) { const n = Math.sqrt(Math.max(1e-6, this.a[0] ** 2 + this.a[1] ** 2 + k * (this.b[0] ** 2 + this.b[1] ** 2))); this.a = [this.a[0] / n, this.a[1] / n]; this.b = [this.b[0] / n, this.b[1] / n]; }
  /** Drags the point under `from` to `to`, both in view coordinates. */
  drag(from, to, k) { this.after(shift(from, k), k); this.after(shift([-to[0], -to[1]], k), k); }
  spin(t, k) { this.after({ a: polar(1, t / 2), b: [0, 0] }, k); }
  /** Steps back towards the origin. Calls moved(f) with the map that took old world points to new ones. */
  home(p, k, flip, moved) {
    const al = 2 * Math.PI / p, P = Math.ceil(p - 1e-6), m = (1 - k) / 2, n = Math.sqrt(m * m + k);
    for (let i = 0; i < 40; i++) {
      const c = this.at([0, 0], k), j = Math.round(Math.atan2(c[1], c[0]) / al);
      if (j && Math.hypot(...c) > 1e-4) { const u = polar(1, -j * al / 2); this.a = mul(u, this.a); this.b = mul(u, this.b); this.state = turn(this.state, j, P); const v = polar(1, -j * al); moved?.(z => mul(v, z)); }
      const d = this.at([0, 0], k); if (k * (d[0] ** 2 + d[1] ** 2) + 2 * m * d[0] - 1 <= 1e-6) break;
      // half turn about 1, written in the same shape: a = i m / n, b = -i / n (z -> (1 - m z) / (k z + m))
      const A = [0, m / n], B = [0, -1 / n], a = sub(mul(A, this.a), mul([k, 0], mul(B, conj(this.b)))), b = add(mul(A, this.b), mul(B, conj(this.a)));
      this.a = a; this.b = b; this.state = flip[this.state]; this.settle(k); moved?.(z => div([1 - m * z[0], -m * z[1]], [k * z[0] + m, k * z[1]]));
    }
  }
}
/** The move that takes 0 to b along a straight line. */
export const shift = (b, k) => { const n = Math.sqrt(Math.max(1e-6, 1 + k * (b[0] ** 2 + b[1] ** 2))); return { a: [1 / n, 0], b: [b[0] / n, b[1] / n] }; };

/**
 * The window, bent: sn(u) takes a rectangle to a half plane and from there it is one step to the disc that holds the hyperbolic
 * plane, so all of it fits the window, corners included. Returns the modulus and the table of sn, cn, dn along both sides.
 */
export function rectangle(aspect, N = 1024) {
  const ell = k => { let a = 1, b = Math.sqrt(1 - k * k); for (let i = 0; i < 12; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)]; return Math.PI / 2 / a; };
  let lo = 1e-9, hi = 1 - 1e-12; for (let i = 0; i < 80; i++) { const k = (lo + hi) / 2; ell(k) / (ell(Math.sqrt(1 - k * k)) / 2) > aspect ? hi = k : lo = k; }
  const k = (lo + hi) / 2, K = ell(k), k1 = Math.sqrt(1 - k * k), T = new Float32Array(N * 2 * 4);
  for (let i = 0; i < N; i++) {
    T.set(jacobi(K * i / (N - 1), k), i * 4); T.set(jacobi(ell(k1) * i / (N - 1), k1), (N + i) * 4);
  }
  return { k, K, table: T, N };
}
export function jacobi(u, k) {
  const a = [1], c = [k]; let b = Math.sqrt(1 - k * k), n = 0;
  while (Math.abs(c[n]) > 1e-15 && n < 14) { a.push((a[n] + b) / 2); c.push((a[n] - b) / 2); b = Math.sqrt(a[n] * b); n++; }
  let f = 2 ** n * a[n] * u, g = f; for (let i = n; i > 0; i--) { g = f; f = (f + Math.asin(Math.max(-1, Math.min(1, c[i] / a[i] * Math.sin(f))))) / 2; }
  const s = Math.sin(f), co = Math.cos(f); return [s, co, Math.sqrt(1 - k * k * s * s), 0];
}

/**
 * The copies of a creature that reach into the triangle at P, as moves of the flat pattern: w -> t w + s, with the word that leads there
 * (turn by i sixths, half turn, turn by j sixths) so that their state can be looked up. The same eleven do for the whole cast.
 */
export const NEAR = [[0], [1], [0, 0], [-1], [0, 1], [-1, 0], [1, 1], [2], [-2], [3], [1, 0]].map(([i, j]) => {
  const t = i * Math.PI / 3; return j === undefined ? { word: [i, -99], t: polar(1, t), s: [0, 0] } : { word: [i, j], t: polar(-1, t + j * Math.PI / 3), s: polar(2, t) };
});
