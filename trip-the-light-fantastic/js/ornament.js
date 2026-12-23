// The gilding. Half a bay of wall, 2 m wide and 12 m tall counted up the wall, over the cornice and along the cove, drawn as strokes with a height.
// The wall repeats it in the mirror. Every scroll is grown from its curvature, so the plaster can uncurl when the evening gets that far.
import { PI, TAU, sin, cos, hash, max, min, abs, FULL } from './gl.js';
export const WIDE = 2, TALL = 12, ARCH = { half: 1.5, spring: 4.6 };

export class Ornament {
  constructor(G) {
    this.G = G; this.verts = []; this.index = []; this.rows = 0; this.t = 0; this.wild = 0;
    this.grow(0, 0); this.mesh = G.mesh(this.pack(), [2, 2, 2], this.index, 'DYNAMIC_DRAW');
    this.height = G.target(512, 3072, 'RGBA16F', { mips: true, wrap: 'MIRRORED_REPEAT', wrapT: 'CLAMP_TO_EDGE' });
    this.gilt = G.target(512, 3072, 'RGBA8', { mips: true, wrap: 'MIRRORED_REPEAT', wrapT: 'CLAMP_TO_EDGE', sharp: 6 });
    this.strokes = G.program('strokes', `layout(location=0) in vec2 at; layout(location=1) in vec2 across; layout(location=2) in vec2 shape; out vec2 a; out vec2 s;
      void main() { a = across; s = shape; gl_Position = vec4(at / vec2(${WIDE}., ${TALL}.) * 2. - 1., 0, 1); }`,
      `in vec2 a; in vec2 s; out vec4 o; void main() { float d = dot(a, a); if (d > 1.) discard; float r = sqrt(1. - d); o = vec4(s.x * (r - s.y * exp(-d * 14.)) + .002, smoothstep(0., .25, r), 0, 1); }`);
    this.relief = G.program('relief', FULL, `uniform sampler2D uH; in vec2 uv; out vec4 o;
      void main() { vec2 e = 1. / vec2(512, 3072); float h = texture(uH, uv).r, k = 256. * .5;
        vec2 g = vec2(texture(uH, uv + vec2(e.x, 0)).r - texture(uH, uv - vec2(e.x, 0)).r, texture(uH, uv + vec2(0, e.y)).r - texture(uH, uv - vec2(0, e.y)).r) * k;
        float ao = clamp(1. - (textureLod(uH, uv, 3.).r - h) * 16. - (textureLod(uH, uv, 5.).r - h) * 10., 0., 1.); vec3 n = normalize(vec3(-g, 1)); o = vec4(n.xy * .5 + .5, texture(uH, uv).g, ao); }`);
  }

  // ---- strokes ----
  /** A line of points [x, y, half width]. `top` is how far it stands off the wall, `groove` how deep the cut down the middle is. */
  line(pts, top, groove = 0) {
    const n = pts.length, v = this.verts, first = v.length / 6;
    for (let i = 0; i < n; i++) {
      const a = pts[max(0, i - 1)], b = pts[min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, [x, y, w] = pts[i], nx = -dy / l * w, ny = dx / l * w, h = top * min(1, w * 24 + .25);
      v.push(x + nx, y + ny, 1, 0, h, groove, x - nx, y - ny, -1, 0, h, groove);
      if (this.first && i) { const k = first + i * 2; this.index.push(k - 2, k - 1, k, k, k - 1, k + 1); }
    }
  }
  dot(x, y, rx, ry = rx, top = rx, groove = 0) {
    const v = this.verts, k = v.length / 6; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) v.push(x + a * rx, y + b * ry, a, b, top, groove);
    if (this.first) this.index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }
  /** One lobe: a fat drop that bends. */
  lobe(x, y, dir, long, wide, bend, top = .05, groove = .35) {
    const pts = []; for (let i = 0; i <= 7; i++) { const s = i / 7; pts.push([x, y, wide * sin(PI * s ** .72) ** .8 + .001]); dir += bend / 7; x += cos(dir) * long / 7; y += sin(dir) * long / 7; } this.line(pts, top, groove);
  }
  /** An acanthus leaf: lobes fanned along a bent rib, big ones first. */
  leaf(x, y, dir, long, bend, lobes = 4) {
    const w = this.wag(x * 7 + y * 3) * .5; dir += w; bend += w * 2; let a = dir, px = x, py = y;
    for (let i = 0; i < lobes; i++) { const s = 1 - i / lobes * .62, l = long * .56 * s; for (const side of [1, -1]) this.lobe(px, py, a + side * .75, l, l * .2, -side * .9, .04 * s + .015); px += cos(a) * long * .7 / lobes; py += sin(a) * long * .7 / lobes; a += bend / lobes; }
    this.lobe(x, y, dir, long, long * .13, bend, .055);
  }
  rose(x, y, r) { const a0 = this.wag(x + y) * 2; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + a0; this.dot(x + cos(a) * r * .55, y + sin(a) * r * .55, r * .42, r * .42, r * .55, .25); } this.dot(x, y, r * .34, r * .34, r * .9); }
  /** A scroll. `bend` is how far it turns on the way and `curl` how far it winds up at the end. Leaves grow on its left (side 1) or its right (-1). */
  scroll(x, y, dir, long, bend, curl, wide, leaves = 0, side = 1) {
    const n = 34, pts = [], seed = x * 5.3 + y * 2.1, w = this.wag(seed); curl *= 1 + w * .7; bend *= 1 + this.wag(seed + 2) * .9; dir += w * .35; long *= 1 + this.wag(seed + 4) * .25; const every = leaves && floor0((n - 14) / leaves);
    for (let i = 0; i <= n; i++) {
      const s = i / n; pts.push([x, y, wide * (.28 + .72 * sin(PI * min(1, s * .85 + .1)) ** .7)]);
      if (leaves && i > 2 && i <= 3 + every * (leaves - 1) && (i - 3) % every === 0) this.leaf(x, y, dir + side * 1.05, long * .17 * (1 - s * .4) + .06, side * -.9, 3);
      const step = long / n * (1 - .62 * s ** 3); dir += (bend + curl * 5 * s ** 4) / n; x += cos(dir) * step; y += sin(dir) * step;
    }
    this.line(pts, .06, .42); this.dot(x, y, wide * 1.15, wide * 1.15, .07); return [x, y, dir];
  }
  wag(seed) { return this.wild * sin(this.t * (.55 + .5 * hash(floor0(seed * 31))) + seed * 9); }

  // ---- the design ----
  grow(t, wild) {
    this.t = t; this.wild = wild; this.first = !this.verts.length; this.verts.length = 0; const { half: A, spring: S } = ARCH, along = (o, n) => { const p = [[A + o, 0]]; for (let i = 0; i <= 8; i++) p.push([A + o, S * i / 8]); for (let i = 1; i <= n; i++) { const a = PI / 2 * i / n; p.push([cos(a) * (A + o), S + sin(a) * (A + o)]); } return p; };
    // the frame of the arch: two rolls with a string of pearls between them
    for (const [o, w, h] of [[.045, .045, .05], [.2, .032, .04], [.262, .014, .02]]) this.line(along(o, 26).map(p => [...p, w]), h);
    for (let y = .05; y < S; y += .085) this.dot(A + .128, y, .03, .036, .035); for (let a = .02; a < PI / 2; a += .052) this.dot(cos(a) * (A + .128), S + sin(a) * (A + .128), .032, .032, .035);
    // the shell over the arch, and the plume over the shell
    const sy = S + A + .3; for (let i = 0; i <= 8; i++) { const a = PI / 2 - i / 8 * 1.92, l = .56 - .2 * (i / 8) ** 2, w = this.wag(i) * .3; const p = []; for (let k = 0; k <= 9; k++) { const s = k / 9; p.push([cos(a - w * s) * (.05 + l * s), sy + sin(a - w * s) * (.05 + l * s), (.012 + .062 * s) * (k === 9 ? .6 : 1)]); } this.line(p, .075, .12); this.dot(cos(a - w) * (.05 + l), sy + sin(a - w) * (.05 + l), .05, .05, .06); }
    this.dot(0, sy - .02, .1, .08, .1); this.leaf(0, sy + .56, PI / 2, .72, 0, 5); this.leaf(.2, sy + .5, 1.05, .5, -.8, 4);
    // the shoulders: one scroll runs down the arch, one climbs out of it to meet its reflection over the pilaster, one leaves the shell sideways
    this.scroll(.36, sy - .02, -.2, 1.75, -.95, 5.2, .06, 5, 1); this.scroll(1.8, S + .42, 1.82, 1.9, .42, 5, .055, 5, -1); this.scroll(.52, sy + .22, .95, 1.25, -1.1, -5, .05, 4, 1); this.scroll(1.02, sy + .42, .5, .62, -.5, 5.4, .032, 2, -1);
    this.scroll(1.62, S + 1.35, 2.9, .55, -.7, -5, .03, 2, -1); this.leaf(1.3, S + 1.62, 1.3, .3, -.6, 3); this.rose(1.62, S + 1.35, .085); this.rose(.5, sy + .1, .09); this.rose(1.02, sy + .42, .06);
    this.leaf(2, 7.0, PI / 2, .56, 0, 5); this.leaf(1.94, 6.98, 2.1, .4, .7, 4); this.scroll(1.98, 6.98, 2.9, .62, -.7, -5, .034, 3, -1); this.rose(2, 6.97, .085);
    for (let i = 0; i < 4; i++) { const x = .02 + i * .5, up = i % 2 ? -1 : 1; this.scroll(x, 7.97 - up * .05, up * .75, .56, -up * 1.5, -up * 5.5, .017, 2, up); this.rose(x + .02, 7.97 - up * .05, .035); }
    // the drop down the pilaster: husks, roses and a ribbon that crosses itself
    for (let y = 6.2, i = 0; y > .7; y -= .2, i++) { const k = i % 9; if (k === 0) { this.rose(2, y, .12); this.leaf(1.92, y, PI + .35, .3, .9, 3); } else { const s = .19 - k * .009; this.lobe(2, y + .12, -PI / 2, s, s * .24, 0, .045); this.lobe(1.99, y + .12, -PI / 2 - .5, s * .95, s * .22, .8, .04); } }
    this.line(Array.from({ length: 70 }, (_, i) => { const y = .75 + i / 69 * 5.5; return [1.9 + .052 * sin(y * 5.2 + this.wag(3) * 2), y, .011]; }), .018);
    for (const x of [1.76]) this.line([[x, .55], [x, 3], [x, 6.4]].map(p => [...p, .016]), .026);
    this.line([[1.76, .55], [2, .55]].map(p => [...p, .016]), .026); this.line([[1.76, 6.4], [2, 6.4]].map(p => [...p, .016]), .026);
    // cornice, by length over its profile: pearls, eggs and leaves
    for (const [y, w, h] of [[7.72, .03, .035], [8.13, .02, .03], [8.86, .035, .04]]) this.line([[0, y], [1, y], [2, y]].map(p => [...p, w]), h); for (let x = .04; x < 2; x += .08) this.dot(x, 7.8, .03, .03, .035);
    this.lobe(0, 8.39, -PI / 2, .19, .022, 0, .04); this.lobe(0, 8.58, PI / 2, .18, .04, 0, .035, .5); for (let x = .125; x < 2; x += .25) { this.dot(x, 8.3, .06, .085, .06); this.lobe(x + .125, 8.39, -PI / 2, .19, .022, 0, .04); this.lobe(x, 8.58, PI / 2, .24, .075, 0, .05, .5); this.lobe(x + .125, 8.58, PI / 2, .18, .04, 0, .035, .5); }
    // the cove: trellis with a rose on every crossing, ribs, and a frame for the round window
    const wy = 10.05, inside = (x, y) => (x / .98) ** 2 + ((y - wy) / .74) ** 2 < 1; for (let i = -6; i < 9; i++) for (const d of [1, -1]) { let run = []; const end = () => { if (run.length > 1) this.line(run, .016); run = []; }; for (let k = 0; k <= 20; k++) { const y = 9.02 + k / 20 * 2.32, x = i * .25 + (d > 0 ? k / 20 : 1 - k / 20) * 2.32; if (x >= 0 && x < 1.84 && !inside(x, y)) run.push([x, y, .011]); else end(); } end(); }
    for (let i = 0; i < 8; i++) for (let k = 0; k < 10; k++) { const x = i * .25 + (k % 2) * .125 + .03, y = 9.03 + k * .25; if (x < 1.8 && y < 11.3 && !inside(x, y)) this.rose(x, y, .042); }
    this.line([[1.86, 8.95], [1.86, 11.4]].map(p => [...p, .022]), .035); for (let y = 9; y < 11.3; y += .21) this.lobe(2, y, PI / 2, .22, .06, 0, .05); for (const [r, w, h] of [[.8, .05, .06], [.93, .022, .03]]) this.line(Array.from({ length: 33 }, (_, i) => { const a = -PI / 2 + PI * i / 32; return [cos(a) * r, wy + sin(a) * (r - .22), w]; }), h);
    this.leaf(0, wy + .66, PI / 2, .5, 0, 4); this.leaf(0, wy - .66, -PI / 2, .4, 0, 3); this.scroll(.12, wy + .72, .3, .8, -.8, 4, .035, 2, 1); this.scroll(.12, wy - .72, -.3, .8, .8, -4, .035, 2, -1); this.line([[0, 11.44], [2, 11.44]].map(p => [...p, .05]), .05);
  }
  pack() { return new Float32Array(this.verts); }
  /** Draws the relief again, `wild` being how much it squirms. */
  bake(t, wild) {
    const { G } = this, gl = G.gl; if (this.baked) { this.grow(t, wild); gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pack()); } this.baked = true;
    G.onto(this.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); G.use(this.strokes); G.draw(this.mesh); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
    G.mips(this.height); G.pass(this.relief, this.gilt, { uH: this.height }); G.mips(this.gilt);
  }
}
const floor0 = x => Math.floor(abs(x));
