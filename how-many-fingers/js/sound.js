// Everything heard is a hand: a thumb piano, snaps, claps, pats on the knee, palms rubbed together, and birds whistled through cupped fists.
// There are five notes, one for each finger, and five beats in the bar.
const { min, max, pow, exp, sin, PI, random, floor, abs } = Math;
const FIVE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3], HOME = 146.83, EIGHTH = .262, semis = n => pow(2, n / 12), note = i => HOME * FIVE[(i % 5 + 5) % 5] * pow(2, floor(i / 5));
const CHORDS = [[0, 7, 14, 16], [-3, 4, 12, 16], [-7, 5, 12, 16], [-5, 7, 14, 21]];
const RIFF = [[0, 2, 4, 7, 6, 4, 5, 7, 4, 2], [1, 4, 6, 8, 6, 4, 5, 3, 4, 1], [0, 3, 5, 7, 8, 5, 6, 3, 5, 2], [2, 4, 5, 9, 7, 5, 6, 4, 2, 1]];
// how much of each player there is in each part
const MOODS = {
  studio: { pad: .2 }, first: { pad: .5, piano: .45, thin: 2 }, poster: { pad: .5, piano: .9, pat: .8, snap: .9, bass: .8, rub: .4 }, fall: { pad: .35, spiral: 1, bass: .3, pat: .35 },
  garden: { pad: .6, piano: .8, pat: .7, snap: .7, bass: .8, rub: .5, birds: 1, clap: .35 }, tube: { pad: .7, piano: .8, spiral: .8, pat: 1, snap: .8, clap: .9, bass: .9, rub: .8 }, wheel: { pad: 1.1, choir: 1, piano: .9, pat: 1, clap: 1, snap: .5, bass: 1, rub: .6 },
  fold: { pad: .6, choir: .4, piano: .3, thin: 2 }, last: {}, offer: { pad: .35, high: 1 }, met: { pad: .9, choir: .25, piano: .4, thin: 2 },
};

export class Sound {
  on = true; mix = {}; goal = MOODS.studio; prog = 0;
  start() { if (!this.on) return; if (!this.ctx) { try { this.build(new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' })); } catch { this.on = false; return; } } if (this.ctx.state === 'suspended') this.ctx.resume(); }
  build(ctx) {
    this.ctx = ctx; const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; }, comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3.5; comp.attack.value = .006; comp.release.value = .22; this.out = g(.0001, ctx.destination); this.out.gain.setTargetAtTime(1.1, ctx.currentTime, .15); comp.connect(this.out); this.dry = g(1, comp);
    const N = ctx.sampleRate * 2.6 | 0, ir = ctx.createBuffer(2, N, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < N; i++) { const t = i / N; l += ((random() * 2 - 1) - l) * (.55 - .45 * t); d[i] = l * pow(1 - t, 2.6) * min(1, i / 300); } } const v = ctx.createConvolver(); v.buffer = ir; v.connect(g(.5, comp)); this.wet = g(1, v);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); { const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1; } this.next = ctx.currentTime + .05; this.beat = 0; this.spin = [0, 0, 0, 0, 0, 0];
  }
  toggle() { this.on = !this.on; document.querySelector('#sound').setAttribute('aria-pressed', this.on); if (this.on) this.start(); if (this.ctx) this.out.gain.setTargetAtTime(this.on ? 1.1 : 0, this.ctx.currentTime, .06); }
  hush(h) { if (this.ctx) h ? this.ctx.suspend() : this.on && this.ctx.resume(); }
  mood(m) { this.goal = MOODS[m]; }

  // ---- players ---------------------------------------------------------------------------------------------------------------------------
  env(t, v, a, d, pan = 0, wet = .3) { const c = this.ctx, g = c.createGain(), p = c.createStereoPanner(); p.pan.value = max(-1, min(1, pan)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(0, t + a, d / 4.6); g.connect(p); p.connect(this.dry); if (wet) { const w = c.createGain(); w.gain.value = wet; p.connect(w); w.connect(this.wet); } return g; }
  osc(type, f, t, end, to) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(to); o.start(t); o.stop(end); return o; }
  hiss(t, len, type, f, q, to) { const s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(to); s.start(t, random()); s.stop(t + len); return b; }
  /** A tine of a thumb piano. */
  tine(t, f, v = .2, pan = 0, wet = .35) { const d = min(2.4, 1.1 * pow(300 / f, .45)), g = this.env(t, v, .002, d, pan, wet); this.osc('sine', f, t, t + d * 1.3, g); const h = this.env(t, v * .22, .001, .16, pan, wet); this.osc('sine', f * 5.42, t, t + .25, h); if (f < 700) { const o = this.env(t, v * .16, .002, d * .5, pan, 0); this.osc('triangle', f * 2, t, t + d * .7, o); } }
  snap(t, v = .3, pan = .2) { const g = this.env(t, v, .0008, .05, pan, .5); this.hiss(t, .09, 'bandpass', 2300, 2.2, g); const h = this.env(t + .007, v * 1.2, .0006, .035, pan, .4); this.hiss(t + .007, .07, 'bandpass', 3400, 1.6, h); }
  clap(t, v = .3, pan = -.2) { for (const [d, k] of [[0, .6], [.011, .7], [.024, 1]]) { const g = this.env(t + d, v * k, .0008, k === 1 ? .12 : .02, pan, .45); this.hiss(t + d, .2, 'bandpass', 1150 + 300 * random(), 1.3, g); } }
  pat(t, v = .6) { const g = this.env(t, v, .002, .26, 0, .08), o = this.osc('sine', 130, t, t + .4, g); o.frequency.exponentialRampToValueAtTime(52, t + .11); const h = this.env(t, v * .3, .001, .03, 0, .1); this.hiss(t, .05, 'lowpass', 900, .5, h); }
  rub(t, v = .1, long = .13) { const g = this.env(t, v, long * .45, long * .8, .35, .12); this.hiss(t, long * 2, 'bandpass', 5200, .7, g); }
  low(t, f, len, v = .3) { const g = this.env(t, v, .012, len, 0, .04); this.osc('sine', f, t, t + len * 1.3, g); const h = this.env(t, v * .25, .01, len * .5, 0, 0); this.osc('triangle', f * 2, t, t + len * .8, h); }
  /** A bird, whistled through two hands. */
  whistle(t, v = .07, pan = 0) { const f = 520 + random() * 240, n = 2 + floor(random() * 2); for (let i = 0; i < n; i++) { const a = t + i * .24, L = i === n - 1 ? .42 : .15, g = this.env(a, v, .03, L, pan, .7), o = this.osc('sine', f * (i ? .94 : 1.06), a, a + L * 1.4, g); o.frequency.linearRampToValueAtTime(f * (i === n - 1 ? .86 : 1.02), a + L); const h = this.env(a, v * .35, .03, L * .7, pan, .3); this.hiss(a, L, 'bandpass', f * 2, 3, h); } }
  /** A held chord. `ah` sends it through the shape of an open mouth. */
  hold(t, chord, len, v, ah, up = 0) {
    const c = this.ctx, g = c.createGain(), f = c.createBiquadFilter(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + len * .35); g.gain.setValueAtTime(v, t + len * .75); g.gain.linearRampToValueAtTime(0, t + len * 1.3); f.type = 'lowpass'; f.frequency.value = ah ? 3200 : 620 + 500 * up; f.connect(g); g.connect(this.dry); const w = c.createGain(); w.gain.value = .8; g.connect(w); w.connect(this.wet); let into = f;
    if (ah) { into = c.createGain(); for (const [hz, q, k] of [[720, 7, 1], [1150, 9, .6], [2700, 10, .2]]) { const b = c.createBiquadFilter(), k2 = c.createGain(); b.type = 'bandpass'; b.frequency.value = hz; b.Q.value = q; k2.gain.value = k * 2.4; into.connect(b); b.connect(k2); k2.connect(f); } }
    chord.forEach((n, i) => { for (const d of [-5, 6]) { const o = this.osc(ah ? 'sawtooth' : i ? 'triangle' : 'sine', HOME * semis(n + 12 * up + (ah && !i ? 12 : 0)), t, t + len * 1.35, into); o.detune.value = d + (random() - .5) * 4; if (ah) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 4.6 + random(); lg.gain.value = 9; l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(t + len * 1.35); } } });
  }
  applause(t, len, v) {
    const c = this.ctx, sr = c.sampleRate, N = sr * 3 | 0; if (!this.crowd) { const b = this.crowd = c.createBuffer(2, N, sr); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let k = 0; k < 800; k++) { const at = floor(random() * N), L = 500 + floor(random() * 700), a = pow(random(), 2) * .5 + .08, f = .10 + random() * .16; let y1 = 0, y2 = 0; const r = .93, c1 = 2 * r * Math.cos(f * 1.4), c2 = -r * r; for (let i = 0; i < L; i++) { const y = (random() * 2 - 1) * exp(-i / 190) + c1 * y1 + c2 * y2; y2 = y1; y1 = y; d[(at + i) % N] += y * a * .12; } } } }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.crowd; s.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .7); g.gain.setTargetAtTime(0, t + len * .45, len * .2); s.connect(g); g.connect(this.dry); const w = c.createGain(); w.gain.value = .35; g.connect(w); w.connect(this.wet); s.start(t); s.stop(t + len * 1.6);
  }

  // ---- the band --------------------------------------------------------------------------------------------------------------------------
  /** Plays everything that falls before `until`. */
  run(until) {
    while (this.next < until) {
      const t = this.next, b = this.beat++, i = b % 10, bar = floor(b / 10), ch = CHORDS[bar % 4], m = this.mix; for (const k of ['pad', 'piano', 'pat', 'snap', 'bass', 'rub', 'clap', 'birds', 'choir', 'spiral', 'thin', 'high']) m[k] = k === 'thin' ? this.goal.thin || 0 : (m[k] || 0) + ((this.goal[k] || 0) - (m[k] || 0)) * .3; const on = k => m[k] > .03;
      if (i === 0 && on('pad')) this.hold(t, ch, EIGHTH * 10, .042 * m.pad, false, m.high > .5 ? 1 : 0); if (i === 0 && on('choir')) this.hold(t, ch, EIGHTH * 10, .030 * m.choir, true, 1);
      if (on('piano') && !(m.thin && i % 2)) { const n = RIFF[bar % 4][i]; this.tine(t, note(n + 5) * (m.thin ? 1 : 1), .10 * m.piano * (i === 0 || i === 3 || i === 6 || i === 8 ? 1.25 : .8), (i % 5 - 2) * .22); }
      if (on('pat') && (i === 0 || i === 3 || i === 8 || (i === 7 && bar % 2))) this.pat(t, .50 * m.pat * (i ? .8 : 1)); if (on('snap') && (i === 2 || i === 6)) this.snap(t, .22 * m.snap, .25); if (on('clap') && (i === 6 || (i === 9 && bar % 2))) this.clap(t, .20 * m.clap); if (on('rub')) this.rub(t + (i % 2 ? .012 : 0), .035 * m.rub * (i % 2 ? .6 : 1));
      if (on('bass') && (i === 0 || i === 3 || i === 6)) this.low(t, HOME / 2 * semis(ch[0] + (i === 6 ? 7 : 0)), EIGHTH * 2.4, .20 * m.bass); if (on('birds') && random() < .11 * m.birds) this.whistle(t + random() * .2, .030 + random() * .03, random() * 1.6 - .8);
      if (on('spiral')) this.spiral(t, EIGHTH, .11 * m.spiral); this.next += EIGHTH;
    }
  }
  /** Six players share the riff, each an octave higher and twice as fast as the last. Falling makes them all climb, and they fade in low and out high, so it never arrives. */
  spiral(t, len, v) {
    for (let j = 0; j < 6; j++) { const x = ((j + this.prog * .5) % 6 + 6) % 6, rate = 1.05 * pow(2, x), a = v * pow(sin(PI * (x + .15) / 6.3), 2); let p = this.spin[j], n = 0; const end = p + rate * len; while (Math.ceil(p + 1e-6) <= end && n++ < 14) { const k = Math.ceil(p + 1e-6), at = t + (k - this.spin[j]) / rate; if (a > .004) this.tine(at, HOME / 2.6 * pow(2, x * .72) * FIVE[[0, 2, 4, 3, 1][(k % 5 + 5) % 5]], a * (k % 5 ? .75 : 1.1), sin(j * 2.3) * .7, .3); p = k; } this.spin[j] = end; }
  }
  frame(show, dt) { if (!this.ctx || this.ctx.state !== 'running') return; const f = show.fall, t = this.ctx.currentTime; this.prog = show.scene === 'fall' ? f.level + f.f : this.prog + dt * (show.scene === 'garden' ? show.garden.speed * .05 : 0); if (this.next < t) { this.next = t + .02; } this.run(t + .14); }

  // ---- single moments --------------------------------------------------------------------------------------------------------------------
  now(d = .005) { return this.ctx?.state === 'running' ? this.ctx.currentTime + d : 0; }
  tick(n) { setTimeout(() => { const t = this.now(); if (t) { this.snap(t, .2, 0); this.tine(t + .02, note(4 + min(n, 9)), .12); } }, 40); }   // the first click also starts the sound, which takes a moment
  fingers(n) { const t = this.now(.2); if (t) for (let i = 0; i < n; i++) this.tine(t + i / n * .34, note(5 + i), .13, (i / max(1, n - 1) - .5) * 1.1); }
  whoosh(up) { const t = this.now(); if (!t) return; const g = this.env(t, .07, .12, .3, 0, .3), b = this.hiss(t, .5, 'bandpass', up > 0 ? 400 : 1400, .8, g); b.frequency.exponentialRampToValueAtTime(up > 0 ? 1500 : 350, t + .32); }
  bloom() { const t = this.now(); if (t) for (let i = 0; i < 15; i++) this.tine(t + .1 + i * .13 + random() * .05, note(5 + i), .07, random() * 1.4 - .7, .6); }
  level(l) { const t = this.now(); if (!t) return; for (let i = 0; i < 5; i++) this.tine(t + i * .035, note(7 + i), .075, i * .4 - .8, .5); this.pat(t, .4); if (l > 1) this.clap(t, .12); }
  pop(i) { const t = this.now(); if (t) { this.snap(t, .3, 0); this.tine(t + .03, note(8 + i), .12); this.tine(t + .11, note(10 + i), .10); } }
  pluck(i) { const t = this.now(); if (t) { this.pat(t, .35); const n = 5 + i * 3 % 8; for (const [d, k] of [[.05, 0], [.12, 2], [.19, 4]]) this.tine(t + d, note(n + k), .12, random() - .5, .5); } }
  rise(len) { const t = this.now(); if (!t) return; const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.055, t + len * .9); g.gain.linearRampToValueAtTime(0, t + len + .4); g.connect(this.dry); g.connect(this.wet); const b = this.hiss(t, len + .5, 'bandpass', 220, 1.4, g); b.frequency.exponentialRampToValueAtTime(3800, t + len); for (const k of [1, 1.5, 2]) { const o = this.osc('sawtooth', HOME / 2 * k, t, t + len + .4, this.lp ||= (() => { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; const q = this.ctx.createGain(); q.gain.value = .3; f.connect(q); return Object.assign(f, { q }); })()); o.frequency.exponentialRampToValueAtTime(HOME * k, t + len); } this.lp.q.connect(g); }
  burst() { const t = this.now(); if (!t) return; this.pat(t, .8); this.clap(t, .4); this.applause(t, 9, .5); this.hold(t, [0, 7, 12, 16, 19], 5, .06, true, 1); for (let i = 0; i < 25; i++) this.tine(t + i * .045, note(5 + i % 13), .07, random() * 1.6 - .8, .6); }
  touch() { const t = this.now(); if (!t) return; this.goal = MOODS.met; this.low(t, HOME / 2, 4, .3); this.hold(t, [0, 7, 12, 16], 6, .07, false, 0); this.hold(t + .3, [12, 16, 19, 23], 5, .025, true, 0); [0, 2, 3, 5, 7, 9, 12].forEach((n, i) => this.tine(t + i * .16, note(5 + n), .13, sin(i) * .5, .8)); }
}
