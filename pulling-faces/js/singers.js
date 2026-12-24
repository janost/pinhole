// The throats. Each singer is a buzzing pair of vocal cords (a band-limited saw), some breath, and five resonances in a row for the shape of the mouth.
// 16 of them are the choir, four to a part, who sing a list of sounds with times. The last few are soloists, who do what they are told right now.
const CHOIR = 16, SOLOS = 3, STEP = 48, TWO = 2 * Math.PI;

class Singer {
  constructor(part, n) {
    this.part = part; this.n = n; this.late = part < 4 ? .004 + n * .009 : 0; this.off = part < 4 ? [0, .11, -.12, .05][n] : 0; // semitones out of tune
    this.size = 1; this.at = 0; this.want = { f0: 200, a: 500, b: 1500, c: 2500, voice: 0, breath: 0, hiss: 0, tone: 4000, ring: 0, nose: 0 }; this.now = { ...this.want };
    this.phase = Math.random(); this.wave = Math.random() * 9; this.speed = 5.1 + Math.random() * .9; this.held = 0; this.soft = 0; this.drift = 0; this.pan = 0; this.gain = part < 4 ? 1 : 3.6; this.l = this.r = 0;
    this.y = new Float64Array(12); this.k = new Float64Array(18); this.h1 = this.h2 = 0; this.tick = n; this.even = this.level = .3;
  }
  shape(sr) { // formants to filter numbers
    const p = this.now, z = this.size, f1 = Math.max(p.a * z, p.f0 * 1.04), ring = p.ring, F = [f1, p.b * z, p.c * z, (3350 - 350 * ring) * z, (4000 - 600 * ring) * z], B = [105 + 90 * p.nose, 125 + 60 * p.nose, 165, 210 - 60 * ring, 280 - 80 * ring];
    for (let i = 0; i < 5; i++) { const r = Math.exp(-Math.PI * B[i] / sr), c = 2 * r * Math.cos(TWO * Math.min(F[i], sr * .45) / sr); this.k[i * 3] = 1 - c + r * r; this.k[i * 3 + 1] = c; this.k[i * 3 + 2] = -r * r; }
    if (!(this.tick = (this.tick + 1) % 6)) { // how loud this mouth makes this note, from its first harmonics, so that no vowel shouts the others down
      let sum = 0; for (let h = 1; h < 10; h++) { const f = h * p.f0; let g = 1 / h; for (let i = 0; i < 5; i++) { const a = F[i], x = (a * a - f * f) / (a * a), y = B[i] * f / (a * a); g /= Math.sqrt(x * x + y * y); } sum += g * g; } this.even = Math.min(1.6, (sum / 6) ** -.36);
    }
    this.level += (this.even - this.level) * .1;
    const r = Math.exp(-Math.PI * p.tone * .25 / sr), c = 2 * r * Math.cos(TWO * Math.min(p.tone, sr * .42) / sr); this.k[15] = 1 - r; this.k[16] = c; this.k[17] = -r * r;
  }
  run(L, R, from, to, sr) {
    const p = this.now, w = this.want, q = (ms) => 1 - Math.exp(-STEP / sr * 1000 / ms), f = q(20), v = q(w.voice > p.voice ? 22 : 30), g = q(this.part < 4 ? 20 : 34);
    p.f0 += (w.f0 - p.f0) * g; p.a += (w.a - p.a) * f; p.b += (w.b - p.b) * f; p.c += (w.c - p.c) * f; p.voice += (w.voice - p.voice) * v; p.breath += (w.breath - p.breath) * f; p.hiss += (w.hiss - p.hiss) * q(8); p.tone += (w.tone - p.tone) * q(6); p.ring += (w.ring - p.ring) * f; p.nose += (w.nose - p.nose) * f;
    this.l += (this.gain * Math.cos((this.pan + 1) * Math.PI / 4) - this.l) * f * .5; this.r += (this.gain * Math.sin((this.pan + 1) * Math.PI / 4) - this.r) * f * .5;
    if (p.voice < .0008 && p.breath < .0008 && p.hiss < .0008 || !this.gain && this.l + this.r < 1e-4) { this.held = 0; return; }
    this.held += (to - from) / sr; this.wave += this.speed * (to - from) / sr; this.drift += (Math.random() - .5) * .02 - this.drift * .01;
    const vib = Math.sin(this.wave * TWO) * .24 * Math.min(1, Math.max(0, this.held - .22) * 2.2) * (w.still ? .3 : 1), hz = p.f0 * 2 ** ((vib + this.off + this.drift) / 12), d = hz / sr; this.shape(sr);
    const k = this.k, y = this.y, tilt = Math.min(1, .2 + .55 * p.voice); let { phase, soft, h1, h2 } = this;
    for (let i = from; i < to; i++) {
      phase += d; if (phase >= 1) phase -= 1; let s = 2 * phase - 1; if (phase < d) { const t = phase / d; s -= t + t - t * t - 1; } else if (phase > 1 - d) { const t = (phase - 1) / d; s -= t * t + t + t + 1; }
      soft += (s - soft) * tilt; const n = Math.random() * 2 - 1; let x = soft * p.voice + n * (p.breath * .5 + p.voice * .012 * (phase < .5 ? 1 : .3));
      for (let j = 0; j < 5; j++) { const o = k[j * 3] * x + k[j * 3 + 1] * y[j * 2] + k[j * 3 + 2] * y[j * 2 + 1]; y[j * 2 + 1] = y[j * 2]; x = y[j * 2] = o; }
      if (p.hiss > .001) { const o = k[15] * n * p.hiss + k[16] * h1 + k[17] * h2; h2 = h1; h1 = o; x += o * .8; }
      x *= this.level; L[i] += x * this.l; R[i] += x * this.r;
    }
    this.phase = phase; this.soft = soft; this.h1 = h1; this.h2 = h2;
  }
}

registerProcessor('singers', class extends AudioWorkletProcessor {
  constructor() {
    super(); this.all = []; for (let i = 0; i < CHOIR; i++) this.all.push(new Singer(i >> 2, i & 3)); for (let i = 0; i < SOLOS; i++) this.all.push(new Singer(4, i));
    this.lists = null; this.start = 0; this.stop = Infinity; this.k = 0;
    this.port.onmessage = ({ data: m }) => {
      if (m.lists) this.lists = m.lists;
      if (m.play !== undefined) { this.start = m.play - m.from; this.stop = Infinity; for (const s of this.all.slice(0, CHOIR)) { const l = this.lists[s.part]; s.at = 0; while (s.at < l.length && l[s.at].t < m.from) s.at++; } }
      if (m.stop !== undefined) this.stop = m.stop;
      if (m.solo !== undefined) { const s = this.all[CHOIR + m.solo]; Object.assign(s.want, m.want); if (m.size) s.size = m.size; if (m.pan !== undefined) s.pan = m.pan; if (m.jump) s.now.f0 = m.want.f0; }
      if (m.mix) m.mix.forEach(([gain, pan], i) => { this.all[i].gain = gain; this.all[i].pan = pan; });
    };
    [1.17, 1.1, 1, .94].forEach((z, p) => { for (let i = 0; i < 4; i++) this.all[p * 4 + i].size = z * (1 + (i - 1.5) * .018); });
  }
  process(_, [out]) {
    const L = out[0], R = out[1] || out[0], sr = sampleRate; L.fill(0); R.fill(0);
    for (let from = 0; from < L.length; from += STEP) {
      const to = Math.min(L.length, from + STEP), t = currentTime + from / sr;
      this.all.forEach((s, i) => {
        if (i < CHOIR && this.lists) {
          if (t >= this.stop) { s.want.voice = s.want.breath = s.want.hiss = 0; }
          else if (this.start) { const l = this.lists[s.part], now = t - this.start - s.late; while (s.at < l.length && l[s.at].t <= now) { const e = l[s.at++]; Object.assign(s.want, e.want); } }
        }
        s.run(L, R, from, to, sr);
      });
    }
    return true;
  }
});
