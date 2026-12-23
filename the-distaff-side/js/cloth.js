// Two sheets of fibre, drawn once with real strokes: felt (short curls going every way) and roving (long combed strands).
import { sin, cos, hash, TAU, floor } from './maths.js';
import { texture } from './gl.js';

function sheet(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true }); draw(g, size);
  return g.getImageData(0, 0, size, size).data;
}
// Draws a stroke once for each side of the sheet it hangs over, so the sheet repeats without a seam.
function wrap(g, size, pts, reach) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  for (let i = floor((x0 - reach) / size); i <= floor((x1 + reach) / size); i++) for (let j = floor((y0 - reach) / size); j <= floor((y1 + reach) / size); j++) {
    g.beginPath(); g.moveTo(pts[0][0] - i * size, pts[0][1] - j * size); for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0] - i * size, pts[k][1] - j * size); g.stroke();
  }
}
// red: which strand (for mixing colours strand by strand); green: how much light it catches
const strand = (g, size, pts, id, light, width) => {
  const s = (w, l, a) => { g.lineWidth = w; g.strokeStyle = `rgba(${id * 255 | 0},${l * 255 | 0},0,${a})`; wrap(g, size, pts, w); };
  s(width * 1.9, light * 0.25, 0.4); s(width, light * 0.8, 0.95); s(width * 0.4, light, 0.9);
};

export function sheets(gl, size) {
  const felt = sheet(size, (g) => {
    g.fillStyle = '#803000'; g.fillRect(0, 0, size, size); g.lineCap = g.lineJoin = 'round';
    for (let i = 0; i < size * 6; i++) {
      const r = (k) => hash(i * 11 + k); let x = r(0) * size, y = r(1) * size, a = r(2) * TAU; const bend = (r(3) - 0.5) * 0.7, wob = r(4) * 0.5, len = 7 + r(5) * 12, step = size / 230, pts = [];
      for (let k = 0; k < len; k++) { pts.push([x, y]); a += bend * 0.5 + wob * sin(k * 1.3 + r(6) * 6); x += cos(a) * step; y += sin(a) * step; }
      strand(g, size, pts, r(7), 0.35 + 0.65 * (i / (size * 6)) * (0.6 + 0.4 * r(8)), size / 1024 * (1.3 + r(9) * 1.7));
    }
  });
  const roving = sheet(size, (g) => {
    g.fillStyle = '#804000'; g.fillRect(0, 0, size, size); g.lineCap = g.lineJoin = 'round';
    const n = size * 1.6 | 0;
    for (let i = 0; i < n; i++) {
      const r = (k) => hash(i * 13 + k + 5000), y0 = r(0) * size, x0 = r(1) * size, len = 0.5 + r(2) * 0.5, pts = [];
      for (let k = 0; k <= 40; k++) { const t = k / 40 * len, x = x0 + t * size, q = x / size * TAU; pts.push([x, y0 + size * (0.016 * sin(q + 2) + 0.009 * sin(q * 2 + 1) + 0.005 * sin(q * 3 + r(3) * 1.4) + 0.0022 * sin(q * 7 + r(4) * TAU) + (r(5) - 0.5) * 0.02 * t)]); }
      strand(g, size, pts, r(6), 0.4 + 0.6 * (i / n) * (0.5 + 0.5 * r(7)), size / 1024 * (1.4 + r(8) * r(8) * 5));
    }
  });
  // Slopes go in red and green, the light in blue, the strand in alpha.
  const relief = (src, k) => {
    const o = new Uint8Array(size * size * 4), at = (x, y) => src[((y & size - 1) * size + (x & size - 1)) * 4 + 1];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4; o[i] = 128 + (at(x - 1, y) - at(x + 1, y)) * k; o[i + 1] = 128 + (at(x, y - 1) - at(x, y + 1)) * k; o[i + 2] = src[i + 1]; o[i + 3] = src[i]; }
    return texture(gl, size, size, { internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: o, filter: gl.LINEAR, wrap: gl.REPEAT, mips: true });
  };
  return { felt: relief(felt, 0.42), roving: relief(roving, 0.4) };
}
