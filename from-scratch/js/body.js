// Talks to the compiled body. A Body is one build with four lanes: four ways of moving the same thing, side by side.
export const PLANET = 2.6, STEPS = 9;
const NODES = 72, FIELDS = ['x', 'y', 'u', 'w', 'press', 'restx', 'resty', 'mass', 'ra', 'rb', 'rlen', 'rsoft', 'ba', 'bb', 'bc', 'n0', 'n1', 'bcos', 'bsin', 'bsoft', 'share', 'reach', 'nc', 'ns', 'nb', 'nr', 'cx', 'cy', 'tiltc', 'tilts', 'work', 'load'];
let wasm, F, I, off, free = [], next = 0, size = 0;

export async function load(url) {
  const bytes = typeof url === 'string' || url instanceof URL ? await (await fetch(url)).arrayBuffer() : url;
  wasm = (await WebAssembly.instantiate(bytes)).instance.exports; size = wasm.size(); off = {}; FIELDS.forEach((f, k) => off[f] = wasm.offset(k) / 4); next = (wasm.heap() + 15) & ~15; look();
}
const look = () => { F = new Float32Array(wasm.memory.buffer); I = new Int32Array(wasm.memory.buffer); };

export class Body {
  constructor(plan, beat) {
    this.plan = plan; this.at = free.pop(); if (this.at === undefined) { this.at = next; next += size + 15 & ~15; if (next > wasm.memory.buffer.byteLength) { wasm.memory.grow(16); look(); } }
    const o = this.at >> 2, { x, y, rods, bends } = plan; this.n = x.length;
    I[o] = x.length; I[o + 1] = rods.length; I[o + 2] = bends.length; I[o + 3] = plan.nerves; F[o + 4] = PLANET; F[o + 5] = 9; F[o + 6] = 1.1; F[o + 7] = .25; F[o + 8] = 0; F[o + 9] = .6; F[o + 10] = beat;
    const f = (k, i, v) => F[o + off[k] + i] = v, n = (k, i, v) => I[o + off[k] + i] = v;
    x.forEach((_, i) => { f('restx', i, x[i]); f('resty', i, y[i]); f('mass', i, 1); });
    rods.forEach((r, i) => { n('ra', i, r.a); n('rb', i, r.b); f('rlen', i, r.l); f('rsoft', i, r.soft); });
    bends.forEach((b, i) => { n('ba', i, b.a); n('bb', i, b.b); n('bc', i, b.c); n('n0', i, b.n0); n('n1', i, b.n1); f('bcos', i, b.cos); f('bsin', i, b.sin); f('bsoft', i, b.soft); f('share', i, b.share); f('reach', i, b.reach); });
    this.o = o; this.stand(Math.PI / 2, 0);
  }
  // Puts all lanes down in the shape of the drawing, at an angle round the planet and a height above the ground.
  stand(angle, above) {
    const { x, y, low } = this.plan, c = Math.cos(angle), s = Math.sin(angle), h = PLANET + above - low; let sink = 1e9; for (let i = 0; i < this.n; i++) sink = Math.min(sink, Math.hypot(x[i], y[i] + h)); const up = h + PLANET + above - sink;
    for (let i = 0; i < this.n; i++) for (let l = 0; l < 4; l++) { this.set('x', i, l, x[i] * s + (y[i] + up) * c); this.set('y', i, l, -x[i] * c + (y[i] + up) * s); this.set('u', i, l, 0); this.set('w', i, l, 0); }
    F[this.o + 8] = 0; for (let l = 0; l < 4; l++) this.set('tilts', 0, l, 0);
  }
  // Puts all lanes in a pose that was kept: x and y of every point as they are with the body on top of the planet, turned to an angle.
  pose(p, angle) { const c = Math.cos(angle - Math.PI / 2), s = Math.sin(angle - Math.PI / 2); for (let i = 0; i < this.n; i++) for (let l = 0; l < 4; l++) { const x = p[2 * i], y = p[2 * i + 1]; this.set('x', i, l, x * c - y * s); this.set('y', i, l, x * s + y * c); this.set('u', i, l, 0); this.set('w', i, l, 0); } this.time = 0; }
  // The pose of the first lane, turned to the top of the planet.
  keep() { const a = Math.PI / 2 - this.angle(0), c = Math.cos(a), s = Math.sin(a), p = []; for (let i = 0; i < this.n; i++) { const x = this.get('x', i, 0), y = this.get('y', i, 0); p.push(x * c - y * s, x * s + y * c); } return p; }
  angle(lane) { let x = 0, y = 0; for (let i = 0; i < this.n; i++) { x += this.get('x', i, lane); y += this.get('y', i, lane); } return Math.atan2(y, x); }
  // Sideways and turning speed for everything at once, and a lean in radians.
  shove(side, spin, lean) {
    const n = this.n; let mx = 0, my = 0; for (let i = 0; i < n; i++) { mx += this.get('x', i, 0) / n; my += this.get('y', i, 0) / n; }
    const C = Math.cos(lean), S = Math.sin(lean); for (let i = 0; i < n; i++) for (let l = 0; l < 4; l++) { const x = this.get('x', i, l) - mx, y = this.get('y', i, l) - my; this.set('x', i, l, mx + x * C - y * S); this.set('y', i, l, my + x * S + y * C + .04); this.set('u', i, l, side - y * spin); this.set('w', i, l, x * spin); }
  }
  // A brain is a flat list, four numbers per nerve.
  think(lane, brain) { for (let i = 0; i < this.plan.nerves; i++) { this.set('nc', i, lane, brain[4 * i]); this.set('ns', i, lane, brain[4 * i + 1]); this.set('nb', i, lane, brain[4 * i + 2]); this.set('nr', i, lane, brain[4 * i + 3] * 2.5); } }
  set(k, i, lane, v) { F[this.o + off[k] + 4 * i + lane] = v; }
  get(k, i, lane) { return F[this.o + off[k] + 4 * i + lane]; }
  get time() { return F[this.o + 8]; } set time(t) { F[this.o + 8] = t; }
  set ramp(t) { F[this.o + 9] = t; } set beat(b) { F[this.o + 10] = b; }
  frame() { wasm.frame(this.at, STEPS); }
  drop() { free.push(this.at); this.at = -1; }
}
