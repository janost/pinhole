'use strict';
// WebGL2 renderer. One pipeline, run once per visible world.

// moves a camera-relative light matrix to another camera
const shift = (m, d) => { const o = new Float32Array(m); for (let r = 0; r < 4; r++) o[12 + r] += m[r] * d[0] + m[4 + r] * d[1] + m[8 + r] * d[2]; return o; };
const FLAT = { plate: 1, charger: 1, fork: 1, knife: 1, spoon: 1, chair: 1, stool: 1, armchair: 1, foot: 1, portal: 1 }; // cast nothing worth seeing by candlelight

class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('This supper needs WebGL2.');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This supper needs floating point render targets.');
    gl.getExtension('OES_texture_float_linear'); gl.getExtension('KHR_parallel_shader_compile');
    this.canvas = canvas; this.samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)); this.scale = .85; this.steps = 21; this.mirror = true; this.frame = 0; this.W = 0;
    this.meshes = {}; this.ub = new Float32Array(16 * 3 + 4 * 30); this.off = {}; let o = 0; for (const f of WORLD_FIELDS) { const [n, c] = f.split(':'); this.off[n] = o; o += +(c || 4); } this.ub = new Float32Array(o);
    this.ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferData(gl.UNIFORM_BUFFER, this.ub.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo);
    this.inst = new Float32Array(20 * 1400); this.ibuf = gl.createBuffer(); this.empty = gl.createVertexArray(); this.puffBuf = gl.createBuffer(); this.puffVao = gl.createVertexArray();
    gl.bindVertexArray(this.puffVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.puffBuf); for (let k = 0; k < 2; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 32, k * 16); gl.vertexAttribDivisor(k, 1); } gl.bindVertexArray(null);
    this.compile(); this.noise(); this.shadowMaps();
    this.tape = gl.createTexture();
  }
  prog(name, vs, fs) {
    const gl = this.gl, sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, p = gl.createProgram(), v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p); return this.P[name] = { p, v, f, name, u: {} };
  }
  compile() {
    this.P = {}; const none = '#version 300 es\nprecision mediump float; void main() {}';
    for (const [n, d] of [['inst', '#define INST\n'], ['table', '#define TABLE\n'], ['leg', '#define LEG\n'], ['ground', '#define GROUND\n'], ['tape', '#define TAPE\n']]) {
      this.prog(n, HEAD + d + VERT, HEAD + d + FRAG);
      if (n !== 'ground') for (const k of [0, 1, 2, 3]) if (k < 2 || n === 'inst') this.prog(n + 'S' + k, HEAD + d + '#define SHADOW uSh' + k + '\n' + VERT, none);
    }
    this.prog('glass', HEAD + VERT, HEAD + FRAG_GLASS);
    for (const [n, f] of Object.entries({ vol: FRAG_VOL, blur: FRAG_BLUR, comb: FRAG_COMB, dof0: FRAG_DOF0, dof1: FRAG_DOF1, dof2: FRAG_DOF2, down: FRAG_DOWN, up: FRAG_UP, final: FRAG_FINAL })) this.prog(n, QUAD, HEAD + f);
    this.prog('copy', QUAD, '#version 300 es\nprecision highp float; in vec2 uv; out vec4 o; uniform sampler2D tA; void main() { o = texture(tA, uv); }');
    this.prog('puff', HEAD + VERT_PUFF, HEAD + FRAG_PUFF); this.prog('mote', HEAD + VERT_MOTE, HEAD + FRAG_MOTE); this.prog('noise', QUAD, FRAG_NOISE);
  }
  use(name) {
    const gl = this.gl, P = this.P[name];
    if (!P.ok) {
      if (!gl.getProgramParameter(P.p, gl.LINK_STATUS)) throw new Error(name + ': ' + (gl.getShaderInfoLog(P.v) || '') + (gl.getShaderInfoLog(P.f) || '') + (gl.getProgramInfoLog(P.p) || ''));
      const b = gl.getUniformBlockIndex(P.p, 'W'); if (b !== 0xffffffff) gl.uniformBlockBinding(P.p, b, 0);
      const n = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS); gl.useProgram(P.p); const unit = { tN: 0, tS0: 1, tS1: 2, tS2: 10, tS3: 11, tRefl: 12, tOther: 3, tTape: 4, tC: 5, tD: 6, tA: 7, tO: 8 };
      for (let k = 0; k < n; k++) { const a = gl.getActiveUniform(P.p, k), l = gl.getUniformLocation(P.p, a.name); if (!l) continue; P.u[a.name] = l; if (unit[a.name] !== undefined) gl.uniform1i(l, unit[a.name]); }
      P.ok = true;
    }
    gl.useProgram(P.p); return P.u;
  }
  bind(unit, tex, target) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target || gl.TEXTURE_2D, tex); }
  noise() {
    const gl = this.gl, N = 64, t = this.nt = gl.createTexture(), fb = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texStorage3D(gl.TEXTURE_3D, 7, gl.RGBA8, N, N, N); const u = this.use('noise'); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, N, N); gl.bindVertexArray(this.empty); gl.disable(gl.DEPTH_TEST);
    for (let z = 0; z < N; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, z); gl.uniform1f(u.uZ, (z + .5) / N); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.generateMipmap(gl.TEXTURE_3D); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.REPEAT); gl.deleteFramebuffer(fb);
  }
  shadowMaps() {
    const gl = this.gl; this.sm = [2048, 1536, 1024, 1024].map(n => {
      const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n);
      for (const [a, b] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); return { t, f, n };
    });
  }
  addMesh(name, mb) {
    const gl = this.gl, m = mb.pack(), vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.verts, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 24, 16); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 20);
    for (let k = 3; k < 8; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribDivisor(k, 1); } gl.bindVertexArray(null);
    this.meshes[name] = { vao, n: m.n, ng: m.ng, r: m.radius, c: m.center, h: m.height };
  }
  tex(w, h, fmt, filter) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); this.junk.push(() => gl.deleteTexture(t)); return t; }
  fbo(...at) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const cs = []; at.forEach(([a, t, rb]) => { rb ? gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, t) : gl.framebufferTexture2D(gl.FRAMEBUFFER, a, gl.TEXTURE_2D, t, 0); if (a !== gl.DEPTH_ATTACHMENT) cs.push(a); }); gl.drawBuffers(cs); this.junk.push(() => gl.deleteFramebuffer(f)); return f; }
  resize(cw, ch) {
    const gl = this.gl, W = Math.max(320, Math.round(cw * this.scale / 4) * 4), H = Math.max(180, Math.round(ch * this.scale / 4) * 4); if (W === this.W && H === this.H && this.canvas.width === cw && this.canvas.height === ch) return;
    this.canvas.width = cw; this.canvas.height = ch; (this.junk || []).forEach(f => f()); this.junk = []; this.W = W; this.H = H; const h = [W >> 1, H >> 1], C = gl.COLOR_ATTACHMENT0;
    const rb = (f, s) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, f, W, H); this.junk.push(() => gl.deleteRenderbuffer(r)); return r; };
    gl.activeTexture(gl.TEXTURE9);
    this.ms = this.fbo([C, rb(gl.R11F_G11F_B10F, this.samples), 1], [gl.DEPTH_ATTACHMENT, rb(gl.DEPTH_COMPONENT24, this.samples), 1]);
    this.tC = this.tex(W, H, gl.R11F_G11F_B10F, gl.LINEAR); this.tD = this.tex(W, H, gl.DEPTH_COMPONENT24, gl.NEAREST); this.fC = this.fbo([C, this.tC], [gl.DEPTH_ATTACHMENT, this.tD]);
    this.out = [0, 1].map(() => { const t = this.tex(W, H, gl.R11F_G11F_B10F, gl.LINEAR); return { t, f: this.fbo([C, t]) }; });
    this.half = [0, 1].map(() => { const a = this.tex(...h, gl.RGBA16F, gl.LINEAR), o = this.tex(...h, gl.R8, gl.LINEAR); return { a, o, f: this.fbo([C, a], [C + 1, o]) }; });
    this.dofT = [0, 1].map(() => { const t = this.tex(...h, gl.RGBA16F, gl.LINEAR); return { t, f: this.fbo([C, t]) }; });
    { const t = this.tex(...h, gl.R11F_G11F_B10F, gl.LINEAR), d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, ...h); this.junk.push(() => gl.deleteRenderbuffer(d)); this.re = { t, f: this.fbo([C, t], [gl.DEPTH_ATTACHMENT, d, 1]) }; }
    this.bloom = []; let [w, q] = h; for (let k = 0; k < 6; k++) { const t = this.tex(w, q, gl.R11F_G11F_B10F, gl.LINEAR); this.bloom.push({ t, f: this.fbo([C, t]), w, h: q }); w = Math.max(2, w >> 1); q = Math.max(2, q >> 1); }
  }
  // ---- per world
  uniforms(w, cam, near, far, portalMix, S) {
    const o = this.off, u = this.ub, c = w.c, set = (n, a, b, d, e) => { const k = o[n]; u[k] = a; u[k + 1] = b; u[k + 2] = d; u[k + 3] = e; }, v3 = (n, v, e) => set(n, v[0], v[1], v[2], e), asp = this.W / this.H, th = Math.tan(cam.fov * Math.PI / 360);
    u.set(M4.mul(M4.persp(cam.fov * Math.PI / 180, asp, near, far), M4.view(cam.x, cam.y, cam.z)), 0); u.set(S.m0, o.uSh0); if (S.m1) u.set(S.m1, o.uSh1); const cs = S.cs || []; cs.forEach((q, i) => u.set(q.m, o['uSh' + (2 + i)])); set('uCS', cs[0] ? cs[0].i : -1, cs[0] ? cs[0].k : 0, cs[1] ? cs[1].i : -1, cs[1] ? cs[1].k : 0);
    const fl = 1 + .05 * Math.sin(w.t * 7.3) * Math.sin(w.t * 3.1 + 1) + .03 * Math.sin(w.t * 17);
    v3('uCam', cam.o, w.t); v3('uSun', S.sun, fl); v3('uSunCol', c.sun, S.m1 ? 1 : 0); v3('uSky', c.sky, w.k); v3('uGnd', c.gnd, w.ulcer); v3('uFog', c.fog, c.dens); set('uFogP', c.fogH, .62, .6, portalMix);
    set('uTab', w.sn, w.legL, w.gait, w.kick); set('uTab2', w.roll, -3 * w.rollV + .6 * Math.sin(w.gait * TAU) * 2, w.groan, w.wave); v3('uTerA', c.A, c.gingham); v3('uTerB', c.B, c.scale); set('uTerP', c.wet === undefined ? -999 : c.wet, c.rough, c.sparkle, c.pits || 0);
    v3('uCloth', c.cloth, w.stain); v3('uWood', c.wood, w.mould); v3('uCrust', c.crust, w.seedC); v3('uVel', c.velvet, S.clip === undefined ? -1e6 : S.clip); set('uRes', this.W, this.H, 1 / this.W, 1 / this.H); v3('uLCol', c.candle, 1); set('uMisc', near, far, th * asp, th);
    w.lights.forEach((l, i) => { if (i > 9) return; const p = V.sub(l.w, cam.o), k = o.uLC + i * 4; u[k] = p[0]; u[k + 1] = p[1]; u[k + 2] = p[2]; u[k + 3] = l.i * (1 + .12 * Math.sin(w.t * 9 + l.p) * Math.sin(w.t * 5.3 + l.p * 2)); });
    const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferData(gl.UNIFORM_BUFFER, u, gl.DYNAMIC_DRAW);
  }
  // collects instances for one pass. keep(centre relative to camera, radius, item) decides
  gather(w, cam, o, keep) {
    const I = this.inst, runs = []; let n = 0, cur = null, C = cam.o;
    let lod = 0; // far copies are collected on a second walk so instances of one mesh stay together
    const push = (mesh, f, a, b, c, d, r, g, bl, fl) => {
      const m = this.meshes[mesh], cc = F.pt(f, m.c), kp = keep(cc[0] - C[0], cc[1] - C[1], cc[2] - C[2], m.r * f.s, mesh); if (!kp || n >= 1399) return;
      if (this.meshes[mesh + '~']) { if ((kp === 2 ? 1 : 0) !== lod) return; if (lod) mesh += '~'; } else if (lod) return;
      if (!cur || cur.mesh !== mesh) runs.push(cur = { mesh, start: n, n: 0 }); cur.n++; const k = n++ * 20, s = f.s;
      for (let q = 0; q < 3; q++) { I[k + q * 4] = f.x[q] * s; I[k + q * 4 + 1] = f.y[q] * s; I[k + q * 4 + 2] = f.z[q] * s; I[k + q * 4 + 3] = f.o[q] - C[q]; }
      I[k + 12] = a; I[k + 13] = b; I[k + 14] = c; I[k + 15] = d; I[k + 16] = r; I[k + 17] = g; I[k + 18] = bl; I[k + 19] = fl;
    };
    for (lod = 0; lod < 2; lod++) {
    for (const it of w.sorted) { if (it.mesh === 'pie') continue; const c = Math.cos(it.ry), s = Math.sin(it.ry), fl = it.voice === 'silver' && it.mesh[0] === 'c' && it.mesh !== 'charger', lx = fl ? -.55 : it.lx, lz = fl ? .12 * Math.sin(w.t + it.x) : it.lz; push(it.mesh, it.F, lx * c - lz * s, lx * s + lz * c, 0, it.sq, it.tint[0], it.tint[1], it.tint[2], it.wing || it.y > .5 ? 2 : 1); }
    for (const kind of ['chair', 'stool', 'armchair']) for (const c of w.chairs) if (c.kind === kind) push(kind, c.body, 0, 0, 0, 0, c.tint[0], c.tint[1], c.tint[2], 0);
    for (const b of w.birdF) push('napkin', b.f, 0, 0, b.amp, b.p, 1, 1, 1, 0);
    for (const L of w.legs) push('foot', L.foot, 0, 0, 0, 0, 1, 1, 1, 0); for (const c of w.chairs) for (const g of c.g) push('foot', g.foot, 0, 0, 0, 0, 1, 1, 1, 0);
    }
    lod = 0;
    if (o.pie) { const ch = o.pie, a = ch.c.crust, b = w.c.crust; push('dish', w.pieF, 0, 0, 2, 0, 1, 1, 1, 2); push('pie', w.pieF, ch.ulcer, ch.seedC, 2, 0, a[0] / b[0], a[1] / b[1], a[2] / b[2], 2); }
    if (o.sky || o.dish) { const f = F.at(0, 0, 0, 0, PIE.S); push('dish', f, 0, 0, 3, 0, 1, 1, 1, 0); if (o.sky) push('pie', f, 0, 0, 3, 0, 1, 1, 1, 0); if (o.sky) push('portal', f, 0, 0, 3, 0, 1, 1, 1, 0); }
    if (o.pie) push('portal', w.pieF, 0, 0, 2, 0, 1, 1, 1, 0);
    const L0 = n; let L1 = n; // legs share the buffer with their own layout
    const leg = (g, r, seed) => { if (n >= 1399) return; const k = n++ * 20; for (let q = 0; q < 4; q++) for (let j = 0; j < 3; j++) I[k + q * 4 + j] = g[q][j] - C[j]; I[k + 3] = r; I[k + 7] = seed; I[k + 11] = 1; I[k + 15] = 1; I[k + 16] = g[4][0]; I[k + 17] = g[4][1]; I[k + 18] = g[4][2]; I[k + 19] = 0; };
    for (const L of w.legs) leg(L.g, 1, L.tw); L1 = n; for (const c of w.chairs) for (const g of c.g) leg(g.g, g.r, c.w[0]);
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf); gl.bufferData(gl.ARRAY_BUFFER, I.subarray(0, n * 20), gl.STREAM_DRAW);
    return { runs, legs: [L0, L1 - L0, L1, n - L1] };
  }
  mesh(name, start, count, glass) {
    const gl = this.gl, m = this.meshes[name]; gl.bindVertexArray(m.vao);
    if (count) { gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf); for (let k = 0; k < 5; k++) gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, 80, start * 80 + k * 16); for (let k = 3; k < 8; k++) gl.enableVertexAttribArray(k); }
    else for (let k = 3; k < 8; k++) gl.disableVertexAttribArray(k);
    const n = glass ? m.ng : m.n; if (n) gl.drawElementsInstanced(gl.TRIANGLES, n, gl.UNSIGNED_INT, glass ? m.n * 4 : 0, count || 1); this.tris += n / 3 * (count || 1);
  }
  solids(G, w, suf, o) {
    const gl = this.gl; this.use('inst' + suf); const late = [];
    for (const r of G.runs) { if (r.mesh === 'pie' || r.mesh === 'portal' || (r.mesh === 'dish' && (o.sky || o.dish))) { late.push(r); continue; } this.mesh(r.mesh, r.start, r.n); }
    let u = this.use('table' + suf); gl.uniform3f(u.uShift, 0, 0, 0); gl.uniform1f(u.uJaw, 0); this.mesh('cloth'); this.mesh('board'); const g = w.mouth; gl.uniform3f(u.uShift, 3.5 * g, 0, 0); gl.uniform1f(u.uJaw, .001 + g * (.34 + .02 * Math.sin(w.t * 29))); this.mesh('drawer');
    this.use('leg' + suf); this.mesh('leg', G.legs[0], G.legs[1]); if (G.legs[3]) this.mesh('leg~', G.legs[2], G.legs[3]); if (!o.noTape) { this.use('tape' + suf); this.mesh('tape'); }
    return late;
  }
  scene(w, cam, o) { // o: near, far, sky, pie (child world), other (texture), mix, target index, full
    const gl = this.gl, C = cam.o, T = w.onTable([0, -48, 0]), sun = V.add(SUN_LOCAL, [w.sway[0], 0, w.sway[1]]);
    for (const it of w.sorted) it.F = w.itemFrame(it);
    for (const l of w.lights) l.w = w.onTable([l.x + .22 * Math.sin(w.t * 11 + l.p), l.y, l.z + .2 * Math.sin(w.t * 8.3 + l.p * 3)]);
    // shadows
    const lm = (c, half) => { const d = V.norm(V.sub(sun, c)), r = V.norm(V.cross([0, 1, 0], d)), u = V.cross(d, r); return M4.ortho(r, u, V.mul(d, -1), V.sub(c, C), half, 420); }, S = { sun, m0: lm(T, 268) };
    const lc = F.ipt(w.frame(0), C), nearT = o.full && lc[1] < 70 && lc[1] > -40 && Math.abs(lc[0]) < 210 && Math.abs(lc[2]) < 80; let nc = null;
    if (nearT) { nc = w.onTable([clamp(lc[0] + V.dot(w.frame(0).x, V.mul(cam.z, -1)) * 34, -145, 145), 4, clamp(lc[2] * .3, -10, 10)]); S.m1 = lm(nc, 46);
      // the two candelabra either side of whatever we are looking at
      const xf = clamp(lc[0] + V.dot(w.frame(0).x, V.mul(cam.z, -1)) * 24, -145, 145); S.cs = w.lights.map((l, i) => ({ l, i, d: Math.abs(l.x - xf) })).filter(q => q.i < 5 && q.d < 52).sort((a, b) => a.d - b.d).slice(0, 2);
      for (const q of S.cs) { const f = w.frame(q.l.x), P = M4.persp(2.72, 1, 1, 70); q.k = 1 - sstep(34, 50, q.d); q.p = V.sub(q.l.w, C); const v = new Float32Array([f.x[0], f.z[0], f.y[0], 0, f.x[1], f.z[1], f.y[1], 0, f.x[2], f.z[2], f.y[2], 0, -V.dot(f.x, q.p), -V.dot(f.z, q.p), -V.dot(f.y, q.p), 1]); q.m = M4.mul(P, v); }
    }
    this.uniforms(w, cam, o.near, o.far, o.mix, S); this.bind(0, this.nt, gl.TEXTURE_3D); this.bind(4, this.tape); this.bind(3, null); this.bind(1, null); this.bind(2, null); this.bind(10, null); this.bind(11, null);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    const tiny = { fork: 1, knife: 1, spoon: 1 };
    for (const k of nearT ? [0, 1] : [0]) {
      const m = this.sm[k], cc = k ? V.sub(nc, C) : null; gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.viewport(0, 0, m.n, m.n); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
      const G = this.gather(w, cam, { pie: o.pie && w }, k ? (x, y, z, r, n) => Math.hypot(x - cc[0], y - cc[1], z - cc[2]) < 58 + r && n !== 'portal' ? 2 : 0 : (x, y, z, r, n) => r > 2.6 && !tiny[n] && n !== 'portal' && n !== 'pie' ? 2 : 0); this.solids(G, w, 'S' + k, { noTape: k }).forEach(r => r.mesh !== 'portal' && (this.use('instS' + k), this.mesh(r.mesh, r.start, r.n)));
    }
    (S.cs || []).forEach((q, i) => {
      const m = this.sm[2 + i], L = q.p; gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.viewport(0, 0, m.n, m.n); gl.clear(gl.DEPTH_BUFFER_BIT); this.use('instS' + (2 + i));
      const G = this.gather(w, cam, {}, (x, y, z, r, n) => { const d = Math.hypot(x - L[0], y - L[1], z - L[2]); return !FLAT[n] && d < 46 + r && !(n[4] === 'e' && d < 13 && n.startsWith('candel')) ? 2 : 0; }); for (const r of G.runs) this.mesh(r.mesh, r.start, r.n);
    });
    gl.disable(gl.POLYGON_OFFSET_FILL); this.bind(1, this.sm[0].t); this.bind(10, this.sm[2].t); this.bind(11, this.sm[3].t); this.bind(2, this.sm[1].t);
    const wet = w.c.wet; let refl = 0;
    if (o.full && wet > 0 && this.mirror) { // the broth holds a second supper upside down
      const m = v => [v[0], -v[1], v[2]], c2 = { ...cam, o: [C[0], 2 * wet - C[1], C[2]], x: m(cam.x), y: m(cam.y), z: m(cam.z) }, S2 = { sun, m0: shift(S.m0, V.sub(c2.o, C)), clip: wet + .3 }; this.bind(12, null);
      this.uniforms(w, c2, o.near, o.far, o.mix, S2); gl.bindFramebuffer(gl.FRAMEBUFFER, this.re.f); gl.viewport(0, 0, this.W >> 1, this.H >> 1); gl.clearColor(...w.c.fog, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const G = this.gather(w, c2, { sky: o.sky }, (x, y, z, r) => -(x * c2.z[0] + y * c2.z[1] + z * c2.z[2]) > -r && r > 1.2 ? 2 : 0), late = this.solids(G, w, '', { noTape: 0, sky: o.sky }); this.floor(w, c2); this.use('inst'); for (const r of late) this.mesh(r.mesh, r.start, r.n); refl = 1;
      this.uniforms(w, cam, o.near, o.far, o.mix, S);
    }
    this.bind(12, this.re.t);
    // main pass
    this.bind(3, o.other || null); gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, this.W, this.H); gl.clearColor(...w.c.fog, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (o.flood && o.other) { gl.disable(gl.DEPTH_TEST); this.bind(7, o.other); this.use('copy'); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); }
    const asp = this.W / this.H, ty = Math.tan(cam.fov * Math.PI / 360), tx = ty * asp, sx = Math.hypot(1, tx), sy = Math.hypot(1, ty), px = this.H / ty;
    const G = this.gather(w, cam, o, (x, y, z, r) => { const vz = -(x * cam.z[0] + y * cam.z[1] + z * cam.z[2]); if (vz < -r) return false; const vx = Math.abs(x * cam.x[0] + y * cam.x[1] + z * cam.x[2]), vy = Math.abs(x * cam.y[0] + y * cam.y[1] + z * cam.y[2]); return vx - vz * tx < r * sx && vy - vz * ty < r * sy && r * px > vz * 1.6 ? (r * px > vz * 52 ? 1 : 2) : 0; });
    const late = this.solids(G, w, '', o); this.floor(w, cam, refl);
    this.use('inst'); for (const r of late) this.mesh(r.mesh, r.start, r.n);
    gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.use('glass'); for (const r of G.runs) if (this.meshes[r.mesh].ng) this.mesh(r.mesh, r.start, r.n, 1);
    if (o.full) { const m = this.use('mote'), B = o.motes; gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.empty); gl.uniform4f(m.uBox, B[0], B[1], B[2], 0); gl.uniform1f(m.uPx, px); gl.drawArrays(gl.POINTS, 0, 5000); }
    gl.disable(gl.BLEND); gl.depthMask(true);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fC); gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    // haze
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.empty); gl.viewport(0, 0, this.W >> 1, this.H >> 1); const B = new Float32Array([...cam.x, ...cam.y, ...cam.z]);
    this.bind(6, this.tD); this.pass('vol', this.half[0].f, u => { gl.uniformMatrix3fv(u.uB, false, B); gl.uniform1f(u.uSteps, this.steps); });
    this.bind(7, this.half[0].a); this.bind(8, this.half[0].o); this.pass('blur', this.half[1].f);
    if (o.puffs && o.puffs.length) { const pu = this.use('puff'); this.bind(7, this.half[0].a); gl.uniformMatrix3fv(pu.uB, false, B); gl.bindVertexArray(this.puffVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.puffBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(o.puffs), gl.STREAM_DRAW); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, o.puffs.length / 8); gl.disable(gl.BLEND); gl.bindVertexArray(this.empty); }
    this.bind(7, this.half[1].a); this.bind(8, this.half[1].o); this.bind(5, this.tC); gl.viewport(0, 0, this.W, this.H); this.pass('comb', this.out[o.target].f);
    return this.out[o.target].t;
  }
  floor(w, cam, refl) { // the grid follows the camera, or the table when we are high up
    const gl = this.gl, u = this.use('ground'), C = cam.o, T = w.onTable([0, 0, 0]), b = sstep(300, 800, C[1]); gl.uniform1f(u.uUseR, refl || 0); gl.bindVertexArray(this.meshes.ground.vao); for (let k = 3; k < 8; k++) gl.disableVertexAttribArray(k); gl.vertexAttrib4f(3, mix(C[0], T[0], b), mix(C[2], T[2], b), 0, 0); this.mesh('ground');
  }
  pass(name, f, fn) { const gl = this.gl, u = this.use(name); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (fn) fn(u); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  // lens: depth of field, bloom, grade. The uniform block still holds the main world
  finish(src, w, L) {
    const gl = this.gl, hw = this.W >> 1, hh = this.H >> 1; gl.bindVertexArray(this.empty); this.bind(5, src); this.bind(6, this.tD); const dof = L.dof > .03;
    gl.viewport(0, 0, hw, hh);
    if (dof) { const k = this.H / 720; this.pass('dof0', this.dofT[0].f, u => gl.uniform4f(u.uDof, L.focus, L.dof * 120 * k, 6.5 * k, 0)); this.bind(7, this.dofT[0].t); this.pass('dof1', this.dofT[1].f, u => gl.uniform4f(u.uDof, L.focus, L.dof * 120 * k, 6.5 * k, 0)); this.bind(7, this.dofT[1].t); this.pass('dof2', this.dofT[0].f); }
    const b = this.bloom; for (let k = 0; k < b.length; k++) { gl.viewport(0, 0, b[k].w, b[k].h); this.bind(7, k ? b[k - 1].t : src); this.pass('down', b[k].f, u => gl.uniform1f(u.uFirst, k ? 0 : 1)); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let k = b.length - 1; k > 0; k--) { gl.viewport(0, 0, b[k - 1].w, b[k - 1].h); this.bind(7, b[k].t); this.pass('up', b[k - 1].f, u => gl.uniform1f(u.uK, .85)); } gl.disable(gl.BLEND);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); this.bind(7, b[0].t); this.bind(8, dof ? this.dofT[0].t : null); const g = V.lerp(w.c.grade, L.next.grade, L.k), l = V.lerp(w.c.lift, L.next.lift, L.k);
    this.pass('final', null, u => { gl.uniform4f(u.uGrade, g[0], g[1], g[2], .075); gl.uniform4f(u.uLift, l[0], l[1], l[2], L.expo); gl.uniform4f(u.uOut, this.frame++ % 64, L.fade, 0, 0); gl.uniform1f(u.uDofOn, dof ? 1 : 0); });
  }
  setTape(cv) { const gl = this.gl; this.bind(4, this.tape); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); }
}
