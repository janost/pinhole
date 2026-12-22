'use strict';
// Everything is synthesised. Railing posts are struck like a small celesta, so building work is the music.

const Sound = {
  ctx: null, on: true,
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = this.ctx = new A(), t = c.currentTime;
    this.out = c.createGain(); this.out.gain.value = this.on ? .8 : 0;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 6; lim.attack.value = .002;
    this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 18000;
    this.out.connect(this.tone).connect(lim).connect(c.destination);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Kitchen with a high ceiling.
    const len = 3.4 * c.sampleRate | 0, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const e = i / len, k = .85 - .7 * e; lp += ((Math.random() * 2 - 1) - lp) * k; a[i] = lp * Math.pow(1 - e, 3.2) * (i < 900 ? i / 900 : 1); } }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .55; this.rev.connect(rg).connect(this.out);
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.out); s.start(t, Math.random() * 2); return { b, g }; };
    this.roar = loop('lowpass', 520, .4); this.jet = loop('bandpass', 2600, .7); this.sizzle = loop('highpass', 6200, .3);
    // Two slow chords underneath, crossfading with the hour.
    this.pads = [[73.42, 146.83, 220, 277.18, 329.63], [61.74, 123.47, 185, 293.66, 440]].map(fr => {
      const g = c.createGain(); g.gain.value = 0; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 620; g.connect(f); f.connect(this.out); f.connect(this.rev);
      fr.forEach((h, i) => { for (const dt of [-3, 3.5]) { const o = c.createOscillator(), v = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = i ? 'triangle' : 'sine'; o.frequency.value = h; o.detune.value = dt; v.gain.value = .05 / (1 + i * .35); l.frequency.value = .05 + Math.random() * .09; lg.gain.value = v.gain.value * .7; l.connect(lg).connect(v.gain); o.connect(v).connect(g); o.start(); l.start(); } });
      return g;
    });
  },
  set(p, v, k = .08) { p.setTargetAtTime(v, this.ctx.currentTime, k); },
  // flame 0..1, boil 0..1, dusk 0..1, slow = time scale
  tick(flame, boil, dusk, slow) {
    if (!this.ctx) return;
    this.set(this.roar.g.gain, flame * .42); this.set(this.roar.b.frequency, 380 + 260 * flame + Math.random() * 60);
    this.set(this.jet.g.gain, flame * .10); this.set(this.sizzle.g.gain, boil * .035);
    this.set(this.pads[0].gain, .5 * (1 - dusk * .8), 1.5); this.set(this.pads[1].gain, .62 * dusk, 1.5);
    this.set(this.tone.frequency, slow < .7 ? 1400 : 18000, slow < .7 ? .10 : .25);
    if (Math.random() < boil * .5) this.pop(.012 + Math.random() * .03 * boil, 900 + Math.random() * 2600);
  },
  pan(x) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(x, -.9, .9); return p; },
  pop(v, f) { const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.9, t + .03); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(1e-4, t + .05); o.connect(g).connect(this.out); o.start(t); o.stop(t + .06); },
  burst(t, dur, f, q, v, x) { const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), p = this.pan(x); s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(1e-4, t + dur); s.connect(b).connect(g).connect(p); p.connect(this.out); p.connect(this.rev); s.start(t, Math.random() * 2.5, dur + .02); },
  bell(t, f, v, dur, x, parts = [1, 2.76, 5.4]) { const c = this.ctx, p = this.pan(x); p.connect(this.out); p.connect(this.rev); parts.forEach((m, i) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v / (1 + i * 2.2), t + .003); g.gain.exponentialRampToValueAtTime(1e-5, t + dur / (1 + i * 1.4)); o.connect(g).connect(p); o.start(t); o.stop(t + dur + .05); }); },
  ignite() { if (!this.ctx) return; const t = this.ctx.currentTime; this.burst(t, .05, 3400, 2, .35, 0); this.burst(t + .04, .35, 300, .6, .8, 0); },
  thud(x) { if (!this.ctx) return; const t = this.ctx.currentTime; this.burst(t, .09, 240, .8, .7, x); for (let i = 0; i < 9; i++) this.burst(t + Math.random() * .16, .03, 5000 + Math.random() * 4000, 3, .10, x + Math.random() * .4 - .2); },
  crack(x, big, dark) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, n = big ? 90 : 42;
    const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(big ? 120 : 160, t); o.frequency.exponentialRampToValueAtTime(34, t + .3); g.gain.setValueAtTime(big ? 1.1 : .7, t); g.gain.exponentialRampToValueAtTime(1e-3, t + (big ? .9 : .4)); o.connect(g).connect(this.out); o.start(t); o.stop(t + 1);
    this.burst(t, .05, 2400, .5, 1.2, x); this.burst(t, .20, 900, .7, .6, x);
    for (let i = 0; i < n; i++) { const u = Math.pow(Math.random(), 1.6) * (big ? 2.2 : 1.1); this.burst(t + u, .012 + Math.random() * .03, 1800 + Math.random() * 6500, 5, .45 * (1 - u / 2.6) * Math.random(), x + (Math.random() - .5) * 1.2); }
    for (let i = 0; i < (big ? 16 : 8); i++) this.bell(t + .02 + Math.random() * (big ? 1.4 : .6), 1300 + Math.random() * 4200, .035, .5 + Math.random() * .8, x + (Math.random() - .5), [1, 1.52, 2.41]);
  },
  post(o, dark) {
    if (!this.ctx) return; const now = this.ctx.currentTime; if (now - (this.last || 0) < .045) return; this.last = now;
    const day = [0, 2, 4, 6, 7, 9, 11], eve = [0, 2, 3, 5, 7, 9, 10], sc = dark > .5 ? eve : day, k = o.seq + (o.loop ? Math.round(o.loop.plate.size * 40) : 0), n = sc.length;
    const deg = [0, 2, 4, 1, 5, 3, 6][k % 7] + (k % 3 === 0 ? 7 : 0); const semi = sc[deg % n] + 12 * Math.floor(deg / n);
    this.bell(now, (dark > .5 ? 493.88 : 587.33) * Math.pow(2, semi / 12), .10 + Math.random() * .04, 1.5, o.x * .8, [1, 3.98, 9.2]);
    this.burst(now, .02, 3200, 2, .05, o.x);
  },
  mute(m) { this.on = !m; if (this.ctx) this.set(this.out.gain, m ? 0 : .8); },
};
