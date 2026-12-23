// Draws the maps that the ground shader reads: river, streets, parks, noise. The street plan arrives as lines, so it can be drawn at any size.
import { gl, texture, random, clamp, mix, smooth } from './gl.js';
import { EXT, EXTO } from './shaders.js';

const LEVEL = [[175, -945, 300, 60, -42], [-2300, 845, 330, 100, 1], [170, -235, 130, 50, -36], [720, -477, 95, 78, 158], [738, -1721, 165, 160, 140], [1170, 985, 180, 170, 138], [1040, -250, 150, 140, 35], [126, 74, 130, 60, 137], [-855, 500, 135, 50, 95], [-2389, 4375, 150, 110, 75], [1560, 690, 200, 70, -38], [800, -790, 95, 80, 10]];
const WIDTH = [20, 16, 13, 10, 7, 5];
const canvas = n => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: false }); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); return [c, g]; };
const gray = (a, n, rgb) => { const im = new ImageData(n, n); for (let i = 0; i < n * n; i++) { im.data[i * 4 + rgb] = a[i]; im.data[i * 4 + 3] = 255; } const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').putImageData(im, 0, 0); return c; };
function strokes(g, n, ext, lines, col, width) {
  const s = n / (2 * ext); g.strokeStyle = col; g.lineCap = g.lineJoin = 'round';
  for (let k = 0; k < 6; k++) {
    const w = width(k); if (!w) continue;
    g.lineWidth = Math.max(1, w * s); g.beginPath();
    for (const l of lines) if (l.k === k) for (let i = 0; i < l.p.length; i += 2) { const x = (l.p[i] + ext) * s, y = (ext - l.p[i + 1]) * s; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
}
function rivers(g, n, ext, river, col) {
  const s = n / (2 * ext); g.fillStyle = col; g.beginPath();
  for (const { p } of river) { for (let i = 0; i < p.length; i += 2) g.lineTo((p[i] + ext) * s, (ext - p[i + 1]) * s); g.closePath(); g.moveTo(0, 0); }
  g.fill('evenodd');
}

// squared distance to the nearest zero, one row or column at a time
function edt(f, n) {
  const v = new Int32Array(n), z = new Float64Array(n + 1), d = new Float64Array(n), INF = 1e12;
  const pass = (o, st) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (f[o + q * st] + q * q - f[o + r * st] - r * r) / (2 * (q - r)); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = (q - r) ** 2 + f[o + r * st]; }
    for (let q = 0; q < n; q++) f[o + q * st] = d[q];
  };
  for (let x = 0; x < n; x++) pass(x, n);
  for (let y = 0; y < n; y++) pass(y * n, 1);
  return f;
}

export function noiseTexture() {
  const n = 256, out = new Uint8Array(n * n * 4), r = random(41);
  for (let c = 0; c < 4; c++) {
    const a = new Float32Array(n * n);
    for (let f = 8, amp = 1; f <= 128; f *= 2, amp *= .52) {
      const g = Float32Array.from({ length: f * f }, r), s = f / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const u = x * s, v = y * s, i = u | 0, j = v | 0; let p = u - i, q = v - j; p = p * p * (3 - 2 * p); q = q * q * (3 - 2 * q);
        const i1 = (i + 1) % f, j1 = (j + 1) % f; a[y * n + x] += amp * mix(mix(g[j * f + i], g[j * f + i1], p), mix(g[j1 * f + i], g[j1 * f + i1], p), q);
      }
    }
    let m = 0, sd = 0; for (const v of a) m += v; m /= a.length; for (const v of a) sd += (v - m) ** 2; sd = Math.sqrt(sd / a.length);
    for (let i = 0; i < a.length; i++) out[i * 4 + c] = clamp(.5 + (a[i] - m) / sd * .17) * 255;
  }
  const clouds = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) clouds[i] = 255 * (1 - .62 * smooth(.56, .74, out[i * 4] / 255));
  return [texture(n, n, 'RGBA8', 'RGBA', 'UNSIGNED_BYTE', out, { wrap: 'REPEAT', mips: true }), texture(n, n, 'R8', 'RED', 'UNSIGNED_BYTE', clouds, { wrap: 'REPEAT', mips: true })];
}

/** Everything about the land. `pause` gives the browser a breath between the heavy steps. */
export async function makeMaps(d, pause) {
  const N = 1024, [rc, rg] = canvas(N);
  rivers(rg, N, EXT, d.river, '#fff');
  const px = rg.getImageData(0, 0, N, N).data, out = new Float64Array(N * N), ins = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) { const c = px[i * 4] / 255; out[i] = c === 1 ? 0 : c > 0 ? Math.max(0, .5 - c) ** 2 : 1e10; ins[i] = c === 0 ? 0 : c < 1 ? Math.max(0, c - .5) ** 2 : 1e10; }
  await pause(); edt(out, N); await pause(); edt(ins, N); await pause();
  const m = 2 * EXT / N, bank = new Float32Array(N * N), b8 = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) { bank[i] = (Math.sqrt(out[i]) - Math.sqrt(ins[i])) * m; b8[i] = clamp(bank[i] / 256 + .5) * 255; }
  // level the ground where something large and flat is going to stand: metres east and north, half length, half width, angle
  for (const [x, n, a, b, deg] of LEVEL) {
    const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), px = 2 * EXT / 512, I = v => (v + EXT) / px - .5, H = d.hInner; let sum = 0, k = 0; const near = [];
    for (let j = Math.floor(I(-n) - (a + 150) / px); j < I(-n) + (a + 150) / px; j++) for (let i = Math.floor(I(x) - (a + 150) / px); i < I(x) + (a + 150) / px; i++) {
      const e = (i + .5) * px - EXT - x, f = EXT - (j + .5) * px - n, u = Math.abs(c * e + s * f) - a, v = Math.abs(-s * e + c * f) - b, o = Math.hypot(Math.max(u, 0), Math.max(v, 0)); if (o < 75) near.push([j * 512 + i, 1 - smooth(8, 75, o)]); if (o === 0) { sum += H[j * 512 + i]; k++; }
    }
    if (k) for (const [q, w] of near) H[q] = mix(H[q], sum / k, w);
  }
  const river = texture(N, N, 'R8', 'RED', 'UNSIGNED_BYTE', b8);
  const height = texture(512, 512, 'R16F', 'RED', 'FLOAT', d.hInner), heightO = texture(256, 256, 'R16F', 'RED', 'FLOAT', d.hOuter);
  await pause();

  const M = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE)), ancient = d.ancientRoads.map(l => ({ k: 0, p: l.flat() }));
  let [c, g] = canvas(M); g.globalCompositeOperation = 'lighter'; g.imageSmoothingQuality = 'high';
  const k0 = M * 4096 / EXT; g.drawImage(gray(d.greenInner, 512, 0), (M - k0) / 2, (M - k0) / 2, k0, k0);      // the parks come on a slightly smaller square
  strokes(g, M, EXT, d.lines.filter(l => l.k < 5), 'rgb(0,255,0)', k => WIDTH[k]); await pause();
  strokes(g, M, EXT, ancient, 'rgb(0,0,255)', () => 9);
  const map = texture(M, M, 'RGBA8', 'RGBA', 'UNSIGNED_BYTE', c, { mips: true }); c.width = 1; await pause();
  [c, g] = canvas(M); g.globalCompositeOperation = 'lighter';
  strokes(g, M, 12000, d.lines.filter(l => l.k < 5), 'rgb(0,150,0)', k => WIDTH[k] * 1.6); rivers(g, M, 12000, d.river, 'rgb(0,0,255)');
  const mapO = texture(M, M, 'RGBA8', 'RGBA', 'UNSIGNED_BYTE', c, { mips: true }); c.width = 1; await pause();
  const field = texture(256, 256, 'RGBA8', 'RGBA', 'UNSIGNED_BYTE', d.field), fieldO = texture(256, 256, 'R8', 'RED', 'UNSIGNED_BYTE', d.fieldOuter), greenO = texture(512, 512, 'R8', 'RED', 'UNSIGNED_BYTE', d.greenOuter);
  const [noise, clouds] = noiseTexture();

  // the same ground() as in the shaders
  const at = (a, n, u, v) => { u = clamp(u * n - .5, 0, n - 1.001); v = clamp(v * n - .5, 0, n - 1.001); const i = u | 0, j = v | 0, p = u - i, q = v - j, k = j * n + i; return mix(mix(a[k], a[k + 1], p), mix(a[k + n], a[k + n + 1], p), q); };
  const bankAt = (x, z) => at(bank, N, x / (2 * EXT) + .5, z / (2 * EXT) + .5);
  const ground = (x, z) => {
    const e = Math.max(Math.abs(x), Math.abs(z)) / EXT, o = at(d.hOuter, 256, x / (2 * EXTO) + .5, z / (2 * EXTO) + .5);
    let h = e < .97 ? mix(at(d.hInner, 512, x / (2 * EXT) + .5, z / (2 * EXT) + .5), o, smooth(.85, .97, e)) : o; h = (h - 7) * 2.1;
    if (e < 1) h = mix(Math.max(h, 5), h, smooth(.8, 1, e)) * smooth(-4, 60, clamp(bankAt(x, z), -128, 128));
    return Math.max(h, 0);
  };
  const yearOf = (x, z, ch) => {              // when the ground here was built on: 0 ancient, 2 medieval, 3 now
    const inner = Math.max(Math.abs(x), Math.abs(z)) < 3900, e = inner ? 4096 : 12000, i = clamp(Math.floor((x / (2 * e) + .5) * 256), 0, 255), j = clamp(Math.floor((z / (2 * e) + .5) * 256), 0, 255);
    const v = inner ? d.field[(j * 256 + i) * 4 + ch] : d.fieldOuter[j * 256 + i]; return v > 250 ? 9999 : v * 11 - 753;
  };
  return { river, height, heightO, map, mapO, field, fieldO, greenO, noise, clouds, ground, bankAt, yearOf };
}
