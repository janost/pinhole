// The sky is a ceiling. The lights are painted on.
import { rng, rect, ellipse, stroke, cloud, path, ring, star, shape, crescent } from '../paper.js';
import { mad } from '../fold.js';
import { ground, say, combOn, ball } from './common.js';

export default function sky(rig) {
  const r = rng(31), gold = '#ffb732 foil.95', pale = '#fff1c9 foil.6';
  ground(rig, '#1a2170');
  for (let i = 0; i < 150; i++) { const x = r.r(-9.6, 9.6), y = r.r(-3.4, 6.2), s = r.r(.05, .2); rig.page.on(x).add(star([4, 5, 8][i % 3], s, s * .42, r() * 3), i % 4 ? '#ffcf6a' : '#8fa8ff', { x: Math.sign(x) * Math.max(.3, Math.abs(x)), y, z: 1 }); }
  // Ceilings, one behind another, each with a smaller opening.
  const arch = (R, inner, n, dep, y0 = 1.1) => { const p = []; p.push([R, 0]); for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI; p.push([Math.cos(a) * R, y0 + Math.sin(a) * R]); } p.push([-R, 0]);
    const q = []; for (let i = 0; i <= n * 10; i++) { const u = i / (n * 10), a = Math.PI * (1 - u), k = inner + dep * (1 - Math.abs(Math.sin(u * n * Math.PI)) ** .7); q.push([Math.cos(a) * k, y0 + Math.sin(a) * k]); } q[0][1] = q[q.length - 1][1] = y0; return shape(p.concat([[-inner - dep, 0]], q, [[inner + dep, 0]])); };
  const v = [5, 4.2, 3.4, 2.6], cols = ['#2f56d8', '#2541b4', '#1d2f8f', '#17226e'], A = v.map(x => rig.vfold(x, 82));
  const back = shape([[8.2, 0], ...Array.from({ length: 61 }, (_, i) => [Math.cos(i / 60 * Math.PI) * 8.2, 1.1 + Math.sin(i / 60 * Math.PI) * 8.2]), [-8.2, 0]]);
  A[0].add(back, '#4d82ff', { sub: 2 }); 
  for (let i = 0; i < 28; i++) { const a = (i + .5) / 28 * Math.PI, b = .034; A[0].add(shape([[Math.cos(a) * 1.5, 1.1 + Math.sin(a) * 1.5], [Math.cos(a - b) * 8.1, 1.1 + Math.sin(a - b) * 8.1], [Math.cos(a + b) * 8.1, 1.1 + Math.sin(a + b) * 8.1]]), i % 2 ? '#7fa8ff' : '#ffdf8e', { z: 1 }); }
  A.forEach((p, i) => { const inner = 5.0 + i * .8, R = 8.3; p.add(arch(R, inner, 9 + i * 2, .55), cols[i] + (i % 2 ? '' : ` hatch ${['#3560e4', '', '#223699'][i]} .45`), { z: 1.6, sub: 2 }); p.add(arch(inner + .85, inner + .56, 9 + i * 2, .1), gold, { z: 2.6 });
    const n = 18 + i * 6; for (let k = 0; k < n; k++) { const a = r.r(.03, .97) * Math.PI, d = r.r(inner + 1.05, R - .3), s = r.r(.06, .2); if (d < inner + 1 || R - d < .3) continue; p.add(star([4, 5, 8][k % 3], s, s * .42, a), k % 3 ? gold : pale, { x: Math.cos(a) * d, y: 1.1 + Math.sin(a) * d, z: 2.7 }); } });
  // Stars and moons on threads
  const hang = (p, x, y, len, i, draw) => { const s = p.on(x).pivot(x, y, g => .07 * Math.sin(g.t * .8 + i * 1.7) * g.open, .22); s.add(rect(-.012, -len, .012, 0), '#ffe9b0'); const d = s.pivot(0, -len, g => .3 * Math.sin(g.t * .6 + i)); draw(d); };
  [[-4.9, 7.9, 1.5, .42, 5], [-3.2, 9.1, 1.1, .3, 8], [-6.3, 6.4, 1.6, .34, 6], [3.4, 9, 1.4, .4, 5], [5.1, 7.8, .9, .28, 8], [6.4, 6.3, 1.7, .4, 5], [-1.6, 9.7, .9, .22, 5], [1.7, 9.7, .7, .24, 6]].forEach(([x, y, l, s, n], i) => hang(A[2 + i % 2], x, y, l, i, d => d.add(star(n, s, s * .45), i % 2 ? gold : pale).add(star(n, s * .5, s * .22), '#fff8e0 emi1.4', { z: 1 })));
  const moon = A[1].l.pivot(-3.9, 5.9, g => .12 * Math.sin(g.t * .5), .5); moon.add(crescent(1.35, .8), '#fff0c4 foil.35', { r: -.35 }); moon.add(path('M-.85 .12C-.75 0 -.62 0 -.52 .12C-.62 .06 -.75 .06 -.85 .12Z'), '#5a3b12', { z: 1, y: .15 }); moon.add(ellipse(.13), '#ffb39a', { x: -.92, y: -.3, z: 1 }); moon.add(path('M-.66 -.5C-.5 -.62 -.36 -.6 -.28 -.46C-.4 -.52 -.52 -.52 -.66 -.5Z'), '#b8402e', { z: 1 });
  const comet = A[1].r.pivot(3.7, 5.0, g => .1 * Math.sin(g.t * .7), .5); [[0, 2.6, .34], [.18, 2.1, .2], [-.16, 1.9, .24]].map(([a, l, w]) => [a, l * .8, w * .85]).forEach(([a, l, w], i) => comet.add(path(`M0 ${-w}C${l * .4} ${-w * .4} ${l * .8} ${w * .8} ${l} ${w * 1.6}C${l * .7} ${w * 1.4} ${l * .3} ${w * 1.1} 0 ${w}Z`), [gold, '#ff8a5c', pale][i], { r: .5 + a, z: i })); comet.add(star(5, .62, .28), pale, { z: 3 });

  // The orrery
  const H0 = 4.55, v0 = .2, sun = [];
  const disc = rig.vane(H0, v0, 90, 'M');
  disc.pivot(0, 0, g => g.t * .12, -.12).add(star(16, 2.15, 1.5), gold, { t: .05 }); disc.pivot(0, 0, g => -g.t * .09 + .1, -.02).add(star(16, 1.85, 1.35), '#ff9a3d', { t: .05 });
  rig.comb({ ...ball(1.32, { a: '#ffd34a', b: '#ff8a1f', mode: 4, leaves: 44, cells: 14, glow: 1.7 }), y: H0, v: v0, spin: g => g.t * .2 });
  rig.light(l => { const h = rig.root, M = rig.dir(h, h.th / 2), k = rig.open; l.p = mad(mad(h.O, M, H0), h.A, v0); l.c = [5.2 * k, 3.3 * k, 1.5 * k]; l.r = 3.6; });
  const orbits = [[2.35, 76, 'A', .5], [3.05, -74, 'A', .34], [3.75, 68, 'A', -.25], [4.35, -80, 'A', .17], [2.75, 32, 'M', .28], [3.9, 118, 'M', -.2]];
  const R = orbits.map(([rad, turn, ax, sp], i) => { const p = rig.vane(H0, v0, turn, ax); p.add(ring(rad + .06, rad - .06, 84), i % 2 ? '#ffe2a0 foil.9' : gold); for (let k = 0; k < 24; k++) if (i > 3) p.add(rect(-.012, rad - .02, .012, rad + .13), gold, { r: k / 24 * Math.PI * 2, z: 1 }); return p.pivot(0, 0, g => g.t * sp + i * 1.9 + .6); });
  const planet = (i, a, s, o, more) => { const rad = orbits[i][0], x = Math.cos(a) * rad, y = Math.sin(a) * rad; combOn(rig, R[i], x, y, ball(s, { leaves: 30, cells: 12, trans: .8, glow: .12, ...o })); more && more(x, y); };
  planet(0, 0, .3, { a: '#d9a27a', b: '#b77d58', mode: 3 }); planet(1, 1, .44, { a: '#ffcf7a', b: '#ff9d6b', mode: 5 }); planet(1, 3.6, .3, { a: '#ff5b3d', b: '#d93b26', mode: 3 });
  planet(3, .4, .78, { a: '#ffdcae', b: '#e88152', mode: 5 }); planet(3, 3.3, .58, { a: '#f3cf86', b: '#e2b25f', mode: 5 }, (x, y) => { R[3].add(ring(1.05, .72, 48), '#ffe2a0 foil.8', { x, y }); }); planet(3, 5.2, .42, { a: '#62d6e8', b: '#3cb0d6', mode: 4 });
  // Third from the sun, and the only one of its kind: a flat one.
  { const x = Math.cos(2.4) * 3.75, y = Math.sin(2.4) * 3.75; R[2].add(ellipse(.62), '#2f8fe0', { x, y, z: .2 }); R[2].add(path('M-.45 .1C-.4 .4 -.1 .5 0 .3C.1 .1 -.1 -.1 -.2 0C-.3 -.4 -.45 -.2 -.45 .1Z'), '#4fc06a', { x, y, z: 1.2 }); R[2].add(path('M.1 -.1C.2 .2 .5 .2 .5 0C.5 -.3 .3 -.5 .2 -.4Z'), '#4fc06a', { x, y, z: 1.2 }); R[2].add(ring(.64, .55, 40), '#ffffff', { x, y, z: 1.2 }); }
  // What the ceiling stands on
  const cl = [[-.6, 1.75, '#3d5fd0', 1], [-1.7, 1.35, '#7f9cf0', 2], [-2.8, .95, '#cfdcff', 3]];
  for (const [vv, h, m, k] of cl) { const p = rig.vfold(vv, 80); for (const s of [-1, 1]) { const q = p.on(s).slide(g => [s * .12 * Math.sin(g.t * .3 + k), 0]); let x = .05; let j = 0; while (x < 9.2) { const w = r.r(2.2, 3.6), hh = h * r.r(.75, 1.3) * (x < 3 ? .8 : 1.15); q.add(cloud(rng(k * 40 + j * 7 + (s > 0 ? 3 : 0)), w, hh, 6), m, { x: s * Math.min(x + w / 2, 9.7 - w / 2), z: j % 3 }); q.add(swirl(), gold, { x: s * Math.min(x + w / 2, 9.7 - w / 2), y: hh * .42, z: j % 3 + 1, k: hh * .3, kx: hh * .3 * (j % 2 ? 1 : -1) }); x += w * .62; j++; } } }
  function swirl() { const p = []; for (let i = 0; i <= 34; i++) { const a = i / 34 * 8.6, k = 1 - i / 34 * .9; p.push([Math.cos(a) * k, Math.sin(a) * k * .86]); } return stroke(p, t => .13 * (1 - t * .7)); }

  say(rig, ['The sky is a ceiling.', 'The lights are painted on.'], '#ffc94f emi.22');
}
