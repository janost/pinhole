'use strict';
/* Things printed on things. */
const Art = {
  canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; },

  face() {
    const [c, g] = this.canvas(512, 512);
    const eye = (x, tilt) => {
      g.save(); g.translate(x, 168); g.rotate(tilt);
      g.fillStyle = '#120608'; g.beginPath(); g.ellipse(0, 0, 69, 87, 0, 0, 7); g.fill();
      g.fillStyle = '#fffdf4'; g.beginPath(); g.ellipse(0, 0, 58, 76, 0, 0, 7); g.fill();
      g.fillStyle = '#0c0708'; g.beginPath(); g.ellipse(x < 256 ? 13 : -13, 14, 31, 43, 0, 0, 7); g.fill();
      g.fillStyle = '#fffdf4'; g.beginPath(); g.ellipse(x < 256 ? 22 : -4, -6, 11, 14, 0, 0, 7); g.fill();
      g.restore();
      g.strokeStyle = '#120608'; g.lineWidth = 21; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x - 58, x < 256 ? 66 : 48); g.quadraticCurveTo(x, x < 256 ? 10 : 8, x + 58, x < 256 ? 46 : 66); g.stroke();
    };
    eye(158, -.05); eye(354, .05);
    const mouth = new Path2D('M72 292 C130 330 380 330 440 292 C452 420 372 502 256 502 C140 502 60 420 72 292 Z');
    g.fillStyle = '#120608'; g.fill(mouth); g.lineWidth = 16; g.strokeStyle = '#120608'; g.stroke(mouth);
    g.save(); g.clip(mouth);
    g.fillStyle = '#5d0712'; g.fillRect(0, 280, 512, 240);
    g.fillStyle = '#ff5b6b'; g.beginPath(); g.ellipse(262, 500, 104, 62, 0, 0, 7); g.fill();
    g.fillStyle = '#fffdf4'; g.beginPath(); g.moveTo(60, 270); g.lineTo(452, 270); g.lineTo(446, 340); g.quadraticCurveTo(256, 398, 66, 340); g.fill();
    g.strokeStyle = 'rgba(18,6,8,.28)'; g.lineWidth = 4;
    for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(256 + i * 50, 290); g.lineTo(256 + i * 48, 392); g.stroke(); }
    g.restore();
    return c;
  },

  sign() {
    const [c, g] = this.canvas(2048, 640);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '250px Shrikhand'; g.fillStyle = '#ffc62b'; g.fillText("Cosmo's", 1024, 135);
    g.font = '500 170px "Barlow Condensed"'; g.fillStyle = '#ff4030';
    let x = 1024 - 640; g.textAlign = 'left';
    for (const ch of 'USED CARS') { g.fillText(ch, x, 362); x += ch === ' ' ? 90 : 158; }
    g.textAlign = 'center'; g.font = '120px Shrikhand'; g.fillStyle = '#fff';
    ['$999', '$1,499', 'WOW', '0%'].forEach((t, i) => g.fillText(t, 256 + i * 512, 560));
    return c;
  },

  card(lines) {
    const w = 2048, h = 1024, [c, g] = this.canvas(w, h);
    g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const fit = lines.map(t => {
      const star = t.endsWith('*'), s = star ? t.slice(0, -1) : t;
      g.font = '400px Shrikhand';
      const m = g.measureText(s), wd = m.actualBoundingBoxRight + m.actualBoundingBoxLeft;
      return { s, star, wd, l: m.actualBoundingBoxLeft };
    });
    const maxH = lines.length > 1 ? 560 : 760, size = fit.map(f => Math.min(maxH, 400 * (f.star ? 1790 : 1940) / f.wd));
    const asc = .74, gap = 36;
    let tot = size.reduce((a, b) => a + b * asc, 0) + gap * (lines.length - 1);
    const k = Math.min(1, 940 / tot); tot *= k;
    let y = (h - tot) / 2;
    fit.forEach((f, i) => {
      const z = size[i] * k; y += z * asc;
      const wd = f.wd * z / 400, sw = f.star ? z * .20 : 0, x = (w - wd - sw) / 2;
      g.font = `${z}px Shrikhand`; g.fillText(f.s, x + f.l * z / 400, y);
      if (f.star) { g.font = `${z * .62}px Shrikhand`; g.fillText('*', x + wd + z * .015, y - z * .18); }
      y += gap * k;
    });
    return c;
  },
};
