// The phrase every bird sings: [step, midi note, length in steps]. It loops every LOOP steps.
export const PHRASE = [[0, 74, .8], [1, 78, .8], [2, 81, .8], [3, 83, .5], [3.5, 81, .5], [5, 78, .8], [6, 76, 1.4]];
export const STEP = .19, LOOP = 16;

const hz = m => 440 * 2 ** ((m - 69) / 12);
// One chord per wall under a phrase that never changes, then home to D out of doors.
const CHORDS = [[38, 50, 57, 62, 66], [35, 47, 54, 62, 66], [31, 43, 55, 59, 66], [40, 52, 55, 62, 67], [33, 45, 57, 62, 64], [26, 38, 50, 57, 62, 66, 69]];

// Everything is synthesised. Silent until the first press, because browsers insist.
export function createSound(S) {
  let ac = null, out, wet, noise, t0 = 0, n = 0, pads = [], chord = -1, muted = false;

  const env = (g, t, peak, a, d, curve = .0001) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(curve, t + a + d); };
  const strip = (pan, dry, send) => {
    const g = ac.createGain(), p = ac.createStereoPanner(), s = ac.createGain();
    p.pan.value = Math.max(-1, Math.min(1, pan)); g.gain.value = dry; s.gain.value = send;
    p.connect(g).connect(out); p.connect(s).connect(wet);
    return p;
  };

  // A whistled note: a sine that scoops up to pitch, with a little breath and a second partial.
  function whistle(m, t, len, gain, pan, { bend = .82, send = .5, vib = 9 } = {}) {
    const f = hz(m + 12), o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), g2 = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain();
    for (const [x, k] of [[o, 1], [o2, 2.001]]) { x.frequency.setValueAtTime(f * k * bend, t); x.frequency.exponentialRampToValueAtTime(f * k, t + .035); x.frequency.setValueAtTime(f * k, t + len * .7); x.frequency.exponentialRampToValueAtTime(f * k * .97, t + len + .05); }
    l.frequency.value = 26; lg.gain.value = vib; l.connect(lg); lg.connect(o.detune); lg.connect(o2.detune);
    g2.gain.value = .13;
    env(g, t, gain, .014, len + .05);
    o.connect(g); o2.connect(g2).connect(g); g.connect(strip(pan, 1, send));
    for (const x of [o, o2, l]) { x.start(t); x.stop(t + len + .12); }
  }
  // A wooden bar, for warmth under the whistles.
  function bar(m, t, gain, pan, send = .35) {
    const f = hz(m), s = strip(pan, 1, send);
    for (const [k, a, d] of [[1, 1, .7], [3.93, .28, .16], [9.2, .1, .05]]) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = f * k; env(g, t, gain * a, .003, d); o.connect(g).connect(s); o.start(t); o.stop(t + d + .05);
    }
  }
  function hiss(t, dur, type, f0, f1, q, gain, pan = 0, send = .2, a = .004) {
    const b = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    b.buffer = noise; b.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, gain, a, dur); b.connect(f).connect(g).connect(strip(pan, 1, send));
    b.start(t, Math.random()); b.stop(t + dur + a + .05);
  }
  function thud(t, f, gain, d = .32) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(f * 2.4, t); o.frequency.exponentialRampToValueAtTime(f, t + .06);
    env(g, t, gain, .003, d); o.connect(g).connect(strip(0, 1, .25)); o.start(t); o.stop(t + d + .1);
  }
  function setChord(k, gain = .05) {
    if (!ac || chord === k) return;
    chord = k;
    const t = ac.currentTime;
    for (const p of pads) { p.g.gain.cancelScheduledValues(t); p.g.gain.setTargetAtTime(0, t, .7); p.o.forEach(o => o.stop(t + 5)); }
    pads = [];
    if (k < 0) return;
    CHORDS[k].forEach((m, i) => {
      const g = ac.createGain(), f = ac.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.setValueAtTime(260 + i * 60, t); f.frequency.linearRampToValueAtTime(700 + i * 240 + k * 160, t + 4); f.Q.value = .4;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(i ? gain * (1 - i * .08) : gain * 2.4, t + 1.6);
      const o = (i ? [-7, 6] : [0]).map(c => { const x = ac.createOscillator(); x.type = i ? 'sawtooth' : 'triangle'; x.frequency.value = hz(m); x.detune.value = c; x.connect(f); x.start(t); return x; });
      f.connect(g).connect(strip((i % 2 ? 1 : -1) * i * .14, 1, .5));
      pads.push({ g, o });
    });
  }

  const panOf = b => b ? Math.max(-.9, Math.min(.9, (b.x - S.cam.x) / 5)) : 0;

  // Who is singing, and how far behind.
  function voices() {
    const ph = S.phase, r = S.rogue;
    if (ph === 'unison' && S.pt < 2) return [];
    if (ph === 'unison') return [{ lag: 0, choir: 1 }];
    if (ph === 'late' || ph === 'thief' || ph === 'form') {
      const d = r ? Math.hypot(r.x - S.ptr.wx, r.y - S.ptr.wy) : 9;
      return [{ lag: 0, choir: 1 }, { lag: ph === 'late' ? 2 : 3, pan: panOf(r), gain: .1 + .13 * Math.exp(-d * d * .5) }];
    }
    if (ph === 'riot' && S.pt > 3.4 || ph === 'flight') return Array.from({ length: ph === 'riot' ? 2 : Math.min(8, 3 + S.near * 1.3) }, (_, i) => ({ lag: i * 2, pan: ((i * .618) % 1) * 1.6 - .8, gain: .05, bar: 1, oct: [0, -12, 0, 12][i % 4] }));
    if (ph === 'outdoors') { const k = Math.min(1, Math.max(0, (22 - S.pt) / 8)); return k ? Array.from({ length: 8 }, (_, i) => ({ lag: i * 2, pan: ((i * .618) % 1) * 1.8 - .9, gain: .05 * k + .001, bar: i < 5, oct: [0, -12, 0, 12][i % 4] })) : []; }
    return [];
  }
  function tick() {
    if (!ac || ac.state !== 'running') return;
    const now = ac.currentTime;
    if (now - t0 > n * STEP + 1) n = Math.ceil((now - t0) / STEP);
    while (t0 + n * STEP < now + .14) {
      const at = t0 + n * STEP;
      for (const v of voices()) {
        const s = (((n - v.lag) % LOOP) + LOOP) % LOOP;
        for (const [p, m, len] of PHRASE) if (Math.floor(p) === s) {
          const t = at + (p - s) * STEP, L = len * STEP;
          if (v.choir) {
            for (const [pan, d, k] of [[-.6, .0, .07], [.6, .008, .07], [0, .016, .055]]) whistle(m, t + d, L, k, pan, { vib: 5 + pan * 6 });
            bar(m - 12, t, .16, 0); bar(m, t, .05, 0);
          } else {
            whistle(m, t, L, v.gain, v.pan);
            if (v.bar) bar(m + v.oct, t, .055, v.pan);
          }
        }
      }
      if ((S.phase === 'flight' || S.phase === 'outdoors' && S.pt < 16) && n % 4 === 0) {
        thud(at, n % 16 ? 62 : 49, n % 16 ? .16 : .3, .25);
        if (n % 8 === 4) hiss(at, .05, 'highpass', 5000, 7000, .5, .02, .3);
      }
      n++;
    }
  }

  const api = {
    time: t => ac && ac.state === 'running' ? ac.currentTime - t0 : t,
    unlock() {
      if (ac) { if (ac.state !== 'running' && !document.hidden) ac.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      const comp = ac.createDynamicsCompressor(), room = ac.createConvolver();
      out = ac.createGain(); wet = ac.createGain();
      out.gain.value = .85; wet.gain.value = .55;
      const sr = ac.sampleRate, ir = ac.createBuffer(2, sr * 2.4, sr);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2 * (i < 400 ? i / 400 : 1); }
      room.buffer = ir;
      noise = ac.createBuffer(1, sr * 2, sr);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      wet.connect(room).connect(out); out.connect(comp).connect(ac.destination);
      t0 = ac.currentTime + .05; n = 0;
      setInterval(tick, 25);
      document.addEventListener('visibilitychange', () => document.hidden ? ac.suspend() : ac.resume());
      addEventListener('keydown', e => { if (e.key === 'm') { muted = !muted; out.gain.setTargetAtTime(muted ? 0 : .85, ac.currentTime, .05); } });
    },
    // A printing block: wood on paper, and one more note of the chord each time.
    thump(i) {
      if (!ac) return;
      const t = ac.currentTime;
      thud(t, 46, .7); hiss(t, .09, 'lowpass', 1800, 300, .7, .4); hiss(t + .28, .16, 'bandpass', 2200, 5200, .8, .05, 0, .3, .04);
      bar([38, 45, 50, 54, 57, 62][i], t, .3, 0, .6);
      if (i === 5) [74, 78, 81, 86].forEach((m, k) => whistle(m, t + .1 + k * .07, .09, .05, k * .4 - .6));
    },
    press(found) {
      if (!ac) return;
      const t = ac.currentTime;
      [62, 69, 74, 78].forEach((m, k) => bar(m + (S.ptr.sy < .5 ? 12 : 0), t + k * .045, .09, k * .4 - .6, .6));
      // The alarm call: tchook, tchook, tchook.
      if (found) for (let k = 0; k < 4; k++) { whistle(79 - k, t + .05 + k * .085, .03, .16, panOf(S.rogue), { bend: 1.5, send: .3 }); hiss(t + .05 + k * .085, .03, 'bandpass', 3200, 2000, 3, .12, panOf(S.rogue)); }
    },
    flutter(_, b, gain = 1) {
      if (!ac || gain < 1 && Math.random() > .35) return;
      const t = ac.currentTime, k = gain < 1 ? 5 : 11;
      for (let i = 0; i < k; i++) hiss(t + i * .062 + Math.random() * .01, .045, 'bandpass', 700 + Math.random() * 500, 400, 1.1, .16 * gain * (1 - i / k * .5), panOf(b), .15);
    },
    scatter() {
      if (!ac) return;
      const t = ac.currentTime;
      hiss(t, .7, 'bandpass', 700, 2400, .7, .2, S.ptr.sx * 1.4 - .7, .4, .03);
      for (let k = 0; k < 7; k++) whistle([78, 81, 83, 86, 90, 88, 93][k], t + k * .045, .05, .06, Math.random() * 1.6 - .8, { bend: 1.4 });
    },
    pluck(b) { if (!ac) return; const t = ac.currentTime; whistle(62, t, .03, .2, panOf(b), { bend: 2.2 }); bar(86, t + .02, .12, panOf(b)); whistle(55, t + 1.1, .07, .12, panOf(b), { bend: .6 }); },
    // His own tune, everything said twice.
    solo() {
      if (!ac) return;
      let t = ac.currentTime + .02;
      const p = panOf(S.rogue);
      for (const [notes, d] of [[[86, 90, 88], .1], [[93, 91, 93, 95], .075], [[88, 81], .14], [[95, 98, 95, 91], .07]]) for (let r = 0; r < 2; r++) { for (const m of notes) { whistle(m - 4, t, d * .75, .16, p, { bend: r ? .7 : 1.25, vib: 22, send: .7 }); t += d; } t += .06; }
    },
    riot() {
      if (!ac) return;
      const t = ac.currentTime;
      thud(t, 38, .9, .9); hiss(t, 2.6, 'bandpass', 300, 3600, .6, .22, 0, .5, 1.1);
      setChord(0, .035);
    },
    burst(i) {
      if (!ac) return;
      const t = ac.currentTime;
      hiss(t, 1.4, 'bandpass', 500, 2600, .5, .16, 0, .5, .3); thud(t, 41, .6, .6);
      setChord(Math.min(i, 4), .035 + i * .004);
      [74, 78, 81, 83, 86].forEach((m, k) => bar(m + 12, t + k * .05, .06, k * .4 - .8, .8));
    },
    pass(i) {
      if (!ac) return;
      const t = ac.currentTime;
      hiss(t, .5, 'highpass', 1200, 6000, .5, .14, 0, .5, .09); hiss(t, .3, 'lowpass', 900, 160, .7, .4, 0, .3, .05);
      if (i === 5) {
        setChord(5, .05); thud(t, 36, .9, 1.6);
        [62, 66, 69, 74, 78, 81, 86, 90].forEach((m, k) => bar(m, t + k * .06, .12, k * .25 - .9, .9));
        hiss(t, 14, 'bandpass', 500, 380, .4, .05, 0, .3, 4);
      }
    },
    quiet() { setChord(-1); },
    land() { if (!ac) return; const t = ac.currentTime; thud(t, 52, .5); hiss(t, .06, 'lowpass', 1500, 300, .7, .3); bar(62, t + .02, .2, 0, .7); },
    // Alone, in time, twice over.
    alone() {
      if (!ac) return;
      const t = ac.currentTime;
      for (let r = 0; r < 2; r++) for (const [p, m, len] of PHRASE) whistle(m, t + (r * LOOP + p) * STEP, len * STEP, .15, -.05, { send: .9 });
      [38, 50, 57].forEach(m => bar(m, t, .16, 0, .8));
    },
  };
  return api;
}
