import { canvasTexture } from './gl.js';

// Four hoardings for the walls, on one sheet.
export function posters() {
  const W = 512, H = 768, c = document.createElement('canvas'); c.width = W * 4; c.height = H;
  const g = c.getContext('2d');
  const sheet = (i, bg, art, top, bottom, ink) => {
    g.save(); g.translate(i * W, 0); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    g.fillStyle = '#efe2c0'; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(22, 22, W - 44, H - 160); g.clip(); g.fillStyle = bg; g.fillRect(0, 0, W, H); art(); g.restore();
    g.textAlign = 'center'; g.fillStyle = ink;
    const fit = (t, y, max, size) => { g.font = size + 'px Hammersmith'; const w = g.measureText(t).width; g.font = Math.min(size, size * max / w) + 'px Hammersmith'; g.fillText(t, W / 2, y); };
    fit(top, H - 82, W - 70, 74); fit(bottom, H - 36, W - 90, 34);
    g.restore();
  };
  const airbrush = (x, y, r0, r1, col) => { const q = g.createRadialGradient(x, y, r0, x, y, r1); q.addColorStop(0, col + '00'); q.addColorStop(.96, col + 'ff'); q.addColorStop(1, col + '00'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r1, 0, 7); g.fill(); };
  sheet(0, '#0f2a52', () => { for (const [r, k] of [[520, '#e8442c'], [400, '#f2b632'], [280, '#f7e7c3'], [160, '#1fa19a']]) airbrush(256, 610, r * .55, r, k); g.fillStyle = '#0b1226'; g.beginPath(); g.moveTo(40, 610); g.lineTo(256, 470); g.lineTo(472, 610); g.fill(); }, 'THE RECENT PAST', 'can be seen from this platform', '#0f2a52');
  sheet(1, '#e8a02c', () => { g.fillStyle = '#c8321e'; g.beginPath(); g.arc(256, 260, 150, 0, 7); g.fill(); g.fillStyle = '#12313a'; for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(256, 470 + i * 34, 330 - i * 8, 30, 0, 0, 7); g.fillStyle = i % 2 ? '#1f7f86' : '#12313a'; g.fill(); } }, 'YESTERDAY', 'by the sea, and still arriving', '#12313a');
  sheet(2, '#c8321e', () => { g.fillStyle = '#efe2c0'; g.beginPath(); g.arc(256, 320, 190, 0, 7); g.fill(); g.strokeStyle = '#1b1b22'; g.lineCap = 'round'; g.lineWidth = 22; g.beginPath(); g.moveTo(256, 320); g.lineTo(256, 190); g.stroke(); g.beginPath(); g.moveTo(256, 320); g.lineTo(340, 380); g.stroke(); g.strokeStyle = '#efe2c0'; g.lineWidth = 6; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(256 + Math.cos(a) * 215, 320 + Math.sin(a) * 215); g.lineTo(256 + Math.cos(a) * 400, 320 + Math.sin(a) * 400); g.stroke(); } }, 'BE ON TIME', 'nobody will be able to tell', '#c8321e');
  sheet(3, '#143b3a', () => { g.fillStyle = '#f2b632'; g.beginPath(); g.moveTo(256, 70); g.lineTo(470, 610); g.lineTo(42, 610); g.fill(); g.fillStyle = '#143b3a'; for (let i = 0; i < 9; i++) { g.beginPath(); const y = 180 + i * 52; g.rect(0, y, 512, 10 + i * 3); g.fill(); } g.fillStyle = '#e8442c'; g.beginPath(); g.arc(256, 70, 44, 0, 7); g.fill(); }, 'TRAVEL LIGHT', 'and allow extra time', '#143b3a');
  return canvasTexture(c);
}
