// Things to put underneath it. Each returns { hx, hz, kind, guess, truth, wrong } where guess is a hue error in radians,
// or -1 when `wrong` is a second picture. All of it is drawn here, on canvases.
'use strict';
const Sheets = (() => {
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: false })]; };

  function chess() {
    const S = 2048, [c, g] = cv(S, S), b = S * .036, q = (S - 2 * b) / 8;
    g.fillStyle = '#efe5cc'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#14110f';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) & 1) g.fillRect(b + x * q, b + y * q, q, q);
    g.strokeStyle = '#14110f'; g.lineWidth = 6; g.strokeRect(b - 3, b - 3, 8 * q + 6, 8 * q + 6); g.lineWidth = 2; g.strokeRect(10, 10, S - 20, S - 20);
    g.font = '40px Corben'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) { g.fillText('abcdefgh'[i], b + (i + .5) * q, S - b * .5 + 2); g.fillText('abcdefgh'[i], b + (i + .5) * q, b * .46); g.fillText(8 - i, b * .47, b + (i + .5) * q); g.fillText(8 - i, S - b * .47, b + (i + .5) * q); }
    return { hx: 10.4, hz: 10.4, kind: 1, guess: 2.4, truth: c, z: -.7 };
  }

  // ── the rug. 720 x 480 knots, ten dyes. A quarter of it is designed, the rest is mirrored, as on a loom
  function rug() {
    const W = 720, H = 480, F = 24, [c, g] = cv(W + F * 2, H), X = W / 2, Y = H / 2;
    const P = { r: '#8f0f1e', m: '#6a0a1a', n: '#101a40', i: '#ecd9ab', g: '#cf8a2a', b: '#4f94a8', k: '#17070d', p: '#d9766a', e: '#3c6a4a', s: '#93bcc0' };
    const memo = {}, petal = (x, y, a, l, w, col) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * .3, -w, l * .85, -w * .9, l, 0); g.bezierCurveTo(l * .85, w * .9, l * .3, w, 0, 0); g.fillStyle = P[col]; g.fill(); g.restore(); };
    const dot = (x, y, r, col) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = P[col]; g.fill(); };
    const rosette = (x, y, r, n, a, b, m, a2 = a) => { dot(x, y, r + 1.2, 'k'); for (let i = 0; i < n; i++) { const t = (i + .5) / n * TAU; petal(x, y, t, r, r * 2.6 / n, i & 1 ? a2 : a); } dot(x, y, r * .46, 'k'); dot(x, y, r * .38, b); dot(x, y, r * .17, m); };
    const palmette = (x, y, r, a, A, B, C, D = 'e') => { // a lotus seen from the side
      for (const s of [-1, 1]) { petal(x, y, a + s * 1.75, r * .8, r * .17, 'k'); petal(x, y, a + s * 1.75, r * .72, r * .11, D); }
      for (const [k, w, col] of [[1.1, .27, 'k'], [1, .20, A]]) for (let i = -4; i <= 4; i++) petal(x, y, a + i * .34, r * k * (1 - Math.abs(i) * .055), r * w, col);
      for (let i = -3; i <= 3; i++) { petal(x, y, a + i * .32, r * .76, r * .13, 'k'); petal(x, y, a + i * .32, r * .70, r * .09, B); } petal(x, y, a, r * .52, r * .17, 'k'); petal(x, y, a, r * .46, r * .12, C); dot(x, y, r * .2, 'k'); dot(x, y, r * .13, A);
    };
    const leaf = (x, y, a, l, col) => { petal(x, y, a, l + 1.4, l * .30 + 1, 'k'); petal(x, y, a, l, l * .24, col); };
    const curve = (f, n, w, col) => { g.beginPath(); for (let i = 0; i <= n; i++) { const [x, y] = f(i / n); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.strokeStyle = P[col]; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); };
    const lobePath = (rx, ry, n, amp, sh = .55) => { g.beginPath(); for (let i = 0; i <= 720; i++) { const t = i / 720 * TAU, s = 1 - amp + amp * Math.pow(Math.abs(Math.cos(t * n / 2)), sh), x = Math.cos(t) * rx * s, y = Math.sin(t) * ry * s; i ? g.lineTo(x, y) : g.moveTo(x, y); } };
    const lobes = (rx, ry, n, amp, col, line, sh) => { lobePath(rx, ry, n, amp, sh); g.fillStyle = P[col]; g.fill(); if (line) { g.strokeStyle = P[line]; g.lineWidth = 2; g.stroke(); } };
    // scrolling vine: fills a region with curls of every size that do not overlap, biggest first
    const scroll = (x0, y0, x1, y1, ok, seed, sizes, cols, vine) => {
      const R = rng(seed), put = memo[seed] || []; if (!memo[seed]) { memo[seed] = put;
      for (const [r, n] of sizes) for (let k = 0; k < n; k++) { const x = mix(x0, x1, R()), y = mix(y0, y1, R()); if (!ok(x, y, r) || put.some(q => Math.hypot(q[0] - x, q[1] - y) < q[2] + r + 1.5)) continue; put.push([x, y, r, R() * TAU, R() < .5 ? -1 : 1, R() * 9 | 0]); } }
      for (const [x, y, r] of put) { let b = null, bd = 1e9; for (const q of put) { const d = Math.hypot(q[0] - x, q[1] - y) - q[2] - r; if (q[2] > r && d < bd) { bd = d; b = q; } } if (b && bd < 30) curve(t => [mix(x, b[0], t) + Math.sin(t * Math.PI) * 5, mix(y, b[1], t) - Math.sin(t * Math.PI) * 5], 14, 1.5, vine); }
      for (const [x, y, r, a0, d, v] of put) {
        if (r < 5) { rosette(x, y, r * .8, 5, cols[v % cols.length], 'g', 'k'); continue; }
        const f = t => { const a = a0 + d * t * 6.6, q = r * (1 - t * .80); return [x + Math.cos(a) * q, y + Math.sin(a) * q]; };
        curve(f, 50, 1.6, vine);
        const n = 5 + r / 4 | 0; for (let i = 0; i < n; i++) { const t = i / n * .72, [px, py] = f(t), a = a0 + d * t * 6.6, o = i & 1; leaf(px, py, a + (o ? d * .8 : Math.PI + d * -.6 + d * 1.2), Math.max(3.2, r * (.36 - t * .2)), ['e', 'b', 's', 'p'][(i + v) % 4]); }
        if (v % 3 === 0 && r > 12) palmette(x - Math.cos(a0) * r * .1, y - Math.sin(a0) * r * .1, r * .50, a0 + v, cols[0], cols[1], 'g'); else rosette(x, y, Math.max(3.4, r * .36), r > 12 ? 10 : 7, cols[v % cols.length], cols[(v + 1) % cols.length], 'g', cols[(v + 2) % cols.length]);
      }
    };
    const fx = X - 104, fy = Y - 104;
    const quarter = () => {
      const fr = (d, col) => { g.fillStyle = P[col]; g.fillRect(-X + d, -Y + d, W - 2 * d, H - 2 * d); };
      const chain = (d, st, fn) => { const nx = Math.round((X - d) / st), ny = Math.round((Y - d) / st), ax = (X - d) / nx, ay = (Y - d) / ny; for (let i = 0; i < nx; i++) fn(-i * ax, -Y + d, 0, i, ax); for (let i = 0; i <= ny; i++) fn(-X + d, -i * ay, 1, i + (nx & 1) * 1, ay); };
      fr(0, 'k'); fr(3, 'm'); fr(8, 'k'); fr(9, 'i');
      chain(14, 9, (x, y, v, i, s) => { g.fillStyle = P.r; g.beginPath(); if (v) { g.moveTo(x - 5, y - s / 2); g.lineTo(x + 5, y); g.lineTo(x - 5, y + s / 2); } else { g.moveTo(x - s / 2, y - 5); g.lineTo(x, y + 5); g.lineTo(x + s / 2, y - 5); } g.fill(); });
      fr(20, 'k'); fr(21, 'g'); fr(23, 'k'); fr(24, 'r');
      chain(31, 13, (x, y, v, i) => { rosette(x, y, 4.6, 6, i & 1 ? 'i' : 's', 'n', 'g'); });
      fr(38, 'k'); fr(39, 'g'); fr(41, 'k'); fr(42, 'n');
      // main border
      const mid = 42 + 22, bx = X - mid, by = Y - mid, sx = bx / 5, sy = by / 3;
      scroll(-X + 44, -Y + 44, 0, 0, (x, y, r) => { const e = Math.max(-X + 44 - x, -Y + 44 - y), i = Math.min(x + X - 84, y + Y - 84); return e < -r && i < -r && !Array.from({ length: 6 }, (_, k) => k).some(k => Math.hypot(x + k * sx, y + by) < r + 17 || Math.hypot(x + bx, y + k * sy) < r + 17); }, 4, [[9, 500], [6, 700], [3.6, 900]], ['i', 'p', 'r'], 'g');
      for (let i = 0; i <= 5; i++) if (i < 5) i & 1 ? rosette(-i * sx, -by, 15, 12, 'i', 'r', 'g', 'p') : palmette(-i * sx, -by + 12, 25, -Math.PI / 2, 'r', 'i', 'g');
      for (let i = 0; i < 3; i++) i & 1 ? palmette(-bx + 12, -i * sy, 25, Math.PI, 'r', 'i', 'g') : rosette(-bx, -i * sy, 15, 12, 'i', 'r', 'g', 'p');
      rosette(-bx, -by, 18, 16, 'p', 'n', 'i', 'i');
      fr(86, 'k'); fr(87, 'g'); fr(89, 'k'); fr(90, 'i');
      chain(96, 10, (x, y, v, i) => { rosette(x, y, 3.7, 5, i & 1 ? 'r' : 'n', 'g', 'k'); });
      fr(102, 'k'); fr(103, 'g'); fr(104, 'k');
      g.save(); g.beginPath(); g.rect(-fx, -fy, 2 * fx, 2 * fy); g.clip(); fr(104, 'r');
      const inMed = (x, y, r) => Math.hypot(x / (143 + r), y / (106 + r)) < 1, inCor = (x, y, r) => Math.hypot((x + fx) / (118 + r), (y + fy) / (84 + r)) < 1, inPen = (x, y, r) => x < -130 && y > -18 - r && x > -206 - r;
      scroll(-fx, -fy, 2, 2, (x, y, r) => x - r > -fx && y - r > -fy && x + r < 4 && y + r < 5 && !inMed(x, y, r) && !inCor(x, y, r) && !inPen(x, y, r), 21, [[21, 900], [16, 900], [12, 1200], [8, 1500], [5.5, 1800], [3.4, 2600]], ['i', 'n', 's', 'p'], 'g');
      // corners
      g.save(); g.translate(-fx, -fy);
      for (const [k, col, ln] of [[1, 'k', 'k'], [.98, 'i', 'k'], [.915, 'n', 'g']]) lobes(118 * k, 84 * k, 24, .12, col, ln);
      g.save(); lobePath(106, 75, 24, .12); g.clip();
      scroll(0, 0, 108, 78, (x, y, r) => Math.hypot(x / (104 - r), y / (73 - r)) < 1 && Math.hypot(x, y) > 52 + r * .5, 8, [[11, 300], [8, 500], [5, 700], [3.2, 900]], ['i', 'p', 's'], 'g');
      g.restore(); palmette(4, 3, 52, .62, 'r', 'i', 'g'); g.restore();
      // pendants
      for (const [k, col] of [[1.10, 'k'], [1, 'i'], [.86, 'n']]) { g.save(); g.translate(-164, 0); g.scale(k, k); g.beginPath(); g.moveTo(-44, 0); g.bezierCurveTo(-28, -5, -26, -25, -2, -26); g.bezierCurveTo(14, -24, 18, -10, 34, -8); g.lineTo(34, 8); g.lineTo(-44, 8); g.fillStyle = P[col]; g.fill(); g.restore(); }
      palmette(-152, 0, 26, Math.PI, 'r', 'i', 'g');
      // medallion
      lobes(145, 108, 32, .10, 'k', 0, .5); lobes(142, 105, 32, .10, 'i', 'k', .5); lobes(134, 98, 16, .13, 'n', 'g');
      g.save(); lobePath(130, 95, 16, .13); g.clip();
      scroll(-134, -100, 3, 3, (x, y, r) => Math.hypot(x / (124 - r), y / (91 - r)) < 1 && Math.hypot(x / (80 + r), y / (59 + r)) > 1 && x + r < 5 && y + r < 5, 17, [[13, 500], [10, 700], [7, 900], [4.8, 1200], [3.2, 1600]], ['i', 'p', 's', 'r'], 'g');
      g.restore();
      for (let i = 0; i <= 4; i++) { const a = i * Math.PI / 8; palmette(-Math.cos(a) * 92, -Math.sin(a) * 68, 19, Math.PI + Math.atan2(Math.sin(a) * .76, Math.cos(a)), i & 1 ? 'p' : 'i', 'r', 'g'); }
      lobes(82, 61, 16, .15, 'k'); lobes(79, 58.5, 16, .15, 'g', 'k'); lobes(74, 54.5, 16, .15, 'm', 'k');
      for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 16; rosette(-Math.cos(a) * 62, -Math.sin(a) * 45, 4.4, 6, i & 1 ? 's' : 'i', 'n', 'g'); }
      lobes(55, 40, 16, .13, 'k'); lobes(53, 38.5, 16, .13, 'i', 'k'); lobes(49, 35, 16, .13, 'n', 'g');
      for (let i = 0; i <= 8; i++) { const a = i * Math.PI / 16, l = 43 - 12 * Math.sin(a); petal(0, 0, Math.PI + a, l, 5.4, 'k'); petal(0, 0, Math.PI + a, l - 2, 3.9, i & 1 ? 'p' : 's'); petal(0, 0, Math.PI + a, l * .7, 2, i & 1 ? 'r' : 'n'); }
      rosette(0, 0, 17, 16, 'i', 'r', 'g', 'g');
      g.restore();
    };
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.save(); g.translate(F + X, Y); g.scale(sx, sy); g.beginPath(); g.rect(-X - 1, -Y - 1, X + 1, Y + 1); g.clip(); quarter(); g.restore(); }
    // a knot is one colour or another: snap to the nearest dye, then let each knot take the dye a little differently
    const im = g.getImageData(0, 0, c.width, H), d = im.data, R = rng(7), dy = Object.values(P).map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
    const band = Array.from({ length: H }, () => (R() - .5) * .10), ab = []; let v = 0; for (let y = 0; y < H; y++) { v = v * .93 + (R() - .5) * .05; ab.push(v); }
    for (let y = 0; y < H; y++) for (let x = 0; x < c.width; x++) {
      const k = (y * c.width + x) * 4;
      if (x < F || x >= W + F) { // fringe
        const e = x < F ? F - x : x - W - F + 1, s = Math.sin(y * 1.45 + .35 * Math.sin(y * .7 + e * .12) * e * .1), on = e < 4 || s > .1 + e * .012 + (R() - .5) * .2;
        const j = 205 + R() * 32 - e * 1.2; d[k] = j; d[k + 1] = j * .92; d[k + 2] = j * .74; d[k + 3] = on ? 255 : 0; continue;
      }
      let b = 1e9, w = dy[0]; for (const q of dy) { const e = (q[0] - d[k]) ** 2 + (q[1] - d[k + 1]) ** 2 + (q[2] - d[k + 2]) ** 2; if (e < b) { b = e; w = q; } }
      const n = 1 + (R() - .5) * .22 + band[y] + ab[y] * .6; d[k] = clamp(w[0] * n, 0, 255); d[k + 1] = clamp(w[1] * n, 0, 255); d[k + 2] = clamp(w[2] * n, 0, 255); d[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return { hx: 12.6 * (W + 2 * F) / W, hz: 12.6 * H / W, kind: 2, guess: 2.55, truth: c, z: -.5 };
  }

  // ── the paper. The second printing is what somebody who cannot read would make of the first
  const mis = (() => { const near = { a: 'eo', e: 'ca', o: 'ea', c: 'eo', n: 'um', u: 'nv', m: 'nw', w: 'mv', h: 'bk', b: 'hd', d: 'bq', p: 'qg', q: 'pg', g: 'qy', l: 'it', i: 'lj', t: 'fl', f: 't', r: 'n', s: 'z', v: 'uy', y: 'gv', k: 'h' }; return (s, R) => [...s].map(ch => { const l = ch.toLowerCase(), n = near[l]; if (!n || R() > .42) return ch; const o = n[R() * n.length | 0]; return ch === l ? o : o.toUpperCase(); }).join(''); })();
  function paper(tall) {
    const S = tall ? 1900 : 2800, HH = tall ? 2840 : 1960, make = wrong => {
      const [c, g] = cv(S, HH), R = rng(11), T = s => wrong ? mis(s, R) : s;
      g.fillStyle = '#e3dac3'; g.fillRect(0, 0, S, HH);
      const ink = '#1b1713'; g.fillStyle = ink; g.strokeStyle = ink;
      const put = (s, x, y, f, al = 'center', w) => { g.font = f; g.textAlign = al; g.textBaseline = 'alphabetic'; if (w) { const m = g.measureText(s).width; g.save(); g.translate(x, y); g.scale(w / m, 1); g.fillText(s, 0, 0); g.restore(); } else g.fillText(s, x, y); };
      const rule = (x, y, w, h = 3) => g.fillRect(x, y, w, h);
      const M = 70;
      put(wrong ? 'The Button Lime' : 'The Bottom Line', S / 2, tall ? 330 : 214, '700 218px UnifrakturCook');
      put(T('Late tide edition'), M + 10, 120, 'italic 46px "Old Standard TT"', 'left'); put(T('Weather: wet'), M + 10, 180, 'italic 46px "Old Standard TT"', 'left');
      put(T('Price: one shrimp'), S - M - 10, 120, 'italic 46px "Old Standard TT"', 'right'); put(T('Page 1 of 1'), S - M - 10, 180, 'italic 46px "Old Standard TT"', 'right');
      const lines = wrong ? tall ? ['SUBTLE DISH', 'STILL', 'KISSING'] : ['SUBTLE DISH', 'STILL KISSING'] : tall ? ['CUTTLEFISH', 'STILL', 'MISSING'] : ['CUTTLEFISH', 'STILL MISSING'], y0 = tall ? 380 : 262, lh = tall ? 385 : 372;
      rule(M, y0, S - 2 * M, 10); rule(M, y0 + 18, S - 2 * M, 3);
      lines.forEach((l, i) => put(l, S / 2, y0 + 378 + i * lh, '700 420px "Old Standard TT"', 'center', S - 2 * M - 20));
      const y1 = y0 + 424 + (lines.length - 1) * lh; rule(M, y1, S - 2 * M, 3);
      put(wrong ? '“We have cooked everywhere,” says nun standing on it' : '“We have looked everywhere,” says man standing on it', S / 2, y1 + 80, `italic ${tall ? 66 : 74}px "Old Standard TT"`);
      rule(M, y1 + 114, S - 2 * M, 3);
      const gap = 40, colW = tall ? (S - 2 * M - 2 * gap) / 3 : 500, x0 = M, top = y1 + 172;
      const flow = (x, y, w, items) => { for (const [h, t] of items) {
        if (h) { g.font = '700 50px "Old Standard TT"'; g.textAlign = 'center'; for (const ln of T(h).split('|')) { g.fillText(ln, x + w / 2, y + 40); y += 52; } y += 14; }
        g.font = '33px "Old Standard TT"'; g.textAlign = 'left'; const words = T(t).split(' '); let line = [], wd = 0; const sp = 9;
        const out = last => { if (!line.length) return; const tot = line.reduce((a, q) => a + g.measureText(q).width, 0), s = last ? sp : (w - tot) / Math.max(1, line.length - 1); let px = x; for (const q of line) { g.fillText(q, px, y + 28); px += g.measureText(q).width + s; } y += 39; line = []; wd = 0; };
        for (const q of words) { const m = g.measureText(q).width; if (wd + m > w) out(false); line.push(q); wd += m + sp; } out(true); y += 16; rule(x + w * .35, y, w * .3, 2); y += 26;
      } };
      const story = [['', 'A cuttlefish last seen on Tuesday has not been seen since, and experts now believe that this was the idea. Divers spent the morning searching an area of sand. In the afternoon the area of sand moved to the left. “We are keeping an open mind,” said the sand. The public is asked to report anything that looks like something else.'], ['', 'It is described as flat, brown, checked, tartan, striped, or beige.']];
      const fix = [['Corrections', 'Yesterday we printed a photograph of a rock. It was the editor. The editor has been informed. The rock declined to comment, which is how we found out.'], ['Tide', 'Out. Back later.'], ['Lost', 'One contact lens, clear, on glass floor. Please do not help.']];
      const jobs = [['Chess', 'White to move. White has been to move since Thursday. White is asked to say if he is all right.'], ['Situations|vacant', 'Wallpaper. Must be able to hang about. No previous patterns required.'], ['Prawn wins|lottery', 'Eaten.']];
      const post = [['Letters', 'Sir, I have been a flatfish for eleven years and nobody has once asked me about my day. Yours, I am directly under you, Bournemouth.'], ['For sale', 'Hiding place, one careful owner. Cannot currently be found. Offers.'], ['', 'Printed on the sea bed, by the sea bed, for the sea bed.']];
      const photo = (px, pw, ph) => {
        g.fillStyle = '#8d8069'; g.fillRect(px, top, pw, ph); g.save(); g.beginPath(); g.rect(px, top, pw, ph); g.clip();
        const r2 = rng(5); for (let i = 0; i < 9000; i++) { g.fillStyle = r2() < .5 ? 'rgba(30,24,18,.35)' : 'rgba(236,226,200,.4)'; const s = 1 + r2() * r2() * 9; g.beginPath(); g.ellipse(px + r2() * pw, top + r2() * ph, s, s * .7, r2() * 3, 0, TAU); g.fill(); } g.restore();
        g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(px, top, pw, ph); g.fillStyle = ink; put(T(tall ? 'The cuttlefish, last week' : 'The cuttlefish, pictured last week'), px + pw / 2, top + ph + 44, 'italic 35px "Old Standard TT"');
        flow(px, top + ph + 70, pw, [['', 'Have you seen this animal? Look again.'], ...(tall ? fix.slice(1, 2) : [])]);
      };
      if (tall) { flow(x0, top, colW, [...story]); photo(x0 + colW + gap, colW, 430); flow(x0 + 2 * (colW + gap), top, colW, [post[0], jobs[0], jobs[2]]); for (let i = 1; i < 3; i++) rule(x0 + i * (colW + gap) - gap / 2, top - 20, 2, HH - top - 60); }
      else {
        const px = x0 + 2 * (colW + gap), pw = 520; flow(x0, top, colW, story); flow(x0 + (colW + gap), top, colW, fix); photo(px, pw, 400); flow(px + pw + gap, top, colW, jobs); flow(px + pw + colW + 2 * gap, top, colW, post);
        for (let i = 1; i < 5; i++) rule(i < 3 ? x0 + i * (colW + gap) - gap / 2 : px + pw + gap / 2 + (i - 3) * (colW + gap), top - 20, 2, 650);
      }
      // folds and foxing
      const f = (x, y, w, h, a, b, hor) => { const q = hor ? g.createLinearGradient(0, y, 0, y + h) : g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, 'rgba(60,40,20,0)'); q.addColorStop(.5, `rgba(60,40,20,${a})`); q.addColorStop(.52, `rgba(255,250,230,${b})`); q.addColorStop(1, 'rgba(255,250,230,0)'); g.fillStyle = q; g.fillRect(x, y, w, h); };
      f(S / 2 - 40, 0, 80, HH, .30, .25, 0); f(0, HH * .5 - 30, S, 60, .22, .25, 1); f(S * .25 - 20, 0, 40, HH, .10, .12, 0); f(S * .75 - 20, 0, 40, HH, .10, .12, 0);
      return c;
    };
    const hx = tall ? 7.4 : 12.6; return { hx, hz: hx * HH / S, kind: 1, guess: -1, truth: make(false), wrong: make(true), z: -.7 };
  }

  // The title, written on the sand, so that whoever is lying on it has to wear some of it
  function title(tall) {
    const [c, g] = cv(tall ? 1024 : 2048, tall ? 1024 : 420), W = c.width; g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const put = (s, px, y) => { g.font = `${px}px Caprasimo`; g.fillText(s, W / 2, y); };
    if (tall) { put('Cuttle', 330, 330); put('and', 170, 520); put('paste', 330, 790); }
    else { const a = '268px Caprasimo', b = '150px Caprasimo', w = (s, f) => { g.font = f; return g.measureText(s).width; }, sp = 44, w1 = w('Cuttle', a), w2 = w('and', b), w3 = w('paste', a), k = (W - 40) / (w1 + w2 + w3 + 2 * sp); g.translate(20, 290); g.scale(k, k); g.textAlign = 'left'; g.font = a; g.fillText('Cuttle', 0, 0); g.font = b; g.fillText('and', w1 + sp, -8); g.font = a; g.fillText('paste', w1 + w2 + 2 * sp, 0); }
    return tall ? { hx: 6.9, hz: 8.5, kind: .7, guess: 1, truth: c, z: 1.2 } : { hx: 12.7, hz: 12.7 * 420 / 2048 * 1.12, kind: .7, guess: 1, truth: c, z: .3 };
  }

  const saver = () => ({ hx: 12.4, hz: 7.75, kind: 3, guess: -1, live: true, z: -.4 });
  const mirror = () => ({ hx: 11.6, hz: 8.6, kind: 4, guess: 0, z: -.5 });

  // Something of yours. It gets the colours wrong too
  function yours(img) {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, 2048 / Math.max(w, h)), [c, g] = cv(Math.max(1, w * k | 0), Math.max(1, h * k | 0));
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const a = w / h, hx = a > 1.35 ? 12.5 : 9.3 * a; return { hx, hz: hx / a, kind: 1, guess: 2.3, truth: c, z: -.6 };
  }
  return { title, chess, rug, paper, saver, mirror, yours };
})();
