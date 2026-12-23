// The evening, from the hook to the hook. Everything that moves is decided here, sixty times a second; stage.js only looks at it.
import { PI, TAU, sin, cos, min, max, abs, floor, round, exp, sqrt, hypot, atan2, hash, clamp, mix, mod, ramp, ease, add, sub, norm, len, lerp, cross, camera, stance } from './gl.js';
import { HOOK } from './room.js';
import { MOODS, blend, mood } from './moods.js';
export const STEP = 1 / 60, ROOMS = 7, GUESTS = ROOMS * ROOMS, SLEEPERS = 25, MANY = GUESTS + 1 + SLEEPERS, CELL = 12, HANG = 5.2;
/** When things happen, in bars of the waltz. */
export const AT = { mirror: 25, bow: 29, through: 30.4, duet: 32, leave: 40, room: 46, parade: 50, melt: 62, sea: 70, low: 85, still: 95, giant: 99, landed: 114, inside: 115, home: 123 };
export const START = { eye: [.35, 1.65, 5.75], look: [0, 3.95, 0], fov: 64 };
/** The bars on which the great lamp plays, and the ones on which the small ones reply. */
const NOTES = [100, 102, 104, 106], REPLIES = [109 + 2 / 3, 110, 110 + 2 / 3, 111];
/** What the reflection turns out to be wearing. */
const MOON = { a: [.16, .42, 1], b: [.55, .8, 1] };
/** They are a little smaller off the hook. */
const SMALL = 1.12;
const LONG = HOOK - HANG, GLOW = [1, .62, .32], INTO = norm(sub(START.look, START.eye)), C = [13, 0, -38], BIG = 22, BALL = .17 * BIG;
/** The dance card. */
const CARD = [[.3, '1. First waltz'], [AT.through + .3, '2. Excuse-me'], [AT.parade, '3. Conga'], [AT.sea, '4. General dancing'], [AT.giant + 1, '5. Ladies’ choice']];
/** Bars at which everybody twirls if nobody is leading. */
const TWIRLS = [[15, 16.4], [23, 24.6], [36, 37.8], [47.4, 49], [55, 56.6], [66, 67.6], [77, 79], [90, 92], [97, 99.6], [107, 109]];
const WARDROBE = [[[1, 1, 1], [1, 1, 1]], [[.08, .72, .5], [1, .42, .08]], [[1, .2, .48], [.12, .78, .95]], [[.05, .6, .42], [.95, .4, .08]], [[.42, .5, 1], [1, .3, .85]], [[1, .5, .56], [.8, .06, .2]], [[1, 1, 1], [1, .9, .95]], [[1, .1, .55], [.1, .85, 1]]];

/** One beat of the bell: a quick squeeze on the first of the bar, then a slow opening. */
export const pump = x => { x -= floor(x); return x < .2 ? ramp(0, .2, x) : 1 - ramp(.2, .85, x); };
const lamp = (row, p) => ({ row, p, hook: [p[0], HOOK, p[2]], tied: 1, v: [0, 0, 0], q: [0, 0, 0, 1], up: [0, 1, 0], yaw: hash(row) * 6, spin: 0, squeeze: 0, live: 0, flare: 0, lit: 0, loose: 0, scale: 1.35, kind: 0, seed: hash(row + 5), fade: 1, a: [1, 1, 1], b: [1, 1, 1], dye: 0, glow: GLOW, own: 0, role: 'room' });

export class Show {
  constructor(sound) {
    this.sound = sound; this.time = 0; this.left = 0; this.pointer = null; this.held = false; this.aspect = 2; this.lead = [0, 0]; this.dances = 0;
    this.all = []; for (let k = 0; k < GUESTS; k++) { const i = k % ROOMS - 3, j = floor(k / ROOMS) - 3; this.all.push(Object.assign(lamp(k, [i * CELL, HANG, j * CELL]), { cell: [i, j] })); }
    this.hero = this.all[(GUESTS - 1) / 2]; this.mate = this.all.find(c => c.cell[0] === 0 && c.cell[1] === -1); this.great = Object.assign(lamp(GUESTS, [C[0], 200, C[2]]), { hook: [0, -1, 0], fade: 0 }); this.guests = [...this.all]; this.all.push(this.great);
    this.sleepers = []; for (let k = 0; k < SLEEPERS; k++) { const i = k % 5 - 2, j = floor(k / 5) - 2; this.sleepers.push(Object.assign(lamp(GUESTS + 1 + k, [i * CELL, HANG, j * CELL]), { lit: 1 })); } this.rows = [...this.all, ...this.sleepers];
    this.reset(); this.go('dark'); this.S = {};
  }
  reset() {
    this.t = 0; this.bar = -1; this.swing = [0, 0, 0, 0]; this.rings = new Float32Array(24).map((_, i) => i % 4 === 2 ? 99 : 0); this.ring = 0; this.eye = START.eye; this.look = START.look; this.fov = START.fov; this.path = []; this.queue = []; this.hit = [0, 0, 0, 0]; this.peeked = 0; this.landed = false; this.crossed = false; this.twirling = 0; this.gust = 0; this.whirl = 0; this.pushed = 0; this.said = 0; this.twirled = 0;
    for (const c of this.guests) Object.assign(c, lamp(c.row, [0, 0, 0]), { cell: [c.row % ROOMS - 3, floor(c.row / ROOMS) - 3], lit: c.lit, seed: hash(c.row + 5 + this.dances * 311) }); for (const c of this.guests) { c.p = [c.cell[0] * CELL, HANG, c.cell[1] * CELL]; c.hook = [c.p[0], HOOK, c.p[2]]; } this.hero.role = 'hero'; this.mate.role = 'mate'; this.great.fade = 0; this.great.p = [C[0], 200, C[2]]; this.jumped = this.rows.map(c => c.row);
  }
  go(state) { this.state = state; this.t = 0; }
  /** Somebody asked. */
  ask() { if (this.state === 'wait') this.go('bow'); else if (this.state === 'thanks' && this.t > 5) { this.dances++; this.reset(); for (const c of this.guests) c.lit = 0; this.go('dark'); } }
  hold(on) { this.held = on && this.state === 'dance'; }
  /** A scroll: a shove on the hook, a spin in the air. */
  push(d) { this.pushed = this.time; if (this.state === 'dance') this.whirl = clamp(this.whirl + abs(d) / 150, 0, 1.4); else this.swing[2] = clamp(this.swing[2] + d * .0012, -.5, .5); }
  /** What the dance card says. */
  caption() {
    const b = this.bar, t = this.t; if (this.state === 'home') return t > .8 && t < 5.6 ? 'Carriages at dawn' : ''; if (this.state !== 'dance') return ''; for (const [at, name] of CARD) if (b > at && b < at + 4.2) return name;
    return b > 5.6 && b < 22 && !this.twirled ? 'Hold to twirl' : '';
  }
  splash(p, much) { this.rings.set([p[0], p[2], 0, much], this.ring++ % 6 * 4); }

  // ---- sixty times a second ----
  tick(dt) {
    this.time += dt; this.t += dt; const h = this.hero, { t, state } = this; for (let i = 2; i < 24; i += 4) this.rings[i] += dt; if (this.crossed) this.hit[3] += dt;
    if (state === 'dark') { h.lit = ramp(.4, 2.6, t); const n = floor(ramp(.4, 2.6, t) * 12); if (n > this.said) { this.said = n; this.sound.light(n); } if (t > 2.4) this.go(this.dances ? 'bow' : 'wait'); }
    if (state === 'dark' || state === 'wait' || state === 'bow' || state === 'home' || state === 'thanks') this.dangle(dt);
    if (state === 'bow') { const dip = ramp(0, .45, t) - ramp(.75, 1.15, t); h.squeeze = dip; h.p[1] -= .4 * dip; if (t > 1.35) { this.go('fall'); h.v = [0, 0, 0]; h.tied = 0; this.sound.drop(); } }
    if (state === 'fall') this.fall(dt);
    if (state === 'dance') this.dance(dt);
    if (state === 'home') { if (!this.said && t > 1) { this.said = 1; this.sound.morning(); } const out = ramp(2, 6, t); for (const c of this.guests) c.lit = 1 - out; if (t > 7) this.go('thanks'); }
    if (state !== 'dance' || this.bar < AT.through) this.reflect(dt);
    if (state === 'thanks') this.curtsey();
    if (state === 'dance' && this.bar > AT.bow && this.bar < AT.through) Object.assign(this.mate, { a: MOON.a, b: MOON.b, kind: 0, dye: ramp(AT.bow + .3, AT.through, this.bar), glow: lerp(GLOW, [.42, .68, 1.2], ramp(AT.bow + .3, AT.through, this.bar)) });
  }
  /** One of the reflections has not quite finished. */
  curtsey() { const m = this.mate, t = this.t, dip = ramp(3, 3.5, t) - ramp(3.9, 4.5, t); if (t > 3 && this.said < 2) { this.said = 2; this.sound.answer(); } m.squeeze = dip; m.p = add(m.p, [.1 * sin(t * 1.4) * (1 - ramp(5, 12, t)), -.45 * dip, 0]); m.lit = .55 * (ramp(2.6, 3.2, t) - ramp(4.8, 6.5, t)); }
  /** On the hook: a pendulum that the pointer can push. */
  dangle(dt) {
    const h = this.hero, s = this.swing, W = 9.8 / LONG; for (const k of [0, 1]) { s[k + 2] -= (s[k] * W + s[k + 2] * .35) * dt; s[k] += s[k + 2] * dt; }
    h.p = [sin(s[0]) * LONG, HOOK - LONG * cos(s[0]) * cos(s[1]), sin(s[1]) * LONG]; h.yaw += (.05 * sin(this.time * .3) + s[2] * .3) * dt; h.up = norm([-s[0], 1, -s[1]]); h.q = stance(h.yaw, h.up);
  }
  fall(dt) {
    const h = this.hero, { t } = this; h.v[1] -= 15 * dt * (1 - h.live); h.live = ramp(.45, .8, t); h.loose = ramp(.35, 1.2, t); if (h.live > 0) h.v[1] = ease(h.v[1], 2.4 * h.live, 8 * h.live, dt); h.p = add(h.p, h.v, dt); h.squeeze = ramp(.42, .7, t) * (1 - ramp(.8, 1.4, t));
    if (t > .6 && !this.landed) { this.landed = true; this.splash(h.p, 1.5); } this.pose(h, [0, 0, 0], dt); if (t > 1.15) { this.go('dance'); this.bar = -1 / 3; this.sound.cue(this.bar); }
  }
  /** Points the bell where it is going and lets the skirts out when it spins. */
  pose(c, a, dt) { const n = c.nod || 0, lean = norm([a[0] * .04 + c.v[0] * .1, 1, a[2] * .04 + c.v[2] * .1 - n * .62]); c.up = norm(lerp(c.up, lean, 1 - exp(-5 * dt))); c.yaw += c.spin * dt; c.flare = ease(c.flare, min(1.45, c.spin * c.spin / 36), 4, dt); c.q = stance(c.yaw, c.up); }
  steer(c, to, dt, k = 7) { const a = [0, 0, 0]; for (let i = 0; i < 3; i++) { a[i] = clamp((to[i] - c.p[i]) * k - c.v[i] * 1.8 * sqrt(k), -40, 40); c.v[i] += a[i] * dt; c.p[i] += c.v[i] * dt; } this.pose(c, a, dt); }
  /** Bars a second. It starts slowly, as a waltz should. */
  tempo() { return mix(.64, .86, ramp(0, 24, this.bar)) - .12 * ramp(AT.giant, AT.landed, this.bar); }

  dance(dt) {
    const h = this.hero, m = this.mate; this.bar += dt * this.tempo(); const b = this.bar, auto = TWIRLS.some(([x, y]) => b > x && b < y) && !(this.pointer && this.time - this.pointer.since < 5), up = this.held || auto || this.whirl > .25; if (this.time - this.pushed > .3) this.whirl = max(0, this.whirl - dt * .8);
    // a twirl spreads: everybody near enough joins in, and it is also how a lamp changes its dress
    if (up) { if (!this.twirling) this.sound.sweep(); this.twirling += dt; this.gust = min(1, this.gust + dt * 1.2); if (this.twirling > .45 && !this.changed && (!auto || b > AT.room)) { this.changed = true; h.wants = h.kind % 7 + 1; if (!auto) this.twirled++; } } else { this.twirling = 0; this.changed = false; this.gust = max(0, this.gust - dt * .5); }
    this.dress(h, dt); h.live = h.loose = 1; h.lit = 1; h.nod = this.bowing(b); h.squeeze = h.nod || pump(b); h.spin = ease(h.spin, up ? 9 : 1.5 + .8 * pump(b), up ? 2 : 1.1, dt);
    const to = this.route(b), { right, upward } = this.axes, hall = b < AT.leave || b > AT.room && b < AT.parade ? 1 : b < AT.sea ? .25 : 1.6, calm = 1 - ramp(AT.landed - 2, AT.landed, b); let goal = add(add(to, right, this.lead[0] * 1.6 * hall * calm), upward, this.lead[1] * calm * 1.1); goal[1] = clamp(goal[1], 2.3, b < AT.sea ? 5.4 : 12); if (b < AT.leave) { goal[0] = clamp(goal[0], -3.5, 3.5); goal[2] = clamp(goal[2], -4, 3.5); }
    this.steer(h, goal, dt, b > AT.sea ? 5 : 7); h.scale = mix(1.35, SMALL, ramp(0, 3, b)) * (1 - ramp(AT.landed + .4, AT.inside + 1.2, b)); h.fade = 1 - ramp(AT.inside + .4, AT.inside + 1.2, b);
    if (b > AT.sea - 1 && b < AT.landed && floor(b) !== this.beat) { this.beat = floor(b); this.splash(this.beat % 2 ? m.p : h.p, .7); }
    const end = this.path.at(-1); if (!end || len(sub(h.p, end)) > .1) { this.path.push([...h.p]); if (this.path.length > 900) this.path.splice(0, 200); }
    if (b > AT.through) { if (!this.crossed) { this.crossed = true; this.hit = [0, m.p[1], -6, 0]; } this.partner(b, dt); this.others(b, dt); } if (b > AT.giant) this.descend(b, dt);
    if (b >= AT.home) this.arrive();
  }
  bowing(b) { return b > AT.bow && b < AT.bow + 1.2 ? ramp(AT.bow, AT.bow + .45, b) - ramp(AT.bow + .75, AT.bow + 1.2, b) : 0; }
  /** Changes into what it wants to wear, by way of nothing. */
  dress(c, dt) { if (c.wants !== undefined) { c.dye = max(0, c.dye - dt * 5); if (c.dye === 0) { c.kind = c.wants; const [a, b] = WARDROBE[c.kind]; c.a = a; c.b = b; c.wants = undefined; c.dressed = true; } } else if (c.dressed) c.dye = min(1, c.dye + dt * 2.2); this.shine(c); }
  shine(c) { const l = c.a.map((v, i) => v * .55 + c.b[i] * .45), k = 1.15 / max(...l); c.glow = lerp(GLOW, l.map(v => v * k), c.dye * .8); }
  /** Where the leader goes. */
  route(b) {
    const A = b * TAU / 8, r = 1.6 * ramp(0, 6, b), s = b * TAU / 2, solo = [sin(A) * r + .35 * sin(s), 3.3 + .35 * sin(A * .5) + .3 * pump(b - .12), .35 * cos(s) - cos(A) * r + r * .3]; if (b < AT.mirror) return solo;
    const glass = [0, 3.5 - .3 * this.bowing(b), -4.1]; if (b < AT.through) return lerp(solo, glass, ramp(AT.mirror, AT.bow - .6, b));
    const pair = this.couple(b, 0, [0, 0]); if (b < AT.leave) return lerp(glass, pair, ramp(AT.through - .1, AT.duet + .4, b));
    const start = [0, 3.6, 0], go = b < AT.room ? -CELL * ramp(AT.leave - 1.5, AT.room + 1, b) : -CELL; if (b < AT.room) return lerp(pair, [0, 3.2 + .3 * pump(b - .1), go], ramp(AT.leave - .5, AT.leave + 2, b));
    const w = (b - AT.room) / (AT.parade - AT.room), loop = [2.5 * sin(w * PI) * 1.1, 3.6 + .3 * pump(b - .1), -CELL - .2 - 2.2 * sin(w * TAU) * .8]; if (b < AT.parade) return loop;
    const z = -CELL - 2.3 * (b - AT.parade), walk = [2.3 * sin(PI * (z + 6) / CELL) * (1 - ramp(AT.melt - 3, AT.melt, b)), 3.4 + .35 * pump(b - .1), z]; if (b < AT.melt) return walk;
    const o = (b - AT.melt) * TAU / 16, R = 13 - 10.8 * ramp(82, AT.still, b), ring = [C[0] - R * cos(o), 3.8 + 1.5 * sin(o * 1.5) * ramp(AT.melt, 68, b) + .4 * pump(b - .1), C[2] - R * sin(o)]; if (b < AT.landed) { const k = ramp(AT.giant + 5, AT.landed - 3, b), q = b * TAU / 6; return lerp(ring, [C[0] + sin(q) * 7.4, 4.4 + .3 * pump(b), C[2] + cos(q) * 7.4], k); }
    return lerp([C[0] + sin(b * TAU / 6) * 7.4, 4.4, C[2] + cos(b * TAU / 6) * 7.4], this.orb(), ramp(AT.landed, AT.inside, b));
  }
  /** Two of them turning round one spot. */
  couple(b, half, [x, z], r = 1.85) { const a = (b - AT.duet) * TAU / 4 + half * PI; return [x + sin(a) * r, 3.25 + .25 * sin(b * .8 + half * 2) + .3 * pump(b - .1), z + cos(a) * r]; }
  /** The reflection that was asked. */
  partner(b, dt) {
    const m = this.mate, { a, b: pale } = MOON; m.a = a; m.b = pale; m.dye = 1; m.glow = [.42, .68, 1.2]; m.live = m.loose = m.lit = 1; m.scale = SMALL; m.squeeze = pump(b - .06); m.spin = ease(m.spin, 1.5 + 6.5 * this.gust, 2, dt);
    let to; if (b < AT.leave) to = lerp([0, 3.5, -7.6], this.couple(b, 1, [0, 0]), ramp(AT.through + .1, AT.duet + .8, b)); else { const back = this.behind(3.5), ring = b > AT.still - 6 ? this.couple(b, 1, [C[0], C[2]], mix(5, 2.4, ramp(AT.still - 6, AT.still, b))) : back; to = lerp(this.couple(b, 1, [0, 0]), lerp(back, ring, ramp(AT.still - 6, AT.still - 2, b)), ramp(AT.leave, AT.leave + 2.5, b)); if (b > AT.giant + 4) to = lerp(to, this.swarm(m, b), ramp(AT.giant + 4, AT.landed - 3, b)); }
    this.steer(m, to, dt, 6);
  }
  /** The spot this many metres back along the way the leader came. */
  behind(d) { const i = this.path.length - 1 - round(d * 10); return i >= 0 ? this.path[i] : add(this.path[0], [0, 0, 1], -i * .1); }
  others(b, dt) {
    const h = this.hero, reach = (b - AT.leave) * 3.4, ci = round(this.eye[0] / CELL), cj = round(this.eye[2] / CELL);
    for (const c of this.guests) {
      if (c.role === 'hero' || c.role === 'mate') continue; const near = len(sub(c.p, h.p));
      // rooms that fall behind come round again in front
      if (c.role === 'room') { const i = ci + mod(c.cell[0] - ci + 3, ROOMS) - 3, j = cj + mod(c.cell[1] - cj + 3, ROOMS) - 3; if (i !== c.cell[0] || j !== c.cell[1]) { c.cell = [i, j]; c.p = this.home(c, b); c.v = [0, 0, 0]; c.hook = [i * CELL, HOOK, j * CELL]; c.seed = hash(i * 31 + j * 77 + 9 + this.dances * 501); c.dressed = false; c.dye = 0; c.wants = undefined; this.jumped.push(c.row); } }
      if (!c.dressed && c.wants === undefined && b > AT.leave + 1 && near < reach) { c.wants = 1 + floor(hash(c.seed * 999) * 6.999); }
      if (c.dressed && !c.dyed) { c.dyed = 1; if (c.kind !== 6 && c.kind !== 3) { const turn = floor(hash(c.seed * 777) * 3), sw = hash(c.seed * 555) > .5; const f = v => [v[turn], v[(turn + 1) % 3], v[(turn + 2) % 3]]; [c.a, c.b] = sw ? [f(c.b), f(c.a)] : [f(c.a), f(c.b)]; } } if (!c.dressed) c.dyed = 0;
      // some of them fall in behind
      if (c.role === 'room' && b > AT.parade - 1 && b < AT.sea && this.queue.length < 11 && c.dressed && near < 15 && c.p[2] > h.p[2] + 1 && this.time - (this.last || 0) > .75) { c.role = 'line'; this.last = this.time; this.queue.push(c); c.place = this.queue.length; }
      c.live = max(c.live, h.live); c.loose = 1; c.lit = ease(c.lit, 1, 2, dt); c.tied = 0; c.scale = ease(c.scale, SMALL + .16 * c.seed, 1, dt); c.own = min(1, c.own + dt * .5); const o = c.seed * .3; c.squeeze = pump(b - o * .6); c.spin = ease(c.spin, 1.2 + c.seed + this.gust * 7 * ramp(26, 5, near), 2, dt); this.dress(c, dt);
      let to = c.role === 'line' ? add(this.behind(3.5 * (c.place + 1)), [0, 1, 0], .5 * sin(b * 1.6 - c.place * .7) + .3 * pump(b - o)) : this.home(c, b); if (b > AT.giant + 2) to = lerp(to, this.swarm(c, b), ramp(AT.giant + 2 + c.seed * 3, AT.landed - 1, b)); this.steer(c, to, dt, c.role === 'line' ? 6 : 4);
    }
  }
  /** A turn round its own room, or, once there are no walls, round the one next door. */
  home(c, b) { const [i, j] = c.cell, open = ramp(AT.melt + 2, AT.sea + 6, b), a = b * TAU / 6 + c.seed * TAU, own = [i * CELL + 2 * sin(a), 3.9 + 1.2 * sin(b * .35 + c.seed * 9), j * CELL + 2 * cos(a)], g = floor(i / 2), A = b * TAU / 5 + hash(g * 13 + j * 7) * TAU + (i & 1) * PI, r = 2.5, both = [(g * 2 + .5) * CELL + sin(A) * r, 3.8 + 1.6 * sin(b * .3 + g * 2 + j * 1.3), j * CELL + cos(A) * r]; return lerp(own, both, open); }
  /** Up round the great lamp, like moths. */
  swarm(c, b) { const a = b * TAU / (9 + c.seed * 6) + c.seed * 40, r = 9 + 11 * hash(c.row * 3 + 1), y = 4 + 24 * hash(c.row * 5 + 2) * ramp(AT.giant + 4, AT.landed + 4, b); return [C[0] + sin(a) * r, y + sin(b + c.seed * 9), C[2] + cos(a) * r]; }
  /** Something very large would like to join in. */
  descend(b, dt) { const g = this.great, k = ramp(AT.giant, AT.landed, b); g.fade = 1; g.scale = BIG; g.kind = 9; g.live = 1; g.loose = 0; const note = NOTES.reduce((n, x) => b >= x ? b - x : n, 9), ring = exp(-note * 1.6); g.lit = ramp(AT.giant, AT.giant + 4, b) * (.75 + .9 * ring); g.yaw += dt * .1; g.squeeze = ramp(0, .25, note) * exp(-max(0, note - .25) * 2.2) * .8; g.p = [C[0], 5.4 + 1.05 * BIG + 78 * (1 - k) ** 1.6, C[2]]; g.q = stance(g.yaw, [0, 1, 0]); g.glow = GLOW; }
  orb() { return add(this.great.p, [0, -1.05 * BIG, 0]); }
  /** Out of the crystal and back into the room. */
  arrive() { this.reset(); for (const c of this.guests) { c.lit = 1; } this.swing = [0, 0, .05, .04]; this.hero.yaw = 0; this.go('home'); }
  /** The mirrors do what mirrors do: every other room is the wrong way round. */
  reflect(dt) {
    const h = this.hero; for (const c of this.guests) {
      if (c === h) continue; const [i, j] = c.cell, sx = i & 1 ? -1 : 1, sz = j & 1 ? -1 : 1, d = hypot(i, j); let [x, y, z, w] = h.q; if (sx < 0) { y = -y; z = -z; } if (sz < 0) { x = -x; y = -y; }
      c.p = [i * CELL + sx * h.p[0], h.p[1], j * CELL + sz * h.p[2]]; c.v = [sx * h.v[0], h.v[1], sz * h.v[2]]; c.q = [x, y, z, w]; c.yaw = h.yaw * sx * sz; for (const k of ['squeeze', 'live', 'flare', 'loose', 'tied', 'kind', 'dye', 'a', 'b', 'glow', 'scale']) c[k] = h[k]; if (this.state === 'dark') c.lit = ramp(.4 + d * .3, 2.6 + d * .3, this.t); else if (this.state !== 'home' && this.state !== 'thanks') c.lit = ease(c.lit, h.lit, 1.5, dt);
    }
  }
  /** Goes straight to a bar, for looking at one part of the evening. Everything before it is danced through unseen. */
  skip(bar) { this.go('fall'); this.hero.lit = 1; this.hero.tied = 0; for (const c of this.guests) c.lit = 1; while (this.bar < bar && this.state !== 'home') { this.tick(STEP); if (this.time * 60 % 2 < 1) this.shoot(STEP * 2); } this.jumped = this.rows.map(c => c.row); this.peeked = 0; this.sound.cue(this.bar); }
  get axes() { const z = norm(sub(this.eye, this.look)), right = norm(cross([0, 1, 0], z)); return { right, upward: cross(z, right) }; }

  // ---- once a frame ----
  /** Advances by real time and returns everything the stage needs to draw it. `record` is called after each tick. */
  step(dt, aspect, record) {
    const P = this.pointer; this.aspect = aspect; if (P) for (const k of [0, 1]) { const to = P.on && (this.held || this.time - P.since < 6) ? P.at[k] : 0; if ((this.state === 'wait' || this.state === 'thanks') && P.on) this.swing[k + 2] += clamp((P.at[k] - this.lead[k]) * (k ? -.5 : 1), -.6, .6) * min(1, dt * 9) * .32; this.lead[k] = ease(this.lead[k], to, 5, dt); }
    if (this.state === 'wait' || this.state === 'thanks') { const j = abs(this.swing[2]) + abs(this.swing[3]); if (j > .06 && this.time - (this.rang || 0) > .22) { this.rang = this.time; this.sound.tinkle(min(1, j * 2.5)); } }
    this.left += min(dt, .1); while (this.left >= STEP) { this.left -= STEP; this.tick(STEP); record(this.rows, this.jumped); this.jumped = []; } this.shoot(dt); if (this.state === 'dance') this.sound.play(this.bar, this.tempo()); this.sound.mood({ trip: this.S.trip || 0, sea: this.S.sea || 0, spin: this.state === 'dance' ? this.hero.spin : 0 }); return this.S;
  }
  /** Where the camera would like to be: [eye, look, field of view, how fast it gets there]. */
  shot() {
    const h = this.hero.p, b = this.bar, dancing = this.state === 'dance'; if (!dancing && this.state !== 'fall') return [START.eye, START.look, START.fov, 1.2];
    const orbit = (a, r, y) => [clamp(sin(a) * r, -5.3, 5.3), y, clamp(cos(a) * r, -5.3, 5.3)];
    if (b < AT.mirror) return [orbit(.82 + max(0, b) * .052, 6, 2 + .5 * sin(b * .2)), lerp([0, 3.4, 0], h, .55), 64, 1.3];
    if (b < AT.duet) { const k = ramp(AT.mirror, AT.bow, b); return [lerp(orbit(.82 + b * .052, 5.6, 2.2), [3.7, 2.3, .9], k), lerp(lerp([0, 3.5, 0], h, .55), [.1, 3.45, -5.4], k), 62, 1.7]; }
    if (b < AT.leave) { const k = ramp(AT.duet, AT.duet + 3, b); return [lerp([3.7, 2.3, .9], [4.9 * cos((b - AT.duet) * .11), 2, 5.3 * sin((b - AT.duet) * .13) + .6], k), lerp([.1, 3.45, -5.4], [0, 3.3, 0], k), 70, 1.2]; }
    if (b < AT.room) { const k = ramp(AT.leave - .5, AT.leave + 3, b); return [[.5 * sin(b), 2.7, clamp(h[2] + 8.6, -4.2, 5.2)], lerp([0, 3.4, 0], [h[0] * .7, 3.5, h[2] - 1], k), 62, 1.8]; }
    if (b < AT.parade) { const k = (b - AT.room) / 4; return [[-2.8 * ramp(.3, .5, k) * (1 - ramp(.56, .76, k)), 2.4, -4.2 - 14.6 * ramp(0, 1.02, k)], h, 64, 2.6]; }
    if (b < AT.melt) return [[.3 * sin(b * .7), 3.3 + .3 * sin(b * .5), h[2] - 8], [0, 3, h[2] + 2.5], 64, 3];
    const ang = -2.68 - (b - AT.melt) * .052, up = ramp(AT.melt, 73, b), low = ramp(AT.low - 3, AT.low + 5, b), still = ramp(AT.still - 5, AT.still + 1, b), into = ramp(AT.giant + 3, AT.landed - 2, b); let R = mix(14.5, 29, up) - 15 * low - 3.5 * still, y = mix(3.3, 14.5, up) - 12 * low - .7 * still, a = mix(ang, 2.6 * TAU / TAU - TAU + .74 - 2.6, into), look = lerp([0, 3, h[2] + 2.5], lerp([C[0], 2, C[2]], h, .3), ramp(AT.melt, 68, b));
    const back = [-INTO[0], 0, -INTO[2]], to = atan2(back[0], back[2]), from = ang; a = mix(from, to - TAU * round((to - from) / TAU), into); let eye = [C[0] + sin(a) * R, y, C[2] + cos(a) * R];
    if (b > AT.still + 1) { const w = ramp(AT.still + 1, AT.giant + 3, b) - ramp(AT.giant + 7, AT.landed - 1, b); eye = [C[0] + sin(a) * (R + 56 * w), y + 1.2 * w, C[2] + cos(a) * (R + 56 * w)]; }
    if (b > AT.giant) { const orb = this.orb(), sight = [C[0], mix(min(orb[1] * .75 + 13, 42), min(orb[1] + 4, 26), ramp(AT.giant + 7, AT.landed - 2, b)), C[2]], k = ramp(AT.giant, AT.giant + 3, b), dist = mix(12.5, BALL + .16, ramp(AT.inside, AT.home - .6, b) ** .8), near = ramp(AT.landed - 1.5, AT.inside + 1.5, b); look = lerp(look, sight, k); eye = lerp(eye, add(orb, INTO, -dist), near); eye[1] = max(eye[1], .7); look = lerp(look, add(eye, INTO, 10), ramp(AT.landed - 2, AT.inside + 3, b)); return [eye, look, mix(68, START.fov, ramp(AT.inside, AT.home - 1, b)), mix(2.4, 9, near)]; }
    return [eye, look, 64, 1.6];
  }
  shoot(dt) {
    const h = this.hero, b = this.bar, { state, time: T } = this, dancing = state === 'dance', [eye, look, fov, speed] = this.shot(), k = state === 'dark' || state === 'home' ? 1 : 1 - exp(-speed * dt); this.eye = lerp(this.eye, eye, k); this.look = lerp(this.look, look, k); this.fov = mix(this.fov, fov, k); const breath = state === 'home' || b > AT.inside ? 0 : 1;
    if (dancing && b > AT.home - .25) { this.eye = eye; this.look = look; } const cam = camera(add(this.eye, [sin(T * .31) * .05 * breath, sin(T * .43) * .04 * breath, 0]), this.look, this.fov * PI / 180, this.aspect);
    const day = MOODS.dawn, M = state === 'home' ? day : state === 'thanks' ? day : dancing ? mood(b) : MOODS.night, W = M.trip * (state === 'thanks' ? 0 : 1), hue = i => .5 + .5 * cos(T * .21 + i * 2.1 + 2.4), wall = M.wall.map((v, i) => mix(v, (.02 + .30 * hue(i) ** 2), min(1, W * 1.1)));
    const plink = this.plink(b), melt = ramp(AT.melt - 3.5, AT.sea + 1, b), roof = ramp(AT.melt - 2, AT.sea - 1, b);
    Object.assign(this.S, M, { cam, wall, all: this.all, bar: max(0, b), between: this.left / STEP, clock: T, plink: dancing ? plink : 0, rings: this.rings, hit: this.hit, focus: h.p, wave: [h.p[0], h.p[2], (b - AT.leave) * 3.4], ray: state === 'home' || state === 'thanks' ? [-.5, -1, -.42] : [.42, -1, .5], sight: 64, reach: 3, bend: .5 * (1 - ramp(AT.home - 4.5, AT.home - .8, b)), clear: 1 - ramp(AT.home - 4, AT.home - 1, b), ball: this.great.fade && dancing ? [...this.orb(), BALL] : null, gold: M.gold.map(x => x * (.25 + .75 * h.lit)) });
    if (this.gentle) for (const k of ['sway', 'wild', 'fringe']) this.S[k] *= .25; if (dancing) Object.assign(this.S, { gone: melt, top: roof, sea: ramp(AT.melt + 1, AT.sea + 2, b), glass: M.glass * (1 - ramp(AT.through + .5, AT.duet + 3, b)) }); if (state === 'home') this.S.spot *= ramp(.2, 3.5, this.t); this.S.net *= 1 - .8 * ramp(.35, 1.1, h.flare); if (state !== 'dance') this.S.farther *= state === 'dark' ? ramp(1.6, 3.4, this.t) : 1;
    this.S.dawn = { ...this.S, ...day, all: this.sleepers, ball: null, gone: 0, top: 0, sea: 0, bar: 0, hit: [0, 0, 0, 0], ray: [-.5, -1, -.42], plink: 0 }; this.S.peek = dancing && b > AT.sea + 2 && this.peeked < 6 ? this.peeked++ : -1;
  }
  /** How hard the crystals ring right now. The tune leaves two beats open for them, twice in every four bars. */
  plink(b) { if (b < 0) return 0; if (b > AT.still) return REPLIES.reduce((k, x) => b >= x ? exp((x - b) * 5) * 1.6 : k, 0); const B = mod(b, 32), f = mod(B, 4); if (B > 25) return exp(-mod(b, 1) * 5) * .5; let last = 9; for (const x of [5 / 3, 2, 8 / 3, 3]) if (f >= x) last = f - x; return exp(-last * 6); }
}
