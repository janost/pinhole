// Draws the wood, but not what it looks like. What comes out for each place on the screen is how far the surface there is about to move,
// how far away it will be then, and how far away it is now. There is no light in here at all.
import { TAU, PI, sin, cos, abs, hypot, clamp } from './math.js';
import { KINDS, TREES, LAND, WATER, SPAN, wrap, plant } from './wood.js';
import { BUILDS, BONES, quadruped, owl } from './beasts.js';

/* Everything is placed twice: where it is, and where it will be. When neither the eye nor the thing moves, both sums are the same to the last bit, and the difference is exactly nothing. */
const HEAD = `uniform mat4 uVP0, uVP1; uniform vec3 uEye; uniform vec4 uGust0, uGust1; out vec4 vA, vB; void put(vec3 a, vec3 b) { vA = uVP0 * vec4(a, 1); vB = uVP1 * vec4(b, 1); gl_Position = vA; }\n` + LAND;
const MOVE = `in vec4 vA, vB; uniform vec2 uRes; out vec4 o; void main() { vec2 d = vec2(0); float w = -1.; if (vB.w > .05) { d = (vB.xy / vB.w - vA.xy / vA.w) * .5 * uRes; if (max(abs(d.x), abs(d.y)) < .0012) d = vec2(0); w = vB.w; } o = vec4(d, w, vA.w); }`;
const ROOTED = HEAD + `layout(location = 0) in vec4 aP; layout(location = 1) in vec4 aAt; uniform float uGive;
void main() { float c = cos(aAt.z), s = sin(aAt.z); vec3 p = aP.xyz * aAt.w; p = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z); vec2 at = aAt.xy + L * round((uEye.xz - aAt.xy) / L); p += vec3(at.x, land(at), at.y);
  float give = uGive * (.012 * aP.y * aP.y * .3 + aP.w * .55); put(p + vec3(uGust0.x, -.2, uGust0.y) * give * gust(p.xz, uGust0), p + vec3(uGust1.x, -.2, uGust1.y) * give * gust(p.xz, uGust1)); }`;
const GROUND = HEAD + `layout(location = 0) in vec4 aP; void main() { vec2 q = uEye.xz + aP.xy; vec3 p = vec3(q.x, land(q), q.y); put(p + vec3(uGust0.x, 0, uGust0.y) * .16 * gust(q, uGust0), p + vec3(uGust1.x, 0, uGust1.y) * .16 * gust(q, uGust1)); }`;
/* The stream is quickest in the middle, and boils a little. */
const STREAM = HEAD + `layout(location = 0) in vec4 aP; uniform float uTime, uDt; void main() { float x = uEye.x + aP.x, m = slope(x); vec2 t = normalize(vec2(1, m)), n = vec2(-t.y, t.x), c = vec2(x, streamAt(x)); c.y += L * round((uEye.z - c.y) / L); vec2 q = c + n * aP.y * 3.; float s = x * 1.7, r = 1. - aP.y * aP.y;
  vec2 v = t * (.2 + 1.25 * r) + n * .3 * sin(s * 1.3 + uTime * .9 + aP.y * 5.) * r + t * .4 * sin(s * .9 - uTime * 1.4 + aP.y * 3.) * r; float y = ${WATER} + .012 * sin(s * 3. - uTime * 3.); put(vec3(q.x, y, q.y), vec3(q.x + v.x * uDt, ${WATER} + .012 * sin(s * 3. - (uTime + uDt) * 3.), q.y + v.y * uDt)); }`;
const BEAST = HEAD + `layout(location = 0) in vec4 aP; uniform vec4 uNow[${BONES * 3}], uThen[${BONES * 3}]; void main() { vec4 p = vec4(aP.xyz, 1); int b = int(aP.w) * 3; put(vec3(dot(uNow[b], p), dot(uNow[b + 1], p), dot(uNow[b + 2], p)), vec3(dot(uThen[b], p), dot(uThen[b + 1], p), dot(uThen[b + 2], p))); }`;
/* Moths, leaves and snow: small flat things that face you. Two places, each with a size, and how far the wings are folded. */
const BIT = HEAD + `layout(location = 0) in vec4 aP; layout(location = 1) in vec4 aA; layout(location = 2) in vec4 aB; uniform vec3 uR, uU; void main() { float fa = fract(aA.w), fb = fract(aB.w), sa = floor(aA.w) * .002, sb = floor(aB.w) * .002; put(aA.xyz + (uR * aP.x * (1. - fa) + uU * (aP.y + abs(aP.x) * fa * .8)) * sa, aB.xyz + (uR * aP.x * (1. - fb) + uU * (aP.y + abs(aP.x) * fb * .8)) * sb); }`;
const SKY = HEAD + `layout(location = 0) in vec4 aP; uniform vec3 uEye1; void main() { put(uEye + aP.xyz, uEye1 + aP.xyz); }`;
/* The title. Inside the letters the grain runs; outside it doesn't. */
const TITLE = `uniform sampler2D uMask; uniform vec2 uRes; uniform vec4 uRun; out vec4 o; void main() { vec2 p = gl_FragCoord.xy / uRes; vec4 m = texture(uMask, vec2(p.x, 1. - p.y)); vec2 d = m.g > .5 ? uRun.zw : uRun.xy; o = m.r > .5 && d != vec2(0) ? vec4(d, 60, 60) : vec4(0, 0, 5, 5); }`;

export class Scene {
  constructor(G) {
    this.G = G; const gl = G.gl; this.p = Object.fromEntries(Object.entries({ rooted: ROOTED, ground: GROUND, stream: STREAM, beast: BEAST, bit: BIT, sky: SKY }).map(([k, v]) => [k, G.program(k, v, MOVE)])); this.p.title = G.program('title', 'void main() { gl_Position = vec4(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1, 0, 1); }', TITLE);
    this.all = plant(); this.kinds = KINDS.map(m => { const b = G.buffer(new Float32Array(this.all.length * 4), gl.DYNAMIC_DRAW); return { b, mesh: G.mesh(m, b), data: new Float32Array(this.all.length * 4), n: 0 }; });
    const disc = { v: [], i: [] }, A = 112, R = 46; for (let j = 0; j <= R; j++) for (let s = 0; s <= A; s++) { const r = j ? .35 * (1.107 ** j) : 0, t = s / A * TAU; disc.v.push(r * cos(t), r * sin(t), 0, 0); } for (let j = 0; j < R; j++) for (let s = 0; s < A; s++) { const p = j * (A + 1) + s, q = p + A + 1; disc.i.push(p, q, p + 1, q, q + 1, p + 1); } this.disc = G.mesh(disc);
    const strip = { v: [], i: [] }, N = 220; for (let j = 0; j <= N; j++) for (let s = 0; s <= 8; s++) strip.v.push((j / N * 2 - 1) * 48, s / 4 - 1, 0, 0); for (let j = 0; j < N; j++) for (let s = 0; s < 8; s++) { const p = j * 9 + s, q = p + 9; strip.i.push(p, q, p + 1, q, q + 1, p + 1); } this.strip = G.mesh(strip);
    const dome = { v: [], i: [] }; for (let j = 0; j <= 10; j++) for (let s = 0; s <= 20; s++) { const u = j / 10 * PI, w = s / 20 * TAU; dome.v.push(150 * sin(u) * cos(w), 150 * cos(u), 150 * sin(u) * sin(w), 0); } for (let j = 0; j < 10; j++) for (let s = 0; s < 20; s++) { const p = j * 21 + s, q = p + 21; dome.i.push(p, q, p + 1, q, q + 1, p + 1); } this.dome = G.mesh(dome);
    this.MOST = 600; this.bitA = new Float32Array(this.MOST * 4); this.bitB = new Float32Array(this.MOST * 4); this.ba = G.buffer(this.bitA, gl.DYNAMIC_DRAW); this.bb = G.buffer(this.bitB, gl.DYNAMIC_DRAW); const wing = { v: [0, .35, 0, 0, .55, 1, 0, 0, 1.15, .75, 0, 0, .95, .1, 0, 0, .55, -.75, 0, 0, 0, -.45, 0, 0, -.55, -.75, 0, 0, -.95, .1, 0, 0, -1.15, .75, 0, 0, -.55, 1, 0, 0], i: [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7, 0, 7, 8, 0, 8, 9] }; this.wing = G.mesh(wing, this.ba, this.bb);
    this.beasts = {}; this.mask = null;
  }
  model(build) { return this.beasts[build] ||= this.G.mesh(build === 'owl' ? owl() : quadruped(BUILDS[build])); }
  /** cam0 and cam1 are the eye now and after the next step: { eye, yaw, pitch, vp }. */
  draw(res, cam0, cam1, { beasts = [], bits = 0, gust0 = [1, 0, 0, 0], gust1 = gust0, time = 0, dt = 0 }) {
    const G = this.G, gl = G.gl, P = this.p, eye = cam0.eye, set = { uVP0: cam0.vp, uVP1: cam1.vp, uEye: eye, uEye1: cam1.eye, uRes: res, uGust0: gust0, uGust1: gust1, uTime: time, uDt: dt };
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT);
    const fx = cos(cam0.yaw), fz = sin(cam0.yaw); for (const k of this.kinds) k.n = 0;
    for (const t of this.all) { const x = wrap(t.x - eye[0]), z = wrap(t.z - eye[2]), ahead = x * fx + z * fz, side = abs(-x * fz + z * fx), room = t.kind < TREES ? 4.5 : 2.5, far = t.kind < TREES ? 36 : t.kind === 7 ? 15 : 24; if (ahead < -room || ahead > far || side > room + ahead * cam0.wide) continue; const k = this.kinds[t.kind]; k.data.set([t.x, t.z, t.turn, t.size], k.n++ * 4); }
    G.use(P.rooted, set, { uGive: 1 }); for (const k of this.kinds) if (k.n) { gl.bindBuffer(gl.ARRAY_BUFFER, k.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, k.data, 0, k.n * 4); G.draw(k.mesh, k.n); }
    if (beasts.length) { for (const b of beasts) { G.use(P.beast, set, { uNow: b.now, uThen: b.then }); G.draw(this.model(b.build)); } }
    if (bits) { gl.bindBuffer(gl.ARRAY_BUFFER, this.ba); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.bitA, 0, bits * 4); gl.bindBuffer(gl.ARRAY_BUFFER, this.bb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.bitB, 0, bits * 4); const s = sin(cam0.yaw), c = cos(cam0.yaw); G.use(P.bit, set, { uR: [-s, 0, c], uU: [0, 1, 0] }); G.draw(this.wing, bits); }
    G.use(P.ground, set); G.draw(this.disc); G.use(P.stream, set); G.draw(this.strip); G.use(P.sky, set); G.draw(this.dome);
  }
  /** run: which way the grain goes inside the two halves of the title. */
  title(res, run) { const G = this.G; G.gl.disable(G.gl.DEPTH_TEST); G.use(this.p.title, { uMask: this.mask, uRes: res, uRun: run }); G.sweep(); }
  setMask(canvas) { const gl = this.G.gl; if (this.mask) gl.deleteTexture(this.mask); this.mask = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.mask); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); }
}
