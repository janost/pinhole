// Sound. Everything is synthesised: organ, choir, bells, masonry, sea.
// The score is scheduled one gait cycle (one 6/4 bar, five seconds) at a time, so the feet keep time with it.
(() => {
  const { V, clamp, mix, smooth } = EV, BAR = EV.BAR, BEAT = BAR / 6, hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // [bass on beats 1 and 4], chord, melody as [beat, note, beats]
  const A = [
    { b: [38, 38], c: [57, 62, 65], m: [[0, 62, 2], [2, 64, 1], [3, 65, 2], [5, 67, 1]] },
    { b: [36, 33], c: [57, 60, 64], m: [[0, 69, 3], [3, 67, 2], [5, 65, 1]] },
    { b: [34, 38], c: [58, 62, 65], m: [[0, 65, 2], [2, 67, 1], [3, 69, 2], [5, 70, 1]] },
    { b: [41, 33], c: [57, 60, 65], m: [[0, 72, 3], [3, 69, 3]] },
    { b: [31, 34], c: [58, 62, 67], m: [[0, 70, 2], [2, 69, 1], [3, 67, 2], [5, 65, 1]] },
    { b: [33, 33], c: [57, 62, 65], m: [[0, 69, 2], [2, 67, 1], [3, 65, 2], [5, 64, 1]] },
    { b: [33, 33], c: [57, 61, 64], m: [[0, 64, 2], [2, 65, 1], [3, 67, 2], [5, 64, 1]] },
    { b: [38, 26], c: [57, 62, 69], m: [[0, 62, 6]] },
  ];
  const Bt = [
    { b: [41, 41], c: [60, 65, 69], m: [[0, 72, 2], [2, 74, 1], [3, 72, 2], [5, 69, 1]] },
    { b: [36, 36], c: [60, 64, 67], m: [[0, 67, 3], [3, 69, 2], [5, 67, 1]] },
    { b: [38, 38], c: [62, 65, 69], m: [[0, 77, 2], [2, 76, 1], [3, 74, 2], [5, 72, 1]] },
    { b: [34, 34], c: [58, 62, 65], m: [[0, 74, 3], [3, 72, 2], [5, 70, 1]] },
    { b: [33, 33], c: [60, 65, 69], m: [[0, 69, 2], [2, 70, 1], [3, 72, 2], [5, 77, 1]] },
    { b: [31, 43], c: [58, 62, 65], m: [[0, 74, 3], [3, 70, 3]] },
    { b: [36, 36], c: [60, 64, 67], m: [[0, 69, 2], [2, 67, 1], [3, 69, 2], [5, 67, 1]] },
    { b: [29, 41], c: [60, 65, 69], m: [[0, 65, 6]] },
  ];
  // The hymn, four parts, two chords to the bar.
  const H = [
    [[69, 66, 62, 50], [71, 67, 62, 43]], [[69, 64, 61, 45], [66, 62, 59, 47]], [[67, 62, 59, 43], [66, 62, 57, 42]], [[67, 64, 59, 40], [64, 61, 57, 45]],
    [[69, 66, 62, 50], [71, 67, 62, 43]], [[73, 64, 57, 49], [74, 66, 59, 47]], [[71, 67, 64, 40], [69, 67, 61, 45]], [[69, 66, 62, 38], null],
    [[71, 67, 62, 43], null], [[69, 66, 62, 38], null],
  ];

  EV.SoundEngine = function (ctx) {
    const E = this, now = () => ctx.currentTime, G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const F = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; };
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 8; lim.attack.value = 0.004; lim.release.value = 0.25; lim.knee.value = 8; lim.connect(ctx.destination);
    const master = E.master = G(0.7, lim);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); { const d = noise.getChannelData(0); let a = 0, b = 0, c = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; a = 0.997 * a + 0.029 * w; b = 0.985 * b + 0.032 * w; c = 0.95 * c + 0.048 * w; d[i] = (a + b + c + w * 0.05) * 1.6; } }
    // A stone room six seconds long.
    const ir = ctx.createBuffer(2, ctx.sampleRate * 6, ctx.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate, k = 0.75 * Math.exp(-t * 0.9) + 0.04; l += ((Math.random() * 2 - 1) - l) * k; d[i] = l * Math.exp(-t * 1.15) * Math.min(1, t * 60) * (t < 0.02 ? 0 : 1); } }
    const verb = ctx.createConvolver(); verb.buffer = ir; const vout = G(1.15, master); verb.connect(vout);
    const music = E.music = F('lowpass', 9000, 0.3), mGain = E.mGain = G(0.62); const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 900; air.gain.value = 7; const mud = ctx.createBiquadFilter(); mud.type = 'peaking'; mud.frequency.value = 170; mud.Q.value = 0.8; mud.gain.value = -7.5; music.connect(air); air.connect(mud); mud.connect(mGain); mGain.connect(master); const mSend = E.mSend = G(0.42, verb); mud.connect(mSend);
    const fx = E.fx = F('lowpass', 14000, 0.3), fGain = E.fGain = G(0.9, master); fx.connect(fGain); const fSend = G(0.13, verb); fx.connect(fSend);
    const bellBus = G(1), bSend = G(0.35, verb); bellBus.connect(fx); bellBus.connect(bSend);

    const wave = a => ctx.createPeriodicWave(new Float32Array(a.length + 1), new Float32Array([0, ...a]));
    const W = { reed: wave([1, .85, .75, .62, .5, .4, .32, .25, .2, .15, .11, .08]), voice: wave([1, .72, .5, .36, .27, .2, .16, .13, .1, .08, .07, .06, .05, .04, .035, .03]) };
    const pan = (x, to) => { const p = ctx.createStereoPanner(); p.pan.value = clamp(x, -1, 1); p.connect(to); return p; };

    // Dead nodes keep costing until they are collected, so every voice unplugs itself when its last source stops.
    const unplug = (src, ...n) => { src.onended = () => n.forEach(q => q.disconnect()); };
    // Shared pan positions for the organ.
    const spots = Array.from({ length: 9 }, (_, i) => pan(-0.4 + i * 0.1, music)), spot = x => spots[clamp(Math.round((x + 0.4) * 10), 0, 8)];
    // Registrations: ranks at 8', 4', 2 2/3' and 2' folded into one waveform. reg 0 is a stopped flute, 1 is everything.
    const FL = [1, .06, .13, .015, .035], PR = [1, .5, .34, .2, .15, .1, .07, .05, .035, .025], REG = Array.from({ length: 11 }, (_, i) => { const r = i / 10, h = new Array(40).fill(0), add = (w, k, a) => w.forEach((v, n) => { const q = (n + 1) * k - 1; if (q < 40) h[q] += v * a; }); add(FL, 1, 1 - r * 0.55); add(PR, 1, r * 0.7); add(PR, 2, 0.16 + r * 0.4); if (r > 0.4) add(FL, 3, (r - 0.3) * 0.36); if (r > 0.6) add(PR, 4, (r - 0.45) * 0.42); return ctx.createPeriodicWave(new Float32Array(41), new Float32Array([0, ...h]), { disableNormalization: true }); });
    E.pipe = (t, m, d, reg = 0.5, vel = 0.1, x = 0) => {
      const f = hz(m), v = vel * Math.pow(clamp(300 / f, 0.25, 1.25), 0.45) * 0.6, g = G(0, spot(x)); let o;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.07); g.gain.setValueAtTime(v, Math.max(t + 0.08, t + d - 0.05)); g.gain.linearRampToValueAtTime(0, t + d + 0.16);
      for (const c of [-3.5, 3.5]) { o = ctx.createOscillator(); o.setPeriodicWave(REG[clamp(Math.round(reg * 10), 0, 10)]); o.frequency.value = f; o.detune.value = c + (Math.random() - 0.5) * 3; o.connect(g); o.start(t); o.stop(t + d + 0.2); }
      unplug(o, g);
    };
    const reedF = F('lowpass', 420, 0.7, music);
    E.pedal = (t, m, d, vel = 0.16, reed = 0) => { E.pipe(t, m, d, 0.6, vel * 0.85); E.pipe(t, m - 12, d, 0.1, vel * 0.7); if (reed) { const g = G(0, reedF), o = ctx.createOscillator(); o.setPeriodicWave(W.reed); o.frequency.value = hz(m); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * reed, t + 0.05); g.gain.setValueAtTime(vel * reed, t + d - 0.03); g.gain.linearRampToValueAtTime(0, t + d + 0.12); o.connect(g); o.start(t); o.stop(t + d + 0.2); unplug(o, g); } };

    // Choir: four formant-filtered sections. vowel 0 = "oo", 1 = "ah".
    const FORM = [[[330, 1, 7], [740, .28, 8], [2350, .05, 10]], [[640, 1, 5.5], [1090, .55, 7], [2550, .14, 9]]];
    E.sing = (t, part, m, d, vel, v0 = 0.2, v1 = 0.5) => {
      const out = G(0, spot([-0.4, 0.3, -0.2, 0.2][part])), f = hz(m), oct = [1.12, 1.05, .9, .85][part];
      out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(vel * 0.75, t + 0.28); out.gain.linearRampToValueAtTime(vel, t + d * 0.55); out.gain.linearRampToValueAtTime(vel * 0.8, t + d - 0.15); out.gain.linearRampToValueAtTime(0, t + d + 0.38);
      const src = G(1), vib = ctx.createOscillator(), vg = G(6.5); vib.frequency.value = 4.7 + Math.random() * 0.8; vib.connect(vg); vib.start(t); vib.stop(t + d + 0.5);
      for (let k = 0; k < 4; k++) { const o = ctx.createOscillator(); o.setPeriodicWave(W.voice); o.frequency.value = f; o.detune.setValueAtTime((k - 1.5) * 8 - 35, t); o.detune.linearRampToValueAtTime((k - 1.5) * 8 + (Math.random() - 0.5) * 5, t + 0.22); if (k % 2) vg.connect(o.detune); o.connect(G(0.3, src)); o.start(t + k * 0.02); o.stop(t + d + 0.5); }
      for (let i = 0; i < 3; i++) { const a = FORM[0][i], b = FORM[1][i], bp = F('bandpass', 1, a[2]), g = G(0, out); bp.frequency.setValueAtTime(mix(a[0], b[0], v0) * oct, t); bp.frequency.linearRampToValueAtTime(mix(a[0], b[0], v1) * oct, t + d * 0.6); g.gain.setValueAtTime(mix(a[1], b[1], v0) * 2.2, t); g.gain.linearRampToValueAtTime(mix(a[1], b[1], v1) * 2.2, t + d * 0.6); src.connect(bp); bp.connect(g); }
      src.connect(G(0.10, F('lowpass', f * 1.4, 0.5, out))); vib.onended = () => { src.disconnect(); out.disconnect(); vg.disconnect(); };
    };

    // Bells. Partials: hum, prime, tierce, quint, nominal and up.
    const BP = [[.5, .55, 13], [1, .7, 8.5], [1.189, .62, 6.5], [1.5, .3, 5], [2, .85, 4.6], [2.51, .3, 2.4], [2.67, .28, 2], [3.01, .3, 1.7], [4.12, .22, 1.1], [5.4, .13, .7], [6.8, .08, .4]];
    E.bell = (t, f, vel, x = 0, len = 1) => { const p = pan(x, bellBus), end = ctx.createOscillator(); end.connect(G(0, p)); end.start(t); end.stop(t + 15 * len); unplug(end, p); for (const [k, a, d] of BP) { const o = ctx.createOscillator(), g = G(0, p); o.frequency.value = f * k * (1 + (Math.random() - 0.5) * 0.0015); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * a * 0.3, t + 0.004); g.gain.exponentialRampToValueAtTime(1e-4, t + d * len); o.connect(g); o.start(t); o.stop(t + d * len + 0.05); if (k <= 1.2) { const o2 = ctx.createOscillator(), g2 = G(0, p); o2.frequency.value = f * k * 1.0035; g2.gain.setValueAtTime(vel * a * 0.12, t); g2.gain.exponentialRampToValueAtTime(1e-4, t + d * len); o2.connect(g2); o2.start(t); o2.stop(t + d * len + 0.05); } } E.hit(t, 0.03, 2600, 1.2, vel * 0.25, p); };

    // A slap of filtered noise.
    E.hit = (t, d, f, q, vel, to, f1 = f, type = 'bandpass', att = 0.002) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const b = F(type, f, q), g = G(0, to || fx); b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + att); g.gain.exponentialRampToValueAtTime(1e-4, t + d); s.connect(b); b.connect(g); s.start(t, Math.random() * 3); s.stop(t + d + 0.05); unplug(s, g); };
    // Two hundred tons put down carefully.
    E.step = (t, vel, x, wet) => {
      const p = pan(x, fx), o = ctx.createOscillator(), g = G(0, p); o.frequency.setValueAtTime(74, t); o.frequency.exponentialRampToValueAtTime(29, t + 0.4); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 1.1, t + 0.012); g.gain.exponentialRampToValueAtTime(1e-4, t + 0.95); o.connect(g); o.start(t); o.stop(t + 3); unplug(o, g, p);
      E.hit(t, 0.3, 240, 0.8, vel * 0.85, p, 70, 'lowpass'); E.hit(t + 0.01, 0.12, 950, 1.5, vel * 0.32, p, 500); E.hit(t + 0.05, 0.9, 1500, 0.5, vel * 0.10, p, 500);
      if (wet) { E.hit(t, 1.3, 2600, 0.4, vel * 0.42, p, 700, 'bandpass', 0.05); E.hit(t + 0.25, 1.5, 4200, 0.5, vel * 0.13, p, 2200, 'bandpass', 0.2); }
    };
    // Stone dragged over stone.
    E.groan = (t, d, vel, x = 0) => { const p = pan(x, fx), s = ctx.createBufferSource(), g = G(0, p); s.buffer = noise; s.loop = true; s.playbackRate.value = 0.5; for (const [f, q, a] of [[58, 9, 1.6], [97, 12, 1.1], [171, 14, .55], [420, 6, .12]]) { const b = F('bandpass', f, q, G(a, g)); for (let k = 0; k < d * 3; k++) b.frequency.linearRampToValueAtTime(f * (0.8 + Math.random() * 0.45), t + k / 3 + 0.3); s.connect(b); } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + d * 0.3); for (let k = 0; k < d * 9; k++) g.gain.linearRampToValueAtTime(vel * (0.45 + Math.random() * 0.6) * Math.sin(Math.PI * clamp((k / 9) / d + 0.12)), t + d * 0.3 + k / 9 * 0.7); g.gain.linearRampToValueAtTime(0, t + d + 0.3); s.start(t); s.stop(t + d + 0.4); unplug(s, g, p); };
    E.gull = (t, vel, x) => { const p = pan(x, fx), n = 2 + Math.floor(Math.random() * 4); for (let k = 0; k < n; k++) { const s = t + k * (0.26 + Math.random() * 0.05), o = ctx.createOscillator(), g = G(0, F('bandpass', 1700, 1.6, p)); o.type = 'sawtooth'; const f = 900 + Math.random() * 160; o.frequency.setValueAtTime(f, s); o.frequency.linearRampToValueAtTime(f * 1.55, s + 0.06); o.frequency.exponentialRampToValueAtTime(f * 0.82, s + 0.24); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(vel, s + 0.03); g.gain.exponentialRampToValueAtTime(1e-4, s + 0.25); o.connect(g); o.start(s); o.stop(s + 0.3); unplug(o, g, ...(k === n - 1 ? [p] : [])); } };

    // Beds that run all the time.
    const bed = (type, f, q, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; const b = F(type, f, q), g = G(0, fx); s.connect(b); b.connect(g); s.start(0, Math.random() * 3); return { f: b.frequency, g: g.gain }; };
    E.wind = bed('bandpass', 380, 0.7); E.sea = bed('lowpass', 700, 0.3); E.deep = bed('lowpass', 130, 0.8, 0.6); E.deepOut = null;

    // ---- the score ----
    E.bar = (t, n, cue) => {
      const o = b => t + b * BEAT, play = (B, k) => {
        const r = k.reg, v = k.vel; B.b.forEach((m, i) => { E.pedal(o(i * 3), m, BEAT * 1.9, v * 1.15, k.reed || 0); E.pipe(o(i * 3 + 2), m + 12, BEAT * 0.9, 0.2, v * 0.6); });
        if (k.chord !== 0) for (const c of B.c) for (const [s, d] of [[0, 1.85], [2, 0.85], [3, 1.85], [5, 0.85]]) E.pipe(o(s), c, BEAT * d, r * 0.55, v * 0.40 * (k.chord || 1), (c - 63) * 0.05);
        if (k.mel !== 0) for (const [s, m, d] of B.m) { E.pipe(o(s), m, BEAT * d * 0.97, r, v * 1.25, 0.12); if (k.high) E.pipe(o(s), m + 12, BEAT * d * 0.97, r * 0.6, v * 0.45, 0.2); }
        if (k.choir) for (let i = 0; i < 3; i++) E.sing(t, 3 - i, B.c[i] - (i ? 0 : 12), BAR * 0.96, k.choir, 0.05, 0.35);
      };
      if (cue.act === 'wake') { const k = cue.k, V1 = [26, 33, 38, 41, 45, 50, 53, 57, 62, 65, 69]; const c = Math.min(V1.length, 1 + k * 2); for (let i = 0; i < c; i++) E.pipe(t + i * 0.05, V1[i], BAR * 1.02, 0.15 + k * 0.12, (0.085 + k * 0.007) * (V1[i] < 45 ? 0.55 : 1), (i % 2 ? 1 : -1) * 0.3); E.pedal(t, 26, BAR, 0.05 + k * 0.02, k > 2 ? 0.8 : 0); }
      else if (cue.act === 'walk') { const p = Math.floor(cue.k / 8), B = A[cue.k % 8]; play(B, p === 0 ? { reg: cue.k < 4 ? 0.15 : 0.45, vel: 0.105, chord: cue.k < 2 ? 0.6 : 1 } : { reg: 0.7, vel: 0.115, reed: 0.7, high: 1 }); }
      else if (cue.act === 'sea') { const p = Math.floor(cue.k / 8), B = (p % 2 ? A : Bt)[cue.k % 8]; play(B, p === 0 ? { reg: 0.95, vel: 0.125, reed: 1, high: 1 } : { reg: 0.5, vel: 0.10, reed: 0.5, choir: 0.05 + 0.02 * Math.min(4, cue.k - 8) }); }
      else if (cue.act === 'kneel') { for (const m of [50, 57, 62, 66]) E.pipe(t, m, BAR * 1.02, 0.2, 0.05); E.pedal(t, 38, BAR * 1.02, 0.12); }
      else if (cue.act === 'hymn') {
        const k = cue.k; if (k < 0) { const q = [[62, 66, 69, 50], [62, 67, 71, 43]][k + 2] || []; for (const m of q) E.pipe(t, m, BAR * 1.0, 0.25, 0.07); }
        else if (k < H.length) H[k].forEach((c, i) => { if (!c) return; const len = (H[k][1] ? 3 : 6) * BEAT; c.forEach((m, p) => { E.sing(o(i * 3), p, m, len * 0.95, [.20, .13, .13, .19][p] * (k > 3 ? 1.12 : 0.9), 0.15, k > 3 ? 0.95 : 0.6); E.pipe(o(i * 3), m, len * 0.99, k > 3 ? 0.75 : 0.35, k > 3 ? 0.06 : 0.045, (p - 1.5) * 0.2); if (k > 3 && p === 0) E.pipe(o(i * 3), m + 12, len * 0.99, 0.4, 0.028); }); E.pedal(o(i * 3), c[3] > 45 ? c[3] - 12 : c[3], len * 0.99, k > 3 ? 0.13 : 0.08, k > 4 ? 0.6 : 0); });
      } else if (cue.act === 'after') { // a flute from the shore; later the hymn again, faintly, for as long as anyone stays
        const k = cue.k, B = A[k % 8]; if (k < 8) { for (const [s, m, d] of B.m) E.pipe(o(s), m + (k === 7 ? 0 : 0), BEAT * d * 0.96, 0.05, 0.085, -0.1); if (k > 1) E.pipe(t, B.b[0] + 12, BAR * 0.98, 0.05, 0.05); if (k === 7) for (const m of [50, 57, 66]) E.pipe(t, m, BAR * 1.6, 0.05, 0.04); } else { const q = (k - 13) % 18, h = q >= 0 && H[q]; if (h) h.forEach((c, i) => c && c.forEach((m, p) => E.sing(o(i * 3), p, m, (h[1] ? 3 : 6) * BEAT * 0.95, 0.07, 0.1, 0.5))); } }
    };
  };

  // Live hookup: listens to the simulation and keeps the filters where the camera is.
  EV.sound = {
    muted: false,
    bind(sim, dir) {
      this.sim = sim; this.dir = dir; const at = p => { const e = dir.eye, d = V.dist(p, e), c = sim.st.cam, rx = c ? [c.m[0], c.m[2]] : [1, 0]; return { g: clamp(30 / (d + 16), 0.05, 1), x: clamp(((p[0] - e[0]) * rx[0] + (p[2] - e[2]) * rx[1]) / (d + 8), -1, 1) * 0.8 }; };
      const E = () => this.E, t = () => this.ctx.currentTime + 0.02;
      sim.on.step = (g, h, wet, y) => { const a = at(g.foot); if (dir.kick) dir.kick(g.foot, 0.9 * h); if (E()) E().step(t(), 0.55 * a.g * h, a.x, wet && y > -8); };
      sim.on.uproot = g => { const a = at(g.foot); if (dir.kick) dir.kick(g.foot, 0.5); if (E()) { E().groan(t(), 2.4, 0.38 * a.g + 0.06, a.x); E().hit(t() + 0.2, 2.2, 700, 0.5, 0.10 * a.g, null, 200, 'lowpass', 0.4); } };
      sim.on.rise = () => { if (E()) { E().groan(t(), 8.5, 0.42); E().groan(t() + 1.2, 6.5, 0.28, -0.4); E().hit(t(), 8, 900, 0.4, 0.13, null, 300, 'lowpass', 2); } };
      sim.on.settle = () => { if (E()) { E().step(t(), 0.8, 0, false); E().groan(t(), 5, 0.5); } };
      sim.on.bell = p => { if (E()) E().bell(t() + 0.12, 146.83, 0.62 * p, 0, 1.15); };
    },
    // Needs a user gesture.
    start() {
      if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      this.ctx = new C(); this.E = new EV.SoundEngine(this.ctx); this.E.master.gain.value = this.muted ? 0 : 0.7; this.next = -1;
      document.addEventListener('visibilitychange', () => { document.hidden ? this.ctx.suspend() : this.ctx.resume(); });
    },
    mute(on) { this.muted = on; if (this.E) this.E.master.gain.setTargetAtTime(on ? 0 : 0.7, this.ctx.currentTime, 0.05); },
    cue(bar) {
      const s = this.sim, act = s.act; if (act !== this.act) { this.act = act; this.first = bar; }
      if (act === 'evensong') return { act: 'hymn', k: bar - s.hymn }; if (act === 'still') return { act: 'none' };
      return { act, k: bar - this.first };
    },
    frame(dt) {
      if (!this.E) return; const s = this.sim, E = this.E, t = this.ctx.currentTime, b = s.bar, n = Math.floor(b) + 1, set = (p, v, k = 0.25) => { v = Math.max(v, 2e-5); if (Math.abs(v - (p.goal ?? 1e9)) <= Math.abs(v) * 0.04 + 1e-4) return; p.goal = v; const now = p.value; p.cancelScheduledValues(0); p.setValueAtTime(now, t); p.setTargetAtTime(v, t, k); };
      if (n !== this.next && b % 1 > 0.9) { this.next = n; E.bar(t + (n - b) * BAR, n, this.cue(n)); }
      if ((this.lag = (this.lag || 0) + dt) < 0.07) return; dt = this.lag; this.lag = 0; // the mix does not need sixty updates a second
      const eye = this.dir.eye, wet = eye[1] < 0, ins = s.inside > 0.5, near = smooth(40, 170, eye[2]), wash = 0.5 + 0.5 * Math.sin(s.time * 0.7), calm = 1 - 0.75 * s.calm;
      set(E.fx.frequency, wet ? 420 : 15000, 0.12); set(E.music.frequency, wet ? (ins ? 5200 : 1100) : (s.B.y < -30 ? 650 : 10000), 0.2); set(E.mGain.gain, (wet && !ins ? 0.5 : 0.62) * (s.B.y < -30 && !wet ? 0.6 : 1)); set(E.mSend.gain, ins ? 0.62 : wet ? 0.55 : 0.36);
      set(E.wind.g, wet ? 0 : (0.05 + 0.05 * EV.noise1(s.time * 0.23)) * (0.5 + clamp(eye[1] / 60)), 0.4); set(E.wind.f, 330 + 160 * EV.noise1(s.time * 0.31), 0.4); set(E.sea.g, wet ? 0 : (0.025 + 0.11 * near * (0.35 + 0.65 * wash)) * calm, 0.3); set(E.sea.f, 420 + 700 * wash * near, 0.3); set(E.deep.g, wet ? (ins ? 0.05 : 0.11) : 0, 0.3);
      if (!wet && s.dusk < 0.75 && Math.random() < dt * (0.10 + s.flare * 0.8)) E.gull(t, 0.012 + Math.random() * 0.02, Math.random() * 2 - 1);
      s.bells.forEach((q, i) => { const sg = Math.sign(q.a); if (i && sg !== q.sg && Math.abs(q.v) > 0.42 && t > (q.t || 0)) { q.t = t + 0.7; E.bell(t, [0, 293.66, 349.23, 220][i], clamp(Math.abs(q.v) * 0.07, 0, 0.16), [0, .1, .25, -.2][i], 0.7); } q.sg = sg; });
    },
  };
})();
