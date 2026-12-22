// All sound is synthesised in one AudioWorklet: a few hundred separate clappers, the anthem, air, foil, wood, plaster.
// The worklet source is this function's own text, so there is no extra file to fetch and it runs from file://.
'use strict';

function houseWorklet() {
  const TAU = Math.PI * 2, SR = sampleRate, rnd = Math.random;
  // Short sound grains, rendered once.
  const bank = (n, f) => Array.from({ length: n }, (_, i) => f(i / n));
  const reson = (x, f, q) => { const w = TAU * f / SR, r = Math.exp(-w / (2 * q)), a = 2 * r * Math.cos(w), b = r * r; let y1 = 0, y2 = 0; const g = 1 - r, o = new Float32Array(x.length); for (let i = 0; i < x.length; i++) { const y = x[i] * g + a * y1 - b * y2; y2 = y1; y1 = y; o[i] = y; } return o; };
  const norm = (x, p = 1) => { let m = 1e-9; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] *= p / m; return x; };
  const clapS = bank(28, u => { // cupped to flat hands: resonance climbs, tail shortens
    const N = Math.round(SR * .045), x = new Float32Array(N), tau = SR * (.0052 - .0025 * u), d2 = Math.round(SR * (.001 + .003 * rnd())), at = SR * .0004;
    for (let i = 0; i < N; i++) { const e = Math.min(1, i / at) * Math.exp(-i / tau) + (i > d2 ? .6 * Math.exp(-(i - d2) / (tau * .8)) : 0); x[i] = (rnd() * 2 - 1) * e; }
    const f = 620 + 1750 * u + 300 * rnd(), a = reson(x, f, 2.4), b = reson(x, f * 2.3, 2), c = reson(x, 210 + 120 * rnd(), 1.6), o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = a[i] + b[i] * .55 + c[i] * .8 + x[i] * .05; return norm(o);
  });
  const woodS = bank(10, u => { const N = Math.round(SR * .04), o = new Float32Array(N), f = 480 + 900 * u; for (let i = 0; i < N; i++) { const t = i / SR; o[i] = (Math.sin(TAU * f * t) * Math.exp(-t * 190) + .5 * Math.sin(TAU * f * 2.71 * t) * Math.exp(-t * 330) + (rnd() - .5) * Math.exp(-t * 1500)); } return norm(o); });
  const foilS = bank(16, u => { const N = Math.round(SR * (.004 + .018 * u)), x = new Float32Array(N); let k = 0; for (let i = 0; i < N; i++) { if (rnd() < .05) k = 1; k *= .86; x[i] = (rnd() * 2 - 1) * k * Math.exp(-i / N * 3); } const a = reson(x, 3200 + 3600 * rnd(), 3), b = reson(x, 6500 + 3000 * rnd(), 3); for (let i = 0; i < N; i++) a[i] += b[i]; return norm(a); });
  const rockS = bank(10, u => { const N = Math.round(SR * .22), x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = (rnd() * 2 - 1) * Math.exp(-i / (SR * (.012 + .03 * u))); const a = reson(x, 90 + 260 * rnd(), 1.5), b = reson(x, 700 + 700 * rnd(), 1.2); for (let i = 0; i < N; i++) a[i] = a[i] * 1.4 + b[i] * .5; return norm(a); });

  // The anthem, one clap to the beat. [start beat, length, midi note].
  const mel = []; { const s = [[65, 1], [70, 1], [70, .75], [72, .25], [74, 1], [74, .75], [72, .25], [70, 1], [74, 1], [77, 1], [79, 1.5], [77, .5], [75, 1], [79, 1], [77, 2], [74, 1], [0, 1],
    [75, .75], [74, .25], [72, 1], [75, 1], [74, .5], [72, .5], [74, .75], [72, .25], [70, 1], [74, 1], [70, 1], [72, 1], [72, .75], [74, .25], [72, 1], [69, 1], [70, 2], [70, 1], [0, 1],
    [77, 1.5], [79, .5], [77, 1], [74, 1], [75, 1.5], [77, .5], [75, 1], [72, 1], [74, 1], [70, .5], [74, .5], [77, 1], [82, 1], [81, 1], [79, .5], [81, .5], [77, 2],
    [79, 1.5], [77, .5], [75, 1], [74, 1], [77, 1.5], [75, .5], [74, 1], [70, 1], [72, 1], [74, .5], [75, .5], [74, 1], [72, 1], [70, 1], [65, 1], [70, 1], [0, 1]]; let b = 0; for (const [m, l] of s) { if (m) mel.push([b, l, m]); b += l; } }
  const LEN = 64, chords = ['Bb', 'Bb', 'Eb', 'Bb', 'F7', 'Bb', 'F7', 'Bb', 'Bb', 'F7', 'Bb', 'F', 'Eb', 'Bb', 'F7', 'Bb'];
  const CH = { Bb: [46, 41, [58, 62, 65]], Eb: [51, 46, [58, 63, 67]], F7: [41, 48, [57, 63, 65]], F: [41, 48, [57, 60, 65]] };

  class House extends AudioWorkletProcessor {
    constructor() {
      super();
      this.t = {}; this.p = { level: 0, freq: 3, sync: 0, spread: .4, hiss: 0, crinkle: 0, rumble: 0, wood: 0, buzz: 0, buzzF: 160, buzzP: 0, wind: 0, music: 0, bend: 1, debris: 0, fizz: 0, muffle: 0, squeal: 0 };
      this.beat = 0; this.psi = 0; this.count = -1; this.gr = []; this.free = []; this.notes = [];
      this.V = Array.from({ length: 380 }, () => { const d = Math.pow(rnd(), 1.4), a = (rnd() * 2 - 1); return { ph: rnd(), om: (rnd() + rnd() + rnd() - 1.5) / 1.5, thr: rnd(), g: .10 + .32 * (1 - d) * (1 - d), l: Math.cos((a + 1) * Math.PI / 4), r: Math.sin((a + 1) * Math.PI / 4), s: Math.floor(rnd() * clapS.length), rate: .82 + .4 * rnd(), wet: .35 + .65 * d }; });
      this.n1 = 0; this.br = 0; this.lp = new Float64Array(64); this.bz = { ph: 0, flap: 0, j: 1 }; this.fz = []; this.ev = []; this.time = 0; this.sig = 0; this.hp = 0; this.crash = 0; this.voices = [];
      this.port.onmessage = e => { const m = e.data; if (m.set) Object.assign(this.t, m.set); if (m.psi !== undefined) this.psi = m.psi; if (m.ev) for (const v of m.ev) this.event(v); if (m.reset) this.count = -1; };
    }
    grain(s, l, r, wet, rate, delay) { if (this.gr.length < 900) this.gr.push({ s, p: -delay * rate, l, r, wl: wet * .6, rate }); }
    pan(p) { const a = (Math.max(-1, Math.min(1, p)) + 1) * Math.PI / 4; return [Math.cos(a), Math.sin(a)]; }
    event(v) {
      const [l, r] = this.pan(v.pan || 0), g = v.g === undefined ? 1 : v.g, d = Math.max(0, Math.round((v.at || 0) * SR));
      if (v.k === 'clap') { const s = clapS[Math.min(clapS.length - 1, Math.floor((v.tone === undefined ? rnd() : v.tone) * clapS.length))]; this.grain(s, l * g, r * g, v.wet === undefined ? .7 : v.wet, v.rate || (.9 + .2 * rnd()), d); }
      if (v.k === 'wood') this.grain(woodS[Math.floor(rnd() * woodS.length)], l * g, r * g, .6, .7 + .7 * rnd(), d);
      if (v.k === 'rock') this.grain(rockS[Math.floor(rnd() * rockS.length)], l * g, r * g, .8, .5 + .8 * rnd(), d);
      if (v.k === 'crash') { this.crash = 1; for (let i = 0; i < 90; i++) { const t = Math.pow(rnd(), 1.5) * 3.4, q = this.pan(rnd() * 2 - 1), a = (.75 - .16 * t) * (.3 + .7 * rnd()); this.grain(rockS[Math.floor(rnd() * rockS.length)], q[0] * a, q[1] * a, .9, .35 + 1.3 * rnd(), t * SR); } }
      if (v.k === 'tone') this.voices.push({ kind: v.w || 'bird', t: -(v.at || 0), f: v.f || 3000, l: l * g, r: r * g, d: v.d || .2, x: rnd() });
      if (v.k === 'fizz') this.fz.push({ t: 0, d: 1 + rnd() * 1.6, f: 260 + 500 * rnd(), l: l * g, r: r * g, ph: 0, sl: rnd() * 2 - .6, fl: 14 + 20 * rnd() });
    }
    process(_, outs) {
      const O = outs[0], W = outs[1], N = O[0].length, L = O[0], Rr = O[1], wl = W[0], wr = W[1], p = this.p, dt = N / SR, k = 1 - Math.exp(-dt * 14), lp = this.lp;
      for (const q in this.t) p[q] += (this.t[q] - p[q]) * k;
      this.time += dt;
      // Shared beat, gently pulled toward the crowd on screen.
      let e = this.psi - this.beat; e -= Math.round(e); this.beat += p.freq * dt + e * dt * 5; this.psi += p.freq * dt; this.psi -= Math.floor(this.psi); let tick = false;
      if (this.beat >= 1) { this.beat -= 1; tick = true; } if (this.beat < 0) this.beat += 1;
      // Applause.
      if (p.level > .002) {
        const g = .74 * (1 + p.sync * .3) * Math.max(1, p.level);
        for (const v of this.V) {
          v.ph += (p.freq * (1 + v.om * p.spread) + p.sync * 9 * Math.sin(TAU * (this.beat - v.ph))) * dt;
          if (v.ph >= 1) { v.ph -= 1; if (v.thr < p.level) { const a = v.g * g * (.6 + .5 * rnd()); this.grain(clapS[v.s], a * v.l, a * v.r, v.wet, v.rate * (.96 + .08 * rnd()), rnd() * N + (rnd() + rnd() + rnd()) * .017 * SR); } } else if (v.ph < 0) v.ph += 1;
        }
      }
      if (p.crinkle > .003) { let c = p.crinkle * 260 * dt; while (c > rnd()) { const a = p.crinkle * (.05 + .30 * Math.pow(rnd(), 4)), q = this.pan(rnd() * 1.2 - .6); this.grain(foilS[Math.floor(rnd() * foilS.length)], a * q[0], a * q[1], .5, .5 + .9 * rnd(), rnd() * N); c -= 1; } }
      if (p.wood > .003) { let c = p.wood * 300 * dt; while (c > rnd()) { const a = .10 + .22 * rnd() * rnd(), q = this.pan(rnd() * 2 - 1); this.grain(woodS[Math.floor(rnd() * woodS.length)], a * q[0], a * q[1], .7, .6 + .9 * rnd(), rnd() * N); c -= 1; } }
      if (p.debris > .003) { let c = p.debris * 40 * dt; while (c > rnd()) { const a = .05 + .2 * rnd() * rnd(), q = this.pan(rnd() * 2 - 1); this.grain(rockS[Math.floor(rnd() * rockS.length)], a * q[0], a * q[1], .8, 1 + 1.6 * rnd(), rnd() * N); c -= 1; } }
      if (p.fizz > .003 && rnd() < p.fizz * 2.6 * dt) this.event({ k: 'fizz', pan: rnd() * 2 - 1, g: .05 + .12 * rnd() * rnd() });
      // Grains.
      const gr = this.gr; let w = 0;
      for (let i = 0; i < gr.length; i++) { const q = gr[i], s = q.s, M = s.length - 1; let P = q.p; for (let j = 0; j < N; j++) { if (P >= 0) { if (P >= M) break; const a = P | 0, v = s[a] + (s[a + 1] - s[a]) * (P - a); L[j] += v * q.l; Rr[j] += v * q.r; wl[j] += v * q.l * q.wl; wr[j] += v * q.r * q.wl; } P += q.rate; } q.p = P; if (P < M) gr[w++] = q; } gr.length = w;
      // Anthem.
      if (p.music > .003) {
        if (tick || this.count < 0) this.count = (this.count + 1) % LEN;
        const b = this.count, half = this.beat >= .5; if (tick) { const c = CH[chords[(b >> 2) % 16]], n = this.notes; n.push({ i: 0, m: (b & 3) === 2 ? c[1] : c[0], d: .62, t: 0, g: .34 }); for (const m of c[2]) n.push({ i: 1, m, d: .28, t: 0, g: .085, w: .5 }); for (const [s, l, m] of mel) if (s >= b && s < b + 1) { n.push({ i: 2, m, d: l * .92, t: 0, g: .17, w: s - b }); if (b >= 32) n.push({ i: 2, m: m - 12, d: l * .9, t: 0, g: .10, w: s - b }); } this.voices.push({ kind: 'drum', t: 0, f: 58, l: .32, r: .32, d: .3, x: 0 }); if ((b & 15) === 0) this.voices.push({ kind: 'cym', t: 0, f: 0, l: .10, r: .12, d: 1.4, x: 0 }); }
        const n = this.notes; let q = 0;
        for (let i = 0; i < n.length; i++) { const v = n[i]; if (v.w > 0) { v.w -= p.freq * dt; n[q++] = v; continue; } if (!v.f) { v.f = 440 * Math.pow(2, (v.m - 69) / 12) * (1 + (rnd() - .5) * .006); v.a = rnd(); v.b = rnd(); v.y1 = v.y2 = 0; v.dur = v.d / Math.max(.4, p.freq); v.pn = this.pan(v.i === 0 ? -.2 : v.i === 1 ? .35 : -.05); }
          const wob = 1 + .004 * Math.sin(this.time * 31 + v.m) + .006 * Math.sin(this.time * 2.1), f = v.f * p.bend * wob / SR, f2 = f * 1.0045; const rel = v.dur;
          for (let j = 0; j < N; j++) { const t = v.t + j / SR; let en = Math.min(1, t / .022); if (t > rel) en *= Math.exp(-(t - rel) * 26); en *= .72 + .28 * Math.exp(-t * 7); v.a += f; if (v.a >= 1) v.a -= 1; v.b += f2; if (v.b >= 1) v.b -= 1; const bl = (x, d) => { let y = 2 * x - 1; if (x < d) { const u = x / d; y -= u + u - u * u - 1; } else if (x > 1 - d) { const u = (x - 1) / d; y -= u * u + u + u + 1; } return y; };
            const s = bl(v.a, f) * .6 + bl(v.b, f2) * .4, cut = Math.min(.45, (v.i === 0 ? 5 : v.i === 1 ? 4 : 5.5) * f * (.35 + .9 * en) * (.5 + .5 * p.bend) * 6.28); v.y1 += (s - v.y1) * cut; v.y2 += (v.y1 - v.y2) * cut; const o = v.y2 * en * v.g * p.music * 1.5; L[j] += o * v.pn[0]; Rr[j] += o * v.pn[1]; wl[j] += o * v.pn[0] * .55; wr[j] += o * v.pn[1] * .55; }
          v.t += dt; if (v.t < rel + .22) n[q++] = v; } n.length = q;
      }
      // One-shot voices: birds, coughs, drums, cymbals, squeaks, bulb pops.
      { const n = this.voices; let q = 0; for (const v of n) { if (v.t < 0) { v.t += dt; n[q++] = v; continue; } for (let j = 0; j < N; j++) { const t = v.t + j / SR; if (t > v.d * 2.5) break; let s = 0; const no = rnd() * 2 - 1;
          if (v.kind === 'bird') { const u = t / v.d; if (u < 1) { v.x += v.f * (1 + .35 * Math.sin(u * 9) - .2 * u) / SR; s = Math.sin(v.x * TAU) * Math.sin(u * Math.PI) * .5; } }
          else if (v.kind === 'drum') { v.x += v.f * p.bend * (1 + 1.3 * Math.exp(-t * 38)) / SR; s = Math.sin(v.x * TAU) * Math.exp(-t * 11) * p.music; }
          else if (v.kind === 'cym') { v.y = (v.y || 0) * .3 + no * .7; s = (no - v.y) * Math.exp(-t * 3) * p.music; }
          else if (v.kind === 'cough') { const u = t % (v.d * .9), en = Math.exp(-u * 26) * Math.min(1, u * 240); v.a1 = (v.a1 || 0); const w0 = TAU * (480 - 900 * Math.min(u, .15)) / SR, rr = .985; const y = no * en + 2 * rr * Math.cos(w0) * v.a1 - rr * rr * (v.a2 || 0); v.a2 = v.a1; v.a1 = y; s = y * .05; }
          else if (v.kind === 'squeak') { const u = t / v.d; if (u < 1) { v.x += v.f * (1 + 1.4 * u * u + .06 * Math.sin(t * 190)) / SR; const sw = v.x % 1; s = (sw < .5 ? .5 : -.5) * Math.sin(u * Math.PI) * .35 + no * .02; v.y = (v.y || 0) + (s - (v.y || 0)) * .35; s = v.y; } }
          else if (v.kind === 'pop') { s = no * Math.exp(-t * 300) + Math.sin(TAU * 900 * t) * Math.exp(-t * 90) * .4; }
          else if (v.kind === 'boom') { v.x += (34 + 40 * Math.exp(-t * 9)) / SR; s = Math.sin(v.x * TAU) * Math.exp(-t * 2.2); }
          L[j] += s * v.l; Rr[j] += s * v.r; wl[j] += s * v.l * .5; wr[j] += s * v.r * .5; } v.t += dt; if (v.t < v.d * 2.5) n[q++] = v; } n.length = q; }
      // Continuous noise-based layers and the untied balloon.
      const buz = p.buzz, bpan = this.pan(p.buzzP), B = this.bz; const fz = this.fz;
      for (let j = 0; j < N; j++) {
        const no = rnd() * 2 - 1; let l = 0, r = 0;
        if (p.hiss > .002) { lp[0] += (no - lp[0]) * .5; lp[1] += (lp[0] - lp[1]) * .16; const s = (lp[0] - lp[1]) * p.hiss * .32; l += s; r += s; }
        if (p.rumble > .002) { this.br = this.br * .9985 + no * .05; lp[2] += (this.br - lp[2]) * .006; lp[3] += (lp[2] - lp[3]) * .006; const s = lp[3] * p.rumble * .24; l += s; r += s; }
        if (p.wind > .002) { const c = .02 + .03 * (1 + Math.sin(this.time * .7)) ; lp[4] += (no - lp[4]) * c; lp[5] += (lp[4] - lp[5]) * c; const n2 = rnd() * 2 - 1; lp[6] += (n2 - lp[6]) * c * .9; lp[7] += (lp[6] - lp[7]) * c * .9; l += lp[5] * p.wind * 2.2; r += lp[7] * p.wind * 2.2; }
        if (buz > .002) { // reed flapping: irregular pulses through two formants, plus the air behind them
          B.ph += p.buzzF * B.j / SR; if (B.ph >= 1) { B.ph -= 1; B.j = .86 + .28 * rnd(); B.a = .55 + .45 * rnd(); } B.flap += (19 + p.buzzF * .02) / SR; const fl = .55 + .45 * Math.sin(B.flap * TAU); const x = (Math.exp(-B.ph * 9) - .11) * (B.a || 1) * fl + no * .10; const w1 = TAU * (330 + p.buzzF * 1.6) / SR, w2 = TAU * 1500 / SR;
          const y1 = x * .11 + 2 * .955 * Math.cos(w1) * lp[8] - .912 * lp[9]; lp[9] = lp[8]; lp[8] = y1; const y2 = x * .12 + 2 * .93 * Math.cos(w2) * lp[10] - .8649 * lp[11]; lp[11] = lp[10]; lp[10] = y2; const s = Math.tanh((y1 * 1.2 + y2 * .8 + x * .12) * 1.3) * buz * .6; l += s * bpan[0]; r += s * bpan[1]; wl[j] += s * bpan[0] * .4; wr[j] += s * bpan[1] * .4; }
        if (this.crash > .001) { this.crash *= .99997; lp[12] += (no - lp[12]) * (.02 + .25 * this.crash); const s = lp[12] * this.crash * this.crash * 1.9; l += s; r += s; }
        L[j] += l; Rr[j] += r;
      }
      for (let i = fz.length - 1; i >= 0; i--) { const q = fz[i]; for (let j = 0; j < N; j++) { const u = (q.t + j / SR) / q.d; if (u >= 1) break; q.ph += q.f * (1 + q.sl * u) / SR; const s = (q.ph % 1 < .3 ? 1 : -.4) * (.5 + .5 * Math.sin((q.t + j / SR) * q.fl * TAU)) * Math.min(1, u * 20) * (1 - u); q.y = (q.y || 0) + (s - (q.y || 0)) * .22; L[j] += q.y * q.l; Rr[j] += q.y * q.r; wl[j] += q.y * q.l; wr[j] += q.y * q.r; } q.t += dt; if (q.t >= q.d) fz.splice(i, 1); }
      // Heard from outside, the whole room dulls.
      if (p.muffle > .002) { const c = 1 - .93 * p.muffle; for (let j = 0; j < N; j++) { lp[20] += (L[j] - lp[20]) * c; lp[21] += (Rr[j] - lp[21]) * c; L[j] = lp[20]; Rr[j] = lp[21]; } } else { lp[20] = L[N - 1]; lp[21] = Rr[N - 1]; }
      return true;
    }
  }
  registerProcessor('house', House);
}

const Sound = {
  ctx: null, node: null, q: [], muted: /mute/.test(location.hash),
  // Builds the graph on any context, so the same code can be rendered offline.
  async graph(ctx) {
    const src = '(' + houseWorklet + ')()';
    // A data: URL is the only form Chromium accepts from file://; other engines are happier with a blob.
    try { await ctx.audioWorklet.addModule('data:text/javascript;charset=utf-8,' + encodeURIComponent(src)); } catch { await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); }
   
    const node = new AudioWorkletNode(ctx, 'house', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [2, 2] }), conv = ctx.createConvolver(), comp = ctx.createDynamicsCompressor(), wet = ctx.createGain(), out = ctx.createGain();
    const len = Math.round(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate, k = .55 * Math.exp(-t * 2.2) + .06; y += ((Math.random() * 2 - 1) - y) * k; d[i] = t < .011 ? 0 : y * Math.exp(-t * 3.1) * (t < .09 && Math.random() < .02 ? 4 : 1); } }
    conv.buffer = ir; wet.gain.value = .85; comp.threshold.value = -15; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .16; comp.knee.value = 10;
    node.connect(comp, 0); node.connect(conv, 1); conv.connect(wet); wet.connect(comp); comp.connect(out); out.connect(ctx.destination); return { node, out };
  },
  async start() {
    if (this.ctx) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    this.ctx = new C({ latencyHint: 'interactive' }); this.ctx.resume();
    try { const g = await this.graph(this.ctx); this.node = g.node; this.out = g.out; this.out.gain.value = this.muted ? 0 : .9; const q = this.q; this.q = []; this.ev(...q); } catch (e) { console.warn('sound unavailable:', e); this.ctx = { state: 'closed', suspend() {}, resume() {} }; }
  },
  mute(m) { this.muted = m; if (this.out) this.out.gain.setTargetAtTime(m ? 0 : .9, this.ctx.currentTime, .03); },
  set(o, psi) { if (this.node) this.node.port.postMessage({ set: o, psi }); },
  ev(...v) { if (!v.length) return; if (this.node) this.node.port.postMessage({ ev: v }); else if (this.ctx) this.q.push(...v); },
};
