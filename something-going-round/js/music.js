'use strict';
// The band. A gavotte in G (with a second one in the minor over a drone), written out by hand below,
// played on synthesised harpsichord, strings, recorder, tambour and triangle.
// The band's pitch and speed both follow the patient's temperature: A = 415 when well, 440 with a fever.

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = s => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12; };
const line = str => { let t = 0; return str.trim().split(/[\s|]+/).map(x => { const [n, d] = x.split(':'), o = { t, m: n === '-' ? 0 : midi(n), d: +(d || 1) }; t += o.d; return o; }); };

const TUNE = {
  A: line(`B4 D5 | G5 F#5:.5 G5:.5 E5 G5 | F#5 E5:.5 D5:.5 D5 B4 | E5 C5 A4 B4:.5 C5:.5 | B4:2 B4 D5 | G5 F#5:.5 E5:.5 F#5 A5 | G5:.5 F#5:.5 E5:.5 D5:.5 C#5 E5 | D5 F#5 E5 C#5 | D5:2`),
  B: line(`A4 D5 | C5 B4:.5 A4:.5 B4 D5 | F#5 E5:.5 D#5:.5 E5 G5 | A5 G5:.5 F#5:.5 F#5 D#5 | E5:2 E5 G5 | A5 G5:.5 F#5:.5 G5 D5 | E5 D5:.5 C5:.5 D5 C5 | B4 E5 B4 A4 | G4:2`),
  M: line(`D5 D5 | G5 F5:.5 Eb5:.5 D5 C5:.5 Bb4:.5 | C5 D5:.5 Eb5:.5 D5 D5 | G5:.5 A5:.5 Bb5:.5 G5:.5 A5 F#5 | G5:2 Bb5 A5 | G5 F#5:.5 G5:.5 A5 D5 | Eb5 D5:.5 C5:.5 Bb4 C5:.5 D5:.5 | C5 A4 Bb4 A4 | G4:2`),
};
const BASS = {
  A: line(`G3:2 | B3 G3 C4 C3 | D3 F#3 G3 G2 | C3 E3 F#3 D3 | G2:2 G3 B3 | C#4 A3 D4 D3 | B3 G3 A3 A2 | F#3 D3 G3 A3 | D3 D2`),
  B: line(`D3 F#3 | F#3 D3 G3 B3 | D#3 B2 E3 E3 | C4 A3 B3 B2 | E3:2 C3 E3 | F#3 D3 G3 B3 | C4 A3 D3 F#3 | G3 C3 D3 D3 | G3 G2`),
};
// one entry per beat-pair; two chords when the harmony moves inside it
const CH = { G: [7, 11, 2], C: [0, 4, 7], D: [2, 6, 9], D7: [2, 6, 0], A7: [9, 1, 7], Em: [4, 7, 11], Am: [9, 0, 4], B7: [11, 3, 9], Gm: [7, 10, 2] };
const HARM = {
  A: 'G G C D G C D7 G G A7 D G A7 D Em,A7 D'.split(' '),
  B: 'D D7 G B7 Em Am B7 Em C D7 G Am D7 G,C G,D G'.split(' '),
};
const THIRD = { 62: 58, 67: 63, 65: 62, 63: 60, 60: 57, 58: 55, 69: 66, 70: 67, 66: 62, 57: 54, 55: 50 }; // the second recorder, a third below in G minor
const low3 = m => { const o = m > 71 ? 12 : 0, k = m - o; return (THIRD[k] ?? k - 3) + o; };
const near = (pc, about) => { let m = about - ((about - pc) % 12 + 12) % 12; return about - m > 6 ? m + 12 : m; };
const SCALE = [7, 9, 11, 0, 2, 4, 6];
const stepUp = (m, k = 1) => { const s = Math.sign(k); for (let n = Math.abs(k); n > 0;) { m += s; if (SCALE.includes(m % 12)) n--; } return m; };

const Music = { on: false, muted: false, ev: [], next: 0, beat: 0, a4: 415, map: [] };

// ---- writing it out: every note of the evening, in absolute beats
Music.compose = function (parts) {
  const ev = this.ev = [];
  const put = (i, t, m, d, v, x) => ev.push({ i, t, m, d, v, x });
  const tune = (at, key, inst, o = {}) => TUNE[key].forEach(n => { if (n.m && n.t >= (o.from || 0) && n.t < (o.to || 99)) put(inst, at + n.t, n.m + (o.up || 0), n.d * (o.leg || .92), (o.v || .7) * (n.t % 4 === 2 ? 1.12 : n.t % 2 === 0 ? 1 : .86)); });
  const bass = (at, key, inst, o = {}) => BASS[key].forEach(n => put(inst, at + n.t, n.m, n.d * (o.leg || .85), (o.v || .6)));
  const chords = (at, key, o = {}) => HARM[key].forEach((c, h) => {
    const cs = c.split(','); for (let b = 0; b < 2; b++) {
      if (o.half && b) continue;
      const pcs = CH[cs[Math.min(b, cs.length - 1)]]; pcs.forEach((p, k) => put('harp', at + h * 2 + b + k * .025, near(p, (o.about || 62) + k * 2), o.half ? 1.7 : .8, (o.v || .32) * (b ? .75 : 1)));
    }
  });
  const pad = (at, key, v, about = 64) => HARM[key].forEach((c, h) => { const cs = c.split(','); cs.forEach((q, j) => CH[q].slice(0, 2).forEach((p, k) => put('str', at + h * 2 + j * 2 / cs.length, near(p, about + k * 7), 2 / cs.length * .97, v))); });
  // the "double": the same tune with its long notes filled in
  const double = (at, key, inst, o = {}) => { const T = TUNE[key]; T.forEach((n, i) => {
    const q = T[(i + 1) % T.length].m, up = o.up || 0, v = o.v || .6;
    if (n.d === 1) { const dir = q > n.m ? 1 : -1, s = [n.m, stepUp(n.m), n.m, Math.abs(q - n.m) > 4 ? n.m + (q - n.m > 0 ? 4 : -5) : stepUp(n.m, dir)]; if (!SCALE.includes(((s[3] % 12) + 12) % 12)) s[3] = stepUp(s[3]); s.forEach((m, k) => put(inst, at + n.t + k * .25, m + up, .24, v * (k ? .72 : 1))); }
    else if (n.d === .5) { put(inst, at + n.t, n.m + up, .24, v); put(inst, at + n.t + .25, stepUp(n.m) + up, .24, v * .7); }
    else { [0, 1, 2, 1, 0, -1, 0, 0].forEach((k, j) => j < n.d * 4 && put(inst, at + n.t + j * .25, stepUp(n.m, k) + up, .24, v * .8)); }
  }); };
  const drum = (at, n, v, busy) => { for (let b = 0; b < n; b++) { const p = b % 4; if (p === 2) put('tamb', at + b, 0, .3, v); else if (p === 0) put('tamb', at + b, 0, .3, v * .7); else if (busy) put('jing', at + b, 0, .1, v * .6); if (busy > 1) { put('jing', at + b + .5, 0, .1, v * .5); if (p === 1) put('tamb', at + b + .5, 0, .2, v * .5); } } };

  let t = parts.slide.at;
  tune(t, 'A', 'harp', { v: .62 }); bass(t, 'A', 'cel', { v: .8 }); bass(t, 'A', 'harp', { v: .5 }); pad(t, 'A', .32); drum(t, 32, .8);
  t = parts.ball.at;
  tune(t, 'A', 'vln', { v: .62 }); tune(t, 'A', 'harp', { v: .6 }); tune(t, 'A', 'flu', { v: .4, up: 12 }); bass(t, 'A', 'cel', { v: .72 }); bass(t, 'A', 'harp', { v: .6 }); chords(t, 'A'); pad(t, 'A', .3); drum(t, 32, .62, 1);
  t += 32; tune(t, 'A', 'harp', { v: .72 }); tune(t, 'A', 'flu', { v: .42 }); bass(t, 'A', 'harp', { v: .6 }); chords(t, 'A', { v: .26 }); drum(t + 16, 16, .3);
  t += 32; tune(t, 'B', 'flu', { v: .6 }); bass(t, 'B', 'cel', { v: .5 }); bass(t, 'B', 'harp', { v: .5 }); chords(t, 'B', { v: .3 });
  t += 32; tune(t, 'B', 'vln', { v: .66 }); tune(t, 'B', 'harp', { v: .6 }); tune(t, 'B', 'flu', { v: .42, up: 12 }); bass(t, 'B', 'cel', { v: .72 }); bass(t, 'B', 'harp', { v: .6 }); chords(t, 'B'); pad(t, 'B', .3); drum(t, 32, .66, 1);

  t = parts.guest.at;
  for (let r = 0; r < 2; r++) {
    for (let b = 0; b < 32; b += 8) { put('dro', t + b, 43, 8.1, .5); put('dro', t + b, 50, 8.1, .42); if (r) put('dro', t + b, 55, 8.1, .26); }
    TUNE.M.forEach(n => { put('flu', t + n.t, n.m, n.d * .95, r ? .62 : .5); if (r) put('flu', t + n.t, low3(n.m), n.d * .95, .4); put('harp', t + n.t, n.m - 12, n.d, .34); });
    for (let b = 0; b < 32; b += 2) put('harp', t + b, b % 4 ? 43 : 31, 1.8, .5);
    if (r) drum(t, 32, .34); t += 32;
  }

  t = parts.fever.at;
  for (const [k, key] of ['A', 'B', 'A', 'B'].entries()) {
    double(t, key, 'harp', { v: .55 + k * .04 }); bass(t, key, 'cel', { v: .7 + k * .06, leg: .6 }); bass(t, key, 'harp', { v: .6 }); chords(t, key, { v: .3 });
    if (k) { tune(t, key, 'vln', { v: .5 + k * .06, leg: .8 }); pad(t, key, .22 + k * .05); }
    if (k > 1) { double(t, key, 'flu', { v: .28 + k * .05, up: 12 }); tune(t, key, 'vln', { v: .4, up: 12, leg: .7 }); }
    drum(t, 32, .5 + k * .14, 1 + (k > 0)); t += 32;
  }

  // everybody stops. Then she sends for herself: one voice, two, four, each bar pair another
  t = parts.match.at;
  put('dro', t, 43, 17, .3); put('dro', t + 4, 50, 13, .24);
  [[4, 'D5', 2], [6, 'G5', 3], [10, 'F#5', 1], [11, 'E5', 1], [12, 'D5', 3.6]].forEach(([b, n, d]) => put('flu', t + b, midi(n), d, .34));
  t += 16;
  const walk = [['G', 43], ['D', 42], ['Em', 40], ['Em', 38], ['C', 36], ['G', 35], ['Am', 45], ['D7', 38], ['G', 43], ['D', 42]];
  walk.forEach(([c, b], k) => {
    const at = t + k * 4, pcs = CH[c]; put('cel', at, b, 3.8, .5 + k * .03); put('harp', at, b, 3, .6); put('harp', at + 2, b + 12, 1.5, .45);
    const voices = 1 + Math.floor(k / 1.6), seq = [0, 1, 2, 1, 0, 2, 1, 2];
    for (let v = 0; v < voices; v++) for (let s = 0; s < 8; s++) put(v % 3 === 1 ? 'vln' : v % 3 === 2 ? 'flu' : 'harp', at + s * .5 + (v % 2) * .25, near(pcs[(seq[s] + v) % 3], 67 + (v % 4) * 4 - (v > 3 ? 12 : 0)), .42, .34 + .03 * k - v * .02);
    drum(at, 4, .2 + k * .06, k > 5 ? 2 : k > 2 ? 1 : 0);
  });
  t += 40;     // twenty faces, a note each, straight down the scale
  let m = 91; for (let k = 0; k < 20; k++) { put('ding', t + k, 96 - (k % 5) * 2, 1, .5); put('harp', t + k, m, 1.2, .62); put('vln', t + k, m - 12, .8, .42); if (k % 2 === 0) { put('cel', t + k, 38, 1.8, .6); put('tamb', t + k, 0, .3, .5 + k * .02); } put('harp', t + k + .5, m - 12, .5, .4); m = stepUp(m, -1); }
  put('cel', t + 20, 43, 4, .7); for (const n of [55, 59, 62, 67, 71, 74]) { put('harp', t + 20 + (n - 55) * .012, n, 4, .55); put('str', t + 20, n, 3.6, .3); } put('tamb', t + 20, 0, .4, .9);

  t = parts.home.at;
  tune(t, 'A', 'flu', { v: .44 }); bass(t, 'A', 'cel', { v: .42 }); chords(t, 'A', { v: .24, half: true }); pad(t, 'A', .16);
  // years: a music box of a harpsichord that has forgotten all but a few notes
  t = parts.wait.at;
  TUNE.A.slice(0, 26).forEach((n, k) => { if (n.m && (k * 7) % 5 < 2) put('harp', t + 2 + n.t * 1.7, n.m + 12, 3, .5 - k * .006); });
  for (let k = 0; k < 6; k++) put('dro', t + k * 8, k % 2 ? 50 : 43, 9, .3);

  t = parts.dance.at;
  tune(t, 'A', 'flu', { v: .52 }); bass(t, 'A', 'harp', { v: .46 }); chords(t, 'A', { v: .26, half: true });
  t += 32; tune(t, 'B', 'flu', { v: .56 }); tune(t, 'B', 'vln', { v: .3, up: 0 }); bass(t, 'B', 'harp', { v: .48 }); bass(t, 'B', 'cel', { v: .4 }); chords(t, 'B', { v: .28, half: true });
  for (let k = 0; k < 20; k++) put('ding', t + 2 + k * 1.5, 98 - (k % 7), 1, .34);
  t += 32;     // the accompaniment goes on. The tune does not.
  bass(t, 'B', 'harp', { v: .74 }); chords(t, 'B', { v: .44, half: true });
  tune(t, 'B', 'flu', { v: .5, from: 26 });
  t = parts.after.at; for (const [k, n] of [43, 50, 59, 62, 67].entries()) put('harp', t + k * .16, n, 6, .36); put('ding', t + 1.4, 91, 1, .2);
  ev.sort((a, b) => a.t - b.t);
};

// ---- instruments
Music.start = function () {
  if (this.ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  this.build(new AC({ latencyHint: 'interactive' }));
};
Music.build = function (ctx) {
  this.ctx = ctx; const sr = ctx.sampleRate;
  this.out = ctx.createGain(); this.out.gain.value = this.muted ? 0 : 1.2;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3.2; comp.attack.value = .006; comp.release.value = .22;
  this.wall = ctx.createBiquadFilter(); this.wall.type = 'lowpass'; this.wall.frequency.value = 18000; this.wall.Q.value = .4;
  this.bus = ctx.createGain(); this.bus.gain.value = .8;
  this.bus.connect(this.wall); this.wall.connect(comp); comp.connect(this.out); this.out.connect(ctx.destination);
  const len = Math.floor(sr * 2.6), ir = ctx.createBuffer(2, len, sr), R = rng(77);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / sr, a = .75 * Math.exp(-t * 6) + .03; lp += (R() * 2 - 1 - lp) * clamp(a + .12); d[i] = lp * Math.exp(-t * 2.5) * smooth(0, .012, t); } for (let k = 0; k < 14; k++) d[Math.floor(sr * (.011 + R() * .07))] += (R() - .5) * .9; }
  const rev = ctx.createConvolver(); rev.buffer = ir; this.send = ctx.createGain(); this.send.gain.value = .34; this.send.connect(rev); rev.connect(this.bus);
  this.desk = {};       // one seat in the room for each player
  for (const [i, x] of Object.entries({ harp: -.12, flu: .35, vln: -.45, cel: .28, str: .1, dro: 0, tamb: .15, jing: .5, ding: -.2 })) { const p = ctx.createStereoPanner(); p.pan.value = x; p.connect(this.bus); p.connect(this.send); this.desk[i] = p; }
  this.ks = new Map();
  const n = ctx.createBuffer(1, sr, sr), nd = n.getChannelData(0); for (let i = 0; i < sr; i++) nd[i] = R() * 2 - 1; this.noise = n;
  this.wave = (h => ctx.createPeriodicWave(new Float32Array(h.length), new Float32Array(h)));
  this.wFlu = this.wave([0, 1, .16, .10, .025, .012]); this.wStr = this.wave([0, 1, .62, .5, .32, .26, .2, .13, .11, .07, .06, .04, .03]); this.wDro = this.wave([0, .7, 1, .5, .7, .28, .34, .14, .1, .06]);
};
// Plucked string, rendered once per pitch: a delay line with a quill's bite and a second choir an octave up.
function pluckData(m, sr) {
  const len = Math.floor(sr * clamp(3.4 - (m - 36) * .035, 1.1, 3.4)), o = new Float32Array(len), R = rng(m * 91 + 7);
  const choir = (f, amp, at, to) => {
    // loop = delay line + one-zero damping (delay b) + allpass for the fraction of a sample
    const P = sr / f, b = clamp(.32 - f * .00016, .035, .3), N = Math.floor(P - b - .15), fr = P - b - N, C = (1 - fr) / (1 + fr);
    const d = new Float32Array(N), pick = Math.max(2, Math.floor(N * .13)), ex = new Float32Array(N);
    for (let i = 0; i < N; i++) ex[i] = R() * 2 - 1; for (let i = 0; i < N; i++) d[i] = ex[i] - .86 * ex[(i + N - pick) % N];
    const loss = Math.pow(.001, 1 / (f * clamp(5.4 - (m - 36) * .05, 1.6, 5.4))); let p = 0, x1 = 0, a1 = 0, y1 = 0;
    for (let i = at; i < to; i++) { const x = d[p], s = (x * (1 - b) + x1 * b) * loss, y = C * s + a1 - C * y1; x1 = x; a1 = s; y1 = y; o[i] += x * amp; d[p] = y; if (++p === N) p = 0; }
  };
  const f = 440 * Math.pow(2, (m - 69) / 12); choir(f, .30, 0, len); choir(f * 2.0015, .12, Math.floor(sr * .004), len);
  for (let i = 0; i < sr * .012; i++) o[i] += (R() - .5) * .16 * Math.exp(-i / sr * 420);
  let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(o[i])); for (let i = 0; i < len; i++) o[i] *= .5 / pk * (i > len - 2000 ? (len - i) / 2000 : 1);
  return o;
}
const PLUCK_SR = 44100;
Music.strings = new Map();
// String every note of the harpsichord on another thread while the slide is being looked at.
Music.string = function (parts) {
  this.compose(parts); const need = [...new Set(this.ev.filter(e => e.i === 'harp').map(e => e.m))];
  try {
    const src = `const clamp=${clamp};${rng};${pluckData};onmessage=e=>{for(const m of e.data){const d=pluckData(m,${PLUCK_SR});postMessage([m,d],[d.buffer]);}close();}`;
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); w.onmessage = e => this.strings.set(e.data[0], e.data[1]); w.postMessage(need);
  } catch (e) { /* no worker: each string is made the first time it is needed */ }
};
Music.pluck = function (m) {
  if (this.ks.has(m)) return this.ks.get(m);
  const d = this.strings.get(m) || pluckData(m, PLUCK_SR), buf = this.ctx.createBuffer(1, d.length, PLUCK_SR); buf.copyToChannel(d, 0); this.ks.set(m, buf); return buf;
};
Music.play = function (e, t, spb) {
  const c = this.ctx, d = Math.max(.05, e.d * spb), g = c.createGain(), v = e.v, det = 1200 * Math.log2(this.a4 / 440);
  g.connect(this.desk[e.i]);
  const f = 440 * Math.pow(2, (e.m - 69) / 12), end = s => { s.onended = () => g.disconnect(); };
  if (e.i === 'harp') {
    const b = this.pluck(e.m), s = c.createBufferSource(); s.buffer = b; s.detune.value = det; s.connect(g);
    g.gain.setValueAtTime(v * .85, t); g.gain.setValueAtTime(v * .85, t + d); g.gain.setTargetAtTime(0, t + d, .07); s.start(t); s.stop(t + d + .5); end(s); return;
  }
  if (e.i === 'tamb' || e.i === 'jing') {
    const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const fl = c.createBiquadFilter(); fl.type = e.i === 'tamb' ? 'lowpass' : 'highpass'; fl.frequency.value = e.i === 'tamb' ? 900 : 6200; const ng = c.createGain(); n.connect(fl); fl.connect(ng); ng.connect(g); g.gain.value = 1;
    const L = e.i === 'tamb' ? .09 : .07; ng.gain.setValueAtTime(v * (e.i === 'tamb' ? .30 : .16), t); ng.gain.exponentialRampToValueAtTime(.0004, t + L); n.start(t, (e.t * .37) % .8); n.stop(t + L + .02);
    if (e.i === 'tamb') { const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(128, t); o.frequency.exponentialRampToValueAtTime(74, t + .12); og.gain.setValueAtTime(v * .75, t); og.gain.exponentialRampToValueAtTime(.0006, t + .42); o.connect(og); og.connect(g); o.start(t); o.stop(t + .45); end(o); } else end(n);
    return;
  }
  if (e.i === 'ding') { // a triangle, one for each triangle
    let last; for (const [r, a, q] of [[1, .30, 1.6], [2.76, .22, 1.1], [5.4, .12, .7], [8.93, .05, .4]]) { const o = c.createOscillator(), og = c.createGain(); o.frequency.value = f * r * .5; og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(v * a, t + .002); og.gain.exponentialRampToValueAtTime(.0002, t + q); o.connect(og); og.connect(g); o.start(t); o.stop(t + q + .02); last = last || o; } g.gain.value = .55; end(last); return;
  }
  const o = c.createOscillator(); let node = o, k = 1, at = .05, rel = .09; o.frequency.value = f; o.detune.value = det;
  const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.1 + (e.m % 5) * .13; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(e.i === 'flu' ? 9 : e.i === 'dro' ? 3 : 7, t + Math.min(.5, d * .7)); lfo.connect(lg); lg.connect(o.detune); lfo.start(t); lfo.stop(t + d + .6);
  if (e.i === 'flu') {
    o.setPeriodicWave(this.wFlu); k = .30; at = .035; const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(f * 2, 9000); bp.Q.value = 1.6; const ng = c.createGain(); ng.gain.setValueAtTime(.16, t); ng.gain.setTargetAtTime(.035, t + .03, .03); n.connect(bp); bp.connect(ng); ng.connect(g); n.start(t, (e.t * .61) % .9); n.stop(t + d + .4);
  } else {
    o.setPeriodicWave(e.i === 'dro' ? this.wDro : this.wStr); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = e.i === 'cel' ? 1100 : e.i === 'dro' ? 900 : 3400; lp.Q.value = .6; const o2 = c.createOscillator(); o2.setPeriodicWave(e.i === 'dro' ? this.wDro : this.wStr); o2.frequency.value = f; o2.detune.value = det + (e.i === 'dro' ? 4 : 8); lg.connect(o2.detune); o2.connect(lp); o2.start(t); o2.stop(t + d + .6); o.connect(lp); node = lp;
    k = { vln: .13, str: .10, cel: .24, dro: .16 }[e.i]; at = { vln: .045, str: .12, cel: .05, dro: .6 }[e.i]; rel = { vln: .08, str: .16, cel: .1, dro: .5 }[e.i];
  }
  at = Math.min(at, d * .5); node.connect(g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * k, t + at); g.gain.setTargetAtTime(v * k * .8, t + at, .25); g.gain.setTargetAtTime(0, t + d, rel); o.start(t); o.stop(t + d + rel * 6); end(o);
};
Music.mute = function (m) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 1.2, this.ctx.currentTime, .05); };
// Put the band at a beat. Everything still in the air is left to ring.
Music.seek = function (beat) { let i = 0; while (i < this.ev.length && this.ev[i].t < beat - 1e-6) i++; this.next = i; };
