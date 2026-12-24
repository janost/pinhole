// Satie's first Gymnopédie, a bar for every bar they dance: a felted piano, strings that come in when it gets dark, and a very large room.
import { BAR } from './pair.js';
const BEAT = BAR / 3, NAMES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, pitch = s => NAMES[s[0]] + (s[1] === '#' ? 1 : 0) + 12 * (+s.at(-1) + 1);
// One word per bar. Tune: notes a beat each, or one long one; - holds, . is a rest. Left hand: the low note, then what is played on the second beat (a comma for the third).
const TUNE = '. . . . .:f#5:a5 g5:f#5:c#5 b4:c#5:d5 a4 f#4 - - - .:f#5:a5 g5:f#5:c#5 b4:c#5:d5 a4 c#5 f#5 e4 - - a4:b4:c5 e5:d5:b4 d5:c5:b4 d5 -:-:d5 e5:f5:g5 a5:c5:d5 e5:d5:b4 d5 -:-:d5'.split(' ');
const ENDS = ['g5 f#5 b4:a4:b4 c#5:d5:e5 c#5:d5:e5 f#4 c5+a4+e4+c4 d5+a4+f#4+d4'.split(' '), 'g5 f5 b4:c5:f5 e5:d5:c5 e5:d5:c5 f4 c5+a4+e4+c4 d5+a4+f4+d4'.split(' ')];
const G = 'g2/b3+d4+f#4', D = 'd2/a3+c#4+f#4', LEFT = [...Array(8).fill([G, D]).flat(), 'f#2/a3+c#4+f#4', 'b1/b3+d4+f#4', 'e2/g3+b3', 'e2/b3+d4+g4', 'd2/f3+a3+d4', 'a1/a3+c4+e4', 'd2/g3+b3+e4', 'd2/d3+g3+b3+e4', 'd2/c3+e3+a3+d4', 'd2/c3+f#3+a3+d4', 'd2/a3+c4+f4', 'd2/a3+c4+e4', 'd2/d3+g3+b3+e4', 'd2/c3+e3+a3+d4', 'd2/c3+f#3+a3+d4'];
const LEFTS = [['e2/b3+e4+g4', 'f#2/a3+c#4+f#4', 'b1/b3+d4+f#4', 'e2/c#4+e4+a4', 'e2/a3+c#4+f#4+a4', 'e2/b2+a3+d4,e3+b3+d4+g4', 'a2+g3/', 'd2+a2+d3/'], ['e2/b3+e4+g4', 'e2/a3+d4+f4+a4', 'e2/a3+c4+f4', 'e2/c4+e4+a4', 'e2/a3+c4+f4+a4', 'e2/b2+a3+d4,e3+b3+d4+g4', 'a2+g3/', 'd2+a2+d3/']];
export const SONG = [0, 1].flatMap(k => [...TUNE, ...ENDS[k]].map((t, i) => [t, [...LEFT, ...LEFTS[k]][i]])).concat([['.', '/'], ['.', '/']]); // eighty bars, five times round the dance

const RATE = 44100;
// A piano string under felt: partials a little sharp of where they should be, the high ones gone first.
function string(note) {
  const f = 440 * 2 ** ((note - 69) / 12), long = Math.min(7, 2.2 + 900 / f), n = Math.floor(RATE * long), out = new Float32Array(n), B = .00035 * (f / 220) ** 1.2;
  for (let k = 1; k <= 12; k++) { const h = k * f * Math.sqrt(1 + B * k * k); if (h > 9000) break; const amp = Math.exp(-.52 * (k - 1) * (1 + f / 900)) * (k === 7 ? .3 : 1) / Math.sqrt(k), slow = .55 + f / 420 + k * .35;
    for (const [d, g] of [[-.00028, .6], [.00031, .4]]) { const w = 2 * Math.PI * h * (1 + d) / RATE, c = 2 * Math.cos(w); let a = 0, b = Math.sin(w), e = amp * g, q = Math.exp(-slow / RATE), e2 = amp * g * .35, q2 = Math.exp(-slow * .28 / RATE); for (let i = 0; i < n; i++) { out[i] += a * (e + e2); const x = c * b - a; a = b; b = x; e *= q; e2 *= q2; } } }
  const up = Math.floor(RATE * .007); for (let i = 0; i < up; i++) out[i] *= (i / up) ** 1.5; let hum = 0; for (let i = 0; i < RATE * .05; i++) { hum += ((Math.random() * 2 - 1) - hum) * .06; out[i] += hum * .10 * Math.exp(-i / RATE * 90); } for (let i = 0; i < 4000; i++) out[n - 1 - i] *= i / 4000; return out;
}
const raw = new Map(), wound = k => { if (!raw.has(k)) raw.set(k, string(k)); return raw.get(k); }, NEEDED = [38, 45, ...SONG.flatMap(([t, l]) => (t + ':' + l).split(/[:/,+]/).filter(q => /\d/.test(q)).map(pitch))].map(n => Math.round(n / 3) * 3).filter((k, i, a) => a.indexOf(k) === i);
export function makeRoom(ctx) { const n = Math.floor(ctx.sampleRate * 5.5), b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate; l += ((Math.random() * 2 - 1) - l) * Math.max(.05, .55 * Math.exp(-t * .9)); d[i] = l * Math.exp(-t * 1.15) * Math.min(1, t * 30); } } const v = ctx.createConvolver(); v.buffer = b; return v; }
export function makeBand(ctx) {
  const out = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), room = makeRoom(ctx), soft = ctx.createDynamicsCompressor(), low = ctx.createBiquadFilter(), strings = ctx.createGain(), veil = ctx.createBiquadFilter(), bank = new Map();
  dry.gain.value = .62; wet.gain.value = .50; soft.threshold.value = -14; soft.ratio.value = 3; soft.attack.value = .02; soft.release.value = .4; low.type = 'lowpass'; low.frequency.value = 5200; veil.type = 'lowpass'; veil.frequency.value = 900; strings.gain.value = .10; const bus = ctx.createGain(); bus.connect(low); low.connect(dry); low.connect(room); room.connect(wet); strings.connect(veil); veil.connect(dry); veil.connect(room); dry.connect(soft); wet.connect(soft); soft.connect(out);
  const near = note => { const k = Math.round(note / 3) * 3; if (!bank.has(k)) { const s = wound(k), b = ctx.createBuffer(1, s.length, RATE); b.copyToChannel(s, 0); bank.set(k, b); } return [bank.get(k), 2 ** ((note - k) / 12)]; };
  const band = { out, bus, strings, veil, low, room, near,
    key(note, at, loud, long = 0) { const [b, r] = near(note), s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = b; s.playbackRate.value = r; s.start(at); p.pan.value = (note - 60) / 60; g.gain.setValueAtTime(loud, at); if (long) { g.gain.setValueAtTime(loud, at + long); g.gain.exponentialRampToValueAtTime(.0001, at + long + .7); s.stop(at + long + .8); } s.connect(g).connect(p).connect(bus); },
    bow(note, at, long, loud) { const g = ctx.createGain(), f = 440 * 2 ** ((note - 69) / 12); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + long * .45); g.gain.linearRampToValueAtTime(0, at + long * 1.25); g.connect(strings); for (const d of [-6, 5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; const v = ctx.createOscillator(), vg = ctx.createGain(); v.frequency.value = 4.6 + d * .05; vg.gain.value = 5; v.connect(vg).connect(o.detune); o.connect(g); for (const x of [o, v]) { x.start(at); x.stop(at + long * 1.3); } } },
    bar(i, at) { const [tune, left] = SONG[(i % 80 + 80) % 80], [bass, chord] = left.split('/'), human = () => (Math.random() - .5) * .014, notes = tune.split(':'), loud = .36 + .05 * Math.sin(i * .7);
      notes.forEach((t, k) => { if (t === '.' || t === '-') return; const hold = BEAT * (notes.length === 1 ? 3.1 : 1.15); t.split('+').forEach(q => { band.key(pitch(q), at + k * BEAT + .012 + human(), loud * (t.includes('+') ? .6 : k ? .92 : 1), notes.length === 1 ? 0 : hold); if (!t.includes('+')) band.key(pitch(q) + 12, at + k * BEAT + .02, loud * .10); }); });
      if (bass) bass.split('+').forEach(q => band.key(pitch(q), at + human(), .24)); if (chord) chord.split(',').forEach((c, k) => c.split('+').forEach(q => band.key(pitch(q), at + BEAT * (1 + k) + human(), .135))); if (bass) { for (const q of [bass.split('+')[0], ...(chord || '').split(',')[0].split('+').slice(-2)]) if (q) band.bow(pitch(q), at, BAR, .16); } } };
  return band;
}
export function makeSound(button) {
  let ctx = null, band = null, on = false, shift = 0, next = 0, opening = null, dark = 0;
  // the strings are made one at a time while nobody is listening yet
  let k = 0; (function wind() { if (k < NEEDED.length) { setTimeout(() => { wound(NEEDED[k++]); wind(); }, k ? 90 : 4000); } })();
  const label = () => button.setAttribute('aria-pressed', on);
  function start() { if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = new C(); band = makeBand(ctx); band.out.connect(ctx.destination); shift = null; } ctx.resume?.(); on = true; band.out.gain.setTargetAtTime(.8, ctx.currentTime, .3); label(); }
  function stop() { on = false; band?.out.gain.setTargetAtTime(0, ctx.currentTime, .15); label(); }
  const first = e => { if (e.target?.closest?.('button') || e.key && (e.key.toLowerCase() === 'm' || e.key === 'Tab' || e.metaKey || e.ctrlKey || e.altKey)) return; done(); if (!on) start(); }, done = () => { removeEventListener('pointerup', first); removeEventListener('keydown', first); }; addEventListener('pointerup', first); addEventListener('keydown', first);
  button.addEventListener('click', () => { done(); on ? stop() : start(); }); addEventListener('keydown', e => { if (e.key.toLowerCase() === 'm' && !e.repeat && !e.metaKey && !e.ctrlKey) { done(); on ? stop() : start(); } }); document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : on && ctx.resume(); });
  return {
    // The dance follows the music once there is music.
    time(t) { if (!ctx || ctx.state !== 'running') return t; const now = ctx.currentTime; if (shift === null || Math.abs(now - shift - t) > .3) { shift = now - t; next = Math.ceil(t / BAR + .04); } while (next * BAR + shift < now + .5) { const at = next * BAR + shift; if (on && at > now) band.bar(next - (opening ??= next), at); next++; } return t + (now - shift - t) * .03; },
    light(sun, open) { if (!band) return; const d = Math.min(1, Math.max(0, (open - 1) / 1.5)); if (Math.abs(d - dark) < .01) return; dark = d; const t = ctx.currentTime; band.strings.gain.setTargetAtTime(.10 + .42 * d, t, .5); band.veil.frequency.setTargetAtTime(900 + 1500 * d, t, .5); band.low.frequency.setTargetAtTime(5200 - 3300 * d, t, .4); },
    // 0 a shooting star, 1 one that burns up in his air, 2 one that lands on her, 3 one that falls in the water
    fall(who, x, y) { if (!band || !on) return; const t = ctx.currentTime, scale = [62, 66, 69, 74, 78, 81, 86], up = scale[Math.floor((y * .5 + .5) * 6.99)] || 74; for (let i = 0; i < 4; i++) band.key(up + [24, 19, 12, 7][i], t + i * .10, .05 + i * .012, .1); if (who) band.key(who === 2 ? 38 : who === 1 ? 45 : up - 12, t + .5, who === 2 ? .5 : .28); if (who === 3) for (let i = 1; i < 4; i++) band.key(up + 12 + i * 5, t + .5 + i * .09, .07, .1); }
  };
}
