// The road, the wind, and the tune.
// The tune is the address. Her house is a point whose orbit starts at nothing and comes back to nothing, and these are its stops along the way:
// pitch from how far east each one is compared with the others, loudness and side from how far north. A stop close to nothing gets a bass note, as if it were nearly home.
const hz = m => 440 * 2 ** ((m - 69) / 12);
const CHORDS = [[62, 66, 69, 73, 76], [59, 62, 66, 69, 73], [55, 62, 66, 69, 74], [57, 61, 64, 69, 76], [62, 66, 69, 73, 76], [54, 61, 66, 69, 73], [55, 59, 66, 69, 74], [57, 62, 64, 69, 71]];

export class Sound {
  constructor(ctx) {
    this.ctx = ctx; const t = ctx.currentTime, g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; lim.connect(ctx.destination);
    this.master = g(0, lim); this.master.gain.setTargetAtTime(1.25, t, .8);
    // A room about the size of a valley
    const len = ctx.sampleRate * 3.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const k = i / len; lp += ((Math.random() * 2 - 1) - lp) * (.65 - .5 * k); d[i] = lp * Math.exp(-k * 5.2) * Math.min(1, i / 500); } }
    const rev = ctx.createConvolver(); rev.buffer = ir; rev.connect(g(.55, this.master)); this.wet = g(1, rev); this.dry = g(.7, this.master);
    // Noise, for tyres and wind
    const nb = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate), d = nb.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * .985 + (Math.random() * 2 - 1) * .13; d[i] = b; }
    const loop = (rate, type, f, q, to) => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = rate; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; s.connect(fl).connect(to); s.start(t, Math.random() * 5); return fl; };
    this.tyres = g(0, this.master); this.tyreF = loop(1, 'lowpass', 260, .4, this.tyres);
    this.wind = g(.02, this.master); this.windF = loop(.7, 'bandpass', 420, 1.4, this.wind);
    this.engine = g(0, this.master); const ef = ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 190; ef.connect(this.engine);
    this.motor = [46, 46.4, 92.6].map(f => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(g(f > 60 ? .25 : .5, ef)); o.start(); return o; });
    this.pad = g(0, this.wet); this.pads = [0, 1, 2].map(i => { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(); o.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = 620; o.frequency.value = hz(50); o.connect(f).connect(g(.33, this.pad)); o.start(); return o; });
    this.next = t + .5; this.k = 1; this.bar = -1; this.on = false;
  }
  setHouse(h) {
    const o = h.orbit, n = h.period, order = Array.from({ length: n }, (_, i) => i).sort((a, b) => o[2 * a] - o[2 * b]);
    this.deg = new Uint8Array(n); order.forEach((i, r) => this.deg[i] = Math.min(10, Math.floor(r / n * 11)));
    this.orbit = o; this.n = n; this.k = 1; this.on = true; this.next = this.ctx.currentTime + 1.2;
  }
  note(t, midi, v, pan = 0, long = 1.6) {
    const { ctx } = this, o = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), a = ctx.createGain(), p = ctx.createStereoPanner(), f = hz(midi);
    o.frequency.value = f; m.frequency.value = f * 3.004; mg.gain.setValueAtTime(f * 1.3 * v, t); mg.gain.exponentialRampToValueAtTime(f * .01, t + .35); m.connect(mg).connect(o.frequency);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v * .16, t + .006); a.gain.exponentialRampToValueAtTime(.0004, t + long); p.pan.value = Math.max(-.8, Math.min(.8, pan));
    o.connect(a).connect(p); p.connect(this.dry); p.connect(this.wet); o.start(t); m.start(t); o.stop(t + long + .05); m.stop(t + long + .05);
  }
  /** speed 0..3, near 0..1 as the house comes up, high 0..1 above the island */
  update(speed, near, high) {
    const { ctx } = this, t = ctx.currentTime, set = (p, v, k = .4) => p.setTargetAtTime(v, t, k);
    set(this.tyres.gain, .16 * Math.min(speed, 1.6) * (1 - high) * (1 - near * .7)); set(this.tyreF.frequency, 180 + 260 * speed);
    set(this.engine.gain, .035 * Math.min(1, speed) * (1 - high) * (1 - near)); this.motor.forEach((o, i) => set(o.frequency, [46, 46.4, 92.6][i] * (.8 + .28 * speed), .8));
    set(this.wind.gain, .10 + .13 * high - .04 * near + .03 * Math.sin(t * .37) + .02 * Math.sin(t * .83), 1); set(this.windF.frequency, 380 + 130 * Math.sin(t * .23) + 80 * Math.sin(t * .61), 1);
    if (!this.on) return;
    const STEP = .218;
    while (this.next < t + .15) {
      const i = this.k % this.n, x = this.orbit[2 * i], y = this.orbit[2 * i + 1], a = Math.hypot(x, y), bar = Math.floor(this.k / 32) % CHORDS.length, ch = CHORDS[bar];
      if (bar !== this.bar) { this.bar = bar; this.pads.forEach((o, j) => set(o.frequency, hz(ch[[0, 2, 4][j]] - 12), .5)); set(this.pad.gain, .09, 1.5); }
      const deg = this.deg[i], midi = ch[deg % 5] + 12 * Math.floor(deg / 5), beat = this.k % 4 === 0;
      if (a < .12 || i === 0) { this.note(this.next, ch[0] - 12, .95, 0, 3.4); this.note(this.next + .01, ch[0], .5, 0, 2.6); }
      else if (this.k % 2 === 0 || Math.abs(y) > .28) this.note(this.next + Math.random() * .008, midi, (.26 + .34 * Math.min(1, Math.abs(y) * 1.6) + (beat ? .14 : 0)) * (1 - high * .4) * (1.1 - deg * .045), y * 1.4, 1.5);
      this.k++; this.next += STEP;
    }
  }
  /** The orbit comes back to nothing. */
  arrive() { this.on = false; const t = this.ctx.currentTime + .25; [38, 50, 57, 62, 66, 69, 74, 78, 81].forEach((m, i) => this.note(t + i * .13, m, 1 - i * .05, (i - 4) * .12, 5)); this.pads.forEach((o, j) => o.frequency.setTargetAtTime(hz([50, 57, 66][j]), t, .3)); this.pad.gain.setTargetAtTime(.14, t, 1); }
  thud(t, f, v, len, type = 'lowpass') { const { ctx } = this, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / d.length * 7); s.buffer = b; fl.type = type; fl.frequency.value = f; fl.Q.value = 2; g.gain.value = v; s.connect(fl).connect(g); g.connect(this.dry); g.connect(this.wet); s.start(t); }
  carDoor() { const t = this.ctx.currentTime; this.thud(t, 240, .8, .16); this.thud(t + .9, 220, .6, .16); }
  frontDoor() { const t = this.ctx.currentTime; this.thud(t, 1900, .35, .05, 'bandpass'); this.thud(t + .09, 900, .3, .07, 'bandpass'); }
  /** All the way back in twelve seconds. */
  rush(len) {
    const { ctx } = this, t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    s.buffer = b; s.loop = true; f.type = 'bandpass'; f.Q.value = .8; f.frequency.setValueAtTime(140, t); f.frequency.exponentialRampToValueAtTime(1500, t + len * .55); f.frequency.exponentialRampToValueAtTime(260, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.13, t + len * .5); g.gain.linearRampToValueAtTime(0, t + len); s.connect(f).connect(g).connect(this.wet); s.start(t); s.stop(t + len);
    if (this.orbit) for (let i = 0, k = 0; k < len - 1; i++) { const q = this.n - 1 - (i % (this.n - 1)), y = this.orbit[2 * q + 1], ch = CHORDS[Math.floor(i / 24) % 8], deg = this.deg[q]; this.note(t + .5 + k, ch[deg % 5] + 12 * Math.floor(deg / 5) + 12, .13 + .1 * Math.abs(y), y * 1.4, .7); const e = k / len; k += .16 - .11 * Math.sin(Math.PI * e); }
    this.pad.gain.setTargetAtTime(0, t + len, 2);
  }
  mute(m) { this.master.gain.setTargetAtTime(m ? 0 : 1.25, this.ctx.currentTime, .08); }
}
