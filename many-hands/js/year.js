// The year: where the Sun is at every second, which day's holes it is shining through, the weather, the camera and the captions.
'use strict';
// Per day: grass at the root and the tip, bare ground, height of the grass, snow, haze, cloud, wind, motes (fall, drift, amount, flutter), camera at the start and end (position, target, field of view).
const C3 = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const SEASON = [
  { root: C3('#2c3a14'), tip: C3('#8f9c3c'), bare: C3('#7d6a46'), tall: .42, snow: 0, haze: 0.50, cloud: 0.56, wind: .6, mote: [.05, .5, .5, 1], cam: [[0, [10, 7, 41, .4, 8.8, 2, 40]], [.45, [3, 17, 39, 0, 8.0, 3, 40]], [1, [-9, 25, 37, -.6, 7.0, 4, 40]]] },
  { root: C3('#2f3c13'), tip: C3('#9aa03e'), bare: C3('#7d6a46'), tall: .50, snow: 0, haze: 0.3, cloud: 0.66, wind: 1, mote: [.05, .8, .6, 1], cam: [[0, [-13, 19, 36, 0, 7.4, 4, 40]], [1, [7, 28, 33, 0, 5.8, 6, 40]]] },
  { root: C3('#3b3c15'), tip: C3('#b39d48'), bare: C3('#86704a'), tall: .52, snow: 0, haze: 0.4, cloud: 0.5, wind: 1.2, mote: [.04, 1.2, .7, 1], cam: [[0, [14, 6, 39, 0, 8.8, 2, 40]], [1, [-11, 9, 40, 0, 8.6, 2, 40]]] },
  { root: C3('#4a3c17'), tip: C3('#cb9f4c'), bare: C3('#86704a'), tall: .50, snow: 0, haze: 0.52, cloud: 0.58, wind: .8, mote: [.03, .5, .8, 1], cam: [[0, [-14, 10, 40, 0, 8.2, 3, 40]], [.45, [7, 16, 38, 0, 7.4, 4, 40]], [.76, [-3, 9, 39, 0, 8.0, 3, 40]], [1, [-23, 4.6, 29, 2.4, 7.6, 1, 42]]] },
  { root: C3('#4b3917'), tip: C3('#bd8a40'), bare: C3('#7b6442'), tall: .44, snow: 0, haze: 0.36, cloud: 0.7, wind: 1.7, mote: [.10, 2.4, .5, 1], cam: [[0, [7, 8, 38, 0, 8.2, 2, 40]], [1, [-5, 14, 38, 0, 7.8, 3, 40]]] },
  { root: C3('#452f16'), tip: C3('#ad7238'), bare: C3('#6e573b'), tall: .38, snow: 0, haze: 0.46, cloud: 0.6, wind: 1.4, mote: [.14, 2.0, .5, 1], cam: [[0, [-11, 7, 38, .4, 8.8, 2, 40]], [1, [7, 12, 41, .2, 8.4, 3, 40]]] },
  { root: C3('#3b2b18'), tip: C3('#8f6a40'), bare: C3('#5f4d38'), tall: .32, snow: 0, haze: 0.58, cloud: 0.72, wind: 1.8, mote: [.10, 1.6, .4, 1], cam: [[0, [9, 7, 38, 0, 8.0, 2, 40]], [.5, [4, 9, 39, 0, 8.0, 2, 40]], [1, [-2, 17, 50, 0, 8.4, 4, 40]]] },
  { root: C3('#33291b'), tip: C3('#7e674a'), bare: C3('#544636'), tall: .27, snow: .12, haze: 0.86, cloud: 0.62, wind: .4, mote: [.03, .3, .6, 1], cam: [[0, [-9, 5.5, 35, 0, 6.6, 2, 38]], [1, [4, 7.5, 32, 0, 6.6, 2, 38]]] },
  { root: C3('#33291b'), tip: C3('#85735a'), bare: C3('#544636'), tall: .22, snow: .78, haze: 0.62, cloud: 0.6, wind: .9, mote: [1.1, .9, 1, .8], cam: [[0, [10, 6, 38, 0, 7.4, 2, 40]], [1, [-7, 9, 45, 0, 8.2, 3, 40]]] },
  { root: C3('#33291b'), tip: C3('#85735a'), bare: C3('#544636'), tall: .18, snow: 1, haze: 0.62, cloud: 0.42, wind: .5, mote: [.35, .3, .45, .8], cam: [[0, [-9, 6, 39, 0, 7.8, 2, 40]], [.36, [-3, 5.5, 34, 0, 6.6, 2, 40]], [.62, [0, 9, 42, 0, 9.0, 2, 40]], [1, [3, 14, 57, 0, 9.8, 3, 40]]] }];
// buttercups, then clover, then heather, then nothing
SEASON.forEach((s, i) => { s.flower = [[.85, .62, .04, .9], [.80, .70, .62, .8], [.42, .14, .40, .75], [.45, .20, .32, .45]][i] || [.4, .3, .2, 0]; });
const MACRO = { a: [2.1, 4.9, 3.0, .7, 5.5, 1.1, 32], b: [1.7, 5.5, 4.2, .5, 5.9, 1.1, 34] }, MOONCAM = [[0, [11, 8, 42, 0, 8.8, 2, 40]], [.4, [5, 17, 39, 0, 7.6, 4, 40]], [1, [-7, 24, 37, 0, 6.4, 5, 40]]];
// Along a list of [when, camera], with a smooth turn at every stop.
const along = (K, u) => { let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++; const [t0, A] = K[i], [t1, B] = K[i + 1], t = clamp((u - t0) / (t1 - t0)), a = (K[i - 1] || K[i])[1], b = (K[i + 2] || K[i + 1])[1]; return A.map((x, k) => hermite(x, B[k], (B[k] - a[k]) / 2, (b[k] - x) / 2, t)); };

const YEAR = [], say = []; let END = 0;
{
  const add = (len, o) => { YEAR.push({ t0: END, t1: END + len, len, ...o }); END += len; return YEAR[YEAR.length - 1]; };
  const night = (len, from, to, o = {}) => add(len, { kind: 'night', from, to, ...o }), count = '#';
  const intro = add(6.4, { kind: 'intro', day: 0, h0: -101, h1: DAYS[0].h0 }); say.push([.4, 2.9, 'Nobody knows who drilled it.'], [3.1, 6.6, count]);
  for (let i = 0; i < 10; i++) {
    const s = add(DAYS[i].len, { kind: 'film', day: i, h0: DAYS[i].h0, h1: DAYS[i].h1, rate: 1 });
    if (i === 0) say.push([s.t0 + 4.6, s.t0 + 8.6, 'Nothing moves except the Sun. And the sheep.']); if (i === 9) say.push([s.t0 + DAYS[9].lead + DAYS[9].film + 8.0, s.t1 - .6, 'There is room for yours.']);
    if (i < 9) night(i ? 4.2 : 4.6, i, i + 1);
  }
  const n = night(8.6, 9, 0, { moonrise: true }); say.push([n.t0 + 1.0, n.t0 + 3.4, 'The longest night of the year.'], [n.t0 + 3.8, n.t0 + 8.8, 'A full Moon at midwinter takes the road the Sun takes at midsummer.']);
  const m = add(DAYS[0].len, { kind: 'film', day: 0, h0: DAYS[0].h0, h1: DAYS[0].h1, rate: 1, moon: true }); say.push([m.t0 + 4.4, m.t0 + 8.2, 'The stone can’t tell the difference.']);
  const p = night(5.4, 0, 8, { moonset: true }); say.push([p.t0 + .4, p.t0 + 3.4, 'The days get longer from here.'], [p.t0 + 3.8, p.t0 + 9.4, 'You get every one of them back.']);
  for (let i = 8; i > 0; i--) { const len = 2.3 + Math.min(DAYS[i].film, 12) * .14; add(len, { kind: 'film', day: i, h0: DAYS[i].h0, h1: DAYS[i].h1, rate: DAYS[i].len / len, back: true }); night(i > 1 ? 1.5 : 4.2, i, i - 1, { back: true, last: i === 1 }); }
}
const mixA = (a, b, t) => a.map((x, i) => lerp(x, b[i], t)), hermite = (a, b, va, vb, t) => { const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * va + (3 * t2 - 2 * t3) * b + (t3 - t2) * vb; };
const speed = (s, len) => (s.h1 - s.h0) / s.len * len;
const smooth3 = t => t * t * (3 - 2 * t);

// Everything about one moment. T is in seconds and wraps round.
function moment(T) {
  T = ((T % END) + END) % END; let k = YEAR.findIndex(s => T < s.t1); if (k < 0) k = YEAR.length - 1; const s = YEAR[k], u = (T - s.t0) / s.len, o = { T, seg: s, k, u, moonE: 0, moonH: 0, day: -1, step: -9, aurora: 0 };
  const prev = YEAR[(k + YEAR.length - 1) % YEAR.length], next = YEAR[(k + 1) % YEAR.length]; let A, B, w = 0;
  if (s.kind === 'intro') { o.h = lerp(s.h0, s.h1, u); o.dec = DAYS[0].dec; A = B = SEASON[0]; const e = u; o.cam = mixA(mixA(MACRO.a, MACRO.b, ease(-.3, 1, e)), along(SEASON[0].cam, 0), ease(.42, 1, e)); }
  else if (s.kind === 'film') {
    const h = lerp(s.h0, s.h1, u); o.day = s.day; o.step = u * s.len * s.rate * STEPS; o.rate = s.rate;
    if (s.moon) { o.moonH = h; o.moonE = 1; o.h = h + 180; o.dec = -23.44; A = B = SEASON[9]; o.cam = along(MOONCAM, u); o.aurora = .5; } else { o.h = h; o.dec = DAYS[s.day].dec; A = B = SEASON[s.day]; o.cam = along(A.cam, s.back ? .1 + .3 * u : u); }
  } else {
    const h0 = prev.moon ? prev.h1 + 180 : prev.h1, h1 = next.kind === 'intro' ? next.h0 + 360 : next.moon ? next.h0 + 180 : next.h0 + 360, S0 = speed(prev, s.len), S1 = speed(next, s.len); o.h = hermite(h0, h1, S0, S1, u); w = ease(.3, .7, u);
    const d0 = prev.moon ? -23.44 : DAYS[s.from].dec, d1 = next.moon ? -23.44 : DAYS[s.to].dec; o.dec = lerp(d0, d1, w); A = SEASON[prev.moon ? 9 : s.from]; B = SEASON[next.moon ? 9 : s.to];
    const at = (q, e) => q.kind === 'intro' ? MACRO.a : along(q.moon ? MOONCAM : SEASON[q.day].cam, q.back ? e ? .4 : .1 : e); o.cam = mixA(at(prev, 1), at(next, 0), smooth3(u));
    if (s.moonrise) { o.moonH = o.h - 180; o.moonE = ease(.25, .8, u); o.aurora = ease(.3, .8, u); } if (s.moonset) { o.moonH = o.h - 180; o.moonE = 1 - ease(.1, .5, u); o.aurora = .5 * (1 - u); }
    // the film goes on for a moment at either end, so nothing is cut off while the Sun is still in the south
    if (u < .5) { o.day = prev.day; o.step = 1e6; } else { o.day = next.day; o.step = -9; }
  }
  o.date = o.dec; o.S = {}; for (const q of ['tall', 'snow', 'haze', 'cloud', 'wind']) o.S[q] = lerp(A[q], B[q], w); for (const q of ['root', 'tip', 'bare', 'mote', 'flower']) o.S[q] = mixA(A[q], B[q], w);
  o.sun = heaven(o.h, o.dec); o.moon = heaven(o.moonH, 23.44);
  // the length of the year already gone, for the stars: the Sun's place on the ecliptic
  const q = clamp(Math.sin(o.dec * RAD) / Math.sin(23.44 * RAD), -1, 1), back = s.back || s.moonset, lon = back ? Math.asin(q) : Math.PI - Math.asin(q), eps = 23.44 * RAD; o.sid = Math.atan2(Math.cos(eps) * Math.sin(lon), Math.cos(lon)) + o.h * RAD; return o;
}
