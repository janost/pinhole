// The whole trick. The screen is a grid of grains, each one dark or light by the toss of a coin. Nothing ever decides a tone except the coin.
// Each frame, every grain is carried along by whatever surface it is lying on, and where two land in one place the nearer one stays. Places
// that nothing landed on get a new toss. A grain has at most one place to go, so no two places share a toss, and any single frame is
// independent coin tosses from corner to corner. The wood is only in how one frame differs from the next.
const OLD = `uniform sampler2D uGrain, uWas, uNow; uniform ivec2 uSize; const float NEAR = .08;
bool in_(ivec2 p) { return all(greaterThanEqual(p, ivec2(0))) && all(lessThan(p, uSize)); }
bool same(float a, float b) { return abs(a - b) < .06 * b + .1; }`;

/* uGrain: tone, and how far the grain really is from the middle of its place. uWas: how each place moves in this step, how far away it will be. uNow.w: how far away the surface is after the step. */
const CARRY = OLD + `flat out vec4 vG;
void main() {
  ivec2 c = ivec2(gl_VertexID % uSize.x, gl_VertexID / uSize.x); vec4 g = texelFetch(uGrain, c, 0), m = texelFetch(uWas, c, 0); vec2 q = vec2(c) + .5 + g.yz + m.xy; ivec2 t = ivec2(floor(q));
  gl_PointSize = 1.; vG = vec4(g.x, q - vec2(t) - .5, 1); bool ok = m.z > 0. && in_(t) && same(m.z, texelFetch(uNow, t, 0).w);
  gl_Position = ok ? vec4((vec2(t) + .5) / vec2(uSize) * 2. - 1., 1. - 2. * NEAR / max(m.z, NEAR), 1) : vec4(9, 9, 9, 1);
}`;
/* A new toss. It takes the small offset of its neighbours on the same surface, so that they all step together. */
const TOSS = OLD + `uniform uint uFrame, uSeed; out vec4 o;
uint pcg(uint v) { v = v * 747796405u + 2891336453u; uint w = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u; return (w >> 22u) ^ w; }
void main() {
  ivec2 x = ivec2(gl_FragCoord.xy); float w = texelFetch(uNow, x, 0).w; vec2 f = vec2(0);
  for (int k = 0; k < 7; k++) { ivec2 n = x + ivec2[7](ivec2(0), ivec2(2, 0), ivec2(-2, 0), ivec2(0, 2), ivec2(0, -2), ivec2(5, 1), ivec2(-5, 1))[k]; if (!in_(n)) continue; ivec2 c = n - ivec2(round(clamp(texelFetch(uWas, n, 0).xy, -99., 99.))); if (!in_(c)) continue; vec4 m = texelFetch(uWas, c, 0); if (!same(m.z, w)) continue; vec2 q = texelFetch(uGrain, c, 0).yz + m.xy + .5; f = q - floor(q) - .5; break; }
  o = vec4(float(pcg(pcg(pcg(uint(x.x) + uSeed) + uint(x.y)) + uFrame) >> 31u), f, 1);
}`;
const FULL = 'void main() { gl_Position = vec4(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1, 1, 1); }';
const SHOW = 'uniform sampler2D uGrain; uniform vec3 uDark, uLight; out vec4 o; void main() { o = vec4(mix(uDark, uLight, texelFetch(uGrain, ivec2(gl_FragCoord.xy), 0).x), 1); }';

export class Grain {
  constructor(G) { this.G = G; this.carry = G.program('carry', CARRY, 'flat in vec4 vG; out vec4 o; void main() { o = vG; }'); this.toss = G.program('toss', FULL, TOSS); this.show = G.program('show', FULL, SHOW); this.frame = 0; this.seed = crypto.getRandomValues(new Uint32Array(1))[0]; }
  size(w, h) { const G = this.G, gl = G.gl; if (this.w === w && this.h === h) return; [this.a, this.b, this.was, this.now].forEach(t => G.drop(t)); this.w = w; this.h = h; this.a = G.target(w, h); this.b = G.target(w, h); this.was = G.target(w, h); this.now = G.target(w, h); for (const t of [this.was, this.now]) { G.bind(t); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } this.fresh = true; }
  /** One step. `draw` fills in the movements for the step after this one. */
  step(draw) {
    const G = this.G, gl = G.gl; [this.was, this.now] = [this.now, this.was]; G.bind(this.now); draw();
    const set = { uGrain: this.a, uWas: this.was, uNow: this.now, uSize: [this.w, this.h], uFrame: this.frame = this.frame + 1 >>> 0, uSeed: this.seed };
    G.bind(this.b); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(false); G.use(this.toss, set); G.sweep(); gl.depthFunc(gl.LESS); gl.depthMask(true);
    if (!this.fresh) { G.use(this.carry, set); gl.bindVertexArray(G.none); gl.drawArrays(gl.POINTS, 0, this.w * this.h); } this.fresh = false;
    [this.a, this.b] = [this.b, this.a];
  }
  paint(dark, light) { const G = this.G; G.bind(null); G.gl.disable(G.gl.DEPTH_TEST); G.use(this.show, { uGrain: this.a, uDark: dark, uLight: light }); G.sweep(); }
}
