// Sound for the bars. Every foot that comes down is one note of the animal's chord, so its walk is its tune, as fast as the bars go and backwards too.
// Under it lies the chord itself, each note on two strings. While the bars are in line the two agree. When the bars are turned they beat against
// each other, faster the further they are out: a moire for the ear.
const hz = n => 440 * 2 ** ((n - 69) / 12);

// a struck iron bar: the partials of a free bar, the high ones gone first
function bar(ctx, f, long, bright) {
  const r = ctx.sampleRate, b = ctx.createBuffer(1, Math.ceil(r * long), r), d = b.getChannelData(0), parts = [[1, 1, 1], [2.756, .42 * bright, .42], [5.404, .2 * bright, .16], [8.933, .1 * bright, .07]];
  for (const [ratio, level, life] of parts) { const w = 2 * Math.PI * f * ratio / r; if (f * ratio > r * .45) continue; const t = long * life / 5; for (let i = 0; i < d.length; i++) d[i] += Math.sin(w * i) * level * Math.exp(-i / r / t); }
  let seed = 7; for (let i = 0; i < r * .004; i++) { seed = seed * 16807 % 2147483647; d[i] += (seed / 1073741824 - 1) * .25 * bright * (1 - i / (r * .004)); }
  for (let i = 0; i < 40; i++) d[i] *= i / 40; return b;
}
function hall(ctx, long) {
  const r = ctx.sampleRate, b = ctx.createBuffer(2, Math.ceil(r * long), r); let seed = 11;
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let low = 0; for (let i = 0; i < d.length; i++) { seed = seed * 16807 % 2147483647; const t = i / d.length; low += (seed / 1073741824 - 1 - low) * (.5 - .42 * t); d[i] = low * (1 - t) ** 3.2 * Math.min(1, i / 300); } } return b;
}

export class Sound {
  constructor(ctx) {
    this.ctx = ctx; this.on = true; this.cache = new Map(); this.slide = null; this.busy = 0; const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.out = g(0, ctx.destination); const press = ctx.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; press.attack.value = .004; press.release.value = .2; press.connect(this.out);
    this.dry = g(1, press); const room = ctx.createConvolver(); room.buffer = hall(ctx, 2.6); room.connect(press); this.wet = g(.5, room);
    const dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 760; dull.Q.value = .3; dull.connect(this.dry); dull.connect(this.wet);
    this.strings = [0, 1, 2].map(() => { const level = g(0, dull); return { level, film: null, pairs: [0, 1, 2, 3].map(i => [0, 1].map(() => { const o = ctx.createOscillator(); o.type = 'triangle'; const v = g(i ? .5 : .7, level); o.connect(v); o.start(); return o; })) }; });
    const hiss = ctx.createBufferSource(), n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = n.getChannelData(0); let s = 5; for (let i = 0; i < d.length; i++) { s = s * 16807 % 2147483647; d[i] = s / 1073741824 - 1; }
    hiss.buffer = n; hiss.loop = true; this.band = ctx.createBiquadFilter(); this.band.type = 'bandpass'; this.band.Q.value = .8; this.sweep = g(0, this.dry); hiss.connect(this.band).connect(this.sweep); hiss.start(); this.out.gain.setTargetAtTime(.8, ctx.currentTime, .4);
  }
  strike(note, loud, long, bright, pan) {
    const { ctx } = this, key = `${note} ${long} ${bright}`; if (!this.cache.has(key)) this.cache.set(key, bar(ctx, hz(note), long, bright));
    const s = ctx.createBufferSource(), v = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = this.cache.get(key); v.gain.value = loud; p.pan.value = pan; s.connect(v).connect(p); p.connect(this.dry); p.connect(this.wet); s.start();
  }
  // once a frame. voices: three of { film, song, level, off } where `off` is how far the bars are out of line. slide: in pitches. edge: 0 to 1
  frame({ voices, slide, edge, pushed }, dt) {
    const { ctx } = this, now = ctx.currentTime, before = this.slide ?? slide; this.slide = slide; this.busy = Math.max(0, this.busy - dt * 9);
    voices.forEach((v, i) => {
      const s = this.strings[i]; if (!v) { s.level.gain.setTargetAtTime(0, now, .1); return; }
      if (s.film !== v.film) { s.film = v.film; v.song.notes.forEach((n, j) => s.pairs[j].forEach(o => o.frequency.setValueAtTime(hz(n + 12 * (n < 44)), now))); }
      s.pairs.forEach(([a, b], j) => { const beat = Math.min(9, v.off * 26) * (1 + j * .31); a.detune.setTargetAtTime(0, now, .1); b.detune.setTargetAtTime(1731 * beat / a.frequency.value, now, .1); });
      s.level.gain.setTargetAtTime(v.level * edge * .05, now, .18);
      if (v.level < .35 || edge < .5) return;
      const far = Math.abs(slide - before); if (far > 1.5) return;
      v.song.steps.forEach((t, j) => { const hits = Math.abs(Math.floor(slide - t) - Math.floor(before - t)); if (!hits || this.busy > 3) return; this.busy++; const w = v.song.weight, soft = .8 / (1 + this.busy * .5), pan = [-.35, .3, -.15, .4][j];
        this.strike(v.song.notes[j] + 12, .16 * soft * v.level, 3, .8 - w * .5, pan); if (w > .05) this.strike(33 - w * 7, .55 * w * soft * v.level, .5, .05, pan * .4); });
    });
    // a stick along the railings, when it is a hand that moves them
    const ticks = Math.abs(Math.floor(slide * 3) - Math.floor(before * 3)); if (ticks && Math.abs(pushed) > .004 && edge > .5 && this.busy < 6) { this.busy += .6; this.strike(93 + (Math.abs(Math.floor(slide * 3)) * 5) % 7, Math.min(.05, .012 + Math.abs(pushed) * .25), .5, 1, Math.sin(slide)); }
    const rush = Math.abs(edge - (this.edge ?? edge)) / Math.max(dt, .004); this.edge = edge; this.sweep.gain.setTargetAtTime(Math.min(.09, rush * .05), now, .05); this.band.frequency.setTargetAtTime(500 + 2600 * (1 - edge), now, .05);
  }
  toggle() { this.on = !this.on; this.ctx.resume?.(); this.out.gain.setTargetAtTime(this.on ? .8 : 0, this.ctx.currentTime, .08); return this.on; }
  hush(away) { this.out.gain.setTargetAtTime(away || !this.on ? 0 : .8, this.ctx.currentTime, .1); }
}
