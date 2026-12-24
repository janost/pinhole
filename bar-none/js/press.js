// The press. It prints up to three films on one sheet of paper, each in its own ink, and shows the sheet through the bars.
//
// A film is a loop of a walking animal. Its moments are cut into columns one dot wide and laid side by side, so a full loop fits in one `pitch`.
// The bars are black with a slit in every pitch, and let through a single moment. Move them across by one dot and they let through the next one.
//
// That alone would leave a blurred animal on the bare paper. So every dot of the film is printed twice, one above the other: as it is, and the
// other way round. Which of the two comes first is a coin toss for every pair. Of any two such dots exactly one is inked, and which one says nothing
// about the picture. The bare paper is therefore pure chance, and not only hard to read: there is nothing on it. What lies over it besides the bars
// is a comb of tiny lenses that knows how the coins fell, and shows the dot that tells the truth across the whole of its pair.
//
// Film k lies at an angle of k times 45 degrees. At those angles the rows and columns fall exactly on the pixels.

const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n';

// where a dot belongs in film k: its column (a moment) and its place in that column, and whether it is the one of its pair that tells the truth
const PLACE = `
ivec2 place(ivec2 p, int way) {
  ivec2 q = way == 0 ? p : way == 1 ? ivec2(p.x + p.y, p.y - p.x) : way == 2 ? ivec2(p.y, -p.x) : way == 3 ? ivec2(p.y - p.x, -p.x - p.y) : way == 4 ? -p : way == 5 ? ivec2(-p.x - p.y, p.x - p.y) : way == 6 ? ivec2(-p.y, p.x) : ivec2(p.x - p.y, p.x + p.y);
  if ((way & 1) == 1) q.y >>= 1; // on a slant a column only has every second row
  return q;
}
bool truth(ivec2 q) { uint h = uint(q.y >> 1) * 2654435769u ^ uint(q.x) * 3266489917u; h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; h *= 3266489917u; return uint(q.y & 1) == ((h >> 16) & 1u); }
`;
const DOTS = PLACE + `
uniform ivec2 middle; uniform int way, columns, moments, moment; uniform bool plain;
int when(int c) { int m = c % columns; if (m < 0) m += columns; return m * moments / columns; }
out vec4 dots;
void print(float light, ivec2 q) {
  float edge = fract(.7548776662 * float(q.x) + .5698402910 * float(q.y >> 1));
  if (plain) { edge = fract(.7548776662 * float(q.x) + .5698402910 * float(q.y)); dots = vec4(light > edge ? 1. : 0.); return; }
  bool on = light > edge * .985 + .0075; if (!truth(q)) on = !on;
  dots = vec4(on ? 1. : 0.);
}`;

const BODY_V = HEAD + `
layout(location=0) in vec3 at; layout(location=1) in vec2 uv; layout(location=2) in vec3 normal; layout(location=3) in uvec4 bone; layout(location=4) in vec4 weight;
uniform sampler2D bones; uniform float time, frames, size; uniform mat4 camera, place; uniform vec4 floorAt; uniform bool flat_;
out vec3 N, V; out vec2 T;
mat4x3 pose(int j, int f) { return transpose(mat3x4(texelFetch(bones, ivec2(j * 3, f), 0), texelFetch(bones, ivec2(j * 3 + 1, f), 0), texelFetch(bones, ivec2(j * 3 + 2, f), 0))); }
void main() {
  float f = fract(time) * frames; int a = int(f), b = (a + 1) % int(frames); f -= float(a); mat4x3 m = mat4x3(0);
  for (int i = 0; i < 4; i++) if (weight[i] > 0.) m += weight[i] * (pose(int(bone[i]), a) * (1. - f) + pose(int(bone[i]), b) * f);
  vec4 w = place * vec4(m * vec4(at * size, 1), 1);
  if (flat_) w.xy += (w.z - floorAt.z) * floorAt.xy, w.z = floorAt.z;
  N = mat3(place) * (mat3(m) * normal); V = w.xyz; T = uv; gl_Position = camera * w;
}`;

const BODY_F = HEAD + DOTS + `
in vec3 N, V; in vec2 T;
uniform sampler2D skin; uniform vec3 eye, sun; uniform float gain, gamma, rim, holes; uniform bool flat_;
void main() {
  ivec2 q = place(ivec2(gl_FragCoord.xy) - middle, way); if (when(q.x) != moment) discard;
  if (flat_) { print(plain ? .3 : 0., q); return; }
  vec4 s = texture(skin, T); if (s.a < holes) discard;
  vec3 n = normalize(N), e = normalize(eye - V); if (dot(n, e) < 0.) n = -n;
  if (plain) { print(1. - min(1., pow(s.r, 1.1) * (.25 + .85 * max(dot(n, sun), 0.))), q); return; } // for a printer: black ink on white
  float day = max(dot(n, sun), 0.), sky = .5 + .5 * n.z, back = pow(1. - max(dot(n, e), 0.), 3.) * (.35 + .65 * max(n.z, 0.));
  float fur = pow(s.r, gamma) * gain; print(fur * (day * .95 + sky * sky * .2 + .015) + back * rim * min(1., .15 + fur), q);
}`;

const QUAD = HEAD + 'void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }';

// everything behind the animal: dark, with a pool of light on ground that passes under its feet, one stride in every loop
const GROUND = HEAD + DOTS + `
uniform mat4 back; uniform vec3 eye; uniform vec4 floorAt; uniform vec2 size_; uniform float pool, stride;
float toss(ivec2 c) { c.x = (c.x % 5 + 5) % 5; uint h = uint(c.x) * 374761393u + uint(c.y + 64) * 668265263u; h = (h ^ h >> 13) * 1274126177u; return float((h ^ h >> 16) & 1023u) / 1023.; }
float bumps(vec2 p) { ivec2 c = ivec2(floor(p)); vec2 f = fract(p); f *= f * (3. - 2. * f); return mix(mix(toss(c), toss(c + ivec2(1, 0)), f.x), mix(toss(c + ivec2(0, 1)), toss(c + ivec2(1, 1)), f.x), f.y); }
void main() {
  ivec2 q = place(ivec2(gl_FragCoord.xy) - middle, way); vec4 v = back * vec4(gl_FragCoord.xy / size_ * 2. - 1., 1, 1); vec3 d = v.xyz / v.w - eye; float light = 0.;
  if (d.z < 0.) { vec3 f = eye + d * (floorAt.z - eye.z) / d.z; float t = (float(when(q.x)) + .5) / float(moments), b = bumps(vec2((f.x / stride - t) * 5., f.y * 7.)); light = pool * exp(-dot(f.xy, f.xy) * 1.8) * (.35 + 3.4 * smoothstep(.5, .95, b)); }
  print(plain ? 0. : light, q);
}`;

const LOOK = HEAD + PLACE + `
uniform sampler2D sheet; uniform ivec2 middle; uniform vec2 across, size; uniform float pitch, slit, slide, foot, edge, frame, steel, dim; uniform vec3 paper; uniform vec3 inks[3], through; uniform ivec3 ways;
// the true dot of the pair that this dot belongs to
float lens(ivec2 at, int k) {
  ivec2 q = place(at - middle, ways[k]), up = ivec2[8](ivec2(0, 1), ivec2(-1, 1), ivec2(-1, 0), ivec2(-1, -1), ivec2(0, -1), ivec2(1, -1), ivec2(1, 0), ivec2(1, 1))[ways[k]];
  return texelFetch(sheet, truth(q) ? at : (q.y & 1) == 1 ? at - up : at + up, 0)[k];
}
out vec4 light;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec2 p = vec2(at - middle); vec3 dots = texelFetch(sheet, at, 0).rgb;
  float u = dot(p, across), a = u / pitch - slide, d = abs(a - round(a)) * pitch, open = clamp((slit * .5 - d) / foot + .5, 0., 1.);
  vec3 comb = vec3(through.x > 0. ? lens(at, 0) : 0., through.y > 0. ? lens(at, 1) : 0., through.z > 0. ? lens(at, 2) : 0.) * through;
  float bar = d / pitch * 2.; vec3 seen = (inks[0] * comb.x + inks[1] * comb.y + inks[2] * comb.z) * open + steel * vec3(.8, .9, 1.) * (1. - open) * (1. - bar) * bar; seen *= dim;
  vec2 v = p / size; vec3 bare = (inks[0] * dots.r + inks[1] * dots.g + inks[2] * dots.b) * paper * (1. - 1.1 * dot(v, v));
  float covered = clamp(edge - u + .5, 0., 1.), rail = covered * clamp(u - edge + frame + .5, 0., 1.);
  light = vec4(mix(bare, seen * (1. - rail), covered), covered);
}`;

// light that spills over the bars. First a small, soft copy of what is seen, blurred just enough to lose the bars themselves.
const SPILL = HEAD + `
uniform sampler2D seen; uniform vec2 small; uniform float level, wide; out vec4 colour;
void main() {
  vec2 uv = gl_FragCoord.xy / small, one = 1. / vec2(textureSize(seen, 0)); vec4 sum = vec4(0); float all = 0.;
  for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) { vec2 o = vec2(x, y) * .75; float w = exp(-dot(o, o) * .5); sum += textureLod(seen, uv + o * wide * one, level) * w; all += w; }
  colour = sum / all;
}`;

const GLOW = HEAD + `
uniform sampler2D seen, spill; uniform vec2 size; uniform float haze; out vec4 colour;
// a smooth reading of one mip level: a quadratic spline over 3 x 3 texels, in four taps
vec3 soft(float l) {
  vec2 s = vec2(textureSize(spill, int(l))), st = gl_FragCoord.xy / size * s, p = floor(st), f = st - p, w0 = .5 * (1. - f) * (1. - f), w2 = .5 * f * f, g = 1. - w2, a = (p - .5 + (g - w0) / g) / s, b = (p + 1.5) / s;
  return textureLod(spill, a, l).rgb * g.x * g.y + textureLod(spill, vec2(b.x, a.y), l).rgb * w2.x * g.y + textureLod(spill, vec2(a.x, b.y), l).rgb * g.x * w2.y + textureLod(spill, b, l).rgb * w2.x * w2.y;
}
void main() {
  vec4 s = texelFetch(seen, ivec2(gl_FragCoord.xy), 0); vec3 near = soft(0.), c = s.rgb;
  float m = max(near.r, max(near.g, near.b)), line = max(c.r, max(c.g, c.b)); vec3 hot = pow(near / (m + 1e-5), vec3(.4)); // where the light is dense it burns towards white
  c = mix(c, hot * line, min(1., m * 2.4) * s.a) * (1. + haze * 2.5 * m * s.a) + haze * s.a * (near * (.6 + m * 1.1) + soft(2.) * .32 + soft(4.) * .32);
  colour = vec4(pow(c, vec3(1. / 2.2)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1);
}`;

const mul = (a, b) => a.map((_, i) => { const c = i >> 2, r = i & 3; return a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; });
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// a camera on a sphere round the origin, with its inverse. `box` is the size of what has to fit in the picture: width, height
function look({ yaw = 0, tilt = 8, far = 2.4, zoom = .9, shift = [0, 0], box = [1, .5] }, aspect) {
  const a = yaw * Math.PI / 180, t = tilt * Math.PI / 180, eye = [Math.sin(a) * Math.cos(t) * far, -Math.cos(a) * Math.cos(t) * far, Math.sin(t) * far];
  const b = norm(eye), r = norm(cross([0, 0, 1], b)), u = cross(b, r), n = .1, f = 20, sx = 2 * far * zoom * Math.min(1 / box[0], 1 / (box[1] * aspect)), sy = sx * aspect;
  const view = [r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -dot(r, eye), -dot(u, eye), -dot(b, eye), 1];
  const lens = [sx, 0, 0, 0, 0, sy, 0, 0, -shift[0], -shift[1], (n + f) / (n - f), -1, 0, 0, 2 * n * f / (n - f), 0];
  const world = [r[0], r[1], r[2], 0, u[0], u[1], u[2], 0, b[0], b[1], b[2], 0, ...eye, 1], unlens = [1 / sx, 0, 0, 0, 0, 1 / sy, 0, 0, 0, 0, 0, (n - f) / (2 * n * f), -shift[0] / sx, -shift[1] / sy, -1, (n + f) / (2 * n * f)];
  return { eye, camera: mul(lens, view), back: mul(world, unlens) };
}

export async function loadAnimal(gl, name) {
  const [data, skin] = await Promise.all([fetch(`cast/${name}.bin`).then(r => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); }), fetch(`cast/${name}.webp`).then(r => r.blob()).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' }))]);
  const n = new DataView(data).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, n))); let at = 4 + n;
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data, at, h.v * 28), gl.STATIC_DRAW); at += h.v * 28;
  const put = (i, count, type, unit, from) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, count, type, unit, 28, from); };
  put(0, 3, gl.SHORT, true, 0); put(1, 2, gl.FLOAT, false, 8); put(2, 3, gl.BYTE, true, 16); gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, 28, 20); put(4, 4, gl.UNSIGNED_BYTE, true, 24);
  const texture = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); return t; }, set = (...p) => { for (let i = 0; i < p.length; i += 2) gl.texParameteri(gl.TEXTURE_2D, p[i], p[i + 1]); };
  const bones = texture(); set(gl.TEXTURE_MIN_FILTER, gl.NEAREST, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, h.joints * 3, h.frames, 0, gl.RGBA, gl.FLOAT, new Float32Array(data.slice(at, at + h.joints * h.frames * 48))); at += h.joints * h.frames * 48;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(data, at), gl.STATIC_DRAW); gl.bindVertexArray(null);
  const paint = texture(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, skin);
  gl.generateMipmap(gl.TEXTURE_2D); set(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR, gl.TEXTURE_WRAP_S, gl.REPEAT, gl.TEXTURE_WRAP_T, gl.REPEAT);
  return { ...h, vao, bones, paint };
}

export class Press {
  constructor(gl) {
    this.gl = gl; this.none = gl.createVertexArray(); this.sheet = gl.createTexture(); this.seen = gl.createTexture(); this.bed = gl.createFramebuffer(); this.glass = gl.createFramebuffer(); this.depth = gl.createRenderbuffer();
    this.body = this.program(BODY_V, BODY_F); this.ground = this.program(QUAD, GROUND); this.look = this.program(QUAD, LOOK); this.spill = this.program(QUAD, SPILL); this.glow = this.program(QUAD, GLOW); this.fog = gl.createTexture(); this.mist = gl.createFramebuffer(); this.job = null; this.ways = [0, 0, 0];
  }
  program(v, f) {
    const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); }
    gl.linkProgram(p); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k.replace('[0]', '')] = gl.getUniformLocation(p, k); } return { p, u };
  }
  resize(w, h, columns) {
    const gl = this.gl; this.w = w; this.h = h; this.job = null;
    this.columns = columns; this.middle = [w >> 1, h >> 1];
    const make = (t, levels, w, h) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, levels ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels ? gl.LINEAR_MIPMAP_NEAREST : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, levels ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
    this.level = Math.max(1, Math.floor(Math.log2(columns / 2))); this.small = [w, h].map(x => Math.max(1, x >> this.level + 1)); make(this.sheet, false, w, h); make(this.seen, true, w, h); make(this.fog, true, ...this.small); gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bed); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sheet, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.glass); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.seen, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mist); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fog, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  drop() { const gl = this.gl; for (const t of [this.sheet, this.seen, this.fog]) gl.deleteTexture(t); for (const f of [this.bed, this.glass, this.mist]) gl.deleteFramebuffer(f); gl.deleteRenderbuffer(this.depth); for (const x of [this.body, this.ground, this.look, this.spill, this.glow]) gl.deleteProgram(x.p); }
  // how many dots a pitch has at this angle, and how far apart they are
  pitchAt(way) { const slant = way & 1; return { columns: slant ? Math.round(this.columns * Math.SQRT2) : this.columns, step: slant ? Math.SQRT1_2 : 1 }; }
  // start printing film `way` in one of the three inks. `run` does the work, a few moments of the loop at a time.
  start(ink, way, actors, shot, plain = false) { const { columns } = this.pitchAt(way & 7); this.job = { plain, ink, way: way & 7, actors, shot, columns, moments: Math.min(columns, 24), at: 0 }; }
  run(count) {
    const gl = this.gl, j = this.job; if (!j) return false; const view = look(j.shot, this.w / this.h), floorAt = [.35, .5, j.shot.floor ?? -.5, 0], sun = norm(j.shot.sun ?? [-.45, -.6, .75]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bed); gl.viewport(0, 0, this.w, this.h); gl.colorMask(j.ink === 0, j.ink === 1, j.ink === 2, false); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    const dots = u => { gl.uniform2i(u.middle, ...this.middle); gl.uniform1i(u.way, j.way); gl.uniform1i(u.columns, j.columns); gl.uniform1i(u.moments, j.moments); gl.uniform1i(u.plain, j.plain); };
    if (!j.at) { const { p, u } = this.ground; gl.useProgram(p); gl.bindVertexArray(this.none); dots(u); gl.uniformMatrix4fv(u.back, false, view.back); gl.uniform3fv(u.eye, view.eye); gl.uniform4fv(u.floorAt, floorAt); gl.uniform2f(u.size_, this.w, this.h); gl.uniform1f(u.pool, j.shot.pool ?? .05); gl.uniform1f(u.stride, j.shot.stride ?? .7); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    const { p, u } = this.body; gl.useProgram(p); dots(u); gl.uniformMatrix4fv(u.camera, false, view.camera); gl.uniform3fv(u.eye, view.eye); gl.uniform3fv(u.sun, sun); gl.uniform4fv(u.floorAt, floorAt); gl.uniform1i(u.bones, 0); gl.uniform1i(u.skin, 1);
    gl.uniform1f(u.gain, j.shot.gain ?? 1); gl.uniform1f(u.gamma, j.shot.gamma ?? 1.6); gl.uniform1f(u.rim, j.shot.rim ?? .5); gl.uniform1f(u.holes, j.shot.holes ?? 0);
    if (!j.at) gl.clear(gl.DEPTH_BUFFER_BIT);
    for (const end = Math.min(j.moments, j.at + count); j.at < end; j.at++) {
      gl.uniform1i(u.moment, j.at);
      for (const flat of [true, false]) {
        if (flat && j.shot.pool === 0) continue; gl.uniform1i(u.flat_, flat); flat ? gl.disable(gl.DEPTH_TEST) : gl.enable(gl.DEPTH_TEST);
        for (const { animal: a, at = [0, 0, 0], turn = 0, size = 1, late = 0 } of j.actors) {
          const t = (turn - 90) * Math.PI / 180, c = Math.cos(t) * size, s = Math.sin(t) * size; // the models look along -y, and walk to the left when `turn` is 0
          gl.uniformMatrix4fv(u.place, false, [c, s, 0, 0, -s, c, 0, 0, 0, 0, size, 0, ...at, 1]);
          gl.uniform1f(u.time, (j.at / j.moments + late) % 1); gl.uniform1f(u.frames, a.frames); gl.uniform1f(u.size, a.scale); gl.bindVertexArray(a.vao); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, a.paint); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.bones);
          gl.drawElements(gl.TRIANGLES, a.i, a.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
        }
      }
    }
    gl.colorMask(true, true, true, true); this.ways[j.ink] = j.way; gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null); if (j.at >= j.moments) this.job = null; return true;
  }
  // angle in eighths of a turn, slide in pitches, edge: how far the bars reach over the paper, in pixels from the middle.
  // Half of the dots are inked, so the paper is twice `paper` divided by the sum of the inks: whatever the inks are, the eye takes it for white.
  show({ angle, slide, slit, inks, through, edge, paper, haze, dim = 1, steel = .0016 }) {
    const gl = this.gl, f = angle - Math.floor(angle), a = angle * Math.PI / 4, c = Math.cos(a), s = Math.sin(a), way = Math.floor(angle), A = this.pitchAt(way & 7), B = this.pitchAt((way + 1) & 7);
    const foot = 1 / (Math.abs(c) + Math.abs(s)), pitch = A.columns * A.step * (1 - f) + B.columns * B.step * f; this.pitch = pitch;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.none); gl.viewport(0, 0, this.w, this.h); gl.activeTexture(gl.TEXTURE0);
    { const { p, u } = this.look; gl.bindFramebuffer(gl.FRAMEBUFFER, this.glass); gl.useProgram(p); gl.bindTexture(gl.TEXTURE_2D, this.sheet); gl.uniform1i(u.sheet, 0); gl.uniform2i(u.middle, ...this.middle); gl.uniform3iv(u.ways, this.ways); gl.uniform1f(u.steel, steel); gl.uniform2f(u.across, c, s); gl.uniform2f(u.size, this.w, this.h);
      gl.uniform1f(u.pitch, pitch); gl.uniform1f(u.slit, slit * pitch); gl.uniform1f(u.slide, slide); gl.uniform1f(u.foot, foot); gl.uniform1f(u.edge, edge); gl.uniform1f(u.frame, pitch * 3); gl.uniform1f(u.dim, dim); gl.uniform3fv(u.paper, [0, 1, 2].map(i => 2 * paper * [1.04, 1, .93][i] / (inks[0][i] + inks[1][i] + inks[2][i]))); gl.uniform3fv(u.inks, inks.flat()); gl.uniform3fv(u.through, through); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    { const { p, u } = this.spill; gl.bindFramebuffer(gl.FRAMEBUFFER, this.mist); gl.viewport(0, 0, ...this.small); gl.bindTexture(gl.TEXTURE_2D, this.seen); gl.generateMipmap(gl.TEXTURE_2D); gl.useProgram(p); gl.uniform1i(u.seen, 0); gl.uniform2f(u.small, ...this.small); gl.uniform1f(u.level, this.level); gl.uniform1f(u.wide, pitch * .8); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    { const { p, u } = this.glow; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); gl.useProgram(p); gl.uniform1i(u.seen, 0); gl.uniform1i(u.spill, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.fog); gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE0); gl.uniform2f(u.size, this.w, this.h); gl.uniform1f(u.haze, haze); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  }
}
