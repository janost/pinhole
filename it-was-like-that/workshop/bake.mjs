// node bake.mjs: turns the carving in sdf.mjs into ../dragon.bin with surface nets.
// Head and jaw are symmetrical, so only their left half is stored. Per vertex: position u16x3, material u8, ink u8, normal i8x3, spare.
import { skull, jaw, leg } from './sdf.mjs'; import { writeFileSync } from 'fs';
const half = true, solids = [
  { name: 'skull', f: skull, lo: [-1.12, -.62, 0], hi: [1.06, .92, .60], h: .0125, half },
  { name: 'jaw', f: jaw, lo: [-.14, -.74, 0], hi: [1.06, -.02, .30], h: .0115, half },
  { name: 'leg', f: leg, lo: [-.90, -1.0, -.34], hi: [.52, .24, .34], h: .021 },
  // coarser ones for the picture on the jar and for shadows
  { name: 'skullS', f: skull, lo: [-1.12, -.62, 0], hi: [1.06, .92, .60], h: .021, half },
  { name: 'jawS', f: jaw, lo: [-.14, -.74, 0], hi: [1.06, -.02, .30], h: .019, half }];
const parts = [], head = [];
for (const { name, f, lo, hi, h, half } of solids) {
  if (half) lo[2] = -h * 1.5; else lo[2] = -h * Math.round(-lo[2] / h);                      // a layer of cells sits astride z = 0
  const n = lo.map((v, k) => Math.ceil((hi[k] - v) / h) + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz).fill(1), B = 8;
  for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
    const c = f(lo[0] + (bx + B / 2) * h, lo[1] + (by + B / 2) * h, lo[2] + (bz + B / 2) * h)[0], far = Math.abs(c) > h * B * 1.15;
    for (let z = bz; z < Math.min(nz, bz + B); z++) for (let y = by; y < Math.min(ny, by + B); y++) for (let x = bx; x < Math.min(nx, bx + B); x++) D[x + nx * (y + ny * z)] = far ? c : f(lo[0] + x * h, lo[1] + y * h, lo[2] + z * h)[0];
  }
  const at = new Int32Array(nx * ny * nz).fill(-1), P = [], idx = [], O = [1, nx, nx * ny];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const i = x + nx * (y + ny * z); let s = 0, a = [0, 0, 0], m = 0;
    for (let c = 0; c < 8; c++) if (D[i + (c & 1) + (c >> 1 & 1) * O[1] + (c >> 2) * O[2]] < 0) m |= 1 << c;
    if (!m || m === 255) continue;
    for (let c = 0; c < 8; c++) for (let k = 0; k < 3; k++) if (!(c >> k & 1) && (m >> c & 1) !== (m >> (c | 1 << k) & 1)) {
      const g = q => D[i + (q & 1) + (q >> 1 & 1) * O[1] + (q >> 2) * O[2]], A = g(c), C = g(c | 1 << k), t = A / (A - C);
      for (let j = 0; j < 3; j++) a[j] += (c >> j & 1) + (j === k ? t : 0); s++;
    }
    at[i] = P.length / 3; P.push(lo[0] + (x + a[0] / s) * h, lo[1] + (y + a[1] / s) * h, half && z === 1 ? 0 : lo[2] + (z + a[2] / s) * h);
  }
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const i = x + nx * (y + ny * z);
    for (let k = 0; k < 3; k++) { const A = D[i] < 0, C = D[i + O[k]] < 0; if (A === C) continue;
      const u = O[(k + 1) % 3], v = O[(k + 2) % 3], q = [at[i], at[i - u], at[i - u - v], at[i - v]]; if (q.some(e => e < 0)) continue;
      if (half && (k === 2 ? z < 1 : z < 2)) continue;
      if (!A) q.reverse(); idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  }
  // drop vertices nothing uses
  const map = new Int32Array(P.length / 3).fill(-1); let nv = 0; for (const i of idx) if (map[i] < 0) map[i] = nv++;
  const wide = nv > 65535, V = Buffer.alloc(nv * 12), I = Buffer.alloc(idx.length * (wide ? 4 : 2)); let box = [...lo, ...hi];
  for (let i = 0; i < map.length; i++) { const o = map[i] * 12; if (o < 0) continue;
    const p = P.slice(i * 3, i * 3 + 3), e = .003, G = [0, 1, 2].map(k => { const a = [...p], b = [...p]; a[k] += e; b[k] -= e; return f(...a)[0] - f(...b)[0]; }), l = Math.hypot(...G) || 1, N = G.map(v => v / l);
    const cav = r => Math.max(0, Math.min(1, (r - f(p[0] + N[0] * r, p[1] + N[1] * r, p[2] + N[2] * r)[0]) / r)), ink = Math.min(1, cav(.02) * .8 + cav(.05) * .45 + cav(.1) * .25);
    p.forEach((v, k) => V.writeUInt16LE(Math.round((v - box[k]) / (box[k + 3] - box[k]) * 65535), o + k * 2)); V[o + 6] = f(...p)[1]; V[o + 7] = Math.round(ink * 255); N.forEach((v, k) => V.writeInt8(Math.round(v * 127), o + 8 + k)); }
  idx.forEach((v, k) => wide ? I.writeUInt32LE(map[v], k * 4) : I.writeUInt16LE(map[v], k * 2));
  head.push({ name, nv, ni: idx.length, wide, half: !!half, box }); parts.push(V, I, Buffer.alloc((4 - I.length % 4) % 4)); console.log(name, n.join('x'), nv, idx.length / 3);
}
let j = JSON.stringify(head); j += ' '.repeat((4 - (j.length + 4) % 4) % 4); const L = Buffer.alloc(4); L.writeUInt32LE(j.length);
writeFileSync(new URL('../dragon.bin', import.meta.url), Buffer.concat([L, Buffer.from(j), ...parts]));
