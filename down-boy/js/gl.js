// Small WebGL2 helpers. Everything hangs off the global DB so the page works from file://.
var DB = window.DB || {};
(() => {
  let gl;

  DB.initGL = canvas => {
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
    gl.getExtension('OES_texture_float_linear');
    DB.par = gl.getExtension('KHR_parallel_shader_compile');
    DB.gl = gl;
    DB.quad = gl.createVertexArray();
    return gl;
  };

  const FSQ = `#version 300 es
  out vec2 vUV; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); vUV=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;
  const HEAD = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp usampler2D;
  `;

  // Compile without waiting; link status is read on first use so drivers can work in parallel.
  DB.program = (fs, vs, name) => {
    const p = gl.createProgram();
    const add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; };
    const sv = add(gl.VERTEX_SHADER, vs ? HEAD + vs : FSQ), sf = add(gl.FRAGMENT_SHADER, HEAD + fs);
    gl.linkProgram(p);
    const loc = {}; let checked = false;
    const check = () => {
      checked = true;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        const log = [sv, sf].map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p);
        throw new Error((name || 'shader') + ': ' + log.slice(0, 1500));
      }
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i); loc[u.name.replace('[0]', '')] = { l: gl.getUniformLocation(p, u.name), t: u.type }; }
    };
    return {
      p, name,
      ready: () => !DB.par || gl.getProgramParameter(p, DB.par.COMPLETION_STATUS_KHR),
      use(uniforms) { if (!checked) check(); gl.useProgram(p); this.unit = 0; if (uniforms) this.set(uniforms); return this; },
      set(uniforms) {
        for (const k in uniforms) {
          const u = loc[k]; if (!u) continue; const v = uniforms[k];
          switch (u.t) {
            case gl.FLOAT: v.length ? gl.uniform1fv(u.l, v) : gl.uniform1f(u.l, v); break;
            case gl.FLOAT_VEC2: gl.uniform2fv(u.l, v); break;
            case gl.FLOAT_VEC3: gl.uniform3fv(u.l, v); break;
            case gl.FLOAT_VEC4: gl.uniform4fv(u.l, v); break;
            case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.l, false, v); break;
            case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.l, false, v); break;
            case gl.INT: case gl.BOOL: gl.uniform1i(u.l, v); break;
            default: { // samplers: pass a texture object {t, target}
              gl.activeTexture(gl.TEXTURE0 + this.unit); gl.bindTexture(v.target, v.t); gl.uniform1i(u.l, this.unit++);
            }
          }
        }
        return this;
      },
      draw() { gl.bindVertexArray(DB.quad); gl.drawArrays(gl.TRIANGLES, 0, 3); return this; },
    };
  };

  const FMT = () => ({
    R16F: [gl.R16F, gl.RED, gl.HALF_FLOAT], RG16F: [gl.RG16F, gl.RG, gl.HALF_FLOAT], RGBA16F: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
    RGBA8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], RGBA16UI: [gl.RGBA16UI, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT], R11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT],
  });

  // opts: layers (array texture), mips, wrap, nearest
  DB.texture = (w, h, fmt, o = {}) => {
    const f = FMT()[fmt], target = o.layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, t = gl.createTexture();
    const levels = o.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    gl.bindTexture(target, t);
    if (o.layers) gl.texStorage3D(target, levels, f[0], w, h, o.layers); else gl.texStorage2D(target, levels, f[0], w, h);
    const flt = o.nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : flt);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, flt);
    const [ws, wt] = Array.isArray(o.wrap) ? o.wrap : [o.wrap, o.wrap];
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, ws ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, wt ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return { t, target, w, h, fmt };
  };
  DB.canvasTexture = (cv, o = {}) => {
    const tex = DB.texture(cv.width, cv.height, 'RGBA8', o);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    if (o.mips) gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  };
  DB.mips = tex => { gl.bindTexture(tex.target, tex.t); gl.generateMipmap(tex.target); };
  DB.freeTex = (...ts) => ts.forEach(x => gl.deleteTexture(x.t));

  // attachments: [{tex, layer?, level?}]
  DB.fbo = (atts, depth) => {
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    atts.forEach((a, i) => a.layer != null
      ? gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, a.tex.t, a.level || 0, a.layer)
      : gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, a.tex.t, a.level || 0));
    if (depth) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, atts[0].tex.w, atts[0].tex.h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); f.depth = r; }
    gl.drawBuffers(atts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    f.w = atts[0].tex.w; f.h = atts[0].tex.h;
    return f;
  };
  DB.freeFbo = f => { if (f.depth) gl.deleteRenderbuffer(f.depth); gl.deleteFramebuffer(f); };
  DB.target = f => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (f) gl.viewport(0, 0, f.w, f.h); else gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); };

  // Interleaved-free vertex arrays: attrs = [[data, size], ...]
  DB.mesh = (attrs, index) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    attrs.forEach(([data, size, div], i) => { if (!data) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0); if (div) gl.vertexAttribDivisor(i, div);
    });
    let n = attrs[0][0].length / attrs[0][1], ix = false;
    if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); n = index.length; ix = true; }
    gl.bindVertexArray(null);
    return { vao, n, draw(inst, mode) { gl.bindVertexArray(vao); const m = mode == null ? gl.TRIANGLES : mode;
      if (ix) inst ? gl.drawElementsInstanced(m, n, gl.UNSIGNED_INT, 0, inst) : gl.drawElements(m, n, gl.UNSIGNED_INT, 0);
      else inst ? gl.drawArraysInstanced(m, 0, n, inst) : gl.drawArrays(m, 0, n); } };
  };
})();
