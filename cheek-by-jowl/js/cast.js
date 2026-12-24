import { POINTS, STROKES } from './shaders.js';

// A creature's outline is three curves, each used twice: D-P turned 60 degrees about P = 0, D'-Q turned 120 about Q, D''-R turned 180
// about R = 1. Whatever the three curves do, copies of the outline fit together. That is why everybody can move without anyone letting go.
const [N1, N2, N3] = [48, 48, 32], W0 = [.5, -Math.sqrt(3) / 2], W1 = [-.5, -Math.sqrt(3) / 2], Q = [1, -1 / Math.sqrt(3)], F = 1 / 8192;
const cm = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];

/** half: D-P (48 points), D'-Q without D' (47), D''-R without D'' (31), as whole numbers. one: 1 for the pose, 0 for its movement. */
function unfold(half, one) {
  const h = Array.from({ length: half.length / 2 }, (_, i) => [half[2 * i] * F, half[2 * i + 1] * F]), c1 = h.slice(0, N1), q = [Q[0] * one, Q[1] * one], P = [];
  const about = (z, c, w) => { const r = cm([z[0] - c[0], z[1] - c[1]], w); return [r[0] + c[0], r[1] + c[1]]; };
  P.push(...c1, [0, 0]); for (let i = N1 - 1; i >= 0; i--) P.push(cm(c1[i], W0));
  const c2 = [P.at(-1), ...h.slice(N1, N1 + N2 - 1)]; P.push(...c2.slice(1), q); for (let i = N2 - 1; i >= 0; i--) P.push(about(c2[i], q, W1));
  const c3 = h.slice(N1 + N2 - 1); P.push(...c3, [one, 0]); for (let i = N3 - 2; i >= 0; i--) P.push([2 * one - c3[i][0], -c3[i][1]]);
  return Float32Array.from(P.flat());
}

export class Creature {
  constructor(name, d) {
    this.name = name; this.out = d.out.map((h, i) => unfold(h, i ? 0 : 1)); this.inks = d.inks; this.line = d.line; this.sound = d.sound; this.lean = d.lean;
    this.ink = d.ink.map(s => s.map(v => v * F)); this.eyes = d.eyes.map(s => s.map(v => v * F));   // strokes: [a, b in three parts, radius a, radius b, kind]
    const all = [0, 1, 2, 3, 4, 5, 6, 7].flatMap(f => this.points(f * Math.PI / 4)), lo = [0, 1].map(j => Math.min(...all.map(z => z[j])) - .06), hi = [0, 1].map(j => Math.max(...all.map(z => z[j])) + .06); this.box = [...lo, ...hi];
  }
  points(f) { const c = Math.cos(f), s = Math.sin(f), [a, b, d] = this.out; return Array.from({ length: POINTS }, (_, i) => [a[2 * i] + c * b[2 * i] + s * d[2 * i], a[2 * i + 1] + c * b[2 * i + 1] + s * d[2 * i + 1]]); }
}

/** The box round two creatures, as corner and size. */
export const around = (A, B) => { const [a, b, c, d] = A.box.map((v, i) => (i < 2 ? Math.min : Math.max)(v, B.box[i])); return [a, b, c - a, d - b]; };

/** Writes the creature that is m of the way from A to B, at moment f of its step, into one row for the card. Returns its number of strokes. */
export function pose(rows, at, A, B, m, f) {
  const c = Math.cos(f), s = Math.sin(f), v = (o, i) => o[0][i] + c * o[1][i] + s * o[2][i], mix = m > 0 && m < 1; m = m * m * (3 - 2 * m);
  for (let i = 0; i < POINTS; i++) for (let j = 0; j < 2; j++) { const a = v(A.out, 2 * i + j); rows[at + 4 * i + j] = mix ? a + (v(B.out, 2 * i + j) - a) * m : m ? v(B.out, 2 * i + j) : a; }
  const C = m < .5 ? A : B, thin = mix ? 1 - 2 * Math.min(m, 1 - m) : 1; let n = 0, q = at + 4 * POINTS;
  for (const k of C.ink) {
    if (n >= STROKES) break; for (let j = 0; j < 4; j++) rows[q + j] = k[j] + c * k[4 + j] + s * k[8 + j];
    rows[q + 4] = k[12] * thin - .03 * (1 - thin); rows[q + 5] = k[13] * thin - .03 * (1 - thin); rows[q + 6] = Math.round(k[14] / F); q += 8; n++;
  }
  const e = at + 4 * (POINTS + 2 * STROKES), E = X => [0, 1].map(i => { const y = X.eyes[i] ?? X.eyes[0]; return y ? [y[0] + c * y[2] + s * y[4], y[1] + c * y[3] + s * y[5], X.eyes[i] ? y[6] : 0] : [.5, 0, 0]; }), a = E(A), b = E(B);
  for (let i = 0; i < 2; i++) { for (let j = 0; j < 2; j++) rows[e + 2 * i + j] = a[i][j] + (b[i][j] - a[i][j]) * m; rows[e + 4 + i] = a[i][2] + (b[i][2] - a[i][2]) * m; }
  return n;
}
