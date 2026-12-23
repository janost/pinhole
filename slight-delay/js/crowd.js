import { rng, lamps, TRACKS } from './build.js';

export const KINDS = ['man', 'bowler', 'woman', 'wide', 'porter', 'child'];
const COATS = [0x1f3050, 0x1c4a3e, 0x54264a, 0xa9793f, 0x4a5a34, 0x2e2d35, 0x3f5c78, 0x6b5a3a, 0x23484f, 0x6a4a5e];
const HATS = [0x26262c, 0x3a2f28, 0x1f3040, 0x4a3a4a, 0x59503f, 0x20403a, 0xb8862c, 0x55606a];
const BROLLIES = [0xe23a22, 0xf0a81e, 0x12948e, 0xe85a80, 0x2747a8, 0xe23a22, 0xf0a81e, 0x5c2d8c];

// The line the viewer walks, and the line she will run along. Both are kept clear.
const lanes = [[2.6, 46, 2.6, 12, 1.25], [2.6, 12, 3.2, 3, 1.35], [3.2, 5, 2.9, -120, 1.3], [2.6, 11, 2.6, 6.5, 2.1], [2.6, 7, 4, 3, 1.5], [6, -31.7, 3.3, 1, .8], [6, -31.7, 6, -31.7, 1.6], [3.8, 3.6, 7.6, -2.4, 1.5], [4.4, 1.5, 6.2, -16, .7],
  [1.4, -13.6, 5.6, -13.6, 1.7], [1.4, -13.6, 5.6, -19, .7],
  [-5, -10.6, 2.7, 6, 1.1], [-5, -10.6, 3.7, 3.4, 1.1], [-5, -10.6, 5.6, -13, .8], [-5, -10.6, 5.6, -20, .8]];
const nearLane = (x, z) => lanes.some(([ax, az, bx, bz, r]) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t) < r;
});
const things = [[-4.7, -29], [-4.6, 3.4], [12.2, -1.2], [-12.8, -16], [14, -30], [-3.6, -52], [17, 9], [-24, 14]];

// Twelve floats each: x, z, yaw, scale | seed, coat, hat, brolly | y, phase, 0, 0.
export function crowd() {
  const r = rng(77), out = KINDS.map(() => []), placed = [], pick = a => a[Math.floor(r() * a.length)];
  const ok = (x, z, gap) => {
    if (nearLane(x, z)) return false;
    if (z < .4 && TRACKS.some(t => Math.abs(x - t) < 2.5)) return false;
    if (lamps.some(l => Math.hypot(x - l[0], z - l[2]) < .75)) return false;
    if (z < 0 && [0, -15, 15].some(c => Math.abs(x - c) < .95)) return false;
    if (things.some(([a, b]) => Math.abs(x - a) < 1.1 && Math.abs(z - b) < 1.6)) return false;
    return !placed.some(p => Math.abs(p[0] - x) < gap && Math.hypot(p[0] - x, p[1] - z) < gap);
  };
  const add = (x, z, yaw) => {
    const q = r(), k = q < .30 ? 0 : q < .46 ? 1 : q < .70 ? 2 : q < .85 ? 3 : q < .90 ? 4 : 5;
    const scale = k === 5 ? .60 + r() * .16 : (k === 2 || k === 3 ? .93 : .99) + (r() - .5) * .12;
    const coat = k === 4 ? 0x1f3050 : pick(COATS), hat = k === 4 ? 0x1f3050 : pick(HATS);
    placed.push([x, z]);
    out[k].push(x, z, yaw, scale, Math.floor(r() * 997) + r(), coat, hat, pick(BROLLIES), 0, r(), 0, 0);
  };
  const scatter = (n, x0, x1, z0, z1, gap, face) => {
    for (let i = 0, tries = 0; i < n && tries < n * 40; tries++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
      if (!ok(x, z, gap)) continue;
      add(x, z, face(x, z)); i++;
    }
  };
  // Most of the concourse faces the platforms, some are talking to each other.
  scatter(260, -15, 15, 3, 32, 1.0, () => r() < .72 ? Math.PI + (r() - .5) * 1.5 : r() * 6.28);
  scatter(230, -30, 30, 1.2, 40, 1.15, () => r() < .72 ? Math.PI + (r() - .5) * 1.5 : r() * 6.28);
  scatter(105, -5.7, 5.7, -118, -1, 1.0, x => (r() < .6 ? Math.sign(x) * Math.PI / 2 : Math.PI) + (r() - .5) * 1.2);
  for (const s of [-1, 1]) scatter(75, s > 0 ? 10.4 : -19.6, s > 0 ? 19.6 : -10.4, -130, -1, 1.1, x => (r() < .7 ? (Math.abs(x) < 15 ? -s : s) * Math.PI / 2 : Math.PI) + (r() - .5));
  return out.map(a => new Float32Array(a));
}
