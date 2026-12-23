// The voice: a sum of harmonics pushed through five formants, with vibrato, breath and Italian consonants.
// Runs inside an AudioWorklet; kept free of any audio API so it can also be rendered offline.

// Formant centres and widths for a soprano.
const VOWELS = {
  a: [830, 1180, 2900, 3900, 4950], e: [430, 2050, 2850, 3650, 4950], i: [310, 2280, 2980, 3900, 4950], o: [470, 830, 2830, 3800, 4950], u: [350, 720, 2700, 3800, 4950],
  n: [260, 1100, 2300, 3300, 4500], l: [340, 1300, 2700, 3500, 4600], r: [420, 1400, 2200, 3400, 4600],
};
const WIDTH = [85, 100, 130, 150, 220], LEVEL = [1, .75, .62, .5, .2];
// Consonants: how much voice and noise they let through, where the noise sits, how long they last, and what they sound like when voiced.
const CONS = {
  m: [.35, 0, 0, .085, 'n'], n: [.38, 0, 0, .075, 'n'], l: [.5, 0, 0, .07, 'l'], r: [.42, .02, 2400, .09, 'r'], v: [.28, .12, 5200, .075, 'u'], z: [.24, .3, 7600, .09, 'i'],
  s: [0, .5, 7800, .12, 'i'], S: [0, .6, 3700, .13, 'i'], tS: [0, .55, 3900, .1, 'i'], dZ: [.2, .35, 3600, .09, 'i'], ts: [0, .5, 7200, .1, 'i'], f: [0, .25, 6500, .1, 'u'],
  p: [0, .1, 1400, .07, 'u'], b: [.2, .08, 1200, .06, 'u'], t: [0, .3, 4800, .065, 'i'], d: [.22, .14, 4200, .055, 'n'], k: [0, .28, 2300, .07, 'e'], g: [.2, .12, 2000, .06, 'u'], sk: [0, .45, 6000, .13, 'i'], pr: [.2, .1, 1600, .1, 'r'], tr: [.2, .2, 3000, .1, 'r'], sp: [0, .45, 6400, .13, 'i'],
};
const BLOCK = 48;

export class Singer {
  constructor(rate) {
    this.sr = rate; this.queue = []; this.time = 0; this.phase = 0;
    this.f = Math.log2(440); this.target = this.f; this.gain = 0; this.want = 0; this.vel = .6; this.form = VOWELS.a.slice(); this.goal = VOWELS.a;
    this.noise = 0; this.noiseF = 5000; this.vib = 0; this.since = 9; this.swell = 0; this.held = false; this.thin = 0; this.breath = 0;
    this.vowels = ['a']; this.main = 0; this.cons = null; this.glide = 0; this.amps = new Float32Array(48); this.prev = new Float32Array(48); this.level = 0;
    this.b = [0, 0, 0, 0, 0, 0]; this.seed = 1; this.ph = Float32Array.from({ length: 48 }, (_, k) => (k * k * 1.7) % 6.283);
  }
  /** {t, type: 'note', midi, dur, on, vowels, main, coda, vel} | {t, type: 'off'} | {t, type: 'breath'} | {type: 'hold', on} | {type: 'thin', x} */
  send(e) {
    if (e.type === 'hold') { this.held = e.on; return; }
    if (e.type === 'thin') { this.thin = e.x; return; }
    if (e.type === 'cut') { this.queue.length = 0; this.want = 0; this.gain *= .2; this.cons = null; return; }
    if (e.type === 'note') { const c = CONS[e.on], z = CONS[e.coda]; if (c) this.queue.push({ t: e.t - c[3], type: 'cons', c }); if (z) this.queue.push({ t: e.t + e.dur - z[3] * .8, type: 'cons', c: z, coda: true }); }
    this.queue.push(e); this.queue.sort((a, b) => a.t - b.t);
  }
  rand() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 1073741823.5 - 1; }

  control(dt) {
    while (this.queue.length && this.queue[0].t <= this.time) {
      const e = this.queue.shift();
      if (e.type === 'cons' && !(e.coda && this.held)) { this.cons = e.c; this.noiseF = e.c[2] || this.noiseF; }
      if (e.type === 'off') { this.want = 0; this.cons = null; }
      if (e.type === 'breath') { this.breath = 1; this.noiseF = 2600; }
      if (e.type === 'note') {
        const cold = this.gain < .05; this.target = Math.log2(440 * 2 ** ((e.midi - 69) / 12)); if (cold) { this.f = this.target - .05; this.vib = 0; }
        if (e.vowels) { this.vowels = e.vowels; this.main = e.main; } this.slur = !e.vowels; this.vel = e.vel; this.want = 1; this.cons = null; this.since = 0; this.swell = 0; this.breath = 0;
      }
    }
    this.since += dt; const k = r => 1 - Math.exp(-dt * r);
    if (this.held) this.swell = Math.min(1, this.swell + dt * .28); else this.swell *= 1 - k(3);
    // Pitch: a glide between notes, then vibrato that arrives late.
    this.f += (this.target - this.f) * k(this.since < .5 ? 26 : 40);
    this.drift = (this.drift ?? 0) * (1 - k(2)) + this.rand() * .004 * Math.sqrt(dt * 60);
    this.vib += (Math.min(1, Math.max(0, this.since - .16) * 2.6) - this.vib) * k(7);
    this.vp = (this.vp ?? 0) + dt * 6.283 * (5.7 + .35 * Math.sin(this.time * .9) + this.swell * .3);
    const vibrato = Math.sin(this.vp) * this.vib * (.036 + .022 * this.swell + .006 * this.vel);
    this.hz = 2 ** (this.f + vibrato + this.drift * .5);
    // Vowel, or the colour of a voiced consonant.
    const c = this.cons, v = VOWELS[c ? c[4] : this.vowels[this.since < .075 && !this.slur ? 0 : this.main]];
    const tuned = Math.max(v[0], this.hz * 1.04); // singers open the jaw so the lowest formant follows the note
    for (let i = 0; i < 5; i++) this.form[i] += ((i ? v[i] : tuned) - this.form[i]) * k(c ? 70 : 34);
    const roll = c === CONS.r ? .5 + .5 * Math.sin(this.time * 6.283 * 26) : 1;
    const body = this.want * (c ? c[0] * roll : 1) * this.vel * (1 + .75 * this.swell) * (1 + .22 * Math.sin(Math.min(1, this.since / 1.3) * Math.PI) * this.vel);
    this.gain += (body - this.gain) * k(this.want ? (c ? 60 : 17) : 9);
    const hiss = c ? c[1] * .3 : this.breath > 0 ? .16 * Math.sin(Math.min(1, this.breath) * Math.PI) : .012 + .03 * this.thin; this.breath = Math.max(0, this.breath - dt * 2.6);
    this.noise += ((c || this.breath > 0 ? hiss : hiss * this.gain) - this.noise) * k(90);
    // Harmonic amplitudes.
    const f0 = this.hz, n = Math.min(47, Math.floor(10500 / f0)), slope = 1.35 - .5 * Math.min(1, this.gain) - .25 * this.swell + 1.1 * this.thin; let e = 0;
    for (let h = 1; h < 48; h++) {
      let a = 0;
      if (h <= n) { const f = h * f0; for (let i = 0; i < 5; i++) { const w = WIDTH[i] * (1 + f0 / 1400), d = (f - this.form[i]) / w; a += LEVEL[i] * (i > 1 ? 1 - .75 * this.thin : 1) / Math.sqrt(1 + d * d); } a = (a + .012) * h ** -slope; }
      this.goalA ??= new Float32Array(48); this.goalA[h] = a; e += a * a;
    }
    const norm = this.gain / Math.max(.09, Math.sqrt(e)) ** .85 * .42;
    for (let h = 1; h < 48; h++) this.amps[h] = this.goalA[h] * norm;
    // Two-pole band-pass for breath and consonants.
    const w = 6.283 * Math.min(this.noiseF, this.sr * .45) / this.sr, al = Math.sin(w) / (2 * (c ? 1.6 : 1.1)), a0 = 1 + al; this.bp = [al / a0, -2 * Math.cos(w) / a0, (1 - al) / a0];
  }
  render(out, n, t0) {
    for (let i = 0; i < n; i += BLOCK) {
      const m = Math.min(BLOCK, n - i); this.time = t0 + i / this.sr; this.prev.set(this.amps); this.control(m / this.sr);
      const dp = 6.283185307 * this.hz / this.sr, top = Math.min(47, Math.floor(11000 / this.hz)), [b0, a1, a2] = this.bp;
      for (let j = 0; j < m; j++) {
        this.phase += dp; if (this.phase > 6.283185307) this.phase -= 6.283185307; const u = (j + 1) / m; let s = 0;
        for (let h = 1; h <= top; h++) { const a = this.prev[h] + (this.amps[h] - this.prev[h]) * u; if (a > 1e-5) s += a * Math.sin(this.phase * h + this.ph[h]); }
        const x = this.rand(), y = b0 * (x - this.b[1]) - a1 * this.b[2] - a2 * this.b[3]; this.b[1] = this.b[0]; this.b[0] = x; this.b[3] = this.b[2]; this.b[2] = y;
        out[i + j] = s + y * this.noise * 2.2;
      }
    }
  }
}
