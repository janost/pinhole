// All of it is made here: a choir that is saw waves through the shapes of a mouth, a voice that chants the captions, bells, wind and wool.
// Everything takes an absolute time, so the same score can be played to a file and measured.
import { random, clamp, max, min, floor, exp, sin, PI } from './util.js';
const hz = m => 440 * 2 ** ((m - 69) / 12);

// phonemes: three formants, how much voice, how much breath, where the breath sits, how long
const SAY = {
  i: [280, 2250, 2950, 1], I: [400, 1950, 2550, 1], e: [440, 2050, 2600, 1], E: [580, 1800, 2500, 1], a: [780, 1300, 2500, 1], A: [640, 1190, 2400, 1], O: [570, 850, 2450, 1], o: [450, 850, 2450, 1], U: [430, 1050, 2300, 1], u: [310, 900, 2250, 1], '@': [500, 1450, 2450, .9], 3: [480, 1300, 1750, 1],
  n: [260, 1300, 2500, .42, 0, 0, .09], m: [250, 1000, 2200, .42, 0, 0, .09], N: [270, 1900, 2500, .4, 0, 0, .11], l: [350, 1150, 2700, .6, 0, 0, .08], r: [330, 1080, 1600, .6, 0, 0, .08], w: [300, 640, 2200, .55, 0, 0, .08], y: [270, 2250, 2950, .55, 0, 0, .06],
  b: [220, 900, 2200, .06, .25, 700, .06], d: [240, 1700, 2600, .08, .35, 3600, .06], g: [240, 1500, 2300, .08, .3, 1700, .06], p: [300, 900, 2200, 0, .4, 900, .08], t: [300, 1700, 2600, 0, .7, 4300, .08], k: [300, 1700, 2300, 0, .55, 2000, .08],
  f: [350, 1100, 2300, 0, .35, 5200, .12], v: [300, 1100, 2300, .4, .15, 4200, .08], s: [300, 1700, 2600, 0, .55, 6400, .12], z: [280, 1700, 2600, .35, .35, 6200, .10], S: [300, 1800, 2500, 0, .6, 3100, .13], T: [300, 1400, 2500, 0, .22, 6000, .10], D: [290, 1500, 2500, .45, .12, 5200, .06], h: [500, 1500, 2500, 0, .3, 1500, .07], ' ': [0, 0, 0, 0, 0, 0, .05], _: [0, 0, 0, 0, 0, 0, .34],
};
const LINES = {
  'be not afraid': 'b i n O t @ f r e I d', 'Too much?': 't u m A t S', 'There were too many eyes.': 'D E r w 3 t u m E n i a I z', 'Now there is one.': 'n a U D E r I z w A n', 'The rest are in here.': 'D @ r E s t a r I n h I r', 'No. We see that now.': 'n o U _ w i s i D a t n a U',
  'You seemed relaxed around these.': 'y u s i m d r I l a k s t @ r a U n d D i z', 'Baa.': 'b a a a a', 'It was the wheels, wasn’t it.': 'I t w O z D @ w i l z _ w O z n t I t', 'Everyone likes flowers.': 'E v r I w A n l a I k s f l a U w @ z', 'They are only looking.': 'D e a r o U n l i l U k I N', 'Smaller, perhaps.': 's m O l @ _ p @ h a p s',
  'Is this small enough?': 'I z D I s s m O l I n A f', 'Oh. You are very big from here.': 'o U _ y u a r v E r i b I g f r O m h I r', 'Nobody ever says it back.': 'n o U b @ d i E v @ s E z I t b a k', 'Everyone! Come and see!': 'E v r I w A n _ k A m a n d s i', 'Not yet.': 'n O t y E t', 'We are not ready.': 'w i a r n O t r E d i', 'No peeping.': 'n o U p i p I N',
};
const VOWEL = /[iIeEaAOoUu@3]/;
// who is speaking: pitch, size of the mouth, how many at once, breath, tremble, loudness
const SPEAKERS = { first: [50, .94, 4, .1, 0, .8], eye: [41, .84, 3, .1, 0, 1.1], sheep: [58, .96, 2, .1, .5, .9], flower: [67, 1.12, 3, .7, 0, .7], small: [83, 1.62, 1, .5, .06, .6], you: [57, 1.02, 1, 0, 0, 1] };
const MOUTHS = { a: [[800, 1], [1150, .55], [2800, .16], [3500, .10], [4950, .02]], o: [[430, 1], [800, .38], [2830, .08], [3500, .06], [4950, .01]], u: [[325, 1], [700, .22], [2530, .04], [3500, .02], [4950, .008]], e: [[400, 1], [1900, .3], [2600, .22], [3400, .12], [4950, .03]], i: [[280, 1], [2100, .3], [2900, .25], [3600, .14], [4950, .04]] };

export class Score {
  constructor(ctx, out) {
    this.ctx = ctx; this.rnd = random(77); const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }; this.G = G;
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -13; limit.ratio.value = 14; limit.attack.value = .004; limit.release.value = .25; limit.connect(out); this.out = G(1, limit);
    this.shut = ctx.createBiquadFilter(); this.shut.type = 'lowpass'; this.shut.frequency.value = 18000; this.shut.Q.value = .3; this.shut.connect(this.out); this.world = G(1, this.shut); this.head = G(1, this.out);
    const n = ctx.sampleRate, ir = ctx.createBuffer(2, n * 5, n); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let y = 0; for (let i = 0; i < d.length; i++) { const t = i / n, k = .16 + .6 * exp(-t * 1.6); y += ((this.rnd() * 2 - 1) - y) * k; d[i] = y * exp(-t * 1.25) * min(1, t * 60); } }
    const room = ctx.createConvolver(); room.buffer = ir; this.wet = G(1, room); const back = G(.55, this.world); room.connect(back);
    this.hiss = ctx.createBuffer(1, n * 4, n); { const d = this.hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = this.rnd() * 2 - 1; }
    // choir
    this.choir = G(0, this.world); this.choir.connect(G(.8, this.wet)); this.mouths = [-.5, .5].map(p => { const pan = ctx.createStereoPanner(); pan.pan.value = p; pan.connect(this.choir); const sum = G(1); const bank = MOUTHS.u.map(([f, a]) => { const b = ctx.createBiquadFilter(), g = G(a, pan); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 7; sum.connect(b); b.connect(g); return { b, g }; }); return { sum, bank }; });
    this.singers = Array.from({ length: 9 }, (_, i) => { const g = G(.21, this.mouths[i % 2].sum), v = ctx.createOscillator(), vg = G(5 + i * .5); v.frequency.value = 4.6 + this.rnd() * 1.1; v.connect(vg); v.start(); return { g, osc: [-1, 1].map(s => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = s * (5 + this.rnd() * 6); o.frequency.value = hz(38); vg.connect(o.detune); o.connect(g); o.start(); return o; }) }; });
    // wind
    this.wind = G(0, this.world); const w = this.noise(ctx.currentTime), wf = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = G(170); wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = .8; lfo.frequency.value = .11; lfo.connect(lg); lg.connect(wf.frequency); lfo.start(); w.connect(wf); wf.connect(this.wind);
    // blood in the ears
    this.next = 0; this.beat = 0; this.bed = null; this.until = 0; this.pulse = 0; this.closed = false;
  }
  noise(t, dur) { const s = this.ctx.createBufferSource(); s.buffer = this.hiss; s.loop = true; s.start(t, this.rnd() * 3); if (dur) s.stop(t + dur); return s; }
  to(param, v, t, tc) { param.cancelAndHoldAtTime?.(t); param.setTargetAtTime(v, t, tc); }
  sing(notes, vowel, level, t, glide = .3) {
    this.singers.forEach((s, i) => { const m = notes[i % notes.length] + (i >= notes.length ? 12 : 0); s.osc.forEach(o => this.to(o.frequency, hz(m), t + i * .02, glide)); this.to(s.g.gain, .21 * (m > 74 ? .55 : m < 45 ? 1.25 : 1), t, .3); });
    for (const m of this.mouths) m.bank.forEach((f, k) => { this.to(f.b.frequency, MOUTHS[vowel][k][0], t, .22); this.to(f.g.gain, MOUTHS[vowel][k][1], t, .22); }); this.to(this.choir.gain, level, t, .5);
  }
  // a struck thing: partials of [ratio, loudness, seconds]
  strike(m, t, vol, parts, wet = .8, pan = 0, to = this.world) { const p = this.ctx.createStereoPanner(), g = this.G(vol, p); p.pan.value = pan; p.connect(to); if (wet) p.connect(this.G(wet, this.wet)); for (const [r, a, d] of parts) { const o = this.ctx.createOscillator(), e = this.G(0, g); o.frequency.value = hz(m) * r; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a, t + .004); e.gain.setTargetAtTime(0, t + .004, d / 4); o.connect(e); o.start(t); o.stop(t + d * 1.6); } }
  bell(m, t, v = .1, pan = 0) { this.strike(m, t, v, [[.5, .5, 5], [1, .8, 3.2], [1.19, .45, 2.4], [1.5, .3, 1.8], [2, .55, 1.6], [2.52, .2, 1], [3.01, .16, .8], [4.1, .1, .5]], .7, pan); }
  glass(m, t, v = .05, pan = 0) { this.strike(m, t, v, [[1, 1, 1.6], [3.98, .18, .5], [9.6, .06, .16]], .9, pan); }
  plip(t, v = .05, pan = 0) { const o = this.ctx.createOscillator(), p = this.ctx.createStereoPanner(), g = this.G(0, p), f = 300 + this.rnd() * 500; p.pan.value = pan; p.connect(this.world); p.connect(this.G(.4, this.wet)); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 3.4, t + .05); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.setTargetAtTime(0, t + .02, .014); o.connect(g); o.start(t); o.stop(t + .15); }
  puff(t, dur, f0, f1, v, { q = .9, to = this.world, wet = .3, attack = .3 } = {}) { const n = this.noise(t, dur + .1), f = this.ctx.createBiquadFilter(), g = this.G(0, to); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * attack); g.gain.linearRampToValueAtTime(0, t + dur); if (wet) g.connect(this.G(wet, this.wet)); n.connect(f); f.connect(g); }
  boom(t, v) { const o = this.ctx.createOscillator(), g = this.G(0, this.world); o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(29, t + .5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * .55, t + .008); g.gain.setTargetAtTime(0, t + .1, .42); o.connect(g); g.connect(this.G(.3, this.wet)); o.start(t); o.stop(t + 4); }

  // Chants a line on one note, as a psalm is chanted, with a dip at the start and a turn at the end.
  chant(text, who, t, { slow = 1, to = this.world, vol = 1, chord } = {}) {
    const marks = LINES[text]?.split(' '); if (!marks) return 0; const [base, mouth, many, breath, tremble, loud] = SPEAKERS[who], C = this.ctx, whisper = who === 'you', out = this.G(loud * vol, to); out.connect(this.G(who === 'small' ? .5 : .7, this.wet));
    const voiced = this.G(0), breathed = this.G(0), hiss = this.G(0, out), hf = C.createBiquadFilter(), total = marks.length, vowels = marks.map((m, i) => VOWEL.test(m) ? i : -1).filter(i => i >= 0);
    hf.type = 'bandpass'; hf.Q.value = 1.1; const bank = [[1, 9], [.6, 11], [.32, 11]].map(([a, q]) => { const b = C.createBiquadFilter(), g = this.G(a * 1.5, out); b.type = 'bandpass'; b.Q.value = q * (whisper ? .8 : 1); voiced.connect(b); breathed.connect(b); b.connect(g); return b; });
    let at = t + .03; const plan = marks.map((m, i) => { const last = i === vowels.at(-1), v = VOWEL.test(m), glideOn = VOWEL.test(marks[i + 1] || '') || VOWEL.test(marks[i - 1] || ''), d = (v ? (last ? .62 : glideOn ? .12 : .17) : SAY[m][6]) * (v || m === '_' ? slow : 1), p = { m, at, d, v, i }; at += d; return p; }), end = at;
    const notes = chord || Array.from({ length: many }, (_, i) => base + (i === 3 ? 7 : 0)), freqs = [];
    if (!whisper) notes.forEach((n, i) => { const o = C.createOscillator(); o.type = 'sawtooth'; o.detune.value = (i - (many - 1) / 2) * 9; const g = this.G(.34 / Math.sqrt(notes.length), voiced); o.connect(g); o.start(t); o.stop(end + .8); freqs.push([o.frequency, n]); });
    const nb = this.noise(t, end - t + .9); nb.connect(breathed); nb.connect(hf); hf.connect(hiss);
    if (tremble) { const l = C.createOscillator(), lg = this.G(tremble * .8); l.frequency.value = who === 'sheep' ? 7.6 : 11; l.connect(lg); lg.connect(out.gain); l.start(t); l.stop(end + .5); }
    voiced.gain.setValueAtTime(0, t); breathed.gain.setValueAtTime(0, t); hiss.gain.setValueAtTime(0, t);
    for (const { m, at, d, v, i } of plan) {
      const [f1, f2, f3, on, breathy = 0, nf = 0] = SAY[m], tc = v ? .022 : .012;
      if (f1) [f1, f2, f3].forEach((f, k) => bank[k].frequency.setTargetAtTime(f * mouth, at - .015, tc));
      voiced.gain.setTargetAtTime(on, at, v ? .02 : .008); breathed.gain.setTargetAtTime(whisper ? (on || .1) * 1.5 : v ? breath * .12 : 0, at, .015);
      if (nf) { hf.frequency.setValueAtTime(nf * (mouth > 1.3 ? 1.25 : 1), at); const stop = 'pbtdkg'.includes(m); hiss.gain.setTargetAtTime(breathy * .16 * (whisper ? .8 : 1), at + (stop ? d * .45 : 0), stop ? .003 : .02); hiss.gain.setTargetAtTime(0, at + d * (stop ? .8 : .85), .012); }
      if (v) { const k = vowels.indexOf(i), step = chord ? 0 : k === 0 && vowels.length > 2 ? -2 : k === vowels.length - 2 ? 2 : 0; for (const [f, n] of freqs) f.setTargetAtTime(hz(n + step), at - .02, .03); }
    }
    voiced.gain.setTargetAtTime(0, end, .09); breathed.gain.setTargetAtTime(0, end, .06); return end - t;
  }

  /* what happens */
  event(name, t, data) {
    const { rnd } = this;
    if (name === 'night') { this.bed = 'night'; this.to(this.wind.gain, .16, t, 1.5); this.to(this.choir.gain, 0, t, 1.2); this.until = t; }
    if (name === 'arrive') { // everyone starts on one low note and climbs to a different one
      this.bed = 'coming'; this.sing([38, 38, 38, 38, 38, 38, 38, 38, 38], 'u', .30, t, .05); this.to(this.wind.gain, .5, t, 2); this.sing([38, 45, 50, 57, 62, 64, 69, 74, 76], 'o', .85, t + 1.4, 1.5); this.puff(t, 5.4, 160, 2600, .34, { attack: .94, q: .7 }); for (let i = 0; i < 16; i++) this.glass([74, 76, 81, 86, 88][i % 5] + 12 * (i > 8), t + .3 + i * .3 * (1 - i * .014), .012 + i * .0016, rnd() * 1.6 - .8);
    }
    if (name === 'loud') { // struck with the words
      this.boom(t, .9); this.to(this.wind.gain, .13, t + .1, .6); this.sing([38, 45, 50, 57, 62, 65, 69, 74, 77], 'a', .8, t, .05); this.bed = 'first'; this.until = t + 7; this.bell(50, t, .20); this.bell(57, t + .95, .12); this.boom(t + .95, .4); this.bell(62, t + 2.15, .14); this.boom(t + 2.15, .5);
      this.chantLoud(t);
    }
    if (name === 'say') { const who = data.kind === 'you' ? 'you' : data.who; this.chant(data.text, who, t, data.kind === 'you' ? { slow: 2.2, to: this.head } : { slow: who === 'small' ? .85 : 1.15, to: data.closed ? this.head : this.world, vol: data.closed ? .5 : 1 }); }
    if (name === 'shut') { this.closed = true; this.to(this.shut.frequency, 260, t, .09); this.puff(t, .22, 500, 180, .10, { to: this.head, wet: 0 }); this.pulse = t + .25; for (let i = 0; i < 26; i++) this.puff(t + .5 + rnd() * 1.9, .12 + rnd() * .3, 700 + rnd() * 2600, 500 + rnd() * 900, .10 + rnd() * .12, { q: 1.6, wet: .5 }); this.sing([38, 43, 50, 55, 58, 62, 67, 70, 74].map(n => n + floor(rnd() * 5) - 2), 'u', .5, t + .4, .8); }
    if (name === 'ready') { this.glass(81, t, .05); this.glass(86, t + .14, .04); }
    if (name === 'open') { this.closed = false; this.to(this.shut.frequency, 18000, t, .16); this.bed = ['first', 'eye', 'sheep', 'flower', 'small'][data]; this.until = t; this.to(this.wind.gain, this.bed === 'small' ? .13 : .10, t, 1); if (this.bed === 'small') this.to(this.choir.gain, 0, t, .5); else { this.boom(t + .05, .5); this.puff(t, 1.6, 2600, 300, .22, { attack: .06 }); } }
    if (name === 'caught') { this.closed = false; this.to(this.shut.frequency, 18000, t, .05); this.to(this.choir.gain, 0, t, .03); for (let i = 0; i < 5; i++) this.plip(t + .5 + i * .22 + rnd() * .1, .05, rnd() * 1.6 - .8); this.bed = 'hush'; }
    if (name === 'wake') for (let i = 0; i < 90; i++) this.plip(t + 3.2 * (i / 90) ** .8 + rnd() * .1, .018 + rnd() * .03, rnd() * 1.6 - .8);
    if (name === 'told') { this.glass(86, t + .3, .05); this.glass(90, t + .5, .05); this.glass(93, t + .7, .05); this.bed = 'told'; }
    if (name === 'glory') { this.bed = 'glory'; this.start = t; this.until = t; this.turnOf = 0; this.puff(t, 5.5, 200, 5000, .28, { attack: .9 }); this.boom(t + 5.4, .9); this.to(this.wind.gain, .2, t, 2); }
    if (name === 'ring') this.bell([62, 66, 69, 74, 78, 81, 86, 90, 93][clamp(floor((data[1] + 1) * 4.5), 0, 8)], t, .13, data[0] * .7);
    if (name === 'leave') { this.bed = 'going'; this.sing([50, 57, 62, 66, 69, 74, 78, 81, 86], 'u', .3, t, 1.5); this.to(this.choir.gain, 0, t + 3, 1.7); this.puff(t, 7, 3000, 200, .2, { attack: .1 }); this.to(this.wind.gain, .16, t + 3, 2); }
    if (name === 'eaten') { this.bed = 'night'; this.until = t + 14; for (let i = 0; i < 11; i++) for (let k = 0; k < 3; k++) this.puff(t + i * .9 + k * .05 + rnd() * .04, .07 + rnd() * .06, 1500 + rnd() * 1800, 800, .16, { q: 2.4, wet: .05 }); this.plip(t + 10.4, .09, .3); this.plip(t + 10.75, .05, .3); }
  }
  chantLoud(t) { // four syllables, held, by everyone
    const chord = [50, 57, 62, 69], hold = (marks, at, slow) => { LINES.loud = marks; this.chant('loud', 'first', at, { slow, vol: 1.35, chord }); }; hold('b i i i', t, 1.0); hold('n O O t', t + .93, .85); hold('@', t + 1.75, .5); hold('f r e e e I d', t + 2.02, 1.7);
  }
  // Called often. Writes the next bit of whichever music is on, a little ahead of time.
  tick(now) {
    const { rnd } = this;
    if (this.closed && now + .3 > this.pulse) { const t = max(this.pulse, now); for (const [d, v, f] of [[0, .26, 62], [.17, .16, 50]]) { const o = this.ctx.createOscillator(), g = this.G(0, this.head); o.frequency.setValueAtTime(f * 1.6, t + d); o.frequency.exponentialRampToValueAtTime(f * .8, t + d + .12); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(v, t + d + .012); g.gain.setTargetAtTime(0, t + d + .03, .045); o.connect(g); o.start(t + d); o.stop(t + d + .5); } this.pulse = t + .66; }
    if (this.closed || now + .35 < this.until) return; const t = max(this.until, now + .02), n = this.turnOf = (this.turnOf || 0) + 1, pan = () => rnd() * 1.4 - .7;
    const go = { // each writes some notes and returns how many seconds it covered
      night: () => { if (rnd() < .6) this.glass([74, 79, 81, 86, 91][floor(rnd() * 5)], t + rnd(), .010, pan()); if (rnd() < .3) this.strike(70 + rnd(), t, .03, [[1, 1, .3], [2.7, .6, .16], [5.1, .3, .1]], .3, pan()); return 1.6; },
      first: () => { const c = [[38, 45, 50, 57, 62, 65, 69, 74, 77], [34, 46, 50, 58, 62, 65, 70, 74, 79], [31, 43, 50, 58, 62, 67, 70, 74, 82], [33, 45, 52, 57, 61, 64, 69, 76, 81]][n % 4]; this.sing(c, n % 2 ? 'o' : 'a', 1.25, t, .12); this.bell(c[1] + 12, t, .08, -.3); for (let i = 0; i < 8; i++) this.strike(c[2 + i % 5] + 12, t + i * .6, .016, [[1, 1, 1], [2.76, .7, .8], [5.4, .4, .4]], .8, sin(i * .8)); return 4.8; },
      eye: () => { const c = [[29, 41, 44, 48, 53, 56, 59, 60, 65], [28, 40, 47, 49, 52, 55, 59, 64, 65]][n % 2]; this.sing(c, 'u', 1.3, t, .6); this.boom(t, .38); this.boom(t + .42, .2); this.bell(c[3] + 24, t + 1.4, .035, .5); return 3.2; },
      sheep: () => { this.sing([43, 50, 55, 50, 62, 67, 59, 62, 67], 'e', .5, t, .1); const tune = [[74, .5], [76, .25], [79, .75], [78, .25], [76, .25], [74, .5], [71, .5], [74, 1], [76, .5], [74, .25], [71, .75], [69, .25], [71, .25], [74, .5], [67, 1]]; let x = t; for (const [m, d] of tune) { this.pipe(m + (n % 3 === 2 ? 12 : 0), x, d * .82, .10); x += d * .82; } if (rnd() < .5) this.chant('Baa.', 'sheep', t + 2 + rnd() * 2, { vol: .25 }); return tune.reduce((a, b) => a + b[1], 0) * .82; },
      flower: () => { const c = [[41, 48, 57, 60, 64, 67, 71, 76, 79], [38, 50, 57, 60, 66, 69, 72, 76, 81]][n % 2]; this.sing(c, 'a', .62, t, .5); for (let i = 0; i < 18; i++) this.glass(c[3 + (i * 2) % 6] + 12 * (1 + (i % 3 === 2)), t + i * .21, .06, sin(i * .9) * .7); return 3.78; },
      small: () => { this.puff(t, .09, 1400, 700, .05, { q: 1.4, wet: .1 }); return .115 + rnd() * .02; }, hush: () => 1, told: () => { this.puff(t, .09, 1400, 700, .05, { q: 1.4, wet: .1 }); return .11; }, coming: () => 9, going: () => 9,
      glory: () => { // a hymn that never was, and eight bells ringing rounds, then changes
        const s = t - this.start, c = [[38, 50, 57, 62, 66, 69, 74, 78, 81], [37, 49, 57, 61, 64, 69, 73, 76, 81], [35, 47, 54, 62, 66, 71, 74, 78, 83], [31, 47, 55, 59, 62, 67, 74, 79, 83], [30, 45, 54, 57, 62, 69, 74, 78, 81], [31, 43, 55, 59, 67, 71, 74, 79, 86], [33, 45, 55, 57, 64, 69, 73, 79, 85], [38, 50, 54, 62, 66, 69, 74, 81, 86]][(this.bar = s < 1 ? 0 : (this.bar || 0) + 1) % 8], quiet = s < 5; if (s < 1) this.order = [0, 1, 2, 3, 4, 5, 6, 7];
        this.sing(c, quiet ? 'o' : this.bar % 2 ? 'a' : 'o', quiet ? .3 + s * .06 : .78, t, .1); if (!quiet) { this.boom(t, .35); const scale = [86, 85, 83, 81, 79, 78, 76, 74], half = 2.72 / 8; for (let i = 0; i < 8; i++) this.bell(scale[this.order[i]] - 12, t + i * half, .085, (this.order[i] - 3.5) * .18); const odd = this.bar % 2; if (this.bar > 3) for (let i = odd; i < 7; i += 2) [this.order[i], this.order[i + 1]] = [this.order[i + 1], this.order[i]]; } return 2.72; },
    }[this.bed]; this.until = t + (go ? go() : 1);
  }
  pipe(m, t, d, v) { const o = this.ctx.createOscillator(), o2 = this.ctx.createOscillator(), g = this.G(0, this.world), h = this.G(.18, g), n = this.noise(t, d + .1), nf = this.ctx.createBiquadFilter(), ng = this.G(.25, g); o.type = 'triangle'; o2.type = 'square'; nf.type = 'bandpass'; nf.frequency.value = hz(m) * 2; nf.Q.value = 3; for (const x of [o, o2]) { x.frequency.setValueAtTime(hz(m - .3), t); x.frequency.setTargetAtTime(hz(m), t, .02); x.start(t); x.stop(t + d + .15); } o.connect(g); o2.connect(h); n.connect(nf); nf.connect(ng); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .035); g.gain.setTargetAtTime(0, t + d - .03, .03); g.connect(this.G(.6, this.wet)); }
}

// The live one: starts as soon as the browser lets it, and can be turned off.
// music() names what should be playing; changed() is called when sound starts or stops.
export function player(music, changed) {
  let ctx, score, on = true, begun = -1e9; const open = () => ctx && (ctx.state === 'running' || performance.now() - begun < 900);
  return {
    // call it from a touch or a key
    begin() { if (ctx) { if (ctx.state !== 'running' && !document.hidden) ctx.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; begun = performance.now(); ctx = new C({ latencyHint: 'playback' }); ctx.onstatechange = changed; score = new Score(ctx, ctx.destination); if (!on) score.out.gain.value = 0; },
    get heard() { return on && !!open(); },
    toggle() { if (open()) on = !on; else { on = true; this.begin(); } if (score) score.to(score.out.gain, on ? 1 : 0, ctx.currentTime, .05); changed(); },
    event(name, data) { if (open()) score.event(name, ctx.currentTime + .03, data); },
    tick() { if (!ctx || ctx.state !== 'running') return; const now = ctx.currentTime; if (!score.bed) { score.bed = music(); score.until = score.start = now; if (score.bed === 'night') score.event('night', now); } score.tick(now); },
    rest(hidden) { if (ctx) hidden ? ctx.suspend() : ctx.resume(); },
  };
}
