// The band, the sea, and the tannoy. Everything is synthesised; the story clock says which bar we are in.
const Sound = (() => {
  let ac = null, out, music, reverb, wetBus, outdoors, muffle, trem, noiseBuf, voiceBus, wanted = true;
  const f = m => 440 * Math.pow(2, (m - 69) / 12);

  // ---- the tune: a slow waltz of thirty-two bars. [midi, beats] ----
  const CH = { C: [48, 64, 67, 71, 76], C6: [48, 64, 67, 69, 74], Em: [52, 62, 67, 71, 76], Eo: [51, 63, 66, 69, 72], Dm: [50, 62, 65, 69, 72], G7: [43, 62, 65, 67, 71], A7: [45, 61, 64, 67, 70], Fm6: [41, 60, 65, 68, 74], CE: [40, 60, 64, 67, 71], F: [41, 60, 64, 65, 69], C7: [48, 58, 64, 67, 70], Fo: [42, 60, 63, 66, 69], CG: [43, 64, 67, 72, 76], D7: [38, 60, 62, 66, 69] };
  const CHORDS = 'C C6 Em Eo Dm G7 C A7 Dm Fm6 CE A7 Dm G7 C6 G7 F Fm6 Em A7 Dm G7 C C7 F Fo CG A7 D7 G7 C6 G7'.split(' ');
  const TUNE = [[[76, 2], [79, 1]], [[81, 2], [79, 1]], [[71, 1], [76, 1], [79, 1]], [[78, 3]], [[77, 2], [81, 1]], [[84, 2], [83, 1]], [[79, 3]], [[82, 1], [81, 1], [79, 1]], [[77, 2], [76, 1]], [[80, 2], [79, 1]], [[76, 2], [84, 1]], [[81, 1], [85, 1], [88, 1]], [[86, 3]], [[84, 1], [83, 1], [81, 1]], [[79, 3]], [],
    [[84, 2], [81, 1]], [[84, 2], [80, 1]], [[83, 3]], [[81, 1], [83, 1], [85, 1]], [[86, 2], [84, 1]], [[83, 2], [81, 1]], [[79, 3]], [[79, 1], [81, 1], [82, 1]], [[84, 2], [81, 1]], [[81, 1], [84, 1], [87, 1]], [[88, 3]], [[86, 1], [85, 1], [81, 1]], [[78, 1], [81, 1], [84, 1]], [[83, 2], [86, 1]], [[84, 3]], []];

  const env = (t, a, peak, d, bus) => { const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(bus); return g; };
  const osc = (type, fr, t, d, to, det = 0) => { const o = ac.createOscillator(); if (type.setPeriodicWave || typeof type !== 'string') o.setPeriodicWave(type); else o.type = type; o.frequency.value = fr; o.detune.value = det; o.connect(to); o.start(t); o.stop(t + d); return o; };
  const filt = (type, fr, q, to) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = fr; b.Q.value = q; b.connect(to); return b; };
  const hiss = (t, d, to, rate = 1) => { const n = ac.createBufferSource(); n.buffer = noiseBuf; n.playbackRate.value = rate; n.connect(to); n.start(t, Math.random() * 1.5, d); return n; };

  const P = {
    vibes(m, t, v, d = 2.4) { const g = env(t, .004, v, d, trem); osc('sine', f(m), t, d, g); const h = env(t, .002, v * .28, d * .35, trem); osc('sine', f(m) * 3.98, t, d * .4, h); },
    celesta(m, t, v) { const g = env(t, .003, v, 1.7, music); osc('sine', f(m), t, 1.8, g); const h = env(t, .002, v * .35, .6, music); osc('sine', f(m) * 3, t, .7, h); const k = env(t, .001, v * .12, .12, music); osc('sine', f(m) * 7.1, t, .15, k); },
    harp(m, t, v, d = 1.5) { const g = env(t, .003, v, d, music); osc('triangle', f(m), t, d, g); const h = env(t, .002, v * .4, d * .4, music); osc('sine', f(m) * 2.002, t, d * .5, h); },
    bass(m, t, v) { const g = env(t, .008, v, .75, music); osc('sine', f(m), t, .8, g); const h = env(t, .004, v * .35, .22, music); osc('triangle', f(m) * 2, t, .25, h); },
    chick(ms, t, v) { const b = filt('bandpass', 900, .5, music); ms.forEach(m => { const g = env(t, .004, v, .16, b); osc('sawtooth', f(m), t, .2, g); }); },
    brush(t, v, d = .09) { hiss(t, d + .1, filt('bandpass', 6500, .6, env(t, .012, v, d, music))); },
    strings(ms, t, d, v, bright = 1300) {
      const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(.5, d * .35)); g.gain.setValueAtTime(v, t + d - .1); g.gain.linearRampToValueAtTime(0, t + d + .55); g.connect(music); const b = filt('lowpass', bright, .3, g);
      const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 5.2; vg.gain.value = 7; vib.connect(vg); vib.start(t); vib.stop(t + d + .6);
      ms.forEach((m, i) => { for (const det of [-7, 6]) { const o = osc('sawtooth', f(m), t, d + .6, b, det + i); vg.connect(o.detune); } });
    },
    choir(ms, t, d, v) {
      const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .55); g.gain.setValueAtTime(v, t + d - .1); g.gain.linearRampToValueAtTime(0, t + d + .8); g.connect(music);
      const fs = [[430, 5, 1], [820, 7, .5], [2600, 9, .10]].map(([fr, q, a]) => { const k = ac.createGain(); k.gain.value = a; k.connect(g); return filt('bandpass', fr, q, k); });
      ms.forEach((m, i) => { const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 4.6 + i * .27; vg.gain.value = 11; vib.connect(vg); vib.start(t); vib.stop(t + d + .9); for (const det of [-5, 7]) { const o = osc('sawtooth', f(m), t, d + .9, fs[0], det); vg.connect(o.detune); o.connect(fs[1]); o.connect(fs[2]); } });
    },
    reed(m, t, d, v) { const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .06); g.gain.setValueAtTime(v * .85, t + d - .07); g.gain.linearRampToValueAtTime(0, t + d + .06); g.connect(music); const b = filt('lowpass', 1900, .4, g); const o = osc(P.wave ||= ac.createPeriodicWave(new Float32Array(10), new Float32Array([0, 1, .04, .42, .03, .2, .02, .08, .01, .04])), f(m), t, d + .1, b); const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 5; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(9, t + .5); vib.connect(vg); vg.connect(o.detune); vib.start(t); vib.stop(t + d + .1); },
    gliss(c, t, v, up = true, key = 0) { const N = 22, s = CH[c].slice(1).map(m => (m + key) % 12); let k = 0; for (let m = up ? 55 : 96; k < N; m += up ? 1 : -1) if (s.includes(m % 12) || s.includes((m + 5) % 12) && m % 2) { P.harp(m, t + k * .034, v * (.5 + .5 * k / N), 1.1); k++; } },
    swell(t, d, v) { const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d); g.gain.exponentialRampToValueAtTime(.0001, t + d + 2.2); g.connect(music); hiss(t, 2, filt('highpass', 5200, .4, g), .8); const n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.connect(filt('highpass', 6200, .4, g)); n.start(t); n.stop(t + d + 2.3); },
    timp(m, t, v) { const g = env(t, .004, v, 1.3, music), o = osc('sine', f(m) * 1.25, t, 1.4, g); o.frequency.exponentialRampToValueAtTime(f(m), t + .05); hiss(t, .08, filt('lowpass', 400, .5, env(t, .001, v * .6, .06, music))); },
  };

  /** One bar of the arrangement. b: bar of the story, t: when. */
  function playBar(b, t) {
    const q = BAR / 3, A = Story.act(b), k = b - A.start, i = ((A.tune ?? 0) + k) % 32, name = CHORDS[i], key = A.name === 'gala' && k >= 40 ? 1 : 0, c = CH[name].map(m => m + key), tune = TUNE[i], sing = (fn, o = 0) => { let at = 0; for (const [m, d] of tune) { fn(m + key + o, t + at * q, d * q); at += d; } };
    const last = b === A.start + A.bars - 1;
    if (A.name === 'title') { if (k % 2 === 0) c.slice(1).forEach((m, j) => P.harp(m, t + j * q * .75, .035, 2.4)); if (k > 1) sing((m, at) => P.vibes(m, at, .055)); if (k > 1) P.strings(c.slice(1, 4), t, BAR, .006, 800); }
    if (A.name === 'lengths') { sing((m, at) => P.vibes(m, at, .075)); P.bass(c[0], t, .12); P.chick(c.slice(1, 4), t + q, .010); P.chick(c.slice(1, 4), t + 2 * q, .008); P.brush(t + q, .010); P.brush(t + 2 * q, .007); if (k >= 8) P.strings(c.slice(1), t, BAR, .0075, 1000); if (k >= 16) c.slice(1).forEach((m, j) => P.harp(m + 12, t + j * q * .5 + q, .018)); }
    if (A.name === 'crowd') { sing((m, at, d) => P.reed(m - 12, at, d * .82, .042)); if (k >= 8) sing((m, at) => P.celesta(m + 12, at, .018)); P.bass(c[0], t, .15); if (i % 2) P.bass(c[0] + 7, t + 2 * q, .06); for (const j of [1, 2]) { P.chick(c.slice(1), t + j * q, .013); P.brush(t + j * q, .016); } P.brush(t + 2.5 * q, .006, .05); if (k >= 14) P.strings(c.slice(1).map(m => m + 12), t, BAR, .0045, 1700); if (last) P.swell(t - .2, BAR, .03); }
    if (A.name === 'gala') {
      if (k < 2) { if (k === 0) { P.timp(43, t, .22); for (let j = 0; j < 9; j++) P.timp(43, t + j * q / 3, .05 + j * .012); } if (k === 1) { P.gliss('G7', t, .05); P.swell(t, BAR, .05); } return; }
      const wet = k >= 18 && k < 33, big = k >= 34, end = k >= 47;
      if (end) { if (k === 47) { P.swell(t, BAR * .5, .09); P.strings(c.slice(1), t, BAR, .02, 2600); P.gliss('G7', t, .05, true, 1); } if (k === 48) { P.timp(36, t, .3); [48, 60, 64, 67, 72, 76, 79, 84].forEach(m => P.vibes(m + key, t, .04, 4)); P.strings([60, 64, 67, 72, 76].map(m => m + key), t, BAR * 1.6, .02, 2400); P.choir([64, 67, 72].map(m => m + key), t, BAR * 1.6, .06); } return; }
      sing((m, at, d) => { P.strings(big ? [m, m - 12, m + 12] : [m, m - 12], at, d, wet ? .010 : .017, wet ? 1100 : 2600); P.vibes(m, at, .05); });
      P.bass(c[0], t, .18); P.bass(c[0] + (i % 2 ? 7 : 12) - 12 + 12, t + 2 * q, .05);
      if (wet) { P.choir(c.slice(2), t, BAR, .055); for (let j = 0; j < 6; j++) P.harp(c[1 + j % 4] + (j > 3 ? 24 : 12), t + j * q / 2, .024, 1.8); }
      else { for (const j of [1, 2]) { P.chick(c.slice(1), t + j * q, .012); P.brush(t + j * q, .018); } P.strings(c.slice(1), t, BAR, .008, 1500); if (big) { P.choir(c.slice(1, 4).map(m => m + 12), t, BAR, .035); P.timp(c[0] % 12 + 36, t, .09); } }
      if (Story.changes.includes(b + 1)) { P.gliss(CHORDS[(i + 1) % 32], t + q * 1.2, .04, i % 2 === 0, k >= 39 ? 1 : 0); if (big) P.swell(t, BAR, .04); }
    }
    if (A.name === 'golden') { if (k > 0) { P.strings(c.slice(1), t, BAR, .011, 900); sing((m, at, d) => P.reed(m - 12, at, d * .95, .036)); if (k % 2) P.harp(c[0] + 12, t, .04, 2.5); P.bass(c[0], t, .08); } }
    if (A.name === 'night') {
      if (k < 4) return; const u = k - 4, full = u >= 14, hush = u < 6;
      sing((m, at) => P.celesta(m, at, hush ? .05 : .04)); P.choir(hush ? [c[1], c[3]] : c.slice(1, 4), t, BAR, hush ? .025 : .055); P.bass(c[0], t, .09);
      if (!hush) { c.slice(1).forEach((m, j) => P.harp(m + 12, t + j * q * .7, .022, 2.2)); P.strings(c.slice(1), t, BAR, .009, 1100); }
      if (full) { sing((m, at, d) => P.strings([m, m - 12], at, d, .013, 2000)); P.timp(c[0] % 12 + 36, t, .06); if (Story.changes.includes(b + 1)) P.gliss(CHORDS[(i + 1) % 32], t + q * 1.2, .032); }
    }
    if (A.name === 'goodnight') { if (k < 7) { const v = [.05, .045, .04, .035, .03, .025, .02][k]; const e = [CH.F, CH.Fm6, CH.CE, CH.A7, CH.Dm, CH.G7, CH.C6][k], mel = [[84, 81], [84, 80], [83], [81, 79], [77, 76], [74, 71], [72]][k]; mel.forEach((m, j) => P.celesta(m, t + j * q * 1.5, v)); P.strings(e.slice(1), t, BAR, .009 * v / .03 * .8, 800); } }
  }

  // ---- the tannoy ----
  const VOW = { a: [740, 1250], e: [520, 1850], i: [340, 2200], o: [500, 920], u: [360, 1150], y: [340, 2100] };
  /** Speaks like a tannoy: you get the tune of the sentence and have to read the rest. Returns [seconds before it starts, seconds]. */
  function say(text, chime) {
    const syl = []; for (const w of text.split(' ')) { const v = w.toLowerCase().match(/[aeiouy]+/g) || ['a']; if (v.length > 1 && /[^l]e[.,]?$/.test(w.toLowerCase())) v.pop(); v.forEach((x, i) => syl.push({ v: x[0], end: i === v.length - 1, stop: i === v.length - 1 && /[.,:?]$/.test(w), hard: /[tkspc]/i.test(w[0]) && i === 0 })); }
    const lead = chime ? 1.25 : .15; let at = 0; const L = syl.map((s, i) => { const o = at; at += .155 + (s.end ? .035 : 0) + (s.stop ? .30 : 0); return o; });
    if (ac && ac.state === 'running') {
      const t0 = ac.currentTime + .05; if (chime) [[76, 0], [72, .42]].forEach(([m, d]) => { const g = env(t0 + d, .004, .10, 1.3, voiceBus); osc('sine', f(m), t0 + d, 1.4, g); osc('sine', f(m) * 2.01, t0 + d, .5, env(t0 + d, .003, .03, .4, voiceBus)); });
      const src = ac.createOscillator(), g = ac.createGain(), a = filt('bandpass', 600, 5, g), b = filt('bandpass', 1500, 7, g); src.type = 'sawtooth'; src.connect(a); src.connect(b); g.connect(voiceBus); g.gain.setValueAtTime(0, t0); src.start(t0); src.stop(t0 + lead + at + .4);
      syl.forEach((s, i) => { const t = t0 + lead + L[i], u = i / syl.length, [x, y] = VOW[s.v] || VOW.a; const hz = 172 * (1.10 - .22 * u) * (1 + .09 * Math.sin(i * 2.1 + text.length)) * (s.stop ? .86 : 1);
        src.frequency.setTargetAtTime(hz, t, .03); a.frequency.setTargetAtTime(x, t, .025); b.frequency.setTargetAtTime(y, t, .025); g.gain.setTargetAtTime(.34, t + .012, .016); g.gain.setTargetAtTime(s.stop ? 0 : .06, t + .115, .025); if (s.hard) hiss(t - .02, .05, filt('bandpass', 3000, 1, env(t - .02, .004, .10, .04, voiceBus))); });
      g.gain.setTargetAtTime(0, t0 + lead + at, .05);
    }
    return [lead, at];
  }

  function build() {
    ac = new (window.AudioContext || window.webkitAudioContext)(); const n = ac.sampleRate * 2; noiseBuf = ac.createBuffer(1, n, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    out = ac.createGain(); out.gain.value = 0; const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3.5; comp.connect(out); out.connect(ac.destination);
    muffle = filt('lowpass', 19000, .5, comp);
    const ir = ac.createBuffer(2, ac.sampleRate * 3.2, ac.sampleRate); for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); let lp = 0; for (let i = 0; i < b.length; i++) { const t = i / ac.sampleRate; lp += ((Math.random() * 2 - 1) - lp) * mix(.75, .12, Math.min(1, t / 2.2)); b[i] = lp * Math.exp(-t * 1.75) * Math.min(1, t * 90); } }
    reverb = ac.createConvolver(); reverb.buffer = ir; wetBus = ac.createGain(); wetBus.gain.value = .55; reverb.connect(wetBus); wetBus.connect(muffle);
    music = ac.createGain(); music.gain.value = 1.5; music.connect(muffle); music.connect(reverb);
    trem = ac.createGain(); trem.gain.value = .85; trem.connect(music); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.4; lg.gain.value = .15; l.connect(lg); lg.connect(trem.gain); l.start();
    // the horn, and its echo off the changing rooms
    voiceBus = ac.createGain(); const h1 = filt('highpass', 420, .7, comp), h2 = filt('lowpass', 2900, 1.2, h1), sh = ac.createWaveShaper(), curve = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 2.6) * .55; } sh.curve = curve; sh.connect(h2); voiceBus.connect(sh);
    for (const [dt, g] of [[.17, .30], [.31, .17], [.52, .08]]) { const e = ac.createDelay(1), eg = ac.createGain(); e.delayTime.value = dt; eg.gain.value = g; h2.connect(e); e.connect(eg); eg.connect(filt('lowpass', 1500, .5, comp)); eg.connect(reverb); }
    // the sea, and the pool lapping at its edge
    outdoors = ac.createGain(); outdoors.gain.value = 1; outdoors.connect(comp);
    const loop = (rate, to) => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(); };
    for (const [fr, v, r, lf] of [[420, .030, .5, .11], [900, .014, .7, .073]]) { const g = ac.createGain(); g.gain.value = v; g.connect(outdoors); loop(r, filt('lowpass', fr, .4, g)); const o = ac.createOscillator(), og = ac.createGain(); o.frequency.value = lf; og.gain.value = v * .6; o.connect(og); og.connect(g.gain); o.start(); }
  }
  let nextBar = 0, clock = null, gull = 0;
  return {
    get wanted() { return wanted; }, get running() { return !!ac && ac.state === 'running'; }, say,
    /** The story's own time while the band is playing, or null. */
    time() { return this.running && clock ? clock.s + (ac.currentTime - clock.t) : null; },
    /** Must first be called from a click or a key. */
    async wake(s) { if (!ac) { try { build(); } catch { return; } } if (ac.state !== 'running') await ac.resume(); this.seek(s); out.gain.setTargetAtTime(wanted ? 1.2 : 0, ac.currentTime, .25); },
    seek(s) { if (!ac) return; clock = { s, t: ac.currentTime }; nextBar = Math.ceil(s / BAR - .02); const m = ac.createGain(); m.gain.value = 1.5; m.connect(muffle); m.connect(reverb); const old = music; old.gain.setTargetAtTime(0, ac.currentTime, .12); setTimeout(() => old.disconnect(), 1500); music = m; trem.disconnect(); trem.connect(music); },
    sleep() { if (ac) { ac.suspend(); } },
    mute(m) { wanted = !m; if (ac) out.gain.setTargetAtTime(m ? 0 : 1.2, ac.currentTime, .1); },
    tick(s, under, hour) {
      if (!this.running || !clock) return;
      while (nextBar * BAR < s + .45) { const t = clock.t + nextBar * BAR - clock.s; if (t > ac.currentTime - .05) playBar(nextBar % Story.bars, Math.max(t, ac.currentTime)); nextBar++; }
      muffle.frequency.setTargetAtTime(under ? 620 : 19000, ac.currentTime, .09); outdoors.gain.setTargetAtTime(under ? .06 : 1, ac.currentTime, .08);
      if (hour < 20.8 && !under && s > gull) { gull = s + 7 + Math.random() * 11; const n = 2 + Math.floor(Math.random() * 3), p = .4 + Math.random() * .6; for (let i = 0; i < n; i++) { const t = ac.currentTime + i * .34, g = env(t, .04, .011 * p, .26, outdoors), o = osc('sawtooth', 1250, t, .32, filt('bandpass', 2300, 2.5, g)); o.frequency.setValueAtTime(980, t); o.frequency.linearRampToValueAtTime(1580, t + .07); o.frequency.exponentialRampToValueAtTime(860, t + .3); g.connect(reverb); } }
    },
    /** A wet note in the chord of the moment. */
    drip(s, x, v = 1) { if (!this.running) return; const b = Math.floor(s / BAR) % Story.bars, A = Story.act(b), c = CH[CHORDS[((A.tune ?? 0) + b - A.start) % 32]], m = c[1 + Math.floor(x * 3.99)] + 24, t = ac.currentTime, g = env(t, .003, .035 * v, .22, music), o = osc('sine', f(m) * .8, t, .3, g); o.frequency.exponentialRampToValueAtTime(f(m), t + .05); },
    splash(v = 1) { if (!this.running) return; const t = ac.currentTime; hiss(t, 1.2, filt('bandpass', 1300, .5, env(t, .008, .30 * v, .55, muffle)), .8); hiss(t + .08, 1.4, filt('highpass', 2600, .4, env(t + .08, .05, .10 * v, .9, muffle))); const o = osc('sine', 190, t, .4, env(t, .004, .32 * v, .28, muffle)); o.frequency.exponentialRampToValueAtTime(55, t + .22); for (let i = 0; i < 9; i++) { const u = t + .18 + Math.random() * .8, h = 420 + Math.random() * 900, b = osc('sine', h, u, .09, env(u, .004, .035 * v, .06, muffle)); b.frequency.exponentialRampToValueAtTime(h * 1.7, u + .06); } },
    bubbles() { if (!this.running) return; const t = ac.currentTime; for (let i = 0; i < 22; i++) { const u = t + Math.random() ** 1.6 * 1.6, h = 180 + Math.random() * 420, b = osc('sine', h, u, .13, env(u, .008, .07, .08, muffle)); b.frequency.exponentialRampToValueAtTime(h * 1.9, u + .1); } },
    clunk() { if (!this.running) return; const t = ac.currentTime; const o = osc('sine', 95, t, .4, env(t, .002, .5, .25, music)); o.frequency.exponentialRampToValueAtTime(42, t + .2); hiss(t, .1, filt('bandpass', 1800, 1.2, env(t, .001, .35, .05, music))); hiss(t + .05, .1, filt('bandpass', 900, 2, env(t + .05, .001, .2, .06, music))); },
  };
})();
