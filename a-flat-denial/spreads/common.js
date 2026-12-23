// Things more than one spread needs.
import { rrect, letters, shape } from '../paper.js';
import { W, H } from '../book.js';

export const ground = (rig, mat) => { rig.right.add(rrect(0, -H / 2, W, H / 2, .22), mat, { z: 0 }); rig.left.add(rrect(-W, -H / 2, 0, H / 2, .22), mat, { z: 0 }); };

// The claim, cut out and glued to the front edge of the page. Letters are stretched because they are read lying down.
export function say(rig, lines, mat, { size = 1, v = -4.66, lead = 1.38, tall = 1.42, max = 18.2 } = {}) {
  lines.forEach((s, i) => {
    const w = letters('text', s, 1).width, k = Math.min(size, max / w), t = letters('text', s, k);
    for (const g of t.list) rig.page.add(g.s, mat, { x: g.x - t.width / 2, y: v - i * lead, kx: k, ky: k * tall, z: 1.05 });
  });
}

// Honeycomb tissue that folds into the plane of the panel it hangs from.
export const combOn = (rig, panel, x, y, o) => rig.comb({ ...o, place: (c, open) => { const k = panel.rise; c.O = panel.at(x, y, (o.z || 0) * k); c.D = panel.bent(y)[0]; c.E = panel.U; c.psi = Math.PI * k * k * (o.full || 1); } });
export const ball = (r, o) => ({ len: r * 2, prof: t => r * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), ...o });

// A strip that curls: n links of length len, width(t) wide, curl(t, rig) giving the bend along it.
export function strip(rig, first, { n, len, width, curl, draw, sub = 0 }) {
  let p = first;
  for (let i = 0; i < n; i++) {
    if (i) p = p.next(len, g => curl((i + .5) / n, g));
    const a = width(i / n) / 2, b = width((i + 1) / n) / 2;
    draw(p, shape([[-a, -.012], [a, -.012], [b, len + .012], [-b, len + .012]]), i, len / (sub || 3));
  }
  return p;
}
// Scatter with a fixed seed, evenly spread but not on a grid.
export const spread = (r, n, a, b) => Array.from({ length: n }, (_, i) => a + (b - a) * (i + .15 + .7 * r()) / n);
