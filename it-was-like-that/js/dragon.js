// The dragon. One body, two ways of being drawn: flat, as cobalt on the jar, or round, in the air. It moves like a train: the head lays
// down a track and every ring of the body follows it, so when the head leaves the glaze the rest pours out through the same spot.
import { PI, TAU, sin, cos, min, max, abs, hypot, atan2, exp, clamp, mix, smooth, rng, ease, add, sub, mul, dot, len, norm, cross, lerp3, qframe, quat, qrot } from './math.js';
import { onJar, jarNormal, prof, arcAt, S } from './jar.js';

export const LEN = 13, TAIL = 1.7, N = 240, STEP = (LEN + TAIL) / (N - 1), FLAT = .40, AIR = 1.12, EYE = [.285, .205, .175];
const girth = s => { const k = [[0, .185], [.6, .182], [1.6, .20], [3, .245], [5.5, .262], [8, .235], [10, .165], [11.6, .10], [12.6, .052], [13, .03]]; let i = 0; while (i < k.length - 2 && k[i + 1][0] < s) i++; return mix(k[i][1], k[i + 1][1], smooth(k[i][0], k[i + 1][0], s)); };

// ---- meshes ----
// Everything is measured in head lengths. flex 0: rigid, hung on ring `s`. flex 1: bends with the body, x is minus the distance from the head.
export async function sculpt(G) {
  const { gl, buffer, mesh } = G, raw = await (await fetch(new URL('../dragon.bin', import.meta.url), { cache: 'no-cache' })).arrayBuffer(), n = new DataView(raw).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))); let at = 4 + n;
  const out = {};
  for (const m of info) {
    const dv = new DataView(raw, at, m.nv * 12), src = m.wide ? new Uint32Array(raw, at + m.nv * 12, m.ni) : new Uint16Array(raw, at + m.nv * 12, m.ni); at += m.nv * 12 + Math.ceil(src.byteLength / 4) * 4;
    const k = m.half ? 2 : 1, V = new Float32Array(m.nv * k * 8), I = new Uint32Array(m.ni * k), b = m.box;
    for (let i = 0; i < m.nv; i++) for (let h = 0; h < k; h++) { const f = h ? -1 : 1, o = (i + h * m.nv) * 8; for (let j = 0; j < 3; j++) { V[o + j] = (b[j] + dv.getUint16(i * 12 + j * 2, true) / 65535 * (b[j + 3] - b[j])) * (j === 2 ? f : 1); V[o + 3 + j] = dv.getInt8(i * 12 + 8 + j) / 127 * (j === 2 ? f : 1); } V[o + 6] = dv.getUint8(i * 12 + 6); V[o + 7] = dv.getUint8(i * 12 + 7) / 255; }
    I.set(src); if (k === 2) for (let i = 0; i < m.ni; i += 3) { I[m.ni + i] = src[i] + m.nv; I[m.ni + i + 1] = src[i + 2] + m.nv; I[m.ni + i + 2] = src[i + 1] + m.nv; }
    const vb = buffer(V); out[m.name] = mesh([[vb, 0, 3, gl.FLOAT, false, 32, 0], [vb, 1, 3, gl.FLOAT, false, 32, 12], [vb, 2, 2, gl.FLOAT, false, 32, 24]], I);
  }
  // Skin of the body, spikes, and locks of hair share a layout: position, normal, [material, ink], scale coordinates.
  const V = [], I = []; const quadStrip = (rows, cols, base) => { for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = base + i * cols + j; I.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols); } };
  { const R = 420, C = 45; let row = 0;
    for (let i = 0; i < R; i++) { const s = mix(-.12, LEN, i / (R - 1)), r = girth(max(0, s)), r2 = girth(max(0, s) + .05), sl = (r2 - r) / .05; row += LEN / R / (r * .36);
      for (let j = 0; j < C; j++) { const a = j / (C - 1) * TAU - PI, c = cos(a), z = sin(a), bel = smooth(-.55, -1, c); V.push(-s, r * c * 1.1 * (1 - .12 * bel), r * z * .96, sl, c, z, 8, 0, row, a); } }
    quadStrip(R, C, 0); }
  const R = rng(5);
  // A curved, flattened horn of `n` rings through three points. mat 9: spike, 5: hair.
  const lock = (a, b, c, r, flat, side, mat, n, m, uv) => { const ph = mat === 5 ? R() : 0, base = V.length / 10; for (let i = 0; i < n; i++) { const t = i / (n - 1), p = lerp3(lerp3(a, b, t), lerp3(b, c, t), t), T = norm(lerp3(sub(b, a), sub(c, b), t)), X = norm(cross(T, side)), Y = cross(X, T), q = r * (1 - t) ** .8 * (.72 + 1.1 * t * (1 - t)); for (let j = 0; j < m; j++) { const an = j / (m - 1) * TAU, u = cos(an), v = sin(an), w = add(mul(X, u * q), mul(Y, v * q * flat)), nn = norm(add(mul(X, u * flat), mul(Y, v))); V.push(...add(p, w), ...add(nn, T, .15), mat, ph, t, mat === 5 ? j / (m - 1) * 2 % 1 : uv ?? R()); } } quadStrip(n, m, base); };
  for (let i = 0; i < 104; i++) { const s = .28 + i / 104 * (LEN - .5), r = girth(s) * 1.08, h = mix(.25, .10, s / LEN) * (1 + .22 * (i & 1)) * smooth(-.4, .5, s); lock([-s + .045, r - .035, 0], [-s - .02, r + h * .55, 0], [-s - .20 - h * .35, r + h, 0], .082, .28, [0, 0, 1], 9, 6, 7); }
  // Mane: locks that start behind the horns and jaw and stream back along the neck.
  for (let i = 0; i < 42; i++) { const a = mix(-2.35, 2.35, (i + R()) / 42), l = mix(.8, 1.7, R()) * (1 - .22 * abs(a) / 2.4), r = .20, x = -mix(.18, .42, R()), out = mix(.10, .30, R()); lock([x, cos(a) * r + .02, sin(a) * r], [x - l * .45, cos(a) * (r + out) + .06, sin(a) * (r + out)], [x - l, cos(a) * (r + out * mix(.4, 1.5, R())) + mix(-.05, .16, R()), sin(a) * (r + out * mix(.5, 1.4, R()))], mix(.05, .078, R()), .5, norm([0, -sin(a), cos(a)]), 5, 14, 9); }
  // Tail: a flame.
  for (let i = 0; i < 15; i++) { const u = (i / 14 - .5) * 2, l = mix(1.55, .7, abs(u)); lock([-LEN + .18 + .1 * abs(u), 0, 0], [-LEN - l * .45, u * .42, (R() - .5) * .10], [-LEN - l, u * .26 + (R() - .5) * .16, (R() - .5) * .16], .085, .5, [0, 0, 1], 5, 14, 9); }
  // Tufts along the shins are baked; these are the flames that lick back from the shoulders.
  for (const s0 of [2.9, 8.3]) for (const f of [-1, 1]) for (let i = 0; i < 5; i++) { const l = mix(.8, 1.5, R()), y = mix(-.12, .16, i / 4); lock([-s0 + .02, y, f * .22], [-s0 - l * .4, y + .16 + .05 * i, f * .40], [-s0 - l, y + .1 + .09 * i, f * mix(.26, .5, R())], .05, .6, [0, 1, 0], 5, 10, 6); }
  // Whiskers.
  for (const f of [-1, 1]) for (const [p, r] of [[[[.90, .09, .15], [1.25, .42, .62], [.55, .62, 1.0], [-.45, .34, 1.02], [-1.25, .60, .78]], .019], [[[.86, .02, .16], [1.08, -.22, .5], [.62, -.46, .74], [-.15, -.42, .72]], .013]]) { const base = V.length / 10, n = 44, m = 6, P = i => p[clamp(i, 0, p.length - 1)];
    for (let i = 0; i < n; i++) { const u = i / (n - 1) * (p.length - 1), k = min(p.length - 2, u | 0), t = u - k, c = [0, 1, 2].map(j => .5 * (2 * P(k)[j] + (P(k + 1)[j] - P(k - 1)[j]) * t + (2 * P(k - 1)[j] - 5 * P(k)[j] + 4 * P(k + 1)[j] - P(k + 2)[j]) * t * t + (3 * P(k)[j] - P(k - 1)[j] - 3 * P(k + 1)[j] + P(k + 2)[j]) * t ** 3)), T = norm(sub(P(k + 1), P(k))), X = norm(cross(T, [.1, .3, 1])), Y = cross(X, T), q = r * (1 - i / (n - 1) * .85); for (let j = 0; j < m; j++) { const an = j / (m - 1) * TAU, w = norm(add(mul(X, cos(an)), mul(Y, sin(an)))); V.push(c[0] + w[0] * q, c[1] + w[1] * q, (c[2] + w[2] * q) * f, w[0], w[1], w[2] * f, 10, 0, i / (n - 1), f); } }
    quadStrip(n, m, base); }
  const vb = buffer(new Float32Array(V)); out.body = mesh([[vb, 0, 3, gl.FLOAT, false, 40, 0], [vb, 1, 3, gl.FLOAT, false, 40, 12], [vb, 2, 2, gl.FLOAT, false, 40, 24], [vb, 3, 2, gl.FLOAT, false, 40, 32]], new Uint32Array(I));
  return out;
}

// ---- the track ----
const bez = (a, b, c, d, t) => a.map((v, i) => { const u = 1 - t; return u * u * u * v + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]; });
function rail(a, b, c, d) { const P = [], L = [0]; for (let i = 0; i <= 90; i++) { P.push(bez(a, b, c, d, i / 90)); if (i) L.push(L[i - 1] + hypot(...P[i].map((v, k) => v - P[i - 1][k]))); } return { L: L[90], at(s) { s = clamp(s, 0, L[90]); let i = 1; while (i < 90 && L[i] < s) i++; const t = (s - L[i - 1]) / (L[i] - L[i - 1] || 1), p = P[i - 1].map((v, k) => mix(v, P[i][k], t)), e = P[i].map((v, k) => v - P[i - 1][k]), l = hypot(...e) || 1; return { p, d: e.map(v => v / l) }; } }; }

const ZONE = 1.0, LIFT = .85, lift = d => LIFT * d * d;                     // how it peels off: over ZONE units it rises LIFT above the glaze
export class Dragon {
  constructor() {
    this.data = new Float32Array((N + 1) * 4 * 4); this.track = []; this.mode = 'swim'; this.a = 0; this.Y = arcAt(1.2); this.dir = 0; this.t = 0; this.beat = 0; this.speed = .55; this.want = .55; this.q = 0; this.exit = null; this.rise = 0;
    this.pos = [0, 0, 0]; this.fwd = [1, 0, 0]; this.up = [0, 1, 0]; this.jaw = .15; this.gaze = [.35, .1, .93]; this.lid = 0; this.bias = 0; this.rings = Array.from({ length: N }, () => ({ p: [0, 0, 0], a: 0, Y: 0, T: [1, 0, 0], D: [0, 1, 0], g: FLAT, k: 0, w: 0, ang: 0 }));
    // Lay a full length of track so that the body starts out on the jar.
    const roll = a => { this.track = []; this.q = this.beat = this.dir = 0; this.Y = arcAt(1.2); this.a = a; for (let i = 0; i < 700; i++) this.swim(.0245); }; roll(0); roll(-.85 - this.a); // so that the head is just coming round
    this.place(0);
  }
  need() { return (LEN + TAIL) * FLAT; }
  lay(s) { const L = this.track, a = L.at(-1); if (a) { const d = s.w >= 1 && a.w >= 1 || s.w > 0 ? len(sub(s.p, a.p)) : hypot((s.a - a.a) * prof(s.Y)[0], s.Y - a.Y); s.q = a.q + d / s.g; if (d < .006) return; } else s.q = 0; L.push(s); this.q = s.q; const lim = s.q - LEN - TAIL - 3; let k = 0; while (L.length - k > 4 && L[k + 2].q < lim) k++; if (k > 60) L.splice(0, k); }
  onGlaze(h = 0, w = 0, g = FLAT) { const n = jarNormal(this.a, this.Y), p = onJar(this.a, this.Y, h); const eu = [cos(this.a), 0, -sin(this.a)], ev = cross(n, eu); this.pos = p; this.up = norm(add(mul(eu, -sin(this.dir)), mul(ev, cos(this.dir)))); this.nrm = n; this.lay({ p, up: this.up, a: this.a, Y: this.Y, w, g, on: 1 }); }
  move(ds) { const r = prof(this.Y)[0]; this.a += cos(this.dir) * ds / r; this.Y += sin(this.dir) * ds; }
  // Its ordinary rounds: a long S that never meets its own tail.
  swim(dt) { const ds = this.speed * dt; this.beat += ds / FLAT; const mid = this.home ?? arcAt(1.13), goal = 1.02 * sin(this.beat * 1.22) - clamp((this.Y - mid - this.bias) * 1.5, -.7, .7); this.dir = ease(this.dir, goal, .10, dt * this.speed / .55); this.move(ds); this.onGlaze(); }
  // Bring the eye to a point on the glaze.
  seek(a, Y, dir = .06) { const c = cos(dir), s = sin(dir), r = prof(Y)[0], ex = (EYE[0] * c - EYE[1] * s) * FLAT, ey = (EYE[0] * s + EYE[1] * c) * FLAT; let A = a - ex / r; const y = Y - ey; while (A < this.a) A += TAU; while (A - TAU > this.a) A -= TAU; if ((A - this.a) * r < 1.5 + abs(y - this.Y) * 1.2) A += TAU;
    const R = 1 / r, L = (A - this.a) / R, k = min(1.7, L * .38); this.rail = rail([this.a * r, this.Y], [this.a * r + cos(this.dir) * k, this.Y + sin(this.dir) * k], [A * r - c * k, y - s * k], [A * r, y]); this.rr = r; this.s = 0; this.end = dir; this.mode = 'seek'; }
  leave() { this.mode = 'leave'; this.s = 0; this.exit = { q: this.q, a: this.a, Y: this.Y, p: this.pos.slice(), t: 0 }; this.lift0 = null; }
  // Come in to land: a curve that meets the glaze at (a, Y) going the way the picture goes.
  land(a, Y, dir = .1) { this.exit = null; this.rise = 0; this.touch = { a, Y, dir }; const r = prof(Y)[0], a0 = a - cos(dir) * ZONE / r, Y0 = Y - sin(dir) * ZONE, p1 = onJar(a0, Y0, lift(ZONE)), e = 1e-2, p2 = onJar(a0 + cos(dir) * e / r, Y0 + sin(dir) * e, lift(ZONE - e)), d = norm(sub(p2, p1)), l = len(sub(p1, this.pos)), k = clamp(l * .5, 1.6, 6); this.rail = rail(this.pos, add(this.pos, this.fwd, k), sub(p1, mul(d, k)), p1); this.s = 0; this.mode = 'land'; this.v0 = this.speed; this.upTo = null; this.a0 = a0; this.Y0 = Y0; }
  scale() { return this.g ?? FLAT; }
  step(dt, target) {
    this.t += dt; this.speed = ease(this.speed, this.want, .25, dt);
    if (this.mode === 'swim') this.swim(dt);
    else if (this.mode === 'seek') { const left = this.rail.L - this.s, v = min(this.want, .12 + left * 2.4); this.speed = ease(this.speed, v, .08, dt); this.s = min(this.rail.L, this.s + this.speed * dt); const { p, d } = this.rail.at(this.s); this.a = p[0] / this.rr; this.Y = p[1]; this.dir = atan2(d[1], d[0]); if (left > .004) this.onGlaze(); else this.mode = 'hold'; }
    else if (this.mode === 'leave') { // slide along the glaze, coming away from it
      const ds = this.speed * dt; this.s += ds; this.exit.t += dt; this.dir = ease(this.dir, .5, .3, dt); this.move(ds); const h = lift(this.s), old = this.pos, g = this.g = mix(FLAT, AIR, smooth(0, 5.5, this.q - this.exit.q)); this.onGlaze(h, smooth(.25, ZONE, this.s), g);
      this.fwd = norm(sub(this.pos, old)); if (this.s >= ZONE) { this.mode = 'fly'; } }
    else if (this.mode === 'fly') { const to = sub(target, this.pos), l = len(to), g = this.g = this.exit ? mix(FLAT, AIR, smooth(0, 5.5, this.q - this.exit.q)) : AIR;
      const side = norm(cross(this.fwd, this.up)), wob = add(mul(side, .30 * sin(this.t * 2.3)), mul(this.up, .34 * sin(this.t * 2.9 + 1))); let want = norm(add(mul(to, 1 / (l || 1)), wob));
      if (this.pos[1] < -.5) want = norm(add(want, [0, 1, 0], (-.5 - this.pos[1]) * 1.2));
      const c = clamp(dot(this.fwd, want), -1, 1), ang = Math.acos(c), turn = min(ang, (1.5 + 1.2 * smooth(6, 1.5, l)) * this.agility() * dt); if (ang > 1e-3) { let ax = cross(this.fwd, want); if (len(ax) < 1e-3) ax = this.up; this.fwd = norm(qrot(quat(norm(ax), turn), this.fwd)); this.turning = ease(this.turning || 0, dot(ax, this.up) * 1.1, .2, dt); }
      this.speed = ease(this.speed, this.want * mix(1.12, .82, smooth(.3, 1.8, ang)), .3, dt); this.pos = add(this.pos, this.fwd, this.speed * dt);
      let up = norm(add([0, 1, 0], side, -(this.turning || 0) * .9)); up = norm(sub(up, mul(this.fwd, dot(up, this.fwd)))); this.up = norm(lerp3(this.up, up, 1 - exp(-dt * 2.6))); this.lay({ p: this.pos.slice(), up: this.up, a: 0, Y: 0, w: 1, g, on: 0 }); }
    else if (this.mode === 'land') { const L = this.rail.L; this.speed = ease(this.speed, this.want, .2, dt); this.s += this.speed * dt; const far = max(0, L + ZONE - this.s), g = this.g = mix(FLAT, AIR, smooth(0, 4.5, far));
      if (this.s < L) { const { p, d } = this.rail.at(this.s); this.pos = p; this.fwd = d; const n = jarNormal(this.a0, this.Y0), D = cross(n, d), k = smooth(L * .35, L, this.s); let up = norm(lerp3([0, 1, 0], D, k)); up = norm(sub(up, mul(d, dot(up, d)))); this.up = norm(lerp3(this.up, up, 1 - exp(-dt * 7))); this.lay({ p, up: this.up, a: 0, Y: 0, w: 1, g, on: 0 }); }
      else { const d = this.s - L, T = this.touch, r = prof(T.Y)[0]; if (d < ZONE) { this.a = this.a0 + cos(T.dir) * d / r; this.Y = this.Y0 + sin(T.dir) * d; this.dir = T.dir; this.onGlaze(lift(ZONE - d), 1 - smooth(0, ZONE - .25, d), g); } else { this.a = T.a; this.Y = T.Y; this.dir = T.dir; this.g = FLAT; this.exit = null; this.entry = this.q; this.beat = 0; this.mode = 'swim'; } } }
    this.place(dt);
  }
  agility() { return this.quick || 1; }
  // Read the track back into rings.
  place(dt) {
    const L = this.track, R = this.rings, qh = this.q; let j = L.length - 1; const ph = this.t * 3.1;
    for (let i = 0; i < N; i++) { const s = i * STEP, q = qh - s; while (j > 1 && L[j - 1].q > q) j--; const b = L[j], a = L[j - 1] || b, t = clamp((q - a.q) / (b.q - a.q || 1), -6, 1), r = R[i];
      r.w = mix(a.w, b.w, clamp(t)); r.g = mix(a.g, b.g, clamp(t)); r.on = a.on && b.on; r.a = mix(a.a, b.a, t); r.Y = mix(a.Y, b.Y, t); if (!r.on) { const o = a.on ? a : b; r.a = o.a; r.Y = o.Y; } r.D = lerp3(a.up, b.up, clamp(t)); r.p0 = lerp3(a.p, b.p, t);
      r.sway = (.10 * smooth(.6, 3, s) + .10 * smooth(7, 12, s)) * sin(s * 1.55 - ph) * r.g; r.k = 0; if (r.on) { const e = this.exit; if (e && this.mode !== 'seek') r.k = max(r.k, smooth(e.q - 2.2, e.q + .2, q) * this.rise); if (this.touch && !e) r.k = max(r.k, smooth(this.entry === undefined ? 0 : this.entry + .4, (this.entry ?? qh) - 2.6, q) * (this.sink ?? 0)); if (r.w > 0) r.k = max(r.k, smooth(0, .3, r.w)); } else r.k = 1; }
    for (let i = 0; i < N; i++) { const r = R[i], a = R[max(0, i - 2)], b = R[min(N - 1, i + 2)];
      if (r.on) { const rr = prof(r.Y)[0]; r.ang = atan2(a.Y - b.Y, (a.a - b.a) * rr || 1e-6); if (!a.on || !b.on) r.ang = R[a.on ? max(0, i - 2) : min(N - 1, i + 2)].ang ?? 0; r.a1 = r.a - sin(r.ang) * r.sway / rr; r.Y1 = r.Y + cos(r.ang) * r.sway; }
      const T = norm(sub(a.p0, b.p0)); let D = norm(sub(r.D, mul(T, dot(r.D, T)))); r.T = T; r.D = D; r.p = add(r.p0, D, r.sway * (r.on && r.w < 1 ? 1 : 1)); }
    const d = this.data; for (let i = 0; i <= N; i++) { const r = R[min(i, N - 1)]; let T = r.T; if (i > 0 && i < N - 1) T = norm(sub(R[i - 1].p, R[i + 1].p)); const Dd = norm(sub(r.D, mul(T, dot(r.D, T)))), q = qframe(T, Dd, cross(T, Dd));
      d.set([r.p[0], r.p[1], r.p[2], r.g], i * 4); d.set(q, (N + 1 + i) * 4); d.set([r.on ? r.a1 : 0, r.on ? r.Y1 : 0, r.ang || 0, r.k], ((N + 1) * 2 + i) * 4); d.set([r.w, r.on ? 1 : 0, 0, 0], ((N + 1) * 3 + i) * 4); }
  }
  // Head-local point to the world.
  at(p) { const r = this.rings[0], S = cross(r.T, r.D); return add(add(add(r.p, r.T, p[0] * r.g), r.D, p[1] * r.g), S, p[2] * r.g); }
}
