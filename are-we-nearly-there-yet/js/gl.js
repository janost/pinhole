// The few WebGL2 helpers the piece needs.
export let gl;

export function init(canvas) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  gl.getExtension('KHR_parallel_shader_compile');
  gl.bindVertexArray(gl.createVertexArray());
  return gl;
}

export const QUAD = `#version 300 es
void main() { gl_Position = vec4(vec2[3](vec2(-1), vec2(3, -1), vec2(-1, 3))[gl_VertexID], 0, 1); }`;

const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;\n';

/** Starts compiling a program. It is checked and its uniforms are looked up the first time it is used. */
export function program(fs, vs = QUAD) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src.startsWith('#version') ? src : HEAD + src);
    gl.compileShader(s); gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  return { p, u: null };
}

export function ready(prog) {
  const ext = gl.getExtension('KHR_parallel_shader_compile');
  return !ext || gl.getProgramParameter(prog.p, ext.COMPLETION_STATUS_KHR);
}

export function use(prog, uniforms = {}) {
  const { p } = prog;
  if (!prog.u) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = [gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s))].filter(Boolean).join('\n');
      throw new Error('shader: ' + log);
    }
    prog.u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const a = gl.getActiveUniform(p, i), name = a.name.replace('[0]', '');
      prog.u[name] = { loc: gl.getUniformLocation(p, a.name), type: a.type, size: a.size };
    }
  }
  gl.useProgram(p);
  let unit = 0;
  for (const name in prog.u) {
    const { loc, type, size } = prog.u[name], v = uniforms[name];
    if (v === undefined) continue;
    if (type === gl.FLOAT) size > 1 ? gl.uniform1fv(loc, v) : gl.uniform1f(loc, v);
    else if (type === gl.INT) size > 1 ? gl.uniform1iv(loc, v) : gl.uniform1i(loc, v);
    else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, v);
    else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, v);
    else if (type === gl.FLOAT_VEC4) gl.uniform4fv(loc, v);
    else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(loc, false, v);
    else {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(v.target, v.tex);
      gl.uniform1i(loc, unit++);
    }
  }
}

const FORMATS = () => ({
  rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT],
  rg32f: [gl.RG32F, gl.RG, gl.FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], r11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT],
});

export function texture(w, h, format, { filter = 'LINEAR', layers = 0, data = null } = {}) {
  const [internal, fmt, type] = FORMATS()[format], target = layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(target, tex);
  if (layers) gl.texStorage3D(target, 1, internal, w, h, layers);
  else { gl.texStorage2D(target, 1, internal, w, h); if (data) gl.texSubImage2D(target, 0, 0, 0, w, h, fmt, type, data); }
  for (const k of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(target, gl['TEXTURE_' + k], gl[filter]);
  for (const k of ['WRAP_S', 'WRAP_T']) gl.texParameteri(target, gl['TEXTURE_' + k], gl.CLAMP_TO_EDGE);
  return { tex, target, w, h, layers, fmt, type };
}

export const drop = t => t && gl.deleteTexture(t.tex);

/** A framebuffer over textures. Give [texture, layer] for one layer of an array. */
export function target(...list) {
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const at = list.map((t, i) => {
    const a = gl.COLOR_ATTACHMENT0 + i;
    if (Array.isArray(t)) gl.framebufferTextureLayer(gl.FRAMEBUFFER, a, t[0].tex, 0, t[1]);
    else gl.framebufferTexture2D(gl.FRAMEBUFFER, a, gl.TEXTURE_2D, t.tex, 0);
    return a;
  });
  gl.drawBuffers(at);
  const t = Array.isArray(list[0]) ? list[0][0] : list[0];
  return { fbo, w: t.w, h: t.h };
}

export function into(t, w, h) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
  gl.viewport(0, 0, t ? t.w : w, t ? t.h : h);
}

export const quad = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
