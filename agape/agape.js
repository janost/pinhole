'use strict';
/* agape
 * A bathhouse built inside a chest. Three hundred limewood bathers sit in the steam with something on their lungs.
 * The pointer is a breath. They have been waiting for one.
 */
(() => {
const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
if (!gl || !gl.getExtension('EXT_color_buffer_float')) { document.body.className = 'dead'; return; }
gl.getExtension('OES_texture_float_linear');
const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
const { sin, cos, abs, min, max, sqrt, PI, floor, exp, atan2, asin, random, hypot, pow } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => mix(b, a, exp(-k * dt)), wrapPi = (a) => a - 2 * PI * floor((a + PI) / (2 * PI)), frac = (x) => x - floor(x);
const h1 = (n) => frac(sin(n * 127.1 + 3.3) * 43758.5453);

// ---- hall dimensions (metres-ish; a bather's head is about one) ------------------------------------
const TIERS = 6, X0 = 3.6, TREAD = 2.25, Y0 = 0.5, RISE = 1.45, SEAT = 1.6, BAY = 4.2;
const VX = 17.55, VY = 12.1, VB = 7.66, RIB = 12.36;
const HALL0 = 2, WALL = -44.2, PERIOD = 70, PIPE0 = 2, PIPEL = 22.5, GS = 14, GY = 7.05, GZ = WALL + 0.17 * GS;
const END = [-35.4, -38.2]; // the lowest troughs stop short of the giant's cheeks
const STAR = [3.4, 19.2, BAY, 0.52];
const pipeT = (z) => clamp(((z > 0 ? z : z + PERIOD) - PIPE0) / PIPEL, 0, 1);
const pathX = (z) => 4.6 * sin(PI * pipeT(z)) ** 2;

// ---- matrices ------------------------------------------------------------------------------------------
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const persp = (f, asp, n, fr) => { const t = 1 / Math.tan(f / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (fr + n) / (n - fr); o[11] = -1; o[14] = (2 * fr * n) / (n - fr); return o; };
const view = (r, u, b, p) => new Float32Array([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -(r[0] * p[0] + r[1] * p[1] + r[2] * p[2]), -(u[0] * p[0] + u[1] * p[1] + u[2] * p[2]), -(b[0] * p[0] + b[1] * p[1] + b[2] * p[2]), 1]);
const inv = (m) => { const o = new Float32Array(16), a = Array.from({ length: 4 }, (_, r) => [m[r], m[4 + r], m[8 + r], m[12 + r], +(r === 0), +(r === 1), +(r === 2), +(r === 3)]); for (let i = 0; i < 4; i++) { let p = i; for (let r = i; r < 4; r++) if (abs(a[r][i]) > abs(a[p][i])) p = r; [a[i], a[p]] = [a[p], a[i]]; const d = a[i][i]; for (let c = 0; c < 8; c++) a[i][c] /= d; for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r][i]; for (let c = 0; c < 8; c++) a[r][c] -= f * a[i][c]; } } for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][4 + c]; return o; };
const norm = (v) => { const l = hypot(...v) || 1; return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---- programs ------------------------------------------------------------------------------------------------
const programs = [];
function program(vs, fs, def = '') {
  const p = gl.createProgram(), add = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s.replace('#version 300 es\n', '#version 300 es\n' + def)); gl.compileShader(h); gl.attachShader(p, h); return h; };
  const o = { p, v: add(gl.VERTEX_SHADER, vs), f: add(gl.FRAGMENT_SHADER, fs), u: {} }; gl.linkProgram(p); programs.push(o); return o;
}
const UNITS = { tCut: 0, tNoise: 1, tAir: 2, tGobo: 3, tShadow: 4 }; // always bound
function finish(o) {
  if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error((gl.getShaderInfoLog(o.v) || '') + (gl.getShaderInfoLog(o.f) || '') + gl.getProgramInfoLog(o.p));
  gl.useProgram(o.p); const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(o.p, i), name = a.name.replace('[0]', ''), l = gl.getUniformLocation(o.p, a.name); if (l) { o.u[name] = l; if (name in UNITS) gl.uniform1i(l, UNITS[name]); } }
  const b = gl.getUniformBlockIndex(o.p, 'Frame'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(o.p, b, 0);
}
const CHEAP = '#define CHEAP\n';
const P = {
  wood: program(SH.woodVS, SH.woodFS), woodR: program(SH.woodVS, SH.woodFS, CHEAP), woodS: program(SH.woodVS, SH.shadowFS),
  vault: program(SH.vaultVS, SH.vaultFS), vaultR: program(SH.vaultVS, SH.vaultFS, CHEAP), water: program(SH.waterVS, SH.waterFS), ripple: program(SH.quadVS, SH.rippleFS),
  air: program(SH.quadVS, SH.airFS), blur: program(SH.quadVS, SH.blurFS), strand: program(SH.strandVS, SH.strandFS), orb: program(SH.orbVS, SH.orbFS),
  down: program(SH.quadVS, SH.downFS), up: program(SH.quadVS, SH.upFS), mix: program(SH.quadVS, SH.mixFS), final: program(SH.quadVS, SH.finalFS),
};
let cur = null; const use = (o) => { if (cur !== o) { gl.useProgram(o.p); cur = o; } return o.u; };
const bindT = (unit, target, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); };

// ---- halls: each swallow leads one chest deeper ------------------------------------------------------------------------
const HALLS = [
  { name: 'Lime', arch: [0.92, 0.88, 0.84], wood: [[0.90, 0.64, 0.37], [0.56, 0.29, 0.12]], water: [0.40, 0.62, 0.52, 0.9], sun: [1.0, 0.74, 0.42, 21], sky: 12, dir: [-0.36, 1, -0.42], top: [0.36, 0.32, 0.33], bot: [0.11, 0.095, 0.065, 3.0], fog: [1.0, 0.93, 0.85, 0.021], glow: [1.0, 0.5, 0.16, 1], orb: [1.0, 0.76, 0.46], grade: [1.05, 0.985, 0.95, 1.12],
    paint: [[0.10, 0.05, 0.03, 0], [0.22, 0.10, 0.045, 0], [0.34, 0.31, 0.28, 0], [0.04, 0.03, 0.03, 0], [0.13, 0.29, 0.32, 0], [0.52, 0.14, 0.07, 0], [0.60, 0.55, 0.44, 0], [0.55, 0.36, 0.09, 0]], root: 50, mode: [0, 2, 4, 5, 7, 9, 11] },
  { name: 'Ash', wood: [[0.62, 0.64, 0.70], [0.27, 0.29, 0.38]], arch: [0.34, 0.38, 0.52], water: [0.045, 0.085, 0.15, 0.6], sun: [0.52, 0.72, 1.0, 14], sky: 9, dir: [0.42, 1, -0.3], top: [0.15, 0.21, 0.33], bot: [0.04, 0.08, 0.15, 3.2], fog: [0.62, 0.78, 1.0, 0.026], glow: [1.0, 0.60, 0.20, 1.15], orb: [1.0, 0.82, 0.56], grade: [1.02, 1, 1.03, 1.2],
    paint: [[0.80, 0.52, 0.17, 1], [0.05, 0.06, 0.10, 0], [0.70, 0.72, 0.78, 0], [0.12, 0.11, 0.16, 0], [0.80, 0.52, 0.17, 1], [0.05, 0.10, 0.24, 0], [0.80, 0.52, 0.17, 1], [0.24, 0.10, 0.22, 0]], root: 45, mode: [0, 2, 3, 5, 7, 8, 10] },
  { name: 'Cherry', wood: [[0.84, 0.43, 0.28], [0.50, 0.17, 0.10]], arch: [0.72, 0.62, 0.62], water: [0.66, 0.34, 0.33, 0.8], sun: [1.0, 0.58, 0.38, 13], sky: 11, dir: [0.5, 1, -0.5], top: [0.36, 0.23, 0.29], bot: [0.19, 0.09, 0.09, 2.4], fog: [1.0, 0.72, 0.66, 0.032], glow: [1.0, 0.8, 0.55, 0.95], orb: [1.0, 0.9, 0.78], grade: [1.02, 0.98, 1, 1.05],
    paint: [[0.20, 0.06, 0.04, 0], [0.62, 0.50, 0.38, 0], [0.09, 0.035, 0.035, 0], [0.45, 0.20, 0.03, 0], [0.72, 0.60, 0.45, 0], [0.04, 0.16, 0.17, 0], [0.80, 0.52, 0.17, 1], [0.62, 0.10, 0.14, 0]], root: 52, mode: [0, 1, 4, 5, 7, 8, 11] },
  { name: 'Whitewashed birch', arch: [0.86, 0.9, 0.95], wood: [[0.98, 0.91, 0.80], [0.70, 0.57, 0.44]], water: [0.13, 0.52, 0.60, 1.4], sun: [1.0, 0.90, 0.72, 13], sky: 13, dir: [-0.2, 1, -0.55], top: [0.46, 0.52, 0.58], bot: [0.10, 0.24, 0.26, 3], fog: [0.86, 0.95, 1.0, 0.026], glow: [1.0, 0.34, 0.20, 1.1], orb: [1.0, 0.72, 0.58], grade: [1.03, 1, 0.97, 1.2],
    paint: [[0.72, 0.28, 0.05, 0], [0.05, 0.035, 0.03, 0], [0.62, 0.45, 0.16, 0], [0.16, 0.07, 0.035, 0], [0.70, 0.09, 0.07, 0], [0.05, 0.26, 0.52, 0], [0.78, 0.52, 0.06, 0], [0.80, 0.36, 0.40, 0]], root: 47, mode: [0, 2, 4, 6, 7, 9, 11] },
  { name: 'Drowned elm', arch: [0.8, 0.85, 0.85], wood: [[0.30, 0.42, 0.34], [0.10, 0.17, 0.155]], water: [0.05, 0.42, 0.36, 2.2], sun: [0.52, 1.0, 0.86, 9.5], sky: 8, dir: [0.15, 1, -0.4], top: [0.14, 0.34, 0.34], bot: [0.06, 0.22, 0.19, 5], fog: [0.55, 1.0, 0.88, 0.036], glow: [0.72, 1.0, 0.36, 1.05], orb: [0.88, 1.0, 0.72], grade: [1, 1, 1, 1.1],
    paint: [[0.05, 0.10, 0.09, 0], [0.55, 0.50, 0.38, 0], [0.12, 0.05, 0.10, 0], [0.30, 0.42, 0.10, 0], [0.62, 0.22, 0.12, 0], [0.70, 0.62, 0.42, 0], [0.16, 0.10, 0.26, 0], [0.62, 0.44, 0.12, 0]], root: 43, mode: [0, 2, 3, 5, 7, 9, 10] },
];
const lerpHall = (a, b, t) => { const L = (x, y) => (Array.isArray(x) ? x.map((q, i) => L(q, y[i])) : typeof x === 'number' ? mix(x, y, t) : x), o = {}; for (const k in a) o[k] = L(a[k], b[k]); return o; };

// ---- textures made from nothing ----------------------------------------------------------------------------------------------
function tex3(n, fmt, data, w = n, h = n, d = n) {
  const t = gl.createTexture(); bindT(9, gl.TEXTURE_3D, t); const [i, f] = fmt === 4 ? [gl.RGBA8, gl.RGBA] : [gl.RG8, gl.RG]; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage3D(gl.TEXTURE_3D, 0, i, w, h, d, 0, f, gl.UNSIGNED_BYTE, data); return t;
}
function noiseTextures() {
  const N = 64, G = (() => { const a = new Float32Array(3 * 4096); for (let i = 0; i < 4096; i++) { const z = random() * 2 - 1, p = random() * 2 * PI, r = sqrt(1 - z * z); a[i * 3] = r * cos(p); a[i * 3 + 1] = r * sin(p); a[i * 3 + 2] = z; } return a; })();
  const perlin = (x, y, z, f, s) => { // tileable with period f
    x *= f; y *= f; z *= f; const i = floor(x), j = floor(y), k = floor(z), u = x - i, v = y - j, w = z - k, U = u * u * u * (u * (u * 6 - 15) + 10), V = v * v * v * (v * (v * 6 - 15) + 10), W = w * w * w * (w * (w * 6 - 15) + 10); let r = 0;
    for (let c = 0; c < 8; c++) { const a = c & 1, b = (c >> 1) & 1, d = c >> 2, q = (((i + a) % f) * 157 + ((j + b) % f) * 113 * 7 + ((k + d) % f) * 271 * 3 + s * 991) & 4095; r += (a ? U : 1 - U) * (b ? V : 1 - V) * (d ? W : 1 - W) * (G[q * 3] * (u - a) + G[q * 3 + 1] * (v - b) + G[q * 3 + 2] * (w - d)); } return r; };
  const cell = (f) => { const p = new Float32Array(f * f * f * 4); for (let i = 0; i < p.length; i++) p[i] = random(); return (x, y, z, o) => { x *= f; y *= f; z *= f; const i = floor(x), j = floor(y), k = floor(z); let b = 9; for (let c = -1; c < 2; c++) for (let d = -1; d < 2; d++) for (let e = -1; e < 2; e++) { const q = (((i + e + f) % f) + f * (((j + d + f) % f) + f * ((k + c + f) % f))) * 4, X = i + e + p[q] - x, Y = (j + d + p[q + 1] - y) * 0.6, Z = k + c + p[q + 2] - z, D = X * X + Y * Y + Z * Z; if (D < b) { b = D; if (o) { o[0] = X; o[1] = Y / 0.6; o[2] = Z; o[3] = p[q + 3]; } } } return b; }; };
  const A = new Uint8Array(N ** 3 * 4), B = new Uint8Array(N ** 3 * 4), c8 = cell(8), c4 = cell(4), o = [0, 0, 0, 0]; const u8 = (x) => clamp(x, 0, 1) * 255;
  for (let k = 0, q = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, q += 4) {
    const x = i / N, y = j / N, z = k / N; const b8 = c8(x, y, z, o); A[q] = u8(o[0] * 0.55 + 0.5); A[q + 1] = u8(o[1] * 0.55 + 0.5); A[q + 2] = u8(o[2] * 0.55 + 0.5); A[q + 3] = u8(o[3]);
    const p4 = perlin(x, y, z, 4, 1), p8 = perlin(x, y, z, 8, 2), p16 = perlin(x, y, z, 16, 3);
    B[q] = u8(0.5 + p4 * 0.95 + p8 * 0.48 + p16 * 0.24); B[q + 1] = u8(0.5 + perlin(x, y, z, 5, 4) * 0.95 + perlin(x, y, z, 11, 5) * 0.5 - p16 * 0.25); B[q + 2] = u8(0.5 + p16 * 0.85 + perlin(x, y, z, 32, 6) * 0.8); B[q + 3] = u8(1.05 - sqrt(c4(x, y, z)) * 0.95 - sqrt(b8) * 0.4 + p8 * 0.6);
  }
  const mk = (d) => { const t = tex3(N, 4, d); gl.generateMipmap(gl.TEXTURE_3D); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; };
  const a = mk(A), b = mk(B); bindT(0, gl.TEXTURE_3D, a); bindT(1, gl.TEXTURE_3D, b);
}
// arc length along the vault from its crown -> point and tangent
const ARC = (() => { const T = []; let s = 0, px = 0, py = VB + VY; for (let i = 0; i <= 600; i++) { const a = (i / 600) * PI / 2, x = VX * sin(a), y = VB + VY * cos(a); s += hypot(x - px, y - py); T.push([s, x, y]); px = x; py = y; } return T; })();
const vaultAt = (s) => { const a = abs(s), sg = s < 0 ? -1 : 1; let i = 1; while (i < ARC.length - 1 && ARC[i][0] < a) i++; const A = ARC[i - 1], B = ARC[i], t = (a - A[0]) / (B[0] - A[0]), l = hypot(B[1] - A[1], B[2] - A[2]); if (a > ARC[600][0]) return [sg * VX, VB - (a - ARC[600][0]), 0, -sg]; return [sg * mix(A[1], B[1], t), mix(A[2], B[2], t), (B[1] - A[1]) / l, (sg * (B[2] - A[2])) / l]; };
let gobo = null;
function makeGobo(dir) {
  const W = 2048, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff';
  const kx = dir[0] / dir[1], kz = dir[2] / dir[1], R = STAR[3], hb = BAY / 2;
  for (let row = -6; row < 12; row++) { const st = ((row % 2) + 2) % 2; for (let i = -7; i < 8; i++) { const s = (i + 0.5 - 0.5 * st) * STAR[0]; if (abs(s) > STAR[1] || abs(s) < 1) continue; const v0 = h1(i * 7.7 + (((row % 4) + 4) % 4) * 3.1 + dir[0] * 9), lum = v0 < 0.36 ? 1 : 0.06 + 0.16 * v0; g.fillStyle = `rgb(${lum * 255},${lum * 255},${lum * 255})`; /* only some holes face the sun */ const [x, y, tx, ty] = vaultAt(s); g.beginPath();
    for (let k = 0; k < 16; k++) { const a = (k * PI) / 8 + PI / 8 * 0, r = R * (k & 1 ? 0.8 : 1.046), u = r * cos(a + PI / 4 * 0), v = r * sin(a), X = x + tx * u, Y = y + ty * u, Z = (row + 0.5) * hb + v; g.lineTo(((X - kx * Y) / 60 + 0.5) * W, ((Z - kz * Y) / 8.4) * H); } g.fill(); } }
  if (!gobo) gobo = gl.createTexture(); bindT(3, gl.TEXTURE_2D, gobo); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
}
// the hall's air: vapour and glow on a coarse grid, stirred on the CPU
const AX = 36, AY = 20, AZ = 52, air = new Float32Array(AX * AY * AZ * 2), airN = new Float32Array(air.length), air8 = new Uint8Array(air.length); let airTex;
const airAt = (x, y, z) => { const i = clamp(floor(x + 18), 0, AX - 1), j = clamp(floor(y), 0, AY - 1), k = clamp(floor(z + 47), 0, AZ - 1); return (i + AX * (j + AY * k)) * 2; };
function stirAir(dt, inhale) {
  const up = clamp(dt * 1.5, 0, 0.45), dv = exp(-dt * (0.3 + inhale * 1.6)), dg = exp(-dt * 2.3), sp = clamp(dt * 2.4, 0, 0.15), sg = clamp(dt * 7, 0, 0.16), R = AX * 2, S = AX * AY * 2;
  for (let k = 0, q = 0; k < AZ; k++) for (let j = 0; j < AY; j++) for (let i = 0; i < AX; i++, q += 2) {
    const l = i ? q - 2 : q, r = i < AX - 1 ? q + 2 : q, b = j ? q - R : q, t = j < AY - 1 ? q + R : q, n = k ? q - S : q, f = k < AZ - 1 ? q + S : q;
    const v = air[q], g = air[q + 1]; airN[q] = (v + (air[b] - v) * up + (air[l] + air[r] + air[n] + air[f] - 4 * v) * sp) * dv; airN[q + 1] = (g + (air[l + 1] + air[r + 1] + air[b + 1] + air[t + 1] + air[n + 1] + air[f + 1] - 6 * g) * sg) * dg;
  }
  air.set(airN); for (let i = 0; i < air.length; i++) air8[i] = min(air[i] * 255, 255);
  bindT(2, gl.TEXTURE_3D, airTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, AX, AY, AZ, gl.RG, gl.UNSIGNED_BYTE, air8);
}

// ---- timber out of the box ----------------------------------------------------------------------------------------------------
const M = {};
async function unpack() {
  const b = Uint8Array.from(atob(window.LIMEWOOD_DATA), (c) => c.charCodeAt(0)); window.LIMEWOOD_DATA = null;
  const D = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  for (const m of window.LIMEWOOD) {
    const V = new Uint8Array(m.nv * 20); for (let c = 0; c < 20; c++) for (let v = 0, p = 0, o = m.v + c * m.nv; v < m.nv; v++) { p = (p + D[o + v]) & 255; V[v * 20 + c] = p; }
    const ni = m.lod.reduce((a, x) => a + x, 0), w = m.wide ? 4 : 2, I = m.wide ? new Uint32Array(ni) : new Uint16Array(ni); for (let i = 0, p = 0; i < ni; i++) { let d = 0; for (let k = 0; k < w; k++) d |= D[m.i + k * ni + i] << (8 * k); p = (p + d) | 0; I[i] = p; }
    const va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW);
    [[3, gl.SHORT, 0], [3, gl.BYTE, 8], [4, gl.UNSIGNED_BYTE, 12], [4, gl.UNSIGNED_BYTE, 16]].forEach(([n, t, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, true, 20, o); });
    for (let i = 4; i < 8; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    const start = []; m.lod.reduce((a, x) => (start.push(a * w), a + x), 0);
    M[m.name] = { ...m, va, start, type: m.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, kind: m.name.startsWith('head') || m.name === 'giant' ? 0 : m.name.startsWith('body') ? 1 : 2, eye: m.eye || [0, 0, 0, 1] };
  }
}
// instances are written into one buffer a frame; a batch remembers mesh, lod and range
const INST = new Float32Array(16 * 4096); let instN = 0; const instBuf = gl.createBuffer();
const put = (px, py, pz, s, q, a, b, c, d, seed, glow, lvl, flag) => { const o = instN++ * 16; INST[o] = px; INST[o + 1] = py; INST[o + 2] = pz; INST[o + 3] = s; INST[o + 4] = q[0]; INST[o + 5] = q[1]; INST[o + 6] = q[2]; INST[o + 7] = q[3]; INST[o + 8] = a; INST[o + 9] = b; INST[o + 10] = c; INST[o + 11] = d; INST[o + 12] = seed; INST[o + 13] = glow; INST[o + 14] = lvl; INST[o + 15] = flag; };
const qy = (a) => [0, sin(a / 2), 0, cos(a / 2)], qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qrot = (q, v) => { const t = cross(q, v), u = cross(q, [t[0] + q[3] * v[0], t[1] + q[3] * v[1], t[2] + q[3] * v[2]]); return [v[0] + 2 * u[0], v[1] + 2 * u[1], v[2] + 2 * u[2]]; };
function drawBatches(list, pr) {
  const u = use(pr); let last = null;
  for (const b of list) {
    const m = b.m; if (!b.n) continue;
    if (last !== m) { gl.bindVertexArray(m.va); gl.uniform1f(u.uS, m.scale); gl.uniform1i(u.uKind, m.kind); if (u.uEye) gl.uniform4fv(u.uEye, m.eye); if (u.uDrop) gl.uniform1f(u.uDrop, m.name === 'giant' ? 0.5 : 0.09); gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); last = m; }
    for (let i = 0; i < 4; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 64, b.o * 64 + i * 16);
    gl.drawElementsInstanced(gl.TRIANGLES, m.lod[b.l], m.type, m.start[b.l], b.n);
  }
}

// ---- carpentry that needs no carving: boards, water ------------------------------------------------------------------------------------
let vaultVA, vaultN, waterVA, waterN;
function buildBoards() {
  const V = [], I = [], z0 = HALL0, z1 = WALL - 0.4, half = ARC[600][0] + 7.6, n = 72;
  for (let i = 0; i <= n; i++) { const s = mix(-half, half, i / n), [x, y, tx, ty] = vaultAt(s); for (const z of [z0, z1]) V.push(x, y, z, ty, -tx, 0, s, z); if (i < n) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  for (const [x0, y0, x1, y1] of [[-18, 4.6, 18, 21], [-18, -3, -3.1, 4.6], [3.1, -3, 18, 4.6]]) { const b = V.length / 8; for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) V.push(x, y, WALL + 0.02, 0, 0, 1, y + 40, x + 100); I.push(b, b + 1, b + 2, b, b + 2, b + 3); } // end wall, open behind the giant's mouth
  vaultVA = gl.createVertexArray(); gl.bindVertexArray(vaultVA); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW);
  [[3, 0], [3, 12], [2, 24]].forEach(([c, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, c, gl.FLOAT, false, 32, o); }); vaultN = I.length;
  const W = [], quad = (x0, x1, y, za, zb, t) => { W.push(x0, y, za, t, x1, y, za, t, x1, y, zb, t, x0, y, za, t, x1, y, zb, t, x0, y, zb, t); };
  quad(-X0 - 0.25, X0 + 0.25, 0, HALL0 + 0.5, -35, -1); quad(-8.6, 8.6, 0, -35, WALL + 1, -1); quad(-4, 12, 0, 26.5, HALL0 + 0.5, -1); quad(-4, 12, 0, WALL + 1, WALL - 26, -1);
  for (let k = 0; k < TIERS; k++) for (const s of [1, -1]) { const a = s * (X0 + k * TREAD + 0.3), b = s * (k === TIERS - 1 ? VX : X0 + (k + 1) * TREAD + 0.15); quad(min(a, b), max(a, b), Y0 + k * RISE - 0.12, HALL0, END[k] || WALL, k); }
  waterVA = gl.createVertexArray(); gl.bindVertexArray(waterVA); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(W), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); waterN = W.length / 4;
}
const strandSeg = 48; let strandVA, strandBuf, orbVA, orbBuf; const strandD = new Float32Array(8 * 400), MOTES = 90, orbD = new Float32Array(8 * (MOTES + 2));
function buildLights() {
  const T = []; for (let i = 0; i <= strandSeg; i++) T.push(i / strandSeg, -1, i / strandSeg, 1);
  strandVA = gl.createVertexArray(); gl.bindVertexArray(strandVA); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(T), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  strandBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, strandBuf); gl.bufferData(gl.ARRAY_BUFFER, strandD.byteLength, gl.DYNAMIC_DRAW); for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); }
  orbVA = gl.createVertexArray(); gl.bindVertexArray(orbVA); orbBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, orbBuf); gl.bufferData(gl.ARRAY_BUFFER, orbD.byteLength, gl.DYNAMIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); }
}

// ---- the congregation ---------------------------------------------------------------------------------------------------------------------
const HEADN = ['burgher', 'moustache', 'elder', 'bun', 'kerchief', 'felt', 'turban', 'bishop', 'king', 'tommy', 'child', 'bowler'], BODYN = ['spare', 'stout', 'matron', 'plain', 'folded'];
const F = [];
function seat() {
  F.length = 0; let id = 0, prev = -1;
  for (let k = 0; k < TIERS; k++) for (const s of [1, -1]) for (let j = 0; j < 40; j++) {
    const z = -(j + 0.5) * SEAT + 0.8 - 0.8; if (z < (k === 0 ? -33.5 : k === 1 ? -36.5 : k === 2 ? -39 : -42)) break;
    id++; const r = (n) => h1(id * 1.37 + n * 17.7); let h; do { h = floor(random() * 12); } while (h === prev); if ((h === 7 || h === 8) && random() < 0.45) h = floor(random() * 7); prev = h;
    const lady = h === 3 || h === 4 || h === 6; let b = lady ? (r(1) < 0.7 ? 2 : 3) : h === 0 ? 1 : h === 10 ? (r(1) < 0.5 ? 0 : 4) : [0, 0, 1, 3, 4, 0][floor(r(1) * 6)];
    const rim = b < 2, turn = rim ? 0.1 + 0.1 * r(2) : 0.5 + 0.45 * r(2), sc = (h === 10 ? 0.84 : 0.93) + 0.08 * (r(3) - 0.5);
    const lvl = Y0 + k * RISE - 0.12; F.push({ id, h, b, k, s, x: s * (X0 + k * TREAD + 0.76 * sc), y: lvl + 0.12 + 1.13 * sc + (rim ? 0 : -0.1 * r(4)), z, sc, yaw: s > 0 ? -PI / 2 + turn : PI / 2 - turn, lvl, seed: id * 0.731 + 1 });
  }
  for (let i = 0; i < 9; i++) { id++; const s = i % 2 ? 1 : -1, sc = 0.92; F.push({ id, h: floor(random() * 12), b: 3 + (i % 2), k: -1, s, x: s * (2.35 + 0.35 * h1(id)), y: 1.0, z: -4.2 - i * 3.15 - h1(id + 4) * 1.4, sc, yaw: -s * (0.5 + 0.4 * h1(id + 9)), lvl: 0, seed: id * 0.731 + 1 }); }
  for (const f of F) Object.assign(f, { hy: 0, hp: 0.35, hr: 0, vy: 0, vp: 0, jaw: 0.02, vj: 0, lid: 0.95, glow: 0, breath: 0, awake: 0, wakeAt: 1e9, att: 0, startle: 0, cough: 0, coughT: 0, immune: 0, speed: 3.2 + 3 * h1(f.id + 40), lazy: h1(f.id + 50), voice: f.id % 4, my: 0, ph: h1(f.id + 60) * 6.28, blink: 2 + 5 * h1(f.id + 70), knocked: 0, mouth: [f.x, f.y, f.z], ey: 0, ep: 0 });
}
const G = { jaw: 0, vj: 0, lid: 0.98, ey: 0, ep: 0, awake: 0, glow: 0 };
const ducks = Array.from({ length: 4 }, (_, i) => ({ x: (h1(i + 3) - 0.5) * 3, z: -6 - i * 6.5, a: h1(i) * 6, va: 0, vx: 0, vz: 0 }));

const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
// ---- state ---------------------------------------------------------------------------------------------------------------------------------------
const S = { t: 0, hall: 0, z: 19, vz: 0, want: 0, mode: 'pipe', mt: 0, inhale: 0, holding: false, blast: 0, wave: 99, waveA: 0, knock: null, sing: 0, calm: 0, orb: [0, 2, 8], ov: [0, 0, 0], orbE: 1, mx: 0, my: 0.1, tx: 0, ty: 0.1, idle: 99, auto: true, autoT: 0, song: 0, fade: 0, key: 0, face: 0, shake: 0, swallowed: 0, gloom: 0, dusk: 0, flow: 0, started: false };
let cam = [0, 2, 19], camR, camU, camB, fov = 0.98;
const fovy = () => { const a = canvas.clientWidth / canvas.clientHeight; return a > 1.3 ? fov : 2 * Math.atan(Math.tan(fov / 2) * min(1.3 / a, 1.75)); }; // tall screens look wider, not narrower
const choir = window.Choir ? new window.Choir() : null;
const say = (k, ...a) => { if (choir) choir[k](...a); };

function pointerRay() { const t = Math.tan(fovy() / 2), a = W / H, x = S.mx * t * a, y = S.my * t; return norm([0, 1, 2].map((i) => camR[i] * x + camU[i] * y - camB[i])); }
function hitHall(d) { // first of: slope of heads, water, vault, giant, or a comfortable distance
  let t = 15; const chk = (nx, ny, c) => { const den = nx * d[0] + ny * d[1], num = c - (nx * cam[0] + ny * cam[1]); if (abs(den) > 1e-4) { const q = num / den; if (q > 0.5 && q < t) t = q; } };
  const m = RISE / TREAD; chk(-m, 1, Y0 + 1.15 - m * (X0 + 0.7)); chk(m, 1, Y0 + 1.15 - m * (X0 + 0.7)); chk(0, 1, 0.5); return max(t * 0.86, 1.6);
}

// what a bather does with its neck, eyes, lids and jaw this instant
function tend(f, dt, gz, env) {
  const t = S.t, dx = gz[0] - f.x, dy = gz[1] - f.y - 0.05, dz = gz[2] - f.z, d = hypot(dx, dz);
  if (f.awake < 1 && t > f.wakeAt) { if (f.awake === 0) { f.awake = 1; f.startle = max(f.startle, 0.55); if (f.z > cam[2] - 16 && random() < 0.3) say('gasp', f.x / 16, f.voice); } }
  const up = f.awake; let ty, tp;
  let turnOnGiant = S.mode === 'wake' ? ss(1.0, 1.5, S.mt - (f.lazy * 0.5 + (f.z - cam[2]) * -0.012)) * (1 - ss(4.6, 5.2, S.mt - f.lazy * 0.5)) : 0;
  let wx = dx, wy = dy, wz = dz; if (turnOnGiant > 0.5) { wx = 0 - f.x; wy = 7 - f.y; wz = -36 - f.z; }
  const yaw = wrapPi(atan2(wx, wz) - f.yaw), pit = -atan2(wy, hypot(wx, wz));
  const wander = 0.05 * sin(t * 0.7 + f.ph) + 0.03 * sin(t * 1.9 + f.ph * 3);
  ty = up ? clamp(yaw, -1.4, 1.4) + wander : 0.12 * sin(f.ph) + 0.03 * sin(t * 0.5 + f.ph); tp = up ? clamp(pit, -0.62, 0.5) : 0.42 + 0.05 * sin(t * 0.9 + f.ph);
  // breath in: heads tip back
  tp -= S.inhale * 0.3 * up; if (f.blast > 0) tp -= f.blast * 0.18;
  if (f.cough > 0) { f.coughT += dt; const c = f.coughT * 3.1, k = floor(c), p = frac(c); if (k >= 3) { f.cough = 0; } else { tp += 0.5 * exp(-p * 5) * (1 - k * 0.2); f.cj = exp(-p * 7); if (k !== f.ck) { f.ck = k; const o = airAt(...f.mouth); air[o] = min(air[o] + 0.5, 1.2); if (f.z > cam[2] - 26) say('cough', clamp(f.x / 14, -1, 1), clamp(1 - (cam[2] - f.z) / 30, 0.1, 1), f.voice); } } } else f.cj = 0;
  const st = f.speed * f.speed, dd = 2 * f.speed * 0.72; f.vy += ((ty - f.hy) * st * 4 - f.vy * dd * 2) * dt; f.hy += f.vy * dt; f.vp += ((tp - f.hp) * st * 4 - f.vp * dd * 2) * dt; f.hp += f.vp * dt;
  f.hr = damp(f.hr, up ? 0.12 * sin(f.ph * 2) + f.vy * 0.03 : 0.1 * sin(f.ph), 4, dt);
  f.ey = damp(f.ey, clamp(yaw - f.hy, -0.62, 0.62), 14, dt); f.ep = damp(f.ep, clamp(-pit + f.hp, -0.45, 0.5), 14, dt);
  // attention: how near the breath is to this face, as they see it
  const o = S.orb, ox = o[0] - f.x, oy = o[1] - f.y, oz = o[2] - f.z, or = hypot(ox, oy, oz); f.att = damp(f.att, up * exp(-or * or / 9), 6, dt);
  // song
  const ph = env(f), sing = up * S.song * ph; f.startle = max(0, f.startle - dt * 1.1); f.blast = max(0, (f.blast || 0) - dt * 0.45);
  let j = up ? 0.05 + 0.16 * f.lazy * S.song + 0.34 * sing + 0.42 * f.att : 0.05 + 0.05 * sin(t * 0.9 + f.ph); j = max(j, 0.62 * ss(0, 0.35, f.startle), 0.6 * S.inhale * up, 0.68 * ss(0, 0.4, f.blast), f.cj * 0.5);
  f.vj += ((j - f.jaw) * 190 - f.vj * 17) * dt; f.jaw += f.vj * dt; if (f.jaw < 0.012) { if (f.vj < -0.9 && f.z > cam[2] - 14) say('clack', clamp(f.x / 14, -1, 1), min(-f.vj / 5, 1)); f.jaw = 0.012; f.vj = abs(f.vj) * 0.25; }
  f.blink -= dt; if (f.blink < 0) f.blink = 2 + 6 * random(); const bl = f.blink < 0.13 ? 1 : 0; const lid = up ? mix(0.16 * f.lazy + 0.02, -0.55, clamp(f.att * 1.2 + f.startle * 2 + S.inhale + f.blast * 2 + sing * 0.3 + turnOnGiant, 0, 1)) : 0.96;
  f.lid = damp(f.lid, bl ? 0.95 : lid, bl ? 40 : up ? 11 : 3, dt);
  f.glow = damp(f.glow, up * (0.08 + 0.42 * sing + 0.75 * f.att) * (1 - S.inhale * 0.92), 5, dt); f.gl = max(f.glow, f.blast * 4.5); f.breath = damp(f.breath, up ? S.inhale * 1.5 + 0.5 * (1 - ph) * S.song + 0.12 * sin(t * 1.4 + f.ph) : 0.35 + 0.35 * sin(t * 0.9 + f.ph), 3, dt);
  const q = airAt(...f.mouth); air[q] = min(air[q] + (sing * 0.55 + f.blast * 1.8) * dt, 1.3); air[q + 1] = min(air[q + 1] + f.gl * 1.5 * dt, 1.1);
}
function catchCough(f, d) { if (f.immune > S.t || !f.awake) return; f.immune = S.t + 9 + 6 * random(); f.coughAt = S.t + d; }

function knockAt(p, a) { S.knock = { p, r: 0, a }; say('knock', clamp(p[0] / 12, -1, 1), a); }
function step(dt) {
  S.t += dt; S.mt += dt; const t = S.t; S.idle += dt; S.flow += dt * (0.5 + S.inhale * 1.6);
  if (S.idle > 14) { S.auto = true; } if (S.auto) { S.autoT += dt; const a = S.autoT; S.tx = 0.62 * sin(a * 0.43 + 0.6) + 0.22 * sin(a * 1.13); S.ty = 0.02 + 0.24 * sin(a * 0.61) + 0.1 * sin(a * 1.7 + 2); }
  S.mx = damp(S.mx, S.tx, 7, dt); S.my = damp(S.my, S.ty, 7, dt);

  // --- where we are ---
  if (S.mode === 'pipe') { const target = S.z > 6 ? -5.4 : -3.2 * ss(-1.2, 6, S.z) - 0.15; S.vz = damp(S.vz, target, 1.3, dt); S.z += S.vz * dt; if (S.z < 1.5 && S.z > -30) { S.mode = 'hall'; S.mt = 0; S.want = -1.5; if (S.swallowed < 2) setTimeout(() => S.mode === 'hall' && !S.holding && hint(HOLD), 1800); } }
  else if (S.mode === 'hall') {
    if (!S.holding) S.want = max(S.want - dt * 0.26, -21); S.want = clamp(S.want, -21, 0.5); S.vz = clamp((S.want - S.z) * 0.8, -5, 5); S.z = damp(S.z, S.want, 0.85, dt);
    if (S.auto && S.mt > 34 && S.idle > 30 && S.inhale === 0) { S.holding = S.autoHold = true; }
    if (S.holding) S.inhale = min(S.inhale + dt / 5.2, 1); else if (S.inhale > 0) release();
    if (S.autoHold && S.inhale >= 1) { S.autoHold = S.holding = false; }
  } else if (S.mode === 'wake') wake(dt);
  if (S.mode === 'gulp') { S.vz = damp(S.vz, S.z > -46 ? -9.5 : -6.5, 0.55, dt); S.z += S.vz * dt; if (S.z < -57.5) nextHall(); }
  S.shake = damp(S.shake, 0, 1.6, dt); S.blast = damp(S.blast, 0, 1.1, dt); S.dusk = damp(S.dusk, S.mode === 'gulp' || (S.mode === 'wake' && S.mt > 2) ? 0.72 : 0, S.mode === 'pipe' ? 9 : 0.9, dt); S.gloom = max(S.inhale, S.dusk) > S.gloom ? max(S.inhale, S.dusk) : damp(S.gloom, S.inhale, S.mode === 'wake' ? 0.42 : 0.7, dt);

  // camera
  const z = S.z, x = pathX(z), hallness = ss(5, 0, z) * ss(-47, -41, z), dxz = (pathX(z - 1.2) - pathX(z + 0.4)) / 1.6; const bob = sin(t * 0.7) * 0.05; const sh = CALM ? 0 : S.shake; const jig = (k) => (sin(t * 23 * k) + sin(t * 31 * k + 1)) * 0.5 * sh;
  cam = [x + S.mx * 0.55 * hallness + jig(1) * 0.05, mix(1.75, 2.15 + S.my * 0.5, hallness) + bob + jig(1.2) * 0.05, z];
  const yaw = atan2(dxz, 1) * (1 - hallness * 0.9) + S.mx * 0.2 + jig(0.8) * 0.006, pitch = mix(0.0, 0.105, hallness) + S.my * 0.12 + 0.012 * sin(t * 0.4) + S.look * hallness + jig(0.9) * 0.006, roll = -S.mx * 0.012 + 0.006 * sin(t * 0.5) - dxz * 0.12 * (1 - hallness);
  const cp = cos(pitch), f = [sin(yaw) * cp, sin(pitch), -cos(yaw) * cp]; camB = [-f[0], -f[1], -f[2]]; let r = norm(cross(f, [sin(roll), cos(roll), 0])); camR = r; camU = cross(r, f); fov = damp(fov, 0.98 - S.inhale * 0.13 + (S.mode === 'gulp' ? 0.22 : 0) + S.blast * 0.05, 2.5, dt);

  // --- the breath ---
  const d = pointerRay(); let rt = hitHall(d); const pipeish = 1 - hallness; if (S.mode === 'gulp' || S.mode === 'pipe') rt = mix(rt, 3.6, pipeish);
  const goal = [0, 1, 2].map((i) => cam[i] + d[i] * rt); if (S.mode === 'pipe' || pipeish > 0.02) { goal[0] = mix(goal[0], pathX(goal[2]) + S.mx * 1.1, pipeish); goal[1] = clamp(goal[1], 0.7, 20); } goal[1] = max(goal[1], 0.45);
  for (let i = 0; i < 3; i++) { S.ov[i] += ((goal[i] - S.orb[i]) * 46 - S.ov[i] * 10.5) * dt; S.orb[i] += S.ov[i] * dt; } if (S.orb[2] > cam[2] - 1.2) S.orb[2] = cam[2] - 1.2;
  S.orbE = damp(S.orbE, S.mode === 'gulp' ? 1.6 : 1.25 + S.inhale * 5 + S.blast * 7, 5, dt);
  const gt = clamp(rt * 0.6, 3.2, 8), gz = [0, 1, 2].map((i) => cam[i] + d[i] * gt); if (S.mode === 'gulp') { gz[0] = cam[0]; gz[1] = cam[1]; gz[2] = cam[2] + 0.4; }

  // --- song and contagion ---
  let awake = 0; for (const q of F) awake += q.awake; const w = awake / F.length; S.wake = w;
  S.song = damp(S.song, S.mode === 'wake' ? (S.mt < 1.1 ? 1 : S.mt < 4.4 ? 0 : 1) : S.mode === 'gulp' ? 1 : S.mode === 'hall' ? ss(0.03, 0.5, w) * (1 - S.inhale) : 0, S.inhale > 0 ? 4 : 1.2, dt);
  const cyc = t / 7.2, env = (q) => { const p = frac(cyc + q.voice * 0.07 + q.lazy * 0.05 + (q.k + 1) * 0.02); return ss(0.02, 0.2, p) * (1 - ss(0.72, 0.95, p)) * (0.75 + 0.25 * sin(t * (2.2 + q.voice * 0.6) + q.ph)); };
  if (S.knock) { const k = S.knock, r0 = k.r; k.r += dt * 15; for (const q of F) { const a = hypot(q.x - k.p[0], q.y - k.p[1], q.z - k.p[2]); if (a >= r0 && a < k.r) { q.wakeAt = min(q.wakeAt, t); if (q.awake) { q.startle = max(q.startle, (0.95 * k.a) / (1 + a * 0.05)); if (a < 4 && random() < 0.55) catchCough(q, 0.35 + random() * 0.8); } } } if (k.r > 50) S.knock = null; }
  if (S.wave < 60) { const a = S.wave; S.wave += dt * 21; for (const q of F) { const e = -q.z + S.waveZ; if (e >= a && e < S.wave) { q.blast = S.waveA; q.awake = 1; q.wakeAt = 0; } } }
  if (S.mode === 'hall') for (const q of F) { if (!q.awake && q.wakeAt > 1e8) { const a = hypot(S.orb[0] - q.x, S.orb[1] - q.y, S.orb[2] - q.z); if (a < 4.2) q.wakeAt = t + a * 0.12; } else if (q.awake && !q.told) { q.told = 1; for (const p of F) if (!p.awake && p.wakeAt > 1e8 && abs(p.x - q.x) + abs(p.z - q.z) * 0.8 < 3.6 && random() < 0.6) p.wakeAt = t + 0.35 + random() * 1.3; } }
  for (const q of F) if (q.coughAt && t > q.coughAt) { q.coughAt = 0; q.cough = 1; q.coughT = 0; q.ck = -1; for (const p of F) if (p !== q && abs(p.x - q.x) + abs(p.z - q.z) < 3.4 && random() < 0.27) catchCough(p, 0.5 + random() * 1.1); }
  if (S.mode === 'hall' && random() < dt * 0.1 * w) catchCough(F[floor(random() * F.length)], 0);
  for (const q of F) tend(q, dt, gz, env);
  stirAir(dt, S.inhale);

  // the giant
  G.vj += (((G.want || 0) - G.jaw) * 9 - G.vj * 4.2) * dt; G.jaw += G.vj * dt; G.lid = damp(G.lid, G.wantLid ?? 0.98, 1.6, dt); G.ey = damp(G.ey, clamp(atan2(S.orb[0], 36 + S.orb[2] + 6) * 1.6, -0.6, 0.6), 5, dt); G.ep = damp(G.ep, -0.12, 3, dt); S.key = damp(S.key, (G.glowW || 0) * mix(0.16, 1, ss(-37, -27, S.z)), 1.6, dt); S.face = damp(S.face, G.faceW ?? 0.32, 1.2, dt); G.glow = damp(G.glow, (G.glowW ? 0.3 : 0), 1.5, dt);
  for (const q of ducks) { const ax = S.orb[0] - q.x, az = S.orb[2] - q.z, a = hypot(ax, az); const want = atan2(ax, az); q.va += (wrapPi(want - q.a) * 0.5 * exp(-a * 0.12) - q.va * 0.9) * dt; q.a += q.va * dt; const sw = 0.12 + S.blast * 1.4 * -1; q.vx = damp(q.vx, sin(q.a) * sw, 1, dt); q.vz = damp(q.vz, cos(q.a) * sw, 1, dt); q.x = clamp(q.x + q.vx * dt, -1.5, 1.5); q.z = clamp(q.z + q.vz * dt, -31, -2); }
  motes(dt); ripples(dt);
  if (choir) choir.update(dt, { song: S.song, inhale: S.inhale, blast: S.blast, wake: w, pipe: 1 - hallness, phase: frac(cyc), chord: floor(cyc), hall: HALLS[S.hall % HALLS.length], swell: S.mode === 'gulp' || (S.mode === 'wake' && S.mt > 4.6) ? 1 : 0, near: nearestVoices() });
  S.fade = damp(S.fade, 1, 0.8, dt);
}
function nearestVoices() { let b = null, bd = 0.25; for (const f of F) if (f.att > bd) { bd = f.att; b = f; } return b ? { id: b.id, voice: b.voice, pan: clamp(b.x / 10, -1, 1), a: b.att, h: b.h } : null; }
function release() {
  const a = S.inhale; S.inhale = 0; S.blast = a; S.wave = 0; S.waveZ = cam[2]; S.waveA = 0.35 + a * 0.65; S.shake = max(S.shake, a * 0.9); S.sweep = { z: cam[2], a: 0.1 + a * 0.22 }; say('exhale', a);
  if (a >= 0.985) { S.mode = 'wake'; S.mt = 0; S.woke = {}; hint(); } else if (S.swallowed < 2 && a > 0.12 && !S.auto) { hint('Longer.'); setTimeout(() => S.mode === 'hall' && !S.holding && hint(HOLD), 2600); }
}
S.look = 0;
function wake(dt) { // everyone exhales; silence; the end wall opens its eyes
  const t = S.mt, once = (k, at, fn) => { if (t > at && !S.woke[k]) { S.woke[k] = 1; fn(); } };
  S.want = mix(S.want, -21, 1 - exp(-dt * 0.35)); S.z = damp(S.z, S.want, 0.5, dt); S.vz = -0.6; S.look = damp(S.look, ss(1.4, 2.6, t) * 0.055, 1.5, dt);
  once('hush', 1.2, () => { say('hush'); }); once('lids', 2.3, () => { G.wantLid = 0.1; G.faceW = 0.6; say('creak', 1); S.shake = 0.35; }); once('wide', 4.0, () => { G.wantLid = -0.42; });
  once('jaw', 4.7, () => { G.want = 0.6; G.glowW = 620; say('maw'); S.shake = 1.1; S.sweep = { z: -36, a: 0.3, back: 1 }; for (const f of F) { f.startle = 1; } }); once('suck', 6.6, () => { S.mode = 'gulp'; S.vz = -0.8; define(S.swallowed + 1); });
}
function nextHall() {
  S.z += PERIOD; S.orb[2] += PERIOD; S.hall++; S.swallowed++; S.mode = 'pipe'; S.mt = 0; S.look = 0; Object.assign(G, { jaw: 0, vj: 0, want: 0, lid: 0.98, wantLid: 0.98, glowW: 0, glow: 0, faceW: 0.32 }); S.key = 0; S.inhale = 0; S.holding = S.autoHold = false; S.wave = 99; air.fill(0); seat(); makeGobo(HALLS[S.hall % HALLS.length].dir); S.idle = max(S.idle, 0); for (const m of moteS) m.p[2] += PERIOD; say('descend', HALLS[S.hall % HALLS.length]);
}

// sparks that trail the breath
const moteS = Array.from({ length: MOTES }, (_, i) => ({ p: [0, 2, 8], v: [0, 0, 0], l: random(), s: 0.4 + random() }));
function motes(dt) { const o = S.orb; for (const m of moteS) { m.l -= dt * (0.35 + 0.5 * m.s); if (m.l < 0) { m.l = 1; const a = random() * 6.28, b = random() * 2 - 1, r = 0.12; m.p = [o[0] + r * cos(a), o[1] + r * b, o[2] + r * sin(a)]; m.v = [S.ov[0] * 0.25 + cos(a) * 0.4, S.ov[1] * 0.25 + 0.15 + b * 0.3, S.ov[2] * 0.25 + sin(a) * 0.4]; } const k = S.blast * 6, t = S.t; for (let i = 0; i < 3; i++) { const e = m.p[i] - o[i]; m.v[i] += (sin(m.p[(i + 1) % 3] * 2.3 + t * 1.3 + i) * 0.7 + e * k - S.inhale * e * 4) * dt; m.v[i] *= exp(-dt * 1.1); m.p[i] += m.v[i] * dt; } } }
const drops = new Float32Array(48); let dropI = 0; const drop = (x, z, r, a) => { drops.set([x, z, r, a], dropI * 4); dropI = (dropI + 1) % 12; };
function ripples(dt) {
  if (random() < dt * 3) drop((random() - 0.5) * 6.6, cam[2] - 2 - random() * 26, 0.12, -0.35);
  if (S.orb[1] < 1.3 && abs(S.orb[0]) < 3.8) drop(S.orb[0], S.orb[2], 0.35, 0.05 * hypot(S.ov[0], S.ov[2]) * dt * 14); for (const q of ducks) if (random() < dt * 6) drop(q.x, q.z, 0.3, 0.03);
  for (const f of F) if (f.k < 0 && random() < dt * 4) drop(f.x, f.z, 0.45, 0.05 * sin(S.t * 2 + f.ph));
  if (S.sweep) { S.sweep.z += (S.sweep.back ? 1 : -1) * dt * 16; if (S.sweep.z < -48 || S.sweep.z > 12) S.sweep = null; }
}

// ---- targets ---------------------------------------------------------------------------------------------------------------------------------------------------
let W = 0, H = 0, scale = 0.8, T = null; const SAMPLES = min(4, gl.getParameter(gl.MAX_SAMPLES));
const t2 = (w, h, i, f, ty, filt = gl.LINEAR) => { const t = gl.createTexture(); bindT(9, gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, ty, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filt], [gl.TEXTURE_MAG_FILTER, filt], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
const hdr = (w, h) => t2(w, h, gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT), hdra = (w, h) => t2(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT), dep = (w, h) => t2(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
const fbo = (c, d) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (c) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); return f; };
const SM = { t: null, f: null }, RP = { a: null, b: null };
function fixedTargets() {
  SM.t = dep(2048, 2048); bindT(4, gl.TEXTURE_2D, SM.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); SM.f = fbo(null, SM.t); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  for (const k of ['a', 'b']) { const t = t2(96, 864, gl.RG16F, gl.RG, gl.HALF_FLOAT); RP[k] = { t, f: fbo(t) }; gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
}
function resize(force) {
  const dpr = min(devicePixelRatio || 1, 2), cw = max(canvas.clientWidth, 2), ch = max(canvas.clientHeight, 2), k = min(1, 1080 / (ch * dpr)); const fw = Math.round(cw * dpr * k), fh = Math.round(ch * dpr * k);
  if (canvas.width !== fw || canvas.height !== fh) { canvas.width = fw; canvas.height = fh; force = true; }
  const w = max(2, Math.round(fw * scale)), h = max(2, Math.round(fh * scale)); if (!force && T && T.w === w && T.h === h) return; W = w; H = h;
  if (T) { for (const t of T.tex) gl.deleteTexture(t); for (const f of T.fb) gl.deleteFramebuffer(f); T.rb.forEach((r) => gl.deleteRenderbuffer(r)); }
  const tex = [], fb = [], rb = [], K = (x) => (tex.push(x), x), Q = (x) => (fb.push(x), x); const N = { w, h, tex, fb, rb };
  N.msC = gl.createRenderbuffer(); N.msD = gl.createRenderbuffer(); rb.push(N.msC, N.msD); gl.bindRenderbuffer(gl.RENDERBUFFER, N.msC); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, SAMPLES, gl.R11F_G11F_B10F, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, N.msD); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, SAMPLES, gl.DEPTH_COMPONENT24, w, h);
  N.ms = Q(gl.createFramebuffer()); gl.bindFramebuffer(gl.FRAMEBUFFER, N.ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, N.msC); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, N.msD);
  N.c = K(hdr(w, h)); N.d = K(dep(w, h)); N.res = Q(fbo(N.c, N.d)); N.c2 = K(hdr(w, h)); N.f2 = Q(fbo(N.c2));
  const mw = (w / 2) | 0, mh = (h / 2) | 0; N.mw = mw; N.mh = mh; N.m = K(hdr(mw, mh)); N.md = K(dep(mw, mh)); N.mf = Q(fbo(N.m, N.md));
  const aw = max(2, (w / 3) | 0), ah = max(2, (h / 3) | 0); N.aw = aw; N.ah = ah; N.a = K(hdra(aw, ah)); N.af = Q(fbo(N.a)); N.a2 = K(hdra(aw, ah)); N.af2 = Q(fbo(N.a2));
  N.b = []; let bw = w, bh = h; for (let i = 0; i < 6; i++) { bw = max(2, bw >> 1); bh = max(2, bh >> 1); const t = K(hdr(bw, bh)); N.b.push({ t, f: Q(fbo(t)), w: bw, h: bh }); } T = N;
}

// ---- frame ----------------------------------------------------------------------------------------------------------------------------------------------------------
const UB = new Float32Array(32 + 4 * 25), ubo = gl.createBuffer(), uboR = gl.createBuffer(), uboS = gl.createBuffer(); const NF = [0.12, 120]; let VP, smVP, look;
function globals(vp, cy, buf, w, h) {
  const L = look, o = S.orb; UB.set(vp, 0); UB.set(smVP, 16); let i = 32; const v = (a, b, c, d) => { UB[i++] = a; UB[i++] = b; UB[i++] = c; UB[i++] = d; };
  const dir = norm(L.dir), dim = 1 - 0.94 * S.gloom; v(cam[0], cam[1] * cy, cam[2], S.t % 4000); v(...dir, L.sun[3] * dim); v(L.sun[0], L.sun[1], L.sun[2], L.sky * (0.12 + 0.88 * dim));
  const am = 1 - 0.8 * S.gloom; v(L.top[0] * am, L.top[1] * am, L.top[2] * am, 1); v(L.bot[0] * am, L.bot[1] * am, L.bot[2] * am, L.bot[3]); v(...L.fog); v(o[0], o[1], o[2], S.orbE * 1.15); v(...L.orb, 1); v(L.glow[0], L.glow[1], L.glow[2], L.glow[3]);
  v(...L.wood[0], 1); v(...L.wood[1], 1); v(...L.water); v(S.inhale, 0, 0, S.hall); v(0, 2.3, -47.5, S.key); v(L.sun[0] * S.face, L.sun[1] * S.face, L.sun[2] * S.face, 0); v(w, h, 1 / w, 1 / h); v(...L.arch, 1); for (const p of L.paint) v(...p);
  gl.bindBuffer(gl.UNIFORM_BUFFER, buf); gl.bufferData(gl.UNIFORM_BUFFER, UB, gl.DYNAMIC_DRAW);
}
function gather() { // cull and sort every instance into batches for the three passes
  instN = 0; const main = [], refl = [], shad = []; const add = (list, m, l, fn) => { const o = instN; fn(); list.push({ m, l: min(l, m.lod.length - 1), o, n: instN - o }); };
  const vis = [], tb = Math.tan(fovy() / 2) * 1.12, ta = tb * (W / H); for (const f of F) {
    const x = f.x - cam[0], y = f.y - cam[1], z = f.z - cam[2], d = -(x * camB[0] + y * camB[1] + z * camB[2]); f.d = hypot(x, y, z);
    const qb = qy(f.yaw), qh = qmul(qmul(qy(f.yaw + f.hy), [sin(f.hp / 2), 0, 0, cos(f.hp / 2)]), [0, 0, sin(f.hr / 2), cos(f.hr / 2)]); f.qb = qb; f.qh = qh; const pv = [0, -0.35 * f.sc, -0.08 * f.sc], a = qrot(qb, pv), b = qrot(qh, pv); f.hx = f.x + a[0] - b[0]; f.hyy = f.y + a[1] - b[1] - S.inhale * 0 + f.breath * 0.02; f.hz = f.z + a[2] - b[2]; const mo = qrot(qh, [0, -0.3 * f.sc, 0.42 * f.sc]); f.mouth[0] = f.hx + mo[0]; f.mouth[1] = f.hyy + mo[1]; f.mouth[2] = f.hz + mo[2];
    f.vis = d > -1.6 && abs(x * camR[0] + y * camR[1] + z * camR[2]) < d * ta + 1.8 && abs(x * camU[0] + y * camU[1] + z * camU[2]) < d * tb + 1.9; f.l = f.d < 7.5 ? 0 : f.d < 19 ? 1 : 2; if (f.vis) vis.push(f); }
  const people = (list, set, lod) => { for (let h = 0; h < 12; h++) for (let l = 0; l < 3; l++) { const q = set.filter((f) => f.h === h && lod(f) === l); if (q.length) add(list, M['head-' + HEADN[h]], l, () => { for (const f of q) put(f.hx, f.hyy, f.hz, f.sc, f.qh, f.jaw, f.lid, f.ey, f.ep, f.seed, f.gl || 0, f.lvl, 0); }); } for (let b = 0; b < 5; b++) for (let l = 0; l < 3; l++) { const q = set.filter((f) => f.b === b && lod(f) === l); if (q.length) add(list, M['body-' + BODYN[b]], l, () => { for (const f of q) put(f.x, f.y + 0.07 * f.sc, f.z, f.sc, f.qb, f.breath, 0, 0, 0, f.seed, (f.gl || 0) * (1 - S.inhale) + S.inhale * 0.15, f.lvl, 0); }); } };
  const inPipeA = S.z > -3, inPipeB = S.z < -14, hall = S.z < 24;
  if (hall) { people(main, vis, (f) => f.l); people(refl, vis.filter((f) => f.d < 34 && f.k < 4), (f) => max(f.l, 1)); people(shad, F.filter((f) => f.z < cam[2] + 3 && f.z > cam[2] - 34), () => 2); }
  const ribs = []; for (let j = 0; j < 12; j++) { const z = -j * BAY; if (z < cam[2] + 6) ribs.push(z); } const rl = (z) => (cam[2] - z < 9 ? 0 : cam[2] - z < 22 ? 1 : 2);
  for (let l = 0; l < 3; l++) { const q = ribs.filter((z) => rl(z) === l); if (q.length) { add(main, M.rib, l, () => { for (const z of q) put(0, 0, z, 1, [0, 0, 0, 1], RIB, RIB, RIB, 0, 3 + z, 0, -99, 0); }); } } if (ribs.length) add(refl, M.rib, 2, () => { for (const z of ribs) put(0, 0, z, 1, [0, 0, 0, 1], RIB, RIB, RIB, 0, 3 + z, 0, -99, 0); });
  const tiers = []; for (let k = 0; k < TIERS; k++) for (const s of [1, -1]) for (let j = 0; j < 16; j++) { const z = 0.6 - j * 2.8; if (z < (k === 0 ? -34 : k === 1 ? -37 : -43) || z > cam[2] + 2) continue; const q = [s, k, z, hypot(s * (X0 + k * TREAD) - cam[0], z - cam[2]), 0]; tiers.push(q); if ((k === 1 && z < -34) || (k === 2 && z < -36.5)) tiers.push([...q.slice(0, 4), -1.1]); }
  for (const s of [1, -1]) for (const k of [0, 1]) tiers.push([s, k, END[k], 20, 0, 1]);
  const pt = (q) => q[5] ? put(q[0] * (X0 + q[1] * TREAD + 1.2), Y0 + q[1] * RISE, q[2], 1, qy(-PI / 2), 1.65, 1.92, 1.4, 0, 3 + q[1], 0, 0, 0) : put(q[0] * (X0 + q[1] * TREAD), Y0 + q[1] * RISE + q[4], q[2], 1, q[0] > 0 ? [0, 0, 0, 1] : [0, 1, 0, 0], 1.65, 1.92, 1.65, 0, 1 + q[1] * 1.7 + (q[2] + 60) * 0.31 + q[0], 0, Y0 + (q[1] - 1) * RISE - 0.12 + (q[1] ? 0 : Y0), 0);
  for (let l = 0; l < 3; l++) { const q = tiers.filter((t) => (t[3] < 7 ? 0 : t[3] < 17 ? 1 : 2) === l); if (q.length) add(main, M.tier, l, () => q.forEach(pt)); } add(refl, M.tier, 2, () => tiers.filter((t) => t[1] < 5).forEach(pt)); add(shad, M.tier, 2, () => tiers.forEach(pt));
  const g = () => put(0, GY, GZ, GS, [0, 0, 0, 1], G.jaw, G.lid, G.ey, G.ep, 5.5 + S.hall, G.glow, 0, 1); if (S.z < 20 && S.z > -52) { add(main, M.giant, S.z < -6 || G.jaw > 0.01 ? 0 : 1, g); add(refl, M.giant, 2, g); }
  if (ducks.length && hall) { const dk = () => ducks.forEach((q, i) => put(q.x, 0.14 + 0.03 * sin(S.t * 1.3 + i), q.z, 1, qy(q.a + PI * 0), 1.05, 1.05, 1.05, 0, 20 + i, 0, -0.35, 0)); add(main, M.duck, 0, dk); add(refl, M.duck, 1, dk); add(shad, M.duck, 2, dk); }
  const pipes = []; for (let j = 0; j < 14; j++) { const z0 = PIPE0 + 0.5 + j * 1.66; for (const z of [z0, z0 - PERIOD]) if (z < cam[2] + 2.5 && z > cam[2] - 40 && !(z < -40 && G.jaw < 0.01 && S.z > -30)) pipes.push(z); }
  if (pipes.length) for (let l = 0; l < 3; l++) { const q = pipes.filter((z) => (cam[2] - z < 8 ? 0 : cam[2] - z < 20 ? 1 : 2) === l); if (q.length) { const fn = () => { for (const z of q) { const dx = pathX(z - 0.5) - pathX(z + 0.5), cv = abs(pathX(z - 1) + pathX(z + 1) - 2 * pathX(z)) / hypot(1, dx) ** 3; put(pathX(z), 1.55, z, 1, qy(-atan2(dx, 1)), 3.3, 3.3, 3.6 * hypot(1, dx) * (1 + 3.6 * cv), 0, z * 1.3, 0, -99, 0); } }; add(main, M.windpipe, l, fn); add(refl, M.windpipe, 2, fn); } }
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferData(gl.ARRAY_BUFFER, INST.subarray(0, instN * 16), gl.DYNAMIC_DRAW); return { main, refl, shad };
}
const quad = () => gl.drawArrays(gl.TRIANGLES, 0, 3); const emptyVA = gl.createVertexArray(); let frameN = 0;
function render() {
  resize(); frameN++; const asp = W / H, z = S.z, inP = z > 0 ? 1 - ss(2, 24, z) : z < -46 ? 0 : 1;
  { const a = HALLS[S.hall % HALLS.length]; if (z > 4) { const b = HALLS[(S.hall + HALLS.length - 1) % HALLS.length]; look = S.swallowed ? lerpHall(b, a, ss(13, 5, z)) : a; look.dir = a.dir; } else look = a; }
  VP = mul(persp(fovy(), asp, ...NF), view(camR, camU, camB, cam)); const VPr = mul(VP, new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]));
  { const L = norm(look.dir), r = norm(cross([0, 0, -1], L)), u = cross(L, r), c = [0, 4, clamp(cam[2], -26, 0) - 14]; const px = 2048 / 40, s1 = Math.round((r[0] * c[0] + r[1] * c[1] + r[2] * c[2]) * px) / px, s2 = Math.round((u[0] * c[0] + u[1] * c[1] + u[2] * c[2]) * px) / px, s3 = L[0] * c[0] + L[1] * c[1] + L[2] * c[2]; const V = new Float32Array([r[0], u[0], L[0], 0, r[1], u[1], L[1], 0, r[2], u[2], L[2], 0, -s1, -s2, -s3, 1]), O = new Float32Array([1 / 20, 0, 0, 0, 0, 1 / 20, 0, 0, 0, 0, -1 / 26, 0, 0, 0, 0, 1]); smVP = mul(O, V); }
  const B = gather(); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.cullFace(gl.BACK); gl.depthMask(true); gl.clearColor(0, 0, 0, 1);

  globals(smVP, 1, uboS, 2048, 2048); if (z < 14 && z > -50) { gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, uboS); gl.bindFramebuffer(gl.FRAMEBUFFER, SM.f); gl.viewport(0, 0, 2048, 2048); bindT(4, gl.TEXTURE_2D, null); gl.clear(gl.DEPTH_BUFFER_BIT); drawBatches(B.shad, P.woodS); } bindT(4, gl.TEXTURE_2D, SM.t);


  // ripples
  { const u = use(P.ripple); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(emptyVA); for (let i = 0; i < 2; i++) { gl.bindFramebuffer(gl.FRAMEBUFFER, RP.b.f); gl.viewport(0, 0, 96, 864); bindT(5, gl.TEXTURE_2D, RP.a.t); gl.uniform1i(u.tPrev, 5); gl.uniform4fv(u.uDrops, i ? new Float32Array(48) : drops); gl.uniform4f(u.uSweep, S.sweep ? S.sweep.z : 0, S.sweep ? S.sweep.a : 0, 0, 0); quad(); [RP.a, RP.b] = [RP.b, RP.a]; } drops.fill(0); gl.enable(gl.DEPTH_TEST); }

  // what the trench mirrors
  bindT(6, gl.TEXTURE_2D, null); globals(VPr, -1, uboR, T.mw, T.mh); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, uboR); gl.bindFramebuffer(gl.FRAMEBUFFER, T.mf); gl.viewport(0, 0, T.mw, T.mh); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.cullFace(gl.FRONT); drawBatches(B.refl, P.woodR); gl.disable(gl.CULL_FACE); { const u = use(P.vaultR); gl.uniform4fv(u.uStar, STAR); gl.bindVertexArray(vaultVA); gl.drawElements(gl.TRIANGLES, vaultN, gl.UNSIGNED_SHORT, 0); }


  // the hall
  globals(VP, 1, ubo, W, H); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo); gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); drawBatches(B.main, P.wood); gl.disable(gl.CULL_FACE);
  { const u = use(P.water); bindT(6, gl.TEXTURE_2D, T.m); bindT(5, gl.TEXTURE_2D, RP.a.t); gl.uniform1i(u.tMirror, 6); gl.uniform1i(u.tRipple, 5); gl.uniform4f(u.uRim, X0, TREAD, SEAT, 0); gl.bindVertexArray(waterVA); gl.drawArrays(gl.TRIANGLES, 0, waterN); }
  { const u = use(P.vault); gl.uniform4fv(u.uStar, STAR); gl.bindVertexArray(vaultVA); gl.drawElements(gl.TRIANGLES, vaultN, gl.UNSIGNED_SHORT, 0); }

  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
  if (S.inhale > 0.01) { let n = 0; for (const f of F) { const s = ss(0, 0.12, S.inhale - f.d * 0.004) * f.awake; if (s > 0) strandD.set([...f.mouth, h1(f.id), s * (0.5 + 0.5 * S.inhale), 0, 0, 0], n++ * 8); } if (n) { const u = use(P.strand); gl.uniform1f(u.uFlow, S.flow); gl.bindVertexArray(strandVA); gl.bindBuffer(gl.ARRAY_BUFFER, strandBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, strandD.subarray(0, n * 8)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (strandSeg + 1) * 2, n); } }
  { const c = look.orb, e = S.orbE, u = use(P.orb); orbD.set([...S.orb, (0.55 + e * 0.13) * min(1, hypot(S.orb[0] - cam[0], S.orb[1] - cam[1], S.orb[2] - cam[2]) / 7), c[0] * (1.6 + e), c[1] * (1.6 + e), c[2] * (1.6 + e), 6], 0); moteS.forEach((m, i) => { const b = sin(PI * m.l) * (0.7 + e * 0.25); orbD.set([...m.p, (0.035 + 0.05 * m.s) * min(1, (cam[2] - m.p[2]) / 5), c[0] * b, c[1] * b, c[2] * b, 3], (i + 1) * 8); }); gl.bindVertexArray(orbVA); gl.bindBuffer(gl.ARRAY_BUFFER, orbBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, orbD); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, MOTES + 1); }
  gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.res); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);


  // steam
  gl.bindVertexArray(emptyVA); const pass = (f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); };
  bindT(7, gl.TEXTURE_2D, T.d); { const u = use(P.air); gl.uniform1i(u.tDepth, 7); gl.uniformMatrix4fv(u.uInv, false, inv(VP)); gl.uniform2f(u.uJit, (frameN % 8) * 5.588, (frameN % 8) * 3.17); pass(T.af, T.aw, T.ah); quad(); }
  { const u = use(P.blur); gl.uniform1i(u.tDepth, 7); gl.uniform1i(u.tA, 5); gl.uniform2fv(u.uNF, NF); bindT(5, gl.TEXTURE_2D, T.a); gl.uniform2f(u.uD, 1 / T.aw, 0); pass(T.af2, T.aw, T.ah); quad(); bindT(5, gl.TEXTURE_2D, T.a2); gl.uniform2f(u.uD, 0, 1 / T.ah); pass(T.af, T.aw, T.ah); quad(); }

  { const u = use(P.mix); gl.uniform1i(u.tDepth, 7); gl.uniform1i(u.tC, 5); gl.uniform1i(u.tAirB, 6); gl.uniform2fv(u.uNF, NF); bindT(5, gl.TEXTURE_2D, T.c); bindT(6, gl.TEXTURE_2D, T.a); pass(T.f2, W, H); quad(); }

  // bloom
  { const u = use(P.down); gl.uniform1i(u.tA, 5); let src = T.c2, w = W, h = H; T.b.forEach((b, i) => { bindT(5, gl.TEXTURE_2D, src); gl.uniform2f(u.uD, 1 / w, 1 / h); gl.uniform1f(u.uFirst, i ? 0 : 1); pass(b.f, b.w, b.h); quad(); src = b.t; w = b.w; h = b.h; }); }
  { const u = use(P.up); gl.uniform1i(u.tA, 5); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = T.b.length - 1; i > 0; i--) { const a = T.b[i], b = T.b[i - 1]; bindT(5, gl.TEXTURE_2D, a.t); gl.uniform2f(u.uD, 0.5 / a.w, 0.5 / a.h); pass(b.f, b.w, b.h); quad(); } gl.disable(gl.BLEND); }
  { const u = use(P.final); gl.uniform1i(u.tC, 5); gl.uniform1i(u.tB, 6); bindT(5, gl.TEXTURE_2D, T.c2); bindT(6, gl.TEXTURE_2D, T.b[0].t); gl.uniform4f(u.uG, S.t % 100, 0.085, S.fade, 1 + S.blast * 4); gl.uniform4f(u.uGrade, look.grade[0], look.grade[1], look.grade[2], look.grade[3] * (window.AGAPE_EXPOSURE || 1.25)); gl.uniform2f(u.uSz, canvas.width, canvas.height); pass(null, canvas.width, canvas.height); quad(); }
 bindT(6, gl.TEXTURE_2D, null); bindT(7, gl.TEXTURE_2D, null); bindT(5, gl.TEXTURE_2D, null);
}

// ---- words ---------------------------------------------------------------------------------------------------------------------------------------------------------
const el = (id) => document.getElementById(id);
const SENSES = ['<b>agape</b> <i>/&#x259;&#x2C8;&#x261;e&#x26A;p/</i> with the mouth wide open', '<b>agape</b> <i>/&#x2C8;&#xE6;&#x261;&#x259;pe&#x26A;/</i> love that asks for nothing back'];
function hint(text) { const b = document.body.classList; if (text) el('hint').textContent = text; b.toggle('hint', !!text); }
function define(i) { hint(); el('def').innerHTML = SENSES[i % 2]; document.body.classList.add('def'); clearTimeout(define.t); define.t = setTimeout(() => document.body.classList.remove('def'), 5200); }
const HOLD = 'Hold to take their breath away.';

// ---- hands -------------------------------------------------------------------------------------------------------------------------------------------------------------
const aim = (e) => { S.tx = (e.clientX / innerWidth) * 2 - 1; S.ty = 1 - (e.clientY / innerHeight) * 2; S.idle = 0; if (S.auto) { S.auto = false; if (S.autoHold) S.holding = S.autoHold = false; } };
const wakeAudio = () => { if (!S.started) { S.started = true; document.body.classList.add('on'); if (choir) choir.start(HALLS[S.hall % HALLS.length]); } };
let downAt = 0;
canvas.addEventListener('pointermove', aim);
canvas.addEventListener('pointerdown', (e) => { if (e.button) return; aim(e); wakeAudio(); downAt = performance.now(); if (S.mode === 'hall') { S.holding = true; setTimeout(() => S.holding && hint(), 400); } try { canvas.setPointerCapture(e.pointerId); } catch {} });
const lift = () => { if (S.holding && !S.autoHold) { S.holding = false; if (performance.now() - downAt < 320) { S.inhale = 0; knockAt([...S.orb], 1); } } }; canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); addEventListener('blur', lift);
addEventListener('wheel', (e) => { S.want -= e.deltaY * 0.006; S.idle = 0; }, { passive: true });
addEventListener('keydown', (e) => { if (e.repeat) return; if (e.code === 'Space') { e.preventDefault(); wakeAudio(); S.idle = 0; S.auto = false; downAt = performance.now(); if (S.mode === 'hall') S.holding = true; } else if (e.key === 'm') { say('mute'); } else if (e.key === 'f') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); } });
addEventListener('keyup', (e) => { if (e.code === 'Space') lift(); }); addEventListener('contextmenu', (e) => e.preventDefault());

// ---- pace: keep the picture sharp only as far as the machine can carry it ----------------------------------------------------------------------------------------------------
const Q = []; let gpu = 0, slow = 0, fast = 0, lastT = 0, avg = 16; const fixed = new URLSearchParams(location.search).get('scale'); if (fixed) scale = +fixed;
function loop(now) {
  requestAnimationFrame(loop); const raw = now - lastT; lastT = now; const dt = clamp(raw / 1000, 0.001, 0.05); if (raw < 250) avg = mix(avg, raw, 0.05);
  let q = null; if (timer && Q.length < 4) { q = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); }
  const n = dt > 0.024 ? 2 : 1; for (let i = 0; i < n; i++) step(dt / n); render(); if (q) { gl.endQuery(timer.TIME_ELAPSED_EXT); Q.push(q); }
  while (Q.length && gl.getQueryParameter(Q[0], gl.QUERY_RESULT_AVAILABLE)) { const k = Q.shift(); if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) gpu = mix(gpu || 16, gl.getQueryParameter(k, gl.QUERY_RESULT) / 1e6, 0.08); gl.deleteQuery(k); }
  if (!fixed) { const load = gpu || avg; if (avg > 23 && load > 15) slow += dt; else slow = max(0, slow - dt); if (load < 10.5 && avg < 18.5) fast += dt; else fast = 0; if (slow > 1.2 && scale > 0.42) { scale = max(0.42, scale * 0.86); slow = 0; fast = -6; } if (fast > 5 && scale < 1) { scale = min(1, scale * 1.1); fast = 0; } }
}
// a handle for the console: agape.nextHall(), agape.draw(5)
window.agape = { S, G, F, HALLS, step, render, resize, info: () => ({ gpu, avg, scale, W, H, inst: instN, wake: S.wake, z: S.z, mode: S.mode, err: gl.getError() }), nextHall, knockAt, choir, draw(sec, dt = 1 / 60) { for (let i = 0; i < sec / dt; i++) step(dt); render(); } };

(async () => {
  await new Promise((r) => setTimeout(r, 30)); noiseTextures(); airTex = tex3(0, 2, air8, AX, AY, AZ); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v); bindT(2, gl.TEXTURE_3D, airTex);
  await unpack(); makeGobo(HALLS[0].dir); buildBoards(); buildLights(); fixedTargets(); seat(); programs.forEach(finish); cur = null;
  camR = [1, 0, 0]; camU = [0, 1, 0]; camB = [0, 0, 1]; resize(true); step(1 / 60); render(); setTimeout(() => S.mode === 'pipe' && define(0), 700); window.agape.ready = true; if (!new URLSearchParams(location.search).has('hold')) requestAnimationFrame(loop);
})().catch((e) => { console.error(e); document.body.className = 'dead'; window.agape.error = String(e.stack || e); });
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setTimeout(() => location.reload(), 800); });
addEventListener('resize', () => T && resize());
})();
