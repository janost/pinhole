// The band. Everything is synthesised: honky-tonk piano, bass, drums, brass, boots, and a hundred thousand men.
// Band owns the clock once sound is running; the picture follows it.
const Band = (() => {
  'use strict';
  const BPM = 138, SPB = 60 / BPM, BOOGIE = 180, TAU = Math.PI * 2;
  const { sin, cos, exp, pow, sqrt, min, max, abs, floor, random } = Math;
  const midi = n => 440 * pow(2, (n - 69) / 12);
  const mulberry = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // --- score ---------------------------------------------------------------
  // Twelve-bar in C, as semitones above C.
  const BARS = [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7];
  // Left hand, eight to the bar, swung.
  const LEFT = [
    [0, 12, 4, 16, 7, 19, 9, 21, 10, 22, 9, 21, 7, 19, 4, 16],              // walking octaves
    [[0, 7], [0, 7], [0, 9], [0, 9], [0, 10], [0, 10], [0, 9], [0, 9]],     // rocking fifths
    [0, 4, 7, 9, 10, 9, 7, 4],                                              // plain walk
  ];
  const A = 2 / 3, T = 1 / 3;
  // Right hand: [beat, semitones above the chord root an octave up], two bars or one.
  const LICKS = [
    [[0, [3]], [.12, [4, 7, 12]], [A, [4, 7, 12]], [1, [4, 7, 12]], [1 + A, [4, 7, 12]], [2, [4, 7, 12]], [2 + A, [7]], [3, [9]], [3 + T, [7]], [3 + A, [4]]],
    [[0, [12, 16]], [T, [12, 16]], [A, [12, 16]], [1, [12, 15]], [1 + T, [12, 15]], [1 + A, [12, 15]], [2, [12, 14]], [2 + A, [10]], [3, [9]], [3 + A, [7]]],
    [[0, [12]], [T, [10]], [A, [9]], [1, [7]], [1 + T, [6]], [1 + A, [5]], [2, [3]], [2 + .1, [4]], [2 + A, [0]], [3, [4, 7]], [3 + A, [4, 7]]],
    [[0, [0]], [T, [3]], [A, [4]], [1, [7]], [1 + A, [9]], [2, [10, 16]], [2 + A, [9, 14]], [3, [7, 12]], [3 + A, [4, 9]]],
    [[A, [4, 10, 14]], [1 + A, [4, 10, 14]], [2 + T, [4, 10, 14]], [2 + A, [5, 11, 15]], [3 + A, [4, 10, 14]]],
    [[0, [7, 12, 16]], [T, [10]], [A, [7, 12, 16]], [1, [10]], [1 + T, [7, 12, 16]], [1 + A, [10]], [2, [7, 12, 15]], [2 + T, [10]], [2 + A, [7, 12, 15]], [3, [10]], [3 + T, [7, 12, 15]], [3 + A, [10]]],
    [[0, [12, 19]], [A, [12, 18]], [1, [12, 17]], [1 + A, [12, 15]], [2, [12, 16]], [3, [7, 12]], [3 + A, [3]]],
    [[0, [4, 12]], [1, [3, 12]], [1 + A, [4, 12]], [2 + A, [7, 15]], [3 + T, [7, 14]], [3 + A, [7, 12]]]
  ];
  // [beat, length, vowel, semitones above C, consonant]
  const SCAT = [
    [0, .5, 'a', 0, 'b'], [A, .3, 'i', 3, 'd'], [1, .6, 'a', 4, 'b'], [1 + A, .3, 'u', 7, 'd'], [2, .9, 'a', 7, 'b'], [3, .3, 'i', 9, 'd'], [3 + A, .3, 'u', 7, 'b'],
    [4, .5, 'e', 4, 'd'], [4 + A, .9, 'a', 3, 'b'], [6, .3, 'u', 0, 'd'], [6 + A, .3, 'i', 3, 'b'], [7, .3, 'a', 4, 'd'], [7 + A, .3, 'u', 0, 'b'],
    [8, .28, 'i', 12, 'd'], [8 + T, .28, 'i', 12, 'd'], [8 + A, .28, 'i', 12, 'd'], [9, .6, 'a', 10, 'b'], [9 + A, .3, 'u', 9, 'd'], [10, .6, 'a', 7, 'b'], [10 + A, .3, 'i', 9, 'd'], [11, .3, 'u', 7, 'b'], [11 + A, .3, 'a', 4, 'd'],
    [12, 1.7, 'o', 7, 'w'], [14, .3, 'a', 4, 'b'], [14 + A, .3, 'i', 3, 'd'], [15, .75, 'u', 0, 'b']
  ];
  const VOWEL = { a: [760, 1180, 2550, 1, .25], e: [520, 1780, 2500, .55, .75], i: [300, 2250, 2950, .28, 1], o: [470, 800, 2500, .7, 0], u: [330, 760, 2300, .3, 0] };
  const BUGLE = [[0, 1, 67], [1, .3, 67], [1 + T, .3, 67], [1 + A, .3, 67], [2, 1.6, 72], [4, 1, 72], [5, .3, 67], [5 + T, .3, 72], [5 + A, .3, 76], [6, 1.8, 79], [8, .3, 79], [8 + T, .3, 76], [8 + A, .3, 72], [9, .3, 79], [9 + T, .3, 76], [9 + A, .3, 72], [10, .7, 76], [11, .7, 72], [12, 3.2, 79]];

  let scatAt = () => false;
  function mouth(b) { // how open and how wide the singer's mouth is
    const u = ((b - BOOGIE) % 16 + 16) % 16; let open = .06, wide = .5; for (const [t, d, v] of SCAT) if (u >= t - .05 && u < t + d) { const k = min(1, (u - t + .05) / .1) * min(1, (t + d - u) / .12), V = VOWEL[v]; open = .06 + V[3] * .95 * k; wide = .5 + (V[4] - .5) * k; } return { open, wide };
  }

  // --- samples, made not recorded --------------------------------------------
  // Runs in a worker while the title is up, so that nothing stutters once the story starts.
  function Foundry(emit) {
    const { sin, cos, exp, pow, sqrt, min, max, abs, floor } = Math, TAU = Math.PI * 2, midi = n => 440 * pow(2, (n - 69) / 12);
    const mulberry = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const VOWEL = { a: [760, 1180, 2550], e: [520, 1780, 2500], i: [300, 2250, 2950], o: [470, 800, 2500], u: [330, 760, 2300] };
    const make = (sec, rate, fill, ch) => { const n = floor(sec * rate), data = []; for (let c = 0; c < ch; c++) { const d = new Float32Array(n); fill(d, n, rate, c); data.push(d); } return { rate, data }; };
    function partial(d, f, rate, amp, tau, phase = 0) { // one decaying sine by recurrence
      const w = TAU * f / rate, k = 2 * cos(w), r = exp(-1 / (tau * rate)), n = min(d.length, floor(tau * rate * 6)); let a = amp * sin(phase), b = amp * sin(phase - w) / r; for (let i = 0; i < n; i++) { d[i] += a; const c = k * r * a - r * r * b; b = a; a = c; }
    }
    function piano(note) {
      const f0 = midi(note), sec = note < 48 ? 2.2 : note < 72 ? 1.7 : 1.1;
      return make(sec, 44100, (d, n, R, c) => {
        const rnd = mulberry(note * 7 + c), B = .00035 * pow(2, (note - 60) / 18), N = min(16, floor(9000 / f0));
        for (let h = 1; h <= N; h++) { const f = h * f0 * sqrt(1 + B * h * h); if (f > R * .45) break; const amp = pow(h, -.95) * exp(-f / 4200) * (.35 + abs(sin(h * Math.PI / 7.3))) * .3; const tau = 1.05 * pow(262 / f0, .35) / (1 + .22 * h);
          for (const det of [-5.5, 0, 6.5]) partial(d, f * pow(2, (det + (c ? 1.2 : -1.2)) / 1200), R, amp * (det ? .75 : 1), tau * (det ? 1 : .8), rnd() * .6); } // three strings, none quite in tune
        let lp = 0; for (let i = 0; i < R * .03; i++) { lp += ((rnd() * 2 - 1) - lp) * .35; d[i] += lp * exp(-i / (R * .005)) * .35; }
        const a = R * .0012; for (let i = 0; i < a; i++) d[i] *= i / a; const e = R * .08; for (let i = 0; i < e; i++) d[n - 1 - i] *= i / e;
      }, 2);
    }
    const shout = (voices, f0, f1, vowel, sec, seed) => make(sec, 24000, (d, n, R, c) => { // many men, one syllable
      const rnd = mulberry(seed + c * 99), V = VOWEL[vowel];
      for (let v = 0; v < voices; v++) { const base = (rnd() < .8 ? 105 : 175) * (1 + rnd() * .5), start = floor(rnd() * rnd() * .07 * R), len = sec * (.55 + .4 * rnd()), g = (.4 + rnd()) / voices;
        for (let h = 1; h * base < 3300; h++) { const f = h * base; let a = 0; for (let k = 0; k < 3; k++) a += [1, .7, .35][k] / (1 + pow((f - V[k] * (.94 + .12 * rnd())) / (90 + 50 * k), 2)); a *= g * 1.6; if (a < .0004) continue;
          let ph = rnd() * TAU; for (let i = start; i < min(n, start + len * R); i++) { const t = (i - start) / R, x = t / len; ph += TAU * f * (f0 + (f1 - f0) * x) / R; d[i] += a * min(1, t / .025) * pow(max(0, 1 - x), 1.3) * sin(ph); } } }
    }, 2);
    const murmur = () => { const sec = 7; return make(sec, 16000, (d, n, R, c) => { const rnd = mulberry(5 + c * 31); // men talking, too many to follow
      for (let v = 0; v < 13; v++) { const base = 90 + rnd() * 75, g = .02 + .05 * rnd() * rnd(); let t = rnd() * .3; while (t < sec - .4) { if (rnd() < .16) { t += .3 + rnd() * .9; continue; } const len = .09 + rnd() * .16, V = VOWEL['aeiou'[floor(rnd() * 5)]], fb = base * (.88 + rnd() * .3), s = floor(t * R), e = min(n, floor((t + len) * R));
        for (let h = 1; h * fb < 2700; h++) { const f = h * fb; let a = 0; for (let k = 0; k < 3; k++) a += [1, .55, .25][k] / (1 + pow((f - V[k]) / (100 + 40 * k), 2)); a *= g; if (a < .002) continue; const w = TAU * f / R, ph = rnd() * 6; for (let i = s; i < e; i++) d[i] += a * sin((i - s) / (e - s) * Math.PI) * sin(w * i + ph); } t += len * (1 + rnd() * .5); } } }, 2); };
    const boots = seed => make(.55, 24000, (d, n, R, c) => { const rnd = mulberry(seed + c * 7); // a hundred thousand left feet, not quite together
      for (let k = 0; k < 240; k++) { const t = floor((.012 + abs(rnd() + rnd() - 1) * .055) * R), g = .05 + .1 * rnd() * rnd(), dec = R * (.012 + .03 * rnd()), al = .06 + .22 * rnd(); let lp = 0, l2 = 0; for (let i = 0; i < dec * 5 && t + i < n; i++) { lp += ((rnd() * 2 - 1) - lp) * al; l2 += (lp - l2) * .5; d[t + i] += l2 * g * 2.6 * exp(-i / dec); } } partial(d, 52 + seed % 5, R, .34, .075); }, 2);
    emit('murmur', murmur()); emit('bootL', boots(1)); emit('bootR', boots(12)); emit('hey', shout(34, 1.06, .86, 'e', .55, 3)); emit('ah', shout(26, .96, 1.05, 'a', 1.1, 9)); emit('oh', shout(26, 1, .9, 'o', 1.4, 14));
    for (let n = 33; n <= 96; n += 3) emit('p' + n, piano(n));
  }
  const RAW = {};
  const got = (k, b) => { RAW[k] = b; if (ctx) cast(k); };
  function cast(k) { const r = RAW[k], b = ctx.createBuffer(r.data.length, r.data[0].length, r.rate); r.data.forEach((d, c) => b.copyToChannel(d, c)); B[k] = b; }
  function strike() { try { const w = new Worker(URL.createObjectURL(new Blob([`(${Foundry})((k,b)=>postMessage([k,b],b.data.map(d=>d.buffer)))`], { type: 'text/javascript' }))); w.onmessage = e => got(...e.data); w.onerror = e => { e.preventDefault(); if (!RAW.murmur) Foundry(got); }; } catch (e) { setTimeout(() => Foundry(got), 50); } }
  function make(ctx, sec, rate, fill, ch = 1) { const n = floor(sec * rate), b = ctx.createBuffer(ch, n, rate); for (let c = 0; c < ch; c++) fill(b.getChannelData(c), n, rate, c); return b; }
  const noise = ctx => make(ctx, 1.5, ctx.sampleRate, (d, n) => { for (let i = 0; i < n; i++) d[i] = random() * 2 - 1; });
  const hall = ctx => make(ctx, 2.3, ctx.sampleRate, (d, n, R, c) => { const rnd = mulberry(77 + c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / R; lp += ((rnd() * 2 - 1) - lp) * (.10 + .5 * exp(-t * 3)); d[i] = lp * exp(-t * 2.7) * (t < .011 ? 0 : 1); } for (let k = 1; k < 6; k++) { const i = floor((.043 * k + .019 * rnd() * k) * R); for (let q = 0; q < 60; q++) d[i + q] += (rnd() - .5) * .8 / k; } }, 2);

  // --- desk ------------------------------------------------------------------
  let ctx = null, B = {}, bus = {}, t0 = 0, next = 0, timer = 0, muted = false, live = false, rnd = mulberry(4);
  function build(context) {
    ctx = context; const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -15; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = .006; comp.release.value = .16; bus.master = g(muted && !(ctx instanceof OfflineAudioContext) ? 0 : .86); const lim = ctx.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 1.6, m = abs(x); cv[i] = Math.sign(x) * (m < .7 ? m : .7 + .27 * Math.tanh((m - .7) / .27)); } lim.curve = cv; const pre = g(1 / 1.6); comp.connect(pre); pre.connect(lim); lim.connect(bus.master); bus.master.connect(ctx.destination);
    const rev = ctx.createConvolver(); rev.buffer = hall(ctx); rev.connect(g(.55, comp)); bus.rev = rev; bus.mix = comp;
    const strip = (name, vol, send, pan) => { const s = g(vol), p = ctx.createStereoPanner(); p.pan.value = pan || 0; s.connect(p); p.connect(comp); const w = g(send); p.connect(w); w.connect(rev); bus[name] = s; };
    strip('piano', .50, .16, -.12); strip('bass', .62, .03, 0); strip('drums', .72, .13, .06); strip('brass', .30, .30, .22); strip('voice', .50, .22, 0); strip('crowd', .75, .45, 0); strip('boots', .85, .30, 0); strip('bugle', .24, .85, .35); strip('air', 1, 0, 0);
    B.noise = noise(ctx); for (const k in RAW) cast(k);
  }
  function env(v, t, a, hold, r) { const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + a + hold); g.gain.exponentialRampToValueAtTime(.0004, t + a + hold + r); return g; }
  function piano(note, t, vel, len) { let k = 33 + Math.round((note - 33) / 3) * 3; k = min(96, max(33, k)); const b = B['p' + k]; if (!b) return; const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = pow(2, (note - k) / 12); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400 + vel * 7500; const g = env(vel, t, .001, len, .09); s.connect(f); f.connect(g); g.connect(bus.piano); s.start(t); s.stop(t + len + .15); }
  function play(b, t, v, to, rate = 1, pan) { if (!b) return; const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const g = ctx.createGain(); g.gain.value = v; s.connect(g); if (pan !== undefined) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(to); } else g.connect(to); s.start(t); return s; }
  function hiss(t, v, type, f, q, dec, to) { const s = ctx.createBufferSource(); s.buffer = B.noise; const o = random() * 1.1, l = ctx.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q; const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0004, t + dec); s.connect(l); l.connect(g); g.connect(to); s.start(t, o, dec + .02); }
  const osc = (type, f, t, len, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(to); o.start(t); o.stop(t + len); return o; };
  const kick = (t, v) => { const g = env(v, t, .002, .02, .2); g.connect(bus.drums); osc('sine', 118, t, .3, g).frequency.exponentialRampToValueAtTime(46, t + .09); hiss(t, v * .25, 'lowpass', 900, .5, .02, bus.drums); };
  const snare = (t, v) => { hiss(t, v * .62, 'bandpass', 2600, .5, .13, bus.drums); hiss(t, v * .3, 'highpass', 5200, .4, .08, bus.drums); const g = env(v * .32, t, .001, .01, .08); g.connect(bus.drums); osc('triangle', 205, t, .12, g).frequency.exponentialRampToValueAtTime(150, t + .06); };
  const rim = (t, v) => { hiss(t, v * .5, 'bandpass', 1900, 2.2, .045, bus.drums); hiss(t, v * .22, 'highpass', 4200, .5, .07, bus.drums); };
  const ride = (t, v) => { hiss(t, v * .16, 'highpass', 7600, .8, .16, bus.drums); hiss(t, v * .10, 'bandpass', 5200, 9, .22, bus.drums); };
  const clap = (t, v) => { for (let i = 0; i < 5; i++) hiss(t + random() * .032, v * .20, 'bandpass', 1050 + random() * 900, 1.1, .07 + random() * .05, bus.crowd); };
  function bass(note, t, len, v) { const g = env(v, t, .006, len * .55, .12), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1100, t); f.frequency.exponentialRampToValueAtTime(260, t + .16); f.connect(g); g.connect(bus.bass); osc('triangle', midi(note), t, len + .2, f); const s = ctx.createGain(); s.gain.value = .22; s.connect(f); osc('sawtooth', midi(note), t, len + .2, s); }
  function horn(notes, t, len, v, to, bright = 1) { const g = env(v, t, .022, len * .7, .09), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(2500 * bright, t + .05); f.frequency.exponentialRampToValueAtTime(1100 * bright, t + len + .05); f.connect(g); g.connect(to); for (const n of notes) for (const d of [-6, 5]) { const o = osc('sawtooth', midi(n), t, len + .16, f); o.detune.setValueAtTime(d - 55, t); o.detune.linearRampToValueAtTime(d, t + .045); if (len > .7) { const l = ctx.createOscillator(), a = ctx.createGain(); l.frequency.value = 5.4; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(9, t + .5); l.connect(a); a.connect(o.detune); l.start(t); l.stop(t + len + .16); } } }
  function sing(t, len, vowel, note, cons, v) { // one voice through three formants
    const V = VOWEL[vowel], g = env(v, t, cons === 'w' ? .07 : .014, len * .72, .07), src = ctx.createGain(); src.gain.value = 1; g.connect(bus.voice); const f0 = midi(note);
    for (const [ty, d, a] of [['sawtooth', 0, .5], ['sawtooth', 7, .3], ['square', -4, .15]]) { const q = ctx.createGain(); q.gain.value = a; q.connect(src); const o = osc(ty, f0, t, len + .15, q); o.frequency.setValueAtTime(f0 * .93, t); o.frequency.exponentialRampToValueAtTime(f0, t + .05); o.detune.value = d; if (len > .4) { const l = ctx.createOscillator(), k = ctx.createGain(); l.frequency.value = 5.7; k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(28, t + len); l.connect(k); k.connect(o.detune); l.start(t); l.stop(t + len + .15); } }
    V.slice(0, 3).forEach((F, k) => { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = [7, 11, 13][k]; const from = cons === 'b' ? F * .55 : cons === 'd' ? (k === 1 ? 1750 : F * .8) : F * .6; b.frequency.setValueAtTime(from, t); b.frequency.exponentialRampToValueAtTime(F, t + (cons === 'w' ? .13 : .045)); const a = ctx.createGain(); a.gain.value = [2.3, 1.7, .8][k]; src.connect(b); b.connect(a); a.connect(g); });
    hiss(t, v * (cons === 'd' ? .20 : .10), 'bandpass', cons === 'd' ? 3600 : 700, 1, .018, bus.voice);
  }
  function whisper(t, len, v, pan) { const s = ctx.createBufferSource(); s.buffer = B.noise; s.loop = true; const g = env(v, t, len * .25, len * .3, len * .5), p = ctx.createStereoPanner(); p.pan.value = pan; const ks = Object.keys(VOWEL), V = VOWEL[ks[floor(random() * 5)]], W = VOWEL[ks[floor(random() * 5)]]; V.slice(0, 3).forEach((F, k) => { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 6; b.frequency.setValueAtTime(F * 1.25, t); b.frequency.linearRampToValueAtTime(W[k] * 1.25, t + len); const a = ctx.createGain(); a.gain.value = [.8, 1.4, 1.2][k]; s.connect(b); b.connect(a); a.connect(g); }); if (random() < .4) hiss(t + len * .8, v * .5, 'highpass', 4800, .7, .07, p); g.connect(p); p.connect(bus.air); p.connect(bus.rev); s.start(t, random()); s.stop(t + len + .1); }

  // --- conductor: called for every triplet, 1/3 of a beat --------------------
  let licks = []; const pick = a => a[floor(rnd() * a.length)];
  const hum = (v, j) => v * (.9 + .2 * rnd()) * (j || 1);
  function tick(k, at) { // k: triplet number from the start of the story
    const b = k / 3, t = at, beat = floor(b), third = k % 3, bar = floor(beat / 4), q = beat % 4;
    if (b < 60) { // a whisper, and one bored side drum a long way off
      const speed = min(1, max(0, (b - 14) / 26)) * (b > 52 ? max(0, (60 - b) / 8) : 1); const each = b < 14 ? .9 : 1 + speed * 5;
      if (b > 1.5 && b < 59) for (let i = 0; i < each; i++) if (b >= 14 || random() < .72) whisper(t + random() * SPB / 3, .09 + random() * .10, (b < 14 ? .30 : .16) * (1 - speed * .35), b < 14 ? -.1 + random() * .2 : random() * 1.8 - .9);
      if (b >= 12) { const v = .05 + .12 * speed; if (third === 0) rim(t, v * (q === 0 ? 1.5 : .9)); if (q === 3 && third) rim(t, v * .7); if (q === 1 && third === 2) rim(t, v * .6); }
      if (b >= 26 && b < 54 && third === 0 && q % 2 === 0) kick(t, .10 + .25 * speed); return;
    }
    if (b < 74) { if (k === 185) shout('a', t, .20, 1); if (k === 211) shout('o', t, .16, 1.12); return; }
    if (b < 96) { // it runs through the other army; laughter; the drums wake up
      const u = (b - 74) / 22; if (third === 0) play(B.murmur, t, .25 * u, bus.crowd, 1 + random() * .2).stop(t + SPB * 1.5); for (let i = 0; i < 4 * (1 - u); i++) whisper(t + random() * .14, .1, .15, random() * 1.6 - .2);
      if (b >= 80) { const n = third === 0 ? 1 : .45; snare(t, (.08 + .42 * u * u) * n); snare(t + SPB / 6, (.05 + .28 * u * u) * .5); } if (b >= 88 && third === 0) kick(t, .5); if (k === 95 * 3) shout('e', t, .7); return;
    }
    if (b < 138) { // the charge
      const u = b - 96, foot = beat & 1; if (third === 0) { play(foot ? B.bootL : B.bootR, t, .55 + .35 * min(1, u / 14), bus.boots); kick(t, .75); }
      snare(t, third === 0 ? (q === 0 ? .6 : .42) : .2); if (q === 3) snare(t + SPB / 6, .22); if (third === 0 && q === 0 && bar % 2 === 0) hiss(t, .10, 'highpass', 4500, .5, 1.1, bus.drums);
      for (const [bt, len, n] of BUGLE) { const s = Math.round((bt + (u < 20 ? 0 : 20)) * 3); if (s === u * 3 && (u < 20 || u < 40)) horn([n], t, len * SPB, .8, bus.bugle, 1.5); }
      if (third === 0) { const line = [36, 36, 43, 36, 41, 41, 43, 43]; bass(line[(u | 0) % 8], t, SPB * .7, .5); } if (u > 14 && u < 34 && third === 0 && random() < .7) shout(pick(['a', 'e', 'o']), t + random() * .1, .3, .9 + random() * .3); return;
    }
    if (b < 148) { if (k === 138 * 3) { play(B.bootL, t, 1.1, bus.boots, .92); play(B.bootR, t + .015, 1.1, bus.boots, .85); kick(t, 1); } if (k === 147 * 3 + 1 || k === 147 * 3 + 2) rim(t, .4); return; } // attention
    if (b < BOOGIE) { // the words go up, one stamp each, and somebody finds a piano
      const u = b - 148; if (third === 0) { if (q % 2 === 0) { play(beat & 2 ? B.bootL : B.bootR, t, .75, bus.boots); kick(t, .7); } else clap(t, .5); }
      if (u >= 8 && third !== 1) ride(t, third ? .5 : .8); if (u >= 8 && third === 0) { bass(36 + LEFT[2][(u | 0) % 8], t, SPB * .8, .62); }
      if (u >= 16 && third !== 1) { const s = ((beat % 8) * 2 + (third ? 1 : 0)); piano(36 + LEFT[0][s], t, hum(.42), SPB * .5); }
      if (u >= 24 && u < 30 && third !== 1) piano(third ? 79 : 82 - (u | 0) % 3, t, hum(.35), .15); if (u >= 30) { snare(t, .35 + .2 * (u - 30)); snare(t + SPB / 6, .3); piano(72 + (k % 6) * 2, t, .5, .12); } if (k === 179 * 3) shout('e', t, .6); return;
    }
    // --- the boogie ---
    const f = beat - BOOGIE, ch = floor(f / 48), bb = floor((f % 48) / 4), root = BARS[bb], sty = ch % 10, scat = scatAt(ch), soft = sty === 3 || sty === 8, stop = sty === 4 && bb < 4;
    const s8 = third === 0 ? 0 : third === 2 ? 1 : -1; const v = soft ? .62 : 1;
    if (k === BOOGIE * 3) { shout('a', t, .9); hiss(t, .35, 'highpass', 3800, .4, 1.6, bus.drums); }
    if (f % 48 === 0 && third === 0 && ch) { hiss(t, .22, 'highpass', 4200, .4, 1.3, bus.drums); if (!soft) shout('e', t, .4); }
    if (stop) { // stop time: one hit, then feet
      if (q === 0 && third === 0) { kick(t, 1); snare(t, .7); piano(36 + root, t, .8, .2); piano(48 + root, t, .7, .2); [60, 64, 67, 70].forEach(n => piano(n + root, t, .55, .18)); horn([60 + root, 64 + root, 70 + root], t, .13, .7, bus.brass, 1.2); }
      else if (third === 0) { play(q & 1 ? B.bootL : B.bootR, t, .6, bus.boots); clap(t, .5); } else if (third === 2 && q === 3) shout('e', t, .45);
    } else {
      if (s8 >= 0) { const L = LEFT[sty === 1 || sty === 7 ? 1 : 0]; const i = L.length === 16 ? ((bb % 2) * 8 + q * 2 + s8) : q * 2 + s8; const n = L[i], r = 36 + root; for (const x of Array.isArray(n) ? n : [n]) piano(r + x + (Array.isArray(n) ? 12 : 0), t, hum((s8 ? .40 : .52) * v), SPB * (s8 ? .30 : .55)); }
      if (third === 0) { bass(36 + root + LEFT[2][(bb % 2) * 4 + q], t, SPB * .8, .60 * v); kick(t, (q % 2 ? .42 : .68) * v); if (q % 2) { snare(t, .50 * v); clap(t, .55 * v); play(q === 1 ? B.bootL : B.bootR, t, .34 * v, bus.boots); } else play(B.bootR, t, .16, bus.boots, 1.1); }
      if (s8 === 0 || (s8 === 1 && q % 2)) ride(t, s8 ? .6 : .9); if (bb === 11 && q === 3) snare(t, .4); if (bb % 4 === 3 && q === 3 && third === 2 && !soft) shout('e', t, .28);
    }
    // right hand, one lick a bar, sitting out while someone sings
    if (third === 0 && q === 0) { const pool = scat ? [4, 7] : soft ? [6, 7, 5] : sty === 0 ? [[0, 0, 3, 2], [0, 0, 3, 2], [1, 2, 5, 3]][floor(bb / 4)] : sty === 2 ? [5, 1, 5, 2] : [0, 1, 2, 3, 5, 6, 7]; const l = sty === 0 || sty === 2 ? pool[bb % 4] : pick(pool); if (!stop) for (const [bt, ns] of LICKS[l]) for (const n of ns) piano(60 + root + n + (sty === 2 || sty === 6 ? 12 : 0), t + bt * SPB + rnd() * .006, hum((scat ? .26 : .46) * (soft ? .75 : 1)), SPB * .42); }
    if (scat) { const u = (f % 16) + third / 3; for (const [bt, len, vw, n, c] of SCAT) if (abs(bt - u) < .02) { let m = n; if (root === 5 && (n === 4)) m = 3; sing(t, len * SPB, vw, 60 + m, c, .55); if (!soft) sing(t, len * SPB, vw, 48 + m, c, .30); } }
    if (!scat && (sty === 2 || sty === 5 || sty === 6 || sty === 9) && !stop) { const R = [[0, .3], [2, .22], [5, .5], [8, .22], [9, .9]], u = (q * 3 + third); for (const [s, l] of R) if (s === u && bb !== 11) horn([64, 67, 70, sty === 6 ? 76 : 60].map(n => n + root - (root > 6 ? 0 : 0)), t, l * SPB, .62, bus.brass); }
    if (soft && q === 0 && third === 0 && bb % 2 === 0) { horn([52 + root, 58 + root, 64 + root], t, SPB * 7.4, .42, bus.brass, .42); play(B.oh, t, .30, bus.crowd, pow(2, root / 12)); }
  }
  function shout(v, t, g, rate = 1) { play(v === 'e' ? B.hey : v === 'a' ? B.ah : B.oh, t, g, bus.crowd, rate); }

  function pump() { if (!ctx || ctx.state !== 'running' || !live) return; const horizon = ctx.currentTime + .28; let at = t0 + next / 3 * SPB; if (at < ctx.currentTime - .3) { next = Math.ceil((ctx.currentTime - t0) / SPB * 3); at = t0 + next / 3 * SPB; } while (at < horizon) { if (at > ctx.currentTime - .02) tick(next, max(at, ctx.currentTime)); next++; at = t0 + next / 3 * SPB; } }
  function ambience() { // wind over snow and men waiting
    const w = ctx.createBufferSource(); w.buffer = B.noise; w.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 340; f.Q.value = .7; const l = ctx.createOscillator(), a = ctx.createGain(); l.frequency.value = .09; a.gain.value = 160; l.connect(a); a.connect(f.frequency); l.start(); bus.wind = ctx.createGain(); bus.wind.gain.value = .05; w.connect(f); f.connect(bus.wind); bus.wind.connect(bus.mix); w.start(); bus.men = ctx.createGain(); bus.men.gain.value = 0; bus.men.connect(bus.crowd);
    const loop = () => { if (!B.murmur) return setTimeout(loop, 200); const m = ctx.createBufferSource(); m.buffer = B.murmur; m.loop = true; m.connect(bus.men); m.start(); }; loop();
  }
  strike();
  return {
    BPM, mouth, set scatAt(f) { scatAt = f; },
    start() { if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; build(new C()); ambience(); timer = setInterval(pump, 40); } ctx.resume(); },
    sync(b) { live = true; if (!ctx) return; t0 = ctx.currentTime + .06 - b * SPB; next = Math.ceil(b * 3); },
    // the picture asks what beat it is; the sound card answers
    follow(guess) { if (!ctx || ctx.state !== 'running' || !live) { if (ctx) { t0 = ctx.currentTime - guess * SPB; next = max(next, Math.ceil(guess * 3)); } return guess; } const real = (ctx.currentTime - (ctx.outputLatency || .02) - t0) / SPB, d = real - guess; return abs(d) > .6 ? real : guess + d * .12; },
    get muted() { return muted; },
    level() { return bus.master ? bus.master.gain.value : null; },
    toggle() { muted = !muted; if (ctx) bus.master.gain.setTargetAtTime(muted ? 0 : .86, ctx.currentTime, .05); return muted; },
    cheer(v) { if (ctx && B.hey) shout(random() < .5 ? 'e' : 'a', ctx.currentTime + .02, v * .8, .9 + random() * .3); },
    listen(h, night) { if (!ctx || !bus.men) return; const t = ctx.currentTime, low = h < 12 ? 1 : h < 60 ? .5 : .18; bus.men.gain.setTargetAtTime(low * .55, t, .4); bus.wind.gain.setTargetAtTime(h > 60 ? .055 : .03, t, .6); },
    pause(p) { if (!ctx) return; p ? ctx.suspend() : ctx.resume(); },
    // offline bounce, used to check levels
    async bounce(b0, b1) { const O = new OfflineAudioContext(2, floor((b1 - b0) * SPB * 44100), 44100), keep = [ctx, B, bus]; B = {}; bus = {}; build(O); for (let k = Math.ceil(b0 * 3); k < b1 * 3; k++) tick(k, (k / 3 - b0) * SPB); const r = await O.startRendering(); [ctx, B, bus] = keep; return r; }
  };
})();
