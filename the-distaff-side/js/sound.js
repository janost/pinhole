// One lullaby, sung all the way down the line in whatever voice each of them has.
import { track, sin, exp, min, max, clamp, mix, smooth, bump, random } from './maths.js';

const BEAT = 60 / 74, BAR = BEAT * 3, ROOT = 50; // D
const SCALE = [0, 2, 4, 5, 7, 9, 11], hz = (m) => 440 * 2 ** ((m - 69) / 12), degree = (d) => ROOT + 12 + SCALE[(d - 1) % 7] + 12 * Math.floor((d - 1) / 7);
// [degree, beats] by bar
const TUNE = [[[5, 2], [3, 1]], [[5, 2], [3, 1]], [[6, 1], [5, 1], [3, 1]], [[2, 3]], [[1, 2], [2, 1]], [[3, 2], [5, 1]], [[3, 1], [2, 2]], [[1, 3]], [[6, 2], [8, 1]], [[6, 2], [5, 1]], [[3, 1], [5, 1], [6, 1]], [[5, 3]], [[6, 1], [5, 1], [3, 1]], [[5, 2], [2, 1]], [[3, 1], [2, 1], [1, 1]], [[1, 3]]];
const CHORD = [[1, 5, 10], [1, 5, 10], [6, 10, 12], [5, 9, 11], [1, 5, 10], [3, 7, 10], [5, 9, 11], [1, 5, 8], [4, 8, 10], [1, 5, 10], [6, 10, 12], [5, 9, 11], [6, 8, 10], [2, 6, 11], [5, 9, 11], [1, 5, 8]];
const BASS = [1, 1, 6, 5, 1, 3, 5, 1, 4, 1, 6, 5, 6, 2, 5, 1].map((d) => ROOT - 12 + SCALE[d - 1]);

// The voices: octave, note length, two formants, slide, flutter (Hz, depth), breath, level, share of notes kept
const V = (oct, len, f1, f2, slide, flut, deep, breath, level, keep) => ({ oct, len, f1, f2, slide, flut, deep, breath, level, keep });
const voice = track([[0, V(0, 0.96, 420, 950, 0.02, 5, 0, 0.05, 1, 1)], [50, V(0, 0.96, 430, 900, 0.03, 5, 0, 0.08, 1, 1)], [90, V(0, 0.9, 480, 950, 0.06, 5, 0, 0.12, 0.95, 0.9)], [120, V(0, 0.75, 400, 700, 0.2, 6, 0, 0.12, 0.9, 0.8)], [148, V(0, 0.55, 420, 640, 0.6, 7, 0.1, 0.1, 0.9, 0.7)], [164, V(1, 0.4, 900, 1700, 0.5, 9, 0.2, 0.05, 0.55, 0.8)], [180, V(1, 0.3, 1200, 2400, 0.4, 14, 0.3, 0.05, 0.4, 0.8)], [195, V(2, 0.2, 2200, 4200, 0.3, 18, 0.2, 0.02, 0.24, 0.85)], [218, V(2, 0.2, 2200, 4200, 0.3, 18, 0.2, 0.02, 0.24, 0.8)], [232, V(0, 0.5, 520, 900, 0.3, 24, 0.7, 0.1, 0.75, 0.6)], [248, V(0, 0.4, 700, 1300, 0.2, 32, 0.9, 0.05, 0.6, 0.6)], [260, V(-1, 0.45, 600, 1150, 0.1, 28, 1, 0.05, 0.9, 0.55)], [272, V(0, 0.16, 500, 800, 1.4, 5, 0, 0, 0.7, 0.6)], [290, V(0, 0.14, 420, 700, 1.4, 5, 0, 0, 0.5, 0.4)], [302, V(0, 0.12, 400, 600, 1, 5, 0, 0, 0.25, 0.2)], [310, V(0, 0.1, 400, 600, 1, 5, 0, 0, 0, 0)], [400, V(0, 0.1, 400, 600, 1, 5, 0, 0, 0, 0)]], (t) => t);
const heart = track([[0, [64, 0.7]], [120, [72, 0.7]], [164, [120, 0.6]], [188, [420, 0.34]], [216, [420, 0.34]], [232, [110, 0.6]], [248, [60, 0.7]], [270, [44, 0.8]], [290, [32, 0.85]], [296.5, [26, 0.8]], [297.5, [26, 0]], [400, [26, 0]]], (t) => t);

export function sound() {
  const C = new (window.AudioContext || window.webkitAudioContext)(), out = C.createGain(), squash = C.createDynamicsCompressor(), hall = C.createConvolver(), wet = C.createGain(), veil = C.createBiquadFilter(), music = C.createGain(), r = random(5);
  out.gain.value = 0; squash.threshold.value = -16; squash.ratio.value = 3.5; veil.type = 'lowpass'; veil.frequency.value = 9000; veil.Q.value = 0.4; wet.gain.value = 0.5;
  music.connect(veil); veil.connect(squash); veil.connect(hall); hall.connect(wet); wet.connect(squash); squash.connect(out); out.connect(C.destination);
  { const n = C.sampleRate * 3 | 0, b = C.createBuffer(2, n, C.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { const t = i / n; low += ((r() * 2 - 1) - low) * mix(0.55, 0.1, t); d[i] = low * exp(-5 * t) * min(1, i / 300); } } hall.buffer = b; }
  const noise = (() => { const n = C.sampleRate * 5 | 0, b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = r() * 2 - 1; return b; })();
  const hiss = (type, f, q) => { const s = C.createBufferSource(), e = C.createBiquadFilter(), g = C.createGain(); s.buffer = noise; s.loop = true; e.type = type; e.frequency.value = f; e.Q.value = q; g.gain.value = 0; s.connect(e); e.connect(g); g.connect(squash); s.start(0, r() * 4); return { f: e.frequency, g: g.gain }; };
  const wind = hiss('bandpass', 380, 0.7), surf = hiss('lowpass', 900, 0.3), deep = hiss('lowpass', 150, 0.6), pull = hiss('bandpass', 2600, 1.4), blast = hiss('lowpass', 90, 0.7);
  const to = (p, v, k = 0.4) => p.setTargetAtTime(v, C.currentTime, k);

  // A held drone for the end of the line.
  const drone = C.createGain(); drone.gain.value = 0; drone.connect(music); for (const [f, g] of [[hz(ROOT - 12), 0.5], [hz(ROOT - 12) * 1.003, 0.4], [hz(ROOT - 5), 0.22], [hz(ROOT + 12) * 0.998, 0.09]]) { const o = C.createOscillator(), a = C.createGain(); o.frequency.value = f; a.gain.value = g; o.connect(a); a.connect(drone); o.start(); }

  function sing(t, midi, beats, v, gain, pan = 0, bend = 0) {
    const len = max(0.07, beats * BEAT * v.len), f = hz(midi) * 2 ** Math.round(v.oct), a = C.createGain(), b1 = C.createBiquadFilter(), b2 = C.createBiquadFilter(), low = C.createBiquadFilter(), mixer = C.createGain(), p = C.createStereoPanner(), stop = t + len + 0.5, parts = [];
    for (const [type, det, g] of [['sawtooth', -5, 0.3], ['sawtooth', 6, 0.3], ['sine', 0, 0.55]]) { const o = C.createOscillator(), e = C.createGain(); o.type = type; o.detune.value = det + bend; e.gain.value = g; o.frequency.setValueAtTime(f * 2 ** (-0.35 * v.slide), t); o.frequency.setTargetAtTime(f * 2 ** (v.slide > 0.9 ? 0.5 : 0), t, 0.03 + 0.12 * min(v.slide, 0.8)); o.connect(e); e.connect(type === 'sine' ? a : mixer); o.start(t); o.stop(stop); parts.push(o); }
    const vib = C.createOscillator(), vg = C.createGain(); vib.frequency.value = 5.2; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(v.len > 0.7 ? 13 : 4, t + min(len, 0.9)); vib.connect(vg); parts.forEach((o) => vg.connect(o.detune)); vib.start(t); vib.stop(stop);
    b1.type = b2.type = 'bandpass'; b1.frequency.value = v.f1; b1.Q.value = 3; b2.frequency.value = v.f2; b2.Q.value = 5; low.type = 'lowpass'; low.frequency.value = max(700, v.f2 * 1.8); const open = C.createGain(); open.gain.value = 2.2; mixer.connect(b1); mixer.connect(b2); b1.connect(low); b2.connect(open); open.connect(low); low.connect(a);
    if (v.breath > 0.01) { const s = C.createBufferSource(), e = C.createBiquadFilter(), g = C.createGain(); s.buffer = noise; e.type = 'bandpass'; e.frequency.value = v.f2 * 1.6; e.Q.value = 0.8; g.gain.value = v.breath * 0.5; s.connect(e); e.connect(g); g.connect(a); s.start(t, r() * 3, len + 0.4); }
    const env = C.createGain(), at = min(0.12, len * 0.3); env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(gain * v.level, t + at); env.gain.setTargetAtTime(gain * v.level * 0.75, t + at, 0.3); env.gain.setTargetAtTime(0, t + len, min(0.09, len * 0.4));
    if (v.deep > 0.02) { const o = C.createOscillator(), g = C.createGain(), am = C.createGain(); o.frequency.value = v.flut; g.gain.value = v.deep * 0.5; am.gain.value = 1 - v.deep * 0.5; o.connect(g); g.connect(am.gain); a.connect(am); am.connect(env); o.start(t); o.stop(stop); } else a.connect(env);
    p.pan.value = pan; env.connect(p); p.connect(music);
  }
  // A piano with felt between the hammers and the strings.
  function key(t, midi, vel, pan = 0) {
    const f = hz(midi), g = C.createGain(), p = C.createStereoPanner(), low = C.createBiquadFilter(), len = mix(3.2, 1.4, clamp((midi - 40) / 45)); low.type = 'lowpass'; low.frequency.setValueAtTime(500 + 1500 * vel, t); low.frequency.setTargetAtTime(420, t, 0.4);
    for (const [k, a] of [[1, 1], [2.001, 0.34], [3.004, 0.12], [4.01, 0.05]]) { const o = C.createOscillator(), e = C.createGain(); o.frequency.value = f * k; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a * 0.3, t + 0.012); e.gain.setTargetAtTime(0, t + 0.012, len / k / 3.2); o.connect(e); e.connect(low); o.start(t); o.stop(t + len * 1.6); }
    const s = C.createBufferSource(), e = C.createBiquadFilter(), n = C.createGain(); s.buffer = noise; e.type = 'lowpass'; e.frequency.value = 260; n.gain.setValueAtTime(0.32, t); n.gain.setTargetAtTime(0, t, 0.022); s.connect(e); e.connect(n); n.connect(low); s.start(t, r() * 4, 0.2);
    g.gain.value = vel; p.pan.value = pan; low.connect(g); g.connect(p); p.connect(music);
  }
  const thump = (t, g, f = 52) => { const o = C.createOscillator(), e = C.createGain(); o.frequency.setValueAtTime(f * 1.7, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.012); e.gain.setTargetAtTime(0, t + 0.02, 0.055); o.connect(e); e.connect(squash); o.start(t); o.stop(t + 0.5); };
  const chirp = (t, f, n, g, pan) => { for (let i = 0; i < n; i++) { const o = C.createOscillator(), e = C.createGain(), p = C.createStereoPanner(), at = t + i * 0.11; o.frequency.setValueAtTime(f * (1 + 0.2 * r()), at); o.frequency.exponentialRampToValueAtTime(f * (0.8 + 0.5 * r()), at + 0.07); e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(g, at + 0.012); e.gain.setTargetAtTime(0, at + 0.04, 0.018); p.pan.value = pan; o.connect(e); e.connect(p); p.connect(hall); p.connect(squash); o.start(at); o.stop(at + 0.25); } };

  let zero = C.currentTime + 0.15, bar = 0, beatAt = zero, state = { u: 1, full: 0 }, on = true;
  function tick() {
    const now = C.currentTime, u = state.u, v = voice(u), full = state.full; if (now > zero + (bar + 2) * BAR) { bar = Math.ceil((now - zero) / BAR); beatAt = max(beatAt, now); }
    while (zero + bar * BAR < now + 0.35) {
      const t = zero + bar * BAR, i = bar % 16, piano = max(full, 1 - smooth(20, 95, u) * 0.75 - smooth(170, 200, u) * 0.25, 0), c = CHORD[i]; let at = t, k = 0;
      for (const [d, beats] of TUNE[i]) { const keep = v.keep >= 1 || r() < v.keep || k === 0 && v.keep > 0.5; if (keep && v.level > 0.01) sing(at, degree(d), beats, v, 0.2, 0.12); if (full > 0.15) { sing(at, degree(d) - (i % 4 === 3 ? 5 : 4) + (d === 5 || d === 1 ? -1 : 0), beats, voice(30), 0.1 * full, -0.5); sing(at, degree(d) - 12, beats, voice(60), 0.12 * full, 0.5); } at += beats * BEAT; k++; }
      if (piano > 0.03) { key(t, BASS[i], 0.34 * piano, -0.2); c.forEach((d, j) => key(t + j * BEAT + 0.012, degree(d) - 12, (0.2 + 0.05 * r()) * piano, 0.1 * j)); if (full > 0.3) c.forEach((d, j) => key(t + (j + 0.5) * BEAT, degree(d), 0.16 * full, 0.3)); }
      if (full > 0.4) sing(t, BASS[i] + 12, 3, voice(110), 0.14 * full, 0);
      if (u < 52 || u > 78 && u < 176) if (r() < 0.55) chirp(t + r() * BAR, u < 52 ? 2600 + 1400 * r() : 1500 + 1800 * r(), 1 + r() * 4 | 0, 0.012, r() * 1.6 - 0.8);
      if (u > 176 && u < 186 || u > 193 && u < 226 || u > 240 && u < 252) for (let q = 0; q < 6; q++) chirp(t + q * BEAT / 2 + 0.05, 4300 + 200 * sin(q), 2, 0.004, 0.5 - q % 2);
      bar++;
    }
    const [bpm, loud] = heart(u); if (beatAt < now - 1) beatAt = now; while (beatAt < now + 0.3) { const g = loud * 0.34 * (0.55 + 0.45 * max(full, smooth(150, 290, u))); if (g > 0.01) { thump(beatAt, g); thump(beatAt + min(0.3, 18 / bpm), g * 0.6, 46); } beatAt += 60 / bpm; }
  }
  setInterval(() => { if (C.state === 'running') tick(); }, 60);
  return {
    get now() { return C.currentTime; }, get running() { return C.state === 'running'; }, BAR,
    // seconds until the tune comes round to the top of a phrase, at least `least` from now
    until(least) { let b = Math.ceil((C.currentTime + least - zero) / BAR); while (b % 8) b++; return { wait: zero + b * BAR - C.currentTime, bars: b }; },
    // Move the tune so that a phrase begins `wait` seconds from now.
    cue(wait) { const b = Math.ceil((C.currentTime - zero) / BAR + 1), want = Math.ceil(b / 8) * 8; bar = max(0, want - Math.floor(wait / BAR)); zero = C.currentTime + wait - want * BAR; },
    resume() { if (C.state !== 'running') C.resume(); to(out.gain, on ? 1.2 : 0, 0.5); },
    mute(m) { on = !m; to(out.gain, on ? 1.2 : 0, 0.1); },
    sleep(hidden) { if (hidden) C.suspend(); else if (on) C.resume(); },
    follow(u, speed, full, t) {
      state = { u, full }; const wetness = smooth(268, 273, u); to(veil.frequency, max(full * 7000, mix(9000, 900, wetness) * mix(1, 0.6, smooth(290, 330, u))), 0.3); to(wet.gain, 0.4 + 0.5 * smooth(130, 180, u) * (1 - smooth(222, 230, u)) + 0.7 * wetness, 0.5);
      to(wind.g, (0.018 + 0.09 * bump(56, 65, 78, 88, u) + 0.07 * bump(226, 231, 236, 242, u) + 0.05 * bump(180, 186, 192, 195, u)) * (1 + 0.5 * sin(t * 0.5)) * (1 - wetness)); to(wind.f, 380 + 170 * sin(t * 0.37)); to(surf.g, 0.14 * bump(244, 256, 266, 272, u) * (0.55 + 0.45 * sin(t * 0.8)) ** 1.5, 0.3); to(deep.g, 0.3 * wetness * (1 - 0.5 * smooth(310, 345, u))); to(drone.gain, 0.2 * smooth(296, 330, u) + 0.1 * full, 0.8);
      to(pull.g, 0.05 * clamp(speed / 14), 0.05); to(pull.f, 1800 + 90 * min(speed, 20) + 500 * sin(t * 40), 0.05); to(blast.g, 1.4 * bump(184, 187.5, 190, 193, u), 0.2);
    },
    squeeze(u, back) { const t = C.currentTime + 0.02, v = { ...voice(min(u, 270)), len: 0.9, keep: 1 }; v.level = max(v.level, 0.35); key(t, degree(back ? 8 : 5) - 12, 0.3); key(t + 0.05, degree(back ? 10 : 8), 0.24); if (u < 300) sing(t + 0.05, degree(back ? 8 : 5), 0.8, v, 0.24, 0, back ? 0 : 60); },
    boom() { const t = C.currentTime; thump(t, 0.9, 34); thump(t + 0.09, 0.7, 30); },
  };
}
