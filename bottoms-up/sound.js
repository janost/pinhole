// The band plays one tune, once. Five copies of it run at half speed, quarter speed, double speed and so on, each
// an octave from the next, so the slow copies are the bass line of the fast ones. Sinking slows them all down
// together; the lowest fades out as a new one fades in on top. You can fall for ever and never get lower.
BU.sound = (() => {
  let ctx = null, out, wet, tune, voices = [], bed, hum, rush, muted = false, base = 0, lastT = 0, lastDepth = 0, nextPing = 0, met = -1, under = false;
  const LEN = 12, LO = -3, N = 5; // loop seconds at rate 1; octave of the lowest voice; number of voices
  const midi = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const PENTA = [0, 3, 5, 7, 10];

  function renderTune() {
    const sr = ctx.sampleRate, n = Math.round(LEN * sr), buf = ctx.createBuffer(2, n, sr), beat = LEN / 16;
    const notes = [[0, 62, 1], [1, 69, .8], [1.67, 72, .6], [2.5, 69, .7], [4, 67, .9], [5, 65, .7], [5.67, 67, .5], [6.5, 62, .8], [8, 65, .9], [9, 72, .8], [9.67, 74, .6], [10.5, 69, .8], [12, 67, .9], [13.67, 65, .5], [14.5, 60, .8]];
    const [L, R] = [buf.getChannelData(0), buf.getChannelData(1)];
    for (const [b, m, v] of notes) { // vibraphone: a fundamental, its fourth harmonic, a tick, and the slow fan
      const f = midi(m), start = Math.round(b * beat * sr), dur = Math.round(4.2 * sr), pan = 0.5 + ((m % 5) - 2) * 0.09;
      for (let i = 0; i < dur; i++) {
        const t = i / sr, fan = 1 + 0.22 * Math.sin(2 * Math.PI * 4.6 * t + m), a = Math.min(1, t * 400);
        const s = a * v * 0.16 * (Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 1.25) * fan + 0.30 * Math.sin(2 * Math.PI * f * 4 * t) * Math.exp(-t * 4.5) + 0.10 * Math.sin(2 * Math.PI * f * 9.9 * t) * Math.exp(-t * 22));
        const j = (start + i) % n; L[j] += s * (1 - pan); R[j] += s * pan;
      }
    }
    return buf;
  }
  function noise(sec, colour) {
    const n = sec * ctx.sampleRate, b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; l += (w - l) * colour; d[i] = l; } for (let i = 0; i < 2000; i++) d[i] = d[i] * (i / 2000) + d[n - 2000 + i] * (1 - i / 2000); }
    return b;
  }
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, f, q, to) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; x.connect(to); return x; };
  const loop = (buffer, to, rate = 1, at = 0) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, at); return s; };

  function start() {
    if (ctx) { ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(ctx.destination);
    out = gain(0, comp); out.gain.linearRampToValueAtTime(muted ? 0 : 0.85, ctx.currentTime + 2.5);
    const room = ctx.createConvolver(), n = ctx.sampleRate * 3.4, ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += ((Math.random() * 2 - 1) - l) * (0.75 - 0.6 * t); d[i] = l * (1 - t) ** 3.2; } }
    room.buffer = ir; room.connect(gain(0.55, out)); wet = gain(1, room);
    tune = filter('lowpass', 2400, 0.4, out); tune.connect(gain(0.6, wet));
    const buf = renderTune();
    for (let k = 0; k < N; k++) { const g = gain(0, tune); voices.push({ k, g, buf, p: null, src: null }); }
    // The room: a murmur, a fridge, a transformer behind the sign.
    const murmur = noise(7, 0.05); bed = gain(0, out);
    const a = gain(1.1, bed); loop(murmur, filter('bandpass', 420, 0.8, a), 1); loop(murmur, filter('bandpass', 900, 1.4, gain(0.6, bed)), 0.83, 3);
    const lfo = ctx.createOscillator(), lg = gain(0.35, a.gain); lfo.frequency.value = 0.23; lfo.connect(lg); lfo.start();
    hum = gain(0, out); const hf = filter('lowpass', 700, 0.7, hum); for (const [f, v] of [[100, .5], [200, .3], [300.4, .16], [400, .08]]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(gain(v, hf)); o.start(); }
    const rf = filter('bandpass', 300, 0.6, gain(1, out)); rush = { g: gain(0, rf), f: rf }; loop(noise(5, 0.4), rush.g);
    lastT = ctx.currentTime; lastDepth = BU.depth;
  }

  function ping(f, v, when = 0, pan = 0, dur = 1.1) {
    if (!ctx) return; const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
    o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    p.pan.value = clamp(pan, -1, 1); o.connect(g); g.connect(p); p.connect(out); p.connect(wet); o.start(t); o.stop(t + dur + 0.05);
  }
  // The regular acknowledges you. "Mm." or "mm-hm", through two formants and a closed mouth.
  function mutter(two) {
    if (!ctx) return; const t0 = ctx.currentTime + 0.05, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth';
    const f1 = filter('bandpass', 260, 5, out), f2 = filter('bandpass', 1050, 7, gain(0.35, out)); f1.connect(gain(0.3, wet)); o.connect(g); g.connect(f1); g.connect(f2);
    const b = 86 + Math.random() * 22; g.gain.setValueAtTime(0, t0);
    const syl = (t, d, a, z) => { o.frequency.setValueAtTime(a, t); o.frequency.linearRampToValueAtTime(z, t + d); g.gain.linearRampToValueAtTime(0.5, t + 0.04); g.gain.linearRampToValueAtTime(0.35, t + d * 0.7); g.gain.linearRampToValueAtTime(0, t + d); };
    two ? (syl(t0, 0.16, b, b * 0.94), g.gain.setValueAtTime(0, t0 + 0.2), syl(t0 + 0.21, 0.3, b * 1.12, b * 1.34)) : syl(t0, 0.32, b * 1.1, b * 0.84);
    o.start(t0); o.stop(t0 + 0.7);
  }

  function update() {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime, dt = t - lastT, D = BU.depth, u = D % 1, bar = 1 - smooth(0.20, 0.36, u) + smooth(0.82, 0.99, u), v = (D - lastDepth) / Math.max(dt, 1e-3);
    if (dt < 0.015) return;
    const shift = 2 * D; // two octaves a round
    base = (base + dt * 2 ** -(shift - Math.floor(shift))) % (LEN * 64);
    for (const o of voices) {
      let p = ((o.k - shift) % N + N) % N, oct = p + LO; // octave relative to the recording
      const g = Math.exp(-(((oct + 0.35) / 1.05) ** 2)) * smooth(0, 0.35, p) * smooth(N, N - 0.35, p) * (1.0 + 0.45 * Math.max(0, -oct));
      const rate = 2 ** oct;
      if (o.p === null || Math.abs(p - o.p) > N / 2) { // wrapped while silent: pick up the shared bar line
        const pos = (base * 2 ** Math.round(oct + shift - Math.floor(shift))) % LEN; o.src?.stop(); o.src = loop(o.buf, o.g, rate, ((pos % LEN) + LEN) % LEN);
      }
      o.p = p; o.src.playbackRate.setTargetAtTime(rate, t, 0.05); o.g.gain.setTargetAtTime(g, t, 0.08);
    }
    tune.frequency.setTargetAtTime(700 + 3200 * bar ** 2, t, 0.15);
    bed.gain.setTargetAtTime(0.16 * bar, t, 0.2); hum.gain.setTargetAtTime(0.010 * bar, t, 0.1);
    rush.g.gain.setTargetAtTime(clamp(Math.abs(v) * 0.7, 0, 0.16), t, 0.12); rush.f.frequency.setTargetAtTime(240 + 1500 * clamp(Math.abs(v) * 1.8), t, 0.15);
    // Crystals tick as they grow, faster when you move.
    if (bar < 0.6 && t > nextPing) { const r = (2.2 + Math.min(Math.abs(v) * 90, 26)) * (1 - bar); nextPing = t + 0.02 - Math.log(Math.random() + 1e-4) / r; ping(midi(86 + 12 * Math.floor(Math.random() * 2.4) + PENTA[Math.random() * 5 | 0]), 0.010 + Math.random() * 0.022, 0, Math.random() * 1.6 - 0.8, 0.25 + Math.random() * 0.9); }
    const wasUnder = under; under = u > 0.315 && u < 0.99;
    if (under && !wasUnder && u < 0.5) { ping(190, 0.35, 0, 0, 0.35); ping(95, 0.4, 0.03, 0, 0.6); for (let i = 0; i < 9; i++) ping(300 + Math.random() * 900, 0.05, 0.05 + Math.random() * 0.5, Math.random() - 0.5, 0.08); }
    if (u > 0.66 && Math.floor(D) > met) { met = Math.floor(D); mutter(met % 2 === 0); }
    lastT = t; lastDepth = D;
  }

  addEventListener('pointerdown', () => ctx?.resume()); addEventListener('keydown', () => ctx?.resume());
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

  return {
    start, update, mutter,
    mute(m) { muted = m; if (ctx) out.gain.setTargetAtTime(m ? 0 : 0.85, ctx.currentTime, 0.08); },
    unfold() { [0, 0.09, 0.16].forEach((w, i) => { ping(2600 + i * 700, 0.10, w, -0.3, 0.05); ping(900 + i * 160, 0.12, w, -0.3, 0.04); }); },
    clink(x) { const f = 1750 + Math.random() * 420; [[1, .20, 1.6], [2.32, .12, 1.1], [4.25, .07, .6], [6.63, .04, .35], [9.38, .02, .2]].forEach(([m, v, d]) => ping(f * m, v, 0, x * 0.5, d)); },
    seed(x, y) { const o = 74 + PENTA[(y + 1) * 2.4 | 0]; [0, 3, 7, 10, 15].forEach((s, i) => ping(midi(o + 12 + s), 0.09 - i * 0.012, i * 0.045, x * 0.8, 1.6)); },
  };
})();
