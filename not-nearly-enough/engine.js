// WebGL2 plumbing: programs, targets, instancing, passes. No scene knowledge beyond batch names.
window.NNE = window.NNE || {};
NNE.M = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  view(e, t, up = [0, 1, 0]) {
    let z = NNE.M.nrm([e[0] - t[0], e[1] - t[1], e[2] - t[2]]), x = NNE.M.nrm(NNE.M.cross(up, z)), y = NNE.M.cross(z, x); const d = (a) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]);
  },
  // infinite far plane, with lens shift instead of tilting the camera
  persp(fov, asp, n, sx, sy) { const f = 1 / Math.tan(fov / 2); return new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, sx, sy, -1, -1, 0, 0, -2 * n, 0]); },
  ortho(r, n, f) { return new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); },
  inv(m) {
    const o = new Float32Array(16), a = Array.from({ length: 4 }, (_, r) => [m[r], m[4 + r], m[8 + r], m[12 + r], +(r === 0), +(r === 1), +(r === 2), +(r === 3)]);
    for (let i = 0; i < 4; i++) { let p = i; for (let j = i; j < 4; j++) if (Math.abs(a[j][i]) > Math.abs(a[p][i])) p = j; [a[i], a[p]] = [a[p], a[i]]; const d = a[i][i]; for (let k = 0; k < 8; k++) a[i][k] /= d; for (let j = 0; j < 4; j++) if (j !== i) { const f = a[j][i]; for (let k = 0; k < 8; k++) a[j][k] -= f * a[i][k]; } }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][4 + c]; return o;
  },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  nrm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

NNE.Engine = class {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('float targets');
    gl.getExtension('OES_texture_float_linear'); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.canvas = canvas; this.progs = {}; this.scale = 1; this.near = .1;
    const G = NNE.glsl;
    for (const [n, v, f] of [['env', G.fsq, G.envFS], ['pref', G.fsq, G.prefFS], ['mesh', G.meshVS, G.meshFS], ['depth', G.depthVS, G.depthFS], ['floor', G.floorVS, G.floorFS], ['sky', G.fsq, G.skyFS], ['ink', G.inkVS, G.inkFS],
      ['ao', G.fsq, G.aoFS], ['aoBlur', G.fsq, G.aoBlurFS], ['pre', G.fsq, G.preFS], ['dof', G.fsq, G.dofFS], ['down', G.fsq, G.downFS], ['up', G.fsq, G.upFS], ['final', G.fsq, G.finalFS],
      ['adv', G.fsq, G.advFS], ['splat', G.fsq, G.splatFS], ['div', G.fsq, G.divFS], ['curl', G.fsq, G.curlFS], ['prs', G.fsq, G.prsFS], ['grad', G.fsq, G.gradFS]]) this.compile(n, v, f);
    this.link();
    this.empty = gl.createVertexArray();
    // tileable noise
    const nd = new Uint8Array(256 * 256 * 4); let s = 90210; for (let i = 0; i < nd.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; nd[i] = s >>> 24; }
    this.noise = this.tex(256, 256, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, gl.REPEAT, nd);
    // meshes and their instance buffers
    this.batches = {};
    for (const k in NNE.parts) this.batches[k] = this.batch(NNE.parts[k]);
    // floor
    this.floorVao = gl.createVertexArray(); gl.bindVertexArray(this.floorVao); const fb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fb); const q = 30000;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-q, -q, -q, q, q, -q, q, q]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // ink on paper
    this.inkN = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)); this.inkSize = 17;
    this.ink = this.tex(this.inkN, this.inkN, gl.R8, gl.RED, gl.UNSIGNED_BYTE, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE, null, true);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    this.inkF = this.fbo(this.ink); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindTexture(gl.TEXTURE_2D, this.ink); gl.generateMipmap(gl.TEXTURE_2D);
    this.inkVao = gl.createVertexArray(); gl.bindVertexArray(this.inkVao); this.inkBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.inkBuf); this.inkCap = 4096; gl.bufferData(gl.ARRAY_BUFFER, this.inkCap * 24, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribDivisor(0, 1); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16); gl.vertexAttribDivisor(1, 1);
    this.inkQ = []; this.inkDirty = 0;
    // shadow
    this.shN = 2048; this.shT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.shN, this.shN);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.cmp = gl.createSampler(); gl.samplerParameteri(this.cmp, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.samplerParameteri(this.cmp, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(this.cmp, p, gl.LINEAR); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.samplerParameteri(this.cmp, p, gl.CLAMP_TO_EDGE);
    this.shF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    // environments
    this.envN = 256; this.envA = this.cube(this.envN, 7); this.envB = this.cube(this.envN, 7); this.envSrc = this.cube(this.envN, 9);
    this.cubeF = gl.createFramebuffer(); this.sun = [.24, .03, -1];
    // fluid
    this.fl = null; this.tiny = new Set(['pinL', 'pin', 'pinS', 'cup', 'spring', 'nib', 'gladius', 'flask']);
    this.res = 0;
  }

  compile(name, vs, fs) {
    const gl = this.gl, mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const p = gl.createProgram(), a = mk(gl.VERTEX_SHADER, vs), b = mk(gl.FRAGMENT_SHADER, fs); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); this.progs[name] = { p, a, b, u: {} };
  }
  link() {
    const gl = this.gl;
    for (const n in this.progs) {
      const q = this.progs[n]; if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw new Error(n + ': ' + (gl.getShaderInfoLog(q.a) || '') + (gl.getShaderInfoLog(q.b) || '') + gl.getProgramInfoLog(q.p));
      gl.useProgram(q.p); let unit = 0; const c = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < c; i++) {
        const a = gl.getActiveUniform(q.p, i), l = gl.getUniformLocation(q.p, a.name);
        const T = { [gl.FLOAT]: v => gl.uniform1f(l, v), [gl.INT]: v => gl.uniform1i(l, v), [gl.FLOAT_VEC2]: v => gl.uniform2f(l, v[0], v[1]), [gl.FLOAT_VEC3]: v => gl.uniform3f(l, v[0], v[1], v[2]), [gl.FLOAT_VEC4]: v => gl.uniform4f(l, v[0], v[1], v[2], v[3]), [gl.FLOAT_MAT4]: v => gl.uniformMatrix4fv(l, false, v) };
        if (T[a.type]) q.u[a.name] = T[a.type];
        else { const k = unit++, tgt = a.type === gl.SAMPLER_CUBE ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D, smp = a.type === gl.SAMPLER_2D_SHADOW; gl.uniform1i(l, k); q.u[a.name] = t => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(tgt, t); gl.bindSampler(k, smp ? this.cmp : null); }; }
      }
    }
  }
  use(name, u) { const q = this.progs[name]; this.gl.useProgram(q.p); for (const k in u) if (q.u[k]) q.u[k](u[k]); return q.u; }
  tex(w, h, ifmt, fmt, type, filt, wrap, data = null, mips = false) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, ifmt, w, h); if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, fmt, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt === gl.NEAREST ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return t;
  }
  fbo(t, depth = null) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); return f; }
  target(w, h, ifmt, filt) { const gl = this.gl; w = Math.max(1, w | 0); h = Math.max(1, h | 0); const t = this.tex(w, h, ifmt, 0, 0, filt || gl.LINEAR, gl.CLAMP_TO_EDGE); return { t, f: this.fbo(t), w, h }; }
  free(o) { if (!o) return; const gl = this.gl; if (o.t) gl.deleteTexture(o.t); if (o.d) gl.deleteTexture(o.d); if (o.f) gl.deleteFramebuffer(o.f); for (const r of o.rb || []) gl.deleteRenderbuffer(r); }
  cube(n, lv) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, lv, gl.RGBA16F, n, n); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; }

  batch(mesh) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, mesh.v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.i, gl.STATIC_DRAW);
    const buf = gl.createBuffer(), b = { vao, buf, count: mesh.i.length, d: new Float32Array(64 * 16), n: 0, cap: 0 }; gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (let k = 0; k < 4; k++) { gl.enableVertexAttribArray(2 + k); gl.vertexAttribPointer(2 + k, 4, gl.FLOAT, false, 64, k * 16); gl.vertexAttribDivisor(2 + k, 1); }
    return b;
  }
  resetBatches() { for (const k in this.batches) this.batches[k].n = 0; }
  // axes as columns, position, material, seed, hue, stretch
  put(name, ax, ay, az, bx, by, bz, cx, cy, cz, px, py, pz, mat, seed, hue, len) {
    const b = this.batches[name]; let o = b.n * 16; if (o + 16 > b.d.length) { const d = new Float32Array(b.d.length * 2); d.set(b.d); b.d = d; } const d = b.d;
    d[o] = ax; d[o + 1] = bx; d[o + 2] = cx; d[o + 3] = px; d[o + 4] = ay; d[o + 5] = by; d[o + 6] = cy; d[o + 7] = py; d[o + 8] = az; d[o + 9] = bz; d[o + 10] = cz; d[o + 11] = pz; d[o + 12] = mat; d[o + 13] = seed; d[o + 14] = hue; d[o + 15] = len; b.n++;
  }
  upload() {
    const gl = this.gl;
    for (const k in this.batches) { const b = this.batches[k]; if (!b.n) continue; gl.bindBuffer(gl.ARRAY_BUFFER, b.buf); if (b.cap < b.d.length) { b.cap = b.d.length; gl.bufferData(gl.ARRAY_BUFFER, b.cap * 4, gl.DYNAMIC_DRAW); } gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.d, 0, b.n * 16); }
  }
  drawAll(skip) { const gl = this.gl; for (const k in this.batches) { const b = this.batches[k]; if (!b.n || (skip && skip.has(k))) continue; gl.bindVertexArray(b.vao); gl.drawElementsInstanced(gl.TRIANGLES, b.count, gl.UNSIGNED_SHORT, 0, b.n); } }

  resize(w, h) {
    w = Math.max(2, Math.round(w * this.scale)); h = Math.max(2, Math.round(h * this.scale)); if (this.W === w && this.H === h) return; const gl = this.gl; this.W = w; this.H = h; this.canvas.width = w; this.canvas.height = h;
    for (const k of ['ms', 'main', 'ao', 'ao2', 'half', 'half2']) this.free(this[k]); for (const b of this.bl || []) this.free(b);
    const C = gl.R11F_G11F_B10F, D = gl.DEPTH_COMPONENT24;
    this.main = { w, h, t: this.tex(w, h, C, gl.RGB, gl.HALF_FLOAT, gl.LINEAR, gl.CLAMP_TO_EDGE), d: this.tex(w, h, D, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST, gl.CLAMP_TO_EDGE) }; this.main.f = this.fbo(this.main.t, this.main.d);
    const smp = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, C, gl.SAMPLES)[0] || 1);
    const rb = [gl.createRenderbuffer(), gl.createRenderbuffer()]; gl.bindRenderbuffer(gl.RENDERBUFFER, rb[0]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, C, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, rb[1]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, D, w, h);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb[0]); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb[1]); this.ms = { f, rb };
    this.ao = this.target(w / 2, h / 2, gl.R8); this.ao2 = this.target(w / 2, h / 2, gl.R8); this.half = this.target(w / 2, h / 2, gl.RGBA16F); this.half2 = this.target(w / 2, h / 2, gl.RGBA16F);
    this.bl = []; let a = w / 4, b = h / 4; for (let i = 0; i < 5; i++) { this.bl.push(this.target(a, b, C)); a /= 2; b /= 2; }
  }

  // ---- environment: render the source cube, then a rough-mip chain. Work is queued so the dawn can be cooked over many frames.
  cookEnv(dst, dawn, time, flood = 1) {
    const gl = this.gl, q = [], N = this.envN, sd = NNE.M.nrm(this.sun);
    const face = (t, f, l) => { gl.bindFramebuffer(gl.FRAMEBUFFER, this.cubeF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, t, l); gl.viewport(0, 0, N >> l, N >> l); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.bindVertexArray(this.empty); };
    for (let f = 0; f < 6; f++) q.push(() => { face(this.envSrc, f, 0); this.use('env', { uFace: f, uDawn: dawn ? 1 : 0, uSunDir: sd, uTime: time, uFlood: flood, uNoise: this.noise }); gl.drawArrays(gl.TRIANGLES, 0, 3); });
    q.push(() => { gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.envSrc); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); });
    for (let l = 0; l < 7; l++) for (let f = 0; f < 6; f++) q.push(() => { face(dst, f, l); this.use('pref', { uFace: f, uRough: Math.max(l / 5.5, .03), uSrc: this.envSrc, uSize: N }); gl.drawArrays(gl.TRIANGLES, 0, 3); });
    return q;
  }

  stroke(x0, y0, x1, y1, w, a) { this.inkQ.push(x0, y0, x1, y1, w, a); }
  flushInk() {
    const n = Math.min(this.inkQ.length / 6, this.inkCap), gl = this.gl; if (n) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.inkF); gl.viewport(0, 0, this.inkN, this.inkN); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.inkBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(this.inkQ.slice(0, n * 6))); this.use('ink', { uScale: 1 / this.inkSize, uPx: this.inkSize / this.inkN * .8 }); gl.bindVertexArray(this.inkVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); this.inkQ.length = 0; this.inkDirty++;
    }
  }
  clearInk() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.inkF); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this.inkDirty = 9; this.inkQ.length = 0; }

  // ---- fluid ----
  splashInit() {
    if (!this.fl) { const gl = this.gl, F = gl.RGBA16F, t = (w, h) => this.target(w, h, F); this.fl = { v: t(192, 108), v2: t(192, 108), p: t(192, 108), p2: t(192, 108), dv: t(192, 108), d: t(640, 360), d2: t(640, 360) }; }
    for (const k in this.fl) { this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.fl[k].f); this.gl.clearColor(0, 0, 0, 0); this.gl.clear(this.gl.COLOR_BUFFER_BIT); }
  }
  pass(dst, prog, u) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : this.W, dst ? dst.h : this.H); this.use(prog, u); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  splat(pt, vel, dye, rv, rd) { const f = this.fl, uAsp = this.W / this.H; this.pass(f.v2, 'splat', { uSrc: f.v.t, uPt: pt, uVal: [vel[0], vel[1], 0, 0], uRadS: rv, uAsp }); [f.v, f.v2] = [f.v2, f.v]; this.pass(f.d2, 'splat', { uSrc: f.d.t, uPt: pt, uVal: [dye, 0, 0, 0], uRadS: rd, uAsp }); [f.d, f.d2] = [f.d2, f.d]; }
  splashStep(dt, diss) {
    const f = this.fl, gl = this.gl, px = [1 / f.v.w, 1 / f.v.h], uAsp = this.W / this.H; gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    this.pass(f.v2, 'curl', { uV: f.v.t, uPx: px, uDt: dt }); [f.v, f.v2] = [f.v2, f.v];
    this.pass(f.dv, 'div', { uV: f.v.t, uPx: px });
    for (let i = 0; i < 14; i++) { this.pass(f.p2, 'prs', { uPr: f.p.t, uDiv: f.dv.t, uPx: px }); [f.p, f.p2] = [f.p2, f.p]; }
    this.pass(f.v2, 'grad', { uPr: f.p.t, uV: f.v.t, uPx: px }); [f.v, f.v2] = [f.v2, f.v];
    this.pass(f.v2, 'adv', { uV: f.v.t, uSrc: f.v.t, uDt: dt, uDiss: Math.exp(-dt * .9), uAsp }); [f.v, f.v2] = [f.v2, f.v];
    this.pass(f.d2, 'adv', { uV: f.v.t, uSrc: f.d.t, uDt: dt, uDiss: diss, uAsp }); [f.d, f.d2] = [f.d2, f.d];
  }

  // a 40x22 thumbnail of the picture's brightness, read back without stalling, so lettering can choose ink or white heightening
  probe() {
    const gl = this.gl; if (!this.pr) { this.pr = { a: this.target(160, 88, gl.RGBA8), b: this.target(40, 22, gl.RGBA8), buf: gl.createBuffer(), px: new Uint8Array(40 * 22 * 4), lum: new Float32Array(40 * 22).fill(-1), sync: null }; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pr.buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, 40 * 22 * 4, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); }
    const p = this.pr;
    if (p.sync) { const st = gl.clientWaitSync(p.sync, 0, 0); if (st === gl.TIMEOUT_EXPIRED) return; gl.deleteSync(p.sync); p.sync = null; if (st !== gl.WAIT_FAILED) { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, p.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, p.px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); for (let i = 0; i < p.lum.length; i++) { const v = (p.px[i * 4] * .3 + p.px[i * 4 + 1] * .59 + p.px[i * 4 + 2] * .11) / 255; p.lum[i] = p.lum[i] < 0 ? v : p.lum[i] + (v - p.lum[i]) * .22; } } }
    this.pass(p.a, 'down', { uSrc: this.half.t, uPx: [.25 / 160, .25 / 88], uThr: 0 }); this.pass(p.b, 'down', { uSrc: p.a.t, uPx: [.25 / 40, .25 / 22], uThr: 0 });
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, p.buf); gl.readPixels(0, 0, 40, 22, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); p.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  }
  lumAt(x, y) { const p = this.pr; if (!p) return 1; const i = Math.min(39, Math.max(0, x * 40 | 0)), j = Math.min(21, Math.max(0, (1 - y) * 22 | 0)), v = p.lum[j * 40 + i]; return v < 0 ? 1 : v; }

  // ---- one frame. s = everything the director decided ----
  render(s) {
    const gl = this.gl, M = NNE.M, { W, H } = this;
    const P = M.persp(s.fov, W / H, this.near, s.shiftX, s.shift), V = M.view(s.eye, s.tgt), VP = M.mul(P, V);
    const th = Math.tan(s.fov / 2), rt = [V[0], V[4], V[8]].map(v => v * th * W / H), up = [V[1], V[5], V[9]].map(v => v * th), fw = [-V[2], -V[6], -V[10]];
    const key = M.nrm(s.key), sc = s.shC, se = [sc[0] + key[0] * 20, sc[1] + key[1] * 20, sc[2] + key[2] * 20], SVP = M.mul(M.ortho(s.shR, 4, 36), M.view(se, sc, [0, 0, 1])), sun = M.nrm(this.sun);
    this.upload();
    if (this.inkDirty > 1 || (this.inkDirty && !s.drawing)) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.ink); gl.generateMipmap(gl.TEXTURE_2D); this.inkDirty = 0; }
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.frontFace(gl.CCW); gl.clearColor(0, 0, 0, 0);
    // shadow
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shF); gl.viewport(0, 0, this.shN, this.shN); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); this.use('depth', { uVP: SVP }); this.drawAll(this.tiny); gl.disable(gl.POLYGON_OFFSET_FILL);
    const ib = [0, 0, 1 / this.inkSize, this.inkN / this.inkSize];
    const mu = { uVP: VP, uCam: s.eye, uKey: key, uKeyCol: s.keyCol, uEnvA: this.envA, uEnvB: this.envB, uEnvMix: s.envMix, uTime: s.time, uBlush: s.blush, uInkBox: ib, uInk: this.ink, uShadow: this.shT, uShadowRaw: this.shT, uSVP: SVP, uSTexel: 1 / this.shN, uNoise: this.noise, uPenGlow: s.penGlow, uFloorCol: s.floorCol };
    // scene
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.f); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.use('mesh', mu); this.drawAll();
    const fu = { uRt: rt, uUp: up, uFw: fw, uShift: [s.shiftX, s.shift], uVP: VP, uCam: s.eye, uTime: s.time, uSunDir: sun, uFlood: s.flood, uNoise: this.noise, uShadow: this.shT, uShadowRaw: this.shT, uSVP: SVP, uInkBox: ib, uInk: this.ink, uRes: [W, H], uFloorCol: s.floorCol, uBgCol: s.bgCol, uCaus: s.caustic, uSwell: s.swell };
    this.use('floor', fu); gl.bindVertexArray(this.floorVao); gl.disable(gl.CULL_FACE); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.use('sky', fu); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.main.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    // post
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    this.pass(this.ao, 'ao', { uDepth: this.main.d, uIP: M.inv(P), uP: P, uRes: [this.ao.w, this.ao.h], uRad: s.aoRad });
    this.pass(this.ao2, 'aoBlur', { uSrc: this.ao.t, uDepth: this.main.d, uRes: [this.ao.w, this.ao.h], uNear: this.near });
    const dof = [s.focus, s.aperture, .022], com = { uCol: this.main.t, uAO: this.ao2.t, uDepth: this.main.d, uNear: this.near, uDof: dof, uAOk: s.aoK };
    this.pass(this.half, 'pre', com); let dt = this.half.t;
    if (s.aperture > 0) { this.pass(this.half2, 'dof', { uSrc: this.half.t, uRes: [W, H], uMax: dof[2] }); dt = this.half2.t; }
    let src = dt, sw = this.half.w, sh = this.half.h; this.bl.forEach((b, i) => { this.pass(b, 'down', { uSrc: src, uPx: [.5 / sw, .5 / sh], uThr: i ? 0 : s.bloomThr }); src = b.t; sw = b.w; sh = b.h; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = this.bl.length - 1; i > 0; i--) this.pass(this.bl[i - 1], 'up', { uSrc: this.bl[i].t, uPx: [1 / this.bl[i].w, 1 / this.bl[i].h], uK: .85 }); gl.disable(gl.BLEND);
    this.pass(null, 'final', { ...com, uDofT: dt, uBloom: this.bl[0].t, uBloomK: s.bloomK, uDye: this.fl ? this.fl.d.t : this.noise, uSplash: s.splash, uExp: s.exp, uTime: s.time, uRes: [W, H], uVig: s.vig, uNoise: this.noise, uFade: s.fade });
    this.VP = VP; this.probe();
  }
};
