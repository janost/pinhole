// Small maths kit. Vectors are arrays, quaternions are [x, y, z, w], a bone is { q, p, s }: rotate, move, scale.
export const { PI, sin, cos, sqrt, abs, min, max, floor, exp, atan2, hypot, pow } = Math, TAU = PI * 2, GOLDEN = PI * (3 - sqrt(5));
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => add(a, b, -1), scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => hypot(a[0], a[1], a[2]);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => scale(a, 1 / (len(a) || 1));
// mulberry32
export const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// moves x towards y at a rate that does not depend on the frame time
export const ease = (x, y, rate, dt) => y + (x - y) * exp(-rate * dt);

export const turn = (axis, a) => { const s = sin(a / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, cos(a / 2)]; };
export const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], STILL = [0, 0, 0, 1];
export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qrot = (q, v) => { const t = scale(cross(q, v), 2); return add(add(v, t, q[3]), cross(q, t)); };
export const qnorm = q => { const l = hypot(...q) || 1; return q.map(x => x / l); };
export const qmix = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return qnorm(a.map((x, i) => mix(x, b[i] * s, t))); };
// The rotation that takes local y to `y` and local z as near as possible to `z`.
export const facing = (y, z) => {
  y = norm(y); let x = cross(y, z); if (len(x) < 1e-5) x = cross(y, abs(y[0]) < .9 ? X : Z); x = norm(x); z = cross(x, y);
  const [a, b, c, d, e, f, g, h, i] = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], t = a + e + i;
  if (t > 0) { const s = sqrt(t + 1) * 2; return [(h - f) / s, (c - g) / s, (d - b) / s, s / 4]; }
  if (a > e && a > i) { const s = sqrt(1 + a - e - i) * 2; return [s / 4, (b + d) / s, (c + g) / s, (h - f) / s]; }
  if (e > i) { const s = sqrt(1 + e - a - i) * 2; return [(b + d) / s, s / 4, (f + h) / s, (c - g) / s]; }
  const s = sqrt(1 + i - a - e) * 2; return [(c + g) / s, (f + h) / s, s / 4, (d - b) / s];
};

export const bone = (q = STILL, p = [0, 0, 0], s = 1) => ({ q, p, s });
export const apply = (b, v) => add(qrot(b.q, scale(v, b.s)), b.p);
export const join = (a, b) => ({ q: qmul(a.q, b.q), p: apply(a, b.p), s: a.s * b.s });
// a turn about a point
export const pivot = (q, at, s = 1) => ({ q, p: sub(at, qrot(q, scale(at, s))), s });

export const perspective = (fov, aspect, near, far) => { const f = 1 / Math.tan(fov / 2); return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]; };
export const viewFrom = (r, u, b, eye) => [r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -dot(r, eye), -dot(u, eye), -dot(b, eye), 1];
export const mul4 = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
