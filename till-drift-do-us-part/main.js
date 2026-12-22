// The story: an invitation, fifty million years of approach, a wedding under an eclipse, a cake, and a rift.
'use strict';

const $ = s => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const seeded = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const W = 0, E = 1;
// [progress of the fifty million years, who writes, what]
const LETTERS = [
  [0.015, E, 'Dearest. I set out this morning.'],
  [0.065, W, 'How fast are you coming?'],
  [0.11, E, 'As fast as fingernails grow.'],
  [0.165, W, "Then I'll put the kettle on."],
  [0.225, E, 'Some small people have turned up on me. They are building things.'],
  [0.285, W, 'I had those. They pass.'],
  [0.34, E, "They've gone. They left a great many forks."],
  [0.40, W, 'Is it me, or is the sea getting narrow?'],
  [0.46, E, 'It is you. It is also the sea.'],
  [0.545, W, 'Is that your foot?'],
  [0.585, E, 'It is my continental shelf.'],
  [0.655, W, "I've come out in mountains."],
  [0.705, E, "So have I. Don't stop."],
  [0.775, W, 'I can see you from up here.'],
  [0.835, E, 'You have limestone on your collar.'],
  [0.90, W, 'It was my best limestone.'],
  [0.955, E, 'Nearly.'],
];
const PARTED = [
  [3, W, 'Was that wise?'], [7, E, 'It is traditional.'], [12.5, W, 'There is honey coming up between us.'],
  [17.5, E, 'Write to me.'], [21.5, W, 'Every epoch.'], [27, E, 'I seem to have kept some of your #.', 1], [32, W, 'Keep it. It suits you.', 1],
];
const THEN = new Date().getFullYear();

const App = {
  phase: 'invite', pt: 0, cycle: 0, travel: 0, rift: 0, push: 0, flowRate: 1, time: 0, carry: 0,
  peak: 0,               // where the couple end up: the highest point near the suture, and later the line of the cut
  hand: { on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0 }, ptr: [0, 0],
  vel: { pos: [0, 0, 0], look: [0, 0, 0], fov: [0] }, seen: 0, noteAt: -1, said: [0, 0], knifeY: 1.6, base: THEN,

  boot() {
    const cv = $('#world');
    try {
      if (!GLH.init(cv)) throw new Error('no float blending');
      Sim.init(); Render.init(); Actors.init();
    } catch (e) {
      console.error(e);
      $('#invite').hidden = true; $('#sorry').hidden = false;
      return;
    }
    this.fit();
    this.bake();
    addEventListener('resize', () => this.fit());
    cv.addEventListener('webglcontextlost', e => e.preventDefault());
    cv.addEventListener('webglcontextrestored', () => location.reload());
    this.listen(cv);
    const b = $('#rsvp'); b.disabled = false; b.textContent = "I'll be there";
    this.last = performance.now();
    requestAnimationFrame(t => this.frame(t));
  },

  fit() {
    const cv = $('#world'), dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.max(2, Math.round(innerWidth * dpr)); cv.height = Math.max(2, Math.round(innerHeight * dpr));
    const k = Math.min(1, Math.sqrt(1.7e6 / (cv.width * cv.height))) * Render.scale;
    Render.resize(Math.round(cv.width * k), Math.round(cv.height * k));
  },

  // New continents, new flavours, an empty past.
  bake() {
    const T = TRIFLES[this.cycle % TRIFLES.length], w = Paint.layers(T.west), e = Paint.layers(T.east), rand = seeded((Math.random() * 1e9) | 0);
    Render.setStrata(Paint.render(rand, w, e), Paint.W, Paint.H);
    Sim.reset(rand, Paint.mats(w, e));
    Sim.step(400); Sim.capture();
    Render.fillHistory();
    Object.assign(this, { travel: 0, rift: 0, push: 0, seen: 0, noteAt: -1, knifeY: 1.6, flowRate: 1, peak: 0 });
    Actors.z = 0.05;
    Actors.fall = -1; Actors.knife.on = false;
    Actors.toppers.forEach(t => Object.assign(t, { y: 0.3, tilt: 0, lean: 0, wave: 0 }));
  },

  go(phase) { this.phase = phase; this.pt = 0; if (this['on_' + phase]) this['on_' + phase](); },

  // ---- time ----
  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    const real = (now - this.last) / 1000; this.last = now;
    this.tick(Math.min(real, 0.1));
    this.pace(real);
  },

  tick(dt) {
    // Slow machines get fewer jelly steps than real time needs, so the plates move further in each one.
    const want = dt / Sim.p.dt + this.carry, steps = clamp(Math.floor(want), 1, 13);
    this.carry = clamp(want - steps, 0, 1);
    this.sdt = steps * Sim.p.dt; this.lag = clamp(dt / this.sdt, 1, 4);
    const sdt = this.sdt * this.lag;
    this.time += dt; this.pt += sdt;
    this.hold(dt);
    this['do_' + this.phase](sdt, dt);
    Sim.step(steps); Sim.capture(); Sim.poll();
    Render.record(sdt * this.flowRate);
    this.stand(dt);
    this.film(dt);
    Render.time = this.time;
    Render.frame((c, s) => Actors.draw(c, s));
    this.caption();
    Sound.feel({ drift: Sim.p.drift / this.lag, energy: this.energy = mix(this.energy || 0, Sim.energy(), 0.2), hand: this.hand.on ? Math.hypot(this.hand.vx, this.hand.vy) : 0, cut: this.cutting || 0 });
  },

  // Trades render resolution for frame rate, and carefully tries to win it back.
  pace(real) {
    if (real > 0.25) return;
    this.acc = (this.acc || 0) + real; this.n = (this.n || 0) + 1;
    if (this.acc < 2.5) return;
    const ms = this.acc / this.n * 1000, was = Render.scale; this.acc = this.n = 0;
    if (ms > 21) {
      if (this.raised) this.ceiling = was * 0.95;
      Render.scale = Math.max(0.62, was * (ms > 30 ? 0.8 : 0.9)); this.good = 0; this.raised = false;
    } else if (ms < 18 && (this.good = (this.good || 0) + 1) >= 4) {
      Render.scale = Math.min(this.ceiling || 1, was * 1.12); this.good = 0; this.raised = Render.scale > was;
    }
    if (Render.scale !== was) this.fit();
  },

  // ---- phases ----
  progress() { return this.travel < SIM.SHORE ? 0.55 * this.travel / SIM.SHORE : 0.55 + 0.45 * (this.travel - SIM.SHORE) / 0.40; },

  do_invite() { Sim.p.drift = 0; this.drain(); },

  on_court() { this.hint('You can push.', 9); $('#when').classList.add('on'); },
  do_court(sdt) {
    const open = this.travel < SIM.SHORE;
    const base = (open ? 0.0078 : 0.0088) * smooth(0, 3, this.pt);
    Sim.p.drift = Math.min(0.05, base * (1 + this.push) * this.lag);
    this.travel += Sim.p.drift * this.sdt;
    const k = smooth(SIM.SHORE + 0.02, SIM.SHORE + 0.3, this.travel); Sim.p.heart = [0.5 * k, 0.32 * k];
    this.drain();
    const p = this.progress();
    while (this.seen < LETTERS.length && p >= LETTERS[this.seen][0]) { const l = LETTERS[this.seen++]; this.say(l[1], l[2]); }
    const n = Math.floor(clamp(p, 0, 0.999) * CHORUS.length);
    if (n !== this.noteAt) { this.noteAt = n; Sound.slow(CHORUS, n, 90 / CHORUS.length / (1 + Math.max(0, this.push) * 0.7)); }
    if (p >= 1) this.go('slow');
  },

  on_slow() { Sound.hush(); },
  do_slow(sdt) {
    Sim.p.drift *= Math.exp(-sdt * 1.6); this.travel += Sim.p.drift * this.sdt;
    this.flowRate = mix(0.03, 1, 1 - smooth(0, 5, this.pt));
    const k = smooth(0.5, 6, this.pt), s = Render.s;
    s.ring[0] = 1 - k; s.ring[1] = 1 - k; s.ring[2] = smooth(0.35, 0.95, k); s.flash[3] = mix(0.030, 0.052, k);
    if (this.pt > 7) this.go('eclipse');
  },

  do_eclipse(sdt, dt) {
    const t = this.pt, s = Render.s, before = this.pt - sdt, at = x => before < x && t >= x;
    Sim.p.drift = 0;
    // the moon slides in, sits over the sun for seven and a half seconds, and leaves
    const u = t < 9 ? Math.min(-2.7 + 2.673 * smooth(-3, 9, t), -0.027) : t < 16.5 ? mix(-0.027, 0.027, (t - 9) / 7.5) : 0.027 + 2.8 * Math.pow((t - 16.5) / 26, 1.35);
    s.moon[0] = 0.88 * u; s.moon[1] = -0.47 * u;
    const f = clamp((Math.abs(u) - 0.03) / 2), day = Math.pow(smooth(0, 0.62, f), 0.55);
    s.ring[3] = mix(s.ring[3], day, 1 - Math.exp(-dt * 7)); s.moon[3] = 1 - smooth(0, 0.012, f);
    s.flash[0] = t < 16.2 ? 0 : Math.min(1, (t - 16.2) / 0.35) * Math.exp(-Math.max(0, t - 16.8) / 1.5);
    this.surge = t < 16.2 ? 0 : Math.min(1, (t - 16.2) / 0.5) * Math.exp(-Math.max(0, t - 17) / 4);
    if (at(11)) this.say(W, 'I do.');
    if (at(12.8)) this.say(E, 'I do.');
    const lean = smooth(14.2, 15.8, t) * (1 - 0.65 * smooth(19.5, 21.5, t));
    Actors.toppers.forEach(q => { q.lean = lean; });
    if (at(15.8)) Sound.kiss();
    if (at(16.2)) { Sound.wedding(); Actors.fall = 0; Actors.flow0 = Render.flow; this.poke = 0.5; }
    if (t > 37) this.go('cake');
  },

  on_cake() { Actors.knife.on = true; Sound.blade(); this.cutY = null; },
  do_cake(sdt, dt) {
    const top = Math.max(Actors.toppers[0].y, Actors.toppers[1].y), hover = top + 0.17;
    this.moonAway();
    if (this.cutY === null) {
      this.knifeY = mix(this.knifeY, hover, 1 - Math.exp(-dt * 1.5));
      if (this.pt > 3.2) { this.cutY = this.knifeY; this.hint('Cut the cake. Drag the knife down.', 60); $('#world').classList.add('knife'); }
    } else {
      if (this.cut) this.cutY = Math.min(this.cutY, this.cut);
      if (this.keyCut || this.pt > 26) this.cutY -= dt * 0.22;
      const v = clamp((this.knifeY - this.cutY) * 7, 0, 0.62), y0 = this.knifeY;
      this.knifeY = Math.max(0.004, this.knifeY - v * dt);
      this.cutting = this.knifeY < top ? (y0 - this.knifeY) / dt : 0;
      if (this.knifeY < top) { Sim.p.knife = [SIM.MID + this.peak, this.knifeY + SIM.FLOOR, 0.008, 0.16]; Sim.p.heart = [0, 0]; this.hint(''); }
      if (this.knifeY < 0.012) this.go('rift');
    }
    const part = smooth(top + 0.14, top + 0.01, this.knifeY);
    Actors.toppers.forEach(q => { q.lean = mix(0.35, -0.35, part); });
  },

  on_rift() { Sim.p.mid = SIM.MID + this.peak; this.hint(''); $('#world').classList.remove('knife'); this.cutting = 0; this.seen = 0; this.cut = null; Sim.p.heart = [0, 0]; },
  do_rift(sdt, dt) {
    const t = this.pt, s = Render.s, k = smooth(2, 9, t);
    this.moonAway();
    if (t > 0.8) this.knifeY += dt * (0.1 + t * 0.35);
    if (this.knifeY > 1.7) Actors.knife.on = false;
    Sim.p.knife = t < 3.2 ? [Sim.p.mid, SIM.FLOOR, 0.008 + 0.012 * t, 0.10] : [0, 9, 0.01, 0];
    Sim.p.haul = 14 * smooth(0, 1.5, t); Sim.p.firm = 7; Sim.p.drift = -0.0115 * smooth(0, 3, t) * (1 + Math.max(0, -this.push)) * this.lag;
    this.rift -= Sim.p.drift * this.sdt;
    this.flowRate = mix(0.03, 1, k);
    s.ring[0] = k; s.ring[1] = k; s.ring[2] = 1 - smooth(0.1, 0.7, k); s.ring[3] = 1; s.moon[3] = 0; s.flash[3] = mix(0.052, 0.030, k);
    const g = this.rift - 0.035, low = Sim.honeyLevel(this.peak) < SIM.SEA - 0.008;
    Sim.p.gap = g > 0 ? [Sim.p.mid - g, Sim.p.mid + g, low ? 0.0007 : 0, low ? 0 : 0.002] : [0, 0, 0, 0];
    Actors.toppers.forEach(q => { q.lean = mix(q.lean, 0.12, dt); });
    while (this.seen < PARTED.length && t >= PARTED[this.seen][0]) { const l = PARTED[this.seen++]; this.say(l[1] ^ (l[3] && this.peak > 0 ? 1 : 0), l[2].replace('#', this.kept())); }
    const n = Math.floor(t / 5);
    if (n !== this.noteAt && n < PARTING.length) { this.noteAt = n; Sound.slow(PARTING, n, 5); }
    if (t > 39) this.go('after');
  },

  // Whoever stood on the lower peak goes home with a piece of the other.
  kept() { return TRIFLES[this.cycle % TRIFLES.length].words[this.peak > 0 ? 1 : 0]; },

  on_after() { $('#kept').textContent = this.peak > 0 ? `She has kept some of his ${this.kept()}.` : `He has kept some of her ${this.kept()}.`; $('#invite').hidden = true; $('#thanks').hidden = false; $('#veil').classList.remove('gone'); $('#when').classList.remove('on'); $('#again').focus({ preventScroll: true }); },
  do_after(sdt) { Sim.p.drift *= Math.exp(-sdt * 0.8); this.rift -= Sim.p.drift * this.sdt; Sim.p.gap[2] = 0; },

  moonAway() {
    const s = Render.s;
    if (s.moon[0] < 4) { s.moon[0] += 0.01; s.moon[1] -= 0.005; }
    s.ring[3] = mix(s.ring[3], 1, 0.02); s.moon[3] = 0; s.flash[0] *= 0.9; this.surge = (this.surge || 0) * 0.98;
  },

  // The strait narrows but the sea keeps its level.
  drain() { Sim.p.gap = [0, 0, 0, 0.012]; },

  // ---- the couple ----
  stand(dt) {
    const T = Actors.toppers, near = 0.0192;
    const q = smooth(SIM.SHORE, SIM.SHORE + 0.40, this.travel);
    const half = this.phase === 'rift' ? near + this.rift + 0.055 * smooth(0, 2, this.pt) : this.phase === 'after' ? near + this.rift + 0.055 : this.travel < SIM.SHORE ? SIM.SHORE + 0.16 - this.travel : mix(0.16, near, q);
    const walking = this.phase === 'court' && this.travel > SIM.SHORE ? 1 : 0;
    if (this.phase === 'court' || this.phase === 'slow') {
      let best = 0, bx = 0;
      for (let x = -0.13; x <= 0.13; x += 0.01) { const g = Sim.ground(x, 0.022) - 0.12 * Math.abs(x); if (g > best) { best = g; bx = x; } }
      this.peak = mix(this.peak, bx * smooth(0.35, 0.75, q), 1 - Math.exp(-dt / 1.2));
    }
    // side by side they share one level disc
    const level = this.phase === 'rift' || this.phase === 'after' ? 0 : smooth(0.8, 1, q), both = level ? Sim.ground(this.peak, 0.045) : 0;
    T.forEach((t, i) => {
      const s = i ? 1 : -1;
      t.x = this.peak + s * half;
      const h = mix(Sim.ground(t.x, 0.032), both, level), a = Sim.ground(t.x - 0.05, 0.02), b = Sim.ground(t.x + 0.05, 0.02);
      const step = this.time * 7 + i * 1.7;
      const ty = h + walking * 0.0035 * Math.abs(Math.sin(step)), tt = clamp(Math.atan2(b - a, 0.1) * 0.55, -0.5, 0.5) * (1 - level) + walking * 0.045 * Math.sin(step);
      // carried like a cork: quick upwards, springy sideways
      t.vy = ((t.vy || 0) + (ty - t.y) * 900 * dt) * Math.exp(-dt * 34); t.y += t.vy * dt; if (t.y < h - 0.01) t.y = h - 0.01;
      t.vt = ((t.vt || 0) + (tt - t.tilt) * 160 * dt) * Math.exp(-dt * 7); t.tilt += t.vt * dt;
      t.wave = mix(t.wave, i && this.time < this.waveTill ? 1 : 0, 1 - Math.exp(-dt * 6));
    });
    // just after the cut the land behind them is still the uncut past, so they stand at the very edge of now
    Actors.z = mix(Actors.z, this.phase === 'rift' && this.pt < 9 ? -0.034 : 0.05, 1 - Math.exp(-dt * 2.5));
    if (Actors.fall >= 0) Actors.fall += dt;
    Actors.knife.x = this.peak; Actors.knife.y = this.knifeY; Actors.knife.turn = mix(1.12, 0.30, smooth(T[0].y - 0.02, T[0].y + 0.15, this.knifeY)) + 0.10 * Math.sin(this.time * 0.8);
  },

  // ---- camera and light ----
  film(dt) {
    const c = Render.cam, s = Render.s, T = Actors.toppers, yS = (T[0].y + T[1].y) / 2, grow = smooth(SIM.SHORE, SIM.SHORE + 0.4, this.travel);
    let pos, look, fov, lag;
    if (this.phase === 'invite' || this.phase === 'after') { pos = [0, 0.86, -2.2]; look = [0, 0.66, 0]; fov = 42; lag = 2.5; }
    else if (this.phase === 'court') { pos = [0, mix(0.82, 0.76, grow), mix(-2.08, -1.62, Math.max(grow, 0.25 * this.travel / SIM.SHORE))]; look = [0, mix(0.63, 0.62, grow), 0]; fov = mix(42, 40, grow); lag = 2.5; }
    else if (this.phase === 'slow' || (this.phase === 'eclipse' && this.pt < 24)) { const y = yS - 0.106; pos = [this.peak, y, -0.85]; look = [this.peak, y + 0.85 * Math.tan(0.152), 0]; fov = 24; lag = 2.6; }
    else if (this.phase === 'eclipse') { pos = [this.peak, yS - 0.02, -1.35]; look = [this.peak, yS + 0.10, 0]; fov = 33; lag = 4; }
    else if (this.phase === 'cake') { pos = [0, 0.72, -1.85]; look = [0, 0.70, 0]; fov = 42; lag = 1.6; }
    else { pos = [0, 0.98, -2.05]; look = [0, 0.745, 0]; fov = 42; lag = 4.5; }
    // a hand-held sway plus a little parallax from the pointer
    const calm = this.phase === 'slow' || this.phase === 'eclipse' ? 0.12 : 1;
    pos = add(pos, [calm * (0.07 * this.ptr[0] + 0.02 * Math.sin(this.time * 0.21)), calm * (0.03 * this.ptr[1] + 0.01 * Math.sin(this.time * 0.17 + 1)), 0]);
    const damp = (cur, vel, tgt) => cur.map((x, i) => { // critically damped follow
      const w = 2 / lag, e = Math.exp(-w * dt), d = x - tgt[i], tmp = (vel[i] + w * d) * dt; vel[i] = (vel[i] - w * tmp) * e; return tgt[i] + (d + tmp) * e; });
    c.pos = damp(c.pos, this.vel.pos, pos); c.look = damp(c.look, this.vel.look, look); c.fov = damp([c.fov], this.vel.fov, [fov])[0];
    const day = s.ring[3], k = this.surge || 0;
    s.sun = [1.05, 0.86, 0.64].map((v, i) => v * (0.02 + 0.98 * day) + [0.05, 0.055, 0.075][i] * s.moon[3] + v * k * 1.5);
    s.amb = [0.24, 0.25, 0.32].map((v, i) => v * (0.22 + 0.78 * day) + [0.02, 0.02, 0.035][i] * s.moon[3] + v * k * 0.8);
    s.exposure = 1 + 0.45 * s.moon[3];
  },

  // ---- words ----
  say(who, text) {
    const el = $(who ? '.east' : '.west'); el.textContent = text; el.classList.add('on');
    this.said[who] = this.time + Math.max(4.6, 2.6 + text.length * 0.07);
    if (who === E) this.waveTill = this.time + 2.2;
  },
  hint(text, secs = 6) { const h = $('#hint'); if (text) h.textContent = text; h.classList.toggle('on', !!text); this.hintTill = text ? this.time + secs : 0; },

  caption() {
    if (this.hintTill && this.time > this.hintTill) this.hint('');
    const c = Render.common(), ww = innerWidth, hh = innerHeight;
    Actors.toppers.forEach((t, i) => {
      const el = $(i ? '.east' : '.west');
      if (this.time > this.said[i]) el.classList.remove('on');
      const v = sub([t.x, t.y + Actors.SIZE * 0.95, Actors.z], c.uCam), z = dot(v, c.uF);
      const x = (dot(v, c.uR) / z / c.uTan[0] * 0.5 + 0.5) * ww, y = (0.5 - dot(v, c.uU) / z / c.uTan[1] * 0.5) * hh, r = Actors.SIZE * 0.42 / z / c.uTan[1] * 0.5 * hh;
      const w = el.offsetWidth, h = el.offsetHeight;
      const free = i ? x + r : x - r - w, px = clamp(free, 12, ww - w - 12), py = clamp(px === free ? y - h * 0.8 : y - h - 6, 12, hh - h - 12);
      el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
    });
    const n = x => Math.round(x).toLocaleString('en-GB');
    let a = '', b = '';
    if (this.phase === 'court') {
      const p = clamp(this.progress());
      a = 'in the year ' + n(this.base + 50e6 * p);
      const km = (SIM.SHORE - this.travel) / SIM.SHORE * 5600;
      b = km > 1 ? n(km) + ' km apart' : this.travel < SIM.SHORE + 0.02 ? 'touching' : n(Math.max(0, Sim.ground(0, 0.1) - 0.27) / 0.3 * 8000) + ' m above the honey';
    } else if (this.phase === 'slow') { a = 'in the year ' + n(this.base + 50e6); b = this.pt > 3 ? 'one second per second' : 'slowing down'; }
    else if (this.phase === 'eclipse' || this.phase === 'cake') {
      a = this.phase === 'eclipse' && this.pt < 16.4 ? 'Saturday 14 June, ' + n(this.base + 50e6) : 'Married';
      b = this.phase === 'cake' ? 'five in the afternoon' : this.pt < 9 ? 'half past four' : this.pt < 16.4 ? 'half past four, and dark' : 'Saturday 14 June, ' + n(this.base + 50e6);
    } else if (this.phase === 'rift') { a = 'in the year ' + n(this.base + 50e6 + 0.7e6 * this.pt * smooth(0, 6, this.pt)); b = this.rift > 0.004 ? n(this.rift / SIM.SHORE * 5600) + ' km apart' : 'one clean cut'; }
    if (a && this.a !== a) $('#year').textContent = this.a = a;
    if (b && this.b !== b) $('#far').textContent = this.b = b;
  },

  // ---- hands ----
  world(x, y) { // pointer to the plane of the cut
    const c = Render.common(), sx = x / innerWidth * 2 - 1, sy = 1 - y / innerHeight * 2;
    const d = add(add(c.uF, mul(c.uR, sx * c.uTan[0])), mul(c.uU, sy * c.uTan[1])), t = -c.uCam[2] / d[2];
    return [c.uCam[0] + d[0] * t, c.uCam[1] + d[1] * t];
  },
  hold(dt) {
    const h = this.hand, p = Sim.p;
    this.push *= Math.exp(-dt / 1.3);
    if (this.poke > 0) { this.poke -= dt; p.hand = [SIM.MID + this.peak, 0.3, 0.35, 5]; p.handVel = [0, -0.25 * Math.sin(this.poke * 12)]; return; }
    if (!h.on || this.phase === 'cake') { p.hand[3] = 0; h.vx = h.vy = 0; return; }
    const [x, y] = this.world(h.sx, h.sy), k = 1 - Math.exp(-dt * 22);
    h.vx = mix(h.vx, clamp((x - h.x) / dt, -1.3, 1.3), k); h.vy = mix(h.vy, clamp((y - h.y) / dt, -1.3, 1.3), k); h.x = x; h.y = y; h.t += dt;
    const poke = h.t < 0.1 && !h.moved;
    p.hand = [x + SIM.MID, y + SIM.FLOOR, 0.075, poke ? 60 : 38]; p.handVel = poke ? [0, -0.7] : [h.vx, h.vy];
    if (y > -0.05 && y < 0.75) this.push = clamp(this.push + -Math.sign(x) * h.vx * dt * 9, -0.85, 4);
  },
  listen(cv) {
    const at = e => { this.ptr = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; };
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); at(e); cv.classList.add('held');
      const [x, y] = this.world(e.clientX, e.clientY);
      Object.assign(this.hand, { on: true, sx: e.clientX, sy: e.clientY, x, y, vx: 0, vy: 0, t: 0, moved: false });
      this.grabY = y; this.grabK = this.knifeY;
    });
    cv.addEventListener('pointermove', e => {
      at(e); const h = this.hand; if (!h.on) return;
      if (Math.hypot(e.clientX - h.sx, e.clientY - h.sy) > 3) h.moved = true;
      h.sx = e.clientX; h.sy = e.clientY;
      if (this.phase === 'cake') this.cut = this.grabK + (this.world(e.clientX, e.clientY)[1] - this.grabY) * 1.25;
    });
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { this.hand.on = false; cv.classList.remove('held'); });
    addEventListener('keydown', e => {
      if (e.key === 'm' || e.key === 'M') $('#sound').click();
      if (this.phase === 'cake' && [' ', 'Enter', 'ArrowDown'].includes(e.key)) { this.keyCut = true; e.preventDefault(); }
    });
    addEventListener('keyup', () => { this.keyCut = false; });
    $('#rsvp').addEventListener('click', () => this.accept());
    $('#again').addEventListener('click', () => this.again());
    $('#sound').addEventListener('click', () => { const on = Sound.toggle(); $('#sound').textContent = on ? 'sound on' : 'sound off'; $('#sound').setAttribute('aria-pressed', on); });
    document.addEventListener('visibilitychange', () => { if (Sound.ctx) document.hidden ? Sound.ctx.suspend() : Sound.ctx.resume(); this.last = performance.now(); });
  },
  accept() {
    if (this.phase !== 'invite') return;
    try { Sound.start(); } catch (e) { console.warn(e); }
    $('#veil').classList.add('gone');
    this.go('court');
  },
  // The next supercontinent: other flavours, same couple.
  again() {
    if (this.phase !== 'after') return;
    this.base += 250e6; this.cycle++;
    $('#veil').classList.add('gone');
    Render.s.fade = 0;
    this.go('invite');
    setTimeout(() => {
      this.bake(); Render.cam.pos = [0, 0.86, -2.2]; this.last = performance.now(); this.go('court');
      const up = () => { Render.s.fade = Math.min(1, Render.s.fade + 0.02); if (Render.s.fade < 1) requestAnimationFrame(up); }; up();
    }, 60);
  },
};

// Let the invitation paint before the kitchen starts.
setTimeout(() => App.boot(), 80);
