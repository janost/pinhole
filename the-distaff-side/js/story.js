// What it says on the way, how many mothers there have been, and how long ago that was.
import { exp, log } from './maths.js';

// [from, to, words]
export const LINES = [
  [0, 1.55, 'This is your mother. She is holding her mother’s hand.'],
  [1.55, 2.6, 'Her mother.'],
  [2.6, 3.6, 'And hers.'],
  [4.4, 6.6, 'By about here, nobody remembers her name.'],
  [7.6, 10.6, 'Nobody ever took her photograph, either. Smile.'],
  [12.4, 16.5, 'From here on some are left out. At one a second it would take you six years to reach the fish.'],
  [18, 21, 'Yes, there is a fish.'],
  [25, 31, 'Every one of these thought that these were modern times.'],
  [36, 42, 'Not one of them has let go. Give her hand a squeeze.'],
  [49.5, 55, 'Four hundred. Somebody has just had the idea of sheep.'],
  [63, 74, 'Nine hundred. The ice is at its worst. The only wool is on the mammoth.'],
  [80, 86, 'Eleven thousand. The first person, more or less.'],
  [87.5, 93, 'There was no first person. She had a mother too, and you couldn’t have told them apart.'],
  [95, 104, 'No mother here ever had a baby that was a different animal from herself. Watch for it. You won’t catch it happening.'],
  [106, 115, 'One day it rained ash, and somebody like her walked home across it. You can still see the footprints.'],
  [128, 138, 'This one had two daughters. One is your grandmother. The other is a chimpanzee’s.'],
  [158, 168, 'A tail. You still have the stump of it. You are sitting on it.'],
  [178, 186, 'It has been dark for months. She has been living on beetles.'],
  [187, 192, 'One day in spring, a rock the size of a city fell on Mexico. She was down a hole.'],
  [195, 206, 'The day before. She would fit in a teacup. Don’t look behind her.'],
  [219, 226, 'From here back, you were an egg.'],
  [229, 237, 'The worst of all the bad times. Nearly everything alive died. Not her.'],
  [241, 249, 'The dragonflies are the size of seagulls. She is keeping an eye on them.'],
  [254, 261, 'Eight fingers. They hadn’t settled on five.'],
  [264, 270, 'The fish.'],
  [271, 280, 'One bone in the fin, then two, then lots. Now feel your arm.'],
  [283, 290, 'No jaw yet. She has never bitten anyone.'],
  [294, 301, 'Hear it stop? Nobody before her had a heart.'],
  [304, 313, 'No eyes, either. She can’t see who she is holding on to. She holds on.'],
  [317, 325, 'A few hundred cells. The trick was not letting go of each other.'],
  [329, 338, 'One cell. When a cell becomes two, the word for the first one is mother.'],
  [340, 345.2, 'And hers. And hers.'],
  [345.2, 400, 'It is all one thread. Give it a squeeze.'],
];
export const line = (u) => { for (const [a, b, text] of LINES) if (u >= a && u < b) return text; return ''; };

// [place in the line, mothers, years]. The counts further back than writing follow The Ancestor's Tale (Dawkins and Wong).
const COUNT = [[1, 1, 27], [8, 8, 220], [15, 16, 440], [28, 27, 740], [39, 46, 1250], [47, 170, 4600], [50, 385, 10400], [55, 425, 11500], [63, 860, 23000], [74, 940, 25500], [80, 10600, 2.9e5], [86, 11400, 3.1e5], [98, 72000, 1.8e6], [111, 165000, 3.66e6], [132, 3e5, 6.5e6], [148, 7e5, 1.6e7], [164, 1.6e6, 3e7], [177, 6e6, 5.6e7], [188, 9e6, 6.6e7], [207, 9.1e6, 6.61e7], [222, 1.1e8, 1.65e8], [233, 1.5e8, 2.52e8], [246, 1.7e8, 3.12e8], [258, 1.78e8, 3.6e8], [268, 1.85e8, 4.17e8], [286, 2.4e8, 5e8], [298, 2.7e8, 5.4e8], [310, 3.1e8, 5.8e8], [321, 4e8, 8e8]];
const NAMES = ['', 'your mother', 'your mother’s mother', 'your mother’s mother’s mother', 'your mother’s mother’s mother’s mother'];
const say = (n) => { if (n < 100) return String(Math.round(n)); const p = n > 1e8 ? 5e6 : 10 ** (Math.floor(Math.log10(n)) - 1), r = Math.round(n / p) * p; return r >= 1e6 ? (r / 1e6).toLocaleString('en', { maximumFractionDigits: r < 1e7 ? 1 : 0 }) + ' million' : r.toLocaleString('en'); };
export function count(u) {
  const i = Math.max(1, Math.round(u)); if (i < NAMES.length) return [NAMES[i], '']; if (i <= 8) return [i + ' mothers back', 'about ' + i * 27 + ' years ago']; if (i > 326) return ['nobody has counted', i > 340 ? 'about four billion years ago' : 'a very long time ago'];
  let k = 0; while (k < COUNT.length - 2 && COUNT[k + 1][0] < i) k++; const [a, m0, y0] = COUNT[k], [b, m1, y1] = COUNT[k + 1], t = Math.min(1, (i - a) / (b - a)), at = (p, q) => exp(log(p) + (log(q) - log(p)) * t);
  return [say(at(m0, m1)) + ' mothers back', 'about ' + say(at(y0, y1)) + ' years ago'];
}
