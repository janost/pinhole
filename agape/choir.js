'use strict';
// The bathers' voices. No samples: glottal pulses through moving formants, noise for breath, struck and creaking wood.
(() => {
const { sin, cos, exp, min, max, random, PI, floor, pow, abs, tanh } = Math;
const mtof = (m) => 440 * pow(2, (m - 69) / 12), clamp = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, t) => a + (b - a) * t;
// vowels: frequency, gain, width of four formants
const VOWEL = { m: [[260, 1, 60], [900, 0.05, 120], [2200, 0.02, 200], [3000, 0.01, 300]], u: [[330, 1, 70], [780, 0.35, 90], [2300, 0.06, 160], [3200, 0.03, 220]], o: [[460, 1, 80], [860, 0.6, 100], [2500, 0.12, 170], [3300, 0.07, 240]], a: [[720, 1, 95], [1180, 0.75, 110], [2700, 0.28, 180], [3500, 0.16, 260]] };
const vowelAt = (x) => { const L = [VOWEL.m, VOWEL.u, VOWEL.o, VOWEL.a], p = clamp(x, 0, 0.999) * 3, i = floor(p), f = p - i; return L[i].map((q, k) => q.map((v, c) => mix(v, L[i + 1][k][c], f))); };
const PARTS = [{ lo: 38, hi: 50, k: 0.92, g: 1.15, pan: -0.25 }, { lo: 50, hi: 62, k: 1.0, g: 0.85, pan: 0.45 }, { lo: 57, hi: 69, k: 1.1, g: 0.62, pan: -0.55 }, { lo: 64, hi: 78, k: 1.17, g: 0.5, pan: 0.2 }];
const ROOTS = [0, 5, 3, 4, 0, 2, 5, 4]; // scale degrees the harmony walks through, one step a breath

window.Choir = class {
  constructor(ctx) { this.given = ctx; this.on = false; this.quiet = false; this.chord = -1; this.last = {}; }
  start(hall) {
    if (this.on) { if (this.c.state === 'suspended') this.c.resume(); return; }
    let c; try { c = this.c = this.given || new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    this.on = true; this.hall = hall; const G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }; this.G = G;
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 5; limit.attack.value = 0.004; limit.release.value = 0.25; limit.knee.value = 10; this.master = G(0.0001); limit.connect(this.master); this.master.connect(c.destination); this.master.gain.setTargetAtTime(this.quiet ? 0.0001 : 0.85, c.currentTime, 0.8);
    this.dry = G(0.75, limit); this.wet = c.createConvolver(); this.wet.buffer = this.room(5.8); const wg = G(0.9, limit); this.wet.connect(wg); this.send = G(1, this.wet);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); { const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1; }
    // a pulse train with the roll-off of a relaxed throat
    const N = 48, re = new Float32Array(N), im = new Float32Array(N); for (let n = 1; n < N; n++) im[n] = (1 / pow(n, 1.35)) * (1 + 0.25 * sin(n * 1.7)); this.wave = c.createPeriodicWave(re, im);
    this.vib = [4.9, 5.3, 5.7, 6.1].map((f) => { const o = c.createOscillator(); o.frequency.value = f; o.start(); return o; });
    this.parts = PARTS.map((p, i) => this.section(p, i, 5)); this.solo = this.section({ k: 1.05, g: 1, pan: 0 }, 9, 2); this.solo.bus.gain.value = 0;
    // the breath: looped noise, each with its own filter and gain
    const loop = (f, q, type = 'bandpass') => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(0, random() * 2); const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = G(0); s.connect(b); b.connect(g); g.connect(this.dry); const w = G(0.6, this.send); g.connect(w); return { b, g }; };
    this.inhale = loop(600, 1.4); this.wind = loop(180, 0.7, 'lowpass'); this.water = loop(420, 0.6); this.wheeze = loop(1500, 9);
    // the stolen voices, thinned to glass
    this.glass = Array.from({ length: 7 }, (_, i) => { const o = c.createOscillator(); o.type = 'sine'; const g = G(0, this.send); o.connect(g); o.start(); return { o, g, i }; });
    this.sub = c.createOscillator(); this.sub.type = 'sine'; this.sub.frequency.value = 40; this.subG = G(0, this.dry); this.sub.connect(this.subG); this.sub.start();
    this.wood = Array.from({ length: 6 }, (_, i) => this.modal([780 + i * 170, (780 + i * 170) * 2.41, (780 + i * 170) * 3.9], [0.03, 0.018, 0.01], [1, 0.5, 0.35], 0.12)); this.body = this.modal([146, 233, 388, 612], [0.16, 0.1, 0.06, 0.035], [1, 0.8, 0.5, 0.35], 0.6);
    this.coughs = Array.from({ length: 5 }, (_, i) => this.makeCough(95 + i * 32)); this.gasps = Array.from({ length: 4 }, (_, i) => this.makeGasp(0.9 + i * 0.12)); this.groan = this.makeCreak(2.6, 1); this.yawn = this.makeCreak(3.6, 0.55); this.drip = this.makeDrip();
    this.next = { drip: 0, heart: 0 }; if (!this.given) c.resume();
  }
  room(sec) { // big, wet, wooden: dense tail that darkens as it goes
    const c = this.c, r = c.sampleRate, n = floor(sec * r), b = c.createBuffer(2, n, r); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0, z = 0; for (let i = 0; i < n; i++) { const t = i / r, a = 0.12 + 0.6 * exp(-t * 1.5); y += a * ((random() * 2 - 1) - y); z += 0.004 * (y - z); d[i] = (y - z) * exp(-t * 1.05) * min(t / 0.02, 1) * 0.9; } for (let k = 0; k < 14; k++) { const i = floor((0.011 + random() * 0.09) * r); d[i] += (random() - 0.5) * 1.6; } } return b;
  }
  section(p, idx, count) {
    const c = this.c, bus = this.G(0), pan = c.createStereoPanner(); pan.pan.value = p.pan; bus.connect(pan); pan.connect(this.dry); const s = this.G(0.75, this.send); pan.connect(s); const mixIn = this.G(1 / count);
    const F = vowelAt(0.3).map(([f, g, w]) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f * p.k; b.Q.value = f / w / 1.6; const a = this.G(g); mixIn.connect(b); b.connect(a); a.connect(bus); return { b, a }; }); const low = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 350; const lg = this.G(0.22, bus); mixIn.connect(low); low.connect(lg);
    const v = Array.from({ length: count }, (_, i) => { const o = c.createOscillator(); o.setPeriodicWave(this.wave); o.detune.value = (i - (count - 1) / 2) * 7 + (random() - 0.5) * 6; const d = this.G(7 + 5 * random()); this.vib[(i + idx) % 4].connect(d); d.connect(o.detune); o.frequency.value = 110; o.connect(mixIn); o.start(); return o; });
    return { ...p, bus, F, v, note: null, panner: pan };
  }
  vowel(S, x, t, tc = 0.08) { vowelAt(x).forEach(([f, g, w], i) => { S.F[i].b.frequency.setTargetAtTime(f * S.k, t, tc); S.F[i].b.Q.setTargetAtTime(f / w / 1.6, t, tc); S.F[i].a.gain.setTargetAtTime(g, t, tc); }); }
  buf(sec, fn) { const r = this.c.sampleRate, b = this.c.createBuffer(1, floor(sec * r), r); fn(b.getChannelData(0), r); return b; }
  modal(f, dec, g, sec) { return this.buf(sec, (d, r) => { for (let i = 0; i < d.length; i++) { const t = i / r; let y = 0; for (let k = 0; k < f.length; k++) y += g[k] * sin(2 * PI * f[k] * t + k) * exp(-t / dec[k]); d[i] = (y + (random() * 2 - 1) * exp(-t / 0.0025) * 0.7) * 0.5; } }); }
  resonate(d, r, f, q, g) { const out = new Float32Array(d.length); for (let k = 0; k < f.length; k++) { const w = 2 * PI * f[k] / r, a = exp(-w / (2 * q[k])), c1 = 2 * a * cos(w), c2 = -a * a; let y1 = 0, y2 = 0; const n = (1 - a) * g[k] * 2.2; for (let i = 0; i < d.length; i++) { const y = n * d[i] + c1 * y1 + c2 * y2; y2 = y1; y1 = y; out[i] += y; } } return out; }
  makeCough(f0) { return this.buf(0.34, (d, r) => { const x = new Float32Array(d.length); let ph = 0; for (let i = 0; i < x.length; i++) { const t = i / r, f = f0 * (1.5 - 1.6 * min(t / 0.25, 1) * 0.5) * (1 + 0.08 * (random() - 0.5)); ph += f / r; if (ph > 1) { ph -= 1; x[i] += 9 * exp(-t * 11); } x[i] += (random() * 2 - 1) * (0.9 * exp(-t * 42) + 0.42 * exp(-t * 11)); } const y = this.resonate(x, r, [620, 1150, 2500, 3600], [5, 7, 7, 6], [1, 0.8, 0.5, 0.3]); let m = 0; for (const v of y) m = max(m, abs(v)); for (let i = 0; i < d.length; i++) d[i] = tanh((y[i] / m) * 1.6) * 0.8 * min((d.length - i) / 800, 1); }); }
  makeGasp(k) { return this.buf(0.42, (d, r) => { const x = new Float32Array(d.length); for (let i = 0; i < x.length; i++) { const t = i / r; x[i] = (random() * 2 - 1) * pow(min(t / 0.24, 1), 1.6) * exp(-max(t - 0.24, 0) * 30); } const y = this.resonate(x, r, [780 * k, 1600 * k, 3100 * k], [4, 6, 6], [0.7, 1, 0.8]); let m = 0; for (const v of y) m = max(m, abs(v)); for (let i = 0; i < d.length; i++) d[i] = (y[i] / m) * 0.6; }); }
  makeCreak(sec, k) { // stick-slip: a pulse train whose rate wanders, ringing the timber
    return this.buf(sec, (d, r) => { const x = new Float32Array(d.length); let ph = 0; for (let i = 0; i < x.length; i++) { const t = i / r, u = t / sec, f = (18 + 46 * pow(sin(PI * u), 1.5) + 9 * sin(t * 7.3) + 6 * sin(t * 17.1)) * k; ph += (f * (1 + 0.5 * (random() - 0.5))) / r; if (ph > 1) { ph -= 1; const a = (0.4 + 0.6 * random()) * sin(PI * pow(u, 0.7)); for (let j = 0; j < 40 && i + j < x.length; j++) x[i + j] += a * (random() * 2 - 1) * exp(-j / 9) * 6; } } const y = this.resonate(x, r, [92, 173, 311, 540, 905, 1480].map((f) => f * (0.6 + 0.4 * k)), [9, 11, 12, 13, 12, 10], [1.1, 1, 1, 0.75, 0.45, 0.25]); let m = 0; for (const v of y) m = max(m, abs(v)); for (let i = 0; i < d.length; i++) d[i] = tanh((y[i] / m) * 2) * 0.8; }); }
  makeDrip() { return this.buf(0.14, (d, r) => { let p = 0; for (let i = 0; i < d.length; i++) { const t = i / r; p += (900 + 1500 * min(t / 0.04, 1)) / r; d[i] = sin(2 * PI * p) * exp(-t * 48) * min(t / 0.002, 1) * 0.5; } }); }
  hit(b, g, pan = 0, rate = 1, wet = 0.6, at = 0) { if (!this.on || g < 0.003) return; const c = this.c, s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const a = this.G(g), p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); s.connect(a); a.connect(p); p.connect(this.dry); const w = this.G(wet, this.send); p.connect(w); s.start(c.currentTime + at); s.onended = () => { p.disconnect(); w.disconnect(); }; }
  limit(k, gap) { const t = this.on ? this.c.currentTime : 0; if (t - (this.last[k] ?? -9) < gap) return false; this.last[k] = t; return true; }

  knock(pan, a) { if (!this.on) return; this.hit(this.body, 0.9 * a, pan, 0.96 + random() * 0.1, 0.8); }
  clack(pan, g) { if (this.on && this.limit('clack', 0.045)) this.hit(this.wood[floor(random() * 6)], 0.05 + 0.13 * g, pan, 0.8 + random() * 0.4, 0.5); }
  cough(pan, g, v = 0) { if (this.on && this.limit('cough', 0.03)) this.hit(this.coughs[(v + floor(random() * 2)) % 5], 0.42 * g, pan, 0.88 + random() * 0.3, 0.55); }
  gasp(pan, v = 0) { if (this.on && this.limit('gasp', 0.09)) this.hit(this.gasps[v % 4], 0.16, pan, 0.9 + random() * 0.3, 0.8); }
  exhale(a) { if (!this.on) return; const t = this.c.currentTime, w = this.wind; w.g.gain.cancelScheduledValues(t); w.g.gain.setTargetAtTime(0.5 * a, t, 0.05); w.g.gain.setTargetAtTime(0, t + 0.4, 0.8); w.b.frequency.cancelScheduledValues(t); w.b.frequency.setValueAtTime(2600, t); w.b.frequency.setTargetAtTime(160, t, 0.7); this.subG.gain.setTargetAtTime(0.5 * a, t, 0.02); this.subG.gain.setTargetAtTime(0, t + 0.3, 0.7); this.sub.frequency.cancelScheduledValues(t); this.sub.frequency.setValueAtTime(74, t); this.sub.frequency.setTargetAtTime(37, t, 0.3); this.hit(this.body, a, 0, 0.6, 1); }
  hush() { if (!this.on) return; for (let i = 0; i < 9; i++) this.hit(this.gasps[i % 4], 0.13, random() * 1.6 - 0.8, 0.8 + random() * 0.4, 1, random() * 0.35); }
  creak() { this.hit(this.groan, 0.55, 0, 0.85, 1); }
  maw() { if (!this.on) return; const t = this.c.currentTime, w = this.wind; this.hit(this.yawn, 0.95, 0, 0.8, 0.9); this.hit(this.body, 1.1, 0, 0.42, 1, 0.12); this.subG.gain.cancelScheduledValues(t); this.subG.gain.setTargetAtTime(0.55, t, 0.3); this.subG.gain.setTargetAtTime(0, t + 2.6, 1.2); this.sub.frequency.cancelScheduledValues(t); this.sub.frequency.setValueAtTime(31, t); this.sub.frequency.linearRampToValueAtTime(46, t + 2.4); w.b.frequency.cancelScheduledValues(t); w.b.frequency.setValueAtTime(140, t); w.b.frequency.linearRampToValueAtTime(900, t + 4); w.g.gain.cancelScheduledValues(t); w.g.gain.setTargetAtTime(0.42, t + 0.6, 1.2); w.g.gain.setTargetAtTime(0, t + 6, 1.4); }
  descend(hall) { this.hall = hall; this.chord = -1; }
  mute() { this.quiet = !this.quiet; if (this.on) this.master.gain.setTargetAtTime(this.quiet ? 0.0001 : 0.85, this.c.currentTime, 0.15); }

  tone(deg) { const m = this.hall.mode, o = floor(deg / 7); return this.hall.root + 12 * o + m[deg - 7 * o]; }
  sing(n) { // move every section to the nearest free tone of the next chord
    const r = ROOTS[n % ROOTS.length], t = this.c.currentTime, pcs = [0, 2, 4, n % 4 === 2 ? 6 : 1].map((d) => ((this.tone(r + d) % 12) + 12) % 12); this.pcs = pcs; const taken = new Set();
    this.parts.forEach((p, i) => { let best = null, bs = 1e9; const from = p.note ?? (p.lo + p.hi) / 2; for (let m = p.lo; m <= p.hi; m++) { const k = pcs.indexOf(m % 12); if (k < 0 || (i === 0 && k !== 0)) continue; const s = abs(m - from) + (taken.has(m % 12) ? 5 : 0) + (k === 3 ? 2.5 : 0) + random() * 1.2 + (i === 3 && m < from && n % 8 < 4 ? 1.5 : 0); if (s < bs) { bs = s; best = m; } } p.note = best; taken.add(best % 12); p.v.forEach((o, j) => o.frequency.setTargetAtTime(mtof(best), t + 0.05 * i + 0.03 * j * random(), 0.055)); });
  }
  update(dt, q) {
    if (!this.on) return; const t = this.c.currentTime, ph = q.phase; if (q.chord !== this.chord) { this.chord = q.chord; this.sing(q.chord); }
    const e = (o) => { const p = (ph + o) % 1, a = clamp((p - 0.02) / 0.2, 0, 1), b = 1 - clamp((p - 0.72) / 0.23, 0, 1); return a * a * (3 - 2 * a) * b * b * (3 - 2 * b); };
    this.parts.forEach((p, i) => { const v = e(i * 0.07), loud = q.song * (0.2 + 0.8 * v) * mix(0.35, 1, q.wake) * (1 + 0.9 * q.swell + 0.7 * q.blast); p.bus.gain.setTargetAtTime(p.g * loud * 0.95 + p.g * q.blast * 0.9 * (q.song > 0.4 ? 1 : 0.3), t, 0.07); this.vowel(p, clamp(0.18 + 0.62 * v * q.wake + 0.5 * q.swell + 0.6 * q.blast, 0, 1), t); });
    // whoever the breath is nearest sings alone, in whatever chord the room is holding
    const n = q.near, s = this.solo; if (n && this.pcs) { if (n.id !== this.soloId) { this.soloId = n.id; const base = [45, 57, 64, 69][n.voice]; let b = base; for (let k = 0; k < 12; k++) { const m = base + ((k * 5 + n.id * 7) % 12); if (this.pcs.indexOf(m % 12) >= 0) { b = m; break; } } s.v.forEach((o) => o.frequency.setTargetAtTime(mtof(b), t, 0.03)); s.panner.pan.setTargetAtTime(n.pan, t, 0.05); } s.bus.gain.setTargetAtTime(0.85 * n.a * (1 - q.inhale), t, 0.06); this.vowel(s, 0.35 + 0.6 * n.a, t, 0.05); } else { this.soloId = null; s.bus.gain.setTargetAtTime(0, t, 0.15); }
    const I = q.inhale; this.inhale.g.gain.setTargetAtTime(I > 0 ? 0.16 + 0.34 * I : 0, t, I > 0 ? 0.12 : 0.03); this.inhale.b.frequency.setTargetAtTime(420 + 2600 * I * I, t, 0.1);
    this.glass.forEach(({ o, g, i }) => { const m = this.pcs ? this.pcs[i % 3] : 0; o.frequency.setTargetAtTime(mtof(60 + m + 12 * floor(i / 3)) * pow(2, I), t, 0.08); g.gain.setTargetAtTime(I * I * 0.05 * (0.6 + 0.4 * sin(t * (3 + i) + i * 2)), t, 0.06); });
    this.water.g.gain.setTargetAtTime(0.012 + 0.03 * q.pipe, t, 0.5); this.water.b.frequency.setTargetAtTime(420 + 160 * sin(t * 0.7) + 90 * sin(t * 1.9), t, 0.2);
    this.wheeze.g.gain.setTargetAtTime(0.03 * max(sin(t * 1.35), 0) ** 2 * (1 - q.wake) * (1 - 0.5 * q.pipe) * (1 - I), t, 0.1); this.wheeze.b.frequency.setTargetAtTime(1300 + 500 * sin(t * 1.35 + 0.6), t, 0.1);
    if (t > this.next.drip) { this.next.drip = t + 0.4 + random() * 2.6; this.hit(this.drip, 0.05 + 0.07 * random(), random() * 1.6 - 0.8, 0.6 + random() * 0.9, 1.6); }
    if (q.pipe > 0.5 && t > this.next.heart) { this.next.heart = t + 1.05; for (const [at, g] of [[0, 0.55], [0.27, 0.36]]) this.hit(this.body, g * q.pipe, 0, 0.3, 0.7, at); }
  }
};
})();
