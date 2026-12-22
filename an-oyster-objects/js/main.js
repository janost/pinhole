// The oyster: phases, input, camera, choreography of the letters, and the frame.
'use strict';

const $ = id => document.getElementById(id);
const canvas = $('sea');
const R3 = createGL(canvas);

if (!R3) $('fail').style.display = 'grid';
else document.fonts.load(`160px ${FACE}`).then(() => document.fonts.load(`italic 30px ${FACE}`)).then(run).catch(e => { console.error(e); $('fail').style.display = 'grid'; });

function run() {
  const { gl } = R3, type = createType(), spiral = createSpiral(type), ringData = createRings(type), rings = ringData.rings, sound = createSound();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------- programs, textures, meshes
  const P = {};
  const prog = (n, v, f) => { P[n] = R3.program(n, v, f); };
  prog('noise', GLSL.FULL, GLSL.NOISE); prog('caustic', GLSL.FULL, GLSL.CAUSTIC);
  prog('fleshPos', GLSL.FULL, GLSL.FLESH_POS); prog('shellPos', GLSL.FULL, GLSL.SHELL_POS); prog('normals', GLSL.FULL, GLSL.NORMALS); prog('soft', GLSL.FULL, GLSL.SOFT);
  prog('meshDepth', GLSL.MESH_VS, GLSL.DEPTH_FS); prog('pearlDepth', GLSL.PEARL_VS, GLSL.DEPTH_FS);
  prog('flesh', GLSL.MESH_VS, GLSL.FLESH_FS(false)); prog('fleshLo', GLSL.MESH_VS, GLSL.FLESH_FS(true));
  prog('shell', GLSL.MESH_VS, GLSL.SHELL_FS(false)); prog('pearl', GLSL.PEARL_VS, GLSL.PEARL_FS);
  prog('tablet', GLSL.TABLET_VS, GLSL.TABLET_FS); prog('mote', GLSL.MOTE_VS, GLSL.MOTE_FS);
  prog('cap', GLSL.CAP_VS, GLSL.CAP_FS); prog('type', GLSL.TYPE_VS, GLSL.TYPE_FS); prog('water', GLSL.FULL, GLSL.WATER_FS); prog('cubeBg', GLSL.FULL, GLSL.CUBE_FS);
  prog('dof', GLSL.FULL, GLSL.DOF_FS); prog('down', GLSL.FULL, GLSL.DOWN_FS); prog('up', GLSL.FULL, GLSL.UP_FS); prog('final', GLSL.FULL, GLSL.FINAL_FS);

  const noise = R3.texture(512, 512, 'rgba16f', { wrap: 'repeat', mips: true, anisotropy: 4 }), noise2 = R3.texture(512, 512, 'rgba16f', { wrap: 'repeat', mips: true, anisotropy: 4 });
  const film = R3.texture(256, 64, 'rgba8', { data: filmTable(), wrap: 'repeat' });
  const caus = R3.target(384, 384, [R3.texture(384, 384, 'rgba8', { wrap: 'repeat', mips: true, anisotropy: 4 })]);
  const atlas = R3.texture(type.aw, type.ah, 'r8', { data: type.atlas, mips: true, anisotropy: 4 });
  const strips = R3.texture(ringData.w, ringData.h, 'r8', { data: ringData.data, mips: true });
  [noise, noise2].forEach((t, i) => { R3.bind(R3.target(512, 512, [t])); R3.use(P.noise, { uSeed: 3.7 + i * 11.3 }); R3.fullscreen(); R3.mipmap(t); });

  const geo = g => { const h = g.v * g.k, t = f => R3.target(g.u, h, [R3.texture(g.u, h, f, { filter: 'nearest' })]); return { ...g, h, pos: t('rgba32f'), nrm: t('rgba16f'), index: gridIndex(g.u, g.v) }; };
  function gridIndex(u, v) {
    const a = new Uint32Array(u * (v - 1) * 6); let n = 0;
    for (let j = 0; j < v - 1; j++) for (let i = 0; i < u; i++) { const p = j * (u + 1) + i, q = p + u + 1; a.set([p, p + 1, q, q, p + 1, q + 1], n); n += 6; }
    const buf = gl.createBuffer(), vao = gl.createVertexArray();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.bindVertexArray(null);
    return { vao, n };
  }
  const fleshGeo = geo(GRID.flesh), shellGeo = geo(GRID.shell), ball = gridIndex(128, 81);
  R3.bind(shellGeo.pos); R3.use(P.shellPos, { uNoise: noise, uNoise2: noise2 }); R3.fullscreen();
  R3.bind(shellGeo.nrm); R3.use(P.normals, { uPos: shellGeo.pos.tex }); gl.uniform2i(P.normals.u.uGrid.loc, shellGeo.u, shellGeo.v); R3.fullscreen();

  const softH = GRID.soft.v * GRID.flesh.k;
  const softT = () => R3.target(GRID.soft.u, softH, [0, 1].map(() => { const t = R3.texture(GRID.soft.u, softH, 'rgba16f'); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); return t; }));
  let soft = [softT(), softT()];

  const SH = 2048, shadowTex = R3.texture(SH, SH, 'depth', { filter: 'nearest' }), shadow = R3.target(SH, SH, [], shadowTex);
  const CUBE = 128, cube = (() => {
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 8, gl.RGBA16F, CUBE, CUBE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, CUBE, CUBE);
    const faces = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]].map(([dir, up], i) => {
      const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, tex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      return { fbo, w: CUBE, h: CUBE, dir, up };
    });
    return { tex, target: gl.TEXTURE_CUBE_MAP, faces, next: 0 };
  })();

  const FLOATS = 17, glyphData = new Float32Array(FLOATS * 1400), glyphBuf = gl.createBuffer(), glyphVao = gl.createVertexArray();
  gl.bindVertexArray(glyphVao); gl.bindBuffer(gl.ARRAY_BUFFER, glyphBuf); gl.bufferData(gl.ARRAY_BUFFER, glyphData.byteLength, gl.DYNAMIC_DRAW);
  [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 4, 9], [4, 4, 13]].forEach(([loc, n, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, FLOATS * 4, off * 4); gl.vertexAttribDivisor(loc, 1); });
  gl.bindVertexArray(null);
  let glyphN = 0;
  // o: glyph origin, X and Y: one em along and above the baseline
  function pushGlyph(c, o, X, Y, col) {
    const uv = type.slot[c]; if (!uv || glyphN >= 1400) return; const d = glyphData, k = glyphN++ * FLOATS, l = -PAD / EM, b = (BASE - CELL_H) / EM, w = CELL_W / EM, h = CELL_H / EM;
    for (let i = 0; i < 3; i++) { d[k + i] = o[i] + X[i] * l + Y[i] * b; d[k + 3 + i] = X[i] * w; d[k + 6 + i] = Y[i] * h; }
    for (let i = 0; i < 4; i++) { d[k + 9 + i] = uv[i]; d[k + 13 + i] = col[i]; }
  }
  function drawGlyphs(sets) {
    if (!glyphN) return;
    gl.bindVertexArray(glyphVao); gl.bindBuffer(gl.ARRAY_BUFFER, glyphBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, glyphData, 0, glyphN * FLOATS);
    R3.use(P.type, ...sets, { uAtlas: atlas }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, glyphN); glyphN = 0;
  }

  // ---------------------------------------------------------------- view size and render targets
  // two resolutions, one for the oyster and a finer one for when she is out of frame
  let W = 1, H = 1, dpr = 1, scales = null, light = 0, ms = null, resolved = null, dofT = null, blooms = [];
  function resize() {
    W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const fit = px => Math.sqrt(px / (canvas.width * canvas.height)); scales ??= [clamp(fit(1.1e6), .4, 1), clamp(fit(2.4e6), .6, 1.4)]; retarget(); layoutFlanks(); if (page) pageLayout();
  }
  function retarget() {
    const k = scales[light], w = Math.max(2, Math.round(canvas.width * k)), h = Math.max(2, Math.round(canvas.height * k));
    if (ms) { ms.dispose(); R3.dispose(resolved); R3.dispose(dofT); blooms.forEach(R3.dispose); }
    ms = R3.multisampled(w, h, 4); const t = (w, h, f) => R3.target(w, h, [R3.texture(w, h, f)]);
    resolved = R3.target(w, h, [R3.texture(w, h, 'rgba16f', { mips: true })]); dofT = t(w >> 1, h >> 1, 'rgba16f'); blooms = [];
    for (let i = 0, a = w >> 2, b = h >> 2; i < 5 && a > 4 && b > 4; i++, a >>= 1, b >>= 1) blooms.push(t(a, b, 'rgba16f'));
  }

  // ---------------------------------------------------------------- state
  // shut > opening > open > falling > (coat > set) x 12 > lift > cut > ride > wide > unspool > page > dive > shut
  const S = {
    phase: 'shut', t: 0, time: 0, hinge: 0, leak: .5, coat: 0, p: 0, dim: .62, spot: [0, 0, .5, 7.5], clench: 0, flash: 0, flush: 0, glow: 0, void: 0, fade: 1, slash: 0, exposure: 1,
    hue: Math.random(), hurry: 0, hurries: 0, stun: 0, idle: 0, jolt: 0, rideS: 0, rideV: 0,
  };
  const ptr = { x: 0, y: 0, seen: false, down: false, ang: null, rate: 0, sweep: 0, world: [0, .2, 0], drag: [0, 0, 0], press: 0, path: [], key: 0 };
  const strip = new Float32Array(13 * 4), band = new Float32Array(13 * 4), rad = new Float32Array(spiral.rad);
  rings.forEach((r, n) => { if (r) { strip.set([0, 1, r.turns, 0], n * 4); band.set([r.g0, r.drop, r.half, 0], n * 4); } }); strip.set([0, 1, 1, 0], 0);
  const cam = { eye: [-2, 3, 17], at: [0, 0, 0], up: [0, 1, 0], fov: 30 * Math.PI / 180 };
  const pearl = { pos: [0, 0, 0], rot: null, r: rad[0], uCoat: 0 };
  let cut = null, page = null, flanks = null, drop = null, silt = null;
  const L = V.norm([-.55, .80, .14]);
  const VIEW = V.norm([0, .80, .60]);          // from the pearl towards us while she works
  const TAN = Math.tan(cam.fov / 2);

  const radiusNow = () => { if (!S.coat) return rad[0]; const a = rad[S.coat - 1], b = rad[S.coat]; return mix(a, b, S.p); };
  const restHeight = r => -.40 + r * .97;
  const aspect = () => W / H;

  const CURSOR = { shut: 'pointer', open: 'none', lift: 'crosshair', ride: 'ew-resize' };
  function go(phase) { S.phase = phase; S.t = 0; canvas.style.cursor = CURSOR[phase] || ''; document.body.classList.toggle('page', phase === 'page'); enter[phase]?.(); }
  let asideTimer = 0;
  const aside = (text, hold = 0) => { const el = $('aside'); clearTimeout(asideTimer); if (!text) { el.classList.remove('on'); return; } el.textContent = text; el.classList.add('on'); if (hold) asideTimer = setTimeout(() => el.classList.remove('on'), hold * 1000); };
  const said = n => { $('said').textContent = COATS.slice(0, n).reduce((s, [l, r]) => l + s + r, CORE); };

  const HURRY = ['(slower)', '(slower than that)', '(I have seen a limpet overtake a limpet. that speed)', '(there is no hurry in me anywhere)'];
  const PRAISE = { 2: '(there)', 5: '(yes. like that)', 8: "(don't stop)", 10: '(nearly)' };

  const enter = {
    shut() { $('title').classList.add('on'); aside('(knock)'); },
    opening() { $('title').classList.remove('on'); aside(''); sound.knock(); setTimeout(() => sound.open(), 380); silt = { at: [0, .3, 1.5], age: 0, kind: 2 }; },
    open() { aside('(drop a little mud in)'); },
    falling() { aside(''); },
    coat() { if (S.coat === 1) aside('(now round and round, gently)'); else if (PRAISE[S.coat]) aside(PRAISE[S.coat], 3); },
    set() { S.flash = 1; sound.coat(S.coat); said(S.coat); },
    lift() { aside('(cut it open, if you don\u2019t believe her)'); sound.bed(.25); ptr.path = []; ptr.down = false; S.slashAt = 0; S.blade = null; },
    cut() { aside(''); sound.cut(); S.slash = 1; },
    ride() { aside('(scroll to hurry, press to linger)', 5); S.rideS = spiral.s0 - 5; S.rideV = 0; sound.bed(.12); },
    wide() { sound.popAll(); sound.bed(.05); },
    page() { aside('(again)'); $('aside').tabIndex = 0; },
    dive() { aside(''); $('aside').tabIndex = -1; document.body.classList.remove('page'); },
  };

  function reset() {
    Object.assign(S, { coat: 0, p: 0, hinge: 0, dim: .62, spot: [0, 0, .5, 7.5], clench: 0, flash: 0, flush: 0, void: 0, fade: 1, slash: 0, hue: Math.random(), hurries: 0, idle: 0 });
    cut = null; drop = null; silt = null; cam.eye = [-2, 3, 17]; cam.at = [0, 0, 0]; cam.up = [0, 1, 0]; soft.forEach(t => { R3.bind(t); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }); go('shut');
  }

  // ---------------------------------------------------------------- input
  function act() {
    sound.start(); S.idle = 0;
    if (S.phase === 'shut' && S.t > .6) go('opening');
    else if (S.phase === 'open') dropMud();
    else if (S.phase === 'lift' && S.t > 1.2) slice([.94, .34]);
    else if (S.phase === 'page' && S.t > 1) go('dive');
  }
  function dropMud() { drop = { from: [...pearl.pos] }; go('falling'); }
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') ptr.ang = null; // a lifted finger can land anywhere
    move(e); ptr.down = true; ptr.path = [[ptr.x, ptr.y]]; canvas.focus({ preventScroll: true }); try { canvas.setPointerCapture(e.pointerId); } catch { }
    if (S.phase !== 'lift' && S.phase !== 'page') act(); else sound.start();
    if (S.phase === 'page' && nearStop()) act();
  });
  canvas.addEventListener('pointermove', move);
  const release = e => { if (!ptr.down) return; ptr.down = false; if (S.phase === 'lift' && S.t > .8 && ptr.path.length) { const a = ptr.path[0], d = [ptr.x - a[0], ptr.y - a[1]], l = Math.hypot(...d); slice(l > 24 ? [d[0] / l, d[1] / l] : [.94, .34]); } };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', () => { ptr.down = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (S.phase === 'ride') S.rideV += clamp(e.deltaY, -160, 160) * .05; }, { passive: false });
  addEventListener('keydown', e => {
    if (e.target !== canvas && e.target !== document.body) return;
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); act(); }
    if (e.key === 'ArrowRight') ptr.key = 1; if (e.key === 'ArrowLeft') ptr.key = -1; if (e.key === 'm') hush();
  });
  addEventListener('keyup', e => { if (e.key.startsWith('Arrow')) ptr.key = 0; });
  $('aside').addEventListener('click', () => S.phase === 'page' && act());
  const hush = () => { sound.mute(!sound.muted); $('mute').textContent = sound.muted ? '(speak)' : '(hush)'; $('mute').setAttribute('aria-pressed', sound.muted); };
  $('mute').addEventListener('click', hush);
  document.addEventListener('visibilitychange', () => { sound.sleep(document.hidden); last = 0; });
  addEventListener('resize', resize);

  function move(e) {
    const x = e.clientX, y = e.clientY, moved = ptr.seen ? x - ptr.x : 0; ptr.x = x; ptr.y = y; ptr.seen = true;
    if (ptr.down && S.phase === 'lift' && ptr.path.length) { // show the blade while it is being drawn
      const a = ptr.path[0], d = [x - a[0], y - a[1]], l = Math.hypot(...d);
      if (l > 24) { S.blade = [d[1] / l, d[0] / l]; S.slashAt = ((a[0] / W - .5) * aspect() * d[1] + (.5 - a[1] / H) * d[0]) / l; S.slash = .32; }
    }
    if (S.phase === 'coat') stroke(x, y);
    if (S.phase === 'ride' && ptr.down) S.rideV -= clamp(moved, -40, 40) * .08;
  }
  // Angle swept round the pearl since the last event; tiny circles on top of it count for less.
  function stroke(x, y) {
    const c = project(pearl.pos), dx = x - c[0], dy = y - c[1], r = Math.hypot(dx, dy), a = Math.atan2(-dy, dx);
    if (ptr.ang != null) { let d = a - ptr.ang; d -= TAU * Math.round(d / TAU); ptr.sweep += d * clamp(r / Math.max(30, pearlPx() * .6)); }
    ptr.ang = a; S.idle = 0;
  }

  // ---------------------------------------------------------------- projection
  let VP = null, invFrame = null;
  function viewMatrix() { const v = M.look(cam.eye, cam.at, cam.up); invFrame = { r: [v[0], v[4], v[8]], u: [v[1], v[5], v[9]], f: [-v[2], -v[6], -v[10]] }; VP = M.mul(M.perspective(cam.fov, aspect(), .06, 90), v); }
  function project(p) { const m = VP, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5) * W, (.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5) * H, w]; }
  function ray(x, y) { const nx = (x / W * 2 - 1) * TAN * aspect(), ny = (1 - y / H * 2) * TAN, { r, u, f } = invFrame; return V.norm([f[0] + r[0] * nx + u[0] * ny, f[1] + r[1] * nx + u[1] * ny, f[2] + r[2] * nx + u[2] * ny]); }
  const pearlPx = () => { const c = project(pearl.pos); return pearl.r / (c[2] * TAN) * H / 2; };

  // ---------------------------------------------------------------- the words either side
  // The pearl sits in the line of type where the rest of the sentence would go.
  function layoutFlanks() {
    if (!S.coat || S.coat > LAST) { flanks = null; return; }
    const ring = rings[S.coat], tall = aspect() < .95, fs = tall ? clamp(W * .062, 20, 44) : clamp(W * .0275, 19, 56), lead = 1.22;
    const block = (str, xs, maxW, align) => {
      const words = str.split(' '), lines = breakLines(type, words, maxW / fs, true), out = []; let idx = 0;
      lines.forEach((ln, k) => {
        const text = ln.words.join(' '), m = type.measure(text), w = m[text.length], x0 = align === 1 ? -w : align === 0 ? -w / 2 : 0;
        for (let i = 0; i < text.length; i++) out[idx + i] = [(x0 + m[i]) * fs, k * lead * fs]; idx += text.length + 1;
      });
      const h = (lines.length - 1) * lead * fs; return { at: out, h };
    };
    const maxW = tall ? W * .86 : W * .255;
    flanks = { n: S.coat, fs, tall, L: block(ring.L, ring.lx, maxW, tall ? 0 : 1), R: block(ring.R, ring.rx, maxW, tall ? 0 : -1) };
  }

  function overlayGlyphs() {
    if (!flanks || !(S.phase === 'coat' || S.phase === 'set' || S.phase === 'lift' && S.t < .5)) return;
    const ring = rings[flanks.n], appear = S.phase === 'coat' ? S.t : 9, c = project(pearl.pos), px = pearlPx(), fs = flanks.fs, dir = strip[S.coat * 4 + 1], st = strip[S.coat * 4], T = ring.turns, lead = .13 / T + .03;
    const gap = Math.max(px * 1.32, fs * .8) + fs * .55;
    const org = flanks.tall ? { L: [c[0], c[1] - px * 1.3 - fs * 1.1 - flanks.L.h], R: [c[0], c[1] + px * 1.3 + fs * 1.5] } : { L: [c[0] - gap, c[1] - flanks.L.h / 2 + fs * .28], R: [c[0] + gap, c[1] - flanks.R.h / 2 + fs * .28] };
    ring.letters.forEach((g, i) => {
      const s = dir < 0 ? 1 - g.t : g.t, f = clamp((S.p - (s - lead)) / lead); if (f >= 1) return;
      const home = g.left ? flanks.L.at[g.idx] : flanks.R.at[g.idx]; if (!home) return; const o = g.left ? org.L : org.R;
      const inn = smooth(0, 1, (appear - .10 - (g.left ? g.idx : g.idx + 12) * .012) / .5), al = inn * (1 - smooth(.86, 1, f));
      const hx = o[0] + home[0] + g.w * fs / 2, hy = o[1] + home[1];
      // where it lands: a point on the ring, seen from here
      const phi = st - g.t * T * TAU, col = ring.g0 - ring.drop * g.t * T, d = [Math.sin(col) * Math.cos(phi), Math.sin(col) * Math.sin(phi), Math.cos(col)], m = pearl.rot, w = v => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
      const e = f * f * (3 - 2 * f); let X = [fs, 0], Y = [0, -fs], x = hx, y = hy;
      if (f > 0) {
        const n = w(d), base = V.mad(pearl.pos, n, pearl.r * 1.01), rt = w([Math.sin(phi), -Math.cos(phi), 0]), up = w([Math.cos(col) * Math.cos(phi), Math.cos(col) * Math.sin(phi), -Math.sin(col)]), k = .05, em = ring.em * pearl.r;
        const p0 = project(V.mad(base, up, -em * .28)), px1 = project(V.mad(base, rt, k)), pc = project(base), py1 = project(V.mad(base, up, k));
        const lx = [(px1[0] - pc[0]) / k * em * COND, (px1[1] - pc[1]) / k * em * COND], ly = [(py1[0] - pc[0]) / k * em, (py1[1] - pc[1]) / k * em];
        const bow = Math.sin(e * Math.PI) * (g.left ? -1 : 1) * fs * (1.2 + (i * 7 % 5) * .35);
        x = mix(hx, p0[0], e) + bow * .4; y = mix(hy, p0[1], e) - Math.abs(bow);
        const a1 = Math.atan2(-lx[1], lx[0]), a = a1 * e + Math.sin(e * Math.PI) * .5 * (i & 1 ? 1 : -1), s1 = Math.hypot(...lx), s2 = Math.hypot(...ly), sx = mix(fs, s1, e), sy = mix(fs, s2, e);
        X = [Math.cos(a) * sx, -Math.sin(a) * sx]; Y = [-Math.sin(a) * sy, -Math.cos(a) * sy];
      }
      const warm = 1 + .25 * f; pushGlyph(g.c, [x - X[0] * g.w / 2, y - X[1] * g.w / 2, 0], [X[0], X[1], 0], [Y[0], Y[1], 0], [.955 * Math.min(1, warm), .925, .85, al]);
    });
    const ortho = new Float32Array([2 / W, 0, 0, 0, 0, -2 / H, 0, 0, 0, 0, 1, 0, -1, 1, 0, 1]);
    drawGlyphs([{ uVP: ortho, uMode: 0 }]);
  }

  // ---------------------------------------------------------------- letters inside the pearl, then on the page
  function pageLayout() {
    const vh = 2.5, vw = vh * aspect(), lead = 1.36; let em = .13, lay;
    for (; em > .02; em *= .97) { const m = Math.min(vw * (aspect() < .95 ? .86 : .70) / em, 31); lay = setPage(type, m, lead); if (lay.height * em < vh * (aspect() < .95 ? .80 : .66)) break; }
    const stop = lay.seats[SENTENCE.length - 1], r = em * .33, shift = .05;
    page = { em, seats: lay.seats, lines: lay.lines, shift, r, stop: [stop.x * em + em * .24, stop.y * em + shift + r * .78] };
  }
  const INK = [.040, .024, .015], SHINE = [.95, .93, .88];
  function insideGlyphs() {
    const C = cut.pos, X = cut.X, Y = cut.Y, Z = cut.Z, em0 = spiral.em * cut.r, un = S.phase === 'unspool' ? S.t : S.phase === 'page' || S.phase === 'dive' ? 99 : -1, N = SENTENCE.length;
    if (un > 0 && !page) pageLayout();
    for (const g of spiral.glyphs) {
      if (g.c === ' ') continue; const q = spiral.at(g.s); let x = q.x * em0, y = q.y * em0, a = q.a, em = em0, z = .0025, al = 1; let col = g.core ? SHINE : INK;
      if (un > 0) {
        const t = clamp((un - 1 - g.i / N * 3.1) / 1.9), e = ease(t), seat = page.seats[g.i], tx = seat.x * page.em, ty = seat.y * page.em + page.shift;
        const ta = a - TAU * Math.round(a / TAU), lift = Math.sin(e * Math.PI), nx = -(ty - y), ny = tx - x;
        x = mix(x, tx, e) + nx * lift * .22; y = mix(y, ty, e) + ny * lift * .22; a = ta * (1 - e); em = mix(em, page.em, e); z += lift * .16;
        if (g.core) col = V.mix(SHINE, INK, smooth(.2, .8, e)); if (g.last && stopBall && stopBall.landed) al = 0;
      }
      const c = Math.cos(a), s = Math.sin(a), ex = [X[0] * c + Y[0] * s, X[1] * c + Y[1] * s, X[2] * c + Y[2] * s], ey = [Y[0] * c - X[0] * s, Y[1] * c - X[1] * s, Y[2] * c - X[2] * s];
      let o = V.mad(V.mad(V.mad(C, X, x), Y, y), Z, z); o = V.mad(V.mad(o, ex, -g.w / 2 * em), ey, -.24 * em);
      if (un > 0) o = V.mad(o, ey, .24 * em * smooth(.5, 2.4, un - 1 - g.i / N * 3.1));
      pushGlyph(g.c, o, V.mul(ex, em), V.mul(ey, em), [...col, al]);
    }
  }
  let stopBall = null;

  // ---------------------------------------------------------------- the cut
  function slice(d) {
    if (S.phase !== 'lift') return; const { r, u, f } = invFrame, dir = V.norm(V.add(V.mul(r, d[0]), V.mul(u, -d[1]))), toCam = V.mul(f, -1);
    let n = V.cross(dir, toCam); // points to one side of the blade
    cut = { dir, n, toCam, r: pearl.r, pos: [...pearl.pos], home: [...pearl.pos], right: r, up: u, rot0: pearl.rot }; if (!S.blade) S.blade = [d[1], d[0]];
    const m = pearl.rot; cut.local = [V.dot([m[0], m[1], m[2]], n), V.dot([m[3], m[4], m[5]], n), V.dot([m[6], m[7], m[8]], n)];
    turnCut(0); go('cut');
  }
  // Turn the kept half from edge-on to face-on about the line of the cut.
  function turnCut(e) {
    const back = (1 - e) * Math.PI / 2, k = cut.dir, sgn = V.dot(V.rot(cut.toCam, k, Math.PI / 2), cut.n) > 0 ? 1 : -1, r = v => V.rot(v, k, sgn * back);
    cut.X = r(cut.right); cut.Y = r(cut.up); cut.Z = r(cut.toCam); cut.sgn = sgn; cut.e = e;
    const turn = (m, a) => { const o = new Float32Array(9); for (let c = 0; c < 3; c++) o.set(V.rot([m[c * 3], m[c * 3 + 1], m[c * 3 + 2]], k, a), c * 3); return o; };
    cut.rotB = turn(cut.rot0, -sgn * e * Math.PI / 2); cut.rotA = turn(cut.rot0, sgn * e * 1.9);
  }

  // ---------------------------------------------------------------- one step of time
  const near = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  function camTo(eye, at, up, k, dt) { const f = 1 - Math.exp(-k * dt); cam.eye = V.mix(cam.eye, eye, f); cam.at = V.mix(cam.at, at, f); cam.up = V.norm(V.mix(cam.up, up, f)); }
  const nearStop = () => { if (!stopBall) return false; const c = project(stopBall.pos); return Math.hypot(ptr.x - c[0], ptr.y - c[1]) < Math.max(26, H * .04); };

  function update(dt) {
    S.t += dt; S.time += dt; S.idle += dt; const T = S.time, r = radiusNow();
    S.flash *= Math.exp(-dt * 2.6); S.slash *= Math.exp(-dt * 3.2); S.clench = near(S.clench, 0, 2.2, dt); S.flush = near(S.flush, 0, .8, dt);
    if (silt) { silt.age += dt; if (silt.age > 7) silt = null; }

    // pointer in the world, for the flesh
    viewMatrix();
    const hoverable = ['open', 'falling', 'coat', 'set'].includes(S.phase); let press = 0;
    if (ptr.seen && hoverable) {
      const d = ray(ptr.x, ptr.y), h = .25 + .4 * r, k = (h - cam.eye[1]) / d[1], w = V.mad(cam.eye, d, k), v = V.mul(V.sub(w, ptr.world), 1 / Math.max(dt, .004)), sp = V.len(v);
      ptr.drag = V.mul(v, Math.min(1, 9 / (sp + 1e-3)) / 9 * Math.min(1, sp / 3)); ptr.world = w; press = clamp(sp / 5) * .9 + .06;
    }
    ptr.press = near(ptr.press, press, 14, dt);

    const wide = aspect(), narrow = wide < .95;
    const homeDist = vh => vh / (2 * TAN);
    const wob = calm ? 0 : 1, sx = Math.sin(T * .23) * .05 * wob, sy = Math.sin(T * .31 + 1) * .03 * wob;

    switch (S.phase) {
      case 'shut': {
        S.fade = Math.max(0, 1 - S.t / 1.8); const dist = (narrow ? 17 / Math.max(wide * 1.25, .5) : 17.5);
        const e = V.norm([-.14 + Math.sin(T * .1) * .05, .40, 1]); camTo(V.add([0, .35, 0], V.mul(e, dist)), [0, narrow ? .6 : 1.05, 0], [0, 1, 0], S.t < .1 ? 60 : 1.2, dt);
        S.hinge = -.030 - .014 * Math.sin(T * .9); S.leak = .55 + .25 * Math.sin(T * .9); S.dim = near(S.dim, .62, 2, dt); S.glow = .4; S.spot = [0, 0, .5, 7.5]; break;
      }
      case 'opening': {
        const k = ease(clamp((S.t - .5) / 4)), h = ease(clamp((S.t - .35) / 3.4)); S.hinge = -mix(.035, 1.93, h); S.dim = mix(.62, 1, h);
        S.leak = mix(.6, 1.7, smooth(.3, 2, S.t)) * mix(1, .45, k); S.glow = mix(.4, 3.2, smooth(.3, 1.8, S.t)) * mix(1, .12, k);
        S.spot[3] = mix(7.5, 2.6, k); const v = viewHeight(rad[0]) * 1.22, at = [0, restHeight(rad[0]) + .1, .1]; const d0 = V.norm([-.14, .40, 1]), dir = V.norm(V.mix(d0, VIEW, k)), dist = mix(17.5, homeDist(v), k);
        cam.at = V.mix([0, narrow ? .6 : 1.05, 0], at, k); cam.eye = V.add(cam.at, V.mul(dir, narrow ? mix(17 / Math.max(wide * 1.25, .5), homeDist(v), k) : dist)); cam.up = [0, 1, 0];
        if (S.t > 4.6) go('open'); break;
      }
      case 'open': {
        coatCamera(dt, 1.18, sx, sy); hangMud(dt); S.glow = near(S.glow, .12, 2, dt); if (S.idle > 14 && S.t > 10) dropMud(); break;
      }
      case 'falling': {
        coatCamera(dt, 1.05, sx, sy); const t = clamp(S.t / .95), a = drop.from, b = [0, restHeight(rad[0]), 0];
        pearl.pos = [mix(a[0], b[0], smooth(0, 1, t * 1.1)), mix(a[1], b[1], t * t * (1.9 - .9 * t)), mix(a[2], b[2], smooth(0, 1, t * 1.1))];
        if (t >= 1 && !drop.hit) { drop.hit = true; sound.plop(); S.jolt = 1; S.clench = .75; silt = { at: [0, 0, 0], age: 0, kind: 1 }; }
        if (S.t > 1.9) { S.coat = 1; S.p = 0; ptr.ang = null; ptr.sweep = 0; layoutFlanks(); said(0); go('coat'); } break;
      }
      case 'coat': stepCoat(dt); coatCamera(dt, 1, sx, sy); break;
      case 'set': {
        coatCamera(dt, 1, sx, sy); sound.stroke(0, S.coat, 1);
        if (S.t > (S.coat === LAST ? 1.3 : .75)) { if (S.coat === LAST) { S.liftFrom = { pos: [...pearl.pos], eye: [...cam.eye], at: [...cam.at] }; go('lift'); } else { S.coat++; S.p = 0; ptr.sweep = 0; layoutFlanks(); go('coat'); } } break;
      }
      case 'lift': {
        const k = ease(clamp(S.t / 3)), at = [0, 3.3, 1.2], toCam = V.norm([0, .30, 1]), dist = homeDist(narrow ? 2.5 / wide * 1.05 : 3.1);
        pearl.pos = V.mix(S.liftFrom.pos, V.add(at, [0, .05 * Math.sin(T) * wob, 0]), k); cam.at = V.mix(S.liftFrom.at, at, k); cam.eye = V.mix(S.liftFrom.eye, V.add(at, V.mul(toCam, dist)), k); cam.up = [0, 1, 0];
        S.dim = mix(1, .34, k); S.void = k * .75; if (S.idle > 13 && S.t > 12) slice([.94, .34]); break;
      }
      case 'cut': {
        const e = ease(clamp((S.t - .55) / 2.5)), open = smooth(.12, .9, S.t); turnCut(e); S.void = mix(.75, 1, e); S.dim = mix(.34, 0, smooth(.1, 1.15, S.t));
        cut.pos = V.mad(cut.home, cut.n, -.10 * open * (1 - e)); const away = Math.pow(clamp(S.t / 2.6), 1.7);
        cut.posA = V.add(V.mad(cut.home, cut.n, .10 * open + away * 5.2), [0, -away * away * 2.4, away * 1.6]);
        if (S.t > 3.7) { S.from = { eye: [...cam.eye], at: [...cam.at], up: [...cam.up] }; go(calm ? 'wide' : 'ride'); } break;
      }
      case 'ride': ride(dt); break;
      case 'wide': {
        const k = ease(clamp(S.t / 2.8)), w = wideView(0); cam.eye = V.mix(S.from.eye, w.eye, k); cam.at = V.mix(S.from.at, w.at, k); cam.up = V.norm(rollUp(S.from.up, cut.Y, cut.Z, k));
        if (S.t > 4.6) go('unspool'); break;
      }
      case 'unspool': {
        const w = wideView(ease(clamp(S.t / 2.2))); cam.eye = w.eye; cam.at = w.at; cam.up = cut.Y; const k = Math.floor((S.t - 1) / 3.1 * 90); if (S.t < 5.7 && k > (S.tick || 0) && k < 92) { S.tick = k; if (k % 3 === 0) sound.letters(k); }
        if (S.t > 2.1) document.body.classList.add('page');
        if (S.t > 5.5 && !stopBall) stopBall = { z: 2.6, v: 0, landed: false };
        if (stopBall) dropStop(dt); if (S.t > 7.9) go('page'); break;
      }
      case 'page': dropStop(dt); canvas.style.cursor = nearStop() ? 'pointer' : ''; break;
      case 'dive': {
        // a steady zoom: height falls geometrically, and the sideways offset with it
        const w = wideView(), h0 = V.len(V.sub(w.eye, w.at)), h1 = page.r * 2.4, h = h0 * Math.pow(h1 / h0, ease(clamp(S.t / 2.3))), p = stopBall.pos;
        cam.at = V.mix(p, w.at, (h - h1) / (h0 - h1)); cam.eye = V.mad(cam.at, cut.Z, h); cam.up = cut.Y; S.fade = smooth(2.3, 3.0, S.t);
        if (S.t > 3.1) { stopBall = null; S.tick = 0; page = null; canvas.style.cursor = ''; reset(); } break;
      }
    }

    if (['shut', 'opening'].includes(S.phase)) pearl.pos = [0, restHeight(rad[0]), 0];
    if (['coat', 'set'].includes(S.phase)) pearl.pos = [0, restHeight(radiusNow()) + .012 * Math.sin(T * 1.1), 0];
    pearl.r = radiusNow();
    if (!cut) { // the pearl keeps its face to us, rolling a little
      const z = V.norm(V.sub(cam.eye, pearl.pos)), x = V.norm(V.cross([0, 1, 0], z)), y = V.cross(z, x), a = Math.sin(T * .37) * .10 * wob, b = Math.sin(T * .29 + 2) * .08 * wob;
      const t = v => V.rot(V.rot(v, y, a), x, b), X = t(x), Y = t(y), Z = t(z); pearl.rot = new Float32Array([...X, ...Y, ...Z]);
    }
    if (['open', 'falling', 'coat', 'set', 'lift'].includes(S.phase)) S.leak = near(S.leak, .30 + .35 * r * r + S.flash * .5, 1.2, dt);
    if (['coat', 'set', 'lift'].includes(S.phase)) S.glow = near(S.glow, .06 + .55 * r * r + S.flash * 1.1, 5, dt);
    viewMatrix();
  }

  function rollUp(a, b, z, k) { const x = V.cross(z, a), ang = Math.atan2(V.dot(b, x), V.dot(b, a)); return V.rot(a, z, ang * k); }
  function viewHeight(r) { const v = 2.9 + 3.0 * Math.pow(r, .8); return aspect() < .95 ? Math.max(v * 1.15, (2.7 * r + 1.6) / aspect()) : v; }
  function coatCamera(dt, zoom, sx, sy) {
    const r = radiusNow(), at = [0, restHeight(r) + .05 * r, 0], px = ptr.seen && !calm ? (ptr.x / W - .5) : 0, py = ptr.seen && !calm ? (ptr.y / H - .5) : 0;
    const dir = V.norm([VIEW[0] + sx + px * .16, VIEW[1] + sy - py * .08, VIEW[2]]); camTo(V.add(at, V.mul(dir, viewHeight(r) * zoom / (2 * TAN))), at, [0, 1, 0], 1.7, dt); S.spot = [0, .3, 0, 1.75 + .75 * r];
  }
  function hangMud(dt) {
    const x = ptr.seen ? ptr.x : W / 2, y = ptr.seen ? ptr.y : H * .42, d = ray(x, y), k = (1.05 - cam.eye[1]) / d[1], w = V.mad(cam.eye, d, k), l = Math.hypot(w[0], w[2]), m = Math.min(1, 2.2 / (l + 1e-4));
    pearl.pos = S.t < dt * 2 ? [w[0] * m, 3, w[2] * m] : V.mix(pearl.pos, [w[0] * m, 1.05 + .04 * Math.sin(S.time * 1.7), w[2] * m], 1 - Math.exp(-dt * 9));
  }

  function stepCoat(dt) {
    const k = S.coat * 4, turns = rings[S.coat].turns;
    if (ptr.key) { ptr.sweep += ptr.key * -2.6 * dt; S.idle = 0; } else if (S.idle > 9) { ptr.sweep += -1.5 * dt * smooth(9, 12, S.idle); }
    const swept = ptr.sweep; ptr.sweep = 0; const rate = swept / dt; ptr.rate = near(ptr.rate, Math.abs(rate), 9, dt);
    // too fast for too long and she shuts on it
    S.hurry = clamp(S.hurry + (ptr.rate > 15 ? dt * 2.6 : -dt * 2)); 
    if (S.hurry >= 1) { S.hurry = 0; ptr.rate = 0; S.stun = 1.1; S.clench = 1; S.jolt = 1; sound.flinch(); aside(HURRY[S.hurries++ % HURRY.length], 3.2); }
    S.stun = Math.max(0, S.stun - dt); if (S.stun > 0 || S.t < .35) { sound.stroke(0, S.coat, S.p); return; }
    if (S.p === 0 && Math.abs(swept) > .002) { strip[k] = ptr.ang ?? 2.4; strip[k + 1] = swept < 0 ? 1 : -1; }
    if (S.p === 0 && ptr.ang == null) { strip[k] = 2.4; strip[k + 1] = 1; }
    const max = 3.9; S.p = Math.min(1, S.p + Math.min(Math.abs(swept), max * dt) / (TAU * turns)); const joy = clamp(ptr.rate / 3); S.flush = Math.max(S.flush, joy * .9); sound.stroke(joy, S.coat, S.p);
    if (S.p > .22 && S.coat === 1 && S.p < .3) aside('');
    if (S.p >= 1) go('set');
  }

  // ---------------------------------------------------------------- the ride
  function rideView(s) {
    const lim = clamp(s, spiral.s0 - 1, spiral.s1 + 1), q = spiral.at(lim), em = spiral.em * cut.r, a = q.a, t = V.add(V.mul(cut.X, Math.cos(a)), V.mul(cut.Y, Math.sin(a))), u = V.add(V.mul(cut.X, -Math.sin(a)), V.mul(cut.Y, Math.cos(a)));
    const wide = aspect() < .95 ? 8.2 : 13.5, h = wide * em / (aspect() * 2 * TAN), tilt = .50, c = V.add(V.add(cut.pos, V.mul(cut.X, q.x * em)), V.mul(cut.Y, q.y * em));
    return { eye: V.add(c, V.add(V.mul(cut.Z, h * Math.cos(tilt)), V.mul(u, -h * Math.sin(tilt)))), at: V.mad(V.mad(c, u, h * .02), t, em * .2), up: u, h };
  }
  // The whole face, closing in to the page's framing as k goes to 1. They only differ on tall screens.
  function wideView(k = 1) { const vh = mix(Math.max(2.5, 2.3 / aspect()), 2.5, k); return { eye: V.mad(cut.pos, cut.Z, vh * cut.r / (2 * TAN)), at: cut.pos }; }
  function ride(dt) {
    const span = spiral.s1 - spiral.s0, hold = ptr.down ? .18 : 1; S.rideV *= Math.exp(-dt * 3.2);
    // linger at the grain
    const mid = Math.exp(-Math.pow(S.rideS / 3.2, 2)), speed = 7.0 * (1 - .74 * mid) * hold * smooth(0, 1.6, S.t);
    const before = S.rideS; S.rideS = clamp(S.rideS + (speed + S.rideV) * dt, spiral.s0 - 5, spiral.s1 + 4);
    const k = ease(clamp(S.t / 3.4)), v = rideView(S.rideS), f = 1 - Math.exp(-dt * 7); S.rideCam = S.rideCam && S.t > .05 ? { eye: V.mix(S.rideCam.eye, v.eye, f), at: V.mix(S.rideCam.at, v.at, f), up: V.norm(V.mix(S.rideCam.up, v.up, f)) } : v;
    cam.eye = V.mix(S.from.eye, S.rideCam.eye, k); cam.at = V.mix(S.from.at, S.rideCam.at, k); cam.up = V.norm(rollUp(V.norm(V.mad(S.from.up, cut.Z, -V.dot(S.from.up, cut.Z))), S.rideCam.up, cut.Z, k));
    for (const g of spiral.glyphs) if (g.s > before && g.s <= S.rideS) {
      if (g.coat && g.s < 0) sound.push(g.coat); if (g.core && SENTENCE[g.i] === 'm' && g.i === spiral.start) { sound.heart(); setTimeout(() => sound.heart(), 900); }
      if (g.c !== ' ' && SENTENCE[g.i - 1] === ' ') sound.word(g.coat || 1, g.s < 0);
      const nx = spiral.glyphs[g.i + 1]; if (g.s > 0 && g.coat && (!nx || nx.coat !== g.coat)) sound.pop(g.coat);
    }
    if (S.rideS >= spiral.s1 + 3.9) { S.from = { eye: [...cam.eye], at: [...cam.at], up: [...cam.up] }; S.rideCam = null; go('wide'); }
  }

  function dropStop(dt) {
    if (!page) pageLayout(); const b = stopBall;
    if (!b.done) { b.v -= 9 * dt; b.z += b.v * dt; if (b.z < 0) { b.z = 0; if (!b.landed) { b.landed = true; sound.stop(); S.flash = .5; } b.v = -b.v * .36; if (Math.abs(b.v) < .25) b.done = true; } }
    b.pos = V.mad(V.mad(V.mad(cut.pos, cut.X, page.stop[0]), cut.Y, page.stop[1]), cut.Z, page.r + b.z);
  }

  // ---------------------------------------------------------------- the frame
  const SUN = 7.4; const LVP = M.mul(M.ortho(SUN, 1, 30), M.look(V.mul(L, 15), [0, 0, 0], [0, 0, 1]));
  const FOG = [.0125, .0145, .0095, .036];
  function commons() {
    const f = invFrame, rot = pearl.rot; return {
      uT: S.time, uCam: cam.eye, uL: L, uDim: S.dim, uCausAmt: .85, uGlow: V.mul([1, .86, .66], S.glow), uPearl: [...pearl.pos, pearl.r], uSpot: S.spot, uLVP: LVP, uNoise: noise, uNoise2: noise2, uCaus: caus.tex, uFilm: film, uShadow: shadowTex, uShadowRaw: shadowTex, uFog: FOG, uVP: VP,
      uHinge: S.hinge, uHue: S.hue, uFlush: S.flush, uLeak: S.leak,
      uStrip: strip, uBand: band, uRad: rad, uStrips: strips, uP: S.p >= 1 ? 1.2 : S.p, uRot: rot, uBall: [...pearl.pos, S.coat ? rad[S.coat] : rad[0]], uMud: 1, uRight: f.r, uUp: f.u, uFwd: f.f, uTan: [TAN * aspect(), TAN], uVoid: S.void,
    };
  }
  function mesh(p, g, k0, n) { gl.uniform2i(p.u.uGrid.loc, g.u, g.v); gl.uniform1i(p.u.uK0.loc, k0); gl.bindVertexArray(g.index.vao); gl.drawElementsInstanced(gl.TRIANGLES, g.index.n, gl.UNSIGNED_INT, 0, n); }
  const fleshTex = { uPos: fleshGeo.pos.tex, uNrm: fleshGeo.nrm.tex }, shellTex = { uPos: shellGeo.pos.tex, uNrm: shellGeo.nrm.tex };
  function drawPearl(p, ...sets) { R3.use(p, ...sets); gl.uniform1i(p.u.uCoat.loc, S.coat); gl.bindVertexArray(ball.vao); gl.drawElements(gl.TRIANGLES, ball.n, gl.UNSIGNED_INT, 0); }

  function render(dt) {
    const oyster = !cut || S.phase === 'cut' && S.t < 1.2, C = commons();
    if (light !== +!oyster) { light = +!oyster; retarget(); }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    if (oyster) {
      R3.bind(caus); R3.use(P.caustic, { uT: S.time }); R3.fullscreen(); R3.mipmap(caus.tex);
      const steps = clamp(Math.ceil(dt / .0085), 1, 4);
      for (let i = 0; i < steps; i++) { R3.bind(soft[1]); R3.use(P.soft, { uD: soft[0].texs[0], uV: soft[0].texs[1], uPos: fleshGeo.pos.tex, uTouch: ptr.world, uDrag: ptr.drag, uPress: ptr.press, uDt: dt / steps, uJolt: i ? 0 : S.jolt }); R3.fullscreen(); soft.reverse(); }
      S.jolt = 0;
      R3.bind(fleshGeo.pos); R3.use(P.fleshPos, { uT: S.time, uR: pearl.r * (S.phase === 'lift' ? 1 - .5 * smooth(0, 2, S.t) : S.phase === 'open' || S.phase === 'opening' || S.phase === 'shut' ? .5 : 1), uClench: S.clench + (S.phase === 'opening' ? .85 * (1 - smooth(1.0, 4.2, S.t)) : S.phase === 'shut' ? .85 : 0), uBreath: Math.sin(S.time * .9), uState: soft[0].texs[0], uStateSize: [GRID.soft.u, softH], uNoise: noise }); R3.fullscreen();
      R3.bind(fleshGeo.nrm); R3.use(P.normals, { uPos: fleshGeo.pos.tex }); gl.uniform2i(P.normals.u.uGrid.loc, fleshGeo.u, fleshGeo.v); R3.fullscreen();
    }
    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fbo); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT);
    if (oyster) {
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      R3.use(P.meshDepth, C, fleshTex, { uVP: LVP, uHinge: 0 }); mesh(P.meshDepth, fleshGeo, 0, 7);
      R3.use(P.meshDepth, C, shellTex, { uVP: LVP }); mesh(P.meshDepth, shellGeo, 3, 1);
      if (!cut) drawPearl(P.pearlDepth, C, { uVP: LVP });
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }

    // what the pearl sees, one face of the cube per frame
    const faces = S.cubeFresh ? 1 : 6; S.cubeFresh = true;
    for (let i = 0; i < faces; i++) {
      const fc = cube.faces[cube.next = (cube.next + 1) % 6], at = pearl.pos, v = M.look(at, V.add(at, fc.dir), fc.up), vp = M.mul(M.perspective(Math.PI / 2, 1, Math.max(.03, pearl.r * .9), 40), v), fr = { uRight: [v[0], v[4], v[8]], uUp: [v[1], v[5], v[9]], uFwd: [-v[2], -v[6], -v[10]], uTan: [1, 1] };
      R3.bind(fc); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); const onPage = stopBall ? 1 : 0;
      R3.use(P.cubeBg, C, fr, { uPage: onPage, uZ: cut ? cut.Z : [0, 0, 1], uDim: onPage ? 1 : Math.max(S.dim, S.phase === 'lift' || cut ? .8 : 0) }); R3.fullscreen(); gl.enable(gl.DEPTH_TEST);
      if (oyster && !cut) { const c2 = { uVP: vp, uCam: at, uFog: [...FOG.slice(0, 3), .01] }; R3.use(P.fleshLo, C, fleshTex, c2, { uHinge: 0 }); mesh(P.fleshLo, fleshGeo, 0, 8); R3.use(P.shell, C, shellTex, c2); mesh(P.shell, shellGeo, 0, 1); mesh(P.shell, shellGeo, 2, 1); }
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube.tex); gl.generateMipmap(gl.TEXTURE_CUBE_MAP);

    const lip = S.phase === 'shut' ? 1 : S.phase === 'opening' ? 1 - ease(clamp((S.t - .5) / 4)) : 0; // focus on her lip, then inside
    const focus = Math.max(.1, V.dot(V.sub(cut ? cam.at : pearl.pos, cam.eye), invFrame.f) - (cut ? 0 : pearl.r * .55) - lip * 3.9);

    // main view
    R3.bind(ms); gl.clear(gl.DEPTH_BUFFER_BIT);
    if (oyster) { // roughly front to back, so what is hidden costs nothing
      if (S.hinge < -.2) { R3.use(P.flesh, C, fleshTex, { uHinge: 0 }); mesh(P.flesh, fleshGeo, 0, 8); }
      R3.use(P.shell, C, shellTex); if (S.hinge > -1.7) mesh(P.shell, shellGeo, 0, 4); else { mesh(P.shell, shellGeo, 0, 1); mesh(P.shell, shellGeo, 2, 1); } mesh(P.shell, shellGeo, 4, 1);
    }
    const surf = { uEnv: cube, uFlash: S.flash, uGlowIn: .03 + .07 * pearl.r + S.flash * .45 + (S.phase === 'lift' ? .10 * smooth(0, 3, S.t) : 0), uCut: 0, uStop: 0 };
    if (!cut) { if (S.phase !== 'shut' && S.phase !== 'opening') drawPearl(P.pearl, C, surf, S.phase === 'lift' ? { uDim: Math.max(S.dim, .85), uStop: smooth(0, 1.5, S.t) > .5 ? 1 : 0 } : null); }
    else {
      const lit = { uDim: .85, uStop: 1, uCutN: cut.local }, spread = S.phase === 'unspool' ? ease(clamp((S.t - .2) / 2.8)) : ['page', 'dive'].includes(S.phase) ? 1 : 0;
      if (spread < 1) drawPearl(P.pearl, C, surf, lit, { uCut: 1, uRot: cut.rotB, uBall: [...cut.pos, cut.r * (1 - .02 * spread)] });
      if (S.phase === 'cut') drawPearl(P.pearl, C, surf, lit, { uCut: -1, uRot: cut.rotA, uBall: [...cut.posA, cut.r] });
      const reach = Math.hypot(1.25, 1.25 * aspect()) * 1.15, disc = mix(1, Math.max(reach, 1.01), Math.pow(spread, 1.25)), sb = stopBall && stopBall.pos;
      R3.use(P.cap, C, { uC: cut.pos, uX: cut.X, uY: cut.Y, uZ: cut.Z, uSize: disc * cut.r, uDisc: disc, uBallR: cut.r, uCoreR: rad[0] * (1 - smooth(.3, 1.6, S.phase === 'unspool' ? S.t : spread * 9)), uPage: smooth(.05, .85, spread), uSheen: 1 - .3 * spread, uStopAt: sb ? [page.stop[0], page.stop[1], page.r * (1 + stopBall.z * 2)] : [0, 0, 0] });
      gl.bindVertexArray(R3.vao); gl.drawArrays(gl.TRIANGLES, 0, 768);
      if (S.phase === 'cut') { // the other face, on its way out
        const k = cut.dir, a = cut.sgn * cut.e * 1.9, z = V.rot(V.mul(cut.n, -1), k, a), x = V.rot(k, k, a), y = V.cross(z, x);
        R3.use(P.cap, { uC: cut.posA, uX: x, uY: y, uZ: z }); gl.drawArrays(gl.TRIANGLES, 0, 768);
      }
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
      insideGlyphs(); drawGlyphs([C, { uMode: 1, uPage: smooth(.05, .85, spread) }]); gl.depthMask(true); gl.disable(gl.BLEND);
      if (stopBall) drawPearl(P.pearl, C, surf, { uDim: 1.5, uStop: 1, uCut: 0, uGlowIn: .22, uRot: new Float32Array([...cut.X, ...cut.Y, ...cut.Z]), uBall: [...stopBall.pos, page.r] });
    }
    gl.depthFunc(gl.LEQUAL); R3.use(P.water, C, { uFocus: focus }); R3.fullscreen(); gl.depthFunc(gl.LESS);
    gl.enable(gl.BLEND); gl.depthMask(false); gl.bindVertexArray(R3.vao); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    if (S.phase === 'coat' && S.p < 1) { R3.use(P.tablet, C, { uShow: smooth(0, .8, S.t) }); gl.uniform1i(P.tablet.u.uCoat.loc, S.coat); gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, 2600); }
    if (oyster) {
      if (silt) { R3.use(P.mote, C, { uOrigin: silt.at, uAge: silt.age, uKind: silt.kind }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, silt.kind === 2 ? 60 : 110); }
    }
    if (!['unspool', 'page', 'dive'].includes(S.phase)) { R3.use(P.mote, C, { uKind: 0, uFocus: focus, uAge: 0, uOrigin: [0, 0, 0], uDim: cut ? .55 : S.dim }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 620); }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

    // lens
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolved.fbo); gl.blitFramebuffer(0, 0, ms.w, ms.h, 0, 0, ms.w, ms.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    const flat = ['unspool', 'page', 'dive'].includes(S.phase), aperture = flat ? 0 : S.phase === 'shut' || S.phase === 'opening' ? resolved.h * .5 : S.phase === 'ride' || S.phase === 'wide' ? resolved.h * .020 : resolved.h * (cut ? .10 : .34 + .10 * pearl.r);
    R3.mipmap(resolved.tex);
    if (!flat) { R3.bind(dofT); R3.use(P.dof, { uSrc: resolved.tex, uPx: [1 / resolved.w, 1 / resolved.h], uFocus: focus, uAperture: aperture, uMax: resolved.h * .018 }); R3.fullscreen(); }
    let src = flat ? resolved : dofT;
    blooms.forEach((b, i) => { R3.bind(b); R3.use(P.down, { uSrc: src.tex, uPx: [1 / src.w, 1 / src.h], uKnee: i ? 0 : flat ? 3 : 1.1 }); R3.fullscreen(); src = b; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = blooms.length - 1; i > 0; i--) { const b = blooms[i], a = blooms[i - 1]; R3.bind(a); R3.use(P.up, { uSrc: b.tex, uPx: [1 / b.w, 1 / b.h], uGain: .85 }); R3.fullscreen(); }
    gl.disable(gl.BLEND);
    R3.bind(null, canvas.width, canvas.height);
    const pg = S.phase === 'unspool' ? smooth(.4, 3, S.t) : S.phase === 'page' || S.phase === 'dive' ? 1 : 0;
    R3.use(P.final, { uSrc: resolved.tex, uDof: dofT.tex, uBloom: blooms[0].tex, uT: S.time, uExposure: mix(1.25, 1.02, pg), uBloomAmt: flat ? .03 : .085, uVig: mix(.85, .12, pg), uFade: S.fade, uFadeTo: [.024, .024, .016], uUseDof: flat ? 0 : 1, uSlashAt: S.slashAt || 0, uSlash: S.blade && S.slash > .01 ? [...S.blade, aspect(), S.slash * 1.4] : [0, 0, 1, 0] }); R3.fullscreen();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); overlayGlyphs(); gl.disable(gl.BLEND);
  }

  // ---------------------------------------------------------------- loop, with resolution that follows the frame rate
  let last = 0, slow = 0, fast = 0;
  function tick(dt) { update(dt); render(dt); }
  function loop(now) {
    requestAnimationFrame(loop); const raw = last ? (now - last) / 1000 : 1 / 60; last = now; tick(clamp(raw, .002, .05));
    if (raw < .2) { if (raw > 1 / 42) { slow++; fast = 0; } else { slow = Math.max(0, slow - .5); if (raw < 1 / 56) fast++; } }
    const s = scales[light], step = slow > 24 && s > .35 ? Math.max(.35, s * .87) : fast > 600 && s < 1 ? Math.min(1, s * 1.08) : 0;
    if (step) { scales[light] = step; slow = fast = 0; retarget(); }
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
  resize(); go('shut');
  requestAnimationFrame(loop);
}
