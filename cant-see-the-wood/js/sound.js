// Everything you hear is noise as well: one buffer of it, filtered. Feet, wind, water, owls. There is no other sound source in the wood.
import { PI, TAU, sin, cos, exp, abs, min, max, hypot, clamp, floor } from './math.js';
import { fromStream, streamAt, SPAN, wrap } from './wood.js';

/** The sounds, playing into `out`. Works on any audio context, so it can be checked without speakers. */
export function woodland(ctx, out) {
  const rate = ctx.sampleRate, R = Math.random, rnd = (a, b) => a + R() * (b - a), now = () => ctx.currentTime, G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const noise = ctx.createBuffer(2, rate * 5, rate); for (const c of [0, 1]) { const d = noise.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; }
  const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -12; limit.ratio.value = 8; limit.attack.value = .004; limit.release.value = .25; const master = G(1.15, limit), soft = ctx.createWaveShaper(), half = G(.5, soft); soft.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2) * .92); limit.connect(half); soft.connect(out);
  /* The far trunks answer: a second and a half of scattered echoes. */
  const room = ctx.createConvolver(), ir = ctx.createBuffer(2, rate * 1.7, rate); for (const c of [0, 1]) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; l += ((R() < .02 + t * .3 ? (R() * 2 - 1) * 3 : 0) - l) * (.5 * exp(-t * 2) + .05); d[i] = l * exp(-t * 3.6) * min(1, t * 30); } } room.buffer = ir; room.connect(master); const wet = G(.55, room);
  const hiss = (t, long, loop) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(t, R() * 4.4); if (!loop) s.stop(t + long + .1); return s; }, sieve = (type, f, q = .7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }, chain = (...n) => { n.reduce((a, b) => (a.connect(b), b)); return n.at(-1); };
  /** A place for a sound: how far to the side, how loud, how much of it comes back off the trees. */
  const place = (pan, gain, back = .3) => { const p = ctx.createStereoPanner(), g = G(gain, p); p.pan.value = clamp(pan, -1, 1); p.connect(master); const w = G(back, wet); p.connect(w); return g; };
  /** One puff of noise: a filter, a rise and a fall. */
  const puff = (t, to, f, q, gain, up, down, type = 'bandpass', f2 = f) => { const b = sieve(type, f, q), g = G(0, to); if (f2 !== f) { b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + up + down); } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + up); g.gain.setTargetAtTime(0, t + up, down / 3); chain(hiss(t, up + down * 1.6), b, g); return g; };
  /** A tone made of noise: two very narrow filters, one after the other. pts: [seconds, pitch, loudness]. */
  const pipe = (t, to, pts, q = 55) => { const a = sieve('bandpass', pts[0][1], q), b = sieve('bandpass', pts[0][1], q), g = G(0, to); for (const [s, f, v] of pts) { for (const x of [a, b]) x.frequency.linearRampToValueAtTime(f, t + s); g.gain.linearRampToValueAtTime(v * q * .35, t + s); } a.frequency.setValueAtTime(pts[0][1], t); g.gain.setValueAtTime(0, t); chain(hiss(t, pts.at(-1)[0] + .3), a, b, g); };

  // what is always there
  const air = G(.045, master); chain(hiss(0, 0, true), sieve('lowpass', 330, .3), air); const far = G(.0045, master); chain(hiss(0, 0, true), sieve('bandpass', 2400, .5), far);
  const brookPan = ctx.createStereoPanner(), brook = G(0, brookPan); brookPan.connect(master); { const w = G(.12, wet); brookPan.connect(w); } for (const [f, q, v] of [[520, .9, .5], [1150, 1.4, .42], [2300, 1.2, .2]]) chain(hiss(0, 0, true), sieve('bandpass', f, q), G(v, brook)); let drip = 0;

  const crunch = (t, to, k, dark = 1) => { const n = 3 + floor(R() * 4); for (let i = 0; i < n; i++) puff(t + R() * .09, to, rnd(1300, 4200) * dark, rnd(.8, 2.4), k * rnd(.9, 2.6), .003, rnd(.018, .06)); puff(t, to, 210 * dark, .8, k * 3.2, .006, .09, 'lowpass'); };
  return {
    master,
    mine(water) { const t = now(), to = place(rnd(-.12, .12), .34, .15); if (water) { puff(t, to, 900, .7, 1.8, .01, .22, 'bandpass', 380); for (let i = 0; i < 4; i++) puff(t + rnd(.03, .2), to, rnd(700, 2200), 7, 2, .004, .05); } else crunch(t, to, .75); },
    foot(d, pan, k) { const t = now(); if (k > 5) { const to = place(pan * .6, .95, .5); puff(t, to, 95, .9, 3.2, .012, .9, 'lowpass', 34); puff(t, to, 52, 3, 2.6, .02, 1.3); crunch(t + .02, to, 1.1, .5); for (let i = 0; i < 5; i++) puff(t + rnd(.15, .9), to, rnd(600, 2600), 3, .14, .004, .05); } else if (d < 16) crunch(t, place(pan, clamp(.42 * k / (1 + d * .28), 0, .3), .35), .55, k < .5 ? 1.3 : 1); },
    /** Wind, and what it plays on the branches: open fifths, very quietly. */
    wind(amp) { const t = now(), to = place(rnd(-.3, .3), .5 * amp + .1, .2), long = 7; for (const [f, v, d] of [[260, .55, 0], [620, .30, .5], [1900, .10, 1]]) { const b = sieve('bandpass', f, .6), g = G(0, to); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 2.6 + d); g.gain.linearRampToValueAtTime(0, t + long + d); b.frequency.setValueAtTime(f * .7, t); b.frequency.linearRampToValueAtTime(f * 1.5, t + 3 + d); b.frequency.linearRampToValueAtTime(f * .7, t + long + d); chain(hiss(t, long + 1.5), b, g); } [146.8, 220, 293.7, 329.6, 440, 587.3].forEach((f, i) => { if (R() < .75) pipe(t + .8 + i * .35, to, [[0, f, 0], [1.6, f * 1.004, .05 * amp], [2.6, f * .998, .035 * amp], [4.6, f, 0]], 90); }); },
    hoot(pan) { const t = now() + .05, to = place(pan, 1.5, .9), w = [[0, 790, 0], [.08, 800, .16], [.62, 770, .15], [.8, 740, 0]]; pipe(t, to, w); pipe(t + 2.3, to, [[0, 760, 0], [.03, 780, .10], [.1, 760, 0]]); const wob = []; for (let i = 0; i <= 26; i++) wob.push([i * .055, 790 - i * 1.6 + 14 * (i % 2), i === 0 || i === 26 ? 0 : (i % 2 ? .15 : .05) * min(1, i / 5)]); pipe(t + 2.6, to, wob); },
    roar(pan) { const t = now(), to = place(pan, .5, .8), am = G(0, to), o = ctx.createBufferSource(), saw = ctx.createBuffer(1, floor(rate / 62), rate), d = saw.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = exp(-i / d.length * 4); o.buffer = saw; o.loop = true; o.playbackRate.setValueAtTime(.8, t); o.playbackRate.linearRampToValueAtTime(1.25, t + .7); o.playbackRate.linearRampToValueAtTime(.7, t + 1.9); const gate = G(0, am); o.connect(gate.gain); o.start(t); o.stop(t + 2.2); am.gain.setValueAtTime(0, t); am.gain.linearRampToValueAtTime(1, t + .25); am.gain.setValueAtTime(.9, t + 1.3); am.gain.linearRampToValueAtTime(0, t + 2.1); for (const [f, q, v] of [[190, 3, 2.4], [480, 4, 1.8], [1050, 4, .8]]) chain(hiss(t, 2.2), sieve('bandpass', f, q), G(v, gate)); },
    clack(pan) { const t = now(), to = place(pan, .6, .8); for (let i = 0; i < 6; i++) { const at = t + i * rnd(.02, .11) * (i ? 1 : 0); puff(at, to, rnd(700, 1900), 16, rnd(1.2, 2.6), .001, .06); } },
    /** Something that should not bend, bending. */
    creak(pan) { const t = now(), to = place(pan, 2.4, .4); let at = 0; for (let i = 0; at < 3.4; i++) { at += (.03 + .10 * abs(sin(at * 1.7 + 1))) * rnd(.8, 1.2); const f = 300 + 190 * sin(at * 1.1) + rnd(-15, 15); puff(t + at, to, f, 14, .9, .002, .035); puff(t + at, to, f * 2.7, 18, .4, .001, .02); } },
    /** Breath: in, in, out. */
    sniff(pan) { const t = now(), to = place(pan, .75, .2); for (const [s, f, f2, v, a, b] of [[0, 500, 1300, .7, .22, .16], [.55, 550, 1500, .8, .25, .16], [1.35, 700, 190, 1.4, .3, 1.5]]) { puff(t + s, to, f, .9, v, a, b, 'bandpass', f2); } puff(t + 1.4, to, 110, .8, 1.2, .3, 1.2, 'lowpass'); },
    land(d, pan) { crunch(now(), place(pan, .3 / (1 + d * .2), .3), 1); },
    snap() { const t = now(), to = place(.3, 1.1, .05); puff(t, to, 2600, 3, .9, .001, .02); puff(t + .005, to, 480, 5, .8, .001, .03); puff(t + .085, to, 2100, 3, .7, .001, .022); },
    /** How close the stream is, and which way. Snow makes everything quieter. */
    tick(d, pan, snow) { const t = now(); brook.gain.setTargetAtTime(.42 / (1 + d * d * .035), t, .15); brookPan.pan.setTargetAtTime(clamp(pan, -.8, .8), t, .2); air.gain.setTargetAtTime(.045 - .025 * snow, t, 1.5); if (d < 9 && t > drip) { drip = t + rnd(.04, .3); puff(t, brook, rnd(600, 1900), 12, rnd(.3, 1.6), .004, .05); } },
  };
}

export class Sound {
  constructor() { this.on = true; this.w = null; }
  /** Browsers only allow sound once you have touched something. */
  begin() { if (this.w || this.broken) return; try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.vol = this.ctx.createGain(); this.vol.gain.value = 0; this.vol.connect(this.ctx.destination); this.w = woodland(this.ctx, this.vol); this.level(1.5); } catch { this.broken = true; } }
  level(s = .3) { if (this.w) this.vol.gain.setTargetAtTime(this.on && !document.hidden ? 1 : 0, this.ctx.currentTime, s / 3); }
  toggle() { this.on = !this.on; this.begin(); this.level(); return this.on; }
  /** Where a point is for your ears: [distance, left or right]. */
  from(p) { const c = this.cam; if (!c) return [9, 0]; const x = p[0] - c.eye[0], z = p[2] - c.eye[2], d = hypot(x, z) || 1; return [d, (-x * sin(c.yaw) + z * cos(c.yaw)) / d * .85]; }
  mine(water) { this.w?.mine(water); }
  foot(p, k) { const [d, pan] = this.from(p); this.w?.foot(d, pan, k); }
  land(p) { this.w?.land(...this.from(p)); }
  wind(a) { this.w?.wind(a); }
  snap() { this.w?.snap(); }
  /** For cries and creaks: which one, and where. */
  cry(what, p) { this.w?.[what](this.from(p)[1]); }
  tick(life, cam) { this.cam = cam; if (!this.w || !cam) return; const d = fromStream(cam.eye[0], cam.eye[2]), a = d > 0 ? -1 : 1; this.w.tick(abs(d), a * cos(cam.yaw) * min(1, abs(d) / 3) * .8, life.fall || 0); }
}
