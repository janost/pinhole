// Cuts the left ear out of the MakeHuman base mesh (CC0), smooths it, bakes how much light reaches each point, and writes ear.bin.
// Usage: node ear.mjs <base.obj> <ear.bin>
// The ear lies on its side: +z is out of the head, +y is the top of the ear, +x the back of it. An ear is one unit tall.
import { readFileSync, writeFileSync } from 'node:fs';
const [,, OBJ, OUT] = process.argv, V0 = [], F0 = []; let g = '';
for (const l of readFileSync(OBJ, 'utf8').split('\n')) { if (l.startsWith('v ')) V0.push(l.trim().split(/\s+/).slice(1, 4).map(Number)); else if (l.startsWith('g ')) g = l.slice(2).trim(); else if (l.startsWith('f ') && g === 'body') F0.push(l.trim().split(/\s+/).slice(1).map(t => parseInt(t) - 1)); }
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
const C = [.76, 7.10, .50], SIZE = .56, R = 2;            // middle of the ear, its height, and how much head to keep round it
const local = p => [-(p[2] - C[2]) / SIZE, (p[1] - C[1]) / SIZE, (p[0] - C[0]) / SIZE];
let V = V0.map(local), F = F0.filter(f => f.length === 4 && f.every(i => V0[i][0] > .15 && Math.hypot(V[i][0], V[i][1]) < R));
const compact = () => { const m = new Map(), W = []; F = F.map(f => f.map(i => { if (!m.has(i)) { m.set(i, W.length); W.push(V[i]); } return m.get(i); })); V = W; };
compact(); console.log('cage', V.length, F.length);
/** One round of Catmull-Clark. Open edges stay put along their own line. */
function smooth() {
  const n = V.length, fp = F.map(f => f.reduce((a, i) => add(a, V[i], .25), [0, 0, 0])), E = new Map(), key = (a, b) => a < b ? a * 1e6 + b : b * 1e6 + a;
  F.forEach((f, k) => f.forEach((a, i) => { const b = f[(i + 1) % 4], q = key(a, b); if (!E.has(q)) E.set(q, { a, b, f: [], id: 0 }); E.get(q).f.push(k); }));
  const W = V.map(() => null), Q = V.map(() => [0, 0, 0]), M = V.map(() => [0, 0, 0]), val = new Array(n).fill(0), qn = new Array(n).fill(0), rim = V.map(() => []), ep = [];
  F.forEach((f, k) => f.forEach(i => { Q[i] = add(Q[i], fp[k]); qn[i]++; }));
  for (const e of E.values()) { const m = add(V[e.a], V[e.b]).map(x => x / 2); e.id = n + F.length + ep.length; ep.push(e.f.length === 2 ? add(add(add(V[e.a], V[e.b]), fp[e.f[0]]), fp[e.f[1]]).map(x => x / 4) : m); for (const [i, o] of [[e.a, e.b], [e.b, e.a]]) { M[i] = add(M[i], m); val[i]++; if (e.f.length === 1) rim[i].push(o); } }
  for (let i = 0; i < n; i++) W[i] = rim[i].length ? add(add(V[i].map(x => x * 6), V[rim[i][0]]), V[rim[i][1] ?? rim[i][0]]).map(x => x / 8) : [0, 1, 2].map(k => (Q[i][k] / qn[i] + 2 * M[i][k] / val[i] + (val[i] - 3) * V[i][k]) / val[i]);
  const G = []; F.forEach((f, k) => f.forEach((a, i) => G.push([a, E.get(key(a, f[(i + 1) % 4])).id, n + k, E.get(key(a, f[(i + 3) % 4])).id]))); V = [...W, ...fp, ...ep]; F = G;
}
smooth(); smooth(); 
// away from the ear the head rounds off into a small planet
V = V.map(p => { const r = Math.hypot(p[0], p[1]), t = Math.min(1, Math.max(0, (r - .56) / .62)), k = t * t * (3 - 2 * t); return [p[0], p[1], p[2] * (1 - k) + (-.10 - .46 * r * r) * k]; });
let T = F.flatMap(f => [[f[0], f[1], f[2]], [f[0], f[2], f[3]]]), N = V.map(() => [0, 0, 0]);
for (const t of T) { const n = cross(sub(V[t[1]], V[t[0]]), sub(V[t[2]], V[t[0]])); for (const i of t) N[i] = add(N[i], n); } N.forEach((n, i) => N[i] = norm(n)); if (N.reduce((a, n) => a + n[2], 0) < 0) { N.forEach((n, i) => N[i] = n.map(x => -x)); T.forEach(t => t.reverse()); }
// eyelids and lips were folded skin. Flattened, they lie on top of each other, so the folds that face inwards go
T = T.filter(t => { const c = [0, 1, 2].map(k => (V[t[0]][k] + V[t[1]][k] + V[t[2]][k]) / 3), n = cross(sub(V[t[1]], V[t[0]]), sub(V[t[2]], V[t[0]])); return Math.hypot(c[0], c[1]) < .8 || n[2] > 0 && Math.hypot(c[0], c[1]) < 1.2; });
// from there on the head is a plain ring
for (let i = 0, o = V.length; i < 10; i++) for (let j = 0; j < 128; j++) { const r = 1.16 + i * .094, a = j / 128 * Math.PI * 2, x = r * Math.cos(a), y = r * Math.sin(a), q = o + i * 128, k = (j + 1) % 128; V.push([x, y, -.10 - .46 * r * r - (i ? 0 : .003)]); N.push(norm([.92 * x, .92 * y, 1])); if (i < 9) T.push([q + j, q + 128 + j, q + k], [q + k, q + 128 + j, q + 128 + k]); }
// ---- light: a grid of triangles to shoot rays through
const lo = [-2.1, -2.1, -2.1], h = .035, dim = [122, 122, 96], cells = new Map(), id = (x, y, z) => (x * dim[1] + y) * dim[2] + z;
T.forEach((t, k) => { const a = [0, 1, 2].map(c => Math.floor((Math.min(...t.map(i => V[i][c])) - lo[c]) / h)), b = [0, 1, 2].map(c => Math.floor((Math.max(...t.map(i => V[i][c])) - lo[c]) / h)); for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) { const q = id(x, y, z); if (!cells.has(q)) cells.set(q, []); cells.get(q).push(k); } });
function shoot(o, d, far) {
  const p = [0, 1, 2].map(c => Math.floor((o[c] - lo[c]) / h)), s = d.map(x => x > 0 ? 1 : -1), dt = d.map(x => Math.abs(h / (x || 1e-9))), t = [0, 1, 2].map(c => ((d[c] > 0 ? p[c] + 1 : p[c]) * h + lo[c] - o[c]) / (d[c] || 1e-9)); let best = far;
  for (;;) {
    if (p.some((x, c) => x < 0 || x >= dim[c])) return best;
    for (const k of cells.get(id(...p)) || []) { const [A, B, D] = T[k].map(i => V[i]), e = sub(B, A), f = sub(D, A), q = cross(d, f), det = dot(e, q); if (Math.abs(det) < 1e-12) continue; const w = sub(o, A), u = dot(w, q) / det; if (u < 0 || u > 1) continue; const r = cross(w, e), v = dot(d, r) / det; if (v < 0 || u + v > 1) continue; const x = dot(f, r) / det; if (x > 1e-4 && x < best) best = x; }
    const c = t[0] < t[1] ? (t[0] < t[2] ? 0 : 2) : (t[1] < t[2] ? 1 : 2); if (t[c] > best) return best; p[c] += s[c]; t[c] += dt[c];
  }
}
const SUN = norm([-.62, .42, .50]), RAYS = 72, bytes = Buffer.alloc(8 + V.length * 12 + T.length * 6); bytes.writeUInt32LE(V.length, 0); bytes.writeUInt32LE(T.length, 4); let at = 8;
const spread = i => { const u = (i + .5) / RAYS, a = i * 2.399963; return [Math.sqrt(u) * Math.cos(a), Math.sqrt(u) * Math.sin(a), Math.sqrt(1 - u)]; };
const light = [];
V.forEach((p, i) => {
  const n = N[i], x = norm(Math.abs(n[2]) < .9 ? cross(n, [0, 0, 1]) : cross(n, [0, 1, 0])), y = cross(n, x), o = add(p, n, .004); let open = 0, sun = 0, thin = 0;
  for (let k = 0; k < RAYS; k++) { const s = spread(k), d = norm([0, 1, 2].map(c => x[c] * s[0] + y[c] * s[1] + n[c] * s[2])), t = shoot(o, d, 1.6); open += Math.min(1, t / 1.6) ** .5; }
  for (let k = 0; k < 24; k++) { const s = spread(k * 3), d = norm(add(add(SUN, x, s[0] * .10), y, s[1] * .10)); sun += shoot(o, d, 3) >= 3; }
  for (let k = 0; k < 12; k++) { const s = spread(k * 6), d = norm([0, 1, 2].map(c => -(x[c] * s[0] * .5 + y[c] * s[1] * .5 + n[c]))); thin += Math.exp(-shoot(add(p, n, -.004), d, 1) * 7); }
  const r = Math.hypot(p[0], p[1]), q = Math.min(1, Math.max(0, (r - 1) / .3)), L = (a, b) => a + (b - a) * q; open = L(open, RAYS * .97); sun = L(sun, 24); thin = L(thin, 0);   // out on the plain nothing casts a shadow
  light.push([open / RAYS, sun / 24, thin / 12]);
});
// a point caught in a fold comes out black on its own, so nobody may be much darker than the middle one of the neighbours
const near = V.map(() => new Set()); for (const t of T) for (const a of t) for (const b of t) if (a !== b) near[a].add(b);
const calm = light.map((l, i) => l.map((x, k) => { const q = [...near[i]].map(n => light[n][k]).sort((a, b) => a - b), m = q.length ? q[q.length >> 1] : x; return k < 2 && x < m * .8 ? m : x; }));
V.forEach((p, i) => { const n = N[i];
  for (const c of p) { bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, c / 2)) * 32767), at); at += 2; } for (const c of n) { bytes.writeInt8(Math.round(c * 127), at); at++; } for (const c of calm[i]) { bytes.writeUInt8(Math.round(c * 255), at); at++; }
});
for (const t of T) for (const i of t) { bytes.writeUInt16LE(i, at); at += 2; } writeFileSync(OUT, bytes); console.log('vertices', V.length, 'triangles', T.length, 'bytes', bytes.length);
