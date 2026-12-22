'use strict';
/*
 * One eight-bar dealership jingle, played for a trillion years. It starts at 132 bpm on a cheap keyboard
 * through a car park loudspeaker and slows down with the timeline while the orchestration changes around it.
 * It always ends on the dominant. It only resolves after the visitor lets go.
 */
const SCORE = {
  // beat, midi, length
  melody: [
    [0, 67, .5], [.5, 69, .5], [1, 67, .5], [1.5, 64, .5], [2, 72, 1.7],
    [4, 67, .5], [4.5, 69, .5], [5, 67, .5], [5.5, 64, .5], [6, 69, 1.7],
    [8, 69, .5], [8.5, 71, .5], [9, 72, .5], [9.5, 69, .5], [10, 74, 1], [11, 72, .9],
    [12, 71, .5], [12.5, 69, .5], [13, 67, .5], [13.5, 69, .5], [14, 71, 1.7],
    [16, 67, .5], [16.5, 69, .5], [17, 67, .5], [17.5, 64, .5], [18, 76, 1.7],
    [20, 74, .5], [20.5, 72, .5], [21, 69, .5], [21.5, 67, .5], [22, 72, 1.7],
    [24, 65, .5], [24.5, 69, .5], [25, 74, .5], [25.5, 72, .5], [26, 69, 1], [27, 72, .9],
    [28, 71, 1], [29, 74, 1], [30, 67, 1.9],
  ],
  chords: [[0, 48, 64, 67, 72], [4, 45, 64, 69, 72], [8, 41, 65, 69, 72], [12, 43, 62, 67, 71], [16, 40, 64, 67, 71], [20, 45, 64, 69, 72], [24, 38, 65, 69, 74], [28, 43, 62, 67, 71]],
  length: 32,
};

const MIX = {
  bpm: [[0, 132], [15, 132], [30, 112], [48, 92], [60, 72], [76, 62], [92, 52], [116, 50], [134, 62], [146, 56], [158, 46], [172, 52], [186, 50], [196, 42], [210, 32], [222, 25], [END, 21]],
  jingle: [[0, 1], [15, 1], [27, .3], [33, 0]],
  drums: [[0, 1], [16, 1], [25, .2], [29, 0]],
  bell: [[19, 0], [28, .8], [50, .8], [60, 1], [68, .5], [77, .12], [107, 0], [113, .9], [121, .8], [127, 0], [150, 0], [155, .55], [166, .3], [172, 0], [190.5, 0], [194, .7], [206, .3], [212, 0]],
  pad: [[22, 0], [31, .45], [56, .5], [74, .85], [88, .8], [110, .6], [130, .9], [146, .8], [160, 1], [172, .8], [188, .7], [191, .5], [196, 1], [209, .4], [215, 0]],
  choir: [[86, 0], [94, .55], [108, .3], [128, .2], [134, 1], [146, .7], [156, 1], [168, .8], [178, .6], [189, .6], [193, 1], [204, .8], [211, .3], [216, 0]],
  brass: [[125, 0], [132, 1], [146, .6], [151, 0], [169, 0], [175, 1.1], [187, 1.1], [189, 0]],
  sub: [[54, 0], [70, .55], [90, .5], [112, .2], [132, .7], [154, .7], [176, 1], [188, 1], [192, .4], [210, .2], [216, 0]],
  sine: [[205, 0], [211, .9], [END, .62]],
  wind: [[0, .05], [14, .10], [54, .55], [69, 1], [84, .55], [88, 0], [112, .22], [130, .55], [148, .3], [153, .08], [170, .3], [189.5, 1.2], [194, .35], [205, .04], [213, 0]],
  water: [[86.5, 0], [89.5, 1], [108, 1], [111.5, 0]],
  rumble: [[167, 0], [176, .8], [187, 1.3], [189.8, 1.5], [192, .3], [197, 0]],
  verb: [[0, .05], [20, .14], [40, .28], [60, .6], [100, .55], [116, .75], [134, .5], [156, .8], [178, .42], [196, .9], [END, .95]],
  cut: [[86, 18000], [88.6, 640], [108.6, 640], [111.4, 18000]],
  fan: [[0, .75], [14, .7], [34, .5], [90, .38], [130, .3], [160, .3], [180, .25], [205, .35], [218, .75], [END, .9]],
};
const mixAt = (name, s) => { const k = MIX[name]; if (s <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (s < k[i][0]) { const t = smooth(k[i - 1][0], k[i][0], s); return lerp(k[i - 1][1], k[i][1], t); } return k[k.length - 1][1]; };
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

class Band {
  constructor(ctx) {
    this.ctx = ctx;
    const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const f = (type, freq, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = freq; n.Q.value = q; if (to) n.connect(to); return n; };
    this.g = g; this.f = f;
    this.out = g(1, ctx.destination);
    this.meter = ctx.createAnalyser(); this.meter.fftSize = 2048;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -15; comp.ratio.value = 4; comp.attack.value = .006; comp.release.value = .22;
    const lim = ctx.createWaveShaper(), lc = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 2; lc[i] = Math.tanh(x * 1.05) * .94; } lim.curve = lc;
    comp.connect(g(.5, lim)); lim.connect(this.meter); this.meter.connect(this.out);
    this.master = g(.72, comp);
    this.cut = f('lowpass', 18000, .5, this.master);
    this.music = g(1, this.cut); this.fx = g(1, this.cut);

    const len = Math.floor(ctx.sampleRate * 5.5), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate; const n = (Math.random() * 2 - 1) * Math.exp(-t * 1.25) * Math.min(1, t * 40); const a = .55 - .45 * Math.min(1, t / 3); lp += (n - lp) * a; d[i] = lp; } }
    this.rev = ctx.createConvolver(); this.rev.buffer = ir; this.wet = g(.6, this.cut); this.rev.connect(this.wet);
    this.send = g(.1, this.rev); this.music.connect(this.send);
    this.fxSend = g(.12, this.rev); this.fx.connect(this.fxSend);

    // the loudspeaker on the pole
    const shape = ctx.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 2.2) / 1.1; } shape.curve = cv;
    const pk = f('peaking', 1500, 1.1, this.music); pk.gain.value = 6;
    const lo = f('lowpass', 3400, .7, pk), hi = f('highpass', 330, .7, lo); shape.connect(hi);
    this.pa = g(.44, shape); this.paClean = g(.23, this.music);
    this.bell = g(.5, this.music); this.pad = g(.5, this.music);
    this.brass = g(.5, this.music); this.sine = g(.5, this.music); this.low = g(.5, this.music);
    // two vowels' worth of resonances
    this.choir = g(1);
    const vow = g(.62, this.music); for (const [fr, q, a] of [[620, 5, 1], [1080, 7, .55], [2650, 9, .22]]) { const b = f('bandpass', fr, q, g(a, vow)); this.choir.connect(b); }
    this.choir.connect(f('lowpass', 420, .4, g(.35, vow)));

    // pitch of everything sags when the power goes
    this.bend = ctx.createConstantSource(); this.bend.offset.value = 0; this.bend.start();

    const nb = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noise = nb;
    const loop = (to, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * 2); return s; };
    // fan: rushing air plus an electric motor
    this.fan = g(0, this.fx);
    this.fanBP = f('bandpass', 420, .55, this.fan); loop(g(.55, this.fanBP));
    this.fanHi = f('highpass', 2400, .5, g(.05, this.fan)); loop(this.fanHi, .9);
    this.motor = ctx.createOscillator(); this.motor.type = 'sawtooth'; this.motor.frequency.value = 30; this.motor.connect(f('lowpass', 420, 1.2, g(.11, this.fan))); this.motor.start();
    this.motor2 = ctx.createOscillator(); this.motor2.type = 'triangle'; this.motor2.frequency.value = 60; this.motor2.connect(g(.05, this.fan)); this.motor2.start();
    // nylon
    this.flap = g(0, this.fx); this.flapBP = f('bandpass', 1300, .8, this.flap); loop(this.flapBP, 1.1); loop(f('bandpass', 260, .9, g(.8, this.flap)), .7);
    // weather
    this.wind = g(0, this.fx); this.windBP = f('bandpass', 380, 1.6, this.wind); loop(this.windBP, .5); this.windBP2 = f('bandpass', 900, 5, g(.5, this.wind)); loop(this.windBP2, .8);
    this.water = g(0, this.fx); loop(f('lowpass', 210, .8, this.water), .35);
    this.rumble = g(0, this.fx); loop(f('lowpass', 75, 1.1, g(3.2, this.rumble)), .3); loop(f('bandpass', 170, 1.2, g(.8, this.rumble)), .4);
    this.beatPos = 0; this.sched = -1e-6; this.lastTip = 0; this.bub = 0; this.whales = 0;
  }

  osc(type, freq, t, end, to, det = 0) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = det; this.bend.connect(o.detune); o.connect(to); o.start(t); o.stop(end); return o;
  }
  env(t, peak, a, d, to) { const n = this.ctx.createGain(); n.gain.setValueAtTime(0, t); n.gain.linearRampToValueAtTime(peak, t + a); n.gain.setTargetAtTime(0, t + a, d); n.connect(to); return n; }
  hold(t, peak, a, len, r, to) { const n = this.ctx.createGain(); n.gain.setValueAtTime(0, t); n.gain.linearRampToValueAtTime(peak, t + a); n.gain.setValueAtTime(peak, t + Math.max(a, len)); n.gain.setTargetAtTime(0, t + Math.max(a, len), r); n.connect(to); return n; }
  burst(t, len, type, freq, q, peak, to, rate = 1) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate; s.connect(this.f(type, freq, q, this.env(t, peak, .002, len / 4, to))); s.start(t, Math.random() * 2); s.stop(t + len * 1.6); }

  /* One scored event. sec is the length of a beat. */
  melodyNote(m, len, t, sec, s, w) {
    const f = hz(m), L = len * sec;
    if (w.jingle > .02) {
      const e = this.hold(t, .20 * w.jingle, .006, L * .8, .035, this.pa); this.osc('square', f, t, t + L + .4, e, 4); this.osc('sawtooth', f * 2, t, t + L + .4, this.g(.35, e), -5);
      const e2 = this.hold(t, .10 * w.jingle, .006, L * .8, .05, this.paClean); this.osc('square', f, t, t + L + .4, e2, -3);
    }
    if (w.bell > .02) {
      const e = this.env(t, .26 * w.bell, .003, Math.min(1.1, .35 + L * .5), this.bell), car = this.osc('sine', f * 2, t, t + 5, e), mod = this.ctx.createGain();
      mod.gain.setValueAtTime(f * 3.2, t); mod.gain.setTargetAtTime(0, t, .14); this.osc('sine', f * 7.02, t, t + 1.4, mod); mod.connect(car.frequency);
      this.osc('sine', f, t, t + 5, this.g(.35, e));
    }
    if (w.brass > .02) {
      const e = this.hold(t, .15 * w.brass, .05 + .05 * sec, L * .92, .14, this.brass), lp = this.f('lowpass', 300, .9, e);
      lp.frequency.setValueAtTime(260, t); lp.frequency.linearRampToValueAtTime(1900, t + .16 * sec + .08); lp.frequency.setTargetAtTime(900, t + .2 * sec + .1, .3);
      const low = s > 165 ? .25 : .5; for (const [k, d] of [[low, -7], [low, 8], [low * 2, 3]]) this.osc('sawtooth', f * k, t, t + L + 1.2, lp, d);
    }
    if (w.choir > .02 && len >= .9) { const e = this.hold(t, .14 * w.choir, .22 * sec, L * .95, .5, this.choir); for (const d of [-9, 6]) this.osc('sawtooth', f, t, t + L + 3, e, d); }
    if (w.sine > .02) { const e = this.hold(t, .30 * w.sine, .06, L * .55, .55, this.sine); this.osc('sine', f, t, t + L + 4, e); this.osc('sine', f * 2, t, t + L + 4, this.g(.10, e), 2); }
  }
  chord(c, t, sec, s, w) {
    const L = 4 * sec, up = c.slice(2);
    if (w.jingle > .02) for (let b = 0; b < 4; b++) {
      const e = this.env(t + b * sec, .30 * w.jingle, .004, .10, this.paClean); this.osc('triangle', hz(b % 2 ? c[1] + 7 : c[1]), t + b * sec, t + b * sec + .6, e);
      for (const m of up) this.osc('square', hz(m), t + (b + .5) * sec, t + (b + .5) * sec + .4, this.env(t + (b + .5) * sec, .045 * w.jingle, .004, .06, this.pa), 6);
    }
    if (w.pad > .02) { const lp = this.f('lowpass', 520 + 500 * w.pad, .6, this.hold(t, .085 * w.pad, Math.min(1.6, L * .35), L, 1.1, this.pad)); for (const m of [c[1] + 12, ...up]) for (const d of [-8, 7]) this.osc('sawtooth', hz(m), t, t + L + 5, lp, d); }
    if (w.choir > .02) { const e = this.hold(t, .085 * w.choir, Math.min(1.4, L * .3), L, .9, this.choir); for (const m of up) for (const d of [-11, 0, 12]) this.osc('sawtooth', hz(m), t, t + L + 4, e, d); }
    if (w.sub > .02) { const e = this.hold(t, .36 * w.sub, .12 * sec, L * .95, .5, this.low); this.osc('sine', hz(c[1] - (s > 165 ? 12 : 0)), t, t + L + 3, e); this.osc('triangle', hz(c[1]), t, t + L + 3, this.g(.22, e), 4); }
    if (w.brass > .02) { this.drum(t, .8 * w.brass, 62); this.drum(t + 3 * sec, .35 * w.brass, 62); if (s > 165) this.drum(t + 2 * sec, .7 * w.brass, 52); }
  }
  drum(t, v, f0) { const e = this.env(t, .55 * v, .004, .30, this.low), o = this.osc('sine', f0 * 1.8, t, t + 2, e); o.frequency.setTargetAtTime(f0, t, .04); this.burst(t, .12, 'lowpass', 600, .7, .22 * v, this.low); }
  kit(b, t, v) {
    if (b % 1 === 0) { if (b % 2 === 0) { const o = this.osc('sine', 150, t, t + .3, this.env(t, .55 * v, .002, .06, this.paClean)); o.frequency.setTargetAtTime(48, t, .025); } else this.burst(t, .16, 'bandpass', 1900, .7, .34 * v, this.paClean); }
    this.burst(t, .05, 'highpass', 7000, .7, (b % 1 ? .10 : .06) * v, this.paClean);
  }

  /* st: {s, run (0..1), dt, t}. Works against a live or an offline context. */
  update(st, d) {
    const { s, run, dt, t } = st, p = (n, v, k = .08) => n.setTargetAtTime(v, t, k), M = n => mixAt(n, s);
    const bps = M('bpm') / 60 * (.12 + .88 * run);
    const w = {}; for (const k of ['jingle', 'drums', 'bell', 'pad', 'choir', 'brass', 'sub', 'sine']) w[k] = M(k);
    if (run > .02) {
      this.beatPos += dt * bps;
      const ahead = this.beatPos + .09 * bps, sec = 60 / M('bpm'), minor = s > 167.5 && s < 189.5;
      const at = b => t + Math.max(0, (b - this.beatPos) / bps) + .01, dim = m => minor && [4, 9, 11].includes(m % 12) ? m - 1 : m;
      const from = this.sched;
      for (let L = Math.floor(Math.max(0, from) / 32); L <= Math.floor(ahead / 32); L++) {
        for (const [b, m, len] of SCORE.melody) { const x = L * 32 + b; if (x > from && x <= ahead) this.melodyNote(dim(m), len, at(x), sec, s, w); }
        for (const c of SCORE.chords) { const x = L * 32 + c[0]; if (x > from && x <= ahead) this.chord(c.map((m, i) => i ? dim(m) : m), at(x), sec, s, w); }
        if (w.drums > .02) for (let b = 0; b < 32; b += .5) { const x = L * 32 + b; if (x > from && x <= ahead) this.kit(b, at(x), w.drums); }
      }
      this.sched = Math.max(from, ahead);
    }
    p(this.bend.offset, -2600 * Math.pow(1 - run, 1.4), .05);
    p(this.music.gain, Math.min(1, run * 1.6), .06);
    p(this.send.gain, M('verb') * .9); p(this.cut.frequency, M('cut'), .1);

    const fan = M('fan') * (.05 + .95 * run) * (run > .01 ? 1 : 0);
    p(this.fan.gain, fan * .20, .12); p(this.motor.frequency, 24 + 94 * run, .18); p(this.motor2.frequency, 48 + 188 * run, .18); p(this.fanBP.frequency, 180 + 420 * run, .15);
    const tip = d ? d.motion : 0, snap = Math.max(0, tip - 1.1);
    p(this.flap.gain, Math.min(.34, (snap * .050 + Math.max(0, tip - this.lastTip) * .30) * (s > 86 && s < 111 ? .4 : 1) * (s > 150 ? .6 : 1)), .02); this.lastTip = tip;
    p(this.flapBP.frequency, 700 + Math.min(1500, tip * 330), .03);
    const gust = .6 + .4 * Math.sin(t * .43) * Math.sin(t * .19 + 1);
    p(this.wind.gain, M('wind') * gust * .30, .3); p(this.windBP.frequency, 260 + 260 * gust, .4); p(this.windBP2.frequency, 600 + 700 * gust, .4);
    p(this.water.gain, M('water') * .5, .3); p(this.rumble.gain, M('rumble') * (.6 + .4 * run) * .24, .3);

    if (M('water') > .3 && t > this.bub) { this.bub = t + .1 + Math.random() * .7; const f = 300 + Math.random() * 700, o = this.osc('sine', f, t, t + .2, this.env(t, .035, .008, .03, this.fx)); o.frequency.linearRampToValueAtTime(f * 1.9, t + .09); }
    for (const [i, at] of [[0, 96.5], [1, 100.5], [2, 104]].entries()) if (s > at[1] && this.whales === i && s < 110 && run > .5) {
      this.whales++; const f0 = [196, 147, 220][i], e = this.hold(t, .16, .7, 2.0, .5, this.fx), lp = this.f('lowpass', 900, 2, e); e.connect(this.rev);
      const o = this.osc('sawtooth', f0, t, t + 4.6, lp); o.frequency.linearRampToValueAtTime(f0 * 1.52, t + 1.1); o.frequency.linearRampToValueAtTime(f0 * .88, t + 3.0);
      const o2 = this.osc('sine', f0 * 2, t, t + 4.6, this.g(.6, e)); o2.frequency.linearRampToValueAtTime(f0 * 3.04, t + 1.1); o2.frequency.linearRampToValueAtTime(f0 * 1.76, t + 3.0);
    }
    if (s < 90) this.whales = 0;
    if (s > 189.1 && s < 190.2 && !this.blown && run > .5) { this.blown = true; this.boom(t, 1); }
    if (s < 180) this.blown = false;
  }

  boom(t, v) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = .6;
    const e = this.ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.9 * v, t + .03); e.gain.setTargetAtTime(0, t + .25, .9); e.connect(this.fx); e.connect(this.rev);
    const lp = this.f('lowpass', 5200, .5, e); lp.frequency.setValueAtTime(5200, t); lp.frequency.setTargetAtTime(110, t + .05, .45); s.connect(lp); s.start(t); s.stop(t + 6);
    const o = this.ctx.createOscillator(), oe = this.env(t, .9 * v, .01, 1.0, this.fx); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(26, t + 1.6); o.connect(oe); o.start(t); o.stop(t + 6);
  }
  clunk(t, v = 1) { this.burst(t, .05, 'bandpass', 1500, 1.2, .5 * v, this.fx); const o = this.ctx.createOscillator(); o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(70, t + .06); o.connect(this.env(t, .35 * v, .001, .03, this.fx)); o.start(t); o.stop(t + .3); }
  thud(t) { this.burst(t, .10, 'lowpass', 900, .7, .7, this.fx); const o = this.ctx.createOscillator(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(46, t + .09); o.connect(this.env(t, .8, .001, .06, this.fx)); o.start(t); o.stop(t + .5); }
  ratchet(t, n) { for (let i = 0; i < n; i++) this.clunk(t + i * .085 + .3 * Math.pow(i / n, 3), .25 + .5 * i / n); }
  reopen(t) {
    this.boom(t, .9); this.beatPos = 0; this.sched = 31.999; this.beatPos = 31.0;           // the bang lands, then bar one
    for (const m of [36, 48, 55, 60, 64, 67, 72, 76]) { const e = this.env(t + .02, .10, .01, 1.5, this.music); this.osc('sawtooth', hz(m), t + .02, t + 7, this.f('lowpass', 2600, .5, e), m % 5 - 2); e.connect(this.rev); }
  }
}

const Sound = (() => {
  let ctx = null, band = null, phase = 0, seen = '', rolled = false;
  const api = {
    muted: false,
    start() {
      if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = new C(); band = new Band(ctx); band.beatPos = phase; band.sched = phase; band.out.gain.value = api.muted ? 0 : 1; }
      if (ctx.state === 'suspended') ctx.resume();
    },
    mute(m) { api.muted = m; if (band) band.out.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, .03); },
    get band() { return band; },
    update(S, d, dt) {
      const run = S.mode === 'reopen' ? Math.max(S.power, S.endT > 7.7 ? 1 : 0) : S.power;
      phase = band ? band.beatPos : phase + dt * mixAt('bpm', S.s) / 60 * run;
      if (!band || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      if (S.mode !== seen) { if (S.mode === 'reopen') band.reopen(t); if (S.mode === 'ending') rolled = false; seen = S.mode; }
      if (S.mode === 'ending' && !rolled && S.endT > 5.2) { rolled = true; band.ratchet(t, 13); }
      band.update({ s: S.s, run, dt, t }, d);
    },
    /* 0..1 on the beat; the fan breathes with it */
    beat() { const f = phase % 1; return Math.pow(Math.max(0, 1 - f * 1.6), 2); },
    switch(on) { if (band) band.clunk(ctx.currentTime, on ? .6 : .4); },
    thud() { if (band) band.thud(ctx.currentTime); },
    /* Bounce part of the timeline without playing it. */
    async bounce(from, secs, rate = 24000) {
      const off = new OfflineAudioContext(2, secs * rate, rate), b = new Band(off), dt = 1 / 60; b.beatPos = 0;
      for (let i = 0; i < secs * 60; i++) b.update({ s: from + i * dt, run: 1, dt, t: i * dt }, { motion: 1 + Math.sin(i * .05) * .8 });
      return off.startRendering();
    },
  };
  return api;
})();
