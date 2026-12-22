'use strict';
// The evening: who is in the room, what they are doing on which beat, and where we are watching from.
const PARTS = {}; const ORDER = [['slide', 32], ['ball', 128], ['guest', 64], ['fever', 128], ['match', 80], ['home', 32], ['wait', 48], ['dance', 96], ['after', 26]];
{ let t = 0; for (const [k, n] of ORDER) { PARTS[k] = { at: t, n, end: t + n }; t += n; } PARTS.total = t; }

const NDANCE = 64, HER = 64, CLONE0 = 65, CLONES = 32;
// Icosahedron: twelve corners, twenty faces, and where each face lies when he is unfolded on the floor.
const ICO = (() => {
  const p = (1 + Math.sqrt(5)) / 2, v = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]].map(V.norm);
  const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const faces = f.map(q => { const c = [0, 1, 2].map(i => (v[q[0]][i] + v[q[1]][i] + v[q[2]][i]) / 3), n = V.norm(c), y = V.norm(V.sub(v[q[0]], c)), x = V.cross(y, n); return { c, n, x }; });
  const net = []; for (let i = 0; i < 5; i++) net.push([i, 0, 0], [i, 0, 1], [i, 1, 0], [i, -1, 1]);
  return { v, faces, net };
})();
const TILE = 1.6;
const tileXY = (i, j, d) => { const u = i + (d ? 2 / 3 : 1 / 3), w = j + (d ? 2 / 3 : 1 / 3); return [(u + w * .5) * TILE, w * TILE * .8660254]; };
const LAY = [[-7, 3], [5, -6], [-3, -7], [4, 4]];     // where earlier guests are already part of the floor
const LAYC = ['#5a1220', '#1d2c55', '#6b4a12', '#23402a'].map(hex);

const Ball = { d: [], her: null, guests: [], puffs: [], heat: 0, place: [], fig: 'ronde', figOff: 0, tiles: new Uint8Array(128 * 64 * 4), tilesDirty: true, fx: {}, seed: 1, run: 0 };

Ball.setTile = function (i, j, d, col, a) { const x = ((i + 32) * 2 + d), y = j + 32; if (x < 0 || y < 0 || x > 127 || y > 63) return; const k = (y * 128 + x) * 4; for (let c = 0; c < 3; c++) this.tiles[k + c] = Math.round(Math.sqrt(col[c]) * 255); this.tiles[k + 3] = Math.round(a * 255); this.tilesDirty = true; };

Ball.reset = function () {
  const r = this.r = rng(1789 + this.run * 31);
  for (let s = 0; s < MAXG; s++) clearGown(s);
  this.d = []; this.guests = []; this.puffs = []; this.heat = 0; this.bodies = [];
  for (let i = 0; i < NDANCE; i++) this.d.push(makeDancer(i, r, { hoopA: .80 + r() * .13, hoopB: .72 + r() * .12 }));
  this.her = makeDancer(HER, r, { silk: TAN, wig: 'round', feather: 0, pat: 3, hoopA: .78, hoopB: .73, len: 1.18, train: .05, waist: 1.05, h: 1, flare: .66, stain: 1.5, x: WALL.x, y: WALL.y, tx: WALL.x, ty: WALL.y, th: 2.6, hd: 2.6, her: true });
  this.d.push(this.her);
  this.order = this.d.filter(d => !d.her); this.order.forEach((d, i) => d.place = i);
  if (!this.run) { this.tiles.fill(0); LAY.forEach(([x, y], k) => ICO.net.forEach(([i, j, d]) => this.setTile(x + i, y + j, d, LAYC[k], .82))); }
  this.setFigure('ronde', 0, true);
};
Ball.live = function () { return this.d.filter(d => d.on && !d.her && !d.clone && !d.gone); };

// Give everyone a place in a new figure, nearest first, so paths cross as little as possible.
Ball.setFigure = function (name, at, snap) {
  const L = this.live(), n = L.length, o = {}, T = []; this.fig = name; this.figAt = at;
  for (let i = 0; i < n; i++) { o.l = o.r = null; Figures[name](i, n, 0, o); T.push([o.x, o.y]); }
  if (snap) L.forEach((d, i) => { d.place = i; d.x = d.px = T[i][0]; d.y = d.py = T[i][1]; Figures[name](i, n, 0, o); d.hd = d.phd = d.th = o.th; d.fresh = 2; d.vx = d.vy = 0; });
  else {
    const free = new Set(L), pairs = [];
    T.forEach((t, i) => L.forEach(d => pairs.push([(d.x - t[0]) ** 2 + (d.y - t[1]) ** 2, i, d])));
    pairs.sort((a, b) => a[0] - b[0]); const got = new Array(n);
    for (const [, i, d] of pairs) if (!got[i] && free.has(d)) { got[i] = d; d.place = i; free.delete(d); }
  }
  this.n = n; this.byPlace = []; for (const d of L) this.byPlace[d.place] = d; this.settle = 0;
};

// ---- the guest
Ball.addGuest = function (x, y, o = {}) {
  const g = Object.assign({ x, y, vx: 0, vy: 0, tx: x, ty: y, face: 0, rot: this.r() * 9, size: 0, want: 1, plates: ICO.faces.map(() => ({ on: true, t: 0 })), man: 1, walk: 0, z: 1.42, seed: this.r(), hold: null, bow: 0 }, o);
  this.guests.push(g); return g;
};
// one face lets go and flies to a place on the floor (net tile) or into somebody's hand
Ball.peel = function (g, k, to) { const p = g.plates[k]; if (!p || !p.on) return; p.on = false; const from = platePose(g, k); this.dings = 1; to.net ? this.falling.push({ net: to.net, t: 0, from }) : this.held.push({ d: to.hand, t: 0, from }); };
function platePose(g, k) {
  const F = ICO.faces[k], ca = Math.cos(g.rot), sa = Math.sin(g.rot), cb = Math.cos(g.rot * .37 + g.seed * 6), sb = Math.sin(g.rot * .37 + g.seed * 6), R = .60 * g.size;
  const q = v => { const x = v[0] * ca - v[1] * sa, y = v[0] * sa + v[1] * ca, z = v[2]; return [x, y * cb - z * sb, y * sb + z * cb]; };
  const n = q(F.n), x = q(F.x); return { p: [g.x + n[0] * .7947 * R, g.y + n[1] * .7947 * R, g.z + n[2] * .7947 * R], n, x, r: .607 * R };
}

// ---- the gown empties and he comes out as several
Ball.burst = function (d, count, now) {
  d.gone = true; d.collapse = .0001; const out = [];
  for (let i = 0; i < count; i++) { const a = i / count * TAU + d.seed * 6, g = this.addGuest(d.x + Math.cos(a) * .2, d.y + Math.sin(a) * .2); g.tx = d.x + Math.cos(a) * 2.3; g.ty = d.y + Math.sin(a) * 2.3; out.push(g); }
  this.gossip(d.x, d.y, 1.2); const L = this.live(); this.n = L.length; return out;
};
Ball.gossip = function (x, y, q = 1) { this.puffs.push({ x, y, t: 0, q, life: 5.5 }); if (this.puffs.length > 24) this.puffs.shift(); };

// ---- she sends for herself
Ball.divide = function (now) {
  this.her.solo = false; this.her.face = null; const tan = this.d.filter(d => (d.her || d.clone) && d.on), have = tan.length, k0 = have - 1;
  tan.forEach((d, i) => { const slot = CLONE0 + k0 + i; if (slot >= CLONE0 + CLONES || slot >= MAXG) return; const c = Object.assign({}, d, { slot, her: false, clone: true, solo: false, face: null, slow: false, o: null, fresh: 2, copy: d.slot, seed: d.seed, idx: have + i, ll: null, lr: null }); c.seed2 = this.r(); this.d.push(c); });
};
const cloneSpot = i => { const R = 1.62 * Math.sqrt(i + .35), a = i * GOLD + .4; return [HOME.x + Math.cos(a) * R * 1.12, HOME.y + Math.sin(a) * R * .96]; };

// ---- cues. Each part has an entry state, so any part can be started cold, and a list of beats.
const say = (t, s) => ({ t, say: s });
const SCENES = {
  slide: { enter() {}, cues: [say(1, 'Blood, one drop. Yours.'), say(13, 'Nothing much is going on.'), [27, B => { B.lamp = true; }]] },
  ball: { enter(B) { B.lamp = true; }, cues: [
    say(1.5, 'Nothing much is going on, by candlelight.'), say(13, 'The candle is yours to move.'),
    [16, B => B.setFigure('ronde', 16)], [32, B => B.setFigure('mills', 32)], [64, B => B.setFigure('longways', 64)], say(66, 'The one in tan does not dance.'), say(75, 'She was cut to fit one guest, and nobody can say if he is coming.'), say(87, 'Most like her never find out.'), [96, B => B.setFigure('allemande', 96)], [122, B => B.twirl(2)]] },
  guest: { enter(B) { B.lamp = true; if (B.fig !== 'allemande') B.setFigure('allemande', -32, true); }, cues: [
    [0, B => { B.setFigure('court', 0); B.g0 = B.addGuest(river(-13.5), -13.5, { walkIn: true, size: 1, want: 1 }); }], say(2, 'Then somebody lets in a stranger.'), say(11, 'He has twenty faces and is not on the list.'),
    [15, B => { B.first = B.pick(HOME.x - 1, HOME.y + 1, .35); B.first.solo = true; B.first.sx = HOME.x + .82; B.first.sy = HOME.y; B.g0.tx = HOME.x - .82; B.g0.ty = HOME.y; }], [18, B => { B.pairUp(B.g0, B.first, 18, HOME); }], say(19, 'He asks for a dance.'),
    [27, B => { B.enterHer(B.g0, B.first); }], [32, B => { B.killGuest(B.g0); B.wave = B.burst(B.first, 4); B.g0 = B.wave[0]; }], say(32.5, 'One dance, and there are more of him.'),
    [36, B => { B.pairs = B.wave.slice(1).map(g => { const d = B.pick(g.x, g.y); d.solo = true; d.sx = g.x + Math.cos(d.seed * 6) * 1.0; d.sy = g.y + Math.sin(d.seed * 6) * 1.0; return [g, d]; }); }],
    [39, B => B.pairs.forEach(([g, d]) => B.pairUp(g, d, 39))], [46, B => B.pairs.forEach(([g, d]) => B.enterHer(g, d))],
    [50, B => { B.pairs.forEach(([g, d], i) => { B.killGuest(g); B.burst(d, 3); }); }], [52, B => B.scatter = true], say(54, 'It gets about.')] },
  fever: { enter(B) { B.lamp = true; if (B.guests.length < 5) { B.seedGuests(10); } B.scatter = true; }, cues: [
    [0, B => B.setFigure('mills', 0)], say(2, 'So does word of it.'), say(9, 'Press and hold to spread the gossip.'), [32, B => B.setFigure('chain', 32)], say(37, 'Everyone who hears it dances faster.'), say(49, 'This is called a fever.'), [64, B => B.setFigure('vortex', 64)], say(92, 'You go to bed early.')] },
  match: { enter(B) { B.lamp = true; if (B.guests.length < 5) B.seedGuests(10); if (B.fig !== 'vortex') B.setFigure('vortex', -64, true); B.scatter = true; }, cues: [
    [0, B => { B.freeze = true; B.aside = true; B.scatter = false; B.guests.forEach((g, i) => { if (g === B.g0) { g.tx = HOME.x; g.ty = HOME.y; } }); }], [1.5, B => { B.her.solo = true; B.her.sx = HOME.x + 1.02; B.her.sy = HOME.y - .1; B.her.slow = true; }],
    say(3, 'She has never seen him before.'), say(9.5, 'She would know him anywhere.'), [14, B => { B.her.face = B.g0; B.peel(B.g0, 0, { hand: B.her }); }],
    [16, B => { B.freeze = false; B.aside = false; B.setFigure('back', 16); B.divide(); B.clonesOut = true; B.her.idx = 0; }], say(17, 'So she sends for herself.'), [24, B => B.divide()], [32, B => B.divide()], [40, B => B.divide()], [48, B => B.divide()], [44, B => B.spreadGuests()],
    say(56, 'One twentieth each.'), ...Array.from({ length: 19 }, (_, k) => [56 + k, B => B.strip(k + 1)]), [75.8, B => { B.guests.forEach(g => g.want = 0); B.twirl(3); }]] },
  home: { enter(B) { B.lamp = true; if (B.fig !== 'back') B.setFigure('back', 0, true); B.guests = []; if (!B.clonesOut) { for (let i = 0; i < 5; i++) B.divide(); B.clonesOut = true; B.her.x = B.her.px = HOME.x; B.her.y = B.her.py = HOME.y; for (const d of B.d) if (d.clone || d.her) { const s = cloneSpot(d.idx || 0); d.x = d.px = s[0]; d.y = d.py = s[1]; d.copy = -1; } } }, cues: [
    say(1, 'By Thursday you are fine.'), [1, B => { B.leaving = 1; B.guests = []; }], [4, B => B.layFaces()], say(11, 'His faces go in the floor with the others.'), say(22, 'Everyone is sent home. One of her is kept on.'), [6, B => { B.her.solo = true; B.her.sx = 7.6; B.her.sy = -1.6; B.her.slow = true; B.her.face = null; }]] },
  wait: { enter(B) { B.lamp = true; B.d.forEach(d => { if (!d.her) { d.on = false; clearGown(d.slot); } }); B.d = [B.her]; B.leaving = 0; B.clonesOut = false; B.her.solo = true; B.her.sx = 7.6; B.her.sy = -1.6; if (Math.hypot(B.her.x - 7.6, B.her.y + 1.6) > 3) { B.her.x = B.her.px = 7.6; B.her.y = B.her.py = -1.6; B.her.fresh = 2; } B.her.gone = false; B.guests = []; B.keepTile(); }, cues: [
    say(1, 'She keeps his place.'), ...[[7, 1], [10, 2], [13, 4], [16, 7], [18.5, 11], [21, 16], [23, 19], [25, 23], [27, 26], [29, 29], [31, 32], [33, 34], [35.5, 37], [38, 39], [41, 40], [44.5, 41]].map(([t, y]) => [t, B => B.years(y)])] },
  dance: { enter(B) { SCENES.wait.enter(B); B.regroup(); }, cues: [
    [0, B => { B.years(0); B.g0 = B.addGuest(-7.4, -1.2, { size: 1, want: 1, again: true, tx: -5.5, ty: -1.2 }); }], say(3, 'Then one evening he walks in.'), [2, B => { B.g0.tx = DANCE.x - .84; B.g0.ty = DANCE.y; B.g0.slow = true; }], say(12, 'This time nobody else even looks up.'), [6, B => { B.her.sx = DANCE.x + .84; B.her.sy = DANCE.y; B.her.slow = true; B.her.face = B.g0; }],
    [17, B => { B.her.slow = false; B.g0.slow = false; B.pairUp(B.g0, B.her, 17, DANCE); }], ...Array.from({ length: 20 }, (_, k) => [34 + k * 1.5, B => B.lose(k)]), say(66, 'She only ever learned the one dance.'), [88, B => { B.unpair(); B.g0.bow = 1; B.her.curtsey = 1; }], [93, B => { B.g0.fade = true; }]] },
  after: { enter(B) { SCENES.wait.enter(B); B.regroup(); B.her.x = B.her.px = DANCE.x + .84; B.her.y = B.her.py = DANCE.y; B.her.sx = DANCE.x + .84; B.her.sy = DANCE.y; }, cues: [[0, B => { B.out = true; B.her.curtsey = 0; View.zlast = -99; }], [4, B => { B.lamp = false; }], say(9, 'You felt nothing. It was a Tuesday.')] },
};

Ball.clearFlags = function () { Object.assign(this, { lamp: false, scatter: false, freeze: false, aside: false, clonesOut: false, leaving: 0, out: false, pairsOn: [], first: null, g0: null, year: 0 }); };
Ball.twirl = function (len) { this.tw = { at: this.beat, len: len || 2.5 }; };
Ball.pick = function (x, y) { let best = null, bd = 1e9; for (const d of this.live()) { if (d.solo) continue; const q = (d.x - x) ** 2 + (d.y - y) ** 2; if (q < bd) { bd = q; best = d; } } return best; };
Ball.pairUp = function (g, d, at, mid) { this.pairsOn.push({ g, d, at, x: mid ? mid.x : (g.x + d.x) / 2, y: mid ? mid.y : (g.y + d.y) / 2, a: Math.atan2(d.y - g.y, d.x - g.x) }); };
Ball.unpair = function () { this.pairsOn = []; const h = this.her; h.sx = h.x; h.sy = h.y; if (this.g0) { this.g0.tx = this.g0.x; this.g0.ty = this.g0.y; this.g0.hold = null; } };
Ball.enterHer = function (g, d) { this.pairsOn = this.pairsOn.filter(p => p.g !== g); g.want = 0; g.inside = d; d.sick = .001; d.sx = d.x; d.sy = d.y; };
Ball.killGuest = function (g) { this.guests = this.guests.filter(q => q !== g); };
Ball.seedGuests = function (n) { while (this.guests.length < n) { const a = this.guests.length * GOLD, R = 1.5 + this.guests.length * .55; this.addGuest(HOME.x + Math.cos(a) * R, HOME.y + Math.sin(a) * R); } this.g0 = this.guests[0]; };
Ball.spreadGuests = function () { this.guests.forEach((g, i) => { if (g === this.g0) return; const a = i / (this.guests.length - 1) * TAU + .3, R = i % 2 ? 4.6 : 7.0; g.tx = HOME.x + Math.cos(a) * R * 1.12; g.ty = HOME.y + Math.sin(a) * R * .94; }); };
Ball.strip = function (k) { const T = this.d.filter(d => d.clone || d.her); for (const g of this.guests) { let b = null, bd = 1e9; for (const d of T) { const q = Math.hypot(d.x - g.x, d.y - g.y) + (d.fan ? 3 * d.fan : 0); if (q < bd) { bd = q; b = d; } } if (b) { b.fan = (b.fan || 0) + 1; this.peel(g, k, { hand: b }); } } };
Ball.layFaces = function () {
  const from = this.held.splice(0, 20).map(h => fanPose(h.d)); this.held.forEach(h => h.drop = .001); this.d.forEach(d => d.fan = 0);
  ICO.net.forEach(([i, j, d], k) => this.falling.push({ net: [-4 + i, 3 + j, d], t: -k * .22, from: from[k] || { p: [HOME.x + Math.cos(k) * 3, HOME.y + Math.sin(k) * 3, 1.3], n: [0, 0, 1], x: [1, 0, 0], r: .3 } }));
};
function fanPose(d) { const c = Math.cos(d.hd), s = Math.sin(d.hd), h = d.fanAt || [d.x + c * .4, d.y + s * .4, 1.42]; return { p: [h[0] + c * .05, h[1] + s * .05, h[2] + .16], n: V.norm([c * .5, s * .5, .8]), x: [-s, c, 0], r: .21 }; }
Ball.keepTile = function () { for (const f of this.falling) this.setTile(...f.net, GUEST[0], .95); this.falling = []; };
const NET2 = [1, -1];
Ball.lose = function (k) { const [i, j, d] = ICO.net[(k * 7) % 20]; this.peel(this.g0, k, { net: [NET2[0] + i, NET2[1] + j, d] }); };
Ball.years = function (y) { this.year = y; UI.year(y); };
Ball.regroup = function () { if (this.d.length > 1) return; const r = this.r; for (let i = 0; i < 40; i++) this.d.push(makeDancer(i, r, { hoopA: .80 + r() * .13, hoopB: .72 + r() * .12 })); this.setFigure('elsewhere', 0, true); };

Ball.go = function (beat) {          // jump to a beat: rebuild the part it falls in, then replay its cues
  this.reset(); this.clearFlags(); this.falling = []; this.held = []; this.tw = null; UI.clear();
  let part = 'slide'; for (const [k] of ORDER) if (beat >= PARTS[k].at) part = k;
  this.part = part; this.beat = beat; this.ci = 0; SCENES[part].enter(this); this.advance(beat, true);
};
Ball.advance = function (beat, quiet) {
  this.beat = beat;
  for (;;) {
    const P = PARTS[this.part], L = beat - P.at, cues = SCENES[this.part].cues;
    if (!cues.sorted) { cues.sort((a, b) => (a.t ?? a[0]) - (b.t ?? b[0])); cues.sorted = true; }
    while (this.ci < cues.length && (cues[this.ci].t ?? cues[this.ci][0]) <= L) { const c = cues[this.ci++]; if (c.say) { if (!quiet || L - c.t < 6) UI.say(c.say); } else c[1](this); }
    if (beat < P.end) break;
    const i = ORDER.findIndex(o => o[0] === this.part); if (i + 1 >= ORDER.length) { this.done = true; break; }
    this.part = ORDER[i + 1][0]; this.ci = 0; SCENES[this.part].enter(this);
  }
};

// ---- one step of dancing: 1/60 s, or more when the machine cannot keep up
const F0 = {}, F1 = {};
Ball.step = function (dt, idleBeat) {
  const lag = dt * 60, B = this, b = B.beat, P = PARTS[B.part], L = idleBeat ?? b - P.at, spb = B.spb || .5;
  const fb = (idleBeat ?? L) - (B.figAt || 0), quick = B.part === 'fever' ? 1.5 : 1;
  B.settle += dt; const catchup = 2.6 * quick * (B.part === 'match' && L < 24 ? 1.5 : 1);
  const all = B.d.filter(d => d.on);
  for (const d of all) {
    d.hlT = d.hrT = null; let vx = 0, vy = 0, turn = 5;
    if (d.collapse) { // an empty gown goes down in a heap
      d.collapse += dt; const k = smooth(0, .7, d.collapse); d.waist = mix(d.waist, .10, k * .2); d.hoopA = mix(d.hoopA, .22, k * .2); d.hoopB = mix(d.hoopB, .22, k * .2); const go = smooth(5.5, 8.5, d.collapse), L1 = mix(.74, .03, go); d.len = mix(d.len, L1, .05); d.flare = mix(d.flare, go > 0 ? 1.1 : 1.75, .05); d.train *= .95; d.waist *= 1 - go * .04; d.glow *= .985; if (d.collapse > 9) { d.on = false; clearGown(d.slot); } d.vx *= .9; d.vy *= .9; d.bob = 0; continue;
    }
    const pr = B.pairsOn.find(p => p.d === d);
    if (pr) {
      const a = pr.a + swingTurn(L - pr.at), R = .80; d.tx = pr.x + Math.cos(a) * R; d.ty = pr.y + Math.sin(a) * R; d.th = a + Math.PI; turn = 9;
      vx = (d.tx - d.x) * 6; vy = (d.ty - d.y) * 6; const g = pr.g, mx = mix(d.x, g.x, .40), my = mix(d.y, g.y, .40), ox = -Math.sin(a) * .30, oy = Math.cos(a) * .30, arch = 1.42 + .22 * Math.sin((L - pr.at) * Math.PI / 4); d.hlT = [mx - ox, my - oy, arch]; d.hrT = [mx + ox * .8, my + oy * .8, 2.62 - arch];
    } else if (d.solo) {
      const dx = d.sx - d.x, dy = d.sy - d.y, l = Math.hypot(dx, dy), v = Math.min(l * 2.2, d.slow ? 1.15 : 2.4); if (l > .02) { vx = dx / l * v; vy = dy / l * v; } if (l > .6) d.th = Math.atan2(dy, dx); else if (d.face) d.th = Math.atan2(d.face.y - d.y, d.face.x - d.x); turn = 3.5;
      if (d.sick) { d.sick = Math.min(1, d.sick + dt / 2.2); d.glow = d.sick * .9; const o = d.o0 || (d.o0 = d.silk); d.silk = o.map((c, i) => c.map((x, j) => mix(x, GUEST[i][j], d.sick * .9))); d.th += dt * d.sick * 5; turn = 20; }
    } else if (d.clone || (d.her && B.clonesOut)) {
      const s = cloneSpot(d.idx || 0), dx = s[0] - d.x, dy = s[1] - d.y, l = Math.hypot(dx, dy), v = Math.min(l * 2, 3); if (l > .01) { vx = dx / l * v; vy = dy / l * v; } d.th = d.fan ? d.th : Math.atan2(HOME.y - d.y, HOME.x - d.x) + Math.sin(L * .4 + (d.idx || 0)) * .5; if (B.leaving) Ball.goHome(d, dt), vx = d.gx, vy = d.gy;
    } else if (d.her) {
      d.tx = WALL.x + Math.sin(L * .39) * .08; d.ty = WALL.y + Math.cos(L * .31) * .06; vx = (d.tx - d.x) * 2; vy = (d.ty - d.y) * 2; d.th = 2.7 + Math.sin(L * .19) * .35;
    } else if (B.leaving) { Ball.goHome(d, dt); vx = d.gx; vy = d.gy; }
    else if (B.freeze) { vx = vy = 0; if (B.aside) { // make a way for her
        const ax = WALL.x, ay = WALL.y, ux = HOME.x - ax, uy = HOME.y - ay, l = Math.hypot(ux, uy), t = clamp(((d.x - ax) * ux + (d.y - ay) * uy) / (l * l), 0, 1.12), qx = d.x - ax - ux * t, qy = d.y - ay - uy * t, q = Math.hypot(qx, qy) || .01, w = 1.75 + 1.6 * smooth(.6, 1, t); if (q < w) { vx = qx / q * (w - q) * 4; vy = qy / q * (w - q) * 4; } d.th = Math.atan2(B.her.y - d.y, B.her.x - d.x); turn = 2; } }
    else {
      F0.l = F0.r = null; Figures[B.fig](d.place, B.n, Math.max(0, fb), F0); Figures[B.fig](d.place, B.n, Math.max(0, fb + .1), F1);
      const fvx = (F1.x - F0.x) / (.1 * spb), fvy = (F1.y - F0.y) / (.1 * spb); let ex = F0.x - d.x, ey = F0.y - d.y, l = Math.hypot(ex, ey), v = Math.min(l * 3.2, catchup); if (l > 1e-4) { ex *= v / l; ey *= v / l; }
      vx = fvx + ex; vy = fvy + ey; d.off = l; d.th = l > 1.4 ? Math.atan2(vy, vx) : F0.th; d.o = d.o || {}; d.o.l = F0.l; d.o.r = F0.r;
    }
    // gossip pulls
    if (!d.solo && !pr && !B.freeze && !d.her) for (const p of B.puffs) { const dx = p.x - d.x, dy = p.y - d.y, r2 = dx * dx + dy * dy, s = 1.1 + p.t * .8; if (r2 < s * s * 9) { const w = p.q * (1 - p.t / p.life) * Math.exp(-r2 / (s * s * 2.5)) * 1.9 * smooth(.3, 1.8, Math.sqrt(r2)) / (Math.sqrt(r2) + .8); vx += dx * w; vy += dy * w; } }
    d.wx = vx; d.wy = vy; d.turn = turn;
  }
  // nobody walks through anybody
  for (let i = 0; i < all.length; i++) { const a = all[i]; a.n1 = a.n2 = null; a.q1 = a.q2 = 9; if (a.collapse) continue;
    for (let j = 0; j < all.length; j++) { if (i === j) continue; const c = all[j]; const dx = a.x - c.x; if (dx > 2 || dx < -2) continue; const dy = a.y - c.y, r2 = dx * dx + dy * dy; if (r2 > 4) continue;
      if (r2 < a.q1) { a.q2 = a.q1; a.n2 = a.n1; a.q1 = r2; a.n1 = c; } else if (r2 < a.q2) { a.q2 = r2; a.n2 = c; }
      const r = Math.sqrt(r2) || .01, m = (a.clone && c.clone) || (a.her && c.clone) || (a.clone && c.her) ? 1.45 : 1.5; if (r < m && !c.collapse) { const w = (m - r) * (a.solo ? .3 : 2.2) + (a.solo ? 0 : Math.max(0, 1.15 - r) * 9); a.wx += dx / r * w; a.wy += dy / r * w; } } }
  for (const g of B.guests) if (g.size > .3 && !g.inside) for (const a of all) { if (a.solo || a.collapse || a.clone || a.her || B.pairsOn.some(p => p.d === a)) continue; const dx = a.x - g.x, dy = a.y - g.y, r = Math.hypot(dx, dy) || .01; if (r < 1.75) { a.wx += dx / r * (1.75 - r) * 3; a.wy += dy / r * (1.75 - r) * 3; } }
  const beatPhase = b % 1;
  for (const d of all) {
    if (d.collapse) { d.x += d.vx * dt; d.y += d.vy * dt; writeGown(d, lag); continue; }
    const k = 1 - Math.exp(-dt * 8), ox = d.vx, oy = d.vy; d.vx += (d.wx - d.vx) * k; d.vy += (d.wy - d.vy) * k; const sp = Math.hypot(d.vx, d.vy), mx = 4.6; if (sp > mx) { d.vx *= mx / sp; d.vy *= mx / sp; }
    if (d.fresh && d.copy < 0) { d.px = d.x; d.py = d.y; } d.x += d.vx * dt; d.y += d.vy * dt;
    let spin = 0; if (B.tw) { const u = (b - B.tw.at) / B.tw.len; if (u >= 0 && u <= 1.4) spin = TAU * smooth(0, 1, u - (d.seed * .1)); }
    d.face0 = (d.face0 ?? d.hd) + clamp(angDiff(d.th, d.face0 ?? d.hd) * (1 - Math.exp(-dt * d.turn)), -.14 * lag, .14 * lag); d.hd = d.face0 + spin; if (d.fresh) d.phd = d.hd; d.om = angDiff(d.hd, d.phd) / dt;
    const still = B.freeze || (d.solo && sp < .1) || (d.her && !d.solo && !B.clonesOut); d.still = mix(d.still, still ? 1 : 0, .06); const cur = d.curtsey ? (d.cv = mix(d.cv || 0, 1, .03)) : (d.cv = mix(d.cv || 0, 0, .05));
    d.bob = Math.abs(Math.sin(b * Math.PI)) * .05 * (1 - d.still) - .34 * smooth(0, 1, d.cv) * .8; d.lx = mix(d.lx, clamp((d.vx - ox) / dt * .02, -.12, .12) + d.vx * .025, .08); d.ly = mix(d.ly, clamp((d.vy - oy) / dt * .02, -.12, .12) + d.vy * .025, .08);
    if (d.her && !d.hlT && d.still > .5 && !B.clonesOut) { const c = Math.cos(d.hd), n = Math.sin(d.hd); for (const q of [1, -1]) { const h = [d.x + c * .31 - n * .045 * q, d.y + n * .31 + c * .045 * q, 1.16 + d.bob]; q > 0 ? d.hlT = h : d.hrT = h; } }
    d.pose = .5 + .5 * Math.sin(Math.floor(b / 4) * 2.4 + d.seed * 20);
    if (d.fan) { const c = Math.cos(d.hd), n = Math.sin(d.hd); d.fanAt = [d.x + c * .44 + n * .16, d.y + n * .44 - c * .16, 1.36 + d.bob]; d.hrT = d.fanAt; }
    writeGown(d, lag);
  }
  // guests
  for (const g of B.guests) {
    const pr = B.pairsOn.find(p => p.g === g); let vx, vy;
    if (g.inside) { g.tx = g.inside.x; g.ty = g.inside.y; }
    if (g.walkIn) { const u = clamp(L / 14), y = mix(-13.5, HOME.y + .4, smooth(0, .8, u)); g.tx = mix(river(y), HOME.x - 1.6, smooth(.62, 1, u)); g.ty = mix(y, HOME.y, smooth(.8, 1, u)); if (L > 14.5) g.walkIn = false; }
    if (pr) { const a = pr.a + swingTurn(L - pr.at) + Math.PI, R = .80; vx = (pr.x + Math.cos(a) * R - g.x) * 6; vy = (pr.y + Math.sin(a) * R - g.y) * 6; g.face = a + Math.PI; g.hold = pr.d; }
    else {
      if (B.scatter && !g.inside) { const t = L * .13 + g.seed * 40, R = 2.2 + 5.6 * (.5 + .5 * Math.sin(t * .7 + g.seed * 9)); g.tx = HOME.x + Math.cos(t * .5 + g.seed * 20) * R * 1.1; g.ty = HOME.y + Math.sin(t * .5 + g.seed * 20) * R; }
      const dx = g.tx - g.x, dy = g.ty - g.y, l = Math.hypot(dx, dy) || .01, v = Math.min(l * 2, g.slow ? 1.25 : 2.6); vx = dx / l * v; vy = dy / l * v; if (l > .3) g.face = Math.atan2(dy, dx); else if (g === B.g0 && B.her.solo && B.her.face === g) g.face = Math.atan2(B.her.y - g.y, B.her.x - g.x);
      for (const h of B.guests) if (h !== g) { const ex = g.x - h.x, ey = g.y - h.y, r = Math.hypot(ex, ey) || .01; if (r < 1.5) { vx += ex / r * (1.5 - r) * 3; vy += ey / r * (1.5 - r) * 3; } }
    }
    const k = 1 - Math.exp(-dt * 6); g.vx += (vx - g.vx) * k; g.vy += (vy - g.vy) * k; g.x += g.vx * dt; g.y += g.vy * dt; g.sp = Math.hypot(g.vx, g.vy); g.walk += g.sp * dt * 3.6 + dt * .2; g.rot += dt * (.45 + g.sp * .5); g.size += clamp((g.want - g.size), -1, 1) * (1 - Math.exp(-dt * (g.want ? 6 : 4))); g.z = 1.42 + Math.sin(b * Math.PI / 2 + g.seed * 6) * .05;
    g.man = mix(g.man, g.fade || g.want === 0 ? 0 : 1, g.fade ? .012 : .05); g.bowK = mix(g.bowK || 0, g.bow, .03); g.f = (g.f ?? g.face) + angDiff(g.face, g.f ?? g.face) * (1 - Math.exp(-dt * 6));
  }
  for (const h of B.held) { h.t += dt; if (h.drop) h.drop += dt; } B.held = B.held.filter(h => h.d.on && !(h.drop > 1.2));
  for (const f of B.falling) f.t += dt;
  B.falling = B.falling.filter(f => { if (f.t > 1.6) { B.setTile(...f.net, GUEST[0], .95); return false; } return true; });
  for (const p of B.puffs) p.t += dt; B.puffs = B.puffs.filter(p => p.t < p.life);
  B.heat = Math.max(0, B.heat - dt * .10);
};
const swingTurn = u => stepped(Math.max(0, u)) * Math.PI / 4 * smooth(0, 1.5, u);
Ball.goHome = function (d, dt) { // to the corridor, then down it with the flow
  const rx = river(d.y), dx = rx + (d.seed - .5) * 2.6 - d.x, delay = 1 + d.seed * 4 + Math.max(0, (d.x + 9) * .16); d.lv = (d.lv || 0) + dt; if (d.lv < delay) { d.gx = d.gy = 0; return; }
  if (Math.abs(dx) > 1.2 && d.x > rx) { const ty = d.y > 0 ? 3.5 : -4.5; const l = Math.hypot(dx, ty - d.y) || 1; d.gx = dx / l * 3.1; d.gy = (ty - d.y) / l * 3.1; } else { d.gx = dx * 1.5; d.gy = 2.9; } d.th = Math.atan2(d.gy, d.gx); if (d.y > 17) { d.on = false; clearGown(d.slot); }
};
