'use strict';
/* Thin WebGL2 helpers: programs with automatic uniform dispatch, textures, render targets. */

function makeGL(canvas) {
  const gl = canvas.getContext('webgl2', {
    antialias: false, alpha: false, depth: false, stencil: false,
    powerPreference: 'high-performance', preserveDrawingBuffer: false,
  });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  gl.getExtension('EXT_float_blend');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const parallel = gl.getExtension('KHR_parallel_shader_compile');

  const emptyVAO = gl.createVertexArray();
  gl.bindVertexArray(emptyVAO);

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  }

  /* Starts compiling right away; finish() resolves uniforms once the driver is done. */
  function program(name, vs, fs) {
    const p = gl.createProgram();
    const v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, v); gl.attachShader(p, f);
    gl.linkProgram(p);
    const prog = { name, p, u: null, units: null,
      ready() { return !parallel || gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR); },
      finish() {
        if (prog.u) return prog;
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
          throw new Error(name + ': ' + (gl.getShaderInfoLog(v) || '') + (gl.getShaderInfoLog(f) || '') + (gl.getProgramInfoLog(p) || ''));
        }
        prog.u = {};
        let unit = 0;
        const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < n; i++) {
          const a = gl.getActiveUniform(p, i);
          const key = a.name.replace('[0]', '');
          const e = { loc: gl.getUniformLocation(p, a.name), type: a.type, size: a.size };
          if (SAMPLERS.has(a.type)) e.unit = unit++;
          prog.u[key] = e;
        }
        return prog;
      } };
    return prog;
  }

  const SAMPLERS = new Set([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.UNSIGNED_INT_SAMPLER_3D, gl.UNSIGNED_INT_SAMPLER_2D, gl.INT_SAMPLER_2D]);

  function use(prog, vals) {
    prog.finish();
    gl.useProgram(prog.p);
    set(prog, vals);
  }

  function set(prog, vals) {
    for (const k in vals) {
      const e = prog.u[k];
      if (!e) continue;
      const v = vals[k];
      switch (e.type) {
        case gl.FLOAT: e.size > 1 ? gl.uniform1fv(e.loc, v) : gl.uniform1f(e.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(e.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(e.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(e.loc, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(e.loc, false, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(e.loc, v); break;
        default:
          gl.activeTexture(gl.TEXTURE0 + e.unit);
          gl.bindTexture(v.target, v.tex);
          gl.uniform1i(e.loc, e.unit);
      }
    }
  }

  function tex2D(w, h, ifmt, fmt, type, data, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, filter);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, wrap);
    return { target: gl.TEXTURE_2D, tex, w, h, ifmt, fmt, type };
  }

  function tex3D(w, h, d, ifmt, fmt, type, filter = gl.LINEAR) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, tex);
    gl.texStorage3D(gl.TEXTURE_3D, 1, ifmt, w, h, d);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, p, filter);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE);
    return { target: gl.TEXTURE_3D, tex, w, h, d, ifmt, fmt, type };
  }

  function upload3D(t, data) {
    gl.bindTexture(gl.TEXTURE_3D, t.tex);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, t.w, t.h, t.d, t.fmt, t.type, data);
  }

  function upload2D(t, data) {
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, t.w, t.h, t.fmt, t.type, data);
  }

  function fromCanvas(cv, { srgb = true, wrap = gl.CLAMP_TO_EDGE } = {}) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return { target: gl.TEXTURE_2D, tex, w: cv.width, h: cv.height };
  }

  function target(w, h, ifmt = gl.RGBA16F, fmt = gl.RGBA, type = gl.HALF_FLOAT) {
    const t = tex2D(w, h, ifmt, fmt, type, null);
    t.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    return t;
  }

  function free(t) { if (t) { gl.deleteTexture(t.tex); if (t.fbo) gl.deleteFramebuffer(t.fbo); } }

  function bind(t, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
    gl.viewport(0, 0, t ? t.w : w, t ? t.h : h);
  }

  function tri() { gl.drawArrays(gl.TRIANGLES, 0, 3); }

  return { gl, program, use, set, tex2D, tex3D, upload2D, upload3D, fromCanvas, target, free, bind, tri };
}
