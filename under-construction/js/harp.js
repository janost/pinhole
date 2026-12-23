// The web is strung like a harp. Every thread is a plucked string; the meadow, the crickets and the birds are here too.
import { clamp, random } from './gl.js';

// One chord per lap of the web, in D. The free scale is what all of them share.
export const CHORDS = [[38, 50, 54, 57, 61, 64], [35, 47, 50, 54, 57, 64], [43, 47, 50, 54, 57, 59], [33, 45, 50, 52, 57, 59], [40, 47, 52, 55, 59, 66], [42, 49, 54, 57, 61, 64], [43, 50, 55, 59, 62, 66], [45, 52, 57, 61, 62, 64]];
const SCALE = [0, 2, 4, 7, 9];
export const degree = d => { d = Math.round(d); const o = Math.floor(d / 5); return 38 + 12 * o + SCALE[d - o * 5]; };
export const chordNote = (c, d) => { const k = CHORDS[c % CHORDS.length], n = k.length - 1, o = Math.floor(d / n); return k[1 + d - o * n] + 12 * o; };

export function makeHarp() {
  let ctx, out, wet, dry, air, crickets, pad = [], R = random(4), strings = new Map(), noise, birdsAt = 0, set = -1, level = { night: 0, dawn: 0, sun: 0, wind: 0 };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // Karplus-Strong: a burst of noise going round a loop as long as one wave
  function string(midi) {
    let b = strings.get(midi); if (b) return b;
    const sr = ctx.sampleRate, f = hz(midi), secs = clamp(5.2 - (midi - 36) * .055, 1.2, 5), n = secs * sr | 0; b = ctx.createBuffer(1, n, sr);
    const y = b.getChannelData(0);
    for (const [det, amp] of [[1, .62], [1.0017, .38]]) {
      const P = sr / (f * det) - .5, L = Math.floor(P), fr = P - L, a = (1 - fr) / (1 + fr), line = new Float32Array(L + 1), decay = Math.pow(.001, 1 / (f * secs * .92)), pos = .13;
      let lp = 0; for (let i = 0; i <= L; i++) { lp += ((R() * 2 - 1) - lp) * .42; line[i] = lp; }
      const comb = line.map((x, i) => x - line[(i + Math.floor(L * pos)) % (L + 1)] * .85); line.set(comb);
      let prev = 0, ax = 0, ay = 0, p = 0;
      for (let i = 0; i < n; i++) { const x = line[p]; y[i] += x * amp; const m = (x * .56 + prev * .44) * decay; prev = x; const q = a * m + ax - a * ay; ax = m; ay = q; line[p] = q; p = p === L - 1 + 0 ? 0 : p + 1; }
    }
    let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(y[i]));
    for (let i = 0; i < n; i++) y[i] *= Math.min(1, i / 40) * Math.min(1, (n - i) / 4000) / peak;
    strings.set(midi, b); return b;
  }

  function open() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const sr = ctx.sampleRate; out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 5; out.attack.value = .004; out.release.value = .22;
    const master = ctx.createGain(); master.gain.value = .9; out.connect(master).connect(ctx.destination);
    const ir = ctx.createBuffer(2, sr * 4.2, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, k = .55 * Math.exp(-t * .9) + .06; lp += ((R() * 2 - 1) - lp) * k; d[i] = lp * Math.exp(-t * 1.45) * Math.min(1, t * 60) * (1 + (t < .09 ? 1.4 * (R() < .01) : 0)); } }
    const verb = ctx.createConvolver(); verb.buffer = ir; wet = ctx.createGain(); const wg = ctx.createGain(), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 170; wg.gain.value = 1.5; wet.connect(hp).connect(verb).connect(wg).connect(out);
    dry = ctx.createGain(); dry.connect(out);
    noise = ctx.createBuffer(1, sr * 3, sr); const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = R() * 2 - 1;
    // air
    const ns = ctx.createBufferSource(); ns.buffer = noise; ns.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = .5; air = ctx.createGain(); air.gain.value = 0; air.f = bp.frequency; ns.connect(bp).connect(air).connect(out); ns.start();
    // crickets: a high tone chopped fast, then chopped slowly
    crickets = ctx.createGain(); crickets.gain.value = 0; crickets.connect(out); crickets.connect(wet);
    [[4310, 31, 1.35, -.6], [4620, 27, .97, .5], [3980, 36, .71, .1]].forEach(([f, fast, slow, pan]) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), a = ctx.createOscillator(), ag = ctx.createGain(), s = ctx.createOscillator(), h = ctx.createGain(), sh = ctx.createWaveShaper(), pn = ctx.createStereoPanner();
      o.frequency.value = f; g.gain.value = .5; a.frequency.value = fast; ag.gain.value = .5; a.connect(ag).connect(g.gain); o.connect(g); h.gain.value = 0; s.frequency.value = slow; const cv = new Float32Array(256); for (let i = 0; i < 256; i++) cv[i] = clamp((i / 128 - 1.35) * 4) * .02; sh.curve = cv; s.connect(sh).connect(h.gain); pn.pan.value = pan; g.connect(h).connect(pn).connect(crickets); o.start(); a.start(); s.start();
    });
    // wind in the threads: slow voices that swell and fade
    [38, 45, 50, 54, 57, 61, 64, 69, 73, 76].forEach((m, i) => {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), t = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(), pn = ctx.createStereoPanner();
      o.type = 'triangle'; o.frequency.value = hz(m); o2.type = 'sine'; o2.frequency.value = hz(m) * 1.003; l.frequency.value = .05 + R() * .11; lg.gain.value = .5; g.gain.value = .5; l.connect(lg).connect(g.gain); t.gain.value = 0; pn.pan.value = R() * 1.6 - .8;
      o.connect(g); o2.connect(g); g.connect(t).connect(pn); pn.connect(wet); pn.connect(dry); o.start(); o2.start(); l.start(); pad.push([t.gain, .032 / Math.pow(i + 1.6, .62)]);
    });
  }

  function bird(t0) {
    const pan = R() * 1.8 - .9, far = .3 + R() * .7, kind = R(), base = 1900 + R() * 1700, pn = ctx.createStereoPanner(), g = ctx.createGain(); pn.pan.value = pan; g.gain.value = .05 * level.dawn * (1.15 - far); g.connect(pn); pn.connect(wet); const d = ctx.createGain(); d.gain.value = 1 - far; pn.connect(d).connect(out);
    let t = t0; const n = kind < .4 ? 3 + R() * 4 | 0 : kind < .75 ? 6 + R() * 9 | 0 : 2;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), e = ctx.createGain(), len = kind < .4 ? .13 + R() * .16 : kind < .75 ? .05 : .3, f = base * (kind < .4 ? [1, 1.19, .89, 1.33, 1.5][R() * 5 | 0] : kind < .75 ? 1.6 + .1 * (i & 1) : 1.2 - i * .2);
      o.frequency.setValueAtTime(f * (.94 + R() * .1), t); o.frequency.exponentialRampToValueAtTime(f * (.9 + R() * .3), t + len); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(1, t + len * .25); e.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(e).connect(g); o.start(t); o.stop(t + len + .02); t += len + .02 + R() * .05;
    }
  }

  return {
    get on() { return !!ctx && ctx.state === 'running'; },
    unlock() { if (!ctx) open(); if (ctx.state !== 'running') ctx.resume(); },
    sleep(yes) { if (ctx) yes ? ctx.suspend() : ctx.resume(); },
    // far: 0 is your own web, 1 is the edge of the meadow
    pluck(midi, gain, { pan = 0, far = 0, soft = 0, delay = 0 } = {}) {
      if (!ctx || ctx.state !== 'running') return;
      midi = Math.round(clamp(midi, 28, 100)); const t = ctx.currentTime + delay, s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner(), d = ctx.createGain(), w = ctx.createGain();
      s.buffer = string(midi); s.playbackRate.value = 1 + (R() - .5) * .002; f.type = 'lowpass'; f.frequency.value = clamp(hz(midi) * (2.2 + 14 * gain) * (1 - soft * .5) * (1 - far * .55), 500, 16000); g.gain.value = gain * (1 - far * .5); p.pan.value = clamp(pan, -1, 1); d.gain.value = 1 - far * .92; w.gain.value = .22 + far * .85;
      s.connect(f).connect(g).connect(p); p.connect(d).connect(dry); p.connect(w).connect(wet); s.start(t);
    },
    // eight feet
    tick(gain, pan) {
      if (!ctx || ctx.state !== 'running') return;
      const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner(), t = ctx.currentTime; s.buffer = noise; f.type = 'bandpass'; f.frequency.value = 2600 + R() * 2600; f.Q.value = 5; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + .025); p.pan.value = clamp(pan, -1, 1); s.connect(f).connect(g).connect(p).connect(out); s.start(t, R() * 2, .04);
    },
    snap() {
      if (!ctx || ctx.state !== 'running') return;
      const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), t = ctx.currentTime; s.buffer = noise; f.type = 'highpass'; f.frequency.value = 1400; g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.0001, t + .09); s.connect(f).connect(g); g.connect(out); g.connect(wet); s.start(t, R(), .1);
    },
    ambience(next) {
      Object.assign(level, next); if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime; if (t - set < .25) return; set = t;
      air.gain.setTargetAtTime(.012 + level.wind * .05, t, .5); air.f.setTargetAtTime(380 + level.wind * 500, t, .6); crickets.gain.setTargetAtTime(level.night * .34, t, 1.2);
      pad.forEach(([g, k]) => g.setTargetAtTime(k * level.sun, t, 1.8));
      if (level.dawn > .02 && t > birdsAt) { bird(t + .05); birdsAt = t + (.35 + R() * 2.4) / (.25 + level.dawn); }
    },
  };
}
