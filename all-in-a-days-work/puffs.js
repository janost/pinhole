// Smoke, dust and fireworks. All of it follows from the clock, so it can run backwards.
import { gl, vao, buffer, random, clamp, smooth, set } from './gl.js';

const MAX = 900;
export class Puffs {
  constructor(ground) {
    const r = random(64), E = this.list = [], add = (x, n, from, to, o) => E.push({ x, z: -n, y: ground(x, -n), from, to, n: 6, h: 260, s: 14, grow: 60, a: .5, col: [.30, .28, .26], glow: 0, sp: .055, seed: r() * 10, ...o });
    const around = (k, x, n, R, f) => { for (let i = 0; i < k; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * R; f(x + Math.cos(a) * q, n + Math.sin(a) * q, i); } };
    add(-40, -590, -760, -630, { n: 9, h: 85, s: 2.5, grow: 15, a: .5, col: [.62, .60, .58], glow: 1.5, sp: .16 }); this.fire = E[0];
    around(16, 200, -520, 420, (x, n) => add(x, n, -748, -600, { n: 4, h: 80, s: 2.5, grow: 14, a: .28, col: [.6, .58, .56], sp: .09 }));
    const burn = { n: 11, h: 620, s: 34, grow: 170, a: .85, col: [.14, .12, .11], glow: 1, sp: .075 };
    around(15, 150, -260, 520, (x, n) => add(x, n, -390, -380, burn));
    around(24, 520, -640, 640, (x, n) => add(x, n, 64, 73.5, burn));
    for (const [y, x, n, k] of [[410, 600, 1450, 5], [455, -100, -200, 3], [546, -1700, -600, 3], [1084, 1200, -800, 9], [1527, -1300, 700, 8]]) around(k, x, n, 420, (x, n) => add(x, n, y, y + 8, { ...burn, n: 8, h: 480, s: 26, a: .7, glow: .7 }));
    for (const [x, n] of [[170, -230], [120, 60], [60, -880], [-500, 260], [-640, 80]]) add(x, n, 620, 1430, { n: 8, h: 330, s: 7, grow: 60, a: .34, col: [.85, .83, .80] });      // lime kilns, burning marble
    around(34, 200, -100, 1700, (x, n) => add(x, n, -120, 470, { n: 3, h: 130, s: 4, grow: 26, a: .16, col: [.6, .57, .54], hearth: 1 }));
    around(20, -780, 260, 560, (x, n) => add(x, n, 900, 1880, { n: 3, h: 120, s: 4, grow: 24, a: .17, col: [.6, .57, .54], hearth: 1 }));
    for (const [x, n] of [[-320, -2880], [-160, -3050], [-700, -1850], [2500, 420], [2620, 560], [-900, -2650]]) add(x, n, 1886, 1968, { n: 10, h: 560, s: 9, grow: 110, a: .55, col: [.17, .16, .16], up: 40 });
    for (let i = 0; i < 4; i++) add(1520 + i * 55, 720 - i * 42, 1863, 1958, { n: 5, h: 120, s: 5, grow: 34, a: .5, col: [.9, .9, .9], sp: .12 });
    add(-564, -3987, 1823, 1829, burn); around(6, 2450, 620, 280, (x, n) => add(x, n, 1943.4, 1948, { ...burn, glow: .5 }));
    add(690, -540, 1349, 1356, { n: 9, h: 90, s: 18, grow: 60, a: .6, col: [.86, .76, .60], sp: .14, spread: 80 });          // the earthquake
    this.data = new Float32Array(MAX * 8); this.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    this.vao = vao([[0, buffer(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1])), 2, 'FLOAT'], [1, this.buf, 4, 'FLOAT', false, 32, 0, 1], [2, this.buf, 4, 'FLOAT', false, 32, 16, 1]], buffer(new Uint16Array([0, 1, 2, 0, 2, 3]), gl.ELEMENT_ARRAY_BUFFER));
    this.none = gl.createVertexArray();
  }
  /** Dust off the big sites while they go up. */
  dust(sites) {
    for (const s of sites) if (s.top > 22 && s.r >= 45 && s.name !== 'church' && s.name !== 'wall') { const k = Math.min(9, 3 + s.r / 25 | 0); this.list.push({ x: s.x, z: s.z, y: s.y, from: s.b, to: s.b + 9, n: k, h: 70 + s.top * .7, s: s.r * .18, grow: s.r * .55, a: .34, col: [.86, .76, .60], glow: 0, sp: .12, seed: s.x % 7, spread: s.r * .75 }); }
  }
  smoke(year, t, h, eye, L) {
    const D = this.data, out = []; 
    for (const e of this.list) {
      let k = Math.min(smooth(e.from, e.from + 1.2, year), smooth(e.to, e.to - (e.to - e.from) * .3, year)); if (k <= 0) continue;
      if (e.hearth) k *= Math.max(smooth(4.5, 6.5, h) * smooth(10, 8, h), smooth(16, 18.5, h) * smooth(23, 21, h), .15);
      const d2 = (e.x - eye[0]) ** 2 + (e.z - eye[2]) ** 2; if (e.s < 5 && d2 > 1.6e7) continue; out.push([d2, k, e]);
    }
    out.sort((a, b) => b[0] - a[0]); let n = 0;
    for (const [, k, e] of out) for (let i = 0; i < e.n && n < MAX; i++) {
      const p = (t * e.sp + i / e.n + e.seed) % 1, id = Math.floor(t * e.sp + i / e.n + e.seed) * 7.7 + i * 3.1 + e.seed, w = Math.sin(id) * .5 + .5, v = Math.sin(id * 2.3), o = n++ * 8, sp = e.spread || 0, q = Math.pow(p, .8);
      D[o] = e.x + v * sp + (p ** 1.4) * e.h * .55 + Math.sin(id + p * 4) * e.grow * .16; D[o + 1] = e.y + (e.up || 0) + e.s * .5 + q * e.h * (.8 + .4 * w); D[o + 2] = e.z + (w * 2 - 1) * sp - (p ** 1.4) * e.h * .22; D[o + 3] = e.s + e.grow * q;
      const g = e.glow * Math.max(0, 1 - p * 2.6) ** 2 * .16, a = e.a * k * smooth(0, .07, p) * (1 - p) ** 1.3;
      D[o + 4] = e.col[0] + g * 3.4; D[o + 5] = e.col[1] + g * 1.7; D[o + 6] = e.col[2] + g * .9; D[o + 7] = Math.min(1, a * (1 + g * .4));
    }
    // flames, short and quick
    for (const [, k, e] of out) if (e.glow) for (let i = 0; i < (e.s > 5 ? 12 : 5) && n < MAX; i++) {
      const u = t * .55 + i / 5 + e.seed, p = u % 1, id = Math.floor(u) * 5.3 + i * 4.7 + e.seed, sp = e.s > 5 ? 120 : .8, z = e.s > 5 ? 1 : .22, o = n++ * 8, b = k * e.glow * (1 - p) * smooth(0, .15, p);
      D[o] = e.x + Math.sin(id) * sp + p * 9 * z; D[o + 1] = e.y + (6 + 12 * z) * z + p * (e.s > 5 ? 170 : 10); D[o + 2] = e.z + Math.sin(id * 1.9) * sp + Math.sin(p * 5 + id) * 9 * z; D[o + 3] = e.s > 5 ? 2.2 + 2.5 * (1 - p) : (13 + 16 * p) * z;
      D[o + 4] = 1 + 2.6 * b; D[o + 5] = 1 + 1.0 * b; D[o + 6] = 1 + .16 * b; D[o + 7] = Math.min(.9, b * .8);
    }
    if (!n) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, n * 8); gl.bindVertexArray(this.vao); gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, n);
  }
  /** bursts: { x, y, z, age, tint, kind, seed } */
  sparks(bursts) {
    const p = gl.getParameter(gl.CURRENT_PROGRAM); gl.bindVertexArray(this.none);
    for (const b of bursts) { set(p, { uBurst: [b.x, b.y, b.z, b.age], uTint: b.tint, uKind: b.kind, uSeed: b.seed }); gl.drawArrays(gl.POINTS, 0, b.kind ? 900 : 460); }
  }
}
