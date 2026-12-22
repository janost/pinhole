// Intertitles and the one exhibit that is easier to draw than to model.
'use strict';

const CARD_W = 1440, CARD_H = 1080;

class Cards {
  constructor(stage) { this.st = stage; this.cache = new Map(); }

  static fonts() {
    return Promise.all(['40px Fell', 'italic 40px Fell', '40px FellSC'].map(f => document.fonts.load(f).catch(() => null)));
  }

  paint(key, fn) {
    if (!this.cache.has(key)) {
      const cv = document.createElement('canvas'); cv.width = CARD_W; cv.height = CARD_H;
      const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, CARD_W, CARD_H);
      fn(c);
      this.cache.set(key, this.st.canvasTexture(cv));
    }
    return this.cache.get(key);
  }

  // Breaks text so its lines come out as even as possible.
  wrap(c, text, max) {
    const words = text.split(' '), width = t => c.measureText(t).width, full = width(text), want = Math.ceil(full / max * 1.02);
    let best = null, cost = Infinity;
    for (let target = full / want; target <= max; target += 12) {
      const lines = []; let cur = '';
      for (const w of words) { const t = cur ? cur + ' ' + w : w; if (cur && width(t) > target) { lines.push(cur); cur = w; } else cur = t; }
      lines.push(cur);
      const ws = lines.map(width), top = Math.max(...ws), e = ws.reduce((a, w) => a + (top - w) ** 2, 0) / ws.length + (lines.length - want) * 9000;
      if (e < cost) { cost = e; best = lines; }
    }
    return best || [text];
  }

  frame(c) {
    const R = rng(5), wob = (x0, y0, x1, y1, w) => {
      c.lineWidth = w; c.beginPath();
      for (let i = 0; i <= 60; i++) { const t = i / 60, dx = (R() - 0.5) * 1.6; const x = mix(x0, x1, t) + (x0 === x1 ? dx : 0), y = mix(y0, y1, t) + (y0 === y1 ? dx : 0); i ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.stroke();
    };
    c.strokeStyle = 'rgba(255,255,255,.62)';
    for (const [m, w] of [[92, 3.2], [106, 1.3]]) { wob(m, m, CARD_W - m, m, w); wob(m, CARD_H - m, CARD_W - m, CARD_H - m, w); wob(m, m, m, CARD_H - m, w); wob(CARD_W - m, m, CARD_W - m, CARD_H - m, w); }
  }

  // The stick, used as a printer's ornament on every card.
  twig(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = '#d8d8d8'; c.lineCap = 'round';
    const line = (w, pts) => { c.lineWidth = w; c.beginPath(); c.moveTo(...pts[0]); for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); c.lineTo(...pts[pts.length - 1]); c.stroke(); };
    line(4.2, [[-110, 6], [-60, -4], [-10, 5], [40, -5], [80, 1], [112, -8]]); line(2.8, [[22, -1], [44, -16], [58, -30]]); line(2, [[-44, 0], [-56, -14]]);
    c.restore();
  }

  title() {
    return this.paint('title', c => {
      this.frame(c); c.textAlign = 'center'; c.fillStyle = '#f4f4f4';
      c.font = 'italic 168px Fell'; c.fillText('The Passion', CARD_W / 2, 462); c.fillText('of a Pigeon', CARD_W / 2, 632);
      this.twig(c, CARD_W / 2, 742, 1.35);
      c.font = '46px FellSC'; c.fillText('a silent picture', CARD_W / 2, 846);
    });
  }

  text(body, { head = '', foot = '', size = 82, twig = true } = {}) {
    return this.paint(body + head + foot, c => {
      this.frame(c); c.textAlign = 'center'; c.fillStyle = '#f4f4f4';
      c.font = `${size}px Fell`;
      const lines = this.wrap(c, body, CARD_W - 400), lh = size * 1.24, h = lines.length * lh + (head ? 92 : 0) + (foot ? 96 : 0);
      let y = CARD_H / 2 - h / 2 + size * 0.86 - (twig ? 26 : 0);
      if (head) { c.font = '54px FellSC'; c.fillText(head, CARD_W / 2, y - 14); y += 92; c.font = `${size}px Fell`; }
      for (const l of lines) { c.fillText(l, CARD_W / 2, y); y += lh; }
      if (twig) this.twig(c, CARD_W / 2, y - 8, 0.8);
      if (foot) { c.font = 'italic 44px Fell'; c.fillStyle = '#c9c9c9'; c.fillText(foot, CARD_W / 2, y + 88); }
    });
  }

  caption(text) {
    return this.paint('cap' + text, c => { c.font = 'italic 66px Fell'; c.fillStyle = '#fff'; c.fillText(text, 96, CARD_H - 92); });
  }

  // Exhibit A. A pigeon that meets a window leaves its powder on the glass; here are nine meetings.
  glass() {
    return this.paint('glass', c => {
      const R = rng(31), g = c.createRadialGradient(780, 420, 60, 720, 540, 900);
      g.addColorStop(0, '#2c2c2c'); g.addColorStop(1, '#070707'); c.fillStyle = g; c.fillRect(0, 0, CARD_W, CARD_H);
      c.globalCompositeOperation = 'lighter';
      const quill = (x0, y0, ang, L, w, a, bend) => {
        const n = Math.round(L * 1.15);
        for (let i = 0; i < n; i++) {
          const t = i / n, an = ang + bend * t, x = x0 + Math.cos(an) * L * t, y = y0 + Math.sin(an) * L * t, ww = w * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + 0.86 * Math.pow(t, 0.8))), 0.6);
          c.strokeStyle = `rgba(255,255,255,${a * (0.35 + 0.65 * R()) * (0.35 + 0.65 * t)})`; c.lineWidth = 0.9;
          for (const s of [-1, 1]) { const b = an + s * 0.78, l = ww * (0.75 + 0.35 * R()); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); c.stroke(); }
        }
        c.strokeStyle = `rgba(255,255,255,${a * 1.5})`; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + Math.cos(ang + bend * 0.4) * L * 0.5, y0 + Math.sin(ang + bend * 0.4) * L * 0.5, x0 + Math.cos(ang + bend) * L, y0 + Math.sin(ang + bend) * L); c.stroke();
      };
      const ghost = (x, y, s, rot, a) => {
        c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
        for (const m of [-1, 1]) {
          c.save(); c.scale(m, 1);
          for (let i = 0; i < 10; i++) quill(178 - i * 4, -92 + i * 7, -1.33 + i * 0.148, 236 - i * 8, 17, a, 0.12);
          for (let i = 0; i < 10; i++) quill(150 - i * 13, -34 + i * 8, 0.32 + i * 0.12, 150 - i * 4, 17, a * 0.8, 0.1);
          for (let i = 0; i < 22; i++) quill(36 + (i % 11) * 13, -52 - (i % 11) * 3.6 + (i > 10 ? 22 : 0), 0.15 + R() * 0.7, 56, 12, a * 0.62, 0.1);
          c.restore();
        }
        for (let i = 0; i < 230; i++) { const u = R(), v = (R() - 0.5) * 2, w = 58 * Math.sin(Math.PI * Math.min(1, 0.15 + u * 0.8)); quill(v * w, -66 + u * 190, 1.57 + v * 0.35, 26, 7, a * 0.6 * (1 - Math.abs(v) * 0.5), 0); }
        for (let i = 0; i < 60; i++) { const an = R() * 6.3, r = Math.sqrt(R()) * 27; quill(Math.cos(an) * r, -104 + Math.sin(an) * r, 1.4 + R() * 0.4, 13, 5, a * 0.85, 0); }
        for (let i = 0; i < 9; i++) quill((i - 4) * 9, 128, 1.57 + (4 - i) * 0.07, 104, 9, a * 0.55, 0);
        c.restore();
      };
      const hits = [[360, 330, 0.62, -0.16], [1090, 300, 0.58, 0.2], [500, 760, 0.6, 0.1], [1010, 770, 0.66, -0.12], [250, 600, 0.52, 0.3], [820, 250, 0.55, -0.05], [1180, 560, 0.6, 0.08], [640, 470, 0.86, 0.07]];
      for (const h of hits) ghost(...h, 0.085);
      ghost(742, 520, 1.42, -0.03, 0.20);
      c.globalCompositeOperation = 'source-over';
      // Door rails, and a brass plate that was there the whole time.
      const rail = (x, y, w, h) => { const k = w > h ? c.createLinearGradient(0, y, 0, y + h) : c.createLinearGradient(x, 0, x + w, 0); k.addColorStop(0, '#101010'); k.addColorStop(0.25, '#3a3a3a'); k.addColorStop(0.6, '#1c1c1c'); k.addColorStop(1, '#050505'); c.fillStyle = k; c.fillRect(x, y, w, h); };
      rail(0, 0, 90, CARD_H); rail(CARD_W - 250, 0, 250, CARD_H); rail(0, 0, CARD_W, 64); rail(0, CARD_H - 70, CARD_W, 70);
      const b = c.createLinearGradient(CARD_W - 215, 0, CARD_W - 95, 0); b.addColorStop(0, '#6e6e6e'); b.addColorStop(0.4, '#d6d6d6'); b.addColorStop(1, '#5a5a5a');
      c.fillStyle = b; c.fillRect(CARD_W - 212, 430, 118, 220); c.fillStyle = '#111'; c.textAlign = 'center'; c.font = '44px FellSC'; c.fillText('PULL', CARD_W - 153, 556);
    });
  }
}
