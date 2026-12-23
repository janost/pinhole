// Draws one frame: shadows, the hands, the ground, the bands of time in the sky, and what the lens does to it all.
import { GL, camera, dot, max, min, round, TAU } from './gl.js';
import * as S from './shaders.js';

const SH = 2048, rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
export const colour = rgb, lin = h => rgb(h).map(c => c * c);
// ground, ink, accent, nail
const PAINT = [['#ff5a48', '#ffe8c4', '#2c1a7a', '#ffc928'], ['#0f9fa6', '#f4fff2', '#ff6d5e', '#ffd34a'], ['#2f35d8', '#ffb0e2', '#ffd83e', '#ff3f86'], ['#ffae0c', '#7c1a7e', '#0aa39c', '#fff6df'], ['#ff86c0', '#33208f', '#00bfa5', '#ffe03d'], ['#fff0d2', '#e2352c', '#1a45bf', '#ffab00'], ['#7b3ff2', '#b9ffd6', '#ff7c30', '#fff05a'], ['#15a866', '#fff3a0', '#e0338a', '#ff8a3a']].flat().flatMap(rgb);

export class Render {
  constructor(canvas) {
    const G = this.G = new GL(canvas), gl = G.gl; this.canvas = canvas; this.scale = .6; this.w = this.h = 0;
    this.P = { hand: G.program('hand', S.HAND_VS, S.HAND_FS), shade: G.program('shade', S.SHADOW_VS, S.SHADOW_FS), first: G.program('first', S.FIRST_VS, S.SHADOW_FS), ground: G.program('ground', S.GROUND_VS, S.GROUND_FS), wave: G.program('wave', S.fullscreen(0), S.WAVE_FS), sky: G.program('sky', S.fullscreen(1), S.SKY_FS), ao: G.program('ao', S.fullscreen(0), S.AO_FS), blur: G.program('blur', S.fullscreen(0), S.BLUR_FS), down: G.program('down', S.fullscreen(0), S.DOWN_FS), up: G.program('up', S.fullscreen(0), S.UP_FS), final: G.program('final', S.fullscreen(0), S.FINAL_FS) };
    this.shadowTex = G.tex(SH, SH, 'DEPTH_COMPONENT24', gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); this.shadowFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0); gl.drawBuffers([gl.NONE]);
    // the ground is a sheet, finer near the camera
    const nx = 120, nz = 150, v = [], ix = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) v.push(i / nx * 2 - 1, (j / nz) ** 1.6); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
    this.sheet = gl.createVertexArray(); gl.bindVertexArray(this.sheet); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null); this.sheetN = ix.length;
    this.cells = G.tex(16, 64, 'RGBA32F', gl.NEAREST, gl.REPEAT); this.fresh = true; this.lastCam = null;
  }
  setCells(data) { const gl = this.G.gl; gl.bindTexture(gl.TEXTURE_2D, this.cells); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 16, 64, gl.RGBA, gl.FLOAT, data); }
  resize(W, H) {
    const w = max(2, round(W * this.scale)), h = max(2, round(H * this.scale)); if (w === this.w && h === this.h && this.canvas.width === round(W)) return; const G = this.G, gl = G.gl; this.w = w; this.h = h; this.canvas.width = round(W); this.canvas.height = round(H);
    for (const k of ['scene', 'aoA', 'aoB']) G.drop(this[k]); for (const b of this.bloom || []) G.drop(b);
    for (const r of [this.msC, this.msD]) if (r) gl.deleteRenderbuffer(r); if (this.ms) gl.deleteFramebuffer(this.ms); if (this.depth) gl.deleteTexture(this.depth); if (this.depthFb) gl.deleteFramebuffer(this.depthFb);
    this.scene = G.target(w, h, 'R11F_G11F_B10F'); this.depth = G.tex(w, h, 'DEPTH_COMPONENT24', gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depth, 0);
    const n = G.samples; this.ms = gl.createFramebuffer(); this.msC = gl.createRenderbuffer(); this.msD = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.msC); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.R11F_G11F_B10F, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, this.msD); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.msC); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.msD);
    // The bands move at their own resolution, so that they travel the same distance on every screen.
    const k = min(420, 900 * H / W), ww = round(k * W / H), wh = round(k); if (!this.waveA || this.waveA.w !== ww || this.waveA.h !== wh) { G.drop(this.waveA); G.drop(this.waveB); this.waveA = G.target(ww, wh, 'R16F'); this.waveB = G.target(ww, wh, 'R16F'); this.fresh = true; }
    this.aoA = G.target(w >> 1, h >> 1, 'R8'); this.aoB = G.target(w >> 1, h >> 1, 'R8'); this.bloom = []; for (let i = 0, a = w, b = h; i < 5; i++) { a = max(2, a >> 1); b = max(2, b >> 1); this.bloom.push(G.target(a, b, 'R11F_G11F_B10F')); }
  }
  /** `L` is the look of the scene: lights, colours and how far everything is bent. */
  frame(cam, hands, L, dt, time) {
    const G = this.G, gl = G.gl, P = this.P; hands.upload();
    const base = { uBones: hands.boneTex, uScale: hands.scale, uTime: time };
    // shadows
    const s = L.shadow, sc = camera([s.at[0] + L.sun[0] * 50, s.at[1] + L.sun[1] * 50, s.at[2] + L.sun[2] * 50], s.at, .1, 1, 1, 100, 0, Math.abs(L.sun[1]) > .95 ? [0, 0, 1] : [0, 1, 0]), sm = this.sm = ortho(sc, s.r, s.deep || 40);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb); gl.viewport(0, 0, SH, SH); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE);
    if (s.k > 0) { G.use(P.shade, { ...base, uVP: sm }); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); hands.draw(true); gl.disable(gl.POLYGON_OFFSET_FILL); }
    // the scene
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, this.w, this.h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const light = { uVP: cam.vp, uSh: sm, uEye: cam.eye, uL: L.sun, uLc: L.key, uUp: L.up, uDown: L.down, uRim: L.rim, uBlood: L.blood, uSkyward: L.skyward || [0, 1, 0], uFog: L.fog, uFogK: L.fogK, uShade: s.k, uBox: L.box, tShadow: this.shadowTex, uRoll: L.roll || 0, uFall: L.fall || 0, uTime: time };
    gl.enable(gl.CULL_FACE); gl.colorMask(false, false, false, false); G.use(P.first, { ...base, uVP: cam.vp, uEye: cam.eye, uRoll: light.uRoll, uFall: light.uFall }); hands.draw(); gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
    G.use(P.hand, { ...base, ...light, uPal: PAINT, uDetail: L.detail, uGloss: L.gloss, uFlow: L.flow, uLift: L.lift, uPool: L.pool, uInk: L.ink }); hands.draw(false, r => G.set(P.hand, { uCentre: r.centre })); gl.disable(gl.CULL_FACE); gl.depthMask(true);
    if (L.ground) { G.use(P.ground, { ...light, uArea: L.ground.area, uSoil: L.ground.soil, tCells: this.cells }); gl.bindVertexArray(this.sheet); gl.drawElements(gl.TRIANGLES, this.sheetN, gl.UNSIGNED_SHORT, 0); }
    // depth out, bands forward, then the sky behind everything
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.scene.fb); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST); const old = this.lastCam || cam, asp = cam.w / cam.h, W = this.waveB, look = lookBack(cam, old, L.wavePull || 1), speed = (L.waveSpeed || 1) * .22 * dt; this.lastCam = cam;
    G.pass(P.wave, W, { tOld: this.waveA, tDepth: this.depth, uStep: [speed / asp, speed], uDt: dt, uSpin: Math.random() * TAU, uAsp: asp, uCut: 1, uNew: this.fresh ? 1 : 0, uLook: look });[this.waveA, this.waveB] = [this.waveB, this.waveA]; if (this.fresh) this.born = time; this.fresh = false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, this.w, this.h); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
    G.use(P.sky, { tWave: this.waveA, uSky: L.sky, uHigh: L.high, uLow: L.low, uBands: L.bands, uRate: L.rate, uDrift: L.drift, uTime: time, uFade: L.bandFade, uX: cam.x, uY: cam.y, uZ: cam.z, uTan: [cam.w, cam.h], uSun: L.sunAt || L.sun, uSunC: L.sunC, uAsp: asp, uAge: time - this.born, uGlow: L.halo }); gl.bindVertexArray(G.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.scene.fb); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); gl.disable(gl.DEPTH_TEST);
    // corners, glow, lens
    G.pass(P.ao, this.aoA, { tDepth: this.depth, uPx: [1 / this.w, 1 / this.h], uTan: [cam.w, cam.h], uNF: [cam.near, cam.far], uRad: L.aoR || .12 }); G.pass(P.blur, this.aoB, { tIn: this.aoA, tDepth: this.depth, uPx: [1 / this.aoA.w, 1 / this.aoA.h] });
    let from = this.scene; this.bloom.forEach((b, i) => { G.pass(P.down, b, { tIn: from, uPx: [.5 / b.w, .5 / b.h], uKnee: i ? 0 : L.knee || 1 }); from = b; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = 4; i > 0; i--) G.pass(P.up, this.bloom[i - 1], { tIn: this.bloom[i], uPx: [1 / this.bloom[i].w, 1 / this.bloom[i].h] }); gl.disable(gl.BLEND);
    G.pass(P.final, null, { tScene: this.scene, tAO: this.aoB, tBloom: this.bloom[0], uTime: time, uTrip: L.trip, uAsp: asp, uBloom: L.bloom, uVig: L.vignette, uAOk: L.ao, uAOc: L.aoC || [.1, .05, .12], uExp: L.exposure, uSat: L.sat, uFlash: L.flash || 0, uFlashC: L.flashC || [1, 1, 1], uDim: L.dim || 0, uGrain: .022 });
  }
}
/** The sun's view of a ball of radius r round what the camera `c` looks at from 50 away. No perspective. */
function ortho(c, r, deep) { const v = new Float32Array(16), rows = [[c.x, 1 / r], [c.y, 1 / r], [c.z, -1 / deep]]; rows.forEach(([a, k], i) => { for (let j = 0; j < 3; j++) v[j * 4 + i] = a[j] * k; v[12 + i] = -dot(a, c.eye) * k; }); v[14] -= 50 / deep; v[15] = 1; return v; }
/** Takes a direction seen by camera a to where camera b saw it. `pull` above 1 pushes the bands outwards, as if flying into them. */
function lookBack(a, b, pull) { const m = new Float32Array(9), A = [a.x, a.y, a.z], B = [b.x, b.y, b.z]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[j * 3 + i] = dot(B[i], A[j]) * (j < 2 ? a.h : 1) / (i < 2 ? b.h * pull : 1); return m; }
