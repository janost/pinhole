// Worker: fetches the days one after another and gets them ready to be laid.
import { rings } from './days/palette.js';
import { halve } from './stones.js';

// One day's bin holds columns of bytes; this makes 12-byte records again, padded to a common count.
async function load(n, count) {
  const res = await fetch(new URL(`days/${n}.bin`, import.meta.url)); if (!res.ok) throw new Error(`day ${n}: ${res.status}`);
  const raw = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), M = raw.length / 12;
  const rec = new Uint8Array(count * 12), x = new Float32Array(count), y = new Float32Array(count), r = new Float32Array(count), a = new Float32Array(count), ring = new Uint8Array(count);
  for (let k = 0; k < count; k++) {
    const i = k < M ? k : Math.random() * M | 0, o = k * 12; for (let j = 0; j < 12; j++) rec[o + j] = raw[j * M + i];
    [rec[o], rec[o + 1], rec[o + 2], rec[o + 3]] = [rec[o + 1], rec[o], rec[o + 3], rec[o + 2]];
    if (k >= M) rec[o + 5] = rec[o + 6] = 0; // a spare: no width, no height
    x[k] = (rec[o] + rec[o + 1] * 256) / 65535 * 284 - 142; y[k] = (rec[o + 2] + rec[o + 3] * 256) / 65535 * 284 - 142;
    r[k] = Math.hypot(x[k], y[k]); a[k] = Math.atan2(y[k], x[k]); ring[k] = rec[o + 11] >> 4 & 7;
  }
  return { n, words: new Uint32Array(rec.buffer), r, a, ring, rings: rings[n - 1], ...halve(x, y) };
}
onmessage = async e => { try { for (let n = 1; n < 7; n++) { const d = await load(n, e.data); postMessage(d, [d.words.buffer, d.r.buffer, d.a.buffer, d.ring.buffer, d.order.buffer, d.axes.buffer]); } } catch (x) { postMessage({ error: String(x) }); } };
