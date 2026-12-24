// One fly, seen through. The nervous system is measured and the cells are worked out in another thread, a millisecond of fly time at
// a time; this file draws them, moves the body the way the firing says, and tells him where the light is.
(() => {
const $ = id => document.getElementById(id), canvas = $('c'), note = $('note'), hint = $('hint'), tag = $('tag');
const say = t => { note.textContent = t; note.classList.toggle('on', !!t); };
let trouble = '';
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
if (!gl) { say('This one needs WebGL2, which this browser has turned off.'); return; }
if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) { say('This one needs floating point textures, which this browser does not have.'); return; }
const parallel = gl.getExtension('KHR_parallel_shader_compile');

// --- arithmetic --------------------------------------------------------------------------------------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], times = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const size3 = a => Math.hypot(a[0], a[1], a[2]), norm = a => times(a, 1 / (size3(a) || 1)), clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t);
const turn = (q, r) => { const a = size3(r); if (a < 1e-5) return q; const k = times(r, 1 / a), c = Math.cos(a), s = Math.sin(a), x = cross(k, q), d = dot(k, q) * (1 - c); return [q[0] * c + x[0] * s + k[0] * d, q[1] * c + x[1] * s + k[1] * d, q[2] * c + x[2] * s + k[2] * d]; };
// parts of the body are kept as three rows of four: turn, size and place in one
const join = (a, b) => { const o = new Array(12); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0); return o; };
const spin = (axis, a) => { const k = norm(axis), c = Math.cos(a), s = Math.sin(a), t = 1 - c, [x, y, z] = k; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0, t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0, t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0]; };
const about = (pivot, r) => { const m = size3(r) < 1e-6 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : spin(r, size3(r)); for (let k = 0; k < 3; k++) m[k * 4 + 3] = pivot[k] - (m[k * 4] * pivot[0] + m[k * 4 + 1] * pivot[1] + m[k * 4 + 2] * pivot[2]); return m; };
const still = matchMedia('(prefers-reduced-motion: reduce)');

// --- what arrives from the other thread -----------------------------------------------------------------
const TEXW = 512, SLOW = 40;
let meta, cells, groups, parts, body, texH, state, stamp, active = [], owner, ready = false, degree;
let frame, unframe, neck = [0, 0, 0], flyClock = 0, clock = 0, seen = 0, aim = null, sure = 0, firing = 0, born = 0, woke = 0;
const worker = new Worker('js/mind.js');
worker.onerror = e => { trouble = e.message || 'worker'; say('The fly did not start.'); };
worker.onmessage = e => {
  const m = e.data;
  if (m.spikes) { arrive(m); return; }
  if (m.poked !== undefined) { picked = { i: m.poked, to: m.to, t: performance.now(), clock: m.clock, fired: new Set() }; showPick(); return; }
  if (m.oops) { trouble = m.oops; say('The fly did not start.'); return; }
  if (m.body) { dress(m); return; }
  if (m.shapes) { parts = m; meta = m.meta; cells = m.cells; groups = m.groups; start(); return; }
  if (m.doing) { if (!ready) say(m.doing); return; }
  if (m.ready) { ready = true; degree = m.degree; say(''); woke = Math.max(performance.now(), born + (still.matches ? 0 : 3600)); }     // the light waits until he has finished growing
};
worker.postMessage({ go: 1 });

function arrive(m) {
  const s = m.spikes; blaze[0] *= .8; blaze[1] *= .8; flyClock = m.clock; seen = m.seen; aim = m.aim; sure = m.sure; firing = firing * .8 + s.length * .2;
  for (let k = 0; k < s.length; k++) {
    const i = s[k], o = i * 4; state[o] = m.clock; state[o + 1] = Math.min(1.6, state[o + 1] * .6 + .8);
    if (!stamp[i]) { stamp[i] = 1; active.push(i); }
    const g = owner[i]; if (g) muscles[g - 1].hits++; blaze[cord[cells[i * 8 + 2]]] += .0016;
    if (picked && picked.reach && picked.reach.has(i)) picked.fired.add(i);
  }
  Sound.hear(s, cells, meta);
}

// --- colours: one family for each part of the nervous system, a shade for each kind of cell ----------------
const HUES = { ol_sensory: [262, .6, 1], ol_intrinsic: [224, .74, .95], visual_projection: [312, .62, 1], visual_centrifugal: [276, .62, 1], cb_intrinsic: [32, .74, 1], cb_sensory: [160, .55, .85],
  cb_motor: [350, .7, 1], descending_neuron: [46, .42, 1.15], ascending_neuron: [196, .5, 1.1], vnc_intrinsic: [180, .68, .9], vnc_sensory: [150, .5, .8], vnc_motor: [352, .7, 1.1], sensory_ascending: [140, .5, 1] };
const SPREAD = { ol_intrinsic: 30, cb_intrinsic: 20, vnc_intrinsic: 20 };
const kindOf = i => cells[i * 8 + 4] | cells[i * 8 + 5] << 8 | cells[i * 8 + 6] << 16;
function paint() {
  const px = new Uint8Array(TEXW * texH * 4), n = meta.cells;
  for (let i = 0; i < n; i++) {
    const cls = meta.classes[cells[i * 8 + 2]], [h0, s, v0] = HUES[cls] || [200, .4, .8], k = kindOf(i), a = Math.sin(k * 12.9898) * 43758.5453, r = a - Math.floor(a), b = Math.sin(k * 78.233) * 12543.123, r2 = b - Math.floor(b);
    const h = (h0 + (r - .5) * 2 * (SPREAD[cls] || 10) + 360) % 360 / 60, v = clamp(v0 * (.72 + .42 * r2), 0, 1), f = q => { const t = clamp(Math.abs((h + q) % 6 - 3) - 1, 0, 1); return v * (1 - s + s * t); };
    px[i * 4] = f(0) * 255; px[i * 4 + 1] = f(4) * 255; px[i * 4 + 2] = f(2) * 255; px[i * 4 + 3] = 255;
  }
  gl.bindTexture(gl.TEXTURE_2D, texCells); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TEXW, texH, gl.RGBA, gl.UNSIGNED_BYTE, px);
}

// --- his body: joints, and the muscles his own motor neurons pull ---------------------------------------------
// Which cells drive which muscles is known; how far a joint moves for each spike is made up.
const REST = {}, WINGS = { wide: [.30, -.24, -.30], tall: [1.25, -.16, -.55] };        // yaw, roll, pitch: spread for a wide window, folded back for a tall one
const PULLS = { T1: { femur_T1: .16, tibia_T1: -.22, coxa_T1: .10 }, T2: { femur_T2: .16, tibia_T2: -.20, coxa_twist_T2: .06 }, T3: { femur_T3: .14, tibia_T3: -.20, coxa_twist_T3: .06 },
  song: { wing_yaw: -.16 }, power: { wing_roll: -.13, wing_pitch: .10 }, proboscis: { rostrum: -.28, haustellum: .22 }, haltere: { haltere: .2 } };
const muscles = []; let partIndex = {}, stance, ground = 0;
function dress(m) {
  body = m.body; body.verts = m.verts; body.index = m.index; body.bodies.forEach((b, i) => { partIndex[b.name] = i; });
  const C = body.to, L = norm(body.left), F = norm(sub(body.forward, times(L, dot(body.forward, L)))), U = cross(F, L);
  frame = [...L, -dot(L, C), ...U, -dot(U, C), ...F, -dot(F, C)]; unframe = v => [L[0] * v[0] + U[0] * v[1] + F[0] * v[2], L[1] * v[0] + U[1] * v[1] + F[1] * v[2], L[2] * v[0] + U[2] * v[1] + F[2] * v[2]];
  const T = body.turn, k = body.scale, c = body.from, row = r => [T[r][0] * k, T[r][1] * k, T[r][2] * k, C[r] - k * (T[r][0] * c[0] + T[r][1] * c[1] + T[r][2] * c[2])];
  body.root = join(frame, [...row(0), ...row(1), ...row(2)]);
  for (const b of body.bodies) { const [w, x, y, z] = b.quat, q = Math.hypot(w, x, y, z), W = w / q, X = x / q, Y = y / q, Z = z / q;
    b.here = [1 - 2 * (Y * Y + Z * Z), 2 * (X * Y - Z * W), 2 * (X * Z + Y * W), b.pos[0], 2 * (X * Y + Z * W), 1 - 2 * (X * X + Z * Z), 2 * (Y * Z - X * W), b.pos[1], 2 * (X * Z - Y * W), 2 * (Y * Z + X * W), 1 - 2 * (X * X + Y * Y), b.pos[2]]; }
  stance = pose({}, [0, 0, 0]); const h = stance[partIndex.head]; neck = [h[3], h[7], h[11]];
  begin();
}
const rows = new Float32Array(201 * 4);
function pose(bend, nod) {
  const out = [];
  body.bodies.forEach((b, i) => {
    let m = join(b.parent < 0 ? body.root : out[b.parent], b.here);
    for (const [name, axis] of b.joints) { const a = (REST[name] || 0) + (bend[name] || 0); if (a) m = join(m, spin(axis, a)); }
    if (b.name === 'head') m = join(about(neck, nod), m);
    out.push(m); rows.set(m, i * 12);
  });
  return out;
}
let cord = [];                                               // for each class of cell: 1 if it lives in the nerve cord
function muscleUp() {
  cord = meta.classes.map(c => /^vnc|ascending|descending/.test(c) ? 1 : 0);
  owner = new Uint8Array(meta.cells);
  for (const side of ['left', 'right']) for (const g of [...Object.keys(PULLS), 'neck', 'abdomen']) {
    const list = groups[g + ' ' + side]; if (!list || !list.length) continue;
    muscles.push({ g, side, n: list.length, hits: 0, x: 0, v: 0 }); for (const i of list) owner[i] = muscles.length;
  }
}

// --- buffers and targets --------------------------------------------------------------------------------------
let prog = {}, vaoAll, vaoFire, vaoPick, vaoSkin, fireBuf, pickBuf, texCells, texState, fb = {}, tx = {}, size = [1, 1], solidCells = 0, wingAt = 0;
const fireList = new Uint32Array(420000); let fireN = 0, pickN = [0, 0], sharp = 1;
function begin() {
  for (const [k, v, f] of [['thread', 'threadVS', 'threadFS'], ['fire', 'fireVS', 'fireFS'], ['pick', 'pickVS', 'pickFS'], ['skin', 'skinVS', 'skinFS'], ['lamp', 'lampVS', 'lampFS'], ['dust', 'dustVS', 'dustFS'], ['keep', 'quadVS', 'keepFS'], ['bright', 'quadVS', 'brightFS'], ['blur', 'quadVS', 'blurFS'], ['show', 'quadVS', 'showFS']]) prog[k] = GL.program(gl, GL[v], GL[f], k);
  const verts = gl.createBuffer(), ids = gl.createBuffer(); vaoSkin = gl.createVertexArray(); gl.bindVertexArray(vaoSkin);
  gl.bindBuffer(gl.ARRAY_BUFFER, verts); gl.bufferData(gl.ARRAY_BUFFER, body.verts, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 10, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.BYTE, true, 10, 6); gl.enableVertexAttribArray(2); gl.vertexAttribIPointer(2, 2, gl.UNSIGNED_BYTE, 10, 8);
  // the wing skin goes last, so everything solid is already there when it is laid over
  const b = new Uint8Array(body.verts), solid = [], thin = []; for (let k = 0; k < body.index.length; k += 3) (b[body.index[k] * 10 + 9] === 5 ? thin : solid).push(body.index[k], body.index[k + 1], body.index[k + 2]);
  wingAt = solid.length; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ids); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(solid.concat(thin)), gl.STATIC_DRAW); gl.bindVertexArray(null);
  resize(); requestAnimationFrame(draw); start();
}
function start() {                                           // needs both the shapes and the body, whichever comes last
  if (!meta || !body || vaoAll) return;
  texH = Math.ceil(meta.cells / TEXW); state = new Float32Array(TEXW * texH * 4); stamp = new Uint8Array(meta.cells); muscleUp(); partsU16 = new Uint16Array(parts.verts); partsU32 = new Uint32Array(parts.verts);
  const vbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbuf); gl.bufferData(gl.ARRAY_BUFFER, parts.verts, gl.STATIC_DRAW);
  const list = (data, how) => { const v = gl.createVertexArray(), i = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, vbuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_SHORT, 12, 0); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, 12, 8);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, how); gl.bindVertexArray(null); return [v, i]; };
  [vaoAll] = list(parts.index, gl.STATIC_DRAW); [vaoFire, fireBuf] = list(fireList.byteLength, gl.DYNAMIC_DRAW); [vaoPick, pickBuf] = list(fireList.byteLength, gl.DYNAMIC_DRAW);
  texCells = GL.tex(gl, TEXW, texH, gl.RGBA, gl.UNSIGNED_BYTE, gl.RGBA8); texState = GL.tex(gl, TEXW, texH, gl.RGBA, gl.FLOAT, gl.RGBA32F); paint();
  born = performance.now(); fresh = 0;
}
function targets(w, h) {
  for (const k in tx) gl.deleteTexture(tx[k]); for (const k in fb) gl.deleteFramebuffer(fb[k]); tx = {}; fb = {};
  const deep = [gl.RGBA, gl.HALF_FLOAT, gl.RGBA16F, gl.LINEAR], T = (k, a, b) => { tx[k] = GL.tex(gl, a, b, ...deep); fb[k] = GL.fbo(gl, tx[k]); };
  tx.depth = GL.tex(gl, w, h, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.DEPTH_COMPONENT24);
  tx.now = GL.tex(gl, w, h, ...deep); fb.now = GL.fbo(gl, tx.now, tx.depth);
  T('threads', w, h); T('skin', w, h); T('fire', w, h);
  const bw = Math.max(2, w >> 2), bh = Math.max(2, h >> 2), cw = Math.max(2, w >> 4), ch = Math.max(2, h >> 4); T('b1', bw, bh); T('b2', bw, bh); T('c1', cw, ch); T('c2', cw, ch);
  for (const k of ['threads', 'skin']) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb[k]); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); size = [w, h]; fresh = 0;
}
function resize() {
  const want = Math.min(devicePixelRatio || 1, 2); let w = Math.round(innerWidth * want), h = Math.round(innerHeight * want);
  const most = 1.9e6 * sharp; if (w * h > most) { const k = Math.sqrt(most / (w * h)); w = Math.round(w * k); h = Math.round(h * k); }
  canvas.width = w; canvas.height = h; targets(w, h); if (!view.touched) fit();
}
addEventListener('resize', () => { if (body) resize(); });

// --- the view --------------------------------------------------------------------------------------------------
const view = { yaw: .62, pitch: .20, dist: 3200, fov: .5, at: [0, 0, 0], shift: [0, 0], touched: 0, sway: 0 };
let lean = 0;                                                 // leaning in to look at one cell, 0 to 1
const back = () => 1 - .5 * lean * clamp((view.dist - 2200) / 1800, 0, 1), aside = () => { const k = lean * clamp((view.dist - 2200) / 1800, 0, 1); return { at: add(view.at, times(sub([0, 50, 90], view.at), k)), shift: [view.shift[0] * (1 - k), view.shift[1] * (1 - k)] }; };
function camera(jx = 0, jy = 0) {
  const from = { ...view, ...aside(), dist: view.dist * back() }, w = size[0], h = size[1], yaw = from.yaw + from.sway, cp = Math.cos(from.pitch), toward = [Math.sin(yaw) * cp, Math.sin(from.pitch), Math.cos(yaw) * cp];
  const eye = add(from.at, times(toward, from.dist)), x = norm(cross([0, 1, 0], toward)), y = cross(toward, x), f = 1 / Math.tan(from.fov / 2), n = Math.max(30, from.dist - 2600), r = from.dist + 3000;
  const P = [f * h / w, 0, 0, 0, 0, f, 0, 0, -from.shift[0] + jx, -from.shift[1] + jy, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0];
  const V = [x[0], y[0], toward[0], 0, x[1], y[1], toward[1], 0, x[2], y[2], toward[2], 0, -dot(x, eye), -dot(y, eye), -dot(toward, eye), 1], vp = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += P[k * 4 + j] * V[i * 4 + k]; vp[i * 4 + j] = s; }
  return { vp, eye, toward, x, y, f, shift: from.shift, dist: from.dist };
}
const onto = (cam, p) => { const v = cam.vp, w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15]; return [(v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w, (v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13]) / w]; };
// Stands back until the whole fly is in the picture, whatever shape the window is, and puts him in the middle of the room that is left.
let outline = null, shape = '';
function fit() {
  const tall = size[1] > size[0], now = tall ? 'tall' : 'wide'; if (now !== shape) { shape = now; outline = null; for (const s of ['left', 'right']) ['yaw', 'roll', 'pitch'].forEach((k, i) => { REST['wing_' + k + '_' + s] = WINGS[now][i]; }); }
  if (!outline) { const m = pose({}, [0, 0, 0]), v = new DataView(body.verts), s = body.size; outline = []; for (let i = 0; i < body.points; i += 23) { const o = i * 10, q = [0, 2, 4].map(k => (v.getUint16(o + k, true) / 32767.5 - 1) * s), p = m[v.getUint8(o + 8)]; outline.push([0, 4, 8].map(r => p[r] * q[0] + p[r + 1] * q[1] + p[r + 2] * q[2] + p[r + 3])); } ground = Math.min(...outline.map(p => p[1])) - 4; }
  view.yaw = tall ? .30 : .60; view.pitch = tall ? .34 : .20; view.shift = [0, 0];
  const roomX = tall ? .96 : .95, top = tall ? .62 : .93, low = tall ? -.56 : -.76;
  for (let k = 0; k < 12; k++) {
    const cam = camera(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of outline) { const [x, y] = onto(cam, p); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    view.shift[0] += -(x0 + x1) / 2; view.shift[1] += (top + low) / 2 - (y0 + y1) / 2;
    const big = Math.max((x1 - x0) / 2 / roomX, (y1 - y0) / (top - low)); view.dist = clamp(view.dist * big, 600, 14000); if (Math.abs(big - 1) < .004 && k > 3) break;
  }
  view.home = view.dist;
}

// --- the light, and where he looks ---------------------------------------------------------------------------------
const pointer = { x: .5, y: .4, t: -1e9 }, lamp = { at: [900, 300, 900], on: 0, to: null }, nod = { r: [0, 0, 0], v: [0, 0, 0] }; let headAt = [0, 0, 260], told = 0;
function moveLamp(now, dt, cam) {
  const own = now - pointer.t < 9000, awake = ready && now > woke;
  if (!own && !still.matches) {                               // nobody there: the light goes from one place to another by itself, and waits at each
    const spots = [[.30, .30], [.72, .62], [.52, .24], [.20, .62], [.80, .34], [.44, .74]], k = Math.floor(Math.max(0, now - woke) / 8000), a = spots[(k + 600) % 6], b = spots[(k + 599) % 6], t = ease(clamp((Math.max(0, now - woke) / 8000 - k) * 6, 0, 1));
    pointer.x = b[0] + (a[0] - b[0]) * t + .012 * Math.sin(now * .0011); pointer.y = b[1] + (a[1] - b[1]) * t - .10 * Math.sin(t * Math.PI) + .012 * Math.sin(now * .0017);
  }
  // it hangs on the line from your eye through the pointer, a little nearer to you than his head is
  const nx = pointer.x * 2 - 1, ny = 1 - pointer.y * 2, ray = norm(add(times(cam.toward, -1), add(times(cam.x, (nx - cam.shift[0]) * size[0] / size[1] / cam.f), times(cam.y, (ny - cam.shift[1]) / cam.f))));
  const depth = Math.max(cam.dist * .2, dot(sub(headAt, cam.eye), times(cam.toward, -1)) - 520), at = add(cam.eye, times(ray, depth / -dot(ray, cam.toward))), k = 1 - Math.pow(.0000001, dt / 1000);
  lamp.at = lamp.at.map((v, i) => v + (at[i] - v) * k); lamp.on += ((awake ? 1 : 0) - lamp.on) * (1 - Math.pow(.02, dt / 1000));
  if (awake && now - told > 40) { told = now; const d = turn(norm(sub(lamp.at, headAt)), times(nod.r, -1)); worker.postMessage({ look: unframe(d) }); }
}
// His head turns to where his own eye cells say the light is. That rule is mine; what the cells say is not.
function moveBody(now, dt) {
  const s = dt / 1000; let want = [0, 0, 0];
  if (aim && sure > 1.2) { const L = frame.slice(0, 3), U = frame.slice(4, 7), F = frame.slice(8, 11), d = turn(norm([dot(L, aim), dot(U, aim), dot(F, aim)]), nod.r); want = [clamp(-Math.asin(clamp(d[1], -1, 1)) * .55, -.32, .42), clamp(Math.atan2(d[0], Math.max(.05, d[2])) * .62, -.62, .62), 0]; want[2] = -want[1] * .28; nod.want = want; }
  else if (nod.want && firing < .3) nod.want = times(nod.want, Math.pow(.6, s));
  want = nod.want || want; for (let k = 0; k < 3; k++) { nod.v[k] += ((want[k] - nod.r[k]) * 46 - nod.v[k] * 11) * s; nod.r[k] += nod.v[k] * s; }
  const bend = {}; let twist = 0, tail = 0;
  for (const m of muscles) {
    m.v += m.hits / Math.sqrt(m.n) * 2.1; m.hits = 0; m.v += (-m.x * 60 - m.v * 9) * s; m.x = clamp(m.x + m.v * s, -.8, 1.5);
    if (m.g === 'neck') twist += m.x * (m.side === 'left' ? 1 : -1); else if (m.g === 'abdomen') tail += m.x; else for (const j in PULLS[m.g]) { const n = j === 'rostrum' || j === 'haustellum' ? j : j + '_' + m.side; bend[n] = (bend[n] || 0) + PULLS[m.g][j] * m.x; }
  }
  const breath = Math.sin(now * .0021) * .012; for (const k of ['', '_2', '_3', '_4', '_5']) bend['abdomen' + k] = breath - tail * .03;
  bend.antenna_left = Math.sin(now * .0013) * .06; bend.antenna_right = Math.sin(now * .0011 + 1) * .06;
  const r = [nod.r[0], nod.r[1] + twist * .05, nod.r[2]]; body.now = pose(bend, r); headAt = add(neck, turn([0, 30, 260], r)); return r;
}

// --- drawing ------------------------------------------------------------------------------------------------------------
let last = performance.now(), alone = 0, fresh = 0, turnOf = 0, slice = 0, slowFrames = 0, checked = false, lastCam = '', restart = 0;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const tune = { fog: .016, fogSlice: 260000, solidMost: 420000, gain: 1, speed: 46 };
function thread(p, cam, r) {
  gl.useProgram(p); gl.uniformMatrix4fv(p.u.uVP, false, cam.vp); gl.uniformMatrix4fv(p.u.uFrame, false, [frame[0], frame[4], frame[8], 0, frame[1], frame[5], frame[9], 0, frame[2], frame[6], frame[10], 0, frame[3], frame[7], frame[11], 1]);
  gl.uniform3fv(p.u.uOrigin, meta.origin); gl.uniform1f(p.u.uScale, meta.scale); gl.uniform3fv(p.u.uNeck, neck); gl.uniform3fv(p.u.uNod, r); gl.uniform3fv(p.u.uToward, cam.toward);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texCells); gl.uniform1i(p.u.uCells, 0);
}
const quad = (p, target, w, h, src, step) => { gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, w, h); gl.useProgram(p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(p.u.uSrc, 0); if (step) gl.uniform2f(p.u.uStep, step[0], step[1]); gl.drawArrays(gl.TRIANGLES, 0, 3); };
function draw(now) {
  requestAnimationFrame(draw);
  if (gl.isContextLost()) return;
  if (!checked) { if (parallel && !Object.values(prog).every(p => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) return; for (const k in prog) prog[k].check(); checked = true; last = now; }
  const dt = clamp(now - last, 1, 100), w = size[0], h = size[1]; last = now;
  // with nobody there, the view goes slowly round him
  alone += ((ready && now - Math.max(pointer.t, woke) > 16000 && !view.touched ? 1 : 0) - alone) * (1 - Math.exp(-dt / 4000));
  view.sway = still.matches ? 0 : Math.sin(now * .00016) * .05 - alone * .55 * Math.sin((now - woke) * .00012);
  clock += dt / SLOW; clock += (flyClock - clock) * (Math.abs(flyClock - clock) > 6 ? 1 : .06);
  const plain = camera(); moveLamp(now, dt, plain); const r = moveBody(now, dt), n = ++turnOf % 16 + 1, cam = camera((halton(n, 2) - .5) * 2 / w, (halton(n, 3) - .5) * 2 / h);
  // how much of the last pictures to keep: nearly all while the view holds, little while it turns
  const move = size3(sub(plain.eye, lastCam || plain.eye)) / plain.dist * h; lastCam = plain.eye; const speed = Math.max(move, (size3(nod.v) * 250 / plain.dist) * h * dt / 1000);
  fresh = speed > 1.2 ? Math.min(fresh, 3) : fresh + 1; const keep = Math.max(1 / (fresh + 1), clamp(.06 + speed * .22, .06, .65));

  gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, fb.now); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  // his far side first, faint, so the nervous system lies in front of it
  const rise = ease(clamp((now - (dressed || (dressed = now))) / 1600, 0, 1)), S = prog.skin; gl.useProgram(S); gl.bindVertexArray(vaoSkin);
  gl.uniformMatrix4fv(S.u.uVP, false, cam.vp); gl.uniform1f(S.u.uSize, body.size); gl.uniform4fv(S.u.uPart, rows); gl.uniform3fv(S.u.uEye, cam.eye); gl.uniform3fv(S.u.uLamp, lamp.at); gl.uniform1f(S.u.uLampOn, lamp.on); gl.uniform1f(S.u.uSeen, clamp(seen / 60, 0, 1)); gl.uniform1f(S.u.uRise, rise);
  const a = partIndex.abdomen, inside = vaoAll ? clamp((now - born) / 4000, 0, 1) * (1 - .6 * dim) : 0; gl.uniform2f(S.u.uTail, a, a + 6); lit = lit.map((v, i) => v + (clamp(blaze[i], 0, 1.6) - v) * .12); const inner = [[...add(neck, turn([0, 20, 240], r)), inside * (.22 + lit[0])], [neck[0], neck[1] + 250, neck[2] - 360, inside * (.16 + lit[1])]]; gl.uniform4f(S.u.uBrain, ...inner[0]); gl.uniform4f(S.u.uCord, ...inner[1]);
  gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST); gl.uniform1f(S.u.uBack, .5); gl.drawElements(gl.TRIANGLES, wingAt, gl.UNSIGNED_INT, 0); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
  if (vaoAll) {
    const P = prog.thread, grown = still.matches ? 9e9 : Math.pow(clamp((now - born) / 5200, 0, 1), 2.3) * 2600, all = parts.index.length, solid = parts.solid; thread(P, cam, r);
    gl.uniform3fv(P.u.uEye, cam.eye); gl.uniform3fv(P.u.uLamp, lamp.at); gl.uniform1f(P.u.uLampOn, lamp.on); gl.uniform1f(P.u.uGrown, grown >= 2600 ? 9e9 : grown);
    gl.bindVertexArray(vaoAll); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.uniform1f(P.u.uGlow, 0);
    const close = budget(plain); gl.drawElements(gl.LINE_STRIP, Math.min(solid, tune.solidMost * close) | 0, gl.UNSIGNED_INT, 0);
    // everybody else, a slice at a time, as light
    gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); const m = Math.min(tune.fogSlice * close | 0, all - solid), from = solid + slice; slice = slice + m >= all - solid ? 0 : slice + m; const count = Math.min(m, all - from);
    gl.uniform1f(P.u.uGlow, tune.fog * (all - solid) / count); gl.drawElements(gl.LINE_STRIP, count, gl.UNSIGNED_INT, from * 4); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  }
  gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, keep); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); gl.bindVertexArray(null); quad(prog.keep, fb.threads, w, h, tx.now); gl.disable(gl.BLEND);

  gl.bindFramebuffer(gl.FRAMEBUFFER, fb.now); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(S); gl.bindVertexArray(vaoSkin); gl.uniform1f(S.u.uBack, 0); gl.enable(gl.DEPTH_TEST);
  gl.colorMask(false, false, false, false); gl.depthFunc(gl.LESS); gl.drawElements(gl.TRIANGLES, wingAt, gl.UNSIGNED_INT, 0); gl.colorMask(true, true, true, true);
  gl.depthMask(false); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawElements(gl.TRIANGLES, wingAt, gl.UNSIGNED_INT, 0); gl.drawElements(gl.TRIANGLES, body.index.length - wingAt, gl.UNSIGNED_INT, wingAt * 4);
  gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.blendColor(0, 0, 0, keep); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); gl.bindVertexArray(null); quad(prog.keep, fb.skin, w, h, tx.now); gl.disable(gl.BLEND);

  gl.bindFramebuffer(gl.FRAMEBUFFER, fb.fire); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  if (vaoAll) { gather(fireList.length * budget(plain)); fires(plain, r); picks(now, plain, r); }
  { const D = prog.dust; gl.useProgram(D); gl.uniformMatrix4fv(D.u.uVP, false, plain.vp); gl.uniform3fv(D.u.uLamp, lamp.at); gl.uniform1f(D.u.uTime, still.matches ? 0 : now * .001); gl.uniform1f(D.u.uOn, lamp.on * (1 - .8 * dim)); gl.uniform1f(D.u.uPx, h * plain.f * .5); gl.drawArrays(gl.POINTS, 0, 320); }
  if (lamp.on > .01) { const L = prog.lamp; gl.useProgram(L); gl.uniformMatrix4fv(L.u.uVP, false, plain.vp); gl.uniform3fv(L.u.uAt, lamp.at); gl.uniform1f(L.u.uSize, .54); gl.uniform2f(L.u.uAspect, h / w, 1); gl.uniform1f(L.u.uOn, lamp.on * (1 - .9 * dim)); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  gl.disable(gl.BLEND);

  const bw = Math.max(2, w >> 2), bh = Math.max(2, h >> 2), cw = Math.max(2, w >> 4), ch = Math.max(2, h >> 4);
  quad(prog.bright, fb.b1, bw, bh, tx.fire, [1 / w, 1 / h]); quad(prog.blur, fb.b2, bw, bh, tx.b1, [1 / bw, 0]); quad(prog.blur, fb.b1, bw, bh, tx.b2, [0, 1 / bh]);
  quad(prog.bright, fb.c2, cw, ch, tx.b1, [1 / bw, 1 / bh]); quad(prog.blur, fb.c1, cw, ch, tx.c2, [1.4 / cw, 0]); quad(prog.blur, fb.c2, cw, ch, tx.c1, [0, 1.4 / ch]);
  const Q = prog.show; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.useProgram(Q);
  [['uThreads', tx.threads], ['uSkin', tx.skin], ['uFire', tx.fire], ['uNear', tx.b1], ['uWide', tx.c2]].forEach(([k, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(Q.u[k], i); });
  const mid = onto(plain, [0, 0, 0]); gl.uniform2f(Q.u.uMid, mid[0] * .5 + .5, mid[1] * .5 + .5); gl.uniform2f(Q.u.uSize, w, h); gl.uniform1f(Q.u.uTime, now * .001); gl.uniform1f(Q.u.uDark, rise); gl.uniform1f(Q.u.uQuiet, 1 - .72 * dim);
  gl.uniform2f(Q.u.uShift, ...plain.shift); gl.uniform3fv(Q.u.uEye, plain.eye); gl.uniform3fv(Q.u.uX, plain.x); gl.uniform3fv(Q.u.uY, plain.y); gl.uniform3fv(Q.u.uToward, plain.toward); gl.uniform1f(Q.u.uLens, plain.f); gl.uniform3fv(Q.u.uLamp, lamp.at); gl.uniform1f(Q.u.uLampOn, lamp.on); gl.uniform1f(Q.u.uFloor, ground);
  const at = n => { const m = body.now[partIndex[n]]; return [m[3], m[7], m[11]]; }; gl.uniform4fv(Q.u.uBall, [...headAt, 330, ...at('thorax'), 420, ...at('abdomen_3'), 420, ...at('abdomen_5'), 330]); gl.uniform4f(Q.u.uBrain, ...inner[0]); gl.uniform4f(Q.u.uCord, ...inner[1]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  // too slow for this machine: draw fewer threads first, then fewer dots
  slowFrames = clamp(slowFrames + (dt > 37 ? 1 : -1), 0, 50); if (slowFrames >= 45 && now - restart > 4000) { slowFrames = 0; restart = now; if (tune.solidMost > 130000) { tune.solidMost *= .6; tune.fogSlice = Math.max(70000, tune.fogSlice * .6); } else if (sharp > .35) { sharp *= .7; resize(); } }
}
// Threads cost by their length on the screen. The closer the view, the longer they are and the fewer it takes to fill it.
const budget = cam => clamp(Math.pow(cam.dist / 3600, 1.6), .09, 1);
let dressed = 0, dim = 0, lit = [0, 0]; const blaze = [0, 0];                // how hard the brain and the nerve cord are firing
function gather(most) {                                            // the wires of every cell that has fired lately, and how bright each still is
  const keep = []; fireN = 0;
  for (let k = active.length - 1; k >= 0; k--) {
    const i = active[k]; if (clock - state[i * 4] > 75) { stamp[i] = 0; state[i * 4 + 1] = 0; continue; } keep.push(i);
    const c = parts.count[i]; if (fireN + c < most) { fireList.set(parts.index.subarray(parts.first[i], parts.first[i] + c), fireN); fireN += c; }
  }
  active = keep.reverse();
}
function fires(cam, r) {
  if (!fireN) return;
  gl.bindVertexArray(vaoFire); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, fireList, 0, fireN); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texState); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TEXW, texH, gl.RGBA, gl.FLOAT, state);
  const P = prog.fire; thread(P, cam, r); gl.uniform1i(P.u.uState, 1); gl.uniform1f(P.u.uNow, clock); gl.uniform1f(P.u.uSpeed, tune.speed); gl.uniform1f(P.u.uGain, tune.gain * (1 - .86 * dim) / (1 + active.length / 3200)); gl.drawElements(gl.LINE_STRIP, fireN, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null);
}

// --- one cell picked out ---------------------------------------------------------------------------------------------------
let partsU16, partsU32, picked = null; const PICKFOR = 9000;
const PLACES = { ol_sensory: 'eye', ol_intrinsic: 'optic lobe', visual_projection: 'from eye to brain', visual_centrifugal: 'from brain to eye', cb_intrinsic: 'brain', cb_sensory: 'sense cell, head', cb_motor: 'muscle cell, head', cb_endocrine: 'gland cell, brain', descending_neuron: 'from brain to body', ascending_neuron: 'from body to brain', vnc_intrinsic: 'nerve cord', vnc_sensory: 'sense cell, body', vnc_motor: 'muscle cell, body', sensory_ascending: 'sense cell, body to brain' };
function showPick() {
  const { i, to } = picked, cls = meta.classes[cells[i * 8 + 2]], side = [, 'left', 'right'][cells[i * 8 + 3]] || '', sign = cells[i * 8 + 1];
  picked.reach = new Set(to); picked.name = [meta.types[kindOf(i)] || 'unnamed', (PLACES[cls] || cls.replace(/_/g, ' ')) + (side ? ', ' + side : '')]; picked.how = sign === 2 ? ', excites ' : sign === 0 ? ', quiets ' : '';
  let at = 0; const put = c => { const n = parts.count[c]; if (at + n > fireList.length) return; gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, at * 4, parts.index, parts.first[c], n); at += n; };
  gl.bindVertexArray(vaoPick); put(i); pickN = [at, 0]; for (const c of to.subarray(0, 400)) put(c); pickN[1] = at - pickN[0]; gl.bindVertexArray(null);
}
function picks(now, cam, r) {
  const age = picked ? now - picked.t : 1e9, on = age < PICKFOR ? 1 : 0; dim += (on - dim) * .09; lean += (on * (still.matches ? 0 : 1) - lean) * .035;
  if (picked && age > PICKFOR + 900) { picked = null; tag.classList.remove('on'); }
  if (!picked) return;
  const lines = [picked.name[0], picked.name[1], picked.to.length ? 'connects to ' + picked.to.length + (picked.to.length === 1 ? ' cell' + (picked.how && picked.how + 'it') : ' cells' + (picked.how && picked.how + 'them')) : 'has no strong connection to another cell']; const text = lines.join('\n'); if (tag.textContent !== text) tag.textContent = text;
  const P = prog.pick, out = clamp((PICKFOR + 700 - age) / 700, 0, 1); thread(P, cam, r); gl.bindVertexArray(vaoPick); gl.uniform1f(P.u.uMix, 0); gl.uniform2f(P.u.uShift, 0, 0);
  if (pickN[1]) { gl.uniform1f(P.u.uReach, Math.max(0, age - 900) * .75); gl.uniform1f(P.u.uLevel, out * clamp(.95 * Math.pow(60 / Math.max(60, picked.to.length), .85), .12, .95)); gl.drawElements(gl.LINE_STRIP, pickN[1], gl.UNSIGNED_INT, pickN[0] * 4); }
  gl.uniform1f(P.u.uMix, .88); gl.uniform3f(P.u.uTint, 1, .93, .74); gl.uniform1f(P.u.uReach, age * 1.1); gl.uniform1f(P.u.uLevel, out * (.60 + .2 * Math.exp(-age / 500)));
  const t = 1.15 * (size[1] / innerHeight); for (const [x, y] of [[0, 0], [t, 0], [-t, 0], [0, t], [0, -t], [t, t], [-t, -t]]) { gl.uniform2f(P.u.uShift, x * 2 / size[0], y * 2 / size[1]); gl.drawElements(gl.LINE_STRIP, pickN[0], gl.UNSIGNED_INT, 0); }
  gl.bindVertexArray(null);
}
// Which thread is under the pointer: every point is put on the screen and the nearest wins, sharp threads before the glow behind them,
// near ones before far ones, and cells that reach hardly anybody last. The points are taken in the order they lie in memory.
function cellAt(cx, cy) {
  const cam = camera(), v = cam.vp, s = 1 / meta.scale, o = meta.origin, R = about(neck, nod.r), W = innerWidth, H = innerHeight, reach = 15, bend = neck[2] - 30, sharpTo = tune.solidMost * budget(cam);
  const col = (m, c) => [v[c] * m[0] + v[4 + c] * m[4] + v[8 + c] * m[8], v[c] * m[1] + v[4 + c] * m[5] + v[8 + c] * m[9], v[c] * m[2] + v[4 + c] * m[6] + v[8 + c] * m[10], v[c] * m[3] + v[4 + c] * m[7] + v[8 + c] * m[11] + v[12 + c]];
  const head = join(R, frame), a = [col(frame, 0), col(frame, 1), col(frame, 3)], b = [col(head, 0), col(head, 1), col(head, 3)].flat(), c = a.flat();   // straight from the file's numbers to the screen, for the body and for the turned head
  const u16 = partsU16, u32 = partsU32, n = meta.points, [fx, fy, fz, f0] = frame.slice(8, 12); let best = -1, least = reach * reach + 90;
  for (let i = 0, k = 0; i < n; i++, k += 6) {
    const x = u16[k] * s + o[0], y = u16[k + 1] * s + o[1], z = u16[k + 2] * s + o[2], m = fx * x + fy * y + fz * z + f0 > bend ? b : c, w = m[8] * x + m[9] * y + m[10] * z + m[11];
    const dx = ((m[0] * x + m[1] * y + m[2] * z + m[3]) / w * .5 + .5) * W - cx; if (dx > reach || dx < -reach || w < 0) continue;
    const dy = (.5 - (m[4] * x + m[5] * y + m[6] * z + m[7]) / w * .5) * H - cy; if (dy > reach || dy < -reach) continue;
    const id = u32[i * 3 + 2] & 262143, d = dx * dx + dy * dy + (parts.first[id] < sharpTo ? 0 : 60) + (degree[id] < 3 ? 90 : 0) + clamp((w - cam.dist) * .06, -24, 24);
    if (d < least) { least = d; best = id; }
  }
  return best;
}
// No thread there: then it was his outside that was touched, and the bristles nearest to the finger feel it.
function touchAt(cx, cy) {
  const cam = camera(); let best = '', least = 90;
  for (const [name, feel] of [['head', 'bristle head'], ['wing_left', 'wing bristle'], ['wing_right', 'wing bristle'], ...['T1', 'T2', 'T3'].flatMap(t => ['left', 'right'].flatMap(s => ['femur_', 'tibia_', 'tarsus3_'].map(p => [p + t + '_' + s, 'leg bristle'])))]) {
    const m = body.now[partIndex[name]]; if (!m) continue; const p = onto(cam, name === 'head' ? headAt : [m[3], m[7], m[11]]), d = Math.hypot((p[0] * .5 + .5) * innerWidth - cx, (.5 - p[1] * .5) * innerHeight - cy); if (d < least) { least = d; best = feel; }
  }
  return best;
}

// --- hands -------------------------------------------------------------------------------------------------------------------
const fingers = new Map(); let travelled = 0, hintGoes = 0, tagGoes = 0;
const place = e => { pointer.x = e.clientX / innerWidth; pointer.y = e.clientY / innerHeight; pointer.t = performance.now(); if (!hintGoes && ready) hintGoes = setTimeout(() => hint.classList.remove('on'), 14000); };
const swing = (dx, dy) => { view.touched = 1; view.yaw -= dx * .006; view.pitch = clamp(view.pitch + dy * .006, -1.2, 1.35); };
const zoom = (k, cx = innerWidth / 2, cy = innerHeight / 2) => {
  view.touched = 1; const was = view.dist; view.dist = clamp(view.dist * k, 260, (view.home || 4000) * 1.6);   // towards whatever is under the pointer
  const cam = camera(), g = (was - view.dist) / cam.f; view.at = add(view.at, add(times(cam.x, (cx / innerWidth * 2 - 1 - view.shift[0]) * g * innerWidth / innerHeight), times(cam.y, (1 - cy / innerHeight * 2 - view.shift[1]) * g))); const far = size3(view.at); if (far > 1500) view.at = times(view.at, 1500 / far);
  if (view.dist > (view.home || 4000)) view.at = times(view.at, .9);
};
canvas.addEventListener('pointerdown', e => { place(e); if (!fingers.size) travelled = 0; fingers.set(e.pointerId, [e.clientX, e.clientY]); try { canvas.setPointerCapture(e.pointerId); } catch {} });
canvas.addEventListener('pointermove', e => {
  const was = fingers.get(e.pointerId); if (!was) { place(e); return; }
  const dx = e.clientX - was[0], dy = e.clientY - was[1]; travelled += Math.abs(dx) + Math.abs(dy);
  if (fingers.size === 2) { const o = [...fingers].find(([k]) => k !== e.pointerId)[1], a = Math.hypot(was[0] - o[0], was[1] - o[1]), b = Math.hypot(e.clientX - o[0], e.clientY - o[1]); swing(dx * .5, dy * .5); if (a > 20 && b > 20) zoom(a / b, (e.clientX + o[0]) / 2, (e.clientY + o[1]) / 2); }
  else if (e.pointerType === 'touch') place(e);                 // one finger carries the light, two turn him
  else if (travelled > 6) { swing(dx, dy); place(e); }
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
});
const lift = (e, off) => {
  const had = fingers.delete(e.pointerId); try { canvas.releasePointerCapture(e.pointerId); } catch {}
  if (off || !had || fingers.size || travelled > 6 || !ready) return;
  const i = cellAt(e.clientX, e.clientY); if (i >= 0) { worker.postMessage({ poke: i }); label(e.clientX, e.clientY); return; }
  const feel = touchAt(e.clientX, e.clientY); if (feel) worker.postMessage({ touch: feel });
};
canvas.addEventListener('pointerup', e => lift(e, false)); canvas.addEventListener('pointercancel', e => lift(e, true));
function label(x, y) {
  if (innerWidth < 640) { hint.classList.remove('on'); Object.assign(tag.style, { left: '1rem', right: '1rem', textAlign: 'center', top: '80%' }); tag.classList.add('on'); return; }      // on a phone, under him instead of over him
  const right = x > innerWidth * .62; tag.style.left = right ? '' : x + 26 + 'px'; tag.style.right = right ? innerWidth - x + 26 + 'px' : ''; tag.style.textAlign = right ? 'right' : 'left'; tag.style.top = clamp(y - 30, 12, innerHeight - 90) + 'px'; tag.classList.add('on'); }
addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 24 : 1), -240, 240) * .0012), e.clientX, e.clientY); }, { passive: false });
addEventListener('keydown', e => {
  const k = { ArrowLeft: [-18, 0], ArrowRight: [18, 0], ArrowUp: [0, -18], ArrowDown: [0, 18] }[e.key];
  if (k) { swing(...k); e.preventDefault(); } else if (e.key === ' ' && e.target === document.body) { worker.postMessage({ touch: 'wind' }); e.preventDefault(); }
  else if (e.key === '+' || e.key === '=') zoom(.88); else if (e.key === '-') zoom(1.14);
});
document.addEventListener('visibilitychange', () => { worker.postMessage({ hush: document.hidden ? 1 : 0 }); Sound.rest(document.hidden); });
const ears = $('ears'); ears.addEventListener('click', () => { ears.textContent = Sound.toggle() ? 'sound on' : 'sound off'; ears.setAttribute('aria-pressed', Sound.on); });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); worker.postMessage({ hush: 1 }); hint.classList.remove('on'); say('The browser took the picture away. Reload to get the fly back.'); });
const touch = matchMedia('(hover: none)').matches;
hint.innerHTML = 'These are the real nerve cells of one male fruit fly, all 166,694 of them, joined by every connection of five synapses or more: 72% of his synapses. He runs forty times slower than life. <b>' + (touch ? 'Drag the light' : 'Move the light') + '</b> and he sees it. <b>' + (touch ? 'Tap' : 'Click') + ' a thread</b> to fire that one cell.';
const greet = setInterval(() => { if (trouble) { clearInterval(greet); return; } if (ready && performance.now() > woke + 1200) { clearInterval(greet); hint.classList.add('on'); } }, 200);

})();
