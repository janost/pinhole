// Loose light: sparks, porcelain dust, lightning, threads of gold. All of it ends up as streaks in one buffer.
import { TAU, PI, sin, cos, min, max, random, clamp, mix, add, sub, mul, len, norm, cross, lerp3 } from './math.js';
export const MAXF = 2600;
const GOLD = [1, .56, .16], WHITE = [.55, .68, 1];
export class Fx {
  constructor() { this.data = new Float32Array(MAXF * 12); this.p = []; this.bolts = []; this.n = 0; }
  spark(p, v, life, size, col = GOLD, drag = 1.2, fall = .8) { if (this.p.length < 1900) this.p.push({ p: p.slice(), v, life, age: 0, size, col, drag, fall }); }
  puff(p, n, power, size = .012, col = GOLD, life = 1.4) { for (let i = 0; i < n; i++) { const a = random() * TAU, z = random() * 2 - 1, r = Math.sqrt(1 - z * z), s = power * random() ** .6; this.spark(p, [cos(a) * r * s, z * s, sin(a) * r * s], life * mix(.4, 1.3, random()), size * mix(.5, 1.4, random()), col); } }
  // A fork of lightning from a to b.
  bolt(a, b, life = .55, w = .05, depth = 0) { const n = 13, P = [a]; const d = sub(b, a), l = len(d), T = mul(d, 1 / l), X = norm(cross(T, [.31, .2, .93])), Y = cross(T, X); let ox = 0, oy = 0; for (let i = 1; i < n; i++) { ox += (random() - .5) * l * .10; oy += (random() - .5) * l * .10; const t = i / n, k = sin(t * PI); P.push(add(add(add(a, d, t), X, ox * k), Y, oy * k)); } P.push(b); this.bolts.push({ P, life, age: 0, w });
    if (depth < 2) for (let i = 0; i < 3; i++) { const k = 2 + (random() * (n - 4) | 0), c = P[k]; this.bolt(c, add(add(add(c, d, .16 + .2 * random()), X, (random() - .5) * l * .55), Y, (random() - .5) * l * .55), life * .7, w * .5, depth + 1); } }
  step(dt) {
    for (const q of this.p) { q.age += dt; const k = 2 ** (-dt * q.drag); q.v = [q.v[0] * k, q.v[1] * k - q.fall * dt, q.v[2] * k]; q.p = add(q.p, q.v, dt); } this.p = this.p.filter(q => q.age < q.life);
    for (const b of this.bolts) b.age += dt; this.bolts = this.bolts.filter(b => b.age < b.life);
  }
  // threads: extra segments this frame, [a, b, width, colour, strength]
  write(threads = []) {
    let n = 0; const d = this.data, put = (a, b, w, c, k) => { if (n >= MAXF) return; const o = n++ * 12; d[o] = a[0]; d[o + 1] = a[1]; d[o + 2] = a[2]; d[o + 3] = w; d[o + 4] = b[0]; d[o + 5] = b[1]; d[o + 6] = b[2]; d[o + 7] = 0; d[o + 8] = c[0]; d[o + 9] = c[1]; d[o + 10] = c[2]; d[o + 11] = k; };
    for (const b of this.bolts) { const t = b.age / b.life, k = (1 - t) ** 2 * (.6 + .4 * sin(b.age * 90)) * 7, show = clamp(b.age / .05) * (b.P.length - 1); for (let i = 0; i < show && i < b.P.length - 1; i++) put(b.P[i], b.P[i + 1], b.w * (1 - .6 * i / b.P.length), [1, .72, .36], k); }
    for (const [a, b, w, c, k] of threads) put(a, b, w, c, k);
    for (const q of this.p) { const f = 1 - q.age / q.life; put(q.p, sub(q.p, mul(q.v, .028)), q.size, q.col, f * f * 3); }
    this.n = n; return this;
  }
}
export { GOLD, WHITE };
