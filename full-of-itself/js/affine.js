// Affine maps of the plane as [a, b, c, d, e, f], in the order canvas uses: x' = ax + cy + e, y' = bx + dy + f.

export const ONE = [1, 0, 0, 1, 0, 0];
export const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const det = m => m[0] * m[3] - m[1] * m[2];
export const size = m => Math.sqrt(Math.abs(det(m)));
export const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export const inv = m => { const k = 1 / det(m), a = m[3] * k, b = -m[1] * k, c = -m[2] * k, d = m[0] * k; return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])]; };

/** The steady motion that arrives at m after one unit of time: exp(log(m)) = m. Null when there is none (a mirror image, or half a turn exactly). */
export function log(m) {
  const D = det(m); if (D <= 1e-12) return null;
  const s = Math.sqrt(D), h = (m[0] + m[3]) / 2 / s; if (h <= -.9999) return null;
  const q = h < 1 ? Math.acos(h) : Math.acosh(h), k = q < 1e-5 ? 1 : h < 1 ? q / Math.sin(q) : q / Math.sinh(q), ls = Math.log(s);
  const a = k * (m[0] / s - h) + ls, b = k * m[1] / s, c = k * m[2] / s, d = k * (m[3] / s - h) + ls;
  // the shift: u = L (M - 1)^-1 t, which tends to t when the linear part tends to 1
  const p = m[0] - 1, r = m[3] - 1, z = p * r - m[1] * m[2]; if (Math.abs(z) < 1e-9) return [a, b, c, d, m[4], m[5]];
  const x = (r * m[4] - m[2] * m[5]) / z, y = (p * m[5] - m[1] * m[4]) / z;
  return [a, b, c, d, a * x + c * y, b * x + d * y];
}

/** exp of a small step, good to third order, which is plenty for one frame. */
export function step(g, dt) {
  const v = g.map(k => k * dt), sq = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5], m[1] * n[4] + m[3] * n[5]];
  const v2 = sq(v, v), v3 = sq(v, v2); return ONE.map((k, n) => k + v[n] + v2[n] / 2 + v3[n] / 6);
}
