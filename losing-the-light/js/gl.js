// Small WebGL 2 helpers.

/** Starts building a program without waiting for it. Ask ready() before the first use. */
export function program(gl, vertex, fragment, record) {
  const p = gl.createProgram(), parallel = gl.getExtension('KHR_parallel_shader_compile');
  const shaders = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, text]) => {
    const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\n' + text.trim()); gl.compileShader(s); gl.attachShader(p, s); return s;
  });
  if (record) gl.transformFeedbackVaryings(p, record, gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(p);
  let at = null;
  return {
    ready: () => !!at || !parallel || gl.isContextLost() || gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR),
    use() {
      if (!at) {
        if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(shaders.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
        at = new Map();
        for (let n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) ?? 0; n--;) { const u = gl.getActiveUniform(p, n); at.set(u.name, { place: gl.getUniformLocation(p, u.name), type: u.type }); }
      }
      gl.useProgram(p); return this;
    },
    /** Sets uniforms by name. A texture takes the next free unit. Names the shader doesn't have are ignored. */
    set(values) {
      let unit = 0;
      for (const name in values) {
        const u = at.get(name), v = values[name]; if (!u) continue;
        if (u.type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(u.place, unit++); }
        else if (u.type === gl.FLOAT) gl.uniform1f(u.place, v);
        else if (u.type === gl.UNSIGNED_INT) gl.uniform1ui(u.place, v);
        else gl[{ [gl.FLOAT_VEC2]: 'uniform2fv', [gl.FLOAT_VEC3]: 'uniform3fv', [gl.FLOAT_VEC4]: 'uniform4fv' }[u.type]](u.place, v);
      }
      return this;
    },
  };
}

/** Textures of one size that are drawn into together. kinds: 'colour' (RGBA8), 'half' (RGBA16F) or 'two' (RG16F). The first `mips` of them have smaller copies. */
export function surface(gl, width, height, kinds, mips = 0) {
  const FORMATS = { colour: [gl.RGBA8, gl.RGBA], half: [gl.RGBA16F, gl.RGBA], two: [gl.RG16F, gl.RG] };
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  const textures = kinds.map((kind, n) => {
    const small = n < mips;
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, small ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1, FORMATS[kind][0], width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + n, gl.TEXTURE_2D, t, 0); return t;
  });
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw Error('This browser cannot draw into ' + kinds);
  gl.drawBuffers(kinds.map((_, n) => gl.COLOR_ATTACHMENT0 + n));
  return {
    width, height, textures,
    into() { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, width, height); return this; },
    shrink() { for (const t of textures.slice(0, mips)) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); } },
    free() { gl.deleteFramebuffer(fb); textures.forEach(t => gl.deleteTexture(t)); },
  };
}

/** 256 x 256 random numbers. Green is red moved by (37, 239), so that one fetch gives two layers of 3D noise. */
export function grain(gl) {
  let s = 20061; const next = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) >>> 24; };
  const N = 256, px = new Uint8Array(N * N * 4); for (let n = 0; n < N * N; n++) { px[n * 4] = next(); px[n * 4 + 2] = next(); px[n * 4 + 3] = next(); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) px[(y * N + x) * 4 + 1] = px[(((y + 239) & 255) * N + ((x + 37) & 255)) * 4];
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t;
}
