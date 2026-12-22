'use strict';
// The people. Each dancer is a gown in the cloth atlas plus a handful of limbs.
// They are white cells; the wig is the nucleus, and its shape says which kind.
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)].map(c => Math.pow(c / 255, 2.2));

// weft, warp, trim: silk shot in two colours
const SILKS = [
  ['#e8a79c', '#b2495a', '#fff1df'], ['#f2d9c0', '#c98a5e', '#fffaf0'], ['#c9b3dc', '#7a5aa8', '#f4ecff'],
  ['#b9cbe0', '#5d79ab', '#f6f3ea'], ['#e6b7c4', '#9c3f68', '#ffeef0'], ['#d9d6b4', '#8f9560', '#fffbe6'],
  ['#f0c39a', '#c2603a', '#fff0da'], ['#f3eadb', '#c7a58a', '#ffffff'], ['#c8d8cf', '#5f8f86', '#f8fff6'], ['#d88f86', '#7e2438', '#ffe9d6'],
].map(a => a.map(hex));
const TAN = [hex('#eaa862'), hex('#a4561c'), hex('#ffe2b4')];
const GUEST = [hex('#0d6a5e'), hex('#083a6b'), hex('#123c2c')];

const WIGS = ['poly3', 'poly4', 'poly3', 'bi', 'poly4', 'kidney', 'poly3', 'round'];
const HAIR = [.86, .82, .80], SKIN = [.72, .46, .34], GLOVE = [.86, .80, .72], LACE = [.86, .78, .66];

const Cast = { d: [], byId: new Map(), wake: [] };

function makeDancer(slot, r, o = {}) {
  const silk = o.silk || SILKS[Math.floor(r() * SILKS.length)];
  const wig = o.wig || WIGS[Math.floor(r() * WIGS.length)];
  const big = wig === 'kidney' ? 1.16 : wig === 'round' ? .86 : 1;
  const h = (.94 + r() * .12);
  return Object.assign({
    slot, on: true, fresh: 2, copy: -1, x: 0, y: 0, vx: 0, vy: 0, hd: r() * TAU, om: 0, px: 0, py: 0, phd: 0,
    tx: 0, ty: 0, th: 0, spin: 0, silk, wig, seed: r(), h, glow: 0, stain: .85 + r() * .4,
    hoopA: (.86 + r() * .16) * big, hoopB: (.72 + r() * .14) * big, waist: 1.06 * h, len: 1.24 * h * (big > 1 ? 1.08 : 1),
    train: r() < .4 ? .25 + r() * .45 : .06, flare: .66 + r() * .16, frill: 1 + r() * .06, pat: [0, 1, 2, 3][Math.floor(r() * 4)],
    ll: null, lr: null, bob: 0, lx: 0, ly: 0, lvx: 0, lvy: 0, feather: r() < .45 ? 1 + Math.floor(r() * 3) : 0, fc: SILKS[Math.floor(r() * SILKS.length)][Math.floor(r() * 2)],
    speed: 1, still: 0, pose: 0, hl: null, hr: null,
  }, o);
}

// ---- the limb writer
const Limbs = {
  n: 0,
  add(ax, ay, az, ra, bx, by, bz, rb, c, m, sx = 0, sy = 0, sz = 0) {
    if (this.n >= MAXL) return;
    const o = this.n++ * 16, L = Stage.l;
    L[o] = ax; L[o + 1] = ay; L[o + 2] = az; L[o + 3] = ra; L[o + 4] = bx; L[o + 5] = by; L[o + 6] = bz; L[o + 7] = rb;
    L[o + 8] = c[0]; L[o + 9] = c[1]; L[o + 10] = c[2]; L[o + 11] = m; L[o + 12] = sx; L[o + 13] = sy; L[o + 14] = sz; L[o + 15] = 0;
  },
  raw(a) { if (this.n >= MAXL) return; Stage.l.set(a, this.n++ * 16); },
};

// Two-bone arm from shoulder to hand, elbow dropped and pushed outwards.
function arm(sx, sy, sz, hx, hy, hz, ox, oy, cloth, k, up = .33, lo = .33) {
  let dx = hx - sx, dy = hy - sy, dz = hz - sz, l = Math.hypot(dx, dy, dz) || 1e-3;
  const max = (up + lo) * .995;
  if (l > max) { const f = max / l; hx = sx + dx * f; hy = sy + dy * f; hz = sz + dz * f; dx *= f; dy *= f; dz *= f; l = max; }
  const a = (up * up - lo * lo + l * l) / (2 * l), q = Math.sqrt(Math.max(0, up * up - a * a));
  let ex = ox * .8, ey = oy * .8, ez = -.75; const dt = (ex * dx + ey * dy + ez * dz) / (l * l); ex -= dx * dt; ey -= dy * dt; ez -= dz * dt;
  const el = Math.hypot(ex, ey, ez) || 1, mx = sx + dx * a / l + ex / el * q, my = sy + dy * a / l + ey / el * q, mz = sz + dz * a / l + ez / el * q;
  Limbs.add(sx, sy, sz, .058 * k, mx, my, mz, .044 * k, cloth, 1);
  let ux = hx - mx, uy = hy - my, uz = hz - mz; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul; const cx = mx + ux * .05, cy = my + uy * .05, cz = mz + uz * .05;
  if (Stage.close) for (const [o, r] of [[.00, .078], [.026, .092], [.056, .104]]) Limbs.add(mx + ux * o, my + uy * o, mz + uz * o, r * k, mx + ux * (o + .002), my + uy * (o + .002), mz + uz * (o + .002), r * k, LACE, 9, ux * .80, uy * .80, uz * .80);   // three falls of lace at the elbow
  else Limbs.add(mx, my, mz, .05 * k, cx, cy, cz, .068 * k, LACE, 1);
  Limbs.add(cx, cy, cz, .034 * k, hx, hy, hz, .022 * k, GLOVE, 0);
  const px = ux, py = uy, pz = uz * .5 + .12;      // a hand: palm, fingers together, thumb
  Limbs.add(hx, hy, hz, .026 * k, hx + px * .05, hy + py * .05, hz + pz * .05, .029 * k, GLOVE, 0, 0, 0, .35); Limbs.add(hx + px * .05, hy + py * .05, hz + pz * .05, .026 * k, hx + px * .135, hy + py * .135, hz + pz * .10, .012 * k, GLOVE, 0, 0, 0, .3);
  if (Stage.close) Limbs.add(hx + px * .02, hy + py * .02, hz, .014 * k, hx + px * .07 - uy * .035, hy + py * .07 + ux * .035, hz + .03, .009 * k, GLOVE, 0);
}

function wigAt(kind, x, y, z, fx, fy, seed, col) {
  const sx = -fy, sy = fx, P = (a, s, u, r, a2 = a, s2 = s, u2 = u + .1, r2 = r * .9) =>
    Limbs.add(x + fx * a + sx * s, y + fy * a + sy * s, z + u, r, x + fx * a2 + sx * s2, y + fy * a2 + sy * s2, z + u2, r2, col, 2);
  const w = (seed - .5) * .06;
  switch (kind) {
    case 'poly3': P(-.02, .15 + w, .08, .118); P(-.16, 0, .16, .125, -.17, 0, .30, .11); P(.0, -.16, .10, .112, .01, -.17, .24, .10); P(-.08, .1, .1, .05, -.08, -.1, .1, .05); break;
    case 'poly4': P(.06, .14, .06, .10); P(-.10, .15 + w, .15, .108); P(-.20, -.01, .22, .112, -.21, 0, .36, .10); P(-.06, -.16, .12, .108); P(.0, .1, .08, .05, -.04, -.1, .1, .05); break;
    case 'bi': P(-.05, .145, .10, .15, -.06, .15, .26, .13); P(-.05, -.145, .10, .15, -.06, -.15, .22, .13); P(-.05, .1, .1, .055, -.05, -.1, .1, .055); break;
    case 'kidney': P(.03, .19, .06, .14); P(-.13, .11, .14, .16, -.14, .11, .30, .14); P(-.13, -.11, .14, .16, -.14, -.11, .30, .14); P(.03, -.19, .06, .14); break;
    case 'round': P(-.10, 0, .10, .165, -.14, 0, .27, .135); P(-.04, .075, .05, .06, -.10, .10, -.02, .05); P(-.04, -.075, .05, .06, -.10, -.10, -.02, .05); break;
    case 'tie': P(-.03, 0, .03, .15, -.05, 0, .10, .13); P(-.17, 0, -.02, .05, -.26, 0, -.16, .03); break;
  }
}

// Everything above the waist.
function dress(d, micro) {
  const cx = Math.cos(d.hd), cy = Math.sin(d.hd), sx = -cy, sy = cx, z0 = d.bob + d.waist, lx = d.lx, ly = d.ly, up = .40 * d.h;
  const x = d.x + lx * d.waist, y = d.y + ly * d.waist, k = 1 - micro;
  const tx = x + lx * up * 1.3 + cx * .02, ty = y + ly * up * 1.3 + cy * .02, tz = z0 + up;
  Limbs.add(x, y, z0 - .03, .122, tx, ty, tz - .13, .155, d.silk[0].map((c, i) => mix(c, d.silk[1][i], .35)), 1, cx * .12, cy * .12, 0);
  const hx = tx + lx * .2 + cx * .015, hy = ty + ly * .2 + cy * .015, hz = tz + .235;
  if (k > .02) {
    Limbs.add(tx + sx * .13, ty + sy * .13, tz - .005, .062 * k, tx - sx * .13, ty - sy * .13, tz - .005, .062 * k, SKIN, 0);
    Limbs.add(tx, ty, tz, .05, hx, hy, hz - .06, .045, SKIN, 0);
    const col = d.silk[0].map((c, i) => mix(c, d.silk[1][i], .5));
    for (const s of [1, -1]) {
      const ax = tx + sx * .165 * s, ay = ty + sy * .165 * s, az = tz - .01, h = s > 0 ? d.hl : d.hr;
      let ex, ey, ez;
      if (h) [ex, ey, ez] = h;
      else { // at rest: hands just off the hoop, one of them always about to do something
        const g = Math.sin(d.seed * 40 + Stage.beat * Math.PI * .5 + s) * .05, f = d.pose;
        ex = ax + sx * s * (.36 + .1 * f) + cx * (.16 + g + .1 * f); ey = ay + sy * s * (.36 + .1 * f) + cy * (.16 + g + .1 * f); ez = az - .26 + g + .5 * f;
      }
      arm(ax, ay, az, ex, ey, ez, sx * s - cx * .4, sy * s - cy * .4, col, k);
    }
  }
  Limbs.add(hx, hy, hz, .098, hx + cx * .012, hy + cy * .012, hz + .05, .10, SKIN, 0);
  if (Stage.close) Limbs.add(hx + cx * .055, hy + cy * .055, hz - .015, .062, hx + cx * .05, hy + cy * .05, hz + .05, .066, [.9, .84, .76], 4);   // the mask
  const hair = d.wigCol || HAIR;
  wigAt(d.wig, hx, hy, hz, cx, cy, d.seed, hair);
  for (let i = 0; i < d.feather; i++) {      // ostrich plumes, three bones each
    const a = d.hd + Math.PI + (i - (d.feather - 1) / 2) * .55 + (d.seed - .5) * .5, c = Math.cos(a), s = Math.sin(a), sw = Math.sin(Stage.beat * Math.PI + d.seed * 9 + i) * .02 - d.om * .02;
    const x1 = hx + c * .1, y1 = hy + s * .1, z1 = hz + .2, x2 = hx + c * .2 - s * sw, y2 = hy + s * .2 + c * sw, z2 = hz + .42, x3 = hx + c * .36 - s * sw * 3, y3 = hy + s * .36 + c * sw * 3, z3 = hz + .50, x4 = hx + c * .47 - s * sw * 5, y4 = hy + s * .47 + c * sw * 5, z4 = hz + .42;
    const q = k * .80;
Limbs.add(x1, y1, z1, .028 * k, x2, y2, z2, .080 * k, d.fc, 8, c * -q, s * -q, 0); Limbs.add(x2, y2, z2, .080 * k, x3, y3, z3, .098 * k, d.fc, 8, 0, 0, q); Limbs.add(x3, y3, z3, .098 * k, x4, y4, z4, .06 * k, d.fc, 8, 0, 0, q);
  }
}

// A man, for shadows and for carrying trays. walk is a phase, face a heading.
function man(x, y, face, walk, o) {
  const cx = Math.cos(face), cy = Math.sin(face), sx = -cy, sy = cx, h = o.h || 1, add = (a, s, z, r, a2, s2, z2, r2, c, m = 6, q = 0) =>
    Limbs.add(x + cx * a + sx * s, y + cy * a + sy * s, z * h, r * h, x + cx * a2 + sx * s2, y + cy * a2 + sy * s2, z2 * h, r2 * h, c, m, 0, 0, q);
  const bob = Math.abs(Math.cos(walk)) * .02, st = Math.sin(walk) * (o.stride ?? .26), lift = Math.max(0, Math.cos(walk)), lift2 = Math.max(0, -Math.cos(walk)), c = o.coat, w = o.breeches || [.6, .5, .4];
  const bow = o.bow || 0, bx = bow * .42, bz = -bow * .24;
  add(st, .09, .06 + lift * .08, .045, st * .35 + .04, .09, .50 + lift * .05, .062, w); add(st * .35 + .04, .09, .50 + lift * .05, .065, 0, .08, .90 + bob, .09, w);
  add(-st, -.09, .06 + lift2 * .08, .045, -st * .35 + .04, -.09, .50 + lift2 * .05, .062, w); add(-st * .35 + .04, -.09, .50 + lift2 * .05, .065, 0, -.08, .90 + bob, .09, w);
  add(0, 0, .92 + bob, .115, bx, 0, 1.36 + bob + bz, .145, c);
  add(-.03, 0, 1.04 + bob, .125, -.12 - Math.abs(st) * .35, 0, .60, .185, c); add(-.10, 0, .9 + bob, .09, -.20 - Math.abs(st) * .5, .07, .52, .10, c);                 // coat skirts
  add(bx, .165, 1.44 + bob + bz, .062, bx, -.165, 1.44 + bob + bz, .062, c);
  const hx = bx * 1.35 + .02, hz = 1.70 + bob + bz * 1.5;
  add(bx, 0, 1.45 + bz + bob, .055, hx, 0, hz - .06, .05, SKIN, 0); add(hx, 0, hz, .10, hx + .02, 0, hz + .05, .10, SKIN, 0);
  if (o.hat !== false) { // three corners
    const z = hz + .15; add(hx, 0, z, .11, hx, 0, z + .08, .09, c);
    const p = [[.26, 0], [-.17, .22], [-.17, -.22]];
    for (let i = 0; i < 3; i++) { const a = p[i], b = p[(i + 1) % 3]; add(hx + a[0], a[1], z + .03, .028, hx + (a[0] + b[0]) * .36, (a[1] + b[1]) * .36, z + .06, .06, c); add(hx + (a[0] + b[0]) * .36, (a[1] + b[1]) * .36, z + .06, .06, hx + b[0], b[1], z + .03, .028, c); }
  }
  add(hx - .10, 0, hz, .035, hx - .2, 0, hz - .22, .025, [.7, .66, .62], 2);
  const sh = (s, t) => { const X = x + cx * bx + sx * .19 * s, Y = y + cy * bx + sy * .19 * s, Z = (1.44 + bob + bz) * h; arm(X, Y, Z, t[0], t[1], t[2], sx * s, sy * s, c, h * 1.05, .33 * h, .33 * h); };
  const rest = s => [x + sx * s * .34 + cx * (.05 + st * s * -.5), y + sy * s * .34 + cy * (.05 + st * s * -.5), .92 * h];
  sh(1, o.hl || rest(1)); sh(-1, o.hr || rest(-1));
}

// Copies a dancer into the gown texture.
// `lag` is how many sixtieths this step stands for: the silk is told the speed, not the leap,
// and whatever turn is left over carries the whole gown round with it.
function writeGown(d, lag = 1) {
  const g = Stage.g, o = r => (r * MAXG + d.slot) * 4, s = (r, a, b, c, e) => { const k = o(r); g[k] = a; g[k + 1] = b; g[k + 2] = c; g[k + 3] = e; };
  const dx = (d.x - d.px) / lag, dy = (d.y - d.py) / lag, k = Math.min(1, .078 / (Math.hypot(dx, dy) || 1)), turn = angDiff(d.hd, d.phd), fed = clamp(turn / lag, -.17, .17);
  s(0, d.x, d.y, d.bob, d.hd); s(1, dx * k, dy * k, fed, d.fresh > 1 ? 2 : 1);
  s(2, d.hoopA, d.hoopB, d.waist, d.len); s(3, d.train, d.frill, .22, d.flare);
  const a = d.n1, b = d.n2;
  s(4, a ? a.x - d.x : 0, a ? a.y - d.y : 0, a ? Math.min(a.hoopA, a.hoopB) * .92 : 0, turn - fed); s(5, b ? b.x - d.x : 0, b ? b.y - d.y : 0, b ? Math.min(b.hoopA, b.hoopB) * .92 : 0, 0);
  s(6, ...d.silk[0], d.pat); s(7, ...d.silk[1], d.stain); s(8, ...d.silk[2], d.glow); s(9, d.lx, d.ly, d.copy, d.seed);
  d.fresh = 0; d.copy = -1; d.px = d.x; d.py = d.y; d.phd = d.hd;
}
function clearGown(slot) { Stage.g[(MAXG + slot) * 4 + 3] = 0; }
