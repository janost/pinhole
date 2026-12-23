// The town outside the door, as quads. x is right, y up and the street runs down towards -z, so "d" below means distance from the door.
import { rng, rgb, cross, sub, norm, mix, smooth } from './gl.js';

export const M = { PLASTER: 0, TRIM: 1, ROOF: 2, GLASS: 3, WOOD: 4, COBBLE: 5, IRON: 6, LEAF: 7, CLOTH: 8, LAMP: 9, SHUTTER: 10, TILE: 11, STONE: 12, RAIL: 13, BLOSSOM: 14, AWNING: 15, HILL: 16, PAINT: 17, SHOP: 18, HULL: 19, FLOWER: 21 };
export const HALF = 5.8;                                   // from the middle of the street to the house fronts
const KERB = 4.1;
export const TRACK = -1.7, WATER = -20.6;
export const ground = d => { const s = .22; if (d < 3) return 0; if (d < 7) return -s * (d - 3) ** 2 / 8; if (d < 88) return -s * (d - 5); if (d < 92) return -s * 83 - s * (4 - (92 - d) ** 2 / 4) / 2; return -s * 85; };

export class Mesh {
  constructor() { this.q = []; }
  // o: col (linear rgb), mat, n (a hint that fixes the winding), uv (origin in metres), w (cloth flutter for the four corners), nolm (skip the lightmap)
  quad(a, b, c, d, o) {
    let n = cross(sub(b, a), sub(d, a)); if (Math.hypot(...n) < 1e-9) n = cross(sub(c, b), sub(d, b));
    n = norm(n);
    if (o.n && n[0] * o.n[0] + n[1] * o.n[1] + n[2] * o.n[2] < 0) { n = n.map(v => -v); this.q.push({ p: [a, d, c, b], n, flip: true, ...o, n0: n }); }
    else this.q.push({ p: [a, b, c, d], n, ...o, n0: n });
  }
  // Box between two corners in world space; skip is a string of faces to leave out, from "xXyYzZ".
  box(x0, x1, y0, y1, z0, z1, o, skip = '') {
    const P = (i, j, k) => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0], f = (s, a, b, c, d, n) => { if (!skip.includes(s)) this.quad(a, b, c, d, { ...o, n }); };
    f('x', P(0, 0, 0), P(0, 0, 1), P(0, 1, 1), P(0, 1, 0), [-1, 0, 0]); f('X', P(1, 0, 0), P(1, 0, 1), P(1, 1, 1), P(1, 1, 0), [1, 0, 0]);
    f('y', P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1), [0, -1, 0]); f('Y', P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1), [0, 1, 0]);
    f('z', P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0), [0, 0, -1]); f('Z', P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1), [0, 0, 1]);
  }
  lathe(cx, cy, cz, prof, seg, o, sx = 1, sz = 1) {
    for (let i = 0; i < seg; i++) for (let k = 0; k + 1 < prof.length; k++) {
      const a = i / seg * 2 * Math.PI, b = (i + 1) / seg * 2 * Math.PI, m = (a + b) / 2, P = (r, t, y) => [cx + r * Math.cos(t) * sx, cy + y, cz + r * Math.sin(t) * sz];
      const [r0, y0, c0] = prof[k], [r1, y1] = prof[k + 1], dy = y1 - y0, dr = r1 - r0;
      this.quad(P(r0, a, y0), P(r0, b, y0), P(r1, b, y1), P(r1, a, y1), { ...o, col: c0 || o.col, n: [Math.cos(m) * dy, -dr, Math.sin(m) * dy], round: [cx, cz, dy, -dr] });
    }
  }
  // Packs to one interleaved buffer, 36 bytes a vertex. Quads with nolm keep lightmap coordinate 0.
  pack(size = 0) {
    const Q = this.q, n = Q.length, buf = new ArrayBuffer(n * 4 * 36), f = new Float32Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf), u16 = new Uint16Array(buf), idx = new Uint32Array(n * 6);
    const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (size) this.atlas(size, len);
    Q.forEach((q, i) => {
      const [a, b, c, d] = q.p, L1 = Math.max(len(a, b), len(d, c)), L2 = Math.max(len(a, d), len(b, c)), [u0, v0] = q.uv || [0, 0];
      const uv = q.flip ? [[0, 0], [0, L1], [L2, L1], [L2, 0]] : [[0, 0], [L1, 0], [L1, L2], [0, L2]];
      const lm = q.lm ? (q.flip ? [[0, 0], [0, 1], [1, 1], [1, 0]] : [[0, 0], [1, 0], [1, 1], [0, 1]]) : null;
      for (let k = 0; k < 4; k++) {
        const o = (i * 4 + k) * 9, B = o * 4, p = q.p[k]; f[o] = p[0]; f[o + 1] = p[1]; f[o + 2] = p[2];
        let N = q.n0; if (q.round) { const [cx, cz, dy, dr] = q.round, x = p[0] - cx, z = p[2] - cz, l = Math.hypot(x, z) || 1; N = norm([x / l * dy, dr, z / l * dy]); } if (q.ns) N = q.ns[k];
        i8[B + 12] = N[0] * 127; i8[B + 13] = N[1] * 127; i8[B + 14] = N[2] * 127; i8[B + 15] = (q.w ? q.w[q.flip ? [0, 3, 2, 1][k] : k] : 0) * 127;
        const col = q.cols ? q.cols[k] : q.col; for (let j = 0; j < 3; j++) u8[B + 16 + j] = Math.round(Math.sqrt(Math.min(1, Math.max(0, col[j]))) * 255); u8[B + 19] = q.mat;
        if (q.card) { u16[B / 2 + 10] = (k === 1 || k === 2) ? 65535 : 0; u16[B / 2 + 11] = k > 1 ? 65535 : 0; }
        if (lm) { u16[B / 2 + 10] = Math.round((q.lm[0] + lm[k][0] * q.lm[2]) / size * 65535); u16[B / 2 + 11] = Math.round((q.lm[1] + lm[k][1] * q.lm[3]) / size * 65535); }
        f[o + 6] = u0 + uv[k][0]; f[o + 7] = v0 + uv[k][1]; f[o + 8] = q.id ?? 0;
      }
      idx.set([0, 1, 2, 0, 2, 3].map(k => k + i * 4), i * 6);
    });
    return { buf, idx, count: n * 6 };
  }
  // Shelf-packs every lightmapped quad, shrinking the texel density until they all fit.
  atlas(size, len) {
    const L = this.q.filter(q => !q.nolm);
    for (let den = 14; ; den *= .93) {
      for (const q of L) { const [a, b, c, d] = q.p, s = Math.max(len(a, b), len(d, c)), t = Math.max(len(a, d), len(b, c)); const w = q.flip ? t : s, h = q.flip ? s : t; q.lw = Math.min(400, Math.max(2, Math.ceil(w * den))); q.lh = Math.min(400, Math.max(2, Math.ceil(h * den))); }
      L.sort((a, b) => b.lh - a.lh || b.lw - a.lw);
      let x = 8, y = 0, row = 8;
      for (const q of L) { if (x + q.lw + 3 > size) { x = 0; y += row; row = 0; } q.lm = [x + 1.5, y + 1.5, q.lw, q.lh]; x += q.lw + 3; row = Math.max(row, q.lh + 3); }
      if (y + row <= size) return;
    }
  }
}

const C = Object.fromEntries(Object.entries({ white: '#efe9dc', cream: '#efdfc0', ochre: '#e3a742', yellow: '#f0c65e', coral: '#dd6e52', pink: '#e6a29c', brick: '#bf5440', teal: '#5fa3a5', blue: '#5c86bd', sky: '#a9c6d8', sage: '#a9b894', stone: '#b7aa95', dark: '#2a2b2d', green: '#2f6b4f', navy: '#27406b', red: '#b8322c', roof: '#b9603c', cobble: '#8f8a82', wood: '#7a4a2a' }).map(([k, v]) => { const c = rgb(v), l = c[0] * .3 + c[1] * .55 + c[2] * .15; return [k, c.map(x => mix(x, l, .20))]; }));
export { C as COL };

export function buildTown() {
  const m = new Mesh(), r = rng(11), pick = a => a[r() * a.length | 0], lamps = [];
  // ---- street, in strips so that it can bend
  const strip = (x0, x1, d0, d1, h, o) => { for (let d = d0; d < d1 - .01; d += 2) { const e = Math.min(d + 2, d1); m.quad([x0, ground(d) + h, -d], [x1, ground(d) + h, -d], [x1, ground(e) + h, -e], [x0, ground(e) + h, -e], { ...o, n: [0, 1, 0], uv: [x0, -d] }); } };
  strip(-KERB, KERB, -1, 92, 0, { col: C.cobble, mat: M.COBBLE });
  for (const s of [-1, 1]) {
    strip(Math.min(s * KERB, s * HALF), Math.max(s * KERB, s * HALF), -1, 92, .13, { col: C.stone, mat: M.STONE });
    for (let d = -1; d < 92; d += 2) { const e = d + 2; m.quad([s * KERB, ground(d), -d], [s * KERB, ground(e), -e], [s * KERB, ground(e) + .13, -e], [s * KERB, ground(d) + .13, -d], { col: C.stone, mat: M.TRIM, n: [-s, 0, 0] }); }
  }
  strip(-90, -HALF, -1, 92, .02, { col: [.16, .17, .09], mat: M.STONE }); strip(HALF, 90, -1, 92, .02, { col: [.16, .17, .09], mat: M.STONE });
  for (const x of [-.55, .55]) strip(TRACK + x - .035, TRACK + x + .035, 1.2, 90, .025, { col: [.32, .30, .28], mat: M.RAIL });
  strip(TRACK - .06, TRACK + .06, 1.2, 90, .012, { col: C.dark, mat: M.IRON });
  m.quad([-90, ground(100), -92], [90, ground(100), -92], [90, ground(100), -108], [-90, ground(100), -108], { col: C.stone, mat: M.COBBLE, n: [0, 1, 0] });
  m.quad([-90, ground(100), -108], [90, ground(100), -108], [90, WATER - 1, -108], [-90, WATER - 1, -108], { col: C.stone, mat: M.STONE, n: [0, 0, -1] });
  m.box(-90, 90, ground(100), ground(100) + .35, -108, -107.5, { col: C.stone, mat: M.TRIM }, 'yxX');

  // ---- houses
  const palette = { '-1': ['white', 'coral', 'yellow', 'teal', 'cream', 'pink', 'blue', 'ochre', 'white', 'sage', 'brick', 'cream', 'sky', 'yellow', 'pink', 'white', 'ochre', 'teal'], 1: ['ochre', 'cream', 'blue', 'white', 'pink', 'yellow', 'brick', 'white', 'sky', 'coral', 'cream', 'sage', 'white', 'ochre', 'pink', 'blue', 'white', 'coral'] };
  let id = 1;
  const house = (side, d0, w, floors, col, k) => {
    const X = HALF + (k % 3 === 1 ? .22 : 0), L = (u, y, o) => [side * (X - o), y, -(d0 + u)], N = [-side, 0, 0], up = [0, 1, 0];
    const rect = (u0, u1, y0, y1, o, q) => m.quad(L(u0, y0, o), L(u1, y0, o), L(u1, y1, o), L(u0, y1, o), { n: N, uv: [d0 + u0, y0], ...q });
    const box = (u0, u1, y0, y1, o0, o1, q, skip = '') => {
      rect(u0, u1, y0, y1, o1, q);
      if (!skip.includes('u')) { m.quad(L(u0, y0, o0), L(u0, y0, o1), L(u0, y1, o1), L(u0, y1, o0), { ...q, n: [0, 0, 1] }); m.quad(L(u1, y0, o0), L(u1, y0, o1), L(u1, y1, o1), L(u1, y1, o0), { ...q, n: [0, 0, -1] }); }
      if (!skip.includes('t')) m.quad(L(u0, y1, o0), L(u1, y1, o0), L(u1, y1, o1), L(u0, y1, o1), { ...q, n: up });
      if (!skip.includes('b')) m.quad(L(u0, y0, o0), L(u1, y0, o0), L(u1, y0, o1), L(u0, y0, o1), { ...q, n: [0, -1, 0] });
    };
    const g0 = ground(d0 + w / 2) + .13, base = ground(d0 + w) - .3, fh = 2.75, top = g0 + floors * fh + .25, near = d0 < 45;
    const wall = { col, mat: k % 7 === 3 ? M.TILE : M.PLASTER, id: k }, trim = { col: C[pick(['white', 'cream', 'white'])], mat: M.TRIM }, accent = C[pick(['green', 'navy', 'brick', 'teal', 'dark', 'green', 'wood'])];
    const bays = Math.max(2, Math.round(w / 1.75)), bw = w / bays, door = k % bays, shop = d0 > 8 && d0 < 40 && k % 4 === 1, balc = floors > 2 && k % 3 !== 0;
    const window_ = (u, y, ww, wh, kind) => {
      const u0 = u - ww / 2, u1 = u + ww / 2, y1 = y + wh, dp = kind === 'shop' ? .3 : .17, rv = { col: trim.col, mat: M.TRIM };
      m.quad(L(u0, y, 0), L(u0, y, -dp), L(u0, y1, -dp), L(u0, y1, 0), { ...rv, n: [0, 0, -1] }); m.quad(L(u1, y, 0), L(u1, y, -dp), L(u1, y1, -dp), L(u1, y1, 0), { ...rv, n: [0, 0, 1] });
      m.quad(L(u0, y1, 0), L(u1, y1, 0), L(u1, y1, -dp), L(u0, y1, -dp), { ...rv, n: [0, -1, 0] }); m.quad(L(u0, y, 0), L(u1, y, 0), L(u1, y, -dp), L(u0, y, -dp), { ...rv, n: up });
      if (kind === 'door') { rect(u0, u1, y, y1 - .5, -dp, { col: accent, mat: M.WOOD, uv: [0, 0] }); rect(u0, u1, y1 - .5, y1, -dp, { col: [r(), r(), r()], mat: M.GLASS, id: id++ }); rect(u0, u1, y1 - .54, y1 - .47, -dp + .03, { col: accent, mat: M.PAINT }); }
      else {
        rect(u0, u1, y, y1, -dp, { col: [r(), r(), r()], mat: kind === 'shop' ? M.SHOP : M.GLASS, id: id++, uv: [0, 0] });
        const fr = { col: kind === 'shop' ? accent : trim.col, mat: M.PAINT }, e = -dp + .035, t = .055;
        if (near || kind === 'shop') { rect(u0, u0 + t, y, y1, e, fr); rect(u1 - t, u1, y, y1, e, fr); rect(u0, u1, y, y + t, e, fr); rect(u0, u1, y1 - t, y1, e, fr); }
        for (const f of kind === 'shop' ? [.33, .67] : [.5]) rect(u0 + ww * f - .03, u0 + ww * f + .03, y, y1, e, fr);
        for (const f of kind === 'shop' ? [.78] : [.35, .68]) rect(u0, u1, y + wh * f - .02, y + wh * f + .02, e, fr);
      }
      const b = .10, s = { ...trim };
      rect(u0 - b, u0, y - (kind === 'door' ? 0 : b), y1 + b, .025, s); rect(u1, u1 + b, y - (kind === 'door' ? 0 : b), y1 + b, .025, s); rect(u0, u1, y1, y1 + b, .025, s);
      if (kind === 'win') box(u0 - .14, u1 + .14, y - .09, y - .02, 0, .15, s);
      if (kind === 'win' && k % 2 && near) for (const q of [-1, 1]) { const c = u + q * (ww / 2 + .12 + ww / 4); box(c - ww / 4 - .01, c + ww / 4 + .01, y - .02, y1 + .02, .02, .065, { col: accent, mat: M.SHUTTER, uv: [0, 0] }); }
      if (kind === 'win' && !(k % 2) && near && r() < .45) { // window box with something growing in it
        box(u0, u1, y - .02, y + .16, .02, .24, { col: C.brick, mat: M.PAINT });
        for (let i = 0; i < 60; i++) { const x = mix(u0, u1, r()), yy = y + .12 + r() * .24, o = .05 + r() * .25, s = .035 + r() * .04, fl = r() < .4; m.quad(L(x - s, yy - s, o + r() * .05), L(x + s, yy - s, o), L(x + s, yy + s, o - r() * .05), L(x - s, yy + s, o), { col: fl ? C[pick(['red', 'pink', 'white'])] : [.07, .16, .05], mat: M.FLOWER, nolm: true, card: true, n: norm([-side, .6, r() - .5]) }); }
      }
    };
    for (let f = 0; f < floors; f++) {
      const y0 = g0 + f * fh, y1 = f === floors - 1 ? top : y0 + fh, yb = f ? y0 : base, isShop = !f && shop;
      const O = []; // openings: [centre, sill, width, height, kind]
      if (isShop) { O.push([w * .36, y0 + .35, w * .55, 1.95, 'shop'], [w * .82, y0, .95, 2.35, 'door']); }
      else for (let i = 0; i < bays; i++) { const u = (i + .5) * bw; if (!f && i === door) O.push([u, y0, .98, 2.4, 'door']); else if (f && balc && f === 1 && i % 2 === door % 2) O.push([u, y0 + .06, .95, 2.15, 'french']); else O.push([u, y0 + .85, .86, 1.36, 'win']); }
      O.sort((a, b) => a[0] - b[0]);
      let u = 0; for (const [c, s, ww, wh] of O) { rect(u, c - ww / 2, yb, y1, 0, wall); rect(c - ww / 2, c + ww / 2, yb, s, 0, wall); rect(c - ww / 2, c + ww / 2, s + wh, y1, 0, wall); u = c + ww / 2; }
      rect(u, w, yb, y1, 0, wall);
      for (const [c, s, ww, wh, kind] of O) {
        window_(c, s, ww, wh, kind);
        if (kind === 'door') box(c - .7, c + .7, base, s, 0, .32, { col: C.stone, mat: M.STONE });
        if (kind === 'french') { // balcony
          const a = c - .85, b = c + .85, o = .72, ir = { col: C.dark, mat: M.IRON };
          box(a, b, s - .13, s - .01, 0, o, trim); box(a, b, s + .93, s + .97, o - .04, o, ir); box(a, b, s + .05, s + .08, o - .03, o - .01, ir);
          for (const e of [a, b]) box(e - .015, e + .015, s + .93, s + .97, 0, o, ir);
          if (near) { for (let x = a; x <= b + .01; x += .115) rect(x - .009, x + .009, s, s + .95, o - .02, ir); for (let q = .1; q < o; q += .12) for (const e of [a, b]) m.quad(L(e, s, q), L(e, s, q + .02), L(e, s + .95, q + .02), L(e, s + .95, q), { ...ir, n: [0, 0, e === a ? 1 : -1] }); }
          for (let i = 0; i < 90; i++) { const x = mix(a, b, r()), t = r(), s2 = .035 + r() * .04, yy = s + .95 - t * t * .75, oo = o + .03 + r() * .1; m.quad(L(x - s2, yy - s2, oo), L(x + s2, yy - s2, oo), L(x + s2, yy + s2, oo - .04), L(x - s2, yy + s2, oo - .04), { col: r() < .3 ? C[pick(['pink', 'red'])] : [.06 + r() * .05, .15, .05], mat: M.FLOWER, nolm: true, card: true, n: norm([-side, .5, r() - .5]) }); }
        }
      }
      if (isShop) { const a = w * .06, b = w * .68, y = y0 + 2.62, s = { col: accent, mat: M.AWNING }; m.quad(L(a, y, .02), L(b, y, .02), L(b, y - .55, 1.25), L(a, y - .55, 1.25), { ...s, n: up, uv: [0, 0] }); m.quad(L(a, y - .55, 1.25), L(b, y - .55, 1.25), L(b, y - .78, 1.26), L(a, y - .78, 1.26), { ...s, n: N, uv: [0, 0] }); for (const e of [a, b]) m.quad(L(e, y, .02), L(e, y - .55, 1.25), L(e, y - .55, .02), L(e, y - .55, .02), { ...s, col: accent, mat: M.CLOTH }); }
      if (f && k % 5 === 0) box(0, w, y0 - .06, y0 + .06, 0, .06, trim, 'u');
    }
    // sides, cornice, roof
    const dep = 7.4, rh = 1.5 + (k % 3) * .25, rid = -dep / 2;
    for (const [u, n] of [[0, [0, 0, 1]], [w, [0, 0, -1]]]) { m.quad(L(u, base, 0), L(u, base, -dep), L(u, top, -dep), L(u, top, 0), { ...wall, mat: M.PLASTER, n }); m.quad(L(u, top, 0), L(u, top, -dep), L(u, top + rh, rid), L(u, top + rh, rid), { ...wall, mat: M.PLASTER, n }); }
    box(-.02, w + .02, top - .22, top, 0, .18, trim); box(-.03, w + .03, top - .08, top + .02, .18, .32, trim);
    const e = -.14, rf = { col: C.roof.map(c => c * mix(.8, 1.15, r())), mat: M.ROOF, uv: [k * 3, 0] }, sl = rh / -rid;
    m.quad(L(e, top - .42 * sl + .08, .42), L(w - e, top - .42 * sl + .08, .42), L(w - e, top + rh + .08, rid), L(e, top + rh + .08, rid), { ...rf, n: [-side * .5, 1, 0] });
    m.quad(L(e, top + rh + .08, rid), L(w - e, top + rh + .08, rid), L(w - e, top, -dep - .2), L(e, top, -dep - .2), { ...rf, n: [side * .5, 1, 0] });
    for (const u of [e, w - e]) m.quad(L(u, top - .42 * sl - .04, .42), L(u, top + rh - .04, rid), L(u, top + rh + .08, rid), L(u, top - .42 * sl + .08, .42), { ...rf, n: [0, 0, u < 1 ? 1 : -1] });
    const cu = r() < .5 ? .5 : w - .9, co = -1.6 - r(), cy = top + rh * (co / rid);
    box(cu, cu + .55, cy - .3, cy + 1.25, co - .5, co, { ...wall, mat: M.PLASTER }); box(cu - .06, cu + .61, cy + 1.25, cy + 1.36, co - .56, co + .06, trim); box(cu + .1, cu + .24, cy + 1.36, cy + 1.66, co - .32, co - .18, { col: C.roof, mat: M.PAINT }); box(cu + .32, cu + .46, cy + 1.36, cy + 1.6, co - .32, co - .18, { col: C.roof, mat: M.PAINT });
    if (near && k % 2) { const au = w - cu, ir = { col: C.dark, mat: M.IRON }, yy = top + rh; box(au, au + .03, yy, yy + 1.7, rid, rid + .03, ir); for (let i = 0; i < 5; i++) box(au + .005, au + .025, yy + 1.05 + i * .14, yy + 1.07 + i * .14, rid - .35 + i * .04, rid + .38 - i * .04, ir); }
    if (d0 < 75 && (k * 7 + (side > 0 ? 3 : 0)) % 4 === 0) { // a lantern on a bracket
      const u = w * .5 + bw * .5 * (bays % 2 ? 1 : 0) , y = g0 + 3.0, ir = { col: C.dark, mat: M.IRON }; box(u - .02, u + .02, y + .42, y + .46, 0, .72, ir); box(u - .02, u + .02, y, y + .4, 0, .03, ir);
      box(u - .10, u + .10, y + .02, y + .34, .54, .74, { col: C.cream, mat: M.LAMP, nolm: true }); box(u - .14, u + .14, y + .34, y + .40, .50, .78, ir); lamps.push(L(u, y + .15, .95));
    }
  };
  for (const s of [-1, 1]) {
    let d = s < 0 ? 1.4 : 1.1, k = 0;
    while (d < 86) { const w = [5.0, 4.4, 5.8, 4.7, 5.3][(k * 3 + (s > 0 ? 2 : 0)) % 5]; const f = s < 0 ? [2, 3, 2, 2, 3, 2][k % 6] : [3, 2, 3, 3, 2][k % 5]; house(s, d, w, f, C[palette[s][k % 18]], k + (s > 0 ? 40 : 0)); d += w + .02; k++; }
  }
  // ---- the rest of town: plain boxes with painted windows, down the hill on either side
  const plain = (x, d, w, dep, h, col, ry) => {
    const y = ground(d) - 1, c = Math.cos(ry), n = Math.sin(ry), P = (a, b, e) => [x + a * c - e * n, y + b, -d + a * n + e * c], R = (a, b, e) => [a * c - e * n, b, a * n + e * c], hw = w / 2, hd = dep / 2, H = h + 1, rh = w * .27, kk = r() * 90 | 0, W = { col, mat: M.HILL, id: kk + 1, nolm: false };
    m.quad(P(-hw, 0, hd), P(hw, 0, hd), P(hw, H, hd), P(-hw, H, hd), { ...W, n: R(0, 0, 1) }); m.quad(P(-hw, 0, -hd), P(hw, 0, -hd), P(hw, H, -hd), P(-hw, H, -hd), { ...W, n: R(0, 0, -1) });
    m.quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(-hw, H, hd), P(-hw, H, -hd), { ...W, n: R(-1, 0, 0) }); m.quad(P(hw, 0, -hd), P(hw, 0, hd), P(hw, H, hd), P(hw, H, -hd), { ...W, n: R(1, 0, 0) });
    for (const e of [-hd, hd]) m.quad(P(-hw, H, e), P(hw, H, e), P(0, H + rh, e), P(0, H + rh, e), { ...W, id: 0, n: R(0, 0, e) });
    const rf = { col: C.roof.map(q => q * mix(.75, 1.2, r())), mat: M.ROOF }, o = hd + .25; m.quad(P(-hw - .3, H - .16, -o), P(-hw - .3, H - .16, o), P(0, H + rh, o), P(0, H + rh, -o), { ...rf, n: [0, 1, 0] }); m.quad(P(hw + .3, H - .16, -o), P(hw + .3, H - .16, o), P(0, H + rh, o), P(0, H + rh, -o), { ...rf, n: [0, 1, 0] });
  };
  const cols = Object.values(palette).flat();
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) for (let d = 26 + i * 3; d < 90; d += 6.4) { if (r() < .12) continue; plain(s * (18.5 + i * 9.5 + r() * 2), d + r() * 2, 5 + r() * 2, 5.5 + r() * 2.5, 5 + r() * 4, C[pick(cols)], r() < .5 ? 0 : Math.PI / 2 + (r() - .5) * .2); }
  // a church on the right, high enough to clear the roofs
  { const x = 24, d = 62, y = ground(62), w = { col: C.white, mat: M.PLASTER }, t = { col: C.stone, mat: M.TRIM };
    m.box(x - 2.2, x + 2.2, y - 2, y + 17, -d - 2.2, -d + 2.2, w, 'y'); m.box(x - 2.5, x + 2.5, y + 13, y + 13.4, -d - 2.5, -d + 2.5, t); m.box(x - 2.5, x + 2.5, y + 17, y + 17.5, -d - 2.5, -d + 2.5, t);
    for (const [a, b] of [[0, 2.22], [-2.22, 0], [2.22, 0]]) m.box(x + a - (b ? .6 : .02), x + a + (b ? .6 : .02), y + 14, y + 16, -d + b - (b ? .02 : .6), -d + b + (b ? .02 : .6), { col: C.dark, mat: M.PAINT }, 'yY');
    m.lathe(x, y + 17.5, -d, [[2.3, 0], [2.3, .8], [2.05, 2.0], [1.4, 3.0], [.5, 3.6], [.35, 4.6], [0, 5.4]], 16, { col: C.teal, mat: M.PAINT }); m.box(x - 4, x + 12, y - 2, y + 9, -d - 9, -d - 2.2, w, 'y'); m.quad([x - 4.3, y + 8.8, -d - 1.9], [x + 12.3, y + 8.8, -d - 1.9], [x + 12.3, y + 12, -d - 5.6], [x - 4.3, y + 12, -d - 5.6], { col: C.roof, mat: M.ROOF, n: [0, 1, 0] }); }
  // ---- washing lines
  const lines = [[12.5, 5.6, 5.2, .52, .93], [21, 5.4, 5.9, .06, .40], [36, 5.2, 5.4, .10, .62]];   // distance, height at each end, and the stretch that has washing on it
  for (const [d, ha, hb, ua, ub] of lines) {
    const y = u => ground(d) + mix(ha, hb, u) - 1.5 * u * (1 - u), x = u => mix(-HALF, HALF, u);
    for (let i = 0; i < 24; i++) { const a = i / 24, b = a + 1 / 24; m.quad([x(a), y(a), -d], [x(b), y(b), -d], [x(b), y(b) + .012, -d], [x(a), y(a) + .012, -d], { col: C.white, mat: M.IRON, nolm: true }); }
    // outlines hung from the line: half-widths down the garment
    const cut = [{ w: .80, h: 1.10, f: () => .5 }, { w: .62, h: .66, f: b => b < .30 ? .5 : .28 }, { w: .40, h: .84, f: b => .40 + .10 * b, legs: .3 }, { w: .52, h: .95, f: b => b < .12 ? .16 : .20 + .30 * b }, { w: .26, h: .40, f: () => .5 }];
    let u = ua; while (u < ub) {
      const k = cut[r() * 5 | 0], col = C[pick(['white', 'white', 'cream', 'sky', 'red', 'yellow', 'navy', 'coral', 'teal'])], G = 8, du = k.w / (2 * HALF), id = (d * 7 + u * 31) % 6.28;
      for (let j = 0; j < G; j++) for (const s of k.legs ? [-1, 1] : [0]) {
        const P = (a, b) => { const hw = k.f(b), c = s && b > k.legs ? (s < 0 ? mix(-hw, -.05, a) : mix(.05, hw, a)) : s ? (s < 0 ? mix(-hw, 0, a) : mix(0, hw, a)) : mix(-hw, hw, a); return [x(u + du * .5) + c * k.w, y(u + du * (.5 + c)) - k.h * b, -d]; }, N = 4;
        for (let i = 0; i < N; i++) m.quad(P(i / N, j / G), P((i + 1) / N, j / G), P((i + 1) / N, (j + 1) / G), P(i / N, (j + 1) / G), { col, mat: M.CLOTH, nolm: true, n: [0, 0, 1], w: [j / G, j / G, (j + 1) / G, (j + 1) / G], id, uv: [u * 10 + i, j] });
      }
      u += du + .012 + r() * .03;
    }
  }
  // ---- trees: a trunk, a few boughs, and a cloud of leaves whose colour and number the season sets
  const tree = (x, d, h, R) => {
    const y = ground(d), wd = { col: [.12, .085, .06], mat: M.PAINT, nolm: true }, limb = (a, b, r0, r1) => { const f = norm(sub(b, a)), s = norm(cross(f, [.3, .1, 1])), t = cross(s, f); for (let i = 0; i < 6; i++) { const A = i / 6 * 6.283, B = (i + 1) / 6 * 6.283, P = (o, q, k) => o.map((v, j) => v + (s[j] * Math.cos(q) + t[j] * Math.sin(q)) * k), n = s.map((v, j) => v * Math.cos((A + B) / 2) + t[j] * Math.sin((A + B) / 2)); m.quad(P(a, A, r0), P(a, B, r0), P(b, B, r1), P(b, A, r1), { ...wd, n }); } };
    const c = [x, y + h, -d], tip = [x + .1, y + h * .52, -d]; limb([x, y - .1, -d], tip, .16, .11); const ends = [];
    for (let i = 0; i < 9; i++) { const a = i * 2.4, e = [c[0] + Math.cos(a) * R * (.45 + r() * .3), c[1] + (r() - .35) * R * .8, c[2] + Math.sin(a) * R * (.45 + r() * .3)]; limb(tip, e, .06, .02); ends.push(e); for (let j = 0; j < 3; j++) { const f = add3(e, [(r() - .5) * R, r() * R * .6, (r() - .5) * R]); limb(e, f, .02, .006); ends.push(f); } }
    for (let i = 0; i < 3000; i++) {
      const e = ends[r() * ends.length | 0], q = add3(e, [(r() + r() - 1) * R * .55, (r() + r() - 1) * R * .42, (r() + r() - 1) * R * .55]), n = norm([(q[0] - c[0]) / R + (r() - .5) * .7, (q[1] - c[1]) / R + .45 + (r() - .5) * .5, (q[2] - c[2]) / R + (r() - .5) * .7]), s = norm(cross(n, [r() - .5, r() - .5, r() - .5])), t = cross(n, s), k = .026 + r() * .032;
      const P = (a, b) => q.map((v, j) => v + (s[j] * a + t[j] * b) * k), sh = r(); m.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), { col: [sh, r(), .5 + .5 * r()], mat: M.LEAF, nolm: true, card: true, n, w: [.35, .35, .35, .35], id: r() * 6.28 });
    }
  };
  tree(4.5, 6.4, 3.7, 1.6); tree(-4.8, 26, 3.6, 1.4); tree(4.8, 41, 3.8, 1.5); for (const x of [-22, -12, 11, 21]) tree(x, 99, 5, 2.1);
  m.box(3.95, 5.05, 0, .5, -6.95, -5.85, { col: C.stone, mat: M.STONE });
  // quay furniture and crates
  for (let x = -44; x <= 44; x += 8) { m.box(x - .05, x + .05, ground(100), ground(100) + 4, -104.05, -103.95, { col: C.dark, mat: M.IRON, nolm: true }); m.box(x - .2, x + .2, ground(100) + 4, ground(100) + 4.5, -104.2, -103.8, { col: C.cream, mat: M.LAMP, nolm: true }); }
  // breakwater and lighthouse
  for (let i = 0; i < 26; i++) { const t = i / 26, a = [mix(64, 21, t) + 14 * Math.sin(t * 3.14), mix(108, 236, t)], u = (i + 1) / 26, b = [mix(64, 21, u) + 14 * Math.sin(u * 3.14), mix(108, 236, u)], y = WATER + 2.4, h = 3; m.quad([a[0] - h, y, -a[1]], [a[0] + h, y, -a[1]], [b[0] + h, y, -b[1]], [b[0] - h, y, -b[1]], { col: C.stone, mat: M.STONE, n: [0, 1, 0] }); for (const s of [-1, 1]) m.quad([a[0] + s * h, y, -a[1]], [b[0] + s * h, y, -b[1]], [b[0] + s * (h + 1.5), WATER - 1, -b[1]], [a[0] + s * (h + 1.5), WATER - 1, -a[1]], { col: C.stone, mat: M.STONE, n: [s, .4, 0] }); }
  const lx = 21, lz = -238, ly = WATER + 2.4, wh = C.white, rd = C.red;
  m.lathe(lx, ly, lz, [[4.4, -4, C.stone], [4.4, .6, C.stone], [2.3, .6, wh], [2.1, 4, rd], [1.92, 7, wh], [1.76, 10, rd], [1.62, 13, wh], [1.5, 15.5, C.dark], [2.1, 15.8, C.dark], [2.1, 16.1, C.dark], [1.1, 16.1, C.dark]], 24, { col: wh, mat: M.PAINT });
  m.lathe(lx, ly + 16.1, lz, [[1.05, 0], [1.05, 1.9]], 12, { col: C.cream, mat: M.LAMP, nolm: true }); m.lathe(lx, ly + 18, lz, [[1.35, 0], [.9, .7], [0, 1.4]], 16, { col: rd, mat: M.PAINT });
  return { mesh: m, lamps, light: [lx, ly + 17, lz] };
}
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// The headlands across the bay, as a heightfield, with a scatter of white houses.
export function buildHills() {
  const m = new Mesh(), r = rng(5), h = (x, z) => { // z is distance
    const n = (a, b) => Math.sin(a * 1.7 + Math.sin(b * 2.1)) * .5 + Math.sin(b * 1.3 + a * .6 + 1) * .5, ridge = (cx, cz, w, l, H) => H * Math.exp(-(((x - cx) / w) ** 2) - ((z - cz) / l) ** 2);
    const b = ridge(-420, 900, 250, 330, 150) + ridge(-190, 760, 90, 170, 46) + ridge(-760, 1200, 300, 400, 230) + ridge(520, 1500, 280, 260, 105) + ridge(900, 1350, 330, 300, 190) + ridge(250, 1650, 130, 120, 34);
    return b * (1 + .16 * n(x / 60, z / 60) + .07 * n(x / 19, z / 23)) - 9;
  };
  const S = 26, V = (i, j) => { const x = -1250 + i * S, z = 520 + j * S; return [x, WATER + Math.max(-4, h(x, z)), -z]; };
  const NN = (i, j) => { const x = -1250 + i * S, z = 520 + j * S, e = 6; return norm([h(x - e, z) - h(x + e, z), 2 * e, -(h(x, z - e) - h(x, z + e))]); };
  for (let i = 0; i < 96; i++) for (let j = 0; j < 52; j++) {
    const p = [V(i, j), V(i + 1, j), V(i + 1, j + 1), V(i, j + 1)]; if (p.every(q => q[1] < WATER - 3)) continue;
    const y = p[0][1] - WATER, k = r(), g = y < 5 ? [.42, .36, .26] : [.10 + .05 * k, .15 + .05 * k, .055]; m.q.push({ p, n0: [0, 1, 0], ns: [NN(i, j), NN(i + 1, j), NN(i + 1, j + 1), NN(i, j + 1)], col: g, mat: M.STONE, nolm: true, id: 1 });
  }
  for (let i = 0; i < 520; i++) { const c = [[-190, 700, 90], [-330, 780, 130], [-90, 690, 50], [420, 1370, 120]][r() * 4 | 0], x = c[0] + (r() + r() - 1) * c[2] * 1.4, z = c[1] + (r() + r() - 1) * c[2], y = h(x, z); if (y < 3 || y > 80) continue; const w = 4 + r() * 4, t = WATER + y, col = [C.white, C.cream, C.white, C.pink, C.yellow][r() * 5 | 0], q = { mat: M.HILL, nolm: true, id: r() * 90 | 0 }; m.box(x - w, x + w, t - 6, t + 5 + r() * 5, -z - w * .7, -z + w * .7, { ...q, col }, 'yz'); m.box(x - w - .5, x + w + .5, t + 9, t + 11.5, -z - w * .7, -z + w * .7, { mat: M.PAINT, nolm: true, col: C.roof }, 'yz'); }
  return m;
}

// Tram, boats, balloon and the rest: built round the origin, placed by a matrix every frame.
export function buildProps() {
  const P = {}, B = f => { const m = new Mesh(); f(m, (o, x = {}) => ({ col: typeof o === 'string' ? C[o] : o, mat: M.PAINT, nolm: true, ...x })); return m; };
  P.tram = B((m, c) => { // 2.3 wide, 5.6 long, front at +z. The body stays level while the chassis leans with the hill.
    const w = 1.15, l = 2.8, y = .62; m.box(-w, w, y, y + .95, -l, l, c('yellow')); m.box(-w - .02, w + .02, y + .95, y + 1.03, -l - .02, l + .02, c('white')); m.box(-w, w, y + .38, y + .45, -l - .015, l + .015, c('white'));
    m.box(-w, w, y + 1.95, y + 2.22, -l, l, c('white')); m.box(-w - .1, w + .1, y + 2.22, y + 2.34, -l - .15, l + .15, c('cream')); m.box(-w * .6, w * .6, y + 2.34, y + 2.55, -l * .8, l * .8, c('cream'));
    for (const s of [-1, 1]) for (let i = 0; i <= 5; i++) { const z = -l + .06 + i * (2 * l - .12) / 5; m.box(s * w - .05, s * w + .05, y + 1.03, y + 1.95, z - .06, z + .06, c('white')); }
    for (const z of [-l, l]) for (const x of [-w, -.38, .38, w]) m.box(x - .05, x + .05, y + 1.03, y + 1.95, z - .05, z + .05, c('white'));
    m.quad([-w, y + .5, -l], [w, y + .5, -l], [w, y + .5, l], [-w, y + .5, l], c('wood', { n: [0, 1, 0] })); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const z = -1.9 + i * .95; m.box(s * .72 - .32, s * .72 + .32, y + .5, y + .95, z - .2, z + .2, c('wood')); m.box(s * .72 - .32, s * .72 + .32, y + .95, y + 1.42, z - .22, z - .16, c('wood')); }
    const px = { S: '111100111001111', E: '111100110100111', A: '010101111101101' }; [...'SEA'].forEach((ch, k) => [...px[ch]].forEach((q, i) => { if (q === '1') { const X = -.36 + k * .28 + (i % 3) * .06, Y = y + 2.14 - (i / 3 | 0) * .026; m.quad([X, Y - .026, l + .036], [X + .06, Y - .026, l + .036], [X + .06, Y, l + .036], [X, Y, l + .036], c('cream', { n: [0, 0, 1] })); } }));
    for (const x of [-.72, .72]) m.quad([x - .15, y + .56, l + .03], [x + .15, y + .56, l + .03], [x + .15, y + .86, l + .03], [x - .15, y + .86, l + .03], c('cream', { mat: M.LAMP, n: [0, 0, 1], id: 9 })); m.box(-.5, .5, y + 1.98, y + 2.17, l, l + .03, c('navy')); m.box(-w - .05, w + .05, y - .12, y, -l - .05, l + .2, c('dark'));
  });
  P.chassis = B((m, c) => { m.box(-1, 1, .28, .62, -2.7, 2.7, c('dark')); for (const x of [-.55, .55]) for (const z of [-1.8, 1.8]) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, b = (i + 1) / 12 * 6.283; m.quad([x, .3, z], [x, .3 + .3 * Math.sin(a), z + .3 * Math.cos(a)], [x, .3 + .3 * Math.sin(b), z + .3 * Math.cos(b)], [x, .3, z], c([.1, .1, .1], { n: [x, 0, 0] })); } });
  P.boat = B((m, c) => { // fishing boat, bow towards -z
    const W = t => .95 * Math.sin(Math.PI * Math.min(1, (1 - t) * .62 + .12)) ** .7 * (t > .75 ? 1 - ((t - .75) * 4) ** 2.2 : 1), n = 10, H = t => .75 + .55 * t ** 3; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, za = 2.6 - 5.4 * a, zb = 2.6 - 5.4 * b; for (const s of [-1, 1]) { m.quad([s * W(a) * .55, -.25, za], [s * W(b) * .55, -.25, zb], [s * W(b) * .95, H(b) * .65, zb], [s * W(a) * .95, H(a) * .65, za], c([1, 1, 1], { mat: M.HULL, n: [s, -.2, 0] })); m.quad([s * W(a) * .95, H(a) * .65, za], [s * W(b) * .95, H(b) * .65, zb], [s * W(b), H(b), zb], [s * W(a), H(a), za], c('white', { n: [s, 0, 0] })); } m.quad([-W(a), H(a) - .2, za], [W(a), H(a) - .2, za], [W(b), H(b) - .2, zb], [-W(b), H(b) - .2, zb], c([.35, .2, .1], { n: [0, 1, 0] })); }
    m.quad([-W(0), -.25, 2.6], [W(0), -.25, 2.6], [W(0), .75, 2.6], [-W(0), .75, 2.6], c('white', { n: [0, 0, 1] })); m.box(-.5, .5, .5, 1.75, .2, 1.5, c('white')); m.box(-.6, .6, 1.75, 1.85, .05, 1.65, c('red')); m.box(-.04, .04, .5, 3.4, -.3, -.22, c('wood')); });
  P.sail = B((m, c) => { const G = 6; m.box(-.05, .05, .2, 7.6, -.05, .05, c('wood')); for (let i = 0; i < 8; i++) { const a = i / 8, b = (i + 1) / 8, W = t => .75 * Math.sin(Math.PI * Math.min(1, t * .8 + .12)); for (const s of [-1, 1]) m.quad([0, -.3, 2.6 - 5.4 * a], [0, -.3, 2.6 - 5.4 * b], [s * W(1 - b), .55, 2.6 - 5.4 * b], [s * W(1 - a), .55, 2.6 - 5.4 * a], c([1, 1, 1], { mat: M.HULL, n: [s, 0, 0] })); m.quad([-W(1 - a), .55, 2.6 - 5.4 * a], [W(1 - a), .55, 2.6 - 5.4 * a], [W(1 - b), .55, 2.6 - 5.4 * b], [-W(1 - b), .55, 2.6 - 5.4 * b], c('wood', { n: [0, 1, 0] })); }
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { const S1 = (u, v) => [Math.sin(u * 2.4) * .55 * (1 - v) * u, 1 + 6.4 * v, .1 + 2.7 * u * (1 - v)], S2 = (u, v) => [Math.sin(u * 3.1) * .4 * (1 - v), .9 + 5.6 * v * (1), -.15 - 2.3 * (1 - v) * u]; for (const S of [S1, S2]) m.quad(S(i / G, j / G), S((i + 1) / G, j / G), S((i + 1) / G, (j + 1) / G), S(i / G, (j + 1) / G), c('white', { mat: M.CLOTH, n: [1, 0, 0] })); } });
  P.balloon = B((m, c) => { const pr = []; for (let i = 0; i <= 22; i++) { const t = i / 22, a = Math.PI * (1 - t); pr.push([5.2 * Math.sin(a) ** (t < .5 ? 1.25 : .95) + .55 * (1 - t) ** 3, 14 * t - 1.6 * Math.sin(Math.PI * t) + 3]); } const seg = 24, st = ['red', 'white', 'yellow', 'white']; for (let i = 0; i < seg; i++) for (let k = 0; k < 22; k++) { const a = i / seg * 6.2832, b = (i + 1) / seg * 6.2832, Q = (p, t) => [p[0] * Math.cos(t), p[1], p[0] * Math.sin(t)], band = k > 9 && k < 13; m.quad(Q(pr[k], a), Q(pr[k], b), Q(pr[k + 1], b), Q(pr[k + 1], a), c(band ? 'navy' : st[(i >> 1) % 4], { mat: M.CLOTH, round: [0, 0, pr[k + 1][1] - pr[k][1], pr[k][0] - pr[k + 1][0]], n: [Math.cos((a + b) / 2) * (pr[k + 1][1] - pr[k][1]), pr[k][0] - pr[k + 1][0], Math.sin((a + b) / 2) * (pr[k + 1][1] - pr[k][1])] })); }
    m.box(-.8, .8, -.6, .5, -.8, .8, c([.35, .2, .09])); for (const x of [-.75, .75]) for (const z of [-.75, .75]) m.box(x - .02, x + .02, .5, 3.2, z - .02, z + .02, c('dark')); m.box(-.18, .18, 1.7, 2.3, -.18, .18, c('cream', { mat: M.LAMP, id: 8 })); });
  P.bunting = B((m, c) => { const cl = ['red', 'yellow', 'white', 'teal', 'navy', 'coral']; for (let k = 0; k < 9; k++) { const d = 7 + k * 6.3, ya = ground(d) + 5.6, s = k % 2 ? 1 : -1, P0 = u => [mix(-HALF, HALF, u), ya - 4 * u * (1 - u) * 1.1, -d - s * (u - .5) * 4]; for (let i = 0; i < 26; i++) { const a = P0(i / 26), b = P0((i + 1) / 26), t = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - .42, (a[2] + b[2]) / 2]; m.quad(a, b, t, t, c(cl[i % 6], { mat: M.CLOTH, n: [0, 0, 1], w: [0, 0, 1, 1], id: i })); } } });
  P.snowman = B((m, c) => { const ball = (y, r) => m.lathe(0, y, 0, Array.from({ length: 9 }, (_, i) => { const t = i / 8 * Math.PI; return [r * Math.sin(t) + .001, -r * .93 * Math.cos(t)]; }), 18, c([.82, .85, .9])); ball(.42, .48); ball(1.08, .34); ball(1.56, .23);
    const e = c('dark'); for (const x of [-.08, .08]) m.box(x - .02, x + .02, 1.60, 1.64, .19, .23, e); for (let i = 0; i < 5; i++) { const a = (i - 2) * .4; m.box(Math.sin(a) * .11 - .012, Math.sin(a) * .11 + .012, 1.53 - Math.cos(a) * .06, 1.555 - Math.cos(a) * .06, .20, .225, e); } for (const y of [.98, 1.1, 1.22]) m.box(-.022, .022, y, y + .044, .30, .35, e);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, b = (i + 1) / 6 * 6.283; m.quad([.035 * Math.cos(a), 1.575 + .035 * Math.sin(a), .2], [.035 * Math.cos(b), 1.575 + .035 * Math.sin(b), .2], [0, 1.56, .46], [0, 1.56, .46], c([.75, .25, .03], { n: [Math.cos(a), Math.sin(a), .2] })); }
    m.lathe(0, 1.36, 0, [[.24, 0], [.27, .05], [.24, .10]], 16, c('red')); m.box(.1, .2, .95, 1.4, .24, .30, c('red')); m.lathe(0, 1.73, 0, [[.30, 0], [.30, .02], [.17, .025], [.17, .26], [0, .26]], 16, c('dark')); for (const s of [-1, 1]) m.quad([s * .3, 1.12, 0], [s * .3, 1.15, 0], [s * .82, 1.5, .1], [s * .82, 1.48, .1], c('wood', { n: [0, 0, 1] })); });
  P.gull = B((m, c) => { for (const s of [-1, 1]) { m.quad([0, 0, -.12], [0, 0, .12], [s * .45, 0, .12], [s * .45, 0, -.14], c('white', { n: [0, 1, 0], w: [0, 0, .35, .35] })); m.quad([s * .45, 0, -.14], [s * .45, 0, .12], [s * 1.0, 0, .16], [s * 1.0, 0, .08], c([.25, .27, .3], { n: [0, 1, 0], w: [.35, .35, 1, 1] })); } for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, b = (i + 1) / 6 * 6.283; m.quad([.09 * Math.cos(a), .09 * Math.sin(a), 0], [.09 * Math.cos(b), .09 * Math.sin(b), 0], [0, 0, -.42], [0, 0, -.42], c('white', { n: [Math.cos(a), Math.sin(a), -.3] })); m.quad([.09 * Math.cos(a), .09 * Math.sin(a), 0], [.09 * Math.cos(b), .09 * Math.sin(b), 0], [0, 0, .4], [0, 0, .4], c('white', { n: [Math.cos(a), Math.sin(a), .3] })); } });
  return P;
}
