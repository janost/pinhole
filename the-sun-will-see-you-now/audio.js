'use strict';
// Her voice is built on her real one: solar p-modes around 3.1 mHz, 135 µHz apart in close pairs, sped up until 3.1 mHz lands on A2.
const AU = (() => {
  let ac, pre, master, wet, meter, lv = {}, muted = location.hash.includes('quiet'), noise, brown, voiceBus, vf, vg, vosc = [], ready = false;
  const now = () => ac.currentTime;
  const gain = (v, dst) => { const g = ac.createGain(); g.gain.value = v; dst && g.connect(dst); return g; };
  const filt = (type, f, q, dst) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; dst && b.connect(dst); return b; };
  const osc = (type, f, dst, t0 = 0, t1) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.connect(dst); o.start(t0); t1 && o.stop(t1); return o; };
  const loop = (buf, dst, rate = 1) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.connect(dst); s.start(0, Math.random() * buf.duration); return s; };
  const pan = (p, dst) => { const n = ac.createStereoPanner(); n.pan.value = p; n.connect(dst); return n; };
  const lfo = (f, depth, param) => { const g = gain(depth); g.connect(param); osc('sine', f, g); };
  const buffer = (sec, fn, ch = 1) => { const b = ac.createBuffer(ch, sec * ac.sampleRate, ac.sampleRate); for (let c = 0; c < ch; c++) fn(b.getChannelData(c), c); return b; };
  const layer = (name, w = .3) => { const g = gain(0, pre); if (w) gain(w, wet).gain && g.connect(gain(w, wet)); lv[name] = g; return g; };

  const init = () => {
    if (ac) { ac.resume(); return; } ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .3;
    pre = gain(.9, comp); meter = ac.createAnalyser(); meter.fftSize = 2048; const soft = ac.createWaveShaper(); soft.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = i / 1024 - 1, a = Math.abs(x); return Math.sign(x) * (a < .7 ? a : .7 + .26 * Math.tanh((a - .7) / .26)); }); comp.connect(soft); soft.connect(meter); master = gain(muted ? 0 : 1, ac.destination); soft.connect(master);
    noise = buffer(4, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    brown = buffer(8, d => { let v = 0; for (let i = 0; i < d.length; i++) { v = (v + (Math.random() * 2 - 1) * .02) / 1.02; d[i] = v * 3.5; } for (let i = 0; i < 4000; i++) d[i] = d[i] * i / 4000 + d[d.length - 4000 + i] * (1 - i / 4000); });
    const rev = ac.createConvolver(); rev.buffer = buffer(3.4, (d, c) => { let l = 0; for (let i = 0; i < d.length; i++) { const t = i / ac.sampleRate, k = Math.exp(-t * 2.1); l += ((Math.random() * 2 - 1) - l) * (.12 + .6 * Math.exp(-t * 3)); d[i] = l * k * (t < .012 ? t / .012 : 1); } }, 2);
    wet = gain(1, rev); rev.connect(gain(.9, pre));
    // the hum
    const hum = layer('hum', .35);
    for (let k = -6; k <= 6; k++) for (const pr of [0, .009]) for (const [oct, a] of [[.5, .55], [1, 1], [2, .34], [3, .10]]) {
      const nu = 3.1 + .0675 * k + (k & 1 ? .0045 : 0) + pr, amp = Math.exp(-((k * .0675) ** 2) / .06) * a * .055; if (amp < .0045) continue;
      osc('sine', 110 * oct * nu / 3.1, gain(amp, pan(Math.sin(k * 2.3 + oct + pr * 100) * .7, hum)));
    }
    // room tone: a tube light and a clock that is stuck but still trying
    const room = layer('room', .1); osc('sine', 100, gain(.05, room)); osc('sine', 200, gain(.018, room)); loop(noise, filt('bandpass', 5200, 2, gain(.006, room)));
    // the surface, up close
    const roar = layer('roar', .3); const rf = filt('lowpass', 420, .4, gain(.62, roar)); loop(brown, rf); lfo(.19, 160, rf.frequency); const rf2 = filt('bandpass', 900, .7, gain(.05, roar)); loop(brown, rf2, 1.7); lfo(.31, 380, rf2.frequency); const bub = filt('bandpass', 210, 5, gain(.27, roar)); loop(brown, bub, 2.3); lfo(1.3, 60, bub.frequency); lfo(.47, 90, bub.frequency);
    const siz = layer('sizzle', .15); const sf = filt('bandpass', 4300, .8, gain(.32, siz)); const sm = gain(.5, sf); loop(noise, sm); const sb = gain(.9); loop(brown, sb, 9); sb.connect(sm.gain); loop(brown, filt('lowpass', 160, 1, gain(.45, siz)), 1.4);
    const tr = layer('trace', .6); lv.traceOsc = osc('sine', 660, gain(.10, tr)); lv.traceOsc2 = osc('sine', 663, gain(.07, tr));
    const tin = layer('tinnitus', 0); osc('sine', 6100, gain(.010, tin)); osc('sine', 6137, gain(.006, tin)); osc('sine', 8420, gain(.003, tin));
    const loopsL = layer('loops', .7); [440, 660, 742.5, 990].forEach((f, i) => { const g = gain(.022, pan(i % 2 ? .6 : -.6, loopsL)); osc('sine', f, g); osc('sine', f * 1.003, g); lfo(.13 + i * .07, .018, g.gain); });
    const wind = layer('wind', .25); const wf = filt('bandpass', 420, .8, gain(.55, wind)); loop(brown, wf, 1.3); lfo(.07, 170, wf.frequency); lfo(.113, 90, wf.frequency); const wh = filt('bandpass', 2600, .6, gain(.035, wind)); loop(noise, wh); lfo(.09, 700, wh.frequency);
    const cr = layer('crickets', .2); [[4180, 31, .71, -.5], [4390, 27, .83, .55], [3950, 34, 1.27, .1]].forEach(([f, t, r, p]) => { const a = gain(0, pan(p, cr)), b = gain(0, a); osc('sine', f, b); const pul = gain(.030, b.gain); osc('square', t, pul); const s = ac.createOscillator(); s.type = 'square'; s.frequency.value = r; s.connect(gain(.5, a.gain)); s.start(); });
    // the voice: a few loose reeds through a slowly moving mouth
    vg = gain(0); voiceBus = layer('voice', .75); voiceBus.gain.value = 3.4; vf = [[560, 7, 1], [1080, 9, .55], [2500, 10, .16]].map(([f, Q, a]) => { const b = filt('bandpass', f, Q, gain(a * 2.6, vg)); return b; }); vg.connect(filt('lowpass', 2600, .5, voiceBus)); const body = filt('lowpass', 330, .6, gain(.55, vg));
    for (const dt of [-7, -2, 3, 8]) { const g = gain(.055); vf.forEach(b => g.connect(b)); g.connect(body); const o = osc('sawtooth', 164.8, g); o.detune.value = dt; lfo(4.6 + dt * .05, 7, o.detune); vosc.push(o); }
    const br = gain(.05); loop(noise, br); vf.forEach(b => br.connect(b));
    ready = true;
  };
  const set = (name, v, d = 1) => { if (!ready || !lv[name]) return; const p = lv[name].gain; p.cancelScheduledValues(now()); p.setTargetAtTime(v, now(), d / 3); };
  const VOW = { a: [720, 1180, 2500], e: [480, 1780, 2500], i: [330, 2100, 2900], o: [470, 860, 2400], u: [340, 760, 2300], y: [380, 1900, 2600] };
  // murmurs a line; returns how long it takes
  const voice = (text, pitch = 1) => {
    const syl = (text.toLowerCase().match(/[aeiouy]+(?![a-z]*$)|[aeiouy]+/g) || ['a']).slice(0, 22), rate = .185, dur = syl.length * rate + .25; if (!ready) return dur;
    const ask = /\?$/.test(text), t0 = now() + .05, n = syl.length; vg.gain.cancelScheduledValues(t0); 
    syl.forEach((s, i) => { const t = t0 + i * rate * (1 + .12 * Math.sin(i * 2.1)), v = VOW[s[0]], u = i / Math.max(1, n - 1), f = 164.8 * pitch * (1.10 - .16 * u + (ask ? .20 * u * u * u : -.06 * (u > .85 ? 1 : 0)) + .05 * Math.sin(i * 1.7 + n)); vf.forEach((b, k) => b.frequency.setTargetAtTime(v[k] * (.94 + .1 * Math.random()), t, .035)); vosc.forEach(o => o.frequency.setTargetAtTime(f, t, .045)); vg.gain.setTargetAtTime(.40 * (i % 3 === 0 ? 1 : .75), t, .03); vg.gain.setTargetAtTime(.12, t + rate * .62, .04); });
    vg.gain.setTargetAtTime(0, t0 + n * rate + .02, .11); return dur;
  };
  const burst = (t, d, type, f, q, g, dst = pre, w = .2, rate = 1) => { const e = gain(0, dst); if (w) e.connect(gain(w, wet)); const b = filt(type, f, q, e), s = ac.createBufferSource(); s.buffer = noise; s.playbackRate.value = rate; s.connect(b); s.start(t, Math.random() * 3); s.stop(t + d + .05); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + Math.min(.006, d * .2)); e.gain.exponentialRampToValueAtTime(.0004, t + d); return b; };
  const ping = (t, f, g, d, dst = pre, w = .6, type = 'sine') => { const e = gain(0, dst); e.connect(gain(w, wet)); osc(type, f, e, t, t + d + .05); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + .004); e.gain.exponentialRampToValueAtTime(.0002, t + d); };
  const hit = {
    latch() { const t = now(); burst(t, .05, 'bandpass', 2300, 2, .5); burst(t + .09, .08, 'bandpass', 900, 2, .7); burst(t + .11, .16, 'lowpass', 300, 1, .8); burst(t + .2, 1.6, 'lowpass', 900, .3, .35, pre, .6); },
    tick() { burst(now(), .025, 'bandpass', 3400, 5, .5); }, click() { const t = now(); burst(t, .02, 'bandpass', 3000, 3, .8); burst(t + .045, .03, 'bandpass', 1700, 3, .9); },
    pen() { const t = now(); for (let i = 0; i < 3; i++) burst(t + i * .085, .07, 'bandpass', 3600 + i * 500, 1.4, .16, pre, .05); },
    tink() { const t = now(); ping(t, 3120, .05, 1.1); ping(t, 5230, .022, .7); ping(t + .13, 3120, .014, .6); },
    cough() {
      const t = now(); burst(t, .20, 'bandpass', 520, 1.2, .9, pre, .5); burst(t + .30, .16, 'bandpass', 700, 1, 1.1, pre, .6);
      const e = gain(0, pre), o = osc('sine', 78, e, t + .3, t + 5); o.frequency.exponentialRampToValueAtTime(24, t + 2.2); e.gain.setValueAtTime(0, t + .3); e.gain.linearRampToValueAtTime(.95, t + .34); e.gain.exponentialRampToValueAtTime(.001, t + 4.6);
      const b = burst(t + .32, 4.8, 'lowpass', 1500, .4, .85, pre, .5); b.frequency.exponentialRampToValueAtTime(90, t + 4.4);
      for (let i = 0; i < 46; i++) { const u = t + .5 + 2.3 * Math.pow(Math.random(), 1.6); burst(u, .025, 'bandpass', 2400 + Math.random() * 2600, 6, .13 * (1 - (u - t) / 3.2), pan(-.55, pre), .25); }
    },
    lift() { const t = now(); const b = burst(t, 1.6, 'bandpass', 180, 1.6, 2.6, pre, .6); b.frequency.exponentialRampToValueAtTime(1400, t + 1.3); ping(t + 1.25, 82.4, .4, 1.8); },
    close() { const t = now(); const b = burst(t, 2.6, 'lowpass', 1800, .6, .5, pre, .5); b.frequency.exponentialRampToValueAtTime(120, t + 2.4); ping(t + 2.35, 55, .5, 1.6); },
    pass() { const t = now(), e = gain(0, pre), f = filt('lowpass', 220, .5, e), s = loop(brown, f, 1.2); s.stop(t + 6); e.connect(gain(.4, wet)); e.gain.setValueAtTime(0, t); e.gain.exponentialRampToValueAtTime(1.9, t + 3.4); e.gain.setTargetAtTime(0, t + 3.55, .03); f.frequency.exponentialRampToValueAtTime(3800, t + 3.4); },
    puff() { const t = now(); const b = burst(t, .42, 'bandpass', 900, .7, .34, pre, .2); b.frequency.exponentialRampToValueAtTime(380, t + .4); },
    bird() { let t = now(); const p = pan(Math.random() * 1.6 - .8, pre), n = 2 + Math.random() * 5 | 0, f0 = 2300 + Math.random() * 2300; for (let i = 0; i < n; i++) { const e = gain(0, p); e.connect(gain(.5, wet)); const o = osc('sine', f0, e, t, t + .2); const up = Math.random() < .5; o.frequency.setValueAtTime(f0 * (up ? .85 : 1.2), t); o.frequency.exponentialRampToValueAtTime(f0 * (up ? 1.25 : .82), t + .09); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.045, t + .02); e.gain.exponentialRampToValueAtTime(.0002, t + .12); t += .10 + Math.random() * .07; } },
  };
  const pad = (freqs, d, g = .05, at = 2.4) => { if (!ready) return; const t = now(); freqs.forEach((f, i) => { const e = gain(0, pan(((i % 3) - 1) * .5, pre)); e.connect(gain(.8, wet)); const lp = filt('lowpass', Math.min(5200, f * 3.4), .3, e); for (const dt of [-4, 4]) { const o = osc('triangle', f, lp, t, t + d + 4.2); o.detune.value = dt + (Math.random() - .5) * 3; } osc('sine', f * 2.001, gain(.22, e), t, t + d + 4.2); const a = g / Math.pow(f / 110, .42); e.gain.setValueAtTime(0, t); e.gain.setTargetAtTime(a, t + i * .12, at / 2.6); e.gain.setTargetAtTime(0, t + d, 1.25); }); };
  const mute = v => { muted = v ?? !muted; if (ac) master.gain.setTargetAtTime(muted ? 0 : 1, now(), .03); return muted; };
  const level = () => { if (!meter) return 0; const a = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(a); let s = 0, p = 0; for (const x of a) { s += x * x; p = Math.max(p, Math.abs(x)); } return [Math.sqrt(s / a.length), p]; };
  const safe = {}; for (const k in hit) safe[k] = () => ready && hit[k]();
  return { init, set, voice, hit: safe, pad, mute, level, lv, get muted() { return muted; }, get ctx() { return ac; }, suspend: h => ac && (h ? ac.suspend() : ac.resume()) };
})();
