// The opera: one aria, twenty-nine bars of 12/8 in G minor, over a bass that walks down as she does.
// Positions count quavers. Bar n starts at (n - 1) * 12.

export const BAR = 12, at = (bar, q = 0) => (bar - 1) * BAR + q;

// Harmony, two chords to the bar: [bass, tones].
const C = {
  Gm: [43, [58, 62, 67]], 'D/F#': [42, [57, 62, 69]], 'Gm/F': [41, [58, 62, 67]], 'C/E': [40, [55, 60, 67]], Eb: [39, [58, 63, 67]], Cm: [36, [60, 63, 67]], 'Gm/D': [38, [58, 62, 67]], D7: [38, [60, 62, 66]],
  'Bb7/F': [41, [56, 62, 68]], 'C7/E': [40, [58, 60, 67]], Cm7: [36, [58, 63, 67]], F7: [41, [57, 63, 69]], Bb: [46, [58, 65, 70]], 'F/A': [45, [57, 65, 72]], 'Bb/F': [41, [58, 65, 70]], 'Bb/D': [38, [58, 65, 70]],
  Gb: [42, [61, 66, 70]], Ebm: [39, [58, 63, 66]], D: [38, [57, 66, 69]], Ab: [44, [60, 63, 68]], D7s: [38, [57, 60, 67]], 'D7/F#': [42, [57, 60, 62]],
};
const HARMONY = [
  ['Gm', 'Gm'], ['Gm', 'D7'], ['Gm', 'D/F#'], ['Gm/F', 'C/E'], ['Eb', 'Cm'], ['Gm/D', 'D7'], ['Gm', 'D/F#'], ['Bb7/F', 'C7/E'], ['Eb', 'Gm/D'], ['Cm7', 'F7'],
  ['Bb', 'F/A'], ['Gm', 'Bb/F'], ['Eb', 'Bb/D'], ['Cm7', 'F7'], ['Bb', 'Bb'], ['Gb', 'Gb'], ['Ebm', 'Ebm'], ['D', 'D'], [], [],
  ['Gm', 'D/F#'], ['Gm/F', 'C/E'], ['Eb', 'Cm'], ['Gm/D', 'D7'], ['Gm', 'D7/F#'], ['Eb', 'Ab'], [], [], [],
];
// Beats per minute, one figure a bar.
const TEMPO = [54, 52, 52, 54, 52, 50, 54, 56, 48, 54, 58, 58, 56, 50, 50, 50, 50, 46, 44, 44, 54, 56, 58, 58, 62, 58, 50, 44, 40];
export const quaver = pos => 20 / (TEMPO[Math.min(28, pos / BAR | 0)] ?? 50);

// The part. [bar, [start, length, midi, syllable] ...]. A syllable is consonant, vowels (the long one in capitals), closing consonant; ~ carries on the last vowel.
const PART = [
  [3, [0, 8, 74, 'm uO'], [8, 1, 75, '~'], [9, 2.6, 69, '- iO']],
  [4, [0, 2, 70, 'm uO'], [2, 1, 70, '- iO'], [3, 1, 70, 'd A'], [4, 2, 74, 'k uA n'], [6, 1, 72, 'd O'], [7, 2, 72, 's A l'], [9, 3, 76, 'ts O l']],
  [5, [0, 1, 74, 's I'], [1, 3.5, 79, 'p A'], [4.5, .75, 77, '~'], [5.25, .75, 75, '~'], [6, 1, 74, '~'], [7, 4, 72, 'r iO']],
  [7, [0, 1, 74, 'k O'], [1, 5, 79, 'm I n'], [6, 2, 78, 'tS O'], [8, 1, 78, 'd A l'], [9, 3, 81, 'l A l']],
  [8, [0, 4, 77, 't O'], [5, 1, 80, '- E'], [6, 1, 79, 'S E'], [7, 1, 77, '~'], [8, 1, 76, '~'], [9, 1, 74, '~'], [10, 1, 72, '~'], [11, 1, 70, '~']],
  [9, [0, 1.5, 70, '~'], [1.5, 1.5, 69, '~'], [3, 3, 67, '~'], [6, 5, 62, 'd O']],
  [10, [9, 1, 65, 'k uA n'], [10, 1, 67, 'd E'], [11, 1, 69, 'r O']],
  [11, [0, 4, 70, 'sp E s'], [4, 1, 72, '~'], [5, 1, 74, 's A'], [6, 1, 72, 'n E s'], [7, 3, 77, 's U'], [10, 2, 75, 'n O']],
  [12, [0, 1, 74, 'g uA r'], [1, 3.5, 79, 'd A'], [4.5, .75, 77, '~'], [5.25, .75, 75, '~'], [6, 2.4, 74, 'v A'], [9, 1, 74, 'm E'], [10, 1, 74, 'n O'], [11, 1, 74, 'd I']],
  [13, [0, 3, 79, 'm E'], [3, 2.6, 75, 'tS E'], [6, 1, 77, 'p iU'], [7, 1, 79, 'm I'], [8, 1, 81, 'g uA r'], [9, 3, 82, 'd A']],
  [14, [0, 1.5, 81, '~'], [1.5, 1.5, 79, '~'], [3, 3.5, 75, 't E']],
  [15, [0, 5, 74, 'r O'], [5, 1, 75, '~'], [6, 5, 77, 'z A']], [16, [0, 5, 73, 'v E r'], [5, 1, 75, '~'], [6, 5.4, 78, 'd E']],
  [17, [0, 2, 75, 'v I'], [2, 6, 82, '- O'], [8, 3.4, 78, 'l A']], [18, [0, 9, 81, '- O'], [9, 2.6, 78, 'r O']],
  [19, [0, 2, 74, '- A r'], [2, 7, 81, 'dZ E n'], [9, 3, 79, 't O']], [20, [3, 3, 67, 'n U l'], [6, 3, 62, 'l A']],
  [21, [0, 4, 82, '- O'], [4, 2, 81, 'r A'], [6, 1, 78, 'g uA r'], [7, 3, 81, 'd A'], [10, 1, 79, 't E'], [11, 1, 78, 'tr A']],
  [22, [0, 3, 79, 'v E r'], [3, 2, 77, '~'], [5, 1, 74, '~'], [6, 5, 76, 's O']],
  [23, [0, 1, 70, '- A d'], [1, 3, 75, 'd I'], [4, 1.8, 79, '- O'], [6, 4, 79, 'sk iU'], [10, 1.8, 75, 'm A']],
  [24, [0, 1, 74, '- A d'], [1, 3, 79, 'd I'], [4, 2, 82, '- O'], [6, 1, 81, 'k uA'], [7, 3, 81, 'k A l'], [10, 1.8, 78, 'd A']],
  [25, [0, 1, 79, '- A d'], [1, 3, 82, 'd I'], [4, 2, 81, '- O'], [6, 1, 78, '- A d'], [7, 3, 81, 'd I'], [10, 2, 79, '- O']],
  [26, [0, 1, 79, '- A d'], [1, 3, 82, 'd I'], [4, 2, 80, '- O'], [6, 1, 80, '- A d'], [7, 3, 84, 'd I'], [10, 2, 82, '- O']],
  [27, [7, 1.5, 74, '- A d'], [8.5, 2.5, 74, 'd I']],
  [28, [0, 1, 74, '- A'], [1, 1, 78, '~'], [2, 1, 81, '~'], [3, 3.4, 84, '~'], [6.4, .7, 82, '~'], [7.1, .7, 81, '~'], [7.8, .7, 79, '~'], [8.5, .8, 78, '~'], [9.3, .8, 79, '~'], [10.1, 1.9, 78, '~']],
  [29, [0, 200, 81, '- O']],
];
// How loudly she sings each bar.
const VEL = [, , , .62, .6, .66, 0, .68, .72, .5, .55, .7, .76, .84, .7, .72, .78, .84, 1, .42, .26, .82, .8, .84, .9, .94, 1, .3, .62, .78];

export const NOTES = PART.flatMap(([bar, ...ns]) => ns.map(([s, len, midi, syl]) => {
  const [on, vs = '', coda] = syl.split(' '), tie = on === '~';
  return { pos: at(bar, s), len, midi, on: tie || on === '-' ? '' : on, vowels: tie ? null : [...vs.toLowerCase()], main: tie ? 0 : [...vs].findIndex(c => c < 'a'), coda, vel: VEL[bar] };
}));
{ let v = ['a'], m = 0; for (const n of NOTES) { if (n.vowels) { v = n.vowels; m = n.main; } n.shape = v[m]; } }
NOTES.forEach((n, i) => { const p = NOTES[i - 1], q = NOTES[i + 1]; n.first = !p || p.pos + p.len < n.pos - .05; n.last = !q || n.pos + n.len < q.pos - .05; });

/** Everything the pit plays: {pos, ins, midi, vel, len}. */
export const PIT = (() => {
  const out = [], play = (ins, bar, q, midi, vel, len) => out.push({ pos: at(bar, q), ins, midi, vel, len });
  // loudness: harp, strings, bass, horn, choir
  const MIX = { 1: [.5, .1, .2, 0, 0], 2: [.55, .16, .25, 0, 0], 3: [.42, .2, .34, 0, 0], 4: [.42, .24, .36, 0, 0], 5: [.45, .3, .4, 0, 0], 6: [.6, .34, .42, 0, 0], 7: [.45, .32, .42, 0, 0], 8: [.45, .36, .46, .1, 0], 9: [.35, .26, .4, 0, 0], 10: [.6, .36, .4, .2, 0], 11: [.6, .36, .42, .22, 0], 12: [.6, .38, .45, .22, 0], 13: [.66, .46, .5, .3, 0], 14: [.6, .4, .44, .25, .08], 15: [.7, .42, .4, .2, .22], 16: [.7, .46, .44, .24, .3], 17: [.72, .5, .46, .3, .34], 18: [.9, .72, .62, .5, .5], 21: [.5, .5, .55, .22, .1], 22: [.5, .52, .55, .24, .12], 23: [.6, .56, .6, .3, .16], 24: [.6, .62, .64, .34, .2], 25: [.7, .72, .7, .42, .3], 26: [.8, .86, .8, .56, .44] };
  HARMONY.forEach((pair, i) => {
    const bar = i + 1, m = MIX[bar]; if (!m) return;
    pair.forEach((name, half) => {
      const [bass, t] = C[name], q = half * 6, same = pair[0] === pair[1];
      const wide = bar > 9, run = wide ? [bass, t[0], t[1], t[2], t[0] + 12, t[1] + 12] : [bass + 12, t[0], t[1], t[2], t[1], t[0]];
      run.forEach((n, k) => play('harp', bar, q + k, n, m[0] * (k ? .62 + .1 * (k % 3 === 0) : 1), 6));
      if (bar > 14 && bar < 19 && !half) for (let k = 0; k < 14; k++) play('harp', bar, k * .14, t[k % 3] + 12 * (k / 3 | 0) - (k > 8 ? 0 : 0), m[0] * (.25 + k * .025), 6);
      if (same && half) return; const len = same ? 12 : 6;
      play('strings', bar, q, bass, m[2], len); if (bar > 6) play('strings', bar, q, bass - 12 < 31 ? bass : bass - 12, m[2] * .5, len);
      t.forEach((n, k) => { play('strings', bar, q, n, m[1] * .62, len); if (bar > 12 && k) play('strings', bar, q, n + 12, m[1] * .4, len); if (m[3] && k < 2) play('horn', bar, q, n - 12 < 45 ? n : n - 12, m[3] * .6, len); if (m[4]) play('choir', bar, q, n, m[4] * .6, len); });
    });
  });
  // A finger on a wine glass answers her, and doubles her where the film is thinnest.
  for (const [bar, ...ns] of [[1, [6, 3, 86], [9, 3, 82]], [2, [0, 3, 81], [3, 3, 79], [6, 5, 78]], [6, [0, 3, 82], [3, 3, 81], [6, 2, 79], [8, 1, 78], [9, 3, 74]], [10, [0, 3, 72], [3, 3, 75], [6, 3, 77]], [14, [6, 2, 81], [8, 1, 82], [9, 3, 84]], [15, [6, 6, 86]], [16, [6, 6, 85]], [17, [2, 9, 87]], [18, [0, 12, 86]], [19, [0, 12, 91], [2, 9, 86], [9, 3, 82]]]) for (const [s, l, n] of ns) play('glass', bar, s, n, bar > 14 ? .3 : .34, l);
  for (const n of [67, 74, 81]) play('strings', 19, 0, n + 12, .16, 12);
  for (const [bar, qs, v] of [[15, [0], .3], [16, [0], .34], [17, [0], .4], [18, [0, 1.5, 3], .7], [21, [0, 6], .3], [22, [0, 6], .32], [23, [0, 6], .4], [24, [0, 6, 9], .46], [25, [0, 3, 6, 9], .5], [26, [0, 3, 6, 7, 8, 9, 10, 11], .56]]) for (const q of qs) play('timpani', bar, q, bar < 21 ? 38 : 43, v, 6);
  // One stroke, then she is on her own.
  for (const n of [38, 50, 57, 60, 67]) play('strings', 27, 0, n, .95, 1.6); play('timpani', 27, 0, 38, .9, 6); [38, 50, 57, 60, 66, 72].forEach((n, k) => play('harp', 27, k * .08, n, .8, 6));
  play('strings', 28, 0, 38, .1, 12); play('strings', 28, 9, 57, .1, 3);
  for (const [n, v] of [[38, .5], [45, .4], [54, .36], [60, .4], [66, .36], [69, .34], [78, .26]]) play('strings', 29, 0, n, v, 400); for (const n of [50, 57, 62]) play('choir', 29, 0, n, .22, 400); for (const n of [50, 54]) play('horn', 29, 1, n, .24, 400);
  return out.sort((a, b) => a.pos - b.pos);
})();

// What she sings, and what the house is told she sings.
export const SURTITLES = [
  [at(3), 'Muoio.', 'I am dying.', 11], [at(4), 'Muoio da quando s’alzò il sipario.', 'I have been dying since the curtain went up.', 24],
  [at(7), 'Comincio dall’alto,', 'It starts at the top,', 16], [at(8, 5), 'e scendo.', 'and works its way down.', 19],
  [at(10, 9), 'Quand’ero spessa, nessuno guardava.', 'When I was thick, nobody looked.', 23], [at(12, 9), 'Meno di me c’è, più mi guardate.', 'The less of me there is, the more you stare.', 23],
  [at(15), 'Rosa.', 'Pink.', 11.6], [at(16), 'Verde.', 'Green.', 11.6], [at(17), 'Viola.', 'Violet.', 11.6], [at(18), 'Oro.', 'Gold.', 11.6],
  [at(19), 'Argento.', 'After gold comes silver.', 12], [at(20, 3), 'Nulla.', 'After silver there is nothing.', 8.6],
  [at(21), 'Ora guardate attraverso.', 'Now look through me.', 23], [at(23), 'Addio, schiuma.', 'Goodbye, foam.', 11.8], [at(24), 'Addio, acqua calda.', 'Goodbye, hot water.', 11.8],
  [at(25), 'Addio, addio, addio, addio.', '(She says goodbye four more times.)', 23], [at(27, 7), 'Addi…', '(She had forgotten one.)', 11],
];
