// Finds words. Everything found is printed in red until something else is looked for.
import { min, max, floor } from './gl.js';

export class Find {
  constructor(book, loose) { Object.assign(this, { book, loose, hits: [], at: -1 }); this.dots = new Uint8Array(1024 * 512); this.was = []; }
  /** The whole book in lower case, with the place in the book of every character. Built the first time somebody looks for something. */
  index() {
    const B = this.book, body = B.body, n = body.length, place = new Uint32Array(n * 2), out = []; let k = 0;
    for (let i = 0; i < n; i++) { const g = body[i]; let s = g >= 8 ? B.string[g] : g === 5 || g === 6 || g === 4 ? '' : ' '; if (g >= 8 && body[i + 1] === 5) s = ''; for (const c of s) { place[k++] = i; out.push(c); } }
    this.edge = k; for (let i = 0; i < B.drainGlyphs.length; i++) for (const c of B.string[B.drainGlyphs[i]] || ' ') { place[k++] = i; out.push(c); }
    const plain = c => c === '’' || c === '‘' ? "'" : c === '“' || c === '”' ? '"' : c; this.hay = out.map(c => { const l = plain(c).toLowerCase(); return l.length === 1 ? l : c; }).join(''); this.place = place;
  }
  lineOf(i) { const s = this.book.start; let a = 0, b = this.book.lines; while (a < b - 1) { const m = (a + b) >> 1; if (s[m] <= i) a = m; else b = m; } return a; }
  /** The line on which a passage begins. */
  passage(text) { if (!this.hay) this.index(); return this.lineOf(this.place[max(0, this.hay.indexOf(text.toLowerCase()))]); }
  /** Looks for words that begin like this. Returns how many there are. */
  look(text) {
    const B = this.book; if (!this.hay) this.index(); for (const c of this.was) B.marks[c] = 0; for (const [c, v] of this.kept || []) B.marks[c] = v; this.was = []; this.kept = []; this.dots.fill(0); this.hits = []; this.at = -1; const want = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim(), wet = new Set();
    if (!want) { this.loose.redden(wet); return 0; }
    const word = c => c && /[a-z0-9æœéèâ]/.test(c), lines = new Map(); let from = 0, i;
    while ((i = this.hay.indexOf(want, from)) >= 0) {
      from = i + want.length; if (word(want[0]) && word(this.hay[i - 1])) continue;
      if (i >= this.edge) { for (let j = i; j < from; j++) wet.add(this.place[j]); this.hits.push({ wet: this.place[i] }); continue; }
      const a = this.place[i], z = this.place[from - 1], line = this.lineOf(a), hit = { line, a }; this.hits.push(hit); for (let l = line; l < B.lines && B.start[l] <= z; l++) { if (!lines.has(l)) lines.set(l, []); lines.get(l).push([a, z, hit]); }
    }
    for (const [line, spans] of lines) {
      const [col, row] = B.slot(line); B.spell(line, (g, x, i) => { for (const [a, z, hit] of spans) if (i >= a && i <= z) {
        if (i === a) { hit.x = col * B.pitch + x; hit.y = row * B.lead + B.base; } B.cover(line, g, x, (c, off) => { if (B.marks[c] === 1) this.kept.push([c, 1]); this.was.push(c); B.marks[c] = 2; });
        const u = floor((col * B.pitch + x + .2) / B.wide * 1024), v = floor((row + .5) / B.rows * 512); for (let q = max(0, v - 1); q <= min(511, v + 1); q++) this.dots[q * 1024 + u] = max(this.dots[q * 1024 + u], q === v ? 255 : 150); } });
    }
    this.loose.redden(wet); return this.hits.length;
  }
  /** Where the next one is. The first is the one closest to where the reader is looking. */
  next(x, y, step = 1) {
    const h = this.hits; if (!h.length) return null; for (const q of h) if (q.wet !== undefined) [q.x, q.y] = this.loose.where(q.wet);
    if (this.at < 0) { let best = 1e9; h.forEach((q, i) => { const d = Math.hypot(q.x - x, q.y - y); if (d < best) { best = d; this.at = i; } }); } else this.at = (this.at + step + h.length) % h.length; return h[this.at];
  }
}
