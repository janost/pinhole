// The tune is the picture read aloud. Round every point stand p creatures; the bar has p beats and each creature plays on its own beat, so the
// parts interlock without a gap, as in a Balinese kotekan. One more creature is one more beat.

export const STEP = .176;                       // seconds per beat

const HOME = 196, FIVE = [0, 2, 4, 7, 9], MINOR = [0, 3, 5, 7, 10], SEVEN = [0, 2, 4, 6, 7, 9, 11], ROOTS = [0, 0, -3, 5, 0, -5, 2, -2];
const scale = p => p < 5 ? FIVE : p < 7 ? MINOR.map((x, i) => [0, 2, 5, 7, 9][i]) : p < 9 ? SEVEN : [0, 2, 4, 6, 8, 10];

/** What is played on beat n when p creatures stand round a point. Pure, so that it can also be rendered offline. */
export function score(n, p) {
  const bar = Math.floor(n / p), i = n % p, S = scale(p), root = ROOTS[Math.floor(bar / 4) % ROOTS.length], out = [];
  const at = d => root + S[((d % S.length) + S.length) % S.length] + 12 * Math.floor(d / S.length);
  const up = i < p / 2 ? i * 2 : (p - i) * 2 - 1;                                  // round the point and back
  out.push({ note: at(up + (bar % 4 === 3 ? 1 : 0)), gain: i ? .55 : .9, part: 0, pan: Math.cos(2 * Math.PI * i / p) });
  if ((i * 3) % p < 3 && bar % 8 > 1) out.push({ note: at(up + 4), gain: .3, part: 1, pan: -Math.cos(2 * Math.PI * i / p) });
  if (p > 7 && bar % 2) out.push({ note: at(up + 7), gain: .16, part: 1, pan: Math.sin(2 * Math.PI * i / p), late: .5 });
  if (!i && bar % 2 === 0) out.push({ note: root - 12, gain: .8, part: 2, pan: 0 });
  if (i === Math.floor(p / 2) && bar % 2) out.push({ note: at(2) - 12, gain: .4, part: 2, pan: .2 });
  return out;
}

const hz = n => HOME * 2 ** (n / 12);

export class Band {
  constructor(ctx) {
    this.ctx = ctx; const c = this.comp = ctx.createDynamicsCompressor(); c.threshold.value = -16; c.ratio.value = 5; c.attack.value = .004; c.release.value = .2;
    this.out = ctx.createGain(); this.out.gain.value = 1.1; c.connect(this.out).connect(ctx.destination);
    this.dry = ctx.createGain(); this.dry.connect(c); this.wet = ctx.createGain(); this.wet.gain.value = .32;
    const n = ctx.sampleRate * 2.4 | 0, b = ctx.createBuffer(2, n, ctx.sampleRate); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1;
    for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += (rnd() - lp) * (.65 - .5 * t); d[i] = lp * (1 - t) ** 3.2; } }
    const v = ctx.createConvolver(); v.buffer = b; this.wet.connect(v).connect(c); this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const q = this.noise.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = rnd();
  }
  bus(t, pan, gain) { const c = this.ctx, g = c.createGain(), p = c.createStereoPanner(); g.gain.value = gain; p.pan.value = pan * .75; g.connect(p); p.connect(this.dry); p.connect(this.wet); return g; }
  tone(out, t, f, type, peak, attack, decay, bend = 1) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f * bend, t); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f, t + .05);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(peak * .0008, t + attack + decay); o.connect(g).connect(out); o.start(t); o.stop(t + attack + decay + .02); return o;
  }
  /** One note on the instrument that goes with an animal. */
  play(kind, note, t, gain, pan) {
    const f = hz(note), b = this.bus(t, pan, gain * .34), c = this.ctx;
    if (kind === 'pluck') { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.Q.value = 2; l.frequency.setValueAtTime(f * 9, t); l.frequency.exponentialRampToValueAtTime(f * 1.4, t + .25); l.connect(b); this.tone(l, t, f, 'sawtooth', .5, .003, .55); this.tone(l, t, f * 1.003, 'triangle', .6, .003, .7); }
    if (kind === 'reed') { const l = c.createBiquadFilter(); l.type = 'bandpass'; l.Q.value = 1.2; l.frequency.value = Math.min(2600, f * 3.2); l.connect(b); this.tone(l, t, f, 'square', .75, .018, .3); this.tone(b, t, f, 'sine', .3, .012, .34); }
    if (kind === 'gong') { [[1, .7, 1.5], [1.483, .22, .9], [2.02, .3, .8], [2.74, .16, .5], [4.1, .08, .3]].forEach(([r, a, d]) => this.tone(b, t, f * r, 'sine', a, .004, d)); }
    if (kind === 'drop') { this.tone(b, t, f * 2, 'sine', .7, .002, .22, .55); this.tone(b, t, f, 'sine', .45, .004, .42); }
    if (kind === 'wood') { this.tone(b, t, f, 'sine', .95, .002, .4); this.tone(b, t, f * 3.93, 'sine', .28, .001, .09); this.tone(b, t, f * 9.2, 'sine', .08, .001, .03); }
    if (kind === 'glass') { this.tone(b, t, f * 2, 'sine', .5, .003, 1.1); this.tone(b, t, f * 5.52, 'sine', .13, .002, .5); this.tone(b, t, f * 2.005, 'triangle', .14, .003, .7); }
    if (kind === 'voice') { for (const [q, a] of [[700, 1], [1150, .6], [2700, .22]]) { const l = c.createBiquadFilter(); l.type = 'bandpass'; l.Q.value = 7; l.frequency.value = q; const g = c.createGain(); g.gain.value = a * 1.9; l.connect(g).connect(b); this.tone(l, t, f, 'sawtooth', .6, .03, .42); } this.tone(b, t, f, 'sine', .3, .02, .35); }
  }
  low(note, t, gain) { const b = this.bus(t, 0, gain * .5); this.tone(b, t, hz(note), 'sine', .8, .006, 1.3, 1.6); this.tone(b, t, hz(note) * 2, 'triangle', .14, .006, .6); }
  beat(n, p, t, a, b, m) { for (const e of score(n, p)) { const when = t + (e.late ?? 0) * STEP; if (e.part === 2) this.low(e.note, when, e.gain); else this.play((e.part ? 1 - m : m) > .5 ? b : a, e.note + (e.part ? 12 : 0), when, e.gain, e.pan); } }
  /** The change goes round: a rush of small notes away from the listener. */
  change(t, kind, x, p) { const S = scale(p); for (let i = 0; i < 12; i++) this.play(kind, S[i % S.length] + 12 * Math.floor(i / S.length), t + i * .045 + i * i * .0035, .42 * (1 - i / 14), x * (1 - i / 6)); }
  /** Space takes a breath: a slide up for one more, down for one fewer. */
  bend(t, up) {
    const c = this.ctx, b = this.bus(t, 0, .22), s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(), f = up ? [180, 2400] : [2400, 180]; s.buffer = this.noise; s.loop = true; l.type = 'bandpass'; l.Q.value = 3.5;
    l.frequency.setValueAtTime(f[0], t); l.frequency.exponentialRampToValueAtTime(f[1], t + .95); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.9, t + .45); g.gain.linearRampToValueAtTime(0, t + 1.05); s.connect(l).connect(g).connect(b); s.start(t); s.stop(t + 1.1);
    const o = this.tone(b, t, 98, 'sine', .9, .3, .9); o.frequency.setValueAtTime(up ? 65 : 130, t); o.frequency.exponentialRampToValueAtTime(up ? 131 : 65, t + .9);
  }
}
