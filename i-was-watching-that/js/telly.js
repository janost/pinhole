// What is on. Drawn small, because it is seen from an armchair: the end of a snooker match, and later a video of a log fire.
import { POTS } from './score.js';

const W = 512, H = 384, X0 = 44, Y0 = 96, TW = 424, TH = 212, INK = ['#d0121c', '#f3d21f', '#0b7d3b', '#7d4420', '#1f53d6', '#f58fab', '#101012', '#fffbe9'];
const SPOT = [null, [.2, .64], [.2, .36], [.2, .5], [.5, .5], [.74, .5], [.91, .5]], HOLES = [[0, 0], [.5, 0], [1, 0], [0, 1], [.5, 1], [1, 1]];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], out = k => 1 - (1 - k) ** 3, unit = k => Math.min(1, Math.max(0, k));

export const makeTelly = () => {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { alpha: false });
  const rnd = (s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 1 | 0, (s >>> 8) / 16777216))(147);
  // where each red lies, and the plan: object ball, its pocket, and where the white has to be to pot it
  const reds = []; for (let i = 0; i < 5; i++) for (let j = 0; j <= i; j++) reds.push([.765 + i * .021 + (rnd() - .5) * .10, .5 + (j - i / 2) * .05 + (rnd() - .5) * .42]);
  reds.sort((a, b) => Math.abs(b[1] - .5) - Math.abs(a[1] - .5));
  const plan = POTS.map(p => {
    const at = p.ball ? SPOT[p.ball] : reds[p.n / 2], hole = HOLES.map(h => [Math.hypot((h[0] - at[0]) * 2, h[1] - at[1]) + (h[0] === .5 ? .15 : 0), h]).sort((a, b) => a[0] - b[0])[0][1];
    const dx = (at[0] - hole[0]) * 2, dy = at[1] - hole[1], l = Math.hypot(dx, dy), back = .28 + .25 * rnd(), bend = (rnd() - .5) * .5, c = Math.cos(bend), s = Math.sin(bend);
    return { at, hole, from: [Math.min(.96, Math.max(.04, at[0] + (dx * c - dy * s) / l * back / 2)), Math.min(.93, Math.max(.07, at[1] + (dx * s + dy * c) / l * back))] };
  });
  const ball = (p, k) => { const x = X0 + p[0] * TW, y = Y0 + p[1] * TH; g.fillStyle = '#0005'; g.beginPath(); g.arc(x + 2, y + 3, 6.4, 0, 7); g.fill(); g.fillStyle = INK[k]; g.beginPath(); g.arc(x, y, 6.2, 0, 7); g.fill(); g.fillStyle = '#fffc'; g.beginPath(); g.arc(x - 1.6, y - 2, 1.5, 0, 7); g.fill(); };

  const snooker = t => {
    g.fillStyle = '#07130d'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#4e2712'; g.beginPath(); g.roundRect(X0 - 24, Y0 - 24, TW + 48, TH + 48, 14); g.fill(); g.fillStyle = '#0c5c2c'; g.fillRect(X0 - 10, Y0 - 10, TW + 20, TH + 20);
    const sh = g.createRadialGradient(W / 2, Y0 + TH / 2, 40, W / 2, Y0 + TH / 2, 280); sh.addColorStop(0, '#22b257'); sh.addColorStop(1, '#0f7a38'); g.fillStyle = sh; g.fillRect(X0, Y0, TW, TH);
    g.strokeStyle = '#ffffff50'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(X0 + TW * .2, Y0); g.lineTo(X0 + TW * .2, Y0 + TH); g.stroke(); g.beginPath(); g.arc(X0 + TW * .2, Y0 + TH / 2, TH * .16, Math.PI / 2, Math.PI * 1.5); g.stroke();
    g.fillStyle = '#020202'; for (const [x, y] of HOLES) { g.beginPath(); g.arc(X0 + x * TW, Y0 + y * TH + (x === .5 ? (y - .5) * 10 : 0), 10, 0, 7); g.fill(); }
    let n = POTS.findIndex(p => p.t + 1.9 > t); if (n < 0) n = 35; const p = POTS[n], q = plan[n], prev = plan[n - 1], k = t - p.t;
    for (let i = Math.ceil(n / 2); i < 15; i++) if (!(n === i * 2 && k > 0)) ball(reds[i], 0);
    for (let c = 1; c < 7; c++) { if (n >= 30 && c < p.ball) continue; if (p.ball === c && k > 0 && k < (n < 30 ? 1.3 : 9)) continue; ball(SPOT[c], c); }
    if (k > 0 && k < .42) ball(mix(q.at, q.hole, k / .42), p.ball);
    const next = plan[n + 1]?.from ?? [.4, .4], here = k > 0 ? mix(q.at, next, out(unit(k / 1.9))) : k > -.42 ? mix(q.from, q.at, (k + .42) / .42) : n ? q.from : q.from;
    ball(here, 7);
    if (k < -.42 && k > -2) { const dx = q.from[0] - q.at[0], dy = (q.from[1] - q.at[1]) / 2, l = Math.hypot(dx, dy) || 1, pull = 14 + 8 * Math.sin(t * 5), x = X0 + here[0] * TW + dx / l * pull, y = Y0 + here[1] * TH + dy / l * pull; g.strokeStyle = '#e9c98a'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx / l * 190, y + dy / l * 190); g.stroke(); }
    const s = n ? (k > .5 ? p.score : POTS[n - 1].score) : k > .5 ? 1 : 0;
    g.fillStyle = '#16308e'; g.fillRect(44, 338, 424, 32); g.fillStyle = '#fff'; g.font = 'bold 21px "Arial Narrow", Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText('FRAME 17', 58, 355); g.textAlign = 'right'; g.fillStyle = '#ffe23a'; g.fillText('BREAK  ' + s, 454, 355); g.textAlign = 'left';
  };
  const sparks = Array.from({ length: 70 }, () => [rnd(), rnd(), rnd()]);
  const fire = t => {
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#140603'; g.fillRect(0, 0, W, H);
    for (let y = 0; y < 9; y++) for (let x = -1; x < 9; x++) { g.fillStyle = `hsl(${12 + (x * 7 + y * 3) % 5} 55% ${7 + (x * 5 + y * 11) % 4}%)`; g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 34 + 2, 60, 30); }
    g.fillStyle = '#0a0302'; g.beginPath(); g.moveTo(60, 384); g.lineTo(60, 170); g.quadraticCurveTo(256, 30, 452, 170); g.lineTo(452, 384); g.fill();
    g.globalCompositeOperation = 'lighter';
    for (const [a, b, c] of sparks) { const k = (t * (.45 + .5 * c) + b) % 1, x = 256 + (a - .5) * 270 * (1 - k * .6) + 14 * Math.sin(t * 3 + a * 20 + k * 5), y = 318 - k * (130 + 90 * c), r = (52 - 40 * k) * (.6 + .6 * c), f = g.createRadialGradient(x, y, 0, x, y, r), q = Math.sin(k * Math.PI) * .42; f.addColorStop(0, `rgba(255,${190 - 120 * k | 0},${70 - 60 * k | 0},${q})`); f.addColorStop(1, 'rgba(160,20,0,0)'); g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    g.globalCompositeOperation = 'source-over';
    for (const [x, y, w, a] of [[150, 330, 220, -.06], [190, 306, 170, .1], [120, 350, 280, .02]]) { g.save(); g.translate(x + w / 2, y); g.rotate(a); g.fillStyle = '#2a120a'; g.beginPath(); g.roundRect(-w / 2, -14, w, 28, 14); g.fill(); g.strokeStyle = `rgba(255,${90 + 40 * Math.sin(t * 2 + x)},20,.7)`; g.lineWidth = 3; g.stroke(); g.restore(); }
  };
  const snow = () => { const d = g.createImageData(W / 4, H / 4); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 230; d.data[i + 3] = 255; } const c = document.createElement('canvas'); c.width = W / 4; c.height = H / 4; c.getContext('2d').putImageData(d, 0, 0); g.drawImage(c, 0, 0, W, H); };
  // Draws the moment t and says how the glow of it colours the room.
  return { cv, draw(t, off) { if (t < off) { snooker(t); return [.55, 1, .68]; } if (t < off + .28) { snow(); return [.8, .85, 1]; } fire(t); const f = .85 + .15 * Math.sin(t * 9) * Math.sin(t * 5.3); return [1.35 * f, .5 * f, .13 * f]; } };
};
