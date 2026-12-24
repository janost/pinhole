// Ways through the wood: lines on the ground that bend around the trunks, and lines through the air.
import { TREES, wrap, height } from './wood.js';
import { sin, cos, hypot, atan2, min, max, floor, clamp, mix, abs } from './math.js';

export class Line {
  /** pts: [x, z] or [x, z, height above ground]. */
  constructor(pts) {
    const P = []; const n = pts.length, g = i => pts[clamp(i, 0, n - 1)]; for (let i = 0; i < n - 1; i++) for (let j = 0; j < 8; j++) { const t = j / 8, [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; P.push(a.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t))); } P.push(pts[n - 1]);
    this.p = P; this.s = [0]; for (let i = 1; i < P.length; i++) this.s.push(this.s[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); this.long = this.s.at(-1);
  }
  spot(s) { const S = this.s, P = this.p, n = P.length; let i = 1, hi = n - 1; while (i < hi) { const m = (i + hi) >> 1; if (S[m] < s) i = m + 1; else hi = m; } const a = P[i - 1], b = P[i], t = (s - S[i - 1]) / (S[i] - S[i - 1] || 1); return a.map((x, k) => k < 2 || t >= 0 && t <= 1 ? x + (b[k] - x) * t : t < 0 ? x : b[k]); }
  /** Where the line is after s metres, and which way it is going: [x, z, angle]. It carries on straight past both ends. */
  at(s) { const a = this.spot(s - .15), b = this.spot(s + .15); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, atan2(b[1] - a[1], b[0] - a[0])]; }
  at3(s) { const p = this.spot(s); return [p[0], p[2], p[1]]; }
}
/** Moves points away from anything rooted, and their neighbours a little with them. room is the space to leave at each side. */
export function around(all, pts, room, ends = true) {
  const near = all.filter(t => t.r && pts.some(p => hypot(wrap(t.x - p[0]), wrap(t.z - p[1])) < 5)), P = pts.map(p => [...p]), off = pts.map(() => [0, 0]);
  for (let k = 0; k < 40; k++) { for (let i = ends ? 0 : 1; i < P.length - (ends ? 0 : 1); i++) for (const t of near) { const dx = -wrap(t.x - P[i][0]), dz = -wrap(t.z - P[i][1]), d = hypot(dx, dz) || .01, gap = t.r + room - d; if (gap > 0) { P[i][0] += dx / d * gap * .6; P[i][1] += dz / d * gap * .6; } } P.forEach((p, i) => { off[i] = [p[0] - pts[i][0], p[1] - pts[i][1]]; }); for (let i = 1; i < P.length - 1; i++) for (const c of [0, 1]) P[i][c] += ((off[i - 1][c] + off[i + 1][c]) / 2 - off[i][c]) * .3; } return P;
}
/** How much of a line can be seen from the eye, 0 to 1. */
export function seen(all, eye, pts) { const near = all.filter(t => t.r && hypot(wrap(t.x - eye[0]), wrap(t.z - eye[2])) < 14); let n = 0; for (const p of pts) { const dx = p[0] - eye[0], dz = p[1] - eye[2], d = hypot(dx, dz), ux = dx / d, uz = dz / d; if (!near.some(t => { const x = wrap(t.x - eye[0]), z = wrap(t.z - eye[2]), a = x * ux + z * uz; return a > .3 && a < d && abs(-x * uz + z * ux) < t.r * .9; })) n++; } return n / pts.length; }
/** The best of many ways across what you can see: about `far` metres away, starting on the side `from` (-1 is left). Both ends are out of sight, and it keeps off the ground right below you, which you can't see. */
export function across(all, cam, far, from, { room = .35, slant = .5, past = 2.5, tries = 26 } = {}) {
  const { eye, yaw, wide } = cam, fx = cos(yaw), fz = sin(yaw); let best = null, top = -9;
  for (let k = 0; k < tries; k++) { const d = far * (.85 + Math.random() * .35), tilt = (Math.random() * 2 - 1) * slant, n = 13, pts = []; for (let i = 0; i < n; i++) { const u = i / (n - 1) * 2 - 1, a = max(1.8, d + tilt * d * u * .5), w = -from * u * (max(d, a) * wide + past); pts.push([eye[0] + fx * a - fz * w, eye[2] + fz * a + fx * w]); } const P = around(all, pts, room), mid = P.slice(3, 10), low = max(...mid.map(p => (eye[1] - height(p[0], p[1])) / max(.5, (p[0] - eye[0]) * fx + (p[1] - eye[2]) * fz) / cam.tall)), score = seen(all, eye, mid) * 2 - abs(d - far) / far - max(0, low - .72) * 6; if (score > top) { top = score; best = P; } }
  return new Line(best);
}
