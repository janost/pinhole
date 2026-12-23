// Draws one world, the world it is standing in, and the world it has on its table.
// Every level is the same data. `down` takes room coordinates into the globe, `up` takes village coordinates out of it.
import { gl, caps, program, finishPrograms, use, set, mesh, draw, screen, SCREEN_VS, texture, target, msTarget, shadowTarget, resolve, free, bind } from './gl.js';
import * as SH from './shaders.js';
import { buildVillage, DOME, WIN } from './village.js';
import { buildRoom, buildBase, LAMP, LOOSE } from './room.js';
import { fleshPrograms, loadFlesh, pose, drawCat, drawHand, castFlesh } from './flesh.js';
import { add, sub, mul, dot, len, norm, clamp, mix, smooth, qrot, qmul, qconj, qaxis, qlook, trs, view, m4mul, persp, xf, proj, TAU } from './math.js';

export const GLASS = .0625, INNER = .060, SC = DOME.r / INNER;
const FLIP = qaxis([0, 1, 0], Math.PI);
const P = {}, M = {}, T = {};
let vil, room, W = 0, H = 0, full, inner, bloom = [], sim, nSnow, envT, envFb, lastLamp = -1, glowDone = false, ball;
export const nested = {};      // transforms for the current globe pose
const G16 = new Float32Array(12 * 16), F16 = new Float32Array(12 * 16), ID = trs([0, 0, 0], [0, 0, 0, 1]);

export function setNest(g) {
  const q = qmul(g.q, FLIP), i = qconj(q); nested.q = q;
  nested.down = p => add(DOME.c, mul(qrot(i, sub(p, g.p)), SC));
  nested.up = p => add(g.p, mul(qrot(q, sub(p, DOME.c)), 1 / SC));
  nested.downQ = r => qmul(i, r); nested.upQ = r => qmul(q, r);
  nested.Mdown = trs(sub(DOME.c, qrot(i, mul(g.p, SC))), i, SC);
  nested.Mup = trs(sub(g.p, qrot(q, mul(DOME.c, 1 / SC))), q, 1 / SC);
  nested.moon = nested.down(LAMP);
}

export async function init(quality, plaque) {
  P.village = program('village', '#define VILLAGE\n' + SH.SOLID_VS, SH.VILLAGE_FS); P.room = program('room', SH.SOLID_VS, SH.ROOM_FS); P.prop = program('prop', '#define MODEL\n' + SH.SOLID_VS, SH.ROOM_FS);
  P.pv = program('pv', '#define VILLAGE\n' + SH.SOLID_VS, SH.DEPTH_FS); P.pr = program('pr', '#define PRE\n' + SH.SOLID_VS, SH.DEPTH_FS);
  P.dv = program('dv', '#define VILLAGE\n' + SH.DEPTH_VS, SH.DEPTH_FS); P.dr = program('dr', SH.DEPTH_VS, SH.DEPTH_FS); P.dm = program('dm', '#define MODEL\n' + SH.DEPTH_VS, SH.DEPTH_FS);
  P.glow = program('glow', SCREEN_VS, SH.GLOW_FS); P.globe = program('globe', SH.GLOBE_VS, SH.GLOBE_FS); P.dome = program('dome', SCREEN_VS, SH.DOME_FS);
  P.sim = program('sim', SCREEN_VS, SH.SNOWSIM_FS); P.snow = program('snow', SH.SNOW_VS, SH.SNOW_FS); P.puff = program('puff', SH.PUFF_VS, SH.PUFF_FS); P.blob = program('blob', SH.BLOB_VS, SH.BLOB_FS);
  P.pane = program('pane', SH.PANE_VS, SH.PANE_FS); P.down = program('down', SCREEN_VS, SH.DOWN_FS); P.up = program('up', SCREEN_VS, SH.UP_FS); P.post = program('post', SCREEN_VS, SH.POST_FS);
  fleshPrograms();
  const flesh = loadFlesh(quality);
  vil = buildVillage(); await new Promise(r => setTimeout(r)); room = buildRoom();
  M.village = mesh(vil.geo.attrs, vil.geo.index); M.room = mesh(room.geo.attrs, room.geo.index); const b = buildBase(GLASS); M.base = mesh(b.attrs, b.index);
  ball = (await flesh).ball; M.puff = mesh({ aPos: [new Float32Array(8), 2] }, null, gl.TRIANGLE_STRIP);
  T.h = texture(vil.hn, vil.hn, 'r32f', vil.height, { filter: caps.linear32 ? gl.LINEAR : gl.NEAREST });
  const L = vil.lights, d = new Float32Array(L.length * 12); L.forEach((l, i) => { d.set([...l.p, l.a], i * 4); d.set([...l.n, 0], (L.length + i) * 4); d.set([...l.c, 1], (2 * L.length + i) * 4); });
  T.l = texture(L.length, 3, 'rgba32f', d, { filter: gl.NEAREST }); T.glow = target(384, 384, 'rgba16f');
  T.sm1 = shadowTarget(1024); T.sm2 = shadowTarget(quality > .6 ? 1536 : 1024);
  T.plaque = texture(512, 128, 'rgba8', null, { mip: true }); gl.bindTexture(gl.TEXTURE_2D, T.plaque.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, plaque); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
  envT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, envT); const N = 256; for (let f = 0; f < 6; f++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, 0, gl.RGBA16F, N, N, 0, gl.RGBA, gl.HALF_FLOAT, null);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  envFb = { fb: gl.createFramebuffer(), rb: gl.createRenderbuffer(), n: N }; gl.bindRenderbuffer(gl.RENDERBUFFER, envFb.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, N, N);
  // snow
  const n = nSnow = quality > .6 ? 176 : 112, p0 = new Float32Array(n * n * 4); let sd = 1; const rr = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < n * n; i++) { const a = rr() * TAU, q = Math.sqrt(rr()) * 38, air = rr() < .16; p0.set([DOME.c[0] + Math.cos(a) * q, air ? -5 + 34 * rr() : -40, DOME.c[2] + Math.sin(a) * q, air ? 0 : 0], i * 4); }
  sim = [0, 1].map(k => { const a = texture(n, n, caps.float ? 'rgba32f' : 'half', k ? null : p0, { filter: gl.NEAREST }), v = texture(n, n, 'rgba16f', null, { filter: gl.NEAREST }), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a.tex, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, v.tex, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); return { p: a, v, fb, w: n, h: n }; });
  finishPrograms();
  for (let i = 0; i < 12; i++) { G16.set(ID, i * 16); F16.set(ID, i * 16); }
}

export function resize(w, h) {
  if (w === W && h === H) return; W = w; H = h; free(full); free(inner); bloom.forEach(free);
  full = msTarget(w, h, 'r11f'); inner = msTarget(w, h); bloom = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); bloom.push(target(a, b, 'r11f')); }
}

// Loose things are drawn at their rest pose plus an offset and a turn.
export function setLoose(arr) { arr.forEach((o, i) => G16.set(trs(o.p, o.q), (i + 1) * 16)); }
export function setFigs(arr) { arr.forEach((o, i) => { const c = vil.figs[i].p, r = qrot(o.q, c); F16.set(trs([c[0] - r[0] + o.p[0], c[1] - r[1] + o.p[1], c[2] - r[2] + o.p[2]], o.q), (i + 1) * 16); }); }
export const figs = () => vil.figs;

const vp = (c, near, far) => m4mul(persp(c.fov, W / H, near, far), view([0, 0, 0], c.q));
function uniforms(S, c, near, far) {
  return { uVP: vp(c, near, far), uCam: c.p, uTime: S.t, uLamp: S.lamp, uFire: S.fire, uMoon: nested.moon, uLampP: LAMP, uTint: [1, 1, 1], uHaze: [0, 0, 0, 0], uHazeK: 0, uOut: [1, 1, 0], uDome: [...DOME.c, DOME.r], uCover: S.cover,
    uSM1: T.sm1, uSM2: T.sm2, uSM1M: nested.S1, uSM2M: nested.S2, uGlow: T.glow, uEnv: envT, uPlaque: T.plaque, uBall: [...S.globe.p, GLASS], uFar: 0, uSmudge: S.smudgeW || S.smudge };
}
const basis = c => ({ uRight: qrot(c.q, [1, 0, 0]), uUp: qrot(c.q, [0, 1, 0]) });

// Both big meshes lay down depth first, so each pixel is shaded once.
function drawVillage(v) { gl.enable(gl.CULL_FACE); gl.colorMask(false, false, false, false); use(P.pv, { ...v, uG: F16 }); draw(M.village); gl.colorMask(true, true, true, true); use(P.village, { ...v, uG: F16 }); draw(M.village); gl.disable(gl.CULL_FACE); }
function drawRoom(S, v, o) {
  gl.disable(gl.CULL_FACE); gl.colorMask(false, false, false, false); use(P.pr, { ...v, uG: G16 }); draw(M.room); gl.colorMask(true, true, true, true); use(P.room, { ...v, uG: G16 }); draw(M.room);
  if (o.base) { use(P.prop, { ...v, uG: G16, uModel: trs(S.globe.p, S.globe.q) }); draw(M.base); }
  if (o.tea) { const t = S.loose[6]; use(P.blob, { ...v, uModel: trs(add(LOOSE[6].p, t.d), t.q, .0245), uWob: S.weightless }); if (S.weightless > .02) draw(ball); else drawTea(S, v); }
}
let teaM; function drawTea(S, v) { teaM ||= (() => { const p = [0, 0, 1], ix = [], n = 32; const a = [0, 0, 0]; const q = [...a]; for (let i = 0; i <= n; i++) q.push(Math.cos(i / n * TAU), 0, Math.sin(i / n * TAU)); for (let i = 1; i <= n; i++) ix.push(0, i, i + 1); return mesh({ aPos: [new Float32Array(q), 3] }, new Uint16Array(ix)); })(); const c = S.loose[0]; const m = trs(add(add(LOOSE[0].p, c.d), qrot(c.q, [0, .012, 0])), c.q, .0352); use(P.blob, { ...v, uModel: m, uWob: 0 }); draw(teaM); }

function drawAir(S, v, c) {
  const b = basis(c), px = 2 * Math.tan(c.fov / 2) / H; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  const pf = [], pa = [];
  for (const s of vil.smokes) for (let k = 0; k < 4; k++) { const f = ((S.t * .055 + k / 4 + s[0] * .13) % 1); pf.push(s[0] + f * (1.2 + S.gust[0] * 4) + S.weightless * Math.sin(k * 3 + s[2]) * 1.2, s[1] + f * 5 * (1 - .8 * S.weightless), s[2] + f * (.5 + S.gust[2] * 4), .28 + f * 1.5); pa.push(.34 * (1 - f) * smooth(0, .12, f) * v.uOut[1]); }
  use(P.puff, { ...v, ...b, uSmoke: 1, uPuff: pf, uPa: pa }); draw(M.puff, pa.length);
  { const hf = [], ha = []; for (const l of vil.lights) if (l.n[1] < -.5) { hf.push(l.p[0], l.p[1] + .1, l.p[2], 1.7); ha.push(.55); } use(P.puff, { ...v, ...b, uSmoke: 0, uPuff: hf.slice(0, 256), uPa: ha.slice(0, 64) }); draw(M.puff, Math.min(64, ha.length)); }
  use(P.snow, { ...v, ...b, uP: sim[0].p, uPx: px, uSize: .085, uAmt: 1 }); draw(M.puff, nSnow * nSnow);
  gl.disable(gl.BLEND); gl.depthMask(true);
}

function drawPanes(v) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); use(P.pane, { ...v, uFrost: 1 }); draw(M.puff); gl.disable(gl.BLEND); gl.depthMask(true); }

function rectOf(v, pts, pad) { // pixel rectangle around projected points, or the whole screen if any is behind
  let a = 1, b = 1, c = -1, d = -1; for (const p of pts) { const q = proj(v.uVP, sub(p, v.uCam)); if (q[3] <= 1e-4) return [0, 0, W, H]; a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); }
  const x0 = clamp(Math.floor((a * .5 + .5) * W) - pad, 0, W), y0 = clamp(Math.floor((b * .5 + .5) * H) - pad, 0, H), x1 = clamp(Math.ceil((c * .5 + .5) * W) + pad, 0, W), y1 = clamp(Math.ceil((d * .5 + .5) * H) + pad, 0, H); return [x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0)];
}
const windowPts = [[-WIN.x, WIN.y0], [WIN.x, WIN.y0], [-WIN.x, WIN.y1], [WIN.x, WIN.y1]].map(p => [p[0], p[1], -.05]);
const inv4 = m => { const a = new Float64Array(m), o = new Float32Array(16), [a0, a1, a2, a3, b0, b1, b2, b3, c0, c1, c2, c3, d0, d1, d2, d3] = a, s0 = a0 * b1 - a1 * b0, s1 = a0 * b2 - a2 * b0, s2 = a0 * b3 - a3 * b0, s3 = a1 * b2 - a2 * b1, s4 = a1 * b3 - a3 * b1, s5 = a2 * b3 - a3 * b2, k5 = c2 * d3 - c3 * d2, k4 = c1 * d3 - c3 * d1, k3 = c1 * d2 - c2 * d1, k2 = c0 * d3 - c3 * d0, k1 = c0 * d2 - c2 * d0, k0 = c0 * d1 - c1 * d0, D = 1 / (s0 * k5 - s1 * k4 + s2 * k3 + s3 * k2 - s4 * k1 + s5 * k0);
  o.set([(b1 * k5 - b2 * k4 + b3 * k3) * D, (-a1 * k5 + a2 * k4 - a3 * k3) * D, (d1 * s5 - d2 * s4 + d3 * s3) * D, (-c1 * s5 + c2 * s4 - c3 * s3) * D, (-b0 * k5 + b2 * k2 - b3 * k1) * D, (a0 * k5 - a2 * k2 + a3 * k1) * D, (-d0 * s5 + d2 * s2 - d3 * s1) * D, (c0 * s5 - c2 * s2 + c3 * s1) * D, (b0 * k4 - b1 * k2 + b3 * k0) * D, (-a0 * k4 + a1 * k2 - a3 * k0) * D, (d0 * s4 - d1 * s2 + d3 * s0) * D, (-c0 * s4 + c1 * s2 - c3 * s0) * D, (-b0 * k3 + b1 * k1 - b2 * k0) * D, (a0 * k3 - a1 * k1 + a2 * k0) * D, (-d0 * s3 + d1 * s1 - d2 * s0) * D, (c0 * s3 - c1 * s1 + c2 * s0) * D]); return o; };

// Drawn nearest first. The near worlds get depths up to SPLIT and the sky gets the rest, so the sky is only shaded where it shows.
const SPLIT = .9;
// The room one level up, as seen from in here.
function drawSky(S, c, ps, k = 1, alpha = 1) {
  const up = { p: nested.up(c.p), q: nested.upQ(c.q), fov: c.fov }, v = uniforms(S, up, .004, 150), px = 2 * Math.tan(c.fov / 2) / H;
  const dim = .22 + .78 * S.lamp; Object.assign(v, { uTint: [.62, .80, 1.05], uHaze: [.024 * dim, .040 * dim, .082 * dim, S.mist], uHazeK: .06, uFar: 1, uOut: [k, alpha, 0] });
  if (S.hand.on) drawHand(v, S.hand.m, [...S.globe.p, GLASS]);
  drawCat(v, ps, { head: true, paws: true, px, lod: S.lod, push: [...S.globe.p, GLASS] });
  drawRoom(S, v, { base: true, tea: false });
  const f = qrot(up.q, [0, 0, -1]); if (f[2] < .55) drawVillage({ ...v, uHazeK: .002 });
}
function drawDome(S, c, v, k = 1) { gl.depthRange(SPLIT, SPLIT); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); use(P.dome, { ...v, uInvVP: inv4(v.uVP), uSmudge: S.smudgeIn, uBubble: S.bubble, uOut: [k, 1, 0] }); screen(); gl.disable(gl.BLEND); gl.depthMask(true); gl.depthRange(0, SPLIT); }

function shadows(S, ps) {
  const g = S.globe.p, d = len(sub(LAMP, g)), half = Math.atan(.0655 / d);
  const bias = [.5, 0, 0, 0, 0, .5, 0, 0, 0, 0, .5, 0, .5, .5, .5, 1];
  const L = nested.moon, q = qlook(sub(DOME.c, L)), D = len(sub(DOME.c, L)), V2 = m4mul(persp(half * 2, 1, D * .12, D + 60), view(L, q)); nested.S2 = m4mul(bias, V2);
  const q1 = qlook(sub([-.08, .03, .12], LAMP)), V1 = m4mul(persp(1.35, 1, .05, 1.9), view(LAMP, q1)); nested.S1 = m4mul(bias, V1);
  gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3);
  bind(T.sm2); gl.clear(gl.DEPTH_BUFFER_BIT); use(P.dv, { uSM: V2, uG: F16, uCover: S.cover }); draw(M.village); castFlesh(V2, nested.Mdown, ps, S.hand.on ? S.hand.m : null);
  bind(T.sm1); gl.clear(gl.DEPTH_BUFFER_BIT); use(P.dr, { uSM: V1, uG: G16 }); draw(M.room); use(P.dm, { uSM: V1, uModel: trs(g, S.globe.q) }); draw(M.base); castFlesh(V1, ID, ps, S.hand.on ? S.hand.m : null, false);
  gl.disable(gl.POLYGON_OFFSET_FILL);
}
function bakeGlow() {
  bind(T.glow); gl.disable(gl.DEPTH_TEST); const f = (a, n) => { const o = new Float32Array(a.length * n); a.forEach((q, i) => { for (let k = 0; k < n; k++) o[i * n + k] = q[k]; }); return o; };
  use(P.glow, { uH: T.h, uL: T.l, uNL: vil.lights.length, uBox: f(vil.boxes.map(b => [b[0], b[1], b[3], b[4]]), 4), uBa: new Float32Array(vil.boxes.map(b => b[2])), uNB: vil.boxes.length, uFir: f(vil.firs, 3), uNF: vil.firs.length, uDome: [...DOME.c, DOME.r] }); screen(); glowDone = true;
}
// What the glass, the baubles and the eyes reflect. Retaken when the lamp changes.
const FACES = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
let envNext = 6;
function captureEnv(S) { // one face a call
  if (envNext > 5) { envNext = 0; lastLamp = S.lamp; } const f = envNext++;
  const w = W, h = H; W = H = envFb.n; gl.depthFunc(gl.LEQUAL);
  {
    gl.bindFramebuffer(gl.FRAMEBUFFER, envFb.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, envT, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, envFb.rb); gl.viewport(0, 0, W, H);
    const c = { p: S.globe.p, q: qlook(FACES[f][0], FACES[f][1]), fov: Math.PI / 2 }; gl.clearColor(.01, .012, .02, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    const v = uniforms(S, c, .02, 150); v.uEnv = null; drawVillage(v); drawRoom(S, v, {});
  }
  W = w; H = h; if (f < 5) return; gl.bindTexture(gl.TEXTURE_CUBE_MAP, envT); gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
}

export function stepSnow(S, dt) {
  const [a, b] = sim; gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, a.w, a.h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  use(P.sim, { uP: a.p, uV: a.v, uH: T.h, uDome: [...DOME.c, DOME.r], uDt: dt, uTime: S.t, uGrav: 1 - S.weightless, uTurb: S.shake, uLift: S.weightless, uSwirl: S.swirl, uKick: S.gust }); screen(); sim = [b, a];
}

// c: the camera in this world. catBody: draw the whole cat rather than looking out of it.
export function render(S, c, catBody) {
  const ps = pose(S.cat);
  shadows(S, ps); if (!glowDone) bakeGlow(); if (lastLamp < 0) for (let f = 0; f < 6; f++) captureEnv(S); else if (envNext < 6 || (S.lamp !== lastLamp && S.lamp % 1 === 0)) captureEnv(S);
  const px = 2 * Math.tan(c.fov / 2) / H, g = S.globe.p, toG = len(sub(c.p, g)), outdoors = c.p[2] < -.02, near = outdoors ? .02 : clamp(Math.min(toG - GLASS, .4) * .3, .0008, .012);
  const v = uniforms(S, c, near, 140); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);

  // 1. the world in the globe
  const ax = [0, 1, 2].map(i => qrot(c.q, [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0])), e = GLASS * 1.02;
  let R = rectOf(v, [[1, 1], [-1, 1], [1, -1], [-1, -1]].flatMap(k => [-1, 1].map(z => add(add(add(g, mul(ax[0], k[0] * e)), mul(ax[1], k[1] * e)), mul(ax[2], z * e)))), 3), vis = R[2] > 2 && R[3] > 2 && toG < 30 * (1 / (px * 700));
  const nearK = 1 - smooth(GLASS + .001, GLASS + .042, toG); if (toG < GLASS * 1.5) { R = [0, 0, W, H]; }
  if (vis) {
    const ci = { p: nested.down(c.p), q: nested.downQ(c.q), fov: c.fov }, vi = uniforms(S, ci, clamp((toG - GLASS) * SC * .5, .05, 60), clamp((toG + .1) * SC, 130, 9000));
    bind(inner, true); gl.enable(gl.SCISSOR_TEST); gl.scissor(...R); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.depthRange(0, SPLIT); drawRoom(S, vi, { base: true, tea: false }); drawCat(vi, ps, { head: true, paws: true, px, lod: S.lod, push: [...g, GLASS] }); if (S.hand.on) drawHand(vi, S.hand.m, [...g, GLASS]);
    drawVillage(vi);
    if (nearK > .01) { gl.depthRange(SPLIT, 1); drawSky(S, ci, ps, nearK, 0); drawDome(S, ci, vi, nearK); }
    drawAir(S, vi, ci); gl.depthRange(0, 1); resolve(inner, R[0], R[1], R[0] + R[2], R[1] + R[3]);
  }
  // 2. the room, whoever is in it, and the globe
  bind(full, true); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.depthRange(0, SPLIT);
  drawCat(v, ps, { head: catBody, paws: true, px, lod: S.lod, push: [...g, GLASS] });
  if (S.hand.on) drawHand(v, S.hand.m, [...g, GLASS]);
  if (vis) { gl.enable(gl.CULL_FACE); gl.frontFace(gl.CW); if (toG < GLASS) gl.disable(gl.CULL_FACE); use(P.globe, { ...v, uInner: inner, uNear: nearK }); gl.disable(gl.CULL_FACE); draw(ball); gl.frontFace(gl.CCW); }
  drawRoom(S, v, { base: true, tea: !outdoors || c.p[2] > -3 });
  // 3. village and sky, behind the window or all around
  const wr = outdoors ? [0, 0, W, H] : rectOf(v, windowPts, 2);
  if (wr[2] > 1 && wr[3] > 1) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...wr); drawVillage(v); gl.depthRange(SPLIT, 1); drawSky(S, c, ps); drawDome(S, c, v); drawAir(S, v, c); gl.disable(gl.SCISSOR_TEST); }
  if (Math.abs(c.p[2]) < 9) { gl.depthRange(0, SPLIT); drawPanes(v); }
  gl.depthRange(0, 1);
  resolve(full);
}

export function post(S, slit, out) {
 
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  let src = full; bloom.forEach((b, i) => { bind(b); use(P.down, { uT: src, uFirst: i ? 0 : 1 }); screen(); src = b; });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = bloom.length - 1; i > 0; i--) { bind(bloom[i - 1]); use(P.up, { uT: bloom[i], uK: .85 }); screen(); } gl.disable(gl.BLEND);
  bind(null); gl.viewport(0, 0, out[0], out[1]); use(P.post, { uT: full, uB: bloom[0], uTime: S.t, uSlit: slit, uAsp: W / H, uExp: S.exposure, uShakeV: S.jolt }); screen();
}
