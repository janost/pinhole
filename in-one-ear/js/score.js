// The tune. Bach wrote it in 1747 over a theme by Frederick the Great, and called it a canon "per tonos": every time round it ends one
// whole tone higher than it began. Notes are [beat, length, semitones above middle C]; one time round is 32 beats.
export const ROUND = 32;
const read = s => { let at = 0; return s.trim().split(/\s+/).flatMap(w => { const [n, d] = w.split(':'), a = at; at += +d; return n === '-' ? [] : [[a, +d, +n]]; }); };
export const KING = read('0:1.5 2:.5 3:.5 4:.5 5:.5 6:.5 7:2 8:1.25 5:.25 1:.25 0:.25 -1:1 -:2 7:2 6:2 5:2 4:2 3:2 2:1.5 1:.5 -2:.5 -3:.5 2:1 -:2 7:2 5:1 4:2');
export const CANON = read('-:.25 0:.25 3:.25 7:.25 12:2 10:.5 9:.5 10:1.25 4:.25 2:.25 4:.25 5:.25 0:.25 5:.25 7:.25 8:1.5 8:.5 7:.5 5:.5 3:1.25 5:.25 3:.25 2:.25 0:.5 1:.5 2:1 -:.5 3:.5 2:.5 0:.5 -1:.5 0:.25 -1:.25 0:.25 2:.25 0:.25 -2:.25 -3:.25 -5:.25 -3:.25 -2:.25 0:.25 -3:.25 -2:.25 0:.25 2:.5 12:1 10:.25 9:.25 10:.5 7:.5 4:.5 9:.25 7:.25 6:.5 7:.25 9:.25 10:.5 1:.5 2:1 -:1.5 2:.75 5:.25 4:.25 2:.25 1:.25 2:.25 4:.25 5:.25 7:.25 10:.25 9:.25 7:.25');

/** The notes that begin in the beats from a up to b, as { at, len, note, voice }. Voice 0 is the King's theme, 1 leads the canon, 2 answers four beats later and a fifth up. */
export function bach(a, b) {
  const out = [], run = (notes, voice, shift, up) => {
    for (let r = Math.floor((a - shift) / ROUND); r * ROUND + shift < b; r++) if (r >= 0) for (const [at, len, n] of notes) { const t = r * ROUND + shift + at; if (t >= a && t < b) out.push({ at: t, len, note: n + up + r * 2, voice }); }
  };
  run(KING, 0, 0, 0); run(CANON, 1, 0, 0); run(CANON, 2, 4, 7); return out;
}
/** A tune the visitor made, as a round: `tune` is { notes: [[beat, length, note]], beats }. It also goes up a tone every time. */
export function round(tune, a, b) {
  const out = [], B = tune.beats;
  for (const [voice, shift, up] of [[0, 0, 0], [1, B / 2, 12], [2, B * 1.5, 7]]) for (let r = Math.floor((a - shift) / B); r * B + shift < b; r++) if (r >= 0) for (const [at, len, n] of tune.notes) { const t = r * B + shift + at; if (t >= a && t < b) out.push({ at: t, len, note: n + up + r * 2, voice }); }
  return out;
}
