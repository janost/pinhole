// The band plays La Folia, which was already old when he was painted and means madness. It is played on whatever he is made of.
import { voices, BASE } from './voices.js';
const RATE = 44100, { min, max, random, floor, pow } = Math, hz = m => 440 * pow(2, (m - 69) / 12);
//          Dm              A               Dm              C               F               C               Dm              A
const FOLIA = [[38, 57, 62, 65], [45, 57, 61, 64], [38, 57, 62, 65], [36, 55, 60, 64], [41, 57, 60, 65], [36, 55, 60, 64], [38, 57, 62, 65], [45, 57, 61, 64], [38, 57, 62, 65], [45, 57, 61, 64], [38, 57, 62, 65], [36, 55, 60, 64], [41, 57, 60, 65], [36, 55, 60, 64], [45, 57, 61, 64], [38, 57, 62, 65]];
const TUNE = [[74, 74, 74], [73, 73, 73], [74, 74, 76], [76, 76, 76], [77, 77, 77], [76, 76, 77], [74, 74, 74], [73, 73, 69], [74, 74, 74], [73, 73, 73], [74, 74, 76], [76, 76, 76], [77, 77, 77], [76, 76, 74], [73, 74, 73], [74, 74, 74]];
const SOUNDS = { orchard: 'crisp', garden: 'soft', sea: 'soft', birds: 'crisp', tea: 'brittle', electric: 'brittle', sweets: 'crisp', clocks: 'metal', people: 'soft', you: 'crisp', himself: 'crisp' };
const LANDS = { teacup: 'clink', plate: 'clink', teapot: 'clink', spoon: 'clang', bulb: 'clink', valve: 'clink', eyecup: 'clink', cog: 'clang', watch: 'clang', key: 'clang', bell: 'clang', spring: 'clang', sugar: 'tick', humbug: 'tick', allsort: 'thud', lollipop: 'tick', cane: 'tick', pearl: 'tick', whelk: 'tick', scallop: 'tick', pointer: 'tick', ibeam: 'tick', hourglass: 'clink', egg: 'tick', him: 'thud' };
export class Sound {
  constructor() { this.on = false; this.want = true; this.ctx = null; this.bar = 0; this.beat = 0; this.at = 0; this.last = {};
    this.tuned = new Promise(ok => { const here = () => ok(voices(RATE)); try { const w = new Worker(new URL('./tuner.js', import.meta.url), { type: 'module' }); w.onmessage = e => { ok(e.data); w.terminate(); }; w.onerror = here; w.postMessage(RATE); } catch { here(); } });
  }
  wake() { if (this.want && !this.on) this.start(); else if (this.ctx?.state === 'suspended' && this.on) this.ctx.resume(); }
  toggle() { this.want = !this.on; this.on ? this.stop() : this.start(); }
  start() {
    this.on = true; this.changed?.(true);
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.ctx = new C(); this.tuned.then(V => { this.wire(c, V); if (this.on) this.loud(.8); });
    }
    this.ctx.resume?.(); this.loud(.8);
  }
  stop() { this.on = false; this.changed?.(false); this.loud(0); }
  loud(v) { if (!this.out) return; this.out.gain.setTargetAtTime(v, this.ctx.currentTime, v ? .2 : .08); this.at = max(this.at, this.ctx.currentTime + .2); }
  wire(c, V) {
    this.buf = {}; for (const k in V) { if (k.startsWith('room')) continue; const b = c.createBuffer(1, V[k].length, RATE); b.copyToChannel(V[k], 0); this.buf[k] = b; }
    const room = c.createConvolver(), ir = c.createBuffer(2, V.roomL.length, c.sampleRate); ir.copyToChannel(V.roomL, 0); ir.copyToChannel(V.roomR, 1); room.buffer = ir;
    this.out = c.createGain(); this.out.gain.value = 0; const lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 8; lim.attack.value = .004; lim.release.value = .18; this.out.connect(lim); lim.connect(c.destination);
    this.music = c.createGain(); this.music.gain.value = .5; this.muffle = c.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 14000; this.music.connect(this.muffle); this.muffle.connect(this.out);
    const wet = c.createGain(); wet.gain.value = .55; this.fx = c.createGain(); this.fx.gain.value = .9; this.fx.connect(this.out); this.muffle.connect(wet); this.fx.connect(wet); wet.connect(room); room.connect(this.out);
  }
  play(name, { at = 0, rate = 1, gain = 1, pan = 0, to = this.fx, bend = 0, loop = false } = {}) {
    const c = this.ctx; if (!c || !this.on || !this.buf?.[name]) return null; const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf[name]; s.loop = loop; const t = max(at || 0, c.currentTime); s.playbackRate.setValueAtTime(rate, t); if (bend) s.playbackRate.linearRampToValueAtTime(rate * (1 + bend), t + .7); g.gain.value = gain; s.connect(g); if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = max(-1, min(1, pan)); g.connect(p); p.connect(to); } else g.connect(to); s.start(t); return { s, g };
  }
  /** Once a frame: keeps a quarter of a second of tune ahead of the clock. */
  frame(show) {
    const c = this.ctx; if (!c || !this.on || !this.buf || c.state !== 'running') return; const f = show.fever, quiet = show.mode === 'gullet' || show.mode === 'you';
    this.muffle.frequency.setTargetAtTime(quiet ? 340 : show.deep ? 2600 : 14000, c.currentTime, .4);
    if (this.at < c.currentTime) this.at = c.currentTime + .05;
    while (this.at < c.currentTime + .28) { const len = .40 / (1 + f * .42); this.step(this.at, len, show, f); this.at += len * (1 + (this.beat % 2 ? -.08 : .08) * f); this.beat++; if (this.beat === 6) { this.beat = 0; this.bar = (this.bar + 1) % 32; } }
  }
  step(t, len, show, f) {
    const b = this.beat, ch = FOLIA[this.bar % 16], tune = TUNE[this.bar % 16], second = this.bar >= 16, mix = show.recipeNow || [[show.diet, 1]], pick = () => { if (show.diet === 'himself') return show.eaten[floor(random() * show.eaten.length)]; let r = random(); for (const [d, w] of mix) if ((r -= w) < 0) return d; return show.diet; };
    const note = (m, v, pan = 0, d = pick()) => this.play(d, { at: t + random() * .012, rate: hz(m) / BASE * (1 + (random() - .5) * .028 * f), gain: v, pan, to: this.music, bend: f > .5 && random() < f * .18 ? (random() - .5) * .25 : 0 });
    if (b === 0) { note(ch[0] + 12, .75); note(ch[0], .5); }
    if (b === 2 || b === 4) { note(ch[1], .26, -.35); note(ch[2], .24, .35); if (!second) note(ch[3], .22, 0); }
    if (b === 0 || b === 2 || b === 5) note(tune[b === 0 ? 0 : b === 2 ? 1 : 2], b === 5 ? .32 : .46, .12);
    if (second || f > .35) { const run = [ch[1], ch[2], ch[3], ch[2] + 12, ch[3], ch[2]]; note(run[(b + this.bar) % 6] + 12, .20 + .1 * f, b % 2 ? .5 : -.5); if (f > .6 && random() < .5) note(run[(b * 2 + 1) % 6] + 24, .10, random() * 2 - 1); }
    if (show.diet === 'clocks') this.play('tick', { at: t, rate: b % 2 ? .8 : 1, gain: .12 });
    if (show.diet === 'himself' && b % 3 === 0) { const d = pick(), e = { at: t + len * 1.5, rate: hz(ch[2] + 7) / BASE, gain: .14, pan: -.6, to: this.music }; this.play(d, e); }
  }
  limit(k, gap) { const t = this.ctx?.currentTime || 0; if (t - (this.last[k] || -9) < gap) return true; this.last[k] = t; return false; }
  pick(d) { this.play('mmm', { rate: 1.05 + random() * .15, gain: .5 }); this.play(d, { rate: 2, gain: .3 }); }
  bite(d) { this.play(SOUNDS[d], { rate: .85, gain: .9 }); }
  chew(d) { this.play(SOUNDS[d], { rate: .8 + random() * .4, gain: .62, pan: random() * .4 - .2 }); if (random() < .35) this.play('mmm', { rate: .9 + random() * .3, gain: .22 }); }
  gulp() { this.play('gulp', { gain: 1 }); }
  turn(d) { this.play('ahh', { gain: .5 }); this.play('rumble', { gain: .4, rate: .8 }); }
  pop(d, y) { if (this.limit('pop', .035)) return; const s = [62, 65, 69, 74, 77, 81, 86]; this.play(d, { rate: hz(s[floor(max(0, min(.999, (y + 2.4) / 4)) * 7)]) / BASE, gain: .16, pan: random() * 1.4 - .7 }); }
  clack(kind, v) { if (this.limit('clack', .02)) return; this.play(LANDS[kind] || 'thud', { rate: .8 + random() * .5, gain: v * .42, pan: random() - .5 }); }
  hungry() { this.play('rumble', { gain: .5, rate: .9 + random() * .3 }); }
  ow() { this.play('ow', { rate: .9 + random() * .3, gain: .7 }); }
  inhale() { this.play('ahh', { gain: .6, rate: .8 }); this.play('wind', { at: (this.ctx?.currentTime || 0) + 1.2, gain: 1 }); }
  ride(on) { if (on) { this.cave = this.play('cave', { gain: 0, loop: true }); this.cave?.g.gain.setTargetAtTime(.9, this.ctx.currentTime, .6); this.play('gulp', { gain: .9, rate: .55 }); } else if (this.cave) { this.cave.g.gain.setTargetAtTime(0, this.ctx.currentTime, .4); this.cave.s.stop(this.ctx.currentTime + 3); this.cave = null; this.play('gulp', { gain: .8, rate: 1.4 }); this.play('ahh', { gain: .5, rate: 1.2 }); } }
  gurgle() { this.play('gulp', { gain: .4, rate: .4 + random() * .5, pan: random() * 1.6 - .8 }); }
  deep() { [1, .5, .25].forEach((r, i) => this.play('ahh', { at: this.ctx ? this.ctx.currentTime + i * .5 : 0, gain: .45 / (i + 1), rate: r * 1.4 })); }
}
