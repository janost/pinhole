// The ground, the stream and what grows there. The wood is a square that repeats, so there is no edge to walk off.
import { PI, TAU, sin, cos, abs, min, max, sqrt, exp, floor, round, hypot, mix, ramp, clamp, dice, norm, sub, add, cross, lerp } from './math.js';
export const SPAN = 72, WATER = -.45, K = TAU / SPAN; const L = SPAN;
export const wrap = a => a - L * round(a / L);

/** Where the middle of the stream is, and how far a point is from it. */
export const streamAt = x => 52 + 4.5 * sin(K * x + .5) + 2 * sin(3 * K * x + 1), slope = x => K * (4.5 * cos(K * x + .5) + 6 * cos(3 * K * x + 1));
export const fromStream = (x, z) => { const m = slope(x); return wrap(z - streamAt(x)) / sqrt(1 + m * m); };
export function height(x, z) { const d = abs(fromStream(x, z)), a = K * x, b = K * z; return (.8 * sin(2 * a + b + 1.3) + .5 * sin(3 * b - a + .4) + .3 * sin(5 * a + 3 * b + 2) + .12 * sin(9 * a - 7 * b) + .05 * sin(17 * a + 13 * b + 1) + .04 * sin(23 * b - 15 * a)) * ramp(1.6, 9, d) - .9 * exp(-d * d / 6.5); }
/* the same sums for the graphics card */
export const LAND = `const float L = ${L}.0, K = ${K};
float streamAt(float x) { return 52. + 4.5 * sin(K * x + .5) + 2. * sin(3. * K * x + 1.); } float slope(float x) { return K * (4.5 * cos(K * x + .5) + 6. * cos(3. * K * x + 1.)); }
float land(vec2 p) { float m = slope(p.x), e = p.y - streamAt(p.x), d = abs(e - L * round(e / L)) / sqrt(1. + m * m), a = K * p.x, b = K * p.y; return (.8 * sin(2. * a + b + 1.3) + .5 * sin(3. * b - a + .4) + .3 * sin(5. * a + 3. * b + 2.) + .12 * sin(9. * a - 7. * b) + .05 * sin(17. * a + 13. * b + 1.) + .04 * sin(23. * b - 15. * a)) * smoothstep(1.6, 9., d) - .9 * exp(-d * d / 6.5); }
/* A gust: which way it blows, how hard, and how far its front has got. */
float gust(vec2 p, vec4 g) { if (g.z == 0.) return 0.; float s = dot(p, g.xy) - g.w; return g.z * exp(-s * s / 40.) * (.7 + .5 * sin(s * 1.7 + p.x * .6)); }`;

/** A bent tube through some points. The fourth number of a vertex is how much it gives in the wind. */
export function tube(m, pts, radii, sides, give = 0) {
  const at = m.v.length / 4, n = pts.length; let side = [0, 0, 1];
  pts.forEach((p, j) => { const d = norm(sub(pts[min(j + 1, n - 1)], pts[max(j - 1, 0)])); if (abs(d[2]) > .95) side = [1, 0, 0]; const a = norm(cross(d, side)), b = cross(d, a); for (let s = 0; s < sides; s++) { const t = s / sides * TAU, r = typeof radii[j] === 'function' ? radii[j](t) : radii[j]; m.v.push(p[0] + r * (a[0] * cos(t) + b[0] * sin(t)), p[1] + r * (a[1] * cos(t) + b[1] * sin(t)), p[2] + r * (a[2] * cos(t) + b[2] * sin(t)), give * (.3 + .7 * j / (n - 1))); } });
  for (let j = 0; j < n - 1; j++) for (let s = 0; s < sides; s++) { const a = at + j * sides + s, b = at + j * sides + (s + 1) % sides; m.i.push(a, b, a + sides, b, b + sides, a + sides); }
  return m;
}
function tree(seed) {
  const r = dice(seed), m = { v: [], i: [] }, tall = 9 + r() * 5, wide = .2 + r() * .17, way = r() * TAU, tilt = r() * .09, wob = r() * 6, N = 11, spine = t => [cos(way) * tilt * t * t * tall + .16 * sin(t * 5 + wob), t * tall - .3, sin(way) * tilt * t * t * tall + .16 * sin(t * 4 + wob * 2)], lobes = 3 + floor(r() * 3), turn = r() * 6;
  const thick = t => wide * (1 - .78 * t), pts = [], radii = []; for (let j = 0; j < N; j++) { const t = (j / (N - 1)) ** 1.5; pts.push(spine(t)); const y = t * tall, flare = exp(-y / .34); radii.push(a => thick(t) * (1 + flare * (.7 + .55 * cos(a * lobes + turn)))); } tube(m, pts, radii, 9);
  const limb = (from, dir, long, r0, level) => { const p = [from]; let d = dir; for (let j = 1; j <= 4; j++) { d = norm([d[0] + (r() - .5) * .5, d[1] + .10 + (r() - .5) * .35, d[2] + (r() - .5) * .5]); p.push(add(p[j - 1], d, long / 4)); } tube(m, p, [1, .8, .62, .45, .22].map(k => k * r0), level ? 4 : 6, level ? .8 : .35); if (!level) for (let j = 1; j < 4; j++) if (r() < .85) { const s = r() < .5 ? -1 : 1, a = norm(sub(p[j + 1], p[j])), c = norm(cross(a, [0, 1, 0])); limb(p[j], norm(add(add(a, c, s * .9), [0, 1, 0], .3)), long * (.35 + r() * .25), r0 * .5, 1); } };
  const many = 7 + floor(r() * 5); for (let k = 0; k < many; k++) { const t = .17 + .75 * (k + r() * .8) / many, a = way + k * 2.4 + r(), up = .15 + t * .7; limb(spine(t), norm([cos(a), up, sin(a)]), (1.6 + r() * 2.2) * (1.15 - t * .7), thick(t) * .42 + .015, 0); }
  return m;
}
/** A lumpy ball, for boulders, tussocks and bushes. */
function lump(seed, squash, rough) { const r = dice(seed), m = { v: [], i: [] }, a = r() * 6, b = r() * 6, R = 9, S = 14; for (let j = 0; j <= R; j++) for (let s = 0; s <= S; s++) { const u = j / R * PI, w = s / S * TAU, d = [sin(u) * cos(w), cos(u), sin(u) * sin(w)], k = 1 + rough * (sin(d[0] * 3 + a) * sin(d[1] * 4 + b) + .5 * sin(d[2] * 6 + a) * sin(d[0] * 5)); m.v.push(d[0] * k, d[1] * k * squash + squash * .3, d[2] * k, 0); } for (let j = 0; j < R; j++) for (let s = 0; s < S; s++) { const p = j * (S + 1) + s, q = p + S + 1; m.i.push(p, p + 1, q, q, p + 1, q + 1); } return m; }
/** Bracken: a dozen stalks that arch over. */
function fern(seed) { const r = dice(seed), m = { v: [], i: [] }; for (let k = 0; k < 11; k++) { const a = k / 11 * TAU + r() * .4, long = .55 + r() * .4, p = []; for (let j = 0; j <= 5; j++) { const t = j / 5; p.push([cos(a) * long * t, long * (1.15 * t - .85 * t * t) - .05, sin(a) * long * t]); } const c = [-sin(a), 0, cos(a)], at = m.v.length / 4; p.forEach((q, j) => { const w = .085 * sin(PI * min(1, .12 + j / 5 * .9)); for (const s of [-1, 1]) m.v.push(...add(q, c, s * w), .5 * j / 5); }); for (let j = 0; j < 5; j++) { const o = at + j * 2; m.i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } } return m; }
function log(seed) { const r = dice(seed), m = { v: [], i: [] }; tube(m, [-2.2, -1.2, 0, 1.3, 2.4].map((x, j) => [x, .16 + .05 * sin(x + seed), .12 * sin(x * 1.3)]), [.26, .24, .23, .21, .17], 9); tube(m, [[.6, .2, 0], [.8, .6, .25], [.9, .9, .3]], [.07, .05, .03], 5); return m; }

export const KINDS = [11, 23, 37, 41, 59].map(tree).concat([lump(3, .62, .28), lump(8, .5, .2), fern(5), log(2)]), TREES = 5;

/** Everything rooted: { x, z, turn, size, kind, r }. r is how much room it takes up at your height. */
export function plant() {
  const r = dice(1871), all = [], glades = [[36, 20, 6.5], [10, 60, 6], [62, 8, 5], [14, 26, 4.5], [55, 36, 5]], thick = (x, z) => .5 + .3 * sin(K * (2 * x - 3 * z) + 1) + .3 * sin(K * (5 * z + x)); let tries = 0;
  const open = (x, z, gap) => abs(fromStream(x, z)) > 3 && glades.every(([a, b, c]) => hypot(wrap(x - a), wrap(z - b)) > c) && all.every(t => t.kind >= TREES || hypot(wrap(x - t.x), wrap(z - t.z)) > gap);
  while (tries++ < 5000) { const x = r() * L, z = r() * L; if (open(x, z, mix(3.9, 1.75, thick(x, z) + r() * .3))) { const size = .75 + r() * .6, kind = floor(r() * TREES); all.push({ x, z, turn: r() * TAU, size, kind, r: .34 * size }); } }
  for (let k = 0; k < 620; k++) { const x = r() * L, z = r() * L, d = abs(fromStream(x, z)), p = r(), kind = d < 3.4 ? 5 : p < .16 ? 5 : p < .3 ? 6 : p < .955 ? 7 : 8, size = kind === 5 ? .2 + r() * r() * .8 : kind === 6 ? .22 + r() * .35 : kind === 7 ? .6 + r() * .6 : .8 + r() * .5; if (kind === 8 && (d < 5 || glades.some(([a, b, c]) => hypot(wrap(x - a), wrap(z - b)) < c))) continue; all.push({ x, z, turn: r() * TAU, size, kind, r: kind === 5 && size > .5 ? size * .8 : 0 }); }
  return all;
}
