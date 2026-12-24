// What lives here. Nobody will ever see what these animals look like, only how they move, so all the care is in the movement:
// feet are put down on the ground and stay there, knees and hocks work out where to go, and the body rides on top.
import { PI, TAU, sin, cos, abs, min, max, sqrt, floor, exp, atan2, hypot, clamp, mix, ramp, fract, add, sub, dot, cross, len, norm, lerp, chase, lean } from './math.js';
import { height, WATER, tube } from './wood.js';
const UP = [0, 1, 0];
export const BONES = 26, RUMP = 0, CHEST = 1, NECK = 2, NAPE = 3, HEAD = 4, EAR = 5, TAIL = 7, LEG = 8, JAW = 24, EYE = 25;

/* --- shapes. Four numbers a vertex: where it is on its bone, and which bone. x runs along the bone, y up, z right. --- */
const shape = () => ({ v: [], i: [] });
function ball(m, bone, c, r, R = 8, S = 12) { const at = m.v.length / 4; for (let j = 0; j <= R; j++) for (let s = 0; s <= S; s++) { const u = j / R * PI, w = s / S * TAU; m.v.push(c[0] + r[0] * cos(u), c[1] + r[1] * sin(u) * cos(w), c[2] + r[2] * sin(u) * sin(w), bone); } for (let j = 0; j < R; j++) for (let s = 0; s < S; s++) { const p = at + j * (S + 1) + s, q = p + S + 1; m.i.push(p, p + 1, q, q, p + 1, q + 1); } }
/** A limb from a to b, thick ra at one end and rb at the other. */
function limb(m, bone, a, b, ra, rb, flat = 1) {
  const at = m.v.length / 4, S = 8, d = norm(sub(b, a)), n = norm(cross(d, abs(d[2]) > .9 ? UP : [0, 0, 1])), k = cross(d, n), rows = [[-.95, .3], [-.6, .8], [0, 1]].map(([x, r]) => [add(a, d, x * ra), r * ra]).concat([[.33, 0], [.66, 0]].map(([t]) => [lerp(a, b, t), mix(ra, rb, t)]), [[0, 1], [.6, .8], [.95, .3]].map(([x, r]) => [add(b, d, x * rb), r * rb]));
  for (const [c, r] of rows) for (let s = 0; s < S; s++) { const t = s / S * TAU, q = add(add(c, n, r * cos(t)), k, r * sin(t)); m.v.push(q[0], q[1], a[2] + (q[2] - a[2]) * flat, bone); }
  for (let j = 0; j < rows.length - 1; j++) for (let s = 0; s < S; s++) { const p = at + j * S + s, q = at + j * S + (s + 1) % S; m.i.push(p, q, p + S, q, q + S, p + S); }
}
const horn = (m, pts, radii) => { const t = { v: [], i: [] }; tube(t, pts, radii, 5); const at = m.v.length / 4; for (let j = 0; j < t.v.length; j += 4) m.v.push(t.v[j], t.v[j + 1], t.v[j + 2], HEAD); m.i.push(...t.i.map(i => i + at)); };

/* --- builds. Metres, for one of ordinary size. hind and fore are the lengths of the three parts of the leg. --- */
const DEER = { size: 1, half: .43, hip: .92, back: 1.0, chest: .72, wither: .98, wide: .1, hind: [.33, .37, .39], fore: [.25, .34, .28], hoof: .08, neck: [.30, .32], head: .33, tail: .13, stride: 1.12,
  body: [[RUMP, [.02, -.05, 0], [.27, .21, .165]], [RUMP, [.40, -.07, 0], [.42, .225, .18]], [CHEST, [.28, -.10, 0], [.30, .26, .165]]], legs: [[.15, .085], [.08, .045], [.042, .036], [.11, .07], [.066, .043], [.040, .034]], throat: [.13, .095, .09, .07], face: [.078, .042], ear: [.10, .045], brush: [.045, .025], carry: { walk: [.55, .75, -.4], up: [.95, 1.25, -.12], graze: [-.75, -1.15, -1.25] } };
const FOX = { ...DEER, half: .21, hip: .34, back: .38, chest: .28, wither: .37, wide: .045, hind: [.13, .15, .13], fore: [.10, .14, .09], hoof: .03, neck: [.09, .09], head: .19, tail: .42, stride: .72,
  body: [[RUMP, [.0, -.02, 0], [.12, .085, .07]], [RUMP, [.19, -.02, 0], [.20, .085, .07]], [CHEST, [.13, -.03, 0], [.14, .10, .07]]], legs: [[.065, .035], [.034, .02], [.02, .018], [.045, .03], [.026, .02], [.02, .018]], throat: [.07, .055, .055, .05], face: [.055, .02], ear: [.055, .028], brush: [.045, .075], carry: { walk: [.35, .4, -.25], up: [.8, 1, -.1], graze: [-.5, -.6, -.7] } };
const BOAR = { ...DEER, half: .36, hip: .52, back: .66, chest: .46, wither: .72, wide: .11, hind: [.22, .22, .17], fore: [.17, .2, .13], hoof: .06, neck: [.13, .1], head: .40, tail: .2, stride: .95,
  body: [[RUMP, [.05, -.08, 0], [.28, .22, .19]], [RUMP, [.38, -.06, 0], [.38, .27, .21]], [CHEST, [.24, -.05, 0], [.32, .31, .21]]], legs: [[.14, .08], [.07, .045], [.042, .038], [.12, .075], [.06, .045], [.042, .038]], throat: [.22, .19, .19, .16], face: [.15, .055], ear: [.08, .05], brush: [.022, .03], carry: { walk: [-.1, -.2, -.42], up: [.25, .2, -.1], graze: [-.4, -.5, -.85] } };
const HARE = { ...DEER, half: .14, hip: .20, back: .25, chest: .16, wither: .22, wide: .05, hind: [.13, .15, .14], fore: [.07, .1, .07], hoof: .02, neck: [.05, .05], head: .11, tail: .06, stride: 1.5,
  body: [[RUMP, [.02, -.01, 0], [.13, .115, .085]], [CHEST, [.05, -.02, 0], [.16, .09, .07]]], legs: [[.08, .05], [.04, .024], [.024, .022], [.04, .025], [.024, .018], [.018, .018]], throat: [.055, .05, .05, .045], face: [.048, .026], ear: [.15, .026], brush: [.03, .035], carry: { walk: [.5, .6, -.25], up: [1.1, 1.2, -.1], graze: [-.2, -.4, -.7] } };
const BADGER = { ...BOAR, half: .24, hip: .24, back: .32, chest: .2, wither: .33, wide: .09, hind: [.1, .1, .07], fore: [.08, .09, .05], hoof: .03, neck: [.07, .06], head: .19, tail: .12, stride: .5, body: [[RUMP, [.05, -.05, 0], [.19, .14, .16]], [CHEST, [.05, -.05, 0], [.26, .14, .15]]], legs: [[.07, .05], [.045, .035], [.035, .03], [.06, .05], [.04, .035], [.035, .03]], throat: [.11, .095, .09, .08], face: [.07, .03], ear: [.02, .02], brush: [.04, .03] };
export const BUILDS = { giant: { ...DEER, size: 10, horns: true, throat: [.17, .12, .115, .085], stride: 1.1 }, hind: DEER, stag: { ...DEER, size: 1.16, horns: true, throat: [.19, .13, .125, .085] }, him: { ...DEER, size: 1.02, horns: true, neck: [.24, .26], throat: [.17, .115, .11, .08] }, fawn: { ...DEER, size: .62, head: .36, neck: [.24, .26], ear: [.13, .055], legs: DEER.legs.map(l => l.map(r => r * 1.15)) }, fox: { ...FOX, size: 1.25 }, boar: { ...BOAR, size: 1.1 }, piglet: { ...BOAR, size: .42, head: .34 }, hare: { ...HARE, size: 1.3 }, badger: { ...BADGER, size: 1.3 } };
/* who picks up which foot when: hind left, fore left, hind right, fore right. The last number is how much of the time a foot is on the ground. */
const GAITS = { walk: [0, .25, .5, .75, .63], trot: [0, .5, .5, 0, .46], bound: [0, .52, .06, .60, .27] };

export function quadruped(B) {
  const m = shape(), L = B.legs; for (const [b, c, r] of B.body) ball(m, b, c, r);
  limb(m, NECK, [-.03, 0, 0], [B.neck[0], 0, 0], B.throat[0], B.throat[1], .8); limb(m, NAPE, [0, 0, 0], [B.neck[1], 0, 0], B.throat[2], B.throat[3], .8);
  limb(m, HEAD, [.02, .0, 0], [B.head * .52, -.004, 0], B.face[0], B.face[0] * .8, .8); limb(m, HEAD, [B.head * .4, -.01, 0], [B.head * .93, -.02, 0], B.face[0] * .74, B.face[1], .85); limb(m, JAW, [B.head * .1, 0, 0], [B.head * .72, 0, 0], B.face[0] * .5, B.face[1] * .7, .8);
  for (const s of [-1, 1]) ball(m, EYE, [0, 0, s * B.face[0] * .72], [B.face[0] * .3, B.face[0] * .3, B.face[0] * .2], 5, 7);
  for (const s of [0, 1]) ball(m, EAR + s, [B.ear[0], 0, 0], [B.ear[0], B.ear[1], B.ear[1] * .45], 6, 8); limb(m, TAIL, [0, 0, 0], [B.tail * .55, 0, 0], B.brush[0], B.brush[1]); limb(m, TAIL, [B.tail * .55, 0, 0], [B.tail, 0, 0], B.brush[1], B.brush[1] * .4);
  for (let k = 0; k < 4; k++) { const f = k % 2 ? 3 : 0, l = f ? B.fore : B.hind; for (let j = 0; j < 3; j++) limb(m, LEG + k * 4 + j, [0, 0, 0], [l[j], 0, 0], L[f + j][0], L[f + j][1], j ? 1 : .75); limb(m, LEG + k * 4 + 3, [0, 0, 0], [B.hoof, 0, 0], L[f + 2][1], L[f + 2][1] * 1.25); }
  if (B.horns) for (const s of [-1, 1]) { const p = (x, y, z) => [x, y, z * s]; horn(m, [p(0, .06, .035), p(-.10, .22, .13), p(-.15, .42, .25), p(-.08, .62, .33), p(.04, .80, .33)], [.032, .028, .025, .022, .012]); horn(m, [p(-.02, .11, .06), p(.12, .14, .11), p(.24, .27, .13)], [.022, .018, .01]); horn(m, [p(-.12, .33, .19), p(.04, .38, .27), p(.15, .52, .29)], [.02, .017, .01]); horn(m, [p(-.11, .55, .31), p(-.17, .72, .36), p(-.15, .86, .40)], [.02, .017, .01]); horn(m, [p(-.02, .71, .33), p(.02, .84, .44)], [.018, .01]); }
  return m;
}
/** An owl, wings and all. The wings have three parts each, on the bones a deer has legs on. */
export function owl() {
  const m = shape(); ball(m, RUMP, [0, 0, 0], [.21, .095, .1]); ball(m, HEAD, [.02, .02, 0], [.085, .095, .11]); limb(m, HEAD, [.08, -.01, 0], [.1, -.03, 0], .014, .008); ball(m, TAIL, [.1, 0, 0], [.14, .014, .085]);
  for (let s = 0; s < 2; s++) { ball(m, LEG + s * 4, [.13, 0, -.045], [.17, .022, .145]); ball(m, LEG + s * 4 + 1, [.13, 0, -.055], [.17, .017, .15]); for (let f = 0; f < 5; f++) limb(m, LEG + s * 4 + 2, [.0, 0, -.12 + f * .042], [.26 - abs(f - 3) * .03, 0, -.19 + f * .068], .026, .017, 1); ball(m, LEG + s * 4 + 2, [.09, 0, -.045], [.13, .012, .13]); limb(m, LEG + s * 4 + 3, [0, 0, 0], [.13, 0, 0], .024, .03); }
  return m;
}

/* A bone's place: its length along x, with z as near as possible to `side`. */
function set(out, n, a, dir, side) { const X = norm(dir), k = dot(side, X), Z = norm([side[0] - X[0] * k, side[1] - X[1] * k, side[2] - X[2] * k]), Y = cross(Z, X); out.set([X[0], Y[0], Z[0], a[0], X[1], Y[1], Z[1], a[1], X[2], Y[2], Z[2], a[2]], n * 12); }
/** Two bones of lengths p and q from a to c, bending towards `way`. Returns the joint. */
function knee(a, c, p, q, way) { const v = sub(c, a), d = clamp(len(v), abs(p - q) + .001, (p + q) * .9995), x = norm(v), t = (p * p + d * d - q * q) / (2 * p * d), k = dot(way, x), w = norm(add(way, x, -k)); return add(add(a, x, p * t), w, p * sqrt(max(0, 1 - t * t))); }

export class Quad {
  constructor(build, line, s, { gait = 'walk', onStep } = {}) {
    const B = this.B = BUILDS[build]; this.slow = 1 / Math.max(1, Math.sqrt(B.size)) ** (B.size > 3 ? 1 : 0); this.air = this.tipUp = 0; this.build = build; this.k = B.size; this.line = line; this.s = s; this.gait = gait; this.onStep = onStep; this.speed = this.want = 0; this.phase = .04; this.stir = 0; this.t = Math.random() * 99;
    this.carry = [...B.carry.walk]; this.pose = 'walk'; this.look = 0; this.lookTo = 0; this.nod = 0; this.nodTo = 0; this.rise = 0; this.riseTo = 0; this.riseRate = .5; this.ears = [0, 0]; this.earTo = [0, 0]; this.nextEar = 1; this.tailUp = 0; this.sink = 0; this.breath = .004; this.chew = 0; this.reach = 0; this.wink = 9; this.nextWink = 2;
    this.now = new Float32Array(BONES * 12); this.then = new Float32Array(BONES * 12); const beta = GAITS[gait][4], S = this.S = B.stride * this.k;
    this.feet = [0, 1, 2, 3].map(k => { const f = fract(this.phase + GAITS[gait][k]), at = this.spot(k, 0); return { from: at, at, f, down: f < beta }; });
  }
  /** Where a foot would be if it stood straight below its joint, `ahead` further on. */
  spot(k, ahead) { const B = this.B, s = this.s + (k % 2 ? B.half + .02 : -B.half - .03) * this.k + ahead, p = this.line.at(s), w = (k < 2 ? -1 : 1) * B.wide * this.k * (this.gait === 'walk' ? .8 : .6), x = p[0] - sin(p[2]) * w, z = p[1] + cos(p[2]) * w; return [x, max(height(x, z), WATER - .12), z]; }
  step(dt) {
    dt *= this.slow; const B = this.B, k = this.k, fast = 1 / this.slow, G = GAITS[this.gait], beta = G[4]; this.t += dt; this.speed += clamp(this.want - this.speed, -3.2 * k * dt, 1.7 * k * dt * (this.gait === 'bound' ? 4 : 1)); if (abs(this.speed) < .004 && !this.want) this.speed = 0;
    const S = this.S = B.stride * k * (this.gait === 'walk' ? .75 + .25 * min(1.5, this.speed / k) : this.gait === 'trot' ? 1.35 : 2.4); this.s += this.speed * dt * fast; this.phase += this.speed * dt * fast / S; const going = clamp(this.speed / (.3 * k)); this.stir = going > .05 ? min(1, this.stir + dt * 4) : this.hush ? this.stir : max(0, this.stir - dt * 1.4);
    this.feet.forEach((F, i) => { if (this.air > .02) F.at = F.from = this.spot(i, (i % 2 ? .14 : -.2) * B.half * 2 * k); const f = fract(this.phase + G[i]), down = f < beta; if (down && !F.down) { F.at = this.spot(i, (beta / 2 - f) * S); this.onStep?.(this, F.at); } if (!down && F.down) F.from = F.at; if (!down && this.speed < 0) F.from = this.spot(i, (beta / 2 - f) * S); F.down = down; F.f = f; });
    const c = B.carry[this.pose] || B.carry.walk, slow = this.pose === 'graze' ? 1.7 : 3.4; for (let i = 0; i < 3; i++) this.carry[i] = chase(this.carry[i], c[i], slow, dt); this.look = chase(this.look, this.lookTo, 2.6, dt); this.nod = chase(this.nod, this.nodTo, 2.6, dt); this.rise += clamp(this.riseTo - this.rise, -dt * this.riseRate, dt * this.riseRate);
    if ((this.nextEar -= dt) < 0) { const e = Math.random() < .5 ? 0 : 1; this.earTo[e] = this.earTo[e] ? 0 : .5 + Math.random() * .9; this.nextEar = this.hush ? .8 + Math.random() * 2.6 : .25 + Math.random() * 1.8; } for (const e of [0, 1]) this.ears[e] = chase(this.ears[e], this.earTo[e], 14, dt);
    this.wink += dt; if ((this.nextWink -= dt) < 0) { this.wink = 0; this.nextWink = this.hush ? 5 + Math.random() * 4 : 1.5 + Math.random() * 3.5; }
    this.now.set(this.then); this.solve(this.then);
  }
  settle() { this.solve(this.then); this.now.set(this.then); }
  solve(o) {
    const B = this.B, k = this.k, G = GAITS[this.gait], beta = G[4], u = this.phase * TAU, st = this.stir, back = this.line.at(this.s - B.half * k), front = this.line.at(this.s + B.half * k), gh = max(height(back[0], back[1]), WATER - .12), gf = max(height(front[0], front[1]), WATER - .12), bound = this.gait === 'bound';
    const F0 = norm([front[0] - back[0], 0, front[1] - back[1]]), R = [-F0[2], 0, F0[0]], r = ramp(0, 1, this.rise), dip = (this.sink - this.air) * k, breathe = this.breath * sin(this.t * 1.7) * k;
    const hipUp = bound ? .10 * sin(u - .4) * st : .012 * sin(u * 2 + .5) * st, foreUp = bound ? .11 * sin(u + 2.3) * st : .012 * sin(u * 2 + 2) * st, sway = this.gait === 'walk' ? .016 * sin(u) * st : 0;
    let hip = [back[0], gh + (B.back + hipUp + r * .16) * k - dip, back[1]], sh = [front[0], gf + (B.wither + foreUp - .1 * ramp(-.2, -.75, this.carry[0])) * k - dip, front[1]]; hip = add(hip, UP, -this.tipUp * .3 * k); sh = add(sh, UP, this.tipUp * .3 * k); hip = add(hip, R, sway * k); sh = add(sh, R, -sway * k);
    // standing up: the back swings to upright around the hips
    let T = sub(sh, hip); const long = len(T); T = norm(T); const up = r * 1.36, base = Math.asin(clamp(T[1], -1, 1)), a = mix(base, 1.42, r), Fw = F0; T = add([Fw[0] * cos(a), 0, Fw[2] * cos(a)], UP, sin(a)); if (r > 0) { hip = add(hip, Fw, r * -.05 * k); sh = add(hip, T, mix(long, B.half * 2 * k, r)); }
    const N = cross(R, T), arch = (bound ? .06 * sin(u + .6) * st : 0) + (this.rise > 0 ? .05 * r : 0), mid = add(lerp(hip, sh, .5), N, arch * k + breathe); set(o, RUMP, hip, sub(mid, hip), R); set(o, CHEST, mid, sub(sh, mid), R);
    // neck and head. Angles from level; the look to the side is shared out along the neck.
    const step = this.gait === 'walk' ? .05 * sin(u * 2 + 1) * st : 0, tip = (p, y) => { const c = cos(p), D = add([Fw[0] * cos(y), 0, Fw[2] * cos(y)], R, sin(y)); return add([D[0] * c, 0, D[2] * c], UP, sin(p)); }, pitch = up * .42, y = this.look, sideOf = y => add([R[0] * cos(y), 0, R[2] * cos(y)], Fw, -sin(y));
    const root = add(add(sh, T, .13 * k * (1 - r * .3)), N, (.02 - .1 * ramp(-.2, -.75, this.carry[0])) * k), n1 = tip(this.carry[0] + step + pitch * .6, y * .3), n2 = tip(this.carry[1] - step * .5 + pitch * .25, y * .6), mids = add(root, n1, B.neck[0] * k), poll = add(mids, n2, B.neck[1] * k), hp = this.carry[2] + this.nod - step * .6, hd = tip(hp, y), hs = sideOf(y);
    set(o, NECK, root, n1, sideOf(y * .3)); set(o, NAPE, mids, n2, sideOf(y * .6)); set(o, HEAD, poll, hd, hs); const hn = cross(hs, hd); set(o, JAW, add(poll, hn, -B.face[0] * .45 * k), lean(hd, hn, -.12 - .16 * this.chew * (.5 + .5 * sin(this.t * 9))), add(hs, hn, .12 * this.chew * sin(this.t * 4.5)));
    const lid = this.wink < .26 ? sin(this.wink / .26 * PI) * 1.5 : 0; set(o, EYE, add(add(poll, hd, B.head * .27 * k), hn, B.face[0] * .28 * k), lean(hd, hn, -lid), hs);
    for (const e of [0, 1]) { const s = e ? 1 : -1, t = this.ears[e]; set(o, EAR + e, add(add(poll, hn, B.face[0] * .72 * k), hs, s * B.face[0] * .55 * k), add(add(hn, hs, s * (.5 + t * .7)), hd, -.35 + .5 * t), add(hd, hs, -s * .5)); }
    set(o, TAIL, add(hip, T, -.2 * k * (B.half / .43)), add(add([T[0] * -1, T[1] * -1, T[2] * -1], UP, B.tail > .3 ? -.35 + this.tailUp : -1.1 + this.tailUp * 2.6), R, .16 * sin(this.t * 3.1) * (B.tail > .3 ? 1 : .6)), R);
    // legs
    for (let i = 0; i < 4; i++) {
      const fore = i % 2, foot = this.feet[i], s = i < 2 ? -1 : 1, l = (fore ? B.fore : B.hind).map(x => x * k), hoof = B.hoof * k, n = LEG + i * 4, t = foot.down ? 0 : (foot.f - beta) / (1 - beta), e = t * t * (3 - 2 * t), lift = sin(PI * Math.pow(t, .8)) * st;
      let p = foot.at; if (!foot.down) { const to = this.spot(i, (1 - foot.f + beta / 2) * this.S); p = lerp(foot.from, to, e); p[1] = mix(foot.from[1], to[1], e) + lift * (fore ? .17 : .13) * (bound ? 2 : 1) * (B.fore[1] / .34) * k; }
      if (this.air) p = add(p, UP, this.air * k + (fore ? 1 : -1) * this.tipUp * .3 * k);
      const j0 = fore ? add(add(sh, N, (B.chest - B.wither) * k), R, s * B.wide * k) : add(add(hip, N, (B.hip - B.back) * k), R, s * B.wide * k); let ankle = add(p, UP, hoof), along = Fw, curl = fore ? lift * 1.25 : lift * .75;
      if (fore && r > 0) { const swing = .16 * sin(u + (i > 1 ? PI : 0)) * st + .03 * sin(this.t * 1.3 + i), hang = add(add(add(j0, UP, -(l[0] + l[1] + l[2]) * mix(.95, .8, this.reach)), Fw, (.05 + swing + this.reach * .42) * k), R, s * .05 * k); ankle = lerp(ankle, hang, ramp(.12, .75, this.rise)); curl = mix(curl, -.35, r); }
      const line = norm(sub(j0, ankle)), fwd = norm(add(along, UP, -dot(along, UP))), tilt = fore ? curl : -.16 - curl * .9 + r * .12, shin = lean(fore ? norm(lerp(UP, line, .75 + .25 * r)) : norm(lerp(UP, line, .35)), fwd, tilt), j2 = add(ankle, shin, l[2]), j1 = knee(j0, j2, l[0], l[1], fore ? add([-fwd[0], 0, -fwd[2]], UP, -.2) : add(fwd, UP, .2));
      set(o, n, j0, sub(j1, j0), R); set(o, n + 1, j1, sub(j2, j1), R); set(o, n + 2, j2, sub(ankle, j2), R); const toe = fore && r > .3 ? sub(ankle, j2) : add(add([0, -1, 0], fwd, .45 - lift * 1.1), UP, 0); set(o, n + 3, ankle, toe, R);
    }
    if (k !== 1) for (let b = 0; b < BONES; b++) for (const j of [0, 1, 2, 4, 5, 6, 8, 9, 10]) o[b * 12 + j] *= k;
    this.head = poll; this.nose = add(poll, hd, B.head * k); this.heart = mid;
  }
}

export class Owl {
  /** Follows a list of points through the air. wings(s) is how hard it beats them there, 0 to 1. */
  constructor(line, k = 1.25) { this.line = line; this.k = k; this.s = 0; this.speed = this.want = 6; this.now = new Float32Array(BONES * 12); this.then = new Float32Array(BONES * 12); this.beat = 0; this.t = 0; this.power = 1; this.look = 0; this.build = 'owl'; this.settle(); }
  step(dt) { this.t += dt; this.speed = chase(this.speed, this.want, 1.4, dt); this.s += this.speed * dt; const p = this.line.effort?.(this.s) ?? .5; this.power = chase(this.power, p, 3, dt); this.beat += dt * TAU * (2.1 + this.power * .9); this.now.set(this.then); this.solve(this.then); }
  settle() { this.solve(this.then); this.now.set(this.then); }
  solve(o) {
    const k = this.k, a = this.line.at3(this.s), b = this.line.at3(this.s + .25), c = this.line.at3(this.s + .9), F = norm(sub(b, a)), Fc = norm(sub(c, b)), turn = clamp(dot(cross(F, Fc), UP) * -3.2, -.8, .8), flat = norm(cross(F, UP)), R = lean(flat, cross(flat, F), -turn), N = cross(R, F), w = this.power, flap = sin(this.beat), late = sin(this.beat - .9), body = add(a, N, -flap * .045 * w * k);
    set(o, RUMP, body, F, R); set(o, HEAD, add(add(body, F, .19 * k), N, .02 * k), norm(add(F, UP, -F[1])), flat); set(o, TAIL, add(body, F, -.15 * k), add([-F[0], -F[1], -F[2]], N, -.12 + .1 * flap * w), [-R[0], -R[1], -R[2]]);
    for (const e of [0, 1]) { const s = e ? 1 : -1, n = LEG + e * 4, out = [R[0] * s, R[1] * s, R[2] * s], q1 = .16 + flap * .72 * w, q2 = q1 - .20 + late * .55 * w, q3 = q2 - .12 + sin(this.beat - 1.6) * .5 * w, fold = w * max(0, cos(this.beat)) * .45, d1 = lean(norm(add(out, F, .16)), N, q1), d2 = lean(norm(add(out, F, -.05 - fold * .6)), N, q2), d3 = lean(norm(add(out, F, -.22 - fold)), N, q3), j0 = add(add(add(body, F, .06 * k), out, .055 * k), N, .03 * k), j1 = add(j0, d1, .26 * k), j2 = add(j1, d2, .25 * k), zz = [F[0], F[1], F[2]]; set(o, n, j0, d1, zz); set(o, n + 1, j1, d2, zz); set(o, n + 2, j2, d3, zz); set(o, n + 3, add(body, N, -.07 * k), add([-F[0], -F[1], -F[2]], N, -.35), R); }
    for (let i = 0; i < BONES; i++) for (const j of [0, 1, 2, 4, 5, 6, 8, 9, 10]) o[i * 12 + j] *= k;
    this.head = this.heart = body;
  }
}
