// Small WebGL2 helpers: programs, textures, targets, meshes and the few matrices I need.

export const canvas = document.getElementById('c');
export const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
if (!gl) { document.body.classList.add('closed'); throw new Error('This needs WebGL 2.'); }

export function program(name, vs, fs) {
  const p = gl.createProgram();
  const shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DShadow; precision highp usampler2D;\n' + src);
    gl.compileShader(s);
    gl.attachShader(p, s);
    return s;
  });
  gl.linkProgram(p);
  // Uniform locations are looked up lazily, so linking can happen in parallel in the driver.
  let locs = null;
  const units = {};
  let nextUnit = 0;
  const loc = n => {
    if (!locs) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + shaders.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
      locs = {};
    }
    return n in locs ? locs[n] : (locs[n] = gl.getUniformLocation(p, n));
  };
  return {
    p,
    use() { loc('_'); gl.useProgram(p); return this; },
    f(n, ...v) { const l = loc(n); if (l) gl['uniform' + v.length + 'f'](l, ...v); return this; },
    i(n, v) { const l = loc(n); if (l) gl.uniform1i(l, v); return this; },
    v3(n, a) { const l = loc(n); if (l) gl.uniform3fv(l, a); return this; },
    v4(n, a) { const l = loc(n); if (l) gl.uniform4fv(l, a); return this; },
    m4(n, a) { const l = loc(n); if (l) gl.uniformMatrix4fv(l, false, a); return this; },
    tex(n, t) {
      const l = loc(n);
      if (!l) return this;
      const u = n in units ? units[n] : (units[n] = nextUnit++);
      gl.activeTexture(gl.TEXTURE0 + u);
      gl.bindTexture(t.target || gl.TEXTURE_2D, t.tex);
      gl.uniform1i(l, u);
      return this;
    },
  };
}

const FORMATS = {
  rgba8: () => [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
  srgb8: () => [gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE],
  rgba16f: () => [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
  rgba16fUp: () => [gl.RGBA16F, gl.RGBA, gl.FLOAT],
  r11: () => [gl.R11F_G11F_B10F, gl.RGB, gl.FLOAT],
  depth: () => [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT],
  rgba8ui: () => [gl.RGBA8UI, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE],
};

export function texture(w, h, fmt, { filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, data = null, compare = false, mips = false } = {}) {
  const [int, f, t] = FORMATS[fmt]();
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, int, w, h, 0, f, t, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  if (compare) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  }
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  return { tex, w, h, f, t };
}

export function canvasTexture(c, fmt = 'srgb8') {
  const [int, f, t] = FORMATS[fmt]();
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, int, f, t, c);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { tex, w: c.width, h: c.height };
}

export function target(color, depth) {
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  if (color) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color.tex, 0);
  else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.tex, 0);
  const any = color || depth;
  return { fb, color, depth, w: any.w, h: any.h };
}

export function msaaTarget(w, h, samples, int) {
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  const rbs = [[int, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([format, at]) => {
    const rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, rb);
    return rb;
  });
  return { fb, rbs, w, h };
}

export function bind(t) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
  gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height);
}

export function freeTarget(t) {
  if (!t) return;
  for (const a of [t.color, t.depth]) if (a) gl.deleteTexture(a.tex);
  for (const r of t.rbs || []) gl.deleteRenderbuffer(r);
  gl.deleteFramebuffer(t.fb);
}

const empty = gl && gl.createVertexArray();
export function fullscreen() { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
export const FULL_VS = `out vec2 uv; void main(){ uv = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(uv*2.-1., 0., 1.); }`;

// Uploads a Builder. Attribute slots: 0 position, 1 normal, 2 uv, 3 colour + material.
export function mesh(b, instanceLayout) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const n = b.pos.length / 3;
  const buf = new ArrayBuffer(n * 36), f = new Float32Array(buf), u = new Uint8Array(buf);
  for (let i = 0; i < n; i++) {
    f.set([b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2], b.nor[i * 3], b.nor[i * 3 + 1], b.nor[i * 3 + 2], b.uv[i * 2], b.uv[i * 2 + 1]], i * 9);
    u.set([b.col[i * 4], b.col[i * 4 + 1], b.col[i * 4 + 2], b.col[i * 4 + 3]], i * 36 + 32);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
  [[3, gl.FLOAT, 0], [3, gl.FLOAT, 12], [2, gl.FLOAT, 24], [4, gl.UNSIGNED_BYTE, 32]].forEach(([size, type, off], i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, type, false, 36, off);
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(b.idx), gl.STATIC_DRAW);
  let inst = null;
  if (instanceLayout) {
    inst = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    let stride = 0;
    for (const s of instanceLayout) stride += s * 4;
    let off = 0;
    instanceLayout.forEach((s, i) => {
      gl.enableVertexAttribArray(4 + i);
      gl.vertexAttribPointer(4 + i, s, gl.FLOAT, false, stride, off);
      gl.vertexAttribDivisor(4 + i, 1);
      off += s * 4;
    });
  }
  gl.bindVertexArray(null);
  const count = b.idx.length;
  return {
    tris: count / 3,
    draw() { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0); },
    // data: Float32Array holding `n` instances.
    drawInstances(data, n) {
      if (!n) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
      gl.bindVertexArray(vao);
      gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0, n);
    },
  };
}

export const M = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  persp(fovy, aspect, n, f) {
    const t = 1 / Math.tan(fovy / 2);
    return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
  },
  ortho(l, r, b, t, n, f) {
    return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
  },
  // View matrix from a position and three unit axes (right, up, back).
  view(e, x, y, z) {
    const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -d(x, e), -d(y, e), -d(z, e), 1]);
  },
  inv(m) {
    const o = new Float32Array(16), a = Array.from({ length: 4 }, (_, r) => [m[r], m[4 + r], m[8 + r], m[12 + r], +(r === 0), +(r === 1), +(r === 2), +(r === 3)]);
    for (let i = 0; i < 4; i++) {
      let p = i;
      for (let r = i + 1; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
      [a[i], a[p]] = [a[p], a[i]];
      const k = a[i][i];
      for (let c = 0; c < 8; c++) a[i][c] /= k;
      for (let r = 0; r < 4; r++) if (r !== i) { const q = a[r][i]; if (q) for (let c = 0; c < 8; c++) a[r][c] -= q * a[i][c]; }
    }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][4 + c];
    return o;
  },
};
