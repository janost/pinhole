// The design. One half of one motif, drawn as a list of ribbons; mirror and half-drop do the rest.
// A ribbon is a cubic spine with a width profile and an engraving style. Everything on the wall except the birds is one.
// Units: a motif sits at every lattice point i*(W,H) + j*(-W,H), and is mirrored about its own x = 0.

export const W = 1, H = 1.2;

// Where the birds and the strawberries go, in half-motif units: x, y, length, tilt.
export const BIRD = { x: .34, y: .27, scale: .5 };
export const BERRIES = [[.17, .76, .15, -.1], [.37, .82, .135, .12], [.04, .62, .14, .05]];

// Ink sets. Each has four inks per colourway: deep, mid, light, line.
export const INK = { ground: 0, twig: 1, leafA: 2, leafB: 3, stem: 4, petalA: 5, petalB: 6, cream: 7, berry: 8, gold: 9 };
// Engraving styles.
export const STYLE = { lobe: 0, stem: 1, petal: 2, willow: 3, berry: 4, seedhead: 5, leaflet: 6, backing: 7 };

const TAU = Math.PI * 2;
const rad = d => d * Math.PI / 180;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const rot = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };
const unit = v => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
const mix = (a, b, t) => a + (b - a) * t;

const bez = (P, s) => {
  const m = 1 - s, a = m * m * m, b = 3 * m * m * s, c = 3 * m * s * s, d = s * s * s;
  return [0, 1].map(k => a * P[0][k] + b * P[1][k] + c * P[2][k] + d * P[3][k]);
};
const tan = (P, s) => unit([0, 1].map(k =>
  3 * (1 - s) * (1 - s) * (P[1][k] - P[0][k]) + 6 * (1 - s) * s * (P[2][k] - P[1][k]) + 3 * s * s * (P[3][k] - P[2][k])));
const mix1 = (z, s) => { const m = 1 - s; return m * m * m * z[0] + 3 * m * m * s * z[1] + 3 * m * s * s * z[2] + s * s * s * z[3]; };

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

export function build() {
  seed = 7;
  const out = [];

  // o: P spine, w half-width, p where the widest point falls, q how blunt, lay stacking order, z lift at the control points
  const ribbon = o => out.push({
    p: 1, q: 1, asym: 0, z: [0, 0, 0, 0],  cup: 0, teeth: 0, teethN: 0, axis: 0, tone: 0, size: 1, ...o,
    seed: rnd(),
  });

  // A straight-ish ribbon from a to a + dir*len, bowed sideways.
  const blade = (a, dir, len, bow, o) => {
    const n = [-dir[1], dir[0]];
    ribbon({ ...o, P: [a, add(add(a, dir, len * .33), n, bow * len), add(add(a, dir, len * .7), n, bow * len), add(a, dir, len)] });
  };

  // A scrolling acanthus leaf: overlapping lobes down both sides of a spine, a midrib over the top, one lobe at the tip.
  const acanthus = (P, { n = 7, len = .28, left = 1, right = 1, ink, lay, a0 = 82, a1 = 24, z = [0, .1, .2, .3], curl = .12, from = .08, to = .84, fat = .3, rib = .017, ribInk = INK.cream, hook = .5, axis = 0 }) => {
    ribbon({ P, w: len * .42, p: .8, q: .8, ink, style: STYLE.backing, lay, z: z.map(v => v * .55 - .02), tone: .55, size: 2, axis });
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), s = mix(from, to, u), c = bez(P, s), T = tan(P, s), z0 = mix1(z, s);
      const env = Math.pow(Math.sin(Math.PI * (.2 + .66 * u)), .85);
      for (const side of [1, -1]) {
        const a = rad(mix(a0, a1, Math.pow(u, .8))) * side, L = len * env * (side > 0 ? left : right);
        if (L < .012) continue;
        const d0 = rot(T, a * 1.22), d1 = rot(T, a * .62), d2 = rot(T, a * (.62 + hook));
        const b = add(c, T, -L * .1), p1 = add(b, d0, L * .42), p2 = add(p1, d1, L * .36), p3 = add(p2, d2, L * .26);
        ribbon({
          P: [b, p1, p2, p3], w: L * fat, p: 1.05, q: .72, asym: -.18 * side, ink, style: STYLE.lobe,
          lay: lay + 3 + i * 2 + (side > 0 ? 1 : 0), z: [z0, z0 + curl * .5 * L, z0 + curl * 1.6 * L, z0 - curl * L * 1.2],
          cup: .5, teeth: .3, teethN: 3.4, tone: .12 * (side > 0 ? 1 : -1), size: 1, axis,
        });
      }
    }
    const e = bez(P, .86), T = tan(P, .93), z0 = mix1(z, .86), L = len * .62;
    const bend = Math.sign((tan(P, .9)[0] * tan(P, .99)[1] - tan(P, .9)[1] * tan(P, .99)[0]) || 1);
    const d1 = rot(T, .5 * bend), d2 = rot(T, 1.15 * bend);
    ribbon({ P: [e, add(e, T, L * .4), add(add(e, T, L * .5), d1, L * .34), add(add(e, T, L * .55), d2, L * .62)], w: L * .36, p: .95, q: .75, ink, style: STYLE.lobe, lay: lay + 4 + n * 2, z: [z0, z0 + .04, z0 + .05, z0 - .03], cup: .5, teeth: .3, teethN: 3, size: 1, axis });
    ribbon({ P, w: rib, p: .25, q: -1, ink: ribInk, style: STYLE.stem, lay: lay + 6 + n * 2, z: z.map(v => v + .012), size: 2, axis });
  };

  const stem = (P, w, taper, lay, o = {}) => ribbon({ P, w, p: taper, q: -1, ink: INK.stem, style: STYLE.stem, lay, size: 2, ...o });

  // A flower seen in profile, petals fanned about dir. rings: [count, spread in degrees, length, half-width, ink, lift]
  const fan = (c, dir, rings, lay, axis = 0) => {
    let l = lay;
    for (const [count, spread, len, w, ink, lift, o = {}] of rings) {
      // Outside petals first, so the middle one lies on top.
      const order = [...Array(count).keys()].sort((a, b) => Math.abs(b - (count - 1) / 2) - Math.abs(a - (count - 1) / 2));
      for (const i of order) {
        const u = count > 1 ? i / (count - 1) * 2 - 1 : 0, a = rad(spread) * u;
        const d0 = rot(dir, a * .75), d1 = rot(dir, a * 1.0), d2 = rot(dir, a * 1.35), L = len * (1 - .12 * u * u);
        const p1 = add(c, d0, L * .34), p2 = add(p1, d1, L * .36);
        ribbon({ P: [c, p1, p2, add(p2, d2, L * .3)], w, p: 1.35, q: .74, ink, style: STYLE.petal, lay: l++, z: [0, lift * .6, lift * 1.1, lift * (.9 - .7 * Math.abs(u))], cup: .7, teeth: .12, teethN: 2, size: 1, axis, ...o });
      }
    }
  };

  // A flower seen face on.
  const rosette = (c, r, n, turn, inkP, inkC, lay, { lift = .05, w = .42, double = 0, axis = 0 } = {}) => {
    for (let ring = 0; ring <= double; ring++) for (let i = 0; i < n; i++) {
      const a = turn + TAU * (i + ring * .5) / n, d = [Math.cos(a), Math.sin(a)], rr = r * (1 - ring * .34);
      blade(add(c, d, r * .06), d, rr, 0, { w: rr * w, p: 1.7, q: .5, ink: ring ? inkC : inkP, style: STYLE.petal, lay: lay + ring * n + i, z: [0, lift * .3, lift, lift * 1.5], cup: -.3, teeth: .22, teethN: 2, size: 1, axis });
    }
    ribbon({ P: [[c[0], c[1] - r * .26], [c[0], c[1] - r * .1], [c[0], c[1] + r * .1], [c[0], c[1] + r * .26]], w: r * .27, q: .5, ink: INK.gold, style: STYLE.seedhead, lay: lay + n * (double + 1) + 1, z: [lift * .4, lift * .4, lift * .4, lift * .4], cup: -.5, size: 1, axis });
  };

  // Three toothed leaflets on a stalk.
  const trefoil = (c, dir, r, lay, ink = INK.leafA) => {
    for (const [a, k] of [[-1.15, .84], [1.15, .84], [0, 1]]) {
      const d = rot(dir, a);
      blade(add(c, d, r * .02), d, r * k, a * .06, { w: r * .33 * k, p: .92, q: .62, ink, style: STYLE.leaflet, lay: lay++, z: [0, .03, .05, .02], cup: .6, teeth: .5, teethN: 7, size: 1 });
    }
  };

  // Narrow leaves alternating up a twig, tone on tone, for the ground.
  const willow = (P, n, len, lay, { from = .05, ink = INK.twig, w = .15 } = {}) => {
    stem(P, .0065, .4, lay, { ink, z: [0, .01, .01, 0] });
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), s = mix(from, 1, u), c = bez(P, s), T = tan(P, s), side = i % 2 ? 1 : -1;
      const L = len * (1 - .45 * u) * mix(.85, 1.12, rnd());
      blade(c, rot(T, i === n - 1 ? 0 : side * rad(mix(52, 30, u))), L, side * .07, { w: L * w, p: .85, q: .9, ink, style: STYLE.willow, lay: lay + 1 + (i % 3), z: [0, .02, .035, .02], size: 0 });
    }
  };

  design({ ribbon, blade, acanthus, stem, fan, rosette, trefoil, willow });
  return out;
}

const mir = p => [-p[0], p[1]];

function design({ ribbon, blade, acanthus, stem, fan, rosette, trefoil, willow }) {
  // Ground: willow twigs, tone on tone.
  willow([[.02, -1.0], [.3, -.9], [.34, -.5], [.62, -.3]], 15, .19, 2);
  willow([[.55, -.62], [.42, -.35], [.52, -.05], [.36, .2]], 13, .17, 6);
  willow([[.08, -.2], [.2, .1], [.02, .35], [.12, .66]], 13, .17, 10);
  willow([[.7, -.1], [.62, .2], [.3, .3], [.22, .62]], 13, .17, 14);
  willow([[.98, .06], [.86, .3], [.55, .32], [.5, .62]], 12, .16, 18);
  willow([[.12, .98], [.05, .85], [.1, .7], [.02, .5]], 9, .13, 22);
  willow([[.3, -.98], [.5, -.95], [.6, -.8], [.8, -.8]], 11, .15, 24);

  // The ogee: main stem from the bottom vertex out to the side vertex.
  stem([[0, -1.22], [0, -.62], [1, -.7], [1, .02]], .024, .8, 90, { z: [.05, .1, .1, .05] });

  // The big leaf, riding the stem and curling back in behind the bird.
  acanthus([[.02, -1.08], [.42, -.98], [1.12, -.5], [.56, -.1]], { n: 9, len: .33, left: .8, right: 1, ink: INK.leafA, lay: 100, z: [.03, .12, .26, .2], fat: .32, rib: .02 });
  // Off the side vertex, climbing the outside.
  acanthus([[.99, -.16], [1.0, .2], [.72, .36], [.56, .14]], { n: 7, len: .24, left: .85, right: .95, ink: INK.leafB, lay: 60, z: [.04, .12, .2, .14], fat: .33 });
  // Low down, outside the stem.
  acanthus([[.07, -1.0], [.2, -.74], [.62, -.84], [.7, -1.08]], { n: 6, len: .19, ink: INK.leafB, lay: 140, z: [.08, .14, .18, .1], fat: .33 });

  // The great flower on the axis, in a collar of leaves.
  stem([[0, -1.1], [0, -1.0], [0, -.9], [0, -.72]], .02, .9, 180, { axis: 1 });
  acanthus([[0, -.9], [.16, -.92], [.5, -.76], [.44, -.42]], { n: 6, len: .19, ink: INK.leafB, lay: 160, z: [.05, .1, .16, .22], fat: .33 });
  fan([0, -.76], [0, 1], [
    [7, 78, .55, .1, INK.petalA, .14],
    [6, 56, .52, .088, INK.petalB, .18],
    [5, 36, .45, .074, INK.petalA, .22],
    [3, 17, .36, .058, INK.cream, .25],
  ], 220);
  fan([0, -.8], [0, 1], [[6, 84, .2, .045, INK.leafA, .1]], 245);

  // Perch.
  stem([[.86, -.4], [.62, .02], [.36, .06], [.05, .06]], .013, .5, 150, { z: [.16, .16, .14, .08] });
  for (const [x, y, a, b, l] of [[.06, .06, -1, .25, .13], [.2, .055, -.5, -.8, .12], [.12, .06, -.7, .75, .11]]) {
    const d = [a, b], k = Math.hypot(a, b);
    blade([x, y], d.map(v => v / k), l, .1, { w: l * .24, p: .9, q: .75, ink: INK.leafA, style: STYLE.leaflet, lay: 152, z: [.08, .1, .12, .08], teeth: .3, teethN: 5, cup: .5 });
  }

  // Strawberries hang from the top vertex.
  stem([[0, 1.02], [.03, .86], [.13, .88], [.17, .74]], .008, .7, 200, { z: [.05, .1, .12, .1] });
  stem([[0, 1.02], [.06, .86], [.33, .98], [.37, .8]], .008, .7, 200, { z: [.05, .1, .12, .1] });
  stem([[0, 1.02], [.0, .9], [.02, .72], [.04, .6]], .008, .7, 200, { z: [.05, .1, .12, .1] });
  trefoil([.24, .93], [.75, .62], .19, 204);
  trefoil([.09, .84], [-.25, -1], .16, 208);
  trefoil([.3, .92], [.75, -.62], .15, 201, INK.leafB);
  rosette([.47, .66], .1, 5, .3, INK.cream, INK.cream, 212);
  rosette([.8, .56], .085, 5, 1.1, INK.cream, INK.cream, 214);
  rosette([.2, 1.06], .07, 5, 2.1, INK.cream, INK.cream, 214);
  BERRIES.forEach(([x, y, len, tilt], i) => {
    const d = [Math.sin(tilt), -Math.cos(tilt)];
    blade([x, y], d, len, 0, { w: len * .4, p: .72, q: .6, ink: INK.berry, style: STYLE.berry, lay: 218 + i * 7, z: [.1, .14, .16, .13], cup: i, size: 3 });
    for (let k = -2; k <= 2; k++) {
      const a = k * .62, c = Math.cos(a), s = Math.sin(a), e = [d[0] * c - d[1] * s, d[0] * s + d[1] * c];
      blade([x - d[0] * .012, y - d[1] * .012], e, len * .42, k * .08, { w: len * .09, p: .8, q: .8, ink: INK.leafA, style: STYLE.willow, lay: 219 + i * 7 + (k + 2), z: [.12, .15, .18, .19], berry: i + 1, size: 3 });
    }
  });
}

// Flattens the ribbons to a texture: 6 RGBA texels each, sorted into three mesh sizes.
export function pack(list) {
  // Uppermost first, so that what is hidden is never shaded.
  const order = [0, 1, 2, 3].map(k => list.filter(r => r.size === k).sort((a, b) => b.lay - a.lay));
  const flat = order.flat(), data = new Float32Array(flat.length * 6 * 4);
  flat.forEach((r, i) => data.set([
    ...r.P[0], ...r.P[1], ...r.P[2], ...r.P[3], ...r.z,
    r.w, r.p, r.q, r.asym,
    r.lay, r.ink, r.style, r.seed,
    r.cup, r.teeth, r.teethN, r.berry ? -r.berry : (r.axis ? 4 : 0) + r.tone + 1,
  ], i * 24));
  // How far one half motif reaches from its lattice point: x0, y0, x1, y1.
  const reach = [9, 9, -9, -9];
  for (const r of flat) for (const [x, y] of r.P) {
    reach[0] = Math.min(reach[0], x - r.w); reach[1] = Math.min(reach[1], y - r.w); reach[2] = Math.max(reach[2], x + r.w); reach[3] = Math.max(reach[3], y + r.w);
  }
  return { data, count: flat.length, groups: order.map(g => g.length), reach };
}
