// Small WebGL2 helpers: programs, buffers, render targets.

export function context(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  // Some phones can only draw to 16-bit float pictures
  gl.packed = !!gl.getExtension('EXT_color_buffer_float'); if (!gl.packed && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  return gl;
}

export function program(gl, vs, fs, name = '') {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;\n' + src);
    gl.compileShader(s);
    gl.attachShader(p, s);
    p[type] = s;
  }
  gl.linkProgram(p);
  p.finish = () => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map(t => gl.getShaderInfoLog(p[t])).join('\n') + gl.getProgramInfoLog(p);
      throw new Error(name + ': ' + log);
    }
    p.u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i), key = info.name.replace('[0]', '');
      p.u[key] = { loc: gl.getUniformLocation(p, info.name), type: info.type };
    }
    return p;
  };
  return p;
}

// Uploads every value in `vals` that the program actually uses.
export function uniforms(gl, p, vals) {
  for (const k in vals) {
    const u = p.u[k];
    if (!u) continue;
    const v = vals[k];
    switch (u.type) {
      case gl.FLOAT: v.length === undefined ? gl.uniform1f(u.loc, v) : gl.uniform1fv(u.loc, v); break;
      case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
      case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
      case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
      case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, v); break;
      case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
      default: gl.uniform1i(u.loc, v);
    }
  }
}

export function bind(gl, p, unit, name, tex, target = gl.TEXTURE_2D) {
  if (!p.u[name]) return;
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(target, tex);
  gl.uniform1i(p.u[name].loc, unit);
}

export function texture(gl, w, h, ifmt, fmt, type, filter = gl.LINEAR, data = null) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

export function target(gl, tex, depth = null) {
  const f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  if (tex) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  return f;
}

// attrs: [[location, size, offsetInFloats], ...]
export function vao(gl, vertex, index, instance) {
  const v = gl.createVertexArray();
  gl.bindVertexArray(v);
  for (const [part, div] of [[vertex, 0], [instance, 1]]) {
    if (!part) continue;
    part.buf ??= gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, part.buf);
    gl.bufferData(gl.ARRAY_BUFFER, part.data, part.dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    for (const [loc, size, off] of part.attrs) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, part.stride * 4, off * 4);
      gl.vertexAttribDivisor(loc, div);
    }
  }
  if (index) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  }
  gl.bindVertexArray(null);
  return v;
}
