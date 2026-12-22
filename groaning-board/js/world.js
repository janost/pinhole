'use strict';
// A world: the path the table walks, its legs, its supper, its chairs, and the camera's way through it.

const RC = 700, LAP = TAU * RC, SPEED = 16;
const hBig = (x, z) => 22 * Math.sin(x * .0031 + z * .0017 + 1) + 18 * Math.sin(z * .0039 - x * .0012 + 2);
function terrain(x, z) {
  const r = Math.hypot(x, z), m = sstep(130, 520, Math.abs(r - RC));
  const u = x * .012 + z * .007 + 1.4 * Math.sin(z * .0053 + .7), v = z * .013 - x * .005 + 1.2 * Math.sin(x * .0061 + 2);
  const a = .5 + .5 * Math.sin(u), b = .5 + .5 * Math.sin(v), w = Math.max(0, r - 1700) / 450;
  return hBig(x, z) * (1 + 2.2 * m) + (7 * a * a * a + 5 * b * b * b * b) * (1 + 5 * m) + w * w * 90;
}
function pth(s) { const a = s / RC, r = RC + 45 * Math.sin(3 * a) + 20 * Math.sin(5 * a + 1.3); return [Math.cos(a) * r, 0, Math.sin(a) * r]; }

// The courses. Colours are linear light.
const COURSES = [
  { name: 'Bread', sun: [10.5, 6.3, 2.7], sky: [.17, .2, .32], gnd: [.24, .14, .08], fog: [.075, .058, .062], dens: .00074, fogH: 210, A: [.83, .73, .56], B: [.6, .105, .05], gingham: 1, scale: 46, rough: .85, sparkle: .5,
    cloth: [.86, .82, .74], wood: [1, 1, 1], crust: [1, .95, .9], velvet: [.42, .035, .04], candle: [2.81, 1.40, 0.49], jelly: [[.9, .12, .05], [.95, .5, .06]], lift: [.012, .006, .02], grade: [1.02, 1, .97],
    menu: ['braid', 'loaf', 'goose', 'braid', 'ham', 'fruit', 'jelly', 'loaf', 'cheese', 'braid'], small: ['loaf', 'braid', 'grapes', 'lemon', 'bottle', 'cheese', 'decanter', 'blancmange', 'coupe'] },
  { name: 'Soup', sun: [8.6, 6.1, 3.5], sky: [.13, .2, .26], gnd: [.13, .13, .1], fog: [.055, .075, .08], dens: .00095, fogH: 130, A: [.68, .45, .2], B: [.5, .25, .05], gingham: 0, scale: 60, rough: .5, sparkle: 0, wet: 5,
    cloth: [.62, .7, .7], wood: [.8, .82, .9], crust: [.95, .9, .85], velvet: [.03, .16, .17], candle: [2.81, 1.61, 0.62], jelly: [[.1, .5, .45], [.95, .55, .1]], lift: [.0, .012, .02], grade: [.97, 1.01, 1.02],
    menu: ['tureen', 'loaf', 'tureen', 'lobster', 'goose', 'tureen', 'jelly', 'braid', 'fish', 'tureen'], small: ['tureen', 'lemon', 'loaf', 'coupe', 'bottle', 'decanter', 'blancmange', 'grapes'] },
  { name: 'Fish', sun: [4.6, 6.6, 9], sky: [.1, .17, .34], gnd: [.11, .16, .25], fog: [.03, .06, .12], dens: .0008, fogH: 190, A: [.72, .78, .84], B: [.05, .15, .42], gingham: .9, scale: 70, rough: .4, sparkle: 1.4,
    cloth: [.74, .8, .9], wood: [.62, .72, .95], crust: [.8, .85, 1], velvet: [.03, .07, .3], candle: [3.17, 1.61, 0.52], jelly: [[.08, .3, .9], [.2, .8, .7]], lift: [.0, .008, .03], grade: [.98, 1, 1.03],
    menu: ['fish', 'lobster', 'fish', 'jelly', 'lobster', 'fish', 'lobster', 'tureen', 'fish', 'lobster'], small: ['lemon', 'lemon', 'coupe', 'decanter', 'loaf', 'blancmange', 'bottle', 'grapes'] },
  { name: 'Roast', sun: [13, 4.6, 1.2], sky: [.13, .09, .13], gnd: [.24, .07, .03], fog: [.1, .03, .022], dens: .00105, fogH: 170, A: [.2, .07, .035], B: [.5, .15, .05], gingham: .0, scale: 60, rough: .28, sparkle: .3, wet: -7,
    cloth: [.62, .1, .07], wood: [.7, .55, .5], crust: [.85, .7, .6], velvet: [.05, .12, .05], candle: [3.38, 1.40, 0.40], jelly: [[.7, .03, .06], [.8, .3, .03]], lift: [.02, .004, .008], grade: [1.03, .98, .95],
    menu: ['goose', 'ham', 'goose', 'pineapple', 'ham', 'goose', 'fruit', 'ham', 'lobster', 'goose'], small: ['bottle', 'decanter', 'loaf', 'grapes', 'pineapple', 'lemon', 'coupe', 'bottle'] },
  { name: 'Cheese', sun: [7.2, 7.6, 2.6], sky: [.13, .22, .19], gnd: [.17, .19, .07], fog: [.045, .08, .045], dens: .00095, fogH: 180, A: [.85, .68, .24], B: [.7, .5, .12], gingham: 0, scale: 60, rough: .5, sparkle: 0, pits: 1, ulcer: .33,
    cloth: [.72, .74, .55], stain: .5, wood: [.75, .85, .7], mould: .8, crust: [.8, .85, .7], velvet: [.2, .1, .28], candle: [2.81, 1.61, 0.52], jelly: [[.3, .6, .1], [.6, .2, .6]], lift: [.004, .014, .008], grade: [.99, 1.02, .94],
    menu: ['cheese', 'fruit', 'cheese', 'cheese', 'pineapple', 'cheese', 'cheese', 'jelly', 'cheese', 'loaf'], small: ['cheese', 'grapes', 'grapes', 'bottle', 'cheese', 'decanter', 'loaf', 'coupe'] },
  { name: 'Sweet', sun: [8.4, 5, 4.9], sky: [.26, .2, .4], gnd: [.32, .17, .22], fog: [.12, .065, .12], dens: .0008, fogH: 200, A: [.95, .72, .74], B: [.96, .92, .88], gingham: 1, scale: 58, rough: .55, sparkle: 2,
    cloth: [.93, .82, .84], wood: [1.5, 1.1, 1.05], crust: [1.05, .95, .95], velvet: [.62, .16, .28], candle: [2.81, 1.51, 0.73], jelly: [[.95, .16, .32], [.4, .85, .3], [.98, .6, .1], [.55, .2, .85]], lift: [.018, .006, .02], grade: [1.02, .985, 1],
    menu: ['cake', 'jelly', 'croquembouche', 'jelly', 'cake', 'fruit', 'jelly', 'croquembouche', 'cake', 'jelly'], small: ['blancmange', 'jelly', 'blancmange', 'coupe', 'jelly', 'grapes', 'decanter', 'lemon'] },
  { name: 'Bones', sun: [5, 4.8, 4.6], sky: [.12, .13, .17], gnd: [.1, .095, .1], fog: [.045, .046, .056], dens: .0012, fogH: 260, A: [.36, .35, .34], B: [.1, .1, .1], gingham: .55, scale: 46, rough: .95, sparkle: .2, ulcer: .4,
    cloth: [.66, .63, .58], stain: 1, wood: [.45, .45, .48], mould: .35, crust: [.55, .52, .5], velvet: [.09, .085, .09], candle: [2.13, 1.04, 0.40], jelly: [[.3, .3, .32]], lift: [.006, .006, .01], grade: [1, .99, .97],
    menu: ['bones', 'bones', 'tureen', 'bones', 'cheese', 'bones', 'bones', 'jelly', 'bones', 'bones'], small: ['bones', 'bottle', 'bottle', 'coupe', 'decanter', 'bones'], sparse: 1 },
];

// what a thing on the table is like to touch: [2D radius, wobble, mass, voice]
const FEEL = { plate: [4.3, 0, .6, 'china'], charger: [9, 0, 2, 'silver'], goblet: [1.6, 0, .4, 'glass'], coupe: [2, 0, .4, 'glass'], decanter: [2.9, 0, .9, 'glass'], bottle: [1.8, 0, .8, 'glass'], candelabrum: [5.6, 0, 2, 'silver'], candlestick: [2.3, 0, .8, 'silver'], goose: [8.4, 0, 2.4, 'thud'], ham: [7.6, 0, 2.2, 'thud'], fish: [8.4, 0, 1.8, 'thud'], lobster: [9, 0, 1.6, 'china'], jelly: [5, 1, 1, 'jelly'], blancmange: [3.6, 1, .8, 'jelly'], cake: [6.2, .25, 2, 'thud'], croquembouche: [6.2, .3, 1.8, 'thud'], fruit: [6.4, .12, 2, 'thud'], grapes: [3.4, 0, .6, 'thud'], braid: [6, 0, 1.2, 'thud'], loaf: [5.4, 0, 1, 'thud'], cheese: [5.8, 0, 1.6, 'thud'], tureen: [7.4, 0, 2, 'china'], lemon: [3, 0, .4, 'thud'], pineapple: [2.8, 0, 1, 'thud'], fork: [1, 0, .15, 'silver'], knife: [1, 0, .15, 'silver'], spoon: [1, 0, .15, 'silver'], bones: [7, 0, .5, 'china'], napkin: [2.4, 0, .1, 'thud'], steno: [7, 0, 2, 'thud'], pie: [11.6, 0, 6, 'thud'] };
const PIE_X = -88, PIE_Y = .75, SUN_LOCAL = [-3400, 3450, -400];
const HOLE = (() => { const p = PIE.pitch / 2, c = Math.cos(PIE.rot), s = Math.sin(PIE.rot), x = p * c - p * s, z = p * s + p * c; return [x, dome(Math.hypot(x, z)) - .02, z]; })();
const pieFrameLocal = F.at(PIE_X, PIE_Y, 0);

class World {
  constructor(n) {
    this.n = n; const k = ((n % 7) + 7) % 7, cyc = Math.floor(n / 7), r = this.r = rng(n * 7919 + 31337);
    this.cycle = cyc; this.c = COURSES[k]; this.k = k;
    this.ulcer = clamp((this.c.ulcer || 0) + Math.max(0, cyc) * .16, 0, .52); this.stain = clamp((this.c.stain || 0) + cyc * .3, 0, 1); this.mould = clamp((this.c.mould || 0) + cyc * .2, 0, 1);
    this.pairs = [7, 6, 8, 5, 7, 9, 4][k]; this.legL = [97, 104, 96, 88, 94, 100, 118][k]; this.P = [3.3, 3.8, 3.1, 3, 3.5, 2.9, 4.6][k]; this.wave = [1.2, 1.1, 1.3, 1.5, 1.4, 1.6, 1.9][k];
    this.s0 = 0; this.kick = 0; this.kickV = 0; this.roll = 0; this.rollV = 0; this.groan = 0; this.mouth = 0; this.fidget = 0; this.sway = [0, 0]; this.swayV = [0, 0];
    this.items = []; this.lights = []; this.events = []; this.lay(r); this.legs = []; this.herd(r);
    const HL = TAB.HL - 15;
    for (let i = 0; i < this.pairs; i++) for (const s of [-1, 1]) this.legs.push({ x: mix(-HL, HL, i / (this.pairs - 1)), s, ph: -i * (this.pairs > 5 ? .19 : .27) + (s > 0 ? .5 : 0) + 20, last: null, tw: r() * 9, stamp: 0 });
    this.seedC = fract(n * .317 + .13); const ord = Object.keys(FEEL); this.sorted = this.items.slice().sort((a, b) => ord.indexOf(a.mesh) - ord.indexOf(b.mesh)); this.puffs = [];
    this.birds = Array.from({ length: k === 6 ? 7 : 34 }, () => ({ a: r() * TAU, r: r.range(.8, 1.25), h: r.range(22, 95), v: r.range(.17, .24), p: r() * TAU, s: r.range(.8, 1.25) }));
  }
  add(mesh, x, z, o = {}) {
    const f = FEEL[mesh] || FEEL.plate, it = { mesh, x, z, y: .2, ry: 0, s: 1, tint: [1, 1, 1], rad: f[0], wob: f[1], mass: f[2], voice: f[3], h: 0, vh: 0, tx: 0, tz: 0, vx: 0, vz: 0, lx: 0, lz: 0, ux: 0, uz: 0, sq: 0, vs: 0, seed: this.r() * 9, on: 1, ...o };
    it.rad *= it.s; this.items.push(it); return it;
  }
  lay(r) {
    const { HW } = TAB, c = this.c, busy = [], free = (x, z, q) => busy.every(b => Math.hypot((x - b[0]) / (b[3] || 1), z - b[1]) > b[2] + q);
    const put = (m, x, z, o = {}) => { const it = this.add(m, x, z, o); busy.push([x, z, it.rad]); return it; };
    busy.push([PIE_X, 0, 12]); put('steno', -138, 0, { ry: Math.PI, on: 1 });
    for (const [x, z] of [[-105, -2], [-24, 0], [26, 0], [76, 0], [122, 0]]) { put('candelabrum', x, z, { ry: r() * TAU }); this.lights.push({ x, z, y: 15.6, i: 1, p: r() * 9 }); }
    const slots = [-68, -53, -39, -8, 10, 43, 59, 93, 108, 138]; // the camera weaves between these and the candelabra
    c.menu.forEach((m, i) => {
      if (c.sparse && r() < .2) return; const x = slots[i], z = r.range(-1, 1) + [0, 0, 3, 4.5, -4, -5, 5, 5, -5, 0][i], long = ['goose', 'ham', 'fish', 'lobster', 'bones', 'braid'].includes(m);
      if (i === 9) m = c.sparse ? 'bones' : 'fruit'; // rides on its brow
      const ry = long ? r.sign() * r.range(1.2, 1.75) + (r() < .5 ? Math.PI : 0) : r() * TAU;
      if (long && m !== 'braid') put('charger', x, z, { ry }); 
      put(m, x, z, { ry, y: long && m !== 'braid' ? .75 : .2, tint: m === 'jelly' ? r.pick(c.jelly) : [1, 1, 1] });
    });
    for (const s of [-1, 1]) for (let i = 0; i < 19; i++) { // places laid
      if (c.sparse && r() < .45) continue;
      const x = -134 + i * 14.9, z = s * 22.4, ry = s > 0 ? Math.PI / 2 : -Math.PI / 2; busy.push([x, z, 6]);
      this.add('plate', x, z, { ry: r() * TAU }); this.add('fork', x - 5.7 * s, z, { ry: ry + r.range(-.06, .06) }); this.add('knife', x + 5.5 * s, z, { ry: ry + r.range(-.06, .06) }); this.add('spoon', x + 7 * s, z, { ry: ry + r.range(-.08, .08) });
      if (r() < (c.sparse ? .2 : .75)) this.add('napkin', x, z, { ry: ry + r.range(-.3, .3), y: .95, s: .78, wing: 1 });
      put('goblet', x + 3.6 * s, s * 15.9, { ry: r() * TAU, s: r.range(.95, 1.12) });
    }
    for (let i = 0; i < 5; i++) for (let t = 0; t < 30; t++) { const x = [-122, -49, 1, 50, 99][i] + r.range(-4, 4), z = r.sign() * r.range(10, 13.5); if (free(x, z, 2.4)) { put('candlestick', x, z); this.lights.push({ x, z, y: 12.2, i: .42, p: r() * 9 }); break; } }
    for (let t = 0; t < (c.sparse ? 240 : 1100); t++) { const m = r.pick(c.small), x = r.range(-140, 143), z = r.range(-15.5, 15.5), s = r.range(.72, .95) * (m === 'tureen' || m === 'cheese' ? .72 : 1); if (free(x, z, FEEL[m][0] * s + .25)) put(m, x, z, { ry: r() * TAU, s, tint: m === 'jelly' || m === 'blancmange' ? r.pick(c.jelly) : [1, 1, 1] }); }
    this.pie = this.add('pie', PIE_X, 0, { y: PIE_Y });
    while (this.lights.length < 10) this.lights.push({ x: 0, z: 0, y: 0, i: 0, p: 0 });
  }
  herd(r) {
    this.chairs = []; const kinds = ['chair', 'chair', 'stool', 'chair', 'armchair', 'chair', 'stool', 'chair', 'chair', 'stool', 'chair', 'chair'];
    kinds.forEach((kind, i) => {
      if (this.c.sparse && i % 3) return;
      const s = kind === 'armchair' ? 1.2 : kind === 'stool' ? r.range(.62, .9) : r.range(.72, 1.05), side = i % 2 ? 1 : -1;
      this.chairs.push({ kind, s, side, ox: mix(-175, 100, i / 11) + r.range(-14, 14), oz: side * (kind === 'stool' ? r.range(64, 82) : side > 0 ? r.range(70, 98) : r.range(74, 128)), H: { chair: 43, stool: 21, armchair: 36 }[kind] * s, P: { chair: 1.25, stool: .74, armchair: 2.1 }[kind] * (.75 + .3 * s), w: [r() * 9, r() * 9, r() * 9],
        ph: kind === 'stool' ? [0, .12, .5, .62] : kind === 'armchair' ? [0, .5, .75, .25] : [0, .5, .5, 0], st: { chair: .5, stool: .36, armchair: .68 }[kind], fx: { chair: 8.6, stool: 7.6, armchair: 10.5 }[kind] * s, fz: { chair: 8.4, stool: 5.2, armchair: 10.8 }[kind] * s, hop: 0, vh: 0, tilt: 0, vt: 0, last: [], tint: [r.range(.75, 1.25), r.range(.75, 1.25), r.range(.75, 1.25)] });
    });
  }
  s(t) { return this.s0 + SPEED * t; }
  heave(x) { const g = this.gait; return this.kick + this.wave * (Math.sin(x * .034 - g * 2 * TAU) + .5 * Math.sin(x * .011 + g * TAU)); }
  // how much light from above lands on the middle of the table when it has walked to s
  static lit(s) {
    const a = pth(s), y = 80, L = V.norm(V.sub(SUN_LOCAL, [a[0], y, a[2]])), k = 720 / 2200 ** 2, A = k * (L[0] ** 2 + L[2] ** 2), B = L[1] + 2 * k * (a[0] * L[0] + a[2] * L[2]), C = y - 1560 + k * (a[0] ** 2 + a[2] ** 2), t = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
    const x = a[0] + L[0] * t, z = a[2] + L[2] * t, c = Math.cos(PIE.rot), n = Math.sin(PIE.rot), P = PIE.pitch * PIE.S, H = PIE.half * PIE.S, d = q => sstep(H - 60, H + 60, Math.abs(fract(q / P + .5) - .5) * P); return d(x * c + z * n) * d(-x * n + z * c);
  }
  frame(x) { // same as the vertex shader
    const s = this.sn + x, a = pth(s), b = pth(s + 2); a[1] = this.legL + hBig(a[0], a[2]) + this.heave(x); b[1] = this.legL + hBig(b[0], b[2]) + this.heave(x + 2);
    const X = V.norm(V.sub(b, a)), ro = this.roll + .014 * this.wave * Math.sin(this.gait * TAU - x * .02), sd = V.norm([-X[2], 0, X[0]]), up = V.cross(sd, X), c = Math.cos(ro), n = Math.sin(ro);
    return F.make(a, X, V.add(V.mul(up, c), V.mul(sd, n)), V.sub(V.mul(sd, c), V.mul(up, n)));
  }
  onTable(p) { const f = this.frame(p[0]); return V.add(f.o, V.add(V.mul(f.y, p[1]), V.mul(f.z, p[2]))); }
  chairAt(c, t) {
    const s = this.s(t) + c.ox + 24 * Math.sin(t * .21 + c.w[0]) + 10 * Math.sin(t * .53 + c.w[1]), a = pth(s), b = pth(s + 1), T = V.norm(V.sub(b, a)), z = c.oz + c.side * (11 * Math.sin(t * .17 + c.w[2]) + 6 * Math.sin(t * .43 + c.w[0]));
    return [a[0] - T[2] * z, a[2] + T[0] * z];
  }
  chairGround(c, t) { const p = this.chairAt(c, t), q = this.chairAt(c, t + .15), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return { p, h: [(q[0] - p[0]) / l, (q[1] - p[1]) / l] }; }
  // a foot planted once per cycle, in world space, computed from time alone
  step(t, P, ph, st, lift, at) {
    const c = t / P + ph, n = Math.floor(c), p = c - n, mid = k => (k - ph) * P + st * P / 2, a = at(mid(n)); let x = a[0], z = a[1], q = 0, y;
    if (p > st) { q = (p - st) / (1 - st); const b = at(mid(n + 1)), e = q * q * (3 - 2 * q); y = mix(terrain(x, z), terrain(b[0], b[1]), e) + lift * Math.pow(Math.sin(Math.PI * q), .8); x = mix(x, b[0], e); z = mix(z, b[1], e); } else y = terrain(x, z);
    return { x, y, z, q, n };
  }
  update(t, dt) {
    this.t = t; this.sn = ((this.s(t) % LAP) + LAP) % LAP; this.gait = t / this.P; this.events.length = 0;
    const spring = (o, p, v, k, c, f = 0) => { o[v] += (-k * o[p] - c * o[v] + f) * dt; o[p] += o[v] * dt; };
    spring(this, 'kick', 'kickV', 26, 3.2); spring(this, 'roll', 'rollV', 30, 2.6); this.groan *= Math.exp(-dt * .9); this.mouth += (clamp(this.groan * 1.15) - this.mouth) * Math.min(1, dt * 5); this.fidget *= Math.exp(-dt * .7);
    // legs
    const jolt = [];
    for (const L of this.legs) {
      const at = tt => { const a = pth(this.s(tt) + L.x), b = pth(this.s(tt) + L.x + 1), T = V.norm(V.sub(b, a)), z = L.s * (TAB.HW + 9); return [a[0] - T[2] * z, a[2] + T[0] * z]; };
      const f = this.step(t, this.P, L.ph, .64, 15, at); if (L.last !== null && f.n !== L.last && dt > 0) { this.events.push({ kind: 'foot', p: [f.x, f.y, f.z], x: L.x, big: 1 }); jolt.push(L); } L.last = f.n;
      const fr = this.frame(L.x), hip = V.add(fr.o, V.add(V.mul(fr.y, -8.5), V.mul(fr.z, L.s * (TAB.HW - 3.4)))), jit = this.fidget * 1.6, tw = Math.sin(t * 23 + L.tw * 7) * jit;
      const pitch = -.55 * Math.sin(Math.PI * f.q), c = Math.cos(pitch), n = Math.sin(pitch), h = V.norm([fr.x[0], 0, fr.x[2]]), lat = V.mul([-h[2], 0, h[0]], L.s);
      if (this.fidget > .1 && f.q === 0) f.y += Math.max(0, Math.sin(t * 19 + L.tw * 5)) * this.fidget * 2.4;
      const x = V.add(V.mul(h, c), [0, n, 0]), y = V.add(V.mul(h, -n), [0, c, 0]); L.foot = F.make([f.x, f.y - .1, f.z], x, y, V.cross(x, y), 1);
      const ank = V.mad(L.foot.o, y, 9.4), H = hip[1] - ank[1], len = V.len(V.sub(hip, ank)), out = V.norm(V.add(lat, V.mul(h, .25))), K = 17 + clamp(this.legL - 12 - len, -10, 30) * .9 + tw;
      L.g = [hip, V.add(V.mad(hip, out, K), [0, -H * .27, 0]), V.add(V.mad(ank, out, -7 - K * .1), [0, H * .34, 0]), ank, out];
    }
    // the supper reacts
    const drift = Math.sin(this.gait * TAU * 2) * 3.4, side = Math.sin(this.gait * TAU) * 3;
    for (const it of this.items) {
      for (const L of jolt) { const d = Math.abs(L.x - it.x); if (d < 34) { const k = (1 - d / 34) * (.6 + .8 * Math.random()); it.vx += (Math.random() - .5) * .9 * k / it.mass; it.vz += (Math.random() - .5) * .9 * k / it.mass; it.ux += (Math.random() - .5) * 2 * k; it.uz += L.s * 1.6 * k; it.vs -= 1.2 * k; if (it.mass < .5) it.vh += 2.2 * k * Math.random(); } }
      if (it.h > 0 || it.vh > 0) { it.vh -= 70 * dt; it.h += it.vh * dt; if (it.h < 0) { if (it.vh < -6) this.events.push({ kind: 'land', it, v: -it.vh }); it.h = 0; it.vh = it.vh < -5 ? -it.vh * .32 : 0; } }
      spring(it, 'tx', 'vx', 190, 7); spring(it, 'tz', 'vz', 190, 7);
      if (it.wob) { spring(it, 'lx', 'ux', 88, 1.9, drift * 3); spring(it, 'lz', 'uz', 88, 1.9, side * 3); spring(it, 'sq', 'vs', 150, 3); it.sq = clamp(it.sq, -.3, .3); }
    }
    // chairs
    for (const c of this.chairs) {
      const g = this.chairGround(c, t), h = [g.h[0], 0, g.h[1]], b = [-h[2], 0, h[0]]; c.vh -= 150 * dt; c.hop += c.vh * dt; if (c.hop < 0) { if (c.vh < -20) this.events.push({ kind: 'chair', c, p: c.body ? c.body.o : [0, 0, 0], v: -c.vh }); c.hop = 0; c.vh = 0; } spring(c, 'tilt', 'vt', 60, 5);
      const feet = [0, 1, 2, 3].map(i => {
        const fx = i < 2 ? c.fx : -c.fx, fz = i & 1 ? c.fz : -c.fz, at = tt => { const q = this.chairGround(c, tt); return [q.p[0] + q.h[0] * fx * 1.05 - q.h[1] * fz * 1.12, q.p[1] + q.h[1] * fx * 1.05 + q.h[0] * fz * 1.12]; };
        const f = this.step(t, c.P, c.ph[i], c.st, c.H * .26, at); if (c.last[i] !== undefined && f.n !== c.last[i] && dt > 0) this.events.push({ kind: 'foot', p: [f.x, f.y, f.z], big: 0, c }); c.last[i] = f.n; f.y += c.hop; return { f, fx, fz };
      });
      const cyc = t / c.P, gy = (feet[0].f.y + feet[1].f.y + feet[2].f.y + feet[3].f.y) / 4 - c.hop, G = mix(gy, terrain(g.p[0], g.p[1]) + 3, .6), bounce = c.H * (c.kind === 'armchair' ? .03 : .085) * Math.abs(Math.sin(cyc * TAU));
      const pt = (c.kind === 'stool' ? .2 : c.kind === 'armchair' ? .03 : .06) * Math.sin(cyc * TAU * (c.kind === 'stool' ? 1 : 2) + .8) + c.tilt, ro = .045 * Math.sin(cyc * TAU);
      const x = V.norm(V.add(h, [0, pt, 0])), z = V.norm(V.add(b, [0, ro, 0])), y = V.norm(V.cross(z, x)); c.body = F.make([g.p[0], G + c.H + bounce + c.hop, g.p[1]], x, y, V.cross(x, y), c.s);
      const fs = .42 * c.s * (c.kind === 'armchair' ? 1.3 : 1);
      c.g = feet.map(({ f, fx, fz }) => {
        const pi = -.7 * Math.sin(Math.PI * f.q), X = V.norm([h[0], Math.sin(pi), h[2]]), Y = V.cross(b, X), ft = F.make([f.x, f.y, f.z], X, Y, V.cross(X, Y), fs), hip = F.pt(c.body, [fx / c.s * .92, c.kind === 'armchair' ? -6 : -2.4, fz / c.s * .92]), ank = V.mad(ft.o, Y, 9.4 * fs);
        const H = hip[1] - ank[1], out = V.norm(V.add(V.mul(b, Math.sign(fz)), V.mul(h, Math.sign(fx) * .8))), len = V.len(V.sub(hip, ank)), K = c.H * .17 + clamp(c.H * .86 - len, -2, 14) * .8;
        return { foot: ft, g: [hip, V.add(V.mad(hip, out, K), [0, -H * .28, 0]), V.add(V.mad(ank, out, -K * .35), [0, H * .35, 0]), ank, out], r: fs };
      });
    }
    this.birdF = this.birds.map(b => { const at = q => { const a = b.a + q * b.v; return this.onTable([Math.cos(a) * 185 * b.r + 12 * Math.sin(q * .7 + b.p), b.h + 9 * Math.sin(q * .5 + b.p) + 16 * Math.sin(a * 2 + 1), Math.sin(a) * 92 * b.r + 10 * Math.sin(q * .9 + b.p * 2)]); }, p = at(t), q = at(t + .1), x = V.norm(V.sub(q, p)), z = V.norm(V.cross(x, [0, 1, 0])), y = V.cross(z, x), ro = .35 * Math.sin(t * .6 + b.p) - .3; return { f: F.make(p, x, V.norm(V.mad(y, z, ro)), V.norm(V.mad(z, y, -ro)), b.s), amp: .55 + .35 * Math.sin(t * .8 + b.p), p: b.p }; });
    this.pieF = F.mul(this.frame(PIE_X), F.at(0, PIE_Y + this.pie.h, 0)); // rigid, and exactly the frame the next world hangs in
    // the light above swings with the parent's walk
    this.sway[0] = 90 * Math.sin(t * .83) + 50 * Math.sin(t * 1.9 + 1); this.sway[1] = 80 * Math.sin(t * .71 + 2);
  }
  itemFrame(it, base) { const b = base || this.frame(it.x); return F.mul(b, F.mul(F.at(0, it.y + it.h, it.z), F.euler([0, 0, 0], it.tx, it.ry, it.tz, it.s))); }
  // everything jumps, nearest most
  strike(x, z, k) { for (const it of this.items) { const d = Math.hypot(it.x - x, it.z - z), q = k * Math.exp(-d / 26); if (q < .02 || it.mesh === 'pie') continue; it.vh += q * 17 / Math.sqrt(it.mass) * (.6 + .6 * Math.random()); it.vx += (Math.random() - .5) * q * 9; it.vz += (Math.random() - .5) * q * 9; it.ux += (it.x - x) / (d + 1) * q * 9; it.uz += (it.z - z) / (d + 1) * q * 9; it.vs -= q * 3; } }
  flinch(k) { this.kickV -= 26 * k; this.rollV += (Math.random() - .5) * .5 * k; this.groan = Math.max(this.groan, Math.min(1, .6 + k * .5)); this.fidget = Math.min(1, this.fidget + k * .7); }
  scatter(k, from) { for (const c of this.chairs) { const d = from && c.body ? V.len(V.sub(c.body.o, from)) : 60, q = k * Math.exp(-d / 160); if (q > .05 && c.hop < 3) { c.vh = Math.max(c.vh, 95 * q * (.7 + .5 * Math.random()) / Math.sqrt(c.s)); c.vt += (Math.random() - .3) * 3 * q; } } }
}

// ---- the camera's way through a course, in seconds. Frame 't' is table space, 'h' is over the hole of the next pie, 'd' is under the hole just fallen through.
const LEG = 74, AP = (() => { const a = V.norm([.6, .82, .05]); return d => V.mul(a, d); })();
const KEYS = [
  { t: 0, f: 'd', p: [0, 0, 0], q: ['t', 0, -40, 0], fov: 62, dof: 0 },
  { t: 4, f: 't', p: [-330, 690, 640], q: ['t', 0, -40, 0], fov: 60, dof: 0 },
  { t: 9.5, f: 't', p: [-330, 130, 430], q: ['t', 14, -26, 0], fov: 50, dof: 0 },
  { t: 16, f: 't', p: [-170, -30, 205], q: ['t', 60, -28, 0], fov: 50, dof: 0 },
  { t: 22.5, f: 't', p: [18, -70, 146], q: ['t', 110, -34, 6], fov: 58, dof: 0 },
  { t: 29, f: 't', p: [196, -74, 112], q: ['t', 128, -30, 0], fov: 60, dof: 0 },
  { t: 34.5, f: 't', p: [262, -36, 18], q: ['t', 150, -12, 0], fov: 50, dof: .15 },
  { t: 38.5, f: 't', p: [206, 2, -13], q: ['t', 140, -4, 0], fov: 50, dof: .5 },
  { t: 42.5, f: 't', p: [166, 23, -13], q: ['t', 112, 4, 0], fov: 52, dof: .8 },
  { t: 47, f: 't', p: [122, 15, 11], q: ['t', 82, 5, -3], fov: 50, dof: 1 },
  { t: 52.5, f: 't', p: [76, 12.5, -11.5], q: ['t', 36, 5, 2], fov: 50, dof: 1 },
  { t: 58, f: 't', p: [26, 13.5, 11.5], q: ['t', -16, 5, -2], fov: 50, dof: 1 },
  { t: 63.5, f: 't', p: [-24, 17, -10], q: ['t', -72, 5, 0], fov: 50, dof: 1 },
  { t: 69, f: 'h', p: AP(26), q: ['h', 0, -1, 0], fov: 50, dof: 1 },
  { t: 71, f: 'h', p: AP(9.3), q: ['c', 0, 0, 0], fov: 54, dof: .8 },
  { t: 72, f: 'h', p: AP(4.96), q: ['c', 0, 0, 0], fov: 57, dof: .5 },
  { t: 73, f: 'h', p: AP(2.02), q: ['c', 0, 0, 0], fov: 60, dof: .2 },
];
