import { makeGL, M } from './gl.js';
import * as G from './geom.js';
import * as S from './shaders.js';
import * as K from './score.js';
import { makeAudio } from './audio.js';
import { drawLabel } from './label.js';

const { TAU, R0, TURNS } = K;
const Q = new URLSearchParams(location.search); // ?mute keeps the speakers silent, ?scale=1 pins the resolution
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);
const canvas = $('c');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const f32 = a => new Float32Array(a);

const D_NEAR = 2.5, D_FAR = 590, D_MIN = 1.05;
const ARM = 150, PIVOT = 175, PARK = 133;
const gamma = r => Math.acos(clamp((r * r + PIVOT * PIVOT - ARM * ARM) / (2 * r * PIVOT), -1, 1));
const GAMMA0 = gamma(80);

const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const floaty = gl && gl.getExtension('EXT_color_buffer_float');
if (!floaty) { document.body.classList.add('nogl'); throw new Error('WebGL2 with float targets is not available'); }
canvas.addEventListener('webglcontextlost', e => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => location.reload());
const { programs, use, tex, texture, target, free, bind, mesh, draw, reset } = makeGL(gl);

// ---------------------------------------------------------------- programs
const P = programs({
  wall: [S.wallVS, S.wallFS], water: [S.waterVS, S.waterFS], plain: [S.plainVS, S.waterFS],
  fork: [S.forkVS, S.forkFS], forkSh: [S.forkShVS, S.nullFS], dust: [S.dustVS, S.dustFS], candle: [S.candleVS, S.candleFS],
  mach: [S.machVS, S.machFS], machSh: [S.machShVS, S.nullFS], gem: [S.gemVS, S.gemFS],
  mote: [S.moteVS, S.moteFS], breath: [S.breathVS, S.moteFS], sky: [S.skyVS, S.skyFS], star: [S.starVS, S.starFS],
  fog: [S.skyVS, S.fogFS], down: [S.skyVS, S.downFS], up: [S.skyVS, S.upFS], final: [S.skyVS, S.finalFS],
});

// ---------------------------------------------------------------- meshes
const instBuf = gl.createBuffer(), INST_MAX = 16000;
gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferData(gl.ARRAY_BUFFER, INST_MAX * 32, gl.DYNAMIC_DRAW);
const forkM = [0, 1, 2].map(l => mesh(G.fork(l), instBuf));
const quadVAO = gl.createVertexArray();
{
  gl.bindVertexArray(quadVAO); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, f32([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
}
const emptyVAO = gl.createVertexArray(), ptVAO = gl.createVertexArray();
let ptFirst = -1;
const ptBind = first => { gl.bindVertexArray(ptVAO); if (ptFirst !== first) { instAttrs(first); ptFirst = first; } };
function instAttrs(first) {
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
  [[3, 0], [4, 16]].forEach(([l, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, first * 32 + o); gl.vertexAttribDivisor(l, 1); });
}
const tFine = [0, .05, .11, .18, .26, .35, .45, .56, .68, .8, .91, 1], tMid = [0, .12, .3, .55, .8, 1];
const NQ = { fine: 800, mid: 240 };
const strips = {
  wallFine: mesh(G.strip(NQ.fine, tFine, [-1, 1])), wallMid: mesh(G.strip(NQ.mid, tMid, [-1, 1])),
  waterFine: mesh(G.strip(NQ.fine, [-.345, -.17, 0, .17, .345], [1])), waterMid: mesh(G.strip(NQ.mid, [-.345, 0, .345], [1])),
  plain: mesh(G.strip(360, [0, .5, 1], [1])),
};
const TILT = 50 * Math.PI / 180;
const gemPlanes = f32(G.gem().flat());
const gemM = mesh(G.gemHull().done());
const shankM = mesh((() => {
  const m = G.lathe([[.15, .62, 0], [.205, .63, 0], [.215, .66, 0], [.215, .86, 0], [.205, .88, 0], [.205, .88, 1], [.215, 1.3, 1], [.215, 1.3, 0], [.25, 1.33, 0], [.25, 1.45, 0], [.22, 1.48, 0], [.22, 1.48, 1], [.30, 3, 1], [.80, 13, 1], [.95, 14.2, 1], [.95, 14.2, 0],
    [1.7, 14.5, 0], [1.9, 15, 0], [1.9, 18, 0], [1.6, 18.5, 0], [1.1, 18.8, 1], [1.1, 18.8, 1], [1.0, 25.5, 1]], 40);
  m.add(G.lathe([[2.4, 25.35, 0], [2.4, 25.35, 0], [2.4, 25.8, 0], [1, 25.8, 0]], 40));
  // sound box: mica diaphragm in an ebonite gasket and a brass ring
  m.add(G.lathe([[16.2, 26, 2], [12, 26, 2], [8, 26, 2], [4, 26, 2], [0.5, 26, 2]].reverse(), 120));
  m.add(G.lathe([[16.0, 26, 7], [16.0, 25.6, 7], [16.0, 25.6, 7], [16.7, 25.3, 7], [16.7, 25.3, 0], [16.9, 24.4, 0], [17.7, 23.8, 0], [19.0, 23.7, 0], [20.0, 24.3, 0], [20.4, 25.4, 0], [20.4, 25.4, 0], [20.4, 28.6, 0], [19.9, 29.9, 0],
    [18.6, 30.8, 0], [12, 32, 0], [7.4, 33.2, 0], [6.6, 35, 0], [6.6, 37, 0]], 120));
  for (let k = 0; k < 6; k++) { // screws in the ring
    const a = (k + .5) / 6 * TAU, s = G.lathe([[0, -.42, 1], [.62, -.36, 1], [.8, -.1, 1], [.8, .3, 1]], 16);
    for (const v of s.v) { v[0] += Math.cos(a) * 18.4; v[2] += Math.sin(a) * 18.4; v[1] += 23.7; } m.add(s);
  }
  return m.done();
})());
const st = Math.sin(TILT), ct = Math.cos(TILT);
const armM = mesh((() => {
  const e = d => [0, d * ct, -d * st];
  const m = G.sweep([e(33), e(40), [0, 34, -44], [0, 42, -66], [0, 46, -100], [0, 46, -132], [0, 46, -150]], t => 5.6 + t * 1.6, 60, 40, 0);
  const pin = G.lathe([[8.6, 0, 0], [9.2, 1, 0], [9.2, 5, 0], [8.6, 6, 0]], 48);
  for (const v of pin.v) { v[1] += 36; v[2] -= 150; } m.add(pin);
  return m.done();
})());
const pv = [Math.cos(GAMMA0) * PIVOT, -Math.sin(GAMMA0) * PIVOT]; // pivot in the room, x and z
const HORN = [[pv[0], 46, pv[1]], [pv[0], 58, pv[1]], [pv[0] - 1, 78, pv[1] - 2], [pv[0] - 8, 104, pv[1] + 4], [pv[0] - 22, 128, pv[1] + 24], [pv[0] - 40, 143, pv[1] + 58], [pv[0] - 57, 149, pv[1] + 92]];
const hornD = norm([-17, 3, 34]), hornP = HORN[HORN.length - 1];
const roomM = mesh((() => {
  const PET = 9, bell = t => 7.2 + 5 * t + 78 * Math.pow(clamp((t - .28) / .72), 2.7);
  const seam = a => Math.abs(((a / TAU * PET) % 1) - .5) * 2;
  const horn = G.sweep(HORN, (t, a) => { const e = clamp((t - .35) / .65), s = seam(a); return bell(t) * (1 + e * e * (.055 - .16 * Math.pow(s, 5))); }, 90, 252, 3,
    (t, a) => { const e = Math.pow(clamp((t - .6) / .4), 3), s = seam(a); return e * (6 - 17 * Math.pow(s, 2.2)) - 9 * Math.pow(clamp((t - .9) / .1), 2); });
  horn.add(shift(G.lathe([[14, -6, 0], [14, -4.5, 0], [11.5, -2.5, 0], [9.2, 2, 0], [8.4, 30, 0], [9.6, 34, 0], [9.6, 36.5, 0]], 48), pv[0], 0, pv[1]));
  horn.add(G.box(0, -33, -22, 150, 27, 152, 5, 4));
  horn.add(G.box(0, -62, -22, 158, 4, 160, 3, 4));
  horn.add(G.lathe([[0, -1.2, 5], [123.6, -1.2, 5], [123.6, -1.2, 0], [124.4, -1.6, 0], [124.4, -4.6, 0], [123, -5.4, 0], [118, -6, 0]].reverse(), 200));
  horn.add(G.rings([[0, 1200, -66, 7]], 64));
  return horn.done();
})());
function shift(m, x, y, z) { for (const v of m.v) { v[0] += x; v[1] += y; v[2] += z; } return m; }
const discM = mesh((() => {
  const m = G.rings([[K.LABEL_R, K.LABEL_R, -.1, 6, .24], [1.6, K.LABEL_R, .24, 6]], 180);
  m.add(G.lathe([[1.9, .1, 1], [1.9, 7.4, 1], [1.5, 8.6, 1], [0, 9, 1]], 32));
  m.add(G.rings([[122.3, 122.3, -1.2, 7, 0]], 200));
  return m.done();
})());

// ---------------------------------------------------------------- fixed textures
const SHN = 2048, LSN = 1536;
const shadowT = target(SHN, 512, { color: null, depthTex: true, compare: true });
const lampT = target(LSN, LSN, { color: null, depthTex: true, compare: true });
const labelTex = gl.createTexture();
function uploadLabel() {
  const cv = drawLabel(1024); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, labelTex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
}
uploadLabel(); document.fonts?.load('40px Federo').then(uploadLabel).catch(() => {});

// ---------------------------------------------------------------- render targets
let T = null, scale = Number(Q.get('scale')) || .8, cssW = 1, cssH = 1;
const MAXDPR = 1.5;
function resize(force) {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, dpr = Math.min(devicePixelRatio || 1, MAXDPR);
  const W = Math.max(2, Math.round(w * dpr)), Hh = Math.max(2, Math.round(h * dpr));
  if (canvas.width !== W || canvas.height !== Hh) { canvas.width = W; canvas.height = Hh; force = true; }
  cssW = w; cssH = h;
  const rw = Math.round(W * scale), rh = Math.round(Hh * scale);
  if (!force && T && T.w === rw && T.h === rh) return;
  if (T) [T.ms, T.main, T.refl, T.fog, ...T.bl, ...T.up].forEach(free);
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  T = { w: rw, h: rh, ms: target(rw, rh, { samples, depth: true }), main: target(rw, rh, { depthTex: true }),
    refl: target(rw * .5, rh * .5, { depth: true }), fog: target(rw * .4, rh * .4, { color: gl.RGBA16F }), bl: [], up: [] };
  let bw = rw >> 1, bh = rh >> 1;
  for (let i = 0; i < 6 && Math.min(bw, bh) > 8; i++) { T.bl.push(target(bw, bh)); T.up.push(target(bw, bh)); bw >>= 1; bh >>= 1; }
}

// ---------------------------------------------------------------- state
const s = {
  mode: 'idle',           // idle, drop, room, fall, valley
  t: 0, modeT: 0,
  phi: 0,                 // unwound angle of the needle while it is in the groove
  spin: .985,             // turns of the disc while it isn't
  rN: PARK, lift: 9, engaged: false, omega: 0, motor: 0,
  D: D_FAR, dGoal: D_FAR, yaw: 0, pitch: 0, yawV: 0, pitchV: 0,
  idle: 0, restT: 0, holding: false, light: 0, lvl: 0, flash: 0, ring: -1, year: 0, breath: 0,
  mx: 0, my: 0,
  tint: [1, .8, .6], fog: [1, .9, .8],
};
const MOODS = [ // light and mist colour per harmony
  { l: [1.00, .92, .80], f: [.50, .70, 1.00] },
  { l: [.90, .96, 1.00], f: [.42, .80, .92] },
  { l: [1.00, .82, .80], f: [1.00, .52, .60] },
  { l: [.94, .98, .80], f: [.66, .92, .58] },
  { l: [1.00, .84, .58], f: [1.00, .62, .28] },
];
const zoomW = D => clamp(Math.log(D / 3) / Math.log(D_FAR / 3));
const yearNow = () => R0 - s.rN;

function grooveAt() {   // which groove centre is nearest the needle
  if (s.engaged) { const g = s.phi / TAU; return { g, rG: R0 - g }; }
  const f = s.spin - Math.floor(s.spin), k = Math.round(R0 - s.rN - f); return { g: k + f, rG: R0 - k - f };
}

// ---------------------------------------------------------------- which forks to draw
const inst = new Float32Array(INST_MAX * 8);
let win = { key: '', phiB: 0, lod: [0, 0, 0], n: 0, own: [] };
const touched = new Map();
function populate(phiG, D, camY) {
  const near = camY < .40, reach = near ? 0 : Math.min(8, Math.ceil(D * .75));
  const back = near ? 16 : Math.min(34, 14 + D * 1.6), ahead = near ? 27 : Math.min(38, 22 + D * 1.6);
  const sN = K.arcOf(phiG), b0 = Math.floor(sN / K.BAR), key = [b0, reach, Math.round(back / 5)].join();
  if (key === win.key) return;
  const L = [[], [], []], own = [];
  for (let m = -reach; m <= reach; m++) {
    const sm = K.arcOf(phiG + TAU * m);
    if (phiG + TAU * m < -1) continue;
    const n0 = Math.max(0, Math.floor((sm - back) / K.BAR)), n1 = Math.min(K.BARS - 1, Math.floor((sm + ahead) / K.BAR));
    for (let n = n0; n <= n1; n++) for (const f of K.bar(n).forks) {
      const d = f.s - sm; if (m === 0) own.push(f);
      f.m = m; L[m === 0 ? (d > -5 && d < 3.4 ? 0 : d > -14 && d < 13 ? 1 : 2) : 2].push(f);
    }
  }
  let o = 0; win = { key, phiB: phiG, lod: [0, 0, 0], n: 0, own };
  for (let l = 0; l < 3; l++) { for (const f of L[l]) { if (o >= INST_MAX) break; put(f, o++, phiG); win.lod[l]++; } }
  win.n = o; gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, o * 8);
}
function put(f, i, phiB) {
  f.slot = i; f.key = win.key;
  inst.set([f.phi - phiB - TAU * f.m, f.m, f.u, f.h, f.vel, f.rand, touched.get(f.bar * 64 + f.i) ?? -100, (f.midi % 12) / 12], i * 8);
}
function touch(f, t) {
  touched.set(f.bar * 64 + f.i, t); f.touched = t;
  if (f.key === win.key) { inst[f.slot * 8 + 6] = t; gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferSubData(gl.ARRAY_BUFFER, f.slot * 32 + 24, inst, f.slot * 8 + 6, 1); }
}

// ---------------------------------------------------------------- one frame
let U = {}, cam = { pos: [0, 0, 0], vp: null, ivp: null };
const armDir = rN => { const g = gamma(rN); return norm([Math.cos(g) * PIVOT - rN, 0, -Math.sin(g) * PIVOT]); };

function frameSetup(dt) {
  const { g, rG } = grooveAt(), rN = s.rN, phiG = g * TAU, w = zoomW(s.D);  // idle: the camera wanders when nobody is steering
  const del = gamma(rN) - GAMMA0, cd = Math.cos(del), sd = Math.sin(del);
  const room = M.cols([cd, 0, -sd], [0, 1, 0], [sd, 0, cd], [-rN, 0, 0]);
  const roomPt = p => M.pt(room, p).slice(0, 3), roomDir = p => { const a = M.pt(room, p), b = M.pt(room, [0, 0, 0]); return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; };
  // camera
  const idle = s.idle, D = s.D * Math.exp(idle * .30 * (1 + Math.sin(s.t * .061 - 1.4))), wl = clamp((D - 16) / (D_FAR - 16)), asp = canvas.width / canvas.height;
  const wide = asp < 1 ? lerp(1.0, 1.55, clamp((1 - asp) * 1.6)) : 1;
  const farT = roomPt([10, 84, -30]);
  const tgt = [farT[0] * wl, lerp(.30 + .035 * Math.min(D, 6), farT[1], wl), farT[2] * wl];
  const sway = 1 - w;
  const yaw = s.yaw + del * w + s.mx * .10 * w + (.045 * Math.sin(s.t * .11) + s.mx * .05 + idle * .34 * Math.sin(s.t * .083)) * sway + lerp(0, .10, w);
  const base = lerp(-.055, .43, sstep(.02, .42, w)) - .06 * sstep(.6, 1, w);
  let pit = clamp(base + s.pitch - s.my * .05 + idle * .13 * (1 - Math.cos(s.t * .061 - 1.4 + 1.1)), D < 5 ? -.30 : .03, 1.45);
  const DD = D * lerp(1, wide, w);
  let X = tgt[0] + Math.sin(yaw) * Math.cos(pit) * DD, Y = tgt[1] + Math.sin(pit) * DD, Z = tgt[2] + Math.cos(yaw) * Math.cos(pit) * DD;
  const bf = 1 - sstep(4, 34, D);
  if (bf > 0) { const a = -Z / rN, ro = rN + X - a / TAU; X = lerp(X, ro * Math.cos(a) - rN, bf); Z = lerp(Z, -ro * Math.sin(a), bf); }
  const rho = Math.hypot(X + rN, Z), ca = Math.atan2(-Z, X + rN), lat = Math.abs(rho - (rG - ca / TAU));
  const deadHere = sstep(TURNS - .3, TURNS, yearNow()) + sstep(.3, 0, yearNow());
  Y = Math.max(Y, lerp(lerp(.075, .52 + .40 * Math.max(0, lat - .36), sstep(.15, .36, lat)), .075, clamp(deadHere)));
  const pos = [X, Y, Z], fov = lerp(54, 33, sstep(0, 1, w)) * Math.PI / 180 * (asp < 1 ? 1.12 : 1);
  const near = Math.max(.012, D * .010), farP = Math.max(1600, D * 5);
  const V = M.look(pos, tgt), Pm = M.persp(fov, asp, near, farP), VP = M.mul(Pm, V);
  cam = { pos, vp: VP, ivp: M.inv(VP) };
  // arm and stylus
  const d = armDir(rN), zc = [-d[0], 0, -d[2]], xc = [zc[2], 0, -zc[0]];
  const armMat = M.cols(xc, [0, 1, 0], zc, [0, s.lift, 0]);
  const needle = M.mul(armMat, Float64Array.of(1, 0, 0, 0, 0, ct, -st, 0, 0, st, ct, 0, 0, 0, 0, 1));
  const L = M.pt(needle, [0, .17, 0]).slice(0, 3);
  const lum = s.light * (1 + 3.4 * sstep(3, 14, D)) * (1 + .16 * s.lvl + s.flash * 1.2), lc = s.tint.map(c => c * lum * 1.05);
  const box = M.pt(needle, [0, 26, 0]).slice(0, 3);
  const lampPos = roomPt([-300, 470, 230]), lampDir = norm(roomDir([-300, 440, 260]));
  const lampVP = M.mul(M.persp(.74, 1, 200, 1100), M.look(lampPos, roomPt([0, 35, -35])));
  const speed = s.omega * rN, sN = K.arcOf(phiG);
  const cell = sN / .055, c0 = Math.floor(cell), RN = 210;
  U = {
    uVP: f32(VP), uIVP: f32(cam.ivp), uCam: f32(pos), uRes: f32([T.w, T.h]), uTime: s.t % 3600, uMirror: 1, uRN: rN, uRG: rG,
    uTI: Math.floor(g), uTF: g - Math.floor(g), uPhiOff: TAU * (rN - rG), uW: w, uSpeed: speed, uSmear: speed * Math.min(dt, .05),
    uL: f32(L), uLC: f32(lc), uLvl: s.lvl, uEng: s.engaged ? sstep(.2, 0, s.lift) * clamp(speed / 1.4) : 0, uGZ: sN % (TAU * 10),
    uFogC: f32(s.fog), uFogD: .062 * (1 - sstep(.10, .42, w)), uLamp: sstep(.18, .62, w), uTint: f32(s.fog),
    uRidge: clamp(1 - deadHere), uBoxDir: f32(norm(box)), uBoxAx: f32(norm([needle[4], needle[5], needle[6]])), uAC: ca * (1 - sstep(10, 70, D)),
    uLampVP: f32(lampVP), uLampDir: f32(lampDir), uLampPos: f32(lampPos), uRing: s.ring,
    uRoom: f32(room), uPx: T.h / (2 * Math.tan(fov / 2)), uDisc: TAU * (g - Math.floor(g)), uLabelBlur: s.omega * Math.min(dt, .034) * .9,
    uHornP: f32(hornP), uHornD: f32(hornD), uBreath: s.breath,
    uDA: phiG - win.phiB, uSink: 1, uReed: -1, uReedN: RN, uReedF: cell - c0, uWinR: 30,
    uPl: gemPlanes, uSeed: (s.t * 61.3) % 1, uGlare: .30 * (1 - .55 * sstep(0, .5, w)), uSize: lerp(.42, .16, sstep(0, .4, w)),
    uRip: ripples(phiG, rG, rN),
  };
  populate(phiG, D, pos[1]); U.uDA = phiG - win.phiB;
  U.uWinR = pos[1] < .40 ? 27 : Math.min(38, 22 + D * 1.6); U.uSpark = U.uWinR * .78 * (1 - sstep(7, 17, pos[1]));
  return { armMat: f32(armMat), needle: f32(needle), room: U.uRoom, disc: f32(M.trans(-rN, 0, 0)), g, rG, w, c0, RN, camY: pos[1] };
}

const rip = new Float32Array(48);
let struck = [];          // recent strikes, for ripples and light
function ripples(phiG, rG, rN) {
  rip.fill(0); struck = struck.filter(q => s.t - q.t < 4.5);
  const list = struck.slice(-40).sort((a, b) => b.v * Math.exp(-(s.t - b.t)) - a.v * Math.exp(-(s.t - a.t))).slice(0, 12);
  list.forEach((q, i) => {
    const a = q.f.phi - phiG, r = rG - a / TAU + q.f.u; if (Math.abs(a) > 1) return;
    rip.set([Math.cos(a) * r - rN, -Math.sin(a) * r, s.t - q.t, q.v], i * 4);
  });
  return rip;
}

const additive = on => { if (on) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); } else { gl.disable(gl.BLEND); gl.depthMask(true); } };

function forks(q, F, lods, reeds = true) {
  let o = 0; use(q, U, { uReed: -1 });
  for (let l = 0; l < 3; l++) { if (lods.includes(l)) draw(forkM[l], win.lod[l], o); o += win.lod[l]; }
  if (reeds && F.w < .22 && F.g > 0 && F.g < TURNS - .35) { use(q, { uReed: ((F.c0 - F.RN) % 65536 + 65536) % 65536 }); draw(forkM[2], F.RN * 2, 0); use(q, { uReed: -1 }); }
}
function scenery(F, mir) {
  const u = { uMirror: mir };
  const small = F.w < .55, low = F.camY < .40;
  if (small && F.g > -2) {
    forks(P.fork, F, mir > 0 ? [0, 1, 2] : [0, 1], true);
  }
  // machinery
  use(P.mach, U, u, { uModel: F.needle }); draw(shankM);
  use(P.mach, { uModel: F.armMat }); draw(armM);
  use(P.mach, { uModel: F.room }); draw(roomM);
  use(P.mach, { uModel: F.disc }); draw(discM);
  use(P.gem, U, u, { uModel: F.needle }); draw(gemM);
  // grooves
  const mA = Math.max(-90, Math.ceil(-F.g) - 1), mB = Math.floor(TURNS - F.g) + 1;
  const strip = (q, m, m0, m1, span, k, nq) => { if (m1 < m0) return; use(q, U, u, { uM0: m0, uSpan: span, uK: k, uDQ: 2 / nq }); draw(m, m1 - m0 + 1); };
  const both = (name, q) => {
    if (low) strip(q, strips[name + 'Fine'], Math.max(mA, -1), Math.min(mB, 1), .6, 5, NQ.fine);
    else {
      const a = Math.max(mA, -3), b = Math.min(mB, 3); if (F.w < .6) { strip(q, strips[name + 'Fine'], a, b, Math.PI, 7.2, NQ.fine); strip(q, strips[name + 'Mid'], mA, a - 1, Math.PI, 5.5, NQ.mid); strip(q, strips[name + 'Mid'], b + 1, mB, Math.PI, 5.5, NQ.mid); }
      else strip(q, strips[name + 'Mid'], mA, mB, Math.PI, 3, NQ.mid);
    }
  };
  both('wall', P.wall);
  if (mir > 0) {
    both('water', P.water);
    use(P.plain, U, { uRad: [R0 - 1.2, R0 + 2.3], uSpan: Math.PI }); draw(strips.plain);
    use(P.plain, { uRad: [K.LABEL_R, R0 - TURNS + 1.2] }); draw(strips.plain);
  }
  // sky last, then everything that glows
  use(P.sky, U, u); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(quadVAO); gl.drawArrays(gl.TRIANGLES, 0, 3);
  additive(true);
  use(P.mote, U, u); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.POINTS, 0, mir > 0 ? 5200 : 1800);
  if (s.breath > .01) { use(P.breath, U, u); gl.drawArrays(gl.POINTS, 0, 1500); }
  if (small && F.g > -2) {
    use(P.candle, U, u, { uReed: -1 }); ptBind(0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, win.n);
    if (F.w < .3) { use(P.dust, U, u, { uReed: -1 }); ptBind(0); gl.drawArraysInstanced(gl.POINTS, 0, mir > 0 ? 80 : 34, win.lod[0] + win.lod[1]); }
  }
  if (s.light > .01) { use(P.star, U, u); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  additive(false); gl.depthFunc(gl.LESS);
}

function render(dt) {
  resize(); reset();
  const F = frameSetup(dt);
  gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND);
  bind(shadowT); gl.clear(gl.DEPTH_BUFFER_BIT);
  if (F.w < .45 && s.light > .02 && F.g > -1) forks(P.forkSh, F, [0, 1], F.w < .1);
  if (F.w > .16) {
    bind(lampT); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    for (const [m, md] of [[shankM, F.needle], [armM, F.armMat], [roomM, F.room]]) { use(P.machSh, U, { uModel: md }); draw(m); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  tex('uShadow', shadowT.d); tex('uLampSh', lampT.d); tex('uLabel', labelTex); tex('uRefl', null);
  bind(T.refl); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  scenery(F, -1);
  tex('uRefl', T.refl.t);
  bind(T.ms); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  scenery(F, 1);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.main.f);
  gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(quadVAO);
  const quad = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  tex('uDepth', T.main.d); bind(T.fog); use(P.fog, U, { uMirror: 1 }); quad();
  let src = T.main;
  T.bl.forEach((b, i) => { bind(b); tex('uTex', src.t); use(P.down, { uPix: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); quad(); src = b; });
  for (let i = T.bl.length - 2; i >= 0; i--) {
    const b = T.up[i], from = i === T.bl.length - 2 ? T.bl[i + 1] : T.up[i + 1];
    bind(b); tex('uTex', from.t); tex('uAdd', T.bl[i].t); use(P.up, { uPix: [1 / from.w, 1 / from.h], uMix: .82 }); quad();
  }
  bind(null); tex('uTex', T.main.t); tex('uBloom', T.up[0].t); tex('uFog', T.fog.t);
  use(P.final, { uRes: [canvas.width, canvas.height], uFogPix: [1 / T.fog.w, 1 / T.fog.h], uTime: s.t % 97, uExpo: lerp(1.42, 1.2, F.w), uFade: s.fade ?? 1, uBloomK: lerp(.105, .085, F.w), uFlash: s.flash * .25 }); quad();
  tex('uTex', null); tex('uRefl', null); tex('uDepth', null); tex('uBloom', null); tex('uFog', null);
}


// ---------------------------------------------------------------- what the needle does
const audio = makeAudio({ mute: Q.has('mute') });
let songData = null;
try { // render the band off the main thread
  const src = `import { band } from '${new URL('audio.js', import.meta.url)}'; const b = band(); postMessage(b, [b.buffer]);`;
  const wk = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), { type: 'module' });
  wk.onmessage = e => { songData = e.data; wk.terminate(); }; wk.onerror = () => {};
} catch { /* startSong renders it itself */ }

const W_NEAR = .16;                       // zoom below which forks are heard one at a time
const farOmega = TAU * 78 / 60;
const go = m => { s.mode = m; s.modeT = 0; };
let from = {}, sched = 0, lastS = 0, lastBar = -1, chordBar = -1;

function pickYear(x, y) {                 // screen point to a year on the disc, or null
  const o = cam.pos, p = M.pt(cam.ivp, [x / cssW * 2 - 1, 1 - y / cssH * 2, 1]), d = [0, 1, 2].map(i => p[i] / p[3] - o[i]), k = -o[1] / d[1];
  if (!(k > 0)) return null; const r = Math.hypot(o[0] + d[0] * k + s.rN, o[2] + d[2] * k);
  if (r > R0 + 2.5) return null; return clamp(R0 - r, 0, TURNS - .001);
}
function dropAt(year) {
  audio.start(); s.fresh ||= s.mode === 'idle';
  from = { r: s.rN, lift: Math.max(s.lift, .01), to: Math.floor(year), light: s.light };
  if (s.engaged) { s.spin = s.phi / TAU; s.engaged = false; audio.snd?.thump(audio.snd.ctx.currentTime, false); audio.snd?.stopSong(audio.snd.ctx.currentTime + .03); }
  s.over = false; s.ring = -1; s.dGoal = D_FAR; s.yaw = ((s.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI; go('drop');
}
function land() {
  const f = s.spin - Math.floor(s.spin), g = from.to + f; s.phi = g * TAU; s.engaged = true; s.rN = R0 - g; s.lift = 0;
  sched = lastS = K.arcOf(s.phi); lastBar = chordBar = -1; const a = audio.snd; if (a) { a.thump(a.ctx.currentTime, false); a.startSong(a.ctx.currentTime + .04, songData); }
  go('room');
}
function hold(on) {
  if (on === s.holding) return; s.holding = on;
  if (!on && s.engaged) { s.flash = 1; const a = audio.snd; if (a && zoomW(s.D) < .5) a.thump(a.ctx.currentTime, true); struck.push({ f: { phi: s.phi, u: 0 }, t: s.t, v: 1.6 }); say.once('hold'); }
}

function strikes(v) {                     // ring every fork the needle passes
  const sN = K.arcOf(s.phi), a = audio.snd, w = zoomW(s.D), rate = v / K.SPEED, end = Math.min(sN, K.TOTAL_ARC);
  if (s.phi < TAU * TURNS) {
    if (a && w < .5) {
      const ahead = end + v * .13; sched = Math.max(sched, end - v * .05); if (ahead - sched > 90) sched = ahead - 90;
      const p = Math.min(1, 2.2 / Math.max(rate, .01)), pitch = Math.pow(Math.max(rate, 1), .33);
      for (let n = Math.max(0, Math.floor(sched / K.BAR)); n <= Math.floor(ahead / K.BAR) && n < K.BARS; n++) {
        const b = K.bar(n), t0 = a.ctx.currentTime + (b.s0 - end) / Math.max(v, .1);
        if (n !== chordBar && b.s0 <= ahead && rate < 12) { chordBar = n; a.chord(b.style.tonic, b.chord, Math.max(t0, a.ctx.currentTime)); }
        for (const f of b.forks) if (f.kind !== 4 && f.s > sched && f.s <= ahead && (p >= 1 || f.rand < p * (f.kind === 1 ? 1.5 : .6)))
          a.strike(f.midi, f.vel * (.86 + .28 * f.rand) * (rate > 1.5 ? .7 : 1), f.u * 2.1, a.ctx.currentTime + (f.s - end) / Math.max(v, .1), { kind: f.kind, rate: pitch });
      }
      sched = ahead;
    }
    if (w < .4 && end - lastS < 40) for (let n = Math.max(0, Math.floor(lastS / K.BAR)); n <= Math.floor(end / K.BAR) && n < K.BARS; n++) for (const f of K.bar(n).forks)
      if (f.s > lastS && f.s <= end) { s.lvl = Math.max(s.lvl, f.kind === 4 ? .18 : f.vel); if (f.vel > .3 || f.rand < .3) struck.push({ f, t: s.t, v: f.vel }); }
    const n = clamp(Math.floor(end / K.BAR), 0, K.BARS - 1), md = MOODS[K.bar(n).mood], k = w < .4 ? .035 : .02;
    s.tint = mix3(s.tint, md.l, k); s.fog = mix3(s.fog, md.f, k);
  }
  lastS = end;
}

const FALL = CALM ? 4 : 14;
function update(dt) {
  s.t += dt; s.modeT += dt; const q = s.modeT, w = zoomW(s.D);
  s.lvl *= Math.exp(-dt * 3.2); s.flash *= Math.exp(-dt * 2.6);
  // pointer inertia
  if (!ptr.down) { s.yaw += s.yawV * dt; s.pitch += s.pitchV * dt; const k = Math.exp(-dt * 3); s.yawV *= k; s.pitchV *= k; }
  s.pitch = clamp(s.pitch, -.32, 1.1); s.mx += (ptr.nx - s.mx) * (1 - Math.exp(-dt * 2.5)); s.my += (ptr.ny - s.my) * (1 - Math.exp(-dt * 2.5));

  const near = 1.4 / Math.max(s.rN, 1), goal = Math.exp(lerp(Math.log(near), Math.log(farOmega), sstep(0, 1, w) * .5 + w * .5));
  if (s.mode === 'idle') { s.rN += (PARK - s.rN) * (1 - Math.exp(-dt * 2)); s.lift += (9 - s.lift) * (1 - Math.exp(-dt * 2)); s.light *= Math.exp(-dt * 2); s.motor *= Math.exp(-dt * 1.1); }
  if (s.mode === 'drop') {
    const T = 2.5, a = sstep(0, .70, q / T), b = sstep(.66, 1, q / T); s.motor = Math.max(s.motor, sstep(0, 1.6, q)); s.dGoal = D_FAR;
    s.rN = lerp(from.r, R0 - from.to - .5, a); s.lift = lerp(lerp(from.lift, 9, sstep(0, .25, q / T)), 0, b * b); s.light = Math.max(from.light * (1 - q), b * .8);
    if (q >= T) land();
  } else if (s.engaged) {
    s.motor = Math.min(1, s.motor + dt * .7); s.light += ((s.holding ? .07 : 1) - s.light) * (1 - Math.exp(-dt * (s.holding ? 5 : 11)));
    const lg = s.holding ? .85 : 0; s.lift += (lg - s.lift) * (1 - Math.exp(-dt * (s.holding ? 5 : 26))); if (!s.holding && s.lift < .002) s.lift = 0;
  }
  if (s.mode === 'room' && q > (s.fresh ? 5.2 : 2.6)) { go('fall'); s.fresh = false; }
  if (s.mode === 'fall') {
    const u = clamp(q / FALL), e = u < 1 ? u * u * (3 - 2 * u) * .55 + (1 - Math.pow(1 - u, 2.4)) * .45 * sstep(0, .18, u) : 1;
    s.D = s.dGoal = Math.exp(lerp(Math.log(D_FAR), Math.log(D_NEAR), e)); const k = Math.exp(-dt * 1.2); s.yaw *= k; s.pitch *= k; if (u >= 1) go('valley');
  } else { const k = Math.log(s.dGoal / s.D); s.D *= Math.exp(k * (1 - Math.exp(-dt * 4.2))); }

  const grip = clamp(1 - s.lift / .12); s.omega = s.engaged ? goal * s.motor * grip : farOmega * s.motor;
  if (s.engaged) {
    s.phi += s.omega * dt;
    // On the way down the needle repeats its groove, so you land in the year you picked and not ten years later.
    // The last 60 grooves of the descent take .055 + 7.2 / rN turns, measured.
    if ((s.mode === 'room' || s.mode === 'fall') && s.D > 60 && s.phi >= TAU * (from.to + 1 - (.055 + 7.2 / s.rN) * FALL / 14)) { s.phi -= TAU; lastS = sched = K.arcOf(Math.max(s.phi, 0)); }
    const g = s.phi / TAU; s.rN = Math.max(K.LOCK_R, R0 - g);
    strikes(s.omega * s.rN);
    if (g > TURNS && !s.over) { s.over = true; s.overT = s.t; say.end(); }
    if (g <= TURNS) s.over = false;
    if (s.over) { s.light = Math.min(s.light, lerp(1, .35, clamp((s.t - s.overT) / 6))); if (w > .75 && s.t - s.overT > 9) { s.engaged = false; s.spin = s.phi / TAU; s.over = false; s.dGoal = D_FAR; go('idle'); audio.snd?.stopSong(audio.snd.ctx.currentTime + 1.5); audio.snd?.thump(audio.snd.ctx.currentTime, false); say.room(); } }
  } else { s.spin += s.omega * dt / TAU; s.lvl = 0; }
  const roomPlay = s.engaged && !s.over && w > .5; if (roomPlay) s.lvl = Math.max(s.lvl, .35 + .3 * Math.abs(Math.sin(s.t * 2.93 * 3)) * Math.abs(Math.sin(s.t * 2.93)));
  s.breath += ((roomPlay ? sstep(.45, .8, w) : 0) - s.breath) * (1 - Math.exp(-dt * (roomPlay ? .9 : 1.6)));
  if (audio.snd) { audio.warmUp(); audio.snd.follow({ w, turn: s.omega / farOmega, lifted: s.engaged ? clamp(s.lift / .6) : 0, over: !!s.over, fall: Math.abs(Math.log(s.D / (s.pD || s.D))) / Math.max(dt, .001), lvl: s.lvl, t: s.t }); }
  s.restT += dt; s.idle += ((s.mode === 'valley' && !s.holding && !ptr.down && s.restT > 9 && w < .2 && !CALM ? 1 : 0) - s.idle) * (1 - Math.exp(-dt * (s.restT > 9 ? .35 : 1.6)));
  if (s.restT > 3.5 && w < W_NEAR) canvas.style.cursor = 'none';
  s.pD = s.D; hud(w);
}

// ---------------------------------------------------------------- words
const fmt = n => n.toLocaleString('en-US'), touchy = matchMedia('(pointer: coarse)').matches;
const say = {
  show(id, on) { $(id).classList.toggle('on', on); },
  done: new Set(), t: 0,
  once(k) { this.done.add(k); },
  room() { this.show('intro', true); this.show('fin', false); },
  end() { this.show('fin', true); },
};
const HINTS = [['strum', 'Brush the forks.'], ['hold', 'Hold still to lift the needle.'], ['zoom', touchy ? 'Pinch to climb out.' : 'Scroll to climb out.']];
let hudT = 0, hintT = 0;
function hud(w) {
  const valley = w < W_NEAR && s.engaged && !s.over; say.show('intro', s.mode === 'idle' && !s.over); say.show('ratio', s.mode === 'room' || (s.mode === 'fall' && s.modeT < 1.5) || (s.mode === 'drop' && s.modeT > 2));
  say.show('hud', valley && s.mode !== 'fall'); say.show('hushed', s.holding && valley && s.lift > .4); if (!s.over) say.show('fin', false);
  if (valley && s.mode === 'valley' && !s.holding) hintT += 1 / 60; const h = HINTS.find(q => !say.done.has(q[0])), on = valley && s.mode === 'valley' && !s.holding && h && hintT > 5; if (h && on) $('hint').textContent = h[1]; say.show('hint', !!on);
  if (s.t - hudT < .2) return; hudT = s.t; const T = clamp(yearNow(), 0, TURNS - 1e-4), c = K.rungAt(s.phi);
  $('yr').textContent = `Year ${Math.floor(T)}, day ${Math.floor((T % 1) * 365) + 1}`; if (c) $('cnt').textContent = `${fmt(c.rung)} forks rung. ${fmt(c.total - c.rung)} still standing.`;
}

// ---------------------------------------------------------------- hands
const ptr = { x: 0, y: 0, nx: 0, ny: 0, down: false, moved: 0, t: 0, id: null, in: false }, fingers = new Map(); let pinch = 0, holdTimer = 0;
const inRoom = () => zoomW(s.D) > .72 && ['idle', 'room', 'valley'].includes(s.mode);
const project = p => { const c = M.pt(cam.vp, p); return c[3] <= .01 ? null : [(c[0] / c[3] * .5 + .5) * cssW, (.5 - c[1] / c[3] * .5) * cssH, c[3]]; };
const segDist = (a, b, c, d) => { // closest approach of two screen segments, sampled along the first
  let best = 1e9; for (let i = 0; i <= 6; i++) { const px = lerp(a[0], b[0], i / 6), py = lerp(a[1], b[1], i / 6), dx = d[0] - c[0], dy = d[1] - c[1], t = clamp(((px - c[0]) * dx + (py - c[1]) * dy) / (dx * dx + dy * dy + 1e-6)); best = Math.min(best, Math.hypot(px - c[0] - dx * t, py - c[1] - dy * t)); } return best;
};
function strum(x0, y0, x1, y1) {
  if (zoomW(s.D) > .3 || !cam.vp || !s.engaged) return; const { g, rG } = grooveAt(), phiG = g * TAU, v = Math.max(s.omega * s.rN, .3); let rung = 0;
  for (const f of win.own) {
    const a = f.phi - phiG, since = -a * s.rN; if (since > 6 || since < -9 || s.t - f.touched < .45) continue;
    const r = rG - a / TAU + f.u, x = Math.cos(a) * r - s.rN, z = -Math.sin(a) * r, top = project([x, f.h, z]); if (!top || top[2] > 7) continue; const bot = project([x, 0, z]); if (!bot) continue;
    const tall = Math.hypot(top[0] - bot[0], top[1] - bot[1]); if (tall < 16) continue;
    if (segDist([x0, y0], [x1, y1], top, bot) < 5 + tall * .07) {
      touch(f, s.t); struck.push({ f, t: s.t, v: .7 }); s.lvl = Math.max(s.lvl, .5); const snd = audio.snd;
      if (snd && rung++ < 6) snd.strike(f.midi, .62 / Math.sqrt(rung), (x1 / cssW - .5) * 1.5, snd.ctx.currentTime + (rung - 1) * .022, { kind: 1 }); say.once('strum');
    }
  }
}
const number = $('num');
function hover(x, y) {
  const yr = inRoom() ? pickYear(x, y) : null; s.ring = yr === null ? -1 : R0 - Math.floor(yr) - .5; canvas.style.cursor = yr === null ? '' : 'pointer';
  number.classList.toggle('on', yr !== null); if (yr !== null) { number.textContent = Math.floor(yr); number.style.transform = `translate(${x}px,${y}px)`; } return yr;
}
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); clearTimeout(holdTimer);
  if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); ptr.down = false; hold(false); return; }
  Object.assign(ptr, { x: e.clientX, y: e.clientY, down: true, moved: 0, t: performance.now() }); s.yawV = s.pitchV = 0;
  if (!inRoom() && s.engaged && !s.over) holdTimer = setTimeout(() => { if (ptr.down && ptr.moved < 8) hold(true); }, 380);
});
canvas.addEventListener('pointermove', e => {
  const x = e.clientX, y = e.clientY; ptr.nx = x / cssW * 2 - 1; ptr.ny = y / cssH * 2 - 1; if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [x, y]);
  if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom(Math.log(pinch / d) * 1.6); pinch = d; return; }
  const dx = x - ptr.x, dy = y - ptr.y; if (!ptr.in) { ptr.in = true; ptr.x = x; ptr.y = y; hover(x, y); return; }
  if (ptr.down && !s.holding) { ptr.moved += Math.hypot(dx, dy); if (ptr.moved > 5) { const k = 2.6 / cssH; s.yaw -= dx * k; s.pitch += dy * k * .7; s.yawV = lerp(s.yawV, -dx * k * 60, .3); s.pitchV = lerp(s.pitchV, dy * k * .7 * 60, .3); } }
  if (!s.holding) strum(ptr.x, ptr.y, x, y); ptr.x = x; ptr.y = y; hover(x, y);
});
const lift = e => {
  fingers.delete(e.pointerId); clearTimeout(holdTimer); const tap = ptr.down && ptr.moved < 6 && performance.now() - ptr.t < 500; if (performance.now() - ptr.t < 60 || ptr.moved < 6) s.yawV = s.pitchV = 0; ptr.down = false; hold(false);
  if (e.type === 'pointerup' && tap && inRoom()) { const y = hover(e.clientX, e.clientY); if (y !== null) { number.classList.remove('on'); dropAt(y); } }
};
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('pointerleave', () => { ptr.in = false; if (inRoom()) { s.ring = -1; number.classList.remove('on'); } });
canvas.addEventListener('contextmenu', e => e.preventDefault());
const awake = () => { s.restT = 0; };
for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(ev, awake, { passive: true });
function zoom(k) {
  if (['idle', 'drop', 'room'].includes(s.mode)) return; if (s.mode === 'fall') { if (s.modeT < 1) return; go('valley'); s.dGoal = s.D; }
  s.dGoal = clamp(s.dGoal * Math.exp(k), D_MIN, D_FAR); if (k > 0) say.once('zoom');
}
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(clamp(e.deltaY * (e.deltaMode === 1 ? 24 : 1), -240, 240) * .0021); }, { passive: false });
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat && s.engaged && !s.over && !inRoom()) hold(true); }
  else if (e.key === 'm' || e.key === 'M') quiet();
  else if (e.key === 'ArrowUp' || e.key === '+' || e.key === '=') zoom(-.35); else if (e.key === 'ArrowDown' || e.key === '-') zoom(.35);
  else if (e.key === 'ArrowLeft') s.yawV -= .5; else if (e.key === 'ArrowRight') s.yawV += .5;
  else if (/^\d$/.test(e.key) && inRoom()) { typed = (typed + e.key).slice(-2); clearTimeout(typeT); const y = Math.min(+typed, TURNS - 1); s.ring = R0 - y - .5; typeT = setTimeout(() => { typed = ''; dropAt(y); }, 900); }
});
addEventListener('keyup', e => { if (e.code === 'Space') hold(false); }); addEventListener('blur', () => hold(false));
let typed = '', typeT = 0;
const quiet = () => { const m = audio.toggle(); $('snd').textContent = m ? 'Sound off' : 'Sound on'; $('snd').setAttribute('aria-pressed', String(!m)); };
$('snd').addEventListener('click', quiet);
document.addEventListener('visibilitychange', () => audio.hush(document.hidden));

// ---------------------------------------------------------------- run
let last = 0, slow = 0, fast = 0, avg = 16, cap = 1;
function tick(now) {
  requestAnimationFrame(tick); const raw = now - last; last = now; if (raw > 1000) return; const dt = Math.min(raw / 1000, .05);
  K.countSome(1.5); update(dt); render(dt);
  if (ptr.in && inRoom()) hover(ptr.x, ptr.y); // the camera drifts, so the year under a resting cursor can change
  // trade resolution for smoothness
  avg += (Math.min(raw, 100) - avg) * .06; if (Q.has('scale')) return;
  if (avg > 21) { if (++slow > 45 && scale > .42) { cap = Math.max(.42, scale * .94); scale = Math.max(.42, scale * .88); slow = 0; avg = 17; } } else slow = 0;
  if (avg < 17.2) { if (++fast > 420 && scale < cap) { scale = Math.min(cap, scale * 1.08); fast = 0; } } else fast = 0;
}
populate(s.spin * TAU, s.D, 10); say.room(); requestAnimationFrame(t => { last = t; tick(t); });
document.fonts?.ready.then(() => document.body.classList.add('ready'));
