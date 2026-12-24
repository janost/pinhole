// Small WebGL 2 and matrix helpers. Matrices are column major arrays of 16, vectors are arrays of 3.
export const { sin, cos, tan, sqrt, abs, min, max, PI, exp, hypot, atan2, acos, asin, floor } = Math, TAU = 2 * PI;
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => hypot(a[0], a[1], a[2]);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mixv = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
export const apply = (m, p) => { const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]) / w, w]; };
export const lens = (fov, aspect, near, far) => { const f = 1 / tan(fov / 2), d = 1 / (near - far); return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * d, -1, 0, 0, 2 * far * near * d, 0]); };
export const lookAt = (eye, at, up = [0, 1, 0]) => { const z = unit(sub(eye, at)), x = unit(cross(up, z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]); };

export const inverse = m => { const a = [...m], o = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; for (let c = 0; c < 4; c++) { let p = c; for (let r = c + 1; r < 4; r++) if (abs(a[c * 4 + r]) > abs(a[c * 4 + p])) p = r; for (let k = 0; k < 4; k++) { [a[k * 4 + c], a[k * 4 + p]] = [a[k * 4 + p], a[k * 4 + c]]; [o[k * 4 + c], o[k * 4 + p]] = [o[k * 4 + p], o[k * 4 + c]]; } const d = a[c * 4 + c]; for (let k = 0; k < 4; k++) { a[k * 4 + c] /= d; o[k * 4 + c] /= d; } for (let r = 0; r < 4; r++) if (r !== c) { const f = a[c * 4 + r]; for (let k = 0; k < 4; k++) { a[k * 4 + r] -= f * a[k * 4 + c]; o[k * 4 + r] -= f * o[k * 4 + c]; } } } return new Float32Array(o); };

export function open(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return null;
  const side = gl.getExtension('KHR_parallel_shader_compile');
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DShadow;precision highp samplerCube;\n' + src); gl.compileShader(s); return s; };
  // Starts a program. Its uniforms are set through the object: p.set({ uTime: 1 }). Textures get their own unit each.
  function program(vs, fs, name) {
    const id = gl.createProgram(), a = shader(gl.VERTEX_SHADER, vs), b = shader(gl.FRAGMENT_SHADER, fs); gl.attachShader(id, a); gl.attachShader(id, b); gl.linkProgram(id);
    const p = { id, name, at: null, done: () => !side || gl.getProgramParameter(id, side.COMPLETION_STATUS_KHR),
      ready() {
        if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(name + ': ' + (gl.getShaderInfoLog(a) || gl.getShaderInfoLog(b) || gl.getProgramInfoLog(id)));
        p.at = {}; let unit = 0; gl.useProgram(id);
        for (let i = 0; i < gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i++) { const u = gl.getActiveUniform(id, i), n = u.name.replace(/\[0\]$/, ''), loc = gl.getUniformLocation(id, u.name); const tex = u.type === gl.SAMPLER_2D || u.type === gl.SAMPLER_CUBE || u.type === gl.SAMPLER_2D_SHADOW; p.at[n] = { loc, type: u.type, size: u.size, unit: tex ? unit : -1 }; if (tex) gl.uniform1i(loc, unit++); }
      },
      use(values) { gl.useProgram(id); return p.set(values); },
      set(values) {
        for (const k in values) { const u = p.at[k], v = values[k]; if (!u) continue;
          if (u.unit >= 0) { gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(u.type === gl.SAMPLER_CUBE ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D, v); }
          else if (u.type === gl.FLOAT) u.size > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.loc, v); else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.loc, v); else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.loc, v); else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.loc, false, v); else gl.uniform1i(u.loc, v); }
        return p; } };
    return p;
  }
  const texture = (w, h, { inner = gl.RGBA8, outer = gl.RGBA, type = gl.UNSIGNED_BYTE, filter = gl.LINEAR, data = null } = {}) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, outer, type, data); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  // Something to draw into. With samples it is drawn multisampled and settle() turns it into a texture.
  function target(w, h, { samples = 0, depth = false } = {}) {
    const tex = texture(w, h), out = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, out); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); let draw = out; const bufs = [];
    const buf = (format, at) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); samples ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h) : gl.renderbufferStorage(gl.RENDERBUFFER, format, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); bufs.push(r); };
    if (samples) { draw = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, draw); buf(gl.RGBA8, gl.COLOR_ATTACHMENT0); } if (depth) buf(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
    return { tex, w, h, bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, draw); gl.viewport(0, 0, w, h); }, settle() { if (!samples) return; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, draw); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, out); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, draw); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, depth ? [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT] : [gl.COLOR_ATTACHMENT0]); },
      drop() { gl.deleteTexture(tex); gl.deleteFramebuffer(out); if (draw !== out) gl.deleteFramebuffer(draw); bufs.forEach(b => gl.deleteRenderbuffer(b)); } };
  }
  const buffer = (data, kind = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, use); return b; };
  return { gl, program, texture, target, buffer };
}
