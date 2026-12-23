// Small WebGL 2 helpers.
export let gl;
export function start(canvas) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no webgl2');
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no float targets');
  gl.getExtension('OES_texture_float_linear');
  return gl;
}

const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;\n';
export function program(vs, fs, name = '') {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const o = gl.createShader(t); gl.shaderSource(o, HEAD + s); gl.compileShader(o); gl.attachShader(p, o);
    o.src = s;
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getAttachedShaders(p).map(o => gl.getShaderInfoLog(o)).join('\n') + gl.getProgramInfoLog(p);
    throw new Error('shader ' + name + ': ' + log.slice(0, 900));
  }
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  let unit = 0;
  gl.useProgram(p);
  for (let i = 0; i < n; i++) {
    const a = gl.getActiveUniform(p, i), key = a.name.replace(/\[0\]$/, ''), loc = gl.getUniformLocation(p, a.name);
    if (!loc) continue;
    const e = { loc, type: a.type, size: a.size };
    if (a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_2D_SHADOW) { e.unit = unit++; gl.uniform1i(loc, e.unit); }
    u[key] = e;
  }
  p.u = u;
  return p;
}

/** Sets every uniform of the current program that `v` has a value for. */
export function set(p, v) {
  for (const k in p.u) {
    const x = v[k]; if (x === undefined) continue;
    const { loc, type, unit, size } = p.u[k];
    switch (type) {
      case gl.FLOAT: size > 1 ? gl.uniform1fv(loc, x) : gl.uniform1f(loc, x); break;
      case gl.FLOAT_VEC2: gl.uniform2fv(loc, x); break;
      case gl.FLOAT_VEC3: gl.uniform3fv(loc, x); break;
      case gl.FLOAT_VEC4: gl.uniform4fv(loc, x); break;
      case gl.INT: case gl.BOOL: gl.uniform1i(loc, x); break;
      case gl.FLOAT_MAT4: gl.uniformMatrix4fv(loc, false, x); break;
      default: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x.tex || x);
    }
  }
}
export function use(p, ...vs) { gl.useProgram(p); for (const v of vs) set(p, v); return p; }

export function texture(w, h, ifmt, fmt, type, data = null, { min = 'LINEAR', mag = 'LINEAR', wrap = 'CLAMP_TO_EDGE', mips = false, compare = false } = {}) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  if (data && !(ArrayBuffer.isView(data))) gl.texImage2D(gl.TEXTURE_2D, 0, gl[ifmt], gl[fmt], gl[type], data);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl[ifmt], w, h, 0, gl[fmt], gl[type], data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl[mips ? 'LINEAR_MIPMAP_LINEAR' : min]);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl[mag]);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl[wrap]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl[wrap]);
  if (compare) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  return { tex, w, h };
}
export function target(color, depth) {
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  if (color) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color.tex, 0); else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return fb;
}
export function buffer(data, t = gl.ARRAY_BUFFER) { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, data, gl.STATIC_DRAW); return b; }

/** attrs: [location, buffer, size, type, normalized, stride, offset, divisor, integer] */
export function vao(attrs, index) {
  const v = gl.createVertexArray(); gl.bindVertexArray(v);
  for (const [loc, buf, size, type, norm = false, stride = 0, off = 0, div = 0, int = false] of attrs) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc);
    if (int) gl.vertexAttribIPointer(loc, size, gl[type], stride, off); else gl.vertexAttribPointer(loc, size, gl[type], norm, stride, off);
    gl.vertexAttribDivisor(loc, div);
  }
  if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  gl.bindVertexArray(null);
  return v;
}

// ---------- vectors and matrices (column major) ----------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
export function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
export function look(eye, at, up = [0, 1, 0]) {
  const z = norm(sub(eye, at)), x = norm(cross(up, z)), y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}
export function perspective(fy, asp, n, f) { const t = 1 / Math.tan(fy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
export function ortho(l, r, b, t, n, f) { return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]); }
export function invert(m) {
  const a = Array.from(m), o = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (let c = 0; c < 4; c++) {
    let p = c; for (let r = c + 1; r < 4; r++) if (Math.abs(a[c * 4 + r]) > Math.abs(a[c * 4 + p])) p = r;
    if (p !== c) for (let k = 0; k < 4; k++) { [a[k * 4 + c], a[k * 4 + p]] = [a[k * 4 + p], a[k * 4 + c]]; [o[k * 4 + c], o[k * 4 + p]] = [o[k * 4 + p], o[k * 4 + c]]; }
    const d = a[c * 4 + c]; for (let k = 0; k < 4; k++) { a[k * 4 + c] /= d; o[k * 4 + c] /= d; }
    for (let r = 0; r < 4; r++) if (r !== c) { const f = a[c * 4 + r]; for (let k = 0; k < 4; k++) { a[k * 4 + r] -= f * a[k * 4 + c]; o[k * 4 + r] -= f * o[k * 4 + c]; } }
  }
  return new Float32Array(o);
}
/** mulberry32 */
export function random(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
