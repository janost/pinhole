// Scissors: 2D outlines, triangulation, and the mesh of extruded card that everything in the book is made of.
import LETTERS from './letters.js';

export const TAU = Math.PI * 2;
export const T = .055;    // thickness of one sheet of card
export const GAP = .062;  // pitch between glued layers

export function rng(seed) {
  let a = seed * 2654435761 >>> 0;
  const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.r = (lo, hi) => lo + (hi - lo) * f();
  f.i = n => f() * n | 0;
  f.pick = list => list[f() * list.length | 0];
  return f;
}

// ── triangulation: ear clipping with holes bridged into the outline ──
const area2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export const signedArea = p => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; };

function triangulate(contours) {
  const pts = [], idx = [];
  const ring = (c, ccw) => {
    let c2 = c; if ((signedArea(c) > 0) !== ccw) c2 = c.slice().reverse();
    return c2.map(p => (pts.push(p), pts.length - 1));
  };
  let poly = ring(contours[0], true);
  const holes = contours.slice(1).map(c => ring(c, false))
    .map(h => { let m = 0; h.forEach((v, i) => { if (pts[v][0] > pts[h[m]][0]) m = i; }); return h.slice(m).concat(h.slice(0, m)); })
    .sort((a, b) => pts[b[0]][0] - pts[a[0]][0]);
  // Bridge each hole to the outline from its rightmost point (Eberly).
  for (const h of holes) {
    const [hx, hy] = pts[h[0]];
    let best = -1, bx = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = pts[poly[j]], b = pts[poly[i]];
      if (a[1] <= hy && b[1] >= hy && a[1] !== b[1]) {
        const x = a[0] + (hy - a[1]) * (b[0] - a[0]) / (b[1] - a[1]);
        if (x >= hx - 1e-9 && x < bx) { bx = x; best = b[0] > a[0] ? i : j; }
      }
    }
    if (best < 0) continue;
    const m = [bx, hy], q = pts[poly[best]];
    let tan = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const p = pts[poly[i]];
      if (p[0] < hx || (p[0] === q[0] && p[1] === q[1])) continue;
      const s = Math.sign(area2([hx, hy], m, q)) || 1;
      if (area2([hx, hy], m, p) * s >= -1e-12 && area2(m, q, p) * s >= -1e-12 && area2(q, [hx, hy], p) * s >= -1e-12) {
        const t = Math.abs(p[1] - hy) / (p[0] - hx + 1e-12);
        const a = pts[poly[(i + poly.length - 1) % poly.length]], c = pts[poly[(i + 1) % poly.length]];
        const reflex = area2(a, p, c) < 0;
        if (reflex && t < tan) { tan = t; best = i; }
      }
    }
    poly = poly.slice(0, best + 1).concat(h, h[0], poly.slice(best));
  }
  // Clip ears. lax 0: a vertex on the boundary spoils the ear. 1: only strictly inside does. 2: take anything convex.
  const n = poly.length, prev = new Int32Array(n), next = new Int32Array(n);
  for (let i = 0; i < n; i++) { prev[i] = (i + n - 1) % n; next[i] = (i + 1) % n; }
  let left = n, i = 0, stuck = 0, lax = 0;
  while (left > 3) {
    const a = pts[poly[prev[i]]], b = pts[poly[i]], c = pts[poly[next[i]]], ar = area2(a, b, c), e = lax ? 1e-10 : -1e-12;
    let ear = ar > (lax ? -1e-10 : 1e-12) || lax > 2;
    if (ear && ar > 1e-10 && lax < 2) {
      const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), y0 = Math.min(a[1], b[1], c[1]), y1 = Math.max(a[1], b[1], c[1]);
      for (let k = next[next[i]]; k !== prev[i]; k = next[k]) {
        const p = pts[poly[k]];
        if (p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1) continue;
        if ((p[0] === a[0] && p[1] === a[1]) || (p[0] === b[0] && p[1] === b[1]) || (p[0] === c[0] && p[1] === c[1])) continue;
        if (area2(a, b, p) > e && area2(b, c, p) > e && area2(c, a, p) > e) { ear = false; break; }
      }
    }
    if (ear) {
      if (ar > 1e-12) idx.push(poly[prev[i]], poly[i], poly[next[i]]);
      next[prev[i]] = next[i]; prev[next[i]] = prev[i]; left--; stuck = 0; lax = 0; i = next[next[i]];
    } else { i = next[i]; if (++stuck > left) { lax++; stuck = 0; } }
  }
  if (left === 3) idx.push(poly[prev[i]], poly[i], poly[next[i]]);
  return { pts, idx };
}

// ── shapes ── a shape is { c: [outline, ...holes] }, points as [x, y]
export const shape = (...c) => ({ c });
const triOf = s => s.tri || (s.tri = triangulate(s.c));

export function smooth(pts, n = 6, closed = true) {
  const out = [], m = pts.length, at = i => closed ? pts[(i + m) % m] : pts[Math.max(0, Math.min(m - 1, i))];
  for (let i = 0; i < (closed ? m : m - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)));
    }
  }
  if (!closed) out.push(pts[m - 1]);
  return out;
}

// SVG path with absolute M L H V C S Q Z, sampled to polylines. y is up.
export function path(d, n = 10) {
  const tok = d.match(/[MLHVCSQZ]|-?\d*\.?\d+/g), cs = [];
  let i = 0, op, cur, p = [0, 0], ctl = p;
  const num = () => +tok[i++], pt = () => [num(), num()];
  while (i < tok.length) {
    if (/[A-Z]/.test(tok[i])) op = tok[i++];
    if (op === 'Z') { continue; }
    if (op === 'M') { cur = [p = pt()]; cs.push(cur); op = 'L'; }
    else if (op === 'L') cur.push(p = pt());
    else if (op === 'H') cur.push(p = [num(), p[1]]);
    else if (op === 'V') cur.push(p = [p[0], num()]);
    else {
      const a = p; let b, c, e;
      if (op === 'Q') { const q = pt(); e = pt(); b = [a[0] + (q[0] - a[0]) * 2 / 3, a[1] + (q[1] - a[1]) * 2 / 3]; c = [e[0] + (q[0] - e[0]) * 2 / 3, e[1] + (q[1] - e[1]) * 2 / 3]; }
      else { b = op === 'S' ? [2 * a[0] - ctl[0], 2 * a[1] - ctl[1]] : pt(); c = pt(); e = pt(); }
      for (let k = 1; k <= n; k++) { const t = k / n, u = 1 - t; cur.push([0, 1].map(j => u * u * u * a[j] + 3 * u * u * t * b[j] + 3 * u * t * t * c[j] + t * t * t * e[j])); }
      p = e; ctl = c;
    }
  }
  for (const c of cs) { const a = c[0], b = c[c.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) c.pop(); }
  return shape(...cs);
}
export const ellipse = (rx, ry = rx, n = 0) => { n = n || Math.max(14, Math.min(72, Math.sqrt(Math.max(rx, ry)) * 34 | 0)); return shape(Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * rx, Math.sin(i / n * TAU) * ry])); };
export const rect = (x0, y0, x1, y1) => shape([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
export const rrect = (x0, y0, x1, y1, r) => {
  const p = [], q = [[x1 - r, y0 + r, -.25], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, .25], [x0 + r, y0 + r, .5]];
  for (const [x, y, a] of q) for (let i = 0; i <= 5; i++) { const t = (a + i / 20) * TAU; p.push([x + Math.cos(t) * r, y + Math.sin(t) * r]); }
  return shape(p);
};
export const ring = (r1, r0, n) => shape(ellipse(r1, r1, n).c[0], ellipse(r0, r0, n).c[0].reverse());
export const sector = (r1, r0, a0, a1, n = 24) => { const p = []; for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; p.push([Math.cos(t) * r1, Math.sin(t) * r1]); } for (let i = n; i >= 0; i--) { const t = a0 + (a1 - a0) * i / n; p.push([Math.cos(t) * r0, Math.sin(t) * r0]); } return shape(p); };
export const star = (n, r1, r0, a = Math.PI / 2) => shape(Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? r0 : r1, t = a + i / n * Math.PI; return [Math.cos(t) * r, Math.sin(t) * r]; }));
export const leaf = (l, w, n = 12) => { const p = []; for (let i = 0; i <= n; i++) { const t = i / n; p.push([w * Math.pow(Math.sin(Math.PI * Math.pow(t, .8)), 1.1), t * l]); } for (let i = n - 1; i > 0; i--) p.push([-p[i][0], p[i][1]]); return shape(p); };
export const crescent = (r, k = .72, n = 40) => { const p = []; const a0 = 1.05; for (let i = 0; i <= n; i++) { const t = a0 + (TAU - 2 * a0) * i / n; p.push([Math.cos(t) * r, Math.sin(t) * r]); } const ex = Math.cos(a0) * r, ey = Math.sin(a0) * r, cx = ex + ey * k, r2 = Math.hypot(ex - cx, ey), b = Math.atan2(ey, ex - cx); for (let i = 1; i < n; i++) { const t = -b - (TAU - 2 * b) * i / n; p.push([cx + Math.cos(t) * r2, Math.sin(t) * r2]); } return shape(p); };
// Silhouette with a flat foot at y0 and its top edge given by f(x).
export const range = (x0, x1, f, n = 80, y0 = 0) => { const p = [[x0, y0], [x1, y0]]; for (let i = n; i >= 0; i--) { const x = x0 + (x1 - x0) * i / n; p.push([x, Math.max(y0 + .02, f(x))]); } return shape(p); };
// A line of varying width along a polyline.
export function stroke(pts, w) {
  const a = [], b = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const h = (typeof w === 'function' ? w(i / (n - 1)) : w) / 2, nx = -(q[1] - p[1]) / l * h, ny = (q[0] - p[0]) / l * h;
    a.push([pts[i][0] - nx, pts[i][1] - ny]); b.push([pts[i][0] + nx, pts[i][1] + ny]);
  }
  return shape(a.concat(b.reverse()));
}
export const cloud = (r, w, h, bumps = 6) => {
  const c = Array.from({ length: bumps }, (_, i) => { const t = (i + .5) / bumps * 2 - 1, k = Math.sqrt(1 - t * t * .8) * r.r(.75, 1.1); return [t * w * .42, k * h * .52, k * h * .52]; });
  const top = x => { let y = 0; for (const [cx, cy, cr] of c) { const d = cr * cr - (x - cx) ** 2; if (d > 0) y = Math.max(y, cy * .9 + Math.sqrt(d) - .1 * h); } return y; };
  let a = -w / 2, b = w / 2; while (top(a) < .06 * h && a < 0) a += w / 90; while (top(b) < .06 * h && b > 0) b -= w / 90;
  return range(a, b, top, 90);
};
export const wave = (x0, x1, y, amp, len, ph = 0, n = 0) => range(x0, x1, x => { const u = ((x + ph) / len % 1 + 1) % 1; return y + amp * (Math.abs(Math.sin(u * Math.PI)) ** .8 - .5) * 2 * .5; }, n || Math.min(260, (x1 - x0) / len * 14 | 0));
export const fir = (h, w, tiers = 4, teeth = 3) => {
  const R = [[0, h]], hw = i => w / 2 * (.34 + .66 * i / tiers), foot = h * .13;
  for (let i = 1; i <= tiers; i++) {
    const y = h - (h - foot) * (i / tiers) ** .92, a = hw(i), b = i < tiers ? hw(i) * .42 : w * .05;
    R.push([a, y]);
    for (let k = 1; k < teeth; k++) R.push([a + (b - a) * (k - .45) / teeth, y + .016 * h], [a + (b - a) * k / teeth, y + .002 * h]);
    R.push([b, y + .014 * h]);
  }
  R.push([w * .05, 0]);
  return shape(R.concat(R.slice(1).reverse().map(p => [-p[0], p[1]])));
};
// A wall with a grid of windows cut clean through it.
export function facade(w, h, nx, ny, { ww = .55, wh = .6, base = .25, top = .2, side = .12, arch = false } = {}) {
  const x0 = -w / 2, cw = (w - 2 * side) / nx, ch = (h - base - top) / ny, pts = [], idx = [], c = [[[x0, 0], [-x0, 0], [-x0, h], [x0, h]]];
  const quad = (a, b, d, e) => { if (d - a < 1e-6 || e - b < 1e-6) return; const i = pts.length; pts.push([a, b], [d, b], [d, e], [a, e]); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  quad(x0, 0, -x0, base); quad(x0, h - top, -x0, h); quad(x0, base, x0 + side, h - top); quad(-x0 - side, base, -x0, h - top);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const X = x0 + side + i * cw, Y = base + j * ch, a = X + cw * (1 - ww) / 2, b = Y + ch * (1 - wh) / 2, d = a + cw * ww, e = b + ch * wh;
    quad(X, Y, X + cw, b); quad(X, e, X + cw, Y + ch); quad(X, b, a, e); quad(d, b, X + cw, e);
    c.push([[a, b], [a, e], [d, e], [d, b]]);
  }
  return { c, tri: { pts, idx } };
}

// ── letters ── one shape per glyph, returned with positions so each is glued on separately
export function letters(font, str, size) {
  const f = LETTERS[font], xs = f.s[str], k = size / 1000, out = [];
  if (!xs) throw Error('not set: ' + str);
  [...str].forEach((ch, i) => {
    if (ch === ' ') return;
    const g = f.g[ch];
    if (!g.shapes) {
      // Work out which contours are holes and which are separate bits (the dot of an i).
      const cs = g.map(a => { const p = []; for (let j = 0; j < a.length; j += 2) p.push([a[j] / 1000, a[j + 1] / 1000]); return p; });
      const outer = cs.filter(c => signedArea(c) > 0), holes = cs.filter(c => signedArea(c) < 0);
      g.shapes = outer.map(o => { const x = o.map(p => p[0]), y = o.map(p => p[1]), b = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; return shape(o, ...holes.filter(h => h[0][0] > b[0] && h[0][0] < b[1] && h[0][1] > b[2] && h[0][1] < b[3])); });
    }
    for (const s of g.shapes) out.push({ s, x: xs[i] * k, k: size });
  });
  return { list: out, width: xs[xs.length - 1] * k, cap: f.cap * k };
}

// ── mesh ── 32 bytes a vertex: position 3f, print coordinate 2f, normal 4b (w = cut edge), panel, stock, tint 4H
export class Mesh {
  constructor() { this.n = 0; this.f = new Float32Array(1 << 16); this.idx = []; }
  vert(x, y, z, u, v, nx, ny, nz, e, panel, mat, tint) {
    let o = this.n * 8;
    if (o + 8 > this.f.length) { const g = new Float32Array(this.f.length * 2); g.set(this.f); this.f = g; this.b = this.h = null; }
    if (!this.b) { this.b = new Int8Array(this.f.buffer); this.h = new Uint16Array(this.f.buffer); }
    this.f[o] = x; this.f[o + 1] = y; this.f[o + 2] = z; this.f[o + 3] = u; this.f[o + 4] = v;
    const b = o * 4 + 20, h = o * 2 + 12;
    this.b[b] = nx * 127; this.b[b + 1] = ny * 127; this.b[b + 2] = nz * 127; this.b[b + 3] = e * 127;
    this.h[h] = panel; this.h[h + 1] = mat; this.h[h + 2] = tint; this.h[h + 3] = 0;
    return this.n++;
  }
  // Cut a shape and glue it to a panel. side: only the half with side * x > 0 is kept (from lim, so raised layers meet over the fold). sub: slice horizontally so it can curl.
  cut(panel, s, mat, { x = 0, y = 0, r = 0, k = 1, kx = k, ky = k, z = 0, t = T, tint = 128, side = 0, lim = 0, sub = 0, edges = true } = {}) {
    const c = Math.cos(r), sn = Math.sin(r), tr = triOf(s), flip = kx * ky < 0;
    const X = p => [x + p[0] * kx * c - p[1] * ky * sn, y + p[0] * kx * sn + p[1] * ky * c];
    const z0 = z * GAP, z1 = z0 + t, P = tr.pts.map((p, i) => ({ p: X(p), uv: [p[0] * kx, p[1] * ky] }));
    const lerp = (a, b, f) => ({ p: [a.p[0] + (b.p[0] - a.p[0]) * f, a.p[1] + (b.p[1] - a.p[1]) * f], uv: [a.uv[0] + (b.uv[0] - a.uv[0]) * f, a.uv[1] + (b.uv[1] - a.uv[1]) * f] });
    const clip = (poly, d) => { const o = []; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[j], b = poly[i], da = d(a.p), db = d(b.p); if ((da >= 0) !== (db >= 0)) o.push(lerp(a, b, da / (da - db))); if (db >= 0) o.push(b); } return o; };
    let y0 = 0, y1 = 0; if (sub) { y0 = Infinity; y1 = -Infinity; for (const q of P) { y0 = Math.min(y0, q.p[1]); y1 = Math.max(y1, q.p[1]); } }
    const bands = sub ? Math.max(1, Math.ceil((y1 - y0) / sub - 1e-6)) : 1, bh = (y1 - y0) / bands;
    const face = poly => {
      if (poly.length < 3) return;
      const a = poly.map(q => this.vert(q.p[0], q.p[1], z1, q.uv[0], q.uv[1], 0, 0, 1, 0, panel, mat, tint)), b = poly.map(q => this.vert(q.p[0], q.p[1], z0, q.uv[0], q.uv[1], 0, 0, -1, 0, panel, mat, tint));
      for (let i = 2; i < poly.length; i++) { this.idx.push(a[0], a[i - 1], a[i], b[0], b[i], b[i - 1]); }
    };
    // Faces without splitting share vertices.
    if (!side && !sub) {
      const a = P.map(q => this.vert(q.p[0], q.p[1], z1, q.uv[0], q.uv[1], 0, 0, 1, 0, panel, mat, tint)), b = P.map(q => this.vert(q.p[0], q.p[1], z0, q.uv[0], q.uv[1], 0, 0, -1, 0, panel, mat, tint));
      for (let i = 0; i < tr.idx.length; i += 3) { const [p, q, w] = [tr.idx[i], tr.idx[i + 1], tr.idx[i + 2]]; this.idx.push(a[p], a[q], a[w], b[p], b[w], b[q]); }
    } else for (let i = 0; i < tr.idx.length; i += 3) {
      let poly = [P[tr.idx[i]], P[tr.idx[i + 1]], P[tr.idx[i + 2]]];
      if (side) poly = clip(poly, p => p[0] * side - lim);
      if (sub && poly.length) for (let k = 0; k < bands; k++) { const lo = y0 + k * bh, hi = lo + bh; let q = k ? clip(poly, p => p[1] - lo) : poly; if (k < bands - 1) q = clip(q, p => hi - p[1]); face(q); }
      else face(poly);
    }
    if (!edges) return;
    for (let ci = 0; ci < s.c.length; ci++) {
      const cc = s.c[ci], n = cc.length, sg = ((signedArea(cc) > 0) !== flip ? 1 : -1) * (ci ? -1 : 1), q = cc.map(X), nr = [];
      for (let i = 0; i < n; i++) { const a = q[i], b = q[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; nr.push([(b[1] - a[1]) / l * sg, -(b[0] - a[0]) / l * sg]); }
      for (let i = 0; i < n; i++) {
        let a = q[i], b = q[(i + 1) % n];
        const N = nr[i], pn = nr[(i + n - 1) % n], nn = nr[(i + 1) % n], av = (u, v) => u[0] * v[0] + u[1] * v[1] > .75 ? [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2] : u;
        const na = av(N, pn), nb = av(N, nn);
        if (side) { const da = a[0] * side - lim, db = b[0] * side - lim; if (da <= 1e-7 && db <= 1e-7) continue; if ((da < 0) !== (db < 0)) { const f = da / (da - db), m = [lim * side, a[1] + (b[1] - a[1]) * f]; if (da < 0) a = m; else b = m; } }
        const steps = sub ? Math.max(1, Math.ceil(Math.abs(b[1] - a[1]) / sub)) : 1; let pv;
        for (let k = 0; k <= steps; k++) {
          const f = k / steps, ex = a[0] + (b[0] - a[0]) * f, ey = a[1] + (b[1] - a[1]) * f, nx = na[0] + (nb[0] - na[0]) * f, ny = na[1] + (nb[1] - na[1]) * f;
          const u = this.vert(ex, ey, z0, ex, ey, nx, ny, 0, 1, panel, mat, tint), w = this.vert(ex, ey, z1, ex, ey, nx, ny, 0, 1, panel, mat, tint);
          if (pv) this.idx.push(pv[0], u, w, pv[0], w, pv[1]);
          pv = [u, w];
        }
      }
    }
  }
  done() { return { vertices: this.f.subarray(0, this.n * 8), indices: new Uint32Array(this.idx) }; }
}
