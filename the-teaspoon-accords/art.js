// Art: turns line drawings into stitches. Drawings are written in small local units (a person is
// 100 tall, facing right, y up); a Sewer maps them onto the cloth, whose height is 1.
(() => {
'use strict';

const C = {
  red: [150, 52, 38], rust: [180, 88, 58], pink: [206, 142, 112], ochre: [200, 150, 62], buff: [220, 188, 132],
  sage: [132, 140, 92], green: [58, 94, 76], teal: [70, 122, 120], blue: [50, 82, 110], navy: [36, 46, 66], ink: [34, 34, 42],
  sky: [134, 166, 170], cream: [234, 218, 184], skin: [236, 214, 178], gold: [255, 190, 78], brown: [100, 62, 40],
  white: [242, 234, 214], grey: [150, 144, 132], steel: [200, 204, 212], straw: [214, 176, 98],
};
const W = .0050;                                   // one thread of wool
const rnd = Math.random, TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const pick = a => a[(rnd() * a.length) | 0];
const tint = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** "x,y x,y! ..." -> smoothed polyline. A trailing ! makes that point a corner. */
const cache = new Map();
function P(str, closed = false) {
  const key = (closed ? 'c' : 'o') + str;
  let r = cache.get(key); if (r) return r;
  const p = str.trim().split(/\s+/).map(s => { const [x, y] = s.replace('!', '').split(','); return { x: +x, y: +y, k: s.endsWith('!') }; });
  r = spline(p, closed); cache.set(key, r); return r;
}
function spline(p, closed, step = 5) {
  const n = p.length, out = [];
  const at = i => closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i), b = at(i + 1), z = at(i - 1), y = at(i + 2);
    const m0 = a.k ? [0, 0] : [(b.x - z.x) / 2, (b.y - z.y) / 2], m1 = b.k ? [0, 0] : [(y.x - a.x) / 2, (y.y - a.y) / 2];
    const straight = a.k && b.k, ns = straight ? 1 : step;
    for (let j = 0; j < ns; j++) {
      const t = j / ns, t2 = t * t, t3 = t2 * t;
      const h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = -2 * t3 + 3 * t2, h3 = t3 - t2;
      out.push([h0 * a.x + h1 * m0[0] + h2 * b.x + h3 * m1[0], h0 * a.y + h1 * m0[1] + h2 * b.y + h3 * m1[1]]);
    }
  }
  if (!closed) out.push([p[n - 1].x, p[n - 1].y]);
  return out;
}
const circle = (x, y, r, ry = r, n = 18) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * TAU) * r, y + Math.sin(i / n * TAU) * ry]);
const shift = (p, dx, dy) => p.map(q => [q[0] + dx, q[1] + dy]);
/** Resample a polyline to n points, evenly by length. */
function resample(p, n) {
  const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const T = L[L.length - 1], out = []; let k = 0;
  for (let i = 0; i < n; i++) {
    const d = T * i / (n - 1); while (k < p.length - 2 && L[k + 1] < d) k++;
    const t = (d - L[k]) / Math.max(1e-9, L[k + 1] - L[k]);
    out.push([lerp(p[k][0], p[k + 1][0], t), lerp(p[k][1], p[k + 1][1], t)]);
  }
  return out;
}
const plen = p => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };

// ---------------------------------------------------------------- puppets

/** A drawing placed on the cloth. Its parts turn about pivots given in local units. */
class Figure {
  constructor(s, x, y, k, flip) { this.s = s; this.x = x; this.y = y; this.k = k; this.fx = flip ? -k : k; this.parts = []; this.t0 = rnd() * 100; this.anim = null; this.dx = 0; this.dy = 0; this.rot = 0; }
  part(parent, px = 0, py = 0) {
    const s = this.s; if (s.np >= 255) return { id: 0, r: 0, sx: 1, sy: 1, tx: 0, ty: 0, g: 0, hide: 0 };
    const p = { id: s.np++, parent, px, py, r: 0, sx: 1, sy: 1, tx: 0, ty: 0, g: 0, hide: 0, m: null };
    this.parts.push(p); return p;
  }
  update(t, ctx, out) {
    if (this.anim) this.anim(t + this.t0, ctx, this);
    const k = this.k, fx = this.fx, X = this.x, Y = this.y;
    for (const p of this.parts) {
      const c = Math.cos(p.r), s = Math.sin(p.r);
      let a = c * p.sx, b = s * p.sx, cc = -s * p.sy, d = c * p.sy;
      let e = p.px + p.tx - a * p.px - cc * p.py, f = p.py + p.ty - b * p.px - d * p.py;
      const q = p.parent && p.parent.m;
      if (q) {
        const n = [q[0] * a + q[2] * b, q[1] * a + q[3] * b, q[0] * cc + q[2] * d, q[1] * cc + q[3] * d, q[0] * e + q[2] * f + q[4], q[1] * e + q[3] * f + q[5]];
        p.m = n; [a, b, cc, d, e, f] = n;
      } else p.m = [a, b, cc, d, e, f];
      // conjugate by the placement: B L B^-1, with B = diag(fx, k) + (X, Y)
      const r = fx / k, A = a, Bb = b / r, Cc = cc * r, D = d;
      let tx = fx * e + X - (A * X + Cc * Y), ty = k * f + Y - (Bb * X + D * Y);
      if (this.dx || this.dy || this.rot) {
        const c2 = Math.cos(this.rot), s2 = Math.sin(this.rot), ax = X, ay = Y;
        const A2 = c2 * A - s2 * Bb, B2 = s2 * A + c2 * Bb, C2 = c2 * Cc - s2 * D, D2 = s2 * Cc + c2 * D;
        const x2 = tx - ax, y2 = ty - ay; tx = c2 * x2 - s2 * y2 + ax + this.dx; ty = s2 * x2 + c2 * y2 + ay + this.dy;
        const o = p.id * 8; out[o] = A2; out[o + 1] = B2; out[o + 2] = C2; out[o + 3] = D2; out[o + 4] = tx; out[o + 5] = ty; out[o + 6] = p.g; out[o + 7] = p.hide; continue;
      }
      const o = p.id * 8; out[o] = A; out[o + 1] = Bb; out[o + 2] = Cc; out[o + 3] = D; out[o + 4] = tx; out[o + 5] = ty; out[o + 6] = p.g; out[o + 7] = p.hide;
    }
  }
}

// ---------------------------------------------------------------- sewing

class Sewer {
  constructor() { this.b = new Batch(4096); this.np = 1; this.figs = []; this.elems = []; this.cur = null; this.fig = null; this.pt = 0; this.z = 0; }
  /** Everything sewn inside fn belongs to one needle's job, starting around x. */
  job(x, fn, opt = {}) { const e = { i0: this.b.n, i1: 0, x, ...opt }; fn(); e.i1 = this.b.n; if (e.i1 > e.i0) this.elems.push(e); return e; }
  place(x, y, k = .0027, flip = false) { const f = new Figure(this, x, y, k, flip); this.fig = f; this.figs.push(f); this.pt = 0; return f; }
  on(part) { this.pt = part ? part.id : 0; return this; }
  map(p) { const f = this.fig; return f ? [f.x + p[0] * f.fx, f.y + p[1] * f.k] : p; }
  raw(x0, y0, x1, y1, w, z, col, mat = 0, kind = 0) { return this.b.push(x0, y0, x1, y1, w, z + this.z, col, mat, this.pt, kind); }

  /** Laid work: long threads side by side, tied down by a few crossing ones. */
  fill(poly, col, o = {}) {
    const pts = poly.map(p => this.map(p)), flip = this.fig && this.fig.fx < 0 ? -1 : 1;
    const ang = (o.a ?? 90) * Math.PI / 180 * flip, w = (o.w ?? W), pitch = w * (o.pitch ?? .88), z = o.z ?? .0008, mat = o.mat ?? 0;
    const c = Math.cos(ang), s = Math.sin(ang);
    const q = pts.map(p => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c]);
    let y0 = 1e9, y1 = -1e9; for (const p of q) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const rows = Math.max(1, Math.round((y1 - y0) / pitch)), dy = (y1 - y0) / rows; let k = 0;
    const cut = y => { const xs = []; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } return xs.sort((a, b) => a - b); };
    const lot = .94 + rnd() * .12;
    for (let i = 0; i < rows; i++) {
      const y = y0 + (i + .5) * dy, xs = cut(y);
      for (let j = 0; j + 1 < xs.length; j += 2) {
        let a = xs[j] + w * .15, b = xs[j + 1] - w * .15; if (b - a < w * .4) { const m = (a + b) / 2; a = m - w * .2; b = m + w * .2; }
        if (k++ & 1) [a, b] = [b, a];
        const g = typeof col === 'function' ? col(i / rows, (a + b) / 2) : col, sh = tint(g, lot * (.94 + rnd() * .12)), j0 = (rnd() - .5) * w * .22;
        this.raw(a * c - (y + j0) * s, a * s + (y + j0) * c, b * c - (y - j0) * s, b * s + (y - j0) * c, w * (1.02 + rnd() * .1), z, sh, mat);
      }
    }
    if (o.couch !== null && !mat && y1 - y0 > w * 5) {
      const cc = o.couch || tint(Array.isArray(col) ? col : col(.5, 0), .74); let x0 = 1e9, x1 = -1e9; for (const p of q) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
      const gap = o.gap ?? .024; if (x1 - x0 < gap * .9) return this;
      const q2 = q.map(p => [p[1], p[0]]), cut2 = x => { const ys = []; for (let i = 0; i < q2.length; i++) { const a = q2[i], b = q2[(i + 1) % q2.length]; if ((a[1] <= x) !== (b[1] <= x)) ys.push(a[0] + (x - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } return ys.sort((a, b) => a - b); };
      for (let x = x0 + gap * (.4 + rnd() * .3); x < x1 - w; x += gap) {
        const ys = cut2(x);
        for (let j = 0; j + 1 < ys.length; j += 2) {
          const a = ys[j] + w * .5, b = ys[j + 1] - w * .5; if (b - a < w * 1.5) continue;
          const n = Math.max(1, Math.round((b - a) / .018));
          for (let i = 0; i < n; i++) { const ya = lerp(a, b, i / n), yb = lerp(a, b, (i + 1) / n); this.raw(x * c - ya * s, x * s + ya * c, x * c - yb * s, x * s + yb * c, w * .62, z + .0014, cc, 0); }
        }
      }
    }
    return this;
  }
  /** Stem stitch along a line. */
  line(p, col, o = {}) {
    let pts = p.map(q => this.map(q)); if (o.closed) pts = [...pts, pts[0]];
    const w = o.w ?? W * .86, st = o.step ?? .0094, L = plen(pts); if (L < 1e-5) return this;
    const n = Math.max(1, Math.round(L / st)), r = resample(pts, n * 2 + 1), z = o.z ?? .0020, mat = o.mat ?? 0, sl = w * .16;
    for (let i = 0; i < n; i++) {
      const a = r[i * 2], b = r[Math.min(n * 2, i * 2 + 3)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * sl, ny = dx / l * sl;
      const cc = typeof col === 'function' ? col(i / n) : col;
      this.raw(a[0] + nx, a[1] + ny, b[0] - nx, b[1] - ny, w, z, tint(cc, .93 + rnd() * .14), mat);
    }
    return this;
  }
  /** Rows that follow two edges, for hulls, sails, hides and tails. */
  loft(A, B, col, o = {}) {
    const a = A.map(p => this.map(p)), b = B.map(p => this.map(p)), w = o.w ?? W, seg = o.seg ?? .030;
    let gap = 0; const m = 9, ra = resample(a, m), rb = resample(b, m); for (let i = 0; i < m; i++) gap = Math.max(gap, Math.hypot(ra[i][0] - rb[i][0], ra[i][1] - rb[i][1]));
    const rows = o.rows ?? Math.max(1, Math.round(gap / (w * .88))), n = Math.max(1, Math.round(Math.max(plen(a), plen(b)) / seg));
    const pa = resample(a, n * 4 + 1), pb = resample(b, n * 4 + 1), z = o.z ?? .0008, mat = o.mat ?? 0;
    const at = (t, u) => { const f = Math.max(0, Math.min(n * 4, u * n * 4)), i = Math.min(n * 4 - 1, f | 0), g = f - i; return [lerp(lerp(pa[i][0], pa[i + 1][0], g), lerp(pb[i][0], pb[i + 1][0], g), t), lerp(lerp(pa[i][1], pa[i + 1][1], g), lerp(pb[i][1], pb[i + 1][1], g), t)]; };
    for (let r = 0; r < rows; r++) {
      const t = (r + .5) / rows, off = (r % 3) / 3, rev = r & 1, list = [];
      for (let i = -1; i < n; i++) { const u0 = Math.max(0, (i + off) / n), u1 = Math.min(1, (i + 1 + off) / n + .12 / n); if (u1 - u0 > .15 / n) list.push([u0, u1]); }
      if (rev) list.reverse();
      for (const [u0, u1] of list) {
        const p = at(t, rev ? u1 : u0), q = at(t, rev ? u0 : u1), cc = typeof col === 'function' ? col(t, (u0 + u1) / 2, r) : col;
        if (cc) this.raw(p[0], p[1], q[0], q[1], w * 1.06, z, tint(cc, .93 + rnd() * .14), mat);
      }
    }
    return this;
  }
  /** Outline and filling together. */
  shape(poly, col, out = C.ink, o = {}) { this.fill(poly, col, o); this.line(poly, out, { closed: true, w: o.ow, z: o.oz }); return this; }
  bead(x, y, r, col = C.gold, mat = 1) { const p = this.map([x, y]); this.b.push(p[0], p[1], p[0], p[1], r * 2, .001 + this.z, col, mat, this.pt, KIND.BEAD); return this; }
  stitch(x0, y0, x1, y1, col, w = W * .8, z = .0026, mat = 0) { const a = this.map([x0, y0]), b = this.map([x1, y1]); this.raw(a[0], a[1], b[0], b[1], w, z, col, mat); return this; }
  needle(x0, y0, x1, y1, w = .006, z = .008) { const a = this.map([x0, y0]), b = this.map([x1, y1]); this.raw(a[0], a[1], b[0], b[1], w, z, C.steel, 1, KIND.NEEDLE); return this; }
}

// ---------------------------------------------------------------- lettering

const GLYPH = {
  A: [9.4, '0.3,0! 4.7,14! 9.1,0!', '1.8,4.8! 7.6,4.8!', '2.6,14! 6.6,14!'], B: [9, '1,0! 1,14! 5.6,13.6 7.4,11 5.6,8 1,7.4!', '1,7.4! 6.6,7 8.6,3.9 6.4,.5 1,0!'],
  C: [8.8, '8.4,11.4 6.2,13.8 2.8,12.8 .9,8.8 .9,5.2 2.8,1.2 6.2,.2 8.4,2.6'], D: [9.6, '1,0! 1,14! 5.4,13 8.8,9.4 8.8,4.6 5.4,1 1,0!'],
  E: [8.6, '8.2,11.8 5.8,13.9 2.6,12.6 .9,8.8 .9,5 2.8,1.2 6,.1 8.4,2.2', '1,7.2! 6.8,7.2!'], F: [8, '1,0! 1,14! 7.6,14!', '1,7.4! 6,7.4!'],
  G: [9.4, '8.4,11.6 6.2,13.8 2.8,12.8 .9,8.8 .9,5.2 2.8,1.2 6,.2 8.6,1.6!', '8.6,.2! 8.6,6! 5.6,6!'], H: [9.6, '1,0! 1,14!', '8.6,14! 8.6,0!', '1,7! 8.6,7!'],
  I: [2.4, '1.2,0! 1.2,14!'], L: [7.6, '1,14! 1,0! 7.4,0!'], M: [11.6, '.6,0! 1.8,14! 5.8,3.4! 9.8,14! 11,0!'], N: [9.8, '1,0! 1,14! 8.8,0! 8.8,14!'],
  O: [10, 'c4.9,14 1.6,11.6 .6,7 1.6,2.4 4.9,0 8.2,2.4 9.2,7 8.2,11.6'], P: [8.4, '1,0! 1,14! 5.8,13.6 7.8,10.6 5.8,7.2 1,6.6!'],
  Q: [10.4, 'c4.9,14 1.6,11.6 .6,7 1.6,2.4 4.9,0 8.2,2.4 9.2,7 8.2,11.6', '5.2,3.8 7.6,.6 10.2,-1.8'], R: [9, '1,0! 1,14! 5.8,13.6 7.6,10.8 5.8,7.8 1,7.2!', '4,7.4! 8.8,0!'],
  S: [8.4, '7.6,11.8 5,13.9 1.9,12.6 1.6,9.8 4.2,7.6 7,5.6 7.6,2.8 5,.2 1,1.8'], T: [9, '4.5,0! 4.5,14!', '0,14! 9,14!'], V: [9.4, '.3,14! 4.7,0! 9.1,14!'],
  X: [9, '.4,14! 8.6,0!', '8.6,14! .4,0!'], Y: [9, '.4,14! 4.5,7! 8.6,14!', '4.5,7! 4.5,0!'], Z: [8.6, '.6,14! 8,14! .6,0! 8.2,0!'],
};
const textWidth = (str, h) => { let x = 0; for (const c of str) x += c === ' ' ? 7.5 : (GLYPH[c] ? GLYPH[c][0] + 2.6 : 5); return x * h / 14; };
/** Sews a line of capitals. onLetter(job, index) lets the caller time each letter. */
function lettering(s, str, x, y, h, col, onLetter, bold = 1) {
  const k = h / 14; let cx = x, word = 0;
  const save = s.fig; s.fig = null; s.pt = 0;
  [...str].forEach((c, i) => {
    if (c === ' ') {
      const e = s.job(cx, () => { for (const d of [.22, .5, .78]) s.raw(cx + 2.1 * k, y + h * d - .0024, cx + 2.6 * k, y + h * d + .0024, W * 1.15, .001, C.rust); });
      onLetter && onLetter(e, i); cx += 7.5 * k; word++; return;
    }
    const g = GLYPH[c]; if (!g) { cx += 5 * k; return; }
    const cc = Array.isArray(col[0]) ? col[word % col.length] : col, jy = (rnd() - .5) * h * .035, tilt = (rnd() - .5) * .05;
    const e = s.job(cx, () => {
      for (let q = 1; q < g.length; q++) {
        const cl = g[q][0] === 'c', p = P(cl ? g[q].slice(1) : g[q], cl).map(v => [cx + (v[0] + v[1] * tilt) * k, y + jy + v[1] * k]);
        s.line(p, cc, { closed: cl, w: W * 1.06 * bold, step: .0082 * (1 + (bold - 1) * .7), z: .0010 });
      }
    });
    onLetter && onLetter(e, i); cx += (g[0] + 2.6) * k;
  });
  s.fig = save; return cx;
}

// ---------------------------------------------------------------- people

const ARM_UP = P('.6,78 7.6,78 7.2,68 6.6,59! 1.4,59! .8,68', true), ARM_LO = P('1,61! 7,61! 6.2,52 5.8,46! 2.2,46! 1.6,52', true);
const HAND = P('2,47! 6,47! 6.8,42 6,39! 5.2,41! 5.4,34.5 4,33.4 3.4,40! 1.4,38.4! 1.4,43', true);

/** Adds a jointed arm to a figure. Angle 0 hangs straight down; positive swings forward. */
function arm(s, f, parent, ox, oy, sleeve, cuff, item, skin = C.skin) {
  const up = f.part(parent, ox + 4, oy + 75), lo = f.part(up, ox + 4, oy + 60);
  const o = (p) => shift(p, ox, oy);
  s.on(up).shape(o(ARM_UP), sleeve, C.ink, { a: 90, couch: null });
  s.on(lo); if (item) item(ox + 4, oy + 42);
  s.shape(o(HAND), skin, C.ink, { a: 80, couch: null, w: W * .8, ow: W * .7 });
  s.shape(o(ARM_LO), sleeve, C.ink, { a: 90, couch: null }).line(o([[1.6, 47.5], [6.2, 47.5]]), cuff, { w: W });
  return { up, lo };
}

/** Bust, face and hat. (ox, oy) shifts the neck. */
function head(s, f, parent, ox, oy, o) {
  const h = f.part(parent, ox + 2, oy + 81), q = p => shift(p, ox, oy);
  s.on(h);
  if (o.hat === 'wimple') s.shape(q(P('-9,70! -8,86 -7,97 0,103 8,101 12,95! 8,90 7,82 10,76! 4,72', true)), C.white, C.ink, { a: 70, couch: null });
  s.shape(q(P('-3,78! -4,88 -3,96 3,100 9,97 11,93! 14.6,88.6! 11.6,87.6! 11.8,84 8,80.6 4,80 5,77!', true)), C.skin, C.ink, { a: 0, couch: null, w: W * .8, ow: W * .72 });
  // eye, brow, mouth
  s.stitch(ox + 5, oy + 90.9, ox + 10.2, oy + 91.1, C.white, W * .95, .0026).stitch(ox + 7.6, oy + 90.4, ox + 8.2, oy + 91.8, C.ink, W * .78, .0034).stitch(ox + 4.4, oy + 92.6, ox + 10.4, oy + 92.9, C.ink, W * .45, .0036).stitch(ox + 5.2, oy + 94.2, ox + 10, oy + 94.4, C.brown, W * .6);
  s.stitch(ox + 8, oy + 83.8, ox + 11.2, oy + 84.2, C.red, W * .55);
  if (o.tash) s.line(q([[6.6, 86], [9.6, 87.2], [13.6, 85.2]]), o.hair, { w: W * .72, z: .003 });
  if (o.beard) s.fill(q(P('1,83! 6,84 11.4,84.6! 12.4,79 9,72.6! 4,76', true)), o.hair, { a: 75, w: W * .8, couch: null, z: .002 });
  if (o.hat === 'wimple') { s.fill(q(P('-7,90 -5,99 2,104 9,101 11.4,96! 4,96 0,90! -1,80 1,74! -8,72!', true)), C.white, { a: 60, couch: null, z: .0022 }); s.line(q(P('11.4,96! 4,96 0,90 -1,80 1,74')), C.sky, { w: W * .7 }); }
  else if (o.hat === 'tonsure') { s.shape(q(P('-6,85 -6.4,92 -4,96! 11.6,96! 9,93 2,92.6 0,85!', true)), o.hair, C.ink, { a: 20, w: W * .8, couch: null, ow: W * .6, z: .002 }); }
  else s.shape(q(P('-6.4,83! -7.4,92 -4,100 3,103.4 10,101 12.6,95.4! 6,96.4 1.4,93 .2,86!', true)), o.hair, C.ink, { a: 35, w: W * .85, couch: null, ow: W * .6, z: .002 });
  if (o.hat === 'crown') { s.fill(q(P('-6,99! 11,99! 12,104! 13,109! 8.6,105! 7,111! 3.4,105.4! .6,111! -1.6,105! -6.6,109! -6.4,104!', true)), C.gold, { a: 90, mat: 1, w: W * .8, z: .003 }); s.line(q([[-6, 99.4], [11.4, 99.4]]), C.gold, { mat: 1, w: W, z: .0035 }); s.bead(ox + 7, oy + 112.4, .0032, C.red, .8).bead(ox + .6, oy + 112.4, .0032, C.red, .8); }
  if (o.hat === 'mitre') { s.shape(q(P('-6,97! 12,97! 13,105 8,117! 3,121! -2,116 -7,105', true)), C.cream, C.ink, { a: 90, couch: null, z: .003, oz: .004 }); s.line(q([[-6, 99], [12, 99]]), C.gold, { mat: 1, z: .005 }).line(q([[3, 100], [3, 118]]), C.gold, { mat: 1, z: .005 }); }
  if (o.hat === 'helm') { s.shape(q(P('-7,95! 12.6,95! 10,104 3,114! -3,105', true)), C.grey, C.ink, { a: 80, couch: null, z: .003, mat: .4 }); s.stitch(ox + 11.6, oy + 96, ox + 13.4, oy + 88, C.grey, W, .005); }
  return h;
}

const HAIR = [C.rust, C.ochre, C.navy, C.brown, C.sage, C.red];

/**
 * A person. Options: tunic, trim, hose, hair, hat, tash, beard, cloak, seated, robe, far/near (items held), pose.
 * Returns the figure with named parts for animating.
 */
function person(s, x, y, o = {}, k = .00265) {
  const f = s.place(x, y, k, o.flip), root = f.part(null, 0, 0); f.root = root;
  o = { tunic: pick([C.teal, C.sage, C.ochre, C.rust, C.blue]), trim: pick([C.ochre, C.red, C.navy, C.buff]), hose: pick([C.red, C.navy, C.green, C.ochre]), hair: pick(HAIR), tash: rnd() < .5, ...o };
  const sl = tint(o.sleeve || o.tunic, .92), far = tint(sl, .78);
  const dy = o.seated ? -8 : 0;
  s.job(x, () => {
    f.body = f.part(root, 0, 44 + dy);
    if (o.throne) o.throne(s, f, root);
    if (o.cloak) s.on(f.body).shape(shift(P(o.seated ? '-6,80! -15,70 -19,50 -20,22! -8,16 2,30! 6,78!' : '-6,80! -15,68 -20,46 -21,24! -11,20 -2,26! 6,78!', true), 0, dy), o.cloak, C.ink, { a: 80 });
    if (!o.noArms) f.farArm = arm(s, f, f.body, 1, dy + 1, far, o.trim, o.farItem);
    if (o.seated) {
      f.legF = f.part(root, 14, 34);
      s.on(f.legF).shape(P('16,14! 23,14! 24,5! 31,2.6! 30,0! 15,0!', true), tint(o.hose, .8), C.ink, { a: 90, couch: null });
      s.on(f.legF).shape(P('9,14! 17,14! 18,5! 26,2.6! 25,0! 8,0!', true), o.hose, C.ink, { a: 90, couch: null });
      s.on(f.body).shape(P('-10,68 -11,54 -13,36! 0,30 5,10! 27,9! 28,24 25,38 18,44 9,46! 9.4,58 8,69 0,73', true), o.tunic, C.ink, { a: 82 });
      s.line(P('-9,45 2,42 9,46!'), o.trim).line(P('8,40 13,28 13,11'), o.trim, { w: W * .7 }).line(P('17,38 20,26 20,11'), o.trim, { w: W * .7 }).line(P('5.4,12! 27,11!'), o.trim, { w: W * 1.1 });
    } else {
      f.legB = f.part(root, -3, 44); f.legF = f.part(root, 3, 44);
      const leg = P('-4.4,44! 4.6,44! 4,32 4.6,22 2.8,9 3,4.6 10.6,2.4! 10,0! -2.6,0! -1.8,8 -3.6,20 -3.8,32', true);
      if (!o.robe) { s.on(f.legB).shape(shift(leg, -4, 0), tint(o.hose, .76), C.ink, { a: 90, couch: null }); s.on(f.legF).shape(shift(leg, 4, 0), o.hose, C.ink, { a: 90, couch: null }); }
      else { s.on(f.legF).shape(P('-8,5! 2,5! 8,2.4! 7,0! -9,0!', true), o.hose, C.ink, { a: 0, couch: null }); s.shape(P('2,5! 11,5! 17,2.4! 16,0! 2,0!', true), o.hose, C.ink, { a: 0, couch: null }); }
      const t = o.robe ? '-9,77 -10.6,66 -9,55! -13,30 -16,5! -4,3 6,5 17,3.6! 13,30 9,55! 10,66 8,77 0,80' : '-9,77 -10.6,66 -8.8,55! -13,44 -16,34! -8,31.6 -1,35 7,31.6 17,34.6! 13,44 9,55! 10,66 8,77 0,80';
      s.on(f.body).shape(P(t, true), o.tunic, C.ink, { a: 90 });
      const b = o.robe ? 6 : 36;
      s.line(P(`-4,53 -6,${(53 + b) / 2} -8,${b}`), o.trim, { w: W * .75 }).line(P(`1,53 1,${(53 + b) / 2} 0,${b + 1}`), o.trim, { w: W * .75 }).line(P(`5,53 8,${(53 + b) / 2} 9,${b}`), o.trim, { w: W * .75 });
      s.line([[-9, 55], [9, 55]], o.trim, { w: W * 1.1 }).line(P(o.robe ? '-15,8 -4,6 6,8 16,7' : '-15,36.6 -8,34.4 -1,37.6 7,34.4 16,37.4'), o.trim, { w: W * .9 });
    }
    s.on(f.body).line(shift(P('-3,79 2,75 7,78'), 0, dy), o.trim, { w: W });
    f.head = head(s, f, f.body, 0, dy, o);
    if (!o.noArms) f.nearArm = arm(s, f, f.body, 1, dy, sl, o.trim, o.nearItem);
  });
  const p = { far: .9, farLo: .7, near: .7, nearLo: .9, talk: .5, ...(o.pose || {}) };
  f.pose = p;
  f.anim = (t, ctx) => {
    const g = p.talk;
    f.head.r = .05 * Math.sin(t * .9) + g * .07 * Math.sin(t * 2.3 + 1) + (p.head || 0);
    f.body.r = .018 * Math.sin(t * .7) + (p.lean || 0);
    if (f.nearArm) {
      f.nearArm.up.r = p.near + g * .24 * Math.sin(t * 1.27) + .03 * Math.sin(t * .6); f.nearArm.lo.r = p.nearLo + g * .36 * Math.sin(t * 1.9 + .8);
      f.farArm.up.r = p.far + g * .20 * Math.sin(t * 1.13 + 2); f.farArm.lo.r = p.farLo + g * .30 * Math.sin(t * 1.63 + 3);
    }
    if (p.walk && f.legB) { const a = t * p.walk; const st = p.stride || .42; f.legF.r = st * Math.sin(a); f.legB.r = -st * Math.sin(a); root.ty = Math.abs(Math.cos(a)) * 2.5 * st / .42; }
    p.extra && p.extra(t, f, ctx);
  };
  return f;
}

// ---------------------------------------------------------------- things to hold

const spoonShape = P('-1.6,0! 1.6,0! 1.2,20 1.4,38 5.6,44 6.4,52 3,59 0,60.4 -3,59 -6.4,52 -5.6,44 -1.4,38 -1.2,20', true);
/** The teaspoon, handle at (x, y), pointing along angle a (degrees from up). */
function spoon(s, x, y, len = 1, a = 0) {
  const c = Math.cos(a * Math.PI / 180) * len, n = Math.sin(a * Math.PI / 180) * len, q = p => p.map(v => [x + v[0] * c + v[1] * n, y - v[0] * n + v[1] * c]);
  s.fill(q(spoonShape), C.gold, { a: 90 - a, mat: 1, w: W * .8, z: .003 }).line(q(spoonShape), tint(C.gold, .8), { closed: true, mat: 1, w: W * .8, z: .004 });
  s.line(q(P('0,45 -3.4,50 0,56 3.4,50 0,45')), C.brown, { w: W * .5, z: .0055 });
}
/** Insulin's key. */
function key(s, x, y, len = 1, a = 0, col = C.gold) {
  const c = Math.cos(a * Math.PI / 180) * len, n = Math.sin(a * Math.PI / 180) * len, q = p => p.map(v => [x + v[0] * c + v[1] * n, y - v[0] * n + v[1] * c]);
  const o = { mat: 1, w: W, z: .004 };
  s.line(q([[0, -10], [0, 26]]), col, o).line(q([[1.4, -10], [1.4, 26]]), col, o).line(q(circle(.7, -16, 6, 6, 14)), col, { ...o, closed: true });
  s.line(q([[1, 25], [9, 25]]), col, o).line(q([[1, 21], [7, 21]]), col, o).line(q([[1, 17.4], [9, 17.4]]), col, o);
}
function scroll(s, x, y) { s.shape(shift(P('-3,-10! 14,-8! 15,12! -2,10!', true), x, y), C.cream, C.ink, { a: 5, couch: null, z: .003, oz: .004 }); for (let i = 0; i < 4; i++) s.stitch(x + 1, y - 5 + i * 4, x + 11, y - 4 + i * 4, C.navy, W * .5, .0055); }
/** Held in a hand whose arm is raised about 110 degrees; the hand's own axis points down in local space. */
function sceptre(s, x, y) { s.line([[x + 20, y - 18], [x - 20, y + 10]], C.gold, { mat: 1, z: .004 }).line([[x + 20, y - 16], [x - 20, y + 12]], C.gold, { mat: 1, z: .004 }).bead(x + 24, y - 20, .0075, C.gold); }

// ---------------------------------------------------------------- beasts

/** A horse, with optional rider. Gallops at `speed`. */
function horse(s, x, y, o = {}, k = .00245) {
  const f = s.place(x, y, k, o.flip), root = f.part(null, 0, 30), col = o.col || C.teal, far = o.far || C.rust, out = C.ink; f.root = root;
  const rearU = P('-48,46 -28,45 -29,32 -35,20! -42,21! -45,31', true), rearL = P('-42.4,23! -34.4,22! -36,12 -34,4! -41,4! -42,12', true), hoofR = P('-34,4.6! -30.6,0! -41.4,0! -41,4.6!', true);
  const forU = P('19,43 37,45 34,28 31,20! 25,20! 23,30', true), forL = P('25,22! 31.4,22! 30,11 31,4! 25,4! 26,11', true), hoofF = P('31,4.6! 34.4,0! 24.6,0! 25,4.6!', true);
  f.legs = [];
  const leg = (rear, dx, c) => {
    const u = f.part(root, (rear ? -38 : 28) + dx, 42), l = f.part(u, (rear ? -38 : 28) + dx, 21), q = p => shift(p, dx, 0);
    s.on(l).shape(q(rear ? rearL : forL), c, out, { a: 90, couch: null }).shape(q(rear ? hoofR : hoofF), C.navy, out, { a: 0, couch: null });
    s.on(u).shape(q(rear ? rearU : forU), c, out, { a: 85, couch: null }); f.legs.push({ u, l, rear, far: dx > 0 });
  };
  s.job(x, () => {
    leg(true, 11, far); leg(false, 9, far);
    f.tail = f.part(root, -44, 52); s.on(f.tail).loft(P('-42,56 -56,55 -66,40 -64,22 -70,10'), P('-42,50 -52,48 -58,36 -56,20 -60,8'), (t, u, r) => r & 1 ? far : tint(far, .8), { seg: .02 });
    leg(true, 0, col); leg(false, 0, col);
    f.neck = f.part(root, 34, 52);
    s.on(root).shape(P('-40,59 -47,52 -48,42 -40,35 -20,31 8,30 26,33 37,42 42,54! 32,64! 18,59 0,57 -20,60', true), col, out, { a: 0, couch: tint(far, .9) });
    s.on(f.neck).shape(P('22,60! 34,38! 42,50 52,62 62,58 70,53! 75,55 75.6,60 70,68 60,78 54.6,83! 52,90! 49,82 38,75', true), col, out, { a: 40, couch: null });
    s.stitch(60, 71, 63, 71, C.ink, W, .003).stitch(72, 59, 73.4, 60.4, C.ink, W * .7, .003).line(P('66,55 70,57.6 74,56.6'), C.red, { w: W * .6 });
    for (let i = 0; i < 9; i++) { const t = i / 8, mx = lerp(24, 50, t), my = lerp(63, 84, t) + Math.sin(t * 3) * 2; s.stitch(mx, my, mx - 7, my + 1 - t * 2, far, W, .003); }
    s.line(P('70,56 62,66 57,78'), C.red, { w: W * .7, z: .003 }).line(P('68,58 48,60 22,72'), C.red, { w: W * .6, z: .003 });
    if (o.rider) {
      const r = o.rider;
      f.rider = f.part(root, 0, 58);
      s.on(root).shape(P('-14,60! 14,60! 12,52! -12,52!', true), C.ochre, out, { a: 0, couch: null, z: .002, oz: .003 });
      f.rf = arm(s, f, f.rider, -1, 21, tint(r.tunic, .78), r.trim, r.farItem);
      s.on(root).shape(P('-5,62! 8,62! 14,48 13,38 13,32! 20,29! 19,26! 6,26! 7,38 2,48', true), r.hose, out, { a: 80, couch: null, z: .002, oz: .003 });
      s.on(f.rider).shape(shift(P('-9,77 -11,66 -9,52! -13,38! 0,34 14,38! 9,52! 10,66 8,77 0,80', true), 0, 20), r.tunic, out, { a: 90, z: .002, oz: .003 });
      if (r.mail) for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) s.line(circle(-6 + j * 4 + (i & 1) * 2, 60 + 20 - 8 + i * 5, 2, 2, 7), C.grey, { closed: true, w: W * .5, z: .004 });
      s.line([[-9, 74], [9, 74]], r.trim, { z: .004 });
      f.head = head(s, f, f.rider, 0, 20, r);
      if (r.back) r.back(s, f);
      f.rn = arm(s, f, f.rider, 0, 20, r.tunic, r.trim, r.nearItem);
    }
  });
  const sp = o.speed ?? 5.2;
  f.anim = (t) => {
    const a = t * sp; root.ty = 3.5 * Math.sin(a * 1) + 3; root.r = .05 * Math.sin(a + .9);
    for (const l of f.legs) { const ph = a + (l.rear ? 0 : 2.4) + (l.far ? .75 : 0); l.u.r = .62 * Math.sin(ph) * (l.rear ? 1 : 1) + (l.rear ? .05 : .12); l.l.r = l.rear ? -.45 + .50 * Math.sin(ph - 1.3) : -.42 + .55 * Math.sin(ph - 1.5); }
    f.tail.r = -.35 + .22 * Math.sin(a * 1 + 2); f.neck.r = .09 * Math.sin(a + 2.2);
    if (f.rider) { f.rider.r = -.04 + .06 * Math.sin(a + 3); f.head.r = .07 * Math.sin(a + 3.6); f.rf.up.r = 1.0 + .1 * Math.sin(a); f.rf.lo.r = .75; f.rn.up.r = (o.rider.arm ?? 1.9) + .16 * Math.sin(a + 1); f.rn.lo.r = (o.rider.fore ?? .8) + .1 * Math.sin(a + 2); }
    o.extra && o.extra(t, f);
  };
  return f;
}

/** A longship on the waterline. Crew hold keys. */
function ship(s, x, y, o = {}, k = .00265) {
  const f = s.place(x, y, k, o.flip), root = f.part(null, 0, 0), out = C.ink; f.root = root;
  const sheer = [], keel = [], N = 24, half = o.half || 82;
  for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, a = Math.abs(u); sheer.push([u * half, 6 + 23 * a ** 3.2]); keel.push([u * (half - 5), -17 + 32 * a ** 3.4]); }
  const cols = o.cols || [C.ochre, C.red, C.teal, C.buff, C.navy];
  const crew = o.crew ?? 5, stripes = o.stripes || [C.red, C.buff, C.teal, C.ochre, C.red, C.buff, C.teal];
  s.job(x - half * k * .5, () => {
    s.on(root).loft([[-2, 0], [-1.6, 92]], [[2, 0], [1.6, 92]], C.brown, { rows: 3 });
    s.line([[0, 90], [-half * .86, 20]], C.brown, { w: W * .5 }).line([[0, 90], [half * .86, 20]], C.brown, { w: W * .5 });
    if (o.sail !== false) {
      f.sail = f.part(root, 0, 88);
      s.on(f.sail).loft([[-34, 88], [34, 88]], [[-34, 85.4], [34, 85.4]], C.brown, { rows: 2 });
      s.loft(P('-32,85 -26,66 -16,48 -8,32'), P('32,85 36,66 34,48 24,32'), t => stripes[Math.min(stripes.length - 1, t * stripes.length | 0)], { seg: .022 });
      s.line(P('-32,85! 0,84 32,85! 36,66 34,48 24,32! 6,29 -8,32! -16,48 -26,66', true), out, { closed: true });
      if (o.emblem) o.emblem(s, 5, 58);
    }
  });
  f.crew = [];
  for (let i = 0; i < crew; i++) {
    const u = crew > 1 ? i / (crew - 1) * 2 - 1 : 0, cx = u * half * .58 + 2, cy = 6 + 23 * Math.abs(cx / half) ** 3.2, tu = pick([C.teal, C.ochre, C.rust, C.sage, C.navy]);
    s.job(x + cx * k, () => {
      const m = f.part(root, cx, cy);
      s.on(m).shape(shift(P('-10,0! -10,12 -6,20 0,22 7,20 10,12 10,0!', true), cx, cy), tu, out, { a: 90, couch: null });
      const h = head(s, f, m, cx, cy - 58, { hair: pick(HAIR), tash: rnd() < .5, hat: rnd() < .3 ? 'helm' : null });
      const a = i % 2 === 0 && o.keys !== false ? arm(s, f, m, cx - 3, cy - 58, tu, C.ochre, (hx, hy) => key(s, hx, hy - 6, .8, 180)) : null;
      f.crew.push({ m, h, a, p: rnd() * 6 });
    });
  }
  s.job(x, () => {
    s.on(root).loft(sheer, keel, (t) => cols[Math.min(cols.length - 1, t * cols.length | 0)], { seg: .034 });
    s.line(sheer, out, { z: .003 }).line(keel, out, { z: .003 });
    for (let j = 1; j < cols.length; j++) s.line(sheer.map((p, i) => [lerp(p[0], keel[i][0], j / cols.length), lerp(p[1], keel[i][1], j / cols.length)]), out, { w: W * .5, z: .003 });
  });
  s.job(x + half * k, () => {
    f.prow = f.part(root, half, 28);
    s.on(f.prow).shape(P('-5,-3! -1,8 0,18 4,28 12,31 20,28 27,23! 21,22 16,18! 22,16! 15,14 11,17 8,10 5,-1!', true).map(p => [p[0] + half - 1, p[1] + 26]), o.beast || C.rust, out, { a: 60, couch: null, z: .002, oz: .003 });
    s.stitch(half + 10, 52, half + 13, 52, C.ink, W, .004).line([[half + 24, 48], [half + 33, 50], [half + 38, 46]], C.red, { w: W * .7 }).stitch(half + 5, 55, half + 1, 61, o.beast || C.rust, W, .003);
    s.on(root).shape(P('5,-3! 1,8 1,16 -4,25 -12,26 -14,19 -9,16! -7,20 -4,14 -4,-1!', true).map(p => [p[0] - half + 1, p[1] + 26]), o.beast || C.rust, out, { a: 100, couch: null, z: .002, oz: .003 });
  });
  s.job(x, () => {
    const n = 7; f.oars = [];
    for (let i = 0; i < n; i++) {
      const sx = (i / (n - 1) * 2 - 1) * half * .66, sy = 5 + 23 * Math.abs(sx / half) ** 3.2, c = pick([C.red, C.ochre, C.teal, C.navy, C.buff]);
      if (o.oars) { const p = f.part(root, sx, sy - 4); s.on(p).line([[sx, sy - 4], [sx - 14, sy - 36]], C.brown, { w: W * .8, z: .003 }).shape([[sx - 13, sy - 33], [sx - 17, sy - 34], [sx - 20, sy - 46], [sx - 14, sy - 45]], C.brown, out, { a: 70, couch: null, z: .003, oz: .004, ow: W * .5 }); f.oars.push(p); }
      s.on(root); const ci = circle(sx, sy - 1, 9, 9, 16); s.shape(ci, c, out, { a: i * 40, couch: null, z: .003, oz: .0045 }).bead(sx, sy - 1, .0038, C.gold);
    }
  });
  f.anim = (t, ctx) => {
    const X = ctx.ox + x, st = ctx.time;
    f.dy = Loom.sea(X, st) * .95; f.rot = Loom.seaSlope(X, st) * .75;
    if (o.drift) f.dx = o.drift(t);
    if (f.sail) { f.sail.sx = 1 + .05 * Math.sin(t * .8); f.sail.r = .03 * Math.sin(t * .8 + 1); f.sail.sy = 1 + .02 * Math.sin(t * 1.3); }
    f.prow.r = .06 * Math.sin(t * 1.3);
    for (const c of f.crew) { c.m.ty = Math.sin(t * 1.4 + c.p); c.h.r = .09 * Math.sin(t * 1.1 + c.p * 2); if (c.a) { c.a.up.r = 2.35 + .16 * Math.sin(t * 1.7 + c.p); c.a.lo.r = .45 + .2 * Math.sin(t * 1.7 + c.p + 1); } }
    f.oars.forEach((p, i) => { p.r = .35 * Math.sin(t * 1.7 + i * .12); });
  };
  return f;
}

/** Sea serpent: humps through the water. */
function serpent(s, x, y, k = .0027) {
  const f = s.place(x, y, k), humps = []; const cols = [C.green, C.teal, C.ochre, C.green];
  const arc = (cx, r, r2) => [circle(cx, 0, r, r * 1.25, 40).slice(0, 21), circle(cx, 0, r2, r2 * 1.15, 40).slice(0, 21)];
  [[-78, 20], [-34, 26], [16, 30]].forEach(([cx, r], i) => s.job(x + cx * k, () => {
    const p = f.part(null, cx, 0), [A, B] = arc(cx, r, r - 12); humps.push(p);
    s.on(p).loft(shift(A, 0, -12), shift(B, 0, -12), (t, u) => (u * 9 | 0) & 1 ? cols[i] : C.ochre).line(shift(A, 0, -12), C.ink).line(shift(B, 0, -12), C.ink);
    for (let j = 2; j < 19; j += 2) { const q = A[j]; s.stitch(q[0], q[1] - 12, cx + (q[0] - cx) * 1.2, (q[1]) * 1.16 - 12, C.red, W, .003); }
  }));
  s.job(x + 70 * k, () => {
    const p = f.part(null, 66, -10), h = f.part(p, 74, 48); f.h = h; humps.push(p);
    s.on(p).loft(P('56,-14 52,14 58,36 70,52'), P('72,-14 70,12 74,28 84,38'), (t, u) => (u * 6 | 0) & 1 ? C.green : C.ochre).line(P('56,-14 52,14 58,36 70,52'), C.ink).line(P('72,-14 70,12 74,28 84,38'), C.ink);
    s.on(h).shape(P('66,50 70,60 80,64 94,58 106,50! 96,49 90,45! 102,42! 88,37 78,36! 70,42', true), C.green, C.ink, { a: 20, couch: null, z: .002, oz: .003 });
    s.shape(circle(80, 55, 3.4, 3.4, 10), C.white, C.ink, { a: 0, couch: null, z: .004, oz: .005, ow: W * .6 }).stitch(80, 54.4, 81, 55.4, C.ink, W, .006);
    s.line(P('96,46 108,46 114,50'), C.red, { w: W * .8 }).line(P('108,46 115,42'), C.red, { w: W * .8 }).line(P('74,62 70,72 62,74'), C.ochre).line(P('78,64 78,75 72,80'), C.ochre);
  });
  f.anim = (t) => { humps.forEach((p, i) => { p.ty = 7 * Math.sin(t * 1.1 - i * .9); p.tx = 2 * Math.cos(t * 1.1 - i * .9); }); f.h.r = .12 * Math.sin(t * .9); };
  return f;
}

function snail(s, x, y, k = .0027, o = {}) {
  const f = s.place(x, y, k, o.flip), root = f.part(null, 0, 0), sh = f.part(root, -8, 14), hd = f.part(root, 26, 10);
  s.job(x, () => {
    s.on(root).shape(P('-44,0! -30,8 -8,12 16,10 26,16 32,28 40,30 45,25 44,16 38,4 28,0!', true), C.buff, C.ink, { a: 10, couch: null });
    s.on(hd).line(P('40,28 44,38 48,42'), C.ink).line(P('36,29 37,40 40,45'), C.ink).bead(48.6, 43, .0048, C.navy, .5).bead(40.4, 46.4, .0048, C.navy, .5).stitch(41, 18, 45, 20, C.red, W * .7);
    s.on(sh).line(circle(-8, 28, 25.5, 23.6, 26), C.ink, { closed: true }).fill(circle(-8, 28, 25, 23, 26), t => [C.rust, C.ochre, C.rust, C.teal][(t * 9 | 0) % 4], { a: 20 });
    const sp = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU * 2.6, r = 25 * (1 - i / 66); sp.push([-8 + Math.cos(a - .9) * r, 28 + Math.sin(a - .9) * r * .93]); }
    s.line(sp, C.ink, { w: W * 1.1 });
  });
  f.anim = (t) => { root.sx = 1 + .05 * Math.sin(t * 1.6); root.tx = (o.crawl ? o.crawl(t) : 0); hd.r = .12 * Math.sin(t * 1.1); sh.r = .04 * Math.sin(t * 1.6 + 1); if (o.y) f.dy = o.y(t); };
  return f;
}

function fish(s, x, y, col = C.teal, k = .0022, flip = false) {
  const f = s.place(x, y, k, flip), b = f.part(null, 0, 0), tl = f.part(b, -20, 0);
  s.job(x, () => {
    s.on(tl).shape(P('-18,0! -34,11! -31,0! -34,-11!', true), tint(col, .8), C.ink, { a: 0, couch: null, w: W * .85, ow: W * .7 });
    s.on(b).shape(P('-20,0 -6,10 10,10 24,1! 10,-9 -6,-9', true), col, C.ink, { a: 0, couch: null, w: W * .85, ow: W * .7 }).stitch(14, 3, 16, 3, C.ink, W * .8).line(P('7,8 4,0 7,-7'), C.ink, { w: W * .6 });
  });
  f.anim = t => { b.r = .12 * Math.sin(t * 1.4); tl.r = .5 * Math.sin(t * 5); b.tx = 5 * Math.sin(t * .5); b.ty = 3 * Math.sin(t * .9); };
  return f;
}

function bird(s, x, y, col = C.teal, k = .0022, o = {}) {
  const f = s.place(x, y, k, o.flip), b = f.part(null, 0, 0), w = f.part(b, 0, 6);
  s.job(x, () => {
    s.on(b).shape(P('-34,-2! -16,4 -4,11 10,12 17,17 24,15! 31,13! 24,10! 20,2 6,-5 -10,-5', true), col, C.ink, { a: 15, couch: null, w: W * .85, ow: W * .7 }).stitch(20, 13.6, 21.6, 13.6, C.ink, W * .8);
    if (!o.fly) s.stitch(2, -4, 0, -14, C.red, W * .7).stitch(8, -3, 8, -14, C.red, W * .7);
    s.on(w).shape(P('8,8! -4,24 -22,34! -18,18 -10,6!', true), o.wing || C.ochre, C.ink, { a: 65, couch: null, w: W * .85, ow: W * .7, z: .002, oz: .003 });
  });
  f.anim = t => { w.r = o.fly ? .5 * Math.sin(t * 7) : .06 * Math.sin(t * 1.7) + .5 * Math.max(0, Math.sin(t * .7)) ** 16 * Math.sin(t * 22); b.ty = o.fly ? 5 * Math.sin(t * 7 + 2) : 0; w.sy = o.fly ? 1 - .5 * (.5 + .5 * Math.sin(t * 7)) : 1; if (o.path) o.path(t, f); };
  return f;
}

/** Border lion, tongue out, tail through its legs. */
function lion(s, x, y, col, k, flip) {
  const f = s.place(x, y, k, flip), b = f.part(null, 0, 0), tl = f.part(b, -26, 14), h = f.part(b, 20, 18);
  s.job(x, () => {
    const o = { a: 10, couch: null, w: W * .85, ow: W * .7 };
    s.on(tl).line(P('-26,14 -38,20 -36,32 -26,30 -22,38'), col, { w: W }).bead(-21, 39, .004, C.red, .1);
    s.on(b).shape(P('-28,16 -10,17 8,18 20,24 26,12 20,4 22,-14! 14,-14! 12,0 -12,2 -14,-14! -22,-14! -20,0 -30,6', true), col, C.ink, o);
    s.on(h).shape(P('14,16 12,30 20,36! 24,33 32,32 38,26! 32,24! 36,20! 26,17 22,12', true), tint(col, 1.12), C.ink, o).stitch(28, 28, 30, 28, C.ink, W * .8).line(P('34,22 42,22 45,26'), C.red, { w: W * .7 });
  });
  f.anim = t => { tl.r = .25 * Math.sin(t * 1.2); h.r = .1 * Math.sin(t * .8); };
  return f;
}

function rabbit(s, x, y, col, k, flip) {
  const f = s.place(x, y, k, flip), b = f.part(null, 0, -10), e = f.part(b, 20, 22);
  s.job(x, () => {
    const o = { a: 30, couch: null, w: W * .85, ow: W * .7 };
    s.on(e).shape(P('17,22! 8,40 12,44 20,30 23,24!', true), tint(col, .85), C.ink, o);
    s.on(b).shape(P('-24,-2 -20,12 -4,17 10,16 18,25 28,24 33,17! 27,12 20,8 20,-8 26,-13! 14,-13! 10,-2 -2,-4 2,-13! -20,-13! -26,-8', true), col, C.ink, o).stitch(25, 19.6, 27, 19.6, C.ink, W * .8).bead(-27, 3, .0055, C.white, 0);
  });
  f.anim = t => { const j = Math.max(0, Math.sin(t * .9)) ** 10; b.ty = 9 * j; b.r = .14 * j; e.r = .14 * Math.sin(t * 2.1); };
  return f;
}

// ---------------------------------------------------------------- places

function tower(s, x, y, w, h, o = {}, k = .0027) {
  const f = s.place(x, y, k); const cols = o.cols || [C.buff, C.sage, C.rust];
  s.job(x, () => {
    s.shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], cols[0], C.ink, { a: 0 });
    const rows = Math.floor(h / 13); for (let r = 1; r < rows; r++) { s.line([[-w / 2, r * 13], [w / 2, r * 13]], cols[1], { w: W * .6 }); for (let c = 0; c < w / 12; c++) { const cx = -w / 2 + (c + (r & 1 ? .5 : 1)) * 12; if (cx < w / 2 - 2) s.stitch(cx, r * 13 - 12, cx, r * 13 - 1, cols[1], W * .6); } }
    if (o.arch !== false) s.shape(P(`${-w * .22},0! ${-w * .22},${h * .34} 0,${h * .5} ${w * .22},${h * .34} ${w * .22},0!`, true), o.dark || C.navy, C.ink, { a: 90, couch: null, z: .002, oz: .003 });
    if (o.roof === 'crenel') { const n = 5; for (let i = 0; i < n; i++) { const a = -w / 2 - 3 + i * (w + 6) / n; if (i % 2 === 0) s.shape([[a, h], [a + (w + 6) / n, h], [a + (w + 6) / n, h + 11], [a, h + 11]], cols[2], C.ink, { a: 90, couch: null }); } }
    else if (o.roof === 'dome') { s.shape(P(`${-w / 2 - 3},${h}! ${-w / 2},${h + w * .45} 0,${h + w * .7}! ${w / 2},${h + w * .45} ${w / 2 + 3},${h}!`, true), (t) => (t * 8 | 0) & 1 ? cols[2] : tint(cols[2], 1.25), C.ink, { a: 0 }); s.line([[0, h + w * .7], [0, h + w * .7 + 14]], C.gold, { mat: 1 }).bead(0, h + w * .7 + 17, .006); }
    else s.shape([[-w / 2 - 5, h], [0, h + w * .8], [w / 2 + 5, h]], (t) => (t * 7 | 0) & 1 ? cols[2] : tint(cols[2], .75), C.ink, { a: 0, couch: null });
  });
  return f;
}

/** Arcaded hall, like the ones kings sit in. */
function hall(s, x, y, w, h, o = {}, k = .0027) {
  const f = s.place(x, y, k), cols = o.cols || [C.teal, C.rust, C.ochre];
  s.job(x - w * k / 2, () => {
    for (const sx of [-1, 1]) { const c = sx * w / 2; s.shape([[c - 5, 0], [c + 5, 0], [c + 5, h], [c - 5, h]], cols[2], C.ink, { a: 90 }); for (let i = 1; i < h / 9; i++) s.stitch(c - 5, i * 9, c + 5, i * 9 + 4, cols[1], W * .7); s.shape([[c - 8, h], [c + 8, h], [c + 8, h + 6], [c - 8, h + 6]], C.buff, C.ink, { a: 0, couch: null }); }
  });
  s.job(x, () => {
    const a = [], b = []; for (let i = 0; i <= 20; i++) { const u = i / 20 * 2 - 1; a.push([u * (w / 2 + 8), h + 6 + 20 * Math.sqrt(1 - u * u * .92)]); b.push([u * (w / 2 - 4), h + 4 + 12 * Math.sqrt(1 - u * u)]); }
    s.loft(a, b, (t, u) => (u * 16 | 0) & 1 ? cols[0] : cols[1], { seg: .012 }).line(a, C.ink).line(b, C.ink);
    for (const sx of [-1, 1]) { const c = sx * (w / 2 + 2); s.shape([[c - 7, h + 8], [c + 7, h + 8], [c + 6, h + 26], [c - 6, h + 26]], C.buff, C.ink, { a: 90, couch: null }).shape([[c - 9, h + 26], [c, h + 42], [c + 9, h + 26]], cols[1], C.ink, { a: 0, couch: null }); }
  });
  return f;
}

/** Interlaced tree, the scene divider. */
function tree(s, x, y, h = 105, o = {}, k = .0027) {
  const f = s.place(x, y, k, o.flip), root = f.part(null, 0, 0), top = f.part(root, 0, 46 * h / 105), a = o.col || C.green, b = o.col2 || C.ochre;
  s.job(x, () => {
    s.on(root).loft(P('-9,0! -4,12 -4,30 -7,50'), P('9,0! 4,12 4,30 7,50'), (t, u, r) => r % 3 === 1 ? a : b, { seg: .02 }).line(P('-9,0! -4,12 -4,30 -7,48'), C.ink).line(P('9,0! 4,12 4,30 7,48'), C.ink);
    s.on(top); const q = h / 105;
    const br = [['-6,42 -16,56 -8,70 8,72 18,84 10,97 -2,94', a], ['6,42 16,56 8,70 -8,72 -20,84 -14,97 -2,99', b], ['-7,48 -26,52 -36,64 -30,76 -20,72', b], ['7,48 26,52 36,64 32,77 21,73', a], ['0,44 0,60 -5,80 2,100 0,106', b]];
    for (const [p, c] of br) { const l = P(p).map(v => [v[0] * q, 4 + v[1] * q]); s.line(shift(l, -1.5, 0), C.ink, { w: W * .6 }).line(l, c, { w: W * 1.25, z: .0025 }).line(shift(l, 1.7, 0), tint(c, .7), { w: W * .7 }); }
    const leaf = (lx, ly, r, c) => { const cs = Math.cos(r), sn = Math.sin(r), l = P('0,0! 6,5 14,0! 6,-5', true).map(v => [(lx + v[0] * cs - v[1] * sn) * q, 4 + (ly + v[0] * sn + v[1] * cs) * q]); s.shape(l, c, C.ink, { a: r * 57.3, couch: null, w: W * .85, ow: W * .55, z: .003, oz: .004 }); };
    [[-20, 72, 3.4, a], [21, 73, -.3, b], [-2, 94, 2.4, a], [-2, 99, .4, b], [0, 106, 1.57, a], [-30, 76, 2, a], [32, 77, 1.1, b], [-36, 63, 3.2, b], [36, 63, 0, a], [18, 85, .3, a], [-20, 85, 2.9, b]].forEach(l => leaf(...l));
  });
  f.anim = t => { root.r = .012 * Math.sin(t * .8); top.r = .035 * Math.sin(t * .8 + .6); };
  return f;
}

/** Ground: rows of thread under a scene. */
function mound(s, x0, x1, yTop, yBot, cols = [C.sage, C.green, C.ochre], bumps = 5) {
  const fig = s.fig; s.fig = null; s.pt = 0; const A = [], B = [], n = 40;
  for (let i = 0; i <= n; i++) { const u = i / n, e = Math.min(1, Math.min(u, 1 - u) * 5.5), r = Math.sqrt(Math.max(0, 1 - (1 - e) ** 2)); A.push([lerp(x0, x1, u), lerp(yBot, yTop, r) + Math.sin(u * bumps * TAU) * .004]); B.push([lerp(x0, x1, u) , yBot]); }
  s.job(x0, () => { s.loft(A, B, (t, u) => cols[(t * 9 + Math.sin(u * 9) * .8 + 9 | 0) % cols.length], { seg: .04 }).line(A, C.ink); }, { dur: 1 }); s.fig = fig;
}

/**
 * An islet of Langerhans. Beta cells blue-green, alpha red, delta gold. The cells are a real excitable
 * network: neighbours are coupled, so firing spreads across the island as waves of light.
 */
function islet(s, x0, x1, yTop, yBot, o = {}) {
  const cells = [], R = .0245, cx = (x0 + x1) / 2, hw = (x1 - x0) / 2;
  const topAt = x => { const e = Math.max(0, 1 - Math.abs((x - cx) / hw) ** 16); return yBot + (yTop - yBot) * Math.sqrt(e); };
  for (let r = 0, y = yTop - R * .8; y > yBot; y -= R * 1.62, r++) for (let x = x0 + (r & 1 ? R : 0); x < x1; x += R * 1.98) {
    const px = x + (rnd() - .5) * R * .5, py = y + (rnd() - .5) * R * .4; if (py + R * .4 <= topAt(px)) cells.push({ x: px, y: py, r: R * (.88 + rnd() * .26) });
  }
  const f = s.place(0, 0, 1);
  const max = Math.min(cells.length, 250 - s.np - (o.reserve ?? 90));
  cells.sort((a, b) => a.x - b.x);
  cells.forEach((c, i) => {
    const q = rnd(); c.type = q < .66 ? 'b' : q < .90 ? 'a' : 'd';
    const col = o.silent ? null : c.type === 'b' ? mixc(C.teal, C.sky, rnd() * .55) : c.type === 'a' ? mixc(C.red, C.rust, rnd()) : C.ochre;
    c.v = -1.2 + rnd() * .3; c.w = -.6 + rnd() * .2; c.g = 0;
    s.job(c.x, () => {
      c.part = i % Math.ceil(cells.length / max) === 0 || cells.length <= max ? f.part(null, c.x, c.y) : (cells[i - 1] && cells[i - 1].part) || f.part(null, c.x, c.y);
      const n = 9, ph = rnd() * 6, poly = spline(Array.from({ length: n }, (_, j) => { const a = j / n * TAU, rr = c.r * (.93 + .1 * Math.sin(a * 3 + ph)); return { x: c.x + Math.cos(a) * rr * 1.03, y: c.y + Math.sin(a) * rr * .95 }; }), true, 3);
      s.on(c.part);
      if (col) s.fill(poly, col, { a: rnd() * 180, couch: null, z: .0010 });
      s.line(poly, o.silent ? C.grey : c.type === 'b' ? C.navy : C.ink, { closed: true, w: W * .78, z: .0022 });
      const nx = c.x + (rnd() - .5) * c.r * .5, ny = c.y + (rnd() - .5) * c.r * .5;
      if (!o.silent) for (let j = -1; j <= 1; j++) s.raw(nx - .0044, ny + j * .0036, nx + .0044, ny + j * .0036, W * .8, .0032, c.type === 'a' ? C.buff : c.type === 'd' ? C.red : C.navy);
    });
  });
  const pace = pick(cells);                          // waves start from a pacemaker patch
  for (const c of cells) c.bias = .10 - .26 * Math.min(1, Math.hypot(c.x - pace.x, c.y - pace.y) / .42);
  for (const c of cells) c.nb = cells.filter(d => d !== c && Math.hypot(d.x - c.x, d.y - c.y) < R * 2.6);
  f.cells = cells;
  let acc = 0;
  f.anim = (t, ctx) => {
    if (o.silent) return;
    // FitzHugh-Nagumo with gap junctions. Sugar excites beta cells; its absence excites alpha cells.
    acc = Math.min(acc + ctx.dt * 9, 4); const g = o.sugar ?? 90, h = .16;
    const Ib = .24 + .22 * Math.min(1, Math.max(0, (g - 78) / 60)), Ia = .26 + .22 * Math.min(1, Math.max(0, (96 - g) / 30));
    while (acc > h) {
      acc -= h;
      for (const c of cells) { let L = 0; for (const d of c.nb) L += (d.v - c.v) * (d.type === c.type ? 1 : .12); c.dv = c.v - c.v ** 3 / 3 - c.w + (c.type === 'b' ? Ib : c.type === 'a' ? Ia : .33) + c.bias + .11 * L + (rnd() - .5) * 1.2; c.dw = .06 * (c.v + .7 - .8 * c.w); }
      for (const c of cells) { c.v += c.dv * h; c.w += c.dw * h; }
    }
    for (const c of cells) { const a = Math.max(0, Math.min(1, (c.v + .1) / 1.7)); c.g += (a - c.g) * Math.min(1, ctx.dt * 9); if (c.part) { c.part.g = c.g * (c.type === 'b' ? .62 : .42); c.part.sx = c.part.sy = 1 + .055 * c.g + .012 * Math.sin(t + c.x * 60); } }
  };
  f.topAt = topAt; return f;
}

window.Art = { C, W, P, Sewer, Figure, circle, shift, resample, spline, lerp, pick, tint, mixc, rnd, TAU, textWidth, lettering, person, horse, ship, serpent, snail, fish, bird, lion, rabbit, tower, hall, tree, mound, islet, spoon, key, scroll, sceptre, head, arm, spoonShape };
})();
