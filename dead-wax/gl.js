// Thin WebGL2 helpers.
export function makeGL(gl) {
  const names = {};
  const compile = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s;
  };
  // Compile everything first and check afterwards, so drivers can work in parallel.
  function programs(defs) {
    const out = {};
    for (const [name, [vs, fs]] of Object.entries(defs)) {
      const p = gl.createProgram(), a = compile(gl.VERTEX_SHADER, vs), b = compile(gl.FRAGMENT_SHADER, fs);
      gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); out[name] = { p, a, b, name };
    }
    for (const q of Object.values(out)) {
      if (!gl.getProgramParameter(q.p, gl.LINK_STATUS))
        throw new Error(q.name + '\n' + gl.getShaderInfoLog(q.a) + gl.getShaderInfoLog(q.b) + gl.getProgramInfoLog(q.p));
      q.u = new Map();
      const n = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const u = gl.getActiveUniform(q.p, i), nm = u.name.replace('[0]', '');
        q.u.set(nm, { loc: gl.getUniformLocation(q.p, u.name), type: u.type, size: u.size });
      }
    }
    return out;
  }
  // Fixed texture units per sampler name, so binding is done once per frame.
  const units = { uShadow: 0, uLampSh: 1, uRefl: 2, uDepth: 3, uTex: 4, uAdd: 5, uBloom: 6, uFog: 7, uLabel: 8 };
  let cur = null;
  function set(q, vals) {
    for (const k in vals) {
      const u = q.u.get(k); if (!u) continue; const v = vals[k];
      switch (u.type) {
        case gl.FLOAT: gl.uniform1f(u.loc, v); break;
        case gl.INT: gl.uniform1i(u.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
      }
    }
  }
  function use(q, ...vals) {
    if (cur !== q) {
      gl.useProgram(q.p); cur = q;
      if (!q.ready) { for (const [k, u] of q.u) if (k in units) gl.uniform1i(u.loc, units[k]); q.ready = true; }
    }
    for (const v of vals) set(q, v);
  }
  function tex(unit, t) { gl.activeTexture(gl.TEXTURE0 + units[unit]); gl.bindTexture(gl.TEXTURE_2D, t); }
  function texture(w, h, ifmt, fmt, type, filter, compare) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, ifmt, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (compare) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
    return t;
  }
  function target(w, h, { color = gl.R11F_G11F_B10F, depth = null, samples = 0, depthTex = false, compare = false } = {}) {
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    const f = gl.createFramebuffer(), o = { f, w, h }; gl.bindFramebuffer(gl.FRAMEBUFFER, f); o.rb = [];
    const rb = (fmt, att) => {
      const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, att, gl.RENDERBUFFER, r); o.rb.push(r);
    };
    if (color) {
      if (samples) rb(color, gl.COLOR_ATTACHMENT0);
      else { o.t = texture(w, h, color, 0, 0, gl.LINEAR); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0); }
    } else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
    if (depthTex) { o.d = texture(w, h, gl.DEPTH_COMPONENT24, 0, 0, compare ? gl.LINEAR : gl.NEAREST, compare); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, o.d, 0); }
    else if (depth) rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer ' + st);
    return o;
  }
  function free(o) { if (!o) return; gl.deleteFramebuffer(o.f); if (o.t) gl.deleteTexture(o.t); if (o.d) gl.deleteTexture(o.d); for (const r of o.rb) gl.deleteRenderbuffer(r); }
  function bind(o) { gl.bindFramebuffer(gl.FRAMEBUFFER, o ? o.f : null); gl.viewport(0, 0, o ? o.w : gl.drawingBufferWidth, o ? o.h : gl.drawingBufferHeight); }
  // m: {v: 8 floats per vertex, i}. inst: buffer of 8 floats per instance.
  function mesh(m, inst) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = m.vb || (m.vb = gl.createBuffer()); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    if (!m.up) gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 32, o); });
    const ib = m.ib || (m.ib = gl.createBuffer()); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    if (!m.up) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW); m.up = true;
    if (inst) instAttr(inst, 0);
    gl.bindVertexArray(null);
    return { vao, n: m.i.length, inst };
  }
  function instAttr(inst, first) {
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    [[3, 0], [4, 16]].forEach(([l, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, first * 32 + o); gl.vertexAttribDivisor(l, 1); });
  }
  function draw(m, count, first = 0) {
    gl.bindVertexArray(m.vao);
    if (m.inst) { if (!count) return; if (m.first !== first) { instAttr(m.inst, first); m.first = first; } }
    if (count === undefined) gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
    else if (count) gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, count);
  }
  return { programs, use, tex, texture, target, free, bind, mesh, draw, instAttr, reset: () => { cur = null; } };
}

// Column-major 4x4 matrices.
export const M = {
  mul(a, b) { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2), o = new Float64Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
  look(e, c, up = [0, 1, 0]) {
    let z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]]; let l = Math.hypot(...z); z = z.map(q => q / l);
    let x = [up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]; l = Math.hypot(...x); x = x.map(q => q / l);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], d = v => -(v[0] * e[0] + v[1] * e[1] + v[2] * e[2]);
    return Float64Array.of(x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1);
  },
  cols(x, y, z, t) { return Float64Array.of(...x, 0, ...y, 0, ...z, 0, ...t, 1); },
  trans(x, y, z) { return Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1); },
  inv(m) {
    const a = Array.from({ length: 4 }, (_, r) => [...Array.from({ length: 4 }, (_, c) => m[c * 4 + r]), ...[0, 1, 2, 3].map(k => +(k === r))]);
    for (let c = 0; c < 4; c++) {
      let p = c; for (let r = c + 1; r < 4; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r; [a[c], a[p]] = [a[p], a[c]];
      const d = a[c][c]; for (let k = 0; k < 8; k++) a[c][k] /= d;
      for (let r = 0; r < 4; r++) if (r !== c) { const f = a[r][c]; for (let k = 0; k < 8; k++) a[r][k] -= f * a[c][k]; }
    }
    const o = new Float64Array(16); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][c + 4]; return o;
  },
  pt(m, p) { const o = [0, 1, 2, 3].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]); return o; },
};
