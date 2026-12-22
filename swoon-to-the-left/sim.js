'use strict';
/* What happens in the glass. Sultanas are heavier than soda; bubbles stick to their wrinkles and lift them;
   at the surface the bubbles burst and they sink again. Nothing here is keyframed. */
const SITES = 44, MAXB = 1500, LIFT = 1080, WN = 80;

const V = {
  rot(q, x, y, z, o) { // rotate by quaternion [x,y,z,w]
    const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
    o[0] = x + w * tx + b * tz - c * ty; o[1] = y + w * ty + c * tx - a * tz; o[2] = z + w * tz + a * ty - b * tx; return o;
  },
  spin(q, w, dt) {
    const [a, b, c, d] = q, h = dt * .5, [x, y, z] = w;
    q[0] += h * (x * d + y * c - z * b); q[1] += h * (y * d + z * a - x * c); q[2] += h * (z * d + x * b - y * a); q[3] += h * (-x * a - y * b - z * c);
    const l = Math.hypot(q[0], q[1], q[2], q[3]); q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l;
  },
};

class Sim {
  constructor(radii, seed = 7) {
    this.radii = radii; this.t = 0; this.events = []; this.raisins = [];
    let s = seed; this.rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    this.bp = new Float32Array(MAXB * 4); this.bs = new Float32Array(MAXB * 3); this.nb = 0; // free bubbles: xyz r / state, life, phase
    this.stir = .10; this.stirWant = 0; this.sugar = 0; this.sugarGoal = 0; this.boost = 0;
    this.sa = [-.46, .09, -.34]; this.sb = [1.13, 4.62, -.60]; // straw axis
    this.beads = Array.from({ length: 7 }, (_, i) => { const a = i * 2.4 + .5, r = .22 + .62 * this.rnd(); return { x: Math.cos(a) * r, z: Math.sin(a) * r, dt: .16 + .22 * this.rnd(), t: this.rnd() }; });
    this.h = new Float32Array(WN * WN); this.hv = new Float32Array(WN * WN); this.hu = new Float32Array(WN * WN); this.surf = new Float32Array(WN * WN * 4);
    this.mask = new Uint8Array(WN * WN); for (let j = 0; j < WN; j++) for (let i = 0; i < WN; i++) this.mask[j * WN + i] = Math.hypot((i + .5) / WN * 2 - 1, (j + .5) / WN * 2 - 1) < .98 ? 1 : 0; // never the outermost row
    this.dirs = Array.from({ length: SITES }, (_, i) => { const y = 1 - 2 * (i + .5) / SITES, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [y, r * Math.cos(a), r * Math.sin(a)]; });
    this.grid = new Uint16Array(GEO.GX * GEO.GY * GEO.GX * 2); this.cnt = new Uint16Array(GEO.GX * GEO.GY * GEO.GX); this.list = new Float32Array(256 * 48 * 4); this.used = 0;
    this.all = new Float32Array((MAXB + SITES * GEO.MAXR) * 4);
  }

  skin(r, d) { // distance from centre to skin along local direction d
    const th = Math.acos(d[0]) / Math.PI, ph = ((Math.atan2(d[2], d[1]) / (2 * Math.PI)) + 1) % 1;
    const a = this.radii[(r.kind * 32 + Math.min(31, th * 32 | 0)) * 64 + Math.min(63, ph * 64 | 0)];
    const g = 1 / Math.hypot(d[0] / 1.02, d[1] / .86, d[2] / .86); return g + (a - g) * r.wr;
  }

  drop(newcomer, x, z) {
    if (this.raisins.length >= GEO.MAXR) return null;
    const R = this.rnd, a = R() * 6.28, i = this.raisins.length, rr = .18 + .3 * R();
    const q = [R() - .5, R() - .5, R() - .5, R() - .5], l = Math.hypot(...q);
    const r = { p: [x ?? Math.cos(a) * rr, GEO.H + 1.0, z ?? Math.sin(a) * rr], v: [0, -.4, 0], q: q.map(k => k / l), o: [R() * 3 - 1.5, R() * 3 - 1.5, R() * 3 - 1.5],
      wr: newcomer ? 0 : 1, kind: i % GEO.VARIANTS, hue: R(), base: (newcomer ? .185 : .172 + .03 * R()), s: .2, id: i, ph: R() * 6.28, mode: 'air', t: 0, linger: 1, sing: 0, load: 0, fresh: newcomer, shows: 0,
      sites: this.dirs.map(d => { const j = d.map(k => k + (R() - .5) * .34), m = Math.hypot(...j); return { d: j.map(k => k / m), r: 0, wait: R() * 3, max: .019 + .029 * R() ** 1.3, g: .0034 + .0030 * R(), k: R(), w: [0, 0, 0] }; }) };
    r.s = r.base * (newcomer ? 1.16 : 1); this.raisins.push(r); return r;
  }

  bubble(x, y, z, r) { if (this.nb >= MAXB) return; const i = this.nb++; this.bp.set([x, y, z, r], i * 4); this.bs.set([0, 0, this.rnd() * 6.28], i * 3); }
  kill(i) { const j = --this.nb; if (i !== j) { this.bp.copyWithin(i * 4, j * 4, j * 4 + 4); this.bs.copyWithin(i * 3, j * 3, j * 3 + 3); } }
  ripple(x, z, amp, rad) {
    const n = WN, ci = (x * .5 + .5) * n, cj = (z * .5 + .5) * n, k = Math.ceil(rad * n);
    for (let j = Math.max(1, cj - k | 0); j <= Math.min(n - 2, cj + k); j++) for (let i = Math.max(1, ci - k | 0); i <= Math.min(n - 2, ci + k); i++) {
      const d2 = ((i - ci) ** 2 + (j - cj) ** 2) / (rad * n * .5) ** 2; if (this.mask[j * n + i]) this.hv[j * n + i] += amp * Math.exp(-d2) * (1 - d2 * .5); }
  }

  /* A click: bubbles at a point, or straight onto a dancer. */
  fizz(p, r, big = 1) {
    if (r) { let k = 0; for (const s of r.sites) if (s.k < r.wr * 1.15 + .12) { s.wait = 0; s.r = Math.min(s.max, Math.max(s.r, .014) + (.012 + .012 * this.rnd()) * big); k++; } if (r.wr < 1) r.wr = Math.min(1, r.wr + .11); this.events.push({ type: 'tickle', r }); }
    for (let i = 0; i < (r ? 26 : 60) * big; i++) { const a = this.rnd() * 6.28, b = Math.sqrt(this.rnd()) * (r ? .24 : .12), x = p[0] + Math.cos(a) * b, z = p[2] + Math.sin(a) * b, m = Math.hypot(x, z), k = m > .94 ? .94 / m : 1; this.bubble(x * k, Math.min(GEO.H - .1, Math.max(.03, p[1] + (this.rnd() - .5) * .2)), z * k, .006 + .02 * this.rnd() ** 2.4); }
    this.events.push({ type: 'fizz', p });
  }

  water(x, y, z, o) { const r2 = x * x + z * z, k = this.stir * Math.max(0, 1 - r2 * r2); o[0] = k * z; o[1] = this.stir * this.stir * .05 * (r2 - .45); o[2] = -k * x; return o; }

  straw(p, rad) { // push a sphere off the straw
    const a = this.sa, b = this.sb, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / (dx * dx + dy * dy + dz * dz); t = Math.max(0, Math.min(1, t));
    const x = p[0] - a[0] - dx * t, y = p[1] - a[1] - dy * t, z = p[2] - a[2] - dz * t, d = Math.hypot(x, y, z) || 1e-4, m = rad + .088; if (d >= m) return null;
    const k = (m - d) / d; return [x * k, y * k, z * k];
  }

  step(dt) {
    this.t += dt; const H = GEO.H, R = this.rnd, w = [0, 0, 0], tp = [0, 0, 0];
    const want = Math.max(.10, this.stirWant); this.stir += (want - this.stir) * dt * (want > this.stir ? 1.1 : .30);
    this.sugar += (this.sugarGoal - this.sugar) * dt * .05; this.boost = Math.max(0, this.boost - dt / 26);
    for (const r of this.raisins) {
      r.t += dt; r.s = r.base * (1.16 - .16 * r.wr);
      if (r.fresh && r.mode !== 'air') r.wr = Math.min(1, r.wr + dt / 150);
      const s = r.s, inW = r.p[1] < H + s * .3, up0 = r.p[1];
      let load = 0; const tq = [0, 0, 0], grow = (r.fresh ? .3 + 1.6 * r.wr : 1) * (1 + 2.4 * this.boost);
      for (const b of r.sites) {
        const live = b.k < r.wr * 1.15 + .02; const L = this.skin(r, b.d) * s;
        if (b.wait > 0) b.wait -= dt * (1 + 2 * this.boost); else if (live && inW && b.r < b.max) b.r += b.g * grow * dt * (r.mode === 'top' ? 0 : r.mode === 'fall' && r.t < 6 ? .35 : 1);
        if (r.mode === 'top' && r.t > r.linger && b.r > .004 && R() < dt * 2.2) { this.bubble(b.w[0], Math.min(b.w[1], H - .02), b.w[2], b.r * .8); b.r = 0; b.wait = 2 + R() * 4; continue; } // the swoon: everything lets go
        V.rot(r.q, b.d[0], b.d[1], b.d[2], w); const e = L + b.r * .62; b.w[0] = r.p[0] + w[0] * e; b.w[1] = r.p[1] + w[1] * e; b.w[2] = r.p[2] + w[2] * e;
        if (b.r > .004) {
          if (b.w[1] > H - .012 && r.mode !== 'air' && R() < dt * 5.5) { this.ripple(b.w[0], b.w[2], .05 + b.r * 2, .06); this.events.push({ type: 'pop', x: b.w[0], z: b.w[2], r: b.r, who: r }); b.r = 0; b.wait = 1.2 + R() * 4.5; continue; }
          const f = LIFT * b.r ** 3 * (b.w[1] > H ? 0 : 1); load += f; tq[0] += f * -w[2] * e; tq[2] += f * w[0] * e;
        }
      }
      if (r.fresh) load *= 1.2; // still a bit lighter than the others
      r.load = load;
      if (!inW) { r.v[1] -= 5.2 * dt; } else {
        if (r.mode === 'air') { r.mode = 'fall'; r.t = 0; this.ripple(r.p[0], r.p[2], -1.5, .20); this.events.push({ type: 'splash', r }); for (let i = 0; i < 34; i++) this.bubble(r.p[0] + (R() - .5) * .3, H - .05 - R() * .35, r.p[2] + (R() - .5) * .3, .006 + .018 * R() ** 2); r.v[1] *= .45; }
        this.water(r.p[0], r.p[1], r.p[2], w); const over = Math.max(0, r.p[1] - (H - s * .42)) / s;
        const leaf = Math.sin(this.t * 1.5 + r.ph) * Math.min(.3, Math.abs(r.v[1]) * .6), a = this.t * .16 + r.ph;
        const g = 1.25, D = 3.3;
        r.v[0] += dt * (leaf * Math.cos(a) + (w[0] * 1.0 - r.v[0]) * D * .8); r.v[2] += dt * (leaf * Math.sin(a) + (w[2] * 1.0 - r.v[2]) * D * .8);
        r.v[1] += dt * (g * (Math.min(load, 2.6) - 1 - over * 9) + (w[1] - r.v[1]) * D);
        const damp = r.mode === 'rest' ? 3.6 : 1.7; for (let k = 0; k < 3; k++) r.o[k] += dt * (tq[k] * 46 - r.o[k] * damp); r.o[1] += dt * (this.stir * .8 + leaf * .8);
        const om = Math.hypot(...r.o); if (om > 5) for (let k = 0; k < 3; k++) r.o[k] *= 5 / om;
      }
      V.spin(r.q, r.o, dt); for (let k = 0; k < 3; k++) r.p[k] += r.v[k] * dt;
      const c = r.s * .84, m = Math.hypot(r.p[0], r.p[2]), lim = .985 - c; if (m > lim) { const nx = r.p[0] / m, nz = r.p[2] / m, vn = r.v[0] * nx + r.v[2] * nz; r.p[0] = nx * lim; r.p[2] = nz * lim; if (vn > 0) { r.v[0] -= nx * vn * 1.25; r.v[2] -= nz * vn * 1.25; } }
      const st = this.straw(r.p, c); if (st) { for (let k = 0; k < 3; k++) { r.p[k] += st[k]; r.v[k] += st[k] * 6; } }
      const floor = c * .9; if (r.p[1] < floor) { r.p[1] = floor; if (r.v[1] < -.12) this.events.push({ type: 'land', r }); r.v[1] = Math.max(0, r.v[1]); r.v[0] *= 1 - 2 * dt; r.v[2] *= 1 - 2 * dt; }
      // what is this one doing? the band listens to these changes
      if (r.mode !== 'air') { const was = r.mode;
        if (r.mode === 'rise' && r.p[1] > H - s * 1.05) { r.mode = 'top'; r.shows++; r.linger = 1.1 + R() * 1.6; }
        else if (r.mode === 'top' && r.p[1] < H - s * 1.5) r.mode = 'fall';
        else if ((r.mode === 'rest' || r.mode === 'fall') && r.v[1] > .09 && r.p[1] > floor + .06 && r.load > 1.02) r.mode = 'rise';
        else if (r.mode === 'rise' && r.v[1] < -.05) r.mode = 'fall';
        else if (r.mode === 'fall' && r.p[1] < floor + .03) r.mode = 'rest';
        if (r.mode !== was) { r.t = 0; this.events.push({ type: r.mode, r, was }); if (r.mode === 'top' && r.fresh) { r.fresh = false; r.wr = Math.max(r.wr, .8); r.finishing = true; this.boost = 1; this.events.push({ type: 'debut', r }); } }
        if (r.finishing) r.wr = Math.min(1, r.wr + dt / 30); }
      const sg = r.mode === 'rise' ? 1 : r.mode === 'top' ? .85 : 0; r.sing += (sg - r.sing) * dt * 1.6;
      if (Math.abs(r.p[1] - H) < s && r.mode === 'top') this.ripple(r.p[0], r.p[2], (r.p[1] - up0) * 5.5, .16);
    }
    for (let i = 0; i < this.raisins.length; i++) for (let j = i + 1; j < this.raisins.length; j++) { const a = this.raisins[i], b = this.raisins[j]; const dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1], dz = b.p[2] - a.p[2], d = Math.hypot(dx, dy, dz) || 1e-4, m = (a.s + b.s) * .86; if (d < m) { const k = (m - d) * .5 / d; const f = .35; a.p[0] -= dx * k * f; a.p[1] -= dy * k * f; a.p[2] -= dz * k * f; b.p[0] += dx * k * f; b.p[1] += dy * k * f; b.p[2] += dz * k * f; const u = .7 * k; a.v[0] -= dx * u; a.v[2] -= dz * u; b.v[0] += dx * u; b.v[2] += dz * u; } }
    // free bubbles
    for (const b of this.beads) { b.t -= dt * (1 + 3 * this.boost); if (b.t < 0) { b.t += b.dt * (.7 + .6 * R()); this.bubble(b.x + (R() - .5) * .012, .02, b.z + (R() - .5) * .012, .0055 + .003 * R()); } }
    if (R() < dt * (7 + 60 * this.boost)) { const a = R() * 6.28, m = Math.sqrt(R()) * .95; this.bubble(Math.cos(a) * m, .02 + R() * .6, Math.sin(a) * m, .004 + .004 * R()); }
    const bp = this.bp, bs = this.bs;
    for (let i = this.nb - 1; i >= 0; i--) {
      const k = i * 4, s = i * 3; let x = bp[k], y = bp[k + 1], z = bp[k + 2], r = bp[k + 3]; bs[s + 1] += dt; this.water(x, y, z, w);
      if (bs[s] === 0) {
        const vy = .20 + 13 * r, a = bs[s + 2] + bs[s + 1] * (9 - r * 90), wb = .05 + r * 3.4; x += dt * (w[0] + Math.cos(a) * wb); z += dt * (w[2] + Math.sin(a) * wb); y += dt * (vy + w[1]); r += dt * .0014;
        tp[0] = x; tp[1] = y; tp[2] = z; const st = this.straw(tp, r); if (st) { x += st[0]; y += Math.max(0, st[1]); z += st[2]; }
        let gone = false;
        for (const q of this.raisins) { const dx = x - q.p[0], dy = y - q.p[1], dz = z - q.p[2], d = Math.hypot(dx, dy, dz), m = q.s * .92 + r; if (d < m) {
            if (q.wr > .25 && R() < .5 * q.wr) { let best = null, bd = 1e9; for (const u of q.sites) { const e = (u.w[0] - x) ** 2 + (u.w[1] - y) ** 2 + (u.w[2] - z) ** 2; if (e < bd) { bd = e; best = u; } } if (best && best.r < best.max) { best.r = Math.min(best.max, Math.cbrt(best.r ** 3 + r ** 3)); best.wait = 0; gone = true; break; } }
            const f = (m - d) / (d || 1e-4); x += dx * f; y += dy * f; z += dz * f; } }
        if (gone) { this.kill(i); continue; }
        if (y > H - r * .6) { y = H - r * .25; bs[s] = 1; bs[s + 1] = 0; bs[s + 2] = .15 + 2.6 * R() ** 2 * (r > .012 ? 1 : .35); }
      } else {
        const m = Math.hypot(x, z) || 1; x += dt * (w[0] + x / m * .05); z += dt * (w[2] + z / m * .05); y = H - r * .25;
        if (bs[s + 1] > bs[s + 2]) { if (r > .009) { this.ripple(x, z, .03 + r * 1.6, .05); this.events.push({ type: 'pop', x, z, r }); } this.kill(i); continue; }
      }
      const m = Math.hypot(x, z), lim = .992 - r; if (m > lim) { x *= lim / m; z *= lim / m; }
      bp[k] = x; bp[k + 1] = y; bp[k + 2] = z; bp[k + 3] = r;
    }
    this.waves(dt);
  }

  waves(dt) { // speed and viscosity stay inside 2*nu + kappa < 1/2, so this cannot blow up
    const n = WN, h = this.h, v = this.hv, u = this.hu, m = this.mask, kap = Math.min(.30, (.95 * n / 2 * dt) ** 2), k = kap / dt, nu = Math.min(.06, dt * 3.2), damp = Math.exp(-dt * 1.5); u.set(v);
    let s = 0, nn = 0; for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const a = j * n + i; if (!m[a]) continue; const q = h[a], w = u[a], l = m[a - 1], r = m[a + 1], t = m[a - n], b = m[a + n];
      v[a] = (w + k * ((l ? h[a - 1] : q) + (r ? h[a + 1] : q) + (t ? h[a - n] : q) + (b ? h[a + n] : q) - 4 * q) + nu * ((l ? u[a - 1] : w) + (r ? u[a + 1] : w) + (t ? u[a - n] : w) + (b ? u[a + n] : w) - 4 * w)) * damp; }
    for (let a = 0; a < n * n; a++) if (m[a]) { h[a] += v[a] * dt; s += h[a]; nn++; } s /= nn; for (let a = 0; a < n * n; a++) if (m[a]) h[a] -= s;
  }

  packSurface() { // height, slope x, slope z, curvature, with a faint standing shimmer on top
    const n = WN, h = this.h, o = this.surf, dx = 2 / n, t = this.t, W = [[11, 5, 1.9], [-7, 13, 2.3], [15, -9, 2.9], [-17, -12, 3.3], [5, 21, 3.7]], A = .0045, K = W.length;
    const T = this.trig || (this.trig = new Float32Array(n * K * 4)); // each wave splits into an x part and a z part
    for (let w = 0; w < K; w++) for (let i = 0; i < n; i++) { const p = (i + .5) * dx - 1, a = W[w][0] * p + W[w][2] * t, b = W[w][1] * p, k = (w * n + i) * 4; T[k] = Math.sin(a); T[k + 1] = Math.cos(a); T[k + 2] = Math.sin(b); T[k + 3] = Math.cos(b); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * n + i, q = h[a], l = h[i ? a - 1 : a], r = h[i < n - 1 ? a + 1 : a], u = h[j ? a - n : a], d = h[j < n - 1 ? a + n : a]; let gx = (r - l) / (2 * dx), gz = (d - u) / (2 * dx), lap = (l + r + u + d - 4 * q) / (dx * dx);
      for (let w = 0; w < K; w++) { const e = (w * n + i) * 4, f = (w * n + j) * 4, kx = W[w][0], kz = W[w][1], s = (T[e] * T[f + 3] + T[e + 1] * T[f + 2]) * A, c = (T[e + 1] * T[f + 3] - T[e] * T[f + 2]) * A; gx += c * kx; gz += c * kz; lap -= s * (kx * kx + kz * kz); }
      const k = a * 4; o[k] = q; o[k + 1] = gx; o[k + 2] = gz; o[k + 3] = lap; }
    return o;
  }

  packBubbles() { // counting sort of every bubble into the cells it touches
    const { GX, GY } = GEO, A = this.all, cnt = this.cnt, g = this.grid, L = this.list; let n = 0;
    for (const r of this.raisins) for (const b of r.sites) if (b.r > .0035) { A[n * 4] = b.w[0]; A[n * 4 + 1] = b.w[1]; A[n * 4 + 2] = b.w[2]; A[n * 4 + 3] = b.r; n++; }
    A.set(this.bp.subarray(0, this.nb * 4), n * 4); n += this.nb; cnt.fill(0);
    const range = (i, f) => { const x = A[i * 4], y = A[i * 4 + 1], z = A[i * 4 + 2], r = A[i * 4 + 3] + .004; const x0 = Math.max(0, (x - r + 1) * 10 | 0), x1 = Math.min(GX - 1, (x + r + 1) * 10 | 0), y0 = Math.max(0, (y - r) * 10 | 0), y1 = Math.min(GY - 1, (y + r) * 10 | 0), z0 = Math.max(0, (z - r + 1) * 10 | 0), z1 = Math.min(GX - 1, (z + r + 1) * 10 | 0); for (let c = y0; c <= y1; c++) for (let b = z0; b <= z1; b++) for (let a = x0; a <= x1; a++) f((c * GX + b) * GX + a); };
    for (let i = 0; i < n; i++) range(i, c => cnt[c]++);
    let s = 0; const cap = L.length / 4; for (let c = 0; c < cnt.length; c++) { const k = Math.min(cnt[c], cap - s, 24); g[c * 2] = s; g[c * 2 + 1] = 0; cnt[c] = k; s += k; }
    for (let i = 0; i < n; i++) range(i, c => { if (g[c * 2 + 1] < cnt[c]) { L.set(A.subarray(i * 4, i * 4 + 4), (g[c * 2] + g[c * 2 + 1]++) * 4); } });
    this.used = s; return n;
  }
}
