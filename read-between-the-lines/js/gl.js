// WebGL plumbing and small sums.
export const TAU = Math.PI * 2, { PI, min, max, abs, floor, ceil, round, sin, cos, tan, exp, sqrt, hypot, atan2, log } = Math;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
export const ramp = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
/** Moves a towards b, covering the same share of the gap per second at any frame rate. */
export const ease = (a, b, rate, dt) => a + (b - a) * (1 - exp(-rate * dt));

const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;\nfloat ramp(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); }\n';
export const FULL = 'out vec2 uv; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; uv = p; gl_Position = vec4(p * 2. - 1., 0, 1); }';

export class GL {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no WebGL 2');
    this.parallel = gl.getExtension('KHR_parallel_shader_compile'); this.pending = []; this.empty = gl.createVertexArray();
    this.samples = min(4, max(...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA8, gl.SAMPLES), 0));
  }
  /** Starts a program. Nothing waits for it until `ready` says so. */
  program(name, vs, fs) {
    const gl = this.gl, p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, HEAD + s); gl.compileShader(o); gl.attachShader(p, o); return o; });
    gl.linkProgram(p); const P = { p, u: {}, name, sh }; this.pending.push(P); return P;
  }
  ready() {
    const gl = this.gl;
    this.pending = this.pending.filter(P => {
      if (this.parallel && !gl.getProgramParameter(P.p, this.parallel.COMPLETION_STATUS_KHR)) return true;
      if (!gl.getProgramParameter(P.p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(P.name + ': ' + P.sh.map(s => gl.getShaderInfoLog(s)).join('') + gl.getProgramInfoLog(P.p));
      for (let i = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS) || 0; i--;) { const a = gl.getActiveUniform(P.p, i); P.u[a.name.replace('[0]', '')] = { l: gl.getUniformLocation(P.p, a.name), t: a.type, n: a.size }; }
      return false;
    });
    return !this.pending.length;
  }
  /** Binds a program and sets the uniforms it has out of each bag of values. A texture gets the next free unit. */
  use(P, ...bags) {
    const gl = this.gl; gl.useProgram(P.p); let unit = 0;
    for (const bag of bags) for (const k in bag) {
      const u = P.u[k], v = bag[k]; if (!u || v === undefined || v === null) continue;
      switch (u.t) {
        case gl.FLOAT: u.n > 1 ? gl.uniform1fv(u.l, v) : gl.uniform1f(u.l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(u.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.l, v); break;
        case gl.INT: gl.uniform1i(u.l, v); break; case gl.INT_VEC2: gl.uniform2iv(u.l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.l, false, v); break;
        default: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); gl.uniform1i(u.l, unit++);
      }
    }
    return P;
  }
  /** A texture. `how`: mips, near (no filtering), wrap. */
  tex(w, h, fmt, how = {}, data = null) {
    const gl = this.gl, T = gl.TEXTURE_2D, F = { RGBA8: [gl.RGBA, gl.UNSIGNED_BYTE], RG8: [gl.RG, gl.UNSIGNED_BYTE], R8: [gl.RED, gl.UNSIGNED_BYTE], RGBA16F: [gl.RGBA, gl.FLOAT], RG16F: [gl.RG, gl.FLOAT], RGBA32F: [gl.RGBA, gl.FLOAT], DEPTH_COMPONENT24: [gl.DEPTH_COMPONENT, gl.UNSIGNED_INT] }[fmt], tex = gl.createTexture();
    gl.bindTexture(T, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texStorage2D(T, how.mips ? floor(Math.log2(max(w, h))) + 1 : 1, gl[fmt], w, h); if (data) { gl.texSubImage2D(T, 0, 0, 0, w, h, F[0], F[1], data); if (how.mips) gl.generateMipmap(T); }
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, how.near ? gl.NEAREST : how.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, how.near ? gl.NEAREST : gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(T, k, how.wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return { tex, w, h, F };
  }
  target(w, h, fmts, how) {
    const gl = this.gl, all = fmts.map(f => this.tex(w, h, f, how)), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    all.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.tex, 0)); gl.drawBuffers(all.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return { tex: all[0].tex, all, fb, w, h };
  }
  /** A picture with depth, multisampled where that is possible, and a texture to resolve it into. */
  picture(w, h) {
    const gl = this.gl, fb = gl.createFramebuffer(), rb = [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([f, a]) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, f, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); return r; });
    return { fb, rb, w, h, flat: this.target(w, h, ['RGBA8']) };
  }
  resolve(from) { const gl = this.gl; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, from.flat.fb); gl.blitFramebuffer(0, 0, from.w, from.h, 0, 0, from.w, from.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }
  drop(t) { if (!t) return; const gl = this.gl; for (const x of t.all || []) gl.deleteTexture(x.tex); for (const r of t.rb || []) gl.deleteRenderbuffer(r); gl.deleteFramebuffer(t.fb); this.drop(t.flat); }
  onto(to) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, to ? to.w : gl.drawingBufferWidth, to ? to.h : gl.drawingBufferHeight); }
  pass(P, to, ...bags) { const gl = this.gl; this.onto(to); this.use(P, ...bags); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
}
