// A flat proof of a day, for looking at before it goes up.
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { rgb, kind } from './palette.mjs';
import { R } from './lay.mjs';
export function proof(file, stones, k = 7, box = [-R - 2, -R - 2, R + 2, R + 2]) {
  const W = Math.round((box[2] - box[0]) * k), H = Math.round((box[3] - box[1]) * k), a = new Uint8Array(W * H * 3).fill(26);
  stones.forEach((s, n) => {
    const w = s.w * .87, h = s.h * .87, ca = Math.cos(s.ang), sa = Math.sin(s.ang), e = Math.hypot(w, h) / 2 * k, cx = (s.x - box[0]) * k, cy = (box[3] - s.y) * k;
    const v = ((n * 7919) % 101) / 101, m = kind[s.col] === 1 ? .55 + .75 * v : .86 + .22 * v, c = rgb[s.col];
    for (let j = Math.max(0, Math.floor(cy - e)); j <= Math.min(H - 1, cy + e); j++) for (let i = Math.max(0, Math.floor(cx - e)); i <= Math.min(W - 1, cx + e); i++) {
      const dx = (i + .5 - cx) / k, dy = -(j + .5 - cy) / k; if (Math.abs(dx * ca + dy * sa) > w / 2 || Math.abs(dy * ca - dx * sa) > h / 2) continue;
      for (let q = 0; q < 3; q++) a[(j * W + i) * 3 + q] = Math.min(255, c[q] * m);
    }
  });
  const raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) Buffer.from(a.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1);
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const hd = Buffer.alloc(13); hd.writeUInt32BE(W); hd.writeUInt32BE(H, 4); hd[8] = 8; hd[9] = 2;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw, { level: 3 })), chunk('IEND', Buffer.alloc(0))]));
}
