// Everything heard. No samples. Each knock is played twice: once as you hear it, and once as it sounds from inside.
let ac, out, wet, noise, on = true, fire, wind, purrG, musicG;
export const muted = () => !on;
export function start() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC(); out = ac.createGain(); out.gain.value = on ? .9 : 0; const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 8; out.connect(lim).connect(ac.destination);
  const n = ac.sampleRate * 3; noise = ac.createBuffer(1, n, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  // small wooden room
  const ir = ac.createBuffer(2, ac.sampleRate * 1.8, ac.sampleRate); for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); let lp = 0; for (let i = 0; i < b.length; i++) { const t = i / ac.sampleRate; lp += ((Math.random() * 2 - 1) - lp) * (.5 * Math.exp(-t * 1.6) + .06); b[i] = lp * Math.exp(-t * 3.6); } }
  const cv = ac.createConvolver(); cv.buffer = ir; wet = ac.createGain(); wet.gain.value = .55; wet.connect(cv).connect(out);
  wind = bed(260, .5, .0); fire = bed(900, .4, .010); musicG = ac.createGain(); musicG.gain.value = 0; musicG.connect(out); musicG.connect(wet);
  const pn = src(), pf = filt('lowpass', 210, .8), pm = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain(); purrG = ac.createGain(); purrG.gain.value = 0; pm.gain.value = .5; lfo.type = 'sawtooth'; lfo.frequency.value = 24.5; lg.gain.value = .5; lfo.connect(lg).connect(pm.gain); pn.connect(pf).connect(pm).connect(purrG).connect(out); lfo.start();
  crackle();
}
const src = () => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.start(0, Math.random() * 2); return s; };
const filt = (t, f, q) => { const b = ac.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; return b; };
const bed = (f, q, g) => { const s = src(), b = filt('bandpass', f, q), a = ac.createGain(); a.gain.value = g; s.connect(b).connect(a).connect(out); return { g: a.gain, f: b.frequency }; };
export function toggle() { on = !on; if (ac) { ac.resume(); out.gain.setTargetAtTime(on ? .9 : 0, ac.currentTime, .06); } return on; }
export function sleep(h) { if (ac) h ? ac.suspend() : ac.resume(); }
const to = (p, v, k = .2) => p.setTargetAtTime(v, ac.currentTime, k);
function ping(f, g, dec, t = 0, dest = out, type = 'sine') { const o = ac.createOscillator(), a = ac.createGain(), T = ac.currentTime + t; o.type = type; o.frequency.value = f; a.gain.setValueAtTime(0, T); a.gain.linearRampToValueAtTime(g, T + .0015); a.gain.exponentialRampToValueAtTime(1e-5, T + dec); o.connect(a); a.connect(dest); if (dest === out) a.connect(wet); o.start(T); o.stop(T + dec + .02); }
function puff(f, q, g, dec, t = 0, type = 'bandpass', to_ = f) { const s = ac.createBufferSource(), b = filt(type, f, q), a = ac.createGain(), T = ac.currentTime + t; s.buffer = noise; b.frequency.setValueAtTime(f, T); b.frequency.exponentialRampToValueAtTime(to_, T + dec); a.gain.setValueAtTime(g, T); a.gain.exponentialRampToValueAtTime(1e-5, T + dec); s.connect(b).connect(a); a.connect(out); a.connect(wet); s.start(T, Math.random() * 2, dec + .05); }
function crackle() { if (on && ac.state === 'running') { const n = Math.random() < .3 ? 3 : 1; for (let i = 0; i < n; i++) puff(1400 + Math.random() * 3600, 3, .012 + .03 * Math.random() ** 3, .012 + .03 * Math.random(), Math.random() * .2); } setTimeout(crackle, 80 + Math.random() * 520); }

// A paw on the glass, and the same paw on the sky.
export function knock(v = 1) { if (!ac) return; for (const [r, g, d] of [[1, .09, .5], [2.31, .05, .32], [3.92, .028, .2], [5.6, .012, .12]]) ping(1130 * r, g * v, d); puff(500, 1, .10 * v, .05); boom(v); }
export function boom(v = 1) { if (!ac) return; for (const [f, g, d] of [[41, .44, 2.6], [63, .26, 1.9], [97, .16, 1.3], [149, .06, .9]]) ping(f * (1 + .01 * Math.random()), g * v, d, .012); puff(190, .6, .34 * v, 1.3, .0, 'lowpass', 40); for (let i = 0; i < 6; i++) ping(2400 + 2600 * Math.random(), .006 * v, .10, .04 + Math.random() * .5); }
export function scrape(v) { if (!ac) return; puff(700 + 500 * Math.random(), 5, .045 * v, .10); puff(120, 1.2, .16 * v, .22); }
export function tink() { if (!ac) return; for (const f of [2210, 3640, 5230]) ping(f, .035, .28); boom(.5); }
export function click() { if (!ac) return; puff(2600, 2, .16, .018); puff(1500, 2, .14, .022, .055); boom(.28); }
export function wood(v = 1, t = 0) { if (!ac) return; for (const [f, g] of [[210, .2], [395, .12], [640, .06]]) ping(f * (1 + .05 * Math.random()), g * v, .12, t); puff(900, 1, .08 * v, .03, t); }
export function clatter() { if (!ac) return; for (let i = 0; i < 9; i++) { const t = .02 + Math.random() * .35; i % 3 ? ping(900 + 3200 * Math.random(), .035, .16, t) : wood(.35, t); } }
export function rub() { if (!ac) return; puff(1700, 1.5, .02, .09); }

// The musical box in the base. Each world has its own, an octave and twice the speed apart, and you hear the ones near your size.
// Going down a world slides them all down an octave while the next one fades in at the top, so a fall never stops falling.
const TUNE = [76, 0, 79, 81, 79, 0, 76, 0, 74, 0, 76, 79, 76, 0, 0, 0, 72, 74, 76, 79, 81, 0, 84, 0, 79, 0, 76, 0, 74, 0, 0, 0], BASS = { 0: 48, 8: 55, 16: 53, 24: 55 };
let beat = 0, fired = {};
// The carol singers have the same tune. They are only just in earshot.
function sing(f, g, len) { const T = ac.currentTime, a = ac.createGain(), v = ac.createOscillator(), vg = ac.createGain(); v.frequency.value = 5.1; vg.gain.value = f * .008; v.connect(vg); a.gain.setValueAtTime(0, T); a.gain.linearRampToValueAtTime(g, T + .09); a.gain.setTargetAtTime(0, T + len, .12);
  const f1 = filt('bandpass', 640, 3), f2 = filt('bandpass', 1080, 5), f3 = filt('bandpass', 2750, 7); for (const b of [f1, f2, f3]) b.connect(a); for (const d of [-7, 0, 6]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; vg.connect(o.frequency); for (const b of [f1, f2, f3]) o.connect(b); o.start(T); o.stop(T + len + .7); } v.start(T); v.stop(T + len + .7); a.connect(out); a.connect(wet); }
export function music(dt, u, level, speed, choir = 0) {
  if (!ac || ac.state !== 'running') return; to(musicG.gain, level, .4); if (level < .002) return;
  beat += dt * 3.1 * speed * Math.pow(2, -u);
  for (let k = -1; k <= 2; k++) {
    const b = Math.floor(beat * Math.pow(2, k)); if (fired[k] === b) continue; fired[k] = b; const w = Math.exp(-Math.pow((k - u) / .80, 2)); if (w < .03) continue;
    const i = ((b % 32) + 32) % 32, n = TUNE[i], sh = Math.pow(2, k - u); if (n) { const f = 440 * Math.pow(2, (n - 69) / 12) * sh; ping(f, .16 * w, 1.5 / Math.sqrt(sh), 0, musicG); ping(f * 3.01, .034 * w, .5, 0, musicG); ping(f * 5.9, .008 * w, .14, 0, musicG); if (k === 1 && choir > .05 && b % 2 === 0) { let g = f; while (g > 560) g /= 2; sing(g, .055 * choir, .45); sing(g * (i % 8 < 4 ? .75 : 2 / 3), .035 * choir, .45); } }
    if (BASS[i]) { const f = 440 * Math.pow(2, (BASS[i] - 69) / 12) * sh; ping(f, .11 * w, 2.4, 0, musicG); ping(f * 2, .04 * w, 1.6, 0, musicG); }
  }
}
export function wrap(dir) { beat = dir > 0 ? beat * 2 % 32 : beat / 2; const f = {}; for (let k = -1; k <= 2; k++) f[k] = fired[k + dir]; fired = f; }
export function mood({ outdoors, purr, weightless, shake }) { if (!ac) return; to(wind.g, .012 + .05 * outdoors * (1 - weightless * .8) + .08 * shake, .3); to(wind.f, 240 + 260 * shake + 90 * outdoors, .4); to(fire.g, .010 * (1 - outdoors) * (1 - weightless), .3); to(purrG.gain, purr * .16, .5); }
