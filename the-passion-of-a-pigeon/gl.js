// Small WebGL2 layer and the vector maths everything else leans on. Matrices are column-major Float32Arrays.
'use strict';

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  mad: (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };

// Deterministic random stream, so the bird has the same plumage on every visit.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const M = {
  id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  trs(x, y, z, s = 1) { return new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1]); },
  rx(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
  ry(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
  rz(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
  point(m, p) {
    return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  },
  dir(m, p) {
    return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]];
  },
  persp(fovY, asp, n, f) {
    const t = 1 / Math.tan(fovY / 2);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
  },
  ortho(r, t, n, f) {
    return new Float32Array([1 / r, 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
  },
  look(e, c, up, roll = 0) {
    const f = V.norm(V.sub(c, e));
    let r = V.norm(V.cross(f, up)), u = V.cross(r, f);
    if (roll) {
      const cs = Math.cos(roll), sn = Math.sin(roll), r0 = r;
      r = V.add(V.mul(r, cs), V.mul(u, sn));
      u = V.sub(V.mul(u, cs), V.mul(r0, sn));
    }
    return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -V.dot(r, e), -V.dot(u, e), V.dot(f, e), 1]);
  },
  inv(m) {
    const o = new Float32Array(16), b = [];
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
    b[0] = a00 * a11 - a01 * a10; b[1] = a00 * a12 - a02 * a10; b[2] = a00 * a13 - a03 * a10; b[3] = a01 * a12 - a02 * a11;
    b[4] = a01 * a13 - a03 * a11; b[5] = a02 * a13 - a03 * a12; b[6] = a20 * a31 - a21 * a30; b[7] = a20 * a32 - a22 * a30;
    b[8] = a20 * a33 - a23 * a30; b[9] = a21 * a32 - a22 * a31; b[10] = a21 * a33 - a23 * a31; b[11] = a22 * a33 - a23 * a32;
    const d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]);
    o[0] = (a11 * b[11] - a12 * b[10] + a13 * b[9]) * d; o[1] = (a02 * b[10] - a01 * b[11] - a03 * b[9]) * d;
    o[2] = (a31 * b[5] - a32 * b[4] + a33 * b[3]) * d; o[3] = (a22 * b[4] - a21 * b[5] - a23 * b[3]) * d;
    o[4] = (a12 * b[8] - a10 * b[11] - a13 * b[7]) * d; o[5] = (a00 * b[11] - a02 * b[8] + a03 * b[7]) * d;
    o[6] = (a32 * b[2] - a30 * b[5] - a33 * b[1]) * d; o[7] = (a20 * b[5] - a22 * b[2] + a23 * b[1]) * d;
    o[8] = (a10 * b[10] - a11 * b[8] + a13 * b[6]) * d; o[9] = (a01 * b[8] - a00 * b[10] - a03 * b[6]) * d;
    o[10] = (a30 * b[4] - a31 * b[2] + a33 * b[0]) * d; o[11] = (a21 * b[2] - a20 * b[4] - a23 * b[0]) * d;
    o[12] = (a11 * b[7] - a10 * b[9] - a12 * b[6]) * d; o[13] = (a00 * b[9] - a01 * b[7] + a02 * b[6]) * d;
    o[14] = (a31 * b[1] - a30 * b[3] - a32 * b[0]) * d; o[15] = (a20 * b[3] - a21 * b[1] + a22 * b[0]) * d;
    return o;
  },
};
const chain = (...ms) => ms.reduce(M.mul);

/** Wraps a WebGL2 context with the handful of helpers the film needs. */
class GPU {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is unavailable');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('Float render targets are unavailable');
    gl.getExtension('OES_texture_float_linear');
    this.empty = gl.createVertexArray();
  }

  // Programs link in parallel; status is only read on first use so the driver can compile them side by side.
  program(name, vs, fs) {
    const gl = this.gl, p = gl.createProgram(), sh = [];
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp sampler2DShadow;\n' + src);
      gl.compileShader(s); gl.attachShader(p, s); sh.push(s);
    }
    gl.linkProgram(p);
    return { name, p, sh, u: null };
  }

  use(pr, uniforms = {}) {
    const gl = this.gl;
    if (!pr.u) {
      if (!gl.getProgramParameter(pr.p, gl.LINK_STATUS)) {
        const log = pr.sh.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(pr.p);
        throw new Error(pr.name + ': ' + log);
      }
      pr.u = {};
      const n = gl.getProgramParameter(pr.p, gl.ACTIVE_UNIFORMS);
      let unit = 0;
      gl.useProgram(pr.p);
      for (let i = 0; i < n; i++) {
        const a = gl.getActiveUniform(pr.p, i), key = a.name.replace(/\[0\]$/, '');
        const e = pr.u[key] = { loc: gl.getUniformLocation(pr.p, a.name), type: a.type, size: a.size };
        if (a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_3D || a.type === gl.SAMPLER_2D_SHADOW) { e.unit = unit++; gl.uniform1i(e.loc, e.unit); }
      }
    }
    gl.useProgram(pr.p);
    this.cur = pr;
    this.set(uniforms);
  }

  set(uniforms) {
    const gl = this.gl;
    for (const k in uniforms) {
      const e = this.cur.u[k]; if (!e) continue;
      const v = uniforms[k];
      switch (e.type) {
        case gl.FLOAT: e.size > 1 ? gl.uniform1fv(e.loc, v) : gl.uniform1f(e.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(e.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(e.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(e.loc, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(e.loc, false, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(e.loc, v); break;
        case gl.SAMPLER_3D: gl.activeTexture(gl.TEXTURE0 + e.unit); gl.bindTexture(gl.TEXTURE_3D, v.t); break;
        default: gl.activeTexture(gl.TEXTURE0 + e.unit); gl.bindTexture(gl.TEXTURE_2D, v.t || v);
      }
    }
  }

  texture(w, h, internal, format, type, filter, data = null, wrap) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE);
    return { t, w, h };
  }

  // Colour target; `depth` also attaches a sampleable depth texture, `samples` makes it a multisampled renderbuffer pair.
  target(w, h, { internal, depth = false, samples = 0, color = true } = {}) {
    const gl = this.gl, f = gl.createFramebuffer();
    internal = internal || gl.RGBA16F;
    const o = { f, w, h, tex: [] };
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    if (samples) {
      o.rb = [gl.createRenderbuffer(), gl.createRenderbuffer()];
      gl.bindRenderbuffer(gl.RENDERBUFFER, o.rb[0]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, internal, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, o.rb[0]);
      gl.bindRenderbuffer(gl.RENDERBUFFER, o.rb[1]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, o.rb[1]);
    } else {
      if (color) {
        const isR11 = internal === gl.R11F_G11F_B10F, is10 = internal === gl.RGB10_A2;
        const c = this.texture(w, h, internal, isR11 ? gl.RGB : gl.RGBA, is10 ? gl.UNSIGNED_INT_2_10_10_10_REV : gl.HALF_FLOAT, gl.LINEAR);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c.t, 0);
        o.t = c.t; o.tex.push(c.t);
      } else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
      if (depth) {
        const d = this.texture(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, color ? gl.NEAREST : gl.LINEAR);
        if (!color) {
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
        }
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d.t, 0);
        o.d = d; o.tex.push(d.t);
      }
    }
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Incomplete framebuffer ' + st);
    return o;
  }

  free(o) {
    if (!o) return;
    const gl = this.gl;
    gl.deleteFramebuffer(o.f); o.tex.forEach(t => gl.deleteTexture(t)); (o.rb || []).forEach(r => gl.deleteRenderbuffer(r));
  }

  bind(o, w, h) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, o ? o.f : null);
    gl.viewport(0, 0, o ? o.w : w, o ? o.h : h);
  }

  // Full-screen triangle.
  blit(pr, uniforms) {
    const gl = this.gl;
    this.use(pr, uniforms);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // attrs: one entry per buffer, { data, stride, layout: [[location, size, offset]], div }, counted in floats.
  vao(attrs, index) {
    const gl = this.gl, v = gl.createVertexArray();
    gl.bindVertexArray(v);
    for (const a of attrs) {
      const b = a.buffer || gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      if (a.data) gl.bufferData(gl.ARRAY_BUFFER, a.data, gl.STATIC_DRAW);
      for (const [loc, size, offset] of a.layout) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, a.stride * 4, offset * 4);
        if (a.div) gl.vertexAttribDivisor(loc, a.div);
      }
    }
    if (index) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    return v;
  }
}
