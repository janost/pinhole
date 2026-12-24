// WebGL2 plumbing and the two passes every picture shares: the body field and the vector shapes.
import { COLS, PARTS } from './dance.js';

const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }`;

// The body field, in metres on the picture plane.
// target 0: signed distance to the whole figure, distance to the edge of the limb in front, depth, softened distance
// target 1: part number (one per capsule, 27 for the skirt), dancer, position along the part, position across it (-1 to 1)
// target 2: direction of the part
const BODY_VERT = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uBones; uniform vec3 uView; uniform vec2 uRes; uniform float uMargin; uniform int uFirst; flat out int row; out vec2 p;
void main(){ row = gl_InstanceID + uFirst; vec4 b = texelFetch(uBones, ivec2(62, row), 0); vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 lo = (b.xy - uMargin) * uView.z + uView.xy, hi = (b.zw + uMargin) * uView.z + uView.xy; if (uMargin > 5.) { lo = vec2(0); hi = uRes; }
  vec2 s = mix(lo, hi, k); p = (s - uView.xy) / uView.z; gl_Position = vec4(s / uRes * 2. - 1., 0, 1); }`;
const BODY_FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uBones; uniform int uFirst; flat in int row; in vec2 p; layout(location = 0) out vec4 A; layout(location = 1) out vec4 B; layout(location = 2) out vec4 C;
const float BULGE[27] = float[27](${PARTS.map(p => (p[4] || 0).toFixed(4)).join(',')});
void main(){
  float all = 9., soft = 0., front = -9., edge = 0., u = 0., v = 0., part = -1., near = 9.; vec2 dir = vec2(0, 1);
  for (int i = 0; i < 27; i++) {
    vec4 s = texelFetch(uBones, ivec2(i * 2, row), 0), r = texelFetch(uBones, ivec2(i * 2 + 1, row), 0);
    vec2 pa = p - s.xy, ba = s.zw - s.xy; float L = dot(ba, ba) + 1e-6, h = clamp(dot(pa, ba) / L, 0., 1.), rad = mix(r.x, r.y, h) + BULGE[i] * sin(3.1416 * min(1., h * 1.5)); vec2 e = pa - ba * h; float l = length(e), d = l - rad;
    all = min(all, d); soft += exp(-d * 26.);
    float z = mix(r.z, r.w, h) + sqrt(max(0., rad * rad - l * l));
    // Lines that would cut a limb off at its own root fade out there. The torso capsules are one form.
    bool inside = d < 0.; bool torso = i >= 7 && i <= 10;
    if (inside ? z > front : (front < -8. && d < near)) {
      if (inside) front = z; else near = d; vec2 n = ba / sqrt(L); part = float(i); u = h; v = clamp((pa.x * n.y - pa.y * n.x) / rad, -1., 1.); dir = n;
      edge = -d + (i >= 11 || i == 6 ? max(0., .3 - dot(pa, ba) / L) * .22 : 0.) + (i == 12 || i == 13 || i == 14 || i == 17 || i == 18 || i == 19 || i == 22 || i == 25 ? .05 * smoothstep(.35, 0., h) : 0.) + (torso ? .03 : 0.) + (i == 1 ? .1 : 0.);
    }
  }
  vec4 info = texelFetch(uBones, ivec2(63, row), 0); int n = int(info.x);
  if (n > 2) {
    float d = -9., o = 9.; vec2 a = texelFetch(uBones, ivec2(54 + (n - 1) / 2, row), 0).xy; if (((n - 1) & 1) == 1) a = texelFetch(uBones, ivec2(54 + (n - 1) / 2, row), 0).zw;
    for (int i = 0; i < 16; i++) { if (i >= n) break; vec4 t = texelFetch(uBones, ivec2(54 + i / 2, row), 0); vec2 b = (i & 1) == 1 ? t.zw : t.xy, g = b - a; vec2 q = p - a; d = max(d, dot(q, vec2(g.y, -g.x)) / max(length(g), 1e-4)); q -= g * clamp(dot(q, g) / max(dot(g, g), 1e-6), 0., 1.); o = min(o, dot(q, q)); a = b; }
    if (d > 0.) d = sqrt(o); d -= .028; all = min(all, d); soft += exp(-d * 26.); float z = info.y + .13; vec4 pel = texelFetch(uBones, ivec2(18, row), 0); vec2 up = normalize(pel.xy - pel.zw + vec2(0, 1e-4)), top = pel.zw + up * .24;
    if (d < 0. ? z > front || part >= 21. : (front < -8. && d < near)) { front = z; part = 27.; vec2 g = p - top; g = vec2(g.x * up.y - g.y * up.x, dot(g, up)); float l = length(g); u = clamp((l - .15) / .62, 0., 1.); dir = l > 0. ? (p - top) / l : vec2(0, -1); v = clamp(atan(g.x, -g.y) / .85, -1., 1.); edge = -d; }
  }
  A = vec4(all, edge, front, -log(max(soft, 1e-30)) / 26.); B = vec4(part, float(row - uFirst), u, v); C = vec4(dir, 0, 0);
  gl_FragDepth = all < 0. ? .5 * (float(row - uFirst) + .5) / 64. : .5 + .49 * clamp(all * .2, 0., 1.);
}`;

const SHAPE_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a; layout(location = 1) in vec4 b; layout(location = 2) in vec4 c; uniform vec3 uView; uniform vec2 uRes; out vec2 q; flat out vec4 col; flat out vec4 kind; flat out vec2 half_;
void main(){ vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float pad = 1.5 / uView.z; vec2 h = a.zw + pad; q = k * h; half_ = a.zw; col = c; kind = b; float s = sin(b.x), o = cos(b.x);
  vec2 w = a.xy + vec2(q.x * o - q.y * s, q.x * s + q.y * o); gl_Position = vec4((w * uView.z + uView.xy) / uRes * 2. - 1., 0, 1); }`;
const SHAPE_FRAG = `#version 300 es
precision highp float; in vec2 q; flat in vec4 col; flat in vec4 kind; flat in vec2 half_; uniform vec3 uView; out vec4 O;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  float d, t = kind.y, k = kind.z, m = min(half_.x, half_.y); vec3 c = col.rgb; vec2 u = q / half_;
  if (t < .5) { vec2 e = abs(q) - half_; d = max(e.x, e.y); }                                                                    // box
  else if (t < 1.5) d = (length(u) - 1.) * m;                                                                                     // ellipse
  else if (t < 2.5) d = max(-u.y - 1., abs(u.x) * .9 + (u.y - 1.) * .45) * m;                                                       // triangle, point up
  else if (t < 3.5) { vec2 e = vec2(max(abs(q.x) - half_.x + half_.y, 0.), q.y); d = length(e) - half_.y; }                          // round line
  else if (t < 4.5) d = abs(length(u) - 1.) * m - k;                                                                              // ring
  else if (t < 5.5) { d = (length(u) - 1.) * m; float l = clamp(1.12 - length(u - vec2(-.38, .42)) * .78, 0., 1.4); c = mix(c * .16, mix(c, vec3(1), smoothstep(.93, 1.1, l) * .75), l) + (hash(gl_FragCoord.xy) - .5) * .05; }   // airbrushed ball
  else if (t < 6.5) { float w = mix(1., k, u.y * .5 + .5); d = max(abs(u.y) - 1., (abs(u.x) - w) * .95) * m; float x = u.x / max(w, .02), l = 1.05 - abs(x + .3) * .95; c = mix(c * .14, c, clamp(l, 0., 1.)) + vec3(.5) * smoothstep(.82, 1., l) * .5 + (hash(gl_FragCoord.xy) - .5) * .05; }   // airbrushed cone or tube
  else if (t < 7.5) { float r = length(u); d = (r - 1.) * m; c = mix(c, vec3(k), step(.5, fract(r * 3.5 + .5))); float l = .72 + .4 * u.x; c *= l + (hash(gl_FragCoord.xy) - .5) * .05; }   // hooped disc
  else { d = max(abs(length(u) - 1.) * m - k, -u.y * m); }                                                                          // arch
  float a = clamp(.5 - d * uView.z, 0., 1.) * col.a; O = vec4(c * a, a);
}`;

export function start(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
  const par = gl.getExtension('KHR_parallel_shader_compile');

  // Programs compile in the background. ready() is cheap to ask.
  const program = (vs, fs) => {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); }
    gl.linkProgram(p); const o = { p, u: {}, done: false };
    o.ready = () => o.done || (par && !gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR) ? false : (o.done = true, gl.getProgramParameter(p, gl.LINK_STATUS) || console.error([gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p).map(h => gl.getShaderInfoLog(h))].join(' ')), true));
    o.at = n => n in o.u ? o.u[n] : (o.u[n] = gl.getUniformLocation(p, n)); return o;
  };
  const tex = (w, h, fmt, filter = gl.LINEAR) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const target = (w, h, fmts, depth) => { const f = gl.createFramebuffer(), t = fmts.map(([k, n]) => tex(w, h, k, n)); gl.bindFramebuffer(gl.FRAMEBUFFER, f); t.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0)); let r; if (depth) { r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); } gl.drawBuffers(t.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return { f, t, w, h, free() { t.forEach(x => gl.deleteTexture(x)); if (r) gl.deleteRenderbuffer(r); gl.deleteFramebuffer(f); } }; };

  const body = program(BODY_VERT, BODY_FRAG), shape = program(SHAPE_VERT, SHAPE_FRAG);
  const ROWS = 192, bones = tex(COLS, ROWS, gl.RGBA32F, gl.NEAREST), table = new Float32Array(COLS * ROWS * 4);
  const bare = gl.createVertexArray(), vao = gl.createVertexArray(), buf = gl.createBuffer(), MAX = 12000, list = new Float32Array(MAX * 12); let count = 0;
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, list.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(bare);

  // Vector shapes in metres: collected by a picture, then drawn in one call.
  const add = (kind, x, y, w, h, rot, col, k = 0, alpha = 1) => { if (count < MAX) list.set([x, y, w, h, rot, kind, k, 0, col[0], col[1], col[2], alpha], count++ * 12); };
  const draw = {
    box: (...a) => add(0, ...a), oval: (...a) => add(1, ...a), wedge: (...a) => add(2, ...a), ring: (...a) => add(4, ...a), ball: (...a) => add(5, ...a), cone: (...a) => add(6, ...a), hoops: (...a) => add(7, ...a), arch: (...a) => add(8, ...a),
    line: (x0, y0, x1, y1, w, col, alpha = 1, kind = 3, k = 0) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy); add(kind, (x0 + x1) / 2, (y0 + y1) / 2, l / 2 + (kind === 3 ? w / 2 : 0), w / 2, Math.atan2(dy, dx), col, k, alpha); },
  };
  return {
    gl, program: fs => program(VERT, fs), target, tex, table, bones, draw, ready: () => body.ready() && shape.ready(),
    use(o) { gl.useProgram(o.p); return o; },
    bind(o, name, unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(o.at(name), unit); },
    full() { gl.bindVertexArray(bare); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    // Every dancer on stage goes up in one table, then each band draws its own rows.
    upload(n) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, bones); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLS, n, gl.RGBA, gl.FLOAT, table.subarray(0, COLS * n * 4)); },
    bodies(first, n, view, res, margin) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, bones); gl.useProgram(body.p); gl.uniform1i(body.at('uBones'), 0); gl.uniform1i(body.at('uFirst'), first); gl.uniform3f(body.at('uView'), ...view); gl.uniform2f(body.at('uRes'), ...res); gl.uniform1f(body.at('uMargin'), margin);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND); gl.bindVertexArray(bare); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.DEPTH_TEST);
    },
    mark: () => count,
    send() { if (count) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, list, 0, count * 12); } count = 0; },
    shapes(from, to, view, res) {
      if (to <= from) return; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (let i = 0; i < 3; i++) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16 + from * 48); gl.useProgram(shape.p); gl.uniform3f(shape.at('uView'), ...view); gl.uniform2f(shape.at('uRes'), ...res);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from); gl.disable(gl.BLEND); gl.bindVertexArray(bare);
    },
  };
}

// What every picture's shader can call. p is in metres: x from the middle of the stage, y up from the floor.
export const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uA, uB, uC, uAge, uGround, uS0, uS1; uniform vec3 uView; uniform vec2 uRes, uMouse; uniform float uT, uBeat, uHit; uniform vec4 uJ[24], uD[32]; layout(location = 0) out vec4 O;
#define PI 3.14159265
float px(){ return 1. / uView.z; }
vec2 lo(){ return -uView.xy / uView.z; } vec2 hi(){ return (uRes - uView.xy) / uView.z; }
uint pcg(uint v){ uint s = v * 747796405u + 2891336453u, w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float h1(vec2 p){ ivec2 i = ivec2(floor(p)); return float(pcg(uint(i.x) + pcg(uint(i.y)))) / 4294967295.; }
vec2 h2(vec2 p){ ivec2 i = ivec2(floor(p)); uint a = pcg(uint(i.x) + pcg(uint(i.y) + 77u)), b = pcg(a); return vec2(a, b) / 4294967295.; }
vec3 h3(vec2 p){ ivec2 i = ivec2(floor(p)); uint a = pcg(uint(i.x) + pcg(uint(i.y) + 177u)), b = pcg(a), c = pcg(b); return vec3(a, b, c) / 4294967295.; }
float vn(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.; a *= .5; } return s; }
float fb3(vec2 p){ float s = 0., a = .57; for (int i = 0; i < 3; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.; a *= .5; } return s; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
float box(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float ink(float d){ return clamp(.5 - d * uView.z, 0., 1.); }                 // covered part of a pixel whose centre is d metres outside an edge
float line(float d, float w){ return ink(abs(d) - w * .5); }
vec3 hex(int c){ return vec3((c >> 16) & 255, (c >> 8) & 255, c & 255) / 255.; }
struct Body { float d, e, z, soft; int part, who; float u, v; vec2 dir; };
int who_ = 0;   // the dancer that body() found last: head(), neck(), chest() and face() are hers
Body body(vec2 p){ vec2 s = (p * uView.z + uView.xy) / uRes; vec4 a = textureLod(uA, s, 0.), b = textureLod(uB, s, 0.), c = textureLod(uC, s, 0.); who_ = clamp(int(b.y + .5), 0, 15); return Body(a.x, a.y, a.z, a.w, int(b.x + .5), int(b.y + .5), b.z, b.w, c.xy); }
float age(vec2 p){ return textureLod(uAge, (p * uView.z + uView.xy) / uRes, 0.).x; }
vec4 s0(vec2 p){ return textureLod(uS0, (p * uView.z + uView.xy) / uRes, 0.); } vec4 s1(vec2 p){ return textureLod(uS1, (p * uView.z + uView.xy) / uRes, 0.); }
vec4 ground(vec2 f){ return textureLod(uGround, f / uRes, 0.); }
// 0 face, 1 hair, 2 neck, 3 torso, 4 arm, 5 hand, 6 leg, 7 foot, 8 skirt
int kind(int p){ return p < 0 ? 9 : p < 2 ? 0 : p < 6 ? 1 : p == 6 ? 2 : p < 11 ? 3 : p == 11 || p == 12 || p == 16 || p == 17 ? 4 : p < 21 ? 5 : p == 23 || p == 26 ? 7 : p < 27 ? 6 : 8; }
bool left(int p){ return (p >= 11 && p < 16) || (p >= 21 && p < 24); }
vec2 head(){ return uD[who_ * 2].xy; } vec2 neck(){ return uD[who_ * 2 + 1].xy; } vec2 chest(){ return uD[who_ * 2 + 1].zw; }
vec2 face(vec2 p){ vec2 h = head(), u = normalize(h - neck()), d = p - h; return vec2(d.x * u.y - d.y * u.x - (uD[who_ * 2].z - h.x) * .42, dot(d, u)); }   // face coordinates, turned with the head
bool hairy(Body b){ return kind(b.part) == 1 || b.part == 0 && b.u > .94; }
vec3 normal(Body b){ return normalize(vec3(b.dir.y * b.v, -b.dir.x * b.v, sqrt(max(.02, 1. - b.v * b.v)))); }
`;
