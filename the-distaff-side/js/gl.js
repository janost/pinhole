// Thin WebGL2 helpers. Every texture goes to a fixed unit per draw, set through program.set({ uTex: texture }).

export function context(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  gl.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  return gl;
}

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
`;

export function program(gl, vs, fs, name = '') {
  const p = gl.createProgram(), parts = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
    const s = gl.createShader(type); gl.shaderSource(s, HEAD + src); gl.compileShader(s); gl.attachShader(p, s); return s;
  });
  gl.linkProgram(p);
  let uniforms = null;
  // The status is read on first use, so that all programs compile side by side.
  const finish = () => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      for (const s of parts) { const log = gl.getShaderInfoLog(s); if (log) throw new Error(name + ': ' + log.slice(0, 1200) + '\n' + around(gl.getShaderSource(s), log)); }
      throw new Error(name + ': ' + gl.getProgramInfoLog(p));
    }
    uniforms = {}; let unit = 0;
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const u = gl.getActiveUniform(p, i), key = u.name.replace('[0]', ''), sampler = u.type === gl.SAMPLER_2D || u.type === gl.SAMPLER_2D_SHADOW;
      uniforms[key] = { loc: gl.getUniformLocation(p, u.name), type: u.type, unit: sampler ? unit++ : -1 };
      if (sampler) { gl.useProgram(p); gl.uniform1i(uniforms[key].loc, unit - 1); }
    }
  };
  const self = {
    use() { if (!uniforms) finish(); gl.useProgram(p); return self; },
    set(values) {
      for (const key in values) {
        const u = uniforms[key], v = values[key]; if (!u || v === undefined) continue;
        if (u.unit >= 0) { gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(gl.TEXTURE_2D, v); continue; }
        switch (u.type) {
          case gl.FLOAT: v.length ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
          case gl.INT: gl.uniform1i(u.loc, v); break;
          case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
          default: throw new Error(name + ': uniform ' + key);
        }
      }
      return self;
    },
  };
  return self;
}

function around(src, log) {
  const n = +(/\d+:(\d+)/.exec(log) || [])[1]; if (!n) return '';
  return src.split('\n').slice(Math.max(0, n - 3), n + 2).map((l, i) => (Math.max(0, n - 3) + i + 1) + ' ' + l).join('\n');
}

// One triangle that covers the screen.
export const FULL = `out vec2 uv; void main(){ uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;

export function texture(gl, w, h, { internal, format, type, data = null, filter, wrap, mips = false }) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  if (mips) { gl.generateMipmap(gl.TEXTURE_2D); if (gl.aniso) gl.texParameterf(gl.TEXTURE_2D, gl.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
  return t;
}
export const floats = (gl, w, h, data) => texture(gl, w, h, { internal: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT, data, filter: gl.NEAREST, wrap: gl.CLAMP_TO_EDGE });
export function refill(gl, tex, y, w, h, data) { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, h, gl.RGBA, gl.FLOAT, data); }

export function target(gl, w, h, { internal = gl.RGBA16F, format = gl.RGBA, type = gl.HALF_FLOAT, filter = gl.LINEAR, count = 1 } = {}) {
  const fbo = gl.createFramebuffer(), tex = [];
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  for (let i = 0; i < count; i++) {
    tex.push(texture(gl, w, h, { internal, format, type, filter, wrap: gl.CLAMP_TO_EDGE }));
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, tex[i], 0);
  }
  if (count > 1) gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  return { fbo, tex: tex[0], all: tex, w, h, bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h); }, free() { gl.deleteFramebuffer(fbo); tex.forEach((t) => gl.deleteTexture(t)); } };
}

// attrs: [location, size, type, normalised, stride, offset, divisor]
export function layout(gl, buffers, index) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  for (const { data, attrs } of buffers) {
    const b = data instanceof WebGLBuffer ? data : gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    if (b !== data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [loc, size, type, norm, stride, offset, div] of attrs) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, norm, stride, offset); if (div) gl.vertexAttribDivisor(loc, div); }
  }
  if (index) { const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
  gl.bindVertexArray(null);
  return vao;
}
