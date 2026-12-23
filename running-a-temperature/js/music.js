// A music box playing Brahms (1868). It gets its notes the way the poem gets its words: the right one is only the likeliest one.
import { draw } from './poem.js';

// [step above F4 in F major, beats]
const TUNE = [[2, .5], [2, .5], [4, 1.5], [2, .5], [2, 1], [4, 2], [2, .5], [4, .5], [7, 1], [6, 1.5], [5, .5], [5, 1], [4, 1], [1, .5], [2, .5], [3, 1], [1, 1], [1, .5], [2, .5], [3, 2], [1, .5], [3, .5], [6, .5], [5, .5], [4, 1], [6, 1], [7, 2],
  [0, .5], [0, .5], [7, 2], [5, .5], [3, .5], [4, 2], [2, .5], [0, .5], [3, 1], [4, 1], [5, 1], [4, 2], [0, .5], [0, .5], [7, 2], [5, .5], [3, .5], [4, 2], [2, .5], [0, .5], [3, 1], [2, 1], [1, 1], [0, 3]];
const BASS = ['F', 'F', 'F', 'F', 'C', 'C', 'C', 'F', 'Bb', 'F', 'C', 'F', 'Bb', 'F', 'C', 'F'], ROOT = { F: [41, 57, 60], C: [36, 58, 64], Bb: [46, 58, 62] }, SCALE = [0, 2, 4, 5, 7, 9, 11];
const midi = s => 65 + 12 * Math.floor(s / 7) + SCALE[((s % 7) + 7) % 7], hz = m => 440 * 2 ** ((m - 69) / 12);

export function createMusic(make = () => new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' })) {
  let c = null, out, wet, wind, windF, seaG, sea, breathG, shep = [], shepG, pad = [], padG, on = true, asleep = false, note = 0, was = '', when = 0, bar = 0, barAt = 0, marchBeat = 0, marchAt = 0, heart = 0, bird = 0;
  const level = () => { if (c) out.gain.setTargetAtTime(on && !asleep ? .8 : 0, c.currentTime, .15); };
  const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
  let hiss;
  function build() {
    c = make(); if (!c) return; const press = c.createDynamicsCompressor(); press.threshold.value = -16; press.ratio.value = 5; press.connect(c.destination); out = gain(0, press); level();
    const n = c.sampleRate * 3, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (Math.random() * 2 - 1 - l) * (.7 - .6 * t); d[i] = l * (1 - t) ** 3.2; } }
    const verb = c.createConvolver(); verb.buffer = ir; verb.connect(gain(.5, out)); wet = gain(1, verb);
    hiss = c.createBuffer(1, c.sampleRate * 4, c.sampleRate); { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const air = (type, f, q, to) => { const s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = hiss; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(to); s.start(0, Math.random() * 3); return b; };
    breathG = gain(0, out); windF = air('bandpass', 520, 1.1, breathG); seaG = gain(0, out); sea = air('lowpass', 500, .4, seaG);
    padG = gain(0, out); padG.connect(wet); for (const [m, d] of [[41, -5], [48, 4], [53, -7], [57, 6], [60, 3], [41, 7]]) { const o = c.createOscillator(), f = c.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = hz(m); o.detune.value = d; f.type = 'lowpass'; f.frequency.value = 500; o.connect(f); f.connect(gain(.16, padG)); o.start(); pad.push([o, d]); }
    shepG = gain(0, out); shepG.connect(wet); for (let i = 0; i < 7; i++) { const o = c.createOscillator(), g = gain(0, shepG); o.type = 'sine'; o.connect(g); o.start(); shep.push([o, g]); }
    when = barAt = c.currentTime + .25; marchAt = heart = bird = c.currentTime;
  }
  // One tine of the box: a sine, a bright partial and a click.
  function pluck(m, t, v, T) {
    const f = hz(m) * 2 ** ((Math.random() - .5) * T * .05), wob = T * 9;
    for (const [k, a, d] of [[1, 1, 2.6], [2.76, .22, .9], [5.4, .1, .35], [2, .16, 1.6]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * k; if (wob > 2) { o.detune.setValueAtTime(0, t); o.detune.linearRampToValueAtTime((Math.random() - .5) * wob * 14, t + d); }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + .004); g.gain.exponentialRampToValueAtTime(v * a * .001 + 1e-6, t + d * (1 + T * .4)); o.connect(g); g.connect(out); g.connect(wet); o.start(t); o.stop(t + d * (1 + T * .4) + .05); }
  }
  function thump(t, f, v, d, noise) {
    const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f * 1.8, t); o.frequency.exponentialRampToValueAtTime(f, t + d * .4); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(g); g.connect(out); g.connect(wet); o.start(t); o.stop(t + d + .02);
    if (noise) { const s = c.createBufferSource(), b = c.createBiquadFilter(), h = c.createGain(); s.buffer = hiss; b.type = 'bandpass'; b.frequency.value = 2300; b.Q.value = .8; h.gain.setValueAtTime(v * noise, t); h.gain.exponentialRampToValueAtTime(1e-4, t + .09); s.connect(b); b.connect(h); h.connect(out); h.connect(wet); s.start(t, Math.random() * 3, .12); }
  }
  return {
    start() { if (!c) build(); if (c && c.state === 'suspended' && c.resume) c.resume(); },
    toggle() { on = !on; if (on) this.start(); level(); return on; },
    sleep(x) { asleep = x; level(); },
    tick(dt, s) {
      if (!c || c.state === 'suspended' && !c.length) return; const now = c.currentTime, T = s.T, ahead = now + .3, slow = (a, v, k = .3) => a.setTargetAtTime(v, now, k), beatLen = (s.phase === 'morning' ? .74 : .84) * (1 + .22 * Math.max(0, T - .4));
      if (when < now - 1) when = barAt = now + .2; // the page was asleep
      if (s.phase === 'morning' && was !== 'morning') { note = 0; when = barAt = now + 1.2; } was = s.phase;
      while (when < ahead) { const [step, len] = TUNE[note], s2 = draw([step, step + 1, step - 1, step + 2, step - 3, step + 4, step + 7], T * .85), odd = T > 1.3 && Math.random() < (T - 1.3) * .5 ? (Math.random() < .5 ? 1 : -1) : 0;
        pluck(midi(s2) + 12 + odd, Math.max(now, when + Math.random() * .03 * T), .12 * (1 - .25 * s.curl), T); if (T > .9 && Math.random() < (T - .9) * .35) pluck(midi(s2 + 2) + 24, when + beatLen * .5, .035, T);
        when += len * beatLen * (1 + (Math.random() - .5) * .22 * T); if (++note === TUNE.length) { note = 0; when += 4 * beatLen; } if (note === 2) { bar = 0; barAt = when; } }
      while (barAt < ahead && note >= 2) { const [r, a, b] = ROOT[BASS[bar % 16]], v = .05 * (1 - .7 * s.curl); pluck(r + 12, Math.max(now, barAt), v * 1.3, T); for (const k of [1, 2]) for (const m of [a, b]) pluck(m, barAt + k * beatLen, v * .55, T); bar++; barAt += 3 * beatLen; }
      slow(breathG.gain, (.012 + .02 * Math.max(0, s.breath)) * (1 + T * .8) * (1 - .4 * s.curl), .2); slow(windF.frequency, 430 + 260 * s.breath, .2);
      slow(seaG.gain, s.sea * (.05 + .045 * Math.sin(now * .9)) + s.curl * .02, .4); slow(sea.frequency, 380 + 420 * s.sea * (1 + Math.sin(now * .9)), .4);
      slow(padG.gain, Math.min(1, Math.max(0, T - .25) * 1.1) * .16, .8); pad.forEach(([o, d], i) => slow(o.detune, d * (1 + T * 2.2) + Math.sin(now * (.13 + i * .05)) * T * 26, .3));
      const rise = now * .055 % 1; shep.forEach(([o, g], i) => { const x = (i + rise) / 7; o.frequency.setTargetAtTime(43.65 * 2 ** (x * 7), now, x < .02 ? .001 : .03); g.gain.setTargetAtTime(Math.sin(x * Math.PI) ** 2 * .05, now, x < .02 ? .001 : .05); }); slow(shepG.gain, s.curl * .8, .8);
      if (marchAt < now) marchAt = now; while (marchAt < ahead && s.march > .02) { const k = marchBeat++ % 16, hit = [1, 0, .4, 0, 1, 0, .4, .4, 1, 0, .4, 0, 1, .35, .5, .35][k]; if (hit) thump(marchAt, k % 4 ? 190 : 120, .075 * hit * s.march, .16, .8); marchAt += .2123; }
      if (heart < now) { if (T > 1.45) { const v = Math.min(1, (T - 1.45) * 2.5) * .24; thump(now + .02, 52, v, .22); thump(now + .3, 46, v * .7, .24); } heart = now + 1.15 - .3 * Math.max(0, T - 1.4); }
      if (bird < now) { bird = now + .8 + Math.random() * 2.6; if (s.phase === 'morning') { const f = 2600 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4), p = c.createStereoPanner(); p.pan.value = -.8 + Math.random() * .5; p.connect(out); p.connect(wet); for (let i = 0; i < n; i++) { const o = c.createOscillator(), g = c.createGain(), t = now + .05 + i * .13; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.35, t + .04); o.frequency.exponentialRampToValueAtTime(f * .85, t + .09); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.014, t + .02); g.gain.linearRampToValueAtTime(0, t + .1); o.connect(g); g.connect(p); o.start(t); o.stop(t + .12); } } }
    },
  };
}
