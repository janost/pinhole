// Thin WebGL2 helpers shared by every pass. Everything hangs off the global BY namespace
// so the page also works when opened straight from disk.
window.BY = {};

BY.createGL = canvas => {
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance',
  });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  // smell age needs full floats to band cleanly; phones without linear filtering get half floats
  BY.FINE = gl.getExtension('EXT_color_buffer_float') && gl.getExtension('OES_texture_float_linear') ? 'rg32f' : 'rg16f';
  return gl;
};

const HEAD = '#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n';

BY.QUAD = `out vec2 uv;
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); uv = p; gl_Position = vec4(p*2.-1., 0., 1.); }`;

BY.program = (gl, vs, fs) => {
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, HEAD + src);
    gl.compileShader(s);
    return s;
  };
  const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs), p = gl.createProgram();
  gl.attachShader(p, v); gl.attachShader(p, f);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getShaderInfoLog(v) + gl.getShaderInfoLog(f) + gl.getProgramInfoLog(p);
    throw new Error('shader: ' + log);
  }
  const loc = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const u = gl.getActiveUniform(p, i), name = u.name.replace('[0]', '');
    loc[name] = { at: gl.getUniformLocation(p, u.name), type: u.type };
  }
  return { p, loc };
};

// Sets uniforms by name; a texture value is { tex } and takes the next free unit.
BY.use = (gl, prog, vals) => {
  gl.useProgram(prog.p);
  let unit = 0;
  for (const k in vals) {
    const u = prog.loc[k];
    if (!u) continue;
    const v = vals[k];
    switch (u.type) {
      case gl.SAMPLER_2D:
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, v.tex);
        gl.uniform1i(u.at, unit++);
        break;
      case gl.FLOAT: v.length ? gl.uniform1fv(u.at, v) : gl.uniform1f(u.at, v); break;
      case gl.INT: gl.uniform1i(u.at, v); break;
      case gl.FLOAT_VEC2: gl.uniform2fv(u.at, v); break;
      case gl.FLOAT_VEC3: gl.uniform3fv(u.at, v); break;
      case gl.FLOAT_VEC4: gl.uniform4fv(u.at, v); break;
      case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.at, false, v); break;
      case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.at, false, v); break;
    }
  }
};

BY.texture = (gl, w, h, fmt, { data = null, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, mips = false } = {}) => {
  const F = {
    rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
    rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
    rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT],
    rg32f: [gl.RG32F, gl.RG, gl.FLOAT],
    r16f: [gl.R16F, gl.RED, gl.HALF_FLOAT],
  }[fmt];
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, F[0], w, h, 0, F[1], F[2], data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return tex;
};

BY.target = (gl, w, h, fmt, opts) => {
  const tex = BY.texture(gl, w, h, fmt, opts), fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return { tex, fb, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fb); } };
};

BY.pingpong = (gl, w, h, fmt, opts) => {
  let a = BY.target(gl, w, h, fmt, opts), b = BY.target(gl, w, h, fmt, opts);
  return {
    w, h,
    get read() { return a; }, get write() { return b; },
    swap() { [a, b] = [b, a]; },
    free() { a.free(); b.free(); },
  };
};

// Full-screen pass into a target (or the canvas when target is null).
BY.pass = (gl, prog, vals, target, w, h) => {
  gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
  gl.viewport(0, 0, target ? target.w : w, target ? target.h : h);
  BY.use(gl, prog, vals);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
};
