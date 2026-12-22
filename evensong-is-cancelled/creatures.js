// Everything that is not the building: the verger, the congregation, gulls, cliffs, ground grid.
(() => {
  const { V, M, MAT, Mesh, bar, rect } = EV;

  // The verger. Feet at the origin, facing +Z, lantern held out in the left hand.
  EV.buildVerger = () => {
    const m = new Mesh(9), fold = (a, j) => 1 + 0.07 * Math.sin(a * 6 + j * 0.6) * (1 - j / 10);
    m.use(MAT.cloth, () => {
      m.lathe([[0.345, 0.02], [0.32, 0.25], [0.285, 0.6], [0.2, 1.05], [0.19, 1.3], [0.1, 1.5]], 18, fold);
      m.lathe([[0.27, 1.715], [0.275, 1.73], [0.13, 1.75], [0.12, 1.79], [0.1, 1.845], [0, 1.86]], 16);
      m.lathe([[0.075, 1.49], [0.07, 1.56]], 10);
      m.sweep([[0.2, 1.36, 0], [0.32, 1.12, 0.12], [0.36, 1.12, 0.38]], V.norm([0.7, 0, -0.3]), rect(0.045, 0.045));
      m.sweep([[-0.2, 1.36, 0], [-0.34, 1.1, 0.06], [-0.36, 1.0, 0.24]], V.norm([0.7, 0, 0.3]), rect(0.055, 0.055));
    });
    // Surplice, white over the black cassock.
    m.use(MAT.linen, () => {
      m.lathe([[0.315, 0.62], [0.30, 0.8], [0.25, 1.1], [0.235, 1.28], [0.2, 1.42], [0.11, 1.505], [0.07, 1.52]], 22, (a, j) => 1 + 0.085 * Math.sin(a * 9 + j * 0.4) * (1 - j / 6));
      m.sweep([[0.17, 1.4, 0.0], [0.3, 1.16, 0.13], [0.345, 1.115, 0.3]], V.norm([0.7, 0, -0.3]), rect(0.075, 0.075)); m.sweep([[-0.17, 1.4, 0], [-0.32, 1.12, 0.06], [-0.355, 1.03, 0.2]], V.norm([0.7, 0, 0.3]), rect(0.075, 0.075));
    });
    m.use(MAT.skin, () => { m.lathe([[0.05, 1.52], [0.085, 1.58], [0.098, 1.66], [0.085, 1.74], [0, 1.77]], 10); m.box(0.32, 1.07, 0.36, 0.40, 1.16, 0.44); });
    m.use(MAT.metal, () => { m.sweep([[0.36, 1.1, 0.42], [0.36, 0.98, 0.42]], [0, 0, 1], rect(0.012, 0.012)); m.prism(0.36, 0.42, 0.92, 0.98, 0.1, 0.02, 6); m.prism(0.36, 0.42, 0.62, 0.65, 0.1, 0.1, 6, { cap: true }); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28318; m.box(0.36 + Math.cos(a) * 0.09 - 0.006, 0.65, 0.42 + Math.sin(a) * 0.09 - 0.006, 0.36 + Math.cos(a) * 0.09 + 0.006, 0.92, 0.42 + Math.sin(a) * 0.09 + 0.006); } });
    m.use(MAT.lamp, () => m.prism(0.36, 0.42, 0.66, 0.86, 0.045, 0.02, 6));
    return m;
  };
  EV.LANTERN = [0.36, 0.78, 0.42];
  // The verger's crutch, grip at the origin, foot at -Y.
  EV.buildCrutch = () => {
    const m = new Mesh(9);
    m.use(MAT.wood, () => {
      m.box(-0.13, 0.30, -0.03, 0.13, 0.36, 0.03);
      m.sweep([[-0.1, 0.3, 0], [-0.07, -0.1, 0], [0, -0.5, 0]], [0, 0, 1], rect(0.018, 0.018)); m.sweep([[0.1, 0.3, 0], [0.07, -0.1, 0], [0, -0.5, 0]], [0, 0, 1], rect(0.018, 0.018));
      m.box(-0.08, -0.03, -0.018, 0.08, 0.01, 0.018); m.box(-0.02, -1.0, -0.02, 0.02, -0.48, 0.02);
    });
    return m;
  };
  EV.buildLantern = () => { const m = new Mesh(9); m.use(MAT.metal, () => { m.prism(0, 0, -0.16, -0.1, 0.1, 0.02, 6); m.prism(0, 0, -0.46, -0.43, 0.1, 0.1, 6, { cap: true }); m.box(-0.006, -0.1, -0.006, 0.006, 0.02, 0.006); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28318; m.box(Math.cos(a) * 0.09 - 0.006, -0.43, Math.sin(a) * 0.09 - 0.006, Math.cos(a) * 0.09 + 0.006, -0.16, Math.sin(a) * 0.09 + 0.006); } }); m.use(MAT.lamp, () => m.prism(0, 0, -0.42, -0.22, 0.045, 0.02, 6)); return m; };

  // Merlangius merlangus: three fins on the back, two below, one spot behind the gill. Nose at x = 0.5.
  EV.buildFish = () => {
    const p = [], n = [], idx = [], NS = 16, NR = 14;
    const top = t => 0.108 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.8) + 0.010, bot = t => 0.092 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.56)), 0.8) + 0.010, wid = t => 0.068 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.52)), 0.75) + 0.006;
    const T = [0, 0.012, 0.035, 0.07, 0.115, 0.17, 0.23, 0.3, 0.38, 0.47, 0.56, 0.65, 0.74, 0.82, 0.89, 0.93];
    for (let i = 0; i < NS; i++) for (let k = 0; k <= NR; k++) {
      const t = T[i], a = k / NR * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = i === 0 ? 0.25 : 1, y = (s > 0 ? top(t) : bot(t)) * s * e, z = wid(t) * c * e;
      p.push(0.5 - t, y - 0.004 * (1 - t), z); const q = V.norm([(i < 3 ? 0.7 : -0.12), s / 1.2, c * 1.5]); n.push(...q);
    }
    for (let i = 0; i < NS - 1; i++) for (let k = 0; k < NR; k++) { const q = i * (NR + 1) + k; idx.push(q, q + 1, q + NR + 2, q, q + NR + 2, q + NR + 1); }
    const fin = pts => { const b = p.length / 3; for (const q of pts) { p.push(q[0], q[1], 0); n.push(0, 0.15, 0.98); } for (let i = 1; i < pts.length - 1; i++) idx.push(b, b + i, b + i + 1); };
    fin([[0.22, 0.095], [0.13, 0.185], [0.08, 0.14], [0.06, 0.09]]); fin([[0.04, 0.085], [-0.03, 0.155], [-0.10, 0.10], [-0.12, 0.062]]); fin([[-0.14, 0.055], [-0.20, 0.115], [-0.27, 0.06], [-0.29, 0.03]]);
    fin([[0.12, -0.085], [0.05, -0.155], [-0.06, -0.10], [-0.09, -0.06]]); fin([[-0.12, -0.05], [-0.19, -0.105], [-0.26, -0.05], [-0.29, -0.025]]);
    fin([[-0.40, 0.012], [-0.52, 0.10], [-0.485, 0.0], [-0.52, -0.10], [-0.40, -0.012]]);
    for (const s of [-1, 1]) { const b = p.length / 3; for (const q of [[0.245, -0.018, 0.058], [0.16, -0.005, 0.105], [0.135, -0.05, 0.095]]) { p.push(q[0], q[1], q[2] * s); n.push(0, 0.5, 0.8 * s); } idx.push(b, b + 1, b + 2); }
    const N = p.length / 3, buf = new ArrayBuffer(N * 24), f = new Float32Array(buf), b = new Int8Array(buf);
    for (let i = 0; i < N; i++) { f.set(p.slice(i * 3, i * 3 + 3), i * 6); for (let c = 0; c < 3; c++) b[i * 24 + 12 + c] = Math.round(EV.clamp(n[i * 3 + c], -1, 1) * 127); }
    return { verts: buf, index: new Uint32Array(idx), count: N };
  };

  EV.buildGull = () => {
    const p = [], idx = [], W = [[0, 0.17, -0.2], [0.18, 0.16, -0.12], [0.45, 0.17, -0.06], [0.75, 0.12, -0.04], [1.1, -0.06, -0.09]];
    for (const s of [-1, 1]) { const b = p.length / 6; for (const w of W) p.push(w[1], 0, w[0] * s, 0, 0, 0, w[2], 0, w[0] * s, 0, 0, 0); for (let i = 0; i < 4; i++) idx.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2, b + i * 2 + 3, b + i * 2 + 2); }
    const b = p.length / 6; for (const q of [[0.42, 0, 0], [0.1, 0.05, 0.06], [0.1, 0.05, -0.06], [-0.34, 0, 0.07], [-0.34, 0, -0.07], [0.1, -0.06, 0]]) p.push(...q, 0, 0, 0);
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b, b + 1, b + 5, b, b + 2, b + 5, b + 5, b + 3, b + 4);
    return { verts: new Float32Array(p).buffer, index: new Uint32Array(idx), count: p.length / 6 };
  };

  // White cliffs behind the beach, seven sisters or so, bending round to a headland on the right.
  EV.buildCliffs = () => {
    const p = [], n = [], t = [], idx = [], N = 420, rows = [[0, 0], [0.05, 0.22], [0.12, 0.5], [0.17, 0.8], [0.2, 1.0], [0.45, 1.05], [1, 1.12], [2.4, 1.16], [5, 1.0]];
    const nz = (x, s) => EV.noise1(x * s + 40.3);
    for (let i = 0; i <= N; i++) {
      const u = i / N * 2 - 1, x = u * 1500, bend = Math.max(0, u - 0.35) ** 2 * 1500 + Math.max(0, -u - 0.55) ** 2 * 900;
      const h = 62 + 22 * Math.sin(x * 0.0125 + 1) + 14 * nz(x, 0.009) + 26 * EV.smooth(0.25, 0.9, u) - 16 * EV.smooth(0.5, 1, -u);
      const z0 = -470 + bend + 20 * nz(x, 0.011) + 8 * nz(x, 0.05) + 3.2 * nz(x, 0.21);
      rows.forEach((r, j) => { const y = Math.max(-2, h * r[1] - (j ? 0 : 3)), jag = j > 0 && j < 5 ? 3.5 * nz(x + j * 77, 0.12) : 0; p.push([x, y, z0 - r[0] * 70 + jag]); t.push([u, j < 4 ? 0 : 1]); });
    }
    const R = rows.length; for (let i = 0; i <= N; i++) for (let j = 0; j < R; j++) { const a = p[Math.max(0, i - 1) * R + j], b = p[Math.min(N, i + 1) * R + j], c = p[i * R + Math.max(0, j - 1)], d = p[i * R + Math.min(R - 1, j + 1)]; let q = V.norm(V.cross(V.sub(b, a), V.sub(d, c))); if (q[2] < 0 && q[1] < 0.3) q = V.mul(q, -1); if (q[1] < 0) q = V.mul(q, -1); n.push(q); }
    for (let i = 0; i < N; i++) for (let j = 0; j < R - 1; j++) { const a = i * R + j; idx.push(a, a + R, a + R + 1, a, a + R + 1, a + 1); }
    const C = p.length, buf = new ArrayBuffer(C * 24), f = new Float32Array(buf), b = new Int8Array(buf);
    for (let i = 0; i < C; i++) { f.set(p[i], i * 6); for (let c = 0; c < 3; c++) b[i * 24 + 12 + c] = Math.round(n[i][c] * 127); f[i * 6 + 4] = t[i][0]; f[i * 6 + 5] = t[i][1]; }
    return { verts: buf, index: new Uint32Array(idx), count: C };
  };

  EV.buildGround = () => {
    const xs = [], zs = []; for (let x = -1600; x <= 1600;) { xs.push(x); x += Math.abs(x + 4) < 260 ? 8 : 80; }
    for (let z = -560; z <= 1700;) { zs.push(z); z += z < 130 ? 30 : z < 440 ? 6 : 70; }
    const p = [], idx = []; for (const z of zs) for (const x of xs) p.push(x, z);
    const W = xs.length; for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; idx.push(a, a + 1, a + W + 1, a, a + W + 1, a + W); }
    return { verts: new Float32Array(p).buffer, index: new Uint32Array(idx), count: p.length / 2 };
  };
})();
