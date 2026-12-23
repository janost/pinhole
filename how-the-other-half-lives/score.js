// One tune, written twice. Midnight has it in D minor; noon has it upside down, every step up turned into the same step
// down, which puts it in G major. The chords are upside down as well. When the squares meet, both are played at once.
const BEAT = 60 / 66, BARS = 4, D4 = 293.66;
// [beat, length, semitones from D]
const TUNE = [
  [0, 1.5, 0], [1.5, .5, 7], [2, 1, 5], [3, 1, 3], [4, 1.5, 5], [5.5, .5, 3], [6, 1, 0], [7, 1, -2],
  [8, 1.5, 0], [9.5, .5, 3], [10, 1, 5], [11, 1, 10], [12, 1.5, 7], [13.5, .5, 5], [14, 2, 7],
  [16, 1.5, 0], [17.5, .5, 7], [18, 1, 5], [19, 1, 3], [20, 1.5, 5], [21.5, .5, 3], [22, 1, 0], [23, 1, -2],
  [24, 1.5, 3], [25.5, .5, 5], [26, 1, 3], [27, 1, -2], [28, 4, 0],
];
const CHORDS = [[0, 3, 7], [-2, 2, 5], [3, 7, 10], [0, 3, 7], [0, 3, 7], [-2, 2, 5], [3, 7, 10], [0, 3, 7]];
const LOOP = CHORDS.length * 4;
const hz = n => D4 * 2 ** (n / 12);

export function score(ctx = new AudioContext()) {
  const out = ctx.createGain(), squash = ctx.createDynamicsCompressor();
  out.gain.value = 0;
  squash.threshold.value = -16; squash.ratio.value = 4; squash.attack.value = .01; squash.release.value = .3;
  out.connect(squash).connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const hiss = (loop = true) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = loop; return s; };
  const amp = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };

  // a big soft room
  const room = ctx.createConvolver(), len = ctx.sampleRate * 4.5, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += (Math.random() * 2 - 1 - lp) * (.55 - .45 * t); d[i] = lp * (1 - t) ** 3.2 * Math.min(1, i / 900); } }
  room.buffer = ir; room.connect(amp(1.1, out));

  const parts = { night: amp(0, out), noon: amp(0, out) }, sends = { night: amp(.75, room), noon: amp(.6, room) };
  parts.night.connect(sends.night); parts.noon.connect(sends.noon);

  function bell(to, f, t, v, long, bright) {
    // struck glass: a few partials that are not quite in tune, and a knock
    for (const [m, a, d] of [[1, 1, 1], [2.001, .32, .6], [3.01, .16 * bright, .35], [5.43, .10 * bright, .14]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), e = t + long * d;
      o.frequency.value = f * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + .006); g.gain.exponentialRampToValueAtTime(1e-4, e);
      o.connect(g).connect(to); o.start(t); o.stop(e + .02);
    }
  }
  function bow(to, f, t, v, long, dark) {
    const lp = filter('lowpass', f * (dark ? 2.2 : 3.6), .4, to), g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + long * .4); g.gain.setValueAtTime(v, t + long * .7); g.gain.linearRampToValueAtTime(0, t + long * 1.35);
    g.connect(lp);
    for (const c of [-6, 5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = c; o.connect(g); o.start(t); o.stop(t + long * 1.4); }
  }

  /* ── weather ── */
  const crickets = amp(0, out), cicadas = amp(0, out), ground = amp(0, out);
  { const s = hiss(), b = filter('bandpass', 4300, 26, crickets), g = ctx.createGain(), l = ctx.createOscillator(), a = ctx.createGain(); l.type = 'square'; l.frequency.value = 2.1; a.gain.value = .5; g.gain.value = .5; l.connect(a).connect(g.gain); s.connect(g).connect(b); s.start(); l.start(); }
  { const s = hiss(), b = filter('bandpass', 5600, 7, cicadas), g = ctx.createGain(), l = ctx.createOscillator(), a = ctx.createGain(); l.frequency.value = 38; a.gain.value = .45; g.gain.value = .55; l.connect(a).connect(g.gain); s.connect(g).connect(b); s.start(); l.start(); const sw = ctx.createOscillator(), sa = ctx.createGain(); sw.frequency.value = .11; sa.gain.value = .3; sw.connect(sa).connect(g.gain); sw.start(); }
  // the country moving: low noise, and two strings being leaned on
  const strain = filter('lowpass', 120, 1.2, ground); { const s = hiss(); s.playbackRate.value = .5; s.connect(strain); s.start(); }
  const lean = [0, 1].map(i => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(-24 + i * 7); const f = filter('lowpass', 180, 2, amp(.32, ground)); o.connect(f); o.start(); return [o, f]; });
  ground.connect(amp(.35, room));

  // The sun coming up a well, or going down one.
  function sunrise(up, t = ctx.currentTime) {
    const chord = up ? [-31, -19, -12, -7, -3, 0, 5, 9, 12] : [-24, -12, -5, 0, 3, 7, 10], to = amp(1, out);
    to.connect(amp(.9, room));
    chord.forEach((n, i) => bow(to, hz(n), t + i * .12, up ? .060 : .036, up ? 9 : 7, !up));
    if (!up) return;
    const s = hiss(), g = ctx.createGain(), b = filter('highpass', 3800, .3, g); g.connect(to);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.055, t + 3.2); g.gain.exponentialRampToValueAtTime(1e-4, t + 9); s.connect(b); s.start(t); s.stop(t + 9.1);
    [0, 5, 9, 12, 17, 21, 24].forEach((n, i) => bell(to, hz(n + 12), t + 2.6 + i * .13, .05, 5, 1));
  }

  /* ── the tune, a little ahead of time ── */
  let beat = 0, next = ctx.currentTime + .15, turn = 0;
  function play(b, t) {
    const i = b % LOOP, k = Math.floor(b / LOOP);
    if (i % 4 === 0) {
      const c = CHORDS[i / 4];
      c.forEach((n, j) => {
        bow(parts.night, hz(n - 12 - (j === 0 ? 12 : 0)), t, .042, BEAT * 4, true);
        bow(parts.noon, hz(-n - (j === 0 ? 5 : 0) - (j === 2 ? 12 : 0)), t, .030, BEAT * 4, false);
      });
    }
    // noon has a plucked figure under it, midnight only its own echo
    const c = CHORDS[Math.floor(i / 4)], q = [2, 1, 0, 1];
    for (let h = 0; h < 2; h++) bell(parts.noon, hz(-c[q[(i * 2 + h) % 4]] + 12), t + h * BEAT / 2, .035, 1.1, .2);
    for (const [at, l, n] of TUNE) if (at >= i && at < i + 1) {
      const w = t + (at - i) * BEAT;
      if (k % 3 !== 2 || at < 16) bell(parts.night, hz(n), w, .15, 1.6 + l, .5);
      if (k % 3 === 1) bell(parts.night, hz(n + 12), w + BEAT, .035, 1.4, .3);
      bell(parts.noon, hz(12 - n), w + BEAT * .5 * turn, .12, 1.2 + l, 1);
      if (k % 2) bell(parts.noon, hz(24 - n), w + BEAT * .5 * turn, .03, .9, 1);
    }
  }
  function ahead(until) { while (next < until) { play(beat++, next); next += BEAT; } }

  let was = null;
  // s: how bright it is here, how fast the ground is moving, whether the squares are together, and how high the sun stands over the listener's square
  return {
    ctx, sunrise, ahead,
    on(v) { if (v) ctx.resume(); if (next < ctx.currentTime) next = ctx.currentTime + .1; out.gain.setTargetAtTime(v ? 1.05 : 0, ctx.currentTime, v ? .6 : .15); },
    hear({ bright, moving, together, sun }) {
      const t = ctx.currentTime, set = (p, v, k = .8) => p.setTargetAtTime(v, t, k);
      turn = together > .5 ? 1 : 0;
      set(parts.night.gain, Math.max((1 - bright) * .9, together * .8)); set(parts.noon.gain, Math.max(bright * .8, together * .75));
      set(crickets.gain, .055 * (1 - bright)); set(cicadas.gain, .020 * bright);
      set(ground.gain, moving * .5, .5); set(strain.frequency, 90 + 260 * moving, .5);
      lean.forEach(([o, f], i) => { set(o.frequency, hz(-24 + i * 7 + moving * 1.5 * (i ? -1 : 1) * .1), 1); set(f.frequency, 120 + 420 * moving, .6); });
      if (sun != null) { const up = sun > 0; if (was != null && up !== was) sunrise(up); was = up; } else was = null;
      if (next < t) next = t + .1;
      ahead(t + .5);
    },
  };
}
