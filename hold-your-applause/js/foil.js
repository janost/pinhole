// Foil balloons. Two flat sheets are welded along a silhouette and inflated by an XPBD cloth solver,
// so every crease comes from the sheet having nowhere else to go.
'use strict';

// 2D distance helpers for silhouettes (negative inside).
const S2 = {
  circle: (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r,
  ellipse(x, y, cx, cy, rx, ry) {
    const px = (x - cx) / rx, py = (y - cy) / ry, k = Math.hypot(px, py), g = Math.hypot(px / rx, py / ry);
    return g < 1e-9 ? -Math.min(rx, ry) : k * (k - 1) / g;
  },
  seg(x, y, ax, ay, bx, by, r0, r1 = r0) {
    const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
    return Math.hypot(x - ax - dx * t, y - ay - dy * t) - mix(r0, r1, t);
  },
  box(x, y, cx, cy, hx, hy, r = 0) {
    const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  },
  smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; },
};

// Cuts a silhouette into two welded sheets. `sdf` is the outline, `welds` are extra seams [ax,ay,bx,by]
// where the sheets are joined inside the outline, `box` is [x0,y0,x1,y1], `h` the edge length.
function cutPattern({ sdf, box, h, welds = [] }) {
  const rowH = h * Math.sqrt(3) / 2, x0 = box[0] - h * 2, y0 = box[1] - h * 2;
  const nx = Math.ceil((box[2] - x0) / h) + 3, ny = Math.ceil((box[3] - y0) / rowH) + 3;
  const px = new Float64Array(nx * ny), py = new Float64Array(nx * ny), state = new Int8Array(nx * ny); // 0 out, 1 in, 2 snapped to outline
  const e = h * 0.05;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    let x = x0 + (i + (j & 1) * 0.5) * h, y = y0 + j * rowH, d = sdf(x, y);
    if (Math.abs(d) <= h * 0.5) {
      for (let it = 0; it < 3; it++) {
        const gx = (sdf(x + e, y) - sdf(x - e, y)) / (2 * e), gy = (sdf(x, y + e) - sdf(x, y - e)) / (2 * e), g2 = gx * gx + gy * gy || 1;
        x -= d * gx / g2; y -= d * gy / g2; d = sdf(x, y);
      }
      state[k] = 2;
    } else state[k] = d < 0 ? 1 : 0;
    px[k] = x; py[k] = y;
  }
  let tris = [];
  const tryTri = (a, b, c) => {
    if (!state[a] || !state[b] || !state[c]) return;
    const area = (px[b] - px[a]) * (py[c] - py[a]) - (px[c] - px[a]) * (py[b] - py[a]);
    if (area < h * h * 0.08) return;
    if (state[a] + state[b] + state[c] === 6 && sdf((px[a] + px[b] + px[c]) / 3, (py[a] + py[b] + py[c]) / 3) > -h * 0.02) return;
    tris.push(a, b, c);
  };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    if (j & 1) { tryTri(a, b, d); tryTri(a, d, c); } else { tryTri(a, b, c); tryTri(b, d, c); }
  }
  // Compact, find the outline.
  const edgeCount = new Map(), key = (a, b) => a < b ? a * 1048576 + b : b * 1048576 + a;
  for (let t = 0; t < tris.length; t += 3) for (let q = 0; q < 3; q++) {
    const k = key(tris[t + q], tris[t + (q + 1) % 3]); edgeCount.set(k, (edgeCount.get(k) || 0) + 1);
  }
  const rim = new Set(), rimEdges = [];
  for (let t = 0; t < tris.length; t += 3) for (let q = 0; q < 3; q++) {
    const a = tris[t + q], b = tris[t + (q + 1) % 3];
    if (edgeCount.get(key(a, b)) === 1) { rim.add(a); rim.add(b); rimEdges.push([a, b]); }
  }
  // Inner welds: pull nearby grid points onto the seam line and share them between sheets.
  const shared = new Set(rim);
  for (const [ax, ay, bx, by] of welds) {
    const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
    const n = Math.max(2, Math.round(L / h));
    for (let s = 0; s <= n; s++) {
      const qx = ax + (bx - ax) * s / n, qy = ay + (by - ay) * s / n;
      let best = -1, bd = h * 0.75;
      const j0 = Math.round((qy - y0) / rowH);
      for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = Math.floor((qx - x0) / h) - 1; i <= Math.floor((qx - x0) / h) + 2; i++) {
        const k = j * nx + i; if (state[k] !== 1 || shared.has(k)) continue;
        const d = Math.hypot(px[k] - qx, py[k] - qy); if (d < bd) { bd = d; best = k; }
      }
      if (best >= 0) {
        const off = (px[best] - ax) * -uy + (py[best] - ay) * ux;
        px[best] += uy * off * 0.8; py[best] -= ux * off * 0.8; shared.add(best);
      }
    }
  }
  const front = new Map(), back = new Map(), X = [], Y = [], side = [];
  const used = new Set(tris);
  for (const k of used) { front.set(k, X.length); X.push(px[k]); Y.push(py[k]); side.push(shared.has(k) ? 0 : 1); }
  for (const k of used) if (shared.has(k)) back.set(k, front.get(k)); else { back.set(k, X.length); X.push(px[k]); Y.push(py[k]); side.push(-1); }
  const simTris = [];
  for (let t = 0; t < tris.length; t += 3) simTris.push(front.get(tris[t]), front.get(tris[t + 1]), front.get(tris[t + 2]));
  const nFrontTris = simTris.length;
  for (let t = 0; t < tris.length; t += 3) simTris.push(back.get(tris[t]), back.get(tris[t + 2]), back.get(tris[t + 1]));
  const seam = X.map((x, i) => Math.min(-sdf(x, Y[i]), ...welds.map(w => S2.seg(x, Y[i], w[0], w[1], w[2], w[3], 0))));
  return { X, Y, side, seam, tris: simTris, nFrontTris, rimEdges: rimEdges.map(([a, b]) => [front.get(a), front.get(b)]), h };
}

// One simulated balloon (possibly several patterns welded into one particle system).
class Foil {
  constructor(patterns) {
    let n = 0; for (const p of patterns) n += p.X.length;
    this.n = n;
    this.pos = new Float32Array(n * 3); this.prev = new Float32Array(n * 3); this.vel = new Float32Array(n * 3);
    this.rest0 = new Float32Array(n * 2); this.nrm = new Float32Array(n * 3); this.ext = new Float32Array(n * 3);
    this.rough = new Float32Array(n); // per-particle floor offset, stands in for self collision when limp
    this.lift = new Float32Array(n);
    this.part = new Uint8Array(n); this.side = new Int8Array(n);
    const tris = [], seam = new Float32Array(n), uvOff = [];
    let base = 0; this.ranges = []; const rims = [];
    patterns.forEach((p, pi) => {
      const [ox, oy, oz] = p.offset || [0, 0, 0];
      for (let i = 0; i < p.X.length; i++) {
        const k = base + i;
        this.rest0[k * 2] = p.X[i] + ox; this.rest0[k * 2 + 1] = p.Y[i] + oy;
        this.pos[k * 3] = p.X[i] + ox; this.pos[k * 3 + 1] = p.Y[i] + oy; this.pos[k * 3 + 2] = oz + p.side[i] * p.h * 0.15;
        this.part[k] = pi; this.side[k] = p.side[i]; seam[k] = p.seam[i];
      }
      const t0 = tris.length; for (const t of p.tris) tris.push(base + t);
      for (const [a, b] of p.rimEdges) rims.push([base + a, base + b, p.flange === undefined ? p.h * 0.55 : p.flange]);
      this.ranges.push({ v0: base, v1: base + p.X.length, t0, tf: t0 + p.nFrontTris, t1: tris.length });
      base += p.X.length;
    });
    this.tris = new Uint32Array(tris); this.seam = seam;
    this.prev.set(this.pos);
    const r = rng(77);
    for (let i = 0; i < n; i++) this.rough[i] = r();
    // Edges and the bending pairs across them.
    const em = new Map(), E = [], B = [];
    for (let t = 0; t < tris.length; t += 3) for (let q = 0; q < 3; q++) {
      const a = tris[t + q], b = tris[t + (q + 1) % 3], c = tris[t + (q + 2) % 3], k = a < b ? a * n + b : b * n + a, o = em.get(k);
      if (o === undefined) { em.set(k, c); E.push(a, b); } else if (o >= 0) { B.push(o, c); em.set(k, -1); }
    }
    const len = (a, b) => Math.hypot(this.rest0[a * 2] - this.rest0[b * 2], this.rest0[a * 2 + 1] - this.rest0[b * 2 + 1]);
    this.E = new Uint32Array(E); this.EL = new Float32Array(E.length / 2); this.EL0 = new Float32Array(E.length / 2);
    for (let i = 0; i < this.EL.length; i++) this.EL[i] = this.EL0[i] = len(E[i * 2], E[i * 2 + 1]);
    // Bending pairs that fold over the rim have near-zero flat distance; skip them so the seam can open.
    const B2 = []; for (let i = 0; i < B.length; i += 2) if (len(B[i], B[i + 1]) > 1e-3 && this.side[B[i]] * this.side[B[i + 1]] >= 0) B2.push(B[i], B[i + 1]);
    this.B = new Uint32Array(B2); this.BL = new Float32Array(B2.length / 2); this.BL0 = new Float32Array(B2.length / 2);
    for (let i = 0; i < this.BL.length; i++) this.BL[i] = this.BL0[i] = len(B2[i * 2], B2[i * 2 + 1]);
    this.pressure = 0; this.gravity = 1; this.drag = 0.6; this.bend = 0.12;
    this.pins = [];      // {i, x, y, z, k}: soft springs toward a point
    this.links = [];     // {a, b, off:[x,y,z], k}: keeps particle a at b plus an offset along b's normal
    this.collide = null; // (pos, prev, n) => void
    this._skin(rims);
  }

  // Render mesh: sheets get their own copies of the seam vertices, plus a thin welded flange around the rim.
  _skin(rims) {
    const map = [], sideOf = [], idx = [];
    const id = [new Map(), new Map()];
    const get = (v, s) => { let k = id[s].get(v); if (k === undefined) { k = map.length; map.push(v); sideOf.push(s); id[s].set(v, k); } return k; };
    for (const r of this.ranges) for (let t = r.t0; t < r.t1; t += 3) {
      const s = t < r.tf ? 0 : 1;
      idx.push(get(this.tris[t], s), get(this.tris[t + 1], s), get(this.tris[t + 2], s));
    }
    this.nSkin = map.length;
    const fl = new Map(), flV = [];
    for (const [a, b, w] of rims) for (const v of [a, b]) if (!fl.has(v)) { fl.set(v, map.length + flV.length); flV.push([v, w]); }
    for (const [a, b] of rims) { const a0 = get0(a), b0 = get0(b); idx.push(a0, fl.get(a), b0, b0, fl.get(a), fl.get(b)); }
    function get0(v) { return id[0].get(v); }
    this.flange = flV;
    this.map = new Uint32Array(map); this.skinSide = new Uint8Array(sideOf); this.idx = new Uint32Array(idx);
    const N = this.nSkin + flV.length;
    this.N = N;
    this.vPos = new Float32Array(N * 3); this.vNor = new Float32Array(N * 3); this.vCr = new Float32Array(N);
    this.uv = new Float32Array(N * 4); // pattern x, y, distance to seam, side/part code
    for (let i = 0; i < this.nSkin; i++) {
      const v = map[i];
      this.uv.set([this.rest0[v * 2], this.rest0[v * 2 + 1], this.seam[v], this.part[v] * 4 + sideOf[i]], i * 4);
    }
    flV.forEach(([v], j) => this.uv.set([this.rest0[v * 2], this.rest0[v * 2 + 1], -0.01, this.part[v] * 4 + 2], (this.nSkin + j) * 4));
    this.comp = new Float32Array(this.n);
  }

  // Scales the sheet itself. `f(x, y, part)` returns the local growth factor.
  grow(f) {
    const { E, EL, EL0, B, BL, BL0, rest0, part } = this;
    const g = (a, b) => f((rest0[a * 2] + rest0[b * 2]) / 2, (rest0[a * 2 + 1] + rest0[b * 2 + 1]) / 2, part[a]);
    for (let i = 0; i < EL.length; i++) EL[i] = EL0[i] * g(E[i * 2], E[i * 2 + 1]);
    for (let i = 0; i < BL.length; i++) BL[i] = BL0[i] * g(B[i * 2], B[i * 2 + 1]);
  }

  step(dt, sub) {
    const { n, pos, prev, vel, nrm, tris, E, EL, B, BL, ext, lift, pins, links } = this;
    const h = dt / sub, drag = Math.exp(-this.drag * h), g = this.gravity * h * h;
    const tN = tris.length, eN = EL.length, bN = BL.length, bk = this.bend;
    const P = this.pressure * h * h / 6;
    for (let s = 0; s < sub; s++) {
      // Pressure direction and bending change slowly, so each is refreshed on alternate substeps.
      if (!(s & 1)) { nrm.fill(0); for (let t = 0; t < tN; t += 3) {
        const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
        const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
        const ux = pos[b] - ax, uy = pos[b + 1] - ay, uz = pos[b + 2] - az, wx = pos[c] - ax, wy = pos[c + 1] - ay, wz = pos[c + 2] - az;
        const X = uy * wz - uz * wy, Y = uz * wx - ux * wz, Z = ux * wy - uy * wx;
        nrm[a] += X; nrm[a + 1] += Y; nrm[a + 2] += Z; nrm[b] += X; nrm[b + 1] += Y; nrm[b + 2] += Z; nrm[c] += X; nrm[c + 1] += Y; nrm[c + 2] += Z;
      } }
      const hh = h * h;
      for (let i = 0, k = 0; i < n; i++, k += 3) {
        const x = pos[k], y = pos[k + 1], z = pos[k + 2];
        const dx = (x - prev[k]) * drag, dy = (y - prev[k + 1]) * drag, dz = (z - prev[k + 2]) * drag;
        prev[k] = x; prev[k + 1] = y; prev[k + 2] = z;
        pos[k] = x + dx + nrm[k] * P + ext[k] * hh;
        pos[k + 1] = y + dy + nrm[k + 1] * P + (ext[k + 1] + lift[i]) * hh - g;
        pos[k + 2] = z + dz + nrm[k + 2] * P + ext[k + 2] * hh;
      }
      for (let i = 0, k = 0; i < eN; i++, k += 2) {
        const a = E[k] * 3, b = E[k + 1] * 3;
        const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
        const d2 = dx * dx + dy * dy + dz * dz, L = EL[i];
        const f = d2 > 1e-12 ? 0.5 - L / (2 * Math.sqrt(d2)) : 0;
        pos[a] += dx * f; pos[a + 1] += dy * f; pos[a + 2] += dz * f; pos[b] -= dx * f; pos[b + 1] -= dy * f; pos[b + 2] -= dz * f;
      }
      if (s & 1 || sub === 1) for (let i = 0, k = 0; i < bN; i++, k += 2) {
        const a = B[k] * 3, b = B[k + 1] * 3;
        const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, f = (1 - BL[i] / d) * bk;
        pos[a] += dx * f; pos[a + 1] += dy * f; pos[a + 2] += dz * f; pos[b] -= dx * f; pos[b + 1] -= dy * f; pos[b + 2] -= dz * f;
      }
      for (const l of links) {
        const a = l.a * 3, b = l.b * 3, nl = 1 / (Math.hypot(nrm[b], nrm[b + 1], nrm[b + 2]) + 1e-9) * l.off;
        const dx = (pos[b] + nrm[b] * nl - pos[a]) * l.k, dy = (pos[b + 1] + nrm[b + 1] * nl - pos[a + 1]) * l.k, dz = (pos[b + 2] + nrm[b + 2] * nl - pos[a + 2]) * l.k;
        pos[a] += dx * 0.8; pos[a + 1] += dy * 0.8; pos[a + 2] += dz * 0.8; pos[b] -= dx * 0.2; pos[b + 1] -= dy * 0.2; pos[b + 2] -= dz * 0.2;
      }
      for (const p of pins) { const a = p.i * 3; pos[a] += (p.x - pos[a]) * p.k; pos[a + 1] += (p.y - pos[a + 1]) * p.k; pos[a + 2] += (p.z - pos[a + 2]) * p.k; }
      if (this.collide) this.collide(this);
    }
  }

  // Rebuilds the render vertices from the particles.
  skin() {
    const { pos, map, nSkin, vPos, vNor, vCr, tris, idx, comp, E, EL } = this;
    comp.fill(0);
    for (let i = 0, k = 0; i < EL.length; i++, k += 2) {
      const a = E[k] * 3, b = E[k + 1] * 3, ex = pos[a] - pos[b], ey = pos[a + 1] - pos[b + 1], ez = pos[a + 2] - pos[b + 2], d = Math.sqrt(ex * ex + ey * ey + ez * ez);
      const c = Math.max(0, 1 - d / EL[i]); comp[E[k]] += c; comp[E[k + 1]] += c;
    }
    for (let i = 0; i < nSkin; i++) {
      const v = map[i] * 3; vPos[i * 3] = pos[v]; vPos[i * 3 + 1] = pos[v + 1]; vPos[i * 3 + 2] = pos[v + 2];
      vCr[i] = vCr[i] * 0.8 + comp[map[i]] * 0.2;
    }
    vNor.fill(0);
    for (let t = 0; t < tris.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ax = vPos[a], ay = vPos[a + 1], az = vPos[a + 2];
      const ux = vPos[b] - ax, uy = vPos[b + 1] - ay, uz = vPos[b + 2] - az, wx = vPos[c] - ax, wy = vPos[c + 1] - ay, wz = vPos[c + 2] - az;
      let X = uy * wz - uz * wy, Y = uz * wx - ux * wz, Z = ux * wy - uy * wx;
      vNor[a] += X; vNor[a + 1] += Y; vNor[a + 2] += Z; vNor[b] += X; vNor[b + 1] += Y; vNor[b + 2] += Z; vNor[c] += X; vNor[c + 1] += Y; vNor[c + 2] += Z;
    }
    for (let i = 0; i < nSkin * 3; i += 3) { const l = 1 / (Math.sqrt(vNor[i] * vNor[i] + vNor[i + 1] * vNor[i + 1] + vNor[i + 2] * vNor[i + 2]) + 1e-12); vNor[i] *= l; vNor[i + 1] *= l; vNor[i + 2] *= l; }
    const { flange, nrm } = this;
    for (let j = 0; j < flange.length; j++) {
      const v = flange[j][0] * 3, w = flange[j][1], o = (nSkin + j) * 3, l = 1 / (Math.hypot(nrm[v], nrm[v + 1], nrm[v + 2]) + 1e-12);
      const nx = nrm[v] * l, ny = nrm[v + 1] * l, nz = nrm[v + 2] * l;
      vPos[o] = pos[v] + nx * w; vPos[o + 1] = pos[v + 1] + ny * w; vPos[o + 2] = pos[v + 2] + nz * w;
      vNor[o] = nx * 0.2; vNor[o + 1] = 0.3; vNor[o + 2] = 0.9;
    }
  }

  upload() {
    const gl = GLX.gl;
    if (!this.buf) {
      const D = gl.DYNAMIC_DRAW;
      this.buf = [GLX.buffer(this.vPos, D), GLX.buffer(this.vNor, D), GLX.buffer(this.vCr, D), GLX.buffer(this.uv)];
      this.vao = GLX.vao([[0, 3, gl.FLOAT, false, 0, 0, 0, this.buf[0]], [1, 3, gl.FLOAT, false, 0, 0, 0, this.buf[1]],
        [2, 1, gl.FLOAT, false, 0, 0, 0, this.buf[2]], [3, 4, gl.FLOAT, false, 0, 0, 0, this.buf[3]]], this.idx);
      return;
    }
    [this.vPos, this.vNor, this.vCr].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, this.buf[i]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); });
  }

  // Index of the particle closest to a pattern point on a given sheet.
  near(x, y, side = 1, part = 0) {
    let best = -1, bd = 1e9;
    const r = this.ranges[part];
    for (let i = r.v0; i < r.v1; i++) if (this.side[i] === side || side === 0) {
      const d = Math.hypot(this.rest0[i * 2] - x, this.rest0[i * 2 + 1] - y); if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
}
