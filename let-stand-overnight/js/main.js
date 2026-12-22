'use strict';
/* Puts it on the table: input, clock, camera, frame loop. */
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('view'), G = makeGL(canvas);
  if (!G) { document.body.classList.add('no-gl'); $('photo').remove(); return; }
  const { gl } = G;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- programs ---- */
  const P = {
    bake: G.program('bake', SH.fullVS, SH.bakeFS),
    scene: G.program('scene', SH.fullVS, SH.sceneFS),
    caustic: G.program('caustic', SH.causticVS, SH.causticFS),
    beam: G.program('beam', SH.beamVS, SH.beamFS),
    table: G.program('table', SH.fullVS, SH.tableFS),
    taa: G.program('taa', SH.fullVS, SH.taaFS),
    down: G.program('down', SH.fullVS, SH.downFS),
    up: G.program('up', SH.fullVS, SH.upFS),
    dof: G.program('dof', SH.fullVS, SH.dofFS),
    grade: G.program('grade', SH.fullVS, SH.gradeFS),
    copy: G.program('copy', SH.fullVS, SH.copyFS),
    print: G.program('print', SH.fullVS, SH.printFS),
  };

  /* ---- fixed resources ---- */
  const VOL = [320, 136, 320];
  const volTex = G.tex3D(VOL[0], VOL[2], VOL[1], gl.RG16F, gl.RG, gl.HALF_FLOAT);
  const idTex = G.tex3D(VOL[0], VOL[2], VOL[1], gl.R16UI, gl.RED_INTEGER, gl.UNSIGNED_SHORT, gl.NEAREST);
  const segTex = G.tex2D(SEG_ROW, 2, gl.RGBA32F, gl.RGBA, gl.FLOAT, segData, gl.NEAREST);
  const objTex = G.tex2D(OBJ_ROW, 3, gl.RGBA32F, gl.RGBA, gl.FLOAT, objData, gl.NEAREST);
  const carTex = G.tex2D(CAR_MAX, 3, gl.RGBA32F, gl.RGBA, gl.FLOAT, null, gl.NEAREST);
  const gridTex = G.tex3D(...CELLS, gl.RGBA16UI, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT, gl.NEAREST);
  const lightTex = G.tex3D(...LV, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
  let dispTex = G.tex3D(...SB, gl.RGBA16F, gl.RGBA, gl.FLOAT), dispPrev = G.tex3D(...SB, gl.RGBA16F, gl.RGBA, gl.FLOAT);
  const CAUS = 720, HALF = 3.3, GRID = 230;
  const caustic = G.target(CAUS, CAUS), sunMap = G.target(CAUS, CAUS), tableMap = G.target(CAUS >> 1, CAUS >> 1), beamMap = G.target(CAUS >> 1, CAUS >> 1);
  const gridIdx = gl.createBuffer(); let gridIdxN = 0;
  {
    const ix = new Uint32Array(GRID * GRID * 6);
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { const a = y * (GRID + 1) + x, b = a + GRID + 1; ix[gridIdxN++] = a; ix[gridIdxN++] = a + 1; ix[gridIdxN++] = b; ix[gridIdxN++] = a + 1; ix[gridIdxN++] = b + 1; ix[gridIdxN++] = b; }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
  }
  const bakeFbo = gl.createFramebuffer();
  let plateTex, doilyTex, roomTex, glowTex;

  /* ---- worlds ---- */
  const traffic = new Traffic(), grid = new CarGrid(), lights = new LightVolume(), body = new SoftBody(), sound = new Sound();

  /* ---- state ---- */
  const S = {
    hour: 16.9, clockHeld: false, open: 0, openTo: 0, ready: false,
    yaw: 0.42, pitch: 0.56, dist: 4.05, yawV: 0, pitchV: 0, distTo: 4.05,
    tool: 'tap', hover: null, ride: 0, rideTo: 0, rider: null,
    scoops: [], serve: null, scale: 0.56, out: 1, time: 0, frame: 0, spillN: 0, blob: 0,
  };

  const V = {
    add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]),
    norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    mix: (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)],
    mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  };

  /* ---- time of day ---- */
  const keys = (table, t) => { for (let i = 0; i < table.length - 1; i++) { const a = table[i], b = table[i + 1]; if (t <= b[0]) { const f = clamp((t - a[0]) / (b[0] - a[0]), 0, 1); return Array.isArray(a[1]) ? V.mix(a[1], b[1], f) : mix(a[1], b[1], f); } } return table[table.length - 1][1]; };
  const DENSITY = [[0, .10], [2.5, .035], [4.5, .06], [6, .35], [7.7, .95], [9.5, .55], [12, .5], [15, .62], [17, 1], [18.4, 1], [19.8, .62], [21.5, .38], [24, .10]];
  const SKY = [[0, [.012, .022, .05]], [4.8, [.02, .035, .08]], [6, [.75, .42, .36]], [7.5, [.75, .82, .86]], [12, [.80, .93, 1]], [16.5, [.92, .88, .76]], [18.6, [1.05, .52, .22]], [19.7, [.42, .20, .30]], [20.8, [.045, .055, .12]], [24, [.012, .022, .05]]];
  const AMB = [[0, [.010, .017, .030]], [4.8, [.014, .022, .036]], [6.3, [.20, .17, .17]], [8, [.30, .335, .335]], [12, [.34, .375, .37]], [16.5, [.36, .36, .32]], [18.6, [.24, .165, .125]], [19.7, [.085, .062, .085]], [20.8, [.020, .024, .042]], [24, [.010, .017, .030]]];
  const LAMP = [[0, 0], [18.3, 0], [18.9, .20], [20.6, .16], [21.2, 0], [24, 0]];
  function lighting(t) {
    const day = clamp((t - 5.6) / 14, 0, 1), el = (7 + 33 * Math.sin(Math.PI * day)) * Math.PI / 180;
    const sunUp = smooth(5.6, 6.6, t) * (1 - smooth(18.9, 19.7, t)), moon = clamp(smooth(20.4, 21.8, t) + 1 - smooth(3.8, 5.2, t), 0, 1);
    const az = moon > 0 && sunUp <= 0 ? -0.62 : mix(-0.95, -0.30, day), e = moon > 0 && sunUp <= 0 ? 0.62 : el;
    const warm = smooth(9, 30, el * 180 / Math.PI);
    const sunC = V.mul(V.mix([3.9, 1.55, .42], [2.6, 2.26, 1.76], warm), sunUp);
    const moonC = V.mul([.024, .042, .078], moon);
    return {
      sun: V.norm([Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)]),
      sunC: V.add(sunC, moonC), sky: keys(SKY, t), amb: keys(AMB, t), lamp: V.mul([1, .60, .27], keys(LAMP, t)),
      night: clamp(smooth(17.9, 20.2, t) + 1 - smooth(5.2, 6.8, t), 0, 1), density: keys(DENSITY, t),
      drowsy: clamp(smooth(19, 24, t) + 1 - smooth(1, 7.5, t), 0, 1) * 0.9,
    };
  }

  /* ---- screen ---- */
  let W = 0, H = 0, dpr = 1, RT = {};
  function allocate() {
    for (const k in RT) Array.isArray(RT[k]) ? RT[k].forEach(G.free) : G.free(RT[k]);
    const cw = Math.max(2, Math.round(W * S.scale)), ch = Math.max(2, Math.round(H * S.scale));
    RT = { cur: G.target(cw, ch), hist: [G.target(W, H), G.target(W, H)], dof: G.target(W >> 1, H >> 1), ldr: G.target(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE), bloom: [], bloomUp: [] };
    let w = W >> 1, h = H >> 1;
    for (let i = 0; i < 6 && Math.min(w, h) > 6; i++) { RT.bloom.push(G.target(w, h)); RT.bloomUp.push(G.target(w, h)); w >>= 1; h >>= 1; }
    gl.bindTexture(gl.TEXTURE_2D, RT.cur.tex); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    S.reset = true;
  }
  function rescale() {
    const cw = Math.max(2, Math.round(W * S.scale)), ch = Math.max(2, Math.round(H * S.scale));
    if (cw === RT.cur.w && ch === RT.cur.h) return;
    G.free(RT.cur); RT.cur = G.target(cw, ch);
    gl.bindTexture(gl.TEXTURE_2D, RT.cur.tex); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
  }
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2) * S.out;
    let w = innerWidth * dpr, h = innerHeight * dpr; const cap = Math.sqrt(3.3e6 / (w * h)); if (cap < 1) { w *= cap; h *= cap; }
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    if (w === W && h === H) return;
    W = w; H = h; canvas.width = W; canvas.height = H; allocate();
  }

  /* ---- baking the interior ---- */
  let slice = 0;
  function bake(n) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, bakeFbo); gl.viewport(0, 0, VOL[0], VOL[2]); gl.disable(gl.BLEND);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    G.use(P.bake, { uSeg: segTex, uObj: objTex, uSegN: segCount, uObjN: objects.length });
    for (let i = 0; i < n && slice < VOL[1]; i++, slice++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, volTex.tex, 0, slice);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, idTex.tex, 0, slice);
      G.set(P.bake, { uY: (slice + 0.5) / VOL[1] * EXT[1] }); G.tri();
    }
  }

  /* ---- camera ---- */
  const cam = { pos: [0, 1, 4], r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1], tan: [1, 1], shift: [0, 0], inside: 0, focus: 4 };
  let prevCam = null;
  const frameRect = { x: 0, y: 0, w: 1, h: 1 };
  const ride = { pos: [0, 0, 0], look: [0, 0, -1], init: false, yaw: 0, pitch: 0, idle: 9 };
  function orbitCam() {
    const cp = Math.cos(S.pitch), pos = [Math.sin(S.yaw) * cp * S.dist, 0.36 + Math.sin(S.pitch) * S.dist, Math.cos(S.yaw) * cp * S.dist];
    return { pos, target: [0, mix(0.20, 0.25, smooth(0, 1, S.open)), 0] };
  }
  function updateCamera(dt) {
    if (S.open >= 1) { S.dist += (S.distTo - S.dist) * (1 - Math.exp(-dt * 7)); if (ptr.mode !== 'orbit') { S.yaw += S.yawV * dt; S.pitch = clamp(S.pitch + S.pitchV * dt, 0.10, 1.32); } const f = Math.exp(-dt * 4.5); S.yawV *= f; S.pitchV *= f; }
    if (!reduced && (S.open < 1 || S.time - (S.touched || 0) > 25)) S.yaw += dt * 0.022;
    const o = orbitCam(); let pos = o.pos, look = V.norm(V.sub(o.target, o.pos)), tanY = Math.tan(15.5 * Math.PI / 180);
    const asp = frameRect.w / frameRect.h; tanY *= Math.max(1, 1.42 / asp);
    let focus = V.len(V.sub(pos, [0, .4, 0])) - 0.55;
    if (S.rideTo || S.ride > 0) {
      S.ride = clamp(S.ride + (S.rideTo ? 1 : -1) * dt / 2.6, 0, 1);
      const c = S.rider;
      if (c) {
        const up = [0, 1, 0], d = c.dir, want = V.add(V.add(c.pos, d, -0.098), up, 0.033), aim = V.norm(V.add(V.sub(V.add(c.pos, d, 0.16), want), up, 0.012));
        const disp = body.at(c.pos); const wp = V.add(want, disp);
        const k = ride.init ? 1 - Math.exp(-dt * 7) : 1; ride.init = true;
        ride.pos = V.mix(ride.pos, wp, Math.min(1, k * 1.6)); ride.look = V.norm(V.mix(ride.look, aim, k));
      }
      const e = S.ride * S.ride * (3 - 2 * S.ride);
      // dragging turns your head; let go and it drifts back to the road
      if (ptr.mode === 'ride') ride.idle = 0; else ride.idle += dt;
      if (ride.idle > 1.6) { const back = Math.exp(-dt * 1.4); ride.yaw *= back; ride.pitch *= back; }
      const cy = Math.cos(ride.yaw), sy = Math.sin(ride.yaw), lk = ride.look, ry = V.norm([lk[0] * cy - lk[2] * sy, lk[1] + ride.pitch, lk[0] * sy + lk[2] * cy]);
      pos = V.add(V.mix(o.pos, ride.pos, 1 - Math.pow(1 - e, 2.2)), [0, 1, 0], Math.sin(Math.PI * e) * 0.35); look = V.norm(V.mix(look, ry, smooth(.25, 1, e)));
      tanY = mix(tanY, Math.tan(27 * Math.PI / 180) * Math.max(1, 1.1 / asp), e); focus = mix(focus, 0.22, e);
      if (!S.rideTo && S.ride <= 0) { S.rider = null; traffic.rider = null; ride.init = false; }
    }
    const r = V.norm(V.cross(look, [0, 1, 0])), u = V.cross(r, look);
    cam.pos = pos; cam.f = look; cam.r = r; cam.u = u; cam.focus = focus;
    // the picture is composed for frameRect; the projection covers the whole canvas around it
    cam.tan = [tanY * asp * innerWidth / frameRect.w, tanY * innerHeight / frameRect.h];
    cam.shift = [(frameRect.x + frameRect.w / 2) / innerWidth * 2 - 1, 1 - (frameRect.y + frameRect.h / 2) / innerHeight * 2];
    const d = body.at(pos), q = V.sub(pos, d); cam.inside = pos[1] < 1.02 && pos[1] > 0 && jellyCut(q) < 0 ? 1 : 0;
  }
  function screenRay(x, y) {
    const nx = x / innerWidth * 2 - 1 - cam.shift[0], ny = 1 - y / innerHeight * 2 - cam.shift[1];
    return V.norm(V.add(V.add(cam.f, cam.r, nx * cam.tan[0]), cam.u, ny * cam.tan[1]));
  }
  const jellyCut = p => { let d = jelly(p[0], p[1], p[2]); for (const s of S.scoops) if (s.r > 0) d = Math.max(d, s.r - Math.hypot(p[0] - s.p[0], p[1] - s.p[1], p[2] - s.p[2])); return d; };
  function pick(x, y) {
    const rd = screenRay(x, y); let t = 0; const tmp = [0, 0, 0];
    for (let i = 0; i < 90; i++) {
      const p = V.add(cam.pos, rd, t), d = body.at(p, tmp), q = V.sub(p, d), j = jellyCut(q);
      if (j < 0.004) { const e = 0.01, n = V.norm([jellyCut(V.add(q, [e, 0, 0])) - jellyCut(V.add(q, [-e, 0, 0])), jellyCut(V.add(q, [0, e, 0])) - jellyCut(V.add(q, [0, -e, 0])), jellyCut(V.add(q, [0, 0, e])) - jellyCut(V.add(q, [0, 0, -e]))]); return { p: q, w: p, n, t }; }
      t += j * 0.9; if (t > 14 || p[1] < -0.1) return null;
    }
    return null;
  }

  /* ---- the spoon, and what it does ---- */
  const touch = matchMedia('(hover: none)').matches;
  const ptr = { x: 0, y: 0, over: false, mode: null, id: -1, px: 0, py: 0, hit: null, pinch: 0, all: new Map() };
  const REST = { p: [2.12, 0.016, -0.42], x: V.norm([0.22, 0, 1]), y: [0, 1, 0] };
  const sp = { p: REST.p.slice(), x: REST.x.slice(), y: REST.y.slice(), push: 0 };
  function moveSpoon(dt) {
    let want = REST, k = 7;
    const over = (n, gap, w, lean = 0.35) => {
      const h = V.norm(V.add(V.add(V.mul(cam.r, 0.85), cam.u, 0.50), cam.f, -0.42));
      const x = V.norm(V.add(V.add(h, n, -V.dot(h, n)), n, lean)), y = V.norm(V.add(n, x, -V.dot(n, x)));
      return { p: V.add(w, n, gap + 0.075), x, y };
    };
    const sv = S.serve;
    if (sv) {
      sv.t += dt; k = 16; const t = sv.t, n = sv.n;
      if (t < 0.34) want = over(n, mix(0.30, 0.0, t / 0.34), sv.w, 0.75);
      else if (t < 0.80) { const q = (t - 0.34) / 0.46; if (!sv.cut) { sv.cut = true; cut(sv); } want = over(V.norm(V.add(n, cam.r, mix(0.5, -0.7, q))), -0.10 - 0.12 * Math.sin(q * Math.PI), sv.w, 0.55); S.blob = smooth(0.35, 0.95, q); }
      else if (t < 1.55) { const q = smooth(0.80, 1.55, t); want = { p: V.add(V.add(V.mix(sv.w, cam.pos, 0.52 * q), [0, 1, 0], 0.32 * Math.sin(q * 2.2)), cam.r, 0.25 * q), x: V.norm(V.add(cam.r, cam.u, 0.35)), y: V.norm(V.add([0, 1, 0], cam.f, -0.25)) }; k = 9; }
      else if (t < 2.05) { want = { p: V.add(V.add(cam.pos, cam.f, -0.5), cam.u, -0.5), x: sp.x, y: sp.y }; k = 7; }
      else { S.serve = null; S.blob = 0; }
    } else if (ptr.mode === 'press' && ptr.hit) {
      const d = body.at(ptr.hit.p); want = over(ptr.hit.n, -0.055, V.add(ptr.hit.p, d)); k = 26;
    } else if (S.open >= 1 && !S.rideTo && S.ride < 0.02 && ptr.over && S.hover && !touch) want = over(S.hover.n, S.tool === 'scoop' ? 0.24 : 0.13, S.hover.w);
    const f = 1 - Math.exp(-dt * k);
    sp.p = V.mix(sp.p, want.p, f); sp.x = V.norm(V.mix(sp.x, want.x, f)); sp.y = V.mix(sp.y, want.y, f);
    sp.y = V.norm(V.add(sp.y, sp.x, -V.dot(sp.x, sp.y)));
    const z = V.cross(sp.x, sp.y);
    spoon.was = spoon.p; spoon.p = sp.p; spoon.m = [...sp.x, ...sp.y, ...z]; spoon.on = S.ride > 0.4 && !S.serve ? 0 : 1;
  }
  function startle(p, r, howLong) {
    let horns = 0;
    for (const L of traffic.lanes) for (const c of L.cars) if (Math.hypot(c.pos[0] - p[0], c.pos[1] - p[1], c.pos[2] - p[2]) < r) { c.scare = howLong * (0.4 + Math.random()); if (Math.random() < 0.22 && horns++ < 4) sound.horn(V.dot(V.sub(c.pos, cam.pos), cam.r)); }
  }
  function press(hit) {
    ptr.hit = hit; ptr.mode = 'press';
    body.poke(hit.p, V.mul(hit.n, -1), 8.5, 0.30);
    body.grab = { p: hit.p, r: 0.31, k: 2600, to: V.mul(hit.n, -0.075) };
    sound.plop(0.9, hit.w[0] * 0.6); startle(hit.p, 0.42, 1.1); hush();
  }
  function release() { if (body.grab) { const t = body.grab.to; body.poke(ptr.hit.p, V.norm(t), -V.len(t) * 18, 0.36); body.grab = null; sound.plop(0.45); } ptr.mode = null; ptr.hit = null; }
  function cut(sv) {
    const live = S.scoops.filter(s => !s.closing); if (live.length >= 7) live[0].closing = true;
    if (S.scoops.length >= 8) S.scoops.shift();
    S.scoops.push({ p: V.add(sv.p, sv.n, -0.055), r: 0, max: 0.235, age: 0, closing: false });
    body.poke(sv.p, V.norm(V.add(V.mul(sv.n, -1), cam.r, -0.8)), 7, 0.34); sound.scoop(); startle(sv.p, 0.5, 0.4);
  }

  /* ---- cars that drove off the edge ---- */
  const plateY = (x, z) => { const r = Math.hypot(x, z), R = 1.82 + 0.022 * Math.cos(16 * Math.atan2(z, x)); return r > R ? -0.05 : smooth(1.40, 1.73, r) * 0.075 + 0.012 * smooth(R - 0.05, R - 0.012, r); };
  const fallen = [];
  function tip(c) {
    const d = body.at(c.pos), f = c.dir.slice(), rt = V.norm([-f[2], 0, f[0]]);
    fallen.push({ p: V.add(V.add(c.pos, d), [0, 0.007, 0]), v: V.add(V.mul(f, Math.max(c.v, 0.08) * 1.5), [0, 0.05, 0]), r: rt, u: V.cross(rt, f), f, w: [(Math.random() - 0.5) * 5 + rt[0] * -3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 5 + rt[2] * -3], down: false, age: 0, lane: fallen.length % 3 });
    if (Math.random() < 0.5) sound.horn(c.pos[0], 0.8);
  }
  function rollCars(dt) {
    const inHole = p => S.scoops.some(s => s.r > 0.05 && Math.hypot(p[0] - s.p[0], p[1] - s.p[1], p[2] - s.p[2]) < s.r - 0.004);
    if (S.scoops.length) for (const L of traffic.lanes) for (let i = L.cars.length - 1; i >= 0; i--) {
      const c = L.cars[i]; if (c.scale < 0.6) { if (c.scale < 0.3 && inHole(c.pos)) c.dying = true; continue; }
      if (inHole(c.pos)) { if (fallen.length < 24) { L.cars.splice(i, 1); if (c === S.rider) leaveCar(); tip(c); } else { c.dying = true; } }
      else if (fallen.length >= 22 && inHole(V.add(c.pos, c.dir, 0.05))) c.scare = 0.3; // the ones behind finally notice
    }
    for (let i = fallen.length - 1; i >= 0; i--) {
      const c = fallen[i]; c.age += dt;
      if (!c.down) {
        c.v[1] -= 2.7 * dt; c.p = V.add(c.p, c.v, dt);
        const spin = (a) => V.norm(V.add(a, V.cross(c.w, a), dt)); c.f = spin(c.f); c.u = V.norm(V.add(spin(c.u), c.f, -V.dot(c.u, c.f))); c.r = V.cross(c.f, c.u);
        const j = jellyCut(V.sub(c.p, body.at(c.p)));
        if (j < 0.012) { const e = 0.01, g = V.norm([0, 1, 2].map(a => { const q = [0, 0, 0]; q[a] = e; return jellyCut(V.add(c.p, q)) - jellyCut(V.sub(c.p, q)); })); c.p = V.add(c.p, g, 0.012 - j); const vn = V.dot(c.v, g); if (vn < 0) c.v = V.add(V.mul(V.add(c.v, g, -1.35 * vn), 0.985), g, 0.02);
          // sitting in the bite: get back on the wheels and creep out over the edge
          const o = V.norm([c.p[0], 0, c.p[2]]), k = 1 - Math.exp(-dt * 4); c.v = V.add(c.v, o, dt * 0.55); c.w = V.mul(c.w, 1 - k); c.u = V.norm(V.mix(c.u, g, k)); c.f = V.norm(V.add(V.mix(c.f, o, k * 0.4), c.u, -V.dot(c.f, c.u))); c.r = V.cross(c.f, c.u); }
        const fl = plateY(c.p[0], c.p[2]) + 0.0072;
        if (c.p[1] < fl) { c.p[1] = fl; if (c.v[1] < -0.25) { sound.clink(Math.min(1, -c.v[1] * 0.6)); c.v[1] *= -0.32; c.w = V.mul(c.w, 0.5); } else { c.v[1] = 0; c.down = true; c.speed = Math.hypot(c.v[0], c.v[2]); } c.v[0] *= 0.7; c.v[2] *= 0.7; }
      } else { // right side up, headlights on, looking for the ramp
        const e = 0.012, d = jelly(c.p[0], 0.03, c.p[2]), gx = jelly(c.p[0] + e, 0.03, c.p[2]) - jelly(c.p[0] - e, 0.03, c.p[2]), gz = jelly(c.p[0], 0.03, c.p[2] + e) - jelly(c.p[0], 0.03, c.p[2] - e), gl = Math.hypot(gx, gz) || 1;
        const n = [gx / gl, 0, gz / gl], off = clamp((0.075 + c.lane * 0.05 - d) * 6, -1.2, 1.2), want = V.norm([n[2] + n[0] * off, 0, -n[0] + n[2] * off]);
        let v = 0.17; for (const o of fallen) if (o !== c && o.down) { const q = V.sub(o.p, c.p), ah = V.dot(q, c.f); if (ah > 0 && ah < 0.085 && V.len(V.sub(q, V.mul(c.f, ah))) < 0.03) v = Math.min(v, Math.max(0, (ah - 0.052) * 4)); }
        const up = [0, 1, 0], settle = 1 - Math.exp(-dt * 5); c.speed += clamp((c.age < 1.6 ? 0 : v) - c.speed, -0.6 * dt, 0.12 * dt);
        c.u = V.norm(V.mix(V.dot(c.u, up) < -0.95 ? V.add(c.u, c.r, 0.3) : c.u, up, settle)); const turn = 1 - Math.exp(-dt * (0.4 + c.speed * 16)); let f = V.mix(c.f, want, turn); f = V.norm([f[0], f[1] * (1 - settle), f[2]]);
        c.r = V.norm(V.cross(f, c.u)); c.f = V.cross(c.u, c.r); c.p = V.add(c.p, [c.f[0], 0, c.f[2]], c.speed * dt); c.p[1] = plateY(c.p[0], c.p[2]) + 0.0072;
        const behind = V.dot(c.p, [cam.f[0], 0, cam.f[2]]) > 0.95; if (c.age > 38 && (behind || S.ride > 0.9)) { fallen.splice(i, 1); continue; }
      }
    }
    for (let i = 0; i < fallen.length; i++) for (let j = 0; j < i; j++) { const a = fallen[i], b = fallen[j], d = V.sub(a.p, b.p), l = V.len(d); if (l < 0.036 && l > 1e-5) { const q = V.mul(d, (0.036 - l) / l * 0.25); if (a.down) q[1] = 0; a.p = V.add(a.p, q); b.p = V.add(b.p, q, -1); } }
    S.spillN = Math.min(24, fallen.length);
    fallen.slice(0, 24).forEach((c, i) => { spillP.set([...c.p, 1], i * 4); spillM.set([...c.r, ...c.u, ...c.f], i * 9); });
    for (let i = S.scoops.length - 1; i >= 0; i--) { const s = S.scoops[i]; s.age += dt; if (s.age > 26) s.closing = true; s.r = s.closing ? s.r - dt * 0.028 : Math.min(s.max, s.r + dt * 0.55); if (s.closing && s.r <= 0) S.scoops.splice(i, 1); }
  }

  /* ---- riding along ---- */
  let thoughtTimer = 0;
  function boardCar() {
    const inCars = traffic.lanes.flatMap(L => L.cars.map(c => c)).filter(c => c.scale === 1 && !c.dying && c !== S.rider);
    if (!inCars.length) return;
    // prefer somebody with a view: a car on the outside road or the lower interchange with room ahead
    const c = inCars.map(c => [c, Math.random() + (c.lane.ri < 2 ? 0.8 : 0) + Math.min(c.v * 4, 0.8)]).sort((a, b) => b[1] - a[1])[0][0];
    S.rider = traffic.rider = c; S.rideTo = 1; ride.init = S.ride > 0.5; ride.yaw = ride.pitch = 0; thoughtTimer = 2.4; say(null); syncButtons();
  }
  function leaveCar() { S.rideTo = 0; say(null); hush(); syncButtons(); }
  let deck = [];
  function say(line) {
    const el = $('thought'); if (!line) { el.classList.remove('on'); return; }
    el.querySelector('blockquote').textContent = line[2]; el.querySelector('figcaption').textContent = `${line[0]}, ${line[1]}`; el.classList.add('on');
  }
  function thinkAloud(dt) {
    if (!S.rideTo || S.ride < 1) return;
    thoughtTimer -= dt; if (thoughtTimer > 0) return;
    if ($('thought').classList.contains('on')) { say(null); thoughtTimer = 2.2; return; }
    const pool = S.L.night > 0.8 ? DRIVERS_NIGHT : DRIVERS; if (!S.line) { S.line = pool[Math.floor(Math.random() * pool.length)]; }
    deck = deck.filter(l => pool.includes(l) && l !== S.line); if (!deck.length) deck = pool.filter(l => l !== S.line).sort(() => Math.random() - 0.5);
    S.line = deck.pop(); say(S.line); thoughtTimer = 7.5;
  }

  /* ---- hands ---- */
  let hintTimer = 0; const told = new Set(), hush = () => $('hint').classList.add('off');
  function tell(text, secs) { if (told.has(text)) return; told.add(text); $('hint').textContent = text; $('hint').classList.remove('off'); hintTimer = secs; }
  function grabTo(x, y) {
    const h = ptr.hit; if (!h || !body.grab) return;
    const rd = screenRay(x, y), t = V.dot(V.sub(h.w, cam.pos), cam.f) / V.dot(rd, cam.f); let d = V.sub(V.add(cam.pos, rd, t), h.w);
    const l = V.len(d), m = 0.30 * Math.tanh(l / 0.42); d = V.mul(d, l > 1e-4 ? m / l : 0); d = V.add(d, h.n, -0.05);
    if (h.p[1] + d[1] < 0.03) d[1] = 0.03 - h.p[1]; body.grab.to = d;
  }
  canvas.addEventListener('pointerdown', e => {
    if (S.open < 1) return; canvas.setPointerCapture(e.pointerId); ptr.all.set(e.pointerId, [e.clientX, e.clientY]); ptr.x = ptr.px = e.clientX; ptr.y = ptr.py = e.clientY; ptr.over = true;
    if (ptr.all.size === 2) { release(); const [a, b] = [...ptr.all.values()]; ptr.pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); ptr.mode = 'pinch'; return; }
    if (S.rideTo || S.ride > 0) { ptr.mode = 'ride'; return; }
    const hit = e.button === 0 ? pick(e.clientX, e.clientY) : null;
    if (hit && S.tool === 'scoop') { if (!S.serve) { S.serve = { ...hit, t: 0, cut: false }; hush(); } ptr.mode = 'serve'; }
    else if (hit) press(hit);
    else { ptr.mode = 'orbit'; canvas.classList.add('turning'); hush(); }
  });
  canvas.addEventListener('pointermove', e => {
    ptr.over = true; ptr.x = e.clientX; ptr.y = e.clientY; if (ptr.all.has(e.pointerId)) ptr.all.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.mode === 'pinch' && ptr.all.size === 2) { const [a, b] = [...ptr.all.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); S.distTo = clamp(S.distTo * ptr.pinch / d, 1.9, 7); ptr.pinch = d; }
    else if (ptr.mode === 'orbit') { const k = 4.2 / innerHeight; S.yawV = -(e.clientX - ptr.px) * k * 14; S.pitchV = (e.clientY - ptr.py) * k * 10; S.yaw += S.yawV / 60 * 1.6; S.pitch = clamp(S.pitch + S.pitchV / 60 * 1.6, 0.10, 1.32); }
    else if (ptr.mode === 'press') grabTo(e.clientX, e.clientY);
    else if (ptr.mode === 'ride') { const k = 3.2 / innerHeight; ride.yaw = clamp(ride.yaw - (e.clientX - ptr.px) * k, -2.8, 2.8); ride.pitch = clamp(ride.pitch + (e.clientY - ptr.py) * k, -0.5, 1.4); }
    ptr.px = e.clientX; ptr.py = e.clientY;
  });
  const lift = e => { ptr.all.delete(e.pointerId); if (ptr.mode === 'press') release(); ptr.mode = null; canvas.classList.remove('turning'); if (e.pointerType === 'touch') { ptr.over = false; S.hover = null; } };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('pointerleave', () => { if (!ptr.mode) { ptr.over = false; S.hover = null; } });
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (S.open >= 1) S.distTo = clamp(S.distTo * Math.exp(e.deltaY * 0.0011), 1.9, 7); }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  /* ---- signs ---- */
  function syncButtons() {
    $('bSpoon').setAttribute('aria-pressed', S.tool === 'scoop'); $('bRide').setAttribute('aria-pressed', !!S.rideTo); $('bRide').textContent = S.rideTo ? 'Get out' : 'Ride along'; $('bSound').setAttribute('aria-pressed', sound.on);
    $('bSpoon').disabled = !!S.rideTo; $('bSpoon').style.opacity = S.rideTo ? 0.45 : 1;
  }
  const spoonful = () => { if (S.rideTo) return; S.tool = S.tool === 'scoop' ? 'tap' : 'scoop'; if (S.tool === 'scoop') { sound.ting(undefined, 0.6); tell('Pick a spot. Cutting a road is allowed.', 9); } else hush(); syncButtons(); };
  const rideToggle = () => { hush(); if (S.rideTo) leaveCar(); else { S.tool = 'tap'; boardCar(); tell('Drag to look out of the window.', 9); } };
  const soundToggle = () => { sound.toggle(!sound.on); syncButtons(); };
  function unmold() {
    if (!S.ready || S.openTo) return; S.openTo = 1; document.body.classList.add('open'); $('hud').inert = false; $('page').inert = true;
    sound.start(); body.poke([0, 0.85, 0], [0.35, -1, 0.2], 9, 0.6); sound.plop(1); tell('Press the jelly. Drag the table.', 16); canvas.focus({ preventScroll: true });
  }
  function shut() { if (!S.openTo) return; if (S.rideTo) leaveCar(); S.tool = 'tap'; syncButtons(); hush(); sound.level(false); S.openTo = 0; S.shutting = true; document.body.classList.remove('open', 'gone'); $('hud').inert = true; $('page').inert = false; $('unmold').focus({ preventScroll: true }); }
  $('unmold').onclick = $('photo').onclick = unmold; $('bSpoon').onclick = spoonful; $('bRide').onclick = rideToggle; $('bSound').onclick = soundToggle; $('bBack').onclick = shut;
  const hourEl = $('hour'); hourEl.addEventListener('pointerdown', () => { S.clockHeld = true; }); hourEl.addEventListener('input', () => { S.hour = +hourEl.value % 24; });
  for (const ev of ['pointerup', 'pointercancel', 'change', 'blur']) hourEl.addEventListener(ev, () => { S.clockHeld = false; });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || S.openTo < 1) return; const onRange = document.activeElement === hourEl;
    const k = e.key; if (k === 'Escape') { if (S.rideTo) leaveCar(); else if (S.tool === 'scoop') spoonful(); else shut(); return; }
    if (onRange) return;
    if (k === 'ArrowLeft') S.yawV = -1.6; else if (k === 'ArrowRight') S.yawV = 1.6; else if (k === 'ArrowUp') S.pitchV = 1.1; else if (k === 'ArrowDown') S.pitchV = -1.1;
    else if (k === '+' || k === '=') S.distTo = clamp(S.distTo * 0.88, 1.9, 7); else if (k === '-') S.distTo = clamp(S.distTo * 1.14, 1.9, 7);
    else if (k === 'r') rideToggle(); else if (k === 's') spoonful(); else if (k === 'm') soundToggle();
    else if (k === ' ' && document.activeElement === canvas) { e.preventDefault(); const a = Math.random() * TAU; body.poke([Math.cos(a) * 0.5, 0.4, Math.sin(a) * 0.5], [-Math.cos(a), -0.4, -Math.sin(a)], 7, 0.4); sound.plop(0.9); startle([Math.cos(a) * 0.5, 0.2, Math.sin(a) * 0.5], 0.5, 1); hush(); }
  });
  document.addEventListener('visibilitychange', () => { if (sound.ctx) document.hidden ? sound.ctx.suspend() : sound.ctx.resume(); });
  let shownTime = '';
  function hud(dt) {
    const m = Math.floor(S.hour * 60), h = Math.floor(m / 60) % 24, txt = `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
    if (txt !== shownTime) { shownTime = txt; $('time').textContent = txt; if (!S.clockHeld) hourEl.value = S.hour; hourEl.setAttribute('aria-valuetext', txt); }
    if (hintTimer > 0 && (hintTimer -= dt) <= 0) hush();
    thinkAloud(dt);
  }

  /* ---- frame ---- */
  const HAL = Array.from({ length: 16 }, (_, i) => { const h = b => { let f = 1, r = 0, n = i + 1; while (n) { f /= b; r += f * (n % b); n = Math.floor(n / b); } return r - 0.5; }; return [h(2), h(3)]; });
  const K = { abs: [0.07, 0.80, 1.45], scat: [1, .56, .30], ior: 1.24, glow: 1.5 };
  const spoon = { p: [2.2, 0, .5], m: [1, 0, 0, 0, 1, 0, 0, 0, 1], was: [2.2, 0, .5], on: 1 };
  const spillP = new Float32Array(24 * 4), spillM = new Float32Array(24 * 9), scoopU = new Float32Array(8 * 4);

  const PAD = 48; // render a little past the hole so blur has something to eat
  function draw(L) {
    const t = S.time, f = S.frame;
    const jit = HAL[f % 16], still = body.max < 2e-4 ? 1 : 0;
    let n = 0; for (const s of S.scoops) if (s.r > 0.001 && n < 8) scoopU.set([...s.p, s.r], n++ * 4);
    const common = { uVol: volTex, uDisp: dispTex, uStill: still, uScoop: scoopU, uScoopN: n, uIor: K.ior, uEta: K.ior, uLight: lightTex, uSun: L.sun, uAbs: K.abs, uGlow: K.glow * mix(1, 0.42, S.ride), uAura: V.mul([.085, .042, .018], L.night * (0.25 + L.density) * mix(1, 0.6, S.ride)), uHalf: HALF, uCars: carTex };

    // light on the table: shadow, spill and sunlight through the jelly only change quickly while it wobbles
    gl.disable(gl.BLEND);
    if (!still || S.scoops.length || f % 4 === 0 || S.reset) {
      G.bind(tableMap); G.use(P.table, { ...common, uSpill: L.night > 0.02 ? 0.55 : 0, uSeed: 0 }); G.tri();
      G.bind(sunMap); G.use(P.copy, { uT: tableMap, uBlur: 0 }); G.tri();
      if (V.len(L.sunC) > 0.02) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        const u = V.norm(V.cross([0, 1, 0], L.sun)), v = V.cross(L.sun, u);
        G.use(P.caustic, { ...common, uGrid: GRID, uAxisU: u, uAxisV: v, uPx: 2 * HALF / CAUS, uGain: L.sunC });
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIdx); gl.drawElements(gl.TRIANGLES, gridIdxN, gl.UNSIGNED_INT, 0); gl.disable(gl.BLEND);
      }
    }
    const beams = L.night > 0.03;
    if (beams) {
      G.bind(beamMap); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      G.use(P.beam, { ...common, uCarN: traffic.count - 1, uGain: L.night * 0.55 * Math.min(1, traffic.count / 220), uRes: 40 }); gl.drawArrays(gl.POINTS, 0, 26000); gl.disable(gl.BLEND);
    }
    G.bind(caustic); G.use(P.copy, { uT: sunMap, uBlur: 1.1 }); G.tri();
    if (beams) { gl.enable(gl.BLEND); G.use(P.copy, { uT: beamMap, uBlur: 1 }); G.tri(); }
    gl.disable(gl.BLEND);

    // the picture
    G.bind(RT.cur);
    const sc = S.open < 1;
    if (sc) { gl.enable(gl.SCISSOR_TEST); const k = RT.cur.w / innerWidth, q = RT.cur.h / innerHeight; gl.scissor(Math.floor(frameRect.x * k) - PAD, Math.floor((innerHeight - frameRect.y - frameRect.h) * q) - PAD, Math.ceil(frameRect.w * k) + 2 * PAD, Math.ceil(frameRect.h * q) + 2 * PAD); }
    G.use(P.scene, { ...common, uId: idTex, uGridT: gridTex, uSeg: segTex, uObj: objTex, uCaustic: caustic, uPlate: plateTex, uDoily: doilyTex, uRoom: roomTex, uRoomGlow: glowTex,
      uCam: cam.pos, uRight: cam.r, uUp: cam.u, uFwd: cam.f, uTan: cam.tan, uShift: cam.shift, uJit: jit, uRes: [RT.cur.w, RT.cur.h], uFrame: f % 64, uTime: t,
      uSunC: L.sunC, uSkyC: L.sky, uAmb: L.amb, uLampC: L.lamp, uScat: K.scat, uNight: L.night, uInside: cam.inside,
      uSpoonP: spoon.p, uSpoonM: spoon.m, uSpoonOn: spoon.on, uBlob: S.blob, uSpill: spillP, uSpillM: spillM, uSpillN: S.spillN || 0, uMovie: 0.1 + L.night * 1.5 });
    G.tri();

    // temporal accumulation at full resolution
    const h0 = RT.hist[f & 1], h1 = RT.hist[1 - (f & 1)], pc = prevCam || cam;
    if (sc) { const k = W / innerWidth, q = H / innerHeight; gl.scissor(Math.floor(frameRect.x * k) - PAD, Math.floor((innerHeight - frameRect.y - frameRect.h) * q) - PAD, Math.ceil(frameRect.w * k) + 2 * PAD, Math.ceil(frameRect.h * q) + 2 * PAD); }
    G.bind(h1);
    G.use(P.taa, { ...common, uDispP: dispPrev, uSpoonP: spoon.p, uSpoonX: spoon.m.slice(0, 3), uSpoonV: V.sub(spoon.p, spoon.was), uCur: RT.cur, uHist: h0, uRes: [W, H], uCurRes: [RT.cur.w, RT.cur.h], uJit: jit, uCam: cam.pos, uRight: cam.r, uUp: cam.u, uFwd: cam.f, uTan: cam.tan, uShift: cam.shift,
      uPCam: pc.pos, uPRight: pc.r, uPUp: pc.u, uPFwd: pc.f, uPTan: pc.tan, uPShift: pc.shift, uReset: S.reset || !prevCam ? 1 : 0, uMotion: prevCam ? clamp(V.len(V.sub(cam.pos, prevCam.pos)) * 300 + V.len(V.sub(cam.f, prevCam.f)) * 60, 0, 1) : 1 });
    G.tri(); gl.disable(gl.SCISSOR_TEST); S.reset = false;
    prevCam = { pos: cam.pos, r: cam.r, u: cam.u, f: cam.f, tan: cam.tan, shift: cam.shift };

    // bloom
    let src = h1;
    RT.bloom.forEach((b, i) => { G.bind(b); G.use(P.down, { uT: src, uFirst: i ? 0 : 1 }); G.tri(); src = b; });
    let up = RT.bloom[RT.bloom.length - 1];
    for (let i = RT.bloom.length - 2; i >= 0; i--) { G.bind(RT.bloomUp[i]); G.use(P.up, { uT: up, uB: RT.bloom[i], uW: 0.92 }); G.tri(); up = RT.bloomUp[i]; }
    // depth of field
    const fh = frameRect.h / innerHeight * H, maxR = Math.min(26, fh * 0.0125);
    G.bind(RT.dof); G.use(P.dof, { uT: h1, uFocus: cam.focus, uAper: mix(1.25, .35, S.ride), uMax: maxR, uRes: [RT.dof.w, RT.dof.h] }); G.tri();
    G.bind(RT.ldr); G.use(P.grade, { uT: h1, uDof: RT.dof, uBloom: up, uExp: mix(1.05, 1.95, L.night), uNight: L.night, uAsp: W / H, uFade: 1 }); G.tri();
    G.bind(null, W, H); G.use(P.print, { uT: RT.ldr, uRes: [W, H], uPrint: reduced ? (S.open < 1 ? 1 - S.open : 0) : 1 - smooth(0.12, 0.92, S.open), uTime: t, uDpr: W / innerWidth }); G.tri();
  }

  /* ---- simulation tick ---- */
  function simulate(dt, L) {
    traffic.step(dt, L.density, L.drowsy);
    body.step(dt);
    grid.clear(); lights.begin(L.night);
    const hl = L.night, D = lights.data;
    traffic.pack((n, p, d, sc, brake, on) => {
      grid.add(n, p, d);
      if (!on) return;
      const h = hl * sc * 0.72;
      if (h > 0.02) lights.splat(D, p[0] + d[0] * 0.056, p[1] + 0.008, p[2] + d[2] * 0.056, h * 1.25, h * 0.80, h * 0.34, 0.082);
      const r = (hl * 0.32 + brake * mix(0.2, 0.75, hl)) * sc;
      if (r > 0.02) lights.splat(D, p[0] - d[0] * 0.034, p[1] + 0.012, p[2] - d[2] * 0.034, r, r * 0.05, r * 0.015, 0.05);
    });
    G.upload2D(carTex, traffic.data); G.upload3D(gridTex, grid.data); G.upload3D(lightTex, lights.encode()); [dispTex, dispPrev] = [dispPrev, dispTex]; G.upload3D(dispTex, body.out);
  }

  function layout() {
    // Growing the hole to the edges of the window is what turns the page.
    const e = S.open * S.open * (3 - 2 * S.open), ph = $('photo'), tall = innerWidth <= innerHeight, hole = tall ? [innerWidth, innerHeight * 0.43] : [innerWidth * 0.54, innerHeight];
    const w = mix(hole[0], innerWidth, e), h = mix(hole[1], innerHeight, e);
    frameRect.x = 0; frameRect.y = 0; frameRect.w = w; frameRect.h = h;
    if (e !== S.laid) { S.laid = e; ph.style.width = e ? w + 'px' : ''; ph.style.height = e ? h + 'px' : ''; const q = 100 * e; $('recipe').style.transform = e ? (tall ? `translateY(${w ? h - hole[1] : 0}px)` : `translateX(${w - hole[0]}px)`) : ''; }
  }

  /* Resolution follows the GPU: time the frame, aim for 12 ms (9 if the display is still dropping frames), change in small steps. */
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), queries = []; let gpu = 0, settleT = 0, pace = 16, over = 0;
  function measure(now, dt, run) {
    let q = null; if (timer && queries.length < 4) { q = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); }
    run(); if (q) { gl.endQuery(timer.TIME_ELAPSED_EXT); queries.push(q); }
    while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) { const d = queries.shift(), ms = gl.getQueryParameter(d, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(d); if (!gl.getParameter(timer.GPU_DISJOINT_EXT) && ms > 0.1) gpu += (Math.min(ms, 80) - gpu) * 0.15; }
    if (!timer) gpu += ((dt > 0.0195 ? dt * 1000 : 10.5) - gpu) * 0.06;
    pace += (dt * 1000 - pace) * 0.04;
    if (now - settleT > 700 && gpu > 0) {
      settleT = now; const aim = pace > 18.6 ? 9 : 12, want = clamp(S.scale * Math.sqrt(aim / gpu), 0.42, 1), next = Math.round(mix(S.scale, want, 0.6) * 25) / 25;
      if (Math.abs(next - S.scale) > 0.03) { S.scale = next; rescale(); }
      over = S.scale <= 0.46 && gpu > aim * 1.3 ? over + 1 : 0;
      if (over > 3 && S.out > 0.6) { S.out *= 0.82; over = 0; resize(); } // still too slow: shrink the canvas itself
    }
  }

  let last = 0;
  function tick(now) {
    const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now;
    measure(now, dt, () => frame(dt));
    requestAnimationFrame(tick);
  }
  function frame(dt) {
    S.time += dt; S.frame++;
    if (!S.clockHeld) S.hour = (S.hour + dt * (S.open > 0.5 ? 0.055 : 0.02)) % 24;
    S.open = clamp(S.open + Math.sign(S.openTo - S.open) * dt / 1.9, Math.min(S.open, S.openTo), Math.max(S.open, S.openTo));
    layout();
    const L = lighting(S.hour); S.L = L;
    if (ptr.mode || S.tool === 'scoop' || S.serve) S.touched = S.time;
    simulate(dt, L); rollCars(dt); updateCamera(dt);
    if (ptr.over && S.open >= 1 && !ptr.mode && !S.rideTo) S.hover = pick(ptr.x, ptr.y);
    canvas.classList.toggle('spoon', !!S.hover && ptr.over && !touch && !S.rideTo && S.ride === 0);
    if (S.shutting) { S.dist += (4.05 - S.dist) * dt * 3; S.distTo = S.dist; S.pitch += (0.56 - S.pitch) * dt * 3; if (S.open <= 0) S.shutting = false; }
    document.body.classList.toggle('gone', S.open >= 1);
    moveSpoon(dt); draw(L); hud(dt);
    let v = 0, n = 0; for (const l of traffic.lanes) for (const c of l.cars) { v += c.v; n++; }
    sound.update({ sway: body.sway[0] * 2 + body.sway[1] * 3 + body.sway[2] * 2, energy: body.energy, night: L.night, density: L.density, speed: n ? v / n : 0, ride: S.ride, cars: n });
  }

  canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => location.reload());

  /* ---- start ---- */
  const chan = new MessageChannel(); // yields without the timer clamp
  const breathe = () => new Promise(r => { chan.port1.onmessage = () => r(); chan.port2.postMessage(0); });
  async function start() {
    resize(); addEventListener('resize', resize);
    await document.fonts.load('italic 700 20px Besley').catch(() => {});
    plateTex = G.fromCanvas(paintPlate()); doilyTex = G.fromCanvas(paintDoily(), { srgb: false });
    const rm = paintRoom(); roomTex = G.fromCanvas(rm.albedo, { wrap: gl.REPEAT }); glowTex = G.fromCanvas(rm.glow, { srgb: false, wrap: gl.REPEAT });
    traffic.fill(lighting(S.hour).density);
    const list = Object.values(P);
    while (!list.every(p => p.ready())) await new Promise(r => setTimeout(r, 30));
    list.forEach(p => p.finish());
    while (slice < VOL[1]) { bake(4); gl.finish(); $('setting').style.strokeDasharray = `${30 + 70 * slice / VOL[1]} 100`; await breathe(); }
    $('setting').style.strokeDasharray = '';
    for (let i = 0; i < 240; i++) traffic.step(1 / 60, lighting(S.hour).density, 0);
    S.ready = true; document.body.classList.add('ready'); $('unmold').disabled = false; $('unmoldText').textContent = 'Unmold';
    last = performance.now(); requestAnimationFrame(tick);
  }
  start().catch(e => { console.error(e); document.body.classList.add('no-gl'); });
})();
