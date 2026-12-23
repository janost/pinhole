// node workshop/bake.mjs [pack...]: builds the models and writes models/<pack>.bin (gzip).
// File: u32 header length, JSON header, then for each model its vertices (24 bytes each) and its indices.
import { writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join as pj } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Model, M, ball } from './mesh.mjs';
import { person, JOINTS } from './human.mjs';
import { cat, CATJ } from './cat.mjs';
import * as things from './things.mjs';
import * as food from './food.mjs';
import * as small from './small.mjs';
import { street, SMOKE } from './home.mjs';
import * as plane from './plane.mjs';
import { belt, band } from './belt.mjs';

const f2h = (() => { const f = new Float32Array(1), u = new Uint32Array(f.buffer); return v => { f[0] = v; const x = u[0], s = (x >> 16) & 0x8000, e = ((x >> 23) & 255) - 112, m = (x >> 13) & 1023; return e <= 0 ? s : e >= 31 ? s | 0x7bff : s | (e << 10) | m; }; })();
function pack(name, m) {
  const n = m.pos.length / 3; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < m.pos.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], m.pos[i]); hi[k] = Math.max(hi[k], m.pos[i]); }
  const c = lo.map((v, k) => (v + hi[k]) / 2), r = Math.max(...hi.map((v, k) => (v - lo[k]) / 2)) * 1.0001, q = (v, k) => Math.max(-32767, Math.min(32767, Math.round((v - c[k]) / r * 32767)));
  // a part whose vertices follow different joints cannot use its own centre as the reference depth
  const loose = new Uint8Array(n); { const key = i => m.anc[i * 3] + '|' + m.anc[i * 3 + 1] + '|' + m.anc[i * 3 + 2]; let a = 0; while (a < n) { let b = a; const k = key(a); while (b < n && key(b) === k) b++; let l = false; for (let i = a; i < b; i++) if (m.jnt[i * 3] !== m.jnt[a * 3] || m.jnt[i * 3 + 2] > 0) l = true; if (l) loose.fill(1, a, b); a = b; } }
  const vb = Buffer.alloc(n * 24); for (let i = 0; i < n; i++) { const o = i * 24; for (let k = 0; k < 3; k++) { vb.writeInt16LE(q(m.pos[i * 3 + k], k), o + k * 2); vb.writeInt16LE(q(m.anc[i * 3 + k], k), o + 6 + k * 2); vb.writeInt8(Math.round((m.nor[i * 3 + k] || 0) * 127), o + 12 + k); } vb.writeInt8((m.cap[i] ? 1 : 0) + (loose[i] ? 2 : 0), o + 15); vb.writeUInt16LE(f2h(m.mat[i * 3 + 1]), o + 16); vb.writeUInt16LE(f2h(m.mat[i * 3 + 2]), o + 18); vb[o + 20] = Math.round(m.mat[i * 3] * 80); vb[o + 21] = m.jnt[i * 3]; vb[o + 22] = m.jnt[i * 3 + 1]; vb[o + 23] = Math.round(m.jnt[i * 3 + 2] * 255); }
  const wide = n > 65535, ib = Buffer.from((wide ? new Uint32Array(m.idx) : new Uint16Array(m.idx)).buffer); return { head: { name, verts: n, count: m.idx.length, wide, c: c.map(v => +v.toFixed(5)), r: +r.toFixed(5) }, bufs: [vb, ib] };
}
const merged = (name, ...list) => { const m = new Model(name); for (const [o, t] of list) m.merge(o, t); return m; };
const { at } = await import('./mesh.mjs');
const puff = () => { const m = new Model('puff'); m.add(ball(1, 1, 1, 20), { z: 0, s: .12, t: .02 }); return m; };
const womb = () => { const m = new Model('womb'); m.add(ball(1, 1, 1, 40), { z: 0, s: .1, t: .02 }); return m; };
const PACKS = {
  first: () => ({ belt: belt(), band: band(), trolley: things.trolley(), shoe: things.shoe(), clock: things.clock(), hairdryer: things.hairdryer(), camera: things.camera(), teddy: things.teddy(), duck: things.duck(), shampoo: things.shampoo(), washbag: things.washbag(), glasses: things.glasses(), keys: things.keys(), strap: things.belt(), charger: things.charger(), book: things.book(), shirt: things.folded(2.3, 3, 8, .5, 3, things.T.cloth, 5), jumper: things.folded(2.6, 2.9, 5, .8, 7, things.T.wool), sock: things.sock() }),
  food: () => { const f = food.fish(); return { fish: f, oldcase: things.oldcase(), chicken: food.chicken(), eggs: food.eggs(), jar0: food.jar(0), jar1: food.jar(1), pot: food.pot(), orange: food.orange(), sausages: food.sausages(), loaf: food.loaf(), cheese: food.cheese(), thermos: food.thermos(), tin: food.tin(food.fish(false)), grater: food.grater(), banana: food.banana(), ladle: food.ladle(), whisk: food.whisk() }; },
  cat: () => ({ cat: cat(), opencase: things.opencase() }),
  small: () => ({ butterfly: small.butterfly(), handbag: small.handbag(), perfume: things.perfume(), lipstick: small.lipstick(), compact: small.compact(), ticket: small.ticket(), briefcase: things.oldcase(4.4, 3.5, 2.7), grudge: small.grudge(), bicycle: small.bicycle() }),
  cello: () => ({ person2: person(2), cello: small.cello(), bow: small.bow(), basscase: small.basscase(), stool: small.stool(), womb: womb() }),
  home: () => ({ street: street(), person0: person(0), puff: puff(), homecase: things.oldcase(5.9, 3.9, 1.8, { straps: false }) }),
  plane: () => ({ ...(([hull, wings]) => ({ hull, wings }))(plane.airframe()), seat: plane.seat(), seat0: plane.seat0(), person1: person(1), bag0: plane.bag0(), cart: plane.trolleycart(), headphones: plane.headphones(), laptop: plane.laptop() }),
  trays: () => ({ tray: plane.tray(), orion: plane.orion(), rings: plane.rings(), gas: plane.gas(), rock: plane.rock() }),
};
const out = pj(dirname(fileURLToPath(import.meta.url)), '../models'); mkdirSync(out, { recursive: true });
const want = process.argv.slice(2);
for (const [name, make] of Object.entries(PACKS)) {
  if (want.length && !want.includes(name)) continue; const ps = Object.entries(make()).map(([k, m]) => { const p = pack(k, m); console.log('  ' + k.padEnd(12), String(m.idx.length / 3).padStart(7), 'triangles'); return p; }); const head = { models: ps.map(p => p.head) }; if (name === 'cello') head.joints = JOINTS; if (name === 'cat') head.joints = CATJ; if (name === 'home') head.smoke = SMOKE.map(p => p.map(v => +v.toFixed(3)));
  let j = Buffer.from(JSON.stringify(head)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]); const len = Buffer.alloc(4); len.writeUInt32LE(j.length); const pad = b => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]); const z = gzipSync(Buffer.concat([len, j, ...ps.flatMap(p => p.bufs.map(pad))]), { level: 9 }); writeFileSync(pj(out, name + '.bin'), z); console.log(name, (z.length / 1024).toFixed(0) + ' kB');
}
