// GPU side: owns targets, baked maps and passes. `draw(S)` renders one frame of the director's state.
'use strict';

const SKY = 2048, TILE = 128;
const NIGHT_U = [.014, .022, .043], NIGHT_D = [.008, .012, .021], MOON = [.082, .104, .145];
// Sun elevation in degrees -> sunlight, sky light, ground bounce.
const SUN_KEYS = [
  [-6, [0, 0, 0], [.030, .045, .095], [.015, .02, .035]],
  [-1, [.10, .02, .0], [.10, .11, .18], [.05, .05, .07]],
  [2, [.95, .30, .08], [.19, .20, .29], [.10, .09, .08]],
  [10, [2.4, 1.28, .55], [.22, .27, .40], [.14, .12, .08]],
  [25, [3.2, 2.55, 1.72], [.24, .33, .52], [.15, .16, .10]],
  [60, [3.6, 3.3, 2.8], [.26, .39, .62], [.16, .19, .12]],
];
function sunLight(e) {
  let i = 0; while (i < SUN_KEYS.length - 2 && e > SUN_KEYS[i + 1][0]) i++;
  const a = SUN_KEYS[i], b = SUN_KEYS[i + 1], t = clamp((e - a[0]) / (b[0] - a[0]));
  return [1, 2, 3].map((k) => V.mix(a[k], b[k], t));
}
const sunDir = (el, az) => { const e = el * Math.PI / 180; return [Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)]; };

class Renderer {
  constructor(canvas) {
    this.canvas = canvas; this.frame = 0; this.scale = 1; this.samples = 4; this.pd = { target: gl.TEXTURE_3D };
    const P = (n, vs, fs) => (this[n] = new Program(n, vs, fs));
    P('pNoise', FS_VERT, F_NOISE2); P('pIce', FS_VERT, F_ICE); P('pN3', FS_VERT, F_NOISE3); P('pTerrB', FS_VERT, F_TERR); P('pTSh', FS_VERT, F_TSHADOW);
    P('pRune', FS_VERT, F_RUNE); P('pEnv', FS_VERT, F_ENV); P('pField', FS_VERT, F_FIELD); P('pWave', FS_VERT, F_WAVE); P('pLM', FS_VERT, F_LMASK);
    P('pSky', V_SKY, F_SKY); P('pTerr', V_TERR, F_TERR2); P('pMesh', V_MESH, F_MESH); P('pPlane', V_PLANE, F_PLANE); P('pLily', V_LILY, F_LILY); P('pShard', V_SHARD, F_SHARD);
    P('pSnow', V_SNOW, F_SNOW); P('pGrit', V_GRIT, F_GRIT); P('pVol', FS_VERT, F_VOL); P('pVB', FS_VERT, F_VBLUR); P('pCopy', FS_VERT, F_COPY); P('pDown', FS_VERT, F_DOWN); P('pUp', FS_VERT, F_UP); P('pFinal', FS_VERT, F_FINAL);
  }

  // True once the driver has finished compiling in the background, so the title can keep drawing meanwhile.
  compiled() {
    const x = gl.getExtension('KHR_parallel_shader_compile'); if (!x) return true;
    return Object.values(this).every((p) => !(p instanceof Program) || gl.getProgramParameter(p.p, x.COMPLETION_STATUS_KHR));
  }

  bake() {
    const R = gl.REPEAT;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    this.tN = makeTarget(1024, 1024, { ifmt: gl.RGBA8, wrap: R, mips: true, aniso: 4 }); fsPass(this.pNoise, this.tN); genMips(this.tN);
    this.tI = makeTarget(1024, 1024, { ifmt: gl.RGBA8, wrap: R, mips: true, aniso: 4 }); fsPass(this.pIce, this.tI); genMips(this.tI);
    const n = 64, t3 = gl.createTexture(), f = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_3D, t3); gl.texStorage3D(gl.TEXTURE_3D, 5, gl.RGBA8, n, n, n);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, R], [gl.TEXTURE_WRAP_T, R], [gl.TEXTURE_WRAP_R, R]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    for (let z = 0; z < n; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t3, 0, z); gl.viewport(0, 0, n, n); fsPass(this.pN3, undefined, { uZ: (z + .5) / n }); }
    gl.bindTexture(gl.TEXTURE_3D, t3); gl.generateMipmap(gl.TEXTURE_3D); gl.deleteFramebuffer(f);
    this.tN3 = { tex: t3, target: gl.TEXTURE_3D };
    const lo = makeTarget(1024, 1024, {}); fsPass(this.pTerrB, lo);
    this.heights = new Float32Array(1024 * 1024 * 4); gl.readPixels(0, 0, 1024, 1024, gl.RGBA, gl.FLOAT, this.heights); dropTarget(lo);
    this.tH = makeTarget(2048, 2048, { mips: true, aniso: 4 }); fsPass(this.pTerrB, this.tH); genMips(this.tH);
    this.tSh = makeTarget(512, 512, { ifmt: gl.R8 }); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.clearColor(0, 0, 0, 1); this.shRow = 0;
    this.tR = makeTarget(512, 512, {});
    this.field = [0, 1].map(() => makeTarget(1024, 1024, {})); this.wave = [0, 1].map(() => makeTarget(512, 512, { ifmt: gl.RG16F }));
    for (const t of [...this.field, ...this.wave]) { bindTarget(t); gl.clear(gl.COLOR_BUFFER_BIT); }
    this.tLM = makeTarget(512, 512, { ifmt: gl.R11F_G11F_B10F, mips: true });
    this.tA = makeTex(1024, 1024, { ifmt: gl.RGBA8, mips: true, aniso: 8 });
    // one spare sky per side, so the next one can bake while the last is on show
    const sky = () => { const t = makeTarget(SKY, SKY, { ifmt: gl.R11F_G11F_B10F, mips: true }); gl.clear(gl.COLOR_BUFFER_BIT); return t; };
    this.sky = { 1: [sky(), sky()], '-1': [sky(), sky()] };
    this.jobs = [];
    this.meshes();
  }

  heightAt(x, z) { const i = clamp(Math.floor((x / 2048 + .5) * 1024), 0, 1023), j = clamp(Math.floor((z / 2048 + .5) * 1024), 0, 1023), o = (j * 1024 + i) * 4; return [this.heights[o], this.heights[o + 1], this.heights[o + 2]]; }

  meshes() {
    this.mTruck = makeMesh(truckBody()); this.mWheel = makeMesh(truckWheel(.15)); this.mWheel2 = makeMesh(truckWheel(.29)); this.mSpin = makeMesh(truckSpinner());
    this.mTerr = makeMesh(terrainGrid()); this.mPlane = makeMesh(planeDisc());
    const r = rng(20260), near = [], far = [], bir = [];
    const cot = -.55, stoneA = (i) => (i + .5) / 24 * Math.PI * 2 - Math.PI;
    for (let k = 0; k < 26000 && far.length < 2300 * 12; k++) {
      const a = r() * 6.2832 - Math.PI, d = 6 + Math.pow(r(), 1.7) * 520, R = shoreR(a) + d, x = Math.cos(a) * R, z = Math.sin(a) * R, [h, nx, nz] = this.heightAt(x, z);
      const slope = Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz)), g = Math.sin(x * .021 + 1) * Math.sin(z * .019 + 2) + Math.sin(x * .05 + z * .04) * .4;
      if (slope < .78 || g + r() * .9 < .55 - (d < 40 ? .25 : 0) || h > 150) continue;
      if (Math.abs(wrapPi(a - cot)) < .11 && d < 45) continue;
      if (d < 13 && Array.from({ length: 24 }, (_, i) => Math.abs(wrapPi(a - stoneA(i)))).some((q) => q < .05)) continue;
      const s = .75 + r() * .85, y = r() * 6.28, bi = d < 60 && r() < .22, o = [x, h - .3, z, bi ? s * .85 : s, Math.cos(y), Math.sin(y), .85 + r() * .45, r(), 0, 0, 0, 0];
      (bi ? bir : d < 70 ? near : far).push(...o);
    }
    this.mPine = makeMesh(conifer(9, 8), new Float32Array(near), 12); this.mPineLo = makeMesh(conifer(5, 5), new Float32Array(far), 12); this.mPineNearLo = makeMesh(conifer(5, 5), new Float32Array(near), 12);
    this.mBirch = makeMesh(birch(), new Float32Array(bir), 12);
    this.stones = new Float32Array(24 * 12);
    for (let i = 0; i < 24; i++) { const a = stoneA(i), R = shoreR(a) + 5, x = Math.cos(a) * R, z = Math.sin(a) * R, yaw = Math.atan2(-x, -z); this.stones.set([x, this.heightAt(x, z)[0] - .25, z, .92 + .16 * r(), Math.cos(yaw), Math.sin(yaw), 1, r(), i, 0, 0, 0], i * 12); }
    this.mStone = makeMesh(standingStone(), this.stones, 12);
    { const R = shoreR(cot) + 15, x = Math.cos(cot) * R, z = Math.sin(cot) * R, yaw = Math.atan2(-x, -z); this.mCot = makeMesh(cottage(), new Float32Array([x, this.heightAt(x, z)[0] - .1, z, 1, Math.cos(yaw), Math.sin(yaw), 1, 0, 0, 0, 0, 0]), 12); }
    this.poles = new Float32Array(120 * 12); this.mPole = makeMesh(pole(), this.poles, 12); this.mPole.count = 0;
    this.birds = new Float32Array(46 * 12); this.mBird = makeMesh(bird(), this.birds, 12);
    const pads = [], blooms = [];
    for (let i = -64; i <= 64; i++) for (let j = -64; j <= 64; j++) {
      const x = (i + r() * 1.3) * 1.78, z = (j + r() * 1.3) * 1.78; if (Math.hypot(x, z) > shoreR(Math.atan2(z, x)) - 1.5) continue;
      const s = .45 + r() * r() * 1.0, th = r(), o = [x, z, s, th, r() * 6.28, r(), r(), r()]; pads.push(...o);
      if (r() < .52) blooms.push(x + (r() - .5) * s, z + (r() - .5) * s, .34 + r() * .36, th * .8 + .2, r() * 6.28, r(), r(), .5);
    }
    this.mPad = makeMesh(lilyPad(), new Float32Array(pads), 8); this.mBloom = makeMesh(lilyBloom(), new Float32Array(blooms), 8);
    this.NG = 7000; this.grit = new Float32Array(this.NG * 12).fill(-1e3); this.gi = 0; this.dirty = [];
    this.vGrit = this.instOnly(this.grit); this.mShard = makeMesh(shardMesh());
  }
  instOnly(data) {
    const vao = gl.createVertexArray(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(4 + i, 1); }
    gl.bindVertexArray(null); return { vao, ib };
  }
  // kind 0 salt, 1 water, 2 petal, 3 ice chip
  emit(p, t0, v, kind, size, life) {
    const o = this.gi * 12; this.grit.set([p[0], p[1], p[2], t0, v[0], v[1], v[2], Math.random(), kind, size, life, 0], o); this.dirty.push(this.gi); this.gi = (this.gi + 1) % this.NG;
  }
  clearGrit() { this.grit.fill(-1e3); this.gi = 0; this.dirty = []; gl.bindBuffer(gl.ARRAY_BUFFER, this.vGrit.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.grit); }
  flushGrit() {
    if (!this.dirty.length) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vGrit.ib);
    if (this.dirty.length > this.NG * .5) gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.grit);
    else { let a = this.dirty[0], b = a; const put = () => gl.bufferSubData(gl.ARRAY_BUFFER, a * 48, this.grit, a * 12, (b - a + 1) * 12); for (const i of this.dirty.slice(1)) { if (i === b + 1) b = i; else { put(); a = b = i; } } put(); }
    this.dirty = [];
  }

  paint(name, led) { paintAtlas(name, led); gl.bindTexture(gl.TEXTURE_2D, this.tA.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, atlas); gl.generateMipmap(gl.TEXTURE_2D); }

  setRune(paths, side) {
    const seg = new Float32Array(80), arc = new Float32Array(20); let n = 0, a = 0; const P = [];
    for (const p of paths) for (let i = 0; i < p.length - 1; i++) {
      const [s, e] = [p[i], p[i + 1]], l = Math.hypot(e[0] - s[0], e[1] - s[1]); seg.set([s[0] * side, s[1], e[0] * side, e[1]], n * 4); arc[n++] = a; a += l;
      const d = [(e[0] - s[0]) / l, (e[1] - s[1]) / l], k = Math.round(l / 17);
      for (let j = 0; j < k; j++) for (const o of [-1, 1]) { const t = (j + .5) / k; P.push([(lerp(s[0], e[0], t) - d[1] * 6.6 * o) * side, lerp(s[1], e[1], t) + d[0] * 6.6 * o]); }
    }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    fsPass(this.pRune, this.tR, { uSeg: seg, uArc: arc, uNs: n });
    // snow poles along the verge, except where another stroke crosses
    const seg2 = (x, z) => { let b = 1e9; for (let i = 0; i < n; i++) { const [x0, z0, x1, z1] = seg.subarray(i * 4, i * 4 + 4), dx = x1 - x0, dz = z1 - z0, t = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)); b = Math.min(b, Math.hypot(x - x0 - dx * t, z - z0 - dz * t)); } return b; };
    const good = P.filter(([x, z]) => seg2(x, z) > 6.2 && Math.hypot(x, z) < shoreR(Math.atan2(z, x)) - 4).slice(0, 120);
    this.poleBase = good.map(([x, z]) => ({ x, z, y: 0, a: Math.random() * 6.28, r: Math.random() })); this.mPole.count = good.length;
  }
  updPoles(rise) {
    this.poleBase.forEach((p, i) => { const h = Math.max(0, rise - p.r * 3) * (1.2 + p.r); this.poles.set([p.x, h, p.z, 1, Math.cos(p.a + h * .2), Math.sin(p.a + h * .2), 1, p.r, 0, 0, 0, 0], i * 12); });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mPole.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.poles);
  }
  updBirds(t) {
    for (let i = 0; i < 46; i++) {
      const f = i < 30 ? 0 : 1, k = i * 1.7, w = f ? .10 : .16 + (i % 5) * .012, a = t * w + k * (f ? .035 : .21), R = f ? 95 : 30 + (i % 7) * 7 + Math.sin(t * .3 + k) * 9;
      const x = Math.cos(a) * R + (f ? 0 : Math.sin(t * .11) * 40), z = Math.sin(a) * R, y = f ? 58 + (i % 3) : 16 + Math.sin(t * .5 + k) * 7 + (i % 4) * 3, yaw = Math.atan2(-Math.sin(a), Math.cos(a));
      this.birds.set([x, y, z, f ? 1.6 : .62, Math.cos(yaw), Math.sin(yaw), 1, (i * .618) % 1, 0, 0, 0, 0], i * 12);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mBird.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.birds);
  }
  lightStone(id, lit, next) {
    for (let i = 0; i < 24; i++) { if (id === i) this.stones[i * 12 + 9] = lit; this.stones[i * 12 + 10] = i === next ? 1 : 0; }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mStone.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.stones);
  }

  /* ---- skies bake a few tiles per frame ---- */
  bakeSky(target, sun, cover, seed, done) { this.jobs.push({ target, sun, cover, seed, done, i: 0 }); }
  workSky(tiles) {
    const j = this.jobs[0]; if (!j) return false;
    const n = SKY / TILE; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); bindTarget(j.target); gl.enable(gl.SCISSOR_TEST);
    for (let k = 0; k < tiles && j.i < n * n; k++, j.i++) { gl.scissor((j.i % n) * TILE, Math.floor(j.i / n) * TILE, TILE, TILE); fsPass(this.pEnv, undefined, { tN3: this.tN3, tN: this.tN, uSun: j.sun, uCover: j.cover, uSeed: j.seed }); }
    gl.disable(gl.SCISSOR_TEST);
    if (j.i >= n * n) { genMips(j.target); this.jobs.shift(); if (j.done) j.done(); }
    return true;
  }
  workShadow(L, rows = 1) {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); bindTarget(this.tSh); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, this.shRow * 32, 512, 32 * rows);
    fsPass(this.pTSh, undefined, { tH: this.tH, uL: L }); gl.disable(gl.SCISSOR_TEST); this.shRow = (this.shRow + rows) % 16;
  }

  resize(w, h) {
    this.w = w; this.h = h;
    for (const k of ['ms', 'main', 'half', 'refl', 'vol', 'vol2']) dropTarget(this[k]);
    (this.bl || []).forEach(dropTarget); (this.bu || []).forEach(dropTarget);
    const F = gl.R11F_G11F_B10F, s = (k) => [Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k))];
    this.ms = this.samples > 1 ? makeMSAA(w, h, this.samples, F) : null;
    this.main = makeTarget(w, h, { ifmt: F, depth: true });
    this.half = makeTarget(...s(.66), { ifmt: F, depth: true }); this.refl = makeTarget(...s(.5), { ifmt: F, depth: true });
    this.vol = makeTarget(...s(.3), { ifmt: F }); this.vol2 = makeTarget(...s(.3), { ifmt: F });
    this.bl = []; this.bu = []; for (let i = 1; i <= 6; i++) { const d = s(1 / 2 ** i); this.bl.push(makeTarget(...d, { ifmt: F })); this.bu.push(makeTarget(...d, { ifmt: F })); }
  }

  /* ---- uniforms for one half of the world ---- */
  halfBag(S, h) {
    const cur = h === S.side, st = cur ? S.cur : S.oth, ot = cur ? S.oth : S.cur, [sc, au, ad] = sunLight(st.elev), day = st.day;
    const sd = sunDir(st.elev, st.az), od = sunDir(ot.elev, ot.az), night = 1 - day;
    const b = {
      uH: h, uDay: day, uSnow: st.snow, uEmix: st.mix, tE0: this.sky[h][0], tE1: this.sky[h][1], tN: this.tN, tLM: this.tLM, uTime: S.time,
      uMoonD: S.moon, uSunD: day > .5 ? sd : S.moon, uSunC: day > .5 ? V.mul(sc, sstep(.5, 1, day)) : V.mul(MOON, 1 - day * 2),
      uAmbU: V.add(V.mul(au, day), V.mul(NIGHT_U, night)), uAmbD: V.add(V.mul(ad, day), V.mul(NIGHT_D, night)),
      uFogK: lerp(.0019, .00048, day), uCeil: st.ceil,
      uShD: [od[0] * .42, Math.max(.2, od[1]), od[2] * .42], uShC: V.mul([1, .84, .56], S.shaft * ot.day * night * (cur ? 1 : 0)),
      uGrass: V.mix(st.grass, [.27, .19, .07], st.autumn), uHeath: V.mix(st.heath, [.23, .12, .06], st.autumn), uLeaf: V.mix([.050, .095, .032], [.055, .075, .028], st.autumn),
      uP0: S.pal[0], uP1: S.pal[1], uP2: S.pal[2], uDeep: st.deep,
      uTkOn: 0, uHeadC: [0, 0, 0], uBeaC: [0, 0, 0], uHeadP: [0, -99, 0], uHeadD: [0, -1, 0], uBea0: [0, 99, 0], uBea1: [0, 99, 0], uBeaA: [0, 0], uTkI: S.tkI,
    };
    if (cur) Object.assign(b, S.lights);
    return b;
  }

  meshPass(S, h, H, C, lod) {
    const cur = h === S.side, st = cur ? S.cur : S.oth, I = this.I || (this.I = M.trs([0, 0, 0]));
    const p = this.pMesh.use(H, C, { tA: this.tA, uM: I, uSelf: 0, uLit: st.day < .6 ? 1 : .15, uBrake: 0, uPaint: S.paint, uLed: [1, .42, .04] });
    drawMesh(lod ? this.mPineNearLo : this.mPine); drawMesh(this.mPineLo); drawMesh(this.mBirch); drawMesh(this.mStone); drawMesh(this.mCot);
    if (st.day > .3) drawMesh(this.mBird);
    if (cur && S.poles) drawMesh(this.mPole);
    if (cur && S.truckOn) {
      const T = S.truck, set = (m) => p.u.uM[1](p.u.uM[0], m);
      p.use({ uSelf: 1, uLit: S.lit, uBrake: T.gas < 0 ? 1 : 0, uM: S.tkM }); drawMesh(this.mTruck);
      for (const [x, z, m] of [[1.02, 3.0, 0], [-1.02, 3.0, 0], [.92, -1.55, 1], [-.92, -1.55, 1], [.92, -2.75, 1], [-.92, -2.75, 1]]) { set(M.mul(S.tkM, M.trs([x, .52 - S.susp, z], m ? 0 : T.steer * .45, T.wheel))); drawMesh(m ? this.mWheel2 : this.mWheel); }
      set(M.mul(S.tkM, M.trs([0, .60, -3.8], T.spin))); drawMesh(this.mSpin);
    }
  }
  scene(S, h, C, lod) {
    const H = this.halfBag(S, h), cur = h === S.side;
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    this.meshPass(S, h, H, C, lod);
    if (S.shardsOn && h === S.shardSide) this.pShard.use(H, C, { uBT: S.bt, uC: S.hitW, tI: this.tI, uTkC: S.tkC }), drawMesh(this.mShard);
    if (cur && S.lilies) { this.pLily.use(H, C, { tF: this.field[0], tW: this.wave[0] }); drawMesh(this.mPad); if (!lod) drawMesh(this.mBloom); }
    this.pTerr.use(H, C, { tH: this.tH, tSh: this.tSh }); drawMesh(this.mTerr);
    return H;
  }
  skyPass(H, C) { this.pSky.use(H, C); gl.bindVertexArray(gl.fsTri); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  simulate(S) {
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    const wr = { tF: this.field[0], tR: this.tR, tI: this.tI };
    if (S.dt > 0) {
      fsPass(this.pField, this.field[1], wr, S.field); this.field.reverse();
      if (S.cur.ice < 1) for (let i = 0; i < 2; i++) { fsPass(this.pWave, this.wave[1], { tW: this.wave[0] }, S.wave, i ? { uRing: [0, 0, 0, 0] } : {}); this.wave.reverse(); }
    }
    fsPass(this.pLM, this.tLM, wr, { tF: this.field[0], uGuide: S.guide, uWinter: S.cur.day < .5 ? 1 : 0, uHole: S.hole }); genMips(this.tLM);
    this.flushGrit();
  }

  draw(S) {
    this.simulate(S);
    const { side } = S, wr = { tF: this.field[0], tR: this.tR, tI: this.tI }; this.frame++;

    // cameras: the same eye serves both halves; the far one just reads it upside down
    const cam = S.cam, proj = M.persp(cam.fov, this.w / this.h, .3, 2600), view = M.view(cam.eye, cam.r, cam.u, cam.b), vp = M.mul(proj, view);
    const C = { uVP: vp, uIVP: M.inv(vp), uEye: cam.eye, uRes: [this.w, this.h] };
    const flip = new Float32Array([-1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), mir = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const above = cam.eye[1] > 0;
    // what lies beyond the plane
    {
      const v2 = M.mul(vp, flip); bindTarget(this.half); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const Cb = { uVP: v2, uIVP: M.inv(v2), uEye: [-cam.eye[0], -cam.eye[1], cam.eye[2]], uRes: [this.half.w, this.half.h] };
      this.skyPass(this.scene(S, -side, Cb, 1), Cb);
    }
    if (above) {
      const v3 = M.mul(vp, mir); bindTarget(this.refl); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const Cr = { uVP: v3, uIVP: M.inv(v3), uEye: [cam.eye[0], -cam.eye[1], cam.eye[2]], uRes: [this.refl.w, this.refl.h] };
      this.skyPass(this.scene(S, side, Cr, 1), Cr);
    }
    const main = this.ms || this.main; bindTarget(main); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const H = this.scene(S, side, C, 0);
    this.pPlane.use(H, C, wr, { tW: this.wave[0], tB: this.half, tS: this.refl, uIce: S.cur.ice, uWinK: S.winK, uGuide: S.guide, uCov: S.cov, uSOn: above ? 1 : 0, uPulse: S.pulse, uHole: S.hole });
    drawMesh(this.mPlane);
    this.skyPass(H, C);
    if (this.ms) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.main.fbo);
      gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.fbo); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    }
    // depth is sampled below, so particles and post run on a depth-less view of the same colour
    const NF = { uNF: [.3, 2600], tD: this.main.depth };
    if (!this.mainNoZ || this.mainNoZ.tex !== this.main.tex) { this.mainNoZ && gl.deleteFramebuffer(this.mainNoZ.fbo); this.mainNoZ = { ...this.main, fbo: gl.createFramebuffer() }; gl.bindFramebuffer(gl.FRAMEBUFFER, this.mainNoZ.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.main.tex, 0); }
    gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    if (S.volOn) {
      fsPass(this.pVol, this.vol, H, C, NF, { uFrame: this.frame, uVK: S.vk, uNearF: S.nearF });
      fsPass(this.pVB, this.vol2, NF, { tX: this.vol, uStep: [1 / this.vol.w, 0] }); fsPass(this.pVB, this.vol, NF, { tX: this.vol2, uStep: [0, 1 / this.vol.h] });
    }
    bindTarget(this.mainNoZ); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const Pt = { uRight: cam.r, uUp: cam.u };
    this.pGrit.use(H, C, NF, Pt, { uSim: S.sim }); gl.bindVertexArray(this.vGrit.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.NG);
    if (S.flakes > .01) { this.pSnow.use(H, C, NF, Pt, { uDrift: S.drift, uVel: S.wind, uSummer: S.fluff, uAmt: S.flakes }); gl.bindVertexArray(gl.fsTri); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 9000); }
    gl.disable(gl.BLEND);
    // bloom
    let src = this.main;
    this.bl.forEach((t, i) => { fsPass(this.pDown, t, { tX: src, uPx: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); src = t; });
    for (let i = 4; i >= 0; i--) { fsPass(this.pUp, this.bu[i], { tX: src, tY: this.bl[i], uPx: [1 / src.w, 1 / src.h], uK: .92 }); src = this.bu[i]; }
    fsPass(this.pFinal, null, NF, { uVs: [this.vol.w, this.vol.h], tX: this.main, tG: this.bu[0], tV: this.vol, tN: this.tN, uExp: S.exp, uTime: S.time, uAsp: this.w / this.h, uWet: S.wet, uFlash: S.flash, uBloom: S.bloom, uFade: S.fade, uGrain: lerp(.035, .018, S.cur.day), uVol: S.volOn ? 1 : 0, uWarm: S.warm });
  }
}
