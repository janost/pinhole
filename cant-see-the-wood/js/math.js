// Vectors are plain arrays. In every animal and in the camera, x is forward, y is up and z is to the right.
export const { PI, sin, cos, abs, min, max, floor, ceil, round, sqrt, exp, hypot, atan2 } = Math, TAU = PI * 2;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, ramp = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, fract = x => x - floor(x);
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** Turns a towards the direction b by the angle t. a and b are at right angles. */
export const lean = (a, b, t) => add([a[0] * cos(t), a[1] * cos(t), a[2] * cos(t)], b, sin(t));
/** Moves x towards `to`. A higher rate is quicker, whatever the frame rate. */
export const chase = (x, to, rate, dt) => to + (x - to) * exp(-rate * dt);
/** Repeatable random numbers. */
export const dice = seed => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** The angle from b to a, between -PI and PI. */
export const bend = (a, b) => { const d = (a - b) % TAU; return d > PI ? d - TAU : d < -PI ? d + TAU : d; };

/** What the camera sees, as one matrix. */
export function lens(eye, yaw, pitch, f, aspect, near = .08, far = 160) {
  const F = [cos(yaw) * cos(pitch), sin(pitch), sin(yaw) * cos(pitch)], R = [-sin(yaw), 0, cos(yaw)], U = cross(R, F), a = f / aspect, c = (far + near) / (near - far), d = 2 * far * near / (near - far);
  return new Float32Array([a * R[0], f * U[0], -c * F[0], F[0], a * R[1], f * U[1], -c * F[1], F[1], a * R[2], f * U[2], -c * F[2], F[2], -a * dot(R, eye), -f * dot(U, eye), c * dot(F, eye) + d, -dot(F, eye)]);
}
