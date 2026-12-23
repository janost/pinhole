// You are flat as well. Nobody likes to mention it.
import { rng, range, rect, ellipse, stroke, path, ring, star, rrect, shape, leaf } from '../paper.js';
import { add } from '../fold.js';
import { ground, say, combOn } from './common.js';

// Where the book lies in the paper reader's room: height of the table, how far back, and how small.
export const TABLE = { y: 2.6, v: 1.85, s: .19 };

export default function you(rig) {
  const r = rng(3);
  ground(rig, '#c98a4b grain #b87a3d 1.3 ang1.5708');
  const green = '#0f7466', room = rig.vfold(4.9, 83), Hh = 9.6;
  room.add(rect(-9.2, 0, 9.2, Hh), `${green} dots #16897a .8`, { sub: 2.5 }); room.add(rect(-9.2, 0, 9.2, 2.3), '#0b5a50 stripes #0e6459 .5', { z: 1 }); room.add(rect(-9.2, 2.25, 9.2, 2.45), '#f3c25a', { z: 2 }); room.add(rect(-9.2, 0, 9.2, .4), '#f3c25a', { z: 2 }); room.add(rect(-9.2, Hh - .28, 9.2, Hh), '#f3c25a', { z: 1 });
  // Window, with weather
  { const w = room.r, x = 5.1, y = 4.3; w.add(rect(-1.75, 0, 1.75, 4), '#10184a', { x, y, z: .9 }); w.add(range(-1.7, 1.7, x => .9 + .35 * Math.sin(x * 2.1 + 1), 40), '#1b2a74', { x, y, z: 1.6 }); w.add(range(-1.7, 1.7, x => .5 + .25 * Math.sin(x * 2.7 + 3), 40), '#101a52', { x, y, z: 2.3 }); w.add(ellipse(.5), '#fff2c4 emi1.1', { x: x + .6, y: y + 2.9, z: 1.5 }); for (let i = 0; i < 16; i++) w.add(star(4, .08, .03), '#fff2c4 emi1.6', { x: x + r.r(-1.5, 1.5), y: y + r.r(1.5, 3.8), z: 1.5 }); for (const s of [-.9, .3]) w.add(rect(0, 0, .16, .13), '#ffd45e emi2', { x: x + s, y: y + .72, z: 2.8 });
    const fr = '#fff6e2'; w.add(shape([[-1.95, -.2], [1.95, -.2], [1.95, 4.2], [-1.95, 4.2]], [[-1.65, .1], [-1.65, 1.9], [-.08, 1.9], [-.08, .1]], [[.08, .1], [.08, 1.9], [1.65, 1.9], [1.65, .1]], [[-1.65, 2.06], [-1.65, 3.9], [-.08, 3.9], [-.08, 2.06]], [[.08, 2.06], [.08, 3.9], [1.65, 3.9], [1.65, 2.06]]), fr, { x, y, z: 3.4 }); w.add(rect(-2.2, -.42, 2.2, -.14), fr, { x, y, z: 4.6 });
    for (const s of [-1, 1]) { const c = w.slide(g => [x + s * 2.0, y + 4.5], .42); for (let i = 0; i < 3; i++) c.add(path('M-.36 0C-.4 -1.6 -.2 -3.2 -.42 -5.1L.32 -5.1C.42 -3.4 .28 -1.6 .34 0Z'), i % 2 ? '#e8447a' : '#ff6a94', { x: s * (i - 1) * .42, z: i % 2 }); } w.add(rect(-2.9, 4.42, 2.9, 4.54), '#f3c25a', { x, y, z: 9 }); }
  // Pictures of the earlier evidence
  const frame = (x, y, w, h, back, draw) => { const p = room.on(x).pivot(x, y, 0, .12); p.add(rrect(-w / 2 - .16, -h / 2 - .16, w / 2 + .16, h / 2 + .16, .06), '#f3c25a'); p.add(rect(-w / 2, -h / 2, w / 2, h / 2), back, { z: 1 }); draw(p); };
  frame(-7.4, 6.6, 2, 2.4, '#ff9db4', p => { p.add(path('M-1 -.5L-.4 .5L0 0L.45 .75L1 -.4L1 -1.2L-1 -1.2Z'), '#8d7bd8', { z: 2 }); p.add(rect(-1, -1.2, 1, -.55), '#4fa64a', { z: 3 }); p.add(ellipse(.27), '#ffb02e', { x: -.5, y: .75, z: 2 }); });
  frame(-4.7, 7.4, 1.9, 1.9, '#8fe0cd', p => { p.add(path('M-.42 -.4C-.6 .8 .6 .8 .42 -.4C.7 -.5 .8 -.2 .75 0C.95 -.3 .8 -.75 .3 -.7L-.3 -.7C-.8 -.75 -.95 -.3 -.75 0C-.8 -.2 -.7 -.5 -.42 -.4Z'), '#f2452e', { z: 2 }); for (const s of [-1, 1]) p.add(ellipse(.1), '#fff', { x: s * .17, y: -.05, z: 3 }); p.add(rect(-.95, -.95, .95, -.6), '#1454a8', { z: 3 }); });
  frame(-4.75, 4.75, 2.1, 1.7, '#b7a4ff', p => { p.add(path('M-.75 -.3C-.6 .5 .6 .5 .75 -.3Z'), '#2bab70', { z: 2 }); p.add(ellipse(.2, .17), '#54cf94', { x: .88, y: -.22, z: 2 }); for (const s of [-.5, .45]) p.add(ellipse(.2, .1), '#1f8f5f', { x: s, y: -.38, z: 2 }); p.add(ellipse(.42, .09), '#2f8fe6', { y: .5, z: 2 }); });
  // The clock is right
  { const c = room.l.slide(() => [-1.75, 7.2], .12); c.add(ellipse(.98), '#f3c25a'); c.add(ellipse(.84), '#fff6e2', { z: 1 }); for (let i = 0; i < 12; i++) c.add(rect(-.025, .62, .025, .76), '#17131a', { r: i / 12 * Math.PI * 2, z: 2 }); const now = () => { const d = new Date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(); }; c.pivot(0, 0, () => -now() / 43200 * Math.PI * 2, .13).add(rect(-.045, -.1, .045, .42), '#17131a'); c.pivot(0, 0, () => -now() / 3600 * Math.PI * 2, .2).add(rect(-.032, -.12, .032, .66), '#17131a'); c.pivot(0, 0, () => -(now() % 60) / 60 * Math.PI * 2, .27).add(rect(-.014, -.2, .014, .7), '#e4322b').add(ellipse(.06), '#e4322b', { z: 1 }); }
  // Shelf, with a cat on it
  { const s = room.r, x = 1.5, y = 5.2; for (const yy of [0]) { s.add(rect(-1.3, -.14, 1.3, 0), '#f3c25a', { x, y: y + yy, z: 6 }); let bx = -1.2; let i = 0; while (bx < .1) { const w = r.r(.14, .26), h = r.r(.75, 1.2); s.add(rect(0, 0, w, h), ['#e4322b', '#ffc21f', '#2f6fe0', '#ff8ab0', '#fff6e2'][i++ % 5], { x: x + bx, y: y + yy, z: 3 + i % 2 }); bx += w + .02; } }
    const c = s.slide(() => [x + .72, y], .3); c.add(path('M-.34 0L.34 0C.4 .4 .3 .62 .16 .74L.2 1.06L.08 .97L-.12 .97L-.24 1.06L-.2 .74C-.32 .6 -.4 .35 -.34 0Z'), '#17131a'); for (const q of [-.1, .06]) c.add(ellipse(.04), '#ffe65c emi1.5', { x: q, y: .86, z: 1 }); c.pivot(.3, .04, g => 2.6 + .25 * Math.sin(g.t * 1.4)).add(stroke([[0, 0], [.1, .4], [.02, .8]], t => .12 - .05 * t), '#17131a'); }

  // Table: a second storey, parallel to the page, so the small book on it opens when the big one does.
  const t = rig.deck(TABLE.y, TABLE.v); t.add(rrect(-6.6, -2.95, 6.6, 1.85, .3), '#ff9d3f grain #f58f30 1.2', { z: -1 });
  for (const x of [-6.2, 6.2]) for (const v of [-1, 3.3]) { const f = rig.fin(x, v); f.add(rect(-.2, 0, .2, TABLE.y - .06), '#d9772a'); }
  const front = rig.vfold(TABLE.v - 3.1, 86); front.add(rect(-6.5, TABLE.y - .62, 6.5, TABLE.y - .08), '#e88430 grain #d9772a .8');
  // On it: a lamp, a cup, a pencil, an apple
  { const p = rig.vfold(TABLE.v + 1.15, 82), y = TABLE.y; const L = p.l; L.add(path('M-.75 0L.75 0L.62 .16L-.62 .16Z'), '#f3c25a', { x: -4.9, y, z: 1 }); L.add(rect(-.06, .1, .06, 2.1), '#f3c25a', { x: -4.9, y, z: 1 });
    combOn(rig, L, -4.9, y + 2.75, { len: 1.7, leaves: 40, cells: 10, a: '#ffb7c9', b: '#ff7fa6', mode: 4, glow: 1.1, prof: k => 1.35 - .72 * k });
    rig.light(l => { l.p = L.at(-4.9, y + 2.2, 1.2 * rig.open); const k = rig.open ** 3; l.c = [.95 * k, .58 * k, .33 * k]; l.r = 3.6; });
    const c = p.r.slide(() => [4.7, y], .3); c.add(path('M-.42 .8L.42 .8L.34 .06C.3 0 -.3 0 -.34 .06Z'), '#2f6fe0 stripes #fff6e2 .22'); c.add(ring(.24, .14, 20), '#2f6fe0', { x: .5, y: .44, z: -1 });
    for (let i = 0; i < 3; i++) { const s = c.pivot(-.2 + i * .2, .85, g => .25 * Math.sin(g.t * 1.2 + i * 2)); s.add(stroke([[0, 0], [.09, .25], [-.06, .55], [.05, .9]], u => .07 * (1 - u * .6)), '#eafff8'); } }
  t.add(path('M0 -.07L1.5 -.07L1.75 0L1.5 .07L0 .07Z'), '#ffc21f', { x: 2.55, y: -1.55, r: .5, z: 1.2 });
  t.add(rrect(-.75, -.95, .75, .95, .05), '#fff6e2 stripes #cfe0f2 .28 ang1.5708', { x: -3.4, y: -1.0, r: .28, z: 1 });

  // The reader, seen from behind, which is how you see everybody but yourself.
  const me0 = rig.vfold(-2.15, 84), me = { add: (q, m, o = {}) => me0.add(q, m, { ...o, y: (o.y || 0) - .42 }) }, jumper = '#ffc21f', rib = '#ffc21f stripes #f0ab10 .24', hair = '#2a1a2c';
  me.add(path('M-2.55 .42C-2.6 1.1 -2.3 1.9 -1.5 2.15C-.9 2.32 -.5 2.42 -.42 2.75L.42 2.75C.5 2.42 .9 2.32 1.5 2.15C2.3 1.9 2.6 1.1 2.55 .42Z', 14), rib, { z: 0 });
  me.add(path('M-.72 2.35C-.4 2.2 .4 2.2 .72 2.35L.6 2.72C.3 2.58 -.3 2.58 -.6 2.72Z'), '#f0ab10', { z: 1.2 });
  me.add(rect(-.34, 2.3, .34, 2.95), '#f2b48c', { z: -1 });
  for (const s of [-1, 1]) me.add(ellipse(.17, .24), '#f2b48c', { x: s * .8, y: 3.28, z: .6 });
  me.add(path('M-.78 3.3C-.95 4.5 .95 4.5 .78 3.3C.76 2.9 .5 2.66 .3 2.7C.1 2.6 -.1 2.6 -.3 2.7C-.5 2.66 -.76 2.9 -.78 3.3Z', 14), hair, { z: 1.8 });
  for (let i = 0; i < 9; i++) { const x = -.6 + i * .15; me.add(stroke([[x * .3, 4.08], [x * .95, 3.6], [x, 2.86]], u => .05 * (1 - u * .4)), i % 2 ? '#4a2f4c' : '#3a2440', { z: 2.8 }); }
  me.add(path('M-.12 4.08C-.3 4.5 .1 4.62 .28 4.44C.16 4.42 .1 4.3 .12 4.08Z'), hair, { z: 1 });
  // Forearms rest on the table, either side of the book.
  for (const s of [-1, 1]) { const a = t.on(s); a.add(path('M1.2 -2.8C2 -2.5 2.55 -2.2 2.62 -1.7C2.6 -1 2.35 -.5 2.12 -.05L1.62 -.2C1.7 -.8 1.72 -1.3 1.3 -1.75Z'), rib, { kx: s, z: 1.4 }); a.add(path('M1.6 -.24C1.55 .1 1.5 .42 1.62 .62C1.7 .72 1.8 .66 1.82 .5C1.86 .72 2 .74 2.06 .52C2.14 .66 2.26 .6 2.26 .4C2.28 .2 2.24 .05 2.16 -.06Z'), '#f2b48c', { kx: s, z: 1.1 }); }
  // A rug, and a plant in the corner
  rig.page.add(ellipse(7.4, 2.1), '#e4322b rings #ff6a4d .8', { y: -1.6, z: 1 });
  { const p = rig.vfold(3.4, 80).r, x = 8.5; p.add(path('M-.62 1.15L.62 1.15L.46 0L-.46 0Z'), '#ff7a4d', { x, z: 1 }); for (let i = 0; i < 9; i++) p.pivot(x, 1.05, g => (i - 4) * .27 + .04 * Math.sin(g.t * .9 + i), .02 + (i % 3) * .05).add(leaf(2.7 - Math.abs(i - 4) * .22, .3), i % 2 ? '#46c786 veins #2bab70 .5' : '#2bab70 veins #1f8f5f .5'); }

  say(rig, ['You are flat as well.', 'Nobody likes to mention it.'], '#3a1c12');
}
