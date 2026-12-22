'use strict';
/* Four hundred car radios on the same lounge station, heard through jelly.
   Everything inside the mold runs through one delay line whose length follows the wobble,
   so when the dessert shakes, the whole evening goes out of tune with it. */

class Sound {
  constructor() { this.on = true; this.ctx = null; }

  start() {
    if (this.ctx) { this.ctx.resume(); this.level(true); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC(), t = c.currentTime;
    this.out = c.createGain(); this.out.gain.value = 0; this.out.gain.linearRampToValueAtTime(this.on ? 1.25 : 0, t + 2.5);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3.5; comp.attack.value = 0.01; comp.release.value = 0.25;
    this.out.connect(comp); comp.connect(c.destination);

    // the jelly: wobble delay, then a lowpass
    this.jelly = c.createGain();
    this.bend = c.createDelay(0.3); this.bend.delayTime.value = 0.05;
    this.muffle = c.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 2400; this.muffle.Q.value = 0.8;
    this.jelly.connect(this.bend); this.bend.connect(this.muffle); this.muffle.connect(this.out);
    // a little room
    const len = c.sampleRate * 1.9, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.22; this.verb.connect(wet); wet.connect(this.out); this.muffle.connect(this.verb);

    // radio speaker
    this.radio = c.createGain(); this.radio.gain.value = 0.5;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 190;
    const trem = c.createGain(), lfo = c.createOscillator(), depth = c.createGain(); trem.gain.value = 0.86; depth.gain.value = 0.14; lfo.frequency.value = 4.6; lfo.connect(depth); depth.connect(trem.gain); lfo.start();
    this.radio.connect(hp); hp.connect(trem); trem.connect(this.jelly);

    // tyres
    const nb = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), nd = nb.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; nd[i] = (b0 + b1 + b2 + w * 0.05) * 0.6; }
    this.noise = nb;
    const loop = (f, q, g, type = 'bandpass') => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.loopStart = Math.random(); const bq = c.createBiquadFilter(); bq.type = type; bq.frequency.value = f; bq.Q.value = q; const gn = c.createGain(); gn.gain.value = g; s.connect(bq); bq.connect(gn); s.start(); return { bq, gn }; };
    this.tyres = loop(420, 0.5, 0); this.tyres.gn.connect(this.jelly);
    this.engines = loop(95, 1.2, 0); this.engines.gn.connect(this.jelly);
    // the kitchen, outside the jelly
    const fridge = c.createGain(); fridge.gain.value = 0.012; for (const [f, g] of [[58.27, 1], [116.54, 0.5], [233.1, 0.12]]) { const o = c.createOscillator(), og = c.createGain(); o.frequency.value = f; og.gain.value = g; o.connect(og); og.connect(fridge); o.start(); } fridge.connect(this.out);
    this.crickets = c.createGain(); this.crickets.gain.value = 0; this.crickets.connect(this.out); this.crickets.connect(this.verb);

    this.beat = 0; this.nextBeat = t + 0.4; this.nextTick = t + 1; this.nextChirp = t + 2;
    this.last = 0;
  }

  /* The recipe page is the next room: same music, further away. */
  level(near) { this.near = near; if (this.ctx) this.out.gain.setTargetAtTime(this.on ? (near ? 1.25 : 0.3) : 0, this.ctx.currentTime, 0.35); }
  toggle(on) { this.on = on; if (this.ctx) this.ctx.resume(); this.level(this.near !== false); }

  /* ---- instruments ---- */
  vibes(f, t, v) {
    const c = this.ctx, g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(v * 0.25, t + 0.7); g.gain.exponentialRampToValueAtTime(0.0004, t + 2.8); g.connect(this.radio);
    for (const [m, a, d] of [[1, 1, 2.8], [3.98, 0.16, 0.5], [9.8, 0.04, 0.12]]) { const o = c.createOscillator(), og = c.createGain(); o.frequency.value = f * m; og.gain.setValueAtTime(a, t); og.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(og); og.connect(g); o.start(t); o.stop(t + d + 0.05); }
  }
  organ(f, t, dur, v) {
    const c = this.ctx, g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.18); g.gain.setValueAtTime(v, t + dur - 0.2); g.gain.linearRampToValueAtTime(0, t + dur + 0.25); g.connect(this.radio);
    for (const [m, a] of [[1, 1], [2, 0.42], [3, 0.2], [4, 0.1]]) { const o = c.createOscillator(), og = c.createGain(); o.frequency.value = f * m * (1 + (Math.random() - 0.5) * 0.003); og.gain.value = a; o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.3); }
  }
  bass(f, t, v) {
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain(); o.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2; g2.gain.value = 0.3;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.85); o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.jelly); o.start(t); o2.start(t); o.stop(t + 0.9); o2.stop(t + 0.9);
  }
  brush(t, v, f = 5200, d = 0.09) {
    const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 0.7; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d); s.connect(b); b.connect(g); g.connect(this.radio); s.start(t, Math.random() * 3, d + 0.02);
  }
  music(t, beatLen, night) {
    // ii-V slides that keep missing the exit back to the tonic
    const CH = [[53, [57, 60, 64, 67]], [50, [57, 60, 64, 65]], [55, [58, 62, 65, 69]], [48, [58, 62, 64, 69]], [57, [55, 60, 64, 67]], [50, [54, 60, 63, 69]], [55, [58, 62, 65, 70]], [51, [55, 61, 65, 67]]];
    const hz = m => 440 * Math.pow(2, (m - 69) / 12), b = this.beat++, bar = Math.floor(b / 8), k = b % 8, [root, notes] = CH[bar % 8], R = Math.random, soft = 1 - night * 0.35;
    if (k === 0) { for (const n of notes) this.organ(hz(n), t, beatLen * 7.6, 0.020 * soft); this.bass(hz(root - 12), t, 0.20 * soft); }
    if (k === 3 || k === 6) this.bass(hz(root - 12 + (k === 3 ? 7 : R() < 0.5 ? 12 : 5)), t, 0.13 * soft);
    if (night < 0.8) { if (k % 2 === 0) this.brush(t, 0.05); if (k === 2 || k === 6) this.brush(t, 0.07, 1900, 0.16); if (k === 5) this.brush(t, 0.03); }
    const dens = mix(0.52, 0.26, night);
    if (R() < (k % 2 ? dens * 0.65 : dens)) {
      const pool = [...notes.map(n => n + 12), notes[1] + 24, notes[3] + 12 + (R() < 0.3 ? 2 : 0)];
      let best = pool[0], bd = 99; const want = (this.last || 76) + (R() - 0.5) * 9; for (const n of pool) { const d = Math.abs(n - want) + (n === this.last ? 3 : 0) + R() * 1.5; if (d < bd) { bd = d; best = n; } }
      this.last = best; this.vibes(hz(best), t + R() * 0.012, (0.10 + R() * 0.07) * soft); if (R() < 0.16) this.vibes(hz(best) * 0.7492, t + 0.02, 0.06 * soft);
    }
  }

  /* ---- events ---- */
  horn(pan = 0, far = 1) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + Math.random() * 0.25, f = [311, 330, 349, 370, 392][Math.floor(Math.random() * 5)] * (0.98 + Math.random() * 0.04), g = c.createGain(), b = c.createBiquadFilter(), p = c.createStereoPanner(); b.type = 'bandpass'; b.frequency.value = 900; b.Q.value = 0.8; p.pan.value = clamp(pan, -1, 1);
    const n = Math.random() < 0.6 ? 1 : 2, d = 0.10 + Math.random() * 0.24; g.gain.value = 0;
    for (let i = 0; i < n; i++) { const s = t + i * (d + 0.07); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.05 * far, s + 0.012); g.gain.setValueAtTime(0.05 * far, s + d); g.gain.linearRampToValueAtTime(0, s + d + 0.03); }
    for (const m of [1, 1.26]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * m; o.connect(b); o.start(t); o.stop(t + n * (d + 0.1) + 0.1); } b.connect(g); g.connect(p); p.connect(this.jelly);
  }
  plop(power = 1, pan = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); p.connect(this.out); p.connect(this.verb);
    const o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(74, t + 0.09); o.frequency.linearRampToValueAtTime(58, t + 0.9); l.frequency.setValueAtTime(9, t); l.frequency.linearRampToValueAtTime(4, t + 1); lg.gain.setValueAtTime(26, t); lg.gain.linearRampToValueAtTime(4, t + 1); l.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.42 * power, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0006, t + 0.95); o.connect(g); g.connect(p); o.start(t); l.start(t); o.stop(t + 1); l.stop(t + 1);
    const s = c.createBufferSource(), b = c.createBiquadFilter(), ng = c.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.Q.value = 3; b.frequency.setValueAtTime(700, t); b.frequency.exponentialRampToValueAtTime(260, t + 0.12); ng.gain.setValueAtTime(0.5 * power, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.14); s.connect(b); b.connect(ng); ng.connect(p); s.start(t, Math.random() * 3, 0.2);
  }
  scoop() {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.Q.value = 5; b.frequency.setValueAtTime(300, t); b.frequency.linearRampToValueAtTime(900, t + 0.35); b.frequency.exponentialRampToValueAtTime(2600, t + 0.62); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.2); g.gain.linearRampToValueAtTime(0.5, t + 0.52); g.gain.linearRampToValueAtTime(0, t + 0.66); s.connect(b); b.connect(g); g.connect(this.out); g.connect(this.verb); s.start(t, 0, 0.8);
    this.ting(t + 0.95, 0.5);
  }
  ting(t = this.ctx ? this.ctx.currentTime : 0, v = 1) {
    if (!this.ctx) return; const c = this.ctx; for (const [f, a, d] of [[2093, 0.05, 1.4], [5650, 0.03, 0.7], [8870, 0.012, 0.3]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(a * v, t); g.gain.exponentialRampToValueAtTime(0.0002, t + d); o.connect(g); g.connect(this.out); g.connect(this.verb); o.start(t); o.stop(t + d); }
  }
  clink(v = 0.4) { if (this.ctx) this.ting(this.ctx.currentTime, v * 0.5); }

  /* Called every frame. */
  update({ sway, energy, night, density, speed, ride, cars }) {
    const c = this.ctx; if (!c || c.state !== 'running') return; const t = c.currentTime;
    this.bend.delayTime.setTargetAtTime(clamp(0.05 + sway * 0.55, 0.004, 0.28), t, 0.012);
    this.muffle.frequency.setTargetAtTime(mix(1500, 5200, ride) + Math.min(energy, 1) * 500, t, 0.1);
    const roll = clamp(speed * 5, 0, 1) * Math.sqrt(cars / 400);
    this.tyres.gn.gain.setTargetAtTime(roll * mix(0.10, 0.20, ride), t, 0.3); this.tyres.bq.frequency.setTargetAtTime(300 + 500 * clamp(speed * 5, 0, 1), t, 0.3);
    this.engines.gn.gain.setTargetAtTime(Math.sqrt(cars / 400) * mix(0.16, 0.30, ride), t, 0.3);
    this.radio.gain.setTargetAtTime(mix(0.42, 0.66, ride), t, 0.4);
    const bl = mix(0.30, 0.42, night);
    while (this.nextBeat < t + 0.12) { if (this.nextBeat < t) this.nextBeat = t + 0.02; this.music(this.nextBeat, bl, night); this.nextBeat += bl; }
    if (t > this.nextTick) { this.nextTick = Math.max(this.nextTick + 1, t); const g = c.createGain(), o = c.createOscillator(); o.type = 'square'; o.frequency.value = (this.tock = !this.tock) ? 1900 : 1500; g.gain.setValueAtTime(0.006, t); g.gain.exponentialRampToValueAtTime(0.0002, t + 0.025); o.connect(g); g.connect(this.out); g.connect(this.verb); o.start(t); o.stop(t + 0.03); }
    if (night > 0.6 && t > this.nextChirp) { this.nextChirp = t + 0.8 + Math.random() * 1.9; const f = 4100 + Math.random() * 500; for (let i = 0; i < 4; i++) { const o = c.createOscillator(), g = c.createGain(), s = t + i * 0.062; o.frequency.value = f; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.0055, s + 0.012); g.gain.linearRampToValueAtTime(0, s + 0.045); o.connect(g); g.connect(this.out); g.connect(this.verb); o.start(s); o.stop(s + 0.06); } }
    if (Math.random() < 0.0025 * clamp(density - 0.55, 0, 1)) this.horn(Math.random() * 1.6 - 0.8, 0.5);
  }
}
