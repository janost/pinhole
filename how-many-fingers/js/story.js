// What happens, in order, and what gets said about it.
import { clamp, ease, hypot, max, min, mix, project, ramp } from './gl.js';
import { LOOKS, between } from './looks.js';
import { Exam, Fall, Garden, Wheel } from './world.js';
import { Sound } from './sound.js';

const $ = s => document.querySelector(s), count = n => n.toLocaleString('en-GB');
class Stop extends Error {}

export class Show {
  constructor(R, H) {
    Object.assign(this, { R, H, exam: new Exam(H), fall: new Fall(H), garden: new Garden(H, R), wheel: new Wheel(H), sound: new Sound(), scene: 'exam', t: 0, waits: [], tweens: [], from: LOOKS.studio, to: LOOKS.studio, mixK: 1, mixT: 1, flash: 0, dim: 1, answer: null, touches: 0, run: 0, trip: 0 });
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; this.el = { say: $('#say'), row: $('#row'), hint: $('#hint'), count: $('#count'), again: $('#again') };
    $('#sound').addEventListener('click', () => this.sound.toggle()); this.el.again.addEventListener('click', () => { this.sound.start(); this.begin(true); });
  }
  // ---- a clock that only runs while frames do ----------------------------------------------------------------------------------------
  wait(s) { return new Promise((ok, no) => this.waits.push({ t: this.t + s, ok, no })); }
  until(f, limit = 1e9) { return new Promise((ok, no) => this.waits.push({ f, t: this.t + limit, ok, no })); }
  tween(s, f, curve = k => k * k * (3 - 2 * k)) { return new Promise((ok, no) => this.tweens.push({ t0: this.t, s, f, curve, ok, no })); }
  look(name, s = 1.5) { this.from = this.now || LOOKS.studio; this.to = LOOKS[name]; this.mixK = 0; this.mixT = s; }

  // ---- words -------------------------------------------------------------------------------------------------------------------------
  async say(text, hold = 0) { const e = this.el.say; if (e.textContent) { e.classList.remove('on'); await this.wait(.28); } e.textContent = text; e.classList.toggle('long', text.length > 44); void e.offsetWidth; if (text) e.classList.add('on'); if (hold) await this.wait(hold); }
  hint(text) { const e = this.el.hint; if (text) e.textContent = text; e.classList.toggle('on', !!text); }
  tally(n) { const e = this.el.count; if (n) e.textContent = count(n); e.classList.toggle('on', !!n); if (n) { e.getAnimations().forEach(a => a.cancel()); e.animate([{ scale: 1.28 }, { scale: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1.2)' }); } }
  /** Puts up the numbers and waits for one. */
  async ask(options) {
    const row = this.el.row; row.replaceChildren(...options.map(o => { const b = document.createElement('button'); b.type = 'button'; b.textContent = o; b.addEventListener('click', () => { this.sound.start(); this.pick(o); }); return b; })); row.classList.toggle('few', options.length < 3); row.classList.add('on'); row.inert = false; this.options = options.map(String); this.answer = null;
    await this.until(() => this.answer !== null); this.options = null; row.classList.remove('on'); row.inert = true; return this.answer;
  }
  pick(o) { if (this.options?.includes(String(o))) { this.answer = o; this.sound.tick(+o || 5); } }
  key(k, e) { this.sound.start(); if (this.options) { if (this.options.includes(k)) this.pick(isNaN(k) ? k : +k); else if (this.options.length === 1 && (k === 'Enter' || k === ' ') && e.target.tagName !== 'BUTTON') this.pick(this.options[0]); } else if ((k === 'Enter' || k === ' ') && e.target.tagName !== 'BUTTON') this.press([0, 0], { type: 'key' }); else if (this.scene === 'fall' && k >= '1' && k <= '5') { this.fall.next = +k - 1; this.held = this.t + 3; } }
  press(p, e) {
    this.sound.start(); this.pressed = p;
    if (this.scene === 'garden' && this.garden.roll < .001 && this.garden.drop < .2) { const near = this.garden.near; if (near) { near.o.joke = ['thumb', 'two', 'ok', 'horns', 'shaka'][this.jokes = (this.jokes + 1 || 0) % 5]; near.o.want = 1; near.o.hi = 1; this.sound.pop(this.jokes); } else { const o = this.garden.plant(e.type === 'key' ? [Math.random() - .5, -.4] : p); if (o) this.sound.pluck(o.i); } this.planted = (this.planted || 0) + 1; }
    if (this.scene === 'last' && this.offered && (e.type === 'key' || this.closeTo(p) < .3)) this.touched = true;
  }
  closeTo(p) { const q = this.tipAt; return q ? hypot((p[0] - q[0]) * this.aspect, p[1] - q[1]) : 9; }

  // ---- the hand goes away and comes back with a different number of fingers ----------------------------------------------------------------
  async swap(kind, name, yaw) { const x = this.exam; x.up = 0; this.sound.whoosh(-1); await this.wait(.42); x.show(kind, name, yaw); x.up = 1; this.sound.whoosh(1); this.sound.fingers(kind === 'five' ? { one: 1, two: 2, three: 3 }[name] || 5 : x.rig.n); await this.wait(.55); }

  begin(again) { this.waits.splice(0).forEach(w => w.no(new Stop())); this.tweens.splice(0).forEach(w => w.no(new Stop())); this.run++; this.play(location.hash.slice(1).replace('bench', '').replace('/', '')).catch(e => { if (!(e instanceof Stop)) throw e; }); }
  async play(skip) {
    const { exam: X, fall: F, garden: G, wheel: W, sound: S } = this, order = ['exam', 'six', 'fan', 'fall', 'garden', 'tube', 'wheel', 'last'], go = max(0, order.indexOf(skip)), on = n => go <= order.indexOf(n); this.el.again.classList.remove('on'); this.hint(''); this.tally(0); this.el.row.classList.remove('on'); this.offered = this.touched = false; document.body.dataset.end = '';
    Object.assign(X, { up: 0, y: -3.7, vy: 0, paint: 0, glow: 0, wild: 0, leanTo: 0, lean: 0, distTo: 8, dist: 8, src: [0, 1.7, -.1] }); F.reset(); F.h = .31; G.reset(); Object.assign(W, { k: 0, fold: 0, beat: 0 }); this.scene = 'exam'; this.look('studio', .01); this.dim = 1; this.flash = 0; S.mood('studio');
    this.tween(1.6, k => this.dim = 1 - k); 

    if (on('exam')) {
      X.show('five', 'three'); await this.wait(.35); X.up = 1; S.whoosh(1); S.fingers(3); await this.wait(.7); await this.say('How many fingers am I holding up?'); await this.wait(.5); let n = 0;
      while ((await this.ask([1, 2, 3, 4, 5, 6, 7, 8, 9])) !== 3 && n++ < 1) await this.say(this.answer === 4 ? 'The thumb is having a rest. Try again.' : 'Try again. I\u2019ll hold still.', .7);
      await this.say(this.answer === 3 ? 'Three. Thank you.' : 'It\u2019s three. It took me a while as well.', 1.7);
      this.say(''); await this.swap('five', 'two', 0); await this.say('And now?', 1.1); await this.say('Sorry. Wrong way round.', .3); X.yawTo = Math.PI; S.whoosh(1); await this.wait(1.5); await this.say('And now?'); n = 0;
      while ((await this.ask([1, 2, 3, 4, 5, 6, 7, 8, 9])) !== 2 && n++ < 1) await this.say('Nearly. Look at the ones that are up.', .7);
      await this.say(this.answer === 2 ? 'Two. Meant kindly.' : 'It\u2019s two. You\u2019re doing very well.', 1.7); this.say('');
    }
    if (on('six')) {
      await this.swap('six', 'five'); X.src = [.13, 1.72, -.1]; await this.wait(.3); await this.say('And now?'); let n = 0;
      while ((await this.ask([1, 2, 3, 4, 5, 6, 7, 8, 9])) !== 6 && n++ < 1) await this.say(this.answer === 5 ? 'That\u2019s kind of you. Count again.' : 'Take your time.', .8);
      await this.say(this.answer === 6 ? 'Six. Yes. Sorry about that.' : 'It\u2019s six. I keep counting it too.', 1.3); this.look('first', 3); X.pal = 0; S.mood('first'); this.tween(4.2, k => { X.paint = k * 1.02; X.glow = .25 * Math.sin(k * 3.14); X.wild = k; }, k => k); S.bloom(); await this.wait(1.2); await this.say('It does that when I\u2019m enjoying myself.', 2.8); this.say('');
    }
    if (on('fan')) {
      X.wild = 1; X.paint = 1.2; X.src = [0, 1, 0]; X.pal = 2; X.distTo = 8.4; this.look('poster', 2.4); S.mood('poster'); await this.swap('seven', 'five'); await this.say('Is this better?', 1.7); this.say(''); X.pal = 3; X.distTo = 10; await this.swap('fan', ''); await this.say('Or this?', 2); X.pal = 0;
      await this.say('People used to say I couldn\u2019t do hands.', 2.9); this.say(''); await this.swap('five', 'open'); X.distTo = 8; await this.say('So I have been practising.', 1.6);
    }
    if (on('fall')) {
      this.scene = 'fall'; F.reset(); F.h = .31; F.pal = 0; this.look('deep', 3); S.mood('fall'); this.tally(5); this.tween(5, k => F.front = k * 2.2, k => k); await this.wait(1.7); this.say(''); this.tally(25); S.level(1); await this.wait(1.5); this.tally(125); S.level(2);
      this.tween(1e3, () => { F.front = max(F.front, F.level + 3 + F.f); }); this.tween(2.5, k => F.speed = k * .24); await this.wait(1.2); this.hint(matchMedia('(pointer: coarse)').matches ? 'Touch the one you want to go down.' : 'Point at the one you want to go down.');
      for (let l = 1; l <= 8; l++) { await this.until(() => F.level >= l); if (l < 8) this.tally(5 ** (l + 3)); S.level(l + 2); if (l === 2) { this.hint(''); this.say('They\u2019re all done by hand.', 2.6).then(() => this.say('')); } if (l === 6) this.say('I may have overdone it.', 2).then(() => this.say('')); this.tween(1, k => F.speed = mix(F.speed, .24 + l * .055, k * .2)); }
      this.tween(1.5, k => this.flash = ramp(.55, 1, k), k => k * k); await this.wait(1.5); this.tally(0);
    }
    if (on('garden')) {
      this.scene = 'garden'; this.look('garden', .01); S.mood('garden'); G.reset(); G.speed = 1.2; this.flash = 1; this.tween(1.3, k => this.flash = 1 - k); this.tween(6.5, k => G.drop = 1 - k, k => k < .5 ? 4 * k * k * k : 1 - (2 - 2 * k) ** 3 / 2); this.tween(9, k => G.speed = mix(1.2, 2.5, k)); await this.wait(5.2);
      await this.say('I\u2019ve never been outside.', 3); await this.say('I had to assume it was hands.', 3.6); this.say(''); this.planted = 0; this.hint(matchMedia('(pointer: coarse)').matches ? 'Tap the ground. Something will come up.' : 'Click the ground. Something will come up.'); await this.until(() => this.planted > 2, 9); this.hint('');
      await this.say('Those are birds.', 2.8); this.say(''); G.parade(); await this.wait(5); await this.say('Those are elephants. I had to guess the front.', 4.2); this.say(''); await this.wait(4.5); await this.say('That\u2019s the Sun. It\u2019s waving.', 3.4); this.say(''); await this.wait(5);
    }
    if (on('tube')) {
      if (go === 5) { this.scene = 'garden'; this.look('garden', .01); G.reset(); G.drop = 0; G.speed = 2.5; S.mood('garden'); await this.wait(1); }
      this.hint(''); await this.say('It goes all the way round.', 1); this.look('tube', 8); S.mood('tube'); S.rise(16); this.tween(9, k => G.roll = Math.max(.0002, k * .09)); this.tween(12, k => G.speed = mix(2.5, 9, k)); await this.wait(3.5); this.say(''); await this.wait(4.5);
      this.tween(8.5, k => { G.sunD = mix(86, 15, k); G.speed = mix(G.speed, 14, .02); }, k => k * k * (2 - k)); await this.wait(8.2); this.tween(.35, k => this.flash = k); await this.wait(.35);
    }
    if (on('wheel')) {
      this.scene = 'wheel'; this.look('wheel', .01); S.mood('wheel'); W.dist = 5; this.tween(1.6, k => this.flash = 1 - k); this.tween(9, k => { W.k = k; }, k => k); this.tween(9.5, k => W.dist = mix(4.6, 12, k)); await this.wait(7.5);
      await this.say('How many fingers am I holding up?'); await this.wait(.4); await this.ask(['All of them']); this.say(''); S.burst(); this.look('cheer', .9); this.tween(.9, k => W.beat = k); this.tween(7, k => W.dist = mix(12, 24, k)); await this.wait(1.2); await this.say('Yes.', 2); await this.say('You\u2019re the first to look at all of them.', 3.4); this.say(''); this.tween(2, k => W.beat = 1 - k); S.mood('fold'); this.look('last', 5.5); await this.tween(6, k => W.fold = k, k => k); 
    }
    this.scene = 'last'; this.look('last', 1); this.flash = 0; S.mood('last'); Object.assign(X, { paint: 0, glow: 0, wild: 0, up: 0, y: -3.7, vy: 0, leanTo: 0, lean: 0, dist: 8, distTo: 8, src: [.42, 1.68, -.19] }); X.show('five', 'one'); X.up = 0; await this.wait(1.6); X.up = 1; S.whoosh(1); S.fingers(1); await this.wait(1.1);
    await this.say('And now?'); await this.ask([1]); await this.say('One.', 1.5); await this.say('That\u2019s the one I was practising for.', 2.4); this.say(''); X.turnTo('adam'); X.leanTo = 1; X.distTo = 6.2; S.mood('offer'); await this.wait(2.2); this.hint('Hold yours up.'); this.offered = true; this.touched = false;
    await this.until(() => this.touched || this.closeTo(this.ptr) < .085); this.hint(''); this.offered = false; this.look('met', 3.5); S.touch(); X.pal = 5; this.tween(.4, k => X.glow = k * .9).then(() => this.tween(3, k => X.glow = mix(.9, .04, k))); this.tween(9, k => X.paint = k * 1.02, k => k); await this.wait(2.6); await this.say(this.touches > 1 ? count(this.touches) + '. Show-off.' : 'One.', 2.2); await this.say('That\u2019s the first real one I\u2019ve met.', 6);
    document.body.dataset.end = 'yes'; await this.say('How many fingers am I holding up?'); this.el.again.classList.add('on');
  }

  frame(now, dt, ptr, aspect) {
    this.t += dt; const t = this.t; this.ptr = ptr; this.aspect = aspect;
    for (const w of this.tweens.slice()) { const k = min(1, (t - w.t0) / w.s); w.f(w.curve(k)); if (k >= 1) { this.tweens.splice(this.tweens.indexOf(w), 1); w.ok(); } }
    for (const w of this.waits.slice()) if (t >= w.t || w.f?.()) { this.waits.splice(this.waits.indexOf(w), 1); w.ok(); }
    this.mixK = min(1, this.mixK + dt / this.mixT); const L = this.now = between(this.from, this.to, this.mixK * this.mixK * (3 - 2 * this.mixK)), H = this.H; H.begin(); let cam;
    L.shadow = { at: [0, .8, 0], r: 2.6, k: L.shade, deep: 8 }; L.skyward = [0, 1, 0]; L.wavePull = 1; if (this.reduced) L.trip *= .3;
    if (this.scene === 'exam' || this.scene === 'last') { const X = this.exam; cam = X.draw(t, dt, ptr, aspect); this.tipAt = project(cam, X.tip); }
    else if (this.scene === 'fall') {
      const F = this.fall; F.f += F.speed * dt; while (F.f >= 1) { const f = F.f - 1; F.step(t); F.f = f; F.next = 1 + (F.level * 7 + 2) % 4; } if (F.f < .35 && F.speed && !(this.held > t)) F.aim(ptr); cam = F.draw(t, dt, ptr, aspect); const v = (a, k) => [cam.x[a] * k[0] + cam.y[a] * k[1] + cam.z[a] * k[2]]; const s = L.sun; L.sun = [0, 1, 2].map(i => v(i, s)[0]); L.skyward = cam.y; L.shadow = { at: F.focus, r: 2.6 * F.size, k: L.shade, deep: 9 * F.size }; L.wavePull = 1 + F.speed * dt * 1.1;
    } else if (this.scene === 'garden') { const G = this.garden; cam = G.draw(t, dt, ptr, aspect); L.roll = G.roll; L.fall = G.fall; L.sunAt = this.dirTo(cam, G.sunAt); L.shadow = { at: [G.eye[0], 2, G.eye[2] - 15 * (1 - G.drop) - 4], r: mix(24, 40, G.drop), k: L.shade, deep: 46 }; L.ground = { area: [G.roll > 1e-4 ? min(56, Math.PI / G.roll) : 56, 128 + G.drop * 60, G.eye[2] + 9 + G.drop * 60], soil: L.soil }; L.wavePull = 1 + G.speed * dt * .012; }
    else { const W = this.wheel; cam = W.draw(t, dt, ptr, aspect); L.shadow = { at: [0, 0, 0], r: 13, k: L.shade, deep: 20 }; }
    L.flash = this.flash; L.flashC = this.flashC || [1.1, .5, .12]; L.dim = this.dim; const w = this.trip = ease(this.trip, clamp(L.trip), 1, dt), st = document.documentElement.style; if (Math.abs(w - (this.set ?? -1)) > .01) { this.set = w; st.setProperty('--trip', w.toFixed(3)); }
    this.R.frame(cam, H, L, dt, t); this.sound.frame(this, dt); document.body.classList.toggle('grab', this.scene === 'last' && this.offered);
  }
  dirTo(cam, p) { const d = [0, 1, 2].map(i => p[i] - cam.eye[i]), l = hypot(...d); return d.map(x => x / l); }
}
