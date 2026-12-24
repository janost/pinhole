import { GL, FULL, min, max, floor, round, sqrt, sin, cos, exp, hypot, abs, clamp, mix, ramp } from './gl.js';
import * as S from './shaders.js';
import { open } from './book.js';
import { Whale, shape, LONG } from './whale.js';
import { Loose } from './loose.js';
import { View, lamp } from './view.js';
import { Find } from './find.js';
import { Guide } from './guide.js';
import { Sound } from './sound.js';

const canvas = document.querySelector('canvas'), page = document.body, $ = id => document.getElementById(id), still = matchMedia('(prefers-reduced-motion: reduce)').matches; let G; try { G = new GL(canvas); } catch (e) { page.className = 'sorry'; throw e; }
const gl = G.gl, LIGHT = (([a, b, c]) => { const l = hypot(a, b, c); return [a / l, b / l, c / l]; })([-.7, .22, .46]);
const P = { waves: G.program('waves', FULL, S.WAVES), pond: G.program('pond', FULL, S.POND), sheet: G.program('sheet', S.SHEET_VS, S.SHEET_FS), shade: G.program('shade', S.SHEET_VS.replace('void main', '#define QUICK\nvoid main'), S.SHADE_FS), show: G.program('show', FULL, S.SHOW) };

async function image(src) { const r = await fetch(src); if (!r.ok) throw new Error('no type'); const b = await r.blob(); return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).catch(() => createImageBitmap(b)); }
const [book, atlas] = await Promise.all([open(innerWidth / innerHeight), image('type.png')]).catch(e => { $('sorry').textContent = 'The book has not arrived. Reload the page to send for it again.'; page.className = 'sorry'; throw e; });
book.shore = book.slot(book.shore)[0] * book.pitch;
const loose = new Loose(G, book), view = new View(book, loose.foot), find = new Find(book, loose), sound = new Sound(), drops = [];
/** How near something is to the reader (0 to 1), and which ear hears it. */
const near = (x, y) => { const { at, w } = view, half = w / 2 ** at.z / 2, d = hypot(x - at.x, y - at.y); return clamp(1.15 - d / (half + 110)) * mix(.35, 1, ramp(view.least, view.least + 2.4, at.z)); }, ear = x => clamp((x - view.at.x) / (view.w / 2 ** view.at.z) * 1.6, -.9, .9);
const whale = new Whale(book, {
  rise(x, y) { sound.rise(near(x, y), ear(x)); },
  dip(x, y, wide, strength) { drops.push([x, y, wide, strength]); },
  blow(x, y, way) { sound.blow(near(x, y), ear(x)); const t0 = now, r = Math.random; drops.push([x, y, 5, .5]); loose.throw(x, y, 8.5, (dx, dy) => { const t = t0 + r() * .7, up = 10 + 24 * r() ** .7, k = up * .34; return [t, 1.9 + up * .05 + r() * .5, cos(way - .5) * k - dx * .45 + (r() - .5) * up * .3, sin(way - .5) * k - dy * .45 + (r() - .5) * up * .3, up, (r() - .5) * 3]; }); },
  burst(x, y) { sound.rise(near(x, y), ear(x)); const t0 = now, r = Math.random; drops.push([x, y, 9, 1.6]); loose.throw(x, y, 15, (dx, dy) => { if (r() < .35) return; const k = .7 + r() * 1.8; return [t0 + hypot(dx, dy) * .03 + r() * .2, 1.7 + r() * 1.6, dx * k, dy * k, 8 + r() * 22, (r() - .5) * 4]; }); },
  crash(x, y, way) { sound.crash(near(x, y), ear(x)); const t0 = now, r = Math.random, c = cos(way), s = sin(way); for (let i = 0; i < 4; i++) drops.push([x + c * (8 + i * 13), y + s * (8 + i * 13), 10, 1.5]); loose.throw(x + c * 28, y + s * 28, 44, (dx, dy) => { const a = dx * c + dy * s, b = dy * c - dx * s, e = (a / 38) ** 2 + (b / 21) ** 2; if (e > 1 || r() < .3 + e * .5) return; const k = .8 + r() * 1.7, side = Math.sign(b) || 1; return [t0 + r() * .3 + e * .2, 2.4 + r() * 2.2, -s * (b * k + side * 6), c * (b * k + side * 6), 7 + r() * 26 * (1.1 - e), (r() - .5) * 5]; }); }
});
let now = 0;

// ---- textures ----
const T = {}; let grey, cells, marks, found;
function prepare() {
  T.type = (() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, gl.RG, gl.UNSIGNED_BYTE, atlas); for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]); return t; })();
  T.metrics = G.tex(256, 2, 'RGBA32F', { near: true }, book.metrics); const f = book.forecast(); T.sky = G.tex(f.w, f.h, 'RG8', {}, f.data); const s = shape(); T.shape = G.tex(s.w, s.h, 'RGBA16F', {}, s.data);
  const n = 256, noise = new Uint8Array(n * n * 4), octave = (k, seed) => { const g = Float32Array.from({ length: k * k }, (_, i) => { const v = sin(i * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); }); return (x, y) => { x *= k / n; y *= k / n; const a = x | 0, b = y | 0, u = ramp(0, 1, x - a), v = ramp(0, 1, y - b), at = (i, j) => g[(j % k) * k + i % k]; return mix(mix(at(a, b), at(a + 1, b), u), mix(at(a, b + 1), at(a + 1, b + 1), u), v); }; };
  const o = [[32, .4], [64, .3], [128, .2], [256, .1]].map(([k, w], i) => [octave(k, i), w]), p = [[4, .5], [9, .3], [21, .2]].map(([k, w], i) => [octave(k, i + 7), w]), sum = (q, x, y) => q.reduce((s, [f, w]) => s + f(x, y) * w, 0); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) noise.set([sum(o, x, y) * 255, sum(p, x, y) * 255, 0, 255], (y * n + x) * 4);
  T.grain = G.tex(n, n, 'RGBA8', { wrap: true, mips: true }, noise);
  T.a = G.target(256, 256, ['RGBA16F', 'RGBA16F'], { wrap: true }); T.b = G.target(256, 256, ['RGBA16F', 'RGBA16F'], { wrap: true }); T.pond = [0, 1].map(() => G.target(640, round(640 * book.high / book.wide), ['RGBA16F'])); for (const p of T.pond) { G.onto(p); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  T.shade = (() => { const t = G.tex(1024, 1024, 'DEPTH_COMPONENT24', {}), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.tex, 0); gl.drawBuffers([gl.NONE]); return { tex: t.tex, fb, w: 1024, h: 1024 }; })();
}
function upload() { cells = G.tex(book.cw, book.ch, 'RGBA8', { near: true }, book.cells); marks = G.tex(book.cw, book.ch, 'R8', { near: true }, book.marks); grey = G.tex(book.gw, book.gh, 'RG8', { mips: true }, book.grey); found = G.tex(1024, 512, 'R8', { mips: true }, find.dots); }

// ---- the picture ----
let pic = null, scale = .6, lost = false; const LEAST = .4;
function resize() {
  const cw = canvas.clientWidth || 1, ch = canvas.clientHeight || 1, k = min(devicePixelRatio || 1, 2), W = max(1, round(cw * k)), H = max(1, round(ch * k)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } if (view.w !== cw || view.h !== ch) view.size(cw, ch);
  const s = min(scale, sqrt(2.1e6 / (W * H)), 1), w = max(16, round(W * s / 8) * 8), h = max(16, round(H * s / 8) * 8); if (!pic || pic.w !== w || pic.h !== h) { G.drop(pic); pic = G.picture(w, h); }
}
const clock = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let asked = null, cost = 0, told = -1e9, gap = 16, slow = 0, quick = 0, fixed = false;
/** Keeps the picture as fine as the graphics card can manage. Frames are timed on the card where the browser allows it, and by the gap between them where it does not. A long gap alone never goes below about half size: some screens only show thirty frames a second. */
function pace(ms, t) {
  gap += (ms - gap) * .1; if (asked && gl.getQueryParameter(asked, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(clock.GPU_DISJOINT_EXT)) { cost += (gl.getQueryParameter(asked, gl.QUERY_RESULT) / 1e6 - cost) * .15; told = t; } gl.deleteQuery(asked); asked = null; }
  const timed = t - told < 1000, slowly = timed ? cost > 12.5 : gap > 24 && scale > .55, quickly = timed ? cost < 8.5 : gap < 18.5;
  if (fixed) return; if (slowly) { quick = 0; if (++slow > 8 && scale > LEAST) { scale = max(LEAST, scale - .07); slow = -30; } } else { slow = slow < 0 ? slow + 1 : 0; quick = quickly && (!timed || cost * (1 + .08 / scale) ** 2 < 11) ? quick + 1 : 0; if (quick > 22 && scale < 1) { scale = min(1, scale + .08); quick = 0; } }
}

/** The net the sheet is stretched over: a grid of points in front of the reader. The shadow makes do with every other one. */
const nets = {}; function net([w, h], skip) {
  const key = [w, h, skip]; if (!nets[key]) { const i = new Uint32Array(w / skip * (h / skip) * 6), row = w + 1; let n = 0; for (let y = 0; y < h; y += skip) for (let x = 0; x < w; x += skip) { const a = y * row + x, b = a + skip, c = a + row * skip, d = c + skip; i[n++] = a; i[n++] = b; i[n++] = d; i[n++] = a; i[n++] = d; i[n++] = c; } const vao = gl.createVertexArray(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW); nets[key] = [vao, n]; }
  gl.bindVertexArray(nets[key][0]); gl.drawElements(gl.TRIANGLES, nets[key][1], gl.UNSIGNED_INT, 0);
}
let showing = 0;
function draw(dt) {
  G.pass(P.waves, T.a, { time: now, size: 236, seed: 1, spread: 1.5, wind: [.9, .35] }); G.pass(P.waves, T.b, { time: now, size: 61, seed: 2, spread: 2.4, wind: [.8, .6] });
  for (let i = 0; i < min(3, round(dt * 90)) || i < 1; i++) { const d = new Float32Array(32).fill(1).map((_, i) => i % 4 === 3 ? 0 : i % 4 === 2 ? 1 : -999); if (!i) drops.splice(0, 8).forEach((q, j) => d.set(q, j * 4)); G.pass(P.pond, T.pond[1], { pond: T.pond[0], sheet: [book.wide, book.high], drops: d, still: 1 }); T.pond.reverse(); }
  loose.mark(now);
  const c = view.camera(), W = whale.uniforms(), up = W.limb[0] > .5 && W.pull[0] < 1, reach = 125, cx = W.sock[0] + 34, cy = W.sock[1] + 14, sun = lamp(LIGHT, cx, cy, reach), px = 2 ** view.at.z, fine = view.h > view.w ? [220, 340] : [400, 240];
  const U = { waveA: T.a.all[0], swayA: T.a.all[1], waveB: T.b.all[0], swayB: T.b.all[1], sky: T.sky, pond: T.pond[0], shape: T.shape, sheet: [book.wide, book.high, book.shore, still ? .3 : 1], pit: loose.pool, ...W, view: c.view, eye: c.eye, rays: c.rays, grid: fine, stretch: up ? 110 : 16, light: LIGHT, showing, now,
    type: T.type, metrics: T.metrics, set: [...book.atlas, book.px, book.pad], cells, marks, grey, found, gone: loose.gone, grain: T.grain, cut: [book.pitch, book.measure, book.lead, book.base], lines: [book.rows, book.per, 25, book.cols], seek: find.hits.length ? 1 : 0, shaded: up ? 1 : 0, sun };
  gl.enable(gl.DEPTH_TEST);
  if (up) { G.onto(T.shade); gl.clear(gl.DEPTH_BUFFER_BIT); G.use(P.shade, { ...U, view: sun }); net(fine, 2); }
  G.onto(pic); const paper = [.95, .922, .855]; gl.clearColor(...paper, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); G.use(P.sheet, U, { shade: T.shade }); net(fine, 1);
  const [ex, ey, er] = loose.pool, seen = hypot(ex - view.at.x, (ey - view.at.y) * .7) < er + max(view.w, view.h) / px; gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); loose.draw(now, seen ? px > 10 ? 2 : 1 : 0, U); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  G.resolve(pic); G.pass(P.show, null, { picture: pic.flat });
}

// ---- the reader ----
const guide = new Guide(view, whale, book, loose.pool, line => { const [c, r] = book.slot(find.passage(line)); return { x: c * book.pitch + book.measure / 2, y: (r + 3) * book.lead }; });
let idle = 0, shown = '', rest = 0; const touch = () => { idle = 0; guide.stop(); };
const box = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, hands = new Map(); let grip = null, pinch = null, moved = 0, pace_ = [0, 0], glide = null;
canvas.addEventListener('pointerdown', e => { touch(); sound.wake(); try { canvas.setPointerCapture(e.pointerId); } catch {} hands.set(e.pointerId, box(e)); glide = null; view.pin = null; view.to = { ...view.at }; if (hands.size === 1) { moved = 0; grip = view.under(...box(e)); pace_ = [0, 0]; } else { moved = 99; const [a, b] = [...hands.values()]; pinch = { d: hypot(a[0] - b[0], a[1] - b[1]), z: view.at.z, p: view.under((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }; } });
canvas.addEventListener('pointermove', e => {
  const was = hands.get(e.pointerId), p = box(e); if (!was) return; idle = 0; hands.set(e.pointerId, p); moved += hypot(p[0] - was[0], p[1] - was[1]); if (moved < 5) return; canvas.classList.add('held'); const { at } = view;
  const slide = (q, x, y) => { const u = view.under(x, y); at.x += q[0] - u[0]; at.y += q[1] - u[1]; view.hold(at); Object.assign(view.to, at); };
  if (hands.size > 1 && pinch) { const [a, b] = [...hands.values()]; at.z = clamp(pinch.z + Math.log2(max(20, hypot(a[0] - b[0], a[1] - b[1])) / max(20, pinch.d)), view.least, view.most); at.tilt = view.lean(at.z); slide(pinch.p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  else if (grip) { const x = at.x, y = at.y; slide(grip, ...p); pace_ = [mix(pace_[0], at.x - x, .4), mix(pace_[1], at.y - y, .4)]; rest = now; }
});
const release = e => { if (!hands.delete(e.pointerId)) return; canvas.classList.remove('held'); if (hands.size) { grip = view.under(...[...hands.values()][0]); pinch = null; moved = 99; return; } if (e.type === 'pointerup' && moved < 5) tap(...box(e)); else if (moved < 99 && now - rest < .08) glide = pace_.map(v => v * 60); grip = pinch = null; };
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, release);
/** A tap on the paper. He can hear it. From far away it also takes you closer. */
function tap(x, y) {
  const [px, py] = view.under(x, y), z = view.at.z; sound.tap(); drops.push([px, py, clamp(22 / 2 ** z * 1.4, 2.6, 12), clamp(9 / 2 ** z, .5, 2)]); if (hypot(px - whale.x, py - whale.y) < LONG * .5 && ['cruise', 'rest'].includes(whale.mood)) return whale.dive();
  if (z < view.reading - .8) { view.to.z = min(view.reading, z < 2.5 ? guide.close + .2 : view.reading); view.pin = { px: x, py: y, x: px, y: py }; }
}
canvas.addEventListener('wheel', e => { e.preventDefault(); touch(); glide = null; const k = e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 400 : 1; if (e.shiftKey || abs(e.deltaX) > abs(e.deltaY) * 1.5 && !e.ctrlKey) { const s = 2 ** -view.at.z; view.pin = null; view.to.x += (e.deltaX || e.deltaY) * k * s; return; } view.zoom(clamp(-e.deltaY * k * (e.ctrlKey ? .012 : .0024), -.7, .7), ...box(e)); }, { passive: false });
const wholePage = () => { touch(); view.pin = null; guide.visit(guide.whole, 2.6); };

// ---- looking for a word ----
const word = $('word'), count = $('count'), next = $('next'); let typing = 0;
function look() { const n = find.look(word.value); gl.bindTexture(gl.TEXTURE_2D, marks.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, book.cw, book.ch, gl.RED, gl.UNSIGNED_BYTE, book.marks); gl.bindTexture(gl.TEXTURE_2D, found.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, 512, gl.RED, gl.UNSIGNED_BYTE, find.dots); gl.generateMipmap(gl.TEXTURE_2D); count.textContent = !word.value.trim() ? '' : n ? n === 1 ? 'once' : n === 2 ? 'twice' : `${n.toLocaleString('en-US')} times` : 'not in the book'; next.hidden = !n; if (n && n <= 60) find.hits.forEach(h => { if (h.x !== undefined) drops.push([h.x, h.y, 5, .5]); }); }
word.addEventListener('input', () => { clearTimeout(typing); touch(); typing = setTimeout(() => { if (ready < 2) return; look(); if (find.hits.length && view.at.z > view.least + .3) wholePage(); }, 260); });   // from high up you can see where they all are
$('find').addEventListener('submit', e => { e.preventDefault(); clearTimeout(typing); if (ready < 2) return; if (!find.hits.length) look(); const h = find.next(view.at.x, view.at.y); if (!h) return; touch(); sound.wake(); drops.push([h.x, h.y, 3, .7]); guide.visit({ x: h.x + 2, y: h.y, z: view.reading, tilt: view.lean(view.reading) }, clamp(.8 + hypot(h.x - view.at.x, h.y - view.at.y) / 160, 1, 4.5)); });
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const inField = e.target === word, key = e.key; if (key === 'Escape') { if (word.value) { word.value = ''; look(); word.blur(); canvas.focus({ preventScroll: true }); } else wholePage(); return; } if (inField) return;
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], PageUp: [0, -4], PageDown: [0, 4] }[key]; if (step) { e.preventDefault(); touch(); view.pin = null; const s = view.w / 2 ** view.at.z * .16; view.to.x += step[0] * s; view.to.y += step[1] * s; return; }
  if (key === '+' || key === '=' || key === '-') { touch(); view.zoom(key === '-' ? -.6 : .6, view.w / 2, view.h / 2); return; } if (key === 'Home') return wholePage();
  if (e.target.tagName !== 'BUTTON' && key.length === 1 && key !== ' ') word.focus();   // the letter lands in the field
});
$('whole').addEventListener('click', wholePage);
$('sound').addEventListener('click', () => { const on = !sound.ctx && sound.on ? true : !sound.on; sound.volume(on); $('sound').setAttribute('aria-pressed', on); });
document.addEventListener('visibilitychange', () => { if (document.hidden) sound.sleep(); else if (sound.ctx && sound.on) sound.ctx.resume(); });

/** The chapter in the middle of the view. */
function chapter() { const { x, y, z } = view.at; if (z < 2.4) return z < view.least + 1.2 ? 'Go in as far as you like' : ''; const c = clamp(floor(x / book.pitch), 0, book.cols - 1), r = clamp(floor(y / book.lead), 0, book.rows - 1); if (hypot(x - loose.pool[0], y - loose.pool[1]) < loose.pool[2]) return 'Epilogue'; const l = book.lineAt(c, r); let t = ''; for (const h of book.heads) { if (h.line > l) break; t = h.title; } return t; }

let last = 0, ready = 0;
function frame(t) {
  if (lost) return; requestAnimationFrame(frame); const ms = t - last, dt = clamp(ms / 1000, 0, .05); last = t;
  if (ready < 1) { if (G.ready()) { prepare(); ready = 1; } return; } if (ready < 2) { if (book.lay(2200)) { find.index(); upload(); resize(); guide.begin(still); draw(0); page.classList.add('open'); ready = 2; } return; }
  now += dt; if (ms < 200) pace(ms, t); showing = min(1, showing + dt * 1.2); resize();
  if (guide.on) guide.step(dt); else { idle += dt; if (glide) { view.to.x += glide[0] * dt; view.to.y += glide[1] * dt; glide = glide.map(v => v * exp(-3 * dt)); if (hypot(...glide) * 2 ** view.at.z < 4) glide = null; } view.step(dt); if (!still && idle > 50 && view.at.z < 3 && !word.value) guide.resume(); }
  // Read quietly for long enough and he comes to see what you are reading.
  const { x, y, z } = view.at; if (!guide.on && idle > 11 && z > 3.3 && x > book.shore + 20 && !whale.want && idle % 45 > 11 && idle % 45 < 12) whale.call(x, y);
  whale.step(dt); sound.sea(x < book.shore ? .12 : clamp((x - book.shore) / 60, .12, 1), ramp(view.least, 4.4, z), sin(now * .9 + x * .03)); sound.whale(['cruise', 'rest'].includes(whale.mood) ? near(whale.x, whale.y) : 0, ear(whale.x), clamp(-whale.z / 14));
  const time = clock && !asked; if (time) { asked = gl.createQuery(); gl.beginQuery(clock.TIME_ELAPSED_EXT, asked); } draw(dt); if (time) gl.endQuery(clock.TIME_ELAPSED_EXT);
  const c = chapter(); if (c !== shown) { shown = c; $('where').textContent = c; }
}
requestAnimationFrame(t => { last = t; frame(t); });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; sound.sleep(); page.className = 'lost'; });

// For anybody with a console: the sheet, and what is under it.
window.sea = { view, whale, book, loose, find, guide, sound, get now() { return now; }, get scale() { return scale; }, set scale(v) { scale = v; fixed = true; }, get idle() { return idle; } };
