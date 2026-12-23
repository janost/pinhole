// Curves and the mason's lettering. The workshop uses them to draw the days, the page to paint the plaster.
export const TAU = Math.PI * 2;
const { sin, cos, PI, hypot, atan2, max, min } = Math;

export function spline(p, closed = true, k = 8) { // centripetal enough: Catmull-Rom
  const n = p.length, out = [], g = i => closed ? p[(i + n) % n] : p[max(0, min(n - 1, i))];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t; out.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); }
  }
  if (!closed) out.push(p[n - 1]); return out;
}
// A limb: a line whose width changes along it. Points are [x, y, width].
export function limb(p, k = 8) {
  const s = [], n = p.length, g = i => p[max(0, min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) { const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; for (let j = 0; j <= k; j++) { if (j === k && i < n - 2) break; const t = j / k, t2 = t * t, t3 = t2 * t; s.push([0, 1, 2].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); } }
  const L = [], M = [];
  s.forEach((q, i) => { const a = s[max(0, i - 1)], b = s[min(s.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, w = max(.05, q[2]) / 2, nx = -(b[1] - a[1]) / l * w, ny = (b[0] - a[0]) / l * w; L.push([q[0] + nx, q[1] + ny]); M.push([q[0] - nx, q[1] - ny]); });
  const cap = (q, from) => { const w = max(.05, q[2]) / 2, o = []; for (let i = 1; i < 6; i++) o.push([q[0] + w * cos(from - i / 6 * PI), q[1] + w * sin(from - i / 6 * PI)]); return o; };
  const e = s[s.length - 1], a = s[0], an = atan2(L[L.length - 1][1] - e[1], L[L.length - 1][0] - e[0]), am = atan2(M[0][1] - a[1], M[0][0] - a[0]);
  return [...L, ...cap(e, an), ...M.reverse(), ...cap(a, am)];
}
export const arc = (x, y, rx, ry, a, b, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * PI / 180; return [x + rx * cos(t), y + ry * sin(t)]; });
export const shift = (p, x, y) => p.map(q => [q[0] + x, q[1] + y, q[2]]);

// One stroke wide, cap height 1: [width, ...strokes]
const G = {
  A: [.74, [[0, 0], [.37, 1], [.74, 0]], [[.14, .4], [.37, .2], [.6, .4]]],
  B: [.58, [[0, 0], [0, 1]], [[0, 1], ...arc(.26, .765, .24, .235, 90, -90, 10), [0, .53]], [[0, .53], ...arc(.3, .265, .28, .265, 90, -90, 10), [0, 0]]],
  C: [.74, arc(.46, .5, .46, .5, 52, 308)],
  D: [.7, [[0, 0], [0, 1]], [[0, 1], ...arc(.24, .5, .46, .5, 90, -90, 14), [0, 0]]],
  E: [.52, [[.52, 1], [0, 1], [0, 0], [.52, 0]], [[0, .52], [.42, .52]]],
  F: [.5, [[.5, 1], [0, 1], [0, 0]], [[0, .52], [.4, .52]]],
  G: [.8, [...arc(.46, .5, .46, .5, 52, 338), [.86, .44], [.56, .44]]],
  H: [.7, [[0, 0], [0, 1]], [[.7, 0], [.7, 1]], [[0, .52], [.7, .52]]],
  I: [0, [[0, 0], [0, 1]]],
  J: [.34, [[.34, 1], [.34, .24], ...arc(.14, .24, .2, .24, 0, -110, 8)]],
  K: [.6, [[0, 0], [0, 1]], [[.58, 1], [0, .44]], [[.18, .6], [.62, 0]]],
  L: [.5, [[0, 1], [0, 0], [.5, 0]]],
  M: [.86, [[0, 0], [.1, 1], [.43, .25], [.76, 1], [.86, 0]]],
  N: [.7, [[0, 0], [0, 1], [.7, 0], [.7, 1]]],
  O: [.9, arc(.45, .5, .45, .5, 90, 450)],
  P: [.55, [[0, 0], [0, 1]], [[0, 1], ...arc(.28, .74, .27, .26, 90, -90, 10), [0, .48]]],
  R: [.6, [[0, 0], [0, 1]], [[0, 1], ...arc(.28, .74, .27, .26, 90, -90, 10), [0, .48]], [[.24, .48], [.62, 0]]],
  S: [.52, [...arc(.27, .75, .25, .25, 40, 270, 12), ...arc(.27, .25, .26, .25, 90, -140, 12)]],
  T: [.68, [[0, 1], [.68, 1]], [[.34, 1], [.34, 0]]],
  U: [.7, [[0, 1], [0, .36], ...arc(.35, .36, .35, .36, 180, 360, 12), [.7, 1]]],
  V: [.7, [[0, 1], [.35, 0], [.7, 1]]],
  W: [1, [[0, 1], [.25, 0], [.5, .85], [.75, 0], [1, 1]]],
  X: [.68, [[0, 0], [.68, 1]], [[0, 1], [.68, 0]]],
  Y: [.7, [[0, 1], [.35, .48], [.7, 1]], [[.35, .48], [.35, 0]]],
  Z: [.62, [[0, 1], [.62, 1], [0, 0], [.62, 0]]],
  ',': [.04, [[.06, .1], [0, -.14]]], '.': [0, [[0, 0], [0, .06]]], "'": [0, [[0, 1], [0, .78]]], ' ': [.24], '·': [.1],
};
export function measure(text, gap) { return [...text].reduce((w, c) => w + G[c][0] + gap, -gap); }
// Calls stroke(points) for every stroke of a line of lettering of cap height 1, centred on 0.
export function letters(text, gap, stroke, stop) { let x = -measure(text, gap) / 2; for (const c of text) { const [w, ...s] = G[c]; for (const p of s) stroke(shift(p, x, 0)); if (c === '·') stop?.(x + w / 2, .5); x += w + gap; } }
