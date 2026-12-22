// Carves every wooden thing in the bathhouse and packs it into ../limewood.js
//   npm i meshoptimizer --prefix <dir>;  MESHOPT=<dir>/node_modules/meshoptimizer/index.js OUT=<cache dir> node carve.mjs [piece ...]
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import fs from 'node:fs'; import os from 'node:os'; import zlib from 'node:zlib'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { mesh, gouge, gradient, rng, hypot3, clamp, mix, ss, abs, min, max, smin, smax, ell, sph, sin, cos, sqrt, PI } from './sdf.mjs';
import { HEADS, BODIES, makeHead, makeBody, lid, MOUTH, HINGE } from './people.mjs';
import { ARCHITECTURE } from './architecture.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.OUT || path.join(os.tmpdir(), 'agape-carve');
const { MeshoptSimplifier: S, MeshoptEncoder: E } = await import(process.env.MESHOPT || 'meshoptimizer');
await S.ready; await E.ready;

const RAYS = (() => { const r = rng(5), a = []; for (let i = 0; i < 40; i++) { const z = Math.sqrt((i + 0.5) / 40), p = i * 2.39996; const q = Math.sqrt(1 - z * z); a.push([q * Math.cos(p), q * Math.sin(p), z]); } return a; })();
export function occlusion(f, x, y, z, n, reach) {
  const up = abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let t = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]]; const l = hypot3(...t); t = t.map((v) => v / l);
  const b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
  let sum = 0;
  for (const r of RAYS) {
    const dx = t[0] * r[0] + b[0] * r[1] + n[0] * r[2], dy = t[1] * r[0] + b[1] * r[1] + n[1] * r[2], dz = t[2] * r[0] + b[2] * r[1] + n[2] * r[2];
    let s = reach * 0.03, open = 1;
    for (let i = 0; i < 9 && s < reach; i++) { const d = f(x + n[0] * 0.006 + dx * s, y + n[1] * 0.006 + dy * s, z + n[2] * 0.006 + dz * s); if (d < 0.002) { open = clamp(s / reach, 0, 1) ** 1.2; break; } s += max(d, reach * 0.03); }
    sum += open;
  }
  return sum / RAYS.length;
}

// one part of a piece: field, bounds, resolution, paint function; returns simplified vertex soup with shared LOD indices
export function part(id, f, lo, hi, h, { fine = f, ao = null, paint, reach = 0.5, lods, pre = 0, warp = null }) {
  let m = mesh(f, lo, hi, h);
  // decimate first so baking only happens on surviving vertices
  const simp = (I, want, err, N, target = min(want, I.length / 3)) => N ? S.simplifyWithAttributes(I, m.P, 3, N, 3, [0.35, 0.35, 0.35], null, target * 3, err, [])[0] : S.simplify(I, m.P, 3, target * 3, err, [])[0];
  const nrm = () => { const N = new Float32Array(m.P.length); for (let v = 0; v < N.length; v += 3) { const n = gradient(fine, m.P[v], m.P[v + 1], m.P[v + 2], h * 0.45); N[v] = n[0]; N[v + 1] = n[1]; N[v + 2] = n[2]; } return N; };
  let N = nrm();
  let I0 = simp(m.I, lods[0], 0.02, N);
  const [remap, unique] = E.reorderMesh(I0.slice(), true, true);
  { const used = new Map(); const P = [], Q = [], J = new Uint32Array(I0.length); for (let i = 0; i < I0.length; i++) { let u = used.get(I0[i]); if (u === undefined) { u = P.length / 3; used.set(I0[i], u); P.push(m.P[I0[i] * 3], m.P[I0[i] * 3 + 1], m.P[I0[i] * 3 + 2]); Q.push(N[I0[i] * 3], N[I0[i] * 3 + 1], N[I0[i] * 3 + 2]); } J[i] = u; } m = { P: new Float32Array(P), I: J }; N = new Float32Array(Q); I0 = J; }
  const L = [I0]; for (let i = 1; i < lods.length; i++) L.push(simp(L[i - 1], lods[i], 0.3, N));
  const n = m.P.length / 3, V = { P: m.P, N, mask: new Uint8Array(n * 4), aux: new Uint8Array(n * 4), id };
  for (let v = 0; v < n; v++) {
    const x = m.P[v * 3], y = m.P[v * 3 + 1], z = m.P[v * 3 + 2], q = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]];
    const p = paint(x, y, z, q); // {r,g,b,a,white}
    let o; if (ao) { const [w, wn] = warp ? warp([x, y, z], q) : [[x, y, z], q]; o = occlusion(ao, ...w, wn, reach); } else o = 1;
    // convexity: how far the true surface falls away around the vertex
    let c = 0; const e = h * 1.3; for (let k = 0; k < 6; k++) { const d = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][k]; c += fine(x + d[0] * e, y + d[1] * e, z + d[2] * e); }
    c = clamp(0.5 + (c / 6 / e) * 1.6, 0, 1);
    V.mask.set([p.r || 0, p.g || 0, p.b || 0, p.a || 0].map((t) => clamp(t, 0, 1) * 255), v * 4);
    V.aux.set([o * 255, c * 255, clamp(p.white || 0, 0, 1) * 255, id], v * 4);
  }
  return { ...V, L };
}

export function save(name, parts, scale) {
  const nv = parts.reduce((a, p) => a + p.P.length / 3, 0), nl = max(...parts.map((p) => p.L.length));
  const V = Buffer.alloc(nv * 20); let o = 0; const base = [];
  for (const p of parts) {
    base.push(o); const n = p.P.length / 3;
    for (let v = 0; v < n; v++) {
      const b = (o + v) * 20;
      for (let k = 0; k < 3; k++) { V.writeInt16LE(Math.round(clamp(p.P[v * 3 + k] / scale, -1, 1) * 32767), b + k * 2); V.writeInt8(Math.round(clamp(p.N[v * 3 + k], -1, 1) * 127), b + 8 + k); }
      for (let k = 0; k < 4; k++) { V[b + 12 + k] = p.mask[v * 4 + k]; V[b + 16 + k] = p.aux[v * 4 + k]; }
    }
    o += n;
  }
  const lod = [], idx = [];
  for (let l = 0; l < nl; l++) { const a = []; parts.forEach((p, i) => { const L = p.L[min(l, p.L.length - 1)]; for (const q of L) a.push(q + base[i]); }); lod.push(a.length); idx.push(...a); }
  const wide = nv > 65535, I = Buffer.from((wide ? new Uint32Array(idx) : new Uint16Array(idx)).buffer);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify({ name, scale, nv, lod, wide })); fs.writeFileSync(path.join(OUT, name + '.v'), V); fs.writeFileSync(path.join(OUT, name + '.i'), I);
  return `${name}: ${nv} verts, tris ${lod.map((x) => x / 3)}`;
}

const near = (d, a, b) => ss(b, a, d);

export function carveHead(spec, o = {}) {
  const H = makeHead(spec, o.giant), { P, W } = H, k = o.fine || 1;
  const lo = o.lo || [-0.68, -0.72, -0.62], hi = o.hi || [0.68, 1.12, 0.62], h = o.h || 0.0115;
  const outer = o.wrap ? o.wrap(H.outer) : H.outer;
  const G = gouge(outer, lo, hi, { seed: H.seed, size: o.size ? o.size(H) : H.size, dir: o.dir || ((x, y, z) => [x * 0.8, 1, 0]), step: o.step || 0.018, bite: o.bite || 0.17 });
  const inner = 0.012;
  const stat = (x, y, z) => { let d = max(G(x, y, z), -H.slot(x, y, z, 0.005), -H.cavity(x, y, z), -H.eyeHole(x, y, z)); if (o.cut) d = max(d, -o.cut(x, y, z)); return min(d, H.teethUp(x, y, z)); };
  const beard = o.beard || (P.beard ? H.beard : null);
  const jaw = (x, y, z) => {
    let d = max(G(x, y, z), H.slot(x, y, z, -0.005));
    d = max(d, -H.bowl(x, y, z));
    d = min(d, H.teethDn(x, y, z), max(H.tongue(x, y, z), 0.06 - z));
    if (beard) d = min(d, beard(x, y, z)); return d;
  };
  const A = 0.42, ca = cos(A), sa = sin(A);
  const open = ([x, y, z]) => { const b = y - HINGE[1], c = z - HINGE[2]; return [x, HINGE[1] + b * ca - c * sa, HINGE[2] + b * sa + c * ca]; };
  const shut = (x, y, z) => { const b = y - HINGE[1], c = z - HINGE[2]; return [x, HINGE[1] + b * ca + c * sa, HINGE[2] - b * sa + c * ca]; };
  const nr = ([x, y, z]) => [x, y * ca - z * sa, y * sa + z * ca];
  const smoothStat = (x, y, z) => min(max(outer(x, y, z), -H.slot(x, y, z, 0.005), -H.cavity(x, y, z), -H.eyeHole(x, y, z)), ell(x, y, z, 0, -1.3, -0.1, 0.62, 0.5, 0.3), sph(abs(x), y, z, H.ex * W, H.ey, H.ez, H.eR));
  const smoothJaw = (x, y, z) => { let d = max(outer(x, y, z), H.slot(x, y, z, -0.005), -H.bowl(x, y, z)); if (beard) d = min(d, beard(x, y, z)); return d; };
  const both = (x, y, z) => min(smoothStat(x, y, z), smoothJaw(...shut(x, y, z)));
  const lipD = (X, y, z) => min(hypot3(X * 0.55, (y - MOUTH - 0.02) * 1.5, z - 0.37), hypot3(X * 0.55, (y - MOUTH + 0.028) * 1.5, z - 0.37));
  const paint = (jawSide) => (x, y, z, n) => {
    const X = abs(x) / W, g = outer(x, y, z), T = jawSide ? H.teethDn(x, y, z) : H.teethUp(x, y, z);
    const bd = beard ? beard(x, y, z) : 9;
    if (T < 0.004) return { white: 1, a: 0.25 };
    const deep = (o.giant ? ss(-0.045, -0.08, g) : ss(-0.014, -0.032, g)) * (bd < 0.01 && jawSide ? 0 : 1);
    if (deep > 0.02 && z < 0.4 && y < 0) return { r: deep, a: deep * ss(-0.01, -0.12, g) };
    let r = near(lipD(X, y, z), 0.05, 0.075) * P.rouge * (y > MOUTH + 0.05 ? 0 : 1);
    r = max(r, 0.5 * near(hypot3(X - 0.2, y + 0.075, (z - 0.27) * 0.7), 0.02, 0.15), 0.32 * near(hypot3(X, y - P.noseY, z - P.noseL), 0.02, 0.09));
    const br = abs(y - (P.browY + 0.02 + P.browT * (X - 0.045) / 0.18 + 0.022 * sin(clamp((X - 0.04) / 0.2, 0, 1) * PI)));
    let gg = near(br, 0.008, 0.02) * ss(0.03, 0.05, X) * ss(0.26, 0.2, X) * (z > 0.2 ? 1 : 0) * 0.95;
    const ht = H.hat(x, y, z), hr = min(H.hair(x, y, z), H.mous(x, y, z));
    if (hr < 0.02 && hr <= ht && hr < H.flesh(x, y, z) + 0.008) { gg = 1; r = 0; }
    if (jawSide && bd < 0.012 && bd < g + 0.004) { gg = 1; r = 0; }
    let b = 0; if (ht < 0.022 && ht < H.flesh(x, y, z) + 0.035) { b = 1; gg = 0; r = 0; }
    const extra = o.paint ? o.paint(x, y, z, n, g) : null; if (extra) return { r, g: gg, b, ...extra };
    return { r, g: gg, b };
  };
  const L = o.lods || [[9000, 2600, 700], [2200, 700, 180]];
  const parts = [
    part(0, stat, lo, hi, h, { ao: both, paint: paint(false), lods: L[0], reach: o.reach || 0.5 }),
    part(1, jaw, [-0.36, -1.0, 0.0], [0.36, -0.15, 0.56], h * 0.92, { ao: both, warp: (p, n) => [open(p), nr(n)], paint: paint(true), lods: L[1] }),
  ];
  const lf = lid(H.eR), q = H.eR + 0.03;
  const eyeL = o.eyeLods || [[260, 160, 80], [500, 160, 60]];
  for (const s of [1, -1]) {
    const cx = s * H.ex * W, move = (m) => { for (let v = 0; v < m.P.length; v += 3) { m.P[v] += cx; m.P[v + 1] += H.ey; m.P[v + 2] += H.ez; } return m; };
    parts.push(move(part(s > 0 ? 2 : 3, (x, y, z) => hypot3(x, y, z) - H.eR, [-q, -q, -q], [q, q, q], 0.014, { paint: () => ({ white: 1 }), lods: eyeL[0] })));
    parts.push(move(part(s > 0 ? 4 : 5, lf, [-q, -q, -q], [q, q, q], o.giant ? 0.0045 : 0.0065, { paint: (x, y, z) => ({ g: near(y, 0.004, 0.02) * 0.9, r: 0.12 }), lods: eyeL[1] })));
  }
  return { parts, eye: [H.ex * W, H.ey, H.ez, H.eR], cuts: G.cuts };
}

export function carveBody(B) {
  const H = makeBody(B), lo = [-0.95, -1.95, -0.5], hi = [0.95, -0.28, 1.0], h = 0.0185;
  const G = gouge(H.flesh, lo, hi, { seed: B.name.length * 7, size: H.size, step: 0.028, dir: (x, y, z) => (z > 0.3 ? [0.5, 0, 1] : [x * 0.4, 1, 0]) });
  const f = (x, y, z) => { const d = G(x, y, z); if (z < 0.02 || d < -0.075) return d; const s = B.wrap ? 1 : -H.slats(x, y, z); return B.wrap ? d : smax(d, min(s, d + 0.07), 0.006); };
  const ao = (x, y, z) => min(H.flesh(x, y, z), ell(x, y, z, 0, 0, 0.02, 0.36, 0.5, 0.42));
  const paint = (x, y, z) => {
    const g = H.flesh(x, y, z), deep = ss(-0.012, -0.05, g) * (z > 0.02 ? 1 : 0);
    if (deep > 0.02) return { a: deep, r: 0.3 * deep };
    if (y > -0.5 && z > -0.02 && abs(x) < 0.13) return { r: ss(-0.5, -0.44, y), a: 0.6 * ss(-0.5, -0.4, y) }; // back of the throat, seen when the jaw drops
    const X = abs(x) / H.W; return { b: B.wrap && y < -1.03 && ell(X, y, z, 0, -1.3, -0.06, 0.545, 0.6, 0.345) < 0.045 ? 1 : 0, r: B.hands === 'rim' ? 0.35 * near(hypot3(X - 0.38, y + 1.27, z - 0.83), 0.02, 0.1) : 0 };
  };
  return { parts: [part(6, f, lo, hi, h, { ao, paint, lods: [6500, 1700, 420], reach: 0.6 })], cuts: G.cuts };
}

const PIECES = {};
for (const s of HEADS) PIECES['head-' + s.name] = () => { const r = carveHead(s); return [save('head-' + s.name, r.parts, 1.25), { eye: r.eye }, r.cuts]; };
for (const b of BODIES) PIECES['body-' + b.name] = () => { const r = carveBody(b); return [save('body-' + b.name, r.parts, 2), {}, r.cuts]; };
for (const [n, fn] of Object.entries(ARCHITECTURE)) PIECES[n] = () => fn({ carveHead, part, save, gouge });

function pack() {
  const man = [], bufs = []; let off = 0;
  for (const n of Object.keys(PIECES)) {
    const j = path.join(OUT, n + '.json'); if (!fs.existsSync(j)) { console.warn('missing', n); continue; }
    const m = JSON.parse(fs.readFileSync(j)); const V = fs.readFileSync(path.join(OUT, n + '.v')), I = fs.readFileSync(path.join(OUT, n + '.i'));
    // byte-plane + delta filter: gzip likes it far more than interleaved vertices
    const F = Buffer.alloc(V.length); const st = 20, nv = m.nv; for (let c = 0; c < st; c++) for (let v = 0, p = 0; v < nv; v++) { const q = V[v * st + c]; F[c * nv + v] = (q - p) & 255; p = q; }
    const w = m.wide ? 4 : 2, ni = I.length / w, J = Buffer.alloc(I.length); let p = 0;
    for (let i = 0; i < ni; i++) { const q = m.wide ? I.readUInt32LE(i * 4) : I.readUInt16LE(i * 2); let d = q - p; p = q; d = m.wide ? d >>> 0 : d & 65535; for (let b = 0; b < w; b++) J[b * ni + i] = (d >>> (8 * b)) & 255; }
    man.push({ ...m, v: off, i: off + F.length }); bufs.push(F, J); off += F.length + J.length;
  }
  const z = zlib.gzipSync(Buffer.concat(bufs), { level: 9 });
  fs.writeFileSync(path.join(here, '..', 'limewood.js'), `// carved by workshop/carve.mjs\nwindow.LIMEWOOD=${JSON.stringify(man)};\nwindow.LIMEWOOD_DATA="${z.toString('base64')}";\n`);
  console.log(`packed ${man.length} pieces, ${(off / 1e6).toFixed(2)} MB raw, ${(z.length / 1e6).toFixed(2)} MB gz`);
}

if (isMainThread) {
  const want = process.argv.slice(2).filter((a) => a !== '--pack'); let list = process.argv.includes('--pack') && !want.length ? [] : Object.keys(PIECES).filter((n) => !want.length || want.some((w) => n.startsWith(w)));
  const run = () => new Promise((ok, no) => { const n = list.shift(); if (!n) return ok(); const t = Date.now(); const w = new Worker(fileURLToPath(import.meta.url), { workerData: n, resourceLimits: { maxOldGenerationSizeMb: 6000 } }); w.on('message', (m) => { console.log(m, `(${((Date.now() - t) / 1000).toFixed(1)}s)`); ok(run()); }); w.on('error', no); });
  await Promise.all(Array.from({ length: Math.min(7, os.cpus().length - 2) }, run));
  pack();
} else {
  const [msg, meta, cuts] = PIECES[workerData]();
  if (meta && Object.keys(meta).length) { const j = path.join(OUT, workerData + '.json'); fs.writeFileSync(j, JSON.stringify({ ...JSON.parse(fs.readFileSync(j)), ...meta })); }
  parentPort.postMessage(`${msg}${cuts ? `, ${cuts} gouge cuts` : ''}`);
}
