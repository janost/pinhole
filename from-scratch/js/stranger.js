// Somebody else is drawing too. Their drawings were made by people all over the world, each in under twenty seconds, for a game called
// Quick, Draw! The stick repeats the movements of their hands, only faster.
import { PLANET } from './body.js';

const STEP = .04;   // seconds between two points in the file

export class Stranger {
  constructor(hand) { this.hand = hand; this.x = this.y = 0; this.down = false; this.busy = false; this.wait = 0; this.until = 0; this.left = []; this.part = null; this.made = 0; this.spot = Math.floor(Math.random() * 4); }
  async load(url) { this.all = await (await fetch(url)).json(); }
  hurry() { this.until = 0; this.last = -99; }
  away(now, seconds) { this.until = now + seconds; }
  pick() { if (!this.left.length) { this.left = this.all.map((_, i) => i).sort(() => Math.random() - .5); if (!this.made) this.left.sort((a, b) => (this.all[b].first ?? 0) - (this.all[a].first ?? 0) || Math.random() - .5); } return this.all[this.left.shift()]; }
  scale(f) { const p = this.part, g = this.to; if (p) for (const k of ['k', 'ox', 'oy', 'fx', 'fy']) p[k] *= f; if (g) for (const k of ['x', 'y', 'x0', 'y0']) g[k] *= f; }
  // Does what is next. Returns how much of the ground has been drawn, 0 to 1.
  move(now, dt, ground) {
    const { W, H, dpr, wide } = this.hand.room(); this.wait -= dt;
    if (ground < 1) {
      if (this.wait > 0) return ground; if (!this.began) { this.began = true; this.wait = .35; this.busy = true; this.x = W / 2; this.y = H * .1; return 0; }
      const next = Math.min(1, ground + dt / 1.7 * (.35 + 2.1 * Math.sin(Math.PI * Math.min(1, ground * .97 + .015)) ** .8 * .62)), a = next * Math.PI * 2, r = wide * PLANET; const x = W / 2 + Math.sin(a) * r, y = H / 2 - Math.cos(a) * r; this.hand.shed?.(x, y, Math.hypot(x - this.x, y - this.y), ground === 0); this.x = x; this.y = y; this.down = next < 1; if (next >= 1) this.wait = .25; return next;
    }
    if (!this.part) {
      // on the way out it leaves a star or two
      if (this.to) { const g = this.to; g.t += dt / g.time; const e = Math.min(1, g.t), q = e * e * (3 - 2 * e); this.x = g.x0 + (g.x - g.x0) * q; this.y = g.y0 + (g.y - g.y0) * q; if (e >= 1) { this.hand.star(g.x, g.y, Math.random()); this.to = null; this.wait = .1; } return 1; }
      if (this.wait > 0) return 1; if (this.pricks) { this.pricks--; const far = Math.min(W, H) * .46; let x, y, n = 0; do { x = W * (.04 + .92 * Math.random()); y = H * (.05 + .9 * Math.random()); } while (Math.hypot(x - W / 2, y - H / 2) < far && n++ < 40); this.to = { x0: this.x, y0: this.y, x, y, t: 0, time: Math.max(.15, Math.min(.5, Math.hypot(x - this.x, y - this.y) / (1700 * dpr))) }; return 1; }
      this.busy = false; if (now < this.until || !this.hand.ready(this.made)) return 1;
      const n = this.hand.count(); if (this.made && n >= 6 && now - this.last < 13) return 1; this.start(W, H); this.last = now; return 1;
    }
    const p = this.part; p.t += dt * p.speed;
    if (p.hop > 0) { p.hop -= dt; const k = Math.max(0, p.hop / p.hopTime), e = k * k * (3 - 2 * k), q = this.place(0); this.x = q[0] + (p.fx - q[0]) * e; this.y = q[1] + (p.fy - q[1]) * e; if (p.hop <= 0) { p.t = 0; this.down = true; p.drawing = this.hand.begin(q[0], q[1], 'somebody'); p.drawing.watch = p.watch; } return 1; }
    const s = p.d.s[p.n], end = (s.length / 2 - 1) * STEP, from = p.done, to = Math.min(end, p.t); for (let t = from; t < to;) { t = Math.min(to, t + STEP / 5); [this.x, this.y] = this.place(t); this.hand.draw(p.drawing, this.x, this.y); } p.done = to;
    if (p.t >= end) { this.down = false; p.n++; p.done = 0; if (p.n >= p.d.s.length) { this.hand.lift(p.drawing, .55); this.part = null; this.wait = .12; this.made++; this.pricks = 1 + Math.floor(Math.random() * 3); } else { this.hand.lift(p.drawing, 9); this.hop(); } }
    return 1;
  }
  start(W, H) {
    const d = this.pick(), tall = H > W, side = (tall ? Math.min(W * .42, H * .2) : Math.min(W * .24, H * .36)) * (.72 + .5 * Math.random()), spots = tall ? [[.27, .13], [.73, .87], [.73, .13], [.27, .87]] : [[.155, .3], [.845, .68], [.845, .3], [.155, .7]]; this.spot = (this.spot + 1) % 4; const [cx, cy] = spots[this.spot];
    let w = 0, h = 0, n = 0; for (const s of d.s) { n += s.length / 2; for (let i = 0; i < s.length; i += 2) { w = Math.max(w, s[i]); h = Math.max(h, s[i + 1]); } } const k = side / 255;
    this.busy = true; this.part = { d, n: 0, t: 0, done: 0, k, ox: W * cx - w * k / 2, oy: H * cy - h * k / 2, speed: Math.max(1, n * STEP / 2.3), watch: this.made % 3 === 0 }; if (!this.x) this.x = W / 2; this.hop(.5);
  }
  hop(least = 0) { const p = this.part, q = this.place(0); p.fx = this.x; p.fy = this.y; p.hopTime = p.hop = Math.max(least, Math.min(.42, .1 + Math.hypot(q[0] - this.x, q[1] - this.y) / 1500)); }
  // Where the hand was at a time, along a smooth curve through the points.
  place(t) {
    const p = this.part, s = p.d.s[p.n], n = s.length / 2, f = Math.max(0, Math.min(n - 1, t / STEP)), i = Math.min(n - 2, Math.floor(f)), u = f - i, g = (k, c) => s[2 * Math.max(0, Math.min(n - 1, k)) + c];
    return [0, 1].map(c => { const a = g(i - 1, c), b = g(i, c), d = g(i + 1, c), e = g(i + 2, c); return (c ? p.oy : p.ox) + p.k * (b + .5 * u * (d - a + u * (2 * a - 5 * b + 4 * d - e + u * (3 * (b - d) + e - a)))); });
  }
}
