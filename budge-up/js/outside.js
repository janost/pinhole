// The street: the front of the hotel, the houses on either side of it, the fire escapes.
import { Geo, lerp, dice, TAU } from './geo.js';
import { W, H, D, DOOR, LANE, ladder } from './rooms.js';
const { sin, cos, PI, cbrt, max } = Math;
// Outdoor light depends only on which way a surface faces.
export const daylight = (g, k = 1) => { const b = new Uint8Array(g.count * 3); for (let i = 0; i < g.count; i++) b[i * 3 + 2] = 255 * cbrt(max(0, k * (.52 + .34 * g.n[i * 3 + 1] + .2 * g.n[i * 3 + 2])) / 1.6); return b; };
const ring = (x, y, z, r, a0 = 0, a1 = TAU, n = 20) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [x + r * cos(a), y + r * sin(a), z]; });

export function side(q) { // the hotel's own outside wall, with a door in it
  const g = new Geo(q), { z0, z1, h } = DOOR; g.e = [9, 1.5, .8][q]; g.use('brick');
  g.box(-.09, 0, (z0 - D) / 2, .18, H, z0 + D, 0, 'xZ'); g.box(-.09, 0, z1 / 2, .18, H, -z1, 0, 'xzZ'); g.box(-.09, h, (z0 + z1) / 2, .18, H - h, z1 - z0, 0, 'xy');
  g.use('stone'); for (let i = 0; i < 6; i++) g.box(-.095, i * .5 + .01, .005, i % 2 ? .2 : .235, .48, .07, .012, 'xXyYZ'); g.box(-.1, H - .11, -D / 2, .24, .11, D + .06, .02, 'xyYZ'); return g;
}
export function escape(q) { // goes up from the left-hand door
  const g = new Geo(q); g.e = [9, 2, 1][q]; g.use('iron'); const stage = (y, k, x1) => {
    const z0 = -1.62 * k, z1 = -.28 * k, r = .018 * k; g.box(-x1 / 2 - .16, y - .05 * k, (z0 + z1) / 2, x1 - .06, .045 * k, z1 - z0, 0);
    if (q === 2) { for (let i = 0; i <= 9 * x1; i++) g.box(lerp(-.2, -x1 - .1, i / (9 * x1)), y - .004, (z0 + z1) / 2, .02, .012, z1 - z0, 0, 'xXYZ'); }
    const rail = pts => { g.tube(pts.map(p => [p[0], y + .95 * k, p[1]]), r, 6); if (q) g.tube(pts.map(p => [p[0], y + .5 * k, p[1]]), r * .7, 5); for (const p of pts) g.tube([[p[0], y - .02, p[1]], [p[0], y + .95 * k, p[1]]], r, 6); if (q === 2) for (let s = 0; s < pts.length - 1; s++) for (let i = 1; i < 7; i++) { const x = lerp(pts[s][0], pts[s + 1][0], i / 7), z = lerp(pts[s][1], pts[s + 1][1], i / 7); g.tube([[x, y, z], [x, y + .95 * k, z]], r * .45, 4); } };
    rail([[-.2, z1], [-x1 - .1, z1], [-x1 - .1, z0], [-.2, z0]]); for (const z of [z0 + .1 * k, z1 - .1 * k]) g.tube([[-x1 * .85, y - .04, z], [-.16, y - .62 * k, z]], r, 6);
  };
  stage(0, 1, 1.12); stage(H, .5, .52);
  g.at(0, 0, 0, () => { const l = ladder(new Geo(q)); for (let i = 0; i < l.count; i++) l.mt[i] = g.mat; const b = g.count; for (let i = 0; i < l.count; i++) g.v(l.p[i * 3] - 1.68, l.p[i * 3 + 1], l.p[i * 3 + 2], l.n[i * 3], l.n[i * 3 + 1], l.n[i * 3 + 2], l.uv[i * 2], l.uv[i * 2 + 1]); for (const i of l.ix) g.ix.push(b + i); }); return g;
}
export const LANTERNS = [1.28, 2.72];
export function front(q, lobby) { // one room's worth of façade, 12 cm thick, standing just clear of the rooms
  const g = new Geo(q); g.e = [9, 3, 1.4][q]; const z = .11, t = .1;
  const holes = lobby ? [[.38, .8, 1.14, 2.2], [1.42, 0, 2.58, 2.42], [2.86, .8, 3.62, 2.2]] : [[1.18, .72, 2.82, 2.36]];
  const xs = [0, ...holes.flatMap(o => [o[0], o[2]]), W]; g.use('brick');
  const slab = (x0, y0, x1, y1) => { g.use('brick'); g.quad([x0, y0, z + t / 2], [x1 - x0, 0, 0], [0, y1 - y0, 0]); if (q) { g.use('canvas'); g.quad([x1, y0, z - t / 2], [x0 - x1, 0, 0], [0, y1 - y0, 0]); } };
  for (let i = 0; i < xs.length - 1; i++) if (i % 2) { const o = holes[i >> 1]; if (o[1]) slab(o[0], 0, o[2], o[1]); slab(o[0], o[3], o[2], H); } else slab(xs[i], 0, xs[i + 1], H);
  g.use('stone');
  for (const [a, b, c, d] of holes) {
    const w = c - a, m = (a + c) / 2, y0 = b;
    if (q) { g.box(a - .02, y0, z, .04, d - y0, t + .06, 0, 'X'); g.box(c + .02, y0, z, .04, d - y0, t + .06, 0, 'x'); g.box(m, d - .005, z, w, .04, t + .06, 0, 'y'); }
    g.box(a - .07, y0, z + .07, .14, d - y0, .06, .015, 'xXZyY'); g.box(c + .07, y0, z + .07, .14, d - y0, .06, .015, 'xXZyY'); g.box(m, d, z + .08, w + .34, .17, .09, .02, 'xXyYZ'); if (q && b) g.box(m, d - .02, z + .1, .16, .25, .1, .02, 'xXyYZ');
    if (b) { g.box(m, b - .1, z + .11, w + .36, .1, .16, .02, 'xXyYZ'); if (q) { for (const s of [-1, 1]) g.box(m + s * w * .46, b - .24, z + .08, .1, .15, .09, .02, 'xXyZ');
      g.use('trim'); g.box(a + .03, b, z, .06, d - b, .05, 0, 'xXzZ'); g.box(c - .03, b, z, .06, d - b, .05, 0, 'xXzZ'); g.box(m, b, z, w, .07, .05, 0, 'yYzZ'); g.box(m, d - .06, z, w, .06, .05, 0, 'yYzZ'); g.box(m, (b + d) / 2 - .025, z, w, .05, .05, 0, 'yYzZ'); if (q === 2) { g.box(m, b, z, .035, d - b, .04, 0, 'xXzZ'); for (const y of [.25, .75]) g.box(m, lerp(b, d, y) - .012, z, w, .024, .035, 0, 'yYzZ'); } g.use('stone'); } }
  }
  if (!lobby) { g.box(W / 2, H - .16, z + .1, W, .16, .15, .03, 'yYZ'); if (q) { g.box(W / 2, H - .27, z + .07, W, .06, .07, .02, 'yYZ'); if (q === 2) for (let i = 0; i < 20; i++) g.box((i + .5) * W / 20, H - .23, z + .1, .09, .08, .08, .006, 'xXyZ'); g.use('iron'); g.at(2, .64, z + .3, () => { const n = q === 2 ? 15 : 7; g.tube([[-.95, .42, 0], [.95, .42, 0]], .016, 6); g.tube([[-.95, 0, 0], [.95, 0, 0]], .012, 6); for (let i = 0; i < n; i++) { const x = lerp(-.95, .95, i / (n - 1)); g.tube([[x, 0, 0], [x + .035, .14, .05], [x, .3, .02], [x, .42, 0]], .009, 5, 2); } g.box(0, -.03, -.08, 1.9, .025, .2, 0); }); } }
  else {
    g.box(W / 2, H - .2, z + .12, W + .1, .2, .22, .04, 'xXyYZ'); g.box(W / 2, 0, z + .06, .001, .001, .001, 0, 'Z'); for (const x of [.09, 1.28, 2.72, 3.91]) { g.box(x, 0, z + .1, .17, 2.62, .1, .02, 'xXZ'); g.box(x, 2.56, z + .11, .24, .08, .14, .02, 'xXyYZ'); g.box(x, 0, z + .11, .23, .3, .13, .02, 'xXYZ'); }
    if (q) { g.use('dark'); g.box(W / 2, 2.5, z + .1, 1.26, .27, .06, .012, 'xXyYZ'); g.use('sign'); g.quad([1.4, 2.515, z + .134], [1.2, 0, 0], [0, .24, 0]); g.use('brass'); if (q === 2) { g.tube(ring(1.2, 1.18, z + .17, .05), .009, 6); g.lathe(1.2, 1.18, z + .15, [[.03, 0], [.03, .001]], 12); g.ball(1.2, 1.13, z + .185, .022); } for (const x of LANTERNS) { g.use('brass'); g.tube([[x, 2.02, z + .14], [x, 2.08, z + .26], [x, 2.02, z + .30]], .012, 6, 3); g.lathe(x, 1.74, z + .30, [[.03, 0], [.05, .02], [.05, .02], [.075, .2], [.075, .2], [.09, .21], [.03, .28], [0, .29]], 6); g.use('bulb'); g.box(x, 1.77, z + .30, .09, .16, .09, .01); } }
  }
  return g;
}
export function lampPost(x, z) { return g => { g.use('iron'); g.lathe(x, .12, z, [[.16, 0], [.16, .12], [.1, .16], [.075, .5], [.09, .55], [.05, .6], [.038, 2.6], [.06, 2.65], [.03, 2.7], [.03, 2.95]], 18); g.tube([[x - .26, 2.72, z], [x + .26, 2.72, z]], .014, 6); g.lathe(x, 3.36, z, [[.21, 0], [.1, .16], [.03, .2], [.02, .28], [0, .3]], 6); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.tube([[x + .09 * cos(a), 2.94, z + .09 * sin(a)], [x + .172 * cos(a), 3.36, z + .172 * sin(a)]], .011, 5); } g.use('shade'); g.lathe(x, 2.94, z, [[.082, 0], [.16, .42]], 6); }; }
const fan = (g, pts, z) => { const b = g.count; for (const [x, y] of pts) g.v(x, y, z, 0, 0, 1, x, y); for (let i = 1; i < pts.length - 1; i++) g.tri(b, b + i, b + i + 1); };
export function street() { // in lobby metres, with x = 0 at the hotel's left-hand wall
  const g = new Geo(2), r = dice(77); g.e = 4;
  g.use('lead'); g.quad([-34, 0, 1.55], [72, 0, 0], [0, 0, -1.55]); g.quad([-34, 0, 0], [33.86, 0, 0], [0, 0, -5]); g.quad([4.14, 0, 0], [33, 0, 0], [0, 0, -5]); g.quad([-34, -.13, 16], [72, 0, 0], [0, 0, -14.4]); g.use('stone'); g.box(2, -.13, 1.62, 72, .135, .18, .02, 'YZ');
  // the neighbours: one storey and an attic
  const house = (x0, x1, h, up, back) => {
    const m = (x0 + x1) / 2, z = .06, top = h + up; g.use('house'); g.quad([x0, 0, z], [x1 - x0, 0, 0], [0, h, 0]); for (const [x, s] of [[x0, -1], [x1, 1]]) { g.quad([x, 0, s > 0 ? z : -5], [0, 0, s > 0 ? -5.06 : 5.06], [0, h, 0]); const b = g.count; for (const [y, q] of [[h, z], [top, -back], [h, -2 * back]]) g.v(x, y, q, s, 0, 0, .95, 20 + y); g.tri(b, b + 1, b + 2); }
    g.use('slate'); g.quad([x0 - .12, h - .06, z + .16], [x1 - x0 + .24, 0, 0], [0, up + .06, -back - .22]); g.use('dark'); g.box(m, h - .13, z + .1, x1 - x0 + .26, .1, .16, .02, 'xXyYZ'); g.use('slate'); g.box(m, top - .03, -back, x1 - x0 + .24, .08, .12, .03, 'xXYZ'); g.box(m, 0, z + .03, x1 - x0, .22, .07, .02, 'YZ');
    for (const [x, tall] of [[x0 + .55, .85], [x1 - .9, 1.05]]) { g.use('house'); const y0 = top - .5; g.quad([x - .34, y0, -back + .3], [.68, 0, 0], [0, tall + .5, 0]); for (let i = g.count - 4; i < g.count; i++) g.uv[i * 2 + 1] += 20; g.use('stone'); g.box(x, top + tall, -back, .8, .09, .7, .02); g.use('clay'); for (const s of [-.2, .02, .22]) g.lathe(x + s, top + tall + .08, -back, [[.075, 0], [.06, .26], [.085, .28], [.075, .34]], 10); }
    const n = Math.max(1, Math.round((x1 - x0) / 3.2)); for (let i = 0; i < n; i++) { const x = lerp(x0, x1, (i + .5) / n), y = h + up * .16, zz = -back * .14; g.use('house'); g.quad([x - .36, y, zz + .16], [.72, 0, 0], [0, .62, 0]); const c = g.count - 4; for (let k = 0; k < 4; k++) { g.uv[(c + k) * 2] = .95 + (k & 1 ? .36 : -.36); g.uv[(c + k) * 2 + 1] = 40.35 + (k > 1 ? .42 : -.42); } g.use('slate'); g.quad([x - .46, y + .58, zz + .24], [.46, .34, 0], [0, 0, -1.1]); g.quad([x, y + .92, zz + .24], [.46, -.34, 0], [0, 0, -1.1]); g.use('slate'); fan(g, [[x - .4, y + .62], [x + .4, y + .62], [x, y + .9]], zz + .165); g.quad([x + .36, y, zz + .16], [0, 0, -.7], [0, .62, 0]); g.quad([x - .36, y, zz - .54], [0, 0, .7], [0, .62, 0]); g.use('dark'); g.box(x, y - .03, zz + .17, .84, .05, .06, .01, 'xXyYZ'); for (const s of [-1, 1]) g.box(x + s * .36, y, zz + .17, .05, .62, .04, .01, 'xXZ'); }
  };
  house(-7.6, -1.75, 2.45, 1.15, 1.7); house(-14.2, -7.62, 2.9, 1.3, 1.8); house(-22, -14.22, 2.3, 1.2, 1.7); house(5.75, 11.2, 2.7, 1.2, 1.7); house(11.22, 18.4, 2.35, 1.1, 1.7); house(18.42, 27, 2.8, 1.2, 1.7);
  // and the rest of the town, which is only scenery
  g.use('skyline'); [[-5.5, 3.1, 1.0, .9], [-9, 3.3, 1.2, 1], [-15, 3.0, 1.7, 1.2]].forEach(([z, y, vary, w], row) => { let x = -44 - row * 8; while (x < 48 + row * 8) { const q = w * (1.1 + 1.7 * r()), h = y + vary * (r() - .3), k = r(), f = (...p) => fan(g, p, z), p = -3; f([x, p], [x + q, p], [x + q, h], [x, h]); if (k < .42) f([x - .05, h], [x + q + .05, h], [x + q / 2, h + q * .34]); else if (k < .52) { f([x + q * .3, h], [x + q * .7, h], [x + q * .7, h + .9], [x + q * .3, h + .9]); f([x + q * .24, h + .9], [x + q * .76, h + .9], [x + q * .5, h + 2.1 + row * .4]); } else if (k < .6) f(...Array.from({ length: 13 }, (_, i) => [x + q / 2 + q * .42 * cos(i / 12 * PI), h + q * .42 * sin(i / 12 * PI)])); else if (k < .8) { const c = x + q * (.2 + .5 * r()); f([c, h], [c + .22, h], [c + .22, h + .6], [c, h + .6]); } x += q + (r() < .2 ? .3 : 0); } });
  lampPost(-3.1, 1.15)(g); lampPost(8.2, 1.15)(g);
  // the sign that never changes
  g.use('iron'); g.tube([[-.18, 2.72, .02], [-.9, 2.72, .02]], .014, 6); for (const x of [-.32, -.78]) g.tube([[x, 2.72, .02], [x, 2.6, .02]], .006, 5); g.use('dark'); g.box(-.55, 2.18, .02, .72, .42, .05, .015); g.use('neon'); g.quad([-.89, 2.2, .048], [.68, 0, 0], [0, .38, 0]);
  return g;
}
export const CHIMNEYS = [[-7.05, 4.9], [-2.65, 5.1], [6.3, 5.2], [10.3, 5.4]];
