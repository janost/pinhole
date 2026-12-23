export const { sin, cos, tan, atan2, PI, abs, min, max, floor, ceil, round, pow, sqrt, exp, log, hypot, sign } = Math;
export const TAU = PI * 2;
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const bump = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));
export const damp = (a, b, rate, dt) => mix(b, a, exp(-rate * dt));

// Deterministic randomness, so that the same mother stands in the same place on every visit.
export const hash = (n) => { let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b); x = Math.imul(x ^ x >>> 13, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
export const random = (seed) => { let i = 0; const s = floor(hash(seed) * 1e9); return () => hash(s + i++ * 7919); };

const lattice = (x, y, s) => hash(Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ s);
export function noise(x, y, seed = 0) {
  const ix = floor(x), iy = floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return mix(mix(lattice(ix, iy, seed), lattice(ix + 1, iy, seed), u), mix(lattice(ix, iy + 1, seed), lattice(ix + 1, iy + 1, seed), u), v) * 2 - 1;
}
export const fbm = (x, y, seed, n = 4) => { let a = 0.5, s = 0; for (let i = 0; i < n; i++) { s += a * noise(x, y, seed + i * 17); x = x * 2.03 + 11.3; y = y * 2.03 - 7.1; a *= 0.5; } return s; };

export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => hypot(a[0], a[1], a[2]), norm: (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => a.map((x, i) => mix(x, b[i], t)),
};

// Column-major 4x4 matrices.
export const M = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  perspective(fovy, aspect, near, far, shiftX = 0, shiftY = 0) { const f = 1 / tan(fovy / 2), d = 1 / (near - far); return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, shiftX, shiftY, (far + near) * d, -1, 0, 0, 2 * far * near * d, 0]); },
  ortho(w, h, near, far) { const d = 1 / (near - far); return new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 2 * d, 0, 0, 0, (far + near) * d, 1]); },
  look(eye, at, up = [0, 1, 0]) {
    const z = V.norm(V.sub(eye, at)), x = V.norm(V.cross(up, z)), y = V.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1]);
  },
  invert(m) {
    const [a, b, c, d, e, f, g, h, i, j, k, l, n, o, p, q] = m, A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g,
      G = i * o - j * n, H = i * p - k * n, I = i * q - l * n, J = j * p - k * o, K = j * q - l * o, L = k * q - l * p, t = 1 / (A * L - B * K + C * J + D * I - E * H + F * G);
    return new Float32Array([(f * L - g * K + h * J) * t, (c * K - b * L - d * J) * t, (o * F - p * E + q * D) * t, (k * E - j * F - l * D) * t, (g * I - e * L - h * H) * t, (a * L - c * I + d * H) * t, (p * C - n * F - q * B) * t, (i * F - k * C + l * B) * t,
      (e * K - f * I + h * G) * t, (b * I - a * K - d * G) * t, (n * E - o * C + q * A) * t, (j * C - i * E - l * A) * t, (f * H - e * J - g * G) * t, (a * J - b * H + c * G) * t, (o * B - n * D - p * A) * t, (i * D - j * B + k * A) * t]);
  },
};
export const project = (m, p) => { const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, w]; };

// '#rrggbb' to linear light.
export const colour = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map((v) => pow(v / 255, 2.2)); };

// Values at uneven stations along the line, eased between them. Entries are [at, value]; values may be numbers, arrays or nested objects.
export function blend(a, b, t) {
  if (typeof a === 'number') return a + (b - a) * t;
  if (Array.isArray(a)) return a.map((x, i) => blend(x, b[i], t));
  const o = {}; for (const k in a) o[k] = blend(a[k], b[k], t); return o;
}
export function track(keys, ease = (t) => t * t * (3 - 2 * t)) {
  return (u) => {
    if (u <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (u < keys[i][0]) return blend(keys[i - 1][1], keys[i][1], ease((u - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
    return keys[keys.length - 1][1];
  };
}
