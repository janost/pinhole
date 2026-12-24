// The music: what to sing, what that does to a mouth, and the sound of it. Handel's Hallelujah in four parts, and howls.
// Sounds: three formants (Hz, for a man), voice, breath, hiss and its pitch, and the shape of the mouth: jaw, pucker (or, below 0, wide), lips.
const V = (a, b, c, jaw, pucker, smile = 0) => ({ a, b, c, voice: 1, breath: 0, hiss: 0, jaw, pucker, smile });
const SOUND = {
  a: V(710, 1130, 2560, .95, 0, .15), o: V(520, 830, 2480, .62, .75), O: V(610, 960, 2500, .8, .35), e: V(520, 1780, 2520, .5, -.55, .4), i: V(310, 2190, 2900, .22, -.85, .55), I: V(410, 1900, 2560, .34, -.5, .3), u: V(330, 800, 2330, .24, 1.15), U: V(560, 1250, 2450, .5, 0), R: V(470, 1250, 1750, .38, .35),
  h: { voice: 0, breath: .5 }, l: { a: 350, b: 1050, c: 2750, voice: .5, jaw: .3 }, y: { a: 290, b: 2150, c: 2900, voice: .7, jaw: .15, pucker: -.6 }, r: { a: 370, b: 1100, c: 1580, voice: .5, jaw: .2, pucker: .5 }, w: { a: 300, b: 650, c: 2250, voice: .6, jaw: .1, pucker: 1.1 },
  m: { a: 270, b: 1100, c: 2250, voice: .28, jaw: -.05, nose: 1 }, n: { a: 280, b: 1500, c: 2500, voice: .3, jaw: .12, nose: 1 }, N: { a: 280, b: 1900, c: 2500, voice: .28, jaw: .2, nose: 1 },
  f: { voice: 0, hiss: .1, tone: 5200, jaw: .02 }, v: { voice: .3, hiss: .05, tone: 5000, jaw: .02 }, D: { voice: .35, hiss: .04, tone: 5500, jaw: .15 }, T: { voice: 0, hiss: .1, tone: 6000, jaw: .15 }, s: { voice: 0, hiss: .3, tone: 6900, jaw: .06, pucker: -.4 }, z: { voice: .3, hiss: .17, tone: 6700, jaw: .06, pucker: -.4 }, S: { voice: 0, hiss: .32, tone: 3300, jaw: .1, pucker: .7 },
  p: { voice: 0, jaw: -.06 }, b: { a: 230, voice: .15, jaw: -.06 }, t: { voice: 0, jaw: .08 }, d: { a: 240, voice: .16, jaw: .1 }, k: { voice: 0, jaw: .2 }, g: { a: 240, voice: .15, jaw: .2 },
};
const BURST = { p: [900, .25], t: [5200, .4], k: [2100, .4], b: [700, .12], d: [3800, .15], g: [1900, .15] };
const SAY = { hal: 'h a', le: 'l e', lu: 'l u', jah: 'y a', for: 'f o r', the: 'D U', lord: 'l o d', lords: 'l o dz', god: 'g O d', om: ' O m', ni: 'n I', po: 'p o', tent: 't e nt', reign: 'r e n', eth: ' I T', king: 'k I N', kings: 'k I Nz', dom: 'd U m', of: ' O v', this: 'D I s', world: 'w R ld', is: ' I z', be: 'b i', come: 'k U m', our: ' a r', and: ' a nd', his: 'h I z', christ: 'kr a st', he: 'h i', shall: 'S a l', ev: ' e v', er: ' R' };
const LONG = { h: .07, l: .07, y: .075, r: .06, w: .07, m: .07, n: .065, N: .07, f: .075, v: .05, D: .05, T: .07, s: .085, z: .06, S: .085, p: .06, b: .055, t: .055, d: .045, k: .06, g: .05 };
export const PARTS = ['soprano', 'alto', 'tenor', 'bass'], TEMPO = 60 / 94 / 4; // seconds in a 16th
const seconds = n => n <= 92 * 16 - 4 ? n * TEMPO : (92 * 16 - 4) * TEMPO + (n - 92 * 16 + 4) * TEMPO * 1.7; // the last Hallelujah takes its time
const hertz = m => 440 * 2 ** ((m - 69) / 12);

export function write(score) { // notes and syllables to timed sounds, one list for each part
  const skip = 3 * 16; // the orchestra has the first three bars, and there is no orchestra
  return PARTS.map(part => {
    const list = [], notes = score[part], put = (t, name, f0, k = 1) => { const s = SOUND[name], w = {}; for (const x of ['a', 'b', 'c', 'tone']) if (s[x]) w[x] = s[x]; w.voice = (s.voice || 0) * k; w.breath = s.breath || 0; w.hiss = s.hiss || 0; w.nose = s.nose || 0; w.ring = part === 'soprano' ? .3 : .7; if (f0) w.f0 = f0; list.push({ t, want: w, jaw: s.jaw || 0, pucker: s.pucker || 0, smile: s.smile || 0, k }); };
    let vowel = 'a', tail = '', beat = 0;
    notes.forEach(([at, long, midi, word], n) => {
      const t = seconds(at - skip), end = seconds(at + long - skip), f0 = hertz(midi), next = notes[n + 1], rest = !next || next[0] > at + long, strong = at % 16 === 0 ? 1 : at % 4 === 0 ? .92 : .8, loud = strong * (.72 + .28 * Math.min(1, (midi - score.low[part]) / 14));
      if (word) {
        const [on, v, off = ''] = SAY[word].split(' '); let c = t - [...on].reduce((s, x) => s + LONG[x], 0) * .8; vowel = v; tail = off;
        for (const x of on) { put(c, x, f0, 1); if (x === 'h') Object.assign(list.at(-1).want, { a: SOUND[v].a, b: SOUND[v].b, c: SOUND[v].c }); const b = BURST[x]; c += LONG[x] * .8; if (b) { list.push({ t: c - .012, want: { hiss: b[1], tone: b[0], voice: 0 }, same: true }); list.push({ t: c + .008, want: { hiss: 0 }, same: true }); } }
      }
      put(t, vowel, f0, loud); if (!word && list.at(-1)) list.at(-1).want.voice = loud;
      const last = !next || next[3]; // the syllable ends here
      if (last) { let c = end - (rest ? .035 : .02) - [...tail].reduce((s, x) => s + LONG[x], 0) * .7; if (c < t + .08) c = t + (end - t) * .55; for (const x of tail) { put(c, x, 0, loud); c += LONG[x] * .7; const b = BURST[x]; if (b && rest) { list.push({ t: c, want: { hiss: b[1] * .7, tone: b[0], voice: 0 }, same: true }); list.push({ t: c + .02, want: { hiss: 0 }, same: true }); } } if (rest) list.push({ t: Math.max(c, end - .05), want: { voice: 0, breath: 0, hiss: 0 }, jaw: 0, pucker: 0, smile: 0, k: 0, rest: true }); }
    });
    list.sort((a, b) => a.t - b.t); return list;
  });
}
export const LENGTH = seconds(94 * 16 - 48);

export class Choir {
  constructor(score) {
    score.low = Object.fromEntries(PARTS.map(p => [p, Math.min(...score[p].map(n => n[2]))])); this.lists = write(score); this.mouths = this.lists.map(l => l.filter(e => !e.same)); this.at = [0, 0, 0, 0]; this.playing = false; this.from = 0; this.began = 0; this.context = null; this.muted = false; this.end = LENGTH;
  }
  async open(context = null) { // has to be called from a click or a touch
    if (this.context) { if (this.context.state === 'suspended' && !this.muted) this.context.resume(); return; }
    const c = this.context = context || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 1;
    if (c.resume && !context) c.resume(); c.onstatechange = () => { if (c.state === 'running' && this.ready && this.playing) this.play(this.time()); }; await c.audioWorklet.addModule(new URL('singers.js', import.meta.url)); const node = this.node = new AudioWorkletNode(c, 'singers', { numberOfInputs: 0, outputChannelCount: [2] });
    const dry = c.createGain(), wet = c.createGain(), room = c.createConvolver(), low = c.createBiquadFilter(), air = c.createBiquadFilter(), press = c.createDynamicsCompressor(); dry.gain.value = .018; wet.gain.value = .018; low.type = 'highpass'; low.frequency.value = 70; air.type = 'highshelf'; air.frequency.value = 3500; air.gain.value = 9; press.threshold.value = -14; press.ratio.value = 4; press.attack.value = .006; press.release.value = .22;
    const n = Math.round(c.sampleRate * 3.4), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let s = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate, dark = .62 * Math.exp(-t * 1.5) + .05; s += (Math.random() * 2 - 1 - s) * dark; d[i] = s * Math.exp(-t * 2.35) * Math.min(1, t / .018) * (t < .012 ? 0 : 1); } for (const [t, g] of [[.017, .5], [.029, .4], [.043, .33], [.061, .25]]) d[Math.round((t + ch * .0037) * c.sampleRate)] += g * .3; }
    room.normalize = true; room.buffer = b; node.connect(low); low.connect(air); air.connect(dry); air.connect(room); room.connect(wet); dry.connect(press); wet.connect(press); press.connect(this.out); this.out.connect(c.destination);
    node.port.postMessage({ lists: this.lists.map(l => l.map(e => ({ t: e.t, want: e.want }))) }); this.ready = true; this.onready?.(); if (this.playing) this.play(this.time());
  }
  mute(on) { this.muted = on; if (this.context) { this.out.gain.setTargetAtTime(on ? 0 : 1, this.context.currentTime, .05); if (!on) this.context.resume(); } }
  sleep(on) { if (!this.context?.suspend) return; if (on) this.context.suspend(); else if (!this.muted) this.context.resume(); }
  clock() { return performance.now() / 1000; }
  time() { return this.playing ? Math.max(0, this.clock() - this.began) : this.from; }
  play(from = 0) { this.playing = true; this.began = this.clock() + .12 - from; this.at.fill(0); if (this.ready) this.node.port.postMessage({ play: this.context.currentTime + .12, from }); }
  stop() { if (!this.playing) return; this.from = this.time(); this.playing = false; if (this.ready) this.node.port.postMessage({ stop: this.context.currentTime }); }
  // Where to pick it up again: the start of the phrase that was going on, a breath before somebody comes in.
  phrase(t) { let best = 0; for (const l of this.mouths) for (let i = 1; i < l.length; i++) if (l[i - 1].rest && l[i].t - l[i - 1].t > .5 && l[i].t < t && l[i].t > best) best = l[i].t; return Math.max(0, best - .1); }
  mouth(part) { // what the lips of this part are doing now
    const l = this.mouths[part], t = this.time() + .03 - (this.context?.outputLatency || 0); if (!this.playing) return null; let i = this.at[part]; if (!l[i] || l[i].t > t) i = 0; while (i + 1 < l.length && l[i + 1].t <= t) i++; this.at[part] = i; return l[i].t <= t ? l[i] : null;
  }
  mix(list) { if (this.ready) this.node.port.postMessage({ mix: list }); }
  solo(n, want, size, pan, jump) { if (this.ready) this.node.port.postMessage({ solo: n, want, size, pan, jump }); }
}
// The sound of a mouth of any shape: how far it is open and how wide it is (0 is at rest, both about -1 to 1.5).
export function vowel(open, wide) {
  const o = Math.min(1.35, Math.max(0, open)), w = Math.min(1, Math.max(-1, wide)), k = 1 - .55 * Math.min(1, o); return { a: 285 + 440 * Math.min(1, o) + 120 * Math.max(0, o - 1), b: 1180 + (w > 0 ? 1050 * w * k : 480 * w * (1 - .25 * o)), c: 2450 + 350 * Math.max(0, w) * k };
}
export { hertz };
