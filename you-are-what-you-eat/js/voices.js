// Every sound, made from numbers once at the start. Notes are at A3 and get played faster or slower.
const { sin, cos, exp, PI, max, min, abs, floor, tanh, random } = Math, TAU = PI * 2;
export const BASE = 220;
const make = (sr, secs, f) => { const n = floor(sr * secs), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = f(i / sr, i); const e = floor(sr * .012); for (let i = 0; i < e; i++) o[n - 1 - i] *= i / e; return o; };
const level = (a, peak) => { let m = 1e-9; for (const v of a) m = max(m, abs(v)); for (let i = 0; i < a.length; i++) a[i] *= peak / m; return a; };
/** A plucked string: a burst of noise going round a delay line that dulls it. */
function pluck(sr, secs, bright, body) { const N = Math.round(sr / BASE), d = new Float32Array(N); let p = 0; for (let i = 0; i < N; i++) { const w = random() * 2 - 1; p = p * (1 - bright) + w * bright; d[i] = p * (i < N * .5 ? 1 : .6); } let k = 0, last = 0; return make(sr, secs, t => { const v = d[k], n = d[(k + 1) % N]; d[k] = (v * .5 + n * .5) * body; k = (k + 1) % N; last += (v - last) * .7; return last * min(1, t * 900); }); }
const partials = (sr, secs, list) => make(sr, secs, t => list.reduce((s, [r, a, d]) => s + sin(TAU * BASE * r * t) * a * exp(-t * d), 0) * min(1, t * 1400));
/** A voice saying one vowel: a buzz through three resonances. */
function vowel(sr, secs, F, f0, env, glide = 0) { const st = F.map(() => [0, 0]); let ph = 0; return make(sr, secs, t => { ph += (f0(t) + glide * t) / sr; const x = (2 * (ph % 1) - 1) * .5 + (random() - .5) * .05; let o = 0; F.forEach(([f, bw, a], i) => { const r = exp(-PI * bw / sr), c = 2 * r * cos(TAU * f / sr), y = x * (1 - r) + c * st[i][0] - r * r * st[i][1]; st[i][1] = st[i][0]; st[i][0] = y; o += y * a; }); return o * env(t); }); }
const bell = (t, a, r) => min(1, t / a) * exp(-t * r);
/** Lots of little cracks: what a mouthful sounds like. */
function crunch(sr, secs, rate, freq, ring, wet) { const hits = []; for (let t = 0; t < secs * .7;) { hits.push([t, freq * (.6 + random() * .9), .35 + random() * .65]); t += -Math.log(1 - random()) / rate; } let lp = 0; return make(sr, secs, t => { let s = 0; for (const [h, f, a] of hits) { const u = t - h; if (u > 0 && u < .09) s += (sin(TAU * f * u) * ring + (random() * 2 - 1) * (1 - ring)) * a * exp(-u * (90 - ring * 45)); } lp += (s - lp) * wet; return lp * exp(-t * 3); }); }
export function voices(sr) {
  const V = {};
  V.orchard = level(pluck(sr, 1.8, .55, .9965), .8);
  V.garden = level(pluck(sr, 2.2, .25, .9985), .8);
  V.sea = level(make(sr, 1.0, t => { const f = BASE * (1 + .6 * exp(-t * 34)); return (sin(TAU * f * t) + .25 * sin(TAU * f * 4.02 * t) * exp(-t * 26)) * bell(t, .003, 6.5); }), .7);
  V.birds = level(make(sr, .8, t => { const v = 1 + .012 * sin(TAU * 6 * t) * min(1, t * 4), chirp = 1 + .9 * exp(-t * 60); return (sin(TAU * BASE * 2 * v * chirp * t) + .18 * sin(TAU * BASE * 4 * v * t) + (random() - .5) * .10) * min(1, t * 40) * exp(-t * 3.6); }), .55);
  V.tea = level(partials(sr, 1.4, [[2, 1, 5], [5.42, .5, 9], [8.9, .32, 14], [2.02, .5, 4]]), .6);
  V.electric = level(make(sr, .9, t => { const p = (BASE * t) % 1, q = (BASE * 1.006 * t) % 1; return tanh(((p < .5 ? 1 : -1) * .6 + (2 * q - 1) * .5 + .3 * sin(TAU * 50 * t)) * 1.4 * exp(-t * 3)) * min(1, t * 500) * exp(-t * 2.6); }), .42);
  V.sweets = level(partials(sr, 1.6, [[2, 1, 3.4], [4, .4, 5], [12.6, .22, 16], [6.01, .2, 8]]), .62);
  V.clocks = level(partials(sr, 2.0, [[1, .6, 2], [2, 1, 2.6], [2.98, .7, 3.4], [4.5, .5, 5], [6.8, .3, 8]]), .6);
  V.people = level(vowel(sr, 1.1, [[700, 90, 1], [1150, 110, .7], [2600, 160, .3]], t => BASE * (1 + .012 * sin(TAU * 5.4 * t) * min(1, t * 3)), t => min(1, t * 14) * exp(-t * 2.0)), .7);
  V.you = level(make(sr, .5, t => ((BASE * 2 * t) % 1 < .25 ? 1 : -1) * exp(-t * 8) + (t < .004 ? random() * 2 - 1 : 0)), .32);
  V.himself = V.people.slice();
  // the mouth
  V.crisp = level(crunch(sr, .34, 95, 1500, .25, .8), .8); V.brittle = level(crunch(sr, .42, 70, 3600, .75, .95), .6); V.soft = level(crunch(sr, .30, 60, 420, .15, .22), .8); V.metal = level(crunch(sr, .5, 38, 2300, .95, .9), .55);
  V.gulp = level(make(sr, .5, t => { const u = max(0, t - .02), f = 340 * exp(-u * 9) + 70 + 120 * max(0, sin((t - .22) * 14)) * (t > .22 ? 1 : 0); return sin(TAU * f * t) * (bell(t, .02, 9) + .7 * (t > .2 ? bell(t - .2, .02, 10) : 0)); }), .8);
  V.mmm = level(vowel(sr, .9, [[250, 60, 1], [900, 160, .12], [2200, 200, .05]], t => 98 * (1 + .30 * sin(PI * min(1, t / .8)) + .01 * sin(TAU * 6 * t)), t => min(1, t * 8) * max(0, 1 - t / .88) ** .7), .7);
  V.ow = level(vowel(sr, .38, [[760, 90, 1], [1050, 110, .6], [2500, 200, .2]], t => 190 - 150 * t, t => min(1, t * 40) * exp(-t * 7)), .7);
  V.ahh = level(vowel(sr, 1.9, [[640, 90, 1], [1050, 110, .6], [2400, 200, .22]], t => 92 + 26 * t, t => min(1, t * 1.6) * max(0, 1 - t / 1.88) ** .4), .7);
  V.rumble = level(make(sr, 1.6, t => { const f = 62 + 26 * sin(t * 9) + 14 * sin(t * 23 + 1); return tanh(sin(TAU * f * t + 3 * sin(t * 31)) * 2) * sin(PI * t / 1.6) * (.55 + .45 * sin(t * 44)); }), .6);
  { let a = 0, b = 0; V.wind = level(make(sr, 2.4, t => { const c = min(.45, .012 + .16 * (t / 2.4) ** 3); a += (random() * 2 - 1 - a) * c; b += (a - b) * c; return b * (t / 2.4) ** 1.6; }), .8); }
  { let a = 0; V.cave = level(make(sr, 4, t => { a += (random() * 2 - 1 - a) * .014; return a * (1 + .5 * sin(TAU * t * .5)); }), .7); const n = V.cave.length, m = floor(sr * .4); for (let i = 0; i < m; i++) V.cave[i] = V.cave[i] * (i / m) + V.cave[n - m + i] * (1 - i / m); V.cave = V.cave.slice(0, n - m); }
  // things landing on stone
  const knock = (f, r, noise, list) => level(make(sr, .5, t => list.reduce((s, [k, a]) => s + sin(TAU * f * k * t) * a, 0) * exp(-t * r) + (random() * 2 - 1) * noise * exp(-t * 160)), .7);
  V.thud = knock(150, 34, .4, [[1, 1], [1.7, .4]]); V.tick = knock(1500, 60, .5, [[1, 1], [2.3, .5]]); V.clink = knock(2300, 13, .2, [[1, 1], [2.76, .6], [5.4, .3]]); V.clang = knock(720, 7, .2, [[1, 1], [2.1, .7], [3.3, .5], [5.2, .3]]);
  // the room
  const ir = c => { let p = 0; return make(sr, 1.9, t => { p += (random() * 2 - 1 - p) * (.75 - .3 * t); return p * exp(-t * 3.4) * min(1, t * 90); }); }; V.roomL = level(ir(), .5); V.roomR = level(ir(), .5);
  return V;
}
