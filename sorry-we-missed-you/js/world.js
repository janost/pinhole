// The world outside the door. update() moves the sun, prepare() draws the sky and shadows, view() draws a picture of it all.
import * as G from './gl.js';
import { gl, clamp, mix, smooth, norm, cross } from './gl.js';
import * as S from './glsl.js';
import { buildTown, buildHills, buildProps, WATER, ground } from './town.js';
import { folkMesh, FOLKATTR } from './folk.js';

export const EYE = [0, 1.55, 0];
const FAR = 9000;

// Colours of the day by the sun's height in degrees: zenith, horizon, sunlight, glow round the sun, sky light under cloud.
const DAY = [
  [-14, [.0035, .007, .020], [.010, .016, .034], [0, 0, 0], [0, 0, 0], [.012, .016, .026]],
  [-7, [.010, .020, .060], [.10, .065, .085], [0, 0, 0], [.10, .035, .02], [.05, .045, .065]],
  [-2, [.035, .065, .17], [.52, .22, .13], [.25, .06, .015], [.75, .22, .06], [.20, .13, .15]],
  [2, [.07, .13, .31], [.98, .46, .20], [2.1, .72, .20], [1.5, .55, .16], [.42, .29, .27]],
  [9, [.10, .22, .50], [.95, .69, .43], [3.3, 1.95, .95], [1.1, .65, .30], [.52, .46, .44]],
  [22, [.10, .27, .66], [.66, .77, .86], [3.9, 3.1, 2.2], [.45, .38, .26], [.55, .62, .70]],
  [62, [.08, .23, .64], [.55, .73, .90], [4.1, 3.7, 3.1], [.22, .22, .18], [.60, .70, .82]],
];
function sky(el) {
  let i = 0; while (i < DAY.length - 2 && el > DAY[i + 1][0]) i++;
  const a = DAY[i], b = DAY[i + 1], t = clamp((el - a[0]) / (b[0] - a[0])); return [1, 2, 3, 4, 5].map(k => a[k].map((v, j) => mix(v, b[k][j], t)));
}
const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [-Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };
const near = a => ((a + 180) % 360 + 360) % 360 - 180;   // an angle, as degrees either side of zero
const grey = (c, k) => { const l = c[0] * .3 + c[1] * .55 + c[2] * .15; return c.map(v => mix(v, l, k)); };
const scale = (c, k) => c.map(v => v * k);

export function createWorld({ shadow = 2048, skyW = 384, samples = 4 } = {}) {
  const P = {
    solid: G.program(S.VS, S.FS, S.ATTR), folk: G.program(S.FOLKVS, S.FS, FOLKATTR), water: G.program(S.WATERVS, S.WATER), back: G.program(S.BACKVS, S.BACK), sky: G.program(G.FULL, S.SKY),
    depth: G.program(S.VS, S.DEPTHFS, S.ATTR), depthFolk: G.program(S.FOLKVS, S.DEPTHFS, FOLKATTR), fall: G.program(S.FALLVS, S.FALLFS), fw: G.program(S.FWVS, S.FWFS),
    ao: G.program(S.AOVS, S.AOFS, S.ATTR), grow: G.program(G.FULL, S.GROW), n3: G.program(G.FULL, S.NOISE3D),
  };
  const upload = ({ buf, idx, count }) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    [[0, 3, gl.FLOAT, false, 0], [1, 4, gl.BYTE, true, 12], [2, 3, gl.UNSIGNED_BYTE, true, 16], [3, 1, gl.UNSIGNED_BYTE, false, 19], [4, 2, gl.UNSIGNED_SHORT, true, 20], [5, 2, gl.FLOAT, false, 24], [6, 1, gl.FLOAT, false, 32]].forEach(([l, n, t, norm_, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, norm_, 36, o); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
    return { vao, count, draw() { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0); } };
  };
  const town = buildTown(), AO = 2048, stat = upload(town.mesh.pack(AO)), hills = upload(buildHills().pack()), props = Object.fromEntries(Object.entries(buildProps()).map(([k, m]) => [k, upload(m.pack())])), folk = folkMesh();
  const lamps = new Float32Array(48); town.lamps.slice(0, 12).forEach((l, i) => lamps.set([...l, 1], i * 4));
  const I = G.place(0, 0, 0);

  // tileable 2D noise, three independent channels
  const tNz = (() => {
    const N = 256, d = new Uint8Array(N * N * 4), r = G.rng(3), f = new Float32Array(N * N * 3);
    for (let o = 0; o < 6; o++) { const p = 4 << o, g = Float32Array.from({ length: p * p * 3 }, r), a = .5 ** o; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * p, v = y / N * p, i = u | 0, j = v | 0, s = (u - i) ** 2 * (3 - 2 * (u - i)), t = (v - j) ** 2 * (3 - 2 * (v - j)), i1 = (i + 1) % p, j1 = (j + 1) % p; for (let c = 0; c < 3; c++) f[(y * N + x) * 3 + c] += a * mix(mix(g[(j * p + i) * 3 + c], g[(j * p + i1) * 3 + c], s), mix(g[(j1 * p + i) * 3 + c], g[(j1 * p + i1) * 3 + c], s), t); } }
    for (let i = 0; i < N * N; i++) { for (let c = 0; c < 3; c++) d[i * 4 + c] = clamp((f[i * 3 + c] / 1.97 - .5) * 1.9 + .5) * 255; d[i * 4 + 3] = 255; }
    const t = G.texture(N, N, 'rgba8', { data: d, wrap: gl.REPEAT, mips: true }); G.mipmap(t); return t;
  })();
  const N3 = 64, tN3 = { t: gl.createTexture(), target: gl.TEXTURE_3D };
  const rtSky = [0, 1].map(() => G.target(skyW, skyW / 2, 'rgba16f', { mips: true })); let skyI = 0, frame = 0;
  // the panorama may wrap in neither direction, so clamp is right
  const rtSh = (() => { const t = G.texture(shadow, shadow, 'depth', { filter: gl.LINEAR, compare: true }), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.t, 0); gl.drawBuffers([gl.NONE]); return { tex: t, draw: fb, w: shadow, h: shadow }; })();
  let rtAO = G.target(AO, AO, 'rgba16f');

  const U = {}, Wd = { P, folk, props, U, town, tSky: null, objects: [], fw: Array.from({ length: 6 }, () => ({ p: [0, 0, 0], t: -9, c: [1, 1, 1], k: 0 })), fwLight: [0, 0, 0] };

  const lightVP = (L, half, ctr, depth = 260) => { const up = Math.abs(L[1]) > .95 ? [0, 0, -1] : [0, 1, 0]; const eye = G.add(ctr, L, depth / 2); return G.mul(G.ortho(-half, half, -half, half, 1, depth), G.view(eye, scale(L, -1), up)); };

  // Load-time work, a slice at a time so the page stays alive.
  Wd.warm = function* () {
    gl.bindTexture(gl.TEXTURE_3D, tN3.t); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, N3, N3, N3);
    for (const k of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_3D, gl['TEXTURE_' + k], gl.LINEAR);
    const fb = gl.createFramebuffer(); G.use(P.n3, {});
    for (let z = 0; z < N3; z++) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tN3.t, 0, z); gl.viewport(0, 0, N3, N3); G.use(P.n3, { uZ: (z + .5) / N3 }); G.fullscreen(); if (z % 16 === 15) yield; }
    gl.deleteFramebuffer(fb);
    const N = 72; G.bind(rtAO); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    for (let i = 0; i < N; i++) {
      const y = 1 - (i + .5) / N, a = i * 2.39996, s = Math.sqrt(1 - y * y), L = [s * Math.cos(a), y, s * Math.sin(a)], vp = lightVP(L, 62, [0, -8, -44], 320);
      G.bind(rtSh); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); G.use(P.depth, { uVP: vp, uM: I, uTime: 0, uGust: 0, uLeafN: .45 }); stat.draw(); gl.disable(gl.DEPTH_TEST);
      G.bind(rtAO); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); G.use(P.ao, { uDir: L, uW: 2 / N, uSVP: vp, tSh: rtSh.tex }); stat.draw(); gl.disable(gl.BLEND);
      if (i % 4 === 3) yield;
    }
    const b = G.target(AO, AO, 'rgba16f'); for (const [s, d] of [[rtAO, b], [b, rtAO]]) { G.bind(d); G.use(P.grow, { t: s.tex }); G.fullscreen(); } b.free(); yield;
  };

  // s: the state of the world this frame, as the story leaves it.
  Wd.update = (s, dt, time) => {
    const el = s.sunEl, az = s.sunAz;
    let [zen, hor, sun, glow, camb] = sky(el); { const b = smooth(55, 130, Math.abs(near(az))) * smooth(24, 5, el) * smooth(-13, -5, el) * .85, l = hor[0] * .4 + hor[1] * .5 + hor[2] * .1; hor = hor.map((v, i) => mix(v, l * [.62, .74, 1.18][i], b)); }   // away from a low sun the sky is blue, not gold
    const dull = clamp(s.cov * 1.5 - .75) * .9, night = clamp((3 - el) / 9), k = mix(1, .42, dull);
    const moonOn = smooth(-3, -9, el), sunD = dir(az, el), moonD = dir(-13, 17 + 6 * Math.sin(time * .02)), day = 1 - night;
    const lightD = el > -3.5 ? dir(az, Math.max(el, 1.2)) : moonD, moonC = scale([.045, .062, .10], moonOn * (1 - dull * .8));
    const sunC = el > -3.5 ? scale(sun, (1 - dull * .93)) : moonC;
    const snowy = s.snow, horG = scale(grey(hor, dull * .85), k * mix(1, 1.15, snowy)), zenG = scale(grey(zen.map((v, i) => mix(v, hor[i] * .75, dull * .8)), dull * .7), k), cambG = scale(grey(camb, dull * .8), k);
    const f = s.flash || [0, 0, 0];
    Object.assign(U, {
      uSun: lightD, uSunC: sunC, uTime: time, uGust: s.gust, uSnow: s.snow, uWet: s.wet, uLeafN: s.leafN, uLeafA: s.leafA, uLeafB: s.leafB,
      uNight: Math.max(smooth(6, -3, el), dull * .45), uLit: s.lit ?? mix(.25, .72, night), uLampC: [1.0, .66, .36].map(v => v * mix(1, .5, smooth(-6, -13, el))), uFog: s.fog, uEye: EYE, uShOn: 1, uFlap: 0, uTint: [1, 1, 1],
      uAF: G.add(scale(horG, 1.25), glow, clamp(1 - Math.abs(near(az)) / 90) * .5 * (1 - dull)), uAL: G.add(scale(horG, 1.05), glow, clamp(1 - Math.abs(near(az - 90)) / 90) * .45 * (1 - dull)), uAR: scale(horG, .95), uAU: G.add(scale(zenG, 1.35), cambG, .35),
      uBounce: G.add(scale(sun.map((v, i) => v * [.42, .34, .26][i]), Math.max(Math.sin(el * Math.PI / 180), 0) * .55 * (1 - dull)), G.add(horG, zenG), .10 + .2 * snowy),
      uLamp: lamps,
    });
    for (const [q, a] of [['uAU', 1], ['uAF', .8], ['uAL', .5], ['uAR', .5]]) U[q] = G.add(U[q], f, a);
    U.skyU = { uSun: lightD, uSunC: scale(sunC, el > -3.5 ? 1 : 2.2), uZen: G.add(zenG, f, .5), uHor: G.add(horG, f, .5), uGlow: scale(glow, 1 - dull * .9), uCAmb: G.add(cambG, f, .9), uKey: hor.map(v => v + .1), uCov: s.cov, uWind: s.wind, uBow: s.bow || 0 };
    U.sunD = sunD; U.uDisc = scale(sun, 26 * (1 - dull)); U.uMoon = moonD; U.uMoonC = scale([.75, .80, .88], moonOn * (1 - dull * .7) * .9); U.night = smooth(-2, -10, el) * (1 - dull); U.el = el;
    U.uSVP = lightVP(lightD, 48, s.focus || [0, -8, -40]); U.rain = s.rain; U.s = s; U.dt = dt;
    const fp = new Float32Array(24), fc = new Float32Array(18), sh = new Float32Array(24), sc = new Float32Array(24); Wd.fwLight = [0, 0, 0];
    Wd.fw.forEach((b, i) => { const a = time - b.t, L = a > 0 && a < 3 ? Math.exp(-a * 2.0) * 1.5 * b.amp : 0; fp.set([...b.p, L], i * 4); fc.set(b.c, i * 3); sh.set([...b.p, a], i * 4); sc.set([...b.c, b.k], i * 4); for (let j = 0; j < 3; j++) Wd.fwLight[j] += b.c[j] * L; });
    Object.assign(U, { uFw: fp, uFwC: fc, uB: sh, uBC: sc });
    U.fall = [];
    if (s.rain > .02) U.fall.push({ uKind: 0, uRain: 1, uVel: [1.5, -15, 1], uSize: .02, uAmt: s.rain, n: 5200 });
    if (s.snowing > .02) U.fall.push({ uKind: 1, uRain: 0, uVel: [.5, -1.7, .3], uSize: .055, uAmt: s.snowing, n: 5200 });
    if (s.petals > .02) U.fall.push({ uKind: 2, uRain: 0, uVel: [.8, -.75, .9], uSize: .05, uAmt: s.petals, n: 1500 });
    if (s.confetti > .02) U.fall.push({ uKind: 3, uRain: 0, uVel: [.3, -1.4, .2], uSize: .05, uAmt: s.confetti, n: 2600 });
    folk.upload();
  };

  Wd.prepare = () => {
    frame++; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const a = rtSky[skyI], b = rtSky[skyI ^= 1]; G.bind(b); G.use(P.sky, { ...U.skyU, tN3, tPrev: a.tex, uFrame: frame % 64, uBlend: frame < 3 ? 0 : U.s.jump ? .3 : .72 }); G.fullscreen(); G.mipmap(b.tex); Wd.tSky = b.tex;
    G.bind(rtSh); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
    const u = { uVP: U.uSVP, uTime: U.uTime, uGust: U.uGust, uLeafN: U.uLeafN, uFlap: 0 };
    G.use(P.depth, { ...u, uM: I }); stat.draw(); for (const o of Wd.objects) if (o.shadow) { G.set(P.depth, { uM: o.m }); o.mesh.draw(); }
    if (folk.n) { G.use(P.depthFolk, u); folk.draw(); }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.DEPTH_TEST);
  };

  // Draws to target R through the given projection and view matrices. px is the picture's height in pixels per unit of tangent.
  Wd.view = (R, proj, V, eye, px) => {
    const uVP = G.mul(proj, V); G.bind(R); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    const c = { ...U, uVP, uEye: eye, tSh: rtSh.tex, tAO: rtAO.tex, tSky: Wd.tSky, tNz };
    G.use(P.solid, { ...c, uM: I }); stat.draw(); G.set(P.solid, { uShOn: 0 }); hills.draw(); G.set(P.solid, { uShOn: 1 });
    for (const o of Wd.objects) { G.set(P.solid, { uM: o.m, uTint: o.tint || [1, 1, 1], uFlap: o.flap || 0, uShOn: o.far ? 0 : 1 }); o.mesh.draw(); }
    if (folk.n) { G.use(P.folk, c); folk.draw(); }
    G.use(P.water, { ...c, uY: WATER, uDeep: G.add(scale(U.uAU, .055).map((v, i) => v * [.35, .95, 1.1][i]), U.uSunC, .004), uRain: U.rain, uFog: U.uFog }); gl.bindVertexArray(null); drawStrip();
    const s = V, inv = inverseRot(s, eye, proj); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); G.use(P.back, { ...c, uIVP: inv, uNight: U.night, uPhase: .55 }); G.fullscreen(); gl.depthFunc(gl.LESS);
    gl.enable(gl.BLEND);
    if (Wd.fw.some(b => U.uTime - b.t < 3.4)) { gl.blendFunc(gl.ONE, gl.ONE); G.use(P.fw, { uVP, uPx: px, uB: U.uB, uBC: U.uBC }); empty(); gl.drawArrays(gl.POINTS, 0, 6 * 260 * 5); }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const f of U.fall) { G.use(P.fall, { uVP, uEye: eye, uTime: U.uTime, uPx: px, uL: G.add(G.add(U.uAU, U.uAF, .5), U.uSunC, .22), ...f }); empty(); gl.drawArrays(f.uRain ? gl.LINES : gl.POINTS, 0, f.uRain ? f.n * 2 : f.n); }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST); R?.resolve();
  };
  const ev = gl.createVertexArray(), empty = () => gl.bindVertexArray(ev), drawStrip = () => { empty(); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  Wd.boom = (p, c, k, time, amp = 1) => { const b = Wd.fw.reduce((a, x) => x.t < a.t ? x : a); Object.assign(b, { p, c, k, t: time, amp }); };
  return Wd;
}
// Inverse of proj * view, given that view is a rotation about eye.
function inverseRot(V, eye, p) {
  const o = new Float32Array(16), ip = [1 / p[0], 1 / p[5]], A = p[8], B = p[9], C = p[10], D = p[14];
  // clip (x,y,z,1) -> view (x+A z.., ..) scaled by w; columns of inv(proj)
  const inv = new Float32Array([ip[0], 0, 0, 0, 0, ip[1], 0, 0, 0, 0, 0, 1 / D, A * ip[0], B * ip[1], -1, C / D]);
  const T = new Float32Array([V[0], V[4], V[8], 0, V[1], V[5], V[9], 0, V[2], V[6], V[10], 0, eye[0], eye[1], eye[2], 1]); return G.mul(T, inv);
}
export { ground, WATER, FAR };
