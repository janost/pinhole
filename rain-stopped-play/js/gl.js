// Thin WebGL2 helpers. One context, programs with cached uniform setters, and render targets.

export const canvas = document.getElementById('c');
export const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
export const floatOK = !!gl && !!gl.getExtension('EXT_color_buffer_float');
if (gl) { gl.getExtension('OES_texture_float_linear'); gl.getExtension('KHR_parallel_shader_compile'); }

const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp sampler3D;\n';

const setters = {
  0x1406: (l, v) => gl.uniform1f(l, v), 0x8B50: (l, v) => gl.uniform2fv(l, v), 0x8B51: (l, v) => gl.uniform3fv(l, v), 0x8B52: (l, v) => gl.uniform4fv(l, v),
  0x1404: (l, v) => gl.uniform1i(l, v), 0x8B56: (l, v) => gl.uniform1i(l, v), 0x8B5B: (l, v) => gl.uniformMatrix3fv(l, false, v), 0x8B5C: (l, v) => gl.uniformMatrix4fv(l, false, v),
};

const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, HEAD + src); gl.compileShader(s); return s; };

/** Compiles in the background. Errors surface on first use, so many programs can compile at once. */
export function program(name, vs, fs) {
  const p = gl.createProgram();
  const v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
  let u = null;
  const ready = () => {
    if (u) return;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = [v, f].map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p);
      throw new Error(name + ': ' + log);
    }
    u = {};
    let unit = 0;
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const a = gl.getActiveUniform(p, i), key = a.name.replace('[0]', ''), loc = gl.getUniformLocation(p, a.name);
      if (a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_3D) { const n = unit++, target = a.type === gl.SAMPLER_2D ? gl.TEXTURE_2D : gl.TEXTURE_3D; u[key] = t => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(target, t.tex || t); gl.uniform1i(loc, n); }; }
      else if (a.size > 1 && a.type === gl.FLOAT) u[key] = val => gl.uniform1fv(loc, val);
      else u[key] = val => setters[a.type](loc, val);
    }
  };
  return {
    name,
    /** Binds the program and sets every uniform it knows from the given objects. */
    use(...sets) { ready(); gl.useProgram(p); for (const s of sets) for (const k in s) if (u[k]) u[k](s[k]); return this; },
    ready,
    done: () => { const e = gl.getExtension('KHR_parallel_shader_compile'); return !e || gl.getProgramParameter(p, e.COMPLETION_STATUS_KHR); },
  };
}

const formats = {
  hdr: () => [gl.R11F_G11F_B10F, gl.RGB, gl.UNSIGNED_INT_10F_11F_11F_REV], // 4 bytes a pixel; an iGPU feels the difference
  hdra: () => [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
  r8: () => [gl.R8, gl.RED, gl.UNSIGNED_BYTE],
  rgba8: () => [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
};

export function target(w, h, { format = 'hdr', mips = false, wrapS = gl.CLAMP_TO_EDGE, depth = false } = {}) {
  const [internal, fmt, type] = formats[format]();
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, internal, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  let rb = null;
  if (depth) {
    rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  }
  return {
    tex, w, h,
    bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); },
    mip() { gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D); },
    free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fb); if (rb) gl.deleteRenderbuffer(rb); },
  };
}

export const FULL_VS = `out vec2 uv; void main(){ uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(uv*2.-1.,0.,1.); }`;
const empty = gl && gl.createVertexArray();
export function fullscreen() { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }

/** An instanced quad. attrs: [name location, size, stride offset] over one interleaved float buffer. */
export function instances(sizes, data, usage = gl.STATIC_DRAW) {
  const vao = gl.createVertexArray(), buf = gl.createBuffer(), stride = sizes.reduce((a, b) => a + b, 0) * 4;
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  let off = 0;
  sizes.forEach((s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(i, 1); off += s * 4; });
  gl.bindVertexArray(null);
  return {
    update(d, n) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, d.byteLength, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n); },
    draw(count, verts = 4, mode = gl.TRIANGLE_STRIP) { gl.bindVertexArray(vao); gl.drawArraysInstanced(mode, 0, verts, count); },
  };
}

/** A tiling lattice of random bytes. With hardware filtering this is value noise for one fetch an octave. */
export function noiseTexture(n = 32) {
  const t = gl.createTexture(), d = new Uint8Array(n * n * n * 2);
  let s = 1234567;
  for (let i = 0; i < d.length; i++) { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0; d[i] = (s >>> 13) & 255; }
  gl.bindTexture(gl.TEXTURE_3D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, n, n, n, 0, gl.RG, gl.UNSIGNED_BYTE, d);
  for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return { tex: t };
}
