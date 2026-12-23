// The hold music, and everything it is drowned out by.
// It starts as a tune down a telephone line. The line gets wider the longer you hold, until it is not a line any more.
import { clamp, smooth, lerp, random } from './gl.js';

const BEAT = 60 / 92, R = random(77);
const hz = m => 440 * 2 ** ((m - 69) / 12);
// eight bars, round and round: [bass, chord...]
const BARS = [[38, 57, 61, 64, 66], [35, 57, 62, 64, 66], [43, 59, 62, 66, 69], [45, 57, 62, 64, 67], [38, 57, 61, 66, 69], [42, 57, 61, 64, 69], [43, 59, 62, 64, 71], [45, 59, 61, 64, 67]];
// the tune: [beat, note, length]
const TUNE = [[0, 78, 1.4], [1.5, 76, .4], [2, 78, .9], [3, 81, .9], [4, 78, 1.9], [6, 74, .9], [7, 76, .9], [8, 78, 1.4], [9.5, 79, .4], [10, 78, .9], [11, 74, .9], [12, 76, 2.9], [15.5, 73, .4],
  [16, 74, 1.4], [17.5, 76, .4], [18, 78, .9], [19, 81, .9], [20, 85, 1.9], [22, 83, .9], [23, 81, .9], [24, 83, 1.4], [25.5, 81, .4], [26, 78, .9], [27, 74, .9], [28, 76, 3.2]];

export function sound() {
  let ac = null, on = true, bus = {}, next = 0, beat = 0, S = null, timer = 0, last = '', gull = 0, moan = 0;
  const noise = (sec, brown) => { const b = ac.createBuffer(2, sec * ac.sampleRate, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let v = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { v = (v + .02 * w) / 1.02; d[i] = v * 3.4; } else d[i] = w * .5; } const n = ac.sampleRate * .4 | 0; for (let i = 0; i < n; i++) { const k = i / n; d[i] = d[i] * k + d[d.length - n + i] * (1 - k); } } return b; };
  const node = (type, set = {}) => { const n = ac[`create${type}`](); for (const k in set) n[k] instanceof AudioParam ? n[k].value = set[k] : n[k] = set[k]; return n; };
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[0]; };

  function start(state) {
    S = state;
    if (ac) { ac.resume(); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const out = node('Gain', { gain: on ? .9 : 0 }), comp = node('DynamicsCompressor', { threshold: -14, ratio: 5, attack: .004, release: .3 }), sea = node('BiquadFilter', { type: 'lowpass', frequency: 18000, Q: .3 });
    chain(comp, out, ac.destination); sea.connect(comp);
    const len = 4.2 * ac.sampleRate | 0, ir = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (.75 - .6 * t); d[i] = lp * (1 - t) ** 3.2 * (i < 900 ? i / 900 : 1); } }
    const hall = node('Convolver', { buffer: ir }), wet = node('Gain', { gain: .55 }); chain(hall, wet, comp);
    // the telephone: a narrow band with a little dirt in it
    const phone = node('Gain'), hp = node('BiquadFilter', { type: 'highpass', frequency: 420, Q: .8 }), lp = node('BiquadFilter', { type: 'lowpass', frequency: 2900, Q: 1.1 }), dirt = node('WaveShaper', { curve: Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6) * .55) }), muzak = node('Gain', { gain: 0 });
    chain(phone, hp, dirt, lp, muzak, comp);
    const crackle = node('BufferSource', { buffer: noise(3), loop: true }), cg = node('Gain', { gain: .018 }); chain(crackle, cg, hp); crackle.start();
    // the choir: one throat for everybody
    const throat = node('Gain'), choir = node('Gain', { gain: 0 }); for (const [f, q, g] of [[330, 3, .9], [620, 5, .9], [1050, 7, .5], [2500, 8, .16]]) { const b = node('BiquadFilter', { type: 'bandpass', frequency: f, Q: q }), a = node('Gain', { gain: g }); chain(throat, b, a, choir); } choir.connect(comp); choir.connect(hall);
    const strings = node('Gain', { gain: 0 }), sf = node('BiquadFilter', { type: 'lowpass', frequency: 1500, Q: .4 }); chain(strings, sf, comp); sf.connect(hall);
    const deep = node('Gain', { gain: 0 }); deep.connect(comp);
    const loop = (buf, filters, g0 = 0) => { const s = node('BufferSource', { buffer: buf, loop: true }), g = node('Gain', { gain: g0 }), f = filters.map(q => node('BiquadFilter', q)); chain(s, ...f, g, sea); s.start(0, Math.random() * 2); return { g: g.gain, f }; };
    const white = noise(5), brown = noise(7, true);
    bus = { out, comp, sea, hall, phone, hp, lp, muzak, cg, throat, choir, strings, sf, deep,
      surf: loop(white, [{ type: 'bandpass', frequency: 700, Q: .35 }, { type: 'highpass', frequency: 180 }]), wash: loop(white, [{ type: 'highpass', frequency: 2600 }]), swell: loop(brown, [{ type: 'lowpass', frequency: 420 }], 0),
      wall: loop(white, [{ type: 'bandpass', frequency: 1500, Q: .3 }]), rumble: loop(brown, [{ type: 'lowpass', frequency: 95 }]), under: loop(brown, [{ type: 'lowpass', frequency: 210 }]) };
    next = ac.currentTime + .08; clearInterval(timer); timer = setInterval(play, 60);
  }

  const env = (g, t, a, peak, d, end) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(0, t + a + d, end); };
  function osc(type, f, t, stop, dest, det = 0) { const o = node('Oscillator', { type, frequency: f, detune: det }); o.connect(dest); o.start(t); o.stop(stop); return o; }
  function keys(m, t, len, v, dest) { const g = node('Gain'), g2 = node('Gain'), c = osc('sine', hz(m), t, t + len + .9, g), k = osc('sine', hz(m) * 3.0, t, t + len + .9, g2); g2.gain.setValueAtTime(hz(m) * 1.5, t); g2.gain.setTargetAtTime(0, t, .09); g2.connect(c.frequency); env(g, t, .004, v, len * .35, .22); g.connect(dest); }
  function tick(t, v, f, d) { const s = node('BufferSource', { buffer: tick.b ||= noise(.5) }), b = node('BiquadFilter', { type: 'bandpass', frequency: f, Q: 1.4 }), g = node('Gain'); env(g, t, .001, v, 0, d); chain(s, b, g, bus.phone); s.start(t, 0, .2); }
  function hold(m, t, len, v, dest, type = 'sawtooth') { for (const d of [-9, 8]) { const g = node('Gain'); env(g, t, Math.min(1.1, len * .35), v, Math.max(0, len - 1.1), .5); osc(type, hz(m), t, t + len + 2.2, g, d + (R() - .5) * 5); g.connect(dest); } }

  // Notes are written a moment before they are needed. How loud each section plays is decided every frame, in update().
  function play() {
    if (!ac || !S || S.mode !== 'hold') return;
    const h = S.held;
    while (next < ac.currentTime + .22) {
      const b = beat % 32, bar = BARS[Math.floor(b / 4)], q = b % 4, t = next;
      if (h < 26) { // the arrangement you get from the box under the reception desk
        if (q === 0 || q === 1.5 || q === 3) for (const m of bar.slice(1)) keys(m, t + R() * .006, .5, .05, bus.phone);
        if (q === 0 || q === 2.5) keys(bar[0] + 12, t, .7, .17, bus.phone); if (q === 2) keys(bar[0] + 19, t, .5, .13, bus.phone);
        if (q % 1 === 0) tick(t, .10, 6000, .022); else tick(t, .055, 7500, .016); if (q === 1 || q === 3) tick(t, .15, 1900, .035); if (b % 8 === 3.5) tick(t, .12, 1100, .03);
        for (const [at, m, len] of TUNE) if (at === b) keys(m, t, len * BEAT, .17, bus.phone);
      }
      if (h > 4 && h < 39 && q === 0) for (const m of bar.slice(1)) { hold(m, t, 4 * BEAT, .026, bus.throat); if (h > 10) hold(m - (m > 64 ? 12 : 0), t, 4 * BEAT, .020, bus.strings); }
      if (h > 12 && h < 39 && q === 0) { hold(bar[0], t, 4 * BEAT, .13, bus.deep, 'triangle'); hold(bar[0] - 12, t, 4 * BEAT, .15, bus.deep, 'sine'); }
      if (h > 15 && h < 40) for (const [at, m, len] of TUNE) if (at === b) { hold(m - 12, t, len * BEAT * 1.15, .05, bus.strings); if (h > 21) hold(m, t, len * BEAT * 1.15, .034, bus.throat); }
      next += BEAT / 2; beat += .5;
    }
  }

  // pts: [[seconds, note], ...]. The oldest instrument in the building.
  function whale(pts, v, dry = .35, delay = 0) {
    if (!ac) return;
    const t = ac.currentTime + delay, end = pts.at(-1)[0], g = node('Gain'), f = node('BiquadFilter', { type: 'bandpass', frequency: 300, Q: 1.1 }), d = node('Gain', { gain: dry }), a = node('Oscillator', { type: 'sawtooth' }), b = node('Oscillator', { type: 'sine' }), lfo = node('Oscillator', { frequency: 5.2 }), lg = node('Gain', { gain: 14 });
    for (const [o, up] of [[a, 0], [b, -12]]) { o.frequency.setValueAtTime(hz(pts[0][1] + up), t); for (const [s, m] of pts.slice(1)) o.frequency.exponentialRampToValueAtTime(hz(m + up), t + s); o.connect(g); o.start(t); o.stop(t + end + .6); lg.connect(o.detune); }
    lfo.connect(lg); lfo.start(t); lfo.stop(t + end + .6);
    f.frequency.setValueAtTime(hz(pts[0][1]) * 1.6, t); for (const [s, m] of pts.slice(1)) f.frequency.exponentialRampToValueAtTime(hz(m) * 2.1, t + s);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + end * .22); g.gain.setValueAtTime(v, t + end * .7); g.gain.linearRampToValueAtTime(0, t + end + .4);
    chain(g, f, d, bus.comp); f.connect(bus.hall);
  }
  function burst(t, v, from, to, dur, q = .5) { const s = node('BufferSource', { buffer: burst.b ||= noise(4), loop: true }), f = node('BiquadFilter', { type: 'lowpass', frequency: from, Q: q }), g = node('Gain'); f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .05 + dur * .04); g.gain.exponentialRampToValueAtTime(.001, t + dur); chain(s, f, g, bus.comp); s.start(t); s.stop(t + dur + .1); }
  function chirp(t, f0, f1, dur, v, pan, dest = bus.comp, type = 'sine') { const o = node('Oscillator', { type }), g = node('Gain'), p = node('StereoPanner', { pan }); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * .2); g.gain.linearRampToValueAtTime(0, t + dur); chain(o, g, p, dest); o.start(t); o.stop(t + dur + .02); }
  function cry(v, pan) { const t = ac.currentTime + .05, n = 2 + Math.floor(R() * 4); for (let i = 0; i < n; i++) { const d = t + i * .27 + R() * .05, f = 1150 + R() * 250 - i * 40; chirp(d, f, f * 1.32, .07, v, pan, bus.hall, 'triangle'); chirp(d + .06, f * 1.32, f * .82, .17, v, pan, bus.hall, 'triangle'); } }

  function event(what) {
    if (!ac) return; const t = ac.currentTime;
    if (what === 'hold') { next = t + .12; beat = 0; tick(t, .5, 900, .012); tick(t + .05, .3, 1500, .010); }
    if (what === 'fall') {
      const big = S.peakHeld > 12; tick(t, .7, 1000, .012);
      if (!big) for (let i = 0; i < 3; i++) { const g = node('Gain'); g.gain.setValueAtTime(0, t); g.gain.setValueAtTime(.12, t + .12 + i * .38); g.gain.setValueAtTime(0, t + .30 + i * .38); osc('sine', 400, t, t + 1.6, g); g.connect(bus.phone); }
    }
    if (what === 'under') { const v = clamp(.35 + S.peakHeld * .02, 0, 1); burst(t, 1.1 * v, 6000, 160, 2.6 + v * 2.2); burst(t, 1.4 * v, 260, 50, 4 + v * 2); chirp(t, 72, 24, 2.4, .9 * v, 0); for (let i = 0; i < 46; i++) { const at = t + .5 + R() ** 1.7 * 6.5, f = 260 + R() * 900; chirp(at, f, f * (1.5 + R()), .05 + R() * .08, .05, R() * 1.6 - .8); } if (S.peakHeld > 26) { whale([[0, 45], [1.2, 50], [2.6, 57], [3.6, 52]], .34, .22, 3.0); whale([[0, 57], [.8, 64], [1.9, 54]], .2, .1, 7.2); } }
    if (what === 'surface') { burst(t, .55, 5200, 700, 1.5); burst(t + .1, .22, 9000, 3000, 2.4); }
    if (what === 'drain' && !S.under) burst(t, .16, 3200, 900, 2.2);
  }

  const to = (p, v, k = .12) => p.setTargetAtTime(v, ac.currentTime, k);
  function update(dt) {
    if (!ac || ac.state !== 'running') return;
    const h = S.held, hold = S.mode === 'hold', fall = S.mode === 'fall', u = S.under ? 1 : 0, H = S.H, tall = clamp(H / 60), hush = hold ? smooth(38, 42, h) : 0, live = hold ? 1 : 0;
    // the line widens
    const wide = smooth(5, 22, h);
    to(bus.hp.frequency, lerp(420, 30, wide)); to(bus.lp.frequency, lerp(2900, 15000, wide ** 2)); to(bus.cg.gain, live * .018 * (1 - wide));
    to(bus.muzak.gain, (hold ? .85 * (1 - .92 * smooth(11, 24, h)) : fall && S.since < 1.6 && S.peakHeld <= 12 ? .8 : 0), hold ? .12 : .02);
    to(bus.choir.gain, live * 1.5 * smooth(5, 26, h) * (1 - hush), hold ? .3 : .05); to(bus.strings.gain, live * .95 * smooth(9, 29, h) * (1 - hush), hold ? .3 : .05); to(bus.sf.frequency, lerp(700, 3600, smooth(12, 36, h))); to(bus.deep.gain, live * .85 * smooth(12, 29, h) * (1 - hush), hold ? .3 : .05);
    // the sea
    const br = .5 + .5 * Math.sin(S.t * .80 + 2.2), calm = S.mode === 'idle' || S.mode === 'after' || S.mode === 'drain' ? 1 : 0;
    to(bus.surf.g, (calm * (.10 + .20 * br ** 2) + (hold ? .05 * (1 - tall) : 0)) * (1 - u), .4); to(bus.wash.g, calm * (.012 + .045 * (.5 + .5 * Math.sin(S.t * .80 + .9)) ** 3) * (1 - u), .5); to(bus.swell.g, calm * .35 + .1, .6);
    const q = fall ? smooth(.4, 4.5, S.since) : 0;
    to(bus.wall.g, (hold ? .035 + .055 * tall : fall ? (.03 + .75 * q ** 1.6) * (.25 + tall) : 0) * (1 - .75 * hush) * (1 - u), .15); to(bus.wall.f[0].frequency, lerp(1700, 700, tall) * (1 - .4 * q));
    to(bus.rumble.g, (hold ? .9 * tall * (1 - .35 * hush) : fall ? (.5 + 2.4 * q) * (.2 + tall) : 0) * (1 - u), .25); to(bus.under.g, u * 1.1, .2);
    to(bus.sea.frequency, u ? 340 : 18000, u ? .03 : .10);
    // who else is about
    if ((calm || hold && H < 40) && (gull -= dt) < 0) { gull = 5 + R() * 11; cry(.055, R() * 1.6 - .8); }
    if (hold && h > 26 && h < 38 && (moan -= dt) < 0) { moan = 5; whale([[0, 50], [.9, 57], [2.2, 52]], .13, .1); }
    const cue = hold ? (h > 57 ? 'd' : h > 52.2 ? 'c' : h > 44.2 ? 'b' : h > 40.6 ? 'a' : '') : '';
    if (cue !== last) { last = cue; if (cue === 'a') whale([[0, 33], [1.6, 38], [3.4, 36]], .55, .5); if (cue === 'b') whale([[0, 42], [.8, 54], [1.7, 52], [2.7, 54], [3.7, 57], [5.0, 54]], .5, .45); if (cue === 'c') whale([[0, 54], [.7, 52], [1.3, 54], [2.2, 57], [3.4, 45], [4.6, 38]], .5, .45); if (cue === 'd') whale([[0, 38], [2, 45], [4, 38]], .4, .4); }
    if (S.crown?.legs === 1 && S.mode === 'after' && Math.floor(S.t * 9) !== update.k) { update.k = Math.floor(S.t * 9); chirp(ac.currentTime + .01, 2600 + R() * 900, 1500, .014, .05, clamp(S.crown.p[0] / 4 - .1, -1, 1)); }
  }
  function mute(v) { on = !v; if (ac) to(bus.out.gain, on ? .9 : 0, .05); }
  return { start, event, update, mute, sleep: () => ac?.suspend(), wake: () => ac?.resume(), get on() { return on; }, get context() { return ac; }, get bus() { return bus; } };
}
