// Pop-up mechanisms. Everything is worked out from two angles, those of the left and right page, and everything folds
// flat when they meet. Lengths never change: these are the hinges a paper engineer would use.
import { Mesh, TAU, T, GAP } from './paper.js';

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => mul(a, 1 / (Math.hypot(...a) || 1));
const mix2 = (a, b, x, y) => [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y];
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t, a = 0, b = 1) => { t = clamp((t - a) / (b - a)); return t * t * (3 - 2 * t); };
const D = Math.PI / 180;

// A flat piece of card. U and V span it, N is its printed side. k is the curvature along V, for paper that curls.
class Panel {
  constructor(rig, id) { this.rig = rig; this.id = id; this.O = [0, 0, 0]; this.U = [1, 0, 0]; this.V = [0, 1, 0]; this.N = [0, 0, 1]; this.k = 0; this.glow = 1; this.top = 0; this.of = null; }
  // How far the sheet has stood up, 0 to 1. Whatever stands off it on struts folds away with it.
  get rise() { return this.of ? this.of.rise : this.up ?? this.rig.open; }
  kid(fn) { const p = this.rig.panel(fn); p.of = this; return p; }
  add(s, mat, o = {}) {
    this.rig.mesh.cut(this.id, s, this.rig.stock(mat), o);
    for (const p of s.c[0]) this.top = Math.max(this.top, (o.y || 0) + p[1] * (o.ky ?? o.k ?? 1));
    return this;
  }
  at(x, y, z = 0) {
    const k = this.k; if (Math.abs(k) < 1e-5) return mad(add(this.O, mix2(this.U, this.V, x, y)), this.N, z);
    const s = Math.sin(k * y), c = Math.cos(k * y); return add(add(this.O, mul(this.U, x)), mix2(this.V, this.N, s / k - z * s, (1 - c) / k + z * c));
  }
  // The sheet's directions at height y, which differ from those at its foot when it is bent.
  bent(y) { const a = this.k * y, c = Math.cos(a), s = Math.sin(a); return [mix2(this.V, this.N, c, s), mix2(this.N, this.V, c, -s)]; }
  // Turns in its own plane about a rivet at x, y.
  pivot(x, y, turn, z = 0) {
    return this.kid(p => { const a = typeof turn === 'function' ? turn(this.rig) : turn, c = Math.cos(a), s = Math.sin(a), [V, N] = this.bent(y); p.O = this.at(x, y, z * this.rise); p.U = mix2(this.U, V, c, s); p.V = mix2(this.U, V, -s, c); p.N = N; });
  }
  slide(fn, z = 0) { return this.kid(p => { const [x, y] = fn(this.rig); p.O = this.at(x, y, z * this.rise); p.U = this.U; [p.V, p.N] = this.bent(y); }); }
  // Hinged to this panel along a line through x, y at an angle; lift is how far it stands off.
  flap(x, y, dir, lift, z = 0) {
    const c = Math.cos(dir), s = Math.sin(dir);
    return this.kid(p => { const a = (typeof lift === 'function' ? lift(this.rig) : lift) * this.rise, [V0, N] = this.bent(y), U = mix2(this.U, V0, c, s), V = mix2(this.U, V0, -s, c); p.O = this.at(x, y, z * this.rise); p.U = U; p.V = mix2(V, N, Math.cos(a), Math.sin(a)); p.N = mix2(N, V, Math.cos(a), -Math.sin(a)); });
  }
  // A strip that carries on from the end of this one, len further up. curl gives its curvature.
  next(len, curl, x = 0) {
    return this.kid(p => {
      const k = this.k, a = k * len, s = Math.abs(k) > 1e-5 ? Math.sin(a) / k : len, h = Math.abs(k) > 1e-5 ? (1 - Math.cos(a)) / k : 0;
      p.O = mad(mad(this.at(x, 0), this.V, s), this.N, h); p.U = this.U; p.V = mix2(this.V, this.N, Math.cos(a), Math.sin(a)); p.N = mix2(this.N, this.V, Math.cos(a), -Math.sin(a)); p.k = curl(this.rig);
    });
  }
}

// Two panels that meet in a fold. Drawn on as one sheet, with x = 0 on the fold.
class Pair {
  constructor(rig, l, r, w) { this.rig = rig; this.l = l; this.r = r; this.w = w; }
  add(s, mat, o = {}) {
    let x0 = Infinity, x1 = -Infinity, y1 = 0;
    const { x = 0, y = 0, r = 0, k = 1, kx = k, ky = k } = o, c = Math.cos(r), sn = Math.sin(r);
    for (const p of s.c[0]) { const X = x + p[0] * kx * c - p[1] * ky * sn; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y1 = Math.max(y1, y + p[0] * kx * sn + p[1] * ky * c); }
    // On a fold that points at the reader, raised layers reach a little past x = 0 so that they still meet.
    const lim = -Math.max(0, ((o.z || 0) * GAP + (o.t || T)) * (this.lean || 0));
    if (x1 > 1e-6) { this.rig.mesh.cut(this.r.id, s, this.rig.stock(mat), { ...o, lim, side: x0 < -1e-6 ? 1 : 0 }); this.r.top = Math.max(this.r.top, y1); }
    if (x0 < -1e-6) { this.rig.mesh.cut(this.l.id, s, this.rig.stock(mat), { ...o, lim, side: x1 > 1e-6 ? -1 : 0 }); this.l.top = Math.max(this.l.top, y1); }
    return this;
  }
  on(x) { return x < 0 ? this.l : this.r; }
  // A box hinged to the page and to this sheet: between x0 and x1, from a0 to a1 in front of the fold line, h tall.
  box(x0, x1, a0, a1, h, y = 0) {
    const s = x0 + x1 < 0 ? this.l : this.r, F = () => s.F, w = x1 - x0, cx = (x0 + x1) / 2, rig = this.rig;
    const at = (x, a, u) => mad(mad(mad(s.O, s.U, x), F(), a), s.V, u + y);
    return {
      w, h, d: a1 - a0,
      front: rig.panel(p => { p.O = at(cx, a1, 0); p.U = s.U; p.V = s.V; p.N = s.N; }),
      top: rig.panel(p => { p.O = at(cx, a1, h); p.U = s.U; p.V = mul(F(), -1); p.N = cross(p.U, p.V); }),
      left: rig.panel(p => { p.O = at(x0, (a0 + a1) / 2, 0); p.U = F(); p.V = s.V; p.N = norm(cross(p.U, p.V)); }),
      right: rig.panel(p => { p.O = at(x1, (a0 + a1) / 2, 0); p.U = mul(F(), -1); p.V = s.V; p.N = norm(cross(p.U, p.V)); }),
      // Pitched roof, ridge along x (gable at the sides) or along the depth (gable at the front).
      roof: (rh, over = .12) => [1, -1].map(q => rig.panel(p => { const d = (a1 - a0) / 2, L = Math.hypot(d, rh), V = mul(mad(mul(F(), d * q), s.V, -rh), 1 / L); p.O = mad(at(cx, (a0 + a1) / 2, h + rh), V, L + over); p.U = mul(s.U, q); p.V = mul(V, -1); p.N = norm(cross(p.U, p.V)); })),
      gable: (rh, over = .12) => [1, -1].map(q => rig.panel(p => { const d = w / 2, L = Math.hypot(d, rh), V = mul(mad(mul(s.U, d * q), s.V, -rh), 1 / L); p.O = mad(at(cx, (a0 + a1) / 2, h + rh), V, L + over); p.U = mul(F(), -q); p.V = mul(V, -1); p.N = norm(cross(p.U, p.V)); })),
    };
  }
}

export class Rig {
  constructor(stock, W, H) {
    Object.assign(this, { stock, W, H, P: [], do: [], combs: [], lights: [], mesh: new Mesh(), t: 0, th: 0, open: 0, eye: [0, 0], flop: 0, O: [0, 0, 0], a: 0, b: Math.PI });
    // The gutter. A runs away from the reader, R lies in the right page, N stands on it, th is the opening angle.
    this.root = this.hinge(h => { h.O = this.O; h.A = [0, 0, -1]; h.R = [Math.cos(this.a), Math.sin(this.a), 0]; h.N = [-Math.sin(this.a), Math.cos(this.a), 0]; h.th = this.b - this.a; });
    this.right = this.panel(p => { const h = this.root; p.O = h.O; p.U = h.R; p.V = h.A; p.N = h.N; });
    this.left = this.panel(p => { const h = this.root, L = this.dir(h, h.th); p.O = h.O; p.U = mul(L, -1); p.V = h.A; p.N = cross(p.U, p.V); });
    this.page = new Pair(this, this.left, this.right);
  }
  panel(fn) { const p = new Panel(this, this.P.length); this.P.push(p); this.do.push(() => fn(p)); return p; }
  hinge(fn) { const h = {}; this.do.push(() => fn(h)); return h; }
  dir(h, a) { return mix2(h.R, h.N, Math.cos(a), Math.sin(a)); }
  light(fn) { const l = { p: [0, 0, 0], c: [0, 0, 0], r: 1 }; this.lights.push(l); this.do.push(() => fn(l)); return l; }

  // V-fold: two sheets glued along lines leaving the gutter at angle g (from the far end), standing at right angles to it.
  // g < 90 falls towards the reader as the book shuts, g > 90 falls away.
  vfold(v, g, h = this.root) {
    const lag = .75 + .5 * ((v * 7.31 % 1 + 1) % 1), cg = Math.cos(g * D), sg = Math.sin(g * D), s = {};
    this.do.push(() => {
      const L = this.dir(h, h.th), M = this.dir(h, h.th / 2);
      s.r = mix2(h.A, h.R, cg, sg); s.l = mix2(h.A, L, cg, sg); s.O = mad(h.O, h.A, v);
      const e = Math.atan2(sg * Math.cos(h.th / 2), cg) + (g < 90 ? 1 : -1) * Math.PI / 2;
      s.m = mix2(h.A, M, Math.cos(e), Math.sin(e)); s.nr = h.N; s.nl = mul(this.dir(h, h.th + Math.PI / 2), -1);
    });
    const rise = p => { p.up = Math.acos(clamp(Math.abs(dot(p.F, p.V)))) / Math.PI * 2; };
    const r = this.panel(p => { p.O = s.O; p.U = s.r; p.V = s.m; p.N = cross(p.U, p.V); p.F = cross(p.U, s.nr); rise(p); p.k = this.flop * lag * p.up; });
    const l = this.panel(p => { p.O = s.O; p.U = mul(s.l, -1); p.V = s.m; p.N = cross(p.U, p.V); p.F = cross(p.U, s.nl); rise(p); p.k = this.flop * lag * p.up; });
    const pair = new Pair(this, l, r); pair.lean = h === this.root ? cg / sg : 0;
    // The fold itself is a gutter for whatever stands on it. It faces the reader when g > 90.
    pair.ridge = this.hinge(n => { n.O = s.O; n.A = s.m; n.R = r.U; n.N = r.N; const q = mul(l.U, -1); let a = Math.atan2(dot(q, n.N), dot(q, n.R)); if (a < 0) a += TAU; n.th = a; });
    return pair;
  }
  // A fin standing along the gutter's direction, x out on the page.
  fin(x, v, h = this.root) { return this.panel(p => { const M = this.dir(h, h.th / 2), S = x < 0 ? mul(this.dir(h, h.th), -x) : mul(h.R, x); p.O = mad(add(h.O, S), h.A, v); p.U = h.A; p.V = M; p.N = cross(p.U, p.V); }); }
  // A second storey: a sheet parallel to the page, held up at height y.
  deck(y, v = 0, h = this.root) {
    const O = () => mad(mad(h.O, this.dir(h, h.th / 2), y), h.A, v);
    return new Pair(this, this.panel(p => { p.O = O(); p.U = mul(this.dir(h, h.th), -1); p.V = h.A; p.N = cross(p.U, p.V); }), this.panel(p => { p.O = O(); p.U = h.R; p.V = h.A; p.N = h.N; }));
  }
  // A vane that swings about the upright (axis 'M') or about the gutter line (axis 'A') as the book opens.
  // turn is its angle when open: 0 lies in the plane of the gutter, 90 faces the reader.
  vane(y, v, turn, axis = 'M', h = this.root) {
    return this.panel(p => {
      const M = this.dir(h, h.th / 2), S = cross(h.A, M), o = clamp(h.th / Math.PI), a = turn * D * o * lerp(.12, 1, o); // held back at first, or it would swing out through the cover
      p.O = mad(mad(h.O, M, y), h.A, v);
      if (axis === 'M') { p.V = M; p.U = mix2(h.A, S, Math.cos(a), Math.sin(a)); } else { p.V = mix2(M, S, Math.cos(a), Math.sin(a)); p.U = h.A; }
      p.N = cross(p.U, p.V);
    });
  }
  // Honeycomb tissue: leaves fanned about an axis, glued to their neighbours at alternate lines.
  // place: 'M' stands on the page, 'A' lies along the gutter, or a function setting O, D (axis), E (where it folds to).
  comb({ y = 0, v = 0, place = 'M', len, prof, leaves = 44, cells = 18, a, b, mode = 0, spin = 0, trans = .8, glow = 0, h = this.root, full = 1, solid = 0 }) {
    const c = { len, leaves, cells, mode, trans, glow, solid, a: this.stock.colour(a), b: this.stock.colour(b || a), prof: Float32Array.from({ length: 33 }, (_, i) => prof(i / 32)), spin: 0 };
    this.do.push(() => {
      const M = this.dir(h, h.th / 2), o = clamp(h.th / Math.PI);
      if (place === 'M') { c.O = mad(mad(h.O, M, y), h.A, v); c.D = M; c.E = mul(h.A, -1); c.psi = Math.PI * o * lerp(.2, 1, o) * full; }
      else if (place === 'A') { c.O = mad(mad(h.O, h.A, v), M, y); c.D = h.A; c.E = M; c.psi = h.th / 2 * full; }
      else { c.rise = o; place(c, o); }
      c.F = cross(c.D, c.E); c.spin = typeof spin === 'function' ? spin(this) : spin;
    });
    this.combs.push(c); return c;
  }
  set(a, b, O, t) { this.a = a; this.b = b; this.th = b - a; this.open = clamp(this.th / Math.PI); this.O = O; this.t = t; for (const f of this.do) f(); }
  // Panel matrices for the shader: four texels each.
  write(out, o) {
    const squash = this.stiff ? 1 : clamp(this.th / .4, .02); // glued layers press together as the book shuts
    for (const p of this.P) {
      const { U, V, N, O } = p;
      out[o] = U[0]; out[o + 1] = U[1]; out[o + 2] = U[2]; out[o + 3] = O[0];
      out[o + 4] = V[0]; out[o + 5] = V[1]; out[o + 6] = V[2]; out[o + 7] = O[1];
      out[o + 8] = N[0]; out[o + 9] = N[1]; out[o + 10] = N[2]; out[o + 11] = O[2];
      out[o + 12] = p.k; out[o + 13] = p.glow; out[o + 14] = squash; out[o + 15] = 0;
      o += 16;
    }
  }
}
