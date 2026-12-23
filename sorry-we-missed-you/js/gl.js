// WebGL2 helpers: programs whose uniforms are set by name from a plain object, textures, targets, and a little matrix maths.
export const canvas = document.getElementById('c');
export const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
export const HDR = !!gl && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
gl?.getExtension('OES_texture_float_linear');

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DShadow;
`;
export const FULL = `out vec2 vUV; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUV=p; gl_Position=vec4(p*2.-1.,0,1); }`;

function shader(type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, HEAD + src); gl.compileShader(s);
  return s;
}
// Compiles without waiting. Errors surface the first time the program is used.
export function program(vs, fs, attribs = {}) {
  const p = gl.createProgram(), v = shader(gl.VERTEX_SHADER, vs), f = shader(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, v); gl.attachShader(p, f);
  for (const k in attribs) gl.bindAttribLocation(p, attribs[k], k);
  gl.linkProgram(p);
  return { p, v, f, u: null };
}
function reflect(P) {
  if (!gl.getProgramParameter(P.p, gl.LINK_STATUS))
    throw new Error((gl.getShaderInfoLog(P.v) || '') + (gl.getShaderInfoLog(P.f) || '') + (gl.getProgramInfoLog(P.p) || ''));
  P.u = {}; let unit = 0; gl.useProgram(P.p);
  for (let i = 0, n = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS); i < n; i++) {
    const a = gl.getActiveUniform(P.p, i), name = a.name.replace('[0]', ''), loc = gl.getUniformLocation(P.p, a.name);
    const u = { loc, type: a.type, size: a.size };
    if ([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_2D_SHADOW].includes(a.type)) { u.unit = unit++; gl.uniform1i(loc, u.unit); }
    P.u[name] = u;
  }
}
export const ready = P => { reflect(P); return P; };
export function use(P, vals) {
  if (!P.u) reflect(P);
  gl.useProgram(P.p); set(P, vals);
}
export function set(P, vals) {
  for (const k in vals) {
    const u = P.u[k], v = vals[k]; if (!u) continue;
    switch (u.type) {
      case gl.FLOAT: u.size > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
      case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
      case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
      case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
      case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v); break;
      case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
      default: gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(v.target || gl.TEXTURE_2D, v.t || v);
    }
  }
}
const empty = gl?.createVertexArray();
export function fullscreen() { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }

const FMT = () => fmts ||= (() => {
  const f = {
    rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT],
    r11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT], depth: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT],
  };
  // What can be drawn to differs between machines. Anything that can't falls back to half floats.
  const can = i => { const t = gl.createTexture(), b = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, i, 4, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(b); gl.deleteTexture(t); return ok; };
  if (!can(gl.R11F_G11F_B10F)) f.r11 = f.rgba16f; f.sum = can(gl.RGBA32F) ? f.rgba32f : f.rgba16f; return f;
})(); let fmts = null;
export function texture(w, h, fmt, { data = null, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, mips = false, compare = false } = {}) {
  const t = gl.createTexture(), [i, f, ty] = FMT()[fmt];
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, i, w, h);
  if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, f, ty, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  if (compare) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  return { t, w, h, mips };
}
export const mipmap = T => { gl.bindTexture(gl.TEXTURE_2D, T.t); gl.generateMipmap(gl.TEXTURE_2D); };
const complete = () => { const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (s !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer ' + s); };
// A render target. With samples > 0 it draws to multisampled buffers, and resolve() copies them to .tex.
export function target(w, h, fmt, { depth = false, samples = 0, ...o } = {}) {
  const tex = texture(w, h, fmt, o), fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.t, 0);
  const R = { tex, w, h, fb, draw: fb }, bufs = [];
  const rb = (format, at, s) => { const b = gl.createRenderbuffer(); bufs.push(b); gl.bindRenderbuffer(gl.RENDERBUFFER, b); s ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, format, w, h) : gl.renderbufferStorage(gl.RENDERBUFFER, format, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); };
  if (samples) {
    complete(); R.draw = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, R.draw);
    samples = Math.min(samples, gl.getInternalformatParameter(gl.RENDERBUFFER, FMT()[fmt][0], gl.SAMPLES)[0] || 0);
    rb(FMT()[fmt][0], gl.COLOR_ATTACHMENT0, samples);
  }
  if (depth) rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, samples);
  complete();
  R.resolve = () => {
    if (!samples) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.draw); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.fb);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, depth ? [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT] : [gl.COLOR_ATTACHMENT0]);
  };
  R.free = () => { gl.deleteTexture(tex.t); gl.deleteFramebuffer(fb); if (R.draw !== fb) gl.deleteFramebuffer(R.draw); bufs.forEach(b => gl.deleteRenderbuffer(b)); };
  return R;
}
export function bind(R) { gl.bindFramebuffer(gl.FRAMEBUFFER, R ? R.draw : null); R ? gl.viewport(0, 0, R.w, R.h) : gl.viewport(0, 0, canvas.width, canvas.height); }

// ---- maths, column-major
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => add(a, b, -1);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
export function view(eye, f, up = [0, 1, 0]) {
  f = norm(f); const s = norm(cross(f, up)), u = cross(s, f);
  return new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, eye), -dot(u, eye), dot(f, eye), 1]);
}
// Off-centre frustum given by the tangents of its four edges.
export function frustum(l, r, b, t, n, f) { return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, (r + l) / (r - l), (t + b) / (t - b), -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]); }
export function ortho(l, r, b, t, n, f) { return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]); }
// Move, turn about y, then scale.
export function place(x, y, z, ry = 0, s = 1, rx = 0) {
  const c = Math.cos(ry), n = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
  return new Float32Array([c * s, 0, -n * s, 0, n * sx * s, cx * s, c * sx * s, 0, n * cx * s, -sx * s, c * cx * s, 0, x, y, z, 1]);
}
export const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(v => (v / 255) ** 2.2); };
