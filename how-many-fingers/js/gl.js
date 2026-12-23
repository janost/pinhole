// WebGL plumbing, and the little matrix maths the hands need. Matrices are affine, 12 numbers, three rows of four.
export const TAU = Math.PI * 2, { min, max, abs, floor, round, sin, cos, exp, sqrt, hypot, PI } = Math;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
export const ramp = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
/** Moves a towards b, covering the same share of the gap per second at any frame rate. */
export const ease = (a, b, rate, dt) => a + (b - a) * (1 - exp(-rate * dt));
export const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** o = a * b. o may be a or b. */
export function mul(o, a, b, ao = 0, bo = 0, oo = 0) {
  const b0 = b[bo], b1 = b[bo + 1], b2 = b[bo + 2], b3 = b[bo + 3], b4 = b[bo + 4], b5 = b[bo + 5], b6 = b[bo + 6], b7 = b[bo + 7], b8 = b[bo + 8], b9 = b[bo + 9], ba = b[bo + 10], bb = b[bo + 11];
  for (let r = 0; r < 12; r += 4) {
    const x = a[ao + r], y = a[ao + r + 1], z = a[ao + r + 2], w = a[ao + r + 3];
    o[oo + r] = x * b0 + y * b4 + z * b8; o[oo + r + 1] = x * b1 + y * b5 + z * b9; o[oo + r + 2] = x * b2 + y * b6 + z * ba; o[oo + r + 3] = x * b3 + y * b7 + z * bb + w;
  }
  return o;
}
/** Turn by `a` about the axis (x, y, z) through the point p, with an optional scale about the same point. */
export function turn(o, x, y, z, a, px = 0, py = 0, pz = 0, k = 1, oo = 0) {
  const c = cos(a), s = sin(a), t = 1 - c;
  const m0 = (t * x * x + c) * k, m1 = (t * x * y - s * z) * k, m2 = (t * x * z + s * y) * k, m4 = (t * x * y + s * z) * k, m5 = (t * y * y + c) * k, m6 = (t * y * z - s * x) * k, m8 = (t * x * z - s * y) * k, m9 = (t * y * z + s * x) * k, ma = (t * z * z + c) * k;
  o[oo] = m0; o[oo + 1] = m1; o[oo + 2] = m2; o[oo + 3] = px - m0 * px - m1 * py - m2 * pz; o[oo + 4] = m4; o[oo + 5] = m5; o[oo + 6] = m6; o[oo + 7] = py - m4 * px - m5 * py - m6 * pz; o[oo + 8] = m8; o[oo + 9] = m9; o[oo + 10] = ma; o[oo + 11] = pz - m8 * px - m9 * py - ma * pz;
  return o;
}
export const M = () => new Float64Array(12);
/** Columns x, y, z and an origin. */
export const basis = (x, y, z, p, k = 1) => Float64Array.of(x[0] * k, y[0] * k, z[0] * k, p[0], x[1] * k, y[1] * k, z[1] * k, p[1], x[2] * k, y[2] * k, z[2] * k, p[2]);
export const at = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
export const dirOf = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[4] * p[0] + m[5] * p[1] + m[6] * p[2], m[8] * p[0] + m[9] * p[1] + m[10] * p[2]];
export const scaleOf = m => hypot(m[0], m[4], m[8]);
/** Undoes a turn, a shift and an even scale. */
export function inverse(m) { const k = 1 / (m[0] * m[0] + m[4] * m[4] + m[8] * m[8]), r = [m[0] * k, m[4] * k, m[8] * k, m[1] * k, m[5] * k, m[9] * k, m[2] * k, m[6] * k, m[10] * k]; return Float64Array.of(r[0], r[1], r[2], -(r[0] * m[3] + r[1] * m[7] + r[2] * m[11]), r[3], r[4], r[5], -(r[3] * m[3] + r[4] * m[7] + r[5] * m[11]), r[6], r[7], r[8], -(r[6] * m[3] + r[7] * m[7] + r[8] * m[11])); }

/** Camera at `eye` looking at `to`. Returns the 4x4 for the shaders, column by column, with the rest that the passes need. */
export function camera(eye, to, fov, aspect, near, far, roll = 0, up = [0, 1, 0], shift = [0, 0]) {
  const z = norm(sub(eye, to)); let x = norm(cross(up, z)), y = cross(z, x); const c = cos(roll), s = sin(roll);[x, y] = [add([x[0] * c, x[1] * c, x[2] * c], y, s), add([y[0] * c, y[1] * c, y[2] * c], x, -s)];
  const t = Math.tan(fov / 2), h = t, w = h * aspect, a = (far + near) / (near - far), b = 2 * far * near / (near - far), v = new Float32Array(16);
  const row = (r, i, k) => { for (let j = 0; j < 3; j++) v[j * 4 + i] = r[j] * k; v[12 + i] = -dot(r, eye) * k; };
  row(x, 0, 1 / w); row(y, 1, 1 / h); for (let j = 0; j < 3; j++) { v[j * 4 + 2] = z[j] * a; v[j * 4 + 3] = -z[j]; } v[14] = -dot(z, eye) * a + b; v[15] = dot(z, eye);
  for (let j = 0; j < 4; j++) { v[j * 4] += v[j * 4 + 3] * shift[0]; v[j * 4 + 1] += v[j * 4 + 3] * shift[1]; }
  return { eye, x, y, z, vp: v, w, h, near, far, shift };
}
/** Where a point lands: x and y from -1 to 1, and its depth in front of the camera. */
export const project = (cam, p) => { const v = cam.vp, w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15]; return [(v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w, (v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13]) / w, w]; };

export class GL {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('no WebGL 2');
    gl.getExtension('OES_texture_float_linear'); this.parallel = gl.getExtension('KHR_parallel_shader_compile'); this.pending = []; this.empty = gl.createVertexArray();
    this.samples = min(4, max(...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES), 0));
  }
  /** Starts a program. Nothing waits for it until `ready` says so. */
  program(name, vs, fs) {
    const gl = this.gl, p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;\n' + s); gl.compileShader(o); gl.attachShader(p, o); return o; });
    gl.linkProgram(p); const P = { p, u: {}, name, sh }; this.pending.push(P); return P;
  }
  ready() {
    const gl = this.gl; this.pending = this.pending.filter(P => {
      if (this.parallel && !gl.getProgramParameter(P.p, this.parallel.COMPLETION_STATUS_KHR)) return true;
      if (!gl.getProgramParameter(P.p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(P.name + ': ' + P.sh.map(s => gl.getShaderInfoLog(s)).join('') + gl.getProgramInfoLog(P.p));
      for (let i = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS); i--;) { const a = gl.getActiveUniform(P.p, i), n = a.name.replace('[0]', ''); P.u[n] = { l: gl.getUniformLocation(P.p, a.name), t: a.type, n: a.size }; }
      return false;
    }); return !this.pending.length;
  }
  /** Binds a program and sets its uniforms. A texture is given as is and gets the next free unit. */
  use(P, vals = {}) {
    const gl = this.gl; if (this.cur !== P) { gl.useProgram(P.p); this.cur = P; P.unit = 0; } P.unit = 0; return this.set(P, vals);
  }
  set(P, vals) {
    const gl = this.gl;
    for (const k in vals) {
      const u = P.u[k], v = vals[k]; if (!u) continue;
      switch (u.t) {
        case gl.FLOAT: u.n > 1 ? gl.uniform1fv(u.l, v) : gl.uniform1f(u.l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(u.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.l, u.n > 1 ? v.flat() : v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.l, v); break;
        case gl.INT: gl.uniform1i(u.l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.l, false, v); break; case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.l, false, v); break;
        default: gl.activeTexture(gl.TEXTURE0 + P.unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); gl.uniform1i(u.l, P.unit++);
      }
    } return P;
  }
  tex(w, h, fmt, filter, wrap, data = null) {
    const gl = this.gl, F = { R16F: [gl.RED, gl.HALF_FLOAT], R8: [gl.RED, gl.UNSIGNED_BYTE], RG16F: [gl.RG, gl.HALF_FLOAT], RGBA8: [gl.RGBA, gl.UNSIGNED_BYTE], R11F_G11F_B10F: [gl.RGB, gl.UNSIGNED_INT_10F_11F_11F_REV], RGBA32F: [gl.RGBA, gl.FLOAT], DEPTH_COMPONENT24: [gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], DEPTH_COMPONENT16: [gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT] }[fmt];
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl[fmt], w, h, 0, F[0], F[1], data);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, filter || gl.LINEAR); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, wrap || gl.CLAMP_TO_EDGE); return t;
  }
  target(w, h, fmt, filter) { const gl = this.gl, tex = this.tex(w, h, fmt, filter), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return { tex, fb, w, h }; }
  drop(t) { if (t) { this.gl.deleteTexture(t.tex); this.gl.deleteFramebuffer(t.fb); } }
  /** Fills a target, or the canvas, with a program. */
  pass(P, to, vals) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, to ? to.w : gl.drawingBufferWidth, to ? to.h : gl.drawingBufferHeight); this.use(P, vals); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
}
