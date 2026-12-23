// Small WebGL2 helpers.
export let gl;
export const caps = {};

export function start(canvas) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return false;
  if (!gl.getExtension('EXT_color_buffer_float')) { if (!gl.getExtension('EXT_color_buffer_half_float')) return false; }
  gl.getExtension('OES_texture_float_linear');
  caps.samples = Math.min(4, Math.max(0, ...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || [0]));
  return true;
}

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp samplerCube; precision highp samplerCubeShadow;
`;
export function program(vs, fs, { out, name = '' } = {}) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs ?? 'void main() {}']]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, HEAD + src);
    gl.compileShader(s);
    gl.attachShader(p, s);
    p[type] = s;
  }
  if (out) gl.transformFeedbackVaryings(p, out, gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(p);
  const u = {}, units = {};
  // Status is read on first use, so the driver can compile everything in parallel.
  let ready = false;
  const check = () => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map(t => gl.getShaderInfoLog(p[t])).join('\n') + gl.getProgramInfoLog(p);
      throw new Error(name + ' shader: ' + log);
    }
    let unit = 0;
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) {
      const a = gl.getActiveUniform(p, i), n = a.name.replace('[0]', '');
      u[n] = { l: gl.getUniformLocation(p, a.name), t: a.type, n: a.size };
      if ([gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_CUBE_SHADOW].includes(a.type)) units[n] = unit++;
    }
    ready = true;
  };
  return {
    use(vals) {
      if (!ready) check();
      gl.useProgram(p);
      return this.set(vals);
    },
    set(vals) {
      for (const k in vals) {
        const a = u[k], v = vals[k];
        if (!a || v == null) continue;
        switch (a.t) {
          case gl.FLOAT: a.n > 1 ? gl.uniform1fv(a.l, v) : gl.uniform1f(a.l, v); break;
          case gl.INT: case gl.BOOL: gl.uniform1i(a.l, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(a.l, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(a.l, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(a.l, v); break;
          case gl.FLOAT_MAT4: gl.uniformMatrix4fv(a.l, false, v); break;
          default:
            gl.activeTexture(gl.TEXTURE0 + units[k]);
            gl.bindTexture(a.t === gl.SAMPLER_2D ? gl.TEXTURE_2D : gl.TEXTURE_CUBE_MAP, v.t ?? v);
            gl.uniform1i(a.l, units[k]);
        }
      }
      return this;
    },
  };
}

const TYPES = () => ({
  [gl.RGBA8]: [gl.RGBA, gl.UNSIGNED_BYTE], [gl.RGBA16F]: [gl.RGBA, gl.HALF_FLOAT], [gl.R11F_G11F_B10F]: [gl.RGB, gl.HALF_FLOAT],
  [gl.RG16F]: [gl.RG, gl.HALF_FLOAT], [gl.DEPTH_COMPONENT24]: [gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], [gl.DEPTH_COMPONENT32F]: [gl.DEPTH_COMPONENT, gl.FLOAT],
});
export function texture(w, h, fmt, { cube = false, filter = gl.LINEAR, mips = false } = {}) {
  const target = cube ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D, t = gl.createTexture();
  gl.bindTexture(target, t);
  gl.texStorage2D(target, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, fmt, w, h);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { t, w, h, fmt, target };
}
export function framebuffer(tex, attachment = gl.COLOR_ATTACHMENT0, target = gl.TEXTURE_2D) {
  const f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, target, tex.t, 0);
  return f;
}
// A texture you can draw into.
export function target(w, h, fmt = gl.RGBA16F, opts) {
  w = Math.max(1, w | 0); h = Math.max(1, h | 0);
  const t = texture(w, h, fmt, opts);
  t.f = framebuffer(t);
  return t;
}
export function into(t, w = t?.w, h = t?.h) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null);
  gl.viewport(0, 0, w, h);
}
export const drop = t => { if (t) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); } };

export function buffer(data, usage = gl.STATIC_DRAW, kind = gl.ARRAY_BUFFER) {
  const b = gl.createBuffer();
  gl.bindBuffer(kind, b);
  gl.bufferData(kind, data, usage);
  return b;
}
// attrs: [location, size, buffer, stride, offset, divisor] (in floats)
export function vao(attrs, index) {
  const v = gl.createVertexArray();
  gl.bindVertexArray(v);
  for (const [loc, size, buf, stride = 0, off = 0, div = 0] of attrs) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4);
    gl.vertexAttribDivisor(loc, div);
  }
  if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  return v;
}
let empty;
export function screen() {
  gl.bindVertexArray(empty ??= gl.createVertexArray());
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
export const SCREEN = `out vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv * 2. - 1., 0, 1); }`;

// Column-major 4x4 matrices.
export const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
export const perspective = (fovy, aspect, n, f) => { const t = 1 / Math.tan(fovy / 2); return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
// Looks from eye along dir.
export function view(eye, dir, up) {
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = a => { const l = Math.hypot(...a); return a.map(x => x / l); };
  const z = norm(dir.map(x => -x)), x = norm(cross(up, z)), y = cross(z, x);
  return { m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]), x, y, z };
}
// The six cube map faces: [direction, up].
export const FACES = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
