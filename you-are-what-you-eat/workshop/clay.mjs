// Clay for the sculptures: a few distance functions, and a running "nearest part" that remembers what colour it was.
export const { min, max, abs, sqrt, hypot, sin, cos, atan2, floor, round, PI, exp, pow, acos } = Math, TAU = PI * 2;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
export const step = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const mixc = (a, b, t) => [0, 1, 2].map(i => mix(a[i], b[i], clamp(t)));
export const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => v / 255);
const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const noise = (x, y, z) => { const X = floor(x), Y = floor(y), Z = floor(z), u = (t => t * t * (3 - 2 * t))(x - X), v = (t => t * t * (3 - 2 * t))(y - Y), w = (t => t * t * (3 - 2 * t))(z - Z);
  const f = (a, b, c) => h3(X + a, Y + b, Z + c); return mix(mix(mix(f(0, 0, 0), f(1, 0, 0), u), mix(f(0, 1, 0), f(1, 1, 0), u), v), mix(mix(f(0, 0, 1), f(1, 0, 1), u), mix(f(0, 1, 1), f(1, 1, 1), u), v), w); };

export const ball = (x, y, z, r) => hypot(x, y, z) - r;
export const ell = (x, y, z, a, b, c) => { const k = hypot(x / a, y / b, z / c) + 1e-9, g = hypot(x / a / a, y / b / b, z / c / c) + 1e-9; return k * (k - 1) / g; };
export const cone = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, px = x - ax, py = y - ay, pz = z - az, t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz));
  return hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t);
};
export const box = (x, y, z, a, b, c, r = 0) => { x = abs(x) - a + r; y = abs(y) - b + r; z = abs(z) - c + r; return hypot(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r; };
export const torus = (x, y, z, R, r) => hypot(hypot(x, y) - R, z) - r;             // lies in the xy plane
export const disc = (x, y, z, R, h, r = .02) => { const a = hypot(x, y) - R + r, b = abs(z) - h + r; return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - r; };
/** Points along a Catmull-Rom curve. */
export const spline = (p, n) => Array.from({ length: n + 1 }, (_, k) => { const t = k / n * (p.length - 1), i = min(floor(t), p.length - 2), f = t - i, a = p[max(i - 1, 0)], b = p[i], c = p[i + 1], d = p[min(i + 2, p.length - 1)]; return b.map((v, q) => .5 * (2 * v + (c[q] - a[q]) * f + (2 * a[q] - 5 * v + 4 * c[q] - d[q]) * f * f + (3 * v - a[q] - 3 * c[q] + d[q]) * f ** 3)); });
/** Lathe: distance to a profile of [radius, y] points turned round the y axis. */
export const lathe = (pts, hard) => { if (!hard) pts = spline(pts, pts.length * 5); return (x, y, z) => {
  const r = hypot(x, z); let d = 1e9, s = 1;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j], [bx, by] = pts[i], ex = bx - ax, ey = by - ay, wx = r - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1)); d = min(d, hypot(wx - ex * t, wy - ey * t));
    if (ay > y !== by > y && r < ex * (y - ay) / (ey || 1e-9) + ax) s = -s;
  }
  return s * d;
}; };
/** A tube along points of [x, y, z, radius]. Leaves the place it found in tube.t. */
export const tube = (x, y, z, pts) => { let d = 1e9; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], t = clamp(((x - a[0]) * ex + (y - a[1]) * ey + (z - a[2]) * ez) / (ex * ex + ey * ey + ez * ez)), e = hypot(x - a[0] - ex * t, y - a[1] - ey * t, z - a[2] - ez * t) - mix(a[3], b[3], t); if (e < d) { d = e; tube.t = (i - 1 + t) / (pts.length - 1); } } return d; };
/** Turn a pair of coordinates by an angle. */
export const turn = (a, b, r) => { const s = sin(r), c = cos(r); return [a * c + b * s, b * c - a * s]; };
/** Fold an angle into n petals: returns [across, outwards, index]. */
export const petals = (x, y, n, off = 0) => { const a = atan2(x, y) + off, i = round(a / TAU * n), r = hypot(x, y), b = a - i * TAU / n; return [sin(b) * r, cos(b) * r, (i + n) % n]; };

export const pot = { d: 1e9, c: null, m: 0, colour: false };
/** Adds a part. k rounds the join. The colour can be a function, called only when somebody wants to know. */
export const part = (d, c, m, k = 0) => { if (d < pot.d) { if (pot.colour) pot.c = typeof c === 'function' ? c() : c; pot.m = m; } pot.d = k ? smin(pot.d, d, k) : min(pot.d, d); };
/** Cuts a hole; the walls of it take this colour. */
export const cut = (d, c, m, k = 0) => { if (-d > pot.d) { if (pot.colour) pot.c = typeof c === 'function' ? c() : c; pot.m = m; } pot.d = k ? smax(pot.d, -d, k) : max(pot.d, -d); };
