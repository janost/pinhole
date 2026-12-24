// Who is in the pictures. Tone says how lightness becomes amplitude: about .3 prints black, .7 ink with dots in it, 1 plain ink, 1.25 a tint, 1.6 white.
// Hue says how much phase red, green and blue add, in turns. Six inks go once round the clock of phases.
const curve = (at, to) => Array.from({ length: 8 }, (_, i) => { const l = i / 7, k = at.findIndex((a, n) => n && l <= a), n = k < 0 ? at.length - 1 : k; return to[n - 1] + (to[n] - to[n - 1]) * Math.min(1, (l - at[n - 1]) / (at[n] - at[n - 1])); });
export const rgb = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
export const look = (paper, key, light, inks) => ({ paper: rgb(paper), key: rgb(key), light: rgb(light), inks: inks.split(' ').flatMap(rgb) });

export const cast = [
  { name: ['monarch', 'monarchs'], file: 'monarch', loose: true, shape: 640 / 429, move: 1, panel: 0, tone: curve([0, .12, .2, .45, .7, 1], [.24, .27, .4, .95, 1.25, 1.7]), hue: [.5, .35, 0, -.22],
    look: look('ffd21f', '17070f', 'fff6e0', 'ff2e63 ff7a00 ffb8d0 00b894 1e7bff 8a2be2') },
  { name: ['flamingo', 'flamingos'], file: 'flamingo', loose: true, shape: 516 / 640, move: 8, panel: 0, tone: curve([0, .1, .2, .4, .6, .9], [.24, .34, .7, 1, 1.3, 1.7]), hue: [.5, 1, 0, -.35],
    look: look('17d3c8', '08233a', 'fff4e2', 'ff2f7d ff7a1a ffdf3a 1fb56b 1f6dff a33cf0') },
  { name: ['emperor', 'emperors'], file: 'napoleon', shape: 557 / 640, move: 7, panel: 1, large: .92, back: .45, tone: curve([0, .1, .18, .4, .6, .85], [.2, .32, .6, .9, 1.15, 1.7]), hue: [.9, 0, -.9, 0],
    look: look('ff3b30', '190812', 'fff6df', 'ffcf00 ff8ac0 ff4b2b 00b3a4 1a55ff 7a1fd0') },
  { name: ['moon', 'moons'], file: 'moon', loose: true, shape: 1, move: 2, panel: 0, tone: curve([0, .12, .25, .45, .8], [.25, .4, .8, 1.1, 1.8]), hue: [.5, .6, .4, 0],
    look: look('12185e', '070a2a', 'fffbe6', 'ff4f9a ff8a00 ffe14a 3fe0b0 39a9ff 9a5cff') },
  { name: ['tulip', 'tulips'], file: 'tulip', shape: 542 / 640, move: 4, panel: 1, large: .97, back: .5, tone: curve([0, .08, .16, .4, .65, .85], [.3, .5, 1, .95, 1.25, 1.7]), hue: [0, .5, .3, 0],
    look: look('00a896', '04202a', 'fffdf2', 'ff1f4b ff6a00 ffd000 7ed321 2f5bff ff4fb8') },
  { name: ['salmon', 'salmon'], file: 'salmon', shape: 640 / 195, move: 5, panel: 0, tone: curve([0, .2, .35, .6, .9], [.22, .34, .7, 1, 1.7]), hue: [.6, .6, .6, 0],
    look: look('8fe3ff', '06213f', 'fff8ea', 'ff6b57 ffb03a f7f06a 21c08b 2767ff e04ad0') },
  { name: ['bad penny', 'bad pennies'], file: 'heads', reverse: 'tails', shape: 1, move: 3, panel: 0, tone: curve([0, .16, .3, .5, .75], [.2, .36, .85, 1, 1.7]), hue: [.5, .7, .5, .6],
    look: look('ff5a8a', '2a0416', 'fff3d0', 'ffd400 ff8a00 fff08a 21c7b7 2f6bff b03cff') },
  { name: ['phoenix', 'phoenixes'], file: 'phoenix', shape: 640 / 615, move: 6, panel: 1, large: .8, back: .72, tone: curve([0, .1, .2, .5, .8, .95], [.24, .42, .8, 1, 1.2, 1.7]), hue: [0, .55, 0, .02],
    look: look('fff0d8', '1c0a1e', 'fffdf6', 'e4003a ff6a00 ffc400 00a37a 0a6cff 9b1fe0') },
];
// What visitors put in themselves.
export const words = { name: ['', ''], move: 9, panel: 0, raw: true, tone: Array(8).fill(1), hue: [1, 0, 0, 0], look: look('fff3dc', '1a0b1f', 'ffffff', 'ff2e63 ff8a00 ffd21f 00b894 1e7bff a02be2') };
export const photo = { name: ['of yours', 'of yours'], move: 0, panel: 0, fill: true, tone: curve([0, .12, .28, .45, .65, .85], [.24, .34, .7, 1, 1.25, 1.7]), hue: [.9, .5, .3, 0], look: look('ffd21f', '14060f', 'fffaf0', 'ff2e7d ff7a00 ffd400 00b894 1e7bff 8a2be2') };
