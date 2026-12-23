// The same tune all day. A man whistles it by a fire at midnight, and every age after that plays it on whatever it has.
import { clamp, mix, smooth, random } from './gl.js';

// [beat, beats, note]; D is 62. Eight bars of four.
const TUNE = [[0, 1, 62], [1, 1, 65], [2, 1, 67], [3, 1, 69], [4, 1.5, 72], [5.5, .5, 69], [6, 2, 67], [8, 1, 65], [9, 1, 67], [10, .5, 69], [10.5, .5, 67], [11, 1, 65], [12, 3, 62],
  [16, 1, 69], [17, 1, 72], [18, 1, 74], [19, .5, 72], [19.5, .5, 69], [20, 1, 67], [21, 1, 69], [22, 2, 65], [24, 1, 67], [25, 1, 65], [26, 1, 64], [27, 1, 60], [28, 3, 62]];
const CHORDS = [[50, 57, 62, 65], [48, 55, 60, 64], [53, 57, 60, 65], [50, 57, 62, 65], [53, 57, 60, 65], [46, 53, 58, 62], [48, 55, 60, 64], [50, 57, 62, 65]];
// until what hour, beats a minute, and who is playing
const BANDS = [
  { to: 1.36, bpm: 84, lead: 'whistle' },
  { to: 4.3, bpm: 92, lead: 'reed', drone: 'reed', drum: 'walk' },
  { to: 6.2, bpm: 88, lead: 'reed', arp: 'lyre' },
  { to: 9.3, bpm: 100, lead: 'brass', low: 'brass', arp: 'lyre', drum: 'march' },
  { to: 11.1, bpm: 82, lead: 'reed', arp: 'lyre', thin: true },
  { to: 11.98, bpm: 72, lead: 'reed' },
  { to: 15.6, bpm: 62, lead: 'monks', oct: -12 },
  { to: 18.2, bpm: 66, lead: 'monks', oct: -12, fifth: true, drone: 'organ' },
  { to: 19.85, bpm: 98, lead: 'recorder', oct: 12, arp: 'lute', drum: 'walk' },
  { to: 20.86, bpm: 62, lead: 'choir', oct: 0, parts: 'choir' },
  { to: 22.1, bpm: 104, lead: 'strings', oct: 0, arp: 'harpsichord', low: 'cello' },
  { to: 22.74, bpm: 96, lead: 'mandolin', oct: 0, oompah: 'lute' },
  { to: 23.245, bpm: 116, lead: 'accordion', oompah: 'accordion', low: 'bass' },
  { to: 23.297, bpm: 60 },
  { to: 23.74, bpm: 120, lead: 'vibes', oct: 0, walk: true, drum: 'brush', parts: 'pad', swing: true },
  { to: 24, bpm: 92, lead: 'vibes', oct: 0, parts: 'pad' },
  { to: 99, bpm: 80, lead: 'whistle', parts: 'pad', late: true },
];
// how hard they are working
const WORK = [[0, .05], [1.3, .45], [3, .6], [3.3, .9], [4.6, .5], [6.2, .7], [7, .9], [9.2, 1], [9.6, .25], [11, .1], [12, 0], [15.6, .1], [16.8, .5], [18, .3], [18.2, .2], [19.4, .8], [20.4, .9], [21.8, .6], [22.2, .3], [22.7, 1], [23.23, 1], [23.25, 0], [23.3, 0], [23.32, 1], [24, .7], [25, 0]];
const between = (T, x) => { let i = 0; while (i < T.length - 2 && T[i + 1][0] < x) i++; const [a, u] = T[i], [b, v] = T[i + 1]; return mix(u, v, clamp((x - a) / (b - a))); };
// levels evened out by measuring each band on its own
const LEVEL = { brass: 1.35, monks: 1.3, recorder: 1.3, lute: 1.4, choir: 2, strings: 1.45, cello: 1.4, harpsichord: 1.4, mandolin: 1.4, accordion: 1.3, vibes: .68, pad: .85, bass: .8, whistle: .9, reed: .85 };
const hz = m => 440 * 2 ** ((m - 69) / 12);

export class Sound {
  constructor(ctx) { this.given = ctx; this.on = false; this.muted = false; this.r = random(12); this.plucks = new Map(); }
  get now() { return this.fake ?? this.c.currentTime; }
  start() {
    if (this.on) { this.c.resume?.(); return; }
    const A = globalThis.AudioContext || globalThis.webkitAudioContext; if (!this.given && !A) return;
    const c = this.c = this.given || new A(), G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    this.G = G; if (!this.given) c.resume?.();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .25; comp.connect(c.destination);
    this.master = G(0, comp); this.master.gain.setTargetAtTime(this.muted ? 0 : .9, this.now, .5);
    const ir = c.createBuffer(2, c.sampleRate * 3, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / c.sampleRate; l += ((this.r() * 2 - 1) - l) * mix(.75, .12, Math.min(1, t / 1.6)); d[i] = l * Math.exp(-t * 2.3) * Math.min(1, t * 60); } }
    const rev = c.createConvolver(); rev.buffer = ir; rev.connect(G(.55, this.master)); this.wet = G(1, rev);
    this.music = G(1, this.master); this.musicWet = G(.4, this.wet); this.music.connect(this.musicWet); this.air = G(1, this.master); this.site = G(1, this.master); this.site.connect(G(.22, this.wet));
    const nz = this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = nz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = this.r() * 2 - 1;
    // beds that run the whole day and are only ever turned up and down
    const bed = (type, f, q, hum) => { const s = c.createBufferSource(); s.buffer = nz; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = G(0, this.air); s.connect(b); if (hum) { const m = G(.5), o = c.createOscillator(), od = G(.5, m.gain); o.type = hum[1] || 'sine'; o.frequency.value = hum[0]; o.connect(od); o.start(); b.connect(m); m.connect(g); } else b.connect(g); s.start(0, this.r() * 3); return g; };
    this.beds = { wind: bed('lowpass', 260, .4, [.11]), crickets: bed('bandpass', 4600, 22, [13, 'square']), crickets2: bed('bandpass', 5200, 26, [17, 'square']), cicadas: bed('bandpass', 6100, 5, [47, 'triangle']), crowd: bed('bandpass', 520, .8, [.35]), fire: bed('highpass', 700, .3, [7.3]), roar: bed('lowpass', 150, .7), traffic: bed('lowpass', 210, .5, [.17]) };
    this.beat = 0; this.next = this.now + .35; this.band = null; this.on = true; this.last = null; this.tap = 0;
  }
  mute(m) { this.muted = m; if (this.on) this.master.gain.setTargetAtTime(m || this.quiet ? 0 : .9, this.now, .08); }
  hush(q) { this.quiet = q; if (this.on) { this.mute(this.muted); if (!this.given) q ? setTimeout(() => this.quiet && this.c.suspend?.(), 500) : this.c.resume?.(); } }

  // ---------- instruments ----------
  env(t, dur, v, a, rel, to, pan = 0) { const g = this.G(0); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, Math.max(t + a, t + dur)); g.gain.setTargetAtTime(0, Math.max(t + a, t + dur), rel / 3); if (pan) { const p = this.c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(to); } else g.connect(to); return g; }
  osc(type, f, t, end, to, det = 0) { const o = this.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  filt(type, f, q, to) { const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }
  hiss(t, dur, type, f, q, v, to = this.site, a = .002, pan = 0) { const s = this.c.createBufferSource(); s.buffer = this.noise; const g = this.G(0); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(1e-4, t + a + dur); const p = this.c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(to); s.connect(this.filt(type, f, q, g)); s.start(t, this.r() * 3, dur + a + .05); return g; }
  vib(o, t, end, rate, cents, wait = .2) { const l = this.c.createOscillator(), g = this.G(0, o.detune); l.frequency.value = rate; l.connect(g); g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(cents, t + wait, .15); l.start(t); l.stop(end); }
  pluck(t, m, v, damp, bright, to = this.music, pan = 0, len = 1.8) {
    const k = m + '/' + damp + '/' + bright; let b = this.plucks.get(k);
    if (!b) {                                                 // Karplus and Strong's string: a burst of noise going round a loop
      const sr = this.c.sampleRate, n = Math.floor(sr * len), P = sr / hz(m), N = Math.floor(P), fr = P - N, d = new Float32Array(n), r = random(m * 7 + 1); let l = 0; for (let i = 0; i < N; i++) { l += ((r() * 2 - 1) - l) * bright; d[i] = l; }
      let y = 0; for (let i = N + 1; i < n; i++) { const x = d[i - N] * (1 - fr) + d[i - N - 1] * fr; y = x * (1 - damp) + y * damp; d[i] = y * .9985; } let pk = 0; for (const x of d) pk = Math.max(pk, Math.abs(x)); for (let i = 0; i < n; i++) d[i] *= Math.min(1, (n - i) / 2000) / pk;
      b = this.c.createBuffer(1, n, sr); b.getChannelData(0).set(d); this.plucks.set(k, b);
    }
    const s = this.c.createBufferSource(); s.buffer = b; const g = this.G(v), p = this.c.createStereoPanner(); p.pan.value = pan; s.connect(g); g.connect(p); p.connect(to); s.start(t); return g;
  }
  voice(t, m, dur, v, F, n = 3, pan = 0, a = .22) {            // sung: a buzz through the shape of a mouth
    const end = t + dur + .9, g = this.env(t, dur, v, a, .5, this.music, pan), mix_ = this.G(1); for (const [f, q, w] of F) this.filt('bandpass', f, q, this.G(w, g)).gain, mix_.connect(this.filt('bandpass', f, q, this.G(w, g)));
    for (let i = 0; i < n; i++) { const o = this.osc('sawtooth', hz(m), t, end, mix_, (i - (n - 1) / 2) * 9 + this.r() * 4); this.vib(o, t, end, 4.6 + i * .5, 11, .3); }
  }
  play(who, t, m, dur, v = 1, pan = 0) {
    const f = hz(m), end = t + dur + .6; v *= LEVEL[who] ?? 1;
    if (who === 'whistle') { const g = this.env(t, dur * .92, .15 * v, .05, .12, this.music, pan), o = this.osc('sine', f * 2, t, end, g); if (this.slide) { o.frequency.setValueAtTime(this.slide * 2, t); o.frequency.exponentialRampToValueAtTime(f * 2, t + .07); } this.slide = f; this.vib(o, t, end, 5.6, 22, .22); this.hiss(t, dur * .9, 'bandpass', f * 2, 9, .05 * v, this.music, .04, pan); }
    else if (who === 'reed') { const g = this.env(t, dur * .9, .075 * v, .04, .12, this.music, pan), l = this.filt('lowpass', 2300, 1, g), b = this.filt('peaking', 1150, 2.4, l); b.gain.value = 11; this.osc('sawtooth', f, t, end, b); const o = this.osc('square', f, t, end, b, 7); this.vib(o, t, end, 5, 14); }
    else if (who === 'brass') { for (const d of [-7, 6]) { const g = this.env(t, dur * .86, .075 * v, .05, .16, this.music, pan + d * .02), l = this.filt('lowpass', 500, .8, g); l.frequency.setValueAtTime(260, t); l.frequency.linearRampToValueAtTime(1500 + 700 * v, t + .09); l.frequency.setTargetAtTime(900, t + .12, .2); this.osc('sawtooth', f, t, end, l, d); } }
    else if (who === 'lyre') this.pluck(t, m, .20 * v, .42, .5, this.music, pan);
    else if (who === 'lute') this.pluck(t, m, .22 * v, .30, .7, this.music, pan);
    else if (who === 'harpsichord') { this.pluck(t, m, .16 * v, .06, 1, this.music, pan, 1.4); this.pluck(t + .004, m + 12, .07 * v, .05, 1, this.music, pan, 1); }
    else if (who === 'mandolin') { for (let i = 0; i < Math.max(1, dur * 11); i++) this.pluck(t + i / 11, m, .13 * v * (i % 2 ? .75 : 1), .10, .95, this.music, pan, 1); }
    else if (who === 'monks') this.voice(t, m, dur * .95, .24 * v, [[430, 7, 1], [820, 8, .7], [2500, 9, .16]], 4, pan);
    else if (who === 'choir') this.voice(t, m, dur * .97, .15 * v, m > 64 ? [[720, 6, 1], [1180, 7, .55], [2900, 9, .22]] : [[520, 6, 1], [900, 7, .7], [2600, 9, .15]], 3, pan);
    else if (who === 'recorder') { const g = this.env(t, dur * .85, .085 * v, .03, .09, this.music, pan), o = this.osc('triangle', f, t, end, g); this.vib(o, t, end, 5.2, 9); this.osc('sine', f * 3, t, end, this.G(.10, g)); this.hiss(t, .06, 'bandpass', f * 2, 2, .05 * v, this.music, .01, pan); }
    else if (who === 'strings' || who === 'cello' || who === 'pad') { const pad = who === 'pad', g = this.env(t, dur, (pad ? .034 : .052) * v, pad ? .5 : .07, pad ? 1.1 : .2, this.music, pan), l = this.filt('lowpass', pad ? 900 : who === 'cello' ? 1100 : 2600, .5, g); for (const d of [-9, 0, 8]) { const o = this.osc('sawtooth', f, t, end + (pad ? 1 : 0), l, d); if (!pad) this.vib(o, t, end, 5.4 + d * .03, 12); } }
    else if (who === 'accordion') { const g = this.env(t, dur * .9, .052 * v, .03, .07, this.music, pan), l = this.filt('lowpass', 3200, .7, g); for (const [d, k] of [[-9, 1], [8, 1], [0, 2]]) this.osc('square', f * k, t, end, this.G(k === 2 ? .3 : .8, l), d); }
    else if (who === 'organ') { const g = this.env(t, dur, .05 * v, .3, .5, this.music, pan); for (const [k, w] of [[1, 1], [2, .6], [3, .25], [4, .3]]) this.osc('sine', f * k, t, end + .3, this.G(w, g), k); }
    else if (who === 'vibes') { for (const [k, w, q] of [[1, .15, 1.5], [4, .045, .35], [10, .012, .08]]) { const g = this.G(0, this.music); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(w * v, t + .004); g.gain.setTargetAtTime(0, t + .01, q * .5); this.osc('sine', f * k, t, t + q * 3, g); } }
    else if (who === 'bass') this.pluck(t, m, .42 * v, .55, .35, this.music, pan, 1.6);
  }
  drum(t, kind, v) {
    if (kind === 'skin') { const g = this.G(0, this.music); g.gain.setValueAtTime(.26 * v, t); g.gain.exponentialRampToValueAtTime(1e-4, t + .34); const o = this.osc('sine', 150, t, t + .4, g); o.frequency.exponentialRampToValueAtTime(74, t + .09); this.hiss(t, .05, 'bandpass', 900, .7, .10 * v, this.music); }
    else if (kind === 'rim') this.hiss(t, .035, 'bandpass', 2100, 1.4, .10 * v, this.music); else if (kind === 'brush') this.hiss(t, .13, 'highpass', 5200, .4, .035 * v, this.music, .02); else this.hiss(t, .3, 'highpass', 7600, .4, .022 * v, this.music);
  }
  bell(t, f, v, pan = 0, long = 5) { for (const [k, w, d] of [[.5, .55, 1], [1, .9, .8], [1.19, .55, .55], [1.5, .3, .45], [2, .8, .5], [2.74, .3, .3], [3, .25, .25], [4.07, .18, .14], [5.4, .1, .08]]) { const g = this.G(0), p = this.c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.site); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.10 * v * w, t + .004); g.gain.setTargetAtTime(0, t + .005, long * d * .3); this.osc('sine', f * k, t, t + long * d * 1.4 + .2, g); } }
  chisel(t, v, pan, modern) {
    if (modern && this.r() < .25) { for (let i = 0; i < 9; i++) this.hiss(t + i * .042, .03, 'bandpass', 1300, .8, .05 * v, this.site, .002, pan); return; }
    if (this.r() < .62) { const f = 2100 + this.r() * 1900; this.hiss(t, .022, 'bandpass', f * 1.3, 2, .12 * v, this.site, .001, pan); const g = this.env(t, .004, .022 * v, .001, .09, this.site, pan); this.osc('sine', f, t, t + .3, g); this.osc('sine', f * 1.52, t, t + .2, g); }
    else { this.hiss(t, .05, 'lowpass', 900, .9, .20 * v, this.site, .001, pan); const g = this.env(t, .01, .07 * v, .001, .10, this.site, pan); this.osc('sine', 190 + this.r() * 90, t, t + .25, g); }
  }

  // ---------- things that happen once ----------
  animal(t, f0, f1, dur, v, F, pan) { const g = this.env(t, dur * .7, v, dur * .15, dur * .4, this.site, pan), l = this.filt('bandpass', F, 1.6, g), o = this.osc('sawtooth', f0, t, t + dur + .3, l); o.frequency.linearRampToValueAtTime(f1, t + dur * .35); o.frequency.linearRampToValueAtTime(f0 * .86, t + dur); }
  bang(v = .6, pan = 0, fizz) { if (!this.on) return; const t = this.now + .28 + this.r() * .15; this.hiss(t, .9, 'lowpass', 240, .6, .55 * v, this.site, .003, pan); this.hiss(t, .08, 'bandpass', 900, .5, .22 * v, this.site, .001, pan); for (let i = 0; i < 9; i++) this.hiss(t + .35 + this.r() * 1.2, .03, 'highpass', 3600, .5, .03 * v, this.site, .001, pan); if (fizz) this.hiss(this.now, 1.5, 'bandpass', 2600, .7, .07 * v, this.site, .3, pan); }
  rewind() { if (!this.on) return; const t = this.now; const n = [...TUNE].reverse(); for (let i = 0; i < 74; i++) { const e = n[i % n.length], u = i / 74; this.pluck(t + .15 + 9.2 * (u - .10 * Math.sin(u * 6.283)), e[2] + (i % 3 ? 0 : 12), .10 * Math.sin(u * 3.14) + .03, .2, .8, this.music, Math.sin(i) * .5, 1); } this.hiss(t, 5, 'bandpass', 700, .5, .05, this.music, 4.5); this.band = null; }
  events(a, b) {
    const t = this.now + .05, hit = h => a < h && b >= h, R = this.r;
    for (let i = 1; i <= 24; i++) if (hit(i)) { if (i === 24) { for (let k = 0; k < 4; k++) this.bell(t + k * 1.5, 147, 1, 0, 7); } else if (i < 11) this.play('brass', t, 50, 1.3, .8, -.3); else this.bell(t, i < 19 ? 233 : i % 2 ? 196 : 175, .8, i % 2 ? .3 : -.3); }
    if (hit(3.128)) for (let i = 0; i < 15; i++) this.animal(t + i * .21 + R() * .14, 330 + R() * 130, 520 + R() * 150, .17 + R() * .1, .13, 1250, R() * 1.4 - .7);                       // the geese
    if (hit(15.16) || hit(14.5)) for (let i = 0; i < 2; i++) this.animal(t + 1 + i * 1.9, 104 + i * 17, 142 + i * 20, 1.4, .20, 420, i ? .4 : -.4);      // the cows
    if (hit(18.147)) { this.hiss(t, 3.4, 'lowpass', 90, .8, 1.1, this.site, .35); for (let i = 0; i < 12; i++) this.hiss(t + .5 + R() * 2, .3, 'lowpass', 340, .7, .3 * R(), this.site, .004, R() - .5); }
    if (hit(23.2585)) { const g = this.env(t, 3.4, .06, .9, 1.4, this.site), l = this.filt('lowpass', 1500, .6, g), o = this.osc('sawtooth', 150, t, t + 6.2, l); o.frequency.linearRampToValueAtTime(410, t + 2); o.frequency.linearRampToValueAtTime(330, t + 3.4); o.frequency.linearRampToValueAtTime(90, t + 5.6); }
    if (hit(22.62)) for (const m of [74, 77, 81]) this.play('organ', t + 1, m, .9, .5, .5);                                                             // a train
    if (hit(23.965)) for (let i = 0; i < 6; i++) { const g = this.env(t + .8 + i * .8, .32, .035, .005, .03, this.site, .35); this.osc('square', 1080, t + .8 + i * .8, t + 1.3 + i * .8, this.filt('lowpass', 2600, .6, g)); }   // something reversing
  }

  // ---------- called every frame ----------
  follow({ h, year, mode, night, dist, late }) {
    if (!this.on) return; const c = this.c, now = this.now, play = mode === 'play';
    if (play && this.last !== null && h > this.last && h - this.last < .2) this.events(this.last, h); this.last = play ? h : null;
    if (play !== this.was) { this.was = play; this.music.gain.setTargetAtTime(play || mode === 'back' ? 1 : 0, now, .25); this.site.gain.setTargetAtTime(play || mode === 'back' ? 1 : .25, now, .25); if (play) { this.next = Math.max(this.next, now + .12); } }
    if (this.tick && now - this.tick < .12) { if (!play) return; } else {
      this.tick = now; const near = clamp(1.15 - dist / 6000, .3, 1), day = 1 - night, B = (k, v) => this.beds[k].gain.setTargetAtTime(v, now, .5), burning = [[-390, -380], [64, 74], [410, 416], [1084, 1091], [1527, 1534], [1943.4, 1945]].reduce((s, [a, b]) => Math.max(s, smooth(a - .5, a + 1, year) * smooth(b, b - 3, year)), 0), town = year < 1870 ? 1 : .15;
      const people = between([[0, .02], [2, .25], [5.5, .45], [7.8, 1], [9.5, .75], [10.4, .3], [11.5, .06], [15, .05], [17.5, .2], [18.4, .1], [19.6, .35], [22, .5], [23, .9], [23.25, .5], [23.35, 1], [24, 1]], h);
      B('wind', .05 + .05 * (1 - people)); B('crickets', night * .030 * town * (1 - people * .5)); B('crickets2', night * .020 * town); B('cicadas', smooth(10.8, 12.4, h) * smooth(18.4, 16.8, h) * .030); B('crowd', people * near * (.05 + .05 * day)); B('fire', burning * .055 * near); B('roar', burning * .40 * near); B('traffic', smooth(1950, 1985, year) * .20 * near);
      if (play && h > 4.9 && h < 8.6 && this.r() < .30 * smooth(4.9, 6.2, h) * smooth(8.6, 7, h)) { const f = 2300 + this.r() * 2300, p = this.r() * 1.6 - .8, n = 2 + this.r() * 5 | 0; for (let i = 0; i < n; i++) { const t = now + .05 + i * .11, g = this.env(t, .03, .016, .012, .06, this.site, p), o = this.osc('sine', f * (1 + this.r() * .25), t, t + .16, g); o.frequency.exponentialRampToValueAtTime(f * (.8 + this.r() * .5), t + .09); } }
      if (play && year > 1956 && this.r() < .035) { const p = this.r() * 1.4 - .7, g = this.env(now + .05, .16 + this.r() * .3, .016, .01, .05, this.site, p); for (const f of [392, 494]) this.osc('square', f * (.9 + this.r() * .2), now + .05, now + .7, this.filt('lowpass', 1700, .7, g)); }
    }
    if (!play) { if (mode === 'stop') this.band = null; return; }
    // the band, an eighth note at a time
    if (this.next < now - .5) this.next = now + .05;
    while (this.next < now + .16) {
      const hh = late > 0 ? 50 : h; let b = this.band;
      if (!b || this.beat % 8 === 0) { const nb = BANDS.find(q => hh < q.to); if (nb !== b) { this.band = b = nb; this.beat = 0; this.slide = 0; } }
      const e = 30 / b.bpm, swing = b.swing && this.beat % 2 ? e * .28 : 0, t = this.next + swing, i = this.beat % 64, bar = i >> 3, q = i % 8, ch = CHORDS[bar], hum = () => (this.r() - .5) * .012, stop = b.late && late > 27;
      if (b.lead && !stop) for (const [bt, d, m] of TUNE) if (bt * 2 === i) {
        const o = b.oct || 0; this.play(b.lead, t + hum(), m + o, d * 2 * e, 1, 0); if (b.fifth) this.play(b.lead, t + hum(), m + o - 5, d * 2 * e, .75, .25); if (b.lead === 'vibes' && d > 1) this.play('vibes', t + e, m + o - 5, e, .5);
      }
      if (b.drone && q === 0) this.play(b.drone, t, b.drone === 'organ' ? 38 : 50, 8 * e, b.drone === 'organ' ? 1 : .32, -.3);
      if (b.low && q % 4 === 0) this.play(b.low, t, ch[0] - (b.low === 'brass' ? 0 : 12) + (q && b.low !== 'brass' ? 7 : 0), 3.4 * e, .7, -.15);
      if (b.arp && (!b.thin || q % 4 === 0 || this.r() < .2)) this.play(b.arp, t + hum(), ch[[0, 2, 3, 2, 1, 2, 3, 2][q]] + (b.arp === 'harpsichord' && q % 2 ? 12 : 0), e * 2, q % 4 ? .62 : .95, .3);
      if (b.parts && q === 0 && !stop) ch.forEach((m, k) => this.play(b.parts, t + k * .012, m - (b.parts === 'choir' && k === 0 ? 0 : 0), 7.7 * e, b.parts === 'choir' ? .5 : 1, (k - 1.5) * .35));
      if (b.oompah && q % 4 === 2) for (const m of ch.slice(1)) this.play(b.oompah, t + hum(), m, e * .8, .55, .2); if (b.oompah === 'lute' && q % 4 === 0) this.play('lute', t, ch[0] - 12 + (q ? 7 : 0), e * 2, .9, -.2);
      if (b.walk && q % 2 === 0) this.play('bass', t, [ch[0] - 12, ch[0] - 8 + (bar % 2), ch[0] - 5, ch[0] - 3][q >> 1], e, .8, -.1);
      if (b.drum === 'walk') { if (q === 0 || q === 5) this.drum(t, 'skin', q ? .5 : .85); if (q === 3 || q === 6) this.drum(t, 'rim', .5); } else if (b.drum === 'march') { if (q % 4 === 0) this.drum(t, 'skin', 1); if (q % 4 === 2 || q === 7) this.drum(t, 'rim', .8); } else if (b.drum === 'brush') { if (q % 2 === 0) this.drum(t, 'hat', q % 4 ? 1.4 : .8); if (q % 4 === 2) this.drum(t, 'brush', 1); if (q % 4 === 3) this.drum(t, 'hat', .8); }
      // hammers keep time with it, more or less
      const w = late > 0 ? 0 : between(WORK, h), far = clamp(1.25 - dist / 3600, .22, 1); for (let k = 0; k < 2; k++) if (this.r() < w * (k ? .3 : .62)) this.chisel(t + k * e / 2 + hum() * 2, (.35 + this.r() * .65) * far, this.r() * 1.6 - .8, year > 1948);
      this.beat++; this.next += e;
    }
  }
}
