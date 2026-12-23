// The four places in the dream. Each one puts its hands into the frame and says where the camera is.
import { M, TAU, PI, abs, add, at, basis, camera, clamp, cos, cross, dirOf, ease, exp, floor, hypot, inverse, lerp3, max, min, mix, mul, norm, project, ramp, rng, scaleOf, sin, turn } from './gl.js';
import { alive, blend } from './hands.js';

const hash = (a, b = 0, c = 0) => { let h = Math.imul(a + 0x9E37, 374761393) ^ Math.imul(b + 0x79B9, 668265263) ^ Math.imul(c + 1, 2147483647); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
/** How much further off the camera has to be for a scene `wide` units across to fit a narrow screen. */
const fit = (aspect, tan, dist, wide) => max(1, wide / (2 * tan * aspect * dist));

// ---- a pool of living poses, shared by everything that is not close enough to deserve its own --------------------------------------------
class Pool {
  constructor(H, rig, n, make) { Object.assign(this, { H, rig, n, make, at: new Int32Array(n), tmp: rig.rest() }); }
  update(t) { for (let i = 0; i < this.n; i++) { this.make(this.tmp, i, t); this.at[i] = this.H.bones(this.rig, this.tmp); } }
}

// ---- 1. one hand, held up ---------------------------------------------------------------------------------------------------------------
export class Exam {
  constructor(H) { this.H = H; this.rig = H.rigs.five; this.pose = this.rig.rest(); this.goal = this.rig.rest(); this.from = this.rig.rest(); this.open = 1; this.y = -3.4; this.vy = 0; this.up = 0; this.yaw = PI; this.yawTo = PI; this.paint = 0; this.pal = 0; this.src = [0, 1.7, -.1]; this.dist = 8; this.distTo = 8; this.lean = 0; this.leanTo = 0; this.glow = 0; this.reach = 0; }
  /** Changes what the hand does. `kind` is the mesh, `name` the gesture. */
  show(kind, name, yaw = PI) { const r = this.H.rigs[kind]; this.rig = r; this.goal = r.digits[0].thumb ? this.H.gesture(name, r) : r.rest(); this.pose = r.rest(); this.goal[0] = { fan: 3, five: 2 }[kind] || 2.4; this.from = this.closed(r); this.from[0] = this.goal[0]; this.open = 0; this.yaw = this.yawTo = yaw; }
  closed(r) { if (r.digits[0].thumb) return this.H.gesture('fist', r); const p = r.rest(); for (let d = 0; d < r.n; d++) { p[5 + d * 6] = 1.1; p[6 + d * 6] = 1.3; p[7 + d * 6] = .6; } return p; }
  /** Changes the gesture without putting the hand away first. */
  turnTo(name) { this.from = this.pose.slice(); this.goal = this.H.gesture(name, this.rig); this.goal[0] = this.from[0]; this.open = 0; }
  /** Fingers go up one after another. */
  place(t, dt, ptr) {
    const r = this.rig, p = this.pose; this.open = min(1.6, this.open + dt * 1.7); for (let i = 0; i < p.length; i++) { const d = i < 5 ? 0 : floor((i - 5) / 6), k = clamp(this.open - d / r.n * .55), e = k >= 1 ? 1 : 1 - Math.pow(2, -9 * k) * cos(k * 7.5); p[i] = mix(this.from[i], this.goal[i], e); }
    alive(p, t, .3, .55 + this.wild * .8); const w = this.up ? 0 : -3.7; this.vy += ((w - this.y) * (this.up ? 60 : 90) - this.vy * (this.up ? 11 : 17)) * dt; this.y += this.vy * dt; this.yaw = ease(this.yaw, this.yawTo, 5, dt); this.dist = ease(this.dist, this.distTo, 2.2, dt); this.lean = ease(this.lean, this.leanTo, 2.4, dt);
    const m = M(), a = M(), b = M(), k = this.lean; turn(a, 0, 1, 0, this.yaw + ptr[0] * .32 * (1 - k) + sin(t * .5) * .05); turn(b, 1, 0, 0, -ptr[1] * .12 * (1 - k) + sin(t * .37) * .03); mul(m, b, a); m[3] = 0; m[7] = this.y + sin(t * .8) * .02; m[11] = 0;
    if (k < .001) return m; // lies down on its side and reaches across, the way it is done on ceilings
    const Y = norm(lerp3([m[1], m[5], m[9]], [-.985, .06 + sin(t * .7) * .02, .12], k)), Z0 = norm(lerp3([m[2], m[6], m[10]], [.05, .86, .5], k)), X = norm(cross(Y, Z0)); return basis(X, Y, cross(X, Y), [1.62 * k + sin(t * .43) * .015, mix(m[7], .78 + sin(t * .8) * .025, k), 0]);
  }
  wild = 0;
  draw(t, dt, ptr, aspect) {
    const m = this.m = this.place(t, dt, ptr), b = this.bones = this.H.bones(this.rig, this.pose); if (this.y > -3.5) this.H.add(this.rig, m, b, 1, this.paint, this.pal, .3, this.glow, ...this.src);
    // the end of the index finger, which is what the last scene is about
    const D = this.rig.digits.at(-1), o = b + (3 + 4 * (this.rig.n - 1) + 3) * 12, B = this.H.boneData, q = [0, 4, 8].map(i => B[o + i] * D.tip[0] + B[o + i + 1] * D.tip[1] + B[o + i + 2] * D.tip[2] + B[o + i + 3]), tip = this.tip = at(m, q);
    const wide = this.rig.n > 10 ? 3.5 : 2.3, d = this.dist * fit(aspect, .2282, this.dist, wide); return camera([0, .75 + ptr[1] * .1 * (1 - this.lean), d], [0, .75, 0], .45, aspect, .2, 40, 0, [0, 1, 0], [0, .16]);
  }
}

// ---- 2. every finger holds up a hand ----------------------------------------------------------------------------------------------------
export class Fall {
  constructor(H) { this.H = H; this.reset(); this.pool = null; }
  reset() { Object.assign(this, { level: 0, f: 0, path: [3, 3, 3], front: 0, id: 1, next: 3, speed: 0, spin: 0, chain: [], pal: 0 }); this.root = M(); turn(this.root, 0, 1, 0, PI); }
  /** Pose for a hand that covers `size` of the screen: a bud when far off, open when near. */
  posed(h, size, t, long = false) {
    const H = this.H, r = H.rigs.bud, k = ramp(.03, .3, size), q = floor(k * 15.99), v = floor(h * 7), key = q * 7 + v + (long ? 1000 : 0); if (this.cache[key] !== undefined) return this.cache[key];
    const p = this.tmp ||= r.rest(); blend(p, this.shut ||= bud(H, r), [this.a1 ||= H.gesture('spread', r), this.a2 ||= H.gesture('five', r), this.a3 ||= H.gesture('open', r)][v % 3], ramp(0, .85, (q + .5) / 15)); alive(p, t * 1.25, v * .77 + 2, 1.7); p[1] += sin(t * .9 + v) * .10; p[3] += sin(t * .7 + v * 2) * .14; p[0] = long ? 2 : 1; return this.cache[key] = H.bones(r, p);
  }
  grow(m, h, depth, t, cam, size, chosen) {
    const H = this.H, bones = this.posed(h, size, t, !depth), kid = clamp((this.front - depth) * 1.15) * ramp(.055, .20, size), e = kid <= 0 ? 0 : kid * (1 + .25 * sin(kid * PI)), rig = !depth ? H.rigs.five : e > .97 && kid >= .999 ? H.rigs.tree : H.rigs.bud;
    H.add(rig, m, bones, size, 1.2, (this.pal + depth + (h * 3 | 0)) % 8, h, chosen ? .22 : 0); if (kid <= 0 || depth > this.level + 7) return;
    for (let d = 0; d < 5; d++) {
      const c = M(); H.tip(H.rigs.tree, bones, m, d, c, max(e, .001)); const h2 = hash(h * 1e6 | 0, d, 7), s = scaleOf(c), p = at(c, [0, .8, 0]), q = project(cam, p), z = q[2]; const sz = s * 1.9 / (max(z, s * .4) * 2 * cam.h); if (sz < .006 || z < -s * 2) continue;
      const mx = s * 5 / max(z, .01); if (abs(q[0]) > 1 + mx / cam.w || abs(q[1]) > 1 + mx / cam.h) continue; this.grow(c, h2, depth + 1, t, cam, sz, depth === this.level && d === this.next && this.speed > 0);
    }
  }
  /** The frame of the hand after this one, down finger d. */
  child(m, h, d, size, t) { const c = M(); this.H.tip(this.H.rigs.tree, this.posed(h, size, t), m, d, c, 1); return c; }
  draw(t, dt, ptr, aspect, start) {
    this.cache = []; const H = this.H, tan = .2282; let m = this.root, h = this.h ??= .31;
    // the camera belongs to the hand it is looking at, and slides from one to the next
    const nxt = this.child(m, h, this.next, .7, t), s0 = scaleOf(m), s1 = scaleOf(nxt), f = this.f, e = f * f * (3 - 2 * f), g = mix(f, e, .55), s = s0 * Math.pow(s1 / s0, g), w = (s / s0 - s1 / s0) / (1 - s1 / s0);
    const go = ramp(0, 1, this.level + f), A = [at(m, [0, mix(.75, .95, go), 0]), dirOf(m, [0, 1, 0]), dirOf(m, [0, 0, -1])].map((v, i) => i ? norm(v) : v), B = [at(nxt, [0, .95, 0]), norm(dirOf(nxt, [0, 1, 0])), norm(dirOf(nxt, [0, 0, -1]))];
    const p = lerp3(B[0], A[0], w), up = norm(lerp3(A[1], B[1], e)), out = norm(lerp3(A[2], B[2], e)), side = cross(up, out), d = 8 * s * fit(aspect, tan, 8, 2.3) * mix(1, 1.12, ramp(0, 1.2, this.level + f));
    const eye = add(add(add(p, out, d), side, ptr[0] * d * .16), up, ptr[1] * d * .10), cam = camera(eye, p, .45, aspect, s * .25, s * 60, sin(t * .23) * .12 * ramp(0, 2, this.level + f), up, [0, mix(.16, .08, go)]);
    this.focus = p; this.size = s; this.cam = cam; this.kids = [];
    for (let i = 0; i < 5; i++) { const c = M(); H.tip(H.rigs.tree, this.posed(h, .7, t), m, i, c, 1); this.kids.push(project(cam, at(c, [0, .3, 0]))); }
    // whatever is behind: the hands this one stands on, with their other fingers
    let up_ = this.chain; for (let i = max(0, up_.length - 2); i < up_.length; i++) { const a = up_[i], bones = this.posed(a.h, .7, t, a.first); H.add(a.first ? H.rigs.five : H.rigs.tree, a.m, bones, 1.4, 1.2, (this.pal + this.level - (up_.length - i) + (a.h * 3 | 0) + 8) % 8, a.h, 0); for (let k = 0; k < 5; k++) if (k !== a.d) { const c = M(); H.tip(H.rigs.tree, bones, a.m, k, c, 1); const q = project(cam, at(c, [0, .8, 0])), sc = scaleOf(c); if (q[2] > sc && abs(q[0]) < 1 + 5 * sc / q[2] / cam.w && abs(q[1]) < 1 + 5 * sc / q[2] / cam.h) this.grow(c, hash(a.h * 1e6 | 0, k, 7), this.level - (up_.length - i) + 1, t, cam, sc * 1.9 / (q[2] * 2 * cam.h)); } }
    this.grow(m, h, this.level, t, cam, max(.5, 1.9 * s0 / (2 * tan * d))); return cam;
  }
  /** Steps down a finger and makes the hand found there the new centre of the world. */
  step(t) {
    const h = this.h, d = this.next, c = this.child(this.root, h, d, .7, t), k = inverse(c), fix = M(); turn(fix, 0, 1, 0, PI); const re = m => { const o = M(); mul(o, k, m); return mul(o, fix, o); };
    this.chain.push({ m: this.root, h, d, first: !this.level }); if (this.chain.length > 3) this.chain.shift(); this.chain.forEach(a => a.m = re(a.m)); this.root = re(c); this.h = hash(h * 1e6 | 0, d, 7); this.level++; this.f = 0;
  }
  /** The finger nearest the pointer, counting only those on the screen. */
  aim(ptr) { let b = 9; this.kids?.forEach((k, i) => { const e = hypot(k[0] - ptr[0], (k[1] - ptr[1]) * .6) + (i ? 0 : .25); if (e < b) { b = e; this.next = i; } }); }
}
const bud = (H, r) => { const p = H.gesture('pinch', r); for (let d = 1; d < 5; d++) { p[5 + d * 6] = .62; p[6 + d * 6] = .75; p[7 + d * 6] = .45; } return p; };

// ---- 3. outdoors ------------------------------------------------------------------------------------------------------------------------
const CELL = 7, CX = 16, CZ = 64; export const hill = (x, z) => sin(x * .11 + 1.3) * cos(z * .09) * .55 + sin(x * .05 - z * .043) * .8;
const SHOWS = ['spread', 'two', 'ok', 'shaka', 'thumb', 'horns', 'one', 'five'];
export class Garden {
  constructor(H, R) {
    this.H = H; const r = rng(11), cells = new Float32Array(CX * CZ * 4); this.things = [];
    for (let j = 0; j < CZ; j++) for (let i = 0; i < CX; i++) {
      const o = (j * CX + i) * 4, jx = .25 + r() * .5, jz = .25 + r() * .5, x = i - CX / 2, k = r(), edge = abs(x + .5), way = edge < 1; let kind = k < .27 ? 'tree' : k < .55 ? 'fan' : k < .90 ? 'arm' : 'daisy'; if (way) kind = k < .5 ? 'arm' : 'daisy';
      const t = { kind, x: (x + jx) * CELL, z: (j + jz) * CELL, seed: r(), pal: floor(r() * 8), yaw: (r() - .5) * 1.2, s: 0, more: [] }; if (way) t.x = (x < 0 ? -1 : 1) * (3.4 + r() * 2.6); cells[o] = t.x / CELL - x; cells[o + 1] = jz; cells[o + 2] = kind === 'tree' ? 1.2 : .5;
      t.s = kind === 'tree' ? 1.9 + r() * 1.3 : kind === 'fan' ? 1 + r() * 1.1 : kind === 'arm' ? .9 + r() * .8 : .8 + r() * .7; const n = kind === 'daisy' ? 5 : kind === 'arm' ? 2 + r() * 3 : kind === 'fan' ? r() * 2.5 : 0; for (let q = 1; q < n; q++) { const a = r() * TAU, d = .9 + r() * 1.4; t.more.push([cos(a) * d, sin(a) * d, .45 + r() * .5, r()]); } this.things.push(t);
    }
    // texel (x, z) of the ground's table is cell (x mod 16, z mod 64), and the shader's z runs the same way
    const tex = new Float32Array(cells.length); for (let j = 0; j < CZ; j++) for (let i = 0; i < CX; i++) tex.set(cells.subarray((j * CX + i) * 4, (j * CX + i) * 4 + 4), (j * CX + (i + CX / 2) % CX) * 4); R.setCells(tex);
    const five = H.rigs.five, fan = H.rigs.fan, budr = H.rigs.bud, dz = H.rigs.daisy, sun = H.rigs.sun, g = SHOWS.map(n => H.gesture(n, five)), soft = ['spread', 'open', 'easy', 'five'].map(n => H.gesture(n, budr));
    this.arms = new Pool(H, five, 24, (p, i, t) => { const a = g[i % 8]; p.set(a); alive(p, t, i * .37, 1.3); p[0] = .62; p[2] += sin(t * 2.1 + i) * .22; p[1] += sin(t * 1.3 + i * 2) * .14; });
    this.leaves = new Pool(H, budr, 20, (p, i, t) => { p.set(soft[i % 4]); alive(p, t, i * .51, 2.2); p[1] += sin(t * .9 + i) * .14; p[2] += sin(t * .7 + i * 1.7) * .12; });
    this.trunks = new Pool(H, budr, 6, (p, i, t) => { p.set(soft[i % 2]); alive(p, t * .7, i * .3, 1); p[0] = 4.2; p[1] = sin(t * .5 + i) * .08; });
    const petals = (p, i, t, n, k) => { for (let d = 0; d < n; d++) { const w = .5 + .5 * sin(t * (.8 + k) + i * 1.9 + d * TAU / n * (i % 3)); p[5 + d * 6] = mix(-.16, .62, w * w); p[6 + d * 6] = mix(-.08, .55, w * w); p[7 + d * 6] = mix(-.1, .35, w); p[8 + d * 6] = sin(t + i + d) * .06; } };
    this.fans = new Pool(H, fan, 8, (p, i, t) => { petals(p, i, t, 13, .1); p[0] = .9; p[1] = -.1 + sin(t * .8 + i) * .12; p[2] = sin(t * .6 + i * 2) * .15; }); this.daisies = new Pool(H, dz, 6, (p, i, t) => petals(p, i, t, 12, .3)); this.suns = new Pool(H, sun, 1, (p, i, t) => { petals(p, i, t * .6, 24, .2); });
    this.walk = new Pool(H, budr, 5, (p, i, t) => { p.fill(0); p[0] = 1; for (let d = 0; d < 5; d++) p[10 + d * 6] = 1; const f = t * 2.2 + i * 1.3, leg = (d, a, b, c, s, w, ph) => { const k = sin(f + ph), up = max(0, cos(f + ph)); p[5 + d * 6] = a + k * .26 * w; p[6 + d * 6] = b + up * .45 * w; p[7 + d * 6] = c; p[8 + d * 6] = s; }; leg(0, -.17, .25, 1.1, .63, .5, 0); p[9] = -1; leg(1, 1.22, .22, .1, -.1, 1, PI); leg(2, 1.22, .15, .1, -.12, 1, 0); leg(4, 1.22, .15, .1, .12, 1, PI); p[23] = -.42 + sin(f * .5) * .12; p[24] = -.15 + sin(f * .5 + .8) * .2; p[25] = .55 + sin(f * .5 + 1.6) * .3; });
    const wing = H.gesture('wing', budr); this.wings = new Pool(H, budr, 5, (p, i, t) => { p.set(wing); const f = t * 5.2 + i * 1.3; p[0] = .3; for (let d = 1; d < 5; d++) { p[5 + d * 6] += .12 - .26 * sin(f - 1); p[6 + d * 6] += .1 - .2 * sin(f - 1.6); } p[2] = -.1; });
    this.planted = []; this.look = [0, 0]; this.near = null; this.reset();
  }
  /** Sends the elephants across, so that they are in the middle when you get near. */
  parade() { this.march = 0; this.marchZ = this.z - 33; }
  reset() { this.march = -1; this.z = 0; this.speed = 0; this.roll = 0; this.planted.length = 0; this.drop = 1; this.sunD = 86; }
  /** Where a point of the flat world ends up once the ground has curled. Same sums as the shader. */
  bend(p, eye) { const d = p[2] - eye[2]; let y = p[1] - d * d * this.fall, x = p[0]; if (this.roll > 1e-4) { const a = x * this.roll, s = sin(a), c = cos(a), h = sin(a / 2); return [s / this.roll - y * s, 2 * h * h / this.roll + y * c, p[2]]; } return [x, y, p[2]]; }
  put(rig, m, bones, paint, pal, seed, glow = 0) { const s = scaleOf(m), p = this.bend(at(m, [0, .8, 0]), this.eye), q = project(this.cam, p); if (q[2] < -s * 2) return 0; const z = max(q[2], s), mx = s * 6 / z; if (abs(q[0]) > 1 + mx / this.cam.w || abs(q[1]) > 1 + mx / this.cam.h) return 0; const size = s * 1.9 / (z * 2 * this.cam.h) * .8; if (size < .004) return 0; this.H.add(rig, m, bones, size, paint, pal, seed, glow, 0, 1, 0); this.at = q; return size; }
  tree(m, bones, depth, t, pal, seed) {
    const H = this.H, size = this.put(H.rigs.tree, m, bones, 1.2, pal, seed); if (!size && depth) return;
    for (let d = 0; d < 5; d++) { const c = M(), s = hash(seed * 1e6 | 0, d, depth), b = this.leaves.at[floor(s * 20)]; H.tip(H.rigs.tree, bones, m, d, c); if (depth < 1 && (size > .05 || !size)) this.tree(c, b, depth + 1, t, (pal + 1) % 8, s); else this.put(H.rigs.bud, c, b, 1.2, (pal + 1 + depth) % 8, s); }
  }
  draw(t, dt, ptr, aspect) {
    const H = this.H; for (const p of [this.arms, this.leaves, this.trunks, this.fans, this.daisies, this.suns, this.walk, this.wings]) p.update(t);
    this.fall = .0022 * (1 - ramp(0, .03, this.roll)); this.z -= this.speed * dt; this.look = [ease(this.look[0], ptr[0], 2.5, dt), ease(this.look[1], ptr[1], 2.5, dt)];
    const R = this.roll > 1e-4 ? 1 / this.roll : 0, D = this.drop, gx = sin(this.z * .045) * 1.1 * (1 - ramp(0, .05, this.roll)), gy = hill(gx, this.z - 2) + 2.5 + D * 34; let eye = [gx, gy, this.z]; if (R) eye[1] = mix(gy, max(R, gy), ramp(.012, .058, this.roll));
    const ya = this.look[0] * .55 * (1 - D), pi = mix(.10 + this.look[1] * .22, -PI / 2 + .02, ramp(.0, .9, D)), dir = [sin(ya) * cos(pi), sin(pi), -cos(ya) * cos(pi)], up = [sin(ya) * -sin(pi), cos(pi), cos(ya) * sin(pi)];
    this.eye = eye; const fov = mix(.95, 1.15, ramp(0, .06, this.roll)), cam = this.cam = camera(eye, add(eye, dir), aspect < 1 ? fov * 1.12 : fov, aspect, .25, 400, sin(t * .31) * .025 + this.look[0] * -.05, up);
    this.near = null;
    const j0 = floor((this.z - 128) / CELL), j1 = floor((this.z + 10) / CELL), W = R ? PI * R : 1e9, top = R ? max(4, R * .62) : 1e9;
    const flat = 1 - ramp(0, .05, this.roll);   // once the ground is a tube, everybody faces along it
    // nobody likes to be flown through, so whoever is in the way goes down for a moment
    const duck = (x, z, k) => ramp(1.2 * k, 4 * k, hypot(x - eye[0], z - eye[2]));
    for (let j = j0; j <= j1; j++) for (let i = 0; i < CX; i++) {
      const o = this.things[((j % CZ + CZ) % CZ) * CX + i], z = o.z + floor(j / CZ) * CZ * CELL; if (abs(o.x) > W) continue; const y = hill(o.x, z), rise = ramp(-126, -100, z - this.z); if (rise <= 0) continue; const s = (R ? min(o.s * (o.kind === 'tree' ? 1 : 1 + .6 * ramp(0, .07, this.roll)), top / (o.kind === 'tree' ? 3.6 : 2)) : o.s) * (.3 + .7 * rise) * (R ? 1 : duck(o.x, z, 1)); if (s < .05) continue;
      // things turn to look at whoever goes past
      const face = Math.atan2(eye[0] - o.x, eye[2] - z) * .75 * flat + o.yaw * .6 * (.4 + .6 * flat), c = cos(face), n = sin(face), sw = sin(t * .8 + o.seed * 9) * .06, frame = (x, yy, zz, k, flip = 1) => Float64Array.of(-c * k, sw * k, -n * k, x, sw * k * c, k, 0, yy, n * k, 0, -c * k, zz);
      if (o.kind === 'tree') { this.tree(frame(o.x, y + s * 1.85, z, s), this.trunks.at[floor(o.seed * 6)], 0, t, o.pal, o.seed); continue; }
      if (o.kind === 'fan') { this.put(H.rigs.fan, frame(o.x, y + s * 1.25, z, s), this.fans.at[floor(o.seed * 8)], 1.2, o.pal, o.seed); for (const [dx, dz, k, q] of o.more) this.put(H.rigs.fan, frame(o.x + dx, hill(o.x + dx, z + dz) + s * k * 1.25, z + dz, s * k), this.fans.at[floor(q * 8)], 1.2, (o.pal + 1 + floor(q * 3)) % 8, q); continue; }
      if (o.kind === 'arm') { this.arm(frame, o.x, y, z, s, o.pal, o.seed, ptr, t, dt, o); for (const [dx, dz, k, q] of o.more) this.put(H.rigs.five, frame(o.x + dx, hill(o.x + dx, z + dz) + s * k * .85, z + dz, s * k), this.arms.at[floor(q * 24)], 1.2, floor(q * 77) % 8, q); continue; }
      for (const [dx, dz, k, q] of [[0, 0, 1, o.seed], ...o.more]) { const x = o.x + dx * 1.3, zz = z + dz * 1.3, a = q * 9 + t * .15, kk = s * k * .8, l = Float64Array.of(cos(a) * kk, -sin(a) * kk, 0, x, 0, 0, -kk, hill(x, zz) + .12, sin(a) * kk, cos(a) * kk, 0, zz); this.put(H.rigs.daisy, l, this.daisies.at[floor(q * 6)], 1.2, (o.pal + floor(q * 3)) % 8, q); }
    }
    for (const p of this.planted) { p.age += dt; const k = p.age > 14 ? ramp(16, 14, p.age) : p.age < 1.2 ? 1 - exp(-6 * p.age) * cos(p.age * 9) : 1, y = hill(p.x, p.z), face = Math.atan2(eye[0] - p.x, eye[2] - p.z), c = cos(face), n = sin(face), s = p.s * duck(p.x, p.z, .9); if (k > .02 && s > .05) this.put(p.rig, Float64Array.of(-c * s, 0, -n * s, p.x, 0, s * k, 0, y + s * (.85 * k - (1 - k) * .6), n * s, 0, -c * s, p.z), p.rig === H.rigs.fan ? this.fans.at[p.i % 8] : this.arms.at[p.i % 24], 1.2, p.pal, p.seed, .25 * exp(-p.age * 1.5)); } this.planted = this.planted.filter(p => p.age < 16);
    this.fauna(t, dt);
    // the sun keeps its distance until it is asked not to
    const sd = this.sunD, sk = 9.5, sy = R ? mix(eye[1] + 15, eye[1], ramp(.02, .06, this.roll)) : mix(gy - 2.5, 2, .5) + 17, sp = [(5 + gx) * (1 - ramp(0, .02, this.roll)), sy, eye[2] - sd]; this.sunAt = sp;
    const sa = t * .10, k = sk; H.add(H.rigs.sun, Float64Array.of(-cos(sa) * k, sin(sa) * k, 0, sp[0], sin(sa) * k, cos(sa) * k, 0, sp[1], 0, 0, -k, sp[2]), this.suns.at[0], 1, 2, 3, .3, 1, 0, 0, 0);
    return cam;
  }
  arm(frame, x, y, z, s, pal, seed, ptr, t, dt, o) {
    const H = this.H, m = frame(x, y + s * .85, z, s), b = this.arms.at[floor(seed * 24)]; let bones = b, glow = 0; o.hi = ease(o.hi || 0, o.want || 0, 6, dt); o.want = 0;
    if (o.hi > .02) { const p = this.tmp ||= H.rigs.five.rest(), g = H.gesture(o.joke || 'spread', H.rigs.five); blend(p, this.easy ||= H.gesture('easy', H.rigs.five), g, o.hi); p[0] = .62 + o.hi * .25; p[2] = sin(t * 9) * .42 * o.hi; p[8] += 0; bones = H.bones(H.rigs.five, p); glow = o.hi * .18; }
    if (this.put(H.rigs.five, m, bones, 1.2, pal, seed, glow)) { const e = hypot((this.at[0] - ptr[0]) * this.cam.w / this.cam.h, this.at[1] - ptr[1]); if (this.at[2] < 34 && e < .30) { o.want = 1; if (e < .25 && (!this.near || this.at[2] < this.near.d)) this.near = { o, d: this.at[2] }; } }
  }
  fauna(t, dt) {
    const H = this.H;
    // a herd, crossing in front of you when it is introduced
    if (this.march >= 0) { this.march += dt; for (let i = 0; i < 5; i++) { const s = [2.5, 2.9, 2.2, 2.7, 1.5][i], x = -17 + this.march * 3.1 - i * 5.6, z = this.marchZ - (i % 2) * 1.8; if (abs(x) > 44) continue; const y = hill(x, z), F = [1, 0, sin(x * .1 + i) * .12], U = [0, 1, 0], S = cross(F, U); this.put(H.rigs.bud, basis(S, F, U, [x, y + .77 * s + abs(sin(t * 2.2 + i * 1.3)) * .05 * s, z], s), this.walk.at[i], 1.2, [2, 6, 2, 0, 3][i], .12 + i * .13); } }
    // a flock, each bird two hands with crossed thumbs
    if (this.roll < .02) for (let i = 0; i < 13; i++) {
      const a = t * .22 + i * .21 + (i % 3) * .5, r = 13 + (i * 29 % 7), cx = sin(a) * r + 2, cz = this.z - 26 + cos(a) * r * .8, y = 9.5 + sin(t * .5 + i) * 1.4 + (i * 17 % 5), F = norm([cos(a), sin(t * .5 + i) * .12, -sin(a) * .8]), S0 = norm(cross(F, [0, 1, 0])), U0 = cross(S0, F), bank = .35, U = add([U0[0] * cos(bank), U0[1] * cos(bank), U0[2] * cos(bank)], S0, sin(bank)), S = cross(F, U), fl = sin(t * 5.2 + (i % 5) * 1.3) * .62 + .12, s = (1.05 + (i % 3) * .18) * (1 - ramp(0, .02, this.roll)) + .001;
      for (const k of [-1, 1]) { const Y = norm(add([S[0] * k * cos(fl), S[1] * k * cos(fl), S[2] * k * cos(fl)], U, sin(fl))), X = F, Z = norm(add([U[0] * cos(fl), U[1] * cos(fl), U[2] * cos(fl)], S, -k * sin(fl))); this.put(H.rigs.bud, basis(X, Y, Z, add([cx, y, cz], S, k * .12 * s), s), this.wings.at[i % 5], 1.2, i % 4 ? 5 : 1, i * .077); }
    }
  }
  ptrRay(ptr) { const c = this.cam; return norm(add(add([-c.z[0], -c.z[1], -c.z[2]], c.x, ptr[0] * c.w), c.y, ptr[1] * c.h)); }
  /** Something comes up where you point. Returns it, or nothing if you pointed at the sky. */
  plant(ptr) {
    const d = this.ptrRay(ptr), e = this.eye; let p = null; for (let s = 2; s < 60; s += .25) { const q = add(e, d, s), y = hill(q[0], q[2]) - (q[2] - e[2]) ** 2 * this.fall; if (q[1] < y) { p = q; break; } } if (!p || abs(p[0]) > 50) return null; const i = this.count = (this.count || 0) + 1, r = hash(i, 5);
    const o = { x: p[0], z: p[2], s: .8 + r * .9, age: 0, i, pal: i % 8, seed: r, rig: i % 4 === 0 ? this.H.rigs.fan : this.H.rigs.five }; this.planted.push(o); if (this.planted.length > 60) this.planted.shift(); return o;
  }
}

// ---- 4. all of them ---------------------------------------------------------------------------------------------------------------------
export class Wheel {
  constructor(H) {
    this.H = H; this.rings = []; let r = 1.75; for (let i = 0; i < 11; i++) { const s = .80 * Math.pow(1.2, i), n = 5 * max(2, Math.round(TAU * r / (s * 1.3) / 5)); this.rings.push({ r, s, n, i }); r += s * 1.28; }
    const rig = H.rigs.bud, shut = bud(H, rig), open = H.gesture('spread', rig), five = H.gesture('five', rig), flat = H.gesture('fist', rig); this.k = 0; this.fold = 0; this.beat = 0; this.turn = 0;
    this.pool = new Pool(H, rig, 36, (p, i, t) => { const ring = floor(i / 3), w = .5 + .5 * sin(t * 1.25 - ring * .62 + (i % 3) * .35), o = clamp(mix(w * w * (3 - 2 * w), 1, this.beat * .8)), f = ramp(0, 1, clamp(this.fold * 2.2 - (10 - ring) * .11)); blend(p, shut, i % 3 ? open : five, o); if (f > 0) blend(p, p, flat, f); alive(p, t * 1.6, i, 1.2); p[1] += -.35 + .5 * o; p[3] += this.beat * sin(t * 13 + i * 2.1) * .30; });
    this.heart = new Pool(H, H.rigs.sun, 1, (p, i, t) => { for (let d = 0; d < 24; d++) { const w = .5 + .5 * sin(t * 1.25 + d * TAU / 24 * 3), f = ramp(0, 1, this.fold * 1.6 - .2); p[5 + d * 6] = mix(mix(-.14, .5, w * w), 1.35, f); p[6 + d * 6] = mix(mix(-.05, .4, w * w), 1.5, f); p[7 + d * 6] = mix(.1 * w, .8, f); } });
    this.dist = 11; this.fingers = this.rings.reduce((a, r) => a + r.n * 5, 24);
  }
  draw(t, dt, ptr, aspect) {
    this.pool.update(t); this.heart.update(t); const H = this.H, d = this.dist, eye = [ptr[0] * 1.6, ptr[1] * 1.2, d], cam = camera(eye, [0, 0, 0], .95, aspect, .3, 120, this.turn, [0, 1, 0]); this.eye = eye; this.turn += dt * .035;
    for (const R of this.rings) {
      const k = clamp((this.k * 15 - R.i) / 3), g = k * (1 + .3 * sin(k * PI)) * (1 - ramp(0, 1, clamp(this.fold * 2.4 - .7 - (10 - R.i) * .08))); if (g <= .01) continue; const dir = R.i % 2 ? 1 : -1, spin = dir * t * .055 + R.i * .4, z = -Math.pow(R.r / 13, 2) * 3.2 + sin(t * 1.25 - R.i * .62) * .22, lean = .28 + R.i * .012;
      for (let j = 0; j < R.n; j++) { const a = j / R.n * TAU + spin, s = sin(a), c = cos(a), r = R.r * mix(.55, 1, min(1, k)), Y = norm([s * cos(lean), c * cos(lean), sin(lean)]), X = [-c, s, 0], Z = cross(X, Y), q = project(cam, [s * r, c * r, z]); if (abs(q[0]) > 1.25 || abs(q[1]) > 1.35) continue; H.add(H.rigs.bud, basis(X, Y, Z, [s * r, c * r, z], R.s * g * 1.12), this.pool.at[R.i * 3 + j % 3], R.s * 1.9 / (max(q[2], 1) * 2 * cam.h), 1.2, [0, 4, 6, 2, 1, 7, 3][R.i % 7], (R.i * .17 + j % 3 * .2) % 1, .03 + this.beat * .22); }
    }
    { const a = t * .1, k = 1.05 * (1 - ramp(.62, 1, this.fold)); if (k > .01) H.add(H.rigs.sun, Float64Array.of(-cos(a) * k, sin(a) * k, 0, 0, sin(a) * k, cos(a) * k, 0, 0, 0, 0, -k, .25), this.heart.at[0], .8, 2, 3, .3, .55 * (1 - this.fold), 0, 0, 0); }
    return cam;
  }
}
export { fit, hash };
