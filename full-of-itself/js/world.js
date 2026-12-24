// The desktop and the windows on it. There is only one desktop. Each window holds a picture of all of it, so a window is no more than a shrinking map of the
// plane, and what you see is every product of those maps, down to the size of a few pixels.

import { BAR, LARGE } from './render.js';
import { ONE } from './affine.js';

export const MOST = 9;                          // windows on the desktop
export const LAG = .032;                        // s: a window shows the desktop as it was this long ago, so a movement runs down into the depth
const DEEP = 200, PAST = 512, CAP = 170000, MANY = 75000;
const FIELDS = ['x', 'y', 'r', 's', 'k', 'm', 'l'];  // place, angle, scale, stretch, mirror (1, or -1 turned over), and how far it is open, like an eyelid

/** A window as a map from the whole desktop to the place of the window on it. */
export const matrix = w => { const c = Math.cos(w.r), s = Math.sin(w.r), p = w.s * w.k * w.m, q = w.s / w.k * w.l; return [c * p, s * p, -s * q, c * q, w.x, w.y]; };

export class World {
  constructor() {
    this.slots = Array(MOST).fill(null); this.order = [];    // order: slots from the bottom of the pile to the top
    this.wide = 1.6; this.time = 0; this.head = 0; this.kept = 0;
    this.maps = new Float64Array(PAST * MOST * 6); this.times = new Float64Array(PAST); this.hands = new Float64Array(PAST * 3); this.hand = [0, 0, 0];
    this.now = new Float64Array(DEEP * MOST * 6); this.handAt = new Float32Array(96 * 3); this.reach = 2;
    this.view = ONE.slice(); this.hue = 0; this.lead = 0; this.thr = 3; this.large = LARGE; this.sway = 0; this.count = 0;
    this.hole = 0; this.frame = 1; this.finest = 2; this.effort = 1;
  }

  open(w) {
    const slot = this.slots.indexOf(null); if (slot < 0) return -1;
    const full = { x: 0, y: 0, r: 0, s: .4, k: 1, m: 1, l: 1, step: .11, ...w }; this.slots[slot] = { ...full, now: { ...full, s: .004 }, v: Object.fromEntries(FIELDS.map(f => [f, 0])), pace: 7, seed: slot * 2.4, closing: false }; this.order.push(slot); return slot;
  }
  close(slot) { const w = this.slots[slot]; if (w && !w.closing) { w.closing = true; w.s = .0001; w.pace = 9; } }
  raise(slot) { this.order.push(...this.order.splice(this.order.indexOf(slot), 1)); }
  get windows() { return this.order.filter(n => !this.slots[n].closing); }

  /** Moves everything on by dt and remembers where it was. */
  tick(dt, time) {
    this.time = time;
    for (const n of [...this.order]) {
      const w = this.slots[n];
      for (const f of FIELDS) { const k = w.pace, h = Math.min(dt, .05); if (w.held) { w.v[f] = 0; w.now[f] = w[f]; continue; } const g = k * 2 * (f === 's' ? .82 : .92); w.v[f] += ((w[f] - w.now[f]) * k * k - g * w.v[f]) * h; w.now[f] += w.v[f] * h; }
      if (w.closing && w.now.s < .012) { this.slots[n] = null; this.order.splice(this.order.indexOf(n), 1); }
    }
    const h = this.head = (this.head + 1) % PAST; this.kept = Math.min(PAST, this.kept + 1); this.times[h] = time; this.hands.set(this.hand, h * 3);
    for (let n = 0; n < MOST; n++) {
      const w = this.slots[n], o = (h * MOST + n) * 6; if (!w) { this.maps.fill(0, o, o + 6); continue; }
      const calm = w.held ? 0 : this.sway * Math.min(1, w.now.s * 4), s = w.seed;
      this.maps.set(matrix({ ...w.now, s: Math.max(1e-3, Math.min(.975, w.now.s)), r: w.now.r + calm * (Math.sin(time * .53 + s) + .5 * Math.sin(time * .91 + s * 2.1)), x: w.now.x + calm * .3 * Math.sin(time * .41 + s * 1.7), y: w.now.y + calm * .3 * Math.cos(time * .37 + s * 1.3) }), o);
    }
    this.lead += (0 - this.lead) * Math.min(1, dt * 1.5);
    this.look();
  }

  /** Where every window was, as seen at each depth. */
  look() {
    let k = 0, i = this.head; const older = () => (i - 1 + PAST) % PAST; let far = 0;
    for (let d = 0; d < DEEP; d++) {
      const t = this.time - Math.max(0, d + this.lead) * LAG; while (k < this.kept - 2 && this.times[older()] > t) { i = older(); k++; }
      const j = this.kept > 1 ? older() : i, span = this.times[i] - this.times[j], f = span > 0 ? Math.max(0, Math.min(1, (t - this.times[j]) / span)) : 1;
      for (let n = 0; n < MOST; n++) for (let e = 0, a = (i * MOST + n) * 6, b = (j * MOST + n) * 6, o = (d * MOST + n) * 6; e < 6; e++) this.now[o + e] = this.maps[b + e] + (this.maps[a + e] - this.maps[b + e]) * f;
      if (d < 96) for (let e = 0; e < 3; e++) this.handAt[d * 3 + e] = this.hands[j * 3 + e] + (this.hands[i * 3 + e] - this.hands[j * 3 + e]) * f;
      if (d < 40) for (const n of this.order) { const o = (d * MOST + n) * 6, s = Math.max(Math.hypot(this.now[o], this.now[o + 1]), Math.hypot(this.now[o + 2], this.now[o + 3])); far = Math.max(far, Math.hypot(this.now[o + 4], this.now[o + 5]) / Math.max(.02, 1 - s)); }
    }
    this.reach = Math.max(Math.hypot(this.wide, 1 + BAR), Math.min(far, 60));
  }
  map(slot, depth = 0) { const o = (depth * MOST + slot) * 6; return Array.from(this.now.subarray(o, o + 6)); }

  /** Lists every window that can be seen for the renderer, from the front to the back, but the small ones from the back to the front. */
  list(width, height) {
    const { ram, view: v, thr, large } = this, half = height / 2; ram.maps.set(this.now); ram.view.set([v[0] * half, v[1] * half, v[2] * half, v[3] * half, v[4] * half + width / 2, v[5] * half + height / 2]);
    ram.order.set(this.order); this.slots.forEach((w, n) => { ram.steps[n] = w ? w.step : 0; });
    this.walk(this.order.length, width, height, this.wide, BAR, this.reach * 1.02, thr, large, this.hole < .001, this.hole > .5 && this.frame < .01, this.hue);
    const [count, big, small, arrows, p0, p1, p2] = ram.counts; this.count = count;
    this.large = big > 9000 ? Math.min(30, large * 1.06) : big < 6500 ? Math.max(LARGE, large * .99) : large;
    const many = MANY * this.effort * (this.hole > .001 ? .7 : 1); this.thr = count > many * 1.25 ? Math.min(16, thr * 1.12) : count < many ? Math.max(this.finest, thr * .985) : thr;
    return { big: ram.big.subarray(0, big * 10), small: ram.small.subarray(small * 8), inked: [ram.pen0.subarray(0, p0 * 10), ram.pen1.subarray(0, p1 * 10), ram.pen2.subarray(0, p2 * 10)], hands: ram.arrows.subarray(0, arrows * 10) };
  }

  /** The walk itself is compiled from workshop/walk.c. */
  async load(bytes) {
    const { walk, at, memory } = (await WebAssembly.instantiate(await bytes)).instance.exports, far = { maps: DEEP * MOST * 6, view: 6, steps: MOST, order: MOST, big: 160000, small: CAP * 8, arrows: 160000, pen0: 4000, pen1: 40000, pen2: 160000, counts: 8 };
    this.walk = walk; this.ram = Object.fromEntries(Object.entries(far).map(([name, size], n) => [name, new (n < 3 ? Float64Array : name === 'order' || name === 'counts' ? Int32Array : Float32Array)(memory.buffer, at(n), size)])); return this;
  }
}
