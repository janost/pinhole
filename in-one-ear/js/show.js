// The running order: what happens when, where the camera is, and what the worm says about it.
import { TAU, PI, sin, cos, max, min, abs, floor, ceil, round as nearest, mix, clamp, ramp, ease, mod, exp, camera, lerp, norm, dot, sub, add, cross } from './gl.js';
import { LOOKS, DAWN, DUSK } from './looks.js';
import { bach, round } from './score.js';
import { Worm } from './crawl.js';

/** What the worm says in the dark after each number: [seconds in, words]. */
const LINES = [
  [[1.0, 'Better?'], [3.0, 'Only it goes like this.']],
  [[1.0, 'I’ve stopped.'], [4.6, 'That one’s you.']],
  [[.9, 'Think about something else.'], [3.5, 'Not that.']],
  [[1.0, 'Was it too quiet?']],
  [[1.2, 'Last one.'], [3.0, 'I always say that.']],
];
export const STOPS = ['Make it stop', 'Stop it', 'Please', 'I said stop', 'STOP', 'Out'];
const REST = [5.2, 6.8, 5.6, 3.4, 5.2], UPZ = [0, 0, 1], UPY = [0, 1, 0];

/* Camera shots. Each gives where the eye is, what it looks at, which way is up, how wide it sees, how fast it falls (notes a beat) and
   how much of the spiral's own turning it follows. `d` is the depth of the house, `t` the beats since the shot began. */
const over = (r = .26, z = 1.42, fall = 1.5, turn = .12, fov = 1.12) => (S, d, t) => ({ eye: [r * sin(t * .07 + 1), -r * cos(t * .07 + 1), max(z * abs(d), 1.0) + (d < 0 ? .1 : 0)], to: [0, 0, d < 0 ? d * .3 : 0], up: UPY, fov, fall, turn });
const box = (a = 0, fall = 1.1) => (S, d, t) => { const q = a + t * .03, e = [.36 * cos(q), .36 * sin(q)]; return { eye: [...e, .98 * d], to: [-.34 * e[0], -.34 * e[1], .28 * d], up: [e[0] * -.35, e[1] * -.35, 1], fov: 1.12, fall, turn: .05 }; };
const line = (a = 0) => (S, d, t, m) => { const q = a + .05 * sin(t * .1), v = q / TAU * 12 - S.spin / TAU * 12 - S.phi; m.n ??= 12 * nearest((-2.5 - v) / 12); const s = 2 ** (-(v + m.n) / 12), pit = d > 0, r = (pit ? .16 : 1.66) * s, k = (pit ? .80 : .74) * s, z = d * s; return { eye: [r * cos(q), r * sin(q), z + .27 * s], to: [k * cos(q + .15), k * sin(q + .15), z + .02 * s], up: UPZ, fov: .95, fall: .42, turn: 1, near: v + m.n }; };
const spire = (r = 1.35, z = .02, fall = .9, to = -.38) => (S, d, t) => { const q = -PI / 2 + .25 * sin(t * .06); return { eye: [r * cos(q), r * sin(q), z], to: [0, 0, to], up: UPZ, fov: .95, fall, turn: .22 }; };
const SHOTS = [
  [[16, over()], [16, box(.4)], [14, line(1)], [18, over(.12, 1.05, 2.4, .2, 1.3)]],
  [[18, spire()], [16, line(-1.4)], [14, over(.2, 1.1, 1.7, .3)], [16, spire(1.05, .34, 1.1, -.3)]],
  [[14, over(.3, 1.25, 1.0, .1, 1.2)], [14, box(2, .8)], [12, line(2.4)]],
  [[16, over(.1, 9, 1.6, .35, 1.0)], [14, spire(.95, .62, 1.0, .02)], [14, over(.34, 7, 1.2, -.2, 1.1)]],
  [[16, over(.16, 1.3, 2.6, .3, 1.25)], [16, over(.34, 1.2, 2.2, -.25, 1.15)], [16, over(.05, 1.3, 3.0, .5, 1.2)]],
  [[18, spire(1.5, .12, .8, -.5)], [16, line(-1.2)], [18, over(.3, 1.0, 1.4, .2)]],
];
// How the worm sits in each: notes ahead of the camera, lift, sideways and up on the screen, size
const PERCH = [[[9.5, .26, 0, 0, 2.9], [14, .28, 0, 0, 3.1], [.7, .24, .04, 0, 1.4], [10, .30, 0, 0, 3.2]], [[3, .22, 0, .02, 2.3], [1.5, .24, 0, 0, 1.6], [6, .3, 0, 0, 2.6], [4, .2, 0, 0, 2.2]], [[9, .26, 0, 0, 3], [14, .28, 0, 0, 3.1], [.7, .24, .04, 0, 1.4]], [[3, .16, 0, 0, 2.2], [3, .2, 0, 0, 2.2], [1, .16, 0, 0, 2]], [[9, .3, 0, 0, 3], [10, .3, 0, 0, 3.1], [11, .3, 0, 0, 3.4]], [[3, .24, 0, 0, 2.2], [1.5, .24, 0, 0, 1.6], [5, .3, 0, 0, 2.6]]];
const COATS = [[.95, .12, .30, .10, .62, .66, .98, .62, .16], [.10, .55, .75, .95, .80, .30, .98, .30, .45], [1, .10, .55, .10, 1, .60, 1, .95, .10], [.95, .02, .03, .9, .9, .9, .02, .02, .02], [.1, .9, .7, .95, .1, .7, 1, .9, .1], [.95, .55, .12, .92, .20, .28, 1, .9, .6]];

// The way over the ear, seen from outside: from behind it, along the rim, and down the hole.
const WAY = [[.66, -.62], [.50, -.34], [.36, -.10], [.232, .06], [.222, .18], [.165, .305], [.07, .385], [-.04, .398], [-.125, .345], [-.158, .24], [-.150, .12], [-.105, .035], [-.055, -.035]], THICK = .040;

export class Show {
  constructor(ear, sound) {
    this.hill = ear; this.sound = sound; this.time = 0; this.worm = new Worm(); this.loud = new Float32Array(12); this.press = new Map(); this.aside = 0; this.phi = 0; this.spin = 0; this.deep = LOOKS[0].deep; this.twist = this.swell = 0; this.rush = 0; this.pointer = [0, 0, -9]; this.look = { ...LOOKS[0] }; this.beat = 0; this.seen = 0; this.tune = null; this.takes = []; this.shotAt = 0; this.shot = 0; this.outside = true; this.night = false; this.flip = 0; this.touched = false; this.over = null; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.lamp = [.7, -.5, 2.4]; this.lamp2 = [-1.2, .6, 1.1]; this.go('arrive');
  }
  /** Moves on to the next part of the evening. */
  go(state, no = this.no || 0) { this.state = state; this.no = no; this.t = 0; this.said = 0; this.said2 = false; this.first = true; }
  touch(k) { return max(this.press.get(k) || 0, this.over === k ? .4 : 0); }
  /** How far the wave of light has run down the spiral at stair k, from 0 to 1. */
  lit(k) { const i = k - this.phi; return this.state === 'number' ? ramp(0, 5, (this.t + .2) * 62 - 26 - i) : this.state === 'stopping' ? ramp(0, 6, 84 - this.t * 105 - i) : 0; }
  awake(k) { const i = k - this.phi; return this.state === 'number' ? ramp(0, 9, (this.t - .5) * 50 - 26 - i) : this.state === 'stopping' ? ramp(0, 9, 76 - this.t * 90 - i) : 0; }
  /** Beats of the number so far. The lights go up first, and then the music starts. */
  get lead() { return 1.7; }

  // ---- what the visitor does ----
  button() {
    if (this.state === 'arrive') { this.go('enter'); return; }
    if (this.state === 'number' && this.t > 2) this.halt(); else if (this.state === 'end' && this.t > 2) this.go('arrive');
  }
  halt() { this.go('stopping'); this.sound.stop(1.15); }
  strike(k) {
    if (this.state !== 'number') return; this.press.set(k, 1.25); this.touched = true; const n = mod(k, 12); this.sound.pluck(n, this.no); this.takes.push([this.beat, n]); this.last = this.time;
  }
  /** Which stair is under a point of the picture, x and y from -1 to 1. */
  pick(x, y) {
    const c = this.cam; if (!c || this.state !== 'number') return null; const d = norm(add(add([-c.z[0], -c.z[1], -c.z[2]], c.x, x * c.w), c.y, y * c.h)); let best = null, far = 1e9;
    for (let k = ceil(this.phi - 26); k < this.phi + 70; k++) { const s = 2 ** (-(k - this.phi) / 12), a = k * TAU / 12 + this.spin;
      for (const [lift, lo, hi] of [[0, .5, 1], [.09, .5, .98]]) { const t = ((this.deep + lift) * s - c.eye[2]) / d[2]; if (!(t > .02) || t > far) continue; const p = add(c.eye, d, t), r = Math.hypot(p[0], p[1]) / s, q = mod(Math.atan2(p[1], p[0]) - a, TAU); if (r > lo && r < hi && q < TAU / 12) { best = k; far = t; } } }
    return best;
  }
  /** A tune of five notes or more, followed by a pause, is a tune the worm can use. */
  listen() {
    const T = this.takes; if (T.length < 5) { if (T.length && this.beat - T[T.length - 1][0] > 8) this.takes = []; return; } const end = T[T.length - 1][0]; if (this.beat - end < 3) return;
    const t0 = T[0][0], raw = T.map(([b, n]) => [nearest((b - t0) * 4) / 4, n]), notes = []; let prev = null; for (const [b, n] of raw.slice(-24)) { let m = n; if (prev !== null) m = prev + mod(n - prev + 6, 12) - 6; if (notes.length && notes[notes.length - 1][0] === b) continue; notes.push([b, 1, m]); prev = m; }
    const b0 = notes[0][0]; notes.forEach((x, i) => { x[0] -= b0; if (i) notes[i - 1][1] = clamp(x[0] - notes[i - 1][0], .25, 2); }); const beats = max(4, ceil((notes[notes.length - 1][0] + 1) / 4) * 4);
    this.takes = []; this.tune = { notes, beats, key: notes[0][2] }; this.base = ceil(this.beat / 4 + .25) * 4; this.booked = max(this.booked, this.base - 1e-6); this.sound.cut = this.base; this.say('Oh, that’s good. Can I have it?', 3.6);
  }
  say(words, long = 2.6) { this.words = words; this.wordsAt = this.time; this.wordsFor = long; this.sound.mumble(words); }

  // ---- one frame ----
  step(dt, aspect, h, now) {
    this.time += dt; this.t += dt; this.h = h; const first = this.first; this.first = false; for (const [k, v] of this.press) { const n = v - dt * 2.4; if (n > 0) this.press.set(k, n); else this.press.delete(k); }
    this.rush = ease(this.rush, 0, 1.8, dt); if (this.words && this.time > this.wordsAt + this.wordsFor) this.words = ''; this.night = false; this.outside = false; this.flip = 0; this.stopLabel = ''; this.title = false; this.credit = false;
    this.post = { zoom: 1, turn: 0, trail: 0, shift: 0, bloom: .1, exposure: 1, fold: 0, time: this.time, fade: 1, iris: 9, foldTurn: 0, centre: [.5, .5], flip: 0 };
    this[this.state](dt, aspect, first); const P = this.post; if (!this.outside) { const v = this.cam.vp, w = v[15]; P.centre = [v[12] / w * .5 + .5, v[13] / w * .5 + .5]; } P.flip = this.flip; return this;
  }
  gaze() { const [x, y, at] = this.pointer; if (this.time - at > 4) return null; const c = this.cam, H = this.worm.head, d = sub(H.at, c.eye), z = -dot(d, c.z); return [clamp((x * (this.flip ? -1 : 1) - dot(d, c.x) / z / c.w) * .9, -.7, .7) * -1, clamp((y - dot(d, c.y) / z / c.h) * .9, -.6, .6)]; }

  // ---- outside ----
  way(d) {
    const W = WAY, n = W.length - 1, e = this.hill; if (!this.steps) { this.steps = [0]; for (let i = 0; i < 600; i++) { const a = this.trail(i / 600), b = this.trail((i + 1) / 600); this.steps.push(this.steps[i] + Math.hypot(...sub(a, b))); } this.wayLong = this.steps[600]; }
    const S = this.steps; let u; if (d <= 0) u = d / this.wayLong; else if (d >= this.wayLong) u = 1 + (d - this.wayLong) * .5; else { let i = 0; while (S[i + 1] < d) i++; u = (i + (d - S[i]) / (S[i + 1] - S[i])) / 600; }
    const p = this.trail(u), q = this.trail(u + .004), T = norm(sub(q, p)), side = norm(cross(T, UPZ)), g = .02, slope = norm([e.height(p[0] - g, p[1]) - e.height(p[0] + g, p[1]), e.height(p[0], p[1] - g) - e.height(p[0], p[1] + g), 2 * g + .03]); return { p, n: norm(add(slope, side, 0)) };
  }
  /** The way as a smooth curve, u from 0 to 1. Past the end it drops down the canal. */
  trail(u) { const W = WAY, n = W.length - 1, x = clamp(u, -1, 1) * n, i = clamp(floor(x), 0, n - 1), f = x - i, P = j => W[clamp(j, 0, n)], [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)], m = q => u < 0 ? b[q] + (c[q] - b[q]) * f : .5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f * f + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f ** 3), X = m(0), Y = m(1); return [X, Y, this.hill.height(X, Y) - max(0, u - 1) * 3]; }
  open(aspect, L, eye, to, fov = .72) { this.outside = true; this.look = L; this.cam = camera(eye, to, this.up || UPY, fov, aspect, 0, .01, 30); this.lamp = [-3.4, 2.3, 2.8]; this.lamp2 = [2, 1, 2]; this.deep = 1; this.worm.coat.set(COATS[0]); this.post.bloom = L.bloom; this.post.exposure = L.exposure; }
  earLoaded(first) { if (!this.hill.ready) { this.t = 0; this.first = first; return false; } return true; }
  drift() { const t = this.time; return [[-.55 + .05 * sin(t * .13) - this.aside, -1.02 + .04 * sin(t * .17), 1.10], [.02 - this.aside, .0, .02]]; }
  'arrive'(dt, aspect, first) {
    if (first) { this.sound.outdoors(true); this.tune = null; this.takes = []; } this.aside = aspect > 1.2 ? .16 : 0; const [eye, to] = this.drift(), t = this.t; this.open(aspect, DAWN, eye, to); this.post.fade = ramp(0, 1.4, t); if (!this.earLoaded(first)) { this.post.fade = 0; return; }
    const at = mix(.9, 2.02, ramp(-1, 5.6, t)), peek = ramp(5.2, 6.2, t); this.at = at; if (!this.gone) this.worm.walk(this, { way: d => this.way(d), at, thick: THICK, long: 1.15, peek, gaze: this.gaze(), lid: -.55, smile: .8, sing: this.mouth(), loud: 0 }, dt); this.title = true;
    if (t > 6.2 && !this.said) { this.said = 1; this.say('Is anyone using this?', 1e9); } this.stopLabel = t > 2.2 ? 'Let it in' : '';
  }
  /** The mouth while it is talking rather than singing. */
  mouth() { const d = this.time - (this.wordsAt || -9), n = (this.words || '').length * .055; return this.words && d < n ? .22 + .22 * sin(d * 31) * sin(d * 13) : .0; }
  'enter'(dt, aspect, first) {
    const t = this.t; if (first) { this.words = ''; this.from = this.at ?? 2.02; this.sound.dive(); this.title = false; } const [eye, to] = this.drift(), L = this.wayLong || 2, at = mix(this.from, L + 1.3, ramp(.1, 2.9, t) ** 1.2), k = clamp((t - 1.1) / 2.7), hole = this.trail(1), p = k * k;
    this.open(aspect, DAWN, lerp(eye, add(hole, [-.01, -.03, .10]), 1 - (1 - p) ** 1.5), lerp(to, add(hole, [.01, .02, -.12]), ramp(0, .5, k)), mix(.72, 1.1, k)); this.worm.walk(this, { way: d => this.way(d), at, thick: THICK, long: 1.15, peek: ramp(1.0, 0, t), lid: -.4, smile: .6, sing: 0, loud: 0 }, dt); this.post.fade = ramp(3.9, 3.2, t);
    if (t > 4.6 && !this.said) { this.said = 1; this.say('It goes all the way back.', 1.9); } if (t > 4.2) { this.outside = false; this.dark(dt, aspect); this.post.fade = ramp(4.2, 4.6, t); } if (t > 6.8) { this.words = ''; this.go('number', 0); }
  }
  /** Black, with two eyes in it. */
  dark(dt, aspect) { this.night = true; this.cam = camera([0, 0, 1], [0, 0, 0], UPY, .8, aspect); const H = this.worm, t = this.time; this.deep = .5; H.path.fill(0); H.head.at = [.02 * sin(t * .6), .05 + .012 * sin(t * 1.1), 0]; H.head.r = .15; H.head.y = [0, 0, 1]; H.head.x = norm([-1, .06 * sin(t * .5), 0]); H.head.z = norm(cross(H.head.x, H.head.y)); H.face(this, { gaze: this.gaze(), lid: -.45, sing: this.mouth(), smile: .4, loud: 0, awake: 1 }, dt); H.head.neck = [0, -.5, -.86]; const z = [0, 0, 0]; this.look = { ...LOOKS[this.no], key: [.05, .04, .07], fill: [.03, .02, .06], foot: z, sky: [.012, .008, .02], ground: z, glow: z, house: 1, uv: 1, style: 0 }; this.post.exposure = 1; this.post.bloom = .12; }

  // ---- inside ----
  /** Which notes are sounding, for the lights and the feet. */
  hear() {
    this.loud.fill(0); let sing = 0; if (this.state === 'number') for (const e of this.events(this.beat - 6, this.beat)) { const t = this.beat - e.at, v = t < e.len ? .55 + .45 * exp(-t * 2) : exp(-(t - e.len) * 5) * .5, p = mod(e.note, 12); this.loud[p] = max(this.loud[p], v * [1, .7, .6][e.voice]); if (!e.voice) sing = max(sing, t < e.len ? .72 + .28 * exp(-t * 3) + .05 * sin(this.time * 34) : 0); } return sing;
  }
  events(a, b) { if (!this.tune) return a < 0 ? bach(0, max(0, b)) : bach(a, b); const B = this.base, old = a < B ? bach(max(0, a), min(b, B)) : []; return b > B ? [...old, ...round(this.tune, max(0, a - B), b - B).map(e => ({ ...e, at: e.at + B }))] : old; }
  /** The camera, moving from one shot to the next. */
  film(dt, aspect, going) {
    const list = SHOTS[this.no], [long, shot] = list[this.shot % list.length], b = this.beat, d = this.deep, was = this.shot ? list[(this.shot - 1) % list.length][1] : null; if (b - this.shotAt > long && going) { this.shotAt = b; this.shot++; this.memo2 = this.memo; this.memo = null; return this.film(dt, aspect, going); }
    const f = was ? ramp(0, 5, b - this.shotAt) : 1, A = shot(this, d, b - this.shotAt, this.memo ||= {}), C = f < 1 ? was(this, d, b - this.shotAt + list[(this.shot - 1) % list.length][0], this.memo2 || {}) : A, m = (x, y) => mix(x, y, f), eye = lerp(C.eye, A.eye, f), bpm = LOOKS[this.no].bpm / 60;
    // the way from one shot to another must not go through a wall: it climbs over
    const hop = f < 1 ? sin(f * PI) * .35 * abs(d) : 0; eye[2] += hop; const fall = m(C.fall, A.fall) * bpm * (1 + this.rush) * this.pace * (this.calm ? .3 : 1); this.phi += fall * dt; this.spin -= fall * dt * m(C.turn, A.turn) * TAU / 12; this.cam = camera(eye, lerp(C.to, A.to, f), norm(lerp(C.up, A.up, f)), m(C.fov, A.fov), aspect, this.roll || 0);
    const P = PERCH[this.no], a = P[(this.shot + P.length - 1) % P.length], z = P[this.shot % P.length]; const seat = (p, C) => C.near === undefined ? p : [C.near + p[0], ...p.slice(1)]; this.perch = f < 1 ? lerp(seat(a, C), seat(z, A), f) : seat(z, A);
  }
  house(dt, aspect, level) {
    const L = LOOKS[this.no], b = this.beat, sing = this.hear(); this.look = { ...L }; for (const k of ['key', 'fill', 'foot', 'sky', 'ground', 'glow']) this.look[k] = L[k].map(x => x * level);
    const wild = this.no === 4 ? ramp(4, 12, b) : 0, flip = this.no === 4 ? cos(max(0, b - 12) * PI / 24) : 1; this.deep = L.deep * (this.no === 4 ? clamp(flip * 1.6, -1, 1) : 1); this.twist = wild * .7 * sin(b * .11) + (this.no === 3 ? .5 * sin(b * .13) * ramp(8, 16, b) : 0); this.swell = wild * .05 + (this.no === 3 ? .06 * ramp(4, 12, b) : 0) + (this.no === 2 ? .02 : 0);
    if (this.calm) this.twist = this.swell = 0; this.film(dt, aspect, this.state === 'number'); const q = b * PI / 16; this.lamp = [1.1 * cos(q * .5 - 1), 1.1 * sin(q * .5 - 1), max(1.3, this.cam.eye[2] + .9)]; this.lamp2 = [-1.3 * cos(q * .3), -1.3 * sin(q * .3), max(.8, this.cam.eye[2] + .1)];
    const [u, lift, side, rise, size] = this.perch; this.worm.coat.set(COATS[this.no]); this.worm.crawl(this, { u, lift, side, rise, size, turn: 0, lid: sing > .3 ? -.35 - .3 * sing : -.62, sing: max(sing, this.mouth()), smile: .55, loud: sing, gaze: this.gaze() }, dt);
    const P = this.post; P.zoom = this.no === 4 ? .985 : .99; P.turn = this.no === 4 ? .012 * sin(b * .2) : 0; P.trail = L.trail; P.shift = this.no === 4 ? .02 : 0; P.bloom = L.bloom; P.exposure = L.exposure; P.foldTurn = b * .05; if (this.calm) P.trail = 0; if (L.fold && !this.calm) P.fold = ramp(28, 32, b) * ramp(52, 48, b) + ramp(68, 72, b); return sing;
  }
  'number'(dt, aspect, first) {
    const L = LOOKS[this.no], sec = 60 / L.bpm; if (first) { this.beat = -this.lead / sec; this.booked = 0; this.shot = 0; this.shotAt = 0; this.memo = null; this.pace = 1; this.base = 0; this.words = ''; this.sound.indoors(); this.sound.curtain(this.no, this.lead); } this.beat += dt / sec; this.pace = ease(this.pace, 1, 2, dt);
    this.house(dt, aspect, ramp(.1, 1.6, this.t)); this.sound.follow(this, sec); this.listen(); this.post.fade = 1; this.stopLabel = this.t > (this.no ? 4 : 9) ? STOPS[this.no] : '';
    if (!this.no && this.beat > 22 && !this.said) { this.said = 1; if (!this.touched) this.say('You can join in. Touch the stairs.', 5); } if (this.beat > 76) this.halt();
  }
  'stopping'(dt, aspect, first) { const t = this.t, sec = 60 / LOOKS[this.no].bpm, k = ramp(1.25, 0, t); this.pace = k; if (first) this.words = ''; this.beat += dt / sec * k * k; if (this.no === 5) { this.pace = 1 + t * 9; } this.house(dt, aspect, this.no === 5 ? 1 + t * 2 : ramp(1.45, .5, t)); if (this.no === 5) { this.post.fade = 1 + 6 * ramp(.5, 2, t); this.post.bloom = .1 + .8 * ramp(.6, 2, t); if (t > 2.2) this.go('out'); } else if (t > 1.6) this.go('pause'); }
  'pause'(dt, aspect, first) {
    const t = this.t, L = LINES[this.no]; if (first) this.sound.fresh(); this.dark(dt, aspect); this.post.fade = ramp(.2, .9, t); while (this.said < L.length && t > L[this.said][0]) { this.say(L[this.said][1], 2.2); this.said++; } if (this.no === 1 && t > 2.7 && !this.said2) { this.said2 = true; this.sound.hum(); } if (t > REST[this.no]) this.go('number', this.no + 1);
  }
  // ---- and out ----
  'out'(dt, aspect, first) { if (first) { this.words = ''; this.sound.fresh(); this.sound.outdoors(false); } this.end(dt, aspect); this.post.fade = mix(7, 1, ramp(0, 2.6, this.t)); this.post.bloom = mix(.9, DUSK.bloom, ramp(0, 2.4, this.t)); if (this.t > 3) { this.go('end'); } }
  'end'(dt, aspect, first) {
    const t = this.state === 'end' ? this.t : 0, [eye, to] = this.drift(); this.flip = 1; this.open(aspect, DUSK, add(eye, [.1, .1, .15 + .25 * ramp(2, 14, t)]), to); const L = this.wayLong || 2; this.worm.walk(this, { way: d => this.way(d), at: mix(L + .3, L - .13, ramp(1.2, 3.5, t)), thick: THICK, long: .8, peek: ramp(2, 4, t), gaze: this.gaze(), lid: mix(-.3, .5, ramp(14, 18, t)), sing: this.mouth(), smile: .7, loud: 0 }, dt);
    if (this.state === 'end') { if (t > 4.2 && !this.said) { this.said = 1; this.say('Out of the other, usually.', 3.2); } if (t > 8.2 && this.said === 1) { this.said = 2; this.say('I don’t think I will.', 3.4); } this.credit = t > 12.5; this.stopLabel = t > 12.5 ? 'Let it stay' : ''; }
  }
}
