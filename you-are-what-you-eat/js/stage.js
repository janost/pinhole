// Draws a frame: instances sorted by shape, one shadow, the room, and the picture on top.
import { gl, program, use, set, ready, texture, target, into, quad, free } from './gl.js'; import * as S from './shaders.js';
import { DIETS } from './menu.js'; import { mmul, perspective, ortho, look, add, sub, norm, cross, clamp, min, max, hypot } from './math.js';
export const TOP = -2.02, BACK = .35, FRONT = 2.2;
const CAP = 3072, SHADOW = 1536;
const lin = h => [0, 2, 4].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
export const SKIES = Object.fromEntries(Object.entries(DIETS).map(([k, d]) => [k, d.sky.map(lin)]));
export async function unpack(url, onpart) {
  const r = await fetch(url); if (!r.ok) throw new Error('The larder is locked: ' + r.status);
  const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let o = 4 + n;
  const verts = new Uint8Array(b, o, info.verts * 16); o += info.verts * 16; const tris = new Uint8Array(b, o, info.tris * 2); o += info.tris * 2; o += (4 - o % 4) % 4;
  return { info, verts, tris, slots: new Float32Array(b, o, info.slots * 14) };
}
export class Stage {
  constructor(canvas, larder) {
    this.canvas = canvas; this.info = larder.info; this.quality = .62; this.names = Object.keys(larder.info.kinds); this.id = Object.fromEntries(this.names.map((n, i) => [n, i]));
    const P = this.P = { thing: program(S.THING_FS, S.THING_VS, S.ATTRIBS), shadow: program(S.SHADOW_FS, S.SHADOW_VS, S.ATTRIBS), ledge: program(S.LEDGE_FS, S.LEDGE_VS, ['aPos']), sky: program(S.SKY_FS), far: program(S.FAR_FS), ao: program(S.AO_FS), down: program(S.DOWN_FS), up: program(S.UP_FS), final: program(S.FINAL_FS) };
    this.starts = new Set(Object.values(this.info.kinds).flat().map(l => l[0]));
    this.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, larder.verts, gl.STATIC_DRAW);
    this.ib = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, larder.tris, gl.STATIC_DRAW);
    this.mesh = this.names.flatMap(n => { const l = this.info.kinds[n]; return [0, 1, 2].map(i => { const [v, t, c] = l[min(i, l.length - 1)], vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); const o = v * 16;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, true, 16, o); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_BYTE, 16, o + 6); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.BYTE, true, 16, o + 8); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.UNSIGNED_BYTE, true, 16, o + 12); return { vao, at: t * 2, n: c }; }); });
    this.empty = gl.createVertexArray();
    this.raw = new Float32Array(CAP * 12); this.sorted = new Float32Array(CAP * 12); this.bucket = new Uint16Array(CAP); this.count = 0; this.first = new Int32Array(this.mesh.length + 1); this.many = new Int32Array(this.mesh.length);
    this.inst = texture(1536, CAP * 3 / 1536, gl.RGBA32F, gl.RGBA, gl.FLOAT, { filter: gl.NEAREST });
    this.sun = target(null, texture(SHADOW, SHADOW, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT)); gl.bindTexture(gl.TEXTURE_2D, this.sun.depth.tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.drawBuffers([gl.NONE]);
    this.text = document.createElement('canvas');
    this.low = Object.fromEntries(this.names.map(n => { const [v, , c] = this.info.kinds[n][this.info.kinds[n].length - 1], d = new DataView(larder.verts.buffer, larder.verts.byteOffset), next = Math.min(v + 400, this.info.verts); let y = 0; for (let i = v; i < next; i++) { if (i > v + 3 && this.starts.has(i)) break; y = Math.min(y, d.getInt16(i * 16 + 2, true)); } return [n, y / 32767 * this.info.scale]; }));
    // The colour of each thing from across the room, packed into one number.
    this.dye = Object.fromEntries(this.names.map(n => { const [v] = this.info.kinds[n][this.info.kinds[n].length - 1], c = [0, 0, 0]; let k = 0; for (let i = v; i < min(v + 400, this.info.verts); i++) { if (i > v + 3 && this.starts.has(i)) break; k++; for (let j = 0; j < 3; j++) c[j] += (larder.verts[i * 16 + 12 + j] / 255) ** 2.2; } const q = c.map(x => Math.round(Math.sqrt(x / k) * 255)); return [n, q[0] * 65536 + q[1] * 256 + q[2] + 1]; }));
    this.ledge(TOP, BACK, FRONT);
  }
  get ready() { return Object.values(this.P).every(ready); }
  /** The slab: a flat top, a rounded front edge and a long front. */
  ledge(top, back, front) {
    this.box = [top, front, .09, 0]; const v = [], r = .09, X = 16, prof = [[top, back], [top, front - r]]; for (let i = 1; i <= 6; i++) { const a = i / 6 * Math.PI / 2; prof.push([top - r + Math.cos(a) * r, front - r + Math.sin(a) * r]); } prof.push([-14, front]);
    for (let i = 1; i < prof.length; i++) { const [a, b] = prof[i - 1], [c, d] = prof[i]; v.push(-X, a, b, -X, c, d, X, a, b, X, a, b, -X, c, d, X, c, d); }
    const b = gl.createBuffer(); this.slab = gl.createVertexArray(); gl.bindVertexArray(this.slab); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); this.slabN = v.length / 3; gl.bindVertexArray(null);
  }
  /** Carves a title and a remark into the front of it. On a tall screen they are bigger and take more lines. */
  write(big, small, tall) {
    const W = tall ? 1200 : 2048, H = tall ? 900 : 300, c = this.text.getContext('2d'); if (this.text.width !== W || !this.textTex) { this.text.width = W; this.text.height = H; if (this.textTex) gl.deleteTexture(this.textTex.tex); this.textTex = texture(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE); }
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; let y = 0;
    const lines = (s, font, size, rows, sp, lead) => {
      const measure = z => { c.font = font(z); c.letterSpacing = sp * z + 'px'; const out = ['']; for (const w of s.split(' ')) { const t = out.at(-1) ? out.at(-1) + ' ' + w : w; if (c.measureText(t).width > W - 40 && out.at(-1)) out.push(w); else out[out.length - 1] = t; } return out; };
      let l = measure(size); while ((l.length > rows || l.some(t => c.measureText(t).width > W - 20)) && size > 20) l = measure(size *= .95);
      for (const t of l) { y += size * lead; c.fillText(t, W / 2 + sp * size / 2, y); } };
    lines(big, z => `400 ${z}px Inscription, Georgia, serif`, 138, tall ? 3 : 1, .06, tall ? 1.02 : .98); y += tall ? 34 : 14; lines(small, z => `italic 400 ${z}px "Inscription Italic", Georgia, serif`, tall ? 96 : 92, tall ? 4 : 1, 0, tall ? 1.05 : 1.12);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.textTex.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.text); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }
  resize(w, h) {
    const q = this.quality, W = max(2, Math.round(w * q)), H = max(2, Math.round(h * q)); if (this.W === W && this.H === H && this.w === w) return; this.w = w; this.h = h; this.W = W; this.H = H;
    free(this.ms, this.res, this.ao, this.back, ...(this.bloom || []), ...(this.bloomUp || []), ...(this.trail || []));
    const F = gl.R11F_G11F_B10F, col = (w, h) => texture(w, h, F, gl.RGB, gl.HALF_FLOAT);
    const fb = gl.createFramebuffer(), rb = [gl.createRenderbuffer(), gl.createRenderbuffer()]; gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb[0]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, F, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb[0]);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb[1]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT24, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb[1]);
    this.ms = { fb, rb, w: W, h: H }; this.res = target(col(W, H), texture(W, H, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, { filter: gl.NEAREST }));
    const half = d => [max(1, W >> d), max(1, H >> d)]; this.ao = target(texture(...half(1), gl.R8, gl.RED, gl.UNSIGNED_BYTE)); this.back = target(texture(...half(1), gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE));
    this.bloom = [1, 2, 3, 4, 5].map(d => target(col(...half(d)))); this.trail = [0, 1].map(() => target(texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE))); this.trailOn = false; this.bloomUp = [1, 2, 3, 4].map(d => target(col(...half(d))));
  }
  begin(cam) {
    this.count = 0; this.cam = cam; const asp = this.w / this.h; this.V = look(cam.eye, cam.at, cam.up); this.VP = mmul(perspective(cam.th, asp, cam.near, cam.far), this.V); this.focal = this.H * .5 / cam.th;
    const f = norm(sub(cam.at, cam.eye)), r = norm(cross(f, cam.up || [0, 1, 0])), u = cross(r, f); this.f = f; this.r = r; this.u = u; this.tx = cam.th * asp; this.kx = hypot(1, this.tx); this.ky = hypot(1, cam.th);
  }
  /** One thing, somewhere. Things out of sight or too small to see are dropped here. He has twenty times the triangles of anything else, so he goes coarse sooner. */
  emit = (kind, p, q, s, hue = 0, lum = 1, seed = 0, dye) => {
    const c = this.cam, x = p[0] - c.eye[0], y = p[1] - c.eye[1], z = p[2] - c.eye[2], d = x * this.f[0] + y * this.f[1] + z * this.f[2], R = s * 1.35; if (d < -R) return;
    const a = Math.abs(x * this.r[0] + y * this.r[1] + z * this.r[2]), b = Math.abs(x * this.u[0] + y * this.u[1] + z * this.u[2]), m = c.margin ?? 1.2; if (a - d * this.tx > R * this.kx + m * s || b - d * c.th > R * this.ky + m * s) return;
    const px = s * this.focal / max(d - s, c.near), n = this.count; if (px < .7 || n >= CAP) return;
    const k = this.id[kind]; if (k === undefined) return; const him = kind === 'him', f = c.fine || 34; this.bucket[n] = k * 3 + (px > (him ? 150 : f) ? 0 : px > (him ? c.crowd || 20 : 11) ? 1 : 2); const w = this.raw, o = n * 12; w[o] = p[0]; w[o + 1] = p[1]; w[o + 2] = p[2]; w[o + 3] = s; w[o + 4] = q[0]; w[o + 5] = q[1]; w[o + 6] = q[2]; w[o + 7] = q[3]; w[o + 8] = dye ? clamp(1.02 - (px - 14) / 170, .30, .95) : hue; w[o + 9] = lum; w[o + 10] = seed; w[o + 11] = dye ? this.dye[dye] : 0; this.count = n + 1;
  };
  sort() {
    const { many, first, bucket, raw, sorted, count } = this; many.fill(0); for (let i = 0; i < count; i++) many[bucket[i]]++; first[0] = 0; for (let i = 0; i < many.length; i++) first[i + 1] = first[i] + many[i];
    const at = first.slice(); for (let i = 0; i < count; i++) sorted.set(raw.subarray(i * 12, i * 12 + 12), at[bucket[i]]++ * 12);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.inst.tex); const rows = Math.ceil(count * 3 / 1536); if (rows) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1536, rows, gl.RGBA, gl.FLOAT, sorted, 0);
  }
  things(P, coarser) {
    const loc = P.u.uBase.loc, dial = P.u.uDial, plate = P.u.uPlate, watch = this.id.watch, dish = this.id.plate; let last = -1;
    for (let i = this.many.length - 1; i >= 0; i--) if (this.many[i]) { // the larder is stored with him first, so whatever stands in front of him is drawn before him
      const k = i / 3 | 0, m = this.mesh[min(i + coarser, k * 3 + 2)]; if (dial && k !== last) { gl.uniform2f(dial.loc, 0, k === watch ? -.22 : 0); gl.uniform1f(plate.loc, k === dish ? 1 : 0); last = k; } gl.uniform1i(loc, this.first[i]); gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, m.at, this.many[i]); }
  }
  core(P, men) { const m = this.mesh[this.id.core * 3]; gl.bindVertexArray(m.vao); set(P, { uCore: 1, uCoreOn: 1 }); for (const c of men) { set(P, { uJaw: c.jaw, uHead: c.head, uBaseQ: c.q, uBaseP: [...c.p, c.s], uCoreCol: c.col }); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, m.at); } set(P, { uCore: 0, uCoreOn: 0 }); }
  /** f: light, men (dark cores), sky, fever and so on. */
  end(f) {
    const { P, cam } = this, L = f.light; this.sort(); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthFunc(gl.LEQUAL);
    const c = f.shadow, eye = add(c.at, L.key, c.r * 3), SM = mmul(ortho(c.r, c.r * .4, c.r * 6), look(eye, c.at)), common = { tInst: this.inst, uUnit: this.info.scale, uCore: 0, uTime: f.time };
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    if (L.shade) { into(this.sun, SHADOW, SHADOW); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); use(P.shadow, { ...common, uVP: SM }); this.things(P.shadow, f.coarse ? 2 : 1); this.core(P.shadow, f.men); gl.disable(gl.POLYGON_OFFSET_FILL); }
    // the paper behind him
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.empty); if (f.sky) { into(this.back); use(P.sky, { 'uC': f.sky.colours.flat(), uAspect: [max(1, this.w / this.h), max(1, this.h / this.w)], uTime: f.time, uWake: f.sky.wake, uComb: f.sky.comb }); quad(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.fb); gl.viewport(0, 0, this.W, this.H); gl.enable(gl.DEPTH_TEST); gl.clearColor(...f.fog.col, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const lit = { uVP: this.VP, uCam: cam.eye, uKey: L.key, uKeyCol: L.keyCol, uSky: L.sky, uGround: L.ground, uRimA: L.rimA, uRimB: L.rimB, uShadowM: SM, tShadow: this.sun.depth, uShade: L.shade ? 1 : 0, uFog: [f.fog.d, f.fog.from, c.r * .4, 0], uFogCol: f.fog.col, uTime: f.time, uFever: f.fever };
    use(P.thing, { ...common, ...lit, uClock: f.clock, uCoreOn: 0, uGlow: L.glow }); this.things(P.thing, 0); this.core(P.thing, f.men);
    if (f.ledge) { gl.bindVertexArray(this.slab); use(P.ledge, { ...lit, uBox: this.box, tText: this.textTex, uTextBox: f.ledge.box, uCarve: f.ledge.carve, uStoneA: f.ledge.a, uStoneB: f.ledge.b }); gl.drawArrays(gl.TRIANGLES, 0, this.slabN); }
    if (f.sky) { gl.bindVertexArray(this.empty); gl.depthMask(false); use(P.far, { tMap: this.back.tex, uGain: f.sky.gain }); quad(); gl.depthMask(true); }
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.empty);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.res.fb); gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    into(this.ao); use(P.ao, { tDepth: this.res.depth, uProj: [cam.near, cam.far, cam.th, this.w / this.h], uRadius: f.ao }); quad();
    let src = this.res.tex; this.bloom.forEach((b, i) => { into(b); use(P.down, { tMap: src, uPx: [.5 / src.w * (i ? 2 : 1.5), .5 / src.h * (i ? 2 : 1.5)], uCut: i ? 0 : 1.1 }); quad(); src = b.tex; });
    for (let i = 3; i >= 0; i--) { const b = this.bloomUp[i]; into(b); use(P.up, { tMap: src, tAdd: this.bloom[i].tex, uPx: [1 / src.w, 1 / src.h] }); quad(); src = b.tex; }
    const trail = f.trail > .02; if (trail && !this.trailOn) { into(this.trail[1]); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } this.trailOn = trail; into(trail ? this.trail[0] : null, this.w, this.h);
    use(P.final, { tScene: this.res.tex, tBloom: src, tAO: this.ao.tex, tTrail: this.trail[1].tex, uSize: [this.w, this.h], uFocus: f.focus, uTime: f.time, uFever: f.fever, uOld: f.old, uTrail: trail ? f.trail : 0, uFade: f.fade, uFadeCol: f.fadeCol || [0, 0, 0], uExposure: f.exposure, uBloomAmt: f.bloom }); quad();
    if (trail) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.trail[0].fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); this.trail.reverse(); }
  }
}
