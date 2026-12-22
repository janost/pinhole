'use strict';
/* The band. Bass and brushes keep time; everything else comes from the glass:
   each dancer sings while it is floating up and slides off the note when it sinks,
   and every bubble that bursts at the surface is a vibraphone note in the current chord. */
const BPM = 66, BEAT = 60 / BPM, STEP = BEAT / 3; // twelve steps to the bar

const CH = { // root, then chord tones above it in the order the voices want them
  Eb9: [39, [0, 4, 7, 11, 14]], Cm9: [36, [0, 3, 7, 10, 14]], Fm9: [41, [0, 3, 7, 10, 14]], Bb13: [34, [0, 4, 10, 14, 21]], Gm7: [43, [0, 3, 7, 10, 17]], C7b9: [36, [0, 4, 10, 13, 7]],
  Abm6: [44, [0, 3, 7, 9, 14]], Eb69: [39, [0, 4, 7, 9, 14]], Bb7: [34, [0, 4, 8, 10, 13]], Ab9: [44, [0, 4, 7, 11, 14]], EbB: [34, [5, 9, 12, 16, 19]], C9: [36, [0, 4, 7, 10, 14]], F13: [41, [0, 4, 10, 14, 21]], Bbs: [34, [0, 5, 10, 14, 19]],
};
const A1 = [['Eb9'], ['Cm9'], ['Fm9'], ['Bb13'], ['Gm7', 'C7b9'], ['Fm9'], ['Abm6', 'Bb13'], ['Eb69', 'Bb7']], A3 = [...A1.slice(0, 7), ['Eb69']], B1 = [['Ab9'], ['Abm6'], ['EbB'], ['C9'], ['F13'], ['F13'], ['Fm9'], ['Bbs', 'Bb7']];
const FORM = [...A1, ...A1.slice(0, 7), ['Eb69'], ...B1, ...A3];
const TUNE = [ // bar, beat, length, note: nobody sings this until the new one gets to the top
  [0, 0, 2.6, 79], [0, 2.67, .33, 77], [0, 3, 1, 75], [1, 0, 2.9, 74], [1, 3, 1, 70], [2, 0, 1.6, 72], [2, 1.67, .33, 75], [2, 2, 2, 79], [3, 0, 1, 80], [3, 1, 1, 79], [3, 2, .67, 77], [3, 2.67, .33, 74], [3, 3, 1, 72],
  [4, 0, 2, 74], [4, 2, 1.6, 73], [4, 3.67, .33, 75], [5, 0, 2.6, 72], [5, 2.67, .33, 68], [5, 3, 1, 70], [6, 0, 2, 71], [6, 2, 1.6, 79], [6, 3.67, .33, 77], [7, 0, 3.6, 75]];
const mtof = m => 440 * 2 ** ((m - 69) / 12);

class Band {
  constructor(ctx) {
    this.c = ctx; const c = ctx, G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }; this.G = G;
    const F = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; }; this.F = F;
    this.out = G(0, c.destination); const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 5; lim.attack.value = .006; lim.release.value = .22; const clip = c.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2; cv[i] = Math.tanh(x * 1.05) / 1.05; } clip.curve = cv; lim.connect(G(.5, clip)); clip.connect(this.out);
    // from the street the band sounds like a small radio; in the glass it is a ballroom
    this.near = G(0, lim); this.far = G(.62, lim); const hp = F('highpass', 330, .6), lp = F('lowpass', 2300, .8, this.far); hp.connect(lp); const mono = G(1, hp); mono.channelCount = 1; mono.channelCountMode = 'explicit';
    this.mix = G(1); this.mix.connect(this.near); this.mix.connect(mono);
    const n = c.sampleRate, ir = c.createBuffer(2, n * 2.9, n); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let y = 0; for (let i = 0; i < d.length; i++) { const t = i / n, k = Math.min(1, .16 + t * .30); y += ((Math.random() * 2 - 1) - y) * (1 - k * .82); d[i] = t < .018 ? 0 : y * Math.exp(-t * 2.35) * (1 + .6 * Math.exp(-t * 30)); } }
    const rv = c.createConvolver(); rv.buffer = ir; rv.connect(G(.55, this.mix)); this.rv = G(1, F('highpass', 180, .5, rv));
    const chp = F('highpass', 135, .5); chp.connect(this.mix); chp.connect(G(.62, this.rv)); this.choir = G(1.2, chp); this.vibes = G(.44, this.mix); this.vibes.connect(G(.75, this.rv)); this.rhythm = G(.52, this.mix); this.rhythm.connect(G(.10, this.rv)); this.pad = G(0, this.mix); this.pad.connect(G(.9, this.rv)); this.fx = G(.8, lim); this.fx.connect(G(.35, this.rv));
    const nb = this.noise = c.createBuffer(1, n * 4, n), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const cr = c.createBuffer(2, n * 7, n); for (let ch = 0; ch < 2; ch++) { const d = cr.getChannelData(ch); let lo = 0; for (let i = 0; i < d.length; i++) { lo += ((Math.random() * 2 - 1) - lo) * .05; d[i] = lo * .012 + (Math.random() * 2 - 1) * .0012; } for (let k = 0; k < 95; k++) { const at = Math.random() * (d.length - 400) | 0, a = .02 + .16 * Math.random() ** 5, w = 8 + Math.random() * 40; for (let i = 0; i < 300; i++) d[at + i] += a * Math.exp(-i / w) * Math.sin(i * (.5 + Math.random() * .1)); } }
    this.crackle = c.createBufferSource(); this.crackle.buffer = cr; this.crackle.loop = true; this.crackle.connect(this.cg = G(0, lim)); this.crackle.start();
    const sw = c.createBufferSource(); sw.buffer = nb; sw.loop = true; this.swf = F('bandpass', 420, 1.4, this.swg = G(0, lim)); sw.connect(this.swf); sw.start();
    this.singers = []; this.key = 0; this.step = 0; this.bar = 0; this.t0 = 0; this.pops = []; this.lead = null; this.leadOn = false; this.lift = 0; this.chord = null; this.muted = false;
  }
  start(delay = 2.4) { const t = this.c.currentTime; this.out.gain.setTargetAtTime(this.muted ? 0 : .95, t, .02); this.t0 = t + delay; this.step = 0; this.playing = true; this.click(t + .15); this.click(t + .42); this.click(t + .9); this.cg.gain.setTargetAtTime(.55, t + 1, .25); }
  mute(m) { this.muted = m; this.out.gain.setTargetAtTime(m ? 0 : .95, this.c.currentTime, .05); }

  /* --- instruments --- */
  env(t, a, d, v, to) { const g = this.c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(0, t + a, d); g.connect(to); return g; }
  osc(type, f, t, end, to) { const o = this.c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(t); o.stop(end); return o; }
  hiss(t, len, to) { const s = this.c.createBufferSource(); s.buffer = this.noise; s.connect(to); s.start(t, Math.random() * 3, len); return s; }
  pan(p, to) { const n = this.c.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, p)); n.connect(to); return n; }
  click(t) { const f = this.F('bandpass', 2600, 1.2, this.fx), e = this.env(t, .001, .008, .5, f); this.hiss(t, .06, e); const g = this.env(t, .001, .02, .25, this.fx); this.osc('sine', 180, t, t + .12, g); }
  bass(m, t, v = 1, len = 1.6) { const f = mtof(m), lp = this.F('lowpass', 900, .7, this.rhythm); lp.frequency.setValueAtTime(1100, t); lp.frequency.setTargetAtTime(260, t, .10); const g = this.env(t, .006, len * .33, .42 * v, lp); const o = this.osc('triangle', f, t, t + len * 2.2, g); o.frequency.setValueAtTime(f * 1.018, t); o.frequency.setTargetAtTime(f, t, .03); this.osc('sine', f, t, t + len * 2.2, g); const h = this.env(t, .002, .05, .10 * v, lp); this.osc('sawtooth', f * 2.003, t, t + .4, h); this.hiss(t, .04, this.env(t, .001, .008, .10 * v, this.F('bandpass', 1400, .8, this.rhythm))); }
  brush(t, v, tap) { const f = this.F('bandpass', tap ? 2900 : 5200, tap ? .7 : .5, this.pan(tap ? .12 : -.2, this.rhythm)); if (tap) { const e = this.env(t, .002, .055, .20 * v, f); this.hiss(t, .4, e); } else { const e = this.c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.050 * v, t + BEAT * .45); e.gain.linearRampToValueAtTime(0, t + BEAT * .95); e.connect(f); f.frequency.setValueAtTime(3800, t); f.frequency.linearRampToValueAtTime(6400, t + BEAT * .5); f.frequency.linearRampToValueAtTime(4200, t + BEAT); this.hiss(t, BEAT, e); } }
  vibe(m, t, v, p) { const f = mtof(m), g = this.env(t, .002, .62, .15 * v, this.pan(p, this.vibes)); this.osc('sine', f, t, t + 3.2, g); this.osc('sine', f * 1.0021, t, t + 3.2, g); const h = this.env(t, .001, .13, .055 * v, this.vibes); this.osc('sine', f * 3.98, t, t + .8, h); const k = this.env(t, .001, .018, .03 * v, this.vibes); this.osc('sine', f * 9.7, t, t + .12, k); }
  piano(m, t, v, p) { const f = mtof(m), lp = this.F('lowpass', 1500 + v * 1500, .3, this.pan(p, this.rhythm)), g = this.env(t, .004, .34, .085 * v, lp); this.osc('triangle', f, t, t + 1.6, g); this.osc('sine', f * 2.002, t, t + 1.6, g); const h = this.env(t, .001, .07, .05 * v, lp); this.osc('sine', f * 4.01, t, t + .5, h); }
  strings(ms, t, len) { for (const [i, m] of ms.entries()) { const lp = this.F('lowpass', 2100, .4, this.pan((i % 2 ? 1 : -1) * .55, this.pad)), e = this.c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.030, t + .55); e.gain.setValueAtTime(.030, t + len - .25); e.gain.linearRampToValueAtTime(0, t + len + .45); e.connect(lp); for (const d of [-7, 0, 8]) { const o = this.osc('sawtooth', mtof(m), t, t + len + .5, e); o.detune.value = d + Math.random() * 3; const l = this.c.createOscillator(), lg = this.G(5, o.detune); l.frequency.value = 5 + Math.random() * .6; l.connect(lg); l.start(t); l.stop(t + len + .5); } } }

  /* --- a singer: two reedy oscillators through moving vowel formants --- */
  singer(i, lead) {
    const c = this.c, s = { i, note: 0, g: this.G(0), detune: 0, lead }; s.pan = this.pan(0, this.choir); s.g.connect(s.pan); const tilt = this.F('lowpass', lead ? 1700 : 1300, .2), src = this.G(1, tilt); s.src = [c.createOscillator(), c.createOscillator()]; s.src.forEach((o, k) => { o.type = 'sawtooth'; o.detune.value = k ? 6 : -5; o.connect(src); o.start(); });
    const br = c.createBufferSource(); br.buffer = this.noise; br.loop = true; br.connect(this.G(.05, src)); br.start(0, Math.random() * 3);
    const lfo = c.createOscillator(); lfo.frequency.value = 4.9 + Math.random() * .7; s.vib = this.G(lead ? 20 : 13); lfo.connect(s.vib); s.src.forEach(o => s.vib.connect(o.detune)); lfo.start(); s.off = c.createConstantSource(); s.off.offset.value = 0; s.src.forEach(o => s.off.connect(o.detune)); s.off.start();
    s.f = [[340, 5, 1.0], [820, 7, .55], [2500, 9, .14]].map(([f, q, v]) => { const g = this.G(v, s.g), b = this.F('bandpass', f, q, g); tilt.connect(b); return { b, g }; }); tilt.connect(this.F('lowpass', 420, .3, this.G(.22, s.g))); return s;
  }
  vowel(s, a, t) { const m = (x, y) => x + (y - x) * a; const T = .12; s.f[0].b.frequency.setTargetAtTime(m(340, 740), t, T); s.f[1].b.frequency.setTargetAtTime(m(820, 1190), t, T); s.f[2].b.frequency.setTargetAtTime(m(2450, 2800), t, T); s.f[1].g.gain.setTargetAtTime(m(.45, .75), t, T); s.f[2].g.gain.setTargetAtTime(m(.10, .26), t, T); }

  tones(lo, hi) { const [r, iv] = this.chord, pcs = iv.map(x => (r + x + this.key) % 12), o = []; for (let m = lo; m <= hi; m++) if (pcs.includes(m % 12)) o.push(m); return o; }
  voice(t) { // hand out the chord, nearest note first, no two alike
    const used = new Set(), T = this.tones(53, 77); for (const s of this.singers) { if (!s || s.lead) continue; const want = s.note || 56 + s.i * 3.1; let b = null, bd = 99; for (const m of T) { const d = Math.abs(m - want) + (used.has(m) ? 20 : 0) + Math.abs(m - (56 + (s.i % 7) * 3)) * .25; if (d < bd) { bd = d; b = m; } } used.add(b); if (b !== s.note) { s.note = b; for (const o of s.src) o.frequency.setTargetAtTime(mtof(b), t, .055); } } }

  /* --- the clock --- */
  tick(show) {
    const c = this.c, now = c.currentTime; if (!this.playing) return;
    while (this.t0 + this.step * STEP < now + .22) { this.beat(this.step, this.t0 + this.step * STEP); this.step++; }
    // singers follow their dancers
    const S = show.sim.raisins, cam = show.cam, m = cam.m;
    S.forEach((r, i) => { let s = this.singers[i]; if (!s) { if (!this.chord) return; s = this.singers[i] = this.singer(i, false); this.voice(now); }
      const x = (r.p[0] - cam.p[0]) * m[0] + (r.p[1] - cam.p[1]) * m[1] + (r.p[2] - cam.p[2]) * m[2], z = Math.hypot(r.p[0] - cam.p[0], r.p[1] - cam.p[1], r.p[2] - cam.p[2]); s.pan.pan.setTargetAtTime(Math.max(-.85, Math.min(.85, cam.inside ? x / (z + .25) : x * .5)), now, .1);
      if (s.lead) return; const v = r.sing * (r.fresh ? .5 : 1) * (.62 + .38 * r.p[1] / 3) * (cam.inside ? .7 + .5 / (1 + z * 1.6) : .9); s.g.gain.setTargetAtTime(v * .30 / (1 + .06 * S.length), now, .16); this.vowel(s, r.mode === 'top' ? .9 : Math.max(0, r.p[1] / 3 - .45), now); });
    const st = show.sim.stir; this.swg.gain.setTargetAtTime(Math.max(0, st - .16) * .16, now, .15); this.swf.frequency.setTargetAtTime(260 + st * 520, now, .15);
    this.near.gain.setTargetAtTime(cam.inside ? 1 : .16, now, cam.inside ? .5 : .35); this.far.gain.setTargetAtTime(cam.inside ? 0 : .62, now, .35);
    this.lift += (((show.sim.boost > .02 || this.leadOn) ? 1 : 0) - this.lift) * .01; this.pad.gain.setTargetAtTime(this.lift * 1.7, now, .3);
  }
  beat(n, t) {
    const intro = 4, bar = Math.floor(n / 12) - intro, k = n % 12, b = Math.floor(k / 3);
    if (k === 0 && this.pendingKey) { this.key += 1; this.pendingKey = false; this.leadOn = true; this.formAt = bar; this.leadEnd = bar + 32; }
    if (this.leadOn && bar >= this.leadEnd) { this.formAt = bar; this.leadEnd = bar + 32; }
    const fb = bar < 0 ? null : FORM[((bar - (this.formAt || 0)) % 32 + 32) % 32], pos = bar < 0 ? -1 : ((bar - (this.formAt || 0)) % 32 + 32) % 32;
    const ch = bar < 0 ? [CH.Eb69, CH.Cm9, CH.Fm9, CH.Bb13][bar + intro] : CH[fb[fb.length > 1 && k >= 6 ? 1 : 0]];
    if (ch !== this.chord) { this.chord = ch; this.voice(t); if (this.lift > .15 && k % 6 === 0) { const T = this.tones(62, 84); this.strings([T[1], T[3], T[5], T[T.length - 2]].filter(Boolean), t, (fb && fb.length > 1 ? 2 : 4) * BEAT); } }
    const root = ch[0] + this.key, H = () => 1 + (Math.random() - .5) * .16, j = t + (Math.random() - .5) * .008;
    // bass in two, walking a little in the bridge
    if (k === 0) this.bass(root, j, 1.05); if (k === 6) this.bass(fb && fb.length > 1 ? root : root + (root > 40 ? -5 : 7), j, .85); if (k === 11 && (bar % 2 === 1 || pos >= 16 && pos < 24)) this.bass(root + (Math.random() < .5 ? 7 : 12) - (root > 41 ? 12 : 0), j, .5, .5); if (pos >= 16 && pos < 24 && (k === 3 || k === 9)) this.bass(root + ch[1][k === 3 ? 1 : 2] - (root > 41 ? 12 : 0), j, .7, .9);
    if (k % 3 === 0) { this.brush(t, H()); if (b % 2) this.brush(j, 1.0 * H(), true); } if (k % 3 === 2 && (b % 2 || Math.random() < .3)) this.brush(j, .38 * H(), true);
    // quiet piano; full triplets once the tune has arrived
    const P = this.tones(58, 74).slice(0, 5); if (this.leadOn || this.lift > .4) P.slice(0, 4).forEach((m, i) => this.piano(m, j + i * .004, (k % 3 === 0 ? .62 : .40) * H(), -.35 + i * .1)); else if (k === 0 || k === 5 && bar % 2 === 0) P.slice(0, 4).forEach((m, i) => this.piano(m, j + i * .022, .55 * H(), -.35 + i * .1));
    // bubbles: at most two bursts land on each half-step, the biggest ones first
    for (const h of [0, 1]) { const q = this.pops.splice(0, 40).sort((a, b) => b.r - a.r).slice(0, h ? 1 : (this.lift > .3 ? 3 : 2)); const T = this.tones(74, 98); for (const [i, p] of q.entries()) { const u = 1 - Math.min(1, Math.max(0, (p.r - .008) / .030)); let m = T[Math.min(T.length - 1, Math.max(0, Math.round(u * (T.length - 1) * .8 + Math.random() * 1.6)))]; if (m === this.lastV) m = T[(T.indexOf(m) + 1) % T.length]; this.lastV = m; this.vibe(m, t + h * STEP * .5 + i * .012, (.35 + 16 * p.r) * H(), Math.max(-.8, Math.min(.8, p.x * 1.1))); } if (!h && q.length < 2) break; }
    // the tune
    if (this.leadOn && this.lead && (pos < 16 || pos >= 24) && k === 0) for (const [tb, at, len, note] of TUNE) if (tb === pos % 8) this.sing(note + this.key, t + at * BEAT, len * BEAT);
    if (this.leadOn && pos === 16 && k === 0) this.sing(80 + this.key, t, BEAT * 7.4); if (this.leadOn && pos === 20 && k === 0) this.sing(82 + this.key, t, BEAT * 11);
  }
  sing(m, t, len) { const s = this.lead, g = s.g.gain, f = mtof(m); for (const o of s.src) { o.frequency.cancelScheduledValues(t); o.frequency.setTargetAtTime(f, t - .02, len > .5 ? .05 : .03); } g.setTargetAtTime(.56, t, .07); if (len > 1.2) g.setTargetAtTime(.44, t + len * .5, .3); g.setTargetAtTime(.10, t + len - .06, .06); this.vowel(s, .55, t); this.vowel(s, .95, t + len * .35); s.vib.gain.setTargetAtTime(6, t, .02); s.vib.gain.setTargetAtTime(26, t + .35, .35); }

  /* --- things that happen --- */
  hear(e, show) {
    if (!this.playing) return; const t = this.c.currentTime + .01, r = e.r && e.r.p ? e.r : null, px = Math.max(-.7, Math.min(.7, e.x ?? (r ? r.p[0] : 0)));
    if (e.type === 'pop') { if (this.pops.length < 60) this.pops.push(e); return; }
    const s = r && this.singers[r.id];
    if (e.type === 'rise' && s && !s.lead) { s.off.offset.cancelScheduledValues(t); s.off.offset.setTargetAtTime(0, t, .08); }
    if (e.type === 'fall' && e.was === 'top' && s && !s.lead) { s.off.offset.setTargetAtTime(-620, t, .75); } // the swoon
    if (e.type === 'splash') { const p = this.pan(px, this.fx), g = this.env(t, .004, .07, .5, p), o = this.osc('sine', 260, t, t + .5, g); o.frequency.exponentialRampToValueAtTime(820, t + .13); this.hiss(t, .5, this.env(t, .003, .09, .22, this.F('bandpass', 1500, .7, p))); this.vibe(this.chord ? this.tones(74, 86)[r.id % 4] : 79, t + .12, .7, px); }
    if (e.type === 'land') { const g = this.env(t, .004, .07, .28, this.fx); this.osc('sine', 88, t, t + .4, g); }
    if (e.type === 'fizz') { const f = this.F('highpass', 3600, .4, this.fx), g = this.env(t, .02, .32, .10, f); this.hiss(t, 1.6, g); for (let i = 0; i < 9; i++) { const at = t + Math.random() * .5, b = this.env(at, .002, .02, .10, this.fx), o = this.osc('sine', 700 + Math.random() * 1700, at, at + .12, b); o.frequency.exponentialRampToValueAtTime(2600 + Math.random() * 1200, at + .06); } }
    if (e.type === 'tickle' && this.chord) this.tones(76, 98).slice(0, 7).forEach((m, i) => this.vibe(m, t + i * .055, .5, px));
    if (e.type === 'cross') { const g = this.env(t, .02, .22, .5, this.fx), o = this.osc('sine', e.inside ? 420 : 130, t, t + 1.2, g); o.frequency.exponentialRampToValueAtTime(e.inside ? 95 : 460, t + .35); this.hiss(t, 1, this.env(t, .05, .2, .10, this.F('lowpass', 900, .5, this.fx))); }
    if (e.type === 'debut') { const old = this.lead; if (old) { old.lead = false; old.g.gain.cancelScheduledValues(t); } this.lead = s || (this.singers[r.id] = this.singer(r.id, true)); this.lead.lead = true; this.lead.off.offset.setTargetAtTime(0, t, .05); this.lead.g.gain.cancelScheduledValues(t); this.pendingKey = true; const T = this.chord ? this.tones(70, 98) : []; T.forEach((m, i) => this.vibe(m, t + i * .07, .8, -.6 + i / T.length * 1.2)); this.lift = Math.max(this.lift, .5); }
  }
}
