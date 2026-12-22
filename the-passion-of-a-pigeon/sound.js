// The picture is silent. This is only for the part that is not a picture: a chorale for pigeons, over a lament bass.
'use strict';

const hz = m => 440 * Math.pow(2, (m - 69) / 12);

class Sound {
  constructor(ctx) {
    const c = this.c = ctx, R = this.R = rng(4);
    this.level = 0.44;
    this.master = c.createGain(); this.master.gain.value = this.level;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3.2; comp.attack.value = 0.02; comp.release.value = 0.35;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
    this.master.connect(comp); comp.connect(lim); lim.connect(c.destination);
    this.dry = c.createGain(); this.dry.gain.value = 0.55; this.dry.connect(this.master);
    // A very large, dark room.
    const len = Math.floor(c.sampleRate * 5.5), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / c.sampleRate, k = mix(0.55, 0.06, Math.min(1, t / 3.2)); lp += ((R() * 2 - 1) - lp) * k; d[i] = lp * Math.pow(1 - i / len, 2.2) * Math.exp(-t * 0.75) * Math.min(1, t * 60); } }
    this.room = c.createConvolver(); this.room.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.95; this.room.connect(wet); wet.connect(this.master);
    // The company chord sounds outside, after everything else has been cut off, so it has its own way out.
    this.outer = c.createGain(); this.outer.gain.value = this.level; this.outer.connect(comp);
    const hall = c.createConvolver(); hall.buffer = ir; hall.connect(this.outer); this.hall = hall;
    const n = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), nd = n.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = R() * 2 - 1;
    this.noise = n;
    this.bed();
    this.i = 0;
  }

  // Continuous layers whose levels the film rides: wind, the drone under the held gaze, and the company chord.
  bed() {
    const c = this.c, layer = (...out) => { const g = c.createGain(); g.gain.value = 0; out.forEach(o => g.connect(o)); return g; };
    this.wind = layer(this.dry, this.room); this.drone = layer(this.dry, this.room); this.company = layer(this.outer, this.hall);
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.8;
    const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.11; lg.gain.value = 230; l.connect(lg); lg.connect(f.frequency);
    s.connect(f); f.connect(this.wind); s.start(); l.start();
    const osc = (type, fr, g, to) => { const o = c.createOscillator(), k = c.createGain(); o.type = type; o.frequency.value = fr; k.gain.value = g; o.connect(k); k.connect(to); o.start(); return o; };
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180; lp.connect(this.drone); this.droneLP = lp;
    osc('sawtooth', hz(26) * 1.003, 0.16, lp); osc('sawtooth', hz(26) * 0.997, 0.16, lp); osc('sine', hz(38), 0.4, lp); osc('sine', hz(26), 0.55, lp); osc('sine', hz(45) * 1.002, 0.2, lp);
    for (const [m, g] of [[50, 0.3], [57, 0.24], [62, 0.2], [64, 0.13], [66, 0.17], [69, 0.12]]) {
      const v = c.createGain(); v.gain.value = 1; const lf = c.createOscillator(), la = c.createGain(); lf.frequency.value = 0.09 + this.R() * 0.12; la.gain.value = 0.45; lf.connect(la); la.connect(v.gain); lf.start(); v.connect(this.company);
      osc('sine', hz(m) * (1 + (this.R() - 0.5) * 0.004), g * 0.5, v); osc('triangle', hz(m) * (1 + (this.R() - 0.5) * 0.006), g * 0.12, v);
    }
  }

  ride(g, v, tau = 0.12) { g.gain.setTargetAtTime(v, this.c.currentTime, tau); }

  // Harmonics of a pigeon's crop: nearly a sine, a little reed when it is brighter.
  throat(bright) {
    const k = Math.round(bright * 5); this.waves = this.waves || {};
    return this.waves[k] || (this.waves[k] = this.c.createPeriodicWave(new Float32Array(6), new Float32Array([0, 1, 0.2 * bright, 0.08 * bright, 0.03 * bright, 0.012 * bright]), { disableNormalization: true }));
  }

  /** One pigeon holding a note. trill is the throat's rattle, 0..1. */
  coo(t, m, dur, gain, { pan = 0, trill = 0.3, att = 0.35, rel = 0.9, bright = 1, bend = 0.94, rate = 19, breath = true } = {}) {
    const c = this.c, f = hz(m), R = this.R, det = 1 + (R() - 0.5) * 0.007, end = t + dur + rel;
    const env = c.createGain(), am = c.createGain(), lp = c.createBiquadFilter(), pn = c.createStereoPanner();
    lp.type = 'lowpass'; lp.frequency.value = Math.min(6000, f * (2.2 + bright * 1.8)); pn.pan.value = pan;
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(gain, t + att); env.gain.setValueAtTime(gain, t + Math.max(att, dur * 0.7)); env.gain.exponentialRampToValueAtTime(0.0001, end);
    am.gain.value = 1 - trill * 0.42;
    const lfo = c.createOscillator(), ld = c.createGain(); lfo.frequency.value = rate + R() * 4; ld.gain.value = 0; lfo.connect(ld); ld.connect(am.gain);
    ld.gain.setValueAtTime(0, t); ld.gain.linearRampToValueAtTime(trill * 0.42, t + Math.min(dur * 0.4, 0.6)); ld.gain.linearRampToValueAtTime(trill * 0.12, end);
    const o = c.createOscillator(), F = f * det; o.setPeriodicWave(this.throat(bright));
    o.frequency.setValueAtTime(F * bend, t); o.frequency.exponentialRampToValueAtTime(F, t + Math.min(0.28, dur * 0.4)); o.frequency.setValueAtTime(F, t + dur * 0.75); o.frequency.exponentialRampToValueAtTime(F * 0.985, end);
    o.connect(am); o.start(t); o.stop(end + 0.05);
    if (breath) { const s = c.createBufferSource(), bp = c.createBiquadFilter(), sg = c.createGain(); s.buffer = this.noise; s.loop = true; bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 2.5; sg.gain.value = 0.07 * bright; s.connect(bp); bp.connect(sg); sg.connect(am); s.start(t, R() * 2); s.stop(end + 0.05); }
    lfo.start(t); lfo.stop(end + 0.05);
    am.connect(lp); lp.connect(env); env.connect(pn); pn.connect(this.dry); pn.connect(this.room);
  }

  bass(t, m, dur, gain) {
    const c = this.c, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.5); g.gain.setValueAtTime(gain, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.4);
    for (const [k, type, a] of [[1, 'sine', 0.42], [1.003, 'triangle', 0.24], [2, 'sine', 0.30], [0.5, 'sine', 0.12]]) { const o = c.createOscillator(), og = c.createGain(); o.type = type; o.frequency.value = hz(m) * k; og.gain.value = a; o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 1.5); }
    lp.connect(g); g.connect(this.dry); g.connect(this.room);
  }

  glint(t, m, gain, pan) {
    const c = this.c, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); o.frequency.value = hz(m); p.pan.value = pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g); g.connect(p); p.connect(this.room); o.start(t); o.stop(t + 1.7);
  }

  thump(t, gain, m = 28) {
    const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(hz(m) * 1.9, t); o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.11);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75); o.connect(g); g.connect(this.master); g.connect(this.room); o.start(t); o.stop(t + 0.8);
  }

  gust(t, dur, gain, f0, f1) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.1;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.dry); g.connect(this.room); s.start(t); s.stop(t + dur + 0.05);
  }

  // Everything that sounds inside, as [time, function(absolute time)], built once.
  score() {
    if (this.events) return this.events;
    const E = [], R = this.R, at = (t, fn) => E.push([t, fn]);
    const choir = (t, dur, notes, g, bright = 1) => notes.forEach((m, i) => {
      const pan = (i / Math.max(1, notes.length - 1) - 0.5) * 1.3;
      for (let v = 0; v < 2; v++) { const dt = R() * 0.22; at(t + dt, T => this.coo(T, m, dur - 0.2, 1.25 * g / Math.sqrt(notes.length) * (m > 72 ? 0.62 : 1), { pan: clamp(pan + (v - 0.5) * 0.5, -1, 1), trill: 0.12 + 0.3 * R(), att: 0.7 + R() * 0.4, rel: 1.5, bright, breath: false })); }
    });
    const T = INSIDE;
    // Falling through the eye.
    at(0, t => this.gust(t, T.land, 0.34, 120, 1500)); at(0, t => this.bass(t, 26, T.land - 0.6, 0.5));
    for (let i = 0; i < 7; i++) at(0.5 + i * 0.86, t => { this.thump(t, 0.5); this.glint(t, 86 - i * 2, 0.05, (i % 2) - 0.5); });
    [[1.2, 69], [2.5, 65], [3.7, 74], [4.9, 62]].forEach(([t, m], i) => at(t, a => this.coo(a, m, 0.6, 0.09, { pan: i % 2 ? 0.7 : -0.7, trill: 0.8 })));
    // The country of feathers: a lament, four steps down from D to A, twice.
    const s = (T.fold - T.land) / 8;
    [[38, [57, 62, 65, 69]], [36, [55, 60, 64, 69]], [34, [58, 62, 65, 70]], [33, [57, 61, 64, 69]], [38, [57, 62, 65, 69, 74]], [36, [57, 60, 65, 69, 72]], [34, [58, 62, 65, 69, 74]], [33, [57, 61, 64, 69, 73]]]
      .forEach(([b, ch], i) => { const t = T.land + i * s; choir(t, s, ch, 0.20 + i * 0.012); at(t, a => this.bass(a, b, s, 0.34)); });
    [[0, 74, 1.5], [1.7, 72, 0.7], [2.6, 70, 1.3], [4.1, 69, 0.8], [5.1, 65, 1.0], [6.3, 67, 0.7], [7.2, 69, 2.2], [9.0, 74, 1.0]].forEach(([d, m, l]) => at(T.land + s * 4 + d, a => this.coo(a, m, l, 0.17, { pan: 0.12, trill: 0.55, att: 0.12, rel: 0.7, bright: 1.4 })));
    // The land closes.
    const q = (T.whole - T.fold) / 4;
    [[31, [55, 58, 62, 67, 70]], [34, [58, 62, 65, 70, 74]], [36, [60, 64, 67, 72, 76]], [33, [57, 61, 64, 67, 73, 76]]].forEach(([b, ch], i) => { choir(T.fold + i * q, q, ch, 0.25 + i * 0.055, 1.1 + i * 0.2); at(T.fold + i * q, a => this.bass(a, b, q, 0.4 + i * 0.05)); });
    at(T.whole - 5, t => this.gust(t, 5.2, 0.5, 200, 3600));
    for (let k = 0, t = T.whole - 4.5; t < T.whole - 0.1; k++) { const u = t; at(u, a => this.thump(a, 0.22 + 0.05 * k)); t += mix(0.72, 0.2, (t - T.whole + 4.5) / 4.5); }
    // Whole.
    const w = (T.hush - T.whole) / 5;
    at(T.whole, a => { this.thump(a, 1.0, 26); this.bass(a, 26, w * 1.4, 0.5); });
    [[38, [50, 57, 62, 66, 69, 74, 78]], [38, [55, 59, 62, 67, 71, 74, 79]], [35, [54, 59, 62, 66, 69, 74, 78]], [31, [55, 59, 62, 66, 71, 74, 78]], [28, [52, 59, 62, 66, 67, 71, 74]]].forEach(([b, ch], i) => { choir(T.whole + i * w, w, ch, 0.42 - i * 0.045, 1.5 - i * 0.15); at(T.whole + i * w, a => this.bass(a, b, w, 0.44 - i * 0.04)); });
    for (let i = 0; i < 46; i++) at(T.whole + 0.4 + i * (T.hush - T.whole) / 46 + R() * 0.2, a => this.glint(a, [74, 78, 81, 83, 86, 88, 90, 93][Math.floor(R() * 8)], 0.022 + 0.02 * R(), R() * 2 - 1));
    // She wakes, and says what pigeons say.
    at(T.wake, a => { this.glint(a, 81, 0.06, 0.2); this.glint(a + 0.5, 86, 0.05, -0.2); });
    const say = (d, m, l, g, tr) => at(T.coo + d, a => { this.coo(a, m, l, g, { trill: tr, att: 0.09, rel: 0.5, bright: 1.7, bend: 0.86, rate: 15 }); this.coo(a, m - 12, l, g * 0.9, { trill: tr, att: 0.1, rel: 0.6, bright: 2, bend: 0.86, rate: 15 }); this.coo(a, m - 24, l, g * 0.6, { trill: tr * 0.6, att: 0.1, rel: 0.7, bright: 2.4, bend: 0.88, rate: 15 }); });
    say(0, 57, 0.34, 0.5, 0.2); say(0.52, 62, 1.15, 0.66, 0.95); say(1.9, 59, 0.3, 0.42, 0.2); say(2.28, 57, 0.95, 0.5, 0.7);
    at(T.coo, a => this.thump(a, 1, 26));
    choir(T.coo + 1.1, T.dark - T.coo - 1.6, [50, 57, 62, 64, 66, 69, 74, 76, 81], 0.42, 1.4); at(T.coo + 1.1, a => this.bass(a, 38, T.dark - T.coo - 1.6, 0.4));
    for (let t = T.dark + 0.5; t < T.end - 0.9; t += 1.15) { at(t, a => this.thump(a, 0.7)); at(t + 0.26, a => this.thump(a, 0.42)); }
    return this.events = E.sort((a, b) => a[0] - b[0]);
  }

  // Called every frame with the inside clock; hands the next stretch of the score to the audio thread.
  follow(t) {
    const E = this.score();
    while (this.i < E.length && E[this.i][0] < t + 0.35) { const [w, fn] = E[this.i++]; if (w > t - 0.4) fn(this.c.currentTime + Math.max(0, w - t)); }
  }
  rewind(t = 0) { const E = this.score(); this.i = 0; while (this.i < E.length && E[this.i][0] < t) this.i++; }

  answer(x) { const m = [62, 66, 69, 71, 74, 76, 78][Math.floor(this.R() * 7)]; this.coo(this.c.currentTime, m, 0.28, 0.14, { pan: x, trill: 0.2, att: 0.05, rel: 0.25, bright: 1.5 }); this.coo(this.c.currentTime + 0.32, m - 2, 0.6, 0.16, { pan: x, trill: 0.9, att: 0.06, rel: 0.5, bright: 1.5 }); }

  hush(tau = 0.02) { for (const g of [this.wind, this.drone]) this.ride(g, 0, tau); this.master.gain.setTargetAtTime(0, this.c.currentTime, tau); }
  wake() { this.master.gain.setTargetAtTime(this.level, this.c.currentTime, 0.05); }
}
