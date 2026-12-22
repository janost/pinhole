/* Thin WebGL2 helpers: programs, render targets, meshes, 4x4 matrices. */
'use strict';
const GLX = (() => {
  let gl;
  const pending = [];

  function init(canvas) {
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) return null;
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
    gl.getExtension('OES_texture_float_linear');
    gl.getExtension('KHR_parallel_shader_compile');
    return gl;
  }

  /* Programs are compiled without blocking; call ready() until it returns true. */
  function program(vs, fs, name) {
    const p = gl.createProgram(), sh = [];
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler3D;precision highp sampler2DShadow;\n' + src);
      gl.compileShader(s); gl.attachShader(p, s); sh.push(s);
    }
    ['aPos', 'aNor', 'aUv', 'iA', 'iB', 'iC'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    const o = { p, u: {}, name, units: {} };
    pending.push([o, sh]);
    return o;
  }
  function ready() {
    const ext = gl.getExtension('KHR_parallel_shader_compile');
    while (pending.length) {
      const [o, sh] = pending[0];
      if (ext && !gl.getProgramParameter(o.p, ext.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(o.p, gl.LINK_STATUS))
        throw new Error(o.name + ': ' + (gl.getProgramInfoLog(o.p) || '') + sh.map(s => gl.getShaderInfoLog(s) || '').join('\n'));
      const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS);
      gl.useProgram(o.p);
      let unit = 0;
      for (let i = 0; i < n; i++) {
        const inf = gl.getActiveUniform(o.p, i), nm = inf.name.replace('[0]', '');
        const loc = gl.getUniformLocation(o.p, inf.name);
        o.u[nm] = { loc, type: inf.type, size: inf.size };
        if (inf.type === gl.SAMPLER_2D || inf.type === gl.SAMPLER_3D || inf.type === gl.SAMPLER_2D_SHADOW) { gl.uniform1i(loc, unit); o.units[nm] = unit++; }
      }
      pending.shift();
    }
    return true;
  }

  /* use(prog, {uniform: value}); textures are passed as tex/fbo objects. */
  function use(o, vals) {
    gl.useProgram(o.p);
    set(o, vals);
  }
  function set(o, vals) {
    for (const k in vals) {
      const u = o.u[k]; if (!u) continue;
      const v = vals[k];
      switch (u.type) {
        case gl.FLOAT: u.size > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
        case gl.INT: gl.uniform1i(u.loc, v); break;
        case gl.SAMPLER_2D: case gl.SAMPLER_3D: case gl.SAMPLER_2D_SHADOW:
          gl.activeTexture(gl.TEXTURE0 + o.units[k]);
          gl.bindTexture(u.type === gl.SAMPLER_3D ? gl.TEXTURE_3D : gl.TEXTURE_2D, v.tex || v);
      }
    }
  }

  const FMT = () => ({
    rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT], r16f: [gl.R16F, gl.RED, gl.HALF_FLOAT],
    rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], r11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT],
  });
  function texture(w, h, fmt, opt = {}) {
    const f = FMT()[fmt], t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, f[0], w, h, 0, f[1], opt.type || f[2], opt.data || null);
    const min = opt.mip ? gl.LINEAR_MIPMAP_LINEAR : opt.nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, opt.nearest ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, opt.repeatS ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, opt.repeatT ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return { tex: t, w, h, fmt };
  }
  function target(w, h, fmt, opt) {
    const t = texture(w, h, fmt, opt);
    t.fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return t;
  }
  function pingpong(w, h, fmt, opt) {
    const o = { a: target(w, h, fmt, opt), b: target(w, h, fmt, opt), swap() { const t = this.a; this.a = this.b; this.b = t; } };
    return o;
  }
  function free(t) { if (!t) return; if (t.tex) gl.deleteTexture(t.tex); if (t.fb) gl.deleteFramebuffer(t.fb); (t.rb || []).forEach(r => gl.deleteRenderbuffer(r)); }

  function msaa(w, h, samples) {
    const fb = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    return { fb, w, h, rb: [c, d] };
  }
  function resolve(src, dst) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst.fb);
    gl.blitFramebuffer(0, 0, src.w, src.h, 0, 0, dst.w, dst.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }
  function shadowTarget(n) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, n, n, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    return { tex: t, fb, w: n, h: n };
  }
  function bind(t) { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); if (t) gl.viewport(0, 0, t.w, t.h); }

  /* mesh: {pos, nor, uv?, idx} */
  function mesh(m) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const put = (loc, arr, n) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); };
    put(0, m.pos, 3); if (m.nor) put(1, m.nor, 3); if (m.uv) put(2, m.uv, 2);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, n: m.idx.length };
  }
  function draw(m) { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); }

  let triVao;
  function tri() { if (!triVao) triVao = gl.createVertexArray(); gl.bindVertexArray(triVao); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  /* Per-instance attributes iA iB iC, 4 floats each. offset is in instances. */
  function instanced(vao) {
    const b = gl.createBuffer();
    gl.bindVertexArray(vao);
    for (let i = 3; i < 6; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    return {
      upload(arr, count) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr.subarray(0, count * 12), gl.DYNAMIC_DRAW); },
      point(offset) { gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < 3; i++) gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 48, offset * 48 + i * 16); },
    };
  }

  const M = {
    mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
    persp(fy, asp, n, f) { const t = 1 / Math.tan(fy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); },
    ortho(l, r, b, t, n, f) { return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]); },
    look(e, c, up) {
      const z = V.norm(V.sub(e, c)), x = V.norm(V.cross(up, z)), y = V.cross(z, x);
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]);
    },
    /* rotation Ry(yaw) * Rx(pitch) * Rz(roll), then translate, uniform scale */
    trs(p, yaw, pitch, roll, s = 1) {
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll);
      return new Float32Array([
        (cy * cz + sy * sx * sz) * s, cx * sz * s, (-sy * cz + cy * sx * sz) * s, 0,
        (-cy * sz + sy * sx * cz) * s, cx * cz * s, (sy * sz + cy * sx * cz) * s, 0,
        sy * cx * s, -sx * s, cy * cx * s, 0, p[0], p[1], p[2], 1]);
    },
    apply(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; },
  };
  const V = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
  };
  return { init, program, ready, use, set, texture, target, pingpong, free, msaa, resolve, shadowTarget, bind, mesh, draw, tri, instanced, M, V };
})();
