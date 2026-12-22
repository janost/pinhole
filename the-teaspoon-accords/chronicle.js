// Chronicle: what gets sewn. A small model of a body decides the sea level and who turns up;
// each panel is one scene with a Latin caption and an English gloss.
(() => {
'use strict';
const A = window.Art, { C, W, P, circle, shift, lerp, pick, tint, mixc, rnd, TAU, person, horse, ship, tower, hall, tree, islet, spoon, key } = A;

const GROUND = .40, SEABED = .152, K = .00250;
const HAND = (deg, len = 1) => [Math.sin(deg) * len, -Math.cos(deg) * len];

// ---------------------------------------------------------------- the body

/** Blood sugar in mg/dL and the hormones that argue about it (1 = resting level). Steps are in minutes. */
class Body {
  constructor() { this.G = 90; this.I = 1; this.X = 1; this.A = 1; this.stomach = 0; this.gut = 0; this.run = 0; this.min = 4 * 60 + 5; this.trend = 0; this.liver = 90; }
  eat(g) { this.stomach += g; }
  step(dt) {
    const c = (v, a, b) => Math.min(b, Math.max(a, v));
    const empty = this.stomach / 14 * dt; this.stomach -= empty; this.gut += empty;
    const abs = Math.min(1.1, this.gut / 24) * dt; this.gut -= abs;                      // grams into blood
    const Itar = 1 + 11 * c((this.G - 92) / 75, 0, 1) - .8 * c((90 - this.G) / 22, 0, 1);
    this.I += (Itar - this.I) / 7 * dt; this.X += (this.I - this.X) / 16 * dt;
    const Atar = 1 + 3.2 * c((87 - this.G) / 22, 0, 1) - .6 * c((this.G - 96) / 40, 0, 1) + (this.run > 0 ? .8 : 0);
    this.A += (Atar - this.A) / 6 * dt;
    this.run = Math.max(0, this.run - dt);
    const made = 1.2 * this.A / (.45 + .55 * this.X), used = .75 * c(this.G / 72, .25, 1) + .45 * this.X * this.G / 90 + (this.run > 0 ? 1.9 * c((this.G - 52) / 30, 0, 1) : 0);
    const d = abs * 6.6 + (made - used) * dt;
    this.G = c(this.G + d, 46, 380); this.trend += (d / dt - this.trend) * Math.min(1, dt / 5); this.min += dt;
  }
  get grams() { return this.G * .05; }                 // five litres of blood
  get hour() { return this.min / 60 % 24; }
  get day() { return this.min / 1440 | 0; }
}
const levelOf = g => .292 + .118 * Math.tanh((g - 90) / 72);

// ---------------------------------------------------------------- food

const FOODS = [
  { id: 'lump', name: 'Sugar lump', g: 4, acc: 'SACCHARVM', gloss: 'sugar', say: 'One lump, 4 grams. That is nearly as much sugar as you had in your entire blood.',
    draw(s) { s.shape([[-22, 8], [2, -2], [2, -30], [-22, -18]], C.white, C.navy, { a: 90, couch: null, mat: .4 }).shape([[2, -2], [26, 8], [26, -18], [2, -30]], tint(C.cream, .86), C.navy, { a: 90, couch: null, mat: .4 }).shape([[-22, 8], [2, 18], [26, 8], [2, -2]], C.white, C.navy, { a: 20, couch: null, mat: .4 }); for (const [x, y] of [[-12, -8], [-6, -18], [12, -10], [18, -2], [2, 9], [-8, 6], [12, 6]]) s.bead(x, y, .0028, C.white, .9); } },
  { id: 'apple', name: 'Apple', g: 22, acc: 'MALVM', gloss: 'an apple', say: 'An apple, 22 grams. In Latin the word for it is also the word for evil.',
    draw(s) { s.shape(P('0,12 12,17 25,9 26,-8 16,-26 4,-29 0,-27 -4,-29 -16,-26 -26,-8 -25,9 -12,17', true), t => t < .62 ? C.red : C.rust, C.ink, { a: 90, couch: null }); s.line(P('0,12 1,20 6,27'), C.brown, { w: W * 1.1 }).shape(P('4,20! 14,30 28,28! 18,18', true), C.green, C.ink, { a: 25, couch: null }); s.stitch(-14, 6, -17, -4, C.cream, W).stitch(-11, 7, -14, -2, C.cream, W); } },
  { id: 'bread', name: 'Bread', g: 30, acc: 'PANEM', gloss: 'bread', say: 'Two slices of bread, 30 grams. Nearly seven times what the whole sea was holding.',
    draw(s) { s.shape(P('-34,-14! -37,-2 -31,10 -14,17 8,18 27,13 36,1 33,-14! 10,-19 -14,-19', true), t => t > .72 ? C.brown : C.ochre, C.ink, { a: 0, couch: null }); for (let i = 0; i < 4; i++) s.line(P(`${-20 + i * 13},14 ${-15 + i * 13},6 ${-17 + i * 13},-3`), C.cream, { w: W * 1.2 }); } },
  { id: 'croissant', name: 'Croissant', g: 26, acc: 'LVNAM BVTYRI', gloss: 'a moon made of butter', say: 'A croissant, 26 grams. Latin has no word for it, so the clerk has put "moon of butter".',
    draw(s) { const a = [], b = []; for (let i = 0; i <= 24; i++) { const t = Math.PI * (1.08 - i / 24 * 1.16), th = Math.sin(i / 24 * Math.PI) ** .7; a.push([Math.cos(t) * (31 + th * 5), Math.sin(t) * (31 + th * 5) - 17]); b.push([Math.cos(t) * (31 - th * 17), Math.sin(t) * (31 - th * 17) - 17]); } s.loft(a, b, (t, u) => tint((u * 9 | 0) & 1 ? C.ochre : C.straw, .78 + .4 * t), { seg: .013 }); s.line([...a, ...b.slice().reverse()], C.brown, { closed: true }); for (let i = 2; i < 24; i += 2.7) { const j = Math.round(i); s.line([a[j], b[Math.max(0, j - 1)]], C.brown, { w: W * .6 }); } } },
  { id: 'doughnut', name: 'Doughnut', g: 34, acc: 'ANVLVM DVLCEM', gloss: 'a sweet ring', say: 'A doughnut, 34 grams. Duke Beta is already putting his boots on.',
    draw(s) { const a = circle(0, -6, 30, 27, 30), b = circle(0, -5, 10, 8, 30); s.loft([...a, a[0]], [...b, b[0]], t => t < .16 || t > .88 ? C.ochre : C.pink, { seg: .014 }); s.line(a, C.ink, { closed: true }).line(b, C.ink, { closed: true }); [[-18, 6], [-6, 13], [9, 11], [20, 2], [21, -14], [10, -23], [-6, -25], [-19, -16], [-14, -5], [15, -5]].forEach(([x, y], i) => s.stitch(x - 2, y - 1.5, x + 2, y + 1.5, [C.teal, C.white, C.gold, C.red][i % 4], W * .9, .004)); } },
  { id: 'cake', name: 'Wedding cake', g: 75, acc: 'PLACENTAM NVPTIALEM', gloss: 'a wedding cake', say: 'A proper slab of wedding cake, 75 grams. Sixteen seas in one go. Everyone to the boats.',
    draw(s) { [[32, -32, 16], [23, -16, 15], [14, -1, 14]].forEach(([w, y, h], i) => { s.shape([[-w, y], [w, y], [w, y + h], [-w, y + h]], C.white, C.ink, { a: 90, couch: null, mat: .3 }); const n = 6 - i; for (let j = 0; j < n; j++) { const x = -w + (j + .5) * 2 * w / n; s.line(P(`${x - w / n},${y + h - 1} ${x},${y + h - 6} ${x + w / n},${y + h - 1}`), C.pink, { w: W }).bead(x, y + 4, .0034, i & 1 ? C.red : C.gold, .8); } }); s.stitch(-4, 13, -4, 24, C.navy, W * 1.5).stitch(4, 13, 4, 23, C.white, W * 1.7).bead(-4, 27, .0045, C.skin, 0).bead(4, 26, .0045, C.skin, 0); } },
];
const RUN = { id: 'run', name: 'Run for a bus', say: 'You run for a bus. Muscles take sugar straight from the sea and do not ask anyone.',
  draw(s) { s.shape(P('-14,26! 6,26! 5,8 10,-4 30,-12 33,-22! 31,-26! -18,-26! -17,-8', true), C.rust, C.ink, { a: 80, couch: null }); s.line([[-18, -24], [32, -24]], C.navy, { w: W * 1.5 }); for (let i = 0; i < 4; i++) s.stitch(-2 + i * 2, 16 - i * 7, 9 + i * 3, 14 - i * 7, C.cream, W * .8, .004); s.shape(P('-14,14! -32,34 -50,38! -38,24 -44,22! -32,14 -36,10! -22,4', true), C.white, C.ink, { a: 25, couch: null }); } };

// ---------------------------------------------------------------- set pieces

const ALPHA = { tunic: C.red, trim: C.ochre, cloak: C.navy, hose: C.ochre, hair: C.brown, hat: 'crown', beard: true, tash: true };
const BETA = { tunic: C.blue, trim: C.buff, cloak: C.rust, hose: C.red, hair: C.ochre, hat: 'crown', beard: false, tash: true };
const DELTA = { tunic: C.cream, trim: C.teal, cloak: C.ochre, hose: C.navy, hair: C.grey, hat: 'mitre', beard: true, tash: false, robe: true };
const CLERK = { tunic: C.brown, trim: C.buff, hose: C.brown, hair: C.brown, hat: 'tonsure', robe: true, tash: false };

const throne = col => (s, f, root) => { s.on(root); s.shape([[-20, 0], [14, 0], [14, 34], [-20, 34]], col, C.ink, { a: 0 }); s.shape(P('-14,4! -14,16 -9,22 -4,16 -4,4!', true), C.navy, C.ink, { a: 90, couch: null, z: .002 }).shape(P('0,4! 0,16 5,22 10,16 10,4!', true), C.navy, C.ink, { a: 90, couch: null, z: .002 }); s.line([[-22, 34], [-24, 58], [-20, 62], [-15, 58]], col, { w: W * 1.6 }); s.bead(-24, 64, .006); };

function table(s, x, y, w, f) {
  const t = s.place(x, y, K); s.job(x - w * K / 2, () => {
    const q = w / 2; for (const u of [-.8, .8]) s.line([[u * q - 4, 0], [u * q + 4, 27]], C.brown, { w: W * 1.3 }).line([[u * q + 4, 0], [u * q - 4, 27]], C.brown, { w: W * 1.3 });
    s.shape([[-q, 27], [q, 27], [q, 34], [-q, 34]], C.brown, C.ink, { a: 0, couch: null });
    s.shape(P(`${-q + 6},34! ${q - 6},34! ${q - 8},20 ${q * .5},16 ${q * .2},21 ${-q * .2},16 ${-q * .5},21 ${-q + 8},17`, true), C.white, C.ink, { a: 90, couch: null, z: .002, oz: .003 });
    if (f) f(s, 34);
  }); return t;
}
/** Reel-to-reel recorder, turning. */
function recorder(s, x, y, k = K) {
  const f = s.place(x, y, k), rl = f.part(null, -19, 27), rr = f.part(null, 19, 27), vu = f.part(null, 0, 8);
  s.job(x, () => {
    s.on(null).shape(P('-42,0! 42,0! 42,46! -42,46!', true), C.sage, C.ink, { a: 0 }).line([[-42, 16], [42, 16]], C.ink, { w: W * .7 });
    s.shape(P('-10,3! 10,3! 10,14! -10,14!', true), C.cream, C.ink, { a: 0, couch: null, z: .002, oz: .003 });
    for (const q of [-32, -22, 22, 32]) s.bead(q, 8, .0055, C.red, .6);
    for (const [p, cx] of [[rl, -19], [rr, 19]]) { s.on(p).shape(circle(cx, 27, 16.5, 16.5, 24), C.brown, C.ink, { a: 0, couch: null, z: .003, oz: .005 }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; s.stitch(cx + Math.cos(a) * 4, 27 + Math.sin(a) * 4, cx + Math.cos(a) * 15, 27 + Math.sin(a) * 15, i % 4 === 0 ? C.cream : i % 4 === 2 ? C.straw : C.brown, W * (i % 2 ? .6 : 1.2), .0045); } s.bead(cx, 27, .0075, C.steel); }
    s.on(vu).line([[0, 4], [0, 13]], C.red, { w: W * .6, z: .005 });
    s.on(null).line(P('-19,10! 0,17 19,10!'), C.brown, { w: W * .6 });
  });
  f.anim = t => { rl.r = -t * 1.5; rr.r = -t * 1.9; vu.r = -.5 + .7 * (.5 + .5 * Math.sin(t * 7.1) * Math.sin(t * 3.3)) - .25; }; return f;
}
function mic(s, x, y) { s.place(x, y, K); s.job(x, () => { s.line([[0, 0], [0, 40]], C.navy, { w: W }).line([[-9, 0], [9, 0]], C.navy, { w: W * 1.3 }).shape(circle(0, 47, 8, 9, 14), C.grey, C.ink, { a: 45, couch: null, mat: .7 }); }); }
function sun(s, x, y, moon = false) {
  const f = s.place(x, y, K), r = f.part(null, 0, 0), c = f.part(null, 0, 0);
  s.job(x, () => {
    s.on(r); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; if (!moon) s.line([[Math.cos(a) * 21, Math.sin(a) * 21], [Math.cos(a + .1) * (i & 1 ? 38 : 31), Math.sin(a + .1) * (i & 1 ? 38 : 31)]], i & 1 ? C.gold : C.rust, { mat: i & 1 ? 1 : 0, w: W * 1.1 }); }
    s.on(c); if (moon) s.shape(P('6,20! -10,16 -18,2 -14,-14 2,-20! -4,-8 -5,4 0,14', true), C.white, C.navy, { a: 75, couch: null, mat: .5 });
    else { s.shape(circle(0, 0, 18, 18, 26), C.gold, C.rust, { a: 30, mat: 1, couch: null }); s.stitch(-6, 4, -4, 4, C.ink, W * 1.2, .005).stitch(4, 4, 6, 4, C.ink, W * 1.2, .005).line(P('-6,-6 0,-9 6,-6'), C.red, { w: W * .8, z: .005 }).line(P('0,3 -1,-2 1,-2'), C.brown, { w: W * .6, z: .005 }); }
  });
  f.anim = t => { r.r = t * .12; c.r = .1 * Math.sin(t * .4); }; return f;
}
function stars(s, x0, x1, y0, y1, n) { for (let i = 0; i < n; i++) { const x = lerp(x0, x1, rnd()), y = lerp(y0, y1, rnd()); const f = s.place(x, y, K), p = f.part(null, 0, 0); s.job(x, () => { s.on(p); const c = rnd() < .5 ? C.gold : C.white; for (let j = 0; j < 4; j++) { const a = j / 4 * Math.PI, r = 4 + rnd() * 3; s.stitch(-Math.cos(a) * r, -Math.sin(a) * r, Math.cos(a) * r, Math.sin(a) * r, c, W * .55, .002, c === C.gold ? 1 : .4); } }); const q = rnd() * 6; f.anim = t => { p.sx = p.sy = .8 + .25 * Math.sin(t * 2.2 + q); p.r = .2 * Math.sin(t * .5 + q); }; } }
/** A food with a comet's tail, the way the clerk remembers it. */
function comet(s, x, y, food, k = .0026) {
  const f = s.place(x, y, k), tail = f.part(null, 0, 0), b = f.part(null, 0, 0);
  s.job(x + .1, () => { s.on(tail); for (let i = 0; i < 9; i++) { const a = .30 + (i - 4) * .085, l = 120 - Math.abs(i - 4) * 14; s.line(P(`${Math.cos(a) * 26},${Math.sin(a) * 26} ${Math.cos(a - .03) * l * .6},${Math.sin(a - .03) * l * .6} ${Math.cos(a) * l},${Math.sin(a) * l}`), i & 1 ? C.rust : C.gold, { mat: i & 1 ? 0 : 1, w: W }); } });
  s.job(x, () => { s.on(b); food.draw(s); });
  f.anim = t => { b.r = .12 * Math.sin(t * 1.3); tail.sx = 1 + .06 * Math.sin(t * 5); tail.r = .02 * Math.sin(t * 3); }; return f;
}
function sack(s, x, y, open) { s.shape(P('-11,0! 11,0! 14,12 9,24 5,28! -5,28! -9,24 -14,12', true).map(p => [p[0] + x, p[1] + y]), C.buff, C.ink, { a: 90, couch: null }); s.line([[x - 6, y + 25], [x + 6, y + 25]], C.rust); if (open) for (let i = 0; i < 6; i++) s.bead(x - 6 + rnd() * 12, y + 29 + rnd() * 4, .0035); }
function goldHeap(s, x, y, w, h, n) { const f = s.place(x, y, 1); s.job(x, () => { s.on(null); for (let i = 0; i < n; i++) { const u = rnd() * 2 - 1, v = rnd() * (1 - Math.abs(u) ** 1.5); s.bead(u * w, v * h, .0030 + rnd() * .0022, rnd() < .8 ? C.gold : C.white, 1); } }); return f; }
/** A door in a wall that insulin's key opens. */
function gate(s, x, y, name, cols) {
  const f = tower(s, x, y, 58, 74, { arch: false, roof: 'crenel', cols }); const d = f.part(null, -14, 0), inside = f.part(null, 0, 20);
  s.job(x, () => {
    s.on(inside).fill(P('-15,0! -15,30 0,46 15,30 15,0!', true), C.navy, { a: 90, couch: null, z: .002 }); for (let i = 0; i < 9; i++) s.bead(-9 + rnd() * 18, 4 + rnd() * 22, .0036);
    s.line(P('-15,0! -15,30 0,46 15,30 15,0!'), C.ink, { z: .003 });
    s.on(d).shape(P('-15,0! -15,30 0,46 15,30 15,0!', true), C.rust, C.ink, { a: 90, z: .003, oz: .004 }).bead(8, 18, .006, C.gold).line([[-15, 12], [12, 12]], C.navy, { w: W, z: .005 }).line([[-15, 30], [12, 30]], C.navy, { w: W, z: .005 }).stitch(8, 14, 8, 9, C.ink, W, .006);
  });
  const q = rnd() * 6; f.anim = t => { const o = Math.min(1, Math.max(0, Math.sin(t * .5 + q) * 2.2 + .6)); d.sx = 1 - .86 * o; inside.g = .5 * o; }; return f;
}
function brain(s, x, y) {
  const f = s.place(x, y, .0030), b = f.part(null, 0, 50);
  s.job(x, () => {
    s.on(b).shape(P('-34,44 -36,62 -24,80 -2,86 20,82 34,68 35,52 26,40 8,34 -14,34', true), C.pink, C.ink, { a: 30 });
    const g = [['-30,52 -20,60 -28,68 -16,72 -14,62 -6,58', 1], ['-20,76 -8,78 -6,68 2,70 6,80', 1], ['12,78 10,68 20,66 24,74 28,66 22,58 30,52', 1], ['-22,42 -14,50 -4,46 -2,54 8,52 6,62 14,58 12,46 22,48', 1], ['-26,48 -18,44', 1], ['0,40 10,40 18,42', 1]];
    for (const [p] of g) s.line(P(p), C.red, { w: W * 1.1, z: .003 });
    s.shape(P('14,38! 24,42! 30,30 24,18 16,20 18,30', true), C.rust, C.ink, { a: 70, couch: null });
    s.stitch(4, 57, 10, 57, C.white, W * 1.3, .005).stitch(20, 58, 26, 58, C.white, W * 1.3, .005).stitch(8, 56, 9, 58.6, C.ink, W, .006).stitch(24, 57, 25, 59.6, C.ink, W, .006).line(P('10,46 17,43 25,47'), C.ink, { w: W * .8, z: .005 });
    s.shape(P('-6,33! 24,33! 30,22 22,12 8,16 -4,12 -10,22', true), C.white, C.ink, { a: 90, couch: null, z: .002 });
    f.aa = A.arm(s, f, b, 20, -34, C.pink, C.red, (hx, hy) => { s.line([[hx - 1, hy + 6], [hx - 1, hy - 34]], C.steel, { mat: 1, z: .003 }); for (const q of [-4, -1, 2]) s.line([[hx + q, hy - 34], [hx + q, hy - 44]], C.steel, { mat: 1, w: W * .7, z: .003 }); });
    f.ab = A.arm(s, f, b, -28, -34, C.pink, C.red, (hx, hy) => spoon(s, hx, hy + 6, .55, 180));
  });
  f.anim = t => { b.sy = 1 + .02 * Math.sin(t * 2.2); b.sx = 1 - .015 * Math.sin(t * 2.2); f.aa.up.r = 1.1 + .3 * Math.sin(t * 2.6); f.aa.lo.r = 1.2 + .4 * Math.sin(t * 2.6 + .6); f.ab.up.r = -.5 - .25 * Math.sin(t * 2.6 + 2.6); f.ab.lo.r = 2.6 - .3 * Math.sin(t * 2.6 + 3); };
  return f;
}
function stomach(s, x, y) {
  const f = s.place(x, y, .0028), b = f.part(null, 0, 20);
  s.job(x, () => {
    s.on(b).shape(P('-10,104! -2,104! 0,88 8,86 28,90 38,72 34,46 16,26 -10,22 -30,30! -34,20 -26,12! -40,14 -44,30 -36,42 -18,44 -8,54 -10,74', true), C.pink, C.ink, { a: 70 });
    s.line(P('6,78 22,80 28,68'), C.rust, { w: W }).line(P('4,40 20,46 26,60'), C.rust, { w: W });
    s.stitch(4, 68, 10, 68, C.white, W * 1.3, .004).stitch(18, 68, 24, 68, C.white, W * 1.3, .004).stitch(8, 67, 9, 69.6, C.ink, W, .005).stitch(22, 67, 23, 69.6, C.ink, W, .005).line(P('4,58 14,51 26,59'), C.ink, { w: W, z: .004 }).line(P('4,74 9,76'), C.ink, { w: W * .7, z: .004 }).line(P('18,76 24,74'), C.ink, { w: W * .7, z: .004 });
    for (let i = 0; i < 9; i++) { const a = -.3 + i / 8 * 3.7; s.shape(circle(16 + Math.cos(a) * 24, 80 + Math.sin(a) * 9 + 8, 4.5, 2.6, 8), C.green, C.ink, { a: a * 57, couch: null, w: W * .8, ow: W * .5, z: .005, oz: .006 }); }
    f.aa = A.arm(s, f, b, 26, -14, C.pink, C.red); f.ab = A.arm(s, f, b, -9, -16, C.pink, C.red);
  });
  f.anim = t => { b.r = .05 * Math.sin(t * 1.1); b.sx = 1 + .03 * Math.sin(t * 1.6); f.aa.up.r = 2.1 + .2 * Math.sin(t * 2); f.aa.lo.r = .5 + .4 * Math.sin(t * 2 + 1); f.ab.up.r = -2.1 - .2 * Math.sin(t * 2 + .4); f.ab.lo.r = -.5 - .4 * Math.sin(t * 2 + 1.4); };
  return f;
}
function floatZ(s, x, y) { for (let i = 0; i < 3; i++) { const f = s.place(x, y, K * .8), p = f.part(null, 8 + i * 13, 10 + i * 15), z = 7 + i * 3; s.job(x + .02, () => { s.on(p).line([[4 + i * 13, 10 + i * 15 + z], [4 + i * 13 + z, 10 + i * 15 + z], [4 + i * 13, 10 + i * 15], [4 + i * 13 + z, 10 + i * 15]], C.navy, { w: W * .8 }); }); f.anim = t => { const u = Math.sin(t * .9 - i * .9); p.ty = 3 * u; p.r = .16 * u; }; } }
/** Pours from a sack or a hand: a string of gold that keeps running. */
function pour(s, x, y, len, sway = 0) { const f = s.place(x, y, 1), ps = []; s.job(x, () => { for (let i = 0; i < 14; i++) { const p = f.part(null, 0, 0); ps.push(p); s.on(p); s.bead((rnd() - .5) * .012, 0, .0032 + rnd() * .0018); } }); f.anim = t => ps.forEach((p, i) => { const u = (t * .7 + i / 14) % 1; p.ty = -len * u * u - .01 * u; p.tx = sway * u + .004 * Math.sin(i * 7); }); return f; }

// ---------------------------------------------------------------- scenes

/** w: width of the panel; cap: lines, each optionally given to one side of the choir; en: gloss; art: draws at x. */
const S = {
  incipit: { w: .98, cap: ['HIC INCIPIT PAX COCHLEARIS'], en: 'Here begins the Peace of the Teaspoon.', art(s, x) {
    islet(s, x + .04, x + .94, GROUND, SEABED); hall(s, x + .49, GROUND, 96, 78);
    person(s, x + .16, GROUND, { nearItem: horn, pose: { near: .9, nearLo: 2.1, far: .8, farLo: 1.9, talk: .06 } }, K); person(s, x + .84, GROUND, { flip: true, nearItem: horn, pose: { near: .9, nearLo: 2.1, far: .8, farLo: 1.9, talk: .06 } }, K);
    person(s, x + .47, GROUND, { ...DELTA, nearItem: (hx, hy) => spoon(s, hx - 1, hy + 14, .8, 180), pose: { near: 1.75, nearLo: .75, far: .5, farLo: 1.5, talk: .3 } }, K * .96);
  } },
  mare: { w: 1.24, cap: ['HIC EST MARE SANGVINIS', 'ET IN EO COCHLEAR VNVM SACCHARI'], en: 'Here is the sea of your blood, and in all of it one teaspoon of sugar.', art(s, x, st) {
    ship(s, x + .30, st.level, { crew: 4 }, .0024); bobSpoon(s, x + .88, st); gulls(s, x + .75, .62, 3);
  } },
  insulae: { w: 1.26, cap: ['HIC SVNT INSVLAE', 'QVAS LANGERHANS INVENIT'], en: 'Here are the islets Langerhans found in 1869. He had no idea what they were for. You own about a million.', art(s, x, st) {
    islet(s, x + .50, x + 1.20, GROUND, SEABED, { reserve: 130 }); tower(s, x + .93, GROUND, 40, 62, { roof: 'dome' }, K); tree(s, x + 1.11, GROUND, 92, {}, K);
    const b = ship(s, x + .24, st.level, { crew: 2, half: 60, sail: false, oars: true, keys: false, cols: [C.teal, C.buff, C.navy] }, .0024);
    person(s, x + .60, GROUND, { tunic: C.navy, trim: C.buff, hair: C.brown, beard: true, tash: true, robe: true, nearItem: glass, pose: { near: 1.15, nearLo: .5, far: .2, farLo: .8, talk: .25, head: -.14, lean: -.05 } }, K);
  } },
  nomen: { w: .92, cap: ['INSVLA NOMEN INSVLINAE DAT'], en: 'Insula is Latin for island. That is where insulin gets its name.', art(s, x) {
    islet(s, x + .06, x + .88, GROUND, SEABED); tree(s, x + .20, GROUND, 98, { col: C.teal, col2: C.rust }, K); tower(s, x + .72, GROUND, 38, 58, {}, K); person(s, x + .44, GROUND, { ...BETA, pose: { near: 1.5, nearLo: .5, far: 1.0, farLo: .6, talk: .5 } }, K);
  } },
  sedent: { w: 1.30, cap: [['ALPHA REX DICIT PLVS', 'L'], ['BETA DVX DICIT MINVS', 'R']], en: 'King Alpha, who makes glucagon, says more. Duke Beta, who makes insulin, says less.', art(s, x) {
    islet(s, x + .04, x + 1.26, GROUND, SEABED, { reserve: 110 }); parley(s, x + .65, .9);
  } },
  satis: { w: .86, cap: [['ET DELTA LEGATVS DICIT SATIS', 'solo']], en: 'And Delta, who negotiates, says: enough.', art(s, x) {
    islet(s, x + .05, x + .82, GROUND, SEABED); person(s, x + .43, GROUND, { ...DELTA, nearItem: (hx, hy) => spoon(s, hx - 1, hy + 14, .8, 180), pose: { near: 1.6, nearLo: .8, far: 1.3, farLo: .5, talk: .35 } }, K);
    person(s, x + .16, GROUND, { tunic: C.red, trim: C.ochre, pose: { near: .5, nearLo: .4, far: .3, farLo: .4, talk: .2, head: -.1 } }, K); person(s, x + .70, GROUND, { flip: true, tunic: C.blue, trim: C.buff, pose: { near: .5, nearLo: .4, far: .3, farLo: .4, talk: .2, head: -.1 } }, K);
  } },
  machina: { w: 1.06, cap: ['HIC MACHINA OMNIA AVDIT', 'ET SCRIBA DORMIT'], en: 'Here the machine records everything, and the clerk is asleep.', art(s, x) {
    islet(s, x + .04, x + 1.02, GROUND, SEABED); clerkDesk(s, x + .56, true); mic(s, x + .22, GROUND); tree(s, x + .93, GROUND, 92, { col: C.sage, col2: C.rust }, K); person(s, x + .10, GROUND, { tunic: C.red, trim: C.buff, pose: { near: 1.0, nearLo: .9, talk: .8 } }, K);
  } },
  iterumScriba: { w: .92, cap: ['ET SCRIBA ADHVC DORMIT'], en: 'And the clerk is still asleep.', art(s, x) { islet(s, x + .04, x + .88, GROUND, SEABED); clerkDesk(s, x + .46, true); A.snail(s, x + .16, GROUND, .0016, { crawl: t => 10 * Math.sin(t * .1) }); } },

  mirant: { w: 1.10, cap: st => [`ISTI MIRANT ${st.food.acc}`], en: st => `These people marvel at ${st.food.gloss}.`, art(s, x, st) {
    islet(s, x + .04, x + 1.06, GROUND, SEABED); comet(s, x + .72, .595, st.food); tower(s, x + .92, GROUND, 36, 40, {}, K);
    [0, .105, .20, .31].forEach((d, i) => person(s, x + .13 + d, GROUND, { pose: { near: 2.05 + rnd() * .3, nearLo: .15, far: i & 1 ? 1.9 : .6, farLo: .3, talk: .35, head: .22 } }, K));
  } },
  dulce: { w: 1.10, cap: ['HIC MARE DVLCE ASCENDIT'], en: 'Here the sea grows sweet and rises.', art(s, x, st) {
    islet(s, x + .62, x + 1.06, GROUND, SEABED, { reserve: 100 }); person(s, x + .74, GROUND, { flip: true, pose: { near: 2.4, nearLo: .5, far: 2.2, farLo: .5, talk: .9 } }, K); person(s, x + .88, GROUND, { pose: { walk: 5, near: 1.4, nearLo: 1, talk: .7 } }, K);
    ship(s, x + .30, st.level, { crew: 3, half: 66, keys: false }, .0024);
  } },
  naves: { w: 1.50, cap: ['HIC BETA DVX NAVES MITTIT CVM CLAVIBVS'], en: 'Here Duke Beta sends out the ships. Every man aboard carries a key.', art(s, x, st) {
    islet(s, x + .02, x + .42, GROUND, SEABED, { sugar: 160, reserve: 160 }); person(s, x + .20, GROUND, { ...BETA, pose: { near: 1.75, nearLo: .2, far: .4, farLo: 1.3, talk: .4 } }, K);
    ship(s, x + .68, st.level, { crew: 4, emblem: keyEmblem }, .0024); ship(s, x + 1.18, st.level, { crew: 5, emblem: keyEmblem, stripes: [C.blue, C.buff, C.ochre, C.buff, C.blue], beast: C.teal }, .0026);
  } },
  portas: { w: 1.18, cap: ['HIC CLAVES PORTAS APERIVNT', 'ET SACCHARVM INTRAT'], en: 'Here the keys open the doors and the sugar goes in. Muscle on the left, fat on the right.', art(s, x) {
    A.mound(s, x + .02, x + 1.16, GROUND, SEABED); gate(s, x + .36, GROUND, 'M', [C.pink, C.red, C.rust]); gate(s, x + .86, GROUND, 'F', [C.straw, C.ochre, C.sage]);
    const kb = { tunic: C.blue, trim: C.buff, nearItem: (hx, hy) => key(s, hx, hy - 8, .9, 180), pose: { near: 1.3, nearLo: .4, talk: .3 } }; person(s, x + .15, GROUND, kb, K); person(s, x + .64, GROUND, { ...kb, tunic: C.teal }, K);
    goldHeap(s, x + .245, GROUND, .04, .04, 40); goldHeap(s, x + 1.03, GROUND, .05, .055, 60);
  } },
  hepar: { w: 1.10, cap: ['HIC HEPAR HORREVM IMPLET'], en: 'Here the liver fills its barn. It will want this later.', art(s, x) {
    A.mound(s, x + .02, x + 1.08, GROUND, SEABED, [C.brown, C.rust, C.ochre]); barn(s, x + .76); [0, .17].forEach((d, i) => person(s, x + .16 + d, GROUND, { pose: { walk: 3.2, near: 2.3, nearLo: 1.6, far: 2.2, farLo: 1.6, talk: .05 }, nearItem: (hx, hy) => sackHeld(s, hx, hy) }, K)); goldHeap(s, x + .53, GROUND, .06, .07, 90);
  } },
  descendit: { w: 1.02, cap: ['HIC MARE DESCENDIT'], en: 'Here the sea goes down again.', art(s, x, st) {
    islet(s, x + .52, x + .98, GROUND, SEABED, { reserve: 120 }); person(s, x + .66, GROUND, { ...DELTA, flip: true, nearItem: null, pose: { near: 1.0, nearLo: .5, far: .9, farLo: .4, talk: .25 } }, K); tree(s, x + .84, GROUND, 92, {}, K); ship(s, x + .26, st.level, { crew: 3, half: 64, sail: false, oars: true }, .0024); gulls(s, x + .3, .6, 2);
  } },
  irascitur: { w: 1.02, cap: ['HIC MARE NIMIS DESCENDIT', 'ET ALPHA REX IRASCITVR'], en: 'Here the sea drops too far, and King Alpha loses his temper.', art(s, x) {
    islet(s, x + .04, x + .98, GROUND, SEABED, { sugar: 62 }); person(s, x + .34, GROUND, { ...ALPHA, nearItem: (hx, hy) => A.sceptre(s, hx, hy), pose: { near: 1.9, nearLo: .6, far: 1.7, farLo: .8, talk: 1.5, lean: -.06 } }, K);
    [.56, .68, .80].forEach(d => person(s, x + d, GROUND, { flip: true, pose: { near: .5, nearLo: 1.9, far: .6, farLo: 1.8, talk: .2, head: -.2, lean: .05 } }, K)); barrel(s, x + .15);
  } },
  equites: { w: 1.42, cap: ['HIC ALPHA REX EQVITES AD HEPAR MITTIT'], en: 'Here King Alpha sends riders to the liver.', art(s, x) {
    A.mound(s, x + .02, x + 1.40, GROUND, SEABED); const r = { trim: C.ochre, hair: C.brown, hat: 'helm', mail: true, nearItem: (hx, hy) => { s.line([[hx - 30, hy + 8], [hx + 60, hy - 24]], C.brown, { z: .003 }); s.shape([[hx + 30, hy - 13], [hx + 52, hy - 21], [hx + 56, hy - 8], [hx + 36, hy - 4]], C.red, C.ink, { a: 0, couch: null }); }, arm: 1.2, fore: .5 };
    horse(s, x + .24, GROUND, { col: C.teal, far: C.rust, rider: { ...r, tunic: C.red, hose: C.navy } }, .00235); horse(s, x + .62, GROUND, { col: C.ochre, far: C.navy, rider: { ...r, tunic: C.rust, hose: C.green } }, .00235); horse(s, x + 1.00, GROUND, { col: C.rust, far: C.teal, rider: { ...ALPHA, tunic: C.red, nearItem: null, arm: 1.7, fore: .3 } }, .00235); tree(s, x + 1.29, GROUND, 96, {}, K);
  } },
  fundunt: { w: 1.10, cap: ['ET SACCHARVM IN MARE FVNDVNT'], en: 'And they tip the sugar back into the sea.', art(s, x) {
    A.mound(s, x + .02, x + .66, GROUND, SEABED, [C.brown, C.rust, C.ochre]); barn(s, x + .20);
    person(s, x + .42, GROUND, { tunic: C.red, trim: C.ochre, pose: { walk: 3, near: 2.3, nearLo: 1.6, far: 2.2, farLo: 1.6, talk: .05 }, nearItem: (hx, hy) => sackHeld(s, hx, hy) }, K);
    person(s, x + .59, GROUND, { tunic: C.rust, trim: C.ochre, pose: { near: 1.55, nearLo: .2, far: 1.45, farLo: .2, talk: .05, lean: -.1 }, nearItem: (hx, hy) => sackHeld(s, hx, hy) }, K); pour(s, x + .73, .55, .27, .02);
  } },
  nihil: { w: 1.06, cap: ['HIC NIHIL ACCIDIT'], en: 'Here nothing happens. This is what they are paid for.', art(s, x) {
    islet(s, x + .06, x + 1.0, GROUND, SEABED); person(s, x + .30, GROUND, { ...ALPHA, seated: true, throne: throne(C.ochre), pose: { near: .6, nearLo: 1.4, far: .5, farLo: 1.3, talk: .08 } }, K); person(s, x + .76, GROUND, { ...BETA, seated: true, throne: throne(C.sage), flip: true, pose: { near: .6, nearLo: 1.4, far: .5, farLo: 1.3, talk: .08 } }, K); A.bird(s, x + .52, GROUND + .032, C.sage, .0020);
  } },
  iterum: { w: .96, cap: ['ITERVM NIHIL ACCIDIT'], en: 'Again, nothing happens. This took a great deal of work.', art(s, x) {
    islet(s, x + .04, x + .92, GROUND, SEABED); tree(s, x + .30, GROUND, 100, {}, K); person(s, x + .56, GROUND, { ...DELTA, pose: { near: .3, nearLo: 1.5, far: .3, farLo: 1.5, talk: .06 } }, K); A.rabbit(s, x + .78, GROUND + .054, C.ochre, .0022);
  } },
  disputant: { w: 1.30, cap: ['HIC DISPVTANT DE COCHLEARI', 'ET ADHVC DISPVTANT'], en: 'Here they argue about the spoon. They are still arguing.', art(s, x) { islet(s, x + .04, x + 1.26, GROUND, SEABED, { reserve: 110 }); parley(s, x + .65, 1.5); } },
  cerebrum: { w: .98, cap: ['HIC CEREBRVM CENAT', 'ET GRATIAS NON AGIT'], en: 'Here the brain has dinner and does not say thank you. It eats a fifth of everything.', art(s, x) {
    A.mound(s, x + .04, x + .94, GROUND, SEABED, [C.sage, C.teal, C.green]); hall(s, x + .48, GROUND, 118, 76, {}, K); brain(s, x + .48, GROUND + .006); table(s, x + .48, GROUND, 92, (q, y) => { for (const u of [-28, 0, 28]) { q.shape(circle(u, y + 5, 9, 4, 12), C.buff, C.ink, { a: 0, couch: null, z: .004, oz: .005 }); for (let i = 0; i < 6; i++) q.bead(u - 6 + i * 2.4, y + 9 + (i % 2) * 2.4, .0036); } });
    person(s, x + .16, GROUND, { nearItem: (hx, hy) => s.shape(circle(hx, hy - 4, 10, 5, 12), C.gold, C.ink, { a: 0, mat: 1 }), pose: { near: 1.4, nearLo: .3, far: 1.3, farLo: .3, talk: .06, lean: -.08 } }, K); person(s, x + .81, GROUND, { flip: true, nearItem: (hx, hy) => s.shape(circle(hx, hy - 4, 10, 5, 12), C.gold, C.ink, { a: 0, mat: 1 }), pose: { near: 1.4, nearLo: .3, far: 1.3, farLo: .3, talk: .06, lean: -.08 } }, K);
  } },
  venter: { w: 1.00, cap: ['HIC VENTER ANTE INSVLAS SEDET', 'ET LAVDEM ACCIPIT'], en: 'Here the stomach sits in front of the islands and takes the credit.', art(s, x) {
    islet(s, x + .04, x + .96, GROUND, SEABED); stomach(s, x + .48, GROUND - .02); [.14, .26].forEach(d => person(s, x + d, GROUND, { pose: { near: 1.7, nearLo: .8, far: 1.6, farLo: .8, talk: .9 } }, K)); [.72, .84].forEach(d => person(s, x + d, GROUND, { flip: true, pose: { near: 1.7, nearLo: .8, far: 1.6, farLo: .8, talk: .9 } }, K));
  } },
  serpens: { w: 1.10, cap: ['HIC EST SERPENS', 'QVI NIHIL AD REM PERTINET'], en: 'Here is a sea serpent. It has nothing to do with any of this.', art(s, x, st) {
    const f = A.serpent(s, x + .42, st.level + .004, .0027), a = f.anim; f.anim = (t, c) => { a(t, c); f.dy = Loom.sea(c.ox + f.x, c.time) + (c.levelAt(c.ox + f.x) - st.level); }; ship(s, x + .90, st.level, { crew: 3, half: 58, flip: true, keys: false }, .0022);
  } },
  cochlea: { w: 1.04, cap: ['HIC COCHLEA COCHLEAR PETIT'], en: 'Here a snail comes for the spoon. The spoon is named after the snail, so it has a case.', art(s, x) {
    islet(s, x + .04, x + 1.0, GROUND, SEABED); A.snail(s, x + .30, GROUND, .0036, { crawl: t => 6 * Math.sin(t * .2) }); person(s, x + .72, GROUND, { ...DELTA, flip: true, nearItem: (hx, hy) => spoon(s, hx - 1, hy + 14, .8, 180), pose: { near: 1.75, nearLo: .5, far: .9, farLo: .7, talk: .5, lean: .06 } }, K); person(s, x + .88, GROUND, { flip: true, pose: { near: .6, nearLo: 1.9, far: .7, farLo: 1.8, talk: .3 } }, K);
  } },
  currit: { w: 1.02, cap: ['HIC VIR CVRRIT', 'ET NEMO SCIT QVARE'], en: 'Here a man runs, and nobody knows why. His legs drink from the sea without asking.', art(s, x) {
    A.mound(s, x + .02, x + 1.0, GROUND, SEABED); person(s, x + .62, GROUND, { tunic: C.ochre, trim: C.red, hose: C.red, pose: { walk: 9, stride: .8, near: 1.1, nearLo: 1.5, far: -.8, farLo: 1.5, talk: 1.3, lean: -.16 } }, K); [.14, .28].forEach(d => person(s, x + d, GROUND, { pose: { near: 1.5, nearLo: .2, talk: .4 } }, K)); tree(s, x + .88, GROUND, 96, {}, K);
  } },
  nox: { w: 1.24, cap: ['NOX EST ET OMNES DORMIVNT', 'PRAETER ALPHAM'], en: 'It is night and everyone is asleep except Alpha. Someone has to keep the sea up while you are not eating.', art(s, x) {
    islet(s, x + .04, x + 1.2, GROUND, SEABED, { sugar: 74, reserve: 150 }); sun(s, x + .94, .62, true); stars(s, x + .08, x + 1.16, .60, .71, 11); person(s, x + .28, GROUND, { ...ALPHA, nearItem: candleHeld(s), pose: { near: 1.25, nearLo: .5, far: .3, farLo: .5, talk: .12 } }, K); tower(s, x + .56, GROUND, 40, 58, {}, K); person(s, x + .84, GROUND, { ...BETA, seated: true, throne: throne(C.sage), flip: true, pose: { near: .1, nearLo: .5, far: .1, farLo: .4, talk: 0, head: -.42 } }, K); floatZ(s, x + .74, GROUND + .20);
  } },
  aurora: { w: 1.10, cap: ['SOL REDIT ET PAX MANET'], en: 'The sun comes back and the peace has held.', art(s, x, st) {
    islet(s, x + .50, x + 1.06, GROUND, SEABED, { reserve: 120 }); sun(s, x + .28, .60); person(s, x + .66, GROUND, { flip: true, pose: { near: 1.9, nearLo: .4, far: 1.7, farLo: .4, talk: .3 } }, K); hen(s, x + .90, GROUND); ship(s, x + .26, st.level, { crew: 3, half: 60 }, .0022);
  } },
  acu: { w: 1.30, quiet: true, cap: [['HIC INSVLAE TACENT', 'solo'], ['ET VNA MVLIER OMNIA FACIT ACV SVA', 'solo']], en: 'Here the islands are silent, and one woman does all of it herself, by hand, with a needle.', art(s, x) {
    islet(s, x + .10, x + 1.20, GROUND, SEABED, { silent: true, reserve: 60 });
    const f = person(s, x + .60, GROUND, { tunic: C.teal, trim: C.gold, cloak: null, hose: C.navy, hat: 'wimple', hair: C.white, tash: false, seated: true, throne: (q, g, root) => { q.on(root).shape([[-20, 0], [14, 0], [14, 34], [-20, 34]], C.brown, C.ink, { a: 0 }); }, nearItem: (hx, hy) => { s.needle(hx + 1, hy - 26, hx - 1, hy + 10, .0062, .006); }, pose: { near: .55, nearLo: .55, far: .8, farLo: 1.0, talk: 0, head: -.24 } }, K);
    const p = f.pose; p.extra = (t, g) => { const u = Math.max(0, Math.sin(t * .55)) ** 3; g.nearArm.up.r = .62 - .16 * u; g.nearArm.lo.r = .75 - .30 * u; };
    goldHeap(s, x + .74, GROUND, .03, .02, 16); const c = s.place(x + .42, GROUND, K); s.job(x + .42, () => { candleStick(s, 0, 0); }); c.anim = flameAnim(c);
    const g = s.place(0, 0, 1), a = g.part(null, 0, 0); s.job(x + .8, () => { s.on(a).line(P(`${x + .735},${GROUND + .02} ${x + .86},${GROUND + .05} ${x + .98},${GROUND - .02} ${x + 1.12},${GROUND - .10} ${x + 1.26},.30`), C.gold, { mat: 1, w: W * .8 }); });
  } },
};

// small things the scenes share
function horn(hx, hy) { const s = this_s; s.z = .002; s.loft(P(`${hx + 8},${hy + 1} ${hx - 12},${hy - 6} ${hx - 34},${hy - 13} ${hx - 46},${hy - 14}`), P(`${hx + 7},${hy - 2} ${hx - 12},${hy - 12} ${hx - 32},${hy - 25} ${hx - 40},${hy - 34}`), C.ochre, { rows: 5 }).line(P(`${hx + 8},${hy + 1} ${hx - 12},${hy - 6} ${hx - 34},${hy - 13} ${hx - 46},${hy - 14}! ${hx - 40},${hy - 34}! ${hx - 32},${hy - 25} ${hx - 12},${hy - 12} ${hx + 7},${hy - 2}`), C.ink, { w: W * .7 }); s.z = 0; }
function glass(hx, hy) { const s = this_s; s.line([[hx, hy + 4], [hx + 1, hy - 12]], C.brown, { w: W * 1.2, z: .003 }); s.fill(circle(hx + 1, hy - 23, 10, 10, 18), C.sky, { a: 40, mat: .7, z: .003 }).line(circle(hx + 1, hy - 23, 10.6, 10.6, 18), C.gold, { mat: 1, closed: true, z: .004 }); }
function keyEmblem(s, x, y) { s.shape(circle(x, y, 13, 13, 18), C.cream, C.ink, { a: 0, couch: null, z: .003, oz: .004 }); s.z = .003; key(s, x - 1, y - 1, .42, 0, C.navy); s.z = 0; }
function sackHeld(s, hx, hy) { s.z = .001; s.shape(P('-12,-30! 12,-30! 16,-14 10,0! -10,0! -16,-14', true).map(p => [p[0] + hx, p[1] + hy + 2]), C.buff, C.ink, { a: 90, couch: null }); s.z = 0; }
function gulls(s, x, y, n) { for (let i = 0; i < n; i++) { const f = A.bird(s, x + i * .15, y + (i % 2) * .04, C.sky, .0016, { fly: true, wing: C.navy, path: (t, g) => { g.dx = .03 * Math.sin(t * .4 + i); g.dy = .012 * Math.sin(t * .9 + i * 2); } }); } }
function bobSpoon(s, x, st, k = .0044) {
  const f = s.place(x, st.level, k), p = f.part(null, 0, 0); s.job(x, () => { s.on(p); spoon(s, 36, 1, 1.35, -82); for (let i = 0; i < 46; i++) { const u = rnd() * 2 - 1, v = rnd() * (1 - u * u); s.bead(-34 + u * 10, 13 + v * 13, .0034 + rnd() * .0016, rnd() < .75 ? C.gold : C.white, 1); } });
  f.anim = (t, c) => { const X = c.ox + x; f.dy = Loom.sea(X, c.time) + c.levelAt(X) - st.level; f.rot = Loom.seaSlope(X, c.time) * .6; };
}
function candleStick(s, x, y) { const f = s.fig; s.on(null).shape([[x - 4, y], [x + 4, y], [x + 4, y + 30], [x - 4, y + 30]], C.cream, C.ink, { a: 90, couch: null }); f.fl = f.part(null, x, y + 31); s.on(f.fl).shape(P(`${x},${y + 31}! ${x + 5},${y + 39} ${x},${y + 52}! ${x - 5},${y + 39}`, true), C.gold, C.rust, { a: 90, mat: .1, couch: null }); }
const flameAnim = c => t => { if (c.fl) { c.fl.g = .85 + .15 * Math.sin(t * 9) * Math.sin(t * 5.3); c.fl.sy = 1 + .14 * Math.sin(t * 11); c.fl.r = .1 * Math.sin(t * 4.1); } };
const candleHeld = s => (hx, hy) => { s.z = .002; s.shape([[hx - 26, hy - 4], [hx - 26, hy + 4], [hx + 4, hy + 4], [hx + 4, hy - 4]].map(p => [p[0] + 24, p[1]]), C.cream, C.ink, { a: 0, couch: null }); s.shape(P(`${hx + 29},${hy}! ${hx + 36},${hy + 5} ${hx + 50},${hy}! ${hx + 36},${hy - 5}`, true), C.gold, C.rust, { a: 0, mat: 1, couch: null }); s.z = 0; };
function barrel(s, x) { s.place(x, GROUND, K); s.job(x, () => { s.shape(P('-14,0! 14,0! 18,15 14,30! -14,30! -18,15', true), C.ochre, C.ink, { a: 90, couch: null }).line([[-17, 9], [17, 9]], C.navy, { z: .003 }).line([[-17, 21], [17, 21]], C.navy, { z: .003 }); }); }
function barn(s, x) { const f = s.place(x, GROUND, K); s.job(x, () => { s.shape([[-44, 0], [44, 0], [44, 44], [-44, 44]], C.brown, C.ink, { a: 90 }); s.shape([[-54, 44], [0, 86], [54, 44]], (t) => (t * 9 | 0) & 1 ? C.straw : C.ochre, C.ink, { a: 0, couch: null }); s.shape([[-22, 0], [22, 0], [22, 34], [-22, 34]], C.navy, C.ink, { a: 0, couch: null, z: .002 }); for (let i = 0; i < 70; i++) { const u = rnd() * 2 - 1, v = rnd() * (1 - Math.abs(u) ** 1.6); s.bead(u * 19, 3 + v * 26, .0032 + rnd() * .002, C.gold); } }); return f; }
function hen(s, x, y) { const f = s.place(x, y, .0021), b = f.part(null, 0, 10), h = f.part(b, 18, 30); s.job(x, () => { s.stitch(-3, 12, -3, 0, C.red, W * .8).stitch(5, 12, 5, 0, C.red, W * .8); s.on(b).shape(P('-34,44! -30,24 -18,10 4,8 20,18 24,34! 8,30 -8,30 -22,38', true), C.rust, C.ink, { a: 20, couch: null }).line(P('-30,40 -40,46 -44,34'), C.green, { w: W * 1.2 }).line(P('-31,36 -44,40 -46,26'), C.navy, { w: W * 1.2 }); s.on(h).shape(P('10,26! 14,44 24,50 32,44! 40,42! 32,38 28,24!', true), C.ochre, C.ink, { a: 80, couch: null }).line(P('18,50 20,57 24,51 27,57 30,48'), C.red, { w: W }).stitch(27, 44, 29, 44, C.ink, W); }); f.anim = t => { const u = Math.max(0, Math.sin(t * .7)) ** 6; h.r = .35 * u + .08 * Math.sin(t * 3); h.ty = 3 * u; b.r = .06 * u; }; }
function clerkDesk(s, x, asleep) {
  person(s, x - .055, GROUND, { ...CLERK, seated: true, throne: throne(C.rust), pose: asleep ? { near: 1.0, nearLo: .9, far: .95, farLo: .9, talk: 0, head: -.50, lean: -.12 } : { near: .9, nearLo: .8, talk: .3 } }, K); table(s, x + .145, GROUND, 104, (q) => { q.shape([[-46, 35], [-22, 35], [-20, 40], [-44, 40]], C.cream, C.ink, { a: 0, couch: null, z: .004, oz: .005 }); }); if (asleep) floatZ(s, x + .01, GROUND + .19); recorder(s, x + .19, GROUND + .087, .00165);
}
function parley(s, x, talk) {
  person(s, x - .30, GROUND, { ...ALPHA, seated: true, throne: throne(C.ochre), pose: { near: 1.25, nearLo: .5, far: 1.0, farLo: .5, talk } }, K); person(s, x + .30, GROUND, { ...BETA, seated: true, throne: throne(C.sage), flip: true, pose: { near: 1.25, nearLo: .5, far: 1.0, farLo: .5, talk } }, K);
  person(s, x - .46, GROUND, { tunic: C.rust, trim: C.ochre, pose: { near: 1.2, nearLo: .8, talk: talk * .7 } }, K); person(s, x + .47, GROUND, { flip: true, tunic: C.teal, trim: C.buff, pose: { near: 1.2, nearLo: .8, talk: talk * .7 } }, K);
  person(s, x - .012, GROUND + .006, { ...DELTA, cloak: null, pose: { near: 1.5, nearLo: .9, far: -1.3, farLo: -.9, talk: .35 } }, K * .98);
  table(s, x, GROUND, 74, (q, y) => { q.z = .003; spoon(q, -27, y + 4, .9, 90); q.z = 0; });
}
let this_s = null;                                   // the sewer a held item is being drawn with

// ---------------------------------------------------------------- borders

const DROLLS = [
  (s, x, y, c, f) => A.lion(s, x, y, c, .00165, f), (s, x, y, c, f) => A.bird(s, x, y - .012, c, .00175, { flip: f }), (s, x, y, c, f) => A.rabbit(s, x, y - .010, c, .00145, f), (s, x, y, c, f) => A.fish(s, x, y, c, .0019, f),
  (s, x, y, c, f) => A.snail(s, x, y - .034, .00125, { flip: f }), (s, x, y, c, f) => { s.place(x, y, .0011, f); s.job(x, () => spoon(s, -26, -18, .95, 58)); }, (s, x, y, c, f) => { s.place(x, y, .0020, f); s.job(x, () => key(s, -7, -4, .9, 52)); },
  (s, x, y, c, f) => { const g = s.place(x, y, .00125, f), p = g.part(null, 0, 0); s.job(x, () => { s.on(p); pick(FOODS).draw(s); }); g.anim = t => { p.r = .12 * Math.sin(t * .8); }; },
];
function border(s, x0, x1) {
  const step = .205;
  for (const [y0, y1, cA, cB] of [[.028, .136, C.navy, C.rust], [.864, .972, C.rust, C.navy]]) {
    s.fig = null; s.pt = 0; s.job(x0, () => { s.line([[x0, y0], [x1 + .03, y0]], cA, { step: .013 }).line([[x0, y1], [x1 + .03, y1]], cB, { step: .013 }); }, { slow: 1 });
    const n = Math.max(1, Math.round((x1 - x0) / step)), d = (x1 - x0) / n, ym = (y0 + y1) / 2;
    let kind = pick(DROLLS), col = pick([C.teal, C.ochre, C.rust, C.sage, C.blue]);
    for (let i = 0; i < n; i++) {
      const cx = x0 + (i + .5) * d, bx = x0 + i * d, up = i & 1, ca = pick([C.green, C.blue, C.red]), cb = pick([C.ochre, C.rust, C.sage]);
      s.fig = null; s.job(bx, () => { s.pt = 0; s.line([[bx - .02, up ? y1 : y0], [bx + .02, up ? y0 : y1]], ca).line([[bx - .008, up ? y1 : y0], [bx + .032, up ? y0 : y1]], cb); });
      if (!up) { kind = pick(DROLLS); col = pick([C.teal, C.ochre, C.rust, C.sage, C.blue]); }
      kind(s, cx + .006, ym, col, !!up);
      s.fig = null; s.pt = 0; s.job(cx, () => { for (const sx of [-1, 1]) { const lx = cx + .006 + sx * .072, ly = y0 + .018; s.line([[lx, ly - .008], [lx + sx * .006, ly + .010], [lx - sx * .002, ly + .022]], C.green, { w: W * .8 }); s.b.push(lx - sx * .002, ly + .026, lx - sx * .002, ly + .026, .010, .001, cb, .05, 0, KIND.BEAD); } });
    }
  }
}

// ---------------------------------------------------------------- sea

const SEA_COLS = [[132, 40, 34], [150, 50, 38], [112, 32, 34], [170, 74, 50], [132, 40, 34], [92, 30, 38], [150, 50, 38], [172, 80, 56]];
/** One strip of sea from x0 to x1 (absolute); the level at each x is whatever was recorded there. */
function sea(b, ox, x0, x1, level, sugar) {
  // Left to right, not row by row, so that a strip overlaps the one before it like any two stitches do.
  const R = 50, seg = .0235, todo = [];
  for (let r = 0; r < R; r++) { const off = (r * 7 % 5) / 5 * seg + (r * 13 % 7) * .0009, n1 = Math.ceil((x1 - off) / seg); for (let i = Math.ceil((x0 - off) / seg); i < n1; i++) todo.push([i * seg + off, r]); }
  todo.sort((p, q) => p[0] - q[0]);
  for (const [xa, r] of todo) {
    const dep = (r + .5) / R, xb = xa + seg * 1.22, ya = lerp(level(xa), SEABED, dep), yb = lerp(level(xb), SEABED, dep), pitch = (level(xa) - SEABED) / R;
    const flow = r + 3.4 * Math.sin(xa * 2.7 + r * .05) + 1.8 * Math.sin(xa * 7.1 - r * .11), g = sugar(xa), pg = (.012 + .30 * Math.min(1, Math.max(0, (g - 82) / 110))) * (1 - dep * .55);
    let col = r < 1 ? C.navy : r < 3 ? C.cream : r === 3 ? C.navy : SEA_COLS[((flow / 3.1 | 0) % 8 + 8) % 8], mat = 0; if (r > 3 && Math.sin(flow * 1.3 + xa * 11) > .93) col = C.pink;
    if (r > 1 && rnd() < pg) { col = C.gold; mat = 1; }
    const w = Math.max(W, pitch * 1.18) * (r < 4 ? .9 : 1.02);
    b.push(xa - ox, ya, xb - ox, yb, w, .001 + (r % 2) * .0004, tint(col, .9 + rnd() * .2), mat, 0, KIND.SEA, -1, dep * 255);
    if (rnd() < pg * .16) { const yy = ya + (rnd() - .5) * pitch * 2, xx = xa - ox + rnd() * seg; b.push(xx, yy, xx, yy, .0062 + rnd() * .0048, .004, rnd() < .8 ? C.gold : C.white, 1, 0, KIND.SEABEAD, -1, dep * 255); }
  }
}

// ---------------------------------------------------------------- panels

/** Draws a scene into a sewer. Returns {w, letters:[{job, line, i}], cap, en}. */
function compose(id, st) {
  const sc = S[id], s = new A.Sewer(); this_s = s;
  const cap = (typeof sc.cap === 'function' ? sc.cap(st) : sc.cap).map(c => Array.isArray(c) ? { t: c[0], who: c[1] } : { t: c, who: 'all' });
  const two = cap.length > 1, h = two ? .045 : .052, tw = Math.max(...cap.map(c => A.textWidth(c.t, h))), w = Math.max(sc.w, tw + .10), dx = (w - sc.w) / 2;
  sc.art(s, dx, st); const art = s.elems.slice(); s.elems.length = 0;
  // Fish swim in front of the water, so they get a layer of their own.
  const fr = this_s = new A.Sewer(); for (let i = rnd() * 3 | 0; i >= 0; i--) { const f = A.fish(fr, .12 + rnd() * (w - .24), .185 + rnd() * .055, pick([C.teal, C.ochre, C.sky, C.buff, C.sage]), .0016 + rnd() * .0009, rnd() < .5), sw = f.anim, d = rnd() * 9; f.anim = (t, c) => { sw(t, c); f.dy = Loom.sea(c.ox + f.x - .05, c.time) * .6; f.dx = .05 * Math.sin(t * .23 + d); }; }
  const letters = [], cols = pick([[C.navy], [C.navy, C.red, C.green], [C.navy, C.rust], [C.navy, C.blue, C.red]]);
  cap.forEach((c, k) => { const x = (w - A.textWidth(c.t, h)) / 2 * (two ? (k ? 1.2 : .8) : 1), y = two ? (k ? .732 : .795) : .768; const L = []; A.lettering(s, c.t, x, y, h, cols, (job, i) => L.push({ job, i })); letters.push(L); });
  const bs = new A.Sewer(); this_s = bs; border(bs, 0, w);
  return { id, w, cap, en: typeof sc.en === 'function' ? sc.en(st) : sc.en, s, bs, fr, art, letters, quiet: !!sc.quiet };
}

function title() {
  const s = new A.Sewer(); this_s = s; const w = 1.52;
  const big = (t, y, h, cols) => A.lettering(s, t, (w - A.textWidth(t, h)) / 2 - .02, y, h, cols, null, 1.9);
  big('THE TEASPOON', .660, .125, [C.navy, C.red]); big('ACCORDS', .492, .125, [C.green]);
  const f = s.place(0, 0, 1); A.bird(s, .17, .56, C.teal, .0026); A.bird(s, 1.35, .56, C.rust, .0026, { flip: true });
  const st = { level: levelOf(90) }; bobSpoon(s, .80, st, .0032); ship(s, .30, st.level, { crew: 3, half: 62 }, .0021); ship(s, 1.24, st.level, { crew: 3, half: 62, flip: true, stripes: [C.blue, C.buff, C.ochre, C.buff] }, .0021);
  const bs = new A.Sewer(); this_s = bs; border(bs, 0, w); return { id: 'title', w, s, bs, fr: null, cap: [], letters: [], art: s.elems.slice(), en: '' };
}

window.Chronicle = { Body, levelOf, FOODS, RUN, SCENES: S, compose, title, sea, GROUND, SEABED };
})();
