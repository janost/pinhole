// The way round. One lap goes from the cat's eye, through the glass, over the village, in at the window and into the cat's eye,
// which is where it started, one world down. u runs 0..1 per lap; at REST the cat is simply looking at the globe.
import { add, sub, mul, mad, len, norm, lerp3, mix, clamp, smooth, qlook, slerp, qrot, TAU } from './math.js';
import { EYE } from './flesh.js';
import { nested, GLASS } from './world.js';

export const REST = .07;
const IN = .30;       // crossing the glass
const ENTRY = norm([.13, .36, .92]), SKIN = GLASS * 1.004;
// While you are off among the houses the cat comes closer and puts both paws on the glass.
export const curiosity = u => smooth(.34, .52, u) * (1 - smooth(.735, .815, u));

// Cat's-eye camera for a globe position and a pointer offset. brink leans it over the edge of the table.
export function catView(g, look, aspect, brink = 0) {
  const x = g[0], tall = aspect < 1 ? 1 / aspect : 1, back = .43 * mix(1, 1.12, clamp(tall - 1));
  const p = [x * .92 + .040 + look[0] * .035, .135 + look[1] * .016 + brink * .055 + .010 * clamp(tall - 1), g[2] + back + brink * .05];
  const t = [x * .86 + .045 + look[0] * .06, .128 + look[1] * .05 + .055 * clamp(tall - 1) - brink * .10, 0];
  return { p, q: qlook(sub(t, p)), fov: aspect < 1 ? clamp(2 * Math.atan(Math.tan(.30) / aspect), .72, 1.25) : .72 };
}
// The way down, in village coordinates: [u, position, looking at, turns]. The camera makes one whole turn on the green, and halfway
// through it is looking up at the sky.
let entry;
const KEYS = cat => {
  const e = add(cat.p, mul(qrot(cat.q, [-EYE[0], EYE[1], EYE[2]]), .01)), f = qrot(cat.q, [0, 0, 1]), sky = nested.down(add(cat.p, [0, -.050, 0]));
  return [
    [IN, null, [0, -3, -14], 0],
    [.40, [-5.5, 9.5, -38], [0, -2.5, -10], 0],
    [.48, [-3.6, 1.6, -24.5], [0, -2.2, -6], 0],
    [.545, [-2.9, -2.5, -15], [1.6, -2.4, -2], .06],
    [.615, [-1.75, -3.05, -6.6], sky, .5],
    [.70, [-1.05, -2.95, -5.9], sky, .5],
    [.775, [.35, -.7, -5.6], [.03, .25, 0], 1],
    [.835, [.10, .30, -1.35], [.0, .20, .3], 1],
    [.875, [.02, .215, -.16], [.01, .150, .6], 1],
    [.91, [.012, .212, .10], e, 1],
    [.95, mad(e, f, .115), e, 1],
    [.978, mad(e, f, .032), e, 1],
    [1.0, mad(e, f, .0125), e, 1],
  ].map((k, i, A) => { // aim as [yaw, pitch, 0], unwound
    const p = k[1] ?? entry, d = sub(k[2], p), y = Math.atan2(d[0], d[2]), t = k[3] * TAU; return [k[0], p, [y + TAU * Math.round((t - y) / TAU), Math.atan2(d[1], Math.hypot(d[0], d[2])), 0]];
  });
};
const hermite = (K, u, k) => { // Catmull-Rom over unevenly spaced keys
  let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], h = b[0] - a[0], t = clamp((u - a[0]) / h), z = K[i - 1], y = K[i + 2];
  const m0 = z ? mul(sub(b[k], z[k]), h / (b[0] - z[0])) : sub(b[k], a[k]), m1 = y ? mul(sub(y[k], a[k]), h / (y[0] - a[0])) : sub(b[k], a[k]);
  const t2 = t * t, t3 = t2 * t; return add(add(mul(a[k], 2 * t3 - 3 * t2 + 1), mul(m0, t3 - 2 * t2 + t)), add(mul(b[k], 3 * t2 - 2 * t3), mul(m1, t3 - t2)));
};
// Returns the camera for u, and how many worlds below the starting one it is (0 or 1).
export function lap(u, rest, S) {
  const g = S.globe.p, wide = Math.max(rest.fov, .95);
  if (u <= REST) return { ...rest, down: 0, slit: smooth(0, REST * .92, u) };
  if (u < IN) {
    const t = (u - REST) / (IN - REST), e = t * t * (3 - 2 * t) * .35 + t * .65, d0 = sub(rest.p, g), r0 = len(d0), r = r0 * Math.pow(SKIN / r0, e);
    const w = qrot(S.globe.q, ENTRY), dir = norm(lerp3(mul(d0, 1 / r0), w, smooth(0, .9, t))), p = mad(g, dir, r);
    const aim = nested.up([0, -3, -14]), q1 = qlook(sub(aim, p), qrot(S.globe.q, [0, 1, 0]));
    return { p, q: slerp(rest.q, q1, smooth(.02, .8, t)), fov: mix(rest.fov, wide, smooth(.3, 1, t)), down: 0, slit: 1 };
  }
  entry = nested.down(mad(g, qrot(S.globe.q, ENTRY), SKIN));
  const K = KEYS(S.cat), p = hermite(K, u, 1), [y, h] = hermite(K, u, 2);
  return { p, q: qlook([Math.sin(y) * Math.cos(h), Math.sin(h), Math.cos(y) * Math.cos(h)]), fov: mix(wide, .72, smooth(.84, .95, u)), down: 1, slit: 1 - smooth(.985, 1, u) };
}
