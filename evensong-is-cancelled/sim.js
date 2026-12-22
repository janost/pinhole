// The walk itself: building, verger, congregation, gulls, spray, light. No rendering in here.
(() => {
  const { V, M, clamp, mix, smooth, ease, damp, noise1, dims: D } = EV;
  EV.NFISH = 1500; EV.NGULL = 46; EV.NPART = 3000;
  EV.BAR = 5; // seconds per gait cycle and per bar of music
  const TAU = Math.PI * 2, SWING = 0.27, SHORE = 146, REST = { x: 0, z: -62 }, END = { x: 0, z: 440 };

  EV.groundH = (x, z) => {
    const t = clamp((z - 150) / 270), s = t * t * (3 - 2 * t);
    return -62 * s - 0.002 * (clamp(z, -250, 420) - 150) + (Math.sin(x * 0.031 + z * 0.02) * 1.2 + Math.sin(x * 0.07 - z * 0.05) * 0.5) * s;
  };
  const gh = EV.groundH;

  // Afternoon to night. Linear RGB, hand-mixed.
  const KEYS = [
    { d: 0.00, el: 25, zen: [.22, .35, .52], mid: [.47, .56, .63], horS: [1.08, .95, .78], horA: [.60, .65, .69], sunC: [2.7, 2.25, 1.72], cloudL: [1.32, 1.22, 1.08], cloudD: [.56, .60, .66], gnd: [.44, .40, .34], water: [.022, .105, .178], cloud: [.57, .55, 0], disc: 0, exp: .84, sat: 1.18, tint: [1, 1, 1], lamp: .55, beam: .35 },
    { d: 0.30, el: 12, zen: [.22, .35, .53], mid: [.54, .56, .56], horS: [1.65, 1.10, .62], horA: [.60, .56, .58], sunC: [3.0, 1.95, 1.05], cloudL: [1.65, 1.20, .80], cloudD: [.42, .39, .43], gnd: [.40, .31, .24], water: [.018, .090, .158], cloud: [.58, .75, 0], disc: .5, exp: .84, sat: 1.22, tint: [1, 1, 1], lamp: .7, beam: .5 },
    { d: 0.55, el: 3.2, zen: [.13, .22, .40], mid: [.42, .33, .41], horS: [2.3, .82, .26], horA: [.42, .30, .39], sunC: [3.0, 1.18, .36], cloudL: [2.05, .78, .36], cloudD: [.24, .18, .26], gnd: [.26, .17, .16], water: [.016, .072, .130], cloud: [.60, 1, 0], disc: 1, exp: .96, sat: 1.25, tint: [1, 1, 1], lamp: .9, beam: .62 },
    { d: 0.72, el: -2.5, zen: [.045, .085, .20], mid: [.15, .14, .26], horS: [1.25, .36, .14], horA: [.15, .125, .22], sunC: [1.1, .30, .10], cloudL: [.95, .28, .22], cloudD: [.085, .07, .125], gnd: [.085, .065, .08], water: [.017, .064, .112], cloud: [.56, .8, .1], disc: 0, exp: 1.45, sat: 1.25, tint: [1, 1, 1], lamp: 1, beam: .75 },
    { d: 0.86, el: -8, zen: [.012, .027, .075], mid: [.034, .054, .12], horS: [.24, .13, .12], horA: [.036, .050, .105], sunC: [.10, .04, .03], cloudL: [.10, .07, .10], cloudD: [.020, .024, .045], gnd: [.022, .025, .04], water: [.010, .041, .078], cloud: [.36, .4, .7], disc: 0, exp: 2.1, sat: 1.2, tint: [1, 1, 1], lamp: 1, beam: .8 },
    { d: 1.00, el: -14, zen: [.0055, .013, .040], mid: [.014, .029, .070], horS: [.055, .058, .092], horA: [.017, .029, .062], sunC: [0, 0, 0], cloudL: [.036, .046, .075], cloudD: [.010, .014, .026], gnd: [.010, .013, .024], water: [.006, .028, .056], cloud: [.22, 0, 1], disc: 0, exp: 2.7, sat: 1.18, tint: [1, 1, 1], lamp: 1, beam: .85 },
  ];
  const skyAt = d => {
    d = clamp(d); let i = 0; while (i < KEYS.length - 2 && d > KEYS[i + 1].d) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = clamp((d - a.d) / (b.d - a.d)), o = {};
    for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, j) => mix(v, b[k][j], t)) : mix(a[k], b[k], t);
    return o;
  };

  EV.Sim = function () {
    const rnd = EV.rng(42), S = this;
    // ---- state handed to the renderer ----
    const st = this.st = {
      time: 0, stamps: [], parts: [], feet: new Float32Array(72), lit: [0, 0, 0, 0], lampCol: [0, 0, 0], lantern: [0, 0, 0, 0], roseL: [0, 24, 30], roseA: 0, wet: 0,
      fishP: new Float32Array(EV.NFISH * 4), fishD: new Float32Array(EV.NFISH * 4), fishM: new Float32Array(EV.NFISH * 2), nFish: 0,
      gullP: new Float32Array(EV.NGULL * 4), gullD: new Float32Array(EV.NGULL * 4), nGull: EV.NGULL,
      partP: new Float32Array(EV.NPART * 4), partC: new Float32Array(EV.NPART * 4), partK: new Float32Array(EV.NPART * 2), nPart: 0,
      bar: 0, fade: 1, chop: 1, swell: 1, knee: 1.05, mirrorY: 0.4,
    };
    this.on = {}; // sound hooks: step, uproot, bell, groan, splash
    const emit = (k, ...a) => this.on[k] && this.on[k](...a);

    // ---- building ----
    const B = this.B = {}, legs = this.legs = [];
    const V0 = this.verger = {};
    const reset = this.reset = () => {
      Object.assign(this, { act: 'still', t: 0, bar: 0, dusk: 0, duskV: 0, litK: 0, roseK: 0, doorK: 0, ring: 0, flare: 0, hush: 0, sing: 0, calm: 0, hymn: 1e9, goal: null, goalT: 0, wp: 0, idle: 0, epi: false });
      Object.assign(B, { x: REST.x, z: REST.z, yaw: 0, v: 0, y: gh(REST.x, REST.z) + 0.25, dy: 0, vy: 0, pitch: 0, roll: 0, vr: 0, vp: 0, h: 0, stand: 0, tgt: null, vmax: 2.35 });
      legs.length = 0;
      D.legs.forEach((l, i) => {
        const side = l.p[0] < 0 ? 0 : 1, k = i % (D.legs.length / 2), odd = k % 2;
        legs.push({ i, l, side, k, ph: ((side ? 0.5 : 0) + (odd ? 1 / 3 : 0) + (rnd() - 0.5) * 0.03 + 1) % 1, foot: [0, 0, 0], from: [0, 0, 0], sw: false, up: 0, age: 99, plant: false, t0: 0, buried: true });
      });
      bodyM(); for (const g of legs) { const f = neutral(g, 11.9); g.foot = [f[0], gh(f[0], f[2]) - 9.2, f[2]]; }
      Object.assign(V0, { x: 3.5, z: -13, yaw: Math.PI, v: 0, walk: 0, gone: 0, crutch: 0, shrine: 0 });
      for (const f of fish) { f.p = millPos(f, 0); f.v = [1, 0, 0]; f.stage = 0; f.wp = 0; f.open = 0; }
      parts.length = 0; st.stamps.push([REST.x, REST.z + 2, 13.2, 36.5, 0, 0.0, 1]);
    };

    const PATH = [[10, 22], [-13, 62], [6, 104], [0, SHORE]];
    const bodyM = () => {
      const R = M.mul(M.mul(M.rotY(B.yaw), M.rotX(B.pitch)), M.rotZ(B.roll));
      R[12] = B.x; R[13] = B.y + B.dy; R[14] = B.z; st.body = R; st.invBody = M.rigidInv(R);
    };
    // Where a foot wants to stand, `lean` metres out from its shoulder.
    const neutral = (g, lean, dx = 0, dz = 0) => { const p = M.pt(st.body, [g.l.p[0] + g.l.o[0] * lean, 0, g.l.p[2] + g.l.o[2] * lean]); return [p[0] + dx, 0, p[2] + dz]; };

    // ---- particles ----
    const parts = [];
    const puff = (p, v, o) => { if (parts.length < EV.NPART - 460) parts.push({ p: p.slice(), v, k: 0, s: 1, gs: 0.6, a: 0.5, l: 2, t: 0, c: [.62, .56, .46], g: 0, dr: 0.9, r: rnd() * 6.28, ...o }); };
    this.puff = puff;
    const burst = (p, n, pw, wet) => {
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, s = rnd(), r = 1.6 + rnd() * 1.8, q = [p[0] + Math.cos(a) * r, p[1] + 0.2 + rnd(), p[2] + Math.sin(a) * r];
        if (wet) i % 3 ? puff(q, [Math.cos(a) * (2 + 5 * s) * pw, (4 + 9 * rnd()) * pw, Math.sin(a) * (2 + 5 * s) * pw], { k: 1, s: 0.05 + rnd() * 0.13, gs: 0, a: 0.8, l: 1.8, c: [1, 1, 1], g: 9.8, dr: 0.2 }) : puff(q, [Math.cos(a) * 3 * pw, (2 + 6 * rnd()) * pw, Math.sin(a) * 3 * pw], { s: 0.7 + rnd(), gs: 1.5, a: 0.32, l: 1.5, c: [1, 1, 1], g: 6, dr: 0.7 });
        else puff(q, [Math.cos(a) * (2 + 5 * s) * pw, (0.5 + 2.6 * rnd()) * pw, Math.sin(a) * (2 + 5 * s) * pw], { s: 0.9 + rnd() * 1.4, gs: 1.7, a: 0.26, l: 2 + rnd() * 2.4, g: 0.5, dr: 1.3 });
      }
    };

    const landed = (g, hard = 1) => {
      const [x, y, z] = g.foot; g.age = 0; const wet = gh(x, z) < -0.25;
      if (!wet) st.stamps.push([x, z, 2.4, 2.0, B.yaw, 0.95 * hard, 0.45], [x, z, 3.6, 3.2, B.yaw, 0.28 * hard, 1.2]);
      if (y > -6) burst([x, Math.max(y, 0), z], wet ? 46 : 26, wet ? clamp(0.55 - y * 0.12, 0.3, 1) : 0.85, wet); else for (let i = 0; i < 16; i++) puff([x + (rnd() - 0.5) * 6, y + rnd() * 2, z + (rnd() - 0.5) * 6], [(rnd() - 0.5) * 3, 0.6 + rnd(), (rnd() - 0.5) * 3], { s: 1.6 + rnd() * 2, gs: 1.3, a: 0.16, l: 4, c: [.8, .8, .66], dr: 1 });
      B.vy -= 0.30 * hard; B.vr += (g.side ? 1 : -1) * 0.0035 * hard; B.vp += (g.l.p[2] > 0 ? 1 : -1) * 0.0018 * hard; emit('step', g, hard, wet, y);
    };

    // Two-bone IK: arch from shoulder to knee, pier from knee to foot.
    const pose = g => {
      const sh = M.pt(st.body, g.l.p), out = M.dir(st.body, g.l.o), a = D.arm, b = D.pier; let d = V.sub(g.foot, sh), L = V.len(d); const ax = V.mul(d, 1 / L); L = clamp(L, b - a + 0.4, a + b - 0.05);
      const ca = (a * a + L * L - b * b) / (2 * a * L), sa = Math.sqrt(Math.max(0, 1 - ca * ca)); let pole = V.add(out, [0, 0.55, 0]); pole = V.norm(V.mad(pole, ax, -V.dot(pole, ax)));
      const kn = V.add(sh, V.add(V.mul(ax, a * ca), V.mul(pole, a * sa))), ft = V.mad(sh, ax, L);
      const X = V.norm(V.sub(kn, sh)), Z = V.norm(V.cross(X, [0, 1, 0])), Y = V.cross(Z, X); g.arm = M.basis(X, Y, Z, sh);
      const y = V.norm(V.sub(kn, ft)), x = V.norm(V.mad(out, y, -V.dot(out, y))); g.pier = M.basis(x, y, V.cross(x, y), kn); g.knee = kn; g.tip = ft;
    };

    // ---- congregation ----
    const fish = this.fish = [], seats = [];
    for (let r = 0; r < 18; r++) for (let q = 0; q < 8; q++) for (let h = 0; h < 3; h++) seats.push({ p: [(q < 4 ? -1.35 - q * 0.98 : 1.35 + (q - 4) * 0.98) + (h % 2) * 0.35, 1.25 + h * 1.45, 21.8 - r * 1.35 + (h % 2) * 0.6], d: [0, 0, -1] });
    for (let k = 0; k < 34; k++) for (const s of [-1, 1]) for (let h = 0; h < 2; h++) seats.push({ p: [s * 4.7, 11.9 + h * 1.0, 26 - k * 0.92 - (h ? 0.45 : 0)], d: [-s, -0.15, -0.6] });
    for (let k = 0; k < 9; k++) for (const s of [-1, 1]) for (let h = 0; h < 3; h++) seats.push({ p: [s * (3.2 + h * 0.7), 1.2 + h * 0.8, -19.5 - k * 1.0], d: [-s, 0, -0.15] });
    for (let i = 0; i < EV.NFISH; i++) fish.push({ i, a: rnd() * TAU, r: rnd(), h: rnd(), q: rnd(), s: 0.95 + rnd() * 0.5, ph: rnd() * 40, p: [0, 0, 0], v: [1, 0, 0], d: [1, 0, 0], seat: null, open: 0 });
    { const order = seats.map((s, i) => i).sort((a, b) => seats[a].p[2] - seats[b].p[2] + (seats[a].p[1] - seats[b].p[1]) * 0.7); order.forEach((s, i) => { fish[i].seat = seats[s]; fish[i].rank = i / order.length; }); this.seated = order.length; }
    const MILL = [-14, -37, 404];
    const millPos = (f, t) => { const R = 7 + 17 * Math.sqrt(f.r), w = 0.34 * 12 / (R * 0.5 + 6), a = f.a + t * w; return [MILL[0] + Math.cos(a) * R, MILL[1] + (f.h - 0.5) * 17 + Math.sin(a * 2 + f.ph) * 1.6, MILL[2] + Math.sin(a) * R * 0.85]; };
    const tmp = [0, 0, 0];
    const moveFish = dt => {
      const t = this.time, inWater = B.z > 235, body = st.body, act = this.act;
      st.nFish = this.fishOn ? EV.NFISH : 0; if (!this.fishOn) return;
      for (const f of fish) {
        let tg, sp = 4.2, face = null, seated = false;
        if (f.stage === 0) { tg = millPos(f, t); if (this.fishStage >= 1 && t > this.fishT + f.q * 2.2 + V.dist(f.p, [0, -20, 240]) * 0.02) f.stage = 1; }
        if (f.stage === 1) { // come and look: a helix round the building
          const a = f.a + t * 0.16 * (1 + 0.3 * f.h), R = 27 + 17 * f.r, y = 2 + 66 * Math.pow(f.h, 1.25), yy = Math.min(y, -B.y - 2.5); const nar = 1 - 0.55 * smooth(28, 60, yy);
          tg = M.pt(body, [Math.cos(a) * R * nar, yy, -2 + Math.sin(a) * (R + 22) * nar]); sp = 7.5;
          if (f.seat && this.fishStage >= 2 && t > this.enterT + f.rank * 21) { f.stage = 2; f.wp = 0; }
        }
        if (f.stage === 2) {
          const W = [[(f.r - 0.5) * 14, 7 + 6 * f.h, 66], [(f.r - 0.5) * 3, 2 + 4 * f.h, 44], [(f.r - 0.5) * 3, 2.5 + 4 * f.h, 30]];
          tg = M.pt(body, W[f.wp]); sp = 9; if (V.dist(f.p, tg) < (f.wp ? 3.4 : 7)) { if (++f.wp === 3) f.stage = 3; }
        }
        if (f.stage === 3) { const s = f.seat; tg = M.pt(body, [s.p[0] + Math.sin(t * 0.7 + f.ph) * 0.05, s.p[1] + Math.sin(t * 0.9 + f.ph * 2) * 0.07, s.p[2]]); sp = 5; if (V.dist(f.p, tg) < 1.6) { face = M.dir(body, s.d); seated = true; } }
        const dx = tg[0] - f.p[0], dy = tg[1] - f.p[1], dz = tg[2] - f.p[2], L = Math.hypot(dx, dy, dz) + 1e-5, far = f.stage === 1 ? clamp(L / 26, 0.4, 2.6) : 1, want = Math.min(L * 1.5, sp * far * (0.8 + 0.4 * f.q)), k = 1 - Math.exp(-(seated ? 3 : 1.7) * dt), wob = seated ? 0 : 0.7;
        f.v[0] += (dx / L * want + Math.sin(t * 1.3 + f.ph) * wob - f.v[0]) * k; f.v[1] += (dy / L * want * 0.9 + Math.sin(t * 1.1 + f.ph * 1.7) * wob * 0.4 - f.v[1]) * k; f.v[2] += (dz / L * want + Math.cos(t * 1.2 + f.ph) * wob - f.v[2]) * k;
        f.p[0] += f.v[0] * dt; f.p[1] += f.v[1] * dt; f.p[2] += f.v[2] * dt; const top = -0.9; if (f.p[1] > top) f.p[1] = top;
        const s = Math.hypot(...f.v), dr = face || (s > 0.15 ? [f.v[0] / s, clamp(f.v[1] / s, -0.75, 0.75), f.v[2] / s] : f.d), kd = 1 - Math.exp(-(face ? 2.2 : 4) * dt);
        for (let c = 0; c < 3; c++) f.d[c] += (dr[c] - f.d[c]) * kd;
        f.ph += dt * (seated ? 2.2 : 3 + s * 1.5); const o = seated ? this.sing * (0.55 + 0.45 * Math.sin(t * 5.2 + f.q * 1.6)) : 0; f.open += (o - f.open) * Math.min(1, dt * 9);
        const j = f.i * 4; st.fishP[j] = f.p[0]; st.fishP[j + 1] = f.p[1]; st.fishP[j + 2] = f.p[2]; st.fishP[j + 3] = f.s; st.fishD[j] = f.d[0]; st.fishD[j + 1] = f.d[1]; st.fishD[j + 2] = f.d[2]; st.fishD[j + 3] = f.ph; st.fishM[f.i * 2] = f.open; st.fishM[f.i * 2 + 1] = seated ? 0.35 : 0.8 + Math.min(1, s * 0.12);
      }
    };

    // ---- gulls ----
    const gulls = []; for (let i = 0; i < EV.NGULL; i++) gulls.push({ a: rnd() * TAU, r: 18 + rnd() * 62, h: 44 + rnd() * 42, w: (0.10 + rnd() * 0.10) * (rnd() < 0.75 ? 1 : -1), ph: rnd() * 9, sc: 0, f: rnd() });
    const moveGulls = dt => gulls.forEach((g, i) => {
      g.sc = damp(g.sc, 0, 0.35, dt); g.a += g.w * dt * (1 + g.sc * 2.2); const R = g.r * (1 + g.sc * 0.8) * (1 + 0.15 * Math.sin(this.time * 0.13 + g.ph)), y = Math.max(5, B.y + g.h + g.sc * 16 + Math.sin(this.time * 0.21 + g.ph) * 7), s = Math.sign(g.w);
      const flap = clamp(noise1(this.time * 0.22 + g.ph * 7) * 2.4 + g.sc * 2 + 0.3, 0, 1); g.fl = (g.fl || 0) + dt * (4 + flap * 7);
      st.gullP.set([B.x + Math.cos(g.a) * R, y, B.z + 6 + Math.sin(g.a) * R, 1 + flap], i * 4); st.gullD.set([-Math.sin(g.a) * s, 0.10 * Math.cos(this.time * 0.21 + g.ph), Math.cos(g.a) * s, g.fl], i * 4);
    });

    // ---- bells: pendulums rung by hand or shaken by the walk ----
    const bells = this.bells = [{ p: [11, 42.2, 33], s: 1.15, a: 0, v: 0 }, { p: [9.0, 35.8, 33], s: 0.72, a: 0, v: 0 }, { p: [13.0, 35.8, 33], s: 0.62, a: 0, v: 0 }, { p: [-11, 42.2, 33], s: 0.95, a: 0, v: 0 }];
    this.toll = (power = 1) => {
      bells[0].v += 1.5 * power; bells[3].v += 0.7 * power; this.ring = 1; this.flare = Math.min(1.4, this.flare + power * 0.9); gulls.forEach(g => { g.sc = Math.min(1.4, g.sc + 0.5 + rnd() * 0.7); }); for (const f of fish) if (f.stage < 3) for (let c = 0; c < 3; c++) f.v[c] += (rnd() - 0.5) * 9 * power; emit('bell', power);
      if (this.act === 'still') { this.act = 'wake'; this.t = 0; emit('wake'); }
    };

    // Send the verger to a spot on the sand.
    this.lead = (x, z) => { if (this.act !== 'walk') return false; this.goal = [clamp(x, -120, 120), clamp(z, -110, SHORE)]; this.goalT = 0; this.mark = { x: this.goal[0], z: this.goal[1], t: this.time }; return true; };

    const stepVerger = dt => {
      const v = V0; let to = null, vmax = 3.0;
      if (this.act === 'still') v.yaw = Math.PI;
      if (this.act === 'wake') { if (this.t > 9 && this.t < 21) to = [2, 4]; if (this.t > 27) to = PATH[0]; }
      if (this.act === 'walk') {
        if (this.goal) { to = this.goal; if (Math.hypot(v.x - to[0], v.z - to[1]) < 2) { to = null; this.goalT += dt; if (this.goalT > 9) { this.goal = null; while (this.wp < 3 && PATH[this.wp][1] < v.z + 6) this.wp++; } } }
        else { to = PATH[this.wp]; if (Math.hypot(v.x - to[0], v.z - to[1]) < (this.wp < 3 ? 4 : 0.8)) { if (this.wp < 3) this.wp++; else to = null; } const ahead = Math.hypot(v.x - B.x, v.z - B.z); vmax = clamp(2.3 + (84 - ahead) * 0.14, 0, 3.1); if (ahead > 108) vmax = 0; }
      }
      if (this.act === 'sea' || this.act === 'kneel' || this.act === 'evensong') { if (Math.hypot(v.x, v.z - SHORE) > 1.5 && B.z < SHORE) to = [0, SHORE]; }
      if (this.act === 'after' && this.t > 15) { if (!v.shrine) { v.shrine = 1; v.sx = v.x + 0.5; v.sz = v.z + 0.8; } to = [-36, 40]; vmax = 1.5; }
      let want = 0, face = null;
      if (to) { const dx = to[0] - v.x, dz = to[1] - v.z, L = Math.hypot(dx, dz); if (L > 0.6) { face = Math.atan2(dx, dz); want = Math.min(vmax, L); } }
      if (!want) face = this.act === 'after' || (B.z > v.z + 20) ? Math.atan2(END.x - v.x, END.z - v.z) : Math.atan2(B.x - v.x, B.z + 30 - v.z);
      let da = ((face - v.yaw + Math.PI * 3) % TAU) - Math.PI; v.yaw += da * (1 - Math.exp(-3 * dt)); v.v = damp(v.v, want * Math.max(0.2, Math.cos(da)), 3, dt);
      v.x += Math.sin(v.yaw) * v.v * dt; v.z += Math.cos(v.yaw) * v.v * dt; v.walk += v.v * dt * 1.45;
      if (v.v > 0.5 && Math.floor(v.walk / Math.PI) !== v.lastP) { v.lastP = Math.floor(v.walk / Math.PI); const s = v.lastP % 2 ? 1 : -1; st.stamps.push([v.x + Math.cos(v.yaw) * 0.17 * s, v.z - Math.sin(v.yaw) * 0.17 * s, 0.04, 0.12, v.yaw, 0.55, 0.16]); }
    };

    const stepBody = dt => {
      const a = this.act; let speed = 0, tgt = null;
      if (a === 'walk') { tgt = [V0.x, V0.z]; const d = Math.hypot(tgt[0] - B.x, tgt[1] - B.z); speed = B.vmax * smooth(56, 76, d); const off = Math.abs(((Math.atan2(tgt[0] - B.x, tgt[1] - B.z) - B.yaw + Math.PI * 3) % TAU) - Math.PI); if (d > 24 && off > 0.35) speed = Math.max(speed, 0.8); } // keep turning after someone standing close
      if (a === 'sea') { tgt = [END.x, END.z + 200]; const d = END.z - B.z; speed = mix(2.35, 3.0, smooth(190, 260, B.z)) * smooth(-2, 16, d); }
      B.v = damp(B.v, speed, 0.8, dt);
      if (tgt && B.v > 0.05) { const want = Math.atan2(tgt[0] - B.x, tgt[1] - B.z); let da = ((want - B.yaw + Math.PI * 3) % TAU) - Math.PI; const mr = 0.075 * Math.min(1, B.v); B.yr = damp(B.yr || 0, clamp(da * 0.5, -mr, mr), 1.2, dt); } else B.yr = damp(B.yr || 0, 0, 1.5, dt);
      B.yaw += B.yr * dt; const fx = Math.sin(B.yaw), fz = Math.cos(B.yaw); B.x += fx * B.v * dt; B.z += fz * B.v * dt;
      // Ride height and attitude follow the ground under the feet.
      const gf = gh(B.x + fx * 30, B.z + fz * 30), gb = gh(B.x - fx * 34, B.z - fz * 34), gm = gh(B.x, B.z), slope = Math.atan2(gb - gf, 64), base = Math.max((gf + gb) / 2, gm - 1.5), up = B.stand;
      B.vy += (-B.dy * 26 - B.vy * 5.2) * dt; B.dy += B.vy * dt;
      const mv = clamp(B.v / 2), g = this.bar * TAU;
      const rt = 0.017 * mv * Math.sin(g + 0.6) + 0.004 * up * Math.sin(this.time * 0.43), pt = slope * mix(1, 0.92, up) + 0.007 * mv * Math.sin(g * 2 + 0.3) + 0.0035 * up * Math.sin(this.time * 0.31);
      B.vr += ((rt - B.roll) * 9 - B.vr * 4.6) * dt; B.roll += B.vr * dt; B.vp += ((pt - B.pitch) * 9 - B.vp * 4.6) * dt; B.pitch += B.vp * dt;
      const y = base + 0.25 + up * D.stand + up * 0.22 * mv * Math.sin(g * 2); B.y = this.act === 'still' ? y : damp(B.y, y, 5, dt);
      bodyM();
      for (const l of legs) {
        l.age += dt;
        if (l.free) { // unearthing or burying, driven by the script
          l.t0 += dt / l.dur; const s = clamp(l.t0), e = ease(s);
          if (l.free === 1) { const n = neutral(l, mix(11.9, D.lean, ease(clamp(s * 1.5 - 0.5)))), gy = gh(n[0], n[2]), y = s < 0.62 ? mix(-9.2, 5.5, ease(s / 0.62)) : mix(5.5, 0, ((s - 0.62) / 0.38) ** 2); l.foot = [n[0], gy + y, n[2]]; if (s < 0.55 && rnd() < 0.8) puff([n[0] + (rnd() - 0.5) * 4, gy + rnd() * 1.5, n[2] + (rnd() - 0.5) * 4], [(rnd() - 0.5) * 4, 1 + rnd() * 3.5, (rnd() - 0.5) * 4], { s: 0.8 + rnd(), gs: 1.6, a: 0.3, l: 2.6, g: 2, dr: 1 }); if (y > -6 && rnd() < 0.9) puff([l.tip[0] + (rnd() - 0.5) * 4, l.tip[1] + rnd() * 9, l.tip[2] + (rnd() - 0.5) * 3], [0, -1, 0], { k: 1, s: 0.05 + rnd() * 0.16, gs: 0, a: 0.9, l: 1.6, c: [.42, .36, .28], g: 9.8, dr: 0.1 }); }
          else { const n = neutral(l, mix(D.lean, 11.9, e)), gy = gh(n[0], n[2]); l.foot = [n[0], gy - 9.2 * e, n[2]]; if (rnd() < 0.4) puff([n[0] + (rnd() - 0.5) * 5, gy + rnd(), n[2] + (rnd() - 0.5) * 5], [(rnd() - 0.5) * 2, 0.8 + rnd(), (rnd() - 0.5) * 2], { s: 1.4 + rnd() * 2, gs: 1.2, a: 0.15, l: 4, c: [.8, .8, .66], dr: 1 }); }
          if (l.t0 >= 1) { if (l.free === 1) landed(l, 0.8); l.free = 0; }
        } else if (!l.buried) {
          const p = ((this.bar - l.ph) % 1 + 1) % 1, s = (p - (1 - SWING)) / SWING, left = l.sw && s < 0 ? 0 : (1 - p) * EV.BAR, ahead = left + (1 - SWING) * EV.BAR * 0.5, vx = fx * B.v * ahead, vz = fz * B.v * ahead;
          if (s >= 0 && !l.sw && l.last !== Math.floor(this.bar - l.ph)) { l.last = Math.floor(this.bar - l.ph); const n = neutral(l, D.lean, vx, vz); if (Math.hypot(n[0] - l.foot[0], n[2] - l.foot[2]) > 1.1 && B.stand > 0.9) { l.sw = true; l.from = l.foot.slice(); emit('lift', l); } }
          if (l.sw) {
            const n = neutral(l, D.lean, vx, vz), q = s >= 0 ? clamp(s) : 1, e = ease(q), gy = gh(n[0], n[2]), h = 6.2 * Math.pow(Math.sin(Math.PI * Math.pow(q, 0.8)), 0.9);
            l.foot = [mix(l.from[0], n[0], e), mix(l.from[1], gy, e) + h, mix(l.from[2], n[2], e)]; l.up = h;
            if (rnd() < 0.75) puff([l.tip[0] + (rnd() - 0.5) * 4, l.tip[1] + rnd() * 5, l.tip[2] + (rnd() - 0.5) * 3], [0, -0.5, 0], l.tip[1] > 0 ? { k: 1, s: 0.04 + rnd() * 0.09, gs: 0, a: 0.75, l: 1.5, c: l.from[1] < -0.2 ? [1, 1, 1] : [.5, .44, .35], g: 9.8, dr: 0.1 } : { k: 3, s: 0.05 + rnd() * 0.14, gs: 0.02, a: 0.7, l: 2.6, c: [1, 1, 1], g: -2.2, dr: 1 });
            if (s < 0 || q >= 1) { l.sw = false; l.foot = [n[0], gy, n[2]]; landed(l, 1); }
          }
        }
        pose(l); st.feet.set([l.foot[0], l.foot[2], l.age, l.foot[1] < 0.6 && gh(l.foot[0], l.foot[2]) < -0.05 ? smooth(-40, -14, l.foot[1]) : 0], l.i * 4);
      }
    };

    // ---- the order of service ----
    const script = dt => {
      const T = this.t += dt;
      if (this.act === 'wake') {
        this.roseK = Math.max(this.roseK, smooth(1.2, 3.4, T) * (T < 3 ? 0.4 + 0.6 * Math.round(noise1(T * 11) + 0.5) : 1)); this.litK = smooth(6, 20, T); this.doorK = smooth(16, 24, T);
        legs.forEach(l => { const o = 4.2 + (8 - l.k) * 0.92 + l.side * 0.46; if (l.buried && T > o) { l.buried = false; l.free = 1; l.t0 = 0; l.dur = 3.3; emit('uproot', l); } });
        if (T > 15.5 && !this.rising) { this.rising = true; emit('rise'); }
        B.stand = ease((T - 16) / 9.5); if (T > 15.8 && T < 24 && rnd() < 0.95) for (let i = 0; i < 5; i++) { const q = M.pt(st.body, [(rnd() - 0.5) * 26, -1.5 - rnd() * 2, -40 + rnd() * 78]); if (q[1] > 0.3) puff(q, [0, -1, 0], rnd() < 0.5 ? { k: 1, s: 0.05 + rnd() * 0.2, gs: 0, a: 0.9, l: 2.2, c: [.45, .39, .30], g: 9.8, dr: 0.05 } : { s: 1 + rnd() * 1.5, gs: 1.4, a: 0.2, l: 2.4, g: 4, dr: 0.8 }); else puff([q[0], 0.3, q[2]], [(rnd() - 0.5) * 6, 0.6, (rnd() - 0.5) * 6], { s: 1.6, gs: 2, a: 0.22, l: 3, dr: 1 }); }
        if (T > 15.6 && !this.pit) { this.pit = true; const z = B.z; for (const q of [[-12, z - 1.5, 1.6, 29.5], [12, z - 1.5, 1.6, 29.5], [-6, z + 3, 1.5, 34], [6, z + 3, 1.5, 34], [-16, z - 5, 4, 1.4], [-16, z - 18, 4, 1.4], [16, z - 5, 4, 1.4], [16, z - 18, 4, 1.4], [-20, z - 11.5, 1.5, 7], [20, z - 11.5, 1.5, 7], [-11, z + 33.4, 6.2, 5.6], [11, z + 33.4, 6.2, 5.6], [0, z - 38, 9, 5]]) st.stamps.push([q[0], q[1], q[2], q[3], 0, 0.95, 0.6]); st.stamps.push([0, z - 2, 12.5, 37, 0, 0.35, 1.5]); }
        if (T > 28) { this.act = 'walk'; this.t = 0; }
      } else if (this.act === 'walk' && V0.z > SHORE - 5 && B.z > 80) { this.act = 'sea'; this.t = 0; emit('sea'); }
      else if (this.act === 'sea') {
        if (B.z > 238 && !(this.fishStage >= 1)) { this.fishStage = 1; this.fishT = this.time; this.fishOn = true; }
        if (B.z > END.z - 1.2) { this.act = 'kneel'; this.t = 0; emit('kneel'); }
        if (B.z > 150 && B.y < 34 && rnd() < 0.9) for (let i = 0; i < 4; i++) { const q = M.pt(st.body, [(rnd() < 0.5 ? -1 : 1) * (6 + rnd() * 8), rnd() * 48, -38 + rnd() * 76]); if (q[1] < -0.5 && q[1] > -26) puff(q, [(rnd() - 0.5), 1.5 + rnd() * 2, (rnd() - 0.5)], { k: 3, s: 0.05 + rnd() * 0.2, gs: 0.04, a: 0.8, l: 4, c: [1, 1, 1], g: -2.6, dr: 0.9 }); }
      } else if (this.act === 'kneel') {
        B.stand = 1 - ease(T / 10); if (T > 9) legs.forEach(l => { if (!l.buried && !l.free && T > 9 + (l.k % 3) * 0.6 + l.side * 0.3) { l.buried = true; l.free = 2; l.t0 = 0; l.dur = 4; emit('uproot', l); } });
        if (T > 8.6 && !this.settled) { this.settled = true; emit('settle'); for (let i = 0; i < 260; i++) { const a = rnd() * TAU, x = Math.cos(a) * 15, z = Math.sin(a) * 40; const q = M.pt(st.body, [x, 0.4, z]); puff(q, [Math.cos(a) * (2 + rnd() * 5), 0.5 + rnd() * 1.6, Math.sin(a) * (2 + rnd() * 5)], { s: 2 + rnd() * 3, gs: 1.5, a: 0.15, l: 8 + rnd() * 5, c: [.8, .8, .66], dr: 0.7 }); } this.fishStage = 2; this.enterT = this.time; }
        if (T > 15) { this.act = 'evensong'; this.t = 0; this.hymn = Math.ceil(this.bar + 0.1) + 2; emit('evensong'); }
      } else if (this.act === 'evensong') {
        // Mouths open for the sung bars, two chords to the bar; sound.js counts from the same `hymn`.
        const h = this.bar - this.hymn, w = h < 7 ? (h * 2) % 1 : h % 1; this.sing = damp(this.sing, h > 0 && h < 10 ? 0.3 + 0.7 * Math.pow(Math.sin(Math.PI * clamp(w * 1.04)), 0.6) : 0, 9, dt);
        if (T > EV.SERVICE) { this.act = 'after'; this.t = 0; this.sing = 0; emit('after'); } }
      // Time of day runs off how far the building has got.
      let d = 0; if (this.act === 'wake') d = 0.04 * smooth(10, 28, T); else if (this.act === 'walk') d = clamp(mix(0.04, 0.50, (B.z + 62) / 135), 0.04, 0.52); else if (this.act === 'sea') d = mix(0.50, 0.80, smooth(70, 300, B.z)) + 0.02; else if (this.act === 'kneel') d = 0.84; else if (this.act === 'evensong') d = 0.84 + 0.10 * clamp(T / 60); else if (this.act === 'after') d = 1;
      this.dusk = Math.max(this.dusk, 0) + clamp(d - this.dusk, -0.05 * dt, 0.035 * dt);
      this.calm = damp(this.calm, this.act === 'evensong' || this.act === 'after' ? 1 : 0, 0.25, dt);
    };

    // One fixed step of everything.
    this.tick = dt => {
      this.time += dt; st.time = this.time; this.bar += dt / EV.BAR;
      script(dt); stepBody(dt); stepVerger(dt); moveFish(dt); moveGulls(dt);
      this.flare = damp(this.flare, 0, 0.7, dt); this.ring = damp(this.ring, 0, 0.5, dt);
      const ax = -Math.sin(B.pitch) * 0.5, sh = B.vr * 14 + B.vy * 0.10;
      for (const b of bells) { b.v += (-Math.sin(b.a - B.roll * 1.6) * 5.2 - b.v * 0.22 + sh * 0.5) * dt; b.a = clamp(b.a + b.v * dt, -1.5, 1.5); }
      for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; if (p.t > p.l) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; } const k = Math.exp(-p.dr * dt); p.v[1] -= p.g * dt; for (let c = 0; c < 3; c++) { p.v[c] *= k; p.p[c] += p.v[c] * dt; } p.s += p.gs * dt; if (p.k === 1 && p.p[1] < -0.3) p.t = p.l; if (p.k === 3 && p.p[1] > -0.2) p.t = p.l; }
    };

    const glow = (n, p, s, c, a) => { st.partP.set([p[0], p[1], p[2], s], n * 4); st.partC.set([c[0], c[1], c[2], a], n * 4); st.partK.set([2, 0], n * 2); };
    // Fill in the render state. eye is the camera position, used for drifting specks under water.
    this.present = eye => {
      const k = skyAt(this.dusk), el = k.el * Math.PI / 180, az = 0.42 - 0.30 * smooth(0, 0.6, this.dusk); st.sun = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
      const under = eye[1] < 0; k.cloud = [...k.cloud, this.time * 0.0045]; st.sky = k; st.exposure = k.exp * (under ? 1.35 : 1); st.sat = k.sat; st.tint = k.tint; st.shadow = this.dusk < 0.66; st.knee = mix(3.1, 1.0, smooth(0.5, 0.8, this.dusk));
      const fl = 1 + this.flare * 1.3, flick = 1 + 0.04 * noise1(this.time * 7); st.lit = [this.litK * k.beam * fl * flick, this.roseK * k.beam * 1.15 * fl, this.doorK * k.beam * 1.1 * flick, this.litK * k.beam]; const lc = this.litK * k.lamp * flick * (1 + this.flare * 0.4) * (this.act === 'evensong' || this.act === 'after' || this.act === 'kneel' ? 0.62 : 1); st.lampCol = [lc, lc, lc];
      st.haze = under ? [0.004, 0.8, 0, 210] : [0.0036, 1.7, mix(0.55, 1.1, smooth(0.1, 0.55, this.dusk)), 260]; { const q = M.pt(st.invBody, eye), sunk = smooth(-8, -40, B.y); this.inside = damp(this.inside || 0, Math.abs(q[0]) < 12 && q[1] > 0 && q[1] < 26 && q[2] > -44 && q[2] < 37 ? 1 : 0, 60, 1); st.clear = mix(1, 0.42, this.inside); st.shaft = (this.act === 'evensong' || this.act === 'after' ? smooth(0, 9, this.act === 'after' ? 9 : this.t) : 0.35 * (1 - this.dusk)) * this.litK; if (!under) st.haze[1] *= 1 - 0.95 * sunk; st.glow = under ? 1.0 : 1 + 2.2 * sunk; if (this.act === 'evensong' && this.t > 53) { st.clear *= 0.66; st.glow = 1.25; } if (under) { const f = this.act === 'evensong' && this.t < 11 ? 0.32 : 1; st.lit[1] *= f; st.lit[2] *= f; } }
      st.fog = [0.0011, 34, 0.00016]; st.chop = mix(1, 0.16, this.calm); st.swell = 1 - 0.93 * this.calm; st.mirrorY = Math.max(0, gh(clamp(B.x, -100, 100), Math.min(B.z, 150)) - 0.02) * (this.dusk < 0.6 && eye[2] < 130 ? 1 : 0);
      // The eye of the building: the lamp behind the rose slides so that its beam falls where the verger is.
      const rc = [0, D.rose.y, D.rose.z], tv = this.act === 'sea' && B.z > 120 || this.act === 'kneel' || this.act === 'evensong' || this.act === 'after' ? [0, -4 + 6 * Math.sin(this.time * 0.13), 88] : M.pt(st.invBody, [V0.x, 0.5, V0.z]);
      const want = V.sub(tv, rc); if (want[2] < 14) want[2] = 14; want[0] = clamp(want[0], -want[2] * 0.7, want[2] * 0.7); want[1] = clamp(want[1], -want[2] * 0.9, 0); const w = V.norm(want); this.look = this.look ? V.norm(V.lerp(this.look, w, 0.03)) : w; st.roseL = V.mad(rc, this.look, -10); st.roseA = this.time * 0.05 * this.roseK + this.bar * 0.12;
      const vy = gh(V0.x, V0.z), hop = Math.abs(Math.sin(V0.walk)) * 0.05, lean = Math.sin(V0.walk) * 0.07 * clamp(V0.v), sc = 1.22, VM = M.mul(M.mul(M.trans(V0.x, vy + hop, V0.z), M.rotY(V0.yaw)), M.mul(M.rotZ(lean), M.scale(sc)));
      const P = st.parts; P.length = 0; for (const l of legs) { P.push({ mesh: 'arm', m: l.arm, part: 2, shadow: true }, { mesh: 'pier', m: l.pier, part: 1, shadow: true }); }
      P.push({ mesh: 'rose', m: M.mul(M.mul(st.body, M.trans(0, D.rose.y, D.rose.z)), M.rotZ(st.roseA)), part: 2 });
      for (const b of bells) P.push({ mesh: 'bell', m: M.mul(M.mul(M.mul(st.body, M.trans(...b.p)), M.rotX(b.a)), M.scale(b.s)), part: 2, skipLo: true });
      const dA = this.doorK * 1.9; for (const s of [-1, 1]) P.push({ mesh: 'door', m: M.mul(M.mul(st.body, M.trans(s * D.door.w / 2, 0, 34.6)), M.mul(M.rotY(s > 0 ? Math.PI + dA : -dA), M.trans(0, 0, 0))), part: 2, skipLo: true });
      const vis = V0.gone < 1; if (vis) { P.push({ mesh: 'verger', m: VM, part: 3, sway: 1 }); if (!V0.shrine) { const c = Math.sin(V0.walk); P.push({ mesh: 'crutch', m: M.mul(VM, M.mul(M.trans(-0.36, 0.98, 0.26 + 0.05 * c), M.rotX(-c * 0.32 * clamp(V0.v)))), part: 3 }); } }
      let lan = M.pt(VM, EV.LANTERN), li = 1; if (V0.shrine) { const y = gh(V0.sx, V0.sz), CM = M.mul(M.trans(V0.sx, y + 1.12, V0.sz), M.mul(M.rotY(0.5), M.rotZ(0.09))); P.push({ mesh: 'crutch', m: M.mul(CM, M.scale(1.22)), part: 3 }); const LM = M.mul(M.trans(V0.sx + 0.16, y + 1.50, V0.sz - 0.08), M.rotX(Math.sin(this.time * 1.1) * 0.05)); P.push({ mesh: 'lantern', m: M.mul(LM, M.scale(1.22)), part: 3 }); lan = M.pt(LM, [0, -0.4, 0]); }
      const fl2 = 1 + 0.10 * noise1(this.time * 9) + 0.05 * noise1(this.time * 23); st.lantern = [...lan, (1.6 + 1.2 * smooth(0.2, 0.7, this.dusk)) * fl2 * k.beam / 0.6];
      let n = 0; const ex = 1 / k.exp; glow(n++, lan, 1.3, [1, .55, .2], 0.9 * fl2 * ex); glow(n++, lan, 0.28, [1, .8, .5], 6 * fl2 * ex);
      glow(n++, M.pt(st.body, [0, 68.9, -11.5]), 1.3 + this.flare, [1, .42, .22], this.litK * 0.8 * ex); glow(n++, M.pt(st.body, [-11, 78.2, 33]), 1.8 + this.flare * 2, [1, .72, .38], this.litK * 1.1 * ex);
      if (this.mark) { const u = (this.time - this.mark.t) / 2.4; if (u < 1) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + u * 2, r = 0.6 + 2.6 * ease(u); glow(n++, [this.mark.x + Math.cos(a) * r, gh(this.mark.x, this.mark.z) + 0.35, this.mark.z + Math.sin(a) * r], 0.55, [1, .62, .25], 1.6 * (1 - u) * ex); } }
      if (under) for (let i = 0; i < 420; i++) { const w = 46, h = q => { const s = Math.sin(q * 91.17) * 43758.5; return s - Math.floor(s); }, f = (o, e, dr) => { let q = ((o * w + dr - e) % w + w) % w; return e + q - w / 2; }; const x = f(h(i), eye[0], this.time * 0.25), y = f(h(i + 500), eye[1], -this.time * 0.18 + Math.sin(this.time * 0.3 + i) * 0.4), z = f(h(i + 900), eye[2], Math.sin(this.time * 0.17 + i)); if (y > -0.3) continue; st.partP.set([x, y, z, 0.018 + 0.035 * h(i + 77)], n * 4); st.partC.set([k.water[0] * 5, k.water[1] * 5, k.water[2] * 5, 0.8], n * 4); st.partK.set([2, 0], n * 2); n++; }
      const order = parts; for (const p of order) { if (n >= EV.NPART) break; const u = p.t / p.l, a = p.a * Math.min(1, p.t * 6) * (1 - u) ** (p.k === 1 ? 0.4 : 1.2); st.partP.set([p.p[0], p.p[1], p.p[2], p.s], n * 4); st.partC.set([p.c[0], p.c[1], p.c[2], a], n * 4); st.partK.set([p.k, p.r], n * 2); n++; }
      st.nPart = n;
      return st;
    };
    EV.SERVICE = 67;
    this.time = 0; this.fishStage = 0; this.fishOn = false;
    reset(); bodyM(); legs.forEach(pose);
    this.restart = () => { this.rising = this.pit = this.settled = false; this.fishStage = 0; this.fishOn = false; this.enterT = 0; this.look = null; for (const f of fish) f.stage = 0; reset(); bodyM(); legs.forEach(pose); };
    this.gh = gh; this.SHORE = SHORE;
  };
})();
