// Small numbers: easing, vectors, turns. A turn is a quaternion [x, y, z, w].
export const { PI, sin, cos, tan, atan2, acos, asin, exp, sqrt, abs, min, max, floor, ceil, round, hypot, sign, pow } = Math, TAU = PI * 2;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, fract = x => x - floor(x);
export const ramp = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
/** Moves a towards b, covering the same share of the gap per second at any frame rate. */
export const ease = (a, b, rate, dt) => a + (b - a) * (1 - exp(-rate * dt));
export const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const shuffled = (list, r = Math.random) => { const a = [...list]; for (let i = a.length; i > 1;) { const j = floor(r() * i--);[a[i], a[j]] = [a[j], a[i]]; } return a; };

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => hypot(...a), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

export const turn = (axis, a) => { const s = sin(a / 2), n = norm(axis); return [n[0] * s, n[1] * s, n[2] * s, cos(a / 2)]; };
export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const spin = (q, v) => { const u = [q[0], q[1], q[2]], t = cross(u, v).map(x => x * 2); return add(add(v, t, q[3]), cross(u, t)); };
/** The turn that takes the x, y and z axes to these three. */
export const facing = (x, y, z) => { const t = x[0] + y[1] + z[2]; if (t > 0) { const s = sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; } if (x[0] > y[1] && x[0] > z[2]) { const s = sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; } if (y[1] > z[2]) { const s = sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; } const s = sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; };

/** A camera at `eye` looking at `to`: its axes, its 4x4 for the shaders, and half its width and height at distance 1. */
export function camera({ eye, to, fov, roll = 0 }, aspect, near, far) {
  const z = norm(sub(eye, to)); let x = norm(cross(abs(z[1]) > .9995 ? [0, 0, -1] : [0, 1, 0], z)), y = cross(z, x); const c = cos(roll), s = sin(roll);[x, y] = [add(x.map(v => v * c), y, s), add(y.map(v => v * c), x, -s)];
  const h = tan(fov / 2), w = h * aspect, m = new Float32Array(16), row = (r, i, k) => { for (let j = 0; j < 3; j++) m[j * 4 + i] = r[j] * k; m[12 + i] = -dot(r, eye) * k; }, a = (far + near) / (near - far), b = 2 * far * near / (near - far);
  row(x, 0, 1 / w); row(y, 1, 1 / h); for (let j = 0; j < 3; j++) { m[j * 4 + 2] = z[j] * a; m[j * 4 + 3] = -z[j]; } m[14] = -dot(z, eye) * a + b; m[15] = dot(z, eye);
  return { eye, x, y, z, w, h, m, q: facing(x, y, z), at: (sx, sy, d) => add(add(add(eye, x, sx * w * d), y, sy * h * d), z, -d) };
}
/** The view of a light that shines along -dir on a box of half-size r around `mid`. */
export function lamp(dir, mid, r, deep = r * 3) {
  const z = norm(dir), x = norm(cross(abs(z[1]) > .99 ? [0, 0, -1] : [0, 1, 0], z)), y = cross(z, x), m = new Float32Array(16);
  const row = (v, i, k) => { for (let j = 0; j < 3; j++) m[j * 4 + i] = v[j] * k; m[12 + i] = -dot(v, mid) * k; }; row(x, 0, 1 / r); row(y, 1, 1 / r); row(z, 2, -1 / deep); m[15] = 1; return m;
}
