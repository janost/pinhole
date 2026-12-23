// All sound is made here, from arithmetic, in a worker so that the picture never waits for it:
// ten thousand wings that hum, a felt-covered piano, glass bells, and the lake at night.
const RATE = 44100, TAU = Math.PI * 2;
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Inverse FFT of a spectrum of n/2 bins, for sounds that have to loop without a seam.
function spectrumToWave(mag, n) {
  const re = new Float32Array(n), im = new Float32Array(n);
  for (let i = 1; i < n / 2; i++) { const p = rnd() * TAU, a = mag[i]; re[i] = a * Math.cos(p); im[i] = a * Math.sin(p); re[n - i] = re[i]; im[n - i] = -im[i]; }
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, wr = Math.cos(TAU / len), wi = Math.sin(TAU / len);
    for (let i = 0; i < n; i += len) for (let k = 0, cr = 1, ci = 0; k < h; k++) {
      const a = i + k, b = a + h, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
      re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
    }
  }
  let m = 0; for (const v of re) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) re[i] /= m;
  return re;
}

// A choir of wings on one pitch: harmonics smeared the way many slightly different voices smear them, shaped like a hum, each group fluttering at its own wingbeat.
function wings(freq) {
  const n = 1 << 17, out = new Float32Array(n), T = n / RATE;
  for (const beat of [23, 29.5, 36]) {
    const mag = new Float32Array(n / 2), det = 1 + (rnd() - .5) * .004;
    for (let h = 1; h < 26; h++) {
      const f = freq * h * det; if (f > 9000) break;
      const form = .25 + 1.3 * Math.exp(-(((f - 420) / 260) ** 2)) + .75 * Math.exp(-(((f - 950) / 330) ** 2)) + .3 * Math.exp(-(((f - 2700) / 600) ** 2));
      const amp = form / h ** .95, bw = f * .0042 + .3, c = f * T, w = bw * T;
      for (let i = Math.max(1, Math.floor(c - 4 * w)); i < Math.min(n / 2, c + 4 * w); i++) mag[i] += amp * Math.exp(-(((i - c) / w) ** 2)) / Math.sqrt(w);
    }
    const wave = spectrumToWave(mag, n), b = Math.round(beat * T) / T;
    for (let i = 0; i < n; i++) out[i] += wave[i] * (.62 + .38 * Math.sin(TAU * b * i / RATE + beat));
  }
  return out.map(v => v * .4);
}

// A struck string under felt.
function felt(freq) {
  const len = 4.6, n = len * RATE | 0, out = new Float32Array(n);
  for (let h = 1; h < 24; h++) {
    const f = freq * h * Math.sqrt(1 + .00035 * h * h); if (f > 8000) break;
    const a = Math.exp(-h * (.32 + freq / 2600)) * (1 - .55 * Math.cos(TAU * h * .13)), d = (.55 + 1.9 * Math.exp(-freq / 420)) / (1 + .16 * h), p = rnd() * TAU, k = 2 * Math.cos(TAU * f / RATE);
    let y1 = Math.sin(p - TAU * f / RATE), y2 = Math.sin(p - 2 * TAU * f / RATE);
    for (let i = 0; i < n; i++) { const y = k * y1 - y2; y2 = y1; y1 = y; const t = i / RATE; out[i] += y * a * (.72 * Math.exp(-t / d) + .28 * Math.exp(-t / (d * 3.4))); }
  }
  let lp = 0; for (let i = 0; i < n; i++) { const t = i / RATE; lp += (rnd() * 2 - 1 - lp) * .06; out[i] = out[i] * Math.min(1, t / .006) + lp * .9 * Math.exp(-t / .035); if (t > len - .4) out[i] *= (len - t) / .4; }
  return level(out, .8);
}

function bell(freq) {
  const len = 3.4, n = len * RATE | 0, out = new Float32Array(n);
  for (const [r, a, d] of [[1, 1, 1.5], [2.003, .32, .9], [3.01, .16, .5], [4.17, .20, .34], [5.43, .08, .2], [6.79, .06, .12]]) {
    if (freq * r > 15000) continue; const w = TAU * freq * r / RATE;
    for (let i = 0; i < n; i++) { const t = i / RATE; out[i] += Math.sin(w * i) * a * Math.exp(-t / d) * Math.min(1, t / .003); }
  }
  for (let i = n - 9000; i < n; i++) out[i] *= (n - i) / 9000;
  return level(out, .7);
}

function level(a, to) { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); for (let i = 0; i < a.length; i++) a[i] *= to / m; return a; }

// One small thing landing on glass.
function tick() {
  const n = .16 * RATE | 0, out = new Float32Array(n), f1 = 1500 + rnd() * 900, f2 = 3400 + rnd() * 1500; let lp = 0;
  for (let i = 0; i < n; i++) { const t = i / RATE; lp += (rnd() * 2 - 1 - lp) * .35; out[i] = (Math.sin(TAU * f1 * t) * .5 + Math.sin(TAU * f2 * t) * .3) * Math.exp(-t / .011) + lp * Math.exp(-t / .004) + .7 * Math.sin(TAU * 190 * t) * Math.exp(-t / .022); }
  return level(out, .7);
}

// Papery wingbeats that loop. `many` of them blur into the rustle of a crowd.
function flutter(beat, many, len) {
  const n = Math.round(len * RATE), out = new Float32Array(n);
  const pulses = many ? many : Math.round(beat * len) * 2;
  for (let k = 0; k < pulses; k++) {
    const at = many ? rnd() * n : (k + (k & 1 ? .16 : 0) + rnd() * .05) * n / pulses, w = (many ? .006 + rnd() * .014 : k & 1 ? .010 : .007) * RATE, a = many ? .3 + rnd() : k & 1 ? .55 : 1; let lp = 0, hp = 0;
    const c = .05 + rnd() * .16;
    for (let i = 0; i < w * 5; i++) { const x = rnd() * 2 - 1; lp += (x - lp) * c; hp += (lp - hp) * .02; const e = i / w; out[Math.floor(at + i) % n] += (lp - hp) * a * e * Math.exp(1 - e); }
  }
  return level(out, .7);
}

function night(len) {
  const n = len * RATE, L = new Float32Array(n), R = new Float32Array(n);
  // crickets: three singers, each with its own pitch and place
  for (const [f, rate, pan, a] of [[4180, 2.5, .25, .5], [4620, 2.0, .8, .32], [3890, 1.5, .55, .22]]) {
    const chirps = Math.round(rate * len);
    for (let c = 0; c < chirps; c++) for (let p = 0; p < 4; p++) {
      const at = ((c + .1 * (rnd() - .5)) / chirps * n + p * .021 * RATE) | 0;
      for (let i = 0; i < .016 * RATE; i++) { const e = Math.sin(Math.PI * i / (.016 * RATE)), v = Math.sin(TAU * f * i / RATE) * e * e * a * (.55 + .15 * p), j = (at + i + n) % n; L[j] += v * (1 - pan); R[j] += v * pan; }
    }
  }
  // water
  for (const out of [L, R]) { let a = 0, b = 0, start = rnd() * 9; for (let i = -8000; i < n; i++) { a += (rnd() * 2 - 1 - a) * .02; b += (a - b) * .06; if (i >= 0) out[i] += b * 2.6 * (.5 + .5 * Math.sin(TAU * 3 * i / n + start)) * (.6 + .4 * Math.sin(TAU * 7 * i / n + start * 2)); } }
  return [L, R];
}

// The inside of somewhere large, as two channels of noise that dies away.
function room(len) {
  const n = len * RATE | 0, ch = [0, 1].map(() => { const a = new Float32Array(n); let lp = 0; for (let i = 0; i < n; i++) { const t = i / RATE, k = .55 * Math.exp(-t * 1.3) + .03; lp += (rnd() * 2 - 1 - lp) * k; a[i] = lp * Math.exp(-t * 1.9) * Math.min(1, t / .012); } return a; });
  let e = 0; for (const v of ch[0]) e += v * v; const g = 1 / Math.sqrt(e); return ch.map(a => a.map(v => v * g));
}

// Each message is [name, pitch, channels]. The ones needed first come first.
const send = (name, pitch, ...channels) => postMessage([name, pitch, channels], channels.map(c => c.buffer));
const note = m => 440 * 2 ** ((m - 69) / 12);
send('room', 0, ...room(3.8));
for (let i = 0; i < 6; i++) send('ticks', i, tick());
send('flutter', 0, flutter(27, 0, 2));
send('crowd', 0, flutter(0, 900, 4), flutter(0, 900, 4));
for (const m of [41, 53, 65, 77]) send('wings', m, wings(note(m)));
for (const m of [32, 44, 56, 68, 80, 92]) send('felt', m, felt(note(m)));
for (const m of [68, 80, 92]) send('bell', m, bell(note(m)));
send('night', 0, ...night(8));
