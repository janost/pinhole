// Light and colour for each part, and the way from one to the next.
import { colour } from './render.js';
import { mix, norm } from './gl.js';
const c = (...h) => h.map(colour);
const studio = {
  sun: norm([-.74, .55, .36]), key: [1.95, 1.76, 1.5], up: [.04, .05, .075], down: [.03, .022, .018], rim: [.06, .085, .13], blood: [1, .25, .12], fog: [0, 0, 0], fogK: 0, box: [.7, .93, .45, 0], detail: 1, gloss: 1, flow: 1,
  sky: c('#20242f', '#272c39', '#1c2029', '#2a303e', '#1e222c', '#242935'), high: colour('#191c24'), low: colour('#30353f'), bands: .5, rate: .9, drift: .12, bandFade: 1, waveSpeed: .8, sunC: [0, 0, 0], halo: [.36, .62, 2.6, 5], trip: 0, bloom: .10, knee: 1, vignette: .7, ao: 1, exposure: 1, sat: 1, shade: 1, lift: 0, ink: 1, pool: [-.55, .72, 1],
  soil: c('#1fae9b', '#14808f', '#ff7a5a', '#ffb24a'),
};
const poster = { ...studio, pool: [-1, 0, 0], key: [1.42, 1.34, 1.2], up: [.16, .17, .26], down: [.13, .08, .12], rim: [.16, .14, .3], box: [.9, .93, .5, 0], sky: c('#ff4a6b', '#ffa31f', '#fff3cf', '#16b7a4', '#2a2aa8', '#ff8ac6'), high: colour('#2a2aa8'), low: colour('#5a2b9a'), gloss: .7, bands: 1, rate: 1.25, drift: .42, bandFade: .02, waveSpeed: 1.15, halo: [.5, .6, 0, 3], trip: .8, bloom: .14, vignette: .28, exposure: 1.18, sat: 1.08 };
const first = { ...studio, sky: c('#2b2a3a', '#4a3040', '#2a3045', '#5a3a48', '#26324a', '#40304a'), bands: .8, rate: 1.1, drift: .3, trip: .25, vignette: .55 };
const deep = { ...poster, sky: c('#2a2aa8', '#ff4a6b', '#ffa31f', '#16b7a4', '#7b3ff2', '#ff8ac6'), rate: 1.5, drift: .5, waveSpeed: 1.5, trip: 1.2, aoR: .10 };
const garden = {
  ...poster, gloss: .5, lift: .22, sun: norm([-.72, .52, .05]), key: [1.9, 1.5, 1.05], up: [.20, .19, .42], down: [.22, .10, .12], rim: [.26, .12, .14], blood: [1.2, .34, .14], fog: [.95, .40, .26], fogK: .0026, box: [1, .95, .3, 0], detail: .6, sky: c('#ffb62e', '#ff8526', '#ff5148', '#e8387f', '#8534dc', '#3230b8'), high: colour('#2f2fb4'), low: colour('#ff9d62'), bands: 1, rate: 2.2, drift: .3, bandFade: .06, waveSpeed: .75,
  sunC: [.5, .28, .1], halo: [.5, .4, 0, 3], trip: .9, vignette: .3, exposure: 1.08, aoR: .05,
};
const tube = { ...garden, ink: .5, soil: c('#35209a', '#6a27c4', '#d92f80', '#ff5148'), sun: norm([-.3, .85, -.3]), key: [1.7, 1.5, 1.2], up: [.34, .28, .5], fog: [.55, .10, .32], fogK: .007, shade: .7, sky: c('#ffe9a8', '#ffb62e', '#ff6f38', '#ff4a78', '#b23be0', '#4a35d0'), rate: 1.8, drift: .6, waveSpeed: 1.2, trip: 1.3 };
const wheel = { ...poster, gloss: .5, lift: .05, ink: .16, sun: norm([-.68, .60, .42]), key: [2.05, 1.82, 1.5], up: [.10, .08, .20], down: [.06, .03, .08], rim: [.08, .06, .18], sky: c('#1a1250', '#2a1a7a', '#5a1f8a', '#a32a86', '#5a1f8a', '#2a1a7a'), high: colour('#120d3c'), low: colour('#1c1250'), rate: 2, drift: .5, trip: 1.3, bloom: .14, vignette: .45, exposure: 1.05, aoR: .06 };
const cheer = { ...wheel, sky: c('#ff4a6b', '#ffa31f', '#ffe9a8', '#16b7a4', '#3a35d0', '#e8387f'), rate: 1.6, drift: 1.1, waveSpeed: 1.8, lift: .22, ink: .3 };
const last = { ...studio, bands: .4, vignette: .8 };
const met = { ...studio, pool: [-1.5, 0, 0], key: [1.75, 1.38, 1.02], up: [.10, .075, .07], down: [.07, .035, .02], rim: [.30, .15, .08], sky: c('#4a2030', '#7a3034', '#b04a34', '#dc7a3c', '#b04a34', '#7a3034'), high: colour('#2c1424'), low: colour('#5a2830'), bands: 1, rate: 1.2, drift: .2, bandFade: .12, waveSpeed: .55, bloom: .26, vignette: .6 };
export const LOOKS = { studio, first, poster, deep, garden, tube, wheel, cheer, last, met };
const at = (a, b, t) => typeof a === 'number' ? mix(a, b, t) : a.map((x, i) => at(x, b[i], t));
export function between(a, b, t) { if (t <= 0) return { ...a }; if (t >= 1) return { ...b }; const o = {}; for (const k in b) o[k] = a[k] === undefined ? b[k] : at(a[k], b[k], t); return o; }
