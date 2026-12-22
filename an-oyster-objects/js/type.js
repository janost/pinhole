// The sentence, and everything that sets it: distance-field glyphs, the lines beside
// the pearl, the ring on its surface, the spiral inside it, and the final page.
'use strict';

// It grows from the middle. Each coat adds words to both ends of what is already
// there, and at every stage the whole thing is one grammatical sentence.
const CORE = 'mud';
const COATS = [
  ['the ', ' you dropped'],
  ['I hated ', ' in me'],
  ['anyone would think ', ', the way I went on'],
  ['although ', ', I gave it my best coat'],
  ['I should like it noted that, ', ', and then all my other coats'],
  ['the crab, who is my lawyer, has asked why ', ', and I have told him it was shivering'],
  ['I only mention that ', ', because so were you'],
  ['what I mean when I say ', ', is that nobody had ever brought me anything before'],
  ['it has taken me nine coats to find out that ', ', and that mud counts'],
  ['because I have a heart and no brain, ', ', which you, with your brain, might have said'],
  ['take it, and when they ask you what it is, tell them that, ', ', and that it is still, in the middle, mud'],
  ['My objection is withdrawn: ', '.'],
];
const LAST = COATS.length;
const SENTENCE = COATS.reduce((s, [l, r]) => l + s + r, CORE);

const FACE = 'FellCanon';
const EM = 160;            // atlas pixels per em
const CELL_W = 232, CELL_H = 252, PAD = 26, BASE = 172; // glyph origin inside its cell
const SPREAD = 20;         // distance range in atlas pixels, each side

function createType() {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  ctx.canvas.width = CELL_W; ctx.canvas.height = CELL_H;
  const font = `${EM}px ${FACE}`;
  ctx.font = font;

  const chars = [...new Set(SENTENCE)].filter(c => c !== ' ');
  const cols = 8, rows = Math.ceil(chars.length / cols), aw = cols * CELL_W, ah = rows * CELL_H;
  const atlas = new Uint8Array(aw * ah), slot = {};
  chars.forEach((c, i) => {
    ctx.clearRect(0, 0, CELL_W, CELL_H);
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(c, PAD, BASE);
    const sdf = distanceField(ctx.getImageData(0, 0, CELL_W, CELL_H).data, CELL_W, CELL_H);
    const x0 = (i % cols) * CELL_W, y0 = Math.floor(i / cols) * CELL_H;
    for (let y = 0; y < CELL_H; y++) atlas.set(sdf.subarray(y * CELL_W, (y + 1) * CELL_W), (y0 + y) * aw + x0);
    // uv corners run bottom-left to top-right so glyph quads can use y-up axes
    slot[c] = [x0 / aw, (y0 + CELL_H) / ah, (x0 + CELL_W) / aw, y0 / ah];
  });

  const widths = {};
  const w1 = s => widths[s] ?? (widths[s] = ctx.measureText(s).width / EM);
  const LIG = new Set(['fi', 'fl', 'ff']);
  const kern = (a, b) => !a || LIG.has(a + b) ? 0 : w1(a + b) - w1(a) - w1(b);
  // Offsets in em for each character of a string, with kerning. The last entry is the total.
  function measure(str) {
    const x = []; let at = 0;
    for (let i = 0; i < str.length; i++) { at += i ? kern(str[i - 1], str[i]) : 0; x.push(at); at += w1(str[i]); }
    x.push(at);
    return x;
  }

  return { atlas, aw, ah, slot, measure, width: w1, ctx };
}

// Exact Euclidean distance transform (Felzenszwalb) on the coverage mask, with
// coverage used to place the edge between pixels.
function distanceField(rgba, w, h) {
  const INF = 1e9, out = new Float64Array(w * h), inn = new Float64Array(w * h), res = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = rgba[i * 4 + 3] / 255;
    out[i] = a >= 1 ? 0 : a <= 0 ? INF : Math.max(0, .5 - a) ** 2;
    inn[i] = a >= 1 ? INF : a <= 0 ? 0 : Math.max(0, a - .5) ** 2;
  }
  const n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const pass = (g, off, stride, len) => {
    for (let q = 0; q < len; q++) f[q] = g[off + q * stride];
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s;
      do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (2 * (q - r)); } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const r = v[k]; g[off + q * stride] = f[r] + (q - r) ** 2; }
  };
  for (const g of [out, inn]) {
    for (let x = 0; x < w; x++) pass(g, x, w, h);
    for (let y = 0; y < h; y++) pass(g, y * w, 1, w);
  }
  for (let i = 0; i < w * h; i++) res[i] = clamp(.5 + (Math.sqrt(inn[i]) - Math.sqrt(out[i])) / (2 * SPREAD)) * 255;
  return res;
}

// ------------------------------------------------------------------ the spiral
// One continuous curve: in along the first arm, through the centre, out along the
// second. theta(r) = r^2 / (a (r + q)) is an Archimedean spiral far out and straightens
// to a line through the origin, leaving room in the middle for the grain.
const PITCH = 1.46, OPEN = 4.2;
function createSpiral(type) {
  const a = PITCH / Math.PI, table = [];
  const theta = r => r * r / (a * (r + OPEN));
  let s = 0, r = 0; const dr = .002;
  while (s < 400) {
    if (table.length === 0 || r - table[table.length - 1][1] > .01) table.push([s, r]);
    const dth = (theta(r + dr) - theta(r)) / dr; s += Math.sqrt(1 + (r * dth) ** 2) * dr; r += dr;
  }
  function radius(s) {
    s = Math.abs(s); let lo = 0, hi = table.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (table[m][0] <= s) lo = m; else hi = m; }
    const t = (s - table[lo][0]) / (table[hi][0] - table[lo][0]);
    return mix(table[lo][1], table[hi][1], t);
  }
  // Point and heading at arc length s (em), negative on the way in.
  function at(s) {
    const r = radius(s), th = theta(r), sg = s < 0 ? -1 : 1;
    const dth = (2 * r * (r + OPEN) - r * r) / (a * (r + OPEN) ** 2);
    return { x: sg * r * Math.cos(th), y: sg * r * Math.sin(th), a: th + Math.atan(r * dth) };
  }

  // Lay the whole sentence on it, with "mud" centred on the origin.
  const x = type.measure(SENTENCE);
  const start = SENTENCE.indexOf(CORE, COATS.reduce((n, c) => n + c[0].length, 0));
  const mid = (x[start] + x[start + CORE.length]) / 2;
  const glyphs = [];
  let li = LAST - 1, bound = 0; const coatOf = new Array(SENTENCE.length).fill(0);
  for (; li >= 0; li--) { for (let i = 0; i < COATS[li][0].length; i++) coatOf[bound + i] = li + 1; bound += COATS[li][0].length; }
  bound += CORE.length;
  for (li = 0; li < LAST; li++) { for (let i = 0; i < COATS[li][1].length; i++) coatOf[bound + i] = li + 1; bound += COATS[li][1].length; }
  const TRACK = 1.045, MOAT = .72; // a little air between letters on the curve, and more round the grain
  for (let i = 0; i < SENTENCE.length; i++) {
    const w = x[i + 1] - x[i];
    const out = i < start ? -MOAT : i >= start + 3 ? MOAT : 0;
    glyphs.push({ i, c: SENTENCE[i], w: type.width(SENTENCE[i]), s: (x[i] + w / 2 - mid) * TRACK + out, coat: coatOf[i], core: i >= start && i < start + 3, last: i === SENTENCE.length - 1 });
  }
  const s0 = -mid * TRACK - MOAT, s1 = (x[SENTENCE.length] - mid) * TRACK + MOAT;

  // Radius of the pearl after each coat, from how much sentence is inside it.
  const rad = [1.36];
  for (let n = 1; n <= LAST; n++) {
    const inside = glyphs.filter(g => g.coat <= n), lo = Math.min(...inside.map(g => g.s)), hi = Math.max(...inside.map(g => g.s));
    rad.push(Math.max((radius(lo) + radius(hi)) / 2 + PITCH * .5, rad[n - 1] + .3));
  }
  const full = Math.max(radius(s0), radius(s1)) + PITCH * .72;
  rad[LAST] = full;
  return { at, radius, glyphs, s0, s1, rad: rad.map(v => v / full), em: 1 / full, start };
}

// ------------------------------------------------------------------ the ring on the surface
// Each coat's words run once or twice round the pearl as it faces us. Returns the
// strip texture rows plus, for each letter, where along the sweep it lands.
const STRIP_W = 4096, STRIP_H = 96, COND = .86; // slightly condensed, because the ring leans away from us
function createRings(type) {
  const canvas = document.createElement('canvas'); canvas.width = STRIP_W; canvas.height = STRIP_H * LAST;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = '#fff';
  const rings = [null];
  COATS.forEach(([l, r], n) => {
    const L = l.trimEnd(), R = r.trimStart(), lx = type.measure(L), rx = type.measure(R), gap = 1.6;
    const total = lx[L.length] + gap + rx[R.length] + gap, turns = total > 27 ? 2 : 1;
    const g0 = turns === 2 ? 1.10 : .90;
    let em = turns === 2 ? .235 : .36, drop = 0, scale = 1;
    // solve em so the text closes the circle; short lines keep a sane size and leave space
    const angleOf = (len, em, drop) => { let phi = 0, done = 0; const h = .01; while (done < len * COND) { done += Math.sin(Math.max(.2, g0 - drop * phi / TAU)) * h / em; phi += h; if (phi > 40) break; } return phi; };
    for (let k = 0; k < 40; k++) { drop = turns === 2 ? em * 1.32 : 0; const a = angleOf(total, em, drop); if (a <= TAU * turns) { if (k === 0) break; em *= 1.01; if (angleOf(total, em, drop) > TAU * turns) { em /= 1.01; break; } } else em *= .965; }
    drop = turns === 2 ? em * 1.32 : 0;
    const half = em * .66, letters = [];
    const place = (str, xs, from) => {
      for (let i = 0; i < str.length; i++) if (str[i] !== ' ') {
        const w = type.width(str[i]), a = angleOf(from + xs[i] + w / 2, em, drop);
        letters.push({ c: str[i], w, t: a / (TAU * turns), left: str === L, idx: i });
      }
    };
    place(L, lx, .4); place(R, rx, .4 + lx[L.length] + gap);
    const pxPerRad = STRIP_W / (TAU * turns), fs = em * STRIP_H / (2 * half);
    for (const g of letters) {
      const colat = g0 - drop * g.t * turns, sx = COND * em / Math.sin(colat) * pxPerRad / fs;
      ctx.setTransform(sx, 0, 0, 1, g.t * STRIP_W, n * STRIP_H + STRIP_H / 2 + fs * .28);
      ctx.font = `${fs}px ${FACE}`; ctx.fillText(g.c, -g.w * fs / 2, 0);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    rings.push({ L, R, lx, rx, turns, g0, drop, half, em, letters });
  });
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data, data = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < data.length; i++) data[i] = img[i * 4];
  return { rings, data, w: canvas.width, h: canvas.height };
}

// ------------------------------------------------------------------ setting lines
// Total-fit line breaking: choose the breaks that minimise squared slack.
function breakLines(type, words, measureEm, ragged) {
  const sp = type.width(' '), w = words.map(x => { const m = type.measure(x); return m[m.length - 1]; });
  const best = [0], from = [0];
  for (let j = 1; j <= words.length; j++) {
    best[j] = Infinity; let len = -sp;
    for (let i = j - 1; i >= 0; i--) {
      len += w[i] + sp; if (len > measureEm && i < j - 1) break;
      const slack = Math.max(0, measureEm - len), last = j === words.length;
      const cost = best[i] + (last && !ragged ? (len < measureEm * .35 ? 40 : 0) : slack ** 2);
      if (cost < best[j]) { best[j] = cost; from[j] = i; }
    }
  }
  const lines = []; for (let j = words.length; j > 0; j = from[j]) lines.unshift([from[j], j]);
  return lines.map(([a, b]) => ({ words: words.slice(a, b), first: a, width: w.slice(a, b).reduce((s, x) => s + x, 0), sp }));
}

// The full sentence as a justified paragraph centred on the origin, in em, y up.
// Returned in the same order as the spiral's glyphs so each letter knows its seat.
function setPage(type, measureEm, leading) {
  const words = SENTENCE.split(' '), lines = breakLines(type, words, measureEm, false), seats = new Array(SENTENCE.length);
  let index = 0; const top = (lines.length - 1) * leading / 2;
  lines.forEach((ln, k) => {
    const last = k === lines.length - 1, gaps = ln.words.length - 1;
    const space = last || !gaps ? ln.sp : (measureEm - ln.width) / gaps; let x = -measureEm / 2;
    ln.words.forEach((word, wi) => {
      const m = type.measure(word);
      for (let i = 0; i < word.length; i++) seats[index++] = { x: x + m[i] + type.width(word[i]) / 2, y: top - k * leading, line: k };
      x += m[word.length] + (wi < gaps ? space : 0);
      if (index < SENTENCE.length) seats[index++] = { x, y: top - k * leading, line: k };
    });
  });
  return { seats, lines: lines.length, height: lines.length * leading };
}
