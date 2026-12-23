// By the Beautiful Blue Danube, Johann Strauss, 1867: the first waltz, thirty-two bars, danced three times and then finished by somebody larger.
// In each bar the tune is [beat, note, beats long]. The two beats it leaves open belong to the crystals.
const TUNE = [
  [[0, 62], [1, 66], [2, 69]], [[0, 69, 2.4]], [], [[2, 62]], [[0, 62], [1, 66], [2, 69]], [[0, 69, 2.4]], [], [[2, 61]],
  [[0, 61], [1, 64], [2, 71]], [[0, 71, 2.4]], [], [[2, 61]], [[0, 61], [1, 64], [2, 71]], [[0, 71, 2.4]], [], [[2, 62]],
  [[0, 62], [1, 66], [2, 69]], [[0, 74, 2.4]], [], [[2, 62]], [[0, 62], [1, 66], [2, 69]], [[0, 74, 2.4]], [], [[2, 64]],
  [[0, 64], [1, 67], [2, 71]], [[0, 71, 3]], [[0, 71], [1, 68], [2, 69]], [[0, 78, 3]], [[0, 78], [1, 74], [2, 66]], [[0, 66, 2], [2, 64]], [[0, 71, 2], [2, 69]], [[0, 62, 1.6]]];
const PLINKS = { 1: [2, 81], 2: [[0, 81], [2, 78]], 3: [0, 78], 5: [2, 81], 6: [[0, 81], [2, 79]], 7: [0, 79], 9: [2, 83], 10: [[0, 83], [2, 79]], 11: [0, 79], 13: [2, 83], 14: [[0, 83], [2, 78]], 15: [0, 78], 17: [2, 86], 18: [[0, 86], [2, 81]], 19: [0, 81], 21: [2, 86], 22: [[0, 86], [2, 83]], 23: [0, 83] };
const UNDER = { 78: 74, 79: 76, 81: 78, 83: 79, 86: 81 }, D = [38, 57, 62, 66], A = [45, 55, 61, 64], A3 = [40, 55, 61, 64], G = [43, 55, 59, 62], E = [40, 55, 59, 64], D5 = [45, 57, 62, 66];
const CHORDS = [D, D5, D, D5, D, D5, A, A3, A, A3, A, A3, A, A3, D, D5, D, D5, D, D5, D, D5, G, G, E, E, A3, D5, D5, E, A, D];
/** When each time through begins, how far up it is, and how much of the band plays. */
const TIMES = [[0, 0, 0], [32, 3, 1], [64, 6, 2]];

/** The whole evening as [bar, instrument, note, bars long, loudness], in order. */
export function score() {
  const out = [], put = (...e) => out.push(e);
  put(-1 / 3, 'armonica', 74, .3, .5); put(-1 / 3, 'cello', 62, .3, .3);
  for (const [at, up, band] of TIMES) {
    const last = at === 64 ? 30 : 32;
    TUNE.slice(0, last).forEach((notes, i) => { const next = i === 31 && at < 64 ? [[2, 62 + 3]] : []; for (const [beat, n, long = .95] of [...notes, ...next]) {
      const b = at + i + beat / 3, k = n + up, l = long / 3, soft = 1 - .25 * (beat > 0); put(b, 'armonica', k + 12, l, (band ? .34 : .5) * soft); put(b, 'cello', k, l, [.3, .5, .5][band] * soft); if (band) put(b, 'strings', k + 12, l, [0, .34, .42][band] * soft); if (band > 1) put(b + 1 / 3, 'glass', k + 24, 1, .1);
    } });
    for (const i in PLINKS) { if (i >= last) continue; const l = Array.isArray(PLINKS[i][0]) ? PLINKS[i] : [PLINKS[i]]; for (const [beat, n] of l) { const b = at + +i + beat / 3; put(b, 'glass', n + up, 1.2, .5); put(b, 'glass', UNDER[n] + up, 1.2, .36); put(b + .012, 'glass', n + up + 12, 1, .14); if (band) put(b, 'harp', UNDER[n] + up, .5, .2); } }
    CHORDS.slice(0, last).forEach(([bass, ...rest], i) => { const b = at + i, hush = at === 0 && i < 4 ? .7 : 1; put(b, 'bass', bass + up, .8, .55 * hush); for (const beat of [1, 2]) rest.forEach((n, k) => put(b + beat / 3 + k * .008, 'harp', n + up, .4, (band ? .2 : .16) * hush)); if (band && i % 2 === 0) rest.forEach(n => put(b, band > 1 ? 'choir' : 'strings', n + up, 2.05, band > 1 ? .15 : .1)); if (band > 1) for (let q = 0; q < 6; q++) put(b + q / 6, 'harp', [...rest, ...rest.map(n => n + 12)][[0, 1, 2, 3, 4, 5][q]] + up, .5, .09); });
  }
  // somebody larger: the same four notes, a storey each, and then the small ones answer
  for (const n of [44, 56, 60, 63, 68]) put(94, 'choir', n, 5.6, .16); for (const n of [68, 75, 80]) put(94, 'armonica', n, 5, .12);
  for (const [b, n, l, chord] of [[100, 38, 2, [50, 57, 62]], [102, 42, 2, [54, 58, 61]], [104, 45, 2, [57, 61, 64]], [106, 45, 4.4, [57, 62, 66, 69]]]) { put(b, 'great', n, l, 1); put(b, 'great', n + 12, l, .7); for (const c of chord) { put(b, 'choir', c, l, .2); put(b, 'strings', c + 12, l, .14); } }
  for (const [b, n] of [[109 + 2 / 3, 81], [110, 81], [110 + 2 / 3, 78], [111, 78]]) { put(b, 'glass', n + 12, 1.4, .34); put(b, 'glass', UNDER[n] + 12, 1.4, .24); }
  // into the crystal: thirds piled on thirds until there is only light
  [50, 57, 62, 66, 69, 73, 76, 80, 83, 87, 90].forEach((n, i) => { put(112 + i * .75, 'armonica', n + 12, 11.4 - i * .75, .15); if (i < 7) put(112 + i * .75, 'choir', n, 11 - i * .75, .11); put(112.2 + i * .75, 'glass', n + 24, 2, .14); });
  return out.sort((a, b) => a[0] - b[0]);
}
/** What is left of it in the morning: the last four bars on one crystal at a time. [seconds, note, loudness] */
export const MORNING = [[1.2, 78, .4], [2.5, 76, .34], [3.2, 83, .38], [4.5, 81, .32], [5.4, 74, .42], [5.42, 86, .16]];
