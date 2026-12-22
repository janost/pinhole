// The animal: a distance field of tapered capsules, meshed at load time, skinned to 33 bones.
// Units are horse metres: 1.6 at the withers. x forward, y up, z to its left... or right. It doesn't mind.
'use strict';
const Horse = (() => {
  const D = Math.PI / 180;

  // ---- skeleton -------------------------------------------------------------------------------
  const BONES = [], B = {};
  const bone = (name, parent, pivot) => { B[name] = BONES.length; BONES.push({ name, parent, pivot }); };
  bone('chest', null, [0.15, 1.20, 0]);
  bone('pelvis', 'chest', [-0.22, 1.36, 0]);
  bone('neck1', 'chest', [0.52, 1.34, 0]);
  bone('neck2', 'neck1', [0.82, 1.62, 0]);
  bone('head', 'neck2', [1.10, 1.93, 0]);
  bone('jaw', 'head', [1.19, 1.77, 0]);
  bone('earL', 'head', [1.095, 2.0, 0.05]);
  bone('earR', 'head', [1.095, 2.0, -0.05]);
  bone('tail1', 'pelvis', [-0.80, 1.43, 0]);
  bone('tail2', 'tail1', [-0.92, 1.30, 0]);
  bone('tail3', 'tail2', [-0.965, 1.08, 0]);
  const FORE = [[0.47, 1.42], [0.66, 1.08], [0.42, 0.94], [0.475, 0.50], [0.462, 0.17], [0.505, 0.075]];
  const HIND = [[-0.58, 1.25], [-0.36, 0.96], [-0.735, 0.575], [-0.725, 0.17], [-0.68, 0.075]];
  const FN = ['scap', 'hum', 'fore', 'cann', 'past', 'hoof'], HN = ['fem', 'tib', 'hcan', 'hpas', 'hhoo'];
  for (const s of ['L', 'R']) {
    const z = s === 'L' ? 1 : -1;
    FN.forEach((n, i) => bone(n + s, i ? FN[i - 1] + s : 'chest', [FORE[i][0], FORE[i][1], z * 0.15]));
    HN.forEach((n, i) => bone(n + s, i ? HN[i - 1] + s : 'pelvis', [HIND[i][0], HIND[i][1], z * 0.14]));
  }

  // ---- flesh ----------------------------------------------------------------------------------
  // [bone, ax, ay, az, ra, bx, by, bz, rb, lateral squash, blend]; a '*' bone is mirrored.
  const P = [];
  const add = (bn, ax, ay, az, ra, bx, by, bz, rb, sq = 1, k = 0.06, cut = 0) => {
    const put = (name, s) => P.push({ bone: B[name], ax, ay, az: s * az / sq, bx, by, bz: s * bz / sq, ra, rb, sq, k, cut });
    if (bn.endsWith('*')) { put(bn.slice(0, -1) + 'L', 1); put(bn.slice(0, -1) + 'R', -1); } else put(bn, 1);
  };
  const both = (bn, ax, ay, az, ra, bx, by, bz, rb, sq, k) => { add(bn, ax, ay, az, ra, bx, by, bz, rb, sq, k); add(bn, ax, ay, -az, ra, bx, by, -bz, rb, sq, k); };
  // trunk
  add('chest', 0.34, 1.165, 0, 0.345, -0.10, 1.155, 0, 0.34, 0.80, 0.08);
  add('pelvis', -0.16, 1.18, 0, 0.32, -0.50, 1.265, 0, 0.275, 0.84, 0.10);
  add('chest', 0.44, 1.42, 0, 0.180, 0.12, 1.40, 0, 0.115, 0.50, 0.10);          // withers
  add('chest', 0.56, 1.12, 0, 0.225, 0.40, 1.02, 0, 0.225, 0.86, 0.08);          // breast
  both('chest', 0.66, 1.10, 0.085, 0.11, 0.60, 1.00, 0.10, 0.10, 1, 0.05);       // pectorals
  both('pelvis', -0.42, 1.37, 0.085, 0.195, -0.70, 1.295, 0.075, 0.155, 0.9, 0.08); // croup
  // shoulder and foreleg
  add('scap*', 0.47, 1.43, 0.095, 0.09, 0.63, 1.10, 0.165, 0.115, 0.9, 0.06);
  add('hum*', 0.36, 1.20, 0.165, 0.125, 0.43, 0.97, 0.165, 0.098, 0.85, 0.06);
  add('hum*', 0.63, 1.09, 0.165, 0.10, 0.44, 0.95, 0.165, 0.09, 0.9, 0.06);
  add('fore*', 0.435, 0.94, 0.158, 0.098, 0.470, 0.56, 0.150, 0.057, 0.86, 0.05);
  add('fore*', 0.405, 1.00, 0.158, 0.05, 0.395, 0.96, 0.155, 0.045, 1, 0.04);     // point of elbow
  add('fore*', 0.474, 0.535, 0.150, 0.057, 0.476, 0.475, 0.150, 0.053, 1, 0.03);  // knee
  add('cann*', 0.474, 0.47, 0.150, 0.042, 0.464, 0.20, 0.150, 0.040, 0.95, 0.03);
  add('cann*', 0.444, 0.45, 0.150, 0.022, 0.436, 0.20, 0.150, 0.024, 1, 0.03);
  add('cann*', 0.458, 0.175, 0.150, 0.045, 0.448, 0.165, 0.150, 0.043, 1, 0.03);  // fetlock
  add('past*', 0.468, 0.155, 0.150, 0.036, 0.502, 0.085, 0.150, 0.040, 1, 0.03);
  add('hoof*', 0.503, 0.085, 0.150, 0.045, 0.525, 0.020, 0.150, 0.066, 1, 0.012, 1);
  // quarters and hind leg
  add('fem*', -0.56, 1.22, 0.120, 0.205, -0.42, 1.00, 0.150, 0.145, 0.85, 0.07);
  add('fem*', -0.76, 1.24, 0.095, 0.125, -0.64, 0.95, 0.130, 0.105, 0.9, 0.06);
  add('tib*', -0.42, 0.985, 0.150, 0.118, -0.700, 0.62, 0.140, 0.052, 0.80, 0.06);
  add('tib*', -0.62, 0.92, 0.140, 0.055, -0.775, 0.665, 0.140, 0.028, 0.8, 0.05);
  add('hcan*', -0.790, 0.655, 0.140, 0.030, -0.755, 0.56, 0.140, 0.042, 0.9, 0.035); // point of hock
  add('hcan*', -0.722, 0.600, 0.140, 0.057, -0.732, 0.52, 0.140, 0.047, 0.9, 0.035);
  add('hcan*', -0.732, 0.52, 0.140, 0.048, -0.724, 0.20, 0.140, 0.042, 0.9, 0.03);
  add('hcan*', -0.728, 0.175, 0.140, 0.046, -0.738, 0.165, 0.140, 0.043, 1, 0.03);
  add('hpas*', -0.718, 0.155, 0.140, 0.036, -0.684, 0.085, 0.140, 0.040, 1, 0.03);
  add('hhoo*', -0.683, 0.085, 0.140, 0.044, -0.662, 0.020, 0.140, 0.064, 1, 0.012, 1);
  // neck
  add('neck1', 0.52, 1.31, 0, 0.250, 0.80, 1.590, 0, 0.188, 0.56, 0.10);
  add('neck2', 0.80, 1.590, 0, 0.188, 1.065, 1.850, 0, 0.128, 0.56, 0.06);
  add('neck1', 0.36, 1.505, 0, 0.085, 0.72, 1.800, 0, 0.060, 0.7, 0.09);          // crest
  add('neck2', 0.72, 1.800, 0, 0.060, 1.035, 1.985, 0, 0.048, 0.7, 0.07);
  add('neck1', 0.72, 1.20, 0, 0.125, 0.95, 1.50, 0, 0.088, 0.7, 0.07);            // windpipe
  add('neck2', 0.95, 1.50, 0, 0.088, 1.130, 1.735, 0, 0.066, 0.75, 0.05);
  // head
  add('head', 1.105, 1.925, 0, 0.086, 1.225, 1.845, 0, 0.094, 0.80, 0.05);
  add('head', 1.225, 1.845, 0, 0.092, 1.455, 1.590, 0, 0.054, 0.78, 0.05);
  add('head', 1.175, 1.775, 0, 0.112, 1.215, 1.735, 0, 0.098, 0.62, 0.05);         // cheek
  add('head', 1.445, 1.600, 0, 0.056, 1.500, 1.545, 0, 0.054, 0.92, 0.04);         // muzzle
  both('head', 1.505, 1.565, 0.030, 0.026, 1.515, 1.550, 0.032, 0.024, 1, 0.02);   // nostril wing
  both('head', 1.205, 1.888, 0.060, 0.026, 1.250, 1.872, 0.062, 0.022, 1, 0.025);  // brow
  both('head', 1.243, 1.838, 0.0560, 0.0325, 1.244, 1.837, 0.0560, 0.0325, 1, 0.022); // the eye under its lid
  both('head', 1.265, 1.782, 0.052, 0.018, 1.375, 1.660, 0.045, 0.012, 1, 0.03);   // cheekbone
  add('jaw', 1.215, 1.715, 0, 0.070, 1.405, 1.555, 0, 0.040, 0.75, 0.04);
  add('jaw', 1.415, 1.540, 0, 0.040, 1.462, 1.500, 0, 0.034, 0.95, 0.03);          // lip
  add('ear*', 1.090, 2.000, 0.048, 0.040, 1.106, 2.075, 0.060, 0.038, 0.66, 0.02);
  add('ear*', 1.106, 2.075, 0.060, 0.038, 1.130, 2.165, 0.058, 0.010, 0.66, 0.02);
  // dock
  add('tail1', -0.76, 1.42, 0, 0.060, -0.92, 1.30, 0, 0.048, 1, 0.05);
  add('tail2', -0.92, 1.30, 0, 0.050, -0.965, 1.08, 0, 0.050, 1, 0.04);
  add('tail3', -0.965, 1.08, 0, 0.050, -0.955, 0.80, 0, 0.022, 1, 0.04);
  const HOLES = [];                                                                 // nostrils
  for (const s of [1, -1]) {
    HOLES.push([1.537, 1.572, s * 0.044, 0.019, 0.012]);
  }
  const EYE = [1.2415, 1.8385, 0.0450, 0.0418]; // the ball; the lids are the hide itself, cut open in the shader

  for (const p of P) {
    p.dx = p.bx - p.ax; p.dy = p.by - p.ay; p.dz = p.bz - p.az;
    p.inv = 1 / (p.dx * p.dx + p.dy * p.dy + p.dz * p.dz); p.dr = p.rb - p.ra; p.isq = 1 / p.sq;
  }
  const prim = (p, x, y, z) => {
    z *= p.isq;
    const px = x - p.ax, py = y - p.ay, pz = z - p.az;
    let t = (px * p.dx + py * p.dy + pz * p.dz) * p.inv; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = px - t * p.dx, qy = py - t * p.dy, qz = pz - t * p.dz;
    const d = Math.sqrt(qx * qx + qy * qy + qz * qz) - (p.ra + t * p.dr);
    return p.cut && 0.004 - y > d ? 0.004 - y : d;
  };
  const field = (list, n, x, y, z) => {
    let d = 1e3;
    for (let i = 0; i < n; i++) {
      const p = P[list[i]], e = prim(p, x, y, z), k = p.k, a = d > e ? d - e : e - d;
      const m = d < e ? d : e;
      if (a < k) { const h = k - a; d = m - h * h / (4 * k); } else d = m;
    }
    for (let i = 0; i < 2; i++) {
      const h = HOLES[i], X = x - h[0], Y = y - h[1], Z = z - h[2], e = h[3] - Math.sqrt(X * X + Y * Y + Z * Z), k = h[4];
      const a = Math.abs(d - e), m = d > e ? d : e;
      d = a < k ? m + (k - a) * (k - a) / (4 * k) : m;
    }
    return d;
  };

  // ---- meshing: surface nets over a narrow band -------------------------------------------------
  function build(cell, relief) {
    const lo = [-1.12, -0.03, -0.42], hi = [1.66, 2.25, 0.42], S = 8;
    const nb = lo.map((l, i) => Math.ceil((hi[i] - l) / cell / S)), [bx, by, bz] = nb;
    const nx = bx * S + 1, ny = by * S + 1, nz = bz * S + 1;
    const F = new Float32Array(nx * ny * nz).fill(1), id = (i, j, k) => i + nx * (j + ny * k);
    const live = [], hd = Math.sqrt(3) * S * cell / 2, list = new Int32Array(P.length), ds = new Float32Array(P.length);
    const lists = [];
    for (let c = 0; c < bz; c++) for (let b = 0; b < by; b++) for (let a = 0; a < bx; a++) {
      const x = lo[0] + (a + 0.5) * S * cell, y = lo[1] + (b + 0.5) * S * cell, z = lo[2] + (c + 0.5) * S * cell;
      let m = 1e3;
      for (let i = 0; i < P.length; i++) { ds[i] = prim(P[i], x, y, z); m = Math.min(m, ds[i] + hd * P[i].isq); }
      let n = 0, near = false;
      for (let i = 0; i < P.length; i++) {
        const low = ds[i] - hd * P[i].isq;
        if (low < m + 0.12) list[n++] = i;
        if (low < 0.05) near = true;
      }
      if (!near) continue;
      const d = field(list, n, x, y, z);
      if (d < -hd * 1.8) { for (let k = 0; k <= S; k++) for (let j = 0; j <= S; j++) F.fill(-1, id(a * S, b * S + j, c * S + k), id(a * S + S, b * S + j, c * S + k) + 1); continue; }
      live.push([a, b, c]); lists.push(list.slice(0, n));
    }
    live.forEach(([a, b, c], q) => {
      const l = lists[q], n = l.length;
      for (let k = 0; k <= S; k++) for (let j = 0; j <= S; j++) {
        let g = id(a * S, b * S + j, c * S + k);
        const y = lo[1] + (b * S + j) * cell, z = lo[2] + (c * S + k) * cell;
        for (let i = 0; i <= S; i++, g++) F[g] = field(l, n, lo[0] + (a * S + i) * cell, y, z);
      }
    });
    const pos = [], idx = [], V = new Map(), own = [];
    const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const f = new Float32Array(8);
    live.forEach(([a, b, c], q) => {
      for (let k = c * S; k < c * S + S; k++) for (let j = b * S; j < b * S + S; j++) for (let i = a * S; i < a * S + S; i++) {
        const o = id(i, j, k);
        let mask = 0;
        for (let v = 0; v < 8; v++) { f[v] = F[o + (v & 1) + (v & 2 ? nx : 0) + (v & 4 ? nx * ny : 0)]; if (f[v] < 0) mask |= 1 << v; }
        if (mask === 0 || mask === 255) continue;
        let x = 0, y = 0, z = 0, n = 0;
        for (const [u, v] of E) {
          if ((f[u] < 0) === (f[v] < 0)) continue;
          const t = f[u] / (f[u] - f[v]);
          x += (u & 1) + t * ((v & 1) - (u & 1)); y += (u >> 1 & 1) + t * ((v >> 1 & 1) - (u >> 1 & 1)); z += (u >> 2) + t * ((v >> 2) - (u >> 2)); n++;
        }
        V.set(o, pos.length / 3); own.push(q);
        pos.push(lo[0] + (i + x / n) * cell, lo[1] + (j + y / n) * cell, lo[2] + (k + z / n) * cell);
      }
    });
    const quad = (a, b, c, d, flip) => { if (a === undefined || b === undefined || c === undefined || d === undefined) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
    const X = 1, Y = nx, Z = nx * ny;
    for (const [o] of V) {
      const s = F[o] < 0;
      if (s !== F[o + X] < 0) quad(V.get(o), V.get(o - Y), V.get(o - Y - Z), V.get(o - Z), !s);
      if (s !== F[o + Y] < 0) quad(V.get(o), V.get(o - Z), V.get(o - X - Z), V.get(o - X), !s);
      if (s !== F[o + Z] < 0) quad(V.get(o), V.get(o - X), V.get(o - X - Y), V.get(o - Y), !s);
    }
    const nv = pos.length / 3, p = new Float32Array(pos), index = new Uint32Array(idx);
    // smooth normal and skin from the field itself, then push rock out along it
    const nrm = new Float32Array(nv * 3), skin = new Uint8Array(nv * 4), wgt = new Uint8Array(nv * 4), ao = new Float32Array(nv);
    const W = new Float32Array(BONES.length);
    const samp = (x, y, z) => {
      const i = Math.round((x - lo[0]) / cell), j = Math.round((y - lo[1]) / cell), k = Math.round((z - lo[2]) / cell);
      return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 1 : F[id(i, j, k)];
    };
    for (let v = 0; v < nv; v++) {
      const x = p[3 * v], y = p[3 * v + 1], z = p[3 * v + 2], l = lists[own[v]], n = l.length, e = 0.004;
      let gx = field(l, n, x + e, y, z) - field(l, n, x - e, y, z), gy = field(l, n, x, y + e, z) - field(l, n, x, y - e, z), gz = field(l, n, x, y, z + e) - field(l, n, x, y, z - e);
      const g = 1 / Math.hypot(gx, gy, gz); gx *= g; gy *= g; gz *= g;
      W.fill(0);
      for (let i = 0; i < n; i++) { const q = P[l[i]], w = Math.exp(-Math.max(0, prim(q, x, y, z) * Math.min(1, q.sq * 1.15)) / 0.022); if (w > W[q.bone]) W[q.bone] = w; }
      let sum = 0; const top = [];
      for (let c = 0; c < 4; c++) { let m = 0, mi = 0; for (let i = 0; i < W.length; i++) if (W[i] > m) { m = W[i]; mi = i; } top.push([mi, m]); W[mi] = 0; sum += m; }
      let rest = 255;
      for (let c = 3; c >= 0; c--) { const w = c ? Math.round(255 * top[c][1] / sum) : rest; skin[4 * v + c] = top[c][0]; wgt[4 * v + c] = w; rest -= w; }
      let occ = 0; for (const [h, w] of [[0.03, 0.5], [0.07, 0.3], [0.13, 0.2]]) occ += w * Math.max(0, Math.min(1, samp(x + gx * h, y + gy * h, z + gz * h) / h));
      ao[v] = occ;
      if (relief) { const r = relief(x, y, z, gx, gy, gz); p[3 * v] += gx * r; p[3 * v + 1] += gy * r; p[3 * v + 2] += gz * r; }
      nrm[3 * v] = gx; nrm[3 * v + 1] = gy; nrm[3 * v + 2] = gz;
    }
    if (relief) normals(p, index, nrm);
    return { nv, pos: p, nrm, ao, skin, wgt, index };
  }

  function normals(p, index, nrm) {
    nrm.fill(0);
    for (let i = 0; i < index.length; i += 3) {
      const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2];
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const q of [a, b, c]) { nrm[q] += x; nrm[q + 1] += y; nrm[q + 2] += z; }
    }
    for (let i = 0; i < nrm.length; i += 3) { const l = 1 / (Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1); nrm[i] *= l; nrm[i + 1] *= l; nrm[i + 2] *= l; }
  }

  // ---- poses ------------------------------------------------------------------------------------
  // Leg angles are absolute, in degrees from straight down, positive when the lower end is ahead.
  const ang = (a, b) => Math.atan2(b[0] - a[0], a[1] - b[1]) / D;
  const FB = FORE.map((p, i) => i < 5 ? ang(p, FORE[i + 1]) : 0), HB = HIND.map((p, i) => i < 4 ? ang(p, HIND[i + 1]) : 0);
  // pose: x y (root offset), pitch yaw roll, flex (pelvis), n1 n2 hd (pitches), nyaw, jaw, ear, t1 t2 t3 tyaw, then FL FR HL HR leg angles
  const mk = (o) => Object.assign({ x: 0, y: 0, pitch: 0, yaw: 0, roll: 0, flex: 0, n1: 0, n2: 0, hd: 0, nyaw: 0, jaw: 0, ear: 0, t1: 0, t2: 0, t3: 0, tyaw: 0, FL: FB, FR: FB, HL: HB, HR: HB }, o);
  const mix = (a, b, t) => {
    const r = {};
    for (const k in a) r[k] = typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * t : a[k].map((v, i) => v + (b[k][i] - v) * t);
    return r;
  };
  const cyc = (keys, ph) => { // closed Catmull-Rom over unevenly spaced phases
    ph -= Math.floor(ph);
    const n = keys.length; let i = n - 1; while (i > 0 && keys[i][0] > ph) i--;
    const K = (j) => { const q = ((j % n) + n) % n; return [keys[q][0] + Math.floor(j / n), keys[q][1]]; };
    const [a, b, c, d] = [K(i - 1), K(i), K(i + 1), K(i + 2)], h = c[0] - b[0], t = (ph - b[0]) / h, t2 = t * t, t3 = t2 * t;
    return b[1].map((v, j) => {
      const m0 = (c[1][j] - a[1][j]) / (c[0] - a[0]) * h, m1 = (d[1][j] - v) / (d[0] - b[0]) * h;
      return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[1][j] + (t3 - t2) * m1;
    });
  };
  const GF = [
    [0.00, [36, -34, 27, 25, 48, 10]], [0.11, [28, -60, 1, -2, 66, 0]], [0.22, [17, -74, -27, -33, 0, -35]],
    [0.36, [16, -76, -8, -98, -145, -150]], [0.52, [25, -60, 44, -80, -130, -140]], [0.70, [37, -36, 78, -4, -45, -60]], [0.86, [41, -24, 60, 57, 45, 30]]];
  const GH = [
    [0.00, [60, -10, 36, 52, 12]], [0.12, [42, -42, 0, 66, 0]], [0.24, [13, -52, -38, -18, -45]],
    [0.38, [17, -86, -62, -115, -125]], [0.55, [50, -84, -14, -80, -95]], [0.72, [80, -54, 20, -28, -40]], [0.88, [82, -12, 42, 40, 22]]];
  const LAG = { HL: 0, HR: 0.13, FL: 0.37, FR: 0.51 };
  const sinp = (p, o) => Math.sin(2 * Math.PI * (p - o));
  const gallop = (p) => mk({
    y: -0.035 + 0.055 * sinp(p, 0.58), pitch: 5.5 * sinp(p, 0.86), flex: -13 * sinp(p, 0.66), n1: -24 - 6 * sinp(p, 0.80), n2: -6 - 4 * sinp(p, 0.84), hd: 22 + 7 * sinp(p, 0.84),
    ear: -28, t1: -44 + 5 * sinp(p, 0.1), t2: -26 + 6 * sinp(p, 0.0), t3: -8 + 8 * sinp(p, 0.9), jaw: -3,
    FL: cyc(GF, p - LAG.FL), FR: cyc(GF, p - LAG.FR), HL: cyc(GH, p - LAG.HL), HR: cyc(GH, p - LAG.HR) });
  const STAND = mk({});
  const LIE = mk({ y: -0.775, pitch: 0, flex: 2, n1: -36, n2: -30, hd: 20, ear: -20, t1: 25, t2: 35, t3: 30,
    FL: [34, -58, 84, -82, -110, -120], FR: [34, -50, 92, -70, -105, -120], HL: [92, -74, 84, 84, 80], HR: [92, -72, 84, 84, 80] });
  const PROP = mk({ y: -0.42, pitch: 24, flex: -10, n1: -4, n2: 4, hd: 0, ear: 5, t1: 20, t2: 20, t3: 20,
    FL: [40, -34, 34, 30, 60, 0], FR: [38, -40, 22, 16, 60, 0], HL: [104, -66, 62, 78, 60], HR: [104, -66, 66, 80, 60] });
  const REAR = mk({ x: -0.22, y: 0.36, pitch: 47, flex: -8, n1: -12, n2: -8, hd: -24, ear: -15, jaw: -12, t1: -10, t2: 5, t3: 10,
    FL: [66, 10, 98, -34, -70, -80], FR: [60, -8, 70, -62, -95, -100], HL: [62, -40, 14, 60, 0], HR: [52, -46, 2, 62, 0] });
  const LEAP = mk({ y: 0.0, pitch: 7, flex: 10, n1: -20, n2: -8, hd: 12, ear: -20, t1: -66, t2: -30, t3: -6,
    FL: [40, -26, 82, 8, -30, -50], FR: [40, -30, 66, 48, 20, 0], HL: [4, -60, -62, -95, -110], HR: [10, -58, -52, -80, -100] });

  // rotation helpers: 3x3 row-major
  const mul = (a, b) => { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[3 * i + j] = a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j]; return r; };
  const rz = (d) => { const c = Math.cos(d * D), s = Math.sin(d * D); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
  const ry = (d) => { const c = Math.cos(d * D), s = Math.sin(d * D); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
  const rx = (d) => { const c = Math.cos(d * D), s = Math.sin(d * D); return [1, 0, 0, 0, c, -s, 0, s, c]; };
  const ap = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const RB = BONES.map(() => null), TB = BONES.map(() => null); // rotation, posed pivot

  // Writes 3x4 bone matrices for one horse. world: {x,y,z,yaw,s}
  function pose(q, world, out, off) {
    const yawR = ry(world.yaw / D), body = mul(yawR, mul(ry(q.yaw), rx(q.roll))), R0 = mul(body, rz(q.pitch));
    const c0 = B.chest, piv = BONES[c0].pivot;
    RB[c0] = R0; const base = ap(yawR, [q.x + piv[0], q.y + piv[1], 0]);
    TB[c0] = base;
    const child = (n, rel) => { const i = B[n], b = BONES[i], p = B[b.parent], pp = BONES[p].pivot, d = ap(RB[p], [b.pivot[0] - pp[0], b.pivot[1] - pp[1], b.pivot[2] - pp[2]]); TB[i] = [TB[p][0] + d[0], TB[p][1] + d[1], TB[p][2] + d[2]]; RB[i] = rel ? mul(RB[p], rel) : null; };
    child('pelvis', rz(q.flex));
    child('neck1', mul(ry(q.nyaw * 0.4), rz(q.n1))); child('neck2', mul(ry(q.nyaw * 0.4), rz(q.n2))); child('head', mul(ry(q.nyaw * 0.35), rz(q.hd))); child('jaw', rz(q.jaw));
    child('earL', mul(rz(q.ear < 0 ? -q.ear : -q.ear), rx(4))); child('earR', mul(rz(-q.ear), rx(-4)));
    child('tail1', mul(ry(q.tyaw), rz(q.t1))); child('tail2', mul(ry(q.tyaw), rz(q.t2))); child('tail3', mul(ry(q.tyaw), rz(q.t3)));
    for (const s of ['L', 'R']) {
      FN.forEach((n, i) => { child(n + s, null); RB[B[n + s]] = mul(body, rz(q['F' + s][i] - FB[i])); });
      HN.forEach((n, i) => { child(n + s, null); RB[B[n + s]] = mul(body, rz(q['H' + s][i] - HB[i])); });
    }
    const S = world.s;
    for (let i = 0; i < BONES.length; i++) {
      const r = RB[i], t = TB[i], p = BONES[i].pivot, o = off + 12 * i, m = ap(r, p);
      for (let j = 0; j < 3; j++) { out[o + 4 * j] = S * r[3 * j]; out[o + 4 * j + 1] = S * r[3 * j + 1]; out[o + 4 * j + 2] = S * r[3 * j + 2]; }
      out[o + 3] = world.x + S * (t[0] - m[0]); out[o + 7] = world.y + S * (t[1] - m[1]); out[o + 11] = world.z + S * (t[2] - m[2]);
    }
  }
  const at = (m, off, name, v) => { const o = off + 12 * (typeof name === 'number' ? name : B[name]); return [0, 1, 2].map((j) => m[o + 4 * j] * v[0] + m[o + 4 * j + 1] * v[1] + m[o + 4 * j + 2] * v[2] + m[o + 4 * j + 3]); };
  function skinned(mesh, m, off, v) {
    let x = 0, y = 0, z = 0; const p = [mesh.pos[3 * v], mesh.pos[3 * v + 1], mesh.pos[3 * v + 2]];
    for (let c = 0; c < 4; c++) { const w = mesh.wgt[4 * v + c] / 255; if (!w) continue; const q = at(m, off, mesh.skin[4 * v + c], p); x += w * q[0]; y += w * q[1]; z += w * q[2]; }
    return [x, y, z];
  }
  return { BONES, B, NB: BONES.length, build, normals, pose, at, skinned, mix, mk, gallop, STAND, LIE, PROP, REAR, LEAP, LAG, EYE, FORE, HIND };
})();
