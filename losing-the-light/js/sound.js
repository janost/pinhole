// What you hear: brushes, and whatever goes on in the picture. All of it is filtered noise and a few sine waves. start(context) can also be given an
// OfflineAudioContext. set() is called every frame.
const LAYERS = ['wind', 'rain', 'sea', 'crickets', 'crackle'];

export function start(context, to = context.destination) {
  const now = () => context.currentTime, rate = context.sampleRate, rnd = (a, b) => a + (b - a) * Math.random();
  const limit = context.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 8; limit.connect(to);
  const main = context.createGain(); main.gain.value = 0; main.connect(limit);
  const noise = context.createBuffer(1, rate * 6, rate), data = noise.getChannelData(0); for (let n = 0; n < data.length; n++) data[n] = Math.random() * 2 - 1;
  const gain = (value, next) => { const g = context.createGain(); g.gain.value = value; g.connect(next); return g; };
  const filter = (type, frequency, q, next) => { const f = context.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; f.connect(next); return f; };
  const hiss = next => { const s = context.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(next); s.start(0, rnd(0, 5)); return s; };
  const sway = (param, depth, hertz) => { const o = context.createOscillator(), g = gain(depth, param); o.frequency.value = hertz; o.connect(g); o.start(); };

  const under = filter('lowpass', 18000, .5, main), layer = Object.fromEntries(LAYERS.map(name => [name, gain(0, under)]));
  { const f = filter('bandpass', 420, .9, layer.wind); sway(f.frequency, 160, .13); sway(f.frequency, 90, .31); const g = gain(.5, f); sway(g.gain, .25, .09); hiss(g); const w = filter('bandpass', 900, 14, gain(.5, layer.wind)); sway(w.frequency, 170, .07); sway(w.frequency, 60, .23); hiss(w); }
  { hiss(filter('highpass', 1400, .4, filter('lowpass', 7500, .4, gain(.22, layer.rain)))); hiss(filter('bandpass', 380, .7, gain(.18, layer.rain))); }
  for (const [hertz, wave, much] of [[320, .115, .6], [620, .083, .4], [1900, .115, .10]]) { const g = gain(much * .5, layer.sea); sway(g.gain, much * .45, wave); hiss(filter('lowpass', hertz, .6, g)); }
  for (const [hertz, trill, pause, much] of [[4350, 31, .83, .05], [4720, 27, .61, .035], [3980, 36, 1.13, .03]]) { // three crickets: a high note, switched fast, in short calls
    const call = gain(0, layer.crickets), g = gain(0, call), o = context.createOscillator(); o.frequency.value = hertz; o.connect(g); sway(g.gain, much, trill); sway(call.gain, 1, pause); o.start(); }

  const pop = (at, frequency, length, level, next, type = 'sine', to = frequency) => { const o = context.createOscillator(), g = gain(0, next); o.type = type; o.frequency.setValueAtTime(frequency, at); o.frequency.exponentialRampToValueAtTime(to, at + length); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + .004); g.gain.exponentialRampToValueAtTime(1e-4, at + length); o.connect(g); o.start(at); o.stop(at + length + .02); };
  function brush(at, level, x) {
    const s = context.createBufferSource(), long = rnd(.10, .34), tone = rnd(1100, 3600), pan = context.createStereoPanner(); s.buffer = noise; pan.pan.value = Math.max(-.8, Math.min(.8, x + rnd(-.3, .3))); pan.connect(main);
    const g = gain(0, pan), f = filter('bandpass', tone, 1.1, g), body = filter('bandpass', tone * .28, 1.4, g); f.frequency.setValueAtTime(tone, at); f.frequency.linearRampToValueAtTime(tone * rnd(.6, 1.3), at + long);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + long * .25); g.gain.linearRampToValueAtTime(level * .6, at + long * .7); g.gain.linearRampToValueAtTime(0, at + long); s.connect(f); s.connect(body); s.start(at, rnd(0, 5), long + .02); s.onended = () => pan.disconnect();
  }

  let nextBrush = 0, nextDrop = 0, nextTick = 0, nextSpark = 0, tock = false, on = true;
  main.gain.setTargetAtTime(1.4, now(), .4);
  return {
    /** mix: loudness of the layers and of drops, ticks (per second) and muffle (0 to 1). busy: 0 to 1, how much is being painted. x: -1 to 1, where. */
    set(mix, busy, x) {
      const t = now(); for (const name of LAYERS) layer[name].gain.setTargetAtTime(mix[name] ?? 0, t, .5); under.frequency.setTargetAtTime(18000 * (.018 ** (mix.muffle ?? 0)), t, .25);
      if (t > nextBrush) { nextBrush = t + rnd(.6, 1.4) / (1.2 + 15 * busy); brush(t + .01, rnd(.05, .13) * (.45 + .75 * busy), x); }
      if (mix.drops && t > nextDrop) { nextDrop = t + rnd(.1, 1.9) / mix.drops; const f = rnd(500, 1300); pop(t + .01, f, rnd(.05, .11), rnd(.01, .045), under, 'sine', f * rnd(1.5, 2.3)); }
      if (mix.ticks && t > nextTick) { nextTick = Math.max(nextTick + 1 / mix.ticks, t + .5); tock = !tock; pop(t + .01, tock ? 2100 : 1650, .03, .05, main, 'triangle', 700); pop(t + .01, 190, .06, .05, main); }
      if (mix.crackle && t > nextSpark) { nextSpark = t + rnd(.02, .35) / mix.crackle; const f = rnd(900, 3800); pop(t + .01, f, rnd(.006, .022), rnd(.01, .09) * mix.crackle, under, 'square', f * .4); }
    },
    toggle() { on = !on; main.gain.setTargetAtTime(on ? 1.4 : 0, now(), .08); return on; },
    hush(quiet) { if (quiet) context.suspend(); else context.resume(); },
  };
}
