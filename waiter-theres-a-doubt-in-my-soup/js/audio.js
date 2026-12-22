/* Every sound is made here: bubbles, plops, porcelain, slurping, and a voice gargled through broth. */
'use strict';
const Sound = (() => {
  let ctx, out, tone, wet, noise, bed, bedF, blowG, buzzG, buzzP, buzzO, last = -1, muted = false, ready = false;
  const now = () => ctx.currentTime;
  const R = (a, b) => a + Math.random() * (b - a);

  /* Accepts any BaseAudioContext, so it can be rendered offline. */
  function attach(c) {
    ctx = c; last = -1; out = ctx.createGain(); out.gain.value = muted ? 0 : .8;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 8; lim.attack.value = .003; lim.release.value = .2;
    tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 18000; const pre = ctx.createGain(); pre.gain.value = 3; tone.connect(pre); pre.connect(lim); lim.connect(out); out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // a small tiled room
    const len = ctx.sampleRate * .9 | 0, ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let ch = 0; ch < 2; ch++) { const b = ir.getChannelData(ch); for (let i = 0; i < len; i++) b[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (i < 300 ? .3 : 1); }
    const cv = ctx.createConvolver(); cv.buffer = ir; wet = ctx.createGain(); wet.gain.value = .22; wet.connect(cv); cv.connect(tone);
    // simmer
    const s = loop(); bedF = ctx.createBiquadFilter(); bedF.type = 'lowpass'; bedF.frequency.value = 160; bedF.Q.value = 1.5; bed = ctx.createGain(); bed.gain.value = 0; s.connect(bedF); bedF.connect(bed); bed.connect(tone);
    const b = loop(), bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 950; bf.Q.value = .6; blowG = ctx.createGain(); blowG.gain.value = 0; b.connect(bf); bf.connect(blowG); blowG.connect(tone);
    buzzO = ctx.createOscillator(); buzzO.type = 'sawtooth'; buzzO.frequency.value = 196; const zf = ctx.createBiquadFilter(); zf.type = 'bandpass'; zf.frequency.value = 900; zf.Q.value = .8; buzzG = ctx.createGain(); buzzG.gain.value = 0; buzzP = ctx.createStereoPanner(); buzzO.connect(zf); zf.connect(buzzG); buzzG.connect(buzzP); buzzP.connect(tone); buzzO.start();
    // fridge
    for (const [f, a] of [[50, .0022], [100, .0012], [151, .0006]]) { const o = ctx.createOscillator(), q = ctx.createGain(); o.frequency.value = f; q.gain.value = a; o.connect(q); q.connect(tone); o.start(); }
    ready = true;
  }
  function loop() { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(0, Math.random() * 2); return s; }
  function start() { if (!ctx) { try { attach(new (window.AudioContext || window.webkitAudioContext)()); } catch (e) { return; } } if (ctx.state === 'suspended' && ctx.resume) ctx.resume(); }
  function env(v, t, a, d) { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); return g; }
  function to(node, x = 0, w = .5) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-.8, Math.min(.8, x * .6)); node.connect(p); p.connect(tone); const s = ctx.createGain(); s.gain.value = w; p.connect(s); s.connect(wet); }

  /* A bubble rings like a tiny bell whose pitch climbs as it opens. */
  function blip(f, dur, vol, x, t = now(), rise = 1.7) { const o = ctx.createOscillator(), g = env(vol, t, .003, dur); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * rise, t + dur); o.connect(g); to(g, x); o.start(t); o.stop(t + dur + .05); }
  function hiss(f0, f1, q, dur, vol, x = 0, a = .005, type = 'bandpass', t = now()) { const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = env(vol, t, a, dur); s.connect(f); f.connect(g); to(g, x); s.start(t, Math.random() * 2, dur + a + .1); return g; }

  const E = {
    buzz(x, on) { const t = now(); buzzG.gain.setTargetAtTime(on * .045 / (1 + x * x * .25), t, .03); buzzP.pan.setTargetAtTime(Math.max(-1, Math.min(1, x * .35)), t, .03); buzzO.frequency.setTargetAtTime(190 + 14 * Math.sin(t * 9) + R(-4, 4), t, .02); },
    pop(size, x) { if (now() - last < .028) return; last = now(); blip(R(210, 330) / Math.max(.35, size), R(.05, .11), .07 + .07 * Math.min(1.6, size), x); },
    plop(size, x) { const t = now(); blip(R(300, 420) / size, .13, .16, x, t + .012, 2.3); blip(R(120, 160), .10, .16, x, t, .7); hiss(2600, 900, .8, .07, .07, x); },
    drip() { blip(R(900, 1500), .03, .03, R(-1, 1)); },
    clink(v = 1, x = 0) { const t = now(); [[2130, .16, .34], [3475, .09, .22], [5230, .05, .15], [7710, .03, .1]].forEach(([f, a, d]) => { const o = ctx.createOscillator(), g = env(a * v * .62, t, .001, d); o.frequency.value = f * R(.985, 1.015); o.connect(g); to(g, x, .8); o.start(t); o.stop(t + d + .05); }); },
    scoop() { hiss(500, 1500, 1.2, .22, .12, 0, .05); blip(190, .16, .14, 0, now() + .06, 1.9); },
    slurp() { const t = now(), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = 'bandpass'; f.Q.value = 3.2; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(3100, t + .55); g.gain.setValueAtTime(0, t);
      for (let i = 0; i < 17; i++) { g.gain.linearRampToValueAtTime(i % 2 ? .05 : .42 * Math.sin(Math.PI * (i + 1) / 18), t + .02 + i * .034); } g.gain.linearRampToValueAtTime(0, t + .64); s.connect(f); f.connect(g); to(g, .1, .3); s.start(t, Math.random()); s.stop(t + .7);
      blip(170, .11, .26, 0, t + .82, .55); blip(300, .06, .10, 0, t + .9, 1.8); },
    burst(x) { hiss(300, 1700, .7, .35, .10, x, .01); blip(R(70, 95), .30, .22, x, now(), .55); },
    boom() { blip(64, .9, .34, 0, now(), .5); hiss(180, 60, .6, .9, .34, 0, .01, 'lowpass'); },
    scald() { hiss(6500, 3200, .5, 1.5, .16, 0, .01, 'highpass'); hiss(2400, 900, 2.5, .5, .14, 0, .02); },
    pen() { hiss(R(3200, 5200), R(2600, 4200), 2, .045, .022, -.8, .008); },
    gold() { [220, 277.2, 329.6, 440, 554.4].forEach((f, i) => { const t = now() + i * .16, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.022, t + 1.6); g.gain.linearRampToValueAtTime(0, t + 7); o.connect(g); to(g, (i - 2) * .3, 1); o.start(t); o.stop(t + 7.2); }); },
  };

  /* Formant voice, AM'd by bubbles. Reads the soup's lines, badly. */
  const VOW = { A: [730, 1090, 2440], E: [530, 1840, 2480], I: [390, 1990, 2550], O: [570, 840, 2410], U: [440, 1020, 2240], Y: [390, 1800, 2500] };
  const NAS = { M: [250, 950, 2100], N: [260, 1400, 2300], L: [360, 1300, 2700], R: [420, 1250, 1600], W: [300, 700, 2200], G: [300, 1700, 2300], B: [250, 800, 2200], D: [300, 1700, 2600], V: [280, 1100, 2300], J: [300, 1900, 2500] };
  function say(text, o = {}) {
    if (!ready) return; const v = o.vol || .5, t0 = now() + .05, base = o.pitch || R(74, 88), rate = o.rate || .066; let t = t0;
    const src = ctx.createOscillator(); src.type = 'sawtooth'; const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); const mix = ctx.createGain(); mix.gain.value = 1;
    const F = [[1, 7], [.62, 10], [.22, 12]].map(([a, q]) => { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q; f.frequency.value = 500; const k = ctx.createGain(); k.gain.value = a; src.connect(f); f.connect(k); k.connect(mix); return f; });
    mix.connect(g); const garg = ctx.createGain(); garg.gain.value = .55; g.connect(garg); to(garg, 0, .5);
    const n = Math.max(1, text.length), end = t0 + n * rate + .15;
    for (let q = t0; q < end; q += R(.022, .048)) garg.gain.linearRampToValueAtTime(R(.10, 1), q); // the gargle
    const ask = /\?$/.test(text);
    [...text].forEach((c, i) => {
      const p = i / n, pitch = base * (1 + .10 * Math.sin(i * 1.3) - .16 * p + (ask ? .7 * Math.max(0, p - .7) / .3 : 0)); src.frequency.linearRampToValueAtTime(pitch, t + rate);
      const m = VOW[c] || NAS[c];
      if (m) { m.forEach((f, k) => F[k].frequency.setTargetAtTime(f * .84, t, .014)); g.gain.setTargetAtTime(v * (VOW[c] ? 1 : .5), t, .012); }
      else if (/[SZXCF]/.test(c)) { g.gain.setTargetAtTime(v * .05, t, .008); hiss(c === 'F' ? 3000 : 4200, 3800, 1.4, rate * 1.2, v * .13, 0, .012, 'bandpass', t); }
      else if (/[TKPQH]/.test(c)) { g.gain.setTargetAtTime(0, t, .006); hiss(c === 'T' ? 3200 : 1500, 900, 1.2, .03, v * .20, 0, .002, 'bandpass', t + rate * .4); }
      else g.gain.setTargetAtTime(0, t, .012);
      if (Math.random() < .5) blip(R(260, 620), .06, v * .10, R(-.4, .4), t); t += c === ' ' ? rate * .8 : rate;
    });
    g.gain.setTargetAtTime(0, t, .02); src.start(t0); src.stop(t + .3); return t - t0;
  }

  function update(heat, blow, slow) { if (!ready) return; const t = now(); bed.gain.setTargetAtTime(.010 + .20 * heat * heat, t, .2); bedF.frequency.setTargetAtTime(110 + 260 * heat, t, .2); blowG.gain.setTargetAtTime(blow * .055, t, .08); tone.frequency.setTargetAtTime(slow < .6 ? 420 : 18000, t, slow < .6 ? .05 : .15); }
  function mute(m) { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : .8, now(), .03); }
  const play = (n, ...a) => { if (ready && (ctx.state === 'running' || ctx.startRendering)) E[n](...a); };
  return { start, attach, play, say: (...a) => ready && (ctx.state === 'running' || ctx.startRendering) ? say(...a) : 0, update, mute, get muted() { return muted; } };
})();
