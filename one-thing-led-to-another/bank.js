// Worker: computes every instrument as plain samples and posts them back. Runs once, off the main thread.
const SR = 32000, TAU = Math.PI * 2, hz = m => 440 * 2 ** ((m - 69) / 12);
let s = 1; const rnd = () => (s = (s * 16807) % 2147483647) / 1073741823.5 - 1;
const make = (sec, fn) => { const n = Math.floor(sec * SR), d = new Float32Array(n); fn(d, n); let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] *= .9 / (m || 1); return d; };
// Adds a decaying sine by recurrence.
const ring = (d, f, a, t60, ph = 0) => { if (f > SR * .46) return; const w = TAU * f / SR, c = 2 * Math.cos(w), k = 10 ** (-3 / (t60 * SR)); let y1 = Math.sin(ph - w), y2 = Math.sin(ph - 2 * w), e = a; for (let i = 0; i < d.length; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; d[i] += y * e; e *= k; if (e < 1e-5) break; } };
const out = { piano: [], box: [], str: [], voice: [], harp: [] };

for (const m of [29, 41, 53, 65, 77, 89]) out.piano.push([m, make(m < 60 ? 4.5 : 3, d => { const f = hz(m), inh = .00006 * 2 ** ((m - 53) / 12); for (let k = 1; k < 24; k++) { const a = Math.abs(Math.sin(Math.PI * k * .127)) / k ** 1.15 * Math.exp(-k * f / 2600), t = 7.5 * 2 ** ((53 - m) / 22) / (1 + k * .32); if (a < .0004) continue; for (const [dt, g] of [[-.12, .5], [.1, .4], [.27, .25]]) ring(d, k * f * Math.sqrt(1 + inh * k * k) + dt, a * g, t * (g > .3 ? .55 : 1.4), rnd()); } let l = 0; for (let i = 0; i < 1400; i++) { l += (rnd() - l) * .12; d[i] += l * .10 * Math.exp(-i / 260); } for (let i = 0; i < 60; i++) d[i] *= i / 60; })]);
for (const m of [65, 77, 89, 101]) out.box.push([m, make(2.8, d => { const f = hz(m), q = 2 ** ((77 - m) / 24); ring(d, f, 1, 3 * q); ring(d, f * 1.0012, .4, 3.4 * q); ring(d, f * 3.98, .22, .8); ring(d, f * 6.27, .10, .35); ring(d, f * 10.4, .05, .14); for (let i = 0; i < 90; i++) d[i] += rnd() * .12 * (1 - i / 90); })]);
for (const m of [36, 48, 60, 72, 84]) out.harp.push([m, make(3, (d, n) => { // plucked string
  const P = SR / hz(m) - .5, L = Math.floor(P), fr = P - L, x = new Float32Array(L + 2); let l = 0; for (let i = 0; i < L + 2; i++) { l += (rnd() - l) * .42; x[i] = l; } const N = L + 1; let p = 0, prev = 0; const g = .9975 - .0012 * (m - 36) / 48;
  for (let i = 0; i < n; i++) { const a = x[p], b = x[(p + 1) % N], v = b + (a - b) * fr; d[i] = v; x[p] = (v * .5 + prev * .5) * g; prev = v; p = (p + 1) % N; } })]);
// Strings and voices: one cycle as a table, read by a few players who are never quite in tune. Whole cycles only, so the loop is silent.
const LOOP = 4, FORM = [[700, 110, 1], [1120, 130, .55], [2650, 220, .22], [3400, 300, .1]];
const choir = (f0, amp, spread, dep) => make(LOOP, d => { const N = 2048, tab = new Float32Array(N + 1); for (let k = 1; k < 40 && f0 * k < 9500; k++) { const a = amp(f0 * k, k), ph = rnd() * 3.14; if (a > .001) for (let i = 0; i <= N; i++) tab[i] += a * Math.sin(TAU * k * i / N + ph); }
  for (let v = 0; v < 5; v++) { const f = Math.round((f0 * (1 + spread * (v / 2 - 1))) * LOOP) / LOOP, vr = Math.round((4.5 + v * .31) * LOOP) / LOOP, vp = rnd() * 3, st = rnd() * N; for (let i = 0; i < d.length; i++) { const t = i / SR, x = (((f * t + dep * f / vr / TAU * Math.sin(TAU * vr * t + vp)) * N + st) % N + N) % N, j = x | 0; d[i] += tab[j] + (tab[j + 1] - tab[j]) * (x - j); } } });
for (const m of [36, 48, 60, 72, 84]) { const f0 = Math.round(hz(m) * LOOP) / LOOP, tune = 12 * Math.log2(f0 / 440) + 69;
  out.str.push([tune, choir(f0, (f, k) => 1 / k * Math.exp(-f / 2300) * (1 + .7 * Math.exp(-(((f - 480) / 260) ** 2))), .0032, .0042)]);
  if (m > 40) out.voice.push([tune, choir(f0, (f, k) => k ** -.7 * FORM.reduce((q, [c, w, g]) => q + g * Math.exp(-(((f - c) / w / 1.5) ** 2)), .02), .0040, .0060)]); }
// Ivory on ivory, as if it were 5 mm tall. Played slower for bigger ones.
out.clack = make(1.2, d => { for (const [r, a, t] of [[1, 1, .11], [2.74, .8, .07], [4.1, .5, .05], [5.38, .5, .04], [8.9, .3, .02]]) ring(d, 1150 * r, a, t * 2.2, rnd()); for (let i = 0; i < 160; i++) d[i] += rnd() * 1.3 * Math.exp(-i / 26); });
out.boom = make(4.5, (d, n) => { let p = 0, l = 0, l2 = 0; for (let i = 0; i < n; i++) { const t = i / SR; p += TAU * (33 + 58 * Math.exp(-t * 17)) / SR; l += (rnd() - l) * .02; l2 += (l - l2) * .06; d[i] = Math.sin(p) * Math.exp(-t * 2.1) * (1 - Math.exp(-t * 900)) + l2 * 6 * Math.exp(-t * 3.2) + l * .8 * Math.exp(-t * 26); } });
out.air = make(3, (d, n) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { a += (rnd() - a) * .08; b += (a - b) * .03; d[i] = a - b; } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); } });
postMessage(out);
