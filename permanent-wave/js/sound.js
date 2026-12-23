// The sound. A barbershop quartet, because of the hair, singing a boat song, because of the sea. Brushing hair and
// surf on shingle are the same noise, so one generator does both. Everything is made here; there are no recordings.
const TAU = Math.PI * 2;

// Vowels as [frequency, loudness] of the first four resonances of the throat.
const VOWELS = {
  mm: [[240, .9], [900, .05], [2200, .015], [3000, .005]],
  oo: [[320, 1], [820, .32], [2250, .05], [3050, .02]],
  oh: [[460, 1], [860, .5], [2500, .09], [3200, .04]],
  ah: [[720, 1], [1120, .65], [2550, .2], [3300, .09]],
  ay: [[480, 1], [1750, .42], [2550, .26], [3400, .1]],
};

/** One singer: two slightly detuned reeds through four resonances. The pitch slides from note to note. */
class Singer {
  constructor(ctx, out, { pan, size, wave, loud, seed }) {
    this.ctx = ctx; this.loud = loud; this.size = size;
    this.gain = ctx.createGain(); this.gain.gain.value = 0;
    const place = ctx.createStereoPanner(); place.pan.value = pan;
    this.gain.connect(place).connect(out);
    const vib = ctx.createOscillator(), depth = ctx.createGain(); vib.frequency.value = 4.7 + seed * .5; depth.gain.value = 7; vib.connect(depth); vib.start();
    const drift = ctx.createOscillator(), far = ctx.createGain(); drift.frequency.value = .23 + seed * .11; far.gain.value = 4; drift.connect(far); drift.start();
    this.depth = depth.gain;
    this.throat = VOWELS.oo.map(([f, a], i) => {
      const b = ctx.createBiquadFilter(), g = ctx.createGain();
      b.type = 'bandpass'; b.frequency.value = f * size; b.Q.value = [5, 8, 11, 12][i]; g.gain.value = a; b.connect(g).connect(this.gain);
      return { b, g };
    });
    const chest = ctx.createBiquadFilter(), full = ctx.createGain(); chest.type = 'lowpass'; chest.frequency.value = 210; full.gain.value = size < .95 ? .26 : .08; chest.connect(full).connect(this.gain);
    this.reeds = [-3.5, 3.5].map((cents, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), late = ctx.createDelay(.05);
      o.setPeriodicWave(wave); o.frequency.value = 150; o.detune.value = cents; g.gain.value = .5; late.delayTime.value = i * .013;
      depth.connect(o.detune); far.connect(o.detune); o.connect(g).connect(late); for (const t of this.throat) late.connect(t.b); late.connect(chest); o.start();
      return o;
    });
  }
  shape(at, vowel, quick) { VOWELS[vowel].forEach(([f, a], i) => { this.throat[i].b.frequency.setTargetAtTime(f * this.size, at, quick); this.throat[i].g.gain.setTargetAtTime(a, at, quick); }); }
  /** Sings hz from time at for long seconds. word: a vowel, or 'doo' or 'bom', which start and end with the lips. */
  sing(at, hz, long, word, vel = 1, { glide = .035, attack = .05, off = .09 } = {}) {
    const g = this.gain.gain, v = vel * this.loud;
    for (const o of this.reeds) o.frequency.setTargetAtTime(hz, at, glide);
    if (word === 'doo') { this.shape(at - .02, 'mm', .008); this.shape(at + .03, 'oo', .03); }
    else if (word === 'bom') { this.shape(at - .02, 'mm', .008); this.shape(at + .02, 'oh', .025); this.shape(at + long * .45, 'mm', .07); }
    else this.shape(at, word, .09);
    g.cancelScheduledValues(at); g.setTargetAtTime(v, at, word === 'bom' || word === 'doo' ? .018 : attack);
    if (word === 'bom') g.setTargetAtTime(v * .35, at + long * .4, .12);
    g.setTargetAtTime(0, at + Math.max(.08, long - off), off);
  }
  hush(at, slow = .1) { this.gain.gain.cancelScheduledValues(at); this.gain.gain.setTargetAtTime(0, at, slow); }
}

// Chords as pure ratios above a root. Barbershop singers tune sevenths to 7/4 so that the chord rings.
const CHORDS = { M: [1, 5 / 4, 3 / 2, 2], 7: [1, 5 / 4, 3 / 2, 7 / 4], m6: [1, 6 / 5, 3 / 2, 5 / 3], m7: [1, 6 / 5, 3 / 2, 9 / 5], 6: [1, 5 / 4, 3 / 2, 5 / 3], o: [1, 6 / 5, 7 / 5, 5 / 3] };
const hz = m => 440 * 2 ** ((m - 69) / 12);

// The boat song, in F: sixteen bars of three. Each bar is [root, chord, [note, beats]...]; the tune goes up and down like the sea.
const SONG = [
  [53, 'M', [60, 2], [62, 1]], [53, 'M', [60, 1], [57, 2]], [57, 7, [61, 2], [64, 1]], [57, 7, [61, 3]],
  [50, 7, [62, 2], [66, 1]], [50, 7, [60, 1], [62, 2]], [55, 7, [59, 2], [62, 1]], [48, 7, [58, 1], [60, 2]],
  [53, 'M', [60, 2], [62, 1]], [53, 7, [63, 2], [60, 1]], [58, 'M', [62, 2], [65, 1]], [58, 'm6', [61, 3]],
  [53, 'M', [60, 2], [57, 1]], [55, 7, [62, 1], [59, 2]], [48, 7, [60, 2], [64, 1]], [53, 'M', [65, 3]],
];
// The tag: the lead holds one note while the chords move underneath it. Every one of these has a C in it.
const TAG = [[53, 'M'], [50, 7], [56, 7], [48, 7], [53, 'M'], [53, 7], [57, 'm7'], [50, 7], [56, 'M'], [48, 7], [53, 'M'], [53, 6]];

/** Four notes for a chord with the tune in the lead: tenor above it, baritone near it, bass at the bottom. */
function voicing(root, kind, tune, lift = 0) {
  const ratios = CHORDS[kind], lead = hz(tune + lift), pc = ((tune - root) % 12 + 12) % 12;
  const tones = ratios.map(r => ((Math.round(12 * Math.log2(r)) % 12) + 12) % 12);
  let on = tones.indexOf(pc), base;
  if (on < 0) base = hz(root + lift); else { base = lead / ratios[on]; }
  const all = [];
  for (let o = -4; o < 5; o++) ratios.slice(0, kind === 'M' ? 3 : 4).forEach((r, i) => all.push([base * r * 2 ** o, i]));
  all.sort((a, b) => a[0] - b[0]);
  const up = all.find(([f]) => f > lead * 1.07), tenor = up[0];
  const need = [0, 1, 2, 3].slice(0, kind === 'M' ? 3 : 4).filter(i => i !== on && i !== up[1]);
  const bass = all.filter(([f, i]) => i === 0 && f < 125 && f > 62)[0] || all.filter(([, i]) => i === 2)[2];
  const third = need.find(i => i !== 0) ?? need[0] ?? 0;
  const bari = all.filter(([f, i]) => i === third && f < lead * 1.35 && f > lead * .5 && Math.abs(f - tenor) > 1).pop() || all.filter(([f]) => f < lead * .95).pop();
  return [tenor, lead, bari[0], bass[0]];
}

export class Sound {
  constructor(ctx) {
    this.ctx = ctx;
    const out = this.out = ctx.createGain(); out.gain.value = 1.15;
    const squeeze = ctx.createDynamicsCompressor(); squeeze.threshold.value = -16; squeeze.ratio.value = 3; squeeze.attack.value = .01; squeeze.release.value = .25;
    const rumble = ctx.createBiquadFilter(); rumble.type = 'highpass'; rumble.frequency.value = 55;
    out.connect(rumble).connect(squeeze).connect(ctx.destination);
    this.wet = ctx.createGain(); this.wet.gain.value = .5; const room = ctx.createConvolver(); room.buffer = this.room(2.8); this.wet.connect(room).connect(out);
    this.choir = ctx.createGain(); this.choir.gain.value = .5; this.choir.connect(out); this.choir.connect(this.wet);
    const n = 48, re = new Float32Array(n), im = new Float32Array(n);
    for (let i = 1; i < n; i++) im[i] = (i % 2 ? 1 : .82) / i ** 1.05 * Math.exp(-i * .018);
    const wave = ctx.createPeriodicWave(re, im);
    this.four = [{ pan: .45, size: 1.1, loud: .5 }, { pan: -.12, size: 1, loud: .85 }, { pan: .16, size: .98, loud: .5 }, { pan: -.4, size: .9, loud: .95 }].map((v, i) => new Singer(ctx, this.choir, { ...v, wave, seed: i }));
    this.noise = this.hiss(6);
    this.surf = this.stream('lowpass', 520, .6); this.shingle = this.stream('bandpass', 1500, .5); this.brush = this.stream('bandpass', 3400, .9); this.rain = this.stream('highpass', 3800, .3); this.wind = this.stream('bandpass', 420, 2.2);
    this.name = 'title'; this.bar = 0; this.beat = 0; this.next = ctx.currentTime + .3; this.holding = false; this.lift = 0; this.began = ctx.currentTime;
  }

  hiss(s) { const b = this.ctx.createBuffer(2, this.ctx.sampleRate * s, this.ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = .97 * l + .03 * w; d[i] = w * .35 + l * 3.2; } } return b; }
  room(s) { const r = this.ctx.sampleRate, b = this.ctx.createBuffer(2, r * s, r); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / r; l += ((Math.random() * 2 - 1) - l) * (.55 * Math.exp(-t * 1.2) + .05); d[i] = l * Math.exp(-t * 2.3) * Math.min(1, t / .012) * .5; } } return b; }
  stream(type, f, q) {
    const s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(p).connect(this.out); s.start(0, Math.random() * 5);
    return { b, g, p };
  }

  /** A plucked hair, for knots coming out and for colours. */
  pluck(at, f, loud = .16, pan = 0) {
    const { ctx } = this, n = Math.round(ctx.sampleRate / f), len = Math.floor(ctx.sampleRate * 1.8), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * .6 + Math.sin(i / n * TAU) * .6;
    for (let i = n; i < len; i++) d[i] = (d[i - n] + d[Math.max(0, i - n - 1)]) * .4975;
    const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = b; g.gain.setValueAtTime(loud, at); p.pan.value = pan; s.connect(g).connect(p); p.connect(this.out); p.connect(this.wet); s.start(at);
  }
  knot(left) { const t = this.ctx.currentTime; [53, 57, 60, 65, 69, 72, 77].slice(0, 7 - left).forEach((m, i) => this.pluck(t + i * .055, hz(m + this.lift), .13, i * .12 - .3)); }
  shade(i) { const t = this.ctx.currentTime, m = [65, 67, 69, 72, 74, 77, 79, 81][i % 8] + this.lift; this.pluck(t, hz(m), .1, .1); this.pluck(t + .07, hz(m + 12), .06, .3); }

  /** The can of hairspray. */
  spray(at) {
    const { ctx } = this, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
    s.buffer = this.noise; s.loop = true; b.type = 'highpass'; b.frequency.setValueAtTime(3000, at); b.frequency.linearRampToValueAtTime(5200, at + 1.9);
    g.gain.value = 0; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.5, at + .03); g.gain.setTargetAtTime(.34, at + .05, .1); g.gain.setTargetAtTime(0, at + 1.75, .05);
    p.pan.setValueAtTime(-.7, at); p.pan.linearRampToValueAtTime(.7, at + 1.9); s.connect(b).connect(g).connect(p); p.connect(this.out); p.connect(this.wet); s.start(at); s.stop(at + 2.4);
  }
  chime(at) { [77, 81, 84, 88, 93].forEach((m, i) => { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = hz(m); g.gain.value = 0; g.gain.setValueAtTime(0, at + i * .11); g.gain.linearRampToValueAtTime(.035, at + i * .11 + .01); g.gain.setTargetAtTime(0, at + i * .11 + .02, .7); o.connect(g); g.connect(this.out); g.connect(this.wet); o.start(at); o.stop(at + 5); }); }

  act(name) {
    const t = this.ctx.currentTime; this.name = name;
    if (name === 'hello') { this.bar = 0; this.lift = 0; }
    if (name === 'colour') { this.lift = 1; this.bar = 0; }       // the key goes up, as it has to
    if (name === 'rollers') this.bar = 0;
    if (name === 'mirror') { this.chime(t + 2.4); this.bar = 8; }
    if (name === 'back') { this.lift = 0; this.bar = 12; }
    if (name === 'drop') { this.holding = false; this.four.forEach(v => v.hush(t, .5)); this.next = t + 3.4; this.bar = 0; this.beat = 0; this.lift = 0; }
    if (name !== 'held' && name !== 'drop' && this.beat) { this.beat = 0; this.next = Math.max(this.next, t + .25); }
  }

  /** Called every frame with what is happening in the picture. */
  follow(s) {
    const t = this.ctx.currentTime, set = (p, v, k = .12) => p.setTargetAtTime(v, t, k), still = s.rate, wash = .5 + .5 * Math.sin(t * .78), wash2 = .5 + .5 * Math.sin(t * .53 + 1.4);
    const back = s.name === 'back' ? .35 : 1;
    set(this.surf.g.gain, (.05 + .10 * s.swell * (.4 + .6 * wash) + s.big * .3) * still * back); set(this.surf.b.frequency, 300 + 380 * wash * s.swell + 500 * s.big);
    set(this.shingle.g.gain, (.012 + .035 * s.swell * wash2 * wash2) * still * back); set(this.shingle.b.frequency, 900 + 1400 * wash2);
    set(this.brush.g.gain, Math.min(1, s.speed / 11) ** 1.4 * .16 * still * (s.name === 'back' ? 0 : 1), .07); set(this.brush.b.frequency, 2100 + s.speed * 190); set(this.brush.p.pan, Math.max(-.8, Math.min(.8, s.x)));
    set(this.rain.g.gain, .055 * s.rain * back); set(this.wind.g.gain, (.02 + .28 * Math.max(0, s.gust - .2)) * still * back * (.5 + .5 * wash2)); set(this.wind.b.frequency, 330 + 420 * wash2 * s.gust);
    if (s.name === 'rollers' && s.t > 34.3 && !this.sprayed) { this.sprayed = true; this.spray(t + .15); this.hold(t + .1); }
    if (s.name !== 'rollers' && s.name !== 'held') this.sprayed = false;
    if (this.next < t - 1) this.next = t + .1;
    while (this.next < t + .3) this.play(this.next);
  }

  /** The lead takes a note and keeps it. */
  hold(at) {
    this.holding = true; this.tag = 0; this.lift = 0; this.next = at + 3.2;
    const [ten, , bar, bass] = this.four;
    [ten, bar, bass].forEach(v => v.hush(at + 1.2, .5));
    this.four[1].sing(at, hz(60), 400, 'ah', 1.05, { attack: .12, glide: .08 }); this.four[1].shape(at + 2.4, 'oo', 1.2);
  }

  play(at) {
    const [ten, lead, bari, bass] = this.four, { name } = this;
    if (this.holding) {
      const [root, kind] = TAG[this.tag % TAG.length], v = voicing(root, kind, 60), long = 4.1;
      [ten, bari, bass].forEach((s, i) => s.sing(at + i * .05, v[[0, 2, 3][i]], long + .15, 'oo', [.5, .6, .75][i], { attack: .5, glide: .09, off: .3 }));
      this.tag++; this.next = at + long; return;
    }
    const slow = { title: 1, hello: .92, knots: .62, wash: .84, colour: .66, rollers: .62, drop: .95, mirror: .9, back: 1.05 }[name] || .8;
    const n = name === 'title' ? [12, 13, 14, 15][this.bar % 4] : this.bar % 16, [root, kind, ...tune] = SONG[n], beat = this.beat;
    let b = 0; const now = tune.find(([, d]) => { const hit = b === beat; b += d; return hit; });
    const say = (s, f, d, w, v, o) => s.sing(at, f, d * slow, w, v, o);
    if (name === 'rollers') {
      // the waltz winds itself up a semitone every two bars
      const up = 1 + Math.min(9, Math.floor(this.bar / 2)), v = voicing(this.bar % 2 ? 48 : 53, 7, this.bar % 2 ? 58 : 60, up), loud = .55 + Math.min(.45, this.bar * .03);
      say(bass, v[3], .8, 'bom', loud * 1.1); if (beat || this.bar > 8) { say(ten, v[0], .7, 'doo', loud * .8); say(bari, v[2], .7, 'doo', loud * .8); }
      if (beat === 0) say(lead, v[1], 3, 'ah', loud * .8, { glide: .12 });
    } else if (name === 'title') {
      if (now && this.bar > 0) say(lead, hz(now[0]), now[1], 'mm', .5, { attack: .12, off: .16 });
      if (beat === 0) say(bass, hz(41), 3, 'mm', .55, { attack: .5, off: .3 });
    } else {
      const busy = name === 'knots' || name === 'colour';
      if (now) {
        const v = voicing(root, kind, now[0], this.lift), word = busy ? (name === 'colour' ? 'ah' : 'doo') : name === 'wash' ? 'mm' : 'oo', soft = name === 'wash' ? .6 : name === 'back' ? .75 : .85;
        say(lead, v[1], now[1], word === 'doo' && now[1] > 1 ? 'oh' : word, soft, { off: .1 });
        if (!busy) { say(ten, v[0], now[1], word, soft * .7, { attack: .09, off: .14 }); say(bari, v[2], now[1], word, soft * .8, { attack: .09, off: .14 }); if (beat === 0) say(bass, v[3], 3, word, soft, { attack: .1, off: .16 }); }
      }
      if (busy) {
        const at0 = tune[0][0], v = voicing(root, kind, now ? now[0] : at0, this.lift);
        if (beat === 0) say(bass, v[3], 1.1, 'bom', .95); else { say(ten, v[0], .62, 'doo', .5); say(bari, v[2], .62, 'doo', .6); }
      }
    }
    this.next = at + slow * (name === 'back' && n === 15 ? 2.2 : 1);
    if (++this.beat > 2) { this.beat = 0; this.bar++; if (name === 'back' && this.bar > 15) this.bar = 0; }
  }
}
