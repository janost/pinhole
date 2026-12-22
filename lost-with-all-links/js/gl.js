'use strict';
// Small math and WebGL2 helpers. Matrices are column-major Float32Arrays.

const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mix: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

const Q = {
  axis: (x, y, z, a) => { const s = Math.sin(a / 2), l = Math.hypot(x, y, z); return [x / l * s, y / l * s, z / l * s, Math.cos(a / 2)]; },
  mul: (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  /** Euler angles in degrees, applied x first, then z, then y (heading last). */
  euler: (x, y, z) => { const r = Math.PI / 180; return Q.mul(Q.axis(0, 1, 0, y * r), Q.mul(Q.axis(0, 0, 1, z * r), Q.axis(1, 0, 0, x * r))); },
  slerp: (a, b, t) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
    if (d < 0) { d = -d; s = -1; }
    let u = 1 - t, v = t;
    if (d < .9995) { const o = Math.acos(d), n = Math.sin(o); u = Math.sin((1 - t) * o) / n; v = Math.sin(t * o) / n; }
    v *= s;
    const r = [a[0] * u + b[0] * v, a[1] * u + b[1] * v, a[2] * u + b[2] * v, a[3] * u + b[3] * v], l = Math.hypot(...r);
    return r.map(c => c / l);
  },
  rot: (q, v) => {
    const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
    return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
  },
};

const M = {
  ident: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul: (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  persp: (fovy, asp, n, f) => { const t = 1 / Math.tan(fovy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); },
  view: (e, f, up) => {
    const z = V.norm(V.mul(f, -1)), x = V.norm(V.cross(up, z)), y = V.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]);
  },
  fromQT: (q, t) => {
    const [x, y, z, w] = q;
    return new Float32Array([1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, t[0], t[1], t[2], 1]);
  },
  inv: m => {
    const o = new Float32Array(16), [a, b, c, d, e, f, g, h, i, j, k, l, n, p, q, r] = m;
    const A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g;
    const G = i * p - j * n, H = i * q - k * n, I = i * r - l * n, J = j * q - k * p, K = j * r - l * p, L = k * r - l * q;
    const s = 1 / (A * L - B * K + C * J + D * I - E * H + F * G);
    o[0] = (f * L - g * K + h * J) * s; o[1] = (c * K - b * L - d * J) * s; o[2] = (p * F - q * E + r * D) * s; o[3] = (k * E - j * F - l * D) * s;
    o[4] = (g * I - e * L - h * H) * s; o[5] = (a * L - c * I + d * H) * s; o[6] = (q * C - n * F - r * B) * s; o[7] = (i * F - k * C + l * B) * s;
    o[8] = (e * K - f * I + h * G) * s; o[9] = (b * I - a * K - d * G) * s; o[10] = (n * E - p * C + r * A) * s; o[11] = (j * C - i * E - l * A) * s;
    o[12] = (f * H - e * J - g * G) * s; o[13] = (a * J - b * H + c * G) * s; o[14] = (p * B - n * D - q * A) * s; o[15] = (i * D - j * B + k * A) * s;
    return o;
  },
  point: (m, v) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]],
};

/** Deterministic random numbers, so the wreck lies the same way for everybody. */
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** Value noise on the CPU, used to place things and to tear the page. */
const cpuNoise = (() => {
  const r = rng(77), P = new Float32Array(256 * 256).map(() => r() * 2 - 1);
  const at = (x, y) => P[(x & 255) + (y & 255) * 256];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return lerp(lerp(at(xi, yi), at(xi + 1, yi), a), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), a), b);
  };
})();
const cpuFbm = (x, y, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * cpuNoise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= .5; } return s; };

/**
 * Keyframed value over scroll position. Keys are [p, number | number[]].
 * Monotone cubic, so a held value really holds and nothing overshoots.
 */
function track(keys) {
  const n = keys.length, ps = keys.map(k => k[0]), vs = keys.map(k => Array.isArray(k[1]) ? k[1] : [k[1]]), dim = vs[0].length, scalar = !Array.isArray(keys[0][1]);
  const ms = vs.map(() => new Array(dim).fill(0));
  for (let d = 0; d < dim; d++) for (let i = 1; i < n - 1; i++) {
    const h0 = ps[i] - ps[i - 1], h1 = ps[i + 1] - ps[i], s0 = (vs[i][d] - vs[i - 1][d]) / h0, s1 = (vs[i + 1][d] - vs[i][d]) / h1;
    if (s0 * s1 > 0) { const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; ms[i][d] = (w1 + w2) / (w1 / s0 + w2 / s1); }
  }
  return p => {
    if (p <= ps[0]) return scalar ? vs[0][0] : vs[0].slice();
    if (p >= ps[n - 1]) return scalar ? vs[n - 1][0] : vs[n - 1].slice();
    let i = 0; while (p > ps[i + 1]) i++;
    const h = ps[i + 1] - ps[i], t = (p - ps[i]) / h, t2 = t * t, t3 = t2 * t, o = new Array(dim);
    for (let d = 0; d < dim; d++) o[d] = (2 * t3 - 3 * t2 + 1) * vs[i][d] + (t3 - 2 * t2 + t) * h * ms[i][d] + (3 * t2 - 2 * t3) * vs[i + 1][d] + (t3 - t2) * h * ms[i + 1][d];
    return scalar ? o[0] : o;
  };
}

function makeGL(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl || !gl.getExtension('EXT_color_buffer_float') || !gl.getExtension('OES_texture_float_linear')) return null;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

  const compile = (type, src, name) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    return s;
  };
  /** Compile now, check later: `ready()` reports errors once the driver has finished. */
  const program = (name, vs, fs, defs = '') => {
    const head = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;\n' + defs;
    const p = gl.createProgram(), a = compile(gl.VERTEX_SHADER, head + '#define FC vec2(0.)\n' + vs), b = compile(gl.FRAGMENT_SHADER, head + '#define FC gl_FragCoord.xy\n' + fs);
    gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
    const o = { p, loc: null, name };
    o.check = () => {
      if (gl.getProgramParameter(p, gl.LINK_STATUS)) return;
      throw new Error(name + ': ' + (gl.getShaderInfoLog(a) || '') + (gl.getShaderInfoLog(b) || '') + (gl.getProgramInfoLog(p) || ''));
    };
    /** Bind the program and set uniforms by name. Textures are { t: texture } or a raw WebGLTexture. */
    o.use = u => {
      if (!o.loc) {
        o.check(); o.loc = {};
        const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        let unit = 0;
        gl.useProgram(p);
        for (let i = 0; i < n; i++) {
          const f = gl.getActiveUniform(p, i), key = f.name.replace(/\[0\]$/, ''), l = gl.getUniformLocation(p, f.name);
          const sampler = f.type === gl.SAMPLER_2D || f.type === gl.SAMPLER_2D_SHADOW;
          o.loc[key] = { l, type: f.type, size: f.size, unit: sampler ? unit : -1 };
          if (sampler) gl.uniform1i(l, unit++);
        }
      }
      gl.useProgram(p); o.set(u); return o;
    };
    o.set = u => {
      for (const k in u) {
        const f = o.loc[k], v = u[k]; if (!f || v == null) continue;
        if (f.unit >= 0) { gl.activeTexture(gl.TEXTURE0 + f.unit); gl.bindTexture(gl.TEXTURE_2D, v.t || v); continue; }
        switch (f.type) {
          case gl.FLOAT: typeof v === 'number' ? gl.uniform1f(f.l, v) : gl.uniform1fv(f.l, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(f.l, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(f.l, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(f.l, v); break;
          case gl.FLOAT_MAT4: gl.uniformMatrix4fv(f.l, false, v); break;
          case gl.INT: case gl.BOOL: gl.uniform1i(f.l, v); break;
        }
      }
    };
    return o;
  };

  const texture = (w, h, ifmt, fmt, type, { filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, mips = false, data = null, an = 1 } = {}) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    const levels = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    gl.texStorage2D(gl.TEXTURE_2D, levels, ifmt, w, h);
    if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, fmt, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (an > 1 && aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(an, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return { t, w, h };
  };
  const target = (colors, depth) => {
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    colors.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.t, 0));
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.t, 0);
    gl.drawBuffers(colors.length ? colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
    const s = colors[0] || depth;
    return { f, w: s.w, h: s.h, color: colors[0], colors, depth };
  };
  const free = t => { if (!t) return; gl.deleteFramebuffer(t.f); for (const c of t.colors) gl.deleteTexture(c.t); if (t.depth) gl.deleteTexture(t.depth.t); };
  const bind = (t, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, w || t.w, h || t.h); };

  const empty = gl.createVertexArray();
  const quad = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  /**
   * attrs: { index: [Float32Array, size, divisor?] }. Interleaving isn't worth it at this scale.
   */
  const mesh = (attrs, index, mode = gl.TRIANGLES) => {
    const va = gl.createVertexArray(); gl.bindVertexArray(va);
    let count = 0, inst = 0;
    for (const loc in attrs) {
      const [data, size, div = 0] = attrs[loc], b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(+loc); gl.vertexAttribPointer(+loc, size, gl.FLOAT, false, 0, 0);
      if (div) { gl.vertexAttribDivisor(+loc, div); inst = data.length / size; } else count = data.length / size;
    }
    let type = 0;
    if (index) {
      const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      count = index.length; type = index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    }
    gl.bindVertexArray(null);
    return {
      count, inst, va,
      draw(first = 0, n = count, instances = inst) {
        gl.bindVertexArray(va);
        const by = type === gl.UNSIGNED_INT ? 4 : 2;
        if (inst) index ? gl.drawElementsInstanced(mode, n, type, first * by, instances) : gl.drawArraysInstanced(mode, first, n, instances);
        else index ? gl.drawElements(mode, n, type, first * by) : gl.drawArrays(mode, first, n);
      },
    };
  };
  return { gl, program, texture, target, free, bind, quad, mesh, empty };
}
