// Whole bodies: plays the recorded movements on any of the five people.
import { B, q, rest } from './people.js';

export let M = null;
export async function load(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('moves.bin ' + r.status); const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  M = { ...h, data: new Int16Array(buf, 4 + n), width: 3 + h.keys * 4 }; for (const k in h.clips) h.clips[k].seconds = h.clips[k].frames / h.fps;
  // which recorded bones move which bones of the body: [bone, key, key, how far from the first to the second]
  const I = B.id, arm = (s, k) => [['clavicle', k, k, 0], ['shoulder01', k, k + 1, .35], ['upperarm01', k + 1, k + 1, 0], ['upperarm02', k + 1, k + 1, 0], ['lowerarm01', k + 2, k + 2, 0], ['lowerarm02', k + 2, k + 3, .5], ['wrist', k + 3, k + 3, 0], ['upperleg01', k + 4, k + 4, 0], ['upperleg02', k + 4, k + 4, 0], ['lowerleg01', k + 5, k + 5, 0], ['lowerleg02', k + 5, k + 5, 0], ['foot', k + 6, k + 6, 0]].map(([b, ...x]) => [I[b + s], ...x]);
  M.map = [['root', 0, 0, 0], ['spine05', 0, 1, .15], ['spine04', 0, 1, .35], ['spine03', 0, 1, .55], ['spine02', 0, 1, .8], ['spine01', 1, 1, 0], ['neck01', 1, 2, .5], ['neck02', 2, 2, 0], ['neck03', 2, 3, .5], ['head', 3, 3, 0]].map(([b, ...x]) => [I[b], ...x]).concat(arm('.L', 4), arm('.R', 11));
  M.follow = B.bones.map((b, i) => /metacarpal|finger/.test(b) ? [i, I['wrist' + b.slice(-2)]] : null).filter(Boolean);
}

/** The pose of clip `name` at `t` seconds. */
export function pose(name, t, person, p = rest(person)) {
  const c = M.clips[name], x = Math.min(Math.max(t * M.fps, 0), c.frames - 1.001), f = Math.floor(x), k = x - f, a = c.at / 2 + f * M.width, b = a + M.width, D = M.data;
  const key = i => q.mix([0, 1, 2, 3].map(j => D[a + 3 + i * 4 + j] / 32767), [0, 1, 2, 3].map(j => D[b + 3 + i * 4 + j] / 32767), k), K = Array.from({ length: M.keys }, (_, i) => key(i));
  for (const [i, u, w, s] of M.map) p.R[i] = u === w || !s ? K[u] : q.mix(K[u], K[w], s);
  for (const [i, w] of M.follow) p.R[i] = p.R[w];
  p.root = [0, 1, 2].map(j => (D[a + j] * (1 - k) + D[b + j] * k) / 300); return p;
}
