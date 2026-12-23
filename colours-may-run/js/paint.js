// The paint on the ground: a stirred liquid that dries into the cloth. Runners leave splats in it and push it about.
import { exp, min, clamp, mod } from './gl.js';
import { P, full_V, dye_F, stamp_V, stamp_F, push_V, push_F, swirl_F, press_F, calm_F } from './shaders.js';
const MOST = 1400;

export function painter(G, size) {
  const gl = G.gl, prog = { dye: G.program('dye', full_V, dye_F), stamp: G.program('stamp', stamp_V, stamp_F), push: G.program('push', push_V, push_F), swirl: G.program('swirl', full_V, swirl_F), press: G.program('press', full_V, press_F), calm: G.program('calm', full_V, calm_F) };
  const dye = G.pair(size, size, 'RGBA16F', { repeat: true, mips: true }), V = 256, vel = G.pair(V, V, 'RG16F', { repeat: true }), press = G.pair(V, V, 'R16F', { repeat: true }), none = new Float32Array(0);
  const stamps = G.mesh(none, [], null, 3, MOST), pushes = G.mesh(none, [], null, 2, MOST); stamps.n = pushes.n = 4; const S = new Float32Array(MOST * 12), Q = new Float32Array(MOST * 8); let ns = 0, nq = 0, turn = 0, owed = 0;
  const twice = (x, z, r, f) => { x = mod(x, P); z = mod(z, P); for (const a of x < r ? [0, P] : x > P - r ? [0, -P] : [0]) for (const b of z < r ? [0, P] : z > P - r ? [0, -P] : [0]) f(x + a, z + b); }; // near an edge, once on each side
  const T = {
    dye, vel, fade: .02, dry: .3, flow: .55, get tex() { return dye.now.tex; }, busy: 0,
    /** A splat of dye K at (x, z), half as wide as r says, `long` times as long along the heading. Kind 0 has arms, 1 is a plain blot. */
    splat(x, z, r, dir, K, strength = 1, long = 1, kind = 0) { twice(x, z, r * long, (a, b) => { if (ns < MOST) S.set([a, b, r, dir, K[0], K[1], K[2], strength, long, Math.random(), kind, 0], ns++ * 12); }); },
    /** Sets the liquid moving: along (vx, vz), and outwards by `burst`. */
    push(x, z, r, vx, vz, burst = 0) { twice(x, z, r, (a, b) => { if (nq < MOST) Q.set([a, b, r, 0, vx, vz, burst, 0], nq++ * 8); }); },
    step(dt, land) {
      owed = min(owed + dt, .05); const u = land.uniforms;
      if (turn++ % 2 === 0) { // the stirring runs every other frame, the dye in between
        G.pass(prog.swirl, vel.next, { uVel: vel.now, uStep: [dt * 2, 1.1, 0, 0] }); vel.flip();
        if (nq) { G.onto(vel.now); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); G.fill(pushes, Q, nq); G.use(prog.push, {}); G.draw(pushes, nq, 0, gl.TRIANGLE_STRIP); gl.disable(gl.BLEND); nq = 0; }
        for (let i = 0; i < 7; i++) { G.pass(prog.press, press.next, { uVel: vel.now, uPress: press.now }); press.flip(); }
        G.pass(prog.calm, vel.next, { uVel: vel.now, uPress: press.now }); vel.flip();
      } else {
        G.pass(prog.dye, dye.next, u, { uDye: dye.now, uVel: vel.now, uStep: [owed, T.fade, T.dry, T.flow] }); dye.flip(); owed = 0;
        if (ns) { G.onto(dye.now); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); G.fill(stamps, S, ns); G.use(prog.stamp, {}); G.draw(stamps, ns, 0, gl.TRIANGLE_STRIP); gl.disable(gl.BLEND); ns = 0; }
        G.mipmap(dye.now);
      }
    },
    /** White again. */
    clean() { for (const p of [...dye.both, ...vel.both, ...press.both]) { G.onto(p); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } G.mipmap(dye.both[0]); G.mipmap(dye.both[1]); ns = nq = 0; },
  };
  return T;
}
