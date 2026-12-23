// Draws one moment of the day. Every building knows when it was born and when it died, so any hour can be drawn from scratch.
import { gl, program, set, use, texture, target, buffer, vao, clamp, mix, smooth, sub, dot, cross, norm, mul, look, perspective, ortho, invert, random } from './gl.js';
import * as G from './shaders.js';
import { EXT, EXTO } from './shaders.js';
import { makeMaps } from './maps.js';
import { rome } from './rome.js';
import { Puffs } from './puffs.js';
import { light, yearAt } from './time.js';

const NEAR = 12, FAR = 60000, FOV = 30 * Math.PI / 180, OCC = 3600;

export async function makeRenderer(canvas, d, pause, onStep) {
  const maps = await makeMaps(d, pause); onStep?.(.35);
  const P = {};
  const compile = async (k, vs, fs) => { P[k] = program(vs, fs, k); await pause(); };
  await compile('city', G.cityVS, G.cityFS); await compile('cityDepth', G.cityVS, G.depthFS); await compile('cityOcc', G.cityVS, G.occFS);
  await compile('ground', G.groundVS, G.groundFS); await compile('tree', G.treeVS, G.treeFS); await compile('treeDepth', G.treeVS, G.depthFS);
  await compile('work', G.workVS, G.workFS); await compile('workDepth', G.workVS, G.workDepthFS); await compile('workOcc', G.workVS, G.workOccFS);
  await compile('sky', G.skyVS, G.skyFS); await compile('lamp', G.lampVS, G.lampFS); await compile('car', G.carVS, G.carFS); await compile('puff', G.puffVS, G.puffFS); await compile('spark', G.sparkVS, G.sparkFS);
  await compile('down', G.skyVS, G.downFS); await compile('up', G.skyVS, G.upFS); await compile('film', G.skyVS, G.filmFS);
  onStep?.(.5);

  let works; for (const w of rome(d, maps.ground)) { works = w; await pause(); }
  works = works.finish(); onStep?.(.65); await pause();
  const puffs = new Puffs(maps.ground); puffs.dust(works.sites);

  // ---------- meshes ----------
  const house = (() => {
    const v = [], i = [], face = (f, ps) => { const o = v.length / 4; for (const p of ps) v.push(...p, f); if (ps.length === 4) i.push(o, o + 1, o + 2, o, o + 2, o + 3); else i.push(o, o + 1, o + 2); };
    face(0, [[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]].map(([a, y, b]) => [a, y, b])); face(1, [[1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]]);
    face(2, [[1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]]); face(3, [[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]]);
    face(4, [[-1, 1, 1], [1, 1, 1], [1, 2, 0], [-1, 2, 0]]); face(5, [[1, 1, -1], [-1, 1, -1], [-1, 2, 0], [1, 2, 0]]);
    face(6, [[1, 1, 1], [1, 1, -1], [1, 2, 0]]); face(7, [[-1, 1, -1], [-1, 1, 1], [-1, 2, 0]]);
    return [buffer(new Float32Array(v)), buffer(new Uint16Array(i), gl.ELEMENT_ARRAY_BUFFER), i.length];
  })();
  const leaf = (() => {
    const v = [], i = [], n = 6; for (const [y, r] of [[-.75, .55], [.05, 1], [.7, .62]]) for (let k = 0; k < n; k++) { const a = (k + (y > 0 && y < .5 ? .5 : 0)) / n * 6.283; v.push(Math.cos(a) * r, y, Math.sin(a) * r, 1); } v.push(0, 1, 0, 1);
    for (let j = 0; j < 2; j++) for (let k = 0; k < n; k++) { const a = j * n + k, b = j * n + (k + 1) % n; i.push(a, a + n, b, b, a + n, b + n); } for (let k = 0; k < n; k++) i.push(2 * n + k, 3 * n, 2 * n + (k + 1) % n);
    const o = v.length / 4; for (let k = 0; k < 3; k++) { const a = k / 3 * 6.283; v.push(Math.cos(a), 0, Math.sin(a), 0, Math.cos(a), 1, Math.sin(a), 0); } for (let k = 0; k < 3; k++) { const a = o + k * 2, b = o + (k + 1) % 3 * 2; i.push(a, a + 1, b, b, a + 1, b + 1); }
    return [buffer(new Float32Array(v)), buffer(new Uint16Array(i), gl.ELEMENT_ARRAY_BUFFER), i.length];
  })();
  const bb = buffer(new Uint8Array(d.buildings)), tb = buffer(new Uint8Array(d.trees));
  const tiles = d.tiles.map(([off, count, x, n, r, b, e, inner]) => ({ off, count, x, z: -n, y: maps.ground(x, -n), r: r + 25, b, e, inner }));
  const groves = d.treeTiles.map(([off, count, x, n, r]) => ({ off, count, x, z: -n, y: maps.ground(x, -n), r: r + 25 }));
  const tileVAO = t => t.vao ||= vao([[0, house[0], 4, 'FLOAT'], [1, bb, 2, 'SHORT', false, 16, t.off * 16, 1, true], [2, bb, 4, 'UNSIGNED_BYTE', false, 16, t.off * 16 + 4, 1, true], [3, bb, 2, 'SHORT', false, 16, t.off * 16 + 8, 1, true], [4, bb, 4, 'UNSIGNED_BYTE', false, 16, t.off * 16 + 12, 1, true]], house[1]);
  const groveVAO = t => t.vao ||= vao([[0, leaf[0], 4, 'FLOAT'], [1, tb, 2, 'SHORT', false, 12, t.off * 12, 1, true], [2, tb, 4, 'UNSIGNED_BYTE', false, 12, t.off * 12 + 4, 1, true], [3, tb, 2, 'SHORT', false, 12, t.off * 12 + 8, 1, true]], leaf[1]);

  // ground, cut into patches so that what is behind the camera is skipped
  const patch = (cells, parts, ext) => {
    const n = cells * parts + 1, v = new Float32Array(n * n * 2), out = [], ix = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { v[(j * n + i) * 2] = i / (n - 1) * 2 - 1; v[(j * n + i) * 2 + 1] = j / (n - 1) * 2 - 1; }
    for (let q = 0; q < parts; q++) for (let p = 0; p < parts; p++) {
      const s = ix.length; for (let j = q * cells; j < (q + 1) * cells; j++) for (let i = p * cells; i < (p + 1) * cells; i++) { const a = j * n + i; ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
      const c = k => ((k + .5) / parts * 2 - 1) * ext; out.push({ first: s, count: ix.length - s, x: c(p), y: 40, z: c(q), r: ext / parts * 1.5 });
    }
    return { vao: vao([[0, buffer(v), 2, 'FLOAT']], buffer(new Uint32Array(ix), gl.ELEMENT_ARRAY_BUFFER)), parts: out };
  };
  const inner = patch(24, 9, EXT), outer = patch(12, 9, EXTO); await pause();

  // street lamps along every street, lit from whenever that quarter got them
  const lamps = (() => {
    const out = [], r = random(1850);
    for (const { k, p } of d.lines) { if (k > 4) continue; let left = r() * 40; for (let i = 0; i < p.length - 2; i += 2) { const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); for (; left < L; ) { const t = left / L, x = p[i] + (p[i + 2] - p[i]) * t, n = p[i + 1] + (p[i + 3] - p[i + 1]) * t, far = Math.max(Math.abs(x), Math.abs(n)); left += far < 3000 ? 38 : far < 5500 ? 60 : k < 3 ? 75 : 95; const b = maps.yearOf(x, -n, 3); if (b > 3000 && k > 2) continue; out.push(x, n, b > 3000 ? 1962 + r() * 20 : Math.max(b + 4 + r() * 5, 1787 + Math.hypot(x + 400, n - 300) * .026 + r() * 14), r() * 100); } left -= L; } }
    return { vao: vao([[0, buffer(new Float32Array(out)), 4, 'FLOAT']]), count: out.length / 4 };
  })();
  const cars = (() => {
    const v = [], ix = []; let q = 0;
    for (const { k, p } of d.lines) { if (k > 3) continue; const n = p.length / 2; let s = 0; const seed = (q++ * .618) % 1; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = p[b * 2] - p[a * 2], dy = p[b * 2 + 1] - p[a * 2 + 1], l = Math.hypot(dx, dy) || 1; if (i) s += Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); const o = v.length / 8; for (const e of [-1, 1]) v.push(p[i * 2], p[i * 2 + 1], dx / l, dy / l, s, e, k, seed); if (i) ix.push(o - 2, o - 1, o, o, o - 1, o + 1); } }
    const b = buffer(new Float32Array(v)); return { vao: vao([[0, b, 4, 'FLOAT', false, 32, 0], [1, b, 4, 'FLOAT', false, 32, 16]], buffer(new Uint32Array(ix), gl.ELEMENT_ARRAY_BUFFER)), count: ix.length };
  })();
  const none = gl.createVertexArray(); onStep?.(.85); await pause();

  // ---------- targets ----------
  const lite = gl.getParameter(gl.MAX_TEXTURE_SIZE) < 8192, SH = lite ? 1536 : 2048;
  const shadows = [0, 1].map(() => { const t = texture(SH, SH, 'DEPTH_COMPONENT24', 'DEPTH_COMPONENT', 'UNSIGNED_INT', null, { compare: true }); return { t, fb: target(null, t), m: new Float32Array(16) }; });
  const occ = [0, 1].map(() => { const t = texture(1024, 1024, 'RGBA8', 'RGBA', 'UNSIGNED_BYTE', null, { mips: true }), z = texture(1024, 1024, 'DEPTH_COMPONENT24', 'DEPTH_COMPONENT', 'UNSIGNED_INT', null, { min: 'NEAREST', mag: 'NEAREST' }); return { t, fb: target(t, z) }; });
  let front = 0, occAt = 0, occYear = null, R = null;
  const occVP = new Float32Array([1 / OCC, 0, 0, 0, 0, 0, -1 / 900, 0, 0, 1 / OCC, 0, 0, 0, 0, 0, 1]);

  function resize(w, h) {
    if (R && R.w === w && R.h === h) return;
    if (R) { for (const t of [R.col, R.z, ...R.mips, ...R.ups]) gl.deleteTexture(t.tex); for (const f of [R.fb, R.ms, ...R.mf, ...R.uf]) gl.deleteFramebuffer(f); gl.deleteRenderbuffer(R.rc); gl.deleteRenderbuffer(R.rz); }
    const col = texture(w, h, 'RGBA16F', 'RGBA', 'HALF_FLOAT'), z = texture(w, h, 'DEPTH_COMPONENT24', 'DEPTH_COMPONENT', 'UNSIGNED_INT', null, { min: 'NEAREST', mag: 'NEAREST' });
    const ok = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES), n = Math.min(4, ok && ok.length ? ok[0] : 0);
    const rc = gl.createRenderbuffer(), rz = gl.createRenderbuffer(), ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA16F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rc);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rz); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rz);
    const mips = [], ups = []; for (let i = 1; i <= 5; i++) { const a = Math.max(2, w >> i), b = Math.max(2, h >> i); mips.push(texture(a, b, 'RGBA16F', 'RGBA', 'HALF_FLOAT')); if (i < 5) ups.push(texture(a, b, 'RGBA16F', 'RGBA', 'HALF_FLOAT')); }
    R = { w, h, col, z, fb: target(col, z), ms, rc, rz, mips, ups, mf: mips.map(t => target(t)), uf: ups.map(t => target(t)) };
  }

  // ---------- culling ----------
  const planes = m => { const r = i => [m[i], m[4 + i], m[8 + i], m[12 + i]], w = r(3), o = []; for (let i = 0; i < 3; i++) for (const s of [1, -1]) { const p = r(i).map((v, k) => w[k] + s * v), l = Math.hypot(p[0], p[1], p[2]); o.push(p.map(v => v / l)); } return o; };
  const seen = (pl, o) => { for (const p of pl) if (p[0] * o.x + p[1] * o.y + p[2] * o.z + p[3] < -o.r) return false; return true; };
  const stat = { tris: 0, calls: 0 };

  function houses(p, pl, year, eye, detail) {
    gl.useProgram(p);
    for (const t of tiles) {
      if (year < t.b || year > t.e || !seen(pl, t)) continue;
      const dist = eye ? Math.hypot(t.x - eye[0], t.y - eye[1], t.z - eye[2]) - t.r : 0, n = eye ? Math.ceil(t.count * clamp(detail / Math.max(dist, 1), .3, 1)) : t.count;
      gl.bindVertexArray(tileVAO(t)); gl.drawElementsInstanced(gl.TRIANGLES, house[2], gl.UNSIGNED_SHORT, 0, n); stat.tris += n * 14; stat.calls++;
    }
  }
  function sights(p, pl, year, eye, detail) {
    gl.useProgram(p); gl.bindVertexArray(works.vao); let a = -1, e = -1;
    const flush = () => { if (a >= 0) { gl.drawElements(gl.TRIANGLES, e - a, gl.UNSIGNED_INT, a * 4); stat.tris += (e - a) / 3; stat.calls++; } a = -1; };
    for (const s of works.sites) {
      if (year < s.b || year > s.e + 50 || !seen(pl, s) || (eye && s.r < 60 && Math.hypot(s.x - eye[0], s.y - eye[1], s.z - eye[2]) > detail * s.r / 20)) continue;
      if (s.first !== e || e - a > 150000) { flush(); a = s.first; } e = s.first + s.count;
    }
    flush();
  }
  function woods(p, pl, eye, detail) {
    gl.useProgram(p);
    for (const t of groves) { if (!seen(pl, t)) continue; const dist = Math.hypot(t.x - eye[0], t.z - eye[2]) - t.r, k = clamp(detail / Math.max(dist, 1), .22, 1), n = Math.ceil(t.count * k); set(p, { uFat: 1 / Math.sqrt(mix(1, k, .7)) }); gl.bindVertexArray(groveVAO(t)); gl.drawElementsInstanced(gl.TRIANGLES, leaf[2], gl.UNSIGNED_SHORT, 0, n); stat.tris += n * 36; stat.calls++; }
  }

  let frame = 0;
  /**
   * s: { h, t, cam: { at: [x, y, z], dist, yaw, pitch }, rate (years a second), w, h_, fade, fire, quality }
   */
  function draw(s) {
    const { w, h: H } = R, year = Math.min(yearAt(s.h), 2026.4), L = light(s.h), c = s.cam, cp = Math.cos(c.pitch), dir = [Math.sin(c.yaw) * cp, Math.sin(c.pitch), Math.cos(c.yaw) * cp];
    const at = c.at, eye = [at[0] + dir[0] * c.dist, at[1] + dir[1] * c.dist, at[2] + dir[2] * c.dist], low = maps.ground(eye[0], eye[2]) + 14; if (eye[1] < low) eye[1] = low;
    const V = look(eye, at), asp = w / H, fov = asp < 1 ? 2 * Math.atan(Math.tan(FOV / 2) * Math.min(1.5, 1 / Math.sqrt(asp))) : FOV, lens = perspective(fov, asp, NEAR, FAR), pl = [], focal = H / (2 * Math.tan(fov / 2));
    // hang the picture a little off centre, clear of the writing
    lens[8] = -(c.off?.[0] || 0); lens[9] = -(c.off?.[1] || 0); const VP = mul(lens, V); pl.push(...planes(VP));
    const q = s.quality; stat.tris = stat.calls = 0;
    const slow = clamp(s.rate * 1.1, 2.5, 16);

    const env = nightLights(year, s.h, L), smog = L.night * smooth(1930, 1985, year); L.horizon = L.horizon.map((v, i) => v + smog * [.026, .019, .017][i]); L.zenith = L.zenith.map((v, i) => v + smog * [.005, .005, .006][i]);
    const base = { uYear: year, uT: s.t % 3600, uNight: L.night, uExt: EXT, uExtO: EXTO, uHeight: maps.height, uHeightO: maps.heightO, uRiver: maps.river, uNoise: maps.noise, uUnit: d.unit, uSlow: slow, uParts: works.parts, uFat: 1 };

    // shadows: the near map one frame, the far one the next
    if (L.col[0] + L.col[2] > .01) for (let k = 0; k < 2; k++) {
      if (!s.still && frame % 2 !== k && frame > 2) continue;
      const S = shadows[k], rad = k ? clamp(c.dist * 2.0, 1500, 5200) : clamp(c.dist * .42, 220, 1300), f = norm([-dir[0], 0, -dir[2]]), push = k ? rad * .35 : rad * .12, m = [at[0] + f[0] * push, at[1], at[2] + f[2] * push];
      const far = 2600, up = Math.abs(L.dir[1]) > .98 ? [1, 0, 0] : [0, 1, 0], lv = look([m[0] + L.dir[0] * far, m[1] + L.dir[1] * far, m[2] + L.dir[2] * far], m, up);
      const px = 2 * rad / SH; lv[12] = Math.round(lv[12] / px) * px; lv[13] = Math.round(lv[13] / px) * px;
      S.m = mul(ortho(-rad, rad, -rad, rad, 0, far * 2), lv); const sp = planes(S.m), b = { ...base, uVP: S.m, uEye: eye };
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3);
      use(P.cityDepth, b); houses(P.cityDepth, sp, year, eye, (k ? 1100 : 2600) * q); if (!k || q > .7) { use(P.treeDepth, b); woods(P.treeDepth, sp, eye, (k ? 700 : 1500) * q); }
      gl.disable(gl.CULL_FACE); use(P.workDepth, b); sights(P.workDepth, sp, year, eye, (k ? 500 : 1200) * q); gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    // the city from above, a quarter at a time into the spare copy
    if (occYear === null || s.still) for (let i = 0; i < 4; i++) above(i, base, year);
    else if (occAt || Math.abs(year - occYear) > .6) { above(occAt, base, year); occAt = (occAt + 1) % 4; }

    const lit = { ...base, uVP: VP, uEye: eye, uSunPos: L.sun, uZen: L.zenith, uHor: L.horizon, uGlow: L.glow, uDir: L.dir, uCol: L.col, uMist: env.mist, uShadow0: shadows[0].t, uShadow1: shadows[1].t, uSM0: shadows[0].m, uSM1: shadows[1].m, uOcc: occ[front].t, uExtOcc: OCC, uClouds: maps.clouds, uDrift: [s.h * .23 % 1, s.h * .071 % 1],
      uFire: [puffs.fire.x, puffs.fire.y + 7, puffs.fire.z, smooth(-640, -670, year) * (.85 + .15 * Math.sin(s.t * 11) * Math.sin(s.t * 7.3)) * 1.5], uPower: env.power,
      uLamp: env.lamp, uWin: env.win, uMap: maps.map, uPx: 1, uFocal: focal };
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.ms); gl.viewport(0, 0, w, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE); use(P.work, lit, { uFlood: env.flood }); sights(P.work, pl, year, eye, 1800 * q);
    gl.enable(gl.CULL_FACE); use(P.city, lit); houses(P.city, pl, year, eye, 3400 * q);
    use(P.tree, lit); woods(P.tree, pl, eye, 1700 * q);
    use(P.ground, lit, { uField: maps.field, uFieldO: maps.fieldO, uMapO: maps.mapO, uGreenO: maps.greenO, uFlood: [smooth(64.5, 66.5, year) * smooth(73, 70, year), 0, 0] });
    for (const [g, o] of [[inner, 0], [outer, 1]]) { set(P.ground, { uOuter: o }); gl.bindVertexArray(g.vao); for (const t of g.parts) if (seen(pl, t) && !(o && Math.max(Math.abs(t.x), Math.abs(t.z)) + t.r * .7 < EXT)) { gl.drawElements(gl.TRIANGLES, t.count, gl.UNSIGNED_INT, t.first * 4); stat.tris += t.count / 3; stat.calls++; } }
    gl.disable(gl.CULL_FACE); gl.bindVertexArray(none);
    use(P.sky, lit, { uInv: invert(VP), uMoon: L.moon, uMoonUp: L.moonUp, uSpin: s.h * Math.PI / 12, uCloudT: s.h * 1.4 }); gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND); gl.depthMask(false);
    if (L.night > .01 && year > 1785) {
      gl.blendFunc(gl.ONE, gl.ONE);
      if (env.cars > 0) { use(P.car, lit, { uCars: env.cars }); gl.bindVertexArray(cars.vao); gl.drawElements(gl.TRIANGLES, cars.count, gl.UNSIGNED_INT, 0); }
      use(P.lamp, lit); gl.bindVertexArray(lamps.vao); gl.drawArrays(gl.POINTS, 0, lamps.count);
    }
    const x = norm(cross([0, 1, 0], dir)), u = cross(dir, x);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); use(P.puff, lit, { uRight: x, uUp: u }); puffs.smoke(year, s.t, s.h, eye, L);
    gl.blendFunc(gl.ONE, gl.ONE); use(P.spark, lit); puffs.sparks(s.fireworks || [], s.t);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null);

    // film
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.fb); gl.blitFramebuffer(0, 0, w, H, 0, 0, w, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, w, H, 0, 0, w, H, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindVertexArray(none); const pass = (fb, t, p, v) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, t.w, t.h); use(p, v); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    R.mips.forEach((t, i) => pass(R.mf[i], t, P.down, { uSrc: i ? R.mips[i - 1] : R.col, uFirst: i ? 0 : 1 }));
    for (let i = 3; i >= 0; i--) pass(R.uf[i], R.ups[i], P.up, { uSrc: i === 3 ? R.mips[4] : R.ups[i + 1], uAdd: R.mips[i], uK: .62 });
    pass(null, { w: canvas.width, h: canvas.height }, P.film, { uSrc: R.col, uSoft: R.ups[0], uBloom: R.ups[1], uDepth: R.z, uExposure: L.exposure * env.eyes, uFocus: Math.hypot(...sub(eye, at)), uBlur: c.blur ?? .55, uNear: NEAR, uFar: FAR, uT: s.t % 977, uFade: s.fade ?? 1, uGlowK: mix(.07, .17, L.night), uNight: L.night });
    gl.bindVertexArray(null); frame++;
    return { VP, eye, L };
  }

  function above(step, base, year) {
    const back = 1 - front, b = { ...base, uVP: occVP, uEye: [0, 900, 0] };
    gl.bindFramebuffer(gl.FRAMEBUFFER, occ[back].fb); gl.viewport(0, 0, 1024, 1024); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    if (!step) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); occYear = year; }
    if (step < 3) {
      use(P.cityOcc, b); let i = 0;
      for (const t of tiles) { if (!t.inner || i++ % 3 !== step || year < t.b || year > t.e) continue; gl.bindVertexArray(tileVAO(t)); gl.drawElementsInstanced(gl.TRIANGLES, house[2], gl.UNSIGNED_SHORT, 0, t.count); stat.calls++; }
    } else { use(P.workOcc, b); sights(P.workOcc, [], year); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, occ[back].t.tex); gl.generateMipmap(gl.TEXTURE_2D); front = back; }
  }

  /** What the town looks like after dark: oil, then gas, then electricity. */
  function nightLights(year, h, L) {
    const n = L.night, k = (a, b) => smooth(a, b, year);
    const oil = [2.6, 1.05, .30], gas = [2.4, 1.35, .50], bulb = [2.8, 1.65, .75], sodium = [3.0, 1.35, .35], led = [2.6, 2.25, 1.75], m = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
    let c = m(oil, gas, k(1850, 1858)); c = m(c, bulb, k(1888, 1912)); c = m(c, sodium, k(1958, 1972)); c = m(c, led, k(2015.6, 2018.4));
    const power = 1 - .985 * smooth(1940.2, 1940.7, year) * smooth(1944.6, 1944.35, year);     // the blackout
    const street = power * mix(mix(.10 * (1 - k(410, 560)) + .05, .16, k(1787, 1850)), 1, k(1850, 1965)) * mix(.2, 1, k(1787, 1915));
    const late = mix(1, .55, smooth(23.2, 24, h));
    const pulse = year < 1787 ? .92 + .08 * Math.sin(h * 400) : 1;
    return {
      lamp: [...c, n * street * .50 * pulse], win: [...m(oil, bulb, k(1880, 1915)).map(v => v * mix(1.1, .95, k(1880, 1915))), n * mix(mix(.12, .055, k(400, 600)), .30 * late * power, k(1884, 1916))], power,
      flood: [2.6, 1.7, .85, n * .40 * k(1925, 1960) * power], cars: n * k(1948, 1975), mist: smooth(3.4, 5.6, h) * smooth(8.6, 6.9, h) * .9 + n * .10 * (h < 4 ? 1 : .3), eyes: mix(1, mix(3.5, 1.12, k(1870, 1945)), n),
    };
  }
  resize(canvas.width, canvas.height);
  return { draw, resize, maps, works, stat, puffs, counts: { verts: works.verts, tris: works.tris, lamps: lamps.count }, size: () => R };
}
