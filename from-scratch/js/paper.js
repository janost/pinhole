// The sheet: draws scratches, footprints and crumbs with WebGL2.
import * as S from './shaders.js';

export const STEPS_WIDE = 2048, STEPS_HIGH = 2048;
const LINE = 8, MOST = 60000;

export class Paper {
  constructor(canvas) {
    const g = this.g = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!g) throw new Error('no webgl2');
    this.canvas = canvas; this.parallel = g.getExtension('KHR_parallel_shader_compile');
    this.p = {}; for (const [k, v, f] of [['noise', S.quadVS, S.noiseFS], ['line', S.lineVS, S.lineFS], ['fill', S.fillVS, S.fillFS], ['glow', S.quadVS, S.glowFS], ['blur', S.quadVS, S.blurFS], ['sheet', S.quadVS, S.sheetFS], ['crumb', S.crumbVS, S.crumbFS]]) this.p[k] = this.program(v, f);
    this.lineBuf = g.createBuffer(); this.fillBuf = g.createBuffer(); this.crumbBuf = g.createBuffer(); this.nothing = g.createVertexArray(); this.lineArr = g.createVertexArray(); this.fillArr = g.createVertexArray(); this.crumbArr = g.createVertexArray();
    g.bindVertexArray(this.lineArr); g.bindBuffer(g.ARRAY_BUFFER, this.lineBuf); g.bufferData(g.ARRAY_BUFFER, MOST * LINE * 4, g.DYNAMIC_DRAW); for (const k of [0, 1]) { g.enableVertexAttribArray(k); g.vertexAttribDivisor(k, 1); }
    g.bindVertexArray(this.fillArr); g.bindBuffer(g.ARRAY_BUFFER, this.fillBuf); g.bufferData(g.ARRAY_BUFFER, 4 << 17, g.DYNAMIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.bindVertexArray(this.crumbArr); g.bindBuffer(g.ARRAY_BUFFER, this.crumbBuf); g.bufferData(g.ARRAY_BUFFER, 700 * 32, g.DYNAMIC_DRAW); for (const k of [0, 1]) { g.enableVertexAttribArray(k); g.vertexAttribDivisor(k, 1); g.vertexAttribPointer(k, 4, g.FLOAT, false, 32, 16 * k); }
    g.bindVertexArray(null);
    this.steps = this.texture(g.RG8, STEPS_WIDE, STEPS_HIGH, g.RG, g.LINEAR_MIPMAP_LINEAR, g.REPEAT, true);
    this.ready = false; this.w = this.h = 0;
  }
  program(v, f) { const g = this.g, p = g.createProgram(); p.parts = [v, f].map((s, i) => { const q = g.createShader(i ? g.FRAGMENT_SHADER : g.VERTEX_SHADER); g.shaderSource(q, s); g.compileShader(q); g.attachShader(p, q); return q; }); g.linkProgram(p); return { p, u: null }; }
  // True once every shader is there. Asks without waiting where the browser can.
  compiled() {
    const g = this.g; if (this.ready) return true; const all = Object.values(this.p);
    if (this.parallel && !all.every(q => g.getProgramParameter(q.p, this.parallel.COMPLETION_STATUS_KHR))) return false;
    for (const [k, q] of Object.entries(this.p)) { if (!g.getProgramParameter(q.p, g.LINK_STATUS)) { if (g.isContextLost()) return false; throw new Error(k + ': ' + (q.p.parts.map(s => g.getShaderInfoLog(s)).join('') || g.getProgramInfoLog(q.p))); } q.u = {}; const n = g.getProgramParameter(q.p, g.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = g.getActiveUniform(q.p, i); q.u[a.name] = g.getUniformLocation(q.p, a.name); } }
    this.noise = this.texture(g.RGBA8, 512, 512, g.RGBA, g.LINEAR, g.REPEAT); const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.noise, 0); g.viewport(0, 0, 512, 512); g.useProgram(this.p.noise.p); g.bindVertexArray(this.nothing); g.drawArrays(g.TRIANGLES, 0, 3); g.deleteFramebuffer(f);
    return this.ready = true;
  }
  texture(form, w, h, from, filter, wrap, mips) { const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, form, w, h); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, filter); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, wrap); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, wrap); return t; }
  target(w, h, old, stencil) {
    const g = this.g; if (old) { g.deleteTexture(old.t); g.deleteFramebuffer(old.f); if (old.s) g.deleteRenderbuffer(old.s); }
    const t = this.texture(g.RGBA8, w, h, g.RGBA, g.LINEAR, g.CLAMP_TO_EDGE), f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); let s = null;
    if (stencil) { s = g.createRenderbuffer(); g.bindRenderbuffer(g.RENDERBUFFER, s); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH24_STENCIL8, w, h); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_STENCIL_ATTACHMENT, g.RENDERBUFFER, s); }
    return { t, f, s, w, h };
  }
  resize(w, h) {
    if (w === this.w && h === this.h) return; this.w = this.canvas.width = w; this.h = this.canvas.height = h; const q = n => [Math.max(1, Math.ceil(w / n)), Math.max(1, Math.ceil(h / n))];
    this.mask = this.target(w, h, this.mask, true); this.g1 = this.target(...q(4), this.g1); this.g2 = this.target(...q(4), this.g2); this.g3 = this.target(...q(16), this.g3); this.g4 = this.target(...q(16), this.g4);
  }
  bind(k, unit, t) { const g = this.g; g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(this.now.u[k], unit); }
  use(k) { this.now = this.p[k]; this.g.useProgram(this.now.p); return this.now.u; }

  // The scratches. `runs` says in which order: { from, to } are lines, { fill, count } is an outline that hides what was before.
  scratches(lines, count, runs, fills, fillCount) {
    const g = this.g; count = Math.min(count, MOST); g.bindFramebuffer(g.FRAMEBUFFER, this.mask.f); g.viewport(0, 0, this.w, this.h); g.clearColor(0, 0, 0, 1); g.clearStencil(0); g.clear(g.COLOR_BUFFER_BIT | g.STENCIL_BUFFER_BIT);
    g.bindBuffer(g.ARRAY_BUFFER, this.lineBuf); if (count) g.bufferSubData(g.ARRAY_BUFFER, 0, lines, 0, count * LINE); g.bindBuffer(g.ARRAY_BUFFER, this.fillBuf); if (fillCount) g.bufferSubData(g.ARRAY_BUFFER, 0, fills, 0, fillCount * 2);
    g.enable(g.BLEND);
    for (const r of runs) {
      if (r.fill !== undefined) {
        if (r.fill + r.count > fillCount || !r.count) continue; const u = this.use('fill'); g.uniform2f(u.size, this.w, this.h); g.bindVertexArray(this.fillArr); g.blendEquation(g.FUNC_ADD); g.blendFunc(g.ONE, g.ZERO);
        g.enable(g.STENCIL_TEST); g.colorMask(false, false, false, false); g.stencilFunc(g.ALWAYS, 0, 255); g.stencilOpSeparate(g.FRONT, g.KEEP, g.KEEP, g.INCR_WRAP); g.stencilOpSeparate(g.BACK, g.KEEP, g.KEEP, g.DECR_WRAP); g.drawArrays(g.TRIANGLES, r.fill, r.count);
        g.colorMask(true, true, true, true); g.stencilFunc(g.NOTEQUAL, 0, 255); g.stencilOp(g.ZERO, g.ZERO, g.ZERO); g.drawArrays(g.TRIANGLES, r.fill, r.count); g.disable(g.STENCIL_TEST);
      } else {
        const n = Math.min(r.to, count) - r.from; if (n <= 0) continue; const u = this.use('line'); g.uniform2f(u.size, this.w, this.h); this.bind('noise', 0, this.noise); g.bindVertexArray(this.lineArr); g.bindBuffer(g.ARRAY_BUFFER, this.lineBuf); g.vertexAttribPointer(0, 4, g.FLOAT, false, 32, r.from * 32); g.vertexAttribPointer(1, 4, g.FLOAT, false, 32, r.from * 32 + 16);
        g.blendEquation(g.MAX); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n);
      }
    }
    g.blendEquation(g.FUNC_ADD); g.disable(g.BLEND);
  }
  // One ring of footprints. When a ring is done the small copies are renewed, for the deep where many rings share a pixel.
  footprints(row, data, done) { const g = this.g; g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.steps); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texSubImage2D(g.TEXTURE_2D, 0, 0, row % STEPS_HIGH, STEPS_WIDE, 1, g.RG, g.UNSIGNED_BYTE, data); if (done) g.generateMipmap(g.TEXTURE_2D); }

  world(u, o) { const g = this.g; this.bind('mask', 0, this.mask.t); this.bind('noise', 1, this.noise); this.bind('steps', 2, this.steps); g.uniform2f(u.size, this.w, this.h); g.uniform2f(u.light, ...o.light); g.uniform4f(u.globe, ...o.globe); g.uniform3f(u.layers, ...o.layers); g.uniform1f(u.time, o.time); g.uniform1f(u.dpr, o.dpr); if (u.drawn) g.uniform1f(u.drawn, o.drawn); if (u.lit) g.uniform1f(u.lit, o.lit); }
  show(o, crumbs, n) {
    const g = this.g, pass = to => { g.bindFramebuffer(g.FRAMEBUFFER, to ? to.f : null); g.viewport(0, 0, to ? to.w : this.w, to ? to.h : this.h); }, draw = () => g.drawArrays(g.TRIANGLES, 0, 3); g.bindVertexArray(this.nothing);
    let u = this.use('glow'); this.world(u, o); g.uniform1f(u.scale, 4); pass(this.g1); draw();
    u = this.use('blur'); const blur = (a, b, x, y) => { this.bind('from', 0, a.t); g.uniform2f(u.dir, x / b.w, y / b.h); pass(b); draw(); };
    blur(this.g1, this.g2, 1, 0); blur(this.g2, this.g1, 0, 1); blur(this.g1, this.g3, .6, 0); blur(this.g3, this.g4, 0, 1); blur(this.g4, this.g3, 2, 0); blur(this.g3, this.g4, 0, 2);
    u = this.use('sheet'); this.world(u, o); this.bind('glow', 3, this.g1.t); this.bind('glow2', 4, this.g4.t); pass(null); draw();
    if (n) { u = this.use('crumb'); g.uniform2f(u.size, this.w, this.h); g.bindVertexArray(this.crumbArr); g.bindBuffer(g.ARRAY_BUFFER, this.crumbBuf); g.bufferSubData(g.ARRAY_BUFFER, 0, crumbs, 0, n * 8); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n); }
    g.bindVertexArray(null);
  }
}
