// Plays whichever bands are on stage. The dance keeps the time: this only schedules notes a little ahead of its beat.
import { SCORE, STEPS } from './score.js';
import { RATE } from './synth.js';
const STEP = .125, AHEAD = .22, id = (i, m, l) => `${i} ${m} ${Math.max(.04, Math.round(l * STEP * 94) / 100)}`;

export class Band {
  constructor(clock) { this.clock = clock; this.on = []; this.notes = new Map(); this.queue = []; this.busy = false; this.buses = {}; this.quiet = false; this.next = 0; this.used = 0; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.ctx = new C(); c.resume?.();
    this.out = c.createGain(); this.out.gain.value = this.quiet ? 0 : .52; const lim = c.createDynamicsCompressor(); lim.threshold.value = -13; lim.ratio.value = 8; lim.knee.value = 8; lim.attack.value = .004; lim.release.value = .16; const end = c.createGain(); end.gain.value = .86; this.out.connect(lim); lim.connect(end); end.connect(c.destination);
    this.rooms = [null, [.7, 5200], [1.9, 4200], [3.6, 2400]].map(r => { if (!r) return null; const [t, f] = r, n = Math.ceil(t * c.sampleRate), b = c.createBuffer(2, n, c.sampleRate), v = c.createConvolver(); for (const ch of [0, 1]) { const d = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const s = i / c.sampleRate, k = Math.min(1, 6.283 * f * (.25 + .75 * Math.exp(-s * 3 / t)) / c.sampleRate); y += (Math.random() * 2 - 1 - y) * k; d[i] = y * Math.exp(-s * 6.9 / t) * Math.min(1, s / .006); } } v.buffer = b; v.connect(this.out); return v; });
    this.worker = new Worker(new URL('./synth.js', import.meta.url), { type: 'module' }); this.worker.onmessage = ({ data: [k, x] }) => { const b = c.createBuffer(1, x.length, RATE); b.copyToChannel(x, 0); this.notes.set(k, b); this.used += x.length * 4; this.busy = false; this.ask(); };
    document.addEventListener('visibilitychange', () => document.hidden ? c.suspend() : c.resume()); this.play(this.on);
  }
  stop() { this.ctx?.suspend(); }
  get playing() { return !!this.ctx && !this.quiet; }
  toggle() { if (!this.ctx) return this.start(); this.quiet = !this.quiet; this.out.gain.setTargetAtTime(this.quiet ? 0 : .52, this.ctx.currentTime, .05); }
  bus(k) {
    if (this.buses[k]) return this.buses[k]; const c = this.ctx, s = SCORE[k], g = c.createGain(), by = Array.from({ length: STEPS }, () => []); g.gain.value = 0; g.connect(this.out);
    if (s.room) { const w = c.createGain(); w.gain.value = s.wet; g.connect(w); w.connect(this.rooms[s.room]); } for (const n of s.notes) by[n[0]].push(n); return this.buses[k] = { g, by, pans: {}, s, from: 0 };
  }
  ask() { // one note at a time, so that a new picture can jump the queue
    if (this.busy) return; let n; while ((n = this.queue.shift())) if (!this.notes.has(n)) break; if (!n) return; this.busy = true; this.notes.set(n, null); const [i, m, l] = n.split(' '); this.worker.postMessage([n, i, +m, +l]);
  }
  play(keys) {
    this.on = keys; if (!this.ctx) return; this.sync(this.clock()); const c = this.ctx, t = c.currentTime, step = Math.ceil((this.clock() * 4 + .3) / 2) * 2, at = Math.max(t, this.time(step)), share = keys.length ** -.52;
    if (this.used > 6e7) { const keep = new Set(keys.flatMap(k => SCORE[k].notes.map(([, i, m, l]) => id(i, m, l)))); for (const [k, b] of this.notes) if (b && !keep.has(k)) { this.used -= b.length * 4; this.notes.delete(k); } }
    for (const k in this.buses) if (!keys.includes(k)) { const b = this.buses[k]; if (b.live) { b.live = false; b.g.gain.cancelScheduledValues(t); b.g.gain.setTargetAtTime(0, at, .035); } }
    for (const k of keys) { const b = this.bus(k); b.g.gain.cancelScheduledValues(t); b.g.gain.setTargetAtTime(b.s.gain * share, at - .01, .012); if (!b.live) { b.live = true; b.from = step; for (const l of b.by.flat()) if (l[3] >= 8 && l[0] < step % STEPS && l[0] + l[3] > step % STEPS + 1) this.note(b, l, step - (step % STEPS - l[0]), step); } }
    const pos = step % STEPS, want = keys.flatMap(k => SCORE[k].notes.map(n => [(n[0] - pos + STEPS) % STEPS, id(n[1], n[2], n[3])])).sort((a, b) => a[0] - b[0]).map(n => n[1]); this.queue = [...new Set(want)].filter(n => !this.notes.has(n)); this.ask();
  }
  time(step) { return step * STEP + this.base; }
  note(b, [s, i, m, l, g, pan], step, from = step) {
    const x = this.notes.get(id(i, m, l)), c = this.ctx; if (!x) return; const late = b.s.swing && s % 4 >= 2 ? (s % 4 === 2 ? .667 : .333) * STEP : 0, t = this.time(step) + late, src = c.createBufferSource(), v = c.createGain(), p = Math.round(pan * 5) / 5; src.buffer = x; v.gain.value = g; src.connect(v);
    if (p && c.createStereoPanner) { if (!b.pans[p]) { b.pans[p] = c.createStereoPanner(); b.pans[p].pan.value = p; b.pans[p].connect(b.g); } v.connect(b.pans[p]); } else v.connect(b.g); const skip = Math.max(0, this.time(from) - t); if (skip) src.start(t + skip, skip); else src.start(Math.max(c.currentTime, t)); src.onended = () => { src.disconnect(); v.disconnect(); };
  }
  sync(beat) { const c = this.ctx, base = c.currentTime - beat * .5 - Math.min(.12, c.outputLatency || 0); this.base = this.base === undefined || Math.abs(base - this.base) > .06 ? base : this.base + (base - this.base) * .03; }
  tick() {
    const c = this.ctx; if (!c || c.state !== 'running') return; const beat = this.clock(); this.sync(beat);
    const now = Math.floor(beat * 4), end = Math.floor((beat * .5 + AHEAD) / STEP); if (this.next < now || this.next > end + 8) this.next = now + 1; const many = this.on.length > 8;
    for (; this.next <= end; this.next++) this.on.forEach((k, n) => { const b = this.buses[k]; if (!b || this.next < b.from) return; for (const e of b.by[this.next % STEPS]) if (!many || e[6] === 't' || (e[6] === 'h' && n % 5 === 0)) this.note(b, e, this.next); });
  }
}
