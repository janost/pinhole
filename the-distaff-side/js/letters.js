// The title, written in one length of yarn. Points for each letter; x-height is one, and a curve is drawn through them.
import { M, V, tan, max, min } from './maths.js';

const G = {
  T: [1.3, [[-0.25, 1.35], [-0.12, 1.85], [0.4, 2.02], [1.0, 1.86], [1.5, 2.0], [1.42, 2.32], [1.05, 2.22], [0.86, 1.6], [0.74, 0.8], [0.72, 0.22], [0.95, 0.0]]],
  h: [1.12, [[0.05, 0.25], [0.38, 0.95], [0.6, 1.75], [0.5, 2.18], [0.3, 1.95], [0.24, 1.1], [0.22, 0.08], [0.34, 0.6], [0.6, 0.98], [0.82, 0.86], [0.82, 0.35], [0.94, 0.02]]],
  e: [0.86, [[0.1, 0.22], [0.48, 0.52], [0.62, 0.84], [0.42, 1.0], [0.2, 0.74], [0.2, 0.3], [0.42, 0.0], [0.72, 0.1]]],
  d: [1.12, [[0.1, 0.3], [0.62, 0.92], [0.36, 0.98], [0.1, 0.62], [0.14, 0.16], [0.4, 0.0], [0.68, 0.4], [0.82, 1.3], [0.86, 2.15], [0.8, 1.3], [0.79, 0.4], [0.93, 0.02]]],
  i: [0.6, [[0.08, 0.28], [0.27, 0.95], [0.25, 0.38], [0.4, 0.0]], [[0.27, 1.42], [0.33, 1.52], [0.42, 1.48], [0.4, 1.38], [0.3, 1.38], [0.29, 1.46]]],
  s: [0.82, [[0.08, 0.2], [0.32, 0.62], [0.46, 1.08], [0.54, 0.7], [0.66, 0.34], [0.46, 0.02], [0.2, 0.1], [0.34, 0.06], [0.66, 0.0]]],
  t: [0.66, [[0.08, 0.3], [0.26, 1.0], [0.36, 1.72], [0.3, 1.0], [0.28, 0.32], [0.46, 0.0]], [[0.02, 1.24], [0.32, 1.27], [0.66, 1.34]]],
  a: [1.0, [[0.08, 0.3], [0.62, 0.9], [0.36, 0.98], [0.1, 0.62], [0.14, 0.16], [0.36, 0.0], [0.62, 0.36], [0.72, 0.94], [0.69, 0.35], [0.82, 0.02]]],
  f: [0.74, [[0.06, 0.25], [0.36, 0.95], [0.56, 1.75], [0.46, 2.16], [0.28, 1.9], [0.24, 1.0], [0.22, -0.1], [0.24, -0.78], [0.42, -0.9], [0.5, -0.45], [0.38, 0.02], [0.6, 0.06]]],
};

function spline(p, steps) {
  const o = []; for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < steps; k++) { const t = k / steps, a = p[max(0, i - 1)], b = p[i], c = p[i + 1], d = p[min(p.length - 1, i + 2)]; o.push([0, 1].map((j) => b[j] + 0.5 * t * (c[j] - a[j] + t * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + t * (3 * (b[j] - c[j]) + d[j] - a[j]))))); }
  o.push(p[p.length - 1]); return o;
}

// Lines of text to one long curve and a few short extra bits (dots and bars), in letter units.
// Between two lines the yarn runs off the right of the page and comes back on at the left.
export function write(lines, lead = 2.75) {
  const line = [], bits = [], breaks = []; let wide = 0;
  lines.forEach((text, row) => {
    const pts = [], y = -row * lead; let x = 0; if (row) pts.push([-4, y - 0.1], [-1.6, y - 0.12], [-0.3, y + 0.02]);
    for (const ch of text) { if (ch === ' ') { x += 0.62; continue; } const [w, path, bit] = G[ch]; for (const [a, b] of path) pts.push([x + a + b * 0.16, y + b]); if (bit) bits.push(bit.map(([a, b]) => [x + a + b * 0.16, y + b])); x += w; }
    if (row < lines.length - 1) pts.push([x + 0.9, y + 0.12], [x + 2.4, y - 0.05], [x + 5, y]);
    line.push(...spline(pts, 5)); breaks.push(line.length - 1); wide = max(wide, x);
  });
  return { line, breaks, bits: bits.map((b) => spline(b, 4)), wide };
}

// Hangs the writing in front of the camera. left and top are in screen halves, -1 to 1.
export function hang(text, view, aspect, left, top, width) {
  const cam = M.look(view.eye, view.aim), right = [cam[0], cam[4], cam[8]], up = [cam[1], cam[5], cam[9]], ahead = [-cam[2], -cam[6], -cam[10]], dist = view.focus * 1.12, half = dist * tan(view.fov / 2), k = width * 2 * half * aspect / text.wide;
  const at = ([x, y]) => V.add(V.add(V.add(view.eye, V.mul(ahead, dist)), V.mul(right, left * half * aspect + x * k)), V.mul(up, top * half + (y - 2.2) * k));
  return { line: text.line.map(at), breaks: text.breaks.slice(0, -1), bits: text.bits.map((b) => b.map(at)), k };
}
