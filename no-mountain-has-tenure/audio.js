// All sound is made here. In the run, the hooves are the rhythm section: the low strings play when a foot lands.
'use strict';
const Sound = (() => {
  let ac, out, dry, verb, noise, windG, windF, windG2, windF2, muted = false, section = 'title', voices = 1, stride = 0, strideAt = 0, timer, drone, live = 0;
  const f = (n) => 440 * Math.pow(2, (n - 69) / 12), now = () => ac.currentTime;
  const ready = () => ac && ac.state === 'running';

  function start() {
    if (ac) { ac.resume(); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    out = ac.createGain(); out.gain.value = muted ? 0 : 0.9; const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.006; comp.release.value = 0.28; const lim = ac.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.12; const trim = ac.createGain(); trim.gain.value = 0.82; out.connect(comp); comp.connect(lim); lim.connect(trim); trim.connect(ac.destination);
    dry = ac.createGain(); dry.connect(out);
    const len = ac.sampleRate * 5.5 | 0, ir = ac.createBuffer(2, len, ac.sampleRate); // a valley: early slaps, then a long dark tail
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / ac.sampleRate, k = Math.exp(-t * 1.05) * 0.55; lp += ((Math.random() * 2 - 1) - lp) * (0.55 * Math.exp(-t * 0.7) + 0.05); d[i] = lp * k * Math.min(1, t * 30); } for (const [t, g] of [[0.31, 0.5], [0.52, 0.35], [0.83, 0.28], [1.27, 0.2]]) { const o = (t + c * 0.017) * ac.sampleRate | 0; for (let i = 0; i < 500; i++) d[o + i] += (Math.random() * 2 - 1) * g * (1 - i / 500); } }
    verb = ac.createConvolver(); verb.buffer = ir; const vg = ac.createGain(); vg.gain.value = 0.55; verb.connect(vg); vg.connect(out);
    noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate); const n = noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    const loop = (type, fr, q) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = fr; b.Q.value = q; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(dry); g.connect(verb); s.start(0, Math.random() * 3); return [g, b]; };
    [windG, windF] = loop('bandpass', 320, 0.8); [windG2, windF2] = loop('bandpass', 900, 5);
    drone = [38, 45, 50].map((m, i) => { const o = ac.createOscillator(), g = ac.createGain(), l = ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f(m) * (1 + i * 0.0012); l.type = 'lowpass'; l.frequency.value = 170 + 40 * i; g.gain.value = 0; o.connect(l); l.connect(g); g.connect(dry); g.connect(verb); o.start(); return g; });
    timer = setInterval(tick, 60); wind(0.35); set(section);
  }
  const env = (g, t, a, peak, d, hold = 0) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); if (hold) g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d); };
  const pan = (p) => { const n = ac.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, p)); return n; };
  function hiss(t, type, f0, f1, q, a, peak, d, p = 0, wet = 0.4, hold = 0) {
    if (live > 70) return; live++; const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), n = pan(p), w = ac.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + a + hold + d); env(g, t, a, peak, d, hold); w.gain.value = wet;
    s.connect(b); b.connect(g); g.connect(n); n.connect(dry); n.connect(w); w.connect(verb); s.start(t, Math.random() * 3); s.stop(t + a + hold + d + 0.05); s.onended = () => live--;
  }
  function tone(t, type, f0, f1, a, peak, d, o = {}) {
    if (live > 90) return; live++; const s = ac.createOscillator(), g = ac.createGain(), n = pan(o.pan || 0), w = ac.createGain(); s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(f1, t + a + (o.hold || 0) + d); if (o.det) s.detune.value = o.det; env(g, t, a, peak, d, o.hold || 0); w.gain.value = o.wet ?? 0.5;
    let h = s; if (o.lp) { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.Q.value = o.q || 0.7; l.frequency.setValueAtTime(o.lp * (o.lp0 || 1), t); l.frequency.linearRampToValueAtTime(o.lp, t + a * 1.2 + 0.02); s.connect(l); h = l; }
    if (o.vib) { const v = ac.createOscillator(), vg = ac.createGain(); v.frequency.value = o.vib[0]; vg.gain.value = 0; vg.gain.linearRampToValueAtTime(o.vib[1], t + a + 0.35); v.connect(vg); vg.connect(s.detune); v.start(t); v.stop(t + a + (o.hold || 0) + d + 0.05); }
    h.connect(g); g.connect(n); n.connect(dry); n.connect(w); w.connect(verb); s.start(t); s.stop(t + a + (o.hold || 0) + d + 0.05); s.onended = () => live--;
  }
  const strings = (t, m, len, vol, lp, spread = 0.4) => { for (const d of [-9, 0, 8]) tone(t, 'sawtooth', f(m), f(m), 0.55, vol, 1.3, { hold: len, det: d + Math.random() * 3, lp, pan: d / 9 * spread, wet: 0.7 }); };
  const horn = (t, m, len, vol) => { for (const d of [-4, 4]) tone(t, 'sawtooth', f(m), f(m), 0.09, vol, 0.45, { hold: len, det: d, lp: 1700, lp0: 0.3, q: 1.2, vib: [5, 9], pan: d / 20, wet: 0.8 }); tone(t, 'triangle', f(m - 12), f(m - 12), 0.09, vol * 0.8, 0.4, { hold: len, wet: 0.5 }); };
  const choir = (t, m, len, vol) => { for (const [d, p] of [[-12, -0.5], [0, 0], [11, 0.5]]) { tone(t, 'triangle', f(m), f(m), 0.9, vol, 1.8, { hold: len, det: d, vib: [4.6, 14], pan: p, wet: 1.1 }); } };
  const bell = (t, m, vol, p = 0) => { tone(t, 'sine', f(m), f(m), 0.004, vol, 2.8, { pan: p, wet: 1 }); tone(t, 'sine', f(m) * 2.76, f(m) * 2.76, 0.003, vol * 0.25, 0.9, { pan: p, wet: 1 }); };

  // ---- the score: two strides to a chord, sixteen strides to the theme ----
  const CH = [[38, [62, 65, 69]], [34, [62, 65, 70]], [41, [60, 65, 69]], [36, [60, 64, 67]], [38, [62, 65, 69]], [43, [62, 67, 70]], [34, [58, 65, 70]], [36, [60, 64, 67]]];
  const THEME = [ // [stride, offset in strides, note, length in strides]
    [0, 0, 69, 0.9], [1, 0, 74, 0.45], [1, 0.5, 76, 0.45], [2, 0, 77, 1.3], [3, 0.5, 76, 0.4], [4, 0, 72, 0.9], [5, 0, 69, 0.45], [5, 0.5, 72, 0.45], [6, 0, 67, 1.6],
    [8, 0, 69, 0.9], [9, 0, 74, 0.45], [9, 0.5, 77, 0.45], [10, 0, 79, 1.3], [11, 0.5, 81, 0.4], [12, 0, 82, 0.9], [13, 0, 81, 0.45], [13, 0.5, 77, 0.45], [14, 0, 79, 1.7]];
  const OST = [0, 7, 12, 7];
  function bar() { // one stride
    const t = now() + 0.03, k = stride % 16, c = CH[(k >> 1) % 8], TG = 1.3, up = Math.min(1, voices / 11); strideAt = now(); stride++;
    if (!(k & 1)) { const L = TG * 1.7; strings(t, c[0], L, 0.050, 260 + 240 * up); c[1].forEach((m, i) => { if (i < 1 + voices / 2) strings(t, m - 12, L, 0.026 + 0.012 * up, 700 + 1900 * up, 0.8); }); if (voices >= 6) c[1].forEach((m) => choir(t, m + (voices > 9 ? 12 : 0), L, 0.016)); if (voices >= 9) strings(t, c[1][2] + 12, L, 0.016, 3600, 0.9); }
    if (voices >= 3 && stride > 8) for (const [s, o, m, l] of THEME) if (s === k) { horn(t + o * TG, m - 12, l * TG * 0.8, 0.072 + 0.022 * up); if (voices >= 8) horn(t + o * TG, m, l * TG * 0.8, 0.036); }
  }
  let bellAt = 0, chordAt = 0;
  function tick() {
    if (!ready() || document.hidden) return; const t = now();
    if (section === 'run' || section === 'arrive') { if (t - strideAt > 1.3 * 1.32) bar(); }
    if ((section === 'climb' || section === 'title') && t > bellAt) { const s = [62, 64, 69, 74, 76, 81, 57]; bellAt = t + 2.2 + Math.random() * 3.6; bell(t + 0.05, s[(Math.random() * s.length) | 0] + (Math.random() < 0.3 ? 12 : 0), 0.030, Math.random() * 1.4 - 0.7); }
    if (section === 'home' && t > chordAt) { const seq = [[38, 54, 57, 62, 66], [43, 55, 59, 62, 67], [38, 54, 57, 64, 69], [45, 55, 57, 61, 64]]; const c = seq[stride++ % 4]; chordAt = t + 5.2; c.forEach((m, i) => { strings(t + 0.05, m, 3.6, i ? 0.017 : 0.032, i ? 1100 : 300, 0.8); if (i > 1) choir(t + 0.05, m + 12, 3.2, 0.007); }); bell(t + 1.3, c[4] + 12, 0.03, 0.4); bell(t + 2.6, c[3] + 12, 0.026, -0.4); }
    if (section === 'rise' && t > chordAt) { chordAt = t + 0.65; const u = Math.min(1, riseN++ / 24); tone(t, 'sawtooth', f(38 + OST[riseN % 4]), f(38 + OST[riseN % 4]), 0.02, 0.05 + 0.07 * u, 0.4, { lp: 220 + 1000 * u, wet: 0.5 }); if (riseN % 4 === 1) { const m = [50, 53, 57, 60, 62, 65, 69][Math.min(6, riseN >> 2)]; strings(t, m, 9 - u * 6, 0.016 + 0.014 * u, 500 + 1700 * u, 0.9); choir(t, m + 12, 7 - u * 5, 0.007 + 0.006 * u); } }
  }
  let riseN = 0;
  function set(s) {
    section = s; if (!ac) return; const t = now(), lv = { title: 0.050, climb: 0.070, dark: 0.0, rise: 0.05, run: 0.0, arrive: 0, home: 0 }[s] ?? 0;
    drone.forEach((g, i) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(lv * (i ? 0.7 : 1), t, s === 'dark' ? 1.6 : 2.5); });
    if (s === 'rise') { riseN = 0; chordAt = t; } if (s === 'run') { stride = 0; strideAt = t - 9; } if (s === 'home') { stride = 0; chordAt = t + 0.5; }
  }

  const api = {
    start, section: set, get muted() { return muted; },
    mute(m) { muted = m; if (ac) out.gain.setTargetAtTime(m ? 0 : 0.9, now(), 0.08); },
    voices(n) { voices = n; },
    sleep(b) { if (ac) b ? ac.suspend() : ac.resume(); },
    wind(v) { wind(v); },
    step(u) { const t = now(); for (let i = 0; i < 4; i++) hiss(t + i * 0.022 + Math.random() * 0.02, 'bandpass', 1500 + Math.random() * 1500, 900, 1.6, 0.004, 0.030 + Math.random() * 0.03, 0.05, 0, 0.12); tone(t, 'sine', 110, 60, 0.004, 0.05, 0.07, { wet: 0.05 }); },
    heart(k) { const t = now(); tone(t, 'sine', 62, 34, 0.018, 0.55 * k, 0.42, { wet: 0.5 }); tone(t, 'triangle', 96, 44, 0.01, 0.12 * k, 0.16, { wet: 0.4 }); hiss(t, 'lowpass', 150, 60, 0.5, 0.01, 0.20 * k, 0.25, 0, 0.5); },
    hoof(k, p, i, leg) {
      const t = now(); k = Math.min(1.2, k); tone(t, 'sine', 84, 33, 0.005, 0.30 * k, 0.38, { pan: p, wet: 0.35 }); hiss(t, 'lowpass', 900, 90, 0.6, 0.004, 0.22 * k, 0.34, p, 0.5); hiss(t, 'bandpass', 1500, 700, 0.9, 0.002, 0.10 * k, 0.06, p, 0.4);
      if (!i && (section === 'run' || section === 'arrive')) { if (leg === 2) bar(); const c = CH[((stride + 15) % 16) >> 1], m = c[0] + OST[[2, 3, 0, 1][leg]]; tone(t, 'sawtooth', f(m), f(m), 0.008, 0.085, 0.30, { lp: 520 + 60 * voices, lp0: 2.2, wet: 0.35 }); tone(t, 'sawtooth', f(m + 12), f(m + 12), 0.006, 0.026 + 0.002 * voices, 0.20, { lp: 900 + 120 * voices, lp0: 2, pan: 0.3, wet: 0.35 }); }
    },
    leap(lv) { const t = now(); hiss(t, 'bandpass', 260, 1500, 0.9, 0.9, 0.16, 1.4, 0, 0.8); const c = CH[((stride + 15) % 16) >> 1][1]; for (let i = 0; i < 6 + lv * 3; i++) bell(t + 0.25 + i * (0.16 - lv * 0.02), c[i % 3] + 12 * (1 + (i / 3 | 0)), 0.026, (i % 2 ? 1 : -1) * 0.5); },
    land(lv) { const t = now(); tone(t, 'sine', 90, 24, 0.006, 0.62, 1.3 + lv * 0.4, { wet: 0.8 }); hiss(t, 'lowpass', 1600, 70, 0.5, 0.006, 0.46, 1.5 + lv * 0.5, 0, 1); for (let i = 0; i < 5; i++) hiss(t + 0.15 + Math.random() * 1.6, 'lowpass', 500, 60, 0.5, 0.05, 0.16, 0.7, Math.random() * 1.6 - 0.8, 1); },
    wake(s) { const t = now(); hiss(t, 'lowpass', 220, 700, 0.6, 0.7, 0.34, 2.0, 0, 0.9); const m = [50, 53, 57, 62, 65, 69][voices % 6] - (s > 1 ? 12 : 0); horn(t + 0.5, m, 1.1, 0.075); horn(t + 0.5, m + 7, 1.1, 0.04); },
    slide(k) { const t = now(); hiss(t, 'lowpass', 90, 520, 0.5, 1.2, 0.5 * k, 4.2, -0.2, 0.8, 0.8); hiss(t + 0.2, 'bandpass', 700, 260, 0.6, 1.6, 0.13 * k, 3.6, 0.3, 0.8, 0.5); for (let i = 0; i < 16; i++) hiss(t + Math.random() * 4.2, 'lowpass', 500 + Math.random() * 900, 70, 0.7, 0.004, 0.22 * k * Math.random(), 0.3, Math.random() * 2 - 1, 0.7); },
    shake() { const t = now(); for (let i = 0; i < 12; i++) hiss(t + i * 0.15, 'bandpass', 620, 240, 0.8, 0.03, 0.26 * Math.sin((i + 1) / 13 * Math.PI), 0.14, i % 2 ? 0.6 : -0.6, 0.7); },
    eye() { const t = now(); tone(t, 'sawtooth', 41, 55, 0.5, 0.10, 1.2, { lp: 260, vib: [17, 60], wet: 0.6 }); for (const m of [38, 50, 57, 64]) choir(t + 0.3, m + 12, 2.4, 0.016); },
    // a whinny, four times too low and four times too slow
    neigh(k) {
      const t = now(), L = 3.4, o = ac.createOscillator(), o2 = ac.createOscillator(), am = ac.createGain(), g = ac.createGain(), w = ac.createGain(); o.type = 'sawtooth'; o2.type = 'square';
      for (const [q, m] of [[o, 1], [o2, 1.503]]) { q.frequency.setValueAtTime(170 * m, t); q.frequency.linearRampToValueAtTime(390 * m, t + 0.55); q.frequency.linearRampToValueAtTime(350 * m, t + 1.2); q.frequency.exponentialRampToValueAtTime(120 * m, t + L); }
      const lfo = ac.createOscillator(), lg = ac.createGain(), la = ac.createGain(); lfo.type = 'triangle'; lfo.frequency.setValueAtTime(5.5, t); lfo.frequency.linearRampToValueAtTime(8.5, t + L); lg.gain.setValueAtTime(10, t); lg.gain.linearRampToValueAtTime(130, t + 1.2); la.gain.value = 0.4; lfo.connect(lg); lg.connect(o.detune); lg.connect(o2.detune); lfo.connect(la); la.connect(am.gain); am.gain.value = 0.6;
      const mix2 = ac.createGain(); mix2.gain.value = 0.22; o2.connect(mix2); mix2.connect(am); o.connect(am);
      for (const [fr, q, v] of [[430, 4, 1], [980, 5, 0.75], [2100, 6, 0.32]]) { const b = ac.createBiquadFilter(), bg = ac.createGain(); b.type = 'bandpass'; b.frequency.setValueAtTime(fr * 0.8, t); b.frequency.linearRampToValueAtTime(fr * 1.15, t + 0.8); b.frequency.linearRampToValueAtTime(fr * 0.7, t + L); b.Q.value = q; bg.gain.value = v; am.connect(b); b.connect(bg); bg.connect(g); }
      env(g, t, 0.18, 0.62 * k, 1.4, L - 1.6); w.gain.value = 1.2; g.connect(dry); g.connect(w); w.connect(verb); for (const x of [o, o2, lfo]) { x.start(t); x.stop(t + L + 0.2); } hiss(t, 'bandpass', 900, 500, 1, 0.3, 0.10 * k, 2.6, 0, 1);
    },
  };
  function wind(v) { if (!ac) return; const t = now(), g = Math.sin(t * 0.7) * 0.5 + Math.sin(t * 0.31 + 1) * 0.5; windG.gain.setTargetAtTime(0.24 * v * (1 + 0.4 * g), t, 0.4); windF.frequency.setTargetAtTime(240 + 260 * v + 90 * g, t, 0.5); windG2.gain.setTargetAtTime(0.055 * v * v * (1 + 0.6 * g), t, 0.4); windF2.frequency.setTargetAtTime(650 + 500 * v + 240 * g, t, 0.6); }
  const quiet = ['section', 'voices', 'mute', 'start', 'muted', 'sleep'];
  for (const k of Object.keys(api)) if (!quiet.includes(k)) { const fn = api[k]; api[k] = (...a) => { if (ready()) fn(...a); }; }
  return api;
})();
