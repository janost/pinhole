'use strict';
// Draws the world as brush strokes: solids for occlusion first, then every stroke, then varnish and frame.
const DYN_MAX = 26000, PRINT_MAX = 9000, TREE_MAX = 420, SHADOW_SIZE = 1536, TOP_SIZE = 512;

class Renderer {
  constructor(canvas, town) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    gl.getExtension('EXT_color_buffer_float');
    this.canvas = canvas; this.scale = 1; this.samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    const P = (v, f, d) => GLX.program(gl, v, f, d), SH = '#define SHADOW\n';
    this.pr = {
      actor: P(ACTOR_VS, STROKE_FS), actorS: P(ACTOR_VS, STROKE_FS, SH), solid: P(SOLID_VS, SOLID_FS), solidS: P(SOLID_VS, SOLID_FS, SH), land: P(LAND_VS, SOLID_FS), landS: P(LAND_STROKES_VS, STROKE_FS),
      tree: P(TREE_VS, STROKE_FS), treeS: P(TREE_VS, STROKE_FS, SH), sky: P(SKY_VS, SKY_FS), skyS: P(SKY_STROKES_VS, STROKE_FS), fall: P(FALL_VS, STROKE_FS), top: P(TOP_VS, TOP_FS), blur: P(POST_VS, BLUR_FS), final: P(POST_VS, FINAL_FS),
    };
    this.brush = this.makeBrushes();
    this.initTown(town); this.initTrees(); this.initLand();
    this.quad = this.vao([[0, 2]], new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
    const sk = []; for (let y = 0; y < 36; y++) for (let x = 0; x <= 64; x++) for (const k of [0, 1]) { if (x === 0 && k === 0 && y) sk.push(-1, (y + k) / 18 - 1); sk.push(x / 32 - 1, (y + k) / 18 - 1); if (x === 64 && k === 1) sk.push(1, (y + k) / 18 - 1); }
    this.skyV = this.vao([[0, 2]], new Float32Array(sk)); this.nsky = sk.length / 2;
    this.empty = gl.createVertexArray();
    this.dyn = new Float32Array(DYN_MAX * 16); this.dynV = this.strokeVao(null, DYN_MAX);
    this.prints = new Float32Array(PRINT_MAX * 16); this.printV = this.strokeVao(null, PRINT_MAX);
    this.blobs = new Float32Array(9000 * 8); this.blobV = this.vaoInst([[0, 4], [1, 4]], 9000);
    this.shadow = GLX.tex(gl, SHADOW_SIZE, SHADOW_SIZE, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowF = this.fbo([], this.shadow);
    this.top = GLX.tex(gl, TOP_SIZE, TOP_SIZE, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR); this.topF = this.fbo([this.top]);
    this.blockTex = GLX.tex(gl, 256, 8, gl.RGBA32F, gl.RGBA, gl.FLOAT, null); this.blockData = new Float32Array(256 * 8 * 4);
    this.w = this.h = 0;
  }
  fbo(cols, depth) {
    const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    cols.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers(cols.length ? cols.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
    return f;
  }
  vao(attrs, data, stride) {
    const gl = this.gl, v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    let o = 0; for (const [loc, n] of attrs) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride || 0, o); o += n * 4; }
    gl.bindVertexArray(null); return v;
  }
  vaoInst(attrs, max, data) {
    const gl = this.gl, v = gl.createVertexArray(), b = gl.createBuffer(), st = attrs.reduce((a, x) => a + x[1] * 4, 0); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); else gl.bufferData(gl.ARRAY_BUFFER, max * st, gl.DYNAMIC_DRAW);
    let o = 0; for (const [loc, n] of attrs) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, st, o); gl.vertexAttribDivisor(loc, 1); o += n * 4; }
    gl.bindVertexArray(null); return { v, b };
  }
  strokeVao(data, max) { return this.vaoInst([[0, 4], [1, 4], [2, 4], [3, 4]], max, data); }

  // Twelve loaded-brush marks and one round dab: r coverage, g paint relief, b tone streaks.
  makeBrushes() {
    const gl = this.gl, W = 256, H = 48, N = 13, r = rngFrom(4242), data = new Uint8Array(W * H * 4 * N);
    for (let l = 0; l < N; l++) {
      const br = [], tone = [], st = [], en = []; let a = r(), b = r(), c = r();
      const dry = l === 12 ? 0 : l % 4 === 3 ? .62 : r.range(.12, .4);
      for (let y = 0; y < H; y++) { if (y % 2 === 0 || r() < .4) a = r(); b = mix(b, r(), .3); c = mix(c, r(), .45); br.push(a * .62 + b * .38); tone.push(c); st.push(l === 12 ? 0 : .02 + .045 * r() + .035 * b); en.push(l === 12 ? 1 : .9 + .1 * r() - .06 * b); }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const u = (x + .5) / W, v = (y + .5) / H * 2 - 1, wob = Math.sin(u * 5 + l) * 1.4, yy = clamp(y + wob, 0, H - 1), i = Math.floor(yy), f = yy - i, g = br[i] * (1 - f) + br[Math.min(H - 1, i + 1)] * f, t = tone[i] * (1 - f) + tone[Math.min(H - 1, i + 1)] * f;
        const cap = l === 12 ? .5 : .15, round = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, 1 - u / cap), 2))) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (u - 1 + cap) / cap), 2) * (l === 12 ? 1 : .85)));
        const edge = smooth(1, .8, Math.abs(v) / Math.max(.05, round)) * (.8 + .2 * g);
        let cov = edge * smooth(st[y] - .02, st[y] + .02, u) * smooth(en[y] + .03, en[y] - .03, u);
        const dryness = smooth(.35, 1, u) * dry + (l === 12 ? 0 : smooth(.7, 1, Math.abs(v)) * .35); cov *= smooth(dryness - .16, dryness + .1, g + .12);
        const rim = smooth(.55, .88, Math.abs(v)) * smooth(1, .92, Math.abs(v)), hgt = clamp(.36 + .42 * g + .22 * rim + .2 * smooth(.2, .02, u) - .16 * u, 0, 1) * Math.min(1, cov * 1.4) + .5 * (1 - Math.min(1, cov * 1.4)) * 0;
        const o = ((l * H + y) * W + x) * 4; data[o] = cov * 255; data[o + 1] = hgt * 255; data[o + 2] = clamp(.5 + (t - .5) * 1.1 + (g - .5) * .5, 0, 1) * 255; data[o + 3] = 255;
      }
    }
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, W, H, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  }
  initTown(town) {
    const gl = this.gl, k = packTown(town); this.nh = town.length; this.ns = k.ns;
    this.houseV = this.strokeVao(k.S);
    this.solidV = this.vao([[0, 3], [1, 3], [2, 3], [3, 2]], k.T, 44); this.nt = k.nt * 3;
    this.houseTex = GLX.tex(gl, 5, 128, gl.RGBA32F, gl.RGBA, gl.FLOAT, null); this.houseData = new Float32Array(5 * 128 * 4);
  }
  initTrees() {
    const gl = this.gl, d = new Float32Array(TREE_ALL * 2 * TREES.length * 4);
    TREES.forEach((t, j) => t.strokes.forEach(([s, leaf], i) => { d.set([s.p[0], s.p[1], s.p[2], s.w, s.t[0], s.t[1], s.t[2], leaf], (j * TREE_ALL + i) * 8); }));
    this.treeS = GLX.tex(gl, TREE_ALL * 2, TREES.length, gl.RGBA32F, gl.RGBA, gl.FLOAT, d);
    this.treeI = GLX.tex(gl, 3, TREE_MAX, gl.RGBA32F, gl.RGBA, gl.FLOAT, null); this.treeData = new Float32Array(3 * TREE_MAX * 4);
  }
  initLand() {
    const A = 160, R = 120, v = [], rad = i => i === 0 ? 0 : .6 * Math.pow(7000, (i - 1) / (R - 1)) ;
    for (let i = 0; i <= R; i++) for (let j = 0; j < A; j++) { const a = j / A * TAU; v.push(Math.sin(a) * rad(i), Math.cos(a) * rad(i)); }
    const ix = []; for (let i = 0; i < R; i++) for (let j = 0; j < A; j++) { const a = i * A + j, b = i * A + (j + 1) % A, c = a + A, d = b + A; ix.push(a, c, b, b, c, d); }
    const gl = this.gl; this.landV = this.vao([[0, 2]], new Float32Array(v)); gl.bindVertexArray(this.landV); const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null); this.nl = ix.length;
  }
  resize() {
    const gl = this.gl, dpr = Math.min(window.devicePixelRatio || 1, 2), cw = Math.max(2, Math.round(innerWidth * dpr)), ch = Math.max(2, Math.round(innerHeight * dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    const cap = Math.min(1, Math.sqrt(2560 * 1440 / (cw * ch))), w = Math.max(2, Math.round(cw * cap * this.scale)), h = Math.max(2, Math.round(ch * cap * this.scale));
    if (w === this.w && h === this.h && this.samples === this.curS) return;
    this.w = w; this.h = h; this.curS = this.samples;
    for (const t of this.targets || []) gl.deleteTexture(t); for (const f of this.fbos || []) gl.deleteFramebuffer(f); for (const r of this.rbs || []) gl.deleteRenderbuffer(r);
    const T = (W, H) => GLX.tex(gl, W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR);
    this.col = T(w, h); this.aux = T(w, h); const bw = this.bw = Math.max(1, w >> 2), bh = this.bh = Math.max(1, h >> 2); this.b1 = T(bw, bh); this.b2 = T(bw, bh);
    const rb = fmt => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, fmt, w, h); return r; };
    this.rbs = [rb(gl.RGBA8), rb(gl.RGBA8), rb(gl.DEPTH_COMPONENT24)];
    this.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rbs[0]); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.RENDERBUFFER, this.rbs[1]); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.rbs[2]); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    this.r0 = this.fbo([this.col]); this.r1 = this.fbo([this.aux]); this.f1 = this.fbo([this.b1]); this.f2 = this.fbo([this.b2]);
    this.targets = [this.col, this.aux, this.b1, this.b2]; this.fbos = [this.ms, this.r0, this.r1, this.f1, this.f2];
  }
  matrices(cam) {
    const { eye, fwd } = cam, right = V.norm(V.cross(fwd, [0, 1, 0])), up = V.cross(right, fwd), th = Math.tan(cam.fov / 2), asp = this.w / this.h, sx = 1 / (th * asp), sy = 1 / th, n = .5, f = 7000, A = (f + n) / (f - n), B = -2 * f * n / (f - n);
    const rows = [[right, sx, cam.ox], [up, sy, cam.oy]].map(([a, s, o]) => { const v = [a[0] * s + fwd[0] * o, a[1] * s + fwd[1] * o, a[2] * s + fwd[2] * o]; return [...v, -V.dot(v, eye)]; });
    const e = -V.dot(fwd, eye); rows.push([fwd[0] * A, fwd[1] * A, fwd[2] * A, e * A + B], [fwd[0], fwd[1], fwd[2], e]);
    const m = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) m[c * 4 + r] = rows[r][c];
    Object.assign(cam, { right, up, vp: m, th, asp, zA: A, zB: B });
  }
  sunMatrix(sun, focus, ext) {
    const f = V.mul(sun, -1), r = V.norm(V.cross(f, [0, 1, 0])), u = V.cross(r, f), tx = 2 * ext / SHADOW_SIZE; let a = V.dot(r, focus), b = V.dot(u, focus); a = Math.round(a / tx) * tx; b = Math.round(b / tx) * tx; const c = V.dot(f, focus), dz = 260;
    const rows = [[r[0] / ext, r[1] / ext, r[2] / ext, -a / ext], [u[0] / ext, u[1] / ext, u[2] / ext, -b / ext], [f[0] / dz, f[1] / dz, f[2] / dz, -c / dz], [0, 0, 0, 1]];
    const m = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) m[i * 4 + j] = rows[j][i]; return m;
  }
  use(pr, st) {
    const gl = this.gl, u = pr.u, c = st.cam; gl.useProgram(pr.p);
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, c.vp); if (u.uSM) gl.uniformMatrix4fv(u.uSM, false, this.sm); if (u.uEye) gl.uniform3fv(u.uEye, c.eye); if (u.uFwd) gl.uniform3fv(u.uFwd, c.fwd); if (u.uRight) gl.uniform3fv(u.uRight, c.right); if (u.uSun) gl.uniform3fv(u.uSun, st.sun);
    if (u.uView) gl.uniform4f(u.uView, this.w / 2, this.h / 2, this.h / 2 / c.th, st.time); if (u.uZ) gl.uniform2f(u.uZ, c.zA, c.zB); if (u.uShK) gl.uniform1f(u.uShK, 1 / st.shadowExt); if (u.uS) gl.uniform3fv(u.uS, st.seasons); if (u.uFront) gl.uniform4fv(u.uFront, st.front);
    if (u.uTopC) gl.uniform4f(u.uTopC, st.focus[0], st.focus[2], 150, st.plane); if (u.uWind) gl.uniform4fv(u.uWind, st.wind);
    const tx = (loc, unit, target, t) => { if (loc) { gl.uniform1i(loc, unit); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); } };
    tx(u.uShadow, 0, gl.TEXTURE_2D, st.shadowPass ? null : this.shadow); tx(u.uTop, 1, gl.TEXTURE_2D, this.top); tx(u.uBrush, 2, gl.TEXTURE_2D_ARRAY, this.brush); tx(u.uHouse, 3, gl.TEXTURE_2D, this.houseTex); tx(u.uBlocks, 4, gl.TEXTURE_2D, this.blockTex); tx(u.uTreeS, 5, gl.TEXTURE_2D, this.treeS); tx(u.uTreeI, 6, gl.TEXTURE_2D, this.treeI);
    return u;
  }
  upload(v, data, n) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, v.b); if (n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n); }
  strokes(v, n) { const gl = this.gl; if (n < 1) return; gl.bindVertexArray(v.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }

  // Which 16 x 16 patches of land strokes are in view, per level of detail.
  blocks(cam) {
    const d = this.blockData, [ex, ey, ez] = cam.eye; let n = 0; const M = this.landM || 100;
    const horiz = V.norm([cam.fwd[0], 0, cam.fwd[2]]), hw = Math.atan(cam.th * cam.asp * (1 + Math.abs(cam.ox))) + .12, lvl = 9;
    for (let l = 0; l < lvl; l++) {
      const s = .5 * Math.pow(2, l), R = M * s, b = s * 16, x0 = Math.floor((ex - R) / b), x1 = Math.floor((ex + R) / b), z0 = Math.floor((ez - R) / b), z1 = Math.floor((ez + R) / b);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const cx = (x + .5) * b - ex, cz = (z + .5) * b - ez, dist = Math.hypot(cx, cz), half = b * .71;
        if (dist - half > R || (l && dist + half < R * .42)) continue;
        if (dist > half * 1.3) { const a = Math.acos(clamp((cx * horiz[0] + cz * horiz[2]) / dist, -1, 1)); if (a - Math.asin(Math.min(1, half / dist)) > hw + Math.abs(cam.fwd[1]) * .5) continue; }
        if (n >= 2040) break; d.set([x, z, s, R], n * 4); n++;
      }
    }
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.blockTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 8, gl.RGBA, gl.FLOAT, d); return n;
  }

  // st: everything the simulation and director want on screen this frame (see main.js).
  draw(st) {
    const gl = this.gl, cam = st.cam; this.resize(); this.matrices(cam);
    this.sm = this.sunMatrix(st.sun, st.focus, st.shadowExt);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, this.houseTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 5, 128, gl.RGBA, gl.FLOAT, this.houseData);
    gl.bindTexture(gl.TEXTURE_2D, this.treeI); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 3, TREE_MAX, gl.RGBA, gl.FLOAT, this.treeData);
    const nb = this.blocks(cam);
    this.upload(this.dynV, this.dyn, st.nDyn * 16); this.upload(this.blobV, this.blobs, st.nBlobs * 8);
    if (st.printsDirty) this.upload(this.printV, this.prints, PRINT_MAX * 16);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    // top-down map
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.topF); gl.viewport(0, 0, TOP_SIZE, TOP_SIZE); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    this.use(this.pr.top, st); this.strokes(this.blobV, st.nBlobs); gl.disable(gl.BLEND);
    // shadows
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    st.shadowPass = true; gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowF); gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    this.use(this.pr.solidS, st); gl.bindVertexArray(this.solidV); gl.drawArrays(gl.TRIANGLES, 0, this.nt);
    this.use(this.pr.actorS, st); this.strokes(this.dynV, st.nDyn);
    let u = this.use(this.pr.treeS, st); gl.bindVertexArray(this.empty); gl.uniform2i(u.uTN, TREE_FAR, 0); if (st.nTrees) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, TREE_FAR * st.nTrees);
    gl.disable(gl.POLYGON_OFFSET_FILL); st.shadowPass = false;
    // the picture
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, this.w, this.h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.disable(gl.DEPTH_TEST); u = this.use(this.pr.sky, st); gl.uniform4f(u.uRay, cam.th * cam.asp, cam.th, cam.ox, cam.oy); gl.uniform3fv(u.uUp, cam.up); gl.bindVertexArray(this.skyV); gl.drawArrays(gl.TRIANGLE_STRIP, 0, this.nsky); gl.enable(gl.DEPTH_TEST);
    this.use(this.pr.solid, st); gl.bindVertexArray(this.solidV); gl.drawArrays(gl.TRIANGLES, 0, this.nt);
    this.use(this.pr.land, st); gl.bindVertexArray(this.landV); gl.drawElements(gl.TRIANGLES, this.nl, gl.UNSIGNED_INT, 0);
    this.use(this.pr.actor, st); this.strokes(this.houseV, this.ns); this.strokes(this.dynV, st.nDyn); this.strokes(this.printV, st.nPrints);
    u = this.use(this.pr.tree, st); gl.bindVertexArray(this.empty); if (st.nNear) { gl.uniform2i(u.uTN, TREE_ALL, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, TREE_ALL * st.nNear); } if (st.nTrees > st.nNear) { gl.uniform2i(u.uTN, TREE_FAR, st.nNear); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, TREE_FAR * (st.nTrees - st.nNear)); }
    this.use(this.pr.landS, st); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nb * 256);
    u = this.use(this.pr.skyS, st); const ns = 15000, nst = 2600; gl.uniform1i(u.uNSky, ns); gl.uniform3fv(u.uComet, st.comet); gl.uniform1f(u.uCometOn, st.cometOn); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ns + nst);
    u = this.use(this.pr.fall, st); gl.uniform4fv(u.uFallV, st.fallV); gl.uniform4fv(u.uFallC, st.fallC); gl.uniform4fv(u.uFallD, st.fallD); gl.uniform1f(u.uFallT, st.time); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, st.nFall);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); for (const [i, f] of [[0, this.r0], [1, this.r1]]) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    // glow
    const bl = this.pr.blur; gl.useProgram(bl.p); gl.bindVertexArray(this.quad); gl.viewport(0, 0, this.bw, this.bh); gl.uniform1i(bl.u.uA, 0); gl.uniform1i(bl.u.uB, 1);
    const pass = (src, dst, x, y, m) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.aux); gl.uniform4f(bl.u.uD, x, y, m, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    pass(this.col, this.f1, 2 / this.w, 2 / this.h, 1); for (const k of [1, 2.6]) { pass(this.b1, this.f2, k / this.bw, 0, 0); pass(this.b2, this.f1, 0, k / this.bh, 0); }
    // varnish and wall
    const cw = this.canvas.width, ch = this.canvas.height, F = this.pr.final; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); gl.useProgram(F.p);
    [[F.u.uCol, this.col], [F.u.uAux, this.aux], [F.u.uGlow, this.b1]].forEach(([l, t], i) => { gl.uniform1i(l, i); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.uniform4f(F.u.uRes, cw, ch, st.time, st.frame); gl.uniform4fv(F.u.uRect, st.rect); gl.uniform4f(F.u.uFr, st.frameW, st.crack, st.flash, st.night); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}
