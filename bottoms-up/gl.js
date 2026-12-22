// Small WebGL2 layer: programs with typed uniforms, render targets, full-screen passes.
// Everything is a classic script sharing one global, `BU`, so the page also works from file://.
const BU = {};

BU.gl = (canvas) => {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  gl.getExtension('KHR_parallel_shader_compile');
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const FULLSCREEN = `#version 300 es
  out vec2 vUv;
  void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.-1., 0., 1.); }`;
  const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n';

  // Compiling is split from linking checks so the driver can build all programs in parallel.
  function program(fs, vs) {
    const p = gl.createProgram();
    const add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; };
    const v = add(gl.VERTEX_SHADER, vs ? HEAD + vs : FULLSCREEN);
    const f = add(gl.FRAGMENT_SHADER, HEAD + fs);
    gl.linkProgram(p);
    let uniforms = null;
    return {
      p,
      ready() {
        if (uniforms) return uniforms;
        if (!gl.getProgramParameter(p, gl.LINK_STATUS))
          throw new Error([gl.getShaderInfoLog(v), gl.getShaderInfoLog(f), gl.getProgramInfoLog(p)].join('\n'));
        uniforms = {};
        const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < n; i++) {
          const a = gl.getActiveUniform(p, i);
          uniforms[a.name.replace('[0]', '')] = { loc: gl.getUniformLocation(p, a.name), type: a.type, array: a.size > 1 };
        }
        return uniforms;
      },
    };
  }

  function bind(prog, values) {
    const uniforms = prog.ready();
    gl.useProgram(prog.p);
    let unit = 0;
    for (const name in values) {
      const u = uniforms[name];
      if (!u) continue;
      const v = values[name];
      switch (u.type) {
        case gl.SAMPLER_2D:
          gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); gl.uniform1i(u.loc, unit++); break;
        case gl.FLOAT: u.array ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, v); break;
        default: throw new Error('uniform type ' + name);
      }
    }
  }

  function target(w, h, o = {}) {
    const [internal, format, type] = {
      rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], r11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT],
    }[o.format || 'rgba16f'];
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const levels = o.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    gl.texStorage2D(gl.TEXTURE_2D, levels, internal, w, h);
    const mag = o.nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : mag);
    const wrap = { repeat: gl.REPEAT, mirror: gl.MIRRORED_REPEAT }[o.wrap] || gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (o.aniso && aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, o.aniso);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return {
      tex, fbo, w, h,
      mip() { gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D); },
      free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); },
    };
  }

  // Uploads an ImageBitmap (already flipped) as an sRGB texture with mipmaps.
  function image(cv, o = {}) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, o.linear ? gl.RGBA8 : gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return { tex, w: cv.width, h: cv.height, free() { gl.deleteTexture(tex); } };
  }

  // Draws a full-screen triangle, or `draw.count` instanced vertices when `draw` is given.
  function pass(prog, out, values, draw) {
    bind(prog, values);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fbo : null);
    gl.viewport(0, 0, out ? out.w : canvas.width, out ? out.h : canvas.height);
    if (!draw) { gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3); return; }
    if (draw.rows) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, draw.rows[0], out.w, draw.rows[1]); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); return; }
    if (draw.clear) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.enable(gl.BLEND);
    draw.add ? gl.blendFunc(gl.ONE, gl.ONE) : gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (draw.instances) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, draw.count, draw.instances);
    else gl.drawArrays(draw.points ? gl.POINTS : gl.TRIANGLES, 0, draw.count);
    gl.disable(gl.BLEND);
  }

  // The same full-screen pass in n horizontal strips, one per slice of idle time.
  function* strips(prog, out, values, n) {
    const h = out.h / n;
    for (let i = 0; i < n; i++) { pass(prog, out, values, { rows: [i * h, h] }); yield; }
  }

  return { gl, program, target, image, pass, strips };
};
