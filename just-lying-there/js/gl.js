'use strict';
// Thin WebGL2 layer: programs with cached uniforms, textures, framebuffers, camera maths.
const JLT = {};

JLT.gl = (() => {
  const canvas = document.getElementById('view');
  const gl = canvas.getContext('webgl2', {
    antialias: false, alpha: false, depth: false, stencil: false,
    powerPreference: 'high-performance', preserveDrawingBuffer: false,
  });
  if (!gl) return null;
  gl.getExtension('EXT_color_buffer_float');
  gl.getExtension('EXT_float_blend');
  gl.getExtension('OES_texture_float_linear');
  gl.getExtension('EXT_texture_filter_anisotropic');
  return gl;
})();

JLT.G = (() => {
  const gl = JLT.gl;
  if (!gl) return null;

  const programs = [];
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp usampler2D;
`;

  function shader(type, src, label) {
    const s = gl.createShader(type);
    gl.shaderSource(s, HEAD + src);
    gl.compileShader(s);
    s.src = src; s.label = label;
    return s;
  }

  // Compile errors are only read on failure, so the driver can compile in parallel.
  function program(label, vs, fs) {
    const p = gl.createProgram();
    const a = shader(gl.VERTEX_SHADER, vs, label), b = shader(gl.FRAGMENT_SHADER, fs, label);
    gl.attachShader(p, a); gl.attachShader(p, b);
    gl.linkProgram(p);
    const P = { p, label, u: null };
    P.use = () => {
      if (!P.u) {
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
          throw new Error(label + ': ' + gl.getProgramInfoLog(p) + '\nVS ' + gl.getShaderInfoLog(a) + '\nFS ' + gl.getShaderInfoLog(b));
        }
        P.u = {};
        const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < n; i++) {
          const inf = gl.getActiveUniform(p, i);
          const name = inf.name.replace(/\[0\]$/, '');
          P.u[name] = { loc: gl.getUniformLocation(p, name), type: inf.type, size: inf.size };
        }
      }
      gl.useProgram(p);
      P.unit = 0;
      return P;
    };
    // Set uniforms by name; textures get the next free unit. Names the shader lacks are ignored.
    P.set = (vals) => {
      for (const k in vals) {
        const u = P.u[k], v = vals[k];
        if (!u || v === undefined || v === null) continue;
        switch (u.type) {
          case gl.FLOAT: u.size > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
          case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v); break;
          case gl.UNSIGNED_INT: gl.uniform1ui(u.loc, v); break;
          case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
          case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, v); break;
          default:
            gl.activeTexture(gl.TEXTURE0 + P.unit);
            gl.bindTexture(v.target || gl.TEXTURE_2D, v.tex);
            gl.uniform1i(u.loc, P.unit++);
        }
      }
      return P;
    };
    programs.push(P);
    return P;
  }

  const FMT = {
    rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
    r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE],
    rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
    rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT],
    r11g11b10: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT],
    rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT],
    r32f: [gl.R32F, gl.RED, gl.FLOAT],
    rgba16ui: [gl.RGBA16UI, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT],
    depth: [gl.DEPTH_COMPONENT32F, gl.DEPTH_COMPONENT, gl.FLOAT],
  };

  function texture(w, h, fmt, { data = null, filter = 'linear', wrap = 'clamp', mips = false } = {}) {
    const [i, f, t] = FMT[fmt];
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, data);
    const near = filter === 'nearest' || fmt === 'depth' || fmt === 'rgba16ui';
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    const wr = wrap === 'repeat' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
    if (mips && data) gl.generateMipmap(gl.TEXTURE_2D);
    return { tex, w, h, fmt, target: gl.TEXTURE_2D };
  }

  function target(w, h, colors, depth) {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const T = { fb, w, h, c: [], d: null };
    colors.forEach((c, i) => {
      const t = c.tex ? c : texture(w, h, c.fmt || c, c.fmt ? c : {});
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.tex, 0);
      T.c.push(t);
    });
    if (depth) {
      T.d = depth.tex ? depth : texture(w, h, 'depth');
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, T.d.tex, 0);
    }
    gl.drawBuffers(T.c.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    T.bind = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); return T; };
    T.free = () => { T.c.forEach((t) => gl.deleteTexture(t.tex)); if (T.d) gl.deleteTexture(T.d.tex); gl.deleteFramebuffer(fb); };
    return T;
  }

  const empty = gl.createVertexArray();
  function tri() { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  // Indexed grid of n x n quads with no attributes: the vertex shader reads gl_VertexID.
  function grid(n) {
    const vao = gl.createVertexArray(), ib = gl.createBuffer();
    gl.bindVertexArray(vao);
    const m = n + 1, idx = new Uint32Array(n * n * 6);
    let k = 0;
    for (let j = n - 1; j >= 0; j--) for (let i = 0; i < n; i++) { // near rows first for the usual view: less overdraw
      const a = j * m + i, b = a + 1, c = a + m, d = c + 1;
      if ((i + j) & 1) { idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
      else { idx[k++] = a; idx[k++] = c; idx[k++] = d; idx[k++] = a; idx[k++] = d; idx[k++] = b; }
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { n, draw() { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0); } };
  }

  const FSQ = `out vec2 uv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); uv = p; gl_Position = vec4(p*2.-1.,0.,1.); }`;

  return { gl, programs, program, texture, target, tri, grid, empty, FSQ };
})();

JLT.M = {
  // Rotation-only view-projection. The camera sits at the origin; shaders subtract uCam themselves.
  viewProj(fwd, up, fovY, aspect, near, far) {
    const M = JLT.M;
    const f = M.norm(fwd), r = M.norm(M.cross(f, up)), u = M.cross(r, f);
    const t = 1 / Math.tan(fovY / 2), a = (far + near) / (near - far), b = 2 * far * near / (near - far);
    const m = new Float32Array(16);
    const px = t / aspect, py = t;
    for (let i = 0; i < 3; i++) {
      m[i * 4] = px * r[i]; m[i * 4 + 1] = py * u[i]; m[i * 4 + 2] = -a * f[i]; m[i * 4 + 3] = f[i];
    }
    m[12] = 0; m[13] = 0; m[14] = b; m[15] = 0;
    return { m, f, r, u, t, aspect, near, far };
  },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
JLT.clamp = (x, a, b) => Math.min(b, Math.max(a, x));
JLT.smooth = (a, b, x) => { const t = JLT.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
JLT.lerp = (a, b, t) => a + (b - a) * t;
