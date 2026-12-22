'use strict';
// The land. The height function exists twice, here and in shaders.js (h0), and the two must match.
const WATER = -8;
function rawHeight(x, z) {
  const { sin } = Math;
  return 8.5 * sin(x * .011 + 1.3 + 1.2 * sin(z * .007))
    + 6.5 * sin(z * .013 + .7 + 1.4 * sin(x * .006 + 2))
    + 3 * sin((x + z) * .027 + 1.1 * sin(z * .019))
    + 1 * sin(x * .061 + 2.1) * sin(z * .053 + .4)
    + 12 * sin(x * .0031 + .5) * sin(z * .0027 + 1.9);
}
const height = (x, z) => Math.max(rawHeight(x, z), WATER);
const isWater = (x, z) => rawHeight(x, z) < WATER;

// Everything a season changes. Colours are paint, not light: the shaders mix them the way a palette would.
// sun is [bearing from the painter's line of sight, height], so every hanging is lit the way it was meant to be.
// flags: snow, wheat (how much of the land is standing corn), leaf, night, fog, shadow, stars, lamps
const SEASONS = [
  { // Deep winter, flat light, a sky the green of old copper.
    name: 'winter', sun: [-2.2, .72],
    zenith: '#71898a', horizon: '#c3cbb4', cloudD: '#8a9c97', cloudL: '#d3d8c4',
    light: '#f1eede', mid: '#d5dad2', dark: '#a3b1ae', accent: '#8b7a5e',
    water: '#6f8f8b', waterL: '#a9bfb4', haze: '#b6c3b4', sunCol: [1.03, 1.0, .95], shade: [.62, .71, .77],
    leafA: '#5a4a38', leafB: '#6d5a40', bark: '#33291f', rock: '#7f918f', rockL: '#e4e6da',
    snow: 1, wheat: 0, leaf: 0, night: 0, fog: .00115, shadow: .42, stars: 0, lamps: .25, cloud: .55, reed: 1, flower: 0,
    fall: { col: '#f7f5ea', col2: '#e4e8e2', n: .35, v: [-.8, -1.5, .4], size: .055, len: 0 },
  },
  { // The dark day: thaw, gale, a yellow gash under the cloud.
    name: 'gale', sun: [1.15, .34],
    zenith: '#31434d', horizon: '#dcae54', cloudD: '#333c43', cloudL: '#a89761',
    light: '#c2924a', mid: '#94683a', dark: '#4d3725', accent: '#6b7639',
    water: '#3b5352', waterL: '#a3ab91', haze: '#77694a', sunCol: [1.22, 1.08, .8], shade: [.54, .57, .62],
    leafA: '#7a3b22', leafB: '#54301f', bark: '#2a1d16', rock: '#3b474d', rockL: '#93957f',
    snow: .12, wheat: 0, leaf: .12, night: .12, fog: .0014, shadow: .5, stars: 0, lamps: .55, cloud: .95, reed: 1, flower: 0,
    fall: { col: '#c9c8b2', col2: '#8f9689', n: .75, v: [17, -26, 5], size: .016, len: .05 },
  },
  { // Harvest. Everything is the colour of bread.
    name: 'harvest', sun: [-2.35, .78],
    zenith: '#8fb0a8', horizon: '#efdf9d', cloudD: '#c9c696', cloudL: '#f6ebbd',
    light: '#f3ca52', mid: '#dba32c', dark: '#a87420', accent: '#8f9a45',
    water: '#6fa09a', waterL: '#d5dcae', haze: '#dcd49a', sunCol: [1.1, 1.03, .86], shade: [.6, .53, .5],
    leafA: '#5d7434', leafB: '#879440', bark: '#4b3826', rock: '#9db3a2', rockL: '#dcdcae',
    snow: 0, wheat: 1, leaf: 1, night: 0, fog: .0010, shadow: .85, stars: 0, lamps: 0, cloud: .3, reed: .8, flower: .06,
    fall: { col: '#f7dd7a', col2: '#e8bb45', n: .2, v: [1.6, -.5, .7], size: .03, len: .02 },
  },
  { // Autumn, sun on the floor, long blue shadows.
    name: 'autumn', sun: [2.05, .235],
    zenith: '#50697c', horizon: '#f0a052', cloudD: '#7a5a60', cloudL: '#f2b277',
    light: '#c98a3a', mid: '#99602a', dark: '#5b3a24', accent: '#6d6a30',
    water: '#54687a', waterL: '#f0ae6a', haze: '#c39263', sunCol: [1.28, 1.02, .7], shade: [.47, .45, .58],
    leafA: '#c9541d', leafB: '#e09a2b', bark: '#3a271c', rock: '#7d6c78', rockL: '#e9ad7c',
    snow: 0, wheat: .12, leaf: .75, night: .25, fog: .0011, shadow: .95, stars: 0, lamps: .7, cloud: .5, reed: 1, flower: 0,
    fall: { col: '#d9642a', col2: '#e2a63a', n: .45, v: [3.4, -1.7, 1.2], size: .085, len: .03 },
  },
  { // Night snow under a comet. The town is its own lantern.
    name: 'night', sun: [1.9, .5],
    zenith: '#0d1c3a', horizon: '#34607a', cloudD: '#14294a', cloudL: '#2c5273',
    light: '#9db6d2', mid: '#5f7fa8', dark: '#31507d', accent: '#2f4262',
    water: '#18344c', waterL: '#4f7d95', haze: '#2f5472', sunCol: [.74, .84, 1.0], shade: [.24, .32, .53],
    leafA: '#26324a', leafB: '#26324a', bark: '#10172a', rock: '#2a4766', rockL: '#7d9fbd',
    snow: 1, wheat: 0, leaf: 0, night: 1, fog: .0012, shadow: .8, stars: 1, lamps: 1, cloud: .25, reed: 1, flower: 0,
    fall: { col: '#dbe8f4', col2: '#9fbbd8', n: .5, v: [.5, -1.3, .5], size: .05, len: 0 },
  },
  { // The one that was missing.
    name: 'spring', sun: [-2.15, .42],
    zenith: '#79aeca', horizon: '#fbd9b9', cloudD: '#c9b4bf', cloudL: '#fff0de',
    light: '#b4cb55', mid: '#80a840', dark: '#4c7c38', accent: '#d9cf5f',
    water: '#7db4bd', waterL: '#fbe3cf', haze: '#ecd9c8', sunCol: [1.13, 1.05, .9], shade: [.52, .62, .7],
    leafA: '#fbdfe3', leafB: '#f0a9bb', bark: '#4a382e', rock: '#93aebb', rockL: '#fdf0e4',
    snow: 0, wheat: 0, leaf: 1, night: 0, fog: .0010, shadow: .75, stars: 0, lamps: .1, cloud: .42, reed: .5, flower: 1,
    fall: { col: '#fdeef0', col2: '#f4b9c7', n: .55, v: [1.9, -1.05, .9], size: .07, len: .02 },
  },
];

const aimSun = (s, phi) => { const a = phi - s.sun[0], c = Math.cos(s.sun[1]); s.dir = [Math.sin(a) * c, Math.sin(s.sun[1]), Math.cos(a) * c]; };

// Packed for the shaders: 20 vec3 per season, same order as the #defines in shaders.js.
for (const s of SEASONS) {
  s.dir = [0, 1, 0];
  s.pack = [s.zenith, s.horizon, s.cloudD, s.cloudL, s.light, s.mid, s.dark, s.accent, s.water, s.waterL, s.haze].map(hex).concat(
    [s.sunCol, s.shade, hex(s.leafA), hex(s.leafB), hex(s.bark), hex(s.rock), hex(s.rockL),
      [s.snow, s.wheat, s.leaf], [s.night, s.fog, s.shadow], [s.stars, s.cloud, s.reed], [s.flower, s.lamps, 0]]).flat();
}

// ---- Trees -------------------------------------------------------------------------------------
// Prototypes are lists of strokes: 48 main branches, 40 leaves, then the finer 112 + 220 used close up.
const TREE_MAIN = 48, TREE_LEAF = 40, TREE_FAR = TREE_MAIN + TREE_LEAF, TREE_ALL = 420;
function growTree(kind, seed) {
  const r = rngFrom(seed), br = [], lf = [];
  const leaf = (p, spread, s) => lf.push({ p: [p[0] + r.range(-spread, spread), p[1] + r.range(-spread, spread) * .7, p[2] + r.range(-spread, spread)], t: V.mul(V.norm([r.range(-1, 1), r.range(-.8, .4), r.range(-1, 1)]), s * r.range(.7, 1.2)), w: s * r.range(.4, .65) });
  const grow = (p, d, len, rad, depth, o) => {
    const segs = depth === 0 ? 4 : 2;
    let q = p, dir = d;
    for (let i = 0; i < segs; i++) {
      dir = V.norm([dir[0] + r.range(-o.wob, o.wob), dir[1] + r.range(-o.wob, o.wob) * .5 + o.up, dir[2] + r.range(-o.wob, o.wob)]);
      const n = V.mad(q, dir, len / segs), rr = rad * (1 - .3 * i / segs);
      br.push({ p: V.mix(q, n, .5), t: V.mul(V.sub(n, q), .54), w: rr });
      if (depth < o.depth && (depth > 0 || i > 0)) {
        const k = depth === 0 ? o.kids : 2;
        for (let j = 0; j < k; j++) {
          const a = r() * TAU, sp = o.spread * r.range(.7, 1.25);
          const side = V.norm(V.cross(dir, [Math.cos(a), .2, Math.sin(a)]));
          grow(V.mix(q, n, r.range(.55, 1)), V.norm(V.mad(dir, side, sp)), len * o.ratio * r.range(.75, 1.15), rr * .55, depth + 1, o);
        }
      }
      q = n;
    }
    if (depth >= o.depth - 1) for (let i = 0; i < o.leaves; i++) leaf(q, o.leafSpread, o.leafSize);
  };
  if (kind === 'elm') grow([0, -.4, 0], [0, 1, 0], 9.5, .34, 0, { wob: .16, up: .05, depth: 3, kids: 3, spread: .75, ratio: .52, leaves: 7, leafSpread: 1.35, leafSize: .5 });
  if (kind === 'oak') grow([0, -.4, 0], [0, 1, 0], 6.2, .5, 0, { wob: .3, up: .02, depth: 3, kids: 3, spread: 1.15, ratio: .68, leaves: 7, leafSpread: 1.5, leafSize: .58 });
  if (kind === 'poplar') {
    grow([0, -.4, 0], [0, 1, 0], 13, .24, 0, { wob: .05, up: .1, depth: 0, kids: 0, spread: .3, ratio: .3, leaves: 0, leafSpread: 1, leafSize: .6 });
    for (let i = 0; i < 90; i++) { const y = 1.5 + Math.pow(r(), .8) * 11.4, a = r() * TAU, l = r.range(.8, 1.5) * (1.1 - y / 18); br.push({ p: [Math.cos(a) * l * .3, y + l * .5, Math.sin(a) * l * .3], t: [Math.cos(a) * l * .35, l * .62, Math.sin(a) * l * .35], w: .05 }); leaf([Math.cos(a) * l * .55, y + l * .5, Math.sin(a) * l * .55], .3, .6); lf[lf.length - 1].t = [0, .8, 0]; }
  }
  if (kind === 'willow') { // pollarded: a club with a shock of rods
    grow([0, -.4, 0], [r.range(-.15, .15), 1, 0], 2.9, .42, 0, { wob: .12, up: 0, depth: 0, kids: 0, spread: 0, ratio: 0, leaves: 0, leafSpread: 1, leafSize: 1 });
    br.push({ p: [0, 2.6, 0], t: [.3, .3, 0], w: .62 });
    for (let i = 0; i < 95; i++) { const a = r() * TAU, e = r.range(.25, 1.4), l = r.range(1.6, 3.1), d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; br.push({ p: V.mad([0, 2.7, 0], d, l * .55), t: V.mul(d, l * .5), w: .05 }); leaf(V.mad([0, 2.7, 0], d, l * r.range(.5, 1.05)), .25, .42); }
  }
  if (kind === 'bush') for (let i = 0; i < 90; i++) { const a = r() * TAU, e = r.range(.3, 1.5), l = r.range(.7, 1.7), d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; br.push({ p: V.mul(d, l * .5), t: V.mul(d, l * .5), w: .06 }); leaf(V.mul(d, l * r.range(.5, 1)), .25, .4); }
  br.sort((a, b) => b.w * V.len(b.t) - a.w * V.len(a.t));
  const none = { p: [0, 0, 0], t: [0, 0, 0], w: 0 };
  const shuffled = lf.map(l => [r(), l]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
  const out = [], take = (src, from, n, k) => { for (let i = 0; i < n; i++) out.push([src[from + i] || none, k]); };
  take(br, 0, TREE_MAIN, 0); take(shuffled, 0, TREE_LEAF, 1);
  take(br, TREE_MAIN, 112, 0); take(shuffled, TREE_LEAF, 220, 1);
  const top = br.reduce((m, b) => Math.max(m, b.p[1]), 0);
  return { strokes: out, top };
}
const TREES = [['elm', 11], ['elm', 29], ['oak', 5], ['oak', 71], ['poplar', 3], ['willow', 8], ['willow', 19], ['bush', 4]].map(a => growTree(a[0], a[1]));

const TREE_CELL = 13;
// Which tree, if any, grows in cell (i, j). Deterministic, so the wood is still there when you come back.
function treeAt(i, j) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  const f = k => (((Math.imul(h, 1597334677 + k * 2) ^ (h >>> (k + 3))) >>> 0) % 10007) / 10007;
  const x = (i + .15 + .7 * f(1)) * TREE_CELL, z = (j + .15 + .7 * f(2)) * TREE_CELL;
  const wood = Math.sin(x * .017 + 2 * Math.sin(z * .009)) + Math.sin(z * .021 + 1.7 * Math.sin(x * .012 + 1));
  const p = wood > 1.05 ? .85 : wood > .5 ? .22 : .06;
  if (f(3) > p) return null;
  const y = rawHeight(x, z);
  if (y < WATER + .35) return null;
  let kind = Math.floor(f(4) * 4);
  if (y < WATER + 2.6) kind = 5 + Math.floor(f(5) * 2); else if (f(6) > .82) kind = 4; else if (f(6) < .14) kind = 7;
  return { x, z, y, kind, s: .8 + .55 * f(7), yaw: f(8) * TAU, seed: f(9), key: i + ',' + j };
}
