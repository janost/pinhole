// Paper noise that follows the leaf, and one small waltz that every spread plays on its own instruments.
let ac, out, wet, noise, rustle, rustleGain, rustleTone, on = true, step = 0, next = 0;
const beds = [];
const hz = n => 440 * 2 ** ((n - 69) / 12);
const N = s => { const m = /^([A-G])(b|#)?(\d)$/.exec(s); return { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === 'b' ? -1 : m[2] ? 1 : 0) + 12 * (+m[3] + 1); };

export function start() {
  if (ac) { ac.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  ac = new C(); const sr = ac.sampleRate;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(ac.destination);
  out = ac.createGain(); out.gain.value = on ? 1.45 : 0; out.connect(comp);
  const ir = ac.createBuffer(2, sr * 2.2, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; lp += ((Math.random() * 2 - 1) - lp) * (.5 - .4 * t); d[i] = lp * (1 - t) ** 3.2 * (i < 400 ? i / 400 : 1); } }
  const rev = ac.createConvolver(); rev.buffer = ir; wet = ac.createGain(); wet.gain.value = .55; wet.connect(rev); rev.connect(out);
  noise = ac.createBuffer(1, sr * 3, sr); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  // Card creaking: sparse clicks with a little body.
  const cr = ac.createBuffer(1, sr * 4, sr), d = cr.getChannelData(0); let env = 0, a = 0; for (let i = 0; i < d.length; i++) { if (Math.random() < .0011) env = Math.random() ** 2.2; env *= .994; a += ((Math.random() * 2 - 1) * env - a) * .6; d[i] = a * 1.6 + (Math.random() * 2 - 1) * .05; }
  rustle = ac.createBufferSource(); rustle.buffer = cr; rustle.loop = true; rustleTone = ac.createBiquadFilter(); rustleTone.type = 'bandpass'; rustleTone.frequency.value = 1700; rustleTone.Q.value = .5; rustleGain = ac.createGain(); rustleGain.gain.value = 0;
  rustle.connect(rustleTone).connect(rustleGain).connect(out); rustleGain.connect(wet); rustle.start();
  for (let i = 0; i < 7; i++) { const g = ac.createGain(); g.gain.value = 0; g.connect(out); const s = ac.createGain(); s.gain.value = .5; g.connect(s).connect(wet); beds.push(g); }
  water(beds[1]); next = ac.currentTime + .1;
}
export const mute = v => { on = !v; if (ac) out.gain.setTargetAtTime(on ? 1.45 : 0, ac.currentTime, .05); };
export const sleep = v => { if (ac) v ? ac.suspend() : ac.resume(); };

function water(dst) { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; const g = ac.createGain(); g.gain.value = .09; const l = ac.createOscillator(), m = ac.createGain(); l.frequency.value = .13; m.gain.value = .06; l.connect(m).connect(g.gain); const m2 = ac.createGain(); m2.gain.value = 260; l.connect(m2).connect(f.frequency); s.connect(f).connect(g).connect(dst); s.start(); l.start(); }
function tone(dst, t, f, type, a, d, v, bend = 0) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (bend) o.frequency.exponentialRampToValueAtTime(f * bend, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); o.connect(g).connect(dst); o.start(t); o.stop(t + a + d + .05); }
function hit(dst, t, f, q, d, v, type = 'bandpass') { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(b).connect(g).connect(dst); s.start(t, Math.random() * 2); s.stop(t + d + .02); }

const I = { // instruments: destination, time, midi note, velocity
  kalimba: (o, t, n, v) => { const f = hz(n); tone(o, t, f, 'sine', .003, .9, .24 * v); tone(o, t, f * 5.4, 'sine', .001, .09, .05 * v); tone(o, t, f * 2, 'sine', .002, .3, .05 * v); hit(o, t, 2200, 1, .02, .05 * v); },
  squeeze: (o, t, n, v) => { const f = hz(n); for (const k of [.997, 1.004]) { const s = ac.createOscillator(), b = ac.createBiquadFilter(), g = ac.createGain(); s.type = 'sawtooth'; s.frequency.value = f * k; b.type = 'lowpass'; b.frequency.value = 1100; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.085 * v, t + .06); g.gain.setValueAtTime(.085 * v, t + .3); g.gain.linearRampToValueAtTime(0, t + .52); s.connect(b).connect(g).connect(o); s.start(t); s.stop(t + .6); } },
  vibes: (o, t, n, v) => { const f = hz(n); tone(o, t, f, 'sine', .004, 1.7, .2 * v); tone(o, t, f * 4, 'sine', .002, .35, .05 * v); tone(o, t, f * 1.004, 'sine', .004, 1.7, .08 * v); },
  glass: (o, t, n, v) => { const f = hz(n); tone(o, t, f, 'triangle', .002, 1.6, .15 * v); tone(o, t, f * 3.01, 'sine', .001, .7, .035 * v); tone(o, t, f * 6.2, 'sine', .001, .2, .015 * v); },
  marimba: (o, t, n, v) => { const f = hz(n); tone(o, t, f, 'sine', .003, .5, .34 * v); tone(o, t, f * 3.9, 'sine', .001, .07, .07 * v); hit(o, t, 900, 1, .02, .06 * v); },
  box: (o, t, n, v) => { const f = hz(n + 12); tone(o, t, f, 'sine', .001, 1.3, .2 * v); tone(o, t, f * 2.76, 'sine', .001, .4, .05 * v); hit(o, t, 5200, 2, .012, .03 * v); },
  tuba: (o, t, n, v) => { const f = hz(n), s = ac.createOscillator(), b = ac.createBiquadFilter(), g = ac.createGain(); s.type = 'sawtooth'; s.frequency.value = f; b.type = 'lowpass'; b.frequency.setValueAtTime(160, t); b.frequency.linearRampToValueAtTime(520, t + .05); b.frequency.linearRampToValueAtTime(200, t + .4); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.2 * v, t + .03); g.gain.exponentialRampToValueAtTime(.001, t + .5); s.connect(b).connect(g).connect(o); s.start(t); s.stop(t + .6); },
  pluck: (o, t, n, v) => { const f = hz(n); tone(o, t, f, 'triangle', .003, .7, .22 * v); tone(o, t, f * 2, 'sine', .002, .25, .05 * v); },
};
// Eight bars in three. Melody notes per beat pair, and the chord under them.
const TUNE = 'A4 - C5 F5 - C5|E5 - - C5 - -|D5 - A4 D5 - F5|D5 - - Bb4 - -|C5 - F4 A4 - C5|Bb4 - - G4 - Bb4|A4 - G4 E4 - G4|F4 - - - - -'.split('|').map(b => b.split(' ').map(n => n === '-' ? 0 : N(n)));
const CH = ['F2 A3 C4 F4', 'E2 G3 C4 Bb3', 'D2 A3 D4 F4', 'Bb1 Bb3 D4 F4', 'A1 A3 C4 F4', 'G1 Bb3 D4 G3', 'C2 G3 Bb3 E4', 'F1 A3 C4 F3'].map(c => c.split(' ').map(N));
const BAND = [
  { lead: 'kalimba', bass: 'pluck', chord: 'kalimba', tr: 0 }, { lead: 'squeeze', bass: 'tuba', chord: 'squeeze', tr: -3, minor: 1 }, { lead: 'vibes', bass: 'pluck', chord: 'vibes', tr: 2, swing: .06 },
  { lead: 'glass', bass: 'glass', chord: 'glass', tr: 9, sparse: 1 }, { lead: 'marimba', bass: 'marimba', chord: 'marimba', tr: -5 }, { lead: 'box', bass: null, chord: null, tr: 3, tick: 1 }, { lead: 'kalimba', bass: 'tuba', chord: 'pluck', tr: 0, all: 1 },
];
const levels = new Float32Array(7);
const EIGHTH = .25;

// Called every frame: how far each spread is open, and how fast the leaf is moving.
export function update(open, speed) {
  if (!ac || ac.state !== 'running') return;
  const now = ac.currentTime, s = Math.min(1, Math.abs(speed) * 1.1);
  rustleGain.gain.setTargetAtTime(s * .5, now, .04); rustleTone.frequency.setTargetAtTime(900 + 1900 * s, now, .08); rustle.playbackRate.setTargetAtTime(.6 + s * .9, now, .08);
  open.forEach((v, i) => { levels[i] = v; beds[i].gain.setTargetAtTime(v ** 3 * .62, now, .12); });
  while (next < now + .12) { if (next < now - .3) next = now; tick(next); next += EIGHTH; step++; }
}
function tick(t) {
  const bar = (step / 6 | 0) % 8, e = step % 6, twice = (step / 48 | 0) % 2;
  BAND.forEach((b, i) => {
    if (levels[i] < .3) return; const o = beds[i], tr = b.tr, key = n => b.minor && [2, 4, 9].includes(n % 12) ? n - 1 : n, T = t + (e % 2 && b.swing || 0) + Math.random() * .008;
    const m = key(TUNE[bar][e]), c = CH[bar];
    if (m && !(b.sparse && twice && e)) I[b.lead](o, T, m + tr, .85); if (b.all && m) { I.glass(o, T, m + 12, .8); I.box(o, T, m, .6); }
    if (b.sparse && Math.random() < .3) I.glass(o, T, [77, 81, 84, 88, 89, 93][Math.random() * 6 | 0] + tr - 9, .35);
    if (b.bass && e === 0) I[b.bass](o, T, key(c[0]) + tr + (b.bass === 'glass' ? 24 : 12), .8);
    if (b.chord && (e === 2 || e === 4)) for (const n of c.slice(1, b.all ? 4 : 3)) I[b.chord](o, T, key(n) + tr, .28);
    if (b.tick && e % 4 === (bar % 2 ? 2 : 0)) hit(o, t, (step / 4 | 0) % 2 ? 2600 : 3300, 9, .03, .5);
    if (i === 0 && Math.random() < .1) for (let k = 0, q = 2600 + Math.random() * 1500; k < 2 + Math.random() * 3; k++) tone(o, t + k * .09, q, 'sine', .01, .06, .02, 1.25);
    if (i === 1 && Math.random() < .035) tone(o, t, 900, 'sine', .04, .35, .03, .7);
    if (i === 2 && Math.random() < .02) for (const f of [415, 523]) tone(o, t, f, 'square', .02, .16, .008);
    if (i === 4 && e === 3 && bar % 2) hit(o, t, 700, 6, .06, .25);
  });
}
// A leaf lands.
export function land(v = 1) { if (!ac || ac.state !== 'running') return; const t = ac.currentTime; hit(out, t, 160, .7, .16, .8 * v, 'lowpass'); hit(wet, t, 420, .6, .1, .3 * v); hit(out, t, 2600, .5, .05, .1 * v); tone(out, t, 82, 'sine', .002, .16, .35 * v, .6); }
// The book shuts. The note is A flat.
export function shut(v = 1) { if (!ac || ac.state !== 'running') return; land(1.5 * v); const t = ac.currentTime + .02; for (const n of [32, 44]) I.tuba(out, t, n, .9 * v); I.marimba(wet, t, 56, .6 * v); }
