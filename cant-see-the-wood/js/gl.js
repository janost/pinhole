// WebGL 2 plumbing: programs that compile without blocking, textures, targets and meshes.
export class GL {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true });
    if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('no WebGL 2');
    this.par = gl.getExtension('KHR_parallel_shader_compile'); this.pending = []; this.none = gl.createVertexArray();
  }
  program(name, vs, fs) {
    const gl = this.gl, p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n' + s); gl.compileShader(o); gl.attachShader(p, o); return o; });
    gl.linkProgram(p); const P = { p, u: {}, name, sh }; this.pending.push(P); return P;
  }
  /** True once every program has compiled. */
  ready() {
    const gl = this.gl; this.pending = this.pending.filter(P => {
      if (this.par && !gl.getProgramParameter(P.p, this.par.COMPLETION_STATUS_KHR)) return true;
      if (!gl.getProgramParameter(P.p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(P.name + ': ' + P.sh.map(s => gl.getShaderInfoLog(s)).join('') + gl.getProgramInfoLog(P.p));
      for (let i = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS); i--;) { const a = gl.getActiveUniform(P.p, i); P.u[a.name.replace('[0]', '')] = { l: gl.getUniformLocation(P.p, a.name), t: a.type, n: a.size }; }
      return false;
    }); return !this.pending.length;
  }
  /** Binds a program and sets the uniforms it has. Textures get the next free unit. */
  use(P, ...sets) {
    const gl = this.gl; gl.useProgram(P.p); let unit = 0;
    for (const vals of sets) for (const k in vals) {
      const u = P.u[k], v = vals[k]; if (!u) continue;
      switch (u.t) {
        case gl.FLOAT: gl.uniform1f(u.l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(u.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.l, v); break;
        case gl.INT: gl.uniform1i(u.l, v); break; case gl.INT_VEC2: gl.uniform2iv(u.l, v); break; case gl.UNSIGNED_INT: gl.uniform1ui(u.l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.l, false, v); break;
        default: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.t || v); gl.uniform1i(u.l, unit++);
      }
    }
  }
  /** A half-float picture that can be drawn into, with its own depth buffer. */
  target(w, h) {
    const gl = this.gl, t = gl.createTexture(), f = gl.createFramebuffer(), d = gl.createRenderbuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    return { t, f, d, w, h };
  }
  drop(o) { const gl = this.gl; if (o) { gl.deleteFramebuffer(o.f); gl.deleteTexture(o.t); gl.deleteRenderbuffer(o.d); } }
  bind(t) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : gl.drawingBufferWidth, t ? t.h : gl.drawingBufferHeight); }
  sweep() { const gl = this.gl; gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  buffer(data, use) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use || gl.STATIC_DRAW); return b; }
  /** Four floats per vertex and a list of triangles, plus `each` buffers of four floats per copy. */
  mesh({ v, i }, ...each) {
    const gl = this.gl, va = gl.createVertexArray(), vb = this.buffer(new Float32Array(v)); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    each.forEach((b, k) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(k + 1); gl.vertexAttribPointer(k + 1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(k + 1, 1); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(i), gl.STATIC_DRAW); gl.bindVertexArray(null); return { va, n: i.length };
  }
  draw(m, n = 1) { const gl = this.gl; if (n) { gl.bindVertexArray(m.va); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, n); } }
}
