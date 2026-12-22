'use strict';
/* Small WebGL2 layer: programs with typed uniform setters, textures, render targets, one shared UBO. */

const GLX = (() => {
  let gl;

  function init(canvas) {
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    if (!gl.getExtension('EXT_color_buffer_float')) return null;
    api.floatLinear = !!gl.getExtension('OES_texture_float_linear');
    gl.getExtension('EXT_float_blend');
    gl.getExtension('KHR_parallel_shader_compile');
    api.gl = gl;
    api.vao0 = gl.createVertexArray();
    return gl;
  }

  function compile(type, src, name) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  }

  const SETTERS = {
    0x1406: (l, v) => gl.uniform1f(l, v), 0x8B50: (l, v) => gl.uniform2fv(l, v),
    0x8B51: (l, v) => gl.uniform3fv(l, v), 0x8B52: (l, v) => gl.uniform4fv(l, v),
    0x1404: (l, v) => gl.uniform1i(l, v), 0x8B5C: (l, v) => gl.uniformMatrix4fv(l, false, v),
  };
  const SAMPLERS = { 0x8B5E: 0x0DE1, 0x8B5F: 0x806F, 0x8DC1: 0x8C1A, 0x8B62: 0x0DE1 };

  /* Linking is lazy so the driver can compile every program in parallel first. */
  class Program {
    constructor(vs, fs, name) {
      this.name = name;
      const head = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler3D;precision highp sampler2DShadow;\n';
      this.vs = compile(gl.VERTEX_SHADER, head + vs, name);
      this.fs = compile(gl.FRAGMENT_SHADER, head + fs, name);
      this.p = gl.createProgram();
      gl.attachShader(this.p, this.vs); gl.attachShader(this.p, this.fs);
      gl.linkProgram(this.p);
      this.ready = false;
    }
    done() { const e = gl.getExtension('KHR_parallel_shader_compile'); return !e || gl.getProgramParameter(this.p, e.COMPLETION_STATUS_KHR); }
    finish() {
      if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) {
        const log = (gl.getShaderInfoLog(this.vs) || '') + (gl.getShaderInfoLog(this.fs) || '') + (gl.getProgramInfoLog(this.p) || '');
        throw new Error('shader ' + this.name + ': ' + log);
      }
      this.u = {};
      let unit = 0;
      gl.useProgram(this.p);
      const n = gl.getProgramParameter(this.p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const a = gl.getActiveUniform(this.p, i);
        const loc = gl.getUniformLocation(this.p, a.name);
        if (!loc) continue;
        const nm = a.name.replace('[0]', '');
        if (SAMPLERS[a.type]) { gl.uniform1i(loc, unit); this.u[nm] = { unit: unit++, target: SAMPLERS[a.type] }; }
        else this.u[nm] = { loc, set: SETTERS[a.type] };
      }
      const b = gl.getUniformBlockIndex(this.p, 'Frame');
      if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(this.p, b, 0);
      this.ready = true;
    }
    use(vals) {
      if (!this.ready) this.finish();
      gl.useProgram(this.p);
      if (vals) this.set(vals);
      return this;
    }
    set(vals) {
      for (const k in vals) {
        const u = this.u[k];
        if (!u) continue;
        if (u.set) u.set(u.loc, vals[k]);
        else { gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(u.target, vals[k].tex || vals[k]); }
      }
      return this;
    }
  }

  const FMT = {
    rgba16f: ['RGBA16F', 'RGBA', 'HALF_FLOAT'], rgba32f: ['RGBA32F', 'RGBA', 'FLOAT'], r32f: ['R32F', 'RED', 'FLOAT'],
    rgba8: ['RGBA8', 'RGBA', 'UNSIGNED_BYTE'], srgba8: ['SRGB8_ALPHA8', 'RGBA', 'UNSIGNED_BYTE'],
    depth: ['DEPTH_COMPONENT24', 'DEPTH_COMPONENT', 'UNSIGNED_INT'], r11: ['R11F_G11F_B10F', 'RGB', 'HALF_FLOAT'],
  };

  function texture(w, h, fmt, opt = {}) {
    const [i, f, t] = FMT[fmt].map(k => gl[k]);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (opt.source) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, opt.flip !== false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!opt.premul);
      gl.texImage2D(gl.TEXTURE_2D, 0, i, f, t, opt.source);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    } else gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, opt.data || null);
    const filt = opt.nearest ? gl.NEAREST : gl.LINEAR;
    const mip = opt.mip ? gl.LINEAR_MIPMAP_LINEAR : filt;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt);
    const wr = opt.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, opt.wrapS ? gl[opt.wrapS] : wr);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
    if (opt.mip && (opt.data || opt.source)) gl.generateMipmap(gl.TEXTURE_2D);
    return { tex, w, h, fmt };
  }

  /* color: format or null, depth: true for a sampled depth texture */
  function target(w, h, color, opt = {}) {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const t = { fb, w, h };
    if (color) {
      t.color = texture(w, h, color, opt); t.tex = t.color.tex;
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    }
    if (opt.depth) {
      t.depth = texture(w, h, 'depth', { nearest: true });
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.depth.tex, 0);
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('target incomplete ' + color);
    return t;
  }

  function msaaTarget(w, h, samples) {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const c = gl.createRenderbuffer(), d = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, c);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('msaa incomplete');
    return { fb, w, h, c, d };
  }

  function free(t) {
    if (!t) return;
    gl.deleteFramebuffer(t.fb);
    if (t.tex) gl.deleteTexture(t.tex);
    if (t.depth) gl.deleteTexture(t.depth.tex);
    if (t.c) gl.deleteRenderbuffer(t.c);
    if (t.d) gl.deleteRenderbuffer(t.d);
  }

  function bind(t) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
    if (t) gl.viewport(0, 0, t.w, t.h); else gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
  }

  function fullscreen() { gl.bindVertexArray(api.vao0); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  /* attribs: [[location, size, floatOffset], ...], interleaved; inst: same for the instance buffer */
  function mesh(data, stride, attribs, index, inst, instStride, instAttribs) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [l, s, o] of attribs) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, stride * 4, o * 4); }
    const m = { vao, vb, count: data.length / stride, instances: 0 };
    if (index) {
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      m.count = index.length; m.type = index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; m.indexed = true;
    }
    if (inst) {
      m.ivb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, m.ivb);
      gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW);
      for (const [l, s, o] of instAttribs) {
        gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, instStride * 4, o * 4); gl.vertexAttribDivisor(l, 1);
      }
      m.instances = inst.length / instStride;
    }
    gl.bindVertexArray(null);
    return m;
  }

  function draw(m, instances = m.instances, mode = gl.TRIANGLES) {
    gl.bindVertexArray(m.vao);
    if (m.indexed) {
      if (instances) gl.drawElementsInstanced(mode, m.count, m.type, 0, instances);
      else gl.drawElements(mode, m.count, m.type, 0);
    } else if (instances) gl.drawArraysInstanced(mode, 0, m.count, instances);
    else gl.drawArrays(mode, 0, m.count);
  }

  /* Grid of (u,v) vertices as a triangle mesh; positions come from the vertex shader. */
  function grid(nu, nv) {
    const d = new Float32Array((nu + 1) * (nv + 1) * 2), ix = new Uint32Array(nu * nv * 6);
    let k = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { d[k++] = i / nu; d[k++] = j / nv; }
    k = 0;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, e = c + 1;
      ix[k++] = a; ix[k++] = b; ix[k++] = c; ix[k++] = b; ix[k++] = e; ix[k++] = c;
    }
    return mesh(d, 2, [[0, 2, 0]], ix);
  }

  const api = { init, Program, texture, target, msaaTarget, free, bind, fullscreen, mesh, draw, grid };
  return api;
})();

/* Column-major 4x4 helpers */
const M4 = {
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
  ortho(l, r, b, t, n, f) {
    return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
  },
  look(e, c, up = [0, 1, 0]) {
    const z = V3.norm(V3.sub(e, c)), x = V3.norm(V3.cross(up, z)), y = V3.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V3.dot(x, e), -V3.dot(y, e), -V3.dot(z, e), 1]);
  },
  inv(m) {
    const a = [], n = 4;
    for (let r = 0; r < 4; r++) { a.push([]); for (let c = 0; c < 4; c++) a[r].push(m[c * 4 + r]); for (let c = 0; c < 4; c++) a[r].push(r === c ? 1 : 0); }
    for (let i = 0; i < n; i++) {
      let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
      [a[i], a[p]] = [a[p], a[i]];
      const d = a[i][i]; for (let c = 0; c < 8; c++) a[i][c] /= d;
      for (let r = 0; r < n; r++) if (r !== i) { const f = a[r][i]; for (let c = 0; c < 8; c++) a[r][c] -= f * a[i][c]; }
    }
    const o = new Float32Array(16);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][4 + c];
    return o;
  },
};
const V3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
