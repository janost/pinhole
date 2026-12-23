export const { sin, cos, min, max, abs, sqrt, hypot, PI, exp, floor, atan2, random, pow } = Math, TAU = PI * 2;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
export const step = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/* quaternions, xyzw */
export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qrot = (q, v) => { const x = 2 * (q[1] * v[2] - q[2] * v[1]), y = 2 * (q[2] * v[0] - q[0] * v[2]), z = 2 * (q[0] * v[1] - q[1] * v[0]); return [v[0] + q[3] * x + q[1] * z - q[2] * y, v[1] + q[3] * y + q[2] * x - q[0] * z, v[2] + q[3] * z + q[0] * y - q[1] * x]; };
export const qaxis = (a, r) => { const s = sin(r / 2); return [a[0] * s, a[1] * s, a[2] * s, cos(r / 2)]; };
export const qnorm = q => { const l = hypot(...q) || 1; return q.map(v => v / l); };
/** Part of a rotation. Good enough for the small ones used here. */
export const qpart = (q, w) => qnorm([q[0] * w, q[1] * w, q[2] * w, mix(1, q[3], w)]);
export const qaxes = (x, y, z) => { const t = x[0] + y[1] + z[2]; let q; if (t > 0) { const s = .5 / sqrt(t + 1); q = [(y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, .25 / s]; } else if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * sqrt(1 + x[0] - y[1] - z[2]); q = [.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; } else if (y[1] > z[2]) { const s = 2 * sqrt(1 + y[1] - x[0] - z[2]); q = [(y[0] + x[1]) / s, .25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; } else { const s = 2 * sqrt(1 + z[2] - x[0] - y[1]); q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, .25 * s, (x[1] - y[0]) / s]; } return qnorm(q); };
/** Turns +z to face a direction, keeping y as upright as it can. */
export const qface = (z, up = [0, 1, 0]) => { z = norm(z); const x = norm(cross(up, z)); return qaxes(x, cross(z, x), z); };
export const qslerp = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; return qnorm(a.map((v, i) => mix(v, b[i] * s, t))); };
/* column-major matrices */
export const mmul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
export const perspective = (th, asp, n, f) => new Float32Array([1 / (th * asp), 0, 0, 0, 0, 1 / th, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
export const ortho = (r, n, f) => new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]);
export const look = (eye, at, up = [0, 1, 0]) => { const z = norm(sub(eye, at)), x = norm(cross(up, z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]); };
