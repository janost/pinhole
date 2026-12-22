// Everything three-dimensional: the smell tower, the railing you play, the crowd and their hats.
(() => {
const { V, MAT, Mesh, scroll, fit, forge, stud, shoot } = BY;
const TAU = Math.PI * 2;

const lerp = (a, b, t) => a + (b - a) * t;
const bez = (P, n = 40) => {
  const out = [];
  for (let k = 0; k + 3 < P.length; k += 3) for (let i = k ? 1 : 0; i <= n; i++) {
    const t = i / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    out.push([0, 1, 2].map(j => a * P[k][j] + b * P[k + 1][j] + c * P[k + 2][j] + d * P[k + 3][j]));
  }
  return out;
};

const cScroll = scroll({ a: 9.5, b: 9.5 });
const cLoose = scroll({ a: 7, b: 7 });
const cBig = scroll({ a: 11.5, b: 7.2, bias: .25 });
const sScroll = scroll({ a: 9, b: 9, s: true });
const sBig = scroll({ a: 11, b: 7.5, s: true, bias: .22 });
const curl = scroll({ a: 12, b: 1.2, bias: .1 });
const half = Math.PI / 2;

BY.HORN = { neck: [[0, 5.25, 0], [0, 6.35, 0], [.10, 7.02, 0], [.80, 7.02, .05], [1.38, 7.02, .09], [1.62, 6.62, .16], [2.02, 6.30, .30]] };

BY.buildTower = gl => {
  const m = new Mesh();
  const place = (R, a0) => (x, y) => {
    const r = R(y), a = a0 + x / Math.max(.05, r);
    return { p: [Math.sin(a) * r, y, Math.cos(a) * r], n: [Math.sin(a), 0, Math.cos(a)] };
  };
  const radial = a => (x, y) => ({ p: [Math.sin(a) * x, y, Math.cos(a) * x], n: [Math.cos(a), 0, -Math.sin(a)] });
  const flat = z => (x, y) => ({ p: [x, y, z], n: [0, 0, 1] });
  const ring = (r, y, w, t, seg = 96) => {
    m.mat = MAT.BAR;
    m.bar(Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * TAU; return { p: [Math.sin(a) * r, y, Math.cos(a) * r], n: [0, 1, 0], w, t }; }));
  };
  const upright = (R, a, y0, y1, w, t, n = 14) => m.bar(Array.from({ length: n }, (_, i) => {
    const y = lerp(y0, y1, i / (n - 1)), r = R(y);
    return { p: [Math.sin(a) * r, y, Math.cos(a) * r], n: [Math.sin(a), 0, Math.cos(a)], w, t };
  }));

  // plinth
  m.mat = MAT.STONE;
  m.lathe([[2.25, -1.2], [2.25, .02], [2.25, .02], [2.18, .10], [2.0, .10], [2.0, .10], [2.0, .26], [2.0, .26], [1.92, .33], [1.72, .33], [1.72, .33], [1.72, .47], [1.72, .47], [1.62, .53], [0, .53]], 72);

  // eight feet: a great scroll standing on a smaller one
  for (let k = 0; k < 8; k++) {
    const a = (k + .5) / 8 * TAU, pl = radial(a);
    m.mat = MAT.BAR;
    forge(m, fit(sBig, [.98, .56, 1.72, 1.62], { rot: half + .5, flipX: true, give: 1.6 }), pl, .055, .026);
    forge(m, fit(cScroll, [1.00, 1.50, 1.34, 2.06], { rot: -half, give: 1.6 }), pl, .040, .018);
    m.leaf([Math.sin(a) * 1.62, .60, Math.cos(a) * 1.62], V.norm([Math.sin(a) * .5, 1, Math.cos(a) * .5]), [Math.cos(a), 0, -Math.sin(a)], .5, .09, -1.9);
  }

  // cage, two storeys, bellied like a lantern
  const R1 = y => 1.0 + .10 * Math.sin((y - .53) / 2.75 * Math.PI);
  for (const [y, w] of [[.60, .05], [.80, .03], [1.98, .03], [2.16, .03], [3.14, .03], [3.34, .05]]) ring(R1(y) + .01, y, w, .022);
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * TAU;
    m.mat = MAT.BAR;
    upright(R1, a, .53, 3.42, .036, .030);
    m.mat = MAT.GOLD;
    for (const y of [2.07, 3.24]) stud(m, [Math.sin(a) * (R1(y) + .03), y, Math.cos(a) * (R1(y) + .03)], [Math.sin(a), 0, Math.cos(a)], .052, .035, 12);
  }
  for (let k = 0; k < 8; k++) {
    const pl = place(R1, (k + .5) / 8 * TAU), w = .034, t = .015;
    m.mat = MAT.BAR;
    for (const fx of [false, true]) {
      const sx = fx ? -1 : 1, bx = (a, b) => (fx ? [-b, -a] : [a, b]);
      const [p0, p1] = bx(.015, .375);
      forge(m, fit(cBig, [p0, .84, p1, 1.94], { rot: half, flipX: fx, give: 1.5 }), pl, w, t);
      const [q0, q1] = bx(.02, .37);
      forge(m, fit(sScroll, [q0, 2.20, q1, 3.10], { rot: half + .15, flipX: !fx, give: 1.5 }), pl, w, t);
      const [u0, u1] = bx(.10, .29);
      forge(m, fit(cLoose, [u0, 1.18, u1, 1.62], { rot: -half, flipX: fx, give: 1.5 }), pl, w * .8, t * .8, { eyes: false });
      // frieze of little rings
      for (const x of [.09, .28]) {
        const cir = Array.from({ length: 25 }, (_, i) => [sx * x + Math.cos(i / 24 * TAU) * .072, 2.07 + Math.sin(i / 24 * TAU) * .072, .5]);
        forge(m, cir, pl, w * .7, .010, { eyes: false, taper: 0 });
        const cir2 = cir.map(([x, y, f]) => [x, y + 1.17, f]);
        forge(m, cir2, pl, w * .7, .010, { eyes: false, taper: 0 });
      }
    }
    // spear up the middle of the lower panel, collar where the scrolls kiss
    const mid = pl(0, 1.39);
    m.mat = MAT.GOLD;
    stud(m, V.mad(mid.p, mid.n, .02), mid.n, .035, .03);
    stud(m, V.mad(pl(0, 2.65).p, mid.n, .02), mid.n, .035, .03);
  }

  // the retort: a glass onion inside the cage where the smells are mixed
  m.mat = MAT.GLASS;
  m.lathe([[.16, .62], [.40, .72], [.62, .92], [.74, 1.2], [.76, 1.5], [.70, 1.85], [.56, 2.2], [.38, 2.55], [.24, 2.9], [.17, 3.3], [.15, 3.7]], 40);

  // crown of brackets with bells
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * TAU, pl = radial(a);
    m.mat = MAT.BAR;
    forge(m, fit(sBig, [.98, 3.12, 1.78, 3.86], { rot: Math.PI + .35, flipY: true, give: 1.6 }), pl, .042, .020);
    m.leaf([Math.sin(a) * 1.05, 3.40, Math.cos(a) * 1.05], V.norm([Math.sin(a) * .7, 1, Math.cos(a) * .7]), [Math.cos(a), 0, -Math.sin(a)], .42, .07, -2.2);
    // spear between brackets
    const b = a + TAU / 16, rr = R1(3.34);
    m.mat = MAT.BAR;
    const base = [Math.sin(b) * rr, 3.34, Math.cos(b) * rr];
    m.tube([base, V.add(base, [0, .28, 0])], .016, 6);
    m.mat = MAT.GOLD;
    m.lathe([[.0, .26], [.035, .29], [.02, .33], [.045, .42], [.03, .50], [0, .62]], 10, base);
  }

  // spire: basket of twisted bars round the flue, shrinking in three steps
  const R2 = y => lerp(.70, .17, Math.pow((y - 3.34) / 1.9, .72));
  for (const [y, w, t] of [[3.46, .035, .02], [4.14, .03, .02], [4.24, .02, .016], [4.80, .025, .018], [5.18, .04, .03]]) ring(R2(y) + .008, y, w, t, 64);
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * TAU;
    m.mat = MAT.BAR;
    upright(R2, a, 3.34, 5.2, .026, .018, 18);
    const pl = place(R2, a + TAU / 16);
    const hw = .5 * TAU / 8;
    for (const fx of [false, true]) {
      const c1 = fit(cBig, [0, 0, 1, 1], { rot: half, give: 99 }).map(([x, y, f]) => { const Y = 3.52 + y * .58; return [(fx ? -1 : 1) * (.03 + x * .90) * hw * R2(Y), Y, f]; });
      forge(m, c1, pl, .022, .010);
      const c2 = fit(cScroll, [0, 0, 1, 1], { rot: half, give: 99 }).map(([x, y, f]) => { const Y = 4.27 + y * .5; return [(fx ? -1 : 1) * (.03 + x * .88) * hw * R2(Y), Y, f]; });
      forge(m, c2, pl, .018, .008);
    }
  }
  for (let k = 0; k < 4; k++) {
    m.mat = MAT.BAR;
    m.tube(Array.from({ length: 60 }, (_, i) => { const f = i / 59, a = k / 4 * TAU + f * TAU * 1.6, r = .155 + .02 * Math.sin(f * 40); return [Math.sin(a) * r, lerp(3.6, 5.3, f), Math.cos(a) * r]; }), .014, 6);
  }

  // flue
  const flowNeck = 5.25;
  m.mat = MAT.PIPE;
  m.tube([[0, 3.4, 0], [0, 4, 0], [0, 4.6, 0], [0, 5.25, 0]], .115, 14);
  m.mat = MAT.BODY;
  m.lathe([[.12, 5.14], [.24, 5.18], [.27, 5.25], [.24, 5.32], [.15, 5.35], [.15, 5.35], [.15, 5.42], [.20, 5.46], [.15, 5.50], [.11, 5.52]], 28);

  // crook and horn
  const neck = bez(BY.HORN.neck, 34);
  let acc = 0;
  const len = neck.map((p, i) => (i ? acc += V.len(V.sub(p, neck[i - 1])) : 0));
  const along = p => { let b = 0, d = 1e9; for (let i = 0; i < neck.length; i++) { const e = V.len(V.sub(p, neck[i])); if (e < d) { d = e; b = i; } } return len[b]; };
  m.mat = MAT.PIPE;
  m.flow = p => flowNeck + along(p);
  m.tube(neck, f => lerp(.115, .10, f), 16);
  m.mat = MAT.BODY;
  for (const i of [14, 33, 52, 62]) { // collars
    const p = neck[i], t = V.norm(V.sub(neck[i + 1], neck[i - 1]));
    m.tube([V.mad(p, t, -.05), V.mad(p, t, -.045), V.mad(p, t, 0), V.mad(p, t, .045), V.mad(p, t, .05)], f => .115 + .055 * Math.sin(f * Math.PI), 16);
  }
  const end = neck[neck.length - 1], dir = V.norm(V.sub(end, neck[neck.length - 5]));
  const aim = V.norm([.66, -.40, .52]);
  const hornPath = [];
  for (let i = 0, p = end; i <= 30; i++) { const d = V.norm(V.add(V.mul(dir, Math.max(0, 1 - i / 12)), V.mul(aim, Math.min(1, i / 12) + .001))); hornPath.push(p); p = V.mad(p, d, .032); }
  const total = len[len.length - 1];
  m.flow = (p, s) => flowNeck + total + s * .4;
  const petal = (a, f) => 1 + .10 * Math.pow(f, 5) * (1 - Math.pow(Math.abs(Math.sin(a * 4)), 3) * 1.6);
  const flare = f => .10 + .06 * f + .56 * Math.pow(f, 3.1);
  m.mat = MAT.BODY;
  m.tube(hornPath, flare, 72, petal);
  // the inside of the horn is a second skin, facing the other way
  m.mat = MAT.PIPE; m.tint = 1;
  const start = m.i.length, v0 = m.v.length;
  m.tube(hornPath, f => flare(f) - .008, 72, petal);
  for (let i = v0; i < m.v.length; i += 12) { m.v[i + 3] *= -1; m.v[i + 4] *= -1; m.v[i + 5] *= -1; }
  for (let i = start; i < m.i.length; i += 3) { const t = m.i[i]; m.i[i] = m.i[i + 1]; m.i[i + 1] = t; }
  m.tint = 0;
  const mouth = hornPath[hornPath.length - 1];
  m.flow = p => p[1];

  // big sign-bracket that carries the crook: main scrolls, shoots off those, leaves at every joint
  const F = flat(0);
  const leafAt = (c, f, side, l, back) => {
    const k = Math.max(1, Math.min(c.length - 2, Math.round(f * (c.length - 1)))), d = V.norm([c[k + 1][0] - c[k - 1][0], c[k + 1][1] - c[k - 1][1], 0]), g = back ? V.mul(d, -1) : d;
    const an = side * .55, o = [g[0] * Math.cos(an) - g[1] * Math.sin(an), g[0] * Math.sin(an) + g[1] * Math.cos(an), 0];
    m.leaf([c[k][0], c[k][1], .02], o, [0, 0, 1], l, l * .20, side * 1.5);
  };
  const vine = (c, w, t, list) => {
    m.mat = MAT.BAR; forge(m, c, F, w, t);
    for (const [f, len, side, back, kids] of list) {
      const s = shoot(c, f, len, side, 9.5, .25, back);
      m.mat = MAT.BAR; forge(m, s, F, w * .72, t * .72, { eyes: 'end' });
      leafAt(c, f, -side, len * .62, back);
      if (kids) for (const [f2, l2, s2] of kids) { const s3 = shoot(s, f2, l2, s2, 8.5, .3); forge(m, s3, F, w * .5, t * .55, { eyes: 'end' }); leafAt(s, f2, -s2, l2 * .6); }
      m.mat = MAT.GOLD;
      const k = Math.round(f * (c.length - 1)); stud(m, [c[k][0], c[k][1], 0], [0, 0, 1], t * 1.7, w * 1.25, 10);
    }
  };
  vine(fit(cBig, [.17, 5.45, 1.05, 6.86], { rot: half, give: 1.5 }), .055, .026, [[.40, .62, -1, false, [[.45, .30, 1]]], [.66, .42, -1, true]]);
  vine(fit(sBig, [.72, 5.02, 1.98, 6.22], { rot: 2.5, give: 1.5, flipX: true }), .050, .024, [[.36, .60, 1, false, [[.4, .34, -1]]], [.62, .52, -1, false, [[.5, .28, 1]]], [.50, .44, 1, true]]);
  vine(fit(cScroll, [.22, 4.86, 1.02, 5.40], { rot: .15, give: 1.5 }), .040, .019, [[.55, .36, -1, false]]);
  // counterweight on the other side
  vine(fit(sBig, [-1.55, 5.02, -.14, 6.42], { rot: 2.35, give: 1.5 }), .055, .026, [[.34, .72, -1, false, [[.42, .40, 1]]], [.52, .66, 1, true, [[.45, .34, -1]]], [.70, .46, 1, false]]);
  vine(fit(cScroll, [-.82, 5.98, -.08, 6.86], { rot: -half - .5, give: 1.5 }), .040, .019, [[.5, .40, 1, false, [[.5, .24, -1]]]]);
  vine(fit(cLoose, [-1.0, 4.60, -.24, 5.08], { rot: Math.PI + .25, give: 1.5 }), .036, .017, [[.5, .38, -1, false]]);

  // vane post on top of the crook
  m.mat = MAT.BAR;
  m.tube([[.80, 7.10, .05], [.80, 7.4, .05], [.80, 7.86, .05]], .022, 8);
  m.mat = MAT.GOLD;
  m.lathe([[.0, 7.10], [.09, 7.13], [.11, 7.20], [.06, 7.27], [.03, 7.31]], 16, [.80, 0, .05]);
  m.ball([.80, 7.44, .05], .055, 12);
  return { mesh: m.upload(gl), mouth, aim, flowEnd: flowNeck + total + .4 };
};

BY.VANE_YAW = -.36;
// Weathervane. The four letters are not the usual ones.
BY.buildVane = gl => {
  const m = new Mesh();
  m.mat = MAT.GOLD; m.tint = 1;
  m.flow = m.grow = () => 7.6;
  const arm = .52;
  m.tube([[-arm, 0, 0], [arm, 0, 0]], .012, 6);
  m.tube([[0, 0, -arm], [0, 0, arm]], .012, 6, null, [0, 1, 0]);
  const G = {
    N: [[[-.5, -.7], [-.5, .7], [.5, -.7], [.5, .7]]],
    O: [Array.from({ length: 21 }, (_, i) => [Math.cos(i / 20 * TAU) * .58, Math.sin(i / 20 * TAU) * .7])],
    S: [fit(scroll({ a: 4.4, b: 4.4, s: true, N: 30, eye: .3 }), [-.5, -.7, .5, .7], { rot: half + .3, flipX: true, give: 9 })],
    E: [[[.5, .7], [-.45, .7], [-.45, -.7], [.5, -.7]], [[-.45, 0], [.3, 0]]],
  };
  // placed so that from the square they read left to right; `turn` undoes the yaw main.js gives the cross
  const turn = BY.VANE_YAW;
  [['N', 3], ['O', 0], ['S', 2], ['E', 1]].forEach(([c, k]) => {
    const q = k / 4 * TAU, a = -turn, x = Math.sin(q) * (arm + .02), z = Math.cos(q) * (arm + .02), s = .155;
    for (const st of G[c]) {
      const dense = st.length > 6 ? st : st.flatMap((p, i) => (i ? [0, .02, .5, .98].map(f => [lerp(st[i - 1][0], p[0], f), lerp(st[i - 1][1], p[1], f)]) : [])).concat([st[st.length - 1]]);
      m.bar(dense.map(([u, v]) => ({ p: [x + Math.cos(a) * u * s, v * s + .02, z - Math.sin(a) * u * s], n: [Math.sin(a), 0, Math.cos(a)], w: .014, t: .024 })));
    }
  });
  const base = m.upload(gl);

  // the arrow is a nose, in profile, following itself
  const n = new Mesh();
  n.mat = MAT.GOLD; n.tint = 1; n.flow = n.grow = () => 7.9;
  const nose = [[-.10, .30], [.02, .30], [.05, .20], [.13, .06], [.22, -.08], [.235, -.15], [.19, -.20], [.10, -.195], [.05, -.165], [.02, -.215], [-.05, -.21], [-.10, -.16]].map(([x, y]) => [x * 1.45 + .30, y * 1.45 + .06]);
  n.slab(nose, .030);
  n.mat = MAT.BAR;
  for (const s of [-1, 1]) { // wing and nostril, both cheeks
    n.bar(Array.from({ length: 14 }, (_, k) => { const a = 2.5 + k / 13 * 3.0; return { p: [.40 + Math.cos(a) * .085, -.13 + Math.sin(a) * .10, s * .034], n: [0, 0, 1], w: .006, t: .013 }; }));
    stud(n, [.475, -.205, s * .030], [0, 0, 1], .026, .008);
  }
  n.tube([[-.62, 0, 0], [.20, 0, 0]], .018, 6);
  n.slab([[-.80, .17], [-.52, .02], [-.52, -.02], [-.80, -.17], [-.70, 0]], .012);
  n.leaf([-.20, 0, 0], [-.6, .8, 0], [0, 0, 1], .20, .035, 1.8);
  n.leaf([-.20, 0, 0], [-.6, -.8, 0], [0, 0, 1], .20, .035, -1.8);
  return { base, nose: n.upload(gl) };
};

// ---- the railing ---------------------------------------------------------
const finials = [
  m => { // low tide: fish, nose up
    const o = []; for (let i = 0; i <= 20; i++) { const f = i / 20; o.push([Math.sin(Math.PI * Math.pow(f, .8)) * .050 * (1 - .1 * f), f * .19]); }
    const all = [[-.045, -.055], [-.008, -.012], ...o.map(([x, y]) => [-x, y]), ...o.slice().reverse().map(([x, y]) => [x, y]), [.008, -.012], [.045, -.055], [0, -.030]];
    m.slab(all, .013, (x, y, z) => [x, y + .055, z]);
    m.mat = MAT.GOLD; stud(m, [.012, .185, .014], [0, 0, 1], .008, .006);
  },
  m => { // wet dog: bone
    m.tube([[0, .02, 0], [0, .15, 0]], .017, 10);
    for (const y of [.03, .16]) for (const x of [-.024, .024]) m.ball([x, y, 0], .030, 12);
  },
  m => { // diesel ferry: anchor
    m.tube([[0, 0, 0], [0, .16, 0]], .012, 8);
    m.tube(Array.from({ length: 25 }, (_, i) => { const a = Math.PI + i / 24 * Math.PI; return [Math.cos(a) * .072, .095 + Math.sin(a) * .072, 0]; }), .011, 8);
    m.tube(Array.from({ length: 21 }, (_, i) => { const a = i / 20 * TAU; return [Math.cos(a) * .022, .182 + Math.sin(a) * .022, 0]; }), .007, 8);
    m.tube([[-.045, .145, 0], [.045, .145, 0]], .009, 8);
    for (const s of [-1, 1]) m.slab([[s * .072, .135], [s * .098, .085], [s * .048, .092]], .008);
  },
  m => m.lathe([[.012, 0], [.05, .03], [.062, .065], [.055, .10], [.03, .145], [.010, .185], [0, .215]], 18), // hot tar: a drop
  m => { m.lathe([[.02, 0], [.03, .015], [.02, .03]], 12); m.ball([0, .095, 0], .068, 20); }, // football socks
  m => { // stilton: a wedge
    m.lathe([[.02, 0], [.05, .012], [.02, .024]], 14);
    m.mat = MAT.GOLD;
    m.slab([[-.085, .03], [.075, .03], [.075, .125], [-.085, .06]], .036);
    m.mat = MAT.BAR;
    for (const [x, y, r] of [[.04, .07, .014], [-.005, .055, .009], [.05, .102, .008], [-.045, .052, .007]]) stud(m, [x, y, .036], [0, 0, 1], r, .003);
  },
  m => { // old library: key
    m.tube([[0, 0, 0], [0, .13, 0]], .013, 8);
    m.tube(Array.from({ length: 25 }, (_, i) => { const a = i / 24 * TAU; return [Math.cos(a) * .042, .168 + Math.sin(a) * .036, 0]; }), .011, 8);
    m.slab([[.01, .015], [.055, .015], [.055, .035], [.035, .035], [.035, .045], [.055, .045], [.055, .065], [.01, .065]], .008);
  },
  m => { // burnt toast
    m.lathe([[.02, 0], [.05, .012], [.02, .024]], 14);
    const o = [[-.06, .03], [.06, .03], [.062, .115]]; for (let i = 0; i <= 16; i++) { const a = -.5 + i / 16 * (Math.PI + 1); o.push([Math.cos(a) * .072 + 0, .145 + Math.sin(a) * .036]); } o.push([-.062, .115]);
    m.slab(o, .017);
  },
  m => { // incense: a censer
    m.lathe([[.012, 0], [.045, .015], [.058, .05], [.060, .065], [.060, .065], [.066, .070], [.060, .078], [.060, .078], [.050, .11], [.030, .13], [.034, .145], [.018, .165], [.006, .195], [0, .215]], 20, [0, 0, 0], 1, (t, y) => 1 + (y > .08 && y < .13 ? .06 * Math.cos(t * 8) : 0));
  },
  m => { // lavender: a spike of florets
    m.tube([[0, 0, 0], [0, .22, 0]], .006, 6);
    m.mat = MAT.GOLD;
    for (let k = 0; k < 6; k++) for (let j = 0; j < 5; j++) { const a = j / 5 * TAU + k * .6, r = .026 * (1 - k * .11); m.ball([Math.sin(a) * r, .05 + k * .029, Math.cos(a) * r], .0155 - k * .0012, 8, 1.4); }
  },
  m => { // cut grass
    for (const [a, l, c] of [[0, .22, .25], [.35, .17, -1.3], [-.35, .18, 1.2], [.7, .12, -1.7], [-.7, .11, 1.9]]) m.leaf([0, 0, 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1], l, .019, c);
  },
  m => { // orange peel: one long ribbon round nothing
    m.mat = MAT.GOLD;
    m.bar(Array.from({ length: 90 }, (_, i) => { const f = i / 89, a = f * TAU * 3.4, th = f * Math.PI, r = Math.sin(th) * .070 + .004; return { p: [Math.cos(a) * r, .105 - Math.cos(th) * .082, Math.sin(a) * r], n: V.norm([Math.cos(a) * .3, 1, Math.sin(a) * .3]), w: .0125 * Math.sin(th) + .003, t: .003 }; }));
  },
  m => m.lathe([[.034, 0], [.040, .006], [.040, .09], [.036, .108], [.016, .135], [.013, .175], [.013, .175], [.018, .178], [.018, .190], [.010, .194], [0, .194]], 18), // vinegar bottle
  m => { // swimming baths: ring
    m.lathe([[.02, 0], [.03, .012], [.02, .024]], 12);
    m.tube(Array.from({ length: 41 }, (_, i) => { const a = i / 40 * TAU; return [Math.cos(a) * .058, .105 + Math.sin(a) * .058, 0]; }), .020, 12);
    m.mat = MAT.GOLD;
    for (let k = 0; k < 4; k++) { const a = (k + .5) / 4 * TAU, d = [Math.cos(a), Math.sin(a), 0], t = [-d[1], d[0], 0], c = V.add([0, .105, 0], V.mul(d, .058)); m.tube([V.mad(c, t, -.012), V.mad(c, t, .012)], .0225, 12); }
  },
  m => { // struck match
    m.slab([[-.008, 0], [.008, 0], [.008, .11], [-.008, .11]], .008);
    m.mat = MAT.GOLD;
    m.lathe([[.010, .095], [.030, .115], [.034, .135], [.024, .165], [.010, .195], [0, .235]], 14, [0, 0, 0], .6);
  },
  m => m.lathe([[.045, 0], [.048, .008], [.034, .03], [.024, .06], [.026, .085], [.036, .10], [.036, .10], [.040, .104], [.036, .110], [.036, .110], [.034, .135], [.020, .155], [.010, .158], [.014, .170], [.010, .184], [0, .188]], 18), // pepper mill
];

BY.BAY = .36; // nominal distance between bars, world units
BY.buildRailing = gl => {
  const bars = finials.map((fin, i) => {
    const m = new Mesh();
    m.mat = MAT.BAR;
    m.flow = p => .7 - p[1]; m.grow = p => p[1] * 6;
    // square bar with a barley twist in the middle
    const H = .56, n = 46, r = .0165;
    const tw = f => Math.PI * (2 + (i % 3)) * Math.min(1, Math.max(0, (f - .30) / .36));
    m.bar(Array.from({ length: n }, (_, k) => { const f = k / (n - 1), a = tw(f); return { p: [0, f * H, 0], n: [Math.sin(a), 0, Math.cos(a)], w: r, t: r }; }));
    m.mat = MAT.BODY;
    for (const y of [.165, .415]) m.lathe([[.015, y - .022], [.028, y - .012], [.034, y], [.028, y + .012], [.015, y + .022]], 12);
    m.lathe([[.016, H - .045], [.038, H - .032], [.026, H - .012], [.044, H], [.016, H + .014]], 14);
    const sub = new Mesh(); sub.mat = MAT.GOLD; sub.flow = m.flow; sub.grow = m.grow;
    sub.xf = p => [p[0] * 1.55, p[1] * 1.55 + H + .005, p[2] * 1.55];
    fin(sub);
    const off = m.n; m.v = m.v.concat(sub.v); for (const k of sub.i) m.i.push(k + off);
    return m.upload(gl);
  });

  const m = new Mesh(); // one bay of infill, x from 0 to BAY
  const S = BY.BAY, F = (x, y) => ({ p: [x, y, 0], n: [0, 0, 1] });
  m.mat = MAT.BAR; m.grow = p => p[1] * 6; m.flow = () => 9;
  for (const [y, h, d] of [[.075, .013, .026], [.505, .010, .022], [.545, .013, .026]]) m.slab([[0, y - h], [S, y - h], [S, y + h], [0, y + h]], d);
  for (const fx of [false, true]) {
    const b = (x0, x1) => (fx ? [S - x1, S - x0] : [x0, x1]);
    const [a0, a1] = b(.018, .172);
    forge(m, fit(cBig, [a0, .10, a1, .485], { rot: half, flipX: fx, give: 1.7 }), F, .016, .0062);
    const [c0, c1] = b(.030, .120);
    forge(m, fit(cLoose, [c0, .25, c1, .40], { rot: -half, flipX: !fx, give: 1.6 }), F, .012, .0045, { eyes: false });
  }
  m.mat = MAT.GOLD;
  stud(m, [S / 2, .30, .012], [0, 0, 1], .013, .012);
  return { bars, bay: m.upload(gl) };
};

// ---- the crowd -----------------------------------------------------------
BY.buildCrowd = gl => {
  const person = child => {
    const m = new Mesh();
    m.mat = MAT.CLOTH; m.flow = () => 0; m.grow = () => 0;
    m.lathe([[.33, 0], [.29, .5], [.215, .92], [.225, 1.08], [.262, 1.24], [.258, 1.32], [.205, 1.385], [.110, 1.425], [.07, 1.44]], 28, [0, 0, 0], .66);
    for (const s of [-1, 1]) m.tube(bez([[s * .20, 1.335, 0], [s * .33, 1.28, 0], [s * .30, 1.02, .02], [s * .285, .70, .06]], 14), f => .074 - .022 * f, 12);
    m.tint = 1; // collar
    m.lathe([[.098, 1.40], [.108, 1.42], [.094, 1.475], [.076, 1.48]], 18, [0, 0, 0], .9);
    m.tint = 2; // skin, then hair down to the nape
    m.tube([[0, 1.42, 0], [0, 1.54, 0]], .062, 12);
    m.lathe([[0, 1.49], [.060, 1.505], [.096, 1.56], [.112, 1.63], [.110, 1.69], [.086, 1.75], [.044, 1.78], [0, 1.788]], 22);
    for (const s of [-1, 1]) m.ball([s * .114, 1.615, 0], .028, 8, 1.35);
    m.tint = 4;
    m.xf = p => [p[0], p[1], p[2] - .012];
    m.lathe([[.050, 1.535], [.100, 1.555], [.119, 1.63], [.117, 1.70], [.09, 1.76], [0, 1.795]], 22);
    m.xf = null;
    return m.upload(gl);
  };
  const dog = () => {
    const m = new Mesh();
    m.mat = MAT.CLOTH; m.flow = () => 0; m.grow = () => 0;
    m.lathe([[.17, 0], [.18, .12], [.14, .34], [.10, .50], [.085, .58]], 18, [0, 0, 0], .9);
    m.lathe([[0, .54], [.075, .56], [.098, .64], [.085, .72], [.04, .765], [0, .77]], 16);
    for (const s of [-1, 1]) m.slab([[s * .06, .72], [s * .105, .70], [s * .135, .58], [s * .10, .55], [s * .075, .62]], .018);
    m.tube(bez([[.14, .05, -.05], [.28, .04, -.05], [.36, .10, -.05], [.33, .24, -.05]], 12), f => .026 * (1 - f * .6), 8);
    return m.upload(gl);
  };

  // origin of every hat is the crown of the head it sits on
  const brim = (r, y = 0, up = .03) => [[.085, y - .03], [r * .8, y - .026], [r, y - .018 + up], [r + .006, y - .006 + up], [r * .8, y - .010], [.106, y]];
  const hat = fn => { const m = new Mesh(); m.mat = MAT.CLOTH; m.flow = () => 0; m.grow = () => 0; fn(m); return m.upload(gl); };
  const hats = [
    m => { m.lathe([...brim(.185, 0, .025), [.106, 0], [.104, .10], [.112, .235], [.112, .235], [.106, .243], [0, .245]], 28); m.tint = 1; m.lathe([[.1075, .004], [.1075, .045]], 28); }, // top hat
    m => { m.lathe([...brim(.165, 0, .035), [.108, .03], [.104, .08], [.082, .125], [.045, .15], [0, .156]], 28); m.tint = 1; m.lathe([[.110, .002], [.111, .030]], 28); }, // bowler
    m => { m.lathe([...brim(.200, 0, 0), [.112, 0], [.112, .075], [.112, .075], [.108, .080], [0, .081]], 30); m.tint = 1; m.lathe([[.114, .006], [.114, .052]], 30); }, // boater
    m => { m.lathe([[.112, -.03], [.108, .04], [.086, .150], [.086, .150], [.080, .154], [0, .155]], 26); m.tint = 1; m.tube(bez([[0, .157, 0], [.05, .185, .02], [.10, .16, .03], [.108, .06, .04]], 14), .006, 6); m.lathe([[.004, .06], [.012, .045], [.016, .0], [.0, -.002]], 8, [.108, 0, .04]); }, // fez
    m => { m.lathe([[.085, -.03], [.18, -.055], [.275, -.045], [.280, -.035], [.18, -.030], [.112, .0], [.110, .05], [.085, .09], [.045, .108], [0, .112]], 34, [0, 0, 0], 1, t => 1 + .035 * Math.sin(t * 5)); m.tint = 1; m.lathe([[.116, .0], [.114, .034]], 28); for (let k = 0; k < 7; k++) { const a = -.9 + k * .30; m.ball([Math.sin(a) * .125, .028 + .012 * (k % 2), Math.cos(a) * .125], .026, 8); } }, // sun hat
    m => { const o = []; for (let i = 0; i <= 22; i++) { const f = i / 22, x = lerp(-.27, .27, f); o.push([x, -.035 + .20 * Math.pow(Math.cos((f - .5) * Math.PI), .8) + .045 * Math.pow(Math.abs(f - .5) * 2, 6)]); } o.push([.10, -.045], [-.10, -.045]); m.slab(o, .075, (x, y, z) => [x, y, z * (1 - .75 * Math.pow(Math.abs(x) / .28, 2)) * (1 - Math.max(0, y) * 3)]); m.tint = 1; m.lathe([[0, -.012], [.035, 0], [0, .012]], 14, [.10, .09, .062]); }, // bicorne
    m => { m.lathe([[.108, -.03], [.110, .085], [.110, .085], [.150, .12], [.170, .175], [.150, .225], [.09, .25], [0, .255]], 32, [0, 0, 0], 1, (t, y) => 1 + (y > .09 ? .06 * Math.cos(t * 9) : 0)); m.tint = 1; m.lathe([[.112, -.03], [.112, .0]], 24); }, // toque
    m => { m.lathe([[.112, -.04], [.118, -.02], [.112, .0]], 24); m.tint = 3; m.tube(bez([[0, -.01, 0], [0, .16, 0], [.02, .27, .02], [.12, .24, .04], [.20, .21, .06], [.22, .10, .06], [.21, .02, .06]], 16), f => .108 * Math.pow(1 - f, .85) + .008, 20); m.tint = 1; m.ball([.21, -.01, .06], .034, 10); }, // nightcap
    m => { m.lathe([[.108, -.03], [.112, .0], [.115, .06]], 40); m.lathe([[.115, .06], [.135, .165]], 80, [0, 0, 0], 1, null); m.tint = 1; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; m.ball([Math.sin(a) * .137, .178, Math.cos(a) * .137], .020, 8); m.ball([Math.sin(a) * .116, .02, Math.cos(a) * .116], .013, 6); } }, // crown
    m => { m.tint = 3; m.lathe([[.106, -.03], [.055, .14], [.004, .30]], 24); m.tint = 1; for (let k = 0; k < 9; k++) { const a = k * 2.4; m.ball([Math.sin(a) * .035, .31 + .018 * Math.cos(k * 1.7), Math.cos(a) * .035], .024, 6); } }, // party cone
    m => { const o = [[-.112, -.04], [.112, -.04], [.128, .09], [.10, .19], [0, .31], [-.10, .19], [-.128, .09]]; m.slab(o, .085, (x, y, z) => [x, y, z * (1 - Math.max(0, y) * 2.9)]); m.tint = 1; m.slab([[-.014, -.02], [.014, -.02], [.014, .22], [-.014, .22]], .088, (x, y, z) => [x, y, z * (1 - Math.max(0, y) * 2.7)]); m.slab([[-.075, .06], [.075, .06], [.075, .088], [-.075, .088]], .086, (x, y, z) => [x, y, z * (1 - Math.max(0, y) * 2.6)]); }, // mitre
    m => { m.lathe([[.085, -.03], [.17, -.035], [.250, -.012], [.254, -.004], [.17, -.020], [.112, .0], [.080, .12]], 34, [0, 0, 0], 1, t => 1 + .03 * Math.sin(t * 3 + 1)); m.tube(bez([[0, .10, 0], [0, .20, 0], [-.01, .27, 0], [.03, .32, 0], [.06, .355, 0], [.10, .35, 0], [.13, .32, .01]], 12), f => .088 * Math.pow(1 - f, .9) + .004, 18); m.tint = 1; m.lathe([[.114, .002], [.103, .040]], 26); }, // witch
  ].map(hat);
  return { person: person(), dog: dog(), hats };
};
BY.HATS = [
  // name, cloth, trim, stripe
  ['the top hat', '#2b2440', '#e2465f', '#fff'], ['the bowler', '#8a5a3c', '#2b2440', '#fff'], ['the boater', '#f3d98a', '#2f5fd0', '#fff'],
  ['the fez', '#d8352c', '#1c1830', '#fff'], ['the sun hat', '#f7a7bf', '#fff3df', '#fff'], ['the bicorne', '#2c4aa8', '#f6d23c', '#fff'],
  ['the toque', '#fbf4ea', '#c9bfd2', '#fff'], ['the nightcap', '#fbf4ea', '#fbf4ea', '#e2465f'], ['the crown', '#f2b91e', '#d8352c', '#fff'],
  ['the party hat', '#3fc1c0', '#ff6f4e', '#f6d23c'], ['the mitre', '#fbf4ea', '#e0a21a', '#fff'], ['the witch hat', '#7b3fa6', '#8fd14f', '#fff'],
];
})();
