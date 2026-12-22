// Small WebGL2 helpers and the vector maths everything else uses.
'use strict';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)],
  // Rodrigues rotation of v about unit axis k
  rot: (v, k, a) => {
    const c = Math.cos(a), s = Math.sin(a), d = V.dot(k, v) * (1 - c), x = V.cross(k, v);
    return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d];
  },
};

// Column-major 4x4 matrices.
const M = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  perspective(fovy, aspect, n, f) {
    const t = 1 / Math.tan(fovy / 2);
    return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
  },
  ortho(s, n, f) {
    return new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]);
  },
  look(eye, at, up) {
    const z = V.norm(V.sub(eye, at)), x = V.norm(V.cross(up, z)), y = V.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1]);
  },
};

function createGL(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const vao = gl.createVertexArray();

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  }

  // Programs link lazily so the driver can compile them all in parallel.
  function program(name, vs, fs) {
    const p = gl.createProgram();
    const v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, v); gl.attachShader(p, f);
    gl.linkProgram(p);
    const prog = { name, p, u: null, units: 0 };
    prog.ready = () => {
      if (prog.u) return;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw new Error(name + ': ' + (gl.getShaderInfoLog(v) || '') + (gl.getShaderInfoLog(f) || '') + gl.getProgramInfoLog(p));
      prog.u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const info = gl.getActiveUniform(p, i), key = info.name.replace('[0]', '');
        const loc = gl.getUniformLocation(p, info.name);
        prog.u[key] = { loc, type: info.type, unit: isSampler(info.type) ? prog.units++ : -1 };
      }
    };
    return prog;
  }

  const isSampler = t => t === gl.SAMPLER_2D || t === gl.SAMPLER_CUBE || t === gl.SAMPLER_2D_SHADOW;

  function set(prog, values) {
    for (const k in values) {
      const u = prog.u[k], x = values[k];
      if (!u || x == null) continue;
      switch (u.type) {
        case gl.FLOAT: x.length ? gl.uniform1fv(u.loc, x) : gl.uniform1f(u.loc, x); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, x); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, x); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, x); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, x); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, x); break;
        case gl.INT: gl.uniform1i(u.loc, x); break;
        default:
          gl.activeTexture(gl.TEXTURE0 + u.unit);
          gl.bindTexture(x.target, x.tex);
          gl.bindSampler(u.unit, u.type === gl.SAMPLER_2D_SHADOW ? shadowSampler : null);
          gl.uniform1i(u.loc, u.unit);
      }
    }
  }

  const shadowSampler = gl.createSampler();
  gl.samplerParameteri(shadowSampler, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.samplerParameteri(shadowSampler, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.samplerParameteri(shadowSampler, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.samplerParameteri(shadowSampler, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.samplerParameteri(shadowSampler, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.samplerParameteri(shadowSampler, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  function use(prog, ...sets) {
    prog.ready();
    gl.useProgram(prog.p);
    for (const s of sets) set(prog, s);
  }

  // fmt: rgba16f | rgba32f | rgba8 | r8 | depth
  const FMT = {
    rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT],
    rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE],
    r11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT],
    depth: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT],
  };
  function texture(w, h, fmt, { data = null, filter = 'linear', wrap = 'clamp', mips = false, anisotropy = 0 } = {}) {
    const tex = gl.createTexture(), [i, f, t] = FMT[fmt];
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, data);
    const F = filter === 'linear' ? gl.LINEAR : gl.NEAREST, W = wrap === 'repeat' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : F);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, F);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, W);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, W);
    if (anisotropy && aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, anisotropy);
    if (mips && data) gl.generateMipmap(gl.TEXTURE_2D);
    return { tex, w, h, target: gl.TEXTURE_2D };
  }
  function mipmap(t) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(t.target, t.tex); gl.generateMipmap(t.target); }

  function target(w, h, texs, depth = null) {
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    texs.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.tex, 0));
    if (texs.length > 1) gl.drawBuffers(texs.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    if (!texs.length) { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.tex, 0);
    return { fbo, w, h, tex: texs[0], texs };
  }
  function multisampled(w, h, samples) {
    const fbo = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, c);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    return { fbo, w, h, dispose() { gl.deleteFramebuffer(fbo); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); } };
  }
  function bind(t, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
    gl.viewport(0, 0, t ? t.w : w, t ? t.h : h);
  }
  function fullscreen() { gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function dispose(t) { if (!t) return; t.texs.forEach(x => gl.deleteTexture(x.tex)); gl.deleteFramebuffer(t.fbo); }

  return { gl, vao, program, use, texture, mipmap, target, multisampled, bind, fullscreen, dispose };
}
