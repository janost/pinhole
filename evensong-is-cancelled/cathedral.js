// The building. Local frame: +Z is west (the front, facing the sea), +Y up, floor at y = 0.
(() => {
  const { V, M, MAT, Mesh, arch, P3, bar, rect } = EV;

  const D = EV.dims = {
    W1: 6.5, W2: 12, T: 1.2, bay: 6.6, nave0: 28, cross0: -5, cross1: -18, apse: -31.2, front: 38,
    top: 28, ridge: 40, vault: 19.2, crown: 25.7,
    aisle: { c: 0, w: 3.4, sill: 3, s: 6.6, k: 1, n: 6 },
    clere: { c: 0, w: 4.8, sill: 16, s: 21, k: 0.95, n: 8 },
    trans: { c: 0, w: 8, sill: 7, s: 16, k: 0.95, n: 10 },
    rose: { y: 21, r: 4.9, z: 37.0 },
    door: { w: 5, h: 9.2 },
    arm: 12, pier: 31, stand: 13, bury: 9.7, lean: 14.2,
  };
  D.bays = [24.7, 18.1, 11.5, 4.9, -1.7, -21.3, -27.9];
  const cell = EV.cell = i => { const x = (i % 4) / 4, y = Math.floor(i / 4) / 2, e = 0.004; return [x + e, y + e, x + 0.25 - e, y + 0.5 - e]; };

  // Shoulders of the walking buttresses: position on the wall and outward direction.
  D.legs = [];
  for (const s of [-1, 1]) {
    D.legs.push({ p: [s * 15.6, 24.5, 36.2], o: V.norm([s, 0, 0.62]) });
    for (const z of [21.4, 14.8, 8.2, 1.6, -24.6, -31.2]) D.legs.push({ p: [s * 6.9, 23.5, z], o: [s, 0, 0] });
    for (const a of [36, 72]) { const t = a * Math.PI / 180, o = [s * Math.cos(t), 0, -Math.sin(t)]; D.legs.push({ p: [o[0] * 6.9, 23.5, D.apse + o[2] * 6.9], o }); }
  }

  const COURSE = [[0, -0.25], [0.22, -0.12], [0.3, 0.05], [0.3, 0.16], [0, 0.42]];
  const BIG = COURSE.map(p => [p[0] * 1.8, p[1] * 1.6]);

  EV.buildBody = hi => {
    const m = new Mesh(hi ? 1.7 : 4);
    const { W1, W2, T, bay, top, ridge } = D, hb = bay / 2;

    // One bay of the long sides: aisle wall, lean-to roof, clerestory, and everything inside it.
    const sideBay = (z, s, k) => {
      const A = D.aisle, C = D.clere;
      m.wall([s * W2, 0, z], [s, 0, 0], () => {
        m.wallArch(-hb, hb, 0, 11, A, 1.0, { inner: MAT.inner, grow: hi ? 0.35 : 0 });
        m.pane(A, -0.62, cell(k % 4));
        m.box(-hb, 0, 0, hb, 1.1, 0.35, 'bd');
        m.course(-hb, hb, 2.5, COURSE); m.course(-hb, hb, 10.9, BIG);
        if (hi) {
          m.tracery(A, -0.55, 2, 0.11);
          m.hood(A, 0.5, rect(0.12, 0.2), 0.1);
          for (const q of [-1, 1]) m.prism(q * 1.92, 0.02, 2.7, 6.6, 0.1, 0.1, 6, { smooth: true });
        }
        m.gablet(0, 8.3, 14.2, 2.35, 0.22, hi ? 0.16 : 0.2, hi);
        m.balustrade(-hb, hb, 11.25, 1.15, 0.12, hi);
      });
      m.use(MAT.roof, () => m.quad([s * 12.05, 11.25, z - hb], [s * 12.05, 11.25, z + hb], [s * (W1 - 0.1), 15.3, z + hb], [s * (W1 - 0.1), 15.3, z - hb], [s, 2, 0]));
      m.wall([s * W1, 0, z], [s, 0, 0], () => {
        m.wallArch(-hb, hb, 15, top, C, T, { inner: MAT.inner, grow: hi ? 0.4 : 0 });
        m.pane(C, -0.72, cell(4 + k % 4));
        m.course(-hb, hb, 15.5, COURSE); m.course(-hb, hb, 27.7, BIG);
        if (hi) {
          m.tracery(C, -0.62, 4, 0.12);
          m.hood(C, 0.55, rect(0.14, 0.24), 0.12);
          for (const q of [-1, 1]) m.prism(q * 2.72, 0.02, 16, 21, 0.13, 0.13, 6, { smooth: true });
        }
        m.gablet(0, 23.4, 31.6, 2.9, 0.3, hi ? 0.19 : 0.25, hi);
        m.balustrade(-hb, hb, 28.1, 1.3, 0.2, hi);
      });
      // Inside: arcade, triforium, piers.
      m.use(MAT.inner, () => {
        m.wall([s * (W1 - T), 0, z], [-s, 0, 0], () => {
          const O = { c: 0, w: 4.7, sill: 0, s: 6.6, k: 1, n: 8 };
          m.wallArch(-hb, hb, 0, 15, O, T);
          if (hi) {
            m.hood(O, -0.05, bar(0.16, 0.3), 0.05); m.hood(O, 0.35, rect(0.12, 0.14), 0.05);
            m.course(-hb, hb, 11.3, COURSE.map(p => [p[0] * 0.7, p[1] * 0.7])); m.course(-hb, hb, 15, COURSE.map(p => [p[0] * 0.7, p[1] * 0.7]));
            const n = 5, w = (bay - 1.1) / n;
            for (let i = 0; i < n; i++) {
              const u = -hb + 0.55 + (i + 0.5) * w;
              m.use(MAT.dark, () => m.quad([u - w * 0.4, 11.6, 0.02], [u + w * 0.4, 11.6, 0.02], [u + w * 0.4, 13.5, 0.02], [u - w * 0.4, 13.5, 0.02], [0, 0, 1], 9));
              m.sweep([[u - w / 2, 11.6, 0.12], ...arch(w, 13.2, 1, 4).map(p => [p[0] + u, p[1], 0.12]), [u + w / 2, 11.6, 0.12]], [0, 0, 1], rect(0.07, 0.12));
            }
          }
        });
      });
    };
    D.bays.forEach((z, k) => { sideBay(z, 1, k); sideBay(z, -1, k + 2); });

    // Piers and wall shafts on the bay lines, with the outside pinnacles above them.
    for (const z of [28, 21.4, 14.8, 8.2, 1.6, -5, -18, -24.6, -31.2]) for (const s of [-1, 1]) {
      const x = s * (W1 - T / 2), corner = z === -5 || z === -18;
      m.use(MAT.inner, () => {
        m.prism(x, z, 0, 0.9, 1.35, 1.25, 8, { rot: 0.3927 });
        m.prism(x, z, 0.9, 7, corner ? 1.15 : 0.95, corner ? 1.15 : 0.95, 12, { smooth: true });
        if (hi) for (let q = 0; q < 8; q++) { const a = q / 8 * 6.28318; m.prism(x + Math.cos(a) * 1.0, z + Math.sin(a) * 1.0, 0.9, 6.9, 0.17, 0.17, 6, { smooth: true }); }
        m.prism(x, z, 6.7, 7.4, 1.0, 1.45, 8, { rot: 0.3927 });
        for (const q of hi ? [-0.42, 0, 0.42] : [0]) m.prism(s * (W1 - T - 0.06 - (q ? 0 : 0.12)), z + q, 7, D.vault, q ? 0.14 : 0.2, q ? 0.14 : 0.2, 7, { smooth: true });
        m.prism(s * (W1 - T - 0.1), z, D.vault - 0.5, D.vault + 0.15, 0.4, 0.72, 8);
      });
      if (!corner && z !== 28) {
        m.box(s * 6.4 - 0.55, 15, z - 0.55, s * 6.4 + 0.55 + s * 0.35, 28.4, z + 0.55, 'd');
        m.pinnacle(s * 6.75, z, 28.4, 1.15, 7.6, hi);
      }
      if (!corner) { m.box(s * 12 - 0.6 + s * 0.5, 0, z - 0.6, s * 12 + 0.6 + s * 0.5, 11.6, z + 0.6, 'd'); m.pinnacle(s * 12.5, z, 11.6, 1.05, 5.2, hi); }
    }

    // Vaults. Two crossing pointed barrels; the ceiling is the higher of the two.
    const prof = (t, k = 0.95) => { t = Math.min(1, Math.abs(t)); const R = k * 2, c = R - 1; return Math.sqrt(Math.max(0, R * R - (t + c) ** 2)) / Math.sqrt(R * R - c * c); };
    const vaultBay = (x, z, a, b, ys, H, n) => {
      const y = (u, v) => ys + H * Math.max(prof(u), prof(v));
      m.use(MAT.vault, () => {
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const u = -1 + 2 * i / n, v = -1 + 2 * j / n, d = 2 / n, P = (p, q) => [x + p * a, y(p, q), z + q * b];
          const A = P(u, v), B = P(u + d, v), C = P(u + d, v + d), E = P(u, v + d);
          if ((u + d / 2) * (v + d / 2) > 0) { m.tri(A, B, C, [0, -1, 0]); m.tri(A, C, E, [0, -1, 0]); } else { m.tri(A, B, E, [0, -1, 0]); m.tri(B, C, E, [0, -1, 0]); }
        }
      });
      m.use(MAT.inner, () => {
        const r = bar(a > 4 ? 0.17 : 0.12, a > 4 ? 0.17 : 0.12), N = 14;
        for (const s of [1, -1]) {
          const pts = [], nn = V.norm(V.cross([a, 0, s * b], [0, 1, 0]));
          for (let i = 0; i <= N; i++) { const t = -1 + 2 * i / N; pts.push([x + t * a, ys + H * prof(t) - 0.08, z + t * s * b]); }
          m.sweep(pts, nn, r);
        }
        const tr = []; for (let i = 0; i <= N; i++) { const t = -1 + 2 * i / N; tr.push([x + t * a, ys + H * prof(t) - 0.1, z + b]); }
        m.sweep(tr, [0, 0, 1], bar(a > 4 ? 0.26 : 0.16, a > 4 ? 0.36 : 0.2));
      });
      if (hi && a > 4) m.use(MAT.metal, () => m.prism(x, z, ys + H - 0.5, ys + H - 0.12, 0.12, 0.5, 8, { cap: false }));
    };
    const a1 = W1 - T, H1 = D.crown - D.vault;
    for (const z of [...D.bays, 31.3]) vaultBay(0, z, a1, hb, D.vault, H1, hi ? 12 : 4);
    vaultBay(0, -11.5, a1, 6.5, D.vault, H1, hi ? 14 : 4);
    if (hi) for (const z of D.bays) for (const s of [-1, 1]) vaultBay(s * (W1 + W2 - 1) / 2, z, (W2 - 1 - W1) / 2, hb, 6.6, 3.7, 6);

    // Floor and pews.
    m.use(MAT.floor, () => { m.quad([-12, 0, 37], [12, 0, 37], [12, 0, D.apse], [-12, 0, D.apse], [0, 1, 0], hi ? 2 : 8); m.quad([-20, 0, -5.5], [20, 0, -5.5], [20, 0, -17.5], [-20, 0, -17.5], [0, 1, 0], 3); });
    if (hi) m.use(MAT.wood, () => {
      for (let z = 23; z > -3; z -= 1.35) for (const s of [-1, 1]) {
        const x0 = s > 0 ? 1.15 : -4.75, x1 = s > 0 ? 4.75 : -1.15, q = m.seg; m.seg = 4;
        m.box(x0, 0.42, z - 0.25, x1, 0.5, z + 0.25); m.box(x0, 0.5, z + 0.25, x1, 1.0, z + 0.31); for (const x of [x0, x1]) m.box(x - 0.05, 0, z - 0.3, x + 0.05, 1.06, z + 0.33); m.seg = q;
      }
    });
    // Coronas: iron rings of candles, one per bay.
    if (hi) for (const z of [...D.bays.slice(0, 5), -11.5, -21.3, -27.9]) {
      m.use(MAT.metal, () => {
        const p = []; for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28318; p.push([Math.cos(a) * 1.7, 12, z + Math.sin(a) * 1.7]); }
        m.sweep(p, [0, 1, 0], rect(0.05, 0.13), true);
        for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28318; m.sweep([[Math.cos(a) * 1.7, 12.1, z + Math.sin(a) * 1.7], [0, 14.4, z]], V.norm([-Math.sin(a), 0, Math.cos(a)]), rect(0.025, 0.025)); }
        m.sweep([[0, 14.4, z], [0, D.crown, z]], [1, 0, 0], rect(0.03, 0.03));
      });
      m.use(MAT.lamp, () => { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28318; m.prism(Math.cos(a) * 1.7, z + Math.sin(a) * 1.7, 12.12, 12.62, 0.055, 0.03, 5); } });
    }

    // High roof, ridge cresting, crossing.
    m.use(MAT.roof, () => {
      for (const s of [-1, 1]) {
        m.quad([s * 6.9, 28.3, 36.4], [s * 6.9, 28.3, D.apse], [0, ridge, D.apse], [0, ridge, 36.4], [s, 0.5, 0]);
        for (const q of [-1, 1]) m.quad([s * 20, 28.3, -11.5 + q * 6.9], [0, 28.3, -11.5 + q * 6.9], [0, ridge, -11.5], [s * 20, ridge, -11.5], [0, 0.5, q]);
      }
      m.box(-0.14, ridge - 0.1, D.apse, 0.14, ridge + 0.35, 36.4, 'd'); m.box(-20, ridge - 0.1, -11.64, 20, ridge + 0.35, -11.36, 'd');
      if (hi) {
        for (let z = 35.6; z > -31; z -= 1.3) if (Math.abs(z + 11.5) > 3) { m.taper(0, z, ridge + 0.35, ridge + 1.15, 0.05, 0.28, 0.02, 0.03); }
        for (let x = 4; x < 20; x += 1.3) for (const s of [-1, 1]) m.taper(s * x, -11.5, ridge + 0.35, ridge + 1.15, 0.28, 0.05, 0.03, 0.02);
        // Lucarnes.
        for (const z of D.bays) for (const s of [-1, 1]) m.wall([s * 4.6, 0, z], [s, 0, 0], () => {
          m.box(-0.5, 31.4, -2, 0.5, 33.2, 0.25, 'bd'); m.quad([-0.65, 33.2, 0.35], [0, 34.7, 0.35], [0, 34.7, -2.4], [-0.65, 33.2, -2.4], [-1, 0.5, 0]); m.quad([0.65, 33.2, 0.35], [0, 34.7, 0.35], [0, 34.7, -2.4], [0.65, 33.2, -2.4], [1, 0.5, 0]); m.tri([-0.65, 33.2, 0.3], [0.65, 33.2, 0.3], [0, 34.7, 0.3], [0, 0, 1]);
        });
      }
    });

    // Fleche over the crossing: open lantern stage under a needle.
    const fl = [0, -11.5];
    m.prism(...fl, ridge - 3.5, ridge + 1.6, 2.1, 1.9, 8, { rot: 0.3927 });
    for (let q = 0; q < 8; q++) {
      const a = q / 8 * 6.28318 + 0.3927, cx = Math.cos(a), cz = Math.sin(a);
      m.taper(fl[0] + cx * 1.65, fl[1] + cz * 1.65, ridge + 1.6, ridge + 7, 0.17, 0.17, 0.15, 0.15);
      if (hi) { m.pinnacle(fl[0] + cx * 1.95, fl[1] + cz * 1.95, ridge + 6.2, 0.42, 3.6, false); }
    }
    m.prism(...fl, ridge + 6.6, ridge + 7.4, 1.75, 2.0, 8, { rot: 0.3927, cap: true });
    m.use(MAT.roof, () => m.prism(...fl, ridge + 7.2, 66, 1.5, 0.07, 8, { rot: 0.3927 }));
    if (hi) for (let q = 0; q < 8; q++) { const a = q / 8 * 6.28318 + 0.3927; for (let y = ridge + 8.5; y < 64; y += 1.25) { const r = 1.5 * (66 - y) / (66 - ridge - 7.2) + 0.05; m.crocket([fl[0] + Math.cos(a) * r, y, fl[1] + Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], 0.24); } }
    m.use(MAT.metal, () => { m.prism(...fl, 66, 68.6, 0.07, 0.05, 6); m.box(-0.75, 67.5, fl[1] - 0.05, 0.75, 67.65, fl[1] + 0.05); });

    // Transept arms.
    for (const s of [-1, 1]) {
      const O = D.trans;
      m.wall([s * 20, 0, -11.5], [s, 0, 0], () => {
        m.wallArch(-6.5, 6.5, 0, top, O, 1.4, { inner: MAT.inner, grow: hi ? 0.5 : 0 });
        m.pane(O, -0.9, cell(4 + (s > 0 ? 1 : 2)));
        if (hi) { m.tracery(O, -0.8, 6, 0.15); m.hood(O, 0.7, rect(0.16, 0.26), 0.12); m.hood(O, 1.15, rect(0.1, 0.16), 0.12); }
        m.box(-6.5, 0, 0, 6.5, 1.1, 0.35, 'bd'); m.course(-6.5, 6.5, 5.6, COURSE); m.course(-6.5, 6.5, 27.7, BIG);
        // Blind arcade under the window.
        if (hi) for (let i = 0; i < 9; i++) { const u = -5.6 + i * 1.4; m.sweep([[u - 0.7, 1.2, 0.12], ...arch(1.4, 3.7, 1, 5).map(p => [p[0] + u, p[1], 0.12]), [u + 0.7, 1.2, 0.12]], [0, 0, 1], rect(0.09, 0.14)); if (i % 2) m.saint(u, 1.3, 0.35, 2.2, i); }
        // Gable.
        m.tri([-6.5, top, 0], [6.5, top, 0], [0, ridge + 0.6, 0], [0, 0, 1]);
        if (hi) { m.ring(0, 32.2, 0.05, 2.1, rect(0.16, 0.2), 18); m.ring(0, 32.2, 0.05, 1.2, rect(0.1, 0.16), 14); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28318; m.ring(Math.cos(a) * 1.62, 32.2 + Math.sin(a) * 1.62, 0.05, 0.4, rect(0.06, 0.12), 8); } }
        m.use(MAT.dark, () => m.quad([-1.4, 30.8, 0.03], [1.4, 30.8, 0.03], [1.4, 33.6, 0.03], [-1.4, 33.6, 0.03], [0, 0, 1], 9));
        m.gablet(0, top, ridge + 1.6, 7, 0.1, 0.26, hi);
        m.balustrade(-6.5, 6.5, 28, 1.3, 0.35, hi);
      });
      for (const q of [-1, 1]) {
        m.wall([s * 16, 0, -11.5 + q * 6.5], [0, 0, q], () => {
          const L = { c: 0, w: 3, sill: 16, s: 21.5, k: 1, n: 6 };
          m.wallArch(-4, 4, 0, top, L, 1.2, { inner: MAT.inner }); m.pane(L, -0.6, cell(4 + (q + 1)));
          if (hi) { m.tracery(L, -0.5, 2, 0.12); m.hood(L, 0.4, rect(0.12, 0.2), 0.1); }
          m.course(-4, 4, 15.5, COURSE); m.course(-4, 4, 27.7, BIG); m.balustrade(-4, 4, 28.1, 1.3, 0.2, hi); m.box(-4, 0, 0, 4, 1.1, 0.35, 'bd');
        });
        // Corner turret.
        m.prism(s * 20, -11.5 + q * 6.6, 0, 30, 1.35, 1.2, 8, { rot: 0.3927 });
        if (hi) for (const y of [5.6, 15.5, 27.7]) m.prism(s * 20, -11.5 + q * 6.6, y - 0.2, y + 0.25, 1.6, 1.45, 8, { rot: 0.3927, cap: true });
        m.prism(s * 20, -11.5 + q * 6.6, 30, 30.6, 1.5, 1.5, 8, { rot: 0.3927, cap: true });
        m.prism(s * 20, -11.5 + q * 6.6, 30.6, 41, 1.15, 0.06, 8, { rot: 0.3927 });
        if (hi) { for (let c = 0; c < 8; c++) { const a = c / 8 * 6.28318 + 0.3927; for (let y = 31.4; y < 40; y += 1.0) { const r = 1.15 * (41 - y) / 10.4; m.crocket([s * 20 + Math.cos(a) * r, y, -11.5 + q * 6.6 + Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], 0.24); } } m.finial(s * 20, 40.8, -11.5 + q * 6.6, 0.7); }
      }
      m.use(MAT.inner, () => { for (let i = 0; i < 1; i++) vaultBay(s * 12.4, -11.5, 7, 6.4, D.vault, H1, hi ? 10 : 4); });
    }

    // Apse and ambulatory: five sides of a decagon.
    for (let i = 0; i < 5; i++) {
      const t0 = i * Math.PI / 5, t1 = (i + 1) * Math.PI / 5, tm = (t0 + t1) / 2, o = [Math.cos(tm), 0, -Math.sin(tm)], ap = Math.cos(Math.PI / 10), hs = Math.sin(Math.PI / 10);
      const C = { c: 0, w: 2.7, sill: 14.5, s: 22, k: 1.05, n: 7 }, r = W1, R = W2 + 0.6;
      m.wall([o[0] * r * ap, 0, D.apse + o[2] * r * ap], o, () => {
        const h = r * hs;
        m.wallArch(-h, h, 13, top, C, 1.0, { inner: MAT.inner }); m.pane(C, -0.55, cell(4 + i % 4));
        if (hi) { m.tracery(C, -0.45, 2, 0.12); m.hood(C, 0.35, rect(0.12, 0.2), 0.1); }
        m.course(-h, h, 27.7, BIG); m.balustrade(-h, h, 28.1, 1.3, 0.2, hi); m.gablet(0, 24, 31, h * 0.95, 0.25, hi ? 0.17 : 0.22, hi);
        m.use(MAT.inner, () => m.wallArch(-h, h, 0, 13, { c: 0, w: 2.6, sill: 0, s: 7.5, k: 1.1, n: 6 }, 1.0));
        m.use(MAT.roof, () => m.tri([-h * 1.06, 28.3, 0.35], [h * 1.06, 28.3, 0.35], [0, ridge, -r * ap], [0, 1, 1]));
        m.use(MAT.vault, () => m.tri([-h * 0.85, D.vault + 2, -1.0], [h * 0.85, D.vault + 2, -1.0], [0, D.crown, -r * ap], [0, -1, -0.5]));
        m.use(MAT.inner, () => m.sweep([[h * 0.85, D.vault + 1.4, -1.0], [h * 0.45, D.crown - 1.5, -r * ap * 0.6], [0, D.crown - 0.1, -r * ap]], V.norm([r * ap, 0, h]), bar(0.14, 0.14)));
      });
      m.wall([o[0] * R * ap, 0, D.apse + o[2] * R * ap], o, () => {
        const h = R * hs, A = { ...D.aisle, w: 4 };
        m.wallArch(-h, h, 0, 11, A, 1.0, { inner: MAT.inner }); m.pane(A, -0.6, cell(i % 4));
        if (hi) { m.tracery(A, -0.5, 4, 0.12); m.hood(A, 0.4, rect(0.12, 0.2), 0.1); }
        m.box(-h, 0, 0, h, 1.1, 0.35, 'bd'); m.course(-h, h, 2.5, COURSE); m.course(-h, h, 10.9, BIG); m.balustrade(-h, h, 11.25, 1.15, 0.12, hi); m.gablet(0, 8.6, 15, 2.8, 0.22, hi ? 0.17 : 0.22, hi);
        m.use(MAT.roof, () => m.quad([-h, 11.25, 0.05], [h, 11.25, 0.05], [h * W1 / R, 14.6, -(R - W1) * ap], [-h * W1 / R, 14.6, -(R - W1) * ap], [0, 2, 1]));
      });
      if (i < 4) { const v = [Math.cos(t1), 0, -Math.sin(t1)]; m.pinnacle(v[0] * (R + 0.2), D.apse + v[2] * (R + 0.2), 0, 1.3, 17, hi); m.pinnacle(v[0] * 6.8, D.apse + v[2] * 6.8, 15, 1.1, 20.5, hi); }
      m.use(MAT.floor, () => m.tri([0, 0, D.apse], [Math.cos(t0) * R, 0, D.apse - Math.sin(t0) * R], [Math.cos(t1) * R, 0, D.apse - Math.sin(t1) * R], [0, 1, 0]));
    }
    // Altar, and the light over it.
    if (hi) {
      m.use(MAT.inner, () => { m.box(-3.5, 0, -33.5, 3.5, 0.3, -28.5, 'd'); m.box(-2.6, 0.3, -33, 2.6, 0.6, -29.5, 'd'); m.box(-1.5, 0.6, -32.2, 1.5, 1.7, -31.2, 'd'); });
      m.use(MAT.lamp, () => { for (const x of [-1.2, -0.8, 0.8, 1.2]) m.prism(x, -31.7, 1.72, 2.5, 0.05, 0.04, 5); m.prism(0, -31.0, 6, 6.6, 0.16, 0.1, 8, { cap: true }); });
      m.use(MAT.metal, () => { m.box(-0.06, 1.7, -31.76, 0.06, 3.6, -31.64); m.box(-0.5, 2.9, -31.75, 0.5, 3.02, -31.65); m.sweep([[0, 6.6, -31], [0, 24, -31]], [1, 0, 0], rect(0.025, 0.025)); });
    }

    // West front.
    const tower = s => {
      const cx = s * 11, cz = 33, h = 5;
      const faces = [[0, 0, 1], [s, 0, 0], [-s, 0, 0], [0, 0, -1]];
      faces.forEach((o, f) => m.wall([cx + o[0] * h, 0, cz + o[2] * h], o, () => {
        const lowGlass = f < 2;
        // Lower stage.
        if (f === 0) {
          const Pq = { c: 0, w: 3.2, sill: 0, s: 4.6, k: 1, n: 8 };
          m.panel(-h, h, 0, 12.5, { ...Pq, w: 6.4 }, 0, 1);
          for (let i = 0; i < 4; i++) { const w = 6.4 - i * 0.8, q = { ...Pq, w }, z = -i * 0.55; m.reveal({ ...Pq, w: i < 3 ? w - 0.0 : w }, z, z - 0.55); m.panel(-w / 2, w / 2, 0, 4.6 + EV.rise(w, 1), { ...Pq, w: w - 0.8 }, z - 0.55, 1); if (hi) m.hood(q, -0.12, bar(0.13, 0.13), z - 0.05); }
          m.use(MAT.wood, () => m.quad([-1.7, 0, -2.6], [1.7, 0, -2.6], [1.7, 8.4, -2.6], [-1.7, 8.4, -2.6], [0, 0, 1]));
          m.gablet(0, 8.0, 14.6, 3.7, 0.5, hi ? 0.2 : 0.26, hi, true);
          if (hi) for (const q of [-1, 1]) for (let i = 0; i < 3; i++) { m.saint(q * (3.0 - i * 0.4), 1.6, -0.25 - i * 0.55, 2.3, i * 3 + q); m.prism(q * (3.0 - i * 0.4), -0.25 - i * 0.55, 0, 1.6, 0.22, 0.26, 6, { cap: true }); }
        } else if (f === 1) {
          const L = { c: 0, w: 3.4, sill: 3, s: 7, k: 1, n: 6 };
          m.wallArch(-h, h, 0, 12.5, L, 1.2, { back: false }); m.pane(L, -0.6, cell(3)); if (hi) { m.tracery(L, -0.5, 2, 0.12); m.hood(L, 0.45, rect(0.12, 0.2), 0.1); }
        } else m.quad([-h, 0, 0], [h, 0, 0], [h, 12.5, 0], [-h, 12.5, 0], [0, 0, 1]);
        m.course(-h, h, 12.6, BIG);
        // Arcaded gallery with standing figures.
        m.quad([-h, 12.5, 0], [h, 12.5, 0], [h, 16.4, 0], [-h, 16.4, 0], [0, 0, 1]);
        if (hi && f < 2) for (let i = 0; i < 6; i++) { const u = -4.1 + i * 1.64; m.sweep([[u - 0.8, 13, 0.3], ...arch(1.6, 15.1, 0.9, 5).map(p => [p[0] + u, p[1], 0.3]), [u + 0.8, 13, 0.3]], [0, 0, 1], rect(0.09, 0.16)); m.saint(u, 13, 0.25, 2.1, i * 2 + f); }
        m.course(-h, h, 16.4, BIG);
        // Tall window stage.
        const L2 = { c: 0, w: 4.4, sill: 17.6, s: 23, k: 1, n: 8 };
        if (lowGlass) { m.wallArch(-h, h, 16.4, 28.4, L2, 1.2, { back: false, grow: hi ? 0.4 : 0 }); m.pane(L2, -0.8, cell(4 + (s > 0 ? 0 : 3))); if (hi) { m.tracery(L2, -0.7, 4, 0.13); m.hood(L2, 0.65, rect(0.14, 0.22), 0.1); } }
        else m.quad([-h, 16.4, 0], [h, 16.4, 0], [h, 28.4, 0], [-h, 28.4, 0], [0, 0, 1]);
        m.course(-h, h, 28.4, BIG);
        // Belfry: open lancets.
        for (const q of [-1, 1]) {
          const B = { c: q * 1.75, w: 2.1, sill: 31, s: 41, k: 1.05, n: 7 };
          m.wallArch(q < 0 ? -h : 0, q < 0 ? 0 : h, 28.4, 46.5, B, 1.1, { inner: MAT.stone, grow: hi ? 0.25 : 0 });
          if (hi) { m.hood(B, 0.42, rect(0.12, 0.2), 0.1, 9); for (let y = 31.5; y < 34; y += 0.6) m.use(MAT.wood, () => m.box(q * 1.75 - 1.05, y, -0.9, q * 1.75 + 1.05, y + 0.08, -0.45)); m.sweep([[q * 1.75, 34, -0.6], [q * 1.75, 42.6, -0.6]], [0, 0, 1], bar(0.08, 0.12)); m.ring(q * 1.75, 41.6, -0.6, 0.55, bar(0.08, 0.1), 10); }
          m.gablet(q * 1.75, 42.2, 48.4, 1.6, 0.25, hi ? 0.14 : 0.2, hi);
        }
        m.course(-h, h, 46.4, BIG); m.balustrade(-h, h, 46.9, 1.5, 0.25, hi);
      }));
      // Clasping corner buttresses, stepping in as they rise.
      for (const qx of [-1, 1]) for (const qz of [-1, 1]) {
        const steps = [[0, 1.35, 2.0], [12.6, 1.2, 1.7], [16.4, 1.05, 1.45], [28.4, 0.9, 1.15], [40, 0.75, 0.85]], X = cx + qx * h, Z = cz + qz * h;
        for (let i = 0; i < steps.length; i++) {
          const [y, w, d] = steps[i], y1 = i < 4 ? steps[i + 1][0] : 47.5;
          m.box(X - w * 0.6 + qx * d * 0.4, y, Z - w * 0.55, X + w * 0.6 + qx * d * 0.4, y1, Z + w * 0.55, 'd'); m.box(X - w * 0.55, y, Z - w * 0.6 + qz * d * 0.4, X + w * 0.55, y1, Z + w * 0.6 + qz * d * 0.4, 'd');
          if (hi && i > 0) for (const [dx, dz] of [[qx, 0], [0, qz]]) m.pinnacle(X + dx * (d * 0.4 + w * 0.72), Z + dz * (d * 0.4 + w * 0.72), y - 0.4, 0.62, 5.2, false);
        }
        m.pinnacle(X + qx * 0.2, Z + qz * 0.2, 47, 1.7, 11, hi);
      }
      m.use(MAT.roof, () => m.quad([cx - h, 46.8, cz - h], [cx + h, 46.8, cz - h], [cx + h, 46.8, cz + h], [cx - h, 46.8, cz + h], [0, 1, 0]));
      m.use(MAT.wood, () => m.quad([cx - h, 30.2, cz - h], [cx + h, 30.2, cz - h], [cx + h, 30.2, cz + h], [cx - h, 30.2, cz + h], [0, 1, 0]));
      m.use(MAT.wood, () => { m.box(cx - 4, 42.2, cz - 0.3, cx + 4, 42.9, cz + 0.3); });
      if (s < 0) {
        // The one finished spire.
        const y0 = 47, y1 = 76;
        m.prism(cx, cz, y0, y1, 4.3, 0.1, 8, { rot: 0.3927 });
        for (let q = 0; q < 8; q++) {
          const a = q / 8 * 6.28318 + 0.3927, c = Math.cos(a), d = Math.sin(a);
          m.sweep([[cx + c * 4.35, y0, cz + d * 4.35], [cx + c * 0.12, y1, cz + d * 0.12]], [-d, 0, c], rect(0.14, 0.14));
          if (hi) for (let y = y0 + 1.5; y < y1 - 1; y += 1.35) { const r = 4.3 * (y1 - y) / (y1 - y0) + 0.18; m.crocket([cx + c * r, y, cz + d * r], [c, 0, d], 0.42); }
        }
        for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2, o = [Math.cos(a), 0, Math.sin(a)]; for (const [y, w, hh] of [[49, 1.5, 5.4], [58, 0.95, 3.6]]) { const r = 4.3 * (y1 - y) / (y1 - y0) * 0.92; m.wall([cx + o[0] * r, y, cz + o[2] * r], o, () => { m.box(-w / 2, -0.6, -2, w / 2, hh * 0.5, 0.25, 'bd'); m.gablet(0, hh * 0.5, hh, w * 0.62, 0.25, 0.1, false); m.tri([-w / 2, hh * 0.5, 0.2], [w / 2, hh * 0.5, 0.2], [0, hh * 0.95, 0.2], [0, 0, 1]); m.quad([-w / 2, hh * 0.5, 0.2], [0, hh, 0.2], [0, hh, -2.2], [-w / 2, hh * 0.5, -2.2], [-1, 0.6, 0]); m.quad([w / 2, hh * 0.5, 0.2], [0, hh, 0.2], [0, hh, -2.2], [w / 2, hh * 0.5, -2.2], [1, 0.6, 0]); m.use(MAT.dark, () => m.quad([-w * 0.3, 0, 0.27], [w * 0.3, 0, 0.27], [w * 0.3, hh * 0.45, 0.27], [-w * 0.3, hh * 0.45, 0.27], [0, 0, 1], 9)); }); } }
        m.use(MAT.metal, () => { m.prism(cx, cz, y1 - 0.2, y1 + 3.4, 0.12, 0.05, 6); m.box(cx - 0.9, y1 + 1.9, cz - 0.05, cx + 0.9, y1 + 2.05, cz + 0.05); });
        // The weathercock is a fish.
        m.use(MAT.metal, () => { const f = [[-1.5, 0.55], [-1.05, 0.06], [-0.4, 0.28], [0.3, 0.34], [0.95, 0.12], [1.15, 0], [0.95, -0.12], [0.3, -0.32], [-0.4, -0.24], [-1.05, -0.04], [-1.5, -0.5], [-1.3, 0]]; for (let i = 0; i < 12; i++) { const a = f[i], b = f[(i + 1) % 12]; for (const q of [-1, 1]) m.tri([cx + a[0], y1 + 3.7 + a[1], cz + q * 0.02], [cx + b[0], y1 + 3.7 + b[1], cz + q * 0.02], [cx - 0.2, y1 + 3.7, cz + q * 0.1], [0, 0, q]); } });
      }
    };
    tower(-1); tower(1);
    // Centre of the front, set between the towers.
    m.wall([0, 0, 37.4], [0, 0, 1], () => {
      const w = 6, P = { c: 0, w: D.door.w, sill: 0, s: 5.2, k: 1, n: 9 }, W = 9.6;
      m.panel(-w, w, 0, 13.4, { ...P, w: W, s: 4.4 }, 0.6, 1);
      for (let i = 0; i < 5; i++) {
        const q = { ...P, w: W - i * 0.92, s: 4.4 + i * 0.16 }, r = { ...P, w: W - (i + 1) * 0.92, s: 4.4 + (i + 1) * 0.16 }, z = 0.6 - i * 0.6;
        m.reveal(q, z, z - 0.6);
        m.panel(-q.w / 2 - 0.05, q.w / 2 + 0.05, 0, q.s + EV.rise(q.w, 1) + 0.1, r, z - 0.6, 1);
        if (hi) { m.hood(q, -0.14, bar(0.15, 0.15), z - 0.06); for (const s of [-1, 1]) { const x = s * (q.w / 2 - 0.42); m.prism(x, z - 0.32, 0, 1.7, 0.26, 0.3, 6, { cap: true }); m.saint(x, 1.7, z - 0.3, 2.5, i * 2 + s); m.prism(x, z - 0.3, 4.42, 4.6, 0.3, 0.36, 6); m.prism(x, z - 0.3, 4.6, 5.5, 0.34, 0.03, 6); } }
      }
      m.use(MAT.inner, () => m.panel(-w, w, 0, 14, P, -3, -1));
      m.gablet(0, 9.0, 15.9, 4.6, 1.0, hi ? 0.24 : 0.32, hi, true);
      m.course(-w, w, 13.4, BIG, 0.6); m.quad([-w, 13.6, 0.7], [w, 13.6, 0.7], [w, 13.6, 0], [-w, 13.6, 0], [0, 1, 0]);
      // Rose wall: square panel with a round hole.
      const R = 5.55, yc = D.rose.y, N = 40;
      for (let i = 0; i < N; i++) {
        const a = i / N * 6.28318, b = (i + 1) / N * 6.28318, e = t => { const c = Math.cos(t), s = Math.sin(t), y = s > 0 ? 28.4 - yc : yc - 13.4, k = Math.min(w / Math.max(1e-6, Math.abs(c)), y / Math.max(1e-6, Math.abs(s))); return [c * k, yc + s * k, 0]; };
        const c = t => [Math.cos(t) * R, yc + Math.sin(t) * R, 0], c2 = t => [Math.cos(t) * 5.0, yc + Math.sin(t) * 5.0, -0.6], c3 = t => [Math.cos(t) * 5.0, yc + Math.sin(t) * 5.0, -1.4], inw = [-Math.cos(a), -Math.sin(a), 0.5];
        m.quad(c(a), c(b), e(b), e(a), [0, 0, 1]); m.quad(c(a), c(b), c2(b), c2(a), inw); m.quad(c2(a), c2(b), c3(b), c3(a), inw);
        m.use(MAT.inner, () => m.quad([Math.cos(a) * 5, yc + Math.sin(a) * 5, -1.4], [Math.cos(b) * 5, yc + Math.sin(b) * 5, -1.4], [e(b)[0], e(b)[1], -1.4], [e(a)[0], e(a)[1], -1.4], [0, 0, -1]));
      }
      if (hi) { m.ring(0, yc, 0.05, 5.7, rect(0.14, 0.24), 48); for (const s of [-1, 1]) m.ring(s * 4.9, yc + 5.6, 0.02, 0.62, rect(0.09, 0.14), 10); }
      m.course(-w, w, 28.4, BIG);
      // Open screen in front of the gable.
      for (let i = 0; i < 6; i++) { const u = -5 + i * 2; m.sweep([[u - 1, 28.8, 0.1], ...arch(2, 33.2, 1.1, hi ? 7 : 4).map(p => [p[0] + u, p[1], 0.1]), [u + 1, 28.8, 0.1]], [0, 0, 1], bar(0.13, 0.2)); if (hi) { m.ring(u, 34.3, 0.1, 0.42, bar(0.07, 0.12), 10); m.sweep([[u, 28.8, 0.1], [u, 33.6, 0.1]], [0, 0, 1], bar(0.07, 0.1)); } }
      m.box(-w, 35.6, -0.1, w, 36.1, 0.35); m.balustrade(-w, w, 36.1, 1.2, 0.12, hi);
      m.tri([-6.5, 28.3, -1], [6.5, 28.3, -1], [0, ridge + 0.8, -1], [0, 0, 1]); m.gablet(0, 28.3, ridge + 1.6, 6.8, -0.9, 0.24, hi);
    });

    // Gargoyles, which are fish.
    if (hi) for (const s of [-1, 1]) for (const z of [28, 21.4, 14.8, 8.2, 1.6, -24.6, -31.2]) for (const [x, y, L] of [[7.6, 28, 2.1], [13, 11.2, 1.7]]) m.with(M.mul(M.trans(s * x, y, z), M.rotY(s > 0 ? 0 : Math.PI)), () => {
      const r = [0.3, 0.42, 0.4, 0.3, 0.34, 0.12], q = [0, 0.3, 0.55, 0.8, 0.93, 1];
      for (let i = 0; i < 5; i++) for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28318, b = (k + 1) / 6 * 6.28318, P = (j, t) => [q[j] * L, 0.1 + q[j] * 0.35 + Math.sin(t) * r[j] * 0.75, Math.cos(t) * r[j] * 0.55]; m.quad(P(i, a), P(i, b), P(i + 1, b), P(i + 1, a), [0, Math.sin((a + b) / 2), Math.cos((a + b) / 2)], 9); }
      m.tri([L * 0.2, 0.5, 0], [L * 0.6, 0.6, 0], [L * 0.3, 1.0, 0], [0, 0, 1]); m.tri([L * 0.2, 0.5, 0], [L * 0.6, 0.6, 0], [L * 0.3, 1.0, 0], [0, 0, -1]);
    });

    // Footings: what a building looks like from below once it has pulled itself out of the ground.
    m.use(MAT.rubble, () => {
      const rnd = EV.rng(7);
      m.quad([-12.6, -0.6, 38], [12.6, -0.6, 38], [12.6, -0.6, -31.2], [-12.6, -0.6, -31.2], [0, -1, 0], 2.4);
      m.quad([-20.6, -0.6, -5], [20.6, -0.6, -5], [20.6, -0.6, -18], [-20.6, -0.6, -18], [0, -1, 0], 2.4);
      const foot = (x0, z0, x1, z1) => {
        const n = Math.max(1, Math.round(Math.max(x1 - x0, z1 - z0) / 1.9)), dx = x1 - x0 > z1 - z0;
        for (let i = 0; i < n; i++) {
          const a = i / n, b = (i + 1) / n, d = 1.5 + rnd() * 2.4, e = rnd() * 0.25;
          dx ? m.box(x0 + (x1 - x0) * a, -d, z0 - e, x0 + (x1 - x0) * b, 0, z1 + e, 't') : m.box(x0 - e, -d, z0 + (z1 - z0) * a, x1 + e, 0, z0 + (z1 - z0) * b, 't');
        }
      };
      for (const s of [-1, 1]) { foot(s * 12 - 0.9, -31, s * 12 + 0.9, 28); foot(s * 6 - 0.9, -31, s * 6 + 0.9, 37); foot(s * 20 - 0.9, -18, s * 20 + 0.9, -5); foot(s > 0 ? 12 : -20, -18.8, s > 0 ? 20 : -12, -17.2); foot(s > 0 ? 12 : -20, -5.8, s > 0 ? 20 : -12, -4.2); foot(s * 11 - 5.8, 28, s * 11 + 5.8, 38.6); }
      for (const z of [21.4, 14.8, 8.2, 1.6, -5, -18, -24.6]) foot(-12, z - 0.6, 12, z + 0.6);
      foot(-6, 36.4, 6, 38.4);
      for (let i = 0; i < 10; i++) { const a = -(i + 0.5) / 10 * Math.PI; for (const r of [6, 12]) { const x = Math.cos(a) * r, z = D.apse + Math.sin(a) * r, d = 1.4 + rnd() * 2.2, h = r > 8 ? 1.9 : 1.1; m.box(x - h, -d, z - h, x + h, 0, z + h, 't'); } }
      m.lathe([[12.6, -0.6], [0.01, -0.62]], 20); 
      // Roots and lamp chains hanging out of the crypt.
      if (hi) for (let i = 0; i < 70; i++) {
        const x = (rnd() * 2 - 1) * 11.5, z = -30 + rnd() * 66, L = 1.5 + rnd() * 4, p = [];
        for (let k = 0; k <= 4; k++) p.push([x + Math.sin(k * 1.3 + i) * 0.35 * k * 0.4, -0.6 - L * k / 4, z + Math.cos(k * 1.7 + i) * 0.3 * k * 0.4]);
        m.sweep(p, [0, 0, 1], rect(0.05, 0.05));
      }
    });
    if (hi) for (const z of [24.7, 11.5, -1.7, -21.3]) for (const x of [-3, 3]) { m.use(MAT.metal, () => { m.sweep([[x, -0.6, z], [x, -3.6, z]], [0, 0, 1], rect(0.03, 0.03)); m.prism(x, z, -3.6, -3.45, 0.32, 0.1, 6); }); m.use(MAT.lamp, () => m.prism(x, z, -4.15, -3.62, 0.18, 0.26, 6, { cap: true })); }
    return m;
  };

  // The wheel of the rose window: stone tracery plus a disc of glass. Centre at the origin, facing +Z.
  EV.buildRose = hi => {
    const m = new Mesh(2), R = D.rose.r, N = [0, 0, 1], pr = bar(0.14, 0.26), th = bar(0.09, 0.18);
    m.use(MAT.rose, () => {
      const n = 48, c = m.vert([0, 0, 0], N, 0.5, 0.5);
      for (let i = 0; i <= n; i++) { const a = i / n * 6.28318531; m.vert([Math.cos(a) * R, Math.sin(a) * R, 0], N, 0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)); if (i) m.i.push(c, c + i, c + i + 1); }
    });
    m.ring(0, 0, 0.1, R + 0.03, bar(0.2, 0.36), 48); m.ring(0, 0, 0.1, R * 0.2, pr, 18); m.ring(0, 0, 0.1, R * 0.8, th, 48);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * 6.28318531, c = Math.cos(a), s = Math.sin(a), b = a + 0.2618;
      m.sweep([[c * R * 0.2, s * R * 0.2, 0.1], [c * R * 0.62, s * R * 0.62, 0.1]], N, pr);
      const w = 2 * R * 0.62 * Math.sin(0.2618), A = arch(w, 0, 1, hi ? 6 : 3).map(p => { const y = p[1] + R * 0.6, x = p[0]; return [Math.cos(b) * y - Math.sin(b) * x, Math.sin(b) * y + Math.cos(b) * x, 0.1]; });
      m.sweep(A, N, th);
      if (hi) { m.ring(c * R * 0.71, s * R * 0.71, 0.1, R * 0.075, th, 10); m.ring(Math.cos(b) * R * 0.895, Math.sin(b) * R * 0.895, 0.1, R * 0.088, th, 12); for (let k = 0; k < 3; k++) { const q = b + k * 2.0944; m.ring(Math.cos(b) * R * 0.52 + Math.cos(q) * R * 0.045, Math.sin(b) * R * 0.52 + Math.sin(q) * R * 0.045, 0.1, R * 0.04, bar(0.05, 0.12), 8); } }
    }
    return m;
  };

  // One leaf of the west door, hinged at x = 0.
  EV.buildDoor = () => {
    const m = new Mesh(2), w = D.door.w / 2, A = arch(D.door.w, 5.2, 1, 9);
    m.use(MAT.wood, () => { for (let i = 9; i < 18; i++) for (const q of [-1, 1]) m.quad([w - A[i][0], 0, q * 0.09], [w - A[i + 1][0], 0, q * 0.09], [w - A[i + 1][0], A[i + 1][1], q * 0.09], [w - A[i][0], A[i][1], q * 0.09], [0, 0, q]); m.box(w - 0.02, 0, -0.09, w, 9.4, 0.09); });
    m.use(MAT.metal, () => { for (const y of [1.4, 3.6, 5.6]) for (const q of [-1, 1]) { m.box(0.3, y, q * 0.1 - 0.02, w, y + 0.16, q * 0.1 + 0.02); m.ring(0.5, y + 0.08, q * 0.1, 0.2, rect(0.03, 0.03), 8); } });
    return m;
  };

  EV.buildBell = () => {
    const m = new Mesh(2);
    m.use(MAT.metal, () => {
      m.lathe([[1.62, -2.35], [1.5, -2.2], [1.18, -1.6], [0.98, -0.9], [0.92, -0.35], [0.72, -0.08], [0, 0]], 22);
      m.lathe([[0, -0.2], [0.8, -0.35], [0.9, -0.9], [1.1, -1.6], [1.4, -2.15], [1.62, -2.35]], 22);
      m.prism(0, 0, -2.4, -0.3, 0.13, 0.05, 6); m.prism(0, 0, -2.7, -2.3, 0.26, 0.2, 8, { cap: true });
    });
    m.use(MAT.wood, () => m.box(-1.8, 0, -0.22, 1.8, 0.5, 0.22));
    return m;
  };

  // Upper half of a leg: the flying arch. Shoulder at the origin, knee at +X * arm.
  EV.buildArm = hi => {
    const m = new Mesh(hi ? 1.5 : 4), L = D.arm, N = [0, 0, 1], w = 0.62;
    m.sweep([[0.4, 0.1, 0], [L * 0.5, 0.1, 0], [L, 0.1, 0]], N, [[0.55, 0], [0.35, w * 1.2], [-0.35, w], [-0.35, -w], [0.35, -w * 1.2]]);
    const low = []; for (let i = 0; i <= 10; i++) { const t = i / 10, a = t * 1.35; low.push([0.6 + (L - 1.0) * Math.sin(a) / Math.sin(1.35), -1.5 - 4.6 * (1 - Math.cos(a)) / (1 - Math.cos(1.35)), 0]); }
    m.sweep(low, N, rect(0.42, w * 0.9));
    if (hi) {
      for (let i = 1; i < 8; i++) { const t = i / 8, k = t * 10, j = Math.floor(k), y = low[j][1] + (low[Math.min(10, j + 1)][1] - low[j][1]) * (k - j), x = low[j][0] + (low[Math.min(10, j + 1)][0] - low[j][0]) * (k - j); m.sweep([[x, y + 0.2, 0], [x, -0.2, 0]], N, bar(0.14, 0.34)); if (i < 8) m.ring(x + 0.62, Math.min(-0.95, y * 0.42 - 0.35), 0, Math.min(0.55, (-y - 0.6) * 0.3), bar(0.1, 0.26), 12); }
      for (let x = 1.4; x < L - 1; x += 1.15) m.crocket([x, 0.62, 0], [1, 0, 0], 0.42);
    } else m.quad([0.6, -1.5, 0], [L * 0.8, -4, 0], [L * 0.8, 0, 0], [0.6, 0, 0], N);
    m.with(M.mul(M.trans(0, -0.2, -0.95), M.rotX(Math.PI / 2)), () => { m.prism(0, 0, 0, 1.9, 1.25, 1.25, 14, { cap: true }); m.with(M.scale(1, -1, 1), () => m.prism(0, 0, 0, 0.001, 1.25, 1.25, 14, { cap: true })); });
    if (hi) for (const q of [-1, 1]) { m.ring(0, -0.2, q * 0.98, 0.95, rect(0.09, 0.08), 14); m.ring(0, -0.2, q * 0.98, 0.35, rect(0.09, 0.1), 8); }
    return m;
  };

  // Lower half: the pier. Knee at the origin, foot at -Y * pier. Its last ten metres used to be underground.
  EV.buildPier = hi => {
    const m = new Mesh(hi ? 1.5 : 4), S = [[2.2, -3, 0.78, 1.15], [-3, -10.5, 0.95, 1.5], [-10.5, -20.5, 1.15, 1.95]];
    for (const [a, b, z, x] of S) {
      m.taper(0, 0, b, a, x, z, x, z); m.taper(0, 0, a, a + 0.9, x, z, x * 0.8, z * 0.8);
      m.use(MAT.stone, () => { m.taper(0, 0, b, b + 0.25, x + 0.22, z + 0.22, x + 0.22, z + 0.22); m.taper(0, 0, b + 0.25, b + 0.55, x + 0.22, z + 0.22, x, z); });
    }
    m.pinnacle(0, 0, 2.6, 2.1, 9.5, hi);
    if (hi) {
      for (const s of [-1, 1]) for (const c of [-1, 1]) m.pinnacle(s * 1.0, c * 0.66, 1.4, 0.55, 4.6, false);
      // Tabernacle with a figure on the outer face.
      m.wall([1.5, 0, 0], [1, 0, 0], () => {
        m.sweep([[-0.75, -9.8, 0.25], ...arch(1.5, -5.6, 1, 6).map(p => [p[0], p[1], 0.25]), [0.75, -9.8, 0.25]], [0, 0, 1], rect(0.12, 0.3)); m.gablet(0, -5.4, -2.2, 1.0, 0.35, 0.12, true); m.saint(0, -9.2, 0.4, 2.9, 3); m.prism(0, 0.4, -10, -9.2, 0.2, 0.55, 6, { cap: true });
      });
      for (const s of [-1, 1]) m.wall([0, 0, s * 0.96], [0, 0, s], () => { for (const u of [-0.65, 0.65]) m.sweep([[u - 0.5, -9.7, 0.03], ...arch(1.0, -4.8, 1, 5).map(p => [p[0] + u, p[1], 0.03]), [u + 0.5, -9.7, 0.03]], [0, 0, 1], rect(0.08, 0.1)); });
      for (const s of [-1, 1]) m.wall([0, 0, s * 1.16], [0, 0, s], () => { for (const u of [-0.9, 0.9]) m.sweep([[u - 0.7, -19.4, 0.03], ...arch(1.4, -13.2, 1, 5).map(p => [p[0] + u, p[1], 0.03]), [u + 0.7, -19.4, 0.03]], [0, 0, 1], rect(0.1, 0.12)); });
    }
    m.with(M.mul(M.trans(0, 0, -1.05), M.rotX(Math.PI / 2)), () => { m.prism(0, 0, 0, 2.1, 1.45, 1.45, 14, { cap: true }); m.with(M.scale(1, -1, 1), () => m.prism(0, 0, 0, 0.001, 1.45, 1.45, 14, { cap: true })); });
    if (hi) for (const q of [-1, 1]) m.ring(0, 0, q * 1.08, 1.1, rect(0.1, 0.09), 14);
    m.use(MAT.rubble, () => {
      const r = EV.rng(11);
      for (let k = 0; k < 6; k++) { const y = -20.5 - k * 1.55, g = 0.2 + k * 0.1; for (const s of [-1, 1]) for (const c of [-1, 1]) m.box(s > 0 ? 0 : -1.5 - g - r() * 0.35, y - 1.55, c > 0 ? 0 : -1.2 - g - r() * 0.3, s > 0 ? 1.5 + g + r() * 0.35 : 0, y, c > 0 ? 1.2 + g + r() * 0.3 : 0, k ? '' : 't'); }
      m.taper(0, 0, -31, -29.7, 2.3, 1.9, 2.6, 2.2); m.quad([-2.3, -31, -1.9], [2.3, -31, -1.9], [2.3, -31, 1.9], [-2.3, -31, 1.9], [0, -1, 0]);
    });
    return m;
  };
})();
