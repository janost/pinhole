// Everything that is drawn, straight down from above. The sun's shadows are a second picture of the same things, pushed over on to the ground;
// each spot in it keeps how high up the thing was that shades it, so that a sheep can stand in another one's shadow.
import { WORLD } from './field.js';
import { SLOPE, PAINT, FIELDS, GLSL_NOISE, wallMap, turf, furniture } from './land.js';

const { sin, cos, max, min, floor, PI, hypot, ceil } = Math;
const TALL = 16; // the highest shadow that is told apart

const LOOK = `
uniform vec4 view; uniform vec2 scale; uniform vec3 sun, sunlight, skylight; uniform vec2 size; uniform float now, px, night; uniform sampler2D shadows, air;
float hash1(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
vec2 screen(vec2 w){ vec2 d = w - view.xy; return vec2(d.x * view.z + d.y * view.w, -d.x * view.w + d.y * view.z) * scale; }
float cloud(vec2 w){ vec2 q = w * .0021 + vec2(now * .0035, now * .0012); return smoothstep(.48, .70, texture(air, q).r); }
float lit(vec3 w, float eps){ // 1 in the sun, 0 in a shadow
  vec2 g = w.xy - sun.xy / sun.z * w.z; float s = 0., a = hash1(gl_FragCoord.xy) * 6.28, r = max(.07, .8 * px) ; vec2 e = vec2(cos(a), sin(a)) * r;
  for (int i = 0; i < 3; i++) { float h = texture(shadows, screen(g + e) * .5 + .5).r * ${TALL}.; s += 1. - smoothstep(w.z + eps, w.z + eps + .12, h); e = vec2(-.5 * e.x - .866 * e.y, .866 * e.x - .5 * e.y); }
  return s / 3.;
}
vec3 finish(vec3 c){ // a print on rough paper
  vec2 u = gl_FragCoord.xy / size - .5; c *= 1. - dot(u, u) * .42; c = c / (1. + max(max(c.r, max(c.g, c.b)) - .82, 0.) * .55);
  float g = texture(air, gl_FragCoord.xy / 190.).g; c *= .955 + .09 * g; float l = dot(c, vec3(.3, .55, .15)); c = mix(vec3(l) * vec3(.74, .93, 1.30), c, 1. - night * .72); return pow(clamp(c, 0., 1.), vec3(1. / 1.55)) + (hash1(gl_FragCoord.xy + fract(now)) - .5) / 255.;
}`;

const GROUND_V = `#version 300 es
in vec2 at; out vec2 p; uniform vec4 view; uniform vec2 scale; void main(){ vec2 d = at / scale; p = view.xy + vec2(d.x * view.z - d.y * view.w, d.x * view.w + d.y * view.z); gl_Position = vec4(at, .999, 1); }`;
const GROUND_F = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 p; out vec4 o; uniform sampler2D paint, slope, turf, trod; ${LOOK}
void main(){
  vec2 uv = p / vec2(${WORLD}.) + .5; vec3 c = texture(paint, uv).rgb; c *= c; vec3 s = texture(slope, uv).xyz;
  float close = smoothstep(.36, .09, px); if (close > 0.) { vec3 t = texture(turf, p / 31.).rgb, u = texture(turf, p.yx / 73. + .37).rgb; c *= mix(vec3(1), min(t, vec3(.7)) * min(u, vec3(.7)) * 4., close * .8); c = mix(c, vec3(1, t.g, t.b * .9) * .86, smoothstep(.76, .9, t.r) * smoothstep(.13, .05, px)); }
  float t = texture(trod, uv).r; t = smoothstep(.05, .75, t); c = mix(c, vec3(.50, .49, .23) * (.7 + .8 * dot(c, vec3(1.2))), t * .66);   // grass that has been lain or danced on
  vec3 n = normalize(vec3(-s.xy * .8 + (texture(turf, p / 31.).r - .5) * .35 * close, 1)); float d = max(0., dot(n, sun)) / (sun.z * .72 + .22), sh = lit(vec3(p, 0), .05), k = cloud(p);
  c *= 1. - .34 * night; c *= skylight * (.86 + .14 * n.z) + sunlight * d * sh * (1. - .62 * k);
  o = vec4(finish(c), 1);
}`;

// ---- sheep: position and hop, facing; steps, gait, nod, look; black or white, marks, asleep
const SHEEP_V = `#version 300 es
precision highp float; precision highp sampler2D; layout(location=0) in vec3 at; layout(location=1) in vec3 normal; layout(location=2) in vec2 part; layout(location=3) in vec4 a; layout(location=4) in vec4 b; layout(location=5) in vec4 c;
uniform vec4 view; uniform vec2 scale; uniform vec3 sun; uniform float shade, far; out vec3 w, n; out vec2 k; flat out vec4 who; out vec3 q;
vec2 r(vec2 v, float t){ float C = cos(t), S = sin(t); return vec2(v.x * C - v.y * S, v.x * S + v.y * C); }
void main(){
  vec3 p = at, m = normal; float t = b.x * 6.2832, g = b.y, id = part.x; q = at;
  if (id > 1.5) { float f = t + (id == 2. || id == 5. ? 0. : 3.1416) + (id > 3.5 ? .5 : 0.), h = .56 - p.z; p.x += sin(f) * g * .62 * h; p.z += max(0., cos(f)) * g * .3 * h; }
  else if (id > .5) { vec3 o = vec3(.58, 0, .84); p -= o; float d = b.z * 1.02 + .08 * sin(t * 2.) * g; p.xz = r(p.xz, -d); m.xz = r(m.xz, -d); p.xy = r(p.xy, b.w); m.xy = r(m.xy, b.w); p += o; p.x += b.z * .06; p.z += .05 * g * sin(t * 2.); }
  else { p.z += .05 * g * sin(t * 2. + 1.); p.y += .05 * g * sin(t) * (p.x + .2); }
  float s = c.w * far; p *= s; p.xy = r(p.xy, a.w); m.xy = r(m.xy, a.w); w = vec3(a.xy, a.z) + p; n = m; k = part; who = vec4(mod(c.x, 2.), c.yzw);
  vec2 e = w.xy; float up = w.z; if (shade > .5) { e -= sun.xy / sun.z * w.z; up = 0.; } else e += (w.xy - view.xy) * a.z * .012;
  vec2 d = e - view.xy; gl_Position = vec4(vec2(d.x * view.z + d.y * view.w, -d.x * view.w + d.y * view.z) * scale, .9 - up / 40., 1);
}`;
const SHEEP_F = `#version 300 es
precision highp float; precision highp sampler2D; in vec3 w, n, q; in vec2 k; flat in vec4 who; out vec4 o; ${LOOK}
void main(){
  vec3 m = normalize(n), c; float wool = step(k.x, .5), close = smoothstep(.16, .04, px);
  if (wool > .5) {
    c = who.x > .5 ? vec3(.055, .045, .045) : vec3(.99, .95, .84) * (.95 + .1 * who.y); // one of them is black
    if (close > 0.) { vec2 u = q.xy * .42 + who.y * 7. + q.z * .2; float f = texture(turf_, u).g, f2 = texture(turf_, u + vec2(.012, .009)).g; m = normalize(m + close * vec3(f2 - f, f - f2, 0) * 3.2); c *= 1. + close * (f - .55) * 1.5; }
    float mark = smoothstep(.34, .10, length((q.xy - vec2(-.44, .05)) * vec2(1, 1.3))) * step(.2, m.z) * step(who.x, .5); vec3 dye = who.z < .5 ? vec3(.80, .20, .16) : vec3(.20, .34, .72); c = mix(c, dye, mark * step(.86, who.y) * .7);
  } else c = who.x > .5 ? vec3(.05) : vec3(.045, .036, .038);
  float d = max(0., dot(m, sun) * .78 + .22), sh = lit(w, .16), ao = mix(.62, 1., smoothstep(.1, 1.05, q.z));
  float lift = mix(1.06, 1.75, smoothstep(.04, .16, px)) + .45 * night; c *= skylight * (.45 + .55 * m.z) * ao * 1.1 + sunlight * pow(d, mix(1.35, 1., smoothstep(.04, .16, px))) * lift * mix(.06, 1., sh) * (1. - .6 * cloud(w.xy)); c += (1. - wool) * sunlight * .05 * pow(max(0., m.z), 6.);
  o = vec4(finish(c), 1);
}`.replaceAll('turf_', 'fur').replace('out vec4 o;', 'out vec4 o; uniform sampler2D fur;');

// ---- everything else that stands on the ground
const THING_V = `#version 300 es
precision highp float; precision highp sampler2D; layout(location=0) in vec3 at; layout(location=1) in vec3 normal; layout(location=2) in vec2 part; layout(location=3) in vec4 a; layout(location=4) in vec4 b; layout(location=5) in vec4 c; layout(location=6) in vec4 col;
uniform vec4 view; uniform vec2 scale; uniform vec3 sun; uniform float shade, now; out vec3 w, n, q; flat out vec4 tint;
void main(){
  vec4 p = vec4(at, 1); if (col.a == 1.) p.xyz *= 1. + part.y * .22; w = vec3(dot(a, p), dot(b, p), dot(c, p)); if (col.a == 1.) w.xy += .08 * w.z * vec2(sin(now * 1.3 + w.x * .3), cos(now * 1.1 + w.y * .27)) * .5; w.z = max(w.z, 0.);
  vec3 x = vec3(a.x, b.x, c.x), y = vec3(a.y, b.y, c.y), z = vec3(a.z, b.z, c.z); n = x / dot(x, x) * normal.x + y / dot(y, y) * normal.y + z / dot(z, z) * normal.z; q = at * vec3(length(x), length(y), length(z)); tint = col;
  vec2 e = w.xy; float up = w.z; if (shade > .5) { e -= sun.xy / sun.z * w.z; up = 0.; } vec2 d = e - view.xy; gl_Position = vec4(vec2(d.x * view.z + d.y * view.w, -d.x * view.w + d.y * view.z) * scale, .9 - up / 40., 1);
}`;
const THING_F = `#version 300 es
precision highp float; precision highp sampler2D; in vec3 w, n, q; flat in vec4 tint; out vec4 o; uniform sampler2D fur; ${LOOK}
void main(){
  vec3 m = normalize(n), c = tint.rgb; float f = texture(fur, w.xy * .11 + w.z * .07).g;
  if (tint.a == 1.) { float f3 = texture(fur, w.yx * .31 + w.z * .13).g; m = normalize(m + (f - .5) * vec3(1.9, -1.6, .4) + (f3 - .5) * vec3(-1.2, 1.5, .2)); c *= .55 + .55 * f + .35 * f3; } else if (tint.a == 2.) c *= .75 + .5 * f; else if (tint.a == 3.) c *= .8 + .4 * texture(fur, w.xy * .3).g;
  float d = max(0., dot(m, sun) * .8 + .2), sh = lit(w, tint.a == 1. ? .7 : .22); c *= skylight * (.55 + .45 * m.z) + sunlight * d * 1.35 * mix(.05, 1., sh) * (1. - .6 * cloud(w.xy)); o = vec4(finish(c), 1);
}`;
const SHADE_F = `#version 300 es
precision mediump float; in vec3 w; out vec4 o; void main(){ o = vec4(w.z / ${TALL}.); }`;
const TREAD_V = `#version 300 es
layout(location=3) in vec4 a; layout(location=5) in vec4 c; uniform vec2 dot_; out float k; void main(){ gl_Position = vec4(a.xy / vec2(${WORLD}.) * 2., 0, 1); gl_PointSize = dot_.x; k = a.z > .1 ? 0. : dot_.y * (c.x > 1.5 ? 1. : .0); }`;
const TREAD_F = `#version 300 es
precision mediump float; in float k; out vec4 o; void main(){ vec2 d = gl_PointCoord - .5; o = vec4(k * step(dot(d, d), .25)); }`;
const FULL_V = `#version 300 es
in vec2 at; out vec2 p; uniform vec4 part; void main(){ p = (part.xy + (at * .5 + .5) * part.zw) * vec2(${WORLD}.) - vec2(${WORLD}.) * .5; gl_Position = vec4(at, 0, 1); }`;
const FADE_F = `#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(1. / 255.); }`;
const AIR_F = `#version 300 es
precision highp float; precision highp sampler2D; out vec4 o; uniform float now; float h(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n(vec2 p, float m){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(mod(i, m)), h(mod(i + vec2(1, 0), m)), f.x), mix(h(mod(i + vec2(0, 1), m)), h(mod(i + vec2(1, 1), m)), f.x), f.y); }
void main(){ vec2 u = gl_FragCoord.xy / 256.; float a = 0., s = .5; for (float m = 4.; m < 65.; m *= 2.) { a += s * n(u * m, m); s *= .5; } float g = .5 * n(u * 128., 128.) + .3 * n(u * 64. + 5., 64.) + .2 * h(gl_FragCoord.xy); o = vec4(a / .97, g, 0, 1); }`;

// ---- meshes: position, normal, which part, bump. A ball is a grid wrapped round, pulled into shape by a function.
function ball(out, rows, cols, id, shape) {
  const at = (i, j) => { const t = i / rows * PI, f = j / cols * PI * 2, x = cos(t), y = sin(t) * cos(f), z = sin(t) * sin(f); return shape(x, y, z); };
  const nrm = (i, j) => { const e = .02, t = min(PI - .03, max(.03, i / rows * PI)), f = j / cols * PI * 2, P = (t, f) => shape(cos(t), sin(t) * cos(f), sin(t) * sin(f)), a = P(t, f), b = P(t + e, f), c = P(t, f + e), u = b.map((v, k) => v - a[k]), v = c.map((q, k) => q - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...n) || 1; return n.map(q => q / l); };
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) { out.push(...at(a, b), ...nrm(a, b), id, 0); }
}
function sheepMesh(level) {
  const o = [], [r, c, hr, hc] = [[12, 14, 7, 8], [6, 9, 4, 6], [4, 6, 3, 4]][level];
  ball(o, r, c, 0, (x, y, z) => { const w = level ? 0 : .025 * (sin(x * 9 + y * 5) + sin(y * 11 - z * 6 + x * 3) + sin(z * 10 + x * 7)); return [x * (.75 + w) - .10, y * (.50 + w - .05 * x) * (1 + .06 * (1 - x * x)), z * (.43 + w) + .74]; });
  const big = level === 2 ? 1.18 : 1; ball(o, hr, hc, 1, (x, y, z) => [.80 + x * .33 * big, y * (.175 - .045 * x) * big, .84 - x * .13 + z * .17]);
  if (level < 2) for (const s of [1, -1]) ball(o, 3, 4, 1, (x, y, z) => [.66 + y * .06 - x * .02, s * (.24 + x * .14), .92 + z * .035 - x * .03]);
  if (!level) ball(o, 4, 6, 0, (x, y, z) => [.62 + x * .16, y * .15, 1.0 + z * .10]);
  for (const [k, x, y] of [[2, .40, .22], [3, .40, -.22], [4, -.52, .22], [5, -.52, -.22]]) if (level < 2) ball(o, level ? 2 : 4, level ? 3 : 5, k, (a, b, c) => [x + b * .062, y + c * .062, .32 - a * .34]); else { const p = (dx, dz) => [x + dx, y, dz]; const [A, B, C, D] = [p(-.07, .6), p(.07, .6), p(.07, 0), p(-.07, 0)]; for (const v of [A, B, C, A, C, D]) o.push(...v, 0, 1, 0, k, 0); }
  if (level < 2) return new Float32Array(o); const seen = []; for (let i = 0; i < o.length; i += 24) if (o[i + 5] > -.35 || o[i + 13] > -.35 || o[i + 21] > -.35) seen.push(...o.slice(i, i + 24)); return new Float32Array(seen); // from far away nobody sees the belly
}
function ballMesh(r, c) { const o = []; ball(o, r, c, 0, (x, y, z) => [y, z, x]); for (let i = 0; i < o.length; i += 8) o[i + 7] = .55 * sin(o[i] * 5.1 + o[i + 1] * 3.7) * sin(o[i + 1] * 6.1 + o[i + 2] * 4.3) + .3 * sin(o[i + 2] * 7.7 - o[i] * 6.3); return new Float32Array(o); }
function boxMesh() { const o = []; for (const [n, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const p = [0, 1, 2].map(k => n[k] + u[k] * a + v[k] * b); o.push(p[0], p[1], p[2] * .5 + .5, ...n, 0, 0); } return new Float32Array(o); }

export class Picture {
  constructor(canvas, n, small) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!gl) throw new Error('no WebGL 2');
    this.canvas = canvas; this.n = n; this.small = small; this.float = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear'); this.lazy = gl.getExtension('KHR_parallel_shader_compile');
    this.programs = {}; for (const [k, v, f] of [['slope', FULL_V, SLOPE], ['paint', FULL_V, PAINT], ['air', FULL_V, AIR_F], ['ground', GROUND_V, GROUND_F], ['sheep', SHEEP_V, SHEEP_F], ['sheepShade', SHEEP_V, SHADE_F], ['thing', THING_V, THING_F], ['thingShade', THING_V, SHADE_F], ['tread', TREAD_V, TREAD_F], ['fade', FULL_V, FADE_F]]) this.programs[k] = this.compile(v, f);
    this.data = new Float32Array(n * 12); this.buffers = {}; this.done = 0; this.tick = 0;
  }
  compile(v, f) { const gl = this.gl, p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x; }); gl.bindAttribLocation(p, 0, 'at'); gl.linkProgram(p); return { p, sh, u: null }; }
  use(name) {
    const gl = this.gl, P = this.programs[name]; if (!P.u) { if (!gl.getProgramParameter(P.p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(name + ': ' + (P.sh.map(s => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(P.p))); P.u = {}; for (let i = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const a = gl.getActiveUniform(P.p, i).name.replace('[0]', ''); P.u[a] = gl.getUniformLocation(P.p, a); } } gl.useProgram(P.p); return P.u;
  }
  texture(w, h, inner, format, type, { data = null, mips = false, wrap = 'CLAMP_TO_EDGE', filter = 'LINEAR' } = {}) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); if (data instanceof HTMLCanvasElement) gl.texImage2D(gl.TEXTURE_2D, 0, inner, format, type, data); else { gl.texStorage2D(gl.TEXTURE_2D, mips ? floor(Math.log2(max(w, h))) + 1 : 1, inner, w, h); if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, format, type, data); }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl[wrap]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl[wrap]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl[filter]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl[filter]); return t;
  }
  target(t) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; }
  bind(unit, t, u) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); if (u) gl.uniform1i(u, unit); }
  mesh(corners, inst, floats) { // a mesh with a buffer of instances, floats numbers each. Corners that are the same are kept once.
    const known = new Map(), kept = [], index = []; for (let i = 0; i < corners.length; i += 8) { const v = corners.subarray(i, i + 8), key = Array.from(v, q => Math.round(q * 1e4)).join(); let k = known.get(key); if (k === undefined) { known.set(key, k = kept.length / 8); kept.push(...v); } index.push(k); }
    const gl = this.gl, data = new Float32Array(kept), vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [l, s, o] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 32, o); }
    gl.bindBuffer(gl.ARRAY_BUFFER, inst); for (let k = 0; k < floats / 4; k++) { gl.enableVertexAttribArray(3 + k); gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, floats * 4, k * 16); gl.vertexAttribDivisor(3 + k, 1); } gl.bindVertexArray(null); return { vao, count: index.length };
  }
  buffer(data, use = 'STATIC_DRAW') { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl[use]); return b; }

  // Paints the land a strip at a time, so that no single step is long. Yields how far it has got.
  *prepare() {
    const gl = this.gl; gl.disable(gl.DITHER); while (this.lazy && !Object.values(this.programs).every(P => gl.getProgramParameter(P.p, this.lazy.COMPLETION_STATUS_KHR))) yield 0;
    this.full = gl.createVertexArray(); gl.bindVertexArray(this.full); this.buffer(new Float32Array([-1, -1, 3, -1, -1, 3])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const strip = (name, w, h, y, rows, set) => { const u = this.use(name); gl.viewport(0, y, w, rows); gl.uniform4f(u.part, 0, y / h, 1, rows / h); set?.(u); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    this.air = this.texture(256, 256, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { mips: true, wrap: 'REPEAT' }); let f = this.target(this.air); this.use('air'); gl.viewport(0, 0, 256, 256); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, this.air); gl.generateMipmap(gl.TEXTURE_2D); yield .02;
    const sw = this.small ? 560 : 1120, sh = sw * WORLD[1] / WORLD[0], fl = this.float; this.slope = this.texture(sw, sh, fl ? gl.RGBA16F : gl.RGBA8, gl.RGBA, fl ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE); f = this.target(this.slope); gl.bindVertexArray(this.full); for (let y = 0; y < sh; y += 70) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.bindVertexArray(this.full); strip('slope', sw, sh, y, min(70, sh - y)); yield .03; }
    const W = wallMap(), wall = this.texture(W.w, W.h, gl.R8, gl.RED, gl.UNSIGNED_BYTE, { data: W.d }); yield .08;
    const pw = min(gl.getParameter(gl.MAX_TEXTURE_SIZE), this.small ? 2048 : 4096), ph = floor(pw * WORLD[1] / WORLD[0]), rows = this.small ? 40 : 32; this.paint = this.texture(pw, ph, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { mips: true, wrap: 'MIRRORED_REPEAT' }); f = this.target(this.paint);
    for (let y = 0; y < ph; y += rows) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.bindVertexArray(this.full); strip('paint', pw, ph, y, min(rows, ph - y), u => { this.bind(0, this.slope, u.slope); this.bind(1, wall, u.wall); gl.uniform4fv(u.fields, FIELDS.flat()); }); yield .1 + .8 * y / ph; }
    gl.bindTexture(gl.TEXTURE_2D, this.paint); gl.generateMipmap(gl.TEXTURE_2D); yield .91;
    this.turf = this.texture(0, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { data: turf(this.small ? 512 : 1024), wrap: 'REPEAT' }); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); yield .93;
    this.trodSize = this.small ? [1024, 640] : [2048, 1280]; this.trod = this.texture(...this.trodSize, gl.R8, gl.RED, gl.UNSIGNED_BYTE); this.trodF = this.target(this.trod); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); yield .94;
    this.flock = this.buffer(this.data, 'DYNAMIC_DRAW'); this.sheep = [0, 1, 2].map(k => this.mesh(sheepMesh(k), this.flock, 12)); yield .96;
    const F = furniture(); for (const [k, m] of [['balls', ballMesh(8, 12)], ['boxes', boxMesh()]]) { const b = this.buffer(F[k], 'DYNAMIC_DRAW'); this[k] = this.mesh(m, b, 16); Object.assign(this[k], { all: F[k], b, seen: new Float32Array(F[k].length), n: 0 }); } yield .98;
    this.loose = this.buffer(new Float32Array(16 * 160), 'DYNAMIC_DRAW'); this.fine = this.mesh(ballMesh(9, 14), this.loose, 16); this.fine.n = 0; this.done = 1; yield 1;
  }

  resize(w, h) {
    const gl = this.gl; if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } const sw = ceil(w * .8), sh = ceil(h * .8); if (this.sw === sw && this.sh === sh) return;
    if (this.shadows) { gl.deleteTexture(this.shadows); gl.deleteFramebuffer(this.shadowF); } this.sw = sw; this.sh = sh; this.shadows = this.texture(sw, sh, gl.R8, gl.RED, gl.UNSIGNED_BYTE); this.shadowF = this.target(this.shadows);
  }

  // Only what the picture can see is sent to the card, with some room for long shadows.
  load(flock, camera, W, H) {
    const { x, y, z, a, step, gait, nod, look, seed, mode, n, black } = flock, D = this.data, c = cos(camera.turn), s = sin(camera.turn), hw = camera.wide / 2 + 7, hh = camera.high / 2 + 7; let k = 0;
    for (let i = 0; i < n; i++) { const dx = x[i] - camera.x, dy = y[i] - camera.y, u = dx * c + dy * s, v = -dx * s + dy * c; if (u > hw || u < -hw || v > hh || v < -hh) continue;
      D[k] = x[i]; D[k + 1] = y[i]; D[k + 2] = z[i]; D[k + 3] = a[i]; D[k + 4] = step[i]; D[k + 5] = gait[i]; D[k + 6] = nod[i]; D[k + 7] = look[i]; D[k + 8] = (i === black ? 1 : 0) + (mode[i] === 3 ? 2 : 0); D[k + 9] = seed[i]; D[k + 10] = i % 2; D[k + 11] = .93 + seed[i] * .16; k += 12; }
    for (const m of [this.balls, this.boxes]) { const A = m.all, S = m.seen; let q = 0; for (let i = 0; i < A.length; i += 16) { const dx = A[i + 3] - camera.x, dy = A[i + 7] - camera.y, u = dx * c + dy * s, v = -dx * s + dy * c, far = 6 + A[i + 10] * 6; if (u > hw + far || u < -hw - far || v > hh + far || v < -hh - far) continue; for (let j = 0; j < 16; j++) S[q++] = A[i + j]; } m.n = q / 16; this.gl.bindBuffer(this.gl.ARRAY_BUFFER, m.b); this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, S, 0, q); }
    this.seen = k / 12; const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.flock); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, k);
  }

  draw({ camera, light, now, things, treading }) {
    const gl = this.gl, w = this.canvas.width, h = this.canvas.height, px = camera.high / h, level = px < .055 ? 0 : px < .15 ? 1 : 2;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.loose); gl.bufferSubData(gl.ARRAY_BUFFER, 0, things); this.fine.n = things.length / 16;
    const common = (u, shade) => { gl.uniform4f(u.view, camera.x, camera.y, cos(camera.turn), sin(camera.turn)); gl.uniform2f(u.scale, 2 / camera.wide, 2 / camera.high); gl.uniform3fv(u.sun, light.sun); if (u.now) gl.uniform1f(u.now, now); if (u.shade) gl.uniform1f(u.shade, shade); if (shade) return;
      gl.uniform3fv(u.sunlight, light.key); gl.uniform3fv(u.skylight, light.sky); gl.uniform2f(u.size, w, h); gl.uniform1f(u.px, px); gl.uniform1f(u.night, light.night); this.bind(0, this.shadows, u.shadows); this.bind(1, this.air, u.air); };
    const some = (m, n) => { gl.bindVertexArray(m.vao); if (n) gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, n); };
    // where they have been
    if (treading > 0) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.trodF); gl.viewport(0, 0, ...this.trodSize); gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE); const u = this.use('tread'); gl.uniform2f(u.dot_, this.small ? 2 : 3, treading / 255); gl.bindVertexArray(this.sheep[2].vao); gl.drawArraysInstanced(gl.POINTS, 0, 1, this.seen); }
    else if (treading < 0) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.trodF); gl.viewport(0, 0, ...this.trodSize); gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFunc(gl.ONE, gl.ONE); this.use('fade'); gl.bindVertexArray(this.full); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.blendEquation(gl.FUNC_ADD); }
    // shadows
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowF); gl.viewport(0, 0, this.sw, this.sh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    const far = 1 + .16 * min(1, max(0, (px - .09) / .12)); { const u = this.use('sheepShade'); common(u, 1); gl.uniform1f(u.far, far); } some(this.sheep[max(level, 1)], this.seen); common(this.use('thingShade'), 1); some(this.balls, this.balls.n); some(this.boxes, this.boxes.n); some(this.fine, this.fine.n);
    // the picture
    gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT);
    let u = this.use('sheep'); common(u, 0); gl.uniform1f(u.far, far); this.bind(2, this.turf, u.fur); some(this.sheep[level], this.seen); u = this.use('thing'); common(u, 0); this.bind(2, this.turf, u.fur); some(this.balls, this.balls.n); some(this.boxes, this.boxes.n); some(this.fine, this.fine.n);
    u = this.use('ground'); common(u, 0); this.bind(2, this.paint, u.paint); this.bind(3, this.slope, u.slope); this.bind(4, this.turf, u.turf); this.bind(5, this.trod, u.trod); gl.bindVertexArray(this.full); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
