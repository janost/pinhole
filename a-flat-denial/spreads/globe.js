// In conclusion, the world is flat.
import { rng, range, rect, ellipse, stroke, cloud, path, ring, rrect } from '../paper.js';
import { mul } from '../fold.js';
import { ground, say, combOn, ball, strip } from './common.js';
import { sheep, elephant, cottage, tree, pine, tower, gull } from './cast.js';

export default function globe(rig) {
  const r = rng(23), H0 = 5.35, v0 = 1.2, Rr = 4.05;
  ground(rig, '#bfe9ff dots #ffffff 1.2');
  rig.comb({ ...ball(Rr, { a: '#1f78e6', b: '#3fb757', mode: 1, leaves: 84, cells: 30, trans: .75, glow: .07 }), y: H0, v: v0, spin: g => -g.t * .16 });
  // Weather and traffic, on rings that swing out as the book opens
  const band = rig.vane(H0, v0, 74, 'A').pivot(0, 0, g => g.t * .1);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + r() * .3; band.pivot(Math.cos(a) * (Rr + .42), Math.sin(a) * (Rr + .42), a - Math.PI / 2, (r() - .5) * .8).add(cloud(rng(i + 5), r.r(1.3, 2.3), r.r(.5, .8), 5), '#ffffff', { y: -.1 }); }
  const moonP = rig.vane(H0, v0, -70, 'A'); moonP.add(ring(5.02, 4.96, 90), '#ffcf5c foil.8'); const mo = moonP.pivot(0, 0, g => -g.t * .24 + 2.4); combOn(rig, mo, 5, 0, ball(.62, { a: '#fff6da', b: '#e6d6ae', mode: 3, glow: .25, leaves: 28, cells: 10 }));
  const plane = rig.vane(H0, v0, 60, 'M').pivot(0, 0, g => -g.t * .3), pl = plane.pivot(0, 4.62, 0); pl.add(path('M-.75 0C-.6 .16 .5 .2 .78 .02C.5 -.14 -.6 -.12 -.75 0Z'), '#ff5a4a'); pl.add(path('M-.72 .02L-.92 .42L-.68 .42L-.45 .08Z'), '#ffffff', { z: -1 }); pl.add(path('M-.1 .02L-.42 -.5L-.18 -.5L.26 .02Z'), '#ffffff', { z: 1 }); pl.add(rect(-2.6, -.02, -.8, .02), '#ffffff', { z: -1 });

  // Stand
  { const p = rig.vfold(v0 - .1, 84); p.add(path('M-1.9 0L1.9 0C1.6 .5 .7 .5 .45 1.25L-.45 1.25C-.7 .5 -1.6 .5 -1.9 0Z'), '#ffcf5c foil.8'); }
  // Everybody who was in the book has come to have a look
  const a = rig.vfold(3.9, 80), b = rig.vfold(-.6, 80), c = rig.vfold(-1.75, 80), d = rig.vfold(-2.9, 80);
  a.add(range(-9.7, 9.7, x => 1.7 + .5 * Math.sin(x * .9 + 1) + .25 * Math.abs(x) * .4, 100), '#8d7bd8'); for (const [x, h] of [[-8.9, 4.6], [-7.7, 5.6], [-6.4, 4.3], [6.3, 4.4], [7.5, 5.8], [8.9, 4.9]]) { a.add(path('M-1.5 0L0 1L1.5 0Z'), '#a996ea', { x, kx: 1.15, ky: h, z: 1 }); a.add(path('M-.42 .72L-.2 .78L0 .7L.2 .78L.42 .72L0 1Z'), '#ffffff', { x, kx: 1.15, ky: h, z: 2 }); }
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) pine(b, s * r.r(4.6, 9.4), 0, r.r(1.4, 2.8), r.pick(['#1f7a55', '#2b9464', '#176348']), i % 3);
  for (const [x, w, h, m] of [[-9, 1, 3.4, '#6a2f8c'], [-7.9, .9, 4.1, '#d43f77'], [7.7, .95, 4.3, '#2659b8'], [8.8, 1, 3.5, '#1f7f9c']]) tower(b, x, 0, w, h, m, 3);
  elephant(c, -6.4, 0, 1.35, 1, '#8a86b8', '#a5a1d0', 1); elephant(c, 6.2, 0, 1.5, -1, '#9a94cf', '#b9b4e6', 1);
  // an arm waves from the left, a turtle and a man in a boat look up from the right
  { const f = c.l.slide(() => [-3.5, -.1], .1); const bend = (t, g) => .1 + 1.5 * t ** 2 + .12 * Math.sin(g.t * 1.6 - t * 4); const s0 = rig.panel(p => { const o = c.l.rise; p.O = f.O; p.U = f.N; p.V = f.V; p.N = mul(f.U, -1); const w = Math.PI / 2 - .95 * o, U = p.U, N = p.N; p.U = [0, 1, 2].map(i => U[i] * Math.cos(w) + N[i] * Math.sin(w)); p.N = [0, 1, 2].map(i => N[i] * Math.cos(w) - U[i] * Math.sin(w)); p.k = bend(.05, rig) * o; });
    strip(rig, s0, { n: 8, len: .5, width: t => .72 * (1 - t) ** .8 + .06, curl: (t, g) => bend(t, g) * c.l.rise, draw: (p, s, i, sub) => { p.add(s, '#f2452e dots #ff6a4a .3', { sub, z: -1 }); p.add(s, '#ffb79a', { sub, kx: .7 }); } }); }
  { const t = c.r.pivot(3.6, .05, g => .05 * Math.sin(g.t), .1); t.add(path('M-1.05 .3C-.8 1.35 .8 1.35 1.05 .3Z'), '#2fae74 scales #ffc64d .45', { z: 1 }); t.add(rrect(-1.12, .18, 1.12, .36, .08), '#e8a23c', { z: 2 }); t.add(path('M-1 .3C-1.3 .5 -1.6 .9 -1.5 1.2C-1.35 1.45 -1.0 1.35 -.95 1.05C-.92 .8 -.8 .6 -.7 .4Z'), '#54cf94'); t.add(ellipse(.07), '#1b1230', { x: -1.27, y: 1.18, z: 1 }); for (const x of [-.65, .6]) t.add(rrect(-.17, -.1, .17, .28, .1), '#3fbf83', { x }); }
  d.add(range(-9.7, 9.7, x => .42 + .12 * Math.sin(x * 1.7), 100), '#7cc152 hatch #6fb546 .3');
  [[-8.4, 1], [-7.1, 1], [-4.7, 1], [4.9, -1], [6.4, -1], [8.2, -1]].forEach(([x, f], i) => { const s = d.on(x).pivot(x, .36, g => .06 * Math.sin(g.t * 1.4 + i * 1.7), .1); sheep(s, 0, 0, .95, f); });
  cottage(d, -5.9, .3, .85, .62, '#fff3df', '#e8503a bricks #d5402c .2'); cottage(d, 7.3, .3, .85, .62, '#ffe1d6', '#ef6a3c bricks #dd5528 .2'); tree(d, -9.1, .3, 1.5, '#ff8a5c'); tree(d, -3.3, .3, 1.2, '#ffc23d'); tree(d, 3.6, .3, 1.35, '#f2607d'); tree(d, 9.2, .3, 1.3, '#ffc23d');
  // The reader has stood up. So has the cat.
  { const m = d.l.slide(g => [-1.55, .3 + .02 * Math.sin(g.t)], .12); m.add(rect(-.2, 0, -.04, .62), '#2d3f77'); m.add(rect(.04, 0, .2, .62), '#2d3f77'); m.add(path('M-.34 .55C-.36 1.1 -.3 1.3 0 1.34C.3 1.3 .36 1.1 .34 .55Z'), '#ffc21f stripes #f0ab10 .12', { z: 1 }); m.add(ellipse(.2, .24), '#2a1a2c', { y: 1.56, z: 1 }); const k = d.l.slide(() => [-.72, .34], .12); k.add(path('M-.16 0L.16 0C.18 .2 .14 .3 .08 .36L.1 .52L.03 .47L-.06 .47L-.12 .52L-.1 .36C-.15 .3 -.18 .2 -.16 0Z'), '#17131a'); k.pivot(.14, .02, g => -.8 + .3 * Math.sin(g.t * 1.6)).add(stroke([[0, 0], [.05, .2], [0, .4]], .055), '#17131a'); }
  // Bunting, balloons and birds
  for (let i = 0; i < 6; i++) { const x = [-8.3, -7, -5.8, 5.9, 7.2, 8.5][i], q = b.on(x).slide(g => [x + .5 * Math.sin(g.t * .33 + i), 6.4 + (i * 5 % 3) * .8 + .2 * Math.sin(g.t * .9 + i)], .4); if (i % 3 === 1) { combOn(rig, q, 0, .9, { len: 1.9, leaves: 30, cells: 12, a: i < 3 ? '#e8322f' : '#1f58c9', b: i < 3 ? '#fff3df' : '#ffd23d', mode: 2, glow: .06, prof: t => .82 * (t < .42 ? .16 + .84 * Math.sin(t / .42 * Math.PI / 2) ** .9 : Math.sqrt(Math.max(0, 1 - ((t - .42) / .58) ** 2))) }); q.add(path('M-.2 0L.2 0L.15 -.3L-.15 -.3Z'), '#b5652f', { y: -.35 }); for (const s of [-1, 1]) q.add(rect(-.012, -.4, .012, 0), '#5a3622', { x: s * .13 }); } else gull(q, i, .8); }

  say(rig, ['In conclusion,', 'the world is flat.'], '#12305e');
}
