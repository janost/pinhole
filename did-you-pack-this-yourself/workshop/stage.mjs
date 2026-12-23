// Draws a stop with the software renderer, to check the arrangement: node workshop/stage.mjs <stop> <out.png> [time] [night] [w h] [yaw pitch]
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as S from '../scenes.js';
import { M, V, at } from '../rig.js';
import { render } from './preview.mjs';
const dir = join(dirname(fileURLToPath(import.meta.url)), '../models'), meshes = {};
const h2f = h => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * m / 1024; };
export function load(pack) {
  const b = gunzipSync(readFileSync(join(dir, pack + '.bin'))), n = b.readUInt32LE(0), head = JSON.parse(b.subarray(4, 4 + n).toString()); let o = 4 + n; if (head.joints) S.setRig(pack === 'cat' ? 'cat' : 'person', head.joints); if (head.smoke) S.homeStop.smoke = head.smoke;
  for (const h of head.models) { const v = b.subarray(o, o + h.verts * 24); o += h.verts * 24; const ib = b.subarray(o, o + h.count * (h.wide ? 4 : 2)); o += Math.ceil(ib.length / 4) * 4; const m = { pos: [], nor: [], anc: [], mat: [], jnt: [], cap: [], idx: [] }; for (let i = 0; i < h.verts; i++) { const q = i * 24; for (let k = 0; k < 3; k++) { m.pos.push(v.readInt16LE(q + k * 2) / 32767 * h.r + h.c[k]); m.anc.push(v.readInt16LE(q + 6 + k * 2) / 32767 * h.r + h.c[k]); m.nor.push(v.readInt8(q + 12 + k) / 127); } const f = v.readInt8(q + 15); m.cap.push(f & 1); m.mat.push(v[q + 20] / 80, h2f(v.readUInt16LE(q + 16)), h2f(v.readUInt16LE(q + 18))); m.jnt.push(v[q + 21], v[q + 22], v[q + 23] / 255); (m.loose ||= []).push(f & 2); } for (let i = 0; i < h.count; i++) m.idx.push(h.wide ? ib.readUInt32LE(i * 4) : ib.readUInt16LE(i * 2)); m.c = h.c; meshes[h.name] = m; }
}
export function stage(i, t, ctx) {
  const list = [], jm = []; const r = { put(n, m, d = 1, k = -1, j = -1) { if (!meshes[n]) throw Error('no mesh ' + n); list.push([n, m, d, k, j]); }, joints(J) { jm.push(J instanceof Float32Array ? J.slice() : J); return jm.length - 1; } };
  if (i === 8 || i === 9) S.cabin.draw(r, t, ctx); else S.STOPS[i].draw(r, t, ctx);
  let tris = 0; const out = list.map(([n, m, d, k, j]) => { const s = meshes[n]; tris += s.idx.length / 3; const o = { pos: new Array(s.pos.length), nor: new Array(s.pos.length), anc: new Array(s.pos.length), mat: s.mat.slice(), jnt: s.jnt, cap: s.cap, idx: s.idx }, J = j < 0 ? null : jm[j], jm2 = a => J.length > 400 || J instanceof Float32Array ? Array.from(J.subarray(a * 12, a * 12 + 12)) : J[a], C = {};
    const sc = d; for (let v = 0; v < s.pos.length / 3; v++) { let q = [s.pos[v * 3], s.pos[v * 3 + 1], s.pos[v * 3 + 2]], w = [s.nor[v * 3], s.nor[v * 3 + 1], s.nor[v * 3 + 2]], a = [s.anc[v * 3], s.anc[v * 3 + 1], s.anc[v * 3 + 2]]; if (s.loose[v]) a = s.c; if (J) { const A = C[s.jnt[v * 3]] ||= jm2(s.jnt[v * 3]), B = C[s.jnt[v * 3 + 1]] ||= jm2(s.jnt[v * 3 + 1]), f = s.jnt[v * 3 + 2], G = A.map((x, e) => x * (1 - f) + B[e] * f); a = M.p(s.loose[v] ? (C[0] ||= jm2(0)) : A, a); q = M.p(G, q); w = M.d(G, w); } q = M.p(m, q); a = M.p(m, a); w = V.norm(M.d(m, w)); for (let e = 0; e < 3; e++) { o.pos[v * 3 + e] = q[e]; o.nor[v * 3 + e] = w[e]; o.anc[v * 3 + e] = a[e]; } if (k >= 0) o.mat[v * 3] = k; o.mat[v * 3 + 1] *= sc; o.mat[v * 3 + 2] *= sc; } return o; });
  console.log('stop', i, list.length, 'things', Math.round(tris), 'triangles'); return out;
}
if (process.argv[1].endsWith('stage.mjs')) {
  const [, , i, file, t = '3', neg = '0', w = '960', h = '640', yaw, pitch] = process.argv, n = +i; for (const p of ['first', 'cat', 'small', 'cello', 'home', 'food', 'plane', 'trays'].filter(p => n >= 8 || p === 'first' || p === S.PACKS[n] || (n === 6 && p === 'cello'))) load(p);
  if (n === 3) for (let k = 0; k < 200; k++) S.dateStop.step(k * .03, .03, { open: +t > 5 ? 1 : 0 }); const v = S.STOPS[n].view, a = w / h, ctx = { 2: { wake: +t > 5 ? 1 : 0, look: [.3, .2] }, 5: { bow: 3.2, string: 1, finger: .4 }, 8: { wide: 0, x0: v.at[0] - 22, x1: v.at[0] + 22, gear: 1, roll: 0 }, 9: { wide: 1, x0: -1e9, x1: 1e9, gear: 0, roll: 1 }, 10: { show: 1 } }[n];
  const ms = stage(n, +t, ctx); 
  render(ms, file, { w: +w, h: +h, yaw: -(yaw !== undefined ? +yaw : v.yaw), pitch: pitch !== undefined ? +pitch : v.pitch, c: v.at, size: Math.max(v.h, v.w / a), neg: neg === '1', gain: n >= 8 && n < 10 ? .6 : 1, ss: 2 });
}
