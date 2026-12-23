// WebGL 2 plumbing: programs that compile without blocking, textures, framebuffers.
export class GL {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('no WebGL 2');
    gl.getExtension('OES_texture_float_linear'); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic'); this.par = gl.getExtension('KHR_parallel_shader_compile'); this.pending = []; this.none = gl.createVertexArray();
    this.samples = Math.min(4, Math.max(...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES), 0));
  }
  /** Starts a program. Nothing waits for it until `ready` says it is there. */
  program(name, vs, fs) {
    const gl = this.gl, p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow;\n' + s); gl.compileShader(o); gl.attachShader(p, o); return o; });
    gl.linkProgram(p); const P = { p, u: {}, name, sh }; this.pending.push(P); return P;
  }
  ready() {
    const gl = this.gl; this.pending = this.pending.filter(P => {
      if (this.par && !gl.getProgramParameter(P.p, this.par.COMPLETION_STATUS_KHR)) return true;
      if (!gl.getProgramParameter(P.p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(P.name + ': ' + P.sh.map(s => gl.getShaderInfoLog(s)).join('') + gl.getProgramInfoLog(P.p));
      for (let i = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS); i--;) { const a = gl.getActiveUniform(P.p, i), n = a.name.replace('[0]', ''); P.u[n] = { l: gl.getUniformLocation(P.p, a.name), t: a.type, n: a.size }; }
      return false;
    }); return !this.pending.length;
  }
  /** Binds a program and sets its uniforms from any number of objects. Textures get the next free unit. Names it doesn't have are skipped. */
  use(P, ...sets) {
    const gl = this.gl; gl.useProgram(P.p); let unit = 0;
    for (const vals of sets) for (const k in vals) {
      const u = P.u[k], v = vals[k]; if (!u || v === undefined) continue;
      switch (u.t) {
        case gl.FLOAT: u.n > 1 ? gl.uniform1fv(u.l, v) : gl.uniform1f(u.l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(u.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.l, v); break;
        case gl.INT: gl.uniform1i(u.l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.l, false, v); break;
        default: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(v.target, v.t); gl.uniform1i(u.l, unit++);
      }
    }
  }
  texture(w, h, format = 'RGBA16F', { linear = true, repeat = false, data = null, mip = false } = {}) {
    const gl = this.gl, t = gl.createTexture(), [base, type] = { RGBA8: [gl.RGBA, gl.UNSIGNED_BYTE], RGBA16F: [gl.RGBA, gl.HALF_FLOAT], RGBA32F: [gl.RGBA, gl.FLOAT], R11F_G11F_B10F: [gl.RGB, gl.HALF_FLOAT], DEPTH_COMPONENT24: [gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], DEPTH_COMPONENT32F: [gl.DEPTH_COMPONENT, gl.FLOAT] }[format];
    const o = { t, w, h, target: gl.TEXTURE_2D, base, type }; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl[format], w, h);
    if (data) this.fill(o, data, mip);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : linear ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (mip && this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return o;
  }
  fill(o, data, mip = false) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, o.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, o.w, o.h, o.base, o.type, data); if (mip) gl.generateMipmap(gl.TEXTURE_2D); }
  /** A stack of card-sized pictures. */
  stack(w, h, n) { const gl = this.gl, t = gl.createTexture(), g = gl.TEXTURE_2D_ARRAY; gl.bindTexture(g, t); gl.texStorage3D(g, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h, n); gl.texParameteri(g, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(g, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(g, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (this.aniso) gl.texParameterf(g, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return { t, w, h, n, target: g }; }
  layer(s, i, data) { const gl = this.gl; gl.bindTexture(s.target, s.t); gl.texSubImage3D(s.target, 0, 0, 0, i, s.w, s.h, 1, gl.RGBA, gl.UNSIGNED_BYTE, data); }
  target(...tex) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, t.base === gl.DEPTH_COMPONENT ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.t, 0)); const c = tex.filter(t => t.base !== gl.DEPTH_COMPONENT); gl.drawBuffers(c.length ? c.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]); return { f, w: tex[0].w, h: tex[0].h, tex }; }
  /** A framebuffer with several samples per pixel, to be resolved into a texture. */
  smooth(w, h, n = this.samples) { const gl = this.gl, f = gl.createFramebuffer(), rb = [gl.R11F_G11F_B10F, gl.DEPTH_COMPONENT24].map(x => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, x, w, h); return r; }); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb[0]); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb[1]); return { f, w, h, rb }; }
  resolve(a, b) { const gl = this.gl; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b.f); gl.blitFramebuffer(0, 0, a.w, a.h, 0, 0, b.w, b.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a.f); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }
  drop(o) { const gl = this.gl; if (!o) return; gl.deleteFramebuffer(o.f); o.rb?.forEach(r => gl.deleteRenderbuffer(r)); o.tex?.forEach(t => gl.deleteTexture(t.t)); }
  bind(t) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : gl.drawingBufferWidth, t ? t.h : gl.drawingBufferHeight); }
  /** Runs a program over the whole target. */
  sweep(P, t, ...sets) { const gl = this.gl; this.bind(t); this.use(P, ...sets); gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  /** A grid from -.5 to .5 with nx by ny squares. */
  grid(nx, ny) {
    const gl = this.gl, v = [], ix = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) v.push(i / nx - .5, j / ny - .5); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
    const va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null); return { va, n: ix.length };
  }
  /** n grids in one long list of triangles. There are no vertices to read: the shader works out which card and which corner from the number. */
  many(nx, ny, n) { const gl = this.gl, per = (nx + 1) * (ny + 1), ix = new Uint32Array(n * nx * ny * 6); let o = 0; for (let c = 0; c < n; c++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = c * per + j * (nx + 1) + i, b = a + nx + 1; ix[o++] = a; ix[o++] = a + 1; ix[o++] = b; ix[o++] = b; ix[o++] = a + 1; ix[o++] = b + 1; } const va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null); return { va, one: nx * ny * 6, set: { uAcross: nx, uDown: ny } }; }
  list(mesh, n, from = 0) { const gl = this.gl; if (n <= 0) return; gl.bindVertexArray(mesh.va); gl.drawElements(gl.TRIANGLES, mesh.one * n, gl.UNSIGNED_INT, mesh.one * from * 4); }
  draw(mesh, n = 1) { const gl = this.gl; gl.bindVertexArray(mesh.va); gl.drawElementsInstanced(gl.TRIANGLES, mesh.n, gl.UNSIGNED_SHORT, 0, n); }
}
