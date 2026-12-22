// Everything here is wood, wind and a held breath. Spruce is what soundboards are made of, so the shingles
// ring as they land: whole-tone while it is pretending (Johnson's "You've Got to Be Modernistic" lives in that
// scale), and in Ahavah Rabbah once it is not. The nigun inside was written for this.
(function () {
  'use strict';
  const { sin, cos, exp, pow, random, max, min, PI, floor } = Math, TAU = PI * 2;
  let ac, out, dry, verb, B = {}, on = false, wind, windG, flap, flapG, flapF, rush, rushG, creak, creakG, drone, choir, muted = false, tuneAt = 0, last = {}, warm = null;

  const mk = (sec, ch, fn) => { const n = floor(sec * ac.sampleRate), b = ac.createBuffer(ch, n, ac.sampleRate); for (let c = 0; c < ch; c++) fn(b.getChannelData(c), n, ac.sampleRate, c); return b; };
  // a struck spruce bar: free-bar partials, each dying faster than the last
  function bar_(d, n, sr, f, at, amp, damp) { const P = [[1, 1, 1], [2.756, .42, .42], [5.404, .2, .2], [8.93, .09, .1]], o = floor(at * sr); for (const [r, a, t] of P) { if (f * r > sr * .45) continue; const w = TAU * f * r / sr, k = exp(-1 / (sr * damp * t)); let e = amp * a, len = min(n - o, floor(sr * damp * t * 7)); const ph = random() * TAU; for (let i = 0; i < len; i++) { d[o + i] += sin(w * i + ph) * e * min(1, i / 18); e *= k; } } }

  function build() {
    const sr = ac.sampleRate;
    B.noise = mk(4, 2, (d, n) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = random() * 2 - 1; a = .985 * a + w * .13; b = .7 * b + w * .3; d[i] = a * .6 + b * .16; } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); } });
    // thousands of boards knocking together, seamless
    B.clatter = mk(3.2, 2, (d, n, sr) => { const t = new Float32Array(n * 2); for (let i = 0; i < 1500; i++) bar_(t, n * 2, sr, 380 * pow(2, random() * 2.7), random() * 3.2, .035 + random() * random() * .1, .012 + random() * .03); for (let i = 0; i < n; i++) d[i] = t[i] + t[i + n]; });
    B.thump = mk(.5, 1, (d, n, sr) => { let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += TAU * (41 + 38 * exp(-t * 30)) / sr; d[i] = sin(p) * exp(-t * 11) * min(1, t * 300) * .9 + (random() - .5) * .05 * exp(-t * 60); } });
    B.snap = mk(.35, 2, (d, n, sr) => { for (let j = 0; j < 9; j++) bar_(d, n, sr, 700 + random() * 2600, j * .011 * random() * 2, .3 * (1 - j / 10), .012); });
    B.ir = mk(3.4, 2, (d, n, sr, c) => { let l = 0; for (let i = 0; i < n; i++) { const t = i / sr, k = min(.85, .22 + t * .3); l = l * k + (random() * 2 - 1) * (1 - k); d[i] = l * exp(-t * 2.0) * (t < .012 ? 0 : 1); } for (const [a, g] of [[.013, .5], [.021, .42], [.034, .3], [.047, .24]]) d[floor((a + c * .003) * sr)] += g; });
  }
  const NOTE = { whole: [0, 2, 4, 6, 8, 10], freygish: [0, 1, 4, 5, 7, 8, 10] };
  const hz = m => 440 * pow(2, (m - 69) / 12);
  const deg = (scale, i) => scale[((i % scale.length) + scale.length) % scale.length] + 12 * floor(i / scale.length);
  function play(buf, g, o = {}) { const s = ac.createBufferSource(), a = ac.createGain(), p = ac.createStereoPanner(); s.buffer = buf; s.playbackRate.value = o.rate || 1; a.gain.value = g; p.pan.value = o.pan || 0; s.connect(a).connect(p); p.connect(dry); if (o.wet !== 0) { const w = ac.createGain(); w.gain.value = o.wet == null ? .35 : o.wet; p.connect(w).connect(verb); } s.start(o.at || ac.currentTime); }
  const cache = {}; const tap = m => cache[m] || (cache[m] = mk(.9, 1, (d, n, sr) => { bar_(d, n, sr, hz(m), 0, .5, .16); for (let i = 0; i < 260; i++) d[i] += (random() - .5) * .35 * (1 - i / 260); }));
  function loop(buf, node, rate) { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate || 1; s.connect(node); s.start(ac.currentTime, random() * 2); return s; }
  const gain = v => { const g = ac.createGain(); g.gain.value = v; return g; }, filt = (t, f, q) => { const b = ac.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q || .7; return b; };
  const to = (p, v, t) => p.setTargetAtTime(v, ac.currentTime, t || .15);

  // a few low voices humming: saw through vowel formants
  function voice(m, at, len, g, from) {
    const f = hz(m), e = gain(0), n = 3; const F = [[340, 7, 1], [760, 8, .5], [2350, 9, .07]].map(([q, k, a]) => { const b = filt('bandpass', q, k), h = gain(a * 2.4); b.connect(h).connect(e); return b; }), body = filt('lowpass', 260, .5), bg = gain(.35); body.connect(bg).connect(e);
    for (let i = 0; i < n; i++) { const o = ac.createOscillator(), v = ac.createOscillator(), vg = gain(f * .0065); o.type = 'sawtooth'; o.frequency.setValueAtTime(from ? hz(from) : f * .985, at + i * .02); o.frequency.exponentialRampToValueAtTime(f, at + .13 + i * .03); o.detune.value = (i - 1) * 9 + (random() - .5) * 5; v.frequency.value = 4.7 + random() * .8; v.connect(vg).connect(o.frequency); F.forEach(b => o.connect(b)); o.connect(body); o.start(at); v.start(at + .1); o.stop(at + len + .5); v.stop(at + len + .5); }
    e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(g, at + .16); e.gain.setValueAtTime(g, at + max(.17, len - .22)); e.gain.linearRampToValueAtTime(0, at + len + .3); e.connect(choir);
  }
  // twelve bars of four: [scale degree in D freygish, beats]
  const TUNE = [[0, 1.5], [1, .5], [2, 2], [2, 1], [3, 1], [2, 1], [1, 1], [0, 3], [null, 1], [2, 1.5], [3, .5], [4, 2], [5, 1], [4, .5], [3, .5], [2, 1], [3, 1], [1, 3], [null, 1],
    [4, 1.5], [5, .5], [6, 1], [7, 1], [6, .5], [5, .5], [4, 1], [5, .5], [4, .5], [3, 1], [2, 3], [null, 1], [3, 1], [2, 1], [1, 1], [2, .5], [1, .5], [0, 1.5], [-1, .5], [0, 4], [null, 2]];
  const BASS = [[0, 4], [0, 4], [0, 4], [0, 4], [3, 4], [-1, 4], [3, 4], [3, 4], [0, 4], [-1, 4], [0, 8]];
  let score = [], verse = 0;
  // queue one verse; first time a single voice, then the others come in under it
  function sing(at) {
    const q = .8, ev = []; let t = at, prev = null; const v = verse++;
    for (const [d, l] of TUNE) { if (d !== null) { const m = 50 + deg(NOTE.freygish, d), p = prev, T = t; ev.push([T, () => { voice(m, T, l * q, .12, p); if (v > 0) voice(m - 12, T + .03, l * q, .07); if (v > 1) voice(m + 12, T + .05, l * q, .022); }]); prev = m; } else prev = null; t += l * q; }
    let b = at; for (const [d, l] of BASS) { const r = 38 + deg(NOTE.freygish, d), T = b; ev.push([T, () => { voice(r, T, l * q, v ? .085 : .05); if (v) voice(r + 7, T + .1, l * q, .04); }]); b += l * q; }
    score = ev.sort((x, y) => x[0] - y[0]); return max(t, b);
  }

  const S = {
    start(m) {
      if (ac) { if (ac.state === 'suspended' && !document.hidden) ac.resume(); return; }
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return; muted = m; S.wire(new C()); ac.resume();
    },
    wire(ctx) { // separate so the mix can be rendered offline
      ac = ctx; build(); out = gain(muted ? 0 : .8); const c = ac.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 5; c.attack.value = .004; c.release.value = .2; out.connect(c).connect(ac.destination); S.out = out;
      dry = gain(1); dry.connect(out); warm = gain(1); warm.connect(out); verb = ac.createConvolver(); verb.buffer = B.ir; const vg = gain(.55); verb.connect(vg).connect(out);
      choir = gain(1); const c1 = gain(1.0), c2 = gain(1.5); choir.connect(c1).connect(warm); choir.connect(c2).connect(verb);
      wind = filt('bandpass', 420, .6); windG = gain(0); loop(B.noise, wind, .8); wind.connect(windG).connect(out); const lfo = ac.createOscillator(), lg = gain(170); lfo.frequency.value = .07; lfo.connect(lg).connect(wind.frequency); lfo.start();
      flapF = filt('lowpass', 1400, .5); flapG = gain(0); loop(B.clatter, flapF, 1); loop(B.clatter, flapF, .74); flapF.connect(flapG); flapG.connect(dry); const fw = gain(.4); flapG.connect(fw).connect(verb);
      rush = filt('bandpass', 700, .5); rushG = gain(0); loop(B.noise, rush, 1.6); rush.connect(rushG).connect(dry);
      // purr: a slow rasp on a wooden box
      creakG = gain(0); const cr = ac.createOscillator(), sh = ac.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = pow(max(0, x), 9); } sh.curve = cv; cr.frequency.value = 23; const cn = gain(0); loop(B.noise, cn, .5); cr.connect(sh).connect(cn.gain); const b1 = filt('bandpass', 190, 3), b2 = filt('bandpass', 430, 5); cn.connect(b1).connect(creakG); cn.connect(b2).connect(creakG); creakG.connect(dry); const cw = gain(.25); creakG.connect(cw).connect(verb); cr.start(); creak = cr;
      drone = gain(0); for (const [m, a] of [[38, .5], [45, .3], [50, .16]]) { const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m); const g = gain(a); o.connect(g).connect(drone); o.start(); } const dl = filt('lowpass', 420, .4); drone.connect(dl).connect(warm); drone.connect(verb);
      on = true;
    },
    mute(m) { muted = m; if (on) to(out.gain, m ? 0 : .8, .05); },
    hush(h) { if (ac && ac.suspend) h ? ac.suspend() : ac.resume(); },
    twig() { if (on) play(B.snap, .55, { rate: .8 + random() * .5, pan: random() * .8 - .4 }); },
    flush(k) { if (!on) return; const t = ac.currentTime; for (let i = 0; i < 16; i++) play(B.snap, k * .4 * (1 - i / 22), { at: t + pow(i / 16, .8) * .7, rate: .55 + random() * .9, pan: random() * 1.6 - .8 }); if (k > .5) play(B.thump, .8 * k, { at: t, rate: .8 }); },
    beat(f, inside) { if (!on) return; const t = ac.currentTime, g = .16 + f * .75; play(B.thump, g, { at: t, wet: .12 }); play(B.thump, g * .6, { at: t + max(.12, .26 - f * .13), rate: 1.18, wet: .12 }); },
    land(list, truth) {
      if (!on) return; const t = ac.currentTime, few = list.length < 3; if (!few && t < (last.l || 0)) return; last.l = t + (truth ? .075 : .036) * (.6 + random() * .8);
      const sc = truth ? NOTE.freygish : NOTE.whole, h = list[floor(random() * list.length)] || 0, i = few ? 3 + floor(random() * 5) : floor(h * (truth ? 19 : 16) + random() * 2.4);
      play(tap((truth ? 50 : 53) + deg(sc, i)), (truth ? .26 : .17) * (.6 + random() * .6), { pan: random() * 1.4 - .7, wet: truth ? .7 : .4 }); // the last few stragglers always get heard
    },
    set(s) {
      if (!on) return; const near = min(1, s.near), a = s.air, t = ac.currentTime; if (t < (last.t || 0)) return; last.t = t + .04;
      to(windG.gain, (.10 + .05 * s.dusk) * (1 - s.inside * .82) + a * .04, .6);
      to(flapG.gain, a * (.10 + near * .75) * (s.mode === 'turn' || s.mode === 'leave' ? .5 : 1), .12); to(flapF.frequency, 700 + near * 5200, .15); to(rushG.gain, a * (.03 + near * .5), .15); to(rush.frequency, 420 + near * 900, .2);
      to(creakG.gain, s.pet * 1.5, .2); to(creak.frequency, 21 + s.pet * 3, .4); to(drone.gain, s.inside * .085 + (s.mode === 'leave' && s.tm < 26 ? .05 : 0) + (s.mode === 'true' || s.mode === 'enter' ? .035 : 0), 1.8);
      if (s.mode === 'enter' && s.tm > 9 && !tuneAt) { verse = 0; to(choir.gain, 1, .1); tuneAt = sing(t + .5); }
      else if (s.mode === 'inside' && t > tuneAt - .4) tuneAt = sing(max(t, tuneAt) + .2);
      else if (s.mode === 'leave' && tuneAt) { tuneAt = 0; score = []; to(choir.gain, 0, 2.5); }
      while (score.length && score[0][0] < t + .4) score.shift()[1]();
    }
  };
  window.Sound = S;
})();
