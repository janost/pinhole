// Thin layer over WebGL2: programs with cached uniforms, textures, render targets, vertex arrays.
export function setup(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const HALF = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear'); const par = gl.getExtension('KHR_parallel_shader_compile'), aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const all = [];
  const program = (name, vs, fs) => {
    const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DShadow;\n' + s); gl.compileShader(o); gl.attachShader(p, o); return o; });
    ['aPos', 'aNor', 'aMat', 'aUv', 'aA', 'aB', 'aC', 'aD'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    const U = new Map(), units = new Map(), me = { p, name, ready: () => !par || gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR),
      check() { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(name + ': ' + sh.map(o => gl.getShaderInfoLog(o)).join('\n') + gl.getProgramInfoLog(p));
        const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); let unit = 0; gl.useProgram(p);
        for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i), key = u.name.replace('[0]', ''), loc = gl.getUniformLocation(p, u.name); U.set(key, [loc, u.type, u.size]); if (u.type === gl.SAMPLER_2D || u.type === gl.SAMPLER_2D_SHADOW) { units.set(key, unit); gl.uniform1i(loc, unit++); } } },
      use(...sets) { gl.useProgram(p); for (const s of sets) me.set(s); return me; },
      set(o) { for (const k in o) { const u = U.get(k), v = o[k]; if (!u) continue; const [l, t, n] = u;
        if (units.has(k)) { gl.activeTexture(gl.TEXTURE0 + units.get(k)); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); }
        else if (t === gl.FLOAT) n > 1 ? gl.uniform1fv(l, v) : gl.uniform1f(l, v); else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, v); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, v); else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, v);
        else if (t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(l, false, v); else gl.uniform1i(l, v); } return me; } };
    all.push(me); return me;
  };
  const F = { r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], rg8: [gl.RG8, gl.RG, gl.UNSIGNED_BYTE], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], rg16f: HALF ? [gl.RG16F, gl.RG, gl.HALF_FLOAT] : [gl.RG8, gl.RG, gl.UNSIGNED_BYTE], hdr: HALF ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], depth: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT] };
  const texture = (w, h, fmt, { data = null, filter = gl.LINEAR, mips = false, wrap = gl.CLAMP_TO_EDGE, wrapT = wrap, shadow = false } = {}) => {
    const tex = gl.createTexture(), [i, f, t] = F[fmt]; gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (data && data.getContext || data instanceof ImageData) gl.texImage2D(gl.TEXTURE_2D, 0, i, f, t, data); else gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
    if (mips) { if (aniso) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); if (data) gl.generateMipmap(gl.TEXTURE_2D); }
    if (shadow) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    return { tex, w, h, put(d) { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, f, t, d); }, mip() { gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D); }, free() { gl.deleteTexture(tex); } };
  };
  // A render target. samples > 0 draws into renderbuffers that resolve() copies to the texture.
  const target = (w, h, fmt, { depth = false, samples = 0, ...o } = {}) => {
    const t = texture(w, h, fmt, o), fb = gl.createFramebuffer(), rb = []; let ms = null;
    const buf = (at, f, n) => { const b = gl.createRenderbuffer(); rb.push(b); gl.bindRenderbuffer(gl.RENDERBUFFER, b); n ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h) : gl.renderbufferStorage(gl.RENDERBUFFER, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); };
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    if (fmt === 'depth') { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); } else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    if (samples) { const n = Math.min(samples, gl.getInternalformatParameter(gl.RENDERBUFFER, F[fmt][0], gl.SAMPLES)[0] || 0); ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, ms); buf(gl.COLOR_ATTACHMENT0, F[fmt][0], n); if (depth) buf(gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24, n); } else if (depth) buf(gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24, 0);
    return Object.assign(t, { fb, bind(clear) { gl.bindFramebuffer(gl.FRAMEBUFFER, ms || fb); gl.viewport(0, 0, w, h); if (clear) { gl.clearColor(...clear); gl.clear(gl.COLOR_BUFFER_BIT | (depth || fmt === 'depth' ? gl.DEPTH_BUFFER_BIT : 0)); } },
      resolve() { if (!ms) return; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, depth ? [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT] : [gl.COLOR_ATTACHMENT0]); },
      drop() { t.free(); rb.forEach(b => gl.deleteRenderbuffer(b)); gl.deleteFramebuffer(fb); if (ms) gl.deleteFramebuffer(ms); } });
  };
  const buffer = (data, usage = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); return b; };
  // attrs: [buffer, location, size, type, normalised, stride, offset, divisor]
  const mesh = (attrs, index, count) => { const v = gl.createVertexArray(); gl.bindVertexArray(v);
    for (const [b, l, n, t = gl.FLOAT, norm = false, st = 0, off = 0, div = 0] of attrs) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, norm, st, off); if (div) gl.vertexAttribDivisor(l, div); }
    let type = 0, ib = null; if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib = gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); type = index.BYTES_PER_ELEMENT === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; count = index.length; }
    gl.bindVertexArray(null);
    return { v, count, draw(n = 0) { gl.bindVertexArray(v); if (type) n ? gl.drawElementsInstanced(gl.TRIANGLES, count, type, 0, n) : gl.drawElements(gl.TRIANGLES, count, type, 0); else n ? gl.drawArraysInstanced(gl.TRIANGLES, 0, count, n) : gl.drawArrays(gl.TRIANGLES, 0, count); }, part(first, n) { gl.bindVertexArray(v); gl.drawArrays(gl.TRIANGLES, first, n); }, free() { gl.deleteVertexArray(v); for (const b of new Set(attrs.map(a => a[0]))) gl.deleteBuffer(b); if (ib) gl.deleteBuffer(ib); } }; };
  const empty = gl.createVertexArray(), full = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  return { gl, HALF, all, program, texture, target, buffer, mesh, full };
}
export const FULL_VS = `out vec2 vUv; void main(){ vec2 p = vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); vUv = p*.5+.5; gl_Position = vec4(p,0,1); }`;
