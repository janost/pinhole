// WebGL plumbing and a little vector maths.
export const TAU = Math.PI * 2, { PI, min, max, abs, floor, ceil, round, sin, cos, exp, log2, sqrt, hypot, atan2, sign } = Math;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, mod = (a, n) => ((a % n) + n) % n;
export const ramp = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
/** Moves a towards b, covering the same share of the gap per second at any frame rate. */
export const ease = (a, b, rate, dt) => a + (b - a) * (1 - exp(-rate * dt));
/** A number from 0 to 1 that only depends on n. */
export const hash = n => { let t = Math.imul(n * 7919 | 0, 0x6D2B79F5) + 0x9E3779B9 | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

/** Camera at `eye` looking at `to`: x, y and z are its axes, w and h the half size of the picture one unit away, vp the matrix column by column. */
export function camera(eye, to, up, fov, aspect, roll = 0, near = .012, far = 40) {
  const z = norm(sub(eye, to)); let x = norm(cross(up, z)), y = cross(z, x); const c = cos(roll), s = sin(roll);
  [x, y] = [add([x[0] * c, x[1] * c, x[2] * c], y, s), add([y[0] * c, y[1] * c, y[2] * c], x, -s)];
  // `fov` is the vertical angle on a wide screen. A tall screen gets the same angle across a square and a bit more above and below.
  const h = Math.tan(fov / 2) * max(1, min(1.75, 1.1 / aspect)), w = h * aspect, a = (far + near) / (near - far), b = 2 * far * near / (near - far), v = new Float32Array(16);
  [[x, 1 / w], [y, 1 / h]].forEach(([r, k], i) => { for (let j = 0; j < 3; j++) v[j * 4 + i] = r[j] * k; v[12 + i] = -dot(r, eye) * k; });
  for (let j = 0; j < 3; j++) { v[j * 4 + 2] = z[j] * a; v[j * 4 + 3] = -z[j]; } v[14] = -dot(z, eye) * a + b; v[15] = dot(z, eye);
  return { eye, x, y, z, w, h, vp: v };
}
/** Whether a ball touches the picture. */
export function sees(cam, p, r) {
  const d = sub(p, cam.eye), z = -dot(d, cam.z); if (z < -r) return false;
  return abs(dot(d, cam.x)) - z * cam.w < r * hypot(1, cam.w) && abs(dot(d, cam.y)) - z * cam.h < r * hypot(1, cam.h);
}

export class GL {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('no WebGL 2');
    this.parallel = gl.getExtension('KHR_parallel_shader_compile'); this.pending = []; this.empty = gl.createVertexArray();
    this.samples = min(4, max(...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES), 0));
  }
  /** Starts a program. Nothing waits for it until `ready` says so. */
  program(name, vs, fs) {
    const gl = this.gl, p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n' + s); gl.compileShader(o); gl.attachShader(p, o); return o; });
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
  /** Binds a program and sets the uniforms it has out of `vals`. A texture gets the next free unit. */
  use(P, ...all) {
    const gl = this.gl; gl.useProgram(P.p); P.unit = 0;
    for (const vals of all) for (const k in vals) {
      const u = P.u[k], v = vals[k]; if (!u) continue;
      switch (u.t) {
        case gl.FLOAT: u.n > 1 ? gl.uniform1fv(u.l, v) : gl.uniform1f(u.l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(u.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.l, v); break;
        case gl.INT: gl.uniform1i(u.l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.l, false, v); break;
        default: gl.activeTexture(gl.TEXTURE0 + P.unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); gl.uniform1i(u.l, P.unit++);
      }
    } return P;
  }
  tex(w, h, fmt, filter, data = null) {
    const gl = this.gl, F = { R11F_G11F_B10F: [gl.RGB, gl.UNSIGNED_INT_10F_11F_11F_REV], RGBA32F: [gl.RGBA, gl.FLOAT], RGBA8: [gl.RGBA, gl.UNSIGNED_BYTE] }[fmt], t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl[fmt], w, h, 0, F[0], F[1], data);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, filter || gl.LINEAR); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE); return t;
  }
  target(w, h, fmt = 'R11F_G11F_B10F') { const gl = this.gl, tex = this.tex(w, h, fmt), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return { tex, fb, w, h }; }
  /** The multisampled target everything solid is drawn into. */
  deep(w, h) {
    const gl = this.gl, fb = gl.createFramebuffer(), rb = [[gl.R11F_G11F_B10F, gl.COLOR_ATTACHMENT0], [gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT]].map(([f, a]) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, f, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); return r; });
    return { fb, rb, w, h };
  }
  drop(t) { if (t) { const gl = this.gl; if (t.tex) gl.deleteTexture(t.tex); (t.rb || []).forEach(r => gl.deleteRenderbuffer(r)); gl.deleteFramebuffer(t.fb); } }
  /** Fills a target, or the canvas, with a program. */
  pass(P, to, vals) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, to ? to.w : gl.drawingBufferWidth, to ? to.h : gl.drawingBufferHeight); this.use(P, vals); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  /** A mesh: interleaved floats split by `sizes`, plus an index. `inst` is the number of vec4s each copy gets. */
  mesh(verts, sizes, index, inst = 0) {
    const gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), stride = sizes.reduce((a, b) => a + b) * 4; gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW); let o = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, o); o += n * 4; });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW); gl.bindVertexArray(null);
    const m = { vao, n: index.length, at: sizes.length, inst }; if (inst) { gl.bindVertexArray(vao); for (let i = 0; i < inst; i++) { gl.enableVertexAttribArray(m.at + i); gl.vertexAttribDivisor(m.at + i, 1); } gl.bindVertexArray(null); } return m;
  }
  /** Draws `count` copies of a mesh, whose data starts at copy `first` of the buffer. */
  draw(m, buf, first = 0, count = 1) {
    if (count < 1) return; const gl = this.gl; gl.bindVertexArray(m.vao);
    if (m.inst) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (let i = 0; i < m.inst; i++) gl.vertexAttribPointer(m.at + i, 4, gl.FLOAT, false, m.inst * 16, first * m.inst * 16 + i * 16); }
    gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, count);
  }
}
