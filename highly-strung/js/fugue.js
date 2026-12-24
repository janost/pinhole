// Domenico Scarlatti, the Cat's Fugue (Sonata in G minor, K. 30, printed 1738), so called because the tune is said to be his cat Pulcinella walking up the
// harpsichord. The first thirty bars and the last fourteen, copied by hand from the old edition by Vincent d'Indy (Senart, Paris).
// One line is one bar of six quavers, the voices are divided by strokes. D5.3 lasts three quavers, a dash is a rest, and ~ goes on sounding.
const SCORE = `
G3.3 Bb3.3
Eb4.3 F#4.3
Bb4.3 C#5.3
D5 C5 Bb4 A4 G4 F#4
G4 G5 F5 E5 D5 C#5 / - Bb4 A4 G4 F4 E4
D5.3 -.3 / F4 E4 D4 ~D4 A4 F4 / D3.3 F3.3
D4 G4 Bb4 ~Bb4 A4 E5 / Bb3.3 C#4.3
~E5 D5 F5 ~F5 E5 D5 / F4.3 G#4.3
C#5.2 D5 G5.3 / A4 G4 F4 E4 D4 C#4
F5 B4 C5 D5 Eb5 F5 / D4 F4 Eb4 D4 C4 B3
Eb5.3 ~Eb5 D5 C5 / - G4 F#4 G4.3 / C4 Eb4 D4 C4 Bb3 A3
Bb4 A4 G4 ~G4 D4 Bb3 / G2.3 Bb2.3
G3 C4 Eb4 ~Eb4 D4 A4 / Eb3.3 F#3.3
~A4 G4 Bb4 ~Bb4 A4 G4 / Bb3.3 C#4.3
F#4.2 G4 C5.3 / D4 C4 Bb3 A3 G3 F#3
Bb4.3 ~Bb4 A4 G4 / - D4 C#4 D4.3 / G3 Bb3 A3 G3 F3 E3
F4 E4 D4 ~D4 A4 F4 / D2.3 F2.3
D4 G4 Bb4 ~Bb4 A4 E5 / Bb2.3 C#3.3
~E5 D5 F5 ~F5 E5 D5 / F3.3 G#3.3
C#5.2 D5 G5 F5 E5 / A3 G3 F3 E3 D3 C#3
F5.3 -.3 / - B4 C5 D5 Eb5 F5 / D3 D4 C4 B3 A3 G3
Eb5.3 -.3 / - F#4 G4 A4 Bb4 C5 / C3 C4 Bb3 A3 G3 F#3
Bb4 C#5 D5 E5 F#5 G5 / G3 G4 F#4 E4 D4 C#4
F#5 G5 A5 D5 G5 F#5 / -.4 G4 A4 / D3 D4 C4 Bb3.2 A3
G5.3 -.3 / Bb4 C5 D5 ~D5 D5 Bb4 / G3.3 Bb3.3
G4 C5 Eb5 ~Eb5 D5 F#4 / Eb4.3 C4.3
G4.3 Bb4.3 / Bb3 A3 G3 ~G3 G3 D4
Eb5.3 F#5.3 / C4 G3 Eb4 ~Eb4 D4 A4
Bb5.3 C#5.3 / ~A4 G4 Bb4 ~Bb4 A4 G4
D5 C5 Bb4 A4 G4 F#4 / F#4.2 G4 C4.2 D4
C5 Bb4 C5 D5 C5 Bb4 / F#4 G4 A4 Bb4 A4 G4 / D3.6 / D2.6 / -.5 G5
F#5 G5 A5 Bb5 A5 G5 / A4 Bb4 C5 D5 C5 Bb4 / D3.6 / D2.6
F#5 Eb5 D5 C5 Bb4 A4 / A4 G4 F#4 Eb4 D4 C4 / D3.6 / D2.6
G4.3 ~G4 E4 G4 / Bb3 A3 G3 C#4.3 / D3.6 / D2.6
F#4 A4 C5 B4 D5 F5 / D4.3 F4.3 / D3.3 D3.3 / D2.3 D2.3
C#5 E5 G5 F#5 A5 C6 / G4.3 C5.3 / D3.3 D3.3 / D2.3 D2.3
Bb5 F#5 G5 F#5 C#5 D5 / D5 C5 Bb4 A4 G4 F#4 / D3.3 D3.3 / D2.3 D2.3
Eb5 B4 C5 C5.3 / G4 F4 Eb4 F#4 G4 A4 / -.3 D4 E4 F#4 / D3.3 D3.3 / D2.3 D2.3
G5.3 ~G5 F5 Eb5 / Bb4 C5 D5 Eb5 D5 C5 / G4.6 / G3.3 ~G3.2 C4 / G2 A2 Bb2 C3.3
D5 C5 Bb4 ~Bb4 C5 A4 / Bb4 A4 G4 ~G4 A4 F#4 / G4 -.5 / D3.6 / -.3 D2.3
G4 G5 F5 ~F5 Eb5 D5 / -.2 Ab4 G4.2 F4 / G2.3 B2.3
~D5 B4 C5.4 / ~F4 D4 Eb4 ~Eb4 C4 Eb4 / Eb3.3 F#3.3 / G2.6
~C5 B4 A4 ~A4 G4 F#4 / D4.2 C4 B3.2 A3 / G3.6 / G2.6
G4.6 / D4.6 / B3.6 / G3.6 / D3.6 / G2.6`;

export const BAR = 6;
// [when, note, how long], in quavers and MIDI numbers, in the order in which they are played.
export const NOTES = [];
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, SIGN = { '': 0, '#': 1, b: -1 }, bars = SCORE.trim().split('\n'), last = [];
bars.forEach((bar, b) => bar.split(' / ').forEach((voice, v) => {
  let at = b * BAR; for (const word of voice.split(' ')) { const [, tie, name, sign, octave, n] = word.match(/^(~?)([A-G-])([#b]?)(\d?)(?:\.(\d))?$/), long = +(n || 1); if (tie) last[v][2] += long; else if (name !== '-') NOTES.push(last[v] = [at, 12 * (+octave + 1) + STEP[name] + SIGN[sign], long]); at += long; }
}));
NOTES.sort((a, b) => a[0] - b[0]);
export const LENGTH = bars.length * BAR;
