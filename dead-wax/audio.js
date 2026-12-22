// Sound. In the valley: struck forks, a choir behind lit windows, a canyon of reverb.
// In the room: the same tune played by a small band, through a horn, at 78 rpm.
import { CHORDS, TUNE, rng } from './score.js';
const TAU = Math.PI * 2, hz = m => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const FS = 32000;

// A steel fork: a nearly pure tone, plus the clang mode at 6.27 times it that dies at once.
function forkSamples(midi) {
  const f = hz(midi), tau = clamp(.95 * Math.pow(2, -(midi - 60) / 26), .28, 1.7), n = Math.floor(FS * Math.min(7, tau * 5));
  const low = clamp((58 - midi) / 20), out = new Float32Array(n), r = rng(midi);
  const parts = [[1, 1, tau], [1.0013, .34, tau * .8], [2, .07 + .30 * low, tau * .45], [3, .16 * low, tau * .3], [6.27, .13 * (1 - low * .6), .11], [17.55, .035, .028]];
  for (const [k, a, d] of parts) {
    const w = TAU * f * k / FS; if (w > 2.9) continue;
    const c = Math.cos(w), s = Math.sin(w), dec = Math.exp(-1 / (d * FS)); let x = 0, y = 1, g = a;
    for (let i = 0; i < n && g > 1e-5; i++) { out[i] += x * g; const nx = x * c + y * s; y = y * c - x * s; x = nx; g *= dec; }
  }
  const at = Math.floor(FS * (.0015 + .010 * low)), rel = Math.floor(FS * .15);
  for (let i = 0; i < n; i++) out[i] *= .42 * Math.min(1, i / at) * Math.min(1, (n - i) / rel);
  for (let i = 0; i < 90; i++) out[i] += (r() - .5) * .10 * (1 - i / 90) * (1 - low);
  return out;
}

function canyon(ctx) {
  const n = Math.floor(ctx.sampleRate * 4), b = ctx.createBuffer(2, n, ctx.sampleRate), r = rng(9);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate, k = .75 * Math.exp(-t * .9) + .05; lp += (r() * 2 - 1 - lp) * k;
      d[i] = lp * Math.exp(-t * 1.25) * Math.min(1, t / .03) / Math.sqrt(k) * .5;
    }
    for (const [t, g] of [[.021, .5], [.034, .4], [.055, .34], [.089, .26], [.144, .2]]) d[Math.floor((t + c * .004) * ctx.sampleRate)] += g;
  }
  return b;
}

// The whole band, two choruses, rendered straight into a buffer.
export function band(fs = 22050) {
  const beat = .357, bar = beat * 3, len = bar * 32, n = Math.floor(len * fs), out = new Float32Array(n), r = rng(78);
  const put = (t, dur, midi, g, { parts, a = .012, rel = .06, dec = 0, vib = 0, vr = 5.6, noise = 0 }) => {
    const i0 = Math.floor(t * fs), m = Math.floor((dur + rel) * fs), f = hz(midi + (r() - .5) * .10);
    let ph = r();
    for (let i = 0; i < m; i++) {
      const q = i / fs; ph += f / fs * (1 + vib * Math.sin(TAU * vr * q) * Math.min(1, q * 5));
      let v = 0; for (let k = 0; k < parts.length; k++) if (f * (k + 1) < fs * .45) v += parts[k] * Math.sin(TAU * ph * (k + 1));
      if (noise) v += (r() - .5) * noise * Math.exp(-q * 60);
      const e = Math.min(1, q / a) * (dec ? Math.exp(-q / dec) : 1) * clamp((dur + rel - q) / rel);
      out[(i0 + i) % n] += v * e * g;
    }
  };
  const tuba = { parts: [1, .55, .28, .12, .05], a: .02, dec: .5 }, banjo = { parts: [1, .8, .62, .5, .38, .28, .2, .14], a: .002, dec: .11, noise: .5 };
  const fiddle = { parts: [1, .62, .50, .30, .26, .17, .12, .09, .06], a: .045, rel: .09, vib: .0085 }, horn = { parts: [1, .9, .75, .5, .32, .18, .1], a: .025, rel: .05, vib: .004, vr: 5 };
  const clar = { parts: [1, .04, .55, .03, .30, .03, .16], a: .03, rel: .08, vib: .003 };
  const K = 61;
  for (let ch = 0; ch < 2; ch++) for (let i = 0; i < 16; i++) {
    const T = (ch * 16 + i) * bar, c = CHORDS[i], swing = () => (r() - .5) * .014;
    let b = K + c.bass - 24; if (b < 40) b += 12;
    put(T + .004, beat * .8, i % 2 && c.tones.includes(c.bass + 7) ? b - 5 : b, .30, tuba);
    for (const q of [1, 2]) c.tones.slice(0, 4).forEach((p, j) => { let m = K + p; while (m > K + 14) m -= 12; put(T + q * beat + j * .006 + swing(), .10, m, .075, banjo); });
    for (const [e, p, L] of TUNE[i]) {
      const t = T + e * beat / 2 + swing(), d = L * beat / 2 * .93;
      put(t, d, K + p, .135, fiddle); if (ch) put(t + .008, d, K + p - 12, .085, horn); else put(t + .006, d, K + p + 12, .022, fiddle);
    }
    const g = c.tones[1 + (i % 2)] + (ch ? 12 : 0); put(T + .02, bar * .92, K + g, ch ? .050 : .036, clar);
    if (ch) { const g2 = c.tones[3]; put(T + beat + .01, beat * 1.8, K + g2, .032, clar); }
  }
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * 1.25) * .8;
  return out;
}

// Hiss and scratches. The scratches come round once per revolution, as they do.
function surface(fs, rev) {
  const turns = 9, n = Math.floor(rev * turns * fs), out = new Float32Array(n), r = rng(3), per = Math.floor(rev * fs); let a = 0, b = 0;
  for (let i = 0; i < n; i++) { const w = r() * 2 - 1; a += (w - a) * .6; b += (a - b) * .08; out[i] = (a - b) * .055; }
  const pop = (i, g, d) => { for (let k = 0; k < d * 5; k++) out[(i + k) % n] += g * Math.exp(-k / d) * Math.sin(k * .55 + 1); };
  const marks = Array.from({ length: 5 }, () => [r() * per, .10 + r() * .16, 5 + r() * 9]);
  for (let t = 0; t < turns; t++) for (const [i, g, d] of marks) pop(Math.floor(t * per + i), g * (.6 + r() * .6), d);
  for (let k = 0; k < 90; k++) pop(Math.floor(r() * n), Math.pow(r(), 3) * .22, 2 + r() * 6);
  return out;
}

export function buildSound(ctx, dest) {
  const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const F = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
  const buf = (d, fs) => { const b = ctx.createBuffer(1, d.length, fs); b.copyToChannel(d, 0); return b; };
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -11; lim.knee.value = 10; lim.ratio.value = 7; lim.attack.value = .004; lim.release.value = .22;
  const master = G(.0001, dest); lim.connect(master);
  const lid = F('lowpass', 19000, .3, lim);                      // closes when the needle is lifted
  const verb = ctx.createConvolver(); verb.normalize = false; verb.buffer = canyon(ctx); const wet = G(.0135, lid); verb.connect(wet);
  const valley = G(0, lid), send = G(.85, verb); valley.connect(send);

  // choir: saws through three vowel resonances
  const choir = G(0, valley); const mouth = [[430, 5, 1], [860, 6, .55], [2500, 7, .13]].map(([f, q, g]) => F('bandpass', f, q, G(g, choir)));
  const banks = [0, 1].map(() => { const g = G(0); mouth.forEach(m => g.connect(m)); const body = F('lowpass', 520, .4, G(.16, choir)); g.connect(body);
    const v = Array.from({ length: 10 }, (_, i) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = (i % 2 ? 1 : -1) * (4 + i * .7); o.connect(G(.13, g)); o.start(); return o; }); return { g, v }; });
  const sub = ctx.createOscillator(); sub.type = 'sine'; const subG = G(0, valley); sub.connect(subG); sub.start();
  let bank = 0;

  // room: the band through a horn
  const room = G(0, lid), mix = G(1); let node = mix;
  for (const [t, f, q, g] of [['highpass', 260, .8], ['lowpass', 3500, .9], ['peaking', 920, 1.6, 6], ['peaking', 2100, 2.2, 5], ['peaking', 480, 2, -4]]) { const b = F(t, f, q); if (g) b.gain.value = g; node.connect(b); node = b; }
  node.connect(room); const rs = G(.16, verb); node.connect(rs); rs.gain.value = 0;
  const songG = G(.62, mix), hissG = G(.5, mix), deepHiss = G(0, valley);
  const airN = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); { const d = airN.getChannelData(0), r = rng(12); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }
  const loop = (b, to, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.connect(to); return s; };
  const airF = F('bandpass', 300, .8, G(0, lid)), airG = G(0, airF); const airOut = G(0, lid); airF.connect(airOut); const air = loop(airN, airG); air.start();
  const sizzleF = F('bandpass', 5200, .6, valley), sizzle = G(0, sizzleF); air.connect(sizzle);

  const bank2 = new Map(); let song = null, songB = null, hiss = null, hissB = null, voices = 0;
  const sample = m => { m = Math.round(m); let b = bank2.get(m); if (!b) bank2.set(m, b = buf(forkSamples(m), FS)); return b; };
  function strike(midi, vel, pan, when, { rate = 1, kind = 0, wetter = 0 } = {}) {
    if (voices > 56 && vel < .5 && !ctx.startRendering) return; const b = sample(midi), s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
    const g = G([.27, .66, .30, .34, .26][kind] * vel); const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -.9, .9); s.connect(g); g.connect(p); p.connect(valley); if (wetter) p.connect(send);
    s.start(Math.max(when, ctx.currentTime)); voices++; s.onended = () => { voices--; p.disconnect(); };
  }
  function chord(tonic, c, when, glide = .9) {
    bank ^= 1; const on = banks[bank], off = banks[bank ^ 1], t = c.tones;
    const notes = [t[0], t[2], t[1] + (t[1] < t[0] + 6 ? 12 : 0), t[3], t[4]].map(q => { let m = tonic + q; while (m > 74) m -= 12; while (m < 50) m += 12; return m; });
    on.v.forEach((o, i) => o.frequency.setValueAtTime(hz(notes[i >> 1]), when));
    on.g.gain.cancelScheduledValues(when); on.g.gain.setTargetAtTime(1, when, glide * .45); off.g.gain.cancelScheduledValues(when); off.g.gain.setTargetAtTime(0, when, glide * .5);
    let b = tonic + c.bass; while (b > 42) b -= 12; while (b < 31) b += 12; sub.frequency.setTargetAtTime(hz(b), when, .08);
  }
  function thump(when, big) {
    const o = ctx.createOscillator(), g = G(0, lid); o.frequency.setValueAtTime(big ? 120 : 160, when); o.frequency.exponentialRampToValueAtTime(big ? 34 : 60, when + .16);
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(big ? .85 : .4, when + .004); g.gain.exponentialRampToValueAtTime(.001, when + (big ? .9 : .22)); o.connect(g); if (big) g.connect(send); o.start(when); o.stop(when + 1);
    const s = ctx.createBufferSource(); s.buffer = airN; const f = F('lowpass', big ? 900 : 2600, .5, lid), q = G(.25, f); q.gain.setTargetAtTime(0, when, big ? .05 : .025); s.connect(q); s.start(when, 0, .5);
  }
  function startSong(when, data) {
    songB ||= buf(data || band(), 22050); hissB ||= buf(surface(22050, 60 / 78), 22050); stopSong(when);
    song = loop(songB, songG); song.start(when); hiss = loop(hissB, hissG); hiss.start(when);
  }
  function stopSong(when) { for (const q of [song, hiss]) if (q) q.stop(when); song = hiss = null; }
  // Called every frame: w is how far out we are, turn is speed relative to 78 rpm.
  function follow({ w, turn, lifted, over, fall, lvl, t }) {
    const n = ctx.currentTime, to = (p, v, k = .06) => p.setTargetAtTime(v, n, k);
    const rate = clamp(turn * (1 + .0035 * Math.sin(t * 8.17)), .008, 1.3);
    if (song) { to(song.playbackRate, rate, .02); to(songG.gain, over ? 0 : .62 * sstep(.02, .10, turn), over ? .02 : .05); }
    if (hiss) { to(hiss.playbackRate, Math.max(rate, .05), .02); }
    to(room.gain, sstep(.16, .55, w) * .75); to(rs.gain, .12 * sstep(.2, .6, w));
    to(valley.gain, sstep(.62, .16, w)); to(choir.gain, .24 * (1 - lifted) * (over ? 0 : 1), .5); to(subG.gain, .030 * (1 - lifted) * (over ? 0 : 1), .4);
    to(sizzle.gain, .010 * (1 - lifted) * (.4 + lvl)); to(lid.frequency, 19000 * Math.pow(.025, lifted), .10);
    to(airG.gain, 1); to(airOut.gain, clamp(fall * .22, 0, .16), .15); to(airF.frequency, 240 + 900 * (1 - w), .1);
  }
  return { ctx, master, strike, chord, thump, startSong, stopSong, follow, sample, volume: v => master.gain.setTargetAtTime(v, ctx.currentTime, .08) };
}

export function makeAudio({ mute }) {
  let snd = null, muted = false, warm = 34, an = null;
  return {
    get on() { return !!snd; }, get snd() { return snd; }, get muted() { return muted; },
    start() {
      if (snd) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const ctx = new C({ latencyHint: 'interactive' });
      an = ctx.createAnalyser(); an.fftSize = 4096; if (!mute) an.connect(ctx.destination); else { const z = ctx.createGain(); z.gain.value = 0; an.connect(z); z.connect(ctx.destination); }
      snd = buildSound(ctx, an); snd.volume(.8); ctx.resume();
    },
    toggle() { muted = !muted; if (snd) snd.volume(muted ? 0 : .8); return muted; },
    // Build one fork sample per call, so nothing is synthesised in the middle of a phrase.
    warmUp() { if (snd && warm <= 98) snd.sample(warm++); },
    level() { if (!an) return null; const d = new Float32Array(4096); an.getFloatTimeDomainData(d); let p = 0, r = 0; for (const v of d) { p = Math.max(p, Math.abs(v)); r += v * v; } return { peak: p, rms: Math.sqrt(r / 4096), state: snd.ctx.state }; },
    hush(h) { if (snd) (h ? snd.ctx.suspend() : snd.ctx.resume()); },
  };
}
