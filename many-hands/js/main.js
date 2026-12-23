'use strict';
const $ = id => document.getElementById(id), touch = matchMedia('(pointer:coarse)').matches, slim = touch || Math.min(innerWidth, innerHeight) < 600, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const App = { T: 0, vel: 1, want: 1, held: false, zoom: 1, px: 0, py: 0, ready: false, scale: .55, top: 1, frame: 0, hands: [], holes: 0, t0: performance.now(), fade: 0 };

if (!gl || !FLOAT) { $('sorry').hidden = false; throw new Error('needs WebGL2 with float render targets'); }

// ── programs, tables and meshes ──
const G = {
  trans: airTrans(), multi: airMulti(), sky: airSky(), amb: airAmb(), ground: groundShader(), dome: skyShader(), stone: stoneShader(), grass: grassShader(), stars: starShader(), dot: dotShader(), pit: pitShader(), glint: glintShader(), beam: beamShader(), mote: moteShader(), sheep: sheepShader(), haze: hazeShader(), mix: mixShader(), down: downShader(), up: upShader(), last: lastShader(), noise: noiseShader() };
const MIE = 1.0, tNoise = target(512, 512, 'rgba8', { wrap: gl.REPEAT, mip: true }), tTrans = target(256, 64, 'rgba16f'), tMulti = target(32, 32, 'rgba16f'), tSky = target(256, 128, 'rgba16f'), tAmb = target(4, 1, 'rgba16f', { filter: gl.NEAREST }), tFace = target(slim ? 768 : 1024, slim ? 1008 : 1344, 'r16f'), tNear = target(slim ? 1024 : 2048, slim ? 1024 : 2048, 'r8', { mip: true }), tPits = target(slim ? 1024 : 2048, slim ? 1344 : 2688, 'r8', { mip: true });
gl.bindTexture(gl.TEXTURE_2D, tSky.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
gl.disable(gl.DEPTH_TEST); tNoise.bind(); G.noise.use(); full(); gl.bindTexture(gl.TEXTURE_2D, tNoise.t); gl.generateMipmap(gl.TEXTURE_2D); tTrans.bind(); G.trans.use({ uMie: MIE }); full(); tMulti.bind(); G.multi.use({ uMie: MIE, uT: tTrans.t }); full(); for (const t of [tPits, tNear]) { t.bind(true); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.generateMipmap(gl.TEXTURE_2D); }
const tSdf = texture(SDF.nx, SDF.ny, 'r32f', { data: outlineField() });
function air(sun, moon, moonE, glow = 0) { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); tSky.bind(); G.sky.use({ uMie: MIE, uT: tTrans.t, uM: tMulti.t, uSun: sun, uMoon: moon, uMoonE: moonE, uGlow: glow }); full(); tAmb.bind(); G.amb.use({ uSky: tSky.t }); full(); }
// How bright the sky is for each height of the Sun, measured once, so the exposure can be worked out without reading anything back later.
const glowAt = (() => { const px = new Float32Array(16), out = []; for (let e = -16; e <= 60; e += 2) { air([0, Math.sin(e * RAD), -Math.cos(e * RAD)], [0, 1, 0], 0); gl.readPixels(0, 0, 4, 1, gl.RGBA, gl.FLOAT, px); out.push([(px[0] * .25 + px[1] * .65 + px[2] * .1) * .8, (px[12] * .3 + px[13] * .6 + px[14] * .1) * 2.2]); } const f = (i, x) => out[i][0] + out[i][1] * x + 1e-7; return s => { const e = Math.asin(s[1]) / RAD, x = clamp((e + 16) / 2, 0, out.length - 1.001), i = x | 0, south = lerp(.12, 1, ease(.45, -.35, s[2] / Math.hypot(s[0], s[2]))); return Math.exp(lerp(Math.log(f(i, south)), Math.log(f(i + 1, south)), x - i)); }; })();

const vao = f => { const v = gl.createVertexArray(); gl.bindVertexArray(v); f(); gl.bindVertexArray(null); return v; }, attr = (i, n, t = gl.FLOAT, d = 0, norm = false) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, 0, 0); gl.vertexAttribDivisor(i, d); };
const meshVao = M => vao(() => { buffer(M.P); attr(0, 3); buffer(M.N); attr(1, 3); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, M.I, gl.STATIC_DRAW); }), M = stoneMesh(STONE, TH, [0, 9], 4, slim ? 30 : 44, slim ? 160 : 240), vStone = meshVao(M);
const vGround = vao(() => { const q = [], X = [-5000, -400, -60, 60, 400, 5000], Z = [-6000, -500, -90, -20, 60, 300]; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) q.push(X[i], Z[j], X[i], Z[j + 1], X[i + 1], Z[j], X[i + 1], Z[j], X[i], Z[j + 1], X[i + 1], Z[j + 1]); buffer(new Float32Array(q)); attr(0, 2); });
const BLADES = slim ? 60000 : 170000, vGrass = vao(() => { buffer(grassField(BLADES)); attr(0, 4, gl.FLOAT, 1); }), MOTES = slim ? 900 : 2600, vMotes = vao(() => { const r = rng(8); buffer(Float32Array.from({ length: MOTES * 4 }, r)); attr(0, 4); });
const STARN = (() => { const b = Uint8Array.from(atob(STARS), c => c.charCodeAt(0)), v = new DataView(b.buffer), n = b.length / 6, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([v.getUint16(i * 6, true) / 65535 * 2 * Math.PI, v.getInt16(i * 6 + 2, true) / 32767 * Math.PI / 2, v.getUint8(i * 6 + 4) / 34 - 2, v.getUint8(i * 6 + 5) / 100 - .4], i * 4); return { n, v: vao(() => { buffer(a); attr(0, 4); }) }; })();
const rockM = ROCKS.map(([x, z, w, h, r], i) => { const c = Math.cos(r), s = Math.sin(r), m = smallStone(w, h, 21 + i); return { m: [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, 0, z, 1], v: meshVao(m), n: m.I.length }; }), rockU = new Float32Array(14 * 4), sheepD = new Float32Array(FLOCK * SHEEP.length * 8), sheepB = buffer(sheepD, gl.DYNAMIC_DRAW), BALL = ball(), vSheep = vao(() => { buffer(BALL); attr(0, 3); gl.bindBuffer(gl.ARRAY_BUFFER, sheepB); for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); } }), I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

ROCKS.forEach(([x, z, w, h], i) => rockU.set([x, z, w, h], i * 4));

// ── the holes ── one buffer for each day, filled as the workers finish
const HOLES = [];
function addHoles(r) {
  const b = buffer(r.data), v = gl.createVertexArray(); HOLES[r.day] = { b, v, starts: r.starts }; App.holes += r.count;
  gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.vertexAttribDivisor(0, 0); gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_SHORT, 8 * 31, 0);
  tPits.bind(); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); G.pit.use({ uPt: slim ? 2.5 : 4, uInk: 1, uEvery: 2, uBox: [FACE.x0, 0, FACE.w, FACE.h] }); gl.drawArrays(gl.POINTS, 0, r.count / 31 | 0);
  tNear.bind(); gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_SHORT, 8 * 29, 0); G.pit.use({ uPt: slim ? 5.5 : 11, uInk: 1, uEvery: 1, uBox: [NEAR.x, NEAR.y, NEAR.s, NEAR.s] }); gl.drawArrays(gl.POINTS, 0, r.count / 29 | 0); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
  for (const t of [tPits, tNear]) { gl.bindTexture(gl.TEXTURE_2D, t.t); gl.generateMipmap(gl.TEXTURE_2D); } gl.vertexAttribDivisor(0, 1); gl.bindVertexArray(null);
}
function drawHoles(p, h, step) { // the holes that are open now: this step's and the next one's
  const s = Math.floor(step), n = h.starts.length - 1, a = clamp(s, 0, n), b = clamp(s + 2, 0, n); if (b <= a || h.starts[b] === h.starts[a]) return; gl.bindVertexArray(h.v); gl.bindBuffer(gl.ARRAY_BUFFER, h.b); gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_SHORT, 0, h.starts[a] * 8); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, h.starts[b] - h.starts[a]);
}
const eachOpen = (o, f) => { if (o.day >= 0 && HOLES[o.day]) f(HOLES[o.day], o.step); for (const h of App.hands) if (h.day === o.day && o.step > h.s0 - 1 && o.step < h.s0 + h.starts.length - 1) f(h, o.step - h.s0); };

// ── your hands ──
const KEY = 'many-hands';
function addHand(h, keep) { const r = drillHand(h, h.s0), v = gl.createVertexArray(); gl.bindVertexArray(v); const b = buffer(r.data); gl.enableVertexAttribArray(0); gl.vertexAttribDivisor(0, 1); gl.bindVertexArray(null); App.hands.push({ ...h, v, b, starts: Uint32Array.from(r.starts) }); App.holes += r.data.length / 4; if (keep) try { localStorage.setItem(KEY, JSON.stringify(App.hands.slice(-60).map(({ day, s0, x, y, size, rot, flip }) => ({ day, s0, x: +x.toFixed(2), y: +y.toFixed(2), size: +size.toFixed(2), rot: +rot.toFixed(2), flip })))); } catch {} }

// ── frame buffers ── half the memory where the smaller float format can be drawn to
const HDR = (() => { const t = target(4, 4, 'r11'), ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; t.free(); return ok ? 'r11' : 'rgba16f'; })();
let B = null;
function resize() {
  const area = innerWidth * innerHeight, dpr = Math.min(devicePixelRatio || 1, slim ? 1.6 : 1.75, Math.sqrt((slim ? 1.3e6 : 2.4e6) / Math.max(area, 1))), W = Math.max(2, Math.round(innerWidth * dpr * App.scale)), H = Math.max(2, Math.round(innerHeight * dpr * App.scale)); if (B && B.W === W && B.H === H) return; if (B) B.free();
  canvas.width = W; canvas.height = H; const S = gl.getInternalformatParameter(gl.RENDERBUFFER, HDR === 'r11' ? gl.R11F_G11F_B10F : gl.RGBA16F, gl.SAMPLES), samples = Math.min(slim ? 2 : 4, S && S.length ? S[0] : 0), rb = f => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, W, H); return r; };
  const c = rb(HDR === 'r11' ? gl.R11F_G11F_B10F : gl.RGBA16F), d = rb(gl.DEPTH_COMPONENT24), ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
  const depth = texture(W, H, 'depth', { filter: gl.NEAREST }), a = target(W, H, HDR, { depth }), b = target(W, H, HDR, { depth }), hz = target(W + 1 >> 1, H + 1 >> 1, 'rgba16f'), mips = []; let w = W, h = H; for (let i = 0; i < 7 && Math.min(w, h) > 8; i++) { w = w + 1 >> 1; h = h + 1 >> 1; mips.push(target(w, h, HDR)); }
  B = { W, H, ms, depth, a, b, hz, mips, free() { gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); gl.deleteFramebuffer(ms); gl.deleteTexture(depth); a.free(); b.free(); hz.free(); mips.forEach(m => m.free()); } };
}

// ── one frame ──
let view = null;
function render(o, now) {
  resize(); const { W, H } = B, asp = W / H, cam = o.cam, time = now / 1000; App.frame++;
  const ce = [cam[0], cam[1], cam[2]], tg = [cam[3], cam[4], cam[5]], off = V.sub(ce, tg), dist = V.len(off) * App.zoom, yaw = App.px * .16 + (calm ? 0 : Math.sin(time * .11) * .012), pit = App.py * .10; let dir = V.norm(off); { const c = Math.cos(yaw), s = Math.sin(yaw); dir = [dir[0] * c + dir[2] * s, dir[1] + pit, -dir[0] * s + dir[2] * c]; dir = V.norm(dir); }
  const eye = V.add(tg, dir, dist); eye[1] = Math.max(eye[1], 1.2); const half = Math.max(Math.tan(cam[6] * RAD / 2), Math.min(1.15, (o.wide || 9.4) / dist / asp)), fov = 2 * Math.atan(half), P = M4.persp(fov, asp, .3, 7000), Vw = M4.look(eye, tg), VP = M4.mul(P, Vw), IVP = M4.inv(VP), pix = 2 * half / H, X = [Vw[0], Vw[4], Vw[8]], Y = [Vw[1], Vw[5], Vw[9]];
  view = { eye, IVP, VP, o };
  // light
  const sunC = sunlight(o.sun[1], MIE), ME = .020 * o.moonE, moonC = sunlight(o.moon[1], MIE).map(x => x * ME), day = sunC[0] > moonC[0] * 1.0 || !o.moonE, L = day ? o.sun : o.moon, el = Math.asin(o.sun[1]) / RAD, S = o.S;
  const Lc = (day ? sunC : moonC).map(x => x * .85), gold = day ? [1.10, .80, .47] : [.80, .95, 1.12], Gc = Lc.map((x, i) => x * gold[i]); const sL = Math.max(L[1], 0), key = glowAt(o.sun) + glowAt(o.moon) * ME * .5 * (o.moonE ? 1 : 0) + (Lc[0] * .3 + Lc[1] * .6 + Lc[2] * .1) * (.10 + sL * .5) * .8, night = ease(-3, -11, el);
  const EV = App.ev = 1.62 / Math.pow(key + .012, .90) * (1 - .30 * night * o.moonE) * (1 + .55 * ease(12, 34, el));
  air(o.sun, o.moon, ME * .42, night);
  // what the stone lets through, as a picture on its north face
  const open = L[2] < -.01 && L[1] > .004; App.open = 0; tFace.bind(true); if (open) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); eachOpen(o, (h, s) => { const f = Math.floor(s); G.dot.use({ uL: L, uStep: s + (h.s0 || 0), uSpread: 1 }); drawHoles(G.dot, h, s); }); gl.disable(gl.BLEND); }
  flock(o.T, sheepD, rockU); gl.bindBuffer(gl.ARRAY_BUFFER, sheepB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sheepD);
  const common = { uVP: VP, uIVP: IVP, uL: L, uLc: Lc, uGold: Gc, uEye: eye, uTime: time % 4000, uSnow: S.snow, uHaze: S.haze, uPix: pix, uFace: tFace.t, uSdf: tSdf, uAmb: tAmb.t, uNoise: tNoise.t, uSky: tSky.t, uRoot: S.root, uTip: S.tip, uBare: S.bare, uTall: S.tall, uFlower: S.flower, uRock: rockU };
  gl.bindFramebuffer(gl.FRAMEBUFFER, B.ms); gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
  G.stone.use({ ...common, uM: I4, uPits: tPits.t, uNear: tNear.t, uBig: 1 }); gl.bindVertexArray(vStone); gl.enable(gl.CULL_FACE); gl.drawElements(gl.TRIANGLES, M.I.length, gl.UNSIGNED_INT, 0);
  for (const r of rockM) { G.stone.use({ uM: r.m, uBig: 0 }); gl.bindVertexArray(r.v); gl.drawElements(gl.TRIANGLES, r.n, gl.UNSIGNED_INT, 0); } gl.disable(gl.CULL_FACE);
  G.sheep.use(common); gl.bindVertexArray(vSheep); gl.drawArraysInstanced(gl.TRIANGLES, 0, BALL.length / 3, FLOCK * SHEEP.length);
  G.grass.use({ ...common, uKeep: App.scale < .7 ? .65 : 1 }); gl.bindVertexArray(vGrass); gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, BLADES);
  G.ground.use(common); gl.bindVertexArray(vGround); gl.drawArrays(gl.TRIANGLES, 0, 150);
  G.dome.use({ ...common, uSun: o.sun, uSunC: sunC, uMoon: o.moon, uMoonC: moonC.map(x => x), uCloud: S.cloud, uWind: time * .10 * S.wind + o.T * .55, uNight: night, uAurora: o.aurora * night * .9 }); full();
  if (night > 0) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); G.stars.use({ uVP: VP, uEye: eye, uSid: [o.sid, 0], uNight: night * .30 * (1 - .5 * o.moonE), uPx: Math.max(1, H / 800), uTime: time % 1000 }); gl.bindVertexArray(STARN.v); gl.drawArrays(gl.POINTS, 0, STARN.n); gl.disable(gl.BLEND); gl.depthMask(true); }
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, B.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, B.a.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  gl.disable(gl.DEPTH_TEST); B.hz.bind(); G.haze.use({ ...common, uDepth: B.depth, uFrame: App.frame % 64 }); full();
  const eachLit = f => { if (open) eachOpen(o, (h, s) => { const n = App.open = h.starts[clamp(Math.floor(s) + 1, 0, h.starts.length - 1)] - h.starts[clamp(Math.floor(s), 0, h.starts.length - 1)]; f(h, s, n, 1 / (1 + n / 1600), { uVP: VP, uL: L, uEye: eye, uStep: s + (h.s0 || 0), uPix: pix, uC: Gc }); }); };
  // beams go in with the haze, at half size
  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
  eachLit((h, s, n, many, base) => { G.beam.use({ ...base, uFar: 110, uThin: (slim ? 2 : 1) * (n > 3500 ? 3 : n > 1500 ? 2 : 1), uGain: .040 * (.35 + S.haze * .9) * (.10 + .90 * many * many), uTime: time % 1000, uNoise: tNoise.t, uDepth: B.depth, uTx: [1 / B.hz.w, 1 / B.hz.h] }); drawHoles(G.beam, h, s); }); gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, B.b.f); gl.viewport(0, 0, W, H); gl.depthMask(false); G.mix.use({ uA: B.a.t, uB: B.hz.t, uTx: [1 / B.hz.w, 1 / B.hz.h] }); full();
  // light on the face of the stone, and on whatever is floating about
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  eachLit((h, s, n, many, base) => { G.glint.use({ ...base, uX: X, uY: Y, uGain: .75 * (.45 + .55 * many), uHot: 1 + 9 * many }); drawHoles(G.glint, h, s); });
  G.mote.use({ ...common, uAt: [0, 9, 18], uMote: S.mote, uPx: H / 900 }); gl.bindVertexArray(vMotes); gl.drawArrays(gl.POINTS, 0, MOTES);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
  let src = B.b; B.mips.forEach((m, i) => { m.bind(); G.down.use({ uA: src.t, uTx: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); full(); src = m; });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = B.mips.length - 1; i > 0; i--) { const m = B.mips[i - 1], s = B.mips[i]; m.bind(); G.up.use({ uA: s.t, uTx: [1 / s.w, 1 / s.h], uK: .95 }); full(); } gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); G.last.use({ uA: B.b.t, uB: B.mips[0].t, uEV: EV, uBloom: 1 / (B.mips.length + 1) * .72, uFade: App.fade, uFrame: App.frame % 61, uCool: day ? night * .5 : .62, uAsp: asp }); full();
}

canvas.addEventListener('webglcontextlost', () => { App.ready = false; $('sorry').textContent = 'The graphics card has let go of the stone. Reload the page to put it back.'; $('sorry').hidden = false; });

// ── time, hands, captions ──
let last = 0, slow = 0, fine = 0; const line = $('line'), hint = $('hint');
function caption(o) {
  const c = say.find(c => o.T >= c[0] && o.T < c[1]), t = c ? c[2] === '#' ? App.total.toLocaleString('en-GB') + ' holes. Each lets the Sun through for a minute or two, twice a year.' : c[2] : ''; if (t && line.textContent !== t) line.textContent = t; line.classList.toggle('on', !!t);
  let h = ''; if (!App.moved && o.T > 14 && o.T < 24 && o.seg.day === 0) h = 'Drag to move it yourself.'; if (c && c[2].startsWith('There is room') && !App.pressed) h = 'Press the stone.'; if (h) hint.textContent = h; hint.classList.toggle('on', !!h);
}
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.1, (now - last) / 1000 || .016); last = now; if (!App.ready) return;
  App.fade = Math.min(1, App.fade + dt / 1.4);
  if (App.held) { const k = 1 - Math.exp(-dt * 14), step = App.goal * k; App.goal -= step; App.T += step; App.vel = lerp(App.vel, step / dt, .3); } else { App.vel = lerp(App.vel, App.paused ? 0 : 1, 1 - Math.exp(-dt * (Math.abs(App.vel) > 1.2 || App.vel < 0 ? 1.6 : 3))); App.T += App.vel * dt; }
  App.T = ((App.T % END) + END) % END; App.px += (App.tx - App.px || 0) * Math.min(1, dt * 2.5); App.py += (App.ty - App.py || 0) * Math.min(1, dt * 2.5); App.zoom += ((App.tz || 1) - App.zoom) * Math.min(1, dt * 6);
  const o = moment(App.T); render(o, now); caption(o); if (typeof Sound !== 'undefined') Sound.tick(o, App, dt);
  // starts small, draws more pixels while there is time to spare, and goes back for good if there isn't
  if (document.visibilityState !== 'visible' || App.fixed || App.frame < 12) return; slow = lerp(slow, dt > .026 ? 1 : 0, .04); fine = dt < .021 ? fine + 1 : Math.max(0, fine - 6);
  if (slow > .6 && App.scale > .4) { App.scale = Math.max(.4, App.scale * .82); App.top = App.scale; slow = 0; fine = 0; } else if (fine > 24 && App.scale < App.top) { App.scale = Math.min(App.top, App.scale * 1.22); fine = 0; }
}

// ── hands on ── drag sideways to move the Sun, press the stone to leave a hand, scroll or pinch to come closer
{
  App.tx = App.ty = 0; App.tz = 1; App.goal = 0; const P = new Map(); let gone = 0, t0 = 0, gap = 0;
  const wake = () => { if (typeof Sound !== 'undefined') Sound.start(); };
  canvas.addEventListener('pointerdown', e => { if (!App.ready) return; canvas.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); wake(); if (P.size === 1) { gone = 0; t0 = e.timeStamp; App.goal = 0; } else { App.held = false; const [a, b] = [...P.values()]; gap = Math.hypot(a[0] - b[0], a[1] - b[1]); gone = 99; } });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { App.tx = -(e.clientX / innerWidth * 2 - 1); App.ty = (e.clientY / innerHeight * 2 - 1); } const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0]; p[0] = e.clientX; p[1] = e.clientY;
    if (P.size === 2) { const [a, b] = [...P.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); App.tz = clamp(App.tz * gap / g, .3, 1.5); gap = g; return; }
    gone += Math.abs(dx) + Math.abs(e.movementY || 0) * .5; if (gone > 6) { App.held = true; App.moved = true; App.goal += dx / Math.min(innerWidth, 1100) * 12 * ((moment(App.T).rate || 1) > 1.5 ? .5 : 1); document.body.classList.add('drag'); }
  });
  const up = e => { if (!P.delete(e.pointerId)) return; if (App.held) { App.held = false; App.vel = clamp(App.vel, -14, 14); } else if (gone <= 6 && e.type === 'pointerup' && e.timeStamp - t0 < 700) press(e.clientX, e.clientY); document.body.classList.remove('drag'); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  addEventListener('wheel', e => { App.tz = clamp(App.tz * Math.exp(e.deltaY * .0012), .3, 1.5); }, { passive: true });
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key; if (k === 'ArrowRight' || k === 'ArrowLeft') { App.vel = k === 'ArrowRight' ? 5 : -5; App.moved = true; wake(); e.preventDefault(); } else if (k === ' ' && e.target === document.body) { App.paused = !App.paused; wake(); e.preventDefault(); } else if (k === 'Enter' && e.target === document.body) { wake(); press(innerWidth / 2, innerHeight * .42); } });
  // Where a press lands on the face of the stone. A press on the shadow is followed back along the light.
  function press(cx, cy) {
    if (!view) return; const { IVP, o, eye } = view, un = z => { const x = cx / innerWidth * 2 - 1, y = 1 - cy / innerHeight * 2, w = [0, 1, 2, 3].map(i => IVP[i] * x + IVP[4 + i] * y + IVP[8 + i] * z + IVP[12 + i]); return [w[0] / w[3], w[1] / w[3], w[2] / w[3]]; }, a = un(-1), d = V.norm(V.sub(un(1), a)); let t = (TH - eye[2]) / d[2], x = eye[0] + d[0] * t, y = eye[1] + d[1] * t;
    if (t < 0 || outline(x, y) > -.5) { const L = o.moonE > .5 ? o.moon : o.sun; t = -eye[1] / d[1]; if (d[1] >= 0 || L[1] < .01 || L[2] > -.01) return; const g = V.add(eye, d, t), k = (TH - g[2]) / L[2]; if (k < 0) return; x = g[0] + L[0] * k; y = g[1] + L[1] * k; if (outline(x, y) > -.5) return; }
    if (o.day < 0 || o.step < 0 || o.step > DAYS[o.day].steps + 20 || y < .8) return; const r = Math.random; App.pressed = true; addHand({ day: o.day, s0: Math.max(0, Math.round(o.step) - (App.paused ? 14 : 3)), x, y, size: 2.5 + r() * .5, rot: (r() - .5) * .5 - x * .02, flip: r() < .5 ? -1 : 1 }, true); if (typeof Sound !== 'undefined') Sound.hand(x);
  }
  $('sound').addEventListener('click', () => { if (typeof Sound !== 'undefined') Sound.toggle(); });
}

// ── drilling ── the count is the real one
(async () => {
  const motion = new Int16Array(await (await fetch('motion.bin')).arrayBuffer()), n = Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 4) - 2)), quality = slim ? .62 : 1, jobs = [9, 4, 3, 0, 7, 6, 5, 1, 8, 2], tally = $('tally'); let done = 0, shown = 0, so = 0;
  const count = setInterval(() => { shown += (so - shown) * .2; tally.textContent = Math.round(shown).toLocaleString('en-GB'); }, 40);
  await new Promise((ok, bad) => { const next = w => jobs.length && w.postMessage({ motion, days: [jobs.shift()], quality }); for (let i = 0; i < n; i++) { const w = new Worker('js/driller.js'); w.onerror = e => bad(new Error(e.message)); w.onmessage = e => { if (typeof e.data === 'number') { so += e.data; return; } addHoles(e.data); if (++done === DAYS.length) ok(); if (jobs.length) next(w); else if (done >= DAYS.length - n + 1) setTimeout(() => w.terminate(), 4000); }; next(w); } });
  App.total = App.holes; clearInterval(count); tally.textContent = App.total.toLocaleString('en-GB');
  try { for (const h of JSON.parse(localStorage.getItem(KEY)) || []) if (DAYS[h.day]) addHand(h, false); } catch {}
  App.t0 = performance.now(); App.ready = true; document.body.classList.add('go');
})().catch(e => { console.error(e); $('sorry').hidden = false; });
requestAnimationFrame(loop);
