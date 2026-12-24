// Every instrument, made from arithmetic. play(name, midi, seconds) gives one note as samples. Runs in a worker, and in node for listening tests.
export const RATE = 32000;
const TAU = Math.PI * 2, hz = m => 440 * 2 ** ((m - 69) / 12);
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1, buf = s => new Float32Array(Math.max(64, Math.ceil(s * RATE)));

// Filters, applied in place: the usual second-order ones.
const biquad = (x, f, q, kind) => {
  const w = TAU * Math.min(.45, f / RATE), c = Math.cos(w), al = Math.sin(w) / 2 / q, a0 = 1 + al, [b0, b1, b2] = kind === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : kind === 'high' ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [al, 0, -al]; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], y = (b0 * v + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; } return x;
};
const low = (x, f, q = .7) => biquad(x, f, q, 'low'), high = (x, f) => biquad(x, f, .7, 'high'), band = (x, f, q) => biquad(x, f, q, 'band');
const mix = (...l) => { const o = new Float32Array(Math.max(...l.map(([x]) => x.length))); for (const [x, g = 1, at = 0] of l) { const s = Math.round(at * RATE); for (let i = 0; i < x.length && i + s < o.length; i++) o[i + s] += x[i] * g; } return o; };
const shape = (x, f) => { for (let i = 0; i < x.length; i++) x[i] = f(x[i], i / RATE); return x; };
const noise = s => shape(buf(s), rnd);
// Same loudness for every note: the loudest 60 ms decide, bass counts for less, and no peak goes past 1.4.
const level = x => { const w = Math.min(x.length, Math.round(.06 * RATE)); let e = 0, top = 1e-9, pk = 1e-6, p = 0; const h = new Float32Array(x.length); for (let i = 0; i < x.length; i++) { p += (x[i] - p) * .035; h[i] = (x[i] - p * .72) ** 2; e += h[i] - (i >= w ? h[i - w] : 0); top = Math.max(top, e); pk = Math.max(pk, Math.abs(x[i])); } const g = Math.min(.3 / Math.sqrt(top / w), 1.4 / pk); for (let i = 0; i < x.length; i++) x[i] *= g; const n = Math.min(200, x.length); for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n; return x; };

// A steady tone: harmonics with their own strengths, a shape in time, vibrato, breath and a slide into the note.
function tone(f, dur, { h, a = .02, r = .08, d = 0, s = 1, vib = 0, rate = 5.4, late = .15, breath = 0, scoop = 0, bright = 0, cents = [0], air = 2 }) {
  const N = Math.min(40, Math.floor(RATE * .46 / f)), amp = Array.from({ length: N }, (_, k) => h(k + 1, (k + 1) * f)), o = buf(dur + r);
  for (const c of cents) {
    const F = f * 2 ** (c / 1200); let p = Math.abs(rnd()) * TAU; const wob = Math.abs(rnd()) * TAU;
    for (let i = 0; i < o.length; i++) {
      const t = i / RATE, v = vib * Math.min(1, Math.max(0, (t - late) / .2)) * Math.sin(TAU * rate * t + wob); p += TAU * F * (1 + v - scoop * Math.exp(-t * 22)) / RATE; if (p > TAU) p -= TAU;
      const env = Math.min(1, t / a) * (d ? s + (1 - s) * Math.exp(-t / d) : 1) * (t > dur ? Math.max(0, 1 - (t - dur) / r) : 1), c2 = 2 * Math.cos(p), b = bright ? 1 - bright * (1 - env) : 1;
      let s0 = 0, s1 = Math.sin(p), g = 1, y = 0; for (let k = 0; k < N; k++) { y += amp[k] * g * s1; const n = c2 * s1 - s0; s0 = s1; s1 = n; g *= b; } o[i] += y * env;
    }
  }
  if (breath) { const n = band(noise(o.length / RATE), Math.min(6000, f * air), 1.2); let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < o.length; i++) { const t = i / RATE; o[i] += n[i] * breath * m * Math.min(1, t / a * 2) * (.6 + Math.exp(-t * 18)) * (t > dur ? Math.max(0, 1 - (t - dur) / r) : 1); } }
  return o;
}
const formant = (list, tilt = 1) => (k, f) => k ** -tilt * (.06 + list.reduce((n, [c, w, g]) => n + g * Math.exp(-(((f - c) / w) ** 2)), 0));

// A string set going by a short burst and left to ring (Karplus and Strong).
function pluck(f, dur, { bright = .5, ring = 1, pick = .2, hard = 1, buzz = 0, body = 0, damp = .06 } = {}) {
  const o = buf(dur + damp * 3), P = RATE / f * (1 + .001 * RATE / f / 39.5) - 1.5 + bright * .5, n = Math.floor(P), fr = P - n, d = new Float32Array(n + 2); let z = 0; for (let i = 0; i < d.length; i++) { z += (rnd() - z) * (.15 + .85 * bright) * hard; d[i] = z; } const c = Math.max(1, Math.floor(n * pick)), e = d.slice(); for (let i = 0; i < d.length; i++) d[i] = e[i] - e[(i + d.length - c) % d.length] * .9;
  const g = 10 ** (-3 / (f * ring * 1.6)); let i0 = 0, y1 = 0, dc = 0; for (let i = 0; i < o.length; i++) { const a = d[i0], b = d[(i0 + 1) % d.length]; let v = a + (b - a) * (1 - fr); const w = v * (.5 + bright * .5) + y1 * (.5 - bright * .5); y1 = v; v = w * g; if (buzz) v = v > buzz ? buzz + (v - buzz) * .4 : v; dc += (v - dc) * .001; d[i0] = v - dc; i0 = (i0 + 1) % d.length; o[i] = a * (i / RATE > dur ? Math.exp(-(i / RATE - dur) / damp) : 1); }
  if (body) { const b = band(o.slice(), body, 3); for (let i = 0; i < o.length; i++) o[i] += b[i] * .8; } return o;
}
// Struck things: partials [ratio, strength, seconds to fade].
function struck(f, dur, parts, { click = 0, drop = 0, cf = 3000 } = {}) {
  const o = buf(dur); for (const [m, g, t] of parts) { if (f * m > RATE * .46) continue; let p = 0; for (let i = 0; i < o.length; i++) { const s = i / RATE; p += TAU * f * m * (1 + drop * Math.exp(-s * 28)) / RATE; o[i] += g * Math.sin(p) * Math.exp(-s * 6.9 / t); } }
  if (click) { const n = band(noise(.03), cf, 1.5); for (let i = 0; i < n.length && i < o.length; i++) o[i] += n[i] * click * Math.exp(-i / RATE * 190); } return o;
}
const piano = (f, dur, { det = 1.5, soft = 0, ring = 1 } = {}) => { const o = buf(dur + .12), N = Math.min(22, Math.floor(14000 / f)); for (const c of [-det, det * .7]) for (let k = 1; k <= N; k++) { const F = f * k * Math.sqrt(1 + .0004 * k * k) * 2 ** (c / 1200), g = k ** -(1.1 + soft) * Math.abs(Math.sin(k * .42)) + .002, T = ring * 3.4 / (1 + k * .5) * (220 / f) ** .4; let p = 0; const q = TAU * F / RATE; for (let i = 0; i < o.length; i++) { p += q; const t = i / RATE; o[i] += g * Math.sin(p) * (.75 * Math.exp(-t * 6.9 / T) + .25 * Math.exp(-t * 2 / T)) * (t > dur ? Math.exp(-(t - dur) * 30) : 1); } } const n = low(noise(.05), 1400); for (let i = 0; i < n.length; i++) o[i] += n[i] * .5 * Math.exp(-i / RATE * 90) * (1 - soft * .7); return o; };
const drum = (f, t, { drop = 1, slap = .3, sf = 1800, st = .03, parts = [[1, 1, 1], [1.59, .5, .6], [2.14, .3, .45], [2.65, .2, .3]] } = {}) => { const o = struck(f, t * 1.4, parts.map(([m, g, d]) => [m, g, d * t]), { drop }); const n = band(noise(st * 4), sf, .8); for (let i = 0; i < n.length && i < o.length; i++) o[i] += n[i] * slap * Math.exp(-i / RATE / st); return o; };
const hiss = (t, f, { q = .8, hp = 4000, grains = 0, curve = 1 } = {}) => { const o = high(band(noise(t * 1.3), f, q), hp); return shape(o, (v, s) => v * Math.exp(-s * 6.9 / t * curve) * (grains ? .25 + .75 * Math.abs(Math.sin(s * grains * TAU / 2)) ** 3 : 1)); };
const metal = (t, base, n = 9) => { const o = buf(t * 1.2); for (let k = 0; k < n; k++) { const f = base * (1 + k * .37 + .21 * Math.abs(rnd())); let p = 0; for (let i = 0; i < o.length; i++) { p += f / RATE; o[i] += (p % 1 < .5 ? 1 : -1) * .12; } } return shape(high(o, base * 1.4), (v, s) => v * Math.exp(-s * 6.9 / t)); };

const AH = [[700, 160, 1], [1150, 190, .6], [2700, 350, .25], [3400, 400, .15]], OH = [[430, 120, 1], [820, 150, .5], [2600, 350, .12]], BOW = [[480, 200, 1], [1100, 500, .7], [2700, 900, .5]], saw = k => 1 / k, odd = k => (k % 2 ? 1 / k : .04 / k);
const chip = w => k => Math.sin(Math.PI * k * w) / k;
const I = {
  // breath
  bone: (f, d) => tone(f, d, { h: k => [1, .22, .1, .03][k - 1] || 0, a: .045, breath: .5, scoop: .03, vib: .006, rate: 4.6 }),
  ney: (f, d) => tone(f, d, { h: k => [1, .55, .35, .16, .08, .04][k - 1] || 0, a: .05, breath: .35, scoop: .025, vib: .008, rate: 5 }),
  shaku: (f, d) => tone(f, d, { h: k => [1, .5, .2, .12, .05][k - 1] || 0, a: .06, breath: .7, scoop: .07, vib: .014, rate: 4.4, late: .12, air: 3 }),
  recorder: (f, d) => tone(f, d, { h: k => [1, .08, .22, .02, .06][k - 1] || 0, a: .018, breath: .12, vib: .003 }),
  aulos: (f, d) => tone(f, d, { h: formant([[900, 350, 1], [2100, 600, .8], [3600, 800, .4]], .5), a: .02, vib: .005, breath: .04, cents: [-5, 6] }),
  shawm: (f, d) => tone(f, d, { h: formant([[1100, 320, 1], [2600, 600, .9], [4200, 900, .4]], .45), a: .015, vib: .004, scoop: .015 }),
  clarinet: (f, d) => tone(f, d, { h: k => odd(k) * (k > 9 ? .3 : 1), a: .035, breath: .04, vib: .003 }),
  bassoon: (f, d) => tone(f, d, { h: formant([[480, 160, 1], [1200, 300, .4], [2300, 500, .15]], .5), a: .025, breath: .03, vib: .006 }),
  tuba: (f, d) => tone(f, d, { h: formant([[260, 200, 1], [600, 300, .35]], .7), a: .025, bright: .3, r: .05 }),
  brass: (f, d) => tone(f, d, { h: formant([[1200, 900, 1], [2600, 1200, .4]], .75), a: .03, d: .25, s: .75, bright: .35, vib: .004, scoop: .02 }),
  mute: (f, d) => tone(f, d, { h: formant([[1600, 420, 1], [3000, 700, .5]], .45), a: .025, vib: .008, scoop: .03 }),
  growl: (f, d) => shape(tone(f, d, { h: saw, a: .05, scoop: -.12, cents: [-9, 9, 21] }), (v, t) => Math.tanh(v * 1.6) * (.65 + .35 * Math.sin(TAU * 31 * t))),
  accord: (f, d) => tone(f, d, { h: formant([[900, 700, 1], [2400, 900, .5]], .7), a: .03, cents: [-11, 0, 12] }),
  // voices
  monks: (f, d) => tone(f, d, { h: formant(OH, .5), a: .07, r: .16, vib: .006, rate: 4.8, cents: [-14, -4, 6, 15], breath: .02 }),
  choir: (f, d) => tone(f, d, { h: formant(AH, .5), a: .08, r: .2, vib: .009, rate: 5.6, cents: [-13, -5, 4, 13], breath: .03 }),
  // bows
  strings: (f, d) => tone(f, d, { h: formant(BOW, .85), a: .06, r: .14, vib: .006, cents: [-10, -3, 5, 11] }),
  short: (f, d) => tone(f, Math.min(d, .11), { h: formant(BOW, .7), a: .006, r: .07, d: .08, s: .5, cents: [-9, 0, 9] }),
  violin: (f, d) => tone(f, d, { h: formant([[520, 180, 1], [1300, 400, .8], [3000, 900, .6]], .7), a: .04, vib: .012, rate: 5.8, late: .06, scoop: .012 }),
  theremin: (f, d) => tone(f, d + .03, { h: k => [1, .28, .09, .03][k - 1] || 0, a: .05, r: .09, vib: .017, rate: 6, late: .04, scoop: .05 }),
  // pipes and reeds in boxes
  pipes: (f, d) => tone(f, d, { h: k => ({ 1: 1, 2: .7, 3: .45, 4: .5, 6: .3, 8: .28, 12: .12, 16: .09 })[k] || .02, a: .03, r: .12, cents: [-3, 3], breath: .03 }),
  street: (f, d) => tone(f, Math.min(d, .2), { h: k => ({ 1: 1, 2: .35, 3: .3, 4: .3, 6: .12, 8: .1 })[k] || .01, a: .008, r: .04, breath: .18, cents: [-7, 7], air: 4 }),
  hammond: (f, d) => shape(tone(f, d, { h: k => ({ 1: .9, 2: .8, 3: .75, 4: .25, 6: .12, 8: .2 })[k] || 0, a: .004, r: .03 }), (v, t) => Math.tanh(v * .9) * (1 + .16 * Math.sin(TAU * 6.7 * t)) + .25 * Math.sin(TAU * f * 3 * t) * Math.exp(-t * 14)),
  vox: (f, d) => tone(f, d, { h: k => (k % 2 ? 1 : .5) / k ** .8, a: .006, r: .03, vib: .007, rate: 6.5, late: 0 }),
  // strings under fingers
  harp: (f, d) => pluck(f, Math.max(d, .7), { bright: .35, ring: 1.5, pick: .45, damp: .2 }),
  lyre: (f, d) => pluck(f, Math.max(d, .5), { bright: .5, ring: .9, pick: .3, body: 500, damp: .15 }),
  lute: (f, d) => pluck(f, Math.max(d, .5), { bright: .62, ring: 1, pick: .22, body: 330, damp: .12 }),
  koto: (f, d) => pluck(f, Math.max(d, .6), { bright: .8, ring: 1.2, pick: .12, damp: .16 }),
  shami: (f, d) => mix([pluck(f, Math.max(d, .22), { bright: .85, ring: .45, pick: .08, buzz: .22, damp: .05 })], [struck(230, .06, [[1, .8, .05], [2.3, .4, .03]], { click: .9, cf: 2300 }), .9]),
  sitar: (f, d) => mix([pluck(f, Math.max(d, .9), { bright: .93, ring: 1.9, pick: .1, buzz: .10, damp: .3 })], [pluck(f * 2, 1.1, { bright: .9, ring: 1.6, buzz: .05 }), .22, .03], [pluck(f * 1.5, 1, { bright: .9, ring: 1.4, buzz: .05 }), .10, .05]),
  tambura: (f, d) => pluck(f, d, { bright: .96, ring: 3.2, pick: .05, buzz: .07, damp: .4 }),
  pizz: (f, d) => pluck(f, .22, { bright: .3, ring: .3, pick: .3, body: 420, damp: .06 }),
  upright: (f, d) => mix([pluck(f, Math.max(d, .35), { bright: .22, ring: 1.1, pick: .3, body: 120, damp: .05 })], [drum(90, .05, { slap: .2 }), .3]),
  bass: (f, d) => shape(low(pluck(f, d, { bright: .5, ring: 1.2, pick: .15, damp: .03 }), 1300), v => Math.tanh(v * 1.4)),
  twang: (f, d) => shape(pluck(f, Math.max(d, .5), { bright: .8, ring: 1.3, pick: .1, damp: .15 }), (v, t) => v * (.72 + .28 * Math.sin(TAU * 7.5 * t))),
  fuzz: (f, d) => low(shape(mix([pluck(f, d + .2, { bright: .7, ring: 4, damp: .08 })], [pluck(f * 1.4983, d + .2, { bright: .7, ring: 4, damp: .08 }), .6]), v => Math.tanh(v * 14)), 2600, 1.1),
  // hammers
  piano: (f, d) => piano(f, d), tack: (f, d) => piano(f, d, { det: 9, ring: .8 }), felt: (f, d) => piano(f, d + .3, { soft: .7, ring: 1.4 }),
  harpsi: (f, d) => mix([pluck(f, d, { bright: .9, ring: 1, pick: .1, damp: .04 })], [pluck(f * 2, d, { bright: .9, ring: .7, pick: .1, damp: .04 }), .45]),
  musicbox: f => struck(f, 1.1, [[1, 1, 1], [2.01, .12, .5], [5.4, .3, .22], [8.9, .1, .1]], { click: .25, cf: 5000 }),
  celesta: f => struck(f, 1, [[1, 1, 1], [3, .14, .4], [4.1, .16, .2]], { click: .1 }),
  glock: f => struck(f, 1, [[1, 1, 1], [2.76, .35, .4], [5.4, .18, .18]], { click: .2, cf: 6000 }),
  vibes: f => shape(struck(f, 1.5, [[1, 1, 1.7], [3.98, .25, .5], [10.2, .06, .1]], { click: .08 }), (v, t) => v * (.8 + .2 * Math.sin(TAU * 5.2 * t))),
  toy: f => struck(f, .5, [[1, 1, .5], [2.8, .5, .25], [5.6, .25, .12], [7.9, .15, .08]], { click: .5, cf: 3600 }),
  saron: f => mix([struck(f, 1.6, [[1, 1, 1.6], [2.71, .35, .5], [5.2, .2, .2]], { click: .35, cf: 3400 })], [struck(f * 1.011, 1.6, [[1, 1, 1.6], [2.74, .3, .5]]), .8]),
  bonang: f => mix([struck(f, .8, [[1, 1, .7], [1.52, .3, .3], [2.6, .25, .2]], { click: .25 })], [struck(f * 1.013, .8, [[1, 1, .7]]), .7]),
  bell: f => struck(f, 4, [[.5, .5, 4], [1, 1, 3], [1.19, .7, 2.2], [1.5, .5, 1.6], [2, .7, 1.3], [2.51, .3, .8], [3.01, .25, .6], [4.1, .2, .3]], { click: .3 }),
  gong: f => shape(mix([struck(f, 5, [[1, 1, 5], [1.48, .5, 3], [2.03, .45, 2.4], [2.9, .3, 1.6], [3.7, .2, 1]], { drop: .02 })], [struck(f * 1.017, 5, [[1, .9, 5]]), 1]), (v, t) => v * Math.min(1, t / .012)),
  // electricity
  square: (f, d) => tone(f, d, { h: chip(.25), a: .002, r: .01, d: .12, s: .55, vib: .006, rate: 7, late: .1 }), arp: (f, d) => tone(f, d * .8, { h: chip(.125), a: .002, r: .008, d: .05, s: .4 }),
  tri: (f, d) => shape(tone(f, d, { h: k => (k % 2 ? (k % 4 === 1 ? 1 : -1) / k / k : 0), a: .002, r: .01 }), v => Math.round(v * 8) / 8),
  sine: (f, d) => tone(f, d, { h: k => [1, .06][k - 1] || 0, a: .008, r: .25, d: .3, s: .4 }), sub: (f, d) => tone(f, d, { h: k => [1, .3, .1][k - 1] || 0, a: .006, r: .05 }), pad: (f, d) => low(tone(f, d, { h: saw, a: .12, r: .3, cents: [-12, 0, 13] }), 1100),
};
const K = {
  stomp: () => mix([drum(58, .34, { slap: .25, sf: 300, st: .05 })], [low(noise(.2), 500), .3]), frame: () => drum(118, .5, { slap: .35, sf: 1500 }), tap: () => drum(240, .14, { slap: .8, sf: 2600, st: .012 }), stones: () => struck(1900, .09, [[1, 1, .05], [1.7, .6, .03], [2.6, .4, .02]], { click: 1, cf: 4200 }),
  sistrum: () => mix([metal(.13, 3400, 7)], [hiss(.13, 7000, { grains: 60 }), .8]), clap: () => { const o = buf(.2); for (const [at, g] of [[0, .7], [.011, .8], [.023, 1]]) { const n = band(noise(.15), 1500, 1.1); for (let i = 0; i < n.length; i++) { const j = i + Math.round(at * RATE); if (j < o.length) o[j] += n[i] * g * Math.exp(-i / RATE * 55); } } return o; },
  sticks: () => struck(1450, .1, [[1, 1, .06], [2.4, .5, .03]], { click: .6 }), krotala: () => struck(1050, .08, [[1, 1, .035], [1.83, .9, .03], [3.1, .5, .02]], { click: 1.2, cf: 2600 }), plank: () => struck(420, .3, [[1, 1, .16], [2.76, .6, .1], [5.1, .3, .05]], { click: .5, cf: 1800 }),
  kendang: () => drum(152, .32, { drop: .5, slap: .4, sf: 1100 }), kendang2: () => drum(300, .14, { drop: .2, slap: .7, sf: 2300 }), taiko: () => mix([drum(66, .8, { drop: .6, slap: .5, sf: 900, st: .02 })], [drum(132, .3), .3]), taiko2: () => drum(170, .22, { slap: .7, sf: 1900, st: .01 }), block: () => struck(840, .12, [[1, 1, .07], [1.52, .5, .05]], { click: .5 }), block2: () => struck(610, .12, [[1, 1, .08], [1.52, .5, .05]], { click: .5 }),
  tamb: () => mix([metal(.09, 5200, 8), .8], [hiss(.10, 8000, { grains: 45 }), 1], [drum(210, .06, { slap: .4 }), .25]), tabor: () => mix([drum(150, .24, { slap: .5 })], [hiss(.12, 2600, { hp: 1200 }), .35]), kane: () => struck(1720, .4, [[1, 1, .3], [1.61, .7, .2], [2.9, .5, .12]], { click: .4 }), tick: () => struck(3100, .03, [[1, 1, .012], [1.9, .6, .008]], { click: .8, cf: 5200 }), shutter: () => mix([hiss(.03, 3000, { hp: 1500 })], [hiss(.025, 2200, { hp: 900 }), .8, .045]), triangle: () => struck(3900, 1.2, [[1, 1, 1.2], [1.41, .6, .8], [2.05, .4, .4]], { click: .2 }),
  timp: () => drum(110, .9, { drop: .06, slap: .25, sf: 700, parts: [[1, 1, 1], [1.5, .6, .7], [1.98, .4, .5], [2.44, .2, .3]] }), snare: () => mix([drum(185, .13, { slap: .4 })], [hiss(.16, 4200, { hp: 1200 }), .9]), roll: () => mix([drum(190, .07, { slap: .3 }), .5], [hiss(.07, 4200, { hp: 1500 }), .7]), crash: () => mix([metal(1.3, 3000, 10), .7], [hiss(1.5, 7000, { hp: 3000 }), 1]), bigdrum: () => drum(52, .55, { drop: .4, slap: .35, sf: 420, st: .03 }),
  engine: () => shape(low(noise(.12), 700, 2), (v, t) => Math.tanh(v * 5) * Math.exp(-t * 26)), crackle: () => { const x = band(noise(.9), 500, 3); return shape(x, (v, t) => Math.tanh(v * 5 * (.6 + .4 * Math.sin(TAU * (18 + 60 * t) * t))) * Math.min(1, t / .1) * Math.exp(-t * 2.4)); }, anvil: () => struck(1240, .5, [[1, 1, .5], [1.67, .8, .35], [2.43, .7, .25], [3.9, .5, .12]], { click: .7, cf: 5000 }), steam: () => hiss(.25, 6000, { hp: 3000, curve: .8 }),
  ride: () => mix([metal(.35, 4600, 9), .5], [struck(3300, .3, [[1, .6, .3], [1.5, .4, .2]], { click: .5, cf: 6000 }), .5]), brush: () => shape(high(band(noise(.2), 3600, .6), 1500), (v, t) => v * Math.min(1, t / .02) * Math.exp(-t * 16)), hat: () => metal(.045, 6500, 8), open: () => metal(.22, 6200, 9), kick: () => drum(54, .3, { drop: 2.2, slap: .5, sf: 2200, st: .006 }), kick2: () => drum(48, .42, { drop: 3.4, slap: .35, sf: 3000, st: .004, parts: [[1, 1, 1]] }), snare2: () => mix([drum(205, .11, { slap: .3 })], [hiss(.13, 3600, { hp: 900 }), 1.1]),
  tabla: () => struck(330, .4, [[1, 1, .4], [2, .5, .28], [3, .35, .2]], { click: .4 }), baya: () => { const o = buf(.45); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / RATE; p += TAU * (82 + 40 * Math.min(1, t / .16)) / RATE; o[i] = Math.sin(p) * Math.exp(-t * 8); } return o; }, reverse: () => shape(high(band(noise(.95), 5000, .5), 1500), (v, t) => v * (t / .95) ** 3 * (t > .9 ? Math.max(0, 1 - (t - .9) / .05) : 1)),
  bit: () => { const o = buf(.12); let v = 1; for (let i = 0; i < o.length; i++) { if (i % 5 === 0) v = rnd() > 0 ? 1 : -1; o[i] = v * Math.exp(-i / RATE * 34); } return o; }, bithat: () => { const o = buf(.03); let v = 1; for (let i = 0; i < o.length; i++) { if (i % 2 === 0) v = rnd() > 0 ? 1 : -1; o[i] = v * Math.exp(-i / RATE * 120); } return o; }, bitkick: () => { const o = buf(.13); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / RATE; p += (40 + 260 * Math.exp(-t * 34)) / RATE; o[i] = (Math.abs((p % 1) * 4 - 2) - 1) * Math.exp(-t * 9); } return o; },
};
export function play(name, midi, dur) { seed = 1 + (name.charCodeAt(0) * 7919 + name.length * 104729 + Math.round(midi * 131)) % 2147483646; return level(name in K ? K[name]() : I[name](hz(midi), dur)); }
export const isDrum = n => n in K;

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = ({ data: [id, ...a] }) => { const x = play(...a); postMessage([id, x], [x.buffer]); };
