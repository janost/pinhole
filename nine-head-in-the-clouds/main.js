'use strict';
const App = { t: 0, day: .15, running: false, scale: 1, sound: null, exposure: 1 };
const DAY = 440; // seconds from one golden hour to the next
const canvas = document.getElementById('c');

// ------------------------------------------------------------ sun and moon
const KEYS = [ // fraction of the day, sun elevation, azimuth (0 = east, 90 = south, 180 = west)
  [0, 11.5, 158], [.15, 6, 167], [.27, 1.2, 178], [.32, -2.2, 184], [.37, -7, 192], [.42, -13, 205], [.53, -14, 318], [.58, -7, 340], [.625, -1.5, 352], [.67, 3.5, 360], [.75, 15, 376], [.83, 40, 420], [.91, 30, 485], [1, 11.5, 518]];
function sunAt(d) {
  d -= Math.floor(d); let i = 0; while (KEYS[i + 1][0] < d) i++; const a = KEYS[i], b = KEYS[i + 1], h = b[0] - a[0], u = (d - a[0]) / h; const out = [];
  for (const c of [1, 2]) { const w = c === 2 ? 360 : 0, n = KEYS.length - 1; const pv = i > 0 ? KEYS[i - 1] : [KEYS[n - 1][0] - 1, KEYS[n - 1][1], KEYS[n - 1][2] - w], nx = i + 2 <= n ? KEYS[i + 2] : [KEYS[1][0] + 1, KEYS[1][1], KEYS[1][2] + w]; const m0 = (b[c === 1 ? 1 : 2] - pv[c]) / (b[0] - pv[0]) * h, m1 = (nx[c] - a[c]) / (nx[0] - a[0]) * h; const u2 = u * u, u3 = u2 * u; out.push((2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[c] + (u3 - u2) * m1); }
  return out;
}
const dirOf = (el, az) => { const e = el * Math.PI / 180, a = az * Math.PI / 180; return [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)]; };
// Same medium as the GPU tables, for the handful of colours the CPU needs.
function sunTrans(alt, mu) {
  const Rg = 6360, r = Rg + alt, L = -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + 6460 * 6460)); const od = [0, 0, 0], N = 40; for (let i = 0; i < N; i++) { const u = (i + .5) / N, t = u * u * L, dt = 2 * u * L / N, h = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * mu * t) - Rg); const a = Math.exp(-h / 8), m = Math.exp(-h / 1.4) * (3.996e-3 + .44e-3) * 2.2, z = Math.max(0, 1 - Math.abs(h - 25) / 15) * 1.25; od[0] += (5.802e-3 * a + m + .650e-3 * z) * dt; od[1] += (13.558e-3 * a + m + 1.881e-3 * z) * dt; od[2] += (33.1e-3 * a + m + .085e-3 * z) * dt; }
  return od.map(x => Math.exp(-x));
}

// ------------------------------------------------------------------- set-up
let P = {}, T = {}, F = {}, B = {}, gl;
function programs() {
  const NB = World.buttes.length, sub = s => s.replace(/\$\{NB\}/g, NB).replace(/\$\{DX\}/g, World.DX.toFixed(5));
  const mk = (n, vs, fs) => { P[n] = G.program(n, vs && sub(vs), sub(fs)); };
  App.k = G.maxDraw >= 8 ? 8 : 4;
  mk('noise3', null, GL.noise3); mk('noise2', null, GL.noise2); mk('terrainH', null, GL.terrainH); mk('terrainN', null, GL.terrainN); mk('terrainShadow', null, GL.terrainShadow); mk('flux', null, GL.flux); mk('water', null, GL.water); mk('surf', null, GL.surf); mk('trans', null, GL.trans); mk('multi', null, GL.multi); mk('skyview', null, GL.skyview); mk('amb', null, GL.amb); mk('bakeSdf', null, GL.bakeSdf(App.k)); mk('bakeLight', null, GL.bakeLight(App.k)); mk('cloudShadow', null, GL.cloudShadow); mk('sky', null, GL.skyPass); mk('terr', GL.terrVS, GL.terrFS(false)); mk('terrM', GL.terrVS, GL.terrFS(true)); mk('mesh', GL.meshVS, GL.meshFS); mk('rib', GL.ribVS, GL.ribFS); mk('puff', GL.puffVS, GL.puffFS); mk('cloud', null, GL.cloudPass); mk('reflCloud', null, GL.reflCloud); mk('taa', null, GL.taa); mk('composite', null, GL.composite); mk('down', null, GL.down); mk('up', null, GL.up); mk('final', null, GL.final);
  mk('copyH', null, 'in vec2 vUV; out vec4 o; uniform sampler2D uH; void main(){ o=vec4(textureLod(uH,vUV,0.).r*1000.,0.,0.,1.); }');
  mk('initW', null, `out vec4 o; uniform sampler2D uSimH; void main(){ float h=texelFetch(uSimH,ivec2(gl_FragCoord.xy),0).r; vec2 p=(gl_FragCoord.xy/vec2(textureSize(uSimH,0))*2.-1.)*12.; float w=length(p-vec2(.2,.3))<6.?max(0.,.52-h):0.; o=vec4(w,step(.01,w),0.,0.); }`);
  mk('grid', null, 'in vec2 vUV; out vec4 o; uniform sampler2D uS; void main(){ vec4 s=textureLod(uS,vUV,0.); o=vec4(s.r,s.b,s.a,1.); }');
}
function build() {
  gl = G.init(canvas); if (!gl) return false;
  const S = World.SIM; programs();
  T.trans = G.tex(256, 64, 'RGBA16F'); T.multi = G.tex(32, 32, 'RGBA16F'); T.sky = G.tex(160, 96, 'RGBA16F'); T.amb = G.tex(4, 1, 'RGBA16F', { filter: 'nearest' }); T.n2 = G.tex(1024, 1024, 'RGBA8', { filter: 'mip', wrap: 'REPEAT' }); T.n3 = G.tex3(96, 96, 96, 'RGBA8', { filter: 'mip', wrap: 'REPEAT' });
  T.H = G.tex(World.HRES, World.HRES, 'RGBA16F', { wrap: 'MIRRORED_REPEAT' }); T.NA = G.tex(World.HRES, World.HRES, 'RGBA8', { filter: 'mip', wrap: 'MIRRORED_REPEAT' }); T.ts = G.tex(1024, 1024, 'R16F');
  T.simH = G.tex(S, S, 'R32F', { filter: 'nearest' }); for (const n of ['w0', 'w1', 'f0', 'f1']) T[n] = G.tex(S, S, 'RGBA32F', { filter: 'nearest' }); T.sA = G.tex(S, S, 'RGBA16F', { wrap: 'MIRRORED_REPEAT' }); T.sB = G.tex(S, S, 'RGBA8', { wrap: 'MIRRORED_REPEAT' }); T.grid = G.tex(World.WG, World.WG, 'RGBA32F', { filter: 'nearest' });
  const [tx, ty, tz] = GL.TILE; T.sdf = G.tex3(tx * 3, ty * 3, tz, 'RG16F'); T.lit = G.tex3(tx * 3, ty * 3, tz, 'RG16F'); T.prim = G.tex(GL.NP * 2, GL.NC, 'RGBA32F', { filter: 'nearest' }); T.csh = G.tex(384, 384, 'RG16F');
  for (const n of ['trans', 'multi', 'sky', 'amb', 'n2', 'H', 'NA', 'ts', 'simH', 'w0', 'w1', 'f0', 'f1', 'grid', 'csh']) F[n] = G.fbo([T[n]]); F.surf = G.fbo([T.sA, T.sB]);
  for (const n of ['sdf', 'lit']) { F[n] = []; for (let z = 0; z < tz; z += App.k) F[n].push(G.fbo(Array.from({ length: App.k }, (_, i) => [T[n], z + i]))); }

  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  const pass = (n, fb, U) => { G.bind(fb); G.use(P[n], U); G.tri(); };
  pass('trans', F.trans); pass('multi', F.multi, { uTrans: T.trans }); pass('noise2', F.n2); gl.bindTexture(gl.TEXTURE_2D, T.n2.t); gl.generateMipmap(gl.TEXTURE_2D);
  { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, 96, 96); G.use(P.noise3); for (let z = 0; z < 96; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T.n3.t, 0, z); G.set(P.noise3, { uZ: (z + .5) / 96 }); G.tri(); } gl.deleteFramebuffer(f); gl.bindTexture(gl.TEXTURE_3D, T.n3.t); gl.generateMipmap(gl.TEXTURE_3D); }
  const NB = World.buttes.length, bt = new Float32Array(NB * 4), bb = new Float32Array(NB * 4); World.buttes.forEach((b, i) => { bt.set([b[0], b[1], b[2], b[3]], i * 4); bb.set([b[4], b[5], b[6], 0], i * 4); });
  pass('terrainH', F.H, { uHalf: World.HALF, uButte: bt, uButteB: bb }); pass('terrainN', F.NA, { uH: T.H, uHalf: World.HALF }); gl.bindTexture(gl.TEXTURE_2D, T.NA.t); gl.generateMipmap(gl.TEXTURE_2D);
  pass('copyH', F.simH, { uH: T.H }); { const buf = new Float32Array(S * S * 4); gl.readPixels(0, 0, S, S, gl.RGBA, gl.FLOAT, buf); World.height = new Float32Array(S * S); for (let i = 0; i < S * S; i++) World.height[i] = buf[i * 4] / 1000; }
  pass('initW', F.w0, { uSimH: T.simH }); G.bind(F.f0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  B.town = World.buildTown(); B.wheel = World.buildMillWheel(); B.mill = World.buildMillTower(); B.hat = World.buildHat(); B.scarf = World.buildScarf();
  // terrain patch: 64 x 64 quads, instanced
  { const N = 64, ix = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; ix.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); } B.patch = gl.createVertexArray(); gl.bindVertexArray(B.patch); B.nodes = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, B.nodes); gl.bufferData(gl.ARRAY_BUFFER, 16 * 600, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(0, 1); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); B.patchN = ix.length; }
  { B.rib = gl.createVertexArray(); gl.bindVertexArray(B.rib); B.ribB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, B.ribB); B.ribD = new Float32Array(12 * 9000); gl.bufferData(gl.ARRAY_BUFFER, B.ribD.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); } }
  { B.puff = gl.createVertexArray(); gl.bindVertexArray(B.puff); B.puffB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, B.puffB); B.puffD = new Float32Array(8 * 200); gl.bufferData(gl.ARRAY_BUFFER, B.puffD.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); } }
  { const d = World.wires(); B.wires = gl.createVertexArray(); gl.bindVertexArray(B.wires); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); } B.wiresN = d.length / 12; }
  gl.bindVertexArray(null);
  return true;
}

// Size-dependent targets. Clouds run at half the scene resolution, reflections at a third.
const R = { w: 0, h: 0 };
function resize(force) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2), cw = Math.max(320, Math.round(innerWidth * dpr)), ch = Math.max(240, Math.round(innerHeight * dpr)); const cap = Math.min(1, Math.sqrt(2.1e6 / (cw * ch))); const w = Math.max(160, Math.round(cw * cap * App.scale / 2) * 2), h = Math.max(120, Math.round(ch * cap * App.scale / 2) * 2);
  if (!force && w === R.w && h === R.h && canvas.width === cw && canvas.height === ch) return; canvas.width = cw; canvas.height = ch;
  for (const k in R.t || {}) gl.deleteTexture(R.t[k].t); for (const k in R.f || {}) gl.deleteFramebuffer(R.f[k].f);
  R.w = w; R.h = h; const t = R.t = {}, f = R.f = {}; const hw = Math.ceil(w * .5), hh = Math.ceil(h * .5), rw = Math.ceil(w * .4), rh = Math.ceil(h * .4);
  t.scene = G.tex(w, h, 'R11F_G11F_B10F'); t.depth = G.tex(w, h, 'DEPTH_COMPONENT24', { filter: 'nearest' }); f.scene = G.fbo([t.scene], t.depth); t.rs = G.tex(rw, rh, 'R11F_G11F_B10F'); t.rd = G.tex(rw, rh, 'DEPTH_COMPONENT24', { filter: 'nearest' }); f.rs = G.fbo([t.rs], t.rd); t.refl = G.tex(rw, rh, 'R11F_G11F_B10F'); f.refl = G.fbo([t.refl]);
  t.cl = G.tex(hw, hh, 'RGBA16F'); t.mo = G.tex(hw, hh, 'RGBA16F'); f.cl = G.fbo([t.cl, t.mo]); for (const i of [0, 1]) { t['h' + i] = G.tex(w, h, 'RGBA16F'); t['v' + i] = G.tex(w, h, 'R16F'); f['h' + i] = G.fbo([t['h' + i], t['v' + i]]); } t.comp = G.tex(w, h, 'R11F_G11F_B10F'); f.comp = G.fbo([t.comp]);
  R.b = []; let bw = w >> 1, bh = h >> 1; for (let i = 0; i < 6 && bh > 6; i++) { const a = G.tex(bw, bh, 'R11F_G11F_B10F'), b = G.tex(bw, bh, 'R11F_G11F_B10F'); t['d' + i] = a; t['u' + i] = b; f['d' + i] = G.fbo([a]); f['u' + i] = G.fbo([b]); R.b.push([a, b, f['d' + i], f['u' + i]]); bw >>= 1; bh >>= 1; }
  R.reset = 1;
}

// ------------------------------------------------------------------- camera
const Cam = { yaw: .10, pitch: .06, dist: 6.6, tyaw: .16, tpitch: .055, tdist: 5.6, fx: -.9, fz: .15, fy: .36, eye: [0, 1, 0], held: 0, w: .22, lazy: 1, px: 0, pz: 0 };
function camera(dt) {
  const w = Cam.w, gx = lerp(Herd.cx, Drover.x, w), gz = lerp(Herd.cz, Drover.z, w), e = 1 - Math.exp(-dt * .45); Cam.fx += (gx - Cam.fx) * e; Cam.fz += (gz - Cam.fz) * e;
  Cam.held = Math.max(0, Cam.held - dt); if (!Cam.held && !App.freeze) Cam.tyaw += dt * .0085; const q = 1 - Math.exp(-dt * (Cam.lazy ? .32 : 3.2)); Cam.yaw += (Cam.tyaw - Cam.yaw) * q; Cam.pitch += (Cam.tpitch - Cam.pitch) * q; Cam.dist += (Cam.tdist - Cam.dist) * q;
  const c = Math.cos(Cam.pitch), aim = [Cam.fx, Cam.fy + World.heightAt(Cam.fx, Cam.fz), Cam.fz]; const eye = [aim[0] + Math.cos(Cam.yaw) * c * Cam.dist, Math.sin(Cam.pitch) * Cam.dist, aim[2] + Math.sin(Cam.yaw) * c * Cam.dist];
  // step aside for cattle
  let px = 0, pz = 0; for (const c of Herd.cows) { if (c.gone) continue; const dx = eye[0] - c.x, dz = eye[2] - c.z, r = Math.hypot(dx, dz) + 1e-3, lim = 1.25 * c.scale + .35; if (r < lim && eye[1] < c.scale * 1.6) { px += dx / r * (lim - r); pz += dz / r * (lim - r); } }
  Cam.px += (px - Cam.px) * Math.min(1, dt * 1.1); Cam.pz += (pz - Cam.pz) * Math.min(1, dt * 1.1); eye[0] += Cam.px; eye[2] += Cam.pz;
  // and climb until no butte stands in the way
  let floor = World.heightAt(eye[0], eye[2]) + .075; for (let k = .3; k < 1.01; k += .07) { const h = World.heightAt(lerp(aim[0], eye[0], k), lerp(aim[2], eye[2], k)); floor = Math.max(floor, aim[1] + (h + .07 - aim[1]) / k, k > .8 ? h + .075 : 0); } Cam.floor = Cam.floor === undefined ? floor : Cam.floor + (floor - Cam.floor) * Math.min(1, dt * 1.6); eye[1] = Math.max(eye[1] + aim[1] * .25, Cam.floor, World.heightAt(eye[0], eye[2]) + .03);
  Cam.eye = eye; Cam.f = V.norm(V.sub(aim, eye)); Cam.r = V.norm(V.cross(Cam.f, [0, 1, 0])); Cam.u = V.cross(Cam.r, Cam.f); const asp = canvas.width / canvas.height; const ty = asp > 1 ? .40 : .40 * Math.min(1.7, 1 / asp * .95); Cam.tan = [ty * asp, ty]; Cam.pvp = Cam.vp; Cam.vp = M4.mul(M4.persp(Cam.tan[0], Cam.tan[1], .02, 90), M4.view(eye, Cam.r, Cam.u, Cam.f)); Cam.pvp = Cam.pvp || Cam.vp;
}
Cam.ray = (nx, ny) => V.norm(V.add(Cam.f, V.add(V.mul(Cam.r, nx * Cam.tan[0]), V.mul(Cam.u, ny * Cam.tan[1]))));
Cam.pick = function (nx, ny) { const d = Cam.ray(nx, ny), e = Cam.eye; let t = 0, p = e; for (let i = 0; i < 90; i++) { p = V.add(e, V.mul(d, t)); const h = p[1] - World.heightAt(p[0], p[2]); if (h < .004) break; t += Math.max(.02, h * (d[1] < 0 ? Math.min(3, .8 / -d[1]) : 1) * .8); if (t > 11) break; } p = V.add(e, V.mul(d, Math.min(t, 9))); return [p[0], p[2]]; };
Cam.project = p => { const m = Cam.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, w]; };

// Quadtree over the land, mirrored outward past the edge of the map.
const nodes = new Float32Array(4 * 600); const SPLIT = 2.3;
function terrainNodes(mirror) {
  let n = 0; const e = Cam.eye, planes = [V.add(V.mul(Cam.f, Cam.tan[0]), Cam.r), V.sub(V.mul(Cam.f, Cam.tan[0]), Cam.r)]; const vis = (x, z, s) => { const c = [x + s / 2 - e[0], .3 - e[1], z + s / 2 - e[2]], r = s * .72 + .35; if (V.dot(c, Cam.f) < -r) return false; for (const p of planes) if (V.dot(c, p) < -r * V.len(p)) return false; return true; };
  const out = []; const rec = (x, z, s) => { if (!vis(x, z, s)) return; const dx = Math.max(x - e[0], 0, e[0] - x - s), dz = Math.max(z - e[2], 0, e[2] - z - s), d = Math.hypot(dx, dz); if (s > 1.51 && d < s * SPLIT) { const h = s / 2; rec(x, z, h); rec(x + h, z, h); rec(x, z + h, h); rec(x + h, z + h, h); } else out.push([d, x, z, s]); };
  for (let j = -3; j < 3; j++) for (let i = -3; i < 3; i++) rec(i * 12, j * 12, 12); out.sort((a, b) => a[0] - b[0]); for (const o of out) { if (n >= 600) break; nodes.set([o[1], o[2], o[3], 0], n * 4); n++; } return n;
}

// -------------------------------------------------------------------- frame
const prim = new Float32Array(GL.NC * GL.NP * 8); const u4 = () => new Float32Array(GL.NC * 4); const cp = u4(), cr = u4(), cl = u4(), cv = u4(), ll = u4(), ce = u4(), cf = u4(), rainS = u4(), rainR = u4(), hoofU = new Float32Array(32); let simI = 0, histI = 0, frameNo = 0, readT = 0, pbo = null, sync = null;
const L = {}; // lighting for this frame

function lighting() {
  const [el, az] = sunAt(App.day); L.el = el; L.sun = dirOf(el, az); L.night = smooth(-1.2, -7, el); L.moon = dirOf(13 + 9 * smooth(.34, .56, App.day), 118 + App.day * 90); L.isMoon = el < -4.4; L.dir = L.isMoon ? L.moon : dirOf(Math.max(el, .25), az); L.sunny = clamp(Math.sin(el * Math.PI / 180) * 1.5, 0, 1);
  const I = 20, mu = Math.sin(el * Math.PI / 180); const at = (alt, m) => sunTrans(alt, m).map(x => x * I); const ground = at(.05, Math.max(mu, -.012)).map(x => x * smooth(-1.2, .6, el));
  // clouds stay lit a while after the ground has lost the sun
  const lo = at(.05, Math.max(mu + .006, -.004)).map(x => x * smooth(-2.4, -.2, el)), hi = at(.9, Math.max(mu + .030, .004)).map(x => x * smooth(-4.4, -1.6, el)); const m = smooth(-4.3, -6.2, el); const mc = [.165 * m, .215 * m, .34 * m];
  L.g = L.isMoon ? mc : ground; L.c0 = L.isMoon ? mc : lo; L.c1 = L.isMoon ? mc : hi; L.sunG = at(.35, Math.max(mu + .004, -.01)).map(x => x * smooth(-3.5, .3, el)); L.exp = App.exposure * .34 * (1 + 1.1 * smooth(9, 1, el) + 2.6 * smooth(1.5, -2.6, el) + 4.7 * smooth(-1.8, -5.6, el)) * (1 - .28 * smooth(14, 40, el));
}

function common() {
  const c = App.U = {
    uCam: Cam.eye, uCF: Cam.f, uCR: Cam.r, uCU: Cam.u, uTan: Cam.tan, uVP: Cam.vp, uTime: App.t % 20000, uHalf: World.HALF, uSplit: SPLIT, uSunDir: L.sun, uMoonDir: L.moon, uNight: L.night, uSunI: 20, uSunG: L.sunG, uL: L.dir, uIsMoon: L.isMoon ? 1 : 0, uLandSh: L.isMoon ? 1 : smooth(-.6, 2, L.el),  uSunC: L.g, uSunC0: L.c0, uSunC1: L.c1, uFogB: [.015, .021, .033], uMist: App.mist, uSky: T.sky, uAmb: T.amb, uN2: T.n2, uN3: T.n3, uH: T.H, uNA: T.NA, uSA: T.sA, uSB: T.sB, uTerrSh: T.ts, uCloudSh: T.csh, uSdf: T.sdf, uLit: T.lit, uCowP: cp, uCowR: cr, uCowL: cl, uCowV: cv, uCowE: ce, uCowF: cf, uDev: Drover.spine, uDevB: [Drover.x, Drover.z, .46, Drover.pres], uFlashC: [16, 20, 32], uMirror: 0, uFrame: frameNo % 1024,
  };
  // light-space frame around the herd
  const ctr = [Herd.cx, .4, Herd.cz], up = Math.abs(L.dir[1]) > .98 ? [1, 0, 0] : [0, 1, 0], U = V.norm(V.cross(up, L.dir)), W = V.cross(L.dir, U); c.uShC = ctr; c.uShU = U; c.uShV = W; c.uShR = 4.6; c.uHatS = [...Drover.hat, .26];
  let gc = V.mul(L.g, .30 * Math.max(.12, L.dir[1])); const mir = App.mirror; c.uGroundC = [gc[0] * 1.15 + .04 * L.c0[0] * mir, gc[1] * .72 + .04 * L.c0[1] * mir, gc[2] * .52 + .04 * L.c0[2] * mir];
  let fl = 0, fp = [0, -9, 0]; for (const k of Herd.cows) if (k.flash > fl) { fl = k.flash; fp = [k.x, k.y + .35 * k.scale, k.z]; } c.uFlashP = fp; c.uFlashC2 = [5 * fl, 6 * fl, 9 * fl]; App.flash = fl;
}

function render(dt) {
  resize(); frameNo++;
  const pass = (n, fb, U) => { G.bind(fb); G.use(P[n], App.U); if (U) G.set(P[n], U); G.tri(); };
  Herd.cows.forEach((c, i) => {
    const o = i * 4; cp.set([c.x, c.y, c.z, c.scale], o); cr.set([Math.cos(c.yaw), Math.sin(c.yaw), c.water, c.rain], o); cl.set([c.flash, c.dark, c.gone ? 0 : c.pres, c.seed], o); cv.set([c.vx, 0, c.vz, 0], o); const q = L.dir, a = Math.cos(c.yaw), b = Math.sin(c.yaw); ll.set([q[0] * a + q[2] * b, q[1], -q[0] * b + q[2] * a, 0], o); rainS.set([c.x, c.z, c.scale, c.rain * c.scale], o); rainR.set([a, b, 0, 0], o); if (c.eh) { ce.set(c.eh, o); cf.set(c.ed, o); }
  });
  common(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);

  // hydrology
  const w0 = simI, w1 = 1 - simI; pass('flux', F['f' + w1], { uS: T['w' + w0], uF: T['f' + w0], uSimH: T.simH, uDt: Math.min(dt, .034) }); pass('water', F['w' + w1], { uS: T['w' + w0], uF: T['f' + w1], uSimH: T.simH, uDt: Math.min(dt, .034), uSunny: L.sunny, uRainS: rainS, uRainR: rainR, uHoof: hoofU, uDevS: [Drover.x, Drover.z, .16, .05 * Drover.pres] }); simI = w1; hoofU.fill(0); pass('surf', F.surf, { uS: T['w' + w1], uSimH: T.simH }); readWater(dt);
  // light tables
  pass('skyview', F.sky, { uTrans: T.trans, uMulti: T.multi }); pass('amb', F.amb);
  // terrain shadows, a sixteenth of the map at a time
  if (frameNo > 2) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, (frameNo % 16) * 64, 1024, 64); } pass('terrainShadow', F.ts); gl.disable(gl.SCISSOR_TEST);
  // herd volumes: shape on even frames, light on odd ones
  if (frameNo % 2 === 0 || frameNo < 4) { Herd.cows.forEach((c, i) => { if (!c.gone) c.prims(prim, i * GL.NP * 8, App.t); }); gl.bindTexture(gl.TEXTURE_2D, T.prim.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GL.NP * 2, GL.NC, gl.RGBA, gl.FLOAT, prim); G.use(P.bakeSdf, { uPrim: T.prim }); F.sdf.forEach((f, i) => { G.bind(f); G.set(P.bakeSdf, { uSlice: i * App.k }); G.tri(); }); }
  if (frameNo % 2 === 1 || frameNo < 4) { G.use(P.bakeLight, { uSdf: T.sdf, uLL: ll }); F.lit.forEach((f, i) => { G.bind(f); G.set(P.bakeLight, { uSlice: i * App.k }); G.tri(); }); }
  pass('cloudShadow', F.csh);

  const rf = R.f, rt = R.t; ribbons(); puffs(); const nn = terrainNodes(); gl.bindBuffer(gl.ARRAY_BUFFER, B.nodes); gl.bufferSubData(gl.ARRAY_BUFFER, 0, nodes, 0, nn * 4);
  const solids = m => {
    G.use(P[m ? 'terrM' : 'terr'], App.U); G.set(P[m ? 'terrM' : 'terr'], { uMirror: m, uRefl: rt.refl, uRes: [R.w, R.h] }); gl.bindVertexArray(B.patch); gl.drawElementsInstanced(gl.TRIANGLES, B.patchN, gl.UNSIGNED_SHORT, 0, nn);
    G.use(P.mesh, App.U); G.set(P.mesh, { uMirror: m, uKind: 0, uM: ID, uLamps: App.lamps }); mesh(B.town);
    for (const [i, w] of World.windmills.entries()) { const y = World.heightAt(w[0], w[1]) - .001, s = .075; G.set(P.mesh, { uM: new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, w[0], y, w[1], 1]) }); mesh(B.mill); const a = App.mill * (1 + i * .1) + i, r = .026, c = Math.cos(a) * r, q = Math.sin(a) * r; G.set(P.mesh, { uM: new Float32Array([r, 0, 0, 0, 0, c, q, 0, 0, -q, c, 0, w[0] - .006, y + s, w[1], 1]) }); mesh(B.wheel); }
    if (Drover.pres > .5) { G.set(P.mesh, { uKind: 1, uM: Drover.hatM }); mesh(B.hat); G.set(P.mesh, { uKind: 2, uM: Drover.scarfM }); mesh(B.scarf); }
  };
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  // the world upside down, for the water
  G.bind(rf.rs); gl.clearDepth(1); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); solids(1); gl.disable(gl.DEPTH_TEST); pass('reflCloud', rf.refl, { uDepth: rt.rd, uScene: rt.rs }); if (B.ribN) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); G.use(P.rib, App.U); G.set(P.rib, { uOcc: 0, uMirror: 1, uPix: 1.6 * Cam.tan[1] / R.h }); gl.bindVertexArray(B.rib); gl.drawArrays(gl.TRIANGLE_STRIP, 0, B.ribN); gl.disable(gl.BLEND); }
  // the world the right way up
  gl.enable(gl.DEPTH_TEST); G.bind(rf.scene); gl.clear(gl.DEPTH_BUFFER_BIT); solids(0); gl.depthMask(false); G.use(P.sky, App.U); gl.depthFunc(gl.LEQUAL); drawFar(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  G.use(P.rib, App.U); G.set(P.rib, { uOcc: 0, uPix: .75 * Cam.tan[1] / R.h }); gl.bindVertexArray(B.wires); gl.drawArrays(gl.TRIANGLE_STRIP, 0, B.wiresN);
  if (B.puffN) { G.use(P.puff, App.U); gl.bindVertexArray(B.puff); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, B.puffN); } gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
  // clouds
  const J = [[-.25, -.25], [.25, .25], [.25, -.25], [-.25, .25], [0, 0], [-.4, .1], [.1, .4], [.4, -.1]][frameNo % 8], jit = [J[0] / rt.cl.w, J[1] / rt.cl.h]; pass('cloud', rf.cl, { uDepth: rt.depth, uJit: jit, uPrevVP: Cam.pvp, uDt: dt }); const h1 = 1 - histI; pass('taa', rf['h' + h1], { uCur: rt.cl, uMot: rt.mo, uHist: rt['h' + histI], uHistV: rt['v' + histI], uJit: jit, uReset: R.reset || 0 }); histI = h1; R.reset = 0;
  pass('composite', rf.comp, { uScene: rt.scene, uDepth: rt.depth, uCloud: rt['h' + h1], uCloudV: rt['v' + h1] });
  // rope and lightning go over the finished clouds and test depth for themselves
  if (B.ribN) { G.bind(rf.comp); gl.enable(gl.BLEND); G.use(P.rib, App.U); G.set(P.rib, { uOcc: 1, uCl: rt['h' + h1], uMo: rt.mo, uDepth: rt.depth, uRes: [R.w, R.h], uPix: 1.1 * Cam.tan[1] / R.h }); gl.bindVertexArray(B.rib); gl.drawArrays(gl.TRIANGLE_STRIP, 0, B.ribN); gl.disable(gl.BLEND); }
  // bloom and print
  let src = rt.comp; R.b.forEach((b, i) => { pass('down', b[2], { uT: src, uFirst: i === 0 ? 1 : 0 }); src = b[0]; }); let up = R.b[R.b.length - 1][0]; for (let i = R.b.length - 2; i >= 0; i--) { pass('up', R.b[i][3], { uT: up, uB: R.b[i][0], uK: .62 }); up = R.b[i][1]; }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); G.use(P.final, { uT: rt.comp, uBloom: up, uExp: L.exp, uFrame: frameNo % 1024, uBK: .13, uFade: App.fade }); G.tri();
}
const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const mesh = m => { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); };
// Sky only where nothing was drawn: a full-screen triangle at the far plane.
function drawFar() { gl.depthRange(1, 1); G.tri(); gl.depthRange(0, 1); }

function readWater(dt) {
  readT -= dt; if (sync) { const s = gl.clientWaitSync(sync, 0, 0); if (s === gl.ALREADY_SIGNALED || s === gl.CONDITION_SATISFIED) { gl.deleteSync(sync); sync = null; const n = World.WG, d = new Float32Array(n * n * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); const g = World.waterGrid || (World.waterGrid = new Float32Array(n * n)); const pts = []; let wet = 0, bloom = 0; for (let i = 0; i < n * n; i++) { g[i] = d[i * 4]; if (d[i * 4] > .05) wet++; bloom += d[i * 4 + 2]; const x = ((i % n) + .5) / n * 24 - 12, z = (((i / n) | 0) + .5) / n * 24 - 12; if (g[i] > .10 && Math.hypot(x, z) < 6.4) pts.push([x, z]); } Herd.wetPts = pts; App.wet = wet / 900; App.bloom = bloom; } }
  if (readT < 0 && !sync) { readT = .8; const n = World.WG; G.bind(F.grid); G.use(P.grid, { uS: T['w' + simI] }); G.tri(); if (!pbo) { pbo = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, n * n * 16, gl.STREAM_READ); } gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); }
}

function ribbons() {
  const D = B.ribD; let n = 0; const put = (p, s, t, w, c) => { if (n >= 8990) return; D.set([p[0], p[1], p[2], s, t[0], t[1], t[2], w, c[0], c[1], c[2], c[3]], n * 12); n++; };
  const line = (pts, w, col) => { for (let i = 0; i < pts.length; i++) { const t = V.norm(V.sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])); if (i === 0 && n) { const k = (n - 1) * 12; D.copyWithin(n * 12, k, k + 12); n++; put(pts[0], -1, t, w, col); } put(pts[i], -1, t, w, col); put(pts[i], 1, t, w, col); } };
  if (Drover.ropePts) { const c = L.c0, a = L.night * .06 + .03; line(Drover.ropePts, .0065, [.62 * (c[0] * .11 + a * 2), .44 * (c[1] * .11 + a * 2), .27 * (c[2] * .11 + a * 2.4), 1]); }
  for (const b of Drover.bolts) { const q = b.t / b.life, f = (q < .16 ? 1 : .55 * Math.exp(-q * 4) + (Math.sin(b.t * 90 + b.f) > .3 ? .6 * (1 - q) : 0)); for (const s of b.seg) line(s.p, s.w, [70 * f, 82 * f, 120 * f, 0]); }
  B.ribN = n; if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, B.ribB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, n * 12); }
}
function puffs() { const D = B.puffD; let n = 0; for (const p of Drover.puffs) { if (n >= 200) break; const q = p.t / p.life; D.set([p.x, p.y, p.z, p.r, p.a * smooth(0, .12, q) * (1 - q) * (1 - q), p.wet, p.s, p.s * 1.7], n * 8); n++; } B.puffN = n; if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, B.puffB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, n * 8); } }
