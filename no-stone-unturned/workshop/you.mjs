// The last picture: whoever is looking up.
import { Flat, spline, limb, arc, oval, petal, TAU, sin, cos, PI, hypot, abs, min, max } from './draw.mjs';
const z = .62, mirror = (p, q) => p.map(([x, y, w]) => [x * q, y, w]), pick = (r, a) => a[Math.floor(r() * a.length)];
const bump = (x, y, cx, cy, rx, ry = rx) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2));
const skin = ['f0', 'f1', 'f2', 'f3', 'f3', 'f4', 'f4'];
// Lit from the lower left, by the candle. Green under the far side, as it was done in Ravenna.
const flesh = (lift = 0) => (x, y, k, d, r) => {
  const side = min(1, max(0, (x + 3) / 21)), v = 4.1 + lift - side * 1.9 + 1.5 * bump(x, y, -4, 21, 9, 5) + .9 * bump(x, y, -13, -6, 6) + .6 * bump(x, y, -2, -21, 5, 4) - 1.2 * bump(x, y, 0, 15, 20, 3.4) - 1.1 * bump(x, y, 0, -17.6, 6, 1.6) + (r() - .5) * .7;
  if (side > .62 && r() < .5) return 'ol';
  return skin[max(1, min(6, Math.floor(v)))];
};
export function you(s, rand) {
  s.clip = [0, 65];
  const f = new Flat(s);
  f.fill({ ramp: ['r1', 'pl', 'r2', 'au', 'au', 'a2'], color: (x, y, k, d, r) => ['r1', 'r3', 'r1', 'au', 'a2'][k] || pick(r, ['au', 'a2', 'au', 'a4']) }, oval(0, 6, 49));
  for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, q = 45.6; f.dot('pl', q * cos(a) + 0, 6 + q * sin(a), 1.5); }
  // mantle
  f.fill({ color: (x, y, k, d, r) => k < 1 ? 'p0' : k < 2 ? 'p2' : r() < .12 ? 'p2' : 'p1' }, spline([[-70, -66], [-56, -47], [-34, -37], [-12, -29], [12, -29], [34, -37], [56, -47], [70, -66], [0, -80]]));
  for (const q of [1, -1]) for (const [a, b, c] of [[24, 34, 30], [34, 46, 39], [44, 57, 50]]) f.stripe(q < 0 ? 'p3' : 'p0', mirror(spline([[a, -37 - (a - 24) * .4], [c, -48], [b, -66]], false), q), 1);
  for (const q of [1, -1]) for (let i = 0; i < 5; i++) { const x = q * (22 + i * 8.6), y = -52 - (i % 2) * 8; for (let j = 0; j < 4; j++) f.turned('au', x + 1.5 * cos(j * PI / 2), y + 1.5 * sin(j * PI / 2), 1.1, 0); f.dot('r3', x, y, 1.2); }
  f.fill(['f0', 'f0', 'ol', 'f1', 'f1', 'f2'], limb([[0, -16, 17], [0, -26, 15.6], [0, -36, 19]]));
  // collar
  f.fill(['r1', 'au', 'g1', 'g2', 'g2', 'g2', 'au'], [...arc(0, -24, 31, 27, 200, 340, 40), ...arc(0, -20, 14.4, 14, 340, 200, 30)]);
  for (let i = 0; i < 9; i++) { const a = (208 + i * 15.5) * PI / 180, x = 23 * cos(a), y = -22 + 20.4 * sin(a); if (i % 2) f.fill(['au', 'r2', 'r3'], oval(x, y, 3.3)); else f.fill(['au', 'n3', 'n5'], oval(x, y, 3.8, 2.8, a + PI / 2)); }
  for (let i = 0; i < 19; i++) { const a = (202 + i * 7.55) * PI / 180; f.dot('pl', 30.6 * cos(a), -24 + 28.6 * sin(a), 1.7); }
  // hair
  f.fill({ size: .8, color: (x, y, k, d, r) => ['k0', 'b0', 'b1', 'b0', 'b0', 'b2', 'b0', 'k0'][k % 8] }, spline([[0, 38.5], [11, 37], [20, 30], [25, 18], [25.4, 4], [24, -8], [20.6, -17], [16, -20], [-16, -20], [-20.6, -17], [-24, -8], [-25.4, 4], [-25, 18], [-20, 30], [-11, 37]]));
  // face
  const face = [[0, -28], [6.6, -26.6], [12.4, -21], [16.8, -12], [19, -1], [19.6, 9], [18, 20], [12, 28], [4.6, 30.2], [0, 28.6], [-4.6, 30.2], [-12, 28], [-18, 20], [-19.6, 9], [-19, -1], [-16.8, -12], [-12.4, -21], [-6.6, -26.6]], base = flesh();
  f.fill({ size: z, color: (x, y, k, d, r) => k === 0 ? (x > 2 ? 'b1' : 'f0') : k === 1 ? (x > 0 ? 'f0' : 'f2') : k === 2 && x > 4 ? 'ol' : base(x, y, k, d, r) }, spline(face));
  f.line('b1', spline([[0, 28.8], [.4, 33], [0, 38]], false), .8);
  for (const q of [1, -1]) {
    f.fill({ size: z, color: (x, y, k, d, r) => k < 1 ? base(x, y, k, d, r) : k < 3 ? 'c2' : 'c1' }, oval(q * 12, -6.4, 4.8, 4.6)); // cheeks go round and round
    f.fill({ size: z, ramp: q > 0 ? ['ol', 'f1', 'ol'] : ['f2', 'f2', 'ol'] }, mirror(spline([[3.4, 11.6], [7, 14], [12, 14.8], [16, 12.6], [18, 8.6], [16.8, 5], [13, 2], [8, 1.4], [4, 3.4]]), q)); // socket
    f.line(q > 0 ? 'f0' : 'f1', mirror(spline([[4.6, 2], [9, .1], [14, 1.4]], false), q), z);
    f.line('b1', mirror(spline([[4, 10.4], [7, 13.1], [10.4, 13.7], [14, 12.4], [17.2, 8.6]], false), q), z);
    f.fill({ size: z, ramp: ['b0', 'k0', 'b0'] }, mirror(limb([[2.6, 14.6, 2.4], [6, 17.6, 2.8], [11, 18.9, 2.5], [15.6, 17.4, 1.7], [18, 14.6, .7]]), q));
  }
  f.fill({ size: z, color: (x, y, k, d, r) => x > 1.1 ? (k ? 'f1' : 'f0') : x > -.9 ? (y < 1 && y > -4 ? 'w0' : 'f4') : k ? 'f3' : 'f2' }, spline([[-2, 16], [2, 16], [2.1, 7], [2.8, 0], [5.2, -3], [4.8, -5.8], [2, -5.4], [0, -6.8], [-2, -5.4], [-4.8, -5.8], [-5.2, -3], [-2.8, 0], [-2.1, 7]]));
  f.line('f0', spline([[3.2, 14.2], [2.7, 7], [3.4, 0], [5.8, -2.8], [5, -6.2]], false), z).line('f0', spline([[-5.4, -4], [-4.4, -6.3], [-2, -6], [0, -7.3], [2, -6], [4.6, -6.4]], false), z);
  f.dot('b0', -2.5, -5.2, .9).dot('b0', 2.5, -5.2, .9);
  f.line('f1', spline([[-6.6, -6], [-8.6, -9], [-9, -12]], false), z).line('f0', spline([[6.6, -6], [8.6, -9], [9, -12]], false), z).line('f1', [[-.7, -8.4], [-.9, -10.2]], z).line('f1', [[.7, -8.4], [.9, -10.2]], z);
  // the mouth is a little open
  f.fill({ size: z, ramp: ['r1', 'r2'] }, spline([[-7, -12.8], [-3.4, -10.9], [-1, -10.4], [0, -11], [1, -10.4], [3.4, -10.9], [7, -12.8], [3, -13], [-3, -13]]));
  f.fill({ size: z, ramp: ['r1', 'c1', 'c2'] }, spline([[-6.4, -13.4], [-3, -14.2], [3, -14.2], [6.4, -13.4], [3.4, -16.6], [0, -17.4], [-3.4, -16.6]])).fill({ size: z, ramp: ['k0'] }, limb([[-6.8, -13, .7], [-2.6, -13.5, 1.3], [2.6, -13.5, 1.3], [6.8, -13, .7]]));
  f.line('f0', arc(0, -16.4, 4.4, 2.6, 215, 325), z);
  f.fill({ size: z, color: (x, y, k, d, r) => k < 1 ? base(x, y, k, d, r) : k < 2 ? 'f3' : 'f4' }, oval(-.4, -22.4, 4.6, 3));
  for (const q of [1, -1]) { // eyes
    f.fill({ size: z * .92, color: (x, y, k, d) => k === 0 ? 'k0' : y > 9.2 ? 's3' : 'w0' }, mirror(spline([[2.6, 5.8], [5.4, 9.2], [9.4, 11.4], [13.4, 10.4], [16.8, 6.6], [13.6, 4], [9.4, 3], [5.6, 3.8]]), q));
    f.line('k0', mirror(spline([[2.4, 5.6], [5.2, 9.6], [9.4, 12], [13.6, 10.9], [18.2, 6]], false), q), .9);
    f.fill({ size: z * .95, ramp: ['k0', 'b2', 'o1'] }, oval(q * 9.5, 7.5, 3.75)); f.fill({ size: z * .9, ramp: ['k0'] }, oval(q * 9.5, 7.5, 1.75)); f.dot('pl', q * 9.5 - 1.5, 8.9, 1.25).dot('pl', q * 9.5 + 1.4, 6, .8);
  }
  s.eyes = [[-9.5, 7.4], [9.5, 7.4]];
  // a curl or two
  for (const [q, a] of [[1, 'b2'], [-1, 'b2']]) for (const o of [0, 2.4]) f.line(a, mirror(spline([[1.4, 32 + o], [9, 31.6 + o], [17, 25 + o], [21.6 + o * .5, 14], [22 + o * .4, 0], [20 + o * .5, -12]], false), q), .8);
  // the hand, and the candle in it
  f.fill(['p0', 'p2', 'p1', 'p1', 'p2'], limb([[-58, -68, 20], [-47, -52, 15], [-41, -43, 12]])).fill(['au', 'r2', 'au'], limb([[-46.4, -41, 3.6], [-35.4, -45.6, 3.6]]));
  f.fill(['b0', 'w1', 'w0', 'w0'], limb([[-38, -40, 5], [-38, -18, 4.6]]));
  f.fill({ size: .8, ramp: ['f0', 'f2', 'f3', 'f3'] }, spline([[-45, -41], [-45, -33], [-42, -29.6], [-37, -29.4], [-33.6, -32], [-33.4, -39], [-36, -43]]));
  for (const y of [-31.8, -34.6, -37.4]) f.stripe('f0', [[-41, y], [-33, y + .4]], .7); f.fill({ size: .8, ramp: ['f0', 'f3', 'f4'] }, limb([[-43.6, -38, 3], [-43, -30, 3], [-40.6, -26.6, 2.4]]));
  f.fill({ size: .8, ramp: ['r3', 'o1', 'y1', 'y2', 'w0'] }, spline([[-38, -17], [-35, -14.4], [-34.4, -10.6], [-36.4, -6], [-37.6, 0], [-39.8, -5.4], [-41.6, -10.6], [-41, -14.4]])); f.fill({ size: .7, ramp: ['pl'] }, oval(-38, -12, 1.4, 2.4));
  f.move(3, (u, v) => v > -17 && v < 4 && abs(u + 38) < 8 ? [1.5 * ((v + 17) / 17) * max(0, 1 - abs(u + 38) / 8), 0, v * .2] : null);
}
