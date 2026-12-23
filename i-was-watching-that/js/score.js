// The whole nap on one clock. A maximum break is thirty-six pots: fifteen reds, each followed by the black, then the six colours.
// Silent Night is seventy-two beats long, so there is a ball to every other beat, and the last six notes get a colour each.

const BEAT = 2, INTRO = 9;
const SLOW = [[58, 125], [60, 132], [61, 138.5], [62, 145], [63, 153], [65, 160], [66, 174], [72, 187.4]];
export const beatAt = b => {
  if (b <= 58) return INTRO + b * BEAT;
  let i = 1; while (i < SLOW.length - 1 && SLOW[i][0] < b) i++;
  const [b0, t0] = SLOW[i - 1], [b1, t1] = SLOW[i]; return t0 + (t1 - t0) * (b - b0) / (b1 - b0);
};

const RED = 0, BLACK = 6;
export const POTS = []; {
  let score = 0; const last = [60, 61, 62, 63, 65, 66];
  for (let n = 0; n < 36; n++) {
    const ball = n < 30 ? (n % 2 ? BLACK : RED) : n - 29, points = ball ? ball + 1 : 1; score += points;
    POTS.push({ n, ball, score, t: beatAt(n < 30 ? n * 2 : last[n - 30]) });
  }
}
export const ROAR = POTS[35].t, SWITCH = beatAt(72), DONE = SWITCH + 9.6;

// c commentator, r referee, y her, g him. The dream does not know it is a dream, so none of them do either.
const pot = n => POTS[n].t;
export const WORDS = [
  [.8, 'c', 'One frame all. This is the decider.'],
  [4.2, 'y', 'You’re nodding off.'],
  [6.6, 'g', 'I’m just resting my eyes.'],
  [pot(0) + .5, 'r', 'One.'],
  [pot(1) + .5, 'r', 'Eight.'],
  [15.6, 'c', 'He’s looking very comfortable.'],
  [pot(3) + .5, 'r', 'Sixteen.'],
  [24.2, 'c', 'Look at the concentration on his face.'],
  [pot(5) + .5, 'r', 'Twenty-four.'],
  [32.6, 'c', 'He’s seeing them very clearly now.'],
  [37.4, 'c', 'Go on. Rub your eyes.', 'rub'],
  [pot(9) + .5, 'r', 'Forty.'],
  [48.4, 'c', 'Now, where have they all come from?'],
  [pot(11) + .5, 'r', 'Forty-eight.'],
  [pot(12) + .4, 'c', 'And they’re starting to line up.'],
  [pot(13) + .5, 'r', 'Fifty-six.'],
  [65.2, 'c', 'He’s opened them up beautifully.'],
  [pot(15) + .5, 'r', 'Sixty-four.'],
  [72, 'c', 'The reds are nicely spread.'],
  [pot(17) + .5, 'r', 'Seventy-two.'],
  [80, 'c', 'There’s a lot of reds still on the table.'],
  [pot(19) + .5, 'r', 'Eighty.'],
  [88, 'c', 'That one was a very long way off.'],
  [pot(21) + .5, 'r', 'Eighty-eight.'],
  [96, 'c', 'And he’s gone all the way round for it.'],
  [102, 'c', 'Somebody in the audience has a sweet.'],
  [pot(24) + .4, 'r', 'Quiet, please.'],
  [106.9, 'c', 'He could do with a cup of tea.'],
  [pot(25) + .5, 'r', 'One hundred and four.'],
  [111, 'c', 'No hurry. All the time in the world.'],
  [114.2, 'c', 'There’s some movement in the crowd.'],
  [pot(27) + .4, 'r', 'One hundred and twelve.'],
  [119.4, 'c', 'He’s been in this position before.'],
  [122.4, 'c', 'And before that.'],
  [pot(29) + .4, 'r', 'One hundred and twenty.'],
  [127.4, 'c', 'Only the colours left. The yellow.'],
  [pot(30) + .4, 'r', 'One hundred and twenty-two.'],
  [134.4, 'c', 'The green. Nobody likes the green.'],
  [pot(31) + .4, 'r', 'One hundred and twenty-five.'],
  [140.8, 'c', 'The brown. He’s going for a walk round the table.'],
  [pot(32) + .4, 'r', 'One hundred and twenty-nine.'],
  [147.6, 'c', 'The blue. And there he is.'],
  [pot(33) + .4, 'r', 'One hundred and thirty-four.'],
  [155.4, 'c', 'The pink. He’s got his teeth into this now.'],
  [pot(34) + .5, 'r', 'One hundred and forty.'],
  [163.2, 'c', 'This is for a hundred and forty-seven.'],
  [167.4, 'c', 'He’s waited his whole life to see this.'],
  [ROAR + .7, 'r', 'One hundred and forty-seven.'],
  [177.6, 'c', 'I don’t believe it!'],
  [181, 'c', 'You’ll remember where you were when you saw that!'],
  [SWITCH + 2.6, 'y', 'You were asleep.'],
  [SWITCH + 5.2, 'g', 'I was watching that.'],
].map(([t, who, text, tag]) => ({ t, who, text, tag, d: Math.max(1.5, .9 + text.length * .062) }));

// Melody as [beat, semitones above middle C, beats]. Chords as [beat, bass, notes], one to every two beats, so one to a ball.
export const TUNE = [
  [0, 7, 1.5], [1.5, 9, .5], [2, 7, 1], [3, 4, 3], [6, 7, 1.5], [7.5, 9, .5], [8, 7, 1], [9, 4, 3],
  [12, 14, 2], [14, 14, 1], [15, 11, 3], [18, 12, 2], [20, 12, 1], [21, 7, 3],
  [24, 9, 2], [26, 9, 1], [27, 12, 1.5], [28.5, 11, .5], [29, 9, 1], [30, 7, 1.5], [31.5, 9, .5], [32, 7, 1], [33, 4, 3],
  [36, 9, 2], [38, 9, 1], [39, 12, 1.5], [40.5, 11, .5], [41, 9, 1], [42, 7, 1.5], [43.5, 9, .5], [44, 7, 1], [45, 4, 3],
  [48, 14, 2], [50, 14, 1], [51, 17, 1.5], [52.5, 14, .5], [53, 11, 1], [54, 12, 3], [57, 16, 3],
  [60, 12, 1], [61, 7, 1], [62, 4, 1], [63, 7, 1.5], [64.5, 5, .5], [65, 2, 1], [66, 0, 6],
];
export const CHORDS = [
  [0, -24, [0, 4, 7, 14]], [3, -24, [-1, 4, 7, 12]], [6, -27, [0, 4, 7, 9]], [9, -20, [-1, 4, 7, 11]],
  [12, -22, [0, 5, 9, 14]], [15, -29, [-1, 5, 7, 11]], [18, -24, [0, 4, 7, 11]], [21, -20, [-1, 2, 7, 12]],
  [24, -19, [0, 4, 9, 12]], [27, -19, [-3, 0, 5, 9]], [30, -20, [0, 4, 7, 12]], [33, -27, [0, 4, 7, 11]],
  [36, -19, [-3, 0, 4, 9]], [39, -22, [-3, 0, 5, 9]], [42, -17, [0, 4, 7, 12]], [45, -27, [1, 4, 7, 10]],
  [48, -22, [0, 5, 9, 12]], [51, -29, [-1, 5, 9, 14]], [54, -27, [0, 4, 7, 11]], [57, -18, [0, 4, 9, 14]],
  [60, -17, [0, 4, 7, 12]], [61, -20, [-1, 4, 7, 11]], [62, -27, [0, 4, 7, 9]], [63, -29, [0, 5, 7, 9]], [65, -29, [-1, 2, 5, 7]], [66, -24, [0, 4, 7, 12, 14]],
];
