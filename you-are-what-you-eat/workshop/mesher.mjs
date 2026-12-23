// Clay to triangles: surface nets, pulled onto the true surface, then thinned out with colour and normal kept.
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import { pot } from './clay.mjs';
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; MeshoptSimplifier.useExperimentalFeatures = true;
export const sample = f => (x, y, z) => { pot.d = 1e9; f(x, y, z); return pot.d; };
export function nets(d, [hx, hy, hz], cell) {
  const nx = Math.ceil(2 * hx / cell) + 3, ny = Math.ceil(2 * hy / cell) + 3, nz = Math.ceil(2 * hz / cell) + 3, ox = -(nx - 1) * cell / 2, oy = -(ny - 1) * cell / 2, oz = -(nz - 1) * cell / 2;
  const F = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k), B = 4;
  // Evaluate block corners first and skip blocks that are nowhere near the surface.
  F.fill(1);
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = d(ox + (i + B / 2) * cell, oy + (j + B / 2) * cell, oz + (k + B / 2) * cell), near = Math.abs(c) < B * cell * 1.6;
    for (let c2 = k; c2 < Math.min(nz, k + B); c2++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) F[at(a, b, c2)] = near ? d(ox + a * cell, oy + b * cell, oz + c2 * cell) : c;
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0, x = 0, y = 0, z = 0, n = 0; const v = [];
    for (let c = 0; c < 8; c++) { const w = F[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; v.push(w); if (w < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); x += (a & 1) + t * ((b & 1) - (a & 1)); y += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1)); z += (a >> 2) + t * ((b >> 2) - (a >> 2)); n++; }
    id[at(i, j, k)] = P.length / 3; P.push(ox + (i + x / n) * cell, oy + (j + y / n) * cell, oz + (k + z / n) * cell);
  }
  const quad = (a, b, c, e, flip) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; flip ? I.push(a, c, b, a, e, c) : I.push(a, b, c, a, c, e); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[at(i, j, k)] < 0;
    if (s !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  return { P: new Float32Array(P), I: new Uint32Array(I) };
}
const grad = (d, x, y, z, e) => { const a = d(x + e, y, z) - d(x - e, y, z), b = d(x, y + e, z) - d(x, y - e, z), c = d(x, y, z + e) - d(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l, l / (2 * e)]; };
/** Positions, normals, colour and material, occlusion for a sculpture, at several levels of detail. */
export function sculpt(f, size, targets, cell = .03) {
  const d = sample(f), { P, I } = nets(d, size, cell), n = P.length / 3, A = new Float32Array(n * 7), M = new Uint8Array(n), AO = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], g;
    for (let s = 0; s < 3; s++) { g = grad(d, x, y, z, cell * .3); const q = Math.max(-cell * .5, Math.min(cell * .5, d(x, y, z) / Math.max(.5, g[3]))); x -= g[0] * q; y -= g[1] * q; z -= g[2] * q; }
    g = grad(d, x, y, z, cell * .45); P.set([x, y, z], i * 3);
    pot.colour = true; d(x - g[0] * .004, y - g[1] * .004, z - g[2] * .004); pot.colour = false;
    A.set([g[0], g[1], g[2], ...pot.c, pot.m * .3], i * 7); M[i] = pot.m;
    let o = 0; for (const h of [.06, .14, .30]) o += Math.max(0, h - d(x + g[0] * h, y + g[1] * h, z + g[2] * h)) / h; AO[i] = Math.max(.12, 1 - o * .42);
  }
  const lods = []; let last = I;
  for (const t of targets) {
    const [idx] = MeshoptSimplifier.simplifyWithAttributes(last, P, 3, A, 7, [.25, .25, .25, .9, .9, .9, .9], null, Math.min(last.length, t * 3), t === targets.at(-1) ? 1 : .2, t === targets.at(-1) ? ['Permissive', 'Prune'] : []);
    lods.push(idx);
  }
  return { P, A, M, AO, lods };
}
export const compact = (m, idx) => { const map = new Map(), out = [], I = idx.map(i => { let j = map.get(i); if (j === undefined) { j = out.length; map.set(i, j); out.push(i); } return j; }); return { I, V: out }; };
