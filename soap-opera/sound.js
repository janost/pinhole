// Plays the pit, the voice, the tap and the audience. Everything is scheduled in AudioContext time.
import { clamp } from './gl.js';
import { RATE } from './orchestra.js';

const MIX = { strings: .34, horn: .3, choir: .34, glass: .42, harp: .55, timpani: .8 }, LOOPS = new Set(['strings', 'horn', 'choir', 'glass']);
const ATTACK = { strings: .3, horn: .24, choir: .5, glass: .35 }, RELEASE = { strings: .55, horn: .35, choir: .7, glass: 1.4 };

export class Sound {
  constructor() {
    this.bank = {}; this.notes = new Set(); this.muted = false;
    this.ready = new Promise(done => {
      const w = new Worker(new URL('./orchestra.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data: { name, key, data } }) => { if (name === 'done') { w.terminate(); done(); } else (this.bank[name] ??= {})[key] = data; };
      w.onerror = done;
    });
  }
  get live() { return this.ctx?.state === 'running'; }
  get now() { return this.ctx.currentTime; }

  /** Must be called from a click or a key press. */
  async open() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
    const c = this.ctx = new AudioContext({ latencyHint: 'interactive' }), G = v => { const g = c.createGain(); g.gain.value = v; return g; };
    c.resume();
    this.master = G(this.muted ? 0 : .95); const limit = this.limit = c.createDynamicsCompressor(); limit.threshold.value = -9; limit.ratio.value = 5; limit.attack.value = .004; limit.release.value = .22; this.master.connect(limit).connect(c.destination);
    this.pit = G(1.75); this.voice = G(.52); this.foam = G(1); this.wet = c.createConvolver(); this.wet.normalize = true; const back = G(1.7); this.wet.connect(back).connect(this.master);
    const bus = (n, dry, wet) => { n.connect(G(dry)).connect(this.master); n.connect(G(wet)).connect(this.wet); }; bus(this.pit, .85, .5); bus(this.foam, .8, .22);
    const air = c.createBiquadFilter(); air.type = 'peaking'; air.frequency.value = 3100; air.gain.value = 2.5; air.Q.value = .8; this.voice.connect(air); bus(air, .62, .62);
    // The tap.
    const n = c.createBuffer(1, RATE * 2, RATE), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = n; src.loop = true; const lo = c.createBiquadFilter(); lo.type = 'bandpass'; lo.frequency.value = 620; lo.Q.value = .5; this.tap = G(0); src.connect(lo).connect(this.tap).connect(this.foam); src.start();
    c.audioWorklet?.addModule(new URL('./voice.worklet.js', import.meta.url)).then(() => { this.singer = new AudioWorkletNode(c, 'soprano', { numberOfInputs: 0, outputChannelCount: [1] }); this.singer.connect(this.voice); }).catch(() => {});
    await this.ready; if (this.bank.hall) this.wet.buffer = this.buffer(this.bank.hall[0]);
  }
  buffer(channels) { if (channels.audio) return channels.audio; const b = this.ctx.createBuffer(channels.length, channels[0].length, RATE); channels.forEach((x, i) => b.copyToChannel(x, i)); return channels.audio = b; }

  sing(e) { this.singer?.port.postMessage(e); }

  /** Starts a note in the pit. Sustained ones last until `release`. */
  play({ ins, midi, vel }, t, { shiver = false } = {}) {
    const zones = this.bank[ins]; if (!this.live || !zones) return null;
    const z = Object.keys(zones).map(Number).reduce((a, b) => Math.abs(b - midi) < Math.abs(a - midi) ? b : a), c = this.ctx, s = c.createBufferSource(), g = c.createGain(), loop = LOOPS.has(ins); t = Math.max(t, c.currentTime);
    s.buffer = this.buffer(zones[z]); s.playbackRate.value = 2 ** ((midi - z) / 12); s.loop = loop;
    const peak = vel * MIX[ins]; g.gain.setValueAtTime(loop ? 0 : peak, t); if (loop) g.gain.setTargetAtTime(peak, t, ATTACK[ins] / 2.5);
    let out = s.connect(g); if (shiver) { const v = c.createGain(), o = c.createOscillator(), k = c.createGain(); v.gain.value = .72; k.gain.value = .3; o.frequency.value = 10 + Math.random() * 3; o.connect(k).connect(v.gain); o.start(t); out = g.connect(v); s.onended = () => o.stop(); }
    if (!loop) { const p = c.createStereoPanner(); p.pan.value = clamp((midi - 62) / 60, -.5, .5); out = out.connect(p); } out.connect(this.pit); s.start(t, loop ? Math.random() * 2 : 0);
    if (!loop) return null; const note = { s, g, ins }; this.notes.add(note); return note;
  }
  release(note, t, fast = 0) { if (!note || !this.notes.delete(note)) return; t = Math.max(t, this.now); const r = fast || RELEASE[note.ins]; note.g.gain.cancelScheduledValues(t); note.g.gain.setTargetAtTime(0, t, r / 3); note.s.stop(t + r * 2); }
  /** Everyone stops at once. */
  cut() { if (!this.ctx) return; for (const n of [...this.notes]) this.release(n, this.now, .09); this.sing({ type: 'cut' }); }

  once(buf, gain, { rate = 1, pan = 0, t = 0, to = this.foam } = {}) {
    if (!this.live || !buf) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.buffer(buf); s.playbackRate.value = rate; g.gain.value = gain; p.pan.value = clamp(pan, -1, 1); s.connect(g).connect(p).connect(to); s.start(t || 0);
  }
  /** One bubble. Large ones sound lower. */
  pop(size, pan, gain = 1, t = 0) { this.once(this.bank.pop?.[Math.random() * 8 | 0], gain * .9, { rate: clamp(.13 / (size + .03), .5, 2.1) * (.85 + Math.random() * .3), pan, t }); }
  drip(gain = .5) { this.once(this.bank.drip?.[79], gain, { pan: .15 }); }
  strike(gain) { this.once(this.bank.timpani?.[38], gain, { to: this.pit }); }
  water(x) { if (this.tap) this.tap.gain.setTargetAtTime(x, this.now, .25); }
  swell(on) { if (this.ctx) { this.sing({ type: 'hold', on }); this.pit.gain.setTargetAtTime(on ? 2.5 : 1.75, this.now, on ? 2.2 : .5); } }
  mute(on) { this.muted = on; this.master?.gain.setTargetAtTime(on ? 0 : .95, this.now, .05); }
}
