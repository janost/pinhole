// Plays the samples that synth.js makes: single sounds, loops, and the score with its orchestrations.
import { opening, dance, return_, BAR } from './score.js';

const RATE = 44100;

// ---------------------------------------------------------------- playing the score

// Seconds from the start of an excerpt to each sixteenth, with the tempo leaning on the ends of phrases.
function clockOf(bars, seconds) {
  const at = [0]; for (let b = 0; b < bars; b++) for (let k = 0; k < BAR; k++) at.push(at[at.length - 1] + seconds(b, k / BAR) / BAR);
  return t => { const i = Math.floor(t); return at[Math.min(i, at.length - 1)] + (at[Math.min(i + 1, at.length - 1)] - at[Math.min(i, at.length - 1)]) * (t - i); };
}
const bell_ = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
export const pieces = {
  // the whole flock humming, not quite in tune
  opening: { ...opening, time: clockOf(8, (b, k) => 4.05 + (b === 7 ? 1.7 * k : 0) + (b % 2 ? .45 * k : 0)), loud: b => .62 + .28 * Math.sin(Math.min(1, b / 8) * Math.PI) },
  dance: { ...dance, time: clockOf(17, (b, k) => 3.55 - .75 * bell_(b + k, 12, 5) + (b >= 15 ? 1.1 * (b - 15 + k) : 0) + (b === 7 ? .5 * k : 0)), loud: b => .5 + .5 * bell_(b, 13, 4.6) + .12 * bell_(b, 6, 2) },
  finale: { ...return_, time: clockOf(15, (b, k) => 3.95 + (b === 7 ? 1.2 * k : 0) + (b >= 8 ? .15 : 0) + (b === 13 ? 1.4 * k : 0) + (b === 14 ? 2.4 : 0)), loud: b => b < 8 ? .62 + .3 * bell_(b, 4, 2.6) : .5 - .024 * (b - 8) },
};

export class Sound {
  // `clock` tells the time while there is no sound to tell it.
  constructor(clock) {
    this.muted = false; this.ctx = null; this.clock = clock; this.made = []; this.bufs = { ticks: [], wings: [], felt: [], bell: [] }; this.loops = {};
    const w = new Worker(new URL('synth.js', import.meta.url)); w.onmessage = e => { this.made.push(e.data); if (this.ctx) this.load(); };
  }
  // Has to be called from a click or a key press.
  start() {
    if (this.ctx) return this.ctx.resume();
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC({ latencyHint: 'interactive' }); c.resume();
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 1;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = .008; comp.release.value = .3;
    this.master = c.createGain(); this.master.gain.value = .85; this.master.connect(comp).connect(this.out).connect(c.destination);
    this.hall = c.createConvolver(); const wet = c.createGain(); wet.gain.value = .9; this.hall.connect(wet).connect(this.master);
    this.load();
  }
  // Turns whatever the worker has finished into audio buffers.
  load() {
    for (const [name, pitch, chans] of this.made.splice(0)) {
      if (name === 'room') { const b = this.buffer(this.ctx.sampleRate, chans); this.hall.buffer = b; continue; }   // a convolver only takes its context's own rate
      const b = this.buffer(RATE, chans), list = this.bufs[name];
      if (name === 'ticks') list.push(b); else if (list) list.push([pitch, b]); else this.bufs[name] = b;
    }
  }
  buffer(rate, chans) { const b = this.ctx.createBuffer(chans.length, chans[0].length, rate); chans.forEach((d, i) => b.copyToChannel(d, i)); return b; }
  get now() { return this.ctx && this.ctx.state === 'running' ? this.ctx.currentTime : null; }
  mute(m) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, .05); }

  voice(name, midi, t, dur, gain, { pan = 0, wet = .4, attack = .005, release = .25, detune = 0, low = 0 } = {}) {
    const set = this.bufs[name]; if (!set || !set.length) return;
    const c = this.ctx; let best = set[0]; for (const s of set) if (Math.abs(s[0] - midi) < Math.abs(best[0] - midi)) best = s;
    const src = c.createBufferSource(); src.buffer = best[1]; src.playbackRate.value = 2 ** ((midi - best[0]) / 12); src.detune && (src.detune.value = detune);
    const g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = pan;
    t = Math.max(t, c.currentTime); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.setTargetAtTime(0, t + Math.max(attack, dur), release);
    let node = src; if (low) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low; src.connect(f); node = f; }
    node.connect(g).connect(p); p.connect(this.master); if (wet) { const s = c.createGain(); s.gain.value = wet; p.connect(s).connect(this.hall); }
    const off = name === 'wings' ? Math.random() * 2.5 : 0; src.loop = name === 'wings'; src.start(t, off); src.stop(t + dur + attack + release * 7);
  }
  // A sound that goes on until told otherwise. Call again with another gain to fade it.
  loop(name, gain, { rate = 1, low = 0, pan = 0, fade = .3 } = {}) {
    if (!this.ctx || !this.bufs[name]) return;
    let l = this.loops[name];
    if (!l) {
      const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); src.buffer = this.bufs[name]; src.loop = true; f.type = 'lowpass'; f.frequency.value = low || 18000; g.gain.value = 0;
      src.connect(f).connect(g).connect(p).connect(this.master); src.start(); l = this.loops[name] = { g, src, f, p, at: -1 };
    }
    const t = this.ctx.currentTime; if (t - l.at < .04) return; l.at = t; l.g.gain.setTargetAtTime(gain, t, fade); l.src.playbackRate.setTargetAtTime(rate, t, .05); if (low) l.f.frequency.setTargetAtTime(low, t, .1); if (l.p.pan) l.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, .05);
  }
  tap(gain = .3, pan = 0, rate = 1) {
    if (!this.ctx || !this.bufs.ticks.length) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); s.buffer = this.bufs.ticks[Math.random() * this.bufs.ticks.length | 0]; s.playbackRate.value = rate * (.85 + Math.random() * .3);
    g.gain.value = gain; if (p.pan) p.pan.value = pan; s.connect(g).connect(p).connect(this.master); const w = c.createGain(); w.gain.value = .25; p.connect(w).connect(this.hall); s.start();
  }
  // Every wing at once.
  whoosh(gain = .5, len = 1.2) {
    if (!this.ctx || !this.bufs.crowd) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = this.bufs.crowd; s.loop = true; s.playbackRate.value = 1.3; f.type = 'bandpass'; f.Q.value = .5; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1900, t + len * .3); f.frequency.exponentialRampToValueAtTime(260, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + len * .22); g.gain.setTargetAtTime(0, t + len * .4, len * .25); s.connect(f).connect(g).connect(this.master); const w = c.createGain(); w.gain.value = .5; g.connect(w).connect(this.hall); s.start(); s.stop(t + len * 3);
  }
  thud(gain = .6, f0 = 78) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * .5, t + .5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + 1.4); o.connect(g).connect(this.master); o.start(); o.stop(t + 1.5);
  }
  // Two notes from an owl, sung by the wings.
  hoot(gain = .5) { if (!this.ctx) return; const t = this.ctx.currentTime; [[0, .34, 56], [.62, .16, 55.6], [.86, .16, 55.8], [1.12, .95, 55.2]].forEach(([a, d, m]) => this.voice('wings', m, t + a, d, gain, { attack: .06, release: .1, wet: 1, low: 620 })); }

  // Plays an excerpt. The returned notes carry the time each one sounds, so the picture can follow; `time()` is the clock they run on.
  play(name, orchestra) {
    const P = pieces[name], c = this.ctx, live = this.now !== null, t0 = (live ? c.currentTime : this.clock()) + .25, notes = P.notes.map(([at, len, midi, part]) => { const t = P.time(at); return { t, dur: P.time(at + len) - t, midi, part, loud: P.loud(at / BAR), bar: at / BAR }; });
    const me = { notes, end: P.time(P.length), time: live ? () => c.currentTime - t0 : () => this.clock() - t0, stop() { clearInterval(id); } };
    let k = 0; const id = setInterval(() => {
      const lead = document.hidden ? 1.6 : .35; const now = me.time();
      while (k < notes.length && notes[k].t < now + lead) { const n = notes[k++]; if (live && n.t > now - .1) orchestra(this, n, t0 + n.t); }
      if (k >= notes.length) clearInterval(id);
    }, 60);
    return me;
  }
}

const side = m => Math.max(-.6, Math.min(.6, (m - 64) / 40));
// Who plays what. Each function gets one note and the moment it is due.
export const orchestras = {
  hum(s, n, t) {
    const v = n.loud * [.18, .24, .52, .32][n.part];
    s.voice('wings', n.midi, t, n.dur * .97, v, { attack: .13, release: .16, wet: .5, low: 3200, pan: side(n.midi) * .7, detune: (Math.random() - .5) * 26 });
    if (n.part === 2) { s.voice('wings', n.midi + 12, t + .02, n.dur * .9, v * .28, { attack: .16, release: .14, wet: .5, detune: (Math.random() - .5) * 34, pan: -side(n.midi) }); s.voice('bell', n.midi + 12, t, 1.5, n.loud * .035, { wet: .8 }); }
  },
  full(s, n, t) {
    const j = Math.random() * .012, L = n.loud;
    if (n.part === 0) { s.voice('felt', n.midi, t + j, n.dur * 2.2, L * .24, { wet: .35, pan: side(n.midi), release: .35 }); if (n.midi > 60) s.voice('bell', n.midi + 12, t + j, 1, L * .035, { wet: .9, pan: -side(n.midi) }); return; }
    s.voice('felt', n.midi, t + j, n.dur * 1.3, L * [0, .28, .52, .5][n.part], { wet: .4, pan: side(n.midi) * .8, release: .5 });
    s.voice('wings', n.midi, t, n.dur, L * [0, .10, .20, .30][n.part], { attack: n.part === 3 ? .05 : .12, release: .3, wet: .7, pan: -side(n.midi) * .6, low: 2600 });
    if (n.part === 2) { s.voice('wings', n.midi + 12, t, n.dur, L * L * .085, { attack: .2, release: .3, wet: .9, pan: side(n.midi) }); s.voice('bell', n.midi + 12, t, 2, L * .06, { wet: 1 }); }
    if (n.part === 3) s.voice('wings', n.midi + 12, t, n.dur, L * .10, { attack: .2, release: .4, wet: .7, low: 900 });
  },
  night(s, n, t) {
    const L = n.loud, coda = n.bar >= 8, j = Math.random() * .014;
    s.voice('felt', n.midi, t + j, n.dur * (n.part === 0 ? 2.6 : 1.4), L * [.22, .26, .50, .44][n.part], { wet: .75, pan: side(n.midi) * .8, release: .7 });
    if (n.part !== 0) s.voice('wings', n.midi, t, n.dur, L * [0, .06, .12, .16][n.part] * (coda ? Math.max(0, 1 - (n.bar - 8) / 5) : 1), { attack: .3, release: .6, wet: 1.2, low: 1500, pan: -side(n.midi) * .5 });
    if (n.part === 2 || coda && n.midi > 74) s.voice('bell', n.midi, t + j, 2, L * .06, { wet: 1.2, pan: side(n.midi) });
  },
};
