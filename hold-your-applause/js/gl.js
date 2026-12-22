// Small WebGL2 toolkit: vectors, matrices, programs, render targets. Everything hangs off globals so the
// piece can run from file:// without module loading.
'use strict';

const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const TAU = Math.PI * 2;

// Deterministic random stream.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  mix: (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
};

// Column-major 4x4 matrices.
const M = {
  ident: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  persp(fovy, asp, n, f) {
    const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16);
    o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
    return o;
  },
  ortho(w, h, n, f) {
    const o = new Float32Array(16);
    o[0] = 2 / w; o[5] = 2 / h; o[10] = 2 / (n - f); o[14] = (f + n) / (n - f); o[15] = 1;
    return o;
  },
  // World-to-view from a position and an orthonormal basis (right, up, back).
  view(p, r, u, b) {
    return new Float32Array([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0,
      -V.dot(r, p), -V.dot(u, p), -V.dot(b, p), 1]);
  },
  look(p, target, up = [0, 1, 0]) {
    const b = V.norm(V.sub(p, target)), r = V.norm(V.cross(up, b)), u = V.cross(b, r);
    return M.view(p, r, u, b);
  },
  // Model matrix from translation, basis columns and uniform scale.
  model(t, x, y, z, s = 1) {
    return new Float32Array([x[0] * s, x[1] * s, x[2] * s, 0, y[0] * s, y[1] * s, y[2] * s, 0,
      z[0] * s, z[1] * s, z[2] * s, 0, t[0], t[1], t[2], 1]);
  },
  // Model matrix from Euler angles applied as yaw, then pitch, then roll.
  trs(t, yaw = 0, pitch = 0, roll = 0, s = 1) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll);
    const x = [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz];
    const y = [-cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz];
    const z = [sy * cx, -sx, cy * cx];
    return M.model(t, x, y, z, s);
  },
  pt: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]],
};

// GL wrapper. `GLX.init` must run before anything else touches the globals below.
const GLX = {
  gl: null, aniso: null,
  init(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 is not available');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('Float render targets are not available');
    gl.getExtension('OES_texture_float_linear');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    return this.gl = gl;
  },
  program(name, vs, fs, defs = '') {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      const text = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DArray;precision highp sampler2DShadow;\n' + defs + '\n' + src;
      gl.shaderSource(s, text); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s), n = +(/0:(\d+)/.exec(log) || [])[1];
        throw new Error(name + ' shader: ' + log + '\n' + text.split('\n').slice(Math.max(0, n - 3), n + 2).join('\n'));
      }
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ' link: ' + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(p, i), key = a.name.replace(/\[0\]$/, '');
      u[key] = gl.getUniformLocation(p, a.name);
    }
    const bi = gl.getUniformBlockIndex(p, 'Frame');
    if (bi !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, bi, 0);
    gl.useProgram(p);
    for (const [k, unit] of Object.entries(GLX.units)) if (u[k]) gl.uniform1i(u[k], unit);
    return { p, u, name };
  },
  // Fixed texture units, so samplers never need rebinding per program.
  units: { uEnv: 0, uShadowMap: 1, uMats: 2, uNoise: 3, uA: 4, uB: 5 },
  tex(unit, target, t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); },
  buffer(data, usage) {
    const gl = this.gl, b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW);
    return b;
  },
  // attrs: [[location, size, type, normalized, stride, offset, divisor, buffer], ...]
  vao(attrs, index) {
    const gl = this.gl, v = gl.createVertexArray();
    gl.bindVertexArray(v);
    for (const [loc, size, type, norm, stride, off, div, buf] of attrs) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, type, norm, stride, off);
      if (div) gl.vertexAttribDivisor(loc, div);
    }
    let n = 0, itype = 0;
    if (index) {
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      n = index.length; itype = index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    }
    gl.bindVertexArray(null);
    return { v, n, itype };
  },
  colorTex(w, h, fmt, filter) {
    const gl = this.gl, t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  },
  // Single-sample target: colour texture plus an optional depth texture.
  target(w, h, { fmt = this.gl.R11F_G11F_B10F, depth = false, filter = this.gl.LINEAR } = {}) {
    const gl = this.gl, fb = gl.createFramebuffer(), o = { fb, w, h, tex: null, depth: null };
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    if (fmt) { o.tex = this.colorTex(w, h, fmt, filter); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.tex, 0); }
    if (depth) { o.depth = this.colorTex(w, h, gl.DEPTH_COMPONENT24, gl.NEAREST); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, o.depth, 0); }
    return o;
  },
  targetMS(w, h, samples) {
    const gl = this.gl, fb = gl.createFramebuffer(), o = { fb, w, h, rb: [] };
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    for (const [fmt, att] of [[gl.R11F_G11F_B10F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      const rb = gl.createRenderbuffer(); o.rb.push(rb);
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, att, gl.RENDERBUFFER, rb);
    }
    return o;
  },
  free(o) {
    if (!o) return;
    const gl = this.gl;
    gl.deleteFramebuffer(o.fb);
    if (o.tex) gl.deleteTexture(o.tex);
    if (o.depth) gl.deleteTexture(o.depth);
    if (o.rb) o.rb.forEach(r => gl.deleteRenderbuffer(r));
  },
};
