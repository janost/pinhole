// All sound is synthesised. During the ride each clause opens a held tone that only
// closes when the clause does, so twelve of them pile up on the way to "mud" and
// unwind on the way out.
'use strict';

function createSound() {
  // outermost clause first; a stack of fifths filled in from the top
  const HZ = [73.4, 110, 164.8, 123.5, 185, 277.2, 220, 329.6, 415.3, 493.9, 740, 554.4];
  const hz = coat => HZ[LAST - coat];
  let ac = null, out, wet, bed, hum, muted = false; const drones = new Map();

  function noiseBuffer(sec, brown) {
    const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0); let l = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { l = (l + .02 * w) / 1.02; d[i] = l * 3.2; } else d[i] = w; }
    return b;
  }
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, f, q, to) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };

  function start() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(ac.destination);
    out = gain(muted ? 0 : .8, comp);
    const len = 4.5, ir = ac.createBuffer(2, ac.sampleRate * len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; const k = mix(.55, .05, Math.sqrt(t)); l += (Math.random() * 2 - 1 - l) * k; d[i] = l * Math.pow(1 - t, 3.2) * 1.6; } }
    const conv = ac.createConvolver(); conv.buffer = ir; conv.connect(gain(.75, out)); wet = gain(1, conv);
    const n = ac.createBufferSource(); n.buffer = noiseBuffer(7, true); n.loop = true;
    bed = gain(0, out); const lp = filter('lowpass', 260, .4, bed); n.connect(lp); n.start(); bed.gain.setTargetAtTime(.5, ac.currentTime, 2.5);
    const lfo = ac.createOscillator(); lfo.frequency.value = .09; lfo.connect(gain(90, lp.frequency)); lfo.start();
    // her voice: two saws through three vowel formants
    const env = gain(0, wet); env.connect(gain(.35, out)); hum = { env, o: [], f: [] };
    for (const [f, q, g] of [[520, 7, 1], [980, 9, .5], [2450, 11, .16]]) { const bp = filter('bandpass', f, q, gain(g, env)); hum.f.push(bp); }
    for (const d of [-5, 6]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 110; o.detune.value = d; hum.f.forEach(b => o.connect(b)); o.start(); hum.o.push(o); }
    const vib = ac.createOscillator(); vib.frequency.value = 4.7; const vg = ac.createGain(); vg.gain.value = 9; vib.connect(vg); hum.o.forEach(o => vg.connect(o.detune)); vib.start();
  }

  function glass(f, g = .12, dur = 2.6, when = 0) {
    if (!ac) return; const t = ac.currentTime + when;
    for (const [r, a, d] of [[1, 1, 1], [2.756, .32, .5], [5.404, .13, .25]]) {
      const o = ac.createOscillator(), e = gain(0, wet); o.frequency.value = f * r; o.connect(e); e.connect(out);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g * a, t + .004); e.gain.exponentialRampToValueAtTime(1e-4, t + dur * d); o.start(t); o.stop(t + dur * d + .05);
    }
  }
  function burst(type, f0, f1, q, g, dur) {
    if (!ac) return; const t = ac.currentTime, n = ac.createBufferSource(); n.buffer = noiseBuffer(dur + .1, false); const e = gain(0, wet); e.connect(out);
    const b = filter(type, f0, q, e); b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); n.connect(b);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + dur * .08); e.gain.exponentialRampToValueAtTime(1e-4, t + dur); n.start(t); n.stop(t + dur + .1);
  }
  function sweep(f0, f1, g, dur, type = 'sine') {
    if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), e = gain(0, wet); e.connect(out); o.type = type; o.connect(e);
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + .008); e.gain.exponentialRampToValueAtTime(1e-4, t + dur); o.start(t); o.stop(t + dur + .05);
  }

  let lastTick = 0;
  return {
    start, glass, hz,
    get muted() { return muted; },
    mute(m) { muted = m; if (ac) out.gain.setTargetAtTime(m ? 0 : .8, ac.currentTime, .08); },
    sleep(hidden) { if (ac) hidden ? ac.suspend() : ac.resume(); },
    // rate 0..1 is how much she is enjoying this; progress is how far round the coat has got
    stroke(rate, coat, progress) {
      if (!ac) return; const t = ac.currentTime, f = hz(clamp(coat, 1, LAST)); let base = f; while (base > 175) base /= 2; while (base < 88) base *= 2;
      hum.env.gain.setTargetAtTime(rate * .16, t, .18); hum.o.forEach(o => o.frequency.setTargetAtTime(base * (1 + .5 * smooth(.55, 1, progress) * .335), t, .12));
      hum.f[0].frequency.setTargetAtTime(360 + 380 * rate * progress, t, .2); hum.f[1].frequency.setTargetAtTime(780 + 420 * progress, t, .2);
      if (rate > .1 && t - lastTick > .055 + .1 * (1 - rate) + Math.random() * .08) { lastTick = t; glass(f * [4, 6, 8, 5, 9, 12][Math.random() * 6 | 0] * (f > 300 ? .5 : 1), .012 + .012 * Math.random(), .7); }
    },
    coat(n) { glass(hz(n), .16, 4); glass(hz(n) * 2, .07, 5, .06); for (let k = Math.max(1, n - 3); k < n; k++) glass(hz(k), .05, 4, .12 * (n - k)); },
    flinch() { sweep(150, 42, .5, .32); burst('lowpass', 1600, 120, 1, .35, .22); },
    knock() { for (const d of [0, 170]) setTimeout(() => { sweep(240, 95, .4, .13, 'triangle'); burst('bandpass', 900, 500, 3, .3, .06); }, d); },
    open() { burst('bandpass', 110, 420, 5, .9, 3.6); sweep(48, 82, .35, 4.2); [0, 1, 2, 3].forEach(i => glass(hz(12 - i) * 4, .035, 5, 1.3 + i * .32)); },
    plop() { sweep(180, 620, .35, .11); setTimeout(() => sweep(90, 40, .4, .5), 70); burst('lowpass', 500, 90, .8, .3, .9); },
    cut() { burst('highpass', 2500, 9000, .8, .16, .5); [1, 1.5, 2.25, 3.4].forEach((r, i) => glass(880 * r, .06, 4, i * .035)); },
    word(coat, inward) { glass(hz(clamp(coat, 1, LAST)) * (inward ? 2 : 3), .045, 1.8); },
    push(n) {
      if (!ac || drones.has(n)) return; const t = ac.currentTime, e = gain(0, wet); e.connect(gain(.5, out)); const os = [];
      for (const [r, d, g] of [[1, -4, .6], [1, 5, .6], [2, 2, .16]]) { const o = ac.createOscillator(); o.type = r === 1 ? 'triangle' : 'sine'; o.frequency.value = hz(n) * r; o.detune.value = d; o.connect(gain(g, e)); o.start(); os.push(o); }
      e.gain.setTargetAtTime(.030 + .02 * (hz(n) < 170), t, .9); drones.set(n, { e, os });
    },
    pop(n) { const d = drones.get(n); if (!d) return; drones.delete(n); d.e.gain.setTargetAtTime(0, ac.currentTime, .5); d.os.forEach(o => o.stop(ac.currentTime + 4)); },
    popAll() { [...drones.keys()].forEach(n => this.pop(n)); },
    heart() { sweep(62, 38, .5, .22); setTimeout(() => sweep(55, 34, .34, .24), 190); },
    letters(k) { glass(hz(1 + (k * 7) % 12) * 4, .018, .8); },
    stop() { glass(hz(12) * 4, .10, 4); glass(hz(11) * 4, .07, 4, .09); glass(hz(12), .14, 6); burst('bandpass', 2400, 1800, 6, .12, .05); },
    bed(level) { if (ac) bed.gain.setTargetAtTime(level, ac.currentTime, 1.2); },
  };
}
