// Small WebGL2 helpers shared by the simulation and the renderer.
'use strict';
const GLH = {
  gl: null,
  vao: null,

  init(canvas) {
    const gl = canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false,
      powerPreference: 'high-performance', preserveDrawingBuffer: false,
    });
    if (!gl) return null;
    if (!gl.getExtension('EXT_color_buffer_float') || !gl.getExtension('EXT_float_blend')) return null;
    gl.getExtension('OES_texture_float_linear');
    this.gl = gl;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.DITHER);
    return gl;
  },

  // Compiles a program and collects its uniform locations. `defs` become #defines.
  program(vs, fs, defs = {}) {
    const gl = this.gl;
    const head = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;\n' +
      Object.entries(defs).map(([k, v]) => `#define ${k} ${v}\n`).join('');
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, head + src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      p['s' + type] = s;
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = [gl.getProgramInfoLog(p), gl.getShaderInfoLog(p['s' + gl.VERTEX_SHADER]), gl.getShaderInfoLog(p['s' + gl.FRAGMENT_SHADER])].join('\n');
      throw new Error('shader: ' + log);
    }
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      const name = info.name.replace(/\[0\]$/, '');
      u[name] = { loc: gl.getUniformLocation(p, info.name), type: info.type };
    }
    return { p, u };
  },

  tex(w, h, internal, { filter = 'NEAREST', wrapS = 'CLAMP_TO_EDGE', wrapT = 'CLAMP_TO_EDGE', data = null, mips = false } = {}) {
    const gl = this.gl;
    const t = gl.createTexture();
    const [fmt, type] = this.formatOf(internal);
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (mips) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl[internal], w, h, 0, fmt, type, data);
      gl.generateMipmap(gl.TEXTURE_2D);
    } else {
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl[internal], w, h);
      if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, fmt, type, data);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl[filter]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl[filter]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl[wrapS]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl[wrapT]);
    return Object.assign(t, { w, h, internal, target: gl.TEXTURE_2D });
  },

  tex3(w, h, d, internal, { filter = 'LINEAR', wrapR = 'REPEAT' } = {}) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl[internal], w, h, d);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl[filter]);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl[filter]);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl[wrapR]);
    return Object.assign(t, { w, h, d, internal, target: gl.TEXTURE_3D });
  },

  formatOf(internal) {
    const gl = this.gl;
    return {
      RGBA32F: [gl.RGBA, gl.FLOAT], RGBA16F: [gl.RGBA, gl.HALF_FLOAT], RGBA8: [gl.RGBA, gl.UNSIGNED_BYTE],
      R11F_G11F_B10F: [gl.RGB, gl.HALF_FLOAT], RG16F: [gl.RG, gl.HALF_FLOAT],
    }[internal];
  },

  // Framebuffer over 2D textures, or [texture3D, layer] pairs.
  fbo(...atts) {
    const gl = this.gl;
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    atts.forEach((a, i) => {
      if (Array.isArray(a)) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, a[0], 0, a[1]);
      else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, a, 0);
    });
    gl.drawBuffers(atts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo ' + st);
    const a = Array.isArray(atts[0]) ? atts[0][0] : atts[0];
    return Object.assign(f, { w: a.w, h: a.h });
  },

  // Uses a program and sets every uniform given by name. Textures get units in order.
  use(prog, vals) {
    const gl = this.gl;
    gl.useProgram(prog.p);
    let unit = 0;
    for (const k in vals) {
      const u = prog.u[k];
      if (!u) continue;
      const v = vals[k];
      switch (u.type) {
        case gl.SAMPLER_2D: case gl.SAMPLER_3D:
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(v.target, v);
          gl.uniform1i(u.loc, unit++);
          break;
        case gl.FLOAT: v.length ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
        case gl.INT: gl.uniform1i(u.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, v); break;
        default: throw new Error('uniform type ' + u.type + ' ' + k);
      }
    }
  },

  // Full-target draw into a framebuffer (null = canvas), optionally limited to a rect.
  draw(f, w, h, x = 0, y = 0) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.viewport(x, y, w ?? f.w, h ?? f.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  },
};

const VS_FULL = `
out vec2 uv;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0,1); }`;
