'use strict';
const $ = s => document.querySelector(s);
const canvas = $('#c'), G = GLX(canvas);
if (!G) { $('#no').hidden = false; throw Error('needs WebGL2 with float targets'); }
const { gl, use, to, draw } = G;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const TAU = Math.PI * 2, R = 7.7, TANX = .5143, TANY = .28929, D0 = R * 4.8 / .55;
const A = { jar: [.7792, .7216], lantern: [.57892, .75085], win: [.215, .36], moon: [.60, .24], handle: [.43082, .43688] };

/* ---------- plates ---------- */
const PL = {}, plateWait = {};
window.PLATE = (name, L, k, uri) => { const im = new Image(); im.onload = () => { const t = G.tex(im.width, im.height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); PL[name] = { t, k: [L, k] }; (plateWait[name] || []).forEach(f => f()); }; im.src = uri; };
const loadPlates = names => Promise.all(names.map(n => PL[n] ? 0 : new Promise(r => { (plateWait[n] ||= []).push(r); if (plateWait[n].length === 1) { const s = document.createElement('script'); s.src = `plates/${n}.js`; document.head.append(s); } })));
const TOOL = {}; window.SPRITE = (name, uri) => { const im = new Image(); im.onload = () => { TOOL[name] = { t: G.tex(im.width, im.height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im, { mip: true }), a: 0, on: 0, x: 0, y: 0, w: 0 }; }; im.src = uri; };
const blackPlate = { t: G.tex(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])), k: [1, 1] };
const plate = n => PL[n] || blackPlate;

/* ---------- programs ---------- */
// The corridor needs four small programs; the heavy ones compile behind the door while nobody is looking.
const SRC = { room: [VERT, ROOM], down: [VERT, DOWN], up: [VERT, UP], final: [VERT, FINAL], gran: [VERT, GRAN], halo: [VERT, HALO], sun: [VERT, SUN], loop: [LOOPV, LOOPF, ['p', 'q', 'd']], flower: [VERT, FLOWER], cme: [VERT, CME], land: [VERT, LAND], tool: [TOOLV, TOOLF] };
const raw = {}, begin = k => raw[k] ||= G.start(...SRC[k]); ['room', 'down', 'up', 'final'].forEach(begin);
const P = {}; for (const k in SRC) Object.defineProperty(P, k, { get: () => { const v = G.finish(begin(k)); Object.defineProperty(P, k, { value: v }); return v; }, configurable: true });
const par = gl.getExtension('KHR_parallel_shader_compile'), compiled = async () => { for (const k in SRC) { begin(k); while (par && !gl.getProgramParameter(raw[k], par.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 40)); P[k]; } };
const N = G.tex(512, 512, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, NOISE(512), { mip: true, wrap: true });
const gran = G.target(1024, 1024, false, { mip: true, wrap: true });

/* ---------- state ---------- */
const S = {
  scene: 'door', E: 1, bloom: .16, white: 0, black: 1, vig: .35, sat: 1.04,
  view: { x: .5, y: .5, z: 1 }, open: 0, door: 1, amb: 1,
  sun: 0, L: 1, D: D0, near: 0, tilt: 0, az: 0, tx: 0, ty: 0, breath: 1, flare: 0, flarePos: [3, 2], cme: 0, shock: 0, cx: 0, cy: 0,
  spot: 1, e: .62, aur: 0, loops: 0, loopCol: [1, .45, .2],
  lens: 0, lx: 0, ly: 0, lr: .46, mag: 1.55, filter: 0, prev: 0, wipe: 1, fold: 0, foldOn: 0, trace: 0,
  cut: 0, dig: 0, hole: 1, ph: 0, px: 0, py: 0, iso: 0,
  jar: 0, fx: 0, fy: 0, fr: .03, fTilt: 0, fRot: 0, fGain: 0, fIso: 1, glow: 0,
  moon: 0, flame: 0, dawn: 0, sunY: 1.3, sunR: .58, after: 0, ax: .5, ay: .5, stars: 1,
};
let T = 0, q = [1, 0, 0, 0]; // body orientation
const cutR = new Float32Array(128 * 2), seen = new Float32Array(128 * 2);
for (let i = 0; i < 128; i++) cutR[2 * i] = 1.3;
const cutT = G.tex(128, 1, gl.RG16F, gl.RG, gl.FLOAT, cutR, { wrap: true }), seenT = G.tex(128, 1, gl.RG16F, gl.RG, gl.FLOAT, seen, { wrap: true });
const upload = (t, a) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 128, 1, 0, gl.RG, gl.FLOAT, a); };

// The spot is six bundles of magnetic field poking through the surface. e runs over a fortnight.
const POLES = [[-.40, .08, .64, 3, -.55, .5, -.05], [.36, -.16, .60, 3, .45, -.5, .0], [.12, .50, .40, 2, .3, .6, .12], [-.72, -.46, .74, 1, -.6, -.3, .22], [.88, .34, .66, 1, .4, .55, .18], [.20, -.78, .60, 1, -.1, -.65, .30]];
const poles = new Float32Array(24);
const setPoles = () => POLES.forEach(([x, y, s, n, ox, oy, t0], i) => {
  const e = S.e, k = 1 - ss(.02 + t0 * .5, .62, e), late = ss(.66, 1, e), g = mix(.42, 1, ss(t0, t0 + .42, e)) * ss(t0 - .18, t0 - .02 + .05, e + .02);
  poles.set([x + ox * k * .9 + (i < 2 ? (i ? .13 : -.12) * late : ox * .12 * late), y + oy * k * .7 + (i === 2 ? .10 * late : 0), s * g * (1 + .16 * late * (i % 2 ? 1 : .6)) * S.spot, n], i * 4);
});

/* ---------- small matrix kit ---------- */
const qmul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
const qax = (x, y, z, a) => { const s = Math.sin(a / 2); return [Math.cos(a / 2), x * s, y * s, z * s]; };
const qnorm = a => { const l = Math.hypot(...a); return a.map(x => x / l); };
const qinv = (q, v) => { const [w, x, y, z] = [q[0], -q[1], -q[2], -q[3]]; const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
const spotDir = () => { const [w, x, y, z] = q; return [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]; };

/* ---------- field lines ---------- */
const NL = 220, NP = 40, loopData = new Float32Array(NL * NP * 2 * 10), loopVAO = gl.createVertexArray(), loopBuf = gl.createBuffer(), loopIdx = gl.createBuffer();
{
  const ix = new Uint16Array(NL * (NP - 1) * 6); let k = 0; for (let l = 0; l < NL; l++) for (let i = 0; i < NP - 1; i++) { const a = (l * NP + i) * 2; ix.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], k); k += 6; }
  gl.bindVertexArray(loopVAO); gl.bindBuffer(gl.ARRAY_BUFFER, loopBuf); gl.bufferData(gl.ARRAY_BUFFER, loopData.byteLength, gl.DYNAMIC_DRAW);
  [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, loopIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
}
let loopCount = 0;
const buildLoops = () => {
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  const src = []; for (let i = 0; i < 6; i++) src.push([poles[4 * i], poles[4 * i + 1], -.5, poles[4 * i + 2]]);
  const tot = src.reduce((a, b) => a + b[3], 0); if (tot < .05) { loopCount = 0; return; }
  for (const [x, y, w] of [[-2.7, -.5, .48], [2.3, 1.7, .20], [.6, -2.5, .16], [-.9, 2.4, .18], [2.6, -1.2, .12]]) src.push([x, y, -.4, -w * tot * 1.05]);
  const B = (x, y, z) => { let a = 0, b = 0, c = 0; for (const [u, v, w, m] of src) { const dx = x - u, dy = y - v, dz = z - w, r = dx * dx + dy * dy + dz * dz, k = m / (r * Math.sqrt(r)); a += dx * k; b += dy * k; c += dz * k; } const l = Math.hypot(a, b, c) + 1e-9; return [a / l, b / l, c / l]; };
  let n = 0;
  for (let tries = 0; tries < 700 && n < NL; tries++) {
    const a = rnd() * TAU, r = .25 + .95 * Math.sqrt(rnd()); let p = [r * Math.cos(a), r * Math.sin(a), 0.001]; const pts = [p]; let ok = false;
    for (let i = 0; i < 260; i++) { const h = .05 + .04 * p[2], b = B(...p), m = B(p[0] + b[0] * h * .5, p[1] + b[1] * h * .5, p[2] + b[2] * h * .5); p = [p[0] + m[0] * h, p[1] + m[1] * h, p[2] + m[2] * h]; pts.push(p); if (p[2] < 0) { ok = i > 6; break; } if (Math.hypot(...p) > 6.5) break; }
    if (!ok) continue;
    const len = pts.length - 1, id = rnd(), br = .16 + 1.15 * Math.pow(rnd(), 3), body = [];
    for (let i = 0; i < NP; i++) { const f = i / (NP - 1) * len, j = Math.min(len - 1, f | 0), t = f - j, x = mix(pts[j][0], pts[j + 1][0], t), y = mix(pts[j][1], pts[j + 1][1], t), z = Math.max(0, mix(pts[j][2], pts[j + 1][2], t)); body.push([x, y, z]); }
    for (let i = 0; i < NP; i++) { const a = body[i], b = i < NP - 1 ? body[i + 1] : a.map((v, k) => 2 * v - body[i - 1][k]); for (const sd of [-1, 1]) loopData.set([...a, ...b, i / (NP - 1), sd, id, br], ((n * NP + i) * 2 + (sd > 0 ? 1 : 0)) * 10); }
    n++;
  }
  loopCount = n; gl.bindBuffer(gl.ARRAY_BUFFER, loopBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, loopData);
};

/* ---------- targets & sizing ---------- */
let W = 0, H = 0, asp = 1, scale = 1, hdr, mips = [], sized = '';
const resize = () => {
  const dpr = Math.min(devicePixelRatio || 1, 1.5), cw = Math.round(canvas.clientWidth * dpr), ch = Math.round(canvas.clientHeight * dpr); if (!cw || !ch) return;
  const w = Math.max(2, Math.round(cw * scale)), h = Math.max(2, Math.round(ch * scale)), key = cw + '.' + ch + '.' + w; if (key === sized) return; sized = key;
  canvas.width = cw; canvas.height = ch; W = w; H = h; asp = w / h; G.drop(hdr); mips.forEach(G.drop); hdr = G.target(w, h); mips = [];
  let a = w, b = h; for (let i = 0; i < 7 && Math.min(a, b) > 8; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); mips.push(G.target(a, b)); }
};
// plate coordinates (0..1, y down) <-> screen; the plates are 16:9 and always cover
const base = () => asp < 16 / 9 ? [asp / (16 / 9), 1] : [1, (16 / 9) / asp];
const viewVec = (px = 0, py = 0) => { const b = base(), w = b[0] / S.view.z, h = b[1] / S.view.z; return [clamp(S.view.x + px, w / 2, 1 - w / 2), clamp(S.view.y + py, h / 2, 1 - h / 2), w, h]; };
const p2n = (u, v) => { const [x, y, w, h] = vv; return [(u - x) / w * 2, -(v - y) / h * 2]; };
let vv = [.5, .5, 1, 1];

/* ---------- drawing ---------- */
const M = { x: 0, y: 0, nx: 0, ny: 0, down: false, sx: 0, sy: 0 };
let camEye = [0, 0, D0], camMat = new Float32Array(9), tan = [TANX, TANY], ctr = [0, 0];
const placeCamera = () => {
  const b = base(); tan = [TANX * b[0], TANY * b[1]]; ctr = [S.cx, S.cy];
  const d = S.D - R, st = Math.sin(S.tilt), ct = Math.cos(S.tilt), sa = Math.sin(S.az), ca = Math.cos(S.az);
  const T0 = [S.tx, S.ty, Math.sqrt(Math.max(1, R * R - S.tx * S.tx - S.ty * S.ty))];
  const f = [-sa * st, ca * st, -ct], up = [-sa * ct, ca * ct, st], rt = [ca, sa, 0]; // orbiting the spot
  const e = [T0[0] - f[0] * d, T0[1] - f[1] * d, T0[2] - f[2] * d];
  camEye = qinv(q, e); const r = qinv(q, rt), u = qinv(q, up), w = qinv(q, f); camMat.set([...r, ...u, ...w]);
};
// screen ndc -> spot plane coordinates (used for tracing and cutting)
const pick = (x, y) => {
  let l = [(x - ctr[0]) * tan[0], (y - ctr[1]) * tan[1], 1]; const n = Math.hypot(...l), m = camMat; l = l.map(v => v / n);
  const rd = [0, 1, 2].map(i => m[i] * l[0] + m[3 + i] * l[1] + m[6 + i] * l[2]); const b = camEye[0] * rd[0] + camEye[1] * rd[1] + camEye[2] * rd[2], c = camEye[0] ** 2 + camEye[1] ** 2 + camEye[2] ** 2 - R * R, h = b * b - c; if (h < 0) return null;
  const t = -b - Math.sqrt(h), p = rd.map((v, i) => camEye[i] + v * t), s = Math.hypot(p[0], p[1]) + 1e-6, a = Math.acos(clamp(p[2] / R, -1, 1)) * R; return [p[0] / s * a, p[1] / s * a];
};
const scr = [];
const blendOver = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }, blendAdd = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }, blendOff = () => gl.disable(gl.BLEND);
let granTick = 0;
let granT = 0; // a quarter of the tile per frame, all four quarters at the same moment
const drawGran = (all) => { const i = granTick++ % 4; if (!i || all) granT = T; to(gran); use(P.gran, { uN: N, uT: granT }); if (!all) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, i * 256, 1024, 256); } draw(); gl.disable(gl.SCISSOR_TEST); if (i === 3 || all) { gl.bindTexture(gl.TEXTURE_2D, gran.t); gl.generateMipmap(gl.TEXTURE_2D); } };
const polesZ = new Float32Array(24);
const lensR = () => S.lr * Math.min(1, asp * 1.15);
const drawSun = () => { polesZ.set(poles); if (S.healed) for (let i = 0; i < 6; i++) polesZ[4 * i + 2] = 0;
  const lens = [S.lx, S.ly, S.lens * lensR(), 0]; placeCamera();
  const box = R * 1.02 * S.breath / Math.sqrt(Math.max(1, S.D * S.D - R * R)); // scissor to the disc when it is small
  if (S.near < .5 && S.lens === 0) { const px = box / tan[0], py = box / tan[1], x0 = (S.cx - px + 1) / 2 * W, y0 = (S.cy - py + 1) / 2 * H; gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.max(0, x0 | 0), Math.max(0, y0 | 0), Math.max(1, Math.ceil(px * W) + 2), Math.max(1, Math.ceil(py * H) + 2)); }
  blendOver();
  use(P.sun, { uN: N, uG: gran.t, uP: polesZ, uT: T, uEye: camEye, uCam: camMat, uTan: tan, uR: R, uCtr: ctr, uRes: [W, H], uNear: S.near, uBreath: S.breath, uFlare: S.flare, uFlarePos: S.flarePos, uLens: lens, uMag: S.mag, uFilter: S.filter, uPrev: S.prev, uWipe: S.wipe, uFold: S.fold, uFoldOn: S.foldOn, uCut: cutT, uCutOn: S.cut, uPlug: [S.ph, S.px, S.py, S.iso], uHole: S.hole, uDig: S.dig, uSeen: seenT, uTrace: S.trace });
  draw(); gl.disable(gl.SCISSOR_TEST);
  const L = (gain, col, ln, w) => { if (gain <= .002 || !loopCount) return; blendAdd(); use(P.loop, { uEye: camEye, uCam: camMat, uTan: tan, uCtr: ctr, uAsp: asp, uR: R, uW: w, uMag: S.mag, uLens: ln, uN: N, uT: T, uGain: gain, uCol: col }); gl.bindVertexArray(loopVAO); gl.drawElements(gl.TRIANGLES, loopCount * (NP - 1) * 6, gl.UNSIGNED_SHORT, 0); };
  L(S.loops, S.loopCol, [0, 0, 0, 0], mix(.0032, .0052, S.near));
  if (S.lens > .5 && S.filter === 3 && S.wipe > .5) L(S.lens * 2.0 * ss(.5, 1, S.wipe), [.16, 1.15, 1.25], lens, .0055);
  blendOff();
};
const drawFlower = (nx, ny, rad, gain, glow, a = {}) => { blendOver(); use(P.flower, { uN: N, uG: gran.t, uP: poles, uT: T, uBox: [nx * asp, ny, rad, 0], uRes: [W, H], uRot: S.fRot, uTilt: S.fTilt, uGain: gain, uGlow: glow, uIn: a.r || 40, uIso: S.fIso }); draw(); blendOff(); };
const render = () => {
  resize(); if (!hdr) return; setPoles(); if (S.scene !== 'door') drawGran();
  const sway = S.sway || 0, mx = M.nx * .004 * sway + Math.sin(T * .23) * .0012, my = -M.ny * .004 * sway + Math.sin(T * .31 + 1) * .0012; vv = viewVec(mx, my);
  to(hdr); blendOff();
  const near = S.scene === 'macro' && S.D < 20;
  if (S.scene === 'land') {
    const a = plate('L_moon'), b = plate('L_rise'), c = plate('L_dome'), d = plate('L_lan'), ds = S.dawn;
    use(P.land, { uA: a.t, uB: b.t, uC: c.t, uD: d.t, kA: a.k, kB: b.k, kC: c.k, kD: d.k, cA: [.30 * S.moon, .092 * S.moon, .023 * S.moon], cB: [3.2 * ds, 1.3 * ds, .42 * ds], cC: [.0011 + .20 * ds, .0016 + .12 * ds, .0034 + .11 * ds], cD: [4 * S.flame, 1.9 * S.flame, .5 * S.flame], uM: plate('L_mask').t, uL: plate('L_alpha').t, uN: N, uG: gran.t, uView: vv, uT: T, uDawn: ds, uAur: S.aur, uSun: [S.sunX, S.sunY, S.sunR, S.sun], uMoon: [S.fx, S.fy, S.fr, S.moon], uFlame: [...A.lantern, S.flame], uAspect: [asp, 1] }); draw();
    if (S.fGain > 0) { const n = p2n(S.fx, S.fy); drawFlower(n[0], n[1], S.fr * 2 / vv[3], S.fGain, 0, { r: 1 }); }
  } else {
    if (!near) {
      const door = S.door > .5, a = plate(door ? 'D_door' : 'R_sun'), b = plate(door ? 'D_amb' : 'R_win'), c = plate('R_jar'), L = S.L * (door ? 1 : 1 + S.flare * 2.2) * (.985 + .015 * Math.sin(T * 1.7) + .01 * Math.sin(T * 7.3));
      use(P.room, { uA: a.t, uB: b.t, uC: c.t, uM: plate('R_mask').t, uN: N, kA: a.k, kB: b.k, kC: c.k, cA: [L * (S.lr1 ?? 1), L * (S.lg1 ?? .82), L * (S.lb1 ?? .58)], cB: door ? [.42 * S.amb, .48 * S.amb, .44 * S.amb] : [(S.aw ? 1 : .16) * S.aur * .5 + .0006, (S.aw ? .3 : 1) * S.aur * .5 + .0009, (S.aw ? .08 : .55) * S.aur * .5 + .0016], cC: [1.0 * S.jar, .30 * S.jar, .072 * S.jar], uView: vv, uT: T, uDoor: S.door, uOpen: S.open, uAur: S.aw ? 0 : S.aur, uStars: S.stars, uKick: [0, 0] }); draw();
    } else { gl.clearColor(.002, .0015, .001, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    const flower = () => { if (S.fGain > 0) { const n = p2n(S.fx, S.fy); drawFlower(n[0], n[1], S.fr * 2 / vv[3], S.fGain, S.glow); } };
    if (S.sun) flower(); // she can pass in front of the jar
    if (S.sun) { if (!near) { // the glare around her, and the flames along the edge
        const n = [S.cx, S.cy]; halo(n); } drawSun(); if (S.cme > 0) cme(); }
    if (!S.sun) flower();
  }
  // bloom
  let src = hdr; for (const m of mips) { to(m); use(P.down, { s: src.t, px: [1 / src.w, 1 / src.h] }); draw(); src = m; }
  blendAdd(); for (let i = mips.length - 1; i > 0; i--) { to(mips[i - 1]); use(P.up, { s: mips[i].t, px: [1 / mips[i].w, 1 / mips[i].h], k: .85 }); draw(); } blendOff();
  to(null, canvas.width, canvas.height);
  use(P.final, { s: hdr.t, b: mips[0].t, uN: N, uE: S.E, uBloom: S.bloom, uT: T, uWhite: S.white, uBlack: S.black, uVig: S.vig, uSat: S.sat, uRes: [canvas.width, canvas.height], uAfter: [S.ax, S.ay, S.ar || .3, S.after], uAC: S.ac || [.2, .3, .1, 1], uCme: [.5 + S.cx / 2, .5 + S.cy / 2, 0, 0], uShock: S.shock });
  draw();
  for (const k in TOOL) { const s = TOOL[k]; if (s.a < .004) continue; blendOver(); use(P.tool, { s: s.t, uA: s.a, uQ: [s.x / innerWidth, s.y / innerHeight, s.w / innerWidth, s.w / innerHeight] }); draw(); blendOff(); }
};
const halo = n => { const rad = R / Math.sqrt(S.D * S.D - R * R) / tan[1]; blendAdd(); use(P.halo, { uN: N, uC: [n[0] * asp, n[1], rad * S.breath, S.L], uRes: [W, H], uT: T, uSpin: S.spin || 0, uFl: S.flare }); draw(); blendOff(); };
const cme = () => { const rad = R / Math.sqrt(S.D * S.D - R * R) / tan[1]; blendAdd(); use(P.cme, { uN: N, uC: [S.cx * asp, S.cy, rad, S.cme], uRes: [W, H], uT: T }); draw(); blendOff(); };

/* ---------- clockwork ---------- */
const tweens = [], timers = [], conds = [];
const ease = t => t * t * (3 - 2 * t), eout = t => 1 - (1 - t) ** 3, ein = t => t * t * t, lin = t => t, eio = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const tw = (o, k, b, d, e = ease) => { for (let i = tweens.length; i--;) if (tweens[i].o === o && tweens[i].k === k) tweens.splice(i, 1)[0].r(); return new Promise(r => tweens.push({ o, k, a: o[k], b, t: 0, d, e, r })); };
const wait = t => new Promise(r => timers.push({ t, r })), until = f => new Promise(r => conds.push({ f, r }));
let every = null, SPEED = 1;
const step = dt => {
  dt *= SPEED; T += dt;
  for (let i = tweens.length; i--;) { const w = tweens[i]; if (!w) continue; w.t = Math.min(1, w.t + dt / w.d); w.o[w.k] = mix(w.a, w.b, w.e(w.t)); if (w.t >= 1) { tweens.splice(tweens.indexOf(w), 1); w.r(); } }
  for (const t of [...timers]) if ((t.t -= dt) <= 0) { timers.splice(timers.indexOf(t), 1); t.r(); }
  M.x += (M.nx - M.x) * Math.min(1, dt * 14); M.y += (M.ny - M.y) * Math.min(1, dt * 14);
  every && every(dt);
  for (const c of [...conds]) if (c.f(dt)) { conds.splice(conds.indexOf(c), 1); c.r(); }
};
let last = 0, slow = 0, fast = 0, avg = 16, held = false;
const frame = now => {
  requestAnimationFrame(frame); if (held) return; const ms = Math.min(200, now - last); last = now; if (document.hidden) return;
  avg += (ms - avg) * .06; if (avg > 25) { slow += avg > 45 ? 4 : 1; fast = 0; } else if (avg < 18.5) { fast++; slow = 0; } else slow = fast = 0;
  if (slow > 45 && scale > .45) { scale = Math.max(.45, scale - .125); slow = 0; avg = 20; } else if (fast > 900 && scale < 1) { scale = Math.min(1, scale + .125); fast = 0; }
  step(ms / 1000); render();
};
