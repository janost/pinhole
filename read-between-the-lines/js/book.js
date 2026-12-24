// The book: a million letters in reading order, already broken into lines. This works out where on the sheet each one sits.
import { min, max, floor, ceil, round, sqrt, clamp } from './gl.js';

// The shader finds a letter by looking up the cell under a pixel. A cell is narrower than any letter, so two letters at most print in it.
// Letters sit on a grid of 1/128 em, so that a cell can say in one byte where a letter starts.
export const UNIT = 128, CELL = 25, LEFT = 2, ACROSS = 25, FAR = 200;
const NL = 1, RAGGED = 2, CENTRE = 3, IND = 4, HYPH = 5, RED = 6;

const POOL = 60, MAP = 200;   // ems across the eddy, and points across the weather map

/** Fetches the book and arranges it for a screen this many times as wide as it is high. */
export async function open(aspect) {
  const res = await fetch('book.bin.gz'); if (!res.ok) throw new Error('no book');
  const raw = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(raw), a = n.getUint32(0, true), b = n.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 8, a))), body = new Uint8Array(raw, 8 + a, b), drain = new Uint8Array(raw, 8 + a + b, head.drain), said = new Uint8Array(raw, 8 + a + b + head.drain);
  return new Book(head, body, drain, said, aspect);
}

export class Book {
  constructor(head, body, drain, said, aspect = 2) {
    Object.assign(this, head); this.body = body; this.drainGlyphs = drain; this.said = said; this.pitch = this.measure + this.gutter; this.base = .9;
    // As many columns as suit the screen. The last ones stop short, to leave a pool at the foot of the sheet for the eddy.
    this.cols = clamp(round(sqrt(clamp(aspect * .86, .5, 1.75) * this.lines * this.lead / this.pitch)), 16, 40); this.short = ceil((POOL + 4) / this.pitch); this.pool = ceil(POOL / this.lead); this.rows = ceil((this.lines + this.short * this.pool) / this.cols);
    this.wide = this.cols * this.pitch - this.gutter; this.high = this.rows * this.lead;
    // g: [text, advance, atlas x, y, w, h, box left, box top, ink left, ink right, ink area light, black]
    const g = this.glyphs, N = g.length + 8; this.adv = new Float32Array(N); this.ink = new Float32Array(N); this.x0 = new Float32Array(N); this.x1 = new Float32Array(N); this.string = Array(N).fill(''); this.string[0] = ' ';
    this.metrics = new Float32Array(256 * 2 * 4);
    g.forEach((v, i) => { i += 8; this.string[i] = v[0]; this.adv[i] = v[1]; this.x0[i] = v[8]; this.x1[i] = v[9]; this.ink[i] = (v[10] * .8 + v[11] * .2); this.metrics.set([v[2], v[3], v[4], v[5]], i * 4); this.metrics.set([v[6], v[7], v[10], v[11]], (256 + i) * 4); });
    this.pairs = new Int16Array(256 * 256); for (const [a, b, k] of this.kern) this.pairs[a * 256 + b] = k;
    this.per = ceil(this.measure * UNIT / CELL) + 2 * LEFT; this.cw = ACROSS * this.per; this.ch = ceil(this.rows * this.cols / ACROSS);
    this.cells = new Uint8Array(this.cw * this.ch * 4); this.marks = new Uint8Array(this.cw * this.ch);
    this.gw = 4096; this.gh = this.rows; this.grey = new Uint8Array(this.gw * this.gh * 2);
    this.start = new Uint32Array(this.lines + 1); this.heads = []; let l = 0; for (let i = 0; i < body.length; i++) { if (body[i] === RED && body[i - 1] !== CENTRE) this.heads.push({ line: l }); if (body[i] < 6 && body[i] && body[i] !== IND) this.start[++l] = i + 1; }
    for (const h of this.heads) { let s = '', i = this.start[h.line]; do s += this.words(h.line++); while (body[this.start[h.line]] === RED && (s += ' ')); h.title = s.replace(/^chapter/, 'Chapter').trim(); }
    this.done = 0;
  }
  words(line) { let s = ''; for (let i = this.start[line]; i < this.start[line + 1]; i++) s += this.string[this.body[i]] || (this.body[i] ? '' : ' '); return s; }
  /** Column and row of a line, and the other way round. */
  slot(line) { const c = this.cols - this.short, full = this.rows * c; if (line < full) return [floor(line / this.rows), line % this.rows]; const h = this.rows - this.pool; line -= full; return [c + floor(line / h), line % h]; }
  lineAt(col, row) { const c = this.cols - this.short; return col < c ? col * this.rows + row : c * this.rows + (col - c) * (this.rows - this.pool) + min(row, this.rows - this.pool - 1); }
  /** Takes the weather from the words: how much more often than usual the words around a place speak of storms than of calm, and of night than of day. */
  forecast() {
    const W = MAP, H = round(W * this.high / this.wide), n = W * H, at = this.said, sum = Array.from({ length: 5 }, () => new Float32Array(n));
    for (let l = 0; l < this.lines; l++) { const [c, r] = this.slot(l), y = min(H - 1, floor((r + .5) / this.rows * H)), a = floor(c * this.pitch / this.wide * W), b = max(a + 1, floor((c * this.pitch + this.measure) / this.wide * W)); for (let k = 0; k < 5; k++) { const v = at[l * 5 + k] / (b - a); if (v) for (let x = a; x < b; x++) sum[k][y * W + min(x, W - 1)] += v; } }
    const blur = (f, r) => { let a = f; for (let pass = 0; pass < 3; pass++) for (const [step, len, rows] of [[1, W, H], [W, H, W]]) { const o = new Float32Array(n); for (let j = 0; j < rows; j++) { const o0 = step === 1 ? j * W : j; let s = 0; for (let i = -r; i <= r; i++) s += a[o0 + clamp(i, 0, len - 1) * step]; for (let i = 0; i < len; i++) { o[o0 + i * step] = s / (2 * r + 1); s += a[o0 + min(len - 1, i + r + 1) * step] - a[o0 + max(0, i - r) * step]; } } a = o; } return a; };
    const level = f => { let m = 0, v = 0; for (const x of f) m += x / n; for (const x of f) v += (x - m) ** 2 / n; v = sqrt(v) || 1; return f.map(x => (x - m) / v); }, em = W / this.wide;
    const field = (up, down, ems, lean) => { const r = max(1, round(ems * em)), all = blur(sum[4], r), a = level(blur(sum[up], r).map((v, i) => v / (all[i] + .02))), b = level(blur(sum[down], r).map((v, i) => v / (all[i] + .02))); return level(a.map((v, i) => v - lean * b[i])); };
    const storm = field(0, 1, 18, .5), night = field(2, 3, 30, .6), out = new Uint8Array(n * 2); for (let i = 0; i < n; i++) { out[i * 2] = clamp(.45 + .3 * storm[i]) * 255; out[i * 2 + 1] = clamp(.32 + .36 * night[i]) * 255; } return { w: W, h: H, data: out };
  }
  /** Calls back with every letter of a line: glyph, where it starts in ems from the left of the column, its place in the book. */
  spell(line, each) {
    const B = this.body, a = this.start[line], z = this.start[line + 1] - 1, end = B[z], { adv, pairs } = this; let width = 0, gaps = 0, x = 0;
    for (let i = a; i < z; i++) { const g = B[i]; if (g === IND) width += this.indent; else if (!g) gaps++; else if (g >= 8) width += adv[g] + pairs[g * 256 + B[i + 1]] / 1240; }
    let space = this.space; if (end === NL || end === HYPH) space = gaps ? (this.measure - width) / gaps : 0; else if (end === CENTRE) x = (this.measure - width - gaps * space) / 2; else space = min(space, (this.measure - width) / max(1, gaps));
    for (let i = a; i < z; i++) { const g = B[i]; if (g === IND) x += this.indent; else if (!g) x += space; else if (g >= 8) { each(g, x, i); x += adv[g] + pairs[g * 256 + B[i + 1]] / 1240; } }
  }
  /** The cells a letter prints in, as places in the texture. */
  cover(line, g, x, each) {
    const [col, row] = this.slot(line), L = col * this.rows + row, at = floor(L / ACROSS) * this.cw + L % ACROSS * this.per, o = round(x * UNIT), c0 = max(0, floor((o + this.x0[g] * UNIT) / CELL) + LEFT), c1 = min(this.per - 1, floor((o + this.x1[g] * UNIT) / CELL) + LEFT);
    for (let c = c0; c <= c1; c++) each(at + c, o - (c - LEFT) * CELL, c);
  }
  /** Lays out some more lines. Returns true when the whole book is down. */
  lay(count) {
    const { cells, grey, gw, wide } = this, to = min(this.lines, this.done + count);
    for (; this.done < to; this.done++) {
      const line = this.done, [col, row] = this.slot(line), red = this.body[this.start[line]] === RED;
      this.spell(line, (g, x) => {
        this.cover(line, g, x, (c, off) => { const i = c * 4, v = min(255, max(0, off + FAR)); if (!cells[i]) { cells[i] = g; cells[i + 1] = v; } else if (!cells[i + 2]) { cells[i + 2] = g; cells[i + 3] = v; } if (red) this.marks[c] = 1; });
        const w = this.adv[g], a = (col * this.pitch + x) / wide * gw, b = a + w / wide * gw, k = this.ink[g] / (w * this.lead) * 255 * 2.2;
        for (let q = floor(a); q < b && q < gw; q++) { const part = min(b, q + 1) - max(a, q), i = (row * gw + q) * 2; grey[i] = min(255, grey[i] + k * part); if (red) grey[i + 1] = min(255, grey[i + 1] + 255 * part); }
      });
    }
    return this.done === this.lines;
  }
}
