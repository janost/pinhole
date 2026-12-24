// Twenty-seven voices hold one chord. It is only in tune on the spot itself: every step to the side pulls each voice its own way, and on a
// journey they all let go and slide until they meet again in the chord of the next place.
const CHORDS = {                                          // the lowest note, just ratios for the voices, and a scale for the stars
  lapis: [73.42, [1, 2, 3, 4, 5, 6, 8, 9, 10], [8, 9, 10, 12, 15, 16, 18, 20, 24]],
  delft: [82.41, [1, 2, 3, 4, 5, 6, 7.5, 9, 12], [8, 9, 10, 12, 15, 16, 18, 20, 24]],
  celadon: [77.78, [1, 2, 3, 4, 6, 6.75, 8, 9, 13.5], [8, 9, 12, 13.5, 16, 18, 24]],
  paper: [98, [1, 2, 3, 4, 6, 8, 9, 12, 16], [8, 9, 12, 16, 18, 24]],
  malachite: [87.31, [1, 2, 3, 4, 5, 5.625, 7.5, 9, 10], [8, 9, 10, 11.25, 12, 15, 16, 18, 20]],
  orpiment: [98, [1, 2, 3, 4, 5, 6, 6.6667, 9, 10], [8, 9, 10, 12, 13.333, 16, 18, 20]],
  aubergine: [69.3, [1, 2, 3, 4, 4.8, 6, 7.2, 9, 10.8], [8, 9, 9.6, 12, 14.4, 16, 18, 19.2]],
  madder: [65.41, [1, 2, 3, 4, 4.8, 6, 7.2, 8, 9.6], [8, 9.6, 10.667, 12, 14.4, 16, 19.2]],
  lampblack: [61.74, [1, 2, 3, 4, 4.2667, 6, 8, 8.5333, 12], [8, 8.533, 10, 12, 12.8, 16, 17.07, 20]],
  coral: [92.5, [1, 2, 3, 4, 5, 6, 8, 10, 11.25], [8, 9, 10, 11.25, 12, 15, 16, 20]],
};
const { min, max, random, pow, PI } = Math;

export function sound(button, context) {
  const c = context || new (window.AudioContext || window.webkitAudioContext)(), t0 = () => c.currentTime, out = c.createGain(), squash = c.createDynamicsCompressor(), room = c.createConvolver(), wet = c.createGain(), dry = c.createGain();
  squash.threshold.value = -16; squash.ratio.value = 5; squash.attack.value = .01; squash.release.value = .3; out.gain.value = 0; dry.connect(squash); wet.connect(room); room.connect(squash); squash.connect(out); out.connect(c.destination);
  { const n = c.sampleRate * 3.6 | 0, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let y = 0; for (let i = 0; i < n; i++) { const e = i / n; y += ((random() * 2 - 1) - y) * (.65 - .55 * e); d[i] = y * pow(1 - e, 2.6) * min(1, i / 600); } } room.buffer = b; }
  const bed = c.createGain(), dull = c.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 900; dull.Q.value = .4; bed.gain.value = .5; dull.connect(bed); bed.connect(dry); bed.connect(wet);
  let chord = CHORDS.lapis, quiet = false, asleep = false, sliding = 0;
  const note = i => chord[0] * chord[1][i % 9], voices = [];
  for (let i = 0; i < 27; i++) {
    const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), k = i % 9; o.type = i < 9 ? 'triangle' : i < 18 ? 'sawtooth' : 'sine'; o.frequency.value = note(i); o.detune.value = i < 9 ? 0 : i < 18 ? 3.5 : -3.5;
    g.gain.value = (i < 9 ? .085 : i < 18 ? .02 : .06) / (1 + k * .32); p.pan.value = ((i * 7) % 9 / 4 - 1) * .7; o.connect(g); g.connect(p); p.connect(dull);
    const slow = c.createOscillator(), depth = c.createGain(); slow.frequency.value = .05 + .11 * ((i * 5) % 9) / 9; depth.gain.value = g.gain.value * .45; slow.connect(depth); depth.connect(g.gain); slow.start(); o.start(); voices.push({ o, home: o.detune.value, own: (i * 37 % 27 / 13 - 1) * (70 + 13 * k) });
  }
  // wind for the journey
  const air = c.createBufferSource(), tone = c.createBiquadFilter(), wind = c.createGain(); { const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1; air.buffer = b; } air.loop = true; tone.type = 'bandpass'; tone.Q.value = .8; tone.frequency.value = 300; wind.gain.value = 0; air.connect(tone); tone.connect(wind); wind.connect(dry); wind.connect(wet); air.start();
  const bell = (f, when, loud, pan) => { while (f > 2400) f /= 2; const p = c.createStereoPanner(); p.pan.value = max(-1, min(1, pan)); p.connect(dry); p.connect(wet); for (const [r, a, l] of [[1, 1, 1.5], [2.004, .35, .8], [3.01, .16, .4]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * r; g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(loud * a, when + .006); g.gain.exponentialRampToValueAtTime(1e-4, when + l); o.connect(g); g.connect(p); o.start(when); o.stop(when + l + .05); } };
  const level = () => { out.gain.cancelScheduledValues(t0()); out.gain.setTargetAtTime(quiet || asleep ? 0 : .8, t0(), quiet || asleep ? .08 : .9); };
  let rung = 0;
  return {
    c, wake() { if (c.state === 'suspended' && !quiet) c.resume().catch(() => {}); level(); },
    toggle() { quiet = !quiet; button?.setAttribute('aria-pressed', quiet); if (!quiet) c.resume().catch(() => {}); level(); },
    sleep(yes) { asleep = yes; level(); },
    begin(name) { chord = CHORDS[name]; voices.forEach((v, i) => v.o.frequency.setValueAtTime(note(i), t0())); },
    leave(far, long, name) {
      const now = t0(); chord = CHORDS[name]; sliding = now + long;
      voices.forEach((v, i) => { const f = v.o.frequency, was = f.value; f.cancelScheduledValues(now); f.setValueAtTime(was, now); f.setTargetAtTime(150 + 420 * random(), now + long * .12, long * .14); const mid = now + long * .52 + random() * .3; f.setTargetAtTime(180 + 500 * random(), mid, long * .06); f.setTargetAtTime(note(i), now + long * (.68 + .1 * random()), long * .062); });
    },
    arrive(order) { const now = t0(), s = chord[2]; order.forEach(({ wait, pan }, i) => { bell(chord[0] * s[(i * 3 + (i >> 2)) % s.length] * (i % 4 === 3 ? 2 : 1), now + .1 + wait, .032, pan); }); },
    live({ off, speed }) { const now = t0(); for (const v of voices) v.o.detune.setTargetAtTime(v.home + v.own * off, now, .05); dull.frequency.setTargetAtTime(760 + 1500 * off, now, .12); wind.gain.setTargetAtTime(min(.16, speed * .22), now, .15); tone.frequency.setTargetAtTime(260 + 1500 * min(1, speed), now, .2); },
    touch(m, pan) { const now = t0(); if (now - rung < .11 || now < sliding) return; rung = now; const s = chord[2]; bell(chord[0] * s[Math.floor(random() * s.length)] * 2, now, .010 + .004 * max(0, 3 - m), pan); },
  };
}
