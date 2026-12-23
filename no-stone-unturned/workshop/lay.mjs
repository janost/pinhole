// The setter. Takes a drawing made of regions and lays stones in it the way it is done by hand:
// rows that follow the outline of each figure, a few more rows around it in the ground, then the ground's own courses.
// Lengths are in stones. x to the right, y up, origin in the middle of the dome.
import { index } from './palette.mjs';

export const R = 140, Q = 10, W = (R + 2) * 2 * Q; // Q pixels to a stone
const px = v => (v + R + 2) * Q, un = p => p / Q - R - 2;

export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export class Slab {
  constructor(seed = 1) {
    this.label = new Int16Array(W * W).fill(-1); // which region owns each pixel
    this.occ = new Uint8Array(W * W);
    this.regions = []; this.dots = []; this.moves = []; this.stones = []; this.rand = rng(seed);
  }

  // style: { ramp | color(x, y, row, depth, rand), size, rows, course, gap }
  region(style) { this.regions.push({ size: 1, rows: Infinity, polys: [], x0: W, y0: W, x1: 0, y1: 0, ...style }); return this.regions.length - 1; }

  // Non-zero winding scanline fill. Stays between the radii in this.clip and, given a set of regions, only covers those.
  paint(id, poly, over) {
    const [near, far] = this.clip || [0, 999], g = this.regions[id], n = poly.length, xs = poly.map(p => px(p[0])), ys = poly.map(p => px(p[1]));
    let lo = Math.max(0, Math.ceil(Math.min(...ys) - .5)), hi = Math.min(W - 1, Math.floor(Math.max(...ys) - .5));
    for (let y = lo; y <= hi; y++) {
      const c = y + .5, hits = [];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, a = ys[i], b = ys[j];
        if ((a <= c) !== (b <= c)) hits.push([xs[i] + (c - a) / (b - a) * (xs[j] - xs[i]), b > a ? 1 : -1]);
      }
      hits.sort((p, q) => p[0] - q[0]);
      for (let i = 0, w = 0; i < hits.length - 1; i++) {
        w += hits[i][1]; if (!w) continue;
        const a = Math.max(0, Math.ceil(hits[i][0] - .5)), b = Math.min(W - 1, Math.floor(hits[i + 1][0] - .5));
        for (let x = a; x <= b; x++) { const k = y * W + x, r = Math.hypot(x - W / 2, y - W / 2) / Q; if (r <= far && r >= near && (!over || over.has(this.label[k]))) this.label[k] = id; }
        if (a <= b) { if (a < g.x0) g.x0 = a; if (b > g.x1) g.x1 = b; }
      }
    }
    if (lo < g.y0) g.y0 = lo; if (hi > g.y1) g.y1 = hi;
  }

  // Tries to set a stone. One that does not fit is trimmed from the side that is in the way, down to a sliver.
  place(x, y, ang, w, h, id, col, slack = .1) {
    const { label, occ } = this, ca = Math.cos(ang), sa = Math.sin(ang), least = w * h * .3;
    for (let go = 0; go < 6; go++) {
      const e = (Math.abs(ca) * w + Math.abs(sa) * h) / 2 * Q, f = (Math.abs(sa) * w + Math.abs(ca) * h) / 2 * Q, cx = px(x), cy = px(y);
      const x0 = Math.max(0, Math.floor(cx - e)), x1 = Math.min(W - 1, Math.ceil(cx + e)), y0 = Math.max(0, Math.floor(cy - f)), y1 = Math.min(W - 1, Math.ceil(cy + f));
      let all = 0, bad = 0; const side = [0, 0, 0, 0];
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const dx = (i + .5 - cx) / Q, dy = (j + .5 - cy) / Q, u = dx * ca + dy * sa, v = dy * ca - dx * sa;
        if (Math.abs(u) > w / 2 || Math.abs(v) > h / 2) continue;
        all++; const k = j * W + i;
        if (occ[k] || label[k] !== id) { bad++; const a = u / w, b = v / h; if (Math.abs(a) > Math.abs(b)) side[a > 0 ? 0 : 1]++; else side[b > 0 ? 2 : 3]++; }
      }
      if (!all) return false;
      if (bad <= all * slack) {
        for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
          const dx = (i + .5 - cx) / Q, dy = (j + .5 - cy) / Q;
          if (Math.abs(dx * ca + dy * sa) <= w / 2 && Math.abs(dy * ca - dx * sa) <= h / 2) occ[j * W + i] = 1;
        }
        this.stones.push({ x, y, ang, w, h, col, id }); return true;
      }
      if (bad > all * .62) return false;
      const s = side.indexOf(Math.max(...side)), cut = Math.min(.3, Math.max(.08, bad / all * .8));
      if (s < 2) { const c = w * cut, d = (s ? 1 : -1) * c / 2; x += ca * d; y += sa * d; w -= c; }
      else { const c = h * cut, d = (s === 3 ? 1 : -1) * c / 2; x += -sa * d; y += ca * d; h -= c; }
      if (w * h < least || w < .3 || h < .3) return false;
    }
    return false;
  }

  dot(x, y, col, size = 1, ang = null) { const on = this.label[Math.floor(px(y)) * W + Math.floor(px(x))], [near, far] = this.clip || [0, R], r = Math.hypot(x, y); if (r > near && r < far - size / 2) this.dots.push({ x, y, col, size, ang, on }); }

  // A single course of stones along a line.
  line(pts, style, over) {
    const size = style.size || 1, id = this.region({ ...style, course: 'line' }), L = resample(pts, .25);
    for (let i = 0; i < L.length - 1; i++) { // the footprint, so that the ground bends around it
      const [ax, ay] = L[i], [bx, by] = L[i + 1], l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l * size * .52, ny = (bx - ax) / l * size * .52, ex = (bx - ax) / l * .1, ey = (by - ay) / l * .1;
      const q = [[ax + nx - ex, ay + ny - ey], [bx + nx + ex, by + ny + ey], [bx - nx + ex, by - ny + ey], [ax - nx - ex, ay - ny - ey]];
      this.paint(id, q, over);
    }
    this.regions[id].line = pts; return id;
  }

  set() {
    const { label, occ, regions, rand } = this;
    for (const d of this.dots) { // single stones first
      const id = label[Math.floor(px(d.y)) * W + Math.floor(px(d.x))];
      if (id === d.on) this.forced(d, id); // unless something was drawn over it
    }
    for (let id = regions.length - 1; id >= 0; id--) {
      const g = regions[id]; if (g.x1 < g.x0) continue;
      const s = g.size, tone = (x, y, row, d) => index[g.color ? g.color(x, y, row, d, rand) : g.ramp[Math.min(row, g.ramp.length - 1)]];
      if (g.course === 'line') {
        const n = Math.max(1, Math.round(length(g.line) / s)), P = resample(g.line, length(g.line) / n / 2);
        for (let i = 0; i < n; i++) { const p = P[Math.min(2 * i + 1, P.length - 1)], a = P[Math.max(0, 2 * i)], b = P[Math.min(P.length - 1, 2 * i + 2)]; this.place(p[0], p[1], Math.atan2(b[1] - a[1], b[0] - a[0]), s, s, id, tone(p[0], p[1], 0, 0), .4); }
        continue;
      }
      const bx = Math.max(0, g.x0 - 2), by = Math.max(0, g.y0 - 2), w = Math.min(W, g.x1 + 3) - bx, h = Math.min(W, g.y1 + 3) - by;
      const D = depth(label, id, bx, by, w, h);
      const at = (x, y) => { const i = Math.round(px(x) - bx - .5), j = Math.round(px(y) - by - .5); return i < 0 || j < 0 || i >= w || j >= h ? 0 : D[j * w + i]; };
      const slope = (x, y) => { const e = .45 * s; return [(at(x + e, y) - at(x - e, y)) / (2 * e), (at(x, y + e) - at(x, y - e)) / (2 * e)]; };
      const rows = [];
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const d = D[j * w + i]; if (!d) continue;
        const k = Math.floor(d / s), f = d / s - k - .5; if (Math.abs(f) < .09 / s && k < g.rows) (rows[k] ||= []).push(j * w + i);
      }
      rows.forEach((row, k) => { // a row: pick a free spot at this depth and walk both ways, setting stones shoulder to shoulder
        const level = (k + .5) * s;
        for (const i0 of row) {
          const X = i0 % w, Y = (i0 - X) / w; if (occ[(Y + by) * W + X + bx]) continue;
          const sx = un(X + bx + .5), sy = un(Y + by + .5);
          for (const dir of [1, -1]) {
            let x = sx, y = sy;
            for (let n = 0; n < 4000; n++) {
              const [gx, gy] = slope(x, y), m = Math.hypot(gx, gy); if (m < .55) break;
              const tx = -gy / m, ty = gx / m;
              if (!(dir === -1 && n === 0)) { const l = this.stones.length; if (!this.place(x, y, Math.atan2(ty, tx), s, s, id, tone(x, y, k, level))) break; const q = this.stones[l]; if (q.w < s * .8 && n) break; }
              x += tx * s * dir; y += ty * s * dir;
              for (let c = 0; c < 2; c++) { const [ax, ay] = slope(x, y), mm = Math.hypot(ax, ay) || 1, off = level - at(x, y); x += ax / mm * off; y += ay / mm * off; }
            }
          }
        }
      });
      if (g.rows < Infinity) for (let r = R - .5; r > 0; r -= s) { // courses of the ground: circles
        const n = Math.max(1, Math.round(2 * Math.PI * r / s)), o = rand() * 7;
        for (let i = 0; i < n; i++) { const a = o + i / n * 2 * Math.PI, x = r * Math.cos(a), y = r * Math.sin(a), k = Math.floor(px(y)) * W + Math.floor(px(x)); if (label[k] === id) this.place(x, y, a + Math.PI / 2, s, s, id, tone(x, y, 99, at(x, y))); }
      }
      // Whatever is left gets a chip cut to size.
      const F = depth(label, id, bx, by, w, h, occ), order = [];
      for (let i = 0; i < w * h; i++) if (F[i] > .19) order.push(i);
      order.sort((a, b) => F[b] - F[a]);
      for (const i of order) {
        const X = i % w, Y = (i - X) / w; if (occ[(Y + by) * W + X + bx]) continue;
        const x = un(X + bx + .5), y = un(Y + by + .5), [gx, gy] = slope(x, y), z = Math.min(s, F[i] * 2.1);
        this.place(x, y, g.rows < Infinity && at(x, y) > g.rows * s ? Math.atan2(y, x) + Math.PI / 2 : Math.atan2(gx, -gy), z, z, id, tone(x, y, Math.floor(at(x, y) / s), at(x, y)), .16);
      }
    }
    return this.stones;
  }

  forced(d, id) {
    const h = d.size / 2, ang = d.ang ?? Math.atan2(d.y, d.x) + Math.PI / 2, ca = Math.cos(ang), sa = Math.sin(ang), e = d.size * .75 * Q, cx = px(d.x), cy = px(d.y);
    for (let j = Math.floor(cy - e); j <= cy + e; j++) for (let i = Math.floor(cx - e); i <= cx + e; i++) {
      const dx = (i + .5 - cx) / Q, dy = (j + .5 - cy) / Q; if (Math.abs(dx * ca + dy * sa) <= h && Math.abs(dy * ca - dx * sa) <= h) this.occ[j * W + i] = 1;
    }
    this.stones.push({ x: d.x, y: d.y, ang, w: d.size, h: d.size, col: index[d.col], id });
  }
}

// Exact distance (in stones) from each pixel of a region to the nearest pixel that is not in it.
function depth(label, id, bx, by, w, h, occ) {
  const f = new Float64Array(w * h), INF = 1e12;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (j + by) * W + i + bx; f[j * w + i] = label[k] === id && !(occ && occ[k]) ? INF : 0; }
  const n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n), o = new Float64Array(n);
  const pass = len => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s; do { const r = v[k]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k >= 0);
      if (k < 0) k = -1; v[++k] = q; z[k] = k ? s : -INF; z[k + 1] = INF;
    }
    for (let q = 0, i = 0; q < len; q++) { while (z[i + 1] < q) i++; o[q] = (q - v[i]) ** 2 + g[v[i]]; }
  };
  for (let i = 0; i < w; i++) { for (let j = 0; j < h; j++) g[j] = f[j * w + i]; pass(h); for (let j = 0; j < h; j++) f[j * w + i] = o[j]; }
  for (let j = 0; j < h; j++) { for (let i = 0; i < w; i++) g[i] = f[j * w + i]; pass(w); for (let i = 0; i < w; i++) f[j * w + i] = o[i]; }
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = f[i] ? Math.max(0, (Math.sqrt(Math.min(f[i], 1e9)) - .5) / Q) : 0;
  return out;
}

export const length = p => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };
export function resample(p, step) {
  const L = length(p), n = Math.max(1, Math.round(L / step)), out = [p[0]]; let i = 1, acc = 0;
  for (let k = 1; k < n; k++) {
    const t = L * k / n; let l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    while (acc + l < t && i < p.length - 1) { acc += l; i++; l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); }
    const u = l ? (t - acc) / l : 0; out.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * u, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * u]);
  }
  out.push(p[p.length - 1]); return out;
}
