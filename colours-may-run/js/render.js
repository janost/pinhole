// Puts a frame together: shadows, runners, shirt, land, sky, lens.
import { GL, min, max, round, floor, cross, norm, dot, sub, hypot } from './gl.js';
import * as X from './shaders.js';
import { bodies, reel } from './body.js';
import { PACK } from './crowd.js';

export const SUN = norm([-.350, .453, -.820]);
const PACKS = new Float32Array(PACK.flatMap(k => [...k, 0])), SX = norm(cross([0, 1, 0], SUN)), SY = cross(SUN, SX), MOST = [260, 1500, 9000];

export function renderer(canvas) {
  const G = new GL(canvas), gl = G.gl, many = (n, v, f, lods) => lods.map(l => G.program(n + l, `#define LOD ${l}\n` + v, f));
  const prog = { land: G.program('land', X.land_V, X.land_F), run: many('run', X.runner_V, X.paint_F, [0, 1, 2]), cast: many('cast', X.cast_V, X.cast_F, [1, 2]), drop: G.program('drop', X.drop_V, X.paint_F), sky: G.program('sky', X.full_V, X.sky_F), weave: G.program('weave', X.full_V, X.weave_F), down: G.program('down', X.full_V, X.down_F), up: G.program('up', X.full_V, X.up_F), soft: G.program('soft', X.full_V, X.soft_F), post: G.program('post', X.full_V, X.post_F) };
  let stage = null, half, dim, mid, far, held = null; const shadow = G.target(1024, 1024, 'RGBA16F', { deep: true, near: true });
  const film = reel(), pose = G.tex(film.w, film.h, 'RGBA32F', { data: film.data, near: true }), [b0, b1, b2] = bodies(), sizes = [3, 3, 3];
  const body = [G.mesh(b0.verts, sizes, b0.index, 4, MOST[0]), G.mesh(b1.verts, sizes, b1.index, 4, MOST[1]), G.mesh(b2.verts, sizes, b2.index, 4, MOST[2])], shade0 = G.mesh(b1.verts, sizes, b1.index, 4, 0, body[0]), giant = G.mesh(b0.verts, sizes, b0.index, 4, 8), bins = MOST.map(n => new Float32Array(n * 16));
  // a drop is a ball
  const ball = (() => { const V = [], I = [], a = 12, b = 9; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const t = j / b * Math.PI, f = i / a * 2 * Math.PI; V.push(Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)); if (i < a && j < b) { const k = j * (a + 1) + i; I.push(k, k + 1, k + a + 1, k + 1, k + a + 2, k + a + 1); } } return { V: new Float32Array(V), I }; })();
  const drops = G.mesh(ball.V, [3], ball.I, 3, 1400);
  const M = 96, g = [], gi = []; for (let j = -M; j <= M; j++) for (let i = -M; i <= M; i++) { g.push(i, j); if (i < M && j < M) { const w = 2 * M + 1, k = (j + M) * w + i + M; gi.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); } } // the land is drawn as squares inside squares, each twice as coarse as the one within
  const grid = G.mesh(new Float32Array(g), [2], gi), weave = G.target(512, 512, 'RGBA8', { repeat: true, mips: true });
  const R = {
    G, gl, prog, size: 1, weave, count: [0, 0, 0], bins,
    ready: () => G.ready(), warm() { G.pass(prog.weave, weave, {}); G.mipmap(weave); },
    resize(w, h) { canvas.width = w; canvas.height = h; R.fit(); },
    /** (Re)makes everything that depends on the size of the picture. */
    fit() { const w = max(2, round(canvas.width * R.size)), h = max(2, round(canvas.height * R.size)); if (stage && stage.w === w && stage.h === h) return; G.drop(stage, half, dim, mid, far, held); held = null; stage = G.stage(w, h); half = G.target(w + 1 >> 1, h + 1 >> 1); dim = G.target(w + 1 >> 1, h + 1 >> 1, 'RGBA16F'); mid = [0, 1].map(() => G.target(max(1, w >> 2), max(1, h >> 2)))[0]; far = [3, 4, 5].map(s => G.target(max(1, w >> s), max(1, h >> s))); },
    /** Keeps the picture as it is now, to dissolve from. */
    hold() { held ||= G.target(stage.w, stage.h); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, stage.flat.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, held.fb); gl.blitFramebuffer(0, 0, stage.w, stage.h, 0, 0, stage.w, stage.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); },
    draw(s) {
      const { cam, crowd, land, paint, spray, shirt } = s, f = s.shadeAt, E = s.shadeR, m = new Float32Array(16);
      [[SX, .5 / E, .5], [SY, .5 / E, .5], [SUN, 1, 0]].forEach(([a, k, o], i) => { for (let j = 0; j < 3; j++) m[j * 4 + i] = a[j] * k; m[12 + i] = -dot(a, f) * k + o; }); m[15] = 1;
      const light = { uVP: cam.vp, uEye: cam.eye, uSunDir: SUN, uSunCol: s.sun, uSkyCol: s.skyCol, uHor: s.hor, uZen: s.zen, uFog: [s.fog, 0, 0, 0], uTint: s.tint, uShadowM: m, uTime: s.t, uRight: cam.x, uUp: cam.y, ...land.uniforms }, u = { uDye: paint.dye.now, uPose: pose, uPack: PACKS };
      const n = R.count = s.runners ? crowd.fill(cam, bins, s.far) : [0, 0, 0]; n.forEach((c, i) => G.fill(body[i], bins[i], c)); const nd = s.runners ? spray.write() : 0; if (nd) G.fill(drops, spray.out, nd); if (s.giants.length) { const o = new Float32Array(128); s.giants.forEach((q, i) => o.set(q, i * 16)); G.fill(giant, o, s.giants.length); }
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.CULL_FACE);
      G.onto(shadow); gl.clearColor(1, 1, 1, -9999); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (s.runners) { gl.disable(gl.CULL_FACE); G.use(prog.cast[0], light, u); G.draw(shade0, n[0]); G.draw(body[1], n[1]); if (s.giants.length) G.draw(giant, s.giants.length); G.use(prog.cast[1], light, u); G.draw(body[2], n[2]); gl.enable(gl.CULL_FACE); }
      light.uShadow = shadow; G.onto(stage); gl.clear(gl.DEPTH_BUFFER_BIT);
      [0, 1, 2].forEach(i => { if (n[i]) { G.use(prog.run[i], light, u); G.draw(body[i], n[i]); } }); if (s.giants.length) { G.use(prog.run[0], light, u); G.draw(giant, s.giants.length); }
      if (nd) { G.use(prog.drop, light, u); gl.disable(gl.CULL_FACE); G.draw(drops, nd); }
      if (s.shirtOn) shirt.draw(light, s.others, { weave, label: s.label });
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      if (s.landOn) { G.use(prog.land, light, u, { uWeave: weave, uMelt: s.melt, uTie: s.tie, uTie2: s.tie2 }); const L = prog.land.u, low = max(0, floor(Math.log2(max(1, (cam.eye[1] - 2) / 20)))); let inner = [0, 0, 0, 0];
        for (let l = low; l < 5; l++) { const c = .1875 * 2 ** l, x = round(cam.eye[0] / (2 * c)) * 2 * c, z = round(cam.eye[2] / (2 * c)) * 2 * c; gl.uniform4fv(L.uCell.l, [c, x, z, l]); gl.uniform4fv(L.uInner.l, inner); G.draw(grid); inner = [x, z, c * M, 1]; } }
      gl.disable(gl.CULL_FACE); gl.depthMask(false); const c3 = (v, k) => [v[0] * k, v[1] * k, v[2] * k, 0]; G.use(prog.sky, light, u, { uCamX: c3(cam.x, cam.w), uCamY: c3(cam.y, cam.h), uCamZ: c3(cam.z, 1), uHeaven: s.heaven, uTie: s.skyTie, uTie2: s.skyTie2 }); gl.bindVertexArray(G.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthMask(true); gl.disable(gl.DEPTH_TEST); G.resolve(stage);
      G.pass(prog.down, half, { uPic: stage.flat, uCut: [0, 1, 0, 0] }); G.pass(prog.soft, dim, { uPic: half, uDepth: stage.depth, uFocus: [s.focus, s.blur, cam.near, cam.far] });
      G.pass(prog.down, mid, { uPic: half, uCut: [s.glow, 1, 0, 0] }); let a = mid; for (const t of far) { G.pass(prog.down, t, { uPic: a, uCut: [0, 1, 0, 0] }); a = t; }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (const t of [far[1], far[0], mid]) { G.pass(prog.up, t, { uPic: a }); a = t; } gl.disable(gl.BLEND);
      G.pass(prog.post, null, { uPic: stage.flat, uSoft: dim, uGlow: mid, uHeld: held || stage.flat, uTone: [s.gain, s.white, s.t % 7, s.blur > 0 ? 1 : 0], uSay: [held ? s.held : 0, 0, 0, 0] }); if (held && s.held <= 0) { G.drop(held); held = null; }
    },
  };
  return R;
}
