// Plays what the worker works out. While the wave is on its way it asks for a second or two of sound at a time; once it has settled it asks for the whole loop.
const N = 2 ** 20;
export function makeMusic(CHORD) {
  const long = 96 * CHORD, rate = Math.round(N / long), loop = N / rate; let context = null, out, room, worker, zero = 0, busy = false, playing = null, asked = '', on = false, ready = false, id = 0, sent = 0, slowest = .4;
  const music = { onstart: null };
  function build() {
    context = new AudioContext({ latencyHint: 'playback' }); out = context.createGain(); out.gain.value = 0; const squeeze = context.createDynamicsCompressor(); squeeze.threshold.value = -14; squeeze.ratio.value = 3; out.connect(squeeze).connect(context.destination);
    // a small bright hall
    const size = Math.round(context.sampleRate * 2.2), echo = context.createBuffer(2, size, context.sampleRate); for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); let s = 0; for (let i = 0; i < size; i++) { s += (Math.random() * 2 - 1 - s) * (.75 - .6 * i / size); d[i] = s * Math.exp(-4.2 * i / size) * Math.min(1, i / 400); } }
    room = context.createConvolver(); room.buffer = echo; const wet = context.createGain(); wet.gain.value = .3; room.connect(wet).connect(out);
    worker = new Worker(new URL('tune.js', import.meta.url)); worker.postMessage({ rate });
    worker.onmessage = ({ data }) => data.ground ? begin(data.ground) : arrive(data);
  }
  const sound = (samples, pan, level, where) => { const b = context.createBuffer(1, samples.length, rate); b.copyToChannel(samples, 0); const s = context.createBufferSource(), p = context.createStereoPanner(), g = context.createGain(); s.buffer = b; g.gain.value = level; p.pan.value = pan; s.connect(g).connect(p).connect(where); return s; };
  const place = t => (((t - zero) % loop) + loop) % loop;
  function begin(samples) { const s = sound(samples, 0, .8, out); s.connect(room); s.loop = true; s.start(0, place(context.currentTime) % (samples.length / rate)); ready = true; }
  function arrive({ from, strings, chimes, id: n }) {
    busy = false; slowest = Math.max(slowest * .9, context.currentTime - sent); if (n !== id) return; const now = context.currentTime + .02, whole = strings.length === N, gate = context.createGain(), fade = whole ? .22 : .3; gate.connect(out); gate.connect(room);
    const late = ((place(now) - from / rate) % loop + loop) % loop; if (!whole && late > strings.length / rate - fade) return;
    const parts = [sound(strings, -.28, 1, gate), sound(chimes, .34, .62, gate)]; for (const p of parts) { p.loop = whole; p.start(now, late); }
    const rise = Float32Array.from({ length: 17 }, (_, i) => Math.sin(Math.PI / 2 * i / 16)); gate.gain.setValueCurveAtTime(rise, now, fade);
    if (playing) { const { gate: g, parts: old } = playing; g.gain.cancelScheduledValues(now); g.gain.setValueCurveAtTime(rise.map((_, i) => rise[16 - i] * 1), now + .001, fade); for (const p of old) p.stop(now + fade + .05); }
    playing = { gate, parts };
  }
  // The tune has thousands of times more ripples in it than the picture, so near a stop its clock runs that much slower. That way ear and eye settle together.
  const slow = c => ({ p: c.p % c.q, q: c.q, off: Math.abs(c.off) < 2e-6 ? 0 : c.off * 1.2e-3 });
  music.at = (across, down) => {
    if (!ready || !on || busy || context.state !== 'running' || context.currentTime < sent + .36) return; const a = slow(across), d = slow(down), still = !a.off && !d.off, key = `${a.p}/${a.q} ${d.p}/${d.q}`; if (still && asked === key) return;
    asked = still ? key : ''; busy = true; id++; sent = context.currentTime; const from = Math.floor(place(context.currentTime) * rate); worker.postMessage({ id, across: a, down: d, from: still ? 0 : from, length: still ? N : Math.round(rate * (1 + slowest * 2)) });
  };
  const level = v => { out.gain.cancelScheduledValues(context.currentTime); out.gain.setTargetAtTime(v, context.currentTime, v ? .5 : .12); };
  music.start = beat => { if (context) { if (on && context.state === 'suspended') context.resume(); return; } try { build(); } catch { return; } on = true; zero = context.currentTime - beat * CHORD % loop; context.resume(); level(.9); music.onstart?.(); };
  music.toggle = beat => { if (!context) { music.start(beat); return on; } on = !on; if (on) { context.resume(); asked = ''; } level(on ? .9 : 0); return on; };
  music.pause = hidden => { if (context && on) hidden ? context.suspend() : context.resume(); };
  music.stop = () => { if (context) level(0); };
  return music;
}
