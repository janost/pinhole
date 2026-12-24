// What his firing sounds like. Every sound is a cell that really fired just now: high ticks for the eyes, plucked notes for the brain,
// low ones for the nerve cord, a buzz for the wing muscles. A kind of cell keeps its note, and left and right are where they are in
// him. There is far more firing than an ear can take, so a few of the cells speak for the rest. Off until somebody asks for it.
const Sound = (() => {
  const NOTES = [0, 3, 5, 7, 10], root = 55, buffers = new Map();
  const make = ctx => {
    const out = ctx.createGain(), room = ctx.createConvolver(), wet = ctx.createGain(), limit = ctx.createDynamicsCompressor();
    out.gain.value = .8; wet.gain.value = .5; limit.threshold.value = -14; limit.ratio.value = 8; limit.attack.value = .004; limit.release.value = .25;
    const n = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { const t = i / n; low += ((Math.random() * 2 - 1) - low) * (.5 - .42 * t); d[i] = low * Math.pow(1 - t, 2.6); } }
    room.buffer = ir; out.connect(limit); out.connect(room); room.connect(wet); wet.connect(limit); limit.connect(ctx.destination);
    const hum = ctx.createGain(), dark = ctx.createBiquadFilter(); hum.gain.value = 0; dark.type = 'lowpass'; dark.frequency.value = 160; dark.Q.value = 2; hum.connect(dark); dark.connect(out);
    for (const [f, g] of [[root, .5], [root * 1.004, .4], [root * 1.5, .22], [root * 2.003, .14]]) { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; a.gain.value = g; o.connect(a); a.connect(hum); o.start(); }
    // one short sound for each note, made once: a struck string whose upper parts die first
    const note = (f, long, bite) => { const key = f.toFixed(1) + long; let b = buffers.get(key); if (b && b.sampleRate === ctx.sampleRate) return b; const m = Math.floor(ctx.sampleRate * long); b = ctx.createBuffer(1, m, ctx.sampleRate); const d = b.getChannelData(0);
      for (let i = 0; i < m; i++) { const t = i / ctx.sampleRate, e = i / m; let v = 0; for (let h = 1; h <= 4; h++) if (f * h < 9000) v += Math.sin(6.2832 * f * h * t) / (h * h) * Math.exp(-e * (3.5 + h * bite)); d[i] = v * Math.min(1, t * 900) * (1 - e); } buffers.set(key, b); return b; };
    const play = (b, when, gain, pan) => { const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = b; g.gain.value = gain; p.pan.value = pan; s.connect(g); g.connect(p); p.connect(out); s.start(when); };
    const PARTS = { eye: [4, 2, .09, 6, .05, 7], brain: [2, 2, .7, 5, .10, 6], cord: [0, 2, 1.1, 3, .20, 5], wing: [0, 1, .5, 2, .22, 2] };   // lowest octave, octaves, how long, bite, how loud, most at once
    let last = -1;
    return { hear(spikes, cells, meta, now = ctx.currentTime) {
      const heap = { eye: [], brain: [], cord: [], wing: [] };
      for (const i of spikes) { const c = meta.classes[cells[i * 8 + 2]] || ''; heap[c.startsWith('ol') || c === 'visual_projection' ? 'eye' : c === 'vnc_motor' ? 'wing' : /^vnc|descending|ascending/.test(c) ? 'cord' : 'brain'].push(i); }
      const start = Math.max(now, last) + .005; last = Math.max(now, last - .1);
      for (const k in heap) {
        const list = heap[k], [oct, octs, long, bite, loud, most] = PARTS[k], m = Math.min(most, Math.ceil(Math.sqrt(list.length) * .5)); if (!list.length) continue;
        for (let q = 0; q < m; q++) { const i = list[Math.floor(Math.random() * list.length)], t = cells[i * 8 + 4] | cells[i * 8 + 5] << 8, h = Math.imul(t + 7, 2654435761) >>> 0, side = cells[i * 8 + 3];
          play(note(root * 2 ** (oct + h % octs + NOTES[(h >>> 8) % 5] / 12), long, bite), start + Math.random() * .035, loud * (.5 + .5 * Math.random()) / Math.sqrt(m), (side === 1 ? .55 : side === 2 ? -.55 : 0) * (k === 'eye' ? 1.5 : 1)); }
      }
      const level = Math.min(1, spikes.length / 700); hum.gain.setTargetAtTime(.02 + .10 * level, now, .25); dark.frequency.setTargetAtTime(130 + 900 * level, now, .3);
    } };
  };
  let ctx = null, voice = null, on = false;
  return { make, get on() { return on; },
    toggle() { on = !on; if (on && !ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); voice = make(ctx); } catch { on = false; return on; } } if (ctx) on ? ctx.resume() : ctx.suspend(); return on; },
    rest(quiet) { if (ctx && on) quiet ? ctx.suspend() : ctx.resume(); },
    hear(spikes, cells, meta) { if (on && voice && ctx.state === 'running') voice.hear(spikes, cells, meta); } };
})();
