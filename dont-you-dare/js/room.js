// The room the cat is in. Same metres and the same origin as the village: the wall with the window is the plane z = 0, the room is z > 0,
// and the table top is y = 0. It is also the sky over the village, seven hundred times larger.
import { Geo } from './geo.js';
import { WIN } from './village.js';
import { rng, TAU, mix } from './math.js';

export const R = { wood: 20, paint: 21, curtain: 22, paper: 23, ceramic: 24, wool: 25, metal: 26, opal: 27, fire: 28, needle: 29, bauble: 30, bulb: 31, floor: 32, cloth: 33, brick: 35 };
export const TABLE = { x0: -.62, x1: .27, z0: .001, z1: .40 };
export const LAMP = [.185, .200, .755];
export const LAMP_R = .046;
export const FLOOR = -.75;
export const FIRE = [-2.12, -.5, 1.9];
// Resting places of the loose things. Group n in the mesh is LOOSE[n - 1].
export const LOOSE = [
  { p: [-.395, .031, .205], r: .042 }, // cup and saucer
  { p: [-.262, .036, .115], r: .036 }, // wool
  { p: [-.315, .006, .325], r: .04 },  // spectacles
  { p: [.165, .0225, .085], r: .022 }, // bauble
  { p: [.115, .0165, .058], r: .016 }, // bauble
  { p: [-.16, .004, .335], r: .05 },   // pencil
  { p: [-.395, .046, .205], r: .03 },  // the tea itself
  { p: [.168, .60, .29], r: .02 },    // the light cord, hung from out of sight
];

export function buildRoom() {
  const g = new Geo(), rnd = rng(5), bulbs = [];
  const W = WIN, D = 3.7, X = 2.2, C = 1.75, F = FLOOR;
  // window wall, with the opening
  g.use([.74, .66, .52], R.paper);
  const w = (x0, x1, y0, y1) => g.quad([x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]);
  w(-X, -W.x, F, C); w(W.x, X, F, C); w(-W.x, W.x, F, W.y0); w(-W.x, W.x, W.y1, C);
  g.use([.70, .69, .65], R.paint);
  for (const s of [-1, 1]) { const a = [s * W.x, W.y0, -.06], b = [s * W.x, W.y0, 0], c = [s * W.x, W.y1, 0], d = [s * W.x, W.y1, -.06]; s < 0 ? g.quad(a, b, c, d) : g.quad(b, a, d, c); }
  g.quad([-W.x, W.y1, 0], [W.x, W.y1, 0], [W.x, W.y1, -.06], [-W.x, W.y1, -.06]); g.quad([-W.x, W.y0, -.06], [W.x, W.y0, -.06], [W.x, W.y0, 0], [-W.x, W.y0, 0]);
  // frame, mullions
  const bar = (x, y, sx, sy, z = -.055, sz = .034) => g.rbox(x, y, z, sx, sy, sz, .005, 2);
  for (const x of [-W.x + .014, W.x - .014]) bar(x, .52, .034, 1.0); bar(0, W.y0 + .014, .72, .034); bar(0, W.y1 - .014, .72, .034);
  for (const x of [-.12, .12]) bar(x, .52, .018, 1.0, -.055, .028); for (const y of [.355, .69]) bar(0, y, .72, .018, -.055, .028);
  g.use([.9, .7, .3], R.metal, .3); g.lathe(.335, .30, -.03, [[.0, .0], [.007, .0], [.006, .01], [.0, .012]], 10); g.tube([[.335, .30, -.03], [.335, .30, -.012], [.325, .335, -.010], [.32, .37, -.012]], .0042, 8);
  // architrave
  g.use([.70, .69, .65], R.paint); for (const s of [-1, 1]) g.rbox(s * (W.x + .035), .52, .008, .07, 1.14, .022, .006, 2); g.rbox(0, W.y1 + .035, .008, .86, .07, .026, .006, 2);

  // table
  g.use([.52, .33, .20], R.wood); const T = TABLE; g.rbox((T.x0 + T.x1) / 2, -.0175, (T.z0 + T.z1) / 2, T.x1 - T.x0, .035, T.z1 - T.z0, .009, 4);
  g.rbox((T.x0 + T.x1) / 2, -.075, (T.z0 + T.z1) / 2, T.x1 - T.x0 - .07, .08, T.z1 - T.z0 - .07, .004, 2);
  for (const x of [T.x0 + .05, T.x1 - .05]) for (const z of [T.z0 + .05, T.z1 - .05]) g.lathe(x, F, z, [[.012, 0], [.018, .03], [.014, .08], [.02, .3], [.024, .55], [.016, .58], [.026, .62], [.026, .72]], 12);

  // curtains
  g.use([.42, .055, .05], R.curtain);
  for (const s of [-1, 1]) g.sheet((u, v) => {
    const a = mix(.74, .365 + .02 * Math.sin(v * 4), u), f = u * 8.5 * TAU / 2;
    return [s * a, mix(1.32, s < 0 ? .004 : -.62, v), .058 + .019 * Math.sin(f + Math.sin(v * 3 + s) * .5) + .006 * Math.sin(f * 2.3 + v * 5)];
  }, 90, 26, { flip: s < 0 });
  g.use([.55, .36, .14], R.metal, .35); g.tube([[-.85, 1.31, .04], [.85, 1.31, .04]], .011, 10); for (const s of [-1, 1]) g.ball(s * .87, 1.31, .04, .024, 12);

  // the rest of the room, which is mostly sky
  g.use([.30, .17, .09], R.floor); g.quad([-X, F, D], [X, F, D], [X, F, 0], [-X, F, 0]);
  g.use([.36, .10, .08], R.cloth, .5); g.lathe(-.3, F, 1.7, [[.95, .0], [.95, .012], [0, .012]], 48);
  g.use([.40, .38, .34], R.paint); g.quad([-X, C, 0], [X, C, 0], [X, C, D], [-X, C, D]);
  g.use([.20, .30, .30], R.paper); g.quad([X, F, D], [-X, F, D], [-X, C, D], [X, C, D]); g.quad([X, F, 0], [X, F, D], [X, C, D], [X, C, 0]); g.quad([-X, F, D], [-X, F, 0], [-X, C, 0], [-X, C, D]);
  // pictures on the walls
  for (const [x, y, a, b] of [[.35, .55, .5, .38], [-.5, .75, .3, .4], [-1.2, .5, .42, .3]]) { g.use([.45, .31, .12], R.metal, .4); g.rbox(x, y, D - .02, a, b, .03, .008, 2); g.use([.30, .27, .20], R.cloth); g.box(x, y, D - .035, a - .06, b - .06, .01); }
  // fireplace on the left wall
  { const [fx, , fz] = FIRE, k = -X; g.use([.34, .16, .11], R.brick); g.box(k + .10, F + .5, fz - .52, .2, 1.0, .30); g.box(k + .10, F + .5, fz + .52, .2, 1.0, .30); g.box(k + .10, F + .87, fz, .2, .26, .74); g.use([.05, .035, .03], R.brick); g.box(k + .02, F + .4, fz, .02, .8, .74);
    g.use([.30, .16, .08], R.wood); g.rbox(k + .15, F + 1.04, fz, .3, .07, 1.5, .01, 2); g.use([.12, .12, .12], R.brick); g.box(k + .2, F + .02, fz, .5, .04, 1.5);
    g.use([.13, .08, .05], R.wood); g.tube([[k + .12, F + .09, fz - .22], [k + .16, F + .11, fz + .22]], .045, 8); g.tube([[k + .16, F + .17, fz - .16], [k + .1, F + .15, fz + .2]], .04, 8);
    g.use([1, .5, .14], R.fire); for (let i = 0; i < 7; i++) { const z = fz + (i - 3) * .075, h = .30 + .1 * Math.sin(i * 2.4), b = g.p.length / 3; g.quad([k + .13 + .01 * (i % 3), F + .08, z - .09], [k + .13 + .01 * (i % 3), F + .08, z + .09], [k + .13, F + .08 + h, z + .09], [k + .13, F + .08 + h, z - .09]); for (let q = 0; q < 4; q++) { g.m[(b + q) * 4 + 2] = q === 1 || q === 2 ? 255 : 0; g.c[(b + q) * 4 + 3] = q > 1 ? 255 : 0; } }
    for (const [z, c] of [[-.38, [.6, .08, .07]], [-.13, [.10, .28, .18]], [.13, [.6, .08, .07]], [.38, [.8, .75, .65]]]) { g.use(c, R.wool); g.tube([[k + .31, F + 1.0, fz + z], [k + .31, F + .82, fz + z], [k + .32, F + .76, fz + z + .02], [k + .32, F + .73, fz + z + .09]], .036, 10); g.use([.9, .88, .82], R.wool); g.lathe(k + .31, F + .95, fz + z, [[.043, 0], [.045, .06], [.03, .07]], 10); }
  }
  // armchair, and somebody in it
  { const x = -1.05, z = 2.35; g.at([x, F, z], .5 + Math.PI / 2); g.use([.16, .26, .24], R.cloth, .3); g.rbox(0, .24, 0, .72, .3, .66, .08, 4); g.rbox(0, .62, .30, .74, .84, .17, .08, 4); for (const s of [-1, 1]) g.rbox(s * .37, .38, -.02, .16, .5, .68, .075, 4);
    g.use([.50, .20, .22], R.wool); g.rbox(0, .55, .06, .42, .5, .28, .12, 4); g.use([.75, .72, .64], R.wool, .4); g.rbox(0, .42, -.26, .5, .12, .5, .05, 3); g.use([.80, .60, .48], R.cloth); g.ball(0, .93, .03, .10, 18, 1.15); g.use([.72, .70, .68], R.wool); g.ball(0, .965, .055, .112, 18, 1.0); g.ball(0, 1.075, .11, .052, 12);
    g.use([.72, .40, .16], R.cloth); g.box(0, .66, -.26, .26, .19, .03); g.t = null; }
  // the tree. From the village its lights are the stars.
  { const x = 1.22, z = 2.75, H = 2.15; g.use([.05, .13, .085], R.needle); for (let k = 0; k < 13; k++) { const t = k / 13, r = .74 * (1 - t) + .05, y = F + .28 + H * .86 * t; g.sheet((u, v) => { const a = u * TAU, tip = Math.abs(Math.sin(a * 8 + k * 2)); const q = r * v * (.74 + .26 * tip + .08 * Math.sin(a * 23 + k)); return [x + Math.cos(a) * q, y + .22 * (1 - Math.pow(v, .8)) - .05 * v * v * tip, z + Math.sin(a) * q]; }, 64, 4, { wrapU: true, ao: (u, v) => .15 + .85 * v }); }
    g.use([.35, .2, .1], R.wood); g.lathe(x, F, z, [[.14, 0], [.18, .26], [.0, .26]], 14);
    const cs = [[1, .72, .36], [1, .78, .46], [.42, .72, 1], [1, .40, .30], [.55, 1, .62], [1, .80, .50]];
    for (let i = 0; i < 118; i++) { const t = (i + .5) / 118, a = i * 2.39996 + rnd() * .3, r = (.74 * (1 - t) + .06) * .97, y = F + .3 + H * .86 * t; bulbs.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r, cs[i % 6], .0052 + .003 * rnd()]); }
    g.use([1, .85, .4], R.bulb, 1); g.ball(x, F + H + .22, z, .04, 8);
    for (let i = 0; i < 26; i++) { const t = (i + .5) / 26 * .85, a = i * 2.4 + 1.1, r = (.74 * (1 - t) + .05) * .98; g.use([[.7, .08, .08], [.8, .6, .2], [.75, .78, .8]][i % 3], R.bauble); g.ball(x + Math.cos(a) * r, F + .28 + H * .86 * t, z + Math.sin(a) * r, .034, 12); } }
  // a string of lights along the walls
  { const P = [[-2.15, 1.45, .5], [-2.15, 1.5, 1.4], [-2.15, 1.4, 2.4], [-2.0, 1.5, 3.62], [-1.1, 1.35, 3.64], [-.3, 1.5, 3.64], [.5, 1.36, 3.64], [1.3, 1.52, 3.64], [2.15, 1.42, 3.5], [2.15, 1.5, 2.4], [2.15, 1.38, 1.4], [2.15, 1.5, .5]];
    for (let i = 1; i < P.length; i++) for (let k = 0; k < 13; k++) { const t = (k + .5) / 13, a = P[i - 1], b = P[i]; bulbs.push([mix(a[0], b[0], t) + (rnd() - .5) * .05, mix(a[1], b[1], t) - .46 * 4 * t * (1 - t) * (.5 + .5 * ((i * 7) % 3) / 2) + (rnd() - .5) * .05, mix(a[2], b[2], t), [1, .80 + .1 * rnd(), .55 + .4 * rnd()], .0035 + .004 * rnd()]); } }
  for (const [x, y, z, c, r] of bulbs) { g.use(c, R.bulb, 1); g.ball(x, y, z, r, 6); }

  // lamp: brass stem, opal globe
  { const [x, y, z] = LAMP; g.use([.86, .62, .25], R.metal, .28); g.lathe(x, F, z, [[.13, 0], [.13, .012], [.02, .03], [.009, .05], [.009, y - F - LAMP_R - .02], [.02, y - F - LAMP_R - .012], [.024, y - F - LAMP_R + .008], [.0, y - F - LAMP_R + .008]], 24); g.use([1, .86, .66], R.opal, 1); g.ball(x, y, z, LAMP_R, 40); }

  // Loose things, modelled about their own pivots.
  const loose = (n, f) => { g.group = n; f(); g.group = 0; };
  loose(1, () => { g.use([.86, .84, .78], R.ceramic, .2); const y = -.031; g.lathe(0, y, 0, [[.0, .001], [.028, .0], [.03, .003], [.055, .010], [.058, .012], [.055, .013], [.03, .006], [0, .005]], 40); g.lathe(0, y + .005, 0, [[.0, 0], [.018, .0], [.019, .004], [.024, .008], [.034, .024], [.0385, .046], [.0395, .052], [.0380, .052], [.0365, .046], [.032, .025], [.022, .010], [0, .008]], 44);
    g.tube([[.036, y + .046, 0], [.050, y + .048, 0], [.056, y + .038, 0], [.052, y + .026, 0], [.034, y + .020, 0]], .0034, 10);
    g.use([.80, .80, .78], R.metal, .2); g.tube([[.046, y + .0145, .012], [.02, y + .016, .044], [-.012, y + .021, .062]], .0016, 6); g.ball(.050, y + .015, .008, .008, 12, .35); });
  loose(2, () => { const r = .036; g.use([.62, .06, .07], R.wool); g.ball(0, 0, 0, r * .965, 24); const Q = rng(3); for (let k = 0; k < 46; k++) { const a = Q() * TAU, b = Math.acos(2 * Q() - 1), n = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)], u = Math.abs(n[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let x = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]; const l = Math.hypot(...x); x = x.map(v => v / l); const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]], off = (Q() - .5) * .5, pts = []; for (let i = 0; i <= 26; i++) { const t = i / 26 * TAU * .8, c = Math.cos(t), s = Math.sin(t), q = Math.sqrt(1 - off * off); pts.push([0, 1, 2].map(e => (x[e] * c * q + y[e] * s * q + n[e] * off) * r * (1 + .012 * Math.sin(k)))); } g.tube(pts, .0017, 5); }
    const tail = []; for (let i = 0; i <= 60; i++) { const t = i / 60; tail.push([.005 + .06 * t + .034 * Math.sin(t * 9) * t, -r + .002 + .001 * Math.sin(t * 20), r * .75 + .11 * t + .03 * Math.cos(t * 7) * t - .02]); } g.tube(tail, .0017, 6); });
  loose(3, () => { g.use([.10, .055, .03], R.ceramic, .3); for (const s of [-1, 1]) { const p = []; for (let i = 0; i <= 30; i++) { const a = i / 30 * TAU; p.push([s * .03 + Math.cos(a) * .0215, .012 + Math.sin(a) * .0185, 0]); } g.tube(p, .0017, 8, false); g.tube([[s * .0515, .018, 0], [s * .054, .018, -.006], [s * .050, .015, -.07], [s * .043, .0, -.105]], .0016, 7); } g.tube([[-.0085, .014, 0], [0, .019, .001], [.0085, .014, 0]], .0016, 7); });
  loose(4, () => { g.use([.72, .07, .06], R.bauble); g.ball(0, 0, 0, .0225, 36); g.use([.85, .66, .28], R.metal, .3); g.lathe(0, .021, 0, [[.006, 0], [.006, .006], [.002, .007], [0, .007]], 12); });
  loose(5, () => { g.use([.82, .62, .20], R.bauble); g.ball(0, 0, 0, .0165, 32); g.use([.85, .66, .28], R.metal, .3); g.lathe(0, .015, 0, [[.0045, 0], [.0045, .005], [0, .005]], 12); });
  loose(6, () => { g.use([.86, .60, .10], R.ceramic, .35); g.tube([[-.055, 0, 0], [.045, 0, 0]], .0037, 6); g.use([.82, .66, .46], R.wool); g.tube([[.045, 0, 0], [.056, 0, 0]], t => .0037 * (1 - t) + .0009, 6); g.use([.75, .3, .3], R.wool); g.tube([[-.055, 0, 0], [-.063, 0, 0]], .0037, 8); });
  loose(8, () => { g.use([.85, .80, .68], R.wool); g.tube([[0, .9, 0], [0, -.435, 0]], .0011, 6); g.use([.40, .22, .12], R.wood, .5); g.lathe(0, -.460, 0, [[0, 0], [.0035, .0015], [.0058, .006], [.0064, .012], [.0054, .018], [.0062, .0195], [.0060, .0215], [.0030, .025], [.0020, .028], [0, .028]], 20); });
  return { geo: g.done(), bulbs };
}

// Wooden base with its plaque, in globe space: origin at the centre of the glass. y up, plaque towards +z.
export function buildBase(r) {
  const g = new Geo(), y = -.1;
  g.use([.27, .13, .075], R.wood, .5);
  g.lathe(0, y, 0, [[0, 0], [.063, 0], [.067, .004], [.067, .011], [.0635, .015], [.0615, .020], [.0590, .050], [.0580, .057], [.0605, .061], [.0612, .066], [.0595, .071], [.0560, .0735], [.050, .070]], 80);
  g.use([.83, .62, .26], R.metal, .22); g.lathe(0, y + .0565, 0, [[.0578, 0], [.0596, .0012], [.0578, .0026]], 80);
  const base = g.p.length / 3;
  g.use([.84, .64, .28], R.metal, .9);
  g.sheet((u, v) => { const a = (u - .5) * .92, q = .0621 - .0016 * v; return [Math.sin(a) * q, y + .0255 + v * .0180, Math.cos(a) * q]; }, 26, 3);
  const n = g.p.length / 3; for (let i = base, k = 0; i < n; i++, k++) { g.m[i * 4 + 2] = Math.round((k % 27) / 26 * 255); g.c[i * 4 + 3] = Math.round(Math.floor(k / 27) / 3 * 255); g.m[i * 4 + 3] = 0; }
  return g.done();
}
