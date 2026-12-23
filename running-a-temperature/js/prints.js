// Twenty-three cotton prints and one tired face, drawn in a 96 x 96 box each. The network never sees anything else.
import { GX, GY } from './dream.js';
export const CELL = 256;
const C = { cream: '#f2e7cf', milk: '#fbf5e6', red: '#b3312c', brick: '#8a2422', navy: '#22365f', blue: '#4a78a8', sky: '#a5c6d6', mustard: '#dca032', butter: '#f3d888', sage: '#9db597', leaf: '#4c7a46', moss: '#2f5138', rose: '#df97a0', blush: '#f0c9c4', coral: '#e56e4f', teal: '#2c7d80', mint: '#bfdccb', plum: '#5e2c55', lilac: '#bda9d3', brown: '#6d4529', ink: '#241f30' };
const TAU = Math.PI * 2;

const fill = (g, c) => { g.fillStyle = C[c] || c; g.fillRect(-4, -4, 104, 104); };
const disc = (g, x, y, r, c) => { g.fillStyle = C[c] || c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
// Calls f at every point of a grid; odd rows are moved half a step along.
const grid = (step, f, half = true, sy = step) => { for (let j = -1, y = -sy / 2; y < 100 + sy; y += sy, j++) for (let i = -1, x = -step / 2 + (half && j & 1 ? step / 2 : 0); x < 100 + step; x += step, i++) f(x, y, i, j); };
const at = (g, x, y, a, s, f) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); f(); g.restore(); };
const stripes = (g, w, step, c, a = 0) => { g.save(); g.translate(48, 48); g.rotate(a); g.fillStyle = C[c] || c; for (let x = -96; x < 96; x += step) g.fillRect(x - w / 2, -96, w, 192); g.restore(); };
const petals = (g, n, r, w, c) => { g.fillStyle = C[c] || c; for (let i = 0; i < n; i++) { g.save(); g.rotate(i / n * TAU); g.beginPath(); g.ellipse(0, -r * .58, w, r * .5, 0, 0, TAU); g.fill(); g.restore(); } };
const leaf = (g, l, w, c) => { g.fillStyle = C[c] || c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(w, -l / 2, 0, -l); g.quadraticCurveTo(-w, -l / 2, 0, 0); g.fill(); };
const line = (g, w, c, ...pts) => { g.strokeStyle = C[c] || c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
const star = (g, r, c, n = 5, k = .42) => { g.fillStyle = C[c] || c; g.beginPath(); for (let i = 0; i < n * 2; i++) { const q = i & 1 ? r * k : r, a = i / n / 2 * TAU; g.lineTo(Math.sin(a) * q, -Math.cos(a) * q); } g.fill(); };
const gingham = (g, bg, c, n = 8) => { fill(g, bg); const s = 96 / n / 1; g.save(); g.globalAlpha = .5; g.fillStyle = C[c]; for (let i = 0; i < n; i += 2) { g.fillRect(i * s, 0, s, 96); g.fillRect(0, i * s, 96, s); } g.restore(); };

const PRINTS = [
  g => { fill(g, 'cream'); grid(19.2, (x, y) => disc(g, x, y, 5.2, 'red')); },
  g => { fill(g, 'navy'); grid(16, (x, y) => at(g, x, y, (x * 7 + y * 3) % 6, 1, () => star(g, 6, 'butter'))); },
  g => gingham(g, 'milk', 'red'),
  g => { fill(g, 'sage'); grid(24, (x, y, i, j) => at(g, x, y, i + j, 1, () => { petals(g, 9, 10.5, 2.5, 'milk'); disc(g, 0, 0, 3.4, 'mustard'); }), true, 19.2); },
  g => { fill(g, 'milk'); stripes(g, 5, 16, 'blue'); stripes(g, 1.2, 8, 'navy'); },
  g => { // dogtooth, woven: four dark threads, four light, over two and under two
    fill(g, 'cream'); g.fillStyle = C.ink; for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (((x + y) % 4 < 2 ? x : y) % 8 < 4) g.fillRect(x * 3, y * 3, 3.1, 3.1); },
  g => { fill(g, 'rose'); grid(24, (x, y) => { disc(g, x, y, 9.5, 'milk'); disc(g, x, y, 6.6, 'red'); disc(g, x, y, 3.4, 'milk'); }, true, 21); },
  g => { // paisley
    fill(g, 'brick'); grid(32, (x, y, i, j) => at(g, x, y, i + j & 1 ? .5 : 3.5, 1, () => { const drop = (s, c) => { g.save(); g.scale(s, s); g.fillStyle = C[c]; g.beginPath(); g.moveTo(-3, -15); g.bezierCurveTo(4, -10, 12, -4, 11, 5); g.bezierCurveTo(10, 14, -7, 15, -10, 5); g.bezierCurveTo(-12, -3, -3, -5, -3, -15); g.fill(); g.restore(); }; drop(1, 'mustard'); drop(.78, 'cream'); drop(.55, 'teal'); disc(g, 1, 4, 3, 'cream'); }), true, 27); },
  g => { // clamshells
    fill(g, 'teal'); for (let j = 9; j > -2; j--) for (let i = -1; i < 7; i++) { const x = i * 19.2 + (j & 1 ? 9.6 : 0) + 4, y = j * 9.8 + 4; disc(g, x, y, 10.4, 'moss'); disc(g, x, y, 9.4, ['teal', 'mint', 'sky'][(i * 2 + j + 9) % 3]); disc(g, x, y, 5.6, 'teal'); disc(g, x, y, 3.2, 'cream'); } },
  g => { fill(g, 'milk'); grid(32, (x, y, i, j) => at(g, x, y, (i * 3 + j) * .7, 1, () => { line(g, 1.2, 'leaf', [-5, 5], [1, -9], [6, 4]); at(g, 1, -9, 1.1, 1, () => leaf(g, 9, 5, 'leaf')); disc(g, -5, 7, 5.2, 'red'); disc(g, 6, 6, 5.2, 'red'); disc(g, -6.6, 5.4, 1.4, 'blush'); disc(g, 4.4, 4.4, 1.4, 'blush'); }), true, 26); },
  g => { fill(g, 'mustard'); grid(13.7, (x, y, i, j) => { at(g, x, y, i * 2 + j, 1, () => { petals(g, 5, 4.6, 1.8, i + j & 1 ? 'milk' : 'brick'); disc(g, 0, 0, 1.3, i + j & 1 ? 'brick' : 'butter'); }); }); },
  g => { // tartan
    fill(g, 'moss'); g.save(); g.globalAlpha = .55; for (const [w, s, c, o] of [[18, 48, 'navy', 12], [9, 48, 'navy', 36], [3, 48, 'red', 24], [1.4, 48, 'butter', 12], [1.4, 48, 'milk', 39]]) { g.fillStyle = C[c]; for (let k = o - 48; k < 110; k += s) { g.fillRect(k - w / 2, 0, w, 96); g.fillRect(0, k - w / 2, 96, w); } } g.restore(); },
  g => { // roses
    fill(g, 'blush'); grid(38, (x, y, i, j) => at(g, x, y, i * 1.7 + j, 1, () => { for (const a of [.4, 2.4, 4.6]) at(g, 0, 0, a, 1, () => { g.translate(0, -9); leaf(g, 11, 6, 'leaf'); }); disc(g, 0, 0, 12, 'red'); g.lineCap = 'round'; for (const [r, a, c] of [[9.5, 0, 'rose'], [7, 2, 'brick'], [5, 4, 'blush'], [2.6, 1, 'brick']]) { g.strokeStyle = C[c]; g.lineWidth = 1.9; g.beginPath(); g.arc(0, 0, r, a, a + 4.2); g.stroke(); } }), true, 30); },
  g => { fill(g, 'sky'); for (let j = -1; j < 10; j++) line(g, 4.6, j & 1 ? 'navy' : 'milk', ...Array.from({ length: 9 }, (_, i) => [i * 12, j * 12 + (i & 1 ? 9 : 0)])); },
  g => { // strawberries
    fill(g, 'mint'); grid(27, (x, y, i, j) => at(g, x, y, (i + j) * .9 - .5, 1, () => { g.fillStyle = C.red; g.beginPath(); g.moveTo(0, 11); g.bezierCurveTo(-13, 2, -9, -8, 0, -6); g.bezierCurveTo(9, -8, 13, 2, 0, 11); g.fill(); for (const [a, b] of [[-4, -2], [1, -1], [5, -2], [-2, 3], [3, 3], [0, 7]]) disc(g, a, b, .9, 'butter'); at(g, 0, -5, 0, 1, () => star(g, 6, 'leaf', 6, .4)); }), true, 25); },
  g => { fill(g, 'lilac'); grid(9.6, (x, y) => disc(g, x, y, 1.9, 'milk')); },
  g => { // windowpane
    fill(g, 'cream'); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { g.fillStyle = C[['butter', 'sky', 'coral', 'mint'][(i * 3 + j) % 4]]; g.fillRect(i * 24 + 3, j * 24 + 3, 18, 18); line(g, 1.6, 'brown', [i * 24 + 12, j * 24 + 3], [i * 24 + 12, j * 24 + 21]); line(g, 1.6, 'brown', [i * 24 + 3, j * 24 + 12], [i * 24 + 21, j * 24 + 12]); } },
  g => { // leaves on a vine
    fill(g, 'moss'); for (const x0 of [16, 48, 80]) { const p = []; for (let y = -6; y < 104; y += 3) p.push([x0 + Math.sin(y * .13 + x0) * 5, y]); line(g, 1.6, 'sage', ...p); for (let y = 2, k = 0; y < 100; y += 11, k++) at(g, x0 + Math.sin(y * .13 + x0) * 5, y, k & 1 ? 1.1 : -1.1, 1, () => leaf(g, 15, 8, k % 3 ? 'sage' : 'mint')); } },
  g => { // buttons
    fill(g, 'coral'); grid(24, (x, y, i, j) => { const c = ['milk', 'navy', 'butter', 'teal'][(i * 5 + j * 2 + 20) % 4], d = c === 'navy' || c === 'teal' ? 'milk' : 'ink'; disc(g, x, y + .8, 10, 'brick'); disc(g, x, y, 9.6, c); g.strokeStyle = d + ''; g.globalAlpha = .4; g.lineWidth = 1; g.strokeStyle = C[d]; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.stroke(); g.globalAlpha = 1; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) disc(g, x + a * 2.3, y + b * 2.3, 1.4, d); }, true, 21.5); },
  g => { // harlequin
    fill(g, 'plum'); for (let j = -1; j < 7; j++) for (let i = -1; i < 9; i++) { if (i + j & 1) continue; const x = i * 12, y = j * 19.2; g.fillStyle = C[['mustard', 'cream', 'plum', 'rose'][((i + j) / 2 + 2 * j + 12) % 4]]; g.beginPath(); g.moveTo(x, y - 18.4); g.lineTo(x + 11.4, y); g.lineTo(x, y + 18.4); g.lineTo(x - 11.4, y); g.fill(); } },
  g => gingham(g, 'milk', 'mustard', 12),
  g => { // little birds
    fill(g, 'blue'); grid(32, (x, y, i, j) => at(g, x, y, i & 1 ? .15 : -.2, 1, () => { if (j & 1) g.scale(-1, 1); g.fillStyle = C.milk; g.beginPath(); g.ellipse(0, 1, 9, 6, .2, 0, TAU); g.fill(); disc(g, 7.4, -4, 4.4, 'milk'); at(g, -7, 1, -2, 1, () => leaf(g, 10, 5, 'milk')); at(g, -1, 1, -1, 1, () => leaf(g, 9, 5, 'coral')); g.fillStyle = C.mustard; g.beginPath(); g.moveTo(11, -5); g.lineTo(15.5, -3.4); g.lineTo(11, -2.4); g.fill(); disc(g, 8.4, -4.8, 1.1, 'ink'); }), true, 24); },
  g => { fill(g, 'red'); grid(12, (x, y) => disc(g, x, y, 2.6, 'milk')); },
];

// The face on the screen, from 0 (asleep) to 1 (wide awake). `look` moves the pupils. Pixels, because it is an old machine.
export function face(g, { open = 0, x = 0, y = 0, mouth = 0, hot = 0 }) {
  const px = (a, b, w, h, c) => { g.fillStyle = c; g.fillRect(a * 3, b * 3, w * 3, h * 3); }, lit = `rgb(${190 + hot * 65 | 0},${246 - hot * 60 | 0},${214 - hot * 60 | 0})`;
  g.fillStyle = `rgb(${18 + hot * 40 | 0},${40 - hot * 14 | 0},${44 - hot * 10 | 0})`; g.fillRect(0, 0, 96, 96);
  for (const s of [0, 1]) { const cx = s ? 19 : 6, h = Math.round(open * 8);
    if (h < 2) { px(cx, 15, 7, 1, lit); px(cx - 1, 14, 1, 1, lit); px(cx + 7, 14, 1, 1, lit); }
    else { px(cx, 15 - (h >> 1), 7, h, lit); px(cx + 1, 14 - (h >> 1), 5, h + 2, lit); px(cx + 2 + Math.round(x * 2), 15 - (h >> 1) + Math.max(0, Math.round((h - 4) / 2 + y * 2)), 3, Math.min(h, 4), '#10202a'); } }
  if (mouth > .5) { px(13, 23, 6, 4, lit); px(14, 24, 4, 2, '#10202a'); } else { px(12, 25, 8, 1, lit); px(11, hot > .4 ? 26 : 24, 1, 1, lit); px(20, hot > .4 ? 26 : 24, 1, 1, lit); }
}

export function paintPrints() {
  const c = document.createElement('canvas'); c.width = CELL * GX; c.height = CELL * GY; const g = c.getContext('2d');
  const each = (i, f) => { g.save(); g.translate(i % GX * CELL, Math.floor(i / GX) * CELL); g.scale(CELL / 96, CELL / 96); g.beginPath(); g.rect(0, 0, 96, 96); g.clip(); f(g); g.restore(); };
  PRINTS.forEach((f, i) => each(i, f)); each(23, h => face(h, {}));
  return { canvas: c, face: state => each(23, h => face(h, state)) };
}
