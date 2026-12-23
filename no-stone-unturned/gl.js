// The little WebGL that everything else needs.
export function context(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  gl.hdr = gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.getExtension('EXT_color_buffer_half_float') ? gl.RGBA16F : gl.RGBA8;
  return gl;
}
export function program(gl, vs, fs) {
  const p = gl.createProgram(), add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;\n' + src); gl.compileShader(s); gl.attachShader(p, s); return s; };
  const a = add(gl.VERTEX_SHADER, vs), b = add(gl.FRAGMENT_SHADER, fs); gl.linkProgram(p);
  const u = {}; let ready = false;
  const check = () => { if (ready) return; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(a) || gl.getShaderInfoLog(b) || gl.getProgramInfoLog(p)); ready = true; };
  const at = n => n in u ? u[n] : u[n] = gl.getUniformLocation(p, n);
  return {
    use(values = {}) {
      check(); gl.useProgram(p); let unit = 0;
      for (const n in values) {
        const v = values[n], l = at(n);
        if (typeof v === 'number') gl.uniform1f(l, v);
        else if (typeof v === 'boolean') gl.uniform1i(l, +v);
        else if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(l, unit++); }
        else if (n.endsWith('[]')) (n[0] === 'k' ? gl.uniform4fv : gl.uniform1fv).call(gl, at(n.slice(0, -2)), v);
        else if (v.length === 16) gl.uniformMatrix4fv(l, false, v);
        else gl[`uniform${v.length}fv`](l, v);
      }
    },
  };
}
export function texture(gl, w, h, format, type = null, filter = gl.LINEAR) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
}
export function target(gl, w, h, format) { const tex = texture(gl, w, h, format), fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { tex, fbo, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); } }; }
export function buffer(gl, data, use = gl.STATIC_DRAW, kind = gl.ARRAY_BUFFER) { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, use); return b; }

export const V = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), len: a => Math.hypot(...a), norm: a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); },
};
// Camera basis and combined matrix. fy is the cotangent of half the vertical field of view.
export function view(eye, at, up, fy, aspect, near, far) {
  const f = V.norm(V.sub(at, eye)), r = V.norm(V.cross(f, up)), u = V.cross(r, f), a = (far + near) / (near - far), b = 2 * far * near / (near - far), fx = fy / aspect, d = v => V.dot(v, eye);
  return { eye, f, r, u, m: new Float32Array([fx * r[0], fy * u[0], -a * f[0], f[0], fx * r[1], fy * u[1], -a * f[1], f[1], fx * r[2], fy * u[2], -a * f[2], f[2], -fx * d(r), -fy * d(u), a * d(f) + b, -d(f)]) };
}
