// Drawing with regions: splines, limbs, circles and lettering, placed on the dome with heads to the middle and feet to the rim.
import { resample } from './lay.mjs';
import { TAU, arc } from '../letters.js';
export * from '../letters.js';
export const { sin, cos, PI, hypot, atan2, abs, min, max } = Math;

export const oval = (x, y, rx, ry = rx, rot = 0, n = 48) => arc(0, 0, rx, ry, 0, 360, n).slice(0, -1).map(([u, v]) => [x + u * cos(rot) - v * sin(rot), y + u * sin(rot) + v * cos(rot)]);
export const petal = (x, y, a, l, w, belly = .5) => { const p = []; for (let s of [1, -1]) for (let i = 0; i <= 16; i++) { const t = s > 0 ? i / 16 : 1 - i / 16, h = w / 2 * sin(PI * t ** (Math.log(.5) / Math.log(belly))) ** .85 * s; p.push([x + cos(a) * l * t - sin(a) * h, y + sin(a) * l * t + cos(a) * h]); } return p; };
export const rot = (p, a, x = 0, y = 0) => p.map(q => [x + (q[0] - x) * cos(a) - (q[1] - y) * sin(a), y + (q[0] - x) * sin(a) + (q[1] - y) * cos(a), q[2]]);
export const scale = (p, k, l = k) => p.map(q => [q[0] * k, q[1] * l, q[2] && q[2] * abs(k)]);

const wrap = a => a - TAU * Math.round(a / TAU);
// A place on the dome: u runs along the ring, v towards the middle.
export class Fig {
  constructor(slab, deg, r0, { rm = r0 - 14, k = 1, flip = false, lean = 0 } = {}) {
    const a0 = deg * PI / 180, f = flip ? -k : k, cl = cos(lean), sl = sin(lean);
    this.slab = slab; this.skin = new Set(); this.drawn = new Set(); // regions that make up its body; other strokes
    this.map = (u, v) => { const U = (u * cl - v * sl) * f, V = (u * sl + v * cl) * k, r = r0 - V, a = a0 + U / rm; return [r * cos(a), r * sin(a)]; };
    this.inv = (x, y) => { const V = (r0 - hypot(x, y)) / k, U = wrap(atan2(y, x) - a0) * rm / f; return [U * cl + V * sl, V * cl - U * sl]; };
  }
  many(p) { return resample([...p, p[0]], 1).slice(0, -1).map(q => this.map(q[0], q[1])); }
  fill(style, ...polys) { const id = this.slab.region(Array.isArray(style) ? { ramp: style } : style); for (const p of polys) this.slab.paint(id, this.many(p)); this.skin.add(id); return this; }
  on(style, ...polys) { const id = this.slab.region(Array.isArray(style) ? { ramp: style } : style); for (const p of polys) this.slab.paint(id, this.many(p), this.skin); this.skin.add(id); return this; } // only where this figure already is
  stripe(col, pts, size = 1) { this.skin.add(this.slab.line(resample(pts, .5).map(q => this.map(q[0], q[1])), { ramp: [].concat(col), size }, this.skin)); return this; }
  line(col, pts, size = 1) { this.drawn.add(this.slab.line(resample(pts, .5).map(q => this.map(q[0], q[1])), { ramp: [].concat(col), size })); return this; }
  dot(col, x, y, size = 1) { const p = this.map(x, y); this.slab.dot(p[0], p[1], col, size); return this; }
  turned(col, x, y, size, a) { const p = this.map(x, y), q = this.map(x + cos(a), y + sin(a)); this.slab.dot(p[0], p[1], col, size, atan2(q[1] - p[1], q[0] - p[0])); return this; }
  // Swing: f(u, v) gives [du, dv, phase] or nothing. rate is in whole beats.
  move(rate, f) { this.slab.moves.push({ rate, f, map: this.map, inv: this.inv, owns: id => this.skin.has(id) || this.drawn.has(id) }); return this; }
}
// Straight coordinates, for things in the middle.
export class Flat extends Fig {
  constructor(slab, x0 = 0, y0 = 0, k = 1, a = 0) { super(slab, 0, 1); const c = cos(a) * k, s = sin(a) * k; this.map = (u, v) => [x0 + u * c - v * s, y0 + u * s + v * c]; this.inv = (x, y) => [((x - x0) * c + (y - y0) * s) / k / k, ((y - y0) * c - (x - x0) * s) / k / k]; }
}
export const disc = (slab, r, style) => { const id = slab.region(style); slab.paint(id, oval(0, 0, r, r, 0, 720)); return id; };

