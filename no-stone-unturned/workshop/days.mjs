import { Slab, R, rng } from './lay.mjs';
import { Fig, Flat, disc, spline, limb, arc, oval, petal, rot, shift, scale, letters, TAU, sin, cos, PI, hypot, atan2, abs, min, max } from './draw.mjs';
import { you } from './you.mjs';
import { swim, fly } from './sea.mjs';
import { walk } from './beasts.mjs';

const pick = (rand, a) => a[Math.floor(rand() * a.length)];
const fade = (stops) => (x, y, row, d, rand) => { const r = hypot(x, y) + (rand() - .5) * 3.2; let i = 0; while (i < stops.length - 1 && r > stops[i + 1][0]) i++; const a = stops[i], b = stops[i + 1]; return b && rand() < (r - a[0]) / (b[0] - a[0]) ? b[1] : a[1]; };
const ground = (color, rows = 2) => ({ color, rows });

// The rim is the same every day: a red course, the lettering, and a jewelled border.
function frame(s, text, [field, letter, border, gemA, gemB]) {
  s.clip = [0, 140];
  disc(s, 140, ground((x, y) => hypot(x, y) > 139 ? 'r2' : 'au', 0));
  disc(s, 138, ground((x, y, k, d, rand) => pick(rand, field), 1));
  const f = new Fig(s, -90, 135.6, { rm: 132 }), H = 7.4;
  letters(text, .27, p => f.line(letter, scale(p, H)), (x, y) => f.fill(['au', 'r2'], oval(x * H, y * H, 1.5)));
  // the rest of the band: a vine leaf, a pearl, all the way round
  const half = letters.length && textHalf(text, H) / 131, free = TAU - 2 * half - .12, n = Math.round(free * 131 / 13);
  for (let i = 0; i < n; i++) { const a = -90 + (half + .06 + (i + .5) / n * free) * 180 / PI, g = new Fig(s, a, 132, { rm: 132 }); if (i % 2) g.fill(['au', 'a2'], petal(-4.4, 0, 0, 8.8, 4.4)).dot('r2', 0, 0, 1.1); else { g.fill(['au', gemA, gemB], oval(0, 0, 2.7)); } g.dot('pl', 6.5, 0, 1.2); }
  disc(s, 126, ground((x, y) => { const r = hypot(x, y); return r > 125 || r < 122 ? 'au' : border; }, 0));
  for (let i = 0; i < 64; i++) { const g = new Fig(s, i * 360 / 64, 123.5, { rm: 123.5 }); if (i % 2) g.fill([gemA, gemB], oval(0, 0, 3.2, 1.45)); else for (const u of [-2.4, 0, 2.4]) g.dot('pl', u, 0, 1.5); }
  s.clip = [0, 121];
}
const textHalf = (t, H) => { let m = 0; letters(t, .27, p => { for (const q of p) m = max(m, abs(q[0])); }); return m * H + 3; };

export const days = [
  { // 1
    rings: [16, 45, 82, 121], spin: [0, .05, -.035, .02, 0],
    draw() {
      const s = new Slab(11);
      frame(s, 'LET THERE BE LIGHT · I CANNOT WORK IN THE DARK', [['n0', 'n1', 'n1'], 'y2', 'r1', 'n3', 'n5']);
      disc(s, 121, ground(fade([[82, 'p1'], [90, 'p0'], [97, 'n1'], [106, 'n0'], [114, 'k0'], [121, 'k0']]), 2));
      const rand = rng(5);
      for (let i = 0; i < 48; i++) { const l = i % 2 ? 24 : i % 4 ? 32 : 37; new Fig(s, i * 7.5, 82).fill(i % 2 ? ['r3', 'o1', 'au'] : ['au', 'a2', 'w0'], petal(0, 1, -PI / 2, l, i % 2 ? 4.6 : 6, .24)); }
      for (let i = 0; i < 260; i++) { const a = rand() * TAU, r = 90 + 30 * rand() ** .6; s.dot(r * cos(a), r * sin(a), pick(rand, ['ag', 'pl', 'au', 'n4', 'n3']), .6 + rand() * .7, rand() * 3); }
      disc(s, 82, ground(fade([[45, 'r3'], [54, 'r2'], [66, 'r1'], [76, 'p1'], [82, 'p1']]), 2));
      for (let i = 0; i < 32; i++) {
        const g = new Fig(s, i * 360 / 32, 45, { rm: 60 }), big = i % 2 === 0, L = big ? 35 : 25, w = big ? 6.6 : 4.6;
        g.fill(big ? ['r2', 'o1', 'au', 'a2', 'w0'] : ['p2', 'r3', 'y1', 'y2'], limb([[0, 1, w], [1.6, -L * .25, w], [-1.2, -L * .55, w * .75], [1.4, -L * .8, w * .4], [.2, -L, .3]]));
        g.move(1, (u, v) => v < 2 && v > -38 ? [(-v / 36) ** 2 * 1.5, 0, v * .16 + i * TAU / 8] : null);
        if (!big) g.fill(['au', 'a2'], oval(0, -30.5, 1.5, 2.2));
      }
      disc(s, 45, ground(fade([[16, 'a2'], [30, 'au'], [45, 'a3']]), 2));
      for (let i = 0; i < 24; i++) { const g = new Fig(s, i * 15, 17, { rm: 30 }); g.fill(i % 2 ? ['r2', 'o1', 'y1', 'y2', 'w0'] : ['o1', 'y1', 'y2', 'w0', 'pl'], petal(0, 0, -PI / 2, i % 2 ? 19 : 26.5, i % 2 ? 4.4 : 6.6, .42)); }
      disc(s, 16.5, { ramp: ['r2', 'au', 'a2', 'y2', 'w0', 'pl'] });
      return s;
    },
  },
  { // 2
    rings: [30, 58, 86, 121], spin: [.11, -.03, .012, -.045, 0],
    draw() {
      const s = new Slab(22), rand = rng(8);
      frame(s, 'SKY ABOVE · SEA BELOW · IT LEAKS', [['t0', 't1', 't0'], 'w0', 'n1', 't2', 't4']);
      disc(s, 121, ground((x, y, k, d, r) => pick(r, ['n1', 'n0', 'n1']), 2));
      const wave = [[-13, -2], [-9, 2], [-5, 7.5], [0, 11.5], [5.5, 12.8], [10, 11], [12, 7.6], [10.6, 5], [8, 5.2], [7.4, 7], [5.4, 7.4], [4, 5], [5.5, 2], [10, -.5], [15, -2]];
      [[90.5 + 9, 20, 1, 0], [90.5 + 18, 22, 1.08, .5], [90.5 + 28.5, 24, 1.14, .2]].forEach(([r0, n, k, o], t) => {
        for (let i = 0; i < n; i++) {
          const g = new Fig(s, (i + o) * 360 / n, r0, { rm: r0 - 4, k });
          g.fill([['w0', 't4', 't3', 't2', 't1', 't0'], ['w0', 'n5', 'n4', 'n3', 'n2', 'n1'], ['w0', 't4', 't3', 'n4', 'n3', 'n2', 'n1']][t], spline(wave));
          for (const [x, y] of [[13.6, 9.6], [14.6, 6.4], [11.4, 13.4]]) g.dot('w0', x, y, .9);
          g.move(1, (u, v) => abs(u) < 12 && v > -3 && v < 16 ? [1.5 * sm(v, -2, 10) * sm(12 - abs(u), 0, 5), 0, i * TAU / 2 + t * 2.1] : null);
        }
      });
      const b = new Fig(s, -90 + 21, 116, { rm: 112 }); // the bucket
      b.fill(['b0', 'b2', 'b3', 'b3'], [[-7, 13], [7, 13], [5.4, 0], [-5.4, 0]]).fill(['k0', 'n3'], oval(0, 13, 7, 2.4));
      b.line('au', [[-6.3, 8.6], [0, 7.6], [6.3, 8.6]]).line('au', [[-5.6, 3], [0, 2], [5.6, 3]]).line('s3', arc(0, 13, 7.6, 9, 0, 180), .9);
      disc(s, 86, ground(fade([[58, 'n4'], [66, 'n5'], [76, 't4'], [86, 't3']]), 2));
      for (let t = 0; t < 3; t++) for (let i = 0; i < 28; i++) { const g = new Fig(s, (i + t / 3) * 360 / 28, 62 + t * 8, { rm: 66 + t * 8 }), gold = (i * 3 + t) % 7 === 0; g.fill(gold ? ['r3', 'au', 'a2'] : ['n1', 'n3', 'w0'], petal(0, 1.4, -PI / 2, 8.4, 4, .72)); }
      disc(s, 58.5, ground((x, y, k, d, r) => pick(r, ['n2', 'n3', 'n2']), 3));
      const cloud = (n, r, q, o, ramp) => { for (let i = 0; i < n; i++) { const g = new Fig(s, (i + o) * 360 / n, r); g.fill(ramp, oval(0, 0, q)); } };
      cloud(20, 50.4, 7.4, 0, ['w0', 'n5', 'n4', 'n3', 'n2', 'n1']);
      cloud(17, 44, 7.4, .5, ['w0', 'p4', 'p3', 'p2', 'p1', 'p0']);
      cloud(14, 37.4, 7.6, 0, ['w0', 'y2', 'y1', 'o1', 'r3', 'r2']);
      cloud(11, 31, 7.4, .5, ['w0', 't4', 't3', 't2', 't1']);
      disc(s, 30, ground((x, y, k, d, r) => pick(r, ['n1', 'n1', 'n2']), 1));
      for (let i = 0; i < 6; i++) { const p = []; for (let j = 0; j <= 9; j++) { const t = j / 9, r = 1.5 + 28 * t, a = i * TAU / 6 + 2.6 * Math.log(r + 2.5); p.push([r * cos(a), r * sin(a), .8 + 8.2 * t * (1.25 - t * .62)]); } new Flat(s).fill(i % 2 ? ['w0', 'n5', 'n4', 'n3', 'n2'] : ['w0', 't4', 't3', 't2', 't1'], limb(p)); }
      disc(s, 4, ['pl']); s.regions.at(-1).ramp = ['w0', 'au', 'a2'];
      return s;
    },
  },
  { // 3
    rings: [30, 57, 121], spin: [.05, -.03, .012, 0],
    draw() {
      const s = new Slab(33), rand = rng(3);
      frame(s, 'I ONLY ASKED FOR GRASS', [['g0', 'g1', 'g0'], 'y2', 'r1', 'g2', 'g4']);
      disc(s, 121, ground((x, y, k, d, r) => pick(r, ['au', 'au', 'a2', 'a4']), 2));
      for (let i = 0; i < 24; i++) new Fig(s, i * 15 + 7.5, 124).fill(i % 2 ? ['g3', 'g2', 'g2', 'g1', 'g1', 'g0'] : ['g4', 'g3', 'g2', 'g1', 'g1', 'g0'], oval(0, 0, 18 + 3 * (i % 3), 13 + (i % 2) * 3));
      for (let i = 0; i < 24; i++) new Fig(s, i * 15, 129).fill(['g4', 'g3', 'g3', 'g2', 'g1', 'g1', 'g0'], oval(0, 0, 19, 15 + 2 * (i % 2)));
      for (let i = 0; i < 8; i++) tree[i % 4](new Fig(s, i * 45 - 90, 112, { rm: 86, k: 1.14 }), i, rand);
      for (let i = 0; i < 8; i++) shrub(new Fig(s, i * 45 - 67.5, 112, { rm: 98 }), i);
      for (let i = 0; i < 64; i++) { if (i % 8 === 0) continue; const g = new Fig(s, i * 360 / 64 - 90, 119, { rm: 113 }); flower[i * 5 % 4](g, 5 + rand() * 7, i); }
      disc(s, 57.5, ground((x, y, k, d, r) => pick(r, ['n1', 'n2', 'n1']), 2));
      const N = 8, vine = []; for (let i = 0; i <= N * 40; i++) { const a = i / (N * 40) * TAU; vine.push([(44 + 7 * sin(a * N)) * cos(a), (44 + 7 * sin(a * N)) * sin(a)]); }
      const flat = new Flat(s);
      for (let i = 0; i < 2 * N; i++) {
        const a = (i + .5) / (2 * N) * 360, out = i % 2 === 0, g = new Fig(s, a, 44, { rm: 44 }), q = out ? 1 : -1; // the scroll swings out, the fruit hangs in the hollow
        const sp = []; for (let j = 0; j <= 30; j++) { const t = j / 30, r = 6.8 * (1 - t * .8), b = PI * (.95 + 2.5 * t); sp.push([-r * cos(b) * .95 - .6, q * (4.2 - r * sin(b)), .9 + 1.5 * (1 - t)]); }
        g.fill(['g3', 'g4'], limb(sp, 2));
        if (i % 4 < 2) for (const [x, y] of [[-1.7, 6], [0, 6], [1.7, 6], [-.9, 4.5], [.9, 4.5], [0, 3]]) g.dot(out ? 'p3' : 'r3', x - .6, q * y, 1.5);
        else g.fill(['r2', 'r3', 'y1'], ...[0, 1, 2, 3, 4].map(j => petal(-.6, q * 4.4, j * TAU / 5, 3.4, 2.8)));
        for (const b of [.5, 2.2]) g.fill(['g4', 'g3', 'g2'], petal(6.6, q * 1, q * (b + .5), 5.6, 3.2));
      }
      flat.fill(['g3', 'g4'], ...vineBand(vine));
      disc(s, 30, ground((x, y, k, d, r) => pick(r, ['a2', 'au']), 1));
      for (const [n, r, w, o, ramp] of [[12, 28.5, 12, 0, ['r1', 'r2', 'r3', 'o1', 'y1']], [10, 21.5, 10.6, .5, ['w0', 'p4', 'p3', 'p2', 'r2']], [8, 14.5, 9, 0, ['r1', 'r2', 'r3', 'y1', 'y2']]]) for (let i = 0; i < n; i++) flat.fill(ramp, petal(0, 0, (i + o) / n * TAU, r, w, .66));
      flat.fill(['b1', 'au', 'a2', 'g3'], oval(0, 0, 5));
      return s;
    },
  },
  { // 4
    rings: [35, 49, 65, 83, 102, 121], spin: [0, .06, -.045, .035, -.02, .014, 0],
    draw() {
      const s = new Slab(44), rand = rng(9), sky = ground((x, y, k, d, r) => pick(r, ['n1', 'n1', 'n1', 'n2', 'n0']), 1);
      frame(s, 'SUN AND MOON · THE STARS ARE OFFCUTS', [['p0', 'p1', 'p0'], 'y2', 'n0', 'n4', 'n5']);
      const star = (g, q, gold) => { // eight single rows of stones and a pearl
        for (let j = 0; j < 8; j++) { const a = j * PI / 4 + PI / 2, l = j % 2 ? q * .68 : q, z = max(.8, q * .15), n = max(2, Math.round((l - q * .2) / z)); for (let i = 0; i < n; i++) { const r = q * .2 + z * (i + .55), t = i / (n - 1 || 1); g.turned(gold ? (t < .3 ? 'w0' : t < .55 ? 'a2' : t < .85 ? 'au' : 'a3') : (t < .5 ? 'pl' : 'ag'), r * cos(a), r * sin(a), z * (1.25 - .55 * t), a); } }
        g.dot(gold ? 'w0' : 'pl', 0, 0, q * .3); };
      const bits = (r0, r1, n) => { for (let i = 0; i < n; i++) { const a = rand() * TAU, r = r0 + 1 + (r1 - r0 - 2) * rand(); s.dot(r * cos(a), r * sin(a), pick(rand, ['ag', 'ag', 'pl', 'au', 'n4']), .5 + rand() * .6, rand() * 3); } };
      disc(s, 121, sky); bits(102, 121, 90); for (let i = 0; i < 30; i++) star(new Fig(s, i * 12, 111.5), i % 2 ? 5.6 : 8.6, i % 2 === 0);
      disc(s, 102, ground((x, y, k, d, r) => pick(r, ['n0', 'n0', 'k0', 'n1']), 1)); bits(83, 102, 80);
      for (let i = 0; i < 16; i++) { // the month
        const g = new Fig(s, i * 22.5 - 90, 92.5, { rm: 92.5 }), f = cos(i / 16 * TAU), q = 8, lit = i <= 8;
        g.fill(['n2', 'n1', 'n1'], oval(0, 0, q));
        const edge = [...arc(0, 0, q, q, -90, 90, 20), ...arc(0, 0, q * f, q, 90, -90, 20)]; if (i) g.fill({ color: (x, y, k, d, r) => k === 0 ? 'w0' : pick(r, ['ag', 'ag', 'pl', 's3']) }, lit ? edge : scale(arc(0, 0, q, q, -90, 90, 20), -1, 1).concat(scale(arc(0, 0, q * f, q, 90, -90, 20), -1, 1)));
      }
      disc(s, 83, sky); bits(65, 83, 60); for (let i = 0; i < 22; i++) if (i !== 5 && i !== 6) star(new Fig(s, i * 360 / 22, 74), i % 2 ? 7.2 : 4.6, i % 2);
      const c = new Fig(s, 5.5 * 360 / 22 - 2, 74, { rm: 74 }); // a comet, passing
      for (let i = -2; i <= 2; i++) c.fill(i % 2 ? ['a3', 'au'] : ['au', 'a2', 'y2'], limb([[7, i * .8, 2.2], [0, i * 1.4, 2.6], [-10, i * 2.4, 1.6], [-20 + abs(i) * 3, i * 3.6 + 1, .4]])); star(new Fig(s, 5.5 * 360 / 22 + 5, 74), 6, true);
      disc(s, 65, sky); bits(49, 65, 40); for (let i = 0; i < 18; i++) star(new Fig(s, i * 20, 57), i % 2 ? 4 : 6.2, i % 2 === 0);
      disc(s, 49, sky); bits(35, 49, 26); for (let i = 0; i < 14; i++) star(new Fig(s, i * 360 / 14, 42), i % 2 ? 5.2 : 3.4, i % 2);
      disc(s, 35, ground((x, y, k, d, r) => pick(r, x < 0 ? ['n3', 'n4', 'n3'] : ['n0', 'p0', 'n0']), 1));
      const f = new Flat(s);
      for (let i = 0; i < 20; i++) { const a = (i + .5) / 20 * TAU, sun = cos(a) < 0; if (i % 2) f.fill(sun ? ['r2', 'o1', 'au', 'a2'] : ['n4', 'ag', 'w0'], petal(18 * cos(a), 18 * sin(a), a, 16, 6.4, .3)); else f.fill(sun ? ['r1', 'r3', 'y1'] : ['n3', 'n5', 'ag'], limb([0, .33, .66, 1].map((t, j) => [(19 + 12 * t) * cos(a + [0, .08, -.08, .03][j]), (19 + 12 * t) * sin(a + [0, .08, -.08, .03][j]), [5, 4, 2.6, .4][j]]))); }
      const seam = spline([[0, 21], [-2.5, 13], [1.4, 4], [-.6, -4], [2, -11], [0, -21]], false);
      f.fill({ size: .8, color: (x, y, k, d, r) => k === 0 ? 'r2' : k === 1 ? 'o1' : pick(r, ['au', 'a2', 'au', 'y1']) }, oval(0, 0, 20.4));
      f.fill({ size: .8, color: (x, y, k, d, r) => k === 0 ? 'n2' : k === 1 ? 'n5' : pick(r, ['ag', 'ag', 'pl', 's3']) }, [...seam, ...arc(0, 0, 20.4, 20.4, -90, 90, 40)]);
      // one face between them: he is awake, she is not
      f.line('r2', spline([[-13, 8.4], [-9.5, 10.6], [-5, 9.6], [-2.4, 6.4], [-2.4, -1.4]], false), .8).line('n2', spline([[13, 8], [9.5, 9.8], [5, 9], [2.8, 6.2]], false), .8);
      f.fill({ ramp: ['k0', 'w0', 'w0'], size: .7 }, petal(-13, 4.2, 0, 9.4, 5.4)).fill({ ramp: ['r1', 'k0'], size: .7 }, oval(-8.2, 4.4, 1.7));
      f.line('n1', arc(8.4, 5.6, 4.6, 2.8, 190, 350), .8); for (const x of [5.2, 7.4, 9.6, 11.8]) f.line('n1', [[x, 2.8 - (x === 5.2 || x === 11.8 ? -.5 : 0)], [x + (x - 8.4) * .25, 1]], .6);
      f.line('r1', spline([[-2.4, -1.2], [-3, -3], [-1, -3.8], [1.8, -3]], false), .8);
      f.fill({ ramp: ['r1', 'r2', 'r3'], size: .7 }, spline([[-5.6, -8.4], [-2, -7], [0, -7.6], [2, -7], [5.6, -8], [2.4, -11], [-2.2, -11.2]]));
      f.fill({ ramp: ['r3', 'o1'], size: .8 }, oval(-11.5, -3.6, 2.6)).fill({ ramp: ['n5', 'p4'], size: .8 }, oval(11.5, -3.6, 2.6));
      return s;
    },
  },
  { // 5
    rings: [24, 60, 68, 93, 121], spin: [0, -.075, 0, .035, -.05, 0],
    draw() {
      const s = new Slab(55), rand = rng(4);
      frame(s, 'FISH AND FOWL · NONE OF THEM KEEPS STILL', [['r0', 'r1', 'r0'], 'y2', 'g1', 'r2', 'r3']);
      disc(s, 121, ground(fade([[93, 't2'], [103, 't1'], [113, 't0'], [121, 'n0']]), 3));
      for (let i = 0; i < 90; i++) { const a = rand() * TAU, r = 94 + 25 * rand(); s.dot(r * cos(a), r * sin(a), pick(rand, ['t3', 't4', 'n4', 'pl']), .5 + rand() * .6, rand() * 3); }
      swim(s, rand);
      disc(s, 93, ground(fade([[68, 't4'], [76, 't3'], [86, 't2'], [93, 't2']]), 2));
      for (let t = 0; t < 2; t++) for (let i = 0, n = 26 + t * 4; i < n; i++) {
        const g = new Fig(s, (i + t * .5) * 360 / n, 75 + t * 11.4, { rm: 74 + t * 11.4, flip: false }), ramp = [['r1', 'r3', 'o1', 'y1'], ['n0', 'n3', 'n5', 'w0'], ['n0', 'ag', 'pl'], ['r1', 'o1', 'w0']][(i + t) % 4];
        g.fill(ramp, limb([[7, 0, .8], [4, .2, 4.2], [0, 0, 5], [-4, 0, 1.7], [-5, 0, 1.4]]), [[-4.4, .4], [-8, 3.4], [-7, 0], [-8, -3.4], [-4.4, -.4]]).dot('k0', 4.6, .8, .9);
        g.move(3, (u, v) => u < 6 && u > -10 && abs(v) < 4.5 ? [0, .22 + .9 * sm(4 - u, 0, 11), u * .33 + i * 1.7] : null);
      }
      disc(s, 68, ground((x, y) => { const r = hypot(x, y); return r > 67 ? 'w0' : r < 61 ? 'w0' : 'n3'; }, 0));
      for (let i = 0; i < 32; i++) new Fig(s, i * 360 / 32, 67, { rm: 64 }).fill({ ramp: ['w0', 'n5'], size: .9 }, spline([[-7, 0], [-3.6, 1], [-1.6, 3.6], [1, 5.6], [4, 5], [4.6, 2.8], [2.8, 2], [2, 3.2], [1, 2], [2.4, 0]]));
      disc(s, 60, ground((x, y, k, d, r) => pick(r, ['au', 'au', 'a2', 'au', 'a4']), 2));
      fly(s, rand);
      disc(s, 24, ground((x, y, k, d, r) => pick(r, ['n4', 'n5', 'n4']), 1));
      const f = new Flat(s);
      f.fill(['b0', 'b1', 'b2', 'b1'], oval(0, 0, 20.5));
      for (let i = 0; i < 46; i++) { const a = rand() * TAU, r = 16 + rand() * 4, b = a + PI / 2 + (rand() - .5) * .9, l = 4 + rand() * 4; f.line(pick(rand, ['b3', 'b4', 'b2', 'a4', 'b0']), [[r * cos(a) - l * cos(b), r * sin(a) - l * sin(b)], [r * cos(a) + l * .6 * cos(b), r * sin(a) + l * .6 * sin(b)]], .8); }
      f.fill(['b0', 'b1', 'b0'], oval(0, 0, 14));
      [[-5.4, 3.6, .5, 0], [5.4, 4, -.4, 1], [0, -5.4, 1.5, 2]].forEach(([x, y, a, j]) => {
        f.fill({ color: (X, Y, k, d, r) => k === 0 ? 's2' : r() < .16 ? 'b2' : k === 1 ? 'n5' : j === 1 ? 'pl' : 'w0', size: .85 }, oval(x, y, 6.6, 5, a));
        f.move(j === 2 ? 5 : 2, (u, v) => hypot(u - x, v - y) < 6.6 ? [-(v - y) * .08, (u - x) * .08, j * 2] : null);
      });
      f.line('k0', [[-2.4, -2.6], [-.8, -5], [.4, -3.8], [1.8, -6.4]], .6); // this one is on its way
      return s;
    },
  },
  { // 6
    rings: [65, 72, 121], spin: [0, .1, -.022, 0],
    draw() {
      const s = new Slab(66), rand = rng(6);
      frame(s, 'BEASTS OF EVERY KIND · AND YOU, LOOKING UP', [['n0', 'n1', 'n0'], 'y2', 'p0', 'r2', 'o1']);
      disc(s, 121, ground((x, y, k, d, r) => pick(r, ['au', 'au', 'a2', 'a4', 'au']), 2));
      for (let i = 0; i < 30; i++) new Fig(s, i * 12 + 5, 128).fill(i % 2 ? ['g3', 'g2', 'g1', 'g1'] : ['g4', 'g2', 'g1', 'g0'], oval(0, 0, 17, 13));
      walk(s, rand);
      disc(s, 72, ground((x, y) => { const r = hypot(x, y); return r > 71 || r < 66 ? 'r2' : 'n1'; }, 0));
      for (let i = 0; i < 48; i++) { const g = new Fig(s, i * 7.5, 68.5, { rm: 68.5 }); if (i % 3) g.fill(['pl'], oval(0, 0, 1.6)); else g.fill(['au', 'r2', 'r3'], oval(0, 0, 3.4, 2.1)); }
      disc(s, 65, ground((x, y, k, d, r) => pick(r, ['n2', 'n2', 'n1', 'n3']), 2));
      you(s, rand);
      return s;
    },
  },
];
const vineBand = p => p.slice(1).map((b, i) => { const a = p[i], l = hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l * .95, (b[0] - a[0]) / l * .95]; return [[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]]; });
const sm = (x, a, b) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const tree = [
  (g, i) => { // palm
    g.fill(['b0', 'b2', 'b3', 'b2'], limb([[0, 0, 5], [-1, 12, 3.8], [1, 24, 3.2], [.5, 34, 3]]));
    for (let j = 0; j < 9; j++) { const a = PI * (j / 8 * 1.24 - .12), L = 19, x = cos(a), y = sin(a), q = []; for (let k = 0; k <= 5; k++) { const t = k / 5; q.push([.5 + x * L * t, 34 + y * L * t * .9 - 11 * t * t * (.35 + abs(x)), [2, 5, 5.4, 4.4, 2.8, .4][k]]); } g.fill(j % 2 ? ['g1', 'g3', 'g4'] : ['g0', 'g2', 'g3'], limb(q)); }
    for (const x of [-5, 5.6]) for (let k = 0; k < 9; k++) g.dot(k % 3 ? 'o1' : 'r3', x + (k % 3 - 1) * 1.5, 31 - (k / 3 | 0) * 1.6, 1.4);
    g.move(1, (u, v) => v > 8 && v < 52 && abs(u) < 24 ? [2.2 * sm(v, 8, 46) * sm(24 - abs(u), 0, 5), 0, i] : null);
  },
  (g, i) => { // cypress, in pairs
    for (const [x, h, w] of [[-9, 34, 10], [8, 43, 12]]) { g.fill(['b1', 'b2'], limb([[x, 0, 3], [x, 9, 2.4]])); g.fill(['g0', 'g1', 'g2', 'g3', 'g3', 'g2'], limb([[x, 6, 2], [x, 11, w * .8], [x, 19, w], [x, h * .72, w * .62], [x + .6, h, .5]])); g.move(1, (u, v) => abs(u - x) < 9 && v > 6 && v < h + 7 ? [2.2 * sm(v, 6, h) * sm(9 - abs(u - x), 0, 5) * sm(h + 7 - v, 0, 6), 0, i] : null); }
  },
  (g, i, rand) => { // oranges
    g.fill(['b0', 'b2', 'b3'], limb([[0, 0, 5.4], [-1, 9, 4], [0, 18, 4.4]]), limb([[0, 13, 3], [-7, 22, 2]]), limb([[0, 13, 3], [8, 23, 2]]));
    for (const [x, y, r] of [[-10, 26, 8], [10, 26, 8], [0, 22, 7], [-7, 36, 8], [7, 37, 8], [0, 43, 7], [0, 31, 9]]) g.fill(['g0', 'g1', 'g2', 'g3', 'g2', 'g2'], oval(x, y, r));
    for (const [x, y] of [[-11, 25], [11, 27], [-6, 36], [7, 37], [0, 29], [-3, 22], [5, 21], [0, 44], [-13, 31], [13, 33]]) g.fill(['r3', 'o1', 'y1'], oval(x, y, 2.3));
    g.move(1, (u, v) => v > 12 && v < 53 && abs(u) < 21 ? [1.3 * sm(v, 12, 40) * sm(21 - abs(u), 0, 5), 0, i * 1.3] : null);
  },
  (g, i) => { // the one with ideas
    g.fill(['b0', 'b1', 'r1', 'b2'], limb([[0, 0, 7], [0, 10, 4.6], [0, 22, 4], [0, 36, 2.4], [0, 43, 1.2]]));
    for (const [y, s, q] of [[15, 1, 8.4], [15, -1, 8.4], [27, 1, 7.4], [27, -1, 7.4], [37, 1, 5.6], [37, -1, 5.6]]) {
      const p = []; for (let j = 0; j <= 40; j++) { const t = j / 40, r = q * (1 - .82 * t), a = PI * (1 + 3 * t); p.push([s * (q * 1.05 + r * cos(a)), y + 2 - r * sin(a)]); }
      g.line('b1', p); g.fill(['r2', 'r3'], oval(s * q * 1.05, y + 2, 1.7));
      for (let k = 0; k < 6; k++) { const a = PI * (.85 - k * .3); g.fill(['g1', 'g3', 'g4'], petal(s * (q * 1.05 + (q + .4) * cos(a)), y + 2 + (q + .4) * sin(a), s > 0 ? a : PI - a, 4.6, 2.6)); }
    }
  },
];
const shrub = (g, i) => { // lilies and thistles between the trees
  for (const [x, h, a] of [[-6, 15, .3], [0, 22, 0], [6, 14, -.3]]) {
    g.line('g2', spline([[x * .3, -1], [x * .7, h * .5], [x, h]], false), 1); for (const q of [-1, 1]) g.fill(['g1', 'g3', 'g4'], petal(x * .6, h * .4, PI / 2 + q * .8 + a, 6, 3));
    if (i % 2) g.fill(['p2', 'p4', 'w0'], ...[-.75, 0, .75].map(b => petal(x, h, PI / 2 + b + a, 7, 3.4, .6))); else g.fill(['r1', 'r3', 'y1'], oval(x, h + 2, 3.4)).fill(['w0'], ...[0, 1, 2, 3].map(j => petal(x, h + 2, j * PI / 2 + .8, 2.6, 1.4)));
  }
  g.move(1, (u, v) => abs(u) < 11 && v > 0 && v < 31 ? [1.5 * sm(v, 0, 22) * sm(11 - abs(u), 0, 3), 0, i * 2 + u * .05] : null);
};
const flower = [
  (g, h, i) => { g.line('g4', [[0, -2], [.6, h * .5], [0, h]], .8); g.fill({ ramp: ['w0', 'w0'], size: .9 }, ...[0, 1, 2, 3, 4, 5].map(j => petal(0, h, j * TAU / 6, 3.4, 2))); g.dot('y1', 0, h, 1.3); nod(g, h, i); },
  (g, h, i) => { g.line('g4', [[0, -2], [-.6, h * .5], [0, h]], .8); g.fill(['r1', 'r2', 'r3'], oval(-1.4, h + .8, 2, 2.4), oval(1.4, h + .8, 2, 2.4)).dot('k0', 0, h, 1); nod(g, h, i); },
  (g, h, i) => { g.line('g3', [[0, -2], [0, h + 2]], .8); for (let j = 0; j < 4; j++) for (const s of [-1, 1]) g.dot(['n4', 'p3', 'p2', 'n5'][j], s * (1.6 - j * .25), h - 2 + j * 1.5, 1.2); nod(g, h, i); },
  (g, h, i) => { g.fill(['w1', 'w0'], limb([[0, -1, 2.4], [0, h * .5, 1.8]])); g.fill(['r1', 'r2', 'r2'], [...arc(0, h * .5, 3.6, 3.4, 0, 180), [0, h * .5 - .4]]); g.dot('w0', -1.5, h * .5 + 1.4, .9).dot('w0', 1, h * .5 + 1.9, .9); },
];
const nod = (g, h, i) => g.move(2, (u, v) => abs(u) < 4 && v > 0 && v < h + 5 ? [1.1 * sm(v, 0, h) * sm(4 - abs(u), 0, 2), 0, i] : null);
