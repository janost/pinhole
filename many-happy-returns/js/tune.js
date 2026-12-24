// Runs in a worker. Plays twelve variations on Pachelbel's ground into one loop, and puts that loop through the same equation as the picture.
// The loop is a wave in a ring, like the picture: at p/q of the way round it is q copies of the tune, evenly spaced, which is a canon in q voices.
const N = 2 ** 20, CHORDS = 96, UNIT = N / CHORDS / 8; // samples; chords in the loop; samples in a 32nd note
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitch = n => { const [, l, s, o] = n.match(/([A-G])(#?)(\d)/); return 440 * 2 ** ((NOTE[l] + (s ? 1 : 0) + 12 * o - 57) / 12); };

// Each variation lasts eight chords, D A B F# G D G A. "n:" sets the length of the notes after it, in 32nds.
const VARIATIONS = [
  '8: F#5 E5 D5 C#5 B4 A4 B4 C#5',
  '8: D5 C#5 B4 A4 G4 F#4 G4 E4',
  '4: D4 F#4 A4 G4 F#4 D4 F#4 E4 D4 B3 D4 A4 G4 B4 A4 G4',
  '4: F#4 D4 E4 C#5 D5 F#5 A5 A4 B4 G4 A4 F#4 D4 D5 D5 C#5',
  '2: D5 C#5 D5 D4 C#4 A4 E4 F#4 D4 D5 C#5 B4 C#5 F#5 A5 B5 G5 F#5 E5 G5 F#5 E5 D5 C#5 B4 A4 G4 F#4 E4 G4 F#4 E4',
  '2: D4 E4 F#4 G4 A4 E4 A4 G4 F#4 B4 A4 G4 A4 G4 F#4 E4 D4 B3 B4 C#5 D5 C#5 B4 A4 G4 F#4 E4 B4 A4 B4 A4 G4',
  '4: F#5 F#4 E5 E4 D5 D4 C#5 C#4 B4 B3 A4 A3 B4 B3 C#5 C#4',
  '2: A5 1: F#5 G5 2: A5 1: F#5 G5 A5 A4 B4 C#5 D5 E5 F#5 G5 2: F#5 1: D5 E5 2: F#5 1: F#4 G4 A4 B4 A4 G4 A4 F#4 G4 A4 2: G4 1: B4 A4 2: G4 1: F#4 E4 F#4 E4 D4 E4 F#4 G4 A4 B4 2: G4 1: B4 A4 2: B4 1: C#5 D5 A4 B4 C#5 D5 E5 F#5 G5 A5',
  '2: F#5 1: D5 E5 2: F#5 1: E5 D5 E5 C#5 D5 E5 F#5 E5 D5 C#5 2: D5 1: B4 C#5 2: D5 1: D4 E4 F#4 G4 F#4 E4 F#4 D5 C#5 D5 2: B4 1: D5 C#5 2: B4 1: A4 G4 A4 G4 F#4 G4 A4 B4 C#5 D5 2: B4 1: D5 C#5 2: D5 1: C#5 B4 C#5 D5 E5 D5 C#5 D5 B4 C#5',
  '2: F#5 D5 A4 D5 E5 C#5 A4 C#5 D5 B4 F#4 B4 C#5 A4 F#4 A4 B4 G4 D4 G4 A4 F#4 D4 F#4 B4 G4 D4 G4 C#5 A4 E4 A4',
  '8: A5 A5 F#5 A5 G5 F#5 G5 E5',
  '6: F#5 1: F#5 G5 4: F#5 E5 6: D5 1: D5 E5 4: D5 C#5 8: B4 D5 4: D5 B4 8: C#5',
];
function read(text) { let long = 4, t = 0; const notes = []; for (const w of text.split(' ')) if (w.endsWith(':')) long = parseInt(w); else { notes.push([t, long, pitch(w)]); t += long; } return notes; }

const TAU = 2 * Math.PI;
// Adds one decaying or held partial. A rotating pair of numbers stands in for the sine.
function partial(to, from, length, turns, level, decay, rise) {
  const c = Math.cos(TAU * turns), s = Math.sin(TAU * turns), k = Math.exp(-decay), n = to.length; let x = 0, y = level;
  for (let i = 0; i < length; i++) { const e = i < rise ? i / rise : 1, z = length - i < 200 ? (length - i) / 200 : 1; to[(from + i) % n] += x * e * z; const nx = (x * c + y * s) * k; y = (y * c - x * s) * k; x = nx; }
}
function play(rate) {
  const strings = new Float64Array(N), chimes = new Float64Array(N), ground = new Float32Array(N / 4), at = (v, t) => Math.round((v * 64 + t) * UNIT) % N;
  VARIATIONS.forEach((text, v) => {
    for (const [t, long, f] of read(text)) { // a plucked string
      const length = Math.min(Math.round((long * UNIT + rate * .5)), Math.round(rate * 2.2)), from = at(v, t);
      for (let h = 1; h * f < rate * .46 && h < 22; h++) partial(strings, from, length, f * h * Math.sqrt(1 + .00012 * h * h) / rate, Math.abs(Math.sin(Math.PI * h * .17)) / h ** .85, (1.6 + .55 * h) / rate, 12);
    }
    for (const [t, long, f] of read(VARIATIONS[(v + 6) % 12])) { // a small bell, an octave up, that leaves out the quickest notes
      if (long < 2 && t % 2) continue; const from = at(v, t), length = Math.round(rate * 2.4), g = 2 * f / rate;
      [[1, 1, 2], [2.01, .22, 3.5], [3.02, .3, 7], [5.41, .16, 14]].forEach(([m, l, d]) => { if (g * m < .46) partial(chimes, from, length, g * m, l, d / rate, 8); });
    }
  });
  const third = { D: 'F#', A: 'C#', B: 'D', 'F#': 'A', G: 'B' }, fifth = { D: 'A', A: 'E', B: 'F#', 'F#': 'C#', G: 'D' }, low = ['D3', 'A2', 'B2', 'F#2', 'G2', 'D2', 'G2', 'A2'], long = Math.round(8 * UNIT);
  for (let c = 0; c < 24; c++) { const root = low[c % 8], l = root.slice(0, -1), from = Math.round(c * 8 * UNIT) % ground.length;
    for (const [n, level, bright] of [[root, 1, 1.25], [third[l] + '4', .13, 2], [fifth[l] + (l === 'D' || l === 'G' ? '3' : '4'), .15, 2]]) for (let h = 1; h < 9; h++) partial(ground, from, long + 1500, pitch(n) * h * (1 + .0006 * (h % 2 ? 1 : -1)) / rate, level / h ** bright, .55 / rate, 1500); }
  for (const x of [strings, chimes, ground]) { let s = 0; for (const v of x) s += v * v; s = .11 / Math.sqrt(s / x.length); for (let i = 0; i < x.length; i++) x[i] *= s; }
  return { strings, chimes, ground };
}

// A plain Fourier transform of N complex numbers in place, forwards (-1) or back (1).
const wave = new Float64Array(N); for (let i = 0; i < N / 2; i++) { wave[2 * i] = Math.cos(TAU * i / N); wave[2 * i + 1] = Math.sin(TAU * i / N); }
function transform(a, way) {
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = a[2 * i]; a[2 * i] = a[2 * j]; a[2 * j] = t; t = a[2 * i + 1]; a[2 * i + 1] = a[2 * j + 1]; a[2 * j + 1] = t; } }
  // small transforms first, one stretch of memory after another
  const pass = (lo, hi, half, step) => { for (let i = lo; i < hi; i += 2 * half) for (let k = 0, w = 0; k < half; k++, w += step) { const c = wave[2 * w], s = way * wave[2 * w + 1], p = 2 * (i + k), q = p + 2 * half, x = a[q] * c - a[q + 1] * s, y = a[q] * s + a[q + 1] * c; a[q] = a[p] - x; a[q + 1] = a[p + 1] - y; a[p] += x; a[p + 1] += y; } };
  const block = 2 ** 14; for (let lo = 0; lo < N; lo += block) for (let half = 1; half < block; half *= 2) pass(lo, lo + block, half, N / (2 * half)); for (let half = block; half < N; half *= 2) pass(0, N, half, N / (2 * half));
}
// How far plane wave n has turned, in turns, when the clock stands at p/q and a little more. The linear term puts the voices of an odd canon on the beat.
const angle = (n, { p, q, off }) => { const m = n % (2 * q), a = p * (m * m + (q % 2 ? m : 0)) % (2 * q) / (2 * q), b = off * n * n / 2; return a + b - Math.floor(a + b); };
const TABLE = 65536, table = new Float32Array(TABLE * 2); for (let i = 0; i < TABLE; i++) { table[2 * i] = Math.cos(TAU * i / TABLE); table[2 * i + 1] = -Math.sin(TAU * i / TABLE); }
let spectrum = null, room = null;
function evolve(across, down) { // strings follow the columns, bells follow the rows; both travel through one transform as the two halves of a complex number
  room[0] = room[1] = room[N] = room[N + 1] = 0;
  for (let n = 1; n < N / 2; n++) {
    const a = 2 * n, b = 2 * (N - n), zr = spectrum[a], zi = spectrum[a + 1], yr = spectrum[b], yi = spectrum[b + 1];
    const sr = (zr + yr) / 2, si = (zi - yi) / 2, br = (zi + yi) / 2, bi = (yr - zr) / 2, i = 2 * Math.floor(angle(n, across) * TABLE), j = 2 * Math.floor(angle(n, down) * TABLE);
    const c = table[i], s = table[i + 1], d = table[j], e = table[j + 1], pr = sr * c - si * s, pi = sr * s + si * c, qr = br * d - bi * e, qi = br * e + bi * d;
    room[a] = pr - qi; room[a + 1] = pi + qr; room[b] = pr + qi; room[b + 1] = qr - pi;
  }
  transform(room, 1);
}
onmessage = ({ data }) => {
  if (data.rate) {
    const { strings, chimes, ground } = play(data.rate); spectrum = new Float64Array(2 * N); room = new Float64Array(2 * N); for (let i = 0; i < N; i++) { spectrum[2 * i] = strings[i] / N; spectrum[2 * i + 1] = chimes[i] / N; }
    transform(spectrum, -1); postMessage({ ground }, [ground.buffer]); return;
  }
  evolve(data.across, data.down); const { from, length } = data, strings = new Float32Array(length), chimes = new Float32Array(length);
  for (let i = 0; i < length; i++) { const j = 2 * ((from + i) % N); strings[i] = room[j]; chimes[i] = room[j + 1]; }
  postMessage({ id: data.id, from, strings, chimes }, [strings.buffer, chimes.buffer]);
};
