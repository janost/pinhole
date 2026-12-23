// Small WebGL2 helpers.
export function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n' + src);
    gl.compileShader(s);
    gl.attachShader(p, s);
    p[type] = s;
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error([gl.getShaderInfoLog(p[gl.VERTEX_SHADER]), gl.getShaderInfoLog(p[gl.FRAGMENT_SHADER]), gl.getProgramInfoLog(p)].join('\n'));
  }
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const { name } = gl.getActiveUniform(p, i);
    u[name.replace('[0]', '')] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

export function texture(gl, w, h, internal, format, type, data = null, { min = gl.LINEAR, mag = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE } = {}) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}

// A multisampled target that resolves to a colour texture and a depth texture.
export function target(gl, w, h, samples, { mips = false, wrap = gl.CLAMP_TO_EDGE } = {}) {
  const T = { w, h };
  T.color = texture(gl, w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, { wrap, min: mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR });
  T.depth = texture(gl, w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, { min: gl.NEAREST, mag: gl.NEAREST, wrap });
  T.fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.color, 0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, T.depth, 0);
  T.rc = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, T.rc);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
  T.rd = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, T.rd);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
  T.ms = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, T.rc);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.rd);
  T.resolve = () => {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.fbo);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
  };
  T.free = () => {
    gl.deleteTexture(T.color); gl.deleteTexture(T.depth); gl.deleteRenderbuffer(T.rc); gl.deleteRenderbuffer(T.rd);
    gl.deleteFramebuffer(T.fbo); gl.deleteFramebuffer(T.ms);
  };
  return T;
}

// Column-major 4x4s.
export const persp = (fovy, aspect, near, far) => {
  const f = 1 / Math.tan(fovy / 2), k = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * k, -1, 0, 0, 2 * far * near * k, 0];
};
export const mul = (a, b) => {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
};
// World to eye, from an eye position and yaw, pitch, roll. Looks down -z at zero.
export const view = ([x, y, z], yaw, pitch, roll) => {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  // Rows of the inverse rotation: right, up, back.
  const f = [-sy * cp, sp, -cy * cp], r0 = [cy, 0, -sy], u0 = [sy * sp, cp, cy * sp];
  const r = r0.map((v, i) => v * cr + u0[i] * sr), u = u0.map((v, i) => v * cr - r0[i] * sr), b = f.map(v => -v);
  const d = q => -(q[0] * x + q[1] * y + q[2] * z);
  return [r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, d(r), d(u), d(b), 1];
};
export const ortho = (l, r, b, t, n, f) => [2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1];
