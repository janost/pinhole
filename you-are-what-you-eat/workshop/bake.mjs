// bake.mjs <out>: sculpts the larder, the head and the packing into larder.pack.
// To run it: npm i meshoptimizer, then node workshop/bake.mjs larder.pack
// Layout after gunzip: u32 length of the JSON, the JSON, vertices (16 bytes each), triangles (u16), slots (f32).
import { LARDER } from './larder.mjs'; import { sculpt, compact, nets } from './mesher.mjs'; import { pack, head, jawOf, headOf } from './man.mjs'; import { frame } from '../js/anatomy.js'; import { DIETS, ROLES } from '../js/menu.js';
import { part, pot, hypot, max, min, clamp, step, smin, smax, ell } from './clay.mjs'; import { gzipSync } from 'zlib'; import { writeFileSync } from 'fs';
const slots = pack(), only = process.argv[3]?.split(','), verts = [], tris = [], kinds = {}, R = 1.4;
let nv = 0, ni = 0;
const push = (name, m, extra) => {
  const lods = m.lods.map(L => { const { I, V } = compact(m, [...L]); const b = Buffer.alloc(V.length * 16);
    V.forEach((i, j) => { const o = j * 16; for (let k = 0; k < 3; k++) b.writeInt16LE(Math.round(clamp(m.P[i * 3 + k] / R, -1, 1) * 32767), o + k * 2); b[o + 6] = m.M[i]; b[o + 7] = m.AO[i] * 255; for (let k = 0; k < 3; k++) { b.writeInt8(Math.round(m.A[i * 7 + k] * 127), o + 8 + k); b[o + 12 + k] = clamp(m.A[i * 7 + 3 + k]) * 255; } b[o + 11] = extra ? extra(i) : 0; b[o + 15] = 0; });
    verts.push(b); tris.push(Buffer.from(Uint16Array.from(I).buffer)); const out = [nv, ni, I.length]; if (V.length > 65535) throw name; nv += V.length; ni += I.length; return out; });
  kinds[name] = lods; console.log(name, lods.map(l => l[2] / 3).join(' '));
};
// Himself, in miniature: the real fruit, in place, as one sculpture. About two units tall, like everything else.
const by = Object.fromEntries(LARDER.map(k => [k.name, k])), S = 2.15, OY = .52, parts = slots.filter(s => s.p[1] > -2.2).map(s => { const spec = DIETS.orchard.roles[ROLES[s.role]], names = spec[0].split(' '), k = by[names[Math.floor(s.seed * 97) % names.length]]; return { k, F: frame(s, spec), r: hypot(...k.size) }; });
const him = (x, y, z) => { const X = x * S, Y = y * S - OY, Z = z * S; part(max((head(X, Y, Z) + .05) / S, (-1.95 - Y) / S, -(Z + .75) / S), [.16, .10, .05], 0);
  for (const { k, F, r } of parts) { const a = X - F.p[0], b = Y - F.p[1], c = Z - F.p[2]; if (a * a + b * b + c * c > (r * F.s + .1) ** 2) continue; const was = { d: pot.d, c: pot.c, m: pot.m }; pot.d = 1e9;
    k.f((a * F.x[0] + b * F.x[1] + c * F.x[2]) / F.s, (a * F.y[0] + b * F.y[1] + c * F.y[2]) / F.s, (a * F.z[0] + b * F.z[1] + c * F.z[2]) / F.s); const d = pot.d * F.s / S * .8; if (d < was.d) pot.d = d; else Object.assign(pot, was); } };
if (!only || only.includes('him')) push('him', sculpt(him, [1.02, 1.12, .75], [26000, 3000, 420], .0125));
for (const k of LARDER) if (!only || only.includes(k.name)) { const c = max(.026, Math.cbrt(k.size[0] * k.size[1] * k.size[2] * 8 / 3e5)), [a, b] = [k.tris, k.tris * .26 | 0]; push(k.name, sculpt(k.f, k.size, [a, max(60, b), max(24, k.tris * .06 | 0)], c)); }
// The dark behind the fruit. It bends with the jaw, so it carries weights where the others carry nothing.
{ const f = (x, y, z) => { let d = head(x, y, z) + .055; d = smax(d, -ell(x, y + .635, z - .82, .27, .085, .55), .05); return max(d, -(z + .7), -3.2 - y); }, { P, I } = nets((x, y, z) => f(x * 3.2, y * 3.2, z * 3.2) / 3.2, [.62, 1.03, .45], .017), n = P.length / 3, A = new Float32Array(n * 7), M = new Uint8Array(n), AO = new Float32Array(n).fill(1);
  const jaw = i => clamp(jawOf(P[i * 3] * 3.2, P[i * 3 + 1] * 3.2, P[i * 3 + 2] * 3.2)) * 127; for (let i = 0; i < n; i++) { const p = [0, 1, 2].map(k => P[i * 3 + k] * 3.2), e = .02, g = [0, 1, 2].map(k => { const a = [...p], b = [...p]; a[k] += e; b[k] -= e; return f(...a) - f(...b); }), l = hypot(...g) || 1; A.set([...g.map(v => v / l), 1, 1, 1, 0], i * 7); }
  const { MeshoptSimplifier } = await import('meshoptimizer'), [L] = MeshoptSimplifier.simplify(I, P, 3, 9000, .02); push('core', { P, A, M, AO, lods: [L] }, jaw); }
const data = new Float32Array(slots.length * 14); slots.forEach((s, i) => data.set([...s.p, ...s.n, ...s.t, s.r, s.role, s.jaw, s.head, s.seed], i * 14));
const json = Buffer.from(JSON.stringify({ scale: R, him: [S, OY], verts: nv, tris: ni, slots: slots.length, kinds })), pad = Buffer.alloc((4 - json.length % 4) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(json.length + pad.length);
const I = Buffer.concat(tris), pad2 = Buffer.alloc((4 - I.length % 4) % 4), raw = Buffer.concat([len, json, pad, ...verts, I, pad2, Buffer.from(data.buffer)]), gz = gzipSync(raw, { level: 9 });
writeFileSync(process.argv[2], gz); console.log(nv, 'vertices', ni / 3, 'triangles', slots.length, 'slots', (raw.length / 1e6).toFixed(2), 'MB,', (gz.length / 1e6).toFixed(2), 'zipped');
