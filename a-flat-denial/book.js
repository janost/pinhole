// The binding: boards, spine and leaves, and which spread lies between which two leaves.
import { Rig, clamp, lerp, mad } from './fold.js';
import { rect, rrect, letters, T } from './paper.js';

export const W = 10, H = 13, LEAVES = 8, G = .13;  // page width, page height, leaves, pitch of the stack
const BOARD = .16, TABS = ['#ff8fae', '#46cdb4', '#ff8a3c', '#3f5be0', '#a78bff', '#1f9c86', '#5cc0ff'];

// u[j] says how far leaf j has turned, 0 on the right to 1 on the left. Gives the angle and height of every leaf.
// When several turn as one, at is the place in the stack where the book stands open.
export function binding(u, at) {
  const p = at ?? u.reduce((a, b) => a + b, 0), sum = (a, b, f) => { let s = 0; for (let j = a; j < b; j++) s += f(u[j]); return s; };
  const hL = G * (at === undefined ? p : sum(0, at, q => q)), hR = G * (at === undefined ? LEAVES - p : sum(at, LEAVES, q => 1 - q));
  const Y = .5 * (hL + hR + Math.sqrt((hL - hR) ** 2 + .01)) + .5 * G + BOARD, base = .5 * G + BOARD;
  const a = -(Y - base - hR) / W, b = Math.PI + (Y - base - hL) / W;
  const leaf = u.map((q, j) => { const f = lerp(a, b, q), n = [-Math.sin(f), Math.cos(f), 0], o = G * (p - j - .5); return { f, n, O: [n[0] * o, Y + n[1] * o, 0] }; });
  return { p, Y, a, b, leaf };
}
export const between = (B, i) => { const l = B.leaf[i], r = B.leaf[i + 1]; return { a: r.f, b: l.f, O: [(l.O[0] + r.O[0]) / 2, (l.O[1] + r.O[1]) / 2, 0] }; };

export function covers(stock) {
  const rig = new Rig(stock, W, H), z = [0, 0, -1];
  let B; rig.stiff = true;
  const put = (p, f, O) => { p.O = O; p.U = [Math.cos(f), Math.sin(f), 0]; p.V = z; p.N = [-Math.sin(f), Math.cos(f), 0]; };
  const L = G * LEAVES + BOARD, gape = () => .4 * L * Math.sin(clamp(B.leaf[0].f - B.leaf[LEAVES - 1].f, 0, Math.PI) / 2);
  const board = (j, s) => rig.panel(p => { const l = B.leaf[j]; put(p, l.f, l.O); p.O = mad(mad(p.O, l.n, s * G * .5), p.U, gape()); });
  const front = board(0, 1), back = board(LEAVES - 1, -1);
  const cloth = '#e4322b grain #ee4438 .9', bz = BOARD, brd = rrect(-.12, -H / 2 - .28, W + .3, H / 2 + .28, .16);
  front.add(brd, cloth, { t: bz }); back.add(brd, cloth, { z: -bz / .062, t: bz });
  // spine
  const spine = rig.panel(p => { const a = mad(back.O, back.N, -bz), b = mad(front.O, front.N, bz), d = [b[0] - a[0], b[1] - a[1], 0]; p.O = mad(a, p.N = [-1, 0, 0], .0); p.U = z; p.V = d; const l = Math.hypot(...d) || 1; p.N = [-d[1] / l, d[0] / l, 0]; });
  spine.add(rect(-H / 2 - .28, 0, H / 2 + .28, 1), cloth, { t: .1, z: -.05 / .062 });
  for (let j = 0; j < LEAVES; j++) {
    const leaf = rig.panel(p => { const l = B.leaf[j]; put(p, l.f, l.O); });
    leaf.add(rrect(0, -H / 2, W, H / 2, .22), '#f4efe6', { z: -.5, t: T });
    if (j) leaf.add(rrect(W - .3, -.55, W + .62, .55, .16), TABS[j - 1], { y: 5.2 - j * 1.32, z: -.5, t: T });
  }
  // The cover, cut from black card. It opens to the right, so its front reads from the spine outwards.
  const word = (panel, f, str, x, y, w, mat, o = {}) => { const t = letters(f, str, 1), k = w / t.width; for (const g of t.list) panel.add(g.s, mat, { x: x + g.x * k * (o.f || 1), y, kx: k * (o.f || 1), ky: k * (o.tall || 1), z: o.z, t: o.t }); return k * t.cap * (o.tall || 1); };
  const ink = '#17131a', up = bz / .062;
  word(front, 'wide', 'THE WORLD', .75, 4.05, 8.9, ink, { z: up, t: .1, tall: 2.1 });
  word(front, 'wide', 'IS FLAT', .75, 1.6, 8.9, ink, { z: up, t: .1, tall: 2.1 });
  word(front, 'text', 'a proof, with pictures', .78, -.5, 6.2, '#ffd9a8', { z: up, tall: 1.25 });
  // Fig. 1
  front.add(rect(1.9, -3.32, 8.5, -3.1), '#2f8fe6', { z: up, t: .08 });
  for (const [a, c, m] of [[1.9, 2.25, '#fff7ea'], [8.15, 8.5, '#fff7ea'], [2.9, 4.0, '#4fc06a'], [4.35, 4.6, '#4fc06a'], [5.4, 7.0, '#4fc06a'], [7.35, 7.6, '#4fc06a']]) front.add(rect(a, -3.3, c, -3.02), m, { z: up + .4, t: .08 });
  word(front, 'text', 'Fig. 1. The world, from the side.', 2.15, -4.25, 6.1, '#ffd9a8', { z: up, tall: 1.2 });
  // The back cover is read lying on its face, so it is mirrored in the leaf's own coordinates.
  const under = -up - 1.2;
  word(back, 'wide', 'There you are.', 9.5, 2.2, 8.7, '#ffd9a8', { z: under, tall: 1.5, f: -1 });
  word(back, 'wide', 'Flat.', 9.5, -.2, 8.7, ink, { z: under - .6, t: .1, tall: 1.05, f: -1 });
  const set = rig.set.bind(rig);
  rig.bind = b => { B = b; set(0, Math.PI, [0, 0, 0], 0); };
  return rig;
}
