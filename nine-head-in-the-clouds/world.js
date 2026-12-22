'use strict';
// Static world data: buttes, town, heights on the CPU, and the hat.
const World = { HALF: 12, SIM: 512, HRES: 1024 };
World.DX = 2 * World.HALF * 1000 / World.SIM; // metres per water cell

// x, z, cap radius, height, stretch, angle, seed
World.buttes = [
  [-4.9, -2.6, .55, .50, 1.5, .4, 11], [-6.3, -1.5, .26, .46, 1.0, .9, 23], [-5.75, -.35, .07, .40, 1.4, .2, 37],
  [4.4, -4.4, .62, .56, 1.7, -.5, 41], [5.9, -3.3, .20, .47, 1.1, .1, 53], [2.7, -5.4, .30, .40, 1.3, 1.2, 67],
  [6.9, 2.9, .50, .43, 1.8, .8, 71], [7.8, -.9, .75, .52, 1.3, .2, 83], [-5.6, 4.2, .42, .48, 1.4, -.8, 97],
  [-3.9, 5.9, .16, .41, 1.2, .5, 101], [.6, 6.6, .66, .38, 2.0, .1, 113], [1.9, 5.7, .09, .36, 1.0, .1, 127],
  [-8.6, 1.4, .9, .55, 1.4, .3, 131], [-9.2, -4.6, .7, .50, 1.2, 1.1, 139], [8.9, -6.2, .8, .58, 1.6, .7, 149],
  [-7.7, 7.6, .7, .45, 1.6, .2, 151], [10.1, 5.4, .6, .5, 1.4, -.3, 157], [-7.0, -6.2, .32, .44, 1.2, .7, 163],
];
World.town = [5.15, 1.0];

World.height = null; // Float32Array SIM*SIM, km
World.heightAt = function (x, z) {
  const n = World.SIM, H = World.height;
  const u = clamp((x / World.HALF * .5 + .5) * n - .5, 0, n - 1.001), v = clamp((z / World.HALF * .5 + .5) * n - .5, 0, n - 1.001);
  const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i;
  return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + n] * (1 - a) + H[k + n + 1] * a) * b;
};

// Coarse copy of the water depth, refreshed now and then without stalling the GPU.
World.waterGrid = null; World.WG = 64;
World.waterAt = function (x, z) {
  if (!World.waterGrid) return 0;
  const n = World.WG, i = clamp(((x / World.HALF * .5 + .5) * n) | 0, 0, n - 1), j = clamp(((z / World.HALF * .5 + .5) * n) | 0, 0, n - 1);
  return World.waterGrid[j * n + i];
};

// ---- mesh building ---------------------------------------------------------
function MeshB() { this.v = []; this.i = []; }
MeshB.prototype.vert = function (p, n, c) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], c[3] || 0); return this.v.length / 10 - 1; };
MeshB.prototype.quad = function (a, b, c, d, col) {
  const n = V.norm(V.cross(V.sub(b, a), V.sub(c, a)));
  const k = [a, b, c, d].map(p => this.vert(p, n, col));
  this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
};
MeshB.prototype.tri = function (a, b, c, col) {
  const n = V.norm(V.cross(V.sub(b, a), V.sub(c, a)));
  this.i.push(this.vert(a, n, col), this.vert(b, n, col), this.vert(c, n, col));
};
// Box with optional gable roof, rotated by `r` about y.
MeshB.prototype.house = function (x, y, z, w, h, l, r, col, roof, lit) {
  const c = Math.cos(r), s = Math.sin(r), P = (a, b, d) => [x + a * c - d * s, y + b, z + a * s + d * c];
  const W = w / 2, L = l / 2, col0 = [...col, 0];
  this.quad(P(-W, 0, L), P(W, 0, L), P(W, h, L), P(-W, h, L), col0); this.quad(P(W, 0, -L), P(-W, 0, -L), P(-W, h, -L), P(W, h, -L), col0);
  this.quad(P(W, 0, L), P(W, 0, -L), P(W, h, -L), P(W, h, L), col0); this.quad(P(-W, 0, -L), P(-W, 0, L), P(-W, h, L), P(-W, h, -L), col0);
  if (roof > 0) {
    const e = .1, rc = [.24, .16, .13, 0];
    this.quad(P(-W * (1 + e), h, L * 1.05), P(0, h + roof, L * 1.05), P(0, h + roof, -L * 1.05), P(-W * (1 + e), h, -L * 1.05), rc);
    this.quad(P(0, h + roof, L * 1.05), P(W * (1 + e), h, L * 1.05), P(W * (1 + e), h, -L * 1.05), P(0, h + roof, -L * 1.05), rc);
    this.tri(P(-W, h, L), P(W, h, L), P(0, h + roof, L), col0); this.tri(P(W, h, -L), P(-W, h, -L), P(0, h + roof, -L), col0);
  } else this.quad(P(-W, h, L), P(W, h, L), P(W, h, -L), P(-W, h, -L), [.3, .22, .17, 0]);
  if (lit) {
    const q = .0012, n = Math.max(1, Math.round(l / .022)), win = [1, .7, .4, 1];
    for (let k = 0; k < n; k++) {
      const d = -L + l * (k + .5) / n, ww = .0045, y0 = h * .34, y1 = h * .74;
      this.quad(P(W + q, y0, d + ww), P(W + q, y0, d - ww), P(W + q, y1, d - ww), P(W + q, y1, d + ww), win);
      this.quad(P(-W - q, y0, d - ww), P(-W - q, y0, d + ww), P(-W - q, y1, d + ww), P(-W - q, y1, d - ww), win);
    }
    this.quad(P(-.005, y0_(h), L + q), P(.005, y0_(h), L + q), P(.005, h * .78, L + q), P(-.005, h * .78, L + q), win);
  }
};
const y0_ = h => h * .3;
MeshB.prototype.upload = function () {
  const gl = G.gl, vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.v), gl.STATIC_DRAW);
  [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(this.i), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, n: this.i.length };
};

// A town of a few streets, exaggerated about threefold so it reads from the air.
World.buildTown = function () {
  const m = new MeshB(), [tx, tz] = World.town;
  let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const y = (x, z) => World.heightAt(x, z) - .001;
  const cols = [[.62, .44, .32], [.70, .60, .48], [.50, .30, .22], [.58, .52, .45], [.42, .40, .36], [.72, .50, .34]];
  for (let row = -2; row <= 2; row++) for (let k = -7; k <= 7; k++) {
    if (R() < .22 + Math.abs(k) * .035 || (row === 0 && k === 0)) continue;
    const x = tx + row * .092 + (R() - .5) * .018, z = tz + k * .062 + (R() - .5) * .014;
    m.house(x, y(x, z), z, .026 + R() * .016, .016 + R() * .020, .032 + R() * .024, (R() - .5) * .16 + (R() < .3 ? Math.PI / 2 : 0), cols[R() * 6 | 0], R() < .7 ? .010 + R() * .008 : 0, true);
  }
  // church
  { const x = tx - .01, z = tz, h = y(x, z); m.house(x, h, z, .034, .034, .075, 0, [.80, .76, .70], .024, true); m.house(x, h, z + .044, .017, .072, .017, 0, [.82, .78, .72], 0, false);
    const a = [x, h + .118, z + .044], q = .0095, b = h + .072; const c = [[x - q, b, z + .044 - q], [x + q, b, z + .044 - q], [x + q, b, z + .044 + q], [x - q, b, z + .044 + q]]; for (let i = 0; i < 4; i++) m.tri(c[(i + 1) % 4], c[i], a, [.26, .18, .16, 0]); }
  const post = (x, y0, z, x1, y1, z1, w, col) => { const q = w / 2; m.quad([x - q, y0, z], [x + q, y0, z], [x1 + q, y1, z1], [x1 - q, y1, z1], col); m.quad([x, y0, z - q], [x, y0, z + q], [x1, y1, z1 + q], [x1, y1, z1 - q], col); };
  // water tower
  { const x = tx + .20, z = tz - .30, h = y(x, z), col = [.34, .24, .18, 0]; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78; post(x + Math.cos(a) * .022, h, z + Math.sin(a) * .022, x + Math.cos(a) * .015, h + .07, z + Math.sin(a) * .015, .003, col); }
    const n = 12; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, r = .02; const p = (t, yy, rr) => [x + Math.cos(t) * rr, h + yy, z + Math.sin(t) * rr]; m.quad(p(b, .07, r), p(a, .07, r), p(a, .108, r), p(b, .108, r), [.52, .33, .23, 0]); m.tri(p(b, .108, r * 1.12), p(a, .108, r * 1.12), [x, h + .126, z], [.28, .2, .18, 0]); } }
  // telegraph line, running south-west across the flat and out of town the other way
  const line = [[-9.5, 3.4], [-2, 2.9], [3.2, 1.9], [tx - .3, tz + .2], [tx + .25, tz + .2], [8.4, 1.9], [11.8, 2.2]];
  World.poles = [];
  for (let i = 0; i < line.length - 1; i++) { const [a, b] = [line[i], line[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / .16); for (let k = 0; k < n; k++) World.poles.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); }
  for (const [x, z] of World.poles) { const h = y(x, z), c = [.17, .11, .085, 0]; post(x, h, z, x, h + .046, z, .0026, c); m.quad([x, h + .037, z - .011], [x, h + .037, z + .011], [x, h + .0395, z + .011], [x, h + .0395, z - .011], c); m.quad([x, h + .030, z - .0075], [x, h + .030, z + .0075], [x, h + .032, z + .0075], [x, h + .032, z - .0075], c); m.quad([x - .001, h + .037, z - .011], [x + .001, h + .037, z - .011], [x + .001, h + .037, z + .011], [x - .001, h + .037, z + .011], c); }
  return m.upload();
};
// Telegraph wire as one ribbon strip, two strands, sagging between the crossarms.
World.wires = function () {
  const out = []; const put = (p, s, t) => out.push(p[0], p[1], p[2], s, t[0], t[1], t[2], .0007, .012, .009, .008, .8);
  for (const side of [-.0095, .0095]) for (let i = 0; i < World.poles.length - 1; i++) {
    const [a, b] = [World.poles[i], World.poles[i + 1]], ya = World.heightAt(a[0], a[1]) + .0385, yb = World.heightAt(b[0], b[1]) + .0385; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > .4) continue;
    for (let k = 0; k <= 5; k++) { const u = k / 5, p = [lerp(a[0], b[0], u), lerp(ya, yb, u) - .010 * 4 * u * (1 - u), lerp(a[1], b[1], u) + side], t = V.norm([b[0] - a[0], 0, b[1] - a[1]]); if (k === 0) { if (out.length) out.push(...out.slice(-12)); put(p, -1, t); } put(p, -1, t); put(p, 1, t); }
  }
  return new Float32Array(out);
};
World.windmills = [[4.72, .45], [4.60, 1.62], [5.62, .42], [5.50, 1.72]];
World.buildMillWheel = function () { const m = new MeshB(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, w = .16; const p = (r, t, x) => [x, Math.cos(t) * r, Math.sin(t) * r]; m.quad(p(.25, a, 0), p(1, a - w * .5, -.05), p(1, a + w, .10), p(.25, a + w, .04), [.60, .56, .52, 0]); } return m.upload(); };
World.buildMillTower = function () { const m = new MeshB(), c = [.25, .18, .15, 0]; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78, X = Math.cos(a), Z = Math.sin(a), b = a + Math.PI / 2, X2 = Math.cos(b), Z2 = Math.sin(b); const leg = (x0, y0, z0, x1, y1, z1, q) => { m.quad([x0 - q, y0, z0], [x0 + q, y0, z0], [x1 + q, y1, z1], [x1 - q, y1, z1], c); m.quad([x0, y0, z0 - q], [x0, y0, z0 + q], [x1, y1, z1 + q], [x1, y1, z1 - q], c); }; leg(X * .30, 0, Z * .30, X * .05, 1, Z * .05, .022); leg(X * .24, .22, Z * .24, X2 * .13, .60, Z2 * .13, .012); }
  m.quad([.1, 1, 0], [.62, .90, 0], [.62, 1.14, 0], [.1, 1.02, 0], [.55, .28, .2, 0]); return m.upload(); };

// The hat, lathed and then pinched. Unit: brim radius 1.
World.buildHat = function () {
  const m = new MeshB(), NA = 96, felt = [.44, .285, .165, 1];
  // profile: radius, height, tag
  const prof = [];
  for (let i = 0; i <= 14; i++) prof.push([1 - i * (.50 / 14), 0, 0]);
  for (let i = 1; i <= 16; i++) { const t = i / 16; prof.push([.50 - .11 * t - .02 * Math.sin(t * Math.PI), .58 * t, 1]); }
  for (let i = 1; i <= 10; i++) { const t = i / 10, a = t * Math.PI / 2; prof.push([.39 * Math.cos(a), .58 + .10 * Math.sin(a), 2]); }
  const shape = (a, [r, h, k]) => {
    let c = Math.cos(a), s = Math.sin(a), x = r * c * (k ? 1.13 : 1.10), z = r * s * (k ? .90 : .98), y = h;
    if (!k) { const e = (r - .5) / .5; const side = s * s, front = c * c; y += e * e * (.40 * side * side - .13 * front * front) + .012 * Math.sin(a * 5 + 1) * e * e; z *= 1 - .20 * e * e * side; }
    if (h > .2) { // cattleman crease: a trough front to back, and a dent on each side
      const u = smooth(.2, .62, h); const tr = Math.exp(-Math.pow(z / .115, 2)) * smooth(.40, .62, h) * .25 * smooth(.56, .12, Math.abs(x)); y -= tr;
      const dent = Math.exp(-Math.pow((x - .20) / .20, 2)) * Math.exp(-Math.pow((h - .48) / .19, 2)); z *= 1 - .42 * dent; y += u * .06 * (c < 0 ? 1 : .2) * Math.abs(c); }
    return [x, y, z];
  };
  const add = (col, off) => {
    const base = m.v.length / 10;
    for (let j = 0; j < prof.length; j++) for (let i = 0; i <= NA; i++) {
      const a = i / NA * TAU, e = .004, p = shape(a, prof[j]); const j0 = Math.max(0, j - 1), j1 = Math.min(prof.length - 1, j + 1); const da = V.sub(shape(a + e, prof[j]), shape(a - e, prof[j])), dj = V.sub(shape(a, prof[j1]), shape(a, prof[j0])); let n = V.cross(dj, da); if (V.len(n) < 1e-9) n = [0, 1, 0]; n = V.norm(n);
      m.vert(V.add(p, V.mul(n, off)), n, col);
    }
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < NA; i++) { const a = base + j * (NA + 1) + i; m.i.push(a, a + NA + 1, a + 1, a + 1, a + NA + 1, a + NA + 2); }
  };
  add(felt, 0);
  // band and buckle
  for (let i = 0; i < NA; i++) { const a = i / NA * TAU, b = (i + 1) / NA * TAU, q = (t, h) => { const p = shape(t, [.50 - .085 * h / .56 - .03 * Math.sin(h / .56 * Math.PI) + .012, h, 1]); return p; }; m.quad(q(b, .02), q(a, .02), q(a, .125), q(b, .125), i % 6 === 0 ? [.75, .70, .60, 0] : [.13, .045, .03, 0]); }
  return m.upload();
};
// A neckerchief: a ring of cloth with a triangle in front. Unit: neck radius 1.
World.buildScarf = function () {
  const m = new MeshB(), N = 128, R = 14; const P = (i, j) => { const a = i / N * TAU, t = clamp(j / R, 0, 1); const front = Math.pow(Math.max(0, Math.cos(a)), 3); const r = 1.10 + .16 * Math.sin(t * Math.PI) + .05 * Math.sin(a * 9 + t * 3) + front * t * .28; return [Math.cos(a) * r, .28 - t * (.42 + 1.75 * front) + .04 * Math.sin(a * 7), Math.sin(a) * r]; };
  for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) { const e = .2, n = V.norm(V.cross(V.sub(P(i, j + e), P(i, j - e)), V.sub(P(i + e, j), P(i - e, j)))); m.vert(P(i, j), n, [.6, .05, .03, 0]); }
  for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; m.i.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
  return m.upload();
};
