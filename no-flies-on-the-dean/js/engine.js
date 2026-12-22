/* Renderer. Works like a stop-motion camera: while one exposure is on screen, the next one
   is shot in small jobs spread over the display's refreshes, then swapped in when it is due. */
'use strict';
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => Math.hypot(a[0], a[1], a[2]),
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
};
const Q = {
  ax: (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; },
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  rot: (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; },
  inv: q => [-q[0], -q[1], -q[2], q[3]],
  // rotation taking +y onto direction d
  y2: d => { const c = d[1]; if (c < -.9999) return [1, 0, 0, 0]; const q = [d[2], 0, -d[0], 1 + c], l = Math.hypot(...q); return q.map(v => v / l); },
};

/* Pen: writes one figure's primitives into the shared uniform buffer. Coordinates are local to
   the current transform (move / rx / ry / rz / scale, with push and pop). */
class Pen {
  constructor() { this.a = new Float32Array(420000); this.groups = []; this.reset(); }
  reset() { this.top = 0; this.groups.length = 0; this.g = null; }
  begin(x, y, z, yaw = 0, s = 1, o = {}) {
    this.g = { off: this.top, n: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], noShadow: o.noShadow };
    const R = this.root; // optional parent frame, used to stand figures on planets
    if (R) { const v = Q.rot(R.q, [x * R.s, y * R.s, z * R.s]); this.p = V.add(R.p, v); this.q = Q.mul(R.q, Q.ax(0, 1, 0, yaw)); s *= R.s; } else { this.p = [x, y, z]; this.q = Q.ax(0, 1, 0, yaw); }
    this.s = s; this.st = []; this._pat = 0; this._c2 = 0; this._cut = false;
    const h = this.top; this.w = h + HEAD * 4;
    this.o = { org: this.p.slice(), q: this.q.slice(), lump: (o.lump ?? .009) * s, seed: o.seed ?? 0, prints: o.prints ?? .62, freq: (o.freq ?? 5) / s, gloss: o.gloss ?? .42, s };
    return this;
  }
  push() { this.st.push([this.p, this.q, this.s]); return this; }
  pop() { [this.p, this.q, this.s] = this.st.pop(); return this; }
  move(x, y, z) { this.p = this.at(x, y, z); return this; }
  rx(a) { this.q = Q.mul(this.q, Q.ax(1, 0, 0, a)); return this; }
  ry(a) { this.q = Q.mul(this.q, Q.ax(0, 1, 0, a)); return this; }
  rz(a) { this.q = Q.mul(this.q, Q.ax(0, 0, 1, a)); return this; }
  scale(s) { this.s *= s; return this; }
  at(x, y, z) { const v = Q.rot(this.q, [x * this.s, y * this.s, z * this.s]); return [this.p[0] + v[0], this.p[1] + v[1], this.p[2] + v[2]]; }
  local(w) { return V.mul(Q.rot(Q.inv(this.q), V.sub(w, this.p)), 1 / this.s); }
  pat(id, c2 = 0) { this._pat = id; this._c2 = c2; return this; }
  cut() { this._cut = true; return this; }
  _put(A, aw, B, bw, q, c, k, ty, c2, R, ext) {
    const g = this.g, a = this.a; let o = this.w; if (g.n >= MAXP || o > a.length - 400) { Pen.over = (Pen.over || 0) + 1; this._cut = false; this._pat = 0; return this; }
    k = Math.max(k * this.s, 1e-4);
    a[o] = A[0]; a[o + 1] = A[1]; a[o + 2] = A[2]; a[o + 3] = aw; a[o + 4] = B[0]; a[o + 5] = B[1]; a[o + 6] = B[2]; a[o + 7] = bw;
    a[o + 8] = q[0]; a[o + 9] = q[1]; a[o + 10] = q[2]; a[o + 11] = q[3]; a[o + 12] = c; a[o + 13] = this._cut ? -k : k; a[o + 14] = ty + 8 * this._pat; a[o + 15] = c2;
    const C = ty === 0 ? [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2] : A, pad = k * .8 + this.o.lump * 1.5;
    a[o + 16] = C[0]; a[o + 17] = C[1]; a[o + 18] = C[2]; a[o + 19] = this._cut ? -(R + pad) : R + pad;
    if (!this._cut) for (let i = 0; i < 3; i++) { g.lo[i] = Math.min(g.lo[i], C[i] - ext[i] - pad * .6); g.hi[i] = Math.max(g.hi[i], C[i] + ext[i] + pad * .6); }
    g.n++; this.w += 20; this._cut = false; this._pat = 0; return this;
  }
  _ext(h) { const x = Q.rot(this.q, [1, 0, 0]), y = Q.rot(this.q, [0, 1, 0]), z = Q.rot(this.q, [0, 0, 1]); return [0, 1, 2].map(i => Math.abs(x[i]) * h[0] + Math.abs(y[i]) * h[1] + Math.abs(z[i]) * h[2]); }
  cap(x1, y1, z1, x2, y2, z2, r1, r2, c, k = .03) {
    const A = this.at(x1, y1, z1), B = this.at(x2, y2, z2); r1 *= this.s; r2 *= this.s; const m = Math.max(r1, r2);
    return this._put(A, r1, B, r2, [0, 0, 0, 1], c, k, 0, this._c2, V.len(V.sub(A, B)) / 2 + m, [0, 1, 2].map(i => Math.abs(A[i] - B[i]) / 2 + m));
  }
  ball(x, y, z, r, c, k = .03) { return this.cap(x, y, z, x, y, z, r, r, c, k); }
  ell(x, y, z, a, b, d, c, k = .03) {
    const s = this.s, h = [a * s, b * s, d * s], X = Q.rot(this.q, [h[0], 0, 0]), Y = Q.rot(this.q, [0, h[1], 0]), Z = Q.rot(this.q, [0, 0, h[2]]);
    return this._put(this.at(x, y, z), 0, h, 0, this.q, c, k, 1, this._c2, Math.max(...h), [0, 1, 2].map(i => Math.hypot(X[i], Y[i], Z[i])));
  }
  box(x, y, z, a, b, d, r, c, k = .02) { const s = this.s, h = [a * s, b * s, d * s]; return this._put(this.at(x, y, z), r * s, h, 0, this.q, c, k, 2, this._c2, V.len(h), this._ext(h)); }
  cone(x, y, z, r1, h, r2, r, c, k = .02) { const s = this.s, m = Math.max(r1, r2) * s; return this._put(this.at(x, y, z), r * s, [r1 * s, h * s, r2 * s], 0, this.q, c, k, 3, this._c2, Math.hypot(m, h * s), this._ext([m, h * s, m])); }
  tor(x, y, z, R, r, c, k = .02) { const s = this.s; return this._put(this.at(x, y, z), 0, [R * s, r * s, 0], 0, this.q, c, k, 4, this._c2, (R + r) * s, this._ext([(R + r) * s, r * s, (R + r) * s])); }
  // look: world-space direction of the pupil; pup: its angular size
  eye(x, y, z, r, look, open, lid, pup = .5, k = .012) { r *= this.s; const e = r * 1.16; return this._put(this.at(x, y, z), r, look, open, this.q, lid, k, 5, pup, e, [e, e, e]); }
  end() {
    const g = this.g, a = this.a, h = g.off, o = this.o; if (!g.n) return null;
    const c = [0, 1, 2].map(i => (g.lo[i] + g.hi[i]) / 2), e = [0, 1, 2].map(i => (g.hi[i] - g.lo[i]) / 2);
    a.set([...c, g.n, ...e, o.lump, ...o.org, o.seed, ...o.q, o.prints, o.freq, o.gloss, o.s], h);
    for (let j = 0; j * 8 < g.n; j++) { // one sphere round every eight primitives
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], n = Math.min(g.n, j * 8 + 8); let m = 0; for (let i = j * 8; i < n; i++) { const q = h + HEAD * 4 + i * 20 + 16, r = Math.abs(a[q + 3]); for (let x = 0; x < 3; x++) { lo[x] = Math.min(lo[x], a[q + x] - r); hi[x] = Math.max(hi[x], a[q + x] + r); } }
      const p = [0, 1, 2].map(x => (lo[x] + hi[x]) / 2); for (let i = j * 8; i < n; i++) { const q = h + HEAD * 4 + i * 20 + 16; m = Math.max(m, Math.hypot(a[q] - p[0], a[q + 1] - p[1], a[q + 2] - p[2]) + Math.abs(a[q + 3])); } a.set([...p, m], h + 20 + j * 4); }
    g.c = c; g.r = V.len(e); this.top = Math.ceil(this.w / 64) * 64; this.groups.push(g); return g;
  }
}

const Clay = {
  pen: new Pen(), pel: new Float32Array(9000 * 8), np: 0, q: 1, ss: 2, jobs: [], ready: false, W: 0, H: 0,
  pellet(x, y, z, r, c, e = 0) { if (this.np >= 9000) return; const o = this.np++ * 8, a = this.pel; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = r; const l = Clay.lin(c); a[o + 4] = l[0]; a[o + 5] = l[1]; a[o + 6] = l[2]; a[o + 7] = e; },
  _lin: new Map(), lin(c) { let v = this._lin.get(c); if (!v) { v = [c >> 16 & 255, c >> 8 & 255, c & 255].map(x => Math.pow(x / 255, 2.2)); this._lin.set(c, v); } return v; },

  init(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) return false;
    this.canvas = canvas; this.cons = gl.getExtension('EXT_conservative_depth'); gl.getExtension('OES_texture_float_linear');
    const P = this.P = {}, G = GLSL, mk = (n, v, f) => P[n] = { v, f };
    mk('coarse', G.boxVS, G.coarseFS); mk('gbuf', G.boxVS, G.gbufFS); mk('shadow', G.boxVS, G.shadowFS); mk('pel', G.pelVS, G.pelFS); mk('pelSh', G.pelVS, G.pelShFS); mk('ground', G.groundVS, G.groundFS);
    for (const n of ['prints', 'cob', 'sky', 'light', 'ao', 'comp', 'acc', 'bloom', 'post', 'aa', 'show']) mk(n, G.fsVS, G[n + 'FS']);
    mk('fly', G.flyVS, G.flyFS);
    for (const n in P) { const p = P[n], sh = (t, s) => { const o = gl.createShader(t); if (this.cons) s = s.replace('#version 300 es\n', '#version 300 es\n#extension GL_EXT_conservative_depth : enable\n').replace('//EXT//', 'layout(depth_greater) out highp float gl_FragDepth;'); gl.shaderSource(o, s); gl.compileShader(o); return o; };
      p.vs = sh(gl.VERTEX_SHADER, p.v); p.fs = sh(gl.FRAGMENT_SHADER, p.f); p.p = gl.createProgram(); gl.attachShader(p.p, p.vs); gl.attachShader(p.p, p.fs); gl.linkProgram(p.p); }
    this.par = gl.getExtension('KHR_parallel_shader_compile');
    return true;
  },
  compiled() { return !this.par || Object.values(this.P).every(p => this.gl.getProgramParameter(p.p, this.par.COMPLETION_STATUS_KHR)); },
  finish() {
    const gl = this.gl;
    for (const n in this.P) { const p = this.P[n]; if (!gl.getProgramParameter(p.p, gl.LINK_STATUS)) throw new Error(n + ': ' + gl.getProgramInfoLog(p.p) + gl.getShaderInfoLog(p.vs) + gl.getShaderInfoLog(p.fs));
      p.u = {}; const c = gl.getProgramParameter(p.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < c; i++) { const a = gl.getActiveUniform(p.p, i), l = gl.getUniformLocation(p.p, a.name); if (l) p.u[a.name.replace('[0]', '')] = [l, a.type, a.size]; }
      const b = gl.getUniformBlockIndex(p.p, 'G'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p.p, b, 0); }
    this.vao0 = gl.createVertexArray();
    this.ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferData(gl.UNIFORM_BUFFER, this.pen.a.byteLength, gl.DYNAMIC_DRAW);
    this.fubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.fubo); gl.bufferData(gl.UNIFORM_BUFFER, (HEAD + MAXP * 5) * 16, gl.DYNAMIC_DRAW);
    // pellets
    this.vaoP = gl.createVertexArray(); gl.bindVertexArray(this.vaoP); this.vboP = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vboP); gl.bufferData(gl.ARRAY_BUFFER, this.pel.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); }
    // ground sheet, denser near the road
    const xs = [], zs = [], v = [], ix = []; for (let i = 0; i <= 150; i++) { const u = i / 75 - 1; xs.push(Math.sign(u) * (Math.abs(u) * 14 + 76 * Math.abs(u) ** 3)); }
    for (let j = 0; j <= 110; j++) { const u = j / 110; zs.push(12 - 26 * u - 66 * u * u * u); }
    for (const z of zs) for (const x of xs) v.push(x, z); const nx = xs.length;
    for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; ix.push(a, a + 1, a + nx, a + 1, a + nx + 1, a + nx); }
    this.vaoG = gl.createVertexArray(); gl.bindVertexArray(this.vaoG); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); this.nG = ix.length;
    gl.bindVertexArray(this.vao0);
    this.prints = this.bake('prints', 1024); this.cob = this.bake('cob', 512);
    this.cap = gl.createTexture(); this.capA = 0;
    this.live = true;
  },
  near() { const gl = this.gl; for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); },
  bake(n, S) {
    const gl = this.gl, mk = (f, l) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, l, f, S, S); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, l > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST); return t; }, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, S, S);
    const a = mk(gl.RGBA16F, 1), b = mk(gl.RGBA8, Math.log2(S) + 1);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a, 0); this.use(n, { uStage: 0 }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, b, 0); this.use(n, { uStage: 1, uSrc: a }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, b); gl.generateMipmap(gl.TEXTURE_2D); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4); gl.deleteTexture(a); gl.deleteFramebuffer(f); return b;
  },
  use(n, u = {}) {
    const gl = this.gl, p = this.P[n]; gl.useProgram(p.p); let tu = 0;
    for (const k in u) { const e = p.u[k]; if (!e) continue; const [l, t, sz] = e, v = u[k];
      switch (t) {
        case gl.FLOAT: gl.uniform1f(l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(l, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(l, false, v); break; case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + tu); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(l, tu++); break;
      } }
  },
  size(w, h) {
    w = Math.max(320, Math.round(w / 2) * 2); h = Math.max(180, Math.round(h / 2) * 2); if (w === this.W && h === this.H) return; this.W = w; this.H = h; const gl = this.gl;
    for (const t of this.tx || []) gl.deleteTexture(t); for (const f of this.fb || []) gl.deleteFramebuffer(f); this.tx = []; this.fb = [];
    const T = (f, w, h, lin) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); this.near(); if (lin) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); } this.tx.push(t); return t; };
    const F = (c, d) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); c.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); if (c.length) gl.drawBuffers(c.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); this.fb.push(f); return f; };
    this.SM = h >= 900 ? 1536 : h >= 600 ? 1280 : 896; this.CM = this.SM / 4;
    const t = this.t = { sh: T(gl.DEPTH_COMPONENT24, this.SM, this.SM), shC: T(gl.DEPTH_COMPONENT24, this.CM, this.CM), g0: T(gl.RGBA8, w, h), g1: T(gl.RGBA16F, w, h), z: T(gl.DEPTH_COMPONENT24, w, h), co: T(gl.DEPTH_COMPONENT24, (w + 3) >> 2, (h + 3) >> 2), sky: T(gl.RGBA8, w >> 1, h >> 1, 1), bl: T(gl.RGBA16F, w >> 2, h >> 2, 1), dir: T(gl.RGBA16F, w, h), ao: T(gl.RGBA16F, w >> 1, h >> 1), one: T(gl.RGBA16F, w, h), acc: T(gl.RGBA16F, w, h, 1), pp: T(gl.RGBA8, w, h, 1), a: T(gl.RGBA8, w, h, 1), b: T(gl.RGBA8, w, h, 1), c: T(gl.RGBA8, w, h, 1) };
    this.f = { sh: F([], t.sh), shC: F([], t.shC), co: F([], t.co), g: F([t.g0, t.g1], t.z), sky: F([t.sky]), bl: F([t.bl]), dir: F([t.dir]), ao: F([t.ao]), one: F([t.one]), acc: F([t.acc]), pp: F([t.pp]), a: F([t.a]), b: F([t.b]), c: F([t.c]) };
    this.front = 'a'; this.jobs = []; this.reels = []; this.blank = true;
  },
  camera(c, jx, jy, W, H) {
    const F = V.norm(V.sub(c.tgt, c.pos)); let R = V.norm(V.cross(F, c.up || [0, 1, 0])), U = V.cross(R, F); if (c.roll) { const a = Math.cos(c.roll), b = Math.sin(c.roll), r = V.add(V.mul(R, a), V.mul(U, b)); U = V.sub(V.mul(U, a), V.mul(R, b)); R = r; }
    const ty = Math.tan(c.fov * Math.PI / 360) * Math.max(1, 1.55 * H / W) ** .85, tx = ty * W / H, n = c.near || .05, f = c.far || 260, p = c.pos;
    const A = (f + n) / (n - f), B = 2 * f * n / (n - f), sx = -2 * jx / W, sy = -2 * jy / H, m = new Float32Array(16);
    for (let i = 0; i < 3; i++) { m[i * 4] = R[i] / tx + F[i] * sx; m[i * 4 + 1] = U[i] / ty + F[i] * sy; m[i * 4 + 2] = -F[i] * A; m[i * 4 + 3] = F[i]; }
    const d = v => -V.dot(v, p); m[12] = d(R) / tx + d(F) * sx; m[13] = d(U) / ty + d(F) * sy; m[14] = -d(F) * A + B; m[15] = d(F);
    return { uRo: p, uR: R, uU: U, uF: F, uTan: [tx, ty], uRes: [W, H], uJit: [jx, jy], uVP: m, uPx: 2 * ty / H, uOrtho: 0 };
  },
  lightCam(s) {
    const L = V.norm(s.light.dir), h = s.light.half, far = h * 4 + 20, c = s.light.at || s.cam.tgt, F = V.mul(L, -1), R = V.norm(V.cross(F, [0, 1, .01])), U = V.cross(R, F), ro = V.mad(c, L, far * .5), m = new Float32Array(16);
    for (let i = 0; i < 3; i++) { m[i * 4] = R[i] / h; m[i * 4 + 1] = U[i] / h; m[i * 4 + 2] = F[i] * 2 / far; } m[12] = -V.dot(R, ro) / h; m[13] = -V.dot(U, ro) / h; m[14] = -V.dot(F, ro) * 2 / far - 1; m[15] = 1;
    return { uRo: ro, uR: R, uU: U, uF: F, uVP: m, uHalf: h, uFar: far, uRes: [this.SM, this.SM], uOrtho: 1 };
  },
  // groups in front of the camera, nearest first
  visible(gr, C) {
    const v = []; for (const g of gr) { const d = V.sub(g.c, C.uRo), z = V.dot(d, C.uF); if (z < -g.r) continue; const zz = Math.max(z, 0); if (Math.abs(V.dot(d, C.uR)) > zz * C.uTan[0] + g.r * Math.hypot(1, C.uTan[0]) || Math.abs(V.dot(d, C.uU)) > zz * C.uTan[1] + g.r * Math.hypot(1, C.uTan[1])) continue; v.push([z - g.r * .6, g]); }
    return v.sort((a, b) => a[0] - b[0]).map(x => x[1]);
  },
  tri(fb, w, h) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); },
  bindG(g) { const gl = this.gl; gl.bindBufferRange(gl.UNIFORM_BUFFER, 0, this.ubo, g.off * 4, (HEAD + MAXP * 5) * 16); },

  // Queue all the work for one exposure of scene s
  shoot(s, due = 0) {
    const gl = this.gl, W = this.W, H = this.H, pen = this.pen, L = this.lightCam(s), n = this.ss, J = this.jobs = [], t = this.t, f = this.f, li = s.light, np = this.np;
    const gr = pen.groups.slice(); this.stat = { groups: gr.length, over: Pen.over || 0 };
    const far = s.cam.far || 260, C0 = this.camera(s.cam, 0, 0, W / 4, H / 4), vis = this.visible(gr, C0); this.stat.drawn = vis.length;
    const cas = gr.filter(g => { if (g.noShadow) return false; const d = V.sub(g.c, L.uRo); return Math.abs(V.dot(d, L.uR)) < L.uHalf + g.r && Math.abs(V.dot(d, L.uU)) < L.uHalf + g.r; });
    const draw = list => { for (const g of list) { this.bindG(g); gl.drawArrays(gl.TRIANGLES, 0, 36); } }, tgt = (fb, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.clear(gl.DEPTH_BUFFER_BIT); };
    // figures in thirds of roughly equal screen cost, so no single job hogs the GPU
    const cost = vis.map(g => { const z = Math.max(V.dot(V.sub(g.c, C0.uRo), C0.uF), g.r * .5), a = g.r / (z * C0.uTan[1]); return Math.min(a * a, 3) * (8 + g.n); }), sum = cost.reduce((a, b) => a + b, 0), part = [[], [], []]; let acc = 0; vis.forEach((g, i) => { part[Math.min(2, Math.floor(acc / sum * 3))].push(g); acc += cost[i]; });
    J.push(() => {
      gl.bindVertexArray(this.vao0);
      gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferData(gl.UNIFORM_BUFFER, pen.a.byteLength, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, pen.a, 0, Math.min(pen.top + 1200, pen.a.length));
      if (np) { gl.bindBuffer(gl.ARRAY_BUFFER, this.vboP); gl.bufferData(gl.ARRAY_BUFFER, this.pel.byteLength, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pel, 0, np * 8); }
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearDepth(1); tgt(f.co, (W + 3) >> 2, (H + 3) >> 2); this.use('coarse', { ...C0, uFat: [C0.uPx * .86, 0], uFar: far }); draw(vis);
      tgt(f.shC, this.CM, this.CM); this.use('coarse', { ...L, uRes: [this.CM, this.CM], uFat: [0, L.uHalf * 2 / this.CM * .75], uTan: [1, 1] }); draw(cas); gl.disable(gl.DEPTH_TEST);
    });
    J.push(() => {
      gl.enable(gl.DEPTH_TEST); tgt(f.sh, this.SM, this.SM); this.use('shadow', { ...L, uCoarse: t.shC, uFat: [0, 0] }); draw(cas);
      if (np && s.pelShadow) { this.use('pelSh', L); gl.bindVertexArray(this.vaoP); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, np); gl.bindVertexArray(this.vao0); }
      gl.disable(gl.DEPTH_TEST);
    });
    if (s.sky) J.push(() => { this.use('sky', { ...this.camera(s.cam, 0, 0, W >> 1, H >> 1), uPal: s.sky.pal.flat(), uSw: s.sky.sw.flat(), uT: s.sky.t, uSc: s.sky.sc || 1.6, uHor: s.sky.hor ?? -.1 }); this.tri(f.sky, W >> 1, H >> 1); });
    for (let k = 0; k < n; k++) {
      const jt = n > 1 ? [[-.25, .25], [.25, -.25], [.25, .25], [-.25, -.25]][k & 3] : [0, 0], C = this.camera(s.cam, jt[0], jt[1], W, H);
      part.forEach((list, i) => J.push(() => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f.g); gl.viewport(0, 0, W, H); gl.enable(gl.DEPTH_TEST); if (!i) { gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]); gl.clear(gl.DEPTH_BUFFER_BIT); }
        this.use('gbuf', { ...C, uPrints: this.prints, uCoarse: t.co, uFar: far, uFat: [0, 0] }); draw(list); if (i < 2) { gl.disable(gl.DEPTH_TEST); return; }
        if (np) { this.use('pel', C); gl.bindVertexArray(this.vaoP); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, np); }
        if (s.ground) { this.use('ground', { ...C, uPrints: this.prints, uCob: this.cob, uC: [Math.round(s.cam.tgt[0]), 0], uWet: s.ground.wet || 0, uGrass: s.ground.grass.flat(), uBoil: s.ground.boil || 0 }); gl.bindVertexArray(this.vaoG); gl.drawElements(gl.TRIANGLES, this.nG, gl.UNSIGNED_SHORT, 0); }
        gl.bindVertexArray(this.vao0); gl.disable(gl.DEPTH_TEST);
      }));
      J.push(() => {
        const U = { ...C, uSeed: s.seed + k * 7, uL: V.norm(li.dir), uKey: li.key, uFill: li.fill, uBounce: li.bounce, uRimD: V.norm(li.rimDir), uRim: li.rim, uLamp: li.lamp || [0, 0, 0], uLampC: li.lampC || [0, 0, 0], uFog: li.fog || [0, 0, 0], uFogD: li.fogD || 0, uSize: li.size, uSkyG: li.sky ?? 1, uHasSky: s.sky ? 1 : 0 };
        this.use('light', { ...U, uG0: t.g0, uG1: t.g1, uShadow: t.sh, uSky: t.sky, sRo: L.uRo, sR: L.uR, sU: L.uU, sF: L.uF, sHalf: L.uHalf, sFar: L.uFar }); this.tri(f.dir, W, H);
        this.use('ao', { ...U, uG1: t.g1, uDir: t.dir, uAoR: s.ao || .7 }); this.tri(f.ao, W >> 1, H >> 1);
        this.use('comp', { ...U, uG0: t.g0, uG1: t.g1, uDir: t.dir, uAo: t.ao }); this.tri(f.one, W, H);
        if (k) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); } this.use('acc', { uSrc: t.one, uW: 1 / n }); this.tri(f.acc, W, H); gl.disable(gl.BLEND);
      });
    }
    J.push(() => {
      const b = ['a', 'b', 'c'].find(k => k !== this.front && !this.reels.some(r => r.tex === k)), c = s.cam;
      this.use('bloom', { uSrc: t.acc, uRes: [W >> 2, H >> 2] }); this.tri(f.bl, W >> 2, H >> 2); this.use('post', { uSrc: t.acc, uBloom: t.bl, uRes: [W, H], uFocus: c.focus, uAp: c.ap * Math.min(1, W / H / 1.5), uMaxC: c.maxc || .02, uExp: s.exp, uSeed: s.seed % 97, uFade: s.fade || 0, uFadeC: s.fadeC || [0, 0, 0], uSat: s.sat ?? 1.08 }); this.tri(n > 1 ? f[b] : f.pp, W, H); if (n < 2) { this.use('aa', { uSrc: t.pp, uRes: [W, H] }); this.tri(f[b], W, H); } this.reels.push({ tex: b, s, due });
    });
  },
  // Run queued work; one job per call unless all is set
  work(all) { if (!this.jobs.length) return false; do { this.jobs.shift()(); } while (all && this.jobs.length); return true; },
  // finished exposures wait on reels until they are due
  flip() { const r = this.reels.shift(); if (!r) return; this.front = r.tex; this.blank = false; },
  present(o) {
    const gl = this.gl, c = this.canvas, R = [c.width, c.height]; gl.bindVertexArray(this.vao0);
    this.use('show', { uSrc: this.t[this.front], uCap: this.cap, uPrints: this.prints, uRes: R, uSrcRes: [this.W, this.H], uWeave: o.weave || [0, 0], uCapA: this.capA, uCapS: this.capS || 10, uSeed: o.seed || 0, uCapR: this.capR || [0, 0, 1, 1], uCapC: this.capC || [.86, .80, .66] }); this.tri(null, R[0], R[1]);
    if (o.fly) { const F = o.fly; gl.bindBuffer(gl.UNIFORM_BUFFER, this.fubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, F.pen.a, 0, (HEAD + MAXP * 5) * 4); gl.bindBufferRange(gl.UNIFORM_BUFFER, 0, this.fubo, 0, (HEAD + MAXP * 5) * 16);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.use('fly', { uQ: [F.x, R[1] - F.y, F.r, 0], uRes: R, uWing: F.wing, uTilt: F.tilt, uKeyC: F.key || [1, .95, .85] }); gl.viewport(0, 0, R[0], R[1]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND); }
  },
  setCap(cv) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.cap); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); },
};
