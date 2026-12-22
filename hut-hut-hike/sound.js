'use strict';
// Everything you hear is made here: footfalls, a crowd that knows three words, a carillon and a hurdy-gurdy.
const RATE = 44100;
const SYNTH = {
  buf(sec, fn) { const n = Math.floor(sec * RATE), a = new Float32Array(n); fn(a, n); let m = 1e-6; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(a[i])); for (let i = 0; i < n; i++) a[i] /= m; return a; },
  // Two-pole resonator, used for formants and for knocking on wood.
  reson(f, bw) { const r = Math.exp(-Math.PI * bw / RATE), c = 2 * r * Math.cos(TAU * f / RATE), g = (1 - r) * Math.sqrt(1 - 2 * r * Math.cos(2 * TAU * f / RATE) + r * r); let a = 0, b = 0; const o = x => { const y = g * x + c * a - r * r * b; b = a; a = y; return y; }; o.tune = nf => { o.c = 2 * r * Math.cos(TAU * nf / RATE); }; return o; },
  // A crowd shouting one syllable. vowel: [[time, f1, f2, f3], ...]; stop: when the consonant shuts it.
  crowd(r, { len, vowel, stop, tail, voices = 18, drop = .82, pitch = [92, 250] }) {
    const STEP = 48, gains = [1, 1.5, 1], bws = [90, 120, 190], rr = bws.map(b => Math.exp(-Math.PI * b / RATE)), k3 = rr.map((q, j) => gains[j] * (1 - q) * 3);
    return SYNTH.buf(len + tail + .25, (out, N) => {
      for (let v = 0; v < voices; v++) {
        const f0 = pitch[0] * Math.pow(pitch[1] / pitch[0], r()), scale = mix(.92, 1.2, clamp((f0 - 90) / 170, 0, 1)) * r.range(.97, 1.03), late = Math.floor(r.range(0, .045) * RATE), amp = r.range(.5, 1), h = r.range(.05, .08), vib = r.range(4, 7), n = Math.min(N - late, Math.floor((len + tail) * RATE)), c = [0, 0, 0], x1 = [0, 0, 0], x2 = [0, 0, 0]; let ph = r(), prev = 0, voiced = 0, asp = 0, inc = 0;
        for (let i = 0; i < n; i++) {
          if (i % STEP === 0) { // mouth and breath move slowly, so set them once every millisecond
            const t = i / RATE; voiced = smooth(h - .015, h + .03, t) * smooth(stop + .012, stop - .02, t); asp = smooth(0, .02, t) * smooth(h + .05, h, t) * .7 + voiced * .05; let k = 0; while (k < vowel.length - 2 && t > vowel[k + 1][0]) k++; const A = vowel[k], B = vowel[Math.min(k + 1, vowel.length - 1)], q = clamp((t - A[0]) / Math.max(.001, B[0] - A[0]), 0, 1);
            for (let j = 0; j < 3; j++) c[j] = 2 * rr[j] * Math.cos(TAU * mix(A[j + 1], B[j + 1], q) * scale / RATE); inc = f0 * (1 + .18 * smooth(0, .1, t) - (1 - drop) * smooth(.1, stop, t)) * (1 + .012 * Math.sin(t * vib * TAU + v)) / RATE;
          }
          ph += inc; if (ph >= 1) ph -= 1; const g = ph < .6 ? ph / .6 : (ph - .6) / .4, src = ((ph < .6 ? g * g * (3 - 2 * g) : 1 - g * g) - .5) * voiced * 1.6 + (r() * 2 - 1) * asp; let y = 0;
          for (let j = 0; j < 3; j++) { const w = src - prev * .97 + c[j] * x1[j] - rr[j] * rr[j] * x2[j]; x2[j] = x1[j]; x1[j] = w; y += w * k3[j]; } prev = src; out[i + late] += y * 1.4 / (1 + Math.abs(y * 1.4)) * amp;
        }
        const b0 = Math.floor((stop + .055 + r() * .015) * RATE) + late; let hp = 0, last = 0; for (let i = 0; i < .05 * RATE && b0 + i < N; i++) { const x = r() * 2 - 1; hp = .72 * (hp + x - last); last = x; out[b0 + i] += hp * Math.exp(-i / (.011 * RATE)) * amp * .4; }
      }
    });
  },
  bell() { // hum, prime, the sour minor tierce that makes a bell a bell, quint, nominal and up
    return SYNTH.buf(3.4, (a, n) => { const P = [[.5, .55, 2.6], [1, 1, 1.7], [1.2, .75, 1.35], [1.5, .3, .9], [2, .85, .95], [2.51, .3, .5], [3.01, .34, .42], [4.1, .22, .26], [5.4, .13, .16], [6.8, .08, .1]]; for (const [f, g, d] of P) for (const o of [-.35, .35]) { const w = TAU * (523.25 * f + o * f) / RATE, k = 2 * Math.cos(w), q = Math.exp(-1 / (d * RATE)); let y0 = 0, y1 = Math.sin(w), e = g; for (let i = 0; i < n && e > 1e-5; i++) { a[i] += y0 * e; const y = k * y1 - y0; y0 = y1; y1 = y; e *= q; } } for (let i = 0; i < 50; i++) a[i] *= i / 50; });
  },
  grit(r, len, lo, hi, dec, grains = 0) { return SYNTH.buf(len, (a, n) => { let l = 0, h = 0; for (let i = 0; i < n; i++) { const t = i / RATE, x = r() * 2 - 1; l += (x - l) * hi; h += (l - h) * lo; const g = grains ? (r() < grains ? 1 : .12) : 1; a[i] = (l - h) * g * Math.exp(-t / dec) * Math.min(1, t * 400); } }); },
  knock(r, len, fs, dec) { return SYNTH.buf(len, (a, n) => { for (const [f, g] of fs) for (let i = 0; i < n; i++) { const t = i / RATE; a[i] += g * Math.sin(TAU * (f * t + 26 * (1 - Math.exp(-t * 34)) * f / 90 * .12)) * Math.exp(-t / dec); } for (let i = 0; i < .012 * RATE; i++) a[i] += (r() * 2 - 1) * .5 * (1 - i / (.012 * RATE)); }); },
  creak(r) { return SYNTH.buf(.55, (a, n) => { let ph = 0; const R = [SYNTH.reson(420, 60), SYNTH.reson(910, 90), SYNTH.reson(1650, 160)]; for (let i = 0; i < n; i++) { const t = i / RATE / .55; ph += (38 + 90 * t * t + 22 * Math.sin(t * 21)) / RATE; let x = 0; if (ph >= 1) { ph -= 1; x = 1 + r() * .7; } a[i] = (R[0](x) + R[1](x) * .8 + R[2](x) * .5) * Math.sin(Math.PI * t); } }); },
  caw(r) { return SYNTH.buf(.34, (a, n) => { let ph = 0; const R = [SYNTH.reson(1150, 260), SYNTH.reson(1900, 380)]; for (let i = 0; i < n; i++) { const t = i / n; ph += (560 - 170 * t + 60 * Math.sin(t * 160)) / RATE; ph %= 1; const x = (ph * 2 - 1) * (.6 + .4 * Math.sin(i / RATE * TAU * 74)) + (r() - .5) * .7; a[i] = (R[0](x) + R[1](x)) * Math.sin(Math.PI * Math.pow(t, .6)); } }); },
  bark(r) { return SYNTH.buf(.16, (a, n) => { let ph = 0; const R = [SYNTH.reson(700, 160), SYNTH.reson(1500, 260)]; for (let i = 0; i < n; i++) { const t = i / n; ph += (330 + 260 * Math.sin(Math.PI * Math.min(1, t * 1.6))) / RATE; ph %= 1; const x = ph * 2 - 1 + (r() - .5) * .5; a[i] = (R[0](x) + R[1](x) * .7) * Math.sin(Math.PI * Math.pow(t, .5)); } }); },
  hall(r) { const n = Math.floor(2.1 * RATE), L = new Float32Array(n), R = new Float32Array(n); for (const c of [L, R]) { let l = 0; for (let i = 0; i < n; i++) { const t = i / RATE; l += ((r() * 2 - 1) - l) * mix(.55, .12, t / 2.1); c[i] = l * Math.exp(-t / .52) * (t < .012 ? 0 : 1); } } return [L, R]; },
};

// A dance in the old manner. [scale degree, half-beats]; bars of eight. Each season has its own mode on D.
const TUNE = {
  A: [[0, 2], [4, 1], [4, 1], [5, 2], [4, 1], [3, 1], [2, 1], [3, 1], [4, 1], [2, 1], [1, 2], [1, 2], [0, 2], [4, 1], [4, 1], [5, 1], [6, 1], [7, 2], [6, 1], [5, 1], [4, 1], [6, 1], [4, 4]],
  C: [[0, 2], [4, 1], [4, 1], [5, 2], [4, 1], [3, 1], [2, 1], [3, 1], [4, 1], [2, 1], [1, 2], [1, 2], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [2, 1], [1, 1], [-1, 1], [0, 3], [0, 1], [0, 4]],
  B: [[7, 2], [7, 1], [6, 1], [5, 1], [4, 1], [5, 2], [6, 2], [6, 1], [5, 1], [4, 1], [3, 1], [4, 2], [5, 2], [5, 1], [4, 1], [3, 1], [2, 1], [3, 1], [1, 1], [2, 1], [3, 1], [2, 1], [1, 1], [4, 4]],
  D: [[7, 2], [7, 1], [6, 1], [5, 1], [4, 1], [5, 2], [6, 2], [6, 1], [5, 1], [4, 1], [3, 1], [4, 2], [5, 1], [4, 1], [3, 1], [2, 1], [3, 1], [2, 1], [1, 1], [-1, 1], [0, 3], [0, 1], [0, 4]],
};
const FORM = ['A', 'C', 'B', 'D', 'A', 'C'], MODES = [[0, 2, 3, 5, 7, 9, 10], [0, 1, 3, 5, 7, 8, 10], [0, 2, 4, 5, 7, 9, 10], [0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 9, 10], [0, 2, 4, 5, 7, 9, 11]];
const SCORE = (() => { const ev = []; let t = 0; for (const p of FORM) for (const [d, l] of TUNE[p]) { ev.push([t / 2, d, l / 2, p]); t += l; } return { ev, len: t / 2 }; })();

class Sound {
  constructor() {
    this.r = rngFrom(311); this.mode = 0; this.off = new URLSearchParams(location.search).has('mute'); /* ?mute hangs it silent */ this.play = false; this.raw = {}; const r = this.r, S = SYNTH;
    this.jobs = [
      ['hut', () => S.crowd(r, { len: .2, tail: .1, stop: .2, vowel: [[0, 640, 1190, 2390], [.2, 600, 1240, 2450]] })], ['bell', () => S.bell()],
      ['hut2', () => S.crowd(r, { len: .2, tail: .1, stop: .2, voices: 34, vowel: [[0, 660, 1190, 2390], [.2, 620, 1240, 2450]] })],
      ['hike', () => S.crowd(r, { len: .52, tail: .12, stop: .52, voices: 40, drop: .74, vowel: [[0, 780, 1180, 2440], [.2, 780, 1200, 2440], [.46, 400, 2000, 2600], [.52, 360, 2100, 2700]] })],
      ['hup', () => S.crowd(r, { len: .15, tail: .06, stop: .15, voices: 20, pitch: [120, 330], vowel: [[0, 640, 1190, 2390], [.15, 560, 1050, 2350]] })],
      ['snow', () => [0, 1, 2].map(() => S.grit(r, .2, .06, .5, .05, .3))], ['mud', () => [0, 1].map(() => S.grit(r, .22, .01, .12, .05))], ['corn', () => [0, 1].map(() => S.grit(r, .3, .2, .8, .09, .5))], ['water', () => [0, 1].map(() => S.grit(r, .4, .03, .3, .11, .6))], ['ice', () => [0, 1].map(() => S.knock(r, .18, [[620, .6], [1130, .5], [2270, .3]], .03))],
      ['thud', () => S.knock(r, .4, [[58, 1], [91, .5], [140, .25]], .09)], ['drum', () => S.knock(r, .5, [[74, 1], [118, .4], [205, .18]], .12)], ['creak', () => [0, 1, 2].map(() => S.creak(r))], ['caw', () => [0, 1].map(() => S.caw(r))], ['bark', () => S.bark(r)], ['hall', () => S.hall(r)],
    ];
    const tick = () => { if (this.job()) setTimeout(tick, 60); }; setTimeout(tick, 900);
  }
  job() { const j = this.jobs.shift(); if (j) this.raw[j[0]] = j[1](); return this.jobs.length; }
  make() { while (this.jobs.length) this.job(); return this.raw; } // whatever is left when somebody clicks early
  wake() { if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { this.attach(new C()); } catch { this.ctx = null; } }
  attach(ctx) {
    this.ctx = ctx; const raw = this.make(), load = a => { const b = ctx.createBuffer(1, a.length, RATE); b.copyToChannel(a, 0); return b; }; this.b = {}; for (const k in raw) if (k !== 'hall') this.b[k] = Array.isArray(raw[k]) ? raw[k].map(load) : load(raw[k]);
    const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    this.master = G(this.off ? 0 : .62); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .16; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08; comp.connect(this.master); this.master.connect(lim); lim.connect(ctx.destination);
    const hall = ctx.createBuffer(2, raw.hall[0].length, RATE); hall.copyToChannel(raw.hall[0], 0); hall.copyToChannel(raw.hall[1], 1); const conv = ctx.createConvolver(); conv.buffer = hall; this.wet = G(.5, conv); conv.connect(comp);
    this.glass = ctx.createBiquadFilter(); this.glass.type = 'lowpass'; this.glass.frequency.value = 900; this.glass.Q.value = .4; this.glass.connect(comp); this.glass.connect(this.wet); // the varnish between you and the town
    this.world = G(1, this.glass); this.band = G(0, this.glass); this.front = G(1, comp); this.front.connect(this.wet);
    // wind
    const nb = ctx.createBuffer(1, RATE * 4, RATE), nd = nb.getChannelData(0); let l = 0; for (let i = 0; i < nd.length; i++) { l += ((this.r() * 2 - 1) - l) * .2; nd[i] = l * 2; } const w = ctx.createBufferSource(); w.buffer = nb; w.loop = true; this.windF = ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 420; this.windF.Q.value = .9; this.windG = G(.1, this.world); w.connect(this.windF); this.windF.connect(this.windG); w.start(); this.noise = nb;
    // hurdy-gurdy drone: three strings through a wooden box, with the trompette buzzing on the beat
    this.gurdy = G(0, this.band); const box = ctx.createBiquadFilter(), box2 = ctx.createBiquadFilter(); box.type = box2.type = 'peaking'; box.frequency.value = 480; box.gain.value = 9; box.Q.value = 1.4; box2.frequency.value = 1500; box2.gain.value = 6; box2.Q.value = 1.8; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; box.connect(box2); box2.connect(lp); lp.connect(this.gurdy);
    for (const [f, g] of [[73.42, .5], [110, .36], [146.83, .34], [147.3, .2]]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const q = G(g * .3, box); o.connect(q); o.start(); } this.buzz = G(0, box2); const bz = ctx.createOscillator(); bz.type = 'sawtooth'; bz.frequency.value = 220.4; const sh = ctx.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 9) * (.7 + .3 * Math.sign(x)); } sh.curve = cv; bz.connect(sh); sh.connect(this.buzz); bz.start();
    this.next = null; this.ready = true;
  }
  shot(buf, gain, { rate = 1, pan = 0, to = this.world, at = 0 } = {}) { const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = Array.isArray(buf) ? this.r.pick(buf) : buf; s.playbackRate.value = rate; g.gain.value = gain; p.pan.value = clamp(pan, -1, 1); s.connect(g); g.connect(p); p.connect(to); s.start(at || c.currentTime); }
  shout(k, n = 0) { if (!this.ready) return; const b = this.b; if (k === 'hut') this.shot(n === 2 ? b.hut2 : b.hut, n === 2 ? 1.05 : .8, { to: this.front }); else if (k === 'hike') { this.shot(b.hike, 1.35, { to: this.front }); this.shot(b.hike, .5, { to: this.front, rate: .84, at: this.ctx.currentTime + .03 }); this.shot(b.thud, 1.1, { to: this.front, at: this.ctx.currentTime + .12, rate: .8 }); } else this.shot(b.hup, .75, { to: this.front, rate: this.r.range(.96, 1.08) }); }
  music(on) { this.play = on; if (on) this.start = null; }
  season(n) { this.nextMode = n; }
  hang() { this.idle = 1.4; }
  pause(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }
  mute() { this.off = !this.off; if (this.master) this.master.gain.setTargetAtTime(this.off ? 0 : .62, this.ctx.currentTime, .05); }
  hz(deg, oct = 0) { const m = MODES[this.mode], o = Math.floor(deg / 7), d = ((deg % 7) + 7) % 7; return 293.66 * Math.pow(2, (m[d] + 12 * (o + oct)) / 12); }
  bell(f, at, g, pan = 0) { this.shot(this.b.bell, g, { rate: f / 523.25, at, pan, to: this.band2 || this.world }); }
  reed(f, at, len, g) { // shawm: two pulses squeezed through a throat
    const c = this.ctx, e = c.createGain(), a = c.createBiquadFilter(), b = c.createBiquadFilter(); a.type = b.type = 'peaking'; a.frequency.value = 1050; a.Q.value = 2; a.gain.value = 13; b.frequency.value = 2650; b.Q.value = 2.6; b.gain.value = 9; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 330; hp.connect(a); a.connect(b); b.connect(e); e.connect(this.band);
    e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(g, at + .018); e.gain.setTargetAtTime(g * .72, at + .03, .06); e.gain.setTargetAtTime(0, at + len * .86, .022); for (const d of [-5, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.setValueAtTime(d - 60, at); o.detune.linearRampToValueAtTime(d, at + .03); o.frequency.value = f; const v = c.createGain(); v.gain.value = .5; o.connect(v); v.connect(hp); o.start(at); o.stop(at + len + .15); }
  }
  // Called once per simulated frame: plays what happened and keeps the band a little ahead of the feet.
  frame(sim, cam, D, dt) {
    if (!this.ready) return; const c = this.ctx, now = c.currentTime, S = SEASONS[sim.season], open = 1 - D.frameT, ev = sim.events;
    this.glass.frequency.setTargetAtTime(mix(1000, 17000, open * open), now, .08); this.wet.gain.setTargetAtTime(mix(.5, .1, open), now, .2);
    const gale = Math.min(1, Math.hypot(...S.fall.v) / 30); this.windG.gain.setTargetAtTime(mix(.09, .3, gale) * (1 + .5 * Math.sin(sim.t * .6) * Math.sin(sim.t * .23)) * mix(.7, 1, open), now, .3); this.windF.frequency.setTargetAtTime(mix(380, 760, gale) * (1 + .35 * Math.sin(sim.t * .37)), now, .4);
    // footfalls: the loudest few of each frame
    const loud = []; for (const e of ev) { const dx = e.x - cam.eye[0], dy = (e.y || 0) - cam.eye[1], dz = e.z - cam.eye[2], d = Math.hypot(dx, dy, dz), pan = (dx * cam.right[0] + dz * cam.right[2]) / Math.max(12, d) * .9; loud.push([(e.type === 'step' ? .17 * Math.pow(e.w / 5, 1.1) * (e.k || 1) : e.type === 'thump' ? .8 * Math.pow(e.w / 5, .8) : .55) / (1 + d * .045), e, pan]); }
    loud.sort((a, b) => b[0] - a[0]); this.budget = Math.min(9, (this.budget ?? 9) + dt * 75);
    for (const [g, e, pan] of loud) { if (this.budget < 1 || g < .004) break; this.budget--; const b = this.b, heavy = clamp(6 / (e.w || 5), .45, 1.9);
      if (e.type === 'step') { this.shot(b.thud, g * 1.5, { rate: heavy * this.r.range(.85, 1.15), pan }); this.shot(b[e.surf] || b.mud, g * 1.1, { rate: Math.sqrt(heavy) * this.r.range(.85, 1.2), pan }); }
      else if (e.type === 'thump') { this.shot(b.thud, g * 1.6, { rate: heavy * .8, pan }); this.shot(b.creak, g * .5, { rate: this.r.range(.7, 1), pan }); }
      else if (e.type === 'caw') this.shot(b.caw, g * .8, { rate: this.r.range(.85, 1.15), pan }); else if (e.type === 'leap') { if (this.r() < .3) this.shot(b.creak, g * .5, { rate: 1.3, pan }); }
      else this.shot(b.creak, g * (e.type === 'rise' ? .8 : .6), { rate: heavy * this.r.range(.7, 1.15), pan }); }
    if (D.state !== 'hung' && D.act > 1.5 && this.r() < dt * .8) this.shot(this.b.bark, .12 * this.r.range(.4, 1), { rate: this.r.range(.8, 1.3), pan: this.r.range(-.7, .7) }); if (this.r() < dt * .12) { const p = this.r.range(-.8, .8), rt = this.r.range(.85, 1.1); for (let i = 0; i < 2 + this.r() * 2; i++) this.shot(this.b.caw, .07, { pan: p, rate: rt, at: now + i * .42 }); }
    // the band
    if (this.nextMode !== undefined && D.front && D.front.t > 1.4) { this.mode = this.nextMode; this.nextMode = undefined; } if (D.state === 'hung' && !this.play) this.mode = sim.season;
    this.band.gain.setTargetAtTime(this.play ? 1 : 0, now, this.play ? .1 : 1.3); const beat = sim.t / BEAT;
    if (this.play) {
      if (this.start === null) { this.start = Math.ceil(beat + 2); this.i = 0; this.lastBeat = Math.floor(beat); this.gurdy.gain.setTargetAtTime(.34, now + .4, .5); } const night = S.night > .5, ahead = .14 / BEAT;
      while (true) { const loop = Math.floor(this.i / SCORE.ev.length), e = SCORE.ev[this.i % SCORE.ev.length], b = this.start + loop * SCORE.len + e[0]; if (b > beat + ahead) break; const at = now + Math.max(.005, (b - beat) * BEAT), len = e[2] * BEAT, hi = e[3] === 'B' || e[3] === 'D'; this.i++; if (!night) this.reed(this.hz(e[1]), at, len, .135); if (night || hi || S.flower) this.bell(this.hz(e[1], 1), at, night ? .24 : .13, .25); if (e[0] % 4 === 0) this.bell(this.hz(e[1] > 3 ? 4 : 0), at, .15, -.3); }
      const nb = Math.floor(beat + ahead); while (this.lastBeat < nb) { this.lastBeat++; const at = now + Math.max(.005, (this.lastBeat - beat) * BEAT), k = ((this.lastBeat - this.start) % 4 + 4) % 4; if (this.lastBeat >= this.start - 1) { this.shot(this.b.drum, night ? .3 : k === 0 ? .75 : k === 2 ? .6 : .34, { at, to: this.band }); if (k === 3) this.shot(this.b.drum, .3, { at: at + BEAT / 2, to: this.band, rate: 1.2 }); if (!night) for (const [o, g] of k % 2 ? [[0, .05], [.5, .035]] : [[0, .07]]) { const q = at + o * BEAT; this.buzz.gain.setValueAtTime(0, q); this.buzz.gain.linearRampToValueAtTime(g, q + .012); this.buzz.gain.setTargetAtTime(0, q + .03, .045); } } }
    } else { this.gurdy.gain.setTargetAtTime(0, now, .8);
      if (D.state === 'hung' && !D.count) { this.idle = (this.idle ?? 2) - dt; if (this.idle < 0) { const ph = TUNE[this.r.pick(['A', 'B', 'C'])], from = this.r() < .5 ? 0 : 12, n = this.r() < .4 ? 11 : 7; let t = now + .05; for (let i = from; i < Math.min(ph.length, from + n); i++) { this.bell(this.hz(ph[i][0], 1), t, .3 * this.r.range(.8, 1), .1); t += ph[i][1] * BEAT * .62; } this.idle = t - now + this.r.range(5, 10); } }
    }
  }
}
