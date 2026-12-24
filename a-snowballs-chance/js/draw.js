// Draws the table. Everything goes on from the far end to the near one, so there is no depth buffer.
import { program, target, picture, SHADERS } from './gl.js';
import { PX, LEN, RAILS, KNIVES, HOLE, cast, room, lake } from './table.js';
import { GX, GY, CELL } from './game.js';

const { sin, cos, min, max, abs, hypot, random, PI } = Math, mix = (a, b, t) => a + (b - a) * t, RAD = PI / 180;
const MOST = 900, STRIDE = 10; // sparks in the air, numbers for each

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = hypot(...a) || 1; return a.map(x => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function look(eye, to, fov, aspect, shift = 0) {
  const f = unit([to[0] - eye[0], to[1] - eye[1], to[2] - eye[2]]), r = unit(cross(f, [0, 1, 0])), u = cross(r, f), k = 1 / Math.tan(fov / 2), n = .05, z = 60, A = -(z + n) / (z - n), B = -2 * z * n / (z - n), e = [-dot(r, eye), -dot(u, eye), dot(f, eye)], x = k / aspect;
  return { eye, right: r, up: u, view: [x * r[0], k * u[0] - shift * f[0] * 0, -A * f[0], f[0], x * r[1], k * u[1], -A * f[1], f[1], x * r[2], k * u[2], -A * f[2], f[2], x * e[0], k * e[1], A * e[2] + B, -e[2]] };
}
export function project(v, p) { const w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15]; return [(v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w, (v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13]) / w]; }

// Noise that repeats: two soft layers, one in between, and one of plain dust.
function grain() {
  const N = 256, d = new Uint8Array(N * N * 4), layer = (cells, octaves) => { const o = new Float32Array(N * N); let sum = 0; for (let q = 0; q < octaves; q++) { const c = cells << q, g = Float32Array.from({ length: c * c }, random), a = .5 ** q; sum += a; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * c, v = y / N * c, i = u | 0, j = v | 0, s = u - i, t = v - j, S = s * s * (3 - 2 * s), T = t * t * (3 - 2 * t), at = (a, b) => g[(b % c) * c + a % c]; o[y * N + x] += a * mix(mix(at(i, j), at(i + 1, j), S), mix(at(i, j + 1), at(i + 1, j + 1), S), T); } } return o.map(x => max(0, min(1, (x / sum - .5) * 1.7 + .5))); };
  const a = layer(4, 5), b = layer(16, 4), c = layer(9, 5); for (let i = 0; i < N * N; i++) { d[i * 4] = a[i] * 255; d[i * 4 + 1] = b[i] * 255; d[i * 4 + 2] = c[i] * 255; d[i * 4 + 3] = random() * 255; } return new ImageData(new Uint8ClampedArray(d.buffer), N, N);
}

export async function createDrawing(gl) {
  const get = async f => { const r = await fetch('art/' + f); if (!r.ok) throw new Error('art/' + f + ' did not arrive'); return r; }, load = async f => createImageBitmap(await (await get(f)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const P = Object.fromEntries(Object.entries(SHADERS).map(([k, [v, f]]) => [k, program(gl, v, f)]));
  const [sheet, ...images] = await Promise.all([get('cast.json').then(r => r.json()), load('board.webp'), load('cast.webp'), load('caps.webp'), load('flat.webp'), load('winter.webp')]);
  while (!Object.values(P).every(p => p.ready())) { if (gl.isContextLost()) throw new Error('lost'); await new Promise(r => setTimeout(r, 30)); }
  const rest = () => new Promise(r => setTimeout(r, 0)), tex = {}; for (const [i, k] of ['ground', 'cast', 'caps', 'flat', 'winter'].entries()) { tex[k] = picture(gl, images[i], { srgb: k !== 'caps' }); images[i].close(); await rest(); }
  tex.grain = picture(gl, grain(), { srgb: false, repeat: true });

  // the snow is a small picture that changes all the time; its second channel says where the lake is
  const flat = new Uint8Array(GX * GY * 2), snow = gl.createTexture(); for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { let s = 0; for (let a = -2; a < 3; a++) for (let b = -2; b < 3; b++) s += lake((i + .5 + a * .7) / GX, (j + .5 + b * .7) * CELL); flat[(j * GX + i) * 2 + 1] = s / 25 * 255; }
  gl.bindTexture(gl.TEXTURE_2D, snow); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, GX, GY, 0, gl.RG, gl.UNSIGNED_BYTE, flat);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

  // ---- Shapes ----
  const buffer = (data, usage = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); return b; };
  function grid(xs, ys) { const v = [], n = []; for (const y of ys) for (const x of xs) v.push(x, y); const w = xs.length; for (let j = ys.length - 2; j >= 0; j--) for (let i = 0; i < w - 1; i++) { const a = j * w + i; n.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } const o = gl.createVertexArray(); gl.bindVertexArray(o); buffer(new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(n), gl.STATIC_DRAW); gl.bindVertexArray(null); return { o, count: n.length }; }
  const steps = (n, a = 0, b = 1) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n));
  const board = grid(steps(24), [...steps(40, 0, 1.9), ...steps(34, 1.95, 2.55), LEN]), cloth = grid(steps(6), steps(8)), plain = grid([0, 1], [0, ...steps(12, 1.93, 2.55), LEN]), none = gl.createVertexArray();

  const planks = []; // position, which way it faces, how golden
  function plank(path, w, h, gold = 0, base = 0, lip = 0) { // a bar along a line on the board
    const side = path.map((p, i) => { const a = path[max(0, i - 1)], b = path[min(path.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l * w / 2, (b[0] - a[0]) / l * w / 2]; });
    const quad = (a, b, c, d, n, g) => { for (const p of [a, b, c, b, d, c]) planks.push(...p, ...n, g); };
    for (let i = 1; i < path.length; i++) { const [a, b, s, t] = [path[i - 1], path[i], side[i - 1], side[i]], c = [[a, s, -1], [a, s, 1], [b, t, -1], [b, t, 1]].map(([p, q, k]) => [p[0] + q[0] * k, p[1] + q[1] * k]), up = k => [...c[k], h], low = k => [...c[k], base];
      for (const k of (c[0][1] + c[2][1] > c[1][1] + c[3][1] ? [0, 1] : [1, 0])) quad(low(k), low(k + 2), up(k), up(k + 2), [k ? s[0] / w * 2 : -s[0] / w * 2, k ? s[1] / w * 2 : -s[1] / w * 2, 0], 0);
      quad(up(0), up(2), up(1), up(3), [0, 0, 1], gold); if (lip) for (const k of [0, 1]) { const f = q => [mix(c[q][0], c[q ^ 1][0], lip), mix(c[q][1], c[q ^ 1][1], lip), h + .0005]; quad([...c[k], h + .0005], [...c[k + 2], h + .0005], f(k), f(k + 2), [0, 0, 1], 1); } }
    const e = path.length - 1; for (const [p, s] of [[path[0], side[0]], [path[e], side[e]]]) quad([p[0] - s[0], p[1] - s[1], base], [p[0] + s[0], p[1] + s[1], base], [p[0] - s[0], p[1] - s[1], h], [p[0] + s[0], p[1] + s[1], h], [0, -1, 0], 0);
  }
  const edge = [...steps(18, -.02, 1.9), ...steps(14, 1.95, 2.52), LEN + .02];
  plank([[-.03, LEN + .012], [1.03, LEN + .012]], .05, .05, 0, -.06, .16); for (const x of [-.018, 1.018]) plank(edge.map(y => [x, y]).reverse(), .044, .062, 0, -.08, .16);
  const behind = planks.length / 7; for (const r of RAILS) plank([...r].reverse(), .016, .034, .8); for (const m of [x => x, x => 1 - x]) plank([[m(.012), .50], [m(.23), .19]], .016, .034, 0, 0, .3); plank([[-.02, -.02], [1.02, -.02]], .05, .055, 0, -.12, .16);
  const wood = gl.createVertexArray(); gl.bindVertexArray(wood); buffer(new Float32Array(planks)); for (const [i, n, at] of [[0, 3, 0], [1, 4, 12]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, at); }

  // the other tables, in rows, the farthest first; the last three rows are behind whoever plays
  const spots = [], row = (r, n) => { for (let c = n; c >= 0; c--) for (const s of c ? [-1, 1] : [1]) if (r || c) spots.push([c * s * 1.135, -r * 2.75, random()]); }; for (let r = 24; r >= 0; r--) row(r, 24); const ahead = spots.length; for (let r = -1; r > -5; r--) row(r, 24);
  gl.bindVertexArray(plain.o); const places = buffer(new Float32Array(spots.flat())); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);

  const air = new Float32Array(MOST * STRIDE), airBuffer = gl.createBuffer(), airShape = gl.createVertexArray(); gl.bindVertexArray(airShape); gl.bindBuffer(gl.ARRAY_BUFFER, airBuffer); gl.bufferData(gl.ARRAY_BUFFER, air.byteLength, gl.DYNAMIC_DRAW);
  for (const [i, n, at] of [[0, 4, 0], [1, 4, 16], [2, 2, 32]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, at); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);

  // ---- The figures ----
  // Where a cut-out hangs, seen from the point where it stands.
  function size(n, k, from) { const [x, y, w, h, X, Y] = sheet.cast[n], s = k / PX, a = from || [X + w / 2, Y + h - 3]; return { size: [(X - a[0]) * s, (a[1] - Y - h) * s, w * s, h * s], cut: [x / sheet.w, y / sheet.h, w / sheet.w, h / sheet.h] }; }
  const actors = cast.map((c, i) => ({ ...c, ...size(c.n, c.k, c.ride === undefined ? c.from : null), feel: c.g || c.n, late: i * 1.7, order: c.order || 0, wild: .5 + .11 * (i % 7) })), look1 = {};
  const who = n => (look1[n] ||= size(n, 1)), RIDE = { x: (960 - 840) / PX * 1.02, y: (2150 - 1420) / PX * 1.02, rx: .106, ry: .024 };
  const blade = size('blade', KNIVES.len * PX / 480, [58, 31 + 78]);

  let W = 0, H = 0, scene = null, chain = []; const hdr = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float') ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
  function resize(w, h) { if (w === W && h === H) return; W = w; H = h; scene?.free(); chain.forEach(t => t.free()); scene = target(gl, w, h, hdr); chain = []; for (let i = 0, a = w, b = h; i < 5; i++) { a = max(2, a >> 1); b = max(2, b >> 1); chain.push(target(gl, a, b, hdr)); } }

  const bind = (p, name, unit, t) => { if (!p.u[name]) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u[name], unit); };
  const lamp = new Float32Array(48), shine = new Float32Array(36), blaze = new Float32Array(36);

  // g: the game. eye: the camera. air_: what flies about. t: seconds.
  function draw(g, eye, specks, t, o) {
    const frost = g.frost, dusk = [mix(.60, .80, frost), mix(.52, .90, frost), mix(.47, 1.10, frost)].map(x => x * o.light);
    g.fires.forEach((f, i) => { const k = f.life * f.power * (1 + .16 * sin(t * 11 + i * 5) * sin(t * 7.3 + i) + .08 * sin(t * 23 + i * 2)); lamp.set([f.x, f.y, f.size * .55, .34 + f.size * 2.2], i * 4); shine.set([1.22 * k, .60 * k, .24 * k], i * 3); blaze.set([f.x, f.y, f.size, f.life], i * 4); });
    for (let i = 9; i < 12; i++) { const b = g.balls[i - 9], on = b && !b.gone ? 1 : 0; lamp.set(on ? [b.x, b.y, .07 + b.h, .30] : [0, 0, 0, 1], i * 4); shine.set([.20, .27, .40].map(v => v * on * (1 - frost * .9)), i * 3); }
    if (o.flash > 0) { lamp.set([o.fx, o.fy, .2, 1.2], 44); shine.set([.9 * o.flash, 1.1 * o.flash, 1.5 * o.flash], 33); }
    if (g.snow) { for (let i = 0, n = g.snow.length; i < n; i++) flat[i * 2] = min(255, g.snow[i] * 204); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, snow); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GX, GY, gl.RG, gl.UNSIGNED_BYTE, flat); }
    const start = p => { p.use(); const u = p.u; if (u.view) gl.uniformMatrix4fv(u.view, false, eye.view); if (u.place) gl.uniform3f(u.place, 0, 0, 0); if (u.lamp) { gl.uniform4fv(u.lamp, lamp); gl.uniform3fv(u.shine, shine); gl.uniform3fv(u.dusk, dusk); } if (u.right) gl.uniform3fv(u.right, eye.right); if (u.up) gl.uniform3fv(u.up, eye.up); if (u.time) gl.uniform1f(u.time, t % 1000); if (u.frost) gl.uniform1f(u.frost, frost); bind(p, 'grain', 1, tex.grain); bind(p, 'snow', 2, snow); return p; };
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); const all = min(1, max(0, o.wave) / 11), mist = [.050, .014, .005], haze = [.50, .57, .68], floor = mix(.22, 1, o.hall) * (1 - all) + all * mix(.30, .80, o.hall); gl.clearColor(...mist.map((v, i) => mix(v, haze[i], all) * floor), 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.BLEND);

    const others = (from, n, solid) => { const p = start(P.far); bind(p, 'flat_', 0, tex.flat); gl.uniform1f(p.u.wave, o.wave); gl.uniform1f(p.u.dim, o.others); gl.uniform1f(p.u.solid, solid); bind(p, 'winter', 3, tex.winter); gl.uniform3fv(p.u.mist, mist); gl.uniform3fv(p.u.haze, haze); gl.uniform4fv(p.u.echo, o.echo); gl.bindVertexArray(plain.o); gl.bindBuffer(gl.ARRAY_BUFFER, places); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, from * 12); gl.drawElementsInstanced(gl.TRIANGLES, plain.count, gl.UNSIGNED_SHORT, 0, n); };
    others(0, ahead, 1); let p;
    p = start(P.wood); gl.bindVertexArray(wood); gl.drawArrays(gl.TRIANGLES, 0, behind);
    p = start(P.board); bind(p, 'ground', 0, tex.ground); bind(p, 'winter', 3, tex.winter); gl.uniform4fv(p.u.blaze, blaze); gl.bindVertexArray(board.o); gl.drawElements(gl.TRIANGLES, board.count, gl.UNSIGNED_SHORT, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // ---- everybody, sorted ----
    const list = [], put = (a, x, y, h, k, lean, roll, sway, breathe, mirror, white, extra) => list.push({ a, x, y, h, k, lean, roll, sway, breathe, mirror, white, key: y, ...extra });
    for (const a of actors) {
      const f = g.feel[a.feel]; let { x, y } = a, roll = f.r, lean = a.lean * RAD + f.l, h = 0, key = y - a.order * 1e-4, breathe = (a.breathe || 0) * sin(t * 1.9 + a.late), extra = {}, k = 1, off = null, mirror = 1;
      const sway = (a.sway || 0) * (sin(t * a.wild + a.late) + .4 * sin(t * a.wild * 2.3 + a.late * 3)) * mix(1, .35, frost);
      if (a.loose) { const l = g.loose.find(q => q.c.n === a.n); x = l.x; y = l.y; roll = l.a; key = y; }
      if (a.spin) { mirror = cos(g.key.a); if (abs(mirror) < .08) mirror = .08; }
      if (a.bag) breathe = (g.bag.fill - 1) * .8 + .025 * sin(t * 2.2);
      if (a.ride !== undefined) { const q = (a.ride + g.bag.turn / 6.283) * 2 * PI, z = sin(q); off = [RIDE.x + cos(q) * RIDE.rx, RIDE.y + z * RIDE.ry + .004 * abs(sin(t * 6 + a.late))]; key = y - (z > 0 ? 2 : 4) * 1e-4 + z * 1e-5; k = 1 - .13 * z; mirror = z > 0 ? -1 : 1; }
      if (a.n === 'prince') { const q = g.prince.t; if (q > .45 && q < 1.0) breathe = .10 * sin((q - .45) * 17); extra.tint = [.62, .80, 1.25, g.prince.cold * .85]; } if (a.n === 'bubble' && g.prince.t > 1 && g.prince.t < 3) breathe += .16 * sin(g.prince.t * 9) * (g.prince.t - 1) / 2;
      if (a.n === 'hare' || a.n === 'dicewoman' || a.n === 'wimple') { const d = g.targets.find(q => q.who === a.n).down; if (d) { lean = mix(lean, .02, min(1, d * 6)); extra.fade = max(0, 1 - d * 5); } }
      if (a.n === 'canoe') { h = -.006 + .004 * sin(t * 1.3); roll += .06 * sin(t * 1.1); }
      put(a, x, y, h, k, lean, roll, sway, breathe, mirror, min(f.snow, 1 - .32 * frost), { ...extra, key, off });
    }
    for (const w of g.walkers) { const a = who(w.n); put(a, w.px, w.py, w.h, w.k, 1.02 + (w.ice ? 0 : 0), (w.a || 0) + (w.t < 0 ? .07 * sin(t * (w.ice ? 2.4 : 7) + w.late) : 0), .03 * sin(t * 2 + w.late), 0, abs(w.face) < .12 ? .12 : w.face, w.snow * (1 - .3 * frost), { pivot: w.t >= 0 ? .5 : 0 }); }
    for (const b of g.balls) if (!b.gone) list.push({ ball: b, key: b.lift ? .92 : b.y - b.r * .3 }); for (const f of g.fires) if (f.life > .02) list.push({ fire: f, key: f.y + .004 }); for (const k of g.knives) list.push({ knife: k, key: .30 });
    list.sort((a, b) => b.key - a.key);

    gl.bindVertexArray(cloth.o); p = start(P.figure); const u = p.u; bind(p, 'people', 0, tex.cast); bind(p, 'caps', 3, tex.caps); gl.uniform2f(u.px, 1 / sheet.w, 1 / sheet.h); gl.uniform1f(u.gleam, 0); gl.uniform1f(u.fade, 1);
    const pose = q => { const s = q.a.size, k = q.k, off = q.off; gl.uniform4f(u.size, s[0] * k + (off ? off[0] : 0), s[1] * k + (off ? off[1] : 0), s[2] * k, s[3] * k); const c = q.a.cut; if (off && q.mirror < 0) gl.uniform4f(u.cut, c[0] + c[2], c[1], -c[2], c[3]); else gl.uniform4fv(u.cut, c); gl.uniform4f(u.stand, q.x, q.y, q.h, q.lean); gl.uniform4f(u.pose, q.roll, q.sway, q.breathe, off ? 1 : q.mirror); gl.uniform2f(u.pivot, off ? off[0] : 0, off ? 0 : (q.pivot || 0) * s[3] * k); };
    for (const q of list) if (q.a && q.fade !== 0) { pose(q); gl.uniform1f(u.flat_, q.a.lean < 15 ? .97 : .52); gl.uniform1f(u.fade, (q.fade ?? 1) / (1 + q.h * 12)); gl.drawElements(gl.TRIANGLES, cloth.count, gl.UNSIGNED_SHORT, 0); }
    gl.uniform1f(u.flat_, 2); gl.uniform4f(u.pose, 0, 0, 0, 1); gl.uniform2f(u.pivot, 0, 0); for (const b of g.balls) if (!b.gone && b.h > -.01) { const s = b.r * (2.5 + b.h * 5); gl.uniform1f(u.fade, (1.4 + .5 * frost) / (1 + b.h * 9)); gl.uniform4f(u.size, -s * .5, -s * .28, s, s * .56); gl.uniform4f(u.stand, b.x, b.y, 0, 0); gl.drawElements(gl.TRIANGLES, cloth.count, gl.UNSIGNED_SHORT, 0); }
    gl.uniform1f(u.flat_, 0); gl.uniform1f(u.fade, 1); let now = 'figure';
    const use = n => { if (now === n) return; now = n; gl.bindVertexArray(n === 'figure' ? cloth.o : none); P[n].use(); };
    for (const n of ['ball', 'flame']) start(P[n]); P.figure.use();
    for (const q of list) {
      if (q.a) { if (q.fade === 0) continue; use('figure'); pose(q); gl.uniform1f(u.fade, q.fade ?? 1); gl.uniform1f(u.white, q.white); gl.uniform4fv(u.tint, q.tint || [0, 0, 0, 0]); gl.drawElements(gl.TRIANGLES, cloth.count, gl.UNSIGNED_SHORT, 0); }
      else if (q.knife) { use('figure'); gl.uniform1f(u.fade, 1); const k = q.knife; gl.uniform1f(u.white, frost * .5); gl.uniform4f(u.tint, 0, 0, 0, 0); gl.uniform4fv(u.size, blade.size); gl.uniform4fv(u.cut, blade.cut); gl.uniform2f(u.pivot, 0, 0); gl.uniform4f(u.pose, k.a * k.side, 0, 0, k.side); for (const f of [.9, 0]) { gl.uniform1f(u.flat_, f); gl.uniform4f(u.stand, k.x, k.y - (f ? .012 : 0), .022, 0); gl.uniform1f(u.gleam, f ? 0 : .75 + max(0, k.w) * .04); gl.drawElements(gl.TRIANGLES, cloth.count, gl.UNSIGNED_SHORT, 0); } gl.uniform1f(u.gleam, 0); }
      else if (q.ball) { use('ball'); snowball(q.ball, 1, g, t); }
      else { use('flame'); const f = q.fire, v = P.flame.u, n = f.y > 2.2 ? 1 : 2; for (let i = 0; i < n; i++) { gl.uniform4f(v.at_, f.x + (i - (n - 1) / 2) * f.size * .55, f.y - .01 - i * .012, .002, f.size * (.95 - i * .2)); gl.uniform1f(v.tall, f.size * (1.25 - .3 * i) * (.35 + .65 * f.life)); gl.uniform1f(v.seed, f.x * 7 + i * 3.7); gl.uniform1f(v.life, min(1, f.life * 1.6)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
    }
    // a ball behind something still shows a little
    use('ball'); for (const b of g.balls) if (!b.gone && !b.lift && b.y > .75) snowball(b, .42, g, t);
    p = start(P.wood); gl.bindVertexArray(wood); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, behind, planks.length / 7 - behind); gl.enable(gl.BLEND);
    if (o.hall > .25) others(ahead, spots.length - ahead, min(1, (o.hall - .25) * 4));
    // the air
    if (specks.length) { const n = min(MOST, specks.length); for (let i = 0; i < n; i++) { const s = specks[i], k = s.fade ? min(1, s.t / s.fade) * min(1, (s.long - s.t) / (s.in || .01)) : 1; air.set([s.x, s.y, s.h, s.size, s.c[0] * k, s.c[1] * k, s.c[2] * k, s.c[3] * k, s.a || 0, s.kind], i * STRIDE); } p = start(P.speck); gl.bindVertexArray(airShape); gl.bindBuffer(gl.ARRAY_BUFFER, airBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, air, 0, n * STRIDE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    if (frost > .02) { p = start(P.flakes); gl.uniform1f(p.u.much, frost); gl.bindVertexArray(none); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, o.flakes); }

    // ---- onto the screen ----
    gl.disable(gl.BLEND); gl.bindVertexArray(none); let src = scene; const pass = (n, to, from, more) => { const p = P[n]; p.use(); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fbo : null); gl.viewport(0, 0, to ? to.w : W, to ? to.h : H); bind(p, 'src', 0, from.tex); if (p.u.px) gl.uniform2f(p.u.px, .5 / (n === 'down' ? to.w : from.w), .5 / (n === 'down' ? to.h : from.h)); more?.(p.u); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    chain.forEach((c, i) => { pass('down', c, src, u => gl.uniform1f(u.cut, i ? 0 : .85)); src = c; }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = chain.length - 1; i > 0; i--) pass('up', chain[i - 1], chain[i]); gl.disable(gl.BLEND);
    pass('last', null, scene, u => { bind(P.last, 'bloom', 2, chain[0].tex); bind(P.last, 'grain', 1, tex.grain); gl.uniform1f(u.time, t % 97); gl.uniform1f(u.frost, frost); gl.uniform1f(u.dark, o.dark); gl.uniform2f(u.full, W, H); });
  }
  function snowball(b, ghost, g, t) {
    const u = P.ball.u, r = b.rot, warm = g.heatAt(b.x, b.y);
    gl.uniform4f(u.at_, b.x, b.y, b.h + b.r, b.r); gl.uniformMatrix3fv(u.turn, false, [r[0], r[1], r[2], r[6], r[7], r[8], -r[3], -r[4], -r[5]]); // from the room to the ball
    gl.uniform1f(u.wet, b.wet); gl.uniform1f(u.ghost, ghost); gl.uniform1f(u.dirt, 1); const l = 1 - .06 * g.frost; gl.uniform3f(u.light, l, l, l); gl.uniform3f(u.warm, 1.5 * warm, .55 * warm, .15 * warm); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  return { draw, resize, sheet };
}
