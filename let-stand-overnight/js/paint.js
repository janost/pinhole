'use strict';
/* Things painted by hand (well, by canvas): the china, the doily, and the kitchen it all sits in. */

function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

/* A trefoil or quatrefoil of loops, used on the plate, the lace and the page. */
function cloverPath(g, x, y, r, n, rot) {
  g.beginPath();
  for (let i = 0; i <= 90 * n; i++) {
    const a = i / (90 * n) * TAU, k = 0.30 + 0.70 * Math.pow(Math.abs(Math.cos(a * n / 2)), 0.75);
    const px = x + Math.cos(a + rot) * r * k, py = y + Math.sin(a + rot) * r * k;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  }
  g.closePath();
}

function paintPlate() {
  const S = 2048, c = makeCanvas(S, S), g = c.getContext('2d'), R = rng(77), U = S / 3.4;
  g.fillStyle = '#efece2'; g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  const ring = (r, w, col) => { g.strokeStyle = col; g.lineWidth = w * U; g.beginPath(); g.arc(0, 0, r * U, 0, TAU); g.stroke(); };
  ring(1.245, 0.012, '#2c8f8d'); ring(1.27, 0.022, '#7cc3bb'); ring(1.292, 0.006, '#c8963c');
  // rim: quince boughs, eight times
  const leaf = (x, y, a, l, col) => {
    g.save(); g.translate(x, y); g.rotate(a);
    const gr = g.createLinearGradient(0, 0, l, 0); gr.addColorStop(0, col[0]); gr.addColorStop(1, col[1]); g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.25, -l * 0.42, l * 0.75, -l * 0.36, l, 0); g.bezierCurveTo(l * 0.75, l * 0.30, l * 0.25, l * 0.34, 0, 0); g.fill();
    g.strokeStyle = 'rgba(240,240,220,.6)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(l * 0.05, 0); g.quadraticCurveTo(l * 0.5, -l * 0.05, l * 0.95, 0); g.stroke(); g.restore();
  };
  const greens = [['#2e6b4a', '#6aa36a'], ['#1f5a55', '#4f9a86'], ['#4a7a35', '#9ab45a']];
  for (let k = 0; k < 8; k++) {
    g.save(); g.rotate(k * TAU / 8 + TAU / 16);
    const rr = 1.425 * U, at = (t, dr) => [Math.cos(t) * (rr + dr), Math.sin(t) * (rr + dr)];
    g.strokeStyle = '#6b4a2c'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath();
    for (let i = 0; i <= 30; i++) { const t = -0.27 + i / 30 * 0.54, p = at(t, Math.sin(i / 30 * TAU) * 14); i ? g.lineTo(...p) : g.moveTo(...p); } g.stroke();
    for (let i = 0; i < 11; i++) { const t = -0.25 + i * 0.05, p = at(t, Math.sin((i * 0.05 + 0.02) / 0.54 * TAU) * 14); leaf(p[0], p[1], t + Math.PI / 2 + (i & 1 ? 0.9 : -0.9) + (R() - 0.5) * 0.4, 46 + R() * 22, greens[i % 3]); }
    for (const [t, dr, s] of [[-0.02, 6, 37], [0.09, -16, 27]]) {
      const p = at(t, dr), gr = g.createRadialGradient(p[0] - s * 0.3, p[1] - s * 0.35, s * 0.1, p[0], p[1], s * 1.1);
      gr.addColorStop(0, '#ffe58a'); gr.addColorStop(0.55, '#f0b52e'); gr.addColorStop(1, '#b97a16'); g.fillStyle = gr;
      g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, q = s * (1 + 0.07 * Math.cos(a * 3 + 0.6)); g.lineTo(p[0] + Math.cos(a) * q, p[1] + Math.sin(a) * q); } g.fill();
      g.fillStyle = '#5b3a1a'; g.beginPath(); g.arc(p[0] + s * 0.42, p[1] + s * 0.38, s * 0.13, 0, TAU); g.fill();
    }
    for (const t of [-0.17, 0.2]) { const p = at(t, -10); for (let i = 0; i < 5; i++) { g.fillStyle = '#f4b6a6'; g.beginPath(); g.arc(p[0] + Math.cos(i * TAU / 5) * 11, p[1] + Math.sin(i * TAU / 5) * 11, 9.5, 0, TAU); g.fill(); } g.fillStyle = '#c8963c'; g.beginPath(); g.arc(p[0], p[1], 6, 0, TAU); g.fill(); }
    g.restore();
    g.save(); g.rotate(k * TAU / 8); cloverPath(g, 1.425 * U, 0, 0.062 * U, 4, Math.PI / 4); g.lineWidth = 7; g.strokeStyle = '#2c8f8d'; g.stroke(); g.fillStyle = 'rgba(124,195,187,.35)'; g.fill(); g.restore();
  }
  ring(1.545, 0.007, '#2c8f8d');
  // Under the dessert, for whoever finishes it: the interchange again, as a maker's emblem.
  cloverPath(g, 0, 0, 0.62 * U, 4, Math.PI / 4); g.lineWidth = 0.05 * U; g.strokeStyle = '#2c8f8d'; g.stroke(); g.lineWidth = 0.008 * U; g.strokeStyle = '#efece2'; g.setLineDash([0.04 * U, 0.03 * U]); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#c8963c'; g.font = `italic 700 ${0.10 * U}px Besley, Georgia, serif`; g.textAlign = 'center'; g.fillText('no exit', 0, 0.90 * U);
  return c;
}

function paintDoily() {
  const S = 2048, c = makeCanvas(S, S), g = c.getContext('2d', { willReadFrequently: true }), U = S / 5, R = rng(5);
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.translate(S / 2, S / 2); g.lineCap = g.lineJoin = 'round';
  const thread = (w, a = 1) => { g.lineWidth = w; g.strokeStyle = `rgba(255,255,255,${a})`; };
  const P = (r, a) => [Math.cos(a) * r * U, Math.sin(a) * r * U];
  const circle = r => { g.beginPath(); g.arc(0, 0, r * U, 0, TAU); g.stroke(); };
  const arcs = (r0, r1, n, off) => { g.beginPath(); for (let i = 0; i < n; i++) { const a = (i + off) / n * TAU, b = (i + off + 1) / n * TAU, m = (a + b) / 2; g.moveTo(...P(r0, a)); g.bezierCurveTo(...P(r1 + 0.02, a + (m - a) * 0.25), ...P(r1 + 0.02, b - (b - m) * 0.25), ...P(r0, b)); } g.stroke(); };
  const spokes = (r0, r1, n, off = 0) => { g.beginPath(); for (let i = 0; i < n; i++) { const a = (i + off) / n * TAU; g.moveTo(...P(r0, a)); g.lineTo(...P(r1, a)); } g.stroke(); };
  thread(4.5); for (const r of [1.40, 1.50, 1.60, 1.70]) circle(r);
  thread(4.5); spokes(1.38, 1.70, 288);
  thread(4); arcs(1.70, 1.76, 96, 0); arcs(1.755, 1.815, 96, 0.5); arcs(1.81, 1.86, 96, 0);
  thread(6); circle(1.865); thread(4); circle(1.885);
  for (let i = 0; i < 32; i++) { // crocheted clovers
    const a = i / 32 * TAU, [x, y] = P(2.02, a);
    for (const [s, w] of [[0.098, 5], [0.074, 4], [0.048, 4]]) { cloverPath(g, x, y, s * U, 3, a); thread(w); g.stroke(); }
    thread(5); g.beginPath(); g.moveTo(...P(1.885, a)); g.lineTo(...P(1.985, a)); g.stroke();
    const b = (i + 0.5) / 32 * TAU; thread(4); g.beginPath(); g.moveTo(...P(1.885, b)); g.lineTo(...P(2.10, b)); g.stroke();
    for (let k = 0; k < 4; k++) { const [px, py] = P(1.93 + k * 0.05, b); g.beginPath(); g.arc(px, py, 6.5, 0, TAU); g.stroke(); }
  }
  thread(5); arcs(2.105, 2.13, 64, 0); thread(4.5); circle(2.105);
  thread(4); for (let k = 0; k < 4; k++) arcs(2.125 + k * 0.022, 2.18 + k * 0.026, 64, k & 1 ? 0 : 0.5);
  for (let i = 0; i < 64; i++) { const a = (i + 0.5) / 64 * TAU; thread(4); for (const d of [-0.017, 0, 0.017]) { const [x, y] = P(2.272 - Math.abs(d) * 0.9, a + d); g.beginPath(); g.arc(x, y, 6, 0, TAU); g.stroke(); } }
  // Emboss: coverage in red, slopes in green and blue.
  const d = g.getImageData(0, 0, S, S), A = d.data, H = new Float32Array(S * S);
  for (let i = 0; i < H.length; i++) H[i] = A[i * 4] / 255;
  const B = new Float32Array(S * S);
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) { const i = y * S + x; B[i] = (H[i] * 2 + H[i - 1] + H[i + 1] + H[i - S] + H[i + S]) / 6; }
  for (let y = 2; y < S - 2; y++) for (let x = 2; x < S - 2; x++) {
    const i = y * S + x, o = i * 4, tw = 0.5 + 0.12 * Math.sin((x + y) * 1.3);
    A[o + 1] = 255 * clamp(tw + (B[i + 1] - B[i - 1]) * 0.9, 0, 1); A[o + 2] = 255 * clamp(tw + (B[i + S] - B[i - S]) * 0.9, 0, 1); A[o + 3] = 255;
  }
  g.setTransform(1, 0, 0, 1, 0, 0); g.putImageData(d, 0, 0);
  return c;
}

/* The kitchen, as an unrolled sphere. Two canvases: what it is painted with, and what in it gives light. */
function paintRoom() {
  const W = 2048, H = 1024, D = W / 360, a = makeCanvas(W, H), e = makeCanvas(W, H), g = a.getContext('2d'), l = e.getContext('2d'), R = rng(1961);
  const X = yaw => W / 2 + yaw * D, Y = el => H / 2 - el * D;
  const rect = (c, y0, y1, e0, e1, col) => { c.fillStyle = col; c.fillRect(X(y0), Y(e1), (y1 - y0) * D, (e1 - e0) * D); };
  const round = (c, y0, y1, e0, e1, r, col) => { c.fillStyle = col; c.beginPath(); c.roundRect(X(y0), Y(e1), (y1 - y0) * D, (e1 - e0) * D, r * D); c.fill(); };
  const lin = (c, e0, e1, stops) => { const gr = c.createLinearGradient(0, Y(e1), 0, Y(e0)); stops.forEach(([t, s]) => gr.addColorStop(t, s)); return gr; };
  // ceiling, wall, wainscot tile, floor
  rect(g, -180, 180, -90, 90, '#d9d6c4');
  rect(g, -180, 180, -34, 52, lin(g, -34, 52, [[0, '#5fa9a4'], [0.6, '#6fb5ae'], [1, '#4d938f']]));
  rect(g, -180, 180, 49, 53, '#e7e3d2');
  for (let y = -180; y < 180; y += 3) { g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(X(y), Y(49), 1.2 * D, 49 * D); }
  for (let y = -180; y < 180; y += 6) for (let k = 0; k < 7; k++) { g.fillStyle = ['#e9c25c', '#d9694a', '#f0e9d2'][(k + y / 6 + 300) % 3 | 0]; cloverPath(g, X(y + (k & 1 ? 3 : 0)), Y(6 + k * 6.5), 5, 4, 0.785); g.fill(); }
  rect(g, -180, 180, -34, 1, '#e6e2d2'); g.strokeStyle = 'rgba(60,110,110,.35)'; g.lineWidth = 1; for (let y = -180; y < 180; y += 4) { g.beginPath(); g.moveTo(X(y), Y(1)); g.lineTo(X(y), Y(-34)); g.stroke(); } for (let k = -34; k < 1; k += 4) { g.beginPath(); g.moveTo(0, Y(k)); g.lineTo(W, Y(k)); g.stroke(); }
  rect(g, -180, 180, 0, 1.4, '#c44f35');
  rect(g, -180, 180, -90, -34, '#2d3a3a');
  for (let y = -180; y < 180; y += 10) for (let k = 0; k < 6; k++) if ((k + y / 10) & 1) rect(g, y, y + 10, -34 - (k + 1) * 9, -34 - k * 9, '#c9c3ae');
  // counter run under the window, with drawers
  rect(g, -78, 24, -34, -5, '#3f8f8b'); rect(g, -78, 24, -6.5, -4, '#c9573c'); rect(g, -78, 24, -7.2, -6.5, '#d7dadb');
  for (let y = -76; y < 22; y += 14) { rect(g, y, y + 12.6, -15, -9, '#e9dfc0'); rect(g, y, y + 12.6, -33, -16, ['#e9b949', '#d8694a', '#e9dfc0', '#57aaa3'][((y + 76) / 14) % 4]); g.strokeStyle = 'rgba(40,60,60,.5)'; g.lineWidth = 2; g.strokeRect(X(y), Y(-9), 12.6 * D, 6 * D); g.strokeRect(X(y), Y(-16), 12.6 * D, 17 * D); round(g, y + 4.5, y + 8, -12.6, -11.6, 0.5, '#f4f6f6'); }
  // things on the counter
  round(g, -12, -4, -4, 5, 1, '#d94f35'); round(g, -11, -5, 5, 6.5, 0.6, '#eee'); round(g, -2, 4, -4, 3.6, 1, '#eeb63c'); round(g, 5.5, 10, -4, 2.4, 1, '#5aa59f'); round(g, 11.5, 15, -4, 1.4, 1, '#d94f35');
  round(g, -66, -58, -4, 7, 3, '#e8e8e4'); round(g, -65, -59, 5, 8, 1, '#222');
  // window: frame, curtains, sill
  const wy0 = -51, wy1 = -15, we0 = 5, we1 = 42;
  rect(g, wy0 - 2, wy1 + 2, we0 - 2, we1 + 2, '#f1eddd'); rect(g, wy0, wy1, we0, we1, '#0d1416');
  rect(g, wy0 - 3, wy1 + 3, we0 - 4, we0 - 2, '#f7f4e8');
  round(g, -47, -43, we0 - 2, we0 + 5, 1, '#b5532f'); g.fillStyle = '#3c7a3f'; for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(X(-45 + (R() - 0.5) * 7), Y(we0 + 6 + R() * 6), 7, 4, R() * 3, 0, TAU); g.fill(); }
  // fridge, round-shouldered; door; shelf of jars; stove; clock
  round(g, 30, 47, -34, 30, 5, '#eef0ea'); round(g, 31, 46, 14, 29, 4, '#f7f8f4'); round(g, 31, 46, -33, 13, 2, '#e4e8e2'); round(g, 32.5, 33.7, 0, 11, 0.5, '#b9c2c2'); round(g, 32.5, 33.7, 16, 22, 0.5, '#b9c2c2'); round(g, 36, 42, 22, 24, 0.5, '#c33');
  rect(g, 95, 125, -34, 40, '#8b5a34'); rect(g, 98, 122, -30, 36, '#a56c40'); rect(g, 60, 90, 14, 16, '#7d4e2c'); for (let i = 0; i < 9; i++) round(g, 61 + i * 3.1, 63.4 + i * 3.1, 16, 20 + (i * 7 % 4), 0.6, ['#e39a2c', '#b3352a', '#e8d9a8', '#6b8f4a'][i % 4]);
  round(g, -118, -92, -34, -3, 1.5, '#eceae0'); rect(g, -118, -92, -3, 3, '#f4f3ec'); for (let i = 0; i < 4; i++) round(g, -115 + i * 5.6, -113 + i * 5.6, -0.8, 1.2, 1, '#333'); round(g, -114, -97, -28, -10, 1, '#1c2426');
  g.fillStyle = '#f7f3e4'; g.beginPath(); g.arc(X(10), Y(32), 4.6 * D, 0, TAU); g.fill(); g.lineWidth = 5; g.strokeStyle = '#c9573c'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#222'; g.beginPath(); g.moveTo(X(10), Y(32)); g.lineTo(X(10), Y(35.4)); g.moveTo(X(10), Y(32)); g.lineTo(X(12.4), Y(31)); g.stroke();
  // pendant lamp
  rect(g, 55.8, 56.3, 34, 60, '#222'); g.fillStyle = '#d95b3c'; g.beginPath(); g.moveTo(X(50), Y(26)); g.quadraticCurveTo(X(51), Y(35), X(56), Y(35)); g.quadraticCurveTo(X(61), Y(35), X(62), Y(26)); g.fill();
  // chairs and dark behind the viewer
  const back = g.createLinearGradient(X(128), 0, X(180), 0); back.addColorStop(0, 'rgba(10,20,22,0)'); back.addColorStop(1, 'rgba(10,20,22,.75)'); g.fillStyle = back; g.fillRect(X(128), 0, 52 * D, H);
  const back2 = g.createLinearGradient(X(-180), 0, X(-126), 0); back2.addColorStop(0, 'rgba(10,20,22,.75)'); back2.addColorStop(1, 'rgba(10,20,22,0)'); g.fillStyle = back2; g.fillRect(0, 0, 54 * D, H);

  // light: red = sky through glass, green = lamp, blue = little electric things
  l.fillStyle = '#000'; l.fillRect(0, 0, W, H); l.globalCompositeOperation = 'lighter';
  const sky = l.createLinearGradient(0, Y(we1), 0, Y(we0)); sky.addColorStop(0, 'rgb(190,0,0)'); sky.addColorStop(0.75, 'rgb(255,0,0)'); sky.addColorStop(1, 'rgb(170,0,0)');
  l.fillStyle = sky; l.fillRect(X(wy0), Y(we1), (wy1 - wy0) * D, (we1 - we0) * D);
  l.globalCompositeOperation = 'source-over'; l.fillStyle = '#000';
  for (const y of [-39.4, -27.4]) l.fillRect(X(y), Y(we1), 0.9 * D, (we1 - we0) * D); l.fillRect(X(wy0), Y(24), (wy1 - wy0) * D, 1.1 * D);
  l.fillStyle = 'rgb(90,0,0)'; for (let i = 0; i < 60; i++) { l.beginPath(); l.ellipse(X(wy0 + R() * 36), Y(we0 + 1 + R() * R() * 9), 10 + R() * 14, 8 + R() * 8, 0, 0, TAU); l.globalAlpha = 0.35; l.fill(); } l.globalAlpha = 1;
  for (const [y0, dir] of [[wy0, 1], [wy1, -1]]) { l.beginPath(); l.moveTo(X(y0), Y(we1)); l.lineTo(X(y0 + dir * 14), Y(we1)); l.quadraticCurveTo(X(y0 + dir * 9), Y(24), X(y0 + dir * 3.5), Y(we0)); l.lineTo(X(y0), Y(we0)); l.closePath(); l.fillStyle = 'rgb(96,0,0)'; l.fill(); l.save(); l.clip(); l.fillStyle = 'rgb(60,0,0)'; for (let k = 0; k < 20; k++) l.fillRect(X(Math.min(y0, y0 + dir * 14)), Y(we0 + k * 2), 14 * D, 5); l.restore(); }
  l.fillStyle = 'rgb(0,255,0)'; l.beginPath(); l.ellipse(X(56), Y(25.6), 5.6 * D, 1.8 * D, 0, 0, TAU); l.fill(); l.fillStyle = 'rgb(0,60,0)'; l.beginPath(); l.moveTo(X(50), Y(26)); l.quadraticCurveTo(X(51), Y(35), X(56), Y(35)); l.quadraticCurveTo(X(61), Y(35), X(62), Y(26)); l.fill();
  l.fillStyle = 'rgb(0,0,255)'; l.fillRect(X(-108), Y(2), 5 * D, 2 * D); l.fillStyle = 'rgb(0,0,120)'; l.beginPath(); l.arc(X(10), Y(32), 3.6 * D, 0, TAU); l.fill();
  return { albedo: a, glow: e };
}
