// What happens: supper, course by course, and what comes of it.
import { DIETS, ROLES } from './menu.js'; import { Man } from './man.js'; import { SKIES, TOP, FRONT } from './stage.js';
import { sin, cos, min, max, abs, exp, hypot, floor, PI, TAU, clamp, mix, step, add, sub, len, norm, dot, mix3, qmul, qrot, qaxis, qface, qslerp, qnorm, rng } from './math.js';
const REST = 1.50, NOSE = ROLES.indexOf('nose');
const SAY = {
  orchard: 'mostly fruit. It was a good year.', sea: 'mostly fish. He would rather you didn’t mention it.', birds: 'mostly songbirds. He is up at four.', garden: 'mostly flowers. The bees have been very understanding.',
  tea: 'mostly crockery. Hand wash only.', electric: 'mostly light bulbs. He says it was just the one.', sweets: 'mostly sweets. He has hidden the wrappers.', clocks: 'mostly clockwork. He is right twice a day.', people: 'mostly other people. They send their regards.', you: 'mostly you. You were delicious.',
};
const COURSES = ['sea', 'garden', 'tea', 'electric', 'sweets', 'birds', 'clocks', 'people', 'orchard'];
const AFTER = ['entirely himself. It hasn’t agreed with him.', 'after himself, after himself. Something has been lost.', 'after after after himself. A good likeness of something.', 'after after after after after after.'];
const ink = h => [0, 2, 4].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
const key = norm([-.52, .60, .64]);
/* light by diet: the key, two coloured edges, how much the bulbs give off */
const LIGHTS = {
  orchard: { k: [3.2, 2.7, 2.1], a: 'e8702a', b: '3a5a8a', w: .35 }, sea: { k: [2.1, 2.25, 2.3], a: '18b8c8', b: 'f0a060', w: .8 }, birds: { k: [3.2, 3.0, 2.6], a: '4aa8f0', b: 'f8a050', w: .8 }, garden: { k: [2.5, 2.3, 2.2], a: 'f040a0', b: '40d080', w: .8 }, tea: { k: [2.0, 1.95, 1.9], a: '5a80f0', b: 'f890a0', w: .7 },
  electric: { k: [.42, .32, .42], a: '7a20e0', b: '1a50f0', w: .6 }, sweets: { k: [2.4, 2.25, 2.3], a: 'f02890', b: '20c8f0', w: 1 }, clocks: { k: [3.6, 3.1, 2.4], a: '20a090', b: 'f08030', w: .7 }, people: { k: [2.5, 2.2, 2.05], a: 'f02040', b: '20c0b0', w: .9 }, you: { k: [2.0, 2.0, 2.1], a: '2060ff', b: '20e0c0', w: .8 }, himself: { k: [3.4, 3.05, 2.6], a: '6a5af0', b: 'f0a040', w: .6 },
};
export class Show {
  constructor(slots, sound) {
    this.sound = sound; this.slots = slots; this.man = new Man(slots, 'orchard'); this.man.fell = (o, p, q, s) => this.fall(o, p, q, s);
    this.t = 0; this.mode = 'painting'; this.at = 0; this.tray = []; this.bodies = []; this.meals = 0; this.fever = 0; this.old = 1; this.diet = 'orchard'; this.eaten = ['orchard']; this.next = 0; this.pointer = null; this.idle = 0; this.held = null; this.carve = 0; this.trail = 0;
    this.sky = SKIES.orchard.map(c => [...c]); this.wake = 0; this.lamp = { ...this.lampFor('orchard') }; this.r = rng(4); this.sway = [0, 0]; this.lines = null; this.ride = null; this.deep = null; this.gen = 0; this.hover = null;
  }
  lampFor(d) { const l = LIGHTS[d]; return { k: l.k, a: ink(l.a), b: ink(l.b), w: l.w }; }
  /* ── the table ── */
  lay(n) { this.places = n; }
  spot(i) { const n = this.places, gap = this.gap; return [(i - (n - 1) / 2) * gap, TOP, REST + .10 * cos((i - (n - 1) / 2) * .7)]; }
  serve(i, diet, wait = 0) { const p = this.spot(i); this.tray[i] = { i, diet, kind: DIETS[diet].one, p: [p[0], TOP + 3.4, p[2]], v: [0, 0, 0], state: 'drop', wait, hop: 0, turn: this.r() * 6, s: this.itemSize, big: diet === 'himself' ? 1.45 : 1 }; }
  course() { for (let k = 0; k < COURSES.length; k++) { const d = COURSES[this.next++ % COURSES.length]; if (d !== this.diet && !this.tray.some(x => x && x.diet === d && x.state !== 'gone')) return d; } return 'orchard'; }
  refill(wait = .3) { for (let i = 0; i < this.places; i++) if (!this.tray[i] || this.tray[i].state === 'gone') this.serve(i, this.course(), wait + i * .16); }
  /** Pointer events, in screen units -1..1 and as a ray. */
  down(ray) {
    this.poke = this.t; this.idle = 0; if (this.mode !== 'sit' && this.mode !== 'eat') return; const it = this.pick(ray);
    if (it) { this.held = it; it.state = 'held'; it.from = this.t; this.grab = 0; this.sound.pick(it.diet); return; }
    if (this.mode === 'sit') { const p = this.onPlane(ray, 1.0), m = this.man.mouth(); if (hypot(p[0] - m[0], p[1] - m[1]) < .36) return this.eatYou(); this.tweak(p); }
  }
  up() { const it = this.held; this.held = null; if (!it) return; const m = this.man.mouth(), near = hypot(it.p[0] - m[0], it.p[1] - m[1]); if (this.t - it.from < .35 || near < 1.5) this.toMouth(it); else { it.state = 'drop'; it.v = [0, 0, 0]; } }
  toMouth(it) { it.state = 'fly'; it.fly = 0; it.f0 = [...it.p]; }
  onPlane(ray, z) { const t = (z - ray.o[2]) / ray.d[2]; return add(ray.o, ray.d, t); }
  pick(ray) { let best = null, bd = .36; for (const it of this.tray) if (it && (it.state === 'rest' || it.state === 'drop')) { const c = add(it.p, [0, it.s * it.big * .9, 0]), v = sub(c, ray.o), t = dot(v, ray.d), d = len(sub(v, [ray.d[0] * t, ray.d[1] * t, ray.d[2] * t])) / max(1, it.big); if (d < max(bd, it.s * 1.15)) { if (d < bd || !best) { best = it; bd = d; } } } return best; }
  /** Pull something off his face. It grows back. */
  tweak(p) { let b = -1, bd = .3; this.slots.forEach((s, i) => { if (s.n[2] < .2 || s.p[2] < 0) return; const d = hypot(s.p[0] - p[0], s.p[1] - p[1]) - s.r * .5; if (d < bd) { bd = d; b = i; } }); if (b < 0) return; const o = this.man.fill[b]; if (!o || o.g < .9) return; const n = this.man.make(b, o.diet); n.was = o; n.at = .01; this.man.fill[b] = n; this.ow = this.t; this.sound.ow(); }
  /* ── what falls off ── */
  fall(o, p, q, s) { if (this.bodies.length > 420) this.bodies.shift(); const r = this.r; this.bodies.push({ kind: o.kind, p: [...p], v: [s.n[0] * 1.2 + (r() - .5) * .9, .6 + r() * 1.1, s.n[2] * 1.1 + r() * .7], q, w: [(r() - .5) * 9, (r() - .5) * 9, (r() - .5) * 9], s: o.s, hue: o.hue, lum: o.lum, life: 0, seed: s.odd }); if (r() < .3) this.sound.pop(o.diet, s.p[1]); }
  crumbs(kind, n, hue = 0) { const m = this.man.mouth(), r = this.r; for (let i = 0; i < n; i++) this.bodies.push({ kind, p: [m[0] + (r() - .5) * .3, m[1], m[2] + .15], v: [(r() - .5) * 2.2, .6 + r() * 1.6, .7 + r() * 1.4], q: [0, 0, 0, 1], w: [r() * 14, r() * 14, 0], s: .022 + r() * .035, hue, lum: 1, life: 0, seed: r(), crumb: 1 }); }
  tumble(dt) {
    let hits = 0;
    for (const b of this.bodies) { b.life += dt; const v = b.v, p = b.p, r = b.s * .55; v[1] -= 9 * dt; for (let i = 0; i < 3; i++) p[i] += v[i] * dt; if (this.suck) { const m = this.man.mouth(), d = sub(m, p), l = len(d); for (let i = 0; i < 3; i++) v[i] += d[i] / l * 40 * dt; if (l < .35) b.life = 99; }
      if (p[1] < TOP + r && p[1] > TOP - .3 && p[2] < FRONT && p[2] > .3 && v[1] < 0) { p[1] = TOP + r; if (v[1] < -1.4 && hits++ < 2) this.sound.clack(b.kind, min(1, -v[1] / 6) * min(1, b.s * 4)); v[1] *= -.38; v[0] *= .8; v[2] = v[2] * .8 + .35; b.w = b.w.map(w => w * .7); }
      const w = b.w, l = hypot(...w); if (l > .01) b.q = qnorm(qmul(qaxis([w[0] / l, w[1] / l, w[2] / l], l * dt), b.q)); }
    this.bodies = this.bodies.filter(b => b.p[1] > -5 && b.life < (b.crumb ? 1.6 : 5));
  }
  /* ── supper ── */
  bite(it) {
    it.state = 'gone'; this.meal = it.diet; this.mealKind = it.kind; this.mode = 'eat'; this.at = 0; this.chews = 0; this.turned = false; this.meals++; this.idle = 0; this.sound.bite(it.diet); this.crumbs(it.kind, 7);
    if (!this.eaten.includes(it.diet)) this.eaten.push(it.diet);
  }
  eatYou() { if (this.ride) return; this.mode = 'you'; this.at = 0; this.meals = 0; this.sound.inhale(); this.held = null; }
  title(a, b) { this.lines = [a, b]; this.carve = 0; this.newLines = true; }
  labelFor(d) { if (d === 'himself') return ['Portrait of a portrait' + ' of a portrait'.repeat(min(this.gen - 1, 2)) + (this.gen < 3 ? ' of a gentleman' : ''), AFTER[min(this.gen - 1, AFTER.length - 1)]]; return ['Portrait of a gentleman', SAY[d]]; }
  /** The nose of a him is a smaller him: where that one stands. */
  nest() { const s = this.slots.find(s => s.role === NOSE), S = 2.15, k = .47 / S, q = this.man.headQ, p = this.man.bend([s.p[0], s.p[1] - .04, s.p[2] + .16], 0, 1, q); return { p: add(p, qrot(q, [0, .10, 0])), q, s: k }; }
  update(dt) {
    this.t += dt; this.at += dt; const T = this.t, a = this.at, man = this.man, want = { open: 0, side: 0, brow: 0, frown: 0, smile: .12, puffL: 0, puffR: 0, lick: 0, squint: 0, yaw: 0, pitch: 0, roll: .02 * sin(T * .7), shut: 0 };
    let target = this.pointer ? this.onPlane(this.pointer, 2.6) : [sin(T * .6) * 1.6, -.2 + cos(T * .43) * .5, 7]; man.shake *= exp(-dt * 6); this.suck = false;
    const m = man.mouth();
    if (this.mode === 'painting') {
      // For a few seconds he is only a picture. Then the eyes.
      const look = step(1.7, 2.0, a); target = mix3([-1.4, .5, 7], target, look); want.smile = 0; man.nextBlink = a < 2.9 ? 9 : min(man.nextBlink, .02); this.old = 1 - step(3.0, 5.2, a) * .97; this.still = a < 3.0;
      if (a > 3.4 && !this.tray.length) { this.refill(0); } if (a > 3.0) want.brow = .7 * step(3, 3.4, a); if (a > 5.4) { this.mode = 'sit'; this.at = 0; }
    } else { this.still = false; this.old = max(0, this.old - dt * .02); }
    if (this.mode === 'sit') {
      this.idle += dt; const it = this.held || this.hover; if (it) { target = add(it.p, [0, .2, .2]); const d = hypot(it.p[0] - m[0], it.p[1] - m[1]); want.brow = .8; want.smile = .5; if (this.held) want.open = step(2.3, .7, d) * 1.05; else if (this.idle > 1) want.lick = max(0, sin(T * 3)) * .6; }
      else if (this.pointer && !this.touch) { const p = this.onPlane(this.pointer, 1), d = hypot(p[0] - m[0], p[1] - m[1]); if (d < .5) { want.open = .62; want.squint = .5; want.frown = .5; this.nearMouth = true; } else this.nearMouth = false; }
      if (this.ow && T - this.ow < .7) { want.shut = T - this.ow < .35 ? .9 : 0; want.frown = 1; want.open = .35 * step(.7, .2, T - this.ow); man.shake = .5; }
      // Nobody is feeding him, so he chooses for himself.
      const wait = this.meals ? 6.5 : 7.5; if (!this.held && this.idle > wait - 2.2) { const c = this.fancy ||= this.choose(); if (c && c.state === 'rest') { target = c.p; want.brow = .9; want.lick = max(0, sin(T * 5)) * .8; c.hop = max(c.hop, .3); if (!this.growled) { this.growled = true; this.sound.hungry(); } if (this.idle > wait) { this.toMouth(c); this.fancy = null; this.growled = false; this.idle = 0; } } else this.fancy = null; }
      if (this.meals >= 6 && a > 2.2) this.eatYou();
    }
    if (this.mode === 'eat') {
      const c = this.meal; target = a < 2.6 ? [sin(T * .9) * 2, .3, 5] : [0, 0, 8];
      if (a < 2.4) { const f = sin((a - .12) * 14.2), open = a < .12 ? .8 : max(0, f) * .34; want.open = open; want.side = sin(a * 7.1) * .9; want.puffL = max(0, sin(a * 7.1)) * step(.1, .4, a); want.puffR = max(0, -sin(a * 7.1)) * step(.1, .4, a); want.brow = .5 + .4 * sin(a * 14); want.squint = .35; const n = floor((a - .12) * 14.2 / TAU); if (n > this.chews) { this.chews = n; man.shake = 1; this.crumbs(this.mealKind, 3); this.sound.chew(c); } }
      else if (a < 3.3) { want.frown = step(2.4, 2.7, a) * .6; want.pitch = -.10; want.squint = .6; if (man.gulp < 0 && !this.gulped) { man.gulp = 0; this.gulped = true; this.sound.gulp(); } }
      else { this.gulped = false; want.brow = 1.3; want.open = .28 * step(3.3, 3.5, a) * step(5.4, 4.8, a); want.shut = 0; man.shake = max(man.shake, .55 * step(5.4, 4.2, a)); if (!this.turned) this.turn(c); if (a > 5.0) { want.smile = .9; want.brow = .5; } if (a > (c === 'himself' ? 13 : 5.9)) { this.mode = 'sit'; this.at = 0; this.idle = 0; this.refill(.1); } }
    }
    if (this.mode === 'you') {
      // The last course.
      target = [0, 0, 8]; want.brow = 1.2 * step(0, .6, a); want.frown = .7 * step(1.2, 1.8, a); want.smile = .8 * step(1.4, .2, a); want.lick = a < 1.3 ? max(0, sin(a * 6)) : 0; want.open = step(1.3, 2.1, a) * 1.75; want.pitch = -.05; this.suck = a > 1.5; if (a > 1.6) man.shake = .7;
      if (this.suck) for (const it of this.tray) if (it && it.state !== 'gone') { const d = sub(m, it.p), l = len(d); it.state = 'sucked'; it.v = it.v.map((v, i) => v + d[i] / l * 26 * dt); it.p = add(it.p, it.v, dt); if (l < .4) it.state = 'gone'; }
      if (a > 3.5) { this.mode = 'gullet'; this.at = 0; this.tray.forEach(x => x && (x.state = 'gone')); this.bodies = []; this.ride = { seed: floor(this.r() * 1e6) }; this.sound.ride(true); this.was = this.diet; this.swallowed(); }
    } else if (this.mode === 'gullet' && a <= 11) { if (floor(a * 1.08) !== this.gl) { this.gl = floor(a * 1.08); this.sound.gurgle(); } }
    else if (this.mode === 'gullet') { this.mode = 'out'; this.at = 0; this.ride = null; this.rides = (this.rides || 0) + 1; this.title(...this.labelFor('you')); this.sound.ride(false); }
    else if (this.mode === 'out') { want.open = 1.75 * step(1.6, .5, a); want.brow = 1; want.shut = a > 1.9 && a < 2.1 ? 1 : 0; want.smile = step(2.2, 3, a); if (a > 3.6) { this.mode = 'sit'; this.at = 0; this.idle = 0; this.serve(floor((this.places - 1) / 2), 'himself', .2); this.refill(.4); } }
    // How far down into himself the picture has gone.
    if (this.deep) { const d = this.deep; d.t += dt; if (d.t > d.out) { this.deep = null; const o = man.fill[this.noseAt]; if (o.kind === 'him') { o.g = .72; o.v = 5; } } }
    const steer = this.pointer && this.mode !== 'gullet' ? this.pointer.xy : [sin(T * .31) * .5, sin(T * .23) * .3]; this.sway = [mix(this.sway[0], steer[0], 1 - exp(-dt * 2)), mix(this.sway[1], steer[1], 1 - exp(-dt * 2))];
    want.yaw += clamp(target[0] * .10, -.34, .34) + .05 * sin(T * .5); want.pitch += clamp(-(target[1] + .2) * .10, -.12, .22);
    if (!this.still) man.update(dt, want, target); else { for (let i = 0; i < 3; i++) man.look[i] += (target[i] - man.look[i]) * (1 - exp(-dt * 7)); man.nextBlink = .3; }
    const lv = [0, 0, .10, .22, .40, .62, .85][min(6, this.meals)], goal = max(this.mode === 'you' || this.mode === 'gullet' ? 1 : lv, this.gen ? min(.7, .30 + .12 * this.gen) * (this.diet === 'himself' ? 1 : .6) : 0) * (this.calm ? .25 : 1); this.fever += (goal - this.fever) * (1 - exp(-dt * .5)); man.fever = this.fever; man.gen = this.diet === 'himself' ? this.gen : 0;
    this.trail += ((this.mode === 'gullet' ? .42 : this.fever > .55 ? .50 + this.fever * .25 : 0) - this.trail) * (1 - exp(-dt * .9)); if (this.trail < .03 || this.calm) this.trail = 0;
    if (!this.recipeNow || (this.tick = (this.tick || 0) + dt) > .5) { this.tick = 0; this.recipeNow = man.recipe(); }
    this.items(dt, m); this.tumble(dt); this.weather(dt); this.carve = min(1.15, this.carve + dt * .55);
  }
  swallowed() { this.diet = 'you'; this.man.slots.forEach((s, i) => { this.man.fill[i] = this.man.make(i, 'you'); this.man.fill[i].g = 1; }); this.meals = 0; }
  turn(d) {
    this.turned = true; if (d === 'himself') { this.gen++; this.deep = { t: 0, out: 9.2 }; this.inner = { fill: this.man.fill.map(o => ({ ...o, g: 1, v: 0, at: 0 })), diet: this.diet }; this.man.gen = this.gen; this.man.slots.forEach((s, i) => { const o = this.man.make(i, 'himself'); o.g = 1; if (this.gen > 1 && s.role < 10 && s.odd > 1 - .07 * this.gen) { const e = this.man.make(i, 'orchard'); e.g = 1; this.man.fill[i] = e; } else this.man.fill[i] = o; }); this.inner.outer = [...this.man.fill]; this.sound.deep(); }
    else { this.man.become(d, .84 - .1 * this.r()); this.sound.turn(d); }
    this.diet = d; this.title(...this.labelFor(d)); this.meals = d === 'himself' ? 1 : this.meals;
  }
  items(dt, m) {
    for (const it of this.tray) { if (!it || it.state === 'gone' || it.state === 'sucked') continue; const home = this.spot(it.i); it.s = this.itemSize;
      if (it.state === 'drop') { if (it.wait > 0) { it.wait -= dt; continue; } it.v[1] -= 13 * dt; it.p = add(it.p, it.v, dt); it.p[0] += (home[0] - it.p[0]) * min(1, dt * 7); it.p[2] += (home[2] - it.p[2]) * min(1, dt * 7); if (it.p[1] < TOP) { it.p[1] = TOP; if (it.v[1] < -1.2) { this.sound.clack(it.kind, .6); it.v[1] *= -.33; } else { it.state = 'rest'; it.v = [0, 0, 0]; } } }
      else if (it.state === 'rest') { const k = 1 - exp(-dt * 9); it.p = [mix(it.p[0], home[0], k), it.p[1], mix(it.p[2], home[2], k)]; const wave = max(0, sin(this.t * 1.6 - it.i * .55)) ** 14 * .10 * (this.mode === 'sit' ? 1 : 0); it.hop = max(0, it.hop - dt); it.p[1] = mix(it.p[1], TOP + (it === this.hover ? .16 : wave) + abs(sin(it.hop * 12)) * .16, 1 - exp(-dt * 16)); }
      else if (it.state === 'held') { const p = this.pointer ? this.onPlane(this.pointer, 1.9) : it.p, k = 1 - exp(-dt * 18); p[1] -= it.s * .8; it.p = mix3(it.p, p, k); if (this.t - it.from > .25 && hypot(it.p[0] - m[0], it.p[1] + it.s * .5 - m[1]) < .42 && this.canEat()) { this.held = null; this.toMouth(it); it.fly = .45; } }
      else if (it.state === 'fly') {
        if (!this.canEat()) { it.p = mix3(it.p, [m[0] + sin(this.t * 2) * .2, m[1] - .75, 2.1], 1 - exp(-dt * 5)); it.f0 = [...it.p]; it.fly = 0; continue; }
        it.fly += dt / .62; const f = min(1, it.fly), e = f * f * (3 - 2 * f), arc = sin(PI * f) * .45; it.p = mix3(it.f0, [m[0], m[1] - .12, m[2] - .10], e); it.p[1] += arc * .5; it.p[2] += arc * .9; this.man.face.open = max(this.man.face.open, step(.15, .7, f) * 1.15); this.idle = 0; if (f >= 1) this.bite(it);
      }
      it.turn += dt * (it.state === 'fly' ? 7 : it.state === 'held' ? 1.5 : .35);
    }
  }
  /** What he would have if it were up to him: himself, given the chance. */
  choose() { const r = this.tray.filter(x => x?.state === 'rest'); return r.find(x => x.diet === 'himself') || r[(this.meals * 2) % (r.length || 1)]; }
  canEat() { return this.mode === 'sit' || this.mode === 'eat' && this.at > 5.2 && this.meal !== 'himself'; }
  /** The light and the paper drift towards whatever he has become. */
  weather(dt) { const l = this.lampFor(this.diet), k = 1 - exp(-dt * 1.1), L = this.lamp; for (const n of ['k', 'a', 'b']) L[n] = mix3(L[n], l[n], k); L.w += (l.w - L.w) * k; SKIES[this.diet].forEach((c, i) => { this.sky[i] = mix3(this.sky[i], c, k); }); const w = this.mode === 'painting' ? 0 : min(1, (this.meals || this.gen || this.rides || this.mode === 'you' ? 1 : 0) * (.55 + this.fever * .6) * (.6 + .5 * l.w)); this.wake += (w - this.wake) * (1 - exp(-dt * .6)); }
  /** Puts everything on the stage for this frame and returns how to look at it. */
  draw(stage, view) {
    const T = this.t, man = this.man, a = this.at, asp = view.w / view.h, L = this.lamp, clock = this.clock();
    if (this.mode === 'gullet') return this.gullet(stage, view, L, clock);
    // The usual seat: far enough back for the whole of him and the ledge, whatever the window's shape.
    const tall = clamp((1.12 - asp) / .6), half = max(2.66, 1.62 / asp), th = Math.tan(13 * PI / 180), dist = half / th, cy = mix(-.60, -.60 - (half - 2.66) * .30, tall); let eye = [this.sway[0] * .75, cy + .62 + this.sway[1] * .35, dist], at = [0, cy, 0], near = .4, far = 40, shadow = { at: [0, -.3, .4], r: 3.1 }, fade = this.mode === 'eat' && this.meal === 'himself' && a < 3.3 ? step(3.0, 3.28, a) : 0, ledge = true, ao = .16, up = [.012 * sin(T * .4) * this.fever * 3, 1, 0], fog = { d: 0, from: 0, col: [0, 0, 0] };
    const nests = []; let emitMen = [{ base: null, fill: man.fill, skip: -1 }];
    // While he is made of himself, his nose is a whole him, and that one's nose is as well.
    const nose = man.fill[this.noseAt ??= this.slots.findIndex(s => s.role === NOSE)], N1 = this.nest(), N2 = { p: add(N1.p, qrot(N1.q, N1.p), N1.s), q: qmul(N1.q, N1.q), s: N1.s * N1.s };
    if ((nose.at > 0 ? nose.was : nose).kind === 'him' && this.deep) emitMen = [{ base: null, fill: man.fill, skip: NOSE }, { base: N1, fill: this.inner.outer, skip: NOSE }, { base: N2, fill: this.inner.fill, skip: -1, diet: this.inner.diet }];
    if (this.mode === 'you') { const k = step(.2, 1.7, a) * .32 + (a > 1.9 ? (a - 1.9) / 1.6 : 0) ** 2.6 * .68, m = man.mouth(), end = [0, m[1] + .02, .35], e = min(1, k); eye = mix3(eye, end, e); at = mix3(at, add(m, [0, 0, -1.2]), min(1, k * 1.5)); near = mix(.4, .02, min(1, k * 1.3)); fade = step(3.15, 3.5, a); up = [sin(a * 1.4) * .25 * k, 1, 0]; if (k > .5) ledge = eye[2] > FRONT + .2; }
    if (this.mode === 'out') { const k = step(0, 2.6, a), m = man.mouth(), e = k ** 1.6; eye = mix3([0, m[1] + .02, .35], eye, e); at = mix3(add(m, [0, 0, -1.2]), at, e); near = mix(.02, .4, e); fade = step(.5, .05, a); up = [sin((1 - k) * 2) * .3, 1, 0]; ledge = eye[2] > FRONT + .3; }
    if (this.deep) {
      // Three of him, each the nose of the next, and the camera backing out through all of them.
      const d = this.deep, z = d.t < 1.0 ? 0 : step(1.2, 8.6, d.t); const level = 2 * (1 - z), s = N1.s ** level;
      const f = level >= 1 ? level - 1 : level, c0 = level >= 1 ? N1 : { p: [0, 0, 0], q: [0, 0, 0, 1], s: 1 }, c1 = level >= 1 ? N2 : N1; const g = (1 - N1.s ** f) / (1 - N1.s), p = mix3(c0.p, c1.p, g), q = qslerp(c0.q, c1.q, step(0, 1, f)); const home = v => add(p, qrot(q, v), s); eye = home(eye); at = home(at); up = qrot(q, [sin(z * PI * 2) * .22, 1, 0]); near = .4 * s; far = 40; shadow = { at: home(shadow.at), r: shadow.r * s * 1.05 }; ao = .16 * s; ledge = level < .75;
fade = max(fade, step(.45, .05, d.t)); this.trail = max(this.trail, .35 * sin(PI * z));
    }
    stage.begin({ eye, at, up, th, near, far, margin: this.deep ? .1 : 1.2, fine: this.deep ? 46 : 34, crowd: this.deep ? 34 : 20 });
    for (const m of emitMen) { const f = man.fill; man.fill = m.fill; man.draw(stage.emit, m.base, m.skip); man.fill = f; nests.push({ p: m.base?.p || [0, 0, 0], q: m.base?.q || [0, 0, 0, 1], s: m.base?.s || 1, jaw: man.jawAngle, head: man.headQ, col: DIETS[m.diet || this.diet].core }); }
    if (ledge) { for (const it of this.tray) if (it && it.state !== 'gone' && !(it.wait > 0)) { const inMouth = it.state === 'fly' ? step(.62, 1, it.fly) : 0, s = it.s * it.big * mix(1, .55, inMouth), tilt = it.state === 'rest' || it.state === 'drop' ? 0 : .25; stage.emit(it.kind, [it.p[0], it.p[1] - s * stage.low[it.kind], it.p[2]], qmul(qaxis([1, 0, 0], tilt), qaxis([0, 1, 0], sin(it.turn) * .7)), s, 0, (it === this.hover ? 1.25 : 1.08) * (it.big > 1 ? 1.5 : 1), .37); } }
    for (const b of this.bodies) stage.emit(b.kind, b.p, b.q, b.s * step(5, 4.4, b.life) * (b.crumb ? step(1.6, 1.1, b.life) : 1), b.hue, b.lum, b.seed);
    const pulse = this.diet === 'electric' ? .8 + .2 * sin(T * 2.1) : 1, dim = this.mode === 'painting' ? .92 : 1;
    const skyc = mix3([.24, .20, .19], this.sky[2], .25 + .3 * this.wake), gnd = mix3([.07, .04, .03], this.sky[1], .3 * this.wake + .1), rim = .5 + 2.0 * this.wake;
    if (this.diet === 'electric') { const g = .55 * min(1, .9 / L.k[0]); for (let i = 0; i < 3; i++) { skyc[i] += [.62, .50, .66][i] * g; gnd[i] += [.4, .3, .45][i] * g; } }
    const focus = [.5, .5 - cy / half * .5], boxW = asp < .9 ? half * asp * .72 : min(1.5, half * asp * .66), boxH = boxW * stage.text.height / stage.text.width;
    return stage.end({ time: T, light: { key, keyCol: L.k.map(v => v * dim), sky: skyc, ground: gnd, rimA: L.a.map(v => v * rim * 2.2), rimB: L.b.map(v => v * rim * 2.0), shade: true, glow: 1.9 * pulse }, men: nests, shadow, coarse: !!this.deep, clock, fever: this.fever, fog, ao,
      sky: { colours: this.sky, wake: this.wake, comb: .3 + this.fever, gain: 1 }, ledge: ledge && { box: [0, TOP - (asp < .9 ? .20 : .10) - boxH * (asp < .9 ? 1 : .86), boxW, boxH], carve: this.carve, a: [.27, .19, .145], b: [.46, .355, .29] }, focus, old: this.old, trail: this.trail, fade, exposure: .66, bloom: this.diet === 'electric' ? .17 : .06 });
  }
  clock() { const d = new Date(), h = d.getHours() % 12 + d.getMinutes() / 60; return [TAU * (d.getMinutes() / 60 + d.getSeconds() / 3600) , TAU * h / 12, 0, 0]; }
  /** Down. Everything he has ever eaten is still in here. */
  gullet(stage, view, L, clock) {
    const a = this.at, asp = view.w / view.h, C = z => [sin(z * .33) * 1.15 + sin(z * .13) * .6, cos(z * .27) * .95 - .95, -z], z = a * 1.5 + a * a * .20, eye = C(z), ahead = C(z + 1.3), roll = this.calm ? 0 : sin(a * .5) * 1.4; const f = norm(sub(ahead, eye)), side = norm([f[2] * -1, 0, f[0]]), up = add([cos(roll) * 0, cos(roll), 0], side, sin(roll));
    stage.begin({ fine: 46, eye, at: ahead, up, th: .78 / min(1, asp * 1.2), near: .03, far: 60, margin: 1.2 });
    const menu = this.eaten.filter(d => d !== 'himself'), GAP = .40, i0 = floor((z - .6) / GAP), n = 58, SEED = this.ride.seed;
    for (let i = i0; i < i0 + n; i++) { const zz = i * GAP, c = C(zz), t = norm(sub(C(zz + .1), c)), u = norm([t[2], 0, -t[0]]), v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], sq = max(0, sin(zz * 1.25 - a * 3.4)) ** 5, R = (1.18 + .16 * sin(zz * .9)) * (1 - .40 * sq), ring = 11, spin = i * .285 + a * .12;
      const D = DIETS[menu[floor(zz / 3.6 + 40) % menu.length]];
      for (let j = 0; j < ring; j++) { const h = Math.abs(sin(i * 12.9898 + j * 78.233 + SEED) * 43758.5453) % 1, h2 = (h * 91.7) % 1, b = spin + j / ring * TAU + (h - .5) * .25, e = [u[0] * cos(b) + v[0] * sin(b), u[1] * cos(b) + v[1] * sin(b), u[2] * cos(b) + v[2] * sin(b)], p = add(add(c, e, R * (1 + .08 * h2)), t, (h2 - .5) * GAP); const eyeish = h2 < .13, spec = eyeish ? D.roles.eye : h < .4 ? D.roles.big : h < .7 ? D.roles.mid : D.roles.hairBig, ks = spec[0].split(' '), kind = ks[floor(h2 * 31) % ks.length], s = (.27 + .11 * h) * (1 + sq * .2);
        const q = eyeish ? qface(sub(eye, p)) : qmul(qface([-e[0], -e[1], -e[2]], t), qaxis([0, 0, 1], h * 6 + sin(a + h * 9) * .4)); stage.emit(kind, p, q, s, (h2 - .5) * .8 + sin(zz * .4 + a * .5) * .5, 1.1, h); } }
    const p1 = this.sky[floor(a * .33) % 5], glow = mix3([.30, .01, .06], this.sky[2], .35), lightAt = norm(add([f[0] * -.55, f[1] * -.55, f[2] * -.55], [sin(a * 1.3) * .5, .55, 0])), out = step(10.0, 11, a);
    return stage.end({ time: this.t, light: { key: lightAt, keyCol: [2.3, 2.0, 1.9], sky: mix3([.34, .07, .12], this.sky[3], .3), ground: mix3([.16, .01, .06], this.sky[4], .3), rimA: this.sky[2].map(v => v * 3), rimB: this.sky[3].map(v => v * 2), shade: false, glow: 1.8 }, men: [], shadow: { at: eye, r: 3 }, clock, fever: this.calm ? .2 : 1, fog: { d: .24, from: 1.6, col: glow.map(v => v * .30) }, ao: .2, sky: null, ledge: null, focus: [.5, .5], old: 0, trail: this.trail, fade: max(step(.5, 0, a), out), exposure: .80, bloom: .07 });
  }
}
