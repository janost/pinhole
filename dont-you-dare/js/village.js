// The village under the glass. Metres. Our house is the one on the knoll; its upstairs window is centred on x = 0 in the plane z = 0
// and looks along -z, over the green. DOME is the glass.
import { Geo } from './geo.js';
import { rng, smooth, clamp, mix, TAU, norm } from './math.js';

export const DOME = { c: [0, 9, -10], r: 42 };
export const M = { plaster: 0, stone: 1, wood: 2, tile: 3, snow: 4, ground: 5, pane: 6, fir: 7, ice: 8, cloth: 9, lamp: 10 };
export const WIN = { x: .36, y0: .02, y1: 1.02 };   // the opening of our window

const N2 = (() => { const r = rng(7), g = Array.from({ length: 4096 }, () => r()); return (x, y) => { const X = Math.floor(x), Y = Math.floor(y), f = x - X, h = y - Y, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h), k = (i, j) => g[(i * 73 + j * 151 & 4095)]; return mix(mix(k(X, Y), k(X + 1, Y), a), mix(k(X, Y + 1), k(X + 1, Y + 1), a), b); }; })();
const POND = [4.5, -20, 6.2, 4.4];
const pondD = (x, z) => Math.hypot((x - POND[0]) / POND[2], (z - POND[1]) / POND[3]);

// x, z, yaw, width, depth, wall height, look
const HOUSES = [
  [-9.5, -13.5, .42, 6.2, 5, 3.1, 0], [10.8, -12.5, -.55, 6.4, 5.2, 3.3, 1], [-15.5, -25, .95, 7, 5, 3.4, 2], [-5.2, -31.5, .12, 6.4, 5, 3, 3],
  [17.5, -23.5, -1.05, 6.6, 5, 3.4, 4], [-23, -11, 1.2, 6, 5, 3.2, 5], [22.5, -7, -1.35, 6, 5, 3.1, 0], [-13, -40, .5, 5.6, 4.6, 3, 1],
  [3, -44, 0, 6, 4.6, 3.1, 5], [-15, 8, 2.6, 6.4, 5, 3.4, 4], [15.5, 9.5, -2.6, 6.2, 5, 3.3, 2], [23, -34, -.9, 5.6, 4.6, 3.1, 3],
];
const CHURCH = [11.5, -33.5, -.35];
const PATHS = [[[0, -1.5], [.8, -8], [-2.2, -14], [-1.8, -24], [5, -28.5], [11, -30]], [[-1.9, -15], [-6, -16.5], [-12, -19]], [[-.5, -11], [6, -10], [9.5, -14.5]], [[9.5, -14.5], [14, -20], [17, -27], [12, -30]], [[-1.8, -24], [-6, -27], [-12, -29]]];
const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const pathD = (x, z) => { let d = 99; for (const p of PATHS) for (let i = 1; i < p.length; i++) d = Math.min(d, segD(x, z, p[i - 1], p[i])); return d; };

export function ground(x, z) {
  const d = Math.hypot(x - DOME.c[0], z - DOME.c[2]);
  let h = -5.9 + (N2(x * .11 + 40, z * .11 + 40) - .5) * 1.5 + (N2(x * .33, z * .33) - .5) * .4;
  h += smooth(20, 39, d) * (3.6 + 2.2 * N2(x * .09 + 9, z * .09 + 3));
  h = mix(h, -3.35, 1 - smooth(6, 14, Math.hypot(x, z - 3.2)));
  const p = pondD(x, z); h = mix(-6.35, h, smooth(.95, 1.55, p)); if (p < 1) h = -6.42;
  h -= .13 * (1 - smooth(.35, .95, pathD(x, z)));
  return h;
}
// Height of roofs and trees, so that snow lands on them.
const roofs = [], cones = [];
export function surface(x, z) {
  let h = ground(x, z);
  for (const r of roofs) { const dx = x - r.x, dz = z - r.z, c = Math.cos(r.a), s = Math.sin(r.a), u = dx * c - dz * s, v = dx * s + dz * c; if (Math.abs(u) < r.w && Math.abs(v) < r.d) h = Math.max(h, r.y + r.rise * (1 - Math.abs(v) / r.d) + .25); }
  for (const t of cones) { const d = Math.hypot(x - t[0], z - t[1]); if (d < t[2]) h = Math.max(h, t[3] + t[4] * (1 - d / t[2])); }
  return h;
}

const SNOW = [.93, .95, 1];
// Pillow of snow on a sloping rectangle: corner o, edges U and V, thickness t. Its depth travels in the vertex so it can melt into the roof.
function snowPad(g, o, U, V, t, nu, nv, seed, sag = 0) {
  g.use(SNOW, M.snow);
  const R = (u, v) => { const a = 1 - Math.pow(Math.abs(2 * u - 1), 9), b = 1 - Math.pow(Math.abs(2 * v - 1), 9); return Math.pow(Math.max(0, a * b), .36) * (.72 + .56 * N2(u * 5 + seed, v * 3 + seed * 1.7)); };
  g.sheet((u, v) => { const h = R(u, v) * t; const lip = sag * Math.max(0, v - .9) * 10 * (.5 + N2(u * 9 + seed, 3)); return [o[0] + U[0] * u + V[0] * v, o[1] + U[1] * u + V[1] * v + h - .03 - lip * .12, o[2] + U[2] * u + V[2] * v]; }, nu, nv, { flip: U[2] * V[0] - U[0] * V[2] < 0, hh: (u, v) => clamp(R(u, v) * t / .6 + .05) });
}

const WALLS = [[.80, .70, .55], [.62, .26, .20], [.55, .52, .50], [.66, .68, .66], [.82, .60, .42], [.70, .40, .33]];
const DOORS = [[.16, .32, .30], [.50, .13, .10], [.14, .22, .38], [.42, .28, .10], [.10, .24, .16], [.35, .10, .22]];

export function buildVillage() {
  const g = new Geo(), R = rng(20), lights = [], smokes = [], figs = [], rr = (a, b) => a + (b - a) * R();

  // The ground, polar so that detail sits in the middle and the rim is a clean circle.
  g.use(SNOW, M.ground);
  const rim = DOME.r * .985;
  g.sheet((u, v) => { const a = u * TAU, q = Math.pow(v, .8) * rim * .945, x = DOME.c[0] + Math.cos(a) * q, z = DOME.c[2] + Math.sin(a) * q; return [x, ground(x, z), z]; }, 190, 92, { wrapU: true });
  g.use([.42, .55, .68], M.ice); g.sheet((u, v) => { const a = u * TAU; return [POND[0] + Math.cos(a) * v * POND[2] * 1.12, -6.36, POND[1] + Math.sin(a) * v * POND[3] * 1.12]; }, 40, 3, { wrapU: true });

  // A lit window set into a wall face. f maps (across, up, out) to house space.
  const pane = (f, cx, cy, w, h, lum, frame, gx = 2, gy = 2) => {
    g.use([lum, lum * rr(.86, 1), rr(.0, 1)], M.pane, lum);
    const b = g.p.length / 3; g.quad(f(cx - w / 2, cy - h / 2, .02), f(cx + w / 2, cy - h / 2, .02), f(cx + w / 2, cy + h / 2, .02), f(cx - w / 2, cy + h / 2, .02));
    // uv goes in the depth byte and ao: enough for a gradient and a curtain
    for (let k = 0; k < 4; k++) { g.m[(b + k) * 4 + 2] = (k === 1 || k === 2) ? 255 : 0; g.c[(b + k) * 4 + 3] = k > 1 ? 255 : 0; }
    g.use(frame, M.wood);
    const bar = (x, y, sx, sy, o = .06) => { const a = f(x - sx / 2, y - sy / 2, 0), c = f(x + sx / 2, y + sy / 2, o); g.box((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2, Math.abs(a[0] - c[0]) || .01, Math.abs(a[1] - c[1]), Math.abs(a[2] - c[2]) || .01); };
    bar(cx, cy + h / 2 + .05, w + .2, .1, .1); bar(cx - w / 2 - .05, cy, .1, h, .09); bar(cx + w / 2 + .05, cy, .1, h, .09); bar(cx, cy - h / 2 - .05, w + .3, .1, .2);
    for (let i = 1; i < gx; i++) bar(cx - w / 2 + w * i / gx, cy, .045, h); for (let i = 1; i < gy; i++) bar(cx, cy - h / 2 + h * i / gy, w, .045);
    const s0 = f(cx - w / 2 - .14, cy - h / 2, .02), s1 = f(cx + w / 2 + .14, cy - h / 2, .02), s2 = f(cx - w / 2 - .14, cy - h / 2, .2);
    snowPad(g, s0, [s1[0] - s0[0], 0, s1[2] - s0[2]], [s2[0] - s0[0], 0, s2[2] - s0[2]], .09, 6, 3, R() * 50);
    if (lum > .25) { const c = f(cx, cy, .1), o = f(cx, cy, 1.1), p = g.P(c), q = g.P(o); lights.push({ p, n: norm([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), a: w * h * lum, c: [1, .62, .27] }); }
  };

  const gable = (x, y, z, yaw, w, d, h, rise, look, opt = {}) => {
    g.at([x, y, z], yaw);
    const wall = WALLS[look], fr = look === 1 ? [.85, .82, .74] : [.30, .20, .13], hw = w / 2, hd = d / 2, mat = look === 2 ? M.stone : look === 1 ? M.stone : M.plaster;
    const W = (a, b, ao0, ao1, y0, y1) => g.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [ao0, ao0, ao1, ao1]);
    const cs = [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]];
    const y0 = opt.low ?? -1.2;
    for (let k = 0; k < 4; k++) {
      if (k === 2 && opt.hole) continue;
      const a = cs[k], b = cs[(k + 1) % 4];
      g.use([.46, .45, .45], M.stone); W(a, b, .4, .7, y0, .55); g.use(wall, mat, look === 1 ? 1 : 0); W(a, b, .72, 1, .55, h * .6); W(a, b, 1, .5, h * .6, h);
      if (k % 2) { const s = k === 1 ? 1 : -1; g.tri([s * hw, h, hd * s], [s * hw, h, -hd * s], [s * hw, h + rise, 0], .6); }
    }
    if (look === 0 || look === 3 || look === 5) { // timber framing
      g.use([.17, .11, .075], M.wood);
      for (const s of [-1, 1]) {
        if (!(opt.hole && s < 0)) { for (let i = 0; i <= 5; i++) g.box(-hw + w * i / 5, h * .5 + .2, s * (hd + .02), .15, h - .5, .08); g.box(0, h * .56, s * (hd + .025), w, .14, .08); g.box(0, h - .08, s * (hd + .025), w, .16, .08); }
        g.box(s * (hw + .02), h * .5 + .2, 0, .08, h - .5, .15); g.box(s * (hw + .02), h - .02, 0, .08, .16, d); g.box(s * (hw + .02), h + rise * .42, 0, .08, rise * .8, .14);
      }
    }
    // roof: two slabs, bargeboards, and the snow
    const ov = .42, og = .38, sl = rise / hd, ex = hd + ov, ey = h - ov * sl;
    for (const s of [-1, 1]) {
      const A = [-hw - og, ey, s * ex], B = [hw + og, ey, s * ex], C = [hw + og, h + rise, 0], D = [-hw - og, h + rise, 0], up = v => [v[0], v[1] + .16, v[2]];
      g.use([.24, .15, .13], M.tile);
      s > 0 ? g.quad(up(A), up(B), up(C), up(D)) : g.quad(up(B), up(A), up(D), up(C)); g.use([.16, .11, .08], M.wood);
      s > 0 ? g.quad(B, A, D, C, .45) : g.quad(A, B, C, D, .45); s > 0 ? g.quad(A, B, up(B), up(A)) : g.quad(B, A, up(A), up(B));
      s > 0 ? (g.quad(B, C, up(C), up(B)), g.quad(D, A, up(A), up(D))) : (g.quad(C, B, up(B), up(C)), g.quad(A, D, up(D), up(A)));
      const o = s > 0 ? up(D) : up(C), U = [(w + 2 * og) * s, 0, 0], V = [0, ey - h - rise - .03, s * (ex + .1)];
      snowPad(g, [o[0], o[1] - .02, o[2] - s * .06], U, V, .46, 22, 10, R() * 90, 1);
    }
    roofs.push({ x, z, a: yaw, w: hw + og, d: ex, y: y + ey, rise: h + rise - ey });
    // chimney
    if (!opt.noChimney) {
      const cx = hw * (R() < .5 ? -.62 : .62), cy = h + rise * .55; g.use([.42, .24, .19], M.stone, 1); g.box(cx, cy + .9, hd * .3, .62, 2.6, .62); g.box(cx, cy + 2.2, hd * .3, .76, .16, .76);
      g.use([.55, .33, .23], M.plaster); g.lathe(cx, cy + 2.25, hd * .3, [[.17, 0], [.14, .4], [.17, .42], [.1, .42]], 10);
      snowPad(g, [cx - .38, cy + 2.27, hd * .3 - .38], [.76, 0, 0], [0, 0, .76], .16, 6, 6, 3); smokes.push(g.P([cx, cy + 2.75, hd * .3]));
    }
    const F = { f: (a, b, o) => [a, b, hd + o], b: (a, b, o) => [-a, b, -hd - o], r: (a, b, o) => [hw + o, b, -a], l: (a, b, o) => [-hw - o, b, a] };
    if (opt.plain) return { F, fr, hw, hd };
    const L = () => { const k = R(); return k < .16 ? .06 : k < .4 ? rr(.4, .6) : rr(.75, 1); };
    // the front has a door, the rest have windows
    g.use(DOORS[look], M.wood, .5); g.box(0, 1.05, hd + .03, 1, 2.1, .1); g.use(fr, M.wood); g.box(0, 2.16, hd + .06, 1.24, .12, .16); g.box(-.56, 1.05, hd + .06, .12, 2.1, .14); g.box(.56, 1.05, hd + .06, .12, 2.1, .14);
    g.use([.85, .65, .25], M.lamp, .1); g.ball(.36, 1.05, hd + .11, .045, 8);
    g.use([.13, .30, .12], M.fir, 0); { const n = 18; for (let i = 0; i < n; i++) { const a = i / n * TAU; g.ball(Math.cos(a) * .2, 1.55 + Math.sin(a) * .2, hd + .13, .075, 6); } } g.use([.75, .08, .07], M.cloth); g.ball(0, 1.37, hd + .2, .055, 8);
    g.use([.5, .5, .5], M.stone); g.box(0, -.06, hd + .5, 1.6, .24, 1); snowPad(g, [-.8, .05, hd + .05], [1.6, 0, 0], [0, 0, 1], .07, 8, 5, 8);
    lights.push({ p: g.P([0, 2.35, hd + .35]), n: [0, -1, 0], a: 1.1, c: [1, .7, .36] }); g.use([1, .72, .36], M.lamp, 1); g.ball(0, 2.42, hd + .24, .085, 8);
    pane(F.f, -hw * .6, 1.55, 1, 1.05, L(), fr); pane(F.f, hw * .6, 1.55, 1, 1.05, L(), fr);
    pane(F.b, -hw * .5, 1.55, 1, 1.05, L(), fr); pane(F.b, hw * .45, 1.55, .9, 1.05, L(), fr);
    pane(F.r, .1, 1.5, 1, 1.05, L(), fr); pane(F.l, -.1, 1.5, 1, 1.05, L(), fr);
    pane(F.r, 0, h + rise * .26, .7, .8, L(), fr); pane(F.l, 0, h + rise * .26, .7, .8, L(), fr);
  };
  for (const [x, z, a, w, d, h, look] of HOUSES) gable(x, ground(x, z) + .1, z, a, w, d, h, rr(2.5, 3.1), look);

  // Our own house. The wall towards the green has a real hole in it, with a real room behind.
  {
    const w = 7.4, d = 6.4, h = 5.35, y = -3.35, look = 3;
    const o = gable(0, y, d / 2 - .10, 0, w, d, h, 3.1, look, { plain: true, hole: true, low: -1 }), zf = -d / 2, W = WIN;
    const Y = v => v - y, HX = .43, HY = 1.08, wall = (x0, x1, y0, y1, a0, a1) => g.quad([x1, y0, zf], [x0, y0, zf], [x0, y1, zf], [x1, y1, zf], [a0, a0, a1, a1]);
    g.use([.46, .45, .45], M.stone); wall(-w / 2, w / 2, -1, .55, .4, .7);
    g.use(WALLS[look], M.plaster); wall(-w / 2, w / 2, .55, Y(W.y0), .72, 1); wall(-w / 2, -HX, Y(W.y0), Y(HY), 1, 1); wall(HX, w / 2, Y(W.y0), Y(HY), 1, 1); wall(-w / 2, w / 2, Y(HY), h, 1, .5);
    g.use([.17, .11, .075], M.wood); for (const X of [-3.7, -2.35, -1, 1, 2.35, 3.7]) g.box(X, 2.95, zf - .02, .16, h - .5, .08); g.box(0, 2.78, zf - .025, w, .16, .08); g.box(0, h - .08, zf - .025, w, .16, .08);
    // reveal, sill, lintel, box of snow
    const t = .05; g.use([.62, .60, .55], M.plaster); for (const s of [-1, 1]) { const a = [s * HX, Y(W.y0), zf], b = [s * W.x, Y(W.y0), zf + t], c = [s * W.x, Y(W.y1), zf + t], e = [s * HX, Y(HY), zf]; s < 0 ? g.quad(a, b, c, e) : g.quad(b, a, e, c); }
    g.quad([-W.x, Y(W.y1), zf + t], [W.x, Y(W.y1), zf + t], [HX, Y(HY), zf], [-HX, Y(HY), zf]);
    g.use([.33, .22, .14], M.wood); g.box(0, Y(W.y0) - .06, zf - .11, 1.0, .1, .24); g.box(0, Y(HY) + .06, zf - .03, 1.06, .12, .12); for (const s of [-1, 1]) g.box(s * (HX + .04), Y((W.y0 + HY) / 2), zf - .03, .08, 1.06, .08);
    // shutters
    g.use([.13, .33, .33], M.wood); for (const s of [-1, 1]) { g.box(s * (HX + .32), Y(.52), zf - .06, .44, 1.02, .05); g.use([.09, .25, .25], M.wood); for (let i = 0; i < 9; i++) g.box(s * (HX + .32), Y(.12 + i * .1), zf - .09, .34, .05, .03); g.use([.13, .33, .33], M.wood); }
    snowPad(g, [.47, Y(W.y0) - .02, zf - .02], [-.94, 0, 0], [0, 0, -.2], .07, 16, 4, 12);
    pane(o.F.b, -2.0 - .3, 1.55, 1.1, 1.1, .95, o.fr); pane(o.F.b, 2.3, 1.55, 1.1, 1.1, .8, o.fr); pane(o.F.b, 2.4, 3.95, .8, .95, .5, o.fr); pane(o.F.b, -2.4, 3.95, .8, .95, .06, o.fr);
    for (const f of [o.F.r, o.F.l]) { pane(f, -1.4, 1.55, 1, 1.05, .8, o.fr); pane(f, 1.4, 1.55, 1, 1.05, .9, o.fr); pane(f, 0, 6.1, .8, .9, .5, o.fr); }
    g.use([.42, .12, .09], M.wood, .5); g.box(0, 1.05, zf - .03, 1.05, 2.1, .1); g.use(o.fr, M.wood); g.box(0, 2.17, zf - .08, 1.3, .13, .2); for (const s of [-1, 1]) g.box(s * .6, 1.05, zf - .06, .13, 2.1, .14);
    g.use([1, .72, .36], M.lamp, 1); g.ball(.85, 2.0, zf - .2, .09, 8); lights.push({ p: g.P([.85, 2, zf - .3]), n: [0, -1, 0], a: 1.6, c: [1, .7, .36] });
    lights.push({ p: g.P([0, Y(.5), zf - .1]), n: g.N([0, 0, -1]), a: 1.3, c: [1, .66, .32] });
    g.use([.5, .5, .5], M.stone); g.box(0, -.1, zf - .6, 1.9, .3, 1.2); snowPad(g, [.95, .05, zf - .05], [-1.9, 0, 0], [0, 0, -1.15], .07, 8, 5, 8);
  }

  // Church: nave, tower, spire.
  {
    const [x, z, a] = CHURCH, y = ground(x, z) + .1; const o = gable(x, y, z, a, 9.5, 5.4, 4.4, 3.6, 2, { plain: true, noChimney: true });
    const lancet = (f, cx, cy, w, h) => { pane(f, cx, cy, w, h, 1, [.38, .37, .37], 2, 4); };
    for (const f of [o.F.f, o.F.b]) for (const X of [-3, -1, 1, 3]) lancet(f, X, 2.5, .75, 2.2);
    g.use([.52, .50, .49], M.stone); for (const X of [-4, -2, 0, 2, 4]) for (const s of [-1, 1]) { g.box(X, 1.6, s * 2.95, .42, 4.6, .55); }
    const tx = -5.9; g.box(tx, 3.7, 0, 3.4, 9.8, 3.4, .5); g.box(tx, 8.7, 0, 3.8, .35, 3.8); for (const [a1, b1] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.box(tx + a1 * 1.7, 3.4, b1 * 1.7, .6, 9, .6, .5); g.lathe(tx + a1 * 1.6, 8.9, b1 * 1.6, [[.26, 0], [.26, .4], [0, 1.4]], 4); }
    const TF = { f: (u, v, q) => [tx + u, v, 1.7 + q], b: (u, v, q) => [tx - u, v, -1.7 - q], l: (u, v, q) => [tx - 1.7 - q, v, u] }; for (const f of [TF.f, TF.b, TF.l]) { lancet(f, 0, 6.9, .8, 1.7); }
    pane(TF.l, 0, 3.4, 1.1, 1.8, 1, [.38, .37, .37], 3, 4); g.use([.30, .16, .09], M.wood, .5); g.box(tx, 1.1, 1.74, 1.3, 2.2, .1);
    g.use([.27, .29, .34], M.tile); const sp = []; for (let k = 0; k <= 12; k++) sp.push([1.95 * (1 - k / 12) + .02, k / 12 * 7.6]); g.lathe(tx, 8.85, 0, sp, 8); g.use([.9, .7, .25], M.lamp, .12); g.tube([[tx, 16.3, 0], [tx, 17.5, 0]], .05, 6); g.box(tx, 17.1, 0, .6, .09, .09);
    roofs.push({ x: g.P([tx, 0, 0])[0], z: g.P([tx, 0, 0])[2], a, w: 1.9, d: 1.9, y: y + 8.8, rise: 7 });
    lights.push({ p: g.P([tx, 2.6, 2.2]), n: [0, -1, 0], a: 2, c: [1, .7, .36] });
  }

  // Firs: skirts of drooping branches.
  const fir = (x, z, H) => {
    const y = ground(x, z) - .15, rad = H * rr(.24, .3), n = 6 + (H > 5 ? 2 : 0), sd = R() * 99; g.at([x, y, z], R() * TAU);
    g.use([.20, .13, .09], M.wood); g.lathe(0, 0, 0, [[.17, -.4], [.12, H * .3]], 6);
    g.use([rr(.05, .08), rr(.15, .2), rr(.10, .13)], M.fir, 1);
    for (let k = 0; k < n; k++) {
      const t = k / n, r = rad * Math.pow(1 - t, .85) + .12, y0 = H * (.12 + .8 * t), hh = H * .27 * (1 - t * .45), seg = 22;
      g.sheet((u, v) => { const an = u * TAU, tip = Math.abs(Math.sin(an * 5.5 + k * 1.3 + sd)), q = r * v * (.72 + .28 * tip + .14 * (N2(Math.cos(an) * 3 + sd, Math.sin(an) * 3 + k * 7) - .5)); return [Math.cos(an) * q, y0 + hh * (1 - Math.pow(v, .8)) - hh * .25 * v * v * tip, Math.sin(an) * q]; }, seg, 4, { wrapU: true, ao: (u, v) => .25 + .75 * v });
    }
    cones.push([x, z, rad * .9, y + H * .1, H * .9]);
  };
  const clear = (x, z, r) => { if (Math.hypot(x, z - 3) < 8.5 || pondD(x, z) < 1.5 || pathD(x, z) < 1.6 + r) return false; if (Math.hypot(x - CHURCH[0] + 2, z - CHURCH[1]) < 9) return false; for (const h of HOUSES) if (Math.hypot(x - h[0], z - h[1]) < 5.6) return false; for (const c of cones) if (Math.hypot(x - c[0], z - c[1]) < r + c[2] * .8) return false; return Math.hypot(x - DOME.c[0], z - DOME.c[2]) < 37.5; };
  fir(-4.6, -7.4, 3.4); fir(5.6, -6.6, 2.7);
  for (let i = 0, k = 0; i < 2600 && k < 74; i++) { const a = R() * TAU, q = Math.sqrt(rr(.12, 1)) * 38, x = DOME.c[0] + Math.cos(a) * q, z = DOME.c[2] + Math.sin(a) * q, H = q > 26 ? rr(4.5, 8) : rr(2.6, 4.6); if (R() < smooth(12, 30, q) + .12 && clear(x, z, H * .27)) { fir(x, z, H); k++; } }

  // Lamp posts along the paths.
  for (const [x, z] of [[1.9, -9.4], [-3.4, -15.2], [-.4, -23.4], [7.2, -27.4], [11, -17], [-8.8, -20]]) {
    const y = ground(x, z); g.at([x, y, z]); g.use([.09, .10, .11], M.wood, .2); g.lathe(0, 0, 0, [[.2, -.2], [.2, .15], [.09, .3], [.06, .5], [.05, 2.7], [.1, 2.75], [.04, 2.85]], 8); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.tube([[a * .1, 2.85, b * .1], [a * .16, 3.25, b * .16]], .013, 4);
    g.use([1, .74, .40], M.lamp, 1); g.lathe(0, 2.87, 0, [[.09, 0], [.13, .33], [.02, .36]], 8); g.use([.09, .10, .11], M.wood, .2); g.lathe(0, 3.24, 0, [[.24, 0], [.05, .2], [.03, .3], [0, .34]], 8); snowPad(g, [-.2, 3.3, -.2], [.4, 0, 0], [0, 0, .4], .14, 6, 6, 4);
    lights.push({ p: [x, y + 3, z], n: [0, -1, 0], a: 2.4, c: [1, .68, .34] });
  }
  // Fences and walls, each post with its cap.
  const fence = (pts) => { for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.round(L / .34); g.at([0, 0, 0]); for (let k = 0; k <= n; k++) { const x = mix(ax, bx, k / n), z = mix(az, bz, k / n), y = ground(x, z), h = .82 + .05 * R(); g.use([.62, .60, .56], M.wood); g.box(x, y + h / 2, z, .1, h, .1, .5); g.use(SNOW, M.snow); g.ball(x, y + h + .01, z, .075, 6, .7); } for (const e of [.32, .62]) { g.use([.58, .56, .52], M.wood); const a = [ax, ground(ax, az) + e, az], b = [bx, ground(bx, bz) + e, bz]; g.tube([a, [(ax + bx) / 2, ground((ax + bx) / 2, (az + bz) / 2) + e, (az + bz) / 2], b], .035, 4); } } };
  fence([[1.4, -4.6], [4.4, -5.4], [7.2, -4.4]]); fence([[-1.3, -4.6], [-3.6, -5.2], [-6.8, -4.2]]); fence([[-6.2, -9.6], [-5.4, -11.8], [-5.9, -14.6]]); fence([[7, -8.6], [6.9, -11.4], [8.2, -15]]);

  // Things that come loose when there is no gravity. Each has a group number and a pivot.
  const fig = (x, z, yaw, f, dy = 0) => { const y = ground(x, z) + dy; g.group = figs.length + 1; g.at([x, y, z], yaw); f(); figs.push({ p: [x, y + .8, z], s: R() }); g.group = 0; };
  const singer = (coat, hat, scarf, h = 1) => () => {
    g.t.s = h; g.t.c *= h; g.t.d *= h;
    g.use(coat, M.cloth); g.lathe(0, 0, 0, [[0, .05], [.33, .04], [.36, .1], [.27, .6], [.24, 1], [.19, 1.22], [.08, 1.34]], 14); for (const s of [-1, 1]) { g.tube([[s * .2, 1.16, .03], [s * .33, .92, .14], [s * .1, .9, .34]], .065, 7); g.use([.9, .7, .55], M.cloth); g.ball(s * .07, .9, .36, .055, 7); g.use(coat, M.cloth); }
    g.use([.93, .72, .60], M.cloth); g.ball(0, 1.5, 0, .175, 14); g.ball(0, 1.485, .17, .034, 6); g.use([.12, .06, .05], M.cloth); g.ball(0, 1.415, .152, .042, 7, 1.2); for (const s of [-1, 1]) g.ball(s * .062, 1.54, .155, .017, 6);
    g.use(scarf, M.cloth); g.lathe(0, 1.27, 0, [[.13, 0], [.19, .04], [.18, .1], [.12, .12]], 12); g.tube([[.08, 1.31, .15], [.1, 1.12, .2], [.11, .9, .25]], .05, 6);
    g.use(hat, M.cloth); g.lathe(0, 1.55, 0, [[.185, 0], [.195, .05], [.18, .08], [.15, .17], [.06, .25], [0, .26]], 14); g.use([.95, .93, .9], M.cloth); g.ball(0, 1.84, 0, .055, 8);
    g.use([.93, .9, .8], M.cloth); g.box(0, .98, .4, .3, .02, .2);
  };
  const ring = [[.0, .0], [.75, .25], [1.45, .1], [2.1, -.35], [-.7, .35]], cx = -1.6, cz = -11.6; const cols = [[.52, .10, .10], [.12, .24, .36], [.16, .32, .20], [.46, .30, .10], [.30, .14, .32]];
  ring.forEach(([a, b], i) => fig(cx + a - .8, cz - b * 1.2, (.35 - i * .22 + (i === 4 ? .75 : 0)) * .8, singer(cols[i], cols[(i + 2) % 5], [[.9, .75, .3], [.85, .85, .8], [.8, .2, .15], [.3, .6, .6], [.9, .5, .2]][i], [1, .92, 1.04, .7, .62][i]), .02));
  // snowman, in three pieces, plus a hat
  const sx = 4.1, sz = -9.3; const sm = [[.62, .5], [.44, 1.32], [.3, 1.92]];
  sm.forEach(([r, h], i) => fig(sx, sz, .4, () => { g.use(SNOW, M.snow); g.ball(0, h, 0, r, 20, .93); if (i === 1) { g.use([.06, .05, .05], M.cloth); for (const e of [-.14, .06, .24]) g.ball(0, h + e, -r * .95, .04, 6); } if (i === 2) { g.use([.95, .42, .08], M.cloth); g.tube([[0, h, -.27], [0, h - .03, -.62]], t => .055 * (1 - t) + .006, 7); g.use([.06, .05, .05], M.cloth); for (const s of [-1, 1]) g.ball(s * .1, h + .09, -.265, .035, 6); g.use([.75, .12, .10], M.cloth); g.lathe(0, h - .3, 0, [[.2, 0], [.29, .05], [.27, .13], [.18, .15]], 14); } }));
  fig(sx, sz, .4, () => { g.use([.09, .08, .09], M.cloth); g.lathe(0, 2.14, 0, [[0, 0], [.36, 0], [.36, .03], [.22, .04], [.21, .38], [0, .39]], 16); });
  fig(-5.2, -10.4, 1.1, () => { g.use([.60, .16, .10], M.wood); g.box(0, .24, 0, .5, .05, 1.2); g.use([.45, .28, .14], M.wood); for (const s of [-1, 1]) g.tube([[s * .2, .1, -.8], [s * .2, .03, -.6], [s * .2, .03, .6]], .025, 5); });
  g.t = null;
  figs.push({ p: [0, 0, 0], s: 0 });

  // Ground light: what falls out of the windows, and what the buildings hide. Baked by a shader from these.
  const boxes = HOUSES.map(([x, z, a, w, d]) => [x, z, a, w / 2, d / 2]); boxes.push([0, 3.1, 0, 3.7, 3.2], [CHURCH[0], CHURCH[1], CHURCH[2], 4.8, 2.7]); { const c = Math.cos(CHURCH[2]), s = Math.sin(CHURCH[2]); boxes.push([CHURCH[0] - 5.9 * c, CHURCH[1] + 5.9 * s, CHURCH[2], 1.7, 1.7]); }
  const S = 256, hm = new Float32Array(S * S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) hm[j * S + i] = surface(DOME.c[0] + ((i + .5) / S - .5) * 2 * DOME.r, DOME.c[2] + ((j + .5) / S - .5) * 2 * DOME.r);
  return { geo: g.done(), lights, smokes, figs, boxes, firs: cones.map(c => [c[0], c[1], c[2]]), height: hm, hn: S };
}
