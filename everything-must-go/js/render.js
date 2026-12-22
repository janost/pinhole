'use strict';
/* Owns the GPU side: programs, baked textures, targets, and the order of passes. */
const Renderer = (() => {
  let gl, P = {}, T = {}, G = {}, M = {}, ubo;
  const F = new Float32Array(FRAME_FLOATS);
  let W = 0, HH = 0;
  const set = (name, v) => { const [o, n] = FRAME_INDEX[name]; if (n === 1) F[32 + o] = v; else for (let i = 0; i < n; i++) F[32 + o + i] = v[i]; };

  const PROGRAMS = {
    bakeNoise: ['fsq', 'bakeNoise'], skyLUT: ['fsq', 'skyLUT'], galaxy: ['fsq', 'bakeGalaxy'], nebula: ['fsq', 'bakeNebula'],
    sky: ['skyVS', 'skyFS'], height: ['fsq', 'heightFS'], ground: ['groundVS', 'groundFS'],
    cloth: ['clothVS', 'clothFS'], clothShadow: ['clothShadowVS', 'shadowFS'], ribbon: ['ribbonVS', 'ribbonFS'], ribbonShadow: ['ribbonVS', 'whiteFS'],
    prop: ['propVS', 'propFS'], propShadow: ['propVS', 'shadowFS'], column: ['columnVS', 'columnFS'], card: ['cardVS', 'cardFS'], dust: ['dustVS', 'dustFS'],
    tree: ['treeVS', 'treeFS'], grass: ['grassVS', 'grassFS'], fish: ['fishVS', 'fishFS'],
    water: ['fsq', 'waterFS'], copy: ['fsq', 'copyFS'], bright: ['fsq', 'brightFS'], down: ['fsq', 'downFS'], up: ['fsq', 'upFS'], grade: ['fsq', 'gradeFS'],
  };

  function init(canvas) {
    gl = GLX.init(canvas);
    if (!gl) return false;
    for (const k in PROGRAMS) P[k] = new GLX.Program(SHADERS[PROGRAMS[k][0]], SHADERS[PROGRAMS[k][1]], k);
    ubo = gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
    gl.bufferData(gl.UNIFORM_BUFFER, F.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo);
    return true;
  }

  function bake(prog, w, h, fmt, opt, vals) {
    const t = GLX.target(w, h, fmt, opt);
    GLX.bind(t); P[prog].use(vals); GLX.fullscreen();
    if (opt.mip) { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); }
    return t;
  }

  function build(dancer) {
    gl.disable(gl.DEPTH_TEST);
    T.noise = bake('bakeNoise', 512, 512, 'rgba8', { mip: true, repeat: true });
    T.galaxy = bake('galaxy', 1024, 1024, 'rgba16f', { mip: true }, { uNoise: T.noise });
    T.nebula = bake('nebula', 1024, 1024, 'rgba16f', { mip: true });
    // tiling 3D value noise, three octaves deep, for the boiling sun
    const n = 48, vol = new Uint8Array(n * n * n), lat = c => { const a = new Float32Array(c * c * c); for (let i = 0; i < a.length; i++) a[i] = h01(i * 1.37 + c * 11.1); return a; };
    const oct = [[6, .55], [12, .3], [24, .15]].map(([c, a]) => [c, a, lat(c)]);
    const sm = t => t * t * (3 - 2 * t);
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let v = 0;
      for (const [c, a, L] of oct) {
        const k = c / n, fx = x * k, fy = y * k, fz = z * k, ix = fx | 0, iy = fy | 0, iz = fz | 0, u = sm(fx - ix), w = sm(fy - iy), q = sm(fz - iz);
        const g = (i, j, l) => L[((ix + i) % c) + ((iy + j) % c) * c + ((iz + l) % c) * c * c];
        v += a * lerp(lerp(lerp(g(0, 0, 0), g(1, 0, 0), u), lerp(g(0, 1, 0), g(1, 1, 0), u), w), lerp(lerp(g(0, 0, 1), g(1, 0, 1), u), lerp(g(0, 1, 1), g(1, 1, 1), u), w), q);
      }
      vol[x + y * n + z * n * n] = Math.max(0, Math.min(255, v * 255));
    }
    const vt = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, vt);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, n, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, vol);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'REPEAT'], ['WRAP_T', 'REPEAT'], ['WRAP_R', 'REPEAT']]) gl.texParameteri(gl.TEXTURE_3D, gl['TEXTURE_' + k], gl[v]);
    T.vol = { tex: vt };

    T.face = GLX.texture(0, 0, 'srgba8', { source: Art.face(), mip: true });
    T.sign = GLX.texture(0, 0, 'srgba8', { source: Art.sign(), mip: true });
    T.cards = [...CARDS, REOPEN].map(c => GLX.texture(0, 0, 'rgba8', { source: Art.card(c.lines), mip: true }));

    const f32 = GLX.floatLinear ? 'rgba32f' : 'rgba16f';
    G.sky = GLX.target(192, 128, 'rgba16f', { mip: true, wrapS: 'REPEAT' });
    G.h0 = GLX.target(384, 384, f32); G.h1 = GLX.target(512, 512, f32);
    G.shadow = GLX.target(1024, 1024, 'rgba8', { depth: true });

    // simulation texture: body rows, then the two sleeves, then ribbons
    const d = dancer;
    T.simW = 96; T.simH = d.NR + 2 * d.AR + 3;
    T.simData = new Float32Array(T.simW * T.simH * 4);
    T.sim = GLX.texture(T.simW, T.simH, 'rgba32f', { nearest: true });

    M.ground = GLX.grid(300, 380);
    M.body = GLX.grid(72, 200); M.arm = GLX.grid(30, 64);
    M.column = GLX.grid(300, 330);
    M.card = GLX.grid(1, 1);
    const rib = (chains, nodes) => { const a = []; for (let k = 0; k < chains; k++) for (let j = 0; j < nodes - 1; j++) for (const [n, s] of [[j, -1], [j, 1], [j + 1, 1], [j, -1], [j + 1, 1], [j + 1, -1]]) a.push(k, n, s); return GLX.mesh(new Float32Array(a), 3, [[0, 3, 0]]); };
    M.hair = rib(d.HAIR, d.HN); M.fing = rib(d.FING, d.FN);
    Props.build(M);
  }

  function resize(w, h) {
    if (w === W && h === HH) return;
    W = w; HH = h;
    for (const k of ['ms', 'scene', 'water', 'refl']) { GLX.free(G[k]); }
    (G.bloom || []).forEach(GLX.free);
    G.ms = GLX.msaaTarget(w, h, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)));
    G.scene = GLX.target(w, h, 'rgba16f', { depth: true });
    G.water = GLX.target(w, h, 'rgba16f');
    G.refl = GLX.target(w >> 1, h >> 1, 'rgba16f', { depth: true, mip: true });
    G.bloom = []; let bw = w >> 1, bh = h >> 1;
    for (let i = 0; i < 6; i++) { G.bloom.push(GLX.target(Math.max(2, bw), Math.max(2, bh), 'r11')); bw >>= 1; bh >>= 1; }
  }

  function uploadDancer(d) {
    const A = T.simData, W4 = T.simW * 4;
    const rows = (off, nr, ns, row, p) => { for (let r = 0; r < nr; r++) for (let s = 0; s < ns; s++) { const i = (off + r * ns + s) * 3, k = (row + r) * W4 + s * 4; A[k] = d.x[i]; A[k + 1] = d.x[i + 1]; A[k + 2] = d.x[i + 2]; A[k + 3] = p[r]; } };
    rows(0, d.NR, d.NS, 0, d.area); rows(d.offArm[0], d.AR, d.AS, d.NR, d.areaA[0]); rows(d.offArm[1], d.AR, d.AS, d.NR + d.AR, d.areaA[1]);
    const chain = (off, n, row) => { for (let i = 0; i < n; i++) { const k = row * W4 + i * 4; A[k] = d.x[(off + i) * 3]; A[k + 1] = d.x[(off + i) * 3 + 1]; A[k + 2] = d.x[(off + i) * 3 + 2]; } };
    const r0 = d.NR + 2 * d.AR;
    chain(d.offHair, d.HAIR * d.HN, r0); chain(d.offFing[0], d.FING * d.FN, r0 + 1); chain(d.offFing[1], d.FING * d.FN, r0 + 2);
    gl.bindTexture(gl.TEXTURE_2D, T.sim.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, T.simW, T.simH, gl.RGBA, gl.FLOAT, A);
  }

  function pushFrame() { gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, F); }

  function drawDancer(d, st, shadow) {
    gl.disable(gl.CULL_FACE);
    const base = { uPos: T.sim, uSky: G.sky, uNoise: T.noise, uShadow: G.shadow.depth, uShadowCol: G.shadow, uHgt0: G.h0, uHgt1: G.h1, uFace: T.face };
    const p = shadow ? P.clothShadow : P.cloth;
    p.use(shadow ? { uPos: T.sim, uCol: st.shadowTint } : base);
    p.set({ uTube: [d.NR, d.NS, 0, 0], uRest: [2 * Math.PI * d.R * .95 / d.NS, d.hb], uLen: d.H });
    GLX.draw(M.body);
    for (let a = 0; a < 2; a++) { p.set({ uTube: [d.AR, d.AS, d.NR + a * d.AR, 1], uRest: [2 * Math.PI * d.RA / d.AS, d.ha], uLen: d.AL }); GLX.draw(M.arm); }
    const q = shadow ? P.ribbonShadow : P.ribbon, r0 = d.NR + 2 * d.AR;
    q.use(shadow ? { uPos: T.sim, uShadowPass: 1 } : { ...base, uShadowPass: 0, uAlt: 0 });
    q.set({ uRib: [r0, d.HN, .062, 0] }); GLX.draw(M.hair);
    q.set({ uAlt: 1 });
    for (let a = 0; a < 2; a++) { q.set({ uRib: [r0 + 1 + a, d.FN, .034, 0] }); GLX.draw(M.fing); }
  }

  /* st: everything main.js worked out for this frame */
  function render(st, d, out) {
    const env = { uSky: G.sky, uNoise: T.noise, uShadow: G.shadow.depth, uShadowCol: G.shadow, uHgt0: G.h0, uHgt1: G.h1 };
    uploadDancer(d);
    F.set(st.viewProj, 0); F.set(st.sunProj, 16);
    for (const k in st.f) set(k, st.f[k]);
    set('res', [W, HH]); set('px', st.f.tanY * 2 / HH); set('reflPass', 0);
    pushFrame();

    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    GLX.bind(G.sky);
    P.skyLUT.use({ uSun: st.suns, uRay: st.ray, uMie: st.mie, uOzone: st.ray, uDust: st.dust, uNight: st.f.night * st.f.airGlow });
    GLX.fullscreen();
    gl.bindTexture(gl.TEXTURE_2D, G.sky.tex); gl.generateMipmap(gl.TEXTURE_2D);

    if (st.land) {
      P.height.use({ uSky: G.sky, uNoise: T.noise });
      GLX.bind(G.h0); P.height.set({ uExt: 90 }); GLX.fullscreen();
      if (st.frame % 2 === 0 || st.still) { GLX.bind(G.h1); P.height.set({ uExt: 1500 }); GLX.fullscreen(); }
    }

    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    GLX.bind(G.shadow); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (st.f.shadowOn > 0) {
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      drawDancer(d, st, true);
      P.propShadow.use({ uShadowPass: 1, uSinkY: st.sink, uCol: [0, 0, 0, 1], uSky: G.sky, uNoise: T.noise });
      Props.drawSolid(M, st, P.propShadow, true);
      if (st.trees > 0) { P.tree.use({ ...env, uPass: 1 }); Props.drawTrees(M, st, P.tree); }
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }

    if (st.reflect) {
      GLX.bind(G.refl); set('reflPass', 1); pushFrame();
      gl.clear(gl.DEPTH_BUFFER_BIT);
      drawWorld(st, d, env, true);
      gl.bindTexture(gl.TEXTURE_2D, G.refl.tex); gl.generateMipmap(gl.TEXTURE_2D);
      set('reflPass', 0); pushFrame();
    }

    GLX.bind(G.ms); gl.clear(gl.DEPTH_BUFFER_BIT);
    drawWorld(st, d, env, false);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, G.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, G.scene.fb);
    gl.blitFramebuffer(0, 0, W, HH, 0, 0, W, HH, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    if (st.f.sea > 0) gl.blitFramebuffer(0, 0, W, HH, 0, 0, W, HH, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.ms.fb); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);

    let src = G.scene;
    if (st.f.sea > 0) { GLX.bind(G.water); P.water.use({ uSky: G.sky, uNoise: T.noise, uCol: G.scene, uDepth: G.scene.depth }); GLX.fullscreen(); src = G.water; }

    // bloom
    GLX.bind(G.bloom[0]); P.bright.use({ uTex: src, uPx: [.5 / W, .5 / HH] }); GLX.fullscreen();
    P.down.use();
    for (let i = 1; i < G.bloom.length; i++) { const s = G.bloom[i - 1]; GLX.bind(G.bloom[i]); P.down.set({ uTex: s, uPx: [1 / s.w, 1 / s.h] }); GLX.fullscreen(); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    P.up.use({ uK: .85 });
    for (let i = G.bloom.length - 1; i > 0; i--) { const s = G.bloom[i]; GLX.bind(G.bloom[i - 1]); P.up.set({ uTex: s, uPx: [1 / s.w, 1 / s.h] }); GLX.fullscreen(); }
    gl.disable(gl.BLEND);

    GLX.bind(out || null);
    P.grade.use({ uSky: G.sky, uNoise: T.noise, uCol: src, uBloom: G.bloom[0], uGrade: st.grade, uBang: st.bang });
    GLX.fullscreen();
  }

  function drawWorld(st, d, env, mirror) {
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    if (st.dancer) drawDancer(d, st, false);
    P.prop.use({ ...env, uShadowPass: 0, uSinkY: st.sink, uSign: T.sign, uLights: st.lights });
    Props.drawSolid(M, st, P.prop, false, mirror);
    if (st.trees > 0) { P.tree.use({ ...env, uPass: 0 }); Props.drawTrees(M, st, P.tree); }
    if (!mirror) {
      if (st.f.canyon > 0) { P.column.use(env); GLX.draw(M.column); }
      if (st.f.grassy > .02) { P.grass.use(env); gl.bindVertexArray(GLX.vao0); gl.drawArraysInstanced(gl.TRIANGLES, 0, 9, 7000); }
      if (st.fish > 0) { P.fish.use(env); Props.drawFish(M, st, P.fish); }
      if (st.ground) { P.ground.use({ ...env, uGrid: st.grid, uRefl: G.refl }); GLX.draw(M.ground); }
    }
    gl.depthMask(false);
    P.sky.use({ uSky: G.sky, uNoise: T.noise, uGalaxy: T.galaxy, uNebTex: T.nebula, uVol: T.vol }); GLX.fullscreen();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(st.f.sea > 0);                      // under water the letters need a depth, the water pass fogs by it
    for (const c of st.cards) { P.card.use({ uSky: G.sky, uNoise: T.noise, uCard: T.cards[c.i], uRect: c.rect, uBase: c.base, uInk: c.ink, uMode: c.mode }); GLX.draw(M.card); }
    gl.depthMask(false);
    if (!mirror) for (const p of st.dustLayers) {
      P.dust.use({ ...env, uKind: p.kind, uBox: p.box, uVel: p.vel, uSize: p.size, uTint: p.tint });
      gl.bindVertexArray(GLX.vao0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.count);
    }
    gl.disable(gl.BLEND); gl.depthMask(true);
  }

  const compiled = () => Object.values(P).every(p => p.done());
  return { init, build, compiled, resize, render, get gl() { return gl; }, get size() { return [W, HH]; } };
})();
