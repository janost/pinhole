// The jar: its outline, how it breaks, and where every piece is.
import { PI, TAU, sin, cos, min, max, sqrt, clamp, mix, smooth, rng, ease, add, sub, mul, len, norm, cross, dot, lerp3, quat, qmul, qnorm, qslerp } from './math.js';

// Outline from the middle of the base to the lip, as [radius, height]. A point given twice makes a corner.
const LINE = [[.02, .05], [.30, .05], [.50, .05], [.50, .05], [.525, .0], [.58, .0], [.605, .03], [.60, .09], [.625, .20], [.70, .52], [.83, .92], [.955, 1.28], [.975, 1.50], [.90, 1.70], [.74, 1.835], [.575, 1.90], [.515, 1.935], [.50, 1.99], [.505, 2.09], [.545, 2.135], [.55, 2.165], [.52, 2.18]];
export const NP = 512, THICK = .034;
export const profile = (() => { // r, y, normal r, normal y at even steps of arc length
  const P = [], at = i => LINE[clamp(i, 0, LINE.length - 1)];
  for (let i = 0; i < LINE.length - 1; i++) for (let k = 0; k < 40; k++) { const t = k / 40, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; P.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))); }
  P.push(at(99)); const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const S = L.at(-1), out = new Float32Array(NP * 4); let j = 0;
  for (let i = 0; i < NP; i++) { const s = S * i / (NP - 1); while (j < P.length - 2 && L[j + 1] < s) j++; const t = clamp((s - L[j]) / (L[j + 1] - L[j] || 1)); out[i * 4] = max(.012, mix(P[j][0], P[j + 1][0], t)); out[i * 4 + 1] = mix(P[j][1], P[j + 1][1], t); }
  for (let i = 0; i < NP; i++) { const a = max(0, i - 2) * 4, b = min(NP - 1, i + 2) * 4, dr = out[b] - out[a], dy = out[b + 1] - out[a + 1], l = Math.hypot(dr, dy) || 1; out[i * 4 + 2] = dy / l; out[i * 4 + 3] = -dr / l; }
  return { data: out, S }; })();
export const S = profile.S;
export const prof = Y => { const f = clamp(Y / S) * (NP - 1), i = min(NP - 2, f | 0), t = f - i, d = profile.data; return [0, 1, 2, 3].map(k => mix(d[i * 4 + k], d[i * 4 + 4 + k], t)); };
// Picture space (angle, arc length) to the jar's own space, h above the glaze.
export const onJar = (a, Y, h = 0) => { const [r, y, nr, ny] = prof(Y), R = r + nr * h; return [R * sin(a), y + ny * h, R * cos(a)]; };
export const jarNormal = (a, Y) => { const p = prof(Y); return norm([p[2] * sin(a), p[3], p[2] * cos(a)]); };
// Where along the outline is height y, on the outside wall?
export const arcAt = y => { let lo = .62, hi = S; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (prof(m)[1] < y) lo = m; else hi = m; } return lo; };

// Slight waver in the cracks. The seam shader has the same sum of sines, so mesh and gold agree.
export const WARP_GLSL = `vec3 warp(vec3 p){ return p + .016*sin(p.yzx*9.1+vec3(.3,1.7,4.1)) + .007*sin(p.zxy*23.+vec3(2.1,.4,3.3)) + .0022*sin(p.yzx*71.+vec3(1.,5.,2.)); }`;
const wx = (p, q, o, a, b, c) => p + .016 * sin(q * 9.1 + a) + .007 * sin(o * 23 + b) + .0022 * sin(q * 71 + c);
const warp = (x, y, z) => [wx(x, y, z, .3, 2.1, 1), wx(y, z, x, 1.7, .4, 5), wx(z, x, y, 4.1, 3.3, 2)];

export const MAXS = 160;
// Cracks radiate from `from` (a point on the glaze): small pieces near it, larger ones further off.
export function shatter(seed, from, NU, NV) {
  const R = rng(seed), sites = [], n0 = norm(sub(from, [0, from[1] - .1, 0])), e1 = norm(cross([0, 1, 0], n0)), e2 = cross(n0, e1), tries = [];
  let turn = R() * TAU;
  for (let k = 0, rad = .13; rad < 3.3; k++, rad *= 1.46) { const n = Math.round(mix(5, 15, min(1, k / 6))); turn += R(); for (let i = 0; i < n; i++) { const a = turn + (i + (R() - .5) * .75) / n * TAU, d = rad * (1 + (R() - .5) * .34); tries.push([a, d]); } }
  for (const [a, d] of tries) { // walk over the surface: angle around the jar, distance along it
    const Y0 = arcAt(from[1]), A0 = Math.atan2(from[0], from[2]); let A = A0, Y = Y0; for (let s = 0; s < 40; s++) { A += cos(a) * d / 40 / max(.25, prof(Y)[0]); Y += sin(a) * d / 40; }
    if (Y < .1 || Y > S - .02 || Math.abs(A - A0) > PI) continue; const p = onJar(A, Y); if (sites.every(q => len(sub(p, q)) > .10) && sites.length < MAXS - 1) sites.push(p); }
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + R(); const p = onJar(a, .12 + R() * .35); if (sites.length < MAXS - 1) sites.push(p); }
  const N = sites.length, sx = new Float32Array(sites.flat());
  const nv = NU * (NV + 1), A = [], Y = [], lab = new Uint8Array(nv), W = new Float32Array(nv * 3);
  for (let j = 0; j <= NV; j++) for (let i = 0; i < NU; i++) { const k = j * NU + i, a = i / NU * TAU, y = j / NV * S, p = onJar(a, y), w = warp(p[0], p[1], p[2]); A.push(a); Y.push(y); W.set(w, k * 3);
    let best = 1e9, b = 0; for (let s = 0; s < N; s++) { const dx = w[0] - sx[s * 3], dy = w[1] - sx[s * 3 + 1], dz = w[2] - sx[s * 3 + 2], d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; b = s; } } lab[k] = b; }
  const V = []; for (let k = 0; k < nv; k++) V.push(A[k], Y[k], lab[k]);
  const idx = [], walls = [], cut = new Map(); let nvx = nv;
  const d2 = (k, s) => (W[k * 3] - sx[s * 3]) ** 2 + (W[k * 3 + 1] - sx[s * 3 + 1]) ** 2 + (W[k * 3 + 2] - sx[s * 3 + 2]) ** 2;
  const crossing = (a, b) => { if (a > b) [a, b] = [b, a]; const key = a * nv + b; let c = cut.get(key); if (!c) { const la = lab[a], lb = lab[b], fa = d2(a, lb) - d2(a, la), fb = d2(b, la) - d2(b, lb), t = clamp(fa / (fa + fb || 1), .001, .999); let Ab = A[b]; if (Ab - A[a] > PI) Ab -= TAU; if (Ab - A[a] < -PI) Ab += TAU; cut.set(key, c = [mix(A[a], Ab, t), mix(Y[a], Y[b], t)]); } return c; };
  const put = (p, l) => { V.push(p[0], p[1], l); return nvx++; };
  const near = (p, a) => { let x = p[0]; while (x - a > PI) x -= TAU; while (x - a < -PI) x += TAU; return [x, p[1]]; };
  const wall = (p, q, l, inner) => { q = near(q, p[0]); let tx = -(q[1] - p[1]), ty = (q[0] - p[0]); const r = max(.05, prof(p[1])[0]); ty *= r; const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m; const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, i = near(inner, mx); if ((mx - i[0]) * r * tx + (my - i[1]) * ty < 0) { tx = -tx; ty = -ty; }
    const v = (e, s) => walls.push(e[0], e[1], l, s, tx, ty); v(p, 0); v(q, 0); v(q, 1); v(p, 0); v(q, 1); v(p, 1); };
  const tri = (a, b, c) => { const la = lab[a], lb = lab[b], lc = lab[c];
    if (la === lb && lb === lc) { idx.push(a, b, c); return; }
    if (la !== lb && lb !== lc && la !== lc) { const ab = crossing(a, b), bc = crossing(b, c), ca = crossing(c, a), A0 = ab[0], m = [(ab[0] + near(bc, A0)[0] + near(ca, A0)[0]) / 3, (ab[1] + bc[1] + ca[1]) / 3];
      for (const [k, l, p, q] of [[a, la, ab, ca], [b, lb, bc, ab], [c, lc, ca, bc]]) { const i1 = put(p, l), i2 = put(m, l), i3 = put(q, l); idx.push(k, i1, i2, k, i2, i3); const o = [A[k], Y[k]]; wall(p, m, l, o); wall(m, q, l, o); } return; }
    if (la === lb) [a, b, c] = [c, a, b]; else if (la === lc) [a, b, c] = [b, c, a];                       // now a is the odd one out
    const l1 = lab[a], l2 = lab[b], p = crossing(a, b), q = crossing(a, c), p1 = put(p, l1), q1 = put(q, l1), p2 = put(p, l2), q2 = put(q, l2); idx.push(a, p1, q1, p2, b, c, p2, c, q2);
    wall(p, q, l1, [A[a], Y[a]]); wall(p, q, l2, [A[b], Y[b]]); };
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * NU + i, b = j * NU + (i + 1) % NU, c = a + NU, d = b + NU; if (i + j & 1) { tri(a, b, d); tri(a, d, c); } else { tri(a, b, c); tri(b, d, c); } }
  const cen = Array.from({ length: N }, () => [0, 0, 0, 0]); for (let k = 0; k < nv; k++) { const c = cen[lab[k]], p = onJar(A[k], Y[k]), w = prof(Y[k])[0]; c[0] += p[0] * w; c[1] += p[1] * w; c[2] += p[2] * w; c[3] += w; }
  // The jar's lip: a strip that joins outside and inside.
  const rim = walls.length / 6; for (let i = 0; i < NU; i++) { const k = NV * NU + i, l = lab[k], p = [A[k], S], q = [A[k] + TAU / NU, S]; const v = (e, s) => walls.push(e[0], e[1], l + 256, s, 0, 1); v(p, 0); v(q, 0); v(q, 1); v(p, 0); v(q, 1); v(p, 1); }
  return { N, rim, sites: sx, V: new Float32Array(V), idx: new Uint32Array(idx), walls: new Float32Array(walls), centre: cen.map(c => c[3] ? [c[0] / c[3], c[1] / c[3], c[2] / c[3]] : [0, 1, 0]), size: cen.map(c => c[3]), from };
}

// Every piece as [offset, scale][turn][home, mended], in the layout the vertex shader reads.
export class Pieces {
  constructor() { this.data = new Float32Array(MAXS * 4 * 3); this.list = []; }
  load(f, seed) { const R = rng(seed + 7), mid = [0, 1.15, 0]; this.from = f.from;
    this.list = f.centre.map((c, i) => { const out = norm(add(sub(c, mid), [R() - .5, R() - .5, R() - .5], .5)), axis = norm([R() - .5, R() - .5, R() - .5]); const far = mix(2.7, 6.4, R() ** .8);
      return { home: c, off: [0, 0, 0], v: [0, 0, 0], q: [0, 0, 0, 1], axis, spin: 0, idle: mix(.08, .4, R()) * (R() < .5 ? -1 : 1), hover: [out[0] * far * 1.15, max(-1.6, out[1] * far * .62 + .55), out[2] * far], ph: R() * TAU, delay: clamp(len(sub(c, f.from)) / 2.6), mend: 1 }; }); this.write(); }
  burst(power) { for (const s of this.list) { const d = norm(add(sub(s.home, [0, 1.1, 0]), sub(s.home, this.from), .3)); s.mend = 0; s.v = mul(d, power * mix(1.1, .5, s.delay)); s.spin = power * mix(.9, .3, s.delay) * (s.idle < 0 ? -1 : 1); } }
  // gather: 0..1, how far the pieces have been called back. stir: things that push them about.
  step(dt, t, gather, stir) {
    for (const s of this.list) {
      const m = smooth(0, 1, clamp(gather * 1.7 - s.delay * .7)); s.mend = m; if (m >= 1) { s.off = [0, 0, 0]; s.q = [0, 0, 0, 1]; s.v = [0, 0, 0]; s.spin = 0; continue; }
      const a = t * .045, h = s.hover, goal = sub([h[0] * cos(a) + h[2] * sin(a), h[1] + .16 * sin(t * .7 + s.ph) + .9, h[2] * cos(a) - h[0] * sin(a)], s.home);
      for (let k = 0; k < 3; k++) { s.v[k] += (goal[k] - s.off[k]) * .55 * dt; s.v[k] *= exp2(-dt * .95); }
      for (const b of stir) { const p = add(s.home, s.off), d = sub(p, b.p), l = len(d), r = b.r; if (l < r) { const f = (1 - l / r) ** 2 * dt; s.v = add(add(s.v, b.v, 2.2 * f), mul(d, 1 / (l || 1)), 9 * f); s.spin += 7 * f * (s.idle < 0 ? -1 : 1); } }
      s.spin = ease(s.spin, s.idle, 1.6, dt); s.off = add(s.off, s.v, dt); s.q = qnorm(qmul(quat(s.axis, s.spin * dt), s.q));
    } this.write(); }
  write() { const d = this.data; this.list.forEach((s, i) => { const m = s.mend, o = m > 0 && m < 1 ? around(s, m) : s.off, q = m > 0 ? qslerp(s.q, [0, 0, 0, 1], m) : s.q;
    d.set([o[0], o[1], o[2], 1], i * 4); d.set(q, (MAXS + i) * 4); d.set([s.home[0], s.home[1], s.home[2], m], (MAXS * 2 + i) * 4); }); }
}
const exp2 = x => 2 ** x;
// On the way home a piece swings round the jar's axis, so they arrive as a whirl and not as a crowd.
const around = (s, m) => { const p = add(s.home, s.off), a = (1 - m) * m * 5.2, c = cos(a), n = sin(a), k = 1 - m, q = [p[0] * c + p[2] * n, p[1], p[2] * c - p[0] * n], e = 1 - k ** 1.5; return sub(lerp3(q, s.home, e), s.home); };
