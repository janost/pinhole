// The sound of a very large sheet of paper that is also the sea. Everything is made from noise; the whale is made from clicks.
import { min, max, exp, sin, clamp, mix, ramp } from './gl.js';

export class Sound {
  constructor() { this.on = true; this.ctx = null; this.next = 0; }
  wake(C = window.AudioContext || window.webkitAudioContext) {
    if (this.ctx) { if (this.on && this.ctx.state === 'suspended') this.ctx.resume(); return; } if (!C || !this.on) return; this.build(new C());
  }
  build(ctx) {
    this.ctx = ctx; const R = ctx.sampleRate, out = this.out = ctx.createGain(), limit = ctx.createDynamicsCompressor(); limit.threshold.value = -12; limit.ratio.value = 8; out.gain.value = .0001; out.gain.setTargetAtTime(this.on ? .8 : 0, ctx.currentTime, 1.2); out.connect(limit).connect(ctx.destination);
    const buffer = (sec, f, ch = 2) => { const b = ctx.createBuffer(ch, R * sec, R); for (let c = 0; c < ch; c++) f(b.getChannelData(c), c); return b; }, rnd = () => Math.random() * 2 - 1;
    const seam = d => { const n = R * .5 | 0, L = d.length; for (let i = 0; i < n; i++) { const t = i / n; d[i] = d[i] * Math.sqrt(t) + d[L - n + i] * Math.sqrt(1 - t); } };
    this.brown = buffer(9, d => { let v = 0; for (let i = 0; i < d.length; i++) { v = v * .996 + rnd() * .06; d[i] = v * 1.4; } seam(d); });
    this.white = buffer(5, d => { for (let i = 0; i < d.length; i++) d[i] = rnd() * .5; });
    // Paper: thousands of tiny cracks, bunched together the way a sheet gives way.
    this.crackle = buffer(11, d => { let rate = 0, t = 0; for (let i = 0; i < d.length; i++) { if (--t < 0) { t = R * (.02 + Math.random() * .25); rate = Math.random() ** 3 * .012; } if (Math.random() < rate) { const a = rnd() * (.2 + Math.random() ** 4), n = 6 + Math.random() * 60 | 0; for (let j = 0; j < n && i + j < d.length; j++) d[i + j] += a * exp(-j / n * 5) * rnd(); } } seam(d); });
    const loop = (b, type, f, q, rate = 1) => { const s = ctx.createBufferSource(), k = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k).connect(g).connect(out); s.start(0, Math.random() * 4); return { g: g.gain, f: k.frequency }; };
    this.deep = loop(this.brown, 'lowpass', 170, .4, .7); this.swell = loop(this.brown, 'bandpass', 420, .5, 1.1); this.hiss = loop(this.white, 'bandpass', 2600, .5); this.paper = loop(this.crackle, 'highpass', 900, .3);
    // A long, dark room under the sheet for the whale.
    const room = this.room = ctx.createConvolver(); room.buffer = buffer(4.5, d => { let l = 0; for (let i = 0; i < d.length; i++) { const t = i / R; l += (rnd() - l) * mix(.5, .05, min(1, t / 2)); d[i] = l * exp(-t * 1.5) * .5; } }); const dark = ctx.createBiquadFilter(); dark.type = 'lowpass'; dark.frequency.value = 2400; const wet = ctx.createGain(); wet.gain.value = .5; room.connect(dark).connect(wet).connect(out);
  }
  volume(on) { this.on = on; if (!this.ctx) { if (on) this.wake(); return; } if (on) this.ctx.resume(); this.out.gain.setTargetAtTime(on ? .8 : 0, this.ctx.currentTime, .15); }
  sleep() { this.ctx?.suspend(); }
  /** Once a frame: how rough it is where the reader is, how close he is to the sheet (0 to 1), and the height of the wave there. */
  sea(rough, near, wave) {
    if (!this.ctx) return; const t = this.ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, t, .35), up = clamp(.5 + wave * .35);
    set(this.deep.g, .085 * (.12 + rough) * mix(.55, 1, near)); set(this.swell.g, .075 * rough * mix(.35, 1, near) * mix(.45, 1.2, up)); set(this.swell.f, mix(300, 620, up)); set(this.hiss.g, .02 * rough * mix(.25, 1, near) * up * up); set(this.paper.g, .42 * rough * mix(.12, .8, near) * mix(.3, 1.2, up) + .012);
  }
  burst(b, { type = 'bandpass', f = 1000, to = f, q = .7, gain = .3, attack = .01, hold = 0, fall = 1, pan = 0, wet = 0, rate = 1, at = 0 }) {
    const c = this.ctx; if (!c || !this.on) return; const t = c.currentTime + at, s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; k.type = type; k.Q.value = q; k.frequency.setValueAtTime(f, t); k.frequency.exponentialRampToValueAtTime(max(30, to), t + attack + hold + fall); p.pan.value = clamp(pan, -1, 1);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.setValueAtTime(gain, t + attack + hold); g.gain.exponentialRampToValueAtTime(.0001, t + attack + hold + fall); s.connect(k).connect(g).connect(p).connect(this.out); if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.room); } s.start(t, Math.random() * 3); s.stop(t + attack + hold + fall + .1);
  }
  /** A sperm whale's click is one sound that goes back and forth inside his head, so it comes out as a row of clicks, each weaker. The spacing gives his size away: 9 ms is a very large whale. */
  click(gain, pan, depth) { for (let i = 0; i < 4; i++) this.burst(this.white, { f: mix(3400, 900, depth), to: 700, q: 1.1, gain: gain * 3.4 * .5 ** i, attack: .0008, fall: .014, pan, wet: 1.4, at: i * .009 }); this.burst(this.brown, { type: 'lowpass', f: 190, to: 70, gain: gain * 1.6, attack: .002, fall: .1, pan, wet: 1.2 }); }
  /** The whale, heard from where the reader is. near runs from 0 to 1. */
  whale(near, pan, depth) { const c = this.ctx; if (!c || near < .05) return; const t = c.currentTime; if (t < this.next) return; this.click(.5 * near * near, pan, depth); this.beat = (this.beat || 0) + 1; this.next = t + (this.beat % 9 < 5 ? .62 : this.beat % 9 < 8 ? .21 : 2.6); }
  blow(near, pan) { this.burst(this.white, { f: 700, to: 1900, q: .5, gain: .5 * near, attack: .05, hold: .25, fall: 1.1, pan, wet: .2 }); this.burst(this.brown, { type: 'lowpass', f: 300, to: 120, gain: .5 * near, attack: .03, fall: .7, pan }); }
  rise(near, pan) { this.burst(this.crackle, { type: 'highpass', f: 700, to: 1500, gain: .9 * near, attack: .3, hold: .8, fall: 1.6, pan, rate: 1.2 }); this.burst(this.brown, { type: 'lowpass', f: 90, to: 260, gain: .42 * near, attack: .6, hold: .4, fall: 1.4, pan }); }
  crash(near, pan) { this.burst(this.brown, { type: 'lowpass', f: 420, to: 45, gain: .6 * near, attack: .02, hold: .12, fall: 2.8, pan, wet: .4 }); this.burst(this.white, { f: 1500, to: 420, q: .4, gain: .4 * near, attack: .02, hold: .15, fall: 2.6, pan, wet: .2 }); this.burst(this.crackle, { type: 'highpass', f: 1200, to: 500, gain: 1.3 * near, attack: .05, hold: .7, fall: 3, pan, rate: 1.4, at: .1 }); }
  tap() { this.burst(this.white, { f: 1300, to: 500, q: 1.4, gain: .6, attack: .001, fall: .05 }); this.burst(this.brown, { type: 'lowpass', f: 240, to: 110, gain: 1.1, attack: .001, fall: .12 }); }
}
