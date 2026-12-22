// Iron, steam and one very large nose. Everything is synthesised; nothing starts before a gesture.
(() => {
const SCALE = [0, 2, 3, 7, 8];
BY.Sound = class {
  constructor() { this.on = false; this.muted = false; this.pipes = {}; }
  start() {
    if (this.on) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = this.ac = new AC();
    this.on = true;
    const out = this.out = ac.createGain(), comp = ac.createDynamicsCompressor();
    out.gain.value = this.muted ? 0 : 1.35;
    comp.threshold.value = -16; comp.ratio.value = 5;
    out.connect(comp).connect(ac.destination);
    // a big stone square to stand in
    const len = ac.sampleRate * 3.4, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const f = i / len; lp += ((Math.random() * 2 - 1) - lp) * (.65 - .5 * f); d[i] = lp * Math.pow(1 - f, 3.2) * (i < 900 ? i / 900 : 1); } }
    const rev = ac.createConvolver(); rev.buffer = ir;
    const wet = ac.createGain(); wet.gain.value = .55;
    this.send = ac.createGain(); this.send.connect(rev); rev.connect(wet).connect(out);
    const n = this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), nd = n.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    // night air
    const w = this.loop(), wf = ac.createBiquadFilter(), wg = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    wf.type = 'bandpass'; wf.frequency.value = 260; wf.Q.value = .7; wg.gain.value = .028; lfo.frequency.value = .07; lg.gain.value = .010;
    lfo.connect(lg).connect(wg.gain); lfo.start(); w.connect(wf).connect(wg).connect(out);
    for (const [f, g] of [[73.4, .020], [110.2, .011], [146.6, .006]]) { const o = ac.createOscillator(), a = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; a.gain.setValueAtTime(0, ac.currentTime); a.gain.linearRampToValueAtTime(g, ac.currentTime + 5); o.connect(a).connect(this.send); o.start(); }
  }
  mute(m) { this.muted = m; if (this.on) this.out.gain.setTargetAtTime(m ? 0 : 1.35, this.ac.currentTime, .05); }
  loop() { const s = this.ac.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(0, Math.random()); return s; }
  hz(i) { return 146.83 * Math.pow(2, (SCALE[i % 5] + 12 * Math.floor(i / 5)) / 12); }
  pan(x) { const p = this.ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, x)); p.connect(this.out); p.connect(this.send); return p; }

  // a stick on an iron bar: the partials of a free bar, not of a string
  strike(i, x, vel = 1) {
    if (!this.on) return;
    const ac = this.ac, t = ac.currentTime, f = this.hz(i), dst = this.pan(x);
    [[1, .26, 1.9], [2.756, .17, 1.1], [5.404, .10, .55], [8.933, .05, .28], [13.34, .025, .15]].forEach(([r, g, d], k) => {
      const hz = f * r * (1 + (Math.random() - .5) * .004);
      if (hz > 15000) return;
      const o = ac.createOscillator(), a = ac.createGain();
      o.frequency.value = hz;
      a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g * vel, t + .002); a.gain.exponentialRampToValueAtTime(.0001, t + d * (1.5 - i * .04));
      o.connect(a).connect(dst); o.start(t); o.stop(t + d * 1.6);
    });
    this.burst(t, .02, 3200, 1.2, .20 * vel, dst);
  }
  burst(t, d, f, q, g, dst, type = 'bandpass') {
    const ac = this.ac, s = ac.createBufferSource(), b = ac.createBiquadFilter(), a = ac.createGain();
    s.buffer = this.noise; b.type = type; b.frequency.value = f; b.Q.value = q;
    a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0001, t + d);
    s.connect(b).connect(a).connect(dst); s.start(t, Math.random()); s.stop(t + d + .05);
  }
  // the tower is a calliope: a breathy pipe speaks for as long as the smell leaves the horn
  pipe(i, on, x) {
    if (!this.on) return;
    const ac = this.ac, t = ac.currentTime, P = this.pipes;
    if (on && !P[i]) {
      const f = this.hz(i) * 2, g = ac.createGain(), dst = this.pan(x), o = ac.createOscillator(), o2 = ac.createOscillator(), n = this.loop(), nb = ac.createBiquadFilter(), ng = ac.createGain(), og = ac.createGain(), vib = ac.createOscillator(), vg = ac.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f * .97, t); o.frequency.linearRampToValueAtTime(f, t + .09); o2.frequency.value = f * 2.003;
      vib.frequency.value = 5.1; vg.gain.value = f * .006; vib.connect(vg); vg.connect(o.frequency); vib.start(t);
      nb.type = 'bandpass'; nb.frequency.value = f; nb.Q.value = 9; ng.gain.value = 1.5; og.gain.value = .22;
      o.connect(g); o2.connect(og).connect(g); n.connect(nb).connect(ng).connect(g);
      const lv = .075 * Math.pow(.955, i);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv * 1.5, t + .05); g.gain.setTargetAtTime(lv, t + .06, .12);
      g.connect(dst); o.start(t); o2.start(t);
      P[i] = { g, stop: [o, o2, n, vib] };
    } else if (!on && P[i]) {
      const p = P[i]; delete P[i];
      p.g.gain.cancelScheduledValues(t); p.g.gain.setTargetAtTime(0, t, .13);
      p.stop.forEach(s => s.stop(t + 1));
    }
  }
  breath(d, out, g = .3) {
    if (!this.on) return;
    const ac = this.ac, t = ac.currentTime, s = this.loop(), b = ac.createBiquadFilter(), b2 = ac.createBiquadFilter(), a = ac.createGain();
    b.type = 'bandpass'; b.Q.value = 2.2; b2.type = 'lowpass'; b2.frequency.value = 2200;
    b.frequency.setValueAtTime(out ? 620 : 300, t); b.frequency.exponentialRampToValueAtTime(out ? 220 : 1050, t + d);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + d * (out ? .2 : .75)); a.gain.linearRampToValueAtTime(0, t + d);
    s.connect(b).connect(b2).connect(a); a.connect(this.out); a.connect(this.send); s.stop(t + d + .1);
  }
  // three formants on a buzzing throat the size of a country
  voice({ d, f0, f1, form, form2 = form, g = .3, breath = .1, attack = .15 }) {
    if (!this.on) return;
    const ac = this.ac, t = ac.currentTime, o = ac.createOscillator(), n = this.loop(), ng = ac.createGain(), a = ac.createGain(), src = ac.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
    ng.gain.value = breath; o.connect(src); n.connect(ng).connect(src);
    form.forEach((f, k) => { const b = ac.createBiquadFilter(), bg = ac.createGain(); b.type = 'bandpass'; b.Q.value = 7 + k * 3; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(form2[k], t + d); bg.gain.value = [1, .6, .3][k]; src.connect(b).connect(bg).connect(a); });
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + d * attack); a.gain.setValueAtTime(g, t + d * .7); a.gain.linearRampToValueAtTime(0, t + d);
    a.connect(this.out); a.connect(this.send); o.start(t); o.stop(t + d + .05); n.stop(t + d + .05);
  }
  ah(big) { this.breath(big ? 1.05 : .7, false, big ? .3 : .2); this.voice({ d: big ? 1.15 : .75, f0: big ? 74 : 70, f1: big ? 132 : 98, form: [430, 760, 1700], form2: [520, 900, 1900], g: big ? .55 : .38, breath: .25 }); }
  choo() {
    if (!this.on) return;
    const ac = this.ac, t = ac.currentTime, dst = ac.createGain(); dst.gain.value = .75; dst.connect(this.out); dst.connect(this.send);
    this.burst(t, .50, 3600, .6, 1.5, dst); this.burst(t + .02, .9, 900, .5, 1.5, dst); this.burst(t, 1.6, 180, .5, 1.8, dst, 'lowpass');
    this.voice({ d: .85, f0: 190, f1: 58, form: [420, 1500, 2300], form2: [260, 640, 1800], g: 1.0, breath: .5, attack: .03 });
    const o = ac.createOscillator(), a = ac.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(24, t + 1.1); a.gain.setValueAtTime(1.1, t); a.gain.exponentialRampToValueAtTime(.001, t + 1.5); o.connect(a).connect(this.out); o.start(t); o.stop(t + 1.6);
    for (let k = 0; k < 26; k++) setTimeout(() => this.strike(5 + Math.floor(Math.random() * 11), Math.random() * 2 - 1, .16 * (1 - k / 30)), 60 + k * 42 + Math.random() * 40);
  }
  hum(kind) { // 1 pleased, 0 puzzled, -1 disgusted
    if (kind > .3) this.voice({ d: 1.3, f0: 82, f1: 98, form: [250, 620, 1500], g: .34, breath: .05 });
    else if (kind < -.3) this.voice({ d: .9, f0: 92, f1: 56, form: [380, 980, 2100], form2: [560, 860, 1700], g: .34, breath: .3 });
    else this.voice({ d: .6, f0: 74, f1: 108, form: [300, 700, 1600], g: .26, breath: .08 });
  }
  plop(x, k) { // a hat arriving on a head
    if (!this.on) return;
    const ac = this.ac, t = ac.currentTime, o = ac.createOscillator(), a = ac.createGain(), dst = this.pan(x);
    o.frequency.setValueAtTime(this.hz(3 + k % 10) * 1.0, t); o.frequency.exponentialRampToValueAtTime(this.hz(3 + k % 10) * .72, t + .09);
    a.gain.setValueAtTime(.5, t); a.gain.exponentialRampToValueAtTime(.0001, t + .14); o.connect(a).connect(dst); o.start(t); o.stop(t + .2);
    this.burst(t, .05, 900, 1, .3, dst);
  }
  bless() { [0, 3, 5, 8, 10, 13].forEach((n, k) => setTimeout(() => this.strike(n, k / 5 * 1.2 - .6, .55), k * 95)); }
};
})();
