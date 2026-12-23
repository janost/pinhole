// Runs the performance: the clock, the cameras, the light, the words, and what your hand does.
import { clamp, mix, smooth, ease, V, M, TAU } from './gl.js';
import { WATER } from './set.js';
import { NOTES, PIT, SURTITLES, at, quaver } from './score.js';

const AHEAD = .14, FINAL = at(29), LAST_BREATH = 7.2;

// Shots by bar: angle round her, distance, height, what it looks at, field of view, bars spent getting there.
const SHOTS = [
  [1, 0, 5, .9, [0, .9, 0], .49, 1], [2.6, .06, 3.9, 1.02, [0, .98, 0], .47, 1.6], [4.6, -.36, 2.75, 1.3, [0, 1.18, 0], .46, 1.4], [6.4, .3, 1.75, 1.52, [.02, 1.46, 0], .42, 1.2], [8.3, .5, 2.5, .95, [0, .84, 0], .52, 1.5],
  [10.3, -.42, 4.7, .5, [.05, .82, 0], .47, 1.4], [12.5, -.08, 3.7, .86, [0, .98, 0], .52, 1.4], [14.5, .1, 1.85, .66, [.02, .5, .1], .5, .7], [15.8, .42, 1.95, .8, [.12, .56, 0], .5, .7], [16.8, .16, 3, .95, [0, .82, 0], .5, .8], [17.75, 0, 4.5, .78, [0, .94, 0], .48, .6],
  [18.9, -.2, 2.9, 1.35, [0, 1.1, 0], .48, .9], [20.6, -2.85, 2.35, 1.32, [0, 1.1, .5], .74, 2], [24.3, -5.6, 3.1, .72, [0, .92, 0], .5, 1.6], [25.8, -6.283, 4.6, .82, [0, .95, 0], .48, .8], [26.9, -6.2, 1.72, 1.56, [0, 1.5, 0], .42, .8], [27.9, -6.4, 2.9, 1.2, [0, 1.12, 0], .48, 1.3], [28.95, -6.283, 5, .86, [0, .92, 0], .49, 1.6],
];
// Thickness of the film in nanometres from neckline to hem. The words "pink, green, violet, gold, silver, nothing" are simply what water does on the way down.
const FILM = [
  [1, 190, 255, 345, 470, 620], [3, 175, 245, 335, 462, 610], [6, 130, 225, 320, 450, 600], [7.6, 30, 195, 305, 445, 595], [9.5, 14, 160, 310, 470, 620], [14, 12, 140, 400, 560, 660], [14.8, 11, 300, 655, 668, 680], [15.8, 11, 290, 646, 658, 670],
  [16, 11, 260, 566, 576, 588], [16.82, 10, 240, 556, 566, 578], [17, 10, 200, 474, 484, 494], [17.78, 10, 180, 462, 472, 482], [18, 9, 112, 178, 187, 197], [18.8, 9, 100, 164, 176, 186], [19.1, 8, 58, 100, 116, 128], [20, 8, 34, 88, 106, 118], [20.4, 7, 14, 46, 84, 108], [21.5, 7, 11, 30, 80, 118], [23, 7, 9, 18, 68, 116], [25, 6, 8, 11, 44, 128], [26.8, 6, 7, 9, 18, 96], [28, 6, 6, 8, 11, 60], [29, 6, 6, 7, 9, 44], [30.5, 6, 6, 6, 7, 12], [40, 6, 6, 6, 6, 7],
];
const POSES = [[1, 'clasp'], [2.8, 'heart'], [3.9, 'offer'], [5, 'brow'], [6, 'clasp'], [6.9, 'heart'], [7.4, 'point'], [8.4, 'low'], [9.9, 'clasp'], [10.7, 'offerL'], [11.6, 'offer'], [12.7, 'heart'], [13.6, 'wide'], [14.2, 'low'], [14.9, 'offerL'], [15.9, 'offer'], [16.9, 'wide'], [17.9, 'soar'], [18.9, 'low'], [20.2, 'clasp'], [20.9, 'wide'], [21.9, 'low'], [22.9, 'offer'], [23.9, 'offerL'], [24.9, 'wide'], [25.6, 'soar'], [27.05, 'spent'], [27.5, 'heart'], [28, 'offer'], [28.4, 'wide'], [29, 'soar']];
const TINTS = [[15, 1, .32, .55], [16, .25, 1, .62], [17, .5, .34, 1], [18, 1, .72, .24], [19, .6, .75, 1]];

const between = (table, x) => { let i = 0; while (i < table.length - 2 && table[i + 1][0] <= x) i++; const a = table[i], b = table[i + 1], t = smooth(a[0], b[0], x); return a.slice(1).map((v, k) => mix(v, b[k + 1], t)); };

export class Show {
  constructor(render, sound, page) {
    Object.assign(this, { render, sound, page }); this.diva = render.diva; this.foam = render.foam;
    this.s = { time: 0, dusk: .45, night: 0, candles: 1, gust: 0, voice: 0, pitch: .3, eye: [0, .9, 5], look: [0, .9, 0], up: [0, 1, 0], fov: .49, pointer: [9, 9, 0, 0], poke: 0, stir: .5, flat: 0, thickness: FILM[0].slice(1), burst: -1, fill: 9, gain: 2.5, focus: 5, blur: 1, beat: 0, tint: [0, 0, 0], thin: 1, ring: [0, 0, -99, 0], wireGlow: 0, burstAge: 0, burstSpeed: 1.25, run: 0, steam: 1, fade: 0, exposure: .82 };
    this.d = { voice: 0, vowel: '', breath: 0, lids: .75, dead: false };
    this.phase = 'wait'; this.t = 0; this.rounds = 0; this.mouse = { x: 9, y: 9, vx: 0, vy: 0, down: false }; this.drops = []; this.nextDrip = 3; this.early = 0; this.par = [0, 0];
    this.reset();
  }
  reset() { this.head = 0; this.seen = 0; this.iNote = this.iPit = this.iTitle = 0; this.playing = []; this.note = null; this.spent = 0; this.held = 0; this.holding = false; this.finalFor = 0; this.asked = false; }
  go(phase) { this.phase = phase; this.t = 0; this.page.phase(phase, this.rounds); }

  begin() {
    this.sound.open(); if (this.phase !== 'wait') return;
    this.reset(); this.go('aria'); this.page.say(); for (let i = 0; i < 260; i++) this.foam.kick(Math.random() * this.foam.n | 0, this.s.time + Math.random() * .8);
  }

  // ── your hand ──
  press(x, y) {
    const m = this.mouse; m.x = x; m.y = y; m.down = true; if (this.phase === 'wait') return this.begin();
    this.sound.open(); const i = this.foam.pick(this.render.vp, x, y, this.render.w / this.render.h);
    if (i >= 0 && i === this.foam.last && this.phase !== 'aria' && this.phase !== 'ovation') { this.foam.kick(i, this.s.time); this.page.aside('(Not that one.)'); return; }
    if (i >= 0) { m.popping = true; this.burstBubble(i); if (this.phase === 'aria' && this.early++ < 2) this.page.aside(['(Somebody has clapped too early.)', '(And somebody else.)'][this.early - 1]); return; }
    if (this.phase === 'aria') this.holding = true; this.s.poke = 1;
  }
  move(x, y) {
    const m = this.mouse; if (m.x < 5) { m.vx += (x - m.x) * 9; m.vy += (y - m.y) * 9; } m.x = x; m.y = y; m.moved = true;
    if (m.down && m.popping) { const i = this.foam.pick(this.render.vp, x, y, this.render.w / this.render.h); if (i >= 0 && i !== this.foam.last) this.burstBubble(i); }
  }
  lift() { this.mouse.down = this.mouse.popping = false; this.holding = false; }
  burstBubble(i, quiet = 1) { const p = this.foam.pos(i); if (!this.foam.pop(i, this.s.time)) return; const c = M.apply(this.render.vp, p); this.sound.pop(p[3], c[0] * .8, quiet * clamp(3.4 / c[2], .25, 1.2)); }

  // ── the clock ──
  aria(dt) {
    const S = this.sound, now = S.live ? S.now : 0, note = this.note, final = this.head >= FINAL;
    if (final) this.finalFor += dt;
    // A held note stops the score; a rest lets it run on to the next note.
    const stop = this.holding && note && this.head < note.pos + note.len; if (stop !== this.stopped) { this.stopped = stop; S.swell(stop || final); }
    if (stop) { this.held += dt; this.spent += dt * .058; if (!this.taught && this.held > 1.2) { this.taught = true; this.page.hint(); } }
    const rate = 1 / quaver(this.head); if (!stop) this.head = Math.min(FINAL + 30, this.head + dt * rate);
    this.seen = Math.min(this.head, Math.max(this.seen, stop ? this.seen + dt * rate : this.head - AHEAD * rate));
    const when = pos => now + AHEAD - (this.head - pos) / rate;
    for (; this.iNote < NOTES.length && NOTES[this.iNote].pos <= this.head; this.iNote++) {
      const n = NOTES[this.iNote], t = when(n.pos); this.note = n; this.noteOff = false; S.sing({ type: 'thin', x: smooth(at(19), at(29), n.pos) * .55 + .25 * smooth(.3, 1, this.spent) });
      S.sing({ type: 'note', t, midi: n.midi, dur: n.len / rate, on: n.on, vowels: n.vowels, main: n.main, coda: n.coda, vel: n.vel });
    }
    const n = this.note; if (n?.last && !this.noteOff && !stop && this.head >= n.pos + n.len) { this.noteOff = true; S.sing({ type: 'off', t: when(n.pos + n.len) }); }
    const next = NOTES[this.iNote]; if (next?.first && !stop && next.pos - this.head < 1.4 && this.inhaled !== next) { this.inhaled = next; S.sing({ type: 'breath', t: when(next.pos) - .42 }); }
    if (S.ctx) {
      for (const p of this.playing) if (!p.gone && this.head >= p.end && !stop) { p.gone = true; S.release(p.note, when(p.end)); } this.playing = this.playing.filter(p => !p.gone);
      for (; this.iPit < PIT.length && PIT[this.iPit].pos <= this.head; this.iPit++) { const e = PIT[this.iPit], h = S.play(e, when(e.pos), { shiver: e.pos >= FINAL && e.ins === 'strings' }); if (h) this.playing.push({ note: h, end: e.pos + e.len }); }
    }
    for (; this.iTitle < SURTITLES.length && SURTITLES[this.iTitle][0] <= this.seen; this.iTitle++) { const [, it, en, len] = SURTITLES[this.iTitle]; this.titleEnd = SURTITLES[this.iTitle][0] + len; this.page.say(it, en); }
    if (this.titleEnd && this.seen > this.titleEnd) { this.titleEnd = 0; this.page.say(); }
    // The end: the last note runs out, or you have held her for longer than there was of her.
    if (this.spent >= 1 || (final && this.finalFor > LAST_BREATH && !this.holding) || (final && this.finalFor > 15)) { this.cutShort = !final; this.die(); }
  }
  die() { const S = this.sound; S.cut(); S.swell(false); S.pit?.gain.setTargetAtTime(1.75, S.now + .3, .1); for (let k = 0; k < 46; k++) S.live && S.pop(.05 + Math.random() * .1, (Math.random() - .5) * .9, .75 - k * .012, S.now + (k / 46) ** 1.4 * 1.05); this.holding = this.stopped = false; this.go('burst'); this.page.say(); }

  update(dt) {
    const { s, d, foam, diva, page, sound } = this, T = s.time += dt; this.t += dt; const t = this.t, phase = this.phase; // a change of phase takes effect on the next frame
    s.fade = Math.min(1, s.fade + dt * 1.3);
    const m = this.mouse; m.vx *= Math.exp(-dt * 9); m.vy *= Math.exp(-dt * 9); s.pointer = [m.x, m.y, clamp(m.vx * .5, -2, 2), clamp(m.vy * .5, -2, 2)]; s.poke = Math.max(0, s.poke - dt * 6); d.push = [m.x < 5 ? m.vx * .1 : 0, 0];
    if (m.moved && !m.down && this.render.vp) { m.moved = false; const i = foam.pick(this.render.vp, m.x, m.y, this.render.w / this.render.h, 1); if (i >= 0 && i !== m.over) foam.kick(i, T); m.over = i; } // they flinch
    let pos = 1 + this.seen / 12, voice = 0, lids = .75, stir = .55, dusk = .45, night = 0, candles = 1, exposure = .82, tint = [0, 0, 0], beat = 0, flat = 0, gust = 0, breath = .5 + .5 * Math.sin(T * 1.25);

    if (phase === 'aria') {
      this.aria(dt); pos = 1 + this.seen / 12; const i = NOTES.findLastIndex(n => n.pos <= this.seen), n = NOTES[i], on = n && this.seen < n.pos + n.len, final = pos >= 29;
      if (on) { voice = n.vel * (.75 + .25 * smooth(0, 3, this.seen - n.pos)) * (1 + .5 * (this.stopped ? clamp(this.held * .25) : 0)) * (final ? .7 + .5 * clamp(this.finalFor / 7) : 1); s.pitch = ease(s.pitch, (n.midi - 60) / 26, 14, dt); }
      d.vowel = on ? n.shape : ''; const nx = NOTES[i + 1]; breath = nx?.first && nx.pos - this.seen < 1.6 ? 1.3 : on ? .75 - .7 * clamp((this.seen - n.pos) / 20) : .4;
      const p = POSES.findLast(p => p[0] <= pos); if (p) diva.pose = p[1];
      lids = on && n.vel > .75 && n.len > 2.5 ? .12 : .8; stir = .55 + voice * .5; beat = Math.sin(this.seen / 3 * Math.PI) * (pos > 11 && pos < 19 ? .5 : .25);
      const k = TINTS.findLast(k => k[0] <= pos + .04); if (k && pos < 21) { const a = k[0] === 19 ? .16 : .34, f = smooth(0, .12, pos - k[0]) * (k[0] === 18 ? 1.3 : 1) * (k[0] === 19 ? 1 - smooth(19.6, 20.4, pos) : 1); tint = k.slice(1).map(x => x * a * f); }
      const cold = smooth(18.9, 19.6, pos); candles = 1 + .22 * smooth(17.95, 18.3, pos) * (1 - cold) - .42 * cold + .2 * smooth(25, 26, pos) * (1 - smooth(27, 27.3, pos)); dusk = .45 + .4 * cold; night = smooth(9, 15, pos); gust = voice > .8 ? voice * .8 : 0;
      flat = .82 * smooth(14.5, 14.95, pos) * (1 - smooth(18.95, 19.4, pos)); s.wireGlow = voice * .35; if (this.stopped) gust = 1;
    } else s.wireGlow = 0;
    if (phase === 'wait' || phase === 'aria') {
      const from = between(FILM, pos), left = 1 - clamp(this.spent) ** 1.4; s.thickness = from.map((h, i) => ease(s.thickness[i], Math.max(5, h * (this.spent ? left : 1)), phase === 'wait' ? .5 : 5, dt));
    }
    if (phase === 'wait') { d.dead = false; diva.pose = 'clasp'; d.vowel = ''; s.burst = -1; s.burstAge = 0; if (s.fill > 1.5) s.fill = 9; }

    if (phase === 'burst') {
      // It goes from the top, in about a second, and takes every bit of her with it.
      s.burstAge = t; s.burst = -.12 + t * s.burstSpeed; d.dead = true; d.vowel = t < .25 ? 'a' : ''; lids = t < 1.4 ? .1 : 0; breath = 0; candles = .6; dusk = .85; night = 1; gust = Math.max(0, 1.4 - t); stir = 0;
      if (t > 2.3) diva.pose = 'spent';
      if (this.cutShort && t > 2.2 && !this.asked) { this.asked = true; page.say('', '(That was not the end. It is now.)'); }
      if (t > 2.9 && t - dt <= 2.9) this.drip(.75);
      if (t > (this.cutShort ? 7 : 5.6)) { page.say(); this.go('ovation'); this.claps = 0; this.due = 1; }
    }
    if (phase === 'ovation') {
      s.burstAge += dt; d.dead = true; lids = 0; breath = 0; candles = .85; dusk = .62; night = 1; stir = 0;
      const lone = [0, 1.5, 2.4, 2.7, 3.3, 3.5], rate = t < 3.6 ? 0 : Math.min(260, 7 * Math.exp((t - 3.6) * .62));
      while (this.claps < lone.length && t > lone[this.claps]) { this.claps++; this.clap(1.3); }
      this.due = (this.due ?? 0) + rate * dt; while (this.due >= 1 && foam.alive > 1) { this.due--; this.clap(rate > 60 ? .85 : 1); }
      if (t > 4 && !this.told) { this.told = 1; page.say('', '(Applause.)'); } if (t > 9 && this.told === 1) { this.told = 2; page.say('', 'Each of them can do it once.'); }
      foam.cover = ease(foam.cover, .1 + .9 * (foam.alive / foam.n) ** .8, 2, dt); page.count(foam.alive);
      if (foam.last < 0 && foam.alive < foam.n * .6) foam.chooseLast();
      if (foam.alive <= 1) { this.told = 0; this.home = this.follow = foam.pos(foam.last); this.go('last'); page.say(); }
    }
    if (phase === 'last') {
      d.dead = true; lids = 0; breath = 0; candles = .72; dusk = .5; night = 1; stir = 0; foam.cover = Math.max(0, foam.cover - dt * .06); page.count(t < 5 ? 1 : 0);
      const h = this.home, r = h[3], sit = WATER + r * .8, goal = [0, 1.37, .02], k = smooth(8.5, 17, t), a = [h[0], mix(h[1], sit, smooth(0, 4.5, t)) + Math.sin(T * 1.6) * .008, h[2]], c1 = [h[0] * 1.5, 1.7, h[2] * .8], c2 = [-.5, 1.95, .8], u = 1 - k;
      const p = [0, 1, 2].map(i => u * u * u * a[i] + 3 * u * u * k * c1[i] + 3 * u * k * k * c2[i] + k * k * k * goal[i]); foam.move(foam.last, [...p, r * (1 - .25 * k)]); this.follow = p;
      if (t > 3 && t - dt <= 3) page.say('', '(One of them has stayed.)'); if (t > 7 && t - dt <= 7) page.say();
      if (t > 8.9 && t - dt <= 8.9) s.ring = [h[0], h[2], T, 1];
      if (t > 17) { foam.hide(foam.last); sound.pop(.1, 0, .8); sound.drip(.35); this.go('again'); s.burst = -1; s.burstAge = 0; s.fill = -.12; s.thickness = [330, 420, 520, 640, 760]; }
    }
    if (phase === 'again') {
      s.fill = Math.min(1.7, -.12 + t * .3); d.dead = t < 2.6; candles = mix(.72, 1, smooth(0, 6, t)); night = 1 - smooth(3, 14, t); stir = 1; lids = smooth(2.4, 3.6, t); breath = t < 2.6 ? 0 : 1; if (t > 2.4) diva.pose = t < 6 ? 'away' : 'clasp';
      s.run = smooth(5, 5.4, t) * (1 - smooth(13.2, 13.7, t)); if (t > 5 && t - dt <= 5) { sound.water(.24); foam.cover = 1; foam.fillR = -2; foam.refill(T, 1.5); foam.last = -1; } if (t > 13.3 && t - dt <= 13.3) sound.water(0);
      if (t > 5) foam.fillR = -2 + (t - 5) * 1.75; if (t > 6 && t - dt <= 6) page.say('', 'She has never sung before.');
      const f = FILM[0].slice(1); if (t > 5) s.thickness = s.thickness.map((h, i) => ease(h, f[i], .35, dt));
      if (t > 14.5) { foam.fillR = 99; s.run = 0; this.rounds++; this.reset(); this.go('wait'); }
    }

    // Drips from the right-hand tap: always a G, which is the note she never gets to.
    if (phase === 'wait' || phase === 'last' || (phase === 'aria' && pos > 19.95 && pos < 20.9)) { this.nextDrip -= dt; if (this.nextDrip < 0) { this.nextDrip = phase === 'aria' ? 9 : 4.2 + Math.random() * 3; this.drip(phase === 'wait' ? .16 : .5); } }
    const spout = this.render.house.spouts[1], floor = foam.cover > .4 && foam.fillR > 3 ? -.15 : WATER; this.beads = [];
    this.drops = this.drops.filter(q => { q.t += dt; const y = spout[1] - .05 - 3.2 * q.t * q.t; if (y > floor) { this.beads.push([spout[0], y, spout[2], .034]); return true; } if (foam.cover < .4) s.ring = [spout[0], spout[2], T, .8]; sound.drip(q.v); return false; });

    // The foam is never quite silent.
    if (sound.live && Math.random() < dt * (phase === 'aria' ? 7 : phase === 'wait' ? 16 : 0) * foam.alive / foam.n) sound.pop(.03, Math.random() * 1.6 - .8, .03 + .05 * Math.random());

    s.voice = ease(s.voice, voice, 9, dt); d.voice = s.voice; d.lids = lids; d.breath = breath; s.stir = ease(s.stir, stir, 1.5, dt); s.dusk = ease(s.dusk, dusk, .7, dt); s.flat = flat; s.night = ease(s.night, night, .7, dt); s.candles = ease(s.candles, candles, .9, dt); s.exposure = exposure; s.beat = beat; s.gust = ease(s.gust, gust, 3, dt); s.tint = s.tint.map((x, i) => ease(x, tint[i], 4, dt));
    this.camera(dt, pos); diva.update(dt, d); foam.upload([...diva.pearls, ...this.beads]);
  }
  drip(v) { this.drops.push({ t: 0, v }); }
  clap(v) { const i = this.foam.clap(this.s.time, this.foam.last); if (i >= 0) { const p = this.foam.pos(i), c = M.apply(this.render.vp, p); this.sound.pop(p[3], clamp(c[0]) * .8, v * clamp(4 / Math.abs(c[2]), .3, 1)); } }

  camera(dt, pos) {
    const { s, phase, t } = this, tall = clamp(1.02 / (this.render.w / this.render.h), 1, 1.75); let shot;
    if (phase === 'aria' || phase === 'wait') {
      let i = 0; while (i < SHOTS.length - 1 && SHOTS[i + 1][0] <= pos) i++; const b = SHOTS[i], a = SHOTS[Math.max(0, i - 1)], k = i ? smooth(0, b[6], pos - b[0]) : 1, e = k * k * (3 - 2 * k) * .5 + k * .5;
      const away = Math.sin(e * Math.PI) * (Math.abs(b[1] - a[1]) > 2 ? .75 : 0); shot = [mix(a[1], b[1], e), mix(a[2], b[2], e) + away - (pos - b[0]) * .02, mix(a[3], b[3], e), V.mix(a[4], b[4], e), mix(a[5], b[5], e)];
    } else if (phase === 'burst') shot = [-TAU, 5 + t * .06, .88, [0, .9, 0], .49];
    else if (phase === 'ovation') { const e = smooth(1, 9, t), f = smooth(11, 21, t); shot = [-TAU + .1 * e, mix(5.3, 7.3, e) - f * .9, mix(.9, 2.9, e) - f * 1.1, [0, mix(.9, .1, e), mix(0, 1.9, e)], mix(.49, .66, e)]; }
    else if (phase === 'last' || phase === 'again') {
      const h = this.home, p = this.follow, e = smooth(1, 7, t), g = phase === 'again' ? 1 : smooth(10.5, 17, t), eye0 = [h[0] * .35 + .25, WATER + .42, h[2] + 2.3], az = [1, 2, 3];
      const wide = [Math.sin(.1) * 6.4, 1.8, 6.3], from = V.mix(wide, eye0, e), look = V.mix([0, .1, 1.9], p, e), end = phase === 'again' ? smooth(3.5, 13, t) : 0;
      this.free = { eye: V.mix(V.mix(from, [.28, 1.32, 2.7], g), [0, .9, 5], end), look: V.mix(V.mix(look, [0, 1.12, 0], g), [0, .9, 0], end), fov: mix(mix(.66, .5, e), .49, g) };
    }
    const m = this.mouse, k = m.x < 5 ? 1 : 0; this.par[0] = ease(this.par[0], m.x * k, 1.6, dt); this.par[1] = ease(this.par[1], m.y * k, 1.6, dt);
    let eye, look, fov; if (shot) { const [a, r, h, l, f] = shot, A = a + this.par[0] * .07 + Math.sin(s.time * .11) * .025; look = l; fov = f; eye = [Math.sin(A) * r, h + this.par[1] * .12 + Math.sin(s.time * .17) * .015, Math.cos(A) * r]; this.free = null; } else { ({ eye, look, fov } = this.free); eye = [eye[0] + this.par[0] * .15, eye[1] + this.par[1] * .08, eye[2]]; }
    this.zoom = ease(this.zoom ?? 1, this.stopped ? .8 : 1, this.stopped ? .55 : 1.6, dt); const wide = 2 * Math.atan(Math.tan(fov / 2) * tall * this.zoom); s.eye = eye; s.look = look; s.fov = wide;
    // "Now look through me": the focus leaves her and finds the audience.
    const through = phase === 'aria' ? smooth(21.6, 22.4, pos) * (1 - smooth(24.2, 25, pos)) : 0, subject = mix(this.free ? V.len(V.sub(eye, this.phase === 'last' ? this.follow : [0, .9, 0])) : Math.hypot(eye[0], eye[2]), 5.6, through); s.focus = this.focus = ease(this.focus ?? subject, subject, 4, dt); s.blur = 1;
  }
}
