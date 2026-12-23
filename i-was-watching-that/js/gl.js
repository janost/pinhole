// The little of WebGL2 this page needs: programs that compile without blocking, half-float targets, texture loading.

export const makeGL = canvas => {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
  gl.getExtension('OES_texture_float_linear');
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const VERT = `#version 300 es
  void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }`;

  // Starts compiling; .ready() turns true once the driver is done, .use(uniforms) binds and sets by JS type.
  const program = (frag, vert = VERT) => {
    const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]].map(([t, src]) => {
      const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s;
    });
    gl.linkProgram(p);
    let info = null;
    const finish = () => {
      if (info) return info;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(sh.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
      info = {};
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
        const u = gl.getActiveUniform(p, i), name = u.name.replace('[0]', '');
        info[name] = { at: gl.getUniformLocation(p, u.name), type: u.type, size: u.size };
      }
      return info;
    };
    return {
      ready: () => !parallel || gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR),
      finish,
      use(set) {
        const u = finish(); gl.useProgram(p); let unit = 0;
        for (const k in set) {
          const f = u[k], v = set[k]; if (!f) continue;
          switch (f.type) {
            case gl.FLOAT: f.size > 1 ? gl.uniform1fv(f.at, v) : gl.uniform1f(f.at, v); break;
            case gl.FLOAT_VEC2: gl.uniform2fv(f.at, v); break;
            case gl.FLOAT_VEC3: gl.uniform3fv(f.at, v); break;
            case gl.FLOAT_VEC4: gl.uniform4fv(f.at, v); break;
            case gl.INT: gl.uniform1i(f.at, v); break;
            case gl.INT_VEC2: gl.uniform2iv(f.at, v); break;
            case gl.INT_VEC4: gl.uniform4iv(f.at, v); break;
            default: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(v.target || gl.TEXTURE_2D, v.tex); gl.uniform1i(f.at, unit++);
          }
        }
      },
    };
  };

  const texture = (w, h, { internal = gl.RGBA16F, format = gl.RGBA, type = gl.HALF_FLOAT, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, mips = 0 } = {}) => {
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, mips || 1, internal, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return { tex, w, h };
  };
  const target = (w, h, o) => {
    const t = texture(w, h, o), fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return { ...t, fbo, free() { gl.deleteFramebuffer(fbo); gl.deleteTexture(t.tex); } };
  };

  const levels = (w, h) => 1 + Math.floor(Math.log2(Math.max(w, h)));
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

  // A mipmapped texture from a bitmap that is already the right way up for GL.
  const fromImage = (img, { wrap = gl.CLAMP_TO_EDGE } = {}) => {
    const w = img.width, h = img.height, t = texture(w, h, { internal: gl.RGBA8, wrap, mips: levels(w, h) });
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  };
  // Layers of raw RGBA bytes, all the same size.
  const array = (size, layers) => {
    const tex = gl.createTexture(), A = gl.TEXTURE_2D_ARRAY; gl.bindTexture(A, tex);
    gl.texStorage3D(A, levels(size, size), gl.RGBA8, size, size, layers.length);
    layers.forEach((d, i) => gl.texSubImage3D(A, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, d));
    gl.generateMipmap(A);
    gl.texParameteri(A, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(A, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(A, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(A, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { tex, target: A };
  };
  const draw = (t, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null); gl.viewport(0, 0, w ?? t.w, h ?? t.h); };
  const full = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  return { gl, program, texture, target, fromImage, array, draw, full };
};
