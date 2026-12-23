// Thin WebGL2 helpers: programs that set uniforms by name, textures, targets.
'use strict';
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
const M = { // column-major, like GL wants it
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); },
  ortho(s, n, f) { return new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); },
  look(e, c, u) { const z = V.norm(V.sub(e, c)), x = V.norm(V.cross(u, z)), y = V.cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]); },
  // Magnifies the picture around a point in clip space. The viewpoint stays put, so the camouflage still lines up.
  loupe(z, cx, cy) { return new Float32Array([z, 0, 0, 0, 0, z, 0, 0, 0, 0, 1, 0, -cx * z, -cy * z, 0, 1]); },
  xf(m, p) { const o = [0, 0, 0, 0]; for (let r = 0; r < 4; r++) o[r] = m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]; return o; },
};

function makeGL(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const G = { gl, canvas };
  const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;\n';
  const FULL = HEAD + 'out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0,1);}';
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  G.program = (name, vs, fs) => {
    const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, vs ? HEAD + vs : FULL), b = sh(gl.FRAGMENT_SHADER, HEAD + fs);
    gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
    const P = { p, name, u: null, a, b };
    P.ready = () => {
      if (P.u) return P;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const log = gl.getShaderInfoLog(a) + gl.getShaderInfoLog(b) + gl.getProgramInfoLog(p); throw new Error(name + ': ' + log); }
      P.u = {}; let unit = 0;
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
        const q = gl.getActiveUniform(p, i), nm = q.name.replace('[0]', '');
        const tex = q.type === gl.SAMPLER_2D || q.type === gl.SAMPLER_2D_SHADOW;
        P.u[nm] = { l: gl.getUniformLocation(p, q.name), t: q.type, unit: tex ? unit++ : 0 };
      }
      return P;
    };
    return P;
  };
  const setters = {
    [gl.FLOAT]: (l, v) => typeof v === 'number' ? gl.uniform1f(l, v) : gl.uniform1fv(l, v), [gl.FLOAT_VEC2]: (l, v) => gl.uniform2fv(l, v), [gl.FLOAT_VEC3]: (l, v) => gl.uniform3fv(l, v),
    [gl.FLOAT_VEC4]: (l, v) => gl.uniform4fv(l, v), [gl.INT]: (l, v) => gl.uniform1i(l, v), [gl.FLOAT_MAT4]: (l, v) => gl.uniformMatrix4fv(l, false, v),
  };
  // use(program, uniforms, more uniforms...): anything the shader does not have is ignored.
  G.use = (P, ...sets) => {
    P.ready(); gl.useProgram(P.p);
    for (const set of sets) for (const k in set) {
      const u = P.u[k]; if (!u) continue; const v = set[k]; if (v == null) continue;
      if (u.t === gl.SAMPLER_2D || u.t === gl.SAMPLER_2D_SHADOW) { gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(gl.TEXTURE_2D, v.t || v); gl.uniform1i(u.l, u.unit); }
      else setters[u.t](u.l, v);
    }
  };
  const F = { rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], srgb: [gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE], rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT], r16f: [gl.R16F, gl.RED, gl.HALF_FLOAT], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], depth: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT] };
  G.tex = (w, h, f, o = {}) => {
    const t = gl.createTexture(), [i, fm, ty] = F[f]; gl.bindTexture(gl.TEXTURE_2D, t);
    if (o.src) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!o.flip); gl.texImage2D(gl.TEXTURE_2D, 0, i, fm, ty, o.src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); }
    else if (o.mip) gl.texStorage2D(gl.TEXTURE_2D, 1 + Math.floor(Math.log2(Math.max(w, h))), i, w, h);
    else { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, fm, ty, o.data || null); }
    const wr = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE, mg = o.near || f === 'depth' && !o.cmp ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mg); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : mg);
    if (o.cmp) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
    if (o.mip && o.src) gl.generateMipmap(gl.TEXTURE_2D);
    if (o.mip && aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return { t, w, h, f };
  };
  G.mips = x => { gl.bindTexture(gl.TEXTURE_2D, x.t); gl.generateMipmap(gl.TEXTURE_2D); };
  G.free = x => { if (!x) return; if (x.t) gl.deleteTexture(x.t); if (x.fb) gl.deleteFramebuffer(x.fb); if (x.db) gl.deleteRenderbuffer(x.db); if (x.cb) gl.deleteRenderbuffer(x.cb); };
  // target: texture + framebuffer, optionally with depth
  G.target = (w, h, f, o = {}) => {
    const x = G.tex(w, h, f, o), fb = gl.createFramebuffer(); x.fb = fb; gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, f === 'depth' ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x.t, 0);
    if (o.depth) { x.db = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, x.db); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, x.db); }
    if (f === 'depth') { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
    return x;
  };
  G.msaa = (w, h, n) => {
    n = Math.min(n, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)[0] || 0);
    const x = { w, h, fb: gl.createFramebuffer(), cb: gl.createRenderbuffer(), db: gl.createRenderbuffer() }; gl.bindFramebuffer(gl.FRAMEBUFFER, x.fb);
    for (const [b, f, a] of [[x.cb, gl.RGBA16F, gl.COLOR_ATTACHMENT0], [x.db, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, b); }
    return x;
  };
  G.bind = x => { gl.bindFramebuffer(gl.FRAMEBUFFER, x ? x.fb : null); gl.viewport(0, 0, x ? x.w : canvas.width, x ? x.h : canvas.height); };
  const empty = gl.createVertexArray();
  G.full = () => { gl.bindVertexArray(empty); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  G.pair = (...a) => { const p = { a: G.target(...a), b: G.target(...a), swap() { const t = p.a; p.a = p.b; p.b = t; } }; return p; };
  G.empty = empty;
  return G;
}
