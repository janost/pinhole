// What the sheep turn into. Everything is in local units round the dog, with y up the screen. One sheep is about 1.9 long.
// A figure is a set of strokes, like the old chalk figures: each stroke is a curve with a width, and the sheep stand on it in ranks.
// place(t) says where every sheep of the figure should be at a time, so the sheep only ever have to run after their own spot.

export let GAP = 1.44; // from one sheep to the next in a rank
export const setGap = g => { GAP = g; };
const TAU = Math.PI * 2, { sin, cos, min, max, floor, hypot, atan2, sqrt, abs, PI } = Math;
export const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x));
export const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- strokes

const FINE = 28; // points along one stroke
// Samples a smooth curve through control points [x, y, x, y, ...] and widths into out: x, y, normal x, normal y, half width, length so far.
function curve(points, widths, out) {
  const n = points.length / 2, m = n - 1; let length = 0;
  for (let k = 0; k <= FINE; k++) {
    const u = k / FINE * m, i = min(m - 1, floor(u)), f = u - i, a = max(0, i - 1), b = i, c = i + 1, d = min(m, i + 2), o = k * 6;
    const f2 = f * f, f3 = f2 * f, A = -.42 * f3 + .84 * f2 - .42 * f, B = 1.58 * f3 - 2.58 * f2 + 1, C = -1.58 * f3 + 2.16 * f2 + .42 * f, D = .42 * f3 - .42 * f2;
    out[o] = points[2 * a] * A + points[2 * b] * B + points[2 * c] * C + points[2 * d] * D;
    out[o + 1] = points[2 * a + 1] * A + points[2 * b + 1] * B + points[2 * c + 1] * C + points[2 * d + 1] * D;
    const e = f * f * (3 - 2 * f); out[o + 4] = (widths[b] + (widths[c] - widths[b]) * e) / 2;
    if (k) length += hypot(out[o] - out[o - 6], out[o + 1] - out[o - 5]); out[o + 5] = length;
  }
  for (let k = 0; k <= FINE; k++) { // round ends
    const o = k * 6, r = out[o + 4], e = min(out[o + 5], length - out[o + 5]) + r * .3; if (e < r) out[o + 4] = r * sqrt(1 - (1 - e / r) ** 2);
  }
  for (let k = 0; k <= FINE; k++) {
    const p = max(0, k - 1) * 6, q = min(FINE, k + 1) * 6, x = out[q] - out[p], y = out[q + 1] - out[p + 1], l = hypot(x, y) || 1; out[k * 6 + 2] = -y / l; out[k * 6 + 3] = x / l;
  }
  return length;
}

// pose(t) returns [[points, widths], ...], always the same strokes in the same order. rest is the moment at which the sheep are counted out.
// holes(rest pose) are [stroke, x, y, radius]: places in a stroke where nobody stands, for eyes.
function strokes({ pose, rest = 0, face = 1, holes = [], ...more }) {
  const buffers = [], measure = t => pose(t).map(([p, w], k) => curve(p, w, buffers[k] ||= new Float32Array((FINE + 1) * 6)));
  const lengths = measure(rest), slots = [];
  lengths.forEach((length, k) => {
    const b = buffers[k], step = GAP * .87, rows = max(1, floor(length / step)); let j = 0;
    for (let r = 0; r <= rows; r++) {
      const at = r / rows * length; while (j < FINE - 1 && b[(j + 1) * 6 + 5] < at) j++;
      const f = clamp((at - b[j * 6 + 5]) / (b[j * 6 + 11] - b[j * 6 + 5] || 1)), half = b[j * 6 + 4] + (b[j * 6 + 10] - b[j * 6 + 4]) * f, wide = half * 2 / GAP, n = max(1, floor(wide + (r % 2 ? .5 : 1)));
      for (let q = 0; q < n; q++) {
        const w = n === 1 ? 0 : (q / (n - 1) * 2 - 1) * min(1, (n - 1) * GAP / 2 / half), o = j * 6, x = b[o] + (b[o + 6] - b[o]) * f + b[o + 2] * half * w, y = b[o + 1] + (b[o + 7] - b[o + 1]) * f + b[o + 3] * half * w;
        if (!holes.some(h => h[0] === k && hypot(x - h[1], y - h[2]) < h[3])) slots.push(k, (j + f) / FINE, w);
      }
    }
  });
  const count = slots.length / 3, S = Float32Array.from(slots);
  return { count, ...more, place(t, X, Y, F, Z) {
    measure(t);
    for (let i = 0; i < count; i++) {
      const b = buffers[S[i * 3]], u = S[i * 3 + 1] * FINE, j = min(FINE - 1, floor(u)), f = u - j, o = j * 6, w = S[i * 3 + 2], h = (b[o + 4] + (b[o + 10] - b[o + 4]) * f) * w;
      const nx = b[o + 2] + (b[o + 8] - b[o + 2]) * f, ny = b[o + 3] + (b[o + 9] - b[o + 3]) * f;
      X[i] = b[o] + (b[o + 6] - b[o]) * f + nx * h; Y[i] = b[o + 1] + (b[o + 7] - b[o + 1]) * f + ny * h;
      F[i] = atan2(-nx * face, ny * face); Z[i] = 0;
    }
    more.after?.(t, X, Y, F, Z, S, count);
  } };
}

// ---- the horse. Every joint was read off Eadweard Muybridge's photographs of Annie G. at a gallop (Animal Locomotion, plate 626, 1887).

const ANNIE = {
  croup: [105, 69, 105, 67, 105, 69, 105, 71, 109, 74, 110, 75, 110, 78, 110, 79, 110, 79, 110, 79, 108, 78, 106, 76, 107, 73, 107, 72, 107, 70],
  poll: [235, 42, 238, 42, 240, 44, 243, 46, 249, 49, 255, 50, 258, 52, 261, 54, 260, 53, 260, 53, 259, 52, 254, 48, 247, 46, 244, 45, 240, 42],
  nose: [266, 80, 269, 80, 270, 82, 271, 86, 273, 93, 277, 97, 278, 100, 277, 101, 277, 101, 277, 101, 277, 99, 275, 96, 271, 92, 270, 88, 268, 83],
  // hock, hoof
  hindA: [112, 137, 146, 159, 117, 137, 160, 168, 112, 139, 164, 177, 107, 144, 147, 184, 93, 152, 115, 185, 75, 150, 82, 185, 63, 143, 47, 180, 55, 141, 24, 170, 52, 134, 15, 153, 54, 125, 14, 147, 57, 119, 28, 153, 64, 119, 54, 157, 73, 124, 78, 161, 82, 129, 98, 164, 92, 134, 121, 163],
  hindB: [88, 129, 116, 156, 104, 134, 138, 157, 123, 137, 156, 157, 130, 140, 171, 159, 131, 145, 175, 169, 120, 152, 158, 183, 97, 155, 123, 186, 73, 148, 87, 185, 59, 144, 52, 183, 55, 139, 19, 175, 52, 131, 16, 147, 57, 122, 22, 143, 62, 117, 36, 149, 67, 118, 59, 160, 74, 123, 90, 164],
  // knee, hoof
  foreA: [160, 157, 124, 153, 169, 158, 136, 141, 185, 154, 157, 140, 204, 143, 176, 146, 221, 136, 195, 153, 234, 130, 215, 160, 241, 126, 233, 162, 245, 130, 250, 163, 245, 137, 266, 165, 238, 145, 270, 171, 229, 150, 252, 184, 206, 149, 217, 185, 182, 151, 184, 184, 164, 152, 153, 184, 154, 152, 128, 178],
  foreB: [200, 146, 170, 152, 213, 139, 189, 163, 223, 133, 213, 168, 231, 130, 235, 166, 235, 131, 256, 166, 237, 136, 267, 169, 234, 146, 263, 177, 223, 151, 239, 184, 197, 146, 204, 184, 175, 146, 167, 184, 160, 148, 140, 183, 156, 148, 121, 167, 158, 156, 119, 150, 167, 160, 129, 145, 183, 156, 146, 146],
};
// One joint at phase p (0 to 1 is a full stride), smooth from photograph to photograph.
function joint(name, p, at = 0) {
  const a = ANNIE[name], step = /[AB]$/.test(name) ? 4 : 2, u = ((p % 1) + 1) % 1 * 15, i = floor(u), f = u - i, v = c => { const g = k => a[(k + 15) % 15 * step + at + c], [A, B, C, D] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; return B + f * (C - A + f * (2 * A - 5 * B + 4 * C - D + f * (3 * (B - C) + D - A))) / 2; };
  return [v(0), v(1)];
}
// The strokes of a galloping animal in the coordinates of the photographs, y down.
function gallop(p, wag) {
  const [cx, cy] = joint('croup', p), [px, py] = joint('poll', p), [nx, ny] = joint('nose', p), wx = 184, wy = mix(cy, py, .1) + 8;
  const hind = (n, far) => { const [hx, hy] = joint(n, p), [fx, fy] = joint(n, p, 2), rx = cx + 2 + far * 6, ry = cy + 38 + far * 4, sx = mix(rx, hx, .5) + 13, sy = mix(ry, hy, .5) + 1; return [rx, ry, sx, sy, hx, hy, mix(hx, fx, .82), mix(hy, fy, .82) - 1, fx, fy]; };
  const fore = (n, far) => { const [kx, ky] = joint(n, p), [fx, fy] = joint(n, p, 2), rx = wx + 5 + far * 9, ry = wy + 45 + far * 2; return [rx, ry, mix(rx, kx, .5), mix(ry, ky, .5), kx, ky, mix(kx, fx, .84), mix(ky, fy, .84), fx, fy]; };
  const sway = k => sin(TAU * (p - k * .3)) * k * 9 * wag;
  return { back: [cx - 14, cy + 17, cx + 8, cy + 15, (cx + wx) / 2, mix(cy, wy, .5) + 19, wx - 8, wy + 17, wx + 14, wy + 6, mix(wx, px, .62), mix(wy, py, .62) - 1, px - 9, py + 4], poll: [px, py], nose: [nx, ny],
    hindA: hind('hindA', 0), hindB: hind('hindB', 1), foreA: fore('foreA', 1), foreB: fore('foreB', 0),
    tail: [cx - 25, cy + 9, cx - 38, cy + 2 + sway(.35), cx - 56, cy + 5 + sway(.7), cx - 78, cy + 13 + sway(1.1)] };
}

export function horse(flip = 1, size = 1.08) {
  const put = (p, ex, ey) => { for (let i = 0; i < p.length; i += 2) { p[i] = (p[i] - ex) * size * flip; p[i + 1] = -(p[i + 1] - ey) * size; } return p; }, W = w => w.map(x => x * size);
  return strokes({ name: 'horse', beats: 24, box: flip > 0 ? [-262, -150, 34, 48] : [-34, -150, 262, 48], face: flip, rest: 1.9, pose(t) {
    const p = t / 6.6, g = gallop(p, 1), [px, py] = g.poll, [nx, ny] = g.nose, ex = mix(px, nx, .36) + 1, ey = mix(py, ny, .36); // the dog is asleep in its eye
    const head = [px - 6, py - 1, mix(px, nx, .36), mix(py, ny, .36), mix(px, nx, .72), mix(py, ny, .72), nx, ny];
    return [[put(g.back, ex, ey), W([30, 36, 29, 35, 34, 25, 18])], [put(head, ex, ey), W([17, 25, 16, 12])], [put([px + 1, py - 9, px - 1, py - 15, px - 5, py - 21], ex, ey), W([6, 5, 2])],
      [put(g.tail, ex, ey), W([6, 10, 11, 4])], [put(g.hindA, ex, ey), W([27, 19, 9, 7, 9])], [put(g.foreB, ex, ey), W([19, 14, 9, 7, 9])], [put(g.hindB, ex, ey), W([15, 13, 8, 6, 8])], [put(g.foreA, ex, ey), W([12, 11, 8, 6, 8])]];
  } });
}

// ---- the wolf: the same photographs, with other ideas. The dog is between its jaws. open is how wide they are.
export function wolf(flip = 1, size = .92) {
  const jaws = { open: 1 }, ex = 292, ey = 84, put = p => { for (let i = 0; i < p.length; i += 2) { p[i] = (p[i] - ex) * size * flip; p[i + 1] = -(p[i + 1] - ey) * size; } return p; }, W = w => w.map(x => x * size);
  const low = p => { for (let i = 0; i < p.length; i += 2) p[i + 1] = 96 + (p[i + 1] - 96) * .8; return p; }, nod = t => 66 + sin(t * 1.75) * 4, hx = 234, eye = put([hx + 7, nod(1.9) - 6]);
  return strokes({ name: 'wolf', jaws, holes: [[1, eye[0], eye[1], 3.4 * size]], box: flip > 0 ? [-262, -112, 60, 58] : [-60, -112, 262, 58], face: flip, rest: 1.9, pose(t) {
    const g = gallop(t / 4.4, 1.6), o = jaws.open, hy = nod(t), up = -(.02 + .40 * o), down = .26 + .46 * o, along = (a, l, d) => [hx + 18 + cos(a) * l - sin(a) * d, hy + 3 + sin(a) * l + cos(a) * d];
    const tooth = (a, l, s) => [...along(a, l, s * 9), ...along(a, l + 1, s * 18)];
    return [[put([g.back[0], g.back[1] + 2, g.back[2], g.back[3] + 3, g.back[4], g.back[5] + 6, 170, 97, 194, 88, 212, 76]), W([28, 34, 30, 47, 52, 48])], [put([hx - 16, hy + 7, hx - 2, hy + 1, hx + 10, hy + 1, ...along(up, 6, -1)]), W([38, 41, 36, 29])],
      [put([...along(up, 7, -1), ...along(up, 32, 0), ...along(up, 52, -1), ...along(up, 68, -1)]), W([31, 23, 17, 13])], [put([...along(down, 8, 7), ...along(down, 34, 3), ...along(down, 56, 0)]), W([16, 13, 9])], [put(tooth(up, 59, 1)), W([6, 2])], [put(tooth(up, 43, 1.15)), W([5, 2])], [put(tooth(up, 30, 1.3)), W([5, 2])], [put(tooth(down, 51, -.8)), W([6, 2])], [put(tooth(down, 36, -1)), W([5, 2])],
      [put([hx - 10, hy - 22, hx - 17, hy - 33, hx - 26, hy - 45]), W([19, 13, 2])], [put([hx + 5, hy - 23, hx + 2, hy - 32, hx - 4, hy - 42]), W([14, 10, 2])],
      [put(g.tail.map((v, i) => i % 2 ? v + 2 + i * 1.4 : v)), W([10, 19, 22, 5])], [put(low(g.hindA)), W([28, 19, 10, 8, 11])], [put(low(g.foreB)), W([20, 15, 11, 9, 12])], [put(low(g.hindB)), W([15, 13, 9, 7, 10])], [put(low(g.foreA)), W([13, 12, 9, 7, 10])]];
  } });
}

// ---- the hand, from a ceiling in Rome. It gives the dog a scratch.
export function hand(flip = 1) {
  const BIG = 1.27, put = p => { for (let i = 0; i < p.length; i += 2) { p[i] = (p[i] * BIG - 3) * flip; p[i + 1] *= BIG; } return p; };
  return strokes({ name: 'hand', beats: 20, box: flip > 0 ? [-58, -72, 296, 70] : [-296, -72, 58, 70], face: -flip, pose(t) {
    const reach = 34 * (1 - ease(2, 8, t)) + 1.5 * sin(t * .9), s = ease(8, 9.5, t) * (.5 - .5 * cos(t * 3.45)), y = 3 * sin(t * .7), c = 2 * sin(t * .55);
    const hand = [[put([8 + reach + s * 5, 2 + y * .3 - s * 5, 30 + reach + s, 9 + y * .5 + s * 4, 52 + reach, 12 + y * .7, 76 + reach, 13 + y]), [7, 11, 13, 16]], [put([31 + reach, -20 + y + c, 34 + reach, -10 + y + c * .6, 54 + reach, -4 + y, 78 + reach, -3 + y]), [8, 11, 13, 14]],
      [put([45 + reach, -33 + y + c, 46 + reach, -23 + y + c * .6, 62 + reach, -18 + y, 82 + reach, -17 + y]), [8, 10, 12, 13]], [put([60 + reach, -43 + y + c, 61 + reach, -34 + y + c * .6, 73 + reach, -30 + y, 88 + reach, -29 + y]), [7, 9, 10, 11]],
      [put([40 + reach, 35 + y - c, 55 + reach, 32 + y - c * .5, 72 + reach, 31 + y, 92 + reach, 27 + y]), [8, 11, 14, 17]], [put([86 + reach, -2 + y, 96 + reach, -1 + y, 108 + reach, 0 + y, 120 + reach, 2 + y, 131 + reach, 4 + y]), [46, 62, 64, 54, 38]], [put([136 + reach, 4 + y, 166 + reach, 9 + y * .5, 200 + reach, 14]), [35, 38, 45]],
      [put([210 + reach, -18, 214 + reach, 15, 211 + reach, 48]), [15, 13, 15]]]; for (const q of hand) q[1] = q[1].map(w => w * BIG); return hand;
  } });
}

// ---- the eye. The dog is the pupil.
export function eye() {
  const pose = t => {
    const o = .32 + .68 * ease(0, 5, t) - .5 * (1 - ease(0, .9, abs(t - 9))) - .5 * (1 - ease(0, .9, abs(t - 11.6))) + .12 * ease(13, 16, t), look = 12 * ease(5.5, 7, t) * (1 - ease(12, 13.5, t)) * sin((t - 5.5) * .9), up = 60 * o, low = 20 + 26 * o, x = look, lash = [];
    for (let k = -4; k <= 4; k++) { const u = k / 5, bx = x + u * 118 + 2, by = up * (1 - u * u) ** .8 + 11 - abs(u) * 3; lash.push([[bx, by, bx + u * 13, by + 10 + 7 * o, bx + u * 32, by + 13 + 14 * o], [6, 5, 1.5]]); }
    return [[[x - 126, -14, x - 84, up * .55, x, up + 1, x + 84, up * .6, x + 128, -2], [3, 10, 13, 10, 3]], [[x - 116, -21, x - 62, -low * .84, x + 6, -low - 3, x + 74, -low * .72, x + 118, -13], [3, 6, 8, 6, 3]], ...lash,
      [[x - 128, up + 22 + 8 * o, x - 60, up + 47 + 8 * o, x + 30, up + 49 + 8 * o, x + 122, up + 18 + 8 * o], [5, 16, 17, 4]]];
  };
  const lids = strokes({ pose, rest: 7 }), rings = []; for (let r = 11.5, k = 0; r < 38; r += k % 6 === 3 ? 3 : GAP, k++) rings.push([r, floor(TAU * r / GAP), k]);
  const iris = rings.flatMap(([r, n, k]) => Array.from({ length: n }, (_, j) => [r, j / n * TAU, k])), count = lids.count + iris.length, A = lids.count;
  return { name: 'eye', beats: 20, box: [-140, -66, 140, 128], count, place(t, X, Y, F, Z) {
    lids.place(t, X, Y, F, Z); const o = .32 + .68 * ease(0, 5, t) - .5 * (1 - ease(0, .9, abs(t - 9))) - .5 * (1 - ease(0, .9, abs(t - 11.6))), wide = 3.5 * ease(13, 16, t);
    for (let i = A; i < count; i++) { const [r, a, k] = iris[i - A], d = k % 12 < 6 ? 1 : -1, b = a + d * t * .14, q = r + wide * (1.6 - r / 38); X[i] = q * cos(b); Y[i] = q * sin(b) * (.5 + .5 * clamp(o)); F[i] = b + PI; Z[i] = 0; }
  } };
}

// ---- the big number: rings and petals seen from the ceiling, as in the films of 1933
function leaf(l, w) { const at = []; for (let x = -l / 2, r = 0; x <= l / 2; x += GAP * .87, r++) { const h = w / 2 * (cos(PI * x / l) ** .72), n = max(1, floor(2 * h / GAP + (r % 2 ? .5 : 1))); for (let q = 0; q < n; q++) at.push([x, n === 1 ? 0 : (q - (n - 1) / 2) * GAP]); } return at; }
export function rosette(N = 12) {
  const S = [], petalA = leaf(27, 13), petalB = leaf(37, 19), disc = leaf(10.5, 11), add = (kind, k, u, v) => S.push(kind, k, u, v);
  for (let r = 7.5, k = 0; r < 17; r += GAP, k++) { const n = floor(TAU * r / GAP); for (let j = 0; j < n; j++) add(0, k, r, j / n * TAU); }
  for (let k = 0; k < N; k++) { for (const [u, v] of petalA) add(1, k, u, v); for (const [u, v] of petalB) add(2, k, u, v); }
  for (let k = 0; k < N * 2; k++) for (const [u, v] of disc) add(3, k, u, v);
  for (let k = 0; k < 3; k++) { const r = 94 + k * GAP, n = N * floor(TAU * r / GAP / N); for (let j = 0; j < n; j++) add(4, k, r, (j + k % 2 / 2) / n * TAU); }
  const count = S.length / 4;
  return { name: 'rosette', round: true, beats: 32, box: [-101, -101, 101, 101], count, place(t, X, Y, F, Z) {
    // each part turns by itself, the petals open and close and turn over, all on slow sines so that nobody has to run
    const w = t * TAU / 29, openA = .5 - .5 * cos(w), openB = .5 - .5 * cos(w - .9), hop = ease(9, 12, t);
    for (let i = 0; i < count; i++) {
      const kind = S[i * 4], k = S[i * 4 + 1], u = S[i * 4 + 2], v = S[i * 4 + 3]; let x, y, f;
      if (kind === 0) { const a = v + (k % 2 ? 1 : -1) * t * .2, r = u + 1.5 * openA; x = r * cos(a); y = r * sin(a); f = a + (k % 2 ? 1 : -1) * PI / 2; }
      else if (kind < 3) {
        const A = kind === 1, a = (k + (A ? 0 : .5)) / N * TAU + (A ? -.075 : .06) * t, o = A ? openA : openB, turn = a + (A ? 1.25 : -1.05) * o * (A ? 1 : 1 - .15 * o), R = A ? 34 + 3 * o : 65 - 4 * o, sq = 1 - .18 * o;
        const c = cos(turn), s = sin(turn), p = u * sq, q = v; x = R * cos(a) + p * c - q * s; y = R * sin(a) + p * s + q * c; f = turn;
      } else if (kind === 3) { const a = (k + .5) / (N * 2) * TAU + .06 * t, b = (k % 2 ? 1 : -1) * t * .5, R = 86 + (k % 2 ? -1 : 1) * 2.6 * sin(w * 2), c = cos(b), s = sin(b); x = R * cos(a) + u * c - v * s; y = R * sin(a) + u * s + v * c; f = atan2(y - R * sin(a), x - R * cos(a)) + PI / 2 * (k % 2 ? 1 : -1); }
      else { const a = v - t * .07; x = u * cos(a); y = u * sin(a); f = a - PI / 2; }
      X[i] = x; Y[i] = y; F[i] = f; const z = sin(hypot(x, y) * .13 - t * 3.45); Z[i] = z > .55 ? (z - .55) * 3.4 * hop : 0;
    }
  } };
}

// ---- the whirl: laid out like the seeds of a sunflower. Nobody goes far, they only crowd together and spread out in turn, and the arms fly round.
export function whirl(count = 7600) {
  const R0 = new Float32Array(count), A0 = new Float32Array(count), c = .646 * GAP; for (let i = 0; i < count; i++) { R0[i] = c * sqrt(i + 60); A0[i] = i * 2.399963229728653 % TAU; }
  return { name: 'whirl', round: true, beats: 28, box: [-90, -90, 90, 90], count, place(t, X, Y, F, Z) {
    const m = 5, grow = ease(1, 6, t), way = -cos(PI * ease(10, 15, t)), tight = 2.6 + 2.2 * ease(4, 16, t), w = t * 1.7, more = ease(15, 18, t);
    for (let i = 0; i < count; i++) {
      const r = R0[i], a = A0[i] + t * .03, l = Math.log(r / 8), p = m * a + way * tight * l * 1.7 - w, q = m * 2 * a - way * 5 * l + w * 1.35, amp = min(r * .115, 6.4) * grow;
      const d = amp * (sin(p) + more * .42 * sin(q)), b = a + d / r, e = r + amp * .42 * cos(p) * way; X[i] = e * cos(b); Y[i] = e * sin(b); F[i] = b + PI / 2 * way; Z[i] = 0;
    }
  } };
}

// ---- counting sheep. Big ones made of small ones jump over the dog, fall apart, walk back along the bottom and go again.
export function counting(flip = 1) {
  const EACH = 6, STEP = 112, SPEED = 20.5, half = EACH * STEP / 4;
  const air = x => { const u = clamp((x + 72) / 144); return sin(PI * u) ** 1.15; };
  const pose = ({ x, run }) => {
    const h = air(x), a = run * TAU, leg = (lx, k, front) => { const s = sin(a + k) * (1 - h), lift = max(0, cos(a + k)) * (1 - h) * 5, reach = h * (front ? 13 : -14), up = h * 5; return [[lx, -11, lx + s * 4 + reach * .5, -19 + lift * .5 + up * .5, lx + s * 9 + reach, -29 + lift + up * 1.6], [7, 5.5, 5]]; };
    return [[[-27, 0, -14, 2, 2, 2, 17, 2, 27, 2], [26, 34, 36, 35, 27]], [[31, 12, 39, 8, 45, 1], [12, 13, 8]], [[29, 19, 23, 21], [5, 3]], [[-40, 4, -44, -1], [6, 4]], leg(-22, 0, 0), leg(-12, 2.4, 0), leg(12, 3.4, 1), leg(21, 5.6, 1)];
  };
  const one = strokes({ pose, holes: [[1, 37.5, 10, 1.7]], rest: { x: 300, run: .2 }, after(t, X, Y, F, Z, S, n) { for (let i = 0; i < n; i++) if (S[i * 3] === 0) { const u = S[i * 3 + 1], w = S[i * 3 + 2]; Y[i] += w * 1.9 * abs(sin(u * PI * 6)); } } }), n = one.count, count = n * EACH, x = new Float32Array(n), y = new Float32Array(n), f = new Float32Array(n), z = new Float32Array(n), LX = new Float32Array(n), LY = new Float32Array(n);
  one.place({ x: 0, run: 0 }, x, y, f, z);
  { const lanes = 13; for (let i = 0; i < n; i++) { LX[i] = (floor(i / lanes) + (i % 2) / 2 + .5) / Math.ceil(n / lanes) * STEP - STEP / 2; LY[i] = (i % lanes - (lanes - 1) / 2) * 1.5; } const m = match(x, y, LX, LY, n), a = LX.slice(), b = LY.slice(); for (let i = 0; i < n; i++) { LX[i] = a[m[i]]; LY[i] = b[m[i]]; } }
  return { name: 'counting', beats: 36, box: [-168, -92, 168, 92], count, place(t, X, Y, F, Z) {
    for (let k = 0; k < EACH; k++) {
      const c = (((t * SPEED + (k + .1) * STEP) / (EACH * STEP)) % 1 + 1) % 1, fx = (c < .75 ? c : c - 1) * EACH * STEP - half, lx = half - ((c < .25 ? c + 1 : c) - .5) * EACH * STEP, w = c < .25 ? 1 - ease(-.055, .04, c) : c > .75 ? 1 - ease(-.055, .04, c - 1) : ease(.46, .555, c);
      if (w < 1) one.place({ x: fx, run: t / 1.9 + k * .3 }, x, y, f, z); const h = air(fx), tilt = cos(PI * clamp((fx + 72) / 144)) * .42 * (abs(fx) < 72 ? 1 : 0) * min(1, (72 - abs(fx)) / 14), C = cos(tilt), S = sin(tilt), base = -18 + 66 * h;
      for (let i = 0; i < n; i++) { const o = k * n + i, a = fx + x[i] * C - y[i] * S, b = base + x[i] * S + y[i] * C, p = lx + LX[i], q = -76 + LY[i] + 5 * sin((lx + LX[i]) * .038); X[o] = (a + (p - a) * w) * flip; Y[o] = b + (q - b) * w; F[o] = w > .5 === flip > 0 ? PI : 0; Z[o] = 0; }
    }
  } };
}

// ---- who goes where. Splits the sheep and the places in half again and again, by the longer side, so that nobody has to cross the whole field.
export function match(ax, ay, bx, by, n) {
  const A = Int32Array.from({ length: n }, (_, i) => i), B = A.slice(), out = new Int32Array(n);
  const part = (I, V, lo, hi, k) => { while (lo < hi) { const p = V[I[(lo + hi) >> 1]]; let i = lo, j = hi; while (i <= j) { while (V[I[i]] < p) i++; while (V[I[j]] > p) j--; if (i <= j) { const t = I[i]; I[i++] = I[j]; I[j--] = t; } } if (k <= j) hi = j; else if (k >= i) lo = i; else return; } };
  const go = (lo, hi) => {
    if (hi === lo) { out[A[lo]] = B[lo]; return; } let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = lo; i <= hi; i++) { const b = B[i]; x0 = min(x0, bx[b]); x1 = max(x1, bx[b]); y0 = min(y0, by[b]); y1 = max(y1, by[b]); }
    const k = (lo + hi) >> 1, x = x1 - x0 > y1 - y0; part(A, x ? ax : ay, lo, hi, k); part(B, x ? bx : by, lo, hi, k); go(lo, k); go(k + 1, hi);
  };
  if (n) go(0, n - 1); return out;
}
