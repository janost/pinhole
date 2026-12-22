// Everything heard is synthesised here. Winter sits on a bare D; each stretch of rune adds a bell,
// and summer leaks in through a low-pass that opens with the ice.
'use strict';

const Sound = (() => {
  let ac, out, wet, dry, on = false, muted = false, noise, N = {}, chordT = 0, chordI = 0, larkT = 2, pingT = 3, season = 'winter', hushT = 0;
  const midi = (m) => 440 * 2 ** ((m - 69) / 12);
  const SCALE = [50, 57, 62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88, 90];
  const CHORDS = [[38, 57, 62, 66, 69, 76], [35, 54, 62, 66, 69, 73], [43, 55, 59, 62, 66, 69], [45, 57, 61, 64, 71, 73], [38, 54, 62, 64, 69, 78], [40, 55, 59, 64, 66, 71], [43, 57, 59, 62, 66, 74], [45, 57, 62, 64, 69, 71]];
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filt = (type, f, q, to) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const pan = (p, to) => { const s = ac.createStereoPanner(); s.pan.value = p; s.connect(to); return s; };
  const src = (to, rate = 1, loop = true) => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = loop; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * 3); return s; };
  const osc = (type, f, to, t0, t1) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(t0 ?? ac.currentTime); if (t1) o.stop(t1); return o; };
  const ramp = (p, v, tc) => p.setTargetAtTime(v, ac.currentTime, tc);
  const send = (g, amt) => { g.connect(dry); const w = gain(amt, wet); g.connect(w); };

  function start() {
    if (ac) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC(); const sr = ac.sampleRate;
    out = gain(.0001); const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 8; comp.attack.value = .002; out.connect(comp); const clip = ac.createWaveShaper(); clip.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 1.15) * .86); comp.connect(gain(.8, clip)); clip.connect(ac.destination);
    document.addEventListener('visibilitychange', () => (document.hidden ? ac.suspend() : ac.resume())); out.gain.setTargetAtTime(.85, ac.currentTime, .6);
    dry = gain(1, out);
    noise = ac.createBuffer(2, sr * 4, sr); for (let c = 0; c < 2; c++) { const d = noise.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const ir = ac.createBuffer(2, sr * 5, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, a = .12 + .8 * Math.exp(-t * 1.6); lp += (Math.random() * 2 - 1 - lp) * a; d[i] = lp * Math.exp(-t * 1.15) * Math.min(1, t * 60); } }
    const cv = ac.createConvolver(); cv.buffer = ir; const wo = gain(.85, out); cv.connect(wo); wet = gain(1, cv);

    // engine: a slow pulse train through a couple of body resonances
    N.eng = gain(0, filt('highpass', 46, .7, dry)); const ebody = filt('lowpass', 240, 1.2, N.eng), epk = filt('peaking', 92, 1.4, ebody); epk.gain.value = 9; N.engLP = ebody;
    N.e1 = osc('sawtooth', 32, gain(.5, epk)); N.e2 = osc('square', 16, gain(.28, epk)); N.e3 = osc('sawtooth', 64.4, gain(.20, epk));
    N.engN = gain(.0, filt('bandpass', 420, .7, dry)); src(N.engN, .6);
    // wind
    N.wind = gain(0, dry); N.windF = filt('bandpass', 420, 1.1, N.wind); src(N.windF, .7); const wh = filt('bandpass', 1150, 9, gain(.35, N.wind)); src(wh, .9); N.wh = wh;
    // salt hitting ice
    N.salt = gain(0, dry); const sbuf = ac.createBuffer(2, sr * 2, sr); for (let c = 0; c < 2; c++) { const d = sbuf.getChannelData(c); for (let k = 0; k < 2600; k++) { const p = Math.floor(Math.random() * (d.length - 200)), a = Math.random() ** 3, l = 20 + Math.random() * 120; for (let i = 0; i < l; i++) d[p + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / l * 5); } }
    const ss = ac.createBufferSource(); ss.buffer = sbuf; ss.loop = true; const sh = filt('highpass', 2400, .7, N.salt); ss.connect(sh); ss.start();
    // water under the hull
    N.water = gain(0, dry); const wf = filt('lowpass', 900, .8, N.water); src(wf, .5);
    // winter drone
    N.drone = gain(0); send(N.drone, .5); const dl = filt('lowpass', 320, .6, N.drone); for (const [f, g] of [[midi(26), .5], [midi(38) * 1.002, .30], [midi(45), .16], [midi(45) * .997, .16]]) osc('sawtooth', f, gain(g * .32, dl)); N.droneF = dl;
    // summer, heard through the ice
    N.sum = gain(0); send(N.sum, .7); N.sumF = filt('lowpass', 260, .5, N.sum);
    on = true;
  }

  // One chord of the pad: detuned voices with slow swells.
  function chord(notes, len, vel) {
    const t = ac.currentTime; notes.forEach((m, i) => { const g = gain(0, pan((i / (notes.length - 1) - .5) * 1.1, N.sumF)), v = vel * (i ? .078 : .10); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + len * .3 + i * .08); g.gain.setTargetAtTime(0, t + len * .85, len * .22);
      for (const d of [-1, 1]) osc(i ? 'sawtooth' : 'triangle', midi(m) * (1 + d * .0021), g, t, t + len * 2.1); });
  }
  function bell(f, vel, p = 0, dec = 2.4, amt = .8) {
    const t = ac.currentTime, g = gain(0, null), pn = pan(p, dry); g.connect(pn); const w = gain(amt, wet); g.connect(w);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + dec);
    const m = osc('sine', f * 2.76, gain(f * 1.4, null), t, t + dec), mg = gain(f * .9); m.disconnect(); m.connect(mg); mg.gain.setTargetAtTime(0, t, .12); const c = osc('sine', f, g, t, t + dec); mg.connect(c.frequency); osc('sine', f * 2.003, gain(.25, g), t, t + dec);
  }
  // Lake ice really does this: high frequencies outrun low ones, so a crack arrives as a falling chirp.
  function ping(vel = .2, p = Math.random() * 1.6 - .8, lo = 140 + Math.random() * 120) {
    const t = ac.currentTime, len = .22 + Math.random() * .25, g = gain(0); g.connect(pan(p, dry)); g.connect(gain(1.1, wet));
    const o = osc('sine', 5200, g, t, t + len + .3); o.frequency.setValueAtTime(5200, t); o.frequency.exponentialRampToValueAtTime(lo * 2.4, t + len * .28); o.frequency.exponentialRampToValueAtTime(lo, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + len + .25);
  }
  function burst(type, f0, f1, len, vel, q = .7, rate = 1, amt = .4) { const t = ac.currentTime, g = gain(0); send(g, amt); const f = filt(type, f0, q, g); f.frequency.exponentialRampToValueAtTime(f1, t + len); const s = src(f, rate, true); s.stop(t + len + .1); g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); }
  function lark() { // a skylark, more or less: quick warbles on a wandering pitch
    const t = ac.currentTime, p = Math.random() * 1.8 - .9, g = gain(0, filt('highpass', 1500, .5, pan(p, dry))); g.connect(gain(.5, wet)); const n = 8 + Math.floor(Math.random() * 14), base = 2600 + Math.random() * 1500, o = osc('sine', base, g, t, t + n * .085 + .2); let k = t;
    for (let i = 0; i < n; i++) { const f = base * (1 + (Math.random() - .5) * .5), d = .045 + Math.random() * .05; o.frequency.setValueAtTime(f, k); o.frequency.exponentialRampToValueAtTime(f * (Math.random() < .5 ? 1.35 : .75), k + d); g.gain.setValueAtTime(0, k); g.gain.linearRampToValueAtTime(.016 + Math.random() * .014, k + d * .4); g.gain.linearRampToValueAtTime(0, k + d); k += d + .012; }
  }

  let lastFrame = 0;
  const api = {
    start, mute() { muted = !muted; if (on) ramp(out.gain, muted ? 0 : .85, .08); },
    horn() { if (!on) return; const t = ac.currentTime, g = gain(0); send(g, .7); const f = filt('lowpass', 1500, .8, g); for (const n of [50, 54, 57]) for (const d of [.998, 1.003]) osc('sawtooth', midi(n) * d, f, t, t + 1.3); g.gain.linearRampToValueAtTime(.09, t + .05); g.gain.setValueAtTime(.09, t + .7); g.gain.exponentialRampToValueAtTime(.0001, t + 1.2); if (season === 'winter') setTimeout(() => ping(.16), 420); },
    // height on the rune picks the pitch, so every rune has its own tune
    note(h, p, prog) { if (!on) return; const i = Math.round(clamp(h) * (SCALE.length - 5)) + (Math.random() < .25 ? 2 : 0); bell(midi(SCALE[clamp(i, 0, SCALE.length - 1)] + 12), .10 + prog * .05, p * .7); if (Math.random() < .12) ping(.10, p); },
    rise(T) { if (!on) return; season = 'rite'; const t = ac.currentTime; [0, .25, .7].forEach((d, i) => setTimeout(() => ping(.3, i - 1, 90), d * 1000)); burst('lowpass', 300, 60, 1.8, .7, .8, .35);
      const g = gain(0); send(g, .8); g.gain.linearRampToValueAtTime(.16, t + T - .6); g.gain.setTargetAtTime(0, t + T - .1, .03); const f = filt('lowpass', 300, 1, g); f.frequency.exponentialRampToValueAtTime(5200, t + T - .2); for (const m of [38, 45, 50, 57, 62, 64, 69]) for (const d of [.997, 1.003]) { const o = osc('sawtooth', midi(m) * d, gain(.16, f), t, t + T + .4); o.detune.setValueAtTime(-20, t); o.detune.linearRampToValueAtTime(0, t + 7); }
      for (let i = 0; i < 30; i++) setTimeout(() => on && season === 'rite' && bell(midi(SCALE[5 + i % 9] + 12), .03 + i * .002, Math.sin(i * 2.4) * .8, 1.6), 1300 + i * 230); },
    hush() { if (!on) return; hushT = 1.2; },
    impact() { if (!on) return; const t = ac.currentTime; hushT = 0; const g = gain(0); send(g, .3); const o = osc('sine', 120, g, t, t + 2.4); o.frequency.exponentialRampToValueAtTime(27, t + 1.1); g.gain.setValueAtTime(.8, t); g.gain.exponentialRampToValueAtTime(.0001, t + 2.3); burst('lowpass', 7000, 180, 1.5, .85, .5, 1, .8); burst('highpass', 1800, 5200, .9, .5, .6, 1.2, .9); for (let i = 0; i < 9; i++) setTimeout(() => ping(.26 - i * .02), i * 45); for (let i = 0; i < 34; i++) setTimeout(() => bell(1500 + Math.random() * 4600, .012 + Math.random() * .02, Math.random() * 1.8 - .9, .5 + Math.random() * .8), 80 + Math.random() * 1900); },
    summer() { if (!on) return; season = 'summer'; burst('lowpass', 500, 4000, .7, .5, .8, .6); const vow = [50, 57, 62, 66, 69, 74, 76, 81]; chordT = 0; chordI = 0; const t = ac.currentTime, g = gain(0); send(g, 1); const f = filt('lowpass', 900, .5, g); f.frequency.linearRampToValueAtTime(4200, t + 2); f.frequency.linearRampToValueAtTime(700, t + 9); g.gain.linearRampToValueAtTime(.15, t + .7); g.gain.setTargetAtTime(0, t + 5, 2); for (const m of vow) for (const d of [.9965, 1, 1.0035]) osc('sawtooth', midi(m) * d, gain(.09, f), t, t + 13); },
    splash() { if (!on) return; burst('lowpass', 2600, 240, 1.7, .9, .4, .8, .35); burst('bandpass', 500, 160, .9, .7, .8, .5, .3); setTimeout(() => burst('highpass', 2500, 1800, 2.0, .16, .4, 1, .4), 250); },
    dusk() { season = 'dusk'; }, winter() { season = 'winter'; },
    frame(s) {
      if (!on) return; const t = ac.currentTime, dt = Math.min(.1, t - lastFrame); lastFrame = t; hushT = Math.max(0, hushT - dt);
      const w = s.winter, sp = s.speed, f = 27 + sp * 1.9 + Math.max(0, s.gas) * 5, air = s.phase === 'rite' || s.phase === 'flight', q = hushT > 0 ? .05 : 1;
      ramp(N.e1.frequency, f * s.rate, .12); ramp(N.e2.frequency, f * .5 * s.rate, .12); ramp(N.e3.frequency, f * 2.01 * s.rate, .12); ramp(N.engLP.frequency, 170 + sp * 22 + Math.max(0, s.gas) * 90, .15); ramp(N.eng.gain, (air ? .03 : (.085 + sp * .0024) * (.55 + .45 * w)) * q, .15); ramp(N.engN.gain, (air ? 0 : .012 + sp * .0016) * q, .2);
      ramp(N.wind.gain, (.05 * w + (air ? .07 : 0) + .012) * q * (.8 + .5 * Math.sin(t * .37) * Math.sin(t * .23)), .3); ramp(N.windF.frequency, 380 + 180 * Math.sin(t * .31) + (air ? 500 : 0), .4); ramp(N.wh.frequency, 1050 + 320 * Math.sin(t * .19), .5);
      ramp(N.salt.gain, s.salt * .22, .1); ramp(N.water.gain, w < .5 && !air ? .03 + sp * .006 : 0, .2); ramp(N.drone.gain, (season === 'winter' ? .30 : season === 'dusk' ? .16 : 0) * q, 1.2);
      const o = season === 'winter' ? s.open : 1; ramp(N.sumF.frequency, season === 'winter' ? 170 + 900 * o * o : season === 'rite' ? 1500 : season === 'dusk' ? 700 : 3400, .8); ramp(N.sum.gain, (season === 'winter' ? .15 + .75 * o : season === 'dusk' ? .6 : 1) * q, .5);
      chordT -= dt; if (chordT <= 0) { chordT = 5.4; chord(CHORDS[chordI++ % CHORDS.length], 5.4, 1); }
      larkT -= dt; if (larkT <= 0) { larkT = season === 'summer' ? .5 + Math.random() * 2.2 : 4; if (season === 'summer' && s.phase === 'summer') { lark(); if (Math.random() < .5) { const c = CHORDS[(chordI + 7) % 8]; bell(midi(c[1 + Math.floor(Math.random() * 5)] + 12), .035, Math.random() - .5, 3); } } }
      pingT -= dt; if (pingT <= 0) { pingT = 2.5 + Math.random() * 6; if (season === 'winter') ping(.07 + Math.random() * .08); }
    },
  };
  return api;
})();
