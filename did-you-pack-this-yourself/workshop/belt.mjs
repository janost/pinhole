// The conveyor: one roller with its bearings, 12 wide, drawn many times.
import { V, M, Model, TAU, tube, ball, lathe, ring, box, at } from './mesh.mjs';
import { T } from './things.mjs';
export function belt() {
  const m = new Model('belt'), R = M.rx(Math.PI / 2); m.add(lathe([[.52, -5], [.55, -4.9], [.55, 4.9], [.52, 5]], 24, { sharp: -2 }), { z: 1.7, t: .06 }, R, 1); m.add(tube([[0, 0, -5.7], [0, 0, 5.7]], .1, { sides: 8 }), { z: 2, s: 2, t: .1 }, null, 1);
  for (const z of [-4.8, 4.8]) { const W = M.chain(M.t(0, 0, z), R); m.add(ring(.42, .07, 20, 6), T.steel, W, 1); m.add(ring(.16, .05, 14, 6), T.steel, W, 1); for (let i = 0; i < 8; i++) m.add(ball(.09, .09, .09, 8), { z: 2, s: 5, t: .1 }, M.t(Math.cos(i / 8 * TAU) * .29, Math.sin(i / 8 * TAU) * .29, z), 1); }
  for (let i = 0; i < 3; i++) m.add(box(.05, .5, 9.4), { z: 1.7, s: .02, t: .035 }, M.rz(i * TAU / 6), 1);
  for (const z of [-5.8, 5.8]) { m.add(box(1.6, 1.5, .16, .03), { z: 1.6, t: .08 }, M.t(0, 0, z)); m.add(ball(.14, .14, .1, 10), T.steel, M.t(0, 0, z + Math.sign(z) * .1)); }
  return m;
}
export function band() { const m = new Model('band'); m.add(box(90, .05, 9.6), { z: .3, s: .6, t: .012 }); for (const z of [-5.4, 5.4]) m.add(box(90, .7, .12), { z: 1.5, s: .12, t: .03 }, M.t(0, -.25, z)); return m; }
