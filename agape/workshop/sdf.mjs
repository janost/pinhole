// Small signed-distance toolkit plus a gouge: every surface is defined smooth,
// then cut back by thousands of overlapping paraboloid scoops, the way a limewood head is.

export const { hypot, sin, cos, abs, min, max, sqrt, PI, floor, atan2, exp } = Math;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- primitives -------------------------------------------------------------
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  x -= cx; y -= cy; z -= cz;
  const a = x / rx, b = y / ry, c = z / rz;
  const k0 = sqrt(a * a + b * b + c * c);
  if (k0 < 1e-6) return -min(rx, ry, rz);
  const d = a / rx, e = b / ry, f = c / rz;
  return (k0 * (k0 - 1)) / sqrt(d * d + e * e + f * f);
};
export const sph = (x, y, z, cx, cy, cz, r) => hypot3(x - cx, y - cy, z - cz) - r;
export const hypot3 = (a, b, c) => sqrt(a * a + b * b + c * c);
export const box = (x, y, z, cx, cy, cz, hx, hy, hz, r = 0) => {
  const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(z - cz) - hz + r;
  return hypot3(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r;
};
// capsule with different end radii (cheap version: radius lerped along the segment)
export const cap = (x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, px = x - ax, py = y - ay, pz = z - az;
  const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return hypot3(px - dx * t, py - dy * t, pz - dz * t) - mix(ra, rb, t);
};
export const torusY = (x, y, z, cx, cy, cz, R, r) => {
  const q = hypot2(x - cx, z - cz) - R;
  return hypot2(q, y - cy) - r;
};
export const hypot2 = (a, b) => sqrt(a * a + b * b);

// --- value noise --------------------------------------------------------------
const PERM = (() => { const r = rng(77), a = new Float32Array(4096); for (let i = 0; i < 4096; i++) a[i] = r() * 2 - 1; return a; })();
const hsh = (i, j, k) => PERM[(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) & 4095];
export function noise(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hsh(i, j, k), hsh(i + 1, j, k), u), l(hsh(i, j + 1, k), hsh(i + 1, j + 1, k), u), v),
    l(l(hsh(i, j, k + 1), hsh(i + 1, j, k + 1), u), l(hsh(i, j + 1, k + 1), hsh(i + 1, j + 1, k + 1), u), v), w);
}

export function gradient(f, x, y, z, e = 0.003) {
  const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e);
  const l = hypot3(a, b, c) || 1;
  return [a / l, b / l, c / l];
}

// --- surface nets over a sparse grid --------------------------------------------
export function mesh(f, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
  const g = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  const B = 6, rad = B * h * 0.87;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const c = f(lo[0] + (i0 + B / 2) * h, lo[1] + (j0 + B / 2) * h, lo[2] + (k0 + B / 2) * h);
    const skip = abs(c) > rad * 2.2;
    for (let k = k0; k < min(k0 + B, nz); k++) for (let j = j0; j < min(j0 + B, ny); j++) for (let i = i0; i < min(i0 + B, nx); i++)
      g[at(i, j, k)] = skip ? c : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0; const v = [];
    for (let c = 0; c < 8; c++) { const q = g[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; v.push(q); if (q < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let a = 0; a < 8; a++) for (let ax = 0; ax < 3; ax++) {
      const b = a | (1 << ax); if (b === a) continue;
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += (a & 1) + (ax === 0 ? t : 0); sy += ((a >> 1) & 1) + (ax === 1 ? t : 0); sz += (a >> 2) + (ax === 2 ? t : 0); n++;
    }
    vid[at(i, j, k)] = P.length / 3;
    P.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = g[at(i, j, k)] < 0;
    if (s !== g[at(i + 1, j, k)] < 0) quad(vid[at(i, j - 1, k - 1)], vid[at(i, j, k - 1)], vid[at(i, j, k)], vid[at(i, j - 1, k)], !s);
    if (s !== g[at(i, j + 1, k)] < 0) quad(vid[at(i - 1, j, k - 1)], vid[at(i - 1, j, k)], vid[at(i, j, k)], vid[at(i, j, k - 1)], !s);
    if (s !== g[at(i, j, k + 1)] < 0) quad(vid[at(i - 1, j - 1, k)], vid[at(i, j - 1, k)], vid[at(i, j, k)], vid[at(i - 1, j, k)], !s);
  }
  // pull vertices onto the true surface
  for (let v = 0; v < P.length; v += 3) for (let it = 0; it < 2; it++) {
    const d = f(P[v], P[v + 1], P[v + 2]); if (abs(d) > h) break;
    const n = gradient(f, P[v], P[v + 1], P[v + 2], h * 0.3);
    const s = clamp(d, -h * 0.4, h * 0.4); P[v] -= n[0] * s; P[v + 1] -= n[1] * s; P[v + 2] -= n[2] * s;
  }
  return { P: new Float32Array(P), I: new Uint32Array(I) };
}

// --- the gouge ----------------------------------------------------------------------
// size(x,y,z) -> half-width of the cut there (0 = leave alone); dir(x,y,z) -> preferred stroke direction
export function gouge(f, lo, hi, { seed = 1, size, dir = () => [0, 1, 0], step = 0.02, long = 2.1, bite = 0.17 }) {
  const m = mesh(f, lo, hi, step), R = rng(seed), n = m.P.length / 3;
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const cell = 0.05, H = new Map(), key = (i, j, k) => (i + 512) + 1024 * ((j + 512) + 1024 * (k + 512));
  const cuts = [];
  for (const id of order) {
    const x = m.P[id * 3], y = m.P[id * 3 + 1], z = m.P[id * 3 + 2], w = size(x, y, z);
    if (w <= 0) continue;
    const r = w * 1.15, q = Math.ceil(r / cell), ci = floor(x / cell), cj = floor(y / cell), ck = floor(z / cell);
    let ok = true;
    for (let k = -q; k <= q && ok; k++) for (let j = -q; j <= q && ok; j++) for (let i = -q; i <= q && ok; i++) {
      const L = H.get(key(ci + i, cj + j, ck + k)); if (!L) continue;
      for (const c of L) {
        const dx = x - c.x, dy = y - c.y, dz = z - c.z;
        const u = (dx * c.t[0] + dy * c.t[1] + dz * c.t[2]) / long, d2 = dx * dx + dy * dy + dz * dz - u * u * long * long;
        if (d2 + u * u < r * r) { ok = false; break; }
      }
    }
    if (!ok) continue;
    const N = gradient(f, x, y, z, 0.006); let d = dir(x, y, z);
    const jx = (R() - 0.5) * 0.7, jy = (R() - 0.5) * 0.5, jz = (R() - 0.5) * 0.7; d = [d[0] + jx, d[1] + jy, d[2] + jz];
    let k = d[0] * N[0] + d[1] * N[1] + d[2] * N[2], t = [d[0] - k * N[0], d[1] - k * N[1], d[2] - k * N[2]], l = hypot3(...t);
    if (l < 0.15) { t = [N[1], -N[0], 0.01]; k = 0; l = hypot3(...t) || 1; }
    t = t.map((v) => v / l);
    const c = { x, y, z, n: N, t, w: w * (0.85 + R() * 0.4), dep: w * bite * (0.7 + 0.6 * R()) };
    const kk = key(ci, cj, ck); if (!H.has(kk)) H.set(kk, []); H.get(kk).push(c); cuts.push(c);
  }
  // spatial hash for evaluation
  const E = new Map(), ec = 0.06;
  for (const c of cuts) {
    const r = c.w * long * 1.6;
    for (let k = floor((c.z - r) / ec); k <= floor((c.z + r) / ec); k++) for (let j = floor((c.y - r) / ec); j <= floor((c.y + r) / ec); j++) for (let i = floor((c.x - r) / ec); i <= floor((c.x + r) / ec); i++) {
      const kk = key(i, j, k); let L = E.get(kk); if (!L) E.set(kk, (L = [])); L.push(c);
    }
  }
  const g = (x, y, z) => {
    const d0 = f(x, y, z); let d = d0;
    if (d > 0.05 || d < -0.05) return d;
    const L = E.get(key(floor(x / ec), floor(y / ec), floor(z / ec)));
    if (!L) return d;
    for (let i = 0; i < L.length; i++) {
      const c = L[i], dx = x - c.x, dy = y - c.y, dz = z - c.z;
      const w = dx * c.n[0] + dy * c.n[1] + dz * c.n[2];
      const u = dx * c.t[0] + dy * c.t[1] + dz * c.t[2];
      const v2 = max(dx * dx + dy * dy + dz * dz - w * w - u * u, 0);
      const up = max(w, 0), r2 = (v2 + (u * u) / (long * long) + up * up * 0.8) / (c.w * c.w); // steep shoulders keep a cut from biting into whatever rises beside it
      const q = min(w + c.dep * (1 - 1.5 * r2 - 1.6 * r2 * r2), d0 + c.dep * 1.4);
      if (q > d) d = q;
    }
    return d;
  };
  g.cuts = cuts.length;
  return g;
}
