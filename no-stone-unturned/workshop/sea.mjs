// What the waters brought forth, and the birds. u is forwards, v is up.
import { Fig, spline, limb, arc, oval, petal, rot, shift, scale, TAU, sin, cos, PI, hypot, abs, min, max } from './draw.mjs';
const sm = (x, a, b) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const eye = (g, x, y, q = 1.5) => g.fill({ ramp: ['w0', 'w0'], size: .8 }, oval(x, y, q)).dot('k0', x + .1, y, 1.25);
// Swimming: a wave runs down the body and grows towards the tail.
const wag = (g, head, tail, half, amp, rate, k = .2, ph = 0) => g.move(rate, (u, v) => u < head + 3 && u > tail - 4 && abs(v) < half + 4 ? [0, amp * (.12 + .88 * sm(head - u, 0, head - tail)) * sm(half + 4 - abs(v), 0, 4), u * k + ph] : null);

const cast = {
  whale(g) {
    const body = limb([[31, 1, 10], [25, 1, 17], [12, 1, 21], [-2, 1, 18], [-15, 1, 10], [-26, 3, 4.4], [-30, 5, 3]]);
    g.fill(['n0', 'n1', 'n2', 'n3', 'n4', 'n3', 'n3', 'n4'], body, spline([[-27, 4], [-33, 10], [-38, 13], [-36, 6.5], [-40, 1], [-33, 1.4]]));
    g.on(['n5', 'w0', 'w0', 'n5'], spline([[37, -2], [26, -3.4], [12, -4], [0, -6], [-9, -9], [0, -14], [20, -14], [37, -9]]));
    for (let i = 0; i < 4; i++) g.stripe('n4', spline([[33 - i, -5 - i * 1.7], [20, -5.6 - i * 1.9], [2 + i * 2, -7 - i * 1.4]], false), .7);
    g.stripe('k0', spline([[37, .6], [28, -1.4], [18, -1], [14, 1.5]], false), .8);
    g.fill(['n0', 'n2', 'n3'], limb([[12, -6, 5], [7, -11, 4], [1, -14, 1]])); eye(g, 14, 4, 1.6);
    for (const [a, l] of [[2.2, 5], [1.57, 6.5], [.9, 5]]) g.line(['w0'], [[17 + cos(a), 11 + sin(a)], [17 + l * cos(a), 11 + l * sin(a)]], .8);
    wag(g, 20, -40, 11, 2.6, 1, .07);
  },
  octopus(g) {
    const ramp = ['r0', 'r2', 'r3', 'o1', 'r3', 'p4'];
    for (let i = 0; i < 8; i++) { const s = i < 4 ? -1 : 1, j = i < 4 ? i : 7 - i, x = s * (2 + j * 1.2), L = [16, 14, 10.5, 6][3 - j] * s, y = [-12, -9, -5, 0][3 - j] * -1; const ex = s * [19, 15, 9.5, 4][3 - j], ey = [2, -7, -11.5, -12][3 - j];
      g.fill(ramp, limb([[x * .8, 1, 4.4], [x + (ex - x) * .45, -3 + ey * .3, 3.8], [ex, ey, 2.8], [ex + s * 2.6, ey + 3, 1.9], [ex + s * .6, ey + 5, 1.3], [ex - s * 1, ey + 3.6, .8]])); }
    g.fill(ramp, spline([[0, 14.5], [6.6, 11.5], [7.8, 5], [5, -1], [0, -2.6], [-5, -1], [-7.8, 5], [-6.6, 11.5]]));
    eye(g, -3.2, 2.6, 1.9); eye(g, 3.2, 2.6, 1.9); for (const [x, y] of [[-3, 9], [2, 10.6], [4.4, 7.4], [-.6, 7]]) g.dot('o1', x, y, 1.1);
    g.move(1, (u, v) => hypot(u, v) < 25 ? [1.3 * sm(hypot(u, v - 5), 7, 20) * sm(25 - hypot(u, v), 0, 5), 0, v * .3 + (u > 0 ? 0 : 3)] : null);
  },
  sword(g) {
    g.fill(['n0', 'n2', 'n3', 'n4', 'n3'], limb([[17, 0, 1.4], [12, 0, 6.4], [2, 0, 9.4], [-10, 0, 5.4], [-17, 0, 2]]), spline([[8, 3], [4, 11], [1, 9], [-2, 4]]), spline([[-15, .6], [-21, 9], [-19.4, 0], [-21, -9], [-15, -.6]])).on(['n5', 'w0', 'ag'], spline([[16, -.4], [6, -1.2], [-10, -.8], [-10, -6], [4, -8]]));
    g.fill(['n1', 'n3'], limb([[5, -3, 2.6], [-1, -8, .8]])); g.line('ag', [[17, .2], [31, .6]], .9); eye(g, 12, 1.2, 1.3); wag(g, 12, -21, 8, 2.2, 2, .14);
  },
  turtle(g) {
    for (const [p, q] of [[[[9, 3, 5], [14, 9, 4], [11, 14, 1]], 1], [[[9, -3, 5], [15, -8, 4], [13, -13, 1]], 2], [[[-9, 3, 4], [-14, 6, 2.6], [-15, 9, 1]], 3], [[[-9, -3, 4], [-14, -6, 2.6], [-15, -9, 1]], 4]]) g.fill(['g0', 'g3', 'g4'], limb(p));
    g.fill(['g0', 'g3', 'g4', 'y2'], limb([[10, 0, 4], [15, 0, 5], [18, 0, 4]])); g.fill(['b0', 'b2', 'y1', 'b3'], oval(0, 0, 12.4, 9.4));
    g.on(['b1', 'g2', 'g3', 'y1'], oval(0, 0, 3.9), oval(0, 0, 3.4)); for (let i = 0; i < 6; i++) g.on(['b1', 'g1', 'g2', 'g4'], oval(7.7 * cos(i * PI / 3), 6 * sin(i * PI / 3), 3.3, 2.7, i * PI / 3));
    eye(g, 17, 1.3, 1); g.move(1, (u, v) => abs(v) > 4 && abs(v) < 17 && abs(u) < 20 ? [-1.9 * sm(abs(v), 6, 14) * sm(20 - abs(u), 0, 4), 0, u > 0 ? 0 : 2.4] : null);
  },
  dolphin(g) {
    g.fill(['n0', 's1', 'n4', 'n3', 's2'], limb([[21, -3, 1.6], [17, -1.6, 3], [13, .6, 6.6], [4, 3.6, 9], [-6, 2.6, 7], [-14, -2, 3], [-18, -6, 2]]), spline([[1, 6], [-3, 13], [-6, 12], [-6, 5]]), spline([[-16, -4], [-24, -5], [-25, -9], [-20, -8], [-19, -13], [-15, -11]]));
    g.on(['s3', 'w0'], spline([[20, -3.6], [13, -1], [4, 1], [-8, -.6], [-8, -6], [8, -6]])); g.fill(['n0', 'n3'], limb([[7, -.4, 3], [2, -6, 1]])); eye(g, 13.4, 1.4, 1.1); wag(g, 15, -24, 9, 2.6, 2, .1);
  },
  eel(g) {
    const p = [], n = 12; for (let i = 0; i <= n; i++) { const t = i / n; p.push([22 - 44 * t, 4.4 * sin(t * 9.4 + .4) * (.5 + t * .5), [4.4, 6, 5.6][min(2, i)] * (1 - .75 * max(0, t - .3))]); }
    g.fill(['b0', 'y1', 'y2', 'o1'], limb(p)); for (let i = 2; i < 12; i += 1) { const [x, y] = p[i]; g.stripe(i % 2 ? 'b0' : 'r2', [[x - .5, y - 4], [x + .5, y + 4]], 1.2); } eye(g, 22, 2.6, 1.2); wag(g, 26, -22, 8, 2.4, 2, .28);
  },
  crab(g) {
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) g.line(['r1', 'r2'], spline([[s * 6, -1 - i], [s * (11 - i), 2 - i * 2.4], [s * (13 - i * 1.6), -5 - i * 1.4]], false), 1); g.fill(['r0', 'r2', 'r3'], limb([[s * 6, 2, 2.4], [s * 11, 6, 2.4]])); g.fill(['r0', 'r2', 'r3', 'o1'], spline([[s * 9.4, 6], [s * 14, 8], [s * 15, 13], [s * 12.4, 10.4], [s * 11, 14.6], [s * 8.4, 10]])); g.line('r2', [[s * 2, 4], [s * 2.4, 6.4]], .8); eye(g, s * 2.6, 7.6, 1.2); }
    g.fill(['r0', 'r2', 'r3', 'o1', 'r3'], spline([[0, 5.6], [8, 4], [9.4, 0], [5, -4.6], [0, -5.4], [-5, -4.6], [-9.4, 0], [-8, 4]])).stripe('r0', arc(0, 1.6, 3.4, 2.4, 200, 340), .7);
    g.move(3, (u, v) => abs(u) > 7 && abs(u) < 18 && v > 3 && v < 17 ? [.9 * sm(v, 4, 11) * sm(18 - abs(u), 0, 3), .5, u > 0 ? 0 : 3] : null);
  },
  ray(g) {
    g.fill(['n0', 'p1', 'p2', 'p3', 'p2', 'p2'], spline([[13, 1.6], [13, -1.6], [7, -6], [-2, -15.6], [-4, -8], [-9, -3], [-9, 3], [-4, 8], [-2, 15.6], [7, 6]]));
    for (const [x, y] of [[2, 6], [2, -6], [-3, 3], [-3, -3], [-1, 10], [-1, -10], [5, 0]]) g.on(['p4', 'n4'], oval(x, y, 1.3)); g.line('p2', spline([[-9, 0], [-17, 1.6], [-26, -1.4]], false), .9); eye(g, 9.4, 2.8, 1); eye(g, 9.4, -2.8, 1);
    g.move(1, (u, v) => abs(v) < 19 && u > -12 && u < 12 ? [0, -v * .16 * sm(19 - abs(v), 0, 4), abs(v) * .12] : null);
  },
  jelly(g) {
    for (let i = 0; i < 7; i++) { const x = (i - 3) * 2.3; g.line([i % 2 ? 'p4' : 'n5'], spline([[x, 3], [x * 1.2 + 1.4, -2], [x * 1.1 - 1.4, -7], [x * 1.3 + 1, -11 - (i % 3)]], false), .8); }
    g.fill(['w0', 'p4', 'p3', 'p2', 'p1'], [...arc(0, 3, 9.6, 10, 0, 180), [-6.5, 1.4], [-3.2, 3], [0, 1.4], [3.2, 3], [6.5, 1.4]]); for (const x of [-3.4, 0, 3.4]) g.on(['y1', 'r3'], oval(x, 7, 1.4, 2));
    g.move(1, (u, v) => abs(u) < 13 && v < 3 && v > -16 ? [1.8 * sm(-v, -3, 12), 0, v * .4] : v < 15 && abs(u) < 12 ? [0, .8, 0] : null);
  },
  squid(g) {
    for (let i = 0; i < 7; i++) { const y = (i - 3) * 1.3; g.line([['r3', 'o1'][i % 2]], spline([[-7, y * .7], [-13, y * 1.7 + 1], [-19, y * 1.5 - 1], [-24 + abs(i - 3), y * 2.2 + 1]], false), .9); }
    g.fill(['r0', 'o1', 'y1', 'p4', 'w0'], limb([[17, 0, .6], [10, 0, 7], [0, 0, 8], [-5, 0, 6]]), spline([[16, 0], [9, 9], [6, 3]]), spline([[16, 0], [9, -9], [6, -3]])); g.fill(['r0', 'o1', 'y1'], oval(-6.4, 0, 3.6, 3.6)); eye(g, -6.6, 1.6, 1.6);
    g.move(2, (u, v) => u < -6 && u > -28 && abs(v) < 11 ? [0, 1.7 * sm(-u, 6, 20), u * .3] : null);
  },
  horse(g) {
    g.fill(['b1', 'au', 'a2', 'y2'], limb([[2.6, 11, 4.4], [-1, 9, 5], [-2.4, 4, 6], [-.6, -1, 6.4], [-.4, -6, 4], [2, -10, 2.4], [5, -9.4, 1.8], [4.8, -6.8, 1.2]]), limb([[1, 11, 4], [7.4, 9.4, 1.8]])); g.fill(['b1', 'o1'], spline([[-4.6, 5], [-8.6, 3.6], [-8, 0], [-3.6, 0]]));
    for (let i = 0; i < 4; i++) g.dot('r2', -3.4 - i * .5, 13 - i * 2.4, 1.1); eye(g, 2, 11.6, 1); g.move(3, (u, v) => hypot(u, v) < 15 ? [.7 * sm(-v, -4, 8), 0, v * .3] : null);
  },
};
export function swim(s, rand) {
  for (let i = 0; i < 44; i++) { // weed and coral, rooted in the rim
    const g = new Fig(s, i * 360 / 44 + rand() * 3, 122, { rm: 116 }), h = 6 + rand() * 8;
    if (i % 5 === 2) { for (const [a, l] of [[1.1, .8], [1.57, 1], [2.1, .75]]) g.fill(['r2', 'r3', 'p3'], limb([[0, -1, 2.4], [h * .4 * cos(a), h * .4 * sin(a), 2], [h * l * cos(a) * 1.3, h * l * sin(a), 1.7]])); }
    else { for (const o of [-1.8, 1.4]) g.fill(i % 2 ? ['g2', 'g4'] : ['g2', 'g3', 'g4'], limb([[o, -1, 1.8], [o + 1.4, h * .4, 2.2], [o - .8, h * .75, 1.8], [o + .8, h + o, .5]])); g.move(1, (u, v) => abs(u) < 5 && v > 0 && v < h + 5 ? [1.7 * sm(v, 0, h) * sm(5 - abs(u), 0, 2), 0, v * .25 + i] : null); }
  }
  const parade = [['whale', 74], ['dolphin', 50], ['octopus', 44], ['sword', 54], ['jelly', 25], ['turtle', 38], ['eel', 54], ['crab', 34], ['ray', 44], ['dolphin', 50], ['squid', 48], ['horse', 22]];
  const total = parade.reduce((a, b) => a + b[1], 0); let a = -90 - 37 / total * 360;
  parade.forEach(([n, w], i) => { a += w / total * 180; cast[n](new Fig(s, a, 107 + (n === 'crab' ? 5 : i % 3 - 1), { rm: 106, k: n === 'whale' ? .98 : 1.04 })); a += w / total * 180; });
}

const plumage = [ // back, belly, wing, coverts, tail, bill
  [['n0', 'n2', 'n3', 'n4'], 'w0', ['n0', 'n2', 'n3', 'n4', 'n5'], ['n0', 'n1', 'n2'], ['n0', 'n2'], 'r3'],
  [['s2', 'w0', 'w0'], 'w1', ['s2', 'w0', 'w0', 's3', 'w0'], ['s2', 'n5', 'w0'], ['s2', 'w0'], 'o1'],
  [['r0', 'r2', 'r3'], 'o1', ['r0', 'r1', 'r2', 'r3', 'o1'], ['r0', 'g2', 'g4'], ['r0', 'r2'], 'k0'],
  [['b0', 't2', 't3'], 'o1', ['t0', 't1', 't2', 't3', 't4'], ['n1', 'n3', 'n4'], ['t0', 't2'], 'k0'],
  [['k0', 'b1', 'b3'], 'y2', ['k0', 'k0', 'w0', 'r1', 'b2'], ['k0', 'b2', 'b3'], ['k0', 'w0'], 'r2'],
];
export function fly(s, rand) {
  for (let i = 0; i < 10; i++) {
    const [back, belly, wing, covert, tail, bill] = plumage[i % 5], g = new Fig(s, i * 36, 42.6 + (i % 2 ? .8 : -.8), { rm: 42, flip: true, k: 1.02, lean: .12 });
    for (const q of [1, -1]) { // each wing is a fan of long feathers with the short ones laid over them
      for (let j = 0; j < 6; j++) { const t = j / 5, a = q * (1.32 + t * 1.0); g.fill([wing[0], wing[min(3, 1 + j % 3)], wing[4]], petal(3.4 - t * 6, q * 2, a, 14.6 - 5.4 * t, 4.4, .66)); }
      g.fill(covert, spline([[5, q * 1.4], [4.8, q * 7], [1.6, q * 9], [-3.6, q * 6], [-4, q * 1.6]]));
    }
    for (const a of [-.28, 0, .28]) g.fill(tail, petal(-7, 0, PI + a, i % 5 === 0 ? 11 - (a ? 0 : 5) : 9, 3.4, .75));
    g.fill(back, limb([[11.6, .4, 2.6], [9.4, .4, 5], [5, 0, 5.4], [-2, 0, 5.6], [-8, 0, 2.4]])); g.on([belly], limb([[7, 0, 1.8], [0, 0, 2.4], [-5, 0, 1]])); g.fill([bill], limb([[11.6, .4, 2], [15, .4, .5]])); g.dot('w0', 9.8, 1.4, 1.2).dot('k0', 9.9, 1.3, .7);
    g.move(3, (u, v) => u < 9 && u > -13 && abs(v) < 19 ? [-1.1 * sm(abs(v), 2, 14), -v * .2 * sm(abs(v), 2, 8), i * 1.9] : null);
  }
}
