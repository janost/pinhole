'use strict';
// Thin WebGL2 helpers. Everything is drawn into half-float targets so the exposure can do the acting.
const GLX = canvas => {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  const tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const quad = gl.createVertexArray(); gl.bindVertexArray(quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  const start = (vs, fs, attribs = ['a']) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); (p.sh ||= []).push(h); }
    attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p); return p;
  };
  const finish = p => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(p.sh.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = { l: gl.getUniformLocation(p, a.name), t: a.type }; }
    return { p, u };
  };
  const tex = (w, h, ifmt, fmt, type, data, o = {}) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wr = o.wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
    if (o.mip) gl.generateMipmap(gl.TEXTURE_2D);
    return Object.assign(t, { w, h });
  };
  const target = (w, h, half = true, o = {}) => {
    const t = half ? tex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, null, o) : tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, o);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { f, t, w, h };
  };
  const drop = r => { if (r) { gl.deleteFramebuffer(r.f); gl.deleteTexture(r.t); } };
  // set uniforms by name; textures get units in order
  const use = (P, U) => {
    gl.useProgram(P.p); let unit = 0;
    for (const k in U) {
      const u = P.u[k]; if (!u) continue; const v = U[k];
      switch (u.t) {
        case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(u.l, unit++); break;
        case gl.FLOAT: gl.uniform1f(u.l, v); break; case gl.INT: gl.uniform1i(u.l, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.l, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.l, false, v); break;
      }
    }
  };
  const to = (r, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, r ? r.f : null); gl.viewport(0, 0, r ? r.w : w, r ? r.h : h); };
  const draw = () => { gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  return { gl, start, finish, tex, target, drop, use, to, draw };
};

// Four channels of tileable gradient noise at 32, 64, 32 and 8 cells, stretched to use the whole range.
const NOISE = (n = 512) => {
  const out = new Uint8Array(n * n * 4); let s = 90210; const rnd = () => (s = Math.imul(s ^ s >>> 15, 1 | s), s ^= s + Math.imul(s ^ s >>> 7, 61 | s), ((s ^ s >>> 14) >>> 0) / 4294967296);
  const layer = (cells, ch, oct) => {
    const acc = new Float32Array(n * n); let amp = 1;
    for (let o = 0; o < oct; o++, cells *= 2, amp *= .5) {
      const g = new Float32Array(cells * cells * 2); for (let i = 0; i < cells * cells; i++) { const a = rnd() * 6.2832; g[2 * i] = Math.cos(a); g[2 * i + 1] = Math.sin(a); }
      const k = cells / n, S = new Float32Array(n), F = new Float32Array(n), I = new Int32Array(n);
      for (let x = 0; x < n; x++) { const u = (x + .5) * k; I[x] = u | 0; const f = F[x] = u - I[x]; S[x] = f * f * f * (f * (f * 6 - 15) + 10); }
      for (let y = 0; y < n; y++) { const y0 = I[y] * cells, y1 = (I[y] + 1) % cells * cells, fy = F[y], sy = S[y];
        for (let x = 0; x < n; x++) { const x0 = I[x], x1 = (x0 + 1) % cells, fx = F[x], a = 2 * (y0 + x0), b = 2 * (y0 + x1), c = 2 * (y1 + x0), d = 2 * (y1 + x1);
          const p = g[a] * fx + g[a + 1] * fy, q = g[b] * (fx - 1) + g[b + 1] * fy, r = g[c] * fx + g[c + 1] * (fy - 1), t = g[d] * (fx - 1) + g[d + 1] * (fy - 1);
          const u = p + (q - p) * S[x]; acc[y * n + x] += amp * (u + (r + (t - r) * S[x] - u) * sy); } }
    }
    const so = Float32Array.from(acc).sort(), lo = so[n * n * .005 | 0], hi = so[n * n * .995 | 0];
    for (let i = 0; i < n * n; i++) out[4 * i + ch] = Math.max(0, Math.min(255, (acc[i] - lo) / (hi - lo) * 255));
  };
  layer(32, 0, 2); layer(64, 1, 1); layer(32, 2, 3); layer(8, 3, 5); return out;
};
