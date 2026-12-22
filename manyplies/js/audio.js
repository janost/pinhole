// All sound is made here: cowbells, crickets, snoring, a psaltery for the
// psalterium, and one very low moo. Nothing plays until the visitor acts.
(() => {
  const A = (M.audio = {}), { random, sin, PI, pow, floor, max, min } = Math;
  let ctx, out, dry, wet, conv, noise, on = true, shot = 'idle', next = {}, layers = {}, done = {};
  const D = 73.42, SCALE = [0, 2, 4, 7, 9]; // D, E, F sharp, A, B
  const note = (i, base = D) => base * pow(2, (SCALE[((i % 5) + 5) % 5] + 12 * floor(i / 5)) / 12);
  const env = (g, t, a, peak, d, end = 0.0001) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d); };
  const N = (type, o = {}) => { const n = ctx['create' + type](); for (const k in o) n[k]?.setValueAtTime ? n[k].setValueAtTime(o[k], ctx.currentTime) : (n[k] = o[k]); return n; };
  const chain = (...n) => { n.reduce((a, b) => (a.connect(b), b)); return n[n.length - 1]; };
  const send = (n, d, w) => { chain(n, N('Gain', { gain: d }), dry); if (w) chain(n, N('Gain', { gain: w }), wet); };

  const osc = (f, t, len, type = 'sine') => { const o = N('Oscillator', { type }); o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + len); return o; };
  const hiss = (t, len) => { const s = N('BufferSource', { buffer: noise, loop: true }); s.start(t, random() * 3); s.stop(t + len); return s; };

  // --- instruments ---------------------------------------------------------------------
  // a beaten iron bell: inharmonic partials and a clank
  A.bell = (f, t = ctx.currentTime, v = 0.16, pan = 0, far = 0.6) => {
    if (!ctx) return; const bus = N('Gain', { gain: 1 }), p = N('StereoPanner', { pan }); bus.connect(p); send(p, v * (1 - far * 0.6), v * (0.5 + far));
    [[1, 1, 2.4], [1.52, 0.6, 1.7], [2.13, 0.42, 1.1], [2.78, 0.32, 0.8], [3.97, 0.2, 0.42], [5.4, 0.12, 0.2]].forEach(([r, a, d]) => { const g = N('Gain'); env(g, t, 0.003, a * 0.3, d); chain(osc(f * r * (1 + (random() - 0.5) * 0.004), t, d + 0.1), g, bus); });
    const g = N('Gain'); env(g, t, 0.001, 0.25, 0.05); chain(hiss(t, 0.1), N('BiquadFilter', { type: 'bandpass', frequency: f * 6, Q: 3 }), g, bus);
  };
  const pluck = (f, t, v, pan = 0, bright = 1) => { // wire strings, quill
    const bus = N('Gain', { gain: 1 }), p = N('StereoPanner', { pan }); bus.connect(p); send(p, v, v * 0.9);
    for (let k = 1; k <= 7; k++) { const g = N('Gain'); env(g, t, 0.002, (0.42 / pow(k, 1.25 - 0.4 * bright)) * (k % 5 ? 1 : 0.3), 2.2 / pow(k, 0.7)); chain(osc(f * k * (1 + 0.0004 * k * k), t, 2.6), g, bus); }
  };
  const box = (f, t, v, pan = 0) => { const bus = N('Gain', { gain: 1 }), p = N('StereoPanner', { pan }); bus.connect(p); send(p, v, v); [[1, 0.5, 1.9], [3.0, 0.12, 0.7], [5.9, 0.07, 0.25]].forEach(([r, a, d]) => { const g = N('Gain'); env(g, t, 0.004, a, d); chain(osc(f * r, t, d + 0.1), g, bus); }); };
  const pad = (f, t, len, v, type = 'sawtooth', cut = 700) => { const g = N('Gain'); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + len * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + len); const l = N('BiquadFilter', { type: 'lowpass', frequency: cut, Q: 0.4 }); for (const d of [-4, 3, 7]) { const o = osc(f, t, len + 0.1, type); o.detune.setValueAtTime(d, t); o.connect(l); } l.connect(g); send(g, 0.6, 0.8); };
  const swish = (t, len, f0, f1, v, q = 0.9, pan = 0) => { const b = N('BiquadFilter', { type: 'bandpass', Q: q }), g = N('Gain'), p = N('StereoPanner', { pan }); b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + len * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + len); send(chain(hiss(t, len + 0.05), b, g, p), 1, 0.4); };
  const thud = (t, f, v, len = 0.5) => { const g = N('Gain'), o = N('Oscillator'); o.frequency.setValueAtTime(f * 2.1, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09); o.start(t); o.stop(t + len + 0.1); env(g, t, 0.005, v, len); send(chain(o, g), 1, 0.35); };
  // a moo is a saw wave with a mouth: two formants that open and close
  A.moo = (v = 0.5, slow = 1) => {
    if (!ctx) return; const t = ctx.currentTime + 0.35, len = 3.6 * slow, o = N('Oscillator', { type: 'sawtooth' }), o2 = N('Oscillator', { type: 'sawtooth' }), g = N('Gain'), lp = N('BiquadFilter', { type: 'lowpass', Q: 0.7 });
    for (const [k, m] of [[o, 1], [o2, 1.006]]) { const f = k.frequency; f.setValueAtTime(62 * m, t); f.linearRampToValueAtTime(84 * m, t + len * 0.28); f.linearRampToValueAtTime(88 * m, t + len * 0.55); f.exponentialRampToValueAtTime(52 * m, t + len); k.start(t); k.stop(t + len + 0.1); k.connect(lp); }
    lp.frequency.setValueAtTime(260, t); lp.frequency.linearRampToValueAtTime(1500, t + len * 0.4); lp.frequency.linearRampToValueAtTime(320, t + len);
    const sum = N('Gain', { gain: 1 }); for (const [f0, f1, q, a] of [[210, 430, 5, 1.4], [520, 860, 7, 0.75], [2100, 2300, 9, 0.12]]) { const b = N('BiquadFilter', { type: 'bandpass', Q: q }); b.frequency.setValueAtTime(f0, t); b.frequency.linearRampToValueAtTime(f1, t + len * 0.42); b.frequency.linearRampToValueAtTime(f0 * 0.9, t + len); lp.connect(b); chain(b, N('Gain', { gain: a }), sum); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.45); g.gain.setValueAtTime(v, t + len * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + len); sum.connect(g); send(g, 0.8, 0.9);
  };
  A.chew = () => { if (!ctx) return; const t = ctx.currentTime; for (let i = 0; i < 3; i++) { const g = N('Gain'); env(g, t + i * 0.05 + random() * 0.03, 0.006, 0.03, 0.06); send(chain(hiss(t + i * 0.05, 0.2), N('BiquadFilter', { type: 'bandpass', frequency: 500 + random() * 700, Q: 1.4 }), g), 1, 0.2); } };
  A.key = (i) => { if (ctx) box(note(5 + ((i * 7) % 11), D * 2), ctx.currentTime, 0.09, (random() - 0.5) * 0.7); };

  // --- continuous beds of sound ---------------------------------------------------------------
  const level = (k, v, s = 1.6) => layers[k]?.gain.setTargetAtTime(v, ctx.currentTime, s);
  const build = () => {
    ctx = new (window.AudioContext || window.webkitAudioContext)(); A.ctx = ctx;
    out = N('Gain', { gain: 0 }); const comp = N('DynamicsCompressor', { threshold: -14, ratio: 5, attack: 0.01, release: 0.3 }); chain(out, comp, N('DynamicsCompressor', { threshold: -5, knee: 2, ratio: 20, attack: 0.002, release: 0.12 }), N('Gain', { gain: 0.86 }), ctx.destination);
    dry = N('Gain', { gain: 0.85 }); wet = N('Gain', { gain: 1 }); conv = N('Convolver'); dry.connect(out); chain(wet, conv, N('Gain', { gain: 0.5 }), out);
    const sr = ctx.sampleRate, nb = (noise = ctx.createBuffer(1, sr * 4, sr)), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
    const ir = ctx.createBuffer(2, sr * 3.4, sr); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); let l = 0; for (let i = 0; i < q.length; i++) { const t = i / q.length, k = 0.55 * (1 - t) + 0.06; l += (random() * 2 - 1 - l) * k; q[i] = l * pow(1 - t, 2.6) * 0.9; } } conv.buffer = ir;
    const bed = (k, src) => { layers[k] = N('Gain', { gain: 0 }); src.connect(layers[k]); send(layers[k], 0.9, 0.35); };
    const lfo = (f, amt, to) => { const o = N('Oscillator', { frequency: f }); o.start(); chain(o, N('Gain', { gain: amt }), to); };
    const loop = () => { const s = N('BufferSource', { buffer: noise, loop: true }); s.start(); return s; };
    { const f = N('BiquadFilter', { type: 'bandpass', frequency: 420, Q: 0.5 }); lfo(0.07, 190, f.frequency); loop().connect(f); bed('wind', f); }
    { const g = N('Gain', { gain: 0 }), s = N('Gain', { gain: 1 }); [[4310, 13.1, 0.31], [4720, 11.7, 0.23], [3890, 15.3, 0.19]].forEach(([f, am, slow]) => { const o = N('Oscillator', { frequency: f }), a = N('Gain', { gain: 0 }), b = N('Gain', { gain: 0.5 }); o.start(); lfo(am, 0.5, a.gain); lfo(slow, 0.5, b.gain); chain(o, a, b, s); }); bed('crickets', s); }
    { const f = N('BiquadFilter', { type: 'lowpass', frequency: 300, Q: 0.6 }); lfo(0.05, 110, f.frequency); for (const [m, d] of [[1, -5], [1, 6], [1.5, 2], [0.5, 0]]) { const o = N('Oscillator', { type: 'sawtooth', frequency: D * m, detune: d }); o.start(); chain(o, N('Gain', { gain: m === 1.5 ? 0.35 : 0.5 }), f); } bed('drone', f); }
    { const s = N('Gain', { gain: 1 }); for (const [r, f] of [[0.19, 190], [0.23, 260], [0.165, 150]]) { const b = N('BiquadFilter', { type: 'bandpass', frequency: f, Q: 2.4 }), g = N('Gain', { gain: 0.35 }), fl = N('Gain', { gain: 0.6 }); lfo(r, 0.35, g.gain); lfo(23 + r * 20, 0.4, fl.gain); chain(loop(), b, fl, g, s); } bed('snore', s); }
    { const b = N('BiquadFilter', { type: 'bandpass', frequency: 180, Q: 1.1 }); lfo(0.31, 90, b.frequency); loop().connect(b); bed('whirl', b); }
    { const s = N('Gain', { gain: 1 }); for (const i of [10, 12, 13, 15]) { const o = N('Oscillator', { type: 'triangle', frequency: note(i) }), g = N('Gain', { gain: 0.1 }); o.start(); lfo(0.05 + i * 0.011, 0.1, g.gain); chain(o, g, s); } bed('choir', s); }
    mixFor(shot);
  };
  const MIX = {
    idle: { wind: 0.035, crickets: 0.010, drone: 0.045 }, notice: { wind: 0.05, crickets: 0.006, drone: 0.08 }, eye: { wind: 0.02, crickets: 0.004, drone: 0.10 }, graze: { wind: 0.06, drone: 0.15, whirl: 0.10 },
    rumen: { drone: 0.07, snore: 0.42, whirl: 0.05 }, reticulum: { drone: 0.03, choir: 0.10, wind: 0.03 }, omasum: { drone: 0.035, wind: 0.02 }, abomasum: { drone: 0.10, whirl: 0.20, choir: 0.06 }, dawn: { wind: 0.03, drone: 0.05, choir: 0.05 },
  };
  const mixFor = (s) => { const m = MIX[s] || {}; for (const k in layers) level(k, m[k] || 0, s === 'rumen' ? 0.8 : 1.4); };

  A.start = () => { if (!ctx) { build(); if (on) out.gain.setTargetAtTime(2.1, ctx.currentTime, 0.8); } if (ctx.state === 'suspended' && on) ctx.resume(); };
  A.toggle = () => { on = !on; if (on) A.start(); if (ctx) out.gain.setTargetAtTime(on ? 2.1 : 0, ctx.currentTime, 0.15); return on; };
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : on && ctx.resume(); });
  A.scene = (s) => { shot = s; next = {}; done = {}; if (ctx) mixFor(s); };

  // --- the score -------------------------------------------------------------------------------
  const TUNE = [7, 9, 8, 7, 5, null, 7, 5, 4, 5, null, null, 7, 9, 10, 9, 8, null, 7, 5, 6, 5, null, null];
  A.frame = (s, t) => {
    if (!ctx || !on || ctx.state !== 'running') return; const T = ctx.currentTime, r = random;
    const every = (k, gap, f) => { if (!(k in next)) next[k] = t + (typeof gap === 'function' ? gap() * 0.4 : 0.02); if (t >= next[k]) { f(floor((done[k] = (done[k] || 0) + 1)) - 1); next[k] = t + (typeof gap === 'function' ? gap() : gap); } };
    const once = (k, at, f) => { if (t >= at && !done[k]) { done[k] = 1; if (t < at + 0.8) f(); } };
    const bells = (lo, v, far) => every('bell', () => 2 + r() * 5, () => { const n = floor(r() * 5), p = r() * 1.6 - 0.8; A.bell(note(lo + n), T, v, p, far); if (r() < 0.5) A.bell(note(lo + n), T + 0.28 + r() * 0.2, v * 0.6, p, far); });
    const chime = () => { for (const e of M.state.shot === 'abomasum' ? M.abomasum.events() : []) once('w' + e.k, e.t, () => { A.bell(note(10 + ((e.k * 3) % 9)), T, 0.13, r() - 0.5, 0.5); box(note(15 + ((e.k * 3) % 9)), T, 0.06); }); };
    switch (s) {
      case 'idle': case 'dawn': bells(8, 0.085, 0.9); every('pad', 9, (i) => pad(note([0, 3, 4, 2][i % 4], D), T, 11, 0.028, 'sawtooth', 520)); if (M.state.hour[0] === 'dawn') every('bird', () => 0.6 + r() * 2.2, () => { const f = 2600 + r() * 1800, p = r() * 2 - 1; for (let i = 0; i < 2 + r() * 4; i++) { const o = N('Oscillator'), g = N('Gain'), q = T + i * 0.11; o.frequency.setValueAtTime(f * (1 + r() * 0.2), q); o.frequency.exponentialRampToValueAtTime(f * (0.7 + r() * 0.5), q + 0.08); o.start(q); o.stop(q + 0.12); env(g, q, 0.01, 0.018, 0.07); send(chain(o, g, N('StereoPanner', { pan: p })), 0.6, 0.8); } });
        if (s === 'dawn') once('sun', 0.1, () => { [5, 7, 8, 10, 12].forEach((n, i) => pad(note(n), T + i * 0.35, 9, 0.022, 'sawtooth', 1300)); A.bell(note(10), T, 0.2, 0, 0.7); }); break;
      case 'notice': once('b', 0.5, () => A.bell(note(4), T, 0.24, -0.2, 0.7)); break;
      case 'eye': once('p', 0.1, () => { pad(D, T, 6, 0.07, 'sawtooth', 380); pad(D * 1.498, T, 6, 0.04, 'sawtooth', 380); }); once('bl', 3.15, () => swish(T, 0.25, 700, 240, 0.05)); every('hb', 1.15, () => { thud(T, 42, 0.22, 0.25); thud(T + 0.24, 38, 0.15, 0.3); }); break;
      case 'graze': every('hb', 1.0, () => { thud(T, 40, 0.24, 0.3); thud(T + 0.22, 36, 0.17, 0.3); }); once('air', 1.2, () => swish(T, 3.4, 140, 420, 0.22, 0.6)); once('s1', 4.6, () => swish(T, 0.7, 500, 1700, 0.16)); once('s2', 5.5, () => swish(T, 0.9, 600, 2200, 0.2)); once('rise', 2.8, () => { for (let i = 0; i < 8; i++) box(note(5 + i), T + i * 0.16, 0.07, i / 8 - 0.5); }); once('roar', 6.4, () => { pad(D / 2, T, 4, 0.13, 'sawtooth', 300); swish(T, 3.2, 90, 700, 0.3, 0.5); }); every('gulp', 0.26, () => t > 7.6 && t < 9.1 && thud(T, 88 - r() * 20, 0.13, 0.12)); once('shut', 9.35, () => { thud(T, 34, 0.5, 1.4); }); break;
      case 'rumen': once('slide', 0.05, () => swish(T, 5.5, 900, 130, 0.22, 0.8)); every('con', 6.2, () => thud(T, 31, 0.3, 2.2));
        if (t > 6.4) every('tune', 0.52, (i) => { const n = TUNE[i % TUNE.length], q = t > 28 ? 0 : 1; if (n !== null && q) { box(note(n + 5), T, 0.085, sin(i) * 0.4); if (i % 6 === 0) { box(note([0, 3, 2, 4][floor(i / 6) % 4] + 5), T, 0.06); pad(note([0, 3, 2, 4][floor(i / 6) % 4]), T, 3.6, 0.03, 'triangle', 700); } } });
        for (let i = 0; i < 6; i++) once('off' + i, 28.6 + i * 0.35 + (i % 2) * 0.1, () => { swish(T, 0.03, 2600, 1800, 0.22, 3, i / 3 - 1); thud(T, 140, 0.05, 0.04); }); break;
      case 'reticulum': every('leaf', () => 0.7 + r() * 1.6, () => swish(T, 0.3 + r() * 0.5, 1800 + r() * 2500, 900, 0.035, 1.5, r() * 2 - 1)); every('arp', 0.36, (i) => { if (t < 17) box(note(10 + [0, 2, 4, 7, 6, 4, 3, 1][i % 8] + [0, 0, -2, -1][floor(i / 16) % 4]), T, 0.032 + 0.018 * (i % 4 === 0), sin(i * 0.7) * 0.8); }); every('p', 7, (i) => pad(note([5, 3, 2, 4][i % 4]), T, 9, 0.030, 'triangle', 900)); once('mag', 10.2, () => { A.bell(440 * 1.33, T, 0.05, 0.3, 0.8); A.bell(440 * 1.41, T + 0.12, 0.04, 0.3, 0.8); });
        for (let i = 0; i < 24; i++) if (i < [...M.state.question.replace(/\s/g, '')].length) once('l' + i, 20.1 + i * (4.2 / max(1, [...M.state.question.replace(/\s/g, '')].length)), () => { thud(T, 95 + (i % 5) * 9, 0.16, 0.14); box(note(10 + (i * 2) % 10), T, 0.07, (i % 5) / 3 - 0.7); }); break;
      case 'omasum': every('turn', () => 0.8 + r() * 1.5, () => swish(T, 0.5 + r() * 0.7, 700 + r() * 900, 2600 + r() * 2000, 0.05, 0.8, r() * 2 - 1)); if (t < 26) every('ps', 0.31, (i) => { const c = [0, 3, 1, 4][floor(i / 16) % 4], n = [0, 2, 4, 5, 7, 5, 4, 2][i % 8]; if (r() < 0.86) pluck(note(5 + c + n), T + r() * 0.02, i % 8 === 0 ? 0.13 : 0.075, sin(i * 0.8) * 0.7); if (i % 16 === 0) pluck(note(c), T, 0.16, 0, 0.6); }); once('close', 24.6, () => swish(T, 4.3, 3000, 160, 0.34, 0.6)); once('shut', 28.7, () => thud(T, 44, 0.45, 1.1)); break;
      case 'abomasum': every('sub', 5.4, () => thud(T, 29, 0.35, 3)); every('p', 6.5, (i) => pad(note([0, 2, 3, 1][i % 4]), T, 8.5, 0.045, 'sawtooth', 420)); every('fizz', 0.4, () => t > 6.8 && t < 14 && swish(T, 0.5, 5200, 7200, 0.02, 2, r() * 2 - 1)); chime(); once('swell', 20.8, () => { [5, 7, 9, 10, 12, 14].forEach((n, i) => pad(note(n), T + i * 0.25, 7.5, 0.030, 'sawtooth', 1500)); swish(T, 5.8, 400, 6000, 0.12, 0.5); }); break;
    }
  };
})();
