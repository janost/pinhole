// Colours go round in a loop: a window is a little further along than the desktop it lies on, so the hue runs down into the depth and comes back.
// Each set has a loop for the paper and a loop for the ink that is legible on it.

const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, gam = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.max(0, v) ** (1 / 2.4) - .055);
const lab = hex => {
  const [r, g, b] = [1, 3, 5].map(n => lin(parseInt(hex.slice(n, n + 2), 16)));
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
};
const rgb = ([L, a, b]) => {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(gam);
};

/** 256 steps round the loop. Ink changes sharply, so that it is never halfway between dark and light for long. */
export function loop(list, sharp) {
  const stops = list.map(lab), out = new Uint8ClampedArray(1024), n = stops.length;
  for (let i = 0; i < 256; i++) {
    const u = i / 256 * n, k = Math.floor(u), f = u - k, h = Math.max(0, Math.min(1, (f - .36) / .28)), g = sharp ? h * h * (3 - 2 * h) : f * f * (3 - 2 * f) * .5 + f * .5, p = stops[k % n], q = stops[(k + 1) % n];
    out.set([...rgb(p.map((v, j) => v + (q[j] - v) * g)), 255], i * 4);
  }
  return out;
}

const SETS = {
  dusk:    [['#1c1147', '#5a1e8c', '#cf2a80', '#ff6b3f', '#ffbd4a', '#fff1cf', '#74d3c4', '#1a6a86'], ['#ffd9a0', '#ffc6e0', '#fff3d8', '#2a0f4a', '#6a1450', '#7a1f6a', '#17304f', '#ffe9b8']],
  reef:    [['#06283d', '#0b6e75', '#2fc4a0', '#d9f2b4', '#ffe066', '#ff8552', '#e6395f', '#5c1a5e'], ['#ffd76a', '#fff3c4', '#0a3040', '#1b5e63', '#8a2a4a', '#3d0f3a', '#ffe7c0', '#ffc2a6']],
  sherbet: [['#fff4e6', '#ffd1dc', '#ff8fab', '#c77dff', '#5a8dee', '#7fe0d8', '#d8f5a2', '#ffe98a'], ['#e0356b', '#a01e58', '#4d0f45', '#fff2fb', '#fdf7e0', '#14505e', '#2c6148', '#c4462e']],
  garden:  [['#0c2a24', '#14614a', '#57a639', '#c9db4b', '#fff0a8', '#ffb3b8', '#ec4f7d', '#6b1d5c'], ['#ffe08a', '#ffeec0', '#0e2f22', '#1d4d33', '#c23a5e', '#7a1743', '#fff0dc', '#ffc9b8']],
  ember:   [['#17090f', '#4a0d24', '#a51c2f', '#ee4f27', '#ffa62b', '#ffe39a', '#f9f3e3', '#7c93b8', '#26314f'], ['#ffb347', '#ffd08a', '#fff0d0', '#2c0813', '#561022', '#a51c2f', '#c0392b', '#141a30', '#ffcf9a']],
  blossom: [['#141033', '#1a1440', '#211a52', '#2a2266', '#332a78', '#2b2a70', '#1f2160', '#171648'], ['#f0c9a0', '#d99a7a', '#d8607a', '#ff5f92', '#ff9db8', '#ffd0d6', '#fff0c8', '#ffd98a']],
  moss:    [['#06201d', '#08292a', '#0a3334', '#0c3d3a', '#0f463c', '#0c3b33', '#092f2a', '#072622'], ['#f3f0b0', '#c4e07a', '#7fd35a', '#38c172', '#4fe0b0', '#b8f5c8', '#fff6b8', '#ffe27a']],
};
/** Sets whose ink is legible on all of the paper. With the others, a drawing seen through clear windows keeps to colours near the background's own. */
export const WHOLE = ['blossom', 'moss'];
export const set = name => SETS[name].map((list, n) => loop(list, n === 1 && !WHOLE.includes(name)));
