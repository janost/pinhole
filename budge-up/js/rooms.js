// The furniture. Every room is a box 4 wide, 3 high and 2.8 deep, in metres, open at the front (z = 0). Only the scale changes from floor to floor.
import { Geo, TAU, lerp, clamp, smooth, dice } from './geo.js';
const { sin, cos, PI, abs, max, min, exp } = Math;

export const W = 4, H = 3, D = 2.8, T = .07, TOP = 2.78, DOOR = { z0: -1.36, z1: -.54, h: 2.05 }, LANE = -.95;
export const TAG = { still: 0, blanket: 1, left: 2, right: 3, shell: 4, hatch: 5, hole: 6, ladder: 7 };
export const BED = { x0: .38, x1: 2.42, z: -2.2, w: 1.04, y: .56 };
export const SETS = ['brass', 'writer', 'poster', 'bath', 'piano', 'library', 'trunks', 'palms', 'lobby'];

// How far somebody lying in the bed lifts the blanket. The vertex shader has the same formula.
export const lump = (x, z) => {
  const u = (x - BED.x0) / (BED.x1 - BED.x0), c = (z - BED.z) / (BED.w / 2);
  return smooth(.0, .12, u) * (1 - smooth(.70, .80, u)) * exp(-c * c * 3.2) * (.15 + .07 * exp(-Math.pow((u - .13) / .05, 2)) + .03 * exp(-Math.pow((u - .55) / .16, 2)));
};

// ── the box itself ──────────────────────────────────────────────────────────
// Lightmap: one 384×256 page per set. Each surface has its own rectangle, at 40 texels to the metre.
export const LM = { w: 384, h: 256, k: 40, back: [4, 4], floor: [4, 132], ceil: [172, 132], left: [172, 4], right: [284, 4] };
const lm = (r, a, b) => [(r[0] + a * LM.k) / LM.w, (r[1] + b * LM.k) / LM.h];
// Floor, ceiling and back run on under the side walls, or the light downstairs shows through the corners.
export function shell(g, lobby) {
  const uv2 = [], x0 = T, x1 = W - T, { z0, z1, h } = DOOR;
  const put = (mat, r, o, a, b, ua, ub) => { // o corner, a and b edges; ua, ub: which axes run along the lightmap
    g.use(mat); g.quad(o, a, b);
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const p = [0, 1, 2].map(k => o[k] + a[k] * i + b[k] * j); uv2.push(...lm(r, ua(p), ub(p))); }
  };
  g.as(TAG.shell, () => {
    put('wall', LM.back, [0, 0, -D], [W, 0, 0], [0, TOP, 0], p => p[0], p => p[1]);
    put(lobby ? 'tile' : 'boards', LM.floor, [0, 0, 0], [W, 0, 0], [0, 0, -D], p => p[0], p => -p[2]);
    put('ceiling', LM.ceil, [0, TOP, -D], [W, 0, 0], [0, 0, D], p => p[0], p => -p[2]);
    for (const [x, r, s] of [[x0, LM.left, 1], [x1, LM.right, -1]]) {
      const w = (a, b, c, d) => s > 0 ? put('wall', r, [x, c, b], [0, 0, a - b], [0, d - c, 0], p => -p[2], p => p[1]) : put('wall', r, [x, c, a], [0, 0, b - a], [0, d - c, 0], p => -p[2], p => p[1]);
      w(-D, z0, -.03, TOP); w(z1, 0, -.03, TOP); w(z0, z1, h, TOP);
    }
  });
  return uv2;
}

// Everything screwed to the box: cut edges, jambs, skirting, rails, doors.
function fittings(g) {
  const fine = g.q === 2, { z0, z1, h } = DOOR;
  g.use('cut');
  g.box(T / 2, 0, -.02, T, TOP, .05, .004, 'XyYZ'); g.box(W - T / 2, 0, -.02, T, TOP, .05, .004, 'xyYZ'); g.box(W / 2, TOP, -.02, W, H - TOP, .05, 0, 'yZ');
  if (!g.q) return;
  g.use('trim');
  for (const s of [0, 1]) {
    const X = x => s ? W - x : x, F = s ? 'x' : 'X';
    const j = s ? W - T : 0; g.quad([j, h, z0], [T, 0, 0], [0, 0, z1 - z0]); g.quad([j, 0, z0], [T, 0, 0], [0, h, 0]); g.quad([j + T, 0, z1], [-T, 0, 0], [0, h, 0]);
    g.use('wood'); g.quad([j, .004, z1], [T, 0, 0], [0, 0, z0 - z1]); g.use('trim');
    for (const z of [z0 - .05, z1 + .05]) g.box(X(T + .012), 0, z, .03, h + .1, .1, .01, F + 'zZY');
    g.box(X(T + .016), h, (z0 + z1) / 2, .04, .11, z1 - z0 + .24, .012, F + 'yYzZ');
    // skirting, dado and picture rail, front and back of the door
    for (const [a, b] of [[-D, z0 - .1], [z1 + .1, 0]]) {
      g.box(X(T + .01), 0, (a + b) / 2, .024, .15, b - a, .008, F + 'YZ');
      if (fine) g.box(X(T + .012), .92, (a + b) / 2, .03, .05, b - a, .012, F + 'yYZ');
    }
    if (fine) { g.box(X(T + .012), 2.42, -D / 2, .026, .035, D, .01, F + 'yYZ'); g.box(X(T + .03), 2.69, -D / 2, .06, .09, D, .03, F + 'yZ'); }
  }
  g.box(W / 2, 0, -D + .012, W - 2 * T, .15, .024, .008, 'YZ');
  g.box(W / 2, .92, -D + .014, W - 2 * T, .05, .03, .012, 'yYZ');
  if (fine) { g.box(W / 2, 2.42, -D + .014, W - 2 * T, .035, .026, .01, 'yYZ'); g.box(W / 2, 2.69, -D + .03, W - 2 * T, .09, .06, .03, 'yZ'); }
  // Two half-thickness leaves make one door, so each room keeps its own light on its own side.
  for (const [tag, s] of [[TAG.left, 0], [TAG.right, 1]]) g.as(tag, () => {
    const X = x => s ? W - x : x, F = s ? 'x' : 'X', w = z1 - z0 - .02, zc = (z0 + z1) / 2;
    g.use('trim'); g.box(X(.011), .01, zc, .022, h - .02, w, .004, F + 'zZY');
    if (fine) for (const [y, b] of [[.18, .62], [.96, .92]]) for (const z of [-1, 1]) {
      g.box(X(.024), y, zc + z * w * .235, .012, b, w * .36, .01, F + 'yYzZ');
      g.box(X(.031), y + .05, zc + z * w * .235, .012, b - .1, w * .36 - .1, .01, F + 'yYzZ');
    }
    g.use('brass'); if (fine) { g.box(X(.026), .93, z1 - .075, .008, .17, .045, .003, F + 'zZyY'); g.ball(X(.062), 1.02, z1 - .075, .026, .026, .026, 12, 8); }
  });
}

// ── furniture ───────────────────────────────────────────────────────────────
const leg = (g, x, z, h, r = .022) => g.lathe(x, 0, z, [[r * .7, 0], [r * .9, h * .08], [r * .75, h * .14], [r * 1.25, h * .5], [r * 1.35, h * .72], [r * .8, h * .8], [r * 1.2, h * .84], [r * 1.2, h]], 10);
function bedding(g, o = {}) {
  const { x0, x1, z, w, y } = BED, fine = g.q === 2, L = x1 - x0;
  g.use('linen'); g.box((x0 + x1) / 2, y - .2, z, L, .19, w, .05);
  // blanket: over the top, round the edge, down the front
  const nx = fine ? 44 : g.q ? 12 : 4, nz = fine ? 26 : g.q ? 8 : 3, hang = .36, e = .05, half = w / 2 + .015, run = 2 * half + hang;
  const sheet = (a, b, lift, mat, n) => g.as(TAG.blanket, () => {
    g.use(mat); g.grid(n, nz, (u, v) => {
      const X = lerp(x0 - .015, x0 + L * b, lerp(a, 1, u)), s = v * run; let Y = y + lift, Z;
      if (s < 2 * half - e) Z = z - half + s; else { const q = min((s - 2 * half + e) / e, PI / 2); if (q < PI / 2) { Z = z + half - e + sin(q) * e; Y -= (1 - cos(q)) * e; } else { Z = z + half; Y -= e + s - (2 * half - e) - e * PI / 2; } }
      const down = clamp((y - Y) / hang), k = X * 9 + sin(X * 3.1) * 2; Z += down * (.022 + .02 * sin(k)) + lift * 1.6; Y += (1 - down) * .006 * sin(X * 7 + Z * 9) * (g.q ? 1 : 0);
      return [X, Y, Z, X, s];
    }, true);
  });
  sheet(0, .76, .018, 'blanket', nx); sheet(.86, .795, .034, 'linen', fine ? 5 : 1);
  g.use('linen');
  if (o.pillows !== 1 && fine) g.at(x1 - .2, y + .02, z - .1, () => g.cushion(0, 0, 0, .42, .17, .72), 0, 0, .34);
  g.at(x1 - .27, y - .015, z + .02, () => g.cushion(0, 0, 0, .44, .16, .74), .05, 0, .12);
}
function brassBed(g, mat = 'brass') {
  const { x0, x1, z, w, y } = BED, hw = w / 2 + .03; bedding(g);
  if (!g.q) { g.use(mat); g.box(x1 + .03, 0, z, .04, 1.15, w, 0, 'xXZY'); g.box(x0 - .04, 0, z, .04, .8, w, 0, 'xXZY'); return; }
  g.use(mat);
  for (const [x, h, r] of [[x1 + .04, 1.24, .022], [x0 - .05, .86, .02]]) {
    for (const s of [-1, 1]) { g.lathe(x, 0, z + s * hw, [[.03, 0], [.03, .05], [r, .06], [r, h - .05], [r * 1.7, h - .045], [r * 1.7, h - .02], [r * .8, h], [r * .8, h]], 12); g.ball(x, h + .035, z + s * hw, .042, .042, .042, 14, 10); }
    g.tube([[x, h - .09, z - hw], [x, h - .09, z + hw]], .014); g.tube([[x, y - .1, z - hw], [x, y - .1, z + hw]], .014);
    if (g.q === 2) for (let i = 1; i < 8; i++) { const zz = lerp(z - hw, z + hw, i / 8); g.tube([[x, y - .1, zz], [x, h - .09, zz]], .0075, 6); g.ball(x, h - .22, zz, .018, .018, .018, 8, 6); }
  }
  for (const s of [-1, 1]) g.box((x0 + x1) / 2, y - .26, z + s * (hw - .015), x1 - x0 + .06, .06, .02, .005);
}
function woodBed(g, mat = 'wood', o = {}) {
  const { x0, x1, z, w, y } = BED, hw = w / 2 + .02; bedding(g); g.use(mat);
  const board = (x, h, d) => {
    if (g.q < 2) return void g.box(x, 0, z, .06, h, w + .06, 0, 'xXYzZ');
    if (o.sleigh) { const n = 22; g.grid(n, 10, (u, v) => { const a = u * 2, t = a < 1 ? a : 2 - a, s = a < 1 ? 1 : -1, c = d * (.02 + .16 * Math.pow(t, 2.4)); return [x + c + s * .024 * (1.2 - t), .08 + t * h, z + (v - .5) * (w + .07), v * w, t * h]; }, d < 0); g.tube([[x + d * .19, .07 + h, z - w / 2 - .05], [x + d * .19, .07 + h, z + w / 2 + .05]], .038, 12); g.box(x, 0, z, .07, .12, w + .07); }
    else { g.box(x, .12, z, .045, h - .16, w, .01); g.box(x, h - .06, z, .075, .06, w + .1, .025); for (const s of [-1, 1]) { g.box(x, 0, z + s * hw, .075, h - .05, .075, .018); g.ball(x, h + .03, z + s * hw, .042, .036, .042, 12, 8); } g.box(x + d * .025, .3, z, .02, h - .52, w * .7, .012); }
  };
  board(x1 + .05, 1.12, 1); board(x0 - .06, .78, -1);
  g.box((x0 + x1) / 2, y - .32, z + hw - .01, x1 - x0 + .04, .15, .035, .012); g.box((x0 + x1) / 2, y - .32, z - hw + .01, x1 - x0 + .04, .15, .035, .012);
}
function posterBed(g) {
  const { x0, x1, z, w } = BED, hw = w / 2 + .05, top = 2.24; woodBed(g, 'dark'); g.use('dark');
  for (const x of [x0 - .06, x1 + .05]) for (const s of [-1, 1]) g.lathe(x, 0, z + s * hw, [[.045, 0], [.045, .3], [.045, .3], [.03, .34], [.036, .8], [.024, .86], [.04, .92], [.028, 1.0], [.02, 1.9], [.034, 1.96], [.034, top], [.034, top]], 12);
  g.box((x0 + x1) / 2, top, z, x1 - x0 + .26, .07, w + .22, .02);
  if (!g.q) return;
  g.use('curtain');
  const a = x0 - .09, b = x1 + .08; // scalloped valance, then the drapes tied back
  g.grid(g.seg(4.4, 16), 2, (u, v) => { const X = lerp(a - .02, b + .02, u), d = .14 + .07 * abs(sin(u * PI * 7)); return [X, top + .01 - v * d, z + hw + .05 + .012 * sin(u * 150), X * 1.2, v * d]; }, true);
  for (const [x, s] of [[a + .03, 1], [b - .03, -1]]) g.grid(g.q === 2 ? 22 : 6, g.q === 2 ? 18 : 6, (u, v) => {
    const y = lerp(top, .5, v), t = 1 - v, tie = exp(-Math.pow((v - .62) / .13, 2)), sp = (.2 + .16 * smooth(0, 1, v)) * (1 - tie * .72) + .02; return [x + s * (u * sp - .03 + tie * -.0), y, z + hw + .02 + .028 * sin(u * 26) * (1 - tie * .5), u * .7, t * 1.7];
  }, s > 0);
  g.use('gold'); for (const [x, s] of [[a + .06, 1], [b - .06, -1]]) g.tube([[x - s * .05, 1.2, z + hw + .06], [x + s * .03, 1.16, z + hw + .075], [x + s * .1, 1.2, z + hw + .05]], .013, 8, 3);
}
// Lamps return where the bulb is.
function shade(g, x, y, z, r0, r1, h, pleat = 0) {
  g.use('shade'); const n = g.q === 2 ? 40 : 8;
  g.grid(n, 3, (u, v) => { const a = -u * TAU, r = lerp(r0, r1, v) * (1 + (g.q === 2 ? pleat * cos(a * 20) : 0)) - sin(v * PI) * .012; return [x + r * cos(a), y + v * h, z + r * sin(a), u, v]; });
  if (g.q === 2) { g.use('gold'); for (const [r, yy] of [[r0, y], [r1, y + h]]) g.tube(Array.from({ length: 25 }, (_, i) => [x + r * cos(i / 24 * TAU), yy, z + r * sin(i / 24 * TAU)]), .004, 5); }
  g.use('bulb'); g.ball(x, y + h * .42, z, .032, .04, .032, 10, 8); return [x, y + h * .42, z];
}
function tableLamp(g, x, y, z, k = 1, mat = 'china') {
  g.use(mat); g.lathe(x, y, z, [[.075 * k, 0], [.078 * k, .012], [.03 * k, .03], [.03 * k, .03], [.062 * k, .08], [.074 * k, .13], [.05 * k, .19], [.018 * k, .23], [.02 * k, .245], [.02 * k, .245]], 18);
  g.use('brass'); g.lathe(x, y + .24, z, [[.008, 0], [.008, .12]], 8); return shade(g, x, y + .27, z, .165 * k, .095 * k, .2, .02);
}
function floorLamp(g, x, z, h = 1.55) {
  g.use('brass'); g.lathe(x, 0, z, [[.14, 0], [.14, .015], [.06, .04], [.014, .07], [.012, h * .5], [.022, h * .5 + .01], [.022, h * .5 + .03], [.012, h * .5 + .04], [.011, h]], 18); return shade(g, x, h - .02, z, .24, .12, .24, .025);
}
function nightstand(g, x, z, h = .62, mat = 'wood') {
  g.use(mat); if (!g.q) return void g.box(x, 0, z, .42, h, .38, 0, 'xXYZ');
  g.box(x, h - .025, z, .46, .025, .42, .01); g.box(x, h - .21, z, .4, .185, .36, .006); g.box(x, h - .19, z + .182, .34, .14, .014, .008); g.use('brass'); g.ball(x, h - .12, z + .205, .014); g.use(mat);
  for (const a of [-1, 1]) for (const b of [-1, 1]) leg(g, x + a * .17, z + b * .15, h - .21, .018); g.box(x, .16, z, .36, .018, .32, .006);
}
function window_(g, x, y, w, h, o = {}) {
  const z = -D + .012; g.use('pane'); g.grid(1, 1, (u, v) => [x + (u - .5) * w, y + v * h, z + .008, u * w, v * h]);
  if (!g.q) return; g.use('trim');
  g.box(x - w / 2 - .035, y - .02, z + .02, .08, h + .06, .06, .012, 'xXZ'); g.box(x + w / 2 + .035, y - .02, z + .02, .08, h + .06, .06, .012, 'xXZ'); g.box(x, y + h, z + .024, w + .2, .09, .07, .015, 'xXZyY'); g.box(x, y - .06, z + .05, w + .22, .045, .13, .015, 'xXZyY');
  g.box(x, y + h * .5 - .02, z + .022, w, .042, .04, .008, 'yYZ'); g.box(x, y, z + .016, .024, h, .026, .006, 'xXZ'); if (o.bars) for (const k of [.25, .75]) g.box(x, y + h * k, z + .014, w, .02, .022, .005, 'yYZ');
  if (o.bare) return;
  g.use('brass'); g.tube([[x - w / 2 - .22, y + h + .15, z + .1], [x + w / 2 + .22, y + h + .15, z + .1]], .011, 8); for (const s of [-1, 1]) g.ball(x + s * (w / 2 + .24), y + h + .15, z + .1, .024, .024, .024, 10, 8);
  g.use('curtain'); const len = o.long ? y + h + .08 : h + .3;
  for (const s of [-1, 1]) g.grid(g.q === 2 ? 34 : 7, g.q === 2 ? 14 : 3, (u, v) => {
    const Y = y + h + .14 - v * len, tie = o.tie ? exp(-Math.pow((v - .6) / .16, 2)) : 0, sp = (.3 + .05 * v) * (1 - .5 * tie), X = x + s * (w / 2 + .17 - u * sp - tie * -.02);
    return [X, Y, z + .1 + .03 * sin(u * 34 + v) * (1 - tie * .4) + .012 * v, u * .7, v * len];
  }, s < 0);
}
function picture(g, x, y, w, h, k, wall = 'back', mat = 'gold', z = 0) {
  const f = () => {
    g.use('picture'); const o = g.count; g.grid(1, 1, (u, v) => [(u - .5) * w, (v - .5) * h, .014, u * .98 + .01 + 2 * k, v]);
    if (g.q < 2) return; g.use(mat); const t = .035; for (const s of [-1, 1]) { g.box(s * (w / 2 + t / 2), -h / 2 - t, .014, t, h + 2 * t, .035, .011, 'xXyYZ'); g.box(0, s * (h / 2 + t / 2) - t / 2, .014, w, t, .035, .011, 'yYZ'); }
    g.use('ink'); g.tube([[-.05, h / 2 + t, .006], [0, 2.44 - y, .006], [.05, h / 2 + t, .006]], .0022, 4);
  };
  if (wall === 'back') g.at(x, y, -D, f); else g.at(wall === 'left' ? T : W - T, y, z, f, wall === 'left' ? PI / 2 : -PI / 2);
}
function rug(g, x, z, w, d, round = false) {
  g.use('rug'); const n = g.q === 2 ? 28 : g.q ? 8 : 4;
  if (round) g.grid(n, 4, (u, v) => { const a = u * TAU, r = .02 + .98 * v; return [x + cos(a) * r * w / 2, .012 - .008 * Math.pow(v, 12), z + sin(a) * r * d / 2, .5 + r * cos(a) * .5 + 2, .5 + r * sin(a) * .5]; });
  else { g.box(x, 0, z, w, .012, d, .005, 'xXzZ'); g.grid(g.q === 2 ? 12 : 2, g.q === 2 ? 6 : 2, (u, v) => [x + (u - .5) * w, .0125, z - (v - .5) * d, u, v]); }
  if (g.q === 2 && !round) { g.use('linen'); for (const s of [-1, 1]) for (let i = 0; i < 26; i++) { const zz = z + (i / 25 - .5) * d * .97; g.quad([x + s * w / 2, .008, zz - .006], [s * .05, -.004, .004 * sin(i * 5)], [0, 0, .012]); } }
}
function bookrow(g, x, y, z, w, rnd, hmax = .26, dp = .17) {
  g.use('books'); let at = 0, k = 0;
  if (g.q < 2) { while (at < w - .1) { const n = .12 + rnd() * .1; g.box(x + at + n / 2, y, z, n, hmax * (.75 + .2 * rnd()), dp, 0, 'YZ'); at += n; } return; }
  while (at < w - .03) {
    const t = .018 + rnd() * .03, h = hmax * (.68 + .3 * rnd()), d = dp * (.8 + .2 * rnd()); if (at + t > w) break; if (rnd() < .06) { at += .06; continue; }
    const s = g.count; g.box(x + at + t / 2, y, z - (dp - d) / 2, t * .96, h, d, 0, 'xXYZ'); const id = Math.floor(rnd() * 30); for (let i = s; i < g.count; i++) { g.uv[i * 2] = id + clamp(g.uv[i * 2] / t, .02, .98); g.uv[i * 2 + 1] /= h; } at += t; k++;
  }
}
function pile(g, x, y, z, n, rnd, w = .2) { // books lying flat
  g.use('books'); for (let i = 0; i < n; i++) { const t = .022 + rnd() * .03, ww = w * (.8 + .3 * rnd()), s = g.count; g.at(x, y, z, () => g.box(0, 0, 0, ww, t, ww * .7, 0), (rnd() - .5) * .9); const id = Math.floor(rnd() * 30); for (let j = s; j < g.count; j++) { g.uv[j * 2] = id + .5; g.uv[j * 2 + 1] = .5; } y += t; } return y;
}
function wardrobe(g, x, z, w = .84, h = 2.08, d = .54, mat = 'wood') {
  g.use(mat); if (g.q < 2) { g.box(x, 0, z, w, h, d, 0, 'xXYZ'); return; }
  g.box(x, .1, z, w, h - .2, d, .012); g.box(x, h - .1, z, w + .09, .06, d + .07, .025); g.box(x, h - .04, z, w * .7, .09, d * .8, .03); g.box(x, .04, z, w + .05, .08, d + .04, .015);
  for (const a of [-1, 1]) for (const b of [-1, 1]) g.ball(x + a * w * .44, .025, z + b * d * .42, .035, .03, .035, 10, 6);
  const f = z + d / 2; g.box(x - w * .235, .2, f, w * .44, h - .42, .02, .01, 'xXyYZ'); g.box(x + w * .235, .2, f, w * .44, h - .42, .02, .01, 'xXyYZ');
  g.box(x - w * .235, .3, f + .01, w * .3, .5, .02, .012, 'xXyYZ'); g.box(x - w * .235, .92, f + .01, w * .3, .86, .02, .012, 'xXyYZ');
  g.use('mirror'); g.quad([x + w * .235 - w * .16, .3, f + .013], [w * .32, 0, 0], [0, 1.5, 0]); g.use('brass'); for (const s of [-1, 1]) g.ball(x + s * .028, 1.02, f + .03, .016, .016, .016, 10, 8);
}
function chair(g, x, z, ry, mat = 'wood', seat = 'cloth') {
  g.at(x, 0, z, () => {
    if (g.q < 2) { g.use(mat); g.box(0, .4, 0, .4, .05, .4, 0); g.box(0, .45, -.19, .4, .5, .03, 0); g.box(0, 0, 0, .3, .4, .3, 0, 'xXzZ'); return; }
    g.use(mat); for (const a of [-1, 1]) { leg(g, a * .17, .17, .43, .018); g.tube([[a * .16, 0, -.21], [a * .165, .43, -.18], [a * .17, .92, -.25]], .017, 8, 4); }
    g.box(0, .41, 0, .42, .035, .4, .012); g.use(seat); g.cushion(0, .43, 0, .39, .07, .37, .05); g.use(mat); g.box(0, .8, -.236, .36, .1, .024, .01); g.box(0, .62, -.21, .33, .05, .02, .008); for (const h of [.2]) { g.tube([[-.17, h, .17], [-.163, h, -.2]], .009, 6); g.tube([[.17, h, .17], [.163, h, -.2]], .009, 6); }
  }, ry);
}
function suitcase(g, x, y, z, w, h, d, ry = 0) {
  g.at(x, y, z, () => { g.use('leather'); g.box(0, 0, 0, w, h, d, .025); if (g.q < 2) return; g.use('dark'); for (const s of [-1, 1]) g.box(s * w * .28, -.001, 0, .035, h + .004, d + .006, .004); g.use('brass'); for (const s of [-1, 1]) g.box(s * w * .17, h * .62, d / 2, .04, .03, .016, .004); g.use('leather'); g.tube([[-.06, h * .72, d / 2 + .005], [-.05, h * .72, d / 2 + .035], [.05, h * .72, d / 2 + .035], [.06, h * .72, d / 2 + .005]], .009, 6, 3); }, ry);
}
function slippers(g, x, z, ry = 0) { if (g.q < 2) return; g.use('cloth'); for (const s of [-1, 1]) g.at(x + s * .07, 0, z, () => { g.ball(0, .03, .05, .042, .036, .075, 12, 8); g.box(0, 0, -.04, .075, .018, .2, .008); }, ry + s * .12); }
function vase(g, x, y, z, k = 1, mat = 'china') { g.use(mat); g.lathe(x, y, z, [[.03 * k, 0], [.055 * k, .03 * k], [.062 * k, .09 * k], [.03 * k, .16 * k], [.034 * k, .19 * k]], 16); if (!g.q) return; const r = dice(7); g.use('leaf'); for (let i = 0; i < (g.q === 2 ? 7 : 3); i++) { const a = r() * TAU, q = .07 + .09 * r(), h = .2 + .14 * r(); g.tube([[x, y + .16 * k, z], [x + cos(a) * q * .4, y + .16 * k + h * .6 * k, z + sin(a) * q * .4], [x + cos(a) * q, y + (.16 + h) * k, z + sin(a) * q]], .003, 4, 3); g.use('cloth'); g.ball(x + cos(a) * q, y + (.16 + h) * k, z + sin(a) * q, .026, .02, .026, 8, 6); g.use('leaf'); } }
function frond(g, x, y, z, a, len, rise, droop, wide = .16, n = 11) {
  const P = t => [x + cos(a) * len * t, y + rise * t - droop * t * t, z + sin(a) * len * t * .8], m = g.q === 2 ? n : 4;
  g.use('leaf'); if (g.q === 2) g.tube([0, .25, .5, .75, 1].map(P), t => .006 * (1.1 - t), 4);
  for (let i = 1; i <= m; i++) for (const s of [-1, 1]) {
    const t = i / (m + .5), p = P(t), l = wide * sin(PI * min(1, t * .9 + .12)) + .02, bx = cos(a), bz = sin(a) * .8, w = (g.q === 2 ? .022 : .06), tip = [p[0] + bx * l * .75 - sin(a) * s * l, p[1] - l * .45, p[2] + bz * l * .75 + cos(a) * s * l];
    g.grid(1, g.q === 2 ? 2 : 1, (u, v) => { const k = (u - .5) * w * (1 - v * .92) * (1 + v); return [lerp(p[0], tip[0], v) + bx * k, lerp(p[1], tip[1], v) + .035 * sin(v * PI), lerp(p[2], tip[2], v) + bz * k, u, v]; });
  }
}
function palm(g, x, z, h, seed, pot = 'clay') {
  g.use(pot); g.lathe(x, 0, z, [[.12, 0], [.17, .26], [.17, .26], [.185, .26], [.185, .32], [.185, .32], [.16, .32], [.15, .28], [0, .28]], 20); const r = dice(seed), n = g.q === 2 ? 11 : 6;
  g.use('wood'); g.tube([[x, .28, z], [x + .02, .28 + h * .3, z], [x - .01, .28 + h * .55, z]], t => .026 - .01 * t, 8, 3); for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * .4; let l = .42 + .3 * r(); l *= z < -2.2 && sin(a) < -.3 ? .6 : 1; frond(g, x, .28 + h * .55, z, a, l, .25 + h * .45 * r() + .15, .25 + .35 * r(), .17); }
}
function clock(g, x, z) { // longcase
  g.use('dark'); if (g.q < 2) { g.box(x, 0, z, .44, 2.1, .3, 0, 'xXYZ'); g.use('dial'); g.grid(1, 1, (u, v) => [x + (u - .5) * .3, 1.68 + v * .3, z + .16, u, v]); return; }
  g.box(x, 0, z, .5, .46, .32, .015); g.box(x, .46, z, .56, .04, .36, .015); g.box(x, .5, z, .36, 1.1, .25, .012); g.box(x, 1.6, z, .52, .05, .34, .015); g.box(x, 1.65, z, .46, .44, .3, .012); g.box(x, 2.09, z, .54, .05, .36, .02); g.ball(x, 2.18, z, .035, .05, .035, 12, 8);
  g.box(x, .1, z + .162, .36, .26, .014, .01); g.use('void'); g.quad([x - .11, .62, z + .127], [.22, 0, 0], [0, .86, 0]); g.use('brass'); g.tube([[x + .02, 1.46, z + .133], [x + .035, .9, z + .133]], .005, 5); g.ball(x + .036, .86, z + .133, .055, .055, .012, 16, 8); for (const s of [-1, 1]) g.lathe(x + s * .06, 1.05 + s * .06, z + .133, [[.0, 0], [.02, .001], [.02, .15], [0, .151]], 10);
  g.use('dial'); g.grid(1, 1, (u, v) => [x + (u - .5) * .36, 1.69 + v * .36, z + .153, u, v]); g.use('brass'); g.tube(Array.from({ length: 29 }, (_, i) => [x + .18 * cos(i / 28 * TAU), 1.87 + .18 * sin(i / 28 * TAU), z + .155]), .01, 6);
}
function piano(g, x, z) {
  g.use('dark'); if (g.q < 2) { g.box(x, 0, z, 1.36, 1.2, .36, 0, 'xXYZ'); g.box(x, .6, z + .27, 1.36, .12, .24, 0); g.use('keys'); g.quad([x - .6, .725, z + .39], [1.2, 0, 0], [0, 0, -.14]); return; }
  g.box(x, 0, z, 1.36, 1.2, .3, .012); g.box(x, 1.2, z + .01, 1.42, .035, .36, .012); g.box(x, .58, z + .25, 1.36, .1, .28, .012); g.box(x, .1, z + .155, 1.18, .44, .02, .012); g.box(x, .82, z + .155, .54, .3, .02, .012); for (const s of [-1, 1]) { g.box(x + s * .44, .82, z + .155, .26, .3, .02, .012); g.box(x + s * .655, .68, z + .25, .05, .1, .28, .012); g.lathe(x + s * .62, 0, z + .34, [[.03, 0], [.03, .05], [.018, .08], [.036, .3], [.022, .5], [.036, .54], [.036, .58]], 12); g.box(x + s * .62, 0, z + .2, .1, .05, .36, .015); }
  g.use('keys'); g.quad([x - .62, .702, z + .385], [1.24, 0, 0], [0, 0, -.15]); g.quad([x - .62, .682, z + .386], [1.24, 0, 0], [0, .02, 0]); g.use('paper'); g.at(x, .87, z + .19, () => { g.quad([-.21, 0, 0], [.2, 0, 0], [0, .27, 0]); g.quad([.01, 0, 0], [.2, 0, 0], [0, .27, 0]); }, 0, -.2);
  g.use('brass'); for (const s of [-1, 0, 1]) g.box(x + s * .07, .05, z + .2, .035, .015, .12, .006);
}
function stool(g, x, z, h = .5) { g.use('dark'); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .4; g.tube([[x + cos(a) * .17, 0, z + sin(a) * .17], [x + cos(a) * .05, h * .55, z + sin(a) * .05]], .016, 7); } g.lathe(x, h * .5, z, [[.03, 0], [.02, h * .3], [.15, h * .4]], 14); g.use('cloth'); g.lathe(x, h * .88, z, [[.165, 0], [.18, .03], [.165, .06], [.1, .075], [0, .08]], 20); }
function cello(g, x, z) {
  if (g.q < 2) return; g.at(x, .1, z, () => {
    const out = t => { const a = t * TAU, y = -cos(a) * .37, k = (y + .37) / .74; const w = .205 - .075 * smooth(.35, .75, k) - .075 * exp(-Math.pow((k - .52) / .1, 2)); return [sin(a) * Math.pow(abs(sin(a)), -.35) * w || 0, y + .37]; };
    g.use('wood'); g.grid(40, 6, (u, v) => { const [X, Y] = out(u), k = 1 - v; return [X * k, lerp(.36, Y, Math.sqrt(k)) * 1 + 0, .055 + .035 * (1 - k * k), u, v]; }); g.grid(40, 2, (u, v) => { const [X, Y] = out(u); return [X, Y, .055 - v * .11, u, v]; }, true);
    g.use('dark'); g.box(0, .3, .1, .04, .62, .014, .005); g.box(0, .72, .055, .036, .42, .03, .01); g.ball(0, 1.17, .05, .024, .03, .034, 10, 8); g.use('ink'); for (const s of [-1, 1]) g.tube([[s * .075, .22, .09], [s * .062, .3, .094], [s * .078, .38, .09]], .005, 5, 3); g.use('linen'); g.box(0, .24, .095, .07, .05, .02, .004); g.use('iron'); g.tube([[0, .0, 0], [0, -.1, .02]], .005, 5); g.tube([[.13, .08, .1], [.02, 1.0, .16]], .005, 5);
  }, -.12, -.16, .1);
}
function trunk(g, x, y, z, w = .86, h = .46, d = .46, ry = 0) { g.at(x, y, z, () => { g.use('leather'); if (g.q < 2) return void g.box(0, 0, 0, w, h, d, 0); g.box(0, 0, 0, w, h * .62, d, .012); g.box(0, h * .64, 0, w, h * .36, d, .06); g.use('wood'); for (const s of [-.36, 0, .36]) g.box(s * w, -.002, 0, .05, h + .006, d + .02, .01); g.use('brass'); for (const s of [-1, 1]) for (const t of [-1, 1]) g.box(s * w * .485, h * .5, t * d * .485, .05, .13, .05, .008); g.box(0, h * .52, d / 2 + .008, .1, .12, .02, .006); }, ry); }
function globe(g, x, y, z, r = .16) { g.use('dark'); g.lathe(x, y, z, [[.12, 0], [.12, .02], [.03, .04], [.02, .1]], 16); g.use('globe'); g.ball(x, y + .1 + r, z, r, r, r, 26, 16); if (g.q < 2) return; g.use('brass'); g.tube(Array.from({ length: 17 }, (_, i) => { const a = -PI / 2 + i / 16 * PI + .3; return [x + cos(a) * (r + .015), y + .1 + r + sin(a) * (r + .015), z]; }), .007, 6); }
function tub(g, x, z, l = 1.38, w = .68) {
  const oval = (s, y, lip = 0) => (u) => { const a = -u * TAU; return [x + cos(a) * l / 2 * s, y + lip * (cos(a) > 0 ? cos(a) * cos(a) * .12 : 0), z + sin(a) * w / 2 * s]; }, n = g.q === 2 ? 40 : 12;
  g.use('china'); const rows = [[.62, .12], [.78, .15], [.9, .3], [.96, .5], [1, .6, 1], [1.05, .615, 1], [1.05, .63, 1], [.99, .635, 1], [.94, .58, .9], [.88, .4, .3], [.7, .24]];
  g.grid(n, rows.length - 1, (u, v) => { const t = v * (rows.length - 1), i = min(rows.length - 2, Math.floor(t)), f = t - i, a = rows[i], b = rows[i + 1]; return oval(lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2] || 0, b[2] || 0, f))(u); });
  g.use('water'); g.grid(n, 1, (u, v) => { const p = oval(.9 * v + .001, .47)(u); return p; }, true);
  if (g.q < 2) return; g.use('brass'); for (const a of [-1, 1]) for (const b of [-1, 1]) { g.ball(x + a * l * .3, .05, z + b * w * .3, .04, .05, .04, 10, 8); g.tube([[x + a * l * .3, .06, z + b * w * .3], [x + a * l * .33, .12, z + b * w * .34], [x + a * l * .3, .2, z + b * w * .34]], .016, 7, 3); }
  g.tube([[x - l * .53, 0, z - .1], [x - l * .53, .78, z - .1], [x - l * .5, .82, z - .06], [x - l * .43, .82, z], [x - l * .42, .74, z]], .013, 8, 4); for (const s of [-1, 1]) g.ball(x - l * .53, .8, z - .1 + s * .06, .022);
  g.use('duck'); g.ball(x + .1, .505, z + .06, .06, .042, .045, 14, 10); g.ball(x + .055, .56, z + .06, .03, .03, .03, 12, 8); g.use('cloth'); g.ball(x + .02, .555, z + .06, .016, .007, .014, 8, 6);
}
function shelf(g, x, y, w, seed) { g.use('wood'); g.box(x, y, -D + .11, w, .025, .2, .006); if (g.q === 2) for (const s of [-1, 1]) g.box(x + s * w * .4, y - .1, -D + .06, .02, .1, .1, .004); bookrow(g, x - w / 2 + .03, y + .025, -D + .11, w * .72, dice(seed), .22, .15); }
const tops = (g, x, y, z, r, h, mat = 'cloth') => { g.use(mat); g.lathe(x, y, z, [[r * 1.7, 0], [r * 1.72, .008], [r, .012], [r, .012], [r * .96, h * .9], [r * .8, h], [0, h * 1.02]], 20); };
function cage(g, x, y, z) { if (g.q < 2) return; g.use('brass'); const n = 16; for (let i = 0; i < n; i++) { const a = i / n * TAU, c = cos(a) * .14, s = sin(a) * .14; g.tube([[x + c, y, z + s], [x + c, y + .26, z + s], [x + c * .7, y + .36, z + s * .7], [x, y + .41, z]], .0028, 4, 2); } for (const h of [0, .13, .26]) g.tube(Array.from({ length: 21 }, (_, i) => [x + .14 * cos(i / 20 * TAU), y + h, z + .14 * sin(i / 20 * TAU)]), .004, 4); g.lathe(x, y - .02, z, [[0, 0], [.145, 0], [.15, .03], [.15, .03]], 20); g.tube([[x, y + .41, z], [x, TOP, z]], .003, 4); g.use('duck'); g.ball(x + .01, y + .12, z, .028, .04, .026, 10, 8); g.ball(x + .015, y + .17, z + .005, .02, .02, .02, 10, 8); g.use('wood'); g.tube([[x - .13, y + .08, z], [x + .13, y + .08, z]], .005, 5); }

// ── the eight ways a room can be furnished ──────────────────────────────────
// Each returns the position of the light bulb.
const furnish = {
  brass(g) {
    brassBed(g); window_(g, 1.28, 1.16, .86, 1.12, { tie: 1 }); nightstand(g, 2.78, -2.5); const l = tableLamp(g, 2.78, .62, -2.52);
    wardrobe(g, 3.44, -2.5); if (g.q === 2) { suitcase(g, 3.44, 2.13, -2.52, .56, .17, .36, .1); g.use('china'); g.lathe(2.63, .62, -2.36, [[.022, 0], [.028, .06], [.026, .06], [.02, .01], [0, .01]], 12); slippers(g, 2.62, -1.95, .3); picture(g, 2.78, 1.72, .34, .44, 1); picture(g, 0, 1.6, .42, .5, 2, 'left', 'dark', -2.1); pile(g, .16, 0, -1.72, 0, dice(3)); }
    if (g.q) rug(g, 1.75, -1.08, 2.0, .92, true); return l;
  },
  writer(g) {
    woodBed(g, 'wood', { sleigh: 1 }); picture(g, .85, 1.72, .4, .52, 3); picture(g, 1.42, 1.78, .36, .36, 4, 'back', 'dark'); picture(g, 1.95, 1.72, .36, .52, 5);
    if (g.q === 2) picture(g, 0, 1.62, .4, .5, 1, 'left', 'gold', -2.1);
    const l = floorLamp(g, 2.76, -2.5, 1.5); g.use('dark');
    if (g.q < 2) g.box(3.38, 0, -2.5, .96, .76, .5, 0, 'xXYZ');
    else { g.box(3.38, .73, -2.5, 1.0, .035, .54, .01); for (const s of [-1, 1]) { g.box(3.38 + s * .35, 0, -2.5, .27, .73, .48, .01); for (const y of [.06, .28, .5]) { g.use('wood'); g.box(3.38 + s * .35, y, -2.255, .23, .19, .014, .008); g.use('brass'); g.ball(3.38 + s * .35, y + .095, -2.235, .012, .012, .012, 8, 6); g.use('dark'); } }
      g.use('iron'); g.at(3.36, .765, -2.44, () => { g.box(0, 0, 0, .3, .07, .28, .02); g.box(0, .07, -.07, .32, .06, .11, .02); g.tube([[-.19, .15, -.07], [.19, .15, -.07]], .022, 10); g.use('linen'); for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) g.lathe(-.1 + i * .025 + r * .006, .072 - r * .008, .02 + r * .03, [[.009, 0], [.009, .008], [0, .009]], 7); g.use('paper'); g.at(0, .15, -.085, () => g.quad([-.1, 0, 0], [.2, 0, 0], [0, .2, 0]), 0, -.18); });
      g.use('paper'); for (let i = 0; i < 9; i++) g.at(3.72 + .01 * sin(i * 3), .767 + i * .006, -2.46, () => g.box(0, 0, 0, .2, .005, .27, 0), .2 * sin(i * 9)); g.at(2.98, .767, -2.4, () => g.box(0, 0, 0, .19, .003, .26, 0), .3);
      g.use('iron'); g.lathe(2.96, 0, -2.05, [[.1, 0], [.13, .27], [.125, .27], [.095, .01], [0, .01]], 18); g.use('paper'); const r = dice(5); for (const p of [[2.95, .24, -2.05], [3.0, .27, -2.08], [2.9, .25, -2.0], [3.13, .04, -1.95], [2.8, .04, -1.86], [3.02, .04, -1.8]]) g.grid(9, 7, (u, v) => { const a = -u * TAU, b = (v - .5) * PI, k = .042 * (1 + .22 * sin(a * 3 + b * 5) * cos(b * 4 + a)); return [p[0] + k * cos(b) * cos(a), p[1] + k * sin(b), p[2] + k * cos(b) * sin(a)]; }); }
    chair(g, 3.36, -1.98, PI + .25); shelf(g, 3.38, 1.6, .9, 11); if (g.q === 2) { shelf(g, 3.38, 2.02, .9, 13); slippers(g, 2.4, -1.5, -.4); } if (g.q) rug(g, 1.6, -1.08, 2.1, .86); return l;
  },
  poster(g) {
    posterBed(g); nightstand(g, 2.86, -2.5, .64, 'dark'); const l = tableLamp(g, 2.86, .64, -2.52, 1.05, 'brass'); clock(g, 3.5, -2.58);
    if (g.q === 2) { picture(g, 1.38, 1.5, .52, .62, 6); picture(g, 0, 1.6, .5, .62, 7, 'right', 'gold', -2.12); g.use('dark'); g.box(1.4, 0, -1.5, .8, .06, .28, .015); for (const s of [-1, 1]) for (const t of [-1, 1]) leg(g, 1.4 + s * .34, -1.5 + t * .1, .3, .018); g.box(1.4, .3, -1.5, .82, .05, .3, .015); g.use('cloth'); g.cushion(1.4, .34, -1.5, .8, .1, .29, .03); vase(g, 3.02, .64, -2.42, .7); }
    if (g.q) rug(g, 1.8, -1.0, 2.4, .8); return l;
  },
  bath(g) {
    brassBed(g, 'iron'); tub(g, 3.22, -2.3, 1.18, .66); window_(g, .98, 1.2, .74, 1.02, { bars: 1 });
    // wall lamp over the bath
    g.use('brass'); if (g.q === 2) { g.lathe(2.62, 1.62, -2.76, [[.0, 0], [.05, .001], [.05, .02], [0, .021]], 14); g.tube([[2.62, 1.63, -2.78], [2.62, 1.6, -2.6], [2.62, 1.68, -2.56]], .009, 7, 4); } const l = shade(g, 2.62, 1.68, -2.56, .13, .08, .17, .02);
    g.use('mirror'); if (g.q) { g.grid(g.q === 2 ? 28 : 8, 1, (u, v) => [3.24 + cos(u * TAU) * v * .24, 1.68 + sin(u * TAU) * v * .33, -2.775, v, u]); g.use('gold'); g.tube(Array.from({ length: 33 }, (_, i) => [3.24 + .25 * cos(i / 32 * TAU), 1.68 + .34 * sin(i / 32 * TAU), -2.77]), .02, 8); }
    if (g.q === 2) { g.use('linen'); g.box(1.9, 1.34, -2.74, .5, .02, .02, .006); g.grid(14, 14, (u, v) => [1.72 + u * .36, 1.36 - v * .52, -2.72 + .01 * sin(u * 16), u, v]); g.use('duck'); stool(g, 3.72, -1.62, .42); g.use('linen'); g.at(3.72, .41, -1.62, () => { for (let i = 0; i < 3; i++) g.box(0, i * .045, 0, .28, .042, .2, .02); }, .2); g.use('china'); g.lathe(.2, 0, -1.58, [[.08, 0], [.12, .08], [.1, .14], [.12, .15], [.1, .15], [.09, .05], [0, .05]], 18); }
    if (g.q) { g.use('linen'); g.at(3.0, 0, -1.55, () => g.box(0, 0, 0, .7, .018, .44, .008), .06); rug(g, 1.5, -1.05, 1.7, .8, true); } return l;
  },
  piano(g) {
    woodBed(g, 'dark'); piano(g, 3.2, -2.6); const l = tableLamp(g, 2.72, 1.235, -2.6, .82, 'brass'); stool(g, 3.18, -1.88); cello(g, .28, -1.62); window_(g, 1.3, 1.2, .8, 1.06, { tie: 1 });
    if (g.q === 2) { g.use('china'); const [x, y, z] = [3.62, 1.235, -2.6]; g.lathe(x, y, z, [[.07, 0], [.07, .02], [.03, .05], [.055, .1], [.06, .14]], 16); g.ball(x, y + .21, z, .062, .078, .066, 16, 12); g.use('wood'); g.lathe(3.2, 1.235, -2.62, [[.055, 0], [.05, .02], [.02, .2], [0, .2]], 4); picture(g, 3.2, 1.86, .62, .4, 8); picture(g, 0, 1.6, .4, .5, 3, 'right', 'dark', -2.1); slippers(g, 1.95, -1.52, .5); g.use('paper'); for (const [a, b, c] of [[2.6, -1.72, .5], [2.75, -1.6, -.4], [2.42, -1.62, 1.1]]) g.at(a, .004, b, () => g.box(0, 0, 0, .2, .002, .28, 0), c); }
    if (g.q) rug(g, 1.5, -1.05, 2.2, .82); return l;
  },
  library(g) {
    woodBed(g); const l = floorLamp(g, 2.7, -2.42, 1.46); const r = dice(21), x = 3.36, w = 1.12, z = -2.64; g.use('wood');
    g.box(x - w / 2, 0, z, .035, 2.34, .3, .008); g.box(x + w / 2, 0, z, .035, 2.34, .3, .008); g.box(x, 2.32, z, w + .1, .05, .34, .015); g.use('dark'); g.quad([x - w / 2, 0, z - .1], [w, 0, 0], [0, 2.32, 0]);
    const ys = [.06, .44, .8, 1.14, 1.47, 1.79, 2.07]; ys.forEach((y, i) => { g.use('wood'); g.box(x, y - .025, z, w - .03, .025, .28, .004); if (i < 6 || g.q === 2) bookrow(g, x - w / 2 + .03, y, z + .02, w - .06, r, i > 4 ? .22 : .3, .2); });
    window_(g, 1.3, 1.16, .9, 1.12, { tie: 1 });
    if (g.q === 2) { pile(g, 2.98, 0, -2.16, 7, r, .24); pile(g, 3.3, 0, -2.2, 4, r, .24); const y = pile(g, 3.66, 0, -2.14, 9, r, .24); g.use('china'); g.lathe(3.66, y, -2.14, [[.02, 0], [.034, .05], [.031, .05], [.02, .01], [0, .01]], 12); pile(g, .17, 0, -1.6, 5, r, .22); picture(g, 0, 1.62, .4, .54, 5, 'left', 'gold', -2.1); g.use('books'); g.at(1.1, BED.y + .03, -1.95, () => { for (const s of [-1, 1]) g.at(s * .07, 0, 0, () => { g.use('paper'); g.cushion(0, 0, 0, .15, .03, .2, 0); }, 0, 0, s * .12); }, .4); }
    if (g.q) rug(g, 1.7, -1.02, 2.2, .84); return l;
  },
  trunks(g) {
    woodBed(g, 'leather'); trunk(g, 3.3, 0, -2.48, .98, .5, .52); trunk(g, 3.38, .5, -2.52, .78, .34, .42, .06); const l = tableLamp(g, 2.72, .52, -2.5, .95, 'brass'); g.use('leather'); g.lathe(2.72, 0, -2.5, [[.19, 0], [.2, .02], [.2, .5], [.19, .52], [.19, .52], [0, .521]], 22); g.use('brass'); if (g.q === 2) for (const y of [.03, .47]) g.lathe(2.72, y, -2.5, [[.203, 0], [.206, .01], [.203, .025]], 22);
    globe(g, 3.58, .84, -2.5, .15); picture(g, 1.38, 1.66, 1.15, .72, 9, 'back', 'dark');
    if (g.q === 2) { suitcase(g, 3.2, .84, -2.52, .42, .15, .3, -.1); tops(g, 3.2, .99, -2.52, .09, .11, 'ink'); suitcase(g, .24, 0, -1.6, .2, .4, .34, .1); picture(g, 0, 1.62, .4, .5, 10, 'right', 'dark', -2.12); g.use('wood'); g.lathe(3.72, 0, -1.72, [[.14, 0], [.14, .02], [.025, .05], [.018, 1.55], [.03, 1.6], [0, 1.64]], 14); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .5; g.tube([[3.72, 1.42, -1.72], [3.72 + cos(a) * .1, 1.46, -1.72 + sin(a) * .1], [3.72 + cos(a) * .15, 1.56, -1.72 + sin(a) * .15]], .01, 6, 3); } g.at(3.72 + .13, 1.52, -1.66, () => tops(g, 0, 0, 0, .085, .1, 'leather'), 0, .2, -.2); g.at(3.6, 1.5, -1.66, () => tops(g, 0, 0, 0, .085, .12, 'cloth'), 0, .2, .3); slippers(g, 1.9, -1.5, -.2); }
    if (g.q) rug(g, 1.6, -1.05, 1.9, .85); return l;
  },
  palms(g) {
    brassBed(g, 'trim'); window_(g, 1.34, 1.1, 1.3, 1.24, { bare: 1, bars: 1 }); palm(g, 3.5, -2.32, 1.9, 3); palm(g, 2.98, -1.78, .55, 9, 'china'); nightstand(g, 2.82, -2.56, .56, 'trim'); const l = tableLamp(g, 2.8, .56, -2.56, .95, 'clay');
    if (g.q === 2) { cage(g, 2.72, 1.72, -2.3); palm(g, .22, -1.6, .5, 5, 'china'); for (const [x, s] of [[.42, 31], [2.3, 37]]) { const r = dice(s), y = 2.2; g.use('clay'); g.lathe(x, y - .1, -2.58, [[0, 0], [.07, .005], [.1, .12], [.11, .13], [.09, .13], [0, .11]], 16); g.use('ink'); for (const q of [-1, 1]) g.tube([[x + q * .1, y + .02, -2.58], [x, TOP, -2.58]], .002, 4); for (let i = 0; i < 9; i++) frond(g, x, y + .02, -2.58, i / 9 * TAU + r(), .2 + .14 * r(), .1, .35 + .3 * r(), .09, 7); } g.use('clay'); [.96, 1.2, 1.46, 1.72].forEach((x, i) => { g.use('clay'); g.lathe(x, 1.085, -2.71, [[.028, 0], [.042, .07], [0, .06]], 12); g.use('leaf'); if (i % 2) { for (let k = 0; k < 6; k++) g.at(x, 1.15, -2.71, () => g.grid(2, 3, (u, v) => [(u - .5) * .02 * (1 - v), v * .12, v * v * .04, u, v]), k * 1.05, .2); } else g.ball(x, 1.18, -2.71, .034, .042, .034, 12, 9); }); }
    if (g.q) rug(g, 1.6, -1.05, 1.9, .9, true); return l;
  },
  // Room 1. The porter stands behind the desk, about x = 3.
  lobby(g) {
    const fine = g.q === 2, bx = 2.92; g.use('dark');
    if (!g.q) { g.box(bx, 0, -1.75, 1.5, 1.08, .5, 0, 'xXYZ'); g.box(bx, 1.3, -2.7, 1.5, 1.1, .16, 0, 'xXYZ'); }
    else {
      g.box(bx, 0, -1.72, 1.5, .1, .54, .02); g.box(bx, .1, -1.74, 1.44, .92, .46, .012); g.box(bx, 1.02, -1.72, 1.6, .055, .62, .022); for (const s of [-1.5, -.5, .5, 1.5]) { g.box(bx + s * .345, .2, -1.505, .28, .7, .02, .014); g.box(bx + s * .345, .27, -1.492, .2, .56, .02, .012); }
      // key rack: every row half as high as the one below, twice as many hooks
      g.box(bx, 1.22, -2.74, 1.56, 1.16, .06, .015); let y = 1.27, h = .52, n = 4; for (let r = 0; r < 6; r++) { g.use('wood'); for (let i = 0; i <= n; i++) if (n < 40) g.box(bx - .74 + 1.48 * i / n, y, -2.68, .1 / n + .004, h, .1, 0, 'xXZ'); g.box(bx, y, -2.68, 1.5, .02 * h + .006, .11, 0, 'yYZ'); if (n < 40) for (let i = 0; i < n; i++) { const x = bx - .74 + 1.48 * (i + .5) / n, k = 1.48 / n; g.use('void'); g.quad([x - k * .42, y + .02 * h, -2.705], [k * .84, 0, 0], [0, h * .95, 0]); g.use('brass'); if (fine) { g.ball(x, y + h * .74, -2.68, .03 * k, .03 * k, .06 * k, 8, 6); g.tube([[x, y + h * .7, -2.665], [x, y + h * .34, -2.665]], .02 * k, 6); g.tube(Array.from({ length: 11 }, (_, j) => [x + .06 * k * cos(j / 10 * TAU), y + h * .7 + .06 * k * sin(j / 10 * TAU), -2.662]), .014 * k, 5); g.box(x + .035 * k, y + h * .34, -2.665, .07 * k, .08 * k, .016 * k, 0); g.use(i % 3 ? 'cloth' : 'curtain'); g.ball(x - .05 * k, y + h * .5, -2.664, .035 * k, .1 * k, .02 * k, 8, 6); } } y += h; h /= 2; n *= 2; } g.use('dark'); g.box(bx, 2.38, -2.72, 1.66, .06, .14, .02);
      if (fine) {
        g.use('brass'); g.lathe(2.5, 1.075, -1.6, [[.075, 0], [.075, .012], [.07, .016], [.07, .016], [.066, .04], [.045, .066], [.012, .076], [.012, .076], [.008, .092], [0, .093]], 24); // the bell
        g.use('leather'); g.at(3.02, 1.077, -1.62, () => { g.box(0, 0, 0, .5, .02, .34, .006); g.use('paper'); for (const s of [-1, 1]) g.at(s * .118, .018, 0, () => g.cushion(0, 0, 0, .235, .035, .31, 0, 8), 0, 0, s * -.04); }, .05); g.use('ink'); g.tube([[3.2, 1.12, -1.5], [3.34, 1.2, -1.62]], t => .003 + .006 * t, 5);
        g.use('china'); vase(g, 2.3, 1.077, -1.78, .8); suitcase(g, 1.62, 0, -2.45, .52, .36, .2, .1); suitcase(g, 1.58, .36, -2.45, .4, .14, .2, -.1); tops(g, 1.6, .5, -2.45, .085, .1, 'cloth');
        g.use('iron'); g.lathe(.24, 0, -1.68, [[.1, 0], [.1, .02], [.09, .03], [.11, .5], [.115, .52]], 16); g.use('curtain'); for (const [a, b] of [[.1, .3], [-.12, 1.4], [.05, 2.6]]) { g.tube([[.24, .1, -1.68], [.24 + a, .82, -1.68 + .05 * sin(b)]], t => .012 + .022 * sin(PI * min(1, t * 1.15)), 8, 5); g.use('dark'); g.tube([[.24 + a, .82, -1.68 + .05 * sin(b)], [.24 + a * 1.1, .92, -1.68], [.24 + a * 1.1 + .04, .94, -1.68], [.24 + a * 1.1 + .06, .9, -1.68]], .008, 6, 3); g.use('cloth'); }
      }
      clock(g, 1.12, -2.6); if (fine) { picture(g, 1.62, 1.66, .34, .46, 1); picture(g, .5, 1.7, .56, .72, 5); } palm(g, .52, -2.3, .9, 14, 'china');
    }
    rug(g, 1.7, -.95, 3.0, .74);
    g.use('brass'); if (fine) { g.tube([[2.05, TOP, -1.5], [2.05, 2.3, -1.5]], .008, 6); g.lathe(2.05, TOP - .03, -1.5, [[.02, 0], [.06, .02], [.06, .03]], 14); } return shade(g, 2.05, 2.02, -1.5, .27, .12, .24, .02);
  },
};
// The way up from the room below comes out in the middle of the lane. Only left-hand rooms have one.
export const HATCH = { x: 2, w: .92, z: LANE, d: .84 };
function trapdoor(g) {
  if (!g.q) return; const { x, w, z, d } = HATCH;
  g.as(TAG.hole, () => { g.use('void'); g.quad([x - w / 2, .016, z + d / 2], [w, 0, 0], [0, 0, -d]); });
  g.as(TAG.hatch, () => { g.use('wood'); g.box(x, .012, z, w, .03, d, .008, 'xXYzZy'); if (g.q === 2) { g.use('iron'); for (const s of [-1, 1]) g.box(x + s * .3, .042, z - .1, .05, .006, d * .7, .002); g.tube(Array.from({ length: 13 }, (_, i) => [x + .04 * cos(i / 12 * TAU), .05, z + .3 + .04 * sin(i / 12 * TAU)]), .006, 5); } });
}
// The ladder between floors loses half its width on the way, as does anybody climbing it.
export function ladder(g) {
  const P = (t, s) => [1 + s * lerp(.27, .135, t), 3 * t, lerp(-1.12, -.60, t)]; g.tag = TAG.ladder; g.use('wood');
  for (const s of [-1, 1]) g.tube([0, .25, .5, .75, 1].map(t => P(t, s)), t => lerp(.032, .016, t), 8);
  let y = .22, st = .30; while (y < 2.98) { const t = y / 3; g.tube([P(t, -1), P(t, 1)], lerp(.02, .01, t), 7); y += st * lerp(1, .5, t); } return g;
}
export function room(set, q) { const g = new Geo(q); const bulb = furnish[SETS[set]](g); fittings(g); if (SETS[set] !== 'lobby') trapdoor(g); return { g, bulb }; }
export function box(lobby) { const g = new Geo(2); const lmuv = shell(g, lobby); return { g, lmuv }; }
