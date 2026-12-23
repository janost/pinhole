// The sound: a string band that plays at the speed of running feet, 180 steps a minute. Every colour has a note.
import { TAU, PI, min, max, abs, floor, sin, cos, exp, clamp, mix } from './gl.js';

const D = 146.83, SCALE = [0, 2, 4, 5, 7, 9, 10], note = k => D * 2 ** ((SCALE[((k % 7) + 7) % 7] + 12 * floor(k / 7)) / 12); // D, with a flat seventh: the tuning of 1967
// The tune, eight steps to a bar, over D, C, G and D. Numbers are steps of the scale above D; a dot holds.
const TUNE = '2 . 2 3 4 . 4 5|6 . 5 4 3 . 1 .|5 . 5 4 3 4 5 3|4 . 2 . 0 . . .|2 . 2 3 4 . 7 .|8 . 7 6 4 . 3 .|3 4 5 7 5 4 3 1|2 1 0 -1 0 . . .'.split('|').map(b => b.split(' ').map(x => x === '.' ? null : +x));
const ROOT = [0, 6, 3, 0, 0, 6, 3, 0], BASS = [[0, 0, 4, 0, 7, 4, 2, 4], [6, 6, 10, 6, 13, 10, 8, 10], [3, 3, 7, 3, 10, 7, 5, 7], [0, 2, 4, 5, 7, 5, 4, 2]], CHORD = { 0: [0, 2, 4, 7], 6: [-1, 1, 3, 6], 3: [0, 3, 5, 7] };
const ALAP = [[0, 4], [3, 2], [6, 1], [8, 0], [13, 4], [15, 5], [17, 4], [22, 2], [24, 1], [26, 2], [29, 0]];

export function band(ctx, out) {
  const rate = ctx.sampleRate, wild = Math.random, buf = (sec, f, ch = 1) => { const b = ctx.createBuffer(ch, floor(sec * rate), rate); for (let c = 0; c < ch; c++) f(b.getChannelData(c), c); return b; };
  const master = ctx.createGain(), squash = ctx.createDynamicsCompressor(), lid = ctx.createDynamicsCompressor(), room = ctx.createConvolver(), wet = ctx.createGain(), dry = ctx.createGain(); squash.threshold.value = -18; squash.ratio.value = 2.6; squash.attack.value = .012; squash.release.value = .2; lid.threshold.value = -6; lid.ratio.value = 20; lid.attack.value = .002; lid.release.value = .09; lid.knee.value = 0;
  room.buffer = buf(2.6, (d, c) => { let l = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; l += ((wild() * 2 - 1) - l) * (.55 * exp(-t * 1.3) + .06); d[i] = l * exp(-t * 2.5) * min(1, t * 90) * (c ? 1 : -1); } }, 2); wet.gain.value = .55; dry.connect(squash); wet.connect(room); room.connect(squash); squash.connect(master); master.connect(lid); lid.connect(out); master.gain.value = .9;
  const bus = (g, w) => { const a = ctx.createGain(), b = ctx.createGain(); a.gain.value = g; b.gain.value = w; a.connect(dry); a.connect(b); b.connect(wet); return a; };

  /* strings: a burst of noise going round in a loop. `buzz` is the flat bridge of a sitar, which the string grazes as it swings */
  const string = (f, sec, ring, bright, buzz) => buf(sec, d => { const n = rate / f - .5, len = floor(n), fr = n - len, line = new Float32Array(len + 1); let lp = 0; for (let i = 0; i <= len; i++) { lp += ((wild() * 2 - 1) - lp) * bright; line[i] = lp; } let k = 0, y1 = 0, a = 0; for (let i = 0; i < d.length; i++) { const j = (k + 1) % (len + 1), x = line[k] * fr + line[j] * (1 - fr); let y = .5 * (x + y1); y1 = x; if (buzz) { const lift = .12 + .5 * exp(-i / rate * 1.8); if (y > lift * .5) y -= (y - lift * .5) * buzz; } line[k] = y * ring; k = j; a += (y - a) * .004; d[i] = y - a; } let m = 0; for (let i = 0; i < d.length; i++) m = max(m, abs(d[i])); for (let i = 0; i < d.length; i++) d[i] *= .8 / m * min(1, i / 40) * min(1, (d.length - i) / 2000); });
  const sitar = new Map(), pizz = new Map(), low = new Map(), once = (map, k, f) => map.get(k) || map.set(k, f()).get(k);
  const S = k => once(sitar, k, () => string(note(k), 2.6, .9965, .75, .32)), Z = k => once(pizz, k, () => string(note(k), .7, .976, .42, 0)), B = k => once(low, k, () => string(note(k) / 2, 1.0, .990, .2, .05)), tanpura = [4 - 14, -7, -7, -14].map(k => string(note(k), 5.5, .9988, .5, .45));

  /* drums and feet */
  const slap = [0, 1, 2, 3, 4, 5].map(() => { const f = 330 + 260 * wild(); return buf(.16, d => { let l = 0, p = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; l += ((wild() * 2 - 1) - l) * .35; p += TAU * (f * exp(-t * 14) + 110) / rate; d[i] = l * exp(-t * 60) * .8 + sin(p) * exp(-t * 34) * .45 * min(1, t * 500); } }); });
  const feet = [12, 60].map(n => [0, 1, 2].map(() => buf(.34, d => { for (let k = 0; k < n; k++) { const s = slap[floor(wild() * 6)].getChannelData(0), o = floor((.09 + (wild() + wild() - 1) * .085) * rate), g = (.25 + wild() * .75) / n ** .55; for (let i = 0; i < s.length && o + i < d.length; i++) d[o + i] += s[i] * g; } }, 2)));
  const skin = (f, bend, dec, over, click) => buf(.6, d => { let p = 0, q = 0; for (let i = 0; i < d.length; i++) { const t = i / rate, w = f * (1 + bend * (1 - exp(-t * 9))); p += TAU * w / rate; q += TAU * w * over / rate; d[i] = (sin(p) * exp(-t * dec) + .4 * sin(q) * exp(-t * dec * 1.7) + (wild() * 2 - 1) * click * exp(-t * 260)) * .7; } });
  const na = skin(D * 2, 0, 11, 2.01, .5), tin = skin(D * 2, 0, 5, 3.0, .15), ge = skin(74, .55, 7, 1.5, .1), ka = skin(420, -.3, 60, 1.7, .8);
  const boom = buf(1.9, d => { let p = 0, l = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; p += TAU * (38 + 70 * exp(-t * 11)) / rate; l += ((wild() * 2 - 1) - l) * (.02 + .3 * exp(-t * 22)); d[i] = Math.tanh((sin(p) * 1.4 + l * 1.6) * exp(-t * 4.2)) * min(1, t * 600); } });
  const splash = [0, 1, 2].map(() => buf(.9, (d) => { let l = 0, b = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; l += ((wild() * 2 - 1) - l) * (.06 + .5 * exp(-t * 9)); b += (l - b) * .02; d[i] = (l - b) * exp(-t * 6.5) * min(1, t * 130) * 1.3; } for (let k = 0; k < 11; k++) { const o = floor((.05 + wild() * .5) * rate), f = 500 + 1500 * wild(); let p = 0; for (let i = 0; i < .05 * rate; i++) { const t = i / rate; p += TAU * f * (1 + t * 14) / rate; d[o + i] += sin(p) * exp(-t * 70) * .22; } } }));
  const hiss = buf(4, (d, c) => { for (let i = 0; i < d.length; i++) d[i] = wild() * 2 - 1; }, 2);
  const play = (b, t, g, to, pan = 0, r = 1, end = 0) => { const s = ctx.createBufferSource(), a = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = b; s.playbackRate.value = r; a.gain.value = g; p.pan.value = clamp(pan, -1, 1); s.connect(a); a.connect(p); p.connect(to); s.start(max(t, ctx.currentTime)); if (end) { a.gain.setValueAtTime(g, t + end); a.gain.exponentialRampToValueAtTime(.0008, t + end + .12); s.stop(t + end + .13); } return s; };
  const weather = (f, q, type) => { const s = ctx.createBufferSource(), a = ctx.createGain(), l = ctx.createBiquadFilter(); s.buffer = hiss; s.loop = true; l.type = type; l.frequency.value = f; l.Q.value = q; a.gain.value = 0; s.connect(l); l.connect(a); a.connect(dry); s.start(); return { a, l }; };
  const wind = weather(420, .7, 'bandpass'), rain = weather(5200, .4, 'highpass');

  const strings = bus(.52, .35), feetB = bus(.5, .12), drums = bus(.62, .22), bassB = bus(.62, .05), airB = bus(.34, .9), bigB = bus(.95, .5), drips = bus(.4, .7);
  /** Voices: saws through the shape of an open mouth. */
  const choir = (ks, t, len, g) => { for (const [f, q, a] of [[640, 5, 1], [1080, 7, .6], [2500, 8, .22]]) { const l = ctx.createBiquadFilter(), v = ctx.createGain(); l.type = 'bandpass'; l.frequency.value = f; l.Q.value = q; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g * a, t + len * .28); v.gain.setValueAtTime(g * a, t + len * .8); v.gain.linearRampToValueAtTime(0, t + len * 1.12); l.connect(v); v.connect(airB); for (const k of ks) for (const c of [-7, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = note(k); o.detune.value = c + wild() * 4; o.connect(l); o.start(t); o.stop(t + len * 1.15); } } };
  const organ = (ks, t, len, g) => { const v = ctx.createGain(); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .05); v.gain.setValueAtTime(g, t + len * .86); v.gain.linearRampToValueAtTime(0, t + len); v.connect(airB); const w = ctx.createOscillator(), wg = ctx.createGain(); w.frequency.value = 6.2; wg.gain.value = 5; w.connect(wg); w.start(t); w.stop(t + len); for (const k of ks) for (const [m, a] of [[1, .5], [2, .3], [3, .18], [4, .09]]) { const o = ctx.createOscillator(), x = ctx.createGain(); o.frequency.value = note(k) * m; x.gain.value = a / ks.length; wg.connect(o.detune); o.connect(x); x.connect(v); o.start(t); o.stop(t + len); } };
  /** A tone that slides. */
  const slide = (f0, f1, t, len, g, type, to) => { const o = ctx.createOscillator(), v = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + min(.05, len * .2)); v.gain.setValueAtTime(g, t + len * .75); v.gain.linearRampToValueAtTime(0, t + len); o.connect(v); v.connect(to); o.start(t); o.stop(t + len + .02); };

  let bar0 = null, act = '', spent = 0; const T = {
    master, warm: [() => { for (let k = -3; k < 5; k++) S(k); }, () => { for (let k = 5; k < 12; k++) S(k); }, () => { for (let k = -2; k < 12; k++) Z(k); }, () => { for (let k = 0; k < 14; k++) B(k); }],
    /** Step n of the run falls at time t. `s` says what is going on. */
    step(n, t, s) {
      if (s.act !== act) { act = s.act; bar0 = n; if (act === 'wring') { for (let i = 0; i < 5; i++) slide(55 * 2 ** (i * .7), 55 * 2 ** (i * .7 + 2.4), t, 7.4, .05, 'sawtooth', airB); } if (act === 'dive') { slide(note(7), note(-14), t + 1.2, 3.4, .10, 'sawtooth', airB); slide(note(11), note(-10), t + 1.2, 3.6, .07, 'sawtooth', airB); } }
      const k = n - bar0, b = floor(k / 8), i = k % 8, four = b % 8, r = ROOT[four], on = (...a) => a.includes(act), step = 1 / 3, vib = wild() * .02;
      const drone = on('label', 'shirt', 'line') ? .30 : on('drip', 'birth', 'last') ? .22 : on('alone', 'few', 'wring') ? .14 : .1; if (n % 2 === 0) play(tanpura[(n / 2) % 4], t, drone, strings, [-.4, .2, .4, -.1][(n / 2) % 4]);
      // slow, on its own, finding the notes
      if (on('label', 'shirt', 'line') || on('birth')) for (const [at, p] of ALAP) if (k % 32 === at) play(S(on('line') ? p + 7 : p), t + vib, on('birth') ? .22 : .42, strings, .15);
      if (on('line')) { if (i === 0) { choir(CHORD[r].map(x => x), t, 8 * step, .055); play(B(r % 7), t, .4, bassB); } const m = TUNE[four][i]; if (b >= 1 && m != null) play(S(m), t, .30, strings, -.2); if (i % 4 === 2) play(tin, t, .10, drums, .2); }
      if (on('alone', 'few', 'pack')) { // tiptoe
        const m = TUNE[four][i], v = on('alone') ? .5 : .55; if (m != null) play(Z(m), t, v, strings, -.15); if (!on('alone') || b > 1) if (i % 2 === 0) play(B(BASS[four % 4][i] % 14), t, .55, bassB); if (on('few', 'pack') && i % 4 === 2) for (const c of CHORD[r].slice(1)) play(Z(c + 7), t + .004, .16, strings, .35); }
      if (on('above', 'among', 'giants')) {
        const m = TUNE[four][i]; if (!on('giants')) { if (m != null) { play(S(m), t, .5, strings, -.35); if (on('among')) play(S(m + 7), t + .008, .26, strings, .55); } }
        else { if (m != null) { play(S(m), t, .46, strings, -.5); play(S(m + 7), t + .006, .34, strings, .5); } if (i % 2 === 1) play(S(CHORD[r][floor(i / 2)] + 7), t, .13, strings, .5); }
        play(B(BASS[four % 4][i] % 14), t, i % 2 ? .42 : .7, bassB); if (i === 0) { if (on('giants')) choir([...CHORD[r], CHORD[r][0] + 7, CHORD[r][2] + 7], t, 8 * step, .095); organ(CHORD[r], t, 8 * step, on('giants') ? .16 : .13); }
      }
      if (on('pack') && b > 0 || on('above', 'among', 'giants')) { const g = on('pack') ? .6 : .85, hit = 'gkntgknk'[(i + (b % 4 === 3 && i > 5 ? 2 : 0)) % 8]; play({ g: ge, k: ka, n: na, t: tin }[hit], t, g * { g: .9, k: .3, n: .5, t: .42 }[hit], drums, { g: -.1, k: .3, n: .2, t: .2 }[hit]); if (i % 2 === 1) play(ka, t + step / 2, g * .2, drums, .4); if (i % 4 === 0) play(ge, t, g * .6, drums, 0, .75); if (on('among', 'giants') && i === 4) { play(na, t, .5, drums, -.3, 1.5); play(slap[2], t, .6, drums, -.2, .8); } }
      // feet: one pair, a dozen, a thousand
      const N = s.crowd; if (N > 0 && !on('birth', 'last', 'wring')) { play(slap[floor(wild() * 6)], t, on('alone') ? .8 : on('few') ? .5 : .3, feetB, n % 2 ? .12 : -.12, .9 + .2 * wild()); if (N > 6) play(feet[N > 120 ? 1 : 0][floor(wild() * 3)], t - .06, clamp(Math.log2(N / 5) * .085, .05, .62), feetB, 0, .85 + .25 * wild()); }
    },
    /** Something lands, leaps or breaks: colour h (0 to 7), from the left (-1) or the right (1), and how loud. */
    drop(h, t, pan, g) { play(S([0, 1, 2, 3, 4, 5, 6, 7][h] + 7), t, g * .34, drips, pan, 1, .5); play(slap[h % 6], t, g * .3, drips, pan, 1.5); },
    plop(t) { slide(190, 760, t, .09, .5, 'sine', drips); play(splash[0], t, .9, drips, 0); play(boom, t, .28, bigB, 0, 1.6); },
    whistle(t) { slide(note(18), note(4), t, 1.7, .05, 'sine', airB); },
    stomp(t, g, pan) { play(boom, t, .62 * g, bigB, pan * .5, .9 + wild() * .15); play(splash[floor(wild() * 3)], t + .02, .8 * g, bigB, pan, .55); }, splash(t, g, pan) { play(splash[floor(wild() * 3)], t, g, drips, pan, .8 + .7 * wild()); },
    flick(t) { play(splash[1], t, .8, drips, 0, .7); play(ge, t, .8, drums, 0, .8); slide(160, 520, t, .28, .10, 'triangle', drips); },
    weather(t, s) { wind.a.gain.setTargetAtTime(.045 + .06 * s.gust, t, .4); wind.l.frequency.setTargetAtTime(300 + 420 * s.gust, t, .5); rain.a.gain.setTargetAtTime(s.rain * .026, t, .5); },
  };
  return T;
}

export function player(changed) {
  let ctx = null, B = null, next = null, on = true, away = false; const heard = () => on && ctx?.state === 'running';
  const P = {
    get heard() { return on; }, get playing() { return !!heard(); },
    begin() { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A(); B = band(ctx, ctx.destination); ctx.onstatechange = changed; } if (on && !away && ctx.state !== 'running') ctx.resume().catch(() => {}); },
    toggle() { if (!ctx) { P.begin(); changed(); return; } on = !on; on ? ctx.resume() : ctx.suspend(); changed(); }, rest(x) { away = x; if (ctx && on) x ? ctx.suspend() : ctx.resume(); },
    tick(s) {
      const ev = s.events.splice(0); if (!heard()) { next = null; return; } if (B.warm.length) B.warm.shift()();
      const now = ctx.currentTime, say = { act: s.act, crowd: s.crowd.alive }; if (next == null || next < s.beat - 1) next = Math.ceil(s.beat); while ((next - s.beat) / 3 < .16) { B.step(next, now + max(0, (next - s.beat) / 3) + .03, say); next++; }
      let n = 0; for (const [k, a, b, c] of ev) if (n++ < 9) B[k]?.(...(k === 'drop' ? [a, now + .01, b, c] : k === 'stomp' ? [now + .01, a, b] : k === 'splash' ? [now + .01 + Math.random() * .05, a, b] : [now + .01]));
      B.weather(now, { gust: .5 + .5 * Math.sin(s.t * .6) * Math.sin(s.t * .23), rain: s.wet && ['shirt', 'drip', 'birth', 'alone'].includes(s.act) ? s.wet * (s.act === 'alone' ? 1 - s.u : 1) : 0 });
    },
  }; return P;
}
