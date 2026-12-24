// What it sounds like: wind, bells, a lark, hooves, and a choir of sheep that knows one aria by Bach. All of it is made here, there are no recordings.
import { VOICES, BEATS } from './tune.js';

export const BEAT = 60 / 66;
const { random, min, max, exp, sin, PI, floor, abs } = Math, hz = key => 440 * 2 ** ((key - 69) / 12), pick = a => a[floor(random() * a.length)];

// One throat. It sings one note at a time and cannot hold it still, as sheep can't: loudness and pitch shake together.
class Throat {
  constructor(c, out, { size = 1, pan = 0, shake = 8, detune = 0, level = 1, dark = 1 }) {
    Object.assign(this, { c, size, shake, level }); const g = v => { const n = c.createGain(); n.gain.value = v; return n; };
    this.osc = c.createOscillator(); this.osc.type = 'sawtooth'; this.osc.detune.value = detune; this.osc2 = c.createOscillator(); this.osc2.type = 'square'; this.osc2.detune.value = detune - 7; const half = g(.35);
    this.lfo = c.createOscillator(); this.lfo.frequency.value = shake; this.lfo.type = 'triangle'; this.depth = g(0); this.bend = g(0); this.tremble = g(1); this.env = g(0); this.lfo.connect(this.depth).connect(this.tremble.gain); this.lfo.connect(this.bend); this.bend.connect(this.osc.detune); this.bend.connect(this.osc2.detune);
    this.osc.connect(this.tremble); this.osc2.connect(half).connect(this.tremble); this.forms = [[690, 6, 1], [1520, 8, .62], [2650, 9, .30], [240, 1.2, .22]].map(([f, q, v]) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f * size; b.Q.value = q; const n = g(v * (f > 1000 ? dark : 1)); this.tremble.connect(b).connect(n).connect(this.env); return b; });
    const p = c.createStereoPanner(); p.pan.value = pan; this.env.connect(p).connect(out); for (const o of [this.osc, this.osc2, this.lfo]) o.start(); this.pan = p; this.f = 0;
  }
  sing(t, f, d, v = 1) {
    const a = min(.05, d * .2), long = max(0, min(1, (d - .2) / .5)), e = this.env.gain, F = this.forms[0].frequency, open = 690 * this.size; for (const [o, k] of [[this.osc, 1], [this.osc2, 1]]) { o.frequency.setValueAtTime(f * (long > .1 ? .93 : .98), t); o.frequency.exponentialRampToValueAtTime(f * k, t + .05); o.frequency.setTargetAtTime(f * .985, t + d * .85, .05); }
    F.setValueAtTime(open * .52, t); F.exponentialRampToValueAtTime(open, t + .05 + .05 * long); this.lfo.frequency.setValueAtTime(this.shake * (1.08 - random() * .16), t);
    this.depth.gain.setValueAtTime(.05, t); this.depth.gain.linearRampToValueAtTime(.12 + .42 * long, t + .09 + .08 * long); this.bend.gain.setValueAtTime(4, t); this.bend.gain.linearRampToValueAtTime(8 + 26 * long, t + .16);
    e.cancelScheduledValues(t); e.setValueAtTime(0, t); e.linearRampToValueAtTime(v * this.level, t + a); e.setTargetAtTime(v * this.level * .72, t + a, .12); const end = t + max(d * .86, .07); e.setTargetAtTime(0, end, .028); return end + .2;
  }
  stop(t) { for (const o of [this.osc, this.osc2, this.lfo]) o.stop(t); }
  free(t) { this.stop(t); this.osc.onended = () => this.pan.disconnect(); }
}

// A wooden pipe, to carry the tune.
class Pipe {
  constructor(c, out, pan) { this.c = c; const n = c.createGain(); n.gain.value = 0; this.env = n; this.osc = c.createOscillator(); this.osc.setPeriodicWave(c.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0, 0]), new Float32Array([0, 1, .09, .16, .03, .04]))); const l = c.createOscillator(), d = c.createGain(); l.frequency.value = 4.9; d.gain.value = 7; l.connect(d).connect(this.osc.detune); const p = c.createStereoPanner(); p.pan.value = pan; this.osc.connect(n).connect(p).connect(out); this.osc.start(); l.start(); }
  sing(t, f, d, v) { this.osc.frequency.setValueAtTime(f * .985, t); this.osc.frequency.exponentialRampToValueAtTime(f, t + .03); const e = this.env.gain; e.setValueAtTime(0, t); e.linearRampToValueAtTime(v, t + .035); e.setTargetAtTime(v * .8, t + .04, .2); e.setTargetAtTime(0, t + max(.08, d * .9), .035); }
}

export class Sound {
  constructor() { this.on = false; this.quiet = false; this.ctx = null; this.beat = -1; this.playing = false; this.next = 0; }

  build(c) {
    this.ctx = c; const g = (v, to) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to); return n; }, S = c.sampleRate;
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 5; limit.attack.value = .004; limit.release.value = .22; this.master = g(1, limit); limit.connect(c.destination); this.out = g(.82, this.master);
    // the air of a wide valley
    const len = 1.9, room = c.createBuffer(2, S * len, S); for (let k = 0; k < 2; k++) { const d = room.getChannelData(k); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / S; low += ((random() * 2 - 1) - low) * (.55 * exp(-t * 1.4) + .06); d[i] = low * exp(-t * 3.4) * (t < .012 ? t / .012 : 1); } } const air = c.createConvolver(); air.buffer = room; air.connect(this.out);
    this.music = g(0, this.out); const wet = g(.5, air); this.music.connect(wet); this.field = g(.9, this.out); this.field.connect(g(.35, air));
    this.bleats = g(1, this.music); this.lambs = [['one', -.45, -6], ['one', -.2, 8], ['two', .25, -9], ['two', .5, 5]].map(([part, pan, detune], k) => ({ part, late: .012 * (k % 2) + .004 * k, v: new Throat(c, this.bleats, { size: 1.16 + .05 * k, pan, shake: 9 + k * .6, detune, level: .26 }) }));
    this.pipes = { one: new Pipe(c, this.music, -.3), two: new Pipe(c, this.music, .3) }; this.ewes = [new Throat(c, this.bleats, { size: 1, pan: -.04, shake: 7.4, level: .50 }), new Throat(c, this.bleats, { size: .94, pan: .1, shake: 6.8, detune: 9, level: .28 })];
    this.rams = [new Throat(c, this.bleats, { size: .70, pan: -.12, shake: 6.2, level: .44, dark: .6 }), new Throat(c, this.bleats, { size: .64, pan: .16, shake: 5.7, detune: -11, level: .34, dark: .6 })];
    // noise, and hooves made of many small thumps
    const noise = c.createBuffer(1, S * 4, S), n = noise.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < n.length; i++) { const w = random() * 2 - 1; b0 = .997 * b0 + w * .099; b1 = .963 * b1 + w * .296; b2 = .57 * b2 + w * 1.05; n[i] = (b0 + b1 + b2 + w * .18) * .16; } for (let i = 0; i < 2000; i++) { const f = i / 2000; n[i] = n[i] * f + n[n.length - 2000 + i] * (1 - f); }
    const feet = c.createBuffer(2, S * 3, S); for (let k = 0; k < 2; k++) { const d = feet.getChannelData(k); for (let q = 0; q < 620; q++) { const at = floor(random() * d.length), f = 55 + random() * 110, v = (.2 + random() * .8) ** 2 * .16, l = S * .07; let low = 0; for (let i = 0; i < l; i++) { const t = i / S; low += ((random() * 2 - 1) - low) * .09; d[(at + i) % d.length] += v * exp(-t * 62) * (sin(2 * PI * f * t * (1 - t * 2)) + low * 2.4); } } }
    const loop = (buffer, to, rate = 1) => { const s = c.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(); return s; }, filter = (type, f, q, to) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; x.connect(to); return x; };
    this.wind = g(.1, this.field); this.gust = filter('bandpass', 420, .5, this.wind); loop(noise, this.gust, .7); this.hooves = g(0, this.field); this.ground = filter('lowpass', 900, .4, this.hooves); const deep = filter('highpass', 48, .5, this.ground); loop(feet, deep);
    this.cricket = g(0, this.field); const co = c.createOscillator(), ca = g(0, this.cricket), cl = c.createOscillator(), cm = c.createOscillator(), cg = g(.5, ca.gain), ch = g(.5, cg.gain); co.frequency.value = 4150; cl.frequency.value = 27; cl.type = 'square'; cm.frequency.value = 1.9; cm.type = 'square'; cl.connect(cg); cm.connect(ch); co.connect(ca); for (const o of [co, cl, cm]) o.start(); this.noise = noise; this.busy = 0; this.talk = c.currentTime + 1; this.lark = c.currentTime + 3; this.ring = c.currentTime + .4;
  }

  start() {
    if (this.quiet) return; if (!this.ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { this.build(new A({ latencyHint: 'interactive' })); } catch { return; } document.addEventListener('visibilitychange', () => { if (document.hidden) this.ctx.suspend(); else if (this.on) this.ctx.resume(); }); }
    if (!this.on) { this.on = true; this.ctx.resume(); this.master.gain.setTargetAtTime(1, this.ctx.currentTime, .08); this.onchange?.(true); if (this.wanted) this.play(this.wanted.at()); }
  }
  toggle() { if (this.on) { this.quiet = true; this.on = false; this.master.gain.setTargetAtTime(0, this.ctx.currentTime, .05); setTimeout(() => { if (!this.on) this.ctx.suspend(); }, 400); } else { this.quiet = false; this.start(); } return this.on; }

  // ---- the aria
  play(beat = 0) { const t0 = performance.now(); this.wanted = { at: () => beat + (performance.now() - t0) / 1000 / BEAT }; if (!this.on) return; const t = this.ctx.currentTime; this.playing = true; this.zero = t + .12 - beat * BEAT; this.done = beat - .01; this.music.gain.cancelScheduledValues(t); this.music.gain.setTargetAtTime(.9, t + .02, beat ? .5 : .15); }
  cut() { // like a needle lifted off, except for one lamb
    this.wanted = null; if (!this.on) return; const t = this.ctx.currentTime; if (this.playing) { this.playing = false; this.music.gain.cancelScheduledValues(t); this.music.gain.setTargetAtTime(0, t, .012); this.baa(t + .06, { f: hz(74), d: .42, size: 1.25, v: .30, pan: .4 }); } this.baa(t + 1.12, { f: hz(63), d: .5, size: 1, v: .16, pan: -.5, up: true });
  }
  schedule(until) {
    if (!this.playing) return; const upto = (until - this.zero) / BEAT; if (upto <= this.done) return; const from = this.done; this.done = upto;
    for (const part in VOICES) { const v = VOICES[part]; for (let r = max(0, floor(from / BEATS)); r <= floor(upto / BEATS); r++) for (let i = 0; i < v.length; i += 3) { const b = v[i] + r * BEATS; if (b <= from || b > upto) continue; const t = this.zero + b * BEAT + random() * .008, d = v[i + 2] * BEAT, f = hz(v[i + 1]), strong = v[i] % 2 === 0 ? 1.12 : 1;
      if (part === 'one' || part === 'two') { this.pipes[part].sing(t, f, d, .092 * strong); for (const l of this.lambs) if (l.part === part) l.v.sing(t + l.late, f / 2, d, .8 * strong); }
      else if (part === 'song') for (const [k, e] of this.ewes.entries()) e.sing(t + k * .018, f / 2, d, 1); else { for (const [k, m] of this.rams.entries()) m.sing(t + k * .01, f, d * .62, .8 * strong); this.pluck(t, f, .16 * strong); if (v[i] % 4 === 0) this.bell(t, 1, .035, .2); } } }
  }
  pluck(t, f, v) { const c = this.ctx, o = c.createOscillator(), e = c.createGain(), l = c.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = f; l.type = 'lowpass'; l.frequency.setValueAtTime(1600, t); l.frequency.exponentialRampToValueAtTime(240, t + .4); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v, t + .008); e.gain.exponentialRampToValueAtTime(.0004, t + .85); o.connect(l).connect(e).connect(this.music); o.start(t); o.stop(t + .9); }

  // ---- the field
  baa(t, { f = 260 + random() * 160, d = .5 + random() * .5, size = .9 + random() * .3, v = .12, pan = random() * 1.6 - .8, up = false } = {}) { const a = new Throat(this.ctx, this.field, { size, pan, shake: 6.5 + random() * 3.5 }); const e = a.sing(t, f, d, v); if (up) for (const o of [a.osc, a.osc2]) { o.frequency.cancelScheduledValues(t + .06); o.frequency.setValueAtTime(f, t + .06); o.frequency.linearRampToValueAtTime(f * 1.22, t + d); } a.free(e + .1); }
  bell(t, k = 1, v = .05, pan = random() * 1.4 - .7) { const c = this.ctx, p = c.createStereoPanner(), f0 = (k === 1 ? pick([466, 587, 698, 932]) : 420 + random() * 520); p.pan.value = pan; p.connect(k === 1 ? this.music : this.field); for (const [m, a, d] of [[1, 1, 1.1], [2.32, .5, .5], [3.9, .3, .3], [5.7, .14, .16]]) { const o = c.createOscillator(), e = c.createGain(); o.frequency.value = f0 * m; e.gain.setValueAtTime(v * a, t); e.gain.exponentialRampToValueAtTime(.0002, t + d); o.connect(e).connect(p); o.start(t); o.stop(t + d); if (m === 1) o.onended = () => setTimeout(() => p.disconnect(), 50); } }
  bark() {
    if (!this.on) return; const c = this.ctx; for (const [w, k] of [[0, 1], [.19, .82]]) { const t = c.currentTime + .01 + w, o = c.createOscillator(), n = c.createBufferSource(), e = c.createGain(), sum = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(330 * k, t); o.frequency.exponentialRampToValueAtTime(560 * k, t + .035); o.frequency.exponentialRampToValueAtTime(230 * k, t + .15); n.buffer = this.noise; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.62 * k, t + .012); e.gain.setTargetAtTime(0, t + .07, .03); n.connect(sum); o.connect(sum);
      for (const [f, q, v] of [[640, 3, 1], [1250, 4, .8], [2300, 4, .3]]) { const b = c.createBiquadFilter(), m = c.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; m.gain.value = v; sum.connect(b).connect(m).connect(e); } e.connect(this.field); o.start(t); n.start(t, random() * 2); o.stop(t + .3); n.stop(t + .3); o.onended = () => e.disconnect(); }
  }
  growl() { if (!this.on) return; const t = this.ctx.currentTime; for (const [f, w] of [[48, 0], [51, .05], [72, .1], [77, .22]]) { const a = new Throat(this.ctx, this.field, { size: .42 + f / 300, pan: random() - .5, shake: 17 + random() * 9, dark: .8 }); a.free(a.sing(t + w, f, 2.4, .34) + .2); } }
  hunt() { this.wanted = null; if (!this.on) return; this.chase = { t: this.ctx.currentTime + .8, n: 0 }; }
  graze() { this.chase = null; if (!this.on) return; const t = this.ctx.currentTime; for (let k = 0; k < 7; k++) this.baa(t + .1 + random() * 1.6, { v: .05 + random() * .09 }); }

  follow({ state, flock, dog, night = 0 }) { // once a frame
    if (!this.on) return; const c = this.ctx, t = c.currentTime; this.schedule(t + .22);
    const show = state === 'show', run = min(1, flock.moving * (show ? .5 : 1.5)), still = state === 'stare'; this.hooves.gain.setTargetAtTime(still ? 0 : run * (show ? .20 : 1.0), t, .12); this.ground.frequency.setTargetAtTime(500 + 1500 * run, t, .2); this.wind.gain.setTargetAtTime((still ? .20 : .11) + .05 * sin(t * .31) + .03 * sin(t * .83), t, .3); this.gust.frequency.setTargetAtTime(420 + 170 * sin(t * .23), t, .5); this.cricket.gain.setTargetAtTime(night * .012, t, .5);
    if (still) { this.talk = max(this.talk, t + 1.6); this.ring = t + 1; this.lark = max(this.lark, t + 3); return; }
    if (state === 'wolf') { if (this.chase && t > this.chase.t - .1) { const h = this.chase, k = h.n++, v = min(.34, .16 + k * .006), f = hz(33 + [0, 0, 1, 0, 0, 3, 2, 1][k % 8] + floor(k / 16)); for (const s of [.62, .5]) { const a = new Throat(c, this.field, { size: s, pan: s - .55, shake: 12, dark: .7 }); a.free(a.sing(h.t, f * (s < .6 ? 1 : 1.5), .26, v) + .1); } this.thump(h.t, f, .4); h.t += max(.235, .5 - k * .008); } return; }
    const fright = min(1, flock.alarm * 2.4); if (t > this.talk) { this.talk = t + (show ? 5 + random() * 8 : .16 + (1 - fright) * (.9 + random() * 3.2) + random() * .12); if (!show || random() < .3) this.baa(t + .02, { v: show ? .035 : .05 + random() * .10 + fright * .05, d: .35 + random() * .6 }); }
    if (t > this.ring) { this.ring = t + (.12 + random() * .9) / (.35 + run * 3); if (!show) this.bell(t + .01, 0, .008 + random() * .03 * (.4 + run)); }
    if (t > this.lark && !show && night < .1) { this.lark = t + 6 + random() * 9; const n = 14 + floor(random() * 22), p = random() * 1.6 - .8; for (let k = 0, at = t + .05; k < n; k++) { const o = c.createOscillator(), e = c.createGain(), q = c.createStereoPanner(), f = 2500 + random() * 1900, d = .035 + random() * .06; q.pan.value = p; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * (.8 + random() * .5), at + d); e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(.009, at + d * .3); e.gain.linearRampToValueAtTime(0, at + d); o.connect(e).connect(q).connect(this.field); o.start(at); o.stop(at + d + .01); at += d + .012 + random() * .05; } }
  }
  thump(t, f, v) { const c = this.ctx, o = c.createOscillator(), e = c.createGain(); o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f * .8, t + .12); e.gain.setValueAtTime(v, t); e.gain.exponentialRampToValueAtTime(.0004, t + .3); o.connect(e).connect(this.field); o.start(t); o.stop(t + .32); }
}
