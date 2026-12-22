'use strict';
// The stenographer: turns lines into strokes, prints the strokes on the tape, and types the line up a word at a time.

const KEYS23 = '#STKPWHRAO*EUFRPBLGTSDZ', TCOL = 23, TROW = 128, TW = 6, TH = 9;
function strokeCols(o) { // 'TPEUPBLGT' -> which of the 23 columns are down
  const on = new Array(TCOL).fill(false); let k = 0;
  for (const ch of o) { if (ch === '-') { k = Math.max(k, 13); continue; } const j = KEYS23.indexOf(ch, k); if (j < 0) continue; on[j] = true; k = j + 1; } return on;
}
const Reporter = {
  q: [], cur: null, line: 0, next: 0, row: 0, dirty: true,
  init() {
    this.el = document.getElementById('record'); this.strip = document.getElementById('tape'); this.sx = this.strip.getContext('2d');
    const c = this.cv = document.createElement('canvas'); c.width = TCOL * TW + 14; c.height = TROW * TH; this.g = c.getContext('2d'); this.g.fillStyle = '#fff'; this.g.fillRect(0, 0, c.width, c.height);
    const r = rng(9), all = Object.values(OUTLINES); for (let k = 0; k < TROW; k++) this.print(r.pick(r.pick(all).split('/')), true);
  },
  print(o, quiet) {
    const g = this.g, y = this.row * TH; g.fillStyle = '#fff'; g.fillRect(0, y, this.cv.width, TH * 3); g.fillStyle = '#000'; g.font = 'bold 9px "Courier Prime", monospace'; g.textBaseline = 'top'; g.textAlign = 'center';
    strokeCols(o).forEach((v, i) => { if (v) g.fillText(KEYS23[i], 7 + (i + .5) * TW, y + 1); }); this.row = (this.row + 1) % TROW; this.dirty = true; if (!quiet) Sound.play('key', .16 + Math.random() * .05, .9 + Math.random() * .25, -.5, .08);
  },
  say(text, urgent) { if (!text) return; if (urgent) { this.q.length = 0; if (this.cur && this.cur.i < this.cur.words.length) this.finish(); } else if (this.q.length > 1) return; this.q.push(text); if (urgent) this.next = 0; },
  finish() { while (this.cur.i < this.cur.words.length) this.word(); },
  word() { const c = this.cur, w = c.words[c.i++]; c.span.textContent += (c.i > 1 ? ' ' : '') + w; },
  strokes(w) { const out = []; if (/^Q\.$/.test(w)) return ['STKPWHR']; if (/^A\.$/.test(w)) return ['-FRPBLGTS']; if (w[0] === '(') out.push('PREPB'); for (const p of w.toLowerCase().split(/[^a-z]+/)) if (OUTLINES[p]) out.push(...OUTLINES[p].split('/')); if (/,$/.test(w)) out.push('-RBGS'); if (/[.]\)?$/.test(w)) out.push('-FPLT'); if (/\?$/.test(w)) out.push('STPH-'); return out; },
  update(t) { // t in real seconds
    if (this.dirty) { this.show(); this.dirty = false; if (GB.R && !document.hidden) GB.R.setTape(this.cv); }
    if (t < this.next) return;
    if (!this.cur || this.cur.i >= this.cur.words.length) {
      if (this.cur && !this.cur.end) { this.cur.end = t; }
      if (!this.q.length) { if (this.cur && t - this.cur.end > 9) { this.el.replaceChildren(); this.cur = null; } return; }
      if (this.cur && t - this.cur.end < 1.1) return;
      const text = this.q.shift(), d = document.createElement('div'), n = document.createElement('i'), s = document.createElement('span'); this.line = this.line % 25 + 1; n.textContent = this.line; d.append(n, s); this.el.append(d); while (this.el.children.length > 2) this.el.firstChild.remove(); [...this.el.children].forEach((e, i, a) => e.classList.toggle('old', i < a.length - 1));
      this.cur = { words: text.replace(/(\)) (A\.)/, '$1 $2').split(' '), i: 0, span: s, st: [] };
    }
    const c = this.cur; if (!c.st.length) { c.st = this.strokes(c.words[c.i]); }
    if (c.st.length) this.print(c.st.shift()); if (!c.st.length) { this.word(); this.next = t + .13 + (/[.?,]\)?$/.test(c.words[c.i - 1]) ? .28 : 0) + Math.random() * .07; } else this.next = t + .09 + Math.random() * .05;
  },
  show() { // the end of the tape, hanging out of the machine
    const g = this.sx, W = this.strip.width, H = this.strip.height, w = this.cv.width, n = Math.floor(H / (TH * 2)); g.clearRect(0, 0, W, H); g.fillStyle = '#efe7d2'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'multiply'; g.imageSmoothingEnabled = true;
    for (let k = 0; k < n; k++) { const r = (this.row - 1 - k + TROW * 2) % TROW; g.drawImage(this.cv, 0, r * TH, w, TH, 6, H - (k + 1.6) * TH * 2, W - 12, TH * 2); } g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(120,40,30,.25)'; g.fillRect(W * .5, 0, 1, H);
  },
};
