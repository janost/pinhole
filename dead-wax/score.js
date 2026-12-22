// The record as data: spiral geometry, and every fork standing in the groove.
// One unit is the distance between two neighbouring grooves.

export const TAU = Math.PI * 2;
export const R0 = 120;          // radius where year 0 starts
export const TURNS = 78;        // one turn per year
export const LABEL_R = 36;
export const LOCK_R = 39.2;     // the needle circles here for ever once the music is over
export const EIGHTH = 0.42;     // groove length of an eighth note
export const BAR = EIGHTH * 6;  // 3/4 time
export const SPEED = 1.4;       // groove units per second at eye level, so an eighth is 0.3 s

export const arcOf = phi => R0 * phi - phi * phi / (2 * TAU);
export const phiOf = s => TAU * (R0 - Math.sqrt(Math.max(0, R0 * R0 - s / Math.PI)));
export const TOTAL_ARC = arcOf(TAU * TURNS);
export const BARS = Math.floor(TOTAL_ARC / BAR);

// A sixteen-bar tune. Pitches are semitones above the tonic.
export const CHORDS = [
  { bass: 0,  tones: [0, 4, 7, 11, 14],     mood: 0 },
  { bass: 0,  tones: [0, 4, 7, 11, 18],     mood: 0 },
  { bass: 9,  tones: [9, 12, 16, 19, 23],   mood: 1 },
  { bass: 9,  tones: [9, 12, 16, 19, 26],   mood: 1 },
  { bass: 5,  tones: [5, 9, 12, 16, 19],    mood: 0 },
  { bass: 5,  tones: [5, 8, 12, 14, 19],    mood: 2 },
  { bass: 7,  tones: [7, 12, 16, 19, 23],   mood: 0 },
  { bass: 10, tones: [10, 14, 17, 20, 24],  mood: 3 },
  { bass: 4,  tones: [4, 7, 11, 14, 18],    mood: 1 },
  { bass: 9,  tones: [9, 13, 16, 19, 22],   mood: 4 },
  { bass: 2,  tones: [2, 5, 9, 12, 16],     mood: 1 },
  { bass: 5,  tones: [5, 8, 12, 16, 19],    mood: 2 },
  { bass: 4,  tones: [4, 7, 12, 14, 19],    mood: 0 },
  { bass: 3,  tones: [3, 6, 9, 12, 14],     mood: 4 },
  { bass: 2,  tones: [2, 9, 12, 16, 19],    mood: 3 },
  { bass: 7,  tones: [7, 12, 17, 21, 23],   mood: 3 },
];
// [eighth, semitones, length in eighths]
export const TUNE = [
  [[0, 16, 3], [3, 14, 1], [4, 11, 2]],
  [[0, 19, 5], [5, 16, 1]],
  [[0, 12, 2], [2, 16, 2], [4, 21, 2]],
  [[0, 19, 4], [4, 14, 2]],
  [[0, 16, 3], [3, 17, 1], [4, 21, 2]],
  [[0, 20, 4], [4, 17, 1], [5, 14, 1]],
  [[0, 16, 3], [3, 12, 1], [4, 7, 2]],
  [[0, 14, 6]],
  [[0, 11, 1], [1, 14, 1], [2, 18, 1], [3, 23, 3]],
  [[0, 22, 3], [3, 19, 1], [4, 16, 1], [5, 13, 1]],
  [[0, 14, 1], [1, 17, 1], [2, 21, 1], [3, 24, 3]],
  [[0, 20, 3], [3, 19, 2], [5, 17, 1]],
  [[0, 16, 4], [4, 19, 1], [5, 24, 1]],
  [[0, 21, 3], [3, 18, 2], [5, 15, 1]],
  [[0, 14, 2], [2, 12, 2], [4, 9, 2]],
  [[0, 12, 3], [3, 11, 3]],
];
const ARPS = [
  [0, 2, 4, 3, 1, 2], [0, 1, 2, 3, 4, 3], [4, 2, 3, 1, 2, 0],
  [0, 3, 1, 4, 2, 3], [2, 4, 3, 1, 2, 4],
];

export function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (x, pts) => {
  for (let i = 1; i < pts.length; i++)
    if (x <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      return lerp(y0, y1, clamp((x - x0) / (x1 - x0), 0, 1));
    }
  return pts[pts.length - 1][1];
};

// Long forks are low. The same rule as real ones: pitch falls with the square of length.
export const forkHeight = midi => 0.46 * Math.pow(2, -(midi - 36) / 25);

// Which key, register and density a year of life gets.
export function yearStyle(year) {
  const y = clamp(Math.floor(year), 0, TURNS - 1);
  let key = (y * 5) % 12; if (key > 6) key -= 12;
  return {
    tonic: 60 + key,
    lift: Math.round(ramp(year, [[0, 12], [9, 12], [16, 0], [50, 0], [62, -5], [78, -12]]) / 12) * 12,
    density: ramp(year, [[0, .45], [6, .75], [18, 1], [45, 1], [62, .72], [74, .42], [78, .12]]),
    glitter: ramp(year, [[0, .55], [12, .5], [25, .32], [60, .14], [78, .02]]),
  };
}

// Every fork in one bar, always the same for the same bar.
// kind: 0 accompaniment, 1 tune, 2 bass, 3 glitter, 4 choir (too soft to pick out one by one)
const cache = new Map();
export function bar(n) {
  let b = cache.get(n);
  if (!b) { if (cache.size > 1500) cache.clear(); cache.set(n, b = make(n)); }
  return b;
}
function make(n) {
  const r = rng(n + 77), phrase = rng(Math.floor(n / 16) * 31 + 5);
  const s0 = n * BAR, year = phiOf(s0) / TAU, st = yearStyle(year);
  const i = n % 16, chord = CHORDS[i], forks = [];
  const arp = ARPS[Math.floor(phrase() * ARPS.length)], sings = phrase() < 0.78 || n < 16;
  const arpLift = phrase() < 0.4 ? 12 : 0, sway = phrase() * TAU;
  const add = (e, midi, vel, kind, u) => {
    midi = clamp(midi, 34, 98);
    forks.push({ s: s0 + e * EIGHTH, phi: phiOf(s0 + e * EIGHTH), midi, vel, kind, u,
      h: forkHeight(midi) * (0.96 + r() * .08), rand: r(), bar: n, i: forks.length, touched: -100 });
  };
  for (let e = 0; e < 6; e++) {
    const skip = r() > st.density && e !== 0;
    const side = Math.sin(e * 1.05 + i * 0.7 + sway);
    const midi = st.tonic + chord.tones[arp[e]] + (st.lift > 0 ? 12 : 0) + (st.density > .8 ? arpLift : 0);
    if (!skip) add(e + r() * .02, midi, .34 + (e === 0 ? .12 : 0) + r() * .1, 0,
      Math.sign(side || 1) * (0.085 + 0.12 * Math.abs(side)));
    if (r() < st.glitter) add(e + .5, midi + 12, .16 + r() * .08, 3, (r() < .5 ? -1 : 1) * (.07 + r() * .17));
  }
  if (sings) for (const [e, p, len] of TUNE[i]) {
    if (len === 1 && r() > st.density + .2) continue;
    add(e, st.tonic + p + (st.lift < 0 ? -12 : st.lift), .62 + r() * .1 + len * .02, 1,
      ((i + e) % 2 ? 1 : -1) * (.17 + r() * .06));
  }
  const root = st.tonic + chord.bass, low = root - (root > 62 ? 24 : 12);
  add(0, low, .74, 2, (i % 2 ? 1 : -1) * .235);
  if (r() < .35 * st.density) add(3, low + (chord.tones.some(t => (t - chord.bass) % 12 === 7) ? 7 : 0), .42, 2, (i % 2 ? -1 : 1) * .23);
  const choir = Math.round(46 * st.density);
  for (let c = 0; c < choir; c++) {
    const wall = r() < .5 ? -1 : 1, oct = [-12, 0, 0, 12, 12, 24][Math.floor(r() * 6)];
    add(r() * 6, st.tonic + chord.tones[Math.floor(r() * 5)] + oct + (st.lift > 0 ? 12 : 0) - (st.lift < 0 ? 12 : 0), .12 + r() * .1, 4, wall * (.115 + .145 * Math.sqrt(r())));
  }
  return { n, s0, phi: phiOf(s0), chord, style: st, forks, mood: chord.mood };
}

// How many forks stand before each bar. Counted for real, a slice at a time, so loading isn't blocked.
const prefix = new Uint32Array(BARS + 1);
let counted = 0;
export function countSome(ms) {
  const end = performance.now() + ms;
  while (counted < BARS && performance.now() < end) {
    for (let k = 0; k < 64 && counted < BARS; k++, counted++) prefix[counted + 1] = prefix[counted] + make(counted).forks.length;
  }
  return counted === BARS;
}
export function rungAt(phi) {
  const s = arcOf(clamp(phi, 0, TAU * TURNS)), n = clamp(Math.floor(s / BAR), 0, BARS - 1);
  if (counted < BARS) return null;
  let here = 0;
  for (const f of bar(n).forks) if (f.s <= s) here++;
  return { rung: Math.min(prefix[n] + here, prefix[BARS]), total: prefix[BARS] };
}
