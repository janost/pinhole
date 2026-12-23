// Everything you hear is made here. Nothing plays before the first touch.
import { mix, clamp, smooth, rng } from './rig.js';

const hz = n => 440 * 2 ** ((n - 69) / 12);
// J. S. Bach, first cello suite, the opening of the prelude (about 1720). MIDI notes, sixteen to the bar
const G2 = 43, BARS = [[43, 50, 59, 57, 59, 50, 59, 50], [43, 50, 59, 57, 59, 50, 59, 50], [43, 52, 60, 59, 60, 52, 60, 52], [43, 52, 60, 59, 60, 52, 60, 52], [43, 54, 60, 59, 60, 54, 60, 54], [43, 54, 60, 59, 60, 54, 60, 54], [43, 55, 59, 57, 59, 55, 59, 55], [43, 55, 59, 57, 59, 55, 59, 54], [43, 52, 59, 57, 59, 55, 54, 55], [52, 55, 54, 55, 47, 50, 49, 47], [49, 55, 57, 55, 57, 55, 57, 55], [49, 55, 57, 55, 57, 55, 57, 55], [54, 57, 62, 61, 62, 57, 55, 57], [54, 57, 55, 57, 50, 54, 52, 50], [40, 47, 55, 54, 55, 47, 55, 47], [40, 47, 55, 54, 55, 47, 55, 47], [49, 50, 52, 50, 49, 47, 45, 55], [54, 52, 62, 61, 59, 57, 55, 54], [52, 50, 62, 57, 54, 57, 50, 52], [54, 57, 55, 54, 52, 50, 56, 53], [G2, 50, 59, 57, 59, 50, 59, 50], [G2, G2, G2, G2, G2, G2, G2, G2]].flat(), STEP = .232;
const CHIME = [[74, 71], [76, 72], [79, 74], [81, 78], [71, 67], [74, 67], [79, 71], [76, 67], [74, 79], [83, 79], [74, 67]];

export function sound() {
  let ac = null, out, wet, vol, muted = false, away = false; const o = {}; const R = rng(9);
  const noise = (sec, f) => { const b = ac.createBuffer(1, sec * ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = f(i / ac.sampleRate, i); return b; };
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; }, filt = (type, f, q, to) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }, loop = (buf, to, rate = 1) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(); return s; };
  const to = (p, v, t = .1) => { if (ac) p.setTargetAtTime(v, ac.currentTime, t); };
  function tone(f, at, len, v, { type = 'sine', a = .005, dest = out, send = .3, bend = 0, pan = 0 } = {}) { const s = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); s.type = type; s.frequency.setValueAtTime(f, at); if (bend) s.frequency.exponentialRampToValueAtTime(bend, at + len * .6); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + a); g.gain.exponentialRampToValueAtTime(v * .0008 + 1e-6, at + len); p.pan.value = pan; s.connect(g).connect(p); p.connect(dest); if (send) { const w = gain(send, wet); p.connect(w); } s.start(at); s.stop(at + len + .05); }
  const thump = (at, f, v, pan = 0) => { tone(f * 1.5, at, .16, v, { bend: f * .7, a: .012, send: .05, pan }); };
  function begin() {
    ac = new (window.AudioContext || window.webkitAudioContext)(); vol = gain(0, ac.destination); const lim = ac.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 6; lim.connect(vol); out = gain(.9, lim); const ir = ac.createBuffer(2, ac.sampleRate * 4.5, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / ac.sampleRate; lp += ((Math.random() * 2 - 1) - lp) * mix(.55, .06, clamp(t / 3)); d[i] = lp * Math.exp(-t * 1.25) * smooth(0, .02, t) * .5; } } const cv = ac.createConvolver(); cv.buffer = ir; cv.connect(gain(.8, lim)); wet = gain(1, cv);
    const white = noise(3, () => Math.random() * 2 - 1); o.white = white;
    o.belt = gain(0, out); loop(white, filt('bandpass', 260, .8, o.belt), .7); o.whirr = ac.createOscillator(); o.whirr.type = 'sawtooth'; o.whirr.frequency.value = 58; o.whirr.connect(filt('lowpass', 240, 1, gain(.35, o.belt))); o.whirr.start(); const room = gain(.012, out); loop(white, filt('lowpass', 420, .3, room), .5);
    // purring: a low rattle at 25 a second, in and out with the breath
    o.purr = gain(0, out); const pb = noise(2.4, (t, i) => { const k = (t * 25) % 1, b = .55 + .45 * Math.sin(t / 2.4 * Math.PI * 2); return (Math.exp(-k * 9) * Math.sin(k * 34) + (Math.random() - .5) * .25 * Math.exp(-k * 5)) * b * .6; }); loop(pb, filt('lowpass', 520, .6, o.purr));
    o.wings = gain(0, out); loop(noise(2, t => { let s = 0; for (let k = 0; k < 9; k++) s += Math.max(0, Math.sin(t * Math.PI * 2 * (9 + k * 1.5) + k * 2)) ** 6; return s * (Math.random() - .5) * .3; }), filt('bandpass', 1500, .5, o.wings));
    // a cabin full of hearts, each at its own pace
    { const sr = ac.sampleRate, n = sr * 8, b = ac.createBuffer(2, n, sr), L = b.getChannelData(0), Q = b.getChannelData(1); for (let p = 0; p < 110; p++) { const beats = 7 + Math.floor(R() * 5), ph = R(), pan = R(), f = 44 + R() * 26, v = .1 + R() * .12; for (let k = 0; k < beats; k++) for (const [d, a] of [[0, 1], [.2, .6]]) { const s0 = Math.floor((((k + ph) / beats + d * .11) % 1) * n); for (let i = 0; i < sr * .13; i++) { const t = i / sr, y = Math.sin(t * Math.PI * 2 * f * (1.3 - t * 2)) * Math.exp(-t * 26) * smooth(0, .008, t) * v * a, j = (s0 + i) % n; L[j] += y * (1 - pan); Q[j] += y * pan; } } } o.hearts = gain(0, out); loop(b, o.hearts); }
    o.jet = gain(0, out); loop(white, filt('lowpass', 300, .4, o.jet), .35); loop(white, filt('bandpass', 900, 3, gain(.12, o.jet)), .6);
    // the cello, heard through its case
    o.case = filt('lowpass', 900, .5, gain(.6, out)); o.case.connect(gain(.22, wet)); let c = o.case; for (const [f, g] of [[230, 5], [460, 4], [950, 3], [2300, -6]]) { const p = filt('peaking', f, 1.6, c); p.gain.value = g; c = p; } o.body = c; const N = 28, re = new Float32Array(N), im = new Float32Array(N); for (let i = 1; i < N; i++) im[i] = (1 / i) * (i % 2 ? 1 : .8) * Math.exp(-i * .035); o.wave = ac.createPeriodicWave(re, im);
    music(); setInterval(music, 700); o.vol = muted ? 0 : .85; vol.gain.setTargetAtTime(o.vol, ac.currentTime, .6);
  }
  // slow music: seven long notes, each on a loop of its own length, so they never line up the same way twice
  const VOICES = [[43, 27.3, 1], [50, 21.7, 6], [55, 17.9, 0], [59, 23.1, 9], [62, 19.4, 3.5], [66, 29.8, 13], [69, 25.6, 17], [74, 33.2, 8]].map(v => ({ n: v[0], every: v[1], next: v[2] })); let level = .5;
  function music() { if (!ac || away) return; const now = ac.currentTime; for (const v of VOICES) { v.at ??= now + v.next + .1; if (v.at < now - 1) v.at = now + v.next * .5; while (v.at < now + 1.5) { if (level > .02) for (const d of [-3, 4]) { const s = ac.createOscillator(), g = ac.createGain(), f = filt('lowpass', 700 + 500 * level, .4, g), L = 9 + R() * 3; s.type = 'triangle'; s.frequency.value = hz(v.n); s.detune.value = d; s.connect(f); g.gain.setValueAtTime(0, v.at); g.gain.linearRampToValueAtTime(.05 * level * (v.n > 65 ? .6 : 1), v.at + 2.6); g.gain.setTargetAtTime(0, v.at + 4, 2.2); g.connect(wet); g.connect(gain(.35, out)); s.start(v.at); s.stop(v.at + L + 4); } v.at += v.every; } } }
  function note(n, at, i) { // one bowed note; the last bar is a single long one
    const end = i >= BARS.length - 8; if (end && i > BARS.length - 8) return; const f = hz(n), len = end ? STEP * 7 : STEP * (n < 45 ? 2.2 : 1), v = .17 * (i % 8 ? 1 : 1.15) * (n < 50 ? 1.1 : .9), osc = ac.createOscillator(), g = ac.createGain(), vib = ac.createOscillator(); osc.setPeriodicWave(o.wave); osc.frequency.value = f; vib.frequency.value = 5.3; vib.connect(gain(f * .0045, osc.frequency));
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + (i % 4 ? .035 : .06)); g.gain.setTargetAtTime(v * .7, at + .07, .1); g.gain.setTargetAtTime(0, at + len, .07); osc.connect(g).connect(o.body); for (const x of [osc, vib]) { x.start(at); x.stop(at + len + .6); }
  }
  const live = () => ac && ac.state === 'running'; let step = 0, last = {}, spoken = 0;
  const crossed = (key, u, at) => { const p = last[key]; last[key] = u; return p !== undefined && (p <= u ? p < at && at <= u : p < at || at <= u); };
  return {
    start() { if (!ac) begin(); if (ac.state === 'suspended' && !away) ac.resume(); }, mute(v) { muted = v; if (ac) vol.gain.setTargetAtTime(v ? 0 : .85, ac.currentTime, .08); }, hidden(v) { away = v; if (ac) v ? ac.suspend() : ac.resume(); },
    belt(s) { if (!ac) return; to(o.belt.gain, clamp(s * 5) * .1, .12); to(o.whirr.frequency, 40 + clamp(s, 0, 1.2) * 34, .15); },
    leave(a, b) { if (!ac) return; to(o.purr.gain, 0, .3); to(o.wings.gain, 0, .8); level = b === 5 ? 0 : b >= 9 ? 1.5 : b === 8 ? 1 : b === 7 ? .35 : .55; to(o.hearts.gain, b === 9 ? .5 : b === 8 ? .16 : b === 10 ? .1 : 0, 2.2); to(o.jet.gain, b === 9 ? .16 : b === 8 ? .07 : 0, b === 10 ? 1.2 : 2.5); if (b === 10) level = .5; },
    arrive(i) { if (!ac) return; const t = ac.currentTime; if (i < 8) { tone(92, t, .22, .3, { bend: 48, send: .1 }); const s = ac.createBufferSource(), g = gain(.06, out); s.buffer = o.white; s.connect(filt('lowpass', 500, .5, g)); g.gain.setTargetAtTime(0, t + .01, .04); s.start(t, 0, .3); } if (i !== 9 && i !== 10) this.chime(i, .25); },
    chime(i, d = 0) { if (!ac) return; CHIME[i].forEach((n, k) => { const t = ac.currentTime + d + k * .42, f = hz(n); tone(f, t, 2.2, .085, { send: .7, a: .004 }); tone(f * 3.01, t, .5, .014, { send: .5 }); tone(f * .5, t, 1.6, .03, { send: .4 }); }); },
    word() { if (!ac) return; const t = ac.currentTime; tone(1250, t, .035, .012, { send: .1 }); }, found() { if (!ac || ac.currentTime - spoken < .15) return; spoken = ac.currentTime; tone(1960, spoken, .07, .022, { type: 'square', send: .08 }); tone(1960, spoken + .11, .07, .022, { type: 'square', send: .08 }); }, key(k) { if (!ac) return; tone([660, 780, 930, 520][k], ac.currentTime, .08, .05, { type: 'triangle', send: .1 }); },
    lamp() { if (!ac) return; const t = ac.currentTime; tone(120, t, .12, .25, { type: 'square', bend: 60, send: .4 }); tone(2400, t, .05, .05, { send: .3 }); this.chime(10, .7); },
    bell() { if (!ac) return; const t = ac.currentTime; for (let r = 0; r < 2; r++) for (let k = 0; k < 9; k++) { const at = t + r * .55 + k * .042; tone(2093, at, .5, .03, { send: .35 }); tone(2093 * 2.76, at, .22, .012, { send: .3 }); } },
    purr(v) { if (ac) to(o.purr.gain, v * .55, .35); },
    // where the bow is, for the picture; and the notes, if there is anybody to hear them
    song(t, here) {
      const L = BARS.length, k = Math.floor(t / STEP), n = BARS[k % L], str = m => m >= 57 ? 3 : m >= 50 ? 2 : m >= 43 ? 1 : 0, s = str(n), u = (t / STEP / 4) % 1;
      if (!here) step = k + 1; else if (live()) { step = Math.max(step, k); for (; step * STEP < t + .3; step++) note(BARS[step % L], ac.currentTime + Math.max(0, step * STEP - t) + .02, step % L); }
      this.fin = mix(this.fin ?? .4, clamp((n - [36, 43, 50, 57][s]) / 7), .25); this.str = mix(this.str ?? 1, s, .3); return { bow: Math.floor(k / 4) % 2 ? mix(5.6, 1.4, u) : mix(1.4, 5.6, u), string: this.str, finger: this.fin };
    },
    tick(i, t) {
      if (!live()) return; const now = ac.currentTime;
      if (i === 0 && crossed('tick', (t * 4) % 1, .1)) tone(Math.floor(t * 4) % 2 ? 3100 : 2700, now, .03, .016, { type: 'triangle', send: .12 });
      if (i === 3) to(o.wings.gain, .2, .8);
      if (i === 6) { const b = t * 2.6 / Math.PI % 1; if (Math.sin(t * .22) > .45 && crossed('bell', b, .5)) for (const [m, v, d] of [[1, .05, 4], [2.02, .03, 2.6], [2.42, .022, 2], [2.98, .014, 1.4], [.5, .03, 4]]) tone(622 * m, now, d, v, { send: .6 }); }
      if (i === 7) { const a = (t * 78 / 60) % 1, b = (t * 142 / 60) % 1; if (crossed('m1', a, .08)) thump(now, 52, .5); if (crossed('m2', a, .3)) thump(now, 60, .32); if (crossed('b1', b, .08)) thump(now, 104, .16, .15); if (crossed('b2', b, .3)) thump(now, 118, .1, .15); }
    },
  };
}
