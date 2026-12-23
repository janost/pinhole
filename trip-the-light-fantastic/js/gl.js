// WebGL plumbing and a little vector maths.
export const TAU = Math.PI * 2, { PI, min, max, abs, floor, ceil, round, sin, cos, exp, sqrt, hypot, atan2, pow } = Math;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, mod = (a, n) => ((a % n) + n) % n;
/** Smoothstep from a to b. */
export const ramp = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
/** Moves a towards b, covering the same share of the gap per second at any frame rate. */
export const ease = (a, b, rate, dt) => a + (b - a) * (1 - exp(-rate * dt));
/** A number from 0 to 1 that only depends on n. */
export const hash = n => { let t = Math.imul(n * 8191 | 0, 0x6D2B79F5) + 0x9E3779B9 | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

/** The rotation that turns by `yaw` about the vertical and then tips the vertical over to `up`. */
export function stance(yaw, up) {
  const u = norm(up), w = 1 + u[1], t = w < 1e-4 ? [1, 0, 0, 0] : [u[2], 0, -u[0], w], l = hypot(...t), [x, , z, k] = t.map(v => v / l), s = sin(yaw / 2), c = cos(yaw / 2);
  return [x * c - z * s, k * s, z * c + x * s, k * c];
}

/** Camera at `eye` looking at `to`. w and h are the half size of the picture one unit away, vp the matrix column by column. */
export function camera(eye, to, fov, aspect, roll = 0, near = .08, far = 1200) {
  const z = norm(sub(eye, to)); let x = norm(cross([0, 1, 0], z)), y = cross(z, x); const c = cos(roll), s = sin(roll);
  [x, y] = [add([x[0] * c, x[1] * c, x[2] * c], y, s), add([y[0] * c, y[1] * c, y[2] * c], x, -s)];
  // `fov` is the vertical angle on a wide screen. A tall screen gets the same angle across a square and more above and below.
  return lens(eye, x, y, z, Math.tan(fov / 2) * max(1, min(1.7, 1.15 / aspect)), aspect, near, far);
}
export function lens(eye, x, y, z, h, aspect, near = .08, far = 1200) {
  const w = h * aspect, a = (far + near) / (near - far), b = 2 * far * near / (near - far), v = new Float32Array(16);
  [[x, 1 / w], [y, 1 / h]].forEach(([r, k], i) => { for (let j = 0; j < 3; j++) v[j * 4 + i] = r[j] * k; v[12 + i] = -dot(r, eye) * k; });
  for (let j = 0; j < 3; j++) { v[j * 4 + 2] = z[j] * a; v[j * 4 + 3] = -z[j]; } v[14] = -dot(z, eye) * a + b; v[15] = dot(z, eye);
  return { eye, x, y, z, w, h, vp: v };
}
const FACES = [[[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]];
/** The camera that fills one face of a cube map. */
export const face = (eye, i) => { const [x, y, f] = FACES[i]; return lens(eye, x, y, f.map(v => -v), 1, 1); };
/** The same camera, seeing everything upside down in the floor. */
export const upsideDown = c => { const v = c.vp.slice(), f = a => [a[0], -a[1], a[2]]; for (let i = 4; i < 8; i++) v[i] = -v[i]; return { ...c, vp: v, eye: f(c.eye), x: f(c.x), y: f(c.y), z: f(c.z) }; };
/** Whether a ball touches the picture. */
export function sees(cam, p, r) {
  const d = sub(p, cam.eye), z = -dot(d, cam.z); if (z < -r) return false;
  return abs(dot(d, cam.x)) - z * cam.w < r * hypot(1, cam.w) && abs(dot(d, cam.y)) - z * cam.h < r * hypot(1, cam.h);
}

export class GL {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('no WebGL 2');
    gl.getExtension('OES_texture_float_linear'); this.parallel = gl.getExtension('KHR_parallel_shader_compile'); this.sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    this.pending = []; this.empty = gl.createVertexArray(); this.samples = min(4, max(...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES), 0));
  }
  /** Starts a program. Nothing waits for it until `ready` says so. */
  program(name, vs, fs) {
    const gl = this.gl, p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube;\n' + s); gl.compileShader(o); gl.attachShader(p, o); return o; });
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
  /** Binds a program and sets the uniforms it has out of each bag of values. A texture gets the next free unit. */
  use(P, ...bags) {
    const gl = this.gl; gl.useProgram(P.p); P.unit = 0; for (const bag of bags) this.set(P, bag); return P;
  }
  set(P, bag) {
    const gl = this.gl;
    for (const k in bag) {
      const u = P.u[k], v = bag[k]; if (!u || v === undefined) continue;
      switch (u.t) {
        case gl.FLOAT: u.n > 1 ? gl.uniform1fv(u.l, v) : gl.uniform1f(u.l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(u.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.l, v); break;
        case gl.INT: u.n > 1 ? gl.uniform1iv(u.l, v) : gl.uniform1i(u.l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.l, false, v); break;
        default: { const cube = u.t === gl.SAMPLER_CUBE; gl.activeTexture(gl.TEXTURE0 + P.unit); gl.bindTexture(cube ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D, v.tex || v); gl.uniform1i(u.l, P.unit++); }
      }
    }
  }
  /** A texture. `how`: mips, near (no filtering), wrap and wrapT (gl constant names). */
  tex(w, h, fmt, how = {}, data = null) {
    const gl = this.gl, F = { R11F_G11F_B10F: [gl.RGB, gl.UNSIGNED_INT_10F_11F_11F_REV], RGBA32F: [gl.RGBA, gl.FLOAT], RGBA16F: [gl.RGBA, gl.HALF_FLOAT], RGBA8: [gl.RGBA, gl.UNSIGNED_BYTE] }[fmt], tex = gl.createTexture(), T = gl.TEXTURE_2D;
    gl.bindTexture(T, tex); if (how.mips) { gl.texStorage2D(T, floor(Math.log2(max(w, h))) + 1, gl[fmt], w, h); if (this.sharp && how.sharp) gl.texParameterf(T, this.sharp.TEXTURE_MAX_ANISOTROPY_EXT, how.sharp); } else gl.texImage2D(T, 0, gl[fmt], w, h, 0, F[0], F[1], data);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, how.near ? gl.NEAREST : how.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, how.near ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl[how.wrap || 'CLAMP_TO_EDGE']); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl[how.wrapT || how.wrap || 'CLAMP_TO_EDGE']);
    return { tex, w, h, fmt };
  }
  target(w, h, fmt = 'R11F_G11F_B10F', how) { const gl = this.gl, t = this.tex(w, h, fmt, how), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0); return { ...t, fb }; }
  /** A cube map with a framebuffer for each face. */
  cube(n, fmt = 'RGBA8', depth = false) {
    const gl = this.gl, tex = gl.createTexture(), T = gl.TEXTURE_CUBE_MAP; gl.bindTexture(T, tex); gl.texStorage2D(T, floor(Math.log2(n)) + 1, gl[fmt], n, n);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); const rb = depth && gl.createRenderbuffer(); if (rb) { gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, n, n); }
    const faces = [0, 1, 2, 3, 4, 5].map(i => { const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, tex, 0); if (rb) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); return { fb, w: n, h: n }; });
    return { tex, faces, n };
  }
  mips(t, kind = 'TEXTURE_2D') { const gl = this.gl; gl.bindTexture(gl[kind], t.tex); gl.generateMipmap(gl[kind]); }
  /** A target with depth, multisampled when n > 0. */
  deep(w, h, n = this.samples) {
    const gl = this.gl, fb = gl.createFramebuffer(), rb = [[gl.R11F_G11F_B10F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([f, a]) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); return r; });
    return { fb, rb, w, h };
  }
  resolve(from, to) { const gl = this.gl; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.fb); gl.blitFramebuffer(0, 0, from.w, from.h, 0, 0, to.w, to.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }
  drop(t) { if (t) { const gl = this.gl; if (t.tex) gl.deleteTexture(t.tex); (t.rb || []).forEach(r => gl.deleteRenderbuffer(r)); gl.deleteFramebuffer(t.fb); } }
  onto(to) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, to ? to.w : gl.drawingBufferWidth, to ? to.h : gl.drawingBufferHeight); }
  /** Fills a target, or the canvas, with a program. */
  pass(P, to, ...bags) { const gl = this.gl; this.onto(to); this.use(P, ...bags); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  /** A mesh: interleaved floats split by `sizes`, plus an index. */
  mesh(verts, sizes, index, usage = 'STATIC_DRAW') {
    const gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), stride = sizes.reduce((a, b) => a + b) * 4; gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts instanceof Float32Array ? verts : new Float32Array(verts), gl[usage]); let o = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, o); o += n * 4; });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, vb, n: index.length };
  }
  draw(m, copies = 1) { const gl = this.gl; if (!copies) return; gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, copies); }
}
export const FULL = `out vec2 uv; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; uv = p; gl_Position = vec4(p * 2. - 1., 0, 1); }`;
