// What each dancer does with its arms and legs. `k` is where it stands along the spiral, counted in notes, so a step that depends on k runs down the line.
import { TAU, PI, sin, cos, max, min, abs, floor, mix, ramp, clamp } from './gl.js';
const P = { turn: 0, lean: 0, jump: 0, stretch: 1, legL: 0, legR: 0, armL: 0, armR: 0, flare: 0, tilt: 0, mouth: 0 }, pulse = (x, w) => max(0, 1 - abs((x - floor(x)) - .5) / w), soft = x => x * x * (3 - 2 * x), KEYS = Object.keys(P), Q = { ...P };
const STEPS = [
  // the overture: a wave of arms
  (o, S, k, r, j, on, h) => { const t = S.beat * PI / 4 - k * TAU / 12; o.armL = -.25 + .75 * sin(t); o.armR = -.25 + .75 * sin(t + (r ? 0 : PI)); o.tilt = .3 * sin(t + 1); o.turn = .25 * sin(t * .5); o.flare = .2; o.legL = .12 * max(0, sin(S.beat * PI)); o.legR = .12 * max(0, -sin(S.beat * PI)); o.jump = .04 * abs(sin(S.beat * PI)); },
  // the kick line
  (o, S, k, r, j, on, h) => { const b = S.beat / 2 + r * .0 - k / 24, n = floor(b), f = b - n, kick = soft(pulse(f, .42)); if (n % 2) o.legL = kick; else o.legR = kick; o.lean = -.18 * kick; o.jump = .08 * pulse(f * 2 % 1, .5); o.armL = o.armR = .06; o.tilt = (n % 2 ? .35 : -.35) * kick; o.flare = .3 + .4 * kick; },
  // after hours: slow turns
  (o, S, k, r, j, on, h) => { const t = S.beat * TAU / 8 + k * TAU / 6; o.turn = t % TAU * (r % 2 ? 1 : -1); o.flare = 1; o.armL = .55 + .4 * sin(t * .5); o.armR = .55 - .4 * sin(t * .5); o.tilt = .3 * sin(t); o.legL = .06; },
  // clockwork: one pose a beat
  (o, S, k, r, j, on, h) => { const b = S.beat - (j + r) % 2 * .5, n = floor(b), f = soft(clamp((b - n) * 5)), pose = m => [[.9, -.7, .5, 0], [0, .9, 0, .5], [-.7, -.7, 0, 0], [.9, .9, 0, 0]][((m + r) % 4 + 4) % 4], A = pose(n - 1), B = pose(n); [o.armL, o.armR, o.legL, o.legR] = A.map((x, i) => mix(x, B[i], f)); o.turn = (mix(n - 1, n, f) % 8) * PI / 2 * (r === 0 ? 1 : 0); o.tilt = n % 2 ? .3 : -.3; },
  // everything at once
  (o, S, k, r, j, on, h) => { const t = S.beat * PI + h * 6 + k; o.armL = .9 * sin(t); o.armR = .9 * sin(t * 1.5 + 2); const f = (S.beat * .5 + h) % 1, kick = soft(pulse(f, .4)); if (h > .5) o.legL = kick; else o.legR = kick; o.jump = .22 * abs(sin(t)); o.stretch = 1 + .14 * sin(t * 2); o.turn = S.beat * PI / 2 * (h > .5 ? 1 : -1) % TAU; o.flare = .8; o.tilt = .5 * sin(t * .7); },
  // da capo: every arm up
  (o, S, k, r, j, on, h) => { const t = S.beat * PI / 4 - k * TAU / 24; o.armL = o.armR = .55 + .35 * sin(t); o.lean = .14 * sin(t); o.flare = .4; o.tilt = .15 * sin(t + r); o.jump = .05 * abs(sin(S.beat * PI / 2)); },
];
/** Fills in how one dancer stands: the step of the number, a leap when its note sounds, or asleep on its feet while the house is dark. */
export function pose(S, k, r, j, note, on, h) {
  for (const n of KEYS) P[n] = 0; P.stretch = 1; STEPS[S.look.style](P, S, k, r, j, on, h);
  const w = S.awake(k), e = on * w, d = 1 - w; P.jump += .42 * e; P.stretch += .16 * e; P.armL = mix(P.armL, .85, min(1, e)); P.armR = mix(P.armR, .85, min(1, e)); P.flare += e; P.mouth = min(1, e * 1.4);
  if (d > .001) { P.turn *= w; P.jump *= w; P.legL *= w; P.legR *= w; P.flare *= w; P.mouth *= w; P.armL = mix(P.armL, -.95, d); P.armR = mix(P.armR, -.95, d); P.lean = mix(P.lean, .5, d); P.tilt = mix(P.tilt, h > .5 ? .7 : -.7, d); P.stretch = mix(P.stretch, .9 + .02 * sin(S.time * 1.5 + h * 6), d); }
  return P;
}
