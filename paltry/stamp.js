// All of the house's own lettering is inkjet, the way it is on an egg: a 5x7 dot matrix.

const DOTS = (() => {
  const src = `A7E11111E7E B7F49494936 C3E41414122 D7F4141221C E7F49494941 F7F09090901 G3E41415132 H7F0808087F I00417F4100 J2040413F01 K7F08142241 L7F40404040 M7F020C027F N7F0408107F O3E4141413E P7F09090906 Q3E4151215E R7F09192946 S4649494931 T01017F0101 U3F4040403F V1F2040201F W3F4038403F X6314081463 Y0708700807 Z6151494543 03E5149453E 100427F4000 24261514946 32141454B31 41814127F10 52745454539 63C4A494930 70171090503 83649494936 9064949291E -0808080808 .0060600000 ,0050300000 :0036360000 '0005030000 /2010080402 %2313086462 &3649552250 !00005F0000 ?0201510906 +08083E0808 (001C224100 )0041221C00 £487E494240`;
  const m = { ' ': [0, 0, 0, 0, 0] };
  for (const s of src.split(' ')) m[s[0]] = [1, 3, 5, 7, 9].map(i => parseInt(s.slice(i, i + 2), 16));
  return m;
})();
DOTS.A = [0x7E, 0x11, 0x11, 0x11, 0x7E];

const dotWidth = (s, p) => s.length * 6 * p - p;

/** Print `s` with dot pitch `p`; jitter and dropped dots make it look sprayed rather than typeset. */
function dots(c, s, x, y, p, { ink = '#b3122a', wobble = 0.12, fill = 0.92, seed = 1, slant = 0 } = {}) {
  const r = seeded(seed + s.length * 7), R = p * 0.5 * fill;
  c.fillStyle = ink;
  c.beginPath();
  for (const ch of s.toUpperCase()) {
    const g = DOTS[ch] || DOTS['?'];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) {
      if (!(g[i] >> j & 1)) continue;
      const a = x + (i + 0.5 + (r() - 0.5) * wobble + (7 - j) * slant) * p, b = y + (j + 0.5 + (r() - 0.5) * wobble) * p, q = R * (1 + (r() - 0.5) * wobble * 1.6);
      c.moveTo(a + q, b); c.arc(a, b, q, 0, TAU);
    }
    x += 6 * p;
  }
  c.fill();
}

/** Ink on a transparent square, projected onto the front of an egg. */
function stampTexture(lines, size = 1024) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const c = cv.getContext('2d');
  let y = lines.reduce((s, [, p]) => s - p * 10 / 2, size / 2);
  lines.forEach(([s, p, bow = 0], i) => { dots(c, s, (size - dotWidth(s, p)) / 2, y + bow, p, { seed: 11 + i, wobble: 0.22, ink: '#fff' }); y += p * 10; });
  return canvasTexture(cv, { srgb: false, wrap: gl.CLAMP_TO_EDGE });
}
