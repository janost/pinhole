'use strict';
// Scroll position is depth. Everything below is a function of `p` (thousands of scrolled pixels)
// plus the clock, so the whole descent can be scrubbed in both directions.

(() => {
  const $ = id => document.getElementById(id);
  const blog = $('blog'), canvas = $('sea'), hud = $('hud'), byline = $('by'), log = $('log'), end = $('end'), cap = $('cap');
  const END = 13.8, UNIT = 1000, FOV = 40 * Math.PI / 180;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const SENT = new Date(2004, 2, 14, 23, 52);

  // ---- the page itself, which works without any of the rest ----
  drawDove($('dove')); drawCount($('count'), 212); document.querySelectorAll('[data-badge]').forEach(drawBadge);
  const tile = makeTile(); document.documentElement.style.backgroundImage = `url(${tile.toDataURL()})`;

  const G = makeGL(canvas);
  if (!G) { canvas.remove(); return; }
  const { gl } = G;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  document.body.style.height = `calc(${END * UNIT}px + 100vh)`;

  // How visits tailed off. One reader, one address.
  const now = new Date(), lastYear = now >= new Date(now.getFullYear(), 2, 14) ? now.getFullYear() : now.getFullYear() - 1;
  const VISITS = [['18 mar 2004', 61], ['19 mar 2004', 44], ['rest of 2004', 96], ['2005', 31], ['2006', 9]];
  for (let y = 2007; y <= lastYear; y++) VISITS.push([String(y), 1, '14 march']);
  const TOTAL = 212 + VISITS.reduce((s, v) => s + v[1], 0) + 1;

  // ---- timeline ----
  const T = {
    amp: track([[0, 0], [.25, .07], [.7, .34], [1.3, .85], [2, 1], [3.4, 1.05], [5, .8], [12, .3], [12.9, .26], [END, .24]]),
    lift: track([[0, 0], [.8, .12], [1.9, .10], [2.6, -.15]]),
    eye: track([
      [.9, [0, 52, 13]], [1.35, [-5, 21, 45]], [1.75, [-15, 9.5, 49]], [2.15, [-37, 7.5, 33]], [2.6, [-41, 7.5, 9]], [2.95, [-33, 6.5, 3]], [3.2, [-29, 3.2, 3]],
      [3.4, [-27, -5, 4]], [3.75, [-15, -31, 13]], [4.15, [-3, -62, 27]], [4.6, [9, -118, 31]], [5.1, [15, -205, 27]], [5.6, [6, -318, 33]], [6.1, [2, -455, 36]], [6.55, [20, -545, 46]],
      [7.0, [17, -583, 35]], [7.9, [9, -590.5, 21]], [8.3, [11.5, -592.6, 4]], [8.6, [2, -591.5, 6]], [8.95, [-13.2, -592.7, -14.2]], [9.4, [-7.2, -592.6, -21.5]], [9.95, [7, -589, -22]], [10.35, [17, -588.5, -22]], [10.75, [22.0, -593.4, -23.0]], [11.0, [22.4, -593.9, -24.2]],
      [11.5, [6, -586, 2]], [12.0, [-1, -565, 7]], [12.45, [-3, -324, 19]], [12.8, [-3, -57, 18]], [13.0, [-1, -10, 17]], [13.14, [0, 4.5, 15]], [END, [0, 8.5, 12]]]),
    at: track([
      [.9, [0, 0, -1]], [1.35, [0, 0, -6]], [1.75, [-3, 4.5, -16]], [2.15, [-3, 3.4, 0]], [2.6, [0, 3, 1]], [2.95, [0, 1, 4]], [3.2, [0, -2, 4]],
      [3.4, [0, -10, 3]], [3.75, [0, -16, 0]], [4.15, [0, -54, 0]], [4.6, [0, -116, 0]], [5.1, [0, -216, 0]], [5.6, [4, -323, -10]], [6.1, [0, -478, 0]], [6.55, [0, -578, -4]],
      [7.0, [-3, -593, -9]], [7.9, [-3, -593.4, -9]], [8.3, [18.6, -595.0, -7.4]], [8.6, [-6, -594.6, -14]], [8.95, [-25.5, -594.4, -23.6]], [9.4, [-9.2, -594.2, -37]], [9.95, [-1, -589, -62]], [10.35, [22, -593.5, -36]], [10.75, [26.6, -595.0, -33.6]], [11.0, [26.8, -595.1, -33.6]],
      [11.5, [6, -582, -26]], [12.0, [3, -557.5, -20]], [12.45, [0, -304, -4]], [12.8, [0, -34, -6]], [13.0, [0, 8, -10]], [13.14, [0, 13, -34]], [END, [0, 15.5, -50]]]),
    roll: track([[1.3, 0], [2.15, -.05], [2.6, .05], [3.4, -.10], [4.15, .12], [5.1, -.06], [6.1, 0], [8.95, .03], [9.95, -.04], [10.75, .02], [11.5, 0], [12.45, .10], [13.02, 0]]),
    exposure: track([[0, 1], [2.4, 1.05], [3.4, 1.05], [3.8, 1.25], [4.6, 1.9], [5.3, 2.0], [6.2, 1.25], [11.5, 1.2], [12.45, 1.4], [12.9, 1.0], [END, 1.0]]),
    bow: track([[1.9, [0, 0]], [2.3, [9, .7]], [2.62, [21, 1.4]], [2.85, [45, -3]], [3.1, [68, -17]], [3.5, [58, -33]], [4, [40, -50]]]),
    stern: track([[1.9, [0, 0]], [2.3, [9, .7]], [2.62, [21, 1.4]], [2.74, [6, .4]], [2.92, [28, -1.4]], [3.14, [66, -8]], [3.5, [74, -25]], [4, [50, -44]]]),
    fall: track([[3, -8], [3.4, -17], [3.8, -25], [4.15, -50], [4.6, -112], [5.1, -217], [5.6, -340], [6.1, -485], [6.5, -572], [7, -590]]),
    birdAt: track([[11, [4, -580, -26]], [11.5, [4, -578, -26]], [12, [2, -556, -14]], [12.45, [0, -308, 0]], [12.8, [0, -37, -2]], [13.0, [0, 6, -7]], [13.14, [2, 12.5, -15]], [END, [6.5, 13.7, -20]]]),
    birdR: track([[11, 9], [11.8, 9], [12.4, 6], [13, 6], [END, 5]]),
    lamp: track([[5.9, 1], [6.6, 1.35], [7.9, 1.3], [8.2, .62], [8.45, .7], [8.6, .95], [8.95, .58], [9.4, .62], [9.95, 1.35], [10.35, .72], [10.8, .6]]),
  };
  // Where each slab drifts while it falls: offset from the falling centre and a tumble.
  const DRIFT = SLABS.map((_, i) => { const r = rng(90 + i), a = i * 2.4 + .6, d = 7 + r() * 15; return { o: [Math.cos(a) * d, (r() - .5) * 34, Math.sin(a) * d - 3], e: [r() * 70 - 20, r() * 360, r() * 50 - 25], w: .35 + r() * .5, ph: r() * 9, t: r() }; });

  // ---- state ----
  let page, wreck, P = {}, X = {}, R = {}, ready = false;
  let p = 0, target = 0, idle = 0, last = 0, clock = 0, rs = 1, W = 0, Hh = 0, dpr = 1, k = 1, auto = false;
  let aim = [0, 0], aimS = [0, 0], charge = 0, holding = false, flash = 0, bolt = 0, boltT = 0, pulse = [0, 0, 0, 1e4], links = [], frameMs = 16, fly = [0, 0, 0], lastSize = 0, forced = null, seen = 0;

  // ---- build ----
  const later = () => new Promise(r => setTimeout(r, 0));
  async function build() {
    P.noise = G.program('noise', FULL_VS, SH.noise);
    const scene = { env: [FULL_VS, SH.env], sky: [FULL_VS, SH.sky], ocean: [SH.oceanVS, SH.oceanFS], wreck: [SH.wreckVS, SH.wreckFS], wreckZ: [SH.wreckVS, SH.depthFS], floor: [SH.floorVS, SH.floorFS], floorZ: [SH.floorVS, SH.depthFS], life: [SH.lifeVS, SH.lifeFS], lifeZ: [SH.lifeVS, SH.depthFS], metal: [SH.metalVS, SH.metalFS], metalZ: [SH.metalVS, SH.depthFS], fish: [SH.fishVS, SH.fishFS], whale: [SH.whaleVS, SH.whaleFS], whaleZ: [SH.whaleVS, SH.depthFS], jelly: [SH.jellyVS, SH.jellyFS], letter: [SH.letterVS, SH.letterFS], snow: [SH.snowVS, SH.snowFS], bub: [SH.bubVS, SH.bubFS], volume: [FULL_VS, SH.volume], compose: [FULL_VS, SH.compose], down: [FULL_VS, SH.down], up: [FULL_VS, SH.up], grade: [FULL_VS, SH.grade], final: [FULL_VS, SH.final] };
    for (const n in scene) P[n] = G.program(n, ...scene[n]);
    X.ocean = makeOcean(G);
    await later();

    const scale = innerWidth < 700 ? 2 : 3;
    blog.style.transform = 'none'; page = rasterizeBlog(blog, scale); layoutBlog();
    const up = (c, fmt = gl.RGBA8) => { const t = G.texture(c.width, c.height, fmt, gl.RGBA, gl.UNSIGNED_BYTE, { mips: true, an: 8 }); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); return t; };
    X.page = up(page.color); X.map = up(page.map);
    X.tile = G.texture(24, 24, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { wrap: gl.REPEAT, filter: gl.NEAREST }); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, tile);
    X.glyphs = up(drawGlyphFish()); X.ringTex = up(drawRingText()); gl.bindTexture(gl.TEXTURE_2D, X.ringTex.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    X.chargeC = document.createElement('canvas'); X.chargeC.width = 190; X.chargeC.height = 254; X.chargeG = X.chargeC.getContext('2d'); X.charge = G.texture(190, 254, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    await later();

    wreck = buildWreck(page); const g = wreck.geo;
    X.wreck = G.mesh({ 0: [g.pos, 4], 1: [g.nor, 3], 2: [g.uv, 2], 3: [g.info, 3] }, g.idx);
    const f = buildFloor(); X.floor = G.mesh({ 0: [f.pos, 3], 1: [f.nor, 3] }, f.idx);
    await later();

    const runs = [[CABLE.out, 1], [CABLE.home, 0]].map(([k, cut]) => ({ path: cablePath(k, cut), cut }));
    X.cables = runs.map(({ path, cut }) => { const n = path.length - 1, s = sweep(path, t => .27 * (Math.abs(t - cut) * n < 1.5 ? .55 : 1), 10); return { m: G.mesh({ 0: [s.pos, 3], 1: [s.nor, 3], 2: [s.uv, 2] }, s.idx), len: s.length, cut }; });
    X.gap = V.mix(runs[0].path.at(-1), runs[1].path[0], .5); const cab = [...runs[0].path, ...runs[1].path];
    X.ring = ringMesh(); X.ringLen = TAU * RING.r;
    const rp = []; for (let i = 0; i < 420; i++) { const a = i / 420 * TAU, o = (i * .618 % 1 - .5) * 1.6, n = [Math.cos(a), Math.sin(a), 0]; rp.push([ringAt(a, 1.25, o), Q.rot(ringQ, n)]); }
    const life = plantLife(wreck, rp, cab); buildLife(life);
    await later();

    buildParticles(); buildOceanGrid();
    X.noise = G.texture(512, 512, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { wrap: gl.REPEAT, mips: true, an: 4 }); const nt = G.target([X.noise]); G.bind(nt); gl.disable(gl.DEPTH_TEST); P.noise.use({}); G.quad(); gl.bindTexture(gl.TEXTURE_2D, X.noise.t); gl.generateMipmap(gl.TEXTURE_2D);
    X.env = G.target([G.texture(512, 256, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, { mips: true })]); gl.bindTexture(gl.TEXTURE_2D, X.env.color.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    X.shadow = G.target([], shadowTex(1024));
    for (const l of page.links) links.push({ ...l, q: 0, held: false, slab: wreck.slabAt(l.x + l.w / 2, l.y + l.h / 2), porch: l.text.startsWith('Leave the porch') });
    for (const l of links) { const s = wreck.slabs[Math.max(l.slab, 0)]; l.world = s.world(l.x + l.w / 2, l.y + l.h / 2); l.n = Q.rot(s.restQ, [0, 1, 0]); }
    X.porch = links.find(l => l.porch);
    buildLetters();
    resize();
    await new Promise(r => { const ext = gl.getExtension('KHR_parallel_shader_compile'), all = [...Object.values(P), ...Object.values(X.ocean.P)]; const poll = () => !ext || all.every(q => gl.getProgramParameter(q.p, ext.COMPLETION_STATUS_KHR)) ? r() : setTimeout(poll, 30); poll(); });
    for (const q of [...Object.values(P), ...Object.values(X.ocean.P)]) q.check();
    ready = true;
  }

  const shadowTex = n => { const t = G.texture(n, n, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); return t; };

  const ringQ = Q.euler(0, 12, RING.tilt * 40), ringC = [RING.c[0], FLOOR + RING.c[1], RING.c[2]];
  const ringAt = (a, dr, o) => V.add(ringC, Q.rot(ringQ, [Math.cos(a) * (RING.r + dr), Math.sin(a) * (RING.r + dr), o]));
  // The webring: a flat riveted band, 3.2 m deep, bent into a circle.
  function ringMesh() {
    const n = 180, pos = [], nor = [], uv = [], idx = [], c = [[-1.6, .55], [1.6, .55], [1.6, -.55], [-1.6, -.55]], fn = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    // v runs around the section; the lettering sits on the outward-facing flat (front face, +z).
    const faces = [[1, 2, .155, .405, 1], [0, 1, .5, .6, 0], [2, 3, .65, .75, 2], [3, 0, .8, .9, 3]];
    for (const [a, b, v0, v1, f] of faces) for (let i = 0; i <= n; i++) {
      const g = -i / n * TAU + Math.PI / 2, d = [Math.cos(g), Math.sin(g)];
      // Widen the front face so the name has room: section is [z, radial].
      const sec = [c[a], c[b]].map(([z, r]) => [z, r * 2.3]); const base = pos.length / 3;
      sec.forEach(([z, r], q) => { pos.push(...V.add(ringC, Q.rot(ringQ, [d[0] * (RING.r + r), d[1] * (RING.r + r), z]))); nor.push(...Q.rot(ringQ, [d[0] * fn[f][1], d[1] * fn[f][1], fn[f][0]])); uv.push(i / n * TAU * RING.r, q ? v1 : v0); });
      if (i < n) idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
    return G.mesh({ 0: [new Float32Array(pos), 3], 1: [new Float32Array(nor), 3], 2: [new Float32Array(uv), 2] }, new Uint32Array(idx));
  }

  function buildLife(life) {
    const make = { fan0: () => GROWTH.fan(11), fan1: () => GROWTH.fan(23), fan2: () => GROWTH.fan(37), bush0: () => GROWTH.bush(4), bush1: () => GROWTH.bush(9), anemone: () => GROWTH.anemone(2), lily: () => GROWTH.lily(6), sponge: () => GROWTH.sponge(8), barnacle: GROWTH.barnacle, rusticle: () => GROWTH.rusticle(3) };
    X.life = Object.keys(life).map(name => {
      const g = make[name](), list = life[name], data = new Float32Array(list.length * 12); list.forEach((o, i) => data.set([...o.p, o.s, ...o.q, o.col, o.birth, o.seed, 0], i * 12));
      const m = G.mesh({ 0: [g.ax, 3], 1: [g.off, 3], 2: [g.nor, 3], 3: [g.bg, 2] }, g.idx), buf = gl.createBuffer();
      gl.bindVertexArray(m.va); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      for (let a = 0; a < 3; a++) { gl.enableVertexAttribArray(4 + a); gl.vertexAttribPointer(4 + a, 4, gl.FLOAT, false, 48, a * 16); gl.vertexAttribDivisor(4 + a, 1); }
      gl.bindVertexArray(null);
      return { name, m, buf, data, stage: new Float32Array(data.length), n: list.length, small: name === 'barnacle', rust: name === 'rusticle' };
    });
  }
  /** Keep only the instances a view can see, then draw them. */
  function drawLife(vp, eye, far, shadow) {
    const pl = planes(vp);
    for (const s of X.life) {
      if (shadow && s.small) continue; let n = 0; const d = s.data, lim = s.small ? Math.min(far, 34) : far;
      for (let i = 0; i < s.n; i++) { const j = i * 12, x = d[j], y = d[j + 1], z = d[j + 2], r = d[j + 3] * 1.3; if ((x - eye[0]) ** 2 + (y - eye[1]) ** 2 + (z - eye[2]) ** 2 > lim * lim) continue; let ok = true; for (let q = 0; q < 5; q++) if (pl[q][0] * x + pl[q][1] * y + pl[q][2] * z + pl[q][3] < -r) { ok = false; break; } if (ok) { s.stage.set(d.subarray(j, j + 12), n * 12); n++; } }
      if (!n) continue; gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.stage, 0, n * 12); (shadow ? P.lifeZ : P.life).set({ uSway: s.small || s.rust ? 0 : 1 });
      gl.bindVertexArray(s.m.va); gl.drawElementsInstanced(gl.TRIANGLES, s.m.count, gl.UNSIGNED_INT, 0, n);
    }
  }
  const planes = m => { const row = i => [m[i], m[4 + i], m[8 + i], m[12 + i]], w = row(3), o = []; for (const [i, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1]]) { const r = row(i), q = w.map((v, c) => v + s * r[c]), l = Math.hypot(q[0], q[1], q[2]); o.push(q.map(v => v / l)); } return o; };

  const QUAD = new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]);
  function buildParticles() {
    const r = rng(4), ch = page.chars.filter(c => c.size < 20);
    let n = 2600; let a = new Float32Array(n * 4), b = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { a.set([r(), r(), r(), r()], i * 4); const c = ch[Math.floor(r() * ch.length)]; b.set([c.x, c.y, c.w, c.h], i * 4); }
    X.snow = G.mesh({ 0: [QUAD, 2], 1: [a, 4, 1], 2: [b, 4, 1] });
    n = 4200; a = new Float32Array(n * 4); b = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { a.set([r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, r()], i * 4); b.set([i % SLABS.length, r(), r(), r()], i * 4); }
    X.bub = G.mesh({ 0: [QUAD, 2], 1: [a, 4, 1], 2: [b, 4, 1] });
    // Fish: a strip that can bend.
    const seg = 7, fp = [], fi = []; for (let i = 0; i <= seg; i++) { const x = i / seg * 2 - 1; fp.push(x, -.5, x, .5); if (i < seg) fi.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    n = 420; a = new Float32Array(n * 4); b = new Float32Array(n * 4); const g = () => (r() + r() + r() - 1.5) * 1.3;
    for (let i = 0; i < n; i++) { const sc = i < 170 ? 0 : i < 300 ? 1 : i < 380 ? 2 : 3; a.set([g(), g() * .55, g(), r()], i * 4); b.set([sc, sc === 3 ? .55 + r() * .4 : .34 + r() * .24, sc === 3 ? 1 : r() < .12 ? (r() < .5 ? 2 : 3) : 0, .8 + r() * .35], i * 4); }
    X.fish = G.mesh({ 0: [new Float32Array(fp), 2], 1: [a, 4, 1], 2: [b, 4, 1] }, new Uint16Array(fi));
    const w = buildWhale(); X.whale = G.mesh({ 0: [w.pos, 3], 1: [w.nor, 3], 2: [w.uv, 2] }, w.idx);
    const j = buildJelly(); n = 22; a = new Float32Array(n * 4); b = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const t = i / n, an = i * 2.4; a.set([Math.cos(an) * (12 + r() * 16), lerp(-150, -470, t), Math.sin(an) * (12 + r() * 16) + 6, .7 + r() * r() * 2.2], i * 4); b.set([r(), r(), r(), 0], i * 4); }
    X.jelly = G.mesh({ 0: [j.p, 4], 1: [a, 4, 1], 2: [b, 4, 1] }, j.idx);
  }

  function buildLetters() {
    const slots = doveSlots(), r = rng(212), ch = page.chars, n = slots.length * 2, A = [4, 4, 4, 4, 4, 4].map(s => new Float32Array(n * s)), porch = X.porch.world;
    let far = 1; const starts = ch.map(c => { const s = wreck.slabAt(c.x + c.w / 2, c.y + c.h / 2), sl = wreck.slabs[Math.max(0, s)], w = sl.world(c.x + c.w / 2, c.y + c.h / 2, THICK / 2 + .03), d = V.len(V.sub(w, porch)); far = Math.max(far, d); return { w, q: sl.restQ, d }; });
    for (let i = 0; i < n; i++) {
      const bird = i < slots.length ? 0 : 1, sl = slots[i % slots.length], ci = (i * 1 + bird * 613) % ch.length, c = ch[ci], s = starts[ci];
      A[0].set([c.x, c.y, c.w, c.h], i * 4); A[1].set([...s.w, clamp(s.d / far * .8 + r() * .2)], i * 4); A[2].set(s.q, i * 4);
      A[3].set([...sl.p, sl.arm], i * 4); A[4].set([...sl.R, bird], i * 4); A[5].set([...sl.U, sl.tint], i * 4);
    }
    X.letters = G.mesh({ 0: [QUAD, 2], 1: [A[0], 4, 1], 2: [A[1], 4, 1], 3: [A[2], 4, 1], 4: [A[3], 4, 1], 5: [A[4], 4, 1], 6: [A[5], 4, 1] });
  }

  function buildOceanGrid() {
    const sect = 288, rings = 250, pos = [0, 0, .5], idx = [], radii = []; let r = .35;
    for (let i = 0; i < rings; i++) { radii.push(r); r += Math.max(.32, r * .0262); }
    radii.forEach((q, i) => { const gap = i ? q - radii[i - 1] : .3; for (let s = 0; s < sect; s++) { const a = (s + (i & 1) * .5) / sect * TAU; pos.push(Math.cos(a) * q, Math.sin(a) * q, Math.max(gap, q * TAU / sect)); } });
    const at = (i, s) => 1 + i * sect + (s + sect) % sect;
    for (let s = 0; s < sect; s++) idx.push(0, at(0, s + 1), at(0, s));
    for (let i = 0; i < rings - 1; i++) for (let s = 0; s < sect; s++) { const a = at(i, s), b = at(i, s + 1), c = at(i + 1, s), d = at(i + 1, s + 1); if (i & 1) idx.push(a, d, c, a, b, d); else idx.push(a, b, c, b, d, c); }
    X.grid = G.mesh({ 0: [new Float32Array(pos), 3] }, new Uint32Array(idx));
  }

  // ---- size ----
  function layoutBlog() { k = Math.min(1, (innerWidth - 12) / BLOG_W); blog.style.transform = k < 1 ? `scale(${k})` : ''; }
  function resize() {
    layoutBlog(); dpr = Math.min(devicePixelRatio || 1, 2); const cw = Math.round(innerWidth * dpr), ch = Math.round(innerHeight * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const lim = Math.min(1, Math.sqrt(2.3e6 / (cw * ch))) * rs, w = Math.max(320, Math.round(cw * lim)), h = Math.max(240, Math.round(ch * lim));
    if (R.scene && R.scene.w === w && R.scene.h === h) return;
    for (const n in R) if (n !== 'mid') [].concat(R[n]).forEach(t => { if (n === 'over') gl.deleteFramebuffer(t.f); else G.free(t); });
    const hdr = (a, b, o) => G.texture(a, b, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, o), z = () => G.texture(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, { filter: gl.NEAREST });
    W = w; Hh = h; R = { scene: G.target([hdr(w, h)], z()), copy: G.target([hdr(w, h)], z()), lit: G.target([hdr(w, h)]), ldr: G.target([G.texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE)]) };
    R.over = G.target([R.lit.color], R.scene.depth);
    const vw = Math.ceil(w / 3), vh = Math.ceil(h / 3); R.vol = G.target([hdr(vw, vh)]);
    R.bloom = []; for (let i = 1; i <= 6; i++) R.bloom.push(G.target([hdr(Math.max(2, w >> i), Math.max(2, h >> i))]));
    lastSize = performance.now();
  }

  // ---- per-frame pieces ----
  const flatScroll = () => Math.max(160, page.H * k + 36 - innerHeight);
  const camera = (q, t) => {
    const flat = 1 - smooth(.42, 1.05, q), fs = flatScroll(), sc = q * UNIT, scr = sc < fs ? sc : fs + (sc - fs) * .12, m = S / k;
    const d0 = innerHeight * m / (2 * Math.tan(FOV / 2)) + THICK / 2;
    const fe = [0, d0, ((scr + innerHeight / 2 - 18) / k - page.H / 2) * S], ft = [fe[0], 0, fe[2]];
    let e = T.eye(q), a = T.at(q); const asp = innerWidth / innerHeight, wide = asp < 1.2 ? lerp(1.55, 1, clamp((asp - .5) / .7)) : 1;
    if (wide > 1 && q < 12.9) { const b = 1 + (wide - 1) * lerp(1, .55, smooth(6.4, 7, q) * (1 - smooth(9.9, 10.4, q))); e = V.add(a, V.mul(V.sub(e, a), b)); if (q > 6.8) e[1] = Math.max(e[1], FLOOR + 3); }
    e = V.mix(e, fe, flat); a = V.mix(a, ft, flat);
    let f = V.norm(V.sub(a, e)), up = V.norm(V.mix([0, 1, 0], [0, 0, -1], Math.max(flat, smooth(1.5, .9, q) * .98)));
    // a hand on the rail: swell above, drift below
    const live = (calm.matches ? .25 : 1) * smooth(.8, 1.4, q), sea = smooth(3.5, 3.1, q) + smooth(13, 13.2, q) * .5;
    e = V.add(e, V.mul([Math.sin(t * .31) * .5 + Math.sin(t * .17), Math.sin(t * .43 + 1) * .5 + Math.sin(t * .61) * .8 * sea, Math.cos(t * .27) * .5], live * (q > 6.6 && q < 11.1 ? .28 : .8)));
    const x = V.norm(V.cross(f, up)), y = V.cross(x, f), look = live * (q > 5.8 && q < 11.2 ? .16 : .06);
    f = V.norm(V.add(f, V.add(V.mul(x, aimS[0] * look * Math.min(asp, 1.6) * .8), V.mul(y, aimS[1] * look))));
    const roll = T.roll(q) + (Math.sin(t * .37) * .022 * sea + Math.sin(t * .21) * .008) * live; up = V.norm(V.add(V.mul(V.cross(V.norm(V.cross(f, up)), f), Math.cos(roll)), V.mul(V.norm(V.cross(f, up)), Math.sin(roll))));
    return { e, f, up, flat };
  };

  const hinge0 = () => { const L = page.layout.posts; return wreck.wz((L[1].y + L[1].h + L[2].y) / 2); };
  function slabPose(i, q, t) {
    const s = wreck.slabs[i], spec = SLABS[i], D = DRIFT[i], bow = spec.cut.keel < 0, [ang, hy] = (bow ? T.bow : T.stern)(q), hz = hinge0();
    const qs = Q.axis(1, 0, 0, -ang * Math.PI / 180), ps = V.add([0, hy, hz], Q.rot(qs, V.sub(s.c, [0, 0, hz])));
    if (q < 2.9) return [ps, qs];
    const a = smooth(0, 1, (q - (bow ? 3.0 : 3.12) - D.t * .28) / .75), fy = T.fall(q);
    const wob = t * D.w + D.ph, qd = Q.mul(Q.euler(D.e[0] + Math.sin(wob) * 11 + q * 14, D.e[1] + q * 34 + Math.sin(wob * .6) * 8, D.e[2] + Math.cos(wob * .8) * 13), [0, 0, 0, 1]);
    const pd = [D.o[0] + Math.sin(wob * .7) * 1.6, fy + D.o[1] * smooth(3.3, 4.3, q) + Math.cos(wob) * .7, D.o[2] + Math.cos(wob * .5) * 1.6];
    let pp = V.mix(ps, pd, a), qq = Q.slerp(qs, qd, a);
    const lt = 6.25 + D.t * .3, b = clamp((q - lt) / .42); if (b > 0) { const e = b * b * (3 - 2 * b); pp = [lerp(pp[0], s.restP[0], e), lerp(pp[1], s.restP[1], 1 - (1 - b) ** 2.4), lerp(pp[2], s.restP[2], e)]; qq = Q.slerp(qq, s.restQ, e); }
    return [pp, qq];
  }

  function birds(q, t) {
    const nar = clamp(innerWidth / innerHeight / 1.35, .36, 1), c = T.birdAt(q), r = T.birdR(q) * lerp(1, .6 + .4 * nar, smooth(11.8, 12.2, q)), away = smooth(12.85, 13.15, q), out = [], flap = []; const far = Math.max(0, q - 13.15);
    for (let b = 0; b < 2; b++) {
      const pos = tt => { const w = tt * .55 + b * Math.PI, circ = [Math.cos(w) * r, Math.sin(tt * .7 + b * 2) * 1.6, Math.sin(w) * r]; const s = b ? 1 : -1; const line = [(s * (7.2 + Math.sin(tt * .4) * 1.1) + Math.sin(tt * .23) * 2) * nar - (1 - nar) * 5, Math.sin(tt * .5 + b * 1.7) * 1.2 + (b ? -2.2 : 1.6) * (1 + (1 - nar) * 3), (b ? -7 : 0) + Math.sin(tt * .31 + b) * 2.4]; return V.add(c, V.mix(circ, line, away)); };
      const p0 = pos(t), p1 = pos(t + .08); let f = V.norm(V.sub(p1, p0)); f = V.norm(V.mix(f, V.norm([.34 + Math.sin(t * .23 + b) * .22, .92 + Math.sin(t * .5 + b) * .14, -1]), away)); if (q > 11.7 && q < 13) f = V.norm(V.add(f, [0, 1.1 * smooth(11.7, 12.1, q) * (1 - away), 0]));
      const bank = (1 - away) * -.45 + away * (.34 + Math.sin(t * .41 + b * 1.3) * .26) + Math.sin(t * .6 + b * 2) * .10, x0 = V.norm(V.cross([0, 1, 0], f)), y0 = V.cross(f, x0), x = V.add(V.mul(x0, Math.cos(bank)), V.mul(y0, Math.sin(bank))), y = V.cross(f, x), s = 1.18 * lerp(1, .62 + .38 * nar, away);
      out.push(...x.map(v => v * s), 0, ...y.map(v => v * s), 0, ...f.map(v => v * s), 0, ...V.add(p0, fly), 1);
      const w = t * (calm.matches ? 3 : 5.4) + b * 1.9, glide = smooth(.55, .9, Math.sin(t * .37 + b * 2.2) * .5 + .5) * .75; flap.push((Math.sin(w) * .62 + .12) * (1 - glide) + .14 * glide, (Math.sin(w - 1.05) * .55 - .10) * (1 - glide) - .06 * glide, Math.cos(w) * .22 * (1 - glide), 0);
    }
    return { m: new Float32Array(out), f: new Float32Array(flap) };
  }

  function updateLinks(dt, eye, q) {
    let dirty = false; const deep = q > 6.9 && q < 13, wake = smooth(10.95, 11.25, q);
    for (const l of links) {
      const old = l.q; if (deep) {
        const L = V.sub(l.world, X.lampP), d = V.len(L), c = V.dot(L, X.lampD) / d;
        if (d < 34 && V.dot(l.n, V.norm(V.sub(eye, l.world))) > 0) { if (c > .985) l.q += dt * 1.1 * (1 - d / 40); if (flash > .15 && c > .78) l.q += dt * 5 * flash; }
        if (l.q >= 1) l.held = true; l.q = clamp(l.q, 0, 1); l.q = Math.max(l.held ? .62 : 0, l.q * Math.exp(-dt * .22)); if (wake) l.q = Math.max(l.q, wake * (l.porch ? 1 : .9));
        if (l.porch && q > 10.3) l.q = Math.max(l.q, smooth(10.5, 10.95, q));
      } else if (q < 6.5) { l.q = 0; l.held = false; }
      if (Math.abs(l.q - old) > .002) dirty = true;
      if (l.held && !l.rang) { l.rang = true; Sound.link(l.id); } if (!l.held) l.rang = false;
    }
    if (dirty || !X.chargeInit) {
      const g = X.chargeG, sx = 190 / page.W, sy = 254 / page.H; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, 190, 254); g.globalCompositeOperation = 'lighter';
      for (const l of links) if (l.q > .004) for (const b of l.boxes) { const v = Math.round(l.q * 255); g.fillStyle = l.porch ? `rgb(0,${v},0)` : `rgb(${v},0,0)`; g.fillRect((b.x - 14) * sx, (b.y - 12) * sy, (b.w + 28) * sx, (b.h + 24) * sy); }
      gl.bindTexture(gl.TEXTURE_2D, X.charge.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, X.chargeC); X.chargeInit = true;
    }
    const live = links.concat(wake > 0 ? [{ world: X.gap, n: [0, 1, 0], q: wake * (.6 + .4 * Math.random()), w: 420, spark: true }] : []);
    const best = live.filter(l => l.q > .02 && deep).map(l => [(l.spark ? 9 : l.q) / (4 + V.len(V.sub(l.world, eye))), l]).sort((a, b) => b[0] - a[0]).slice(0, 6), gp = new Float32Array(24), gc = new Float32Array(18);
    best.forEach(([, l], i) => { gp.set([...V.add(l.world, V.mul(l.n, .7)), l.q * (.5 + l.w / 160)], i * 4); gc.set(l.porch ? [3.4, 1.55, .42] : l.spark ? [.35, .6, 1.4] : [.05, .15, .85], i * 3); }); X.gp = gp; X.gc = gc;
  }

  let envKey = '';
  function frame(q, t, dt) {
    const c = camera(q, t), eye = V.add(c.e, fly), asp = innerWidth / innerHeight, fov = FOV, deep = q > 6 && q < 12.35, amp = T.amp(q) * (calm.matches ? .6 : 1) + (q === 0 ? smooth(4, 9, idle) * .035 : 0);
    const flat = q === 0 && amp === 0 ? 1 : 1 - smooth(.10, .85, q), dawn = q > 11 ? 1 : 0;
    const surface = eye[1] > -230, proj = M.persp(fov, asp, .12, deep && !surface ? 420 : 4200), view = M.view(eye, c.f, c.up), vp = M.mul(proj, view), ivp = M.inv(vp);
    const sun = V.norm(dawn ? [-.30, .095, -1] : [-.42, .115, -1]);

    const signal = smooth(10.98, 11.3, q);
    // lamp: held a little above and right of the lens, aimed with the pointer
    const rt = V.norm(V.cross(c.f, c.up)), tan = Math.tan(fov / 2), aimD = V.norm(V.add(c.f, V.add(V.mul(rt, aimS[0] * tan * asp * .92), V.mul(c.up, aimS[1] * tan * .92))));
    const lampOn = smooth(5.95, 6.4, q) * (1 - smooth(10.55, 10.82, q)), lp = V.add(eye, V.add(V.mul(rt, 1.9), V.add(V.mul(c.up, 1.5), V.mul(c.f, .3)))); X.lampP = lp; const focus = V.add(eye, V.mul(aimD, 26)); X.lampD = V.norm(V.sub(focus, lp));
    const fl = flash, base = lampOn * T.lamp(q) * (1 - .25 * charge), whaleT = smooth(5.25, 5.5, q) * (1 - smooth(5.95, 6.2, q));
    const lc = V.mul(V.mix([2.7, 1.85, 1.12], [2.9, 3.3, 3.9], clamp(fl * 1.5)), base * (1 + .02 * Math.sin(t * 31) * Math.sin(t * 7)) + fl * (whaleT > 0 ? 2.2 : deep ? 1.05 * T.lamp(q) : q > 3.6 && q < 6.4 ? 1.8 : 0));
    const spread = clamp(fl * 1.6), ln = lerp(.955, .56, spread), lcone = [lerp(.835, .36, spread), ln];
    const lup = Math.abs(X.lampD[1]) > .95 ? [1, 0, 0] : [0, 1, 0], lvp = M.mul(M.persp(1.75, 1, .5, 90), M.view(lp, X.lampD, lup)), lampLit = lc[0] > .01;
    updateLinks(dt, eye, q);

    const surf = V.mul(dawn ? [1.5, 1.45, 1.3] : [.62, .72, .70], 1 + bolt * 2.5);
    const U = { uVP: vp, uCam: vp, uIVP: ivp, uEye: eye, uTime: t, uNoise: X.noise, uEnv: X.env.color, uSurf: surf, uLampPos: lp, uLampDir: X.lampD, uLampCol: lampLit ? lc : [0, 0, 0], uLampCone: lcone, uLampVP: lvp, uShadow: X.shadow.depth, uGlowP: X.gp, uGlowC: X.gc, uPulse: pulse, uSunDir: sun, uDawn: dawn, uStorm: 1, uBolt: bolt, uFlat: flat, uRes: [W, Hh], uDepthOnly: 0, uVolK: lerp(.0050, .0016, clamp(fl * 1.4)), uClear: lerp(1, .42, smooth(-200, -480, eye[1])), uFill: V.mul([.014, .040, .072], smooth(5.4, 6.4, q) * (1 + .5 * signal) * (1 - .72 * smooth(11.1, 11.8, q))) };

    if (surface) {
      const wt = t; X.ocean.step(wt, Math.min(dt, .1), amp); Object.assign(U, X.ocean.uniforms());
      const key = dawn + '|' + (flat < 1 ? Math.floor(t / 4) : 0); if (key !== envKey) { envKey = key; gl.disable(gl.DEPTH_TEST); G.bind(X.env); P.env.use(U); G.quad(); gl.bindTexture(gl.TEXTURE_2D, X.env.color.t); gl.generateMipmap(gl.TEXTURE_2D); }
    } else Object.assign(U, X.ocean.uniforms());

    // slabs
    const mats = new Float32Array(16 * SLABS.length), src = new Float32Array(4 * SLABS.length), raft = 1 - smooth(1.95, 2.5, q), bend = smooth(2.55, 3.4, q), age = smooth(6.95, 7.85, q), splash = smooth(2.5, 2.75, q) * (1 - smooth(3.3, 3.6, q)), bubbles = smooth(3.0, 3.3, q) * (1 - smooth(4.4, 5.3, q));
    const showWreck = q < 12.4; if (showWreck) SLABS.forEach((_, i) => { const [pp, qq] = q >= 7 ? [wreck.slabs[i].restP, wreck.slabs[i].restQ] : slabPose(i, q, t), m = M.mul(M.fromQT(qq, pp), M.fromQT([0, 0, 0, 1], V.mul(wreck.slabs[i].c, -1))); mats.set(m, i * 16); src.set([...pp, 0], i * 4); });
    Object.assign(U, { uSlab: mats, uRaft: raft, uBend: bend, uLift: T.lift(q), uPage: X.page, uMap: X.map, uCharge: X.charge, uPageSize: [page.W, page.H], uAge: age, uWet: smooth(.8, 2, q), uAbove: q < 2 ? 1 : 0 });
    const landed = smooth(6.55, 6.9, q);
    // Above water the page takes sky light; below, water light. Slabs straddle, so decide by height of the middle.
    U.uAbove = q < 3.7 ? 1 : 0;

    const life = deep && q > 6.95, metal = q > 5.9 && deep, grow = smooth(6.95, 7.95, q) * .97 + .04;
    // shadow map
    if (lampLit && (deep || whaleT > 0)) {
      G.bind(X.shadow); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE); const Z = { ...U, uCam: lvp };
      if (deep) { P.wreckZ.use(Z); drawPage(q); P.floorZ.use(Z); X.floor.draw(); }
      if (metal) { P.metalZ.use({ ...Z, uShift: [0, 0, 0] }); X.cables.forEach(c => c.m.draw()); X.ring.draw(); }
      if (life) { P.lifeZ.use({ ...Z, uGrow: grow, uSway: 1 }); drawLife(lvp, lp, 46, true); }
      if (whaleT > 0) { P.whaleZ.use({ ...Z, uModel: whaleM(q, t) }); X.whale.draw(); }
    }

    // opaque
    G.bind(R.scene); gl.clearColor(0, 0, 0, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
    if (eye[1] > -14 && flat < 1) { gl.disable(gl.DEPTH_TEST); P.sky.use(U); G.quad(); }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
    if (showWreck) { P.wreck.use(U); drawPage(q); }
    if (metal || q > 5.9 && deep) { P.floor.use(U); X.floor.draw(); }
    if (metal) { P.metal.use({ ...U, uShift: [0, 0, 0], uKind: 0, uSignal: signal, uRingTex: X.ringTex }); for (const c of X.cables) { P.metal.set({ uLen: c.len, uCut: c.cut }); c.m.draw(); } P.metal.set({ uKind: 1, uLen: X.ringLen, uSignal: .10 + signal }); X.ring.draw(); }
    if (life) { const A = [], B = []; PALETTE.forEach(([a, b]) => { A.push(...a); B.push(...b); }); P.life.use({ ...U, uGrow: grow, uWake: signal, uPalA: A, uPalB: B }); drawLife(vp, eye, 95, false); }
    const fishV = q > 3.7 && q < 12.9;
    if (fishV) { const fy = T.fall(Math.min(q, 6.5)); const d2 = q > 6.6; P.fish.use({ ...U, uGlyphs: X.glyphs, uVis: 1, uSchool: d2 ? [-8, -583, -26, 13, 30, -586, -22, 8, -6, -586, -58, 10, -34, -588, -40, 8] : [4, fy + 4, -6, 13, -16, -88, -14, 11, 14, -185, -8, 10, -4, -272, 2, 8] }); X.fish.draw(); }
    if (whaleT > 0) { P.whale.use({ ...U, uModel: whaleM(q, t), uVis: 1 }); X.whale.draw(); }

    // sea surface
    if (surface) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.scene.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.copy.f); gl.blitFramebuffer(0, 0, W, Hh, 0, 0, W, Hh, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      G.bind(R.scene); const churn = q < 6 ? smooth(2.45, 2.9, q) * (1 - smooth(3.4, 4.6, q)) : 0, bw = T.bow(q);
      P.ocean.use({ ...U, uCol: R.copy.color, uDep: R.copy.depth, uTile: X.tile, uCentre: [eye[0], eye[2]], uCalm: smooth(.5, 1.5, q), uFlat: q === 0 ? 1 : 1 - smooth(.10, .95, q), uChurn: [0, hinge0() - 2 + (q > 2.8 ? 3 : 0), lerp(12, 27, smooth(2.5, 3.2, q)), churn] }); X.grid.draw();
    }

    // light shafts
    const rays = q > 3 && !dawn ? smooth(3.0, 3.5, q) * (1 - smooth(5.2, 5.9, q)) : dawn && q > 12 ? smooth(12.2, 12.5, q) * (1 - smooth(12.95, 13.1, q)) : 0, doVol = flat <= 0 && eye[1] < 5 && (rays > 0 || lampLit);
    gl.disable(gl.DEPTH_TEST);
    G.bind(R.vol); if (doVol) { P.volume.use({ ...U, uDep: R.scene.depth, uSunW: V.norm(dawn ? [-.1, .9, -.35] : [-.3, .85, -.4]), uRays: rays }); G.quad(); } else { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    G.bind(R.lit); P.compose.use({ ...U, uCol: R.scene.color, uDep: R.scene.depth, uVol: R.vol.color, uVolRes: [R.vol.w, R.vol.h], uAbyss: smooth(-150, -420, eye[1]), uNearSurf: Math.abs(eye[1]) < 7 && flat <= 0 ? 1 : 0 }); G.quad();

    // things that glow or float, over the fogged picture
    G.bind(R.over); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    if (splash > 0) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const s2 = src.slice(), hz = hinge0(); SLABS.forEach((s, i) => { const y = src[i * 4 + 1]; s2.set([src[i * 4] * 1.1, .5, lerp(src[i * 4 + 2], hz, .5), splash * smooth(9, 1, Math.abs(y))], i * 4); }); P.bub.use({ ...U, uSrc: s2, uMode: 1 }); X.bub.draw(); gl.blendFunc(gl.ONE, gl.ONE); }
    if (bubbles > 0) { SLABS.forEach((s, i) => { src[i * 4 + 3] = bubbles * (eye[1] < 1 ? 1 : 0); }); P.bub.use({ ...U, uSrc: src, uMode: 0 }); X.bub.draw(); }
    const snow = smooth(3.4, 4.2, q) * (1 - smooth(12.7, 12.95, q)); if (snow > 0) { P.snow.use({ ...U, uFall: [t * .10, -t * .35, t * .06], uBox: 30, uLetters: smooth(3.6, 4.3, q) * lerp(.55, .12, smooth(6.4, 7.6, q)), uVis: snow }); X.snow.draw(); }
    if (q > 3.9 && q < 6.4) { P.jelly.use({ ...U, uVis: smooth(3.9, 4.6, q) * (1 - smooth(6, 6.4, q)) }); X.jelly.draw(); }
    const rise = smooth(10.98, 11.05, q) * lerp(.05, 1, clamp((q - 10.98) / .85));
    if (q > 10.98) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const b = birds(q, t); P.letter.use({ ...U, uBird: b.m, uFlap: b.f, uRise: rise, uGlyph: lerp(.155, .19, smooth(12.96, 13.12, q)), uInk: smooth(12.96, 13.12, q) }); X.letters.draw(); }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);

    // glow, grade, screen
    if (flat < 1) {
      R.bloom.forEach((b, i) => { const s = i ? R.bloom[i - 1] : R.lit; G.bind(b); P.down.use({ uCol: s.color, uPx: [1 / s.w, 1 / s.h], uFirst: i ? 0 : 1 }); G.quad(); });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = R.bloom.length - 1; i > 0; i--) { const s = R.bloom[i]; G.bind(R.bloom[i - 1]); P.up.use({ uCol: s.color, uPx: [1 / s.w, 1 / s.h] }); G.quad(); } gl.disable(gl.BLEND);
    }
    G.bind(R.ldr); P.grade.use({ uCol: R.lit.color, uBloom: R.bloom[0].color, uFlat: flat, uExposure: T.exposure(q), uBloomK: lerp(.10, .15, smooth(3.4, 5, q) * (1 - smooth(12.8, 13.1, q))), uVig: smooth(.3, 1.4, q) * (1 - .6 * smooth(12.9, 13.2, q)), uDark: 0, uRes: [W, Hh] }); G.quad();
    G.bind(null, canvas.width, canvas.height); P.final.use({ uCol: R.ldr.color, uPx: [1 / W, 1 / Hh], uGrain: .028, uTime: t, uFlat: flat }); G.quad();
    seen = eye[1];
  }

  const drawPage = q => q < 2.56 ? X.wreck.draw(wreck.whole.first, wreck.whole.count) : X.wreck.draw(0, wreck.whole.first);
  const whaleM = (q, t) => { const u = clamp((q - 5.25) / .9), x = lerp(-42, 60, u) + Math.sin(t * .1) * 2, y = -320 + Math.sin(t * .23) * 1.5 - (q - 5.6) * 215, z = 5; const s = 52; return M.mul(M.fromQT(Q.euler(0, 12 - u * 22, 3), [x, y, z]), new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1])); };

  // ---- words over the picture ----
  let lastBy = '', lastLog = -1, lastEnd = '';
  function words(q) {
    const e = seen; hud.classList.toggle('on', q > 1.25 || idle > 9); hud.classList.toggle('day', q > 13.05);
    const m = Math.round(3812 * Math.pow(clamp(-e / 592), 1.12)), s = q < .6 ? "scroll down. it's 3,812 m." : q >= 13.05 ? 'posted by turtledove at 23:52 | comments (1)' : e > -.5 ? 'posted by turtledove at 23:52 | comments (0)' : `posted by turtledove at ${m.toLocaleString('en-US')} m | comments (0)`;
    if (s !== lastBy) byline.textContent = lastBy = s;
    const n = q < 7.05 || q > 8.62 ? 0 : q < 8.2 ? 1 + Math.floor(clamp((q - 7.05) / .95) * (VISITS.length + .999)) : -2;
    if (n !== lastLog) {
      lastLog = n; const row = (a, b) => { const d = document.createElement('p'), x = document.createElement('span'), y = document.createElement('span'); x.textContent = a; y.textContent = b; d.append(x, y); return d; };
      const vis = v => `${v[1]} visit${v[1] > 1 ? 's' : ''}${v[2] ? ', ' + v[2] : ''}`;
      if (n === 0) log.replaceChildren(); else if (n === -2) log.replaceChildren(row('visitors', String(TOTAL).padStart(6, '0')), row('different visitors', '2'));
      else { const rows = VISITS.slice(0, n).map(v => row(v[0], vis(v))); if (n > VISITS.length) rows.push(row('today', '1 visit')); log.replaceChildren(...rows.slice(-7)); [...log.children].forEach((d, i, a) => { d.style.opacity = clamp(1 - (a.length - 1 - i) * .15, .12, 1); }); }
      const cnt = n === 0 && q < 7.05 ? (arrived ? TOTAL : 212) : n > 0 ? 212 + VISITS.slice(0, n).reduce((s, v) => s + v[1], 0) + (n > VISITS.length ? 1 : 0) : TOTAL; setCount(cnt);
    }
    const fin = q > 13.3 ? 'on' : ''; if (fin !== lastEnd) { lastEnd = fin; end.classList.toggle('on', !!fin); end.inert = !fin; if (fin) { arrived = true; const d = new Date(); let y = d.getFullYear() - SENT.getFullYear(); let a = new Date(SENT); a.setFullYear(SENT.getFullYear() + y); if (a > d) { y--; a.setFullYear(a.getFullYear() - 1); } const days = Math.floor((d - a) / 864e5), f = x => x.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + x.toTimeString().slice(0, 5); end.querySelector('[data-r]').textContent = f(d); end.querySelector('[data-t]').textContent = `${y} years, ${days} day${days === 1 ? '' : 's'}`; } document.title = fin ? 'turtledove (1)' : 'turtledove'; }
  }
  /** The counter on the wreck keeps counting. */
  let shown = 212, countDue = 0, arrived = false;
  function setCount(n) { if (n === shown) return; shown = n; if (n > 212) Sound.tick(); if (n === 212 || n === TOTAL) countDue = n; }
  function flushCount() {
    if (!countDue) return; const c = $('count'), r = page.layout.count, s = page.scale, x = Math.round(r.x * s), y = Math.round(r.y * s), w = Math.round(r.w * s), h = Math.round(r.h * s); drawCount(c, countDue); countDue = 0;
    const t = document.createElement('canvas'); t.width = w; t.height = h; const g = t.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, w, h); gl.bindTexture(gl.TEXTURE_2D, X.page.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, t); gl.generateMipmap(gl.TEXTURE_2D);
    const d = g.getImageData(0, 0, w, h), a = d.data; for (let i = 0; i < a.length; i += 4) { a[i] = 110 + a[i] * .5; a[i + 1] = a[i + 2] = 0; } g.putImageData(d, 0, 0); gl.bindTexture(gl.TEXTURE_2D, X.map.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, t); gl.generateMipmap(gl.TEXTURE_2D);
  }
  end.innerHTML = '<div><dl><dt>sent</dt><dd>14 March 2004, 23:52</dd><dt>received</dt><dd data-r></dd><dt>in transit</dt><dd data-t></dd></dl><a href="#blog">&lt;&lt; back</a></div>'; end.inert = true;

  // ---- input ----
  const setAim = e => { aim = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; cap.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; };
  addEventListener('pointermove', setAim, { passive: true });
  addEventListener('pointerdown', e => { if (e.button || e.target.closest('button,a')) return; setAim(e); if (p > .9) { holding = true; charge = Math.max(charge, .12); Sound.wake(); } });
  const release = () => { if (!holding) return; holding = false; discharge(charge); };
  addEventListener('pointerup', release); addEventListener('pointercancel', () => { holding = false; charge = 0; }); addEventListener('blur', () => { holding = false; charge = 0; });
  function discharge(c) { flash = Math.max(flash, .35 + c * .95); if (p < 3.3 || p > 13) { boltT = clock; if (!calm.matches) bolt = 1.2 * c + .4; } pulse = [...V.add(X.lampP, V.mul(X.lampD, 12)), 0]; charge = 0; Sound.discharge(c, seen); }
  addEventListener('keydown', e => { if (e.key === 'm' || e.key === 'M') toggle(); else if (e.key === ' ' && e.target === document.body && p > .9) { e.preventDefault(); holding = true; Sound.wake(); } stopAuto(e); });
  addEventListener('keyup', e => { if (e.key === ' ') release(); });
  const btn = $('sound'); const label = () => { btn.textContent = Sound.on ? 'sound is on' : 'sound is off'; }; const toggle = () => { Sound.toggle(); label(); }; btn.onclick = toggle; Sound.changed = label;
  // Every link on the page goes to the same place.
  blog.addEventListener('click', e => { if (e.target.closest('a')) { e.preventDefault(); auto = true; Sound.wake(); } });
  end.addEventListener('click', e => { if (e.target.closest('a')) { e.preventDefault(); auto = false; scrollTo(0, 0); p = target = 0; } });
  const stopAuto = e => { if (!e || e.type !== 'keydown' || /^(Arrow|Page|Home|End)/.test(e.key)) auto = false; };
  addEventListener('wheel', stopAuto, { passive: true }); addEventListener('touchstart', e => { if (!e.target.closest('a')) stopAuto(); }, { passive: true });
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (ready) { resize(); drewFlat = false; } }, 120); layoutBlog(); });
  const PACE = track([[0, .10], [.8, .16], [1.6, .13], [2.4, .11], [3.3, .12], [4.2, .16], [5.4, .11], [6.2, .14], [7, .085], [8, .09], [11, .08], [12, .10], [13, .07], [END, .05]]);

  function drawCap(c) { cap.classList.toggle('on', c > .02); if (c <= .02) return; const g = capG; g.clearRect(0, 0, 88, 88); g.lineWidth = 3; g.strokeStyle = 'rgba(243,239,224,.25)'; g.beginPath(); g.arc(44, 44, 36, 0, TAU); g.stroke(); g.strokeStyle = c >= 1 ? '#ee0000' : '#f3efe0'; g.beginPath(); g.arc(44, 44, 36, -Math.PI / 2, -Math.PI / 2 + TAU * c); g.stroke(); }
  const capC = document.createElement('canvas'); capC.width = capC.height = 88; capC.style.cssText = 'width:44px;height:44px;display:block'; cap.append(capC); const capG = capC.getContext('2d');

  // ---- loop ----
  function tick(ms) {
    requestAnimationFrame(tick); if (!ready || forced) return;
    const raw = (ms - last) / 1000; last = ms; if (raw <= 0) return; const dt = Math.min(raw, .1); clock += dt;
    if (auto) { const y = scrollY + PACE(p) * UNIT * dt * 1.0; autoY = Math.max(autoY || 0, scrollY); autoY += PACE(p) * UNIT * dt; if (Math.abs(autoY - scrollY) > 60) autoY = scrollY; scrollTo(0, autoY); if (p > END - .02) auto = false; } else autoY = 0;
    target = clamp(scrollY / UNIT, 0, END);
    // Follow the scrollbar, but never faster than something this heavy can sink.
    const lim = (target > p ? .62 : 1.5) * dt * (calm.matches ? 1.6 : 1), dp = (target - p) * (1 - Math.exp(-dt * 5)); p += clamp(dp, -lim, lim); if (Math.abs(target - p) < .0004) p = target;
    idle = p === 0 ? idle + dt : 0; fly = p < 12.9 ? [0, 0, 0] : V.add(fly, V.mul([.42, 0, -1], dt * 10 * smooth(13.0, 13.3, p)));
    aimS = aimS.map((v, i) => v + (aim[i] - v) * (1 - Math.exp(-dt * 5)));
    charge = holding ? Math.min(1, charge + dt * .62) : 0; flash *= Math.exp(-dt * 1.55); if (flash < .004) flash = 0; pulse[3] += dt * 24;
    const bt = clock - boltT; bolt = boltT && bt < 1.1 && !calm.matches ? Math.max(0, Math.exp(-bt * 5) * (.6 + .6 * Math.sin(bt * 47) * Math.sin(bt * 23 + 1))) : 0;
    if (p > 1.3 && p < 3.2 && clock > nextBolt) { nextBolt = clock + 7 + Math.random() * 9; boltT = clock; Sound.thunder(.35); }
    if (p > 5.42 && p < 5.75 && !whaleSeen) { whaleSeen = true; flash = Math.max(flash, 1); pulse = [...V.add(X.lampP, V.mul(X.lampD, 12)), 0]; Sound.whale(); } if (p < 5) whaleSeen = false;
    if (p > 2.63 && p < 3 && !cracked) { cracked = true; Sound.crack(); } if (p < 2.4) cracked = false;
    const hide = p > 0 || idle > 4; blog.style.opacity = hide ? 0 : 1; blog.classList.toggle('sunk', p > .3);
    if (!(p === 0 && idle < 4 && drewFlat)) { frame(p, clock, dt); drewFlat = p === 0 && idle < 4; }
    flushCount(); words(p); drawCap(charge); Sound.update(p, seen, charge, dt);
    // Trade resolution for frame rate, slowly, and only while things are moving.
    if (p > .05) { if (raw < .25) frameMs += (raw * 1000 - frameMs) * .04; if (ms - lastSize > 2500) { if (frameMs > 25 && rs > .64) { rs = Math.max(.64, rs - .12); resize(); frameMs = 20; } else if (frameMs < 17.4 && rs < 1) { rs = Math.min(1, rs + .08); resize(); } } } else if (rs < 1 && p === 0) { rs = 1; resize(); drewFlat = false; }
  }
  let autoY = 0, nextBolt = 0, whaleSeen = false, cracked = false, drewFlat = false;

  // If the GPU gives up, the weblog is still a weblog.
  const surrender = () => { ready = false; canvas.remove(); hud.remove(); document.body.style.height = ''; blog.style.opacity = 1; blog.classList.remove('sunk'); };
  canvas.addEventListener('webglcontextlost', surrender);
  build().then(() => { requestAnimationFrame(tick); document.documentElement.dataset.ready = '1'; }).catch(e => { console.error(e); surrender(); document.documentElement.dataset.ready = 'failed'; document.documentElement.dataset.error = String(e.message).slice(0, 3000); });

  // Draw one exact moment: __at(scroll / 1000, seconds). For looking at a frame without scrolling to it.
  window.__at = (q, t = 20, o = {}) => { forced = true; if (o.size) { canvas.width = o.size[0]; canvas.height = o.size[1]; } aimS = o.aim || [0, 0]; flash = o.flash || 0; pulse[3] = o.pulse ?? 1e4; bolt = o.bolt || 0; for (let i = 0; i < (o.warm ?? 6); i++) { frame(q, t - (5 - i) * .033, .033); } words(q); flushCount(); gl.finish(); return { eye: camera(q, t).e, err: gl.getError(), W, Hh }; };
})();
