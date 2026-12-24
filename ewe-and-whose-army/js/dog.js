// The dog. A handful of balls on a bent line, straight when it runs and curled up when it sleeps.
import { thing } from './land.js';
import { mix } from './shapes.js';
import { turn } from './flock.js';

const { sin, cos, max, min, hypot, atan2, PI, exp } = Math;
const BLACK = [.055, .05, .055], WHITE = [.93, .90, .84], RED = [.85, .09, .06], NOSE = [.02, .02, .02];

export class Dog {
  constructor(x = 0, y = 0) { Object.assign(this, { x, y, goX: x, goY: y, vx: 0, vy: 0, a: .6, speed: 0, step: 0, curl: 1, low: 1, wag: 0, kick: 0, twitch: 0, look: 0, z: 0, way: 0, carried: null, asleep: true, lying: true, far: 0, size: 1.75 }); }
  go(x, y) { this.goX = x; this.goY = y; }
  update(dt, t) {
    if (this.carried) { if (!this.asleep) { this.carried = null; this.vx = this.vy = 0; } else this.ride(dt); }
    const riding = !!this.carried, ex = this.goX - this.x, ey = this.goY - this.y, d = hypot(ex, ey), up = !this.lying; this.far = d;
    const want = up && d > .8 ? min(30, d * 2.1) : 0, k = 1 - exp(-dt * 6); if (!riding) { this.vx += (ex / (d || 1) * want - this.vx) * k; this.vy += (ey / (d || 1) * want - this.vy) * k; this.x += this.vx * dt; this.y += this.vy * dt; this.speed = hypot(this.vx, this.vy); }
    this.z = Math.max(0, this.z + (this.carried?.up ? 1 : -1) * dt * (this.carried ? 2.2 : 5)); this.z = min(this.z, 1.36);
    if (this.speed > .7) { const e = turn(atan2(this.vy, this.vx) - this.a); this.a += e * min(1, dt * 9); this.bend = mix(this.bend || 0, max(-.6, min(.6, e * .8)), min(1, dt * 8)); } else this.bend = mix(this.bend || 0, 0, min(1, dt * 5));
    this.step = (this.step + dt * (this.speed > .3 ? .9 + this.speed * .1 : 0)) % 1; this.curl += ((this.asleep ? 1 : 0) - this.curl) * (1 - exp(-dt * (this.asleep ? 1.6 : 9))); this.low += ((this.lying ? 1 : this.speed < 5 && d > .8 ? .45 : 0) - this.low) * (1 - exp(-dt * 7)); this.twitch *= exp(-dt * 5); this.kick *= exp(-dt * 2.5); this.wag += dt * (this.asleep ? 1.1 : 9 + this.speed * .2);
  }
  // Carried in its sleep to x, y. The bearers have a moment to get underneath first.
  ride(dt) {
    const c = this.carried, ex = c.x - this.x, ey = c.y - this.y, d = hypot(ex, ey); c.t += dt; if (!c.way) { c.way = true; this.way = atan2(ey, ex); }
    if (!c.go && (c.t > .3 && c.apart < 1 || c.t > 7)) { c.go = c.t; } c.up = c.go && d > .5; const v = c.go && this.z > 1 ? min(19, d * 1.3, (c.t - c.go) * 8) : 0, k = 1 - exp(-dt * 5); this.vx += (ex / (d || 1) * v - this.vx) * k; this.vy += (ey / (d || 1) * v - this.vy) * k; this.x += this.vx * dt; this.y += this.vy * dt; this.goX = this.x; this.goY = this.y; this.speed = 0;
    if (c.go && d < .6 && this.z < .1) this.carried = null;
  }
  parts(out, t) {
    const { size: S, a, curl, low } = this, run = min(1, this.speed / 9), f = this.step * PI * 2, K = mix(this.bend || 0, 1.62, curl), up = mix(.80, .40, low) - curl * .06 + run * .05 * sin(f * 2), breath = 1 + .035 * sin(t * 2.1) * (1 - run);
    const spine = s => { const q = K * s, x = Math.abs(K) < .02 ? s : sin(q) / K, y = Math.abs(K) < .02 ? 0 : (1 - cos(q)) / K; return [x * (1 + .05 * run * sin(f)), y - curl * .52, q]; };
    const put = (s, side, z, l, w, h, col, tilt = 0, spin = 0) => { const [x, y, q] = spine(s), px = x - sin(q) * side, py = y + cos(q) * side, c = cos(a), n = sin(a); thing(out, this.x + (px * c - py * n) * S, this.y + (px * n + py * c) * S, z * S + this.z, a + q + spin, l * S, w * S, h * S, col, 3, tilt); };
    const arch = run * .1 * sin(f); put(-.62, 0, up, .43, .31, .30, BLACK, arch); put(-.12, 0, up + .02, .50, .29 * breath, .29 * breath, BLACK); put(.38, 0, up + .03, .42, .32, .34, BLACK, -arch);
    put(.66, 0, up + .05, .22, .29, .28, WHITE); put(.55, 0, up - .1, .2, .335, .2, WHITE); put(.78, 0, up + .06, .10, .25, .24, RED);
    const hz = mix(up + .20 - (1 - low) * .0 + run * .02, .24, curl), nod = -.18 + .1 * run; put(1.0, 0, hz, .27, .21, .19, BLACK, nod, this.look); put(1.10, 0, hz + .09, .20, .055, .11, WHITE, nod, this.look); put(1.25, this.look * .1, hz - .05, .21, .105, .10, WHITE, nod, this.look); put(1.45, this.look * .16, hz - .06, .05, .05, .05, NOSE);
    for (const e of [1, -1]) put(.90 - .03 * run, e * (.17 + .05 * this.twitch * (e > 0 ? 1 : .2)), hz + .13, .13, .085, .07, BLACK, .3, e * (2.5 - run * .4 + this.twitch * sin(t * 40) * .3));
    for (const [s, e, p] of [[.46, 1, 0], [.46, -1, .7], [-.66, 1, PI], [-.66, -1, PI + .7]]) { const w = sin(f + p) * run, x = s + w * .42 + (low > .6 ? (s > 0 ? .34 : .14) * low : 0) * (1 - curl * .5), kick = s < 0 && e > 0 ? this.kick * sin(t * 34) * .16 : 0; put(x + kick, e * (.22 + .05 * low + .1 * this.kick * (s < 0 && e > 0 ? 1 : 0)), .24 - .12 * low + max(0, cos(f + p)) * .14 * run, mix(.10, .30, max(low, run * .7)), .075, mix(.26, .09, max(low, run * .4)), s > 0 ? WHITE : BLACK); }
    const w = this.asleep ? .05 * sin(this.wag) : sin(this.wag) * (.16 + .1 * (1 - low)); put(-1.12, w * .5, up - .02, .24, .12, .12, BLACK, 0, -w); put(-1.42, w * 1.3, up - .02, .24, .14, .13, BLACK, 0, -w * 1.6); put(-1.70, w * 2.3, up, .17, .10, .09, WHITE, 0, -w * 2);
  }
}
