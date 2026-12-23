// Software version of the renderer, for looking at models without a browser: node preview.mjs <module> <export> [yaw pitch] ...
import { V, clamp } from './mesh.mjs';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const SIG = [[.10, .62, 2.1], [1.55, .42, 1.25], [2.3, 1.15, .22], [.25, 2.6, 2.0]];
export function render(models, file, { yaw = 0, pitch = 0, w = 900, h = 700, ss = 2, c = null, size = null, pose = null, neg = false, gain = 1 } = {}) {
  if (!Array.isArray(models)) models = [models]; const W = w * ss, H = h * ss, A = new Float32Array(W * H * 4);
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const m of models) for (let i = 0; i < m.pos.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], m.pos[i]); hi[k] = Math.max(hi[k], m.pos[i]); }
  c = c || lo.map((v, k) => (v + hi[k]) / 2); const span = size || Math.max(V.len(V.sub(hi, lo)) * .8, .1), sc = H / span, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), D = span * 3;
  for (const m of models) {
    const n = m.pos.length / 3, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), NZ = new Float32Array(n), AZ = new Float32Array(n);
    const rot = (x, y, z) => { const a = cy * x + sy * z, b = -sy * x + cy * z; return [a, cp * y - sp * b, sp * y + cp * b]; };
    for (let i = 0; i < n; i++) {
      let p = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], q = [m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]], a = [m.anc[i * 3], m.anc[i * 3 + 1], m.anc[i * 3 + 2]];
      if (pose) { const r = pose(p, q, a, m.jnt[i * 3], m.jnt[i * 3 + 1], m.jnt[i * 3 + 2]); p = r[0]; q = r[1]; a = r[2]; }
      const r = rot(p[0] - c[0], p[1] - c[1], p[2] - c[2]), nn = rot(...q), pz = D / (D - r[2]); X[i] = W / 2 + r[0] * sc * pz; Y[i] = H / 2 - r[1] * sc * pz; Z[i] = -r[2]; AZ[i] = -rot(a[0] - c[0], a[1] - c[1], a[2] - c[2])[2]; NZ[i] = nn[2];
    }
    for (let t = 0; t < m.idx.length; t += 3) {
      const a = m.idx[t], b = m.idx[t + 1], d = m.idx[t + 2], ar = (X[b] - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (Y[b] - Y[a]); if (Math.abs(ar) < 1e-9) continue; const front = ar < 0, ia = 1 / ar;
      const x0 = Math.max(0, Math.ceil(Math.min(X[a], X[b], X[d]) - .5)), x1 = Math.min(W - 1, Math.floor(Math.max(X[a], X[b], X[d]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(Y[a], Y[b], Y[d]) - .5)), y1 = Math.min(H - 1, Math.floor(Math.max(Y[a], Y[b], Y[d]) - .5));
      const kind = m.mat[a * 3], S = m.mat[a * 3 + 1], cap = m.cap[a];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + .5, py = y + .5, u = ((X[b] - px) * (Y[d] - py) - (X[d] - px) * (Y[b] - py)) * ia, v = ((X[d] - px) * (Y[a] - py) - (X[a] - px) * (Y[d] - py)) * ia, w2 = 1 - u - v; if (u < 0 || v < 0 || w2 < 0) continue;
        const z = u * Z[a] + v * Z[b] + w2 * Z[d] - AZ[a], nz = u * NZ[a] + v * NZ[b] + w2 * NZ[d], T = u * m.mat[a * 3 + 2] + v * m.mat[b * 3 + 2] + w2 * m.mat[d * 3 + 2];
        let q = (front ? -z : z) * S; if (T) { const s = T / Math.max(Math.abs(nz), .12); q += cap && front !== nz > 0 ? -s : s; }
        const o = (y * W + x) * 4, k = Math.floor(kind), f = kind - k; A[o + k] += q * (1 - f); if (f) A[o + k + 1] += q * f;
      }
    }
  }
  const out = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const acc = [0, 0, 0]; for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) { const o = ((y * ss + j) * W + x * ss + i) * 4; const t = [0, 0, 0]; for (let k = 0; k < 4; k++) for (let ch = 0; ch < 3; ch++) t[ch] += Math.max(0, A[o + k]) * SIG[k][ch] * gain; for (let ch = 0; ch < 3; ch++) acc[ch] += neg ? 1 - Math.exp(-t[2 - ch]) : Math.exp(-t[ch]); }
    for (let ch = 0; ch < 3; ch++) out[(y * w + x) * 3 + ch] = 255 * clamp(acc[ch] / ss / ss) ** (1 / 1.15);
  }
  writeFileSync(file + '.ppm', Buffer.concat([Buffer.from(`P6 ${w} ${h} 255\n`), out])); execFileSync('magick', [file + '.ppm', file]); execFileSync('rm', [file + '.ppm']);
}
