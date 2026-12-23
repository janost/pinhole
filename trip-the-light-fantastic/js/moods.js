// What the light is like. Each mood is a full set of numbers for the shaders; the evening blends from one to the next.
import { lerp, mix, ramp } from './gl.js';
const night = { hot: [14, 8.6, 3.9], gold: [.42, .24, .09], sky: [.10, .22, .50], dark: [.006, .008, .014], up: [.014, .024, .052], down: [.012, .014, .024], wall: [.03, .105, .21], fog: [.008, .017, .046], heaven: [.1, .16, .4], deep: [.02, .01, .06], tint: [1, 1, 1], beam: [.05, .10, .21], mote: [.5, .42, .34],
  net: .8, glint: .3, far: .026, dim: .82, power: 13, fire: 1.4, trip: 0, wild: 0, sway: 0, trail: 0, long: 1, trailDye: 0, wide: .022, spots: 0, spot: 1, bloom: .1, fringe: .012, expose: 1, wash: 0, glass: 1, gone: 0, top: 0, sea: 0, shine: 1, farther: .55, wake: 0, dyed: 0, near: 1, still: 0 };
const on = (base, change) => ({ ...base, ...change });
const waltz = on(night, { net: 1, power: 10.5, glint: .24, spots: 340, trail: .5, long: 1.2, fire: 2, wake: 1 });
const duet = on(waltz, { trail: .8, long: 2.2, trailDye: .35, trip: .12, wild: .15, power: 10, sky: [.12, .24, .62], up: [.018, .026, .07] });
const fever = on(duet, { glass: 0, trip: .8, wild: .85, sway: .55, trail: .75, trailDye: 1, long: 1.5, fringe: .018, fire: 3, dyed: 1, net: 1.15, power: 9.5, sky: [.35, .12, .75], gold: [.40, .20, .16], up: [.034, .014, .07], down: [.016, .012, .034], fog: [.03, .012, .07], beam: [.13, .05, .24], farther: .7 });
const sea = on(fever, { gone: 1, top: 1, sea: 1, wild: 1, trip: 1, sway: 1, fog: [.055, .024, .105], heaven: [.62, .30, .72], deep: [.014, .008, .06], sky: [.42, .16, .8], gold: [.5, .24, .3], up: [.03, .02, .08], trail: .7, long: 1.9, wide: .035, beam: [0, 0, 0], spots: 0, far: .0085, farther: .85, power: 26, bloom: .12 });
const calm = on(sea, { trip: .5, fog: [.085, .085, .25], heaven: [.55, .72, 1.5], deep: [.008, .02, .09], sky: [.16, .3, .85], trail: 1, long: 3.2 });
const giant = on(calm, { trip: .2, fog: [.27, .13, .13], heaven: [1.75, 1.02, .98], deep: [.05, .022, .05], gold: [.75, .42, .18], sky: [.3, .24, .5], farther: .6, long: 2, trail: .6, bloom: .13, power: 24 });
const dawn = on(night, { hot: [7, 4.6, 2.6], gold: [.5, .42, .34], sky: [1.35, 1.15, 1.05], dark: [.12, .12, .15], up: [.34, .32, .37], down: [.26, .21, .18], wall: [.13, .27, .42], fog: [.17, .18, .25], beam: [.17, .115, .065], mote: [.9, .65, .42], power: 7, net: .4, far: .012, glint: .5, farther: 0, wake: 0, glass: 1, bloom: .1, fire: 2.4, still: .8, spots: 200, spot: 1.1, expose: 1.12, tint: [1.02, 1, .98] });
export const MOODS = { night, waltz, duet, fever, sea, calm, giant, dawn };
/** [bar, mood], in order. */
const EVENING = [[0, night], [5, waltz], [28, waltz], [33, duet], [41, duet], [48, fever], [62, fever], [72, sea], [86, sea], [94, calm], [101, calm], [112, giant], [200, giant]];
export const blend = (a, b, t) => { if (t <= 0) return a; if (t >= 1) return b; const o = {}; for (const k in a) o[k] = typeof a[k] === 'number' ? mix(a[k], b[k], t) : lerp(a[k], b[k], t); return o; };
export function mood(bar) { let i = 0; while (i < EVENING.length - 2 && bar >= EVENING[i + 1][0]) i++; const [x, a] = EVENING[i], [y, b] = EVENING[i + 1]; return blend(a, b, ramp(x, y, bar)); }
