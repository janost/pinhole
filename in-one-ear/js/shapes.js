// The company's bodies and the set, all built when the page loads.
// A dancer stands on the origin, z up, facing +y, and is about one unit tall without the plumes.
// Each vertex has a place, a normal and [part, material, u, v]. The vertex shader moves the parts about their joints.
import { TAU, PI, sin, cos, max, min, hypot, floor, sqrt } from './gl.js';
export const PART = { BODY: 0, HEAD: 1, LEG_L: 2, LEG_R: 3, PLUME: 4, ARM_L: 5, ARM_R: 6, SKIRT: 7 };
export const MAT = { MAIN: 0, ACCENT: 1, SKIN: 2, GOLD: 3, PATENT: 4, PLUME: 5, STOCKING: 6, FACE: 7 };

class Builder {
  v = []; f = [];
  put(p, n, k) { this.v.push(...p, ...n, ...k); return this.v.length / 10 - 1; }
  /** A strip-connected grid of points, given by at(i, j) => [place, normal, u, v]. */
  grid(I, J, part, mat, at) {
    const o = this.v.length / 10;
    for (let i = 0; i <= I; i++) for (let j = 0; j <= J; j++) { const [p, n, u, v] = at(i / I, j / J); this.put(p, n, [part, mat, u, v]); }
    for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) { const a = o + i * (J + 1) + j, b = a + J + 1; this.f.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  /** Turns a profile of [radius, height] round the z axis, or round one through (x, y). `wave` ruffles it. */
  lathe(P, n, part, mat, { x = 0, y = 0, flat = 1, wave = 0, waves = 8, fine = 1 } = {}) {
    if (fine < 1) { P = P.filter((_, i) => i === P.length - 1 || !(i % (1 / fine))); fine = 1; }
    const m = (P.length - 1) * fine, at = t => { const i = min(floor(t * (P.length - 1)), P.length - 2), k = t * (P.length - 1) - i, [a, b, c, d] = [P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, P.length - 1)]];
      return [0, 1].map(q => fine === 1 ? b[q] + (c[q] - b[q]) * k : .5 * (2 * b[q] + (c[q] - a[q]) * k + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * k * k + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * k * k * k)); };
    this.grid(m, n, part, mat, (t, a) => {
      const [r, z] = at(t), [r0, z0] = at(max(t - .02, 0)), [r1, z1] = at(min(t + .02, 1)), l = hypot(r1 - r0, z1 - z0) || 1, c = cos(a * TAU), s = sin(a * TAU), w = wave * sin(a * TAU * waves) * (r / .3), nr = (z1 - z0) / l, nz = -(r1 - r0) / l, k = wave ? wave * waves * cos(a * TAU * waves) / .3 : 0;
      return [[x + r * c, y + r * s * flat, z + w], [nr * c - k * s * nz * -1, nr * s + k * c * nz * -1, nz], a, t];
    });
  }
  ball(c, r, part, mat, n = 8, tall = 1) { this.grid(max(3, n >> 1), n, part, mat, (t, a) => { const z = -cos(t * PI), q = sin(t * PI), d = [q * cos(a * TAU), q * sin(a * TAU), z]; return [[c[0] + d[0] * r, c[1] + d[1] * r, c[2] + z * r * tall], d, a, t]; }); }
  /** A tube through points, `r(t)` thick. */
  tube(at, r, I, n, part, mat, turns = 1) {
    this.grid(I, n, part, mat, (t, a) => {
      const p = at(t), q = at(t + .01), o = at(t - .01), d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], l = hypot(...d), T = d.map(x => x / l), up = Math.abs(T[2]) > .8 ? [0, 1, 0] : [0, 0, 1];
      let X = [up[1] * T[2] - up[2] * T[1], up[2] * T[0] - up[0] * T[2], up[0] * T[1] - up[1] * T[0]]; const m = hypot(...X); X = X.map(x => x / m); const Y = [T[1] * X[2] - T[2] * X[1], T[2] * X[0] - T[0] * X[2], T[0] * X[1] - T[1] * X[0]], c = cos(a * TAU), s = sin(a * TAU), N = [0, 1, 2].map(i => X[i] * c + Y[i] * s), R = r(t);
      return [[p[0] + N[0] * R, p[1] + N[1] * R, p[2] + N[2] * R], N, a * turns, t];
    });
  }
  /** One ostrich plume: it leaves `base` along (az, el) and curls over towards the outside. */
  plume(base, az, el, L, W, curl, I, part = PART.PLUME, mat = MAT.PLUME) {
    const o = [cos(az), sin(az)], pts = []; let r = 0, z = 0; const N = 24;
    for (let i = 0; i <= N; i++) { const e = el - curl * (i / N) ** 1.7; pts.push([r, z, e]); r += cos(e) * L / N; z += sin(e) * L / N; }
    this.grid(I, I > 3 ? 2 : 1, part, mat, (t, a) => { const q = pts[Math.round(t * N)], w = W * (.18 + .95 * sin(PI * min(1, t * .8 + .08)) ** .8) * (t > .97 ? .55 : 1), s = a * 2 - 1, e = q[2], nr = -sin(e), nz = cos(e), dip = -.35 * w * s * s;
      return [[base[0] + o[0] * (q[0] + nr * dip) - o[1] * w * s, base[1] + o[1] * (q[0] + nr * dip) + o[0] * w * s, base[2] + q[1] + nz * dip], [o[0] * nr * .85 - o[1] * s * .5, o[1] * nr * .85 + o[0] * s * .5, nz * .85], s, t]; });
  }
}

/* Twelve costumes, one for each note. `skirt`, `hat`, `sleeve` and `print` pick the parts; print is the pattern the fragment shader draws. */
export const COSTUMES = [
  { skirt: 'tutu', hat: 'fountain', sleeve: 'fan', print: 0 }, { skirt: 'helix', hat: 'horn', sleeve: 'ball', print: 1 }, { skirt: 'bell', hat: 'fan', sleeve: 'plain', print: 2 },
  { skirt: 'discs', hat: 'disc', sleeve: 'beads', print: 3 }, { skirt: 'petals', hat: 'fountain', sleeve: 'plain', print: 0 }, { skirt: 'ball', hat: 'fan', sleeve: 'ball', print: 4 },
  { skirt: 'cone', hat: 'horn', sleeve: 'fan', print: 1 }, { skirt: 'tutu', hat: 'fan', sleeve: 'beads', print: 5 }, { skirt: 'rings', hat: 'fountain', sleeve: 'ball', print: 3 },
  { skirt: 'petals', hat: 'fan', sleeve: 'fan', print: 2 }, { skirt: 'bell', hat: 'disc', sleeve: 'plain', print: 5 }, { skirt: 'discs', hat: 'fountain', sleeve: 'ball', print: 4 },
];

/** Builds one costume at one of four levels of detail, 0 the finest. */
export function dancer(C, lod) {
  const B = new Builder(), { BODY, HEAD, LEG_L, LEG_R, PLUME, ARM_L, ARM_R, SKIRT } = PART, M = MAT, n = [16, 9, 5, 4][lod], few = [2, 1, .5, 1 / 3][lod], S = [28, 14, 8, 5][lod];
  // legs, hanging from the hips, with patent shoes
  for (const [part, x] of [[LEG_L, -.052], [LEG_R, .052]]) {
    B.tube(t => [x * (1 - .25 * t), 0, .47 - t * .43], t => .046 - .026 * t + .006 * sin(t * PI * 2.2), [8, 4, 2, 1][lod], [8, 5, 3, 3][lod], part, M.STOCKING);
    if (lod < 3) B.ball([x * .75, .022, .026], .026, part, M.PATENT, [8, 5, 3][lod], .9); if (lod < 2) B.ball([x * .75, .06, .018], .02, part, M.PATENT, [8, 5][lod], .8);
  }
  B.lathe([[.0, .42], [.07, .43], [.088, .47], [.075, .54], [.05, .6], [.062, .67], [.078, .73], [.066, .785], [.028, .81], [.022, .85]], n, BODY, M.MAIN, { fine: few, flat: .8 });
  if (lod < 2) B.lathe([[.06, .585], [.066, .6], [.06, .615]], n, BODY, M.GOLD, { flat: .85 });
  // skirts
  const K = { waves: 9, fine: few };
  if (C.skirt === 'tutu') { B.lathe([[.05, .54], [.16, .555], [.29, .54], [.3, .53], [.27, .515], [.15, .5], [.08, .47]], S, SKIRT, M.MAIN, { ...K, wave: .018 }); if (lod < 2) B.lathe([[.06, .57], [.13, .585], [.2, .58], [.205, .572]], S, SKIRT, M.ACCENT, { ...K, wave: .012, waves: 11 }); }
  if (C.skirt === 'bell') B.lathe([[.05, .59], [.075, .55], [.13, .49], [.185, .4], [.235, .31], [.23, .3], [.16, .33]], S, SKIRT, M.MAIN, { ...K, wave: .02, waves: 7 });
  if (C.skirt === 'ball') B.lathe([[.04, .6], [.11, .58], [.172, .52], [.195, .44], [.172, .36], [.11, .3], [.04, .285]], S, SKIRT, M.MAIN, K);
  if (C.skirt === 'cone') { B.lathe([[.06, .46], [.13, .53], [.2, .6], [.255, .665], [.25, .675], [.15, .6], [.05, .55]], S, SKIRT, M.MAIN, { ...K, wave: .014, waves: 10 }); }
  if (C.skirt === 'discs') [[.12, .6], [.19, .54], [.265, .475]].forEach(([r, z], i) => B.lathe([[.03, z + .012], [r * .9, z + .014], [r, z], [r * .9, z - .012], [.03, z - .01]], S, SKIRT, i % 2 ? M.ACCENT : M.MAIN, { fine: lod < 2 ? 1 : .5 }));
  if (C.skirt === 'rings') { B.lathe([[.05, .58], [.1, .5], [.105, .44], [.06, .42]], n, SKIRT, M.MAIN, K); [[.15, .58], [.21, .51], [.27, .43]].forEach(([r, z], i) => B.grid(S, [6, 4, 3, 2][lod], SKIRT, i % 2 ? M.ACCENT : M.GOLD, (a, b) => { const c = cos(a * TAU), s = sin(a * TAU), u = cos(b * TAU), w = sin(b * TAU); return [[(r + .014 * u) * c, (r + .014 * u) * s, z + .014 * w], [u * c, u * s, w], a, b]; })); }
  if (C.skirt === 'helix') { B.lathe([[.05, .58], [.085, .5], [.08, .42]], n, SKIRT, M.ACCENT, K); B.tube(t => { const a = t * TAU * 3.5, r = .07 + .21 * t; return [r * cos(a), r * sin(a), .62 - .26 * t]; }, t => .008 + .014 * t, [90, 44, 22, 12][lod], [7, 5, 3, 2][lod], SKIRT, M.MAIN, 1); }
  if (C.skirt === 'petals') for (let i = 0; i < 9; i++) B.plume([.03 * cos(i * TAU / 9), .03 * sin(i * TAU / 9), .56], i * TAU / 9, .35, .29, .085, 1.5, [6, 4, 2, 1][lod], SKIRT, i % 3 ? M.MAIN : M.ACCENT);
  // arms, held out straight here
  for (const [part, d] of [[ARM_L, -1], [ARM_R, 1]]) {
    B.tube(t => [d * (.068 + .3 * t), .035 * sin(t * PI), .765], t => .022 - .009 * t, [6, 3, 2, 1][lod], [7, 5, 3, 2][lod], part, C.sleeve === 'plain' ? M.ACCENT : M.SKIN);
    if (C.sleeve === 'beads' && lod < 3) (lod < 2 ? [.1, .16, .215, .265, .31] : [.14, .28]).forEach((x, i) => B.ball([d * x, .02, .765], .036 - i * .003, part, i % 2 ? M.ACCENT : M.MAIN, [8, 5, 3][lod]));
    if (C.sleeve === 'ball') B.ball([d * .4, 0, .765], .058, part, M.GOLD, [12, 7, 4, 3][lod]); else if (lod < 2) B.ball([d * .378, 0, .765], .02, part, M.SKIN, [7, 5][lod]);
    if (C.sleeve === 'fan') for (let i = 0; i < 7; i++) { const a = -.95 + i * .317, x = d * .385; B.grid([4, 2, 1, 1][lod], 1, part, i % 2 ? M.ACCENT : M.PLUME, (t, s) => { const w = (s - .5) * .34, r = .2 * t * (1 - .06 * Math.abs(s - .5)); return [[x + d * r * cos(a + w), .012 - .02 * t, .765 + r * sin(a + w)], [0, 1, .15], s * 2 - 1, t]; }); }
  }
  // head: a white mask, painted by the shader
  B.lathe([[.0, .838], [.036, .846], [.058, .875], [.066, .91], [.063, .945], [.045, .975], [.018, .99], [0, .992]], n + (lod < 2 ? 2 : 0), HEAD, M.FACE, { fine: few, flat: 1.04 });
  if (lod < 2) B.lathe([[.066, .925], [.074, .945], [.066, .965], [.04, .975]], n, HEAD, M.GOLD);
  // plumes: three rows, short in front and tall behind, the way the hairs stand on a hair cell
  const I = [7, 4, 2, 1][lod], top = [0, -.015, .955];
  if (C.hat === 'fountain') for (let r = 0; r < (lod < 3 ? 2 : 1); r++) for (let i = 0, m = lod < 2 ? 9 : 7; i < m; i++) B.plume(top, (i + r * .5) * TAU / m, r ? 1.45 : 1.15, r ? .3 : .26, .042, r ? 1.7 : 1.9, I);
  if (C.hat === 'fan') for (let r = 0; r < [3, 3, 2, 1][lod]; r++) for (let i = 0, m = 9 - r * 2 - (lod > 1 ? 2 : 0); i < m; i++) { const q = m > 1 ? i / (m - 1) * 2 - 1 : 0; B.plume([.02 * q, -.02 + .018 * r, .95], -PI / 2 - q * 1.75, 1.42 - .1 * Math.abs(q), .42 - .1 * r - .05 * q * q, .036, 1.25 + .2 * r, I); }
  if (C.hat === 'horn') { B.lathe([[.068, .95], [.05, 1.03], [.032, 1.12], [.014, 1.22], [0, 1.27]], n, HEAD, M.MAIN, { fine: few }); if (lod < 3) B.ball([0, 0, 1.28], .024, HEAD, M.GOLD, [8, 6, 3][lod]); for (let i = 0; i < 8; i += lod > 2 ? 2 : 1) B.plume([0, 0, .96], i * TAU / 8, .5, .2, .036, 1.2, I); }
  if (C.hat === 'disc') { B.lathe([[.03, .985], [.17, 1.0], [.18, 1.01], [.17, 1.02], [.03, 1.025], [0, 1.025]], S, HEAD, M.ACCENT, { fine: min(1, few) }); for (let r = 0; r < (lod < 3 ? 2 : 1); r++) for (let i = 0; i < 7; i++) B.plume([0, 0, 1.02], (i + r * .5) * TAU / 7, r ? 1.4 : .9, .2, .034, 1.5, I); }
  return B;
}

/** The surfaces of one stair. A vertex is [across, along, kind]: across runs 0 to 1, along follows the curve. Kinds: 0 floor, 1 curtain, 2 the little drop to the next stair, 3 gilt edge. */
export function stair(kind, I, J) {
  const v = [], f = []; for (let i = 0; i <= I; i++) for (let j = 0; j <= J; j++) v.push(i / I, j / J, kind);
  for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) { const a = i * (J + 1) + j, b = a + J + 1; f.push(a, b, a + 1, a + 1, b, b + 1); } return { v, f };
}
