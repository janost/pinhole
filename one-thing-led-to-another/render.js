// Draws one frame of the chain at a given moment. Knows nothing about time, sound or input.
import { context, program, uniforms, bind, texture, target, vao } from './gl.js';
import * as S from './shaders.js';
import { domino, hex } from './geo.js';
import { W, T, height, tiles, forward, backward, box, LAST } from './chain.js';

// Scriabin gave every key a colour, and his colours only follow the spectrum if the keys go round in fifths. So do these.
// Order of n = 1, 2, 3 ...: F Bb Eb Ab Db Gb B E A D G C. Each: zenith, horizon, light, fill.
export const KEYS = [
  [0x24123c, 0xe0583c, 0xffb07c, 0x66465f], [0x2a1a4a, 0xe87f86, 0xffc2a8, 0x54405e], [0x272a5c, 0xc98fb4, 0xffd2c4, 0x4a4a70], [0x241f68, 0x9a7fdc, 0xf2ccff, 0x443f78],
  [0x171a66, 0x6a62dc, 0xd4c4ff, 0x36387a], [0x0d1a5c, 0x3f68dc, 0xc0d2ff, 0x2a3c78], [0x07245a, 0x2f8cd8, 0xd0ecff, 0x234a78], [0x083a5a, 0x5cc0dc, 0xfff2d8, 0x2c5c74],
  [0x083c40, 0x62c496, 0xfff4c0, 0x2e6258], [0x3a3a2c, 0xf0bd4c, 0xffe6a0, 0x5a5240], [0x4a2a20, 0xf2983a, 0xffd684, 0x5c4438], [0x3a1430, 0xec5a40, 0xffb87c, 0x755060],
].map(k => k.map(hex));
const mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [0, 1, 2].map(i => mix(a[i], b[i], t)), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lstep = (a, b, x) => step(Math.log(a), Math.log(b), Math.log(x));
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const NEAR = .06, FAR = 60000, NB = 12;

// The Sun is borrowed for a while, to stand next to No. 66, and then drifts back to the middle of its planets.
const sunAt = H => { const k = lstep(1.9e9, 1.4e10, H), g = (a, b) => -(a ** (1 - k) * b ** k); return [g(1.15e9, 7.48e10), g(1.75e9, 1.3015e11)]; };

export function createRenderer(canvas, world) {
  const gl = context(canvas); if (!gl) return null;
  const P = { noise: program(gl, S.FULL_VS, S.NOISE_FS, 'noise') };
  for (const [k, v, f] of [['world', S.FULL_VS, S.WORLD_FS], ['dom', S.DOM_VS, S.DOM_FS], ['domS', S.DOM_SH, S.NULL_FS], ['mesh', S.MESH_VS, S.MESH_FS], ['meshS', S.MESH_SH, S.NULL_FS], ['ball', S.BALL_VS, S.BALL_FS], ['pt', S.PT_VS, S.PT_FS], ['ptq', S.PTQ_VS, '#define QUAD\n' + S.PT_FS], ['drift', S.DRIFT_VS, S.PT_FS], ['puff', S.PUFF_VS, S.PUFF_FS], ['shaft', S.FULL_VS, S.SHAFT_FS], ['air', S.FULL_VS, S.AIR_FS], ['down', S.FULL_VS, S.DOWN_FS], ['up', S.FULL_VS, S.UP_FS], ['dof', S.FULL_VS, S.DOF_FS], ['out', S.FULL_VS, S.OUT_FS]]) P[k] = program(gl, v, f, k);
  for (const k in P) P[k].finish();

  const empty = gl.createVertexArray(), full = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const F16 = gl.packed ? [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT] : [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT];

  // noise
  const noise = texture(gl, 512, 512, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE); { const f = target(gl, noise); gl.viewport(0, 0, 512, 512); gl.useProgram(P.noise); full(); gl.deleteFramebuffer(f); gl.bindTexture(gl.TEXTURE_2D, noise); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.REPEAT); }

  // geometry
  const dom = domino(W, T), domInst = { data: new Float32Array(40 * 16), stride: 16, attrs: [[4, 4, 0], [5, 4, 4], [6, 4, 8], [7, 4, 12]], dynamic: true };
  const domVao = vao(gl, { data: dom.v, stride: 6, attrs: [[0, 3, 0], [1, 3, 3]] }, dom.i, domInst);
  const mv = (geo, inst, dynamic) => { const i = { data: inst, stride: 8, attrs: [[4, 4, 0], [5, 4, 4]], dynamic }; return { v: vao(gl, { data: geo.v, stride: 10, attrs: [[0, 3, 0], [1, 3, 3], [2, 4, 6]] }, geo.i, i), i }; };
  const batches = world.batches.map(b => ({ ...b, n: b.geo.n, vao: mv(b.geo, b.inst).v }));
  const planeInst = new Float32Array(3 * 8), plane = mv(world.plane, planeInst, true);
  const lights = world.lights.map(l => ({ ...l, vao: l.quad ? vao(gl, null, null, { data: l.data, stride: 12, attrs: [[0, 4, 0], [1, 4, 4], [2, 4, 8]] }) : vao(gl, { data: l.data, stride: 12, attrs: [[0, 4, 0], [1, 4, 4], [2, 4, 8]] }) }));
  const ballInst = { data: new Float32Array(16 * 12), stride: 12, attrs: [[4, 4, 0], [5, 4, 4], [6, 4, 8]], dynamic: true }, ballVao = vao(gl, null, null, ballInst);
  const SPAN = 9, ND = 5000, drift = (() => { const d = new Float32Array(ND * 8); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < ND; i++) { const u = r() * 2 - 1, a = r() * 6.2832, q = Math.sqrt(1 - u * u); d.set([q * Math.cos(a), u, q * Math.sin(a), r() * SPAN, r(), r(), r(), r()], i * 8); } return vao(gl, { data: d, stride: 8, attrs: [[0, 4, 0], [1, 4, 4]] }); })();
  const NP = 260, puffInst = { data: new Float32Array(NP * 8), stride: 8, attrs: [[0, 4, 0], [1, 4, 4]], dynamic: true }, puffVao = vao(gl, null, null, puffInst);

  // shadows: two maps side by side
  const small = Math.min(screen.width, screen.height) < 700, SM = small ? 1024 : 1536;
  const shTex = texture(gl, SM * 2, SM, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const shFbo = target(gl, null, shTex); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);

  let R = null;
  function size(w, h) { // render targets for a w x h picture
    if (R && R.w === w && R.h === h) return;
    if (R) { R.tex.forEach(t => gl.deleteTexture(t)); R.fbo.forEach(f => gl.deleteFramebuffer(f)); R.rb.forEach(r => gl.deleteRenderbuffer(r)); }
    const tex = [], fbo = [], T2 = (a, b, f = F16) => { const t = texture(gl, a, b, ...f); tex.push(t); const q = target(gl, t); fbo.push(q); return { t, f: q, w: a, h: b }; };
    const ms = gl.createFramebuffer(), cb = gl.createRenderbuffer(), db = gl.createRenderbuffer(), n = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, F16[0], gl.SAMPLES)?.[0] ?? 0); gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    gl.bindRenderbuffer(gl.RENDERBUFFER, cb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, F16[0], w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, cb);
    gl.bindRenderbuffer(gl.RENDERBUFFER, db); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, db); fbo.push(ms);
    const depth = texture(gl, w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST); tex.push(depth); const solid = T2(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, solid.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    const h2 = (a, k) => Math.max(1, Math.round(a / k)); R = { w, h, ms, depth, solid, img: T2(w, h), half: T2(h2(w, 2), h2(h, 2)), shaft: T2(h2(w, 3), h2(h, 3), [gl.R16F, gl.RED, gl.HALF_FLOAT]), bloom: [2, 4, 8, 16, 32, 64].map(k => T2(h2(w, k), h2(h, k))), bloomUp: [2, 4, 8, 16, 32].map(k => T2(h2(w, k), h2(h, k))), tex, fbo, rb: [cb, db] };
  }

  // v: { u, back, t, dt, eye, look, fov, zoom, w, h, shake, veil, held, blank, blankLean, frame }
  let frame = 0;
  function draw(v) {
    frame++; size(v.w, v.h);
    const cu = v.u + (v.zoom ?? 0), H = height(cu), S0 = 1 / H, n0 = Math.floor(v.u);
    const lo = Math.max(0, Math.floor(cu) - 13), hi = Math.min(LAST, Math.floor(cu) + 17);
    const boxes = v.back ? backward(v.u, H, lo, hi) : forward(v.u, H, lo, hi);
    if (v.rise) for (let i = 0; i < boxes.length; i++) if (boxes[i].lean) boxes[i] = box(boxes[i].n, boxes[i].lean * (1 - v.rise), H);
    if (v.blankLean && lo === 0) { const i = boxes.findIndex(b => b.n === 0); if (i >= 0) boxes[i] = box(0, v.blankLean, H); }
    if (v.blank > 0) boxes.push(box(LAST + 1, v.blankPush ?? 0, H));

    // key colour: turns over as each one lands
    const kf = v.key ?? v.u, ki = Math.floor(kf), kt = step(0, .5, kf - ki), k1 = KEYS[((ki - 1) % 12 + 12) % 12], k0 = KEYS[((ki - 2) % 12 + 12) % 12], K = v.back ? k1.map((c, i) => mix3(c, KEYS[(ki % 12 + 12) % 12][i], kf - ki)) : k1.map((c, i) => mix3(k0[i], c, kt));
    const space = lstep(6e4, 2.5e6, H), air = 1 - lstep(8e4, 1.2e6, H), glass = lstep(6e5, 1.1e7, H), deep = lstep(1e13, 1e16, H), end = lstep(2e25, 6e26, H);
    const litK = mix(1, mix(1.0, .17, deep), space), zen = K[0].map(c => c * .9), hor = K[1].map(c => c * mix(.86, 1, space)), lit = K[2].map(c => mix(c, 1, .35 * space * (1 - deep)) * litK), amb = K[3].map(c => c * mix(1.5, mix(.38, .20, deep), space));

    // camera
    const back = norm([v.eye[0] - v.look[0], v.eye[1] - v.look[1], v.eye[2] - v.look[2]]), right = norm(cross([0, 1, 0], back)), up = cross(back, right), ty = Math.tan(v.fov / 2), tx = ty * v.w / v.h;
    if (v.roll) { const c = Math.cos(v.roll), s = Math.sin(v.roll); for (let i = 0; i < 3; i++) { const a = right[i], b = up[i]; right[i] = a * c + b * s; up[i] = b * c - a * s; } }
    const view = new Float32Array([right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, -dot(right, v.eye), -dot(up, v.eye), -dot(back, v.eye), 1]);
    const proj = new Float32Array([1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, 0, 0, -(FAR + NEAR) / (FAR - NEAR), -1, 0, 0, -2 * FAR * NEAR / (FAR - NEAR), 0]), VP = mul(proj, view);

    // the light, and the lamp: lantern, then the Sun, then everything
    const sun = norm(v.sun ?? [-.62, .46, -.30]);
    let lamp = [0, 0, 0, 0], lampC = [1, .5, .17], lampS = 1; const flick = .9 + .1 * Math.sin(v.t * 11) * Math.sin(v.t * 7.3);
    if (H < 12) { lamp = [.48 * S0, .105 * S0, -.57 * S0, .95 * flick * (1 - lstep(4, 12, H))]; lampS = .20 * S0; }
    else if (H > 1e8 && H < 3e15) { const w = lstep(1.2e8, 9e8, H) * (1 - lstep(1e13, 4e14, H)), k = lstep(9e9, 6e10, H), g = sunAt(H); lamp = [g[0] * S0, mix(6.96e8, 1e10, k) * S0, g[1] * S0, 1.5 * w]; lampC = [1, .72, .42]; lampS = mix(3, 1.6, k); }
    else if (H > 1e19 && H < 3e23) { lamp = [-1.25e20 * S0, 5e19 * S0, -2.1e20 * S0, .9 * lstep(1e19, 3e20, H) * (1 - lstep(6e21, 2e23, H))]; lampC = [1, .72, .5]; lampS = 1.1; }
    else if (end > 0) { lamp = [0, .52, 0, 1.7 * end]; lampC = [.8, .62, 1]; lampS = .9; }

    const ortho = (c, r, d) => { const z = sun, x = norm(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0] / r, y[0] / r, -z[0] / d, 0, x[1] / r, y[1] / r, -z[1] / d, 0, x[2] / r, y[2] / r, -z[2] / d, 0, -dot(x, c) / r, -dot(y, c) / r, dot(z, c) / d, 1]); };
    const L0 = ortho([.7, .5, 0], 3.3, 16), L1 = ortho([4.5, 3, -2], 15, 60), bias = m => { const o = new Float32Array(m); for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) o[c * 4 + r] = m[c * 4 + r] * .5 + m[c * 4 + 3] * .5; return o; };

    // instances
    const dI = domInst.data, uBox = new Float32Array(NB * 12); let nd = 0;
    for (const b of boxes) { const [a, c] = tiles(b.n), o = nd++ * 16; dI.set([...b.c, b.h / 2, ...b.ax, a, ...b.ay, c, (b.n * .618) % 1, b.n > LAST ? v.blank : 1, 0, 0], o); }
    const near = boxes.filter(b => b.n <= LAST).sort((a, b) => Math.abs(a.n - cu - 1.5) - Math.abs(b.n - cu - 1.5)).slice(0, NB); near.forEach((b, i) => { const [a, c] = tiles(b.n); uBox.set([...b.c, b.h / 2, ...b.ax, a, ...b.ay, c], i * 12); });
    gl.bindBuffer(gl.ARRAY_BUFFER, domInst.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dI, 0, nd * 16);

    const kap = H / 6.371e6 * (H < 40 ? 0 : 1), hop = v.hop ?? 0;
    const U = { uEye: v.eye, uSun: sun, uZen: zen, uHor: hor, uLit: lit, uAmb: amb, uLamp: lamp, uLampC: lampC, uLampS: lampS, uGlow: .55 * lstep(12, 90, H) * (1 - lstep(1500, 9000, H)), uCam: new Float32Array([...right, ...up, ...back]), uTan: [tx, ty], uH: H, uU: cu, uTime: v.t, uKap: kap, uSpace: space, uGlass: glass, uAir: air, uPix: 2 * ty / v.h, uCloud: 1 - lstep(4e7, 4e8, H), uBeat: v.u - n0, uStars: 1 - end, uPip: mix(1, .8, end), uDeep: v.gas ?? mix(.10, .85, lstep(3e14, 3e17, H)) * (1 - .75 * lstep(3e19, 2e21, H)) * (1 - end), uDark: v.dark ?? 1, uSh0: bias(L0), uSh1: bias(L1), uBox, uVP: VP, uS: S0, uHop: [1.5, 0, hop, 1], uNF: [NEAR, FAR], uRes: [v.w, v.h], uFrame: frame % 64, uSpin: 0, uGain: 1, uPx: v.h / (2 * ty) };
    const use = (p, extra) => { gl.useProgram(p); uniforms(gl, p, U); if (extra) uniforms(gl, p, extra); bind(gl, p, 0, 'uNoise', noise); bind(gl, p, 1, 'uShadow', shTex); return p; };

    /* shadows */
    const live = batches.filter(b => H >= b.lo && H <= b.hi);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shFbo); gl.viewport(0, 0, SM * 2, SM); gl.colorMask(false, false, false, false); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    [L0, L1].forEach((L, i) => { gl.viewport(i * SM, 0, SM, SM); use(P.domS, { uVP: L }); gl.bindVertexArray(domVao); gl.drawElementsInstanced(gl.TRIANGLES, dom.n, gl.UNSIGNED_INT, 0, nd); use(P.meshS, { uVP: L }); for (const b of live) if (b.shade) { const s = b.inst[3] * S0; if (s < (i ? .12 : .02) || (i === 0 && b.count > 1500)) continue; gl.bindVertexArray(b.vao); gl.drawElementsInstanced(gl.TRIANGLES, b.n, gl.UNSIGNED_INT, 0, b.count); } });
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true);

    /* solid things */
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.ms); gl.viewport(0, 0, v.w, v.h); gl.clear(gl.DEPTH_BUFFER_BIT);
    use(P.dom); gl.bindVertexArray(domVao); gl.drawElementsInstanced(gl.TRIANGLES, dom.n, gl.UNSIGNED_INT, 0, nd);
    use(P.mesh); for (const b of live) { uniforms(gl, P.mesh, { uFade: Math.min(b.lo ? step(b.lo, b.lo * 1.7, H) : 1, 1 - step(b.hi * .55, b.hi, H)) }); gl.bindVertexArray(b.vao); gl.drawElementsInstanced(gl.TRIANGLES, b.n, gl.UNSIGNED_INT, 0, b.count); }
    if (H > 60 && H < 9e4) { for (let i = 0; i < 3; i++) { const a = v.t * .16 + i * 2.1, r = 7000 + i * 2600; planeInst.set([-1500 + r * Math.cos(a), 5200 + i * 1500, -5200 + r * Math.sin(a) * .6, 190, -a - Math.PI / 2, 0, 1, 0], i * 8); } gl.bindBuffer(gl.ARRAY_BUFFER, plane.i.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, planeInst); uniforms(gl, P.mesh, { uFade: 1 }); gl.bindVertexArray(plane.v); gl.drawElementsInstanced(gl.TRIANGLES, world.plane.n, gl.UNSIGNED_INT, 0, 3); }
    let nb = 0; for (let b of world.balls) { if (b[3] === 2) b = [...sunAt(H), ...b.slice(2)]; const r = b[2] * S0, d = Math.hypot(b[0], b[1]) * S0; if (r < .0015 || d > 160 || r > 60) continue; ballInst.data.set([b[0] * S0, r, b[1] * S0, r, b[3], b[4], b[5], b[6], b[7], b[8], b[9], 0], nb++ * 12); }
    if (nb && space > 0) { use(P.ball); gl.bindBuffer(gl.ARRAY_BUFFER, ballInst.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ballInst.data, 0, nb * 12); gl.bindVertexArray(ballVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nb); }
    use(P.world); full();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.solid.f); gl.blitFramebuffer(0, 0, v.w, v.h, 0, 0, v.w, v.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);

    /* air */
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); const fog = mix(.026, .010, space) * mix(.55, 1, lstep(.02, 2, H)) * (1 - .6 * end);
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.shaft.f); gl.viewport(0, 0, R.shaft.w, R.shaft.h); bind(gl, use(P.shaft), 2, 'uDepth', R.depth); full();
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.img.f); gl.viewport(0, 0, v.w, v.h); use(P.air, { uFog: fog }); bind(gl, P.air, 2, 'uDepth', R.depth); bind(gl, P.air, 3, 'uImg', R.solid.t); bind(gl, P.air, 4, 'uShaft', R.shaft.t); full();

    /* light */
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (v.puffs) { const n = v.puffs(puffInst.data, H, NP); if (n) { use(P.puff); bind(gl, P.puff, 2, 'uDepth', R.depth); gl.bindBuffer(gl.ARRAY_BUFFER, puffInst.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, puffInst.data, 0, n * 8); gl.bindVertexArray(puffVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); } }
    gl.blendFunc(gl.ONE, gl.ONE); for (const q of [P.ptq, P.pt]) { use(q, { uFogK: fog * .55 * Math.min(1, H / 4), uTint: [1, 1, 1] }); bind(gl, q, 2, 'uDepth', R.depth);
    for (const l of lights) { if (H < l.lo || H > l.hi || l.quad !== (q === P.ptq)) continue; const g = (l.lo ? step(l.lo, l.lo * 2.2, H) : 1) * (1 - step(l.hi * .35, l.hi, H)) * l.gain * (l.dusk ? U.uDark : 1) * (l.tag === 'web' ? 1 + .25 * (v.pulse ?? 0) : 1); uniforms(gl, q, { uKap: l.lo > 1e5 ? 0 : kap, uGain: g, uMin: l.min, uMaxPx: l.max * v.h / 900 }); gl.bindVertexArray(l.vao); l.quad ? gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, l.count) : gl.drawArrays(gl.POINTS, 0, l.count); } }
    use(P.drift, { uGain: mix(.5 - .36 * lstep(4, 60, H), 1.7, space) * (1 - end) * (v.drift ?? 1), uSpan: SPAN, uFogK: 0 }); bind(gl, P.drift, 2, 'uDepth', R.depth); gl.bindVertexArray(drift); gl.drawArrays(gl.POINTS, 0, ND); gl.disable(gl.BLEND);

    /* lens */
    const blur = v.h * .030 * (1 - lstep(.05, 30, H)) + (v.blur ?? 0), maxR = blur > .4 ? Math.min(v.h * .022, 26) : 0; let src = R.img.t;
    if (maxR) { gl.bindFramebuffer(gl.FRAMEBUFFER, R.half.f); gl.viewport(0, 0, R.half.w, R.half.h); use(P.dof, { uFocus: v.focus, uBlur: blur, uMaxR: maxR }); bind(gl, P.dof, 2, 'uDepth', R.depth); bind(gl, P.dof, 3, 'uImg', src); full(); }
    let s = src, sw = v.w, sh = v.h; R.bloom.forEach((b, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); use(P.down, { uTx: [1 / sw, 1 / sh], uKnee: i ? 0 : 1.15 }); bind(gl, P.down, 3, 'uImg', s); full(); s = b.t; sw = b.w; sh = b.h; });
    for (let i = R.bloomUp.length - 1; i >= 0; i--) { const b = R.bloomUp[i]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); use(P.up, { uTx: [1 / sw, 1 / sh], uAmt: .85 }); bind(gl, P.up, 3, 'uImg', s); full(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use(P.up, { uTx: [.5 / b.w, .5 / b.h], uAmt: .6 }); bind(gl, P.up, 3, 'uImg', R.bloom[i].t); full(); gl.disable(gl.BLEND); s = b.t; sw = b.w; sh = b.h; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); canvas.width !== v.w && (canvas.width = v.w); canvas.height !== v.h && (canvas.height = v.h); gl.viewport(0, 0, v.w, v.h);
    use(P.out, { uExp: v.exp ?? 1.12, uBl: .16, uVeil: v.veil ?? 0, uShake: v.shake ?? [0, 0], uFocus: v.focus, uBlur: blur, uMaxR: maxR }); bind(gl, P.out, 2, 'uDepth', R.depth); bind(gl, P.out, 3, 'uImg', src); bind(gl, P.out, 4, 'uBloom', s); bind(gl, P.out, 5, 'uSoft', maxR ? R.half.t : src); full();
    return { boxes, H, VP };
  }
  return { gl, draw };
}
