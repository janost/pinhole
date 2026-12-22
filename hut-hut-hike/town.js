'use strict';
// Builds every building twice over: as plain triangles (occlusion, shadows, underpaint) and as brush strokes.
// Local space: +z is the front, y = 0 the ground line when the house is sitting. Foundations go down to y = -1.
const MAT = { WALL: 0, ROOF: 1, GLASS: 2, CLOTH: 3, LEDGE: 4, SMOKE: 5, FLESH: 6, PRINT: 7, POLE: 8, GLOW: 10, RAW: 11 };
const BASE = -1.05;

class Kit {
  constructor(rng) { this.r = rng; this.s = []; this.t = []; this.windows = 0; }
  jit(c, j) { const r = this.r, a = r.range(-j, j), b = r.range(-j, j) * .4; return [c[0] + a + b, c[1] + a, c[2] + a - b]; }
  stroke(p, t, n, w, col, mat = 0, part = 0) { this.s.push([p, t, n, w, col, mat, part]); }
  tri(a, b, c, n, col, mat = 0, part = 0) { this.t.push([a, b, c, n, col, mat, part]); }
  line(a, b, n, w, col, mat = 0, part = 0) { this.stroke(V.mix(a, b, .5), V.mul(V.sub(b, a), .5), n, w, col, mat, part); }

  // A parallelogram (or, with tri, half of one) from o along u and v. Outward normal is u x v.
  face(o, u, v, col, opt = {}) {
    const { hl = .62, hw = .19, along = 'u', mat = 0, jit = .055, cov = 1.45, tri = false, part = 0, alt = null } = opt;
    const r = this.r, n = V.norm(V.cross(u, v)), a = o, b = V.add(o, u), c = V.add(V.add(o, u), v), d = V.add(o, v);
    if (tri) this.tri(a, b, V.mad(d, u, .5), n, col, mat, part);
    else { this.tri(a, b, c, n, col, mat, part); this.tri(a, c, d, n, col, mat, part); }
    const lu = V.len(u), lv = V.len(v), du = V.mul(u, 1 / (lu || 1)), dv = V.mul(v, 1 / (lv || 1));
    const L = along === 'u' ? lu : lv, h = Math.min(hl, L * .5), W = Math.min(hw, (along === 'u' ? lv : lu) * .5);
    const count = Math.max(1, Math.round(lu * lv * (tri ? .5 : 1) * cov / (4 * h * W)));
    const sx = r(), sy = r();
    for (let i = 0; i < count; i++) {
      let s = (sx + i * .7548776662) % 1, t = (sy + i * .5698402910) % 1;
      if (tri) { t = 1 - Math.sqrt(1 - t); s = .5 + (s - .5) * (1 - t); }
      const len = h * r.range(.65, 1.15), room = tri ? lu * (1 - t) : L;
      const half = Math.min(len, along === 'u' ? room * .5 : len);
      // keep the stroke inside the face so that edges stay crisp
      if (along === 'u') { const m = half / lu, c0 = tri ? .5 - (1 - t) / 2 : 0, c1 = 1 - c0; s = clamp(s, Math.min(c0 + m, .5), Math.max(c1 - m, .5)); }
      else { const m = half / lv; t = clamp(t, Math.min(m, .5), Math.max(1 - m, .5)); }
      const p = V.mad(V.mad(o, u, s), v, t);
      const wob = r.range(-.07, .07), dir = along === 'u' ? V.mad(du, dv, wob) : V.mad(dv, du, wob);
      this.stroke(p, V.mul(dir, half), n, W * r.range(.75, 1.15), this.jit(alt && r() < .16 ? alt : col, jit), mat, part);
    }
    return n;
  }
  // Four upright walls with a stone foot.
  walls(x, z, w, d, y0, y1, col, opt = {}) {
    const a = [x - w / 2, y0, z + d / 2], b = [x + w / 2, y0, z + d / 2], c = [x + w / 2, y0, z - d / 2], e = [x - w / 2, y0, z - d / 2], up = [0, y1 - y0, 0];
    this.face(a, [w, 0, 0], up, col, opt); this.face(b, [0, 0, -d], up, col, opt); this.face(c, [-w, 0, 0], up, col, opt); this.face(e, [0, 0, d], up, col, opt);
    if (opt.top) this.face([x - w / 2, y1, z + d / 2], [w, 0, 0], [0, 0, -d], opt.top, { ...opt, mat: opt.topMat ?? opt.mat, cov: 1.2 });
  }
  foot(x, z, w, d) {
    const st = [.36, .33, .29];
    this.walls(x, z, w + .16, d + .16, BASE, .3, st, { hl: .45, hw: .2, jit: .06, cov: 1.2 });
    this.face([x - w / 2, BASE, z - d / 2], [w, 0, 0], [0, 0, d], [.34, .25, .18], { hl: .9, hw: .2, cov: 1.3, jit: .08 });
    // roots and torn mortar hanging off the underside
    for (let i = 0; i < 9; i++) { const px = x + this.r.range(-w, w) * .46, pz = z + this.r.range(-d, d) * .46, l = this.r.range(.25, .8); this.line([px, BASE, pz], [px + this.r.range(-.2, .2), BASE - l, pz + this.r.range(-.2, .2)], [0, -.3, 1], .045, [.2, .14, .1]); }
  }
  // Pitched roof. axis 'z' puts the gables front and back.
  roof(x, z, w, d, y, h, axis, col, opt = {}) {
    const o = .32, { hl = .7, hw = .22 } = opt, m = { along: 'v', mat: MAT.ROOF, hl, hw, jit: .06, cov: 1.5, alt: opt.alt };
    if (axis === 'z') {
      const s = o * h / (w / 2);
      this.face([x + w / 2 + o, y - s, z + d / 2 + o], [0, 0, -d - 2 * o], [-w / 2 - o, h + s, 0], col, m);
      this.face([x - w / 2 - o, y - s, z - d / 2 - o], [0, 0, d + 2 * o], [w / 2 + o, h + s, 0], col, m);
      for (let i = 0; i < d / 1.4; i++) this.line([x, y + h + .06, z - d / 2 + i * 1.4], [x, y + h + .06, z - d / 2 + Math.min(d, i * 1.4 + 1.6)], [0, 1, 0], .14, this.jit([.4, .22, .17], .04), MAT.ROOF);
    } else {
      const s = o * h / (d / 2);
      this.face([x - w / 2 - o, y - s, z + d / 2 + o], [w + 2 * o, 0, 0], [0, h + s, -d / 2 - o], col, m);
      this.face([x + w / 2 + o, y - s, z - d / 2 - o], [-w - 2 * o, 0, 0], [0, h + s, d / 2 + o], col, m);
      for (let i = 0; i < w / 1.4; i++) this.line([x - w / 2 + i * 1.4, y + h + .06, z], [x - w / 2 + Math.min(w, i * 1.4 + 1.6), y + h + .06, z], [0, 1, 0], .14, this.jit([.4, .22, .17], .04), MAT.ROOF);
    }
  }
  gable(x, z, w, y, h, side, axis, col, opt = {}) { // triangular wall end; side is +1 or -1 along the axis
    if (axis === 'z') this.face([x - side * w / 2, y, z], [side * w, 0, 0], [0, h, 0], col, { ...opt, tri: true });
    else this.face([x, y, z + side * w / 2], [0, 0, -side * w], [0, h, 0], col, { ...opt, tri: true });
  }
  // Crow-stepped gable, standing proud of the roof like a stage flat.
  steps(x, z, w, y, h, side, col, opt = {}) {
    const n = Math.max(3, Math.round(h / .85)), sw = (w + .3) / 2 / n, sh = (h + .7) / n, t = .4;
    for (let i = 0; i < n; i++) {
      const hw = (w + .3) / 2 - i * sw, y0 = y + i * sh, y1 = y0 + sh;
      this.face([x - side * hw, y0, z + side * t / 2], [side * 2 * hw, 0, 0], [0, sh, 0], col, { ...opt, hl: Math.min(.55, hw), hw: Math.min(.19, sh / 2) });
      this.face([x + side * hw, y0, z - side * t / 2], [-side * 2 * hw, 0, 0], [0, sh, 0], col, { ...opt, cov: 1 });
      for (const s of [-1, 1]) {
        this.tri([x + s * hw, y0, z + t / 2], [x + s * hw, y0, z - t / 2], [x + s * hw, y1, z], [s, 0, 0], col);
        const a = [x + s * (hw - sw), y1 + .03, z], b = [x + s * hw, y1 + .03, z];
        this.tri([a[0], y1, z - t / 2], [b[0], y1, z - t / 2], [b[0], y1, z + t / 2], [0, 1, 0], [.8, .76, .68]);
        this.tri([a[0], y1, z - t / 2], [b[0], y1, z + t / 2], [a[0], y1, z + t / 2], [0, 1, 0], [.8, .76, .68]);
        this.line(a, b, [0, .8, side * .6], .13, [.74, .69, .59]);
        this.line(V.add(a, [0, .1, 0]), V.add(b, [0, .1, 0]), [0, 1, side * .2], .17, [1, 1, 1], MAT.LEDGE);
      }
    }
    const ty = y + n * sh; this.walls(x, z, .5, .45, ty, ty + .7, col, { hl: .3, hw: .12 });
  }
  // A window on a plane: c centre, r right, n normal.
  window(c, rt, n, w, h, opt = {}) {
    const id = (this.windows++ * .6180339 + this.r() * .1) % 1, up = [0, 1, 0], at = (a, b, k) => V.mad(V.mad(V.mad(c, rt, a), up, b), n, k), k = [id, 0, 0];
    this.tri(at(-w / 2, -h / 2, .03), at(w / 2, -h / 2, .03), at(w / 2, h / 2, .03), n, k, MAT.GLASS); this.tri(at(-w / 2, -h / 2, .03), at(w / 2, h / 2, .03), at(-w / 2, h / 2, .03), n, k, MAT.GLASS);
    const m = Math.max(1, Math.round(w / .4));
    for (let i = 0; i < m; i++) this.line(at((i + .5) / m * w - w / 2, -h / 2, .05), at((i + .5) / m * w - w / 2, h / 2, .05), n, w / m * .55, k, MAT.GLASS);
    const f = opt.frame || [.66, .6, .48];
    this.line(at(-w / 2, 0, .1), at(w / 2, 0, .1), n, .05, f); this.line(at(0, -h / 2, .1), at(0, h / 2, .1), n, .05, f);
    this.line(at(-w / 2 - .1, -h / 2 - .06, .12), at(w / 2 + .1, -h / 2 - .06, .12), n, .09, f); this.line(at(-w / 2 - .1, h / 2 + .06, .12), at(w / 2 + .1, h / 2 + .06, .12), n, .08, f);
    this.line(at(-w / 2 - .1, -h / 2 + .08, .2), at(w / 2 + .1, -h / 2 + .08, .2), V.norm(V.mad(up, n, .5)), .1, [1, 1, 1], MAT.LEDGE);
    if (opt.shutter) for (const s of [-1, 1]) if (this.r() < .85) { this.line(at(s * (w * .75 + .06), -h / 2, .1), at(s * (w * .75 + .06), h / 2, .1), n, w * .24, this.jit(opt.shutter, .03)); }
    if (opt.arch) this.line(at(-w * .32, h / 2 + .2, .05), at(w * .32, h / 2 + .2, .05), n, .22, k, MAT.GLASS);
  }
  door(x, z, w, h, col) {
    const n = [0, 0, 1];
    this.tri([x - w / 2, 0, z + .04], [x + w / 2, 0, z + .04], [x + w / 2, h, z + .04], n, col); this.tri([x - w / 2, 0, z + .04], [x + w / 2, h, z + .04], [x - w / 2, h, z + .04], n, col);
    for (let i = 0; i < 4; i++) this.line([x - w / 2 + (i + .5) * w / 4, 0, z + .08], [x - w / 2 + (i + .5) * w / 4, h + (i === 1 || i === 2 ? .2 : 0), z + .08], n, w / 7, this.jit(col, .035));
    this.line([x - w / 2 - .14, 0, z + .12], [x - w / 2 - .14, h, z + .12], n, .09, [.62, .56, .46]); this.line([x + w / 2 + .14, 0, z + .12], [x + w / 2 + .14, h, z + .12], n, .09, [.62, .56, .46]);
    this.line([x - w / 2 - .1, h + .3, z + .12], [x + w / 2 + .1, h + .3, z + .12], n, .1, [.62, .56, .46]);
    this.line([x + w / 2 + .42, h - .2, z + .2], [x + w / 2 + .42, h + .12, z + .2], n, .12, [1, .74, .3], MAT.GLOW);
  }
  chimney(x, z, y0, y1, s = .75, col = [.45, .27, .21]) {
    this.walls(x, z, s, s, y0, y1, col, { hl: .3, hw: .13, top: [.12, .1, .09] });
    this.line([x - s * .6, y1, z + s * .5], [x + s * .6, y1, z + s * .5], [0, .3, 1], .1, [.6, .5, .42]);
    this.line([x - s * .5, y1 + .1, z + s * .3], [x + s * .5, y1 + .1, z + s * .3], [0, 1, .2], .13, [1, 1, 1], MAT.LEDGE);
    (this.smoke ||= []).push([x, y1 + .2, z]);
  }
  spire(x, z, w, y, h, col, n = 8) {
    const R = w * .62;
    for (let i = 0; i < n; i++) {
      const a = (i + .5) / n * TAU, b = (i + 1.5) / n * TAU;
      const p = [x + Math.cos(a) * R, y, z + Math.sin(a) * R], q = [x + Math.cos(b) * R, y, z + Math.sin(b) * R];
      this.face(q, V.sub(p, q), V.sub([x, y + h, z], V.mix(q, p, .5)), col, { tri: true, along: 'v', mat: MAT.ROOF, hl: .9, hw: .22, cov: 1.5, jit: .05 });
    }
    this.line([x, y + h - .3, z], [x, y + h + 1.8, z], [0, 0, 1], .07, [.15, .13, .12]);
    this.line([x - .55, y + h + 1.2, z], [x + .55, y + h + 1.2, z], [0, 0, 1], .07, [.15, .13, .12]);
    this.line([x - .4, y + h + 1.95, z], [x + .5, y + h + 2.05, z], [0, 0, 1], .2, [.86, .64, .2]);
  }
  beams(x, z, w, y0, y1, side, col) { // timber framing on a front or back wall
    const n = [0, 0, side], k = .07 * side, b = this.jit(col, .02), N = Math.max(2, Math.round(w / 1.5));
    for (const y of [y0, (y0 + y1) / 2, y1]) this.line([x - w / 2, y, z + k], [x + w / 2, y, z + k], n, .11, b);
    for (let i = 0; i <= N; i++) this.line([x - w / 2 + i * w / N, y0, z + k], [x - w / 2 + i * w / N, y1, z + k], n, .1, b);
    for (const s of [-1, 1]) this.line([x + s * w * .48, y0, z + k], [x + s * w * .2, (y0 + y1) / 2, z + k], n, .09, b);
  }
  wash(a, b, r) { // a washing line between two points
    this.line(a, b, [0, 0, 1], .025, [.2, .17, .14]);
    const n = 5; for (let i = 0; i < n; i++) { const p = V.mix(a, b, (i + .5) / n), h = r.range(.45, .85); this.line(p, V.add(p, [0, -h, 0]), [0, 0, 1], .2, r.pick([[.93, .91, .84], [.9, .88, .82], [.72, .28, .2], [.36, .45, .55], [.86, .77, .55]]), MAT.CLOTH); }
  }
}

const BRICK = ['#8d4b36', '#9c5840', '#7c3f30', '#a7664a', '#87513f'].map(hex), LIME = ['#d9cbaa', '#cbb68d', '#c0a783', '#dcd2bb', '#b99d72', '#c9a98a'].map(hex);
const TILE = ['#7a3c2a', '#8b4a30', '#6a3529', '#93573a'].map(hex), SLATE = ['#55636b', '#4a565f', '#66706f'].map(hex), THATCH = ['#9b8352', '#86703f', '#a8915f'].map(hex);
const TIMBER = ['#40301f', '#4a3424', '#352820'].map(hex), PAINT = ['#8c3324', '#3f5f4c', '#36536a', '#a07b2e', '#6a2f2a'].map(hex);

// Where the piles go: evenly round the edge, paired left and right.
function piles(w, d, rows) {
  const h = [];
  for (let i = 0; i < rows; i++) for (const s of [-1, 1]) h.push([s * w * .42, mix(-d * .42, d * .42, rows === 1 ? .5 : i / (rows - 1))]);
  return h;
}

const BUILD = {
  town(k, r) {
    const w = r.range(4.3, 5.8), d = r.range(6, 8), hw = r.range(5, 7.6), hr = w * r.range(.62, .85), brick = r() < .72, col = r.pick(brick ? BRICK : LIME), sh = r.pick(PAINT);
    k.foot(0, 0, w, d); k.walls(0, 0, w, d, .3, hw, col, { alt: r.pick(brick ? BRICK : LIME) });
    k.roof(0, 0, w - .1, d - .5, hw, hr, 'z', r.pick(TILE), { alt: r.pick(TILE) });
    k.steps(0, d / 2 - .1, w, hw, hr, 1, col); k.steps(0, -d / 2 + .1, w, hw, hr, -1, col);
    const fl = hw > 6.3 ? 3 : 2;
    for (let f = 0; f < fl; f++) for (const s of [-1, 1]) { const y = 1.55 + f * (hw - 1) / fl; if (f || s > 0) k.window([s * w * .25, y + .35, d / 2 + .02], [1, 0, 0], [0, 0, 1], .95, 1.25, { shutter: sh }); if (f) k.window([s * w * .25, y + .35, -d / 2 - .02], [-1, 0, 0], [0, 0, -1], .85, 1.1); }
    k.window([0, hw + hr * .32, d / 2 + .12], [1, 0, 0], [0, 0, 1], .8, 1, { arch: true });
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) if (r() < .8) k.window([s * (w / 2 + .02), hw * .62, (i - .5) * d * .45], [0, 0, -s], [s, 0, 0], .85, 1.15, {});
    k.door(-w * .25, d / 2 + .02, 1.05, 2, sh); k.chimney(w * .18, -d * .2, hw + hr * .4, hw + hr + 1.1);
    return { w, d, top: hw + hr, H: r.range(3.1, 3.9), hips: piles(w, d, r() < .5 ? 2 : 3), beats: 1 };
  },
  cottage(k, r) {
    const w = r.range(6, 7.8), d = r.range(4.8, 5.8), hw = r.range(2.7, 3.3), hr = d * r.range(.6, .78), col = r.pick(LIME), tb = r.pick(TIMBER);
    k.foot(0, 0, w, d); k.walls(0, 0, w, d, .3, hw, col, { hl: .5, alt: r.pick(LIME) });
    k.roof(0, 0, w, d, hw, hr, 'x', r.pick(THATCH), { hl: .85, hw: .24, alt: r.pick(THATCH) });
    for (const s of [-1, 1]) k.gable(s * w / 2, 0, d, hw, hr, s, 'x', col, { alt: r.pick(LIME) });
    k.beams(0, d / 2, w, .4, hw, 1, tb); k.beams(0, -d / 2, w, .4, hw, -1, tb);
    k.window([-w * .3, 1.7, d / 2 + .03], [1, 0, 0], [0, 0, 1], .9, .95, { shutter: r.pick(PAINT) }); k.window([w * .34, 1.7, d / 2 + .03], [1, 0, 0], [0, 0, 1], .9, .95, { shutter: r.pick(PAINT) });
    k.window([w * .1, 1.7, -d / 2 - .03], [-1, 0, 0], [0, 0, -1], .8, .9);
    for (const s of [-1, 1]) k.window([s * (w / 2 + .02), hw + hr * .3, 0], [0, 0, -s], [s, 0, 0], .7, .8);
    k.door(0, d / 2 + .02, 1.05, 2, r.pick(PAINT)); k.chimney(w * r.range(-.3, .3), 0, hw + hr * .7, hw + hr + 1, .85);
    if (r() < .5) k.wash([-w * .48, hw - .3, d / 2 + .5], [w * .3, hw - .4, d / 2 + .5], r);
    return { w, d, top: hw + hr, H: r.range(2.5, 3.1), hips: piles(w, d, 2), beats: 1 };
  },
  timber(k, r) { // jettied, leaning a little, top-heavy
    const w = r.range(4.8, 6), d = r.range(5.5, 7), h1 = 2.8, h2 = r.range(5.4, 6.2), hr = w * .8, col = r.pick(LIME), tb = r.pick(TIMBER), j = .7;
    k.foot(0, 0, w, d); k.walls(0, 0, w, d, .3, h1, r.pick(BRICK));
    k.walls(0, j / 2, w + .3, d + j, h1, h2, col, { alt: r.pick(LIME) }); k.face([-w / 2 - .15, h1, -d / 2], [w + .3, 0, 0], [0, 0, d + j], [.2, .14, .1], { cov: .8 });
    k.roof(0, j / 2, w + .3, d + j, h2, hr, 'z', r.pick(TILE), { alt: r.pick(TILE) });
    k.gable(0, d / 2 + j, w + .3, h2, hr, 1, 'z', col); k.gable(0, -d / 2, w + .3, h2, hr, -1, 'z', col);
    k.beams(0, d / 2 + j, w + .3, h1, h2, 1, tb); k.beams(0, -d / 2, w + .3, h1, h2, -1, tb);
    for (const s of [-1, 1]) { k.line([s * w * .5, h2, d / 2 + j + .1], [0, h2 + hr, d / 2 + j + .1], [0, 0, 1], .13, tb); k.window([s * w * .24, (h1 + h2) / 2 + .1, d / 2 + j + .02], [1, 0, 0], [0, 0, 1], .85, 1.1); k.window([s * (w / 2 + .17), (h1 + h2) / 2, .3], [0, 0, -s], [s, 0, 0], .85, 1.1); }
    k.window([0, h2 + hr * .3, d / 2 + j + .02], [1, 0, 0], [0, 0, 1], .75, .85); k.window([w * .24, 1.6, d / 2 + .02], [1, 0, 0], [0, 0, 1], 1.1, 1.1, { shutter: r.pick(PAINT) });
    k.door(-w * .2, d / 2 + .02, 1.05, 2, r.pick(PAINT)); k.chimney(-w * .22, -d * .15, h2 + hr * .3, h2 + hr + .8);
    return { w: w + .3, d: d + j, top: h2 + hr, H: r.range(3, 3.7), hips: piles(w, d, 2), beats: 1 };
  },
  row(k, r) { // three gables that never got a divorce
    const n = 3, w1 = 4.1, w = n * w1, d = 7;
    k.foot(0, 0, w, d);
    for (let i = 0; i < n; i++) {
      const x = (i - 1) * w1, hw = r.range(4.8, 7), hr = 3, c = r.pick(i % 2 ? LIME : BRICK), s = r.pick(PAINT);
      k.walls(x, 0, w1, d, .3, hw, c, { alt: c }); k.roof(x, 0, w1 - .4, d - .5, hw, hr, 'z', r.pick(TILE)); k.steps(x, d / 2 - .1, w1 - .2, hw, hr, 1, c); k.steps(x, -d / 2 + .1, w1 - .2, hw, hr, -1, c);
      for (const q of [-1, 1]) { k.window([x + q * .95, hw - 1.3, d / 2 + .03], [1, 0, 0], [0, 0, 1], .85, 1.2, { shutter: s }); k.window([x + q * .95, hw - 1.4, -d / 2 - .03], [-1, 0, 0], [0, 0, -1], .8, 1.1); }
      k.window([x + .95, 1.75, d / 2 + .03], [1, 0, 0], [0, 0, 1], .9, 1.2); k.door(x - .85, d / 2 + .02, .95, 2, s); if (i !== 1) k.chimney(x, -1.5, hw + hr * .5, hw + hr + .9);
    }
    return { w, d, top: 9, H: 3.6, hips: piles(w, d, 2).concat([[0, d * .42], [0, -d * .42]]), beats: 1 };
  },
  barn(k, r) {
    const w = 7.5, d = 12, hw = 3.6, hr = 5.2, c = r.pick(TIMBER).map(x => x * 1.7);
    k.foot(0, 0, w, d); k.walls(0, 0, w, d, .3, hw, c, { along: 'v', hl: .9, hw: .2, jit: .07 }); k.roof(0, 0, w, d, hw, hr, 'z', r.pick(THATCH), { hl: 1, hw: .28, alt: THATCH[1] });
    for (const s of [-1, 1]) k.gable(0, s * d / 2, w, hw, hr, s, 'z', c, { along: 'u', jit: .07 });
    k.door(-.9, d / 2 + .02, 1.7, 3.1, [.24, .15, .1]); k.door(.9, d / 2 + .02, 1.7, 3.1, [.24, .15, .1]); k.window([0, hw + 1.8, d / 2 + .04], [1, 0, 0], [0, 0, 1], 1, 1.1);
    for (let i = 0; i < 7; i++) k.line([r.range(-.6, .6), hw + 1.2, d / 2 + .2], [r.range(-1, 1), hw + r.range(.1, .7), d / 2 + .4], [0, 0, 1], .1, [.85, .7, .35]);
    return { w, d, top: hw + hr, H: 3.8, hips: piles(w, d, 4), beats: 2 };
  },
  privy(k, r) { // somebody may be in there
    const w = 1.7, d = 1.7, h = 2.7;
    k.walls(0, 0, w, d, BASE * .5, h, [.42, .3, .2], { along: 'v', hl: .8, hw: .15, jit: .08 }); k.roof(0, 0, w, d, h, .9, 'x', r.pick(TILE), { hl: .4, hw: .16 });
    for (const s of [-1, 1]) k.gable(s * w / 2, 0, d, h, .9, s, 'x', [.4, .28, .19]);
    k.door(0, d / 2 + .02, .8, 1.9, [.55, .22, .15]); k.window([0, 2.25, d / 2 + .05], [1, 0, 0], [0, 0, 1], .35, .35);
    return { w, d, top: 3.6, H: 1.9, hips: [[-.55, -.55], [.55, -.55], [0, .6]], beats: .5 };
  },
  cote(k, r) { // pigeon loft
    const w = 2.8, h = 5.2, c = r.pick(LIME);
    k.foot(0, 0, w, w); k.walls(0, 0, w, w, .3, h, c); k.spire(0, 0, w * 1.15, h, 2.6, r.pick(TILE), 4);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { k.window([s * .6, 3.4 + i * .9, w / 2 + .03], [1, 0, 0], [0, 0, 1], .32, .4); k.window([s * (w / 2 + .03), 3.4 + i * .9, .3], [0, 0, -s], [s, 0, 0], .32, .4); }
    k.door(0, w / 2 + .02, .85, 1.8, r.pick(PAINT));
    return { w, d: w, top: 8, H: 2.6, hips: piles(w, w, 2), beats: 1 };
  },
  mill(k, r) { // a post mill, half way to being an animal already
    const w = 4.6, d = 5.6, y0 = 1.4, h = 7.4, c = r.pick(TIMBER).map(x => x * 1.75);
    k.walls(0, 0, w, d, y0, h, c, { along: 'v', hl: .95, hw: .19, jit: .06 }); k.face([-w / 2, y0, -d / 2], [w, 0, 0], [0, 0, d], [.16, .11, .08], { cov: .9 });
    k.roof(0, 0, w, d, h, 2.8, 'z', r.pick(TILE), { hl: .7 }); for (const s of [-1, 1]) k.gable(0, s * d / 2, w, h, 2.8, s, 'z', c, { along: 'u' });
    k.walls(0, 0, 1, 1, BASE, y0, [.25, .18, .12], { hl: .5, hw: .2 }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.line([a * 1.8, BASE, b * 2], [0, y0 + .2, 0], [0, 0, 1], .2, [.24, .17, .12]);
    k.window([-1.1, 4.6, d / 2 + .03], [1, 0, 0], [0, 0, 1], .7, .8); for (const s of [-1, 1]) k.window([s * (w / 2 + .03), 5, 0], [0, 0, -s], [s, 0, 0], .7, .8); k.window([0, 4.8, -d / 2 - .03], [-1, 0, 0], [0, 0, -1], .8, .9);
    k.line([-1, y0 - .6, -d / 2 - 2.4], [-1, y0 + 1.6, -d / 2], [0, .5, -1], .28, [.33, .24, .16]);
    const hub = [0, 7.1, d / 2 + .75], n = [0, 0, 1];
    k.line([0, 7.1, d / 2 - .2], [0, 7.1, d / 2 + .9], [0, 1, 0], .3, [.3, .2, .13]);
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4 + .3, u = [Math.cos(a), Math.sin(a), 0], v = [-Math.sin(a), Math.cos(a), 0], L = 6.6;
      k.line(hub, V.mad(hub, u, L), n, .13, [.3, .2, .13], 0, 1);
      for (let j = 0; j < 8; j++) { const p = V.mad(hub, u, 1.5 + j * .7); k.line(p, V.mad(p, v, 1.45), n, .06, [.36, .26, .17], 0, 1); if (j < 7) k.line(V.mad(V.mad(p, u, .35), v, .12), V.mad(V.mad(p, u, .35), v, 1.35), n, .36, k.jit([.84, .77, .62], .05), 0, 1); }
      k.line(V.mad(V.mad(hub, u, 1.5), v, 1.45), V.mad(V.mad(hub, u, 6.5), v, 1.45), n, .06, [.36, .26, .17], 0, 1);
      const q = [V.mad(V.mad(hub, u, 1.4), v, .1), V.mad(V.mad(hub, u, 6.5), v, .1), V.mad(V.mad(hub, u, 6.5), v, 1.4), V.mad(V.mad(hub, u, 1.4), v, 1.4)]; k.tri(q[0], q[1], q[2], n, [.78, .7, .55], 0, 1); k.tri(q[0], q[2], q[3], n, [.78, .7, .55], 0, 1);
    }
    return { w, d, top: 11, H: 4.6, hips: piles(3.6, 4.4, 2), beats: 2, hub };
  },
  church(k, r) {
    const st = [.7, .66, .57], st2 = [.6, .57, .5], nd = 19, nw = 9, nh = 8, hr = 6.6, tz = nd / 2 + 1.5, tw = 6.6, th = 19;
    k.foot(0, -1, nw, nd); k.foot(0, tz, tw, tw);
    k.walls(0, -1, nw, nd, .3, nh, st, { hl: .8, hw: .24, alt: st2 }); k.roof(0, -1, nw, nd, nh, hr, 'z', SLATE[0], { hl: .95, hw: .27, alt: SLATE[1] }); k.gable(0, -1 - nd / 2, nw, nh, hr, -1, 'z', st, { hl: .8, hw: .24 });
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
      const z = -1 - nd / 2 + 1.8 + i * 3.7; k.window([s * (nw / 2 + .04), 4.6, z + 1.3], [0, 0, -s], [s, 0, 0], 1.3, 3.8, { arch: true, frame: [.78, .74, .64] });
      k.walls(s * (nw / 2 + .55), z - .5, 1.1, .8, .3, 6, st2, { hl: .5, hw: .2, top: [.75, .72, .65], topMat: MAT.ROOF });
    }
    for (let i = -1; i < 2; i++) k.window([i * 2.6, 4.8 + (i ? 0 : 1), -1 - nd / 2 - .04], [-1, 0, 0], [0, 0, -1], 1.4, 4.2, { arch: true });
    k.walls(0, tz, tw, tw, .3, th, st, { hl: .8, hw: .24, alt: st2 });
    for (const y of [6.5, 12.5, th]) for (const [a, b, n] of [[[-1, 1], [1, 1], [0, 0, 1]], [[1, 1], [1, -1], [1, 0, 0]], [[-1, -1], [-1, 1], [-1, 0, 0]], [[1, -1], [-1, -1], [0, 0, -1]]]) k.line([a[0] * 3.5, y, tz + a[1] * 3.5], [b[0] * 3.5, y, tz + b[1] * 3.5], n, .2, [.8, .75, .65]);
    for (const [c, rt, n] of [[[0, 16, tz + tw / 2 + .04], [1, 0, 0], [0, 0, 1]], [[tw / 2 + .04, 16, tz], [0, 0, -1], [1, 0, 0]], [[-tw / 2 - .04, 16, tz], [0, 0, 1], [-1, 0, 0]], [[0, 16, tz - tw / 2 - .04], [-1, 0, 0], [0, 0, -1]]]) for (const s of [-1, 1]) k.window(V.mad(c, rt, s * 1.35), rt, n, 1.3, 3.2, { arch: true });
    k.window([0, 9.4, tz + tw / 2 + .04], [1, 0, 0], [0, 0, 1], 2.2, 3, { arch: true }); k.door(0, tz + tw / 2 + .04, 2.2, 3.6, [.3, .17, .11]);
    k.spire(0, tz, tw, th, 17, SLATE[1], 8); for (const a of [-1, 1]) for (const b of [-1, 1]) k.spire(a * 2.9, tz + b * 2.9, 1.2, th, 3.2, SLATE[2], 4);
    const hips = piles(nw, nd, 5).map(h => [h[0], h[1] - 1]).concat([[-2.8, tz + 2.6], [2.8, tz + 2.6]]);
    return { w: nw + 2.4, d: nd + tw, top: 36, H: 5.4, hips, beats: 2, bells: true };
  },
  hall(k, r) { // the department
    const w = 15, d = 9, hw = 10, hr = 6, b = BRICK[1], st = [.8, .74, .6], tw = 4.8, tz = d / 2 - 1, th = 22;
    k.foot(0, 0, w, d); k.walls(0, 0, w, d, .3, hw, b, { alt: BRICK[3] });
    // the painter's initials, on the underside
    for (const [a, c, e, f] of [[-3, -1.3, -3, 1], [-3, 1, -3.6, 1.4], [-3.6, 1.4, -4.2, .9], [-1.7, 0, -1.2, 1.4], [-1.2, 1.4, -.7, 0], [.4, -1.3, .4, 1.4], [.4, 1.4, 1.7, 1.4], [3, -.9, 3, 1.4], [3.8, 1.4, 4.7, 1.4], [3.8, 1.4, 3.8, .1], [3.8, .1, 4.6, .1], [4.6, .1, 4.6, -1.2], [4.6, -1.2, 3.7, -1.2]]) k.line([-a, BASE - .06, c], [-e, BASE - .06, f], [0, -1, 0], .11, [.93, .84, .62]);
    k.roof(0, 0, w - .5, d, hw, hr, 'x', SLATE[0], { hl: .9, hw: .26, alt: SLATE[2] });
    for (const s of [-1, 1]) k.gable(s * w / 2, 0, d, hw, hr, s, 'x', b);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = s * (tw / 2 + 1.1 + i * 1.75); for (let f = 0; f < 2; f++) k.window([x, 4.7 + f * 3, d / 2 + .04], [1, 0, 0], [0, 0, 1], 1.1, 1.9, { shutter: [.55, .16, .12], frame: st }); k.window([x, 1.8, d / 2 + .04], [1, 0, 0], [0, 0, 1], 1.2, 2.1, { arch: true, frame: st }); }
    for (let i = -3; i < 4; i++) for (let f = 0; f < 2; f++) k.window([i * 2, 4 + f * 3.4, -d / 2 - .04], [-1, 0, 0], [0, 0, -1], 1, 1.8, { frame: st });
    for (const y of [3.3, 6.4, hw]) k.line([-w / 2, y, d / 2 + .1], [w / 2, y, d / 2 + .1], [0, 0, 1], .15, st);
    k.walls(0, tz, tw, tw, .3, th, b, { alt: BRICK[3] }); for (const s of [-1, 1]) for (let y = 1; y < th; y += 1.5) k.line([s * tw * .46, y, tz + tw / 2 + .06], [s * tw * .46, y + .7, tz + tw / 2 + .06], [0, 0, 1], .22, k.jit(st, .04));
    for (const y of [11, 16, th]) for (const n of [[0, 0, 1], [0, 0, -1]]) k.line([-tw / 2 - .2, y, tz + n[2] * (tw / 2 + .1)], [tw / 2 + .2, y, tz + n[2] * (tw / 2 + .1)], n, .18, st);
    // clock faces, front and back; the hands are strokes, set to the real time by the renderer
    for (const s of [1, -1]) { const z = tz + s * (tw / 2 + .12), n = [0, 0, s]; for (let i = 0; i < 9; i++) { const y = 13.6 + (i - 4) * .4, q = Math.sqrt(Math.max(.1, 1.85 ** 2 - ((i - 4) * .4) ** 2)); k.line([-q, y, z], [q, y, z], n, .24, [.92, .87, .72]); } for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; k.line([Math.sin(a) * 1.45, 13.6 + Math.cos(a) * 1.45, z + s * .05], [Math.sin(a) * 1.8, 13.6 + Math.cos(a) * 1.8, z + s * .05], n, .09, [.62, .42, .12]); }
      for (const [L, wd, part] of [[1, .13, 2], [1.5, .09, 3]]) k.line([0, 13.4, z + s * .12], [0, 13.6 + L, z + s * .12], n, wd, [.12, .09, .08], 0, part); }
    for (const [c, rt, n] of [[[0, 19, tz + tw / 2 + .04], [1, 0, 0], [0, 0, 1]], [[tw / 2 + .04, 19, tz], [0, 0, -1], [1, 0, 0]], [[-tw / 2 - .04, 19, tz], [0, 0, 1], [-1, 0, 0]], [[0, 19, tz - tw / 2 - .04], [-1, 0, 0], [0, 0, -1]]]) k.window(c, rt, n, 2.2, 3, { arch: true, frame: st });
    k.door(0, tz + tw / 2 + .04, 1.8, 3.2, [.18, .3, .24]);
    k.walls(0, tz, 3.4, 3.4, th, th + 2.6, st, { hl: .5, hw: .2 }); k.spire(0, tz, 4.2, th + 2.6, 7.5, SLATE[1], 8);
    for (const s of [-1, 1]) { const x = s * (w / 2 - .3); k.line([x, hw + 1, d / 2], [x, hw + 6.5, d / 2], [0, 0, 1], .08, [.2, .15, .1]); for (let i = 0; i < 4; i++) k.line([x + .1, hw + 6.2 - i * .5, d / 2], [x + 3.1 - i * .1, hw + 6.2 - i * .5, d / 2], [0, 0, 1], .28, [[.75, .16, .1], [.93, .8, .35], [.14, .12, .1], [.75, .16, .1]][i], MAT.CLOTH); }
    k.chimney(-w * .33, -1.5, hw + 3, hw + hr + 1.6, 1.1); k.chimney(w * .33, -1.5, hw + 3, hw + hr + 1.6, 1.1);
    return { w, d: d + 2, top: 32, H: 5, hips: piles(w, d, 2).concat([[-w * .15, d * .42], [w * .15, d * .42], [-w * .15, -d * .42], [w * .15, -d * .42]]), beats: 2, bells: true, clock: [0, 13.6, tz] };
  },
};

function buildTown(seed) {
  const list = ['church', 'hall', 'mill', 'barn', 'mill', 'barn', 'barn'];
  const r = rngFrom(seed);
  for (let i = 0; i < 4; i++) list.push('row');
  for (let i = 0; i < 28; i++) list.push('town');
  for (let i = 0; i < 15; i++) list.push('timber');
  for (let i = 0; i < 24; i++) list.push('cottage');
  list.push('cote', 'cote', 'privy', 'privy', 'privy');
  return list.map((kind, i) => { const k = new Kit(rngFrom(seed * 31 + i * 7919)); const m = BUILD[kind](k, k.r); return { kind, kit: k, ...m, R: Math.hypot(m.w, m.d) * .5, smoke: k.smoke || [] }; });
}

// Flatten the kits into one stroke buffer (16 floats each) and one triangle buffer (11 floats a vertex).
function packTown(town) {
  const ns = town.reduce((a, h) => a + h.kit.s.length, 0), nt = town.reduce((a, h) => a + h.kit.t.length, 0);
  const S = new Float32Array(ns * 16), T = new Float32Array(nt * 33); let i = 0, j = 0;
  town.forEach((h, id) => {
    for (const [p, t, n, w, c, mat, part] of h.kit.s) { const m = V.norm(n); S.set([p[0], p[1], p[2], w, t[0], t[1], t[2], h.kit.r(), m[0], m[1], m[2], mat + 16 * part, c[0], c[1], c[2], id], i); i += 16; }
    for (const [a, b, c, n, col, mat, part] of h.kit.t) for (const v of [a, b, c]) { T.set([v[0], v[1], v[2], n[0], n[1], n[2], col[0], col[1], col[2], mat + 16 * part, id], j); j += 11; }
    h.kit = null;
  });
  return { S, T, ns, nt };
}
