'use strict';
/* Procedural props. Vertex layout: position 3, normal 3, uv 2, material, part seed. */
const MAT = { body: 0, cabin: 1, wheel: 2, wall: 3, glass: 4, metal: 5, lamp: 6, blower: 7, sign: 8, trim: 9, flag: 10, cord: 11, pylon: 12 };

class Builder {
  constructor() { this.d = []; }
  v(p, n, u, w, m, s) { this.d.push(p[0], p[1], p[2], n[0], n[1], n[2], u, w, m, s); }
  quad(a, b, c, d, m, s = 0, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const n = V3.norm(V3.cross(V3.sub(b, a), V3.sub(d, a)));
    const P = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) this.v(P[i], n, uv[i][0], uv[i][1], m, s);
  }
  box(x0, y0, z0, x1, y1, z1, m, s = 0) {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], m, s);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], m, s);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], m, s);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], m, s);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], m, s);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], m, s);
  }
  /* rings: array of arrays of points, smooth normals */
  loft(rings, closed, m, s = 0, flip = false) {
    const R = rings.length, N = rings[0].length, nrm = [];
    for (let r = 0; r < R; r++) { nrm.push([]); for (let i = 0; i < N; i++) {
      const a = rings[Math.max(0, r - 1)][i], b = rings[Math.min(R - 1, r + 1)][i];
      const c = closed ? rings[r][(i + N - 1) % N] : rings[r][Math.max(0, i - 1)], e = closed ? rings[r][(i + 1) % N] : rings[r][Math.min(N - 1, i + 1)];
      let n = V3.cross(V3.sub(e, c), V3.sub(b, a)); if (flip) n = V3.mul(n, -1);
      nrm[r].push(V3.norm(n)); } }
    const lim = closed ? N : N - 1;
    for (let r = 0; r < R - 1; r++) for (let i = 0; i < lim; i++) {
      const j = (i + 1) % N, q = [[r, i], [r, j], [r + 1, j], [r + 1, i]];
      for (const k of [0, 1, 2, 0, 2, 3]) { const [a, b] = q[k]; this.v(rings[a][b], nrm[a][b], b / N, a / (R - 1), m, s); }
    }
  }
  cyl(x, z, y0, y1, r, m, s = 0, n = 14, cap = true, r1 = r) {
    const ring = (y, rr) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return [x + Math.sin(a) * rr, y, z + Math.cos(a) * rr]; });
    this.loft([ring(y0, r), ring(y1, r1)], true, m, s);
    if (cap) { const a = ring(y1, r1); for (let i = 0; i < n; i++) { this.v([x, y1, z], [0, 1, 0], 0, 0, m, s); this.v(a[i], [0, 1, 0], 1, 0, m, s); this.v(a[(i + 1) % n], [0, 1, 0], 1, 1, m, s); } }
  }
  array() { return new Float32Array(this.d); }
}
const PROP_ATTR = [[0, 3, 0], [1, 3, 3], [2, 2, 6], [3, 2, 8]];

/* A small hatchback, nose towards +x. */
function carMesh() {
  const B = new Builder();
  const interp = (tab, x) => { for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { let t = (x - tab[i - 1][0]) / (tab[i][0] - tab[i - 1][0]); t = t * t * (3 - 2 * t) * .5 + t * .5; return tab[i - 1][1] + (tab[i][1] - tab[i - 1][1]) * t; } return tab[tab.length - 1][1]; };
  const top = [[-2.02, .70], [-1.95, .90], [-1.5, .97], [.8, .95], [1.3, .90], [1.85, .78], [2.03, .62]];
  const bot = [[-2.02, .42], [-1.85, .27], [-1.0, .22], [1.2, .22], [1.9, .26], [2.03, .38]];
  const wid = [[-2.02, .62], [-1.88, .78], [-1.2, .86], [.9, .86], [1.6, .82], [1.92, .70], [2.03, .52]];
  const xs = [-2.02, -1.99, -1.93, -1.8, -1.55, -1.28, -1.0, -.6, -.2, .2, .6, .95, 1.25, 1.5, 1.7, 1.86, 1.97, 2.03];
  const NP = 22, rings = xs.map(x => {
    const t = interp(top, x), b = interp(bot, x), w = interp(wid, x), cy = (t + b) / 2, hy = (t - b) / 2;
    return Array.from({ length: NP }, (_, i) => {
      const a = i / NP * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), e = .46;
      const yy = Math.sign(s) * Math.pow(Math.abs(s), e), zz = Math.sign(c) * Math.pow(Math.abs(c), e);
      const tuck = 1 - .09 * Math.max(0, yy) - .05 * Math.max(0, -yy);
      return [x, cy + hy * yy, zz * w * tuck];
    });
  });
  B.loft(rings, true, MAT.body, 0, true);
  for (const [r, sg] of [[rings[0], -1], [rings[rings.length - 1], 1]]) { // close the bumpers
    const c = [r[0][0], .5, 0];
    for (let i = 0; i < NP; i++) { const a = r[i], b = r[(i + 1) % NP]; for (const p of sg > 0 ? [c, b, a] : [c, a, b]) B.v(p, [sg, 0, 0], 0, 0, MAT.body, 0); }
  }
  // greenhouse
  const roof = [[-1.86, .93], [-1.50, 1.30], [-1.25, 1.41], [-.5, 1.46], [.1, 1.42], [.35, 1.34], [1.02, .93]];
  const cx = [-1.86, -1.72, -1.5, -1.3, -1.0, -.6, -.2, .1, .3, .5, .75, 1.02];
  const cr = cx.map(x => {
    const t = interp(roof, x), pts = [];
    const f = Math.max(0, (t - .93) / .53), wb = .77, wt = .57, w1 = wb + (wt - wb) * f;
    const prof = [[wb, 0], [wb + (w1 - wb) * .33, .33], [wb + (w1 - wb) * .70, .70], [w1 * .985, .90], [w1 * .90, .985], [w1 * .5, 1.02], [0, 1.03]];
    for (const [z, h] of prof) pts.push([x, .93 + (t - .93) * h, z]);
    for (let i = prof.length - 2; i >= 0; i--) pts.push([x, .93 + (t - .93) * prof[i][1], -prof[i][0]]);
    return pts;
  });
  B.loft(cr, false, MAT.cabin, 0, true);
  B.box(-1.75, .015, -.66, 1.75, .27, .66, MAT.wheel, 0);   // the dark under it
  for (const x of [-1.27, 1.30]) for (const z of [-.74, .74]) {
    const n = 16, sg = Math.sign(z), ring = (r, zz) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return [x + Math.sin(a) * r, .315 + Math.cos(a) * r, zz]; });
    B.loft([ring(.315, z - sg * .10), ring(.315, z + sg * .09), ring(.28, z + sg * .115), ring(.19, z + sg * .10), ring(.02, z + sg * .085)], true, MAT.wheel, 0, sg < 0);
  }
  return B.array();
}

/* Showroom, roof sign, lamp posts, pole sign: everything in the lot that is not a car. */
function lotMesh(posts) {
  const B = new Builder();
  const X0 = -31, X1 = 1, Z = -36, D = 13;
  B.box(X0, 0, Z - D, X1, .18, Z, MAT.wall, .95);
  for (let i = 0; i < 8; i++) { const x = X0 + .6 + i * (X1 - X0 - 1.2) / 8, w = (X1 - X0 - 1.2) / 8; B.quad([x + .06, .18, Z - .6], [x + w - .06, .18, Z - .6], [x + w - .06, 3.7, Z - .6], [x + .06, 3.7, Z - .6], MAT.glass, .1 + .08 * i); }
  for (let i = 0; i <= 8; i++) { const x = X0 + .6 + i * (X1 - X0 - 1.2) / 8; B.box(x - .09, .18, Z - .7, x + .09, 3.7, Z - .45, MAT.metal, .35 + .05 * i); }
  B.box(X0, .18, Z - D, X0 + .3, 3.7, Z - .6, MAT.wall, .6); B.box(X1 - .3, .18, Z - D, X1, 3.7, Z - .6, MAT.wall, .55); B.box(X0, .18, Z - D, X1, 3.7, Z - D + .3, MAT.wall, .8);
  B.box(X0 - .7, 3.7, Z - D - .3, X1 + .7, 4.5, Z + .7, MAT.trim, .45);
  const sx = -25.5, sw = 21; // the name, on legs
  for (let i = 0; i < 6; i++) B.box(sx + .8 + i * (sw - 1.6) / 5 - .05, 4.5, Z - 2.2, sx + .8 + i * (sw - 1.6) / 5 + .05, 5.2, Z - 2.1, MAT.metal, .2);
  B.quad([sx, 5.0, Z - 2], [sx + sw, 5.0, Z - 2], [sx + sw, 8.4, Z - 2], [sx, 8.4, Z - 2], MAT.sign, .2);
  for (const [x, z] of posts) {
    B.cyl(x, z, 0, .7, .22, MAT.wall, .5, 10);
    B.cyl(x, z, .7, 8.6, .075, MAT.metal, .3 + .3 * h01(x * 7 + z), 8, true, .05);
    B.box(x - 1.15, 8.52, z - .05, x + 1.15, 8.6, z + .05, MAT.metal, .3 + .3 * h01(x * 7 + z));
    for (const s of [-1, 1]) B.box(x + s * 1.15 - .34, 8.42, z - .17, x + s * 1.15 + .34, 8.56, z + .17, MAT.lamp, .3 + .3 * h01(x * 7 + z));
  }
  return B.array();
}
const h01 = x => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };

/* Pennants on sagging lines. uv = (phase, 0 at the line .. 1 at the tip), seed picks the colour. */
function buntingMesh(lines) {
  const B = new Builder(); let k = 0;
  for (const [a, b, sag] of lines) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.round(L / .52);
    const P = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    const d = V3.norm([b[0] - a[0], 0, b[2] - a[2]]), nn = [-d[2], 0, d[0]];
    for (let i = 0; i < n; i++) {
      const p = P((i + .08) / n), q = P((i + .82) / n), m = V3.mul(V3.add(p, q), .5), h = .46;
      const seed = (k++ % 5) / 5 + .02;
      const seg = 3;
      for (let j = 0; j < seg; j++) {                  // three strips, so it can curl
        const u0 = j / seg, u1 = (j + 1) / seg, at = (e, u) => { const o = V3.mix(e, m, u); return [o[0], o[1] - h * u, o[2]]; };
        const A = at(p, u0), C = at(q, u0), E = at(q, u1), F = at(p, u1);
        for (const [v, u] of [[A, u0], [C, u0], [E, u1], [A, u0], [E, u1], [F, u1]]) B.v(v, nn, k * 1.7, u, MAT.flag, seed);
      }
      const t0 = i / n, t1 = (i + 1) / n, l0 = P(t0), l1 = P(t1);
      B.quad([l0[0], l0[1] - .008, l0[2]], [l1[0], l1[1] - .008, l1[2]], [l1[0], l1[1] + .008, l1[2]], [l0[0], l0[1] + .008, l0[2]], MAT.metal, 2);
    }
  }
  return B.array();
}

function blowerMesh() {
  const B = new Builder(), n = 28;
  const ring = (y, r) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return [Math.sin(a) * r, y, Math.cos(a) * r]; });
  B.loft([ring(.0, .50), ring(.05, .53), ring(.10, .50), ring(.58, .48), ring(.62, .50), ring(.655, .47), ring(.66, .42)], true, MAT.blower, 0);
  B.box(-.16, .16, .47, .16, .46, .60, MAT.blower, 1);
  // cord: a tube along uv.y, placed by the vertex shader
  const m = 8, seg = 160;
  for (let j = 0; j < seg; j++) for (let i = 0; i < m; i++) {
    const a0 = i / m * 2 * Math.PI, a1 = (i + 1) / m * 2 * Math.PI, q = [[a0, j], [a1, j], [a1, j + 1], [a0, j + 1]];
    for (const k of [0, 1, 2, 0, 2, 3]) { const [a, t] = q[k]; B.v([Math.cos(a), Math.sin(a), 0], [Math.cos(a), Math.sin(a), 0], 0, t / seg, MAT.cord, 0); }
  }
  return B.array();
}
