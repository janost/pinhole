// The whale. He is never drawn: this only says where he is, and the sheet lies over him.
import { TAU, PI, min, max, abs, sin, cos, exp, sqrt, hypot, atan2, clamp, mix, ramp, ease } from './gl.js';

export const LONG = 104;                                        // ems, nose to flukes
/** His measurements, for the shader: a row seen from above, a row for the flukes standing up, a row for the head standing up. */
export function shape() {
  const W = 256, out = new Float32Array(W * 4 * 4), line = pts => x => { let i = 1; while (i < pts.length - 1 && x > pts[i][0]) i++; const [a, b] = [pts[i - 1], pts[i]], t = clamp((x - a[0]) / (b[0] - a[0])); return mix(a[1], b[1], t * t * (3 - 2 * t) * .5 + t * .5); };
  const wide = line([[0, .036], [.02, .058], [.06, .07], [.2, .076], [.34, .088], [.45, .09], [.58, .074], [.7, .05], [.8, .03], [.88, .017], [.94, .012], [1, .004]]), tall = line([[0, .05], [.05, .078], [.3, .088], [.42, .094], [.55, .084], [.6, .078], [.63, .084], [.66, .069], [.68, .068], [.7, .062], [.725, .061], [.75, .053], [.8, .045], [.9, .026], [1, .012]]);
  const span = line([[.86, .004], [.9, .02], [.93, .062], [.96, .108], [.985, .128], [1, .11]]), thin = line([[.86, .004], [.9, .016], [1, .012]]);
  // What stands up out of the water is measured along the cloth that lies over it: how far from the tip, half as wide as this, half as thick as that.
  const flukeZ = line([[0, 0], [5, .9], [9, 2.4], [14, 6], [22, 14], [64, 56]]), flukeW = line([[0, 0], [5, 13.2], [8, 14.8], [11, 13], [14, 9], [17, 4.8], [20, 2.6], [24, 2], [32, 3.2], [44, 6], [64, 8]]), flukeT = line([[0, .3], [4, .6], [10, .9], [16, 1.5], [22, 2.3], [32, 3.8], [44, 6.2], [64, 8]]);
  const headZ = line([[0, 0], [3, .25], [5, .9], [6.4, 2], [7.6, 3.4], [64, 60]]), headW = line([[0, 0], [3, 2.9], [5.4, 5], [7, 6.2], [9, 6.8], [20, 7.2], [30, 7.8], [40, 9.2], [50, 8.6], [64, 5]]);
  const headT = line([[0, 0], [3, 3.1], [5.4, 5.4], [7, 7.2], [9, 8.4], [20, 9.2], [30, 9.4], [40, 9.6], [50, 8.4], [64, 5]]), throat = line([[0, 0], [3, 3], [5.4, 4.8], [7, 5.2], [10, 4.2], [18, 4.9], [27, 7], [35, 9.6], [43, 10.6], [52, 9], [64, 5]]);
  for (let i = 0; i < W; i++) { const x = i / (W - 1), k = x * 64; [0, 1].forEach(r => out.set([wide(x), tall(x), x < .86 ? 0 : span(x), x < .86 ? 0 : thin(x)], (r * W + i) * 4)); out.set([flukeW(k), flukeT(k), flukeZ(k), 0], (2 * W + i) * 4); out.set([headW(k), headT(k), headZ(k), throat(k)], (3 * W + i) * 4); }
  return { data: out, w: W, h: 4 };
}

export class Whale {
  /** `does` hears about what he does: blow(x, y), dip(x, y, wide, strength), crash(x, y, heading). */
  constructor(sheet, does) { Object.assign(this, { sheet, does, x: sheet.wide * .62, y: sheet.high * .5, way: 2.6, z: -30, pitch: 0, turn: 0, phase: 0, speed: 9, stroke: 1, solid: 1, t: 0, mood: 'cruise', left: 30, want: null, up: null, blows: 0, clock: 0 }); this.goal = [this.x - 100, this.y + 30]; this.depth = -7; }
  become(mood, left) { this.mood = mood; this.t = 0; this.left = left; }
  /** Asks him to pass under a place. If he is a long way off he turns up nearby, where nobody is looking yet. */
  call(x, y) {
    if (this.mood !== 'cruise' && this.mood !== 'rest' && this.mood !== 'deep') return; const S = this.sheet; let dx = x - this.x, dy = y - this.y, far = hypot(dx, dy) || 1;
    if (far > 165 || this.mood === 'deep') { const side = x < S.wide / 2 ? 1 : -1; this.x = x + side * 125; this.y = clamp(y + (Math.random() - .5) * 70, 40, S.high - 40); this.z = -17; this.way = atan2(y - this.y, x - this.x); this.turn = 0; this.become('cruise', 40); dx = x - this.x; dy = y - this.y; far = hypot(dx, dy); }
    this.left = max(this.left, this.t + 22); this.want = [x, y]; this.goal = [x + dx / far * 70, y + dy / far * 70];
  }
  roam() { const { sheet: s } = this, r = Math.random; this.goal = [mix(s.shore + 75, s.wide - 60, r()), mix(60, s.high - 60, r())]; this.want = null; }
  step(dt) {
    this.t += dt; this.clock += dt; const S = this.sheet, m = this.mood, deep = m === 'deep' || m === 'breach';
    // steering
    const dx = this.goal[0] - this.x, dy = this.goal[1] - this.y, far = hypot(dx, dy); if (far < 26 && m !== 'sound') this.roam();
    const aim = m === 'rest' ? -PI / 2 : atan2(dy, dx); let off = aim - this.way;   // before he goes down he turns his back on the reader
    off -= TAU * Math.round(off / TAU); const rate = clamp(off * .5, -.22, .22) * (m === 'sound' ? 0 : 1); this.turn = ease(this.turn, rate, 1.2, dt); this.way += this.turn * dt;
    const pace = { cruise: this.want ? 13 : 9.5, rest: 6, sound: 7, deep: 16, breach: 0 }[m]; this.speed = ease(this.speed, pace, .8, dt); this.x += cos(this.way) * this.speed * dt; this.y += sin(this.way) * this.speed * dt; this.phase += dt * (.75 + this.speed * .055);
    // depth
    if (m === 'cruise') { this.depth = this.want ? -5.2 : -7 + 1.6 * sin(this.clock * .13); if (this.t > this.left) { this.become('rest', 13.5); this.blows = 0; } }
    if (m === 'rest') { this.depth = -2.6 + .7 * sin(this.t * 1.1); if (this.t > 2.6 + this.blows * 4.2 && this.blows < 3) { this.blows++; this.does.blow(...this.at(.04, -.012), this.way); } if (this.t > this.left) this.dive(); }
    if (m === 'sound') { this.depth = mix(-2, -34, ramp(.6, 5, this.t)); this.pitch = ease(this.pitch, .2, .8, dt); if (this.t > 7.4) { this.up = null; this.become('deep', 6 + Math.random() * 7); this.roam(); } } else this.pitch = ease(this.pitch, 0, 1, dt);
    if (m === 'deep') { this.depth = -34; if (this.t > this.left) { if (!this.gentle && (this.leap ?? Math.random() < .4)) this.breach(); else this.become('cruise', 24 + Math.random() * 18); this.leap = undefined; } }
    if (m === 'breach' && this.t > 9) { this.up = null; this.become('cruise', 26); this.z = -16; }
    this.z = ease(this.z, this.depth, m === 'sound' ? 2 : .55, dt); this.stroke = ease(this.stroke, m === 'rest' ? .35 : m === 'sound' ? .1 : 1, 1, dt);
    if (this.up) this.stand(dt);
    // he pushes the water in front of him
    const near = ramp(-13, -3, this.z); if (near > 0 && !deep) { this.does.dip(...this.at(-.02), 9, .02 * near * this.speed / 10); this.does.dip(...this.at(.95), 7, -.02 * near * this.speed / 10 * (1 + sin(this.phase))); }
  }
  /** A point of his body: s from the nose (0) to the flukes (1), q to the side, both in lengths. */
  at(s, q = 0) { const a = (.4 - s) * LONG, b = (q + this.bent * (s - .4) ** 2) * LONG; return [this.x + cos(this.way) * a - sin(this.way) * b, this.y + sin(this.way) * a + cos(this.way) * b]; }
  get bent() { return clamp(this.turn * 1.6, -.4, .4); }
  dive() { this.become('sound', 8); const [x, y] = this.at(.86); this.does.rise(x, y); this.up = { kind: 0, x, y, way: this.way, out: 0, foot: 0, top: 0, go: 0, roll: 0, sunk: 0 }; }
  breach(x = this.x, y = this.y) { this.x = clamp(x, this.sheet.shore + 90, this.sheet.wide - 50); this.y = clamp(y, 60, this.sheet.high - 60); this.become('breach', 9); this.up = { kind: 1, x: this.x, y: this.y, way: this.way, out: 0, foot: 0, top: 0, go: 0, roll: 0, sunk: 0 }; this.crashed = false; this.does.burst(this.x, this.y); }
  /** Flukes and breaches: what stands out of the water, and for how long. */
  stand(dt) {
    const u = this.up, t = this.t;
    if (!u.kind) { const t1 = t - .5; u.out = 38 * ramp(0, 2.4, t1) * (1 - ramp(3.1, 6.1, t1)); u.foot = mix(-.95, .03, ramp(0, 2.8, t1)); u.top = mix(-1.5, .12, ramp(.3, 3.3, t1)); u.go = ramp(6, 6.6, t1); u.x += cos(u.way) * 2.2 * dt; u.y += sin(u.way) * 2.2 * dt; if (t1 > 2.2 && t1 < 5.6) this.does.dip(u.x, u.y, 6, -.025); return; }
    const over = ramp(.9, 3.5, t); u.out = 51 * (1 - (1 - clamp(t / 1.7)) ** 2.4); u.foot = mix(.42, 1.36, over * over); u.top = mix(.3, 1.6, over * over); u.roll = mix(-.5, -1.35, ramp(.6, 3.6, t)); u.x += cos(u.way) * 6 * dt * (1 - over); u.y += sin(u.way) * 6 * dt * (1 - over);
    if (t > 3.15 && !this.crashed) { this.crashed = true; this.does.crash(u.x, u.y, u.way); } u.sunk = 26 * ramp(3.2, 5.6, t); u.go = ramp(4.1, 7.6, t);
  }
  uniforms() {
    const u = this.up || { kind: 0, x: 0, y: 0, way: 0, out: 0, foot: 0, top: 0, go: 1, roll: 0, sunk: 0 }, breach = this.mood === 'breach';
    return { whale: [this.x, this.y, cos(this.way), sin(this.way)], body: [LONG, this.z, this.phase, this.stroke], bend: [this.bent, this.pitch, breach ? 0 : 1, this.mood === 'sound' ? ramp(.1, 1.5, this.t) : 0], sock: [u.x, u.y, cos(u.way), sin(u.way)], limb: [u.out, u.kind, u.foot, u.top], pull: [u.go, u.roll, u.sunk, 0] };
  }
}
