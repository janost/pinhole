// Everything you hear is made here: a garden, two birds, a harp strung with feathers, and an orchestra he cannot afford.
import { rng, clamp } from './gl.js';

const D4 = 293.66, hz = n => D4 * 2 ** (n / 12);            // semitones above the D above middle C
const PENTA = [0, 2, 4, 7, 9];
const penta = i => PENTA[(i % 5 + 5) % 5] + 12 * Math.floor(i / 5);

// The tune, as [semitones, beats]. He plays it with everything he has, and then she gets it on a music box.
const TUNE = [
  [[16, 2], [14, 1], [12, 1]], [[7, 3], [9, 1]], [[12, 2], [14, 1], [16, 1]], [[17, 3], [16, 1]],
  [[19, 2], [16, 1], [12, 1]], [[21, 2], [19, 1], [17, 1]], [[16, 1], [17, 1], [14, 2]], [[14, 2], [11, 1], [7, 1]],
];
// Written in C and sounded in D, because D4 is zero.
const CHORDS = [[-24, 0, 4, 7, 12], [-25, -1, 2, 7, 14], [-27, 0, 4, 9, 12], [-31, 0, 5, 9, 14], [-20, 0, 4, 7, 12], [-19, 0, 5, 9, 12], [-22, 2, 5, 9, 12], [-17, -1, 2, 5, 11]];

export class Sound {
  constructor(ctx) {
    const c = this.c = ctx ?? new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'balanced' });
    this.rand = rng(3);
    this.out = c.createGain(); this.out.gain.value = .9;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .22;
    const top = c.createGain(); top.gain.value = .82;
    this.out.connect(comp).connect(top).connect(c.destination);
    // music and garden are separate, so that one can be cut off mid-sentence
    this.music = this.bus(1); this.garden = this.bus(1);
    const len = 3.6 * c.sampleRate | 0, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len, k = .55 * (1 - t) ** 1.5 + .03; lp += ((this.rand() * 2 - 1) - lp) * k; d[i] = lp * (1 - t) ** 2.6 * Math.min(1, i / 300); } }
    this.hall = c.createConvolver(); this.hall.buffer = ir;
    const wet = c.createGain(); wet.gain.value = .85; this.hall.connect(wet).connect(this.out);
    this.send = c.createGain(); this.send.gain.value = .5; this.send.connect(this.hall); this.music.connect(this.send);
    const gs = c.createGain(); gs.gain.value = .22; this.garden.connect(gs).connect(this.hall);
    this.noise = c.createBuffer(1, 2 * c.sampleRate, c.sampleRate); const n = this.noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = this.rand() * 2 - 1;
    this.strings = new Map();
    this.ambience();
    // string the harp a note at a time, so that nobody hears it being done
    let i = -12; const warm = () => { if (i > 40) return; this.string(i++); setTimeout(warm, 25); };
    if (!ctx) warm();
  }
  bus(v) { const g = this.c.createGain(); g.gain.value = v; g.connect(this.out); return g; }
  get now() { return this.c.currentTime + .02; }
  gain(v, to) { const g = this.c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  filter(type, f, q = 1) { const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  pan(p, to) { const n = this.c.createStereoPanner(); n.pan.value = clamp(p, -1, 1); n.connect(to); return n; }
  /** Attack to v, hold, release. */
  env(p, t, v, a, h, r) { p.cancelScheduledValues(t); p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + a); p.setValueAtTime(v, t + a + h); p.exponentialRampToValueAtTime(1e-4, t + a + h + r); p.setValueAtTime(0, t + a + h + r + .01); }
  osc(type, f, t, end, to, det = 0) { const o = this.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  hiss(t, end, to, rate = 1) { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(t, this.rand() * 1.8); s.stop(end); return s; }

  /* ── instruments ── */
  /** A plucked string, worked out sample by sample once per pitch and then kept. */
  string(n) {
    const key = Math.round(n); let b = this.strings.get(key);
    if (b) return b;
    const sr = this.c.sampleRate, f = hz(key), len = sr * clamp(3.4 - key * .035, 1.2, 3.6) | 0, P = sr / f - .5, N = Math.floor(P), frac = P - N;
    b = this.c.createBuffer(1, len, sr); const d = b.getChannelData(0), line = new Float32Array(N + 2);
    let lp = 0; for (let i = 0; i < N + 1; i++) { lp += ((this.rand() * 2 - 1) - lp) * .42; line[i] = lp; }
    // plucked a fifth of the way along, like a harp
    const q = Math.floor(N / 5), ex = line.slice(); for (let i = 0; i <= N; i++) line[i] = ex[i] - ex[(i + q) % (N + 1)];
    let i0 = 0, prev = 0; const damp = .9992 - clamp(key, 0, 40) * .00006;
    for (let i = 0; i < len; i++) { const j = (i0 + 1) % (N + 1), v = line[i0] * (1 - frac) + line[j] * frac, y = (v + prev) * .5 * damp; prev = v; d[i] = line[i0]; line[i0] = y; i0 = j; }
    let m = 0; for (let i = 0; i < len; i++) m = Math.max(m, Math.abs(d[i])); for (let i = 0; i < len; i++) d[i] *= Math.min(1, (len - i) / (sr * .3)) / m;
    this.strings.set(key, b); return b;
  }
  harp(n, t, v = .3, pan = 0, to = this.music) { const s = this.c.createBufferSource(); s.buffer = this.string(n); s.connect(this.gain(v, this.pan(pan, to))); s.start(t); }
  bell(n, t, v = .12, pan = 0, r = 2.2, to = this.music) { const p = this.pan(pan, to); for (const [m, a, d] of [[1, 1, 1], [2.76, .45, .55], [5.4, .22, .3], [8.9, .1, .16]]) { const g = this.gain(0, p); this.env(g.gain, t, v * a, .003, 0, r * d); this.osc('sine', hz(n) * m, t, t + r * d + .05, g); } }
  /** Bowed strings: several saws that do not quite agree. */
  bowed(notes, t, dur, v = .08, bright = 1800, a = .35, r = .8, to = this.music) {
    const f = this.filter('lowpass', bright * .5, .6), g = this.gain(0, to); f.connect(g);
    f.frequency.setValueAtTime(bright * .45, t); f.frequency.linearRampToValueAtTime(bright, t + Math.min(dur, a * 2.5));
    this.env(g.gain, t, v, a, Math.max(.01, dur - a), r);
    for (const n of notes) for (const d of [-7, 6]) this.osc('sawtooth', hz(n), t, t + dur + r + .1, f, d + (this.rand() - .5) * 5);
  }
  /** Brass opens as it gets louder. */
  brass(n, t, dur, v = .12, to = this.music) {
    const f = this.filter('lowpass', 300, .9), g = this.gain(0, to); f.connect(g);
    f.frequency.setValueAtTime(320, t); f.frequency.linearRampToValueAtTime(2600, t + .11); f.frequency.linearRampToValueAtTime(1500, t + .3 + dur * .5);
    this.env(g.gain, t, v, .05, Math.max(.02, dur - .1), .16);
    for (const [m, d] of [[1, -4], [1, 5], [.5, 0]]) this.osc('sawtooth', hz(n) * m, t, t + dur + .4, f, d);
  }
  /** Voices on an open vowel. */
  choir(notes, t, dur, v = .1, a = .5, to = this.music) {
    const g = this.gain(0, to), inn = this.gain(1); this.env(g.gain, t, v, a, Math.max(.02, dur - a), 1.1);
    for (const [f, q, l] of [[720, 5, 1], [1150, 7, .6], [2700, 9, .28], [3500, 9, .14]]) { const b = this.filter('bandpass', f, q); inn.connect(b).connect(this.gain(l * 2.2, g)); }
    const vib = this.c.createOscillator(), vg = this.gain(5); vib.frequency.value = 5.1; vib.connect(vg); vib.start(t); vib.stop(t + dur + 1.3);
    for (const n of notes) for (const d of [-9, 8]) { const o = this.osc('sawtooth', hz(n), t, t + dur + 1.3, inn, d); vg.connect(o.detune); }
  }
  drum(t, v = .6, f = 74, to = this.music) { const g = this.gain(0, to); this.env(g.gain, t, v, .004, .02, .9); const o = this.osc('sine', f * 1.9, t, t + 1.1, g); o.frequency.exponentialRampToValueAtTime(f, t + .09); const h = this.gain(0, to), l = this.filter('lowpass', 500); this.env(h.gain, t, v * .5, .002, 0, .12); this.hiss(t, t + .2, l); l.connect(h); }
  cymbal(t, v = .16, r = 3, a = .004) { const h = this.filter('highpass', 5200), g = this.gain(0, this.music); this.env(g.gain, t, v, a, 0, r); this.hiss(t, t + a + r + .1, h, 1.3); h.connect(g); }

  /* ── the garden ── */
  ambience() {
    const { c } = this, t = c.currentTime;
    const f = this.filter('lowpass', 420, .3), g = this.gain(.055, this.garden); this.hiss(t, t + 1e5, f, .5); f.connect(g);
    const l = c.createOscillator(), lg = this.gain(.028); l.frequency.value = .09; l.connect(lg).connect(g.gain); l.start();
    this.nextCricket = t + 1; this.nextSong = t + 2.5; this.quietGarden = 1;
  }
  cricket(t) { const p = this.pan(this.rand() * 1.6 - .8, this.garden), f = 4200 + this.rand() * 500, v = .009 + this.rand() * .011; for (let k = 0; k < 3; k++) { const g = this.gain(0, p); this.env(g.gain, t + k * .045, v, .006, .012, .02); this.osc('sine', f, t + k * .045, t + k * .045 + .06, g); } }
  /** A blackbird on one of the chimneys. */
  blackbird(t) {
    const p = this.pan(this.rand() * 1.2 - .6, this.garden); let x = t; const n = 4 + this.rand() * 5 | 0;
    for (let i = 0; i < n; i++) { const d = .09 + this.rand() * .2, a = 1500 + this.rand() * 1300, b = a * (.8 + this.rand() * .45), g = this.gain(0, p); this.env(g.gain, x, .05, .02, d * .6, .05); const o = this.osc('sine', a, x, x + d + .1, g); o.frequency.linearRampToValueAtTime(b, x + d); x += d + .03 + this.rand() * .07; }
    if (this.rand() < .6) for (let i = 0; i < 7; i++) { const g = this.gain(0, p); this.env(g.gain, x + i * .035, .009, .004, .006, .02); this.osc('sine', 5200 + this.rand() * 1400, x + i * .035, x + i * .035 + .05, g); }
  }
  /** Called every frame; keeps the garden going and the orchestra a bar ahead. */
  tick(dusk) {
    const t = this.c.currentTime;
    this.garden.gain.setTargetAtTime(dusk, t, .4);
    if (dusk > .2) {
      if (t > this.nextCricket) { this.cricket(t + .02); this.nextCricket = t + .25 + this.rand() * .5; }
      if (t > this.nextSong) { this.blackbird(t + .02); this.nextSong = t + 5 + this.rand() * 7; }
    }
    if (this.bar !== undefined && t > this.nextBar - .25) { this.play(this.bar++, this.nextBar); this.nextBar += this.beat * 4; }
  }

  /* ── things that happen ── */
  /** What she says, in hen. */
  cluck(k) {
    let t = this.now; const said = [[1, .8, 1.1], [.9, 1.3], [1, .7, .7, 1.3], [.8, 1.1, .8], [.9, .9, .9, 1.35], [.8, .7, 1.5], [1.2, 1.5, 1.1, 1.6]][k] ?? [1, 1.2];
    for (const [i, s] of said.entries()) {
      const long = i === said.length - 1, d = long ? .20 : .075, f0 = 330 * s, g = this.gain(0, this.out), wet = this.gain(.25, this.hall); g.connect(wet);
      this.env(g.gain, t, .75, .008, d * .5, d);
      for (const [f, q, l] of [[850, 4, 1.4], [1650, 6, .8], [2900, 5, .3]]) { const b = this.filter('bandpass', f * (.9 + s * .12), q); b.connect(this.gain(l, g)); const o = this.osc('sawtooth', f0 * 1.25, t, t + d * 2 + .1, b); o.frequency.exponentialRampToValueAtTime(f0 * (long ? 1.15 : .72), t + d); o.frequency.exponentialRampToValueAtTime(f0 * .62, t + d * 1.9); }
      t += d + (long ? 0 : .07 + .03 * (i % 2));
    }
  }
  /** One feather, played by the pointer. */
  pluck(i, r, v) { const n = penta(i + (r > .75 ? 5 : r < .45 ? -3 : 0)); this.harp(clamp(n, -26, 40), this.now, .10 + .16 * v, i / 22, this.pluckBus ??= (() => { const g = this.bus(1); g.connect(this.send); return g; })()); }
  /** The real sound: stiff quills shaken twenty-five times a second. */
  rattle(a = 1) {
    const t = this.now, d = 1.5, h = this.filter('bandpass', 5200, .7), am = this.gain(.5), g = this.gain(0, this.out), l = this.c.createOscillator(), lg = this.gain(.5);
    l.type = 'square'; l.frequency.setValueAtTime(23, t); l.frequency.linearRampToValueAtTime(27, t + d); l.connect(lg).connect(am.gain); l.start(t); l.stop(t + d + .6);
    this.env(g.gain, t, .26 * a, .14, d * .55, .7); this.hiss(t, t + d + .7, h); h.connect(am).connect(g); g.connect(this.gain(.2, this.hall));
  }
  rise() { const t = this.now, f = this.filter('bandpass', 300, 1.2), g = this.gain(0, this.music); this.env(g.gain, t, .16, .8, .05, .5); f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(3600, t + .95); this.hiss(t, t + 1.5, f); f.connect(g); for (let i = 0; i < 6; i++) this.drum(t + .12 * i + .1, .06 + i * .03, 62); }
  fan() {
    const t = this.now; for (let i = 0; i < 26; i++) this.harp(penta(i - 11), t + .045 * i * (1 + i * .006), .13 + i * .004, i / 13 - 1);
    this.drum(t + .55, .7, 73); this.cymbal(t + .5, .12, 2.6);
    this.bowed([-24, -12, 0, 4, 7, 14], t + .35, 4.6, .05, 2600, .4, 2); this.choir([0, 7, 12, 16], t + .5, 3.6, .05, .6);
    let x = t + .6; for (const [n, b] of [[16, 1.1], [14, .5], [12, .5], [7, 1.9]]) { this.brass(n - 12, x, b * .55, .07); x += b * .6; }
    this.rattle(.8);
  }
  eyes() {
    const t = this.now + .5; for (let i = 0; i < 54; i++) { const x = t + 2.5 * this.rand(); this.bell(penta(Math.floor(this.rand() * 14) + 2) + (this.rand() < .3 ? 1 : 0), x, .022, this.rand() * 2 - 1, .5); const g = this.gain(0, this.pan(this.rand() * 2 - 1, this.music)); this.env(g.gain, x, .05, .002, 0, .05); const o = this.osc('sine', 500 + this.rand() * 700, x, x + .08, g); o.frequency.exponentialRampToValueAtTime(1900, x + .04); }
    this.bowed([-26, -12, 2, 6, 8, 13], t, 3.6, .042, 1500, 1.4, 2.2); this.choir([14, 18, 21], t + .6, 3, .035, 1.5);
  }
  /** Up one step of the scale at a time for ten seconds, which is the oldest trick there is. */
  grow() {
    const t = this.now + .3, step = 1.16, roots = [[-24, 0, 4, 7], [-22, 2, 5, 9], [-20, 4, 7, 11], [-19, 5, 9, 12], [-17, 7, 11, 14], [-15, 9, 12, 16], [-13, 11, 14, 17], [-12, 12, 16, 19]];
    roots.forEach((c, i) => {
      const x = t + i * step, k = (i + 1) / 8; this.bowed([c[0], c[0] + 12, ...c.slice(1)], x, step + .1, .024 + .036 * k, 900 + 2900 * k, .16, .3);
      for (let j = 0; j < 8; j++) this.harp(c[1 + j % 3] + 12 * (j / 3 | 0), x + j * step / 8, .06 + .10 * k, j / 4 - 1);
      for (let j = 0; j < (i < 4 ? 2 : 4); j++) this.drum(x + j * step / (i < 4 ? 2 : 4), .12 + .30 * k * (j ? .6 : 1), 65);
      if (i > 2) this.brass(c[1], x, step * .8, .03 + .06 * k); if (i > 4) this.choir(c.slice(1).map(n => n + 12), x, step, .05 * k, .2);
    });
    this.cymbal(t, .13, .3, 9.2);
  }
  boom(v = 1) { const t = this.now, g = this.gain(0, this.music); this.env(g.gain, t, .75 * v, .006, .1, 2.4); const o = this.osc('sine', 120, t, t + 2.8, g); o.frequency.exponentialRampToValueAtTime(36.7, t + .5); this.drum(t, .6 * v, 73); this.cymbal(t, .22 * v, 4); this.bowed([-24, -12, 0, 7, 12, 16, 19, 24], t, 2.2, .06 * v, 4200, .03, 2.6); this.choir([12, 16, 19, 24], t, 2, .08 * v, .08); }
  /** A scale that rises for ever: each voice fades in at the bottom and out at the top. */
  dive(T = 13) {
    const t = this.now, N = 160, voices = 9, g = this.gain(.9, this.music); this.diving = g;
    for (let j = 0; j < voices; j++) {
      const f = new Float32Array(N), a = new Float32Array(N);
      for (let i = 0; i < N; i++) { const w = i / (N - 1), p = (j + 5.2 * w * w * (3 - 2 * w)) % voices, e = Math.exp(-(((p - 4) / 1.75) ** 2)); f[i] = 27.5 * 2 ** p; a[i] = .14 * e * Math.min(1, w * 9, (1 - w) * 7); }
      for (const d of [0, 7]) { const o = this.c.createOscillator(), h = this.gain(0, this.pan(d ? .5 : -.5, g)); o.type = j < 5 ? 'triangle' : 'sine'; o.detune.value = d; o.frequency.setValueCurveAtTime(f, t, T); h.gain.setValueCurveAtTime(a, t, T); o.connect(h); o.start(t); o.stop(t + T + .05); }
    }
    const b = this.filter('bandpass', 400, .8), n = this.gain(0, this.music); n.gain.setValueAtTime(0, t); n.gain.linearRampToValueAtTime(.10, t + T * .5); n.gain.linearRampToValueAtTime(0, t + T); b.frequency.setValueAtTime(200, t); b.frequency.exponentialRampToValueAtTime(2400, t + T * .5); b.frequency.exponentialRampToValueAtTime(200, t + T); this.hiss(t, t + T, b, .8); b.connect(n);
  }
  /** Through another pupil. */
  level(n) { const t = this.now; this.boom(.35); this.choir([[0, 7, 12, 16], [3, 10, 15, 19], [0, 7, 14, 16]][n % 3].map(x => x + 12), t, 1.6, .05, .1); for (let i = 0; i < 14; i++) this.bell(penta(i + 4) + [0, 3, 0][n % 3], t + i * .045, .03, i / 7 - 1, 1.4); }
  cosmos() { this.beat = 60 / 88; this.bar = 0; this.nextBar = this.now + .15; }
  /** One bar of the big tune. It thickens as it goes and then goes round again. */
  play(bar, t) {
    const b = this.beat, k = bar % 8, c = CHORDS[k], tune = TUNE[k], full = bar >= 4, huge = bar >= 8;
    this.bowed(c.slice(0, 2).concat(c[0] + 12), t, b * 4, .055, 700, .08, .4);
    this.bowed(c.slice(1).map(n => n + (full ? 12 : 0)), t, b * 4, full ? .040 : .05, full ? 3000 : 1600, .3, .5);
    for (let i = 0; i < 16; i++) { const n = c[1 + (i * 3) % 4] + 12 * (1 + (i % 5 > 2)); (huge || i % 2 === 0) && this.harp(n, t + i * b / 4, .09 + (i % 4 ? 0 : .04), Math.sin(i * 1.3 + bar) * .8); }
    let x = t; for (const [n, d] of tune) { if (full) { this.brass(n, x, d * b * .92, .085); this.brass(n - 12, x, d * b * .92, .06); } this.choir(full ? [n, n + 12] : [n], x, d * b, full ? .075 : .06, .09); this.bell(n + 12, x, .035, 0, 1.6); x += d * b; }
    if (full) { this.drum(t, .5, 73); this.drum(t + b * 2, .32, 55); this.drum(t + b * 3.5, .2, 73); }
    if (huge) for (let i = 0; i < 8; i++) this.drum(t + i * b / 2, .13, 110);
    if (bar % 4 === 0) this.cymbal(t, full ? .2 : .1, 3.4);
    if (bar % 8 === 7) this.cymbal(t, .14, .2, b * 4);
  }
  /** She has had enough. */
  stop() {
    const t = this.c.currentTime; this.bar = undefined;
    this.music.gain.cancelScheduledValues(t); this.music.gain.setValueAtTime(this.music.gain.value, t); this.music.gain.linearRampToValueAtTime(0, t + .09);
    // whatever was already booked keeps playing into the old bus, which nobody can hear
    this.music = this.bus(1); this.music.connect(this.send); this.pluckBus = null;
  }
  pop() { const t = this.now; this.harp(19, t, .2, .1); this.harp(12, t + .5, .1, .15); }
  fallAll() { const t = this.now; for (let i = 0; i < 44; i++) { const u = i / 44, x = t + 5.6 * u ** .8 + this.rand() * .15; this.harp(penta(Math.round(13 - 20 * u + this.rand() * 5)), x, .24 * (1 - u * .7), this.rand() * 1.6 - .8); } this.bowed([-24, -12, 0, 3, 7], t, 4.5, .022, 700, 1.5, 3); }
  dusk() { this.nextSong = this.c.currentTime + 1.6; }
  peck() { const t = this.now, g = this.gain(0, this.out); this.env(g.gain, t, .22, .001, 0, .035); const b = this.filter('bandpass', 2300, 3); this.hiss(t, t + .06, b); b.connect(g); }
  /** The tune again, for one. */
  home() {
    const b = .82; let t = this.now + 1.4;
    const bars = [0, 1, 2, 3].map(i => TUNE[i]).concat([[[14, 2], [7, 1], [11, 1]], [[12, 4]]]), ch = [CHORDS[0], CHORDS[1], CHORDS[2], CHORDS[3], CHORDS[7], CHORDS[0]];
    bars.forEach((bar, i) => {
      const slow = 1 + i * .025; let x = t; for (const [n, d] of bar) { this.bell(n + 12, x, .10, .1, 2.6); this.harp(n, x, .20, -.1); x += d * b * slow; }
      ch[i].slice(1, 4).forEach((n, j) => this.harp(n, t + j * b * slow, .17, -.3)); this.harp(ch[i][0] + 12, t, .20, -.2);
      this.bowed(ch[i].slice(1), t, b * 4 * slow, .026, 1000, .8, 1.2); t += b * 4 * slow;
    });
  }
}
