// The pit. Every instrument is computed once, in a worker, before the curtain.
// Sections use PADsynth (Nasca): draw a smeared spectrum, give it random phases, and one inverse FFT is a whole string section that loops without a seam.

export const RATE = 48000;
const mulberry = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function ifft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, wr = new Float64Array(h), wi = new Float64Array(h); for (let k = 0; k < h; k++) { wr[k] = Math.cos(2 * Math.PI * k / len); wi[k] = Math.sin(2 * Math.PI * k / len); }
    for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) { const a = i + k, b = a + h, x = re[b] * wr[k] - im[b] * wi[k], y = re[b] * wi[k] + im[b] * wr[k]; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; }
  }
}
const hz = m => 440 * 2 ** ((m - 69) / 12);

function pad(midi, size, cents, partials, seed) {
  const r = mulberry(seed), re = new Float64Array(size), im = new Float64Array(size), amp = new Float64Array(size / 2), f0 = hz(midi);
  for (let h = 1; h * f0 < 15000 && h < 90; h++) {
    const f = h * f0, a = partials(h, f); if (a < 1e-5) continue;
    const bw = (2 ** (cents / 1200) - 1) * f0 * h ** .9, c = f / RATE * size, w = Math.max(.6, bw / RATE * size);
    for (let k = Math.max(1, Math.floor(c - w * 4)); k <= Math.min(size / 2 - 1, c + w * 4); k++) amp[k] += a * Math.exp(-(((k - c) / w) ** 2)) / Math.sqrt(w);
  }
  for (let k = 1; k < size / 2; k++) if (amp[k]) { const p = r() * 6.2832; re[k] = amp[k] * Math.cos(p); im[k] = amp[k] * Math.sin(p); re[size - k] = re[k]; im[size - k] = -im[k]; }
  ifft(re, im); let e = 0; for (let i = 0; i < size; i++) e += re[i] * re[i]; const g = .16 / Math.sqrt(e / size), out = new Float32Array(size); for (let i = 0; i < size; i++) out[i] = re[i] * g; return out;
}
const bump = (f, c, w, g) => g * Math.exp(-(((f - c) / w) ** 2));
const SPECTRA = {
  strings: [42, (h, f) => h ** -1.05 * (1 + bump(f, 280, 90, .6) + bump(f, 480, 140, .8) + bump(f, 1100, 350, .5) + bump(f, 2600, 700, .7)) * Math.exp(-f / 5200)],
  horn: [22, (h, f) => h ** -1.5 * (1 + bump(f, 340, 180, 1.6)) * Math.exp(-f / 1500)],
  glass: [5, h => ({ 1: 1, 2: .16, 3: .22, 4: .03, 5: .05, 7: .015 })[h] ?? 0],
  choir: [46, (h, f) => h ** -.9 * (bump(f, 360, 130, 1) + bump(f, 760, 160, .5) + bump(f, 2700, 400, .06) + .02)],
};
const ZONES = { strings: [36, 48, 57, 66, 75, 84], horn: [43, 53, 62], glass: [67, 79, 88], choir: [50, 58, 67] };

/** A plucked string: Karplus and Strong, with a fractional delay so it is in tune. */
function pluck(midi, seconds, bright, seed) {
  const r = mulberry(seed), f = hz(midi), P = RATE / f, n = Math.floor(P - .5), fr = P - .5 - n, line = new Float32Array(n + 1), out = new Float32Array(seconds * RATE); let lp = 0, last = 0;
  for (let i = 0; i <= n; i++) { lp += (r() * 2 - 1 - lp) * bright; line[i] = lp; } const at = Math.floor(n * .28), comb = line.map((x, i) => x - line[(i + at) % n] * .8);
  const ap = (1 - fr) / (1 + fr), damp = Math.pow(.001, 1 / (f * seconds * .8)); let x1 = 0, y1 = 0;
  for (let i = 0, p = 0; i < out.length; i++) { const s = comb[p], av = (s + last) * .5 * damp; last = s; const y = ap * av + x1 - ap * y1; x1 = av; y1 = y; comb[p] = y; p = (p + 1) % n; out[i] = s * Math.min(1, (out.length - i) / 4000); }
  let m = 0; for (const x of out) m = Math.max(m, Math.abs(x)); return out.map(x => x / m * .7);
}
function timpani(seed) {
  const r = mulberry(seed), out = new Float32Array(RATE * 2.4), f = hz(38), modes = [[1, 1, 2.2], [1.504, .7, 3], [1.742, .3, 5], [2, .5, 4], [2.245, .2, 6], [2.494, .3, 5]]; let n = 0;
  for (let i = 0; i < out.length; i++) { const t = i / RATE; let s = 0; for (const [q, a, d] of modes) s += a * Math.sin(6.2832 * f * q * t * (1 + .012 * Math.exp(-t * 14))) * Math.exp(-t * d); n += (r() * 2 - 1 - n) * .12; out[i] = (s * .3 + n * Math.exp(-t * 60) * 1.4) * Math.min(1, t * 900); } return out;
}
/** A drop entering water is a ringing air bubble: the pitch slides up as it nears the surface. */
function drip(midi) { const out = new Float32Array(RATE * 1.1), f = hz(midi); let p = 0; for (let i = 0; i < out.length; i++) { const t = i / RATE; p += 6.2832 * f * (1 - .13 * Math.exp(-t * 34)) / RATE; out[i] = (Math.sin(p) * Math.exp(-t * 7.5) + .25 * Math.sin(p * 2.76) * Math.exp(-t * 26)) * Math.min(1, t * 700) * .6; } return out; }
/** One bubble bursting. The film goes in a millisecond; what you hear is mostly the hole it leaves. */
function pop(seed) {
  const r = mulberry(seed), f = 900 + 3800 * r() ** 1.6, d = 260 + 700 * r(), out = new Float32Array(RATE * .07); let lp = 0, p = 0;
  for (let i = 0; i < out.length; i++) { const t = i / RATE, x = r() * 2 - 1; lp += (x - lp) * .55; p += 6.2832 * f * (1 + .5 * t * 60) / RATE; out[i] = (Math.sin(p) * Math.exp(-t * d) * .7 + (x - lp) * Math.exp(-t * 2600) * 1.1) * Math.min(1, t * 9000); } return out;
}
/** A tiled bathroom that goes on much longer than it should. */
function hall(seconds, seed) {
  const r = mulberry(seed), n = Math.floor(seconds * RATE), out = new Float32Array(n); let a = 0, b = 0;
  for (let i = 0; i < n; i++) { const t = i / RATE, x = r() * 2 - 1, k = .1 + .62 * Math.exp(-t * 1.6); a += (x - a) * k; b += (a - b) * .008; out[i] = (a - b) * Math.exp(-5 * t / seconds) * Math.min(1, t * 60) * .55; }
  for (let i = 0; i < 26; i++) { const t = .006 + .085 * r() ** 1.3; out[Math.floor(t * RATE)] += (r() < .5 ? -1 : 1) * .9 * Math.exp(-t * 22); } return out;
}

/** Renders every sound and hands each one over as it is finished: (name, midi or index, [left, right?]). */
export function rehearse(give) {
  const N = 1 << 17;
  [0, 1, 2, 3, 4, 5, 6, 7].forEach(i => give('pop', i, [pop(50 + i)]));
  give('drip', 79, [drip(91)]);
  for (const m of [38, 48, 58, 68, 78, 88]) give('harp', m, [pluck(m, m < 60 ? 3.4 : 2.4, .5, m)]);
  for (const [name, zones] of Object.entries(ZONES)) for (const m of zones) { const [c, f] = SPECTRA[name]; give(name, m, [pad(m, N, c, f, m * 7 + 1), pad(m, N, c, f, m * 7 + 2)]); }
  give('timpani', 38, [timpani(4)]); give('hall', 0, [hall(3.4, 8), hall(3.4, 9)]);
  give('done', 0, []);
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) rehearse((name, key, data) => postMessage({ name, key, data }, data.map(d => d.buffer)));
