// A mason's kit: parts with a birth, a death and a height, made of boxes, rings, roofs and columns.
import { gl, buffer, vao, texture } from './gl.js';

export const M = { MARBLE: 0, BRICK: 1, TILE: 2, STONE: 3, TUFA: 4, GOLD: 5, LEAD: 6, PLASTER: 7, WOOD: 8, ARCADE: 9, BRICKARCH: 10, DARK: 11, SAND: 12, EARTH: 13, AWNING: 14, WHITE: 15, WINDOWS: 16, COPPER: 17, STEEL: 18, GLASS: 19, DECK: 20, SCAFFOLD: 21, SPAN: 22, SEATS: 23, BRONZE: 24, WATER: 25, LIGHT: 26, RED: 27 };
export const FOREVER = 9999;

export class Works {
  constructor(ground) { this.ground = ground; this.n = 0; this.cap = 1 << 16; this.buf = new ArrayBuffer(this.cap * 28); this.view(); this.idx = []; this.parts = []; this.sites = []; }
  view() { this.f = new Float32Array(this.buf); this.i8 = new Int8Array(this.buf); this.u16 = new Uint16Array(this.buf); }
  /** Everything after this is laid out around (x, north), with u pointing `deg` anticlockwise from east. */
  site(name, x, north, deg = 0, opt = {}) {
    const a = deg * Math.PI / 180;
    this.x = x; this.z = -north; this.c = Math.cos(a); this.s = Math.sin(a); this.y0 = opt.y ?? this.ground(x, -north);
    this.sites.push({ name, x, z: -north, y: this.y0, r: opt.r || 90, first: this.idx.length, count: 0, b: 9999, e: -9999, top: 0, label: opt.label });
    return this;
  }
  /** A phase of building. h is how tall it gets, ruin the share that is left once it has fallen in, `gone` when even that goes. */
  part(b, dur, h, { d = FOREVER, dd = 6, ruin = 0, gone = FOREVER } = {}) {
    const s = this.sites[this.sites.length - 1]; s.b = Math.min(s.b, b); s.e = Math.max(s.e, ruin ? gone : d + dd); s.top = Math.max(s.top, h);
    this.parts.push([b, dur, d, dd, this.y0, h, ruin, gone]); this.p = this.parts.length - 1;
    return this;
  }
  vert(u, v, y, nu, nv, ny, s, t, m) {
    if (this.n >= this.cap) { this.cap *= 2; const b = new ArrayBuffer(this.cap * 28); new Uint8Array(b).set(new Uint8Array(this.buf)); this.buf = b; this.view(); }
    const o = this.n * 7, { c, s: S } = this;
    this.f[o] = this.x + c * u - S * v; this.f[o + 1] = this.y0 + y; this.f[o + 2] = this.z - (S * u + c * v); this.f[o + 3] = s; this.f[o + 4] = t;
    const l = Math.hypot(nu, nv, ny) * 1.0001 || 1, b = o * 4 + 20; this.i8[b] = 127 * (c * nu - S * nv) / l; this.i8[b + 1] = 127 * ny / l; this.i8[b + 2] = -127 * (S * nu + c * nv) / l;
    this.u16[o * 2 + 12] = m; this.u16[o * 2 + 13] = this.p;
    return this.n++;
  }
  /** Four corners [u, v, y], anticlockwise from outside, and a texture square. */
  quad(a, b, c, d, m, s0 = 0, t0 = 0, s1 = 1, t1 = 1, n) {
    n ||= (() => { const p = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], q = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]; return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; })();
    const i = this.vert(...a, ...n, s0, t0, m); this.vert(...b, ...n, s1, t0, m); this.vert(...c, ...n, s1, t1, m); this.vert(...d, ...n, s0, t1, m);
    this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3);
  }
  tri(a, b, c) { this.idx.push(a, b, c); this.sites[this.sites.length - 1].count += 3; }
  /** walls and a top; uv in metres unless bays are given */
  box(u, v, y, w, d, h, m = M.STONE, top = m, { bays = 0, rows = 1, a = 0 } = {}) {
    const c = Math.cos(a), s = Math.sin(a), P = (i, j, k) => [u + c * i * w / 2 - s * j * d / 2, v + s * i * w / 2 + c * j * d / 2, y + k * h], U = bays ? bays : w, D = bays ? Math.max(1, Math.round(bays * d / w)) : d, H = bays ? rows : h;
    this.quad(P(-1, -1, 0), P(1, -1, 0), P(1, -1, 1), P(-1, -1, 1), m, 0, 0, U, H); this.quad(P(1, 1, 0), P(-1, 1, 0), P(-1, 1, 1), P(1, 1, 1), m, 0, 0, U, H);
    this.quad(P(1, -1, 0), P(1, 1, 0), P(1, 1, 1), P(1, -1, 1), m, 0, 0, D, H); this.quad(P(-1, 1, 0), P(-1, -1, 0), P(-1, -1, 1), P(-1, 1, 1), m, 0, 0, D, H);
    if (top >= 0) this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), top, 0, 0, w, d);
    return this;
  }
  /** pitched roof with its ridge along u, and gable ends */
  gable(u, v, y, w, d, h, m = M.TILE, end = M.MARBLE, over = .6, a = 0) {
    const c = Math.cos(a), s = Math.sin(a), P = (i, j, k) => [u + c * i - s * j, v + s * i + c * j, y + k], W = w / 2 + over, D = d / 2 + over;
    this.quad(P(-W, -D, 0), P(W, -D, 0), P(W, 0, h), P(-W, 0, h), m, 0, 0, w, d / 2); this.quad(P(W, D, 0), P(-W, D, 0), P(-W, 0, h), P(W, 0, h), m, 0, 0, w, d / 2);
    for (const e of [1, -1]) { const x = e * w / 2, i = this.vert(...P(x, -e * d / 2, 0), e * c, e * s, 0, 0, 0, end); this.vert(...P(x, e * d / 2, 0), e * c, e * s, 0, d, 0, end); this.vert(...P(x, 0, h), e * c, e * s, 0, d / 2, h, end); this.tri(i, i + 1, i + 2); }
    return this;
  }
  /** half-barrel roof along u */
  barrel(u, v, y, w, d, h, m = M.LEAD, a = 0) {
    const c = Math.cos(a), s = Math.sin(a), P = (i, j, k) => [u + c * i - s * j, v + s * i + c * j, y + k]; let q = [-d / 2, 0];
    for (let k = 1; k <= 6; k++) { const t = k / 6 * Math.PI, r = [-Math.cos(t) * d / 2, Math.sin(t) * h]; this.quad(P(w / 2, q[0], q[1]), P(w / 2, r[0], r[1]), P(-w / 2, r[0], r[1]), P(-w / 2, q[0], q[1]), m, 0, 0, d / 6, w); q = r; }
    for (const e of [1, -1]) this.quad(P(e * w / 2, -e * d / 2, 0), P(e * w / 2, e * d / 2, 0), P(e * w / 2, e * d * .3, h * .8), P(e * w / 2, -e * d * .3, h * .8), M.BRICKARCH, 0, 0, 1, 1);
    return this;
  }
  hip(u, v, y, w, d, h, m = M.TILE, a = 0, flat = 0) {
    const c = Math.cos(a), s = Math.sin(a), P = (i, j, k) => [u + c * i - s * j, v + s * i + c * j, y + k], W = w / 2, D = d / 2, i = Math.min(W, D) * (1 - flat), X = W - i, Y = D - i;
    this.quad(P(-W, -D, 0), P(W, -D, 0), P(X, -Y, h), P(-X, -Y, h), m, 0, 0, w, i); this.quad(P(W, D, 0), P(-W, D, 0), P(-X, Y, h), P(X, Y, h), m, 0, 0, w, i);
    this.quad(P(W, -D, 0), P(W, D, 0), P(X, Y, h), P(X, -Y, h), m, 0, 0, d, i); this.quad(P(-W, D, 0), P(-W, -D, 0), P(-X, -Y, h), P(-X, Y, h), m, 0, 0, d, i);
    if (flat) this.quad(P(-X, -Y, h), P(X, -Y, h), P(X, Y, h), P(-X, Y, h), m, 0, 0, w, d);
    return this;
  }
  /** Surface of revolution, or part of one, between two ellipses: (ru0, rv0, y0) up to (ru1, rv1, y1). */
  ring(u, v, ru0, rv0, y0, ru1, rv1, y1, m = M.STONE, { n = 32, a0 = 0, a1 = Math.PI * 2, bays = 0, rows = 1, inside = false } = {}) {
    const L = bays ? bays : (a1 - a0) * (ru0 + rv0) / 2, H = bays ? rows : Math.hypot(y1 - y0, ru0 - ru1), e = inside ? -1 : 1; let p = null;
    for (let i = 0; i <= n; i++) {
      const t = a0 + (a1 - a0) * i / n, c = Math.cos(t), s = Math.sin(t), dy = y1 - y0, dr = ru1 - ru0, nu = c / ru0 * dy * e, nv = s / rv0 * dy * e, ny = -dr / ((ru0 + rv0) / 2) * e;
      const a = this.vert(u + ru0 * c, v + rv0 * s, y0, nu, nv, ny, i / n * L, 0, m), b = this.vert(u + ru1 * c, v + rv1 * s, y1, nu, nv, ny, i / n * L, H, m);
      if (p) { if (inside) { this.tri(a, p[0], p[1]); this.tri(a, p[1], b); } else { this.tri(p[0], a, b); this.tri(p[0], b, p[1]); } }
      p = [a, b];
    }
    return this;
  }
  cyl(u, v, y, r, h, m, n = 20, top = m, o = {}) { this.ring(u, v, r, r, y, r, r, y + h, m, { n, ...o }); if (top >= 0) this.disc(u, v, y + h, r, r, top, n); return this; }
  disc(u, v, y, ru, rv, m, n = 24) { const c = this.vert(u, v, y, 0, 0, 1, u, v, m); let p; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, q = this.vert(u + ru * Math.cos(t), v + rv * Math.sin(t), y, 0, 0, 1, u + ru * Math.cos(t), v + rv * Math.sin(t), m); if (i) this.tri(c, p, q); p = q; } return this; }
  dome(u, v, y, r, h, m = M.LEAD, { n = 24, k = 6, open = 0, rv = r } = {}) {
    let q = [1, 0]; const end = Math.PI / 2 - open;
    for (let i = 1; i <= k; i++) { const t = i / k * end, p = [Math.cos(t), Math.sin(t)]; this.ring(u, v, r * q[0], rv * q[0], y + h * q[1], Math.max(.01, r * p[0]), Math.max(.01, rv * p[0]), y + h * p[1], m, { n, bays: 16, rows: 1 }); q = p; }
    if (open) this.disc(u, v, y + h * q[1] - .3, r * q[0], rv * q[0], M.DARK, n);
    return this;
  }
  column(u, v, y, r, h, m = M.MARBLE, n = 6) { return this.ring(u, v, r * 1.08, r * 1.08, y, r * .88, r * .88, y + h, m, { n }); }
  columns(u0, v0, u1, v1, n, y, r, h, m, sides) { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0; this.column(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, y, r, h, m, sides); } return this; }
  steps(u, v, y, w, d, h, n, m = M.STONE, dir = 1) { for (let i = 0; i < n; i++) this.box(u + dir * w * (i / n) / 2, v, y + h * i / n, w * (1 - i / n), d, h / n, m); return this; }

  // ---------- things that come up again and again ----------
  /** A temple with its front towards +u: w across the front, l long. */
  temple(u, v, y, l, w, h, { front = 6, side = 0, podium = 3, m = M.MARBLE, roof = M.TILE, deep = 2, r = w / front * .16, a = 0, wall = m } = {}) {
    const c = Math.cos(a), s = Math.sin(a), T = (i, j) => [u + c * i - s * j, v + s * i + c * j], sp = (w - 2 * r) / (front - 1), Y = y + podium;
    this.box(u, v, y, l + 1.5, w + 1.5, podium, M.STONE, M.STONE, { a });
    for (let i = 0; i < 5; i++) { const [p, q] = T(l / 2 + .75 + (5 - i) * .7 - .35, 0); this.box(p, q, y, (5 - i) * 1.4, w * .8, podium * (i + 1) / 6, M.STONE, M.STONE, { a }); }
    const cl = side ? l - 2 * sp : l - deep * sp, cw = side ? w - 2 * sp : w - .6, [cu, cv] = T(side ? -sp * .3 : -deep * sp / 2, 0);
    this.box(cu, cv, Y, side ? l - 3.2 * sp : cl, cw, h, wall, wall, { a });
    const col = (i, j) => { const [p, q] = T(i, j); this.column(p, q, Y, r, h, M.MARBLE); };
    for (let k = 0; k < deep; k++) for (let i = 0; i < front; i++) if (k === 0 || !side || i === 0 || i === front - 1) col(l / 2 - r - k * sp, -w / 2 + r + i * sp);
    if (side) { for (let k = deep; k < side; k++) for (const e of [1, -1]) col(l / 2 - r - k * (l - 2 * r) / (side - 1), e * (w / 2 - r)); for (let i = 1; i < front - 1; i++) col(-l / 2 + r, -w / 2 + r + i * sp); }
    this.box(u, v, Y + h, l + .6, w + .6, h * .16, m, m, { a }); this.gable(u, v, Y + h * 1.16, l + .8, w + .8, w * .17, roof, m, .5, a);
    return this;
  }
  /** Covered walk along a line, columns on the left of it. */
  stoa(u0, v0, u1, v1, d, h, y = 0, m = M.MARBLE, gap = 5) {
    const L = Math.hypot(u1 - u0, v1 - v0), a = Math.atan2(v1 - v0, u1 - u0), nu = -Math.sin(a), nv = Math.cos(a), mu = (u0 + u1) / 2, mv = (v0 + v1) / 2;
    this.box(mu - nu * d / 2, mv - nv * d / 2, y, L, .8, h * 1.15, M.PLASTER, M.PLASTER, { a });
    this.columns(u0 + nu * d / 2, v0 + nv * d / 2, u1 + nu * d / 2, v1 + nv * d / 2, Math.max(2, Math.round(L / gap)), y, .55, h, m, 5);
    this.box(mu + nu * d * .45, mv + nv * d * .45, y + h, L, d * .16, h * .14, m, m, { a });
    this.gable(mu, mv, y + h * 1.14, L, d, d * .16, M.TILE, m, .3, a);
    return this;
  }
  /** Nave with lower aisles, ridge along u. */
  hall(u, v, y, l, w, h, { nave = .42, m = M.PLASTER, roof = M.TILE, bays = Math.round(l / 6), aisles = .55, end = m } = {}) {
    const n = w * nave;
    this.box(u, v, y, l, w, h * aisles, m, -1); this.box(u, v, y + h * aisles * .8, l, n, h * (1 - aisles * .8), M.WINDOWS, -1);
    for (const e of [1, -1]) { const a = e * w / 2 * 1.02, b = e * n / 2, P = (i, j, k) => [u + i * l / 2, v + j, y + k], y1 = h * aisles, y2 = h * (aisles + (1 - aisles) * .5); e < 0 ? this.quad(P(-1, a, y1), P(1, a, y1), P(1, b, y2), P(-1, b, y2), roof, 0, 0, l, (w - n) / 2) : this.quad(P(1, a, y1), P(-1, a, y1), P(-1, b, y2), P(1, b, y2), roof, 0, 0, l, (w - n) / 2); }
    this.gable(u, v, y + h, l, n, n * .24, roof, end);
    return this;
  }
  /** Poles and planks round whatever is being built, taken away afterwards. */
  cage(b, dur, u, v, w, d, h, a = 0) { this.part(b - dur * .06, dur * .9, h + 3, { d: b + dur * 1.02, dd: Math.max(1, dur * .22) }); return this.box(u, v, -1, w, d, h + 3, M.SCAFFOLD, -1, { a }); }
  cageRing(b, dur, u, v, ru, rv, h) { this.part(b - dur * .06, dur * .9, h + 3, { d: b + dur * 1.02, dd: Math.max(1, dur * .22) }); return this.ring(u, v, ru, rv, -1, ru, rv, h + 3, M.SCAFFOLD, { n: 28 }); }
  /** Seats of a theatre, circus or arena between two ellipses. */
  bowl(u, v, ru, rv, k, y0, y1, o = {}) { return this.ring(u, v, ru * k, rv * k, y0, ru, rv, y1, M.SEATS, { ...o, inside: false }); }

  finish() {
    const vb = buffer(new Uint8Array(this.buf, 0, this.n * 28)), ib = buffer(new Uint32Array(this.idx), gl.ELEMENT_ARRAY_BUFFER);
    const W = 256, rows = Math.ceil(this.parts.length * 2 / W), t = new Float32Array(W * rows * 4);
    this.parts.forEach((p, i) => t.set(p, i * 8));
    const out = { vao: vao([[0, vb, 3, 'FLOAT', false, 28, 0], [1, vb, 2, 'FLOAT', false, 28, 12], [2, vb, 4, 'BYTE', true, 28, 20], [3, vb, 2, 'UNSIGNED_SHORT', false, 28, 24, 0, true]], ib), parts: texture(W, rows, 'RGBA32F', 'RGBA', 'FLOAT', t, { min: 'NEAREST', mag: 'NEAREST' }), sites: this.sites, verts: this.n, tris: this.idx.length / 3 };
    this.buf = this.f = this.i8 = this.u16 = this.idx = null;
    return out;
  }
}
