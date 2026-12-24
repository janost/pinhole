// Letters that are not in the columns: the title, the notes in the margins, the eddy at the end, and letters thrown off the sheet.
import { TAU, PI, max, min, abs, floor, sqrt, sin, cos, hypot, clamp, mix } from './gl.js';
import { GONE_VS, GONE_FS, LOOSE_VS, LOOSE_FS } from './shaders.js';
const MOST = 9000, CELLS = 40000;

export class Loose {
  constructor(G, book) {
    const gl = G.gl; Object.assign(this, { G, book, until: 0, next: 0, nextCell: 0, full: 0, fullCells: 0 }); this.P = G.program('loose', LOOSE_VS, LOOSE_FS); this.Q = G.program('gone', GONE_VS, GONE_FS);
    this.byChar = [{}, {}, {}]; book.glyphs.forEach((g, i) => { const m = this.byChar[min(2, g[12])]; if (g[12] < 3 && !(g[0] in m)) m[g[0]] = i + 8; });
    this.fixed = this.buffer(this.margins(), 'STATIC_DRAW'); this.eddy = this.buffer(this.spiral(), 'STATIC_DRAW'); this.thrown = this.buffer(new Float32Array(MOST * 12), 'DYNAMIC_DRAW'); this.thrown.n = 0;
    this.cells = { vao: gl.createVertexArray(), vb: gl.createBuffer() }; gl.bindVertexArray(this.cells.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.cells.vb); gl.bufferData(gl.ARRAY_BUFFER, CELLS * 16, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    this.gone = G.target(book.cw, book.ch, ['RG8'], { near: true }); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  }
  buffer(data, use) {
    const gl = this.G.gl, vao = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, data, gl[use]);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return { vao, vb, n: data.length / 12 };
  }
  /** Sets a line of display type. align: 0 left, .5 centred, 1 right. style: 0 roman, 1 italic, 2 small capitals. */
  line(out, text, x, y, size, { align = 0, red = 0, style = 0, track = 0 } = {}) {
    const B = this.book, ids = [...text].map(c => c === ' ' ? 0 : this.byChar[style][style === 2 ? c.toLowerCase() : c] ?? this.byChar[0][c] ?? 0); let w = 0; const each = f => ids.forEach((g, i) => { f(g, w); w += g ? B.adv[g] + (B.pairs[g * 256 + (ids[i + 1] || 0)] || 0) / 1240 + track : .25 + track; });
    each(() => {}); const from = x - w * size * align; w = 0; each((g, at) => { if (g) out.push(from + at * size, y, size, 0, g, red, 0, 0, 0, 0, 0, 0); }); return w * size;
  }
  margins() {
    const o = [], B = this.book, mid = B.wide / 2, n = x => x.toLocaleString('en-US');
    this.line(o, 'MOBY-DICK; or, THE WHALE.', mid, -17, min(36, B.wide / 17), { align: .5 });
    const notes = [`All ${B.heads.filter(h => /^Chapter/.test(h.title)).length} chapters, ${n(B.total)} words, set on one sheet.`, 'The land is where the ship is still in harbour. Then it sails.', 'The sea is as rough, and as dark, as the words printed on it.', 'The whale is not printed.'], wide = B.wide > B.high, size = wide ? 11.5 : B.wide / 29; if (wide) notes.unshift(notes.shift() + ' ' + notes.shift());
    notes.forEach((t, i) => this.line(o, t, 0, B.high + size * (2.1 + i * 1.36), size, i === notes.length - 1 ? { style: 1, red: 1 } : {})); this.foot = B.high + size * (2.6 + notes.length * 1.36);
    return new Float32Array(o);
  }
  /** The epilogue, set in a spiral that gets smaller towards the middle. */
  spiral() {
    const B = this.book, o = [], R = B.pool * B.lead * .5 - 2, x = B.wide - R - 1, y = B.high - R; this.pool = [x, y, R]; const ids = B.drainGlyphs, need = ids.reduce((s, g, i) => s + (g ? B.adv[g] : .26), 0);
    // Letters are as large as their distance from the middle allows, plus a little. Find the size at which the last word just reaches the middle.
    const walk = (k, put) => { let r = R, a = -2.2; for (let i = 0; i < ids.length; i++) { const size = k * (.3 + r / R), g = ids[i], w = (g ? B.adv[g] + B.pairs[g * 256 + (ids[i + 1] || 0)] / 1240 : .26) * size; if (put && g) put(g, r, a + w * .5 / r, size, w, i); a += w / r; r -= w / r / TAU * size * 1.26; if (r < .55) return i; } return ids.length + r; };
    let lo = .2, hi = 9; for (let i = 0; i < 40; i++) { const k = (lo + hi) / 2; if (walk(k) < ids.length) hi = k; else lo = k; }
    this.order = []; walk(lo, (g, r, a, size, w, i) => { this.order[i] = o.length / 12; const t = a + PI / 2, cx = x + cos(a) * r, cy = y + sin(a) * r; o.push(cx - cos(t) * w / 2, cy - sin(t) * w / 2, size, t, g, 0, 0, -1, 0, 0, 0, 0); }); return this.spiralData = new Float32Array(o);
  }
  /** Where a letter of the epilogue is by now, and which of them are red. */
  where(i) { const k = this.order[i] ?? this.order.findLast?.(v => v !== undefined) ?? 0, d = this.spiralData, [x, y] = this.pool, a = -this.now * .11, dx = d[k * 12] - x, dy = d[k * 12 + 1] - y; return [x + Math.cos(a) * dx - Math.sin(a) * dy, y + Math.sin(a) * dx + Math.cos(a) * dy]; }
  redden(which) { const gl = this.G.gl, d = this.spiralData; this.order.forEach((k, i) => { d[k * 12 + 5] = which.has(i) ? 1 : 0; }); gl.bindBuffer(gl.ARRAY_BUFFER, this.eddy.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); }
  /** Throws up some of the letters printed around a place. `path` says where a letter goes: [when, how long, away x, away y, height, tumble], or nothing if it stays. */
  throw(x, y, r, path) {
    const B = this.book, out = [], cells = [];
    for (let col = max(0, floor((x - r) / B.pitch)); col <= min(B.cols - 1, floor((x + r) / B.pitch)); col++) for (let row = max(0, floor((y - r) / B.lead)); row <= min(B.rows - 1, floor((y + r) / B.lead)); row++) {
      if (col >= B.cols - B.short && row >= B.rows - B.pool || out.length > MOST * 6) continue; const line = B.lineAt(col, row), py = row * B.lead + B.base; if (line >= B.lines) continue;
      B.spell(line, (g, at) => { const px = col * B.pitch + at, dx = px - x, dy = py - y; if (dx * dx + dy * dy > r * r) return; const p = path(dx, dy); if (!p) return; const [t, d, ax, ay, h, spin] = p; out.push(px, py, 1, 0, g, 0, t, d, ax, ay, h, spin); this.until = max(this.until, t + d); B.cover(line, g, at, (c, off) => { const i = c * 4, first = B.cells[i] === g && B.cells[i + 1] === off + 200; if (first || B.cells[i + 2] === g) cells.push(c, first ? 0 : 1, t, t + d); }); });
    }
    this.write(this.thrown.vb, out, 12, MOST, 'next', 'full'); this.write(this.cells.vb, cells, 4, CELLS, 'nextCell', 'fullCells'); this.thrown.n = this.full;
  }
  write(vb, data, stride, most, next, full) {
    const gl = this.G.gl; let n = min(data.length / stride, most); if (!n) return; if (this[next] + n > most) this[next] = 0; gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferSubData(gl.ARRAY_BUFFER, this[next] * stride * 4, new Float32Array(data.slice(0, n * stride))); this[next] += n; this[full] = max(this[full], this[next]);
  }
  /** Notes which letters are in the air. */
  mark(now) {
    this.now = now; const G = this.G, gl = G.gl; if (now > this.until + .2) { if (this.dirty) { G.onto(this.gone); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this.dirty = false; } return; }
    this.dirty = true; G.onto(this.gone); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); G.use(this.Q, { size: [this.gone.w, this.gone.h], now }); gl.bindVertexArray(this.cells.vao); gl.drawArrays(gl.POINTS, 0, this.fullCells); gl.disable(gl.BLEND);
  }
  draw(now, near, U) {
    const G = this.G, gl = G.gl, go = (m, n) => { gl.uniform1i(this.P.u.parts.l, n); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, n * n * 6, m.n); };
    G.use(this.P, U, { now, eddy: [this.pool[0], this.pool[1], this.pool[2], .11] }); go(this.fixed, 2); if (near) go(this.eddy, near); if (now < this.until && this.thrown.n) go(this.thrown, 1);
  }
}
