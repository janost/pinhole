// The trick, from the first card on the table to the last. The script is `play`, near the end: everything it needs comes before it.
//
// The trick works. Twenty-seven cards are dealt into three lots, three times, and each time the visitor says which lot theirs is in. Every card
// has its own three answers, so three answers leave one card. The rest is there to take your mind off it.
import { PI, TAU, sin, cos, tan, min, max, abs, floor, exp, sqrt, hypot, pow, clamp, mix, ramp, ease, fract, shuffled, add, sub, norm, lerp, turn, qmul, facing, camera } from './math.js';
import { TRICK, TITLE, layerOf, SIZE } from './render.js';
import { hop } from './build.js';
import { LINES, name } from './lines.js';

const JOKER = 27, DUCKS = 28, BACK = layerOf('back'), X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const UP = facing([1, 0, 0], [0, 0, -1], [0, 1, 0]), DOWN = facing([-1, 0, 0], [0, 0, -1], [0, -1, 0]);   // lying on the table, face up and face down
const ink = (...c) => c.flat();
const CLASSIC = ink([.93, .86, .73], [.80, .045, .085], [.97, .60, .07], [.045, .16, .50], [.045, .035, .06]);
const HOT = ink([1.05, .92, .72], [1.0, .03, .30], [1.05, .62, .0], [.0, .40, .95], [.10, .0, .20]), COLD = ink([.16, .88, .78], [1.0, .20, .62], [.95, .95, .12], [.35, .16, .92], [.07, .0, .20]);
const DUSK = ink([1.0, .87, .70], [.98, .10, .22], [1.05, .60, .06], [.10, .30, .82], [.09, .02, .12]), GILT = ink([.98, .88, .68], [.92, .06, .12], [1.12, .70, .16], [.06, .22, .72], [.035, .02, .07]);

/** What a scene changes from this. */
const BASE = {
  fov: .61, roll: 0, sun: [.26, 1, .3], sunC: [3.3, 2.65, 1.85], skyC: [.17, .17, .2], groundC: [.07, .09, .07], fogC: [.004, .003, .004], fogD: [.004, .003, .004], fog: .012, sky: 0, mid: [0, 0, 0], reach: 9, table: [0, 0, 1, 0], lamp: 1, near: .1, far: 260,
  inkA: CLASSIC, inkB: HOT, mixB: 0, op: 0, slip: 0, tile: 0, courts: .45, exp: 1, vig: .8, glare: .55, fine: 0, casts: 1, water: 0, rough: 1, lit: 0, fillD: [.45, .55, .70], fillC: [0, 0, 0]
};

export class Show {
  constructor(stage, { say, ask, sound, still }) {
    Object.assign(this, { stage, say, askIt: ask, sound, still }); this.t = 0; this.aspect = 2; this.look = [0, 0]; this.gust = [0, 0]; this.queue = []; this.hero = Array.from({ length: 32 }, () => ({ p: [0, -9, 0], q: DOWN, s: 0, bend: 0, grip: 1, front: BACK, back: BACK, glow: 0 }));
    this.from = this.scene = 'table'; this.sceneT = 0; this.fromT = 0; this.cross = 1; this.dark = 0; this.jolt = 0; this.over = -1; this.at = 'title'; this.lift = [0, 0, 0]; this.flow = 0; this.long = .5; this.run = null; this.quake = 0; this.booms = new Float32Array(12); this.shaking = 0; this.court = [0, 1, 2].map(i => ({ at: [0, -60, -62], pose: [0, 0, 0, 0], look: [0, 0], blink: 0, size: .09, lit: 0, sunk: 1, up: 0 })); this.cut(); this.breeze = 1; this.crane = 0; this.idle = false;
    this.script = this.play(); this.wait = 0; this.frameOf = null;
  }
  get wide() { return this.aspect > 1; }
  get gap() { return this.wide ? 1.55 : 1.12; }   // between the piles

  /* ---- scenes: where the camera is and what the light is doing, t seconds in ---- */
  scenes = {
    table: t => { const [w, h, z, y, a] = this.frameOf, k = tan(BASE.fov / 2), d = max(h / 2 / k, w / 2 / k / this.aspect) * (1 + .05 * exp(-t * .5)); return { eye: [sin(this.t * .13) * .12, y + d * cos(a), d * sin(a) + z], to: [0, y, z], reach: this.wide ? 7 : 6 }; },
    riffle: t => { const s = this.still ? .3 : 1, u = ramp(2.5, 9, t); return { eye: [.7 * s * sin(t * .5), 2.2 + 1.55 + .35 * sin(t * .43) + ramp(13, 17, t) * 3.2, 1.2], to: [1.6 * s * sin(t * .31), 3.3 + .5 * sin(t * .37 + 1) + ramp(13, 17, t) * 1.5, -8], roll: s * .5 * sin(t * .29) * u, fov: mix(.8, 1.28, ramp(0, 4, t)), sky: 1, sun: [.12 * sin(t * .3), .42, -1], sunC: [5.0, 3.6, 2.3], skyC: [.62, .50, .66], groundC: [.34, .20, .46], fogC: [1.3, .62, .30], fogD: [1.0, .22, .42], fog: .021, mid: [0, 3, -9], reach: 13, lamp: 0, near: .03, far: 160, table: 0, inkA: HOT, inkB: COLD, mixB: .22, op: 1, slip: .012 * ramp(5, 12, t) * (1 + .6 * sin(t * .8)), courts: .75, glare: .9, vig: .5, fine: .56 }; },
    town: t => { const u = ramp(0, 8, t), near = this.wide ? 5.6 : 12, k = 1 - pow(1 - clamp(t / 9), 3); return { eye: [mix(7, 0, u) + .25 * sin(t * .2), mix(12, 4.5, k), mix(23, near, k)], to: [0, mix(6, this.wide ? 4.75 : 7, k), -12], fov: .87, sky: 2, sun: [.34, .30, -1], sunC: [4.6, 2.5, 1.3], skyC: [.34, .36, .86], groundC: [.62, .28, .30], fogC: [1.15, .50, .26], fogD: [.8, .24, .40], fog: .0085, mid: [0, 0, -26], reach: 48, near: .3, far: 420, table: [0, -12, 14, 0], lamp: .55, inkA: DUSK, inkB: COLD, mixB: .16, courts: .4, slip: .004, op: 1, glare: .8, vig: .6 }; },
    hunt: t => { const e = this.scenes.town(60), r = this.run, a = r ? r.at : [0, 0, -200], q = this.quake * (this.still ? .2 : 1), up = ramp(-60, -10, a[2]); return { ...e, fog: .0036, skyC: [.24, .24, .58], groundC: [.50, .22, .24], fillC: [2.3, 1.95, 1.6], eye: add(e.eye, [q * sin(this.t * 41) * .4, q * abs(sin(this.t * 33)) * .7 + ramp(.5, 5, t) * 9, ramp(0, 5, t) * 8]), to: lerp(e.to, [a[0] * .7, max(9, (r ? r.y : 0) * .98 + 21 + up * 14), max(-90, a[2])], ramp(.6, 4, t)), fov: mix(.87, 1.16, ramp(1, 6, t)), mid: [0, 0, -45], reach: 85, roll: q * .03 * sin(this.t * 27) }; },
    sea: t => { const u = ramp(0, 9, t), d = this.wide ? 38 : 58; return { eye: [sin(t * .09) * 5, mix(5, 9.5, u), d + mix(16, 0, u)], to: [0, this.wide ? mix(48, 26, u) : mix(50, 32, u), -62], fov: this.wide ? .92 : 1.05, sky: 3, sun: [.42, .55, .8], sunC: [2.3, 1.75, 1.15], skyC: [.26, .30, .74], groundC: [.12, .08, .20], fogC: [.17, .10, .20], fogD: [.05, .07, .2], fog: .0032, mid: [0, 16, -52], reach: 82, near: .5, far: 900, table: 0, water: 1, casts: 0, inkA: GILT, inkB: GILT, courts: .8, op: 1, glare: .9, vig: .8, rough: .55, fillD: norm([-.5, .35, .8]), fillC: [.42, .34, .30] }; },
    field: t => { const c = ramp(0, 1, this.crane), h = this.stage.half, k = pow(c, 2.4), w = this.wide, d = max(h * (w ? 1.78 : 1.6), h * .716 * 1.25 / this.aspect) / tan(.35), [x0, z0] = this.spot; return { eye: [mix(x0 + sin(t * .1) * 1.5, 0, k), mix(2.1, d * .985, k), mix(z0, h * (w ? .20 : .28) + d * .17, k)], to: lerp([x0, 2.3 - 1.2 * ramp(0, .12, this.crane), z0 - 9], [0, 0, h * (w ? .20 : .28)], pow(c, .8)), fov: .7, sky: 4, skyMix2: 0, sun: norm(lerp([.5, .75, -.5], [.26, 1, .3], c)), sunC: lerp([2.3, 1.8, 1.25], BASE.sunC, pow(c, 1.6)), skyC: lerp([.34, .46, .78], BASE.skyC, c), groundC: lerp([.40, .30, .24], BASE.groundC, c), fogC: lerp([.96, .70, .52], BASE.fogC, c), fogD: lerp([.45, .62, .88], BASE.fogD, c), fog: mix(.011, .00006, pow(c, .25)), mid: lerp([x0, 0, z0 - 20], [0, 0, 0], k), reach: mix(40, h * 2.7, ramp(.0, .6, c)), near: mix(.2, 40, ramp(.2, .7, c)), far: mix(500, h * 14, c), table: [0, h * .1, h * 1.1, -.35], lamp: 1, inkA: lerp(DUSK, CLASSIC, c), inkB: CLASSIC, courts: .35, tile: ramp(.12, .62, c), room: c, glare: .6, slip: 0 }; }
  };
  to(scene, over = 4) { this.from = this.scene; this.fromT = this.sceneT; this.scene = scene; this.sceneT = 0; this.over_ = over; this.cross = 0; }
  view() {
    const full = s => ({ ...BASE, ...s }), b = full(this.scenes[this.scene](this.sceneT)); let S = b;
    if (this.cross < 1) { const a = full(this.scenes[this.from](this.fromT)), k = ramp(0, 1, this.cross); S = {}; for (const n in b) { const u = a[n], v = b[n]; S[n] = Array.isArray(v) && Array.isArray(u) ? lerp(u, v, k) : typeof v === 'number' && typeof u === 'number' && !['sky', 'water'].includes(n) ? mix(u, v, k) : k < .5 && u !== undefined ? u : v; } S.sky = a.sky; S.sky2 = b.sky; S.skyMix = ramp(.15, .85, this.cross); S.sun = norm(S.sun); S.table = b.table || a.table; if (!b.table && a.table) { S.table = [...a.table]; S.table[3] -= 50 * ramp(.05, .8, k); S.lamp = a.lamp * (1 - ramp(.1, .8, k)); if (k > .85) S.table = 0; } if (b.table && !a.table) S.lamp = b.lamp * k; S.near = min(a.near, b.near); S.far = max(a.far, b.far); }
    else { S.sky2 = S.sky; S.skyMix = 0; S.sun = norm(S.sun); } if (b.room) { S.sky = 4; S.sky2 = 0; S.skyMix = ramp(.35, .9, b.room); } return S;
  }

  /* ---- the twenty-seven, by hand ---- */
  /** What the camera over the table has to fit in: width, height, how far down, how far up, and its slant. */
  framing() { return this.at === 'title' ? [...this.titleSize(), 0, .3] : this.at === 'lift' ? [4.6, 3.8, 0, 2.3, .75] : this.wide ? [5.2, 4.1, .42, 0, .3] : [3.9, 4.7, .5, 0, .3]; }
  titleRows() { return this.wide ? ['NOT PLAYING', 'WITH A FULL', 'DECK shdc'] : ['NOT', 'PLAYING', 'WITH A', 'FULL', 'DECK', 'shdc']; }
  titleSize() { const r = this.titleRows(); return this.wide ? [10.2, 5.0, .62] : [5.9, 9.4, .75]; }
  /** Where the letters go, and which way up. */
  titleSpots() { const rows = this.titleRows(), out = []; rows.forEach((r, j) => { const w = [...r].reduce((s, c) => s + (c === ' ' ? .45 : .82), 0); let x = -w / 2; for (const c of r) { if (c === ' ') { x += .45; continue; } out.push([x + .41, (j - (rows.length - 1) / 2) * 1.14]); x += .82; } }); return out; }
  put(i, o, wait = 0) { if (wait) this.later(wait, () => Object.assign(this.hero[i], o)); else Object.assign(this.hero[i], o); }
  later(d, f) { this.queue.push([this.t + d, f]); }
  /** Everything back into a tidy pile. */
  gather(at = [0, .03, 0], q = DOWN, step = .012) { shuffled(this.deck).forEach((i, k) => this.put(i, { p: add(at, [0, k * .006, 0]), q, s: 1, bend: 0, grip: 1.1, glow: 0 }, k * step)); this.later(.05, () => this.sound.cards('gather')); }
  lots(round) { const g = [[], [], []]; for (const i of shuffled(this.deck)) g[floor(this.code[i] / 3 ** round) % 3].push(i); return g; }
  /** Nine cards held in a hand, facing the camera. at: x and y on the screen, d in front of it, s high. */
  fan(cards, [x, y], d, s, C, lift = 0, shy = 1) { const n = (cards.length - 1) / 2; cards.forEach((i, k) => { const a = (k - n) * .125, R = 2.25 * s, c = C.at(x, y, d), h = this.hero[i]; h.p = add(add(add(c, C.x, sin(a) * R), C.y, (cos(a) - 1) * R + lift * s * .12), C.z, k * .014 * s + lift * s * .1); h.q = qmul(C.q, turn(Z, -a)); h.s = s; h.bend = .12; h.glow = .30 * shy + lift * .16; }); }

  *question(round, layout, line, idleLine) {
    this.answer = -1; this.over = -1; this.lift = [0, 0, 0]; this.layout = layout; this.say(line); this.askIt('lot', this.groups.map(g => g.map(i => name(TRICK[i])))); const t0 = this.t; let nag = false;
    while (this.answer < 0) { if (this.t - t0 > 15 && !nag) { nag = true; this.say('Take your time. ' + line); } if (this.t - t0 > 24 || this.idle && this.t - t0 > 6.5) { this.answer = floor(Math.random() * 3); this.idle = true; this.say(idleLine); } yield 0; }
    this.askIt(null); this.over = this.answer; this.sound.pick(round); this.answers += this.answer * 3 ** round;
  }

  /** Where the three lots are on the screen, for the buttons. Each is left, top, width and height from 0 to 1. */
  areas() { if (this.layout === 'columns') { return [0, 1, 2].map(g => { const x = (g - 1) * this.gap, w = this.gap * .49; return this.box([[x - w, 0, -1.6], [x + w, 0, -1.6], [x - w, 0, 1.65], [x + w, 0, 1.65]]); }); } if (this.layout === 'houses' && this.wide) return [0, 1, 2].map(g => { const x = (g - 1) * 9.4; return this.box([[x - 4, 0, -9.6], [x + 4, 0, -9.6], [x, 8, -9.6]]); }); return [0, 1, 2].map(g => this.wide ? [.02 + g * .325, .42, .31, .46] : [.02, .10 + g * .245, .96, .235]); }
  box(pts) { const m = this.cam.m, s = pts.map(p => { const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w]; }), x = s.map(a => a[0] * .5 + .5), y = s.map(a => .5 - a[1] * .5), x0 = min(...x), y0 = min(...y); return [x0, y0, max(...x) - x0, max(...y) - y0]; }

  /** Keeps the lots where they belong while a question is open. */
  hold(dt) {
    for (let g = 0; g < 3; g++) this.lift[g] = ease(this.lift[g], this.over === g ? 1 : 0, 9, dt); if (!this.layout) return; const C = this.cam, any = max(...this.lift), shy = g => 1 - .65 * any * (1 - this.lift[g]);
    if (this.layout === 'columns') this.groups.forEach((c, g) => c.forEach((i, k) => { const h = this.hero[i]; if (h.dealt) { h.p = [(g - 1) * this.gap, .02 + k * .012 + this.lift[g] * .22, (k - 4) * .262]; h.glow = this.lift[g] * .22; } }));
    else if (this.layout === 'houses' && this.wide) this.groups.forEach((c, g) => c.forEach((i, k) => { const h = this.hero[i]; if (!h.dealt) return; const [col, row, n] = k < 4 ? [k, 0, 4] : k < 7 ? [k - 4, 1, 3] : [k - 7, 2, 2], a = -(g - 1) * .26, o = [(col - (n - 1) / 2) * 1.72, 1.3 + row * 2.42, 2.4 + this.lift[g] * .8], s = 2.28; h.p = [(g - 1) * 9.4 + o[0] * cos(a) + o[2] * sin(a), o[1], -12 - (g === 1 ? 1.2 : 0) - o[0] * sin(a) + o[2] * cos(a)]; h.q = turn(Y, a); h.s = s; h.bend = 0; h.glow = .34 * shy(g) + this.lift[g] * .28; }));
    else { const d = this.layout === 'houses' ? 14 : 34, W = 2 * C.w * d, H = 2 * C.h * d, s = this.wide ? min(W * .31 / 2.95, H * .27) : min(W * .92 / 2.95, H * .165); this.groups.forEach((c, g) => { if (c.every(i => this.hero[i].dealt)) this.fan(c, this.wide ? [(g - 1) * .645, -.36] : [0, .60 - g * .49], d, s, C, this.lift[g], shy(g)); }); }
  }

  /* ---- the script. A number waits that many seconds, 0 is one frame ---- */
  *play(at = 0) { for (;;) { for (const c of [this.title, this.think, this.first, this.shuffle, this.town, this.rabbit, this.sea, this.fall, this.reveal].slice(at)) yield* c.call(this); at = 0; } }
  /** Mixes the pack and gives every card its three answers. */
  cut() { this.deck = shuffled(TRICK.map((_, i) => i)); this.code = []; shuffled(this.deck).forEach((c, k) => this.code[c] = k); this.answers = 0; }
  *deal(round, layout, step) {
    const H = this.hero; this.groups = this.lots(round); for (const i of this.deck) H[i].dealt = false; this.layout = layout;
    for (let k = 0; k < 9; k++) for (let g = 0; g < 3; g++) { const i = this.groups[g][k]; this.later((k * 3 + g) * step, () => { H[i].dealt = true; H[i].q = UP; H[i].s = 1; this.sound.card(k * 3 + g); }); } yield 27 * step + .5;
  }

  /* the title is the pack: twenty-seven cards, a letter on the back of each */
  *title() {
    const H = this.hero; this.cut(); this.at = 'title'; this.layout = null; this.over = -1; this.idle = false; this.crane = 0; this.askIt(null);
    H.forEach((h, i) => Object.assign(h, { p: [0, 1.5, 9], q: qmul(DOWN, turn(Z, 1)), s: i < 27 ? 1 : 0, glow: 0, grip: 1, dealt: false, front: i, back: BACK, bend: 0 })); const spots = this.titleSpots(); this.deck.forEach((c, k) => H[c].back = layerOf(TITLE[k])); if (this.stage.B !== 'pack') this.stage.go('pack', { uAt: [0, 2, 0] });
    yield .2; this.sound.lamp(); this.bright = 1; yield .6; yield () => this.stage.built !== false;   // the scenery is made while the table is still empty
    this.deck.forEach((c, k) => { const s = spots[k]; this.put(c, { p: [s[0], .02 + k * .0004, s[1]], q: qmul(turn(Y, (Math.random() - .5) * .09), DOWN), grip: 1.25 }, k * .075); this.later(k * .075 + .1, () => this.sound.card(k)); }); yield 27 * .075 + 2.4;
    this.deck.forEach((c, k) => { const s = spots[k], w = (s[0] + 5) * .11 + s[1] * .08 + .2; this.later(w, () => { H[c].p = [s[0], .75, s[1]]; H[c].q = qmul(turn(Z, 1.5), DOWN); this.sound.card(k); }); this.later(w + .22, () => { H[c].p = [s[0], .02, s[1]]; H[c].q = qmul(turn(Y, (Math.random() - .5) * .06), UP); }); }); yield 2.2; this.laid = true; for (const c of this.deck) H[c].back = BACK;
  }
  *think() {
    this.say('Think of a card.'); yield 2.6; this.say('Any one of these. Don’t tell anybody.'); this.askIt('ready'); this.answer = -1; const t0 = this.t; let nag = false;
    while (this.answer < 0) { const w = this.t - t0; if (w > 13 && !nag) { nag = true; this.say('There’s no wrong one.'); } if (w > 21) { this.answer = 9; this.idle = true; } yield 0; } this.askIt(null); this.say(this.idle ? 'I’ll take that as a yes.' : 'Good. Now try not to think about it.');
  }
  *first() {
    const H = this.hero; yield .5; this.gather(); this.at = 'deal'; this.laid = false; yield 1.7; this.say(''); this.sound.cards('shuffle');
    for (let k = 0; k < 3; k++) { this.deck.forEach((c, i) => { const s = i & 1 ? 1 : -1; H[c].p = [s * .62, .35 + i * .012, 0]; H[c].q = qmul(turn(Z, s * .38), DOWN); H[c].bend = -.5; }); yield .26; this.deck.forEach((c, i) => { H[c].p = [0, .05 + i * .006, 0]; H[c].q = DOWN; H[c].bend = 0; }); yield .28; }
    yield* this.deal(0, 'columns', .07); yield* this.question(0, 'columns', 'Which pile is it in?', 'I’ll go with that one, then.');
  }
  *shuffle() {
    yield 1.1; this.layout = null; this.at = 'lift'; this.gather([0, 2.2, 0], DOWN, .01); this.say('I’ll just give them a quick shuffle.'); yield 1.2;
    this.sound.scene('riffle'); this.flow = 0; this.speed = 0; this.long = .4; this.stage.go('riffle', { uFlow: 0, uLong: .4, uWide: 0, uAt: [0, 2.2, 0] }, { delay: [.5, 0, 0, 0], pull: 7, settle: 26 }); this.later(.7, () => { for (const i of this.deck) this.hero[i].s = 0; }); yield 1.5; this.to('riffle', 3.6); yield 4.5; this.say(''); yield 3.5; this.say('Are you still thinking of it?'); yield 3; this.say(''); yield 1.8;
  }
  *town() {
    const H = this.hero; this.sound.scene('town'); this.booms.fill(0); this.stage.go('town', { uBoom: this.booms, uShake: 0 }, { delay: [1.4, .09, .016, .2], centre: [0, 0, -12], pull: 3.4, settle: 12 }); this.to('town', 5); yield 5.4; this.say('Nearly there.');
    this.deck.forEach(c => Object.assign(H[c], { p: [(Math.random() - .5) * 6, 13 + Math.random() * 5, 2], q: qmul(turn(Y, Math.random() * 3), UP), s: 0, dealt: false, back: BACK })); yield .8; for (const c of this.deck) H[c].s = 2; yield* this.deal(1, 'houses', .055);
    yield* this.question(1, 'houses', this.wide ? 'Which house is it in now?' : 'Which lot is it in now?', 'Somebody’s in. That one.');
  }
  /* the far half of the town gets up */
  *rabbit() {
    const H = this.hero; yield 1.2; this.say(this.idle ? 'It usually is.' : 'You’re sure.'); yield 1.6; this.layout = null; this.thump(.35); yield 1.15; this.say('Don’t mind him.'); this.thump(.7); yield 1.15; this.thump(1); this.sound.scene('hunt');
    const r = this.run = { n: 0, h: 0, at: [0, 0, -205], y: 0, x0: -34, x1: 18, z0: -205, z1: -168, sit: 0, up: 0, peer: [0, 0], ear: 0 }, b = hop(0, SIZE, [-34, 0, -205], 0); this.stage.go('hunt', { uBoom: this.booms, uShake: 0, uBoneP: b.p, uBoneQ: b.q }, { delay: [1.1, 0, 0, 0], pull: 4.5, settle: 16 }); this.to('hunt', 1.4); yield 1.6; this.say('');
    yield () => r.n >= 4; this.later(.75, () => { this.sound.cards('gather'); for (const c of this.deck) { const h = H[c]; Object.assign(h, { p: [h.p[0] * 1.15 + (Math.random() - .5) * 5, .15 + Math.random() * .2, h.p[2] + 2 + Math.random() * 7], q: qmul(turn(Y, Math.random() * 6), Math.random() < .5 ? UP : DOWN), glow: .1, grip: .7 }); } });
    this.sound.freeze(); yield .5; r.up = 1; yield 1.5; r.look = [.6, .25]; yield .8; r.look = [-.6, .25]; r.flick = 1; yield .9; r.look = [0, .62]; yield .5; this.say('Wrong trick.'); yield 1.1; r.flick = -1; yield 1.2; r.look = [0, 0]; r.up = 0; this.say(''); yield .7; r.go = 1; this.sound.leap(); yield () => r.h > .84; for (const c of this.deck) H[c].s = 0;
  }
  /* still water, and people standing in it */
  *sea() {
    const H = this.hero; this.sound.scene('sea'); this.stage.go('sea', { uLift: 0 }, { delay: [2.2, 0, .012, 0], pull: 1.5, settle: 6 }); this.to('sea', 3.4); yield 4.2; this.run = null; this.say('Mind the step.'); yield 2.4; this.say('');
    const place = i => this.wide ? [(i - 1) * 46, 0, i === 1 ? -64 : -56] : [(i - 1) * 27, 0, i === 1 ? -58 : -84]; for (const i of [1, 0, 2]) { Object.assign(this.court[i], { place: place(i), rise: 1, up: 0 }); this.splash(place(i), i); this.sound.rise(i); yield .9; } yield 2.6;
    this.deck.forEach(c => Object.assign(H[c], { p: this.cam.at((Math.random() - .5) * 2.6, 1.6 + Math.random(), 34), s: 5, q: this.cam.q, dealt: false, glow: .3, back: BACK })); this.say('They only want to help.'); yield* this.deal(2, 'hands', .045); for (const i of this.deck) H[i].dealt = true;
    yield* this.question(2, 'hands', 'Who’s got it?', 'Oh, go on. Them.'); this.mine = TRICK[this.code.indexOf(this.answers)]; yield 1.2; this.say('Thank you. That’s all I needed.'); yield 1; this.stage.enlarge(this.mine); yield .8;
  }
  /* everything comes down */
  *fall() {
    const H = this.hero, say = t => this.say(t); this.layout = null; this.flip = 0; this.sound.scene('field'); this.stage.go('field', { uCells: this.stage.cells, uBreeze: 1, uFlip: 0 }, { delay: [3.4, 0, 0, 0], pull: 2.3, settle: 9 }); for (const c of this.deck) this.put(c, { p: add(H[c].p, [(Math.random() - .5) * 60, -70, 0]), s: 0 }, Math.random() * .5); for (const c of this.court) c.rise = -1; yield .6; this.to('field', 3.2); yield 4.4; say('');
    const [x, z] = this.spot, D = H[DUCKS]; Object.assign(D, { p: [x, 15, z - 6], q: qmul(turn(Y, 9), turn(X, .2)), s: this.wide ? 2.3 : 1.35, front: DUCKS, back: BACK, grip: .55, glow: .2 }); yield .1; Object.assign(D, { p: [x, this.wide ? 2.35 : 2.2, z - 6.5], q: turn(Y, .06) }); this.sound.card(1); yield 1.4; say('Is this your card?'); this.later(.9, () => this.sound.duck()); yield 2.6; say('No.'); yield 1.4; say('Nobody ever thinks of the four of ducks.'); yield 2.8; say('It’s all right.'); yield 1.8; say('You’re standing on it.'); yield 1.0;
  }
  *reveal() {
    const D = this.hero[DUCKS], say = (t, how) => this.say(t, how); this.sound.scene('reveal'); Object.assign(D, { p: [this.spot[0] - 7, .5, this.spot[1] + 4], grip: .5 }); this.lifting = 1; yield () => this.crane >= .3; D.s = 0;
    /* what is left on the table: the joker, who has been doing the talking, and the other twenty-six */
    const h = this.stage.half, H = this.hero, S = 2 * h, J = H[JOKER], side = this.wide ? 2.15 * h : 1.1 * h, back = this.wide ? .08 * h : -2.3 * h, rest = this.deck.filter(c => TRICK[c] !== this.mine), laid = (a, q) => qmul(turn(Y, a), q);
    Object.assign(J, { p: [-9 * h, 0, back], q: laid(1.2, UP), s: S, front: JOKER, back: BACK, grip: .5, glow: 0, bend: 0 }); this.stage.place(JOKER, J); rest.forEach((c, k) => { Object.assign(H[c], { p: [9 * h, k * .006 * S, -back * .4], q: laid(-1, DOWN), s: S, grip: .5, glow: 0, bend: 0 }); this.stage.place(c, H[c]); });
    yield () => this.crane >= .56; Object.assign(J, { p: [-side, 0, back], q: laid(.16, UP) }); this.sound.card(0); yield .35; rest.forEach((c, k) => this.put(c, { p: [side + (Math.random() - .5) * .03 * S, k * .006 * S, this.wide ? -.1 * h : back - .1 * h], q: laid(-.12 + (Math.random() - .5) * .07, DOWN) }, k * .022)); this.later(.3, () => this.sound.cards('gather')); yield () => this.crane >= 1;
    say(name(this.mine) + '.', 'big'); this.sound.reveal(); yield 2.4; say(this.idle ? 'It’s the one you would have thought of.' : LINES[this.mine]); yield 3.4; say('Is this your card?'); this.askIt('sure'); this.answer = -1; const t1 = this.t; while (this.answer < 0 && this.t - t1 < 25) yield 0; this.askIt(null);
    if (this.answer === 1) { this.flip = 1; this.sound.cards('shuffle'); say('How about now?'); yield 4.2; say('Then one of us isn’t playing with a full deck.'); } else if (this.answer === 0) { this.cheer = 3.4; say('I know.'); yield 2.2; say('I wouldn’t think about it too much.'); } else say('It was, though.');
    yield 2.4; this.askIt('again'); this.answer = -1; const t2 = this.t; while (this.answer < 0 && this.t - t2 < 60) yield 0; this.askIt(null); say(''); this.bright = 0; yield 1.4; this.lifting = this.flip = this.crane = 0; this.at = 'title'; this.frameOf = this.framing(); this.to('table', .01); this.stage.go('pack', { uAt: [0, 2, 0] }, { pull: 9 }); this.sound.scene('table'); yield .8;
  }
  /** Where you stand on the big card: x and z. */
  get spot() { const [x, y] = this.stage.stand || [0, .21], h = this.stage.half; return [x * 2 * .716 * h, y * 2 * h]; }
  thump(k) { this.quake = max(this.quake, k); this.jolt = k * 5; this.sound.thump(k); this.stage.args.town && (this.stage.args.town.uShake = k * .5); }
  splash(p, i) { this.stage.drops.set([p[0], p[2], this.stage.now, 1.3], (i % 4) * 4); }

  /* the rabbit comes over: four hops, a look round, and a last one right over your head */
  gallop(dt) {
    const r = this.run, hunt = this.stage.args.hunt; if (!r || !hunt) return; const last = r.n >= 4;
    if (!last || r.go) r.h += dt / (last ? 3.2 : 1.2);
    if (r.h >= 1 && !last) { r.n++; r.h = r.n < 4 ? r.h - 1 : 0; this.thump([0, .6, .75, .95, 1.3][r.n]); this.booms.set([r.x1, r.z1, 2, 0], (r.n - 1) % 3 * 4); r.x0 = r.x1; r.z0 = r.z1; r.z1 = [-168, -132, -98, -64, 74][r.n]; r.x1 = [18, -16, 12, 0, 0][r.n]; }
    for (let i = 0; i < 3; i++) { const b = this.booms; if (b[i * 4 + 2] > 0) b[i * 4 + 2] = min(b[i * 4 + 2] + dt * 52, r.n >= 4 ? 90 : 26); }
    r.sit = ease(r.sit, r.up, r.up ? 4 : 6, dt); r.ear = ease(r.ear, r.flick ? r.flick * abs(sin(this.t * 9)) : 0, 12, dt); if (r.flick) { r.flickT = (r.flickT || 0) + dt; if (r.flickT > .7) r.flick = r.flickT = 0; } r.peer = r.peer.map((v, i) => ease(v, (r.look || [0, 0])[i] * r.sit, 5, dt));
    const g = clamp((r.h - .3) / .7), leap = last ? 6.4 : 3.6; r.at = [mix(r.x0, r.x1, g), 0, mix(r.z0, r.z1, g)]; r.y = 4 * g * (1 - g) * leap * SIZE + r.sit * 26; const b = hop(clamp(r.h, 0, 1), SIZE, r.at, Math.atan2(r.x1 - r.x0, r.z1 - r.z0) * .7, { leap, sit: r.sit, peer: r.peer, ear: r.ear }); hunt.uBoneP = b.p; hunt.uBoneQ = b.q;
  }

  /** One frame: moves the story on, then says what to draw. */
  frame(dt, aspect, pointer) {
    if (!this.frameOf || abs(this.aspect - aspect) > .01) { this.aspect = aspect; this.frameOf = this.framing(); if (this.laid && this.at === 'title') this.titleSpots().forEach((s, k) => { const h = this.hero[this.deck[k]]; h.p = [s[0], h.p[1], s[1]]; }); } this.frameOf = this.framing().map((v, i) => ease(this.frameOf[i], v, 2.2, dt)); this.t += dt; this.aspect = aspect; this.sceneT += dt; this.fromT += dt; if (this.cross < 1) this.cross = min(1, this.cross + dt / this.over_);
    this.queue = this.queue.filter(([t, f]) => t > this.t || void f()); if (typeof this.wait === 'function' ? this.wait() : (this.wait -= dt) <= 0) { const { value } = this.script.next(); this.wait = value; }
    this.dark = ease(this.dark, this.bright ? 1 : 0, this.bright ? 5 : 4, dt); this.quake = ease(this.quake, 0, 3.4, dt); for (const n of ['town', 'hunt']) if (this.stage.args[n]) this.stage.args[n].uShake = this.quake * .5;
    const A = this.stage.args; if (this.scene === 'riffle' || this.from === 'riffle' && this.cross < 1) { this.speed = ease(this.speed, 3.6 + 2.6 * ramp(4, 11, this.sceneT), .8, dt); this.flow += this.speed * dt * (this.still ? .4 : 1); if (this.scene === 'riffle') this.long = min(80, this.long + dt * (1 + this.long * 1.4)); } if (A.riffle) { A.riffle.uFlow = this.flow; A.riffle.uLong = this.long; A.riffle.uWide = ramp(3, 9, this.long) * 3.4; }
    this.gallop(dt); if (A.sea) A.sea.uLift = 0; if (this.lifting) { this.crane = min(1, this.crane + dt / 10.5); } if (A.field) { this.cheer = max(0, (this.cheer || 0) - dt); A.field.uBreeze = 1 - ramp(.02, .26, this.crane) + .8 * sin(PI * clamp(this.cheer / 3.4)); A.field.uCells = this.stage.cells; if (this.flip) A.field.uFlip = min(1, A.field.uFlip + dt / 3.4); }
    const L = this.look; L[0] = ease(L[0], pointer.x, 6, dt); L[1] = ease(L[1], pointer.y, 6, dt);
    this.court.forEach((c, i) => { if (!c.place) return; c.up = ease(c.up, c.rise > 0 ? 1 : 0, c.rise > 0 ? .9 : 1.2, dt); c.sunk = 1 - c.up; const me = this.over === i && this.layout === 'hands', k = c.nodK = ease(c.nodK || 0, me ? 1 : 0, 4, dt); c.at = [c.place[0], -44 * c.sunk, c.place[2]]; c.pose = [-(i - 1) * .16 + L[0] * .22 + .05 * sin(this.t * .7 + i * 2), .05 * sin(this.t * .5 + i) - L[1] * .08 + .10 * k, .05 * sin(this.t * .43 + i * 1.7) + .07 * k * (i - 1 || .6), .25 * sin(this.t * .4 + i)]; c.look = [clamp(L[0] * 1.6 - (i - 1) * .55, -1, 1), clamp(L[1] * 1.2 - .25, -1, 1)]; c.blink = pow(max(0, sin(this.t * .9 + i * 2.2)), 60); c.lit = .05 + .10 * k; });
    const S = this.view(); this.cam = camera(S, aspect, S.near, S.far); S.cam = this.cam; this.hold(dt); const g = this.stage.hand; this.hero.forEach((h, i) => { g.set([...h.p, h.s], i * 4); g.set(h.q, 128 + i * 4); g.set([h.bend, h.grip, 0, 0], 256 + i * 4); g.set([h.front, h.back, h.glow, 0], 384 + i * 4); });
    const C = this.cam, sx = pointer.x * C.w, sy = pointer.y * C.h; S.ray = norm(add(add(C.z.map(v => -v), C.x, sx), C.y, sy)); S.wind = add(C.x.map(v => v * clamp(pointer.vx, -4, 4)), C.y, clamp(pointer.vy, -4, 4)); S.look = [L[0], L[1]]; S.dark = this.dark; S.cells = this.stage.cells; S.jolt = this.jolt; this.jolt = 0; S.court = S.water ? this.court : null; S.many = 0; S.empty = this.stage.B === 'pack' && this.stage.A === 'pack' && this.t > 0; return S;
  }
}
