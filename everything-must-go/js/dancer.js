'use strict';
/*
 * The dancer: an open nylon tube with two sleeves, simulated as cloth around a column of moving air.
 *
 * Cloth is XPBD with many small substeps. The air is a 1D network along each tube: a fan pushes at the
 * bottom, every ring passes air upward in proportion to how open it is, and the top and the cuffs vent it.
 * A fold closes its ring, pressure builds under it, the fold is thrown upward. Nothing is keyframed.
 */
class Dancer {
  constructor() {
    this.NR = 62; this.NS = 18; this.H = 6.5; this.R = 0.43;
    this.AR = 24; this.AS = 10; this.AL = 2.35; this.RA = 0.155;
    this.armRing = 41;
    this.HAIR = 9; this.HN = 9; this.HL = 0.95;
    this.FING = 5; this.FN = 6; this.FL = 0.42;
    this.baseY = 0.66;
    this.rho = 0.13; this.PM = 210; this.jet = 9; this.cap = 0.62; this.vent = 1.1;

    const nb = this.NR * this.NS, na = this.AR * this.AS;
    this.offArm = [nb, nb + na];
    this.offHair = nb + 2 * na;
    this.offFing = [this.offHair + this.HAIR * this.HN, this.offHair + this.HAIR * this.HN + this.FING * this.FN];
    this.N = this.offFing[1] + this.FING * this.FN;
    const N = this.N;
    this.x = new Float64Array(N * 3); this.o = new Float64Array(N * 3); this.v = new Float64Array(N * 3);
    this.w = new Float64Array(N).fill(1);
    this.n = new Float64Array(N * 3);
    this.t = 0; this.seed = 1234567;
    this.wind = [0, 0, 0]; this.power = 0; this.gravity = 9.81; this.dragMul = 1; this.beat = 0;
    this.p = new Float64Array(this.NR); this.q = new Float64Array(this.NR + 1);
    this.pa = [new Float64Array(this.AR), new Float64Array(this.AR)];
    this.area = new Float64Array(this.NR).fill(1); this.areaA = [new Float64Array(this.AR).fill(1), new Float64Array(this.AR).fill(1)];
    this.c = new Float64Array(this.NR * 3); this.ca = [new Float64Array(this.AR * 3), new Float64Array(this.AR * 3)];
    this.motion = 0;
    this.build();
  }

  rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }

  build() {
    const { NR, NS, AR, AS, H, R, AL, RA, x } = this;
    const hb = H / (NR - 1), ha = AL / (AR - 1);
    this.hb = hb; this.ha = ha;
    const put = (i, a, b, c) => { x[i * 3] = a; x[i * 3 + 1] = b; x[i * 3 + 2] = c; };
    for (let r = 0; r < NR; r++) for (let s = 0; s < NS; s++) {
      const th = s / NS * Math.PI * 2 + Math.PI;  // s=0 is the back seam, the middle of the net faces the camera
      const rad = this.bodyRadius(r / (NR - 1));
      put(r * NS + s, Math.sin(th) * rad, this.baseY + r * hb, Math.cos(th) * rad);
    }
    for (let a = 0; a < 2; a++) {
      const sgn = a ? 1 : -1, yc = this.baseY + this.armRing * hb;
      for (let r = 0; r < AR; r++) for (let s = 0; s < AS; s++) {
        const th = s / AS * Math.PI * 2;
        put(this.offArm[a] + r * AS + s, sgn * (Math.sqrt(R * R - (Math.cos(th) * RA) ** 2) + r * ha), yc + Math.sin(th) * RA * sgn, Math.cos(th) * RA);
      }
    }
    for (let k = 0; k < this.HAIR; k++) {
      const b = (NR - 1) * NS + k * 2;
      for (let j = 0; j < this.HN; j++) put(this.offHair + k * this.HN + j, x[b * 3], x[b * 3 + 1] + j * this.HL / (this.HN - 1), x[b * 3 + 2]);
    }
    for (let a = 0; a < 2; a++) for (let k = 0; k < this.FING; k++) {
      const b = this.offArm[a] + (AR - 1) * AS + k * 2, sgn = a ? 1 : -1;
      for (let j = 0; j < this.FN; j++) put(this.offFing[a] + k * this.FN + j, x[b * 3] + sgn * j * this.FL / (this.FN - 1), x[b * 3 + 1], x[b * 3 + 2]);
    }
    // constraints
    const C = [];
    const d = (i, j) => Math.hypot(x[i * 3] - x[j * 3], x[i * 3 + 1] - x[j * 3 + 1], x[i * 3 + 2] - x[j * 3 + 2]);
    const add = (i, j, soft, squash, bend) => C.push([i, j, d(i, j), soft, squash, bend]);
    const tube = (off, nr, ns, sh) => {
      for (let r = 0; r < nr; r++) for (let s = 0; s < ns; s++) {
        const i = off + r * ns + s, s1 = off + r * ns + (s + 1) % ns;
        add(i, s1, 0, 0.25);
        if (r < nr - 1) {
          add(i, i + ns, 0, 0.22);
          add(i, s1 + ns, sh, 0.12); add(s1, i + ns, sh, 0.12);
        }
        if (r < nr - 2) add(i, i + 2 * ns, 4e-5, 0.10, 1);
        add(i, off + r * ns + (s + 2) % ns, 4e-5, 0.10, 1);
      }
    };
    tube(0, NR, NS, 2e-6);
    tube(this.offArm[0], AR, AS, 2e-6); tube(this.offArm[1], AR, AS, 2e-6);
    for (let k = 0; k < this.HAIR; k++) for (let j = 1; j < this.HN; j++) {
      const i = this.offHair + k * this.HN + j;
      add(i - 1, i, 0, 0.5); if (j > 1) add(i - 2, i, 1e-4, 0.15, 1);
    }
    for (let a = 0; a < 2; a++) for (let k = 0; k < this.FING; k++) for (let j = 1; j < this.FN; j++) {
      const i = this.offFing[a] + k * this.FN + j;
      add(i - 1, i, 0, 0.5); if (j > 1) add(i - 2, i, 1e-4, 0.15, 1);
    }
    C.sort((p, q) => (p[5] || 0) - (q[5] || 0));        // bend links last: they run on every third substep
    const nC = C.length;
    this.nMain = C.filter(c => !c[5]).length;
    this.ci = new Int32Array(nC); this.cj = new Int32Array(nC); this.cl = new Float64Array(nC); this.cs = new Float64Array(nC); this.cq = new Float64Array(nC);
    C.forEach((c, k) => { this.ci[k] = c[0] * 3; this.cj[k] = c[1] * 3; this.cl[k] = c[2]; this.cs[k] = c[3]; this.cq[k] = c[4]; });
    // sleeves: every cuff-root vertex is sewn to a bilinear point on the body
    this.sew = [];
    for (let a = 0; a < 2; a++) for (let s = 0; s < AS; s++) {
      const i = this.offArm[a] + s;
      const th = Math.atan2(x[i * 3], x[i * 3 + 2]); const fs = ((th / (2 * Math.PI) + .5) % 1) * NS, fr = (x[i * 3 + 1] - this.baseY) / hb;
      const s0 = Math.floor(fs), r0 = Math.floor(fr), u = fs - s0, v = fr - r0;
      const id = (r, q) => r * NS + (q % NS);
      this.sew.push([i, id(r0, s0), id(r0, s0 + 1), id(r0 + 1, s0), id(r0 + 1, s0 + 1), (1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v]);
    }
    for (let s = 0; s < NS; s++) this.w[s] = 0;
    for (let k = 0; k < this.HAIR; k++) this.w[this.offHair + k * this.HN] = 0;
    for (let a = 0; a < 2; a++) for (let k = 0; k < this.FING; k++) this.w[this.offFing[a] + k * this.FN] = 0;
    this.cw = new Float64Array(nC * 2);
    for (let k = 0; k < nC; k++) { this.cw[k * 2] = this.w[this.ci[k] / 3]; this.cw[k * 2 + 1] = this.w[this.cj[k] / 3] || (this.w[this.ci[k] / 3] ? 0 : 1e-9); }
    this.rest = new Float64Array(x);
    this.o.set(x);
  }

  bodyRadius(v) { return this.R * (1 - 0.10 * v); }

  /* Drop the tube onto the ground: used for the first frame, before anyone holds the button. */
  settle(seconds) {
    for (let i = 0; i < this.N; i++) { this.v[i * 3] += (this.rnd() - 0.5) * 2 - 1.6; this.v[i * 3 + 2] += (this.rnd() - 0.5) * 2 + 0.8; }
    const pw = this.power; this.power = 0;
    for (let k = 0; k < seconds * 60; k++) this.step(1 / 60);
    this.power = pw;
  }

  normals(off, nr, ns) {
    const { x, n } = this;
    for (let r = 0; r < nr; r++) {
      const ru = r < nr - 1 ? r + 1 : r, rd = r > 0 ? r - 1 : r, f = ru - rd === 2 ? 0.25 : 0.5;
      for (let s = 0; s < ns; s++) {
        const a = (off + r * ns + (s + 1) % ns) * 3, b = (off + r * ns + (s + ns - 1) % ns) * 3, c = (off + ru * ns + s) * 3, d = (off + rd * ns + s) * 3;
        const ax = x[a] - x[b], ay = x[a + 1] - x[b + 1], az = x[a + 2] - x[b + 2];
        const bx = x[c] - x[d], by = x[c + 1] - x[d + 1], bz = x[c + 2] - x[d + 2];
        const i = (off + r * ns + s) * 3;
        n[i] = (ay * bz - az * by) * f; n[i + 1] = (az * bx - ax * bz) * f; n[i + 2] = (ax * by - ay * bx) * f;
      }
    }
  }

  /* Ring centres and openness (vector area against the round section). */
  rings(off, nr, ns, R0, c, area, tapered) {
    const x = this.x;
    const poly = 0.5 * ns * Math.sin(2 * Math.PI / ns);
    for (let r = 0; r < nr; r++) {
      let cx = 0, cy = 0, cz = 0;
      for (let s = 0; s < ns; s++) { const i = (off + r * ns + s) * 3; cx += x[i]; cy += x[i + 1]; cz += x[i + 2]; }
      cx /= ns; cy /= ns; cz /= ns;
      let vx = 0, vy = 0, vz = 0;
      for (let s = 0; s < ns; s++) {
        const i = (off + r * ns + s) * 3, j = (off + r * ns + (s + 1) % ns) * 3;
        const ax = x[i] - cx, ay = x[i + 1] - cy, az = x[i + 2] - cz, bx = x[j] - cx, by = x[j + 1] - cy, bz = x[j + 2] - cz;
        vx += ay * bz - az * by; vy += az * bx - ax * bz; vz += ax * by - ay * bx;
      }
      const rad = tapered ? this.bodyRadius(r / (nr - 1)) : R0;
      c[r * 3] = cx; c[r * 3 + 1] = cy; c[r * 3 + 2] = cz;
      area[r] = 0.5 * Math.hypot(vx, vy, vz) / (poly * rad * rad);
    }
  }

  air(dt) {
    const { NR, AR } = this;
    this.rings(0, NR, this.NS, this.R, this.c, this.area, true);
    for (let a = 0; a < 2; a++) this.rings(this.offArm[a], AR, this.AS, this.RA, this.ca[a], this.areaA[a], false);
    const P = Math.max(0, this.power * (1 + 0.16 * this.beat + 0.10 * Math.sin(this.t * 5.3) + 0.08 * Math.sin(this.t * 11.7 + 1)));
    this.solveAir(this.p, this.area, this.c, NR, dt, P, 6, 260, this.vent, 0.0011, 0.0035, -1, null);
    for (let a = 0; a < 2; a++) this.solveAir(this.pa[a], this.areaA[a], this.ca[a], AR, dt, this.p[this.armRing], 3.2, 60, 0.42, 0.00035, 0.002, a, this.c);
  }

  /* Implicit tridiagonal solve for ring pressures (1 = fan stall pressure). */
  solveAir(p, area, c, n, dt, src, gs, g0, gv, cap, leak, arm) {
    const A = this._A || (this._A = new Float64Array(100)), B = this._B || (this._B = new Float64Array(100)), D = this._D || (this._D = new Float64Array(100));
    const cond = k => {
      const a = Math.min(area[k], area[k + 1], 1);
      const k0 = Math.max(0, k - 2) * 3, k1 = k * 3, k2 = (k + 1) * 3, k3 = Math.min(n - 1, k + 3) * 3;
      const ux = c[k1] - c[k0], uy = c[k1 + 1] - c[k0 + 1], uz = c[k1 + 2] - c[k0 + 2], vx = c[k3] - c[k2], vy = c[k3 + 1] - c[k2 + 1], vz = c[k3 + 2] - c[k2 + 2];
      const l = Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz);
      const bend = l > 1e-9 ? Math.min(1, Math.max(0.03, ((ux * vx + uy * vy + uz * vz) / l + 0.15) / 0.95)) : 1;
      return g0 * (0.0015 + a * a * a * bend);
    };
    let gPrev = gs;
    const C = cap / dt;
    for (let i = 0; i < n; i++) {
      const g = i < n - 1 ? cond(i) : gv * (0.12 + 0.88 * Math.min(1, area[i]));
      const up = i < n - 1 ? g : 0;
      const diag = C + gPrev + g + leak, rhs = C * p[i] + (i === 0 ? gs * src : 0);
      const m = i ? A[i - 1] : 0;                      // A holds g between i-1 and i
      const den = diag - (i ? m * B[i - 1] : 0);
      B[i] = up / den; D[i] = (rhs + (i ? m * D[i - 1] : 0)) / den;
      A[i] = up; gPrev = g;
    }
    p[n - 1] = D[n - 1];
    for (let i = n - 2; i >= 0; i--) p[i] = D[i] + B[i] * p[i + 1];
    if (arm < 0) {                                      // mean air speed for the jet terms
      const q = this.q;
      for (let i = 0; i < n - 1; i++) q[i] = A[i] * (p[i] - p[i + 1]);
      q[n - 1] = gv * p[n - 1];
    }
  }

  forces(dt) {
    const { x, v, n, NR, NS, AR, AS, w, rho } = this;
    this.normals(0, NR, NS); this.normals(this.offArm[0], AR, AS); this.normals(this.offArm[1], AR, AS);
    const g = this.gravity * dt, PM = this.PM;
    const [wx0, wy0, wz0] = this.wind;
    const cellB = this.hb * (2 * Math.PI * this.R / NS) * rho, cellA = this.ha * (2 * Math.PI * this.RA / AS) * rho;
    const dragK = 0.62 / rho * this.dragMul;
    const T = this.t;
    const tube = (off, nr, ns, p, m) => {
      for (let r = 0; r < nr; r++) {
        const pr = p[r] * PM * dt / m;
        for (let s = 0; s < ns; s++) {
          const k = off + r * ns + s, i = k * 3;
          if (!w[k]) continue;
          const nx = n[i], ny = n[i + 1], nz = n[i + 2];
          v[i] += nx * pr; v[i + 1] += ny * pr - g; v[i + 2] += nz * pr;
          // quadratic drag along the normal, clamped so it never overshoots
          const al = Math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-12;
          const h = 0.25 + 0.13 * x[i + 1];
          const gu = 1 + 0.45 * Math.sin(T * 1.7 + x[i + 1] * 0.9) + 0.3 * Math.sin(T * 4.1 - x[i + 1] * 1.6 + x[i]);
          const rx = wx0 * h * gu - v[i], ry = wy0 - v[i + 1], rz = wz0 * h * gu - v[i + 2];
          const vn = (rx * nx + ry * ny + rz * nz) / al;
          let f = dragK * Math.abs(vn) * dt; if (f > 0.5) f = 0.5;
          const j = f * vn / al;
          v[i] += nx * j; v[i + 1] += ny * j; v[i + 2] += nz * j;
          const tf = 0.18 * dt * this.dragMul; v[i] += rx * tf; v[i + 1] += ry * tf; v[i + 2] += rz * tf;
        }
      }
    };
    tube(0, NR, NS, this.p, cellB);
    tube(this.offArm[0], AR, AS, this.pa[0], cellA); tube(this.offArm[1], AR, AS, this.pa[1], cellA);

    // air turning a corner pushes the wall outward (garden-hose term); the narrowed top carries axial load
    const c = this.c, q = this.q, tmp = this._t || (this._t = new Float64Array(NR * 3));
    for (let r = 0; r < NR; r++) {
      const a = Math.max(0, r - 1) * 3, b = Math.min(NR - 1, r + 1) * 3;
      const tx = c[b] - c[a], ty = c[b + 1] - c[a + 1], tz = c[b + 2] - c[a + 2], l = Math.hypot(tx, ty, tz) + 1e-9;
      tmp[r * 3] = tx / l; tmp[r * 3 + 1] = ty / l; tmp[r * 3 + 2] = tz / l;
    }
    const jet = this.jet * Math.min(1, this.power) * dt / (NS * cellB);
    for (let r = 2; r < NR - 1; r++) {
      const qq = Math.min(1.2, Math.max(0, q[r])), f = -jet * qq * qq * 0.5;
      const dx = (tmp[r * 3 + 3] - tmp[r * 3 - 3]) * f, dy = (tmp[r * 3 + 4] - tmp[r * 3 - 2]) * f, dz = (tmp[r * 3 + 5] - tmp[r * 3 - 1]) * f;
      for (let s = 0; s < NS; s++) { const i = (r * NS + s) * 3; v[i] += dx; v[i + 1] += dy; v[i + 2] += dz; }
    }
    const top = NR - 1, capF = this.p[top] * PM * this.cap * Math.PI * this.R * this.R * Math.min(1, this.area[top]) * dt / (NS * cellB * 3);
    for (let r = NR - 3; r < NR; r++) for (let s = 0; s < NS; s++) { const i = (r * NS + s) * 3; v[i] += tmp[top * 3] * capF; v[i + 1] += tmp[top * 3 + 1] * capF; v[i + 2] += tmp[top * 3 + 2] * capF; }
    for (let a = 0; a < 2; a++) {
      const ca = this.ca[a], e = (AR - 1) * 3, e2 = (AR - 4) * 3;
      let tx = ca[e] - ca[e2], ty = ca[e + 1] - ca[e2 + 1], tz = ca[e + 2] - ca[e2 + 2]; const l = Math.hypot(tx, ty, tz) + 1e-9;
      const f = this.pa[a][AR - 1] * PM * 0.75 * Math.PI * this.RA * this.RA * Math.min(1, this.areaA[a][AR - 1]) * dt / (AS * cellA * 2) / l;
      for (let r = AR - 2; r < AR; r++) for (let s = 0; s < AS; s++) { const i = (this.offArm[a] + r * AS + s) * 3; v[i] += tx * f; v[i + 1] += ty * f; v[i + 2] += tz * f; }
      this._tip = this._tip || [[0, 0, 0], [0, 0, 0]]; this._tip[a][0] = tx / l; this._tip[a][1] = ty / l; this._tip[a][2] = tz / l;
    }
    // ribbons ride the venting air
    const ribbon = (off, cnt, nn, ax, ay, az, speed, seed) => {
      for (let k = 0; k < cnt; k++) for (let j = 1; j < nn; j++) {
        const i = (off + k * nn + j) * 3, fall = 1 / (1 + j * 0.10);
        const fl = Math.sin(T * (13 + k * 1.3) + j * 0.9 + k * 2.1 + seed), fl2 = Math.cos(T * (11 + k * 0.9) + j * 1.1 + k + seed);
        const sp = speed * fall;
        const tx = ax * sp + wx0 * 0.8 + fl * sp * 0.33, ty = ay * sp + wy0, tz = az * sp + wz0 * 0.8 + fl2 * sp * 0.33;
        const k2 = Math.min(0.4, 9 * dt * (0.5 + 0.5 * this.dragMul));
        v[i] += (tx - v[i]) * k2; v[i + 1] += (ty - v[i + 1]) * k2 - g; v[i + 2] += (tz - v[i + 2]) * k2;
      }
    };
    ribbon(this.offHair, this.HAIR, this.HN, tmp[top * 3], tmp[top * 3 + 1], tmp[top * 3 + 2], 7.5 * Math.max(0, Math.min(1, this.p[top] * 1.8)), 0);
    for (let a = 0; a < 2; a++) ribbon(this.offFing[a], this.FING, this.FN, this._tip[a][0], this._tip[a][1], this._tip[a][2], 6 * Math.max(0, Math.min(1, this.pa[a][AR - 1] * 2)), a * 5 + 3);
  }

  solve(dt, flip, bend) {
    const { x, ci, cj, cl, cs, cq, cw } = this, n = bend ? ci.length : this.nMain, idt2 = 1 / (dt * dt * 340);
    for (let q = 0; q < n; q++) {
      const k = flip ? n - 1 - q : q, i = ci[k], j = cj[k];
      const dx = x[i] - x[j], dy = x[i + 1] - x[j + 1], dz = x[i + 2] - x[j + 2];
      const wi = cw[k * 2], wj = cw[k * 2 + 1];
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, r = cl[k];
      const f = (r - l) * (l < r ? cq[k] : 1) / (l * (wi + wj + cs[k] * idt2)); // pulls hard, pushes weakly: cloth can wrinkle
      const a = wi * f, b = wj * f;
      x[i] += dx * a; x[i + 1] += dy * a; x[i + 2] += dz * a;
      x[j] -= dx * b; x[j + 1] -= dy * b; x[j + 2] -= dz * b;
    }
    for (const s of this.sew) {
      const i = s[0] * 3;
      for (let k = 0; k < 3; k++) {
        const b = x[s[1] * 3 + k] * s[5] + x[s[2] * 3 + k] * s[6] + x[s[3] * 3 + k] * s[7] + x[s[4] * 3 + k] * s[8];
        const d = x[i + k] - b;
        x[i + k] = b + d * 0.12;
        for (let m = 0; m < 4; m++) x[s[1 + m] * 3 + k] += d * 0.12 * s[5 + m];
      }
    }
    // hair and fingers start on their hems
    const { NR, NS, AR, AS } = this;
    for (let k = 0; k < this.HAIR; k++) { const a = (this.offHair + k * this.HN) * 3, b = ((NR - 1) * NS + k * 2) * 3; x[a] = x[b]; x[a + 1] = x[b + 1]; x[a + 2] = x[b + 2]; }
    for (let a = 0; a < 2; a++) for (let k = 0; k < this.FING; k++) { const i = (this.offFing[a] + k * this.FN) * 3, b = (this.offArm[a] + (AR - 1) * AS + k * 2) * 3; x[i] = x[b]; x[i + 1] = x[b + 1]; x[i + 2] = x[b + 2]; }
  }

  collide() {
    const { x, o, N, w } = this;
    const by = this.baseY, br = 0.47;
    for (let k = 0; k < N; k++) {
      if (!w[k]) continue;
      const i = k * 3, y = x[i + 1], fl = 0.012 + (k % 7) * 0.004;
      if (y < fl) {
        x[i + 1] = fl;
        x[i] += (o[i] - x[i]) * 0.55; x[i + 2] += (o[i + 2] - x[i + 2]) * 0.55;
      }
      if (y < by - 0.01) {                              // blower housing
        const r2 = x[i] * x[i] + x[i + 2] * x[i + 2];
        if (r2 < br * br) {
          const r = Math.sqrt(r2) + 1e-9;
          if (by - y < br - r) x[i + 1] = by; else { const f = br / r; x[i] *= f; x[i + 2] *= f; }
          x[i] += (o[i] - x[i]) * 0.3; x[i + 2] += (o[i + 2] - x[i + 2]) * 0.3;
        }
      }
    }
  }

  /* Coarse self-contact: ring centres keep a flattened tube's thickness apart; sleeves stay off the body. */
  contact() {
    const { NR, NS, AR, AS, x, c, area } = this;
    const push = (i0, n0, i1, n1, dx, dy, dz, f0, f1) => {
      for (let s = 0; s < n0; s++) { const i = (i0 + s) * 3; x[i] += dx * f0; x[i + 1] += dy * f0; x[i + 2] += dz * f0; }
      for (let s = 0; s < n1; s++) { const i = (i1 + s) * 3; x[i] -= dx * f1; x[i + 1] -= dy * f1; x[i + 2] -= dz * f1; }
    };
    for (let i = 3; i < NR; i += 2) for (let j = i + 7; j < NR; j += 2) {
      const dx = c[i * 3] - c[j * 3], dy = c[i * 3 + 1] - c[j * 3 + 1], dz = c[i * 3 + 2] - c[j * 3 + 2];
      const m = 0.16 + 0.55 * this.R * (Math.min(1, area[i]) + Math.min(1, area[j])), d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < m * m) { const d = Math.sqrt(d2) + 1e-6, f = (m - d) / d * 0.06; push(i * NS, NS, j * NS, NS, dx * f, dy * f, dz * f, 0.5, 0.5); }
    }
    for (let a = 0; a < 2; a++) {
      const ca = this.ca[a];
      for (let i = 5; i < AR; i += 2) for (let j = 4; j < NR; j += 3) {
        if (Math.abs(j - this.armRing) < 5 && i < 7) continue;
        const dx = ca[i * 3] - c[j * 3], dy = ca[i * 3 + 1] - c[j * 3 + 1], dz = ca[i * 3 + 2] - c[j * 3 + 2];
        const m = 0.05 + this.RA * Math.min(1, this.areaA[a][i]) + this.R * Math.min(1, area[j]), d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < m * m) { const d = Math.sqrt(d2) + 1e-6, f = (m - d) / d * 0.2; push(this.offArm[a] + i * AS, AS, j * NS, NS, dx * f, dy * f, dz * f, 0.85, 0.1); }
      }
    }
  }

  step(dt) {
    const SUB = Math.max(3, Math.round(dt * 540)), h = dt / SUB, { x, o, v, N, w } = this;
    let mo = 0;
    for (let s = 0; s < SUB; s++) {
      this.t += h;
      this.air(h);
      this.forces(h);
      const damp = 1 - 0.35 * h, vmax = 26;
      for (let k = 0; k < N; k++) {
        const i = k * 3;
        o[i] = x[i]; o[i + 1] = x[i + 1]; o[i + 2] = x[i + 2];
        if (!w[k]) continue;
        const sp = Math.sqrt(v[i] * v[i] + v[i + 1] * v[i + 1] + v[i + 2] * v[i + 2]), f = damp * (sp > vmax ? vmax / sp : 1);
        x[i] += v[i] * f * h; x[i + 1] += v[i + 1] * f * h; x[i + 2] += v[i + 2] * f * h;
      }
      this.solve(h, s & 1, s % 3 === 1);
      if (s % 3 === 0) this.contact();
      this.collide();
      const ih = 1 / h;
      for (let i = 0; i < N * 3; i++) v[i] = (x[i] - o[i]) * ih;
    }
    // internal friction: neighbours around a ring share a little velocity, which kills mesh-scale buzz
    const { NR, NS } = this;
    for (let r = 1; r < NR; r++) {
      let ax = 0, ay = 0, az = 0;
      for (let s = 0; s < NS; s++) { const i = (r * NS + s) * 3; ax += v[i]; ay += v[i + 1]; az += v[i + 2]; }
      ax /= NS; ay /= NS; az /= NS; mo += Math.hypot(ax, ay, az);
      for (let s = 0; s < NS; s++) { const i = (r * NS + s) * 3; v[i] += (ax - v[i]) * 0.10; v[i + 1] += (ay - v[i + 1]) * 0.10; v[i + 2] += (az - v[i + 2]) * 0.10; }
    }
    this.motion += (mo / NR - this.motion) * 0.2;
    if (!Number.isFinite(x[(NR - 1) * NS * 3])) { x.set(this.rest); o.set(x); v.fill(0); this.p.fill(0); }
  }

  get topY() { return this.c[(this.NR - 1) * 3 + 1]; }
}
if (typeof module !== 'undefined') module.exports = Dancer;
