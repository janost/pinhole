import { open, sin, cos, tan, sqrt, abs, min, max, PI, TAU, exp, hypot, clamp, mix, smooth, add, sub, dot, len, cross, unit, mixv, mul, apply, lens, lookAt } from './gl.js';
import * as S from './shaders.js';
import { loadPair, BAR } from './pair.js';
import { makeMaps } from './maps.js';
import { makeCamera } from './camera.js';
import { makeSound } from './sound.js';

const canvas = document.querySelector('canvas'), show = id => { document.getElementById(id).hidden = false; document.body.classList.add('off'); };
const G = open(canvas), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!G) show('sorry'); else begin(G).catch(e => { if (!G.gl.isContextLost()) { console.error(e); show('sorry'); } });

async function begin(G) {
  const { gl, program, target, buffer } = G; let gone = false; canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); gone = true; show('lost'); });
  const P = { earth: [S.bodyVS, S.earthFS], moon: [S.bodyVS, S.moonFS], gown: [S.clothVS, S.moonFS], air: [S.airVS, S.airFS], bodyDark: [S.bodyDepthVS, S.depthFS], gownDark: [S.clothDepthVS, S.depthFS], bodyCover: [S.bodyDepthVS, S.coverFS], gownCover: [S.clothDepthVS, S.coverFS], sky: [S.screenVS, S.skyFS], star: [S.starVS, S.starFS], corona: [S.orbVS, S.coronaFS], orb: [S.orbVS, S.orbFS], glare: [S.orbVS, S.glareFS], streak: [S.streakVS, S.streakFS], thin: [S.screenVS, S.thinFS], blur: [S.screenVS, S.blurFS], last: [S.screenVS, S.lastFS], pick: [S.bodyVS, S.pickFS], gownPick: [S.clothVS, S.pickFS], town: [S.townVS, S.townFS] };
  for (const k in P) P[k] = program(...P[k], k);
  const jobs = [], later = () => new Promise(r => jobs.push(r)), maps = makeMaps(G, later), wait = n => new Promise(r => setTimeout(r, n)), all = [...Object.values(P), maps.pack];
  const [pair, starData] = await Promise.all([loadPair(), fetch('data/stars.bin').then(r => r.arrayBuffer()), (async () => { while (!all.every(p => p.done()) && !gone) await wait(30); })()]); if (gone) return;
  for (const p of all) { p.ready(); await wait(0); }
  let loading = true; (function step() { jobs.shift()?.(); if (loading) setTimeout(step, 4); })(); await maps.first(); loading = false; if (gone) return;

  // ---- geometry ----
  const none = gl.createVertexArray(), array = (loc, n, type, unit, stride, at, whole) => { gl.enableVertexAttribArray(loc); whole ? gl.vertexAttribIPointer(loc, n, type, stride, at) : gl.vertexAttribPointer(loc, n, type, unit, stride, at); };
  const figure = who => { const s = pair.spec[who], vb = buffer(pair.get(who)), make = k => { const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, vb); array(0, 4, gl.SHORT, true, s.stride, 0); array(1, 4, gl.INT_2_10_10_10_REV, true, s.stride, 8); array(2, 4, gl.SHORT, true, s.stride, 12); array(3, 4, gl.UNSIGNED_BYTE, false, s.stride, 20, true); array(4, 4, gl.UNSIGNED_BYTE, true, s.stride, 24); buffer(pair.get(who + k), gl.ELEMENT_ARRAY_BUFFER); return [a, pair.spec[who + k].n]; }; return { near: make('Tri'), far: pair.spec[who + 'Far'] && make('Far') }; };
  const him = figure('him'), her = figure('her'), air = figure('air'), { rows, cols, points, normals } = pair.sheet;
  const sheetVA = gl.createVertexArray(); gl.bindVertexArray(sheetVA); const pb = buffer(points, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); array(0, 3, gl.FLOAT, false, 0, 0); const nb = buffer(normals, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); array(1, 4, gl.SHORT, true, 0, 0); buffer(pair.get('skirtDir')); array(2, 4, gl.SHORT, true, 0, 0);
  const tri = new Uint16Array((rows - 1) * cols * 6); { let n = 0; for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols; j++) { const a = i * cols + j, b = i * cols + (j + 1) % cols; tri.set([a, a + cols, b, b, a + cols, b + cols], n); n += 6; } } buffer(tri, gl.ELEMENT_ARRAY_BUFFER);
  const starVA = gl.createVertexArray(), stars = starData.byteLength / 12; gl.bindVertexArray(starVA); buffer(new Uint8Array(starData)); array(0, 3, gl.SHORT, true, 12, 0); array(1, 1, gl.UNSIGNED_SHORT, true, 12, 6); array(2, 4, gl.UNSIGNED_BYTE, true, 12, 8);
  const drawFigure = ([va, n]) => { gl.bindVertexArray(va); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0); }, drawSheet = () => { gl.bindVertexArray(sheetVA); gl.drawElements(gl.TRIANGLES, tri.length, gl.UNSIGNED_SHORT, 0); }, screen = () => { gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); }, card = () => { gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };

  // ---- the town the visitor's clock is set to, and where that is on him ----
  const town = await (async () => {
    try { const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, { at, same } = await fetch('data/towns.json').then(r => r.json()), k = at[zone] ? zone : same[zone]; if (!k) return null; const [lat, lon] = at[k].map(x => x * PI / 180), d = [cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon)], w = pair.spec.him.stride, bytes = pair.get('him'), rec = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), tris = pair.get('himTri');
      // the triangle of his skin with that place on it, and how near the place is to each corner
      const spot = v => [12, 14, 16].map(q => rec.getInt16(v * w + q, true) / 32767), det = (a, b, c) => dot(a, cross(b, c)); let at3 = null, least = -9; for (let i = 0; i < tris.length; i += 3) { const v = [tris[i], tris[i + 1], tris[i + 2]], a = spot(v[0]); if (dot(a, d) < .97) continue; const b = spot(v[1]), c = spot(v[2]), D = det(a, b, c); if (D <= 0 || rec.getInt16(v[0] * w + 6, true)) continue; const k = [det(d, b, c) / D, det(a, d, c) / D, det(a, b, d) / D], m = min(...k); if (m > least) { least = m; at3 = [v, k]; } } if (!at3) return null;
      const corners = at3[0].map((v, q) => { const o = v * w, n = rec.getUint32(o + 8, true), p = [0, 2, 4].map(e => rec.getInt16(o + e, true) / 32767 * 1.2); p[1] += 1; return { k: at3[1][q], p, n: [0, 10, 20].map(b => { const x = n >> b & 1023; return (x > 511 ? x - 1024 : x) / 511; }), bones: [0, 1, 2, 3].map(e => [rec.getUint8(o + 20 + e), rec.getUint8(o + 24 + e) / 255]) }; });
      const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 768; c.height = 96; x.font = 'italic 44px Georgia, "Times New Roman", serif'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(k.split('/').pop().replace(/_/g, ' '), 88, 50); const t = G.texture(1, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
      return { name: t, now() { const B = pair.him, P = [0, 0, 0], N = [0, 0, 0]; for (const { k, p, n, bones } of corners) for (const [b, w] of bones) for (let r = 0; r < 3; r++) { const o = b * 12 + r * 4, g = k * w; P[r] += g * (B[o] * p[0] + B[o + 1] * p[1] + B[o + 2] * p[2] + B[o + 3]); N[r] += g * (B[o] * n[0] + B[o + 1] * n[1] + B[o + 2] * n[2]); } return [P, N]; } }; } catch (e) { console.error(e); return null; }
  })();

  // ---- places to draw ----
  const DARK = 1024, dark = G.texture(1, 1, { inner: gl.DEPTH_COMPONENT24, outer: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT }), darkFB = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, dark); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, DARK * 2, DARK, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER, darkFB); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dark, 0); gl.drawBuffers([gl.NONE]);
  const COVER = 24, cover = target(COVER, COVER), coverPB = gl.createBuffer(), coverPx = new Uint8Array(COVER * COVER * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, coverPB); gl.bufferData(gl.PIXEL_PACK_BUFFER, coverPx.length, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); let asked = null, bare = 1;
  const inDisc = []; for (let y = 0; y < COVER; y++) for (let x = 0; x < COVER; x++) if (hypot(x + .5 - COVER / 2, y + .5 - COVER / 2) < COVER / 2) inDisc.push((y * COVER + x) * 4);
  let main, mirror, soft, soft2, softer, softer2, W = 0, H = 0, dpr = 1, sharp = +new URLSearchParams(location.search).get('sharp') || .62; const fixed = new URLSearchParams(location.search).has('sharp');
  function measure() {
    dpr = min(devicePixelRatio || 1, 2); const cw = max(1, innerWidth), ch = max(1, innerHeight); let w = cw * dpr, h = ch * dpr; const fit = min(1, sqrt(2.3e6 / (w * h))); w = max(2, Math.round(w * fit * sharp)); h = max(2, Math.round(h * fit * sharp)); if (w === W && h === H) return; W = w; H = h; canvas.width = w; canvas.height = h;
    for (const t of [main, mirror, soft, soft2, softer, softer2]) t?.drop(); const s = min(4, gl.getParameter(gl.MAX_SAMPLES)); main = target(w, h, { samples: s, depth: true }); mirror = target(max(2, w >> 1), max(2, h >> 1), { depth: true }); const q = k => target(max(2, w >> k), max(2, h >> k)); soft = q(2); soft2 = q(2); softer = q(4); softer2 = q(4);
  }
  addEventListener('resize', measure); measure();

  // ---- the visitor ----
  const camera = makeCamera(pair, calm), sound = makeSound(document.querySelector('button')), hand = { x: 0, y: 0, on: 0, at: -99 }, sun = { x: -.60, y: .30, z: 0 }, fingers = new Map(); let pinch = 0, down = null, taps = [];
  const ndc = e => [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2];
  const point = e => { [hand.x, hand.y] = ndc(e); hand.at = clock; hand.on = 1; };
  canvas.addEventListener('pointerdown', e => { try { canvas.setPointerCapture(e.pointerId); } catch {} fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 1) { down = { x: e.clientX, y: e.clientY, moved: 0, t: clock, id: e.pointerId }; point(e); } else { down = null; pinch = 0; } });
  canvas.addEventListener('pointermove', e => {
    const was = fingers.get(e.pointerId); if (was && fingers.size === 2) { const other = [...fingers].find(([k]) => k !== e.pointerId)[1], d0 = hypot(was[0] - other[0], was[1] - other[1]), d1 = hypot(e.clientX - other[0], e.clientY - other[1]); camera.zoom(d0 / max(d1, 8), ...ndc({ clientX: (e.clientX + other[0]) / 2, clientY: (e.clientY + other[1]) / 2 })); camera.drag((e.clientX - was[0]) / 2, (e.clientY - was[1]) / 2); fingers.set(e.pointerId, [e.clientX, e.clientY]); return; }
    if (was && down) { down.moved += hypot(e.clientX - was[0], e.clientY - was[1]); if (e.pointerType === 'mouse' && down.moved > 6) camera.drag(e.clientX - was[0], e.clientY - was[1]); fingers.set(e.pointerId, [e.clientX, e.clientY]); }
    if (fingers.size < 2) point(e); });
  const up = e => { try { canvas.releasePointerCapture(e.pointerId); } catch {} if (e.type === 'pointerup' && down && down.id === e.pointerId && down.moved < 9 && clock - down.t < .6) taps.push(ndc(e)); fingers.delete(e.pointerId); if (!fingers.size) down = null; };
  for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, up); addEventListener('wheel', e => { e.preventDefault(); camera.zoom(exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -160, 160) * .0016), ...ndc(e)); }, { passive: false }); for (const k of ['gesturestart', 'gesturechange', 'contextmenu']) addEventListener(k, e => e.preventDefault());
  addEventListener('keydown', e => { const k = { ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, -40], ArrowDown: [0, 40] }[e.key]; if (k) camera.drag(...k); else if (e.key === '+' || e.key === '=') camera.zoom(.85, 0, .2); else if (e.key === '-') camera.zoom(1.18, 0, .2); else return; e.preventDefault(); });

  // ---- time ----
  let clock = 0, last = 0, dance = 11, /* he has his back to us and she is in his shadow */ seen = 0, open_ = 1, sunView = 0; const hits = [], hitData = new Float32Array(96), rings = new Float32Array(56), streaks = []; let ringAt = 0, stepped = -1;
  const ring = (x, z, t, k) => { rings.set([x, z, t, k], ringAt * 4); ringAt = (ringAt + 1) % 14; };
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let queries = [], cost = 0, judged = 0, frames = 0;

  // Where the pointer is on the glass, as a place for the Sun: next to them in front, or, when it is on them, behind them.
  function hang(x, y, cam) {
    const ray = unit(sub(apply(cam.back, [x, y, 1]), cam.eye)), f = cam.forward, D = dot(sub(cam.at, cam.eye), f), hh = D * tan(cam.fov / 2), hw = hh * cam.aspect, c = cam.mid, k = max(1, 1.5 / (hw / .95)), ox = (x - c[0]) * hw * k / min(.95, hw * .62), oy = (y - c[1]) * hh / min(1.25, hh * .8), m = smooth(.5, 1.25, hypot(ox, oy)); let z = mix(D + max(1.3, D * .5), D * .78, m); const lift = ray[1] * z / dot(ray, f) + cam.eye[1]; z /= dot(ray, f); if (lift < .10 && ray[1] < 0) z = min(z, (.10 - cam.eye[1]) / ray[1]); return add(cam.eye, ray, z);
  }
  function wanderer(t) { const a = TAU * t / 27 - 2.1, s = sin(a); return [Math.sign(s) * abs(s) ** 1.5 * .74 + .02, .36 + .16 * cos(a * 2 + .6)]; }

  function frame(now) {
    if (gone) return; requestAnimationFrame(frame); now /= 1000; const dt = clamp(now - (last || now - .016), .001, .1); last = now; clock += dt; seen += dt; dance = sound.time(dance + dt); jobs.shift()?.(); frames++;
    const f = dance / BAR * pair.perBar; pair.go(f); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, points); gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, normals);
    const beat = Math.floor(f / 20 + .08); if (beat !== stepped) { stepped = beat; const [x, z] = pair.foot(beat * 20 + 3, beat % 2 ? 0 : 1); ring(x, z, dance, beat % 3 ? .75 : 1.25); }
    if (town) camera.mark(town.now()[0]); const cam = camera.go(dt, clock, W / H), busy = hand.on && clock - hand.at < 14; if (!busy) hand.on = 0;
    // The Sun goes where the pointer is, not at once, and takes at least a second to cross the picture. Any faster and shaking the mouse makes the light flash.
    const goal = busy ? [hand.x, hand.y] : wanderer(seen), quick = 1 - exp(-dt * (busy ? 11 : 1.6)); sun.x += clamp((goal[0] - sun.x) * quick, -1.8 * dt, 1.8 * dt); sun.y += clamp((goal[1] - sun.y) * quick, -1.8 * dt, 1.8 * dt); const orb = hang(sun.x, sun.y, cam), mid = [cam.at[0], cam.at[1], cam.at[2]], away = sub(orb, mid), far = len(away), glow = add(mid, unit(away), max(far, 2.3));
    const orbD = dot(sub(orb, cam.eye), cam.forward), orbR = .0135 * orbD * tan(cam.fov / 2) / tan(.244), pairMid = [pair.x, .95, pair.z], shadeD = max(len(sub(glow, pairMid)), 1.7), lampAt = add(pairMid, unit(sub(glow, pairMid)), shadeD);
    const shade = mul(lens(2 * Math.asin(min(.8, 1.33 / shadeD)), 1, max(.15, shadeD - 1.5), shadeD + 1.6), lookAt(lampAt, pairMid, abs(unit(sub(lampAt, pairMid))[1]) > .95 ? [0, 0, 1] : [0, 1, 0]));
    const hisMid = pair.world([0, 1.3, -.2]), herMid = pair.world([-.07, 1.1, .22]), moonlit = clamp(.5 + .6 * dot(unit(sub(glow, herMid)), unit(sub(hisMid, herMid)))), earthlit = clamp(.5 + .6 * dot(unit(sub(glow, hisMid)), unit(sub(herMid, hisMid))));
    // how much of the Sun there is to see, asked two frames ago
    if (asked && gl.clientWaitSync(asked, 0, 0) !== gl.TIMEOUT_EXPIRED) { gl.deleteSync(asked); asked = null; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, coverPB); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, coverPx); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); let n = 0; for (const i of inDisc) n += coverPx[i]; bare = n / inDisc.length / 255; }
    const outside = max(abs(sun.x), abs(sun.y)) > 1.05 ? 0 : 1; { const to = bare * outside; sunView += (to - sunView) * (1 - exp(-dt * (to > sunView ? 2.6 : 9))); } // it may go out quickly but comes back slowly, so that arms passing before it do not make it flash
    const behind = smooth(.2, 1.2, dot(sub(orb, cam.at), cam.forward)), dim = mix(2.8, mix(1, 1.55, behind * outside), smooth(0, .22, sunView + (1 - outside))); open_ += (dim - open_) * (1 - exp(-dt * (dim < open_ ? 5.5 : 1.9))); sound.light(sunView, open_); if (cam.close && maps.best && maps.sharp && dpr * min(innerWidth, innerHeight) > 600) maps.best().catch(() => {});
    for (const p of taps.splice(0)) tap(p, cam, orb);
    for (let i = 0; i < 24; i++) { const h = hits[i]; if (h) { const k = smooth(0, .3, clock - h.t); hitData.set([...h.d, h.r * k], i * 4); } }

    const timed = timer && !queries.some(q => !q.done && q.frame === frames) && queries.length < 4 ? gl.createQuery() : null; if (timed) gl.beginQuery(timer.TIME_ELAPSED_EXT, timed);
    // ---- shadows: his on the left half, hers on the right ----
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.bindFramebuffer(gl.FRAMEBUFFER, darkFB); gl.viewport(0, 0, DARK * 2, DARK); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    gl.viewport(0, 0, DARK, DARK); P.bodyDark.use({ uView: shade, uFlip: 1, uGrow: -.003, uB: pair.him }); drawFigure(him.far); gl.viewport(DARK, 0, DARK, DARK); P.bodyDark.use({ uB: pair.her }); drawFigure(her.far); P.gownDark.use({ uView: shade, uFlip: 1, uGrow: -.003 }); drawSheet(); gl.disable(gl.POLYGON_OFFSET_FILL);
    // ---- what stands before the Sun ----
    if (!asked) { const c = apply(cam.view, orb), rx = orbR * cam.lens[0] / c[3], ry = orbR * cam.lens[5] / c[3], close = mul(new Float32Array([1 / rx, 0, 0, 0, 0, 1 / ry, 0, 0, 0, 0, 1, 0, -c[0] / rx, -c[1] / ry, 0, 1]), cam.view); cover.bind(); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); if (rx > 0 && c[3] > .1) { const v = { uView: close, uFlip: 1, uGrow: 0, uFar: orbD }; P.bodyCover.use({ ...v, uB: pair.him }); drawFigure(him.far); P.bodyCover.use({ uB: pair.her }); drawFigure(her.far); P.gownCover.use(v); drawSheet(); }
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, coverPB); gl.readPixels(0, 0, COVER, COVER, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); asked = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
    // ---- the picture, first as the water sees it ----
    const turn = dance * .012, tilt = .62, ct = cos(turn), st = sin(turn), c2 = cos(tilt), s2 = sin(tilt), heaven = new Float32Array([ct, st * s2, st * c2, 0, 0, c2, -s2, 0, -st, ct * s2, ct * c2, 0, 0, 0, 0, 1]);
    const base = { uTime: dance, uOpen: open_, uSun: glow, uOrb: orb, uShade: shade, uDark: dark, uTurn: heaven, uHer: herMid, uHim: hisMid, uMoonlit: moonlit, uEarthlit: earthlit, uLand: maps.land, uMore: maps.more, uMoon: maps.moon, uRough: maps.rough, uMilky: maps.milky, uHits: hitData, uBare: sunView, uX: cam.right, uY: cam.up, uShow: smooth(1.7, 2.6, open_) };
    const scene = (to, flip) => {
      to.bind(); const v = { ...base, uView: cam.view, uFlip: flip, uEye: flip > 0 ? cam.eye : [cam.eye[0], -cam.eye[1], cam.eye[2]] }, near = flip > 0 ? 'near' : 'far'; gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.frontFace(flip > 0 ? gl.CCW : gl.CW); gl.enable(gl.CULL_FACE);
      P.earth.use({ ...v, uB: pair.him }); drawFigure(him[near]); P.moon.use({ ...v, uB: pair.her, uRelief: 1.1 }); drawFigure(her[near]); gl.disable(gl.CULL_FACE); P.gown.use({ ...v, uRelief: 2.6 }); drawSheet();
      gl.depthMask(false); P.sky.use({ ...v, uEye: cam.eye, uRay: cam.back, uMirror: flip > 0 ? mirror.tex : maps.none, uRings: rings, uSize: [to.w, to.h] }); screen();
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); P.star.use({ ...v, uDot: to.h / 950 * (flip > 0 ? 1.15 : 1.5), uBright: (1.5 + 1.1 * (open_ - 1)) * (flip > 0 ? 1 : .8) }); gl.bindVertexArray(starVA); gl.drawArrays(gl.POINTS, 0, stars);
      if (town && flip > 0) { const [p, n] = town.now(), to = sub(cam.eye, p), l = len(to), face = dot(n, to) / l, near = 1 - smooth(1.5, 2.9, l); if (face > .05) { const h = mix(26, 44, near) * min(dpr, 2) * (H / (innerHeight * dpr)); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); P.town.use({ uView: v.uView, uFlip: 1, uAt: add(add(p, n, .004), to, .02 / l), uPx: [h * 8 / W, h / H], uName: town.name, uSay: near, uBeat: clock * .55 % 1, uAll: smooth(.05, .3, face) }); card(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); } }
      if (base.uShow > .01) { P.corona.use({ ...v, uR: orbR * 22 }); card(); }
      gl.disable(gl.BLEND); P.orb.use({ ...v, uR: orbR }); card(); gl.enable(gl.BLEND);
      gl.enable(gl.CULL_FACE); P.air.use({ ...v, uB: pair.him, uGrow: .005 }); drawFigure(air.near); gl.disable(gl.CULL_FACE);
      for (const s of streaks) { const q = (clock - s.t) / s.long; if (q < 0 || q > 1.35) continue; const a = clamp(q - .32), b = min(1, q); if (b - a > .005) { P.streak.use({ ...v, uA: mixv(s.a, s.b, a * a), uZ: mixv(s.a, s.b, b * b), uWide: s.wide, uTint: s.tint }); card(); } if (s.hit && q >= 1) { gl.disable(gl.DEPTH_TEST); P.glare.use({ ...v, uOrb: s.b, uR: .34, uBack: 0, uBare: (1 - smooth(1, 1.35, q)) * .30 }); card(); gl.enable(gl.DEPTH_TEST); } }
      gl.disable(gl.DEPTH_TEST); if (sunView > .002) { P.glare.use({ ...v, uR: orbR * 34, uBack: 0, uBare: sunView ** .42 * (flip > 0 ? 1 : .7) }); card(); } gl.disable(gl.BLEND); gl.depthMask(true);
    };
    scene(mirror, -1); scene(main, 1); main.settle(); gl.disable(gl.DEPTH_TEST);
    // ---- the glow, and out ----
    soft.bind(); P.thin.use({ uTex: main.tex, uStep: [1 / W, 1 / H], uCut: .62 }); screen(); const wash = (a, b, k) => { for (let i = 0; i < k; i++) { b.bind(); P.blur.use({ uTex: a.tex, uStep: [1 / a.w, 0] }); screen(); a.bind(); P.blur.use({ uTex: b.tex, uStep: [0, 1 / a.h] }); screen(); } }; wash(soft, soft2, 1); softer.bind(); P.thin.use({ uTex: soft.tex, uStep: [1 / soft.w, 1 / soft.h], uCut: 0 }); screen(); wash(softer, softer2, 2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); P.last.use({ uTex: main.tex, uSoft: soft.tex, uSofter: softer.tex, uTime: clock, uFade: smooth(0, 1.1, seen), uOpen: 1 }); screen();
    if (timed) { gl.endQuery(timer.TIME_ELAPSED_EXT); queries.push({ q: timed, frame: frames }); }
    pace(dt);
  }
  // Starts small and sharpens for as long as the card keeps up.
  let slow = 0;
  function pace(dt) {
    let ms = 0; if (timer) { while (queries.length && gl.getQueryParameter(queries[0].q, gl.QUERY_RESULT_AVAILABLE)) { const t = gl.getQueryParameter(queries[0].q, gl.QUERY_RESULT) / 1e6; if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) cost += ((t || cost) - cost) * .1; gl.deleteQuery(queries.shift().q); } ms = cost; } slow += (dt * 1000 - slow) * .05; if (fixed || document.hidden || ++judged < 70) return; judged = 0;
    const heavy = ms || slow * .6, area = 1.22; if (heavy > 13.5 && sharp > .4) sharp = max(.4, sharp / 1.15); else if (heavy * area < 11 && sharp < 1 && heavy > 0) sharp = min(1, sharp * 1.105); else return; measure();
  }

  // ---- a tap: a shooting star comes down there ----
  const pickTo = (() => { const fb = gl.createFramebuffer(), a = G.texture(1, 1), b = G.texture(1, 1), d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, 1, 1); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, b, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); return fb; })();
  function pick([x, y], cam) {
    const m = mul(new Float32Array([W, 0, 0, 0, 0, H, 0, 0, 0, 0, 1, 0, -x * W, -y * H, 0, 1]), cam.view), px = new Uint8Array(4), pz = new Uint8Array(4), v = { uView: m, uFlip: 1 }; gl.bindFramebuffer(gl.FRAMEBUFFER, pickTo); gl.viewport(0, 0, 1, 1); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE);
    P.pick.use({ ...v, uWho: 1, uB: pair.him }); drawFigure(him.near); P.pick.use({ uWho: 2, uB: pair.her }); drawFigure(her.near); P.gownPick.use({ ...v, uWho: 2 }); drawSheet(); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pz); gl.clearColor(1, 1, 1, 1);
    const ray = unit(sub(apply(cam.back, [x, y, 1]), cam.eye)), who = Math.round(px[3] / 100); if (!who) return { who: 0, ray }; const w = (pz[0] / 255 + pz[1] / 255 / 255 + pz[2] / 255 / 65025) * 20; return { who, ray, d: unit([px[0] / 127.5 - 1, px[1] / 127.5 - 1, px[2] / 127.5 - 1]), at: add(cam.eye, ray, w / dot(ray, cam.forward)) };
  }
  function tap(p, cam, orb) {
    const h = pick(p, cam), D = len(sub(cam.at, cam.eye)), r = (a, b) => a + Math.random() * (b - a), from = add(add(cam.right, cam.up, r(.7, 1.3)), cam.forward, r(-.5, .1)), side = Math.random() < .5 ? -1 : 1; from[0] = cam.right[0] * side + cam.up[0] * 1.1 - cam.forward[0] * .2; from[1] = cam.right[1] * side + cam.up[1] * 1.1 - cam.forward[1] * .2; from[2] = cam.right[2] * side + cam.up[2] * 1.1 - cam.forward[2] * .2; streaks.splice(0, max(0, streaks.length - 5));
    if (h.who) { const s = { a: add(h.at, unit(from), D * .42), b: h.at, t: clock, long: .5, wide: .0035 * D * .5, tint: h.who === 1 ? [1, .55, .2] : [.9, .95, 1], hit: 1 }; streaks.push(s); if (h.who === 2) { hits.push({ d: h.d, r: r(.045, .085), t: clock + .5 }); if (hits.length > 24) hits.shift(); } sound.fall(h.who, p[0], p[1]); return; }
    const water = h.ray[1] < 0 ? -cam.eye[1] / h.ray[1] : 0; if (water && water < 14) { const at = add(cam.eye, h.ray, water); streaks.push({ a: add(at, unit(from), 1.6), b: at, t: clock, long: .45, wide: .008, tint: [.8, .9, 1], hit: 1 }); ring(at[0], at[2], dance + .45, 2.6); sound.fall(3, p[0], p[1]); return; }
    const o = add(cam.eye, h.ray, 9); streaks.push({ a: add(o, unit(from), 1.5), b: add(o, unit(from), -1.7), t: clock, long: .7, wide: .014, tint: [.9, .95, 1], hit: 0 }); sound.fall(0, p[0], p[1]);
  }
  maps.none = G.texture(1, 1, { data: new Uint8Array([0, 0, 0, 255]) }); document.body.classList.add('on'); requestAnimationFrame(frame); await wait(300); await maps.second(); maps.sharp = 1;
}
