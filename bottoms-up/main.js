(() => {
  const canvas = document.getElementById('c');
  const g = BU.gl(canvas);
  if (!g) { document.body.classList.add('nogl'); return; }
  const { gl } = g, menu = BU.menu;
  const crystals = BU.crystals(g), bar = BU.bar(g), micro = BU.micro(g), regular = BU.regular(g);
  const { mulberry } = BU.paint;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // One round is depth n..n+1: look at the bar, dive into the glass, fall through the crystals, meet the regular,
  // enter the bar in its sunglasses. Every other bar is a reflection, so it is the wrong way round.
  const U_BAR = 0.34, POOL_Y = 0.30, POOL_R = (0.537 + 0.132 * 0.30) * 0.985;
  const LENS_Z = -10, FACE = 0.55, LAYER_Z = [0, -1.1, -2.2, -3.3, -4.4, -5.5, -11.6, -13.6], TILE = 2.1;

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // ---- composition passes --------------------------------------------------------------------------------------
  const combine = g.program(`uniform sampler2D uA, uMicro, uLast; uniform float uDive, uKeep; uniform vec2 uSplit, uShare; in vec2 vUv; out vec4 o;
  vec3 at(vec2 u){ vec4 a = texture(uA, u); return uDive > 0. ? mix(a.rgb, texture(uMicro, u).rgb, a.a*uDive) : a.rgb; }
  void main(){
    // Seeing double: calcite splits light into two images with crossed polarisation, and so do a few drinks.
    vec3 c = uSplit == vec2(0.) ? at(vUv) : at(vUv+uSplit)*uShare.x + at(vUv-uSplit)*uShare.y;
    o = vec4(mix(min(c, vec3(60.)), texture(uLast, vUv).rgb, uKeep), 1.);
  }`);
  const down = g.program(`uniform sampler2D uA; in vec2 vUv; out vec4 o; void main(){ vec2 p = 1./vec2(textureSize(uA,0)); vec3 c = vec3(0.);
    for (int i=0;i<4;i++) c += min(texture(uA, vUv + p*(vec2(i&1,i>>1)*2.-1.)).rgb, vec3(12.)); o = vec4(c*.25, 1.); }`);
  const finish = g.program(`uniform sampler2D uA, uBloom; uniform float uTime, uBloomK, uFade, uAspect, uWorn, uVig; in vec2 vUv; out vec4 o;
  uniform float uFilm;
  vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
  vec3 soft(float lod){ vec2 p = exp2(lod)*.6/vec2(textureSize(uBloom,0)); vec3 c = vec3(0.);
    for (int i=0;i<4;i++) c += textureLod(uBloom, vUv + p*(vec2(i&1,i>>1)*2.-1.), lod).rgb; return c*.25; }
  void main(){
    vec3 c = texture(uA, vUv).rgb;
    c += uBloomK*(soft(1.)*.12 + soft(2.5)*.10 + soft(4.)*.07 + soft(5.5)*.05);
    vec2 s = vUv*2.-1.; c *= 1.-uVig*pow(clamp(length(s*vec2(.78,.72)),0.,1.6), 3.);
    // Film curve for the bar, a gentler shoulder for the crystals so their colours stay pure.
    vec3 plain = mix(c, .55+.45*(1.-exp(-(c-.55)/.45)), step(.55, c));
    c = pow(mix(plain, aces(c*1.05), uFilm), vec3(1./2.2));
    float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime)*vec2(61.,37.), vec2(12.9898,78.233)))*43758.5453);
    o = vec4((c + (n-.5)*.022)*uFade, 1.);
  }`);

  // ---- rounds --------------------------------------------------------------------------------------------------
  const rounds = new Map();
  let work = null;
  function* build(n) {
    const d = menu[n % menu.length], salt = n * 3 + 7, r = { n, drink: d };
    r.dress = yield* bar.dress(n);
    r.a = yield* crystals.tile(1024, d.a, salt, false);
    r.b = yield* crystals.tile(1024, d.b, salt + 1, false);
    r.solo = yield* crystals.tile(512, { ...d.a, axial: false, sharp: Math.max(8, Math.min(16, d.a.sharp)), side: 0.001, jitter: 0.09, branch: 0.012, fan: 0.01, band: 0, thick: 9, fibre: 0.4 }, salt + 2, true);
    const rnd = mulberry(n * 313 + 3);
    r.layers = LAYER_Z.map((z, i) => ({ z, rot: rnd() * Math.PI * 2, x: rnd(), y: rnd(), kind: i === 0 ? 0 : i % 2 ? 1 : 0, size: TILE * (0.85 + rnd() * 0.4) }));
    r.lens = [(rnd() - 0.5) * 1.2, 0.35 + rnd() * 0.4];
    r.roll = (rnd() - 0.5) * 0.2;
    r.frame = [[0.03, 0.03, 0.035], [0.9, 0.12, 0.08], [0.95, 0.92, 0.86], [0.03, 0.03, 0.035], [1.0, 0.72, 0.06], [0.55, 0.05, 0.3], [0.08, 0.35, 0.3]][n % 7];
    return r;
  }
  function release(r) { r.dress.free(); r.a.free(); r.b.free(); r.solo.free(); }
  // Keeps the current round, the next one and the one above; does a slice of work per frame on whatever is missing.
  function tend(budget) {
    const n = Math.floor(depth);
    if (!work) {
      const want = [n, n + 1, n - 1].find((k) => k >= 0 && !rounds.has(k));
      if (want === undefined) return;
      for (const [k, r] of rounds) if (Math.abs(k - n) > 1) { release(r); rounds.delete(k); }
      work = { n: want, it: build(want) };
    }
    const t = performance.now();
    do {
      const step = work.it.next();
      if (step.done) { rounds.set(work.n, step.value); work = null; break; }
      if (step.value === 'wait') break;
    } while (performance.now() - t < budget);
  }

  // Largest screen-shaped rectangle that fits in a lens; mirrors lens2() in regular.js.
  const box2 = (x, y, w, h, r) => { const a = Math.abs(x) - w + r, b = Math.abs(y) - h + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
  function lens2(shape, x, y) {
    if (shape === 0) return box2(x * (1 - 0.16 * (y + 0.1)), y, 0.47, 0.35, 0.15);
    if (shape === 1) return Math.hypot(x, y) - 0.44;
    return box2(x, y - 0.66 * Math.max(x, 0) ** 2 + 0.02, 0.48, 0.30, 0.20);
  }
  function inscribed(shape, aspect) {
    let hh = 0.4;
    for (; hh > 0.03; hh -= 0.004) {
      let ok = true;
      for (let t = -1; t <= 1 && ok; t += 0.1) ok = [[1, t], [-1, t], [t, 1], [t, -1]].every(([x, y]) => lens2(shape, x * hh * aspect * 1.09, y * hh * 1.09) < -0.014);
      if (ok) break;
    }
    return hh;
  }

  // Draw one tiny frame with every program, so the driver finishes compiling before anybody is watching.
  {
    const tiny = g.target(2, 2), blank = g.target(2, 2);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, blank.tex);
    for (const p of [bar.scene, micro.slide, regular.glasses, regular.animal, combine, down, finish]) g.pass(p, tiny, {});
    g.pass(micro.life, tiny, {}, { count: 4, instances: 1, clear: true });
    tiny.free(); blank.free();
  }

  // ---- state ---------------------------------------------------------------------------------------------------
  let depth = 0, speed = 0, time = 0, worn = 0, wornAt = -1, idle = 0, scale = 1, W = 0, H = 0, rt = {}, fade = 0, frame = 0, moving = 1, fresh = true;
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  const stamps = [], bugs = [];
  {
    const rnd = mulberry(4);
    for (let i = 0; i < micro.BUGS; i++) bugs.push({ x: (rnd() - 0.5) * 5, y: (rnd() - 0.5) * 3, z: -rnd() * 4, a: rnd() * 6.28, va: 0, v: 0, kind: [0, 0, 1, 2, 0, 3, 1, 0, 2, 0][i % 10], size: 0.07 + rnd() * 0.10, ph: rnd() * 40, scare: 0 });
  }

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.max(2, Math.round(innerWidth * dpr)), h = Math.max(2, Math.round(innerHeight * dpr));
    canvas.width = w; canvas.height = h;
    W = Math.max(2, Math.round(w * scale)); H = Math.max(2, Math.round(h * scale));
    for (const k in rt) rt[k].free();
    rt = {
      glint: g.target(Math.max(2, W >> 1), Math.max(2, H >> 1), { wrap: 'mirror' }),
      bar: g.target(W, H, { wrap: 'mirror' }), micro: g.target(W, H), life: g.target(W, H), over: g.target(W, H), pool: g.target(1024, 1024, { mips: true }),
      hist: g.target(W, H), hist2: g.target(W, H), bloom: g.target(Math.max(2, W >> 1), Math.max(2, H >> 1), { format: 'r11', mips: true }),
    };
    fresh = true;
  }

  // ---- cameras -------------------------------------------------------------------------------------------------
  function hermite(keys, a) {
    let i = 0; while (i < keys.length - 2 && a > keys[i + 1][0]) i++;
    const [t0, p0, m0] = keys[i], [t1, p1, m1] = keys[i + 1], h = t1 - t0, t = clamp((a - t0) / h), t2 = t * t, t3 = t2 * t;
    return p0.map((v, k) => (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * h * m0[k] + (-2 * t3 + 3 * t2) * p1[k] + (t3 - t2) * h * m1[k]);
  }
  function lensFor(aspect) { const tan = 0.38 * Math.max(1, 1.08 / aspect); return { tan, aspect, view: [tan * aspect, tan], hEnd: (0.97 * POOL_R) / (tan * Math.hypot(1, aspect)) }; }

  function barCamera(u, v) {
    const a = Math.max(u, 0) / U_BAR, end = POOL_Y + v.hEnd;
    // eye x,y,z then look-at y,z
    const back = 5.2 * Math.max(1, Math.min(1.35, 1.45 / v.aspect));
    const k = hermite([[0, [0, 1.4, back, 1.2, 0], [0, 0, -2.2, 0, 0]], [0.36, [0, 2.0, 3.9, 0.75, 0.15], [0, 3.6, -6, -2, 0.2]], [0.74, [0, 3.35, 0.75, 0.3, 0.05], [0, 0.6, -6.5, -0.4, -0.2]], [1, [0, end, 0.0, 0.2, 0], [0, -4.6, 0, 0, 0]]], a);
    const loose = 1 - smooth(0.45, 0.85, a);
    const eye = [k[0] + mouse.sx * 0.42 * loose, k[1] + mouse.sy * 0.16 * loose, k[2] + Math.min(u, 0) * -5 + (Math.sin(time * 0.31) * 0.03) * loose];
    const look = [mouse.sx * 0.06 * loose, k[3], k[4]];
    if (a > 0.985) eye[2] = Math.max(eye[2], 0), look[2] = eye[2] - 1e-4;
    const f = norm(look.map((x, i) => x - eye[i])), up = smooth(0.3, 0.9, a), r = norm(cross(f, norm([0, 1 - up + 1e-4, -up])));
    return { eye, right: r, up: cross(r, f), fwd: f };
  }

  function drawBar(R, u, v, out, over = 1) {
    const d = R.drink, cam = barCamera(u, v), k = 1.05 / v.hEnd, L = R.layers[0];
    g.pass(micro.slide, rt.pool, { ...slideUniforms(R, [{ L, half: POOL_R * k, grow: worn * Math.max(1.2 * smooth(-0.02, 0.30, u), 0.22), fade: 1 }], rt.pool.h), uCam: [0, 0], uView: [1, 1], uFlip: 1, uHasLife: 0, uStamps: 0, uSpill: 0 });
    rt.pool.mip();
    const flip = R.n % 2 ? -1 : 1, hum = humOf(R.n);
    g.pass(bar.scene, out, {
      uWall: R.dress.wall, uSign: R.dress.sign, uTab: R.dress.tab, uLight: R.dress.light, uCounter: R.dress.counter, uPool: rt.pool,
      uEye: cam.eye, uRight: cam.right, uUp: cam.up, uFwd: cam.fwd, uNeon: d.neon, uNeon2: d.neon2, uTint: d.tint, uHum: hum, uView: [v.view[0] * over, v.view[1] * over],
      uJit: jitter(), uTilt: tilt(), uWorn: worn, uFlip: flip, uSpecs: R.n === 0 ? 1 - smooth(0, 0.15, specsT()) : 0,
    });
    return cam;
  }
  const tilt = () => 0.75 + mouse.sx * 0.8;
  const stage = () => -0.35 + mouse.sx * 1.15 + mouse.sy * 0.35 + (calm ? 0 : time * 0.035);
  const jitter = () => { const i = frame % 8 + 1; const h = (b) => { let f = 1, r = 0, k = i; while (k) { f /= b; r += f * (k % b); k = Math.floor(k / b); } return r - 0.5; }; return [h(2) * 2 / W, h(3) * 2 / H]; };
  function humOf(n) {
    const s = (a) => Math.sin(time * a + n), flick = Math.sin(time * 0.7 + n * 3) > 0.985 || (time % 11 < 0.5 && Math.sin(time * 60) > 0.2) ? 0.55 : 1;
    return [(0.96 + 0.04 * s(31)) * (calm ? 1 : flick) * wake(0.5), (0.95 + 0.05 * s(23)) * wake(1.1)];
  }
  // The sign strikes when the page opens.
  const wake = (at) => { const t = time - at; return t < 0 ? 0 : t > 0.9 || calm ? 1 : (Math.sin(t * 70) + Math.sin(t * 43) > 0.2 ? 0.9 : 0.08); };

  function slideUniforms(R, list, height) {
    const N = micro.LAYERS, uL = new Float32Array(N * 4), uM = new Float32Array(N * 4), uN = new Float32Array(N * 2);
    list.slice(0, N).forEach(({ L, half, grow, fade, blur = 0 }, i) => {
      const texels = ((2 * half) / L.size) * 1024 / height;
      uL.set([Math.cos(L.rot), Math.sin(L.rot), L.x, L.y], i * 4);
      uM.set([half, L.kind, grow, Math.max(0, Math.log2(texels * Math.hypot(1, blur)))], i * 4);
      uN.set([fade, 1 / L.size], i * 2);
    });
    return { uA: R.a, uB: R.b, uSolo: R.solo, uLife: rt.life, uL, uM, uN, uCount: Math.min(N, list.length), uPol: stage(), uPlate: R.drink.plate, uTint: R.drink.tint };
  }

  function drawMicro(R, cam, h, v, w) {
    const list = [];
    for (const [i, L] of R.layers.entries()) {
      const hi = h - L.z;
      if (hi < 0.16) continue;
      const near = Math.max(0, 1.2 / hi - 1), far = Math.max(0, 1 - 1.2 / hi);
      const grow = i === 0 ? 1.2 : i > 5 ? 0.9 * smooth(9, 4, hi) : 1.25 * smooth(2.25, 0.95, hi);
      if (grow <= 0) continue;
      list.push({ L, half: v.tan * hi, grow, fade: smooth(0.3, 0.78, hi), blur: near * 14 + far * (i > 5 ? 16 : 3) });
    }
    const uS = new Float32Array(micro.STAMPS * 4), uT = new Float32Array(micro.STAMPS * 4); let k = 0;
    for (const s of stamps) {
      const hi = h - s.z, age = time - s.at;
      if (s.n !== R.n || hi < 0.2 || k >= micro.STAMPS) continue;
      const half = v.tan * hi, grow = 1.25 * (1 - Math.exp(-age * 0.9)) * (1 - smooth(9, 13, age)) * smooth(0.2, 0.5, hi);
      uS.set([s.x, s.y, Math.cos(s.rot), Math.sin(s.rot)], k * 4);
      uT.set([half, 1 / s.size, grow, Math.max(0, Math.log2(((2 * half) / s.size) * 512 / H * Math.hypot(1, Math.max(0, 1.2 / hi - 1) * 16)))], k * 4); k++;
    }
    g.pass(micro.slide, rt.micro, { ...slideUniforms(R, list, H), uCam: cam, uView: [v.aspect, 1], uFlip: R.n % 2 ? -1 : 1, uJit: jitter(), uHasLife: w >= 0 ? 1 : 0, uS, uT, uStamps: k, uSpill: 1 });
  }

  function drawLife(cam, h, v, flip, quiet) {
    const uP = new Float32Array(micro.BUGS * 4), uK = new Float32Array(micro.BUGS * 4);
    bugs.forEach((b, i) => {
      const hi = Math.max(h - b.z, 0.05), k = 1 / (v.tan * hi), near = Math.max(0, 1.1 / hi - 1), far = Math.max(0, 1 - 1.4 / hi);
      uP.set([(b.x - cam[0]) * k * flip, (b.y - cam[1]) * k, b.size * k, flip > 0 ? b.a : Math.PI - b.a], i * 4);
      uK.set([b.kind, b.ph, clamp(near * 1.3 + far * 0.5), smooth(0.3, 0.6, hi) * smooth(4.2, 3.2, hi) * quiet], i * 4);
    });
    g.pass(micro.life, rt.life, { uP, uK, uAspect: v.aspect, uTime: time }, { count: 4, instances: micro.BUGS, clear: true });
  }

  // Where the camera is while falling. Continues the dive at the same speed, then settles in front of the lens.
  function fall(R, w, v) {
    const shape = R.drink.who.shape, hh = inscribedCached(shape, v.aspect), dEnd = (hh * FACE) / v.tan;
    const z0 = 1.05, z1 = LENS_Z + dEnd, e = 1 - (1 - w) ** 1.75;
    const zLin = mix(z0, z1, e), d = zLin - LENS_Z, s = smooth(0.2, 0.84, w);
    const loose = 1 - smooth(0.8, 0.98, w);
    const free = smooth(0, 0.1, w) * loose;
    const drift = [Math.sin(w * 7 + R.n) * 0.35 * loose * smooth(0, 0.2, w), Math.cos(w * 5 + R.n * 2) * 0.25 * loose * smooth(0, 0.2, w)];
    const flip = R.n % 2 ? -1 : 1;
    return { hh, dEnd, h: zLin, d, cam: [R.lens[0] * s + drift[0] + mouse.sx * flip * 0.35 * free, R.lens[1] * s + drift[1] + mouse.sy * 0.25 * free] };
  }
  const cache = new Map();
  function inscribedCached(shape, aspect) { const k = shape + ':' + aspect.toFixed(3); if (!cache.has(k)) cache.set(k, inscribed(shape, aspect)); return cache.get(k); }

  // Where the glasses lie on screen, 0..1 from the top left, for the label under them.
  const REST = [-1.32, 0.165, 1.35];
  function restOnScreen() {
    const v = lensFor(W / H), cam = barCamera(0, v), d = REST.map((x, i) => x - (i === 1 ? 0.26 : 0) - cam.eye[i]), dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], z = dot(cam.fwd);
    return [0.5 + dot(cam.right) / z / v.view[0] / 2, 0.5 - dot(cam.up) / z / v.view[1] / 2];
  }
  const specsT = () => (wornAt < 0 ? 0 : clamp((time - wornAt) / 1.9));
  function drawGlasses(R, cam, v) {
    const t = specsT(); if (t >= 1 || R.n !== 0) return false;
    // Lifted off the counter, turned round, and past the ears.
    const rest = REST;
    const at = (d, y) => cam.eye.map((x, i) => x + cam.fwd[i] * d + cam.up[i] * y);
    const mid = at(1.7, -0.05), end = at(-0.25, 0.0);
    const a = smooth(0, 0.5, t), b = smooth(0.42, 1, t);
    const pos = rest.map((x, i) => mix(mix(x, mid[i], a), end[i], b)); pos[1] += Math.sin(a * Math.PI) * 0.12;
    const yaw = mix(-0.42, Math.PI, smooth(0.05, 0.62, t)), pitch = mix(-0.10, 0, a);
    g.pass(regular.glasses, rt.over, { ...faceUniforms(R, cam, v), uBg: rt.bar, uBar: rt.bar, uPos: pos, uTurn: [yaw, pitch, 0], uSize: mix(0.44, 0.62, b), uShape: 0, uFrame: [0.03, 0.03, 0.035], uFade: 1 - a });
    return true;
  }
  function faceUniforms(R, cam, v) {
    return { uEye: cam.eye, uRight: cam.right, uUp: cam.up, uFwd: cam.fwd, uView: v.view, uNeon: R.drink.neon, uNeon2: R.drink.neon2, uTint: R.drink.tint, uTime: time, uFlip: R.n % 2 ? -1 : 1, uJit: jitter() };
  }

  // ---- frame ---------------------------------------------------------------------------------------------------
  function render() {
    const n = Math.floor(depth), u = depth - n, R = rounds.get(n);
    if (!R) return false;
    const v = lensFor(W / H);
    let main = rt.bar, dive = 0, vig = 0.5, bloom = 1, film = 1;
    if (u < U_BAR) {
      const cam = drawBar(R, u, v, rt.bar);
      dive = smooth(0.314, 0.336, u) * worn;
      if (dive > 0) { // same view of the same slide, measured from where the line of sight meets the dregs
        const t = (cam.eye[1] - POOL_Y) / -cam.fwd[1], k = 1.05 / v.hEnd;
        drawMicro(R, [(cam.eye[0] + cam.fwd[0] * t) * k, -(cam.eye[2] + cam.fwd[2] * t) * k], t * k, v, -1);
      }
      if (drawGlasses(R, cam, v)) main = rt.over;
      vig = mix(0.55, 0.35, dive); bloom = mix(1, 0.5, smooth(0.25, 0.336, u)); film = 1 - smooth(0.25, 0.336, u) * worn;
    } else {
      const w = (u - U_BAR) / (1 - U_BAR), f = fall(R, w, v), flip = R.n % 2 ? -1 : 1;
      drawLife(f.cam, f.h, v, flip, smooth(0, 0.08, w) * (1 - smooth(0.86, 0.95, w)));
      drawMicro(R, f.cam, f.h, v, w);
      main = rt.micro;
      const show = smooth(5.0, 4.2, f.d), next = rounds.get(n + 1);
      vig = mix(0.35, 0.55, smooth(0.9, 1, w)); bloom = mix(0.5, 1, smooth(0.8, 1, w)); film = smooth(0.72, 0.97, w);
      if (show > 0 && next) {
        const mirror = f.d > f.dEnd * 2.2 ? rt.glint : rt.bar; // half size is plenty until it fills the view
        // A lens is taller than the screen-shaped piece of it we end up in, so draw a little extra room.
        const over = Math.min([0.36, 0.45, 0.36][R.drink.who.shape] / f.hh, Math.max(1, f.d / f.dEnd));
        drawBar(next, u - 1, v, mirror, over);
        const near = smooth(f.dEnd * 3.4, f.dEnd * 1.03, f.d), free = 1 - smooth(f.dEnd * 5, f.dEnd * 1.6, f.d), who = R.drink.who;
        const face = [R.lens[0] - 0.57 * FACE, R.lens[1]], bob = Math.sin(time * 0.8) * 0.05 * free;
        // It looks at the cursor, until you are too close.
        const gx = clamp(mouse.sx * flip - (face[0] - f.cam[0]) * 0.2, -1, 1), gy = mouse.sy;
        g.pass(regular.animal, rt.over, {
          ...faceUniforms(R, { eye: [f.cam[0], f.cam[1], f.d], right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1] }, v),
          uBg: rt.micro, uBar: mirror, uPos: [face[0], face[1] + bob, -(1 - show) * 1.5], uSize: FACE,
          uTurn: [(gx * 0.42 + Math.sin(time * 0.5) * 0.06) * free, (gy * 0.32 - 0.06 + nod()) * free, (R.roll + Math.sin(time * 0.63) * 0.05) * free],
          uWho: [who.wheels, who.legs, who.tash, who.plump], uTail: who.tail, uShape: who.shape, uFrame: R.frame, uPol: stage(), uPlate: R.drink.plate, uGamma: 5.2, uNear: near, uHH: f.hh, uOver: over, uAspect: v.aspect, uFade: show,
        });
        main = rt.over;
      }
    }
    // Drunk: more so every round, except while you are changing scale.
    const drunk = calm ? 0 : Math.min(n * 0.004, 0.015) * smooth(0, 0.08, u) * (1 - smooth(0.2, 0.3, u)), a = tilt();
    const sway = [Math.cos(time * 0.43) * drunk, Math.sin(time * 0.61) * drunk * 0.5], c2 = Math.cos(a) ** 2;
    const keep = fresh ? 0 : clamp((u < U_BAR ? 0.86 : 0.6) * (1 - moving), 0, 0.86); fresh = false;
    g.pass(combine, rt.hist2, { uA: main, uMicro: rt.micro, uLast: rt.hist, uDive: dive, uKeep: keep, uSplit: sway, uShare: [c2, 1 - c2] });
    [rt.hist, rt.hist2] = [rt.hist2, rt.hist];
    g.pass(down, rt.bloom, { uA: rt.hist }); rt.bloom.mip();
    g.pass(finish, null, { uA: rt.hist, uBloom: rt.bloom, uTime: time, uBloomK: bloom, uFade: fade, uVig: vig, uFilm: film });
    return true;
  }

  // ---- simulation ----------------------------------------------------------------------------------------------
  function step(dt) {
    time += dt; idle += dt; frame++;
    const px = mouse.sx, py = mouse.sy, k = 1 - Math.exp(-dt * 4.5);
    mouse.sx += (mouse.x - mouse.sx) * k; mouse.sy += (mouse.y - mouse.sy) * k;
    if (wornAt >= 0) worn = smooth(0.62, 0.9, specsT());
    fade = Math.min(1, fade + dt * 0.9);
    const u = depth - Math.floor(depth), ready = specsT() > 0.8;
    speed *= Math.exp(-dt * 2.6);
    // Left alone, you sink. Slower at the bar, so there is time to look.
    const auto = calm || !ready ? 0 : 0.0125 * smooth(1.5, 5, idle) * mix(0.55, 1, smooth(0.05, 0.25, u)) * mix(1, 0.7, smooth(0.75, 0.98, u));
    let next = depth + (ready ? speed + auto : 0) * dt;
    if (next < 0) { next = 0; speed = 0; }
    const m = Math.floor(next);
    if (!rounds.has(m)) { next = m > depth ? m - 1e-4 : Math.floor(depth); speed = 0; }          // still pouring
    if (next - m > 0.72 && !rounds.has(m + 1)) next = Math.min(next, Math.max(depth, m + 0.72));
    const dd = next - depth; depth = next;
    moving = clamp(Math.abs(dd) * 4000 + Math.hypot(mouse.sx - px, mouse.sy - py) * 150 + (specsT() > 0 && specsT() < 1 ? 1 : 0));

    // Bystanders.
    const R = rounds.get(Math.floor(depth));
    if (R && u > U_BAR) {
      const v = lensFor(W / H), f = fall(R, (u - U_BAR) / (1 - U_BAR), v), flip = R.n % 2 ? -1 : 1;
      for (const b of bugs) {
        let hi = f.h - b.z;
        if (hi < 0.3 || hi > 4.3) { b.z += hi < 0.3 ? -4 : 4; if (hi < -4 || hi > 8.3) b.z = f.h - 0.4 - Math.random() * 3.8; hi = f.h - b.z; const r = v.tan * hi * 1.1; b.x = f.cam[0] + (Math.random() * 2 - 1) * r * v.aspect; b.y = f.cam[1] + (Math.random() * 2 - 1) * r; }
        const half = v.tan * hi, tx = f.cam[0] + mouse.x * flip * half * v.aspect, ty = f.cam[1] + mouse.y * half;
        const swim = b.kind === 0 ? 1 : b.kind === 3 ? 0.6 : 0.05, dx = tx - b.x, dy = ty - b.y, r = Math.hypot(dx, dy) / half;
        if (b.kind === 0 || b.kind === 3) {
          const want = Math.atan2(dy, dx) + (b.scare > 0 ? Math.PI : 0) + Math.sin(time * 0.7 + b.ph) * 1.3, da = Math.atan2(Math.sin(want - b.a), Math.cos(want - b.a));
          b.va += da * dt * (r < 0.9 || b.scare > 0 ? 3.2 : 0.8); b.va *= Math.exp(-dt * 2.2); b.a += b.va * dt;
        } else b.a += Math.sin(b.ph) * 0.15 * dt;
        b.scare = Math.max(0, b.scare - dt);
        const sp = swim * (0.10 + 0.05 * Math.sin(b.ph + time * 0.5) + (b.scare > 0 ? 0.5 : 0));
        b.x += Math.cos(b.a) * sp * dt; b.y += Math.sin(b.a) * sp * dt;
      }
    }
    for (let i = stamps.length - 1; i >= 0; i--) if (time - stamps[i].at > 13) stamps.splice(i, 1);
  }

  // A click near the regular gets a nod.
  let nodAt = -9;
  const nod = () => { const t = time - nodAt; return t > 1.1 ? 0 : -0.24 * Math.sin(t * 11) * Math.exp(-t * 3.2); };

  function seedAt(x, y) {
    const n = Math.floor(depth), u = depth - n, R = rounds.get(n); if (!R || u < U_BAR) return false;
    const v = lensFor(W / H), f = fall(R, (u - U_BAR) / (1 - U_BAR), v), flip = n % 2 ? -1 : 1, z = f.h - Math.min(1.5, Math.max(0.9, f.d - 0.4)), half = v.tan * (f.h - z);
    const s = { n, x: f.cam[0] + x * flip * half * v.aspect, y: f.cam[1] + y * half, z, rot: Math.random() * 6.28, size: 0.75 + Math.random() * 0.6, at: time };
    if (stamps.length >= micro.STAMPS) stamps.shift(); stamps.push(s);
    for (const b of bugs) { const h = f.h - b.z, k = 1 / (v.tan * h); if (Math.hypot((b.x - f.cam[0]) * k - x * flip * v.aspect, (b.y - f.cam[1]) * k - y) < 0.7) b.scare = 1.2; }
    if (f.d > f.dEnd * 1.5 && f.d < 4.4) { const k = 1 / (v.tan * f.d); if (Math.hypot((R.lens[0] - 0.57 * FACE - f.cam[0]) * k * flip - x * v.aspect, (R.lens[1] - 0.5 - f.cam[1]) * k - y) < 1.1 * k) { nodAt = time; return 'nod'; } }
    return true;
  }

  Object.defineProperties(BU, Object.getOwnPropertyDescriptors({
    step, render, tend, resize, seedAt, restOnScreen, rounds, mouse, U_BAR,
    get depth() { return depth; }, set depth(d) { depth = d; fresh = true; }, get speed() { return speed; }, get time() { return time; },
    push(d) { speed = clamp(speed + d, -0.55, 0.55); idle = 0; },
    wear(at) { if (wornAt < 0) { wornAt = at ?? time; return true; } return false; }, get worn() { return worn; }, get ready() { return specsT() > 0.8; },
    get scale() { return scale; }, set scale(s) { scale = s; resize(); }, set fade(f) { fade = f; }, set time(t) { time = t; },
    get loaded() { return rounds.has(Math.floor(depth)); },
  }));
})();
