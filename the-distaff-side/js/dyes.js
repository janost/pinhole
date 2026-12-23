// What colour everybody is. Wool colours: madder, weld, woad, walnut, and sheep.
import { track, colour as c, hash, mix, clamp, smooth, V } from './maths.js';
import { animal, LAST } from './rig.js';

// [at, { main, belly, face, nose, iris: colours; bellyOn, mask, fuzz, blush, pupil, brow: numbers }]
const skin = { main: c('#a8683f'), belly: c('#a8683f'), face: c('#a8683f'), nose: c('#9c5a38'), iris: c('#2a1408'), accent: c('#a8683f'), bellyOn: 0, mask: 1.5, fuzz: 0.012, blush: 0.5, pupil: 1.1, brow: 1, clothed: 1, shod: 1, hair: c('#2b1a14') };
const over = (a, b) => ({ ...a, ...b });
const old = over(skin, { main: c('#8f5432'), belly: c('#8f5432'), face: c('#8f5432'), nose: c('#7f452a'), accent: c('#8f5432'), blush: 0.35 });
const first = over(old, { main: c('#75411f'), belly: c('#75411f'), face: c('#75411f'), nose: c('#5f3119'), accent: c('#75411f'), shod: 0, blush: 0.2 });
const bare = over(first, { main: c('#5f3319'), belly: c('#74421f'), bellyOn: 0.6, face: c('#7a4726'), nose: c('#4f2814'), clothed: 0, fuzz: 0.026, mask: 0.95, brow: 0.8 });
const hairy = over(bare, { main: c('#3f2415'), belly: c('#5b3a24'), face: c('#8a5a3c'), nose: c('#46251a'), fuzz: 0.042, mask: 0.86, iris: c('#5a2f10'), pupil: 0.8, brow: 0.5, blush: 0 });
const ape = over(hairy, { main: c('#4a2412'), belly: c('#6b4026'), face: c('#a0765a'), nose: c('#5a342a'), fuzz: 0.05, mask: 0.82, iris: c('#8a4a12'), pupil: 0.74, brow: 0.2 });
const monkey = over(ape, { main: c('#8a5a24'), belly: c('#e2c9a0'), bellyOn: 0.9, face: c('#d9a489'), nose: c('#7a4538'), fuzz: 0.044, mask: 0.7, iris: c('#a85c10'), pupil: 0.68, brow: 0 });
const primate = over(monkey, { main: c('#7d6552'), belly: c('#e9dcc4'), face: c('#cbb49a'), nose: c('#4d302b'), fuzz: 0.042, mask: 0.6, iris: c('#e07a10'), pupil: 0.6 });
const shrew = over(primate, { main: c('#6a4a3c'), belly: c('#cdb9a4'), face: c('#7e5b49'), nose: c('#e58f88'), fuzz: 0.04, mask: 0.45, iris: c('#1a0d08'), pupil: 1.1 });
const cyno = over(shrew, { main: c('#8b5a33'), belly: c('#d3b083'), face: c('#8b5a33'), nose: c('#3f2420'), fuzz: 0.032, mask: 0, iris: c('#b06a14'), pupil: 0.6, accent: c('#4a2a1a') });
const lizard = over(cyno, { main: c('#5c7a3a'), belly: c('#e3d38c'), bellyOn: 1, face: c('#5c7a3a'), nose: c('#35491f'), accent: c('#2f4a2c'), fuzz: 0.012, iris: c('#e0921c'), pupil: 0.5 });
const newt = over(lizard, { main: c('#4f6b4a'), belly: c('#e2a566'), face: c('#4f6b4a'), nose: c('#2f3f2c'), accent: c('#263a33'), fuzz: 0.01, iris: c('#d9a72c'), pupil: 0.55 });
const lobe = over(newt, { main: c('#4a7a80'), belly: c('#e6cfa6'), face: c('#4a7a80'), nose: c('#2f5257'), accent: c('#20464f'), iris: c('#e6b93c'), pupil: 0.55 });
const fish = over(lobe, { main: c('#2f86a8'), belly: c('#f2c08a'), bellyOn: 0.62, face: c('#3f7f96'), nose: c('#2f5c70'), accent: c('#d9762f'), fuzz: 0.011 });
const early = over(fish, { main: c('#b85f4c'), belly: c('#f0c49a'), face: c('#b0705c'), nose: c('#7c4038'), accent: c('#7c3f48'), iris: c('#20100c'), pupil: 1.1 });
const lance = over(early, { main: c('#e0a48e'), belly: c('#f6dcc4'), face: c('#e0a48e'), nose: c('#c77a6c'), accent: c('#c8695f'), fuzz: 0.012 });
const worm = over(lance, { main: c('#dd8f78'), belly: c('#f2c4a6'), face: c('#dd8f78'), nose: c('#dd8f78'), accent: c('#b75f55'), fuzz: 0.014 });
const ball = over(worm, { main: c('#e8bf8c'), belly: c('#f4dcae'), face: c('#e8bf8c'), nose: c('#e8bf8c'), accent: c('#c98652'), fuzz: 0.03 });
const cell = over(ball, { main: c('#f3e3c2'), belly: c('#fff3d8'), face: c('#f3e3c2'), nose: c('#f3e3c2'), accent: c('#e8c48c'), fuzz: 0.055 });
const KEYS = [[0, skin], [12, skin], [40, old], [72, first], [87, first], [95, bare], [104, bare], [120, hairy], [148, ape], [164, monkey], [174, primate], [188, shrew], [216, shrew], [232, cyno], [248, lizard], [260, newt], [268, lobe], [276, fish], [286, early], [298, lance], [310, worm], [321, ball], [332, cell], [LAST, cell]];
export const coat = track(KEYS);

// Fur patterns by place in the line: 0 plain, 1 stripes down the back, 2 spots, 3 bands, 4 scales, 5 clumped cells, 6 a nucleus.
const marked = (i) => i > 224 && i < 243 ? 1 : i >= 243 && i < 254 ? 4 : i >= 254 && i < 268 ? 2 : i >= 268 && i < 292 ? 4 : i >= 292 && i < 316 ? 3 : i >= 316 && i < 327 ? 5 : i >= 327 ? 6 : 0;

// Clothes: [dress, sleeves, trim, shoes, pattern]
const now = [['#c23a4a', '#e0a63a', '#f3e6cf', '#5a2f22', 2], ['#2f6f78', '#e9d9bd', '#d9603a', '#4b2b20', 3], ['#e0a02c', '#7c3b52', '#fbeed3', '#33262c', 6], ['#7a4a7c', '#c9d2b0', '#f0c05a', '#3d2a2a', 1], ['#d4662f', '#33566a', '#f6e4c0', '#4a2a1c', 4], ['#4f7a4a', '#e8c9a0', '#c8402f', '#38241c', 6]];
const then = [['#5b3550', '#8f6f86', '#e8d9c0', '#2a1c1c', 5], ['#33506b', '#c9b89a', '#a8432f', '#2f2018', 1], ['#8a3a2c', '#d8c39c', '#e9d8b0', '#2b1c16', 0], ['#4d5c37', '#b89a62', '#e2cfa0', '#33241a', 5], ['#8a6a34', '#6d3a30', '#efdcae', '#2f2119', 4], ['#6a4a34', '#d9c9a6', '#93402c', '#33241b', 0]];
const wool = [['#b08a5a', '#8a5f3c', '#e4cfa4', '#4a3222', 0], ['#9a5a36', '#b8925e', '#e2c692', '#4a3222', 5], ['#7a6a4e', '#a58d64', '#a5482c', '#3f2c1e', 1], ['#c2a472', '#8f7048', '#7a3a28', '#4a3424', 0]];
const hide = [['#7a5236', '#7a5236', '#d8c4a4', '#4d3220', 7], ['#5e4230', '#6a4a34', '#c7ad88', '#3f2a1c', 7], ['#8d6846', '#7d5a3a', '#e6d6bb', '#523824', 7]];
const hairs = ['#2b1a14', '#3a2116', '#1f1513', '#54301b', '#2b1a14'];

export function dye(i, out, o) {
  const k = coat(i), a = animal(i), r = (n) => hash(i * 31 + n), set = (n, rgb, w) => out.set([...rgb, w], o + n * 4), S = a.S;
  // Everyone a little lighter or darker than her mother.
  const shade = 1 + (r(1) - 0.5) * 0.22, tint = (x, d = 1) => x.map((v, j) => clamp(v * (1 + (shade - 1) * d) * (1 + (r(2 + j) - 0.5) * 0.08 * d), 0, 1));
  const set0 = i < 12 ? now : i < 38 ? then : i < 58 ? wool : hide, turn = i < 12 ? [1, 0, 2, 3, 4, 5, 0, 3, 1, 2, 4, 5][i] : r(9) * set0.length | 0, w = set0[turn % set0.length], fade = smooth(8, 34, i) * 0.18, dull = (h) => V.mix(c(h), [0.16, 0.11, 0.07], fade);
  const grey = i > 1 && i < 60 ? (i === 2 ? 0.75 : i === 3 ? 0.95 : r(6) > 0.72 ? 0.7 : 0) : 0, scarf = i > 26 && i < 39 && r(7) > 0.3, hood = i > 57 && i < 82;
  const hair = hood ? tint(dull(w[0]), 2) : scarf ? dull(then[(turn + 3) % 6][1 + (r(8) * 2 | 0)]) : V.mix(tint(V.mix(c(hairs[r(5) * 5 | 0]), k.hair, 0.5)), [0.5, 0.47, 0.43], grey);
  set(0, tint(k.main), marked(i)); set(1, tint(k.belly, 0.5), k.bellyOn); set(2, tint(k.face), k.mask); set(3, hair, k.brow);
  set(4, tint(dull(w[0])), k.clothed); set(5, tint(dull(w[1])), i < 12 ? [0.9, 0.55, 0.9, 0.35][i % 4] : 0.92); set(6, dull(w[2]), k.pupil); set(7, dull(w[3]), k.shod * (i > 45 && i < 56 ? 0 : 1));
  set(8, tint(k.nose), k.blush); set(9, k.iris, a.eye[2] * S > 0.002 ? a.eye[2] * S * (1 + (r(12) - 0.5) * 0.1) : 0); set(10, [(a.head[0] + a.lift) * S, a.head[1] * S, a.head[2] * S], k.fuzz * mix(0.6, 1, S)); set(11, k.accent, i < 88 ? w[4] : 0);
}
