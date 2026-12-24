// Plucked strings (a delay line that loses a little brightness on every round), a purr, and a hiss.
export const SCALE = [0, 2, 3, 5, 7, 8, 11]; // G minor with the sharp seventh, from G

export function string(rate, midi, { seconds, soft, where, seed = 1 }) {
  const f = 440 * 2 ** ((midi - 69) / 12), n = Math.floor(rate * seconds), out = new Float32Array(n), damp = .25 - .17 * Math.min(1, Math.max(0, (midi - 40) / 50));
  // One round takes exactly one period: the line, the filter that dulls it, and an all-pass for the part of a sample that is left.
  const period = rate / f - damp, size = Math.floor(period - .3), frac = period - size, slip = (1 - frac) / (1 + frac), line = new Float32Array(size); let r = seed * 7919 + midi * 104729, low = 0;
  const noise = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x3fffffff) - 1; for (let i = 0; i < size; i++) { low += (noise() - low) * soft; line[i] = low; }
  const comb = Math.max(1, Math.round(size * where)), first = line.slice(); let mean = 0, peak = 0; for (let i = 0; i < size; i++) { line[i] = first[i] - first[(i + size - comb) % size]; mean += line[i] / size; } for (let i = 0; i < size; i++) { line[i] -= mean; peak = Math.max(peak, Math.abs(line[i])); }
  const keep = Math.pow(.001, 1 / (f * seconds * 1.25)); let at = 0, x1 = 0, y1 = 0, last = 0;
  for (let i = 0; i < n; i++) { const x = line[at], y = slip * x + x1 - slip * y1; x1 = x; y1 = y; out[i] = x / peak; line[at] = (y * (1 - damp) + last * damp) * keep; last = y; if (++at === size) at = 0; }
  const tail = Math.floor(rate * .25); for (let i = 0; i < tail; i++) out[n - 1 - i] *= i / tail; for (let i = 0; i < 24; i++) out[i] *= i / 24; return out;
}

export function createSound(Context = window.AudioContext) {
  let ac = null, out, wet, purrGain, purrFast, muted = false; const made = new Map();
  const tone = (kind, midi) => { // one recording for every three notes
    const base = Math.round(midi / 3) * 3, key = kind + base; if (!made.has(key)) { const d = kind === 'harp' ? string(ac.sampleRate, base, { seconds: 4.4 - (base - 30) * .03, soft: .30, where: .36 }) : string(ac.sampleRate, base, { seconds: 3 - (base - 30) * .02, soft: .85, where: .13, seed: 3 }), b = ac.createBuffer(1, d.length, ac.sampleRate); b.copyToChannel(d, 0); made.set(key, b); } return [made.get(key), 2 ** ((midi - base) / 12)];
  };
  const noise = seconds => { const b = ac.createBuffer(1, ac.sampleRate * seconds, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  function build(context) {
    ac = context; const limit = ac.createDynamicsCompressor(); limit.threshold.value = -12; limit.ratio.value = 8; limit.attack.value = .003; limit.release.value = .2; out = ac.createGain(); out.gain.value = .8; out.connect(limit); limit.connect(ac.destination);
    const room = ac.createConvolver(), n = ac.sampleRate * 2.4 | 0, b = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (Math.random() * 2 - 1 - l) * (.55 - .4 * t); d[i] = l * Math.exp(-5.2 * t) * Math.min(1, i / 300); } } room.buffer = b; wet = ac.createGain(); wet.gain.value = .55; wet.connect(room); room.connect(out);
    // The purr: rough noise that opens and shuts about 24 times a second, a little faster on the way out than on the way in.
    const src = ac.createBufferSource(); src.buffer = noise(3); src.loop = true; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 330; lp.Q.value = 1.2; const body = ac.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 96; body.gain.value = 14; body.Q.value = 1.4; const gate = ac.createGain(); gate.gain.value = .5; purrFast = ac.createOscillator(); purrFast.type = 'sawtooth'; purrFast.frequency.value = 24; const depth = ac.createGain(); depth.gain.value = .5; purrFast.connect(depth).connect(gate.gain); const breath = ac.createGain(); breath.gain.value = .75; const slow = ac.createOscillator(); slow.frequency.value = .42; const by = ac.createGain(); by.gain.value = .25; slow.connect(by).connect(breath.gain); const swing = ac.createGain(); swing.gain.value = 1.6; slow.connect(swing).connect(purrFast.frequency);
    purrGain = ac.createGain(); purrGain.gain.value = 0; src.connect(lp).connect(body).connect(gate).connect(breath).connect(purrGain).connect(out); src.start(); purrFast.start(); slow.start();
  }
  const self = {
    get on() { return !!ac && ac.state === 'running' && !muted; }, get muted() { return muted; }, get now() { return ac ? ac.currentTime : 0; }, get woken() { return !!ac; },
    wake() { if (!ac) { build(new Context()); } if (ac.state !== 'running') ac.resume(); }, build,
    mute(m) { muted = m; if (ac) out.gain.setTargetAtTime(m ? 0 : .8, ac.currentTime, .03); },
    sleep(hidden) { if (!ac) return; hidden ? ac.suspend() : ac.resume(); },
    play(kind, midi, gain, pan = 0, delay = 0) { if (!ac || muted) return; const [b, rate] = tone(kind, midi), s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain; p.pan.value = Math.max(-1, Math.min(1, pan)); s.connect(g).connect(p); p.connect(out); p.connect(wet); s.start(ac.currentTime + Math.max(0, delay)); },
    purr(level) { if (ac) purrGain.gain.setTargetAtTime(level * 1.1, ac.currentTime, .25); },
    hiss(gain = .3) { if (!ac || muted) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = noise(.8); f.type = 'bandpass'; f.frequency.setValueAtTime(2600, t); f.frequency.linearRampToValueAtTime(5200, t + .12); f.Q.value = .7; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .05); g.gain.setTargetAtTime(0, t + .28, .12); s.connect(f).connect(g).connect(out); g.connect(wet); s.start(); },
    snap(pan, gain) { if (!ac || muted) return; self.play('spinet', 88 + Math.random() * 12, gain, pan); const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = noise(.1); f.type = 'highpass'; f.frequency.value = 1800; g.gain.setValueAtTime(gain * .8, t); g.gain.exponentialRampToValueAtTime(.0005, t + .05); s.connect(f).connect(g).connect(out); s.start(); },
  };
  return self;
}
