'use strict';
// The avalanche. A few thousand parcels of snow slide down the real terrain (Voellmy friction: dry rubbing
// plus drag that grows with speed squared), and everything is recorded so time can be wound either way.
// Every parcel remembers which other parcel set it moving. That record is the whole case.
JLT.Slide = (() => {
  const { texture } = JLT.G;
  const Land = JLT.Land;
  const CORE = 4096, DUST = 2048, NP = CORE + DUST, NF = 352, DT = .125, G = 19;
  const [X0, Z0] = Land.RECT, S16 = 16;
  const rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // Smoothed slope of the ground, 8 m apart.
  let gx, gz; const GN = 512, GC = 8;
  function slopes() {
    if (gx) return;
    gx = new Float32Array(GN * GN); gz = new Float32Array(GN * GN);
    const h = new Float32Array(GN * GN);
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) h[j * GN + i] = Land.height(X0 + (i + .5) * GC, Z0 + (j + .5) * GC);
    for (let j = 1; j < GN - 1; j++) for (let i = 1; i < GN - 1; i++) {
      const k = j * GN + i;
      gx[k] = (2 * (h[k + 1] - h[k - 1]) + h[k + 1 + GN] - h[k - 1 + GN] + h[k + 1 - GN] - h[k - 1 - GN]) / (8 * GC);
      gz[k] = (2 * (h[k + GN] - h[k - GN]) + h[k + GN + 1] - h[k - GN + 1] + h[k + GN - 1] - h[k - GN - 1]) / (8 * GC);
    }
  }
  const slopeAt = (f, x, z) => {
    let u = (x - X0) / GC - .5, v = (z - Z0) / GC - .5; u = u < 1 ? 1 : u > GN - 3 ? GN - 3 : u; v = v < 1 ? 1 : v > GN - 3 ? GN - 3 : v;
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * GN + i;
    return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + GN] * (1 - a) + f[k + GN + 1] * a) * b;
  };

  // Where the last flake lands, one spot per case.
  const SEEDS = [[-70, -1165], [105, -1120], [-150, -1035], [30, -985], [150, -1190]];

  // Generator so the work can be spread over frames.
  function* simulate(run) {
    slopes();
    const R = rng(9181 + run * 7717);
    const seedAt = [SEEDS[run % SEEDS.length][0] + Land.trackX(SEEDS[run % SEEDS.length][1]), SEEDS[run % SEEDS.length][1]];
    const x = new Float32Array(NP), z = new Float32Array(NP), vx = new Float32Array(NP), vz = new Float32Array(NP);
    const ox = new Float32Array(NP), oz = new Float32Array(NP);
    const rel = new Float32Array(NP).fill(1e6), stop = new Float32Array(NP).fill(1e6), par = new Int32Array(NP).fill(-1);
    const st = new Uint8Array(NP), slabby = new Uint8Array(NP);
    // Lay the parcels out evenly (R2 sequence): the slab, then the snow waiting below it.
    let n = 0, q1 = R(), q2 = R();
    const next = () => { q1 = (q1 + .7548776662466927) % 1; q2 = (q2 + .5698402909980532) % 1; };
    const NS = 1900;
    const ragged = (a) => .86 + .10 * Math.sin(a * .031 + run) + .05 * Math.sin(a * .083 + run * 2.1);
    while (n < NS) {
      next(); const pz = -1238 + q2 * 345, w = Land.trackW(pz) * 1.02, px = Land.trackX(pz) + (q1 * 2 - 1) * w;
      const top = -1236 + 26 * Math.sin(px * .017 + run) + 14 * Math.sin(px * .051);
      if (pz < top || Math.abs(px - Land.trackX(pz)) > w * ragged(pz)) continue;
      x[n] = px; z[n] = pz; slabby[n] = 1; n++;
    }
    while (n < CORE) {
      next(); const pz = -893 + q2 * 1330, w = Land.trackW(pz) * .80, px = Land.trackX(pz) + (q1 * 2 - 1) * w;
      if (pz > 60 && R() > .42) continue;
      x[n] = px; z[n] = pz; n++;
    }
    for (let i = 0; i < CORE; i++) { ox[i] = x[i]; oz[i] = z[i]; }

    // The crack runs outward from the landing through the weak layer: shortest path over uneven snow.
    let first = 0, bd = 1e9;
    for (let i = 0; i < NS; i++) { const d = (x[i] - seedAt[0]) ** 2 + (z[i] - seedAt[1]) ** 2; if (d < bd) { bd = d; first = i; } }
    const crack = new Float32Array(CORE).fill(1e6); crack[first] = 0;
    const done = new Uint8Array(NS), heap = [[0, first]];
    const weak = new Float32Array(NS); for (let i = 0; i < NS; i++) weak[i] = 1 / (55 + 95 * R() * R());
    while (heap.length) {
      let m = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[m][0]) m = i;
      const [c, a] = heap[m]; heap[m] = heap[heap.length - 1]; heap.pop();
      if (done[a]) continue; done[a] = 1;
      for (let b = 0; b < NS; b++) {
        if (done[b]) continue;
        const dx = x[b] - x[a]; if (dx > 27 || dx < -27) continue; const dz = z[b] - z[a]; if (dz > 27 || dz < -27) continue;
        const d = Math.hypot(dx, dz); if (d > 27) continue;
        const nc = c + d * (weak[a] + weak[b]) * .5 + .012;
        if (nc < crack[b]) { crack[b] = nc; par[b] = a; heap.push([nc, b]); }
      }
    }
    yield .1;
    for (let i = 0; i < NS; i++) rel[i] = crack[i] < 1e5 ? .55 + crack[i] * 1.05 + .25 * R() : 1.5 + R();
    rel[first] = .5;
    const mu = new Float32Array(NP), kd = new Float32Array(NP), host = new Int32Array(NP).fill(-1);
    for (let i = 0; i < CORE; i++) { mu[i] = .055 + .11 * R() + (R() < .25 ? .12 : 0); kd[i] = G * (.000021 + .000055 * R() * R()); }
    const H = new Float32Array(NP), inten = new Float32Array(NP), cap = new Float32Array(NP);
    for (let i = CORE; i < NP; i++) { host[i] = R() < .72 ? (R() * NS) | 0 : (NS + R() * (CORE - NS)) | 0; ox[i] = ox[host[i]]; oz[i] = oz[host[i]]; cap[i] = 40 + 150 * Math.pow(R(), 1.6); kd[i] = 9 + 16 * R(); mu[i] = R(); }

    const data = new Uint16Array(NP * NF * 4), energy = new Float32Array(NF), drift = new Float32Array(NF); let ds = 0, dv = 0;
    const CN = 256, CC = 16, dens = new Float32Array(CN * CN), mvx = new Float32Array(CN * CN), mvz = new Float32Array(CN * CN), dm = new Float32Array(CN * CN);
    const head = new Int32Array(CN * CN), nxt = new Int32Array(CORE);
    const sub = 4, dt = DT / sub; let tHit = 1e6;
    const cellOf = (px, pz) => { const a = (px - X0) / CC | 0, b = (pz - Z0) / CC | 0; return a < 1 || b < 1 || a > CN - 2 || b > CN - 2 ? -1 : b * CN + a; };

    for (let f = 0; f < NF; f++) {
      let en = 0;
      for (let i = 0; i < NP; i++) {
        const o = (f * NP + i) * 4, h = i >= CORE && st[i] === 0 ? host[i] : i;
        data[o] = JLT.clamp((x[h] - X0) * S16, 0, 65535); data[o + 1] = JLT.clamp((z[h] - Z0) * S16, 0, 65535);
        const sp = Math.hypot(vx[h], vz[h]);
        data[o + 2] = JLT.clamp((i < CORE ? Math.min(6, sp * .11) : H[i]) * 256, 0, 65535);
        data[o + 3] = (JLT.clamp((i < CORE ? st[i] === 1 ? 1 : 0 : inten[i]) * 255, 0, 255) << 8) | JLT.clamp(sp * 2, 0, 255);
        if (i < CORE) en += sp * sp;
      }
      energy[f] = en;
      let mw = 0, mv = 0; for (let i = CORE; i < NP; i++) if (inten[i] > .02) { mw += inten[i]; mv += inten[i] * vz[i]; }
      dv += ((mw > 1 ? mv / mw : 0) - dv) * .25; ds += dv * DT; drift[f] = ds;
      for (let s = 0; s < sub; s++) {
        const t = (f + s / sub) * DT;
        if ((s & 1) === 0) {
          dens.fill(0); mvx.fill(0); mvz.fill(0); dm.fill(0); head.fill(-1);
          for (let i = 0; i < CORE; i++) {
            if (st[i] !== 1) continue; const c = cellOf(x[i], z[i]); if (c < 0) continue;
            dens[c]++; mvx[c] += vx[i]; mvz[c] += vz[i]; nxt[i] = head[c]; head[c] = i;
          }
          // Snow at rest wakes when moving snow runs into it, and takes note of who it was.
          for (let i = 0; i < CORE; i++) {
            if (st[i] !== 0) continue;
            if (slabby[i]) { if (t >= rel[i]) st[i] = 1; continue; }
            const c = cellOf(x[i], z[i]); if (c < 0) continue;
            let best = -1, bd2 = 144;
            for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let k = head[c + a * CN + b]; k >= 0; k = nxt[k]) {
              const d = (x[k] - x[i]) ** 2 + (z[k] - z[i]) ** 2; if (d < bd2 && vx[k] * vx[k] + vz[k] * vz[k] > 30) { bd2 = d; best = k; }
            }
            if (best >= 0) { st[i] = 1; rel[i] = t; par[i] = best; vx[i] = vx[best] * .4; vz[i] = vz[best] * .4; }
          }
        }
        for (let i = 0; i < CORE; i++) {
          if (st[i] !== 1) continue;
          const sx = slopeAt(gx, x[i], z[i]), sz = slopeAt(gz, x[i], z[i]), c2 = 1 / (1 + sx * sx + sz * sz);
          let ax = -G * sx * c2, az = -G * sz * c2; const v = Math.hypot(vx[i], vz[i]) + 1e-4, c = cellOf(x[i], z[i]);
          if (c > 0) { ax -= (dens[c + 1] - dens[c - 1]) * .30; az -= (dens[c + CN] - dens[c - CN]) * .30;
            if (dens[c] > 1) { const w = 1 / dens[c]; ax += (mvx[c] * w - vx[i]) * .35; az += (mvz[c] * w - vz[i]) * .35; } }
          const fr = Math.min(G * mu[i] * Math.sqrt(c2) + kd[i] * v * v, v / dt);
          vx[i] += (ax - fr * vx[i] / v) * dt; vz[i] += (az - fr * vz[i] / v) * dt;
          x[i] += vx[i] * dt; z[i] += vz[i] * dt;
          if (t > rel[i] + 2 && vx[i] * vx[i] + vz[i] * vz[i] < 1.1 && sx * sx + sz * sz < .06) { st[i] = 2; stop[i] = t; vx[i] = vz[i] = 0; }
        }
        for (let i = CORE; i < NP; i++) {
          if (st[i] === 0) {
            const h = host[i]; if (st[h] !== 1) continue; const v2 = vx[h] * vx[h] + vz[h] * vz[h];
            if (v2 > kd[i] * kd[i]) { st[i] = 1; rel[i] = t; par[i] = h; x[i] = x[h]; z[i] = z[h]; vx[i] = vx[h]; vz[i] = vz[h]; H[i] = 3; }
            continue;
          }
          const c = cellOf(x[i], z[i]); let v = Math.hypot(vx[i], vz[i]);
          if (c > 0 && dens[c] > 0) { const w = 1.04 / dens[c]; vx[i] += (mvx[c] * w - vx[i]) * 1.5 * dt; vz[i] += (mvz[c] * w - vz[i]) * 1.5 * dt; }
          else { const k = (.13 + .0042 * v) * dt; vx[i] -= vx[i] * k; vz[i] -= vz[i] * k; }
          const sx = slopeAt(gx, x[i], z[i]), sz = slopeAt(gz, x[i], z[i]); vx[i] -= G * sx * .22 * dt; vz[i] -= G * sz * .22 * dt;
          x[i] += (vx[i] + 3 * Math.sin(t * .7 + i)) * dt; z[i] += (vz[i] + 1.5 * Math.cos(t * .6 + i * 1.7)) * dt;
          v = Math.hypot(vx[i], vz[i]);
          H[i] += (cap[i] * Math.min(1.25, .35 + v / 48) - H[i]) * (.10 + v * .0052) * dt;
          const want = Math.min(1, .25 + v / 26);
          inten[i] += (want - inten[i]) * (want > inten[i] ? 1.3 : .115) * dt; if (v < 5) inten[i] *= 1 - .11 * dt;
          if (tHit > 1e5 && z[i] > 585 && Math.abs(x[i]) < 60) tHit = t;
        }
      }
      if ((f & 7) === 7) yield .1 + .8 * f / NF;
    }
    for (let i = 0; i < CORE; i++) if (st[i] === 1) stop[i] = NF * DT - 1;

    // Scar maps, 4 m a texel: what was taken, what was put down, and when.
    const SN = 1024, SC = 4, scar = new Float32Array(SN * SN * 4), ck = new Float32Array(SN * SN * 4);
    for (let i = 0; i < SN * SN; i++) { scar[i * 4] = 1e4; scar[i * 4 + 2] = 1e4; ck[i * 4] = 1e4; ck[i * 4 + 2] = 99; }
    const near = new Float32Array(SN * SN).fill(1e9);
    for (let i = 0; i < CORE; i++) {
      if (st[i] === 0) continue;
      const cx = (ox[i] - X0) / SC, cz = (oz[i] - Z0) / SC, r = slabby[i] ? 3 : 4;
      for (let b = Math.floor(cz - r); b <= cz + r; b++) for (let a = Math.floor(cx - r); a <= cx + r; a++) {
        const k = b * SN + a, d = Math.hypot(a + .5 - cx, b + .5 - cz); if (d > r) continue;
        if (d < near[k]) { near[k] = d; scar[k * 4] = rel[i] + .35; if (slabby[i]) { ck[k * 4] = crack[i]; ck[k * 4 + 1] = 1; } }
        const dep = slabby[i] ? 3.1 : .95 * Math.min(1, 1.6 * (1 - d / r)); if (dep > scar[k * 4 + 1]) scar[k * 4 + 1] = dep;
      }
      const ex = (x[i] - X0) / SC, ez = (z[i] - Z0) / SC, rr = 5;
      for (let b = Math.floor(ez - rr); b <= ez + rr; b++) for (let a = Math.floor(ex - rr); a <= ex + rr; a++) {
        if (a < 0 || b < 0 || a >= SN || b >= SN) continue;
        const k = b * SN + a, d2 = ((a + .5 - ex) ** 2 + (b + .5 - ez) ** 2) / 5; const w = Math.exp(-d2); if (w < .02) continue;
        scar[k * 4 + 3] += w * .62; if (stop[i] - 5 < scar[k * 4 + 2]) scar[k * 4 + 2] = stop[i] - 5;
      }
    }
    for (let i = 0; i < SN * SN; i++) scar[i * 4 + 3] = 4.6 * (1 - Math.exp(-scar[i * 4 + 3] / 4.6));
    // Coarse crack pattern across the slab, plus its outline.
    const blocks = []; for (let i = 0; i < 46; i++) { const k = (R() * NS) | 0; blocks.push([ox[k], oz[k]]); }
    for (let k = 0; k < SN * SN; k++) {
      if (!ck[k * 4 + 1]) continue;
      const px = X0 + (k % SN + .5) * SC, pz = Z0 + ((k / SN | 0) + .5) * SC; let a = 1e9, b = 1e9;
      for (const [bx, bz] of blocks) { const d = Math.hypot(px - bx, pz - bz); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      let e = (b - a) * .5 + 1.3;
      if (!ck[(k - SN) * 4 + 1] || !ck[(k - 1) * 4 + 1] || !ck[(k + 1) * 4 + 1]) e = 0; else if (!ck[(k - 2 * SN) * 4 + 1]) e = Math.min(e, 1.2);
      ck[k * 4 + 2] = e;
    }
    // Ott is where the snow comes to rest.
    const [ax, az] = [JLT.Props.ott[0], JLT.Props.ott[2]]; let pile = 0;
    for (let b = -9; b <= 9; b++) for (let a = -9; a <= 9; a++) {
      const k = (Math.floor((az - Z0) / SC) + b) * SN + Math.floor((ax - X0) / SC) + a, w = Math.exp(-(a * a + b * b) / 26);
      scar[k * 4 + 3] += (3.5 - scar[k * 4 + 3]) * w; scar[k * 4 + 1] *= 1 - w; scar[k * 4 + 2] = Math.min(scar[k * 4 + 2], tHit); if (!a && !b) pile = scar[k * 4 + 3];
    }
    // Carry the times a little past the edges, so only depth fades there and the outlines stay smooth.
    const I0 = Math.floor((-900 - X0) / SC), I1 = Math.ceil((900 - X0) / SC), J0 = Math.floor((-1330 - Z0) / SC), J1 = Math.min(SN - 2, Math.ceil((1330 - Z0) / SC));
    const spread = (a, ch, ring) => { for (let pass = 0; pass < 2; pass++) { const add = [];
      for (let j = J0; j < J1; j++) for (let i = I0; i < I1; i++) { const k = (j * SN + i) * 4 + ch; if (a[k] < 9e3) continue; let m = 1e4; for (const d of [4, -4, SN * 4, -SN * 4, SN * 4 + 4, SN * 4 - 4, 4 - SN * 4, -4 - SN * 4]) m = Math.min(m, a[k + d]); if (m < 9e3) add.push(k, m); }
      for (let q = 0; q < add.length; q += 2) { a[add[q]] = add[q + 1]; if (ring) ring(add[q] - ch, pass); } } };
    spread(scar, 0); spread(scar, 2); spread(ck, 0, (k, pass) => { ck[k + 1] = pass ? 0 : 1; ck[k + 2] = 4 + pass * 4; });
    // Where the bulk of it is, for the sound.
    const mean = new Float32Array(NF * 2); for (let f = 0; f < NF; f++) { let mx = 0, mz = 0, n = 0; for (let i = 0; i < CORE; i += 5) { const o = (f * NP + i) * 4; if (data[o + 3] >> 8) { mx += data[o] / S16 + X0; mz += data[o + 1] / S16 + Z0; n++; } } mean[f * 2] = n ? mx / n : seedAt[0]; mean[f * 2 + 1] = n ? mz / n : seedAt[1]; }
    const front = (t) => { const f = Math.min(NF - 1, Math.max(0, t / DT | 0)), a = mean[f * 2], b = mean[f * 2 + 1]; return [a, Land.height(a, b), b]; };
    yield .97;
    let emax = 0; for (const e of energy) emax = Math.max(emax, e); for (let i = 0; i < NF; i++) energy[i] /= emax;
    const half = (a) => { const o = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) o[i] = JLT.half(a[i]); return o; };
    return {
      run, data, rel, stop, par, crack, energy, drift, pile, front, tHit, first, seedAt, slabby,
      tex: texture(NP, NF, 'rgba16ui', { data }),
      scar: texture(SN, SN, 'rgba16f', { data: half(scar) }),
      crackTex: texture(SN, SN, 'rgba16f', { data: half(ck) }),
    };
  }

  // Parcel position at any time, from the recording. Returns [x, z, height above ground, speed].
  function parcel(S, p, t) {
    const f = JLT.clamp(t / DT, 0, NF - 1.001), i = f | 0, a = f - i, o = (i * NP + p) * 4, q = o + NP * 4, d = S.data;
    return [X0 + (d[o] + (d[q] - d[o]) * a) / S16, Z0 + (d[o + 1] + (d[q + 1] - d[o + 1]) * a) / S16, (d[o + 2] + (d[q + 2] - d[o + 2]) * a) / 256, ((d[o + 3] & 255) * (1 - a) + (d[q + 3] & 255) * a) / 2];
  }
  const curve = (a, t) => { const f = JLT.clamp(t / DT, 0, NF - 1.001), i = f | 0; return a[i] + (a[i + 1] - a[i]) * (f - i); };
  return { curve, simulate, parcel, CORE, DUST, NP, NF, DT, T: (NF - 1) * DT, SEEDS };
})();

JLT.half = (() => {
  const f = new Float32Array(1), u = new Uint32Array(f.buffer);
  return (v) => {
    f[0] = v; const x = u[0], s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 255) - 112; const m = x & 0x7fffff;
    if (e <= 0) return e < -10 ? s : s | ((m | 0x800000) >> (14 - e));
    return e >= 31 ? s | 0x7bff : s | (e << 10) | (m >> 13);
  };
})();
