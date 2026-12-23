import { canvasTexture } from './gl.js';

// Both halves are drawn on the same sheet. Red channel: the outline tubes. Green: the inner line. Blue: glow behind.
export const SIGN_W = 1536, SIGN_H = 900;
export function signTextures() {
  const draw = part => {
    const c = document.createElement('canvas'); c.width = SIGN_W; c.height = SIGN_H;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, SIGN_W, SIGN_H);
    g.font = '430px Hammersmith'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter';
    const row = (txt, y, only) => {
      const w = [...txt].map(ch => g.measureText(ch).width), gap = (SIGN_W - 150 - w.reduce((a, b) => a + b, 0)) / (txt.length - 1);
      let x = 75;
      [...txt].forEach((ch, i) => {
        if (only(i)) {
          g.filter = 'blur(26px)'; g.fillStyle = 'rgb(0,0,200)'; g.fillText(ch, x, y);
          g.filter = 'none';
          // An outline tube: a wide stroke with its middle taken out again.
          const t = document.createElement('canvas'); t.width = SIGN_W; t.height = SIGN_H; const q = t.getContext('2d');
          q.font = g.font; q.textBaseline = 'alphabetic'; q.lineJoin = 'round'; q.strokeStyle = '#f00'; q.lineWidth = 15; q.strokeText(ch, x, y);
          q.globalCompositeOperation = 'source-atop'; q.strokeStyle = 'rgba(255,0,0,1)';
          g.drawImage(t, 0, 0);
          q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, SIGN_W, SIGN_H); q.fillStyle = '#0f0'; q.fillText(ch, x, y);
          q.globalCompositeOperation = 'destination-out'; q.lineWidth = 46; q.strokeStyle = '#000'; q.strokeText(ch, x, y);
          g.drawImage(t, 0, 0);
        }
        x += w[i] + gap;
      });
    };
    row('SLIGHT', 400, i => (part === 's') === (i === 0));
    if (part !== 's') row('DELAY', 810, () => true);
    return canvasTexture(c, 'rgba8');
  };
  return { s: draw('s'), rest: draw('rest') };
}
