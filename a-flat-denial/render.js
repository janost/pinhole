// WebGL 2: shadow, normals, occlusion and bounce, the lit scene (multisampled), then bloom, focus and tone.
import * as S from './shaders.js';
import { rng } from './paper.js';

export const srgb = h => { h = h.split(' ')[0]; if (h.length === 4) h = h.replace(/\w/g, '$&$&'); const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); };
const PATTERNS = ['plain', 'stripes', 'dots', 'waves', 'hatch', 'bricks', 'windows', 'grain', 'chevron', 'veins', 'terrazzo', 'grid', 'stars', 'rings', 'gingham', 'scales'];

// Card stock, described in a string: '#colour [pattern #colour scale] [angN] [foil] [emiN] [lampN] [transN]'.
export class Stocks {
  constructor() { this.ids = new Map(); this.data = new Float32Array(256 * 16 * 4); this.dirty = true; this.get = this.get.bind(this); this.get.colour = srgb; }
  get(s) {
    let id = this.ids.get(s); if (id !== undefined) return id;
    id = this.ids.size; this.ids.set(s, id); this.dirty = true;
    const w = s.split(' '), a = srgb(w[0]), o = id * 16, d = this.data, num = (k, z) => { const m = w.find(x => x.startsWith(k) && x !== 'stars'); return m ? parseFloat(m.slice(k.length)) || 1 : z; };
    let pat = 0, b = a, sc = 1; if (PATTERNS.includes(w[1])) { pat = PATTERNS.indexOf(w[1]); b = srgb(w[2]); sc = +w[3]; }
    d.set([...a, pat, ...b, sc, 0, 0, 0, num('ang', 0) * Math.PI / 180, num('foil', 0), num('emi', 0), num('trans', .12), num('lamp', 0)], o);
    return id;
  }
}

const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[i * 4 + j] = a[j] * b[i * 4] + a[4 + j] * b[i * 4 + 1] + a[8 + j] * b[i * 4 + 2] + a[12 + j] * b[i * 4 + 3]; return o; },
  look(e, t, u) { const z = unit(e.map((v, i) => v - t[i])), x = unit(X(u, z)), y = X(z, x), d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -d(x, e), -d(y, e), -d(z, e), 1]); },
  persp(f, a, n, r) { const k = 1 / Math.tan(f / 2); return new Float32Array([k / a, 0, 0, 0, 0, k, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]); },
  ortho(r, n, f) { return new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); },
  inv(m) { // general inverse by cofactors
    const a = m, b = [], o = new Float32Array(16);
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = a;
    b[0] = a00 * a11 - a01 * a10; b[1] = a00 * a12 - a02 * a10; b[2] = a00 * a13 - a03 * a10; b[3] = a01 * a12 - a02 * a11; b[4] = a01 * a13 - a03 * a11; b[5] = a02 * a13 - a03 * a12;
    b[6] = a20 * a31 - a21 * a30; b[7] = a20 * a32 - a22 * a30; b[8] = a20 * a33 - a23 * a30; b[9] = a21 * a32 - a22 * a31; b[10] = a21 * a33 - a23 * a31; b[11] = a22 * a33 - a23 * a32;
    const d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]);
    return o.set([(a11 * b[11] - a12 * b[10] + a13 * b[9]) * d, (a02 * b[10] - a01 * b[11] - a03 * b[9]) * d, (a31 * b[5] - a32 * b[4] + a33 * b[3]) * d, (a22 * b[4] - a21 * b[5] - a23 * b[3]) * d, (a12 * b[8] - a10 * b[11] - a13 * b[7]) * d, (a00 * b[11] - a02 * b[8] + a03 * b[7]) * d, (a32 * b[2] - a30 * b[5] - a33 * b[1]) * d, (a20 * b[5] - a22 * b[2] + a23 * b[1]) * d, (a10 * b[10] - a11 * b[8] + a13 * b[6]) * d, (a01 * b[8] - a00 * b[10] - a03 * b[6]) * d, (a30 * b[4] - a31 * b[2] + a33 * b[0]) * d, (a21 * b[2] - a20 * b[4] - a23 * b[0]) * d, (a11 * b[7] - a10 * b[9] - a12 * b[6]) * d, (a00 * b[9] - a01 * b[7] + a02 * b[6]) * d, (a31 * b[1] - a30 * b[3] - a32 * b[0]) * d, (a20 * b[3] - a21 * b[1] + a22 * b[0]) * d]), o;
  },
};
const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export class Renderer {
  constructor(canvas, stocks) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw Error('WebGL 2 is not available');
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw Error('Float render targets are not available');
    this.canvas = canvas; this.stocks = stocks; this.small = Math.min(screen.width, screen.height) < 700;
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const P = (v, f) => this.program(v, f);
    this.p = {
      paper: P(S.paperVS, S.paperFS), comb: P(S.combVS, S.combFS), floor: P(S.floorVS, S.floorFS),
      paperD: P(S.paperVS, S.depthFS), combD: P(S.combVS, S.depthFS),
      paperN: P(S.paperVS, S.normalFS), combN: P(S.combVS, S.combNormalFS), floorN: P(S.floorVS, S.normalFS),
      ao: P(S.quadVS, S.aoFS), blur: P(S.quadVS, S.blurFS), down: P(S.quadVS, S.downFS), up: P(S.quadVS, S.upFS), post: P(S.quadVS, S.postFS),
    };
    this.empty = gl.createVertexArray();
    this.floorVA = this.vao([[0, 2, gl.FLOAT, false, 8, 0]], new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1].map(v => v * 900)));
    this.rows = 48; this.panels = new Float32Array(1024 * this.rows * 4);
    this.panelTex = this.texture(1024, this.rows, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST);
    this.stockTex = this.texture(256, 16, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST);
    this.fibre = this.fibres(); this.land = this.texture(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
    this.SH = this.small ? 1536 : 2560;
    this.shadowTex = this.texture(this.SH, this.SH, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
    this.shadowFB = this.fbo([], this.shadowTex);
    const smp = this.cmp = gl.createSampler(); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.samplerParameteri(smp, k, v);
    this.grids = new Map(); this.w = this.h = 0;
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); p[t] = h; }
    gl.linkProgram(p); return { p, u: null };
  }
  use(name) {
    const gl = this.gl, q = this.p[name];
    if (!q.u) {
      if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw Error(name + ': ' + gl.getProgramInfoLog(q.p) + gl.getAttachedShaders(q.p).map(s => gl.getShaderInfoLog(s)).join('\n'));
      q.u = {}; q.unit = {}; let unit = 0;
      gl.useProgram(q.p);
      for (let i = 0, n = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(q.p, i), k = a.name.replace('[0]', ''); q.u[k] = [gl.getUniformLocation(q.p, a.name), a.type, a.size]; if (a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_2D_SHADOW) { q.unit[k] = unit; gl.uniform1i(q.u[k][0], unit++); } }
    }
    gl.useProgram(q.p); this.cur = q; return this;
  }
  set(o) {
    const gl = this.gl;
    for (const k in o) {
      const e = this.cur.u[k]; if (!e) continue; const [l, t, n] = e, v = o[k];
      if (t === gl.SAMPLER_2D || t === gl.SAMPLER_2D_SHADOW) { const u = this.cur.unit[k]; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, v); gl.bindSampler(u, t === gl.SAMPLER_2D_SHADOW ? this.cmp : null); }
      else if (t === gl.FLOAT) n > 1 ? gl.uniform1fv(l, v) : gl.uniform1f(l, v);
      else if (t === gl.INT) gl.uniform1i(l, v);
      else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, v); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, v); else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, v);
      else if (t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(l, false, v);
    }
    return this;
  }
  texture(w, h, int, fmt, type, filter, data = null) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, int, w, h, 0, fmt, type, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  fbo(cols, depth) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); cols.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); if (!cols.length) { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); } return f; }
  vao(attrs, data, idx) {
    const gl = this.gl, va = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [l, n, t, nrm, st, off, int] of attrs) { gl.enableVertexAttribArray(l); int ? gl.vertexAttribIPointer(l, n, t, st, off) : gl.vertexAttribPointer(l, n, t, nrm, st, off); }
    if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); }
    gl.bindVertexArray(null); return va;
  }
  upload(rig) {
    const gl = this.gl, m = rig.mesh.done();
    rig.va = this.vao([[0, 3, gl.FLOAT, false, 32, 0], [1, 2, gl.FLOAT, false, 32, 12], [2, 4, gl.BYTE, true, 32, 20], [3, 4, gl.UNSIGNED_SHORT, false, 32, 24, true]], m.vertices, m.indices);
    rig.count = m.indices.length; rig.mesh = null;
  }
  grid(cells) { // one honeycomb leaf
    if (this.grids.has(cells)) return this.grids.get(cells);
    const nt = cells * 5, ns = 5, S = [.02, .3, .62, .85, .95, 1], v = [], ix = [];
    for (let i = 0; i <= nt; i++) for (let j = 0; j <= ns; j++) v.push(i / nt, S[j]);
    for (let i = 0; i < nt; i++) for (let j = 0; j < ns; j++) { const a = i * (ns + 1) + j, b = a + ns + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = { va: this.vao([[0, 2, this.gl.FLOAT, false, 8, 0]], new Float32Array(v), new Uint16Array(ix)), n: ix.length }; this.grids.set(cells, g); return g;
  }
  fibres() {
    const N = 512, h = new Float32Array(N * N), r = rng(11), c = new Float32Array(N * N);
    for (let o = 8, amp = .5; o <= 128; o *= 2, amp *= .62) { const g = Float32Array.from({ length: o * o }, r); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * o, v = y / N * o, i = u | 0, j = v | 0, a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (p, w) => g[(p % o) + (w % o) * o]; const n = (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; h[y * N + x] += (n - .5) * amp * .8; c[y * N + x] += (n - .5) * amp; } }
    for (let i = 0; i < 5200; i++) { let x = r() * N, y = r() * N, a = r() * 7; const l = 10 + r() * 46, k = (r() - .5) * .16, d = (r() - .35) * .5; for (let s = 0; s < l; s++) { x += Math.cos(a); y += Math.sin(a); a += k; const j = ((y | 0) & N - 1) * N + ((x | 0) & N - 1); h[j] += d * .5; c[j] += d * .12; } }
    const px = new Uint8Array(N * N * 4), at = (x, y) => h[(y & N - 1) * N + (x & N - 1)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, k = v => Math.max(0, Math.min(255, 127.5 + v * 127)); px[i * 4] = k((at(x - 1, y) - at(x + 1, y)) * .9); px[i * 4 + 1] = k((at(x, y - 1) - at(x, y + 1)) * .9); px[i * 4 + 2] = k(c[i]); px[i * 4 + 3] = 255; }
    const gl = this.gl, t = this.texture(N, N, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, px); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (this.aniso) gl.texParameteri(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  }
  async loadLand(url) {
    const img = await createImageBitmap(await (await fetch(url)).blob()), gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.land); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  }
  resize(w, h) {
    if (w === this.w && h === this.h) return; const gl = this.gl; this.w = this.canvas.width = w; this.h = this.canvas.height = h;
    for (const o of this.old || []) o[0].call(gl, o[1]); const old = this.old = [];
    const tex = (w, h, i, f, t, fl) => { const x = this.texture(Math.max(1, w), Math.max(1, h), i, f, t, fl); old.push([gl.deleteTexture, x]); return x; }, fb = (c, d) => { const f = this.fbo(c, d); old.push([gl.deleteFramebuffer, f]); return f; };
    const HF = [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR];
    this.depth = tex(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST); this.normal = tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST); this.preFB = fb([this.normal], this.depth);
    const aw = w + 1 >> 1, ah = h + 1 >> 1; this.aoA = tex(aw, ah, ...HF); this.aoB = tex(aw, ah, ...HF); this.aoFA = fb([this.aoA]); this.aoFB = fb([this.aoB]); this.aw = aw; this.ah = ah;
    this.hdr = tex(w, h, ...HF); this.hdrFB = fb([this.hdr]); gl.bindTexture(gl.TEXTURE_2D, this.hdr); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2);
    const samples = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)[0] || 0);
    const rb = (f, at) => { const r = gl.createRenderbuffer(); old.push([gl.deleteRenderbuffer, r]); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); };
    this.msFB = gl.createFramebuffer(); old.push([gl.deleteFramebuffer, this.msFB]); gl.bindFramebuffer(gl.FRAMEBUFFER, this.msFB); rb(gl.RGBA16F, gl.COLOR_ATTACHMENT0); rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
    this.mips = []; let mw = w, mh = h; for (let i = 0; i < 6; i++) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); const t = tex(mw, mh, ...HF); this.mips.push({ t, f: fb([t]), w: mw, h: mh }); }
    this.fresh = true;
  }
  target(f, w, h) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); }
  quad() { this.gl.bindVertexArray(this.empty); this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }

  // items: { rig, base, sim, combs } with combs already evaluated. env, cam and light come from main.
  draw({ items, panels, cam, env, light, floor, time, unit }) {
    const gl = this.gl;
    if (this.stocks.dirty) { gl.bindTexture(gl.TEXTURE_2D, this.stockTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 16, gl.RGBA, gl.FLOAT, this.stocks.data); this.stocks.dirty = false; }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.panelTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, Math.min(this.rows, Math.ceil(panels / 256)), gl.RGBA, gl.FLOAT, this.panels);
    const VP = M4.mul(M4.persp(cam.fov, this.w / this.h, cam.near, cam.far), M4.look(cam.eye, cam.at, [0, 1, 0])), IVP = M4.inv(VP);
    const up = Math.abs(light.dir[1]) > .95 ? [0, 0, 1] : [0, 1, 0], LVP = M4.mul(M4.ortho(light.r, -light.r * 4, light.r * 4), M4.look(light.at.map((v, i) => v + light.dir[i]), light.at, up));
    const papers = (name, u) => { this.use(name).set({ uPanels: this.panelTex, uStock: this.stockTex, ...u }); for (const it of items) { this.set({ uBase: it.base, uSim: it.sim }); gl.bindVertexArray(it.rig.va); gl.drawElements(gl.TRIANGLES, it.rig.count, gl.UNSIGNED_INT, 0); } };
    const combs = (name, u) => { this.use(name).set(u); for (const it of items) for (const c of it.combs) { if (c.psi < .02) continue; const g = this.grid(c.c.cells); this.set({ uSim: it.sim, uO: c.O, uD: c.D, uE: c.E, uF: c.F, uPsi: c.psi, uLen: c.c.len, uLeaves: c.c.leaves, uCells: c.c.cells, uProf: c.c.prof, uA: c.c.a, uB: c.c.b, uTrans: c.c.trans, uGlow: c.c.glow, uSpin: c.spin, uMode: c.c.mode, uLand: this.land, ...(u.uLN && { uLN: c.c.glow > .3 ? 0 : u.uLN }) }); gl.bindVertexArray(g.va); gl.drawElementsInstanced(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0, c.c.leaves); } };
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.colorMask(true, true, true, true);

    this.target(this.shadowFB, this.SH, this.SH); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    papers('paperD', { uVP: LVP }); combs('combD', { uVP: LVP }); gl.disable(gl.POLYGON_OFFSET_FILL);

    this.target(this.preFB, this.w, this.h); gl.clearColor(.5, 1, .5, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    papers('paperN', { uVP: VP }); combs('combN', { uVP: VP, uEye: cam.eye }); this.use('floorN').set({ uVP: VP, uSim: floor }); gl.bindVertexArray(this.floorVA); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.disable(gl.DEPTH_TEST);
    const NF = [cam.near, cam.far], res = [this.w, this.h];
    this.target(this.aoFA, this.aw, this.ah); this.use('ao').set({ uDepth: this.depth, uNormal: this.normal, uPrev: this.hdr, uIVP: IVP, uPVP: this.pvp || VP, uNF: NF, uRes: res, uEye: cam.eye, uRad: 3.2 * unit, uProj: .5 / Math.tan(cam.fov / 2), uBounce: this.fresh ? 0 : env.bounce }); this.quad();
    this.use('blur').set({ uDepth: this.depth, uNF: NF });
    this.target(this.aoFB, this.aw, this.ah); this.set({ uTex: this.aoA, uDir: [1 / this.aw, 0] }); this.quad();
    this.target(this.aoFA, this.aw, this.ah); this.set({ uTex: this.aoB, uDir: [0, 1 / this.ah] }); this.quad();

    gl.enable(gl.DEPTH_TEST); this.target(this.msFB, this.w, this.h); const bg = env.back.map((v, i) => v * (env.sun[i] * .66 + env.sky[i] * .8) * .72); gl.clearColor(...bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const LP = new Float32Array(32), LC = new Float32Array(24); env.lamps.slice(0, 8).forEach((l, i) => { LP.set([...l.p, l.r], i * 4); LC.set(l.c, i * 3); });
    const U = { uVP: VP, uEye: cam.eye, uSun: light.dir, uSunC: env.sun, uSky: env.sky, uGnd: env.gnd, uBack: env.back, uNight: env.night, uTime: time, uUnit: unit, uLVP: LVP, uShadow: this.shadowTex, uShadowD: this.shadowTex, uSoft: env.soft, uTexel: 1 / this.SH, uAO: this.aoA, uDepth: this.depth, uFibre: this.fibre, uRes: res, uNF: NF, uLP: LP, uLC: LC, uLN: Math.min(8, env.lamps.length), uMid0: cam.at };
    // Depth first, so that each pixel is lit once however many sheets are stacked behind it.
    gl.colorMask(false, false, false, false); papers('paperD', { uVP: VP }); combs('combD', { uVP: VP }); gl.colorMask(true, true, true, true); gl.depthMask(false);
    papers('paper', U); combs('comb', U); gl.depthMask(true); this.use('floor').set({ ...U, uSim: floor, uMid: [cam.at[0], floor[1], cam.at[2]], uPool: env.pool, uBg: bg }); gl.bindVertexArray(this.floorVA); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msFB); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.hdrFB); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.hdr); gl.generateMipmap(gl.TEXTURE_2D); this.pvp = VP; this.fresh = false;

    gl.disable(gl.DEPTH_TEST); this.use('down'); let src = this.hdr, sw = this.w, sh = this.h;
    this.mips.forEach((m, i) => { this.target(m.f, m.w, m.h); this.set({ uTex: src, uPx: [1 / sw, 1 / sh], uCut: i ? 0 : env.cut }); this.quad(); src = m.t; sw = m.w; sh = m.h; });
    this.use('up'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i], d = this.mips[i - 1]; this.target(d.f, d.w, d.h); this.set({ uTex: m.t, uPx: [1 / m.w, 1 / m.h], uK: .85 }); this.quad(); }
    gl.disable(gl.BLEND);
    this.target(null, this.w, this.h); this.use('post').set({ uTex: this.hdr, uDepth: this.depth, uBloom: this.mips[0].t, uNF: NF, uRes: res, uFocus: cam.focus, uLens: cam.lens, uExp: env.exp, uTime: time, uVig: env.vig }); this.quad();
  }
}
