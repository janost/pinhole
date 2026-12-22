/* The rod is also a music box. Every note sits at a film time on Murray's side, on Dale's
   side or in the middle, and sounds when the cut passes it. Tilt the saw and the two of them
   fall out of step, because they are out of step. */
const SOUND = (() => {
  let ac, out, wet, noise, saw, rainG, on = true, level = 1.35;
  const N = { C: 0, 'C#': 1, D: 2, Eb: 3, E: 4, F: 5, G: 7, A: 9, Bb: 10, B: 11 };
  const hz = n => { const m = /^([A-G](?:#|b)?)(\d)$/.exec(n); return 440 * 2 ** ((N[m[1]] + (+m[2] + 1) * 12 - 69) / 12); };

  const score = { M: [], D: [], C: [] };
  const add = (v, t, kind, o) => score[v].push({ t, kind, vel: .5, ...o });
  /* a line is eighth notes, '-' rests, starting at film time t0 */
  function line(v, t0, text, kind, vel, step = .25) {
    text.trim().split(/\s+/).filter(x => x !== '|').forEach((n, i) => { if (n !== '-') add(v, t0 + i * step, kind, { f: hz(n), vel }); });
  }
  /* children */
  line('D', 0, 'F5 - - - A5 - - - C6 - - - A5 - - - Bb5 - - - G5 - - -', 'glass', .44);
  line('M', 0, '- - F4 - - - A4 - - - C5 - - - F4 - - - G4 - - - E4 -', 'bottle', .50);
  line('C', 6.6, 'C7 Bb6 A6 G6 F6 E6 D6 C6 Bb5 A5 G5 F5', 'glass', .16, .112);
  add('C', 8.0, 'land', { vel: .7 }); add('C', 8.35, 'land', { vel: .3 });
  add('M', 9.2, 'bottle', { f: hz('F4'), vel: .3 }); add('D', 9.4, 'glass', { f: hz('F5'), vel: .3 });
  add('M', 9.75, 'bottle', { f: hz('F4'), vel: .3 }); add('D', 9.95, 'glass', { f: hz('F5'), vel: .3 });
  ['E', 'F', 'F', 'G', 'G', 'A', 'A'].forEach((n, i) => { const t = 10.5 + i * .5; add(i & 1 ? 'D' : 'M', t, i & 1 ? 'glass' : 'bottle', { f: hz(n + (i & 1 ? 5 : 4)) * (1 + i * .012), vel: .34 + i * .05 }); add('C', t, 'thud', { f: 90 + i * 6, vel: .25 }); });
  add('C', 14.0, 'pop', { vel: .9 });
  line('C', 14.1, 'C5 E5 G5 Bb5 C6 E6 G6 Bb6', 'glass', .13, .10);
  /* the punch */
  line('C', 15.5, 'C#4 - - - C#4 - - - C#4 - C#4 -', 'bass', .32);
  add('M', 18.42, 'whoosh', { vel: .5 }); add('D', 18.42, 'whoosh', { vel: .5 });
  add('M', 18.5, 'hit', { f: 392, vel: 1 }); add('D', 18.5, 'hit', { f: 554, vel: 1 });
  add('C', 20.55, 'land', { vel: .5 });
  /* the feud: polka in D minor for two people who are not listening */
  const BARS = [
    [22, 'D3 F4 A4', 'D5 - F5 - A5 - - -', '- - - - - D4 E4 F4'], [24, 'G2 G4 Bb4', 'Bb5 - A5 - G5 - - -', 'G4 - - - - G4 A4 Bb4'],
    [26, 'A2 G4 C#5', 'A5 - G5 - E5 - C#5 -', 'A4 - - - C#4 - E4 -'], [28, 'D3 F4 A4', 'D5 E5 F5 G5 A5 B5 C#6 D6', 'D4 - - - - - A3 -'],
    [30, 'Bb2 F4 Bb4', 'D6 - - - Bb5 - F5 -', '- - Bb3 C4 D4 Eb4 F4 G4'], [32, 'G2 G4 Bb4', 'G5 - Bb5 - A5 - G5 -', 'Bb4 - - G4 - - D4 -'],
    [34, 'F2 A4 C5', '- - A5 - - - C6 -', 'F4 - - - C4 - - -'], [36, 'C3 G4 Bb4', 'C6 - E6 - G6 - - -', 'E4 - - - G4 - - -'],
    [38, 'F2 A4 C5', 'A6 - G6 - F6 - C6 -', 'A4 - - - F4 - - -'], [40, 'A2 G4 C#5', 'G5 - E5 - C#5 - - -', 'A4 - G4 - E4 - C#4 -'],
    [42, 'D3 F4 A4', 'D5 - - - A5 - - -', 'D4 E4 F4 G4 A4 B4 C#5 D5'], [44, 'G2 G4 Bb4', 'Bb5 - - A5 - - G5 -', '- - G4 - - - Bb4 -'],
    [46, 'A2 G4 C#5', 'A5 - - - E5 - G5 -', 'C#4 - - - E4 - - -'], [48, 'D3 F4 A4', 'D5 - F5 - A5 - D6 -', 'D4 - - - F4 - - -'],
    [50, 'G2 G4 Bb4', '- - D5 - - - Bb4 -', 'G4 - - - - - D4 -'], [52, 'A2 G4 C#5', '- - - - C#5 - - -', 'E4 - - - - - - -'],
    [54, 'D3 F4 A4', '- - F5 - - - - -', '- - - - - - D4 -'], [56, 'A2 - C#5', '- - - - - - E5 -', '- - A3 - - - - -']];
  BARS.forEach(([t, ch, d, m], i) => {
    const old = clamp((t - 44) / 12), [b, c1, c2] = ch.split(' '), v = .30 * (1 - old * .45);
    line('D', t, d, 'glass', .36 * (1 - old * .3)); line('M', t, m, 'bottle', .44 * (1 - old * .3));
    add('C', t, 'bass', { f: hz(b), vel: v * 1.3 }); if (old < .7) add('C', t + 1, 'bass', { f: hz(b) * 1.5, vel: v });
    if (old < .85) for (const q of [.5, 1.5]) for (const c of [c1, c2]) if (c !== '-') add('C', t + q, 'pluck', { f: hz(c), vel: v * .5 });
  });
  FILM.clashes.forEach(([t]) => { const bro = t > 34 && t < 42; add('C', t, bro ? 'thud' : 'clack', { f: bro ? 150 : 0, vel: .75 - .4 * smoothV(44, 56, t) }); });
  for (const t of [29, 32, 38.9, 43.4, 49.2]) add('C', t, 'thud', { f: 80, vel: .5 });
  /* the bench */
  line('C', 58, 'F3 - - - | - - - - | Bb2 - - - | - - - - | G2 - - - | - - - - | C3 - - -', 'bow', .30, .25);
  line('C', 58, 'A4 - - - | - - - - | D5 - - - | - - - - | Bb4 - - - | - - - - | G4 - - -', 'bow', .18, .25);
  add('C', 63.95, 'snap', { vel: .5 });
  line('M', 65.6, 'A4 - G4 - F4 - - - - - | Bb4 - A4 - G4 -', 'bottle', .40, .25);
  line('C', 65.5, 'F3 - - - - - - - | - - Bb2 - - -', 'bow', .30, .25);
  add('M', 71.5, 'bottle', { f: hz('F4'), vel: .20 }); add('C', 72.72, 'glass', { f: hz('C7'), vel: .10 });
  add('D', 72.70, 'glass', { f: hz('F5'), vel: .28 }); add('D', 72.90, 'glass', { f: hz('A5'), vel: .28 }); add('D', 73.10, 'glass', { f: hz('C6'), vel: .30 });
  for (const v in score) score[v].sort((a, b) => a.t - b.t);

  function clamp(v) { return Math.min(1, Math.max(0, v)); }
  function smoothV(a, b, v) { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); }

  function start(ctx) {
    ac = ctx || new (window.AudioContext || window.webkitAudioContext)();
    out = ac.createGain(); out.gain.value = on ? level : 0;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .22;
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08;
    out.connect(comp).connect(lim).connect(ac.destination);
    const sr = ac.sampleRate, len = sr * 2.6, ir = ac.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const k = i / len; lp += ((Math.random() * 2 - 1) - lp) * (.75 - .6 * k); d[i] = lp * Math.pow(1 - k, 3.2) * (i < sr * .012 ? i / (sr * .012) : 1); } }
    wet = ac.createConvolver(); wet.buffer = ir; const wg = ac.createGain(); wg.gain.value = .55; wet.connect(wg).connect(out);
    noise = ac.createBuffer(1, sr * 2, sr); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    /* the saw: a wet hiss with a ring in it */
    const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
    saw = { g: ac.createGain(), f: ac.createBiquadFilter(), r: ac.createBiquadFilter() }; saw.f.type = 'bandpass'; saw.f.frequency.value = 3200; saw.f.Q.value = 1.2; saw.r.type = 'bandpass'; saw.r.frequency.value = 2400; saw.r.Q.value = 38;
    saw.g.gain.value = 0; src.connect(saw.f).connect(saw.g); const rg = ac.createGain(); rg.gain.value = 5; src.connect(saw.r).connect(rg).connect(saw.g); saw.g.connect(out); saw.g.connect(wet);
    rainG = ac.createGain(); rainG.gain.value = 0; const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5200; src.connect(hp).connect(rainG).connect(out); src.start();
  }

  function node(t, pan, vol, send = .5) {
    const g = ac.createGain(), p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(out);
    const s = ac.createGain(); s.gain.value = send; p.connect(s).connect(wet); g.gain.value = vol; return g;
  }
  function osc(t, f, a, decay, dest, type = 'sine', attack = .002) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + attack + decay);
    o.connect(g).connect(dest); o.start(t); o.stop(t + attack + decay + .05); return o;
  }
  function hiss(t, f, q, a, decay, dest, attack = .001) {
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + attack + decay); s.connect(b).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + attack + decay + .05); return b;
  }
  const VOICE = {
    glass(t, e, pan) { const g = node(t, pan, e.vel * .42, .7), f = e.f; osc(t, f, 1, 1.5, g); osc(t, f * 2.32, .32, .7, g); osc(t, f * 4.25, .14, .28, g); hiss(t, Math.min(f * 5, 9000), 2, .22, .02, g); },
    bottle(t, e, pan) { const g = node(t, pan, e.vel * .62, .45), f = e.f; osc(t, f, 1, .55, g, 'sine', .018); osc(t, f * 2.01, .22, .32, g, 'triangle', .02); hiss(t, f * 1.02, 14, 1.5, .28, g, .012); },
    bass(t, e) { const g = node(t, 0, e.vel * .8, .25), f = e.f; osc(t, f, 1, .5, g, 'sine', .004); osc(t, f * 3.9, .16, .09, g); },
    pluck(t, e, pan) { const g = node(t, .1, e.vel * .6, .4), f = e.f; osc(t, f, 1, .16, g); osc(t, f * 3.1, .25, .05, g); },
    bow(t, e, pan) { const g = node(t, 0, e.vel * .42, .9), f = e.f; for (const [k, a] of [[1, 1], [2, .28], [3.01, .08]]) { const o = ac.createOscillator(), v = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); o.frequency.value = f * k; l.frequency.value = 4.6; lg.gain.value = f * k * .003; l.connect(lg).connect(o.frequency); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(a, t + .7); v.gain.setTargetAtTime(0, t + 1.3, .7); o.connect(v).connect(g); o.start(t); l.start(t); o.stop(t + 5); l.stop(t + 5); } },
    clack(t, e) { const g = node(t, 0, e.vel * .42, .6), k = .94 + Math.random() * .12; osc(t, 1870 * k, .7, .10, g); osc(t, 3140 * k, .6, .16, g); osc(t, 5210 * k, .3, .08, g); hiss(t, 4200, 1, .9, .025, g); },
    thud(t, e) { const g = node(t, 0, e.vel * .8, .2), o = osc(t, e.f * 1.7, 1, .2, g); o.frequency.exponentialRampToValueAtTime(e.f * .7, t + .12); hiss(t, 500, 1, .5, .05, g); },
    land(t, e) { VOICE.thud(t, { f: 110, vel: e.vel }); VOICE.glass(t, { f: 698, vel: e.vel * .6 }, 0); VOICE.glass(t, { f: 1046, vel: e.vel * .4 }, 0); },
    pop(t, e) { const g = node(t, 0, e.vel * .5, .4), o = osc(t, 300, 1, .12, g); o.frequency.exponentialRampToValueAtTime(1300, t + .06); hiss(t, 2400, .8, .8, .05, g); },
    snap(t, e) { const g = node(t, -.2, e.vel * .5, .6); hiss(t, 2800, .7, 1.2, .05, g); osc(t, 880, .4, .4, g); },
    whoosh(t, e, pan) { const g = node(t, pan, e.vel * .4, .3), b = hiss(t, 500, 2, 1.4, .18, g, .10); b.frequency.setValueAtTime(400, t); b.frequency.exponentialRampToValueAtTime(2600, t + .16); },
    hit(t, e, pan) { const g = node(t, pan, e.vel * .30, .9), o = osc(t, 190, 1.2, .3, g); o.frequency.exponentialRampToValueAtTime(48, t + .2); hiss(t, 900, .7, 1.4, .09, g); for (const [k, a, d] of [[1, .5, 2.6], [1.51, .3, 2.0], [2.32, .3, 1.4], [4.25, .14, .7]]) osc(t, e.f * k, a, d, g); },
  };
  const play = (e, when, pan, gain = 1) => VOICE[e.kind](when, { ...e, vel: e.vel * gain }, pan);

  /* called every frame with where each part of the cut is now, and how fast the film runs */
  const pos = { M: null, D: null, C: null };
  function sweep(now, rate, pan) {
    if (!ac || !on) { for (const v in now) pos[v] = null; return; }
    for (const v of ['M', 'D', 'C']) {
      const lt = now[v], ahead = lt + Math.max(0, rate) * .06; let p = pos[v];
      if (p === null || Math.abs(ahead - p) > 14) { pos[v] = ahead; continue; }
      const a = Math.min(p, ahead), b = Math.max(p, ahead), back = ahead < p - .12;
      if (ahead < p && !back) continue;
      const fast = (b - a) > .5; let n = 0;
      for (const e of score[v]) { if (e.t <= a) continue; if (e.t > b) break; if (++n > (fast ? 2 : 6)) break; if ((back || fast) && /hit|whoosh|bow|thud/.test(e.kind)) continue; play(e, ac.currentTime + (back || !rate ? 0 : Math.min(.08, Math.max(0, (e.t - lt) / rate))), pan[v], back || fast ? .35 : 1); }
      pos[v] = ahead;
    }
  }
  function grind(speed, tilt, rain) {
    if (!ac) return; const t = ac.currentTime;
    saw.g.gain.setTargetAtTime(Math.min(.055, speed * .016), t, .06); saw.r.frequency.setTargetAtTime(1500 + tilt * 34, t, .08); rainG.gain.setTargetAtTime(rain * .012, t, .2);
  }

  /* The last tune is a question and an answer. Dale's half always plays. */
  const BEAT = .78, LAST = { D: ['F5 A5 C6 -', '- - - -', 'D6 C6 A5 -', '- - - -', 'Bb5 A5 G5 A5', '- - - -', 'A5 - G5 -', 'F5 - - -'], M: ['- - - -', 'A4 G4 F4 -', '- - - -', 'Bb4 A4 G4 -', '- - - -', 'F4 G4 A4 C5', 'F4 - E4 -', 'A4 - - -'], C: ['F2', 'F2', 'Bb2', 'G2', 'Eb3', 'D3', 'C3', 'F2'], H: ['A3 C4', 'A3 C4', 'Bb3 D4', 'Bb3 D4', 'G3 Bb3', 'A3 D4', 'Bb3 E4', 'A3 F4'] };
  let last = null;
  function coda(active, together) {
    if (!ac || !on || !active) { last = null; return; }
    if (!last) last = { t: ac.currentTime + .5, i: 0 };
    while (last.t < ac.currentTime + .12) {
      const bar = (last.i >> 2) % 8, q = last.i & 3, d = LAST.D[bar].split(' ')[q], m = LAST.M[bar].split(' ')[q];
      if (d !== '-') play({ kind: 'glass', f: hz(d), vel: .42 }, last.t, .35);
      if (m !== '-' && together > .4) play({ kind: 'bottle', f: hz(m), vel: .55 }, last.t, -.35);
      if (q === 0) { play({ kind: 'bass', f: hz(LAST.C[bar]), vel: .28 }, last.t, 0); if (together > .4) for (const h of LAST.H[bar].split(' ')) play({ kind: 'bow', f: hz(h), vel: .30 }, last.t, 0); }
      last.t += BEAT; last.i++;
    }
  }
  function chime() { if (!ac || !on) return; ['F5', 'A5', 'C6', 'F6', 'A6'].forEach((n, i) => play({ kind: 'glass', f: hz(n), vel: .34 }, ac.currentTime + i * .07, (i - 2) * .25)); play({ kind: 'clack', vel: .5 }, ac.currentTime, 0); if (last) last = { t: ac.currentTime + 1.1, i: 0 }; }
  function mute(m) { on = !m; if (ac) out.gain.setTargetAtTime(on ? level : 0, ac.currentTime, .03); if (ac && ac.state === 'suspended' && on) ac.resume(); }
  const rest = asleep => { if (ac) asleep ? ac.suspend() : ac.resume(); };
  return { start, sweep, grind, coda, chime, mute, rest, play, score, VOICE, isOn: () => on, ctx: () => ac };
})();
