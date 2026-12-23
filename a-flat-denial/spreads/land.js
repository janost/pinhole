// This is some land. It is flat.
import { rng, range, rect, ellipse, shape, stroke, cloud, fir, leaf, path, star } from '../paper.js';
import { ground, say, combOn, ball } from './common.js';

export default function land(rig) {
  const r = rng(7);
  ground(rig, '#9ed36a hatch #8ac65a .5');
  const G = ['#7cc152', '#4fa64a', '#2f8a4d', '#1f6d55'];
  const R = (seed, amp, f) => { const q = rng(seed), a = Array.from({ length: 7 }, (_, i) => [q.r(.25, .5) * f * (i + 1), q.r(0, 7), amp / (i + 1.4)]); return x => a.reduce((s, [k, p, m]) => s + m * Math.sin(x * k + p), 0); };
  const peaks = list => x => { let y = 0; for (const [cx, h, w] of list) y = Math.max(y, h * (1 - Math.abs(x - cx) / w)); return y; };
  const jag = (seed, a) => { const q = rng(seed), g = Array.from({ length: 200 }, () => q.r(-a, a)); return x => { const u = (x + 12) * 5, i = Math.floor(u), f = u - i; return g[i] * (1 - f) + g[i + 1] * f; }; };

  // far range
  const range1 = (pair, list, seed, a, x0, x1, mat, snow, snowAt) => {
    const f = peaks(list), j = jag(seed, a), y = x => f(x) + j(x);
    pair.add(range(x0, x1, y, 160), mat, { sub: 2.5 });
    for (const [cx, h, w] of list) { // sunlit side and snow, each its own sheet
      const s = h / w, yb = h * snowAt, hw = (h - yb) / s, z = [], n = 9;
      for (let i = 0; i <= n; i++) { const t = -1 + 2 * i / n; z.push([cx + t * hw * .97, yb + (i % 2 ? .34 : -.3) * h * .13 * (Math.abs(t) > .9 ? 0 : 1)]); }
      const top = []; for (let i = 0; i <= 14; i++) { const x = cx + hw * .97 * (1 - i / 7); top.push([x, y(x) + .0]); }
      pair.add(shape(z.concat(top)), snow, { z: 1 });
    }
    return y;
  };
  const far = rig.vfold(4.6, 80), mid = rig.vfold(3.5, 80);
  range1(far, [[-6.6, 7.2, 5], [-2.2, 9.6, 5.6], [3.6, 8.3, 5.2], [8, 6.4, 4]], 3, .16, -9.7, 9.7, '#c9b2ea', '#fff7fb', .7);
  range1(mid, [[-8.4, 4.9, 3.6], [-4.4, 6.6, 4.2], [.8, 5.9, 3.9], [5.9, 7.2, 4.6], [9.2, 4.4, 3]], 5, .14, -9.8, 9.8, '#8d7bd8', '#f3ecff', .68);
  combOn(rig, far.l, -5.6, 7.9, ball(2.2, { a: '#ffb02e', b: '#ff7a3c', mode: 4, leaves: 40, cells: 14, glow: .25 }));

  // hills with their trees
  const hill = (v, h, f, seed, mat, x0 = -9.9) => { const w = R(seed, h * .22, f), y = x => h + w(x); const p = rig.vfold(v, 80); p.add(range(x0, -x0, y, 120), mat, { sub: 1.5 }); p.y = y; return p; };
  const wood = (p, n, s0, s1, mats, x0 = -9.6, x1 = 9.6, skip) => {
    const at = Array.from({ length: n }, (_, i) => lerpx(x0, x1, (i + r()) / n)).filter(x => !skip || !skip(x));
    for (const x of at) { const h = r.r(s0, s1), m = r.pick(mats); p.add(fir(h, h * r.r(.42, .58), 3 + r.i(3)), m, { x, y: p.y(x) - h * .12 - r() * r() * p.y(x) * .5, z: r() < .55 ? -1 - r.i(3) * 1.1 : 1 + r.i(3) * 1.1, tint: 128 + r.i(90) - 45 }); }
  };
  const lerpx = (a, b, t) => a + (b - a) * t;
  const lolly = (p, x, h, m) => { const y = p.y(x) - .1, w = h * .4; p.add(rect(-.045, 0, .045, h * .6), '#6b3f2a', { x, y, z: 1 }); p.add(leaf(h * .8, w, 14), m, { x, y: y + h * .25, z: 2 }); p.add(leaf(h * .8, w, 14), m, { x, y: y + h * .25, z: 3, kx: .06 }); };

  const h1 = hill(2.4, 4, 1.1, 21, '#2b7f78 hatch #267269 .4'); wood(h1, 34, 1.2, 2.3, ['#1d6a68', '#246f61', '#17595c']);
  const h2 = hill(1.3, 3, 1.2, 22, G[3]); wood(h2, 30, .9, 1.9, ['#1a6b4c', '#27805a', '#145a45'], -9.6, 9.6, x => Math.abs(x + 3.4) < 1.6);
  const h3 = hill(.1, 2.15, 1.4, 25, G[2] + ' stripes #288049 .5 ang1.1'); wood(h3, 13, .8, 1.5, ['#1f7a48', '#2f9152'], 2.2, 9.6);
  const h4 = hill(-1.2, 1.45, 1.5, 27, G[1] + ' hatch #469a42 .35'); for (let i = 0; i < 7; i++) lolly(h4, r.r(-9.3, 9.3), r.r(1.1, 1.8), r.pick(['#ff8a5c veins #f0713f .5', '#ffc23d veins #f3ab1d .5', '#f2607d veins #dd4866 .5']));
  const h5 = hill(-2.5, .75, 1.7, 29, G[0] + ' hatch #6fb546 .3');

  // village on the third hill
  const house = (x0, x1, a0, a1, h, wall, roof) => { const b = h3.box(x0, x1, a0, a1, h, 1.0); const w = x1 - x0; b.front.add(rect(-w / 2, 0, w / 2, h), wall); b.front.add(rect(-.13, 0, .13, .42), '#7a2e3a', { z: 1 }); for (const s of [-1, 1]) b.front.add(rect(-.12, 0, .12, .26), '#2d3f77', { x: s * w * .3, y: h * .5, z: 1 }); b.left.add(rect(-(a1 - a0) / 2, 0, (a1 - a0) / 2, h), wall); b.right.add(rect(-(a1 - a0) / 2, 0, (a1 - a0) / 2, h), wall); const rh = .55; for (const p of b.roof(rh)) p.add(rect(-w / 2 - .12, 0, w / 2 + .12, Math.hypot((a1 - a0) / 2, rh) + .12), roof); };
  for (const [x, a, h] of [[-8.2, .3, 1.5], [-6.7, .5, 1.75], [-5.3, .25, 1.45], [-1.7, .35, 1.6]]) house(x, x + 1.15, .08, .95 + a * .3, h * .72, r.pick(['#fff3df', '#ffe1d6', '#fff8ec']), r.pick(['#e8503a bricks #d5402c .22', '#ef6a3c bricks #dd5528 .22']));
  // church
  { const x = -3.9, b = h3.box(x, x + 1, .1, 1.08, 2.7, .8), w = '#fff8ec'; b.front.add(rect(-.5, 0, .5, 2.7), w); b.left.add(rect(-.5, 0, .5, 2.7), w); b.right.add(rect(-.5, 0, .5, 2.7), w); b.front.add(ellipse(.27), '#2d3f77', { y: 2.15, z: 1 }); b.front.add(path('M-.16 0L.16 0L.16 .5C.16 .8 -.16 .8 -.16 .5Z'), '#7a2e3a', { z: 1 });
    for (const p of b.gable(1.5, .1)) p.add(rect(-.6, 0, .6, Math.hypot(.5, 1.5) + .1), '#2f6fb0 bricks #255d99 .2'); }

  // windmill
  { const x = 5.6, y0 = h3.y(x) - .5, m = h3.r.slide(() => [x, y0], .16); m.add(path('M-.62 0L.62 0L.42 2.5L-.42 2.5Z'), '#fff8ec bricks #efe2d0 .24'); m.add(path('M-.5 2.45L.5 2.45C.5 3.05 .25 3.25 0 3.25C-.25 3.25 -.5 3.05 -.5 2.45Z'), '#e8503a', { z: 1 }); m.add(path('M-.17 0L.17 0L.17 .5C.17 .75 -.17 .75 -.17 .5Z'), '#7a2e3a', { z: 1 }); m.add(ellipse(.13), '#2d3f77', { y: 1.5, z: 1 });
    const s = m.pivot(0, 2.65, g => g.t * .8, .26); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .3; s.add(rect(-.035, 0, .035, 2.05), '#6b3f2a', { r: a }); s.add(rect(.03, .5, .42, 2), '#fff3df grid #e7b98e .13', { r: a, z: -.6 }); } s.add(ellipse(.12), '#6b3f2a', { z: 1 }); }

  // waterfall, from the snow to the page
  mid.add(path('M-1.35 5.1C-1.2 4 -1.5 3 -1.2 1.8L-1 0L.1 0C0 1.6 -.5 3 -.9 5.1Z'), '#bfeaff stripes #8fd8fb .22', { x: 3.4, z: 1.2 });
  // sheep, fence, flowers
  for (let i = 0; i < 6; i++) { const x = [-7.6, -5.9, -4.6, 3.1, 5.2, 7.4][i], y = h5.y(x) - .1, f = r() < .5 ? -1 : 1; const s = h5.on(x).pivot(x, y, g => .05 * Math.sin(g.t * 1.3 + i * 2) * g.open, .12); for (const l of [-.22, .2]) s.add(rect(-.03, 0, .03, .3), '#2a2230', { x: l }); s.add(cloud(rng(i + 3), .85, .55, 5), '#fffaf2', { y: .22, z: 1 }); s.add(ellipse(.13, .17), '#2a2230', { x: .42 * f, y: .52, z: 2 }); }
  for (let i = 0; i < 60; i++) { const x = r.r(-9.6, 9.6), y = h5.y(x), h = r.r(.12, .55); h5.add(stroke([[0, -.2], [.05, h * .5], [0, h]], .035), '#3f8f3a', { x, y, z: -1 }); h5.add(star(5 + r.i(3), .15, .07, r() * 6), r.pick(['#ff5a7a', '#ffd23d', '#ffffff', '#ff8a3c', '#c86bf0']), { x, y: y + h, z: 1 + r.i(2) * .8, k: r.r(.7, 1.3) }); h5.add(ellipse(.045), '#7a3a10', { x, y: y + h, z: 2.6 }); }

  // clouds stand off on struts
  const cl = (p, x, y, z, w, i) => p.on(x).slide(g => [x + .25 * Math.sin(g.t * .23 + i * 1.7) * g.open, y], z).add(cloud(rng(40 + i), w, w * .42, 6), '#ffffff', { sub: 1 }).add(cloud(rng(50 + i), w * .7, w * .26, 5), '#ffeef2', { x: w * .1, y: .06, z: 2 });
  cl(far, 5.4, 6.6, .7, 3.6, 1); cl(far, -8, 5.6, .8, 3, 2); cl(mid, 1.6, 5.9, .7, 2.7, 3); cl(mid, 8.4, 4.4, .5, 2.4, 4); cl(far, .9, 8.4, .5, 2.2, 5);

  // balloons
  const balloon = (p, x, y, s, a, b, i) => { const q = p.on(x).slide(g => [x + .15 * Math.sin(g.t * .4 + i), y + .22 * Math.sin(g.t * .7 + i * 2) * g.open], 1.1); const L = s * 2.5;
    combOn(rig, q, 0, L * .5, { len: L, leaves: 32, cells: 14, a, b, mode: 2, trans: .85, glow: .05, spin: g => g.t * .1, prof: t => s * (t < .42 ? .16 + .84 * Math.sin(t / .42 * Math.PI / 2) ** .9 : Math.sqrt(Math.max(0, 1 - ((t - .42) / .58) ** 2))) });
    for (const k of [-1, 1]) q.add(stroke([[k * .14 * s, 0], [k * .13 * s, -.5 * s]], .025), '#5a3622'); q.add(path('M-.2 0L.2 0L.15 -.3L-.15 -.3Z'), '#b5652f grid #8f4a1e .1', { y: -.5 * s, k: s * 1.1, z: .3 }); };
  balloon(h2, 6.6, 6.2, 1.15, '#e8322f', '#fff3df', 1); balloon(h1, -7.6, 6.7, .8, '#1f58c9', '#ffd23d', 2); balloon(h2, 2.1, 7.7, .68, '#ff7a2e', '#fff3df', 4);
  // birds
  for (let i = 0; i < 7; i++) { const x = -1.5 + i * .62 + r.r(-.2, .2), y = 8.2 + (i % 2) * .4 + r.r(-.3, .3), q = h1.on(x), b = q.slide(g => [x + .3 * Math.sin(g.t * .3 + i), y], .6 + r()); for (const s of [0, Math.PI]) { const w = b.flap(0, 0, s ? Math.PI / 2 : -Math.PI / 2, g => .5 + .5 * Math.sin(g.t * 7 + i * 2)); w.add(path('M0 0C.1 .2 .1 .4 0 .62C-.04 .4 -.1 .2 -.12 0Z'), '#2b2140', { kx: s ? 1 : -1 }); } }

  say(rig, ['This is some land.', 'It is flat.'], '#15302a');
}
