// Putting a thing on a face: which way up, how big, and how the face underneath moves.
const RAD = Math.PI / 180;
/** The axes, size and place of whatever fills a slot. Things have their best side on +z and their long side on +y. */
export function frame(s, spec) {
  const [, size, turn = 0, tip = 0, loose = 22] = spec, { n, t } = s, side = s.p[0] < 0 ? -1 : 1;
  const u = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]];
  const a = (turn * side + (s.fixed || spec.length > 2 ? 0 : (s.seed * 2 - 1) * loose)) * RAD, c = Math.cos(a), k = Math.sin(a), ct = Math.cos(tip * RAD), st = Math.sin(tip * RAD), x = [], y = [], z = [];
  for (let i = 0; i < 3; i++) { const X = u[i] * c - t[i] * k, Y = u[i] * k + t[i] * c; x[i] = X; y[i] = Y * ct + n[i] * st; z[i] = n[i] * ct - Y * st; }
  return { x, y, z, p: s.p, s: s.r * size };
}
