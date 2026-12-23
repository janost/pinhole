import { NL, EMIT_W, EMIT_ROWS, EMIT_RATE } from './shaders.js';

export const EMIT_LEN = EMIT_W * EMIT_ROWS;
export const T_END = EMIT_LEN / EMIT_RATE;

// The evening, in seconds after the switch. Light is the only thing that runs late.
export const CUE = { on: 0, hats: 31.6, lamp: 40, walk: 57, train: 88, run: 107, brolly: 136, sun: 136 + 24 * 2.1, normal: 136 + 44 * 2.1, end: 136 + 44 * 2.1 + 14 };
export const BEAT = .7, BAR = BEAT * 3;

const PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = n => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(n); return PITCH[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1); };

// A slow waltz in G minor that finds G major when the sun comes up. One entry per bar: bass, chord, tune (note:beats).
const TUNE = `
G2|Bb3 D4 G4|D5:2 G5:1
F#2|Bb3 D4 F#4|F#5:2 D5:1
F2|Bb3 D4 G4|F5:2 D5:1
E2|G3 C4 E4|E5:3
Eb2|G3 Bb3 Eb4|Eb5:1 G5:1 Bb5:1
D2|F3 Bb3 D4|Bb5:2 F5:1
C2|G3 Bb3 Eb4|Eb5:1 D5:1 C5:1
D2|F#3 A3 C4|D5:3
G2|Bb3 D4 G4|D5:2 G5:1
G2|B3 D4 F4|B5:2 G5:1
C3|G3 C4 Eb4|C6:2 Bb5:1
F2|A3 C4 Eb4|A5:2 F5:1
Bb2|D4 F4 A4|Bb5:1 A5:1 F5:1
Eb2|G3 Bb3 D4|G5:2 Eb5:1
A2|G3 C4 Eb4|C5:1 Eb5:1 G5:1
D2|F#3 C4 Eb4|F#5:3
Eb2|G3 Bb3 Eb4|G5:1.5 Bb5:.5 Eb6:1
F2|A3 C4 F4|D6:2 C6:1
D2|F3 A3 D4|A5:1 F5:1 A5:1
G2|Bb3 D4 F4|Bb5:3
C2|G3 Bb3 Eb4|Eb5:1 G5:1 C6:1
F2|A3 Eb4 G4|Eb6:2 C6:1
Bb2|F3 Bb3 D4|D6:3
D2|F#3 A3 C4|C6:1 A5:1 F#5:1
G2|B3 D4 G4|D6:2 B5:1
F#2|A3 D4 F#4|A5:2 F#5:1
E2|G3 B3 E4|G5:2 E5:1
B1|F#3 B3 D4|D5:2 F#5:1
C2|G3 C4 E4|E5:1 G5:1 C6:1
B1|G3 D4 G4|B5:2 G5:1
A1|G3 C4 E4|A5:1 C6:1 E6:1
D2|F#3 C4 D4|D6:3
G2|B3 D4 G4|D6:2 G6:1
D#2|A3 B3 F#4|F#6:2 D#6:1
E2|G3 B3 E4|E6:2 B5:1
D2|G3 B3 F4|D6:2 F6:1
C2|G3 C4 E4|E6:1 G6:1 C6:1
C2|G3 C4 Eb4|Eb6:2 C6:1
D2|G3 B3 D4|D6:2 B5:1
D2|F#3 C4 E4|A5:1 C6:1 F#6:1
G1|G3 B3 D4|G6:3
G1|G3 B3 D4|B5:1 D6:1 G6:1
G1|G3 B3 D4|B6:3
G1|B3 D4 G4|G5:3`.trim().split('\n').map(l => {
  const [bass, chord, tune] = l.split('|');
  return { bass: midi(bass), chord: chord.split(' ').map(midi), tune: tune.split(' ').map(n => { const [p, d] = n.split(':'); return [midi(p), +d]; }) };
});

// Before the umbrellas go up the tune is only hinted at: [bar relative to the waltz, note, instrument weight].
const HINTS = [[-61, 'Bb4'], [-60, 'G4'], [-58, 'D5'], [-57, 'G5'], [-56, 'F#5'], [-55, 'D5'], [-53, 'F5'], [-52, 'D5'], [-51, 'E5'], [-48, 'Eb5'], [-47, 'G5'], [-46, 'Bb5'], [-44, 'A5'], [-43, 'F5'], [-41, 'Eb5'], [-40, 'D5'], [-39, 'C5'], [-37, 'D5'],
  [-34, 'D5'], [-33, 'G5'], [-32, 'B5'], [-31, 'G5'], [-29, 'C6'], [-28, 'Bb5'], [-27, 'A5'], [-25, 'F5'],
  [-9, 'D5'], [-8, 'G5'], [-7, 'F#5'], [-6, 'D5'], [-5, 'F5'], [-4, 'D5'], [-3, 'E5'], [-2, 'Eb5'], [-1, 'D5']];

// kind: hint | tune | bass | chord. t in seconds, d in seconds, m midi.
export const notes = [];
for (const [bar, n] of HINTS) { const t = CUE.brolly + bar * BAR; if (t > 6) notes.push({ kind: 'hint', t, d: BAR * 1.6, m: midi(n), v: .7 }); }
TUNE.forEach((b, i) => {
  const t = CUE.brolly + i * BAR, big = i >= 24 ? 1 : i >= 16 ? .8 : .6;
  notes.push({ kind: 'bass', t, d: BAR, m: b.bass, v: big });
  if (i < 42) for (const k of [1, 2]) b.chord.forEach((m, j) => notes.push({ kind: 'chord', t: t + k * BEAT, d: BEAT * .8, m, v: big * (k === 1 ? .8 : .6), first: j === 0, k }));
  let at = 0;
  for (const [m, d] of b.tune) { notes.push({ kind: 'tune', t: t + at * BEAT, d: d * BEAT, m, v: big }); at += d; }
});
export const bars = TUNE;

const GOLD = [1, .66, .30], CORAL = [1, .30, .13], AZURE = [.10, .42, 1.0], ROSE = [1, .36, .38], CREAM = [1, .82, .58];

export const baseLevel = t => .30 * (t > CUE.brolly - 4 ? .5 + .5 * Math.max(0, 1 - (t - CUE.brolly + 4) / 3) : 1) * (1 - .55 * Math.max(0, Math.min(1, (t - CUE.sun - 6) / 12)));

// What every lamp gives out at every moment, as a table the shaders read back through the delay.
export function emission() {
  const d = new Float32Array(EMIT_LEN * NL * 3), at = (k, i) => ((Math.floor(i / EMIT_W) * NL + k) * EMIT_W + i % EMIT_W) * 3;
  for (let i = 0; i < EMIT_LEN; i++) {
    const t = i / EMIT_RATE, e = baseLevel(t) + 3.0 * Math.exp(-t / .26);
    for (let k = 0; k < NL; k++) { const o = at(k, i); d[o] = GOLD[0] * e; d[o + 1] = GOLD[1] * e; d[o + 2] = GOLD[2] * e; }
  }
  const add = (k, t0, c, a, tau) => {
    // The front of a pulse is instant and the back is slow, which is what an airbrush does against a stencil.
    const i0 = Math.ceil(t0 * EMIT_RATE), n = Math.ceil(tau * 6 * EMIT_RATE);
    for (let j = 0; j < n && i0 + j < EMIT_LEN; j++) { const w = a * Math.exp(-j / EMIT_RATE / tau), o = at(k, i0 + j); d[o] += c[0] * w; d[o + 1] += c[1] * w; d[o + 2] += c[2] * w; }
  };
  for (const n of notes) {
    if (n.kind === 'hint') { const g = n.m % 3; for (let k = 0; k < NL; k++) if ((k < 12 ? [0, 2, 1, 0][k % 4] + (k >> 2) : k) % 3 === g) add(k, n.t, [CREAM, ROSE, GOLD][n.m % 3], 2.6, .24); }
    if (n.kind === 'bass') for (let k = 0; k < NL; k++) add(k, n.t, GOLD, 7.5 * n.v, .13);
    if (n.kind === 'chord' && n.first) for (let k = 0; k < NL; k++) if ((k + n.k) % 2) add(k, n.t, n.k === 1 ? CORAL : AZURE, 7.5 * n.v, .12);
    if (n.kind === 'tune') for (let k = 0; k < NL; k++) if ((k * 5 + n.m) % 9 === 0) add(k, n.t, CREAM, 4.5 * n.v, .2);
  }
  return d;
}
