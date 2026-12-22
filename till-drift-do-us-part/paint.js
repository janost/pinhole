// Paints the strata: one texture in material coordinates, so everything drawn here (layers, fruit,
// fossils, the thin layer people left) bends with the jelly when the continents fold.
'use strict';

// Each flavour: [colour, milkiness 0 clear .. 1 opaque, stiffness 0 soft .. 1 stiff]
const FLAVOURS = {
  raspberry: ['#e0123f', 0.05, 0], cherry: ['#a80622', 0.05, 0], rose: ['#ff6f8f', 0.12, 0],
  bloodorange: ['#ff4a12', 0.06, 0], apricot: ['#ff9a3d', 0.1, 0], peach: ['#ffb27a', 0.2, 0],
  gooseberry: ['#a7d129', 0.06, 0], lime: ['#3fbf3a', 0.05, 0], mint: ['#4fd9ad', 0.12, 0],
  blueberry: ['#2b3fd0', 0.06, 0], blackcurrant: ['#6a1fa8', 0.06, 0], lagoon: ['#0fa3c7', 0.07, 0],
  violet: ['#a05cf0', 0.12, 0], quince: ['#ffc233', 0.07, 0], plum: ['#8c1259', 0.05, 0],
  cream: ['#fff1dc', 0.85, 1], marzipan: ['#f4d9a0', 0.8, 1], nougat: ['#f7c9cf', 0.8, 1],
  sponge: ['#e8b765', 0.95, 1], chocolate: ['#4a2114', 0.95, 1], pistachio: ['#cfe3a4', 0.8, 1],
  icing: ['#ffffff', 0.92, 1], lavender: ['#d9c9f5', 0.8, 1], ice: ['#cdeef5', 0.75, 1],
};

// Bottom to top. [flavour, relative thickness]
const TRIFLES = [
  { words: ['red', 'blue'], west: [['chocolate', 0.8], ['plum', 1.3], ['cream', 0.55], ['bloodorange', 1.3], ['sponge', 0.75], ['cherry', 1.25], ['nougat', 0.5], ['quince', 1.15], ['cream', 0.42], ['raspberry', 1.0]],
    east: [['chocolate', 0.8], ['blackcurrant', 1.3], ['ice', 0.55], ['blueberry', 1.3], ['cream', 0.55], ['violet', 1.2], ['pistachio', 0.6], ['gooseberry', 1.15], ['icing', 0.42], ['lagoon', 1.0]] },
  { words: ['peach', 'violet'], west: [['sponge', 0.8], ['plum', 1.3], ['nougat', 0.5], ['apricot', 1.3], ['cream', 0.55], ['cherry', 1.25], ['marzipan', 0.6], ['quince', 1.2], ['icing', 0.4], ['peach', 1.0]],
    east: [['chocolate', 0.8], ['lime', 1.25], ['pistachio', 0.6], ['violet', 1.3], ['cream', 0.5], ['blackcurrant', 1.3], ['lavender', 0.55], ['blueberry', 1.2], ['icing', 0.4], ['violet', 1.0]] },
  { words: ['green', 'gold'], west: [['chocolate', 0.8], ['lagoon', 1.3], ['ice', 0.55], ['mint', 1.3], ['sponge', 0.7], ['blueberry', 1.3], ['cream', 0.5], ['lagoon', 1.2], ['icing', 0.4], ['mint', 1.0]],
    east: [['sponge', 0.8], ['bloodorange', 1.3], ['cream', 0.55], ['quince', 1.3], ['nougat', 0.6], ['raspberry', 1.3], ['marzipan', 0.55], ['rose', 1.2], ['cream', 0.4], ['quince', 1.0]] },
];

const Paint = {
  W: 6144, H: 768,

  layers(list) {
    const tot = list.reduce((a, l) => a + l[1], 0);
    let y = 0;
    return list.map(([name, t]) => { const l = { name, y0: y / tot, y1: (y + t) / tot, col: FLAVOURS[name][0], milk: FLAVOURS[name][1], stiff: FLAVOURS[name][2] }; y += t; return l; });
  },

  // Stiffness ramps for the simulation: mu, lambda, yield strain, damping.
  mats(west, east) {
    const m = new Float32Array(256 * 2 * 4);
    [west, east].forEach((ls, r) => {
      for (let i = 0; i < 256; i++) {
        const s = (i + 0.5) / 256, l = ls.find(q => s < q.y1) || ls[ls.length - 1];
        m.set(l.stiff ? [1.8, 2.2, 0.12, 0.004] : [0.15, 2.2, 0.05, 0.004], (r * 256 + i) * 4);
      }
    });
    return m;
  },

  // Returns RGBA pixels: rgb = colour, a = milkiness.
  render(rand, west, east) {
    const { W, H } = this;
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c.getContext('2d', { willReadFrequently: true }); };
    const g = mk(), m = mk();                       // colour, milk
    const U = W / 3.2, V = H;                       // px per world unit in x, px per s
    const VY = H / SIM.THICK;                       // px per world unit in y
    const both = f => { f(g); f(m); };
    const R = (a, b) => a + (b - a) * rand();
    const pick = a => a[Math.floor(rand() * a.length)];
    const grey = v => `rgb(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)})`;

    [west, east].forEach((ls, side) => {
      const x0 = side ? W / 2 : 0, w = W / 2;
      g.save(); m.save();
      both(c => { c.beginPath(); c.rect(x0, 0, w, H); c.clip(); });
      ls.forEach((l, i) => {
        const yt = H - l.y1 * V, yb = H - l.y0 * V, h = yb - yt;
        const edge = (x, k) => 5 * Math.sin(x * 0.011 + k * 2.1) + 3 * Math.sin(x * 0.037 + k * 5.3) + 1.5 * Math.sin(x * 0.11 + k);
        const shape = c => {
          c.beginPath(); c.moveTo(x0, yb + 12);
          for (let x = x0; x <= x0 + w; x += 8) c.lineTo(x, i === ls.length - 1 ? -2 : yt + edge(x, i));
          c.lineTo(x0 + w, yb + 12); c.closePath();
        };
        g.fillStyle = l.col; shape(g); g.fill();
        // light pools at the top of a layer and thickens towards its floor
        const sh = g.createLinearGradient(0, yt - 6, 0, yb + 4), k = l.stiff ? 0.5 : 1;
        sh.addColorStop(0, `rgba(255,255,240,${0.34 * k})`); sh.addColorStop(0.16, `rgba(255,255,240,${0.06 * k})`);
        sh.addColorStop(0.55, 'rgba(0,0,0,0)'); sh.addColorStop(1, `rgba(20,0,20,${0.42 * k})`);
        g.fillStyle = sh; shape(g); g.fill();
        m.fillStyle = grey(l.milk); shape(m); m.fill();
      });
      ls.forEach((l, i) => {
        const yt = H - l.y1 * V + 6, yb = H - l.y0 * V - 2, h = yb - yt;
        // laminae
        for (let n = 0; n < h / 5; n++) {
          const y = R(yt, yb), a = R(0.03, 0.16), lw = R(0.6, 2.6), p = R(0, 9);
          g.strokeStyle = rand() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(30,0,20,${a})`;
          g.lineWidth = lw; g.beginPath();
          const xa = x0 + R(-0.2, 0.8) * w, xb = xa + R(0.1, 0.7) * w;
          for (let x = xa; x < xb; x += 24) g.lineTo(x, y + 3 * Math.sin(x * 0.006 + p));
          g.stroke();
        }
        if (l.stiff) {
          if (l.name === 'sponge' || l.name === 'chocolate') {
            for (let n = 0; n < w * h / 420; n++) {
              g.fillStyle = `rgba(${rand() < 0.6 ? '70,25,5' : '255,225,160'},${R(0.08, 0.4)})`;
              g.beginPath(); g.ellipse(x0 + rand() * w, R(yt, yb), R(1, 7), R(1, 4), 0, 0, 7); g.fill();
            }
          } else {
            for (let n = 0; n < w * h / 900; n++) {
              g.fillStyle = `rgba(${rand() < 0.5 ? '255,255,255' : '120,70,30'},${R(0.04, 0.16)})`;
              g.beginPath(); g.ellipse(x0 + rand() * w, R(yt, yb), R(2, 12), R(0.6, 2), 0, 0, 7); g.fill();
            }
          }
        } else {
          // bubbles, caught while it set
          for (let n = 0; n < w / 26; n++) {
            const x = x0 + rand() * w, y = R(yt, yb), r = Math.pow(rand(), 3) * 7 + 1;
            g.fillStyle = `rgba(255,255,255,${R(0.05, 0.16)})`; g.beginPath(); g.ellipse(x, y, r, r * 1.33, 0, 0, 7); g.fill();
            g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 0.8; g.beginPath(); g.ellipse(x, y, r, r * 1.33, 0, 3.6, 5.2); g.stroke();
          }
        }
      });
      // things that fell in
      const soft = ls.filter((l, i) => !l.stiff && i < ls.length - 1);
      soft.forEach(l => {
        const mid = H - (l.y0 + l.y1) / 2 * V, h = (l.y1 - l.y0) * V;
        const n = 7 + Math.floor(rand() * 4);
        for (let k = 0; k < n; k++) {
          const x = x0 + (k + R(0.15, 0.85)) / n * w, size = h * R(0.3, 0.46);
          const what = pick(['orange', 'berry', 'kiwi', 'cherry', 'ammonite', 'fish', 'ammonite', 'fern', 'bone', 'trilobite', 'almond', 'fish']);
          both(c => { c.save(); c.translate(x, mid + h * 0); c.scale(U / VY, 1); });
          this.thing(g, m, what, size, R, l);
          both(c => c.restore());
        }
      });
      // the thin grey layer with everything in it
      const yl = H - ls[ls.length - 2].y0 * V - 1;
      for (let x = x0; x < x0 + w; x += R(3, 9)) {
        g.fillStyle = pick(['#3b3f46', '#5b5f66', '#2b2b30', '#e33', '#2b8be0', '#ffd22e', '#eee', '#19b36b']);
        g.fillRect(x, yl + R(-2.5, 2.5), R(2, 8), R(1, 3));
        m.fillStyle = grey(0.9); m.fillRect(x, yl - 3, 8, 6);
      }
      for (let k = 0; k < 16; k++) {
        const x = x0 + (k + R(0.2, 0.8)) / 16 * w;
        both(c => { c.save(); c.translate(x, yl - 9); c.scale(U / VY, 1); c.rotate(R(-0.5, 0.5)); });
        this.relic(g, pick(['fork', 'key', 'bottle', 'plane', 'phone', 'cup', 'tower', 'ring', 'glasses', 'bike']), 11);
        both(c => c.restore());
      }
      g.restore(); m.restore();
    });

    const a = g.getImageData(0, 0, W, H), b = m.getImageData(0, 0, W, H).data, d = a.data;
    for (let i = 0; i < d.length; i += 4) d[i + 3] = b[i];
    return d;
  },

  thing(g, m, what, r, R, l) {
    const T = Math.PI * 2;
    const opaque = v => { m.fillStyle = `rgb(${v},${v},${v})`; };
    g.lineCap = 'round'; g.lineJoin = 'round'; m.lineCap = 'round';
    const rot = R(0, T);
    const ink = 'rgba(255,240,214,.92)';
    if (what === 'orange' || what === 'kiwi') {
      const kiwi = what === 'kiwi';
      g.rotate(rot);
      g.fillStyle = kiwi ? '#6fae2a' : '#ff8a1c'; g.beginPath(); g.arc(0, 0, r, 0, T); g.fill();
      opaque(70); m.beginPath(); m.arc(0, 0, r, 0, T); m.fill();
      g.strokeStyle = kiwi ? '#4b3a14' : '#ffb347'; g.lineWidth = r * 0.09; g.beginPath(); g.arc(0, 0, r * 0.95, 0, T); g.stroke();
      g.fillStyle = kiwi ? '#e9f2b8' : '#ffe2b0'; g.beginPath(); g.arc(0, 0, r * (kiwi ? 0.28 : 0.86), 0, T); g.fill();
      const n = kiwi ? 22 : 10;
      for (let i = 0; i < n; i++) {
        g.save(); g.rotate(i / n * T);
        if (kiwi) { g.fillStyle = '#1c1408'; g.beginPath(); g.ellipse(r * 0.42, 0, r * 0.07, r * 0.028, 0, 0, T); g.fill(); }
        else { g.fillStyle = R(0, 1) < 0.5 ? '#ff7a10' : '#ff9526'; g.beginPath(); g.moveTo(r * 0.1, 0); g.arc(0, 0, r * 0.8, -0.26, 0.26); g.closePath(); g.fill(); }
        g.restore();
      }
    } else if (what === 'berry') {
      const c = R(0, 1) < 0.5 ? ['#b10f3a', '#e8436b'] : ['#2a1450', '#6d49b5'];
      opaque(110); m.beginPath(); m.arc(0, 0, r * 0.75, 0, T); m.fill();
      for (let i = 0; i < 30; i++) {
        const a = i * 2.4, q = Math.sqrt(i / 30) * r * 0.62;
        const x = Math.cos(a) * q, y = Math.sin(a) * q * 1.1;
        g.fillStyle = c[0]; g.beginPath(); g.arc(x, y, r * 0.19, 0, T); g.fill();
        g.fillStyle = c[1]; g.beginPath(); g.arc(x - r * 0.04, y - r * 0.05, r * 0.1, 0, T); g.fill();
        g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(x - r * 0.06, y - r * 0.08, r * 0.03, 0, T); g.fill();
      }
    } else if (what === 'cherry') {
      opaque(120); m.beginPath(); m.arc(0, 0, r * 0.6, 0, T); m.fill();
      g.strokeStyle = '#5c7a1e'; g.lineWidth = r * 0.06; g.beginPath(); g.moveTo(0, -r * 0.5); g.quadraticCurveTo(r * 0.2, -r * 0.9, r * 0.7, -r); g.stroke();
      const q = g.createRadialGradient(-r * 0.2, -r * 0.2, 0, 0, 0, r * 0.62); q.addColorStop(0, '#ff5a6a'); q.addColorStop(0.35, '#c4061f'); q.addColorStop(1, '#5c0210');
      g.fillStyle = q; g.beginPath(); g.arc(0, 0, r * 0.6, 0, T); g.fill();
    } else if (what === 'almond') {
      g.rotate(rot); opaque(235); m.beginPath(); m.ellipse(0, 0, r * 0.7, r * 0.42, rot, 0, T); m.fill();
      g.fillStyle = R(0, 1) < 0.5 ? '#ffd9e2' : '#d8ecff'; g.beginPath(); g.ellipse(0, 0, r * 0.7, r * 0.42, 0, 0, T); g.fill();
      g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(-r * 0.2, -r * 0.14, r * 0.25, r * 0.08, -0.2, 0, T); g.fill();
    } else if (what === 'ammonite') {
      g.rotate(rot); g.strokeStyle = ink; m.strokeStyle = '#ddd';
      const spir = a => r * 0.95 * Math.exp(-0.17 * a);
      g.lineWidth = r * 0.05;
      g.beginPath(); for (let a = 0; a < 17; a += 0.1) g.lineTo(Math.cos(a) * spir(a), Math.sin(a) * spir(a)); g.stroke();
      for (let a = 0; a < 14; a += 0.2) {
        const p = spir(a), q = spir(a + T) * 1.03; g.lineWidth = Math.max(0.5, p * 0.045);
        g.beginPath(); g.moveTo(Math.cos(a) * p, Math.sin(a) * p);
        g.quadraticCurveTo(Math.cos(a + 0.12) * (p + q) / 2, Math.sin(a + 0.12) * (p + q) / 2, Math.cos(a) * q, Math.sin(a) * q); g.stroke();
      }
      opaque(150); m.beginPath(); m.arc(0, 0, r * 0.9, 0, T); m.fill();
    } else if (what === 'fish') {
      const d = R(0, 1) < 0.5 ? -1 : 1; g.scale(d, 1); g.rotate(R(-0.25, 0.25));
      g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = r * 0.055;
      const L = r * 1.9; opaque(120); m.beginPath(); m.ellipse(0, 0, L * 0.8, r * 0.35, 0, 0, T); m.fill();
      g.beginPath(); g.moveTo(-L * 0.62, 0); g.quadraticCurveTo(0, -r * 0.1, L * 0.62, 0); g.stroke();
      for (let i = 0; i < 15; i++) {
        const t = i / 14, x = -L * 0.42 + t * L * 0.95, h = r * 0.5 * Math.sin(Math.PI * (0.18 + t * 0.78)); g.lineWidth = r * 0.032;
        g.beginPath(); g.moveTo(x - r * 0.12, -h); g.quadraticCurveTo(x, -h * 0.3, x + r * 0.06, 0); g.quadraticCurveTo(x, h * 0.3, x - r * 0.12, h); g.stroke();
      }
      g.beginPath(); g.moveTo(L * 0.6, 0); g.lineTo(L * 0.86, -r * 0.42); g.lineTo(L * 0.76, 0); g.lineTo(L * 0.86, r * 0.42); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(-L * 0.86, 0); g.quadraticCurveTo(-L * 0.66, -r * 0.42, -L * 0.46, -r * 0.3); g.lineTo(-L * 0.46, r * 0.3); g.quadraticCurveTo(-L * 0.66, r * 0.42, -L * 0.86, 0); g.fill();
      g.fillStyle = l.col; g.beginPath(); g.arc(-L * 0.68, -r * 0.06, r * 0.08, 0, T); g.fill();
    } else if (what === 'fern') {
      g.rotate(R(-0.5, 0.5) + Math.PI / 2); g.strokeStyle = 'rgba(20,40,20,.85)'; opaque(60); m.beginPath(); m.ellipse(0, 0, r * 1.4, r * 0.4, 0, 0, T); m.fill();
      g.lineWidth = r * 0.04; g.beginPath(); g.moveTo(0, r * 0.95); g.quadraticCurveTo(r * 0.12, 0, 0, -r * 0.95); g.stroke();
      for (let i = 0; i < 18; i++) { const t = i / 18, y = r * (0.75 - 1.6 * t), s = r * 0.5 * (1 - t) + 1; for (const d of [-1, 1]) { g.lineWidth = r * 0.05 * (1.2 - t); g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(d * s * 0.6, y - s * 0.15, d * s, y - s * 0.55); g.stroke(); } }
    } else if (what === 'bone') {
      g.rotate(R(-0.4, 0.4)); m.rotate(0); g.fillStyle = ink; opaque(200);
      for (const c of [g, m]) { c.fillRect(-r * 0.9, -r * 0.11, r * 1.8, r * 0.22); for (const x of [-1, 1]) for (const y of [-1, 1]) { c.beginPath(); c.arc(x * r * 0.92, y * r * 0.14, r * 0.19, 0, T); c.fill(); } }
    } else if (what === 'trilobite') {
      g.rotate(R(-0.6, 0.6)); g.fillStyle = 'rgba(60,30,15,.8)'; g.strokeStyle = ink; opaque(170);
      m.beginPath(); m.ellipse(0, 0, r * 0.95, r * 0.6, 0, 0, T); m.fill();
      g.beginPath(); g.ellipse(0, 0, r * 0.95, r * 0.6, 0, 0, T); g.fill(); g.lineWidth = r * 0.045;
      for (let i = -6; i < 7; i++) { const x = i * r * 0.12 + r * 0.1, h = 0.56 * r * Math.sqrt(Math.max(0, 1 - (x / r) ** 2)); g.beginPath(); g.moveTo(x + r * 0.08, -h); g.quadraticCurveTo(x - r * 0.06, 0, x + r * 0.08, h); g.stroke(); }
      g.beginPath(); g.moveTo(-r * 0.6, -r * 0.18); g.lineTo(r * 0.85, -r * 0.07); g.moveTo(-r * 0.6, r * 0.18); g.lineTo(r * 0.85, r * 0.07); g.stroke();
      g.beginPath(); g.arc(-r * 0.62, 0, r * 0.4, Math.PI * 0.6, Math.PI * 1.4); g.stroke();
    }
  },

  // Small human things for the thin layer.
  relic(g, what, r) {
    const T = Math.PI * 2;
    g.strokeStyle = g.fillStyle = '#16161c'; g.lineWidth = r * 0.16; g.lineCap = 'round'; g.beginPath();
    if (what === 'fork') { g.moveTo(-r, 0); g.lineTo(r * 0.2, 0); g.moveTo(r, -r * 0.3); g.lineTo(r * 0.3, -r * 0.3); g.lineTo(r * 0.2, 0); g.lineTo(r * 0.3, r * 0.3); g.lineTo(r, r * 0.3); g.moveTo(r * 0.3, 0); g.lineTo(r, 0); g.stroke(); }
    if (what === 'key') { g.arc(-r * 0.6, 0, r * 0.35, 0, T); g.moveTo(-r * 0.25, 0); g.lineTo(r, 0); g.lineTo(r, r * 0.35); g.moveTo(r * 0.65, 0); g.lineTo(r * 0.65, r * 0.3); g.stroke(); }
    if (what === 'bottle') { g.fillRect(-r * 0.7, -r * 0.3, r * 1.1, r * 0.6); g.fillRect(r * 0.4, -r * 0.12, r * 0.6, r * 0.24); }
    if (what === 'plane') { g.moveTo(-r, 0); g.lineTo(r, 0); g.moveTo(0, 0); g.lineTo(-r * 0.5, -r * 0.8); g.moveTo(0, 0); g.lineTo(-r * 0.5, r * 0.8); g.moveTo(-r * 0.9, 0); g.lineTo(-r, -r * 0.35); g.stroke(); }
    if (what === 'phone') { g.strokeRect(-r * 0.4, -r * 0.75, r * 0.8, r * 1.5); }
    if (what === 'cup') { g.fillRect(-r * 0.6, -r * 0.4, r * 0.9, r * 0.8); g.arc(r * 0.4, 0, r * 0.25, -1.6, 1.6); g.stroke(); }
    if (what === 'tower') { g.fillRect(-r * 0.8, -r * 0.2, r * 0.4, r); g.fillRect(-r * 0.3, -r * 0.9, r * 0.4, r * 1.7); g.fillRect(r * 0.2, -r * 0.5, r * 0.5, r * 1.3); }
    if (what === 'ring') { g.strokeStyle = '#ffcf40'; g.arc(0, 0, r * 0.5, 0, T); g.stroke(); }
    if (what === 'glasses') { g.arc(-r * 0.5, 0, r * 0.35, 0, T); g.moveTo(r * 0.85, 0); g.arc(r * 0.5, 0, r * 0.35, 0, T); g.moveTo(-r * 0.15, 0); g.lineTo(r * 0.15, 0); g.stroke(); }
    if (what === 'bike') { g.arc(-r * 0.6, r * 0.2, r * 0.38, 0, T); g.moveTo(r * 0.98, r * 0.2); g.arc(r * 0.6, r * 0.2, r * 0.38, 0, T); g.moveTo(-r * 0.6, r * 0.2); g.lineTo(-r * 0.2, -r * 0.4); g.lineTo(r * 0.45, -r * 0.4); g.lineTo(r * 0.6, r * 0.2); g.stroke(); }
  },
};
