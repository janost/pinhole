/* The guest check: a printed form, filled in by hand as the argument goes on. */
'use strict';
const Bill = (() => {
  const W = 640, H = 1120, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const PRINT = '#12603c', INK = '#0d1a63', RED = '#b3130a', X0 = 46, X1 = W - 46, COL = W - 138, TOP = 304, ROW = 58, ROWS = 9;
  let rows = [], live = null, total = 0, dirty = true, notes = null, touch = false;
  const no = '00' + (3000 + Math.floor(Math.random() * 6999));

  const pen = (t, x, y, size, max, color = INK, tilt = 0) => {
    let s = size; g.font = `${s}px Pen, cursive`; const w = g.measureText(t).width; if (w > max) { s = Math.max(26, s * max / w); g.font = `${s}px Pen, cursive`; }
    g.save(); g.translate(x, y); g.rotate(tilt); g.fillStyle = color; g.globalAlpha = .92; g.fillText(t, 0, 0, max); g.strokeStyle = color; g.lineWidth = s * .022; g.strokeText(t, 0, 0, max); g.restore(); return Math.min(g.measureText(t).width, max);
  };
  /* One row of handwriting, squeezed onto two lines when it is long. */
  const row = (t, x, y, size, max, color, tilt) => {
    g.font = `${size}px Pen, cursive`; const w = g.measureText(t).width; if (w < max * 1.5 || !t.includes(' ')) return pen(t, x, y, size, max, color, tilt);
    let cut = 0; for (let i = 0; i < t.length; i++) if (t[i] === ' ' && Math.abs(i - t.length / 2) < Math.abs(cut - t.length / 2)) cut = i;
    pen(t.slice(0, cut), x, y - 17, size * .62, max, color, tilt); return pen(t.slice(cut + 1), x, y + 7, size * .62, max, color, tilt);
  };
  const print = (t, x, y, size, align = 'left', color = PRINT, sp = '0px') => { g.font = `700 ${size}px Print, sans-serif`; g.textAlign = align; g.letterSpacing = sp; g.fillStyle = color; g.fillText(t, x, y); g.textAlign = 'left'; g.letterSpacing = '0px'; };
  const line = (x0, y0, x1, y1, w = 2) => { g.strokeStyle = PRINT; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };

  function draw() {
    dirty = false; g.fillStyle = '#e4ecdc'; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
    for (let i = 0; i < 26; i++) { g.fillStyle = '#b9c4b0'; g.beginPath(); g.arc(12 + i * 24.6, 20, 4.5, 0, 7); g.fill(); }
    print('GUEST CHECK', X0 - 3, 120, 72, 'left', PRINT, '-1px'); print(no, X1, 118, 34, 'right', RED, '1px');
    line(X0, 140, X1, 140, 5);
    [['TABLE', X0, '1'], ['GUESTS', 196, '1 ?'], ['SERVER', 346, 'who?'], ['SOUP', 486, 'doubt']].forEach(([t, x, v], i) => { print(t, x + 10, 166, 20); pen(v, x + (i === 3 ? 10 : 26), 214, 54, 92, INK, -.03); if (i) line(x, 140, x, 228); });
    line(X0, 228, X1, 228, 3); print('CLAIM', X0 + 10, 262, 24); print('PROVEN', X1, 262, 24, 'right');
    for (let i = 0; i <= ROWS; i++) line(X0, TOP - 26 + i * ROW, X1, TOP - 26 + i * ROW, i ? 1.5 : 3); line(COL, 228, COL, TOP - 26 + ROWS * ROW, 1.5);
    const list = live !== null ? rows.concat([{ t: live, live: true }]) : rows, from = Math.max(0, list.length - ROWS);
    list.slice(from).forEach((r, i) => { const y = TOP + 18 + i * ROW, j = ((i + from) * 37 % 11 - 5) / 5;
      const w = row(r.t, X0 + (r.sub ? 40 : 8), y + j, r.sub ? 54 : 58, COL - X0 - (r.sub ? 56 : 24), r.sub ? RED : INK, j * .006);
      if (r.live) { g.fillStyle = INK; g.globalAlpha = .7; g.fillRect(X0 + 12 + w, y - 26, 3, 32); g.globalAlpha = 1; }
      if (r.v) pen(r.v, COL + 18, y, 60, 74, r.sub ? RED : INK, -.05); });
    const y = TOP - 26 + ROWS * ROW; line(X0, y, X1, y, 5); print('TOTAL TRUE', X0 + 4, y + 52, 42); pen(String(total), X1 - 74, y + 58, 84, 80, total ? RED : INK, -.06); line(X0, y + 74, X1, y + 74, 3);
    const n = notes || (touch ? ['Tap here and type a claim.', 'Press the soup to scoop and blow.', 'Let go to eat.'] : ['Type a claim. Enter sends it to the soup.', 'Hold the mouse on the soup to scoop and blow.', 'Let go to eat.']);
    n.forEach((t, i) => print(t, X0 + 4, y + 118 + i * 36, 27.5));
    print('THANK YOU', X1, H - 34, 24, 'right', RED); print('NO REFUNDS ON OPINIONS', X0 + 4, H - 34, 24);
    // fibre and a thumbprint of grease
    g.globalAlpha = .05; for (let i = 0; i < 500; i++) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect((i * 97.3) % W, (i * 211.7) % H, 6 + i % 9, 1.4); } g.globalAlpha = 1;
  }
  return {
    canvas: c, draw, get dirty() { return dirty; },
    live(t) { live = t; dirty = true; }, add(t, v = '', o = {}) { live = null; rows.push(Object.assign({ t, v }, o)); dirty = true; },
    mark(v) { if (rows.length) rows[rows.length - 1].v = v; dirty = true; }, total(n) { total = n; dirty = true; },
    notes(n) { notes = n; dirty = true; }, touch(v) { touch = v; dirty = true; }, clear() { rows = []; live = null; notes = null; dirty = true; }, get count() { return rows.length; },
  };
})();
