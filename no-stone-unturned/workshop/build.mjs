// node workshop/build.mjs: draws the six days, lays them, and writes days/1.bin to days/6.bin (gzip).
// A stone is 12 bytes: x, y (u16) | angle, width, height, colour (u8) | swing x, swing y, phase, bits (u8).
// bits: rate 0-7, or 8 for "follows the gaze" | ring << 4 | eyelid << 7
import { writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { isMainThread, Worker, workerData } from 'node:worker_threads';
import { names, rgb, kind } from './palette.mjs';
const out = new URL('../days/', import.meta.url).pathname;
if (isMainThread) {
  mkdirSync(out, { recursive: true });
  const want = process.argv.slice(2).map(Number), all = [1, 2, 3, 4, 5, 6].filter(n => !want.length || want.includes(n));
  const { days } = await import('./days.mjs');
  writeFileSync(out + 'palette.js', `// Written by workshop/build.mjs.\nexport const names = ${JSON.stringify(names)};\nexport const colours = ${JSON.stringify(rgb.map((c, i) => [...c, kind[i]]))};\nexport const rings = ${JSON.stringify(days.map(d => d.rings))};\nexport const spin = ${JSON.stringify(days.map(d => d.spin))};\n`);
  for (const n of all) new Worker(new URL(import.meta.url), { workerData: n });
} else {
  const { days } = await import('./days.mjs'), day = days[workerData - 1], slab = day.draw(), st = slab.set(), N = st.length;
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  const rec = st.map(s => {
    const r = Math.hypot(s.x, s.y); let ring = day.rings.findIndex(q => r < q); if (ring < 0) ring = day.rings.length;
    let best = 0, dx = 0, dy = 0, ph = 0, rate = 0, lid = 0;
    const loose = slab.regions[s.id]?.rows < Infinity; // the ground goes along with anything; one figure does not pull at another
    for (const m of slab.moves) {
      if (!loose && !m.owns(s.id)) continue;
      const [u, v] = m.inv(s.x, s.y); if (Math.abs(u) > 60 || Math.abs(v) > 60) continue;
      // averaged over a small patch, so that a swing fades out instead of tearing the ground along a line
      let x = 0, y = 0, n = 0, turn = null;
      for (let j = 0; j < 13; j++) { const o = j ? 2 * Math.PI * j / 6 + (j > 6 ? .5 : 0) : 0, e = j ? (j > 6 ? 3.2 : 1.7) : 0, [U, V] = e ? m.inv(s.x + e * Math.cos(o), s.y + e * Math.sin(o)) : [u, v], q = m.f(U, V); n++; if (!q) continue; turn ??= q[2]; const a = m.map(U, V), b = m.map(U + q[0], V + q[1]); x += b[0] - a[0]; y += b[1] - a[1]; }
      const l = Math.hypot(x, y) / n; if (l > best && l > .04) { best = l; dx = x / n; dy = y / n; ph = turn; rate = m.rate; }
    }
    for (const [ex, ey] of slab.eyes || []) { const q = Math.hypot((s.x - ex) / 7.6, (s.y - ey) / 4.7); if (q < 1) { lid = 1; const w = Math.max(0, Math.min(1, (6.4 - Math.hypot(s.x - ex, (s.y - ey) * 1.25)) / 2.6)); if (w > .04) { rate = 8; dx = w; dy = 0; ph = 0; } } }
    if (rate && rate < 8) { let edge = 999; for (const q of day.rings) edge = Math.min(edge, Math.abs(r - q)); const k = Math.min(1, edge / 4.5), f = k * k * (3 - 2 * k); dx *= f; dy *= f; } // still at the seams between rings
    let a = s.ang % Math.PI; if (a < 0) a += Math.PI;
    return [r, Math.round((s.x + 142) / 284 * 65535), Math.round((s.y + 142) / 284 * 65535), Math.floor(a / Math.PI * 256) & 255, clamp(s.w * 64), clamp(s.h * 64), s.col, clamp(dx * 20 + 128), clamp(dy * 20 + 128), Math.round(((ph / (2 * Math.PI)) % 1 + 1) * 256) & 255, rate | ring << 4 | lid << 7];
  }).sort((a, b) => a[0] - b[0]);
  // stored column by column, positions split into high and low bytes; it packs better
  const cols = 12, b = Buffer.alloc(N * cols);
  rec.forEach((q, i) => { const v = [q[1] >> 8, q[1] & 255, q[2] >> 8, q[2] & 255, ...q.slice(3)]; for (let c = 0; c < cols; c++) b[c * N + i] = v[c]; });
  const z = gzipSync(b, { level: 9 }); writeFileSync(out + workerData + '.bin', z); console.log('day', workerData, N, 'stones', (z.length / 1024).toFixed(0) + ' kB');
}
