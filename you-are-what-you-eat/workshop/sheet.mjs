// sheet.mjs <out.ppm> <lod> [names...]: a contact sheet of the larder, drawn on the CPU.
import { LARDER } from './larder.mjs'; import { sculpt } from './mesher.mjs'; import { writeFileSync } from 'fs';
const [, , file, lod, ...names] = process.argv, list = names.length ? LARDER.filter(k => names.includes(k.name)) : LARDER, S = 190, C = Math.min(9, list.length), R = Math.ceil(list.length / C), W = C * S, H = R * S, out = Buffer.alloc(W * H * 3, 46), T = [[1400], [380], [90]];
const yaw = .5, pit = .3, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), rot = (x, y, z) => { const X = x * cy + z * sy, Z = -x * sy + z * cy; return [X, y * cp - Z * sp, y * sp + Z * cp]; };
list.forEach((k, n) => {
  const t0 = Date.now(), m = sculpt(k.f, k.size, [k.tris, k.tris * .28 | 0, 80], .032), I = m.lods[+lod], z = new Float32Array(S * S).fill(-9), X = (n % C) * S, Y = (n / C | 0) * S, q = S * .40;
  const V = new Map(), v = i => { if (!V.has(i)) { const p = rot(m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2]), N = rot(m.A[i * 7], m.A[i * 7 + 1], m.A[i * 7 + 2]), l = Math.max(0, N[0] * -.45 + N[1] * .6 + N[2] * .66), h = Math.max(0, N[0] * -.25 + N[1] * .33 + N[2] * .91) ** 40 * ([0, .4, 0, .6, .1, .8, .9, 0, .5, .2][m.M[i]]), c = [0, 1, 2].map(j => (m.A[i * 7 + 3 + j] ** 2.2 * (l * 1.05 + .22) * m.AO[i] + h) ** (1 / 2.2)); V.set(i, [S / 2 + p[0] * q, S / 2 - p[1] * q, p[2], ...c]); } return V.get(i); };
  for (let i = 0; i < I.length; i += 3) { const a = v(I[i]), b = v(I[i + 1]), c = v(I[i + 2]), D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (D >= 0) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(S - 1, Math.max(a[1], b[1], c[1])); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(S - 1, Math.max(a[0], b[0], c[0])); x++) {
      const w1 = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / D, w2 = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / D, w0 = 1 - w1 - w2; if (w0 < -.001 || w1 < -.001 || w2 < -.001) continue;
      const Z = w0 * a[2] + w1 * b[2] + w2 * c[2]; if (Z <= z[y * S + x]) continue; z[y * S + x] = Z; for (let j = 0; j < 3; j++) out[((Y + y) * W + X + x) * 3 + j] = Math.max(0, Math.min(255, 255 * (w0 * a[3 + j] + w1 * b[3 + j] + w2 * c[3 + j]))); } }
  console.log(k.name, I.length / 3, Date.now() - t0 + 'ms');
});
writeFileSync(file, Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), out]));
