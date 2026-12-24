// The wave. One picture is a complex number per grid cell (how much, and at what phase). Each frame it is taken apart into plane waves with a fast
// Fourier transform, every plane wave is turned by the angle Schrödinger's equation gives it after the time asked for, and it is put together again.
const VERT = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const float TAU = 6.283185307179586;
vec2 mul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 turn(float t) { return vec2(cos(TAU * t), sin(TAU * t)); }
`;

// The picture as a wave: tone becomes amplitude, colour becomes phase. Two pictures at once, while one is being swapped for the other.
const SOURCE = HEAD + `
uniform vec2 grid, box;             // cells; window size in window heights
uniform sampler2D front0, back0, front1, back1;
uniform vec4 size[2];               // width and height of the picture, width and height of the coloured panel behind it (0: none)
uniform vec4 hue[2];                // phase per unit of red, green, blue, and a constant, in turns
uniform vec4 how[2];                // movement, weight, phase of the panel, 1 if red is the phase and green the amplitude
uniform float tone[16];             // amplitude for eight steps of lightness, for each picture
uniform float beat;
out vec4 o;
float pulse(float t, float w) { t = fract(t); return smoothstep(0., w * .5, t) * (1. - smoothstep(w * .5, w, t)); }
vec2 one(sampler2D front, sampler2D back, int i, vec2 p) {
  int move = int(how[i].x + .5); vec2 u = p / size[i].xy; float gain = 1., side = 1.; // u is -.5 to .5, up is positive
  if (move == 1) { float c = 1. - .74 * max(pulse(beat * .5, .42), pulse(beat * .5 + .56, .42)) * step(.25, fract(beat * .125 + .06)); u.x /= c; u.y -= .03 * sin(beat * TAU * .25); gain = mix(.86, 1., c); }
  if (move == 2) { u /= .985; }
  if (move == 3) { float a = beat * .5, c = cos(TAU * .5 * (floor(a) + smoothstep(.25, .95, fract(a)))); side = sign(c + 1e-5); u.x /= max(abs(c), .02); }
  if (move == 4) { float h = u.y + .5; u.x -= .11 * h * h * sin(beat * TAU * .125) + .02 * h * sin(beat * TAU * .25 + 1.); }
  if (move == 5) { float h = u.x + .5; u.y -= (.03 + .16 * h * h) * sin(TAU * (h * .9 - beat * .5)); }
  if (move == 6) { float w = smoothstep(.0, .5, u.x) * smoothstep(-.1, .2, u.y); u.y += w * (.10 * sin(beat * TAU * .25) - .02); u.x += w * .05 * cos(beat * TAU * .25); u.x += .012 * smoothstep(.0, -.2, u.y) * smoothstep(-.42, -.3, u.y) * sin(u.y * 60. + beat * TAU); }
  if (move == 7) { float a = .10 * sin(beat * TAU * .25) - .03, k = size[i].x / size[i].y; vec2 c = vec2(.16 * k, -.46), q = vec2(u.x * k, u.y) - c; q = vec2(q.x * cos(a) + q.y * sin(a), q.y * cos(a) - q.x * sin(a)); u = (q + c) / vec2(k, 1.); }
  if (move == 8) { float h = u.y + .5, neck = smoothstep(.1, -.25, u.x) * smoothstep(.62, .2, h); u.x -= .035 * h * sin(beat * TAU * .125); u.y -= neck * .05 * (.5 + .5 * sin(beat * TAU * .25)); }
  if (move == 9) { float b = exp(-5. * fract(beat)); u *= 1. - .035 * b; }
  vec2 q = vec2(u.x + .5, .5 - u.y), g = max(abs(dFdx(p)), abs(dFdy(p))) / size[i].xy;
  vec4 c = side > 0. ? texture(front, q) : texture(back, q);
  vec2 e = clamp((.5 - abs(u)) / g + .5, 0., 1.); c *= e.x * e.y; float al = c.a; vec3 rgb = c.rgb / max(al, 1e-3);
  float l = dot(rgb, vec3(.3, .59, .11)) * 6.999, a = mix(tone[i * 8 + int(l)], tone[i * 8 + int(l) + 1], fract(l)), h = dot(rgb, hue[i].rgb);
  if (how[i].w > .5) { a = rgb.g * 1.7; h = rgb.r; }
  if (move == 2) { float r = sqrt(max(.25 - u.y * u.y, 0.)), m = sin(TAU * beat / 40. + .7), k = r * (abs(m) * 1.55 - 1.); float lit = smoothstep(-.02, .02, (m < 0. ? u.x : -u.x) - k); a = mix(.3 + .16 * a, a, lit); }
  vec2 w = al * a * gain * turn(h + hue[i].a);
  if (size[i].z > 0.) { vec2 s = clamp((size[i].zw * .5 - abs(p)) / (box / grid) + .5, 0., 1.); w += (1. - al) * s.x * s.y * .8 * turn(how[i].z); }
  return w * how[i].y;
}
void main() {
  vec2 x = gl_FragCoord.xy / grid - .5, w = vec2(0.);
  if (how[0].y > 0.) w += one(front0, back0, 0, x * box);
  if (how[1].y > 0.) w += one(front1, back1, 1, x * box);
  o = vec4(mul(w, turn(-.5 * (x.x + x.y))), 0., 1.);
}`;

// One pass of the Fourier transform (Stockham), RADIX cells at a time. With TIME it first turns every plane wave by its own angle.
// The angle is counted in whole numbers modulo one turn, so that "a third" is a third exactly.
const PASS = HEAD + `
uniform sampler2D src; uniform ivec2 axis; uniform int count, done; uniform float sign_, gain;
#ifdef TIME
uniform uvec2 time; uniform ivec2 grid; uniform vec2 shutter;
vec2 look(ivec2 p) {
  ivec2 n = p - grid * ivec2(greaterThanEqual(p * 2, grid)); uvec2 e = uvec2((n * n + n) / 2); vec2 b = vec2(n) + .5; b *= b * shutter;
  return mul(texelFetch(src, p, 0).xy, turn(-float(e.x * time.x + e.y * time.y) / 4294967296.)) * exp(-min(dot(b, b), 40.));
}
#else
vec2 look(ivec2 p) { return texelFetch(src, p, 0).xy; }
#endif
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); int i = p.x * axis.x + p.y * axis.y, span = done * RADIX, step_ = count / RADIX;
  int j = (i / span) * done + i % done; ivec2 at = p * axis.yx + j * axis;
  vec2 w = turn(sign_ * float(i % span) / float(span)), s = look(at + (RADIX - 1) * step_ * axis);
  for (int k = RADIX - 2; k >= 0; k--) s = mul(s, w) + look(at + k * step_ * axis);
  o = vec4(s * gain, 0., 1.);
}`;

// How strongly the wave is concentrated: the sums of |w|^2 and |w|^4 over a tile. Mipmaps do the rest.
const WEIGH = HEAD + `
uniform sampler2D src; uniform ivec2 tile; out vec4 o;
void main() { vec2 s = vec2(0.); ivec2 p = ivec2(gl_FragCoord.xy) * tile;
  for (int y = 0; y < tile.y; y += 2) for (int x = 0; x < tile.x; x += 2) { vec2 w = texelFetch(src, p + ivec2(x + (y / 2 & 1), y), 0).xy; float a = dot(w, w); s += vec2(a, a * a); }
  o = vec4(s / float(tile.x * tile.y / 4), 0., 1.); }`;

// The print. Phase picks one of six inks, amplitude picks paper, black, ink with black dots in it, ink, a light tint or white.
const PRINT = HEAD + `
uniform sampler2D wave, before, after; uniform vec2 grid, view; uniform vec3 ink[6], paper, key, light; uniform float flow, dot_; out vec4 o;
vec2 at(vec2 p) { // Catmull-Rom in nine reads
  vec2 c = floor(p - .5) + .5, f = p - c, a = f * (-.5 + f * (1. - .5 * f)), b = 1. + f * f * (-2.5 + 1.5 * f), d = f * (.5 + f * (2. - 1.5 * f)), e = f * f * (-.5 + .5 * f);
  vec2 m = b + d, r0 = (c - 1.) / grid, r1 = (c + d / m) / grid, r2 = (c + 2.) / grid;
  #define T(x, y) textureLod(wave, vec2(x, y), 0.).xy
  return (T(r0.x, r0.y) * a.x + T(r1.x, r0.y) * m.x + T(r2.x, r0.y) * e.x) * a.y + (T(r0.x, r1.y) * a.x + T(r1.x, r1.y) * m.x + T(r2.x, r1.y) * e.x) * m.y + (T(r0.x, r2.y) * a.x + T(r1.x, r2.y) * m.x + T(r2.x, r2.y) * e.x) * e.y;
}
float over(float a, float t, float g) { return clamp((a - t) / g + .5, 0., 1.); }
void main() {
  vec2 q = gl_FragCoord.xy / view, m0 = textureLod(before, vec2(.5), 20.).xy, m1 = textureLod(after, vec2(.5), 20.).xy;
  float full = sqrt((m0.y / max(m0.x, 1e-9)) / max(m1.y / max(m1.x, 1e-9), 1e-9));
  vec2 w = at(q * grid) * full, dx = dFdx(w), dy = dFdy(w); float a = length(w), g = max(length(vec2(dot(w, dx), dot(w, dy))) / max(a, 1e-4), 1e-4);
  float h = fract(atan(w.y, w.x) / TAU + .5 * (q.x + q.y - 1.) + flow) * 6., dh = max((abs(w.x * dx.y - w.y * dx.x) + abs(w.x * dy.y - w.y * dy.x)) / max(a * a, 1e-5) * 6. / TAU, 1e-3);
  int k = int(h) % 6; float f = h - floor(h); vec3 c = ink[k];
  c = f < .5 ? mix(ink[(k + 5) % 6], c, clamp(.5 + f / dh, 0., 1.)) : mix(ink[(k + 1) % 6], c, clamp(.5 + (1. - f) / dh, 0., 1.));
  vec2 s = mat2(.921, .389, -.389, .921) * gl_FragCoord.xy * TAU / dot_; float d = .5 + .25 * (cos(s.x) + cos(s.y)), t = (a - .34) / .3, dg = 2.2 / dot_ + g * 2.;
  vec3 col = mix(paper, key, over(a, .13, g));
  col = mix(col, c, over(t, d * .98, dg)); col = mix(col, c * .3 + light * .7, over(a, 1.11, g)); col = mix(col, light, over(a, 1.45, g));
  o = vec4(col, 1.);
}`;

export function makeWave(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  gl.clearColor(1, .824, .122, 1); gl.clear(gl.COLOR_BUFFER_BIT); // the first sheet of paper, while the shaders are being made
  const full = gl.getExtension('EXT_color_buffer_float'), half = full || gl.getExtension('EXT_color_buffer_half_float'); if (!half) return null;
  gl.getExtension('KHR_parallel_shader_compile');
  const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const vert = shader(gl.VERTEX_SHADER, VERT), programs = {};
  const build = (name, text) => { const p = gl.createProgram(), f = shader(gl.FRAGMENT_SHADER, text); gl.attachShader(p, vert); gl.attachShader(p, f); gl.linkProgram(p); programs[name] = { p, f, u: {} }; };
  const define = (text, d) => text.replace('precision highp float;', d + '\nprecision highp float;');
  build('source', SOURCE); build('weigh', WEIGH); build('print', PRINT);
  for (const r of [8, 16]) { build('pass' + r, define(PASS, `#define RADIX ${r}`)); build('time' + r, define(PASS, `#define RADIX ${r}\n#define TIME`)); }
  const COMPLETION = 0x91B1;
  const wave = { gl, ready: false };
  // True once every shader is there. Asks without waiting where the browser can.
  wave.check = () => {
    if (wave.ready) return true;
    for (const n in programs) if (gl.getExtension('KHR_parallel_shader_compile') && !gl.getProgramParameter(programs[n].p, COMPLETION)) return false;
    for (const n in programs) { const { p, f, u } = programs[n]; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(n + ': ' + (gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p)));
      for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a); } }
    return wave.ready = true;
  };
  gl.bindVertexArray(gl.createVertexArray());

  const target = (w, h, float, filter, mips) => {
    const t = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, mips ? 1 + Math.log2(Math.max(w, h)) : 1, float && full ? gl.RG32F : gl.RG16F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.NEAREST_MIPMAP_NEAREST : filter ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter ? gl.LINEAR : gl.NEAREST);
    for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, fb, w, h };
  };
  let W = 0, H = 0, T = null, seen = null;
  wave.resize = (w, h) => {
    if (w === W && h === H) return; if (T) for (const x of Object.values(T)) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.fb); }
    W = w; H = h; T = { source: target(w, h, true), a: target(w, h, true), b: target(w, h, true), out: target(w, h, false, true), before: target(w / 8, h / 8, false, false, true), after: target(w / 8, h / 8, false, false, true) };
  };
  const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const use = (n, to) => { const p = programs[n]; gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height); return p.u; };
  const draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  const plan = n => ({ 1024: [16, 8, 8], 512: [8, 8, 8], 256: [16, 16] })[n];

  // Picture textures. The colours are multiplied by alpha so that the edges stay clean in the small copies.
  wave.picture = (image, old) => {
    const t = old || gl.createTexture(); bind(0, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE); return t;
  };

  const weigh = (from, to) => { const u = use('weigh', to); bind(0, from.t); gl.uniform1i(u.src, 0); gl.uniform2i(u.tile, 8, 8); draw(); bind(0, to.t); gl.generateMipmap(gl.TEXTURE_2D); };
  // s: { box, beat, pics: [2 pictures], time: [x, y] as 32-bit whole numbers (one turn = 2^32), shutter: [x, y], look, flow, dot }
  wave.draw = s => {
    let u = use('source', T.source); gl.uniform2f(u.grid, W, H); gl.uniform2f(u.box, s.box[0], s.box[1]); gl.uniform1f(u.beat, s.beat);
    const size = [], hue = [], how = [], tone = [];
    s.pics.forEach((p, i) => { size.push(...p.size); hue.push(...p.hue); how.push(p.move, p.weight, p.back, p.raw ? 1 : 0); tone.push(...p.tone); bind(i * 2, p.front); bind(i * 2 + 1, p.reverse || p.front); });
    ['front0', 'back0', 'front1', 'back1'].forEach((n, i) => gl.uniform1i(u[n], i));
    gl.uniform4fv(u.size, size); gl.uniform4fv(u.hue, hue); gl.uniform4fv(u.how, how); gl.uniform1fv(u.tone, tone); draw();
    weigh(T.source, T.before);
    let from = T.source, to = T.a;
    for (const way of [-1, 1]) for (const across of [true, false]) {
      const n = across ? W : H, radices = plan(n); let done = 1;
      radices.forEach((r, i) => {
        const time = way > 0 && across && !i, last = way > 0 && !across && i === radices.length - 1, dest = last ? T.out : to;
        u = use((time ? 'time' : 'pass') + r, dest); bind(0, from.t); gl.uniform1i(u.src, 0); gl.uniform2i(u.axis, across ? 1 : 0, across ? 0 : 1); gl.uniform1i(u.count, n); gl.uniform1i(u.done, done);
        gl.uniform1f(u.sign_, way); gl.uniform1f(u.gain, i === radices.length - 1 ? 1 / Math.sqrt(n) : 1);
        if (time) { gl.uniform2ui(u.time, s.time[0] >>> 0, s.time[1] >>> 0); gl.uniform2i(u.grid, W, H); gl.uniform2f(u.shutter, s.shutter[0], s.shutter[1]); }
        draw(); done *= r; from = dest; to = dest === T.a ? T.b : T.a;
      });
    }
    weigh(T.out, T.after);
    // The ink stays wet for a moment: every print is mixed into the ones before it, or the storms would flicker faster than is safe to look at.
    let wet = s.wet; const w = canvas.width, h = canvas.height;
    if (seen?.w !== w || seen.h !== h) {
      if (seen) { gl.deleteTexture(seen.t); gl.deleteFramebuffer(seen.fb); }
      const t = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); seen = { t, fb, w, h }; wet = 0;
    }
    u = use('print', seen); bind(0, T.out.t); bind(1, T.before.t); bind(2, T.after.t); gl.uniform1i(u.wave, 0); gl.uniform1i(u.before, 1); gl.uniform1i(u.after, 2);
    gl.uniform2f(u.grid, W, H); gl.uniform2f(u.view, canvas.width, canvas.height); gl.uniform3fv(u.ink, s.look.inks); gl.uniform3fv(u.paper, s.look.paper); gl.uniform3fv(u.key, s.look.key); gl.uniform3fv(u.light, s.look.light);
    gl.uniform1f(u.flow, s.flow); gl.uniform1f(u.dot_, s.dot);
    gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, 1 - wet); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); draw(); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, seen.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  };
  return wave;
}
