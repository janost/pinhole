import { notes, CUE, BAR } from './score.js';

/* Everything you hear is synthesised here. Sound still travels at its usual speed, so it is always ahead of the picture:
   every effect fires at the moment a thing happens, never at the moment it is seen. */
let ac = null, out, dry, wet, noiseBuf, brown, irBuf;
let muted = false;
export const ready = () => !!ac && ac.state === 'running';

export function start() {
  if (ac) { ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC();
  out = ac.createGain(); out.gain.value = muted ? 0 : .8;
  const lim = ac.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 5; lim.attack.value = .004; lim.release.value = .25;
  out.connect(lim).connect(ac.destination);
  const sr = ac.sampleRate;
  noiseBuf = ac.createBuffer(1, sr * 3, sr); brown = ac.createBuffer(1, sr * 4, sr);
  const w = noiseBuf.getChannelData(0), b = brown.getChannelData(0); let q = 0;
  for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
  for (let i = 0; i < b.length; i++) { q = (q + .02 * (Math.random() * 2 - 1)) / 1.02; b[i] = q * 3.2; }
  for (let i = 0; i < 2000; i++) b[i] = b[i] * i / 2000 + b[b.length - 2000 + i] * (1 - i / 2000);
  // A long glass roof: a few hard early returns, then four seconds of dark tail.
  const ir = ac.createBuffer(2, sr * 4.6, sr);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c); let lp = 0;
    for (let i = 0; i < d.length; i++) { const t = i / sr, a = Math.exp(-t * 6.2 * .26 - t * .9), k = .55 * Math.exp(-t * 1.1) + .05; lp += (Math.random() * 2 - 1 - lp) * k; d[i] = lp * a * Math.min(1, t / .02) * .5; }
    for (const [t, g] of [[.023, .5], [.041, .4], [.067, .34], [.113, .3], [.187, .22]]) d[Math.floor((t + c * .006) * sr)] += g * (c ? -1 : 1);
  }
  irBuf = ir;
  const conv = ac.createConvolver(); conv.buffer = ir;
  dry = ac.createGain(); wet = ac.createGain(); const wetOut = ac.createGain(); wetOut.gain.value = .85;
  dry.connect(out); wet.connect(conv).connect(wetOut).connect(out);
  ambience();
  ROOTS.forEach(section);
}
export function mute(m) { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : .8, ac.currentTime, .05); }
export const suspend = () => ac && ac.suspend();
export const resume = () => ac && ac.resume();

function env(t, a, peak, d) { const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(1e-4, peak * .001), t + a + d); return g; }
function send(node, d = 1, w = .3, pan = 0) {
  if (pan) { const p = ac.createStereoPanner(); p.pan.value = pan; node.connect(p); node = p; }
  const gd = ac.createGain(), gw = ac.createGain(); gd.gain.value = d; gw.gain.value = w;
  node.connect(gd).connect(dry); node.connect(gw).connect(wet);
}
function osc(type, f, t, dur, det = 0) { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.start(t); o.stop(t + dur); return o; }
function filt(type, f, q = .7) { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
function noise(t, dur, buf = noiseBuf) { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.start(t, Math.random() * 2); s.stop(t + dur); return s; }
const hz = m => 440 * 2 ** ((m - 69) / 12);

function ambience() {
  // The hall by itself: air, and far-off people.
  const t = ac.currentTime, a = noise(t, 1e6, brown), g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.045, t + 4);
  a.connect(filt('lowpass', 340)).connect(g).connect(out);
  for (const [f, q, v, r] of [[430, 5, .022, .23], [760, 6, .014, .31], [1250, 7, .006, .41]]) {
    const n = noise(t, 1e6), b = filt('bandpass', f, q), h = ac.createGain(); h.gain.value = v;
    const l = osc('sine', r, t, 1e6), lg = ac.createGain(); lg.gain.value = v * .7; l.connect(lg).connect(h.gain);
    n.connect(b).connect(h).connect(out);
  }
}

/* ---- Instruments ---- */

function vibes(f, t, d, v, pan = 0) {
  const g = ac.createGain(); g.gain.value = 1;
  const trem = osc('sine', 4.6, t, d + 2), tg = ac.createGain(); tg.gain.value = .16; trem.connect(tg).connect(g.gain);
  for (const [r, a, k] of [[1, .27, d + 1.4], [3.98, .058, .5], [9.9, .014, .12]]) { const e = env(t, .003, a * v, k); osc('sine', f * r, t, k + .1).connect(e).connect(g); }
  send(g, .8, .55, pan);
}
function pluck(f, t, v, pan = 0) {
  const o = osc('triangle', f, t, .7), o2 = osc('sawtooth', f, t, .7, 5), lp = filt('lowpass', 2200), e = env(t, .004, .13 * v, .42), h = ac.createGain(); h.gain.value = .35;
  lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(420, t + .35);
  o.connect(lp); o2.connect(h).connect(lp); lp.connect(e); send(e, .7, .35, pan);
}
function bass(f, t, v) {
  const o = osc('triangle', f, t, 2), o2 = osc('sine', f * 2, t, 2), lp = filt('lowpass', 420), e = env(t, .008, .42 * v, 1.25), h = ac.createGain(); h.gain.value = .3;
  o.connect(lp); o2.connect(h).connect(lp); lp.connect(e); send(e, .9, .18);
}
// A section of four players, recorded once at a few pitches and looped. Live oscillators with vibrato cost too much.
const desk = new Map();
function section(root) {
  if (desk.has(root)) return desk.get(root);
  const sr = 24000, n = Math.round(sr * 2.4), x = Math.round(sr * .4), raw = new Float32Array(n + x), f = hz(root);
  // One bowed cycle, then four wobbly readings of it.
  const wave = new Float32Array(2049), top = Math.min(22, Math.floor(9500 / f));
  for (let i = 0; i <= 2048; i++) for (let k = 1; k <= top; k++) wave[i] += Math.sin(2 * Math.PI * i / 2048 * k) / k * .28;
  [-9, -3, 4, 10].forEach((det, v) => {
    const f0 = f * 2 ** (det / 1200), rate = 2 * Math.PI * (4.9 + v * .27) / sr; let ph = v * .27;
    for (let i = 0; i < raw.length; i++) {
      ph += f0 * (1 + .0045 * Math.sin(rate * i + v)) / sr; ph -= Math.floor(ph);
      const q = ph * 2048, k = q | 0; raw[i] += wave[k] + (wave[k + 1] - wave[k]) * (q - k);
    }
  });
  const buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = i < x ? raw[i] * Math.sqrt(i / x) + raw[n + i] * Math.sqrt(1 - i / x) : raw[i];
  desk.set(root, buf); return buf;
}
const ROOTS = [40, 50, 60, 70, 80, 90];
function strings(f, t, d, v, pan = 0, bright = 1500, attack = .16) {
  const m = 69 + 12 * Math.log2(f / 440), root = ROOTS.reduce((a, b) => Math.abs(b - m) < Math.abs(a - m) ? b : a), s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = section(root); s.loop = true; s.playbackRate.value = f / hz(root); s.start(t, Math.random() * 2); s.stop(t + d + .5);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.setValueAtTime(v, t + Math.max(attack, d - .12)); g.gain.linearRampToValueAtTime(0, t + d + .4);
  s.connect(filt('lowpass', bright, .5)).connect(g); send(g, 2.2, 2.0, pan);
}
function brush(t, v) { const e = env(t, .03, .05 * v, .13); noise(t, .25).connect(filt('bandpass', 2600, .8)).connect(e); send(e, .7, .5); }

function playNote(n, t) {
  const f = hz(n.m), pan = ((n.m * 7) % 11 - 5) / 9;
  if (n.kind === 'hint') vibes(f, t, 2.4, n.v, pan);
  if (n.kind === 'bass') { bass(f, t, n.v); brush(t, 1.4 * n.v); if (n.t >= CUE.sun - .1) strings(f * 2, t, BAR, .030, .3, 700, .25); }
  if (n.kind === 'chord') { pluck(f, t, n.v, pan * .8); if (n.first) brush(t, .7 * n.v); }
  if (n.kind === 'tune') {
    vibes(f, t, n.d, .8 * n.v, pan * .3);
    if (n.t >= CUE.brolly + 16 * BAR - .1) strings(f, t, n.d, .024 * (n.t >= CUE.sun ? 1.5 : 1), -.25, n.t >= CUE.sun ? 2600 : 1500);
    if (n.t >= CUE.sun - .1) strings(f / 2, t, n.d, .022, .3, 1500);
    if (n.t >= CUE.sun + 8 * BAR - .1) vibes(f * 2, t, n.d, .28, .5);
  }
}

/* ---- Effects ---- */

export function clunk() {
  if (!ac) return; const t = ac.currentTime + .005;
  for (const [dt, f, v] of [[0, 1900, .5], [.018, 900, .7]]) { const e = env(t + dt, .001, v, .05); noise(t + dt, .1).connect(filt('bandpass', f, 1.2)).connect(e); send(e, 1, .5); }
  const e = env(t + .015, .002, .7, .22), o = osc('sine', 150, t, .4); o.frequency.exponentialRampToValueAtTime(52, t + .2); o.connect(e); send(e, 1, .8);
  // Contactors going over, one after another down the hall.
  for (let i = 0; i < 6; i++) { const q = t + .09 + i * .055, g = env(q, .001, .16 / (1 + i * .5), .05); noise(q, .08).connect(filt('bandpass', 1300 - i * 120, 2)).connect(g); send(g, .2, .9); }
}
function chime(t) { for (const [i, m] of [[0, 79], [1, 76], [2, 72]]) { const e = env(t + i * .34, .006, .16, 1.5); osc('sine', hz(m), t + i * .34, 1.8).connect(e); const h = env(t + i * .34, .004, .03, .5); osc('sine', hz(m) * 3, t + i * .34, .7).connect(h); send(e, .4, .7); send(h, .3, .6); } }

// The announcer. It works through the letters of the text with three formants and some noise, then goes down a horn speaker.
const VOWELS = { a: [760, 1450, 2500], e: [530, 1850, 2550], i: [360, 2200, 2950], o: [520, 920, 2500], u: [390, 1150, 2350], y: [340, 2150, 2900] };
function announce(text, t0) {
  const horn = filt('bandpass', 1300, .55), hp = filt('highpass', 380), sh = ac.createWaveShaper(), g = ac.createGain(); g.gain.value = .50;
  sh.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6)); horn.connect(sh).connect(hp).connect(g); send(g, .28, .55);
  const words = text.toLowerCase().replace(/10/g, 'ten').replace(/20/g, 'twenty').replace(/19\.04/g, 'nineteen oh four').replace(/[^a-z ,.]/g, '').split(' ');
  const total = text.length * .068 + 2, o = osc('sawtooth', 200, t0, total), v = ac.createGain(); v.gain.value = 0;
  const F = [0, 1, 2].map(i => { const b = filt('bandpass', 500, [7, 10, 12][i]), k = ac.createGain(); k.gain.value = [1, .75, .4][i]; v.connect(b); b.connect(k).connect(horn); return b; }); o.connect(v);
  const ns = noise(t0, total), nf = filt('bandpass', 4200, .8), ng = ac.createGain(); ng.gain.value = 0; ns.connect(nf).connect(ng).connect(hp);
  let t = t0; const letters = words.join(' ').length; let at = 0;
  for (const w of words) {
    const stress = 1 + .10 * Math.random();
    for (const seg of w.match(/[aeiouy]+|sh|ch|th|[a-z]|[,.]/g) || []) {
      const p = at / letters, base = 232 * stress * (1.06 - .20 * p) * (1 + .05 * Math.sin(at * .9)); at += seg.length;
      if (/[aeiouy]/.test(seg[0])) {
        const d = .085 + .035 * Math.min(2, seg.length), f = VOWELS[seg[0]], f2 = VOWELS[seg[seg.length - 1]];
        F.forEach((b, i) => { b.frequency.setTargetAtTime(f[i], t, .012); b.frequency.setTargetAtTime(f2[i], t + d * .55, .02); });
        o.frequency.setTargetAtTime(base, t, .03); v.gain.setTargetAtTime(.8, t, .010); v.gain.setTargetAtTime(.28, t + d, .012); t += d;
      } else if (/[mnlrwv]/.test(seg)) { F.forEach((b, i) => b.frequency.setTargetAtTime([300, 1100, 2300][i], t, .012)); v.gain.setTargetAtTime(.35, t, .012); t += .05; }
      else if (/^(s|z|sh|ch|th|f|x|c)$/.test(seg)) { v.gain.setTargetAtTime(0, t, .008); nf.frequency.setValueAtTime(seg === 'sh' || seg === 'ch' ? 2600 : 4400, t); ng.gain.setTargetAtTime(.16, t, .008); ng.gain.setTargetAtTime(0, t + .06, .010); t += .075; }
      else if (/[,.]/.test(seg)) { v.gain.setTargetAtTime(0, t, .02); t += seg === '.' ? .34 : .16; }
      else { v.gain.setTargetAtTime(0, t, .005); nf.frequency.setValueAtTime(/[tk]/.test(seg) ? 3200 : 1500, t + .03); ng.gain.setTargetAtTime(.18, t + .035, .002); ng.gain.setTargetAtTime(0, t + .045, .006); t += .055; }
    }
    v.gain.setTargetAtTime(.05, t, .012); t += .035;
  }
  v.gain.setTargetAtTime(0, t, .02);
}

function trainIn(t) {
  // t is when it stops. It goes past the viewer 2.9 s before that, at full speed, and nobody sees a thing.
  const T0 = t - 11, by = t - 2.9, r = noise(T0, 11.6, brown), lp = filt('lowpass', 160), g = ac.createGain(), pan = ac.createStereoPanner();
  g.gain.setValueAtTime(0, T0); g.gain.linearRampToValueAtTime(.32, by - 2.4); g.gain.linearRampToValueAtTime(1.5, by); g.gain.linearRampToValueAtTime(.7, by + 1.3); g.gain.linearRampToValueAtTime(0, t + .15);
  lp.frequency.setValueAtTime(90, T0); lp.frequency.linearRampToValueAtTime(260, by - 1.5); lp.frequency.linearRampToValueAtTime(760, by); lp.frequency.linearRampToValueAtTime(220, by + 1.6); lp.frequency.linearRampToValueAtTime(110, t);
  pan.pan.setValueAtTime(-.8, by - 1.6); pan.pan.linearRampToValueAtTime(.75, by + 1.4); r.connect(lp).connect(g).connect(pan); send(pan, 1, .4);
  // The wind of it.
  const w = env(by - .5, .5, .30, 1.5), wn = filt('bandpass', 700, .6); wn.frequency.setValueAtTime(400, by - .5); wn.frequency.linearRampToValueAtTime(1500, by + .1); wn.frequency.linearRampToValueAtTime(500, by + 1.4); noise(by - .5, 2.4).connect(wn).connect(w); send(w, 1, .4);
  for (let q = T0; q < t - 2.2; q += .19) {
    const d = Math.abs(q - by), k = 1 / (1 + d * d * .5), e = env(q, .010, .06 + .30 * k, .11);
    noise(q, .3).connect(filt('bandpass', 560 + 420 * k, .8)).connect(e); send(e, .3 + .7 * k, .5, Math.max(-.8, Math.min(.8, (q - by) * .6)));
  }
  // Coaches over the rail joints.
  for (let q = by + .5, i = 0; q < t - .2; q += .26 + .09 * i, i++) for (const o of [0, .075]) { const e = env(q + o, .002, .30, .07); noise(q + o, .1).connect(filt('lowpass', 420)).connect(e); send(e, 1, .3); }
  for (const m of [70, 74, 77]) for (const [q, d] of [[t - 10.2, .5], [t - 9.4, 1.1]]) { const e = ac.createGain(); e.gain.setValueAtTime(0, q); e.gain.linearRampToValueAtTime(.05, q + .06); e.gain.setValueAtTime(.05, q + d); e.gain.linearRampToValueAtTime(0, q + d + .12); osc('triangle', hz(m), q, d + .2).connect(e); send(e, .4, .9, -.5); }
  for (const f of [2350, 2790, 3310]) { const o = osc('sine', f, t - 2.2, 2.3), e = ac.createGain(); o.frequency.linearRampToValueAtTime(f * .93, t); e.gain.setValueAtTime(0, t - 2.2); e.gain.linearRampToValueAtTime(.026, t - 1.2); e.gain.linearRampToValueAtTime(0, t + .02); o.connect(e); send(e, .6, .6, .5); }
  const c = env(t, .003, .7, .3), o = osc('sine', 90, t, .5); o.connect(c); send(c, 1, .7, .4);
  const h = env(t + .35, .08, .22, 3.2); noise(t + .35, 4).connect(filt('highpass', 1800)).connect(h); send(h, .7, .5, .5);
}
function footsteps(t0, dur) {
  const step = 1 / (1.65 * 2); let i = 0;
  for (let t = t0; t < t0 + dur; t += step, i++) {
    const k = (t - t0) / dur, near = 1 / (1 + (1 - k) * (1 - k) * 26), v = .15 + .85 * near;
    const e = env(t, .001, .62 * v, .035); noise(t, .06).connect(filt('bandpass', 2100 + (i % 2) * 260, 2.4)).connect(e); send(e, near + .05, .25 + .3 * (1 - near), .25 * (1 - k));
    const b = env(t, .002, .34 * v, .07), o = osc('sine', 190, t, .12); o.frequency.exponentialRampToValueAtTime(85, t + .06); o.connect(b); send(b, near, .2);
  }
  for (let j = 0; j < 4; j++) { const t = t0 + dur + .25 + j * 1.05, e = ac.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.045 * (1 - j * .2), t + .22); e.gain.linearRampToValueAtTime(0, t + .5); noise(t, .6).connect(filt('bandpass', j % 2 ? 1300 : 1900, 1.3)).connect(e); send(e, 1, .08); }
}
function fwump(t) {
  const o = osc('sine', 130, t, .7), e = env(t, .006, .8, .5); o.frequency.exponentialRampToValueAtTime(38, t + .3); o.connect(e); send(e, 1, .8);
  const n = env(t, .012, .7, .22); noise(t, .4).connect(filt('lowpass', 900)).connect(n); send(n, 1, .9);
  for (let i = 0; i < 70; i++) { const q = t + Math.random() * .07, p = Math.random() * 2 - 1, k = env(q, .004, .10, .05 + Math.random() * .08); noise(q, .2).connect(filt('bandpass', 500 + Math.random() * 1800, 1)).connect(k); send(k, .5, .5, p); }
}
function rustle(t) { for (let i = 0; i < 26; i++) { const q = t + Math.random() * .16, e = env(q, .05, .035, .14); noise(q, .3).connect(filt('bandpass', 1800 + Math.random() * 2600, 1.2)).connect(e); send(e, .6, .4, Math.random() * 2 - 1); } }
export function flash() { if (!ac) return; const t = ac.currentTime, e = env(t, .002, .3, .12); noise(t, .2).connect(filt('highpass', 1500)).connect(e); send(e, .7, .6); }
export function lampOn() { if (!ac) return; const t = ac.currentTime, e = env(t, .001, .22, .03); noise(t, .05).connect(filt('bandpass', 2600, 3)).connect(e); send(e, .8, .2); }

/* ---- Scheduling ---- */

const events = [
  ...notes.map(n => ({ t: n.t, run: t => playNote(n, t) })),
  { t: CUE.hats - .1, run: rustle },
  { t: CUE.train, lead: 11.2, run: trainIn },
  { t: CUE.run, run: t => footsteps(t, 4.7) },
  { t: CUE.brolly - .06, run: fwump },
];
for (const at of [17.5, CUE.train - 11.5, CUE.brolly - 7, CUE.sun - 9, CUE.normal + .8]) events.push({ t: at - 1.25, run: chime });
export function addAnnouncements(lines) { for (const [t, , text] of lines) events.push({ t: t + .1, run: q => announce(text, q) }); events.sort((a, b) => (a.t - (a.lead || 0)) - (b.t - (b.lead || 0))); next = 0; }

let next = 0;
// Call every frame with the story time. Things are booked a quarter of a second ahead.
export function tick(T) {
  if (!ready()) return;
  while (next < events.length && events[next].t - (events[next].lead || 0) < T + .25) {
    const e = events[next++], late = T - (e.t - (e.lead || 0));
    if (late < .35) e.run(ac.currentTime + Math.max(0, e.t - T));
  }
}
export function seek(T) {
  next = 0; while (next < events.length && events[next].t - (events[next].lead || 0) < T - .05) next++;
  if (!ac) return;
  // Cut whatever is still ringing.
  const od = dry, ow = wet, t = ac.currentTime; const nd = ac.createGain(), nw = ac.createGain();
  od.gain.setTargetAtTime(0, t, .06); ow.gain.setTargetAtTime(0, t, .06); nd.connect(out);
  const conv = ac.createConvolver(); conv.buffer = irBuf; const wo = ac.createGain(); wo.gain.value = .85; nw.connect(conv).connect(wo).connect(out);
  dry = nd; wet = nw; setTimeout(() => { od.disconnect(); ow.disconnect(); }, 600);
}

