// Lights every room and writes ../light.bin (one RGB triple per vertex) and ../walls.png (the lightmap pages, stacked).
// node bake.mjs [samples] [scratch directory]. Needs gcc and ImageMagick.
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { MAT } from '../js/geo.js';
import { SETS, LM, TAG, room, box, lump, W, D, TOP, T, DOOR } from '../js/rooms.js';
const here = new URL('.', import.meta.url).pathname, spp = +(process.argv[2] || 256), tmp = process.argv[3] || here + 'scratch'; mkdirSync(tmp, { recursive: true });
execFileSync('gcc', ['-O3', '-march=native', '-ffast-math', '-fopenmp', here + 'bake.c', '-o', tmp + '/bake', '-lm']);
const ALB = { trim: .72, wall: .5, boards: .32, rug: .3, blanket: .4, linen: .82, dark: .1, wood: .3, brass: .45, curtain: .4, china: .8, iron: .07, leather: .25, leaf: .22, clay: .4, cloth: .4, mirror: .3, cut: .6, ink: .03, paper: .8, keys: .7, ceiling: .8, tile: .4, void: .02, duck: .5 };
const name = Object.fromEntries(Object.entries(MAT).map(([k, v]) => [v, k]));
// Seen from both sides, but only ever from the front: these take their light on the side that faces out.
const THIN = new Set([MAT.water, MAT.leaf, MAT.curtain, MAT.linen, MAT.blanket, MAT.paper, MAT.picture, MAT.mirror, MAT.rug]);
const lift = g => { const p = g.p.slice(); for (let i = 0; i < g.count; i++) if (g.tg[i] === TAG.blanket) p[i * 3 + 1] += lump(p[i * 3], p[i * 3 + 2]); return p; };
const page = LM.w * LM.h, walls = Buffer.alloc(page * SETS.length * 3), MAXD = 6, MAXI = 2, MAXA = 1.6, out = [];
let ds = 1; const dither = () => { ds = Math.imul(ds, 1664525) + 1013904223 | 0; return (ds >>> 8) / 16777216 - .5; };
// Cube roots keep the dark end smooth in eight bits; a little dither hides what is left.
const enc = (x, m) => Math.max(0, Math.min(255, Math.round(255 * Math.cbrt(Math.max(0, x) / m) + dither())));
for (let s = 0; s < SETS.length; s++) {
  const L = [2, 1, 0].map(q => room(s, q)), g = L[0].g, sh = box(SETS[s] === 'lobby').g, tris = [], t0 = Date.now();
  for (const m of [g, sh]) { const p = lift(m); for (let i = 0; i < m.ix.length; i += 3) { const v = m.ix.slice(i, i + 3), mt = m.mt[v[0]]; if (mt === MAT.bulb || mt === MAT.water || m.tg[v[0]] === TAG.hole || m.tg[v[0]] === TAG.hatch) continue; for (const k of v) tris.push(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]); for (let a = 0; a < 3; a++) tris.push(v.reduce((q, k) => q + m.n[k * 3 + a], 0)); tris.push(ALB[name[mt]] ?? .4, mt === MAT.shade ? 1 : mt === MAT.pane ? 2 : THIN.has(mt) ? 3 : 0); } }
  const pts = [], texel = [];
  const k = LM.k, area = (r, w, h, f) => { for (let j = -2; j <= h * k + 1; j++) for (let i = -2; i <= w * k + 1; i++) { const a = Math.max(.005, Math.min(w - .005, (i + .5) / k)), b = Math.max(.005, Math.min(h - .005, (j + .5) / k)); texel.push((r[1] + j) * LM.w + r[0] + i); pts.push(...f(a, b)); } };
  const inx = a => Math.max(T + .01, Math.min(W - T - .01, a));
  area(LM.back, W, TOP, (a, b) => [inx(a), b, -D, 0, 0, 1]); area(LM.floor, W, D, (a, b) => [inx(a), 0, -b, 0, 1, 0]); area(LM.ceil, W, D, (a, b) => [inx(a), TOP, -b, 0, -1, 0]);
  area(LM.left, D, TOP, (a, b) => [T, b, -a, 1, 0, 0]); area(LM.right, D, TOP, (a, b) => [W - T, b, -a, -1, 0, 0]);
  for (const { g: m } of L) { const p = lift(m); for (let i = 0; i < m.count; i++) { let k = THIN.has(m.mt[i]) && m.n[i * 3 + 1] * .35 + m.n[i * 3 + 2] < 0 ? -1 : 1; pts.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], k * m.n[i * 3], k * m.n[i * 3 + 1], k * m.n[i * 3 + 2]); } }
  const nt = tris.length / 14, np = pts.length / 6, buf = Buffer.alloc(4 + 16 + nt * 56 + 4 + np * 24); buf.writeInt32LE(nt, 0); new Float32Array(buf.buffer, buf.byteOffset + 4, 4).set([...L[0].bulb, .035]);
  Buffer.from(new Float32Array(tris).buffer).copy(buf, 20); buf.writeInt32LE(np, 20 + nt * 56); Buffer.from(new Float32Array(pts).buffer).copy(buf, 24 + nt * 56);
  writeFileSync(`${tmp}/s.bin`, buf); execFileSync(tmp + '/bake', [`${tmp}/s.bin`, `${tmp}/o.bin`, String(spp)], { env: { ...process.env, OMP_NUM_THREADS: process.env.THREADS || '6' } });
  const o = readFileSync(`${tmp}/o.bin`), R = new Float32Array(o.buffer, o.byteOffset, np * 4);
  // Points buried in other things take their light from their neighbours.
  const heal = (from, n, near) => { let bad = []; for (let i = 0; i < n; i++) if (R[(from + i) * 4 + 3] > .3) bad.push(i); for (let it = 0; it < 24 && bad.length; it++) { const set = new Set(bad), next = [], w = []; for (const i of bad) { const a = [0, 0, 0]; let c = 0; for (const j of near(i)) if (j >= 0 && !set.has(j)) { for (let e = 0; e < 3; e++) a[e] += R[(from + j) * 4 + e]; c++; } if (c) w.push([i, a.map(x => x / c)]); else next.push(i); } if (!w.length) break; for (const [i, a] of w) for (let e = 0; e < 3; e++) R[(from + i) * 4 + e] = a[e]; bad = next; } return bad.length; };
  const where = new Map(texel.map((t, i) => [t, i])); heal(0, texel.length, i => [1, -1, LM.w, -LM.w].map(d => where.get(texel[i] + d) ?? -1));
  // the walls get a light blur, they are the noisiest thing in the room
  const T0 = R.slice(0, texel.length * 4); texel.forEach((t, i) => { for (let e = 0; e < 3; e++) { let a = 0, w = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const j = where.get(t + y * LM.w + x), q = (x ? 1 : 2) * (y ? 1 : 2); if (j !== undefined) { a += q * T0[j * 4 + e]; w += q; } } walls[(s * page + t) * 3 + e] = enc(a / w, [MAXD, MAXI, MAXA][e]); } });
  let at = texel.length;
  for (const { g: m } of L) { const near = Array.from({ length: m.count }, () => new Set()); for (let i = 0; i < m.ix.length; i += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) near[m.ix[i + a]].add(m.ix[i + b]); const left = heal(at, m.count, i => near[i]); const b = Buffer.alloc(m.count * 3); for (let i = 0; i < m.count; i++) for (let e = 0; e < 3; e++) b[i * 3 + e] = enc(R[(at + i) * 4 + e], [MAXD, MAXI, MAXA][e]); out.push(b); at += m.count; if (left > 50) console.log('  buried', left); }
  let q = [0, 0, 0]; for (let i = 0; i < texel.length; i++) for (let e = 0; e < 3; e++) q[e] += R[i * 4 + e] / texel.length; console.log(SETS[s], nt, 'triangles', np, 'points', ((Date.now() - t0) / 1000).toFixed(1) + 's', 'mean', q.map(x => x.toFixed(3)).join(' '));
}
writeFileSync(here + '../light.bin', Buffer.concat(out));
writeFileSync(`${tmp}/w.rgb`, walls); execFileSync('magick', ['-size', `${LM.w}x${LM.h * SETS.length}`, '-depth', '8', `rgb:${tmp}/w.rgb`, here + '../walls.png']);
