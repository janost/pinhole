// Modelling kit for the X-ray. Every solid is a closed mesh: the renderer adds the distance to each back face and
// subtracts the distance to each front face, which leaves the exact thickness of material along the ray. Nothing is
// sorted or triangulated properly, because reversed triangles cancel out by themselves.

export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
export const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 3x4 affine matrices, row major
export const M = {
  id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
  mul: (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r.push(a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0)); return r; },
  t: (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z],
  s: (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0],
  rx: a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; },
  ry: a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; },
  rz: a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; },
  chain: (...ms) => ms.reduce((a, b) => M.mul(a, b)),
  p: (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[3], m[4] * v[0] + m[5] * v[1] + m[6] * v[2] + m[7], m[8] * v[0] + m[9] * v[1] + m[10] * v[2] + m[11]],
  // normals: cofactor matrix, so that uneven scaling keeps them square to the surface
  n: (m, v) => {
    const [a, b, c, , d, e, f, , g, h, i] = m;
    return V.norm([(e * i - f * h) * v[0] + (f * g - d * i) * v[1] + (d * h - e * g) * v[2],
      (c * h - b * i) * v[0] + (a * i - c * g) * v[1] + (b * g - a * h) * v[2],
      (b * f - c * e) * v[0] + (c * d - a * f) * v[1] + (a * e - b * d) * v[2]]);
  },
  det: m => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]),
  // frame with its y axis along b - a, origin at a
  look: (a, b, up = [0, 0, 1]) => { const y = V.norm(V.sub(b, a)); let x = V.cross(y, up); if (V.len(x) < 1e-4) x = V.cross(y, [1, 0, 0]); x = V.norm(x); const z = V.cross(x, y); return [x[0], y[0], z[0], a[0], x[1], y[1], z[1], a[1], x[2], y[2], z[2], a[2]]; },
};
export const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => M.chain(M.t(x, y, z), M.ry(ry), M.rx(rx), M.rz(rz), M.s(s));

// ---------- parts: { P: [[x,y,z]], N: [[x,y,z]], I: [a,b,c...], cap?: Set of vertices whose shell is signed }
const part = () => ({ P: [], N: [], I: [], C: [] });

export function join(...ps) { const o = part(); for (const p of ps.flat()) { const b = o.P.length; o.P.push(...p.P); o.N.push(...p.N); for (const i of p.I) o.I.push(i + b); for (let i = 0; i < p.P.length; i++) o.C.push(p.C?.[i] || 0); } return o; }
export function xf(p, m) { const f = M.det(m) < 0, I = f ? p.I.slice() : p.I; if (f) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } return { ...p, P: p.P.map(v => M.p(m, v)), N: p.N.map(v => M.n(m, v).map(x => f ? -x : x)), I }; }
export const invert = p => { const I = p.I.slice(); for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } return { ...p, N: p.N.map(n => V.mul(n, -1)), I }; };

// smooth curve through points, returned as n + 1 samples
export function curve(pts, n = 32, closed = false) {
  const L = pts.length, out = [], g = i => closed ? pts[(i + L * 4) % L] : i < 0 ? pts[0].map((v, k) => 2 * v - pts[1][k]) : i >= L ? pts[L - 1].map((v, k) => 2 * v - pts[L - 2][k]) : pts[i];
  const seg = closed ? L : L - 1;
  for (let s = 0; s <= n; s++) {
    let u = s / n * seg, i = Math.min(Math.floor(u), seg - 1), t = u - i; const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
    out.push(b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
  }
  return out;
}

// tube along a path. r: number, [rx, ry], or t => either. up fixes the direction of the second radius.
export function tube(path, r, { sides = 8, up = null, closed = false, cap = true, twist = 0, sq = 2 } = {}) {
  const o = part(), n = path.length, R = typeof r === 'function' ? r : () => r;
  let f = null; const T = path.map((_, i) => V.norm(V.sub(path[closed ? (i + 1) % (n - 1) : Math.min(n - 1, i + 1)], path[closed ? (i - 1 + n - 1) % (n - 1) : Math.max(0, i - 1)])));
  const rings = [];
  for (let i = 0; i < n; i++) {
    const t = T[i]; let u;
    if (up) { const U = typeof up === 'function' ? up(i / (n - 1)) : up; u = V.norm(V.mad(U, t, -V.dot(U, t))); }
    else { if (!f) f = Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0]; u = V.norm(V.mad(f, t, -V.dot(f, t))); f = u; }
    const v = V.cross(t, u); let rr = R(i / (n - 1)); if (!Array.isArray(rr)) rr = [rr, rr]; rings.push([path[i], u, v, rr]);
  }
  for (let i = 0; i < n; i++) {
    const [c, u, v, rr] = rings[i], a = rings[Math.max(0, i - 1)], b = rings[Math.min(n - 1, i + 1)], dl = V.len(V.sub(b[0], a[0])) || 1, sl = [(b[3][0] - a[3][0]) / dl, (b[3][1] - a[3][1]) / dl];
    for (let k = 0; k < sides; k++) {
      const q = k / sides * TAU + twist * i / (n - 1), C = Math.cos(q), S = Math.sin(q), e = 2 / sq, cx = Math.sign(C) * Math.abs(C) ** e, sy = Math.sign(S) * Math.abs(S) ** e;
      o.P.push(V.mad(V.mad(c, u, sy * rr[1]), v, cx * rr[0]));
      const nn = V.mad(V.mul(u, S * rr[0]), v, C * rr[1]), nl = V.norm(nn);
      o.N.push(V.norm(V.mad(nl, T[i], -(sl[0] * C * C + sl[1] * S * S)))); o.C.push(0);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + (k + 1) % sides, c = a + sides, d = b + sides; o.I.push(a, b, c, b, d, c); }
  if (cap && !closed) for (const e of [0, n - 1]) { const b = o.P.length, dir = e ? 1 : -1, tt = V.mul(T[e], dir); o.P.push(V.mad(path[e], tt, Math.min(...rings[e][3]) * .5)); o.N.push(tt); o.C.push(0); for (let k = 0; k < sides; k++) { const a = e * sides + k, c = e * sides + (k + 1) % sides; dir > 0 ? o.I.push(b, a, c) : o.I.push(b, c, a); } }
  return fixWinding(o);
}
// signed volume decides which way round the whole part goes
function fixWinding(o) { let v = 0; for (let i = 0; i < o.I.length; i += 3) { const a = o.P[o.I[i]], b = o.P[o.I[i + 1]], c = o.P[o.I[i + 2]]; v += V.dot(a, V.cross(b, c)); } if (v < 0) for (let i = 0; i < o.I.length; i += 3) { const t = o.I[i + 1]; o.I[i + 1] = o.I[i + 2]; o.I[i + 2] = t; } return o; }

// profile [[r, y], ...] turned about y. sharp corners are kept by splitting the profile where it bends hard.
export function lathe(prof, seg = 32, { loop = false, arc = TAU, sharp = .6 } = {}) {
  const o = part(), full = arc > TAU - 1e-4, n = loop ? prof.length : prof.length - 1, edges = [];
  for (let i = 0; i < n; i++) { const a = prof[i], b = prof[(i + 1) % prof.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; edges.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l]); }
  const nAt = (i, e) => { const m = loop ? (e === 0 ? edges[(i - 1 + n) % n] : edges[(i + 1) % n]) : (e === 0 ? edges[i - 1] : edges[i + 1]); const c = edges[i]; if (!m) return c; const d = m[0] * c[0] + m[1] * c[1]; if (d < sharp) return c; const s = [m[0] + c[0], m[1] + c[1]], l = Math.hypot(...s) || 1; return [s[0] / l, s[1] / l]; };
  for (let i = 0; i < n; i++) {
    const a = prof[i], b = prof[(i + 1) % prof.length], na = nAt(i, 0), nb = nAt(i, 1), base = o.P.length;
    for (let k = 0; k <= seg; k++) { const q = k / seg * arc, c = Math.cos(q), s = Math.sin(q); o.P.push([a[0] * c, a[1], a[0] * s], [b[0] * c, b[1], b[0] * s]); o.N.push([na[0] * c, na[1], na[0] * s], [nb[0] * c, nb[1], nb[0] * s]); o.C.push(0, 0); }
    for (let k = 0; k < seg; k++) { const p = base + k * 2; o.I.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
  }
  let v = 0; for (let i = 0; i < o.I.length; i += 3) v += V.dot(o.P[o.I[i]], V.cross(o.P[o.I[i + 1]], o.P[o.I[i + 2]]));
  if (v < 0) for (let i = 0; i < o.I.length; i += 3) { const t = o.I[i + 1]; o.I[i + 1] = o.I[i + 2]; o.I[i + 2] = t; }
  // normals point out of the winding
  let agree = 0; for (let i = 0; i < o.I.length; i += 3) { const a = o.P[o.I[i]], g = V.cross(V.sub(o.P[o.I[i + 1]], a), V.sub(o.P[o.I[i + 2]], a)); agree += V.dot(g, o.N[o.I[i]]); }
  if (agree < 0) o.N = o.N.map(x => V.mul(x, -1));
  return o;
}
export const cyl = (r, h, seg = 24) => lathe([[0, 0], [r, 0], [r, h], [0, h]], seg);
export const ring = (R, r, seg = 40, s2 = 10, sq = 1) => lathe(Array.from({ length: s2 }, (_, i) => [R + r * Math.cos(i / s2 * TAU), r * sq * Math.sin(i / s2 * TAU)]), seg, { loop: true, sharp: -2 });
export const ball = (rx, ry = rx, rz = rx, seg = 24) => { const s = seg >> 1; return xf(lathe(Array.from({ length: s + 1 }, (_, i) => [Math.sin(i / s * Math.PI), -Math.cos(i / s * Math.PI)]), seg, { sharp: -2 }), M.s(rx, ry, rz)); };

// rounded box, centred
export function box(w, h, d, r = 0, q = 3) {
  const o = part(); r = Math.min(r, w / 2, h / 2, d / 2);
  const H = [w / 2, h / 2, d / 2], line = k => { if (r <= 0) return [-H[k], H[k]]; const l = []; for (let i = 0; i <= q; i++) l.push(-H[k] + r - r * Math.cos(i / q * Math.PI / 2) * 1); for (let i = 0; i <= q; i++) l.push(H[k] - r + r * Math.sin(i / q * Math.PI / 2)); return l; };
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, A = line(u), B = line(v), base = o.P.length;
    for (const a of A) for (const b of B) {
      const p = [0, 0, 0]; p[ax] = s * H[ax]; p[u] = a; p[v] = b;
      const c = p.map((x, k) => clamp(x, -H[k] + r, H[k] - r)), e = V.sub(p, c), l = V.len(e);
      if (r > 0 && l > 1e-6) { const nn = V.norm(e); o.P.push(V.mad(c, nn, r)); o.N.push(nn); } else { o.P.push(p); const nn = [0, 0, 0]; nn[ax] = s; o.N.push(nn); } o.C.push(0);
    }
    for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < B.length - 1; j++) { const a = base + i * B.length + j, b = a + 1, c = a + B.length, dd = c + 1; s > 0 ? o.I.push(a, c, b, b, c, dd) : o.I.push(a, b, c, b, dd, c); }
  }
  return o;
}

// 2D loops pushed along z from 0 to h. A loop that runs the other way is a hole.
export function extrude(loops, h, { soft = false, z0 = 0 } = {}) {
  if (typeof loops[0][0] === 'number') loops = [loops]; const o = part();
  let area = 0; for (const l of loops) { let a = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; a += p[0] * q[1] - p[1] * q[0]; } if (Math.abs(a) > Math.abs(area)) area = a; }
  const sgn = Math.sign(area) || 1, c = [0, 0]; for (const p of loops[0]) { c[0] += p[0] / loops[0].length; c[1] += p[1] / loops[0].length; }
  for (const l of loops) {
    const n = l.length;
    for (const s of [0, 1]) { const b = o.P.length; o.P.push([c[0], c[1], z0 + s * h]); o.N.push([0, 0, s ? 1 : -1]); o.C.push(1); for (const p of l) { o.P.push([p[0], p[1], z0 + s * h]); o.N.push([0, 0, s ? 1 : -1]); o.C.push(1); } for (let i = 0; i < n; i++) { const p = b + 1 + i, q = b + 1 + (i + 1) % n; (s === 1) === (sgn > 0) ? o.I.push(b, p, q) : o.I.push(b, q, p); } }
    for (let i = 0; i < n; i++) {
      const p = l[i], q = l[(i + 1) % n], en = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L * sgn, -(b[0] - a[0]) / L * sgn, 0]; }, e = en(p, q); let np = e, nq = e;
      if (soft) { np = V.norm(V.add(e, en(l[(i - 1 + n) % n], p))); nq = V.norm(V.add(e, en(q, l[(i + 2) % n]))); }
      const b = o.P.length; o.P.push([p[0], p[1], z0], [q[0], q[1], z0], [p[0], p[1], z0 + h], [q[0], q[1], z0 + h]); o.N.push(np, nq, np, nq); o.C.push(0, 0, 0, 0);
      sgn > 0 ? o.I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2) : o.I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  return o;
}
export const circle = (r, n = 32, x = 0, y = 0, rev = false) => Array.from({ length: n }, (_, i) => { const a = (rev ? -1 : 1) * i / n * TAU; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
export const rrect = (w, h, r, n = 5, x = 0, y = 0, rev = false) => { const p = []; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= n; i++) { const a = (a0 + i / n) * Math.PI / 2; p.push([x + sx * (w / 2 - r) + r * Math.cos(a), y + sy * (h / 2 - r) + r * Math.sin(a)]); } return rev ? p.reverse() : p; };
export function gear(r, teeth, { depth = .12, hole = .15, spokes = 0, rim = .2 } = {}) {
  const o = [], d = r * depth; for (let i = 0; i < teeth; i++) for (const [f, q] of [[0, r - d], [.25, r - d], [.35, r], [.65, r], [.75, r - d]]) { const a = (i + f) / teeth * TAU; o.push([q * Math.cos(a), q * Math.sin(a)]); }
  const l = [o, circle(r * hole, 16, 0, 0, true)];
  if (spokes) { const ri = r * (1 - depth - rim), r0 = r * hole * 2.1, w = .16; for (let s = 0; s < spokes; s++) { const a0 = s / spokes * TAU + w, a1 = (s + 1) / spokes * TAU - w, h = []; for (let i = 0; i <= 8; i++) h.push([ri * Math.cos(mix(a0, a1, i / 8)), ri * Math.sin(mix(a0, a1, i / 8))]); const i0 = a0 + .25, i1 = Math.max(i0 + .05, a1 - .25); for (let i = 4; i >= 0; i--) h.push([r0 * Math.cos(mix(i0, i1, i / 4)), r0 * Math.sin(mix(i0, i1, i / 4))]); l.push(h.reverse()); } }
  return l;
}

// open sheet: f(u, v) -> [x, y, z]; one surface, drawn as a shell
export function sheet(f, nu, nv) {
  const o = part(), e = 1e-3;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, p = f(u, v); o.P.push(p); const nn = v => { const du = V.sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)), dv = V.sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e))); return V.cross(du, dv); }; let q = nn(v); if (V.len(q) < 2e-8) q = nn(v < .5 ? v + .3 / nv : v - .3 / nv); o.N.push(V.norm(q)); o.C.push(0); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; o.I.push(a, c, b, b, c, d); }
  return o;
}
// closed surface from f(u, v) with u wrapping round and v running from pole to pole
export function blob(f, nu = 24, nv = 16) {
  const o = part(), e = 1e-3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v); o.P.push(p); const v2 = clamp(v, .01, .99), du = V.sub(f(u + e, v2), f(u - e, v2)), dv = V.sub(f(u, v2 + e), f(u, v2 - e)); o.N.push(V.norm(V.cross(du, dv))); o.C.push(0); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; o.I.push(a, b, c, b, d, c); }
  let v = 0, ag = 0; for (let i = 0; i < o.I.length; i += 3) { const a = o.P[o.I[i]], b = o.P[o.I[i + 1]], c = o.P[o.I[i + 2]]; v += V.dot(a, V.cross(b, c)); }
  if (v < 0) for (let i = 0; i < o.I.length; i += 3) { const t = o.I[i + 1]; o.I[i + 1] = o.I[i + 2]; o.I[i + 2] = t; }
  for (let i = 0; i < o.I.length; i += 3) { const a = o.P[o.I[i]]; ag += V.dot(V.cross(V.sub(o.P[o.I[i + 1]], a), V.sub(o.P[o.I[i + 2]], a)), o.N[o.I[i]]); }
  if (ag < 0) o.N = o.N.map(n => V.mul(n, -1));
  return o;
}

// ---------- signed distance shapes, meshed with surface nets
export const D = {
  ball: (c, r) => p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r,
  ell: (c, r, m = null) => { const k = Math.min(...r); return p => { let q = V.sub(p, c); if (m) q = [m[0] * q[0] + m[4] * q[1] + m[8] * q[2], m[1] * q[0] + m[5] * q[1] + m[9] * q[2], m[2] * q[0] + m[6] * q[1] + m[10] * q[2]]; const a = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]), b = Math.hypot(q[0] / r[0] ** 2, q[1] / r[1] ** 2, q[2] / r[2] ** 2); return b < 1e-6 ? -k : a * (a - 1) / b; }; },
  cap: (a, b, r0, r1 = r0) => { const d = V.sub(b, a), l = V.dot(d, d) || 1e-9; return p => { const q = V.sub(p, a), t = clamp(V.dot(q, d) / l); return Math.hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t) - mix(r0, r1, t); }; },
  box: (c, h, r = 0, m = null) => p => { let q = V.sub(p, c); if (m) q = [m[0] * q[0] + m[4] * q[1] + m[8] * q[2], m[1] * q[0] + m[5] * q[1] + m[9] * q[2], m[2] * q[0] + m[6] * q[1] + m[10] * q[2]]; const x = Math.abs(q[0]) - h[0] + r, y = Math.abs(q[1]) - h[1] + r, z = Math.abs(q[2]) - h[2] + r; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(0, Math.max(x, y, z)) - r; },
  path: (pts, r) => { const n = pts.length, R = typeof r === 'function' ? r : () => r, s = []; for (let i = 0; i < n - 1; i++) s.push(D.cap(pts[i], pts[i + 1], R(i / (n - 1)), R((i + 1) / (n - 1)))); return p => { let d = 1e9; for (const f of s) d = Math.min(d, f(p)); return d; }; },
  min: (...f) => p => { let d = 1e9; for (const g of f) d = Math.min(d, g(p)); return d; },
  smin: (k, ...f) => p => { let d = f[0](p); for (let i = 1; i < f.length; i++) { const e = f[i](p), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * .25; } return d; },
  sub: (k, a, ...f) => p => { let d = a(p); for (const g of f) { const e = -g(p), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.max(d, e) + h * h * k * .25; } return d; },
  and: (k, ...f) => p => { let d = f[0](p); for (let i = 1; i < f.length; i++) { const e = f[i](p), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.max(d, e) + h * h * k * .25; } return d; },
  shell: (f, t) => p => Math.abs(f(p)) - t,
  mirror: f => p => f([Math.abs(p[0]), p[1], p[2]]),
  plane: (n, d) => { n = V.norm(n); return p => V.dot(p, n) - d; },
};
export function nets(f, lo, hi, cell) {
  if (!Array.isArray(cell)) cell = [cell, cell, cell];
  const n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / cell[k]) + 1), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z), pos = (x, y, z) => [lo[0] + x * cell[0], lo[1] + y * cell[1], lo[2] + z * cell[2]];
  // coarse pass: only cells near the surface are sampled finely
  const B = 4, big = Math.hypot(...cell) * B * .9;
  F.fill(1e3);
  for (let z = 0; z < nz; z += B) for (let y = 0; y < ny; y += B) for (let x = 0; x < nx; x += B) {
    const d = f(pos(x + B / 2, y + B / 2, z + B / 2)), X = Math.min(nx, x + B), Y = Math.min(ny, y + B), Z = Math.min(nz, z + B);
    if (Math.abs(d) > big * 2.4) { for (let c = z; c < Z; c++) for (let b = y; b < Y; b++) for (let a = x; a < X; a++) F[id(a, b, c)] = d; }
    else for (let c = z; c < Z; c++) for (let b = y; b < Y; b++) for (let a = x; a < X; a++) F[id(a, b, c)] = f(pos(a, b, c));
  }
  const o = part(), vi = new Int32Array(nx * ny * nz).fill(-1);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let m = 0; const g = []; for (let k = 0; k < 8; k++) { const v = F[id(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2))]; g.push(v); if (v < 0) m |= 1 << k; }
    if (m === 0 || m === 255) continue; let s = [0, 0, 0], c = 0;
    for (const [a, b] of E) if ((g[a] < 0) !== (g[b] < 0)) { const t = g[a] / (g[a] - g[b]); s[0] += mix(a & 1, b & 1, t); s[1] += mix((a >> 1) & 1, (b >> 1) & 1, t); s[2] += mix(a >> 2, b >> 2, t); c++; }
    vi[id(x, y, z)] = o.P.length; const p = [lo[0] + (x + s[0] / c) * cell[0], lo[1] + (y + s[1] / c) * cell[1], lo[2] + (z + s[2] / c) * cell[2]], e = Math.min(...cell) * .5;
    o.P.push(p); o.N.push(V.norm([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])])); o.C.push(0);
  }
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const a = F[id(x, y, z)] < 0;
    if (a !== F[id(x + 1, y, z)] < 0) quad(o, a, vi[id(x, y - 1, z - 1)], vi[id(x, y, z - 1)], vi[id(x, y, z)], vi[id(x, y - 1, z)]);
    if (a !== F[id(x, y + 1, z)] < 0) quad(o, a, vi[id(x - 1, y, z - 1)], vi[id(x - 1, y, z)], vi[id(x, y, z)], vi[id(x, y, z - 1)]);
    if (a !== F[id(x, y, z + 1)] < 0) quad(o, a, vi[id(x - 1, y - 1, z)], vi[id(x, y - 1, z)], vi[id(x, y, z)], vi[id(x - 1, y, z)]);
  }
  return o;
}
function quad(o, fwd, a, b, c, d) { if (a < 0 || b < 0 || c < 0 || d < 0) return; fwd ? o.I.push(a, b, c, a, c, d) : o.I.push(a, c, b, a, d, c); }

// ---------- a model: parts with a material and up to two joints each
// Material: z = kind (0 organic, 1 mineral, 2 metal, 3 alive), s = absorption per unit of depth, t = absorption of the skin seen face on
export class Model {
  constructor(name) { this.name = name; this.pos = []; this.nor = []; this.anc = []; this.mat = []; this.jnt = []; this.cap = []; this.idx = []; }
  add(p, mat, m = null, joint = 0, density = null) {
    if (Array.isArray(p)) { for (const q of p) this.add(q, mat, m, joint, density); return this; }
    if (m) p = xf(p, m); const b = this.pos.length / 3, c = [0, 0, 0]; for (const v of p.P) { c[0] += v[0]; c[1] += v[1]; c[2] += v[2]; } const a = V.mul(c, 1 / (p.P.length || 1));
    for (let i = 0; i < p.P.length; i++) {
      const v = p.P[i]; this.pos.push(...v); this.nor.push(...p.N[i]); this.anc.push(...a); this.cap.push(p.C?.[i] || 0); const k = density ? density(v, i) : 1; this.mat.push(mat.z, mat.s || 0, (mat.t || 0) * k);
      const j = typeof joint === 'function' ? joint(v, i) : joint; Array.isArray(j) ? this.jnt.push(j[0], j[1], j[2]) : this.jnt.push(j, j, 0);
    }
    for (const i of p.I) this.idx.push(i + b); return this;
  }
  merge(o, m = null, jmap = j => j) {
    const b = this.pos.length / 3, n = o.pos.length / 3, f = m && M.det(m) < 0;
    for (let i = 0; i < n; i++) { const g = (A, k) => [A[k * 3], A[k * 3 + 1], A[k * 3 + 2]]; const p = g(o.pos, i), q = g(o.nor, i), a = g(o.anc, i); this.pos.push(...(m ? M.p(m, p) : p)); this.nor.push(...(m ? M.n(m, q).map(x => f ? -x : x) : q)); this.anc.push(...(m ? M.p(m, a) : a)); this.cap.push(o.cap[i]); this.mat.push(...g(o.mat, i)); this.jnt.push(jmap(o.jnt[i * 3]), jmap(o.jnt[i * 3 + 1]), o.jnt[i * 3 + 2]); }
    for (let i = 0; i < o.idx.length; i += 3) f ? this.idx.push(o.idx[i] + b, o.idx[i + 2] + b, o.idx[i + 1] + b) : this.idx.push(o.idx[i] + b, o.idx[i + 1] + b, o.idx[i + 2] + b);
    return this;
  }
  get tris() { return this.idx.length / 3; }
}
// the same path with evenly spaced points
export function even(path, n) { const L = [0]; for (let i = 1; i < path.length; i++) L.push(L[i - 1] + V.len(V.sub(path[i], path[i - 1]))); const o = []; let k = 0; for (let i = 0; i <= n; i++) { const d = L[L.length - 1] * i / n; while (k < path.length - 2 && L[k + 1] < d) k++; o.push(V.mix(path[k], path[k + 1], (d - L[k]) / (L[k + 1] - L[k] || 1))); } o.length3 = L[L.length - 1]; return o; }
