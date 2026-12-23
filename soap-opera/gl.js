// Small WebGL2 helpers: maths, programs whose uniforms are set by name, and render targets.

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
/** Exponential approach that behaves the same at any frame rate. */
export const ease = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  mix: (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

export const M = {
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
  look(p, target, up = [0, 1, 0]) {
    const b = V.norm(V.sub(p, target)), r = V.norm(V.cross(up, b)), u = V.cross(b, r);
    return new Float32Array([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -V.dot(r, p), -V.dot(u, p), -V.dot(b, p), 1]);
  },
  apply(m, p) {
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, w];
  },
};

export const canvas = document.getElementById('c');
export const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
export const supported = !!(gl && gl.getExtension('EXT_color_buffer_float'));
export const smoothFloats = !!gl?.getExtension('OES_texture_float_linear');

const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp samplerCube;\n';

/** Compiles a program. `use` binds it and sets uniforms by name; textures take the next free unit. */
export function program(name, vs, fs) {
  const p = gl.createProgram(), shaders = [];
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, HEAD + src); gl.compileShader(s); gl.attachShader(p, s); shaders.push([s, HEAD + src]);
  }
  gl.linkProgram(p);
  let info = null;
  const ready = () => {
    if (info) return info;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      let msg = gl.getProgramInfoLog(p);
      for (const [s, src] of shaders) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s), n = +(/0:(\d+)/.exec(log) || [])[1];
        msg += '\n' + log + src.split('\n').slice(Math.max(0, n - 3), n + 2).join('\n');
      }
      throw new Error(name + ': ' + msg);
    }
    info = {};
    gl.useProgram(p);
    let unit = 0;
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const a = gl.getActiveUniform(p, i), key = a.name.replace(/\[0\]$/, ''), loc = gl.getUniformLocation(p, a.name), many = a.size > 1;
      const f = {
        [gl.FLOAT]: v => many ? gl.uniform1fv(loc, v) : gl.uniform1f(loc, v), [gl.FLOAT_VEC2]: v => gl.uniform2fv(loc, v), [gl.FLOAT_VEC3]: v => gl.uniform3fv(loc, v), [gl.FLOAT_VEC4]: v => gl.uniform4fv(loc, v),
        [gl.FLOAT_MAT4]: v => gl.uniformMatrix4fv(loc, false, v), [gl.INT]: v => gl.uniform1i(loc, v),
      }[a.type];
      if (f) info[key] = f;
      else { const u = unit++; gl.uniform1i(loc, u); info[key] = t => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(t.target, t.t); }; }
    }
    return info;
  };
  return {
    ready,
    use(...sets) {
      const u = ready();
      gl.useProgram(p);
      for (const set of sets) for (const k in set) if (u[k]) u[k](set[k]);
    },
  };
}

const FMT = () => ({
  rgba16: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rg16: [gl.RG16F, gl.RG, gl.HALF_FLOAT], r16: [gl.R16F, gl.RED, gl.HALF_FLOAT],
  rgba32: [gl.RGBA32F, gl.RGBA, gl.FLOAT], rgb11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT],
});

/** A render target: colour texture, optional sampled depth, optional mipmaps. */
export function target(w, h, fmt, { filter = gl.LINEAR, wrapS = gl.CLAMP_TO_EDGE, wrapT = gl.CLAMP_TO_EDGE, depth = false, mips = false } = {}) {
  const [a, b, c] = FMT()[fmt], t = gl.createTexture(), T = gl.TEXTURE_2D;
  gl.bindTexture(T, t);
  gl.texStorage2D(T, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, a, w, h);
  gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(T, gl.TEXTURE_WRAP_S, wrapS); gl.texParameteri(T, gl.TEXTURE_WRAP_T, wrapT);
  const f = gl.createFramebuffer(), o = { t, f, w, h, target: T };
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T, t, 0);
  if (depth) {
    const d = gl.createTexture();
    gl.bindTexture(T, d); gl.texStorage2D(T, 1, gl.DEPTH_COMPONENT24, w, h);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T, d, 0);
    o.depth = { t: d, target: T };
  }
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | (depth ? gl.DEPTH_BUFFER_BIT : 0));
  o.bind = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); };
  o.mip = () => { gl.bindTexture(T, t); gl.generateMipmap(T); };
  o.free = () => { gl.deleteTexture(t); gl.deleteFramebuffer(f); if (o.depth) gl.deleteTexture(o.depth.t); };
  return o;
}

/** Two targets that swap, for simulations that read their own last step. */
export function pair(...args) {
  let a = target(...args), b = target(...args);
  return { get read() { return a; }, get write() { return b; }, swap() { [a, b] = [b, a]; } };
}

export function dataTexture(w, h, fmt, data, { filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE } = {}) {
  const [a, b, c] = FMT()[fmt], t = gl.createTexture(), T = gl.TEXTURE_2D;
  gl.bindTexture(T, t); gl.texImage2D(T, 0, a, w, h, 0, b, gl.FLOAT, data);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(T, k, v);
  return { t, target: T };
}

/** A cube map that can be rendered into one face at a time. */
export function cube(size) {
  const t = gl.createTexture(), T = gl.TEXTURE_CUBE_MAP, f = gl.createFramebuffer(), d = gl.createRenderbuffer();
  gl.bindTexture(T, t); gl.texStorage2D(T, Math.log2(size) + 1, gl.RGBA16F, size, size);
  gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, size, size);
  const dirs = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
  return {
    t, target: T,
    render(eye, draw) {
      const P = M.persp(Math.PI / 2, 1, .05, 60);
      for (let i = 0; i < 6; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, size, size);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, t, 0);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
        const view = M.look(eye, V.add(eye, dirs[i][0]), dirs[i][1]);
        draw(M.mul(P, view), view);
      }
      gl.bindTexture(T, t); gl.generateMipmap(T);
    },
  };
}

/** A vertex array over one interleaved buffer. attrs: [size, ...]; `per` advances per instance. */
export function mesh(data, attrs, { index = null, dynamic = false, per = 0, corners = null } = {}) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  let loc = 0;
  if (corners) {
    const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); loc = 1;
  }
  const b = gl.createBuffer(), stride = attrs.reduce((a, c) => a + c, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
  let off = 0;
  for (const n of attrs) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride * 4, off * 4); if (per) gl.vertexAttribDivisor(loc, per); off += n; loc++; }
  let count = (typeof data === 'number' ? data / 4 : data.length) / stride;
  if (index) { const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); count = index.length; }
  gl.bindVertexArray(null);
  return {
    count, stride,
    set(arr, n = arr.length) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr, 0, n); },
    draw(mode = gl.TRIANGLES, n = count) { gl.bindVertexArray(vao); if (index) gl.drawElements(mode, n, gl.UNSIGNED_INT, 0); else gl.drawArrays(mode, 0, n); },
    instances(n, corners = 4) { gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, corners, n); },
  };
}

let empty;
/** Draws one triangle that covers the viewport; pair with FULL as the vertex shader. */
export function full() { gl.bindVertexArray(empty ??= gl.createVertexArray()); gl.drawArrays(gl.TRIANGLES, 0, 3); }
export const FULL = `out vec2 uv; void main(){ uv=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(uv*2.-1.,0.,1.); }`;
export const QUAD = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
