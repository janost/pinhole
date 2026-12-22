'use strict';
// Everything that can be laid on, or run after, a table. One unit is about 3.5 cm of ordinary dining room.

const curve = (f, n) => Array.from({ length: n + 1 }, (_, k) => f(k / n));
const strand = (pts, n) => { // Catmull-Rom through points
  const out = [], P = k => pts[clamp(k, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < n; j++) {
    const t = j / n, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    out.push([0, 1, 2].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)));
  }
  out.push(pts[pts.length - 1]); return out;
};
const vary = (c, r, a = .08) => c.map(v => clamp(v * (1 + (r() - .5) * 2 * a)));
const SILVER = { mat: MAT.SILVER, color: [.82, .8, .76] }, GOLD = { mat: MAT.GOLD, color: [.86, .62, .26] };

function candle(m, x, y, z, h, r, seed) {
  const w = { mat: MAT.WAX, color: [.93, .87, .72], crease: .3 }, q = rng(seed);
  const mod = (a, yy) => 1 + .05 * Math.sin(a * 3 + seed) + (yy > h * .5 ? .06 * Math.sin(a * 5 + seed * 2) : 0);
  const c = new MB().lathe([[r * 1.05, 0], [r, h * .3], [r * .98, h * .85], [r * 1.02, h * .97], [r * .8, h], [r * .3, h - r * .35], [0, h - r * .3]], 14, { ...w, mod });
  for (let k = 0; k < c.count; k++) c.p[k * 4 + 3] = clamp(c.p[k * 4 + 1] / h);
  for (let k = 0; k < 3; k++) {
    const a = q() * TAU, l = h * q.range(.2, .6), C = Math.cos(a) * r, Z = Math.sin(a) * r;
    c.tube([[C, h * .98, Z], [C * 1.05, h - l * .5, Z * 1.05], [C * 1.05, h - l, Z * 1.05]], [r * .12, r * .16, r * .24], 6, w); c.ball([C * 1.05, h - l, Z * 1.05], r * .25, 6, w);
  }
  c.tube([[0, h - r * .4, 0], [.02, h + r * .5, 0], [.06, h + r * .9, .02]], .035, 5, { mat: MAT.DARK, color: [.05, .04, .03] });
  // flame: param carries height along the flame, the vertex shader bends it
  const fl = { mat: MAT.FLAME, color: [fract(seed * .37), 1, 1] }, H = r * 4.6, b = c.count;
  c.lathe(curve(t => [r * .95 * Math.pow(Math.sin(Math.PI * Math.pow(t, .55)), .9) * (1 - t * .25), h + r * .5 + H * t], 12), 10, fl);
  for (let k = b; k < c.count; k++) c.p[k * 4 + 3] = (c.p[k * 4 + 1] - (h + r * .5)) / H;
  m.merge(c, F.at(x, y, z));
}

const PROPS = {
  plate: () => new MB().lathe([[0, 0], [2.6, 0], [2.9, .16], [4.05, .66], [4.2, .78], [4.15, .86], [3.9, .82], [2.75, .42], [2.5, .3], [0, .3]], 40, { mat: MAT.CHINA, color: [.93, .93, .9] })
    .lathe([[1.7, .4], [2.1, .45], [2.78, .94], [2.7, .98], [1.95, .62], [1.7, .6], [0, .62]], 32, { mat: MAT.CHINA, color: [.93, .93, .9], param: 1 }),
  charger: () => new MB().lathe([[0, 0], [4.6, 0], [5, .25], [6, .4], [7.65, 1.08], [7.6, 1.2], [7.3, 1.15], [5.7, .62], [5.2, .5], [0, .55]], 56, { ...SILVER, mod: (a, y, r) => r > 7 ? 1 + .018 * Math.cos(a * 24) : 1 }).scale(1.45, 1, .92),
  goblet: () => new MB()
    .lathe([[1.35, 0], [1.4, .08], [.9, .22], [.22, .42], [.17, 1.4], [.34, 1.75], [.17, 2.1], [.2, 2.5], [.9, 2.95], [1.3, 3.7], [1.36, 4.6], [1.18, 5.7]], 28, { mat: MAT.GLASS, color: [1, 1, 1] })
    .lathe([[0, 2.72], [.8, 3], [1.2, 3.7], [1.24, 4.45], [0, 4.45]], 24, { mat: MAT.WINE, color: [.34, .015, .03] }),
  coupe: () => new MB()
    .lathe([[1.2, 0], [1.25, .07], [.3, .3], [.13, .6], [.13, 2.9], [.3, 3.2], [1.5, 3.5], [1.85, 4.0], [1.8, 4.5]], 28, { mat: MAT.GLASS, color: [1, 1, 1] })
    .lathe([[0, 3.35], [1.4, 3.6], [1.68, 4.0], [1.66, 4.1], [0, 4.1]], 24, { mat: MAT.WINE, color: [.72, .42, .1] }),
  decanter: () => new MB()
    .lathe([[2.4, 0], [2.7, .25], [2.75, 2], [2.4, 3.4], [1.1, 4.6], [.62, 5.4], [.6, 6.9], [1.05, 7.5], [1, 7.6]], 48, { mat: MAT.GLASS, color: [1, 1, 1], mod: (a, y) => 1 + (y < 3 ? .03 * Math.cos(a * 12) : 0) })
    .lathe([[0, .3], [2.4, .35], [2.5, 2], [2.35, 2.9], [0, 2.9]], 28, { mat: MAT.WINE, color: [.3, .012, .03] })
    .lathe([[0, 7.3], [.55, 7.4], [.7, 7.9], [1, 8.4], [.8, 9.1], [0, 9.4]], 10, { mat: MAT.GLASS, color: [1, 1, 1], crease: 2 }),
  bottle: () => new MB()
    .lathe([[0, .4], [1.4, 0], [1.6, .15], [1.62, 5], [1.45, 5.9], [.6, 7.1], [.52, 9], [.66, 9.05], [.66, 9.4], [.5, 9.5], [0, 9.5]], 24, { mat: MAT.SHELL, color: [.03, .075, .035], param: 2 })
    .lathe([[1.65, 1.5], [1.65, 4.2]], 24, { mat: MAT.PAPER, color: [.86, .78, .6] })
    .lathe([[.68, 8.3], [.7, 9.45], [.5, 9.6], [0, 9.6]], 12, { mat: MAT.WAX, color: [.11, .008, .01] }),
  candelabrum: () => {
    const m = new MB();
    m.lathe([[3.4, 0], [3.5, .3], [3, .55], [2.1, .8], [1.9, 1.2], [.8, 1.7], [.55, 2.3], [.95, 2.9], [1.1, 3.3], [.55, 3.9], [.4, 5], [.42, 7], [.9, 7.5], [1.05, 7.9], [.6, 8.5], [.45, 9.3], [.75, 9.9], [1.25, 10.2], [1.3, 10.4], [.8, 10.45], [.7, 10.6]], 64, { ...SILVER, mod: (a, y) => 1 + (y < 1.1 || (y > 2.5 && y < 3.6) || (y > 7.2 && y < 8.4) ? .06 * Math.cos(a * 8) : 0) });
    candle(m, 0, 10.4, 0, 5.4, .55, 3);
    for (let k = 0; k < 4; k++) {
      const a = k * TAU / 4 + .5, c = Math.cos(a), s = Math.sin(a), P = (r, y) => [c * r, y, s * r];
      m.tube(strand([P(.4, 7.6), P(1.8, 6.2), P(3.6, 5.7), P(4.9, 6.7), P(4.8, 8.2)], 6), t => .3 - .1 * Math.sin(t * Math.PI), 8, SILVER);
      m.tube(strand([P(2.4, 5.9), P(2.9, 7.1), P(2.2, 7.6), P(1.9, 7)], 5), t => .2 * (1 - t * .6), 6, SILVER); // scroll
      m.merge(new MB().lathe([[.2, 0], [.5, .25], [1.1, .4], [1.15, .55], [.7, .6], [.68, 1]], 16, SILVER), F.at(c * 4.8, 8.1, s * 4.8));
      candle(m, c * 4.8, 8.8, s * 4.8, [4.4, 3.6, 4.9, 2.9][k], .5, k * 7 + 11);
    }
    return m;
  },
  candlestick: () => {
    const m = new MB().lathe([[2.1, 0], [2.2, .25], [1.7, .5], [.7, .9], [.4, 1.5], [.75, 2.1], [.4, 2.7], [.33, 4.2], [.7, 4.8], [.45, 5.2], [1.2, 5.6], [1.25, 5.8], [.75, 5.85], [.7, 6.2]], 48, { ...SILVER, mod: (a, y) => 1 + (y < .8 ? .05 * Math.cos(a * 8) : 0) });
    candle(m, 0, 6, 0, 5, .55, 19); return m;
  },
  goose: () => {
    const f = (x, y, z) => {
      const az = Math.abs(z);
      let d = S.ell(x, y - 3.9, z, 5.6, 3.1, 3.5);
      d = S.smin(d, S.ell(x - 2.2, y - 4.9, az - .9, 3.4, 2.2, 2), 1.4);
      d = S.smin(d, S.cap(x, y, az, [-2.2, 4.1, 3.3], [-6.4, 4.7, 2.7], 1.75, .75), .7);
      d = S.smin(d, S.cap(x, y, az, [1.6, 4.6, 3.6], [4.4, 3, 4], .9, .7), .5);
      d = S.smin(d, S.cap(x, y, az, [4.4, 3, 4], [.4, 2.9, 4.5], .65, .3), .4);
      const bone = Math.min(S.cap(x, y, az, [-6, 4.7, 2.7], [-8.4, 5.1, 2.5], .3, .27), S.sph(x + 8.5, y - 5.3, az - 2.25, .42), S.sph(x + 8.55, y - 4.95, az - 2.75, .4));
      return Math.min(S.smax(d, -(S.ell(x + 5.8, y - 3.9, z, 1.8, 1.1, 1.2)), .4), bone);
    };
    const m = new MB().sdf(f, [-9.4, .4, -5.6], [6.4, 8, 5.6], .3, x => x < -7 ? { mat: MAT.BONE, color: [.88, .82, .7] } : { mat: MAT.ROAST, color: [.62 - .05 * Math.sin(x * .7), .27, .07], param: 0 });
    for (const s of [-1, 1]) { // paper frills
      const c = [-6.9, 4.85, 2.65 * s];
      for (let k = 0; k < 18; k++) { const a = k / 18 * TAU, u = [0, Math.cos(a), Math.sin(a)], v = [0, Math.cos(a + .28), Math.sin(a + .28)]; m.poly([V.mad(c, u, .5), V.mad(c, v, .5), V.add(V.mad(c, v, .95), [-.9, 0, 0]), V.add(V.mad(c, u, 1.05), [-1.1, .1, 0])], { mat: MAT.LINEN, color: [.95, .93, .88] }); }
    }
    const r = rng(5), g = { mat: MAT.LEAF, color: [.13, .25, .06] };
    for (let k = 0; k < 26; k++) { const a = k / 26 * TAU, R = r.range(.85, 1.1), c = [Math.cos(a) * 7.6 * R, .9, Math.sin(a) * 4.7 * R]; leaf(m, c, [Math.cos(a) * .8 + r() - .5, r.range(.1, .7), Math.sin(a) * .8 + r() - .5], r.range(1.4, 2.3), .7, g); }
    for (let k = 0; k < 9; k++) { const a = r() * TAU; m.ball([Math.cos(a) * 7.2, 1.3, Math.sin(a) * 4.6], r.range(.6, .8), 14, { mat: MAT.FRUIT, color: r() < .5 ? [.85, .38, .04] : [.45, .06, .08] }); }
    return m;
  },
  ham: () => {
    const f = (x, y, z) => {
      let d = S.smin(S.ell(x - .6, y - 3.4, z, 4.6, 3.3, 3.3), S.cap(x, y, z, [-2, 3.6, 0], [-6.4, 4.5, 0], 2.4, 1), 1.6);
      if (d < 1) { const u = Math.abs(fract((x + z * .8 + y * .3) * .42) - .5), v = Math.abs(fract((x - z * .8 - y * .3) * .42) - .5); d += .13 * Math.exp(-Math.min(u, v) * 26) * sstep(1.2, 3.2, y); }
      d = S.smax(d, x - 3.7, .3);
      return Math.min(d, S.cap(x, y, z, [-6.2, 4.4, 0], [-8.6, 5, 0], .55, .45), S.sph(x + 8.7, y - 5.35, z - .35, .62), S.sph(x + 8.8, y - 4.8, z + .4, .58), S.cyl(y - 3.4, x - 3.5, z, .7, .35, .1));
    };
    return new MB().sdf(f, [-9.8, -.1, -4], [4.5, 7.2, 4], .26, (x, y, z) => {
      if (x < -6.9) return { mat: MAT.BONE, color: [.9, .84, .72] };
      if (x > 3.55) { const r = Math.hypot(y - 3.4, z); return r < .72 ? { mat: MAT.BONE, color: [.92, .86, .74] } : r > 2.75 ? { mat: MAT.ICING, color: [.95, .85, .75] } : { mat: MAT.ROAST, color: [.8, .33, .3], param: 1 }; }
      return { mat: MAT.ROAST, color: [.6, .2, .06], param: 2 };
    });
  },
  fish: () => {
    const b = x => .7 * Math.sin(x * .32);
    const f = (x, y, z) => {
      const q = z - b(x), t = clamp((x + 8) / 14), r = Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.pow(t, .8))));
      let d = (Math.hypot((y - 1.9) / 1.25, q) - 1.55 * r) * .7; d = Math.max(d, Math.abs(x + 1) - 7.2);
      d = S.smin(d, S.box(x + 8.4, y - 2, q, 1.3, 1.1 - (x + 7.4) * .55, .12, .1) * .8, .6);
      d = S.smin(d, S.box(x + .5, y - 3.7 + Math.abs(x + .5) * .22, q, 3, .6, .08, .05) * .8, .4);
      return S.smax(d, -S.cap(x, y, q, [6.9, 1.6, 0], [5.2, 1.5, 0], .22), .15);
    };
    const m = new MB().sdf(f, [-10.6, 0, -2.6], [6.8, 5, 2.6], .24, (x, y) => ({ mat: MAT.SHELL, color: y > 2.6 ? [.16, .22, .27] : y > 1.6 ? [.55, .6, .6] : [.86, .84, .78], param: x > 3.6 ? 3 : 1 }));
    for (const s of [-1, 1]) { m.ball([4.7, 2.35, b(4.7) + s * .93], .36, 12, { mat: MAT.CHINA, color: [.95, .93, .8], param: 9 }, [1, 1, .5]); m.ball([4.72, 2.36, b(4.7) + s * 1.08], .2, 10, { mat: MAT.SHELL, color: [.01, .01, .01], param: 2 }, [1, 1, .5]); }
    const r = rng(9);
    for (let k = 0; k < 7; k++) { const x = -5 + k * 1.6; m.merge(lemonSlice(), F.euler([x, .75, b(x) + 2.7 + (k % 2) * .3], .5 + r() * .3, r(), 0, .95)); }
    for (let k = 0; k < 22; k++) leaf(m, [r.range(-8, 6), .7, r.sign() * r.range(1.8, 3.6)], [r() - .5, r.range(.1, .6), r() - .5], r.range(.8, 1.6), .4, { mat: MAT.LEAF, color: [.2, .36, .1] });
    return m;
  },
  lobster: () => {
    const m = new MB(), R = { mat: MAT.SHELL, color: [.62, .07, .025], param: 0 };
    const f = (x, y, z) => {
      const az = Math.abs(z); let d = S.ell(x - 1.6, y - 2, z, 3.3, 1.35, 1.35);
      d = S.smin(d, S.cap(x, y, z, [4.3, 2.3, 0], [5.8, 2.9, 0], .5, .06), .5);
      for (let k = 0; k < 6; k++) { const t = k / 5, a = t * 1.5, X = -1.6 - 3.6 * Math.sin(a) * .95 - t * .8, Y = 2.1 + .5 * Math.sin(a * 2) - 1.1 * t; d = S.smin(d, S.ell(x - X, y - Y, z, .82, 1.12 - t * .35, 1.25 - t * .35), .12); }
      for (let k = 0; k < 3; k++) d = S.smin(d, S.ell(x + 6.9 - Math.abs(k - 1) * .3, y - .75, z - (k - 1) * 1.05, 1.15, .16, .62), .1);
      d = S.smin(d, S.cap(x, y, az, [3.4, 1.7, 1], [4.6, 1.5, 3.4], .34, .4), .2);
      d = S.smin(d, S.cap(x, y, az, [4.6, 1.5, 3.4], [6.6, 1.5, 3.6], .42, .6), .2);
      const claw = S.smin(S.ell(x - 8.4, y - 1.5, az - 3.6, 2.2, .75, 1.15), S.cap(x, y, az, [9.3, 1.5, 4.1], [11.3, 1.5, 3.4], .62, .1), .5);
      d = S.smin(d, S.smax(claw, -S.cap(x, y, az, [9.6, 1.5, 3.15], [12, 1.5, 3.1], .28, .5), .1), .2);
      return S.smin(d, S.cap(x, y, az, [9, 1.5, 2.7], [11.1, 1.5, 3], .38, .08), .12);
    };
    m.sdf(f, [-8.6, 0, -5.6], [12, 4, 5.6], .25, (x, y) => ({ ...R, color: y < 1.1 ? [.75, .22, .08] : [.6, .065, .025] }));
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) { const x = 2.6 - k * 1.1; m.tube(strand([[x, 1.5, s * 1], [x - .1, 2.2, s * 2.3], [x - .5, 1.1, s * 3.4], [x - .9, .5, s * 4]], 4), t => .2 - .14 * t, 6, R); }
      m.tube(strand([[4.6, 2.6, s * .4], [7, 5, s * 1.4], [6, 7.4, s * 3.4], [2, 8.2, s * 4.8]], 8), t => .13 - .1 * t, 5, R);
      m.tube([[4.6, 2.5, s * .55], [5.1, 2.9, s * .8]], .12, 5, R); m.ball([5.15, 2.98, s * .83], .24, 8, { mat: MAT.SHELL, color: [.01, .01, .01], param: 2 });
    }
    return m;
  },
  jelly: () => { // a moulded castle, white here and tinted per instance
    const flute = n => (a, y, r) => 1 + .075 * Math.cos(a * n) * (r > .3 ? 1 : 0), o = { mat: MAT.JELLY, color: [1, 1, 1], crease: .2 };
    const m = new MB().lathe([[0, .02], [4.4, .02], [4.6, .3], [4.35, 2.4], [4.05, 2.9], [3.5, 3.05]], 96, { ...o, mod: flute(12) });
    m.lathe([[3.6, 3], [3.5, 4.8], [3.2, 5.3], [2.5, 5.5]], 84, { ...o, mod: flute(9) });
    m.lathe([[2.55, 5.4], [2.4, 6.8], [2.05, 7.5], [1.3, 8.0], [.55, 8.2], [0, 8.25]], 72, { ...o, mod: flute(6) });
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; m.ball([Math.cos(a) * 4.02, 3.05, Math.sin(a) * 4.02], .6, 12, o, [1, .8, 1]); }
    return m;
  },
  blancmange: () => new MB().lathe([[0, .02], [3.2, .02], [3.35, .25], [3.0, 2.2], [2.4, 3.3], [1.3, 3.9], [.6, 3.75], [0, 3.6]], 72, { mat: MAT.JELLY, color: [1, 1, 1], crease: .2, mod: (a, y, r) => 1 + .09 * Math.sin(a * 8 + y * .9) * (r > .3 ? 1 : 0) }),
  cakestand: () => new MB().lathe([[2.6, 0], [2.7, .2], [1.4, .6], [.55, 1.2], [.5, 2.4], [.9, 3], [3, 3.25], [5.6, 3.4], [5.8, 3.2], [5.95, 3.3], [5.85, 3.65], [5.6, 3.6], [0, 3.6]], 48, { mat: MAT.CHINA, color: [.93, .93, .9], mod: (a, y, r) => r > 5.7 ? 1 + .02 * Math.cos(a * 20) : 1 }),
  cake: () => {
    const m = PROPS.cakestand(), I = { mat: MAT.ICING, color: [.96, .9, .84] }, P = { mat: MAT.ICING, color: [.9, .55, .55] };
    let y = 3.6;
    [[4.8, 2.6], [3.5, 2.3], [2.2, 2]].forEach(([r, h]) => {
      m.lathe([[r, y], [r, y + h - .2], [r - .2, y + h], [0, y + h]], 48, I);
      const n = Math.round(r * 6.2), g = Math.round(r * 1.7);
      for (let k = 0; k < n; k++) { const a = k / n * TAU; m.ball([Math.cos(a) * r, y + .2, Math.sin(a) * r], .36, 8, P, [1, .8, 1]); m.ball([Math.cos(a) * (r - .25), y + h + .1, Math.sin(a) * (r - .25)], .3, 8, I, [1, 1.1, 1]); }
      for (let k = 0; k < g; k++) { // swags
        const a0 = k / g * TAU, a1 = (k + 1) / g * TAU, Y = y;
        m.tube(curve(q => { const a = mix(a0, a1, q); return [Math.cos(a) * (r + .06), Y + h - .35 - .75 * Math.sin(q * Math.PI), Math.sin(a) * (r + .06)]; }, 8), .13, 5, P);
        m.ball([Math.cos(a0) * (r + .1), y + h - .35, Math.sin(a0) * (r + .1)], .24, 8, { mat: MAT.FRUIT, color: [.5, .02, .04] });
      }
      y += h;
    });
    m.ball([0, y + .55, 0], .62, 14, { mat: MAT.FRUIT, color: [.55, .02, .04] }); m.tube([[0, y + 1.1, 0], [.3, y + 2, .1], [.9, y + 2.6, .1]], .05, 5, { mat: MAT.LEAF, color: [.2, .3, .08] });
    return m;
  },
  croquembouche: () => {
    const m = PROPS.cakestand(), r = rng(3);
    for (let l = 0; l < 11; l++) {
      const R = 4.1 * (1 - l / 11.6), y = 4.3 + l * 1.12, n = Math.max(1, Math.round(R * TAU / 1.42));
      for (let k = 0; k < n; k++) { const a = (k + (l % 2) * .5) / n * TAU; m.ball([Math.cos(a) * R, y, Math.sin(a) * R], r.range(.74, .84), 10, { mat: MAT.CRUST, color: vary([.74, .45, .17], r, .15), param: 2, aoDown: 1 }, [1, .86, 1]); }
    }
    for (let k = 0; k < 9; k++) { // spun sugar
      const p = r() * 6;
      m.tube(curve(t => { const y = 3.8 + t * 12.5, R = 5.1 * (1 - t) + .35 + .2 * Math.sin(t * 30 + k); return [Math.cos(p + t * 7 + k) * R, y, Math.sin(p + t * 7 + k) * R]; }, 46), .035, 4, { mat: MAT.WINE, color: [.85, .5, .1] });
    }
    return m;
  },
  fruit: () => {
    const m = PROPS.cakestand(), r = rng(21), cols = [[.85, .36, .03], [.72, .09, .05], [.62, .62, .1], [.8, .2, .1], [.9, .62, .1]];
    for (let l = 0; l < 5; l++) {
      const R = 4.1 * (1 - l / 4.6), n = Math.max(1, Math.round(R * TAU / 2.6));
      for (let k = 0; k < n; k++) {
        const a = (k + l * .5 + r() * .15) / n * TAU, c = r.pick(cols), p = [Math.cos(a) * R, 4.8 + l * 1.95, Math.sin(a) * R];
        m.ball(p, r.range(1.18, 1.36), 18, { mat: MAT.FRUIT, color: vary(c, r, .1), param: r() * .9, aoDown: 1 }, [1, .93, 1]); m.tube([[p[0], p[1] + 1.05, p[2]], [p[0] + .12, p[1] + 1.6, p[2]]], .06, 4, { mat: MAT.DARK, color: [.12, .07, .03] });
      }
    }
    for (const a of [.6, 2.7, 4.6]) m.merge(PROPS.grapes(), F.euler([Math.cos(a) * 4.6, 3.6, Math.sin(a) * 4.6], 0, -a, -.75, .8));
    for (let k = 0; k < 16; k++) { const a = r() * TAU; leaf(m, [Math.cos(a) * 4.6, 4.2, Math.sin(a) * 4.6], [Math.cos(a), r.range(-.6, .5), Math.sin(a)], r.range(1.6, 2.6), 1, { mat: MAT.LEAF, color: vary([.14, .27, .06], r, .3) }); }
    return m;
  },
  grapes: () => {
    const m = new MB(), r = rng(8);
    for (let l = 0; l < 8; l++) {
      const R = 1.7 * Math.sin(Math.PI * Math.pow((l + .7) / 9, .6)), n = Math.max(1, Math.round(R * TAU / .85));
      for (let k = 0; k < n; k++) { const a = (k + r() * .6) / n * TAU; m.ball([l * .72 + r() * .2, Math.max(.45, .8 + Math.sin(a) * R * .55), Math.cos(a) * R], r.range(.44, .52), 10, { mat: MAT.FRUIT, color: vary([.2, .03, .13], r, .4), param: 2, aoDown: 1 }); }
    }
    m.tube(strand([[-1.4, 1.6, .2], [0, 1.2, 0], [2, 1, 0]], 5), .1, 5, { mat: MAT.LEAF, color: [.28, .24, .08] });
    return m;
  },
  braid: () => {
    const m = new MB(), W = t => Math.sin(Math.PI * clamp(t * .94 + .03));
    for (let k = 0; k < 3; k++) m.tube(curve(t => { const w = W(t), a = t * 15 + k * TAU / 3; return [-7 + t * 14, 1.6 + .53 * w * Math.sin(a * 2 + 1), 1.65 * w * Math.sin(a)]; }, 90), t => .35 + 1.15 * Math.pow(W(t), .6), 14, { mat: MAT.CRUST, color: [.66, .33, .1], param: 0 });
    return m;
  },
  loaf: () => {
    const slash = (x, z) => { let w = 0; for (let k = -2; k <= 2; k++) { const u = x - k * 1.7 - z * .5; w = Math.max(w, Math.exp(-u * u * 6)); } return w; };
    const f = (x, y, z) => { let d = S.ell(x, y - 2.2, z, 5.4, 2.6, 3.1); d = S.smax(d, .05 - y, .5); if (d < .8) d += .5 * slash(x, z) * sstep(2.4, 3.9, y); return d; };
    return new MB().sdf(f, [-6, -.2, -3.6], [6, 5.3, 3.6], .28, (x, y, z) => { const w = slash(x, z) * sstep(2.6, 4, y); return { mat: MAT.CRUST, color: V.lerp([.56, .27, .08], [.9, .74, .48], w), param: w }; });
  },
  cheese: () => {
    const r = rng(4), H = Array.from({ length: 26 }, () => { const a = r() * TAU, R = r.range(.6, 5.4); return [Math.cos(a) * R, r.range(.5, 3.4), Math.sin(a) * R, r.range(.25, .85)]; });
    const f = (x, y, z) => { // a wheel with a wedge taken and holes throughout
      let d = S.cyl(x, y - 2, z, 5.4, 1.95, .35); d = S.smax(d, -Math.max(z * .97 - x * .25 - .1, -z * .3 - x * .95 + .1) * 1, .12) * 1;
      for (const h of H) d = S.smax(d, -S.sph(x - h[0], y - h[1], z - h[2], h[3]), .08); return d;
    };
    return new MB().sdf(f, [-5.7, -.1, -5.7], [5.7, 4.3, 5.7], .26, (x, y, z, N) => Math.hypot(x, z) > 5.2 && Math.abs(N[1]) < .8 ? { mat: MAT.CHEESE, color: [.68, .28, .06], param: 1 } : { mat: MAT.CHEESE, color: [.92, .7, .27], param: 0 });
  },
  tureen: () => {
    const C = { mat: MAT.CHINA, color: [.93, .93, .9], param: 2 }, m = new MB();
    m.lathe([[2.8, 0], [2.9, .3], [1.9, .8], [2.1, 1.2], [4, 2], [5, 3.4], [5.1, 4.6], [5.4, 4.9], [5.3, 5.1], [5, 5.1]], 48, { ...C, mod: (a, y) => 1 + (y > 1.5 && y < 4.7 ? .03 * Math.cos(a * 10) : 0) });
    m.lathe([[5, 5], [4.6, 5.8], [3.2, 6.7], [1.2, 7.2], [.5, 7.4], [.45, 7.8], [.9, 8.3], [.6, 8.9], [0, 9.05]], 48, { ...C, mod: (a, y) => 1 + (y < 6.8 ? .03 * Math.cos(a * 10) : 0) }).scale(1.25, 1, 1);
    for (const s of [-1, 1]) m.tube(strand([[s * 6, 4.4, 0], [s * 7.6, 5, 0], [s * 8, 3.6, 0], [s * 6.9, 2.7, 0], [s * 5.8, 2.9, 0]], 6), .32, 10, C);
    return m;
  },
  lemon: () => { // half peeled, the peel trails off
    const m = new MB(), Z = { mat: MAT.FRUIT, color: [.9, .66, .05], param: .5 }, W = { mat: MAT.ICING, color: [.95, .9, .68] };
    const f = (x, y, z) => S.smin(S.ell(x, y - 1.5, z, 1.9, 1.5, 1.5), S.cap(x, y, z, [1.4, 1.5, 0], [2.3, 1.5, 0], .5, .2), .5);
    m.sdf(f, [-2.2, -.1, -1.8], [2.8, 3.3, 1.8], .17, x => x < -.2 ? { mat: MAT.JELLY, color: [.95, .78, .3], param: 1 } : Z);
    ribbon(m, strand([[-.2, 2.95, 0], [-1, 2.2, 1.7], [-2.2, .9, 1.4], [-3.4, .5, .2], [-3.2, .7, -1.2], [-4.2, .5, -1.8], [-5.4, .6, -.8], [-5.2, .9, .6], [-6.3, .5, 1.2]], 8), .55, Z, W, .1);
    return m;
  },
  pineapple: () => {
    const f = (x, y, z) => { let d = S.ell(x, y - 3.2, z, 2.15, 3.2, 2.15); if (d < .9) { const a = Math.atan2(z, x), u = fract(a / TAU * 13 + y * .62) - .5, v = fract(a / TAU * 13 - y * .62) - .5; d -= .3 * Math.max(0, 1 - 2.2 * Math.max(Math.abs(u), Math.abs(v))) + .02; } return d; };
    const m = new MB().sdf(f, [-2.7, -.2, -2.7], [2.7, 6.8, 2.7], .17, () => ({ mat: MAT.FRUIT, color: [.72, .42, .07], param: .5 })), r = rng(14);
    for (let k = 0; k < 34; k++) { const t = k / 34, a = k * 2.4; leaf(m, [Math.cos(a) * .7 * (1 - t), 6 + t * 1.2, Math.sin(a) * .7 * (1 - t)], [Math.cos(a) * (1 - t * .8), 1 + t, Math.sin(a) * (1 - t * .8)], r.range(2.2, 3.4), .42, { mat: MAT.LEAF, color: vary([.13, .26, .1], r, .25) }); }
    return m;
  },
  fork: () => new MB().sdf((x, y, z) => {
    const h = .2 + .22 * Math.sin(clamp((x + 1) / 5) * Math.PI), w = x < -1 ? .2 + .16 * sstep(-1.5, -4, x) : mix(.15, .55, sstep(1.1, 2, x));
    let d = S.box(x, y - h, z, 4, .08, w, .06); if (x > 1.9) d = Math.max(d, .1 - Math.abs(Math.abs(z) - .2)); return d * .8;
  }, [-4.3, -.1, -.7], [4.3, .8, .7], .13, () => SILVER),
  knife: () => new MB().sdf((x, y, z) => { const b = x > -.6; return S.box(x, y - .18, z - (x > 3 ? .12 * (x - 3) : 0), 4.4, b ? .06 : .15, b ? .34 : .24, .05) * .85; }, [-4.7, -.1, -.7], [4.7, .5, .8], .12, x => x > -.6 ? SILVER : { mat: MAT.BONE, color: [.85, .78, .62] }),
  spoon: () => new MB().sdf((x, y, z) => { let d = S.box(x + 1.3, y - .25 - .1 * Math.sin(x), z, 2.7, .08, .15 + .12 * sstep(-2, -4, x), .06); d = S.smin(d, S.ell(x - 2.5, y - .3, z, 1.4, .3, .85), .2); return S.smax(d, -S.ell(x - 2.5, y - .55, z, 1.3, .38, .75), .06); }, [-4.3, -.1, -1], [4.2, .9, 1], .12, () => SILVER),
  bones: () => { // what the goose looks like later
    const m = new MB(), B = { mat: MAT.BONE, color: [.86, .8, .68] };
    m.tube(strand([[-6, 1, 0], [-3, 2.2, 0], [0, 2.4, 0], [3, 1.6, 0], [6, 2.4, .3], [7.4, 3.8, .6]], 6), t => .5 - .25 * t, 8, B);
    for (let k = 0; k < 9; k++) { const x = -3.4 + k * .8, w = 2.3 * Math.sin((k + 1.5) / 11 * Math.PI) + .5; for (const s of [-1, 1]) m.tube(strand([[x, 2.2, 0], [x + .1, 3.4, s * w * .8], [x + .5, 4.6, s * w], [x + 1.1, 5.7, s * w * .55]], 5), t => .2 - .1 * t, 6, B); }
    const r = rng(6);
    for (let k = 0; k < 5; k++) { const a = r() * TAU, c = [r.range(-7, 7), .5, r.sign() * r.range(3, 4.4)], d = [Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8], e = V.sub(c, d), g = V.add(c, d); m.tube([e, g], .25, 8, B); for (const q of [e, g]) { m.ball(V.add(q, [.2, 0, .2]), .4, 8, B); m.ball(V.add(q, [-.2, 0, -.15]), .38, 8, B); } }
    return m;
  },
  napkin: () => { // a folded swan that sits on plates; its wings carry a param so it can also fly
    const m = new MB(), L = p => ({ mat: MAT.LINEN, color: [.95, .93, .88], params: p });
    const nose = [2.9, 3.4, 0], neck = [1.6, 3.7, 0], chest = [1.4, .9, 0], tail = [-3, 2.6, 0], back = [0, 1.7, 0], keel = [0, 0, 0];
    for (const s of [-1, 1]) {
      const w1 = [.7, 1.4, s * .8], w2 = [-1.3, 1.3, s * .75], tip = [-.9, 1.6, s * 4.6], mid = [.6, 1.5, s * 2.5];
      m.poly([neck, chest, [1.05, 1.2, s * .5]], L()); m.poly([neck, nose, [2.2, 3.2, s * .15]], L());
      m.poly([chest, keel, w1], L()); m.poly([keel, w2, w1], L()); m.poly([keel, tail, w2], L()); m.poly([back, w1, w2], L()); m.poly([back, w2, tail], L()); m.poly([back, chest, w1], L());
      m.poly([w1, mid, tip, w2], L([0, .5 * s, s, 0]));
    }
    return m;
  },
  chair: () => {
    const f = (x, y, z) => { // seat frame and balloon back. x forward, seat top at 0
      const az = Math.abs(z), lean = x + 9.5 + (y > 0 ? y * .22 : 0), ry = y - 21, R = Math.hypot(ry * .86, z * 1.05);
      let w = S.box(x, y + 2.6, z, 10.6, 1.7, 10.4 + x * .12, 1.1);
      w = S.smin(w, Math.hypot(R - 10.4, lean) - 1.35 - .35 * Math.sin(Math.atan2(z, ry) * 6), .8);
      w = S.smin(w, S.cap(x, y, az, [-9.3, -2, 7.6], [-12, 11, 6.6], 1.35, 1.2), 1.4);
      w = S.smin(w, S.cap(lean, y, z, [0, 1, 0], [0, 31, 0], 1.5, .8) + .25 * Math.sin(y * .9), 1.2); // splat
      w = S.smin(w, S.cap(lean, y, az, [0, 13, 3.6], [0, 28, 5.4], .75, .6), 1.2);
      w = S.smin(w, Math.min(S.sph(lean, y - 34.4, z, 1.9), S.cap(lean, y, az, [0, 32.6, 2], [0, 31.3, 6], .9, .5)), 1.4);
      let c = S.ell(x + .2, y - .2, z, 10.8, 3.4, 10.2); c = S.smax(c, -(y + 1.2), .5);
      if (c < 1.5) { const u = fract(x / 5.4 + .5) - .5, v = fract(z / 5.4 + .5) - .5; c += .75 * Math.exp(-(u * u + v * v) * 34) * sstep(1.2, 2.6, y); }
      return Math.min(w, c);
    };
    return new MB().sdf(f, [-22, -7, -12.5], [12, 38, 12.5], .85, (x, y, z, N) => {
      const c = S.ell(x + .2, y - .2, z, 10.8, 3.4, 10.2);
      return y > -1.1 && x > -9.6 && Math.abs(c) < 1.4 && y < 5 ? { mat: MAT.VELVET, color: [1, 1, 1] } : { mat: MAT.WOOD, color: [.36, .16, .065], param: y > 30 ? 1 : .15 + .3 * Math.max(0, N[1]) };
    });
  },
  stool: () => {
    const f = (x, y, z) => {
      const w = S.box(x, y + 1.8, z, 9.4, 1.3, 7, .8); let c = S.ell(x, y + .2, z, 9.6, 5.2, 7.2); c = S.smax(c, -(y + .6), .5);
      if (c < 1.5) c += .9 * Math.exp(-(x * x + z * z) * .9) * sstep(2, 4, y) + .25 * Math.exp(-((fract(x / 4.6) - .5) ** 2) * 60) * sstep(0, 3, y);
      return Math.min(w, c);
    };
    const m = new MB().sdf(f, [-10.6, -5.4, -8.2], [10.6, 6, 8.2], .62, (x, y) => y > -.75 ? { mat: MAT.VELVET, color: [1, 1, 1] } : { mat: MAT.WOOD, color: [.36, .16, .065], param: .3 });
    const tassel = new MB().ball([0, 0, 0], .9, 10, GOLD).lathe([[0, -4.6], [.95, -4.6], [.7, -1], [.01, -.5]], 10, { mat: MAT.GOLD, color: [.8, .6, .3], param: 1 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.merge(tassel, F.at(sx * 9, 0, sz * 6.6));
    return m;
  },
  armchair: () => { // the grandfather: wings, rolled arms, slow
    const f = (x, y, z) => {
      const az = Math.abs(z), w = S.box(x, y + 5, z, 13, 2, 13, 1.2), u = S.box(x - 1.5, y - .6, z, 11.6, 3.8, 9.6, 2.6);
      let b = S.box(x + 11 + y * .16, y - 17, z, 2.8, 20, 11.6 - Math.max(0, y - 28) * .25, 2.4);
      b = S.smin(b, S.box(x + 7.4 + y * .1, y - 23, az - 11.6 - (y - 20) * .04, 5.6, 10.5, 1.5, 1.4), 2);
      if (b < 1.6) { const p = fract(z / 6 + .5) - .5, q = fract(y / 6.4 + fract(Math.floor(z / 6 + .5) * .5)) - .5; b += Math.exp(-(p * p + q * q) * 26) * sstep(6, 10, y) * sstep(-12, -8, x); }
      const a = S.smin(S.box(x, y - 3, az - 11.8, 11.6, 6.6, 1.9, 1.5), S.cap(x, y, az, [-10, 10.4, 12.4], [11.6, 9.6, 12.4], 3, 3.3), 1.6);
      return Math.min(w, S.smin(S.smin(u, b, 1), a, .8));
    };
    return new MB().sdf(f, [-20, -10, -17], [16.5, 38, 17], .95, (x, y) => y > -3.1 ? { mat: MAT.VELVET, color: [1, 1, 1] } : { mat: MAT.WOOD, color: [.3, .13, .05], param: .3 });
  },
  foot: () => { // ball and claw. The ankle joins at y = 9
    const f = (x, y, z) => {
      let d = S.cap(x, y, z, [-1.6, 12, 0], [-1.2, 8.2, 0], 2.1, 2.9);
      for (const a of [0, 1.15, -1.15, Math.PI]) {
        const c = Math.cos(a), s = Math.sin(a), P = (r, h) => [.6 + c * r, h, s * r];
        d = S.smin(d, S.cap(x, y, z, P(1.4, 8.6), P(4.3, 6.5), 1.35, 1.15), .9); d = S.smin(d, S.sph(x - .6 - c * 4.4, y - 6.4, z - s * 4.4, 1.35), .5);
        d = S.smin(d, S.cap(x, y, z, P(4.4, 6.3), P(4.7, 3.2), 1.0, .8), .5); d = S.smin(d, S.sph(x - .6 - c * 4.75, y - 3.2, z - s * 4.75, 1.02), .4);
        d = S.smin(d, S.cap(x, y, z, P(4.8, 3), P(3.9, .5), .75, .14), .25);
      }
      return Math.min(S.sph(x - .6, y - 4, z, 4), d);
    };
    return new MB().sdf(f, [-6.4, -.2, -6.4], [7.2, 13, 6.4], .42, (x, y, z) => S.sph(x - .6, y - 4, z, 4) < .12 && y < 7.6 ? { mat: MAT.BONE, color: [.72, .62, .42], param: 1 } : { mat: MAT.WOOD, color: [.36, .16, .065], param: y > 6 && y < 7.6 ? .7 : .15 });
  },
  steno: () => { // the reporter's machine, bolted to the tail
    const D = { mat: MAT.SHELL, color: [.035, .035, .04], param: 2 }, m = new MB();
    m.sdf((x, y, z) => S.smin(S.box(x, y - 1.3, z, 5, 1.3, 7, .7), S.box(x + 2.4, y - 3.4, z, 2.2, 2, 4.2, .8), .6), [-6, -.2, -8], [6, 6, 8], .4, () => D);
    for (let r = 0; r < 2; r++) for (let k = 0; k < 10; k++) m.box([2.6 + r * 1.7, 2.9 - r * .4, -5.8 + k * 1.28], [.7, .18, .52], { ...D, color: [.02, .02, .02] });
    for (let k = 0; k < 4; k++) m.box([5.9, 2.1, -2.6 + k * 1.3 + (k > 1 ? .6 : 0)], [.75, .18, .52], D);
    m.tube([[-2.4, 5.6, -3.4], [-2.4, 5.6, 3.4]], .55, 12, SILVER); m.ball([-2.4, 5.6, -3.7], .8, 12, D); m.ball([-2.4, 5.6, 3.7], .8, 12, D);
    return m;
  },
};

function leaf(m, o, d, len, w, mat) {
  d = V.norm(d); let s = V.cross(d, [0, 1, 0]); if (V.len(s) < .1) s = [1, 0, 0]; s = V.norm(s); const u = V.cross(s, d), b = m.count, n = 6;
  for (let k = 0; k <= n; k++) {
    const t = k / n, W = w * Math.sin(Math.PI * Math.pow(t, .7)) + .02, c = V.add(V.mad(o, d, len * t), [0, -len * .35 * t * t, 0]);
    for (const q of [-1, 0, 1]) { const p = V.add(V.mad(c, s, q * W), V.mul(u, Math.abs(q) * W * .35)), nn = V.norm(V.mad(u, s, -q * .4)); m.vert(p[0], p[1], p[2], nn[0], nn[1], nn[2], mat, .5 + .5 * t); }
  }
  for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) { const q = b + k * 3 + j; m.quad(q, q + 1, q + 4, q + 3); }
}
function ribbon(m, pts, w, A, B, th) {
  const L = pts.length;
  for (const [o, side] of [[A, 1], [B, -1]]) {
    const b = m.count;
    pts.forEach((p, k) => {
      const t = V.norm(V.sub(pts[Math.min(L - 1, k + 1)], pts[Math.max(0, k - 1)])), s = V.norm(V.cross(t, [0, 1, 0])), n = V.cross(s, t), W = w * Math.sqrt(Math.min(1, (k + 1) / 5, (L - k) / 8));
      for (const q of [-1, 1]) { const v = V.mad(V.mad(p, s, q * W), n, th * side * .5); m.vert(v[0], v[1], v[2], n[0] * side, n[1] * side, n[2] * side, o); }
    });
    for (let k = 0; k < L - 1; k++) m.quad(b + k * 2, b + k * 2 + 1, b + k * 2 + 3, b + k * 2 + 2);
  }
}
const lemonSlice = () => new MB().lathe([[.95, .1], [0, .1]], 18, { mat: MAT.JELLY, color: [.95, .78, .2], param: 1 })
  .lathe([[.95, -.1], [1.1, -.08], [1.1, .08], [.95, .1]], 18, { mat: MAT.FRUIT, color: [.9, .68, .06], param: .5 }).lathe([[0, -.1], [.95, -.1]], 18, { mat: MAT.JELLY, color: [.95, .78, .2], param: 1 });

// ---- the pie. Pie units; the same mesh is the sky of the world inside it.
const PIE = { R: 11, dish: 4.2, bulge: 3.6, pitch: 22 / 7, half: .31 * 22 / 7, rot: .35, thick: .3, S: 200 };
const dome = r => PIE.dish + PIE.bulge * (1 - (r / PIE.R) ** 2);
function pieMesh() {
  const m = new MB(), { R, pitch, half, rot } = PIE, c = Math.cos(rot), s = Math.sin(rot), th = PIE.thick, seg = 110, pr = 20;
  const lim = R * .965, C = { mat: MAT.CRUST, color: [.72, .41, .14] };
  for (let ax = 0; ax < 2; ax++) for (let j = -3; j <= 3; j++) {
    const o = j * pitch, L = Math.sqrt(Math.max(0, lim * lim - o * o)); if (L < .5) continue;
    const base = m.count, pos = (t, a) => { // a runs round the strip's profile
      const u = Math.cos(a), v = Math.sin(a), w = Math.sign(u) * Math.pow(Math.abs(u), .55) * half, h = Math.sign(v) * Math.pow(Math.abs(v), .8) * th * (v > 0 ? 1 : .45);
      const g = t * L, over = Math.cos(g / pitch * Math.PI) * ((j & 1) ? 1 : -1) * (ax ? 1 : -1) * .27 * sstep(R * .97, R * .8, Math.hypot(g, o));
      const p = ax ? [g, o + w] : [o + w, g], q = [p[0] * c - p[1] * s, p[0] * s + p[1] * c], r = Math.hypot(q[0], q[1]);
      return [q[0], dome(Math.min(r, R)) + over + h, q[1]];
    };
    for (let i = 0; i <= seg; i++) for (let k = 0; k <= pr; k++) {
      const t = i / seg * 2 - 1, a = k / pr * TAU, e = .004, p = pos(t, a), n = V.norm(V.cross(V.sub(pos(t + e, a), pos(t - e, a)), V.sub(pos(t, a + .05), pos(t, a - .05)))), f = ax ? -1 : 1;
      m.vert(p[0], p[1], p[2], n[0] * f, n[1] * f, n[2] * f, C, .7 + .3 * Math.max(0, Math.sin(a)), 0);
    }
    for (let i = 0; i < seg; i++) for (let k = 0; k < pr; k++) { const w = pr + 1, q = base + i * w + k; m.quad(q, q + 1, q + w + 1, q + w); }
  }
  // crimped rim
  const base = m.count, N = 220, K = 14, rim = (a, k) => {
    const v = k / K * TAU, cr = Math.cos(a * 34 + Math.sin(a * 5) * .3), rr = R * .985 + Math.cos(v) * (.95 + .12 * cr), y = PIE.dish + .22 + Math.sin(v) * (.42 + .2 * cr) + .16 * cr;
    return [Math.cos(a) * rr, y, Math.sin(a) * rr];
  };
  for (let i = 0; i <= N; i++) for (let k = 0; k <= K; k++) { const a = i / N * TAU, p = rim(a, k), n = V.norm(V.cross(V.sub(rim(a, k + .3), rim(a, k - .3)), V.sub(rim(a + .004, k), rim(a - .004, k)))); m.vert(p[0], p[1], p[2], n[0], n[1], n[2], C, .8 + .2 * Math.max(0, Math.sin(k / K * TAU)), 1); }
  for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const w = K + 1, q = base + i * w + k; m.quad(q, q + 1, q + w + 1, q + w); }
  return m;
}
const dishMesh = () => new MB().lathe([[8.6, .02], [8.9, .06], [10.4, PIE.dish - .15], [11.5, PIE.dish + .1], [11.55, PIE.dish + .25], [10.9, PIE.dish + .3], [10.55, PIE.dish], [10.45, PIE.dish * .5], [10.4, 0]], 480, { mat: MAT.DISH, color: [.9, .87, .8], mod: (a, y, r) => 1 + .009 * Math.cos(a * 40) * (r < 10.42 && r > 8.5 && y > .03 ? 1 : 0) });
function portalMesh() { // the skin across the holes. Whatever is on the other side is painted onto it
  const m = new MB(), n = 40, P = { mat: MAT.PORTAL, color: [1, 1, 1] }, R = PIE.R * .965;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= 64; j++) { const r = i / n * R, a = j / 64 * TAU; m.vert(Math.cos(a) * r, dome(r) - .02, Math.sin(a) * r, 0, 1, 0, P); }
  for (let i = 0; i < n; i++) for (let j = 0; j < 64; j++) { const q = i * 65 + j; m.quad(q, q + 1, q + 66, q + 65); }
  return m;
}

// ---- the table itself, in table space: x along, y up from the board, z across. Bent along its path by the vertex shader.
const TAB = { HL: 150, HW: 28, drop: 21 };
function boardMesh() {
  const m = new MB(), { HL, HW } = TAB, W = { mat: MAT.WOOD, color: [.34, .15, .06] }, N = 170;
  const sweep = (prof, x0, x1, o) => { // prof: [z, y, gild, ao]
    for (let k = 0; k < prof.length - 1; k++) {
      const a = prof[k], b = prof[k + 1], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1, base = m.count, nn = [0, -dz / l, dy / l];
      for (let i = 0; i <= N; i++) { const x = mix(x0, x1, i / N); m.vert(x, a[1], a[0], nn[0], nn[1], nn[2], o, a[3] || 1, a[2] || 0); m.vert(x, b[1], b[0], nn[0], nn[1], nn[2], o, b[3] || 1, b[2] || 0); }
      for (let i = 0; i < N; i++) { const q = base + i * 2; m.quad(q, q + 1, q + 3, q + 2); }
    }
  };
  const edge = curve(t => { const a = -Math.PI / 2 + t * Math.PI; return [HW - 1.2 + Math.cos(a) * 1.4, -1.4 + Math.sin(a) * 1.4, t > .35 && t < .65 ? .8 : .1]; }, 10), flip = P => P.map(p => [-p[0], ...p.slice(1)]).reverse();
  sweep([[HW - 1, 0], [-HW + 1, 0]], -HL, HL, W); sweep(edge, -HL, HL, W); sweep(flip(edge), -HL, HL, W);
  // apron: ogee, bead, frieze (carved by the shader), bead
  const Z = HW - 2.4, apron = [[Z - 2, -13.2, 0], [Z - .6, -13.4, 0], [Z + .5, -12.8, .8], [Z + .5, -12, .8], [Z - .3, -11.4, .1], [Z - .3, -4.6, .1], [Z + .9, -3.9, .9], [Z + .9, -3.3, .9], [Z, -2.8, 0]];
  sweep(apron, -HL + 1, HL - 1, W); sweep(flip(apron), -HL + 1, HL - 1, W);
  sweep([[-HW + 3, -12.6, 0, .3], [HW - 3, -12.6, 0, .3]], -HL + 1, HL - 1, W);
  for (const s of [-1, 1]) {
    const X = s * (HL - .6), base = m.count;
    for (let i = 0; i <= 28; i++) for (let k = 0; k <= 10; k++) m.vert(X, mix(-2.8, -13, k / 10), mix(-HW + 2.4, HW - 2.4, i / 28), s, 0, 0, W, 1, 0);
    for (let i = 0; i < 28; i++) for (let k = 0; k < 10; k++) { const q = base + i * 11 + k; m.quad(q, q + 1, q + 12, q + 11); }
    m.tube([[s * HL, -1.4, -HW + 1], [s * HL, -1.4, HW - 1]], 1.45, 14, { ...W, param: .4 });
    m.tube([[X + s * .3, -3.6, -HW + 2.4], [X + s * .3, -3.6, HW - 2.4]], .55, 8, { ...W, param: 1 }); m.tube([[X + s * .3, -12.8, -HW + 2.4], [X + s * .3, -12.8, HW - 2.4]], .7, 8, { ...W, param: 1 });
  }
  for (const s of [-1, 1]) { // the brow: two keyhole escutcheons above the drawer
    const K = { mat: MAT.DARK, color: [.004, .003, .003] }, e = new MB().lathe([[2.9, 0], [2.6, .3], [2, .5], [1.2, .32], [0, .3]], 28, { ...GOLD, mod: a => 1 + .06 * Math.cos(a * 8) }); e.scale(1, 1, 1.25);
    e.ball([0, .4, -.35], .85, 14, K, [1, .25, 1]); e.poly([[-.42, .52, .2], [.42, .52, .2], [.75, .52, 2.1], [-.75, .52, 2.1]], K);
    m.merge(e, F.make([HL + .1, -7.6, s * 19.5], [0, 0, 1], [1, 0, 0], [0, -1, 0]));
  }
  // the mouth behind the drawer, and its upper teeth
  m.poly([[HL - .45, -11.7, -14.4], [HL - .45, -4.8, -14.4], [HL - .45, -4.8, 14.4], [HL - .45, -11.7, 14.4]], { mat: MAT.DARK, color: [.012, .004, .004] });
  const r = rng(41), T = [PROPS.fork(), PROPS.spoon(), PROPS.knife()], from = m.count; for (let k = 0; k < 14; k++) m.merge(T[k % 5 === 2 ? 1 : k % 5 === 4 ? 2 : 0], F.euler([HL - .05, -4.1 + r() * .7, -12.7 + k * 1.95], r.range(-.12, .12), 0, -Math.PI / 2, r.range(.78, 1)));
  for (let k = from; k < m.count; k++) m.p[k * 4 + 1] = Math.min(m.p[k * 4 + 1], -4.4); // rooted under the rail
  return m;
}
function drawerMesh() { // slides along +x. It is also the mouth.
  const m = new MB(), { HL } = TAB, W = { mat: MAT.WOOD, color: [.36, .16, .065], param: .1 }, I = { mat: MAT.VELVET, color: [.5, .04, .05] }, w = 14.5, X = HL + 1.4;
  m.box([HL + 1, -8.2, 0], [.4, 3.7, w], W);
  const c = [[X, -11.5, -w + .6], [X, -4.9, -w + .6], [X, -4.9, w - .6], [X, -11.5, w - .6]];
  for (let k = 0; k < 4; k++) m.tube([c[k], c[(k + 1) % 4]], .35, 8, { ...W, param: 1 });
  m.merge(new MB().lathe([[.9, 0], [.6, .5], [.7, 1], [1.5, 1.7], [1.6, 2.3], [1, 2.9], [0, 3.1]], 20, GOLD), F.make([HL + 1.3, -8.2, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]));
  m.box([HL - 16, -11.4, 0], [16, .4, w - .6], I); for (const s of [-1, 1]) m.box([HL - 16, -8.6, s * (w - .6)], [16, 2.8, .5], W);
  const r = rng(77), fk = PROPS.fork(), kn = PROPS.knife(), sp = PROPS.spoon();
  for (let k = 0; k < 15; k++) { // teeth
    const z = -12.6 + k * 1.8, t = k % 3 ? fk : k % 2 ? kn : sp;
    m.merge(t, F.euler([HL - 2.4 + r() * .8, -6.8 + r() * 1.1, z], r.range(-.12, .12), 0, Math.PI / 2 + r.range(-.25, .1), r.range(.85, 1.1)));
    if (k % 2) m.merge(fk, F.euler([HL - 9 + r(), -7.4 + r() * .8, z + .6], r.range(-.2, .2), 0, Math.PI / 2 + r.range(-.5, .1), .9));
  }
  return m;
}
function grid(m, N, M) { for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const w = M + 1, q = m.count - (N + 1) * w + i * w + k; m.quad(q, q + 1, q + w + 1, q + w); } return m; }
function clothMesh() { // param is the distance hung below the edge, 0 on top
  const m = new MB(), { HL, HW, drop } = TAB, X = HL - 7, N = 420, o = { mat: MAT.LINEN, color: [1, 1, 1] }, P = [];
  for (let k = 14; k >= 1; k--) P.push([-HW - 1.1, -1.6 - drop * k / 14, drop * k / 14]);
  for (let k = 0; k <= 4; k++) { const a = Math.PI - k / 4 * Math.PI / 2; P.push([-HW + .4 + Math.cos(a) * 1.6, -1.3 + Math.sin(a) * 1.5, 0]); }
  for (let k = 1; k < 10; k++) P.push([mix(-HW + .4, HW - .4, k / 10), .2, 0]);
  P.push(...P.slice(0, 19).map(p => [-p[0], p[1], p[2]]).reverse());
  for (let i = 0; i <= N; i++) for (const p of P) m.vert(mix(-X, X, i / N), p[1], p[0], 0, p[2] > 0 ? 0 : 1, p[2] > 0 ? Math.sign(p[0]) : 0, o, 1, p[2]);
  return grid(m, N, P.length - 1);
}
function legMesh(A = 56, B = 22) { // x,z: unit cross-section, y: position along the leg. The shader supplies the cabriole
  const m = new MB();
  for (let i = 0; i <= A; i++) for (let k = 0; k <= B; k++) { const a = k / B * TAU; m.vert(Math.cos(a), i / A, Math.sin(a), Math.cos(a), 0, Math.sin(a), { mat: MAT.WOOD, color: [.36, .16, .065] }); }
  return grid(m, A, B);
}
function tapeMesh() { const m = new MB(), N = 260; for (let i = 0; i <= N; i++) for (const s of [-1, 0, 1]) m.vert(s, i / N, 0, 0, 0, 1, { mat: MAT.PAPER, color: [.95, .92, .82] }, 1, i / N); return grid(m, N, 2); }
function groundMesh() { // dense in the middle, sparse at the rim
  const m = new MB(), N = 220, f = t => { t = t * 2 - 1; return Math.sign(t) * (.18 * Math.abs(t) + .82 * Math.abs(t) ** 3); };
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) m.vert(f(i / N), 0, f(j / N), 0, 1, 0, { mat: MAT.GROUND, color: [1, 1, 1] });
  return grid(m, N, N);
}
