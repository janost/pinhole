// Meshes, all built from code. Vertex: position 3, normal 3, material 1, uv 2 (see F_MESH for materials).
'use strict';

const rng = (s) => () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

class Geo {
  constructor() { this.a = []; }
  v(p, n, m, u = [0, 0]) { this.a.push(p[0], p[1], p[2], n[0], n[1], n[2], m, u[0], u[1]); }
  // Flat triangle/quad; the normal is flipped to face away from `from` when given.
  tri(a, b, c, m, uv = [], from) {
    let n = V.norm(V.cross(V.sub(b, a), V.sub(c, a)));
    if (from && V.dot(n, V.sub(a, from)) < 0) n = V.mul(n, -1);
    [a, b, c].forEach((p, i) => this.v(p, n, m, uv[i]));
  }
  quad(a, b, c, d, m, uv = [], from) {
    let n = V.norm(V.cross(V.sub(b, a), V.sub(d, a)));
    if (from && V.dot(n, V.sub(a, from)) < 0) n = V.mul(n, -1);
    [0, 1, 2, 0, 2, 3].forEach((i) => this.v([a, b, c, d][i], n, m, uv[i]));
  }
  // Box with chamfered edges; the bevels are what catch the light.
  box(c, h, m, b = .03) {
    b = Math.min(b, h[0] * .45, h[1] * .45, h[2] * .45);
    const P = (s, ax) => c.map((v, i) => v + s[i] * (h[i] - (i === ax ? 0 : b)));
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const u = (ax + 1) % 3, w = (ax + 2) % 3;
      const k = (a, d) => { const q = [0, 0, 0]; q[ax] = s; q[u] = a; q[w] = d; return P(q, ax); };
      const n = [0, 0, 0]; n[ax] = s;
      [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(([a, d]) => this.v(k(a, d), n, m, [a * .5 + .5, d * .5 + .5]));
      for (const t of [-1, 1]) { // edge strip shared with the +u side
        const e = [0, 0, 0], q = (d, a) => { e[ax] = s; e[u] = t; e[w] = d; return P(e.slice(), a); };
        const nn = [0, 0, 0]; nn[ax] = s * .707; nn[u] = t * .707;
        const A = q(-1, ax), B = q(1, ax), C = q(1, u), D = q(-1, u);
        [A, B, C, A, C, D].forEach((p) => this.v(p, nn, m));
      }
    }
    for (let i = 0; i < 8; i++) {
      const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
      [0, 1, 2].forEach((ax) => this.v(P(s, ax), V.norm(s), m));
    }
    return this;
  }
  // Eight arbitrary corners, bottom ring then top ring.
  hex(p, m) {
    const c = p.reduce((a, b) => V.add(a, b)).map((x) => x / 8);
    [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].forEach((f) => this.quad(...f.map((i) => p[i]), m, [], c));
    return this;
  }
  cyl(c, r, h, ax, seg, m, cap = m, r2 = r) {
    const u = (ax + 1) % 3, w = (ax + 2) % 3;
    const at = (i, s, q) => { const a = i / seg * Math.PI * 2, p = c.slice(); p[ax] += s * h; p[u] += Math.cos(a) * q; p[w] += Math.sin(a) * q; return p; };
    const nn = (i) => { const a = i / seg * Math.PI * 2, n = [0, 0, 0]; n[u] = Math.cos(a); n[w] = Math.sin(a); return n; };
    for (let i = 0; i < seg; i++) {
      const q = [[i, -1, r], [i + 1, -1, r], [i + 1, 1, r2], [i, -1, r], [i + 1, 1, r2], [i, 1, r2]];
      q.forEach(([j, s, R]) => this.v(at(j, s, R), nn(j), m));
      for (const s of [-1, 1]) {
        const n = [0, 0, 0]; n[ax] = s; const o = c.slice(); o[ax] += s * h; const R = s < 0 ? r : r2;
        if (R > 0) [o, at(i, s, R), at(i + 1, s, R)].forEach((p) => this.v(p, n, cap));
      }
    }
    return this;
  }
  dome(c, r, m, uv, seg = 12, rings = 5, sy = 1) {
    const p = (i, j) => { const a = i / seg * Math.PI * 2, b = j / rings * Math.PI / 2; return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; };
    for (let i = 0; i < seg; i++) for (let j = 0; j < rings; j++) {
      [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].forEach(([a, b]) => { const n = p(a, b); this.v([c[0] + n[0] * r, c[1] + n[1] * r * sy, c[2] + n[2] * r], n, m, uv); });
    }
    return this;
  }
  data() { return new Float32Array(this.a); }
}

/* ---- the gritter. Forward is +z, metres, wheels touch y = 0 ---- */
function truckBody() {
  const g = new Geo();
  // chassis
  for (const x of [-.45, .45]) g.box([x, .82, .1], [.07, .13, 3.7], 1);
  for (const z of [-3.2, -1, 1, 2.6]) g.box([0, .82, z], [.45, .07, .07], 1);
  g.cyl([0, .62, .7], .06, 2.3, 2, 8, 1);
  for (const z of [3.0, -1.55, -2.75]) { g.cyl([0, .52, z], .085, .95, 0, 8, 1); if (z < 0) g.dome([0, .5, z], .22, 1, [0, 0], 10, 4); }
  g.box([.98, .78, 1.05], [.24, .26, .55], 11, .08); g.box([-.98, .78, 1.05], [.24, .26, .45], 1, .05);
  // cab
  const W = 1.2;
  g.box([0, 1.45, 3.05], [W, .5, .9], 0, .06);
  const zf = 3.95, zt = 3.70, zb = 2.15, y0 = 1.93, y1 = 3.0;
  g.hex([[-W, y0, zb], [W, y0, zb], [W, y0, zf], [-W, y0, zf], [-W + .07, y1, zb], [W - .07, y1, zb], [W - .07, y1, zt], [-W + .07, y1, zt]], 0);
  g.box([0, 3.02, 2.9], [W - .1, .06, .78], 0, .05);
  const e = .012, zAt = (y) => zf + (zt - zf) * (y - y0) / (y1 - y0) + e, xAt = (y) => W - .07 * (y - y0) / (y1 - y0) + e;
  g.quad([-1.06, 2.05, zAt(2.05)], [1.06, 2.05, zAt(2.05)], [1.0, 2.86, zAt(2.86)], [-1.0, 2.86, zAt(2.86)], 2, [], [0, 2, 0]);
  for (const x of [-.35, .45]) g.box([x, 2.12, 3.97], [.32, .012, .012], 13, .004); // wipers
  for (const s of [-1, 1]) {
    g.quad([s * xAt(2.05), 2.05, 2.72], [s * xAt(2.05), 2.05, 3.74], [s * xAt(2.82), 2.82, 3.58], [s * xAt(2.82), 2.82, 2.72], 2, [], [0, 2, 3]);
    g.quad([s * xAt(2.05), 2.05, 2.28], [s * xAt(2.05), 2.05, 2.56], [s * xAt(2.82), 2.82, 2.56], [s * xAt(2.82), 2.82, 2.28], 2, [], [0, 2, 3]);
    for (const z of [2.64, 3.80]) g.box([s * 1.2, 1.6, z], [.008, .55, .012], 13, .002);
    g.box([s * 1.215, 1.72, 2.8], [.02, .02, .09], 13, .01);
    g.box([s * 1.42, 2.45, 3.86], [.07, .24, .10], 13, .03); g.box([s * 1.3, 2.62, 3.82], [.12, .02, .02], 13, .01);
    g.box([s * 1.04, .72, 3.0], [.2, .05, .30], 13, .02); // step
    for (let i = 0; i < 7; i++) { // front arch
      const a0 = Math.PI * i / 7, a1 = Math.PI * (i + 1) / 7, R = .66, f = (a, x) => [x, .52 + Math.sin(a) * R, 3.0 + Math.cos(a) * R];
      g.quad(f(a0, s * .82), f(a1, s * .82), f(a1, s * 1.24), f(a0, s * 1.24), 13, [], [0, .5, 3]);
    }
    // headlights and markers
    g.box([s * .86, .86, 4.08], [.22, .12, .03], 13, .02); g.box([s * .92, .86, 4.115], [.11, .085, .01], 4, .01);
    g.box([s * .97, 1.36, 4.02], [.17, .13, .07], 13, .04); g.cyl([s * .97, 1.36, 4.095], .105, .012, 2, 14, 4); // raised pair, clear of the plough
    g.box([s * .9, 3.12, 3.35], [.04, .03, .03], 5, .01);
  }
  g.box([0, .84, 3.98], [1.2, .20, .10], 13, .05);
  for (let i = 0; i < 5; i++) g.box([0, 1.18 + i * .13, 3.96], [.80, .035, .02], 13, .01);
  g.box([0, 1.84, 3.965], [.5, .035, .01], 11, .005);
  // beacon bar on the cab
  g.box([0, 3.13, 2.75], [.95, .045, .13], 13, .02);
  for (const s of [-1, 1]) { g.cyl([s * .72, 3.20, 2.75], .13, .04, 1, 12, 13); g.dome([s * .72, 3.24, 2.75], .125, 5, [0, 0], 12, 5, 1.5); }
  // exhaust stack
  g.cyl([.95, 2.3, 1.98], .07, .95, 1, 10, 11); g.cyl([.95, 3.28, 1.96], .075, .07, 1, 10, 13);
  // hopper: sloped lower half, straight upper half, ribs
  const z0 = -3.25, z1 = 1.78;
  g.hex([[-.6, 1.02, z0], [.6, 1.02, z0], [.6, 1.02, z1], [-.6, 1.02, z1], [-1.18, 1.98, z0], [1.18, 1.98, z0], [1.18, 1.98, z1], [-1.18, 1.98, z1]], 0);
  g.box([0, 2.31, (z0 + z1) / 2], [1.2, .35, (z1 - z0) / 2 + .02], 0, .04);
  for (let i = 0; i <= 6; i++) {
    const z = lerp(z0 + .06, z1 - .06, i / 6);
    for (const s of [-1, 1]) g.hex([[s * .6, 1.0, z - .04], [s * .7, 1.0, z - .04], [s * .7, 1.0, z + .04], [s * .6, 1.0, z + .04], [s * 1.16, 1.98, z - .04], [s * 1.24, 1.98, z - .04], [s * 1.24, 1.98, z + .04], [s * 1.16, 1.98, z + .04]], 0);
  }
  for (const s of [-1, 1]) { // name boards, reading left to right on both flanks
    const x = s * 1.212, a = -2.95, b = 1.5, uv = [[1, .125], [0, .125], [0, 0], [1, 0]];
    const L = s > 0 ? [a, b] : [b, a];
    g.quad([x, 2.05, L[0]], [x, 2.05, L[1]], [x, 2.58, L[1]], [x, 2.58, L[0]], 7, uv, [0, 2.3, 0]);
    g.box([s * 1.2, 1.99, (z0 + z1) / 2], [.03, .025, 2.5], 14, .01);
    g.box([s * .98, .66, -2.15], [.05, .28, 1.35], 13, .02); // side guard
  }
  g.box([0, 2.70, (z0 + z1) / 2], [1.14, .02, 2.42], 13, .01);
  // the load
  const NX = 10, NZ = 26, p = (a, b) => { const u = a / NX * 2 - 1, w = b / NZ * 2 - 1; return [u * 1.08, 2.71 + .40 * (1 - u * u) * (1 - w ** 4) * (1 + .28 * Math.sin(w * 7 + 1) + .10 * Math.sin(w * 23 + u * 5)), lerp(-3.1, 1.6, b / NZ)]; };
  const nn = (a, b) => V.norm(V.cross(V.sub(p(a, b + .2), p(a, b - .2)), V.sub(p(a + .2, b), p(a - .2, b))));
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) g.v(p(a, b), nn(a, b), 10);
  for (const z of [-2.2, -.7, .8]) g.box([0, 3.02, z], [1.15, .03, .03], 1, .01);
  // rear: chevrons, LED board, lights, chute
  const zr = -3.30;
  for (const s of [-1, 1]) {
    const a = s * .42, b = s * 1.14; // stripes lean outward
    g.quad([a, .95, zr - .02], [b, .95, zr - .02], [b, 1.92, zr - .02], [a, 1.92, zr - .02], 6, [[0, 0], [2.4, 0], [2.4, 3.2], [0, 3.2]], [0, 1.4, 0]);
    g.box([s * .92, .74, zr], [.24, .10, .06], 13, .02);
    g.box([s * 1.03, .74, zr - .07], [.08, .07, .01], 9, .01); g.box([s * .84, .74, zr - .07], [.07, .07, .01], 9, .01);
    g.box([s * 1.1, 2.62, zr - .06], [.05, .03, .02], 9, .01);
    g.cyl([s * .98, 2.72, zr + .08], .11, .05, 1, 12, 13); g.dome([s * .98, 2.76, zr + .08], .115, 5, [1, 0], 12, 5, 1.5);
  }
  g.box([0, 2.27, zr - .05], [.86, .19, .05], 13, .02);
  g.quad([.82, 2.10, zr - .105], [-.82, 2.10, zr - .105], [-.82, 2.44, zr - .105], [.82, 2.44, zr - .105], 8, [[0, .1875], [.332, .1875], [.332, .125], [0, .125]], [0, 2.2, 0]);
  g.hex([[-.16, .62, -3.9], [.16, .62, -3.9], [.16, .62, -3.6], [-.16, .62, -3.6], [-.3, 1.5, -3.55], [.3, 1.5, -3.55], [.3, 1.5, -3.28], [-.3, 1.5, -3.28]], 1);
  g.box([0, .92, -3.55], [.04, .04, .35], 1, .01);
  // plough
  const yaw = .30, cy = Math.cos(yaw), sy = Math.sin(yaw), pz = 4.95;
  const pl = (x, s, o) => { const a = s * 1.5, d = -.42 * Math.sin(a) * .55 + o; return [x * cy + d * sy, .06 + .98 * s, pz - x * sy + d * cy]; };
  const NP = 7;
  for (let j = 0; j < NP; j++) for (const o of [0, -.05]) {
    const s0 = j / NP, s1 = (j + 1) / NP;
    g.quad(pl(-1.55, s0, o), pl(1.55, s0, o), pl(1.55, s1, o), pl(-1.55, s1, o), o ? 1 : 12, [[0, s0], [3, s0], [3, s1], [0, s1]], o ? [0, .5, 9] : [0, .5, 2]);
  }
  for (let i = 0; i < 7; i++) { const x = -1.35 + i * .45; for (let j = 0; j < NP; j++) g.quad(pl(x, j / NP, -.05), pl(x, (j + 1) / NP, -.05), pl(x, (j + 1) / NP, -.15), pl(x, j / NP, -.15), 1); }
  for (const s of [-1, 1]) { g.hex([[s * .5 - .06, .5, 4.0], [s * .5 + .06, .5, 4.0], [s * .5 + .06, .42, 4.7], [s * .5 - .06, .42, 4.7], [s * .5 - .06, .64, 4.0], [s * .5 + .06, .64, 4.0], [s * .5 + .06, .56, 4.7], [s * .5 - .06, .56, 4.7]], 1);
    const p = pl(s * 1.5, 1, -.02); g.box([p[0], p[1] + .28, p[2]], [.02, .30, .02], 14, .005); }
  return g.data();
}
function truckWheel(w) {
  const g = new Geo();
  g.cyl([0, 0, 0], .47, w, 0, 22, 3); g.cyl([0, 0, 0], .52, w * .82, 0, 22, 3);
  for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; g.box([0, Math.cos(a) * .52, Math.sin(a) * .52], [w * .84, .02, .035], 3, .008); }
  for (const s of [-1, 1]) { g.cyl([s * (w + .003), 0, 0], .29, .012, 0, 16, 11); g.cyl([s * (w + .02), 0, 0], .10, .03, 0, 10, 0);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.cyl([s * (w + .02), Math.cos(a) * .19, Math.sin(a) * .19], .022, .016, 0, 6, 1); } }
  return g.data();
}
function truckSpinner() {
  const g = new Geo(); g.cyl([0, 0, 0], .40, .015, 1, 18, 11); g.cyl([0, .06, 0], .07, .06, 1, 8, 1);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); g.quad([c * .08, .015, s * .08], [c * .39, .015, s * .39], [c * .39, .075, s * .39], [c * .08, .075, s * .08], 11); }
  return g.data();
}

/* ---- scenery ---- */
function conifer(layers, pts) {
  const g = new Geo(), R = rng(layers * 7 + pts);
  g.cyl([0, .6, 0], .16, .8, 1, 5, 21);
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1 || 1), y = lerp(1.1, 8.6, t), r = lerp(2.05, .38, Math.pow(t, .85)), top = y + lerp(2.5, 1.5, t), off = R() * 6;
    const ring = (j) => { const a = off + j / (pts * 2) * Math.PI * 2, q = j % 2 ? r * .58 : r * (.88 + .24 * R.at(j, i)); return [Math.cos(a) * q, y - (j % 2 ? -.12 : .42) * (1 - t * .5), Math.sin(a) * q]; };
    R.at = (j, k) => { const s = Math.sin((j % (pts * 2)) * 12.98 + k * 78.2) * 43758.5; return s - Math.floor(s); };
    for (let j = 0; j < pts * 2; j++) {
      const a = ring(j), b = ring(j + 1), c = [0, top, 0], nn = (p) => V.norm([p[0], r * .75, p[2]]);
      g.v(a, nn(a), 20, [j % 2 ? .45 : 1, t]); g.v(b, nn(b), 20, [j % 2 ? 1 : .45, t]); g.v(c, [0, 1, 0], 20, [0, t]);
    }
  }
  return g.data();
}
function birch() {
  const g = new Geo(), R = rng(3); g.cyl([0, 2.6, 0], .11, 2.6, 1, 6, 23, 23, .05);
  for (let i = 0; i < 95; i++) {
    const a = R() * 6.28, u = R() * 2 - 1, r = Math.cbrt(R()), s = Math.sqrt(1 - u * u), n = [s * Math.cos(a), u, s * Math.sin(a)];
    const c = [n[0] * r * 1.7, 5.1 + n[1] * r * 2.5, n[2] * r * 1.7], q = .34 + R() * .3, t = V.norm([R() - .5, R() - .5, R() - .5]), b = V.norm(V.cross(t, n)), t2 = V.cross(n, b);
    const p = (x, y) => V.add(c, V.add(V.mul(b, x * q), V.mul(t2, y * q))), nn = V.norm(V.add(n, [0, .4, 0])), k = [clamp(r * .8 + u * .2), 0];
    [p(-1, 0), p(0, -.7), p(1, 0), p(-1, 0), p(1, 0), p(0, .7)].forEach((v) => g.v(v, nn, 22, k));
  }
  return g.data();
}
function standingStone() {
  const g = new Geo(), seg = 14, rows = 6, H = 6.2;
  const p = (i, j) => { const a = i / seg * Math.PI * 2, t = j / rows, k = (1 - .22 * t) * (j === rows ? .55 : 1), c = Math.cos(a), s = Math.sin(a), sq = (v) => Math.sign(v) * Math.pow(Math.abs(v), .45); const w = Math.sin(i % seg * 5.1 + j * 2.3) * .05;
    return [sq(c) * (1.25 * k + w), t * H + (j === rows ? Math.cos(a) * .25 : 0), sq(s) * (.42 * k + (Math.abs(s) > .6 ? 0 : w))]; };
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < rows; j++) g.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), 30, Array(6).fill([-1, 0]), [0, j + .5, 0]);
    g.tri(p(i, rows), p(i + 1, rows), [0, H + .12, 0], 30, Array(3).fill([-1, 0]), [0, 0, 0]);
  }
  // carved face
  const f = (x, y) => [x, y, .455 - y * .0135];
  g.quad(f(-.95, 1.5), f(.95, 1.5), f(.84, 5.0), f(-.84, 5.0), 30, [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 3, 0]);
  return g.data();
}
function cottage() {
  const g = new Geo(), L = 4.2, D = 2.6, H = 2.7;
  g.box([0, H / 2, 0], [L, H / 2, D], 31, .02);
  for (const s of [-1, 1]) {
    g.quad([-L - .35, H - .22, s * (D + .35)], [L + .35, H - .22, s * (D + .35)], [L + .35, H + 2.2, 0], [-L - .35, H + 2.2, 0], 32, [], [0, 0, 0]);
    g.tri([s * L, H, -D], [s * L, H, D], [s * L, H + 1.95, 0], 31, [], [0, H, 0]);
    g.box([s * (L - .4), H + 2.2, 0], [.36, .75, .42], 31, .03);
    g.quad([s * 2.5 - .5, .95, D + .02], [s * 2.5 + .5, .95, D + .02], [s * 2.5 + .5, 2.05, D + .02], [s * 2.5 - .5, 2.05, D + .02], 33, [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 1, 0]);
  }
  g.quad([-.45, 0, D + .02], [.45, 0, D + .02], [.45, 2.05, D + .02], [-.45, 2.05, D + .02], 36, [], [0, 1, 0]);
  // jetty running out over the loch
  for (let i = 0; i < 26; i++) g.box([-7, .55, 5 + i * .62], [.95, .05, .26], 36, .02);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) g.cyl([-7 + s * .85, .1, 6 + i * 3.7], .10, .95, 1, 7, 36);
  return g.data();
}
function pole() { const g = new Geo(); g.cyl([0, .95, 0], .055, .95, 1, 8, 34); return g.data(); }
function bird() {
  const g = new Geo();
  for (const s of [-1, 1]) { g.tri([0, 0, .16], [s * .42, .05, .06], [0, 0, -.12], 35); g.tri([s * .42, .05, .06], [s * 1.0, .02, -.24], [s * .30, .02, -.05], 35); }
  g.tri([-.06, 0, .3], [.06, 0, .3], [0, 0, -.36], 35); g.tri([0, .06, .3], [0, -.06, .22], [0, 0, -.36], 35);
  return g.data();
}
function lilyPad() { const g = new Geo(); g.quad([-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1], 0); return g.data(); }
function lilyBloom() {
  const g = new Geo();
  [[9, 1, .20, .0], [8, .80, .42, .25], [6, .52, .56, .5]].forEach(([n, r, lift, ph]) => {
    for (let i = 0; i < n; i++) {
      const a = (i + ph) / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), w = r * 2.1 / n;
      const p = (u, v, y) => [c * u - s * v, y, s * u + c * v], A = p(.05, 0, .05), L = p(r * .55, -w, lift * .42), R = p(r * .55, w, lift * .42), M = p(r * .58, 0, lift * .26), T = p(r, 0, lift);
      const n1 = V.norm([-c * lift + s * .5, 1, -s * lift - c * .5]), n2 = V.norm([-c * lift - s * .5, 1, -s * lift + c * .5]);
      [[A, L, M, n1], [L, T, M, n1], [A, M, R, n2], [M, T, R, n2]].forEach(([x, y, z, q]) => [x, y, z].forEach((v) => g.v(v, q, 1, [clamp(Math.hypot(v[0], v[2]) / r), 0])));
    }
  });
  g.cyl([0, .16, 0], .15, .14, 1, 8, 2, 2, .2);
  return g.data();
}
// Polar grid around the loch: x = angle, y = metres from shore.
function terrainGrid() {
  const A = 300, R = [0]; let s = .8; while (R[R.length - 1] < 1270) { R.push(R[R.length - 1] + s); s *= 1.062; }
  const d = new Float32Array(A * (R.length - 1) * 6 * 9); let o = 0;
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < A; i++) {
    for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) { d[o] = a / A * Math.PI * 2 - Math.PI; d[o + 1] = R[b]; o += 9; }
  }
  return d;
}
function planeDisc() {
  const g = new Geo(), n = 48; for (let i = 0; i < n; i++) { const p = (j) => { const a = j / n * Math.PI * 2; return [Math.cos(a) * 127, 0, Math.sin(a) * 127]; }; g.tri([0, 0, 0], p(i), p(i + 1), 0); }
  return g.data();
}
// The sheet as Voronoi plates, finer near the point of impact. Centroid goes in uv, crack delay in mat.
function shardMesh() {
  const R = rng(99), pts = [], g = new Geo();
  for (let r = .9, k = 0; r < 62; r += .95 + r * .085, k++) { const n = Math.max(5, Math.round(2 * Math.PI * r / (1.5 + r * .115))); for (let i = 0; i < n; i++) { const a = (i + R() * .75 + k * .37) / n * 6.2832, q = r * (.93 + .14 * R()); pts.push([Math.cos(a) * q, Math.sin(a) * q]); } }
  pts.push([0, 0]);
  for (const c of pts) {
    if (Math.hypot(c[0], c[1]) > 58) continue;
    const near = pts.filter((q) => q !== c && Math.hypot(q[0] - c[0], q[1] - c[1]) < 6 + Math.hypot(c[0], c[1]) * .3);
    let poly = [[-15, -15], [15, -15], [15, 15], [-15, 15]].map(([x, y]) => [x + c[0], y + c[1]]);
    for (const q of near) {
      const m = [(q[0] + c[0]) / 2, (q[1] + c[1]) / 2], n = [q[0] - c[0], q[1] - c[1]], side = (p) => (p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1], out = [];
      for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], sa = side(a), sb = side(b); if (sa <= 0) out.push(a); if (sa * sb < 0) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
      poly = out; if (poly.length < 3) break;
    }
    if (poly.length < 3) continue;
    const m = poly.reduce((a, b) => [a[0] + b[0], a[1] + b[1]]).map((v) => v / poly.length), h = .28, delay = Math.hypot(m[0], m[1]) / 42;
    const uv = m, q = poly.map((p) => [(p[0] - m[0]) * .97, (p[1] - m[1]) * .97]);
    for (let i = 0; i < q.length; i++) {
      const a = q[i], b = q[(i + 1) % q.length], u = Array(6).fill(uv);
      for (const s of [-1, 1]) g.tri([0, s * h, 0], [a[0], s * h, a[1]], [b[0], s * h, b[1]], delay, u, [0, 0, 0]);
      g.quad([a[0], -h, a[1]], [b[0], -h, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], delay, u, [0, 0, 0]);
    }
  }
  return g.data();
}
