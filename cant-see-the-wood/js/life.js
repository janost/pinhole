// Who comes, and when. Nothing here waits to be clicked: it waits for you to stop. Walk, and everybody freezes; come too close, and they run.
import { Quad, Owl } from './beasts.js';
import { Line, across, around, seen } from './trails.js';
import { TREES, wrap, height, WATER } from './wood.js';
import { PI, TAU, sin, cos, abs, min, max, hypot, atan2, floor, clamp, mix, ramp, bend, chase } from './math.js';
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), pick = a => a[floor(rnd(a.length))], side = () => rnd() < .5 ? -1 : 1;
const wait = function* (t) { while (t > 0) t -= yield; };
const until = function* (f, most = 30) { while (!f() && most > 0) most -= yield; };

export class Life {
  constructor(all, sound) { this.all = all; this.sound = sound; this.acts = []; this.queue = ['hind', 'owl', 'boars', 'upright', 'hare', 'giant', 'fox', 'clash', 'badger', 'snow']; this.still = 0; this.stirred = 0; this.rest = .6; this.bits = []; this.t = 0; this.gust = null; this.nextGust = 40; this.nextBit = 9; this.snow = 0; this.him = null; this.met = false; this.count = 0; }
  get beasts() { const l = this.acts.flatMap(a => a.beasts); return this.him ? [...l, this.him] : l; }
  /* --- things the acts use --- */
  onStep = (b, p) => { this.sound.foot(p, b.k * (b.speed / b.k > 2 ? 1.5 : 1)); if (b.k > 5) this.onThud?.(1 / (1 + hypot(p[0] - this.cam.eye[0], p[2] - this.cam.eye[2]) * .09)); };
  add(act, build, line, s, o = {}) { const b = new Quad(build, line, s, { onStep: this.onStep, ...o }); b.settle(); act.beasts.push(b); return b; }
  /** How far a beast has to turn its head to look at you. */
  toMe(b) { const e = this.cam.eye, h = b.head, a = b.line.at(b.s)[2]; return clamp(bend(atan2(e[2] - h[2], e[0] - h[0]), a), -2.2, 2.2); }
  near(b) { return hypot(b.heart[0] - this.cam.eye[0], b.heart[2] - this.cam.eye[2]); }
  /** Whereabouts in your view, from -1 at the left to 1 at the right. */
  where(p) { const x = p[0] - this.cam.eye[0], z = p[2] - this.cam.eye[2], c = cos(this.cam.yaw), s = sin(this.cam.yaw), a = x * c + z * s; return a > .2 ? (-x * s + z * c) / a / this.cam.wide : 9; }
  gone(b) { return b.s > b.line.long + 1 || b.s < -2; }
  /** The place on a line that is nearest to x in your view. */
  placed(line, x) { let best = 0, d = 99; for (let s = 0; s < line.long; s += .25) { const p = line.at(s), e = abs(this.where([p[0], 0, p[1]]) - x); if (e < d) { d = e; best = s; } } return best; }

  /* --- the acts --- */
  *hind(A, first) {
    const from = first ? 1 : side(), L = across(this.all, this.cam, first ? 4.5 : rnd(4.2, 6.2), from, { slant: .35 }), b = this.add(A, rnd() < .25 && !first ? 'stag' : 'hind', L, this.placed(L, first ? .22 : from * .3), {}); A.label = 'Red deer';
    b.hush = true; b.pose = 'up'; b.carry = [...b.B.carry.up]; b.lookTo = b.look = this.toMe(b) * .25; b.breath = 0; b.nextEar = 99; b.settle();
    yield* wait(first ? 1.6 : 1); b.earTo[0] = 1.3; yield* wait(.35); b.earTo[0] = 0; yield* wait(.8); b.earTo[1] = 1.3; yield* wait(.3); b.earTo[1] = .2; yield* wait(.9);
    b.lookTo = this.toMe(b); b.breath = .006; b.nextEar = .8; yield* wait(2.8); b.lookTo = b.look * .1; b.hush = false; yield* wait(.7);
    b.pose = 'graze'; b.lookTo = 0; yield* wait(1.7); b.chew = 1; yield* wait(1.4); b.pose = 'up'; b.lookTo = this.toMe(b) * .7; yield* wait(1.2); b.chew = 0; b.pose = 'walk'; b.lookTo = 0; b.want = 1.05;
    const f = this.add(A, 'fawn', L, max(-1, b.s - 5.5), { gait: 'trot' }); A.label = 'Red deer and calf'; f.want = 2.1; yield* until(() => f.s > b.s - 1.9); f.gait = 'walk'; f.want = 1.0; const c = this.add(A, 'hind', L, max(-2, f.s - 3.4)); c.want = 1.35; c.phase = .4;
    yield* wait(2.6); f.want = 0; f.pose = 'up'; f.lookTo = this.toMe(f); yield* wait(1.7); f.lookTo = 0; f.pose = 'walk'; f.gait = 'trot'; f.want = 2.2; yield* until(() => f.s > b.s - 1.6 || this.gone(f)); f.want = 1.1; f.gait = 'walk'; yield* until(() => this.gone(c));
  }
  *owl(A) {
    const { eye, yaw } = this.cam, out = d => ramp(6, 0, d) * 1.1 + 7 * sin(ramp(2, 24, d) * PI * .8); let best = null, top = -1; for (let k = 0; k < 30; k++) { const a = yaw + rnd(-.22, .22), s = side() * .55, F = [cos(a), sin(a)], R = [-F[1], F[0]], P = around(this.all, [24, 20, 16, 12, 8, 4.5, 2.2, 0, -4, -9].map(d => [eye[0] + F[0] * d + R[0] * s * out(d), eye[2] + F[1] * d + R[1] * s * out(d)]), .7), v = seen(this.all, eye, P.slice(0, 6)); if (v > top) { top = v; best = P; } }
    const up = [3.6, 3.1, 2.4, 1.9, 1.75, 1.85, 2.25, 2.75, 3.8, 5]; const L = new Line(best.map((p, i) => [...p, eye[1] - 1.5 + up[i]])); L.effort = s => s < 5 ? 1 : s < 17 ? .1 : s < 21 ? .5 : 1; const o = new Owl(L, 1.45); A.beasts.push(o); A.label = 'Tawny owl'; A.bold = true; this.sound.cry('hoot', [L.at3(4)[0], 0, L.at3(4)[2]]);
    while (o.s < L.long - 1) yield; }
  *hare(A) {
    const L = across(this.all, this.cam, rnd(3.4, 4.4), side(), { slant: .6, room: .25 }), b = this.add(A, 'hare', L, 0, { gait: 'bound' }), stop = this.placed(L, rnd(-.25, .25)); A.label = 'Brown hare'; b.want = 3.6; yield* until(() => b.s > stop - .9); b.want = 0; yield* until(() => !b.speed); b.pose = 'up'; b.riseTo = .5; b.riseRate = 1.6; yield* wait(1); b.lookTo = this.toMe(b); yield* wait(2.3); b.earTo = [1, 0]; yield* wait(1.2); b.lookTo = 0; b.riseTo = 0; yield* wait(.7); b.pose = 'walk'; b.want = 6; yield* until(() => this.gone(b));
  }
  *fox(A) {
    const L = across(this.all, this.cam, rnd(3.6, 4.8), side(), { slant: .5, room: .3 }), b = this.add(A, 'fox', L, 0, { gait: 'trot' }), stop = this.placed(L, rnd(-.3, .1)); A.label = 'Red fox'; b.want = 1.7; yield* until(() => b.s > stop - .5); b.want = 0; b.pose = 'up'; yield* wait(1.5); b.lookTo = this.toMe(b); yield* wait(2); b.lookTo = 0; b.nodTo = -.5; b.earTo = [1.1, 0]; yield* wait(.8); b.look = .3; b.lookTo = -.35; b.earTo = [0, 1.1]; yield* wait(.9); b.lookTo = .1; b.sink = .06; yield* wait(1.1);
    // the leap: straight up, over, and nose first into the leaves, where there is a vole
    b.sink = 0; let t = 0; b.stir = 1; while (t < .82) { const dt = yield; t += dt; const u = t / .82; b.air = 4 * u * (1 - u) * .85; b.tipUp = mix(.32, -.55, u); b.s += dt * 1.9; b.nodTo = -1.2 * u; } b.air = 0; this.sound.land(b.heart); b.pose = 'graze'; yield* wait(1.2); t = 0; while (t < .5) { t += yield; b.tipUp = mix(-.55, 0, ramp(0, .5, t)); } b.pose = 'up'; b.nodTo = 0; b.chew = 1.4; yield* wait(1.6); b.lookTo = this.toMe(b); yield* wait(1.4); b.lookTo = 0; b.chew = 0; b.pose = 'walk'; b.want = 1.9; yield* until(() => this.gone(b));
  }
  *boars(A) {
    const L = across(this.all, this.cam, rnd(4.6, 6), side(), { slant: .3, room: .45 }), b = this.add(A, 'boar', L, 0, { gait: 'trot' }), p = [1.6, 2.2, 2.8, 3.4, 4.0].map((d, i) => { const q = this.add(A, 'piglet', L, -d, { gait: 'trot' }); q.want = 1.55; q.phase = i * .37; return q; }); A.label = 'Wild boar with five young'; b.want = 1.55; const last = p[4], mid = this.placed(L, .05);
    yield* until(() => last.s > mid - .8); last.want = 0; last.pose = 'graze'; A.label = 'Wild boar with five young, one of them late'; yield* wait(2.6); last.pose = 'up'; last.lookTo = this.toMe(last); yield* wait(1.4); last.lookTo = 0; yield* wait(.4); last.gait = 'bound'; last.pose = 'walk'; last.want = 2.6; yield* until(() => this.gone(last)); }
  *badger(A) { const L = across(this.all, this.cam, rnd(3, 3.8), side(), { slant: .4, room: .25 }), b = this.add(A, 'badger', L, 0), stop = this.placed(L, 0); A.label = 'Badger'; b.want = .8; yield* until(() => b.s > stop); b.want = 0; b.pose = 'graze'; yield* wait(3); b.pose = 'up'; b.lookTo = this.toMe(b); yield* wait(2); b.lookTo = 0; b.pose = 'walk'; b.want = .9; yield* until(() => this.gone(b)); }
  *clash(A) {
    const L = across(this.all, this.cam, rnd(5.6, 6.6), -1, { slant: .15, room: .6 }), back = new Line(L.p.filter((_, i) => i % 8 === 0).reverse()), a = this.add(A, 'stag', L, 0), b = this.add(A, 'stag', back, 0), mid = this.placed(L, 0); A.label = 'Two stags, busy'; const gap = () => L.long - a.s - b.s - 2 * (.43 * a.k); a.want = 1.5; b.want = 1.5; b.phase = .3; this.sound.cry('roar', b.heart);
    yield* until(() => gap() < 3.2); a.want = b.want = 0; a.pose = b.pose = 'up'; yield* wait(1.8); this.sound.cry('roar', a.head); a.nodTo = .5; yield* wait(1.2); a.nodTo = 0;
    for (let k = 0; k < 4; k++) { a.B.carry.butt = [-.25, -.45, -1.35]; a.pose = b.pose = 'butt'; yield* wait(.7); a.want = b.want = 1.9; yield* until(() => gap() < 1.72, 4); this.sound.cry('clack', a.head); let t = 0; const w = k % 2 ? 1 : -1; while (t < 2.1) { t += yield; const v = w * .75 * sin(t * 2.1) + .25 * sin(t * 7), hold = (gap() - 1.72) * 2.2; a.speed = a.want = v + hold; b.speed = b.want = -v + hold; a.lookTo = .35 * sin(t * 4); b.lookTo = .35 * sin(t * 4); } a.want = b.want = -.9; a.lookTo = b.lookTo = 0; yield* wait(1); a.want = b.want = 0; a.pose = b.pose = 'up'; yield* wait(.8); }
    b.pose = 'walk'; b.want = -1.2; yield* wait(1.4); a.want = 0; b.want = -1.6; yield* until(() => this.gone(b), 9); this.sound.cry('roar', a.head); a.nodTo = .6; yield* wait(2.2); a.nodTo = 0; a.pose = 'walk'; a.want = 1.2; yield* until(() => this.gone(a)); }
  *upright(A) {
    // You have seen deer do all of this except the last part.
    const { eye, yaw } = this.cam; let best = null, top = -9; for (let k = 0; k < 40; k++) { const s = side(), a = rnd(6.5, 8), F = [cos(yaw), sin(yaw)], R = [-F[1], F[0]], w = this.cam.wide * a + 2, P = around(this.all, [[a + 1, s * w], [a + .6, s * w * .7], [a, s * w * .4], [a - .3, s * w * .2], [a - 1.2, s * .7], [a - 2.6, .3 * s], [a - 4, .1 * s], [a - 6, 0]].map(([f, r]) => [eye[0] + F[0] * f + R[0] * r, eye[2] + F[1] * f + R[1] * r]), .5), v = seen(this.all, eye, P.slice(2, 7)); if (v > top) { top = v; best = P; } }
    const L = new Line(best), b = this.add(A, 'him', L, 0), stop = L.s[24]; A.label = 'Red deer'; A.bold = true; b.want = .95; yield* until(() => b.s > stop - .5); b.want = 0; b.pose = 'graze'; yield* wait(3.2); b.chew = 1; yield* wait(1.8); b.chew = 0; b.pose = 'up'; b.lookTo = this.toMe(b); yield* wait(3); b.nextEar = 99; b.earTo = [0, 0]; b.lookTo = b.look * .4;
    this.sound.cry('creak', b.head); b.riseRate = .26; b.riseTo = 1; A.label = 'I don’t know'; yield* wait(1.2); b.lookTo = this.toMe(b) * .9; yield* wait(3.8); b.nodTo = -.12; yield* wait(1.6); b.reach = 0; b.lookTo = this.toMe(b); b.want = .72; yield* until(() => this.near(b) < 4.3, 9); b.want = 0; b.hush = true; b.lookTo = this.toMe(b); yield* until(() => !b.speed); b.breath = 0; let t = 0; while (t < 1.6) { t += yield; b.stir = max(0, b.stir - .02); }
    // It has stopped, so it isn't there. It is, though.
    this.met = true; A.frozen = true; yield* wait(6.5); A.frozen = false; b.lookTo = b.look + .5; b.nodTo = .1; yield* wait(1.4); A.frozen = true; yield* wait(4.5); A.frozen = false; b.lookTo = 0; b.want = -.8; yield* until(() => this.near(b) > 7.5, 9); A.gone = true; }
  *giant(A) {
    // Some of the trees are not trees.
    const { eye, yaw } = this.cam, s = side(), F = [cos(yaw), sin(yaw)], R = [-F[1], F[0]], far = 7.4, L = new Line([-40, -25, -10, 5, 20, 40].map(w => [eye[0] + F[0] * far - R[0] * w * s, eye[2] + F[1] * far - R[1] * w * s])), b = this.add(A, 'giant', L, 40 - 21); A.bold = A.giant = true; A.label = 'Not a tree'; b.breath = .001; b.nextEar = 99; b.want = 3.4;
    b.B.carry.peer = [-.86, -1.12, -.22]; yield* until(() => b.s > 40 - 8.25, 20); b.want = 0; b.hush = true; yield* wait(4.5); b.pose = 'peer';
    // it comes down until its nose is level with your eyes, whatever the ground is doing
    const face = function* (T, f) { let t = 0; while (t < T) { const dt = yield; t += dt; f?.(t); b.sink = clamp(b.sink + clamp((b.nose[1] - eye[1] - .3) / b.k, -.03, .03) * dt * 1.6, -.1, .34); } }, sniff = () => { this.sound.cry('sniff', b.nose); };
    yield* face(8, t => { b.lookTo = this.toMe(b) * ramp(0, 5, t); }); sniff(); this.blow(.5, yaw + PI); b.earTo = [.8, 0]; b.wink = 0; yield* face(2.4); b.nodTo = -.12; b.earTo = [0, .8]; yield* face(2.8); b.wink = 0; b.nodTo = .06; b.lookTo = b.look * .92; yield* face(1.6); sniff(); this.blow(.9, yaw + PI); yield* face(3); b.nodTo = 0; b.lookTo = 0; b.pose = 'up'; b.sink = 0; yield* wait(5); b.hush = false; b.pose = 'walk'; b.want = 3.4; yield* until(() => b.s > 40 + 17, 14); }
  *snowfall(A) { this.snow = 1; A.label = 'Snow'; A.bold = true; yield* wait(34); this.snow = 0; yield* wait(6); }

  blow(amp, way) { const { eye } = this.cam, d = [cos(way), sin(way)]; this.gust = { d, amp, at: d[0] * eye[0] + d[1] * eye[2] - 26, end: d[0] * eye[0] + d[1] * eye[2] + 34 }; this.sound.wind(amp); }
  begin(name) { const A = { name, beasts: [], held: 0, label: '' }; A.run = this[name === 'snow' ? 'snowfall' : name](A, !this.count); this.count++; this.acts.push(A); return A; }

  /** One step. cam is where the eye will be: { eye, yaw, wide, speed }. */
  step(dt, cam) {
    this.cam = cam; this.t += dt; const moving = cam.speed > .12; this.still = moving ? 0 : this.still + dt; this.stirred = clamp(this.stirred + (moving ? dt * min(1.6, cam.speed) : -dt * .8), 0, 3);
    if (moving && this.wasStill > 4 && this.met && !this.him && !this.acts.some(A => A.name === 'upright')) this.stand(); if (moving) this.wasStill = 0; else this.wasStill = this.still;
    for (const A of this.acts) {
      const hold = !A.bold && (moving && this.stirred > .25 || this.still < 1.1 && A.held > 0);
      if (hold && !A.held) for (const b of A.beasts) { b.kept = [b.want, b.pose, b.lookTo]; b.want = 0; b.pose = 'up'; b.hush = true; b.lookTo = this.toMe(b) * .8; }
      if (!hold && A.held && !A.fled) for (const b of A.beasts) if (b.kept) { [b.want, b.pose, b.lookTo] = b.kept; b.hush = false; }
      A.held = hold ? A.held + dt : 0;
      if (!A.bold && !A.fled && moving && A.beasts.length && (this.stirred > 2.5 || A.beasts.some(b => this.near(b) < 2.6 + this.stirred * .7))) { A.fled = .01; for (const b of A.beasts) { b.gait = 'bound'; b.hush = false; b.pose = 'walk'; b.want = 5.5 * min(1.1, b.k); b.tailUp = 1; } }
      if (A.fled) { A.fled += dt; if (A.fled > 7) A.gone = true; } else if (!hold && !A.gone) { if (A.run.next(dt).done) A.gone = true; }
      if (A.name === 'upright' && moving && this.met && !A.gone) { A.gone = true; this.him = A.beasts[0]; this.him.now.set(this.him.then); } // you moved, so now you can see him
      if (!A.frozen) for (const b of A.beasts) b.step(dt); else for (const b of A.beasts) b.now.set(b.then);
    }
    this.acts = this.acts.filter(A => !A.gone);
    if (this.him) this.him.now.set(this.him.then); if (this.him && (moving ? this.near(this.him) < 1.7 : this.still > 4)) this.him = null;
    if (!this.acts.length && !moving) { if ((this.rest -= dt) < 0) { const name = this.queue.shift() || pick(['hind', 'hind', 'owl', 'boars', 'hare', 'fox', 'clash', 'badger', 'snow', 'giant', 'upright']); this.begin(name); this.rest = rnd(2.2, 4); } } else if (moving) this.rest = max(this.rest, 1.3);
    // wind, and small things that fall or flutter
    if (this.gust && (this.gust.at += 9 * dt) > this.gust.end) this.gust = null; if (!this.gust && this.still > 3 && (this.nextGust -= dt) < 0) { this.blow(rnd(.4, .9), rnd(TAU)); this.nextGust = rnd(35, 70); }
    if ((this.nextBit -= dt) < 0) { this.nextBit = rnd(3, 11); if (this.bits.length < 14) this.bits.push(rnd() < .55 ? this.leaf() : this.moth()); }
    this.bits = this.bits.filter(b => b.t < b.last);
  }
  /** He waits among the trees. You only see him when you move, and he is never moving. */
  stand() { const { eye, yaw } = this.cam; for (let k = 0; k < 30; k++) { const a = yaw + side() * rnd(.1, .36), d = rnd(6.5, 10), p = [eye[0] + cos(a) * d, eye[2] + sin(a) * d]; if (this.all.some(t => t.r && hypot(wrap(t.x - p[0]), wrap(t.z - p[1])) < t.r + .6) || seen(this.all, eye, [p]) < 1) continue; const back = a + PI, b = new Quad('him', new Line([[p[0] - cos(back), p[1] - sin(back)], p, [p[0] + cos(back), p[1] + sin(back)]]), 1); b.rise = b.riseTo = 1; b.carry = [...b.B.carry.up]; b.nod = -.12; b.settle(); this.him = b; return; } }
  leaf() { const { eye, yaw } = this.cam, a = yaw + rnd(-.4, .4), d = rnd(1.6, 4.5); return { t: 0, last: 9, p: [eye[0] + cos(a) * d, eye[1] + 2.4, eye[2] + sin(a) * d], w: rnd(6), size: rnd(.05, .09), kind: 'leaf', go: (b, dt) => { b.p[1] -= dt * (.55 + .3 * sin(b.t * 4 + b.w)); b.p[0] += dt * .7 * cos(b.t * 2 + b.w); b.p[2] += dt * .5 * sin(b.t * 2.3 + b.w); b.fold = .5 + .45 * sin(b.t * 4 + b.w); const g = height(b.p[0], b.p[2]) + .02; if (b.p[1] < g) { b.p[1] = g; b.last = min(b.last, b.t); } } }; }
  moth() { const { eye, yaw } = this.cam, s = side(), a = yaw + s * .5, d = rnd(1.4, 3), way = yaw - s * PI / 2; return { t: 0, last: 12, p: [eye[0] + cos(a) * d * 1.1, eye[1] + rnd(-.4, .3), eye[2] + sin(a) * d * 1.1], w: rnd(6), size: rnd(.035, .06), kind: 'moth', go: (b, dt) => { const t = b.t, v = .45; b.p[0] += dt * (cos(way) * v + .7 * sin(t * 5.3 + b.w)); b.p[2] += dt * (sin(way) * v + .7 * sin(t * 4.1 + b.w * 2)); b.p[1] += dt * 1.1 * sin(t * 6.7 + b.w) + dt * .3 * sin(t * 1.9); b.fold = .5 + .48 * sin(t * 46); } }; }
  /** Puts the small things into the lists the scene draws: where they are, and where they will be. Returns how many. */
  fill(A, B, most, dt) {
    let n = 0; const put = (p0, q0, s0, f0, p, q, s, f) => { A.set([p0[0], p0[1], p0[2], floor(s0 / .002) + clamp(f0, 0, .98)], n * 4); B.set([p[0], p[1], p[2], floor(s / .002) + clamp(f, 0, .98)], n * 4); n++; };
    for (const b of this.bits) { const p0 = b.was || [...b.p], f0 = b.wasFold ?? .3; b.t += dt; b.go(b, dt); const p = [...b.p]; put(p0, 0, b.size, f0, p, 0, b.size, b.fold); b.was = p; b.wasFold = b.fold; }
    // snow: a box of it goes with you, and what falls out at the bottom comes in at the top
    this.fall = chase(this.fall || 0, this.snow, .25, dt); if (this.fall > .02) { const e = this.cam.eye, W = 6, H = 4.6, m = min(most - n, floor(this.fall * 480)); this.flakes ||= Array.from({ length: 520 }, () => [rnd(W * 2), rnd(H), rnd(W * 2), rnd(6), rnd(.012, .03)]); for (let k = 0; k < m; k++) { const f = this.flakes[k], y0 = f[1]; f[1] -= dt * (.75 + f[4] * 12); const at = (y, t) => { const x = f[0] + .16 * sin(t * 1.3 + f[3]), z = f[2] + .16 * sin(t * 1.1 + f[3] * 2); return [e[0] - W + ((x - e[0]) % (2 * W) + 2 * W) % (2 * W), e[1] - 2 + y, e[2] - W + ((z - e[2]) % (2 * W) + 2 * W) % (2 * W)]; }; const p0 = at(y0, this.t - dt), p1 = at(f[1], this.t); if (abs(p0[0] - p1[0]) < 1 && abs(p0[2] - p1[2]) < 1) put(p0, 0, f[4], .2, p1, 0, f[4], .2); if (f[1] < 0) f[1] += H; } }
    return n;
  }
  /** What is really in front of you, for the back of a photograph. */
  label() { const A = this.acts.find(a => a.label && (a.name === 'snow' || a.beasts.some(b => a.giant || abs(this.where(b.heart)) < 1.05))); if (A) { const b = A.beasts[0], d = b && !A.giant ? this.near(b) : 0; return A.label + (A.giant ? '' : d ? `, ${d < 10 ? d.toFixed(1) : d.toFixed(0)}\u00a0m` : ''); } if (this.him && abs(this.where(this.him.heart)) < 1) return 'Trees'; return this.bits.some(b => b.kind === 'moth') ? 'Moth' : this.bits.length ? 'A leaf' : 'Nothing'; }
}
