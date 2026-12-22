'use strict';
/* The noise it makes. Everything is driven by the wheel, nothing by a clock:
     boards  384 r          the tyre over the boards. Ticks at a crawl, a hum at speed.
     engine  8 n r          the lamp fires once every eighth spark, so 8 x the flash rate.
     rows    8 N r          each row's own note, as loud as it is sharp.
   A wheel rubbing a chord is a hurdy-gurdy, so that is roughly how it is voiced. */

class Sound {
  constructor(C) {
    this.c = C;
    const G = (v, to) => { const g = C.createGain(); g.gain.value = v; to && g.connect(to); return g; };
    this.G = G;
    const lim = C.createDynamicsCompressor();
    lim.threshold.value = -11; lim.ratio.value = 9; lim.attack.value = .004; lim.release.value = .2; lim.knee.value = 9;
    this.master = G(0, lim); lim.connect(C.destination);
    this.dry = G(1, this.master);
    this.wet = G(.85, null);
    const conv = C.createConvolver(); conv.buffer = this.room(2.6);
    this.wet.connect(conv); conv.connect(this.master);
    this.noise = C.createBuffer(1, C.sampleRate * 2, C.sampleRate);
    { const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }

    const wave = (n, f) => { const re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) im[i] = f(i); return C.createPeriodicWave(re, im); };
    const osc = (w, to, det = 0) => { const o = C.createOscillator(); o.setPeriodicWave(w); o.frequency.value = 0; o.detune.value = det; o.connect(to); o.start(); return o; };
    const filt = (type, f, q, g, to) => { const b = C.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = g; b.connect(to); return b; };

    // Boards: a train of clicks, one per board.
    const rumble = filt('highpass', 34, .5, 0, this.dry); rumble.connect(this.wet);
    this.boardG = G(0, rumble);
    this.boardF = filt('lowpass', 1500, .4, 0, filt('peaking', 330, 1.2, 5, this.boardG));
    this.board = osc(wave(48, i => 1 / 14 * Math.pow(.955, i)), this.boardF);
    // and the hard edge of each one, which is what you can count while we are still slow.
    this.edge = osc(wave(1600, i => Math.exp(-i / 700)), filt('bandpass', 1900, .5, 0, G(1.5, this.boardG)));

    // Drones, sounding while the lamp is lit.
    this.droneG = G(0, this.dry); this.droneG.connect(this.wet);
    const body = filt('peaking', 280, 1.4, 5, filt('peaking', 720, 2, 5, filt('lowpass', 1500, .5, 0, this.droneG)));
    const gut = wave(28, i => (i % 2 ? 1 : .8) / Math.pow(i, 1.25));
    this.drones = [[.25, .5, 0], [.5, .5, -3], [.5, .35, 4], [.75, .30, 1]].map(([k, g, d]) => ({ k, o: osc(gut, G(g * .34, body), d) }));
    // The buzzing bridge: same string, driven hard, opened in short strokes.
    this.buzzG = G(0, filt('bandpass', 1500, .8, 0, G(.55, this.dry)));
    const sh = C.createWaveShaper(); sh.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 9)); sh.connect(this.buzzG);
    this.buzz = osc(gut, G(.6, sh), 6);

    // Engine: harmonics of the lamp, with every eighth one loud. The rest is the purr.
    this.engG = G(0, this.dry); G(.8, this.wet); this.engS = G(.55, this.wet); this.engG.connect(this.engS);
    const form = filt('peaking', 520, 1.6, 7, filt('peaking', 1180, 2.4, 7, filt('peaking', 2500, 2.5, 5, this.engLP = filt('lowpass', 3000, .5, 0, this.engG))));
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const purr = wave(200, i => i % 8 === 0 ? 1 / Math.pow(i / 8, 1.05) : .055 * rnd() / Math.pow(1 + i / 26, 1.1));
    this.eng = [osc(purr, G(.30, form), -4), osc(purr, G(.30, form), 5)];
    this.engLow = osc(wave(8, i => [0, 1, .3, .12, .05, .03, .02, .01][i]), G(.22, form));
    this.vib = C.createOscillator(); this.vib.frequency.value = 5.1; this.vibG = G(0); this.vib.connect(this.vibG); this.vib.start();
    for (const o of this.eng) this.vibG.connect(o.detune);

    // One soft voice per row, for the harmony that is standing around.
    this.rows = ROWS.map((r, i) => {
      const g = G(0, this.dry); g.connect(this.wet);
      const w = wave(7, k => [0, 1, .32, .16, .06, .04, .02][k]);
      const p = C.createStereoPanner(); p.pan.value = clamp(r.z / 5, -.8, .8); p.connect(g);
      return { g, o: [osc(w, G(.5, p), -5), osc(w, G(.5, p), 6)] };
    });
    // Eight lamps at once would be a cluster; the far-off ratios stand further back.
    this.sweet = [1, .25, .6, .45, 1, .6, .2, 1];
    this.last = ROWS.map(() => 0); this.beat = 0;
  }

  room(sec) {
    const C = this.c, n = C.sampleRate * sec | 0, b = C.createBuffer(2, n, C.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) { const t = i / n; lp += ((Math.random() * 2 - 1) - lp) * mix(.55, .10, t); d[i] = lp * Math.pow(1 - t, 2.6) * (i < 600 ? i / 600 : 1); }
      // The barrel answers a few times before it blurs.
      for (let k = 1; k < 7; k++) { const at = (k * .0291 + ch * .0043) * C.sampleRate | 0; for (let j = 0; j < 40; j++) d[at + j] += (Math.random() * 2 - 1) * .5 / k; }
    }
    return b;
  }

  // Short things.
  hit(freq, dur, vol, pan, { to = freq, type = 'sine', attack = .002, wet = .5, at = 0 } = {}) {
    const C = this.c, t = C.currentTime + at, o = C.createOscillator(), g = C.createGain(), p = C.createStereoPanner();
    o.type = type; o.frequency.setValueAtTime(Math.max(20, freq), t); if (to !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    p.pan.value = pan; o.connect(g); g.connect(p); p.connect(this.dry); const s = this.G(wet, this.wet); p.connect(s);
    o.start(t); o.stop(t + dur + .02); o.onended = () => { p.disconnect(); s.disconnect(); };
  }
  puff(freq, q, dur, vol, pan, { to = freq, attack = .004, type = 'bandpass', wet = .4, at = 0 } = {}) {
    const C = this.c, t = C.currentTime + at, o = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(), p = C.createStereoPanner();
    o.buffer = this.noise; o.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (to !== freq) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    p.pan.value = pan; o.connect(f); f.connect(g); g.connect(p); p.connect(this.dry); const s = this.G(wet, this.wet); p.connect(s);
    o.start(t, Math.random()); o.stop(t + dur + .02); o.onended = () => { p.disconnect(); s.disconnect(); };
  }
  // A plucked string at pitch f: psaltery for the rows whose lamps were left burning.
  pluck(f, vol, pan, at = 0) {
    this.hit(f, 1.5, vol, pan, { type: 'triangle', attack: .003, wet: .7, at });
    this.hit(f * 2.003, .8, vol * .4, pan, { attack: .002, wet: .7, at });
    this.hit(f * 4.02, .25, vol * .16, pan, { attack: .001, wet: .6, at });
  }

  kick() {
    this.c.resume();
    const t = this.c.currentTime;
    this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(.84, t, .05);
    for (const [at, v] of [[.0, .8], [.34, 1.1]]) {
      this.puff(190, .8, .22, v * .8, 0, { to: 90, at }); this.hit(82, .2, v * .55, 0, { to: 44, type: 'triangle', at });
      this.puff(2400, 1.4, .05, v * .16, .1, { at: at + .02 });
    }
    for (let i = 0; i < 9; i++) { const at = .74 + i * (.115 - i * .006); this.hit(78 + i * 3, .1, .5, 0, { to: 50, type: 'triangle', at }); this.puff(300 + i * 30, 1, .08, .22, 0, { at }); }
  }

  // Called every frame.
  tick() {
    const C = this.c, t = C.currentTime, hz = BOARDS * S.r, sp = S.r / R0, set = (p, v, k = .012) => p.setTargetAtTime(v, t, k);
    const L = S.lamp, eng = hz * S.n / 48;
    set(this.board.frequency, hz, .006); set(this.edge.frequency, hz, .006);
    set(this.boardG.gain, S.ride || S.r > .0005 ? mix(.48, .10, smooth(.10, .85, sp)) * smooth(0, .003, S.r) : 0, .06);
    set(this.boardF.frequency, mix(3200, 900, smooth(.1, .9, sp)), .05);
    set(this.droneG.gain, .27 * L * smooth(.3, .9, sp), .15);
    for (const d of this.drones) set(d.o.frequency, hz * d.k);
    set(this.buzz.frequency, hz * .5);
    for (const o of this.eng) set(o.frequency, eng / 8);
    set(this.engLow.frequency, eng / 2);
    const alone = 1 - .35 * Math.min(1, S.pinned.size / 5);
    set(this.engG.gain, (S.ride ? mix(.05, .36, L) : 0) * smooth(.02, .5, sp) * alone, .07);
    set(this.engLP.frequency, mix(700, 2500, L) * (1 + .7 * S.gas), .06);
    set(this.vibG.gain, L * 5, .3);
    ROWS.forEach((r, i) => {
      const f = hz * r.n / 48, q = S.q[i], w = S.sel === i ? .05 : .085 / (q * q);
      for (const o of this.rows[i].o) set(o.frequency, f);
      set(this.rows[i].g.gain, L * Math.max(w * (S.n === ROWS[S.sel].n ? 1 : .3), S.pins[i] * .046 * this.sweet[i]), .09);
    });
    if (L > .3) this.events(hz);
    if (S.free > .25 && Math.random() < .09 * S.free) {
      const f = 3200 + Math.random() * 2600, a = (Math.random() - .5) * 1.4;
      for (let i = 0, n = 1 + Math.random() * 4 | 0; i < n; i++) this.hit(f * (1 + .1 * Math.random()), .06, .018 * S.free, a, { to: f * (.7 + .7 * Math.random()), attack: .01, wet: .9, at: i * .085 });
    }
    this.dance(hz, L);
  }

  // Tabor and buzzing bridge: eight steps to the turn, 3 + 3 + 2.
  dance(hz, L) {
    const b = Math.floor(S.th * 8);
    if (b === this.beat) return;
    this.beat = b;
    if (L < .6 || !S.ride) return;
    const s = mod(b, 8), full = Math.min(1, S.pinned.size / 6), t = this.c.currentTime;
    const drum = [1, 0, .22, .55, 0, .2, .75, .3][s] * (.55 + .45 * full);
    if (drum) { this.hit(hz * .42, .28, .30 * drum, -.05, { to: hz * .24, wet: .35 }); this.puff(1300, .8, .06, .10 * drum, -.05); }
    const bz = [1, 0, 0, .8, 0, 0, .9, .35][s];
    if (bz) { const g = this.buzzG.gain; g.cancelScheduledValues(t); g.setTargetAtTime(.075 * bz, t, .012); g.setTargetAtTime(0, t + .06, .045); }
    if (full > .3 && s % 2) this.puff(7500, 1.5, .05, .025 * full, .3);
  }

  // What each row does when it is alive: the sound comes off the figure as it goes by.
  events(hz) {
    const N = { horse: [0, .13, .42, .56], reaper: [.06, .3], carp: [.08, .56], keep: [.04, .14, .24, .34, .46], flower: [.1, .18, .26, .36], finch: [.69, .78, .87], fink: [.04, .37, .84], hare: [.02, .52] };
    ROWS.forEach((r, i) => {
      const p = mod(r.n * S.th / r.cyc + r.off, 1), a = this.last[i]; this.last[i] = p;
      const own = S.sel === i && S.n === r.n ? 1 : 0, w = Math.max(S.pins[i], own);
      if (w < .5) return;
      const pan = clamp(r.z / 5, -.8, .8), f = hz * r.n / 48;
      N[r.fig].forEach((e, k) => {
        if (!(a < p ? e > a && e <= p : e > a || e <= p)) return;
        const pin = S.pins[i] > .5;
        if (pin && k === 0) this.pluck(f * (r.n < 60 ? 2 : 1), .085, pan);
        if (pin && k === 2 && r.fig !== 'keep') this.pluck(f * 2, .05, pan);
        switch (r.fig) {
          case 'horse': this.hit([760, 610, 820, 660][k], .075, .10, pan, { to: 420 }); this.puff([1500, 1100, 1700, 1200][k], 5, .05, .22, pan); break;
          case 'reaper': if (!k) this.puff(1400, 1.1, .42, .13, pan, { to: 5200, attack: .2 }); else this.puff(6000, .8, .14, .05, pan, { attack: .02 }); break;
          case 'carp': if (!k) this.hit(330, .13, .15, pan, { to: 1150 }); else { this.puff(2600, .7, .32, .11, pan, { to: 700 }); this.hit(620, .16, .11, pan, { to: 190, at: .02 }); } break;
          case 'keep': this.hit(f * [1, 1.25, 1.5, 2, 3][k], k === 4 ? .7 : .22, .085, pan, { attack: .001 }); this.puff(900 + k * 300, 4, .05, .12, pan); break;
          case 'flower': this.hit(f * [4, 5, 6, 8][k], .9, .03, pan, { attack: .004, wet: .9 }); break;
          case 'finch': this.hit([4300, 4700, 3900][k], .07, .035, pan, { to: [5900, 3700, 5600][k], attack: .008, wet: .8 }); this.hit([3500, 5200, 4700][k], .09, .028, pan, { to: [5000, 4200, 3000][k], attack: .008, wet: .8, at: .075 }); break;
          case 'fink': if (k === 1) { this.puff(6200, 2.5, .16, .07, pan, { attack: .03 }); this.puff(5200, 3, .1, .06, pan, { attack: .01, at: .17 }); } else this.hit(k ? 210 : 260, .12, .035, pan, { to: k ? 130 : 420, type: 'sawtooth', attack: .02 }); break;
          case 'hare': this.hit(150, .09, .16, pan, { to: 70 }); this.puff(2200, 1, .04, .06, pan); break;
        }
      });
    });
  }
  hush() { const t = this.c.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(0, t, .08); }
  wake() { this.c.resume(); this.master.gain.setTargetAtTime(.84, this.c.currentTime, .15); }
}
