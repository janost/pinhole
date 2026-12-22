// The house band. Everything is synthesised; the walk is locked to it, 120 beats a minute,
// one step per beat. Each look gets its own key, bass line and found percussion.

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// key: MIDI root of the bass · chords: semitones above it, two bars each · bass: sixteen steps,
// degrees in base 16 above the root, '.' rest, '~' slide in from below · tune: [beat, midi, beats]
const TRACKS = [
  { key: 33, chords: [[0, 7, 10, 15, 19], [0, 5, 8, 12, 20]], bass: '0..0..c.0..a.7.~', stab: 'organ', found: 'rustle' },
  { key: 38, chords: [[0, 7, 14, 17, 21], [-2, 5, 14, 17, 22]], bass: '0.c.0.7.0.c.a.5.', stab: 'saw', found: 'sheet' },
  { key: 36, chords: [[0, 7, 10, 13, 19], [0, 7, 10, 13, 18]], bass: '0000..0.0000.1.0', stab: 'saw', found: 'reversing' },
  { key: 34, chords: [[0, 4, 11, 14, 19], [5, 9, 12, 16, 19]], bass: '0..4..7.9..7..4~', stab: 'vox', found: 'flutter' },
  { key: 31, chords: [[0, 7, 12, 16, 19], [-2, 5, 10, 14, 17]], bass: '0...7...0...7.9b', stab: 'reed', found: 'zip' },
  { key: 37, chords: [[0, 7, 14, 16, 21], [-4, 3, 10, 14, 19]], bass: '0.....7.~..3..5.', stab: 'glass', found: 'glass' },
  { key: 33, chords: [[0, 7, 12, 14, 19], [-4, 3, 8, 14, 19]], bass: '0.0..~7..0.0.a.7', stab: 'reed', found: 'harbour' },
  { key: 40, chords: [[0, 3, 10, 14, 17], [1, 5, 8, 12, 17]], bass: '0.0c.0a.0.0c.7.5', stab: 'organ', found: 'printer' },
  { key: 35, chords: [[0, 7, 10, 15, 17], [5, 9, 12, 15, 21]], bass: '0..7..a.0.a.7.3~', stab: 'wood', found: 'bongo' },
  { key: 32, chords: [[0, 7, 10, 14, 15], [-4, 3, 11, 12, 19]], bass: '~...7.a.c..a.7.5', stab: 'string', found: 'tape' },
  { key: 38, chords: [[0, 4, 9, 14, 16], [-3, 4, 7, 12, 16]], bass: '0..0.4.7.9.7.4.2', stab: 'organ', found: 'pops' },
  { key: 36, chords: [[0, 7, 12, 16, 19], [-5, 2, 11, 14, 19]], bass: '0.0.c.0.0.0.c.b.', stab: 'pipe', found: 'bells',
    tune: [[0, 67, 1], [1, 72, 1.5], [2.5, 72, 0.5], [3, 72, 1], [4, 67, 1], [5, 74, 1.5], [6.5, 71, 0.5], [7, 72, 1], [8, 67, 1], [9, 72, 1.5], [10.5, 77, 0.5], [11, 77, 1], [12, 76, 0.75], [12.75, 74, 0.25], [13, 72, 1], [14, 71, 0.5], [14.5, 72, 0.5], [15, 74, 1]] },
];
const LEVEL = 0.58;
const BOW_TRACK = { key: 38, chords: [[0, 7, 14, 16, 19], [5, 9, 12, 16, 21]], bass: '0..0..7.9..7.4.2', stab: 'organ', found: 'bells' };

class Sound {
  constructor() { this.on = true; this.ctx = null; this.next = 0; this.anchor = 0; this.rand = seeded(5); }

  /** `ctx` is only passed when rendering offline. */
  start(ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (this.ctx || !AC) return;
    const c = this.ctx = ctx || new AC({ latencyHint: 'interactive' }), G = v => { const g = c.createGain(); g.gain.value = v; return g; };
    this.master = G(this.on ? LEVEL : 0);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.16;
    const clip = c.createWaveShaper(); clip.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.5) * 0.92 / Math.tanh(1.5)); clip.oversample = '2x';
    this.master.connect(comp).connect(clip).connect(c.destination);
    // the band runs through a delay line, so stretching the delay stops it like a hand on a record
    this.band = G(1); this.brake = c.createDelay(4); this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 19000;
    this.duck = G(1);
    this.band.connect(this.brake).connect(this.tone).connect(this.master);
    this.duck.connect(this.band);
    this.room = G(1); this.room.connect(this.master); // foley and crowd bypass the brake
    const ir = c.createBuffer(2, c.sampleRate * 2.6, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; lp += (Math.random() * 2 - 1 - lp) * (0.75 - 0.6 * t); d[i] = lp * Math.pow(1 - t, 3.2); } }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = G(0.55); this.verb.connect(vg); vg.connect(this.band);
    this.hall = c.createConvolver(); this.hall.buffer = ir; const hg = G(0.6); this.hall.connect(hg); hg.connect(this.room);
    this.echo = c.createDelay(1); this.echo.delayTime.value = BEAT * 0.75; const fb = G(0.38), eg = G(0.5); this.echo.connect(fb).connect(this.echo); this.echo.connect(eg); eg.connect(this.duck);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.murmur();
  }

  get now() { return this.ctx.currentTime; }
  mute(off) { this.on = !off; if (this.ctx) this.master.gain.setTargetAtTime(off ? 0 : LEVEL, this.now, 0.03); }

  // --- voices ---
  gain(t, a, peak, d, dest) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(dest); return g; }
  osc(type, f, t, d, dest, detune = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune; o.connect(dest); o.start(t); o.stop(t + d + 0.05); return o; }
  filt(type, f, q, dest) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(dest); return b; }
  hiss(t, d, type, f, q, peak, dest, a = 0.001) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const g = this.gain(t, a, peak, d, dest), b = this.filt(type, f, q, g); s.connect(b); s.start(t, Math.random() * 1.8); s.stop(t + a + d + 0.05); return b;
  }
  send(node, amt, to) { const g = this.ctx.createGain(); g.gain.value = amt; node.connect(g).connect(to); }
  pan(p, dest) { const n = this.ctx.createStereoPanner(); n.pan.value = clamp(p, -1, 1); n.connect(dest); return n; }

  kick(t, v = 1) {
    const g = this.gain(t, 0.002, 0.80 * v, 0.30, this.band), o = this.osc('sine', 165, t, 0.36, g);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.085); this.hiss(t, 0.012, 'highpass', 2500, 0.7, 0.25 * v, this.band);
    const d = this.duck.gain; d.cancelScheduledValues(t); d.setValueAtTime(0.35, t); d.linearRampToValueAtTime(1, t + 0.26);
  }
  clap(t, v = 1) { for (const o of [0, 0.011, 0.023]) this.hiss(t + o, o === 0.023 ? 0.16 : 0.012, 'bandpass', 1650, 1.1, 0.42 * v, this.band); this.hiss(t + 0.023, 0.25, 'bandpass', 1900, 0.8, 0.10 * v, this.verb); }
  hat(t, d, v) { this.hiss(t, d, 'highpass', 8200, 0.9, v, this.duck); }
  bass(t, m, d, slide) {
    const g = this.gain(t, 0.008, 0.43, d, this.duck), lp = this.filt('lowpass', 240, 5, g); // fretless: every note is approached, never struck square
    lp.frequency.setValueAtTime(260, t); lp.frequency.linearRampToValueAtTime(900, t + 0.05); lp.frequency.exponentialRampToValueAtTime(260, t + d);
    const f = mtof(m);
    for (const [ty, k, det] of [['sawtooth', 1, 0], ['triangle', 1, 4]]) {
      const o = this.osc(ty, f * Math.pow(2, (slide ? -5 : -0.6) / 12), t, d, lp, det); o.frequency.exponentialRampToValueAtTime(f * k, t + (slide ? 0.16 : 0.035));
    }
    this.osc('sine', f, t, d, g);
  }
  pluck(t, m, v = 0.4, p = 0, dest = this.duck) { // Karplus-Strong, rendered once per pitch
    const c = this.ctx, k = Math.round(m); this.plucks ||= {};
    const buf = this.plucks[k] ||= (() => {
      const sr = c.sampleRate, N = Math.round(sr / mtof(k)), b = c.createBuffer(1, sr * 1.6, sr), d = b.getChannelData(0);
      for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1;
      for (let i = N; i < d.length; i++) d[i] = d[i - N] * 0.52 + d[i - N + 1] * 0.478;
      return b;
    })();
    const s = c.createBufferSource(); s.buffer = buf; const g = this.gain(t, 0.001, v, 1.5, this.pan(p, dest)); s.connect(g); this.send(g, 0.35, this.verb); s.start(t);
  }
  bell(t, m, v, d = 1.6, dest = this.duck) {
    const g = this.gain(t, 0.002, v, d, dest), f = mtof(m), o = this.osc('sine', f, t, d, g), md = this.ctx.createGain(); md.gain.setValueAtTime(f * 2.2, t); md.gain.exponentialRampToValueAtTime(1, t + d * 0.4);
    this.osc('sine', f * 3.51, t, d, md); md.connect(o.frequency); this.send(g, 0.5, this.verb);
  }
  chord(kind, t, notes, d, v) {
    const bus = this.ctx.createGain(); bus.gain.value = v; bus.connect(this.duck); this.send(bus, 0.35, this.verb); this.send(bus, 0.3, this.echo);
    for (const m of notes) {
      const f = mtof(m);
      if (kind === 'organ') { const g = this.gain(t, 0.003, 0.22, d, bus); [[1, 1], [2, 0.6], [3, 0.35], [4, 0.12]].forEach(([k, a]) => { const h = this.ctx.createGain(); h.gain.value = a; h.connect(g); this.osc('sine', f * k, t, d, h); }); }
      else if (kind === 'pipe') { const g = this.gain(t, 0.03, 0.12, d * 1.6, bus); [[1, 1], [2, 0.8], [4, 0.5], [6, 0.2], [8, 0.2]].forEach(([k, a]) => { const h = this.ctx.createGain(); h.gain.value = a; h.connect(g); this.osc('sine', f * k, t, d * 1.6, h, k * 1.5); }); }
      else if (kind === 'saw') { const g = this.gain(t, 0.004, 0.16, d, bus), lp = this.filt('lowpass', 2600, 2, g); lp.frequency.setValueAtTime(3400, t); lp.frequency.exponentialRampToValueAtTime(380, t + d); for (const x of [-9, 7]) this.osc('sawtooth', f, t, d, lp, x); }
      else if (kind === 'reed') { const g = this.gain(t, 0.02, 0.11, d * 1.3, bus), lp = this.filt('lowpass', 2200, 1, g); for (const x of [-12, 0, 11]) this.osc('square', f, t, d * 1.3, lp, x); }
      else if (kind === 'vox') { const g = this.gain(t, 0.012, 0.30, d, bus), a = this.filt('bandpass', 820, 7, g), b = this.filt('bandpass', 1250, 9, g); for (const x of [-6, 6]) { const o = this.osc('sawtooth', f, t, d, a, x); o.connect(b); } }
      else if (kind === 'glass') this.bell(t, m + 12, 0.07, 1.4, bus);
      else if (kind === 'wood') { const g = this.gain(t, 0.001, 0.28, 0.16, bus); this.osc('sine', f * 2, t, 0.2, g); const h = this.gain(t, 0.001, 0.09, 0.05, bus); this.osc('sine', f * 7.9, t, 0.08, h); }
      else if (kind === 'string') this.pluck(t + (m % 5) * 0.012, m, 0.20, (m % 7) / 5 - 0.6, bus);
    }
  }
  pad(t, notes, d, v) {
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + d * 1.15); g.connect(this.duck); this.send(g, 0.6, this.verb);
    const lp = this.filt('lowpass', 500, 1.5, g); lp.frequency.setValueAtTime(420, t); lp.frequency.linearRampToValueAtTime(1700, t + d * 0.6); lp.frequency.linearRampToValueAtTime(500, t + d * 1.1);
    const worn = this.track.found === 'tape' && this.ctx.createGain(); // tape looks wow and flutter
    if (worn) { worn.gain.value = 14; this.osc('sine', 0.7, t, d * 1.2, worn); }
    for (const m of notes) for (const x of [-8, 8]) { const o = this.osc('sawtooth', mtof(m), t, d * 1.2, lp, x); if (worn) worn.connect(o.detune); }
  }

  /** The thing the garment is made of, played as percussion. `s` is the sixteenth within the bar. */
  found(kind, t, s, bar) {
    const r = this.rand, D = this.duck;
    if (kind === 'rustle') { if ([3, 6, 11, 14].includes(s)) for (let i = 0; i < 4; i++) this.hiss(t + r() * 0.07, 0.03 + r() * 0.04, 'bandpass', 2600 + r() * 4200, 1.6, 0.13, this.pan(r() * 1.4 - 0.7, D)); }
    else if (kind === 'sheet') { if (s === 12 && bar % 2) { const b = this.hiss(t, 0.9, 'bandpass', 700, 0.9, 0.22, this.verb, 0.05); b.frequency.linearRampToValueAtTime(3800, t + 0.3); b.frequency.linearRampToValueAtTime(500, t + 0.9); } if (s % 4 === 2) this.bell(t, 96 + (s % 3) * 5, 0.012, 0.3); }
    else if (kind === 'reversing') { if (s === 0 || s === 8) { const g = this.gain(t, 0.004, 0.055, 0.22, D); g.gain.cancelScheduledValues(t + 0.01); g.gain.setValueAtTime(0.055, t + 0.2); g.gain.linearRampToValueAtTime(0.0001, t + 0.215); this.osc('square', 1046.5, t, 0.22, this.filt('lowpass', 2600, 0.7, g)); } }
    else if (kind === 'flutter') { if ([2, 7, 10, 15].includes(s)) for (let i = 0; i < 5; i++) this.hiss(t + i * 0.021, 0.014, 'bandpass', 1500 + i * 500, 1.2, 0.15 - i * 0.02, this.pan(i / 3 - 0.7, D)); }
    else if (kind === 'zip') { if (s === 6 || (s === 14 && bar % 2)) { const up = s === 6, b = this.hiss(t, 0.2, 'bandpass', up ? 900 : 4200, 4, 0.30, D, 0.02); b.frequency.exponentialRampToValueAtTime(up ? 4600 : 800, t + 0.2); } }
    else if (kind === 'glass') { if (r() < 0.32) this.bell(t, this.track.key + 48 + this.track.chords[0][r() * 5 | 0], 0.035, 1.8, this.pan(r() * 1.6 - 0.8, D)); }
    else if (kind === 'harbour') { if (s % 8 === 5 || s === 14) { const g = this.gain(t, 0.001, 0.045, 0.5, this.pan(0.5, D)); this.osc('sine', 2350 + (s % 3) * 160, t, 0.5, g); this.osc('sine', 3710, t, 0.3, g); } if (s === 0 && bar % 4 === 0) { const g = this.gain(t, 0.12, 0.16, 1.7, this.verb), lp = this.filt('lowpass', 420, 3, g); for (const x of [0, 6]) this.osc('sawtooth', mtof(this.track.key + 12), t, 1.8, lp, x); } }
    else if (kind === 'printer') { if (s < 12 || bar % 2) for (let i = 0; i < 3; i++) { const g = this.gain(t + i * 0.036, 0.001, 0.05, 0.024, this.pan(s / 8 - 1, D)); this.osc('square', 1800 + (s % 5) * 210, t + i * 0.036, 0.03, this.filt('bandpass', 3100, 2, g)); } if (s === 12 && !(bar % 2)) { this.bell(t, 88, 0.09, 1.0); this.bell(t + 0.05, 93, 0.06, 1.0); } }
    else if (kind === 'bongo') { const p = [0, 3, 6, 7, 10, 12, 14]; if (p.includes(s)) { const hi = s % 3 === 0, g = this.gain(t, 0.001, 0.26, 0.13, this.pan(hi ? 0.35 : -0.35, D)), o = this.osc('sine', hi ? 420 : 280, t, 0.15, g); o.frequency.exponentialRampToValueAtTime(hi ? 330 : 205, t + 0.05); } }
    else if (kind === 'tape') { if (s === 15 && bar % 2) { const g = this.gain(t, 0.01, 0.05, 0.3, D), o = this.osc('sawtooth', 500, t, 0.3, this.filt('bandpass', 2400, 1.5, g)); o.frequency.exponentialRampToValueAtTime(3600, t + 0.28); } if ([0, 3, 5, 8, 11, 13].includes(s)) this.pluck(t, this.track.key + 24 + this.track.chords[(bar >> 1) % 2][(s * 7 + bar) % 5], 0.20, s / 8 - 1); }
    else if (kind === 'pops') { if (r() < 0.6) this.popBubble(t + r() * 0.03, 0.12, r() * 1.6 - 0.8, D); }
    else if (kind === 'bells') { if (s % 8 === 4) this.bell(t, 84, 0.03, 0.9); }
  }

  popBubble(t, v = 0.4, p = 0, dest = this.room) {
    if (!this.ctx) return;
    t ??= this.now;
    const g = this.gain(t, 0.001, v, 0.035, this.pan(p, dest)), o = this.osc('sine', 900 + Math.random() * 700, t, 0.04, g);
    o.frequency.exponentialRampToValueAtTime(260, t + 0.03); this.hiss(t, 0.012, 'highpass', 3000, 0.7, v * 0.5, dest);
  }

  /** One sixteenth of a look: `b` is the beat within it. */
  step(b, t) {
    const T = this.track, s = Math.round(b * 4) % 16, bar = Math.floor(b / 4 + 1e-6), ch = T.chords[(bar >> 1) % 2], beat = s % 4 === 0;
    const walk = (b >= CUE.enter && b < CUE.front) || (b >= CUE.leave && b < CUE.dark), full = (b >= 12 && b < CUE.front) || (b >= CUE.leave && b < CUE.dark), rest = b >= CUE.front && b < CUE.leave;
    const high = ch.slice(1).map(x => T.key + 24 + x);
    if (walk && beat) this.kick(t);
    if (b >= CUE.turn && b < CUE.leave) { this.hiss(t, 0.05, 'bandpass', 1800 + (b - CUE.turn) * 500, 1, 0.05 + 0.05 * (b - CUE.turn), this.band); if (b >= 50) this.hiss(t + BEAT / 8, 0.04, 'bandpass', 2600, 1, 0.12, this.band); }
    if (full) {
      if (s === 4 || s === 12) this.clap(t, 0.8);
      if (s % 4 === 2) this.hat(t, 0.12, 0.20); else this.hat(t, 0.025, 0.07 + 0.03 * (s % 2));
      if ([3, 6, 10].includes(s) && (bar % 2 || s !== 3)) this.chord(T.stab, t, high, 0.24, 1.0);
    } else if (walk && s % 4 === 2) this.hat(t, 0.05, 0.08);
    if (walk && b >= CUE.enter) { const c = T.bass[s]; if (c !== '.') { const next = [...T.bass.slice(s + 1) + '0'].findIndex(x => x !== '.') + 1; this.bass(t, T.key + (c === '~' ? 0 : parseInt(c, 16)) + (ch[0] || 0), Math.min(next, 4) * BEAT / 4 * 0.95, c === '~'); } }
    if (s === 0 && (b < CUE.enter || rest) && b < CUE.leave) this.pad(t, high.slice(0, 4), BEAT * 4, rest ? 0.135 : 0.11);
    if (rest && b < CUE.turn && !T.tune) { const a = [...high, high[1] + 12]; if (s % 2 === 0) this.bell(t, a[(s / 2 * 3 + bar) % a.length] + 12, 0.08, 0.9); if (beat && s % 8 === 0) this.bass(t, T.key + ch[0], BEAT * 1.8, s === 8); }
    if (T.tune) { const base = b >= CUE.front && b < 52 ? CUE.front : b >= 12 && b < 28 ? 12 : b >= 28 && b < 36 ? 28 : -1; if (base >= 0) for (const [at, m, d] of T.tune) if (Math.abs(b - base - at) < 0.01) this.chord('pipe', t, [m, m - 12], d * BEAT * 0.8, rest ? 0.9 : 0.85); }
    if (b >= 1 && b < CUE.dark && !(b >= CUE.front && b < 40)) this.found(T.found, t, s, bar);
    if (Math.abs(b - 2) < 0.01) { const n = this.hiss(t, 0.3, 'bandpass', 300, 1.2, 0.20, this.verb, BEAT * 1.9); n.frequency.exponentialRampToValueAtTime(5200, t + BEAT * 2); }
    if (Math.abs(b - CUE.enter) < 0.01 || Math.abs(b - CUE.leave) < 0.01) { this.hiss(t, 1.5, 'highpass', 4200, 0.6, 0.20, this.band); this.osc('sine', 52, t, 0.9, this.gain(t, 0.002, 0.5, 0.9, this.band)).frequency.exponentialRampToValueAtTime(28, t + 0.8); }
  }

  /** Keep a third of a second of music scheduled. `beatAt(t)` maps context time to the look's beat. */
  pump(show) {
    if (!this.ctx || !this.track || this.stopped || show.deaf) return;
    const ahead = this.now + 0.3;
    if (this.next < this.now - 0.05) this.next = this.now;
    while (true) {
      const b = show.beatAt(this.next), k = Math.ceil(b * 4 - 1e-3), t = show.timeOf(k / 4);
      if (t > ahead) break;
      if (k >= 0 && k < LOOK_BEATS * 4) this.step(k / 4, Math.max(t, this.now));
      this.next = t + 0.02;
    }
  }

  // --- the room ---
  murmur() {
    const c = this.ctx, g = this.crowdGain = c.createGain(); g.gain.value = 0.0; g.connect(this.hall);
    for (const [f, q, a] of [[320, 1.1, 0.5], [640, 1.6, 0.3], [1100, 2, 0.12]]) {
      const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.5 + Math.random() * 0.3;
      const h = c.createGain(); h.gain.value = a; h.connect(g); s.connect(this.filt('bandpass', f, q, h)); s.start();
      const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 2.1 + Math.random() * 2.7; lg.gain.value = a * 0.6; l.connect(lg).connect(h.gain); l.start();
    }
  }
  crowd(v, tc = 0.4) { if (this.ctx) this.crowdGain.gain.setTargetAtTime(v, this.now, tc); }
  /** Eggs have no hands. They applaud by tapping. */
  applause(dur = 4, v = 1) {
    if (!this.ctx) return;
    const t = this.now;
    for (let i = 0; i < dur * 70; i++) {
      const u = Math.random(), at = t + u * dur, e = Math.sin(Math.PI * Math.pow(u, 0.6)), g = this.gain(at, 0.0005, 0.05 * v * e, 0.02 + Math.random() * 0.03, this.pan(Math.random() * 1.8 - 0.9, Math.random() < 0.5 ? this.hall : this.room));
      this.osc('sine', 1700 + Math.random() * 2600, at, 0.05, g);
    }
  }
  gasp() {
    if (!this.ctx) return;
    const t = this.now;
    for (const f of [700, 1150, 2600]) { const b = this.hiss(t, 0.5, 'bandpass', f * 0.8, 5, 0.30, this.hall, 0.22); b.frequency.linearRampToValueAtTime(f * 1.35, t + 0.4); }
  }
  shutter() {
    if (!this.ctx) return;
    const t = this.now;
    this.hiss(t, 0.018, 'bandpass', 3200, 1.4, 0.7, this.room); this.hiss(t + 0.055, 0.03, 'bandpass', 1900, 1.4, 0.6, this.room); this.hiss(t, 0.10, 'lowpass', 500, 0.7, 0.5, this.room);
    const g = this.gain(t + 0.25, 0.5, 0.012, 0.9, this.room), o = this.osc('sine', 3800, t + 0.25, 1.4, g); o.frequency.exponentialRampToValueAtTime(9800, t + 1.6);
  }
  pressShot(p) { if (this.ctx) { const t = this.now; this.hiss(t, 0.012, 'bandpass', 3800 + Math.random() * 1800, 2, 0.10, this.pan(p, this.room)); this.hiss(t + 0.03, 0.02, 'bandpass', 2600, 2, 0.07, this.pan(p, this.hall)); } }
  heel(v, p, clog) { if (this.ctx) { const t = this.now; this.hiss(t, 0.014, 'bandpass', clog ? 900 : 2400, 2.4, v, this.pan(p, this.room)); this.hiss(t, 0.05, 'lowpass', clog ? 260 : 420, 1, v * 1.2, this.pan(p, this.room)); this.hiss(t, 0.02, 'bandpass', 2100, 2, v * 0.6, this.hall); } }
  thud() { if (this.ctx) { const t = this.now, g = this.gain(t, 0.003, 0.8, 0.35, this.room), o = this.osc('sine', 95, t, 0.4, g); o.frequency.exponentialRampToValueAtTime(38, t + 0.2); this.hiss(t, 0.3, 'lowpass', 700, 0.7, 0.35, this.room); } }
  crack() {
    if (!this.ctx) return;
    const t = this.now;
    for (let i = 0; i < 9; i++) this.hiss(t + i * i * 0.0022, 0.008 + Math.random() * 0.01, 'bandpass', 2400 + Math.random() * 3600, 2.5, 0.8 - i * 0.07, this.room);
    const b = this.hiss(t + 0.05, 0.28, 'lowpass', 1600, 6, 0.5, this.room, 0.01); b.frequency.exponentialRampToValueAtTime(180, t + 0.3);
    this.hiss(t, 0.02, 'bandpass', 3000, 2, 0.7, this.hall);
  }
  tock() { if (this.ctx) { const t = this.now, g = this.gain(t, 0.001, 0.5, 0.05, this.room); this.osc('sine', 1350, t, 0.07, g); this.send(g, 0.5, this.hall); } }
  /** Hand on the record: the delay grows until time stops. */
  halt() {
    if (!this.ctx) return;
    const t = this.now, d = this.brake.delayTime, n = 48, T = 0.9, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i / (n - 1); curve[i] = T * x * x / 2; }
    d.cancelScheduledValues(t); d.setValueCurveAtTime(curve, t, T);
    this.band.gain.setValueAtTime(1, t); this.band.gain.setValueAtTime(1, t + T * 0.75); this.band.gain.linearRampToValueAtTime(0, t + T);
    this.stopped = true;
  }
  resume() {
    this.stopped = false;
    if (!this.ctx) return;
    const t = this.now;
    this.brake.delayTime.cancelScheduledValues(t); this.brake.delayTime.setValueAtTime(0, t);
    this.band.gain.cancelScheduledValues(t); this.band.gain.setValueAtTime(1, t); this.next = t;
  }
}
