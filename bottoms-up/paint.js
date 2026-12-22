// Everything drawn with a brush instead of a shader: the back bar, the sign and the tab. It runs in a worker so
// that pouring the next round never costs a frame. The worker is built from this function's own source, which
// keeps it working from file:// too.
BU.paint = (() => {
  function painter(makeNeon, mulberry) {
    const neon = makeNeon();
    const PX = 2048 / 18; // wall canvas: x -9..9, y -1.2..7.8
    const canvas = (w, h) => { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; };

    function paintWall(rnd, drink) {
      const [base, b] = canvas(2048, 1024), [lights, l] = canvas(2048, 1024);
      for (const c of [b, l]) { c.translate(1024, 1024 - 1.2 * PX); c.scale(PX, -PX); }
      l.save(); l.setTransform(1, 0, 0, 1, 0, 0); l.fillStyle = '#000'; l.fillRect(0, 0, 2048, 1024); l.restore();
      const grad = (c, x0, y0, x1, y1, stops) => { const q = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([t, s]) => q.addColorStop(t, s)); return q; };
      b.fillStyle = grad(b, 0, -1.2, 0, 7.8, [[0, '#1a0d08'], [0.5, '#1c0f0b'], [1, '#0a0606']]); b.fillRect(-9, -1.2, 18, 9);
      // Panelling behind the sign.
      for (let x = -3.6; x < 3.6; x += 0.6) { b.fillStyle = `rgba(${40 + rnd() * 14},${16 + rnd() * 6},${14 + rnd() * 5},1)`; b.fillRect(x, 1.9, 0.57, 6); }
      const glassColours = [[196, 100, 20], [150, 66, 12], [120, 48, 10], [176, 84, 22], [30, 84, 40], [22, 62, 30], [150, 140, 120], [96, 104, 112], [26, 50, 110], [130, 20, 18], [190, 130, 40], [84, 24, 60]];
      function bottle(x, y, w, h, shelfGlow) {
        const c = glassColours[Math.floor(rnd() * glassColours.length)], neck = w * (0.24 + rnd() * 0.12), sh = h * (0.55 + rnd() * 0.18), top = h;
        const path = new Path2D();
        path.moveTo(x - w / 2, y); path.lineTo(x - w / 2, y + sh * 0.92);
        path.bezierCurveTo(x - w / 2, y + sh * 1.12, x - neck / 2, y + sh * 1.02, x - neck / 2, y + sh * 1.22);
        path.lineTo(x - neck / 2, y + top); path.lineTo(x + neck / 2, y + top); path.lineTo(x + neck / 2, y + sh * 1.22);
        path.bezierCurveTo(x + neck / 2, y + sh * 1.02, x + w / 2, y + sh * 1.12, x + w / 2, y + sh * 0.92); path.lineTo(x + w / 2, y); path.closePath();
        const dim = 0.45 + 0.5 * rnd(), k = (m) => `rgb(${c.map((v) => Math.min(255, v * m * dim) | 0).join(',')})`;
        b.fillStyle = grad(b, x - w / 2, 0, x + w / 2, 0, [[0, k(0.16)], [0.25, k(0.75)], [0.5, k(1.05)], [0.8, k(0.6)], [1, k(0.12)]]); b.fill(path);
        b.save(); b.clip(path);
        b.fillStyle = grad(b, 0, y, 0, y + h, [[0, `rgba(255,190,110,${0.6 * shelfGlow})`], [0.45, 'rgba(255,170,80,.08)'], [1, 'rgba(0,0,0,.55)']]); b.fillRect(x - w, y, w * 2, h);
        if (rnd() < 0.75) { const lc = rnd() < 0.6 ? '150,132,100' : rnd() < 0.5 ? '20,18,18' : '150,30,26'; b.fillStyle = `rgba(${lc},.7)`; b.fillRect(x - w / 2, y + sh * 0.22, w, sh * (0.3 + rnd() * 0.25)); }
        b.restore();
        b.fillStyle = rnd() < 0.5 ? '#14100e' : '#7a5a20'; b.fillRect(x - neck * 0.6, y + top - 0.1, neck * 1.2, 0.14);
        l.fillStyle = `rgba(255,225,190,${0.1 + 0.3 * rnd()})`; l.fillRect(x - w * 0.36, y + sh * 0.1, 0.022, sh * 0.8);
        if (rnd() < 0.5) { l.fillStyle = `rgba(${c.join(',')},.55)`; l.beginPath(); l.arc(x + (rnd() - 0.5) * w * 0.6, y + 0.06 + rnd() * 0.1, 0.045, 0, 7); l.fill(); }
      }
      // The strip lights under the shelves lean towards the second neon colour, a different one each round.
      const strip = [255, 150, 60].map((v, i) => Math.round(v * 0.62 + drink.neon2[i] * 255 * 0.38)).join(',');
      const shelves = [[-0.75, -9, 9, 1], [1.02, -9, 9, 0.9], [2.85, -9, -3.75, 0.8], [2.85, 3.75, 9, 0.8], [4.7, -9, -3.75, 0.6], [4.7, 3.75, 9, 0.6]];
      for (const [y, x0, x1, glow] of shelves) {
        b.fillStyle = grad(b, 0, y, 0, y + 1.5, [[0, `rgba(${strip},${0.55 * glow})`], [0.4, `rgba(${strip},${0.14 * glow})`], [1, 'rgba(60,20,10,0)']]); b.fillRect(x0, y, x1 - x0, 1.6);
        for (let x = x0 + 0.3; x < x1 - 0.15;) { const w = 0.3 + rnd() * 0.24; if (rnd() < 0.93) bottle(x, y, w, 0.95 + rnd() * 0.55, glow); x += w + 0.04 + rnd() * 0.1; }
        b.fillStyle = '#0b0705'; b.fillRect(x0, y - 0.12, x1 - x0, 0.12);
        l.fillStyle = `rgba(${strip},${0.16 * glow})`; l.fillRect(x0, y - 0.015, x1 - x0, 0.03);
      }
      // Festoon bulbs, candles, a fridge nobody closed.
      for (let i = 0; i < 26; i++) { const x = -9 + i * 0.72 + rnd() * 0.2, y = 6.6 - Math.sin((i / 6.5) % 1 * Math.PI) * 0.55; l.fillStyle = `rgba(255,${170 + rnd() * 40},${90 + rnd() * 40},${0.5 + rnd() * 0.5})`; l.beginPath(); l.arc(x, y, 0.075, 0, 7); l.fill(); }
      for (let i = 0; i < 18; i++) { const x = (rnd() - 0.5) * 17, y = -0.7 + rnd() * 1.2; l.fillStyle = `rgba(255,140,50,${0.4 + rnd() * 0.6})`; l.beginPath(); l.ellipse(x, y, 0.04, 0.07, 0, 0, 7); l.fill(); }
      const n2 = drink.neon2.map((v) => (v * 255) | 0).join(',');
      for (let i = 0; i < 16; i++) { l.fillStyle = `rgba(${n2},${0.3 + rnd() * 0.5})`; const s = rnd() < 0.5 ? -1 : 1; l.beginPath(); l.arc(s * (4 + rnd() * 5), rnd() * 6, 0.05, 0, 7); l.fill(); }
      l.fillStyle = 'rgba(150,200,255,.22)'; l.fillRect(-8.3, -0.6, 1.1, 1.4);
      return [base, lights];
    }

    // Sign canvas: x -4..4, y 1.2..5.2. red = tube, green = its halo, blue = the pair of glasses above it.
    function paintSign(drink) {
      const [c, x] = canvas(1024, 512);
      x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 512);
      x.globalCompositeOperation = 'lighter'; x.lineCap = x.lineJoin = 'round';
      const size = drink.sign.some((s) => neon.measure(s) > 40) ? 92 : 116, lines = drink.sign;
      const text = (style, w, blur) => {
        x.strokeStyle = style; x.lineWidth = w; x.filter = blur ? `blur(${blur}px)` : 'none';
        lines.forEach((s, i) => neon.draw(x, s, 512 - (neon.measure(s) * size) / 12, 172 + i * (size + 40), size));
    };
      text('rgba(0,255,0,.5)', 46, 36); text('rgba(0,255,0,.45)', 20, 12); text('rgb(255,0,0)', 7.5, 1.4);
      const specs = (style, w, blur) => { x.strokeStyle = style; x.lineWidth = w; x.filter = blur ? `blur(${blur}px)` : 'none';
        x.stroke(new Path2D('M392 62H632M410 62C404 118 430 138 456 138C486 138 500 112 502 74C508 66 518 66 522 74C524 112 538 138 568 138C594 138 620 118 614 62')); };
      specs('rgba(0,0,255,.35)', 30, 22); specs('rgb(0,0,255)', 6.5, 1.4);
      return c;
    }

    function paintTab(round, menu) {
      const [c, x] = canvas(512, 1024);
      x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 1024);
      x.fillStyle = x.strokeStyle = '#1b1820'; x.lineCap = x.lineJoin = 'round'; x.lineWidth = 6;
      neon.draw(x, 'BOTTOMS UP', 256 - (neon.measure('BOTTOMS UP') * 40) / 12, 56, 40);
      const row = (l, r, y, font = '600 25px') => { x.font = `${font} ui-monospace, "DejaVu Sans Mono", Menlo, Consolas, monospace`; x.textAlign = 'left'; x.fillText(l, 34, y); x.textAlign = 'right'; x.fillText(r, 478, y); };
      const rule = (y) => { x.font = '600 25px ui-monospace, "DejaVu Sans Mono", monospace'; x.textAlign = 'left'; x.fillText('- - - - - - - - - - - - - - -', 34, y); };
      row('TABLE', '1 OF 1', 148); row('TIME', `04:${String((11 + round * 7) % 60).padStart(2, '0')}`, 182); rule(216);
      const first = Math.max(0, round - 5);
      let y = 262;
      for (let r = first; r <= round; r++) {
        const d = menu[r % menu.length];
        row(`${r + 1} ${d.name}`, '', y, '700 27px'); row(`  ${d.residue}`, `${d.ml} ml`, y + 32, '500 20px'); y += 84;
      }
      rule(y); y += 46;
      row('TOTAL', 'LATER', y, '700 34px');
      row('Service not included.', '', y + 56, '500 21px'); row('Exit not included.', '', y + 84, '500 21px');
      for (let i = 0, bx = 60; bx < 440; i++) { const w = 2 + ((i * 7919 + round * 131) % 5) * 1.6; x.fillRect(bx, 920, w, 66); bx += w + 3 + ((i * 31) % 4); }
      return c;
    }


    self.onmessage = async ({ data: { round, menu } }) => {
      const drink = menu[round % menu.length], [base, lights] = paintWall(mulberry(round * 101 + 5), drink);
      const [b, l, s, t] = await Promise.all([base, lights, paintSign(drink), paintTab(round, menu)].map((c) => createImageBitmap(c, { imageOrientation: 'flipY' })));
      self.postMessage({ round, base: b, lights: l, sign: s, tab: t }, [b, l, s, t]);
    };
  }
  const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const source = `(${painter})(${BU.makeNeon}, ${mulberry});`;
  const worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
  const done = new Map();
  worker.onmessage = ({ data }) => done.set(data.round, data);
  return {
    mulberry,
    order(round) { worker.postMessage({ round, menu: BU.menu }); },
    collect(round) { const r = done.get(round); done.delete(round); return r; },
  };
})();
