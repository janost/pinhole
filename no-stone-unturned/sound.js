// Stone on stone in a big round room. clatter.js works out the raw sounds, this plays them.
const CHORD = [73.42, 110, 146.83, 185, 246.94, 329.63], SCALE = [146.83, 185, 220, 246.94, 293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.26, 739.99, 880]; // a voice a day, and what the wave plays on its way out
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);

export class Sound {
  on = true;
  constructor() { this.raw = new Promise(ok => { const w = new Worker(new URL('clatter.js', import.meta.url)); w.onmessage = e => { ok(e.data); w.terminate(); }; }); }
  async wake() { // browsers only allow this once somebody has touched something
    if (this.ctx) { if (this.ctx.state === 'suspended' && this.on) this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C || this.opening) return; this.opening = true; const c = new C({ sampleRate: 48000 }); c.resume(); const raw = await this.raw;
    const make = chans => { const b = c.createBuffer(chans.length, chans[0].length, 48000); chans.forEach((d, i) => b.copyToChannel(d, i)); return b; };
    this.many = make(raw.many); this.hiss = make(raw.hiss); this.tone = make(raw.tone); this.ticks = raw.ticks.map(d => make([d])); this.ctx = c;
    this.out = c.createGain(); this.out.gain.value = this.on ? .9 : 0; const squash = c.createDynamicsCompressor(); squash.threshold.value = -14; squash.ratio.value = 5; this.out.connect(squash).connect(c.destination);
    this.room = c.createConvolver(); this.room.buffer = make(raw.ir); const wet = c.createGain(); wet.gain.value = .55; this.room.connect(wet).connect(this.out);
    this.dry = c.createGain(); this.dry.gain.value = .6; this.dry.connect(this.out); this.bus = c.createGain(); this.bus.connect(this.dry); this.bus.connect(this.room);
    // held notes, one for every day so far
    this.voices = CHORD.map((f, i) => { const g = c.createGain(); g.gain.value = 0; g.connect(this.bus); for (const [q, a, d] of [[1, .5, -3], [1, .5, 4], [2, .16, 2], [3, .05, -5]]) { const o = c.createOscillator(), v = c.createGain(); o.frequency.value = f * q; o.detune.value = d + i; v.gain.value = a; o.connect(v).connect(g); o.start(); const lfo = c.createOscillator(), w = c.createGain(); lfo.frequency.value = rnd(.19, .05); w.gain.value = a * .45; lfo.connect(w).connect(v.gain); lfo.start(); } return g; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) c.suspend(); else if (this.on) c.resume(); });
    this.hold(this.day || 0, 2);
  }
  toggle() { this.on = !this.on; if (this.ctx) { this.ctx.resume(); this.out.gain.setTargetAtTime(this.on ? .9 : 0, this.ctx.currentTime, .08); } return this.on; }
  hold(day, slow = 1.6, at = 0) { this.day = day; if (!this.ctx) return; const t = this.ctx.currentTime + at; this.voices.forEach((g, i) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(i < day ? .115 / (1 + i * .18) : 0, t, slow); }); }
  // How many stones land in each twentieth of a second.
  count(times, late = 0) { let top = 0; for (const t of times) if (t > top) top = t; const n = new Float32Array(((top + late) / .05 | 0) + 1); for (const t of times) n[(t + late) / .05 | 0]++; return n; }
  play(buffer, at, gain, rate = 1, pan = 0, dest = this.bus) { const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = buffer; s.playbackRate.value = rate; g.gain.value = gain; p.pan.value = pan; s.connect(g).connect(p).connect(dest); s.start(c.currentTime + Math.max(0, at)); return s; }
  tick(at, gain, rate = 1, pan = rnd(.7, -.7)) { this.play(this.ticks[Math.random() * 16 | 0], at, gain, rate * rnd(1.2, .85), pan); }
  strike(f, at, gain, pan = 0) { this.play(this.tone, at, gain, f / 440, pan); }
  // Follows a crowd of stones: loud where many land at once, bright where the crowd is thick.
  crowd(n, loud, rate, bright) {
    const c = this.ctx, bin = .05, t0 = c.currentTime + .02; let top = 1; for (const v of n) if (v > top) top = v; const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = this.many; s.loop = true; s.playbackRate.value = rate; f.type = 'lowpass'; g.gain.setValueAtTime(0, t0); f.frequency.setValueAtTime(900, t0);
    for (let i = 0; i < n.length; i++) { const v = Math.sqrt(n[i] / top); g.gain.linearRampToValueAtTime(v * loud, t0 + (i + 1) * bin); f.frequency.linearRampToValueAtTime(900 + bright * v, t0 + (i + 1) * bin); } g.gain.linearRampToValueAtTime(0, t0 + (n.length + 6) * bin);
    s.connect(f).connect(g).connect(this.bus); s.start(t0, Math.random() * 2); s.stop(t0 + n.length * bin + 1);
  }
  wave(times, day) {
    if (!this.ctx) { this.day = day; return; } const n = this.count(times), top = n.length * .05, part = q => { let k = 0, a = 0; const want = q * times.length; while (k < n.length && a < want) a += n[k++]; return k * .05; }; this.crowd(n, 1.7, 1, 9000); for (let i = 0; i < 14; i++) this.tick(rnd(.5), .7);
    const o = [0, 2, 1, 3, 0, 2][day - 1] || 0; for (let i = 0; i < 8; i++) this.strike(SCALE[(o + i * (1 + day % 2)) % SCALE.length] , part(((i + .3) / 8) ** 1.6) - .05, .16 - i * .008, (i % 2 ? 1 : -1) * i * .09);
    this.strike(CHORD[day - 1], top, .34); this.strike(CHORD[day - 1] * 2, top + .06, .14); this.hold(day, 1.4, top * .7);
  }
  few(n) { if (!this.ctx) return; for (let i = 0; i < Math.min(7, 1 + n / 9); i++) this.tick(.3 + rnd(.12), rnd(.6, .2)); if (Math.random() < .13) this.strike(SCALE[Math.random() * SCALE.length | 0], .3, .06, rnd(.6, -.6)); }
  rise(times) {
    this.day = 1; if (!this.ctx) return; const c = this.ctx, t = c.currentTime, n = this.count(times), top = n.length * .05, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.hiss; s.loop = true; f.type = 'bandpass'; f.Q.value = .8; f.frequency.setValueAtTime(120, t); f.frequency.exponentialRampToValueAtTime(900, t + top * .55); f.frequency.exponentialRampToValueAtTime(260, t + top); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + top * .4); g.gain.linearRampToValueAtTime(0, t + top); s.connect(f).connect(g).connect(this.bus); s.start(); s.stop(t + top + .1);
    this.crowd(n, 1.5, 1.08, 8000); [73.42, 146.83, 220, 293.66, 440].forEach((q, i) => this.strike(q, top + .1 + i * .09, .3 - i * .04)); this.hold(1, 2.4, top * .6);
  }
  drop(n) { if (!this.ctx) return; for (let i = 0; i < Math.min(6, 1 + n / 8); i++) this.bounce(1.9 + rnd(.3), rnd(.7, .3)); }
  bounce(at, gain) { const q = rnd(1, .7), p = rnd(.6, -.6); let d = rnd(.34, .2); for (let i = 0; i < 6; i++) { this.tick(at, gain, q, p); at += d; d *= .62; gain *= .55; } }
  fall(times, first) { this.day = 0; if (!this.ctx) return; for (const t of first) this.bounce(t + 1.95, 1.2); this.hold(0, .5, 2.6); this.crowd(this.count(times), 4, .62, 5200); this.crowd(this.count(times, .25), 4, .33, 1600); }
  breath(in_) { // he is not a loud sleeper, but the room is good
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), trill = c.createOscillator(), k = c.createGain(), len = in_ ? 1.7 : 1.9; s.buffer = this.hiss; s.loop = true; f.type = 'bandpass'; f.Q.value = in_ ? 2.6 : 5; f.frequency.setValueAtTime(in_ ? 240 : 760, t); f.frequency.linearRampToValueAtTime(in_ ? 420 : 520, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(in_ ? .6 : .18, t + len * .55); g.gain.linearRampToValueAtTime(0, t + len);
    if (in_) { trill.type = 'sawtooth'; trill.frequency.value = 27; k.gain.value = .4; trill.connect(k).connect(g.gain); trill.start(); trill.stop(t + len); } s.connect(f).connect(g).connect(this.bus); s.start(); s.stop(t + len);
  }
  near(speed, stones) { if (!this.ctx || !stones || speed < 60 || this.ctx.currentTime < (this.gap || 0)) return; this.gap = this.ctx.currentTime + rnd(.16, .05); this.tick(0, Math.min(.022, speed * .00006), rnd(2.4, 1.7)); }
}
