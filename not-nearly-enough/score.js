// The sound: a music box turned by your hand, clockwork, a brass choir, and a squid that speaks plunger-mute trombone.
// `bent` is how far everything is from true. While no line is straight, no note is either.
window.NNE = window.NNE || {};
NNE.Score = class {
  constructor() { this.ctx = null; this.bent = 1; this.step = -1; this.muted = false; this.tooth = 0; this.vol = 1; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.ctx = new A(), t = c.currentTime;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5; lim.attack.value = .004; lim.release.value = .25;
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .85; this.out.connect(lim); lim.connect(c.destination);
    const n = c.sampleRate * 4.2 | 0, ir = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const s = i / n, k = .55 - .47 * s; lp += ((Math.random() * 2 - 1) - lp) * k; d[i] = lp * Math.pow(1 - s, 2.6) * (i < 500 ? i / 500 : 1); } }
    const cv = c.createConvolver(); cv.buffer = ir; const wet = c.createGain(); wet.gain.value = .75; this.rev = c.createGain(); this.rev.connect(cv); cv.connect(wet); wet.connect(this.out);
    const nb = this.nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // deep water
    const w = this.noise(true), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 190; const g = this.deep = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + 4); w.connect(f); f.connect(g); g.connect(this.out);
    this.pads = []; this.padBus = c.createGain(); this.padBus.gain.value = 0; this.padBus.connect(this.out); this.padBus.connect(this.rev);
  }
  noise(loop) { const s = this.ctx.createBufferSource(); s.buffer = this.nb; s.loop = !!loop; s.start(0, Math.random() * .8); return s; }
  mute(m) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : .85, this.ctx.currentTime, .05); }
  hz(m) { return 440 * 2 ** ((m - 69) / 12); }
  // steel comb tine
  tine(m, v, when = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + when, off = this.bent * (Math.random() * 2 - 1) * 52, f = this.hz(m) * 2 ** (off / 1200), dur = 2.6 * 2 ** ((72 - m) / 20);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .002); g.gain.exponentialRampToValueAtTime(.0001, t + dur); g.connect(this.out); const s = c.createGain(); s.gain.value = .55; g.connect(s); s.connect(this.rev);
    for (const [r, a, d] of [[1, 1, 1], [2.0, .22, .6], [6.27, .16, .16], [11.2, .05, .06]]) { const o = c.createOscillator(), q = c.createGain(); o.frequency.setValueAtTime(f * r, t); if (this.bent > .05) o.frequency.linearRampToValueAtTime(f * r * 2 ** (-this.bent * 28 / 1200), t + dur * .5); q.gain.setValueAtTime(a, t); q.gain.exponentialRampToValueAtTime(.0001, t + dur * d); o.connect(q); q.connect(g); o.start(t); o.stop(t + dur * d + .05); }
  }
  tick(v, hi) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = this.noise(), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.frequency.value = hi ? 5200 : 3100; f.Q.value = 7; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .035); s.connect(f); f.connect(g); g.connect(this.out); s.stop(t + .05); }
  // one voice of brass: saw through a lip that opens with loudness
  horn(m, v, dur, atk = .5, when = 0, bright = 5) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + when, f0 = this.hz(m), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.Q.value = .8;
    f.frequency.setValueAtTime(f0 * 1.2, t); f.frequency.linearRampToValueAtTime(f0 * bright, t + atk); f.frequency.linearRampToValueAtTime(f0 * bright * .5, t + dur); f.frequency.linearRampToValueAtTime(f0, t + dur + 1.2);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + atk); g.gain.setValueAtTime(v, t + dur * .7); g.gain.linearRampToValueAtTime(0, t + dur + 1.2); f.connect(g); g.connect(this.out); const s = c.createGain(); s.gain.value = .6; g.connect(s); s.connect(this.rev);
    for (const det of [-6, 1, 7]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * .985, t); o.frequency.linearRampToValueAtTime(f0, t + .12); o.detune.value = det; const q = c.createGain(); q.gain.value = .34; o.connect(q); q.connect(f); o.start(t); o.stop(t + dur + 1.3); }
  }
  // the squid's voice. syl = [midi, length, glide, openness]
  speak(syl) {
    if (!this.ctx) return; const c = this.ctx; let t = c.currentTime + .05; const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), p = c.createBiquadFilter(), g = c.createGain(), hp = c.createBiquadFilter(); o.type = 'sawtooth'; o2.type = 'square'; o2.detune.value = 4; f.type = 'bandpass'; f.Q.value = 3.2; p.type = 'peaking'; p.frequency.value = 1500; p.gain.value = 9; p.Q.value = 2; hp.type = 'highpass'; hp.frequency.value = 160;
    const m = c.createGain(); m.gain.value = .3; o.connect(f); o2.connect(m); m.connect(f); f.connect(p); p.connect(hp); hp.connect(g); g.connect(this.out); const s = c.createGain(); s.gain.value = .35; g.connect(s); s.connect(this.rev); g.gain.setValueAtTime(0, t); const t0 = t;
    for (const [n, d, gl, op] of syl) { const h = this.hz(n); for (const x of [o, o2]) { x.frequency.setValueAtTime(h * .94, t); x.frequency.exponentialRampToValueAtTime(h, t + .05); x.frequency.exponentialRampToValueAtTime(h * 2 ** (gl / 12), t + d); } f.frequency.setValueAtTime(330, t); f.frequency.exponentialRampToValueAtTime(420 + 1250 * op, t + d * .42); f.frequency.exponentialRampToValueAtTime(340, t + d * .95); g.gain.linearRampToValueAtTime(.62, t + .03); g.gain.setValueAtTime(.55, t + d * .72); g.gain.linearRampToValueAtTime(.02, t + d * .97); t += d; }
    g.gain.linearRampToValueAtTime(0, t + .05); for (const x of [o, o2]) { x.start(t0); x.stop(t + .1); }
  }
  shing(up) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = this.noise(), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = 9; f.frequency.setValueAtTime(up ? 1500 : 5200, t); f.frequency.exponentialRampToValueAtTime(up ? 6200 : 1300, t + .22); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .05); g.gain.exponentialRampToValueAtTime(.0001, t + .32); s.connect(f); f.connect(g); g.connect(this.out); g.connect(this.rev); s.stop(t + .4); }
  snap() { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = this.noise(), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(7000, t); f.frequency.exponentialRampToValueAtTime(200, t + .3); g.gain.setValueAtTime(.8, t); g.gain.exponentialRampToValueAtTime(.0001, t + .35); s.connect(f); f.connect(g); g.connect(this.out); g.connect(this.rev); s.stop(t + .4); this.tine(50, .3); this.tine(57, .2, .03); }
  // the pen on the paper, and then the one steady tone
  scratch(v) { if (!this.ctx) return; const c = this.ctx; if (!this.scr) { const s = this.noise(true), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 1.4; this.scr = c.createGain(); this.scr.gain.value = 0; s.connect(f); f.connect(this.scr); this.scr.connect(this.out); } this.scr.gain.setTargetAtTime(v * .11, c.currentTime, .06); }
  straight() {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime; for (const [m, v] of [[74, .16], [86, .05], [50, .22]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = this.hz(m); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 1.1); g.gain.setValueAtTime(v, t + 5); g.gain.linearRampToValueAtTime(0, t + 13); o.connect(g); g.connect(this.out); g.connect(this.rev); o.start(t); o.stop(t + 13.1); }
  }
  dawn() { // D, G over D, A, D
    const ch = [[0, [38, 50, 57, 62, 66]], [3.4, [38, 50, 59, 62, 67, 74]], [6.6, [38, 52, 57, 61, 69, 76]], [9.6, [38, 45, 54, 62, 69, 74, 78]], [14.5, [38, 50, 57, 66, 74]]]; ch.forEach(([w, ns], i) => ns.forEach((m, k) => this.horn(m, (m < 45 ? .20 : .115) * (i === 3 ? 1.2 : 1), i === 4 ? 6 : 3.5, i ? .7 : 1.6, w + k * .03, i === 3 ? 8 : 5)));
    [62, 66, 69, 74, 78, 81, 86, 90].forEach((m, k) => this.tine(m + 0, .16, 9.6 + k * .11));
  }
  splash() { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = this.noise(true), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(3800, t); f.frequency.exponentialRampToValueAtTime(140, t + 1.5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.95, t + .04); g.gain.exponentialRampToValueAtTime(.0001, t + 2.2); s.connect(f); f.connect(g); g.connect(this.out); g.connect(this.rev); s.stop(t + 2.3); this.speak([[41, .5, -9, .9]]); }

  // the lullaby, in eighths, six to the bar. The crank is its clock.
  turn(crank, speed, choir) {
    if (!this.ctx) return; const M = NNE.Score.TUNE, B = NNE.Score.BASS, s = Math.floor(crank * 6); const v = Math.min(1, Math.abs(speed) / .5);
    const th = Math.floor(crank * 16); if (th !== this.tooth) { this.tooth = th; this.tick(.05 + .05 * v, th & 1); }
    if (s === this.step) return; const dir = s > this.step ? 1 : -1; this.step = s; if (dir < 0 && v < .1) return; const n = M.length, i = ((s % n) + n) % n;
    if (M[i]) this.tine(M[i] + 12, .20); if (B[i]) this.tine(B[i] + 12, .11);
    if (choir > 0 && i % 6 === 0) { const h = NNE.Score.HARM[i / 6], d = Math.min(3.2, 1 / Math.max(.3, Math.abs(speed)) * 1.0); h.forEach(m => this.horn(m, .042 * choir, d, .35, 0, 3.4)); }
  }
};
NNE.Score.TUNE = [62, 0, 64, 66, 0, 69, 71, 0, 69, 66, 0, 0, 69, 0, 66, 64, 0, 62, 64, 0, 0, 0, 0, 0, 62, 0, 64, 66, 0, 69, 74, 0, 71, 69, 0, 66, 67, 0, 64, 66, 0, 64, 62, 0, 0, 0, 0, 0];
NNE.Score.BASS = [50, 0, 57, 0, 57, 0, 43, 0, 50, 0, 59, 0, 54, 0, 57, 0, 57, 0, 45, 0, 52, 0, 57, 61, 50, 0, 57, 0, 57, 0, 47, 0, 54, 0, 59, 0, 52, 0, 55, 45, 0, 57, 50, 0, 57, 0, 54, 57];
NNE.Score.HARM = [[50, 57, 66], [43, 59, 62], [42, 57, 62], [45, 57, 61], [50, 57, 66], [47, 59, 62], [40, 55, 61], [38, 57, 62]];
