// Everything you hear, made here. One list of events on the score's clock; live playing and offline rendering both read from it.
import { POTS, ROAR, SWITCH, DONE, WORDS, TUNE, CHORDS, beatAt } from './score.js';

const KEY = 58, hz = m => 440 * 2 ** ((m - 69) / 12), BLACK = POTS[34].t;
const VOWEL = { a: [760, 1250, 2600], e: [500, 1850, 2550], i: [340, 2150, 2900], o: [500, 880, 2500], u: [350, 850, 2400], y: [360, 2050, 2700] };
const VOICE = { c: { f: 112, rate: .165, vol: .20, telly: true }, r: { f: 88, rate: .25, vol: .22, telly: true }, y: { f: 205, rate: .17, vol: .30 }, g: { f: 84, rate: .21, vol: .42 } };

const rng = s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0, (s >>> 8 & 0xffffff) / 0x1000000);
const buffer = (ctx, secs, fill, ch = 1) => { const b = ctx.createBuffer(ch, Math.ceil(secs * ctx.sampleRate), ctx.sampleRate); for (let c = 0; c < ch; c++) fill(b.getChannelData(c), c, ctx.sampleRate); return b; };

const makeBuffers = ctx => {
  const r = rng(147), clap = (d, sr, at, g) => { const f = .25 + .5 * r(), n = Math.floor(sr * (.006 + .012 * r())); let l = 0, h = 0; for (let i = 0, k = Math.floor(at * sr); i < n * 4 && k < d.length; i++, k++) { const w = (r() * 2 - 1) * Math.exp(-i / n); l += (w - l) * f; h += (l - h) * .12; d[k] += (l - h) * g; } };
  const people = (secs, rate, swell) => buffer(ctx, secs, (d, c, sr) => {
    for (let i = 0, n = secs * rate; i < n; i++) { const at = r() * secs; clap(d, sr, at, (.12 + .5 * r() ** 3) * swell(at / secs)); }
  }, 2);
  return {
    noise: buffer(ctx, 4, d => { for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }),
    brown: buffer(ctx, 6, d => { let v = 0; for (let i = 0; i < d.length; i++) { v = v * .996 + (r() * 2 - 1) * .06; d[i] = v; } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[d.length - 4000 + i] = d[d.length - 4000 + i] * (1 - k) + d[i] * k; } }),
    hall: buffer(ctx, 5, (d, c, sr) => { let l = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, k = .55 * Math.exp(-t * .9) + .06; l += ((r() * 2 - 1) - l) * k; d[i] = l * Math.exp(-t * 1.25) * Math.min(1, t * 60); } }, 2),
    polite: people(4.5, 90, k => Math.sin(Math.min(1, k * 4) * Math.PI / 2) * (1 - k) ** 1.4),
    roar: people(14, 420, k => Math.min(1, k * 18)),
  };
};

// Builds the graph on ctx and returns play(t, when): starts every event whose time has come.
const compose = (ctx, out, B, from) => {
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
  const pan = (p, to) => { const n = ctx.createStereoPanner(); n.pan.value = p; n.connect(to); return n; };
  const hall = ctx.createConvolver(); hall.buffer = B.hall; const wet = gain(.55, out); hall.connect(wet);
  const room = filter('lowpass', 9000, .3, out), far = gain(0, hall); room.connect(far);           // the room, heard through sleep
  const dream = gain(0, out), send = gain(.8, hall); dream.connect(send);
  const setTelly = filter('highpass', 320, .7, filter('lowpass', 2900, .9, room));
  // the choir's shared mouth: "oo" opening to "ah"
  const mouth = gain(1), vow = [[420, 5, .9], [980, 7, .5], [2500, 8, .16]].map(([f, q, g]) => { const v = gain(g, dream), b = filter('bandpass', f, q, v); mouth.connect(b); return b; }), body = gain(.10, dream); filter('lowpass', 500, .3, body); const dull = filter('lowpass', 420, .3, body); mouth.connect(dull);
  const echo = ctx.createDelay(2), back = gain(.42); echo.delayTime.value = .75; echo.connect(back); back.connect(echo); const eOut = pan(.4, dream); echo.connect(eOut);

  const env = (g, t, a, peak, d, r) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, Math.max(t + a, t + d)); g.gain.exponentialRampToValueAtTime(.0001, Math.max(t + a, t + d) + r); };
  const osc = (type, f, t, len, to, cents = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.connect(to); o.start(t); o.stop(t + len); return o; };
  const burst = (b, t, len, to, rate = 1, at = 0, loop = false) => { const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; s.loop = loop; s.connect(to); s.start(t, at); s.stop(t + len); return s; };
  const ping = (f, t, len, vol, to, type = 'sine') => { const g = gain(0, to); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + len); osc(type, f, t, len + .02, g); };

  const clack = (t, vol, bright = 1) => { for (const [f, v, d] of [[2350, .5, .030], [3900, .34, .018], [6100, .2, .010], [1180, .22, .04]]) ping(f * bright, t, d, v * vol, room); const g = gain(0, filter('highpass', 2500, .7, room)); g.gain.setValueAtTime(vol * .5, t); g.gain.exponentialRampToValueAtTime(.0001, t + .012); burst(B.noise, t, .02, g); };
  const thud = (t, vol) => { const g = gain(0, room); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + .28); const o = osc('sine', 118, t, .3, g); o.frequency.exponentialRampToValueAtTime(58, t + .2); const n = gain(0, filter('lowpass', 900, .5, room)); env(n, t, .01, vol * .28, .03, .22); burst(B.noise, t, .3, n, .6, .5); };
  const tick = (t, k, vol) => { const f = k % 2 ? 2100 : 2500; ping(f, t, .03, .10 * vol, room); ping(f * 2.7, t, .012, .06 * vol, room); ping(430, t, .05, .05 * vol, room); };
  const snore = (t, vol, depth) => { // in through the nose, out through the moustache
    const g = gain(0, depth), b = filter('bandpass', 520, 1.6, g), lo = filter('bandpass', 170, 2.2, g), am = gain(.5); am.connect(b); am.connect(lo); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .7); g.gain.linearRampToValueAtTime(vol * 1.15, t + 1.25); g.gain.linearRampToValueAtTime(0, t + 1.6);
    burst(B.noise, t, 1.7, am, .8, .3); const saw = gain(.35, am); osc('sawtooth', 62, t, 1.7, saw).frequency.linearRampToValueAtTime(76, t + 1.4); const m = gain(.5, am.gain); osc('sawtooth', 24, t, 1.7, m).frequency.linearRampToValueAtTime(33, t + 1.5);
    const e = gain(0, depth), f = filter('bandpass', 760, .9, e); e.gain.setValueAtTime(0, t + 1.95); e.gain.linearRampToValueAtTime(vol * .30, t + 2.25); e.gain.linearRampToValueAtTime(0, t + 3.6); f.frequency.setValueAtTime(900, t + 1.9); f.frequency.linearRampToValueAtTime(420, t + 3.6); burst(B.noise, t + 1.9, 1.8, f, .7, 1); };
  const say = (t, who, text) => { // nobody can make out the words, but there are the right number of them
    const v = VOICE[who], to = v.telly ? setTelly : who === 'g' ? filter('lowpass', 1500, .4, out) : pan(-.45, filter('lowpass', 3600, .4, room)); let at = t; const words = text.toLowerCase().replace(/[^a-z ’-]/g, '').split(/[ -]/), n = words.length;
    words.forEach((w, i) => { const parts = w.match(/[^aeiouy]*[aeiouy]+(?:[^aeiouy]+$)?/g) || [w]; for (const p of parts) {
      const [a, b, c] = VOWEL[(p.match(/[aeiouy]/) || ['e'])[0]], len = v.rate * (.75 + .1 * p.length) * (i === n - 1 ? 1.5 : 1), drop = 1.12 - .24 * i / n + .06 * Math.sin(i * 2.4);
      if (/[stfckxz]/.test(p)) { const g = gain(0, filter('highpass', 2600, .6, to)); env(g, at, .008, v.vol * .20, .03, .04); burst(B.noise, at, .1, g, 1, (i * .37) % 3); }
      const g = gain(0); env(g, at + .02, .035, v.vol, len * .6, len * .5); const o = osc('sawtooth', v.f * drop, at + .02, len * 1.4, g); o.frequency.linearRampToValueAtTime(v.f * drop * .93, at + len);
      for (const [f, q, k] of [[a, 6, 1.6], [b, 9, .9], [c, 10, .4]]) g.connect(filter('bandpass', f * (who === 'y' ? 1.15 : 1), q, gain(k, to)));
      at += len; } at += v.rate * .22; }); };

  const choir = (t, len, notes, vol) => notes.forEach((n, i) => { const g = gain(0, pan((i / (notes.length - 1 || 1) - .5) * 1.1, mouth)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(1.1, len * .35)); g.gain.setValueAtTime(vol, t + len); g.gain.linearRampToValueAtTime(0, t + len + 1.6); for (const c of [-7, 6]) { const o = osc('sawtooth', hz(KEY + n), t, len + 1.7, g, c), lf = gain(4 + i, o.detune); osc('sine', 4.6 + i * .23, t, len + 1.7, lf); } });
  const box = (t, n, vol, to = dream) => { const f = hz(KEY + 24 + n); ping(f, t, 2.6, vol, to); ping(f * 2.99, t, .9, vol * .30, to); ping(f * 5.93, t, .28, vol * .16, to); ping(f, t, 1.6, vol * .4, echo); };
  const bell = (t, n, vol) => { const f = hz(KEY + n); for (const [k, v, d] of [[.5, .5, 5], [1, 1, 4], [1.19, .45, 3], [1.5, .3, 2.4], [2, .55, 2.6], [2.66, .25, 1.5], [3.01, .2, 1.2], [4.1, .12, .7]]) ping(f * k, t, d, vol * v, dream); };
  const mallet = (t, n, vol, p) => { const f = hz(KEY + n), to = pan(p, dream); ping(f, t, .55, vol, to); ping(f * 4, t, .09, vol * .3, to); if (vol > .02) ping(f, t, .4, vol * .5, echo); };
  const sing = (t, len, n, vol) => { const g = gain(0, dream), f = hz(KEY + 12 + n); env(g, t, .18, vol, len * .9, .7); const o = osc('triangle', f, t, len + 1.4, g), o2 = osc('sine', f * 2, t, len + 1.4, gain(.18, g)), v = gain(0); v.gain.setValueAtTime(0, t + .3); v.gain.linearRampToValueAtTime(14, t + .9); v.connect(o.detune); v.connect(o2.detune); osc('sine', 5.3, t, len + 1.4, v); o.frequency.setValueAtTime(f * .97, t); o.frequency.linearRampToValueAtTime(f, t + .12); };
  const low = (t, len, n, vol) => { const g = gain(0, dream); env(g, t, .5, vol, len, 1.4); osc('sine', hz(KEY + n), t, len + 2, g); osc('triangle', hz(KEY + n + 12), t, len + 2, gain(.3, g)); };

  const E = [], on = (t, f) => E.push([t, f]);
  // levels and filters follow the clock directly, so a pause or a jump cannot leave them behind
  const curves = [], curve = (param, points) => { const at = t => { let i = 1; while (i < points.length - 1 && points[i][0] <= t) i++; const [t0, a] = points[i - 1], [t1, b] = points[i], k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0))); return a + (b - a) * k; }; param.value = at(from); curves.push([param, at]); };
  curve(room.frequency, [[0, 9000], [12, 7000], [22, 3000], [30, 1100], [60, 1000], [BLACK, 1100], [ROAR - .2, 2400], [ROAR, 9000], [SWITCH + .1, 9000], [SWITCH + .3, 3000], [SWITCH + 1.6, 11000], [DONE + 60, 11000]]);
  curve(far.gain, [[0, .02], [20, .10], [32, .9], [SWITCH, .9], [SWITCH + .05, .03], [DONE + 60, .03]]);
  curve(dream.gain, [[0, .05], [9, .10], [20, .16], [30, .42], [57, .60], [69, .85], [101, .9], [125, 1], [BLACK, .8], [BLACK + 5, .3], [ROAR - 1.6, .0], [ROAR - .01, .0], [ROAR + .02, 1], [SWITCH - .02, 1], [SWITCH, 0], [DONE + 60, 0]]);
  curve(wet.gain, [[0, .5], [ROAR - 1.8, .5], [ROAR - 1, .1], [ROAR, .55], [SWITCH, .55], [SWITCH + .06, .04], [DONE + 60, .04]]);
  curve(vow[0].frequency, [[0, 330], [30, 330], [69, 430], [105, 560], [125, 640], [BLACK, 380], [ROAR, 760], [DONE, 760]]);
  curve(vow[1].frequency, [[0, 800], [30, 800], [69, 930], [105, 1080], [125, 1180], [BLACK, 820], [ROAR, 1240], [DONE, 1240]]);

  for (let s = 0; s < BLACK + 5; s++) on(s, w => tick(w, s, s < 28 ? 1 : 1.5)); for (let s = Math.ceil(SWITCH) + 1; s < DONE + 58; s++) on(s, w => tick(w, s, 1));
  const chest = gain(1, room); for (let s = 24; s < BLACK + 4; s += 4) on(s, w => snore(w, s < 30 ? .4 : .6, chest)); on(SWITCH + .3, w => { const g = gain(1, out); snore(w - .55, .5, g); g.gain.setValueAtTime(1, w + .35); g.gain.linearRampToValueAtTime(0, w + .4); });
  for (const p of POTS) { on(p.t - .42, w => clack(w, .10, .8)); on(p.t, w => clack(w, p.n < 6 ? .42 : .8)); on(p.t + .42, w => thud(w, p.n < 6 ? .4 : p.n === 35 ? 1 : .75)); }
  for (const x of WORDS) on(x.t, w => say(w, x.who, x.text));
  on(POTS[25].t + .9, w => burst(B.polite, w, 4.5, gain(.9, setTelly)));
  on(ROAR + .42, w => { const g = gain(0, out); g.gain.setValueAtTime(0, w); g.gain.linearRampToValueAtTime(.34, w + .5); g.gain.setValueAtTime(.34, w + SWITCH - ROAR - .44); g.gain.linearRampToValueAtTime(0, w + SWITCH - ROAR - .42); burst(B.roar, w, SWITCH - ROAR, g); for (const [f, q, v] of [[620, 1.4, .5], [1150, 1.8, .28], [310, 1.2, .4]]) burst(B.noise, w, SWITCH - ROAR, filter('bandpass', f, q, gain(v * .5, g)), 1, 0, true); });
  on(.12, w => { const g = gain(0, filter('lowpass', 260, .7, out)); env(g, w, .02, .7, .06, .30); burst(B.brown, w, .5, g, 1.6, 1); const e = gain(0, filter('bandpass', 620, .8, out)); env(e, w + .25, .12, .10, .25, .7); burst(B.noise, w + .25, 1.4, e, .7, 2); }); // and down
  // the room itself, and at the end the video of a fire
  on(0, w => { burst(B.brown, w, 400, filter('bandpass', 240, .4, gain(.10, room)), 1, 0, true); });
  on(SWITCH, w => { clack(w, .5, .45); const g = gain(.16, setTelly); burst(B.noise, w, .26, g); });
  { const r = rng(9); for (let s = SWITCH + .4; s < DONE + 58; s += .04 + r() * r() * .5) { const v = .03 + .22 * r() ** 4, f = 900 + 3000 * r(); on(s, w => ping(f, w, .012, v, setTelly, 'square')); } on(SWITCH + .3, w => burst(B.brown, w, 70, gain(.5, setTelly), 1, 0, true)); }
  // the carol
  const len = (b, d) => beatAt(b + d) - beatAt(b);
  CHORDS.forEach(([b, bass, notes], i) => { const next = CHORDS[i + 1]?.[0] ?? 72, d = len(b, next - b), t = beatAt(b), last = b === 66; on(t, w => { choir(w, last ? d - .2 : d, notes, .17 * (last ? 1.2 : 1)); if (t > 28) low(w, d, bass, last ? .10 : .085); if (last) choir(w, d - .2, notes.map(n => n + 12), .12); });
    const step = t < 57 ? 0 : t < 69 ? 1 : t < 125 ? .5 : t < BLACK ? .25 : last ? .125 : 0; if (step) for (let k = 0, m = Math.floor(d / step + 1e-6); k < m; k++) { const up = [...notes, ...notes.map(n => n + 12)], q = k % (up.length * 2 - 2), n = up[q < up.length ? q : up.length * 2 - 2 - q]; on(t + k * step, w => mallet(w, n + (last ? 12 : 0), (last ? .06 : t > 125 ? .085 : .10) * (k % 4 ? .7 : 1), .7 * Math.sin(k * .9))); } });
  for (const [b, n, d] of TUNE) { const t = beatAt(b), l = len(b, d); on(t, w => { if (b < 66) box(w, n, t < 30 ? .16 : t < 69 ? .13 : .11); if (t > 69 && b < 66) sing(w, l, n, t > 125 ? .10 : .075); if (b >= 60) bell(w, n, b === 66 ? .16 : .09); }); }
  { const peal = [24, 23, 21, 19, 17, 16, 14, 12], r = rng(5); for (let k = 0, s = ROAR + 1.2; s < SWITCH - .3; s += .30, k++) { const i = k % 8, row = k >> 3, n = peal[(i ^ (row % 2 && i < 7 ? 1 : 0)) % 8]; on(s, w => bell(w, n - 12, .05)); } } // rounds, more or less

  E.sort((a, b) => a[0] - b[0]); let next = 0;
  // settle the curves if we start in the middle
  const past = E.filter(e => e[0] < from); next = past.length;
  return { play(t, when, ahead) {
    for (const [p, at] of curves) p.setTargetAtTime(at(t), when, .012);
    while (next < E.length && E[next][0] < t + ahead) { const [at, f] = E[next++]; if (ctx.state === 'running' || ctx.startRendering) f(Math.max(ctx.currentTime, when + at - t)); }
  }, rub: { ping: (w, n, v) => mallet(w, n, v, Math.random() * 1.4 - .7), dream } };
};

const LEVEL = .62;
const squash = c => { c.threshold.value = -16; c.knee.value = 14; c.ratio.value = 6; c.attack.value = .004; c.release.value = .25; };

export const makeSound = () => {
  let ctx, B, master, run, song, quiet = false, rustle, nextPing = 0, now = 0;
  const context = () => { ctx = new (window.AudioContext || window.webkitAudioContext)(); const c = ctx.createDynamicsCompressor(); squash(c); c.connect(ctx.destination); master = ctx.createGain(); master.gain.value = quiet ? 0 : LEVEL; master.connect(c); B = makeBuffers(ctx); };
  return {
    start(t) {
      try { if (!ctx) context(); ctx.resume(); } catch { ctx = null; return; }
      if (run) { const old = run; old.gain.setTargetAtTime(0, ctx.currentTime, .05); setTimeout(() => old.disconnect(), 600); }
      run = ctx.createGain(); run.connect(master); song = compose(ctx, run, B, t);
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = B.brown; s.loop = true; f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .5; rustle = ctx.createGain(); rustle.gain.value = 0; s.connect(f); f.connect(rustle); rustle.connect(run); s.start();
    },
    at(t, { rub }) {
      if (!ctx || !song) return; now = t; const w = ctx.currentTime; song.play(t, w + .03, .12);
      if (t < SWITCH) rustle.gain.setTargetAtTime(rub * .5, w, .03); else rustle.gain.setTargetAtTime(0, w, .02);
      if (rub > .45 && t > 28 && t < BLACK && w > nextPing) { nextPing = w + .11 + .1 * Math.random(); let c = CHORDS[0]; for (const x of CHORDS) if (beatAt(x[0]) <= t) c = x; const n = c[2][Math.floor(Math.random() * c[2].length)] + 12 * (1 + Math.floor(Math.random() * 3)); song.rub.ping(w, n, .035 * rub); }
    },
    pause(hidden) { if (ctx) hidden ? ctx.suspend() : ctx.resume(); },
    mute(m) { quiet = m; if (ctx) master.gain.setTargetAtTime(m ? 0 : LEVEL, ctx.currentTime, .03); },
    // how wide the teeth are open: on every note of the tune, and a little on the breath
    sing(t) { let k = 0; for (const [b, , d] of TUNE) { const a = beatAt(b), e = beatAt(b + d); if (t >= a && t < e) k = Math.min(1, (t - a) * 6) * Math.min(1, (e - t) * 3 + .25); } return .25 + .75 * k; },
  };
};

// Renders the nap without speakers, for measuring it. Used by workshop/listen.html.
export const renderAll = (secs, rate = 24000) => {
  const ctx = new OfflineAudioContext(2, secs * rate, rate), g = ctx.createGain(), c = ctx.createDynamicsCompressor(); g.gain.value = LEVEL; squash(c); g.connect(c); c.connect(ctx.destination);
  const song = compose(ctx, g, makeBuffers(ctx), 0); song.play(0, 0, .3);
  for (let k = 1; k * .1 < secs; k++) ctx.suspend(k * .1).then(() => { song.play(k * .1, ctx.currentTime, .3); ctx.resume(); });
  return ctx.startRendering();
};
