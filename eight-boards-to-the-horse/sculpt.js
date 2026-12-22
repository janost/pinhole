// The kiln. Every figure on the wall is a signed distance field, posed in time and
// meshed here with surface nets. The function is self-contained because main.js turns
// it into the source of a pool of blob workers (so the page also runs from file://).
//
// Coordinates inside a cell: x along the ride, y up (towards the axle), z to the rider's
// right. One unit is one slot of the row.
function SCULPTOR() {
  'use strict';
  const { sin, cos, sqrt, abs, min, max, PI, exp, floor, ceil, acos, atan2, pow, hypot } = Math;
  const TAU = PI * 2;
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const mix = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const fr = x => x - floor(x);
  const back = x => { x = clamp(x); const c = 1.9, y = x - 1; return 1 + (c + 1) * y * y * y + c * y * y; };
  const nrm = (x, y, z) => { const l = hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

  // Periodic cubic through evenly or unevenly spaced [time, value] keys.
  function key(u, k) {
    const n = k.length;
    let i = 0;
    while (i < n - 2 && u > k[i + 1][0]) i++;
    const a = k[max(0, i - 1)], b = k[i], c = k[i + 1], d = k[min(n - 1, i + 2)];
    const t = clamp((u - b[0]) / (c[0] - b[0])), h = c[0] - b[0];
    const m0 = c[0] > a[0] ? (c[1] - a[1]) / (c[0] - a[0]) * h : 0;
    const m1 = d[0] > b[0] ? (d[1] - b[1]) / (d[0] - b[0]) * h : 0;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[1] + (t3 - t2) * m1;
  }

  const M = {
    white: 0, gold: 1, blue: 2, red: 3, ink: 4, skin: 5, straw: 6, leaf: 7, coral: 8, pink: 9, cream: 10,
    slate: 11, rust: 12, wood: 13, foam: 14, stone: 15, roof: 16, dark: 17, yellow: 18, teal: 19,
    steel: 20, leather: 21, tyre: 22, grey: 23, ground: 24, lamp: 35, ear: 36
  };

  const ST = 24, RC = 0, EL = 1, BX = 2, CC = 3, TO = 4;

  class Shape {
    constructor() {
      this.d = new Float64Array(ST * 220);
      this.n = 0;
      this.L = new Int32Array(220);
      this.ln = 0;
      this.paint = [];
      this.R = [1, 0, 0, 0, 1, 0, 0, 0, 1];
      this.T = [0, 0, 0];
      this.S = 1;
    }
    // Run fn in a child frame: rotate about x, then y, then z, scale, then move.
    at(x, y, z, rx, ry, rz, s, fn) {
      const R0 = this.R, T0 = this.T, S0 = this.S;
      const a = cos(rx), b = sin(rx), c = cos(ry), d = sin(ry), e = cos(rz), f = sin(rz);
      const L = [e * c, e * d * b - f * a, e * d * a + f * b, f * c, f * d * b + e * a, f * d * a - e * b, -d, c * b, c * a];
      this.T = this.pt(x, y, z);
      const R = [];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
        R[i * 3 + j] = R0[i * 3] * L[j] + R0[i * 3 + 1] * L[3 + j] + R0[i * 3 + 2] * L[6 + j];
      this.R = R; this.S = S0 * s;
      const out = fn();
      this.R = R0; this.T = T0; this.S = S0;
      return out;
    }
    pt(x, y, z) {
      const R = this.R, T = this.T, s = this.S;
      return [T[0] + s * (R[0] * x + R[1] * y + R[2] * z), T[1] + s * (R[3] * x + R[4] * y + R[5] * z), T[2] + s * (R[6] * x + R[7] * y + R[8] * z)];
    }
    dir(v) {
      const R = this.R;
      return [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
    }
    slot(type, mat, k, c, r) {
      const o = this.n++ * ST, D = this.d;
      D[o] = type; D[o + 1] = mat; D[o + 2] = k * this.S; D[o + 3] = c[0]; D[o + 4] = c[1]; D[o + 5] = c[2]; D[o + 6] = r;
      return o;
    }
    // Round cone from a to b.
    rc(ax, ay, az, bx, by, bz, r1, r2, mat, k = .02) {
      const a = this.pt(ax, ay, az), b = this.pt(bx, by, bz), s = this.S, D = this.d;
      r1 *= s; r2 *= s;
      const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
      let l2 = x * x + y * y + z * z;
      if (l2 < 1e-8) l2 = 1e-8;
      let rr = r1 - r2;
      if (rr * rr >= l2) rr = Math.sign(rr) * sqrt(l2) * .98;
      const o = this.slot(RC, mat, k, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], sqrt(l2) / 2 + max(r1, r2));
      D[o + 7] = a[0]; D[o + 8] = a[1]; D[o + 9] = a[2]; D[o + 10] = x; D[o + 11] = y; D[o + 12] = z;
      D[o + 13] = r1; D[o + 14] = r1 - rr; D[o + 15] = l2; D[o + 16] = rr; D[o + 17] = l2 - rr * rr; D[o + 18] = 1 / l2;
      return this;
    }
    rcp(a, b, r1, r2, mat, k) { return this.rc(a[0], a[1], a[2], b[0], b[1], b[2], r1, r2, mat, k); }
    basis(o, dirv, nv) {
      const D = this.d, X = this.dir(nrm(...dirv));
      let N = this.dir(nv), q = N[0] * X[0] + N[1] * X[1] + N[2] * X[2];
      N = nrm(N[0] - q * X[0], N[1] - q * X[1], N[2] - q * X[2]);
      const Y = [N[1] * X[2] - N[2] * X[1], N[2] * X[0] - N[0] * X[2], N[0] * X[1] - N[1] * X[0]];
      for (let i = 0; i < 3; i++) { D[o + 10 + i] = X[i]; D[o + 13 + i] = Y[i]; D[o + 16 + i] = N[i]; }
    }
    // Ellipsoid: rx along dir, ry across, rz along the normal. bend curls the length
    // towards the normal, cup does the same for the width, side curves it in plane.
    el(x, y, z, rx, ry, rz, mat, k = .02, dirv = [1, 0, 0], nv = [0, 0, 1], bend = 0, cup = 0, side = 0) {
      const c = this.pt(x, y, z), s = this.S, D = this.d;
      const extra = abs(bend) * rx * rx + abs(cup) * ry * ry + abs(side) * rx * rx;
      const o = this.slot(EL, mat, k, c, (max(rx, ry, rz) + extra) * s);
      D[o + 7] = rx * s; D[o + 8] = ry * s; D[o + 9] = rz * s;
      this.basis(o, dirv, nv);
      D[o + 19] = bend / s; D[o + 20] = cup / s; D[o + 21] = side / s;
      D[o + 22] = bend || cup || side ? .72 : 1;
      return this;
    }
    bx(x, y, z, hx, hy, hz, rnd, mat, k = .008, dirv = [1, 0, 0], nv = [0, 0, 1]) {
      const c = this.pt(x, y, z), s = this.S, D = this.d;
      const o = this.slot(BX, mat, k, c, hypot(hx, hy, hz) * s);
      D[o + 7] = (hx - rnd) * s; D[o + 8] = (hy - rnd) * s; D[o + 9] = (hz - rnd) * s;
      this.basis(o, dirv, nv);
      D[o + 19] = rnd * s;
      return this;
    }
    // Capped cone from a to b.
    cc(ax, ay, az, bx, by, bz, ra, rb, rnd, mat, k = .008) {
      const a = this.pt(ax, ay, az), b = this.pt(bx, by, bz), s = this.S, D = this.d;
      const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l2 = max(1e-8, x * x + y * y + z * z);
      ra *= s; rb *= s; rnd *= s;
      const o = this.slot(CC, mat, k, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], hypot(sqrt(l2) / 2, max(ra, rb)) + rnd);
      D[o + 7] = a[0]; D[o + 8] = a[1]; D[o + 9] = a[2]; D[o + 10] = x; D[o + 11] = y; D[o + 12] = z;
      D[o + 13] = ra; D[o + 14] = rb; D[o + 15] = l2; D[o + 16] = rnd;
      return this;
    }
    // Torus around axis nv.
    to(x, y, z, R, r, nv, mat, k = .008) {
      const c = this.pt(x, y, z), s = this.S, D = this.d;
      const o = this.slot(TO, mat, k, c, (R + r) * s);
      D[o + 7] = R * s; D[o + 8] = r * s;
      this.basis(o, abs(nv[0]) < .9 ? [1, 0, 0] : [0, 1, 0], nv);
      return this;
    }
    // Recolour whatever surface falls inside an ellipsoid (glaze brushed on, no geometry).
    dab(x, y, z, rx, ry, rz, mat, only = -1) {
      this.paint.push({ c: this.pt(x, y, z), R: this.R, r: [rx * this.S, ry * this.S, rz * this.S], mat, only, box: false });
      return this;
    }
    band(x, y, z, rx, ry, rz, mat, only = -1) {
      this.dab(x, y, z, rx, ry, rz, mat, only);
      this.paint[this.paint.length - 1].box = true;
      return this;
    }
    one(o, x, y, z) {
      const D = this.d, type = D[o];
      if (type === RC) {
        const px = x - D[o + 7], py = y - D[o + 8], pz = z - D[o + 9], bx = D[o + 10], by = D[o + 11], bz = D[o + 12];
        const l2 = D[o + 15], rr = D[o + 16], a2 = D[o + 17], il2 = D[o + 18];
        const yy = px * bx + py * by + pz * bz, zz = yy - l2;
        const qx = px * l2 - bx * yy, qy = py * l2 - by * yy, qz = pz * l2 - bz * yy;
        const x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2;
        const kk = (rr < 0 ? -rr : rr) * rr * x2;
        if ((zz < 0 ? -a2 : a2) * z2 > kk) return sqrt(x2 + z2) * il2 - D[o + 14];
        if ((yy < 0 ? -a2 : a2) * y2 < kk) return sqrt(x2 + y2) * il2 - D[o + 13];
        return (sqrt(x2 * a2 * il2) + yy * rr) * il2 - D[o + 13];
      }
      if (type === CC) {
        const px = x - D[o + 7], py = y - D[o + 8], pz = z - D[o + 9], ra = D[o + 13], rb = D[o + 14], l2 = D[o + 15];
        const rba = rb - ra, papa = px * px + py * py + pz * pz, paba = (px * D[o + 10] + py * D[o + 11] + pz * D[o + 12]) / l2;
        const q = sqrt(max(0, papa - paba * paba * l2));
        const cax = max(0, q - (paba < .5 ? ra : rb)), cay = abs(paba - .5) - .5;
        const f = clamp((rba * (q - ra) + paba * l2) / (rba * rba + l2)), cbx = q - ra - f * rba, cby = paba - f;
        const s = cbx < 0 && cay < 0 ? -1 : 1;
        return s * sqrt(min(cax * cax + cay * cay * l2, cbx * cbx + cby * cby * l2)) - D[o + 16];
      }
      const px = x - D[o + 3], py = y - D[o + 4], pz = z - D[o + 5];
      const u = px * D[o + 10] + py * D[o + 11] + pz * D[o + 12];
      let v = px * D[o + 13] + py * D[o + 14] + pz * D[o + 15], w = px * D[o + 16] + py * D[o + 17] + pz * D[o + 18];
      if (type === EL) {
        const rx = D[o + 7], ry = D[o + 8], rz = D[o + 9], f = D[o + 22];
        if (f !== 1) { w -= D[o + 19] * u * u + D[o + 20] * v * v; v -= D[o + 21] * u * u; }
        const a = u / rx, b = v / ry, c = w / rz, k0 = sqrt(a * a + b * b + c * c);
        if (k0 < 1e-4) return -min(rx, ry, rz);
        const a1 = a / rx, b1 = b / ry, c1 = c / rz;
        return f * k0 * (k0 - 1) / sqrt(a1 * a1 + b1 * b1 + c1 * c1);
      }
      if (type === BX) {
        const a = abs(u) - D[o + 7], b = abs(v) - D[o + 8], c = abs(w) - D[o + 9];
        const i = a > 0 ? a : 0, j = b > 0 ? b : 0, k = c > 0 ? c : 0, m = a > b ? (a > c ? a : c) : b > c ? b : c;
        return sqrt(i * i + j * j + k * k) + (m < 0 ? m : 0) - D[o + 19];
      }
      const q = sqrt(u * u + v * v) - D[o + 7];
      return sqrt(q * q + w * w) - D[o + 8];
    }
    dist(x, y, z) {
      const D = this.d, e = this.n * ST;
      let d = 1e3;
      for (let o = 0; o < e; o += ST) {
        const k = D[o + 2], dx = x - D[o + 3], dy = y - D[o + 4], dz = z - D[o + 5], lim = d + k + D[o + 6];
        if (d < 900 && (lim < 0 || dx * dx + dy * dy + dz * dz > lim * lim)) continue;
        const q = this.one(o, x, y, z), h = k - abs(d - q);
        d = d < q ? d : q;
        if (h > 0) d -= h * h / (4 * k);
      }
      return d;
    }
    // Keep only the primitives that can matter within rad of a point; returns the distance there.
    cull(x, y, z, rad) {
      const D = this.d, e = this.n * ST, d = this.dist(x, y, z), L = this.L;
      let n = 0;
      for (let o = 0; o < e; o += ST) {
        const dx = x - D[o + 3], dy = y - D[o + 4], dz = z - D[o + 5], q = max(d, 0) + 2.2 * rad + D[o + 2], lim = q + D[o + 6];
        if (dx * dx + dy * dy + dz * dz < lim * lim && this.one(o, x, y, z) * (this.d[o] === EL ? .8 : 1) < q) L[n++] = o;
      }
      this.ln = n;
      return d;
    }
    local(x, y, z) {
      const D = this.d, L = this.L, n = this.ln;
      let d = 1e3;
      for (let i = 0; i < n; i++) {
        const o = L[i], k = D[o + 2], q = this.one(o, x, y, z), h = k - abs(d - q);
        d = d < q ? d : q;
        if (h > 0) d -= h * h / (4 * k);
      }
      return d;
    }
    bounds() {
      const D = this.d, b = [9, 9, 9, -9, -9, -9];
      for (let i = 0; i < this.n; i++) {
        const o = i * ST, r = D[o + 6];
        for (let k = 0; k < 3; k++) { b[k] = min(b[k], D[o + 3 + k] - r); b[k + 3] = max(b[k + 3], D[o + 3 + k] + r); }
      }
      return b;
    }
    // A coarse copy of the field, for shadows and occlusion.
    bake(h) {
      const b = this.bounds(), pad = .06, x0 = b[0] - pad, y0 = max(b[1], -.05) - pad, z0 = b[2] - pad, B = 4;
      const bx = ceil((b[3] + pad - x0) / h / B), by = ceil((b[4] + pad - y0) / h / B), bz = ceil((b[5] + pad - z0) / h / B);
      const nx = bx * B + 1, ny = by * B + 1, nz = bz * B + 1, sz = nx * ny, g = new Float32Array(nx * ny * nz), hb = B * h / 2;
      for (let k = 0; k < bz; k++) for (let j = 0; j < by; j++) for (let i = 0; i < bx; i++) {
        const cx = x0 + i * B * h + hb, cy = y0 + j * B * h + hb, cz = z0 + k * B * h + hb;
        this.cull(cx, cy, cz, hb * 1.7321);
        const ei = i === bx - 1 ? B : B - 1, ej = j === by - 1 ? B : B - 1, ek = k === bz - 1 ? B : B - 1;
        for (let c = 0; c <= ek; c++) for (let q = 0; q <= ej; q++) for (let a = 0; a <= ei; a++)
          g[(k * B + c) * sz + (j * B + q) * nx + i * B + a] = this.local(x0 + (i * B + a) * h, y0 + (j * B + q) * h, z0 + (k * B + c) * h);
      }
      return (x, y, z) => {
        let u = (x - x0) / h, v = (y - y0) / h, w = (z - z0) / h, out = 0;
        if (u < 0) { out += u * u; u = 0; } else if (u > nx - 1.001) { out += (u - nx + 1.001) ** 2; u = nx - 1.001; }
        if (v < 0) { out += v * v; v = 0; } else if (v > ny - 1.001) { out += (v - ny + 1.001) ** 2; v = ny - 1.001; }
        if (w < 0) { out += w * w; w = 0; } else if (w > nz - 1.001) { out += (w - nz + 1.001) ** 2; w = nz - 1.001; }
        const i = u | 0, j = v | 0, k = w | 0, o = k * sz + j * nx + i;
        u -= i; v -= j; w -= k;
        const p = g[o] + (g[o + 1] - g[o]) * u, q = g[o + nx] + (g[o + nx + 1] - g[o + nx]) * u;
        const r = g[o + sz] + (g[o + sz + 1] - g[o + sz]) * u, s = g[o + sz + nx] + (g[o + sz + nx + 1] - g[o + sz + nx]) * u;
        const l = p + (q - p) * v, m = r + (s - r) * v, d = l + (m - l) * w;
        return out ? d + sqrt(out) * h : d;
      };
    }
    // Which glaze, and which other glaze meets it here. Returns [under, over, w]: w is a
    // clamped signed distance to the seam, so the shader can cut a crisp line through a
    // triangle at any level of detail.
    mat(x, y, z, range) {
      const D = this.d, L = this.L;
      let d1 = 1e3, d2 = 1e3, m1 = 0, m2 = 0;
      for (let i = 0; i < this.ln; i++) {
        const o = L[i], m = D[o + 1], q = this.one(o, x, y, z);
        if (q < d1) { if (m !== m1) { d2 = d1; m2 = m1; } d1 = q; m1 = m; } else if (m !== m1 && q < d2) { d2 = q; m2 = m; }
      }
      let cur = m1, A = m1, B = m1, w = 0;
      if (d2 - d1 < 2 * range && m1 !== m2) {
        const s = (d2 - d1) / 2;
        A = min(m1, m2); B = max(m1, m2); w = .5 + (m1 === B ? 1 : -1) * s / (2 * range);
      }
      for (const p of this.paint) {
        if (p.only >= 0 && p.only !== cur) continue;
        const a = x - p.c[0], b = y - p.c[1], c = z - p.c[2], R = p.R, r = p.r;
        const u = a * R[0] + b * R[3] + c * R[6], v = a * R[1] + b * R[4] + c * R[7], q = a * R[2] + b * R[5] + c * R[8];
        let s;
        if (p.box) s = max(abs(u) - r[0], abs(v) - r[1], abs(q) - r[2]);
        else { const k0 = hypot(u / r[0], v / r[1], q / r[2]), k1 = hypot(u / (r[0] * r[0]), v / (r[1] * r[1]), q / (r[2] * r[2])); s = k1 > 1e-6 ? k0 * (k0 - 1) / k1 : -min(r[0], r[1], r[2]); }
        if (s < range) { A = cur; B = p.mat; w = clamp(.5 - s / (2 * range)); if (s < 0) cur = p.mat; }
      }
      return [A, B, w];
    }
  }

  // ---------------------------------------------------------------- the fief

  function horseLeg(S, J, z, x0, ph, fore) {
    const st = .27, A = fore ? .22 : .23;
    let hx, hy, ca;
    if (ph < st) { const u = ph / st; hx = mix(A, -A, u); hy = 0; ca = mix(-.28, .62, u); }
    else {
      const u = (ph - st) / (1 - st);
      hx = mix(-A, A, ss(.02, .98, u));
      hy = (fore ? .25 : .20) * pow(sin(PI * pow(u, .8)), 1.1);
      ca = key(u, fore ? [[0, .62], [.22, 1.65], [.5, 1.75], [.78, .15], [1, -.28]] : [[0, .62], [.25, 1.35], [.5, 1.2], [.8, .1], [1, -.28]]);
    }
    const Lc = fore ? .155 : .185, L1 = fore ? .14 : .165, L2 = fore ? .185 : .18;
    const F = [x0 + hx, hy + .035], K = [F[0] + Lc * sin(ca), F[1] + Lc * cos(ca)];
    let dx = K[0] - J[0], dy = K[1] - J[1], l = hypot(dx, dy) || .01;
    const s = max(1, l / (L1 + L2) * 1.01), a = L1 * s, b = L2 * s;
    const f = (a * a - b * b + l * l) / (2 * l), h = sqrt(max(0, a * a - f * f)) * (fore ? -1 : 1);
    const E = [J[0] + dx / l * f - dy / l * h, J[1] + dy / l * f + dx / l * h];
    const w = fore ? 1 : 1.25;
    S.rc(J[0], J[1], z * .75, E[0], E[1], z, .072 * w, .052 * w, M.white, .06);
    S.rc(E[0], E[1], z, K[0], K[1], z, .05 * w, .027, M.white, .03);
    S.rc(K[0], K[1], z, F[0], F[1], z, .026, .021, M.white, .015);
    const ta = ca * .55 + (ph < st ? 0 : .35);
    S.rc(F[0], F[1], z, F[0] - .012 + .03 * cos(ta) * .6, F[1] - .024, z, .024, .034, M.gold, .008);
  }

  const FIG = {
    // Forty-eight horses to the turn.
    horse(S, t) {
      const bob = .038 * cos(TAU * (t - .86)), pit = .12 * cos(TAU * (t - .12)), nod = .16 * cos(TAU * (t - .62));
      let Js, Jh;
      S.at(0, .535 + bob, 0, 0, 0, pit, 1, () => {
        S.el(-.2, .02, 0, .135, .13, .112, M.white, .05);
        S.rc(-.17, 0, 0, .17, -.005, 0, .115, .12, M.white, .08);
        S.el(.185, .01, 0, .115, .14, .1, M.white, .06);
        Js = S.pt(.18, -.05, 0); Jh = S.pt(-.215, -.02, 0);
        S.at(.2, .06, 0, 0, 0, nod, 1, () => {
          S.rc(0, 0, 0, .1, .17, 0, .1, .072, M.white, .08);
          S.rc(.1, .17, 0, .155, .245, 0, .072, .056, M.white, .05);
          S.at(.165, .255, 0, 0, 0, -nod * .6 - .12, 1, () => {
            S.rc(0, 0, 0, .15, -.095, 0, .06, .036, M.white, .04);
            S.el(.03, -.035, 0, .06, .05, .042, M.white, .03);
            S.rc(-.012, .045, .026, -.004, .1, .034, .018, .007, M.white, .01);
            S.rc(-.012, .045, -.026, -.004, .1, -.034, .018, .007, M.white, .01);
            S.dab(.045, .012, .05, .014, .014, .03, M.ink).dab(.045, .012, -.05, .014, .014, .03, M.ink);
            S.dab(.165, -.105, 0, .034, .034, .05, M.pink);
            S.band(.085, -.05, 0, .012, .1, .1, M.red).band(.0, 0, 0, .01, .1, .1, M.red);
          });
          for (let i = 0; i < 8; i++) {
            const u = i / 7, w = sin(TAU * (t * 1 - u * .5)) * .035;
            const x = mix(-.06, .165, u), y = mix(.055, .315, u) - .02 * sin(PI * u);
            S.rc(x, y, 0, x - .105 - .02 * sin(i * 2.1), y + .035 + w, .022 * sin(i * 2.4 + t * TAU), .036, .012, M.gold, .025);
          }
        });
        let p = [-.315, .07, 0], ang = 2.75;
        for (let i = 0; i < 5; i++) {
          ang += .32 + .28 * sin(TAU * (t - i * .16));
          const q = [p[0] + cos(ang) * .068, p[1] + sin(ang) * .068, .025 * sin(TAU * (t - i * .2))];
          S.rcp(p, q, [.026, .036, .045, .042, .028][i], [.036, .045, .042, .028, .008][i], M.gold, .02);
          p = q;
        }
        // Saddle cloth, brushed on.
        S.band(-.03, .05, 0, .108, .128, .2, M.gold, M.white).band(-.03, .06, 0, .084, .114, .2, M.red, M.gold);
        for (const s of [1, -1]) S.dab(-.03, .012, s * .11, .024, .03, .05, M.gold, M.red);
        S.el(-.03, .125, 0, .07, .028, .06, M.blue, .02, [1, 0, 0], [0, 0, 1], 0, 0, 2.6);
        S.band(.15, 0, 0, .012, .3, .3, M.red, M.white);
      });
      horseLeg(S, Jh, .058, Jh[0] - .01, fr(t), false);
      horseLeg(S, Jh, -.058, Jh[0] - .01, fr(t - .13), false);
      horseLeg(S, Js, .05, Js[0] + .02, fr(t - .42), true);
      horseLeg(S, Js, -.05, Js[0] + .02, fr(t - .56), true);
    },

    // Fifty-four reapers. The wheat is back before the scythe is.
    reaper(S, t) {
      const cut = ss(.05, .4, t), ret = ss(.5, .98, t), psi = mix(1.15, -1.25, cut - ret);
      const lift = sin(PI * clamp((t - .42) / .55)) * .16, lean = -.12 + .1 * sin(PI * cut) * (1 - ret);
      const tw = psi * .55, x0 = -.16;
      S.rc(x0, .33, .05, x0 + .07, .17, .085, .05, .034, M.blue, .02).rc(x0 + .07, .17, .085, x0 + .05, .02, .085, .034, .026, M.blue, .01);
      S.rc(x0, .33, -.05, x0 - .02, .17, -.09, .05, .034, M.blue, .02).rc(x0 - .02, .17, -.09, x0 - .09, .02, -.09, .034, .026, M.blue, .01);
      S.el(x0 + .08, .022, .085, .055, .024, .03, M.wood, .01).el(x0 - .06, .022, -.09, .055, .024, .03, M.wood, .01);
      let HL, HR;
      S.at(x0, .34, 0, 0, -tw * .5, lean, 1, () => {
        S.cc(0, -.07, 0, 0, .1, 0, .115, .075, .02, M.white, .02);
        S.cc(0, .06, 0, 0, .085, 0, .07, .07, .018, M.red, .004);
      });
      S.at(x0, .42, 0, 0, -tw, lean, 1, () => {
        S.el(0, .11, 0, .08, .13, .105, M.white, .04);
        S.rc(0, .24, 0, .01, .28, 0, .035, .035, M.skin, .01);
        S.at(.015, .325, 0, 0, tw * .6, -.1, 1, () => {
          S.el(0, 0, 0, .058, .066, .054, M.skin, .01);
          S.el(.06, -.004, 0, .02, .016, .014, M.skin, .01);
          S.dab(.055, .012, .024, .02, .012, .012, M.ink).dab(.055, .012, -.024, .02, .012, .012, M.ink);
          S.el(-.01, .04, 0, .165, .165, .02, M.straw, .01, [1, 0, 0], [0, 1, 0], -1.4, -1.4);
          S.el(-.01, .068, 0, .066, .062, .064, M.straw, .015);
          S.to(-.01, .052, 0, .062, .012, [0, 1, 0], M.red, .004);
        });
        HL = S.pt(0, .19, .1); HR = S.pt(0, .19, -.1);
      });
      const cp = cos(psi), sp = sin(psi), P = (r, y, o = 0) => [x0 + cp * r - sp * o, y, sp * r + cp * o];
      const top = P(.08, .66 + lift * .4, .16), low = P(.5, .05 + lift, .02);
      const on = u => [mix(top[0], low[0], u), mix(top[1], low[1], u), mix(top[2], low[2], u)];
      S.rcp(top, low, .017, .017, M.wood, .004);
      const g1 = on(.2), g2 = on(.58);
      for (const [h, g, s] of [[HL, g1, 1], [HR, g2, -1]]) {
        const e = [(h[0] + g[0]) / 2 - .02, (h[1] + g[1]) / 2 - .06, (h[2] + g[2]) / 2 + s * .04];
        S.rcp(h, e, .042, .034, M.white, .02).rcp(e, g, .034, .022, M.white, .012);
        S.el(g[0], g[1], g[2], .03, .03, .03, M.skin, .008);
      }
      const bc = P(.47, .045 + lift, -.17);
      S.el(bc[0], bc[1], bc[2], .19, .034, .012, M.steel, .004, [sp, 0, -cp], [0, 1, 0], 0, 0, 1.3);
      // Wheat stands on the arc the blade sweeps.
      for (let i = 0; i < 11; i++) {
        const a = mix(1.0, -1.05, i / 10), r = .455 + .06 * sin(i * 2.6), hit = .05 + .35 * (.2 + .62 * i / 10);
        const since = fr(t - hit), g = back(clamp((since - .18) / .55)), fall = 1 - ss(0, .12, since);
        const H = (.36 + .04 * sin(i * 5.1)) * max(g, fall), tip = fall < 1 && since < .14 ? (1 - fall) * 1.2 : 0;
        if (H < .03) { S.rc(x0 + cos(a) * r, 0, sin(a) * r, x0 + cos(a) * r, .03, sin(a) * r, .016, .014, M.straw, .003); continue; }
        const bx = x0 + cos(a) * r, bz = sin(a) * r, sw = .05 * sin(TAU * t + i);
        const tx = bx + (sw + tip * .3) * cos(a) + sin(a) * tip * H, tz = bz + sw * .4 - cos(a) * tip * H, ty = H * cos(tip);
        S.rc(bx, 0, bz, tx, ty, tz, .013, .011, M.straw, .003);
        const d = nrm(tx - bx + .02, ty, tz - bz);
        const e = min(1, H * 4);
        for (let j = 0; j < 4; j++) {
          const q = (j * .034 - .02) * e, o = (j % 2 ? 1 : -1) * .015 * e;
          S.el(tx + d[0] * q + o * sin(a), ty + d[1] * q, tz + d[2] * q - o * cos(a), .034 * e, .02 * e, .02 * e, M.ear, .006, [d[0] + o * 14 * sin(a), d[1], d[2] - o * 14 * cos(a)], [1, 0, .01]);
        }
      }
    },

    // Sixty carp.
    carp(S, t) {
      const u = (t - .06) / .56, path = q => [mix(-.34, .3, q), -.13 + .93 * 4 * q * (1 - q)];
      const rad = [.03, .068, .09, .096, .086, .064, .04, .024], n = rad.length, gap = .052;
      if (u > -.15 && u < 1.6) {
        const pts = [];
        for (let i = 0; i < n; i++) {
          const q = path(u + (1.6 - i) * gap), z = .035 * sin(TAU * (t * 3) - i * .75) * i / n;
          pts.push([q[0], q[1], z]);
        }
        for (let i = 0; i < n - 1; i++) if (max(pts[i][1], pts[i + 1][1]) > -.15) {
          S.rcp(pts[i], pts[i + 1], rad[i], rad[i + 1], M.red, .006);
          const a = pts[i], b = pts[i + 1], l = hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l;
          const s = .034;
          S.rc(a[0] - nx * s, a[1] - ny * s, a[2], b[0] - nx * s, b[1] - ny * s, b[2], rad[i] * .8, rad[i + 1] * .8, M.white, .006);
        }
        const a = pts[n - 1], b = pts[n - 2], d = nrm(a[0] - b[0], a[1] - b[1], (a[2] - b[2]) * 2.2), up = [-d[1], d[0], 0];
        for (const s of [1, -1]) S.el(a[0] + d[0] * .075 + up[0] * s * .045, a[1] + d[1] * .075 + up[1] * s * .045, a[2] + d[2] * .06,
          .1, .042, .013, M.white, .015, [d[0] + up[0] * s * .55, d[1] + up[1] * s * .55, d[2]], [0, 0, 1], 0, 0, 0);
        const m = pts[3], m2 = pts[4], e = nrm(m[0] - m2[0], m[1] - m2[1], 0), w = [-e[1], e[0]];
        S.el(m[0] + w[0] * .1 - e[0] * .02, m[1] + w[1] * .1 - e[1] * .02, m[2], .085, .042, .012, M.white, .012, [e[0] - w[0] * .35, e[1] - w[1] * .35, 0], [0, 0, 1]);
        const f = pts[2], fl = .4 + .3 * sin(TAU * t * 3);
        for (const s of [1, -1]) S.el(f[0] - w[0] * .03 - e[0] * .05, f[1] - w[1] * .03 - e[1] * .05, f[2] + s * .115, .07, .034, .011, M.white, .012,
          [-e[0] * .7 - w[0] * .3, -e[1] * .7 - w[1] * .3, s * fl * 1.6], [w[0], w[1], 0]);
        const h = pts[0], h1 = pts[1];
        for (const s of [1, -1]) {
          S.dab(mix(h[0], h1[0], .55) + w[0] * .03, mix(h[1], h1[1], .55) + w[1] * .03, h1[2] + s * .055, .017, .017, .02, M.ink);
          S.rc(h[0], h[1], h[2] + s * .015, h[0] + e[0] * .02 - w[0] * .04, h[1] + e[1] * .02 - w[1] * .04, h[2] + s * .05, .009, .006, M.gold, .006);
        }
        S.dab(pts[3][0], pts[3][1] + .02, pts[3][2], .07, .075, .2, M.white, M.red).dab(pts[5][0], pts[5][1], pts[5][2], .05, .06, .2, M.white, M.red);
      }
      // Two crowns of water, one where it leaves and one where it goes home.
      for (const [x, at, big] of [[-.3, .08, .85], [.27, .56, 1.1]]) {
        const s = fr(t - at + .02);
        if (s > .5) continue;
        const v = s / .5, H = big * .33 * 4 * v * (1 - v) * (1 - v * .3), R = big * (.09 + .15 * v);
        for (let i = 0; i < 9; i++) {
          const a = i / 9 * TAU + at * 9, hh = H * (.75 + .35 * sin(i * 4.7)), c = cos(a), q = sin(a);
          if (hh > .02) S.rc(x + c * R * .8, -.02, q * R * .8, x + c * R * 1.25, hh, q * R * 1.25, .032 * (1 - v * .6), .014, M.foam, .035);
          const dy = big * (.44 * 4 * v * (1.12 - v)) * (.7 + .4 * sin(i * 4.7)), dr = R * 1.3 + .03;
          if (v > .12) S.el(x + c * dr, dy, q * dr, .021 * (1 - v * .4), .021 * (1 - v * .4), .024 * (1 - v * .4), M.foam, .004);
        }
      }
    },

    // Sixty-four keeps, raised and struck twice a turn.
    keep(S, t) {
      const g = (a, b, c, d) => max(0, back((t - a) / (b - a)) * (1 - ss(c, d, t)));
      const h1 = .27 * g(.0, .22, .84, .99) + .02, h2 = .25 * g(.1, .32, .78, .93), h3 = .24 * g(.19, .41, .72, .87);
      const roof = g(.3, .5, .66, .8), flag = g(.4, .56, .6, .72);
      const tiers = [[.25, h1, 0], [.185, h1 + h2, h1], [.13, h1 + h2 + h3, h1 + h2]];
      tiers.forEach(([r, y, y0], i) => {
        if (i && y - y0 < .015) return;
        S.cc(0, -.05, 0, 0, y, 0, r + .012, r, .008, M.stone, .006);
        S.to(0, y - .012, 0, r + .012, .022, [0, 1, 0], M.stone, .015);
        const n = [10, 8, 6][i];
        for (let j = 0; j < n; j++) {
          const a = (j + .5) / n * TAU, c = cos(a), s = sin(a);
          S.bx(c * (r + .012), y + .032, s * (r + .012), .024, .03, .036, .006, M.stone, .006, [c, 0, s], [-s, 0, c]);
        }
        for (let j = 0; j < 4; j++) {
          const a = (j + (i % 2) * .5) / 4 * TAU + .4;
          S.dab(cos(a) * r, (y + y0) / 2 + .01, sin(a) * r, .03, min(.05, (y - y0) * .35), .03, M.dark);
        }
        S.band(0, y0 + .035, 0, 1, .012, 1, i % 2 ? M.gold : M.blue, M.stone);
      });
      const y = h1 + h2 + h3;
      if (roof > .03) {
        S.cc(0, y - .02, 0, 0, y + .26 * roof, 0, .15 * min(1, roof * 1.3), .012, .008, M.roof, .004);
        S.el(0, y + .27 * roof, 0, .022, .022, .022, M.gold, .006);
      }
      if (flag > .05) {
        const f = y + .26 * roof;
        S.rc(0, f, 0, 0, f + .17 * flag, 0, .01, .01, M.gold, .003);
        for (let i = 0; i < 4; i++) {
          const a = i / 4, z = q => .03 * sin(TAU * (t * 4) - q * 6) * q;
          S.bx(-(.03 + a * .17) * flag, f + .125 * flag + z(a), z(a + .1) * 1.5, .026 * flag, (.042 - a * .024) * flag, .012, .006, i % 2 ? M.white : M.red, .02, [1, z(a) - z(a + .25), 0], [0, 0, 1]);
        }
      }
      // Corner turrets come up last and leave first.
      for (let i = 0; i < 4; i++) {
        const a = (i + .5) / 4 * TAU, e = g(.14 + i * .05, .34 + i * .05, .7 - i * .02, .84 - i * .02), c = cos(a) * .285, s = sin(a) * .285;
        if (e < .04) continue;
        S.cc(c, -.05, s, c, .36 * e, s, .058, .052, .006, M.stone, .006);
        S.cc(c, .36 * e, s, c, .36 * e + .13 * e, s, .072, .008, .006, M.blue, .003);
        S.dab(c * 1.17, .25 * e, s * 1.17, .02, .03, .02, M.dark);
      }
    },

    // Seventy-two flowers.
    flower(S, t) {
      const o = ss(.08, .5, t) * (1 - ss(.7, .98, t)), sway = .05 * sin(TAU * t);
      const H = .2 + .2 * ss(.0, .4, t) * (1 - ss(.76, 1, t)), hx = sway, hz = .02 * cos(TAU * t);
      S.rc(0, -.03, 0, hx * .3, H * .5, 0, .03, .024, M.leaf, .01).rc(hx * .3, H * .5, 0, hx, H, hz, .024, .03, M.leaf, .01);
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * TAU + .5, l = .14 + .1 * ss(.05 + i * .06, .5 + i * .05, t) * (1 - ss(.75, 1, t)), e = .55 + .35 * o;
        S.el(cos(a) * l * .95, .035 + l * .55 * (1 - o * .3), sin(a) * l * .95, l, l * .38, .021, M.leaf, .012,
          [cos(a) * e, .75 - .45 * o, sin(a) * e], [-cos(a) * .5, 1, -sin(a) * .5], -2.4, 1.5);
      }
      const rings = [[5, .13, .1, 0, M.cream, .12], [6, .19, .125, .5, M.pink, .06], [7, .245, .145, .2, M.coral, 0]];
      S.at(hx, H, hz, hz * 2, 0, -sway * 2, 1, () => {
        S.el(0, .02, 0, .045, .04, .045, M.leaf, .02);
        const c = .35 + .65 * o;
        S.el(0, .05 + .05 * o, 0, .038 * c, .05 * c, .038 * c, M.gold, .01);
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * TAU + 1.2 * o, q = .05 * o + .012;
          S.rc(0, .07, 0, cos(a) * q, .09 + .09 * o, sin(a) * q, .009, .016 * c, M.gold, .006);
        }
        rings.forEach(([n, len, wid, ph, mat, lag], j) => {
          const oo = ss(.08 + lag, .5 + lag * .8, t) * (1 - ss(.7 - lag * .6, .97 - lag * .6, t));
          const tilt = mix(.12 + j * .05, .42 + j * .42, oo), L = len * (.72 + .28 * oo);
          for (let i = 0; i < n; i++) {
            const a = (i + ph) / n * TAU + (1 - oo) * 1.3 - .4, c = cos(a), s = sin(a), sx = sin(tilt), cy = cos(tilt);
            const base = .018 + j * .008, m = L * .92;
            S.el(c * (base + sx * m), .015 + cy * m, s * (base + sx * m), L, wid * (.62 + .38 * oo), .0225, mat, .008,
              [c * sx, cy, s * sx], [-c * cy, sx, -s * cy], mix(3.4, -.5, oo), mix(4.6, 1.9, oo));
          }
        });
      });
    },

    // Eighty finches. Two wingbeats, then a phrase of song.
    finch(S, t) {
      const fly = ss(0, .06, t) * (1 - ss(.56, .66, t)), up = .36 * sin(PI * clamp(t / .62)) ** .9;
      const fp = clamp(t / .6) * 2, flap = cos(TAU * fp) * fly, sing = t > .66 ? abs(sin((t - .66) / .34 * PI * 3)) * ss(.66, .7, t) * (1 - ss(.94, 1, t)) : 0;
      const pitch = mix(.42, .16, fly) + .12 * sing, y = .31 + up - .02 * flap, x = -.02 + .05 * sin(TAU * t);
      // Perch, in blossom.
      S.rc(-.06, -.03, .06, .0, .13, .02, .034, .026, M.wood, .01).rc(0, .13, .02, .03, .19, -.02, .026, .018, M.wood, .01);
      S.rc(.03, .19, -.3, .03, .19, .3, .017, .02, M.wood, .012).rc(.03, .19, .2, .1, .28, .33, .014, .01, M.wood, .01).rc(.03, .19, -.2, -.06, .27, -.31, .014, .01, M.wood, .01);
      for (const [a, b, c, r] of [[.1, .3, .34, .042], [-.06, .29, -.33, .042], [.06, .2, .3, .03], [.0, .2, -.3, .034], [.05, .21, .16, .024]]) {
        for (let i = 0; i < 5; i++) { const q = i / 5 * TAU; S.el(a + cos(q) * r * .8, b, c + sin(q) * r * .8, r * .62, r * .5, r * .3, M.pink, .006, [cos(q), .4, sin(q)], [0, 1, 0]); }
        S.el(a, b + .012, c, r * .34, r * .34, r * .34, M.gold, .003);
      }
      S.at(x, y, 0, 0, 0, pitch, 1, () => {
        S.el(0, 0, 0, .155, .1, .1, M.rust, .02);
        S.el(-.03, .03, 0, .145, .085, .09, M.slate, .03);
        S.el(-.1, -.02, 0, .09, .06, .062, M.cream, .03);
        const nod = -pitch * .7 + sing * .28;
        S.at(.125, .075, 0, 0, 0, nod, 1, () => {
          S.el(0, .012, 0, .078, .074, .07, M.rust, .035);
          S.el(-.016, .03, 0, .072, .06, .062, M.slate, .015);
          S.rc(.06, .014, 0, .125, .014 + sing * .035, 0, .023, .004, M.straw, .006);
          S.rc(.058, .0, 0, .112, -.006 - sing * .045, 0, .018, .004, M.straw, .006);
          S.dab(.034, .024, .062, .015, .015, .02, M.ink).dab(.034, .024, -.062, .015, .015, .02, M.ink);
        });
        const fan = .035 + .06 * fly;
        for (const s of [1, 0, -1]) S.el(-.225, -.015 + .02 * fly * flap, s * fan * .8, .115, .036 + fan * .3, .019, s ? M.ink : M.slate, .01, [-1, -.12, s * fan * 2.4], [0, 1, 0]);
        for (const s of [1, -1]) {
          const a = flap * .95 + .12 * fly, f2 = a + cos(TAU * fp - 1.1) * .55 * fly;
          if (fly < .04) {
            S.el(-.06, .035, s * .092, .15, .056, .022, M.ink, .012, [-1, -.18, s * -.1], [0, .15, s], 0, -2);
            S.band(-.01, .035, s * .1, .022, .06, .06, M.white, M.ink).band(-.08, .035, s * .1, .012, .06, .06, M.straw, M.ink);
          } else {
            const o1 = [.02, .055, s * .07], l = .17 * fly + .04, o2 = [-.01, .055 + sin(a) * l, s * (.07 + cos(a) * l)];
            const m = [(o1[0] + o2[0]) / 2 - .03, (o1[1] + o2[1]) / 2, (o1[2] + o2[2]) / 2];
            const L2 = .23 * fly + .03, tip = [o2[0] - .11, o2[1] + sin(f2) * L2, o2[2] + s * cos(f2) * L2];
            S.el(m[0], m[1], m[2], .13, .118, .022, M.slate, .012, [0, sin(a), s * cos(a)], [-.42, cos(a), -s * sin(a)], 0, -1.3);
            S.el((o2[0] + tip[0]) / 2 - .02, (o2[1] + tip[1]) / 2, (o2[2] + tip[2]) / 2, .158, .092, .021, M.ink, .012, [-.42, sin(f2), s * cos(f2)], [-.45, cos(f2), -s * sin(f2)], -1, -.8);
            S.dab(m[0] + .02, m[1], m[2] + s * .02, .034, .2, .1, M.white, M.slate);
            S.dab(o2[0] - .06, o2[1], o2[2] + s * .04, .02, .2, .1, M.straw, M.ink);
          }
        }
        for (const s of [1, -1]) S.rc(-.02, -.08, s * .035, mix(.03, -.08, fly), mix(-.125, -.11, fly), s * .038, .011, .009, M.ink, .006);
      });
    },

    // Ninety finks. Informers wore yellow.
    fink(S, t) {
      const peek = ss(.02, .1, t), rise = back(ss(.16, .3, t)) * (1 - ss(.8, .92, t)), y = .06 * peek * (1 - ss(.88, .98, t)) + .3 * rise;
      const look = key(t, [[0, 0], [.1, .9], [.17, -.7], [.3, -.2], [.4, 0], [.78, 0], [.88, .8], [1, 0]]);
      const point = back(ss(.33, .43, t)) * (1 - ss(.72, .8, t)), jab = point * .035 * sin(TAU * t * 9) * ss(.42, .46, t);
      // Barrel.
      S.cc(0, -.03, 0, 0, .17, 0, .19, .225, .012, M.wood, .012).cc(0, .17, 0, 0, .33, 0, .225, .195, .012, M.wood, .012);
      S.to(0, .06, 0, .212, .016, [0, 1, 0], M.steel, .003).to(0, .265, 0, .218, .016, [0, 1, 0], M.steel, .003);
      S.to(0, .335, 0, .19, .02, [0, 1, 0], M.wood, .01);
      S.dab(0, .345, 0, .175, .03, .175, M.dark, M.wood);
      S.at(0, .33 + y, 0, 0, -look, 0, 1, () => {
        // Body faces the road, which lies on the -z side.
        if (y > .04) S.cc(0, -.3 - .02, 0, 0, -.03, 0, .13, .1, .03, M.yellow, .02);
        S.at(0, .02, -.01, -.1 - .16 * point, 0, 0, 1, () => {
          S.el(0, .0, 0, .108, .105, .11, M.yellow, .03);
          S.rc(0, .05, .03, 0, .17, .1, .075, .014, M.yellow, .04);
          S.to(0, -.005, -.082, .072, .02, [0, .12, -1], M.yellow, .02);
          S.el(0, -.01, -.078, .07, .078, .062, M.skin, .004);
          S.rc(0, .0, -.13, 0, -.028, -.205, .022, .03, M.skin, .012);
          for (const q of [1, -1]) {
            S.el(q * .032, .026, -.122, .021, .024, .018, M.white, .003);
            S.dab(q * .03, .024, -.142, .0095, .012, .012, M.ink);
            S.rc(q * .012, .052 - .012 * point, -.128, q * .052, .058 + .008 * point, -.112, .008, .006, M.wood, .003);
          }
          S.el(0, -.062, -.115, .026, .006 + .012 * point, .018, M.dark, .003);
        });
        // Lid, worn as a hat.
        const li = .11 + .1 * rise;
        S.cc(0, li, .02 + .05 * rise, 0, li + .02, .02 + .055 * rise, .185, .185, .008, M.wood, .003);
        S.rc(-.05, li + .045, .02 + .05 * rise, .05, li + .045, .02 + .05 * rise, .014, .014, M.steel, .01);
        if (rise > .25) {
          const e = point, sh = [-.1, -.08, -.02], el = [-.15, -.12 + .03 * e, -.09 - .04 * e], h = [-.1 + .02 * e, -.12 + .09 * e, -.12 - .2 * e - jab];
          S.rcp(sh, el, .046, .042, M.yellow, .02).rcp(el, h, .04, .034, M.yellow, .015);
          S.el(h[0], h[1], h[2] - .025, .03, .03, .034, M.skin, .006);
          S.rc(h[0], h[1] + .006, h[2] - .04, h[0], h[1] + .008, h[2] - .04 - .075 * e, .013, .011, M.skin, .006);
          const h2 = [.07, -.03, -.13];
          S.rc(.1, -.08, -.01, .15, -.12, -.08, .044, .04, M.yellow, .02).rc(.15, -.12, -.08, h2[0], h2[1] - .02, h2[2], .038, .032, M.yellow, .015);
          S.el(h2[0] - .005, h2[1] + .012, h2[2] - .012, .034, .012, .036, M.skin, .008, [.3, 1, 0], [1, 0, .4]);
        }
      });
    },

    // Ninety-six hares, an octave over the horses.
    hare(S, t) {
      const a = TAU * t, st = cos(a), gath = .5 - .5 * st, y = .27 + .1 * sin(a + .5), pit = .3 * cos(a + 1.75);
      const L = mix(.2, .13, gath), arch = .09 * gath;
      S.at(0, y, 0, 0, 0, pit, 1, () => {
        S.el(-L * .75, 0, 0, .15, .125, .105, M.white, .06);
        S.el(0, arch + .01, 0, .14, .1, .09, M.white, .08);
        S.el(L * .85, .0, 0, .11, .1, .082, M.white, .07);
        S.el(-L * .75 - .15, .055, 0, .05, .05, .046, M.white, .015);
        S.at(L + .1, .075, 0, 0, 0, -pit * .7, 1, () => {
          S.el(0, 0, 0, .088, .068, .062, M.white, .03);
          S.el(.055, -.018, 0, .045, .038, .04, M.white, .03);
          S.dab(.098, -.004, 0, .017, .017, .02, M.coral).dab(.028, .022, .06, .017, .017, .024, M.ink).dab(.028, .022, -.06, .017, .017, .024, M.ink);
          const e = 2.35 + .35 * sin(a + 2.2);
          for (const s of [1, -1]) {
            S.el(-.045 + cos(e) * .15, .045 + sin(e) * .15, s * .045, .17, .04, .018, M.white, .015, [cos(e), sin(e), s * .14], [-sin(e) * .4, cos(e) * .4, s], .6 * s, 5);
            S.dab(-.045 + cos(e) * .16, .045 + sin(e) * .16, s * .068, .10, .08, .012, M.coral, M.white);
          }
        });
        const hl = mix(-.62, .42, ss(-1, 1, -cos(a + .35))), fl = mix(.75, -.75, ss(-1, 1, -cos(a - .2)));
        for (const s of [1, -1]) {
          const lag = s * .06, h = [-L * .85, -.05, s * .075], an = -1.57 + hl + lag;
          const kn = [h[0] + .1 * cos(an + 1.0), h[1] + .1 * sin(an + 1.0), h[2] + s * .015], ho = [kn[0] + .13 * cos(an - .55), kn[1] + .13 * sin(an - .55), h[2] + s * .01];
          S.rcp(h, kn, .085, .058, M.white, .05).rcp(kn, ho, .05, .03, M.white, .02);
          const fa = an + 1.0 - gath * .3;
          S.rc(ho[0], ho[1], ho[2], ho[0] + .12 * cos(fa), ho[1] + .12 * sin(fa), ho[2], .031, .026, M.white, .015);
          const g = [L * .9, -.045, s * .05], bn = -1.57 + fl + lag, wr = [g[0] + .11 * cos(bn), g[1] + .11 * sin(bn), g[2]];
          S.rcp(g, wr, .046, .029, M.white, .03);
          const bf = bn + .5 * gath;
          S.rc(wr[0], wr[1], wr[2], wr[0] + .1 * cos(bf), wr[1] + .1 * sin(bf), wr[2], .028, .024, M.white, .012);
        }
      });
    }
  };

  // Relief of the ground itself, for the rows that need it.
  const LAND = {
    carp(x, z, t) {
      let y = 0;
      for (const [cx, at, big] of [[-.3, .08, .8], [.27, .56, 1.1]]) {
        const s = fr(t - at), r = hypot(x - cx, z), R = s * .8, e = exp(-(((r - R) / .06) ** 2));
        y += big * .055 * (1 - s) * (1 - s) * e * cos((r - R) * 34);
      }
      return y;
    },
    horse: (x, z) => .012 * sin(x * TAU * 2) * cos(z * 9),
    reaper: (x, z) => .012 * cos(z * 40)
  };

  // ---------------------------------------------------------------- motorcycle and rider, in metres

  const BIKE = {
    body(S) {
      const w = .58, r = .315;
      // Frame.
      const T = (a, b, q, m = M.red, k = .006) => S.rcp(a, b, q, q, m, k);
      T([-w, r, .05], [-.12, .3, .05], .017); T([-w, r, -.05], [-.12, .3, -.05], .017);
      T([-w, r, .055], [-.27, .62, .03], .015); T([-w, r, -.055], [-.27, .62, -.03], .015);
      T([-.27, .64, 0], [.33, .76, 0], .02); T([-.27, .64, 0], [-.14, .27, 0], .02); T([.33, .73, 0], [.16, .3, 0], .02); T([.16, .28, 0], [-.14, .27, 0], .024);
      // Tank.
      S.el(.07, .69, 0, .27, .085, .088, M.red, .02, [1, .17, 0], [0, 0, 1]);
      S.dab(.07, .7, .1, .15, .03, .05, M.gold, M.red).dab(.07, .7, -.1, .15, .03, .05, M.gold, M.red);
      S.cc(.14, .775, .03, .14, .79, .03, .024, .024, .004, M.steel, .003).cc(.0, .75, -.03, .0, .77, -.03, .024, .024, .004, M.steel, .003);
      // V-twin.
      S.el(0, .315, 0, .15, .12, .085, M.steel, .02).cc(0, .315, -.1, 0, .315, .1, .085, .085, .012, M.steel, .01);
      S.cc(-.12, .3, .06, -.12, .3, .1, .06, .06, .01, M.steel, .01);
      for (const a of [-.38, .38]) {
        const d = [sin(a), cos(a)];
        S.rc(d[0] * .1, .315 + d[1] * .1, 0, d[0] * .27, .315 + d[1] * .27, 0, .05, .048, M.steel, .01);
        for (let i = 0; i < 6; i++) {
          const q = .125 + i * .027, x = d[0] * q, y = .315 + d[1] * q;
          S.cc(x - d[0] * .003, y - d[1] * .003, 0, x + d[0] * .003, y + d[1] * .003, 0, .068, .068, .003, M.steel, .002);
        }
        S.el(d[0] * .29, .315 + d[1] * .29, 0, .055, .055, .05, M.steel, .01);
        // Exhaust.
        S.rc(d[0] * .26, .315 + d[1] * .25, .05, d[0] * .26 + .03, .4, .115, .021, .021, M.gold, .008);
        S.rc(d[0] * .26 + .03, .4, .115, -.1, .2, .125, .021, .022, M.gold, .02);
      }
      S.rc(-.1, .2, .125, -.62, .19, .13, .023, .026, M.gold, .01).rc(-.62, .19, .13, -.86, .21, .132, .034, .03, M.gold, .01);
      S.cc(.02, .5, -.07, .02, .5, -.12, .045, .03, .008, M.gold, .008);
      // Fork: leaf spring, two blades, bars.
      for (const s of [1, -1]) {
        S.rc(w + .01, r, s * .065, .4, .72, s * .05, .015, .018, M.red, .006);
        S.rc(.37, .84, s * .03, .33, .93, s * .2, .014, .014, M.steel, .006).rc(.33, .93, s * .2, .12, .9, s * .33, .014, .014, M.steel, .01);
        S.rc(.14, .902, s * .322, .06, .89, s * .365, .021, .021, M.ink, .004);
      }
      S.rc(.33, .72, 0, .37, .85, 0, .028, .026, M.red, .008);
      S.el(.5, .68, 0, .17, .035, .014, M.steel, .006, [1, -.35, 0], [0, 1, 0], -1.4);
      // Lamp.
      S.cc(.4, .8, 0, .52, .795, 0, .05, .08, .012, M.red, .01).to(.525, .795, 0, .078, .013, [1, 0, 0], M.gold, .003);
      S.el(.52, .795, 0, .022, .07, .07, M.lamp, .002);
      // Saddle on springs.
      S.el(-.3, .735, 0, .16, .038, .125, M.leather, .02).el(-.2, .74, 0, .12, .032, .06, M.leather, .03);
      for (const s of [1, -1]) for (let i = 0; i < 4; i++) S.to(-.38, .62 + i * .024, s * .07, .026, .01, [0, 1, 0], M.steel, .004);
      // Mudguards.
      for (let i = 0; i < 9; i++) {
        const a = mix(.75, 3.3, i / 9), b = mix(.75, 3.3, (i + 1) / 9), R = r + .055;
        S.rc(-w + cos(a) * R, r + sin(a) * R, 0, -w + cos(b) * R, r + sin(b) * R, 0, .032, .032, M.red, .01);
      }
      S.el(-w - .37, .43, 0, .02, .024, .024, M.coral, .006);
      // Number plate: forty-eight.
      // Rider: boots, breeches, jacket.
      for (const s of [1, -1]) {
        const hip = [-.27, .84, s * .075], kn = [.08, .73, s * .185], an = [-.06, .36, s * .165];
        S.rcp(hip, kn, .1, .072, M.grey, .05).rcp(kn, an, .064, .046, M.leather, .012);
        S.rcp(an, [-.05, .3, s * .165], .048, .046, M.leather, .02).rc(-.06, .285, s * .165, .08, .275, s * .165, .042, .036, M.leather, .02);
        S.bx(0, .235, s * .13, .05, .012, .07, .008, M.ink, .004);
        const sh = [.02, 1.2, s * .15], el = [.1, .99, s * .335], ha = [.12, .915, s * .325];
        S.rcp(sh, el, .075, .056, M.blue, .05).rcp(el, ha, .052, .038, M.blue, .02);
        S.el(.115, .905, s * .328, .046, .034, .05, M.leather, .015);
        S.band(.1, .94, s * .32, .08, .012, .08, M.gold, M.blue);
      }
      S.el(-.25, .87, 0, .14, .12, .14, M.grey, .05);
      S.rc(-.22, .92, 0, -.02, 1.17, 0, .125, .135, M.blue, .06);
      S.rc(-.02, 1.19, .09, -.02, 1.19, -.09, .085, .085, M.blue, .05);
      S.rc(.0, 1.24, 0, .045, 1.31, 0, .055, .05, M.skin, .02);
      S.to(.015, 1.275, 0, .062, .03, [.35, 1, 0], M.red, .01);
      S.to(-.235, .915, 0, .118, .018, [.62, .78, 0], M.leather, .006);
      // Number forty-eight, on his back.
      const ink = (y, z, h, w) => S.band(-.36, y, z, .27, h, w, M.cream, M.blue), ring = (y, z, r, q) => S.dab(-.36, y, z, .27, r, r, M.cream, M.blue).dab(-.36, y, z, .3, q, q, M.blue, M.cream);
      ink(1.075, -.032, .085, .0135); ink(1.045, -.062, .0135, .05); ink(1.10, -.10, .06, .0135);
      ring(1.12, .062, .042, .017); ring(1.036, .062, .048, .021);
    },
    head(S) {
      // Origin at the neck joint.
      S.el(.03, .11, 0, .098, .115, .09, M.skin, .02);
      S.el(.005, .145, 0, .118, .108, .106, M.gold, .012);
      S.rc(-.01, .11, .085, .02, .03, .078, .032, .02, M.gold, .02).rc(-.01, .11, -.085, .02, .03, -.078, .032, .02, M.gold, .02);
      S.el(-.005, .245, 0, .1, .036, .012, M.red, .008, [1, .05, 0], [0, 0, 1], 0, 0, -2.4);
      for (const s of [1, -1]) {
        S.cc(.092, .13, s * .036, .122, .128, s * .042, .036, .034, .006, M.leather, .006);
        S.el(.126, .128, s * .042, .008, .028, .028, M.teal, .002);
      }
      S.to(.0, .13, 0, .112, .013, [.05, 1, 0], M.leather, .004);
      S.el(.128, .085, 0, .022, .018, .018, M.skin, .015);
      S.rc(.112, .058, .014, .1, .062, .052, .012, .006, M.wood, .004).rc(.112, .058, -.014, .1, .062, -.052, .012, .006, M.wood, .004);
    },
    wheel(S) {
      S.to(0, 0, 0, .27, .048, [0, 0, 1], M.tyre, .003);
      S.to(0, 0, 0, .225, .017, [0, 0, 1], M.red, .003);
      S.cc(0, 0, -.05, 0, 0, .05, .04, .04, .008, M.steel, .004);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU, s = i % 2 ? 1 : -1;
        S.rc(cos(a + s * .2) * .03, sin(a + s * .2) * .03, s * .03, cos(a) * .225, sin(a) * .225, 0, .0075, .0075, M.steel, .002);
      }
    }
  };

  // ---------------------------------------------------------------- surface nets

  const SUN = nrm(-.34, .76, .55);
  const E = .011;

  // near(x,y,z) is the field used for occlusion, S the one that is meshed.
  function mesh(S, h, near, floorY, scale, out) {
    let [x0, y0, z0, x1, y1, z1] = S.bounds();
    if (floorY !== null) y0 = max(y0, floorY);
    x0 -= h * 2; z0 -= h * 2; x1 += h * 2; y1 += h * 2; z1 += h * 2;
    if (floorY === null) y0 -= h * 2;
    const B = 5, bx = ceil((x1 - x0) / h / B), by = ceil((y1 - y0) / h / B), bz = ceil((z1 - z0) / h / B);
    const nx = bx * B + 1, ny = by * B + 1, nz = bz * B + 1, sy = nx, sz = nx * ny;
    const g = new Float32Array(nx * ny * nz).fill(9), live = [];
    const half = B * h / 2, reach = half * 1.7321 * 1.45;
    for (let k = 0; k < bz; k++) for (let j = 0; j < by; j++) for (let i = 0; i < bx; i++) {
      const d = S.dist(x0 + (i * B) * h + half, y0 + (j * B) * h + half, z0 + (k * B) * h + half);
      if (abs(d) < reach) { live.push(i * B, j * B, k * B); continue; }
      if (d < 0) for (let c = 0; c <= B; c++) for (let b = 0; b <= B; b++) for (let a = 0; a <= B; a++) g[(k * B + c) * sz + (j * B + b) * sy + i * B + a] = d;
    }
    const seen = new Uint8Array(g.length), id = new Int32Array(g.length).fill(-1), base = out.count, v = [0, 0, 0], rad = half * 1.7321 + 3 * E * scale;
    for (let q = 0; q < live.length; q += 3) {
      const la = live[q], lb = live[q + 1], lc = live[q + 2];
      S.cull(x0 + la * h + half, y0 + lb * h + half, z0 + lc * h + half, rad);
      for (let c = lc; c <= lc + B; c++) for (let b = lb; b <= lb + B; b++) for (let a = la; a <= la + B; a++) {
        const o = c * sz + b * sy + a;
        if (seen[o]) continue;
        const d = g[o] = S.local(x0 + a * h, y0 + b * h, z0 + c * h);
        seen[o] = 1;
        // Far from the surface: the next few samples along x cannot change sign either.
        for (let r = floor(abs(d) * .6 / h) - 1, i = 1; i <= r && a + 1 <= la + B; i++) { a++; if (!seen[o + i]) { seen[o + i] = 1; g[o + i] = d; } }
      }
      for (let c = lc; c < lc + B; c++) for (let b = lb; b < lb + B; b++) for (let a = la; a < la + B; a++) {
        const o = c * sz + b * sy + a;
        const g0 = g[o], g1 = g[o + 1], g2 = g[o + sy], g3 = g[o + sy + 1], g4 = g[o + sz], g5 = g[o + sz + 1], g6 = g[o + sz + sy], g7 = g[o + sz + sy + 1];
        const m = (g0 < 0) + (g1 < 0) + (g2 < 0) + (g3 < 0) + (g4 < 0) + (g5 < 0) + (g6 < 0) + (g7 < 0);
        if (m === 0 || m === 8) continue;
        let px = 0, py = 0, pz = 0, n = 0, t;
        if (g0 < 0 !== g1 < 0) { px += g0 / (g0 - g1); n++; }
        if (g2 < 0 !== g3 < 0) { px += g2 / (g2 - g3); py++; n++; }
        if (g4 < 0 !== g5 < 0) { px += g4 / (g4 - g5); pz++; n++; }
        if (g6 < 0 !== g7 < 0) { px += g6 / (g6 - g7); py++; pz++; n++; }
        if (g0 < 0 !== g2 < 0) { py += g0 / (g0 - g2); n++; }
        if (g1 < 0 !== g3 < 0) { py += g1 / (g1 - g3); px++; n++; }
        if (g4 < 0 !== g6 < 0) { py += g4 / (g4 - g6); pz++; n++; }
        if (g5 < 0 !== g7 < 0) { py += g5 / (g5 - g7); px++; pz++; n++; }
        if (g0 < 0 !== g4 < 0) { pz += g0 / (g0 - g4); n++; }
        if (g1 < 0 !== g5 < 0) { pz += g1 / (g1 - g5); px++; n++; }
        if (g2 < 0 !== g6 < 0) { pz += g2 / (g2 - g6); py++; n++; }
        if (g3 < 0 !== g7 < 0) { pz += g3 / (g3 - g7); px++; py++; n++; }
        v[0] = x0 + (a + px / n) * h; v[1] = y0 + (b + py / n) * h; v[2] = z0 + (c + pz / n) * h;
        id[o] = out.count;
        shade(S, v, h, near, scale, out);
      }
    }
    // Quads around every edge that changes sign.
    const I = out.idx, P = out.pos;
    const quad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      const l = (p, q) => (P[p * 3] - P[q * 3]) ** 2 + (P[p * 3 + 1] - P[q * 3 + 1]) ** 2 + (P[p * 3 + 2] - P[q * 3 + 2]) ** 2;
      if (flip) { const t = b; b = d; d = t; }
      if (l(a, c) < l(b, d)) I.push(a, b, c, a, c, d); else I.push(b, c, d, b, d, a);
    };
    for (let q = 0; q < live.length; q += 3)
      for (let c = live[q + 2]; c < live[q + 2] + B; c++) for (let b = live[q + 1]; b < live[q + 1] + B; b++) for (let a = live[q]; a < live[q] + B; a++) {
        const o = c * sz + b * sy + a, s = g[o] < 0;
        if (b && c && s !== g[o + 1] < 0) quad(id[o - sy - sz], id[o - sz], id[o], id[o - sy], !s);
        if (a && c && s !== g[o + sy] < 0) quad(id[o - 1 - sz], id[o - 1], id[o], id[o - sz], !s);
        if (a && b && s !== g[o + sz] < 0) quad(id[o - 1 - sy], id[o - sy], id[o], id[o - 1], !s);
      }
    return out.count - base;
  }

  function shade(S, v, h, near, scale, out) {
    let [x, y, z] = v;
    const e = E * scale;
    const f = (a, b, c) => S.local(a, b, c);
    let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
    let l = hypot(gx, gy, gz) || 1;
    gx /= l; gy /= l; gz /= l;
    const d = clamp(f(x, y, z), -h * .6, h * .6);
    x -= gx * d; y -= gy * d; z -= gz * d;
    const xp = f(x + e, y, z), xm = f(x - e, y, z), yp = f(x, y + e, z), ym = f(x, y - e, z), zp = f(x, y, z + e), zm = f(x, y, z - e);
    gx = xp - xm; gy = yp - ym; gz = zp - zm;
    l = hypot(gx, gy, gz) || 1;
    gx /= l; gy /= l; gz /= l;
    const curv = (xp + xm + yp + ym + zp + zm) / (e * e) * scale * .012;
    const m = S.mat(x, y, z, max(.012 * scale, h * .9));
    out.push(x, y, z, gx, gy, gz, m[0], occl(near, x, y, z, gx, gy, gz, scale), sun(near, x, y, z, gx, gy, gz, scale), clamp(.5 + curv * .5), m[1], m[2]);
  }

  function occl(near, x, y, z, nx, ny, nz, s) {
    let o = 0;
    for (const [t, w] of [[.03, .3], [.08, .3], [.17, .28], [.34, .24]]) {
      const q = t * s, d = near(x + nx * q, y + ny * q, z + nz * q);
      o += w * clamp((q - d) / q);
    }
    return clamp(1 - o) ** 1.25;
  }

  function sun(near, x, y, z, nx, ny, nz, s) {
    if (nx * SUN[0] + ny * SUN[1] + nz * SUN[2] < .02) return 0;
    let t = .03 * s, r = 1;
    x += nx * .012 * s; y += ny * .012 * s; z += nz * .012 * s;
    for (let i = 0; i < 22 && t < 1.3 * s; i++) {
      const d = near(x + SUN[0] * t, y + SUN[1] * t, z + SUN[2] * t);
      r = min(r, .5 + 6.5 * d / t);
      if (r <= 0) return 0;
      t += clamp(d * .9, .016 * s, .14 * s);
    }
    r = clamp(r);
    return r * r * (3 - 2 * r);
  }

  class Out {
    constructor() { this.pos = []; this.rest = []; this.idx = []; this.count = 0; }
    push(x, y, z, nx, ny, nz, m, ao, su, cu, m2 = m, w = 0) { this.pos.push(x, y, z); this.rest.push(nx, ny, nz, m, ao, su, cu, m2, w); this.count++; }
    // 16 bytes: int16 xyz, uint8 second glaze and seam weight, int8 normal, uint8 glaze, ao, sun, curvature, spare.
    pack(unit) {
      const b = new ArrayBuffer(this.count * 16), i16 = new Int16Array(b), i8 = new Int8Array(b), u8 = new Uint8Array(b);
      for (let i = 0; i < this.count; i++) {
        const p = i * 3, r = i * 9, o = i * 16;
        i16[i * 8] = clamp(this.pos[p] / unit, -1, 1) * 32767; i16[i * 8 + 1] = clamp(this.pos[p + 1] / unit, -1, 1) * 32767; i16[i * 8 + 2] = clamp(this.pos[p + 2] / unit, -1, 1) * 32767;
        i8[o + 8] = this.rest[r] * 127; i8[o + 9] = this.rest[r + 1] * 127; i8[o + 10] = this.rest[r + 2] * 127;
        u8[o + 11] = this.rest[r + 3]; u8[o + 12] = this.rest[r + 4] * 255; u8[o + 13] = this.rest[r + 5] * 255; u8[o + 14] = this.rest[r + 6] * 255;
        u8[o + 6] = this.rest[r + 7]; u8[o + 7] = this.rest[r + 8] * 255;
      }
      return { v: b, i: new Uint32Array(this.idx).buffer, n: this.count, m: this.idx.length };
    }
  }

  function tile(out, nx, nz, x0, x1, z0, z1, mat, land, near) {
    const b = out.count;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = mix(x0, x1, i / nx), z = mix(z0, z1, j / nz), y = land(x, z), e = .01;
      const n = nrm(-(land(x + e, z) - land(x - e, z)) / (2 * e), 1, -(land(x, z + e) - land(x, z - e)) / (2 * e));
      const d = near(x, .004, z);
      out.push(x, y, z, n[0], n[1], n[2], mat, d < 0 ? .1 : occl(near, x, y, z, n[0], n[1], n[2], 1) * ss(-.03, .05, d) , d < 0 ? 0 : sun(near, x, y + .01, z, n[0], n[1], n[2], 1), .5);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = b + j * (nx + 1) + i, c = a + nx + 1;
      out.idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }

  // One pose of one row, at every level of detail.
  function figure({ fig, row, pose, poses, width, lods }) {
    const S = new Shape(), t = pose / poses;
    FIG[fig](S, t);
    // The neighbours cast shadows too. They are one frame away, so this pose stands in for them.
    const field = S.bake(1 / 26);
    const near = (x, y, z) => min(field(x, y, z), field(x < 0 ? x + 1 : x - 1, y, z));
    const nearG = (x, y, z) => min(near(x, y, z), y + .004);
    const L = LAND[fig], land = L ? (x, z) => L(x, z, t) : () => 0;
    return lods.map(([h, gx, gz]) => {
      const o = new Out();
      mesh(S, h, nearG, -.03, 1, o);
      tile(o, gx, gz, -.5, .5, -width / 2, width / 2, M.ground + row, land, near);
      return o.pack(2);
    });
  }

  function bike({ part, h }) {
    const S = new Shape(), o = new Out();
    BIKE[part](S);
    mesh(S, h, S.bake(.022), null, 1, o);
    return [o.pack(2)];
  }

  // The rider's own shadow, a patch of road that travels with him.
  function shadow({ nx, nz, x0, x1, z0, z1, w }) {
    const S = new Shape(), o = new Out();
    BIKE.body(S);
    S.at(w, .315, 0, 0, 0, 0, 1, () => BIKE.wheel(S));
    S.at(-w, .315, 0, 0, 0, 0, 1, () => BIKE.wheel(S));
    S.at(.045, 1.31, 0, 0, 0, 0, 1, () => BIKE.head(S));
    tile(o, nx, nz, x0, x1, z0, z1, M.ground + 8, () => 0, S.bake(.022));
    return [o.pack(2)];
  }

  onmessage = e => {
    const j = e.data, r = j.kind === 'figure' ? figure(j) : j.kind === 'bike' ? bike(j) : shadow(j);
    postMessage({ id: j.id, r }, r.flatMap(q => [q.v, q.i]));
  };
}
