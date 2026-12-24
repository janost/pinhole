// The camera can fall into a window for ever. As soon as one window fills the screen, that window is taken for the desktop, which is what it shows anyway,
// and the count starts again. Climbing out works the same way round.

import { ONE, mul, inv, det, at, size, log, step } from './affine.js';
import { BAR } from './render.js';

const ZERO = [0, 0, 0, 0, 0, 0], FLIP = [-1, 0, 0, 1, 0, 0];
const lerp = (m, n, k) => m.map((v, i) => v + (n[i] - v) * k);

export class Camera {
  constructor(world) { this.w = world; this.speed = ZERO.slice(); this.aim = []; this.pull = 0; this.at = [0, 0]; this.mode = 'rest'; this.slow = 1; this.pace = 0; this.trail = []; this.deep = 0; this.rate = 0; }

  /** The window at a point of the view: its address from the root, its map, and which part of it is there. */
  probe(x, y, reachPx = 0, smallest = .06) {
    const w = this.w, reach = w.reach * 1.02, half = [w.wide, 1]; let work = 1200; // enough to find anything, and never so much that the picture stops
    const look = (M, depth, path) => {
      if (depth < 90) for (let j = w.order.length - 1; j >= 0; j--) {
        const n = w.order[j], m = mul(M, w.map(n, depth)), k = size(m); if (--work < 0) return null; if (k < smallest || Math.hypot(m[4] - x, m[5] - y) > reach * Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3])) + reachPx) continue;
        const inner = look(m, depth + 1, [...path, n]); if (inner) return inner;
        const [u, v] = at(inv(m), x, y), eu = reachPx / Math.hypot(m[0], m[1]), ev = reachPx / Math.hypot(m[2], m[3]);
        if (Math.abs(u) > half[0] + eu || v > 1 + ev || v < -1 - BAR - ev) continue;
        const sx = Math.sign(u), left = Math.abs(u) > half[0] - eu, low = v > 1 - ev, high = v < -1 - BAR + ev; let part = null;
        if (left && (low || high)) part = { name: 'corner', x: sx, y: low ? 1 : -1 };
        else if (v < -1) part = { name: 'bar' }; else if (left) part = { name: 'side', x: sx, y: 0 }; else if (low) part = { name: 'side', x: 0, y: 1 }; else if (w.hole < .5) part = { name: 'paper' };
        if (part) return { path: [...path, n], map: m, above: M, part, u, v };
      }
      return null;
    };
    const found = look(w.view, 0, []); if (found) return found;
    const [u, v] = at(inv(w.view), x, y); return { path: [], map: w.view, above: null, part: { name: 'paper' }, u, v };
  }

  /** Whether a window is fit to travel through: not opening, closing, or turning over. */
  sound(n) { const w = this.w, s = w.slots[n]; if (!s || s.closing) return false; const m = w.map(n), k = Math.hypot(m[0], m[1]) / Math.hypot(m[2], m[3]); return k > .7 && k < 1.4 && size(m) > .06; }

  /** The map of the window at an address, or null if there is no way through any more. */
  follow(path) { const w = this.w; let m = w.view; for (let k = 0; k < path.length; k++) { if (!this.sound(path[k])) return null; m = mul(m, w.map(path[k], k)); } return m; }

  /** Looks at a few places in the view, or in one window in it, and picks a window to fall into: small, in plain sight, and not too far round. */
  pick(inside) {
    const w = this.w, seen = new Map(), starts = path => (x, y) => { const p = this.probe(x, y, 0, .04).path; return path.every((n, k) => p[k] === n); };
    for (let n = 0; n < 16; n++) {
      const u = (Math.random() * 1.7 - .85) * w.wide, v = Math.random() * 1.7 - .85, [x, y] = inside ? at(inside, u, v) : [u, v]; if (Math.abs(x) > w.wide || Math.abs(y) > 1) continue;
      const path = this.probe(x, y, 0, .04).path; let m = w.view;
      path.forEach((slot, k) => {
        m = mul(m, w.map(slot, k)); const s = size(m), key = path.slice(0, k + 1).join(); if (!path.slice(0, k + 1).every(n => this.sound(n)) || s > .5 || s < .05 || seen.has(key)) return;
        const turn = Math.abs(Math.atan2(m[1], m[0] * Math.sign(det(m)))); if (turn < 2.3) seen.set(key, { path: path.slice(0, k + 1), m, cost: (det(m) < 0 ? 9 : 0) + turn / -Math.log(s) + .25 * Math.hypot(m[4] / w.wide, m[5]) + .5 * Math.random() });
      });
    }
    for (const c of [...seen.values()].sort((a, b) => a.cost - b.cost).slice(0, 4)) { const ok = starts(c.path); if ([[0, 0], [-.5, -.4], [.5, -.4], [.5, .5], [-.5, .5]].filter(([u, v]) => ok(...at(c.m, u * w.wide, v))).length >= 4) return c.path; }
    return null;
  }

  /** Whether a window, or anything on it, can be seen in the view. */
  touches(m, depth = 0, work = { left: 400 }) {
    if (--work.left < 0) return true; const w = this.w, W = w.wide, far = Math.hypot(Math.max(0, Math.abs(m[4]) - W), Math.max(0, Math.abs(m[5]) - 1)); if (far > w.reach * Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]))) return false; if (depth > 5) return true;
    const mine = [[-W, -1 - BAR], [W, -1 - BAR], [W, 1], [-W, 1]], c = mine.map(([x, y]) => at(m, x, y)), back = inv(m), v = [[-W, -1], [W, -1], [W, 1], [-W, 1]].map(([x, y]) => at(back, x, y));
    const apart = (p, lo, hi, e) => p.every(q => q[e] < lo) || p.every(q => q[e] > hi);
    if (!(apart(c, -W, W, 0) || apart(c, -1, 1, 1) || apart(v, -W, W, 0) || apart(v, -1 - BAR, 1, 1))) return true;
    return w.order.some(n => this.touches(mul(m, w.map(n, depth)), depth + 1, work));
  }

  /** Starts to fall, or goes on falling. The picture grows by a factor e every 1 / pace seconds. */
  fall(pace) { if (this.mode !== 'fall') { this.mode = 'fall'; this.aim = []; } this.pace = pace; }
  /** Whether the view is the desktop, neat and square. */
  get home() { return this.mode === 'rest' && Math.hypot(...this.w.view.map((v, n) => v - ONE[n])) < .04; }
  rest(slow = 1) { if (this.mode !== 'rest') this.focus = null; this.mode = 'rest'; this.slow = slow; }
  /** The visitor zooms. Positive goes in. */
  zoom(amount, x, y) { this.mode = 'user'; this.pull += amount * 7; this.at = [x, y]; this.idle = 0; }
  move(m) { this.mode = 'user'; this.idle = 0; this.w.view = mul(m, this.w.view); this.settle(); }

  tick(dt) {
    const w = this.w, before = size(w.view); dt = Math.min(dt, .05); let want = ZERO, soft = 1.6;
    if (this.mode === 'fall') {
      // It heads for a window that it can see, and looks round for the next one, somewhere inside that one, before it gets there.
      let m = this.follow(this.aim), left = m ? -Math.log(size(m)) : 0; this.check = (this.check ?? 0) - dt;
      if (m && this.aim.length && this.check < 0) { this.check = .4; const p = this.probe(m[4], m[5], 0, .04).path; if (Math.abs(m[4]) < w.wide && Math.abs(m[5]) < 1 && !this.aim.every((n, k) => p[k] === n)) m = null; }
      if (!m || !this.aim.length || left < .45) { this.aim = (m && this.aim.length && this.pick(m)) || this.pick() || []; m = this.follow(this.aim); left = m ? -Math.log(size(m)) : 0; if (!this.aim.length) want = [-this.pace, 0, 0, -this.pace, 0, 0]; }
      if (m && this.aim.length) { const g = log(det(m) < 0 ? mul(m, FLIP) : m), k = g && Math.min(this.pace / Math.max(.05, left), .5 / (Math.abs(g[1] - g[2]) / 2 + 1e-6)); if (g) want = g.map(v => -v * k); }
    } else if (this.mode === 'user') {
      const z = Math.exp(this.pull * dt); this.pull *= Math.exp(-7 * dt); w.view = mul([z, 0, 0, z, this.at[0] * (1 - z), this.at[1] * (1 - z)], w.view); soft = 9;
    } else {
      // the nearest window becomes the desktop
      if (this.focus?.some(n => !this.sound(n))) this.focus = null; this.focus ??= this.nearest(); let m = w.view; this.focus.forEach((n, d) => { m = mul(m, w.map(n, d)); });
      const end = det(m) < 0 ? FLIP : ONE, g = log(mul(m, end)), k = 1 - Math.exp(-dt * 2.6 / this.slow);
      this.landed = !!g && Math.hypot(...g) < .06; w.view = mul(g ? step(g, -k) : mul(lerp(m, end, k), inv(m)), w.view);
    }
    if (this.mode !== 'rest') this.landed = false; const k = 1 - Math.exp(-dt * soft); this.speed = this.speed.map((v, n) => v + (want[n] - v) * k);
    if (this.mode !== 'rest' || this.speed.some(v => Math.abs(v) > 1e-4)) w.view = mul(step(this.speed, dt), w.view);
    if (this.mode !== 'rest') this.straighten(Math.min(1, dt * 1.6));
    if (dt) this.rate = Math.log(size(w.view) / before) / dt; this.settle();
  }

  /** Takes the stretch out of the view, bit by bit, and leaves its size, its turn and what is in the middle. */
  straighten(k) {
    const w = this.w, [a, b, c, d] = w.view, f = det(w.view) < 0 ? -1 : 1, p = (a + f * d) / 2, q = (b - f * c) / 2, middle = at(inv(w.view), 0, 0), v = [a + (p - a) * k, b + (q - b) * k, c + (-f * q - c) * k, d + (f * p - d) * k, 0, 0]; if (Math.abs(det(v)) < 1e-9) return;
    const [x, y] = at(v, ...middle); v[4] = -x; v[5] = -y; w.view = v;
  }

  /** The window that is nearest to being the whole screen, among those that can be seen in the middle of it. */
  nearest() {
    const w = this.w, { path } = this.probe(0, 0, 0, .3); let m = w.view, best = { cost: Infinity, path: [] };
    for (let k = 0; k <= path.length && (!k || this.sound(path[k - 1])); k++) { if (k) m = mul(m, w.map(path[k - 1], k - 1)); const g = log(det(m) < 0 ? mul(m, FLIP) : m), cost = (g ? Math.hypot(...g) : 9) + (det(m) < 0 ? 5 : 0); if (cost < best.cost)                   // the right way round, if possible
        best = { cost, path: path.slice(0, k) }; }
    return best.path;
  }

  /** Takes the window that fills the screen for the desktop, or puts the desktop back into a window when there is room round it. */
  settle() {
    const w = this.w, out = m => { const k = inv(m); return Math.max(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => { const [u, v] = at(k, x * w.wide, y); return Math.max(Math.abs(u) / w.wide, Math.abs(v)); })); }, covers = (m, slack = 1e-6) => out(m) <= 1 + slack; // how far the corners of the screen reach, where 1 is the edge of the paper
    const enter = n => { this.trail.push(n); if (this.trail.length > 60) this.trail.shift(); w.view = mul(w.view, w.map(n)); w.hue += w.slots[n].step; w.lead += 1; this.deep++; w.look(); };
    if (this.landed && this.focus?.length) { this.focus.forEach(enter); this.focus = []; this.aim = []; return; }             // all the way at once: the windows in between may lie askew
    for (let guard = 0; guard < 4 && size(w.view) > 1.02; guard++) {
      const fit = w.order.filter(n => this.sound(n)), first = this.aim[0], n = first !== undefined && fit.includes(first) && covers(mul(w.view, w.map(first))) ? first : [...fit].reverse().find(n => covers(mul(w.view, w.map(n)))); if (n === undefined) break;
      if (size(w.view) < 300 && (w.hole > .02 || w.order.slice(w.order.indexOf(n) + 1).some(j => this.touches(mul(w.view, w.map(j)), 1)))) break;
      enter(n); if (this.aim[0] === n) this.aim.shift(); else this.aim = []; if (this.focus?.[0] === n) this.focus = this.focus.slice(1); else this.focus = null;
    }
    for (let guard = 0; guard < 8 && w.windows.length && !covers(w.view, this.mode === 'rest' ? .2 : 1e-6); guard++) {
      if (this.mode === 'rest' && size(w.view) > .97 && w.hole > .5) break;
      // into the window we came from, if that helps, or else into the one that gives the most room; if none does, the paper simply goes on past its edge
      const best = { n: undefined, out: out(w.view) - 1e-6 }; const last = this.trail.pop(); for (const n of w.windows) if (this.sound(n)) { const o = out(mul(w.view, inv(w.map(n)))); if (o < best.out && (best.n !== last || last === undefined)) { best.n = n; best.out = n === last ? -1 : o; } }
      const n = best.n; if (n === undefined) break; const m = w.map(n); w.view = mul(w.view, inv(m)); w.hue -= w.slots[n].step; w.lead -= 1; this.deep--; this.aim = this.mode === 'fall' ? [n, ...this.aim] : []; if (this.focus) this.focus = [n, ...this.focus]; w.look();
    }
  }
}
