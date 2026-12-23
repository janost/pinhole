// Everything that stands on the ground: the shapes, and who goes where.
// Shapes are triangle soup, seven floats a vertex: position, normal, part.
// Between y 0 and 1 a shape is stretched by its height; from 1 to 2 (roofs) by its depth.
export const PART = { wall: 0, roof: 1, stone: 2, leaf: 3, wood: 4, glass: 5, metal: 6, cloth: 7, petal: 8, bucket: 9, skin: 10 };
const { sin, cos, PI, hypot, sqrt, abs, min, max, floor, round, acos, atan2 } = Math, TAU = PI * 2;

export function random(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = hypot(...a) || 1; return a.map(x => x / l); };

function shape(build) {
  const v = [];
  const tri = (a, b, c, part, na, nb = na, nc = na) => { na ??= norm(cross(sub(b, a), sub(c, a))); for (const [p, n] of [[a, na], [b, nb ?? na], [c, nc ?? na]]) v.push(...p, ...n, part); };
  const quad = (a, b, c, d, part) => { tri(a, b, c, part); tri(a, c, d, part); };
  const box = (x, y, z, X, Y, Z, part, top = true) => {
    quad([x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z], part); quad([X, y, z], [x, y, z], [x, Y, z], [X, Y, z], part);
    quad([X, y, Z], [X, y, z], [X, Y, z], [X, Y, Z], part); quad([x, y, z], [x, y, Z], [x, Y, Z], [x, Y, z], part);
    if (top) quad([x, Y, Z], [X, Y, Z], [X, Y, z], [x, Y, z], part);
  };
  // A surface of revolution: rings of [radius, y].
  const lathe = (rings, n, part, { cx = 0, cz = 0, smooth = true, alt } = {}) => {
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) {
      const [r, y] = rings[i], [R, Y] = rings[i + 1], a = k / n * TAU, b = (k + 1) / n * TAU, p = (r, y, a) => [cx + r * cos(a), y, cz - r * sin(a)];
      const nn = a => smooth ? norm([cos(a) * (Y - y), r - R, -sin(a) * (Y - y)]) : null, m = alt != null && k % 2 ? alt : part, na = nn(a), nb = nn(b);
      if (r > 0) tri(p(r, y, a), p(r, y, b), p(R, Y, b), m, na, nb, nb);
      if (R > 0) tri(p(r, y, a), p(R, Y, b), p(R, Y, a), m, na, nb, na);
    }
  };
  const blob = (r, y0, y1, n, m, part, wob = 0) => { const rings = []; for (let i = 0; i <= m; i++) { const a = i / m * PI; rings.push([i === 0 || i === m ? 0 : r * sin(a) * (1 + wob * ((i % 2) - .5)), y0 + (y1 - y0) * (.5 - .5 * cos(a))]); } lathe(rings, n, part); };
  build({ tri, quad, box, lathe, blob });
  return new Float32Array(v);
}

export const shapes = {
  house: shape(({ tri, quad, box }) => {
    const P = PART;
    box(-.5, 0, -.5, .5, 1, .5, P.wall, false);
    tri([.5, 1, .5], [.5, 1, -.5], [.5, 1.94, 0], P.wall); tri([-.5, 1, -.5], [-.5, 1, .5], [-.5, 1.94, 0], P.wall);
    const e = .57, y = .86, t = 2;
    quad([-e, y, .62], [e, y, .62], [e, t, 0], [-e, t, 0], P.roof); quad([e, y, -.62], [-e, y, -.62], [-e, t, 0], [e, t, 0], P.roof);
    quad([-e, y, .62], [-e, t, 0], [-e, t - .1, 0], [-e, y - .1, .62], P.wood); quad([e, t, 0], [e, y, .62], [e, y - .1, .62], [e, t - .1, 0], P.wood);
    quad([-e, t, 0], [-e, y, -.62], [-e, y - .1, -.62], [-e, t - .1, 0], P.wood); quad([e, y, -.62], [e, t, 0], [e, t - .1, 0], [e, y - .1, -.62], P.wood);
    box(.16, 1.2, .1, .32, 2.25, .26, P.stone);
  }),
  tower: shape(({ lathe }) => {
    lathe([[.56, 0], [.44, .82]], 10, PART.wall); lathe([[.44, .82], [.6, .84], [.6, .87], [.42, .87]], 10, PART.wood, { smooth: false });
    lathe([[.36, .87], [.36, 1.05]], 10, PART.glass, { smooth: false }); lathe([[.62, 1.02], [.34, 1.4], [0, 2]], 10, PART.roof);
  }),
  chapel: shape(({ box, lathe }) => {
    box(-.5, 0, -.5, .5, .8, .5, PART.wall); lathe([[.4, .8], [.4, 1]], 14, PART.wall);
    lathe([0, 1, 2, 3, 4, 5].map(i => [i === 5 ? 0 : .42 * cos(i / 5 * PI / 2), 1 + .75 * sin(i / 5 * PI / 2)]), 14, PART.roof);
    box(-.03, 1.7, -.03, .03, 2.1, .03, PART.metal);
  }),
  conifer: shape(({ lathe }) => { lathe([[.09, 0], [.07, .25]], 5, PART.wood); for (const [r, a, b] of [[.5, .16, .56], [.39, .4, .78], [.27, .62, 1]]) lathe([[r, a], [0, b]], 7, PART.leaf); }),
  round: shape(({ lathe, blob }) => { lathe([[.09, 0], [.06, .5]], 5, PART.wood); blob(.5, .28, 1, 8, 5, PART.leaf, .14); }),
  cypress: shape(({ blob, lathe }) => { lathe([[.1, 0], [.1, .1]], 4, PART.wood); lathe([[0, .04], [.42, .16], [.5, .36], [.36, .7], [0, 1]], 6, PART.leaf); }),
  lamp: shape(({ box, lathe }) => { box(-.05, 0, -.05, .05, .8, .05, PART.metal, false); lathe([[.11, .78], [.19, .93]], 5, PART.glass, { smooth: false }); lathe([[.24, .93], [0, 1.03]], 5, PART.metal, { smooth: false }); }),
  parasol: shape(({ box, lathe }) => { box(-.025, 0, -.025, .025, .9, .025, PART.wood, false); lathe([[.5, .72], [.27, .92], [0, 1]], 10, PART.cloth, { alt: PART.stone, smooth: false }); lathe([[0, .98], [.49, .715]], 10, PART.stone); }),
  person: shape(({ lathe, blob, box }) => { lathe([[.32, 0], [.24, .4], [.13, .74], [0, .78]], 7, PART.cloth); blob(.15, .7, 1, 6, 4, PART.skin); lathe([[.09, .22], [.13, .44], [0, .44]], 6, PART.bucket, { cx: .38, smooth: false }); box(.36, .44, -.02, .4, .58, .02, PART.wood, false); }),
  flower: shape(({ tri }) => {
    tri([-.03, 0, 0], [.03, 0, 0], [0, .7, 0], PART.leaf); tri([.03, 0, 0], [-.03, 0, 0], [0, .7, 0], PART.leaf);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, b = a + .5, c = a - .5, m = [0, .68, 0], t = [.5 * cos(a), 1, .5 * sin(a)], l = [.28 * cos(b), .86, .28 * sin(b)], r = [.28 * cos(c), .86, .28 * sin(c)], n = [cos(a) * -.4, .9, sin(a) * -.4]; tri(m, l, t, PART.petal, n); tri(m, t, r, PART.petal, n); }
  }),
  // The well: one is the radius of the hole. Drawn unscaled.
  well: shape(({ box, lathe, quad, tri }) => {
    const n = 30;
    for (let i = 0; i < n; i++) for (const [r, R, y, Y, o] of [[1.0, 1.2, 0, .13, 0], [.97, 1.24, .13, .19, .5]]) {
      const a = (i + o + .04) / n * TAU, b = (i + o + .96) / n * TAU, p = (r, y, a) => [r * cos(a), y, -r * sin(a)];
      quad(p(R, y, a), p(R, y, b), p(R, Y, b), p(R, Y, a), PART.stone); quad(p(r, y, b), p(r, y, a), p(r, Y, a), p(r, Y, b), PART.stone);
      quad(p(R, Y, a), p(R, Y, b), p(r, Y, b), p(r, Y, a), PART.stone); quad(p(r, y, a), p(R, y, a), p(R, Y, a), p(r, Y, a), PART.stone); quad(p(R, y, b), p(r, y, b), p(r, Y, b), p(R, Y, b), PART.stone);
    }
    lathe([[1, .02], [1, -.38]].map(([r, y]) => [-r, y]).map(([r, y]) => [abs(r), y]).reverse(), 40, PART.stone);
  }),
  // A derrick at the lip of the well, with its arm out over the hole. x points to the middle.
  derrick: shape(({ box, quad, lathe }) => {
    const W = PART.wood, beam = (a, b, w, part = W) => { const d = norm(sub(b, a)), s = norm(cross(d, abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])).map(x => x * w), u = norm(cross(s, d)).map(x => x * w), P = (o, i, j) => o.map((x, k) => x + s[k] * i + u[k] * j); const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const [p, q] = [c[i], c[(i + 1) % 4]]; quad(P(a, ...p), P(a, ...q), P(b, ...q), P(b, ...p), part); } quad(P(b, ...c[0]), P(b, ...c[1]), P(b, ...c[2]), P(b, ...c[3]), part); };
    beam([-.35, 0, .18], [0, .8, 0], .022); beam([-.35, 0, -.18], [0, .8, 0], .022); beam([-.05, 0, 0], [0, .8, 0], .026); beam([-.22, .28, 0], [.66, .98, 0], .022); beam([-.25, .28, -.1], [-.25, .28, .1], .06);
  }),
  sundial: shape(({ lathe, tri, box }) => {
    lathe([[.62, 0], [.62, .1], [.34, .16], [.26, .5], [.42, .6]], 8, PART.stone, { smooth: false }); lathe([[.42, .6], [.86, .64], [.86, .72], [0, .74]], 20, PART.stone, { smooth: false });
    for (const s of [-1, 1]) { const a = [.5, .74, .03 * s], b = [-.45, .74, .03 * s], c = [-.45, 1.5, .012 * s]; s > 0 ? tri(b, a, c, PART.metal) : tri(a, b, c, PART.metal); }
    tri([.5, .74, .03], [.5, .74, -.03], [-.45, 1.5, 0], PART.metal);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, c = cos(a), s = sin(a); box(.7 * c - .025, .742, .7 * s - .025, .7 * c + .025, .755, .7 * s + .025, PART.metal); }
  }),
  boat: shape(({ quad, tri, box, lathe }) => {
    const W = PART.wood, r = [[.5, .3, 0], [.18, .24, .17], [-.42, .26, .14]], f = [[.36, 0, 0], [.14, 0, .1], [-.36, 0, .08]], m = ([x, y, z]) => [x, y, -z];
    for (let i = 0; i < 2; i++) { quad(f[i + 1], f[i], r[i], r[i + 1], W); quad(m(f[i]), m(f[i + 1]), m(r[i + 1]), m(r[i]), W); }
    quad(m(f[2]), f[2], r[2], m(r[2]), W); quad(r[1], [.3, .18, 0], m(r[1]), [-.4, .16, 0], W);
    box(-.02, .1, -.02, .02, 1, .02, W, false); tri([.0, .34, 0], [-.44, .36, .1], [.0, .98, 0], PART.cloth); tri([-.44, .36, .1], [.0, .34, 0], [.0, .98, 0], PART.cloth);
    lathe([[.05, .42], [.05, .56], [0, .6]], 5, PART.glass, { cx: .3, smooth: false });
  }),
  // The rope and bucket hang from the derrick's arm. y 0 is the hook, 1 is the length of the rope.
  bucket: shape(({ box, lathe }) => { box(-.006, 0, -.006, .006, 1, .006, PART.wood, false); lathe([[.0, 1.24], [.075, 1.24], [.1, 1], [0, 1.02]].reverse(), 9, PART.bucket, { smooth: false }); }),
};

const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(c => (c / 255) ** 2.2);
const LOUD = [0xe8365f, 0xf7a51c, 0x18a77c, 0x2f59d9, 0xf2622e, 0x8d3fc4, 0xf4cf2b, 0x12a5c4, 0xe964b0, 0x6cc13a, 0xd62839, 0x2b3fa8].map(hex);
const LIME = [0xfffaf0, 0xfbf2df, 0xf7ead2, 0xfdf6e8, 0xf3e4c9, 0xfcefe0].map(hex);
const LEAF = [[0x1d8a55, 0x0f6e5c, 0x2ea05a, 0xd23f86, 0x2a7bb0, 0xe58a1f, 0x7a3fb0], [0x8f9d5c, 0xa3aa6a, 0x7f9160, 0xb5b273]].map(l => l.map(hex));
const BLOOM = [0xff3d7f, 0xffc21c, 0xff6a2a, 0xffffff, 0xb14cff, 0xff2a3c, 0x4d7dff].map(hex);
const FADED = [0xf0c8b0, 0xf6e2b0, 0xe9d2dc, 0xffffff].map(hex);

export const HOLE = .062;

// lands: the two sides from land.js. Returns, for each shape, sixteen floats a thing:
// direction, lift | width, height, depth, seed | colour, kind | heading, light it is used to, side, spare.
export function settle(lands, amount) {
  const out = Object.fromEntries(Object.keys(shapes).map(k => [k, [[], []]])), spots = [[], []], folk = [[], []];
  const polar = (al, ph, pole) => [sin(al) * cos(ph), sin(al) * sin(ph), pole * cos(al)];
  for (const side of [0, 1]) {
    const rnd = random(side ? 1957 : 1931), pick = a => a[floor(rnd() * a.length)], land = lands[side], loud = side === 0;
    const put = (shape, q, w, h, d, yaw, col, { lift = 0, kind = 0, glow = 0, shade = .6, spread = 1.15 } = {}) => {
      const r = land.at(q);
      out[shape][side].push(...q, r[0] + lift, w, h, d, rnd(), ...col, kind, yaw, side, side, 0);
      if (shade) spots[side].push(...q, max(w, d) * spread * .9, 0, shade);
      if (glow) spots[side].push(...q, .044 + h * .6, glow * .85, 0);
    };
    // What is already standing, in cells wide enough that only the neighbours need asking.
    const taken = new Map(), cell = x => floor(x / .036) + 32, key = (a, b, c) => (a * 64 + b) * 64 + c;
    const free = (q, gap) => {
      const x = cell(q[0]), y = cell(q[1]), z = cell(q[2]);
      for (let a = x - 1; a <= x + 1; a++) for (let b = y - 1; b <= y + 1; b++) for (let c = z - 1; c <= z + 1; c++) {
        const l = taken.get(key(a, b, c));
        if (l) for (const p of l) if (hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < p[3] + gap) return false;
      }
      return true;
    };
    const take = (q, r) => { const k = key(...q.map(cell)), l = taken.get(k); l ? l.push([...q, r]) : taken.set(k, [[...q, r]]); };
    const house = (q, yaw, big = 1) => {
      take(q, .012 * big);
      if (loud) put('house', q, (.018 + .009 * rnd()) * big, (.024 + .026 * rnd() * rnd() + .006 * rnd()) * big, (.017 + .006 * rnd()) * big, yaw, pick(LOUD), { glow: .75 });
      else put('house', q, (.021 + .010 * rnd()) * big, (.014 + .010 * rnd()) * big, (.019 + .006 * rnd()) * big, yaw, pick(LIME), { kind: rnd() < .3 ? 1 : 0, glow: .55 });
    };

    // The two squares. Both sides are laid out on the same rings, taking alternate plots, so that when the squares meet each house stands in a gap.
    for (const pole of [1, -1]) {
      const odd = (side === 0) === (pole === 1) ? 0 : 1;
      put('well', polar(1e-9, 0, pole), 1, 1, 1, 0, loud ? hex(0xb9a48e) : hex(0xf6ecd8), { shade: 0 });
      for (let i = 0; i < 4; i++) {
        const ph = (i + (odd ? .5 : 0)) * PI / 2 + PI / 8;
        for (const s of ['derrick', 'bucket']) put(s, polar(HOLE * 1.32, ph, pole), HOLE, HOLE, HOLE, -PI / 2, loud ? hex(0x8a4b2a) : hex(0xc9a880), { shade: s === 'derrick' ? .5 : 0, spread: .8, kind: i });
      }
      for (let k = 0; k < 7; k++) {
        const al = .163 + .042 * k, n = 2 * round(TAU * al / .036 / 2);
        for (let i = odd; i < n; i += 2) {
          const ph = (i + .5 * (k % 2)) / n * TAU, a = al + (rnd() - .5) * .006, q = polar(a, ph, pole);
          const road = abs(sin((ph - (side * .5) * PI / 4) * 4)) / 4 * a;
          // the two avenues the cameras stand over are kept clear
          const mine = abs(((ph - PI * (side ? 1.125 : 1)) + PI * 3) % TAU - PI) * a;
          if (mine < .034 && k < 4) continue;
          if (road < .016 || (k > 3 && rnd() < .1 * (k - 3))) { if (k > 0 && road > .012 && rnd() < .8) put(loud ? 'round' : 'cypress', q, .014, .028 + .012 * rnd(), .014, rnd() * TAU, pick(LEAF[side]), { shade: .4 }); continue; }
          if (k === 0 && i % 8 === odd) { take(q, .014); loud ? put('tower', q, .021, .062 + .012 * rnd(), .021, 0, pick(LOUD), { glow: 1 }) : put('chapel', q, .027, .030 + .006 * rnd(), .027, PI / 2, pick(LIME), { glow: .6 }); continue; }
          house(q, (rnd() < .75 ? 0 : PI / 2) + (rnd() - .5) * .12);
        }
      }
      if (loud) { const q = polar(.108, PI + .16, pole); take(q, .02); put('sundial', q, .016, .016, .016, -PI / 2, hex(0xcdbfae), { spread: 1.4 }); }
      // ring of lamps outside, parasols inside
      for (let i = 0; i < 24; i++) {
        const ph = (i + .5) / 24 * TAU;
        if (loud) put('lamp', polar(.127, ph, pole), .013, .017, .013, 0, hex(0x20303a), { glow: .8, shade: .3 });
      }
      if (!loud) for (let i = 0; i < 26; i++) { const q = polar(.1 + .028 * rnd(), rnd() * TAU, pole); if (!free(q, .008)) continue; take(q, .008); put('parasol', q, .019, .014 + .003 * rnd(), .019, rnd() * TAU, pick([0xe2574c, 0x2d7f9d, 0xeab13c, 0x4a9c7a].map(hex)), { shade: .55 }); }
    }

    // villages, then farms
    const anywhere = () => { const z = rnd() * 2 - 1, p = rnd() * TAU, r = sqrt(1 - z * z); return [r * cos(p), r * sin(p), z]; };
    const near = (q, d, a) => { const e = norm(abs(q[2]) < .9 ? cross([0, 0, 1], q) : cross([0, 1, 0], q)), n = cross(q, e); return norm(q.map((x, i) => x + d * (cos(a) * e[i] + sin(a) * n[i]))); };
    const alpha = q => acos(min(1, abs(q[2])));
    const ok = q => { const r = land.at(q); return r[1] < .02 && r[3] > .012 && r[0] < .035; };
    const sites = [];
    for (let i = 0; i < 4000 && sites.length < 34; i++) { const q = anywhere(), r = land.at(q); if (alpha(q) < .6 || r[1] > 0 || r[3] > .06 || r[0] > .02 || sites.some(s => hypot(...sub(s, q)) < .27)) continue; sites.push(q); }
    for (const c of sites) {
      const n = 9 + floor(rnd() * 20);
      if (loud) put('tower', c, .02, .05 + .02 * rnd(), .02, 0, pick(LOUD), { glow: 1 }); else put('chapel', c, .024, .028, .024, 0, pick(LIME), { glow: .6 });
      take(c, .014);
      for (let i = 1; i < n; i++) { const q = near(c, .033 * sqrt(i) * (.9 + .25 * rnd()), i * 2.4 + rnd() * .5); if (ok(q) && free(q, .013)) house(q, rnd() * PI); }
    }
    for (let i = 0; i < 260; i++) { const q = anywhere(); if (alpha(q) > .5 && ok(q) && free(q, .02)) house(q, rnd() * PI); }

    // street lamps up the long roads: from far away these are what shows the shape of the ground.
    // The inside has them too. Nobody there knows what they are for.
    for (let k = 0; k < 8; k++) for (let i = 0; i < 80; i++) {
      const th = .13 + (i + .5) / 80 * (PI - .26), s = sin(th), t = min(1, max(0, (s - .42) / .48)), ph = (k + side * .5) * PI / 4 + .09 * sin(th * 5 + k * 2.1) * t * t * (3 - 2 * t) + (i % 2 ? 1 : -1) * .0085 / s;
      const q = [s * cos(ph), s * sin(ph), cos(th)];
      if (land.at(q)[1] < .5) put('lamp', q, .012, .017, .012, 0, hex(loud ? 0x20303a : 0x4a5a58), { glow: .8, shade: .25 });
    }

    for (let i = 0, n = 0; i < 6000 && n < 90; i++) { const q = anywhere(); if (land.at(q)[1] < .98 || !free(q, .03)) continue; n++; take(q, .02); put('boat', q, .026, .026, .026, rnd() * TAU, loud ? pick(LOUD) : LIME[0], { glow: .5, shade: .35, spread: .8 }); }

    // trees
    for (let i = 0, n = 60000 * amount; i < n; i++) {
      const q = anywhere(), r = land.at(q), al = alpha(q);
      if (al < .47 || r[1] > .01 || r[3] < .011 || r[0] > .06) continue;
      if (rnd() > r[2] * .9 + .035) continue;
      if (!free(q, .008)) continue;
      const pine = loud ? r[0] > .012 || rnd() < .35 : false, h = .016 + .016 * rnd();
      if (pine) put('conifer', q, h * .55, h * 1.25, h * .55, rnd() * TAU, pick(LEAF[0].slice(0, 3)), { shade: .38 });
      else if (loud) put('round', q, h * .75, h, h * .75, rnd() * TAU, pick(LEAF[0]), { shade: .4 });
      else rnd() < .25 ? put('cypress', q, h * .36, h * 1.5, h * .36, rnd() * TAU, pick(LEAF[1]), { shade: .4 }) : put('round', q, h * .85, h * .8, h * .85, rnd() * TAU, pick(LEAF[1]), { shade: .4 });
    }

    // flowers: outside they have been shut since the beginning
    for (let i = 0, n = (loud ? 46000 : 9000) * amount; i < n; i++) {
      const town = i % 3 === 0, q = town ? polar(.14 + .34 * sqrt(rnd()), rnd() * TAU, rnd() < .5 ? 1 : -1) : anywhere(), r = land.at(q);
      if (r[1] > .01 || r[3] < .009 || !free(q, .002)) continue;
      if (abs(q[2]) > .99) continue;
      const s = (town ? .0044 : .008) * (.7 + .7 * rnd()) * (loud ? 1 : .6);
      put('flower', q, s, s * 1.1, s, rnd() * TAU, pick(loud ? BLOOM : FADED), { shade: 0 });
    }

    // and weeds
    for (let i = 0; i < 16000 * amount; i++) {
      const q = polar(.138 + .30 * rnd(), rnd() * TAU, rnd() < .5 ? 1 : -1), r = land.at(q);
      if (r[3] < .008 || !free(q, .001)) continue;
      const s = .0042 * (.6 + .9 * rnd());
      put('flower', q, s, s * .9, s, rnd() * TAU, pick(LEAF[side].slice(0, 3)), { shade: 0 });
    }

    // people: some walk the long roads, some walk round the square. direction is [start, longitude, speed, way]
    const walk = (a, ph, speed, way) => { const h = .0072 + .0016 * rnd(); folk[side].push(a, ph, speed, way, h, h, h, rnd(), ...(loud ? pick(LOUD) : pick(LIME.slice(1, 5)).map((c, i) => c * [1, .9, .78][i])), 0, 0, side, side, 0); };
    for (const pole of [1, -1]) {
      for (let k = 0; k < 8; k++) for (let i = 0; i < 20 * amount + 6; i++) walk(rnd(), (k + side * .5) * PI / 4 + (rnd() - .5) * .028, .010 + .006 * rnd(), pole);
      for (let i = 0; i < 90 * amount + 20; i++) walk(.086 + .045 * rnd(), rnd() * TAU, (rnd() < .5 ? -1 : 1) * (.02 + .03 * rnd()) * (rnd() < .4 ? 0 : 1), 2 * pole);
    }
  }
  return { out, spots, folk };
}
