// What the people on the other side do. They cannot see anything: all they know is where the pins are being touched, drawn on or knocked on.
// Lengths are in decimetres on the wall, times in seconds.
import { B, q, v, rest, write, warm } from './people.js';
import { measure, solve, hand, part, lay, HANDS, mixHand } from './body.js';
import * as moves from './moves.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = x => (x = clamp(x, 0, 1), x * x * (3 - 2 * x)), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
const wander = (t, s) => Math.sin(t * .9 + s) * .5 + Math.sin(t * 1.7 + s * 2.3) * .3 + Math.sin(t * .37 + s * 5.1) * .6;

class Spring { constructor(p) { this.p = p; this.v = 0; } to(x, f, dt, damp = 1) { const w = f * 6.283; for (let n = Math.ceil(dt * f * 4) || 1, h = dt / n; n--;) { this.v += (w * w * (x - this.p) - 2 * damp * w * this.v) * h; this.p += this.v * h; } return this.p; } }

// Things they draw of their own accord, in a box of about 2 by 2
const arc = (x, y, r, a, b, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * Math.PI / 180; return [x + r * Math.cos(t), y + r * Math.sin(t)]; });
const DOODLES = [
  [Array.from({ length: 49 }, (_, i) => { const t = i / 48 * Math.PI * 2; return [1.05 * Math.sin(t) ** 3, .1 + .82 * Math.cos(t) - .33 * Math.cos(2 * t) - .13 * Math.cos(3 * t) - .06 * Math.cos(4 * t)]; })],
  [arc(0, 0, 1, 90, 450, 48), arc(-.36, .3, .07, 0, 360, 8), arc(.36, .3, .07, 0, 360, 8), arc(0, -.02, .58, 205, 335, 18)],
  [Array.from({ length: 80 }, (_, i) => { const t = i / 79 * Math.PI * 6.5, r = .06 + t * .047; return [r * Math.cos(t), r * Math.sin(t)]; })],
  [[[-.8, -.9], [-.8, .2], [0, .95], [.8, .2], [.8, -.9], [-.8, -.9]], [[-.2, -.9], [-.2, -.25], [.22, -.25], [.22, -.9]]],
  [Array.from({ length: 6 }, (_, i) => { const t = (90 + i * 144) * Math.PI / 180; return [Math.cos(t), Math.sin(t)]; })],
];
const SHAVE = [0, .5, .75, 1, 1.5], BITS = [2.5, 3];   // shave and a haircut, two bits, in units of .56 s

export class Mind {
  constructor(size) {
    this.t = 0; this.people = B.people; this.grown = B.people.filter(p => p !== 'child'); this.m = Object.fromEntries(B.people.map(p => [p, measure(p)])); this.order = [...B.people].sort(() => Math.random() - .5);
    this.pose = rest(B.people[0]); this.spare = rest(B.people[0]); this.resize(size); this.arrive(this.order[0]);
    this.mode = 'greet'; this.since = 0; this.quiet = 0; this.bond = 0; this.taps = []; this.strokes = []; this.rings = []; this.beats = []; this.events = []; this.others = []; this.bodies = []; this.used = {}; this.excite = 0; this.word = 0;
  }
  resize(size) {
    this.size = size; this.S = Math.min(size[1] / 3.2, size[0] / 2.35); this.W = size[0] / this.S; this.H = size[1] / this.S; this.narrow = this.W < 4.3; this.others = [];
    const w = this.W / 2, y = this.H * (this.narrow ? .72 : .5); this.home = [w, y];
  }
  /** Somebody (else) steps up to the wall. */
  arrive(name, hidden = false) {
    this.name = name; this.me = this.m[name]; const [x, y] = this.home, z = hidden ? -1.2 : .95, h = this.narrow ? [[x + .3, y - 2.35], [x - .3, y - 2.35]] : [[x + 1.85, this.H * .47], [x - 1.85, this.H * .47]];
    this.face = [x, y, z].map(p => new Spring(p)); this.look = [0, 0, 0].map(p => new Spring(p)); this.units = { blink: 1, open: 0, smile: .15, purse: 0, browUp: 0, browIn: 0, browDown: 0 }; this.blinkAt = 3;
    this.hands = [0, 1].map(k => ({ k, x: new Spring(h[k][0]), y: new Spring(h[k][1]), z: new Spring(hidden || (this.narrow && k === 0) ? -.9 : .08), roll: new Spring(k ? -.12 : .12), tip: new Spring(0), shape: mixHand(HANDS.palm, HANDS.palm, 0), what: 'palm' }));
  }
  go(mode) { this.mode = mode; this.since = 0; this.step = 0; }
  say(e) { this.events.push(e); }   // for the sound

  // ---- what they feel -------------------------------------------------------------------------------------------------
  /** touches: [{ x, y, down }] in decimetres. The first one is the one that counts. */
  feel(touches, dt) {
    const p = touches[0]; this.touch = p || null; this.touches = touches;
    if (p) { const l = this.last || p, s = Math.hypot(p.x - l.x, p.y - l.y) / Math.max(dt, .004); this.speed = (this.speed || 0) + (s - (this.speed || 0)) * Math.min(1, dt * 10); this.last = { x: p.x, y: p.y }; this.quiet = s > .05 || p.down ? 0 : this.quiet + dt; }
    else { this.speed = 0; this.quiet += dt; }
  }
  tap(x, y) {
    this.taps.push({ t: this.t, x, y }); this.quiet = 0; this.rings.push({ x, y, t: this.t, a: 7 }); this.excite = Math.min(1, this.excite + .3); this.used.knock = true; this.flinch = this.t; this.say({ kind: 'tap', x: x / this.W });
    this.drum = (this.drum || []).filter(a => this.t - a < 5); this.drum.push(this.t);
    if (this.drum.length > 3 && this.mode !== 'knock') { this.come(x, y); if (!['dance', 'parade'].includes(this.mode)) this.go('dance'); }
    if (this.mode === 'knock' && this.asked) { this.taps = this.taps.filter(a => a.t > this.asked); if (this.taps.length >= 2) { this.taps = []; this.asked = 0; this.go('glad'); } }
  }
  /** Somebody comes dancing out of the place where you knocked. */
  come(x, y) {
    if (this.bodies.length >= 6) return; const scale = this.size[1] / rnd(20, 25) * (this.narrow ? .62 : 1), clip = this.dances?.length ? this.dances.pop() : (this.dances = ['jete', 'soar', 'whirl', 'leap', 'attitude', 'spin', 'reach', 'glide', 'turn', 'wheels'].sort(() => Math.random() - .5)).pop(), c = moves.M.clips[clip], dir = x > this.W / 2 ? -1 : 1, root = moves.pose(clip, .35, 'woman', this.spare).root;
    this.bodies.push({ name: pick(this.grown), clip, scale, t: .3, dir, x: clamp(x * this.S - dir * root[0] * scale * (this.narrow ? .35 : 1), this.size[0] * .1, this.size[0] * .9), y: clamp(y * this.S, this.size[1] * .26, this.size[1] * .74), end: c.seconds });
  }
  draw(stroke) {   // a finished line, [[x, y], ...]
    if (this.mode === 'redraw' || this.mode === 'doodle') this.strokes = []; this.strokes.push(stroke); this.drawnAt = this.t; this.quiet = 0; this.used.draw = true;
  }

  // ---- what they do about it --------------------------------------------------------------------------------------------
  frame(dt, drawing) {
    this.drawing = drawing; this.t += dt; this.since += dt; const t = this.t, p = this.touch, active = this.quiet < 26 && (p || this.quiet < 3.2), calm = !drawing;
    this.excite *= Math.exp(-dt / 9);
    // the order of business: a drawing to read, a knock to answer, a finger to meet, or nobody there
    const busy = ['trace', 'redraw', 'admire', 'back', 'dance', 'party'].includes(this.mode);
    if (this.strokes.length && calm && this.mode !== 'trace' && this.mode !== 'redraw' && t - this.drawnAt > .7) this.begin(this.strokes, 'trace');
    else if (['trace', 'admire'].includes(this.mode) && drawing) this.go('meet');
    else if (this.taps.length && !busy && this.mode !== 'knock' && t - this.taps.at(-1).t > .95) this.answer();
    else if (active && p && !busy && !['meet', 'glad'].includes(this.mode)) { if (this.away) this.arrive(this.name, true); this.away = false; this.go('meet'); }
    else if (this.mode === 'meet' && !active) { this.go('listen'); }
    if (this.mode === 'meet' && this.bond > 62 && !drawing) { this.bond = 0; this.show = 1; this.go('party'); }
    const want = this[this.mode](dt); if (drawing) want.hands.forEach(h => { h.z = -1; });   // out of the way of the pen
    this.bonding(dt, p && active && !['trace', 'redraw'].includes(this.mode)); this.apply(want, dt);
    this.rings = this.rings.filter(r => t - r.t < 1.6); this.beats = this.beats.filter(b => t - b.t < 1.8);
  }
  begin(strokes, mode) {   // resample the lines so that a fingertip can follow them at an even speed
    let total = 0; const path = strokes.map(s => { const o = [s[0]]; for (let i = 1; i < s.length; i++) { const a = o.at(-1), d = Math.hypot(s[i][0] - a[0], s[i][1] - a[1]), n = Math.floor(d / .05); for (let j = 1; j <= n; j++) o.push([a[0] + (s[i][0] - a[0]) * j / n, a[1] + (s[i][1] - a[1]) * j / n]); } total += o.length; return o; }).filter(s => s.length > 2);
    if (!path.length) { this.strokes = []; return this.go('meet'); } this.path = path; this.pace = Math.max(1.7, total * .05 / 9); this.go(mode); this.at = [0, 0]; this.lift = 1;
  }
  /** Moves the pointing hand along this.path. Returns true when there is nothing left to follow. */
  follow(dt, w) {
    const s = this.path[this.at[0]]; if (!s) return true; const k = this.writer ??= s[0][0] > this.W * .5 ? 0 : 1, h = this.hands[k], i = Math.min(Math.floor(this.at[1]), s.length - 1), g = s[i], near = Math.hypot(h.x.p - g[0], h.y.p - g[1]);
    w.hands[k] = { x: g[0], y: g[1], z: this.lift ? .0 - .35 * ease(near / .5) : .12, tip: 1.0, roll: k ? .42 : -.42, shape: HANDS.point, what: 'tip', f: 3.4 };
    if (this.lift) { if (near < .09 && h.z.p > -.08) this.lift = 0; } else { this.at[1] += dt * this.pace / .05; this.pen = [h.x.p, h.y.p]; this.say({ kind: 'scratch', v: .5 }); if (this.at[1] >= s.length - 1 && near < .15) { this.at = [this.at[0] + 1, 0]; this.lift = 1; } }
    return false;
  }

  pressed() { return this.touch && this.touch.down; }
  base() { const t = this.t, n = this.narrow; return { face: [this.home[0], this.home[1], .8 + .05 * Math.sin(t * 1.6)], look: [wander(t * .5, 1) * .12, wander(t * .4, 4) * .07, wander(t * .3, 9) * .05], f: 1.1, hands: [0, 1].map(k => ({ x: this.home[0] + (k ? -1 : 1) * (n ? .3 : 1.85), y: n ? this.home[1] - 2.35 : this.H * .47, z: n && !k ? -.9 : .07 + .02 * Math.sin(t * 1.6 + k), roll: (k ? -1 : 1) * .12, tip: 0, shape: HANDS.palm, what: 'palm', f: 1.4 })), units: { smile: .15, blink: 0 } }; }

  greet() {   // the first thing anybody sees: a face and two hands against the pins
    const w = this.base(), s = this.since; w.units.blink = s < 2.6 ? 1 : 0; w.units.smile = .1 + .5 * ease((s - 4) / 1.5); w.units.browUp = .8 * ease((s - 2.6) / .4) * ease((5 - s) / 1); w.look[2] += .16 * ease((s - 4.4) / 1.2); w.look[0] += .3 * Math.sin(Math.max(0, s - 6) * .9);
    if (s > 9.5) this.go('explore'); return w;
  }
  explore() {   // pats along the wall, looking for whoever is there
    const w = this.base(), s = this.since; [0, 1].forEach(k => { const h = w.hands[k], n = Math.floor((s + k * .75) / 1.5), u = ((s + k * .75) / 1.5) % 1, a = n * 2.4 + k * 2; if (this.narrow && !k) return; h.x = clamp(this.home[0] + (k ? -1 : 1) * (this.narrow ? .3 : 1.7) + Math.sin(a) * .8, .7, this.W - .7); h.y = clamp(this.H * (this.narrow ? .25 : .5) + Math.cos(a * 1.7) * .7, .8, this.H - .7); h.z = u < .35 ? -.35 : .09; h.f = 1.9; h.roll += Math.sin(a * 3) * .35; if (u > .38 && h.n !== n && (this['pat' + k] !== n)) { this['pat' + k] = n; this.say({ kind: 'pat', x: h.x / this.W, v: .5 }); } });
    w.face[2] = .5; w.look[0] += .35 * Math.sin(s * .7); w.units.browIn = .5; if (s > 7.5) this.go('knock'); return w;
  }
  knock() {   // shave and a haircut ... and then they wait for the rest
    const w = this.base(), s = this.since, k = 1, h = w.hands[k], beat = .56, n = SHAVE.length, x = this.home[0] - (this.narrow ? .5 : 1.75), y = this.H * (this.narrow ? .3 : .5); this.rap(h, x, y, s - .9, SHAVE.map(a => a * beat));
    w.face[2] = .45; const end = .9 + SHAVE[n - 1] * beat + .3; if (s > end && !this.asked) this.asked = this.t; if (s > end) { this.ear(w, ease((s - end) / .8)); if (s > end + 7) { this.asked = 0; this.taps = []; this.go('doodle'); } } return w;
  }
  /** Knuckles against the wall at the given times. */
  rap(h, x, y, s, times, strength = 1) {
    let z = -.28; times.forEach((a, i) => { const d = s - a; if (d > -.09 && d < .1) z = Math.max(z, .3 * (1 - Math.abs(d) / .1) * strength); if (d >= 0 && this.rapped !== times.start + i && d < .1 && !(this.done ||= new Set()).has(this.mode + this.stamp() + i)) { this.done.add(this.mode + this.stamp() + i); this.rings.push({ x, y, t: this.t, a: 6 * strength }); this.say({ kind: 'knock', x: x / this.W, v: strength }); } });
    Object.assign(h, { x, y, z, tip: 1.25, roll: 0, shape: HANDS.fist, what: 'knuckle', f: s > -.2 ? 9 : 2.2 });
  }
  stamp() { return Math.round((this.t - this.since) * 100); }
  ear(w, k) {   // turns the head and lays an ear on the pins
    w.look = [1.35 * k, .02, .1 * k]; w.face = [this.home[0] + .95 * k, w.face[1] + .05, .45 + (.62 - .45) * k]; w.units.blink = k > .6 ? 1 : 0; w.f = 1.2; w.hands[1].z = Math.min(w.hands[1].z, .07); return w;
  }
  glad() { const w = this.base(), s = this.since; w.units = { smile: 1, open: .3 * ease(s / .4) * ease((1.6 - s) / .5), browUp: .9, blink: s > .5 && s < 1.6 ? 1 : 0 }; w.face[2] = .95; w.look[2] = .18 * Math.sin(s * 5) * ease((3 - s) / 1); if (!this.once('glad')) { this.excite = 1; this.rings.push({ x: this.home[0], y: this.H * .4, t: this.t, a: 8 }); } if (s > 3.4) this.go(this.touch ? 'meet' : 'doodle'); return w; }
  once(k) { const id = k + this.stamp(); if ((this.done ||= new Set()).has(id)) return true; this.done.add(id); return false; }
  listen() { const w = this.base(), s = this.since; this.ear(w, ease(s / 1.2)); if (s > 9) this.go(pick(['doodle', 'knock', 'leave'])); return w; }
  doodle(dt) {
    const w = this.base(); if (!this.once('pick')) { const r = Math.min(.95, this.W * .3), c = [this.narrow ? this.W / 2 : this.W * pick([.24, .76]), this.H * (this.narrow ? .24 : .46)]; this.begin(pick(DOODLES).map(s => s.map(([x, y]) => [c[0] + x * r, c[1] + y * r])), 'doodle'); this.writer = undefined; this.done.add('pick' + this.stamp()); }
    w.face[2] = .5; w.look[0] = clamp((this.path[0][0][0] - this.home[0]) * .25, -.5, .5); w.look[1] = -.12; if (this.follow(dt, w)) { w.hands[this.writer || 0].z = -.9; w.units.smile = .8; this.rest ??= this.t; if (this.t - this.rest > 3) { this.rest = undefined; this.go('leave'); } } return w;
  }
  trace(dt) {   // reads what you drew with a fingertip
    const w = this.base(); this.writerFace(w); if (this.follow(dt, w)) {
      const all = this.strokes.flat(), lo = [0, 1].map(i => Math.min(...all.map(a => a[i]))), hi = [0, 1].map(i => Math.max(...all.map(a => a[i]))), c = [0, 1].map(i => (lo[i] + hi[i]) / 2), z = [0, 1].map(i => Math.max(hi[i] - lo[i], .3));
      // and draws it back where there is most room
      const box = [this.W, this.H], spots = []; for (const i of [0, 1]) for (const e of [-1, 1]) { const room = e < 0 ? lo[i] - .5 : box[i] - hi[i] - .5; const s = Math.min(1, room / z[i], (box[1 - i] - .7) / z[1 - i]), o = [...c]; o[i] = e < 0 ? lo[i] - .25 - z[i] * s / 2 : hi[i] + .25 + z[i] * s / 2; o[1 - i] = clamp(c[1 - i], .35 + z[1 - i] * s / 2, box[1 - i] - .35 - z[1 - i] * s / 2); spots.push([s, o]); }
      const [s, o] = spots.sort((a, b) => b[0] - a[0])[0]; const back = s > .3 ? this.strokes.map(l => l.map(a => [o[0] + (a[0] - c[0]) * s, o[1] + (a[1] - c[1]) * s])) : this.strokes; this.strokes = []; this.writer = undefined; this.begin(back, 'redraw');
    } return w;
  }
  redraw(dt) { const w = this.base(); this.writerFace(w); w.units.smile = .6; if (this.follow(dt, w)) { this.go('admire'); this.still = this.touch && [this.touch.x, this.touch.y]; } return w; }
  admire() { const w = this.base(), p = this.touch; this.writerFace(w); w.hands.forEach(h => { h.z = -.9; }); w.units.smile = .9; w.look[2] = .15; if (this.since > 5 || (p && this.since > .5 && (!this.still || Math.hypot(p.x - this.still[0], p.y - this.still[1]) > .7))) { this.quiet = Math.min(this.quiet, 1); this.writer = undefined; this.go('meet'); } return w; }
  writerFace(w) { const s = (this.path?.[this.at[0]] || this.path?.[0])?.[0]; if (!s) return; const k = this.writer ? -1 : 1, x = s[0] < this.W / 2 ? this.W - 1.25 : 1.25; w.face = [this.narrow ? this.home[0] : x, this.narrow ? this.home[1] : this.H * .55, this.narrow ? -.4 : .5]; w.look = [x > s[0] ? -.4 : .4, -.1, 0]; w.hands[this.writer ? 0 : 1].z = -.8; w.f = .8; }
  answer() {   // knocks back whatever was knocked
    const t0 = this.taps[0].t, gaps = this.taps.slice(-12).map(a => a.t - t0), n = gaps.length, last = this.taps.at(-1); let reply = gaps.map(g => g - gaps[0]);
    if (n === 5) { const u = gaps[4] / 1.5; if (u > .2 && SHAVE.every((s, i) => Math.abs(gaps[i] / u - s) < .17)) reply = [0, .5 * u]; }   // they know that one
    this.taps = []; this.reply = reply; this.spot = [clamp(last.x + (last.x > this.W / 2 ? -1 : 1) * (this.narrow ? .5 : 1.1), .5, this.W - .5), clamp(last.y, .8, this.H - .6)]; this.go('back');
  }
  back() { const w = this.base(), k = this.spot[0] > this.W / 2 ? 0 : 1, s = this.since - .55; this.rap(w.hands[k], ...this.spot, s, this.reply); w.hands[1 - k].z = -.7; w.face = [this.narrow ? this.home[0] : clamp(this.spot[0] + (k ? 1.9 : -1.9), .8, this.W - .8), this.home[1], .55]; w.units.smile = .5; if (s > this.reply.at(-1) + .7) this.go(this.touch ? 'meet' : 'listen'); return w; }
  meet(dt) {   // a hand under your finger, wherever it is, and a face not far behind
    const w = this.base(), p = this.touch || this.last; if (!p) return w; const fast = clamp((this.speed || 0) / 9, 0, 1), f = this.face, onFace = Math.hypot(p.x - f[0].p, (p.y - f[1].p) * .8) < .85 && f[2].p > .3 && this.speed < 5;
    if (this.k === undefined || (this.k ? 1 : -1) * (p.x - f[0].p) > .7) this.k = p.x < f[0].p ? 1 : 0; const k = this.k, e = k ? -1 : 1, crowd = ease((this.active || 0) / 5);
    this.stroked = clamp((this.stroked || 0) + (onFace && (this.stroked > .15 || (this.speed > .15 && Math.hypot(f[0].v, f[1].v) < .8)) ? dt : -dt), 0, 2);
    let fx = this.narrow ? this.home[0] : clamp(p.x - e * 2, .95, this.W - .95), fy = clamp(this.narrow ? (p.y > this.H * .5 ? p.y - 2.2 : p.y + 2.1) : p.y + .25, 1.15, this.H - 1.05);
    if (!this.narrow && Math.abs(fx - p.x) < 1.5) { this.k = 1 - k; fx = clamp(p.x + e * 2, .95, this.W - .95); }
    if (this.stroked > .15 && onFace) { fx = f[0].p + (p.x - f[0].p) * .12; fy = f[1].p; }
    if (this.drawing) { this.writer = undefined; fx = this.narrow ? this.home[0] : p.x < this.W / 2 ? this.W - 1.25 : 1.25; if (this.penSide !== undefined) fx = this.penSide; this.penSide = fx; fy = this.narrow ? fy : this.home[1]; } else this.penSide = undefined;
    const go = Math.hypot(fx - f[0].p, fy - f[1].p); w.face = [fx, fy, this.stroked > .15 ? .78 : (go > .9 ? .05 : .72) * (1 - crowd) - .9 * crowd + .04 * Math.sin(this.t * 1.6)]; w.f = this.stroked > .15 ? .6 : .75;
    const dx = p.x - f[0].p, dy = p.y - f[1].p; w.look = [clamp(dx * .3, -.6, .6), clamp(dy * .25, -.35, .35), clamp(-dx * .06, -.15, .15)];
    if (this.stroked > .15) { w.look = [clamp(dx * .5, -.5, .5), clamp(dy * .3, -.3, .3), clamp(-dx * .35, -.3, .3)]; w.units = { blink: 1, smile: .75, browIn: .3 }; }
    // the hand: it comes up from behind, lets go when you hurry and lands again where you stop
    const h = this.hands[k], d = Math.hypot(p.x - h.x.p, p.y - h.y.p), hop = ease((d - .35) / .8), shy = this.flinch && this.t - this.flinch < .32 ? -.5 : 0; this.contact = d < .45 && h.z.p > -.05;
    w.hands[k] = { x: p.x, y: p.y, z: (hop ? .09 - .5 * hop : .09) + shy, roll: e * .1 - clamp(h.x.v * .05, -.4, .4), tip: 0, shape: d < .5 ? HANDS.palm : HANDS.loose, what: 'palm', f: 2.1 + fast, gone: this.stroked > .6 && false };
    const o = w.hands[1 - k], second = this.touches[1]; if (second) Object.assign(o, { x: second.x, y: second.y, z: .09, f: 2.2 }); else Object.assign(o, { x: clamp(fx - e * 1.5, .5, this.W - .5), y: this.H * .3, z: this.narrow || crowd > .2 ? -.9 : go > .9 ? -.3 : .03, shape: HANDS.loose, roll: -e * .3, f: 1 });
    if (this.active > 2) { w.hands[k].z = -.9; }   // by now there are so many that nobody is first
    return w;
  }
  /** The face and the hands step back from the wall. */
  behind() { const w = this.base(); w.face[2] = -1.4; w.hands.forEach(h => { h.z = -1.2; }); return w; }
  /** ... and somebody comes forward again. */
  front() { this.taps = []; this.arrive(this.name, true); this.go(this.touch ? 'meet' : 'listen'); }
  dance() { if (!this.bodies.length && this.since > 1) this.front(); return this.behind(); }
  party() {   // everybody has found you: they let go of the wall and dance
    if (this.since < 15) { if (this.t > (this.nextBody || 0)) { this.nextBody = this.t + rnd(1.2, 2.2); this.come(rnd(.2, .8) * this.W, rnd(.3, .7) * this.H); } }
    else if (!this.bodies.length) { this.order.push(this.order.shift()); this.name = this.order[0]; this.front(); }
    return this.behind();
  }
  leave() {   // goes away, and then the others come past
    const w = this.base(), s = this.since; w.face[2] = .8 - 2 * ease(s / 1.6); w.hands.forEach((h, k) => { h.z = .08 - 1.2 * ease((s - .5 - k * .4) / 1.4); h.shape = HANDS.loose; }); w.units.smile = .5; if (s > 3) { this.away = true; this.go('parade'); } return w;
  }
  parade() {
    const w = this.behind(), s = this.since; if (s > 1 && s < 24 && this.t > (this.nextBody || 0)) { this.nextBody = this.t + rnd(1.5, 2.6); this.come(rnd(.15, .85) * this.W, rnd(.3, .7) * this.H); }
    if (s > 24 && !this.bodies.length) { this.order.push(this.order.shift()); this.arrive(this.order[0], true); this.away = false; this.go('greet'); this.since = 3; } return w;
  }

  // ---- whole bodies going past -----------------------------------------------------------------------------------------
  moveBodies(dt, jobs, row) {
    this.bodies = this.bodies.filter(b => {
      b.t += dt; if (this.mode === 'meet') b.shy = Math.min(1, (b.shy || 0) + dt); const s = b.scale, sink = ease(b.shy || 0) * 4; if (sink > 3.9 || b.t > b.end) return false;   // they step back when somebody else has your hand
      const turn = b.dir > 0 ? [0, 0, 0, 1] : q.axis([0, 1, 0], Math.PI), at = [b.x, b.y, s * (.1 - sink - 2.5 * ease(1 - (b.t - .3) / .25) - 2.5 * ease((b.t - b.end + .5) / .5))];
      const p = moves.pose(b.clip, b.t, b.name, this.spare); if (this.narrow) p.root[0] *= .35;   // a phone has no room for a run-up
      write(row.n, b.name, p, { at, turn, scale: s }); jobs.push({ person: b.name, row: row.n++ }); return true; });
  }

  /** Which word is standing in the pins, if any. One at a time, once each, until it has been taken up. */
  sign(dt) {
    const p = this.touch, want = !this.used.touch ? (this.t > 3.2 && this.mode !== 'parade' ? 'TOUCH' : '') : this.mode !== 'meet' ? '' : !this.used.draw && !this.used.saidDraw ? (this.bond > 3 ? 'DRAW' : '') : !this.used.knock && !this.used.saidKnock ? (this.bond > 14 ? 'KNOCK' : '') : ''; if (p) this.used.touch = true;
    if (this.text !== want && this.word < .1) { this.text = want; this.read = 0; } this.word += ((this.text && this.text === want ? 5.5 : 0) - this.word) * Math.min(1, dt * 3); if (this.text) { this.read += dt; if (this.read > 9 && this.text === 'DRAW') this.used.saidDraw = true; if (this.read > 9 && this.text === 'KNOCK') this.used.saidKnock = true; }
    return this.word;
  }

  // ---- everybody else's hands ------------------------------------------------------------------------------------------
  bonding(dt, on) {
    const drawing = this.drawing;
    const p = this.touch; this.bond = on && p ? Math.min(this.bond + dt * (this.used.knock ? 1.15 : 1), 90) : Math.max(0, this.bond - dt * (this.quiet > 3 ? 6 : 2.5)); if (drawing || ['trace', 'redraw', 'admire', 'back', 'greet', 'dance', 'party', 'parade'].includes(this.mode)) this.hush = Math.min(1, (this.hush || 0) + dt * 2); else this.hush = Math.max(0, (this.hush || 0) - dt * 1.4);
    if (!this.others.length) { let n = 0; const room = this.narrow ? 2 : 3; for (let r = 0; r < room; r++) { const c = [7, 11, 16][r]; for (let i = 0; i < c; i++) this.others.push({ ring: r, a: (i + r * .5) / c * 2 * Math.PI - Math.PI / 2, k: (i + r) % 2, name: this.people[(i * 2 + r) % 5], from: 9 + n * 1.15 + (r ? 3 : 0), size: 1, x: new Spring(this.home[0]), y: new Spring(this.home[1]), z: new Spring(-1), shape: mixHand(HANDS.loose, HANDS.loose, 0), seed: Math.random() * 9, n: n++ }); } for (const o of this.others) o.from = 9 + [0, 3, 5, 1, 4, 6, 2][o.n % 7] * 1.1 + Math.floor(o.n / 7) * 8; }
    this.active = this.hush > .5 ? 0 : this.others.filter(o => this.bond > o.from).length;
    // two people holding still can feel each other's heart
    const near = this.contact || this.active > 3; if (p && near && this.mode === 'meet' && this.speed < 2.5) { this.heart = (this.heart || 0) + dt * (1.05 + this.excite * .7 + this.active * .012); if (this.heart > 1) { this.heart -= 1; this.beats.push({ x: p.x, y: p.y, t: this.t, a: .16 }); this.say({ kind: 'heart', x: p.x / this.W, v: 1 }); } } else this.heart = .6;
  }
  moveOthers(dt, jobs, row) {
    const p = this.touch || this.last; if (!p) return; const groups = {}, shy = this.flinch && this.t - this.flinch < .5;
    for (const o of this.others) { const on = this.bond > o.from && this.hush < .5; if (!on && o.z.p < -.6) { if (o.z.p > -.95) o.z.to(-1, 1, dt); o.live = false; continue; }
      const r = [.42, 1.75, 3.1][o.ring] + .04 * Math.sin(this.t * 1.7 + o.seed), a = o.a + .05 * Math.sin(this.t * .5) * (o.ring % 2 ? -1 : 1), tx = p.x + Math.cos(a) * r, ty = p.y + Math.sin(a) * r, f = [2.2, 1.45, 1.0][o.ring];
      if (!o.live) { o.live = true; o.x.p = tx; o.y.p = ty; o.x.v = o.y.v = 0; }
      o.x.to(tx, f, dt); o.y.to(ty, f, dt); const d = Math.hypot(o.x.p - tx, o.y.p - ty); o.z.to(on ? (shy && (this.t - this.flinch) < .1 + .1 * o.ring + .2 ? -.35 : .1 - .4 * ease((d - .5) / 1.1)) : -1, 1.8, dt);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o.shape.f[i][j] += (((d > .7 ? HANDS.loose : HANDS.palm).f[i][j] + (j === 0 ? 3 * Math.sin(this.t * 2.1 + o.seed + i) : 0)) - o.shape.f[i][j]) * Math.min(1, dt * (9 - i)); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) o.shape.thumb[i][j] += (HANDS.palm.thumb[i][j] - o.shape.thumb[i][j]) * Math.min(1, dt * 6);
      (groups[o.name + o.k] ||= []).push(o); o.aim = a; }
    for (const g of Object.values(groups)) { const first = row.n, { name, k } = g[0], m = this.m[name], s = this.S * (name === 'child' ? 1.05 : .95);
      for (const o of g) { const roll = -o.aim - Math.PI / 2, turn = lay(m, k, roll, .24), h = { turn, shape: o.shape, from: [Math.cos(o.aim) * .8, Math.sin(o.aim) * .8, -.9].map(x => -x) }, tip = part(m, k, turn, o.shape, 'tip'), mid = q.rot(turn, m.side[k].y), l = v.dot(tip, mid); hand(row.n++, m, k, h, s, [(o.x.p + Math.cos(o.aim) * l) * this.S, (o.y.p + Math.sin(o.aim) * l) * this.S, (o.z.p - tip[2]) * s], this.spare); }
      jobs.push({ person: name, row: first, count: g.length, parts: [k] }); }
  }

  // ---- putting it into the body ----------------------------------------------------------------------------------------
  apply(w, dt) {
    const t = this.t; this.face.forEach((s, i) => s.to(w.face[i], i === 2 ? w.f * 1.3 : w.f, dt)); this.look.forEach((s, i) => s.to(w.look[i], 1.3, dt));
    this.hands.forEach((h, k) => { const a = w.hands[k];
      if (h.what !== a.what) { const turn = lay(this.me, k, h.roll.p, h.tip.p), o = part(this.me, k, turn, h.shape, h.what), n = part(this.me, k, turn, h.shape, a.what); h.x.p += n[0] - o[0]; h.y.p += n[1] - o[1]; h.z.p += (a.what === 'palm' ? 0 : n[2]) - (h.what === 'palm' ? 0 : o[2]); h.what = a.what; }   // another part of the hand is in charge: the wrist stays where it is
      h.x.to(a.x, a.f, dt); h.y.to(a.y, a.f, dt); h.z.to(a.z, Math.max(a.f, 2.4), dt); h.roll.to(a.roll, 1.6, dt); h.tip.to(a.tip, 2.4, dt); const g = h.shape, to = a.shape;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.f[i][j] += (to.f[i][j] + (j === 0 ? 1.6 * wander(t * 1.3, i + k * 5) : 0) - g.f[i][j]) * Math.min(1, dt * (11 - i * 1.6)); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) g.thumb[i][j] += (to.thumb[i][j] - g.thumb[i][j]) * Math.min(1, dt * 7); });
    if (t > this.blinkAt) { this.blinkAt = t + (this.shut ? rnd(1.6, 5) : .13); this.shut = !this.shut; } const u = this.units; for (const k in u) { let g = w.units[k] || 0; if (k === 'blink' && this.shut) g = 1; u[k] += (g - u[k]) * Math.min(1, dt * (k === 'blink' ? 22 : 5)); }
  }
  /** For the ears: how much is moving, how close the face is, and the breath. */
  noise() { let a = 0; if (!this.away) { const z = s => clamp((s + .3) / .4, 0, 1); a += z(this.face[2].p) * Math.hypot(...this.face.map(s => s.v)) * .12; for (const h of this.hands) a += z(h.z.p) * Math.hypot(h.x.v, h.y.v, h.z.v) * .055; } for (const o of this.others) if (o.live) a += Math.hypot(o.x.v, o.y.v, o.z.v) * .02; a += this.bodies.length * .13 + (this.touch ? Math.min(this.speed, 12) * .03 : 0) + this.rings.length * .03;
    return { stir: 1 - Math.exp(-a), near: this.away ? 0 : clamp(this.face[2].p, 0, 1), bond: clamp(this.bond / 40 + this.bodies.length * .16, 0, 1), breath: Math.sin(this.t * 1.6) }; }
  /** Everything there is to draw this frame. */
  scene(dt) {
    const S = this.S, jobs = [], row = { n: 0 }, head = q.mul(q.axis([0, 1, 0], this.look[0].p), q.mul(q.axis([1, 0, 0], -this.look[1].p), q.axis([0, 0, 1], this.look[2].p)));
    if (!this.away) {
      const want = { face: this.face.map(s => s.p), head, lean: .55, sway: this.look[0].p * .2, hands: this.hands.map((h, k) => { const turn = lay(this.me, k, h.roll.p, h.tip.p); return { at: v.sub([h.x.p, h.y.p, h.z.p], part(this.me, k, turn, h.shape, h.what)), turn, shape: h.shape }; }) }, u = this.units;
      this.hands.forEach((h, k) => { if (h.what === 'palm') want.hands[k].at[2] = h.z.p; });
      write(row.n, this.name, solve(this.me, want, this.pose), { at: [0, 0, 0], turn: [0, 0, 0, 1], scale: S }); jobs.push({ person: this.name, near: true, row: row.n++, parts: this.name === 'child' ? [0, 1, 2] : null, face: [u.blink, u.blink, u.open, u.smile, u.purse, u.browUp, u.browIn, u.browDown] });
    }
    this.moveBodies(dt, jobs, row); this.moveOthers(dt, jobs, row);
    const pen = this.pen && ['trace', 'redraw', 'doodle'].includes(this.mode) && !this.lift ? [this.pen[0] * S, this.pen[1] * S, S * .11] : null, ev = this.events; this.events = [];
    this.sign(dt); return { jobs, pen, word: this.word, text: this.text, quick: this.bodies.length ? 5 : 1, linger: this.bodies.length ? .42 : 1.05, rings: this.rings.slice(-4).map(r => [r.x * S, r.y * S, (this.t - r.t) * 150, r.a * Math.exp(-(this.t - r.t) * 2.6)]), beats: this.beats.slice(-3).map(b => { const a = this.t - b.t; return [b.x * S, b.y * S, a * 105, b.a * Math.exp(-a * 1.7)]; }), events: ev };
  }
}
