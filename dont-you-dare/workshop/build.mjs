// Carves the cat, its paw and the hand out of distance fields and writes ../flesh.bin. Run: node workshop/build.mjs
// Centimetres. Cat head: origin between the eyes, +z forwards, +y up. Paw: origin on the contact point, pads towards +z, toes up.
// Hand: origin at the centre of the globe it is holding.
import { writeFileSync } from 'fs';
import { add, sub, mul, dot, cross, norm, len, clamp, mix, smooth } from '../js/math.js';

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const ell = (p, c, r) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], a = Math.hypot(x / r[0], y / r[1], z / r[2]), b = Math.hypot(x / r[0] / r[0], y / r[1] / r[1], z / r[2] / r[2]); return b < 1e-9 ? -Math.min(...r) : a * (a - 1) / b; };
const cap = (p, a, b, r0, r1) => { const pa = sub(p, a), ba = sub(b, a), t = clamp(dot(pa, ba) / dot(ba, ba)); return len(sub(pa, mul(ba, t))) - mix(r0, r1, t); };

// ── head ──
export const EYE = [2.05, .02, 1.02], EYE_R = 1.2;
function ear(p) {
  const B = [2.75, 3.1, -2.3], T = [4.35, 8.1, -2.5], a = norm(sub(T, B)), H = len(sub(T, B)); let f = [.42, .05, 1]; f = norm(sub(f, mul(a, dot(f, a)))); const s = cross(a, f), q = sub(p, B);
  const h = dot(q, a), t = clamp(h / H), w = 2.35 * Math.pow(1 - t, .70) + .06, u = dot(q, s), d = dot(q, f), k = clamp(1 - (u / w) ** 2, -1, 1), dep = -1.55 * k * (1 - t * .75) + .35;
  const sh = Math.max((Math.abs(d - dep) - .20) * .55, (Math.abs(u) - w) * .6, h - H, -h - 1.4);
  return { sh, inner: d > dep && h > -.6 && Math.abs(u) < w * .80 && h < H * .93, t };
}
const leather = p => { const a = Math.abs(p[0]), q = [a, p[1], p[2]]; return smin(ell(q, [.30, -1.16, 3.42], [.36, .24, .40]), ell(q, [0, -1.42, 3.50], [.26, .34, .38]), .55); };
const headD = p0 => {
  const p = [Math.abs(p0[0]), p0[1], p0[2]];
  let d = ell(p, [0, 1.2, -2.7], [4.15, 3.6, 4.5]);
  d = smin(d, ell(p, [0, 1.9, -.5], [2.7, 1.95, 2.0]), 1.0);
  d = smin(d, ell(p, [2.6, -1.75, -1.1], [2.05, 1.95, 2.4]), 1.5);
  d = smin(d, ell(p, [0, -2.6, .1], [1.9, 1.45, 2.8]), 1.2);
  d = smin(d, cap(p, [0, 1.2, .75], [0, -1.05, 2.75], 1.25, .88), .8);
  d = smin(d, ell(p, [.92, -2.12, 2.55], [1.1, .84, 1.1]), .42);
  d = smin(d, ell(p, [0, -3.05, 2.1], [.88, .62, .95]), .45);
  d = smin(d, ear(p).sh, .55);
  // brow, socket, lids
  const e = sub(p, EYE), r = len(e);
  d = smin(d, r - 1.40, .55);
  const y = e[1] - .13 * e[0], u = e[0], open = Math.max(Math.hypot(u / 1.16, y / (y > 0 ? 1.0 : .92)) - 1, -(e[2] - .1));
  d = smax(d, -open, .16);
  // nose leather, nostrils, the seam down to the mouth
  d = smin(d, leather(p), .14);
  d = smax(d, -(Math.hypot((p[0] - .33) * .8, p[1] + 1.33, p[2] - 3.84) - .115), .06);
  d = smax(d, -cap(p, [0, -1.6, 3.75], [0, -2.45, 3.55], .06, .06), .12);
  d = smax(d, -cap(p, [0, -2.5, 3.6], [1.15, -2.86, 2.75], .07, .05), .12);
  return d;
};
const headA = (p0, n) => {
  const p = [Math.abs(p0[0]), p0[1], p0[2]], wob = .35 * Math.sin(p0[1] * 2.3 + p0[0] * 1.3) + .2 * Math.sin(p0[0] * 5 + p0[1] * 4);
  // white: muzzle, chin, a narrow blaze between the eyes
  let w = smooth(.35, -.15, ell(p, [0, -2.55, 2.3], [2.15 + wob * .3, 1.55, 2.3]));
  w = Math.max(w, smooth(.16, -.05, Math.abs(p0[0] + .05 * wob) - mix(.72, .10, clamp((p[1] + 1.4) / 3.6))) * (p[2] > .5 ? 1 : 0) * smooth(2.6, 1.9, p[1]));
  w = Math.max(w, smooth(-3.0, -3.6, p[1]) * smooth(3.0, 2.0, p[0]));
  const nose = smooth(.09, .01, leather(p)), E = ear(p), inn = E.inner && Math.abs(E.sh) < .3 && dot(n, [n[0] > 0 ? .42 : -.42, 0, 1]) > .1 ? 1 : 0;
  const r = len(sub(p, EYE)), lid = smooth(1.62, 1.36, r) * (p[2] > EYE[2] - .3 ? 1 : 0);
  let L = mix(.55, 1.5, smooth(2.6, -1.5, p[2])); L = mix(L, .22, smooth(1.4, .2, len(sub(p, [0, -1.6, 3.3])) - .4)); L = mix(L, 2.3, smooth(1.4, 3.6, p[0]) * smooth(1.6, -.6, p[1]) * smooth(2.2, .4, p[2])); L = mix(L, .28, smooth(2.2, 1.45, r) * smooth(-.4, .6, p[2])); L = mix(L, .34, smooth(3.6, 4.6, p[1])); L = mix(L, 2.4, smooth(-3, -5, p[2]) * smooth(3, 0, p[1]));
  if (nose > .3 || lid > .75) L = 0; if (inn) L = .001;
  return [w, Math.max(nose, inn * .5, lid * .0), L / 4, smooth(-6.5, -3.2, p0[2] + .25 * p0[1])];
};
// ── body ──
const bodyD = p0 => { const p = [Math.abs(p0[0]), p0[1], p0[2]]; let d = cap(p, [0, -2.2, -4.2], [0, -9, -7], 3.3, 4.6); d = smin(d, ell(p, [0, -13.5, -8.2], [5.6, 7.5, 5.4]), 2.5); d = smin(d, ell(p, [4.0, -15, -8], [2.9, 6.5, 4.2]), 2); d = smin(d, ell(p, [0, -14.5, -18], [7.4, 8.6, 11]), 3); return d; };
const bodyA = p0 => { const x = Math.abs(p0[0]), w = smooth(3.4, 2.3, x + .5 * Math.sin(p0[1])) * smooth(-9, -5.5, p0[2]) * smooth(-2, -3.6, p0[1]); return [w, 0, mix(2.4, 3.2, smooth(-4, -9, p0[1])) / 4, smooth(-9, -2, p0[1])]; };
// ── paw ──
const TOE = [[-1.18, .62], [-.42, 1.18], [.42, 1.18], [1.18, .62]];
const pads = p => { let d = ell(p, [0, -.28, -.10], [.62, .46, .36]); for (const s of [-1, 1]) d = smin(d, ell(p, [s * .50, -.70, -.12], [.43, .38, .34]), .22); for (const [x, y] of TOE) d = Math.min(d, ell(p, [x, y + .20, -.16], [.29, .37, .28])); return d; };
const pawD = p => {
  let d = ell(p, [0, -.35, -.95], [1.55, 1.45, .88]);
  for (const [x, y] of TOE) d = smin(d, ell(p, [x * 1.02, y + .02, -.82], [.55, .92, .74]), .16);
  d = smin(d, cap(p, [0, -1.2, -1.25], [0, -4.6, -6.0], 1.22, 1.25), .9); d = smin(d, cap(p, [0, -4.6, -6.0], [0, -11, -26], 1.25, 2.3), 1.2);
  return smin(d, pads(p), .07);
};
const pawA = p => { const k = pads(p), pad = smooth(.10, .02, k), s = p[2] * .9 + p[1] * .42 + .5 * Math.sin(p[0] * 3); return [smooth(-11.5, -9.6, s), pad, (pad > .3 ? 0 : mix(.42, 1.5, smooth(-1, -9, p[2]))) / 4, 1]; };
// ── hand ──
const RO = 6.27, D2 = Math.PI / 180, at = (az, el, r) => [Math.cos(az * D2) * Math.cos(el * D2) * r, Math.sin(el * D2) * r, Math.sin(az * D2) * Math.cos(el * D2) * r];
const WR = [10.2, -1.6, 6.6], FING = [[24, .92, 0], [7, .97, -3], [-10, .92, 0], [-26, .80, 6]].map(([el, r, o]) => { const e2 = el * .82; return [at(-8 + o, el * 1.12, RO + r + .7), at(-50 + o, el, RO + r + .12), at(-82 + o, e2, RO + r * .86), at(-106 + o * 2, e2 * .95, RO + r * .72)].map((p, i) => ({ p, r: r * [1.06, .98, .86, .72][i] })); });
const TH = [{ p: [9.4, 1.4, 5.2], r: 1.45 }, { p: at(42, 24, RO + 1.45), r: 1.2 }, { p: at(66, 19, RO + 1.02), r: 1.02 }, { p: at(92, 14, RO + .80), r: .84 }];
const chain = (p, c) => { let d = 1e9; for (let i = 1; i < c.length; i++) { d = smin(d, cap(p, c[i - 1].p, c[i].p, c[i - 1].r * .97, c[i].r * .97), .18); d = smin(d, len(sub(p, c[i - 1].p)) - c[i - 1].r * 1.03, .35); } return d; };
const nailF = [...FING, TH].map(c => { const a = c[2].p, b = c[3].p, ax = norm(sub(b, a)), up = norm(sub(b, mul(ax, dot(b, ax)))); return { c: add(b, mul(up, c[3].r * .74)), ax, up, r: c[3].r }; });
const nails = p => { let d = 1e9; for (const n of nailF) { const q = sub(p, n.c), s = cross(n.ax, n.up); d = Math.min(d, ell([dot(q, s), dot(q, n.up), dot(q, n.ax) + .05], [0, 0, 0], [n.r * .72, n.r * .32, n.r * .95])); } return d; };
const E1 = [20, -7, 24];
const wool = p => { const a = sub(E1, WR), t = clamp(dot(sub(p, WR), a) / dot(a, a)); const r = 3.1 + 1.0 * t + .22 * smooth(.30, .27, t) * smooth(.13, .14, t); return Math.max(len(sub(sub(p, WR), mul(a, t))) - r, .13 - t > 0 ? (.13 - t) * 24 : -9); };
const handSkin = p => { let d = 1e9; for (const f of FING) { d = smin(d, chain(p, f), .22); } let m = 1e9; for (const f of FING) m = smin(m, cap(p, WR, f[0].p, 1.75, f[0].r * 1.22), 1.3); d = smin(d, m, .7); d = smin(d, chain(p, TH), .8); d = smin(d, cap(p, WR, E1, 2.15, 2.6), 1.5); return d; };
const handD = p => { let d = handSkin(p); d = smin(d, nails(p), .06); d = Math.min(d, wool(p)); return smax(d, RO - .02 - len(p), .15); };
const handA = p => { if (wool(p) < .06) return [.34, .50, .42, .1]; if (nails(p) < .035) return [.96, .80, .74, .5]; const t = Math.min(...[...FING, TH].map(c => len(sub(p, c[3].p)))), k = Math.min(...FING.flatMap(c => [len(sub(p, c[1].p)), len(sub(p, c[2].p))])); const f = smooth(1.9, .6, t) * .5 + smooth(1.5, .8, k) * .25; return [mix(.80, .83, f), mix(.64, .53, f), mix(.56, .46, f), 1]; };

// Naive surface nets over blocks that the surface can reach.
function nets(D, A, lo, hi, h) {
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / h) + 1), [nx, ny, nz] = n, B = 8, g = new Float32Array(nx * ny * nz).fill(9), id = (x, y, z) => (z * ny + y) * nx + x;
  for (let z = 0; z < nz; z += B) for (let y = 0; y < ny; y += B) for (let x = 0; x < nx; x += B) {
    const c = [lo[0] + (x + B / 2) * h, lo[1] + (y + B / 2) * h, lo[2] + (z + B / 2) * h]; const d = D(c); if (Math.abs(d) > h * B * 1.5) { if (d < 0) for (let k = z; k < Math.min(nz, z + B); k++) for (let j = y; j < Math.min(ny, y + B); j++) g.fill(-9, id(x, j, k), id(Math.min(nx, x + B), j, k)); continue; }
    for (let k = z; k < Math.min(nz, z + B); k++) for (let j = y; j < Math.min(ny, y + B); j++) for (let i = x; i < Math.min(nx, x + B); i++) g[id(i, j, k)] = D([lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]);
  }
  const vi = new Int32Array(g.length).fill(-1), P = [], N = [], C = [], I = [], off = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], ed = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const v = off.map(o => g[id(x + o[0], y + o[1], z + o[2])]); let m = 0; v.forEach((q, i) => { if (q < 0) m |= 1 << i; }); if (m === 0 || m === 255) continue;
    let s = [0, 0, 0], c = 0; for (const [a, b] of ed) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); for (let k = 0; k < 3; k++) s[k] += off[a][k] + (off[b][k] - off[a][k]) * t; c++; }
    let p = [lo[0] + (x + s[0] / c) * h, lo[1] + (y + s[1] / c) * h, lo[2] + (z + s[2] / c) * h]; const e = h * .35, gr = () => norm([D([p[0] + e, p[1], p[2]]) - D([p[0] - e, p[1], p[2]]), D([p[0], p[1] + e, p[2]]) - D([p[0], p[1] - e, p[2]]), D([p[0], p[1], p[2] + e]) - D([p[0], p[1], p[2] - e])]);
    let nn = gr(); p = sub(p, mul(nn, clamp(D(p), -h, h) * .8)); nn = gr();
    vi[id(x, y, z)] = P.length / 3; P.push(...p); N.push(...nn); C.push(...A(p, nn));
  }
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const a = g[id(x, y, z)] < 0;
    const q = (b, i0, i1, i2, i3) => { if (a === b) return; const k = [i0, i1, i2, i3].map(i => vi[i]); if (k.some(v => v < 0)) return; a ? I.push(k[0], k[1], k[2], k[0], k[2], k[3]) : I.push(k[0], k[2], k[1], k[0], k[3], k[2]); };
    q(g[id(x + 1, y, z)] < 0, id(x, y - 1, z - 1), id(x, y, z - 1), id(x, y, z), id(x, y - 1, z));
    q(g[id(x, y + 1, z)] < 0, id(x - 1, y, z - 1), id(x - 1, y, z), id(x, y, z), id(x, y, z - 1));
    q(g[id(x, y, z + 1)] < 0, id(x - 1, y - 1, z), id(x, y - 1, z), id(x, y, z), id(x - 1, y, z));
  }
  return { P, N, C, I };
}

const parts = {}, bufs = []; let off = 0;
const put = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4, o = off; bufs.push(b, Buffer.alloc(pad)); off += b.length + pad; return o; };
const bake = (name, D, A, lo, hi, h) => {
  const t = Date.now(), m = nets(D, A, lo, hi, h), n = m.P.length / 3, R = Math.max(...lo.map(Math.abs), ...hi.map(Math.abs)), s = R / 32000;
  const p = new Int16Array(n * 3), q = new Int8Array(n * 4), c = new Uint8Array(n * 4), i = n < 65536 ? new Uint16Array(m.I) : new Uint32Array(m.I);
  for (let k = 0; k < n; k++) { for (let e = 0; e < 3; e++) { p[k * 3 + e] = Math.round(m.P[k * 3 + e] / s); q[k * 4 + e] = Math.round(m.N[k * 3 + e] * 127); } for (let e = 0; e < 4; e++) c[k * 4 + e] = Math.round(clamp(m.C[k * 4 + e]) * 255); }
  parts[name] = { n, s, p: put(p), q: put(q), c: put(c), i: put(i), ni: i.length, w: i.BYTES_PER_ELEMENT };
  console.log(name, n, 'verts', m.I.length / 3, 'tris', Date.now() - t, 'ms');
};
bake('head', headD, headA, [-6.2, -5.6, -8.2], [6.2, 8.8, 4.6], .175);
bake('body', bodyD, bodyA, [-9, -24, -30], [9, 1.5, .5], .55);
bake('paw', pawD, pawA, [-3, -14.5, -30], [3, 2.8, .6], .19);
bake('hand', handD, handA, [-6, -14, -9.5], [25, 7.5, 28], .27);
const head = Buffer.from(JSON.stringify(parts).padEnd(Math.ceil(JSON.stringify(parts).length / 4) * 4));
const n = Buffer.alloc(4); n.writeUInt32LE(head.length);
writeFileSync(new URL('../flesh.bin', import.meta.url), Buffer.concat([n, head, ...bufs]));
console.log('flesh.bin', Math.round((off + head.length) / 1024), 'KB');
