// One tune, copied into the style of whatever is underneath. While the skin is wrong, some of the notes are wrong too,
// and they come right as it does. Everything is synthesised; nothing starts before the first touch.
'use strict';
function Sound() {
  let ac, bus, dry, wet, veil, master, on = false, trial = 0, beat = 0, next = 0, cover = 1, wrong = false, fb = 0, night = 0, timer = 0, purrG, bed, heart = false, quietTill = 0;
  const B = {}, C4 = 261.63, R = Math.random;
  // scale degrees, one per eighth note; null is a rest
  const TUNE = [0, null, 2, 4, 5, 4, 2, null, 3, null, 1, null, -1, null, null, null, 0, null, 2, 4, 5, 7, 4, null, 3, 2, 1, 2, 0, null, null, null];
  const BASS = [0, 0, 3, 4, 0, 5, 3, 4]; // one per half bar
  const S = { ion: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 11], hij: [0, 1, 4, 5, 7, 8, 10], lyd: [0, 2, 4, 6, 7, 9, 11], dor: [0, 2, 3, 5, 7, 9, 10] };
  const STYLE = [
    { bpm: 82, s: S.lyd, key: 0, lead: 'glass', bass: 'glass', v: .34 }, { bpm: 112, s: S.min, key: -3, lead: 'pizz', bass: 'pizz', v: .5 }, { bpm: 98, s: S.hij, key: 2, lead: 'santur', bass: 'santur', v: .34 },
    { bpm: 126, s: S.ion, key: 5, lead: 'piano', bass: 'piano', v: .34, swing: .16 }, { bpm: 124, s: S.dor, key: -2, lead: 'chip', bass: 'chip', v: .24 }, { bpm: 104, s: S.lyd, key: 3, lead: 'glass', bass: 'santur', v: .30 },
    { bpm: 58, s: S.ion, key: 5, lead: 'box', bass: 'glass', v: .30 }, { bpm: 100, s: S.ion, key: 0, lead: 'marimba', bass: 'marimba', v: .42 },
  ];
  const SR = 32000, buf = (d, f) => { const n = SR * d | 0, b = new AudioBuffer({ length: n, sampleRate: SR }), x = b.getChannelData(0); f(x, SR, n); let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); if (m) for (let i = 0; i < n; i++) x[i] /= m; for (let i = 0; i < 400; i++) x[n - 1 - i] *= i / 400; return b; };
  const partials = (d, ps, hit = 0) => buf(d, (x, sr, n) => { for (const [r, a, k] of ps) for (let i = 0; i < n; i++) { const t = i / sr; x[i] += a * Math.sin(TAU * C4 * r * t) * Math.exp(-t / k); } for (let i = 0; i < n; i++) { const t = i / sr; x[i] = x[i] * Math.min(1, t * 700) + hit * (R() - .5) * Math.exp(-t * 180); } });
  const string = (d, bright, loss, twin) => buf(d, (x, sr, n) => { for (const [dt, a] of twin ? [[1, 1], [1.004, .8]] : [[1, 1]]) { const p = Math.round(sr / (C4 * dt)), l = new Float32Array(p); let q = 0; for (let i = 0; i < p; i++) { q = mix(q, R() * 2 - 1, bright); l[i] = q; } for (let i = 0; i < n; i++) { const j = i % p, v = l[j]; x[i] += a * v; l[j] = (v + l[(j + 1) % p]) * .5 * loss; } } });
  // Every instrument is a short recording made up here. They are made while the page loads, so the first touch does not stutter.
  const MAKE = {
    glass: () => partials(2.6, [[1, 1, .9], [3.01, .22, .4], [6.23, .07, .16]], .05),
    box: () => partials(3, [[1, 1, 1.3], [4.08, .28, .5], [9.9, .07, .12]], .1),
    marimba: () => partials(1, [[1, 1, .26], [3.93, .3, .08], [9.2, .12, .03]], .2),
    pizz: () => string(.6, .55, .955),
    santur: () => string(2.4, .95, .9965, true),
    piano: () => partials(1.8, [[1, 1, .7], [2.001, .55, .5], [3.004, .32, .36], [4.01, .2, .26], [5.02, .12, .2], [6.04, .08, .14], [7.07, .05, .1]], .35),
    chip: () => buf(.6, (x, sr, n) => { for (let k = 1; k < 24; k++) for (let i = 0; i < n; i++) { const t = i / sr; x[i] += Math.sin(Math.PI * k * .3) / k * Math.cos(TAU * C4 * k * t) * Math.exp(-t * (4 + k * .9)); } }),
    tick: () => buf(.05, (x, sr, n) => { for (let i = 0; i < n; i++) x[i] = (R() - .5) * Math.exp(-i / sr * 260) + .5 * Math.sin(i / sr * TAU * 1900) * Math.exp(-i / sr * 160); }),
    wood: () => partials(.12, [[4.2, 1, .02], [6.9, .5, .012]], .4),
    drum: () => buf(.5, (x, sr, n) => { let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += TAU * (62 + 90 * Math.exp(-t * 34)) / sr; x[i] = Math.sin(p) * Math.exp(-t * 9) + .12 * (R() - .5) * Math.exp(-t * 90); } }),
    slap: () => buf(.16, (x, sr, n) => { let q = 0; for (let i = 0; i < n; i++) { const t = i / sr; q = mix(q, R() - .5, .5); x[i] = q * Math.exp(-t * 42) + .5 * Math.sin(TAU * 330 * t) * Math.exp(-t * 40); } }),
    bell: () => partials(1.4, [[8, 1, .5], [16.2, .4, .25], [21.7, .2, .15]]),
    noise: () => buf(3, (x, sr, n) => { for (let i = 0; i < n; i++) x[i] = R() - .5; }),
    brown: () => buf(6, (x, sr, n) => { let q = 0; for (let i = 0; i < n; i++) { q = q * .996 + (R() - .5) * .1; x[i] = q; } for (let i = 0; i < 9000; i++) x[i] = mix(x[n - 9000 + i], x[i], i / 9000); }),
    skin: () => buf(5, (x, sr, n) => { for (let k = 0; k < 900; k++) { const a = R() * (n - 900) | 0, f = 1500 + R() * 5200, g = R() ** 3; for (let i = 0; i < 300; i++) x[a + i] += g * Math.sin(TAU * f * i / sr) * Math.exp(-i / sr * 900); } }),
    purr: () => buf(2, (x, sr, n) => { let q = 0; for (let i = 0; i < n; i++) { const t = i / sr; q = mix(q, R() - .5, .09); x[i] = q * Math.pow(.5 + .5 * Math.sin(TAU * 24 * t), 3) + .16 * Math.sin(TAU * 96 * t) * (.5 + .5 * Math.sin(TAU * 24 * t)); } }),
  };
  const make = async rest => { if (!window.AudioBuffer) return; for (const k in MAKE) if (!B[k]) { B[k] = MAKE[k](); if (rest) await rest(); } };
  const play = (b, t, rate = 1, v = 1, pan = 0, to = bus, loop = false) => { const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate; s.loop = loop; g.gain.value = v; p.pan.value = clamp(pan, -1, 1); s.connect(g).connect(p).connect(to); s.start(Math.max(t, ac.currentTime)); s.onended = () => p.disconnect(); return { s, g }; };
  const hush = (type, f, q, to = bus) => { const l = ac.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q; l.connect(to); return l; };
  const live = () => ac && on && ac.state === 'running';
  const hz = (st, deg, oct = 0) => { const n = st.s.length, o = Math.floor(deg / n); return 2 ** ((st.key + st.s[((deg % n) + n) % n]) / 12 + o + oct); };

  const tick = (t, i) => { // one eighth note
    const st = STYLE[trial], k = i % 32, bar = Math.floor(i / 8), e = 60 / st.bpm / 2, sw = st.swing && i & 1 ? st.swing * e : 0, w = wrong ? 1 - cover : 0; t += sw;
    let n = TUNE[k]; const q = quietTill > ac.currentTime ? .35 : 1, v = st.v * q;
    const off = () => w > 0 && R() < w * .62 ? 2 ** ((R() < .5 ? 1 : -1) / 12) : 1;
    if (trial === 0 && bar % 4 > 1 && R() < .4) n = null;
    if (trial === 6) { if (night < 1) return; if (k % 2 && R() < .5) n = null; const lead = ['box', 'box', 'pizz', 'santur', 'piano', 'chip'][Math.floor(i / 16) % 6]; if (n !== null) play(B[lead], t, hz(st, n, 0), v * (lead === 'box' ? 1 : .35), Math.sin(i) * .5); if (k % 16 === 0) for (const d of [0, 4, 9]) play(B.glass, t + d * .02, hz(st, d + BASS[(i / 16 | 0) % 8 % 4] - 7, 0), .12, d * .1 - .4); return; }
    if (n !== null) {
      const f = hz(st, n, trial === 1 ? 0 : 0) * off(), p = Math.sin(i * 1.7) * .35; play(B[st.lead], t, f, v, p);
      if (trial === 2) { play(B.santur, t + e * .5, f, v * .45, -p); if (k % 8 === 4) for (let j = 1; j < 4; j++) play(B.santur, t + e * j * .25, f, v * .3, p); }
      if (trial === 3) play(B.piano, t, f * 2, v * .3, p);
      if (trial === 4) { const lag = e * (w > 0 ? .5 + w * .9 : 1); play(B.chip, t + lag * 1, f, v * .55, .6); play(B.chip, t + lag * 2, f * (w > 0 ? 1.012 : 1), v * .3, -.6); }
      if (trial === 5) { const m = 1 + Math.floor(fb * 5); for (let j = 1; j <= m; j++) play(B[j % 3 === 2 ? 'santur' : 'glass'], t + e * j * .5, f * [1, 1.5, 2, .5, 3, 4][j], v * .8 ** j, (j & 1 ? 1 : -1) * .15 * j); }
    }
    const b = BASS[Math.floor(i / 4) % 8];
    if (trial === 0) { if (k % 8 === 0) for (const d of [-7, -3, 2]) play(B.glass, t + d * .012, hz(st, b + d, 0), .13, d * .1); }
    if (trial === 1) { play(B.wood, t, i & 1 ? .75 : 1, .10 * q, i & 1 ? .5 : -.5); if (!(i & 1)) play(B.pizz, t, hz(st, i & 2 ? b + 4 : b, -2), .55 * q, -.1); }
    if (trial === 2) { if (k % 8 === 0 || k % 8 === 3) play(B.drum, t, 1.25, .42 * q); else if (k % 8 === 2 || k % 8 === 6 || k % 8 === 7 && R() < .5) play(B.slap, t, 1 + .2 * R(), .16 * q, .2); if (!(i & 3)) play(B.santur, t, hz(st, 0, -2), .28 * q, -.2); if (k % 16 === 0) play(B.santur, t, hz(st, 4, -2), .2 * q, .2); }
    if (trial === 3) { if (!(i & 1)) play(B.piano, t, hz(st, i & 2 ? b + 7 : b, i & 2 ? -1 : -2), .30 * q, -.2); if (i & 2 && !(i & 1)) play(B.piano, t, hz(st, b + 9, -1), .16 * q, -.2); if (R() < .8) play(B.tick, t + R() * .01, .85 + R() * .3, .10 * q, R() * .5); if (R() < .4) play(B.tick, t + e * .5, .9 + R() * .3, .07 * q, R() * .5); if (k === 30) play(B.bell, t, 1, .05 * q, .6); }
    if (trial === 4) { play(B.chip, t, hz(st, b, i & 1 ? -1 : -2), .15 * q); if (!(i & 1)) play(B.drum, t, 1, (i & 2 ? .16 : .34) * q); if (i & 1) play(B.tick, t, 1.8, .035 * q, .3); }
    if (trial === 5) { if (!(i & 3)) play(B.santur, t, hz(st, b, -2), .22); if (fb > .3) { if (!(i & 1)) play(B.drum, t, 1 + fb * .1, .3 * fb); play(B.slap, t + e * .5, 1.4, .06 * fb, .4 * (i & 1 ? 1 : -1)); } if (fb > .1) { const sh = (i % 48) / 48; for (let o = 0; o < 4; o++) { const x = (o + sh) / 4; play(B.glass, t, 2 ** (x * 4 - 2) * 2 ** (st.key / 12), .10 * fb * Math.sin(x * Math.PI) ** 2, x * 2 - 1); } } }
    if (trial === 7) { if (!(i & 1)) play(B.marimba, t, hz(st, i & 2 ? b + 4 : b, -1), .3 * q, -.3); if (i & 1) play(B.wood, t, 1.4, .04 * q, .5); }
  };
  const pump = () => {
    if (!live()) return; const now = ac.currentTime; if (next < now - .3) next = now + .05;
    if (trial === 5 && fb > 0) fb = Math.min(1, fb + .06 / 11);
    while (next < now + .22) { tick(next, beat++); next += 60 / (STYLE[trial].bpm * (trial === 5 ? 1 + fb * .16 : 1)) / 2; }
    if (R() < .012 && trial !== 6) { const n = 1 + R() * 4 | 0, p = R() * 1.6 - .8; for (let i = 0; i < n; i++) bub(now + i * (.05 + R() * .06), 380 + R() * 500, .035, p); }
    if (heart && (beatT -= .06) < 0) { beatT = .95; play(B.drum, now, .62, .5, 0, master); play(B.drum, now + .22, .56, .32, 0, master); }
  };
  let beatT = 0;
  const bub = (t, f, v, p = 0) => { const o = ac.createOscillator(), g = ac.createGain(), q = ac.createStereoPanner(); q.pan.value = p; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + .07); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + .09); o.connect(g).connect(q).connect(bus); o.start(t); o.stop(t + .1); };
  const sweep = (f0, f1, d, v, q = .8, type = 'bandpass') => { if (!live()) return; const t = ac.currentTime, l = hush(type, f0, q), p = play(B.noise, t, 1, 0, 0, l, true); l.frequency.setValueAtTime(f0, t); l.frequency.exponentialRampToValueAtTime(f1, t + d); p.g.gain.setValueAtTime(0, t); p.g.gain.linearRampToValueAtTime(v, t + d * .3); p.g.gain.linearRampToValueAtTime(0, t + d); p.s.stop(t + d + .02); };
  const run = (deg, dt, inst, v) => { if (!live()) return; const st = STYLE[trial], t = ac.currentTime + .02; deg.forEach((d, i) => play(B[inst], t + i * dt, hz(st, d), v, (i / deg.length) * 1.2 - .6)); };

  const api = {
    prepare: make,
    on: () => on,
    // true when this call is what brought the sound to life
    start() {
      if (ac) return false;
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; ac = new A({ latencyHint: 'interactive' }); on = true; make();
      master = ac.createGain(); master.gain.value = 0; const cp = ac.createDynamicsCompressor(); cp.threshold.value = -16; cp.ratio.value = 4; master.connect(cp).connect(ac.destination);
      veil = ac.createBiquadFilter(); veil.type = 'lowpass'; veil.frequency.value = 15000; veil.Q.value = .4; veil.connect(master); bus = ac.createGain(); dry = ac.createGain(); dry.gain.value = .8; bus.connect(dry).connect(veil);
      wet = ac.createConvolver(); const n = ac.sampleRate * 2.6 | 0, ir = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); let q = 0; for (let i = 0; i < n; i++) { const u = i / n; q = mix(q, R() * 2 - 1, .55 * (1 - u) ** 2 + .04); x[i] = q * (1 - u) ** 3; } } wet.buffer = ir; const wg = ac.createGain(); wg.gain.value = .55; bus.connect(wet).connect(wg).connect(veil);
      bed = play(B.brown, 0, 1, .10, 0, hush('lowpass', 420, .5, master), true); purrG = play(B.purr, 0, 1, 0, 0, hush('lowpass', 900, .5), true).g;
      master.gain.linearRampToValueAtTime(.95, ac.currentTime + 1.5); ac.resume(); next = ac.currentTime + .1; timer = setInterval(pump, 60);
      document.addEventListener('visibilitychange', () => { if (document.hidden) ac.suspend(); else if (on) ac.resume(); }); api.onstart && api.onstart(); return true;
    },
    toggle() { if (!ac) return; on = !on; if (on) { ac.resume(); next = ac.currentTime + .1; } else ac.suspend(); },
    trial(i) { trial = i; beat = 0; if (ac) next = Math.max(ac.currentTime + .5, 0); cover = 1; wrong = false; fb = 0; night = 0; quietTill = 0; if (ac) bed.g.gain.setTargetAtTime(.10, ac.currentTime, .5); },
    right(c) { wrong = c < .985; cover = c; },
    feedback(v) { fb = .02 * v; },
    night() { trial = 6; beat = 0; night = 1; wrong = false; if (ac) { next = ac.currentTime + 3; bed.g.gain.setTargetAtTime(.05, ac.currentTime, 2); } },
    touch(s) { if (!live()) return; const st = STYLE[trial], t = ac.currentTime; play(B[st.lead], t, hz(st, [0, 2, 4, 5, 7, 9][R() * 6 | 0], 0), .28 * s, R() - .5); play(B.skin, t, .8 + R() * .5, .16 * s).s.stop(t + .35); },
    purr(x) { if (ac && purrG) purrG.gain.setTargetAtTime(x * .55, ac.currentTime, x ? .06 : .2); },
    crackle(d) { if (!live()) return; const t = ac.currentTime, p = play(B.skin, t, 1, 0, 0, bus, true); p.g.gain.setValueAtTime(0, t); p.g.gain.linearRampToValueAtTime(.30, t + d * .2); p.g.gain.linearRampToValueAtTime(0, t + d); p.s.stop(t + d + .05); },
    startle() { if (!live()) return; const t = ac.currentTime; play(B.slap, t, .55, .6); play(B.drum, t, 1.7, .5); sweep(2600, 260, .35, .5); },
    slide() { sweep(180, 900, 1.9, .55, .6); },
    blink() { if (!live()) return; const t = ac.currentTime; play(B.wood, t, .32, .35); play(B.wood, t + .09, .42, .28); },
    reveal() { sweep(300, 2400, 1.4, .25); run([0, 2, 4, 6, 7, 9, 11, 14], .085, 'glass', .22); },
    hidden() { run([7, 4, 2, 0], .11, 'glass', .16); if (ac) quietTill = ac.currentTime + 5; },
    proud() { run([4, 4, 7], .13, STYLE[trial].lead, .34); },
    vision(v) { heart = v; beatT = .3; if (ac) { veil.frequency.cancelScheduledValues(ac.currentTime); veil.frequency.setTargetAtTime(v ? 340 : 15000, ac.currentTime, v ? .25 : .4); } },
    ink() { if (!live()) return; const t = ac.currentTime; play(B.drum, t, .5, 1.1); play(B.drum, t + .06, .33, .9); sweep(1400, 90, 2.6, 1.1, .5, 'lowpass'); for (let i = 0; i < 14; i++) bub(t + .1 + R() * 1.6, 180 + R() * 500, .07, R() * 1.6 - .8); },
  };
  return api;
}
