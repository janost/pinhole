// Draws one frame from a description of the scene. Nothing here decides anything.
import { PI, TAU, sin, cos, min, max, norm, sub, add, mul, cross, persp, ortho, look, mmul, rng, mix, clamp } from './math.js';
import { setup, FULL_VS } from './gl.js';
import { profile, NP, S, MAXS, shatter, arcAt } from './jar.js';
import { N, sculpt } from './dragon.js';
import { borders, clouds } from './paint.js';
import { MAXF } from './fx.js';
import * as Z from './shaders.js';

const len2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], FLOOR = -2, PL = .74;
const invert = m => { const a = m, b = []; const s0 = a[0] * a[5] - a[4] * a[1], s1 = a[0] * a[6] - a[4] * a[2], s2 = a[0] * a[7] - a[4] * a[3], s3 = a[1] * a[6] - a[5] * a[2], s4 = a[1] * a[7] - a[5] * a[3], s5 = a[2] * a[7] - a[6] * a[3], c5 = a[10] * a[15] - a[14] * a[11], c4 = a[9] * a[15] - a[13] * a[11], c3 = a[9] * a[14] - a[13] * a[10], c2 = a[8] * a[15] - a[12] * a[11], c1 = a[8] * a[14] - a[12] * a[10], c0 = a[8] * a[13] - a[12] * a[9], d = 1 / (s0 * c5 - s1 * c4 + s2 * c3 + s3 * c2 - s4 * c1 + s5 * c0);
  return [(a[5] * c5 - a[6] * c4 + a[7] * c3) * d, (-a[1] * c5 + a[2] * c4 - a[3] * c3) * d, (a[13] * s5 - a[14] * s4 + a[15] * s3) * d, (-a[9] * s5 + a[10] * s4 - a[11] * s3) * d, (-a[4] * c5 + a[6] * c2 - a[7] * c1) * d, (a[0] * c5 - a[2] * c2 + a[3] * c1) * d, (-a[12] * s5 + a[14] * s2 - a[15] * s1) * d, (a[8] * s5 - a[10] * s2 + a[11] * s1) * d, (a[4] * c4 - a[5] * c2 + a[7] * c0) * d, (-a[0] * c4 + a[1] * c2 - a[3] * c0) * d, (a[12] * s4 - a[13] * s2 + a[15] * s0) * d, (-a[8] * s4 + a[9] * s2 - a[11] * s0) * d, (-a[4] * c3 + a[5] * c1 - a[6] * c0) * d, (a[0] * c3 - a[1] * c1 + a[2] * c0) * d, (-a[12] * s3 + a[13] * s1 - a[14] * s0) * d, (a[8] * s3 - a[9] * s1 + a[10] * s0) * d]; };

export async function studio(canvas, small) {
  const G = setup(canvas); if (!G) return null;
  const { gl, program, texture, target, buffer, mesh, full } = G, REP = gl.REPEAT, NEAR = gl.NEAREST;
  const P = { jar: program('jar', Z.JAR_VS, Z.JAR_FS), jarS: program('jar shadow', Z.JAR_VS, Z.JAR_SHADOW_FS), seam: program('seam', FULL_VS, Z.SEAM_FS), paint: program('paint', FULL_VS, Z.PAINT_FS), cloud: program('cloud', Z.CLOUD_VS, Z.CLOUD_FS), dab: program('dab', Z.DAB_VS, Z.DAB_FS),
    dragon: program('dragon', Z.DRAGON_VS, Z.DRAGON_FS), dragonF: program('dragon flat', '#define FLATTEN\n' + Z.DRAGON_VS, Z.DRAGON_FLAT_FS), dragonS: program('dragon shadow', Z.DRAGON_VS, Z.DRAGON_SHADOW_FS),
    room: program('room', Z.ROOM_VS, Z.ROOM_FS), plinth: program('plinth', Z.PLINTH_VS, Z.PLINTH_FS), plinthS: program('plinth shadow', Z.PLINTH_VS, Z.JAR_SHADOW_FS), sea: program('sea', Z.SEA_VS, Z.SEA_FS), puff: program('puff', Z.PUFF_VS, Z.PUFF_FS), streak: program('streak', Z.STREAK_VS, Z.STREAK_FS), pearl: program('pearl', Z.PEARL_VS, Z.PEARL_FS), down: program('down', FULL_VS, Z.DOWN_FS), up: program('up', FULL_VS, Z.UP_FS), post: program('post', FULL_VS, Z.POST_FS) };
  const pw = small ? 1536 : 2560, ph = small ? 1280 : 2048, iw = small ? 2048 : 4096, tex = { prof: texture(NP, 1, 'rgba32f', { data: profile.data, filter: NEAR }), rings: texture(N + 1, 4, 'rgba32f', { filter: NEAR }), pieces: texture(MAXS, 3, 'rgba32f', { filter: NEAR }), sites: texture(MAXS, 1, 'rgba32f', { filter: NEAR }) };
  { const n = new Uint8Array(65536 * 4), R = rng(77); for (let i = 0; i < n.length; i++) n[i] = R() * 256; tex.noise = texture(256, 256, 'rgba8', { data: n, wrap: REP }); }
  let paint = target(pw, ph, 'rg8', { depth: true, samples: small ? 0 : 2, mips: true, wrap: REP, wrapT: gl.CLAMP_TO_EDGE }), seams = target(small ? 1024 : 2048, small ? 512 : 1024, 'rg16f', { wrap: REP, wrapT: gl.CLAMP_TO_EDGE }), shadow = target(small ? 1024 : 2048, small ? 1024 : 2048, 'depth', { shadow: true });
  seams.bind([1, 1, 1, 1]);
  const ink = texture(iw, iw / 2, 'rgba8', { data: borders(iw), mips: true, wrap: REP, wrapT: gl.CLAMP_TO_EDGE }), cs = clouds(small ? 256 : 512), cloudTex = texture(cs.w, cs.h, 'rg8', { data: cs.data, mips: true });
  const beast = await sculpt(G);
  const box = []; { const f = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0]]; for (const n of f) { const u = n[1] ? [1, 0, 0] : cross([0, 1, 0], n), v = cross(n, u); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const p = add(add(n, u, a), v, b); box.push(p[0] * PL, p[1] > 0 ? 0 : FLOOR, p[2] * PL, ...n); } } }
  const bb = buffer(new Float32Array(box)), plinth = mesh([[bb, 0, 3, gl.FLOAT, false, 24, 0], [bb, 1, 3, gl.FLOAT, false, 24, 12]], null, box.length / 6);
  // clouds on the jar: angle, height, half width, half height; picture, strength, flip
  const R = rng(9), cl = []; for (let i = 0; i < 17; i++) { const y = [1.60, .80, 1.18, 1.50, .92][i % 5] + (R() - .5) * .10, w = mix(.17, .27, R()); cl.push([i / 17 * TAU + (R() - .5) * .2, arcAt(y), w, w * .92, i * 5 % 6, 1, R() < .5 ? -1 : 1, mix(.010, .026, R())]); }
  const cd = new Float32Array(cl.length * 8), cb = buffer(cd, gl.DYNAMIC_DRAW), cloudM = mesh([[cb, 4, 4, gl.FLOAT, false, 32, 0, 1], [cb, 5, 4, gl.FLOAT, false, 32, 16, 1]], null, 6);
  // the sea: a square sheet, finer towards the middle
  const sn = small ? 180 : 300, sv = new Float32Array((sn + 1) ** 2 * 2), si = new Uint32Array(sn * sn * 6); for (let j = 0, k = 0; j <= sn; j++) for (let i = 0; i <= sn; i++) { sv[k++] = i / sn * 2 - 1; sv[k++] = j / sn * 2 - 1; } for (let j = 0, k = 0; j < sn; j++) for (let i = 0; i < sn; i++) { const a = j * (sn + 1) + i; si.set([a, a + 1, a + sn + 1, a + 1, a + sn + 2, a + sn + 1], k); k += 6; }
  const sea = mesh([[buffer(sv), 0, 2]], si);
  // clouds in the sky: centre, size; picture, strength, flip
  const pu = []; for (let i = 0; i < 46; i++) { const near = i < 12, a = i * 2.399 + R(), D = near ? mix(7, 10, R()) : mix(13, 30, R()); pu.push([a, D, near ? mix(-.8, 4.2, R()) : mix(-1.2, 11, R() ** 1.3), (near ? mix(.7, 1.3, R()) : mix(1.6, 3.8, R())), i % 6, near ? .92 : .96, R() < .5 ? -1 : 1, mix(.006, .02, R())]); }
  const pd = new Float32Array(pu.length * 8), pb = buffer(pd, gl.DYNAMIC_DRAW), puffM = mesh([[pb, 4, 4, gl.FLOAT, false, 32, 0, 1], [pb, 5, 4, gl.FLOAT, false, 32, 16, 1]], null, 6);
  const fb = buffer(new Float32Array(MAXF * 12), gl.DYNAMIC_DRAW), streaks = mesh([[fb, 4, 4, gl.FLOAT, false, 48, 0, 1], [fb, 5, 4, gl.FLOAT, false, 48, 16, 1], [fb, 6, 4, gl.FLOAT, false, 48, 32, 1]], null, 6);
  for (const p of Object.values(P)) p.check();

  let skip = 0, painted = 0, lean = false, rim = 0, jar = null, walls = null, V = null, sized = '';
  // Finding the nearest crack is slow work, so it is done a strip at a time, one strip a frame. Nothing here may hold the GPU for long.
  const jobs = [], STRIPS = 32;
  function seam(ch, f, i) { const S4 = new Float32Array(MAXS * 4); for (let k = 0; k < f.N; k++) S4.set([f.sites[k * 3], f.sites[k * 3 + 1], f.sites[k * 3 + 2], 0], k * 4); tex.sites.put(S4); const h = seams.h / STRIPS; seams.bind(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, i * h, seams.w, h); gl.enable(gl.BLEND); gl.blendEquation(gl.MIN); P.seam.use({ uProf: tex.prof, uSites: tex.sites, uN: f.N, uCh: ch }); full(); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); }
  function swap(f) { if (jar) { jar.free(); walls.free(); } const v = buffer(f.V), w = buffer(f.walls); jar = mesh([[v, 0, 3]], f.idx); rim = f.rim; walls = mesh([[w, 0, 3, gl.FLOAT, false, 24, 0], [w, 1, 3, gl.FLOAT, false, 24, 12]], null, f.walls.length / 6);
    gl.bindFramebuffer(gl.FRAMEBUFFER, seams.fb); gl.colorMask(false, true, false, false); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.colorMask(true, true, true, true); }
  // Get the jar ready to break as f. If it was broken before, as keep, those cracks are gold from now on. done runs when the pieces have changed over.
  function load(f, keep, done) { if (keep) for (let i = 0; i < STRIPS; i++) jobs.push(() => seam([1, 0], keep, i)); jobs.push(() => { swap(f); done(); }); for (let i = 0; i < STRIPS; i++) jobs.push(() => seam([0, 1], f, i)); }
  const work = () => { if (jobs.length) jobs.shift()(); };

  const legs = d => { const t = d.beat ?? 0, out = []; for (const [s, f, k] of [[2.9, 1, 0], [2.9, -1, 1.9], [8.3, 1, 3.2], [8.3, -1, 5]]) { const a = d.t * 1.7 + k; out.push([[s, .15 * f, -.07, f], [.18 + .30 * sin(a), .10 + .34 * sin(a - 1.2), .35 + .15 * sin(a * .7), 0]]); } return out; };
  function dragon(p, d, sets) { const lod = p === P.dragon ? '' : 'S'; p.use(...sets); const jawA = mix(.36, -.16, d.jaw); p.set({ uKind: 3, uHang: [0, 0, 0, 1] }); beast.body.draw(); p.set({ uKind: 0 }); beast['skull' + lod].draw(); p.set({ uKind: 1, uBend: [jawA, 0, 0, 0] }); beast['jaw' + lod].draw(); p.set({ uKind: 2 }); for (const [h, b] of legs(d)) { p.set({ uHang: h, uBend: b }); beast.leg.draw(); } }

  function draw(s) {
    work();
    const q = s.quality, W = max(2, Math.round(canvas.clientWidth * q)), H = max(2, Math.round(canvas.clientHeight * q)), key = W + 'x' + H + s.aa; if (!canvas.clientWidth) return;
    if (key !== sized) { sized = key; canvas.width = W; canvas.height = H; if (V) { V.hdr.drop(); V.mirror.drop(); V.b.forEach(b => b.drop()); } V = { hdr: target(W, H, 'hdr', { depth: true, samples: s.aa }), mirror: target(W >> 1, H >> 1, 'hdr', { depth: true }), b: [] }; for (let i = 1; i < 7; i++) V.b.push(target(max(2, W >> i), max(2, H >> i), 'hdr')); }
    const d = s.dragon, t = s.t; tex.rings.put(d.data); tex.pieces.put(s.pieces.data);
    const round = d.rings.some(r => !r.on || r.w > .002 || r.k > .03);                    // is any of it off the picture?
    const win = s.loose ? [PI, PI] : [0, PI * .53];                                        // whole jar when it is in pieces, else only the side that shows
    const base = { uWin: win, uNoise: tex.noise, uProf: tex.prof, uRings: tex.rings, uPieces: tex.pieces, uTime: t }, hide = { uAwake: s.awake, uGaze: d.gaze, uLid: d.lid, uGild: s.gild };
    if (s.thrift && !lean) { lean = true; painted = 0; paint.drop(); paint = target(1280, 1024, 'rg8', { depth: true, mips: true, wrap: REP, wrapT: gl.CLAMP_TO_EDGE }); }
    // 1. repaint the jar. In pieces it can wait a frame or two.
    if (++skip % (s.loose ? 3 : s.thrift ? 2 : 1) === 0 || win[1] !== painted) { painted = win[1]; paint.bind([0, 0, 0, 1]); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); P.paint.use(base, { uInk: ink, uAlive: arcAt(.47) + .015 }); full();
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE); cl.forEach((c, i) => { let a = (c[0] - t * c[7]) % TAU; if (a < 0) a += TAU; cd.set([a, c[1] + .012 * sin(t * .5 + i), c[2], c[3], c[4], s.clouds ?? 1, c[6], 0], i * 8); }); gl.bindBuffer(gl.ARRAY_BUFFER, cb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, cd);
    for (const w of [-TAU, 0, TAU]) { P.cloud.use(base, { uClouds: cloudTex, uWrap: w }); cloudM.draw(cl.length); }
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    const on = d.rings.filter(r => r.on); if (on.length) { const lo = min(...on.map(r => r.a1)) - .9, hi = max(...on.map(r => r.a1)) + .9; for (let w = -(Math.floor(hi / TAU) + 1) * TAU; lo + w < win[0] + win[1]; w += TAU) if (hi + w > win[0] - win[1]) for (const h of [.020, 0]) dragon(P.dragonF, d, [base, hide, { uWrap: w, uJar: I4, uSwell: h }]); }
    if (s.dab && s.dab[3] > 0) { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); for (const w of [-TAU, 0, TAU]) { P.dab.use(base, { uDab: s.dab, uWrap: w }); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 6); } gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); }   // wet, so on top of everything
    paint.resolve(); paint.mip(); }
    // 2. shadows
    const L = norm(s.world > .5 ? [-.42, .8, .5] : [-.46, .95, .60]), size = s.world > .02 ? 8.5 : 3.1, mid = [0, s.world > .02 ? .8 : .1, 0], lp = mmul(ortho(size, .1, 40), look(add(mid, L, 18), mid, [0, 1, 0]));
    shadow.bind([1, 1, 1, 1]); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); const sb = { ...base, uVP: lp, uJar: s.jar };
    P.jarS.use(sb, { uSide: 0 }); jar.draw(); if (s.loose) { P.jarS.set({ uSide: -1 }); walls.draw(); } if (round) dragon(P.dragonS, d, [sb]); P.plinthS.use({ uVP: lp }); plinth.draw(); gl.disable(gl.POLYGON_OFFSET_FILL);
    // 3. the scene, twice: once upside down for the polished floor
    const view = look(s.eye, s.look, s.roll ? norm([sin(s.roll), cos(s.roll), 0]) : [0, 1, 0]), proj = persp(s.fov, W / H, .08, 120), vp = mmul(proj, view), flip = [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 2 * FLOOR, 0, 1];
    const lit = { uL: L, uKey: mul([1.0, .955, .87], mix(1.5 * (s.lamp ?? 1), 1.42, s.world)), uLP: lp, uShadow: shadow, uWorld: s.world, uCone: s.cone ?? 1, uFlash: s.flash || 0, uShade: small ? 1.6 : 2.4, uTorch: s.torch?.on || 0, uTorchP: s.torch?.p || [0, 0, 5], uTorchD: s.torch?.d || [0, 0, -1], uEyeGlow: s.glow || [0, 0, 0] };
    const jarSet = { uPaint: paint, uSeams: seams, uCrack: s.crack, uGold: s.gold, uFrom: s.from, uJar: s.jar };
    const things = (VP, cam, ccw) => { const common = { ...base, ...lit, uVP: VP, uCam: cam }; gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.frontFace(ccw ? gl.CCW : gl.CW);
      P.jar.use(common, jarSet, { uSide: 0, uWall: 0 }); gl.cullFace(gl.BACK); jar.draw(); if (ccw) { gl.cullFace(gl.FRONT); P.jar.set({ uSide: 1 }); jar.draw(); } gl.disable(gl.CULL_FACE); P.jar.set({ uSide: -1, uWall: 1 }); s.loose ? walls.draw() : walls.part(rim, walls.count - rim);
      if (round) dragon(P.dragon, d, [common, hide, { uJar: s.jar }]); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); P.plinth.use(common, { uPlinth: PL }); plinth.draw(); gl.disable(gl.CULL_FACE); gl.frontFace(gl.CCW); };
    const mirror = s.world < .98 && s.eye[1] > FLOOR && !s.thrift; if (mirror) { V.mirror.bind([0, 0, 0, 0]); things(mmul(vp, flip), [s.eye[0], 2 * FLOOR - s.eye[1], s.eye[2]], false); }
    // solid things first, then the sea, then whatever background is left, so that no pixel is painted twice
    V.hdr.bind([0, 0, 0, 1]); things(vp, s.eye, true); const far = { ...base, ...lit, uVP: vp, uCam: s.eye, uSpread: s.spread };
    if (s.spread > .5) { P.sea.use(far); sea.draw(); }
    gl.depthFunc(gl.LEQUAL); P.room.use(base, lit, { uInv: invert(vp), uCam: s.eye, uMirror: V.mirror, uMirrorOn: +mirror, uRes: [W, H], uPlinth: PL, uSpread: s.spread }); full(); gl.depthFunc(gl.LESS);
    gl.enable(gl.BLEND); gl.depthMask(false);
    if (s.spread > 6) { gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE); const L = pu.map(c => { const a = c[0] + t * c[7]; return [c[1] * sin(a), c[2] + .15 * sin(t * .3 + c[0] * 9), c[1] * cos(a), ...c.slice(3)]; }); L.sort((a, b) => len2(b, s.eye) - len2(a, s.eye)); L.forEach((c, i) => pd.set([c[0], c[1], c[2], c[3], c[4], c[5], c[6], 0], i * 8)); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pd); P.puff.use(far, { uClouds: cloudTex }); puffM.draw(L.length); }
    if (s.pearl?.on > .01) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); P.pearl.use(far, { uPearl: s.pearl.p, uSize: s.pearl.r, uOn: s.pearl.on }); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 6); }
    if (s.fx.n) { gl.blendFunc(gl.ONE, gl.ONE); gl.bindBuffer(gl.ARRAY_BUFFER, fb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.fx.data, 0, s.fx.n * 12); P.streak.use(far, { uAsp: W / H }); streaks.draw(s.fx.n); }
    gl.disable(gl.BLEND); gl.depthMask(true);
    V.hdr.resolve();
    // 4. lens
    gl.disable(gl.DEPTH_TEST); let src = V.hdr; V.b.forEach((b, i) => { b.bind(); P.down.use({ uTex: src, uFirst: +!i }); full(); src = b; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = V.b.length - 2; i >= 0; i--) { V.b[i].bind(); P.up.use({ uTex: V.b[i + 1], uAmt: .9 }); full(); } gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); P.post.use({ uNoise: tex.noise, uTex: V.hdr, uBloom: V.b[0], uTime: t, uFade: s.fade ?? 1, uAspect: W / H, uGlow: mix(.30, .50, s.world) }); full();
    s.vp = vp;
  }
  return { gl, draw, load, first: swap, work, busy: () => jobs.length > 0, G, P };
}
