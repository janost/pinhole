// Choir: monks who sing the captions while they are being sewn. Voices are pulse trains through
// formant filters; the Latin is split into syllables, given a plainchant line, and articulated.
(() => {
'use strict';
const VOW = 'AEIOVY';

/** Splits a caption into syllables: {i0, i1, on, v, glide, coda, stress, end}. Indices point into the string. */
function syllabify(text) {
  const out = []; let pos = 0;
  for (const word of text.split(' ')) {
    const ph = [], L = word.length, isV = c => c && VOW.includes(c);
    for (let i = 0; i < L; i++) {
      const c = word[i], n = word[i + 1], p = word[i - 1];
      if (c === 'Q') { ph.push({ c: 'k', i, j: i + 2, w: 1 }); i++; continue; }
      if ((c === 'A' || c === 'O') && n === 'E') { ph.push({ v: 'e', i, j: i + 2 }); i++; continue; }
      if (c === 'A' && n === 'V' && !isV(word[i + 2])) { ph.push({ v: 'a', glide: 'u', i, j: i + 2 }); i++; continue; }
      if (c === 'V' && isV(n) && (i === 0 || isV(p) || 'NLR'.includes(p))) { ph.push({ c: 'v', i, j: i + 1 }); continue; }
      if (c === 'I' && isV(n) && i === 0) { ph.push({ c: 'l', i, j: i + 1 }); continue; }
      if (isV(c)) { ph.push({ v: { A: 'a', E: 'e', I: 'i', O: 'o', V: 'u', Y: 'i' }[c], i, j: i + 1 }); continue; }
      if (c === 'C' && (n === 'E' || n === 'I')) { ph.push({ c: 'x', i, j: i + 1 }); continue; }
      if (c === 'C' && n === 'H') { ph.push({ c: 'k', i, j: i + 2 }); i++; continue; }
      ph.push({ c: { C: 'k', G: 'g', X: 's', Z: 's', H: 'h' }[c] || c.toLowerCase(), i, j: i + 1 });
    }
    const vs = ph.map((p, i) => p.v ? i : -1).filter(i => i >= 0), sy = [];
    let from = 0;
    vs.forEach((vi, k) => {
      const nx = vs[k + 1]; let to = ph.length;
      if (nx !== undefined) { const m = nx - vi - 1; if (m <= 1) to = vi + 1; else { const a = ph[nx - 2].c, b = ph[nx - 1].c; to = 'pbtdkgf'.includes(a) && 'rl'.includes(b) ? nx - 2 : nx - 1; } }
      sy.push({ on: ph.slice(from, vi).map(p => p.c), w: ph[vi - 1]?.w, v: ph[vi].v, glide: ph[vi].glide, coda: ph.slice(vi + 1, to).map(p => p.c), i0: pos + ph[from].i, i1: pos + ph[to - 1].j });
      from = to;
    });
    const n = sy.length; if (n) { sy[n === 1 ? 0 : n === 2 ? 0 : sy[n - 2].coda.length || sy[n - 2].glide ? n - 2 : n - 3].stress = 1; sy[n - 1].end = 1; }
    out.push(...sy); pos += L + 1;
  }
  return out;
}

const MODES = { dorian: [0, 2, 3, 5, 7, 9, 10, 12, 14], phrygian: [0, 1, 3, 5, 7, 8, 10, 12, 13], mixolydian: [0, 2, 4, 5, 7, 9, 10, 12, 14] };

/** Turns caption lines into a timed score. Pure, so letters can be sewn in time even with the sound off. */
function plan(lines, mode = 'dorian', pace = 1) {
  const ev = [], letterT = []; let t = 0;
  lines.forEach((ln, li) => {
    const sy = syllabify(ln.t), n = sy.length, last = li === lines.length - 1, lt = new Array(ln.t.length).fill(0);
    let mid = -1; if (n > 9) { let best = 99; sy.forEach((s, i) => { if (s.end && i < n - 3 && Math.abs(i - n * .5) < best) { best = Math.abs(i - n * .5); mid = i; } }); }
    sy.forEach((s, i) => {
      let deg;
      const left = n - 1 - i;
      if (left === 0) deg = last ? (n > 5 ? [1, 2, 1, 0] : [1, 0]) : [4, 3, 4];
      else if (left === 1) deg = last ? [2] : [5];
      else if (left === 2) deg = last ? [3, 2] : [4, 6];
      else if (left === 3 && last) deg = [4];
      else if (i === 0) deg = [li ? 4 : 2];
      else if (i === 1 && !li) deg = [3, 4];
      else if (i === mid) deg = [3, 4];
      else if (i === mid - 1) deg = [5];
      else deg = s.stress && Math.random() < .42 ? (Math.random() < .5 ? [4, 5] : [5, 4]) : [4];
      const each = deg.length > 1 ? .27 : .31, d = (deg.length * each + (s.stress ? .07 : 0) + (left === 0 ? (last ? 1.25 : .5) : 0) + (i === mid ? .32 : 0)) * pace;
      ev.push({ t, d, deg, s, who: ln.who, last: left === 0, line: li, mode });
      const m = s.i1 - s.i0; for (let k = 0; k < m; k++) lt[s.i0 + k] = t + Math.min(d, .5) * k / m; t += d;
      if (left === 0) t += last ? 0 : .42 * pace;
    });
    for (let i = 1; i < lt.length; i++) if (!lt[i]) lt[i] = lt[i - 1];
    letterT.push(lt);
  });
  return { ev, dur: t, letterT };
}

const F = { // tenor formants: frequency, gain, bandwidth
  a: [[650, 1, 90], [1080, .50, 95], [2650, .32, 120], [2900, .30, 130], [3250, .10, 140]],
  e: [[420, 1, 80], [1700, .32, 90], [2600, .26, 110], [3200, .20, 130], [3580, .09, 140]],
  i: [[290, 1, 65], [1870, .26, 90], [2800, .20, 110], [3250, .16, 130], [3540, .05, 140]],
  o: [[430, 1, 75], [820, .42, 85], [2600, .20, 110], [2850, .20, 130], [3000, .06, 140]],
  u: [[350, 1, 60], [640, .22, 70], [2700, .10, 110], [2900, .13, 130], [3300, .04, 140]],
  m: [[250, .75, 60], [900, .06, 120], [2100, .03, 160], [2900, .02, 160], [3300, .01, 160]],
};

class Voices {
  constructor(ch, n, base, shift, pan, gain) {
    const c = ch.ctx; this.ch = ch; this.base = base; this.shift = shift; this.osc = [];
    this.src = c.createGain(); this.src.gain.value = 0;
    this.pan = c.createStereoPanner(); this.pan.pan.value = pan; this.out = c.createGain(); this.out.gain.value = gain;
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator(); o.setPeriodicWave(ch.wave); o.frequency.value = base; o.detune.value = (i - (n - 1) / 2) * 9 + (Math.random() - .5) * 5;
      const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 4.6 + Math.random() * 1.1; vg.gain.value = 9 + Math.random() * 8; v.connect(vg).connect(o.detune); v.start();
      const w = c.createOscillator(), wg = c.createGain(); w.frequency.value = .3 + Math.random() * .5; wg.gain.value = 6; w.connect(wg).connect(o.detune); w.start();
      const g = c.createGain(); g.gain.value = 1 / Math.sqrt(n); o.connect(g).connect(this.src); o.start(); this.osc.push({ o, lag: Math.random() * .035 });
    }
    const br = c.createGain(); br.gain.value = .05; ch.noise.connect(br).connect(this.src);
    this.bank = F.a.map(([f, g, b]) => { const q = c.createBiquadFilter(), k = c.createGain(); q.type = 'bandpass'; q.frequency.value = f * shift; q.Q.value = f / b; k.gain.value = g; this.src.connect(q).connect(k).connect(this.pan); return { q, k }; });
    const body = c.createBiquadFilter(); body.type = 'lowpass'; body.frequency.value = base * 2.2; const bg = c.createGain(); bg.gain.value = .10; this.src.connect(body).connect(bg).connect(this.pan);
    const air = c.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 1500; air.gain.value = 4.5; this.pan.connect(air).connect(this.out); this.out.connect(ch.dry); this.out.connect(ch.wet);
  }
  vowel(v, t, tc = .035) { F[v].forEach(([f, g, b], i) => { const { q, k } = this.bank[i]; q.frequency.setTargetAtTime(f * this.shift, t, tc); q.Q.setTargetAtTime(f / b, t, tc); k.gain.setTargetAtTime(g, t, tc); }); }
  sing(ev, t0) {
    const g = this.src.gain; let open = false;
    for (const e of ev) {
      const t = t0 + e.t, sc = MODES[e.mode], hz = d => this.base * 2 ** (sc[d] / 12), amp = (e.s.stress ? 1 : .86) * (e.last ? .95 : .9);
      const stop = e.s.on.find(c => 'ptkdgbsxfh'.includes(c)), soft = e.s.on.find(c => 'mnlrv'.includes(c));
      for (const { o, lag } of this.osc) e.deg.forEach((d, i) => { const at = t + lag + i * Math.min(.27, e.d / e.deg.length); o.frequency.setTargetAtTime(hz(d), Math.max(0, at - .02), i ? .035 : .022); });
      if (stop) { g.setTargetAtTime('dgb'.includes(stop) ? .10 : .01, Math.max(0, t - .075), .014); g.setTargetAtTime(amp, t + .004, .024); }
      else if (soft) { this.vowel('m', Math.max(0, t - .07), .018); g.setTargetAtTime(amp * .55, Math.max(0, t - .06), .02); g.setTargetAtTime(amp, t + .02, .03); }
      else g.setTargetAtTime(amp, t, open ? .03 : .06);
      if (soft === 'r') for (let k = 0; k < 2; k++) { g.setTargetAtTime(.12, Math.max(0, t - .07 + k * .035), .006); g.setTargetAtTime(amp * .6, Math.max(0, t - .053 + k * .035), .006); }
      this.vowel(e.s.w ? 'u' : e.s.v, t, .022); if (e.s.w) this.vowel(e.s.v, t + .06, .03);
      if (e.s.glide) this.vowel(e.s.glide, t + e.d * .55, .05);
      const nas = e.s.coda.find(c => 'mnl'.includes(c)); if (nas) { this.vowel('m', t + e.d - (e.last ? .35 : .11), .03); g.setTargetAtTime(amp * .6, t + e.d - (e.last ? .35 : .11), .03); }
      if (e.last) { g.setTargetAtTime(0, t + e.d - .25, .16); open = false; } else open = true;
    }
  }
}

class Choir {
  constructor(ctx, silent = false) {
    const c = this.ctx = ctx, sr = c.sampleRate;
    this.master = c.createGain(); this.master.gain.value = 0;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = .012; comp.release.value = .3;
    this.tap = c.createAnalyser(); this.tap.fftSize = 4096; const end = c.createGain(); end.gain.value = silent ? 0 : 1; this.end = end;
    this.dry = c.createGain(); this.dry.gain.value = .95; this.wet = c.createGain(); this.wet.gain.value = .62;
    this.dry.connect(comp); comp.connect(this.master).connect(this.tap).connect(end).connect(c.destination);
    // A stone room: 4.8 s tail that darkens, plus a few early reflections.
    const len = sr * 4.8 | 0, ir = c.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / sr, k = .55 * Math.exp(-t * 1.1) + .04; lp += ((Math.random() * 2 - 1) - lp) * k; d[i] = lp * Math.exp(-t * 1.35) * Math.min(1, t * 28) * .9; } for (const [t, a] of [[.017, .5], [.029, .42], [.043, .36], [.061, .26], [.083, .2]]) d[(t + ch * .004) * sr | 0] += a; }
    const rv = c.createConvolver(); rv.buffer = ir; const rg = c.createGain(); rg.gain.value = .62; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 130; this.wet.connect(hp).connect(rv).connect(rg).connect(comp);
    const nb = c.createBuffer(1, sr * 3, sr), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; this.nb = nb;
    this.noise = c.createBufferSource(); this.noise.buffer = nb; this.noise.loop = true; this.noise.start();
    const N = 70, re = new Float32Array(N), im = new Float32Array(N); for (let i = 1; i < N; i++) im[i] = 1 / i ** 1.02 * (i & 1 ? 1 : .86); this.wave = c.createPeriodicWave(re, im);
    const D = 146.83;
    this.L = new Voices(this, 4, D / 2, .92, -.38, .62); this.R = new Voices(this, 4, D, 1, .34, .50);
    this.O = new Voices(this, 3, D * .75, .97, .06, .32);          // organum, a fourth below
    this.T = new Voices(this, 2, D * 2, 1.17, 0, .36);              // one clear treble
    this.bed();
  }
  bed() {
    const c = this.ctx, D = 73.42;
    // hurdy-gurdy
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 460; lp.Q.value = .8; this.drone = c.createGain(); this.drone.gain.value = 0;
    [[D, .5], [D * 2, .34], [D * 3, .24], [D * 2 * 1.0035, .2]].forEach(([f, a]) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; g.gain.value = a; o.connect(g).connect(lp); o.start(); });
    const wheel = c.createOscillator(), wg = c.createGain(), am = c.createGain(); wheel.frequency.value = 1.92; wg.gain.value = .16; am.gain.value = .84; wheel.connect(wg).connect(am.gain); wheel.start(); lp.connect(am).connect(this.drone); this.drone.connect(this.dry); this.drone.connect(this.wet);
    // the sea
    const sl = c.createBiquadFilter(); sl.type = 'lowpass'; sl.frequency.value = 420; this.surf = c.createGain(); this.surf.gain.value = 0; const sw = c.createGain(); sw.gain.value = .6; const l1 = c.createOscillator(), g1 = c.createGain(); l1.frequency.value = .13; g1.gain.value = .4; l1.connect(g1).connect(sw.gain); l1.start(); const g2 = c.createGain(); g2.gain.value = 260; l1.connect(g2).connect(sl.frequency); this.noise.connect(sl).connect(sw).connect(this.surf).connect(this.dry); this.surf.connect(this.wet);
  }
  start() { const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(1.45, t, .8); this.drone.gain.setTargetAtTime(.055, t + 1, 3); this.surf.gain.setTargetAtTime(.085, t, 2.5); }
  mute(on) { this.end.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, .06); }
  /** Colours the bed: 0 is a calm sea, 1 is a flood; low marks a drought. */
  mood(rise, night) { const t = this.ctx.currentTime; this.surf.gain.setTargetAtTime(.06 + .10 * rise, t, 1.5); this.drone.gain.setTargetAtTime(night ? .035 : .055, t, 3); }
  burst(t, f, q, d, a, pan = 0, type = 'bandpass', f2 = f) {
    const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.nb; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (f2 !== f) b.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + Math.min(.012, d * .3)); g.gain.exponentialRampToValueAtTime(1e-4, t + d); p.pan.value = pan;
    s.connect(b).connect(g).connect(p); p.connect(this.dry); p.connect(this.wet); s.start(t, Math.random() * 2.5, d + .05);
  }
  consonants(ev, t0) {
    const H = { s: [5200, 1.2, .10, .10], x: [2900, 1.4, .09, .11], t: [3600, .9, .035, .12], k: [1900, 1.2, .045, .13], p: [800, .8, .03, .13], f: [3600, .5, .08, .06], h: [1500, .5, .07, .04], d: [2600, .9, .025, .06], b: [600, .9, .025, .08], g: [1500, 1.2, .03, .07] };
    for (const e of ev) { let t = t0 + e.t - .01; for (const c of [...e.s.on].reverse()) if (H[c]) { const [f, q, d, a] = H[c]; t -= d * .8; this.burst(Math.max(0, t), f, q, d, a * .8, 0); } t = t0 + e.t + e.d - (e.last ? .16 : .06); for (const c of e.s.coda) if (H[c]) { const [f, q, d, a] = H[c]; this.burst(t, f, q, d, a * .6, 0); t += d * .7; } }
  }
  sing(pl, at, organum = true) {
    const by = w => pl.ev.filter(e => w.includes(e.who || 'all'));
    const l = by(['all', 'L']), r = by(['all', 'R']), s = by(['solo']);
    if (l.length) this.L.sing(l, at + .008); if (r.length) this.R.sing(r, at); if (organum) { const o = by(['all']); if (o.length) this.O.sing(o, at + .012); } if (s.length) this.T.sing(s, at);
    this.consonants(pl.ev, at);
  }
  pluck(deg, t, a = .09, pan = 0, mode = 'dorian', oct = 2) {
    const c = this.ctx, f = 146.83 * oct * 2 ** (MODES[mode][deg % 7] / 12 + (deg / 7 | 0)), g = c.createGain(), p = c.createStereoPanner(), b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.setValueAtTime(f * 9, t); b.frequency.exponentialRampToValueAtTime(f * 1.6, t + .7);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .004); g.gain.exponentialRampToValueAtTime(1e-4, t + 2.2); p.pan.value = pan;
    for (const [m, k, ty] of [[1, .7, 'triangle'], [1.003, .35, 'sawtooth'], [2.004, .16, 'triangle']]) { const o = c.createOscillator(), og = c.createGain(); o.type = ty; o.frequency.value = f * m; og.gain.value = k; o.connect(og).connect(b); o.start(t); o.stop(t + 2.3); }
    b.connect(g).connect(p); p.connect(this.dry); p.connect(this.wet); this.burst(t, 3200, 1, .015, a * .3, pan);
  }
  bell(deg, t, a = .035, pan = 0) { const c = this.ctx, f = 146.83 * 8 * 2 ** (MODES.dorian[deg % 7] / 12), g = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .002); g.gain.exponentialRampToValueAtTime(1e-4, t + .9); for (const [m, k] of [[1, 1], [2.76, .4], [5.4, .18]]) { const o = c.createOscillator(), og = c.createGain(); o.frequency.value = f * m; og.gain.value = k; o.connect(og).connect(g); o.start(t); o.stop(t + 1); } g.connect(p); p.connect(this.dry); p.connect(this.wet); }
  drum(t, a = .28) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(104, t); o.frequency.exponentialRampToValueAtTime(58, t + .16); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .005); g.gain.exponentialRampToValueAtTime(1e-4, t + .55); o.connect(g); g.connect(this.dry); g.connect(this.wet); o.start(t); o.stop(t + .6); this.burst(t, 420, .8, .05, a * .35); }
  splash(t, pan, big) { this.burst(t, 900, .6, .5 + big * .5, .16 + .2 * big, pan, 'lowpass', 240); this.burst(t + .03, 3800, .5, .7, .05 + .05 * big, pan, 'bandpass', 1300); this.drum(t, .22 + .35 * big); }
  whoosh(t, pan) { this.burst(t, 380, 1.6, 1.5, .10, pan, 'bandpass', 1500); }
  tick(t, pan) { this.burst(t, 4300 + Math.random() * 1500, 3, .012, .022, pan); if (Math.random() < .3) this.burst(t + .02, 900, 2.2, .13, .010, pan, 'bandpass', 2600); }
}

window.Choir = Choir; window.Chant = { syllabify, plan };
})();
