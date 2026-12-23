// Towns are flat. That is why people live in flats.
import { rng, rect, ellipse, stroke, path, ring, rrect, shape, leaf, facade, letters } from '../paper.js';
import { mul, mad } from '../fold.js';
import { ground, say, combOn, ball } from './common.js';

const LIT = ['#ffd45e emi1.5', '#ffd45e emi1.5', '#ffb03b emi1.5', '#ffe7a3 emi1.6', '#ff7fae emi1.1', '#7fe6ff emi.9'];

export default function town(rig) {
  const r = rng(5);
  ground(rig, '#33246b hatch #3b2b7b .5');
  // An avenue, painted on.
  rig.page.add(rect(-9.6, -3.9, 9.6, -2.75), '#241a50', { z: 1 }); for (let i = 0; i < 12; i++) rig.page.add(rect(-.4, -.05, .4, .05), '#ffd45e', { x: -9 + i * 1.64, y: -3.33, z: 2 });

  // One sheet of a block of flats: windows are cut through and lit from behind.
  const flat = (p, w, h, nx, ny, wall, { x = 0, y = 0, z = 1, on = .62, arch, trim, dark = '#1c1348' } = {}) => {
    const f = facade(w, h, nx, ny, { ww: .5, wh: .56, base: h > 3 ? .5 : .25, top: .28, side: .16 });
    p.add(f, wall, { x, y, z: z + 1.4 });
    if (trim) p.add(rect(-w / 2 - .06, h - .1, w / 2 + .06, h + .07), trim, { x, y, z: z + 2.3 });
    f.c.slice(1).forEach(q => { const [a, b] = [q[0], q[2]], lit = r() < on, m = lit ? r.pick(LIT) : dark, cx = (a[0] + b[0]) / 2; p.add(rect(a[0] - .04, a[1] - .04, b[0] + .04, b[1] + .04), m, { x, y, z, edges: false });
      if (lit && r() < .13) { const u = (b[0] - a[0]); r() < .6 ? p.add(path('M-.3 0L.3 0C.3 .34 .16 .4 .1 .42C.2 .5 .18 .78 0 .78C-.18 .78 -.2 .5 -.1 .42C-.16 .4 -.3 .34 -.3 0Z', 4), '#2a1744', { x: x + cx, y: y + a[1], k: u * .95, z: z + .9, edges: false }) : p.add(path('M-.3 0L.12 0L.12 .3L.2 .56L.1 .46L-.02 .46L-.1 .56L-.12 .3Z', 4), '#2a1744', { x: x + cx, y: y + a[1], k: u, z: z + .9, edges: false }); } });
  };
  const roof = (p, x, y, w, i) => { // odds and ends
    const m = '#2b1a5c';
    if (i % 4 === 0) { for (const s of [-1, 1]) p.add(rect(-.03, 0, .03, .5), m, { x: x + s * .22, y, z: 1 }); p.add(path('M-.36 .42L.36 .42L.36 1L0 1.32L-.36 1Z'), '#8c3d5e stripes #7a3151 .16', { x, y, z: 2 }); }
    else if (i % 4 === 1) { p.add(rect(-.025, 0, .025, 1.5), m, { x, y, z: 1 }); for (let k = 0; k < 3; k++) p.add(rect(-.3 + k * .07, 0, .3 - k * .07, .045), m, { x, y: y + .75 + k * .26, z: 1.6 }); p.add(ellipse(.075), '#ff3f5f emi2.5', { x, y: y + 1.52, z: 2 }); }
    else if (i % 4 === 2) { p.add(path('M-.9 0L.9 0L.55 .35L.55 .75L.2 .75L.2 1.2L0 1.9L-.2 1.2L-.2 .75L-.55 .75L-.55 .35Z'), m, { x, y: y - .05, k: Math.min(1, w / 2), z: 1 }); }
    else p.add(rect(-w * .28, 0, w * .28, .34), m, { x, y: y - .04, z: 1 });
  };
  const row = (v, g, xs, hs, walls, on, trim) => { const p = rig.vfold(v, g); let k = 0; p.flats = [];
    for (let i = 0; i < xs.length - 1; i++) { const x0 = xs[i], x1 = xs[i + 1]; if (x1 - x0 > 5 || (x0 < 0 && x1 > 0)) continue; const w = x1 - x0 - .06, x = (x0 + x1) / 2, h = hs[i % hs.length] * r.r(.94, 1.06), wall = walls[k++ % walls.length]; p.add(rect(-w / 2, 0, w / 2, h - .02), '#1c1348', { x, z: 0, sub: 3 }); flat(p, w, h, Math.max(2, Math.round(w / .52)), Math.max(2, Math.round((h - .7) / .66)), wall, { x, on, trim: trim && trim[k % trim.length] }); roof(p, x, h, w, i + k); p.flats.push([x, w, h]); }
    return p; };

  const r0 = row(4.5, 80, [-9.6, -8, -6.4, -4.4, -2.7, -1.1, 0, 1.4, 3.1, 4.6, 6.6, 8.1, 9.6], [5.6, 7.4, 6.3, 9.0, 7.2, 8.2, 9.8, 7.4, 6.5, 8.6, 6.4, 5.2], ['#a64a94', '#8f4197', '#b0508a'], .5);
  const r1 = row(3.2, 80, [-9.7, -7.7, -5.9, -3.2, -1.5, 0, 1.9, 3.5, 5.3, 7.5, 9.7], [4.6, 5.9, 6.6, 5.2, 7.0, 5.7, 7.2, 4.9, 5.7, 4.2], ['#70339a', '#6a2f8c', '#7b3a92'], .55);
  const r2 = row(1.9, 80, [-9.7, -7.9, -6.0, -4.4, -2.0, 0, 1.6, 3.7], [3.6, 4.6, 3.9, 4.9, 3.6, 4.7, 4.0], ['#46309a', '#3d2b88', '#4f3aa6'], .6, ['#ff7fae', '#7fe6ff', '#ffd45e']);

  // The sign
  { const p = r1.l, y = 6.95, t = letters('wide', 'FLATS', 1.02); for (let i = 0; i < 5; i++) p.add(rect(-.035, 0, .035, 1), '#2b1a5c', { x: -7.1 + i * 1.02, y: y - 1, z: .5 }); p.add(rect(-7.3, y - .1, -2.8, y - .02), '#2b1a5c', { z: 1 });
    const glow = p.slide(g => [-7.35, y], .3); rig.do.push(() => { const t = rig.t; glow.glow = (.35 + .65 * rig.open) * (Math.sin(t * 31) > .6 && Math.sin(t * .9) > .93 ? .25 : 1); });
    for (const g of t.list) { glow.add(g.s, '#ff2f74 emi2.6', { x: g.x, kx: 1.02, ky: 1.5, t: .09 }); }
    const u = letters('wide', 'TO LET', .5), b = p.slide(() => [-4.75, y - .62], .34); b.add(rrect(-.12, -.14, u.width + .12, .52, .08), '#1c1348'); for (const g of u.list) b.add(g.s, '#8ff0ff emi1.8', { x: g.x, k: .5, z: 1 }); }

  // Big wheel
  { const c = r2.r.slide(() => [6.7, 3.75], .35), wheel = c.pivot(0, 0, g => g.t * .16); for (const s of [-1, 1]) c.add(stroke([[0, 0], [s * 1.5, -3.8]], .13), '#ff7a4d', { z: -2 });
    wheel.add(ring(2.75, 2.6, 64), '#ffd45e emi.35'); wheel.add(ring(2.2, 2.12, 56), '#ff7a4d', { z: .6 }); wheel.add(ellipse(.3), '#ff7a4d', { z: 1 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; wheel.add(rect(-.025, .1, .025, 2.65), '#ffd45e', { r: a, z: -.8 }); wheel.add(ellipse(.07), '#fff3c2 emi2.5', { x: Math.cos(a + .26) * 2.67, y: Math.sin(a + .26) * 2.67, z: 1 });
      wheel.pivot(Math.cos(a) * 2.68, Math.sin(a) * 2.68, g => -g.t * .16 + .1 * Math.sin(g.t + i), .1).add(path('M-.03 0L.03 0L.03 -.12L.28 -.22L.24 -.6C.15 -.72 -.15 -.72 -.24 -.6L-.28 -.22L-.03 -.12Z'), ['#ff4f7b emi.3', '#4fd6e8 emi.3', '#ffd45e emi.3', '#b07bff emi.3'][i % 4]); } }

  // Four real blocks with sides, standing in front
  for (const [p, x0, x1, a0, a1, h, wall, side, nx, ny] of [[r2, -9.2, -7.5, .15, 1.05, 3.1, '#1f7f9c', '#17647f', 3, 4], [r2, -5.0, -3.1, .15, 1.1, 3.5, '#d43f77', '#a92f68', 3, 4], [r2, .5, 2.2, .15, 1.05, 3.3, '#2659b8', '#1d4698', 3, 4], [r2, 3.2, 4.6, .15, 1, 2.8, '#e36a3c', '#b84d2d', 2, 3]]) {
    const b = p.box(x0, x1, a0, a1, h), w = x1 - x0, d = a1 - a0; b.front.add(rect(-w / 2, 0, w / 2, h - .02), '#1c1348', { z: -2 }); flat(b.front, w, h, nx, ny, wall, { z: -1, on: .8, trim: '#ffe7a3' });
    for (const [s, q] of [['left', b.left], ['right', b.right]]) q.add(facade(d, h, 1, ny, { ww: .4, wh: .5, base: .4, top: .28, side: .1 }), side).add(rect(-d / 2 + .05, .1, d / 2 - .05, h - .1), '#ffb03b emi1.1', { z: -1.2 });
    b.top.add(rect(-w / 2, 0, w / 2, d), side); }

  // The elevated line, and a train that takes the corner
  const via = rig.vfold(-.45, 80), deck = 1.35, tr = '#7b2f6d';
  for (const s of [-1, 1]) { const holes = []; for (let i = 0; i < 6; i++) { const a = [], x = .95 + i * 1.6; for (let k = 0; k <= 10; k++) a.push([x + .58 * Math.cos(Math.PI * k / 10), .5 + .52 * Math.sin(Math.PI * k / 10)]); holes.push([[x - .58, .02], ...a.reverse(), [x + .58, .02]].reverse()); } via.on(s).add(shape([[0, 0], [9.8, 0], [9.8, deck], [0, deck]], ...holes), tr + ' bricks #8a3a7b .3', { kx: s }); via.on(s).add(rect(0, deck - .1, 9.8, deck + .06), '#ff9d5c', { kx: s, z: 1 }); }
  for (let i = 0; i < 6; i++) { const len = 1.66; const car = rig.panel(p => { const x = ((rig.t * 1.7 - i * len) % 34 + 34) % 34 - 12, s = via.on(x); const k = Math.abs(x) < 8.9 ? 1 : 0; p.O = s.at(x, deck + .08, 1.6); p.U = mul(s.U, k); p.V = mul(s.V, k); p.N = s.N; });
    car.add(rrect(-.78, 0, .78, .72, .13), i % 5 ? '#ffe7c9' : '#ff4f5e'); car.add(rect(-.78, .1, .78, .2), '#ff4f5e', { z: 1 }); for (let k = 0; k < 4; k++) car.add(rrect(-.13, .3, .13, .58, .04), '#fff0a0 emi1.8', { x: -.54 + k * .36, z: 1 }); if (!i) car.add(ellipse(.06), '#ffffff emi4', { x: .72, y: .24, z: 1.5 }); }

  // Shops
  const shops = rig.vfold(-1.75, 80), names = ['TEA', 'HOTEL', 'OPEN'], C = ['#ff7a4d', '#28a7a0', '#ffc23d', '#e8447a', '#5b7bff', '#8bcf5a'];
  [[-9.5, -7.6], [-7.5, -5.4], [-5.3, -3.9], [-3.8, -1.9], [-1.8, -.3], [.3, 2], [2.1, 3.6], [3.7, 5.9], [6, 7.6], [7.7, 9.5]].forEach(([a, b], i) => { const p = shops.on(a), w = b - a, x = (a + b) / 2, h = 1.15 + (i * 7 % 4) * .14, c = C[i % 6]; p.add(rect(-w / 2, 0, w / 2, h), c, { x, z: 1 }); p.add(rect(-w / 2 + .14, .12, w / 2 - .5, .58), '#ffe08a emi1.5', { x, z: 1.9, edges: false }); p.add(rect(w / 2 - .42, 0, w / 2 - .14, .62), '#3a1c55', { x, z: 1.9 });
    const aw = p.flap(x, .8, Math.PI, () => 1.1, .13); aw.add(rect(-w / 2 + .05, 0, w / 2 - .05, .42), `#fff6e6 stripes ${c} .3`); if (i % 2) { const t = letters('wide', names[(i >> 1) % 3], .2); const s = p.slide(() => [x - t.width / 2, h + .06], .1); s.add(rrect(-.08, -.05, t.width + .08, .21, .05), '#1c1348'); for (const g of t.list) s.add(g.s, ['#ffd45e emi2', '#ff6f9c emi2', '#8ff0ff emi2'][i % 3], { x: g.x, k: .2, z: 1 }); } });
  // Trees, lamps, traffic, one cat
  const street = rig.vfold(-2.75, 80); for (const s of [-1, 1]) street.on(s).add(rect(.02, 0, 9.7, .07), '#5a3f9a', { kx: s });
  for (const x of [-8.6, -5.6, -2.6, 2.6, 5.6, 8.6]) { street.add(rect(-.03, 0, .03, 1.35), '#130c33', { x, z: 1 }); street.add(rrect(-.13, 1.3, .13, 1.6, .08), '#ffedb0 emi3.2', { x, z: 2 }); street.add(path('M-.2 1.58L.2 1.58L0 1.76Z'), '#130c33', { x, z: 2.4 }); }
  for (const x of [-7.1, -4.1, -1.1, 1.3, 4.1, 7.2]) { street.add(rect(-.035, 0, .035, .6), '#130c33', { x, z: 1 }); street.add(leaf(1.05, .36), r.pick(['#1d9c7c veins #1a8a6d .4', '#2ab08a veins #259c7a .4']), { x, y: .3, z: 2 }); }
  for (const x of [-5.6, 5.6, -.2]) rig.light(l => { l.p = street.on(x).at(x, 1.7, .5); l.c = [3.2 * rig.open, 1.9 * rig.open, .8 * rig.open]; l.r = 2.1; });
  for (let i = 0; i < 5; i++) { const dir = i % 2 ? 1 : -1, sp = 1 + i * .21; const car = rig.panel(p => { const x = dir * (((rig.t * sp + i * 7.3) % 26 + 26) % 26 - 13), s = rig.page.on(x), k = Math.abs(x) < 9.1 ? 1 : 0, M = rig.dir(rig.root, rig.root.th / 2); p.O = mad(s.at(x, -3.33 - dir * .28, 0), M, .12); p.U = mul(s.U, k * dir); p.V = mul(M, k); p.N = mul(s.V, -1); });
    car.add(path('M-.62 0L.62 0C.68 .1 .66 .24 .56 .27L.32 .3C.24 .5 .16 .56 0 .56L-.24 .56C-.4 .54 -.46 .4 -.5 .3L-.62 .28Z'), C[(i * 5 + 1) % 6]); car.add(path('M-.38 .3L.24 .3C.18 .44 .12 .49 0 .49L-.2 .49C-.3 .48 -.36 .4 -.38 .3Z'), '#fff0b8 emi.9', { z: 1 }); for (const w of [-.36, .36]) car.add(ellipse(.12), '#130c33', { x: w, z: 1 }); car.add(ellipse(.05), '#ffffff emi5', { x: .6, y: .17, z: 1 }); }
  { const c = r2.l, x = -7.0, f = r2.flats[1], y = f[2] - .02; const cat = c.slide(() => [x, y], .2); cat.add(path('M-.3 0L.28 0C.3 .3 .2 .5 .06 .6L.14 .9L.04 .82L-.1 .82L-.2 .9L-.18 .6C-.3 .4 -.32 .2 -.3 0Z'), '#120a30', { k: 1.15 }); cat.pivot(.28, .05, g => -.9 + .3 * Math.sin(g.t * 1.7)).add(stroke([[0, 0], [.08, .3], [0, .6]], t => .1 - .05 * t), '#120a30'); for (const s of [-.1, .02]) cat.add(ellipse(.028), '#ffe65c emi3', { x: s, y: .82, z: 1 }); }

  // Moon and airship
  combOn(rig, r0.r, 7.75, 8.9, ball(1.55, { a: '#fff4d2', b: '#f3d9a0', mode: 3, leaves: 36, cells: 14, glow: .55 }));
  const ship = r1.l.slide(g => [-6.9 + .9 * Math.sin(g.t * .13), 9.3 + .18 * Math.sin(g.t * .5)], .6);
  rig.comb({ len: 4.2, leaves: 32, cells: 16, a: '#e9edf7', b: '#ff5a5a', mode: 5, glow: .1, prof: t => .92 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) ** 1.1, place: c => { const k = ship.rise; c.O = ship.O; c.D = ship.U; c.E = ship.V; c.psi = Math.PI * k * k; } });
  ship.add(rrect(-.55, -1.3, .55, -.98, .12), '#ff5a5a'); for (let i = 0; i < 4; i++) ship.add(ellipse(.06), '#ffe9a0 emi2', { x: -.36 + i * .24, y: -1.12, z: 1 }); ship.add(path('M-2.5 -.75L-1.7 -.3L-1.7 .3L-2.5 .75Z'), '#ff5a5a');

  say(rig, ['Towns are flat. That is', 'why people live in flats.'], '#ffd45e');
}
