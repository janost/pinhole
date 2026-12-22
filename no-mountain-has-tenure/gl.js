// Small WebGL2 and matrix helpers.
'use strict';
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]), norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const M4 = { // column-major
  mul(a, b) { const r = new Float32Array(16); for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++) r[4 * c + i] = a[i] * b[4 * c] + a[4 + i] * b[4 * c + 1] + a[8 + i] * b[4 * c + 2] + a[12 + i] * b[4 * c + 3]; return r; },
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); },
  ortho(w, h, n, f) { return new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); },
  look(e, c, up) { const z = V.norm(V.sub(e, c)), x = V.norm(V.cross(up, z)), y = V.cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]); },
  inv(m) {
    const r = new Float32Array(16), a = m, b = [a[0] * a[5] - a[1] * a[4], a[0] * a[6] - a[2] * a[4], a[0] * a[7] - a[3] * a[4], a[1] * a[6] - a[2] * a[5], a[1] * a[7] - a[3] * a[5], a[2] * a[7] - a[3] * a[6], a[8] * a[13] - a[9] * a[12], a[8] * a[14] - a[10] * a[12], a[8] * a[15] - a[11] * a[12], a[9] * a[14] - a[10] * a[13], a[9] * a[15] - a[11] * a[13], a[10] * a[15] - a[11] * a[14]];
    const d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]);
    r[0] = (a[5] * b[11] - a[6] * b[10] + a[7] * b[9]) * d; r[1] = (a[2] * b[10] - a[1] * b[11] - a[3] * b[9]) * d; r[2] = (a[13] * b[5] - a[14] * b[4] + a[15] * b[3]) * d; r[3] = (a[10] * b[4] - a[9] * b[5] - a[11] * b[3]) * d;
    r[4] = (a[6] * b[8] - a[4] * b[11] - a[7] * b[7]) * d; r[5] = (a[0] * b[11] - a[2] * b[8] + a[3] * b[7]) * d; r[6] = (a[14] * b[2] - a[12] * b[5] - a[15] * b[1]) * d; r[7] = (a[8] * b[5] - a[10] * b[2] + a[11] * b[1]) * d;
    r[8] = (a[4] * b[10] - a[5] * b[8] + a[7] * b[6]) * d; r[9] = (a[1] * b[8] - a[0] * b[10] - a[3] * b[6]) * d; r[10] = (a[12] * b[4] - a[13] * b[2] + a[15] * b[0]) * d; r[11] = (a[9] * b[2] - a[8] * b[4] - a[11] * b[0]) * d;
    r[12] = (a[5] * b[7] - a[4] * b[9] - a[6] * b[6]) * d; r[13] = (a[0] * b[9] - a[1] * b[7] + a[2] * b[6]) * d; r[14] = (a[13] * b[1] - a[12] * b[3] - a[14] * b[0]) * d; r[15] = (a[8] * b[3] - a[9] * b[1] + a[10] * b[0]) * d;
    return r;
  },
  project(m, p) { const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, w]; },
};

// Tiling-free lattice noise for the CPU side (relief of the mesh and the ranges).
const Noise = (() => {
  const h = (i, j, k) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647 ^ 0x5bd1e995); n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return (n >>> 0) / 4294967295 * 2 - 1; };
  const val = (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); x -= i; y -= j; z -= k;
    const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
    const a = lerp(lerp(h(i, j, k), h(i + 1, j, k), u), lerp(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), b = lerp(lerp(h(i, j, k + 1), h(i + 1, j, k + 1), u), lerp(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v);
    return lerp(a, b, w);
  };
  const ridged = (x, y, z, oct) => { let s = 0, a = 0.55, w = 1; for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(val(x, y, z)) * 1.6; n = Math.max(0, n); n *= n * w; w = clamp(n * 1.6); s += n * a; a *= 0.5; const t = x * 0.8 - z * 0.6; z = (x * 0.6 + z * 0.8) * 2.03 + 7.1; x = t * 2.03 + 3.7; y = y * 2.03 + 1.3; } return s; };
  const fbm = (x, y, z, oct) => { let s = 0, a = 0.5; for (let i = 0; i < oct; i++) { s += a * val(x, y, z); a *= 0.5; const t = x * 0.8 - z * 0.6; z = (x * 0.6 + z * 0.8) * 2.03 + 7.1; x = t * 2.03 + 3.7; y = y * 2.03 + 1.3; } return s; };
  return { val, ridged, fbm };
})();

function GLKit(gl) {
  const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp sampler2DShadow;\n';
  const compile = (type, src, name) => {
    const s = gl.createShader(type); gl.shaderSource(s, HEAD + src); gl.compileShader(s);
    return s;
  };
  function program(name, vs, fs, varyings) {
    const p = gl.createProgram(), v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs || 'void main(){}');
    gl.attachShader(p, v); gl.attachShader(p, f);
    if (varyings) gl.transformFeedbackVaryings(p, varyings, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + (gl.getShaderInfoLog(v) || '') + (gl.getShaderInfoLog(f) || '') + gl.getProgramInfoLog(p));
    const u = {}, units = {}; let n = 0;
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const a = gl.getActiveUniform(p, i), nm = a.name.replace('[0]', ''); u[nm] = { loc: gl.getUniformLocation(p, a.name), type: a.type, arr: a.size > 1 };
      if ([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_2D_SHADOW].includes(a.type)) units[nm] = n++;
    }
    const set = (o) => {
      for (const k in o) {
        const q = u[k]; if (!q) continue; const x = o[k];
        switch (q.type) {
          case gl.FLOAT: q.arr ? gl.uniform1fv(q.loc, x) : gl.uniform1f(q.loc, x); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(q.loc, x); break; case gl.FLOAT_VEC3: gl.uniform3fv(q.loc, x); break; case gl.FLOAT_VEC4: gl.uniform4fv(q.loc, x); break;
          case gl.FLOAT_MAT4: gl.uniformMatrix4fv(q.loc, false, x); break; case gl.INT: gl.uniform1i(q.loc, x); break;
          default: gl.activeTexture(gl.TEXTURE0 + units[k]); gl.bindTexture(q.type === gl.SAMPLER_3D ? gl.TEXTURE_3D : gl.TEXTURE_2D, x); gl.uniform1i(q.loc, units[k]);
        }
      }
    };
    return { p, set, use(...os) { gl.useProgram(p); os.forEach(set); return this; } };
  }
  const F = { rgba16: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], r11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], rgba32: [gl.RGBA32F, gl.RGBA, gl.FLOAT], d24: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT] };
  function tex(w, h, fmt, o = {}) {
    const t = gl.createTexture(), [i, f, ty] = F[fmt]; gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, ty, o.data || null);
    const fl = o.filter || gl.LINEAR, wr = o.wrap || gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, fl); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, fl); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
    if (o.shadow) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    return t;
  }
  function fbo(color, depth) {
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    if (color) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0); else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    return f;
  }
  // attrs: [location, buffer, size, type, normalized, integer, divisor, stride, offset]
  function vao(attrs, index) {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    for (const [l, b, n, t, nm, it, dv, st, of] of attrs) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l);
      it ? gl.vertexAttribIPointer(l, n, t, st || 0, of || 0) : gl.vertexAttribPointer(l, n, t, !!nm, st || 0, of || 0); if (dv) gl.vertexAttribDivisor(l, dv);
    }
    if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
    gl.bindVertexArray(null); return v;
  }
  const buffer = (data, target = gl.ARRAY_BUFFER, usage = gl.STATIC_DRAW) => { gl.bindVertexArray(null); const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, usage); return b; };
  return { program, tex, fbo, vao, buffer };
}
