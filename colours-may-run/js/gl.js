// WebGL plumbing and a little maths.
export const TAU = Math.PI * 2, { PI, min, max, abs, floor, ceil, round, sin, cos, exp, sqrt, hypot, atan2, sign } = Math;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, mod = (a, n) => ((a % n) + n) % n;
export const ramp = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
/** Moves a towards b, covering the same share of the gap per second at any frame rate. */
export const ease = (a, b, rate, dt) => a + (b - a) * (1 - exp(-rate * dt));
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

/** Camera at `eye` looking at `to`. x, y and z are its axes, w and h the half size of the picture one metre away, vp the matrix column by column. */
export function camera(eye, to, fov, aspect, roll = 0, up = [0, 1, 0], near = .15, far = 900) {
  const z = norm(sub(eye, to)); let x = norm(cross(up, z)), y = cross(z, x); const c = cos(roll), s = sin(roll);
  [x, y] = [add([x[0] * c, x[1] * c, x[2] * c], y, s), add([y[0] * c, y[1] * c, y[2] * c], x, -s)];
  // `fov` is the vertical angle on a wide screen. A tall screen gets the same angle across a square and a bit more above and below.
  const h = Math.tan(fov / 2) * max(1, min(1.7, 1.15 / aspect)), w = h * aspect, a = (far + near) / (near - far), b = 2 * far * near / (near - far), v = new Float32Array(16);
  [[x, 1 / w], [y, 1 / h]].forEach(([r, k], i) => { for (let j = 0; j < 3; j++) v[j * 4 + i] = r[j] * k; v[12 + i] = -dot(r, eye) * k; });
  for (let j = 0; j < 3; j++) { v[j * 4 + 2] = z[j] * a; v[j * 4 + 3] = -z[j]; } v[14] = -dot(z, eye) * a + b; v[15] = dot(z, eye);
  return { eye, to, x, y, z, w, h, vp: v, near, far, pw: hypot(1, w), ph: hypot(1, h) };
}

const FORMATS = { RGBA16F: ['RGBA', 'HALF_FLOAT'], 'RGBA16F<': ['RGBA', 'FLOAT'], RG16F: ['RG', 'HALF_FLOAT'], R16F: ['RED', 'HALF_FLOAT'], RGBA32F: ['RGBA', 'FLOAT'], RGBA8: ['RGBA', 'UNSIGNED_BYTE'], R11F_G11F_B10F: ['RGB', 'UNSIGNED_INT_10F_11F_11F_REV'], DEPTH_COMPONENT24: ['DEPTH_COMPONENT', 'UNSIGNED_INT'] };

export class GL {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('no WebGL 2');
    this.parallel = gl.getExtension('KHR_parallel_shader_compile'); this.pending = []; this.empty = gl.createVertexArray();
    this.samples = min(4, max(...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES), 0));
  }
  /** Starts a program. Nothing waits for it until `ready` says so. */
  program(name, vs, fs) {
    const gl = this.gl, p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;\n' + s); gl.compileShader(o); gl.attachShader(p, o); return o; });
    gl.linkProgram(p); const P = { p, u: {}, name, sh, unit: 0 }; this.pending.push(P); return P;
  }
  ready() {
    const gl = this.gl; this.pending = this.pending.filter(P => {
      if (this.parallel && !gl.getProgramParameter(P.p, this.parallel.COMPLETION_STATUS_KHR)) return true;
      if (!gl.getProgramParameter(P.p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(P.name + ': ' + P.sh.map(s => gl.getShaderInfoLog(s)).join('') + gl.getProgramInfoLog(P.p));
      for (let i = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS); i--;) { const a = gl.getActiveUniform(P.p, i); P.u[a.name.replace('[0]', '')] = { l: gl.getUniformLocation(P.p, a.name), t: a.type, n: a.size }; }
      return false;
    }); return !this.pending.length;
  }
  /** Binds a program and sets the uniforms it has out of `all`. A texture gets the next free unit. */
  use(P, ...all) {
    const gl = this.gl; gl.useProgram(P.p); P.unit = 0;
    for (const vals of all) for (const k in vals) {
      const u = P.u[k], v = vals[k]; if (!u || v == null) continue;
      switch (u.t) {
        case gl.FLOAT: u.n > 1 ? gl.uniform1fv(u.l, v) : gl.uniform1f(u.l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(u.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.l, v); break;
        case gl.INT: gl.uniform1i(u.l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.l, false, v); break;
        default: gl.activeTexture(gl.TEXTURE0 + P.unit); gl.bindTexture(u.t === gl.SAMPLER_2D_ARRAY ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, v.tex || v); gl.uniform1i(u.l, P.unit++);
      }
    } return P;
  }
  tex(w, h, fmt, { data = null, near = false, repeat = false, mips = false } = {}) {
    const gl = this.gl, [f, t] = FORMATS[fmt], inside = gl[fmt.replace('<', '')], x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x);
    if (mips) gl.texStorage2D(gl.TEXTURE_2D, floor(Math.log2(max(w, h))) + 1, inside, w, h); else gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, gl[f], gl[t], data);
    if (mips && data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl[f], gl[t], data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE); if (mips && data) gl.generateMipmap(gl.TEXTURE_2D); return x;
  }
  mipmap(t) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t.tex || t); gl.generateMipmap(gl.TEXTURE_2D); }
  /** A texture to draw into. `deep` gives it a depth buffer. */
  target(w, h, fmt = 'R11F_G11F_B10F', opt = {}) {
    const gl = this.gl, tex = this.tex(w, h, fmt, opt), fb = gl.createFramebuffer(), rb = []; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (opt.deep) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); rb.push(r); }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return { tex, fb, w, h, rb };
  }
  pair(w, h, fmt, opt) { const p = [this.target(w, h, fmt, opt), this.target(w, h, fmt, opt)]; return { get now() { return p[0]; }, get next() { return p[1]; }, flip() { p.reverse(); }, both: p, w, h }; }
  /** The multisampled target everything solid is drawn into, and the plain colour and depth it is resolved to. */
  stage(w, h) {
    const gl = this.gl, fb = gl.createFramebuffer(), rb = [[gl.R11F_G11F_B10F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([f, a]) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, f, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); return r; });
    const flat = this.target(w, h), depth = this.tex(w, h, 'DEPTH_COMPONENT24', { near: true }); gl.bindFramebuffer(gl.FRAMEBUFFER, flat.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    return { fb, rb, w, h, flat, depth };
  }
  resolve(s) { const gl = this.gl; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, s.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, s.flat.fb); gl.blitFramebuffer(0, 0, s.w, s.h, 0, 0, s.w, s.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }
  drop(...ts) { const gl = this.gl; for (const t of ts) if (t) { if (t.tex) gl.deleteTexture(t.tex); if (t.depth) gl.deleteTexture(t.depth); if (t.flat) this.drop(t.flat); (t.rb || []).forEach(r => gl.deleteRenderbuffer(r)); gl.deleteFramebuffer(t.fb); } }
  onto(to) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, to ? to.w : gl.drawingBufferWidth, to ? to.h : gl.drawingBufferHeight); }
  /** Fills a target, or the canvas, with a program. */
  pass(P, to, ...vals) { const gl = this.gl; this.onto(to); this.use(P, ...vals); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  /** A mesh: `verts` is interleaved floats split by `sizes`. `inst` is the number of vec4s every copy gets, from a buffer of its own with room for `most` copies. */
  mesh(verts, sizes, index, inst = 0, most = 0, share = null) {
    const gl = this.gl, vao = gl.createVertexArray(), stride = sizes.reduce((a, b) => a + b, 0) * 4; gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts, inst || !index ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW); let o = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, o); o += n * 4; });
    const m = { vao, vb, n: index ? index.length : verts.length / (stride / 4), indexed: !!index };
    if (index) { const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW); }
    if (inst) { m.inst = share ? share.inst : gl.createBuffer(); m.stride = inst * 16; m.first = sizes.length; m.count = inst; gl.bindBuffer(gl.ARRAY_BUFFER, m.inst); if (!share) gl.bufferData(gl.ARRAY_BUFFER, most * m.stride, gl.DYNAMIC_DRAW); for (let i = 0; i < inst; i++) { gl.enableVertexAttribArray(m.first + i); gl.vertexAttribPointer(m.first + i, 4, gl.FLOAT, false, m.stride, i * 16); gl.vertexAttribDivisor(m.first + i, 1); } }
    gl.bindVertexArray(null); return m;
  }
  fill(m, data, n) { const gl = this.gl; if (!n) return; gl.bindBuffer(gl.ARRAY_BUFFER, m.inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * m.stride / 4); }
  /** Draws `n` copies, beginning with copy `from`. */
  draw(m, n = 0, from = 0, mode = this.gl.TRIANGLES) {
    const gl = this.gl; if (m.inst && !n) return; gl.bindVertexArray(m.vao);
    if (m.inst) { gl.bindBuffer(gl.ARRAY_BUFFER, m.inst); for (let i = 0; i < m.count; i++) gl.vertexAttribPointer(m.first + i, 4, gl.FLOAT, false, m.stride, from * m.stride + i * 16); m.indexed ? gl.drawElementsInstanced(mode, m.n, gl.UNSIGNED_INT, 0, n) : gl.drawArraysInstanced(mode, 0, m.n, n); }
    else m.indexed ? gl.drawElements(mode, m.n, gl.UNSIGNED_INT, 0) : gl.drawArrays(mode, 0, m.n);
  }
}
