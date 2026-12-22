'use strict';
// Everything is synthesised. The music sits on one harmonic series (F sharp, 46.25 Hz), because that is
// all an alphorn can play.
JLT.Sound = (() => {
  const F0 = 46.25, S = { on: true };
  let ctx, bus, wet, last, white, brown, wind, rum, sub, hiss, stream, swellNodes, windG, mood = '', nextStep = 0, step = 0, birdAt = 0;
  const words = {}, plucks = {};
  const R = Math.random;

  function noiseBuf(sec, kind) {
    const b = ctx.createBuffer(1, sec * ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); let l = 0;
    for (let i = 0; i < d.length; i++) { const w = R() * 2 - 1; if (kind === 'brown') { l = (l + .02 * w) / 1.02; d[i] = l * 3.4; } else d[i] = w; }
    const n = ctx.sampleRate * .3 | 0; for (let i = 0; i < n; i++) { const a = i / n; d[i] = d[i] * Math.sqrt(a) + d[d.length - n + i] * Math.sqrt(1 - a); } // seamless loop
    b.loopEnd_ = sec - .3; return b;
  }
  function loop(buf, ...chain) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopEnd = buf.loopEnd_; let p = s; for (const n of chain) { p.connect(n); p = n; } s.start(0, R() * 2); return p; }
  const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filt = (type, f, q = .7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const to = (param, v, tc = .1) => param.setTargetAtTime(v, ctx.currentTime, tc);

  // The valley: a long tail and three clear echoes off the far side.
  function valley() {
    const sr = ctx.sampleRate, n = sr * 5.2 | 0, b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let l = 0;
      for (let i = 0; i < n; i++) { const t = i / sr, k = Math.min(.9, .16 + t * .22); l += (R() * 2 - 1 - l) * (1 - k); d[i] = l * Math.exp(-t * 1.25) * .5 * Math.min(1, t * 18); }
      for (const [t, g] of [[.62 + c * .013, .55], [1.27 + c * .021, .34], [2.18 - c * .017, .19]]) { let m = 0; const w = sr * .05 | 0; for (let i = 0; i < w; i++) { m += (R() * 2 - 1 - m) * .25; d[(t * sr | 0) + i] += m * g * Math.exp(-i / w * 4) * 3; } }
    }
    return b;
  }

  // Whispered words: noise through three moving resonances.
  function whisper(ph, shift) {
    const sr = ctx.sampleRate, tot = ph.reduce((a, p) => a + p[0], 0), n = tot * sr | 0, b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    const y1 = [0, 0, 0], y2 = [0, 0, 0]; let k = 0, t0 = 0, prev = ph[0], amp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr; while (k < ph.length - 1 && t > t0 + ph[k][0]) { t0 += ph[k][0]; prev = ph[k]; k++; }
      const cur = ph[k], a = Math.min(1, (t - t0) / Math.min(.035, cur[0])); const x = R() * 2 - 1; const wa = prev[1] + (cur[1] - prev[1]) * a; amp += (wa - amp) * .004; let s = 0;
      for (let j = 0; j < 3; j++) { const f = (prev[2 + j] + (cur[2 + j] - prev[2 + j]) * a) * shift, bw = 90 + f * .055, r = Math.exp(-Math.PI * bw / sr), c = 2 * r * Math.cos(2 * Math.PI * f / sr); const y = x * (1 - r) * [1, .8, .45][j] + c * y1[j] - r * r * y2[j]; y2[j] = y1[j]; y1[j] = y; s += y; }
      d[i] = s * amp;
    }
    let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] *= .8 / m * Math.min(1, (n - i) / 900);
    return b;
  }
  const SAY = {
    notme: [[.06, .25, 280, 1700, 2600], [.13, 1, 700, 1080, 2500], [.045, 0, 600, 1500, 2600], [.03, 1.1, 3600, 5000, 6600], [.08, .2, 270, 1150, 2200], [.25, .85, 300, 2300, 3050], [.08, 0, 300, 2300, 3050]],
    him: [[.08, .5, 420, 2000, 2700], [.12, .9, 430, 2000, 2650], [.16, .22, 260, 1100, 2200], [.08, 0, 260, 1100, 2200]],
    her: [[.08, .5, 520, 1500, 2500], [.28, .9, 530, 1380, 2450], [.1, 0, 530, 1380, 2450]],
    itwas: [[.07, .8, 420, 2000, 2650], [.03, 0, 420, 1900, 2650], [.025, 1, 3600, 5000, 6600], [.06, .35, 310, 720, 2300], [.12, 1, 680, 1100, 2500], [.12, .7, 4000, 5600, 7200], [.06, 0, 4000, 5600, 7200]],
  };

  function string(f) { // Karplus-Strong, plucked short
    const sr = ctx.sampleRate, n = sr * 1.5 | 0, b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), p = Math.round(sr / f), ring = new Float32Array(p); let l = 0;
    for (let i = 0; i < p; i++) { l += ((R() * 2 - 1) - l) * .42; ring[i] = l; }
    for (let i = 0; i < n; i++) { const a = i % p, v = (ring[a] + ring[(a + 1) % p]) * .5 * .989; d[i] = v * Math.min(1, i / 60) * Math.exp(-i / sr * 2.4); ring[a] = v; }
    return b;
  }

  S.start = () => {
    if (ctx) { ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ctx = S.ctx = new A();
    bus = gain(.9); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 14; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .28;
    last = gain(S.on ? 1 : 0); const soft = ctx.createWaveShaper(), curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; curve[i] = Math.tanh(x * 1.15) * .94; } soft.curve = curve; bus.connect(comp); comp.connect(soft); soft.connect(last); last.connect(ctx.destination); S.tap = soft;
    wet = gain(.55); const cv = ctx.createConvolver(); cv.normalize = true; cv.buffer = valley(); wet.connect(cv); cv.connect(bus);
    white = noiseBuf(4, 'white'); brown = noiseBuf(7, 'brown');
    windG = gain(0); wind = filt('bandpass', 420, .8); loop(white, wind, windG, bus); const w2 = gain(0); S.w2 = w2; loop(white, filt('bandpass', 1150, 5), w2, bus);
    rum = { f: filt('lowpass', 90), g: gain(0) }; loop(brown, rum.f, rum.g, bus); rum.g.connect(wet);
    sub = gain(0); loop(brown, filt('lowpass', 62, 1.1), sub, bus);
    hiss = { f: filt('bandpass', 2400, .4), g: gain(0) }; loop(white, hiss.f, hiss.g, bus);
    stream = gain(0); for (const [f, q] of [[620, 1.4], [1450, 2.2], [3100, 1.1]]) { const g = gain(.5); const bf = filt('bandpass', f, q); loop(white, bf, g, stream); const o = ctx.createOscillator(), og = gain(f * .22); o.frequency.value = .7 + R() * 2.3; o.connect(og); og.connect(bf.frequency); o.start(); } stream.connect(bus);
    // The swell: partials of the horn's fundamental, let in from the bottom up.
    swellNodes = [1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 20, 24].map((n, i) => { const g = gain(0), f = filt('lowpass', 300 + n * 95, .5), pan = ctx.createStereoPanner(); pan.pan.value = Math.sin(i * 2.4) * .6; for (const d of [-4, 5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = F0 * n; o.detune.value = d + R() * 3; o.connect(f); o.start(); } f.connect(g); g.connect(pan); pan.connect(bus); pan.connect(wet); return { g, n, i }; });
    for (const k in SAY) words[k] = [.98, 1.08, 1.18, 1.3, 1.42].map((s) => whisper(SAY[k], s));
    for (const f of [77.8, 233.1]) plucks[f] = string(f);
    ctx.resume();
  };

  S.mute = (m) => { S.on = !m; if (ctx) to(last.gain, m ? 0 : 1, .04); };

  const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
  function tone(f, t, a, d, peak, { type = 'sine', pan = 0, rev = .5, slide = 0 } = {}) {
    const o = ctx.createOscillator(), g = gain(0), p = ctx.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + a + d * .7);
    p.pan.value = pan; env(g, t, a, peak, d); o.connect(g); g.connect(p); p.connect(bus); if (rev) { const r = gain(rev); p.connect(r); r.connect(wet); } o.start(t); o.stop(t + a + d + .05);
  }
  function play(buf, t, vol, { rate = 1, pan = 0, rev = .3 } = {}) {
    const s = ctx.createBufferSource(), g = gain(vol), p = ctx.createStereoPanner(); s.buffer = buf; s.playbackRate.value = rate; p.pan.value = pan; s.connect(g); g.connect(p); p.connect(bus); if (rev) { const r = gain(rev); p.connect(r); r.connect(wet); } s.start(t);
  }
  const glass = (f, t, v, pan = 0) => { tone(f, t, .003, 2.2, v, { pan, rev: .7 }); tone(f * 2.756, t, .002, .9, v * .33, { pan, rev: .6 }); tone(f * 5.404, t, .001, .3, v * .16, { pan }); };

  // The weak layer gives way: heard late, because the mountain is two kilometres off.
  S.whumpf = (delay = 0) => { if (!ctx) return; const t = ctx.currentTime + delay; tone(74, t, .012, 1.3, .95, { slide: 31, rev: .9 }); tone(52, t + .09, .02, 1.7, .55, { slide: 27, rev: .5 }); const s = ctx.createBufferSource(), f = filt('lowpass', 240), g = gain(0); s.buffer = brown; env(g, t, .01, 1.1, .7); s.connect(f); f.connect(g); g.connect(bus); g.connect(wet); s.start(t, 1); s.stop(t + 1); };
  S.land = () => { if (ctx) glass(F0 * 48, ctx.currentTime + .01, .055, .15); };
  // Six arms, six notes. The number decides which.
  S.crystal = (id, big = 1) => { if (!ctx) return; const h = JLT.Crystal.hash, set = [16, 18, 20, 22, 24, 27, 30, 32, 36, 40], t = ctx.currentTime + .05; let gap = .085; for (let i = 0; i < 6; i++) { const n = set[Math.floor(h(id * 13 + i) * set.length)]; glass(F0 * n, t + i * gap, .075 * big, Math.sin(i * 1.05) * .6); } glass(F0 * 8, t, .06 * big); };
  S.whisper = (kind, vol = .3, pan = R() * 1.6 - .8, delay = 0) => { if (!ctx) return; const w = words[kind || ['notme', 'notme', 'notme', 'him', 'her', 'itwas'][R() * 6 | 0]]; play(w[R() * w.length | 0], ctx.currentTime + delay, vol, { rate: .92 + R() * .2, pan, rev: .35 }); };
  S.click = () => { if (ctx) play(plucks[233.1], ctx.currentTime, .22, { rate: 1, rev: .2 }); };
  S.knock = () => { if (!ctx) return; const t = ctx.currentTime; for (const d of [0, .34]) { tone(190, t + d, .002, .13, .5, { slide: 120, rev: .7 }); play(plucks[77.8], t + d, .35, { rate: 2.3, rev: .5 }); } };

  // An alphorn: ten harmonics that open as the player leans in, and only notes the pipe allows.
  S.horn = (notes, beat, vol = .2, delay = 0) => {
    if (!ctx) return 0; let t = ctx.currentTime + .05 + delay;
    for (const [n, len] of notes) {
      const d = len * beat, f = F0 * n, out = gain(0), lp = filt('lowpass', f * 2, .4); if (n) {
        lp.frequency.setValueAtTime(f * 1.3, t); lp.frequency.linearRampToValueAtTime(f * 4.6, t + Math.min(.28, d * .5)); lp.frequency.linearRampToValueAtTime(f * 2.4, t + d);
        out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(vol * .7, t + .07); out.gain.linearRampToValueAtTime(vol, t + d * .45); out.gain.setValueAtTime(vol, t + d * .62); out.gain.linearRampToValueAtTime(0, t + d * .97);
        for (let k = 1; k <= 9; k++) { const o = ctx.createOscillator(), g = gain([0, .9, 1, .72, .5, .34, .22, .15, .1, .06][k] * .3); o.frequency.setValueAtTime(f * k * .985, t); o.frequency.exponentialRampToValueAtTime(f * k, t + .07); o.connect(g); g.connect(lp); o.start(t); o.stop(t + d + .05); }
        const b = ctx.createBufferSource(), bg = gain(.02), bf = filt('bandpass', f * 3, 1.2); b.buffer = white; b.connect(bf); bf.connect(bg); bg.connect(lp); b.start(t, R()); b.stop(t + d);
        lp.connect(out); out.connect(bus); const r = gain(1.5); out.connect(r); r.connect(wet);
      }
      t += d;
    }
    return t - ctx.currentTime;
  };
  S.CALL = [[6, 1.4], [8, 1.4], [10, 2.6], [9, .8], [8, 3.4]];
  S.TUNE = [[6, 1], [8, 1.5], [9, .5], [10, 2], [9, 1], [8, 1], [6, 2.6], [0, .4], [8, 1], [10, 1], [12, 2], [11, 1], [10, 1], [9, 3], [0, .6], [12, 1.5], [10, .5], [9, 1], [8, 1], [10, 2], [6, 2], [8, 4.5]];

  function cowbell(t) { const f = 330 + 420 * R(), pan = R() * 1.8 - .9, v = .012 + .03 * R(), n = 1 + (R() * 4 | 0); for (let k = 0; k < n; k++) { const s = t + k * (.21 + .1 * R()); [[1, 1], [1.47, .7], [2.09, .55], [2.56, .4], [3.9, .22]].forEach(([r, g]) => tone(f * r, s, .002, .5 / r + .22, v * g, { pan, rev: .5 })); } }
  function bird(t) { const f = 2600 + 2400 * R(), pan = R() * 1.8 - .9, n = 2 + (R() * 6 | 0), up = R() < .5; for (let k = 0; k < n; k++) tone(f * (up ? 1 : 1.3), t + k * .11, .008, .06, .012, { slide: f * (up ? 1.35 : .95), pan, rev: .35 }); }

  // Inquiry: somebody on tiptoe. E flat minor with a flattened fifth, plucked.
  const BASS = [[0, 0], [3, 7], [6, 12], [8, 0], [10, 3], [12, 5], [13, 6], [14, 7]], TOP = [[2, 19], [5, 15], [7, 18], [11, 24], [15, 22]];
  S.mood = (m) => { if (m === mood) return; mood = m; nextStep = 0; step = 0; if (ctx) { to(stream.gain, m === 'spring' ? .055 : 0, 2.5); } };
  S.swell = (x, bright = 1) => { if (!ctx) return; for (const { g, n, i } of swellNodes) { const a = JLT.smooth(i / 15, i / 15 + .22, x * 1.05); to(g.gain, a * .052 / Math.pow(n, .32) * bright * (n === 1 ? .8 : 1), .5); } };

  // Once per frame. e: avalanche energy as heard, near: 0 far .. 1 on top of us, speed: how fast time is passing.
  S.frame = (dt, e, near, speed, air, time) => {
    if (!ctx) return; const v = Math.pow(JLT.clamp(e, 0, 1), .75) * Math.min(1.35, Math.sqrt(Math.abs(speed)));
    to(rum.g.gain, v * (.55 + 1.5 * near), .12); to(rum.f.frequency, 95 + 760 * near * near + 200 * v, .15); to(sub.gain, v * (.7 + 1.5 * near), .12); to(hiss.g.gain, v * near * near * .55, .08); to(hiss.f.frequency, 1500 + 2200 * near, .1);
    const gust = .55 + .45 * Math.sin(time * .23) * Math.sin(time * .117 + 2); to(windG.gain, air * .075 * gust, .6); to(wind.frequency, 330 + 260 * gust, .8); to(S.w2.gain, air * .010 * gust * gust, .8);
    const now = ctx.currentTime;
    if (mood === 'inquiry') {
      if (nextStep < now) nextStep = now + .1;
      while (nextStep < now + .25) {
        const s = step % 16, bar = step >> 4, base = [0, 0, 5, 0, -2, -2, 7, 0][bar % 8];
        if (bar % 4 !== 3 || s < 9) { for (const [k, n] of BASS) if (k === s) play(plucks[77.8], nextStep, .72, { rate: Math.pow(2, (n + base) / 12), rev: .16, pan: -.15 }); }
        if (bar % 2) for (const [k, n] of TOP) if (k === s && R() < .72) play(plucks[233.1], nextStep, .24, { rate: Math.pow(2, (n - 12 + base) / 12), rev: .45, pan: .35 });
        if (bar % 8 === 7 && s === 12) glass(F0 * 20, nextStep, .03, -.4);
        nextStep += step % 2 ? .118 : .172; step++;
      }
    } else if (mood === 'spring') {
      if (now > birdAt) { birdAt = now + .5 + R() * 1.6; (R() < .55 ? cowbell : bird)(now + .05); }
    }
  };
  return S;
})();
