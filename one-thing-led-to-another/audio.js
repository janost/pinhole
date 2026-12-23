// A waltz with one bar per domino. A domino half as big again sounds a perfect fifth lower, so the bass is not composed, only obeyed:
// F Bb Eb Ab Db Gb B E A D G C and round again. Everything above the bass is there to make that sound like a decision.
// All instruments are computed by bank.js when the page loads.

const SR = 32000;
const hz = m => 440 * 2 ** ((m - 69) / 12), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ramp = (x, pts) => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x < pts[i][0]) { const [a, p] = pts[i - 1], [b, q] = pts[i]; return p + (q - p) * (x - a) / (b - a); } return pts.at(-1)[1]; };

// Position in the circle -> root pitch class, chord above it (semitones), and the key the melody is in.
const ROOT = n => ((7 * (12 - n)) % 12 + 144) % 12;
const M7 = [4, 7, 11, 14], m7 = [3, 7, 10, 14], D7 = [4, 10, 14, 9];
const CHORD = n => [M7, m7, D7, M7][((n - 1) % 4 + 4) % 4];
const TONIC = n => [8, 4, 0][((Math.floor((n - 2) / 4)) % 3 + 3) % 3]; // Ab, E, C

// Four-bar tunes over ii V I IV: [semitones above the tonic, beats], null rests.
const TUNES = [
  [[[5, 2], [4, 1]], [[2, 2], [-1, 1]], [[4, 3]], [[null, 1], [0, 1], [2, 1]]],
  [[[5, 1], [9, 1], [12, 1]], [[11, 2], [9, 1]], [[7, 3]], [[null, 1], [9, 1], [7, 1]]],
  [[[5, .5], [4, .5], [5, .5], [9, .5], [12, 1]], [[11, 1], [7, 1], [5, 1]], [[4, 2], [7, 1]], [[9, 1], [7, 1], [5, 1]]],
  [[[9, 2], [7, .5], [5, .5]], [[7, 2], [2, 1]], [[4, 1], [2, 1], [0, 1]], [[null, 1], [4, 1], [5, 1]]],
];
const ORDER = [0, 0, 1, 0, 3, 1, 2, 0, 1, 3, 0, 2];

// The samples come from a worker. Resolves to { name: [[midi, AudioBuffer], ...] }.
const fetchBank = () => new Promise((ok, no) => { const w = new Worker(new URL('./bank.js', import.meta.url), { type: 'module' }); w.onerror = no; w.onmessage = ({ data }) => { const wrap = d => { const b = new AudioBuffer({ length: d.length, sampleRate: SR, numberOfChannels: 1 }); b.copyToChannel(d, 0); return b; }; for (const k in data) data[k] = Array.isArray(data[k]) ? data[k].map(([m, d]) => [m, wrap(d)]) : wrap(data[k]); w.terminate(); ok(data); }; });

export function createAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx || !window.AudioBuffer) return null;
  let ac, bank, loading, master, bus, dry, roomIn, hallIn, wind, muted = false, tonicOct = 60, last = 76, voicing = [53, 57, 60, 64];
  const load = () => (loading ??= fetchBank().then(b => { bank = b; if (ac) breathe(); }));

  function start(given) {
    if (ac) { ac.resume(); return; }
    ac = given ?? new Ctx({ latencyHint: 'interactive' }); load();
    master = ac.createGain(); master.gain.value = muted ? 0 : .8; const comp = ac.createDynamicsCompressor(), lim = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = .008; comp.release.value = .25; lim.threshold.value = -4; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .12; comp.connect(lim).connect(master).connect(ac.destination);
    dry = ac.createGain(); dry.connect(comp);
    const ir = (sec, dark) => { const n = Math.floor(sec * ac.sampleRate), b = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += ((Math.random() * 2 - 1) - l) * (dark + (1 - dark) * (1 - t) ** 3 * .7); d[i] = l * (1 - t) ** 1.2 * 10 ** (-2.7 * t) * Math.min(1, i / 300); } } const v = ac.createConvolver(); v.buffer = b; return v; };
    roomIn = ac.createGain(); hallIn = ac.createGain(); const ho = ac.createGain(); ho.gain.value = 1.2; roomIn.connect(ir(1.3, .22)).connect(comp); hallIn.connect(ir(5, .10)).connect(ho).connect(comp);
    // Three ways into the mix: struck things, held things, and blows. How wet each is changes with the scale.
    const way = () => { const g = ac.createGain(), r = ac.createGain(), h = ac.createGain(); g.connect(dry); g.connect(r).connect(roomIn); g.connect(h).connect(hallIn); return { in: g, r: r.gain, h: h.gain }; }; bus = { struck: way(), held: way(), blow: way() }; bus.held.r.value = 0;
    if (bank) breathe();
  }
  function breathe() { const w = ac.createBufferSource(); w.buffer = bank.air; w.loop = true; const wf = ac.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 600; wind = ac.createGain(); wind.gain.value = 0; w.connect(wf).connect(wind).connect(dry); wind.connect(hallIn); w.start(); wind.f = wf; }
  const wetness = (room, hall, t) => { for (const [b, r, h] of [[bus.struck, room, hall], [bus.held, 0, hall * .7], [bus.blow, room, hall * .6]]) { b.r.setTargetAtTime(r, t, .3); b.h.setTargetAtTime(h, t, .3); } };

  function hit(buf, t, rate, gain, { pan = 0, lp = 0, stop = 0, attack = 0, release = .25, to = bus.struck } = {}) {
    if (gain < .003) return; const s = ac.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; const g = ac.createGain(); let o = s;
    if (lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = .4; o = o.connect(f); }
    if (attack) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); } else g.gain.setValueAtTime(gain, t);
    if (stop) { g.gain.setValueAtTime(gain, Math.max(t + attack, stop)); g.gain.setTargetAtTime(0, Math.max(t + attack, stop), release / 3); }
    o = o.connect(g); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); o = o.connect(p); } o.connect(to.in);
    if (attack) s.loop = true; s.start(t); if (stop) s.stop(Math.max(t + attack, stop) + release * 2);
  }
  const play = (set, m, t, gain, opt) => { let b = set[0]; for (const e of set) if (Math.abs(e[0] - m) < Math.abs(b[0] - m)) b = e; hit(b[1], t, 2 ** ((m - b[0]) / 12), gain, opt); };

  // One bar. n: which domino has just been hit, t: when, L: seconds until the next.
  function bar(n, t, L) {
    if (!bank || !bus) return;
    const beat = L / 3, root = ROOT(n), ch = CHORD(n), held = bus.held, wet = [ramp(n, [[1, .25], [14, .3], [26, .12], [40, 0]]), ramp(n, [[1, .02], [14, .10], [26, .30], [44, .62], [160, .62]])]; wetness(...wet, t);
    // how much of each instrument, by number
    const lv = {
      box: ramp(n, [[1, 1.0], [8, 1.1], [13, .8], [20, .45], [27, .2], [40, .25], [45, .65], [55, .3], [66, .2], [70, .6], [92, .55], [104, .3], [122, .2], [137, .6], [150, .35], [167, .15]]),
      piano: ramp(n, [[5, 0], [9, .35], [16, .8], [30, .75], [42, .3], [47, .25], [55, .6], [68, .65], [71, .2], [90, .4], [120, .55], [136, .5], [140, .25], [152, .5], [167, .7]]),
      str: ramp(n, [[17, 0], [23, .45], [36, .85], [42, .5], [47, .25], [55, .6], [66, .85], [69, .35], [84, .3], [104, .5], [120, .7], [131, 1.1], [138, .35], [150, .5], [162, 1.1], [167, 1.15]]),
      voice: ramp(n, [[36, 0], [44, .6], [54, .45], [66, .8], [70, .3], [90, .5], [112, .7], [131, 1], [139, .45], [154, .6], [167, 1.2]]),
      harp: ramp(n, [[8, 0], [14, .5], [24, .35], [38, .5], [48, .35], [60, .4], [74, .6], [98, .7], [125, .7], [134, .5], [146, .7], [160, .5], [167, .2]]),
      tune: ramp(n, [[1, 1.1], [14, 1], [167, 1]]), drum: ramp(n, [[13, 0], [20, .35], [34, .75], [43, .35], [52, .5], [66, .62], [70, .35], [100, .42], [131, .62], [139, .4], [156, .7], [167, 1]]),
    };
    // the domino itself: 5 mm of ivory is about F8. True pitch while there is any to hear, then lifted by octaves
    const size = 1.5 ** -(n - 1), real = 113 - 7 * (n - 1); let m = 24 + root; if (m < 29) m += 12;
    hit(bank.clack, t, clamp(size ** .62 * 2.4, .11, 2.4), ramp(n, [[1, .55], [12, .6], [30, .42], [45, .14], [60, .09]]), { to: bus.blow, pan: -.1, lp: n > 14 ? ramp(n, [[14, 6000], [30, 1700], [45, 700]]) : 0 });
    if (real > 28) play(real > 62 ? bank.box : bank.piano, real, t, ramp(n, [[1, .30], [6, .42], [13, .6]]));
    if (n > 9) { play(bank.piano, m + (m < 34 ? 12 : 0), t, .55 * lv.piano + .12, { pan: -.12 }); if (lv.str > .3) play(bank.str, m, t, .30 * lv.str, { attack: .05, stop: t + L * .96, release: .5, to: held }); }
    if (lv.drum > .02) hit(bank.boom, t, .92 + .16 * ((root % 5) / 5), .75 * lv.drum, { to: bus.blow });

    // inner voices move as little as they can
    const pcs = ch.map(c => (root + c) % 12), free = [...pcs]; voicing = voicing.map(v => { let best = 0, d = 99; free.forEach((p, i) => { const e = ((p - v) % 12 + 18) % 12 - 6; if (Math.abs(e) < Math.abs(d)) { d = e; best = i; } }); free.splice(best, 1); let q = v + d; if (q < 52) q += 12; if (q > 71) q -= 12; return q; }); const V = [...voicing].sort((a, b) => a - b);
    for (const b of [1, 2]) V.forEach((v, i) => { if (n > 4) { if (lv.piano > .05) play(bank.piano, v, t + b * beat + i * .006, lv.piano * (b === 1 ? .15 : .12), { pan: .1 + i * .06, stop: t + b * beat + beat * .9, release: .3 }); if (n < 27 || lv.box > .5) play(bank.box, v + 12, t + b * beat + i * .012, .055 * lv.box, { pan: .3 - i * .15 }); } });
    if (lv.str > .05) V.forEach((v, i) => play(bank.str, v, t, .085 * lv.str, { attack: Math.min(.22, beat * .6), stop: t + L, release: .55, pan: -.5 + i * .33, to: held }));
    if (lv.voice > .05) V.slice(1).forEach((v, i) => play(bank.voice, v + (v < 58 ? 12 : 0), t, .075 * lv.voice, { attack: .3, stop: t + L, release: .8, pan: .5 - i * .5, to: held }));
    if (lv.harp > .05) { const up = Math.floor(n / 4) % 2, A = [...V, ...V.map(v => v + 12)]; for (let i = 0; i < 6; i++) { const k = up ? i : 5 - i; play(bank.harp, A[k + 1] + (n > 88 ? 12 : 0), t + i * beat / 2, lv.harp * (.13 + .05 * (i === 0)), { pan: Math.sin(i * 1.7) * .6 }); } }

    // the tune
    if (n >= 2) {
      const q = n - 2, phrase = Math.floor(q / 4), T = TUNES[ORDER[phrase % ORDER.length]][q % 4], ton = TONIC(n);
      if (q % 4 === 0) { const first = T[0][0]; tonicOct = 0; let best = 999; for (let o = 48; o <= 84; o += 12) { const p = o + ton + first, c = Math.abs(p - last) + .55 * Math.abs(p - 77); if (c < best) { best = c; tonicOct = o; } } }
      let tt = t; for (const [deg, len] of T) { if (deg !== null) { const p = tonicOct + ton + deg; last = p; const e = len * beat, g = lv.tune;
        play(bank.box, p + (n < 40 ? 12 : 0), tt, .26 * g * lv.box * (.8 + .2 * len), { pan: .15 }); if (lv.piano > .2) { play(bank.piano, p, tt, .28 * g * lv.piano, { pan: .05 }); if (lv.piano > .6) play(bank.piano, p + 12, tt + .008, .10 * g * lv.piano, { pan: .1 }); }
        if (lv.str > .4) { play(bank.str, p, tt, .15 * g * lv.str, { attack: .07, stop: tt + e * .98, release: .35, pan: -.2, to: held }); if (lv.str > .85) play(bank.str, p + 12, tt, .07 * g * lv.str, { attack: .08, stop: tt + e * .98, release: .35, pan: .25, to: held }); }
        if (lv.voice > .5) play(bank.voice, p, tt, .10 * g * lv.voice, { attack: .14, stop: tt + e, release: .6, pan: .2, to: held }); } tt += len * beat; }
    }
    if (n === 66 || n === 131 || n === 55) for (let i = 0; i < 14; i++) play(bank.harp, V[i % 4] + 12 * Math.floor(i / 4), t - .0 + i * .035, .16, { pan: i / 7 - 1 });
  }

  return {
    load, start, bar,
    now: () => ac ? ac.currentTime : 0, ready: () => !!ac && !!bank && ac.state === 'running',
    // Going past quickly: just the notes. up counts the way home.
    pass(n, t, k = 1) { if (!bank || !bus) return; if (n % 6 === 0) wetness(.1, .35, t); const r = ROOT(n), x = (n % 24) / 24; for (let o = 0; o < 4; o++) { const m = 41 + r + o * 12, w = Math.exp(-(((m - (92 - x * 24)) / 13) ** 2)); play(bank.box, m, t, .16 * w * k, { pan: Math.sin(n) * .6 }); if (o < 3) play(bank.harp, m, t, .15 * w * k, { pan: -Math.sin(n) * .6 }); } if (n % 4 === 0) hit(bank.boom, t, 1.2, .16 * k); },
    knock(t, g = 1, deep = .5) { if (!bank || !bus) return; wetness(0, .8, t); hit(bank.boom, t, deep, .95 * g); hit(bank.clack, t, deep * .28, .7 * g, { lp: 900 }); hit(bank.piano[0][1], t, deep * 1.06, .5 * g); },
    // the chord that has been owed since No. 167
    home(t) { if (!bank || !bus) return; wetness(.3, .3, t); [36, 48, 55, 60, 64, 67, 72, 76, 79, 84, 88].forEach((m, i) => { play(i < 6 ? bank.piano : bank.box, m, t + i * .075, .20, { pan: i / 5 - 1 }); }); [48, 55, 64, 72].forEach((m, i) => play(bank.str, m, t, .07, { attack: 1.2, stop: t + 5, release: 3, pan: i / 2 - .7, to: bus.held })); },
    tick(t, g = 1) { if (!bank || !bus) return; wetness(.3, .1, t); hit(bank.clack, t, 2.4, .4 * g); play(bank.box, 101, t, .12 * g); },
    air(level, freq) { if (!wind) return; wind.gain.setTargetAtTime(level, ac.currentTime, .12); wind.f.frequency.setTargetAtTime(freq, ac.currentTime, .15); },
    duck(on) { if (!ac) return; dry.gain.setTargetAtTime(on ? .22 : 1, ac.currentTime, .12); },
    mute(v) { muted = v; if (ac) master.gain.setTargetAtTime(v ? 0 : .8, ac.currentTime, .05); }, muted: () => muted,
    sleep(v) { if (ac) v ? ac.suspend() : ac.resume(); },
  };
}
