// Everything on the jar that a brush did once: the borders, and the clouds, which are painted here and drift later.
import { PI, TAU, sin, cos, min, max, hypot, clamp, mix, smooth, rng } from './math.js';
import { arcAt, prof, S } from './jar.js';

const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// A brush mark: a line through points with a width that swells and tapers. ink is the strength of the cobalt.
function brush(g, pts, w, ink = 1, taper = [.25, .35]) {
  const P = i => pts[clamp(i, 0, pts.length - 1)], out = [], n = max(8, (pts.length - 1) * 9), L = [], R = [];
  for (let i = 0; i <= n; i++) { const u = i / n * (pts.length - 1), k = min(pts.length - 2, u | 0), t = u - k; out.push([0, 1].map(j => .5 * (2 * P(k)[j] + (P(k + 1)[j] - P(k - 1)[j]) * t + (2 * P(k - 1)[j] - 5 * P(k)[j] + 4 * P(k + 1)[j] - P(k + 2)[j]) * t * t + (3 * P(k)[j] - P(k - 1)[j] - 3 * P(k + 1)[j] + P(k + 2)[j]) * t ** 3))); }
  for (let i = 0; i <= n; i++) { const a = out[max(0, i - 1)], b = out[min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy) || 1, t = i / n, q = w / 2 * (.12 + .88 * min(1, t / taper[0] || 1) ** .6 * min(1, (1 - t) / taper[1] || 1) ** .7) * (1 + .13 * sin(i * .9 + pts[0][0] * 40)); L.push([out[i][0] - dy / l * q, out[i][1] + dx / l * q]); R.push([out[i][0] + dy / l * q, out[i][1] - dx / l * q]); }
  g.fillStyle = `rgba(255,255,255,${ink})`; g.beginPath(); L.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); R.reverse().forEach(p => g.lineTo(...p)); g.closePath(); g.fill();
}
const spiral = (x, y, r, a, turns, s = 1, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, q = r * (1 - t * .86), b = a + s * t * turns * TAU; return [x + cos(b) * q, y + sin(b) * q]; });
const wash = (g, path, ink) => { g.fillStyle = `rgba(255,255,255,${ink})`; g.beginPath(); path(); g.fill(); };
const poly = (g, pts) => () => pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p));

export function borders(W) {
  const H = W / 2, c = make(W, H), g = c.getContext('2d', { willReadFrequently: true }), R = rng(11), kx = W / TAU, ky = H / S; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  // n copies of a motif around the jar between two heights. The motif is drawn in a box of w by h, in jar units.
  const band = (y0, y1, n, draw) => { const a = arcAt(y0), b = arcAt(y1), r = prof((a + b) / 2)[0], w = TAU * r / n; for (let i = -1; i <= n; i++) { g.setTransform(kx / r, 0, 0, ky, i * w * kx / r, a * ky); draw(w, b - a, i); } };
  const ring = (y, w, ink = .95) => { const a = arcAt(y), r = prof(a)[0]; g.setTransform(kx / r, 0, 0, ky, 0, a * ky); brush(g, Array.from({ length: 60 }, (_, i) => [i / 59 * TAU * r, .0016 * sin(i * 1.3 + y * 50)]), w, ink, [0, 0]); };
  // stiff leaves round the foot
  band(.13, .43, 22, (w, h, k) => { const o = q => [[w * (.03 + q), 0], [w * (.03 + q), h * .55], [w * (.14 + q * .8), h * (.80 - q)], [w * .5, h * (.98 - q * 1.6)], [w * (.86 - q * .8), h * (.80 - q)], [w * (.97 - q), h * .55], [w * (.97 - q), 0]];
    brush(g, o(0), .013, .95, [0, 0]); brush(g, o(.075), .005, .8, [0, 0]); wash(g, poly(g, [[w * .2, h * .02], [w * .2, h * .5], [w * .5, h * .78], [w * .8, h * .5], [w * .8, h * .02]]), .30);
    for (const f of [-1, 1]) { brush(g, spiral(w * (.5 + f * .13), h * .40, w * .135, f > 0 ? PI : 0, 1.25, -f), .010, .95, [.1, .5]); brush(g, [[w * .5, h * .06], [w * (.5 + f * .12), h * .14], [w * (.5 + f * .19), h * .27]], .012, .9); } brush(g, [[w * .5, h * .03], [w * .5, h * .3], [w * .5, h * .68]], .014, .95, [.1, .7]); wash(g, () => g.arc(w * .5, h * .60, w * .055, 0, TAU), .9); });
  ring(.125, .012); ring(.105, .02); ring(.445, .014); ring(.462, .006);
  // lotus scroll on the shoulder
  band(1.665, 1.862, 10, (w, h, k) => { const up = k & 1 ? -1 : 1, m = h / 2, x = w * .5, y = m;
    // the vine rolls over and under; every hollow holds a spiral with leaves along its outside
    const vine = t => [w * t, m + up * h * .36 * cos(t * PI)]; brush(g, Array.from({ length: 13 }, (_, i) => vine(i / 12)), .015, .95, [0, 0]);
    for (const f of [-1, 1]) { const cx = x + f * w * .355, cy = m - f * up * h * -.10, sp = spiral(cx, cy, h * .25, f > 0 ? up * 2.2 : PI - up * 2.2 + PI * 0, 1.5, f * up, 22); brush(g, sp, .013, .95, [.05, .5]);
      for (let i = 1; i < 12; i += 2) { const p = sp[i], q = sp[i + 1], tx = q[0] - p[0], ty = q[1] - p[1], l = hypot(tx, ty) || 1, nx = (p[0] - cx), ny = (p[1] - cy), nl = hypot(nx, ny) || 1, L = h * (.21 - .011 * i), a = [tx / l, ty / l], n = [nx / nl, ny / nl]; const tip = [p[0] + n[0] * L * .62 + a[0] * L * .75, p[1] + n[1] * L * .62 + a[1] * L * .75]; if (tip[1] < h * .02 || tip[1] > h * .98) continue; brush(g, [p, [p[0] + n[0] * L * .55 + a[0] * L * .15, p[1] + n[1] * L * .55 + a[1] * L * .15], tip], .028, .82, [.35, .6]); } }
    // a lotus: two rings of petals round a boss
    for (const [n, r0, wd, ik] of [[11, .40, .075, .30], [7, .27, .070, .55]]) for (let i = 0; i < n; i++) { const a = i / n * TAU + (n & 7), r = h * r0, c = cos(a), q = sin(a), b = h * wd, P = [[x + c * h * .05, y + q * h * .05], [x + c * r * .62 - q * b, y + q * r * .62 + c * b], [x + c * r, y + q * r], [x + c * r * .62 + q * b, y + q * r * .62 - c * b]]; g.fillStyle = '#000'; g.beginPath(); poly(g, P)(); g.fill(); wash(g, poly(g, P), ik); brush(g, [P[0], P[1], P[2]], .0075, .95, [.1, .1]); brush(g, [P[0], P[3], P[2]], .0075, .95, [.1, .1]); }
    wash(g, () => g.arc(x, y, h * .095, 0, TAU), .95); });
  ring(1.655, .012); ring(1.640, .006); ring(1.875, .014); ring(1.888, .006);
  // a key fret round the neck
  band(1.965, 2.085, 26, (w, h) => { const u = w / 6, v = h / 6; const L = [[0, 5.3], [5, 5.3], [5, 1.4], [1.7, 1.4], [1.7, 3.6], [3.3, 3.6]]; for (let i = 0; i < L.length - 1; i++) brush(g, [[L[i][0] * u, L[i][1] * v], [L[i + 1][0] * u, L[i + 1][1] * v]], .0095, .92, [0, 0]); brush(g, [[5 * u, 5.3 * v], [6 * u, 5.3 * v]], .0095, .92, [0, 0]); });
  ring(1.950, .010); ring(2.098, .010); ring(2.150, .022, .8);
  g.setTransform(1, 0, 0, 1, 0, 0); return c;
}

// Six clouds in a 3 by 2 sheet. Red: cobalt. Green: how solid the cloud is, rounded off towards its edge, so it can also be lit as a relief.
export function clouds(cell) {
  const c = make(cell * 3, cell * 2), g = c.getContext('2d'), a = make(cell, cell), ga = a.getContext('2d', { willReadFrequently: true }); const out = new Uint8Array(cell * cell * 6 * 2);
  for (let k = 0; k < 6; k++) {
    const R = rng(40 + k * 7), lumps = []; const heads = [[[0, .0, .30], [-.36, -.10, .22], [.38, -.08, .24], [.05, .30, .2]], [[-.2, .05, .30], [.24, -.02, .27], [.62, -.14, .17]], [[0, .1, .27], [-.40, -.02, .21], [.38, .02, .19], [-.72, -.14, .12]], [[.2, .08, .32], [-.24, -.04, .24]], [[0, 0, .26], [.42, -.1, .19], [-.42, .1, .23], [0, .32, .17]], [[-.35, .05, .22], [.05, .12, .26], [.45, .0, .22]]][k];
    for (const [x, y, r] of heads) lumps.push([x, y, r]);
    // tails: long tapering wisps, up and down wind
    const tails = [0, 1, 2, 3].map(i => { const f = i & 1 ? 1 : -1, y = -.16 + .09 * i + R() * .05; return [[f * .1, y * .5], [f * .5, y - .10], [f * .78, y + .02], [f * (.93 + .05 * R()), y + .12 * (i < 2 ? -1 : 1)]]; });
    ga.setTransform(1, 0, 0, 1, 0, 0); ga.fillStyle = '#000'; ga.fillRect(0, 0, cell, cell); ga.setTransform(cell / 2.16, 0, 0, cell / 2.16, cell / 2, cell / 2);
    const solid = grow => { ga.fillStyle = '#fff'; for (const [x, y, r] of lumps) { ga.beginPath(); ga.arc(x, y, r + grow, 0, TAU); ga.fill(); } for (const t of tails) brush(ga, t, .13 + grow * 2, 1, [.05, .9]); };
    solid(0); const A = ga.getImageData(0, 0, cell, cell).data;
    // distance to the edge, by two sweeps
    const D = new Float32Array(cell * cell), n = cell, q = Math.SQRT2; for (let i = 0; i < D.length; i++) D[i] = A[i * 4] > 127 ? 1e3 : 0;
    for (let y = 1; y < n; y++) for (let i = y * n + 1, e = y * n + n - 1; i < e; i++) { let v = D[i]; if (!v) continue; let u = D[i - 1] + 1; if (u < v) v = u; if ((u = D[i - n] + 1) < v) v = u; if ((u = D[i - n - 1] + q) < v) v = u; if ((u = D[i - n + 1] + q) < v) v = u; D[i] = v; }
    for (let y = n - 2; y >= 0; y--) for (let i = y * n + n - 2, e = y * n; i > e; i--) { let v = D[i]; if (!v) continue; let u = D[i + 1] + 1; if (u < v) v = u; if ((u = D[i + n] + 1) < v) v = u; if ((u = D[i + n + 1] + q) < v) v = u; if ((u = D[i + n - 1] + q) < v) v = u; D[i] = v; }
    // ink
    ga.setTransform(1, 0, 0, 1, 0, 0); ga.fillStyle = '#000'; ga.fillRect(0, 0, cell, cell); ga.setTransform(cell / 2.16, 0, 0, cell / 2.16, cell / 2, cell / 2);
    lumps.forEach(([x, y, r], i) => { ga.fillStyle = '#000'; ga.beginPath(); ga.arc(x, y, r * .97, 0, TAU); ga.fill(); const f = x < 0 ? -1 : 1, a0 = f > 0 ? -.5 : PI + .5; for (let q = 0; q < 5; q++) { ga.strokeStyle = `rgba(255,255,255,${.10})`; ga.lineWidth = r * (.55 - q * .1); ga.beginPath(); ga.arc(x, y, r * (.76 + q * .045), 0, TAU); ga.stroke(); } brush(ga, spiral(x, y, r * .93, a0, 1.55, f, 26), .032, 1, [.05, .6]); brush(ga, spiral(x, y, r * .70, a0 + f * .4, 1.2, f, 22), .012, .8, [.1, .7]); });
    for (const t of tails) { brush(ga, t.map(p => [p[0], p[1] - .022]), .018, .95, [.1, .8]); brush(ga, t.map(p => [p[0] * .97, p[1] + .018]), .012, .75, [.1, .8]); }
    const I = ga.getImageData(0, 0, cell, cell).data, ox = k % 3 * cell, oy = (k / 3 | 0) * cell, sc = cell / 2.16;
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) { const i = y * cell + x; if (!D[i]) continue; const d = D[i] / sc, o = ((oy + y) * cell * 3 + ox + x) * 2, line = smooth(.030, .010, Math.abs(d - .016)) * (d > 0 ? 1 : 0); out[o] = 255 * min(1, max(I[i * 4] / 255, line * .95) * (d > 0 ? 1 : 0)); out[o + 1] = 255 * clamp(d / .16); }
  }
  return { data: out, w: cell * 3, h: cell * 2 };
}
