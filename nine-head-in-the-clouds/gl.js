'use strict';
// Thin WebGL2 helpers. Everything hangs off the global `G`.
const G = {};

G.init = function (canvas) {
  const gl = canvas.getContext('webgl2', {
    antialias: false, alpha: false, depth: false, stencil: false,
    powerPreference: 'high-performance', preserveDrawingBuffer: false,
  });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float')) return null;
  G.linear32 = !!gl.getExtension('OES_texture_float_linear');
  G.maxDraw = Math.min(8, gl.getParameter(gl.MAX_DRAW_BUFFERS), gl.getParameter(gl.MAX_COLOR_ATTACHMENTS));
  G.gl = gl;
  G.emptyVAO = gl.createVertexArray();
  return gl;
};

const VS_FULL = `
out vec2 vUV;
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUV = p; gl_Position = vec4(p*2.-1.,0.,1.); }`;

// Compile a program. Uniforms are looked up once and set through p.u.name(...).
G.program = function (name, vs, fs) {
  const gl = G.gl;
  const head = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp sampler3D;\n';
  // Library chunks may each declare the uniforms they need: keep the first of any name.
  const dedupe = src => {
    const seen = new Set();
    return src.replace(/uniform (\w+) ([^;]+);/g, (_, type, names) => {
      const keep = names.split(',').map(n => n.trim()).filter(n => !seen.has(n) && seen.add(n));
      return keep.length ? `uniform ${type} ${keep.join(',')};` : '';
    });
  };
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, head + dedupe(src));
    gl.compileShader(s);
    return s;
  };
  const v = mk(gl.VERTEX_SHADER, vs || VS_FULL), f = mk(gl.FRAGMENT_SHADER, fs);
  const p = gl.createProgram();
  gl.attachShader(p, v); gl.attachShader(p, f);
  gl.linkProgram(p);
  return { name, p, v, f, loc: null };
};

// Linking is checked lazily so the driver can compile all programs in parallel.
G.finish = function (P) {
  const gl = G.gl;
  if (!gl.getProgramParameter(P.p, gl.LINK_STATUS)) {
    const log = [gl.getShaderInfoLog(P.v), gl.getShaderInfoLog(P.f), gl.getProgramInfoLog(P.p)].join('\n');
    throw new Error('shader ' + P.name + ': ' + log);
  }
  P.loc = {}; P.type = {}; P.unit = {};
  let unit = 0;
  const n = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS);
  gl.useProgram(P.p);
  for (let i = 0; i < n; i++) {
    const a = gl.getActiveUniform(P.p, i), nm = a.name.replace(/\[0\]$/, '');
    P.loc[nm] = gl.getUniformLocation(P.p, a.name);
    P.type[nm] = a.type;
    if (a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_3D) {
      P.unit[nm] = unit; gl.uniform1i(P.loc[nm], unit); unit++;
    }
  }
};

G.use = function (P, U) {
  const gl = G.gl;
  if (!P.loc) G.finish(P);
  gl.useProgram(P.p);
  if (U) G.set(P, U);
};

G.set = function (P, U) {
  const gl = G.gl;
  for (const k in U) {
    const l = P.loc[k];
    if (l === undefined) continue;
    const v = U[k];
    switch (P.type[k]) {
      case gl.FLOAT: v.length ? gl.uniform1fv(l, v) : gl.uniform1f(l, v); break;
      case gl.FLOAT_VEC2: gl.uniform2fv(l, v); break;
      case gl.FLOAT_VEC3: gl.uniform3fv(l, v); break;
      case gl.FLOAT_VEC4: gl.uniform4fv(l, v); break;
      case gl.FLOAT_MAT4: gl.uniformMatrix4fv(l, false, v); break;
      case gl.INT: case gl.BOOL: gl.uniform1i(l, v); break;
      case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + P.unit[k]); gl.bindTexture(gl.TEXTURE_2D, v.t || v); break;
      case gl.SAMPLER_3D: gl.activeTexture(gl.TEXTURE0 + P.unit[k]); gl.bindTexture(gl.TEXTURE_3D, v.t || v); break;
    }
  }
};

G.tri = function () { const gl = G.gl; gl.bindVertexArray(G.emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); };

// 2D texture. opt: wrap, filter ('linear' | 'nearest' | 'mip'), data, format override.
G.tex = function (w, h, internal, opt = {}) {
  const gl = G.gl, t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  const levels = opt.filter === 'mip' ? 1 + Math.floor(Math.log2(Math.max(w, h))) : 1;
  gl.texStorage2D(gl.TEXTURE_2D, levels, gl[internal], w, h);
  G.param(gl.TEXTURE_2D, opt);
  return { t, w, h };
};
G.tex3 = function (w, h, d, internal, opt = {}) {
  const gl = G.gl, t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, t);
  const levels = opt.filter === 'mip' ? 1 + Math.floor(Math.log2(Math.max(w, h, d))) : 1;
  gl.texStorage3D(gl.TEXTURE_3D, levels, gl[internal], w, h, d);
  G.param(gl.TEXTURE_3D, opt);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl[opt.wrap || 'CLAMP_TO_EDGE']);
  return { t, w, h, d };
};
G.param = function (target, opt) {
  const gl = G.gl, wrap = gl[opt.wrap || 'CLAMP_TO_EDGE'], f = opt.filter || 'linear';
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, f === 'nearest' ? gl.NEAREST : gl.LINEAR);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, f === 'nearest' ? gl.NEAREST : f === 'mip' ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
};

// Framebuffer over any number of colour textures (or [texture, layer] pairs for 3D slices).
G.fbo = function (colors, depth) {
  const gl = G.gl, f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  const bufs = [];
  let w = 0, h = 0;
  colors.forEach((c, i) => {
    const at = gl.COLOR_ATTACHMENT0 + i;
    bufs.push(at);
    if (Array.isArray(c)) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, at, c[0].t, 0, c[1]); w = c[0].w; h = c[0].h; }
    else { gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, c.t, 0); w = c.w; h = c.h; }
  });
  gl.drawBuffers(bufs);
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.t, 0);
  const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo incomplete ' + st.toString(16));
  return { f, w, h };
};
G.bind = function (fb) {
  const gl = G.gl;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb ? fb.f : null);
  if (fb) gl.viewport(0, 0, fb.w, fb.h);
};

// ---- small maths -----------------------------------------------------------
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const wrapPi = a => a - TAU * Math.floor((a + Math.PI) / TAU);
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
};
const M4 = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  persp(tanX, tanY, n, f) {
    return new Float32Array([1 / tanX, 0, 0, 0, 0, 1 / tanY, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]);
  },
  view(eye, r, u, f) {
    return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0,
      -V.dot(r, eye), -V.dot(u, eye), V.dot(f, eye), 1]);
  },
};
