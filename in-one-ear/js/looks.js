// Six productions of the same number. Colours are linear light. `pal` has a main colour for each of the twelve notes and then a second one.
const hex = s => s.trim().split(/\s+/).flatMap(h => [0, 2, 4].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2)), c = h => hex(h);
// Scriabin's colours for the keys, as his light organ had them: C red, D yellow, A green, F sharp a bright blue...
const SCRIABIN = 'ff1c24 8a2bff ffc814 c9808e 35c4ff b3001c 1f3dff ff6a08 b06cff 12b84a ff7fa8 58d8e0';
const pal = (a, b) => new Float32Array([...hex(a), ...hex(b)]);
export const LOOKS = [
  { // the overture: crimson and gold, a dark house
    style: 0, rays: [[0, 0, 0], [0, 0, 0]], deep: 1.15, bpm: 104, pal: pal(SCRIABIN, 'ffd9a0 ffe14a 7a1fb0 ffe9d0 0b2f8a ffb21a ffe9c0 1a6f9a fff0b0 ffd0e0 5a0a3a ff4a2a'),
    key: [1.9, 1.5, 1.15], fill: [.30, .22, .85], foot: [1.5, .78, .30], sky: [.10, .06, .16], ground: [.07, .02, .02], glow: [2.2, .85, .30], house: .36, solo: 2.3, gloss: .42, sheen: 1, uv: 1, bulb: [1, .62, .26], bloom: .10, exposure: 1.05, trail: 0, fold: 0 },
  { // the wedding cake: the house turned inside out, pink and white
    style: 1, rays: [[.72, .035, .10], [1.05, .84, .70]], deep: -.86, bpm: 138, pal: pal('ff6f8f ffd0c0 ff3f6a ffe6b0 ff9f7a f03a5a ffc2d4 ffb03a ff8fc0 ffe0a0 ff5a4a ffd8ea', 'fff4e8 ff4f7a fff0dc ff6a4a fff6ea ffe08a e8285a fff6ec ffe9f2 ff5f8a fff2d8 ff7a3a'),
    key: [2.0, 1.72, 1.5], fill: [.8, .34, .55], foot: [1.1, .68, .42], sky: [.46, .32, .40], ground: [.34, .15, .15], glow: [2.4, 1.4, 1.0], house: .72, solo: .8, gloss: .04, sheen: .8, uv: 1, bulb: [1, .80, .50], bloom: .07, exposure: .82, trail: 0, fold: 0 },
  { // after hours, under ultraviolet
    style: 2, rays: [[0, 0, 0], [0, 0, 0]], deep: 1.5, bpm: 80, pal: pal('ff2a6a b83aff f2ff1a ff7a2a 2affe0 ff1a3a 3a6aff ff9a0a d84aff 3aff5a ff4ad0 1ae0ff', '3affc0 f8ff3a ff3ac0 3ae8ff ff5a1a 5affe0 ff2aa0 2affd0 d8ff2a ff4ae0 3ad0ff ff8a1a'),
    key: [.05, .04, .22], fill: [.10, .02, .30], foot: [.10, .05, .50], sky: [.02, .01, .07], ground: [.01, .0, .03], glow: [.35, .08, 1.3], house: .6, solo: 2, gloss: .6, sheen: .6, uv: 2, bulb: [.45, .15, 1], bloom: .16, exposure: 1.25, trail: .3, fold: 0 },
  { // black, white, and whatever is singing
    style: 3, rays: [[.02, .02, .02], [.8, .8, .8]], deep: .12, bpm: 120, pal: pal('ff1020 ff1020 ff1020 ff1020 ff1020 ff1020 ff1020 ff1020 ff1020 ff1020 ff1020 ff1020', 'ffffff 101010 ffffff 101010 ffffff 101010 ffffff 101010 ffffff 101010 ffffff 101010'),
    key: [1.25, 1.25, 1.3], fill: [.35, .35, .4], foot: [.5, .5, .52], sky: [.32, .32, .34], ground: [.2, .2, .2], glow: [1.3, 1.3, 1.3], house: .85, solo: .5, gloss: .04, sheen: .3, uv: 1, bulb: [1, .05, .06], bloom: .05, exposure: .85, trail: 0, fold: 0 },
  { // everything at once
    style: 4, rays: [[.55, .02, .40], [.02, .30, .62]], deep: 1.1, bpm: 152, pal: pal('ff2a4a ff7a1a ffd21a 9aff2a 1aff8a 1affe8 1aa0ff 4a4aff 9a3aff ff3aff ff2ab0 ff2a7a', '1affe8 1aa0ff 4a4aff 9a3aff ff3aff ff2ab0 ff2a4a ff7a1a ffd21a 9aff2a 1aff8a ffffff'),
    key: [1.4, 1.25, 1.2], fill: [.7, .2, .9], foot: [.8, .35, .7], sky: [.12, .08, .22], ground: [.10, .02, .12], glow: [2.2, 1.0, 2.0], house: .55, solo: 1.5, gloss: .4, sheen: .9, uv: 1, bulb: [.7, 1, .9], bloom: .10, exposure: 1.1, trail: .45, fold: 1 },
  { // da capo, in gold
    style: 5, rays: [[1.15, .60, .20], [.85, .16, .06]], deep: -1.25, bpm: 92, pal: pal('ffb84a ff8a3a ffd98a ff9f6a ffe6b8 ff7a4a ffc25a ffa04a ffd0a0 ffe08a ff945a fff0c8', 'fff4d8 ffe9b0 ff6a3a fff0d0 ff8a4a fff2d0 ff5a4a fff4e0 ff7a3a fff0d8 ffe8c0 ff6a5a'),
    key: [1.9, 1.45, .95], fill: [.55, .30, .50], foot: [1.4, .85, .4], sky: [.34, .24, .20], ground: [.20, .10, .05], glow: [3.2, 2.1, 1.2], house: .75, solo: .9, gloss: .4, sheen: 1, uv: 1, bulb: [1, .75, .4], bloom: .14, exposure: .85, trail: 0, fold: 0 },
];
// Outside the ear: sunrise on the way in, and the other side at dusk.
const day = { style: 0, uv: 1, sheen: .9, solo: 0, house: 1, gloss: 0, foot: [.9, .6, .5], pal: LOOKS[0].pal };
export const DAWN = { ...day, key: [2.5, 1.55, .95], fill: [.55, .35, .9], sky: [.30, .32, .62], ground: [.34, .10, .16], glow: [.9, .5, .4], top: [.012, .035, .15], low: [.10, .34, .52], disc: [1.5, .62, .30], dawn: 1, bloom: .12, exposure: .95 };
export const DUSK = { ...day, key: [1.1, .75, 1.15], fill: [.25, .35, .9], sky: [.22, .26, .60], ground: [.16, .08, .24], glow: [.5, .3, .6], top: [.012, .010, .05], low: [.20, .08, .30], disc: [.7, .35, .5], dawn: .75, bloom: .12, exposure: 1 };
