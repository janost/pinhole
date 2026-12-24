// Small WebGL 2 helpers. Programs are linked without waiting, so the page stays responsive while the driver compiles.
export let gl = null;
let parallel = null;

export function start(canvas) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return false;
  parallel = gl.getExtension('KHR_parallel_shader_compile');
  return true;
}

const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n';
const FULL = HEAD + 'void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }';

/** Starts compiling; `await ready(p)` before the first use, then p.u holds the uniform locations. */
export function program(frag, vert) {
  const p = { id: gl.createProgram(), u: {} }, add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p.id, s); return s; };
  p.parts = [add(gl.VERTEX_SHADER, vert ? HEAD + vert : FULL), add(gl.FRAGMENT_SHADER, HEAD + frag)]; gl.linkProgram(p.id); return p;
}
export async function ready(p) {
  while (parallel && !gl.isContextLost() && !gl.getProgramParameter(p.id, parallel.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 12));
  if (!gl.getProgramParameter(p.id, gl.LINK_STATUS)) throw new Error(p.parts.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p.id));
  for (let i = gl.getProgramParameter(p.id, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p.id, i).name; p.u[n.replace('[0]', '')] = gl.getUniformLocation(p.id, n); }
  return p;
}

export function texture(w, h, internal, format, type, data = null, filter = gl.NEAREST) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  return t;
}
/** A texture that can be drawn into. */
export function target(w, h, internal, format, type, filter, depth = false) {
  const t = { w, h, tex: texture(w, h, internal, format, type, null, filter), fb: gl.createFramebuffer() };
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  if (depth) { t.rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.rb); }
  return t;
}
export function drop(t) { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); if (t.rb) gl.deleteRenderbuffer(t.rb); } }

/** Binds a program, its output and its textures ({ name: texture }), leaving the uniforms and the draw to the caller. */
export function pass(p, to, textures = {}) {
  gl.useProgram(p.id); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, to ? to.w : gl.drawingBufferWidth, to ? to.h : gl.drawingBufferHeight);
  let i = 0; for (const n in textures) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, textures[n]); gl.uniform1i(p.u[n], i++); }
  return p.u;
}
export const fill = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
