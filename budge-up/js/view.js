// Everything that touches the GPU: loading, instance buffers, passes.
import { gl, hdr, canvas, program, texture, target, mesh, Instances, draw, full, VS_FULL, bind } from './gl.js';
import { MAT, Geo, clamp } from './geo.js';
import { SETS, LM, room, box, ladder } from './rooms.js';
import { puppet } from './puppet.js';
import { side, escape, front, street, daylight } from './outside.js';
import * as S from './shaders.js';

// wall, its pattern, paintwork, blanket ×2, rug ×2, curtain
export const PALETTES = `c8604a e9c08f e8d9b8 2f5d62 e0a93f 7a2430 d9a560 d9b15a
1f5f63 6fa79a d9c7a0 b5402f efcf8a 8c3b2a e2b77a c5562f
d29a2e 8a5a1e f0e2c0 3b4f86 e7d3a5 27406a c98a45 7d2f3a
d98f8c a84a55 f3e6d2 4c6b4a e6cf9a 5a2a3d d8a08a 7a9a86
8fa37a 50683f efe6cc b9483a f0d9a8 6b2b2b d6b27c c77b3c
6c3058 b9708a d8bfa0 c79a3a 5a3c6a 29425a c08a6a a33b4a
8db4c4 4c7d96 f2ead6 c9503a f3dfb6 a03c35 e8c48f e0a83c
8d2428 c5654a dcc59a 1f4f52 d9b36a 1f3b4d b98b5a 2e5a54
30488c 7a92c8 e6d7b4 d0a030 2a2d5a 8f2f35 dba767 d4913a
b9cf9f e79a9a f6ecd6 d4606a f6dfc0 4c7a66 e7c39a d4606a
d9742c f0bc62 f3e3c2 35617a ecd6a8 43303a d99a5a 35617a
e4d6b4 3c3a3a 7b2c2c 3c3a3a c23a2c b03a2a e6cfa0 b03a2a
a894c4 6c5894 f0e6dc 5f7f56 e9d7a4 4a3a6a cfa0b0 e2b455
2b5a3c 86a564 c9ad78 a8322c e8c98a 7a3424 d0a868 a8322c
b56a48 3f6f80 ecd9b6 2f5f70 e8b56a 274a5a d99a6a 2f5f70
b03a5c e88fa0 f3e1cc e0b050 7b2a48 2e5a58 e6b98c 3f7a74
5fb0a4 e9dfb8 f4ead0 d4572f f2d08a c4532f f0d6a0 f0d6a0
5a3a28 b98a54 d9bd8a 78915a ecd6a0 8a3a2a d9a86a c08a3a
8f2a22 c8863a 4a2416 2f5d62 e0a93f 6e1c1c d09a4a 7a2430`.split('\n').map(r => r.split(' '));
export const LOBBY = 18;

export const ROOM_FIELDS = [[5, 4], [6, 4], [7, 4], [8, 4], [9, 4]], PUP_FIELDS = [[5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [11, 4], [12, 4], [13, 4]];
export const V = { rooms: [], pups: [], ext: {}, bulbs: [], samples: 4, scale: 1, ready: false };

function pack(g, light, at, useful = i => g.tg[i]) {
  const n = g.count, b = new ArrayBuffer(n * 28), f = new Float32Array(b), i8 = new Int8Array(b), u8 = new Uint8Array(b);
  for (let i = 0; i < n; i++) {
    f.set([g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2]], i * 7); for (let k = 0; k < 3; k++) i8[i * 28 + 12 + k] = Math.round(g.n[i * 3 + k] * 127); i8[i * 28 + 15] = g.mt[i];
    f[i * 7 + 4] = g.uv[i * 2]; f[i * 7 + 5] = g.uv[i * 2 + 1]; if (light) for (let k = 0; k < 3; k++) u8[i * 28 + 24 + k] = light[at + i * 3 + k]; u8[i * 28 + 27] = useful(i);
  }
  return b;
}
const ATTRS = () => [[0, 3, gl.FLOAT, false, 0], [1, 4, gl.BYTE, false, 12], [2, 2, gl.FLOAT, false, 16], [3, 4, gl.UNSIGNED_BYTE, true, 24]];
const indexOf = g => g.count > 65535 ? new Uint32Array(g.ix) : new Uint16Array(g.ix);
export const upload = (g, light = null, at = 0) => mesh(pack(g, light, at), 28, ATTRS(), indexOf(g));

function noise() { // four octaves of tileable noise in each channel, equalised
  const N = 256, d = new Uint8Array(N * N * 4); let s = 12345; const r = () => (s = Math.imul(s, 1664525) + 1013904223 | 0, (s >>> 8) / 16777216);
  for (let c = 0; c < 4; c++) { const a = new Float32Array(N * N); let amp = 1; for (let o = 0; o < 5; o++, amp *= .55) { const m = 8 << o, g = Float32Array.from({ length: m * m }, r); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * m, v = y / N * m, i = u | 0, j = v | 0; let p = u - i, q = v - j; p = p * p * (3 - 2 * p); q = q * q * (3 - 2 * q); const e = (a, b) => g[(b % m) * m + a % m]; a[y * N + x] += amp * ((e(i, j) * (1 - p) + e(i + 1, j) * p) * (1 - q) + (e(i, j + 1) * (1 - p) + e(i + 1, j + 1) * p) * q); } }
    let lo = 1e9, hi = 0; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < N * N; i++) d[i * 4 + c] = 255 * (a[i] - lo) / (hi - lo); }
  const t = texture({ wrap: gl.REPEAT, min: gl.LINEAR_MIPMAP_LINEAR }); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D); return t;
}

// Digits for the brass numbers, and the two signs.
function lettering() {
  const c = new OffscreenCanvas(1024, 128), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#fff'; x.font = '104px Chonburi'; x.textBaseline = 'alphabetic'; V.digits = {}; let at = 4;
  for (const i of '0123456789,') { const w = x.measureText(i).width; x.fillText(i, at, 104); V.digits[i] = [at / 1024, (at + w) / 1024, w / 104]; at += w + 8; }
  const send = c => { const t = texture({ min: gl.LINEAR_MIPMAP_LINEAR }); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); return t; };
  V.nums = send(c); const d = new OffscreenCanvas(512, 256), y = d.getContext('2d', { willReadFrequently: true }); y.fillStyle = '#000'; y.fillRect(0, 0, 512, 256); y.textAlign = 'center'; y.fillStyle = '#f00'; y.font = '104px Chonburi'; y.letterSpacing = '14px'; y.fillText('HOTEL', 263, 101, 480);
  y.strokeStyle = '#0f0'; y.lineWidth = 9; y.lineCap = 'round'; y.lineJoin = 'round'; y.beginPath(); const L = (...p) => { y.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) y.lineTo(p[i], p[i + 1]); }; L(96, 156, 50, 156, 50, 228); L(50, 190, 88, 190); y.moveTo(148, 156); y.lineTo(148, 204); y.arc(174, 204, 26, Math.PI, 0, true); y.lineTo(200, 156); L(256, 156, 256, 228, 306, 228); L(364, 156, 364, 228, 414, 228); y.save(); y.setTransform(1.08, 0, 0, 1, 6, 0); y.stroke(); y.restore(); V.text = send(d);
}

export async function load(onstep) {
  const P = V.prog = { room: program(S.ROOM_VS, S.ROOM_FS), pup: program(S.PUP_VS, S.PUP_FS), sky: program(VS_FULL, S.SKY_FS), down: program(VS_FULL, S.POST_DOWN), up: program(VS_FULL, S.POST_UP), out: program(VS_FULL, S.POST_OUT), dust: program(S.DUST_VS, S.DUST_FS), blob: program(S.BLOB_VS, S.BLOB_FS), num: program(S.NUM_VS, S.NUM_FS), mote: program(S.MOTE_VS, S.MOTE_FS) };
  const [light, img] = await Promise.all([fetch('light.bin').then(r => r.arrayBuffer()).then(b => new Uint8Array(b)), fetch('walls.png').then(r => r.blob()).then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))]);
  let at = 0; const rest = () => new Promise(r => setTimeout(r));
  for (let s = 0; s < SETS.length; s++) {
    const lod = []; for (const q of [2, 1, 0]) { const { g, bulb } = room(s, q); if (q === 2) V.bulbs[s] = bulb; lod[q] = { mesh: upload(g, light, at), inst: new Instances(ROOM_FIELDS) }; at += g.count * 3; } V.rooms.push(lod);
    if (s === 0 || s === SETS.length - 1) { const { g, lmuv } = box(s > 0), b = pack(g, null, 0), n = g.count, w = new ArrayBuffer(n * 36), a = new Uint8Array(w), f = new Float32Array(w); for (let i = 0; i < n; i++) { a.set(new Uint8Array(b, i * 28, 28), i * 36); f[i * 9 + 7] = lmuv[i * 2]; f[i * 9 + 8] = lmuv[i * 2 + 1]; } V[s ? 'lobby' : 'shell'] = mesh(w, 36, [...ATTRS(), [4, 2, gl.FLOAT, false, 28]], indexOf(g)); }
    onstep?.((s + 1) / (SETS.length + 1)); await rest();
  }
  for (const q of [0, 1, 2]) { V.pups[q] = { mesh: upload(puppet(q)), inst: new Instances(PUP_FIELDS) }; await rest(); }
  V.noise = noise(); const X = V.ext, day = (g, k) => upload(g, daylight(g, k)), R = () => new Instances(ROOM_FIELDS);
  X.side = { mesh: day(side(2)), inst: R() }; X.escape = { mesh: day(escape(2)), inst: R() }; X.street = { mesh: day(street(), .8), inst: R() }; await rest(); X.front = [0, 1, 2].map(q => ({ mesh: day(front(q)), inst: R() })); X.porch = { mesh: day(front(2, true)), inst: R() };
  { const l = ladder(new Geo(2)), b = new Uint8Array(l.count * 3).map((_, i) => [58, 96, 120][i % 3]); X.ladder = { mesh: upload(l, b), inst: R() }; }
  const quad = new Uint16Array([0, 1, 2, 1, 3, 2]); V.quad = mesh(new Float32Array(4), 4, [], quad); X.blob = new Instances([[5, 3], [6, 2]]); X.num = new Instances([[5, 4], [6, 4]]); X.mote = new Instances([[5, 4], [6, 4]]);
  await document.fonts.load('80px Chonburi'); lettering();
  V.walls = texture({ target: gl.TEXTURE_2D_ARRAY }); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, LM.w, LM.h, SETS.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  { const c = new OffscreenCanvas(LM.w, LM.h * SETS.length), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, LM.w, LM.h, SETS.length, gl.RGBA, gl.UNSIGNED_BYTE, x.getImageData(0, 0, LM.w, LM.h * SETS.length).data); }
  { const d = new Uint8Array(8 * PALETTES.length * 4); PALETTES.flat().forEach((h, i) => d.set([parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4), 16), 255], i * 4)); V.pal = texture({ min: gl.NEAREST, mag: gl.NEAREST }); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, 8, PALETTES.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); }
  for (const k in P) P[k].done(); V.ready = true;
}

export function resize(w, h) {
  if (V.w === w && V.h === h) return; V.w = w; V.h = h; canvas.width = w; canvas.height = h; const F = hdr ? gl.RGBA16F : gl.RGBA8;
  if (V.ms) { gl.deleteFramebuffer(V.ms); gl.deleteRenderbuffer(V.rc); gl.deleteRenderbuffer(V.rd); V.scene.free(); V.last.free(); V.chain.forEach(c => c.free()); }
  V.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, V.ms); const n = Math.min(V.samples, gl.getParameter(gl.MAX_SAMPLES));
  V.rc = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, V.rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, V.rc);
  V.rd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, V.rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, V.rd);
  V.scene = target(w, h, F); V.last = target(w >> 1, h >> 1, F, 6, gl.LINEAR_MIPMAP_LINEAR); V.chain = []; let a = w >> 1, b = h >> 1; for (let i = 0; i < 6 && b > 6; i++) { V.chain.push(target(a, b, F)); a = Math.max(1, a >> 1); b = Math.max(1, b >> 1); }
}

// Camera: a shift lens. The eye sits above the middle of the picture, so every floor is seen a little from above and uprights stay upright.
export const LENS = 2.3, RAISE = .2;
export function lens(cx, cy, v, aspect, px = 0, py = 0) {
  const dist = v * LENS, ex = cx + px * v, ey = cy + (RAISE * LENS + py) * v, n = dist * .25, f = dist * 9, k = n / dist, hw = v * aspect / 2, hh = v / 2;
  const l = (cx - hw - ex) * k, r = (cx + hw - ex) * k, b = (cy - hh - ey) * k, t = (cy + hh - ey) * k;
  // frustum(l, r, b, t, n, f) × translate(−eye), column major
  const A = 2 * n / (r - l), B = 2 * n / (t - b), C = (r + l) / (r - l), D = (t + b) / (t - b), E = -(f + n) / (f - n), F = -2 * f * n / (f - n);
  return { pv: new Float32Array([A, 0, 0, 0, 0, B, 0, 0, C, D, E, -1, -A * ex - C * dist, -B * ey - D * dist, -E * dist + F, dist]), eye: [ex, ey, dist] };
}

const common = (u, t) => { bind(0, V.noise); u.uNoise && gl.uniform1i(u.uNoise, 0); u.uTime && gl.uniform1f(u.uTime, t); };
export function frame(o) { // {cam, time, amb, night, high, pan, fade, before, extra}
  const { cam, time } = o, P = V.prog, w = V.w, h = V.h;
  gl.bindFramebuffer(gl.FRAMEBUFFER, V.ms); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST);
  let u = P.sky.use(); common(u, time); gl.uniform4f(u.uView, w, h, 0, 0); gl.uniform1f(u.uHigh, o.high); gl.uniform1f(u.uHz, o.horizon ?? 0); gl.uniform1f(u.uAspect, w / h); gl.uniform2fv(u.uPan, o.pan); full();
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  u = P.room.use(); common(u, time); gl.uniformMatrix4fv(u.uPV, false, cam.pv); gl.uniform3fv(u.uEye, cam.eye); gl.uniform3fv(u.uAmb, o.amb); bind(1, V.walls, gl.TEXTURE_2D_ARRAY); gl.uniform1i(u.uWalls, 1); bind(2, V.pal); gl.uniform1i(u.uPal, 2);
  V.rooms.forEach((lod, s) => { gl.uniform1f(u.uSet, s); gl.uniform3fv(u.uBulb, V.bulbs[s]); for (const { mesh: m, inst } of lod) if (inst.n) { inst.send(); draw(s === SETS.length - 1 ? V.lobby : V.shell, inst); draw(m, inst); } });
  const X = V.ext, out = [.5, 1, 5]; gl.uniform1f(u.uSet, 0); gl.uniform3fv(u.uBulb, out); bind(3, V.last.tex); gl.uniform1i(u.uLast, 3); bind(4, V.text); gl.uniform1i(u.uText, 4); gl.uniformMatrix4fv(u.uLastPV, false, V.lastPV || cam.pv); gl.uniform2f(u.uNeon, o.neon ?? 1, 0);
  const show = e => { if (e.inst.n) { e.inst.send(); draw(e.mesh, e.inst); } }; for (const e of [X.ladder, X.side, X.escape, X.street]) show(e); if (o.fold) { gl.uniform3fv(u.uFold, o.fold); for (const e of [...X.front, X.porch]) show(e); gl.uniform3f(u.uFold, 0, 0, 0); }
  if (o.dust) { u = P.dust.use(); common(u, time); gl.uniformMatrix4fv(u.uPV, false, cam.pv); gl.uniform4fv(u.uRect, o.dust.rect); gl.uniform1f(u.uPxm, o.dust.px); gl.uniform1f(u.uNight, o.dust.night); gl.uniform1f(u.uHush, o.dust.hush); gl.uniform1f(u.uK, o.dust.K); gl.uniform1ui(u.uI, o.dust.I); gl.uniform4fv(u.uWave, o.dust.wave); gl.bindVertexArray(null); const one = X.one ||= Object.assign(new Instances([[5, 1]]), { n: 1 }); one.send(); draw(V.quad, one); }
  u = P.pup.use(); common(u, time); gl.uniformMatrix4fv(u.uPV, false, cam.pv); gl.uniform3fv(u.uEye, cam.eye); gl.uniform3fv(u.uAmb, o.amb); for (const { mesh: m, inst } of V.pups) if (inst.n) { inst.send(); draw(m, inst); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  if (X.blob.n) { u = P.blob.use(); gl.uniformMatrix4fv(u.uPV, false, cam.pv); X.blob.send(); draw(V.quad, X.blob); }
  if (X.num.n) { u = P.num.use(); gl.uniformMatrix4fv(u.uPV, false, cam.pv); bind(0, V.nums); gl.uniform1i(u.uT, 0); X.num.send(); draw(V.quad, X.num); }
  if (X.mote.n) { u = P.mote.use(); gl.uniformMatrix4fv(u.uPV, false, cam.pv); X.mote.send(); draw(V.quad, X.mote); }
  gl.depthMask(true); gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, V.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, V.scene.fb); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  if (X.street.inst.n) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, V.scene.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, V.last.fb); gl.blitFramebuffer(0, 0, w, h, 0, 0, V.last.w, V.last.h, gl.COLOR_BUFFER_BIT, gl.LINEAR); bind(0, V.last.tex); gl.generateMipmap(gl.TEXTURE_2D); V.lastPV = cam.pv; }
  // bloom
  u = P.down.use(); gl.uniform1i(u.uT, 0); let src = V.scene; V.chain.forEach((c, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, c.fb); gl.viewport(0, 0, c.w, c.h); bind(0, src.tex); gl.uniform2f(u.uD, .75 / src.w * (i ? 1 : 1), .75 / src.h); gl.uniform1f(u.uFirst, i ? 0 : 1); full(); src = c; });
  u = P.up.use(); gl.uniform1i(u.uT, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = V.chain.length - 1; i > 0; i--) { const c = V.chain[i - 1], s = V.chain[i]; gl.bindFramebuffer(gl.FRAMEBUFFER, c.fb); gl.viewport(0, 0, c.w, c.h); bind(0, s.tex); gl.uniform2f(u.uD, 1 / s.w, 1 / s.h); gl.uniform1f(u.uK, .72); full(); } gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); u = P.out.use(); common(u, time); bind(1, V.scene.tex); gl.uniform1i(u.uT, 1); bind(2, V.chain[0].tex); gl.uniform1i(u.uB, 2); gl.uniform1f(u.uFade, o.fade ?? 1); gl.uniform1f(u.uAspect, w / h); full();
}
