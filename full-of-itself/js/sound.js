// A tune that contains itself. It has fifteen steps, and every second note of it, taken round and round, is the same tune again at half the speed: two steps
// share a note whenever doubling, round the fifteen, leads from one to the other. So any number of players can play it at once, each twice as fast as the
// one before, and they always agree. While the picture falls inwards everybody speeds up for ever: the fast players fade out and slow ones come in below.

import { LAG } from './world.js';

const STEPS = 15, KIND = [0, 1, 1, 2, 1, 3, 2, 4, 1, 2, 3, 4, 2, 4, 4];                        // which of five notes each step has: KIND[2n mod 15] = KIND[n]
const CHORDS = [[0, 7, 3, 10, 14], [-4, 7, 3, 10, 12], [3, 7, 10, 2, 5], [-2, 5, 2, 7, 12], [0, 7, 3, 5, 14], [-5, 7, 2, 5, 10], [-4, 3, 8, 7, 10], [-2, 5, 10, 2, 7]]; // the five notes, in semitones from D
const D4 = 293.665, SLOWEST = -2.2, FASTEST = 2.9, AHEAD = .14, LEVEL = .55, STEP = .31, CHORD = STEP * STEPS * 2;
const loud = e => { const u = (e - (SLOWEST + FASTEST) / 2) / (FASTEST - SLOWEST) * Math.PI; return Math.abs(u) > Math.PI / 2 ? 0 : Math.cos(u) ** 1.4; };

export class Sound {
  constructor() { this.quiet = false; this.voices = [-2, -1, 0, 1, 2].map(e => ({ e, at: 0 })); this.travel = 0; this.pen = 0; this.last = 0; this.windows = 1; this.lit = []; }

  start(context) {
    if (this.c) { if (this.c.state === 'suspended' && !document.hidden) this.c.resume(); return; }
    let c; try { c = this.c = context ?? new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const node = (type, set, to) => { const n = c['create' + type](); for (const k in set) if (n[k] instanceof AudioParam) n[k].value = set[k]; else n[k] = set[k]; if (to) n.connect(to); return n; };
    this.node = node; const limit = node('DynamicsCompressor', { threshold: -14, ratio: 5, attack: .004, release: .22, knee: 10 }, c.destination); this.master = node('Gain', { gain: 0 }, limit);
    this.master.gain.setTargetAtTime(this.quiet ? 0 : LEVEL, c.currentTime, .5);
    const rate = c.sampleRate, hall = c.createBuffer(2, rate * 3.2, rate); for (let ch = 0; ch < 2; ch++) { const d = hall.getChannelData(ch); let low = 0; for (let n = 0; n < d.length; n++) { const t = n / rate, k = .55 * Math.exp(-t * 1.3) + .06; low += (Math.random() * 2 - 1 - low) * k; d[n] = low * Math.exp(-t * 2.1) * Math.min(1, t * 60); } }
    const wet = node('Convolver', { buffer: hall }, node('Gain', { gain: .55 }, this.master)); this.bus = node('Gain', { gain: 1 }, this.master); this.send = node('Gain', { gain: .5 }, wet); this.bus.connect(this.send);
    // three instruments, each one note long: something soft and low, a wooden bar, and a drop of glass
    const make = (seconds, partials, click) => { const b = c.createBuffer(1, rate * seconds, rate), d = b.getChannelData(0); for (let n = 0; n < d.length; n++) { const t = n / rate; let v = 0; for (const [f, a, k] of partials) v += a * Math.sin(2 * Math.PI * f * t) * Math.exp(-t * k); d[n] = (v + click * (Math.random() * 2 - 1) * Math.exp(-t * 700)) * Math.min(1, t * 900) * Math.min(1, (seconds - t) * 12); } return b; };
    this.tones = { low: [make(3.4, [[110, .8, 1.3], [220, .35, 2.2], [330, .1, 4], [110.4, .3, 1.1]], .02), 110], wood: [make(1.6, [[440, .75, 4.2], [441.3, .25, 3.4], [1760, .2, 13], [4030, .07, 30]], .12), 440], glass: [make(1.5, [[1760, .6, 5], [1764, .3, 4], [4840, .16, 11], [9400, .05, 22]], .03), 1760] };
    this.now = c.currentTime + .1; this.chordAt = -1;
  }

  mute(quiet) { this.quiet = quiet; this.master?.gain.setTargetAtTime(quiet ? 0 : LEVEL, this.c.currentTime, .06); }
  sleep(yes) { if (this.c && this.c.state !== 'closed') yes ? this.c.suspend() : this.c.resume(); }

  play(tone, hz, when, gain, pan = 0) {
    if (gain < .002) return; const [buffer, base] = this.tones[tone], s = this.node('BufferSource', { buffer }), g = this.node('Gain', { gain }, this.node('StereoPanner', { pan: Math.max(-1, Math.min(1, pan)) }, this.bus));
    s.playbackRate.value = hz / base; s.connect(g); s.start(Math.max(when, this.c.currentTime));
  }
  chord(when) { return CHORDS[((Math.floor(when / CHORD) % CHORDS.length) + CHORDS.length) % CHORDS.length]; }

  /** Writes out the tune up to a point in time, while the picture grows by `rate` (in powers of e per second). */
  advance(to, rate = 0) {
    const v = this.voices, dt = to - this.now; if (dt <= 0) return; const slide = Math.max(-1.5, Math.min(1.5, rate * .55)) * dt;
    for (const p of v) {
      const from = p.at, speed = 2 ** (p.e + slide / 2) / STEP; p.at += speed * dt; p.e += slide;
      for (let n = Math.floor(from) + 1; n <= p.at; n++) this.note(((n % STEPS) + STEPS) % STEPS, p.e, this.now + (n - from) / speed, n);
    }
    // someone too fast to hear leaves, and someone half as fast as the slowest joins in, or the other way round
    if (v.at(-1).e > FASTEST) { v.pop(); v.unshift({ e: v[0].e - 1, at: v[0].at / 2 }); } else if (v[0].e < SLOWEST) { v.shift(); v.push({ e: v.at(-1).e + 1, at: v.at(-1).at * 2 }); }
    const k = Math.floor(this.now / CHORD); if (k !== this.chordAt) { this.chordAt = k; this.pad(CHORDS[k % CHORDS.length], this.now); }
    this.now = to;
  }

  note(step, e, when, n) {
    const kind = KIND[step], chord = this.chord(when), octave = Math.round(e * .85 + .1), semis = chord[kind] + 12 * octave - (kind === 0 ? 12 : 0), hz = D4 * 2 ** (semis / 12);
    const busy = Math.min(1, .45 + .28 * (this.windows - 1)), high = e > .6 ? busy ** 1.6 : e > -.4 ? .6 + .4 * busy : 1, accent = kind === 0 ? 1.25 : kind === 3 ? 1.1 : .85 + .15 * Math.sin(n * 1.7);
    const tone = hz < 210 ? 'low' : hz < 1000 ? 'wood' : 'glass', level = { low: .5, wood: .3, glass: .1 }[tone]; this.play(tone, hz, when, level * loud(e) * high * accent, Math.sin(e * 2.1 + kind * 1.3) * .6);
    if (e < -.6 || (e < .4 ? kind % 3 === 0 : kind === 0)) this.lit.push({ when, e, kind, much: loud(e) });              // never more than three flashes a second for one window
  }

  pad(chord, when) {
    const { node, c } = this, length = CHORD + 2.5, g = node('Gain', { gain: 0 }, node('BiquadFilter', { type: 'lowpass', frequency: 900, Q: .4 }, this.bus)); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(.034, when + 2.4); g.gain.setValueAtTime(.034, when + length - 2.6); g.gain.linearRampToValueAtTime(0, when + length);
    for (const [k, semis] of chord.entries()) for (const cents of [-5, 6]) { const o = node('Oscillator', { type: 'triangle', frequency: D4 * 2 ** ((semis - (k ? 12 : 24)) / 12), detune: cents }, node('Gain', { gain: k ? .7 : 1.5 }, g)); o.start(Math.max(when, c.currentTime)); o.stop(when + length); }
  }

  tick(dt, rate, windows) {
    this.windows = windows; if (!this.c || this.c.state !== 'running') return; const t = this.c.currentTime; if (this.now < t - .3) this.now = t; this.advance(t + AHEAD, rate || 0);
  }

  /** The notes that are sounding, for the windows to light up by: how deep the window is (in halvings of the screen), which one, and how bright. */
  lights(out, order) {
    out.fill(0); if (!this.c || this.quiet || this.c.state !== 'running' || !order.length) return out; const t = this.c.currentTime; this.lit = this.lit.filter(l => t - l.when < .9);
    let k = 0; for (const l of this.lit.slice(-12)) { const age = t - l.when; if (age < 0 || k > 7) continue; out.set([l.e - SLOWEST, order[l.kind % order.length], l.much * Math.min(1, age * 14) * Math.exp(-age * 4.5), 0], k++ * 4); } return out;
  }

  // ---- what the visitor does

  run(up, count, gain, gap = LAG * 1.6) { if (!this.c) return; const t = this.c.currentTime, chord = this.chord(t); for (let n = 0; n < count; n++) { const k = up ? n : count - 1 - n, semis = [...chord].sort((a, b) => a - b)[k % 5] + 12 * Math.floor(k / 5); this.play(semis > 14 ? 'glass' : 'wood', D4 * 2 ** (semis / 12), t + n * gap, gain * (semis > 14 ? .45 : 1) * .9 ** n, Math.sin(n) * .5); } }
  open() { this.run(true, 14, .3); }
  close() { this.run(false, 9, .22); }
  take() { if (this.c) this.play('wood', 175, this.c.currentTime, .2); }
  drop() { if (this.c) this.play('low', 146.8, this.c.currentTime, .3); }
  click() { if (this.c) this.play('wood', 1174.7, this.c.currentTime, .14); }
  no() { if (this.c) this.play('low', 98, this.c.currentTime, .4); }
  pluck(height, pan, gain) { if (!this.c) return; const t = this.c.currentTime; if (t - this.last < .05) return; this.last = t; const chord = this.chord(t), k = Math.max(0, Math.min(14, Math.floor((1 - height) * 7.5))), semis = [...chord].sort((a, b) => a - b)[k % 5] + 12 * Math.floor(k / 5) - 12; for (let n = 0; n < 4; n++) this.play(n ? 'glass' : 'wood', D4 * 2 ** (semis / 12 + n), t + n * LAG * 3, gain * [1, .3, .16, .07][n], pan * (n % 2 ? -.7 : .7)); }
  tap(y, x) { this.pluck(y, x, .3); }
  draw(l, y, x) { if ((this.pen += l) > .055) { this.pen = 0; this.pluck(y, x, .2); } }
  drag(moved, x, turn) { if ((this.travel += moved) > .11) { this.travel = 0; this.pluck(Math.sin(turn * 1.5) * .8, x, .15); } }
}
