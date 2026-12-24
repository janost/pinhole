// The noise a museum makes when it falls. Every material has a few knocks of its own, worked out once when the sound is switched on.
// Above a certain number of things a second nobody can hear them apart, so then a loop of a great many knocks takes over.

// base pitch, how the overtones lie, how long it rings, how much of it is just the bang
const KINDS = [
  { low: 2100, high: 4300, at: [1, 1.52, 2.41, 3.12, 4.23], ring: [.35, 1.1], bang: .05 },         // gold, silver, coins
  { low: 420, high: 1150, at: [1, 1.48, 2.14, 2.91, 3.86, 5.1], ring: [.4, 1.3], bang: .12 },      // bronze and iron
  { low: 1700, high: 3300, at: [1, 2.32, 4.25, 6.63], ring: [.2, .55], bang: .06 },                // glass
  { low: 700, high: 1900, at: [1, 1.73, 2.6, 3.7, 5.2], ring: [.07, .26], bang: .22 },             // pots
  { low: 850, high: 2300, at: [1, 1.41, 2.3, 3.3], ring: [.025, .08], bang: .3 },                  // stone
  { low: 240, high: 850, at: [1, 2.1, 3.3, 4.9], ring: [.03, .09], bang: .25 },                    // wood, ivory and lacquer
  { low: 110, high: 240, at: [1, 1.6], ring: [.03, .06], bang: .5 },                               // cloth and baskets
], EACH = 6;

function random(seed) { return () => (seed = Math.imul(seed ^ seed >>> 15, seed | 1) + 0x6d2b79f5 | 0, ((seed ^ seed >>> 14) >>> 0) / 4294967296); }

function knock(kind, rate, rnd) {
  const K = KINDS[kind], f = K.low * (K.high / K.low) ** rnd(), ring = K.ring[0] + (K.ring[1] - K.ring[0]) * rnd(), n = Math.ceil(rate * Math.min(1.8, ring * 3.2 + .05)), out = new Float32Array(n);
  K.at.forEach((m, k) => { const w = 2 * Math.PI * f * m * (1 + (rnd() - .5) * .03) / rate; if (w > 2.9) return; const d = Math.exp(-1 / (rate * ring / (1 + k * .75) / 2.3)), c = 2 * Math.cos(w) * d; let y1 = 0, y2 = -Math.sin(w) * (.5 + rnd()) / (1 + k * .5); for (let i = 0; i < n; i++) { const y = c * y1 - d * d * y2; y2 = y1; y1 = y; out[i] += y; } });
  let l = 0; const cut = kind === 6 ? .06 : .4, end = Math.min(n, rate * .02 | 0); for (let i = 0; i < end; i++) { l += (rnd() * 2 - 1 - l) * cut; out[i] += l * K.bang * 6 * (1 - i / end) ** 3; }
  let top = 0; for (const v of out) top = Math.max(top, Math.abs(v)); for (let i = 0; i < n; i++) out[i] *= .9 / top * Math.min(1, (n - i) / 400); return out;
}

export function makeBank(ctx, mix) {
  const rnd = random(77), rate = ctx.sampleRate, asBuffer = (...ch) => { const b = ctx.createBuffer(ch.length, ch[0].length, rate); ch.forEach((d, k) => b.copyToChannel(d, k)); return b; };
  const raw = KINDS.map((_, k) => Array.from({ length: EACH }, () => knock(k, rate, rnd))), knocks = raw.map(l => l.map(d => asBuffer(d)));
  // The loop: four seconds with a couple of thousand knocks in it, wrapped round at the end
  const n = rate * 4 | 0, L = new Float32Array(n), Q = new Float32Array(n), share = [.14, .16, .08, .34, .14, .11, .03];
  for (let k = 0; k < 2400; k++) { let p = rnd(), kind = 0; while (p > share[kind] && kind < 6) p -= share[kind++]; const d = raw[kind][rnd() * EACH | 0], at = rnd() * n | 0, g = .02 + .1 * rnd() ** 4, pan = rnd(), len = Math.min(d.length, rate * .4 | 0); for (let i = 0; i < len; i++) { const v = d[i] * g * (1 - i / len), j = (at + i) % n; L[j] += v * (1 - pan); Q[j] += v * pan; } }
  const many = asBuffer(L, Q), dark = new Float32Array(rate * 3 | 0); let b = 0; for (let i = 0; i < dark.length; i++) { b = b * .985 + (rnd() * 2 - 1) * .03; dark[i] = b * Math.min(1, i / 9000, (dark.length - i) / 9000) * 3; }
  // A big room with a stone floor
  const len = rate * 2.8 | 0, room = [0, 1].map(() => { const d = new Float32Array(len); let l = 0; for (let i = 0; i < len; i++) { const t = i / rate; l += (rnd() * 2 - 1 - l) * (.55 * Math.exp(-t * 1.1) + .06); d[i] = l * Math.exp(-t * 2.3) * Math.min(1, i / 900); } return d; });
  const out = ctx.createGain(), press = ctx.createDynamicsCompressor(), wet = ctx.createGain(), dry = ctx.createGain(), hall = ctx.createConvolver(); hall.buffer = asBuffer(...room); press.threshold.value = -16; press.ratio.value = 8; press.attack.value = .003; press.release.value = .16;
  dry.connect(press); wet.connect(hall); const back = ctx.createGain(); back.gain.value = .8; hall.connect(back); back.connect(press); press.connect(out); out.connect(mix);
  const loop = (buffer, type, freq) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buffer; s.loop = true; f.type = type; f.frequency.value = freq; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(dry); g.connect(wet); s.start(); return { g: g.gain, f: f.frequency, s }; };
  const crowd = loop(many, 'highpass', 180), rumble = loop(asBuffer(dark), 'lowpass', 90); let live = 0;
  return {
    out, crowd, rumble, get live() { return live; },
    play(kind, when, gain, pitch, pan, far) {
      const l = knocks[kind], s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), send = ctx.createGain(); s.buffer = l[Math.random() * l.length | 0]; s.playbackRate.value = pitch; g.gain.value = gain; p.pan.value = Math.max(-1, Math.min(1, pan * .8)); send.gain.value = .25 + far * .6;
      s.connect(g); g.connect(p); p.connect(dry); p.connect(send); send.connect(wet); s.start(when); live++; s.onended = () => { live--; send.disconnect(); p.disconnect(); };
    },
    // A coin that takes its time to lie down
    coin(when) { let t = when, gap = .19, k = 0; while (gap > .011) { this.play(0, t, .16 * (gap / .19) ** .55 + .03, .92 + .3 * (1 - gap / .19), .25, .5); t += gap; gap *= .925; k++; } this.play(0, t + .02, .1, .8, .25, .6); return t; },
  };
}

export function makeSound(info) {
  let ctx = null, bank = null, on = false, asked = null, budget = 0, heat = 0, moving = 0, fallen = 0;
  const api = {
    changed: null,
    wake() { if (asked === null) api.set(true); },
    toggle() { api.set(!on); return on; },
    set(v) { asked = on = v; if (v && !ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); const g = ctx.createGain(); g.connect(ctx.destination); bank = makeBank(ctx, g); bank.out.gain.value = 0; } if (ctx) { if (v) ctx.resume(); bank.out.gain.setTargetAtTime(v ? .8 : 0, ctx.currentTime, .06); } api.changed?.(v); },
    // One thing hits another. `wide` is how much of the heap is in view: from far away everything is softer and has more of the room in it.
    hit(id, speed, size, pan, wide) {
      heat += speed / 40; if (!on || !ctx || budget < 1 || bank.live > 72) return; const far = Math.min(1, wide / 120), g = Math.min(1, (speed / 42) ** 1.6) * (.5 - .4 * Math.sqrt(far)); if (g < .012) return; budget--;
      bank.play(info[id][4], ctx.currentTime + Math.random() * .02, g, (.62 / (size + .12)) ** .7 * (1 + far * .25) * (.94 + Math.random() * .12), pan, far);
    },
    frame(dt, stage) {
      budget = Math.min(5, budget + dt * 190); const rate = heat / Math.max(.004, dt); heat = 0; moving += (rate - moving) * Math.min(1, dt * 5); fallen = stage === 'empty' ? Math.min(1, fallen + dt * 1.2) : Math.max(0, fallen - dt); if (!on || !ctx) return;
      const t = ctx.currentTime, loud = Math.min(1, Math.max(0, moving - 25) / 900); bank.crowd.g.setTargetAtTime(Math.sqrt(loud) * 1.35 + fallen * .5, t, .1); bank.crowd.f.setTargetAtTime(420 - 260 * loud, t, .2); bank.rumble.g.setTargetAtTime(loud * .26 + fallen * .55, t, .15);
    },
    whole() { if (on && ctx) bank.coin(ctx.currentTime + .55); },
    empty() { if (on && ctx) for (let k = 0; k < 5; k++) bank.play(k === 2 ? 5 : 1, ctx.currentTime + k * .03, .5, .32 + k * .05, 0, .8); },
  };
  document.addEventListener('visibilitychange', () => { if (!ctx || !on) return; document.hidden ? ctx.suspend() : ctx.resume(); });
  return api;
}
