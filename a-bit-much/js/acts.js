// The courtship. She says something, and he does whatever he thinks that meant.
import { clamp, mix, smooth, mix3, rng, norm, cross, dot, TAU } from './gl.js';

const EASE = {
  io: x => x * x * (3 - 2 * x), in: x => x * x * x, out: x => 1 - (1 - x) ** 3, line: x => x,
  back: x => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2,
};

export const LINES = ['Go on, then.', 'And?', 'Mm. Is that all of it?', 'I’ve seen bigger.', 'So it’s more of you.', 'It’s a bit much.', 'Is that for me?'];

export class Story {
  constructor(s, ctx) {
    Object.assign(this, ctx); this.s = s;
    this.tweens = []; this.timers = []; this.act = 0; this.cued = null; this.ui = null; this.sound = null;
    this.hue = f => this.hueOf(f); this.glow = f => this.glowOf(f);
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.henLook = 0; this.henPeck = true; this.beat = 0; this.grain = null; this.pulse = 0;
    this.open();
  }

  /* ── time ── */
  to(o, k, v, dur, delay = 0, ease = 'io') {
    this.tweens = this.tweens.filter(t => t.o !== o || t.k !== k || t.t0 < this.s.t + delay && t.on === undefined && t.t0 > this.s.t);
    this.tweens.push({ o, k, v, t0: this.s.t + delay, dur, ease: EASE[ease] });
  }
  after(d, fn) { this.timers.push({ t: this.s.t + d, fn }); }
  step(dt) {
    const { s } = this;
    for (const x of this.timers.filter(x => x.t <= s.t)) { this.timers.splice(this.timers.indexOf(x), 1); x.fn(); }
    this.tweens = this.tweens.filter(w => {
      if (s.t < w.t0) return true;
      if (w.on === undefined) { const a = w.o[w.k]; w.on = Array.isArray(a) ? [...a] : a; }
      const u = clamp((s.t - w.t0) / w.dur), e = w.ease(u);
      w.o[w.k] = Array.isArray(w.v) ? w.v.map((v, i) => mix(w.on[i], v, e)) : mix(w.on, w.v, e);
      return u < 1;
    });
    this.live(dt);
    this.fall(dt); this.pulse = s.waveAmt > .01 ? this.beatNow() : 0;
    if (s.dive) this.plunge(dt);
  }

  /* ── what they do when nobody has told them to do anything ── */
  live(dt) {
    const { s, cock, hen } = this, t = s.t, h = hen.pose, c = cock.pose;
    // hens look at things in jerks
    if ((this.beat -= dt) < 0) {
      this.beat = .5 + this.rand() * 1.6;
      this.henLook = this.henMood === 'him' ? -.05 + this.rand() * .25 : this.henMood === 'away' ? -1.3 + this.rand() * .5 : (this.rand() - .5) * 1.5;
      this.henTilt = (this.rand() - .5) * 1.4;
      this.cockLook = this.cockMood === 'hen' ? -.55 + this.rand() * .2 : (this.rand() - .5) * .5;
      if (this.rand() < .3) this.henBlink = .16;
    }
    const jerk = Math.min(1, dt * 16);
    h.look += ((h.peck > .3 ? 0 : this.henLook) - h.look) * jerk; h.tilt += ((this.henTilt ?? 0) - h.tilt) * jerk;
    c.look += ((this.cockLook ?? 0) - c.look) * jerk;
    this.henBlink = (this.henBlink ?? 0) - dt; h.blink = this.henBlink > 0 ? 1 : 0;
    if (this.henPeck) {
      const u = (t * .19 + .32) % 1, down = smooth(.02, .09, u) * smooth(.56, .50, u);
      const jab = u > .1 && u < .5 ? Math.max(0, Math.sin(t * 13)) ** 6 * Math.max(0, Math.sin(t * 2.1)) : 0;
      h.peck += (down * (.93 + jab * .09) - h.peck) * Math.min(1, dt * 12);
    } else if (!this.henBusy) h.peck += (0 - h.peck) * Math.min(1, dt * 7);
    s.glowCol = [.16, .13, .05].map((v, i) => v * s.shine * (1 + .3 * Math.sin(t * .8 + i)));
  }

  /** The beat of the big tune, for the light to keep time with. */
  beatNow() { const x = this.s.t - this.c0 - .17, b = 60 / 88; return x < 0 ? 0 : Math.exp(-(x % b) / b * 4) * (x > b * 16 ? 1 : .35); }

  /* ── colour that travels outwards through him ── */
  hueOf(f) { const { s } = this; return s.hue + s.waveAmt * (.55 + .45 * Math.sin((s.t - this.c0) * .30 - 1.2)) * (1.9 * Math.sin(f.ke * .42 - s.t * 1.25) + .8 * Math.sin(f.ang * 6 + s.t * .8)); }
  glowOf(f) { const { s } = this; return s.waveAmt * (.06 + 1.5 * Math.max(0, Math.sin(f.ke * .7 - s.t * 2.6)) ** 7 + this.pulse * 1.2) + (this.flash ?? 0) * Math.exp(-(((f.ke - this.front) / 1.6) ** 2)); }

  /** Somebody has spoken. */
  say() {
    if (this.cued === null) return;
    const n = this.cued; this.cued = null; this.ui?.clear(); this.sound?.cluck(n);
    [this.fan, this.eyes, this.grow, this.dive, this.cosmos, this.enough, this.accept][n].call(this);
    this.act = n + 1;
  }
  cue(n, delay) { this.after(delay, () => { this.cued = n; this.ui?.cue(LINES[n], n); }); }

  /* ── 0: a garden ── */
  open() {
    const { s, cock, hen, train } = this;
    this.rand = rng(99); this.tweens = []; this.timers = []; this.act = 0; this.cued = null; this.grain = null; this.flash = 0; this.front = 0; this.pulse = 0; this.c0 = 0; this.orbit = 0;
    Object.assign(s, {
      raise: 0, spread: 0, arc: .6, rows: 7, flow: 0, flowing: 0, lids: 0, flutter: 0, waveAmt: 0, hue: 0, spin: null, bloom: null, bloomAmt: 0, spinAmt: 0, lidWave: 0, gain: .62, amb: [.10, .12, .16], key: [1.5, 1.35, 1.1], glow: .055, exposure: 1.2, vignette: .45, shine: .3,
      dark: 0, lift: 1, lamp: .16, grass: 1, eye: [0, .66, 5.05], at: [0, .70, 0], fov: .4, shake: 0, par: 1, roll: 0, heavens: 0, travel: 0, dive: null, wind: 1, mirror: 0, shade: 1, birdFade: 1, birdHue: 0,
    });
    Object.assign(cock.pose, { pos: [.12, 0, 0], yaw: -1.12, proud: 0, wings: 0, puff: .1, peck: 0, sleepy: 0, stub: 0, stride: 0, step: 0, scale: 1 });
    Object.assign(hen.pose, { pos: [-1.05, 0, 1], yaw: 1.72, peck: 0, sleepy: 0, puff: .1, stride: 0, step: 0, stub: 0 });
    for (const f of train.feathers) { f.loose = false; f.fall = null; f.x = f.vx = f.z = f.vz = 0; f.lid = 0; }
    this.henMood = 'ground'; this.henPeck = true; this.henBusy = false; this.cockMood = 'hen';
    this.place();
    this.after(1.1, () => this.ui?.note('You are the hen.'));
    this.cue(0, 4.4);
  }
  /** From the top. */
  again() { const { s } = this; this.to(s, 'fade', 0, .7); this.after(.75, () => { this.open(); s.fade = 0; this.to(s, 'fade', 1, 1.2); }); }
  /** Keeps the hen inside the picture whatever its shape. */
  place() {
    if (this.act > 5) return;
    const a = innerWidth / innerHeight, half = Math.tan(.2) * Math.max(1, 1.16 / a) * a * 3.45;
    this.hen.pose.pos[0] = -clamp(half - .40, .50, 1.12);
  }

  /* ── 1: the sensible amount ── */
  fan() {
    const { s, cock, train } = this;
    this.henPeck = false; this.henMood = 'him'; this.cockMood = 'hen';
    this.to(cock.pose, 'yaw', 0, 1.3); this.to(cock.pose, 'pos', [0, 0, 0], 1.3); this.to(cock.pose, 'stride', .55, .2); this.to(cock.pose, 'step', 9, 1.3, 0, 'line'); this.to(cock.pose, 'stride', 0, .3, 1.2);
    this.to(cock.pose, 'proud', 1, 1.1, .5); this.to(cock.pose, 'wings', 1, .9, .7); this.to(cock.pose, 'puff', .55, 1, .6);
    this.to(s, 'raise', 1, 1.45, 1.0, 'back'); this.to(s, 'spread', 1, 1.9, 1.75, 'back');
    this.to(s, 'flutter', 1.3, .4, 1.6); this.to(s, 'flutter', 0, 1.3, 3.3);
    this.to(s, 'gain', 1.12, 1.8, 1.5); this.to(s, 'shine', 1, 1.8, 1.5); this.to(s, 'lift', .34, 2.2, 1.2);
    this.to(s, 'eye', [0, .62, 5.05], 3, .4); this.to(s, 'at', [0, .685, 0], 3, .4);
    this.after(1.0, () => this.sound?.rise());
    this.after(1.8, () => { this.sound?.fan(); for (const f of train.feathers) { f.vx += f.ang * 1.1; f.vz -= 1.2; } });
    this.after(2.6, () => { this.front = -8; this.flash = 1.1; this.to(this, 'front', 12, 1.5, 0, 'line'); this.to(this, 'flash', 0, .5, 1.4); });
    this.after(4.6, () => this.shiver());
    this.after(6.0, () => { this.henPeck = true; this.henMood = 'ground'; });
    this.cue(1, 6.2);
  }
  shiver(a = 1) { const { s } = this; this.to(s, 'flutter', a, .15); this.to(s, 'flutter', 0, 1.1, .9); this.sound?.rattle(a); }

  /* ── 2: all of them ── */
  eyes() {
    const { s } = this;
    this.henPeck = false; this.henMood = 'him'; this.sound?.eyes();
    this.to(s, 'lids', 1, 2.6, .5, 'line'); this.to(s, 'lift', .2, 2); this.to(s, 'gain', 1.2, 2); this.to(s, 'vignette', .8, 2);
    this.to(s, 'eye', [0, .66, 4.8], 4); this.to(s, 'at', [0, .69, 0], 4);
    this.after(4.4, () => { this.henMood = 'away'; });
    this.after(5.5, () => { this.henPeck = true; this.shiver(.6); });
    this.cue(2, 5.4);
  }

  /* ── 3: a larger one ── */
  grow() {
    const { s } = this;
    this.henPeck = false; this.henMood = 'him'; this.sound?.grow();
    this.to(s, 'rows', 20, 9.5, .4); this.to(s, 'eye', [0, 1.05, 18], 10.2, .9); this.to(s, 'at', [0, 2.72, 0], 10.2, .9); this.to(s, 'par', 3.4, 9); this.to(s, 'lift', .42, 7);
    this.to(s, 'grass', 0, 3, 1.5); this.to(s, 'lamp', .97, 7, 3); this.to(s, 'shine', 5, 9); this.to(s, 'vignette', .5, 5); this.to(s, 'shake', this.calm ? 0 : .012, 4, 1); this.to(s, 'shake', 0, 2, 8.4);
    this.to(s, 'gain', 1.25, 6); this.to(s, 'flutter', .5, 2, 1); this.to(s, 'flutter', 0, 2, 8);
    this.after(9.6, () => { this.front = -8; this.flash = 1.4; this.to(this, 'front', 24, 2.4, 0, 'line'); this.to(this, 'flash', 0, .5, 2.2); this.sound?.boom(.7); });
    this.cue(3, 12);
  }

  /* ── 4: in through the pupil, repeatedly ── */
  dive() {
    const { s } = this;
    this.sound?.dive(this.calm ? 24 : 13);
    this.to(s, 'shake', 0, .5);
    this.d = { level: 0, t: 0, done: 0, hues: [0, 2.35, -1.5, 0] };
    this.from = { E: [...s.eye], A: [...s.at] };
    this.nest();
  }
  /** Puts a smaller him in the pupil of the feather straight above the bird. */
  nest() {
    const { s, train, cock, HUB, d } = this;
    s.rows = d.level ? 7 : 20;
    train.update(0, s);
    const f = train.feathers.find(f => f.k === (d.level ? 6 : 14) && f.i === 18), m = { pos: [0, 0, 0], yaw: 0, scale: 1, hub: HUB };
    f.x = f.z = f.vx = f.vz = 0;
    train.aim(f, s, m);
    const R = train.eyeRadius(f), y = f.len - R * 1.35, N = cross(f.X, f.D), bend = .10 * y * y / f.len + R * .35;
    const C = [0, 1, 2].map(k => f.P[k] + f.D[k] * y + N[k] * bend), c = R * .80 / 1.2;
    d.feather = f; d.R = R;
    s.dive = { parent: m, child: { pos: [C[0], C[1] - .42 * c - R * .04, C[2]], yaw: 0, scale: c, hub: HUB } };
    d.Q = [s.dive.child.pos[0], s.dive.child.pos[1] + .72 * c, s.dive.child.pos[2]]; d.c = c;
    const rel = this.from.E.map((v, k) => v - d.Q[k]); d.d0 = Math.hypot(...rel); d.dir0 = norm(rel); d.d1 = Math.hypot(.10, 4.9) * c; d.dir1 = norm([0, -.10, 4.9]); d.off = this.from.A.map((v, k) => v - d.Q[k]);
    d.log = Math.log(d.d0 / d.d1);
  }
  plunge(dt) {
    const { s, d } = this;
    // one speed curve over all the levels, so there is no seam in it
    d.total ??= d.log + 2 * Math.log(4.9 / (4.9 * this.nextScale()));
    d.t += dt;
    const T = this.calm ? 24 : 13, w = clamp(d.t / T), g = w * w * (3 - 2 * w), along = g * d.total - d.done;
    const u = clamp(along / d.log);
    const dist = d.d0 * Math.exp(-u * d.log), e = smooth(0, .8, u);
    s.eye = norm(mix3(d.dir0, d.dir1, e)).map((v, k) => d.Q[k] + v * dist);
    s.at = d.off.map((v, k) => d.Q[k] + v * dist / d.d0 * (1 - e));
    s.par = dist / 4.9; d.u = u;
    s.dark = d.level ? 1 : smooth(.35, .8, u);
    if (u >= 1) {
      d.done += d.log; d.level++; this.sound?.level(d.level - 1);
      if (d.level === 3) {
        s.dive = null; s.dark = 1; s.rows = 7; s.eye = [0, .62, 4.9]; s.at = [0, .72, 0]; s.par = 1; s.grass = 0; this.hen.pose.pos[1] = -50;
        this.shiver(); this.to(s, 'mirror', 1, 2.4, .2); this.to(s, 'eye', [0, .42, 6.6], 3.4, .1); this.to(s, 'at', [0, .30, 0], 3.4, .1); this.cue(4, 3.4);
        return;
      }
      this.from = { E: [0, .62, 4.9], A: [0, .72, 0] };
      this.nest();
    }
  }
  nextScale() { const { s, train } = this, r = s.rows; s.rows = 7; train.update(0, s); const f = train.feathers.find(f => f.k === 6 && f.i === 18), c = train.eyeRadius(f) * .8 / 1.2; s.rows = r; train.update(0, s); return c; }
  drawDive(gl, view, him) {
    const { s, d, train } = this, { parent, child } = s.dive;
    if (s.dark < .999) this.back(view); else { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    s.rows = d.level ? 7 : 20; train.update(0, s);
    const lid = s.lids, h0 = d.hues[d.level], h1 = d.hues[d.level + 1];
    s.birdHue = h0;
    him(view, parent, { portal: d.feather, hole: smooth(.02, .3, d.u), fade: 1 - smooth(.90, 1, d.u), floor: d.level ? undefined : 0, hue: () => h0 });
    if (!d.level && s.dark < .9) { s.birdHue = 0; s.birdFade = 1 - s.dark; this.hen.update(s.t, view.eye); this.hen.draw(view, s); s.birdFade = 1; }
    s.rows = 7; train.update(0, s); s.birdHue = h1;
    him(view, child, { fade: smooth(.12, .42, d.u), hue: () => h1 });
    s.rows = d.level ? 7 : 20; s.lids = lid; s.birdHue = 0;
  }

  /* ── 5: he has run out of garden ── */
  cosmos() {
    const { s } = this;
    this.sound?.cosmos();
    s.lids = 1; s.spinAmt = 0; s.bloomAmt = 0; this.c0 = s.t;
    s.spin = f => s.spinAmt * (s.t - this.c0) * (f.k & 1 ? 1 : -1) * .16;
    s.bloom = f => { const u = clamp((f.ke + 7) / 27), a = s.bloomAmt; return a * (mix(-1.1, .15, u ** .75) + .26 * Math.sin(f.ke * .55 - s.t * 1.7) + .24 * u * Math.cos(f.ang * 6 + f.ke * .35 - s.t * .9)); };
    this.to(s, 'mirror', 0, 1.2); this.to(s, 'arc', 1.06, 3.2); this.to(s, 'heavens', 1, 6, 1); this.to(s, 'eye', [0, .5, 7.5], 4); this.to(s, 'at', [0, .4, 0], 3); this.to(s, 'vignette', .3, 3);
    this.after(3, () => {
      s.flow = 0; s.rows = 20; s.flowing = 0; this.to(s, 'flowing', .8, 7); this.to(s, 'waveAmt', 1, 6); this.to(s, 'spinAmt', 1, 9); this.to(s, 'lidWave', 1, 4); s.warp = 0; this.to(s, 'warp', 1, 14);
      this.to(s, 'eye', [0, .4, 21], 8); this.to(s, 'par', 5, 8); this.sound?.boom(1);
      this.front = -8; this.flash = 1.6; this.to(this, 'front', 24, 3, 0, 'line'); this.to(this, 'flash', 0, .5, 2.8);
    });
    this.after(11, () => { this.to(s, 'bloomAmt', 1, 9); this.orbit = 0; this.to(this, 'orbit', this.calm ? .3 : 1, 12); this.sound?.boom(1); });
    this.cue(5, 17);
  }

  /* ── 6: silence ── */
  enough() {
    const { s, cock, hen, train } = this;
    this.sound?.stop();
    this.orbit = 0; this.tweens = [];
    // everything is taken back
    this.to(s, 'flowing', 0, .1); this.to(s, 'waveAmt', 0, .5); this.to(s, 'spinAmt', 0, .5); this.to(s, 'bloomAmt', 0, .9); this.to(s, 'heavens', 0, .7);
    this.to(s, 'eye', [0, .4, 60], .9, .3, 'in'); this.to(s, 'fade', 0, .35, .85);
    this.after(1.3, () => {
      Object.assign(s, { rows: 7, flow: 0, flowing: 0, arc: .6, spin: null, bloom: null, lids: 0, lidWave: 0, dark: 0, grass: 1, lamp: .3, lift: .8, gain: .9, shine: .8, heavens: 0, waveAmt: 0, par: 1, vignette: .45, eye: [0, .66, 5.0], at: [0, .72, 0], roll: 0 });
      this.tweens = []; for (const f of train.feathers) { f.lid = 0; f.glow = 0; }
      hen.pose.pos[1] = 0; hen.pose.pos[2] = 1; hen.pose.yaw = 1.72; this.henPeck = false; this.henMood = 'him'; this.cockMood = 'hen';
      this.to(s, 'fade', 1, 1.1, .5); this.sound?.dusk();
    });
    this.after(4.4, () => this.shiver(.35));
    this.after(5.6, () => this.moult());
    this.after(7.3, () => { this.to(cock.pose, 'proud', 0, 2.4, 1.4); this.to(cock.pose, 'wings', 0, 1.6, 1.6); this.to(cock.pose, 'sleepy', .75, 2.6, 2.4); this.to(cock.pose, 'puff', 0, 1.5, 1.4); this.to(cock.pose, 'stub', 1, 1, 1); this.to(s, 'gain', .66, 5, 1); this.to(s, 'lift', 1, 5, 1); this.to(s, 'shine', .25, 5, 1); });
    this.after(7, () => { this.to(s, 'eye', [-.10, .92, 4.7], 8); this.to(s, 'at', [-.12, .50, .1], 8); });
    this.after(15, () => this.offer());
  }
  moult() {
    const { s, train } = this, rand = rng(4), G = [];
    let n = 0;
    // one goes first, from the top, where everybody can see it
    const lead = train.feathers.find(f => f.k === 7 && f.i === 19), order = train.feathers.filter(f => f !== lead).sort((a, b) => a.late - b.late);
    for (const f of [lead, ...order]) {
      if (f.on <= 0) continue;
      const alone = f === lead, wait = alone ? 0 : 2.1 + 3.2 * (n / 200) ** .8; n++;
      const a = rand() * TAU, r = .25 + 1.75 * Math.sqrt(rand());
      const yaw = rand() * TAU, tilt = (rand() - .5) * .3;
      f.fall = { t0: s.t + wait, dur: alone ? 3.4 : 2.0 + rand() * 1.7 + f.len * .6, to: alone ? [.62, .05, .75] : [Math.cos(a) * r * 1.25, .035 + rand() * .02, Math.sin(a) * r * .72 + .1], D1: norm([Math.sin(yaw), .03, Math.cos(yaw)]), X1: [Math.cos(yaw), tilt, -Math.sin(yaw)], w: 2.2 + rand() * 1.6, ph: rand() * 6, turn: (rand() - .5) * 3, amp: .10 + rand() * .16 };
    }
    this.after(2.1, () => this.sound?.fallAll()); this.to(s, 'shade', 0, 4, 2.3);
    this.sound?.pop();
  }
  /** Feathers rock as they come down, wider when they are higher. */
  fall() {
    const { s, train, cock, HUB } = this;
    for (const f of train.feathers) {
      const q = f.fall; if (!q || s.t < q.t0) continue;
      if (!f.loose) {
        train.aim(f, s, { pos: cock.pose.pos, yaw: cock.pose.yaw, scale: cock.pose.scale, hub: HUB });
        // hold it by the middle, because that is what it turns about
        q.mid = f.D.map((d, k) => f.P[k] + d * f.len * .75); q.D0 = f.D; q.X0 = f.X; f.loose = true; f.curl = .10;
      }
      const u = clamp((s.t - q.t0) / q.dur), up = 1 - u, rock = Math.sin(s.t * q.w + q.ph) * up ** .6 * smooth(0, .15, u), e = smooth(0, .75, u);
      let D = norm(mix3(q.D0, q.D1, e)); const X = norm(mix3(q.X0, q.X1, e));
      D = norm([D[0] + rock * .35, D[1] + Math.cos(s.t * q.w + q.ph) * .35 * up * smooth(0, .15, u), D[2]]);
      f.D = D; f.X = norm(X.map((v, k) => v - D[k] * dot(X, D)));
      if (cross(f.X, f.D)[1] < 0 && u > .7) f.X = f.X.map(v => -v);
      const y = mix(q.mid[1], q.to[1], u ** 1.15 * .25 + u * .75), mid = [mix(q.mid[0], q.to[0], smooth(0, 1, u)) + rock * q.amp, y + Math.abs(rock) * .04, mix(q.mid[2], q.to[2], smooth(0, 1, u)) + .15 * Math.sin(u * Math.PI)];
      f.P = f.D.map((d, k) => mid[k] - d * f.len * .75); f.S = 1; f.curl = mix(.10, -.03, u);
      if (u < 1 && f.P[1] < .03) f.P[1] = .03;
    }
  }

  /* ── 7: he finds something ── */
  offer() {
    const { s, cock, hen } = this, c = cock.pose;
    this.to(c, 'sleepy', .1, .8); this.to(c, 'peck', .9, .5, 1.6);
    const spot = [-.17, .035, .34]; // he turns, and there it is
    this.to(c, 'yaw', -.45, .7, .7);
    this.after(2.1, () => { this.sound?.peck(); this.grain = { p: [...spot], a: 0 }; this.to(this.grain, 'a', 1, .4); });
    this.after(2.3, () => this.to(c, 'peck', .45, .4));
    this.after(2.8, () => { this.to(c, 'peck', .9, .3); this.after(.3, () => this.sound?.peck()); });
    this.after(3.4, () => { this.to(c, 'peck', .0, .7); this.to(c, 'sleepy', .35, .8); this.cockMood = 'hen'; });
    this.after(3.6, () => { this.to(c, 'pos', [.12, 0, -.10], .9); this.to(c, 'stride', .4, .15); this.to(c, 'step', c.step - 6, .9, 0, 'line'); this.to(c, 'stride', 0, .2, .85); });
    this.after(4.2, () => { this.henMood = 'him'; this.henTilt = 1.2; });
    this.cue(6, 5.2);
  }

  /* ── 8: that was all it needed ── */
  accept() {
    const { s, cock, hen } = this, h = hen.pose, c = cock.pose, stop = [-.47, 0, .52];
    this.henBusy = true; this.henPeck = false; this.henMood = 'him'; this.sound?.home();
    this.to(h, 'yaw', 2.15, .5); const far = Math.hypot(h.pos[0] - stop[0], h.pos[2] - stop[2]), dur = far / .30;
    this.to(h, 'pos', stop, dur, .3, 'io'); this.to(h, 'stride', .8, .3, .3); this.to(h, 'step', h.step + dur * 8.5, dur, .3, 'line'); this.to(h, 'stride', 0, .3, dur);
    const a = dur + .7;
    this.to(h, 'peck', .97, .45, a); this.after(a + .5, () => { this.sound?.peck(); this.to(this.grain, 'a', 0, .1); }); this.to(h, 'peck', 0, .6, a + 1.0);
    this.after(a + 1.2, () => { this.to(c, 'sleepy', 0, .7); this.to(c, 'puff', .8, 1.2); this.to(c, 'proud', .7, 1); this.cockMood = 'hen'; });
    this.after(a + 2.0, () => { this.to(c, 'stub', 1.35, .3); this.sound?.rattle(.15); });
    this.to(s, 'eye', [-.16, .56, 4.1], 9, 1); this.to(s, 'at', [-.16, .70, .1], 9, 1); this.to(s, 'gain', .85, 6, a);
    this.after(a + 3, () => this.ui?.note('“There. Was that so hard?”'));
    this.after(a + 7.5, () => this.ui?.end());
    this.after(a + 13, () => this.ui?.offerAgain());
  }

  /** Midges, dust, and the grain. */
  drawSparks() {
    const { s, sparks: k, grain } = this, t = s.t, d = 1 - s.dark;
    if (d > .01) for (let i = 0; i < 70; i++) {
      const a = i * 2.399, x = Math.sin(a * 3.1 + t * .11 + i) * 2.2, y = .35 + .9 * Math.abs(Math.sin(a * 1.7 + t * .07)) + .03 * Math.sin(t * 5 + i), z = Math.cos(a * 2.3 + t * .09) * 1.6;
      const l = (.4 + .6 * Math.sin(t * 1.3 + i * 5)) * d * s.grass; if (l > 0) k.put(x, y, z, .006, .9 * l, .6 * l, .28 * l, .5);
    }
    if (grain?.a > 0) { const [x, y, z] = grain.p, a = grain.a; k.put(x, y + .012, z, .030, 1.6, .95, .18, a); k.put(x, y + .012, z, .014, 2.6, 1.8, .7, a); k.put(x, y + .012, z, .16, .30, .17, .03, a * (.6 + .15 * Math.sin(t * 2.4))); }
    if (s.waveAmt > .01) {                    // he sheds light on the sky
      const w = s.waveAmt;
      for (let i = 0; i < 900; i++) {
        const u = (i * .61803 + t * (.05 + .05 * ((i * 7) % 10) / 10)) % 1, a = i * 2.399963 + u * 1.8, r = 1 + 13 * u * u, z = Math.sin(i * 1.7) * 3.2 * u + 1 + u * 8 * ((i * 13) % 7) / 7;
        const f = w * Math.sin(u * Math.PI) * (.6 + .4 * Math.sin(t * 6 + i * 3)), c = .5 + .5 * Math.sin(i * .37 + t), q = .5 + .5 * Math.sin(i * .37 + t + 2.1), b = .5 + .5 * Math.sin(i * .37 + t + 4.2);
        k.put(Math.cos(a) * r, .375 + Math.sin(a) * r, z, .05 + .05 * ((i * 3) % 5) / 5, f * (.4 + c), f * (.35 + q), f * (.4 + b), .8);
      }
    }
  }
}
