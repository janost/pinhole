// WebGL 2 helpers.
export function start(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  gl.floats = !!gl.getExtension('EXT_color_buffer_float'); gl.later = gl.getExtension('KHR_parallel_shader_compile'); gl.getExtension('OES_texture_float_linear');
  return gl;
}

// Compiles every program at once. ready() is true when the driver has finished, so nothing blocks.
export function programs(gl, list) {
  const made = {}, wait = [];
  for (const [name, [vs, fs]] of Object.entries(list)) {
    const p = gl.createProgram(), shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; });
    gl.linkProgram(p); wait.push([name, p, shaders]);
  }
  return {
    ready: () => !gl.later || wait.every(([, p]) => gl.getProgramParameter(p, gl.later.COMPLETION_STATUS_KHR)),
    finish() {
      for (const [name, p, shaders] of wait) {
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + (shaders.map(s => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(p)));
        const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); let unit = 0;
        gl.useProgram(p);
        for (let i = 0; i < n; i++) {
          const { name: full, type } = gl.getActiveUniform(p, i), key = full.replace('[0]', ''), at = gl.getUniformLocation(p, full);
          u[key] = { [gl.FLOAT]: v => v.length ? gl.uniform1fv(at, v) : gl.uniform1f(at, v), [gl.FLOAT_VEC2]: v => gl.uniform2fv(at, v), [gl.FLOAT_VEC3]: v => gl.uniform3fv(at, v), [gl.FLOAT_VEC4]: v => gl.uniform4fv(at, v), [gl.INT]: v => gl.uniform1i(at, v), [gl.FLOAT_MAT4]: v => gl.uniformMatrix4fv(at, false, v) }[type];
          if (type === gl.SAMPLER_2D) { const mine = unit++; gl.uniform1i(at, mine); u[key] = tex => { gl.activeTexture(gl.TEXTURE0 + mine); gl.bindTexture(gl.TEXTURE_2D, tex.tex || tex); }; }
        }
        // use({ name: value }) sets what the shader has and ignores the rest
        made[name] = { p, use(...sets) { gl.useProgram(p); for (const set of sets) for (const k in set) u[k]?.(set[k]); return this; }, set(k, v) { u[k]?.(v); } };
      }
      return made;
    },
  };
}

export function texture(gl, w, h, format, { filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, data = null, mips = false } = {}) {
  const tex = gl.createTexture(), [internal, layout, type] = format;
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, layout, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  if (mips && data) gl.generateMipmap(gl.TEXTURE_2D);
  return tex;
}
export function target(gl, w, h, format, options) {
  const tex = texture(gl, w, h, format, options), fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fbo, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); } };
}
// colour and depth with several samples, to be resolved into a target
export function manySamples(gl, w, h, format, samples) {
  const fbo = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
  gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
  return { fbo, w, h, free() { gl.deleteFramebuffer(fbo); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); } };
}

export const buffer = (gl, data, kind = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
// attributes: [location, buffer, size, stride in floats, offset in floats, per instance?]
export function layout(gl, attributes, index) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  for (const [at, buf, size, stride, offset, each] of attributes) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, offset * 4); if (each) gl.vertexAttribDivisor(at, 1); }
  if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  gl.bindVertexArray(null); return vao;
}
