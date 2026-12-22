/* Draws Sim.S. One sun, one shadow map, 4x MSAA for the solids, the soup refracting whatever is under it, then a lens. */
'use strict';
const Scene = (() => {
  const { M, V } = GLX;
  let gl, P = {}, mesh = {}, T = {}, RT = null, W = 0, H = 0, frame = 0;
  const Q = { scale: 1, samples: 4 };
  const sun = V.norm([-.56, .80, -.46]);
  const TOPN = 1024, WAVEN = 384;
  let glyph, inst, instArr = new Float32Array(12 * 900), order = {}, dotI, dotArr = new Float32Array(12 * 1200), quadVao, wave, dye, velTex, vol, atlasTex, bottomTex, billTex, waveAcc = 0, dyeInit = 1;
  const cam = { pos: [0, 5, 4], at: [0, .45, 0], fov: .46, view: null, proj: null, vp: null, fwd: [0, -1, 0], focus: 6, aper: 1.2 };
  const bill = { x: -2.02, z: -.02, a: .10, s: 1, h: 1.75 };

  function init(canvas) {
    gl = GLX.init(canvas); if (!gl) return false;
    const p = (n, v, f) => P[n] = GLX.program(v, f, n), G = GLSL;
    p('env', G.TRI, G.ENVMAP); p('solid', G.SOLID_VS, G.SOLID_FS); p('letter', G.LETTER_VS, G.LETTER_FS);
    p('letterS', G.LETTER_SHADOW_VS, G.SHADOW_FS); p('solidS', G.SOLID_SHADOW_VS, G.SHADOW_FS);
    p('topL', G.TOP_LETTER_VS, G.TOP_LETTER_FS); p('topD', G.TOP_DOT_VS, G.TOP_DOT_FS);
    p('wave', G.TRI, G.WAVE_FS); p('dye', G.TRI, G.DYE_FS); p('soup', G.SOUP_VS, G.SOUP_FS);
    p('bub', G.BUB_VS, G.BUB_FS); p('drop', G.DROP_VS, G.LIQ_FS); p('dropS', G.DROP_VS, G.SHADOW_FS); p('flat', G.FLAT_VS, G.LIQ_FS); p('stain', G.STAIN_VS, G.STAIN_FS);
    p('steam', G.TRI, G.STEAM_FS); p('comp', G.TRI, G.COMP_FS); p('down', G.TRI, G.DOWN_FS); p('up', G.TRI, G.UP_FS); p('dof', G.TRI, G.DOF_FS); p('final', G.TRI, G.FINAL_FS);
    return true;
  }

  function build(billCanvas) {
    const L = Shapes.letters(); glyph = L; mesh.letters = GLX.mesh(L.mesh); inst = GLX.instanced(mesh.letters.vao);
    mesh.plate = GLX.mesh(Shapes.plate()); mesh.soup = GLX.mesh(Shapes.disc(150, 300)); mesh.spoon = GLX.mesh(Shapes.spoon());
    mesh.shaker = GLX.mesh(Shapes.shaker()); mesh.bottle = GLX.mesh(Shapes.bottle());
    mesh.cloth = GLX.mesh({ pos: [-90, 0, -90, 90, 0, -90, 90, 0, 40, -90, 0, 40], nor: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], idx: [0, 2, 1, 0, 3, 2] });
    mesh.bill = GLX.mesh(Shapes.sheet(1.1, 1.1 * bill.h, (u, v) => .012 + .10 * Math.pow(Math.max(0, v - .62) / .38, 2) * (.35 + .65 * u) + .03 * Math.pow(Math.max(0, .12 - v) / .12, 2)));
    mesh.dome = GLX.mesh(Shapes.sphere(20, 7, true)); mesh.ball = GLX.mesh(Shapes.sphere(12, 8)); mesh.film = GLX.mesh(Shapes.disc(6, 32));
    mesh.domeI = GLX.instanced(mesh.dome.vao); mesh.ballI = GLX.instanced(mesh.ball.vao);
    quadVao = gl.createVertexArray(); dotI = GLX.instanced(quadVao); mesh.topVao = gl.createVertexArray(); mesh.topI = GLX.instanced(mesh.topVao);

    const at = Shapes.atlas(); atlasTex = GLX.texture(at.w, at.h, 'r16f', { type: gl.FLOAT, data: at.data });
    T.env = GLX.target(1024, 512, 'rgba16f', { mip: true, repeatS: true }); T.shadow = GLX.shadowTarget(1536);
    T.top = GLX.target(TOPN, TOPN, 'rgba16f'); T.stain = GLX.target(2048, 2048, 'r8');
    wave = GLX.pingpong(WAVEN, WAVEN, 'rg16f'); dye = GLX.pingpong(WAVEN, WAVEN, 'rg16f');
    velTex = GLX.texture(Flow.N, Flow.N, 'rg16f', { type: gl.FLOAT, data: Flow.tex });
    vol = volume(); bottomTex = canvasTex(bottomCanvas(), false); billTex = canvasTex(billCanvas, true);
    // the room only needs painting once
    GLX.bind(T.env); GLX.use(P.env, {}); GLX.tri(); gl.bindTexture(gl.TEXTURE_2D, T.env.tex); gl.generateMipmap(gl.TEXTURE_2D);
    gl.enable(gl.CULL_FACE); gl.disable(gl.CULL_FACE);
  }

  function canvasTex(c, aniso) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    const e = aniso && gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameteri(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return { tex: t };
  }
  function setBill(c) { gl.bindTexture(gl.TEXTURE_2D, billTex.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); }

  /* Fired into the glaze, only legible once the soup is gone. */
  function bottomCanvas() {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
    const cap = 175, line = (t, y) => { let w = 0; const gap = .40; for (const ch of t) w += (Shapes.G[ch][0] + gap) * cap; let x = 512 - (w - gap * cap) / 2;
      for (const ch of t) { for (const s of Shapes.G[ch].slice(1)) { g.beginPath(); s.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](x + p[0] * cap, y + p[1] * cap)); g.stroke(); } x += (Shapes.G[ch][0] + gap) * cap; } };
    g.lineWidth = cap * .19; line('WHAT', 512 - cap - 38); line('SOUP?', 512 + 38);
    return c;
  }

  function volume() { // tileable value noise, two octaves
    const n = 48, d = new Uint8Array(n * n * n), lat = f => { const a = new Float32Array(f * f * f); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return (x, y, z) => { x *= f; y *= f; z *= f; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); const q = (a_, b, c) => a[((c % f) * f + (b % f)) * f + (a_ % f)]; const m = (a_, b, t) => a_ + (b - a_) * t; return m(m(m(q(i, j, k), q(i + 1, j, k), u), m(q(i, j + 1, k), q(i + 1, j + 1, k), u), v), m(m(q(i, j, k + 1), q(i + 1, j, k + 1), u), m(q(i, j + 1, k + 1), q(i + 1, j + 1, k + 1), u), v), w); }; };
    const o = [[lat(5), .52], [lat(11), .30], [lat(23), .18]];
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (const [f, a] of o) s += a * f(x / n, y / n, z / n); d[(z * n + y) * n + x] = clamp((s - .5) * 1.7 + .5, 0, 1) * 255; }
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, n, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
    return { tex: t };
  }

  function resize(w, h) {
    if (w === W && h === H && RT) return; W = w; H = h;
    if (RT) { for (const k in RT) Array.isArray(RT[k]) ? RT[k].forEach(GLX.free) : GLX.free(RT[k]); }
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1); RT = { ms: GLX.msaa(w, h, Q.samples), scene: GLX.target(w, h, 'rgba16f'), comp: GLX.target(w, h, 'rgba16f'), half: GLX.target(hw, hh, 'rgba16f'), dof: GLX.target(hw, hh, 'rgba16f'), steam: GLX.target(Math.max(2, w >> 2), Math.max(2, h >> 2), 'rgba16f'), down: [], up: [] };
    let a = hw, b = hh; for (let i = 0; i < 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); RT.down.push(GLX.target(a, b, 'r11')); RT.up.push(GLX.target(a, b, 'r11')); }
  }

  function aim() {
    cam.proj = M.persp(cam.fov, W / H, .3, 120); cam.view = M.look(cam.pos, cam.at, [0, 1, 0]); cam.vp = M.mul(cam.proj, cam.view);
    cam.fwd = V.norm(V.sub(cam.at, cam.pos));
  }
  function inverse(m) { // general 4x4
    const a = m, o = new Float32Array(16), s = [], b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6], b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14], d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
    o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
    o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
    o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
    return o;
  }
  /* Screen (-1..1) to a point on the plane y = h. */
  function pick(nx, ny, h) {
    const inv = inverse(cam.vp), f = z => { const v = [0, 1, 2, 3].map(r => inv[r] * nx + inv[4 + r] * ny + inv[8 + r] * z + inv[12 + r]); return [v[0] / v[3], v[1] / v[3], v[2] / v[3]]; };
    const a = f(-1), b = f(1), t = (h - a[1]) / (b[1] - a[1]); return [a[0] + (b[0] - a[0]) * t, h, a[2] + (b[2] - a[2]) * t];
  }

  function packLetters(S) {
    const by = {}; for (const c of Shapes.CHARS) by[c] = [];
    for (const l of S.letters) if (l.mode !== 'out') by[l.c].push(l);
    let n = 0; order = [];
    Shapes.CHARS.forEach((c, k) => { if (!by[c].length) return; order.push([c, n, by[c].length]);
      for (const l of by[c]) { const o = n * 12, fl = l.mode === 'float' ? 1 : 0; instArr.set([l.x, l.y, l.z, l.yaw, l.pitch, l.roll, l.scale, k, l.stain, c === '.' ? 1 : 0, fl, l.pull || 0], o); n++; } });
    return n;
  }
  function drawLetters() { gl.bindVertexArray(mesh.letters.vao); for (const [c, off, n] of order) { const r = glyph.range[c]; inst.point(off); gl.drawElementsInstanced(gl.TRIANGLES, r[1], gl.UNSIGNED_INT, r[0] * 4, n); } }

  /* Droplets, plus the fly, which is made of the same thing. Returns the instance count, already uploaded. */
  function packDrops(S) {
    let n = 0; const put = (x, y, z, r, a, b, c, k) => dotArr.set([x, y, z, r, a, b, c, k, 0, 0, 0, 0], n++ * 12);
    for (const d of S.drops) put(d.x, d.y, d.z, d.r, d.vx * .35, d.vy * .35, d.vz * .35, 0);
    const f = S.fly; if (f.mode !== 'away') {
      const c = Math.cos(f.yaw), s = Math.sin(f.yaw), k = f.size, air = f.mode === 'air';
      const part = (a, b, u, r, da, db, du, kind) => put(f.x + (c * a + s * b) * k, f.y + u * k, f.z + (-s * a + c * b) * k, r * k, c * da + s * db, du, -s * da + c * db, kind);
      part(-.023, 0, .0150, .0135, .65, 0, 0, 0); part(0, 0, .0170, .0120, .2, 0, 0, 0); part(.0180, 0, .0155, .0088, 0, 0, 0, 0);
      const beat = air ? Math.sin(f.t * 190) * .9 : 0;
      for (const q of [-1, 1]) {
        part(.0215, q * .0060, .0175, .0050, 0, 0, 0, 2); part(-.021, q * (air ? .021 : .0115), .0245 + Math.abs(beat) * .008, .0100, air ? -.7 : -1.7, q * (air ? 1.9 : .55), beat, 1);
        for (let i = -1; i <= 1; i++) { const rub = i === 1 && f.rub > 0 ? Math.sin(f.t * 38) : 0; part(i * .013 + (i === 1 ? .008 : 0), q * (rub || f.rub > 0 && i === 1 ? .006 : .019), air ? .005 : .0075, .0072, i * 2.6 + rub * 2, q * (f.rub > 0 && i === 1 ? .8 : 4.4), -2.2, 0); }
      }
    }
    if (n) mesh.ballI.upload(dotArr, n); return n;
  }
  const drawDrops = n => { gl.bindVertexArray(mesh.ball.vao); mesh.ballI.point(0); gl.drawElementsInstanced(gl.TRIANGLES, mesh.ball.n, gl.UNSIGNED_INT, 0, n); };

  function render(S, fx, dt) {
    frame++; aim();
    const R = S.R, time = S.time, surf = { uWave: wave.a, uTop: T.top, uVortex: [S.vortex * .31 * clamp((S.level - .14) / .30, 0, 1), S.spin || 0, 0, R], uSwell: S.swell };
    const nL = packLetters(S);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

    // ripples
    waveAcc = Math.min(waveAcc + dt * 240, 8); let first = true; gl.bindVertexArray(null);
    while (waveAcc >= 1) { waveAcc--; const src = first ? S.src.splice(0, 32) : []; const f = new Float32Array(128); src.forEach((s, i) => f.set(s, i * 4));
      GLX.bind(wave.b); GLX.use(P.wave, { uWave: wave.a, uSrc: f, uN: src.length, uR: R, uDamp: .9925 }); GLX.tri(); wave.swap(); first = false; }
    if (S.src.length > 96) S.src.length = 96;
    surf.uWave = wave.a;
    // dregs and grease
    gl.bindTexture(gl.TEXTURE_2D, velTex.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, Flow.N, Flow.N, gl.RG, gl.FLOAT, Flow.tex);
    GLX.bind(dye.b); GLX.use(P.dye, { uDye: dye.a, uVel: velTex, uDt: dt, uTime: time, uHeat: S.heat, uInit: dyeInit }); GLX.tri(); dye.swap(); dyeInit = 0;

    // the skin of the soup from above: menisci, fat, froth
    GLX.bind(T.top); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    inst.upload(instArr, nL);
    if (nL) { mesh.topI.upload(instArr, nL); gl.bindVertexArray(mesh.topVao); mesh.topI.point(0); GLX.use(P.topL, { uAtlas: atlasTex, uLevel: S.level }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nL); }
    let nd = 0; for (const d of S.dots) { const f = d.kind ? 1 : Math.min(1, d.life * 2); dotArr.set([d.x, d.z, d.r * f, d.kind, 0, 0, 0, 0, 0, 0, 0, 0], nd++ * 12); }
    if (nd) { dotI.upload(dotArr, nd); gl.bindVertexArray(quadVao); dotI.point(0); GLX.use(P.topD, {}); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nd); }

    // spills are permanent
    if (S.stains.length) { let n = 0; for (const s of S.stains.splice(0, 200)) dotArr.set([s[0], s[1], s[2], s[3], s[4], s[5], s[6], 0, 0, 0, 0, 0], n++ * 12);
      GLX.bind(T.stain); gl.blendEquation(gl.MAX); dotI.upload(dotArr, n); gl.bindVertexArray(quadVao); dotI.point(0); GLX.use(P.stain, {}); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.blendEquation(gl.FUNC_ADD); }
    gl.disable(gl.BLEND);

    // things on the table
    const sp = S.spoon, I = M.trs([0, 0, 0], 0, 0, 0);
    const spoonM = M.trs([sp.x, sp.y, sp.z], sp.yaw, 0, sp.roll + .06);
    const things = [['plate', 1, I], ['spoon', 2, spoonM], ['shaker', 4, M.trs([2.05, 0, -1.55], .4, 0, 0)], ['bottle', 5, M.trs([2.62, 0, -1.25], 2.1, 0, 0, 1.05)], ['bill', 3, M.trs([bill.x, 0, bill.z], bill.a, 0, 0, bill.s)]];

    // shadows
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); GLX.bind(T.shadow); gl.clear(gl.DEPTH_BUFFER_BIT);
    const sunV = M.look(V.mul(sun, 9), [0, .2, 0], [0, 0, -1]), sunM = M.mul(M.ortho(-3.1, 3.1, -2.7, 2.7, 4, 14), sunV);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    for (const [m, , mat] of things) { GLX.use(P.solidS, { uVP: sunM, uModel: mat }); GLX.draw(mesh[m]); }
    if (nL) { GLX.use(P.letterS, Object.assign({ uVP: sunM }, surf)); drawLetters(); }
    const nDrops = packDrops(S); if (nDrops) { GLX.use(P.dropS, { uVP: sunM }); drawDrops(nDrops); }
    gl.disable(gl.POLYGON_OFFSET_FILL);

    const light = { uEnv: T.env, uShadow: T.shadow, uSunMat: sunM, uSun: sun, uCam: cam.pos, uTime: time, uGold: fx.gold || 0, uVP: cam.vp, uFwd: cam.fwd, uLevel: S.level };
    GLX.bind(RT.ms); gl.clearColor(.85, .70, .42, 30); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    GLX.use(P.solid, Object.assign({ uStain: T.stain, uTex: billTex, uBottom: bottomTex, uTide: S.tide, uWet: sp.wet || 0, uCheck: [bill.x, bill.z, bill.a, bill.h], uMat: 0, uModel: I }, light)); GLX.draw(mesh.cloth);
    for (const [m, id, mat] of things) { GLX.set(P.solid, { uMat: id, uModel: mat }); GLX.draw(mesh[m]); }
    if (nL) { GLX.use(P.letter, Object.assign({}, light, surf)); drawLetters(); }
    GLX.resolve(RT.ms, RT.scene);

    gl.bindFramebuffer(gl.FRAMEBUFFER, RT.ms.fb); gl.viewport(0, 0, W, H);
    if (S.level > .125) { GLX.use(P.soup, Object.assign({ uScene: RT.scene, uDye: dye.a, uRes: [W, H], uR: R, uHeat: S.heat }, light, surf)); GLX.draw(mesh.soup); }
    if (sp.liquid > .01) { const q = Math.sqrt(sp.liquid), mm = M.mul(spoonM, new Float32Array([Shapes.SPOON.a * .93 * q, 0, 0, 0, 0, 1, 0, 0, 0, 0, Shapes.SPOON.b * .90 * q, 0, 0, -.012 - .05 * (1 - sp.liquid), 0, 1]));
      GLX.use(P.flat, Object.assign({ uModel: mm, uRip: sp.blow || 0 }, light)); GLX.draw(mesh.film); }
    if (nDrops) { GLX.use(P.drop, Object.assign({ uRip: 0 }, light)); drawDrops(nDrops); }
    if (S.bubbles.length) { let n = 0; for (const b of S.bubbles) dotArr.set([b.x, b.z, b.r, 1, 0, 0, 0, 0, 0, 0, 0, 0], n++ * 12);
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
      GLX.use(P.bub, Object.assign({}, light, surf)); mesh.domeI.upload(dotArr, n); gl.bindVertexArray(mesh.dome.vao); mesh.domeI.point(0); gl.drawElementsInstanced(gl.TRIANGLES, mesh.dome.n, gl.UNSIGNED_INT, 0, n);
      gl.depthMask(true); gl.disable(gl.BLEND); }
    GLX.resolve(RT.ms, RT.scene); gl.disable(gl.DEPTH_TEST);

    // air
    GLX.bind(RT.steam); GLX.use(P.steam, Object.assign({ uScene: RT.scene, uVol: vol, uInv: inverse(cam.vp), uSteam: fx.steam, uFrame: frame % 16, uPart: fx.part || 0, uPuff: [sp.x, sp.y, sp.z, fx.puff || 0] }, light)); GLX.tri();
    // lens
    GLX.bind(RT.comp); GLX.use(P.comp, { uScene: RT.scene, uSteamT: RT.steam, uFocus: cam.focus, uAper: cam.aper }); GLX.tri();
    GLX.bind(RT.half); GLX.use(P.down, { uSrc: RT.comp, uPx: [.9 / W, .9 / H], uFirst: 1 }); GLX.tri();
    GLX.bind(RT.dof); GLX.use(P.dof, { uSrc: RT.half, uPx: [1 / RT.half.w, 1 / RT.half.h], uMaxR: H / 1080 * 13 }); GLX.tri();
    let prev = RT.half; RT.down.forEach((t, i) => { GLX.bind(t); GLX.use(P.down, { uSrc: prev, uPx: [1 / prev.w, 1 / prev.h], uFirst: i ? 0 : .15 }); GLX.tri(); prev = t; });
    for (let i = RT.down.length - 2; i >= 0; i--) { GLX.bind(RT.up[i]); GLX.use(P.up, { uSrc: prev, uAdd: RT.down[i], uPx: [1 / prev.w, 1 / prev.h], uK: 1 }); GLX.tri(); prev = RT.up[i]; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    GLX.use(P.final, { uSharp: RT.comp, uDof: RT.dof, uBloom: prev, uRes: [W, H], uTime: performance.now() / 1000 % 100, uExp: fx.exposure || 1, uScald: fx.scald || 0, uFade: fx.fade === undefined ? 1 : fx.fade, uGold: fx.gold || 0 }); GLX.tri();
  }
  function clean() { GLX.bind(T.stain); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }

  return { init, build, resize, render, pick, setBill, clean, cam, bill, Q, ready: () => GLX.ready(), get gl() { return gl; }, get size() { return [W, H]; } };
})();
