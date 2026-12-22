'use strict';
// All sound is computed here. The band is glassware. The table is stick-slip friction through a wooden body.
// The waltz plays on five layers an octave apart; falling slides every layer down and fades a new one in on top, so it sinks forever.

// Everything is synthesised once, off the main thread. Self-contained: its source is handed to a worker.
async function synthesise(emit, rest) {
  const TAU = Math.PI * 2, SR = 44100;
  const rng = seed => { let s = (seed * 2654435761) >>> 0 || 1; const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.range = (a, b) => a + (b - a) * f(); return f; };
  const mk = (sec, ch = 1) => { const c = Array.from({ length: ch }, () => new Float32Array(Math.ceil(sec * SR))); return { c, sampleRate: SR, length: c[0].length, getChannelData: i => c[i] }; };
  const Y = {
    mk,
    room(sec) { const b = this.mk(sec, 2); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length, k = .55 * (1 - t) + .06; l += ((Math.random() * 2 - 1) - l) * k; d[i] = l * Math.pow(1 - t, 2.6) * (i < 900 ? i / 900 : 1) * .5; } } return b; },
    // decaying partials: [Hz, seconds, level]
    modal(P, sec, noise) { const b = this.mk(sec), d = b.getChannelData(0), sr = b.sampleRate; for (const [f, t, a] of P) for (let i = 0; i < d.length; i++) d[i] += a * Math.sin(TAU * f * i / sr) * Math.exp(-i / sr / t); for (let i = 0; i < d.length; i++) d[i] = d[i] * .3 + (Math.random() * 2 - 1) * noise * Math.exp(-i / sr / .004) * .5; return b; },
    thump(k) { const b = this.mk(.9), d = b.getChannelData(0), sr = b.sampleRate; let p = 0, l = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; p += TAU * (34 + k * 3 + 62 * Math.exp(-t * 26)) / sr; l += ((Math.random() * 2 - 1) - l) * .05; d[i] = Math.sin(p) * Math.exp(-t * 6.5) * .9 + l * Math.exp(-t * 11) * 1.4; } return b; },
    splash() { const b = this.mk(.9), d = b.getChannelData(0), sr = b.sampleRate; let l = 0, h = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, n = Math.random() * 2 - 1; l += (n - l) * (.08 + .3 * Math.exp(-t * 5)); h += (l - h) * .02; d[i] = (l - h) * Math.exp(-t * 5.5) * Math.min(1, t * 60) * .9; } return b; },
    blob() { const b = this.mk(.8), d = b.getChannelData(0), sr = b.sampleRate; let p = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; p += TAU * (170 + 60 * Math.sin(t * 46) * Math.exp(-t * 4) - 50 * t) / sr; d[i] = Math.sin(p + .8 * Math.sin(p * 2)) * Math.exp(-t * 6) * Math.min(1, t * 90) * .55; } return b; },
    groanBuf(k) {
      const r = rng(k * 77 + 5), sec = r.range(2.6, 4.4), b = this.mk(sec), d = b.getChannelData(0), sr = b.sampleRate, M = [[74, 18], [121, 22], [187, 24], [268, 20], [402, 18], [585, 15], [890, 12], [1420, 9]].map(([f, q]) => ({ f: f * r.range(.92, 1.08), q, y1: 0, y2: 0, a: Math.pow(f / 240, .3) * .8 })), V1 = [{ q: 7, y1: 0, y2: 0, a: 1.5 }, { q: 9, y1: 0, y2: 0, a: 1.1 }, { q: 11, y1: 0, y2: 0, a: .5 }]; // the body, then the throat
      const f0 = r.range(33, 50), up = r.range(1.5, 2.4), bend = r.range(.25, .6), wob = r.range(2.5, 5); let ph = 0, nx = 1, l = 0, mx = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / d.length, s = i / sr, env = Math.pow(Math.sin(Math.PI * Math.pow(t, .62)), .8), hz = f0 * (1 + (up - 1) * Math.exp(-(((t - bend) / .24) ** 2))) * (1 + .05 * Math.sin(s * wob * TAU * .5));
        ph += hz / sr; let e = 0; if (ph >= nx) { ph -= nx; nx = 1 + (r() - .5) * .34; e = .7 + r() * .6; } l += ((r() * 2 - 1) - l) * .2; e = e * env + l * env * .012;
        let y = 0; for (const m of M) { const w = TAU * m.f * (1 + .12 * (hz / f0 - 1)) / sr, R = Math.exp(-w / (2 * m.q) * 1.0), o = e * m.a + 2 * R * Math.cos(w) * m.y1 - R * R * m.y2; m.y2 = m.y1; m.y1 = o; y += o * Math.sin(w) * m.a; }
        if (i % 48 === 0) { const op = env * (.55 + .45 * Math.sin(t * 5 + k)); [250 + 330 * op, 640 + 520 * op, 2100 + 300 * op].forEach((f, j) => { const w = TAU * f / sr, R = Math.exp(-w / (2 * V1[j].q)); V1[j].c = 2 * R * Math.cos(w); V1[j].d = R * R; V1[j].g = Math.sin(w) * V1[j].a; }); }
        for (const m of V1) { const o = e + m.c * m.y1 - m.d * m.y2; m.y2 = m.y1; m.y1 = o; y += o * m.g * 1.6; }
        d[i] = y; if (Math.abs(y) > mx) mx = Math.abs(y);
      }
      for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] / mx * 1.8) * .8; return b;
    },
    windBuf() { const b = this.mk(7), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l += ((Math.random() * 2 - 1) - l) * .03; d[i] = l * 2.4; } const n = 9000; for (let i = 0; i < n; i++) { const t = i / n; d[i] = d[i] * t + d[d.length - n + i] * (1 - t); } return b; },
    async waltz(rest) { // sixteen bars for rubbed and struck glasses, open fifths and a minor third so any layer sits on any other
      const beat = .74, bars = 16, L = bars * 3 * beat, b = this.mk(L, 2), sr = b.sampleRate, N = b.length, X = [b.getChannelData(0), b.getChannelData(1)], hz = m => 440 * Math.pow(2, (m - 69) / 12);
      const note = (t, m, dur, a, kind, pan) => { // kind 0 rubbed, 1 struck
        const f = hz(m), P = kind ? [[1, 1, .9], [2.76, .35, .35], [5.4, .16, .16]] : [[1, 1, 1], [2, .22, 1], [3, .1, 1], [4.02, .05, 1]], n = Math.floor((dur + (kind ? 1.6 : 1)) * sr), i0 = Math.floor(t * sr), gl = Math.cos((pan * .5 + .5) * Math.PI / 2), gr = Math.sin((pan * .5 + .5) * Math.PI / 2);
        for (const [h, lv, dk] of P) { const w = TAU * f * h / sr, cw = 2 * Math.cos(w); let y1 = -Math.sin(w), y2 = -Math.sin(2 * w); for (let i = 0; i < n; i++) { const y = cw * y1 - y2; y2 = y1; y1 = y; const s = i / sr, e = kind ? Math.exp(-s / (dk * .8)) * Math.min(1, s * 400) : Math.min(1, s * 3.4) * Math.min(1, Math.max(0, (dur + 1 - s) * 1.1)) * (1 + .14 * Math.sin(s * 29 + m)), v = y * e * a * lv, j = (i0 + i) % N; X[0][j] += v * gl; X[1][j] += v * gr; } }
      };
      const tune = [[0, 74, 2], [2, 77, 1], [3, 81, 3], [6, 79, 1], [7, 77, 1], [8, 74, 1], [9, 72, 3], [12, 74, 2], [14, 79, 1], [15, 81, 1.5], [16.5, 84, .5], [17, 81, 1], [18, 79, 5], [24, 81, 2], [26, 84, 1], [27, 86, 3], [30, 84, 1], [31, 81, 1], [32, 79, 1], [33, 77, 3], [36, 79, 1], [37, 81, 1], [38, 77, 1], [39, 74, 2], [41, 72, 1], [42, 74, 5]];
      const bass = [50, 50, 55, 48, 50, 53, 55, 55, 53, 50, 48, 53, 55, 50, 50, 50], ch = { 50: [65, 69], 55: [67, 74], 48: [67, 72], 53: [69, 72] }, r = rng(12);
      for (const [t, m, d] of tune) { note(t * beat, m, d * beat, .13, 0, -.25); note(t * beat, m + 12, d * beat, .03, 1, .4); await rest(); }
      for (let k = 0; k < bars; k++) { note(k * 3 * beat, bass[k], 2.6 * beat, .17, 0, .1); note(k * 3 * beat, bass[k] - 12, 2.8 * beat, .1, 0, 0); await rest(); for (const q of [1, 2]) for (const m of ch[bass[k]]) note((k * 3 + q) * beat + r() * .015, m, .3, .055, 1, q === 1 ? .5 : -.5); await rest(); }
      return b;
    },
  };
  const out = (name, b) => { emit(name, b.c); return rest(); };
  for (let k = 0; k < 4; k++) { await out('clack' + k, Y.modal([[620 + k * 90, .035, 1], [1130 + k * 60, .022, .7], [1890 + k * 130, .012, .4]], .16, .25)); await out('thump' + k, Y.thump(k)); }
  await out('key', Y.modal([[260, .02, 1], [840, .012, .7], [2300, .006, .6]], .09, .6)); await out('thud', Y.modal([[118, .09, 1], [205, .06, .6], [330, .04, .3]], .4, .5));
  await out('jelly', Y.blob()); await out('splash', Y.splash()); await out('china', Y.modal([[980, .28, 1], [1790, .2, .8], [2870, .12, .7], [4630, .07, .5]], .6, .1));
  await out('silver', Y.modal([[1630, .9, 1], [2230, .7, .7], [4410, .5, .6], [6120, .3, .4], [8800, .2, .2]], 1.4, .04)); await out('glass', Y.modal([[1240, 1.5, 1], [2960, .9, .6], [5180, .5, .4], [7900, .25, .2]], 2.2, .02));
  await out('room', Y.room(3.6)); await out('wind', Y.windBuf()); for (let k = 0; k < 7; k++) await out('groan' + k, Y.groanBuf(k)); await out('waltz', await Y.waltz(rest));
}

const Sound = {
  ctx: null, muted: false, buf: {}, layers: [], last: {},
  // buffers arrive while the guest reads the title
  prepare() {
    const take = (name, ch) => { const b = new AudioBuffer({ numberOfChannels: ch.length, length: ch[0].length, sampleRate: 44100 }); ch.forEach((d, i) => b.copyToChannel(d, i)); this.buf[name] = b; if (this.ctx) this.arrive(name); };
    try {
      const src = `${synthesise}; synthesise((n, c) => postMessage([n, c], c.map(x => x.buffer)), () => {});`, w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      w.onmessage = e => { take(...e.data); if (e.data[0] === 'waltz') w.terminate(); }; w.onerror = () => synthesise(take, () => new Promise(r => setTimeout(r, 4)));
    } catch (_) { synthesise(take, () => new Promise(r => setTimeout(r, 4))); }
  },
  arrive(name) { if (name === 'room') this.rv.buffer = this.buf.room; else if (name === 'wind') this.wind(); else if (name === 'waltz') this.band(); },
  start() {
    if (this.ctx) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C({ sampleRate: 44100 }); this.out = c.createGain(); this.out.gain.value = 0; const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.release.value = .3; this.out.connect(comp); comp.connect(c.destination);
    this.wet = c.createGain(); this.wet.gain.value = .8; const rv = this.rv = c.createConvolver(); this.wet.connect(rv); rv.connect(this.out);
    this.dry = c.createGain(); this.dry.connect(this.out); this.music = c.createGain(); this.music.gain.value = .5; this.music.connect(this.out); const ms = c.createGain(); ms.gain.value = .35; this.music.connect(ms); ms.connect(this.wet);
    this.out.gain.setTargetAtTime(this.muted ? 0 : .85, c.currentTime, 1.2);
    for (const n of ['room', 'wind', 'waltz']) if (this.buf[n]) this.arrive(n);
  },
  band() {
    const c = this.ctx; for (let k = -2; k <= 2; k++) { const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 5200; s.buffer = this.buf.waltz; s.loop = true; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.music); s.start(); this.layers.push({ s, g, k }); }
  },
  wind() { const c = this.ctx, b = this.buf.wind, s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = b.duration - 9000 / 44100; const f = this.windF = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 240; f.Q.value = .5; const g = this.windG = c.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.out); s.start(); },
  play(name, gain, rate = 1, pan = 0, wet = .3) {
    const c = this.ctx, b = this.buf[name]; if (!c || !b || gain < .003 || this.muted) return; const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain; p.pan.value = clamp(pan, -1, 1); s.connect(g); g.connect(p); p.connect(this.dry); if (wet) { const w = c.createGain(); w.gain.value = wet; p.connect(w); w.connect(this.wet); } s.start();
  },
  gate(k, sec) { const t = this.ctx.currentTime; if (t - (this.last[k] || -9) < sec) return false; this.last[k] = t; return true; },
  groan(gain, rate = 1, pan = 0) { if (this.ctx && this.gate('groan', .5)) this.play('groan' + Math.floor(Math.random() * 7), gain, rate * (.85 + Math.random() * .3), pan, .7); },
  voice(v, gain, pan = 0, size = 1) { // tuned to the waltz as it stands
    const n = [0, 3, 5, 7, 10, 12][Math.floor(Math.random() * 6)] / 12, r = Math.pow(2, n) * (this.tune || 1); if (v === 'glass' || v === 'silver') this.play(v, gain * .5, r * .95 / size, pan, .5); else if (v === 'china') this.play('china', gain * .55, (.8 + Math.random() * .5) / size, pan, .3); else if (v === 'jelly') this.play('jelly', gain, (.7 + Math.random() * .6) / size, pan, .25); else this.play('thud', gain, .8 + Math.random() * .4, pan, .2);
  },
  // called every frame. d: courses fallen, as a real number
  frame(d, speed, fast) {
    const c = this.ctx; if (!c) return; const t = c.currentTime, f = fract(d); this.tune = Math.pow(2, .5 - f);
    for (const l of this.layers) { const x = l.k + .5 - f; l.s.playbackRate.setTargetAtTime(Math.pow(2, x), t, .05); l.g.gain.setTargetAtTime(Math.exp(-x * x * .85) * (x > 1.6 ? .5 : 1), t, .1); }
    if (this.windG) this.windG.gain.setTargetAtTime(Math.min(.5, .05 + speed), t, .25); if (this.windF) this.windF.frequency.setTargetAtTime(180 + Math.min(1400, fast * 60), t, .3);
  },
  mute(m) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : .85, this.ctx.currentTime, .15); },
};
