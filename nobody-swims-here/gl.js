// Thin WebGL2 layer. Classic scripts share one global scope, so the piece also opens from file://.
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const hash = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
const FLOAT_OK = gl && !!gl.getExtension('EXT_color_buffer_float');
if (gl) { gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('EXT_float_blend'); gl.getExtension('OES_texture_float_linear'); gl.getExtension('KHR_parallel_shader_compile'); }

const GLSL_HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow; precision highp samplerCube;
#define TAU 6.28318530718
#define sat(x) clamp(x, 0., 1.)
`;
const VS_FULL = `void main(){ gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;

const programs = [];
/** Compiles right away, checks on first use, so drivers can build everything in parallel. */
function program(vs, fs, name = '') {
  const p = gl.createProgram();
  const sh = [[gl.VERTEX_SHADER, vs || VS_FULL], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, GLSL_HEAD + src); gl.compileShader(s); gl.attachShader(p, s);
    return s;
  });
  gl.linkProgram(p);
  const P = { p, name, u: null, sh };
  programs.push(P);
  return P;
}
function link(P) {
  if (P.u) return;
  if (!gl.getProgramParameter(P.p, gl.LINK_STATUS)) {
    const log = P.sh.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(P.p);
    throw new Error(`${P.name}: ${log}`);
  }
  P.u = {};
  let unit = 0;
  for (let i = 0, n = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS); i < n; i++) {
    const a = gl.getActiveUniform(P.p, i), name = a.name.replace('[0]', '');
    const sampler = [gl.SAMPLER_2D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW].includes(a.type);
    P.u[name] = { loc: gl.getUniformLocation(P.p, a.name), type: a.type, size: a.size, unit: sampler ? unit++ : -1 };
  }
}
const SETTERS = {};
if (gl) Object.assign(SETTERS, {
  [gl.FLOAT]: (l, v) => typeof v === 'number' ? gl.uniform1f(l, v) : gl.uniform1fv(l, v),
  [gl.FLOAT_VEC2]: (l, v) => gl.uniform2fv(l, v), [gl.FLOAT_VEC3]: (l, v) => gl.uniform3fv(l, v), [gl.FLOAT_VEC4]: (l, v) => gl.uniform4fv(l, v),
  [gl.INT]: (l, v) => gl.uniform1i(l, v), [gl.INT_VEC2]: (l, v) => gl.uniform2iv(l, v), [gl.BOOL]: (l, v) => gl.uniform1i(l, v ? 1 : 0),
  [gl.FLOAT_MAT3]: (l, v) => gl.uniformMatrix3fv(l, false, v), [gl.FLOAT_MAT4]: (l, v) => gl.uniformMatrix4fv(l, false, v),
});
/** Binds a program and sets uniforms by name. Names the shader does not have are ignored. */
function use(P, ...sets) {
  link(P); gl.useProgram(P.p);
  for (const set of sets) for (const k in set) {
    const u = P.u[k]; if (!u) continue;
    if (u.unit >= 0) {
      const t = set[k].tex || set[k];
      gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(t.target || gl.TEXTURE_2D, t); gl.uniform1i(u.loc, u.unit);
    } else SETTERS[u.type](u.loc, set[k]);
  }
}
const FORMATS = {};
if (gl) Object.assign(FORMATS, {
  rg32f: [gl.RG32F, gl.RG, gl.FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT], rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
  r11g11b10: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], r16f: [gl.R16F, gl.RED, gl.HALF_FLOAT],
  depth: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT],
});
/** o: linear, mips, repeat, data, compare */
function texture(w, h, fmt, o = {}) {
  const t = gl.createTexture(), [i, f, y] = FORMATS[fmt], T = gl.TEXTURE_2D;
  t.target = T; t.w = w; t.h = h;
  gl.bindTexture(T, t);
  gl.texStorage2D(T, o.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, i, w, h);
  if (o.data) gl.texSubImage2D(T, 0, 0, 0, w, h, f, y, o.data);
  const lin = o.linear ? gl.LINEAR : gl.NEAREST, wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : lin); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, lin);
  gl.texParameteri(T, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(T, gl.TEXTURE_WRAP_T, wrap);
  if (o.compare) { gl.texParameteri(T, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(T, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  return t;
}
/** Render target. o as for texture(); depth: true adds a depth buffer; tex reuses an existing texture. */
function target(w, h, fmt, o = {}) {
  const fb = gl.createFramebuffer(), tex = o.tex || texture(w, h, fmt, o);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const R = { fb, tex, w, h, free() { gl.deleteFramebuffer(fb); gl.deleteTexture(tex); if (R.depth) gl.deleteTexture(R.depth); if (R.rb) gl.deleteRenderbuffer(R.rb); } };
  if (o.depth) { R.depth = texture(w, h, 'depth'); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, R.depth, 0); }
  return R;
}
/** Multisampled colour buffer that resolves into dst. */
function msaa(dst, fmt, samples, depth) {
  const fb = gl.createFramebuffer(), rb = gl.createRenderbuffer(), i = FORMATS[fmt][0];
  const n = Math.min(samples, gl.getInternalformatParameter(gl.RENDERBUFFER, i, gl.SAMPLES)[0] || 0);
  gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, i, dst.w, dst.h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
  let db;
  if (depth) {
    db = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, db); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, dst.w, dst.h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, db);
  }
  return {
    fb, w: dst.w, h: dst.h,
    resolve() {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst.fb);
      gl.blitFramebuffer(0, 0, dst.w, dst.h, 0, 0, dst.w, dst.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    },
    free() { gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(rb); if (db) gl.deleteRenderbuffer(db); },
  };
}
const into = (t, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : w, t ? t.h : h); };
const emptyVAO = gl && gl.createVertexArray();
/** Full-target pass. */
function pass(dst, P, ...sets) { into(dst, canvas.width, canvas.height); gl.bindVertexArray(emptyVAO); use(P, ...sets); gl.drawArrays(gl.TRIANGLES, 0, 3); }
function mips(t) { gl.bindTexture(gl.TEXTURE_2D, t.tex || t); gl.generateMipmap(gl.TEXTURE_2D); }

// --- vectors and column-major matrices ---
const V = {
  add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(...a), norm: a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); }, mix: (a, b, t) => a.map((x, i) => x + (b[i] - x) * t),
};
const mul4 = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const perspective = (tan, asp, n, f) => new Float32Array([1 / (tan * asp), 0, 0, 0, 0, 1 / tan, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
const ortho = (w, h, n, f) => new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]);
/** World to view, from an eye point and a right/up/back basis. */
const viewMat = (e, r, u, b) => new Float32Array([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -V.dot(r, e), -V.dot(u, e), -V.dot(b, e), 1]);

// Rotations, for cameras that have to turn from one view into another.
const Quat = {
  from(x, y, z) {
    const t = x[0] + y[1] + z[2]; let q;
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
    else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
    else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
    else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
    return q;
  },
  slerp(a, b, t) { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d = Math.min(1, Math.abs(d)); const w = Math.acos(d), n = Math.sin(w), p = n < 1e-4 ? 1 - t : Math.sin((1 - t) * w) / n, q = n < 1e-4 ? t : Math.sin(t * w) / n; const r = a.map((v, i) => v * p + b[i] * s * q), l = Math.hypot(...r); return r.map(v => v / l); },
  axes([x, y, z, w]) { return [[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]]; },
  mul(a, b) { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; },
  axis(v, a) { const s = Math.sin(a / 2); return [v[0] * s, v[1] * s, v[2] * s, Math.cos(a / 2)]; },
};
