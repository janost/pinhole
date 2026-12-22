'use strict';
/* WebGL2 plumbing: programs, the simulation volumes, and the frame from first ray to final grain. */
class Picture {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('nogl');
    this.canvas = canvas; gl.getExtension('OES_texture_float_linear'); this.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.par = gl.getExtension('KHR_parallel_shader_compile');
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); this.frame = 0; this.gpuMs = 0; this.queries = []; this.w = 0; this.h = 0;
    this.p = {}; for (const k of ['bake', 'radii', 'sugar', 'light', 'scene', 'taa', 'dof', 'meter', 'down', 'up', 'final']) this.p[k] = this.begin(GLSL[k]);
  }
  begin(fs) { const gl = this.gl, mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s.trim()); gl.compileShader(o); return o; }; const v = mk(gl.VERTEX_SHADER, GLSL.quad), f = mk(gl.FRAGMENT_SHADER, fs), p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p); return { p, f, u: {} }; }
  async ready() { // let the driver compile in the background where it can
    const gl = this.gl; for (const [k, o] of Object.entries(this.p)) { if (this.par) while (!gl.getProgramParameter(o.p, this.par.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 30)); if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error(k + ': ' + (gl.getShaderInfoLog(o.f) || gl.getProgramInfoLog(o.p))); }
    this.build();
  }
  loc(o, n) { return n in o.u ? o.u[n] : (o.u[n] = this.gl.getUniformLocation(o.p, n)); }
  use(o, u) { const gl = this.gl; gl.useProgram(o.p); let unit = 0;
    for (const n in u) { const l = this.loc(o, n), v = u[n]; if (l === null) continue;
      if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(v.dim, v); gl.uniform1i(l, unit++); }
      else if (typeof v === 'number') gl.uniform1f(l, v); else if (typeof v === 'boolean') gl.uniform1i(l, v ? 1 : 0); else if (v.int !== undefined) gl.uniform1i(l, v.int);
      else if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3) gl.uniform3fv(l, v); else if (v.length === 9) gl.uniformMatrix3fv(l, false, v); else gl.uniform4fv(l, v); } }
  tex(dim, fmt, w, h, d, filter) { const gl = this.gl, t = gl.createTexture(); t.dim = dim; gl.bindTexture(dim, t); if (dim === gl.TEXTURE_3D) gl.texStorage3D(dim, 1, fmt, w, h, d); else gl.texStorage2D(dim, 1, fmt, w, h); gl.texParameteri(dim, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(dim, gl.TEXTURE_MAG_FILTER, filter); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(dim, k, gl.CLAMP_TO_EDGE); t.w = w; t.h = h; return t; }
  fbo(ts, layer) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const at = []; ts.forEach((t, i) => { const a = gl.COLOR_ATTACHMENT0 + i; at.push(a); if (layer !== undefined) gl.framebufferTextureLayer(gl.FRAMEBUFFER, a, t, 0, layer + i); else gl.framebufferTexture2D(gl.FRAMEBUFFER, a, gl.TEXTURE_2D, t, 0); }); gl.drawBuffers(at); return f; }
  draw(f, w, h) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  volume(n) { const gl = this.gl, t = this.tex(gl.TEXTURE_3D, n === 1 ? gl.R16F : gl.RGBA16F, GEO.VX, GEO.VX, GEO.VY, gl.LINEAR); t.f = []; for (let l = 0; l < GEO.VY; l += 8) t.f.push(this.fbo(Array(8).fill(t), l)); return t; }

  build() {
    const gl = this.gl, N = GEO.RB, L = N * GEO.VARIANTS;
    this.tRais = this.tex(gl.TEXTURE_3D, gl.RGBA16F, N, N, L, gl.LINEAR);
    for (let l = 0; l < L; l += 4) { const f = this.fbo(Array(4).fill(this.tRais), l); this.use(this.p.bake, { uLayer: l }); this.draw(f, N, N); gl.deleteFramebuffer(f); }
    const tr = this.tex(gl.TEXTURE_2D, gl.RGBA32F, 64, 96, 0, gl.NEAREST), fr = this.fbo([tr]); this.use(this.p.radii, {}); this.draw(fr, 64, 96); const px = new Float32Array(64 * 96 * 4); gl.readPixels(0, 0, 64, 96, gl.RGBA, gl.FLOAT, px); this.radii = new Float32Array(64 * 96); for (let i = 0; i < this.radii.length; i++) this.radii[i] = px[i * 4];
    this.sugar = [this.volume(1), this.volume(1)]; this.light = this.volume(4);
    this.tGrid = this.tex(gl.TEXTURE_3D, gl.RG16UI, GEO.GX, GEO.GX, GEO.GY, gl.NEAREST); this.tBub = this.tex(gl.TEXTURE_2D, gl.RGBA32F, 256, 48, 0, gl.NEAREST); this.tSurf = this.tex(gl.TEXTURE_2D, gl.RGBA16F, WN, WN, 0, gl.LINEAR); this.tLut = this.spectrum();
  }

  /* Cosine and sine transforms of the visible spectrum under Drude's law: short waves turn further. */
  spectrum() {
    const gl = this.gl, W = 2048, d = new Float32Array(W * 2 * 4), ls = [], g = (x, a, m, s1, s2) => a * Math.exp(-.5 * ((x - m) / (x < m ? s1 : s2)) ** 2), sum = [0, 0, 0];
    for (let l = 400; l <= 690; l += 5) { const X = g(l, 1.056, 599.8, 37.9, 31) + g(l, .362, 442, 16, 26.7) + g(l, -.065, 501.1, 20.4, 26.2), Y = g(l, .821, 568.8, 46.9, 40.5) + g(l, .286, 530.9, 16.3, 31.1), Z = g(l, 1.217, 437, 11.8, 36) + g(l, .681, 459, 26, 13.8); const c = [3.2406 * X - 1.5372 * Y - .4986 * Z, -.9689 * X + 1.8758 * Y + .0415 * Z, .0557 * X - .204 * Y + 1.057 * Z]; c.forEach((v, i) => sum[i] += v); ls.push([1 / (l * l - 150 * 150) * (545 * 545 - 150 * 150), c]); }
    for (let i = 0; i < W; i++) { const q = (i + .5) / W * GEO.QMAX * 2 * Math.PI; for (const [a, c] of ls) { const co = Math.cos(q * a), si = Math.sin(q * a); for (let k = 0; k < 3; k++) { d[i * 4 + k] += co * c[k] / sum[k]; d[(W + i) * 4 + k] += si * c[k] / sum[k]; } } }
    const t = this.tex(gl.TEXTURE_2D, gl.RGBA16F, W, 2, 0, gl.LINEAR); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, 2, gl.RGBA, gl.FLOAT, d); return t;
  }

  size(w, h) { // internal render size
    w = Math.max(64, w | 0); h = Math.max(64, h | 0); if (w === this.w && h === this.h) return; const gl = this.gl; for (const t of this.rt || []) { gl.deleteFramebuffer(t.f); gl.deleteTexture(t); }
    const mk = (a, b) => { const t = this.tex(gl.TEXTURE_2D, gl.RGBA16F, a, b, 0, gl.LINEAR); t.f = this.fbo([t]); return t; };
    this.w = w; this.h = h; this.cur = mk(w, h); this.hist = [mk(w, h), mk(w, h)]; this.sharp = mk(w, h); this.bloom = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); const t = mk(a, b), t2 = mk(a, b); t.up = t2; this.bloom.push(t); }
    this.rt = [this.cur, ...this.hist, this.sharp, ...this.bloom.flatMap(t => [t, t.up])]; this.fresh = true;
  }

  render(S, c, dt) { // S: simulation, c: camera and look
    const gl = this.gl, P = this.p, n = S.raisins.length, f = this.frame++; if (gl.isContextLost()) return;
    let q = null; if (this.tq && this.queries.length < 4) { q = gl.createQuery(); gl.beginQuery(this.tq.TIME_ELAPSED_EXT, q); }
    const M = GEO.MAXR, A = () => new Float32Array(M * 4), rp = A(), rq = A(), rw = A(), rv = A(), ro = A();
    S.raisins.forEach((r, i) => { rp.set([...r.p, r.s], i * 4); rq.set(r.q, i * 4); rw.set([r.wr, r.kind, r.sing * c.lamp, r.hue], i * 4); rv.set([...r.v, r.p[1] > GEO.H ? 0 : (.10 + .9 * r.wr) * (.10 + Math.min(.6, Math.hypot(...r.v)) * .9)], i * 4); ro.set([...r.o, 0], i * 4); });
    const NR = { int: n };
    gl.bindTexture(gl.TEXTURE_2D, this.tSurf); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WN, WN, gl.RGBA, gl.FLOAT, S.packSurface());
    S.packBubbles(); const rows = Math.max(1, Math.ceil(S.used / 256)); gl.bindTexture(gl.TEXTURE_2D, this.tBub); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, rows, gl.RGBA, gl.FLOAT, S.list, 0);
    gl.bindTexture(gl.TEXTURE_3D, this.tGrid); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, GEO.GX, GEO.GX, GEO.GY, gl.RG_INTEGER, gl.UNSIGNED_SHORT, S.grid);
    // sugar, then light, one after the other on alternate frames
    this.acc = (this.acc || 0) + dt;
    if (f % 2 === 0 || f < 4) { const [a, b] = this.sugar; this.use(P.sugar, { uC: a, uDt: Math.min(.1, this.acc), uTime: S.t, uStir: S.stir, uSugar: S.sugar, uNR: NR, uRp: rp, uRv: rv, uRo: ro }); const l = this.loc(P.sugar, 'uLayer'); b.f.forEach((o, i) => { gl.uniform1f(l, i * 8); this.draw(o, GEO.VX, GEO.VX); }); this.sugar.reverse(); this.acc = 0; }
    if (f % 2 === 1 || f < 4) { this.use(P.light, { uC: this.sugar[0], uSurf: this.tSurf, uNR: NR, uRp: rp, uSa: S.sa, uSb: S.sb }); const l = this.loc(P.light, 'uLayer'); this.light.f.forEach((o, i) => { gl.uniform1f(l, i * 8); this.draw(o, GEO.VX, GEO.VX); }); }
    const w = this.w, h = this.h, hal = (i, b) => { let r = 0, k = 1; while (i) { k /= b; r += k * (i % b); i = i / b | 0; } return r; }, jit = [hal(f % 16 + 1, 2) - .5, hal(f % 16 + 1, 3) - .5], res = [w, h];
    this.use(P.scene, { uLight: this.light, uRais: this.tRais, uGrid: this.tGrid, uBub: this.tBub, uLut: this.tLut, uSurf: this.tSurf, uCam: c.p, uCamM: c.m, uRes: res, uJit: jit, uFocal: c.focal, uShift: c.shift, uTime: S.t, uFrame: f % 64, uTwist: c.twist, uLamp: c.lamp, uFill: c.fill, uPol: [Math.cos(2 * c.pol), Math.sin(2 * c.pol)], uInside: c.inside, uSa: S.sa, uSb: S.sb, uNR: NR, uRp: rp, uRq: rq, uRw: rw });
    this.draw(this.cur.f, w, h);
    const pv = this.prev || c, keep = this.fresh || pv.inside !== c.inside ? 0 : .87; this.fresh = false; const [hi, ho] = this.hist;
    this.use(P.taa, { uCur: this.cur, uHist: hi, uRes: res, uCamM: c.m, uPrevM: pv.m, uCam: c.p, uPrev: pv.p, uFocal: c.focal, uPrevF: pv.focal, uShift: c.shift, uPrevS: pv.shift, uKeep: keep }); this.draw(ho.f, w, h); this.hist.reverse(); this.prev = { p: [...c.p], m: [...c.m], focal: c.focal, inside: c.inside, shift: [...c.shift] };
    this.use(P.dof, { uT: ho, uRes: res, uFocus: c.focus, uApt: c.apt * h, uFrame: f }); this.draw(this.sharp.f, w, h);
    if (!this.mt) { const mk = () => { const t = this.tex(gl.TEXTURE_2D, gl.RGBA16F, 1, 1, 0, gl.NEAREST); t.f = this.fbo([t]); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); return t; }; this.mt = [mk(), mk()]; }
    this.use(P.meter, { uT: this.sharp, uOld: this.mt[0], uEase: 1 - Math.exp(-dt * 1.6) }); this.draw(this.mt[1].f, 1, 1); this.mt.reverse();
    let src = this.sharp; this.bloom.forEach((t, i) => { this.use(P.down, { uT: src, uPx: [.5 / src.w, .5 / src.h], uThr: i ? 0 : .55 }); this.draw(t.f, t.w, t.h); src = t; });
    for (let i = this.bloom.length - 2; i >= 0; i--) { const t = this.bloom[i]; this.use(P.up, { uT: src, uB: t, uPx: [1 / src.w, 1 / src.h], uMix: .9 }); this.draw(t.up.f, t.w, t.h); src = t.up; }
    this.use(P.final, { uT: this.sharp, uBloom: src, uMeter: this.mt[0], uSrc: res, uDst: [this.canvas.width, this.canvas.height], uTime: S.t, uBloomK: .085, uVeil: c.veil, uExp: c.exp }); this.draw(null, this.canvas.width, this.canvas.height);
    if (q) { gl.endQuery(this.tq.TIME_ELAPSED_EXT); this.queries.push(q); }
    if (this.tq) while (this.queries.length && gl.getQueryParameter(this.queries[0], gl.QUERY_RESULT_AVAILABLE)) { const k = this.queries.shift(); if (!gl.getParameter(this.tq.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(k, gl.QUERY_RESULT) / 1e6; this.gpuMs = this.gpuMs ? this.gpuMs * .85 + ms * .15 : ms; } gl.deleteQuery(k); }
  }
}
