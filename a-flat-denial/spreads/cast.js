// Creatures and houses that turn up more than once, as plain cut-outs glued to any panel.
import { rng, rect, ellipse, cloud, path, leaf, fir, facade } from '../paper.js';

export const sheep = (p, x, y, k = 1, f = 1, z = 1) => { for (const l of [-.22, .2]) p.add(rect(-.03, 0, .03, .3), '#2a2230', { x: x + l * k, y, k, z }); p.add(cloud(rng(9), .85, .55, 5), '#fffaf2', { x, y: y + .22 * k, k, z: z + 1 }); p.add(ellipse(.13, .17), '#2a2230', { x: x + .42 * f * k, y: y + .52 * k, k, z: z + 2 }); };

// Side view, facing right, one unit is about its height. The ear is its own piece.
export const ELEPHANT = path('M-1 0L-.62 0L-.6 .5C-.4 .46 -.1 .46 .1 .5L.12 0L.5 0L.52 .62C.62 .72 .72 .78 .8 .76C.86 .5 .8 .3 .84 .12C.9 -.06 1.18 -.06 1.24 .14L1.12 .2C1.08 .1 1.0 .12 .99 .22C.98 .5 1.1 .8 1.02 1.12C.98 1.42 .72 1.58 .42 1.5C.1 1.62 -.4 1.64 -.72 1.46C-1.02 1.3 -1.1 .9 -1.02 .5Z', 8);
export const elephant = (p, x, y, k, f, mat = '#8a86b8', ear = '#a5a1d0', z = 0) => { p.add(ELEPHANT, mat, { x, y, kx: k * f, ky: k, z }); p.add(path('M0 .42C.3 .5 .42 .2 .34 -.1C.26 -.36 .02 -.4 -.1 -.2C-.2 0 -.16 .3 0 .42Z'), ear, { x: x + .36 * k * f, y: y + 1.05 * k, kx: k * f, ky: k, z: z + 1.2 }); p.add(ellipse(.05), '#1c1636', { x: x + .82 * k * f, y: y + 1.16 * k, k, z: z + 1 }); p.add(path('M0 0C.12 -.06 .3 -.02 .36 .14C.24 .08 .1 .1 0 .1Z'), '#fff7e6', { x: x + .86 * k * f, y: y + .78 * k, kx: k * f, ky: k, z: z + 1 }); };

export const cottage = (p, x, y, w, h, wall, roof, z = 1) => { p.add(rect(-w / 2, 0, w / 2, h), wall, { x, y, z }); p.add(path(`M${-w * .62} 0L${w * .62} 0L${w * .34} ${h * .55}L${-w * .34} ${h * .55}Z`), roof, { x, y: y + h * .95, z: z + 1 }); p.add(rect(-w * .1, 0, w * .1, h * .5), '#7a2e3a', { x, y, z: z + 1 }); for (const s of [-1, 1]) p.add(rect(-w * .09, 0, w * .09, h * .26), '#2d3f77', { x: x + s * w * .3, y: y + h * .45, z: z + 1 }); };

export const tree = (p, x, y, h, mat, z = 1) => { p.add(rect(-.04 * h, 0, .04 * h, h * .6), '#6b3f2a', { x, y, z }); p.add(leaf(h * .8, h * .36, 12), mat, { x, y: y + h * .25, z: z + 1 }); };
export const pine = (p, x, y, h, mat, z = 1) => p.add(fir(h, h * .5, 4), mat, { x, y, z });
export const tower = (p, x, y, w, h, wall, z = 1, lit = '#ffd45e emi1.3') => { p.add(rect(-w / 2, 0, w / 2, h - .02), lit, { x, y, z }); p.add(facade(w, h, Math.max(2, w / .3 | 0), Math.max(3, h / .4 | 0), { base: .2, top: .14, side: .06 }), wall, { x, y, z: z + 1 }); };
export const gull = (p, i, k = 1) => { for (const s of [-1, 1]) p.flap(0, 0, -s * Math.PI / 2, g => .35 + .55 * Math.sin(g.t * 4.5 + i * 2)).add(path('M-.09 0C-.1 .3 -.02 .55 .12 .85C.12 .5 .14 .2 .1 0Z'), '#ffffff', { kx: s * k, ky: k }); };
