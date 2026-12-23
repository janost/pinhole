// Thin WebGL2 wrapper: programs, meshes, render targets.
export let gl;
export const caps = { hdr: false, float: false, linear32: false, samples: 4 };

export function initGL(canvas) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return false;
  caps.float = !!gl.getExtension('EXT_color_buffer_float'); caps.hdr = caps.float || !!gl.getExtension('EXT_color_buffer_half_float');
  caps.linear32 = !!gl.getExtension('OES_texture_float_linear');
  caps.samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  gl.getExtension('EXT_texture_filter_anisotropic');
  return caps.hdr;
}

const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;precision highp samplerCube;\n';
const pending = [];
export function program(name, vs, fs, tf) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const o = gl.createShader(t); gl.shaderSource(o, HEAD + s); gl.compileShader(o); gl.attachShader(p, o); p['s' + t] = [o, s];
  }
  gl.linkProgram(p);
  const P = { name, p, u: {}, n: 1 };
  pending.push(P);
  return P;
}
// Shaders compile in parallel; ask for errors and uniforms only once all are queued.
export function finishPrograms() {
  for (const P of pending.splice(0)) {
    if (!gl.getProgramParameter(P.p, gl.LINK_STATUS)) {
      let log = '';
      for (const t of [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER]) { const [o, s] = P.p['s' + t]; const l = gl.getShaderInfoLog(o); if (l) { const m = /0:(\d+)/.exec(l); const n = m ? +m[1] : 0; log += l + '\n' + (HEAD + s).split('\n').slice(Math.max(0, n - 3), n + 1).join('\n'); } }
      throw new Error(P.name + ': ' + (log || gl.getProgramInfoLog(P.p)));
    }
    const n = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS);
    let unit = 0;
    gl.useProgram(P.p);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(P.p, i), k = a.name.replace('[0]', ''), loc = gl.getUniformLocation(P.p, a.name);
      const e = P.u[k] = { loc, type: a.type, size: a.size };
      if ([gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW].includes(a.type)) { e.unit = unit; gl.uniform1i(loc, unit++); }
    }
  }
}
let cur = null;
export function use(P, vals) { gl.useProgram(P.p); cur = P; if (vals) set(vals); return P; }
// Sets uniforms by name on the current program. Names the shader does not use are ignored.
export function set(vals) {
  for (const k in vals) {
    const e = cur.u[k], v = vals[k];
    if (!e || v == null) continue;
    switch (e.type) {
      case gl.FLOAT: e.size > 1 ? gl.uniform1fv(e.loc, v) : gl.uniform1f(e.loc, v); break;
      case gl.INT: case gl.BOOL: gl.uniform1i(e.loc, v); break;
      case gl.FLOAT_VEC2: gl.uniform2fv(e.loc, v); break;
      case gl.FLOAT_VEC3: gl.uniform3fv(e.loc, v); break;
      case gl.FLOAT_VEC4: gl.uniform4fv(e.loc, v); break;
      case gl.FLOAT_MAT3: gl.uniformMatrix3fv(e.loc, false, v); break;
      case gl.FLOAT_MAT4: gl.uniformMatrix4fv(e.loc, false, v); break;
      default: gl.activeTexture(gl.TEXTURE0 + e.unit); gl.bindTexture(e.type === gl.SAMPLER_CUBE ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D, v.tex || v);
    }
  }
}

// attrs: { name: [data, size, type?, normalized?, divisor?] } in location order given by LOC.
export const LOC = { aPos: 0, aNor: 1, aCol: 2, aMat: 3, aRoot: 4, aDir: 5, aTint: 6, aAux: 7 };
export function mesh(attrs, index, mode) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  let count = 0, inst = 0;
  for (const k in attrs) {
    const [data, size, norm = false, div = 0] = attrs[k];
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const T = data instanceof Float32Array ? gl.FLOAT : data instanceof Int16Array ? gl.SHORT : data instanceof Uint16Array ? gl.UNSIGNED_SHORT : data instanceof Int8Array ? gl.BYTE : gl.UNSIGNED_BYTE;
    gl.enableVertexAttribArray(LOC[k]);
    if (k === 'aMat') gl.vertexAttribIPointer(LOC[k], size, T, 0, 0); else gl.vertexAttribPointer(LOC[k], size, T, norm, 0, 0);
    if (div) { gl.vertexAttribDivisor(LOC[k], div); inst = data.length / size; } else count = data.length / size;
  }
  let itype = 0;
  if (index) { const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); count = index.length; itype = index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; }
  gl.bindVertexArray(null);
  return { vao, count, inst, itype, mode: mode ?? gl.TRIANGLES };
}
export function draw(m, inst = m.inst) {
  gl.bindVertexArray(m.vao);
  if (m.itype) inst ? gl.drawElementsInstanced(m.mode, m.count, m.itype, 0, inst) : gl.drawElements(m.mode, m.count, m.itype, 0);
  else inst ? gl.drawArraysInstanced(m.mode, 0, m.count, inst) : gl.drawArrays(m.mode, 0, m.count);
}
let tri;
export function screen() { tri ||= mesh({ aPos: [new Float32Array([-1, -1, 3, -1, -1, 3]), 2] }); draw(tri); }
export const SCREEN_VS = 'layout(location=0) in vec2 aPos;out vec2 vUv;void main(){vUv=aPos*.5+.5;gl_Position=vec4(aPos,1,1);}';

const FMT = () => ({
  rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], half: [gl.RGBA16F, gl.RGBA, gl.FLOAT], r11f: caps.float ? [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT] : [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
  rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], r32f: [gl.R32F, gl.RED, gl.FLOAT], d24: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], d32: [gl.DEPTH_COMPONENT32F, gl.DEPTH_COMPONENT, gl.FLOAT] });
export function texture(w, h, fmt = 'rgba8', data = null, { filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, mip = false } = {}) {
  const [i, f, t] = FMT()[fmt], tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  if (mip && data) gl.generateMipmap(gl.TEXTURE_2D);
  return { tex, w, h };
}
export function target(w, h, fmt = 'rgba16f', opt = {}) {
  const t = texture(w, h, fmt, null, opt); t.fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  return t;
}
export function shadowTarget(n) {
  const t = texture(n, n, 'd24', null, { filter: gl.LINEAR });
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  t.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.tex, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  return t;
}
// Multisampled colour and depth that resolves into a texture.
export function msTarget(w, h, fmt = 'rgba16f') {
  const t = target(w, h, fmt); t.ms = gl.createFramebuffer(); t.rb = [gl.createRenderbuffer(), gl.createRenderbuffer()];
  gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb[0]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, caps.samples, FMT()[fmt][0], w, h);
  gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb[1]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, caps.samples, gl.DEPTH_COMPONENT32F, w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.ms);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, t.rb[0]); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.rb[1]);
  return t;
}
export function resolve(t, x0 = 0, y0 = 0, x1 = t.w, y1 = t.h) {
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.fb);
  gl.disable(gl.SCISSOR_TEST);
  gl.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, gl.COLOR_BUFFER_BIT, gl.NEAREST);
}
export function free(t) { if (!t) return; gl.deleteTexture(t.tex); if (t.fb) gl.deleteFramebuffer(t.fb); if (t.ms) { gl.deleteFramebuffer(t.ms); t.rb.forEach(r => gl.deleteRenderbuffer(r)); } }
export function bind(t, ms = false) { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? (ms ? t.ms : t.fb) : null); if (t) gl.viewport(0, 0, t.w, t.h); }
