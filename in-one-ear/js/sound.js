// The orchestra. Every note is a Shepard tone: it sounds in all its octaves at once, loudest in the middle, so a tune can go up for ever and
// arrive where it started. Each instrument has one waveform for each of the twelve notes, with all ten octaves already in it.
import { hash, clamp, min, max, mod } from './gl.js';
const TOP = 1024, bump = (f, c, w) => Math.exp(-(Math.log2(f / c) ** 2) / (2 * w * w));
/** An instrument: how loud its m-th overtone is, where on the keyboard it is loudest (Hz) and how wide (octaves), and what its body lets through. */
const VOICES = {
  ooh: { over: m => m ** -1.1, last: 16, mid: 300, wide: 1.0, body: f => .12 + bump(f, 340, .5) + .5 * bump(f, 820, .35) + .12 * bump(f, 2700, .3) },
  aah: { over: m => m ** -.75, last: 28, mid: 300, wide: 1.05, body: f => .10 + .9 * bump(f, 720, .42) + .75 * bump(f, 1180, .3) + .34 * bump(f, 2700, .25) + .16 * bump(f, 3500, .2) },
  reed: { over: m => (m % 2 ? 1 : .22) * m ** -.8, last: 24, mid: 330, wide: 1.1, body: f => .3 + bump(f, 1100, .9) },
  brass: { over: m => m ** -.45, last: 26, mid: 260, wide: 1.0, body: f => .25 + bump(f, 1300, 1) },
  organ: { over: m => ({ 1: 1, 2: .8, 3: .5, 4: .55, 5: .18, 6: .28, 8: .35, 12: .12, 16: .14 }[m] || 0), last: 16, mid: 300, wide: 1.6, body: () => 1 },
  pluck: { over: m => m ** -1.25, last: 18, mid: 340, wide: 1.25, body: f => .5 + bump(f, 900, 1) },
  bell: { over: m => ({ 1: 1, 3: .10, 4: .34, 7: .05, 10: .11 }[m] || 0), last: 10, mid: 900, wide: 1.1, body: () => 1 },
  bass: { over: m => m ** -1.3, last: 12, mid: 85, wide: .75, body: f => .7 + bump(f, 180, .7) },
};

export class Sound {
  constructor(ctx, out = ctx.destination) {
    this.ctx = ctx; this.waves = {}; const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.level = g(1); this.press = ctx.createDynamicsCompressor(); Object.entries({ threshold: -15, knee: 12, ratio: 4, attack: .006, release: .22 }).forEach(([k, v]) => this.press[k].value = v);
    this.ceiling = ctx.createDynamicsCompressor(); Object.entries({ threshold: -3, knee: 0, ratio: 20, attack: .001, release: .08 }).forEach(([k, v]) => this.ceiling[k].value = v);
    this.trim = g(.55); this.level.connect(this.press).connect(this.trim).connect(this.ceiling).connect(out);
    this.hall = ctx.createConvolver(); this.hall.buffer = this.room(2.6); this.wet = g(.30); this.send = g(1); this.send.connect(this.hall).connect(this.wet).connect(this.level);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = hash(i) * 2 - 1;
    this.bend = ctx.createConstantSource(); this.bend.offset.value = 0; this.bend.start(); this.shake = ctx.createOscillator(); this.shake.frequency.value = 5.4; this.shake.start(); this.fresh();
  }
  /** A clean stage: whatever the last band still had booked is left behind on the old bus. */
  fresh() { const c = this.ctx, b = c.createGain(); this.bus?.gain.cancelScheduledValues(c.currentTime); if (this.bus) this.bus.disconnect(); this.bend.offset.cancelScheduledValues(c.currentTime); this.bend.offset.setValueAtTime(0, c.currentTime); b.connect(this.level); b.connect(this.send); this.bus = b; }
  /** The record is stopped by hand. */
  stop(t, long = 1.1) { const o = this.bend.offset, g = this.bus.gain; o.cancelScheduledValues(t); o.setValueAtTime(0, t); o.linearRampToValueAtTime(-4300, t + long); g.cancelScheduledValues(t); g.setValueAtTime(1, t); g.setValueAtTime(1, t + long * .5); g.linearRampToValueAtTime(0, t + long); }
  room(long) { const c = this.ctx, n = c.sampleRate * long | 0, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n, x = (hash(i * 2 + k + 9e5) * 2 - 1) * (1 - t) ** 2 * Math.exp(-4.2 * t) * (i < 900 ? i / 900 : 1); lp += (x - lp) * (.75 - .6 * t); d[i] = lp * .55; } } return b; }
  wave(name, pc) {
    const key = name + pc; if (this.waves[key]) return this.waves[key]; const V = VOICES[name], f0 = 440 * 2 ** ((pc - 9) / 12 - 4), re = new Float32Array(TOP + 1), im = new Float32Array(TOP + 1);
    for (let j = 0; j < 10; j++) { const a = bump(f0 * 2 ** j, V.mid, V.wide); if (a < .002) continue; for (let m = 1; m <= V.last; m++) { const n = m * 2 ** j, f = f0 * n; if (n > TOP || f > 13000) break; const x = a * V.over(m) * V.body(f), h = hash(n) * 6.283; re[n] += x * Math.cos(h); im[n] += x * Math.sin(h); } }
    return this.waves[key] = this.ctx.createPeriodicWave(re, im);
  }
  /** One note at time t. `o`: attack, release, detune spread, vibrato in cents, cut (filter in Hz, from and to), slide from another note, pan. */
  note(name, note, t, len, vel, o = {}) {
    const c = this.ctx, pc = mod(Math.round(note), 12), w = this.wave(name, pc), g = c.createGain(), { attack = .02, release = .12, spread = 5, vib = 0, pan = 0, decay = 0, cut, slide, voices = 2 } = o, end = t + len + release, G = g.gain;
    G.setValueAtTime(0, t); G.linearRampToValueAtTime(vel, t + attack); if (decay) G.setTargetAtTime(vel * .001, t + attack, decay); else G.setTargetAtTime(vel * .72, t + attack, .18); G.setTargetAtTime(0, t + len, release / 3.5);
    let head = g; if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = o.q || .8; f.frequency.setValueAtTime(cut[0], t); f.frequency.exponentialRampToValueAtTime(cut[1], t + (cut[2] || .08)); if (cut[3]) f.frequency.exponentialRampToValueAtTime(cut[3], t + (cut[2] || .08) + (cut[4] || .3)); f.connect(g); head = f; }
    for (let i = 0; i < voices; i++) { const s = c.createOscillator(), k = voices > 1 ? i / (voices - 1) * 2 - 1 : 0; s.setPeriodicWave(w); s.frequency.value = 440 * 2 ** ((pc - 9) / 12 - 4); s.detune.value = k * spread; if (slide) { let d = mod(slide - note + 6, 12) - 6; s.detune.setValueAtTime(d * 100 + k * spread, t); s.detune.setTargetAtTime(k * spread, t, .035); } this.bend.connect(s.detune); if (vib) { const v = c.createGain(); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vib, t + min(.5, len * .7)); this.shake.connect(v).connect(s.detune); }
      const p = c.createStereoPanner(); p.pan.value = clamp(pan + k * .25, -1, 1); s.connect(p).connect(head); s.start(t); s.stop(end + .1); if (!i) s.onended = () => { g.disconnect(); }; }
    g.connect(o.to || this.bus);
  }
  /** Struck and shaken things. */
  hit(kind, t, vel = 1, pan = 0) {
    const c = this.ctx, g = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.bus); const env = (a, d) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * vel, t + .001); g.gain.exponentialRampToValueAtTime(.0004, t + d); };
    const hiss = (type, f, q, d, a) => { const s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(g); s.start(t, (t * 7.31) % .9); s.stop(t + d + .02); env(a, d); s.onended = () => g.disconnect(); };
    const tone = (f0, f1, dt, d, a, type = 'sine') => { const s = c.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + dt); this.bend.connect(s.detune); s.connect(g); s.start(t); s.stop(t + d + .02); env(a, d); s.onended = () => g.disconnect(); };
    switch (kind) {
      case 'kick': tone(150, 46, .07, .34, .85); break; case 'thud': tone(110, 58, .1, .5, .6); break; case 'timp': tone(105, 98, .3, 1.3, .6); break;
      case 'snare': tone(210, 165, .04, .11, .25); this.hit('fizz', t, vel, pan); break; case 'fizz': hiss('bandpass', 2600, .7, .16, .42); break; case 'brush': hiss('bandpass', 4200, .6, .13, .16); break;
      case 'hat': hiss('highpass', 7800, .8, .045, .16); break; case 'open': hiss('highpass', 7200, .8, .26, .15); break; case 'ride': hiss('bandpass', 9000, 1.2, .3, .10); break;
      case 'tap': tone(1900 + 500 * hash(t * 100 | 0), 900, .012, .035, .26, 'triangle'); this.hit('tick', t, vel * .9, pan); break; case 'tick': hiss('bandpass', 3400, 2.5, .025, .5); break; case 'wood': tone(980, 940, .02, .06, .30); break; case 'rim': tone(1700, 1650, .01, .03, .22, 'square'); break;
      case 'clap': for (const d of [0, .011, .023]) this.hit('slap', t + d, vel, pan); break; case 'slap': hiss('bandpass', 1500, 1.1, .09, .30); break;
      case 'crash': hiss('highpass', 5200, .5, 1.7, .22); break; case 'click': hiss('bandpass', 1100, 3, .06, .5); break;
    }
  }
  /** A glissando with no end: up when `rate` (octaves a second) is above 0. */
  slide(t, long, rate, vel) { const c = this.ctx, g = c.createGain(), N = 24; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + long * .5); g.gain.linearRampToValueAtTime(0, t + long); g.connect(this.bus); for (let j = 0; j < 9; j++) { const s = c.createOscillator(), a = c.createGain(), F = new Float32Array(N), A = new Float32Array(N); for (let i = 0; i < N; i++) { const o = mod(j + rate * long * i / (N - 1), 9), f = 27.5 * 2 ** o; F[i] = f; A[i] = bump(f, 420, 1.3); } for (let i = 1; i < N; i++) if (Math.abs(Math.log2(F[i] / F[i - 1])) > 4) A[i] = A[i - 1] = 0; s.type = 'triangle'; s.frequency.setValueCurveAtTime(F, t, long); a.gain.setValueCurveAtTime(A, t, long); s.connect(a).connect(g); s.start(t); s.stop(t + long + .05); } }
  /** Something breathing or blowing in the background. Returns a gain to fade. */
  air(f, q, vel) { const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = .7; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; g.gain.setTargetAtTime(vel, c.currentTime, 1.2); s.connect(b).connect(g).connect(this.level); s.start(); return { gain: g.gain, stop: t => { g.gain.setTargetAtTime(0, t, .5); s.stop(t + 3); } }; }
  bird(t, vel, pan) { const c = this.ctx, s = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), r = hash(t * 97 | 0), n = 2 + (r * 5 | 0); p.pan.value = pan; g.gain.value = 0; for (let i = 0; i < n; i++) { const a = t + i * (.09 + .07 * r), f = 2600 + 1900 * hash(i + r * 1e4 | 0); s.frequency.setValueAtTime(f, a); s.frequency.exponentialRampToValueAtTime(f * (.7 + .7 * hash(i * 3 + r * 1e4 | 0)), a + .06); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(vel, a + .015); g.gain.linearRampToValueAtTime(0, a + .07); } s.connect(g).connect(p); p.connect(this.level); p.connect(this.send); s.start(t); s.stop(t + n * .2 + .2); s.onended = () => p.disconnect(); }
}
