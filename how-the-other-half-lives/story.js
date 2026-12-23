// What happens when, and what is said about it.
import { evert } from './evert.js';

const HALF = Math.PI / 2, { sin, cos, atan2, hypot, min, max, PI } = Math;
export const ss = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const mix = (a, b, t) => a + (b - a) * t;
const lerp = (a, b, t) => a.map((x, i) => mix(x, b[i], t));

// A smooth curve through [time, value] pairs that never overshoots.
function curve(keys) {
  const n = keys.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 || i === n - 1 || d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => {
    if (x <= keys[0][0]) return keys[0][1];
    if (x >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0; while (x > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], t = (x - keys[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * keys[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * keys[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

// The turning takes this many seconds.
export const LENGTH = 104;
const push = curve([[13, 0], [23, .28], [28, .362], [33, .405], [39, .462], [43, .497], [47, .503], [51, .54], [55, .59], [59, .635], [62, .70], [70, 1]]);
const lift = curve([[8, 0], [21, .22], [61, .22], [70, 0]]);
export const shapeAt = x => [ss(0, 14, x) * (1 - ss(92, 104, x)), push(x), ss(68, 82, x), ss(80, 95, x)];
export const sunAt = x => [0, 0, lift(x)];
// Low suns are golden: d is how far the sun is from the nearer of the two squares.
export function sunColour(x) {
  const z = lift(x), k = shapeAt(x), n = 1 - 2 * k[1], d = min(Math.abs(z - n), Math.abs(z + n)), t = ss(.0, .26, d);
  return lerp([1, .58, .24], [1, .93, .80], t);
}

/* ── places to look from ── */
// Every camera keeps the same way up. Both squares do too: one goes down while the other comes up.
export const polar = (al, ph, pole) => [sin(al) * cos(ph), sin(al) * sin(ph), pole * cos(al)];
const NIGHT = { pole: 1, ph: PI }, NOON = { pole: -1, ph: PI * 1.125 };
export const TOWNS = { night: NIGHT, noon: NOON };

// Standing on the edge of a square, over the avenue, looking at the well, or a little above it.
export function square(who, k, { back = .285, high = .078, up = -.06, fov = .92 } = {}) {
  const p = evert(polar(back, who.ph, who.pole), k), c = evert(polar(.0621, who.ph, who.pole), k);
  return { eye: [p[0], p[1], p[2] + high], yaw: atan2(-p[1], -p[0]), pitch: atan2(c[2] + .03 - p[2] - high, hypot(p[0], p[1])) + up, fov, focus: hypot(p[0], p[1]) - .02, blur: .28, ground: c[2], near: 1 };
}
export function afar(az, el, D) {
  return { eye: [D * cos(el) * cos(az), D * cos(el) * sin(az), D * sin(el)], yaw: az + PI, pitch: -el, fov: .62, focus: max(.5, D - .7), blur: .10, ground: 0, near: 0 };
}
const turn = (a, b, t) => { let d = (b - a) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return a + d * t; };
// Between two cameras. With a point to go by way of, the camera keeps its eye on whatever lies between the two subjects.
const facing = c => [cos(c.pitch) * cos(c.yaw), cos(c.pitch) * sin(c.yaw), sin(c.pitch)];
export function blend(a, b, t, via) {
  const eye = via ? lerp(lerp(a.eye, via, t), lerp(via, b.eye, t), t) : lerp(a.eye, b.eye, t);
  let yaw = turn(a.yaw, b.yaw, t), pitch = mix(a.pitch, b.pitch, t);
  if (via) {
    const at = c => { const f = facing(c), d = c.near ? c.focus : hypot(...c.eye); return c.eye.map((x, i) => x + f[i] * d); }, to = lerp(at(a), at(b), t), d = to.map((x, i) => x - eye[i]);
    yaw = atan2(d[1], d[0]); pitch = atan2(d[2], hypot(d[0], d[1]));
  }
  return { eye, yaw, pitch, fov: mix(a.fov, b.fov, t), focus: 1 / mix(1 / a.focus, 1 / b.focus, t), blur: mix(a.blur, b.blur, t), ground: mix(a.ground, b.ground, t), near: mix(a.near, b.near, t) };
}

// The way between a square and far off: outwards over the hills, not through them.
export const above = near => [near.eye[0] * 4.2, near.eye[1] * 4.2, near.eye[2] + 1];

// From the square on top, down its well, past the sun, to the square at the bottom. u runs 0..1.
const DIVE = {
  r: curve([[0, 1], [.24, .10], [.34, .0], [.42, 0], [.60, .42], [.80, .92], [1, 1]]),
  z: curve([[0, 1], [.12, 1.20], [.26, 1.17], [.40, .93], [.60, .10], [.80, -.62], [1, -1]]),
  pitch: curve([[0, 0], [.22, 1], [.56, 1], [.86, .22], [1, 0]]),
};
export function dive(top, bottom, u) {
  const t = ss(.3, .8, u), a = [cos(turn(top.yaw, bottom.yaw, t)), sin(turn(top.yaw, bottom.yaw, t))], R = mix(hypot(top.eye[0], top.eye[1]), hypot(bottom.eye[0], bottom.eye[1]), t) * DIVE.r(u);
  const z = DIVE.z(u), hi = top.eye[2], lo = bottom.eye[2], down = DIVE.pitch(u);
  const eye = [-a[0] * R, -a[1] * R, z > 1 ? hi + (z - 1) : mix(lo, hi, (z + 1) / 2)];
  return { eye, yaw: atan2(a[1], a[0]), pitch: mix(mix(top.pitch, bottom.pitch, t), -HALF + .02, down), fov: mix(.92, 1.15, ss(.1, .5, u) * (1 - ss(.7, 1, u))), focus: mix(.28, 1, ss(.1, .3, u) * (1 - ss(.7, 1, u))), blur: mix(.34, .12, ss(0, .2, u) * (1 - ss(.8, 1, u))), ground: z > .97 ? 1 : -1, near: 1 };
}

// The camera while the ground is turning. Going forward it starts in the outside's square, watches the sun come up,
// changes squares while the two are one, and goes up with the inside's to watch the sun go down.
export function follow(x, forward, time, view) {
  const k = shapeAt(x), az = 1.15 + .028 * x + .012 * time, swap = ss(46.5, 51, x), meet = ss(38, 43, x) * (1 - ss(49, 54, x));
  const at = who => square(who, k, { up: mix(-.06, .10, ss(30, 37, x) * (1 - ss(57, 62, x))) - .12 * meet + .07 * ss(51, 55, x) * (1 - ss(56, 60, x)), back: .285 - .035 * ss(38, 43, x), high: .078 + .012 * meet - .014 * ss(52, 58, x) + .05 * sin(PI * swap) });
  const near = view.near(swap <= 0 ? at(NIGHT) : swap >= 1 ? at(NOON) : blend(at(NIGHT), at(NOON), swap));
  const el = mix(mix(.42, .62, ss(4, 16, x)), mix(.50, .34, ss(74, 96, x)), ss(58, 74, x));
  const D = mix(3.7, 3.9, ss(0, 14, x)) - .45 * ss(76, 87, x) * (1 - ss(92, 102, x)) - .35 * ss(62, 74, x) * (1 - ss(76, 87, x));
  const far = view.far(az, el, D), out = ss(2, 8, x) * (1 - ss(16, 23, x)) + ss(63, 70, x);
  if (out <= 0) return near;
  if (out >= 1) return far;
  return blend(near, far, out, above(near));
}

// Birds: [height of the square they are over, seconds since they were disturbed, how much of them there is].
export function flockAt(x) {
  const n = 1 - 2 * push(x);
  if (x < 30) return [-1, 60, 1 - ss(1, 9, x)];
  if (x < 80) return [n, x - 31, 1 - ss(58, 63, x)];
  return [-1, 60, ss(98, 103, x)];
}
