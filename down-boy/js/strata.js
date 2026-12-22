// The six walls of the shaft. Each era is drawn as type on a canvas, turned into a distance field on the GPU,
// then pressed, cut, gilded, chiselled or fired into height + material maps.
(() => {
  const R = 9, ERA_H = 36, ERAS = 6, COLS = 8;
  const CIRC = 2 * Math.PI * R, TILE = CIRC / COLS;
  const TS = 1536, BW = 3072, BH = 2048;
  Object.assign(DB, { R, ERA_H, ERAS, CIRC, TILE });

  const U = 2048; // tile canvases are drawn in a 2048-unit square
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.textBaseline = 'alphabetic'; return [c, x]; };
  const tileCanvas = () => { const [c, x] = canvas(TS, TS); x.scale(TS / U, TS / U); return [c, x]; };
  const bigCanvas = () => { const [c, x] = canvas(BW, BH); x.scale(BW / CIRC, BH / ERA_H); return [c, x]; };
  // Set words around the full circumference: the first one centred on the climber's line, the rest spaced evenly behind it.
  const ring = (x, y, items) => { // [text, size, font, style, dy, draw]
    x.textAlign = 'center';
    const w = items.map(([t, s, f]) => { x.font = f.replace('$', s + 'px'); return x.measureText(t).width; });
    const free = CIRC - w.reduce((a, b) => a + b, 0), k = free < items.length * .9 ? (CIRC - items.length * .9 - w[0]) / (CIRC - free - w[0]) : 1;
    const ww = w.map((v, i) => i ? v * k : v), gap = (CIRC - ww.reduce((a, b) => a + b, 0)) / items.length; let px = CIRC / 2 - ww[0] / 2;
    items.forEach(([t, s, f, st, dy, before], i) => { const cx = px + ww[i] / 2; for (const o of [-CIRC, 0, CIRC]) { x.save(); x.translate(cx + o, y + (dy || 0)); if (i) x.scale(k, k); if (before) before(x, s, ww[i]); x.fillStyle = st || INK; x.font = f.replace('$', s + 'px'); x.fillText(t, 0, 0); x.restore(); } px += ww[i] + gap; });
  };
  // Red marks relief (what the distance field follows), green the pigment class, blue flat paint.
  const INK = '#f00', RUBRIC = '#f80', GOLD = '#ff0', FLAT = '#00f';

  /* ---------- 0: now. LED tickers full of praise ---------- */
  const PRAISE = ['ICONIC', 'obsessed', '10/10', 'I SCREAMED', '*****', 'no notes', 'LITERALLY CRYING', 'a masterpiece', 'QUEEN', 'chef\'s kiss', 'SO REAL',
    'life changing', 'GOATED', 'jaw on the floor', 'five stars', 'STUNNING', 'I can\'t even', 'insanely good', 'KING', 'breathtaking', 'WE ARE NOT WORTHY', 'genius', 'flawless', 'MOTHER',
    'she ate', 'take my money', 'LEGEND', 'perfect', 'best thing ever', 'SLAY', 'unreal', 'I\'m shaking', 'magnum opus', 'redefines everything', 'ily', 'WOW'];
  const ROWS0 = [1, 1, 2, 1, 1, 1, 2, 1, 1, 2, 1, 2]; // 16 units
  DB.rowOf = []; ROWS0.forEach((h, i) => { for (let k = 0; k < h; k++) DB.rowOf.push(i); });
  function heart(x, cx, cy, s) { x.beginPath(); x.moveTo(cx, cy + s * .9); x.bezierCurveTo(cx - s * 1.5, cy - s * .1, cx - s * .8, cy - s * 1.1, cx, cy - s * .35); x.bezierCurveTo(cx + s * .8, cy - s * 1.1, cx + s * 1.5, cy - s * .1, cx, cy + s * .9); x.fill(); }
  function star(x, cx, cy, s) { x.beginPath(); for (let i = 0; i < 10; i++) { const r = i & 1 ? s * .42 : s, a = -Math.PI / 2 + i * Math.PI / 5; x[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a)); } x.fill(); }
  function tile0() {
    const [c, x] = tileCanvas(); let y = 0, k = 0;
    const cols = ['#ff2f86', '#ffffff', '#ff6fb0', '#ffd23c', '#ffffff', '#8f7bff', '#ff2f86', '#58e0ff'];
    ROWS0.forEach((h, r) => {
      const H = h * U / 16, s = H * .86; x.font = `${s}px "DB Mono"`; let px = 0; const items = [];
      for (let tries = 0; px < U * .86 && tries < 40; tries++) { const t = PRAISE[(k * 7 + r * 5) % PRAISE.length]; k++; const w = t === '*****' ? s * 4.6 : x.measureText(t).width; if (px + w + s * .9 > U) { if (items.length) break; continue; } items.push([t, w]); px += w + s * .9; }
      const gap = (U - items.reduce((a, b) => a + b[1], 0)) / items.length; px = gap / 2;
      items.forEach(([t, w], i) => {
        x.fillStyle = cols[(k + i * 3 + r) % cols.length];
        if (t === '*****') { x.fillStyle = '#ffd23c'; for (let j = 0; j < 5; j++) star(x, px + s * (.46 + j * .92), y + H * .5, s * .44); }
        else x.fillText(t, px, y + H * .77);
        x.fillStyle = '#ff2f58'; heart(x, px + w + gap / 2, y + H * .5, H * .26); px += w + gap;
      });
      y += H;
    });
    return c;
  }
  function big0() {
    const [c, x] = bigCanvas(), F = '$ "DB Neon"', m = CIRC / 2, PINK = '#f00', AMBER = '#f50', BLUE = '#fa0', VIOLET = '#ff0'; // green channel picks the gas
    ring(x, 11.2, [['ADULATORY', 6.4, F, PINK], ['10/10', 5, F, AMBER]]);
    ring(x, 19.4, [['OBSESSED', 4.6, F, BLUE], ['ICONIC', 4.2, F, VIOLET], ['NO NOTES', 3.6, F, AMBER]]);
    x.fillStyle = AMBER; for (let i = 0; i < 5; i++) star(x, m - 9.2 + i * 4.6, 25.2, 1.9);
    x.fillStyle = PINK; for (const q of [-19, 19, -25, 25]) heart(x, m + q, 25, 2.1);
    ring(x, 32.7, [['adulatory, adj.', 3.8, F, VIOLET], ['LEGEND', 3.6, F, BLUE], ['QUEEN', 3.6, F, PINK]]);
    return c;
  }

  /* ---------- 1: 1755. A forme of lead type, so everything is backwards ---------- */
  const longS = s => s.replace(/s(?=[a-z])/g, '\u017f');
  const JOHNSON = [
    [['ADULA\u2019TION. ', 0], ['n.s. [adulation, Fr. adulatio, Lat.] ', 1], ['Flattery; high compliment.', 0]],
    [['ADULATORY. ', 0], ['adj. [adulatorius, Lat.] ', 1], ['Flattering; full of compliments.', 0]],
    [['To FAWN. ', 0], ['v.n. ', 1], ['To court by frisking before one: as a dog.', 0]],
    [['DOG. ', 0], ['n.s. ', 1], ['A domestick animal remarkably various in his species; comprising the mastiff, the spaniel, the buldog, the greyhound, the hound, the terrier, and the cur, with many others.', 0]],
    [['ETYMO\u2019LOGIST. ', 0], ['n.s. ', 1], ['One who searches out the original of words.', 0]],
    [['LEXICO\u2019GRAPHER. ', 0], ['n.s. ', 1], ['A writer of dictionaries; a harmless drudge, that busies himself in tracing the original, and detailing the signification of words.', 0]],
  ];
  function tile1() {
    const [c, x] = tileCanvas(); const N = 22, LH = U / N, S = LH * .8, X0 = 70, X1 = U - 70;
    x.translate(U, 0); x.scale(-1, 1);
    const font = it => `${it ? 'italic ' : ''}${S}px "DB Fell"`;
    // break entries into justified lines of [char, italic, width]
    const lines = []; let e = 0;
    while (lines.length < N) {
      const chars = []; for (const [t, it] of JOHNSON[e++ % JOHNSON.length]) for (const ch of longS(t)) { x.font = font(it); chars.push([ch, it, x.measureText(ch).width + 1.5]); }
      let i = 0, first = true;
      while (i < chars.length && lines.length < N) {
        let w = first ? 0 : S * 1.1, j = i, brk = -1; const x0 = w;
        while (j < chars.length && w + chars[j][2] <= X1 - X0) { w += chars[j][2]; if (chars[j][0] === ' ') brk = j; j++; }
        const end = j >= chars.length, stop = end ? j : brk; const ln = chars.slice(i, stop); lines.push({ ln, end, x0 }); i = stop + 1; first = false;
      }
    }
    lines.forEach(({ ln, end, x0 }, r) => {
      const y = r * LH, sum = ln.reduce((a, b) => a + b[2], 0), sp = ln.filter(q => q[0] === ' ').length, extra = end || !sp ? 0 : (X1 - X0 - x0 - sum) / sp;
      let px = X0 + x0; const body = (w, v) => { x.fillStyle = `rgb(0,0,${v})`; x.fillRect(px + 1.2, y + 3, w - 2.4, LH - 6); };
      if (x0) { px = X0; body(x0, 110); px += x0; }
      for (const [ch, it, w0] of ln) { const w = ch === ' ' ? w0 + extra : w0; body(w, ch === ' ' ? 110 : 255); if (ch !== ' ') { x.globalCompositeOperation = 'lighter'; x.fillStyle = INK; x.font = font(it); x.fillText(ch, px + .75, y + LH * .74); x.globalCompositeOperation = 'source-over'; } px += w; }
      while (px < X1 - 4) { const w = Math.min(LH * 1.02, X1 - px); body(w, 110); px += w; }
    });
    x.fillStyle = 'rgb(0,0,150)'; x.fillRect(4, 0, 58, U); x.fillRect(U - 62, 0, 58, U); // furniture
    return c;
  }
  function big1() {
    const [c, x] = bigCanvas(), F = '$ "DB Fell"', I = 'italic $ "DB Fell"', m = CIRC / 2; x.translate(CIRC, 0); x.scale(-1, 1); x.fillStyle = INK;
    ring(x, 11.4, [['ADULATORY.', 7, F], ['adj.', 6, I]]);
    ring(x, 20.4, [['Flattering;', 7.4, F], ['[adulatorius, Lat.]', 4.6, I]]);
    ring(x, 28.6, [['full of', 7.4, F], ['compliments.', 7, F]]);
    x.fillRect(0, 31.4, CIRC, .28); x.fillRect(0, 32.1, CIRC, .1);
    return c;
  }

  /* ---------- 2: 1390. Vellum, iron-gall ink, burnished gold ---------- */
  const CHAUCER = 'Lat us now touche the vice of flaterynge, which ne comth nat gladly but for drede or for coveitise. Flaterye is generally wrongful preisynge. Flatereres been the develes norices, that norissen his children with milk of losengerie. ' +
    'But certes flaterye, that maketh a man to enhauncen his herte and his contenance. Flatereres been the develes enchauntours. Flatereres been the develes chapelleyns, that syngen evere placebo.';
  const LANGLAND = 'Ac ther ne was leon ne leopard that on laundes wenten, neither bere ne boor, ne oother beest wilde, that ne fil to hir feet and fawned with the taillies. And if thei kouthe han ycarped, by Crist, as I trowe, thei wolde have yfed that folk bifore wilde foweles.';
  function vine(x, x0, y0, len, dir, s) { // a curling stem with leaves
    x.lineCap = 'round';
    for (let i = 0; i < len; i++) { const t = i / len, y = y0 + dir * i * s * .9, dx = Math.sin(i * .9) * s * .5; x.lineWidth = s * .12; x.beginPath(); x.arc(x0 + dx, y, s * .42, i, i + 4.2); x.stroke(); x.beginPath(); x.ellipse(x0 + dx + (i & 1 ? s * .62 : -s * .62), y, s * .2, s * .1, i * 1.7, 0, 7); x.fill(); }
  }
  function tile2() {
    const [c, x] = tileCanvas(); const N = 18, LH = U / N, S = LH * .86, X0 = 190, X1 = U - 130; let row = 0;
    const setBlock = (text, versal, rows) => {
      const words = text.split(' '); let i = 0; const r0 = row, box = LH * 3; let first = true;
      while (row < r0 + rows) {
        const ind = row < r0 + 3 ? box + 24 : 0; let w = 0, j = i; x.font = `${S}px "DB Black"`; const W = X1 - X0 - ind, sp = S * .24, ln = [];
        while (w < W) { const t = words[j % words.length]; const tw = x.measureText(first && j === 0 ? t.slice(1) : t).width; if (w + tw > W) break; ln.push([first && j === 0 ? t.slice(1) : t, tw]); w += tw + sp; j++; }
        const gap = ln.length > 1 ? (W - ln.reduce((a, b) => a + b[1], 0)) / (ln.length - 1) : 0; let px = X0 + ind;
        ln.forEach(([t, tw]) => { x.fillStyle = /^[A-Z]/.test(t) ? RUBRIC : INK; if (/flater|losenger|fawned|taillies|herte/.test(t)) x.fillStyle = RUBRIC; x.fillText(t.replace(/s(?=[a-z])/g, '\u017f'), px, (row + .78) * LH); px += tw + gap; });
        i = j; first = false; row++;
      }
      x.fillStyle = FLAT; x.fillRect(X0 - 6, r0 * LH + 10, box - 12, box - 20);
      x.strokeStyle = GOLD; x.lineWidth = 9; x.strokeRect(X0 - 6, r0 * LH + 10, box - 12, box - 20);
      x.fillStyle = GOLD; x.textAlign = 'center'; x.font = `${LH * 3.1}px "DB BlackBold"`; x.fillText(versal, X0 + box / 2 - 12, r0 * LH + box * .82); x.textAlign = 'left';
      x.strokeStyle = GOLD; x.fillStyle = GOLD; vine(x, 92, r0 * LH + 40, Math.floor((rows - .8) * LH / 76), 1, 84);
    };
    setBlock(CHAUCER, 'L', 10); setBlock(LANGLAND, 'A', 8);
    return c;
  }
  function big2() {
    const [c, x] = bigCanvas(), B = '$ "DB BlackBold"', T = '$ "DB Black"';
    const box = (x, s) => { const b = s * 1.02, t = -s * .80; x.fillStyle = FLAT; x.fillRect(-b / 2, t, b, b); x.strokeStyle = GOLD; x.lineWidth = .2; x.strokeRect(-b / 2, t, b, b); x.lineWidth = .06; x.strokeRect(-b / 2 + .32, t + .32, b - .64, b - .64); };
    ring(x, 10.8, [['dulacioun', 7.6, B, GOLD], ['flaterye', 6, B, RUBRIC], ['A', 8.4, B, GOLD, 0, box]]);
    ring(x, 20, [['Flatereres', 7, B, RUBRIC], ['been the', 5, T, INK], ['develes', 5.6, B, GOLD]]);
    ring(x, 28.6, [['norices', 7.6, B, GOLD], ['losengerie', 5.6, B, RUBRIC], ['placebo', 5.6, B, GOLD]]);
    x.strokeStyle = GOLD; x.fillStyle = GOLD; for (let k = 0; k < 6; k++) { x.save(); x.translate(4.7 + k * CIRC / 6, 32.6); x.rotate(-Math.PI / 2); vine(x, 0, -4.2, 11, 1, .86); x.restore(); }
    return c;
  }

  /* ---------- 3: 55 BC. Marble, V-cut and once painted red ---------- */
  const LUCRETIUS = ['INRITATA CANVM CVM PRIMVM MAGNA MOLOSSVM', 'MOLLIA RICTA FREMVNT DVROS NVDANTIA DENTES', 'LONGE ALIO SONITV RABIES RESTRICTA MINATVR', 'ET CVM IAM LATRANT ET VOCIBVS OMNIA COMPLENT',
    'AT CATVLOS BLANDE CVM LINGVA LAMBERE TEMPTANT', 'AVT VBI EOS LACTANT PEDIBVS MORSVQVE POTENTES', 'SVSPENSIS TENEROS IMITANTVR DENTIBVS HAVSTVS', 'LONGE ALIO PACTO GANNITV VOCIS ADVLANT',
    'ET CVM DESERTI BAVBANTVR IN AEDIBVS AVT CVM', 'PLORANTIS FVGIVNT SVMMISSO CORPORE PLAGAS'];
  const justify = (x, words, x0, x1, y, dots) => {
    const ws = words.map(w => x.measureText(w).width), gap = (x1 - x0 - ws.reduce((a, b) => a + b, 0)) / Math.max(1, words.length - 1); let px = x0;
    words.forEach((w, i) => { x.fillText(w, px, y); px += ws[i]; if (dots && i < words.length - 1) { x.beginPath(); x.moveTo(px + gap / 2, y - dots * 2.9); x.lineTo(px + gap / 2 + dots * .8, y - dots * 1.5); x.lineTo(px + gap / 2 - dots * .8, y - dots * 1.7); x.fill(); } px += gap; });
  };
  function tile3() {
    const [c, x] = tileCanvas(), N = 20, LH = U / N; x.fillStyle = INK;
    LUCRETIUS.forEach((l, i) => { const w = l.split(' '), h = Math.ceil(w.length / 2); [w.slice(0, h), w.slice(h)].forEach((ws, k) => {
      let s = LH * .8; x.font = `${s}px "DB Roman"`; s *= Math.min(1, (U - 300 - ws.length * 26) / x.measureText(ws.join('')).width); x.font = `${s}px "DB Roman"`; justify(x, ws, 120, U - 120, (i * 2 + k + .5) * LH + s * .35, s * .15); }); });
    return c;
  }
  function big3() {
    const [c, x] = bigCanvas(), F = '$ "DB Roman"';
    ring(x, 11.4, [['ADVLARI', 8.4, F], ['LVCRETIVS·V', 4.4, F]]);
    ring(x, 19.6, [['GANNITV·VOCIS', 5, F], ['LONGE·ALIO', 4, F]]);
    ring(x, 28.8, [['ADVLANT', 8.4, F], ['PACTO', 6, F]]);
    return c;
  }

  /* ---------- 4: 700 BC. Black gloss and terracotta, written the way the ox turns ---------- */
  const HOMER = ['ΕΝΘΑΚΥΩΝΚΕΙΤΑΡΓΟΣΕΝΙΠΛΕΙΟΣ', 'ΔΗΤΟΤΕΓΩΣΕΝΟΗΣΕΝΟΔΥΣΣΕΑ', 'ΕΓΓΥΣΕΟΝΤΑΟΥΡΗΙΜΕΝΡΟΓΕΣΗΝΕ', 'ΚΑΙΟΥΑΤΑΚΑΒΒΑΛΕΝΑΜΦΩ', 'ΑΣΣΟΝΔΟΥΚΕΤΕΠΕΙΤΑΔΥΝΗΣΑΤΟ', 'ΟΙΟΑΝΑΚΤΟΣΕΛΘΕΜΕΝΑΥΤΑΡΟ', 'ΝΟΣΦΙΝΙΔΩΝΑΠΟΜΟΡΞΑΤΟΔΑΚΡΥ', 'ΑΥΤΙΚΙΔΟΝΤΟΔΥΣΗΑΕΕΙΚΟΣΤΩΙ'];
  const meander = (x, x0, y, w, n, h) => { // running key, n units across w
    const u = w / n, k = u / 5; x.lineWidth = h / 7; x.beginPath();
    for (let i = 0; i < n; i++) { const a = x0 + i * u, t = y, b = y + h; x.moveTo(a, b); x.lineTo(a, t); x.lineTo(a + 4 * k, t); x.lineTo(a + 4 * k, b - h * .28); x.lineTo(a + 2 * k, b - h * .28); x.lineTo(a + 2 * k, t + h * .36); x.moveTo(a, b); x.lineTo(a + u, b); x.lineTo(a + u, t); }
    x.stroke();
  };
  function hound(x, cx, cy, s, t) { // geometric-period running dog, nose to the right
    x.save(); x.translate(cx, cy); x.scale(s, s); x.lineJoin = 'round'; x.lineCap = 'round';
    x.beginPath(); // body: deep chest, waist drawn in, long neck and muzzle
    x.moveTo(-.98, -.30); x.bezierCurveTo(-.86, -.50, -.60, -.44, -.36, -.36); x.bezierCurveTo(-.10, -.28, .12, -.42, .34, -.46);
    x.bezierCurveTo(.52, -.52, .60, -.66, .72, -.78); x.lineTo(.70, -1.02); x.lineTo(.84, -.86); x.lineTo(.90, -.98); x.lineTo(.95, -.80);
    x.bezierCurveTo(1.06, -.76, 1.20, -.70, 1.34, -.66); x.lineTo(1.33, -.58); x.bezierCurveTo(1.18, -.56, 1.04, -.56, .94, -.54);
    x.bezierCurveTo(.86, -.40, .80, -.22, .64, -.06); x.bezierCurveTo(.48, .04, .34, .0, .20, -.10); x.bezierCurveTo(-.02, -.22, -.26, -.24, -.42, -.18);
    x.bezierCurveTo(-.56, -.06, -.78, -.02, -.92, -.10); x.closePath(); x.fill();
    const leg = pts => { x.beginPath(); x.moveTo(pts[0], pts[1]); x.lineWidth = .13; x.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); x.stroke(); x.lineWidth = .075; x.beginPath(); x.moveTo(pts[4], pts[5]); x.quadraticCurveTo(pts[6], pts[7], pts[8], pts[9]); x.lineTo(pts[8] + .12, pts[9] + .02); x.stroke(); };
    const q = t ? .22 : 0;
    leg([.52, -.12, .74, .06, .92 + q, .02, 1.10, .12, 1.34 - q, .26]); leg([.44, -.10, .60, .16, .70 - q, .20, .84, .38, 1.02 - q, .50]);
    leg([-.76, -.16, -.70, .12, -.92 + q, .24, -1.14, .30, -1.36 + q, .50]); leg([-.66, -.14, -.48, .16, -.66 + q, .32, -.80, .46, -1.02 + q * 2, .60]);
    x.lineWidth = .07; x.beginPath(); x.moveTo(-.94, -.34); x.bezierCurveTo(-1.16, -.52, -1.40, -.60, -1.44, -.86); x.bezierCurveTo(-1.44, -1.06, -1.20, -1.08, -1.18, -.92); x.stroke();
    x.restore();
  }
  function tile4() {
    const [c, x] = tileCanvas(); const N = 12, LH = U / N; x.fillStyle = INK; x.strokeStyle = INK; let k = 0;
    for (let r = 0; r < N; r++) {
      const y = r * LH;
      if (r % 6 === 0) { meander(x, 0, y + LH * .2, U, 14, LH * .56); continue; }
      if (r % 6 === 5) { x.fillStyle = INK; for (let i = 0; i < 28; i++) { x.beginPath(); x.moveTo(i * U / 28, y + LH * .85); x.lineTo((i + .5) * U / 28, y + LH * .15); x.lineTo((i + 1) * U / 28, y + LH * .85); x.fill(); } continue; }
      const l = HOMER[k], back = k++ & 1; x.save(); if (back) { x.translate(U, 0); x.scale(-1, 1); }
      x.font = `${LH * .74}px "DB Greek"`; const g = [...l], w = g.map(q => x.measureText(q).width), sum = w.reduce((a, b) => a + b, 0), sq = Math.min(1, (U - 220) / sum); x.translate(110, 0); x.scale(sq, 1); const gap = Math.max(0, ((U - 220) / sq - sum) / (g.length - 1)); let px = 0;
      g.forEach((q, i) => { x.fillText(q, px, y + LH * .76); px += w[i] + gap; }); x.restore();
    }
    return c;
  }
  function big4() {
    const [c, x] = bigCanvas(); const m = CIRC / 2; x.textAlign = 'center'; x.fillStyle = INK; x.strokeStyle = INK;
    const F = '$ "DB Greek"';
    meander(x, 0, 2.2, CIRC, 28, 1.5);
    for (let i = 0; i < 7; i++) hound(x, (i + .5) * CIRC / 7, 8.4, 2.5, i & 1);
    x.fillRect(0, 10.6, CIRC, .16); x.fillRect(0, 10.95, CIRC, .06);
    ring(x, 18.2, [['ΟΥΡΗΙ·ΕΣΗΝΕ', 7.2, F], ['ΑΡΓΟΣ', 7, F]]);
    x.fillStyle = INK; x.fillRect(0, 20.1, CIRC, .06); x.fillRect(0, 20.35, CIRC, .16);
    x.save(); x.translate(CIRC, 0); x.scale(-1, 1); x.textAlign = 'center'; x.font = '9px "DB Greek"'; x.fillText('ΣΑΙΝΩ', m, 28.8); x.restore();
    for (const q of [-21, 27.5]) hound(x, m + q, 27.2, 3.2, 1); hound(x, m + 17.5, 27.2, 3.2, 0);
    meander(x, 0, 31.6, CIRC, 28, 1.5);
    return c;
  }

  /* ---------- 5: before writing. Only asterisks, hands and paws ---------- */
  const paw = (x, cx, cy, s, a) => { x.save(); x.translate(cx, cy); x.rotate(a); x.scale(s, s); const e = (px, py, rx, ry, r) => { x.beginPath(); x.ellipse(px, py, rx, ry, r, 0, 7); x.fill(); };
    x.beginPath(); x.moveTo(0, -.02); x.bezierCurveTo(.30, .02, .44, .36, .30, .46); x.bezierCurveTo(.18, .52, .10, .42, 0, .44); x.bezierCurveTo(-.10, .42, -.18, .52, -.30, .46); x.bezierCurveTo(-.44, .36, -.30, .02, 0, -.02); x.fill();
    e(-.16, -.30, .12, .19, -.08); e(.16, -.30, .12, .19, .08); e(-.42, -.06, .11, .17, -.4); e(.42, -.06, .11, .17, .4); x.restore(); };
  const asterisk = (x, cx, cy, s) => { for (let i = 0; i < 6; i++) { x.save(); x.translate(cx, cy); x.rotate(i * Math.PI / 3); x.beginPath(); x.moveTo(-.05 * s, 0); x.quadraticCurveTo(-.26 * s, -.7 * s, 0, -s); x.quadraticCurveTo(.26 * s, -.7 * s, .05 * s, 0); x.fill(); x.restore(); } };
  function big5() {
    const [c, x] = bigCanvas(); const m = CIRC / 2; x.fillStyle = INK;
    asterisk(x, m, 9.4, 2.7); asterisk(x, m + 13, 14.5, 1.3); asterisk(x, m - 14, 13, 1.7); asterisk(x, m - 6.6, 18, .9); asterisk(x, m + 6, 19.5, 1.1); asterisk(x, m + 25, 10, 2.2); asterisk(x, m - 24.6, 21, 1.6); asterisk(x, m + 21, 22, 1.4);
    // tracks: a dog went down here first
    for (let i = 0; i < 30; i++) { const t = i / 29, y = 3 + t * 32, px = m + Math.sin(t * 5.2) * 5.2 - 1.5, a = Math.PI + Math.cos(t * 5.2) * -.62; const side = i & 1 ? .42 : -.42; paw(x, px + Math.cos(a) * side, y + Math.sin(a) * side, .8, a); }
    return c;
  }
  const flat = () => canvas(4, 4)[0];

  /* ---------- GPU side ---------- */
  const NOISE = `
  float h21(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
  vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
  float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  float vn(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 a=mod(i,per),b=mod(i+1.,per);
    return mix(mix(h21(a),h21(vec2(b.x,a.y)),f.x),mix(h21(vec2(a.x,b.y)),h21(b),f.x),f.y); }
  float fb(vec2 uv,float f,int o){ float s=0.,a=.5,n=0.; for(int i=0;i<o;i++){ s+=a*vn(uv*f+float(i)*0.,f); n+=a; a*=.5; f*=2.; } return s/n; }
  float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); 
    return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fb3(vec3 p,int o){ float s=0.,a=.5,n=0.; for(int i=0;i<o;i++){ s+=a*n3(p); n+=a; a*=.5; p=p*2.03+7.1; } return s/n; }
  vec3 vor(vec2 p,float per){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; vec2 id=vec2(0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,per); vec2 r=g+h22(c)*.8+.1-f; float d=dot(r,r); if(d<a){b=a;a=d;id=c;}else if(d<b)b=d; } return vec3(sqrt(b)-sqrt(a),id); }
  `;
  // At run time the lattice lives in a 3D texture, one fetch per octave. n3h stays exact because the terrain needs the precision.
  DB.NOISE = NOISE.replace('float n3(vec3 p)', 'float n3h(vec3 p)').replace('float fb3(', `uniform highp sampler3D tN;
  float n3(vec3 p){ vec3 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return textureLod(tN,(i+f+.5)/64.,0.).r; }
  float fb3(`);
  DB.bakeNoise = () => {
    const gl = DB.gl, n = 64, d = new Uint8Array(n * n * n); let s = 1234567; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s >> 9 & 255; }
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8, n, n, n); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, n, n, n, gl.RED, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const [k, v] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.REPEAT], ['WRAP_T', gl.REPEAT], ['WRAP_R', gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_3D, gl['TEXTURE_' + k], v);
    DB.noise3 = { t, target: gl.TEXTURE_3D };
    // the Milky Way never changes, so paint it once on an octahedral map: rgb light, a star density
    const sky = DB.texture(1024, 1024, 'RGBA16F'), f = DB.fbo([{ tex: sky }]); DB.target(f); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); DB.program(DB.skyFS, 0, 'sky').use({ tN: DB.noise3 }).draw(); DB.freeFbo(f); DB.sky = sky;
  };

  const JINIT = `uniform sampler2D uM; out uvec4 o; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); bool in_=texelFetch(uM,p,0).r>.5; uvec2 n=uvec2(65535u),c=uvec2(p); o=in_?uvec4(c,n):uvec4(n,c); }`;
  const JSTEP = `uniform usampler2D uJ; uniform int uK; uniform vec2 uPx; uniform ivec2 uN; uniform ivec2 uWrap; out uvec4 o;
  vec2 dl(vec2 d){ if(uWrap.x==1) d.x-=float(uN.x)*round(d.x/float(uN.x)); if(uWrap.y==1) d.y-=float(uN.y)*round(d.y/float(uN.y)); return d*uPx; }
  void main(){ ivec2 p=ivec2(gl_FragCoord.xy); uvec4 b=uvec4(65535u); float da=1e9,db=1e9;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 q=p+ivec2(x,y)*uK; if(uWrap.x==1)q.x=(q.x+uN.x)%uN.x; if(uWrap.y==1)q.y=(q.y+uN.y)%uN.y; if(q.x<0||q.y<0||q.x>=uN.x||q.y>=uN.y)continue;
      uvec4 s=texelFetch(uJ,q,0);
      if(s.x!=65535u){ vec2 d=dl(vec2(s.xy)-vec2(p)); float l=dot(d,d); if(l<da){da=l;b.xy=s.xy;} }
      if(s.z!=65535u){ vec2 d=dl(vec2(s.zw)-vec2(p)); float l=dot(d,d); if(l<db){db=l;b.zw=s.zw;} } }
    o=b; }`;
  const JOUT = `uniform usampler2D uJ; uniform sampler2D uM; uniform vec2 uPx; uniform ivec2 uN; uniform ivec2 uWrap; uniform int uBig; out vec4 o;` + NOISE + `
  vec2 dl(vec2 d){ if(uWrap.x==1) d.x-=float(uN.x)*round(d.x/float(uN.x)); if(uWrap.y==1) d.y-=float(uN.y)*round(d.y/float(uN.y)); return d*uPx; }
  float sd(ivec2 p){ if(uWrap.x==1)p.x=(p.x+uN.x)%uN.x; else p.x=clamp(p.x,0,uN.x-1); if(uWrap.y==1)p.y=(p.y+uN.y)%uN.y; else p.y=clamp(p.y,0,uN.y-1); uvec4 s=texelFetch(uJ,p,0); float hp=.5*min(uPx.x,uPx.y);
    float a=s.x==65535u?9.:length(dl(vec2(s.xy)-vec2(p))), b=s.z==65535u?9.:length(dl(vec2(s.zw)-vec2(p))); return a<b?max(b-hp,0.):-max(a-hp,0.); }
  void main(){ ivec2 p=ivec2(gl_FragCoord.xy); float s=0.,w=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float k=exp(-.7*float(x*x+y*y)); s+=k*sd(p+ivec2(x,y)); w+=k; } s/=w;
    vec4 m=texelFetch(uM,p,0); uvec4 nj=texelFetch(uJ,p,0); vec4 mi=nj.x==65535u?vec4(1,0,0,1):texelFetch(uM,ivec2(nj.xy),0); float cls=mi.g/max(mi.r,.01); if(m.b>.5&&m.r<.3)cls=-1.;
    if(uBig==5){ // the oldest wall has no letters: carve it like water and muscle would
      vec2 uv=(vec2(p)+.5)/vec2(uN); float a=uv.x*6.2831853; vec3 q=vec3(cos(a),0.,sin(a))*9.; q.y=uv.y*36.; 
      vec3 w3=vec3(fb3(q*.16,4),fb3(q*.16+11.,4),fb3(q*.16+23.,4))-.5; vec3 e=q*vec3(.30,.115,.30)+w3*3.4; 
      float r1=1.-abs(2.*fb3(e,4)-1.), r2=1.-abs(2.*fb3(e*2.1+5.,3)-1.); float r3=1.-abs(2.*fb3(e*vec3(4.6,2.4,4.6)+9.,3)-1.); float r=pow(smoothstep(.35,1.,r1),1.6)*.80+pow(smoothstep(.45,1.,r2),1.5)*.34+pow(smoothstep(.4,1.,r3),1.5)*.13;
      float h=-.42+r*.92; h=mix(h,min(h,-.02),smoothstep(-.5,-.05,s)*.7); h-=.16*smoothstep(-.02,.07,s); o=vec4(h,smoothstep(-.03,.03,s),0,1); return; }
    o=vec4(s,cls,0,1); }`;

  // Height, albedo and roughness for one 7 m tile. uv.y grows downwards like the canvas.
  const COMPOSE = `uniform sampler2D uM, uS; uniform int uE; uniform float uT; in vec2 vUV; layout(location=0) out vec4 oH; layout(location=1) out vec4 oA; layout(location=2) out vec4 oB;` + NOISE + `
  void main(){ vec2 uv=vUV; vec4 m=texture(uM,uv); float s=texture(uS,uv).r; float h=0.; vec3 c=vec3(0); float mt=0.,ro=.5;
    if(uE==0){ const float N=256.; vec2 g=uv*N; vec3 col=textureLod(uM,(floor(g)+.5)/N,2.2).rgb; float d=length(fract(g)-.5), dome=smoothstep(.46,.26,d); 
      col=pow(col,vec3(1.6)); c=mix(vec3(.018,.016,.022),col,dome); mt=dome*max(col.r,max(col.g,col.b)); h=.010*dome; vec2 p=abs(fract(uv*4.)-.5); float seam=smoothstep(.4985,.4965,max(p.x,p.y)); h-=.012*(1.-seam); c*=mix(.3,1.,seam); ro=.32; }
    if(uE==1){ float body=smoothstep(.1,.9,m.b/ max(.43,step(.6,m.b))); float full=step(.6,m.b+m.r); float n=fb(uv,24.,4), n2=fb(uv,160.,3); float face=smoothstep(-.0030,.0002,s), sh=smoothstep(-.0065,-.0010,s); 
      h=mix(-.05,mix(-.026,0.,full),smoothstep(.15,.6,max(m.b,m.r)))+.022*sh+ (n-.5)*.005; vec2 sc=uv*vec2(300.,40.); 
      c=mix(vec3(.46,.48,.51),vec3(.74,.75,.76),n)*(.78+.44*n2); c*=mix(.32,1.,smoothstep(.15,.6,max(m.b,m.r))); mt=1.; ro=.36+.22*n2; float ink=face*smoothstep(.02,.22,n); c=mix(c,vec3(.012,.011,.015),ink*.97); mt=mix(mt,0.,ink); ro=mix(ro,.20+.12*n2,ink); 
      float smear=smoothstep(.62,.8,fb(uv+3.,9.,3))*.35; c*=1.-smear; }
    if(uE==2){ float n=fb(uv,5.,5),n2=fb(uv,90.,3); float g=m.r>.15?m.g/m.r:0.; float in_=smoothstep(-.0022,.0018,s); 
      c=mix(vec3(.70,.55,.34),vec3(.90,.80,.60),n); c*=.88+.24*n2; float fol=smoothstep(.86,.95,vn(uv*380.,380.)); c*=1.-.22*fol; float edge=min(uv.x,1.-uv.x); c*=mix(.55,1.,smoothstep(0.,.05,edge)); h=.05*(n-.5)-.02*(1.-smoothstep(0.,.02,edge)); ro=.62;
      float ry=abs(fract(uv.y*18.-.8)-.5); c=mix(c,vec3(.55,.30,.20),.35*smoothstep(.485,.497,1.-ry)*step(.09,uv.x)*step(uv.x,.94)); 
      if(m.b>.4&&m.r<.4){ vec3 lap=mix(vec3(.02,.06,.33),vec3(.05,.13,.55),n2); float fil=smoothstep(.06,.02,abs(vor(uv*60.,60.).x-.12)); c=mix(lap,vec3(.75,.80,.95),fil*.45); ro=.5; h+=.004; }
      vec3 ink=mix(vec3(.05,.028,.018),vec3(.16,.085,.04),smoothstep(.45,.75,fb(uv+.3,40.,3))); vec3 rub=vec3(.62,.055,.025)*(.8+.4*n2); 
      if(g>.75){ float pil=sqrt(clamp(s/.022,0.,1.)); h+=.030*pil+.004*(fb(uv,70.,3)-.5)*pil; c=mix(c,vec3(1.,.70,.27)*(.85+.3*n2),in_); mt=in_; ro=mix(ro,.20+.16*n2,in_); }
      else { h+=.004*in_; c=mix(c,g>.3?rub:ink,in_*.96); ro=mix(ro,.42,in_); } }
    if(uE==3){ float w=fb(uv,4.,5), w2=fb(uv+vec2(.37,.11),4.,5); vec2 q=uv+(vec2(w,w2)-.5)*.34; float v=abs(fb(q,3.,5)-.5), v2=abs(fb(q+.5,7.,4)-.5); float vein=exp(-v*62.)*.9+exp(-v2*85.)*.45; 
      c=mix(vec3(.90,.87,.82),vec3(.80,.78,.75),w); c=mix(c,vec3(.33,.35,.40),clamp(vein,0.,1.)*.72); c=mix(c,vec3(.72,.52,.30),smoothstep(.62,.9,w2)*.25); ro=.26+.2*fb(uv,60.,2); 
      vec2 b=abs(fract(uv*vec2(1.,2.))-.5); float jt=min((.5-b.x),(.5-b.y)*.5); h=-.022*(1.-smoothstep(.0008,.004,jt)); c*=mix(.35,1.,smoothstep(.0005,.004,jt)); 
      float cut=max(s,0.); h-=min(cut*1.15,.05); float in_=smoothstep(-.001,.002,s); float keep=smoothstep(.36,.52,fb(uv,26.,4)); c=mix(c,mix(c*.7,vec3(.60,.075,.03),keep),in_); ro=mix(ro,.8,in_); h+=.004*(fb(uv,200.,2)-.5); }
    if(uE==4){ float n=fb(uv,6.,4),n2=fb(uv,120.,3); float in_=smoothstep(-.002,.002,s); vec3 terra=mix(vec3(.60,.21,.075),vec3(.80,.36,.15),n)*(.86+.28*n2); vec3 glo=mix(vec3(.016,.013,.013),vec3(.05,.026,.016),smoothstep(.55,.85,n)); 
      c=mix(glo,terra,in_); ro=mix(.13+.10*n,.62,in_); h=-.010*in_+.012*(n-.5); vec2 wv=uv+(vec2(fb(uv,8.,3),fb(uv+.4,8.,3))-.5)*.05; vec3 sh=vor(wv*5.,5.); float cr=smoothstep(.055,.012,sh.x); h-=.030*cr; h+=(h21(sh.yz)-.5)*.022; c=mix(c,vec3(.20,.10,.055),cr); ro=mix(ro,.9,cr); c*=.82+.36*h21(sh.yz+3.); 
      float cra=smoothstep(.05,.01,vor(uv*46.,46.).x)*(1.-in_); c=mix(c,vec3(.10,.05,.03),cra*.35); h-=.002*cra; float chip=smoothstep(.70,.74,fb(uv+.7,14.,4)); c=mix(c,vec3(.66,.33,.18)*(.8+.4*n2),chip); ro=mix(ro,.85,chip); h-=.008*chip; }
    if(uE==5){ float w=fb(uv,3.,5); float y=uv.y+.10*(w-.5)+.03*sin(uv.x*6.2831853*2.+w*5.); float l=fb(vec2(uv.x*.0+.2,fract(y)),36.,2), l2=vn(vec2(.5,y*150.),150.), n2=fb(uv,130.,3); 
      c=mix(vec3(.52,.11,.05),vec3(.90,.36,.14),l); c=mix(c,vec3(.96,.62,.36),smoothstep(.62,.8,l)*.7); c=mix(c,vec3(.30,.045,.035),smoothstep(.38,.22,l)*.8); c*=.85+.3*l2; h=.020*l+.007*l2+.016*(n2-.5)+.05*(w-.5); ro=.78; }
    oH=vec4(h,0,0,1); oA=vec4(sqrt(max(c,0.)),mt); oB=vec4(0,0,ro,1); }`;
  const FINISH = `uniform sampler2D uH,uR; uniform float uT; uniform float uN; in vec2 vUV; out vec4 o; void main(){ vec2 e=vec2(1./uN,0.); float k=uN/(2.*uT);
    float gx=(texture(uH,vUV+e.xy).r-texture(uH,vUV-e.xy).r)*k, gy=(texture(uH,vUV+e.yx).r-texture(uH,vUV-e.yx).r)*k; float h=texture(uH,vUV).r;
    float ao=1.; ao-=clamp((textureLod(uH,vUV,2.5).r-h)*16.,0.,.4); ao-=clamp((textureLod(uH,vUV,4.5).r-h)*10.,0.,.45);
    vec3 n=normalize(vec3(-gx,-gy,1.)); o=vec4(n.xy*.5+.5,texture(uR,vUV).b,clamp(ao,0.,1.)); }`;

  DB.bakeStrata = async progress => {
    const gl = DB.gl, P = { init: DB.program(JINIT, 0, 'jinit'), step: DB.program(JSTEP, 0, 'jstep'), out: DB.program(JOUT, 0, 'jout'), comp: DB.program(COMPOSE, 0, 'compose'), fin: DB.program(FINISH, 0, 'finish') };
    const W = {
      H: DB.texture(TS, TS, 'R16F', { layers: ERAS, mips: true, wrap: true }), A: DB.texture(TS, TS, 'RGBA8', { layers: ERAS, mips: true, wrap: true }),
      B: DB.texture(TS, TS, 'RGBA8', { layers: ERAS, mips: true, wrap: true }), G: DB.texture(BW, BH, 'RG16F', { layers: ERAS, mips: true, wrap: [true, false] }),
    };
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) for (const t of [W.A, W.B]) { gl.bindTexture(t.target, t.t); gl.texParameterf(t.target, an.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const field = (cv, wm, hm, wrapY, out, big) => { // mask canvas -> signed distance in metres
      const w = cv.width, h = cv.height, M = DB.canvasTexture(cv, { nearest: true, wrap: true }), px = [wm / w, hm / h], N = [w, h], wrap = [1, wrapY ? 1 : 0];
      const j = [0, 1].map(() => DB.texture(w, h, 'RGBA16UI', { nearest: true })), f = j.map(t => DB.fbo([{ tex: t }]));
      const iv = (p, n, v) => gl.uniform2iv(gl.getUniformLocation(p.p, n), v);
      DB.target(f[0]); P.init.use({ uM: M }).draw(); let a = 0;
      P.step.use(); iv(P.step, 'uN', N); iv(P.step, 'uWrap', wrap);
      const ks = []; for (let k = Math.max(w, h) >> 1; k >= 1; k >>= 1) ks.push(k); ks.push(2, 1);
      for (const k of ks) { DB.target(f[1 - a]); P.step.use({ uJ: j[a], uK: k, uPx: px }).draw(); a = 1 - a; }
      DB.target(out); P.out.use({ uJ: j[a], uM: M, uPx: px, uBig: big }); iv(P.out, 'uN', N); iv(P.out, 'uWrap', wrap); P.out.draw();
      f.forEach(DB.freeFbo); DB.freeTex(...j, M);
    };
    const tiles = [tile0, tile1, tile2, tile3, tile4, flat], bigs = [big0, big1, big2, big3, big4, big5];
    const hTmp = DB.texture(TS, TS, 'R16F', { mips: true, wrap: true }), rTmp = DB.texture(TS, TS, 'RGBA8', { wrap: true }), sTmp = DB.texture(TS, TS, 'RG16F', { wrap: true });
    const breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    for (let e = 0; e < ERAS; e++) {
      const fb = DB.fbo([{ tex: W.G, layer: e }]); field(bigs[e](), CIRC, ERA_H, false, fb, e); DB.freeFbo(fb);
      progress((e + .5) / ERAS); await breathe();
      const cv = tiles[e]();
      if (e < 5) { const fs = DB.fbo([{ tex: sTmp }]); field(cv, TILE, TILE, true, fs, -1); DB.freeFbo(fs); }
      const M = DB.canvasTexture(cv, { mips: true, wrap: true });
      const f1 = DB.fbo([{ tex: hTmp }, { tex: W.A, layer: e }, { tex: rTmp }]); DB.target(f1); P.comp.use({ uM: M, uS: sTmp, uE: e, uT: TILE }).draw(); DB.mips(hTmp); DB.freeFbo(f1);
      const f2 = DB.fbo([{ tex: W.H, layer: e }]); DB.target(f2); // copy height into its layer
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f2);
      COPY = COPY || DB.program(`uniform sampler2D uH; in vec2 vUV; out vec4 o; void main(){ o=texture(uH,vUV); }`, 0, 'copy'); COPY.use({ uH: hTmp }).draw(); DB.freeFbo(f2);
      const f3 = DB.fbo([{ tex: W.B, layer: e }]); DB.target(f3); P.fin.use({ uH: hTmp, uR: rTmp, uT: TILE, uN: TS }).draw(); DB.freeFbo(f3);
      DB.freeTex(M); progress((e + 1) / ERAS); await breathe();
    }
    [W.H, W.A, W.B, W.G].forEach(DB.mips); DB.freeTex(hTmp, rTmp, sTmp);
    DB.wall = W; DB.target(null);
    return W;
  };
  let COPY = null;
})();
