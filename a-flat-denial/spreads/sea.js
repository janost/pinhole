// The sea is flat too, and there is nothing in it.
import { rng, rect, ellipse, cloud, path, wave, ring, rrect, shape } from '../paper.js';
import { add, mad, mul, cross, lerp } from '../fold.js';
import { ground, say, strip, spread } from './common.js';

export default function sea(rig) {
  const r = rng(12);
  ground(rig, '#123a86 waves #1d4fa3 1.1');
  const deep = ['#0c2f78', '#10408f', '#1454a8', '#1a6cc0', '#2288cf', '#33a4d8', '#52bfe0', '#86d9e8'];
  const rows = [];
  // Eight rows of water, each with a crest that rides to and fro on a slide.
  for (let i = 0; i < 8; i++) {
    const v = 4.5 - i * 1.13, h = 3.25 - i * .33, len = 1.9 - i * .05, p = rig.vfold(v, 82), m = deep[i];
    p.h = h; p.v = v; rows.push(p);
    p.add(wave(-9.7, 9.7, h * .82, .5, len, i * .7), `${m} waves ${deep[Math.min(7, i + 1)]} 1.5`);
    for (const s of [-1, 1]) {
      const q = p.on(s).slide(g => [.2 * Math.sin(g.t * .9 + i * 1.3) * g.open, .07 * Math.sin(g.t * 1.7 + i * 2.1)], .42), a = s < 0 ? -9.35 : .2, b = s < 0 ? -.2 : 9.35;
      q.add(wave(a, b, h * .72, .55, len, i * .7 + .8), deep[Math.min(7, i + 1)], { z: 0 });
      q.add(wave(a + .1, b - .1, h * .5, .4, len * .8, i * 1.7), m + ` hatch ${deep[Math.min(7, i + 1)]} .4`, { z: 1.4 });
      for (const x of spread(r, 4, a + .6, b - .6)) { const w = r.r(.5, 1.1); q.add(curl(w), '#f4fdff', { x, y: h * .72 + r.r(-.1, .15), z: 1.2, kx: w * (r() < .5 ? -1 : 1), ky: w }); }
    }
  }
  function curl() { return path('M-1 -.2C-.6 .35 .1 .62 .55 .3C.8 .1 .66 -.2 .4 -.14C.24 -.1 .28 .1 .42 .06C.3 .26 -.1 .14 -.4 -.2Z', 8); }

  // The thing that is not in it.
  const red = '#f2452e', skin = red + ' dots #ff6a4a .42', pale = '#ffb79a', v0 = .4;
  const H0 = 2.75;
  rig.comb({ y: H0 + 3.4, v: v0, len: 7, leaves: 56, cells: 22, a: '#ff4a30', b: '#ffa36b', mode: 3, trans: .8, glow: .06, prof: t => { t = Math.min(1, t); const neck = 1.25 + .25 * Math.cos(t * 9), bulb = 2.55 * Math.sqrt(Math.max(0, 1 - ((t - .6) / .4) ** 2)), k = Math.max(0, Math.min(1, (t - .12) / .3)); const s = k * k * (3 - 2 * k); return t > .6 ? bulb : lerp(neck, 2.55, s); } });
  const face = rig.vane(H0, v0, 90, 'M').slide(() => [0, 0], 1.75);
  for (const s of [-1, 1]) {
    const e = face.pivot(s * 1.02, 1.55, g => .05 * Math.sin(g.t * .9 + s));
    e.add(ellipse(.98, .9), red, { z: 0 }); e.add(ellipse(.8, .72), '#fff7e6', { z: 1 }); e.add(ellipse(.62, .56), '#ffc52e rings #f59b1a .22', { z: 2 });
    e.slide(g => [g.eye[0] * .24, -g.eye[1] * .17]).add(rrect(-.4, -.13, .4, .13, .12), '#1a1020', { z: 3.1 }).add(ellipse(.07), '#ffffff', { x: .22, y: .04, z: 4.1 });
    const lid = e.slide(g => { const b = Math.sin(g.t * .55 + 1) > .985 || Math.sin(g.t * 1.31) > .995 ? 0 : 1; return [0, .1 + b * .52]; }, .3);
    lid.add(path('M-.95 -.1C-.8 .75 .8 .75 .95 -.1C.5 .12 -.5 .12 -.95 -.1Z'), '#d9331f');
  }
  // Eight arms: strips of card that curl, start flat against the fold and are wound up by the page.
  const L = .82, N = 12;
  for (let a = 0; a < 8; a++) {
    const psi = [-2.8, -2.05, -1.35, -.78, .78, 1.35, 2.05, 2.8][a], up = [.5, .2, .3, .5, .5, .3, .2, .5][a], long = 1.08 + .12 * Math.sin(a * 5), tight = [1.15, .95, .8, .7, .72, .86, 1.0, 1.1][a];
    const first = rig.panel(p => {
      const h = rig.root, o = rig.open, M = rig.dir(h, h.th / 2), S = cross(h.A, M), q = psi * o, e = add(mul(h.A, -Math.cos(q)), mul(S, Math.sin(q)));
      const el = up * o + .82 * (1 - o), V = add(mul(e, Math.cos(el)), mul(M, Math.sin(el))), n = add(mul(e, -Math.sin(el)), mul(M, Math.cos(el))), t = cross(V, n), w = (1 - o) * Math.PI / 2;
      p.O = mad(mad(mad(h.O, M, H0 - .3), h.A, v0), e, o); p.V = V; p.U = add(mul(t, Math.cos(w)), mul(n, Math.sin(w))); p.N = cross(p.U, p.V); p.k = bend(.04, rig);
    });
    function bend(t, g) { return g.open ** 2 * (lerp(.02, .62 * tight, t ** 1.6) + 2.4 * tight * t ** 6 - .1 * Math.sin(t * 5.5) + .13 * Math.sin(g.t * .9 - t * 5 + a * 1.9) * (.35 + t)); }
    strip(rig, first, { n: N, len: L * long, width: t => 1.5 * (1 - t) ** .75 + .1, curl: bend, sub: 3, draw: (p, s, i, sub) => {
      const t = i / N, w = 1.5 * (1 - t) ** .75 + .1; p.add(s, skin, { sub, z: -1 }); p.add(s, pale, { sub, z: 0, kx: .74 });
      if (i < N - 1) for (const [y, x] of [[.2, -.2], [.62, .2]]) { p.add(ring(.17, .08, 14), '#fff3ea', { x: x * w, y: y * L, z: 1, k: w * .95 }); }
    } });
  }

  // Shipping
  const ship = rows[5].l.pivot(-6.2, 1.1, g => .1 * Math.sin(g.t * .8), .12);
  ship.add(path('M-1.7 .75C-1.5 .1 -1.2 -.5 -.8 -.6L1 -.6C1.4 -.3 1.7 .3 1.9 1L1.3 .8L-1.1 .6L-1.2 1.1L-1.75 1.1Z'), '#7a3b20 stripes #8d4a2a .26 ang1.5708');
  ship.add(path('M-1.62 .5L1.6 .55L1.66 .72L-1.66 .66Z'), '#ffcf4a', { z: 1 }); for (let i = 0; i < 6; i++) ship.add(ellipse(.075), '#2a1420', { x: -1.05 + i * .42, y: .18, z: 1 });
  for (const [x, h, w] of [[-.75, 2.5, .85], [.15, 3.2, 1.1], [1, 2.4, .8]]) { ship.add(rect(-.04, 0, .04, h), '#4a2415', { x, y: .5, z: -.8 }); for (let j = 0; j < 2; j++) { const q = ship.flap(x, .95 + j * h * .4, 0, () => 1.35, .06); q.add(path(`M${-w * .55} 0L${w * .55} 0L${w * .45} ${h * .36}L${-w * .45} ${h * .36}Z`), j ? '#fff8ea' : '#fff8ea stripes #f0523c .4', { sub: .2 }); rig.do.push(() => { q.k = .55 + .08 * Math.sin(rig.t + x); }); } ship.add(path('M0 0L.6 .12L0 .26Z'), '#f0523c', { x, y: .5 + h }); }
  // A man fishing, who has noticed nothing.
  const boat = rows[6].r.pivot(6.3, .95, g => .07 * Math.sin(g.t * 1.1 + 2), .12);
  boat.add(path('M-1.1 .42C-.9 -.1 -.6 -.35 -.3 -.35L.5 -.35C.8 -.3 1 0 1.15 .5Z'), '#ffd23d'); boat.add(path('M-1.12 .32L1.12 .38L1.17 .56L-1.17 .5Z'), '#ffffff', { z: 1 });
  boat.add(path('M-.3 .4L.3 .4L.26 1.1C.2 1.4 -.2 1.4 -.26 1.1Z'), '#1c2f6d', { z: -1 }); boat.add(ellipse(.2, .23), '#ffcfae', { y: 1.5, z: -.8 }); boat.add(path('M-.3 1.6L.36 1.6L.36 1.68L.2 1.7C.2 1.95 -.18 1.95 -.18 1.7L-.3 1.68Z'), '#f0523c', { z: 0 });
  boat.pivot(.1, 1.0, g => -.95 + .04 * Math.sin(g.t * 1.4), .1).add(rect(-.022, 0, .022, 2.1), '#5a2f1a').pivot(0, 2.1, g => .95 - .04 * Math.sin(g.t * 1.4)).add(rect(-.01, -2, .01, 0), '#fff');
  // Whale, serpent, shark, periscope, duck
  const tail = rows[1].l.pivot(-6.3, 2.1, g => .12 * Math.sin(g.t * .7), .15); tail.add(path('M-.45 0C-.3 1.2 -.4 2 -1.9 2.9C-1.1 3.2 -.3 3 0 2.5C.3 3 1.1 3.2 1.9 2.9C.4 2 .3 1.2 .45 0Z'), '#273a8f hatch #31479f .3'); tail.add(path('M-.3 .4C-.2 1.3 -.25 1.8 -.9 2.5C-.5 2.6 -.2 2.5 0 2.2C.2 2.5 .5 2.6 .9 2.5C.25 1.8 .2 1.3 .3 .4Z'), '#6f86d8', { z: 1 });
  const G = '#22a06b scales #35b87d .5';
  [[8.4, 1.5, 1.25], [6.6, 1.9, 1.0], [5.1, 1.6, .75]].forEach(([x, y, s], i) => rows[2].r.slide(g => [x, y + .18 * Math.sin(g.t * 1.1 - i * 1.1)], .1).add(shape(sect(1.0 * s, .52 * s)), G).add(shape(sect(1.12 * s, 1.0 * s)), '#ffd23d', { z: -1 }));
  function sect(a, b) { const p = []; for (let i = 0; i <= 24; i++) p.push([Math.cos(i / 24 * Math.PI) * a, Math.sin(i / 24 * Math.PI) * a]); for (let i = 24; i >= 0; i--) p.push([Math.cos(i / 24 * Math.PI) * b, Math.sin(i / 24 * Math.PI) * b]); return p; }
  const snake = rows[2].r.pivot(3.5, 1.7, g => .08 * Math.sin(g.t * 1.1 + 1), .1); snake.add(path('M-.32 0C-.3 1 -.5 1.7 -.35 2.4C-.2 3.1 .4 3.3 .9 3C1.3 2.8 1.5 2.5 1.4 2.35C1 2.35 .6 2.4 .35 2.1C.2 1.7 .4 .9 .35 0Z'), G, { kx: -1 }); snake.add(ellipse(.13), '#fff', { x: -.35, y: 2.68, z: 1 }); snake.add(ellipse(.06), '#1a1020', { x: -.39, y: 2.68, z: 2 }); snake.add(path('M0 0L.5 .06L.34 .16L.52 .26L0 .16Z'), '#f0523c', { x: -1.35, y: 2.3, kx: -1, z: -1 });
  rows[6].l.slide(g => [-2.7 + .9 * Math.sin(g.t * .25), .55 + .05 * Math.sin(g.t * 2)], .3).add(path('M-.6 0C-.3 .5 0 .85 .35 .95C.3 .6 .35 .3 .5 0Z'), '#54607c');
  const per = rows[4].r.slide(g => [8.6, 1.3 + .3 * Math.sin(g.t * .4)], .15); per.add(path('M-.12 0L.12 0L.12 1.5L-.12 1.5Z'), '#ffd23d'); per.add(rrect(-.5, 1.35, .14, 1.68, .1), '#ffd23d', { z: 1 }); per.add(ellipse(.1, .11), '#143', { x: -.4, y: 1.52, z: 2 });
  // Birds and weather
  const cl = (p, x, y, z, w, i) => p.on(x).slide(g => [x + .3 * Math.sin(g.t * .2 + i * 1.7) * g.open, y], z).add(cloud(rng(60 + i), w, w * .4, 6), '#ffffff').add(cloud(rng(70 + i), w * .7, w * .25, 5), '#e3f5ff', { x: w * .1, y: .05, z: 2 });
  cl(rows[0], -6.8, 6.6, .3, 3.4, 1); cl(rows[0], 6.7, 7.2, .5, 3.8, 2); cl(rows[0], 4.2, 5.4, .2, 2.2, 3); cl(rows[1], -8.6, 5.0, .4, 2, 4);
  for (let i = 0; i < 6; i++) { const x = [-4.4, -5.4, -3.7, 4.6, 5.6, 7.6][i], b = rows[3].on(x).slide(g => [x + .4 * Math.sin(g.t * .37 + i), 6.1 + (i % 3) * .55 + .2 * Math.sin(g.t * .8 + i)], .5); for (const s of [-1, 1]) b.flap(0, 0, -s * Math.PI / 2, g => .35 + .55 * Math.sin(g.t * 4.5 + i * 2)).add(path('M-.09 0C-.1 .3 -.02 .55 .12 .85C.12 .5 .14 .2 .1 0Z'), '#ffffff', { kx: s }); }

  say(rig, ['The sea is flat too,', 'and there is nothing in it.'], '#eafcff');
}
