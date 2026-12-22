// Small WebGL2 layer: programs with reflected uniforms, textures, targets, meshes, mat4.
'use strict';

let gl;

function initGL(canvas) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return false;
  gl.getExtension('OES_texture_float_linear');
  gl.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  gl.getExtension('KHR_parallel_shader_compile');
  gl.fsTri = gl.createVertexArray();
  return true;
}

const SETTERS = {
  0x1406: (l, v) => gl.uniform1f(l, v), 0x8b50: (l, v) => gl.uniform2fv(l, v), 0x8b51: (l, v) => gl.uniform3fv(l, v),
  0x8b52: (l, v) => gl.uniform4fv(l, v), 0x1404: (l, v) => gl.uniform1i(l, v), 0x8b5c: (l, v) => gl.uniformMatrix4fv(l, false, v),
};
const FLOAT_ARRAY = (l, v) => (typeof v === 'number' ? gl.uniform1f(l, v) : gl.uniform1fv(l, v));

// Programs are created in one burst and linked lazily on first use, so the driver can compile them in parallel.
class Program {
  constructor(name, vs, fs) {
    this.name = name;
    this.p = gl.createProgram();
    this.sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(this.p, s);
      return s;
    });
    ['aPos', 'aNor', 'aMat', 'aUv', 'iA', 'iB', 'iC'].forEach((n, i) => gl.bindAttribLocation(this.p, i, n));
    gl.linkProgram(this.p);
  }
  finish() {
    if (this.u) return;
    if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) {
      throw new Error(this.name + ': ' + this.sh.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(this.p));
    }
    this.u = {}; this.t = {};
    gl.useProgram(this.p);
    let unit = 0;
    for (let i = 0; i < gl.getProgramParameter(this.p, gl.ACTIVE_UNIFORMS); i++) {
      const a = gl.getActiveUniform(this.p, i), n = a.name.replace('[0]', ''), l = gl.getUniformLocation(this.p, a.name);
      if (a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_3D) { gl.uniform1i(l, unit); this.t[n] = unit++; }
      else this.u[n] = [l, a.type === 0x1406 ? FLOAT_ARRAY : SETTERS[a.type]];
    }
  }
  // Applies every known uniform/texture found in the given bags; later bags win.
  use(...bags) {
    this.finish();
    gl.useProgram(this.p);
    for (const b of bags) for (const k in b) {
      const v = b[k];
      if (k in this.t) { gl.activeTexture(gl.TEXTURE0 + this.t[k]); gl.bindTexture(v.target || gl.TEXTURE_2D, v.tex); }
      else if (k in this.u) this.u[k][1](this.u[k][0], v);
    }
    return this;
  }
}

function makeTex(w, h, { ifmt = gl.RGBA16F, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, mips = false, aniso = 0 } = {}) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, ifmt, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  if (aniso && gl.aniso) gl.texParameterf(gl.TEXTURE_2D, gl.aniso.TEXTURE_MAX_ANISOTROPY_EXT, aniso);
  return { tex, w, h, mips };
}

// A colour target, optionally with a sampleable depth texture.
function makeTarget(w, h, opts = {}) {
  const t = makeTex(w, h, opts);
  t.fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  if (opts.depth) {
    t.depth = makeTex(w, h, { ifmt: gl.DEPTH_COMPONENT24, filter: gl.NEAREST });
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.depth.tex, 0);
  }
  return t;
}

function makeMSAA(w, h, samples, ifmt) {
  const t = { w, h, fbo: gl.createFramebuffer(), rb: [] };
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
  for (const [f, at] of [[ifmt, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
    const r = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, r);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r);
    t.rb.push(r);
  }
  return t;
}

function dropTarget(t) {
  if (!t) return;
  gl.deleteFramebuffer(t.fbo);
  if (t.tex) gl.deleteTexture(t.tex);
  if (t.depth) gl.deleteTexture(t.depth.tex);
  (t.rb || []).forEach((r) => gl.deleteRenderbuffer(r));
}

function bindTarget(t) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
  if (t) gl.viewport(0, 0, t.w, t.h); else gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
}

function fsPass(prog, target, ...bags) {
  if (target !== undefined) bindTarget(target);
  prog.use(...bags);
  gl.bindVertexArray(gl.fsTri);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function genMips(t) { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); }

// Mesh layout: position 3, normal 3, material 1, uv 2. Instances: up to three vec4s.
function makeMesh(data, instances, perInst = 4) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  let o = 0;
  [3, 3, 1, 2].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, o); o += n * 4; });
  const m = { vao, n: data.length / 9, count: 0, vb };
  if (instances) {
    m.ib = gl.createBuffer(); m.stride = perInst; m.count = instances.length / perInst;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.ib);
    gl.bufferData(gl.ARRAY_BUFFER, instances, gl.DYNAMIC_DRAW);
    for (let i = 0; i < perInst / 4; i++) {
      gl.enableVertexAttribArray(4 + i);
      gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, perInst * 4, i * 16);
      gl.vertexAttribDivisor(4 + i, 1);
    }
  }
  gl.bindVertexArray(null);
  return m;
}

function drawMesh(m, count = m.count, mode = gl.TRIANGLES) {
  gl.bindVertexArray(m.vao);
  if (m.ib) { if (count > 0) gl.drawArraysInstanced(mode, 0, m.n, count); }
  else {
    gl.vertexAttrib4f(4, 0, 0, 0, 1); gl.vertexAttrib4f(5, 1, 0, 1, 0); gl.vertexAttrib4f(6, 0, 0, 0, 0);
    gl.drawArrays(mode, 0, m.n);
  }
}

/* ---- maths ---- */
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => a.map((x, i) => x + (b[i] - x) * t),
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const M = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
  persp(fovy, asp, n, f) {
    const t = 1 / Math.tan(fovy / 2);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
  },
  // Rows r,u,b are the camera axes; eye its position.
  view(eye, r, u, b) {
    return new Float32Array([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -V.dot(r, eye), -V.dot(u, eye), -V.dot(b, eye), 1]);
  },
  trs(p, yaw = 0, pitch = 0, roll = 0, s = 1) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll);
    // Ry * Rx * Rz
    return new Float32Array([
      s * (cy * cz + sy * sx * sz), s * cx * sz, s * (-sy * cz + cy * sx * sz), 0,
      s * (-cy * sz + sy * sx * cz), s * cx * cz, s * (sy * sz + cy * sx * cz), 0,
      s * sy * cx, s * -sx, s * cy * cx, 0, p[0], p[1], p[2], 1]);
  },
  pt(m, p, w = 1) { return [0, 1, 2].map((i) => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i] * w); },
  inv(m) {
    const o = new Float32Array(16), a = Array.from(m);
    const b = [];
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) b.push(a[i] * a[4 + j] - a[j] * a[4 + i]);
    const c = [];
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) c.push(a[8 + i] * a[12 + j] - a[8 + j] * a[12 + i]);
    // b,c order: 01 02 03 12 13 23
    const d = 1 / (b[0] * c[5] - b[1] * c[4] + b[2] * c[3] + b[3] * c[2] - b[4] * c[1] + b[5] * c[0]);
    o[0] = (a[5] * c[5] - a[6] * c[4] + a[7] * c[3]) * d;
    o[1] = (a[2] * c[4] - a[1] * c[5] - a[3] * c[3]) * d;
    o[2] = (a[13] * b[5] - a[14] * b[4] + a[15] * b[3]) * d;
    o[3] = (a[10] * b[4] - a[9] * b[5] - a[11] * b[3]) * d;
    o[4] = (a[6] * c[2] - a[4] * c[5] - a[7] * c[1]) * d;
    o[5] = (a[0] * c[5] - a[2] * c[2] + a[3] * c[1]) * d;
    o[6] = (a[14] * b[2] - a[12] * b[5] - a[15] * b[1]) * d;
    o[7] = (a[8] * b[5] - a[10] * b[2] + a[11] * b[1]) * d;
    o[8] = (a[4] * c[4] - a[5] * c[2] + a[7] * c[0]) * d;
    o[9] = (a[1] * c[2] - a[0] * c[4] - a[3] * c[0]) * d;
    o[10] = (a[12] * b[4] - a[13] * b[2] + a[15] * b[0]) * d;
    o[11] = (a[9] * b[2] - a[8] * b[4] - a[11] * b[0]) * d;
    o[12] = (a[5] * c[1] - a[4] * c[3] - a[6] * c[0]) * d;
    o[13] = (a[0] * c[3] - a[1] * c[1] + a[2] * c[0]) * d;
    o[14] = (a[13] * b[1] - a[12] * b[3] - a[14] * b[0]) * d;
    o[15] = (a[8] * b[3] - a[9] * b[1] + a[10] * b[0]) * d;
    return o;
  },
};
