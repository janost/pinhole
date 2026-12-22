'use strict';
// All sound is synthesised. Nothing plays until the first press, because browsers insist.

const Sound = (() => {
  let ctx, out, wet, L = {}, wanted = true, last = 0, nextChord = 0, chordI = 0, nextNote = 0, nextCreak = 0, nextBub = 0, nextPurr = 0, purrs = 0, whine, state = { p: 0, y: 0 };
  const rand = (a, b) => a + Math.random() * (b - a), hz = m => 440 * 2 ** ((m - 69) / 12);

  const noiseBuf = (sec, brown) => { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { s = (s + .02 * w) / 1.02; d[i] = s * 3.5; } else d[i] = w; } const f = ctx.sampleRate * .25; for (let i = 0; i < f; i++) d[i] = d[i] * (i / f) + d[d.length - f + i | 0] * (1 - i / f); return b; };
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filt = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const loop = (buf, to, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * buf.duration * .7); return s; };
  const lfo = (f, depth, param) => { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(gain(depth, param)); o.start(); };

  function boot() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(ctx.destination);
    out = gain(0, comp); L.white = noiseBuf(5); L.brown = noiseBuf(6, true);
    // A big, dark room.
    const len = ctx.sampleRate * 5, ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * lerp(.55, .06, Math.sqrt(t)); d[i] = lp * Math.pow(1 - t, 3.2); } }
    const cv = ctx.createConvolver(); cv.buffer = ir; cv.connect(gain(.9, out)); wet = gain(1, cv);

    L.sea = gain(0, out); { const f = filt('lowpass', 900, .3, L.sea), g = gain(.7, f); loop(L.brown, g, 1.3); lfo(.11, .3, g.gain); lfo(.07, 380, f.frequency); const h = filt('highpass', 1800, .2, L.sea), g2 = gain(.05, h); loop(L.white, g2); lfo(.13, .04, g2.gain); }
    L.wind = gain(0, out); { const f = filt('bandpass', 520, 2.2, L.wind); loop(L.white, f, .8); lfo(.09, 190, f.frequency); lfo(.23, 90, f.frequency); }
    L.under = gain(0, out); { const f = filt('lowpass', 170, .6, L.under); loop(L.brown, f, .6); lfo(.05, 60, f.frequency); }
    L.hum = gain(0, out); { const f = filt('lowpass', 210, 1.5, L.hum); for (const [m, d, v] of [[26, -4, .5], [26, 5, .5], [33, 0, .22], [38, 7, .12]]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = d; o.connect(gain(v, f)); o.start(); } lfo(.06, 90, f.frequency); }
    L.pad = gain(.8, out); L.padWet = gain(.8, wet);
  }

  const env = (g, t, a, v, d) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(0, t + a, d); };
  function voice(freq, t, a, v, d, type, dests, cut = 1200) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; const g = ctx.createGain(); f.connect(g); dests.forEach(x => g.connect(x)); env(g, t, a, v, d);
    for (const det of [-5, 4]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = det + rand(-2, 2); o.connect(f); o.start(t); o.stop(t + a + d * 6); }
  }
  // Soft struck tone for notes and links.
  function bell(freq, t, v, d = 1.4) {
    const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(); c.frequency.value = freq; m.frequency.value = freq * 2.002; mg.gain.setValueAtTime(freq * 1.6, t); mg.gain.exponentialRampToValueAtTime(freq * .05, t + .5); m.connect(mg).connect(c.frequency); c.connect(g); g.connect(out); g.connect(wet); env(g, t, .006, v, d / 3); c.start(t); m.start(t); c.stop(t + d * 3); m.stop(t + d * 3);
  }
  // D minor going down, D major coming up.
  const CHORDS = { storm: [[38, 45, 53, 57], [36, 43, 52, 55], [34, 41, 50, 53], [33, 40, 49, 52]], deep: [[26, 38, 45, 52, 53], [34, 41, 50, 57], [31, 43, 50, 58], [33, 45, 52, 60]], wreck: [[38, 50, 57, 60, 65], [34, 53, 57, 62], [41, 53, 60, 64], [36, 52, 55, 62]], rise: [[38, 50, 57, 62, 66], [43, 50, 59, 62, 69], [35, 50, 54, 62, 66], [45, 52, 57, 61, 69]] };
  const mood = p => p < 3.3 ? 'storm' : p < 6.6 ? 'deep' : p < 10.98 ? 'wreck' : 'rise';

  // The dove's own word for itself.
  function purr(t, base, v, pan) {
    const pn = ctx.createStereoPanner(); pn.pan.value = pan; pn.connect(out); pn.connect(wet);
    let at = t; for (const len of [.62, .62, 1.05]) {
      const o = ctx.createOscillator(), am = ctx.createGain(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(base * .93, at); o.frequency.linearRampToValueAtTime(base * 1.06, at + len * .4); o.frequency.linearRampToValueAtTime(base * .97, at + len);
      l.frequency.value = 17; l.connect(lg); lg.gain.value = .5; am.gain.value = .5; lg.connect(am.gain); o.connect(am).connect(g).connect(pn); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + .12); g.gain.setValueAtTime(v, at + len - .14); g.gain.linearRampToValueAtTime(0, at + len);
      o.start(at); l.start(at); o.stop(at + len + .05); l.stop(at + len + .05); at += len + .16;
    }
  }

  // Whale song: a modem handshake, slowed to a sixth.
  function whale() {
    if (!live()) return; const sr = 22050, seq = [[.35, t => Math.sin(TAU * 350 * t) + Math.sin(TAU * 440 * t)], [.5, t => Math.sin(TAU * (2100 - 500 * t) * t)], [.42, t => Math.sin(TAU * (t * 40 % 1 < .5 ? 980 : 1180) * t)], [.38, t => Math.sin(TAU * 1300 * t + 6 * Math.sin(TAU * 24 * t))], [.55, t => Math.sin(TAU * 1800 * t) * .6 + Math.sin(TAU * 1200 * t + 9 * Math.sin(TAU * 7 * t)) * .6], [.7, t => Math.sin(TAU * (900 - 420 * t) * t) + .4 * (Math.random() * 2 - 1)]];
    const n = seq.reduce((s, q) => s + q[0] + .05, 0), b = ctx.createBuffer(1, Math.ceil(n * sr), sr), d = b.getChannelData(0); let i = 0; for (const [len, f] of seq) { const m = len * sr | 0; for (let k = 0; k < m; k++) d[i + k] = f(k / sr) * .4 * Math.min(1, k / 900, (m - k) / 900); i += m + (.05 * sr | 0); }
    const s = ctx.createBufferSource(), t = ctx.currentTime; s.buffer = b; s.playbackRate.setValueAtTime(.17, t); s.playbackRate.linearRampToValueAtTime(.13, t + 16); const f = filt('lowpass', 520, 1.2, gain(.34, wet)); f.connect(gain(.16, out)); s.connect(f); s.start(t);
  }
  function burst(v, cut, dec, rate = 1, delay = 0) { const t = ctx.currentTime + delay, s = ctx.createBufferSource(); s.buffer = L.brown; s.loop = true; s.playbackRate.value = rate; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(50, cut * .12), t + dec * 2.5); const g = ctx.createGain(); env(g, t, .012, v, dec); s.connect(f).connect(g); g.connect(out); g.connect(wet); s.start(t, Math.random() * 3); s.stop(t + dec * 7); }
  const live = () => !!ctx && wanted && ctx.state === 'running';

  const api = {
    get on() { return live(); }, changed() {},
    wake() { if (!ctx && wanted) { try { boot(); } catch { return; } ctx.onstatechange = () => api.changed(); ctx.resume(); out.gain.setTargetAtTime(.9, ctx.currentTime, 1.2); purr(ctx.currentTime + .4, 520, .10, -.2); api.changed(); } else if (ctx && ctx.state !== 'running') ctx.resume(); },
    toggle() { if (!ctx) { wanted = true; api.wake(); } else { wanted = !wanted; if (wanted) ctx.resume(); out.gain.setTargetAtTime(wanted ? .9 : 0, ctx.currentTime, .25); } api.changed(); },
    link(i) { if (!live()) return; const N = [62, 65, 67, 69, 72, 74, 77, 79]; bell(hz(N[i % 8]), ctx.currentTime, .10, 2.4); bell(hz(N[(i * 3 + 2) % 8] + 12), ctx.currentTime + .09, .05, 2); },
    tick() { if (live()) bell(1900, ctx.currentTime, .018, .12); },
    discharge(c, y) { if (!live()) return; if (y > 0) { api.thunder(.5 + c * .5); return; } burst(.55 + c * .6, 900 + c * 2600, .5 + c * .5); const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(120 + 90 * c, t); o.frequency.exponentialRampToValueAtTime(28, t + .9); env(g, t, .01, .5 * c + .2, .35); o.connect(g).connect(out); o.start(t); o.stop(t + 3); },
    thunder(v) { if (!live()) return; const d = rand(.05, .5); burst(v, 2400, .25, 1.6, d); burst(v * .8, 700, 1.1, 1, d + .15); burst(v * .6, 300, 1.8, .7, d + .7); },
    whale, crack() { if (!live()) return; burst(.9, 3200, .12, 2); burst(.8, 500, .9, .8, .05); groan(.22); },
    update(p, y, charge) {
      if (!ctx) return; if (charge > .02 && live()) { if (!whine) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; g.gain.value = 0; o.connect(g).connect(out); o.start(); whine = { o, g }; } whine.o.frequency.setTargetAtTime(160 + charge * charge * 1500, ctx.currentTime, .05); whine.g.gain.setTargetAtTime(.012 + charge * .022, ctx.currentTime, .08); } else if (whine) { whine.g.gain.setTargetAtTime(0, ctx.currentTime, .03); whine.o.stop(ctx.currentTime + .3); whine = null; }
      const t = ctx.currentTime; if (t - last < .1) return; last = t; if (!live()) return; const up = y > 0, set = (g, v) => g.gain.setTargetAtTime(v, t, .35), dawn = p > 12.9;
      set(L.sea, up ? (dawn ? .20 : .06 + .50 * smooth(.2, 1.6, p)) : .12 * Math.exp(y / 30)); set(L.wind, up && !dawn ? .16 * smooth(.9, 2, p) : 0); set(L.under, up ? 0 : .38); set(L.hum, p > 5 && p < 12.4 ? .12 * smooth(5, 6.5, p) * (p > 10.98 ? 1.5 : 1) : 0);
      if (p < .3) return; const m = mood(p), set2 = CHORDS[m];
      if (t > nextChord) { const c = set2[chordI++ % 4], len = m === 'rise' ? 6 : 9; nextChord = t + len; c.forEach((n, i) => voice(hz(n), t + .1 + i * .12, len * .4, (m === 'rise' ? .050 : .036) / (1 + i * .15), len * .32, i ? 'triangle' : 'sawtooth', [L.pad, L.padWet], m === 'rise' ? 1500 : m === 'deep' ? 420 : 800)); L.chord = c; }
      if (t > nextNote && L.chord && p > 3.4) { nextNote = t + (m === 'rise' ? rand(.35, 1.1) : m === 'wreck' ? rand(1.4, 4.2) : rand(3, 8)); const c = L.chord, n = c[1 + Math.floor(Math.random() * (c.length - 1))] + (Math.random() < .6 ? 12 : 24); bell(hz(n), t + .05, rand(.025, .06), 2.6); }
      if (t > nextCreak && p > 2.3 && p < 10.8) { nextCreak = t + rand(5, 14); if (p < 6.8 || Math.random() < .5) groan(rand(.05, .12)); }
      if (t > nextBub && p > 3.1 && p < 5) { nextBub = t + rand(.04, .22); const o = ctx.createOscillator(), g = ctx.createGain(), f = rand(260, 900); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + .09); env(g, t, .008, rand(.01, .035), .03); o.connect(g).connect(out); o.start(t); o.stop(t + .3); }
      if (t > nextPurr && p > 11.7) { nextPurr = t + rand(4.6, 7.5); const b = purrs++ % 2; purr(t + .1, b ? 452 : 520, dawn ? .14 : .09, b ? .45 : -.45); }
    },
  };
  function groan(v) { const t = ctx.currentTime, o = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(), f = rand(60, 130), d = rand(.9, 2.2); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * rand(.7, 1.5), t + d); m.frequency.value = rand(9, 31); mg.gain.value = f * .5; m.connect(mg).connect(o.frequency); const b = filt('bandpass', rand(280, 700), 5, g); o.connect(b); g.connect(wet); g.connect(gain(.3, out)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * .4); g.gain.linearRampToValueAtTime(0, t + d); o.start(t); m.start(t); o.stop(t + d + .1); m.stop(t + d + .1); }
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : wanted && ctx.resume(); });
  return api;
})();
