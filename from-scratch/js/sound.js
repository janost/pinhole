// The planet is a music box: every foot that comes down plucks a note. Where on the planet it lands decides which one, the size of the
// creature how low. All creatures walk to the same beat, and notes wait for the next sixteenth, so they play together without knowing it.
const BEAT = 1.6, GRID = 8;                           // strides a second, notes in a stride
const CHORDS = [[38, 50, 54, 57, 61, 64], [35, 47, 50, 54, 57, 64], [43, 50, 55, 59, 62, 66], [40, 47, 55, 57, 62, 66], [38, 50, 57, 61, 64, 66], [42, 49, 54, 57, 61, 64], [43, 47, 54, 57, 59, 62], [45, 52, 55, 59, 62, 64]];
const LONG = 10;                                      // seconds a chord lasts: 16 strides
const VOICES = [ // what a note is made of: ratio, strength, seconds to fade
  [[1, 1, .9], [2, .18, .5], [5.42, .16, .09], [12.1, .05, .03]],          // thumb piano
  [[1, .9, 1.5], [3.01, .12, .7], [6.27, .16, .3], [9.6, .05, .12]],       // music box
  [[1, 1, .42], [3.98, .30, .10], [9.4, .08, .03]],                         // wood
  [[1, .8, 1.1], [2.76, .30, .5], [5.4, .16, .2], [8.93, .08, .08]],       // thin metal
  [[1, 1, .7], [1.003, .5, .8], [2.01, .35, .3], [3.02, .2, .16]],         // plucked gut
];
const TUNE = [0, 2, 4, 1, 3, 1, 4, 2];
const hz = n => 440 * 2 ** ((n - 69) / 12), MID = 62;

export class Sound {
  constructor(ctx) {
    this.ctx = ctx; const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.out = g(.0001); this.bus = g(1); const press = ctx.createDynamicsCompressor(); press.threshold.value = -16; press.ratio.value = 5; press.attack.value = .004; press.release.value = .22; this.bus.connect(press); press.connect(this.out); this.out.connect(ctx.destination);
    const rate = ctx.sampleRate, room = ctx.createBuffer(2, rate * 2.4, rate); for (let c = 0; c < 2; c++) { const d = room.getChannelData(c); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; low += (Math.random() * 2 - 1 - low) * (.55 - .4 * t); d[i] = low * (1 - t) ** 2.6 * (i < rate * .012 ? i / rate / .012 : 1); } }
    const hall = ctx.createConvolver(); hall.buffer = room; this.wet = g(.34); this.wet.connect(hall); hall.connect(this.bus);
    this.notes = VOICES.map(v => { const b = ctx.createBuffer(1, Math.ceil(rate * 1.9), rate), d = b.getChannelData(0), f = hz(MID); for (const [r, s, t] of v) { const w = 2 * Math.PI * f * r / rate, k = Math.exp(-1 / (t * .42 * rate)); if (f * r > rate * .22) continue; let a = s * .5; for (let i = 0; i < d.length; i++) { d[i] += Math.sin(w * i) * a; a *= k; } } for (let i = 0; i < 90; i++) d[i] *= i / 90; for (let i = 0; i < 2000; i++) d[d.length - 1 - i] *= i / 2000; return b; });
    const hiss = this.hiss = ctx.createBuffer(1, rate * 2, rate), h = hiss.getChannelData(0); let grit = 0; for (let i = 0; i < h.length; i++) { if (Math.random() < .004) grit = Math.random(); grit *= .985; h[i] = (Math.random() * 2 - 1) * (.35 + 1.1 * grit); }
    const loop = ctx.createBufferSource(); loop.buffer = hiss; loop.loop = true; this.band = ctx.createBiquadFilter(); this.band.type = 'bandpass'; this.band.frequency.value = 3000; this.band.Q.value = .8; this.rub = g(0); this.side = ctx.createStereoPanner(); loop.connect(this.band); this.band.connect(this.rub); this.rub.connect(this.side); this.side.connect(this.bus); this.rub.connect(this.wet); loop.start();
    this.hum = [0, 1, 2].map(i => { const o = ctx.createOscillator(), a = g(0), f = ctx.createBiquadFilter(); o.type = i ? 'triangle' : 'sine'; o.frequency.value = 73; o.detune.value = [0, 5, -6][i]; f.type = 'lowpass'; f.frequency.value = 420; o.connect(f); f.connect(a); a.connect(this.bus); a.connect(this.wet); o.start(); return { o, a }; });
    this.beat = 0; this.speed = 0; this.voices = 0; this.chord = -1;
  }
  loud(v, t = .4) { this.out.gain.setTargetAtTime(Math.max(v, .0001), this.ctx.currentTime, t / 3); }
  scale() { return CHORDS[Math.floor(this.beat / BEAT / LONG) % CHORDS.length]; }
  play(buffer, note, when, gain, pan, wet) {
    if (this.voices > 46) return; const c = this.ctx, s = c.createBufferSource(), a = c.createGain(), p = c.createStereoPanner(); s.buffer = buffer; s.playbackRate.value = 2 ** ((note - MID) / 12); a.gain.value = gain; p.pan.value = Math.max(-1, Math.min(1, pan)); s.connect(a); a.connect(p); p.connect(this.bus); if (wet) { const w = c.createGain(); w.gain.value = wet; p.connect(w); w.connect(this.wet); } this.voices++; s.onended = () => { this.voices--; s.disconnect(); a.disconnect(); p.disconnect(); }; s.start(when);
  }
  // Seconds until the next sixteenth.
  soon() { const g = this.beat * GRID; return Math.max(0, Math.ceil(g - .12) - g) / GRID / BEAT; }
  step(angle, strength, who) {
    const wait = this.soon(), at = this.ctx.currentTime + .004 + wait, slot = Math.round((this.beat + wait * BEAT) * GRID) % GRID, up = (1 + Math.sin(angle)) / 2, chord = this.scale(), n = chord.length - 1, size = who.plan.size, octave = size > 1.25 ? 0 : size > .98 ? 12 : 24, i = Math.min(2 * n - 1, Math.floor(up * (n + .99)) + TUNE[slot]); // every foot comes down on its own sixteenth, so every foot has its own note
    const key = at.toFixed(2) + i + octave; if (this.lastKey === key) return; this.lastKey = key;
    const note = chord[1 + i % n] + 12 * Math.floor(i / n) + octave - (octave === 24 && i >= n ? 12 : 0), voice = this.notes[Math.floor(who.hue * 977) % this.notes.length], push = slot === 0 ? 1.15 : slot % 2 ? .72 : .95;
    this.play(voice, note, at, .29 * strength * push * (note > 78 ? .72 : 1), Math.cos(angle) * .75, .8); this.play(this.hiss, 58, at, .018 * strength, Math.cos(angle) * .75, 0);
  }
  land(angle) { const at = this.ctx.currentTime, pan = Math.cos(angle) * .6; const c = this.ctx, o = c.createOscillator(), a = c.createGain(); o.frequency.setValueAtTime(130, at); o.frequency.exponentialRampToValueAtTime(46, at + .16); a.gain.setValueAtTime(.42, at); a.gain.exponentialRampToValueAtTime(.001, at + .34); o.connect(a); a.connect(this.bus); o.start(at); o.stop(at + .36); this.scale().slice(1).forEach((n, i) => this.play(this.notes[1], n + 12, at + .05 + i * .055, .10, pan, 1.2)); }
  // It got the hang of it: the chord, upwards.
  go(who) { const at = this.ctx.currentTime + this.soon(), c = this.scale(); [1, 2, 3, 4, 5, 2].forEach((k, i) => this.play(this.notes[i % 2 ? 1 : 3], c[k] + (i > 4 ? 24 : 12), at + i / GRID / BEAT, .11, -.4 + i * .16, 1.3)); }
  lift() { const c = this.ctx, at = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.hiss; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(500, at); f.frequency.exponentialRampToValueAtTime(5200, at + .5); f.frequency.exponentialRampToValueAtTime(300, at + 1.05); a.gain.setValueAtTime(.0001, at); a.gain.exponentialRampToValueAtTime(.13, at + .35); a.gain.exponentialRampToValueAtTime(.0001, at + 1.05); s.connect(f); f.connect(a); a.connect(this.bus); a.connect(this.wet); s.start(at, Math.random()); s.stop(at + 1.1); }
  star(x) { const c = this.scale(), n = c[1 + Math.floor(Math.random() * 5)] + 24; this.play(this.notes[3], n, this.ctx.currentTime + this.soon(), .12, x * 2 - 1, 1.8); this.play(this.notes[1], n + 12, this.ctx.currentTime + this.soon() + .08, .05, x * 2 - 1, 1.8); }
  scrape(l, x) { this.speed += l; this.where = x; }
  tend(dt, beat, walkers) {
    const t = this.ctx.currentTime, v = this.speed / Math.max(dt, .001); this.speed = 0; this.beat = beat; const k = Math.min(1, v / 1500); this.rub.gain.setTargetAtTime(k ? .05 + .17 * k ** .6 : 0, t, k ? .018 : .035); if (k) { this.band.frequency.setTargetAtTime(1700 + 3600 * k ** .7, t, .03); this.side.pan.setTargetAtTime((this.where ?? .5) * 1.4 - .7, t, .05); }
    const chord = Math.floor(beat / BEAT / LONG) % CHORDS.length; if (chord !== this.chord) { this.chord = chord; const r = CHORDS[chord]; [r[0], r[2] > 52 ? r[2] - 12 : r[2], r[4] - 12].forEach((n, i) => this.hum[i].o.frequency.setTargetAtTime(hz(n), t, .35)); }
    this.hum.forEach((h, i) => h.a.gain.setTargetAtTime([.052, .017, .014][i] * Math.min(1, walkers / 3), t, 1.6));
  }
}

let live = null, on = true; const button = document.querySelector('#sound');
// Sound may only start once somebody has touched something.
export function wake() { if (live || !on) { if (live?.ctx.state === 'suspended' && on) live.ctx.resume(); return; } const C = globalThis.AudioContext; if (!C) return; try { live = new Sound(new C({ latencyHint: 'interactive' })); live.ctx.resume(); live.loud(.9, 1.2); show(); } catch (e) { console.warn('no sound', e); } }
const show = () => { button?.setAttribute('aria-pressed', String(!!live && on)); };
export function toggle() { if (!live) { on = true; wake(); return; } on = !on; live.loud(on ? .9 : 0, .25); show(); }
document.addEventListener('visibilitychange', () => { if (live) document.hidden ? live.ctx.suspend() : on && live.ctx.resume(); });
// Until the browser lets it sound, and while the page is hidden, notes are lost, or they would all come at once later.
const now = f => (...a) => { if (live?.ctx.state === 'running') f(live, ...a); };
export const scrape = now((s, l, x) => s.scrape(l, x)), lift = now(s => s.lift()), star = now((s, x) => s.star(x)), land = now((s, a) => s.land(a)), go = now((s, c) => s.go(c)), step = now((s, a, k, c) => s.step(a, k, c)), tend = now((s, dt, beat, n) => s.tend(dt, beat, n));
