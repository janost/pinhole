// Draws the house. The spiral has no first stair and no last one: every frame works out which stairs are between "too big to see"
// and "too small to see", and draws those.
import { TAU, PI, sin, cos, max, min, abs, floor, ceil, round, clamp, mix, mod, ramp, hash, camera, sees, norm, sub, cross, add, dot } from './gl.js';
import { SOURCES } from './shaders.js';
import { WORM_SOURCES, RINGS, ROUND } from './worm.js';
import { COSTUMES, dancer, stair } from './shapes.js';
import { pose } from './dance.js';
import { Ear, EAR_SOURCES } from './ear.js';
export const TWELFTH = 2 ** (-1 / 12);
const ROWS = [[.565, 3, .155], [.765, 3, .165], [.855, 3, .175], [.94, 4, .185]], LODS = 4, MOST = 1100, BULBS = 7;   // rows from the open edge of a pit: how far out, how many, how tall

export class House {
  constructor(G) {
    this.G = G; const gl = G.gl; this.P = {}; for (const [k, [v, f]] of Object.entries({ ...SOURCES, ...WORM_SOURCES, ...EAR_SOURCES })) this.P[k] = G.program(k, v, f);
    this.dancers = COSTUMES.map(c => [0, 1, 2, 3].map(l => { const b = dancer(c, l); return G.mesh(b.v, [3, 3, 4], b.f, 4); }));
    this.set = [stair(0, 6, 8), stair(1, 9, 56), stair(2, 1, 6), stair(3, 5, 8), stair(1, 6, 22)].map(s => G.mesh(s.v, [3], s.f, 1)); this.quad = [[-1, -1, 1, -1, -1, 1, 1, 1], [0, 1, 2, 2, 1, 3]]; this.bulb = G.mesh(this.quad[0], [2], this.quad[1], 2); this.square = G.mesh(this.quad[0], [2], this.quad[1]);
    const v = [], f = []; for (let i = 0; i < RINGS; i++) for (let j = 0; j <= ROUND; j++) v.push(i, j / ROUND); for (let i = 0; i < RINGS - 1; i++) for (let j = 0; j < ROUND; j++) { const a = i * (ROUND + 1) + j, b = a + ROUND + 1; f.push(a, a + 1, b, b, a + 1, b + 1); } this.tube = G.mesh(v, [2], f);
    const p = [], g = []; for (let r = 0; r < 7; r++) for (let i = 0; i < 20; i++) { const o = p.length / 4; for (let t = 0; t < 5; t++) for (const s of [-1, 1]) p.push(r, (i + r * .5) / 20, t / 4, s); for (let t = 0; t < 4; t++) { const a = o + t * 2; g.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } this.boa = G.mesh(p, [4], g);
    this.ear = new Ear(G); this.stairs = new Float32Array(160 * 4); this.lights = new Float32Array(160 * BULBS * 8); this.cast = new Float32Array(MOST * 16 * 2); this.path = G.tex(RINGS, 3, 'RGBA32F', gl.NEAREST);
    [this.stairBuf, this.lightBuf, this.castBuf] = [this.stairs, this.lights, this.cast].map(a => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a.byteLength, gl.DYNAMIC_DRAW); return b; });
    this.batches = Array.from({ length: 12 * LODS }, () => []);
  }
  /** Draws each mesh once, out of sight, a few a frame while the ear is on, so the first look inside does not stumble. Returns whether it is done. */
  warm(S, to) {
    const { G, P } = this, gl = G.gl, all = { uVP: new Float32Array(16), uPal: S.look.pal, uPath: this.path }, jobs = this.jobs ||= [...this.dancers.flat().map(m => ['dancer', m, this.castBuf]), ...this.set.map(m => ['set', m, this.stairBuf]), ['bulb', this.bulb, this.lightBuf], ['body', this.tube], ['boa', this.boa], ['head', this.square]];
    if (!jobs.length) return true; gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); gl.enable(gl.DEPTH_TEST); for (const [p, m, b] of jobs.splice(0, 2)) for (const blend of p === 'set' || p === 'dancer' ? [0, 1] : [0]) { if (blend) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.SRC_ALPHA); } G.use(P[p], all); G.draw(m, b); gl.disable(gl.BLEND); } gl.bindVertexArray(null); return false;
  }
  /** Which stairs, dancers and bulbs this frame needs. */
  muster(S) {
    const { cam, look } = S, sg = clamp(S.deep / .12, -1, 1), tower = .5 - .5 * sg, first = ceil(S.phi - 26), last = floor(S.phi + 84), F = 1 / cam.h, pose1 = this.one ||= new Float32Array(8); let n = 0, m = 0; for (const b of this.batches) b.length = 0;
    this.close = 0;
    for (let k = first; k <= last; k++) {
      const s = 2 ** (-(k - S.phi) / 12), a = k * TAU / 12 + S.spin, mid = a + TAU / 24, note = mod(k, 12), z = S.deep * s, on = min(1.3, S.loud[note] + S.touch(k)), c = [.75 * s * cos(mid), .75 * s * sin(mid), z + .1 * s]; if (n > 158 || !sees(cam, c, s * (.42 + .6 * abs(S.deep)))) continue;
      if (s > .30) this.close = n + 1; this.stairs.set([s, a, note, on], n++ * 4);
      const edge = (sg > 0 ? .5 : 1) * s;
      for (let j = 0; j < BULBS; j++) { const q = a + (j + .5) / BULBS * TAU / 12, chase = +(mod(j + k * BULBS - floor(S.beat * 2), 3) === 0); this.lights.set([edge * cos(q), edge * sin(q), z - .001 * s, .0115 * s, ...look.bulb, S.lit(k + j / BULBS) * (.35 + .65 * chase + on)], m++ * 8); }
      const seen = sees(cam, c, s * .4); if (!seen) continue;
      const far = Math.hypot(...sub(c, cam.eye)), px = .17 * s / far * F * S.h / 2; if (px < 3) continue; const lod = px > 100 ? 0 : px > 42 ? 1 : px > 17 ? 2 : 3, B = this.batches[note * LODS + lod];
      for (let r = 0; r < 4; r++) {
        const [rho, count, tall] = ROWS[r], R = mix(rho, 1.5 - rho, ramp(0, 1, tower)) * s;
        for (let j = 0; j < count; j++) {
          const id = k * 16 + r * 4 + j, q = a + (j + .5 + .0) / count * TAU / 12, p = pose(S, k + (j + .5) / count, r, j, note, on, hash(id), pose1);
          B.push(R * cos(q), R * sin(q), z, tall * s, q + PI / 2 - PI * tower + p.turn, p.lean, p.jump, p.stretch, p.legL, p.legR, p.armL, p.armR, p.flare, p.tilt, p.mouth, on);
        } } }
    this.n = n; this.m = m; let at = 0; this.runs = []; this.batches.forEach((b, i) => { const c = min(b.length / 16, MOST * 2 - at); if (c > 0) { this.cast.set(c * 16 === b.length ? b : b.slice(0, c * 16), at * 16); this.runs.push([i / LODS | 0, i % LODS, at, c]); at += c; } }); this.crowd = at;
    const gl = this.G.gl; for (const [b, a, c] of [[this.stairBuf, this.stairs, n * 4], [this.lightBuf, this.lights, m * 8], [this.castBuf, this.cast, at * 16]]) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a, 0, c); }
  }
  /** What every program needs to know about this frame. */
  common(S) {
    const { cam, look } = S, gl = this.G.gl; gl.bindTexture(gl.TEXTURE_2D, this.path); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RINGS, 3, gl.RGBA, gl.FLOAT, S.worm.path);
    return { uVP: cam.vp, uEye: cam.eye, uDeep: S.deep, uTwist: S.twist, uSwell: S.swell, uTime: S.time % 1000, uBeat: S.beat % 96, uKeyP: S.lamp, uLamp: S.lamp, uFillP: S.lamp2, uKey: look.key, uFill: look.fill, uFoot: look.foot, uSky: look.sky, uGround: look.ground, uGlow: look.glow, uHouse: look.house, uSolo: look.solo, uSheen: look.sheen, uUV: look.uv, uStyle: look.style, uPal: look.pal, uGloss: look.gloss, uFar: S.outside ? 0 : 1, uFold: .036, uRight: cam.x, uUp: cam.y, uPath: this.path, uCoat: S.worm.coat, uLoud: S.worm.loud };
  }
  start(to) { const gl = this.G.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); gl.viewport(0, 0, to.w, to.h); gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); }
  back(S, all, more) { const { G, P } = this, gl = G.gl, c = S.cam, v = c.vp, w = v[15]; gl.depthMask(false); G.use(P.back, all, { uX: c.x, uY: c.y, uZ: c.z, uWide: [c.w, c.h], uCentre: [v[12] / w, v[13] / w], ...more }); gl.bindVertexArray(G.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true); }
  head(S, all) { const h = S.worm.head; this.G.use(this.P.head, all, { uAt: h.at, uAx: h.x, uAy: h.y, uAz: h.z, uNeck: h.neck, uBack: S.cam.z, uR: h.r, uLook: h.look, uSing: h.sing, uLid: h.lid, uSmile: h.smile, uAwake: h.awake }); this.G.draw(this.square); }
  /** The ear from the outside, with the worm on it. */
  outside(S, to) {
    if (!this.ear.ready) { this.start(to); return; } const { G, P } = this, all = this.common(S), e = S.look; this.start(to); this.back(S, all, { uMode: 0, uTop: e.top, uLow: e.low, uDisc: e.disc });
    G.use(P.ear, all, { uTop: e.top, uLow: e.low, uDisc: e.disc, uDawn: e.dawn, uGuest: S.worm.head.at, uGuestR: S.worm.head.r * 1.6 }); G.draw(this.ear.mesh); G.use(P.body, all, { uPass: 0 }); G.draw(this.tube); G.use(P.boa, all); G.draw(this.boa); this.head(S, all); G.gl.bindVertexArray(null);
  }
  draw(S, to) {
    if (S.outside) return this.outside(S, to);
    const { G, P } = this, gl = G.gl, { look } = S; this.muster(S); const all = this.common(S); this.start(to);
    if (S.night) { this.head(S, all); gl.bindVertexArray(null); return; }                      // lights out: only the eyes
    if (S.deep < .35) this.back(S, all, { uMode: 1, uRays: ramp(.35, .0, S.deep), uRayA: look.rays[0], uRayB: look.rays[1] });
    const cast = (pass, worse) => { for (const [note, lod, at, c] of this.runs) { if (pass && lod === LODS - 1) continue; G.use(P.dancer, note === this.runs[0][0] ? all : null, { uNote: note, uPrint: COSTUMES[note].print, uPass: pass, uPlain: +(lod > 1 || pass > 0) }); G.draw(this.dancers[note][min(LODS - 1, lod + worse)], this.castBuf, at, c); } };
    const body = pass => { if (S.worm.on) { G.use(P.body, all, { uPass: pass }); G.draw(this.tube); } };
    if (look.gloss > .05) { cast(1, 1); body(1); }
    G.use(P.set, all); G.draw(this.set[1], this.stairBuf, 0, this.close); G.draw(this.set[4], this.stairBuf, this.close, this.n - this.close); for (const i of [2, 3]) G.draw(this.set[i], this.stairBuf, 0, this.n);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.SRC_ALPHA); G.draw(this.set[0], this.stairBuf, 0, this.n);
    gl.blendFunc(gl.ZERO, gl.SRC_COLOR); gl.depthMask(false); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); cast(2, 1); body(2); gl.disable(gl.STENCIL_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    cast(0, 0); body(0); if (S.worm.on) { G.use(P.boa, all); G.draw(this.boa); }
    G.use(P.bulb, all); G.draw(this.bulb, this.lightBuf, 0, this.m);
    if (S.worm.on) this.head(S, all);
    gl.bindVertexArray(null);
  }
}
