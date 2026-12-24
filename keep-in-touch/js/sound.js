// Everything here is made on the spot: pins that rattle, knuckles, a heartbeat, breath, and a piano in the room behind the wall.
// The piano plays Satie's first Gymnopedie (1888). It is muffled at first and gets clearer the longer you stay in touch.
const F = m => 440 * 2 ** ((m - 69) / 12);
// [bar, beat, note, beats]: the first two phrases of the tune, and the low note and chord under every bar
const TUNE = [[4, 1, 78, 1], [4, 2, 81, 1], [5, 0, 79, 1], [5, 1, 78, 1], [5, 2, 73, 1], [6, 0, 71, 1], [6, 1, 73, 1], [6, 2, 74, 1], [7, 0, 69, 3], [8, 0, 66, 10],
  [12, 1, 78, 1], [12, 2, 81, 1], [13, 0, 79, 1], [13, 1, 78, 1], [13, 2, 73, 1], [14, 0, 71, 1], [14, 1, 73, 1], [14, 2, 74, 1], [15, 0, 69, 3], [16, 0, 73, 3], [17, 0, 78, 3], [18, 0, 64, 9]];
const LOW = [[43, [59, 62, 66]], [38, [57, 61, 66]]], BARS = 22, BEAT = 60 / 66;

export class Sound {
  constructor(ctx) {
    this.ctx = ctx; const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; }, bi = (type, f, Q = .7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = Q; return n; };
    this.out = g(.9); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; lim.attack.value = .003; lim.release.value = .2; this.out.connect(lim); lim.connect(ctx.destination);
    // pins: a few thousand tiny steel clicks in a loop, turned up when something moves
    const sr = ctx.sampleRate, L = sr * 3, clicks = ctx.createBuffer(2, L, sr); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let c = 0; c < 2; c++) { const d = clicks.getChannelData(c); for (let n = 0; n < 2600; n++) { const at = Math.floor(rnd() * L), f = 2600 + 5200 * rnd() ** 1.5, a = .05 + .3 * rnd() ** 5, len = Math.floor(sr * (.0015 + .009 * rnd())); for (let i = 0; i < len * 4; i++) d[(at + i) % L] += a * Math.sin(6.283 * f * i / sr) * Math.exp(-i / len); } }
    this.pins = g(0); const hp = bi('highpass', 1400), lp = this.bright = bi('lowpass', 5000); hp.connect(lp); lp.connect(this.pins); this.pins.connect(this.out);
    for (const r of [1, .73]) { const s = ctx.createBufferSource(); s.buffer = clicks; s.loop = true; s.playbackRate.value = r; s.connect(hp); s.start(); }
    const N = ctx.createBuffer(1, sr * 2, sr), nd = N.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = rnd() * 2 - 1; this.noise = N;
    // breath
    this.breath = g(0); const bs = ctx.createBufferSource(); bs.buffer = N; bs.loop = true; const bb = this.breathTone = bi('bandpass', 700, .6); bs.connect(bb); bb.connect(this.breath); this.breath.connect(this.out); bs.start();
    // the room behind the wall
    this.room = g(.0); this.wall = bi('lowpass', 260, .4); const ir = ctx.createBuffer(2, sr * 2.6, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.exp(-i / sr * 2.4) * Math.min(1, i / 300); } const cv = ctx.createConvolver(); cv.buffer = ir; const wet = g(.5); this.piano = g(1); this.piano.connect(this.wall); this.piano.connect(cv); cv.connect(wet); wet.connect(this.wall); this.wall.connect(this.room); this.room.connect(this.out);
    this.next = ctx.currentTime + .3; this.bar = 2; this.g = g; this.bi = bi;
  }
  note(m, at, beats, v) {   // a felted piano: a few sines, the high ones gone first
    const c = this.ctx, d = Math.min(7, beats * BEAT + 1.4); [1, 2, 3, 4.02].forEach((k, i) => { const o = c.createOscillator(), a = this.g(0); o.frequency.value = F(m) * k * (1 + .0004 * i * i); const p = v * [1, .42, .16, .07][i], l = d / (1 + i * .8); a.gain.setValueAtTime(0, at); a.gain.linearRampToValueAtTime(p, at + .008); a.gain.exponentialRampToValueAtTime(p * .3, at + l * .35); a.gain.exponentialRampToValueAtTime(.0001, at + l); o.connect(a); a.connect(this.piano); o.start(at); o.stop(at + l + .05); });
  }
  bars() {   // writes the piano a little ahead
    while (this.next < this.ctx.currentTime + 1.2) { const b = this.bar % BARS, [low, chord] = LOW[b % 2], t = this.next; this.note(low, t, 3, .26); chord.forEach((n, i) => this.note(n, t + BEAT + i * .012, 2, .1)); for (const [bar, beat, m, len] of TUNE) if (bar === b) this.note(m, t + beat * BEAT, len, .27); this.next += 3 * BEAT; this.bar++; }
  }
  thud(f, a, len, at, pan = 0) { const c = this.ctx, o = c.createOscillator(), g = this.g(0), p = c.createStereoPanner(); p.pan.value = pan; o.frequency.setValueAtTime(f * 1.7, at); o.frequency.exponentialRampToValueAtTime(f, at + .03); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(a, at + .004); g.gain.exponentialRampToValueAtTime(.0001, at + len); o.connect(g); g.connect(p); p.connect(this.out); o.start(at); o.stop(at + len + .02); }
  burst(f, Q, a, len, at, pan = 0) { const c = this.ctx, s = c.createBufferSource(), b = this.bi('bandpass', f, Q), g = this.g(0), p = c.createStereoPanner(); p.pan.value = pan; s.buffer = this.noise; g.gain.setValueAtTime(a, at); g.gain.exponentialRampToValueAtTime(.0001, at + len); s.connect(b); b.connect(g); g.connect(p); p.connect(this.out); s.start(at, Math.random()); s.stop(at + len + .02); }
  play(e) {
    const t = this.ctx.currentTime + .005, pan = ((e.x ?? .5) - .5) * 1.2, v = e.v ?? 1;
    if (e.kind === 'knock' || e.kind === 'tap') { this.thud(e.kind === 'tap' ? 170 : 128, .55 * v, .16, t, pan); this.burst(560, 1.4, .5 * v, .07, t, pan); this.burst(4200, .8, .16 * v, .2, t + .012, pan); }
    else if (e.kind === 'heart') { this.thud(46, .5, .2, t, pan * .5); this.thud(41, .34, .24, t + .27, pan * .5); }
    else if (e.kind === 'pat') { this.thud(95, .2 * v, .1, t, pan); this.burst(900, .7, .12 * v, .06, t, pan); }
  }
  /** Once a frame: how much is moving, how close somebody's face is, how well you know each other (all 0 to 1), and the breath from -1 to 1. */
  frame(stir, near, bond, breath, events) {
    const t = this.ctx.currentTime, to = (p, v, k) => p.setTargetAtTime(v, t, k); to(this.pins.gain, .55 * stir ** 1.3, stir > (this.was || 0) ? .02 : .09); this.was = stir; to(this.bright.frequency, 2600 + 5200 * stir, .05);
    to(this.breath.gain, near * (.012 + .03 * Math.max(0, Math.abs(breath) - .25)), .12); to(this.breathTone.frequency, breath > 0 ? 950 : 560, .3); to(this.room.gain, .5 + .35 * bond, .8); to(this.wall.frequency, 300 + 2300 * bond * bond, .8);
    for (const e of events) this.play(e); this.bars();
  }
}
