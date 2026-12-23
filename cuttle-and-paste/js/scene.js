// Draws one frame. Takes a plain object of numbers (see Story.S) and knows nothing about why.
'use strict';
function Scene(canvas) {
  const G = makeGL(canvas); if (!G) return null;
  const gl = G.gl, small = Math.min(innerWidth, innerHeight) < 560 && matchMedia('(pointer:coarse)').matches;
  const Q = { skin: small ? 1536 : 2560, scale: 1, half: false, ms: small ? 2 : 4, dpr: small ? 1.75 : 2 };
  const P = {}, add = (n, v, f) => P[n] = G.program(n, v, f);
  add('sand', 0, FS_SAND); add('pap', 0, FS_PAP); add('caus', VS_CAUS, FS_CAUS); add('pos', VS_BODY, FS_POS); add('shadow', VS_BODY, FS_NONE); add('dilate', 0, FS_DILATE);
  add('sim', 0, FS_SIM); add('skin', VS_BODY, FS_SKIN); add('floor', VS_FLOOR, FS_FLOOR); add('sky', 0, FS_SKY); add('copy', 0, FS_COPY); add('saver', 0, FS_SAVER); add('snow', VS_SNOW, FS_SNOW);
  add('down', 0, FS_DOWN); add('up', 0, FS_UP); add('final', 0, FS_FINAL); for (const k in INK) add('i_' + k, 0, INK[k]);
  const body = Anatomy.build(gl);
  // a flat grid for the floor and the caustics
  const gN = 180, gv = [], gi = []; for (let y = 0; y <= gN; y++) for (let x = 0; x <= gN; x++) gv.push(x / gN, y / gN, 0, 0);
  for (let y = 0; y < gN; y++) for (let x = 0; x < gN; x++) { const a = y * (gN + 1) + x, b = a + gN + 1; gi.push(a, a + 1, b, b, a + 1, b + 1); }
  const grid = gl.createVertexArray(); gl.bindVertexArray(grid); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(gv), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(gi), gl.STATIC_DRAW); gl.bindVertexArray(null);

  const skH = Math.round(Q.skin * PELT.h / PELT.w);
  const T = {
    sand: G.target(2048, 2048, 'rgba8', { repeat: true, mip: true }), pap: G.target(1536, 648, 'rgba16f'), caus: G.target(512, 512, 'rgba16f', { repeat: true, mip: true }),
    pos: G.target(1024, 432, 'rgba16f'), pos2: G.target(1024, 432, 'rgba16f'), skin: G.pair(Q.skin, skH, 'rgba16f', { mip: true }), shadow: G.target(1024, 1024, 'depth', { cmp: true }),
    mem: G.target(2048, 864, 'rgba16f', { mip: true }), k: G.tex(64, 28, 'r8', {}), blank: G.tex(1, 1, 'rgba8', { data: new Uint8Array([128, 110, 80, 255]) }),
    saverA: null, saverB: null, mir: null,
  };
  const kGrid = new Uint8Array(64 * 28);
  let baked = false, sz = null, owed = 0, odd = false;
  const cam = { eye: [0, 20, 18], vp: null, vp0: null, pix: 0, zoom: 1, cx: 0, cy: 0 };

  const once = () => { // the slow bits, drawn once
    G.bind(T.sand); G.use(P.sand); G.full(); G.mips(T.sand);
    G.bind(T.pap); G.use(P.pap); G.full();
    G.bind(T.mem); gl.clearColor(.2, .1, .05, 1); gl.clear(gl.COLOR_BUFFER_BIT); G.mips(T.mem);
    for (const s of [T.skin.a, T.skin.b]) { G.bind(s); gl.clearColor(.45, .34, .22, 0); gl.clear(gl.COLOR_BUFFER_BIT); G.mips(s); }
    baked = true;
  };
  const resize = () => {
    const d = Math.min(devicePixelRatio || 1, Q.dpr) * Q.scale, w = Math.max(2, Math.round(innerWidth * d)), h = Math.max(2, Math.round(innerHeight * d));
    if (sz && sz.w === w && sz.h === h) return;
    if (sz) { G.free(sz.ms); G.free(sz.hdr); sz.bl.forEach(G.free); sz.up.forEach(G.free); G.free(T.mir); }
    canvas.width = w; canvas.height = h; sz = { w, h, ms: G.msaa(w, h, Q.ms), hdr: G.target(w, h, 'rgba16f'), bl: [], up: [] };
    for (let i = 1, a = w >> 1, b = h >> 1; i < 6 && Math.min(a, b) > 8; i++, a >>= 1, b >>= 1) { sz.bl.push(G.target(a, b, 'rgba16f')); sz.up.push(G.target(a, b, 'rgba16f')); }
    T.mir = G.target(Math.max(2, w * .8 | 0), Math.max(2, h * .8 | 0), 'rgba16f', { depth: true, mip: true });
    G.bind(T.mir); gl.clearColor(.2, .4, .42, 1); gl.clear(gl.COLOR_BUFFER_BIT); G.mips(T.mir);
  };
  const drawBody = all => { gl.bindVertexArray(body.vao); gl.drawElements(gl.TRIANGLES, all ? body.all : body.top, gl.UNSIGNED_INT, 0); };
  const sheetU = s => s ? [[s.x, s.y, Math.cos(s.r || 0), Math.sin(s.r || 0)], [s.hx * s.k, s.hz * s.k, s.kind, s.guess]] : [[0, 0, 1, 0], [1, 1, 0, 0]];
  // phones get the big drawings at a smaller size
  const shrink = c => { const k = Math.min(1, 1500 / Math.max(c.width, c.height)); if (!small || k === 1 || c.width < 900) return c; const o = document.createElement('canvas'); o.width = c.width * k | 0; o.height = c.height * k | 0; o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); return o; };
  const load = d => { if (d.truth) d.truth = shrink(d.truth); if (d.wrong) d.wrong = shrink(d.wrong); if (d.live) { T.saverA = T.saverA || G.target(1024, 640, 'rgba8', { mip: true }); T.saverB = T.saverB || G.target(1024, 640, 'rgba8', { mip: true }); d.ta = T.saverA; d.tb = T.saverB; } else if (d.truth) { d.ta = G.tex(d.truth.width, d.truth.height, 'srgb', { src: d.truth, mip: true }); d.tb = d.wrong ? G.tex(d.wrong.width, d.wrong.height, 'srgb', { src: d.wrong, mip: true }) : T.blank; d.truth = d.wrong = null; } else d.ta = d.tb = T.blank; return d; };
  const unload = d => { if (d && !d.live && d.ta && d.ta !== T.blank) { G.free(d.ta); if (d.tb !== T.blank) G.free(d.tb); d.ta = d.tb = null; } };

  // Keeps a copy of what the skin looks like now, for later. There is room for four.
  const remember = (i, tex) => { gl.bindFramebuffer(gl.FRAMEBUFFER, T.mem.fb); gl.viewport((i & 1) * 1024, (i >> 1) * 432, 1024, 432); G.use(P.copy, { uS: tex || T.skin.a, uFlip: tex ? 1 : 0 }); G.full(); G.mips(T.mem); };

  // ink, only while there is any
  const ink = { on: false, amt: 0 };
  const inkInit = () => { const a = canvas.width / canvas.height, h = 180, w = Math.round(h * a), s = small ? 1.6 : 3.2; ink.w = w; ink.h = h; ['vel', 'pr'].forEach(k => ink[k] && (G.free(ink[k].a), G.free(ink[k].b))); if (ink.dye) { G.free(ink.dye.a); G.free(ink.dye.b); G.free(ink.div); }
    ink.vel = G.pair(w, h, 'rgba16f'); ink.pr = G.pair(w, h, 'rgba16f'); ink.div = G.target(w, h, 'rgba16f'); ink.dye = G.pair(Math.round(w * s), Math.round(h * s), 'rgba16f'); ink.tx = [1 / w, 1 / h]; ink.asp = [1 / a, 1];
    for (const t of [ink.vel.a, ink.vel.b, ink.pr.a, ink.pr.b, ink.dye.a, ink.dye.b]) { G.bind(t); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } ink.on = true; };
  const inkPass = (t, p, u) => { G.bind(t); G.use(P['i_' + p], u); G.full(); };
  // jets: [{x,y (0..1), vx,vy, r, d}]
  const inkStep = (dt, jets, keep, t) => {
    if (!ink.on) { if (!jets.length) return; inkInit(); }
    const V_ = ink.vel, D = ink.dye;
    for (const j of jets) { inkPass(V_.b, 'splat', { uS: V_.a, uAt: [j.x, j.y], uAsp: ink.asp, uAdd: [j.vx, j.vy, 0, 0], uR: j.r * 1.2 }); V_.swap(); if (j.d) { inkPass(D.b, 'splat', { uS: D.a, uAt: [j.x, j.y], uAsp: ink.asp, uAdd: [j.d, 0, 0, 0], uR: j.r }); D.swap(); } }
    inkPass(V_.b, 'curl', { uVel: V_.a, uTx: ink.tx, uEps: .10, uDt: dt * 60, uT: t }); V_.swap();
    inkPass(ink.div, 'div', { uVel: V_.a, uTx: [ink.tx[0], ink.tx[1]] });
    for (let i = 0; i < 18; i++) { inkPass(ink.pr.b, 'jac', { uP: ink.pr.a, uD: ink.div, uTx: ink.tx }); ink.pr.swap(); }
    inkPass(V_.b, 'grad', { uP: ink.pr.a, uVel: V_.a, uTx: ink.tx }); V_.swap();
    inkPass(V_.b, 'adv', { uVel: V_.a, uS: V_.a, uDt: dt, uAsp: ink.asp, uKeep: Math.exp(-dt * .35) }); V_.swap();
    inkPass(D.b, 'adv', { uVel: V_.a, uS: D.a, uDt: dt, uAsp: ink.asp, uKeep: keep }); D.swap();
  };
  const inkStop = () => { if (ink.on) { ink.on = false; } };

  // Called before the first frame, spread out so the page stays alive while shaders compile.
  const warm = async rest => { for (const k in P) { P[k].ready(); await rest(); } once(); };

  const view = S => { // where we are looking from. Zooming enlarges the picture rather than moving the eye
    const a = canvas.width / canvas.height, land = smooth(.62, 1.35, a);
    const fov = .56, el = mix(1.06, .86, land) + S.swayY * .02, half = Math.tan(fov / 2);
    const wide = mix(14.2, 27.2, land), dist = Math.max(wide / (2 * half * a), 20.5 / (2 * half) * mix(1.2, .82, land)) * S.back, az = S.swayX * .035;
    const tg = [mix(0, -.2, land), .4, mix(1.6, .1, land)];
    cam.eye = [tg[0] + dist * Math.cos(el) * Math.sin(az), tg[1] + dist * Math.sin(el), tg[2] + dist * Math.cos(el) * Math.cos(az)];
    const pv = M.mul(M.persp(fov, a, 4, 120), M.look(cam.eye, tg, [0, 1, 0]));
    cam.vp0 = pv; cam.vp = M.mul(M.loupe(S.zoom, S.zx, S.zy), pv); cam.zoom = S.zoom; cam.cx = S.zx; cam.cy = S.zy; cam.half = half; cam.a = a; cam.wide = wide;
    cam.pix = 2 * half / canvas.height / S.zoom; cam.tg = tg; cam.land = land;
    const z = V.norm(V.sub(cam.eye, tg)), x = V.norm(V.cross([0, 1, 0], z)); cam.bx = x; cam.by = V.cross(z, x); cam.bz = z;
  };
  // pointer in clip space to a ray, undoing the loupe
  const ray = (nx, ny) => { const x = nx / cam.zoom + cam.cx, y = ny / cam.zoom + cam.cy; const d = V.add(V.add(V.mul(cam.bx, x * cam.half * cam.a), V.mul(cam.by, y * cam.half)), V.mul(cam.bz, -1)); return V.norm(d); };
  const project = p => { const c = M.xf(cam.vp, p); return [c[0] / c[3], c[1] / c[3]]; };

  const draw = (S, dt, t) => {
    if (!baked) once();
    const L = V.norm([.42, .80, -.38]), sheets = S.sheets, A = sheetU(sheets[0]), B = sheetU(sheets[1]);
    // the light's own view, for shadows
    const c = [S.pos[0], 0, S.pos[2]], lv = M.look(V.add(c, V.mul(L, 30)), c, [0, 0, 1]), shM = M.mul(M.ortho(13.5, 5, 55), lv);
    const mirrorOn = sheets.some(s => s && s.kind === 4), saverOn = sheets.some(s => s && s.live);
    const U = {
      uT: t, uTime: t, uDt: dt, uCam: cam.eye, uPix: cam.pix, uSandT: T.sand, uCausT: T.caus, uPapT: T.pap, uA: sheets[0] ? sheets[0].ta : T.blank, uAx: sheets[0] ? sheets[0].tb : T.blank, uB: sheets[1] ? sheets[1].ta : T.blank, uBx: sheets[1] ? sheets[1].tb : T.blank,
      uAp: A[0], uAq: A[1], uBp: B[0], uBq: B[1], uMirT: T.mir, uShT: T.shadow, uShM: shM, uVP0: cam.vp0, uCausA: S.caustics, uDark: S.dark, uShR: S.shadowSoft, uShK: S.shadow, uSun: L,
      uPos: S.pos, uRot: [Math.cos(S.yaw), Math.sin(S.yaw)], uFin: S.fin, uFinPh: S.finPh, uBreath: S.breath, uFlat: S.flat, uPapA: S.pap, uRaise: S.raise, uCurl: S.curl, uSpread: S.spread, uBend: S.bend, uPitch: S.pitch,
      uKT: T.k, uMem: T.mem, uMimic: S.mimic, uGuess: S.guess, uBlur: S.blur, uRate: S.rate, uCloud: S.cloud, uCloudPh: S.cloudPh, uPale: S.pale, uFeed: S.feed, uDream: S.dream, uPoke: S.poke,
      uCS: S.hide, uWet: S.wet, uIri: S.iri, uGlow: S.glow, uLid: S.lid, uPupil: S.pupil, uGaze: S.gaze, uUnder: sheets[1] ? sheets[1].kind : 0, uGrain: S.grain * (1 - .45 * S.hide), uTw: S.twitch,
    };
    // caustics
    G.bind(T.caus); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST); G.use(P.caus, { uT: t }); gl.bindVertexArray(grid); gl.drawElements(gl.TRIANGLES, gi.length, gl.UNSIGNED_INT, 0); gl.disable(gl.BLEND); G.mips(T.caus);
    if (saverOn) { G.bind(T.saverA); G.use(P.saver, { uTime: t }); G.full(); G.mips(T.saverA); G.bind(T.saverB); G.use(P.saver, { uTime: t - S.lagT }); G.full(); G.mips(T.saverB); }
    // where every bit of skin is
    G.bind(T.pos); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); G.use(P.pos, U, { uMode: 1 }); gl.disable(gl.DEPTH_TEST); drawBody(false);
    G.bind(T.pos2); G.use(P.dilate, { uS: T.pos }); G.full();
    // what it decides to look like
    gl.bindTexture(gl.TEXTURE_2D, T.k.t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 28, gl.RED, gl.UNSIGNED_BYTE, kGrid);
    owed += dt; if (!Q.half || (odd = !odd)) { G.bind(T.skin.b); G.use(P.sim, U, { uDt: owed, uPrev: T.skin.a, uPosM: T.pos2, uPix: 2 * cam.half / canvas.height }); G.full(); T.skin.swap(); G.mips(T.skin.a); owed = 0; }
    U.uSkin = T.skin.a;
    // shadow
    G.bind(T.shadow); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); G.use(P.shadow, U, { uMode: 2, uVP: shM }); drawBody(false);
    // the mirror
    if (mirrorOn) {
      G.bind(T.mir); gl.clear(gl.DEPTH_BUFFER_BIT); const px = 2 * cam.half / T.mir.h;
      G.use(P.sky, U, { uIVP: invert(cam.vp0) }); G.full(); gl.enable(gl.DEPTH_TEST);
      G.use(P.skin, U, { uMode: 3, uVP: cam.vp0, uMirT: T.blank, uPix: px, uCS: 0 }); drawBody(true); G.mips(T.mir);
    }
    // the picture
    G.bind(sz.ms); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    G.use(P.skin, U, { uMode: 0, uVP: cam.vp }); drawBody(false);
    G.use(P.floor, U, { uVP: cam.vp }); gl.bindVertexArray(grid); gl.drawElements(gl.TRIANGLES, gi.length, gl.UNSIGNED_INT, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); G.use(P.snow, U, { uVP: cam.vp, uPx: canvas.height / (2 * cam.half) * 2, uN: 1 }); gl.bindVertexArray(G.empty); if (S.zoom < 6) gl.drawArrays(gl.POINTS, 0, 380); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sz.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sz.hdr.fb); gl.blitFramebuffer(0, 0, sz.w, sz.h, 0, 0, sz.w, sz.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    // bloom
    let src = sz.hdr; sz.bl.forEach((b, i) => { G.bind(b); G.use(P.down, { uS: src, uTh: i ? 0 : .9 }); G.full(); src = b; });
    for (let i = sz.bl.length - 2; i >= 0; i--) { G.bind(sz.up[i]); G.use(P.up, { uS: src, uAdd: sz.bl[i], uW: .85 }); G.full(); src = sz.up[i]; }
    G.bind(null); G.use(P.final, U, { uS: sz.hdr, uBl: src, uInkT: ink.dye ? ink.dye.a : T.blank, uInk: ink.on ? S.ink : 0, uVis: S.vision, uAspect: cam.a, uExp: S.exposure, uFade: S.fade, uEyeAt: S.eyeAt }); G.full();
  };
  const invert = m => { const o = new Float32Array(16), a = m; const b = []; // plain cofactor inverse
    const s0 = a[0] * a[5] - a[4] * a[1], s1 = a[0] * a[6] - a[4] * a[2], s2 = a[0] * a[7] - a[4] * a[3], s3 = a[1] * a[6] - a[5] * a[2], s4 = a[1] * a[7] - a[5] * a[3], s5 = a[2] * a[7] - a[6] * a[3], c5 = a[10] * a[15] - a[14] * a[11], c4 = a[9] * a[15] - a[13] * a[11], c3 = a[9] * a[14] - a[13] * a[10], c2 = a[8] * a[15] - a[12] * a[11], c1 = a[8] * a[14] - a[12] * a[10], c0 = a[8] * a[13] - a[12] * a[9], d = 1 / (s0 * c5 - s1 * c4 + s2 * c3 + s3 * c2 - s4 * c1 + s5 * c0);
    o[0] = (a[5] * c5 - a[6] * c4 + a[7] * c3) * d; o[1] = (-a[1] * c5 + a[2] * c4 - a[3] * c3) * d; o[2] = (a[13] * s5 - a[14] * s4 + a[15] * s3) * d; o[3] = (-a[9] * s5 + a[10] * s4 - a[11] * s3) * d;
    o[4] = (-a[4] * c5 + a[6] * c2 - a[7] * c1) * d; o[5] = (a[0] * c5 - a[2] * c2 + a[3] * c1) * d; o[6] = (-a[12] * s5 + a[14] * s2 - a[15] * s1) * d; o[7] = (a[8] * s5 - a[10] * s2 + a[11] * s1) * d;
    o[8] = (a[4] * c4 - a[5] * c2 + a[7] * c0) * d; o[9] = (-a[0] * c4 + a[1] * c2 - a[3] * c0) * d; o[10] = (a[12] * s4 - a[13] * s2 + a[15] * s0) * d; o[11] = (-a[8] * s4 + a[9] * s2 - a[11] * s0) * d;
    o[12] = (-a[4] * c3 + a[5] * c1 - a[6] * c0) * d; o[13] = (a[0] * c3 - a[1] * c1 + a[2] * c0) * d; o[14] = (-a[12] * s3 + a[13] * s1 - a[14] * s0) * d; o[15] = (a[8] * s3 - a[9] * s1 + a[10] * s0) * d; return o; };
  return { gl, G, P, T, Q, cam, view, ray, project, draw, resize, warm, load, unload, remember, kGrid, ink, inkStep, inkStop };
}
