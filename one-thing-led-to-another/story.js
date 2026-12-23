// Words. Heights, weights and times are worked out, not invented: 5 mm x 1.5^(n-1), ivory at 1.8 g/cc, 1 g all the way.
export const LINES = [
  [1.15, 'There it goes.'],
  [4, 'Each one is half as big again as the one before.'],
  [8.6, 'That is about as much as a domino can manage.'],
  [12, 'Mind the cake.'],
  [15, 'You could stop this, you know. Press and hold to hold it up.'],
  [19, 'Nobody in the town has noticed.'],
  [23.4, 'They have now.'],
  [28, 'No. 29 is the size of the Empire State Building.'],
  [32.4, 'Half as big again sounds like this: down a fifth, every time.'],
  [37.1, 'Taller than Everest.'],
  [43.1, 'This is usually called space.'],
  [47, 'You touched it half an hour ago.'],
  [55.1, 'Taller than the Earth.'],
  [58.6, 'I have moved the planets closer. The real gaps are very dull.'],
  [65, 'No. 66 is exactly as tall as the Sun.'],
  [68.6, 'You touched it yesterday.'],
  [73, 'A domino this size would catch fire and be a star. I have ignored that.'],
  [84.1, 'From here on they are all black holes. I have ignored that too.'],
  [90, 'You can’t see your picnic from here.'],
  [96.5, 'Comets, minding their own business.'],
  [103, 'No. 106 is falling faster than light. Nobody has told it.'],
  [110.4, 'No. 111 weighs more than everything you have ever seen, together.'],
  [117.5, 'It has been going for a hundred years.'],
  [125.4, 'Five hundred years.'],
  [132, 'No. 133 is as tall as the Milky Way is wide.'],
  [139, 'Each of those is a galaxy.'],
  [143.5, 'Each of those has a picnic in it.'],
  [149.5, 'Somebody is going to ask who started it.'],
  [155, 'There are a dozen left.'],
  [160.5, 'That is nearly everything.'],
  [164.5, 'No. 167 is as tall as everything there is.'],
];
const WEIGHTS = [
  [5e-6, 'an ant'], [6e-5, 'a grain of rice'], [6e-4, 'a raisin'], [2e-3, 'a sugar cube'], [8e-3, 'a pencil'], [.025, 'a strawberry'], [.09, 'a slice of cake'], [.3, 'a cup of tea'], [1.2, 'a bottle of wine'], [4, 'a cat'], [12, 'a hamper'], [35, 'a child'], [110, 'a wardrobe'], [400, 'a grand piano'], [1.4e3, 'a car'], [5e3, 'an elephant'], [1.6e4, 'a bus'], [6e4, 'a house'], [1.6e5, 'a blue whale'], [5e5, 'a jumbo jet with everybody on it'], [2e6, 'a church'], [7.3e6, 'the Eiffel Tower'], [5.2e7, 'the Titanic'], [3.3e8, 'the Empire State Building'], [5.9e9, 'the Great Pyramid'], [4e10, 'every car in the world'], [4e11, 'everybody on Earth'], [2e12, 'a hill'], [2.2e14, 'Halley’s Comet'], [8e14, 'Mount Everest'], [1e17, 'a range of mountains'], [5e18, 'all the air on Earth'], [1e20, 'a small moon'], [1.4e21, 'the sea, all of it'], [7.3e22, 'the Moon'], [6.4e23, 'Mars'], [6e24, 'the Earth'], [9e25, 'Uranus'], [1.9e27, 'Jupiter'], [2e29, 'a small star'], [2e30, 'the Sun'], [2.4e31, 'a star that will end badly'], [4e33, 'two thousand Suns'], [3e35, 'a hundred thousand Suns'], [8.2e36, 'the black hole in the middle of the Milky Way'], [1e39, 'the black hole in the middle of some other galaxy'], [6e40, 'a small galaxy'], [2.3e42, 'the Milky Way'], [2.4e45, 'the Virgo Cluster'], [3e47, 'a hundred thousand galaxies'], [2e49, 'ten million galaxies'], [2e51, 'one per cent of everything'], [1.5e53, 'everything there is'],
];
export function holding(kg) {
  const k = kg / 1.5e53, w = k < 1e3 ? 1 : k < 1e6 ? 1e3 : k < 1e9 ? 1e6 : k < 1e12 ? 1e9 : 1e12;
  if (k > 2) return 'You are holding up everything there is, ' + (k < 1e15 ? Number((k / w).toPrecision(1)) + { 1: '', 1e3: ' thousand', 1e6: ' million', 1e9: ' billion', 1e12: ' trillion' }[w] + ' times over.' : 'more times than there is a word for.');
  let b = WEIGHTS[0]; for (const w of WEIGHTS) if (Math.abs(Math.log(w[0] / kg)) < Math.abs(Math.log(b[0] / kg))) b = w; return 'You are holding up ' + b[1] + '.';
}
export const mass = h => 1800 * .5 * .15 * h ** 3;
const sig = x => x >= 100 ? Math.round(x).toString() : x >= 10 ? x.toFixed(0) : x.toFixed(1).replace(/\.0$/, '');
export function size(h) {
  const LY = 9.4607e15;
  if (h < .01) return (h * 1e3).toFixed(1).replace(/\.0$/, '') + ' mm'; if (h < 1) return sig(h * 100) + ' cm'; if (h < 1000) return sig(h) + ' m'; if (h < 1e6) return sig(h / 1e3) + ' km';
  if (h < 1e12) { const k = Number((h / 1e3).toPrecision(2)); return k >= 1e6 ? sig(k / 1e6) + ' million km' : k.toLocaleString('en-GB') + ' km'; }
  if (h < LY * .1) { return sig(h / 1e12) + ' billion km'; } const y = h / LY; if (y < 1) return y.toFixed(1) + ' light years'; const k = Number(y.toPrecision(2)); return k >= 1e9 ? sig(k / 1e9) + ' billion light years' : k >= 1e6 ? sig(k / 1e6) + ' million light years' : k === 1 ? '1 light year' : k.toLocaleString('en-GB') + ' light years';
}
