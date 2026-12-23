// What he dreams, in order. Colours are linear light. vec is the lattice vector that goes once round, so it sets how many
// things there are to a turn and how tight the spiral winds.
import { POTS, ROAR, SWITCH } from './score.js';

export const PAL = [.60, .010, .018, .95, .56, .03, .0, .23, .075, .24, .072, .018, .012, .075, .58, .96, .26, .40, .010, .010, .014, .92, .86, .70];
export const LIGHTS = [1.0, .06, .05, 1.0, .42, .04, .08, .85, .22, .07, .22, 1.0, 1.0, .14, .52, 1.0, .72, .25, .9, .4, 1, 1, 1, 1];
const pot = n => POTS[n].t, two = (x, y) => { const d = x * x + y * y; return [x / d, -y / d]; }, wob = (t, a, b, r) => [r * Math.sin(t * a), r * .7 * Math.sin(t * b + 1)];

// Every entry runs until the next one has opened over it.
export const DREAMS = [
  { at: 0, kind: 'discs', vec: [12, 6], pole: t => wob(t, .21, .17, .22 * Math.min(1, Math.max(0, (t - 40) / 20))), speed: t => t < 50 ? .10 : .34 },
  { at: pot(14), kind: 'balls', vec: [12, 6], pole: t => wob(t, .21, .17, .22), speed: () => .34, looks: [0, 1, 1], floor: 'wallpaper',
    cloth: [.008, .17, .062], pat: 0, key: [1.25, 1.1, .95], sky: [.55, .50, .62], rim: [.9, .25, .9], centre: [1.0, .62, .30], pano: 2.7, canopy: 1, slope: .75, lift: 1.2 },
  { at: pot(17), kind: 'balls', vec: [24, 12], pole: t => wob(t, .43, .31, .45), speed: () => .5, looks: [0, 3], floor: 'wallpaper',
    cloth: [.008, .17, .062], pat: 0, key: [1.25, 1.1, .95], sky: [.55, .50, .62], rim: [.9, .25, .9], centre: [1.0, .62, .30], pano: 2.7, canopy: 1, slope: .75, lift: 1.6 },
  { at: pot(19), kind: 'balls', vec: [18, 6], pole: () => [-.95, .16], far: () => two(.95, -.16), speed: () => .42, looks: [2, 4, 2], floor: 'wallpaper',
    cloth: [.05, .012, .16], pat: .8, key: [1.2, 1.1, 1.05], sky: [.55, .55, .75], rim: [.2, .8, 1.1], centre: [1.0, .35, .7], pano: 2.8, canopy: 1, slope: .7, lift: 1.1 },
  { at: pot(22), kind: 'balls', vec: [9, 9], pole: t => wob(t, .5, .38, .34), speed: () => .75, looks: [4, 5], floor: 'carpet',
    cloth: [.35, .12, .30], pat: 1, key: [1.3, 1.1, .9], sky: [.6, .5, .7], rim: [1.1, .5, .2], centre: [1.2, .8, .3], pano: 2.8, canopy: 1, slope: .8, lift: 1.5 },
  { at: pot(23), kind: 'things', set: [0, 0, 0, 0], vec: [8, 4], pole: t => wob(t, .4, .33, .2), speed: () => .5, cell: [.98, 0, .35, 0], floor: 'wallpaper', cloth: [.10, .008, .20], pat: .9,
    key: [1.5, 1.3, 1.2], sky: [.55, .45, .75], rim: [.9, .4, 1.2], centre: [1.3, .5, 1.0], gloss: 1.2, tilt: .45, turn: 0 },
  { at: pot(24), kind: 'things', set: [1, 1, 10, 1], vec: [6, 3], pole: t => wob(t, .4, .33, .18), speed: () => .42, cell: [.98, 0, .1, 0], floor: 'wallpaper', cloth: [.0, .22, .27], pat: .8,
    key: [1.35, 1.2, 1.0], sky: [.5, .62, .75], rim: [.4, .9, 1.1], centre: [1.2, .85, .5], gloss: 1, tilt: .42, turn: .5 },
  { at: pot(25), kind: 'things', set: [2, 2, 2, 2], vec: [9, 3], pole: t => wob(t, .4, .33, .24), speed: () => .55, cell: [.98, 0, .12, 0], floor: 'wallpaper', cloth: [.02, .035, .24], pat: .9,
    key: [1.4, 1.2, .9], sky: [.5, .5, .8], rim: [.4, .5, 1.3], centre: [.5, .7, 1.4], gloss: 1.1, tilt: .4, turn: 0 },
  { at: pot(26), kind: 'things', set: [3, 3, 3, 3], vec: [4, 4], pole: t => wob(t, .3, .23, .14), speed: () => .28, cell: [1.06, 0, .05, 0], floor: 'wallpaper', cloth: [.02, .24, .25], pat: .8,
    key: [2.1, 1.75, 1.35], sky: [.62, .55, .72], rim: [1.0, .6, .4], centre: [1.2, .6, .4], gloss: .3, tilt: .35, turn: .15 },
  { at: pot(27), kind: 'droste', pole: () => [0, 0], speed: () => .5, tint: [1, 1, 1] },
  { at: pot(29), kind: 'things', set: [4, 4, 9, 4], vec: [8, 4], pole: t => wob(t, .4, .3, .2), speed: () => .45, cell: [1.06, 0, .0, 0], floor: 'wallpaper', cloth: [.50, .17, .008], pat: .8,
    key: [1.6, 1.35, .85], sky: [.75, .62, .35], rim: [1.2, .7, .1], centre: [1.6, 1.05, .3], gloss: .9, tilt: .5, turn: .9, tints: [1.10, 1.05, .55, 1.15, .98, .42] },
  { at: pot(30), kind: 'things', set: [5, 5, 5, 5], vec: [12, 4], pole: () => [-.8, .1], far: () => two(.9, -.2), speed: () => .42, cell: [1.0, 0, .3, 0], floor: 'wallpaper', cloth: [.008, .085, .02], pat: .8,
    key: [1.5, 1.5, .95], sky: [.45, .65, .45], rim: [.4, 1.2, .3], centre: [.7, 1.4, .3], gloss: .9, tilt: .5, turn: .4, tints: [.9, 1.1, .8, .75, 1.0, .6] },
  { at: pot(31), kind: 'things', set: [6, 6, 6, 6], part: 1, vec: [6, 3], pole: t => wob(t, .3, .23, .16), speed: () => .34, cell: [.92, 0, 0, 0], floor: 'carpet', cloth: [1.15, .85, .62], pat: 1,
    key: [1.6, 1.25, .85], sky: [.6, .48, .38], rim: [1.0, .5, .15], centre: [1.3, .6, .15], gloss: .4, tilt: .45, turn: 0, floorN: 3 },
  { at: pot(32), kind: 'balls', vec: [6, 3], pole: t => wob(t, .3, .23, .16), speed: () => .22, looks: [6], floor: 'wallpaper', glass: 1, lace: .8,
    cloth: [.006, .03, .26], pat: .3, key: [.8, .95, 1.3], sky: [.4, .55, 1.1], rim: [.2, .5, 1.3], centre: [.35, .75, 1.7], pano: 3.4, canopy: .35, slope: .6, lift: .7 },
  { at: pot(33), kind: 'things', set: [7, 7, 7, 7], part: 2, vec: [5, 3], pole: t => wob(t, .3, .23, .12), speed: () => .24, cell: [1.0, 0, .10, 0], floor: 'wallpaper', cloth: [.55, .04, .12], pat: .6,
    key: [1.45, 1.2, 1.2], sky: [.7, .5, .6], rim: [1.2, .4, .7], centre: [1.6, .6, .9], gloss: 1.4, tilt: .35, turn: 0 },
  { at: pot(34), kind: 'black', pole: () => [0, 0], speed: () => 0 },
  { at: ROAR, kind: 'things', mix: 3, set: [0, 1, 2, 3], fold: 6, vec: [10, 5], pole: t => [.95 * Math.min(1, Math.max(0, (t - ROAR - .9) / 2.6)) ** 2, .12 * Math.sin(t)], speed: () => 1.25, cell: [1.02, 0, .5, 0], floor: 'wallpaper', cloth: [.75, .30, .03], pat: 1,
    key: [1.5, 1.25, .95], sky: [.6, .5, .6], rim: [1.3, .7, .3], centre: [1.2, .8, .38], gloss: 1.2, tilt: .5, turn: 1.6 },
  { at: ROAR + 4.6, kind: 'balls', vec: [14, 7], pole: t => [-.95 * Math.cos(t * .5), .5 * Math.sin(t * .5)], far: t => two(.95 * Math.cos(t * .5), -.5 * Math.sin(t * .5)), speed: () => 1.1, looks: [2, 4], floor: 'carpet',
    cloth: [.9, .45, .20], pat: 1, key: [1.8, 1.5, 1.2], sky: [.7, .6, .8], rim: [1.4, .7, .3], centre: [2.4, 1.6, .9], pano: 3, canopy: 1.2, slope: .8, lift: 1.8 },
  { at: ROAR + 9, kind: 'things', mix: 3, set: [0, 1, 2, 3], fold: 8, vec: [12, 6], pole: () => [0, 0], far: t => two(1.15 + .2 * Math.sin(t * 1.3), .16), speed: () => 1.9, cell: [1.02, 0, .6, 0], floor: 'wallpaper', cloth: [.5, .05, .35], pat: 1,
    key: [1.6, 1.3, 1.0], sky: [.65, .5, .65], rim: [1.5, .6, .9], centre: [1.5, 1.0, .65], gloss: 1.2, tilt: .5, turn: 2 },
];
export const END = SWITCH;
