// Small WebGL2 helpers.
'use strict';
const canvas = document.getElementById('c'), gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
const FLOAT = gl && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); if (gl) gl.getExtension('OES_texture_float_linear');
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
`;
const FULL = `${HEAD}out vec2 uv; void main(){ uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(uv*2.-1.,1.,1.); }`;
function program(vs, fs, name) {
  const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); return o; });
  gl.linkProgram(p); const u = new Map();
  let ok = false; const check = () => { if (ok) return; ok = true; if (gl.getProgramParameter(p, gl.LINK_STATUS)) return; const log = sh.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p); console.error(name + ': ' + log); };
  const at = n => { let l = u.get(n); if (l === undefined) u.set(n, l = gl.getUniformLocation(p, n)); return l; };
  return { p, name, use(v = {}) { check(); gl.useProgram(p); let unit = 0; for (const k in v) { const x = v[k], l = at(k); if (l === null) continue; if (typeof x === 'number') gl.uniform1f(l, x); else if (x instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(l, unit++); } else if (x.length === 2) gl.uniform2fv(l, x); else if (x.length === 3) gl.uniform3fv(l, x); else if (x.length === 4) gl.uniform4fv(l, x); else if (x.length === 16) gl.uniformMatrix4fv(l, false, x); else gl.uniform4fv(l, x); } return this; } };
}
const pass = (fs, name) => program(FULL, HEAD + 'in vec2 uv; out vec4 o;\n' + fs, name);
function texture(w, h, fmt, { data = null, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, mip = false } = {}) {
  const F = { rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], r16f: [gl.R16F, gl.RED, gl.HALF_FLOAT], r11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], depth: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], r32f: [gl.R16F, gl.RED, gl.FLOAT] }[fmt];
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, F[0], w, h, 0, F[1], F[2], data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); if (mip && data) gl.generateMipmap(gl.TEXTURE_2D); return t;
}
function target(w, h, fmt, o = {}) {
  const t = texture(w, h, fmt, o), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (o.depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, o.depth, 0);
  return { t, f, w, h, bind(clear) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); if (clear) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } return this; }, free() { gl.deleteTexture(t); gl.deleteFramebuffer(f); } };
}
const blank = gl && gl.createVertexArray(), full = () => { gl.bindVertexArray(blank); gl.drawArrays(gl.TRIANGLES, 0, 3); };
function buffer(data, usage = gl.STATIC_DRAW) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); return b; }

const M4 = {
  persp: (fov, asp, n, f, sx = 0, sy = 0) => { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, sx, sy, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; },
  look: (e, c, roll = 0) => { const z = V.norm(V.sub(e, c)), u = [Math.sin(roll), Math.cos(roll), 0], x = V.norm(V.cross(u, z)), y = V.cross(z, x), d = a => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]; },
  mul: (a, b) => { const o = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[j * 4 + i] = a[i] * b[j * 4] + a[4 + i] * b[j * 4 + 1] + a[8 + i] * b[j * 4 + 2] + a[12 + i] * b[j * 4 + 3]; return o; },
  inv: m => { const s = [], [a, b, c, d, e, f, g, h, i, j, k, l, n, o, p, q] = m, A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g, G = i * o - j * n, H = i * p - k * n, I = i * q - l * n, K = j * p - k * o, L = j * q - l * o, N = k * q - l * p, z = 1 / (A * N - B * L + C * K + D * I - E * H + F * G); return [(f * N - g * L + h * K) * z, (c * L - b * N - d * K) * z, (o * F - p * E + q * D) * z, (k * E - j * F - l * D) * z, (g * I - e * N - h * H) * z, (a * N - c * I + d * H) * z, (p * C - n * F - q * B) * z, (i * F - k * C + l * B) * z, (e * L - f * I + h * G) * z, (b * I - a * L - d * G) * z, (n * E - o * C + q * A) * z, (j * C - i * E - l * A) * z, (f * H - e * K - g * G) * z, (a * K - b * H + c * G) * z, (o * B - n * D - p * A) * z, (i * D - j * B + k * A) * z]; }
};
