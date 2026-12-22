// Stained glass, cut and leaded on a 2D canvas. The same images glow in the windows and are thrown across the sand.
(() => {
  const TAU = Math.PI * 2, r = EV.rng(1231);
  const C = {
    blue: ['#0d36c4', '#0a2a9e', '#1549d8', '#0b3fb8', '#2360e0', '#071f7c'], ruby: ['#d2101f', '#b00a1c', '#e8243a', '#c40f2e'],
    gold: ['#ffb81c', '#f59f12', '#ffcf4d', '#ff9a1f'], green: ['#0f9a55', '#1bb56a', '#0a7a48', '#38c98a'], white: ['#fff3d6', '#ffe9bf', '#f4f0e4', '#ffe2c8'],
    violet: ['#7a22a8', '#5b1a92', '#9a3bc4'], teal: ['#0fa3b8', '#0b86a8', '#34c4cc', '#0a6f96'], rose: ['#ff6f7d', '#ff8f8a', '#f2526e'],
  };
  const pick = a => a[Math.floor(r() * a.length)];
  const LEAD = '#050308';

  function kit(x) {
    const poly = (pts, col, lw = 5) => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.fillStyle = Array.isArray(col) ? pick(col) : col; x.fill(); if (lw) { x.lineWidth = lw; x.strokeStyle = LEAD; x.lineJoin = 'round'; x.stroke(); } };
    // Fill a clipped region with a jittered lozenge mosaic.
    const mosaic = (path, cols, size, ang = 0.7854, lw = 3.5, jig = 0.16) => {
      x.save(); path(); x.clip(); const b = 1500; x.translate(x.canvas.width / 2, x.canvas.height / 2); x.rotate(ang);
      const N = Math.ceil(b / size), J = {}, P = (i, j) => J[i + ',' + j] || (J[i + ',' + j] = [i * size + (r() - 0.5) * size * jig * 2, j * size + (r() - 0.5) * size * jig * 2]);
      for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) poly([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], typeof cols === 'function' ? cols(i, j) : cols, lw);
      x.restore();
    };
    const outline = (path, lw = 8) => { path(); x.lineWidth = lw; x.strokeStyle = LEAD; x.stroke(); };
    const circ = (cx, cy, R) => () => { x.beginPath(); x.arc(cx, cy, R, 0, TAU); };
    const at = (cx, cy, a, s, fn) => { x.save(); x.translate(cx, cy); x.rotate(a); x.scale(s, s); fn(); x.restore(); };
    // A whiting, nose to +X, 200 units long, cut from strips.
    const fish = (cx, cy, a, s, body = C.white, back = C.teal, fin = C.gold) => at(cx, cy, a, s, () => {
      const top = t => -34 * Math.sin(Math.pow(t, 0.72) * Math.PI) - 3, bot = t => 27 * Math.sin(Math.pow(t, 0.62) * Math.PI) + 3, X = t => 92 - t * 168;
      for (const [a0, a1, h] of [[0.16, 0.36, 30], [0.4, 0.6, 24], [0.64, 0.84, 18]]) poly([[X(a0), top(a0)], [X((a0 + a1) / 2) - 6, top((a0 + a1) / 2) - h], [X(a1), top(a1)]], fin, 4);
      for (const [a0, a1, h] of [[0.36, 0.62, 22], [0.66, 0.84, 15]]) poly([[X(a0), bot(a0)], [X((a0 + a1) / 2) - 6, bot((a0 + a1) / 2) + h], [X(a1), bot(a1)]], fin, 4);
      poly([[-74, -7], [-112, -34], [-100, 0], [-112, 34], [-74, 7]], fin, 4);
      const cuts = [0, 0.2, 0.34, 0.48, 0.62, 0.76, 0.9, 1];
      for (let i = 0; i < 7; i++) { const u = cuts[i], v = cuts[i + 1], m = q => EV.mix(top(q), bot(q), 0.45); poly([[X(u), top(u)], [X((u + v) / 2), top((u + v) / 2)], [X(v), top(v)], [X(v), m(v)], [X(u), m(u)]], back, 3.5); poly([[X(u), m(u)], [X(v), m(v)], [X(v), bot(v)], [X((u + v) / 2), bot((u + v) / 2)], [X(u), bot(u)]], body, 3.5); }
      x.fillStyle = '#ffd86b'; circ(68, -7, 8)(); x.fill(); x.fillStyle = LEAD; circ(69, -7, 4.6)(); x.fill();
      x.lineWidth = 2.5; x.strokeStyle = LEAD; x.beginPath(); x.moveTo(91, 5); x.lineTo(72, 8); x.stroke(); x.beginPath(); x.arc(44, 3, 5, 0, TAU); x.fillStyle = LEAD; x.fill();
    });
    const rays = (cx, cy, r0, r1, n, cols, off = 0) => { for (let i = 0; i < n; i++) { const a = off + i / n * TAU, b = off + (i + 1) / n * TAU, p = (q, R) => [cx + Math.cos(q) * R, cy + Math.sin(q) * R]; poly([p(a, r0), p(a, r1), p((a + b) / 2, r1 * 1.0), p(b, r1), p(b, r0)], cols[i % cols.length], 4); } };
    const wave = (y, h, w, cols) => { for (let i = -1; i < 512 / w + 1; i++) { const q = []; for (let k = 0; k <= 8; k++) q.push([i * w + k / 8 * w, y + Math.sin(k / 8 * TAU) * h * 0.22]); for (let k = 8; k >= 0; k--) q.push([i * w + k / 8 * w, y + h + Math.sin(k / 8 * TAU) * h * 0.22]); poly(q, cols, 4); } };
    const bell = (cx, cy, s) => at(cx, cy, 0, s, () => {
      poly([[-16, -78], [16, -78], [16, -58], [-16, -58]], C.white, 4);
      poly([[-26, -58], [26, -58], [36, -14], [-36, -14]], C.gold, 4); poly([[-36, -14], [36, -14], [44, 26], [-44, 26]], ['#ffcf4d', '#ffb81c'], 4); poly([[-44, 26], [44, 26], [64, 58], [-64, 58]], C.gold, 4); poly([[-12, 58], [12, 58], [8, 78], [-8, 78]], C.ruby, 4);
    });
    const crutch = (cx, cy, a, s, col = C.gold) => at(cx, cy, a, s, () => { poly([[-34, -96], [34, -96], [30, -82], [-30, -82]], C.white, 4); poly([[-24, -82], [-14, -82], [-4, -16], [-9, -10]], col, 4); poly([[24, -82], [14, -82], [4, -16], [9, -10]], col, 4); poly([[-15, -54], [15, -54], [13, -44], [-13, -44]], C.ruby, 4); poly([[-9, -12], [9, -12], [6, 96], [-6, 96]], col, 4); });
    const church = (cx, cy, s) => at(cx, cy, 0, s, () => {
      for (const q of [-1, 1]) { poly([[q * 30, -22], [q * 62, -8], [q * 66, 0], [q * 30, -10]], C.gold, 3.5); poly([[q * 58, -10], [q * 68, -6], [q * 76, 66], [q * 64, 66]], C.white, 3.5); }
      poly([[-32, -30], [32, -30], [32, 30], [-32, 30]], C.white, 4); poly([[-32, -30], [0, -64], [32, -30]], C.teal, 4); poly([[-32, -34], [-22, -34], [-27, -92]], C.ruby, 3.5); poly([[-8, 30], [-8, 8], [0, -2], [8, 8], [8, 30]], C.ruby, 3); x.fillStyle = '#ffcf4d'; circ(0, -18, 9)(); x.fill(); x.lineWidth = 3; x.stroke();
    });
    return { poly, mosaic, outline, circ, fish, rays, wave, bell, crutch, church, at };
  }

  EV.paintWindows = () => {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 2048;
    const X = c.getContext('2d'); X.fillStyle = LEAD; X.fillRect(0, 0, 2048, 2048);
    const t = document.createElement('canvas'); t.width = 512; t.height = 1024;
    const x = t.getContext('2d'), k = kit(x), W = 512, H = 1024;
    const all = () => { x.beginPath(); x.rect(0, 0, W, H); };
    const border = (a, b) => { const n = 17, m = 9, w = 40; for (let i = 0; i < n; i++) for (const s of [0, W - w]) k.poly([[s, i * H / n], [s + w, i * H / n], [s + w, (i + 1) * H / n], [s, (i + 1) * H / n]], i % 2 ? a : b, 5); for (let i = 0; i < m; i++) k.poly([[i * W / m, H - w], [(i + 1) * W / m, H - w], [(i + 1) * W / m, H], [i * W / m, H]], i % 2 ? b : a, 5); };
    const medal = (y, R, g, fn) => { x.save(); k.mosaic(k.circ(256, y, R + 22), [C.ruby[0], C.gold[1], C.ruby[2]], 34, 0.2, 4); k.mosaic(k.circ(256, y, R), g, 46, 0.5, 4); k.circ(256, y, R)(); x.clip(); fn(); x.restore(); k.outline(k.circ(256, y, R), 9); k.outline(k.circ(256, y, R + 22), 8); };
    const lozenge = (a, b) => (i, j) => (i + j) % 3 === 0 && i % 2 ? pick(b) : pick(a);
    const cells = [
      () => { k.mosaic(all, lozenge(C.blue, C.ruby), 62); medal(238, 150, C.teal, () => k.church(256, 250, 1.45)); medal(610, 150, C.blue, () => { k.fish(250, 560, 0.1, 1.1); k.fish(270, 650, -0.1, 1.1); }); medal(900, 86, C.violet, () => k.bell(256, 900, 0.8)); border(C.ruby, C.gold); },
      () => { k.mosaic(all, lozenge(C.violet, C.gold), 58); medal(230, 140, C.ruby, () => k.bell(256, 236, 1.35)); medal(560, 130, C.blue, () => { k.crutch(256, 560, 0.5, 1.15); k.crutch(256, 560, -0.5, 1.15); }); medal(860, 120, C.teal, () => k.fish(256, 860, -0.25, 1.05)); border(C.blue, C.white); },
      () => { k.mosaic(all, lozenge(C.green, C.gold), 60); medal(250, 158, C.blue, () => { k.rays(256, 250, 46, 170, 16, [C.gold, C.blue]); x.fillStyle = '#fff0c0'; k.circ(256, 250, 46)(); x.fill(); k.outline(k.circ(256, 250, 46), 6); }); medal(640, 165, C.ruby, () => { for (let i = 0; i < 3; i++) k.fish(256, 560 + i * 80, i % 2 ? 3.14 : 0, 1.0); }); medal(920, 70, C.gold, () => k.crutch(256, 920, 0, 0.6, C.ruby)); border(C.ruby, C.white); },
      () => { k.mosaic(all, lozenge(C.teal, C.white), 56); medal(220, 130, C.violet, () => k.crutch(256, 222, 0.2, 1.1)); medal(530, 140, C.blue, () => k.church(256, 545, 1.35)); medal(850, 138, C.green, () => { k.wave(790, 50, 120, C.blue); k.fish(256, 850, 0, 1.1); k.wave(890, 60, 120, C.teal); }); border(C.gold, C.blue); },
      // Upper windows: one big figure each, so they still read when they are thirty metres across on the sand.
      () => { k.mosaic(all, C.blue, 70); for (let i = 0; i < 7; i++) k.wave(120 + i * 140, 26, 128, i % 2 ? C.teal : C.green); k.fish(256, 560, -Math.PI / 2, 3.6, C.white, C.ruby, C.gold); border(C.ruby, C.gold); },
      () => { k.mosaic(all, C.ruby, 70); k.rays(256, 470, 60, 640, 28, [C.gold, C.ruby, C.rose]); k.bell(256, 500, 2.6); for (const s of [-1, 1]) k.fish(256 + s * 6, 880 + s * 40, s > 0 ? 0 : Math.PI, 1.6, C.white, C.blue, C.teal); border(C.blue, C.white); },
      () => { k.mosaic(all, lozenge(C.violet, C.rose), 66); k.crutch(256, 540, 0.0, 3.6); for (const [px, py, a] of [[140, 260, 0.6], [372, 260, 2.5], [128, 760, -0.6], [384, 760, 3.7]]) k.fish(px, py, a, 0.95, C.white, C.teal, C.gold); border(C.gold, C.ruby); },
      () => { k.mosaic(all, C.blue, 64); k.rays(256, 300, 90, 560, 24, [C.gold, C.rose, C.ruby]); x.fillStyle = '#fff0c0'; k.circ(256, 300, 92)(); x.fill(); k.outline(k.circ(256, 300, 92), 9); k.church(256, 640, 2.1); for (let i = 0; i < 5; i++) k.wave(770 + i * 52, 52, 130, i % 2 ? C.blue : C.teal); k.fish(180, 900, 0.1, 1.1); k.fish(360, 830, 0.0, 0.9); border(C.ruby, C.white); },
    ];
    cells.forEach((f, i) => {
      x.save(); x.fillStyle = LEAD; x.fillRect(0, 0, W, H); f(); x.restore();
      // Uneven, hand-blown glass.
      x.globalCompositeOperation = 'multiply'; for (let q = 0; q < 260; q++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,30' : '60,30,0'},${0.03 + r() * 0.09})`; x.beginPath(); x.ellipse(r() * W, r() * H, 10 + r() * 60, 4 + r() * 22, r() * 3, 0, TAU); x.fill(); } x.globalCompositeOperation = 'source-over';
      X.drawImage(t, (i % 4) * 512, 1024 - Math.floor(i / 4) * 1024);
    });
    return c;
  };

  EV.paintRose = () => {
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d'), k = kit(x), R = S / 2; x.fillStyle = LEAD; x.fillRect(0, 0, S, S);
    const sect = (a0, a1, r0, r1) => () => { x.beginPath(); x.arc(R, R, r1 * R, a0, a1); x.arc(R, R, r0 * R, a1, a0, true); x.closePath(); };
    const at = (a, q) => [R + Math.cos(a) * q * R, R + Math.sin(a) * q * R];
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU, b = a + TAU / 12, m = (a + b) / 2, odd = i % 2;
      k.mosaic(sect(a, b, 0.2, 0.8), odd ? C.blue : [...C.violet, C.blue[1]], 44, m, 3.5);
      k.mosaic(sect(m - 0.17, m + 0.17, 0.24, 0.6), odd ? C.ruby : C.blue, 38, m + 0.6, 3.5);
      k.fish(...at(m, 0.43), m + Math.PI, 0.72, C.white, odd ? C.teal : C.rose, C.gold);
      k.mosaic(sect(a, b, 0.8, 1), odd ? C.ruby : C.gold, 34, m, 4);
      k.mosaic(k.circ(...at(m, 0.895), R * 0.088), odd ? C.blue : C.green, 30, 0.3, 4); x.fillStyle = pick(C.white); k.circ(...at(m, 0.895), 16)(); x.fill(); k.outline(k.circ(...at(m, 0.895), 16), 5); k.outline(k.circ(...at(m, 0.895), R * 0.088), 7);
      k.mosaic(k.circ(...at(a, 0.71), R * 0.075), C.gold, 22, 0.9, 4); k.outline(k.circ(...at(a, 0.71), R * 0.075), 7);
      k.outline(sect(a, b, 0.2, 0.8), 9);
    }
    k.outline(k.circ(R, R, R * 0.8), 10);
    k.rays(R, R, R * 0.085, R * 0.2, 24, [C.gold, C.white, C.rose]);
    x.fillStyle = '#fff6dc'; k.circ(R, R, R * 0.085)(); x.fill(); k.outline(k.circ(R, R, R * 0.085), 7); k.outline(k.circ(R, R, R * 0.2), 10);
    return c;
  };
})();
