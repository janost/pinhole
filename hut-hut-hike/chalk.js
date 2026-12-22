'use strict';
// The coach's yellow marker, drawn straight over the old master. All lettering is single strokes.
const GLYPHS = {
  A: [[0, 1, .45, 0, .95, 1], [.18, .62, .78, .6]], C: [[.9, .16, .6, 0, .2, .12, .03, .5, .18, .88, .55, 1, .92, .82]], E: [[.88, .02, .08, .04, .06, .98, .92, .96], [.08, .5, .7, .47]], H: [[.08, 0, .05, 1], [.92, 0, .9, 1], [.06, .52, .92, .47]],
  I: [[.5, 0, .48, 1]], J: [[.75, 0, .74, .76, .52, 1, .2, .95, .08, .72]], K: [[.1, 0, .08, 1], [.9, .02, .12, .55, .95, 1]], L: [[.12, 0, .08, .97, .85, .95]], M: [[.02, 1, .12, 0, .5, .62, .88, 0, .98, 1]], N: [[.06, 1, .1, 0, .88, .98, .92, 0]],
  O: [[.55, 0, .18, .1, .02, .5, .2, .92, .55, 1, .88, .82, .97, .45, .82, .1, .5, .01]], P: [[.1, 1, .12, 0, .6, .02, .9, .22, .76, .5, .13, .55]], R: [[.1, 1, .12, 0, .62, .02, .88, .22, .72, .48, .14, .52, .9, 1]], S: [[.88, .12, .5, 0, .14, .18, .28, .42, .72, .56, .88, .8, .5, 1, .08, .86]],
  T: [[.02, .04, .98, 0], [.5, .02, .48, 1]], U: [[.08, 0, .1, .7, .4, 1, .72, .9, .9, .6, .92, 0]], W: [[0, 0, .24, 1, .5, .35, .76, 1, 1, 0]], '!': [[.5, 0, .45, .68], [.44, .95, .47, 1]],
};
class Chalk {
  constructor(cv) { this.cv = cv; this.c = cv.getContext('2d'); this.marks = []; this.t = 0; this.r = rngFrom(99); this.os = []; this.dirty = false; }
  // Smooth a rough polyline and give it a hand's wobble.
  path(p, o = {}) {
    const { w = 6, at = 0, dur = .16, wob = 1, curve = true } = o, pts = []; const n = p.length / 2;
    for (let i = 0; i < n - 1; i++) {
      const g = j => { j = clamp(j, 0, n - 1); return [p[j * 2], p[j * 2 + 1]]; }, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), L = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.max(2, Math.ceil(L / 3));
      for (let s = 0; s < k; s++) { const t = s / k, h = (x, y, z, q) => curve ? .5 * (2 * y + (z - x) * t + (2 * x - 5 * y + 4 * z - q) * t * t + (3 * y - x - 3 * z + q) * t * t * t) : mix(y, z, t); pts.push(h(a[0], b[0], c[0], d[0]), h(a[1], b[1], c[1], d[1])); }
    }
    pts.push(p[n * 2 - 2], p[n * 2 - 1]); const f = this.r() * 9, m = pts.length / 2;
    for (let i = 0; i < m; i++) { pts[i * 2] += Math.sin(i * .13 + f) * wob; pts[i * 2 + 1] += Math.cos(i * .11 + f) * wob; }
    this.marks.push({ pts, w, t0: this.t + at, dur, end: 1e9 });
  }
  text(str, x, y, size, o = {}) {
    let cx = x, at = o.at || 0; const w = o.w || size * .1, sk = o.skew || 0; let i = 0;
    for (const ch of str) { const g = GLYPHS[ch]; if (!g) { cx += size * .42; continue; } const gw = size * (ch === 'I' || ch === '!' ? .34 : ch === 'M' || ch === 'W' ? .86 : .66), j = this.r.range(-.05, .05) * size; for (const s of g) { const p = []; for (let k = 0; k < s.length; k += 2) { const u = s[k] * gw, v = s[k + 1] * size; p.push(cx + u - v * .12, y + j + v + (cx + u - x) * sk); } this.path(p, { w, at, dur: o.dur || .07, wob: size * .012, curve: 'COSUJPR'.includes(ch) }); at += (o.dur || .07) * .8; } cx += gw + size * .17; i++; }
    return at;
  }
  width(str, size) { let w = 0; for (const ch of str) w += GLYPHS[ch] ? size * ((ch === 'I' || ch === '!' ? .34 : ch === 'M' || ch === 'W' ? .86 : .66) + .17) : size * .42; return w; }
  hut(n, os, rect) {
    const [cx, cy, hw, hh] = rect, s = Math.min(hw * .19, hh * .3), x0 = cx - hw * .9;
    if (n === 1) {
      this.marks = []; this.os = os; os.forEach((o, i) => { const p = [], a0 = -1.9 + this.r.range(-.4, .4), e = this.r.range(.9, 1.1); for (let k = 0; k <= 15; k++) { const a = a0 + k / 13 * TAU, q = 1 + k * .012; p.push(o.x + Math.cos(a) * o.r * q * e, o.y + Math.sin(a) * o.r * q / e); } this.path(p, { w: clamp(o.r * .1, 3, 7), at: .06 + i * .045, dur: .16 }); });
      this.text('HUT', x0, cy - hh * .8, s, { skew: -.05 });
    } else {
      this.os.forEach((o, i) => { const side = Math.sign(o.x - cx) || 1, ex = clamp(cx + (o.x - cx) * 1.55 + side * hw * .12, 20, innerWidth - 20), ey = Math.min(innerHeight - 14, cy + hh * this.r.range(1.02, 1.24)), y0 = o.y + o.r * 1.02, mx = mix(o.x, ex, .25) - side * hw * .05, my = mix(y0, ey, .55), w = clamp(o.r * .1, 3, 7), at = .05 + i * .035; if (ey - y0 < 30) return; this.path([o.x, y0, mx, my, ex, ey], { w, at, dur: .2 }); const a = Math.atan2(ey - my, ex - mx), h = clamp(o.r * .5, 12, 30); this.path([ex + Math.cos(a + 2.5) * h, ey + Math.sin(a + 2.5) * h, ex, ey, ex + Math.cos(a - 2.5) * h, ey + Math.sin(a - 2.5) * h], { w, at: at + .2, dur: .07, curve: false }); });
      this.text('HUT', x0 + s * 2.95, cy - hh * .86, s * 1.18, { skew: -.04 });
    }
  }
  hike(rect) { this.wipe(0, .25); const [cx, cy, hw, hh] = rect, s = Math.min(hw * .6, hh * .95), w = this.width('HIKE!', s); this.text('HIKE!', cx - w * .47, cy - s * .62, s, { w: s * .085, dur: .055, skew: -.06 }); this.wipe(1.05, .8); }
  hint(lines) { this.marks = []; const s = clamp(innerWidth * .026, 17, 34); let at = 0; lines.forEach((l, i) => { at = this.text(l, innerWidth / 2 - this.width(l, s) / 2, innerHeight - s * (1.75 * (lines.length - i)) - 12, s, { at, w: s * .13, dur: .035 }); }); this.wipe(4.6, .5); }
  wipe(delay = 0, spread = .3) { for (const m of this.marks) m.end = Math.min(m.end, this.t + delay + this.r() * spread * .5); }
  draw(t) {
    this.t = t; const c = this.c, cv = this.cv; this.marks = this.marks.filter(m => t < m.end + .3); if (!this.marks.length) { if (this.dirty) { c.clearRect(0, 0, cv.width, cv.height); this.dirty = false; } return; }
    const d = Math.min(devicePixelRatio || 1, 2), W = Math.round(innerWidth * d), H = Math.round(innerHeight * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } this.dirty = true; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.setTransform(d, 0, 0, d, 0, 0);
    c.lineCap = c.lineJoin = 'round';
    for (const m of this.marks) {
      const u = clamp((t - m.t0) / m.dur, 0, 1), e = clamp((t - m.end) / .28, 0, 1), n = m.pts.length / 2, i0 = Math.floor((n - 1) * e), i1 = Math.floor((n - 1) * u); if (u <= 0 || i1 <= i0) continue;
      for (const [col, k, o] of [['rgba(30,6,0,.28)', 1.1, 1.6], ['#ffdb1c', 1, 0]]) { c.strokeStyle = col; c.lineWidth = m.w * k; c.beginPath(); c.moveTo(m.pts[i0 * 2] + o, m.pts[i0 * 2 + 1] + o); for (let i = i0 + 1; i <= i1; i++) c.lineTo(m.pts[i * 2] + o, m.pts[i * 2 + 1] + o); c.stroke(); }
    }
  }
}
