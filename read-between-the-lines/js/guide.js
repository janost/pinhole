// What the picture does when nobody touches it: from the first sentence out to the whole book, and then after the whale.
import { min, max, clamp, sin, cos, PI } from './gl.js';
const PASSAGES = ['the whiteness of the whale that above all things appalled me', 'Moby Dick moved on, still withholding from sight', 'the living whale, in his full majesty', 'Consider the subtleness of the sea', 'sweet mystery about this sea', 'the invisible spheres were formed in fright', 'God keep me from ever completing anything'];

export class Guide {
  constructor(view, whale, book, pool, seek) { Object.assign(this, { view, whale, book, pool, seek, on: true, i: -1, t: 0, tour: 0 }); }
  get whole() { const s = this.book, v = this.view; return { x: s.wide / 2, y: v.middle, z: v.least, tilt: v.lean(v.least) }; }
  /** Pixels per em at which the whale fits the screen. */
  get close() { const v = this.view; return Math.log2(max(v.w / 150, min(v.w / 112, v.h / 70))); }
  at(x, y, z, tilt = this.view.lean(z)) { return { x, y, z, tilt }; }
  begin(still) {
    const { view: v, book: b, whale: w } = this, head = b.heads.find(h => h.title.startsWith('Chapter 1.')), [c, r] = b.slot(head.line), z = v.reading, here = this.at(c * b.pitch + b.measure / 2, r * b.lead - 1 + v.h / 2 ** z * .3, z, 0);
    if (still) { this.on = false; w.gentle = true; Object.assign(v.at, this.whole); Object.assign(v.to, v.at); } else Object.assign(v.at, here); w.x = b.wide * .74; w.y = b.high * .5; w.way = -2.9; w.goal = [b.wide * .45, b.high * .42]; w.left = 60;
    if (still) return; this.plan = [{ to: () => here, secs: .01, stay: 3.4 }, { to: () => this.whole, secs: 13, stay: 4.5 }, ...this.round()]; this.go(0);
  }
  round() {
    const { view: v, whale: w, book: b } = this, line = PASSAGES[this.tour++ % PASSAGES.length]; let leap = null, spot = null, sent = false;
    return [
      { before: () => { if (w.mood !== 'cruise' && w.mood !== 'rest') { w.up = null; w.z = -14; w.become('cruise', 4); } w.left = w.t + (w.mood === 'rest' ? 13 : 4); }, to: () => { const u = w.up && !w.up.kind ? w.up : null; return u ? this.at(u.x, u.y - v.h / 2 ** this.close * .1, this.close + .25) : this.at(w.x, w.y, this.close); }, secs: 8, until: () => w.mood === 'deep', stay: 40 },
      { before: () => { spot = this.seek(line); w.leap = false; }, to: () => this.at(spot.x, spot.y, v.reading), secs: 9, stay: 17, during: () => { if (!sent) { sent = true; w.call(spot.x, spot.y - 2); } } },
      { to: () => this.at(this.pool[0], this.pool[1], Math.log2(min(v.w / 62, v.h / 46))), secs: 9, stay: 13 },
      { before: () => { leap = [b.wide * (.4 + .35 * Math.random()), b.high * (.35 + .3 * Math.random())]; w.up = null; w.become('deep', 99); }, to: () => this.at(leap[0] + 14, leap[1] - 20, this.close - .3), secs: 8, stay: 11, during: t => { if (t > 1.2 && w.mood === 'deep') { w.way = -.25; w.breach(...leap); } } },
      { to: () => this.whole, secs: 9, stay: 9 }
    ];
  }
  go(i) { if (i >= this.plan.length) { this.plan = this.round(); i = 0; } this.i = i; this.t = 0; this.from = { ...this.view.at }; this.plan[i].before?.(); }
  resume() { this.on = true; this.plan = this.round(); this.go(0); }
  /** Goes to one place and then stops. */
  visit(to, secs) { this.on = true; this.last = true; this.plan = [{ to: () => to, secs, stay: 0 }]; this.go(0); }
  stop() { if (!this.on) return; this.on = this.last = false; const { view: v, whale: w } = this; Object.assign(v.to, v.at); v.pin = null; if (w.mood === 'deep') w.left = min(w.left, w.t + 6); }
  step(dt) {
    const s = this.plan[this.i], v = this.view; this.t += dt; const u = clamp(this.t / s.secs), to = s.to(); to.z = clamp(to.z, v.least, v.most); Object.assign(v.at, u < 1 ? v.between(this.from, to, u) : this.lag(to, dt)); const over = this.t - s.secs; if (over > 0) { s.during?.(over); if (over > s.stay || s.until?.()) this.last ? this.stop() : this.go(this.i + 1); }
  }
  lag(to, dt) { const a = this.view.at, k = 1 - Math.exp(-1.6 * dt), o = {}; for (const q in to) o[q] = a[q] + (to[q] - a[q]) * k; return o; }
}
