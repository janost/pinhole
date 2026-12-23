// The few WebGL2 helpers the piece needs.
export let gl;
export function init(canvas) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
  gl.getExtension('KHR_parallel_shader_compile'); gl.getExtension('OES_texture_float_linear');
  return gl;
}
const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;\n';
export const QUAD = 'out vec2 uv; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); uv = p; gl_Position = vec4(p * 2. - 1., 1, 1); }';

/** Starts compiling. Errors and uniforms are looked up on first use, so the driver can work in the background. */
export function program(fs, vs = QUAD, attribs = []) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, HEAD + src); gl.compileShader(s); gl.attachShader(p, s); }
  attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
  gl.linkProgram(p);
  return { p, u: null };
}
export function ready(prog) { const ext = gl.getExtension('KHR_parallel_shader_compile'); return !ext || gl.isContextLost() || gl.getProgramParameter(prog.p, ext.COMPLETION_STATUS_KHR); }
export function use(prog, uniforms = {}) {
  const { p } = prog;
  if (!prog.u) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error([gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s))].filter(Boolean).join('\n'));
    prog.u = {}; let unit = 0;
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const a = gl.getActiveUniform(p, i), tex = a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_2D_SHADOW; prog.u[a.name.replace('[0]', '')] = { loc: gl.getUniformLocation(p, a.name), type: a.type, size: a.size, unit: tex ? unit++ : -1 }; }
  }
  gl.useProgram(p); set(prog, uniforms);
}
export function set(prog, uniforms) {
  for (const name in uniforms) {
    const u = prog.u[name], v = uniforms[name]; if (!u) continue;
    if (u.unit >= 0) { gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); gl.uniform1i(u.loc, u.unit); }
    else if (u.type === gl.FLOAT) u.size > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v);
    else if (u.type === gl.INT) gl.uniform1i(u.loc, v);
    else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.loc, v);
    else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.loc, v);
    else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.loc, v);
    else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.loc, false, v);
  }
}
export function texture(w, h, internal, format, type, { filter = gl.LINEAR, data = null, wrap = gl.CLAMP_TO_EDGE } = {}) {
  const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h);
  if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return { tex, w, h };
}
export function target(tex, depth) {
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  if (tex) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.tex, 0);
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.tex, 0);
  const { w, h } = tex || depth; return { fb, tex, depth, w, h };
}
export function into(t, w = t ? t.w : gl.drawingBufferWidth, h = t ? t.h : gl.drawingBufferHeight) { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, w, h); }
export const quad = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
export function free(...targets) { for (const t of targets) if (t) { if (t.fb) gl.deleteFramebuffer(t.fb); for (const x of [t.tex, t.depth]) if (x) gl.deleteTexture(x.tex); if (t.rb) t.rb.forEach(r => gl.deleteRenderbuffer(r)); } }
