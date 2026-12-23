// The world does not rest on a turtle.
import { rng, rect, ellipse, cloud, path, star, shape } from '../paper.js';
import { add, mul, mad } from '../fold.js';
import { ground, say, combOn, ball, strip } from './common.js';
import { elephant, pine, tower, cottage, sheep } from './cast.js';
import MAP from '../flatmap.js';

export default function turtle(rig) {
  const r = rng(17), v0 = 1.75;
  ground(rig, '#5a43c4 dots #6a53d3 1.1');
  for (let i = 0; i < 46; i++) { const x = r.r(-9.5, 9.5), y = r.r(-3.3, 6.2), s = r.r(.07, .24); rig.page.on(x).add(star([4, 5, 8][i % 3], s, s * .42, r() * 3), ['#ffe27a', '#ffffff', '#ff9ec2'][i % 3], { x: Math.sign(x) * Math.max(.3, Math.abs(x)), y, z: 1 }); }

  const G = ['#1f8f5f', '#2bab70', '#46c786', '#0f6a4c'], up = .85;
  // Plastron and the skirt of the shell
  const plate = rig.deck(up, v0), oval = (a, b, k = 0, n = 48) => shape(Array.from({ length: n * 4 }, (_, i) => { const t = i / (n * 4) * Math.PI * 2, w = 1 + k * Math.abs(Math.sin(t * n / 4)); return [Math.cos(t) * a * w, Math.sin(t) * b * w]; }));
  plate.add(oval(4.35, 4.55, .06), '#c9842f', { z: 0 }); plate.add(oval(4.1, 4.3, .06), '#e8a23c hatch #dc9430 .4', { z: 1 }); plate.add(oval(3.85, 4.1), G[3], { z: 2 });
  rig.comb({ place: 'A', y: up + .1, v: v0, len: 8, leaves: 40, cells: 20, a: '#2fae74', b: '#ffc64d', mode: 6, trans: .7, glow: .04, prof: t => 3.72 * Math.max(0, 1 - Math.abs(2 * t - 1) ** 2.4) ** .5 });

  // Flippers row through the page
  const skin = '#3fbf83 terrazzo #1f8f5f .62', edge = '#157a53', FL = path('M-.75 0C-1.1 1.6 -1.5 3.4 -2.9 5.1C-1.6 5.5 0 4.4 .7 2.7C1.1 1.7 1.05 .8 .8 0Z', 14), BL = path('M-.6 0C-.9 .9 -1.6 1.9 -2.3 2.5C-1.2 2.9 .1 2.4 .6 1.4C.8 .9 .75 .4 .6 0Z', 12);
  for (const s of [-1, 1]) for (const front of [1, 0]) {
    const side = plate.on(s), f = side.flap(s * (front ? 2.7 : 2.8), front ? -2.3 : 3.0, -s * Math.PI / 2 + s * (front ? .22 : -.15), g => g.open * ((front ? .2 : .12) + (front ? .3 : .2) * Math.sin(g.t * 1.1 + (front ? 0 : 1.6))), .1);
    rig.do.push(() => { f.k = rig.open * (front ? -.09 : -.12) * Math.sin(rig.t * 1.1 + (front ? .9 : 2.4)); });
    f.add(front ? FL : BL, edge, { kx: s, z: 0, sub: .6 }); f.add(front ? FL : BL, skin, { kx: s * .84, ky: .92, x: -s * (front ? .1 : .06), y: .1, z: 1, sub: .6 });
  }
  // Head and neck are tissue balls that lie along the gutter
  const bob = g => .16 * Math.sin(g.t * .8), hy = 2.05, hv = v0 - 5.0;
  const along = (y, v, len, rad, o) => rig.comb({ len, leaves: 30, cells: 12, a: '#54cf94', b: '#1f8f5f', mode: 3, glow: .05, ...o, prof: t => rad * Math.max(0, 1 - Math.abs(2 * t - 1) ** 2.3) ** .5, place: (c, op) => { const h = rig.root, M = rig.dir(h, h.th / 2); c.O = mad(mad(h.O, M, y + bob(rig) * o.bob * op), h.A, v); c.D = mul(h.A, -1); c.E = M; c.psi = h.th * .999; } });
  along(1.75, v0 - 3.7, 3, .82, { bob: .5 }); along(hy, hv, 2.7, 1.12, { bob: 1 });
  const mask = rig.vane(hy, hv - .72, 90, 'M').slide(g => [0, bob(g)], .1);
  for (const s of [-1, 1]) { mask.add(ellipse(.33, .36), '#1f8f5f', { x: s * .66, y: .34, z: 0 }); mask.add(ellipse(.27, .3), '#fffbe8', { x: s * .66, y: .34, z: 1 }); mask.slide(g => [s * .66 + g.eye[0] * .09, .34 - g.eye[1] * .1]).add(ellipse(.13, .15), '#1b1230', { z: 2 }).add(ellipse(.04), '#ffffff', { x: .05, y: .06, z: 3 }); }
  const snout = rig.vane(hy, hv - 1.3, 90, 'M').slide(g => [0, bob(g)], .05); snout.add(path('M-.44 -.28C-.2 -.52 .2 -.52 .44 -.28C.2 -.4 -.2 -.4 -.44 -.28Z'), '#0f5a40'); for (const s of [-1, 1]) snout.add(ellipse(.045, .06), '#0f5a40', { x: s * .13, y: .08 });

  // Elephants, naturally
  for (const [vv, s] of [[v0 + 1.6, 1.1], [v0 - 2.5, 1.5]]) { const p = rig.vfold(vv, 84); for (const f of [-1, 1]) { const e = p.on(f).slide(g => [f * (vv < v0 ? 2.3 : 1.9), vv < v0 ? 3.15 : 4.1], 0); elephant(e, 0, 0, 1.3 * s, f, vv < v0 ? '#9a94cf' : '#7f79b6', vv < v0 ? '#b9b4e6' : '#9791cb'); } }
  // And the world: the flat-earthers' own map, with the sea going over the side
  const top = 6.95, D = 3.1, w = rig.deck(top, v0);
  w.add(ellipse(D, D, 72), '#0f4fa8', { z: -1.2 }); w.add(ellipse(D - .05, D - .05, 72), '#2f8fe6 rings #2683da .5', { z: 0 });
  for (const f of MAP) { const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i] / 1000 * D * 1.12, f[i + 1] / 1000 * D * 1.12]); w.add(shape(p), '#6fcf5b hatch #5fc04c .3', { z: 1 }); }
  const N = 26, Lw = .42;
  for (let i = 0; i < N; i++) { const a = (i + .5) / N * Math.PI * 2, sd = Math.cos(a) >= 0 ? w.r : w.l;
    const first = rig.panel(p => { const o = rig.open, e = add(mul(sd.U, Math.cos(a)), mul(sd.V, Math.sin(a))), t = add(mul(sd.U, -Math.sin(a)), mul(sd.V, Math.cos(a))); p.O = mad(mad(sd.O, e, (D - .12) - (1 - o) * 2), sd.N, .03 * o); p.U = mul(t, -1); p.V = e; p.N = sd.N; p.k = -2.6 * o; });
    strip(rig, first, { n: 3, len: Lw * .8 * (.85 + .3 * ((i * 7 % 5) / 5)), width: t => .84 * (1 - t * .35), curl: (t, g) => g.open * (t < .3 ? -1.9 : .22 * Math.sin(g.t * 3 + i * 1.7 - t * 7)), sub: 3, draw: (p, s, k, sub) => { p.add(s, k < 2 ? '#58b4f5' : '#d9f3ff', { sub }); p.add(s, k < 2 ? '#bfe6ff' : '#ffffff', { sub, z: 1, kx: [.3, .24, .3, .4, .5][k] }); } }); }
  // Life goes on up there
  const life = [[1.35, 0], [.35, 1], [-.75, 2], [-1.75, 3]].map(([v, k]) => rig.vfold(v0 + v, 84)), y1 = top + .1;
  const on = (k, f) => f(life[k]);
  on(0, p => { p.add(path('M-1.5 0L-.75 1.5L-.35 .8L.35 1.9L1.05 .75L1.35 1.1L2 0Z'), '#8d7bd8', { y: y1 }); p.add(path('M-1.0 1.0L-.75 1.5L-.5 1.06L-.72 1.14Z'), '#fff', { y: y1, z: 1 }); p.add(path('M0 1.33L.35 1.9L.67 1.36L.5 1.5L.32 1.3L.18 1.5Z'), '#fff', { y: y1, z: 1 }); });
  on(1, p => { for (const [x, h] of [[-2.1, .8], [-1.7, 1], [-1.3, .75], [1.7, .8], [2.05, 1]]) pine(p, x, y1, h, x < 0 ? '#1f7a55' : '#2b9464'); tower(p, .55, y1, .42, 1.15, '#d43f77'); tower(p, 1.05, y1, .4, .8, '#ffb03b', 1, '#fff2b0 emi1'); tower(p, -.45, y1, .38, 1.35, '#4b5fd6'); });
  on(2, p => { cottage(p, -1.5, y1, .5, .36, '#fff3df', '#e8503a'); cottage(p, -.85, y1, .46, .32, '#ffe1d6', '#ef6a3c'); sheep(p, 1.35, y1, .55, 1); sheep(p, 1.95, y1, .5, -1); pine(p, .55, y1, .6, '#1f7a55'); });
  on(3, p => { const b = p.r.pivot(1.2, y1 + .05, g => .09 * Math.sin(g.t * 1.3), .1); b.add(path('M-.42 .1C-.3 -.08 .3 -.08 .42 .1Z'), '#7a3b20'); b.add(path('M0 .14L0 .75L.34 .2Z'), '#ffffff'); b.add(path('M-.04 .14L-.04 .62L-.3 .2Z'), '#ff6a4a'); });
  // A small sun and moon of its own
  const orb = rig.vane(top + .1, v0, 72, 'M').pivot(0, 0, g => g.t * .22 + .9); 
  for (const [a, s, c] of [[0, .46, ['#ffcf3a', '#ff8f2a', .9]], [Math.PI, .32, ['#ffffff', '#d9dcff', .5]]]) { orb.add(rect(-.018, D * .2, .018, 4.15), '#ffe7a8', { r: a - Math.PI / 2 }); combOn(rig, orb, Math.cos(a) * 4.2, Math.sin(a) * 4.2, ball(s, { a: c[0], b: c[1], mode: 4, glow: c[2], leaves: 28, cells: 10 })); }

  // Company in the void
  const st = (v, x, h, i) => { const p = rig.vfold(v, 80).on(x), s = p.pivot(x, h, g => .1 * Math.sin(g.t * .7 + i), .1); p.add(rect(-.02, 0, .02, h), '#d9ccff', { x }); s.add(star(5, .55, .25), '#ffe27a'); s.add(star(5, .3, .13), '#fff6cf', { z: 1 }); };
  st(5.6, -7.9, 6.2, 1); st(5.3, 7.6, 7.1, 2); st(5.7, 5.2, 4.9, 3); st(5.5, -5.5, 8, 4); st(3.4, -9, 3.6, 5); st(3.2, 9, 4.3, 6);
  const cl = rig.vfold(-2.6, 80); for (const [x, w, h, k] of [[-8.2, 3, 1.1, 1], [-5.6, 2.8, .75, 2], [5.4, 2.7, .7, 3], [8.1, 3.1, 1.15, 4]]) { cl.add(cloud(rng(k + 90), w, h, 6), '#d9ccff', { x }); cl.add(cloud(rng(k + 95), w * .75, h * .6, 5), '#ffffff', { x: x + .15, z: 1.5 }); }

  say(rig, ['The world does not', 'rest on a turtle.'], '#fff3c9');
}
