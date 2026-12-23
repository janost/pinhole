// The band. Every instrument is one note, made when the page opens and played back faster or slower.
import { max, min, hash, exp, sin, TAU, clamp, mix, ramp } from './gl.js';
import { score, MORNING } from './score.js';
const RATE = 44100, hz = n => 440 * 2 ** ((n - 69) / 12);

/** The instruments: [note it was made at, how it is made, seconds, loops from]. */
const MAKE = {
  glass: [86, 2.6, (c, o, f) => { for (const [r, a, d] of [[1, .55, 1.9], [1.0035, .3, 1.6], [2.71, .26, .7], [5.15, .15, .28], [8.43, .1, .13], [12.2, .05, .06]]) tone(c, o, f * r, a, .001, d); hiss(c, o, .05, .004, 7000); }],
  harp: [60, 2.4, (c, o, f) => { for (let n = 1; n < 15; n++) tone(c, o, f * n * (1 + n * n * .00012), .7 * Math.abs(sin(n * 1.1)) / n ** 1.25, .002, 1.7 / n ** .75); hiss(c, o, .02, .01, 2500); }],
  bass: [38, 2, (c, o, f) => { for (let n = 1; n < 12; n++) tone(c, o, f * n, .8 * Math.abs(sin(n * .9)) / n ** 1.1, .004, 1.1 / n ** .6); hiss(c, o, .03, .02, 500); }],
  armonica: [74, 6, (c, o, f) => { for (const [r, a, w] of [[1, .5, .16], [1.0016, .28, .13], [2.001, .07, .2], [3.01, .035, .3], [5.3, .01, .4]]) { const g = c.createGain(); g.gain.value = a; wobble(c, g.gain, 3.6 + r, a * w); steady(c, g, f * r); g.connect(o); } hiss(c, o, .008, 9, 3200); }, 1.5],
  cello: [57, 6, (c, o, f) => bowed(c, o, f, 3, 1500, .22), 1.5], strings: [74, 6, (c, o, f) => bowed(c, o, f, 8, 3400, .12), 1.5],
  choir: [62, 6, (c, o, f) => { for (const [q, g] of [[620, 1], [1080, .6], [2650, .22], [330, .5]]) { const b = c.createBiquadFilter(), v = c.createGain(); b.type = 'bandpass'; b.frequency.value = q; b.Q.value = 5; v.gain.value = g * .6; b.connect(v).connect(o); for (let i = 0; i < 5; i++) saw(c, b, f, (hash(i + q) - .5) * 26, .16, 4.6 + hash(i * 3) * 1.4, 14); } }, 1.5],
  great: [38, 8, (c, o, f) => { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.Q.value = 1.2; b.frequency.setValueAtTime(90, 0); b.frequency.linearRampToValueAtTime(900, 1.2); b.frequency.linearRampToValueAtTime(520, 3); b.connect(o); for (let i = 0; i < 7; i++) saw(c, b, f * (i === 6 ? 2 : i === 5 ? .5 : 1), (hash(i + 3) - .5) * 14, .2, .7, 3); }, 4],
};
function tone(c, o, f, a, up, down) { if (f > 19000) return; const s = c.createOscillator(), g = c.createGain(); s.frequency.value = f; g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(a, up); g.gain.setTargetAtTime(0, up, down / 3); s.connect(g).connect(o); s.start(); }
function steady(c, o, f) { const s = c.createOscillator(); s.frequency.value = f; s.connect(o); s.start(); }
function wobble(c, param, rate, much) { const l = c.createOscillator(), g = c.createGain(); l.frequency.value = rate; g.gain.value = much; l.connect(g).connect(param); l.start(); }
function saw(c, o, f, cents, a, vib, depth) { const s = c.createOscillator(), g = c.createGain(); s.type = 'sawtooth'; s.frequency.value = f; s.detune.value = cents; g.gain.value = a; wobble(c, s.detune, vib, depth); s.connect(g).connect(o); s.start(hash(Math.round(cents * 97) + 5) * .02); }
function bowed(c, o, f, n, cut, a) { const l = c.createBiquadFilter(), p = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; l.Q.value = .4; p.type = 'peaking'; p.frequency.value = 420; p.gain.value = 5; l.connect(p).connect(o); for (let i = 0; i < n; i++) saw(c, l, f, (hash(i * 7 + n) - .5) * 17, a, 5 + hash(i + 20) * 1.1, 9); }
function hiss(c, o, a, long, cut) { const b = noise(c, min(long * 4, 6)), s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = b; f.type = 'highpass'; f.frequency.value = cut; g.gain.setValueAtTime(a, 0); if (long < 1) g.gain.setTargetAtTime(0, 0, long); s.connect(f).connect(g).connect(o); s.start(); }
function noise(c, sec) { const b = c.createBuffer(1, max(64, sec * c.sampleRate | 0), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }

/** Makes all the instruments. The browser renders them away from the page. */
let kit; export const tune = () => kit ||= (async () => { const K = {}; for (const [name, [n, sec, make, loop]] of Object.entries(MAKE)) { const c = new OfflineAudioContext(1, sec * RATE, RATE); make(c, c.destination, hz(n)); const b = await c.startRendering(), d = b.getChannelData(0); let top = 0; for (const v of d) top = max(top, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] /= top;
  if (loop) { const x = RATE * .5 | 0, end = d.length, from = loop * RATE | 0; for (let i = 0; i < x; i++) { const t = i / x; d[end - x + i] = d[end - x + i] * Math.sqrt(1 - t) + d[from - x + i] * Math.sqrt(t); } } K[name] = { buffer: b, n, loop }; } return K; })();

export class Sound {
  constructor(ctx) { this.ctx = ctx; this.on = true; this.next = 0; this.list = score(); this.lastTink = 0; if (ctx) this.wire(ctx); }
  /** Call this from a click. */
  async wake() { if (!this.ctx) { try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; } this.wire(this.ctx); this.volume(this.on, 0); } if (this.ctx.state !== 'running') this.ctx.resume?.().catch(() => {}); }
  sleep() { this.ctx?.suspend?.().catch(() => {}); }
  wire(c) {
    tune().then(K => this.K = K); const out = this.out = c.createGain(), lim = c.createDynamicsCompressor(); out.gain.value = 1.35; lim.threshold.value = -9; lim.ratio.value = 9; lim.attack.value = .004; lim.release.value = .22; this.master = c.createGain(); this.master.gain.value = 0; out.connect(lim).connect(this.master).connect(c.destination);
    this.dry = c.createGain(); this.wet = c.createGain(); this.dry.gain.value = .85; this.wet.gain.value = .5; const hall = c.createConvolver(), sec = 4.2, b = c.createBuffer(2, sec * c.sampleRate, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / c.sampleRate, cut = .12 + .6 * exp(-t * 1.6); low += (Math.random() * 2 - 1 - low) * cut; d[i] = low * exp(-t * 1.75) * min(1, t * 90); } } hall.buffer = b; this.dry.connect(out); this.wet.connect(hall).connect(out);
    this.tape = c.createGain(); this.tape.gain.value = 0; const l1 = c.createOscillator(), l2 = c.createOscillator(); l1.frequency.value = .21; l2.frequency.value = .067; l1.connect(this.tape); l2.connect(this.tape); l1.start(); l2.start();
    const sea = c.createBufferSource(), f = c.createBiquadFilter(); sea.buffer = noise(c, 6); sea.loop = true; f.type = 'lowpass'; f.frequency.value = 420; this.sea = c.createGain(); this.sea.gain.value = 0; wobble(c, f.frequency, .13, 180); sea.connect(f).connect(this.sea).connect(out); sea.start();
    this.spin = c.createGain(); this.spin.gain.value = 0; const w = c.createBufferSource(), bp = this.whirl = c.createBiquadFilter(); w.buffer = noise(c, 4); w.loop = true; bp.type = 'bandpass'; bp.Q.value = 1.1; bp.frequency.value = 500; w.connect(bp).connect(this.spin).connect(this.wet); this.spin.connect(this.dry); w.start();
  }
  volume(on, slow = .3) { this.on = on; if (!this.ctx) return; const g = this.master.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(on ? .9 : 0, t, max(.01, slow / 3)); }
  /** One note at a time on the clock of the sound card. */
  note(name, n, at, long, loud, pan = 0) {
    const c = this.ctx, I = this.K?.[name]; if (!I) return; const s = c.createBufferSource(), g = c.createGain(), t = max(at, c.currentTime), held = !!I.loop; s.buffer = I.buffer; s.playbackRate.value = 2 ** ((n - I.n) / 12); this.tape.connect(s.detune); s.start(t, held && name !== 'great' ? .1 : 0);
    if (held) { s.loop = name !== 'great'; s.loopStart = I.loop; s.loopEnd = I.buffer.duration - .01; const a = name === 'great' ? .5 : name === 'choir' ? .35 : name === 'armonica' ? .07 : .06, r = name === 'great' ? .9 : name === 'choir' ? .5 : .16; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + min(a, long * .6)); g.gain.setTargetAtTime(0, t + long, r); s.stop(t + long + r * 6); } else { g.gain.value = loud; s.stop(t + I.buffer.duration / s.playbackRate.value); }
    const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); s.connect(g).connect(p); p.connect(this.dry); p.connect(this.wet); s.onended = () => p.disconnect();
  }
  /** Plays whatever falls due in the next moment. */
  play(bar, tempo, ahead = .22) { if (!this.K || !this.ctx) return; const now = this.ctx.currentTime, L = this.list; while (this.next < L.length && L[this.next][0] < bar + ahead * tempo) { const [b, name, n, long, loud] = L[this.next++]; if (b > bar - .15) this.note(name, n, now + (b - bar) / tempo, long / tempo, loud * LEVEL[name], SPREAD[name] * sin(n * 1.7)); } }
  /** From the top, or from wherever somebody has skipped to. */
  cue(bar = -1) { this.next = this.list.findIndex(e => e[0] >= bar); if (this.next < 0) this.next = this.list.length; }
  mood({ trip = 0, sea = 0, spin = 0 }) { if (!this.ctx) return; const t = this.ctx.currentTime; this.tape.gain.setTargetAtTime(trip * 16, t, .5); this.sea.gain.setTargetAtTime(sea * .11, t, .8); this.spin.gain.setTargetAtTime(clamp((spin - 2) / 7) ** 2 * .17, t, .12); this.whirl.frequency.setTargetAtTime(300 + spin * 170, t, .15); }
  /** A few crystals touch. */
  tinkle(much, pan = 0, n = 3) { if (!this.K || !this.ctx) return; const t = this.ctx.currentTime; for (let i = 0; i < n; i++) this.note('glass', [86, 90, 93, 98, 102, 105][Math.random() * 6 | 0] + (Math.random() - .5) * .3, t + Math.random() * .16, 1, much * (.3 + .7 * Math.random()) * .1, pan + (Math.random() - .5) * .5); }
  /** The twirl: up a chord and over the top. */
  sweep() { if (!this.K || !this.ctx) return; const t = this.ctx.currentTime; [0, 4, 7, 12, 16, 19, 24, 28].forEach((k, i) => this.note('glass', 74 + k, t + i * .055, 1, .05 + i * .008, i / 5 - .7)); }
  /** Off the hook, down, and caught. */
  drop() { if (!this.K || !this.ctx) return; const t = this.ctx.currentTime; this.note('bass', 26, t, 1, .5); for (let i = 0; i < 26; i++) this.note('glass', 80 + Math.random() * 26, t + .02 + Math.random() * .5, 1, .07 * Math.random(), Math.random() * 1.6 - .8); this.note('great', 26, t + .42, 1.1, .55); for (let i = 0; i < 14; i++) this.note('glass', [74, 78, 81, 86, 90, 93, 98][i % 7], t + .55 + i * .045, 1, .09, i / 7 - 1); }
  light(k) { if (!this.K || !this.ctx) return; this.note('glass', 74 + [0, 4, 7, 11, 12, 16, 19, 23, 24, 28, 31, 35][k % 12], this.ctx.currentTime, 1, .05, k / 6 - 1); }
  morning() { if (!this.K || !this.ctx) return; const t = this.ctx.currentTime; for (const [s, n, l] of MORNING) this.note('glass', n, t + s, 2, l * .5); }
  answer() { if (!this.K || !this.ctx) return; const t = this.ctx.currentTime; this.note('glass', 93, t, 2, .1, .3); this.note('glass', 93, t + .38, 2, .08, .3); }
}
export const LEVEL = { glass: .44, harp: .3, bass: .24, armonica: .66, cello: .52, strings: .44, choir: .44, great: .55 }, SPREAD = { glass: .7, harp: .45, bass: 0, armonica: .2, cello: .15, strings: .5, choir: .6, great: 0 };
