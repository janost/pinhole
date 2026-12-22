// The Bridal Chorus (Wagner, 1850). While the continents close, its first three lines are stretched
// over the whole fifty million years, one note every few million. At the wedding it is played at speed.
'use strict';

const NOTE = { G3: 55, A3: 57, B3: 59, C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, B4: 71, C5: 72, D5: 74, E5: 76, F5: 77, G5: 79 };
// [melody, beats, chord root, chord tones above it]
const CHORUS = [
  ['G4', 1, 36, [7, 12, 16]], ['C5', 0.75, 36, [7, 12, 16]], ['C5', 0.25, 36, [7, 12, 16]], ['C5', 2, 36, [7, 12, 19]],
  ['G4', 1, 43, [4, 7, 12]], ['D5', 0.75, 43, [4, 10, 14]], ['B4', 0.25, 43, [4, 10, 14]], ['C5', 2, 36, [7, 12, 16]],
  ['G4', 1, 36, [7, 12, 16]], ['C5', 1.5, 36, [10, 12, 16]], ['F5', 0.5, 41, [4, 7, 12]], ['F5', 1, 41, [4, 7, 12]],
  ['E5', 0.75, 36, [7, 12, 16]], ['D5', 0.25, 43, [4, 7, 12]], ['C5', 1.5, 45, [3, 7, 12]], ['B4', 0.5, 43, [4, 7, 14]], ['C5', 0.5, 38, [3, 7, 10]], ['D5', 2.5, 43, [4, 7, 10]],
];
const ENDING = [
  ['G4', 1, 36, [7, 12, 16]], ['C5', 0.75, 36, [7, 12, 16]], ['C5', 0.25, 36, [7, 12, 16]], ['C5', 2, 36, [7, 12, 19]],
  ['G4', 1, 43, [4, 7, 12]], ['D5', 0.75, 43, [4, 10, 14]], ['B4', 0.25, 43, [4, 10, 14]], ['C5', 4, 36, [7, 12, 16, 24]],
];
const PARTING = [['E5', 1, 45, [3, 7, 12]], ['D5', 1, 43, [4, 7, 12]], ['C5', 1, 41, [4, 7, 11]], ['G4', 1, 36, [7, 12, 16]], ['A4', 1, 41, [4, 7, 12]], ['B4', 1, 43, [4, 7, 10]], ['G4', 2, 36, [7, 12, 14]]];
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

const Sound = {
  ctx: null, on: true,

  start(ctx = new (window.AudioContext || window.webkitAudioContext)()) {
    this.ctx = ctx;
    const c = ctx, t = c.currentTime;
    this.out = c.createGain(); this.out.gain.value = this.on ? 0.9 : 0;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
    comp.connect(this.out); this.out.connect(c.destination);
    this.bus = c.createGain(); this.bus.connect(comp);
    // a big soft room
    const len = 5 * c.sampleRate, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) { const k = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.45 * k); d[i] = lp * Math.pow(1 - k, 2.6) * Math.min(1, i / 900); }
    }
    this.room = c.createConvolver(); this.room.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.55; this.room.connect(wet); wet.connect(comp);
    // everything held is slightly set, not solid: the wobble follows the jelly
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 3.1; this.wob = c.createGain(); this.wob.gain.value = 3; this.lfo.connect(this.wob); this.lfo.start(t);
    // brown noise for the ground and the knife
    const nb = c.createBuffer(1, 4 * c.sampleRate, c.sampleRate), nd = nb.getChannelData(0); let b = 0;
    for (let i = 0; i < nd.length; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; nd[i] = b * 3.2 * Math.min(1, i / 4000, (nd.length - i) / 4000); }
    this.noise = nb;
    const wb = c.createBuffer(1, 2 * c.sampleRate, c.sampleRate), wd = wb.getChannelData(0); for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1; this.white = wb;
    const loop = (buf, type, f, q) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.bus); s.start(t); return { fl, g }; };
    this.ground = loop(nb, 'lowpass', 85, 0.7);
    this.squish = loop(wb, 'bandpass', 420, 5); this.squish.g.connect(this.room);
    this.plop = c.createOscillator(); this.plop.type = 'sine'; this.plop.frequency.value = 70; this.plopG = c.createGain(); this.plopG.gain.value = 0; this.plop.connect(this.plopG); this.plopG.connect(this.bus); this.plop.start(t);
  },

  toggle() { this.on = !this.on; if (this.ctx) this.out.gain.setTargetAtTime(this.on ? 0.9 : 0, this.ctx.currentTime, 0.05); return this.on; },

  // A note of wet glass that swells and lets go.
  glass(m, t, dur, vol, pan = 0, attack = 1.1) {
    const c = this.ctx, g = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setTargetAtTime(vol * 0.6, t + attack, dur * 0.4); g.gain.setTargetAtTime(0, t + dur, 1.5);
    [[1, 1, 0], [1, 0.6, 4], [2.003, 0.22, -3], [3.01, 0.07, 2], [4.2, 0.02, 0]].forEach(([r, a, det]) => {
      const o = c.createOscillator(), a1 = c.createGain(); o.frequency.value = hz(m) * r; o.detune.value = det; this.wob.connect(o.detune); a1.gain.value = a;
      o.connect(a1); a1.connect(g); o.start(t); o.stop(t + dur + 9);
    });
    g.connect(p); p.connect(this.bus); p.connect(this.room);
  },
  pad(root, tones, t, dur, vol, attack = 1.8) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(700, t + dur * 0.6); f.frequency.linearRampToValueAtTime(300, t + dur + 3); f.Q.value = 0.8;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setTargetAtTime(0, t + dur, 1.6);
    [[0, 1, 'sine'], [0, 0.35, 'triangle'], ...tones.map(k => [k, 0.28, 'sawtooth'])].forEach(([k, a, type], i) => {
      const o = c.createOscillator(), a1 = c.createGain(); o.type = type; o.frequency.value = hz(root + k); o.detune.value = (i % 2 ? 5 : -5); this.wob.connect(o.detune); a1.gain.value = a; o.connect(a1); a1.connect(f); o.start(t); o.stop(t + dur + 10);
    });
    f.connect(g); g.connect(this.bus); g.connect(this.room);
  },
  bell(m, t, vol, pan = 0, len = 5) {
    const c = this.ctx, g = c.createGain(), p = c.createStereoPanner(); g.gain.value = vol; p.pan.value = pan;
    [[0.5, 0.5, 1.2], [1, 1, 1], [1.183, 0.7, 0.8], [1.506, 0.4, 0.7], [2, 0.9, 0.55], [2.51, 0.3, 0.3], [3.01, 0.35, 0.25], [4.17, 0.22, 0.16], [5.43, 0.12, 0.1]].forEach(([r, a, d]) => {
      const o = c.createOscillator(), e = c.createGain(); o.frequency.value = hz(m) * r; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a, t + 0.004); e.gain.exponentialRampToValueAtTime(1e-4, t + len * d + 0.2);
      o.connect(e); e.connect(g); o.start(t); o.stop(t + len * d + 0.3);
    });
    g.connect(p); p.connect(this.bus); p.connect(this.room);
  },

  // Plays entry i of a list as a very long note lasting `dur` seconds.
  slow(list, i, dur) {
    if (!this.ctx) return;
    const [n, , root, tones] = list[i], t = this.ctx.currentTime + 0.03;
    this.glass(NOTE[n], t, dur, 0.105, Math.sin(i * 1.9) * 0.45);
    this.glass(NOTE[n] - 12, t + 0.4, dur, 0.05, -Math.sin(i * 1.9) * 0.45);
    this.pad(root, tones, t, dur, 0.085);
  },

  hush() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.glass(NOTE.G5 + 12, t, 9, 0.016, -0.3, 4); this.glass(NOTE.D5 + 12, t + 2, 8, 0.014, 0.3, 4); this.pad(31, [12, 19], t, 9, 0.05, 4);
  },

  wedding() {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + 0.05, beat = 0.62;
    // one great open chord as the light comes back
    this.pad(36, [7, 12, 16, 19, 24], t0, 3.2, 0.16, 0.12);
    [72, 76, 79, 84].forEach((m, i) => this.glass(m, t0 + i * 0.05, 3, 0.06, i * 0.4 - 0.6, 0.1));
    const peal = [84, 83, 81, 79, 77, 76, 74, 72];
    const rounds = [[0, 1, 2, 3, 4, 5, 6, 7], [1, 0, 3, 2, 5, 4, 7, 6], [1, 3, 0, 5, 2, 7, 4, 6]];
    rounds.flat().forEach((k, i) => this.bell(peal[k], t0 + i * 0.17, 0.034, (k - 3.5) / 5, 3));
    let t = t0 + 4.4;
    for (const [n, b, root, tones] of [...CHORUS, ...ENDING]) {
      this.bell(NOTE[n], t, 0.10, 0.1, 4.5); this.bell(NOTE[n] + 12, t, 0.03, -0.2, 2.5); this.glass(NOTE[n] - 12, t, b * beat, 0.05, 0, 0.05);
      if (b >= 0.75) this.pad(root, tones, t, b * beat * 0.95, 0.10, 0.06);
      t += b * beat;
    }
    for (let i = 0; i < 24; i++) this.bell(peal[(i * 5 + (i >> 3)) % 8], t - 1.6 + i * 0.17, 0.022, ((i * 5) % 8 - 3.5) / 5, 3);
  },

  kiss() { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(1500, t + 0.09); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.05); g.gain.linearRampToValueAtTime(0, t + 0.1); o.connect(g); g.connect(this.bus); g.connect(this.room); o.start(t); o.stop(t + 0.2); },

  blade() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    [2637, 3951, 5274, 6271, 8372].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f * 0.985, t); o.frequency.linearRampToValueAtTime(f, t + 0.5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.010 / (1 + i * 0.5), t + 0.25); g.gain.exponentialRampToValueAtTime(1e-5, t + 3.5); o.connect(g); g.connect(this.bus); g.connect(this.room); o.start(t); o.stop(t + 3.6); });
  },

  // Called every frame with how fast things are moving.
  feel({ drift = 0, energy = 0, hand = 0, cut = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wob.gain.setTargetAtTime(3 + Math.min(energy * 260, 70), t, 0.1);
    this.ground.g.gain.setTargetAtTime(Math.min(Math.abs(drift) * 22, 0.42), t, 0.6);
    this.squish.g.gain.setTargetAtTime(Math.min(hand * 0.03 + cut * 0.35, 0.09), t, 0.05);
    this.squish.fl.frequency.setTargetAtTime(260 + hand * 500 + cut * 3000, t, 0.06);
    this.plopG.gain.setTargetAtTime(Math.min(hand * 0.16, 0.16), t, 0.06);
    this.plop.frequency.setTargetAtTime(62 + hand * 90, t, 0.05);
  },
};
