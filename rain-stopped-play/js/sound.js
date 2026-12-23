// All of it made here: the rain, the bell, a summer afternoon, and the applause that turns out to be the rain.
const DORIAN = [0, 2, 4, 7, 9], hz = n => 440 * 2 ** ((n - 69) / 12), rand = (a, b) => a + Math.random() * (b - a);

export class Sound {
  constructor() { this.ctx = null; this.on = true; this.last = 0; }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(), sr = c.sampleRate;
    this.out = c.createGain(); this.out.gain.value = this.on ? .8 : 0; const lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 6; this.out.connect(lim).connect(c.destination);
    this.wet = c.createConvolver(); this.wet.buffer = this.hall(sr, 3.6); const wg = c.createGain(); wg.gain.value = .55; this.wet.connect(wg).connect(this.out);
    this.bus = c.createGain(); this.bus.connect(this.out); this.bus.connect(this.wet);
    // rain: three seconds of hiss with drops in it, looped; its speed is the speed of time
    this.rain = c.createGain(); this.rain.gain.value = 0; this.rain.connect(this.out);
    this.rainSrc = this.loop(this.rainBuffer(sr, 5), this.rain); const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 55; hp.connect(this.rain); this.low = this.loop(this.brown(sr, 4), this.gain(.42, hp));
    // the applause is built from single claps, about nine thousand of them
    this.clap = c.createGain(); this.clap.gain.value = 0; this.clap.connect(this.out); this.clap.connect(this.gain(.25, this.wet)); this.clapSrc = this.loop(this.clapBuffer(sr, 6), this.clap);
    // what stopped time sounds like
    this.still = this.gain(0, this.out); this.still.connect(this.wet); [50, 57, 62, 66, 69, 74].forEach((n, i) => { for (const d of [-1.5, 1.7]) { const o = c.createOscillator(), g = this.gain(.018 / (1 + i * .25), this.still), l = c.createOscillator(), lg = this.gain(.010 / (1 + i * .25), g.gain); o.frequency.value = hz(n); o.detune.value = d * 3; l.frequency.value = rand(.05, .17); l.connect(lg); l.start(); o.connect(g); o.start(); } });
    // the afternoon inside
    this.day = this.gain(0, null); this.dayF = c.createBiquadFilter(); this.dayF.type = 'lowpass'; this.dayF.frequency.value = 900; this.day.connect(this.dayF).connect(this.out); this.loop(this.murmur(sr, 7), this.gain(.5, this.day));
    this.birds = setInterval(() => { if (this.dayOn && c.state === 'running') this.bird(); }, 620);
    this.setRain(1, 0);
  }
  gain(v, to) { const g = this.ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  loop(b, to) { const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(); return s; }
  make(sr, sec, ch, fn) { const b = this.ctx.createBuffer(ch, sr * sec | 0, sr); for (let k = 0; k < ch; k++) fn(b.getChannelData(k), k); return b; }
  hall(sr, sec) { return this.make(sr, sec, 2, d => { let l = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length, a = .85 * t; l = l * a + (Math.random() * 2 - 1) * (1 - a); d[i] = l * (1 - t) ** 3.2 * (i < 400 ? i / 400 : 1); } }); }
  wrap(d, i, v) { d[i % d.length] += v; }
  rainBuffer(sr, sec) { return this.make(sr, sec, 2, d => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; a += (w - a) * .55; b += (a - b) * .06; d[i] = (a - b) * .16; } for (let n = 0; n < sec * 420; n++) { const at = Math.random() * d.length | 0, f = rand(1400, 5200), v = rand(.02, .14) * Math.random(), L = rand(.004, .018) * sr; for (let i = 0; i < L; i++) this.wrap(d, at + i, Math.sin(i / sr * 6.283 * f * (1 + i / L * .5)) * v * (1 - i / L) ** 2); } }); }
  brown(sr, sec) { return this.make(sr, sec, 2, d => { let a = 0; for (let i = 0; i < d.length; i++) { a = a * .996 + (Math.random() * 2 - 1) * .06; d[i] = a; } const n = 2000; for (let i = 0; i < n; i++) { const k = i / n; d[i] = d[i] * k + d[d.length - n + i] * (1 - k); } }); }
  oneClap(d, sr, at, v) { const f = rand(900, 2300), q = rand(.93, .975), L = sr * .034 | 0, w = 6.283 * f / sr; let y1 = 0, y2 = 0; for (let i = 0; i < L; i++) { const x = (Math.random() * 2 - 1) * Math.exp(-i / (sr * .0045)) * (i < 60 ? 1 : .7), y = x + 2 * q * Math.cos(w) * y1 - q * q * y2; y2 = y1; y1 = y; this.wrap(d, at + i, y * v); } }
  clapBuffer(sr, sec) { return this.make(sr, sec, 2, d => { for (let p = 0; p < 150; p++) { const rate = rand(2.6, 4.8), v = .022 * rand(.25, 1) ** 1.5; let t = Math.random() / rate; while (t < sec) { this.oneClap(d, sr, t * sr | 0, v * rand(.7, 1)); t += (1 + rand(-.07, .07)) / rate; } } }); }
  murmur(sr, sec) { return this.make(sr, sec, 2, d => { let a = 0, b = 0, e = 0; for (let i = 0; i < d.length; i++) { a += (Math.random() * 2 - 1 - a) * .09; b += (a - b) * .012; if (i % 2200 === 0) e = rand(.3, 1); d[i] = (a - b) * .34 * (.5 + .5 * Math.sin(i / sr * 6.283 / 3.5)) * e; } const n = 3000; for (let i = 0; i < n; i++) { const k = i / n; d[i] = d[i] * k + d[d.length - n + i] * (1 - k); } }); }

  to(param, v, sec) { const t = this.ctx.currentTime; param.cancelScheduledValues(t); param.setTargetAtTime(v, t, Math.max(.001, sec / 3)); }
  /** ts is the speed of time outside, and the rain's playback speed with it. */
  setRain(level, sec, speed) { if (!this.ctx) return; this.to(this.rain.gain, level * .8, sec); if (speed !== undefined) for (const s of [this.rainSrc, this.low]) { s.playbackRate.cancelScheduledValues(this.ctx.currentTime); s.playbackRate.setValueAtTime(Math.max(.02, speed), this.ctx.currentTime); } }
  setStill(v, sec) { if (this.ctx) this.to(this.still.gain, v, sec); }
  setClap(v, sec) { if (this.ctx) this.to(this.clap.gain, v, sec); }
  /** 0 outside, 1 with your ear against the big drop. */
  setDay(v, sec) { if (!this.ctx) return; this.dayOn = v > .15; this.to(this.day.gain, v * 1.9, sec); this.to(this.dayF.frequency, 350 + 9000 * v * v, sec); }
  mute(on) { this.on = on; if (this.ctx) this.to(this.out.gain, on ? .8 : 0, .15); }

  tone(f, { at = 0, len = 1, v = .1, pan = 0, type = 'sine', bend = 1, to = this.bus, attack = .002 } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f * bend, t); o.frequency.exponentialRampToValueAtTime(f, t + .03);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(1e-4, t + len); p.pan.value = Math.max(-1, Math.min(1, pan)); o.connect(g).connect(p).connect(to); o.start(t); o.stop(t + len + .05);
  }
  noise({ at = 0, len = .2, v = .3, f = 1200, q = 1, type = 'bandpass', to = this.bus, end = f, pan = 0 } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at; this.white ||= this.make(c.sampleRate, 2, 1, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.white; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + len); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(1e-4, t + len); p.pan.value = pan; s.connect(b).connect(g).connect(p).connect(to); s.start(t, Math.random()); s.stop(t + len + .02);
  }

  /** A drop rings: small ones high, large ones low, all in one key. */
  drop(r, pan, v = 1) {
    if (!this.ctx) return; const t = this.ctx.currentTime; if (t - this.last < .028) return; this.last = t;
    const k = Math.max(0, Math.min(1, (r - .0015) / .0065)), i = Math.round((1 - Math.sqrt(k)) * 14), n = 62 + 12 * Math.floor(i / 5) + DORIAN[i % 5]; const f = hz(n);
    this.tone(f, { v: .055 * v, len: 1.5, pan, bend: .82 }); this.tone(f * 2.76, { v: .014 * v, len: .4, pan }); this.tone(f * 5.4, { v: .006 * v, len: .14, pan });
  }
  /** Another one joins the big drop. x runs 0 to 1 as it fills. */
  gulp(x, pan) {
    if (!this.ctx) return; const t = this.ctx.currentTime; if (t - this.last < .05) return; this.last = t;
    const i = Math.floor(x * 15 + rand(-1, 1.9)), n = 50 + 12 * Math.floor(Math.max(0, i) / 5) + DORIAN[((i % 5) + 5) % 5]; this.tone(hz(n), { v: .06, len: 1.1, pan, bend: .55, attack: .004 }); this.tone(hz(n + 12), { v: .018, len: .6, pan });
  }
  thunder(near = 1) { this.noise({ len: .16, v: 1.3 * near, f: 3800, end: 500, q: .4 }); this.noise({ at: .03, len: 3.4, v: 2.4 * near, f: 190, end: 38, q: .5, type: 'lowpass' }); this.noise({ at: .5, len: 4.5, v: .8 * near, f: 90, end: 30, q: .7, type: 'lowpass' }); }
  crack() { this.noise({ len: .035, v: 1.3, f: 2300, q: 1.4 }); this.noise({ len: .09, v: .9, f: 720, q: 2 }); this.tone(410, { len: .16, v: .28, type: 'triangle', bend: 1.5 }); this.tone(1130, { len: .07, v: .12 }); }
  thud() { this.noise({ len: .06, v: .25, f: 300, q: 1 }); }
  bails() { [0, .03, .075, .16, .3].forEach((t, i) => this.tone(1250 + 260 * (i % 3), { at: t, len: .07, v: .12 / (1 + i * .4), type: 'triangle' })); this.noise({ len: .05, v: .5, f: 1500, q: 2 }); }
  crowd(v, sec) { if (!this.ctx) return; const g = this.clap.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, .12); g.setTargetAtTime(0, t + sec, .7); }
  ohh() { [220, 262, 311].forEach((f, i) => this.tone(f * rand(.98, 1.02), { len: 1.3, v: .035, type: 'sawtooth', to: this.day, attack: .25, bend: 1.06 + i * .01 })); }
  pop() { this.noise({ len: .5, v: .8, f: 500, end: 3600, q: .7 }); this.tone(120, { len: .5, v: .5, bend: 2.4 }); for (let i = 0; i < 14; i++) this.tone(hz(74 + DORIAN[i % 5] + 12 * (i / 7 | 0)), { at: .05 + i * .022, len: .7, v: .03, pan: rand(-1, 1), bend: .7 }); }
  /** One step of the run up the sky. */
  step(i, pan) { const n = 57 + 12 * Math.floor(i / 5) + DORIAN[i % 5]; this.tone(hz(n), { v: .10, len: 1.7, pan, bend: .8 }); this.tone(hz(n + 7), { v: .035, len: 1.1, pan: -pan }); this.tone(hz(n + 24), { v: .02, len: .5, pan }); }
  whoosh(sec) { this.noise({ len: sec, v: .22, f: 300, end: 1500, q: .8 }); }
  /** English church bell, about three quarters of a ton. Hum, prime, tierce, quint, nominal. */
  bell() { const f = 293.66; [[.5, .34, 11], [1, .30, 8], [1.19, .26, 6.5], [1.5, .13, 5], [2, .30, 4.5], [2.51, .10, 3], [2.66, .11, 2.6], [3.01, .09, 2], [4.17, .06, 1.3], [5.43, .04, .8]].forEach(([m, v, l]) => { this.tone(f * m, { v: v * .62, len: l, attack: .001 }); this.tone(f * m * 1.0022, { v: v * .30, len: l * .9, attack: .001 }); }); this.noise({ len: .05, v: 1, f: 3000, q: 1 }); }
  splash() { this.noise({ len: 1.1, v: 1.1, f: 900, end: 250, q: .4 }); this.noise({ len: .3, v: .6, f: 3000, q: .5 }); this.tone(70, { len: .5, v: .6, bend: 2 }); }
  bird() { const n = 2 + (Math.random() * 5 | 0), f = rand(2400, 4300), pan = rand(-.8, .8), g = rand(.07, .13); if (Math.random() < .45) return; for (let i = 0; i < n; i++) this.tone(f * (i % 2 ? 1.18 : 1), { at: i * g, len: g * .8, v: .022, pan, bend: rand(.86, 1.2), to: this.day, attack: .008 }); }
}
