'use strict';
// Geometry of the page once it stops being flat: the tear lines, the slabs they leave,
// where each slab comes to rest, and the sea floor it rests on.

const S = .04;            // metres per CSS pixel
const FLOOR = -600;       // y of the sea floor
const THICK = .42;        // slab thickness in metres

/** Height of the sea floor above FLOOR. Dunes, a few mounds, and a hollow scoured around the wreck. */
function seabed(x, z) {
  const r = Math.hypot(x, z);
  let h = cpuFbm(x * .018 + 3, z * .018 - 8, 4) * 7 + cpuFbm(x * .09, z * .09, 3) * 1.1;
  h += smooth(55, 150, r) * (6 + 16 * Math.abs(cpuFbm(x * .012 + 40, z * .012, 3)));
  return h * smooth(0, 60, r) * .9 + cpuFbm(x * .16 + 9, z * .16, 3) * .9;
}

/** Tear lines. side() < 0 is one piece and > 0 the other; jag roughens the edge. */
function tearLines(L) {
  const line = (x0, y0, x1, y1, jag, freq, seed) => {
    const l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l, ny = (x1 - x0) / l;
    return (x, y) => (x - x0) * nx + (y - y0) * ny + jag * cpuFbm(x * freq + seed * 13.7, y * freq - seed * 5.3, 4) * 2;
  };
  const p = L.posts, sx = L.side.x, gap = i => (p[i].y + p[i].h + p[i + 1].y) / 2;
  return {
    keel: line(0, gap(1) + 6, 760, gap(1) - 26, 26, .035, 1),
    head: line(0, p[0].y - 7, 760, p[0].y - 6, 9, .04, 2),
    title: line(L.dove.x + 6, 200, L.dove.x - 6, -20, 12, .05, 3),
    sideT: line(sx - 3, 700, sx - 3, 0, 8, .05, 4),
    sideB: line(sx + 2, 1100, sx - 8, 500, 12, .05, 5),
    p12: line(0, gap(0) + 2, 760, gap(0) - 2, 14, .05, 6),
    p34: line(0, gap(2) - 4, 760, gap(2) + 6, 16, .05, 7),
    s12: line(500, L.posts[0].y + 166, 760, L.posts[0].y + 158, 10, .05, 8),
    s34: line(500, L.ring.y + 218, 760, L.ring.y + 226, 14, .05, 9),
    chipA: line(640, -10, 770, 74, 12, .06, 10),
    chipB: line(-10, 860, 120, 1020, 16, .06, 11),
  };
}

/** Each slab: which side of which tears it lies on, and how it lies on the sea floor. Angles in degrees. */
const SLABS = [
  { name: 'turtle', cut: { keel: -1, head: -1, title: -1 }, at: [-13.5, -7], rot: [72, 24, 17], bury: 1.0 },
  { name: 'dove', cut: { keel: -1, head: -1, title: 1, chipA: 1 }, at: [5, -11], rot: [84, -8, -7], bury: 1.0 },
  { name: 'weather', cut: { keel: -1, head: 1, sideT: -1, p12: -1 }, at: [27, -34], rot: [66, -24, 5], bury: 1.0 },
  { name: 'work', cut: { keel: -1, head: 1, sideT: -1, p12: 1 }, at: [-26, -24], rot: [70, 50, -6], bury: 1.1 },
  { name: 'about', cut: { keel: -1, head: 1, sideT: 1, s12: -1 }, at: [-6, 7], rot: [22, -34, 9], bury: 1.3 },
  { name: 'links', cut: { keel: -1, head: 1, sideT: 1, s12: 1 }, at: [19, -7], rot: [86, -30, 13], bury: 1.6 },
  { name: 'stowaway', cut: { keel: 1, sideB: -1, p34: -1 }, at: [-9, -37], rot: [62, 14, -9], bury: 1.2 },
  { name: 'nobody', cut: { keel: 1, sideB: -1, p34: 1, chipB: -1 }, at: [15, 10], rot: [16, 30, -8], bury: 1.7 },
  { name: 'ring', cut: { keel: 1, sideB: 1, s34: -1 }, at: [-29, 0], rot: [40, 66, 12], bury: 1.2 },
  { name: 'blank', cut: { keel: 1, sideB: 1, s34: 1 }, at: [39, -9], rot: [58, -80, 24], bury: 1.4 },
  { name: 'chipA', cut: { keel: -1, head: -1, title: 1, chipA: -1 }, at: [12, 1], rot: [28, 70, 10], bury: .5 },
  { name: 'chipB', cut: { keel: 1, sideB: -1, p34: 1, chipB: 1 }, at: [-17, 9], rot: [12, 140, -16], bury: .5 },
];

/** The page before it tears. Drawn instead of the slabs until then, so no hairline cracks give it away. */
const WHOLE = { name: 'whole', cut: {} };

function buildWreck(page) {
  const { W, H, layout } = page, cuts = tearLines(layout), CELL = 10;
  const pos = [], nor = [], uv = [], info = [], idx = [];
  // Page pixel to slab-local metres. The whole page shares one frame, so a slab matrix of identity is "still in place".
  const wx = x => (x - W / 2) * S, wz = y => (y - H / 2) * S;
  const nx = Math.ceil(W / CELL), ny = Math.ceil(H / CELL);

  const slabs = [...SLABS, WHOLE].map((spec, slot) => {
    const fi = slot % SLABS.length;
    const tests = Object.entries(spec.cut).map(([k, s]) => (x, y) => s * cuts[k](x, y));
    const bendSeed = fi * 31.7, curl = (fi % 2 ? 1 : -1) * (.6 + (fi * .37) % .9);
    const own = { first: idx.length, pts: [], rims: [], name: spec.name };
    let cx = 0, cy = 0, n = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = Math.min(i * CELL, W), y = Math.min(j * CELL, H); if (tests.every(t => t(x, y) > 0)) { cx += x; cy += y; n++; } }
    cx /= n; cy /= n; own.cx = cx; own.cy = cy;
    // Dents: a slow curl along the slab plus buckles. Applied in the shader once the page starts to break.
    const dent = (x, y) => { const u = (x - cx) / 300, v = (y - cy) / 300; return (curl * (u * u * 1.6 + v * v * .9 + u * v) + cpuFbm(x * .012 + bendSeed, y * .012, 3) * 1.5) * .8; };
    const push = (x, y, h, N, kind, e = 0) => {
      pos.push(wx(x), h, wz(y), dent(x, y)); nor.push(N[0], N[1], N[2]); uv.push(x, y); info.push(fi, kind, e);
      return pos.length / 4 - 1;
    };
    const top = new Map(), bot = new Map();
    const vert = (map, x, y, h, N, kind) => { const k = Math.round(x * 64) * 131072 + Math.round(y * 64); let v = map.get(k); if (v === undefined) { v = push(x, y, h, N, kind); map.set(k, v); } return v; };

    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x0 = i * CELL, y0 = j * CELL, x1 = Math.min(x0 + CELL, W), y1 = Math.min(y0 + CELL, H);
      let poly = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => ({ x, y, rim: false }));
      poly.forEach((v, k) => { const w = poly[(k + 1) % 4]; v.edge = (v.x === 0 && w.x === 0) || (v.x === W && w.x === W) || (v.y === 0 && w.y === 0) || (v.y === H && w.y === H); });
      for (const t of tests) {
        const d = poly.map(v => t(v.x, v.y));
        if (d.every(q => q >= 0)) continue;
        const out = [];
        for (let k = 0; k < poly.length; k++) {
          const a = poly[k], b = poly[(k + 1) % poly.length], da = d[k], db = d[(k + 1) % poly.length];
          if (da >= 0) out.push({ x: a.x, y: a.y, edge: a.edge });
          if ((da >= 0) !== (db >= 0)) { const u = da / (da - db); out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, edge: da >= 0 ? true : a.edge }); }
        }
        poly = out; if (poly.length < 3) break;
      }
      if (poly.length < 3) continue;
      const tv = poly.map(v => vert(top, v.x, v.y, THICK / 2, [0, 1, 0], 0)), bv = poly.map(v => vert(bot, v.x, v.y, -THICK / 2, [0, -1, 0], 1));
      for (let k = 1; k < poly.length - 1; k++) { idx.push(tv[0], tv[k + 1], tv[k], bv[0], bv[k], bv[k + 1]); }
      own.pts.push([x0 + CELL / 2, y0 + CELL / 2]);
      for (let k = 0; k < poly.length; k++) if (poly[k].edge) {
        const a = poly[k], b = poly[(k + 1) % poly.length], l = Math.hypot(b.x - a.x, b.y - a.y); if (l < .01) continue;
        const N = [(b.y - a.y) / l, 0, -(b.x - a.x) / l];
        const q = [push(a.x, a.y, THICK / 2, N, 2), push(b.x, b.y, THICK / 2, N, 2), push(b.x, b.y, -THICK / 2, N, 2), push(a.x, a.y, -THICK / 2, N, 2)];
        idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        own.rims.push([(a.x + b.x) / 2, (a.y + b.y) / 2, N, l]);
      }
    }
    // Frames on the back, one every couple of metres, running on past the torn edge.
    const r = rng(500 + fi), inside = (x, y) => x >= 0 && y >= 0 && x <= W && y <= H && tests.every(t => t(x, y) > 0);
    const beam = (alongX, c, a, b, w, h) => {
      const y0 = -THICK / 2 - h, y1 = -THICK / 2 + .02, steps = Math.max(2, Math.ceil((b - a) / 30));
      let prev = null;
      for (let s = 0; s <= steps; s++) {
        const u = a + (b - a) * s / steps, ring = [[-w, y1], [w, y1], [w, y0], [-w, y0]].map(([o, yy]) => alongX ? [u, c + o, yy] : [c + o, u, yy]);
        const faceN = [[0, 1, 0], [1, 0, 0], [0, -1, 0], [-1, 0, 0]].map(([o, yy]) => alongX ? [0, yy, o] : [o, yy, 0]);
        const cur = faceN.map((N, f) => [ring[f], ring[(f + 1) % 4]].map(([x, y, yy]) => push(x, y, yy, N, 3)));
        if (prev) for (let f = 0; f < 4; f++) alongX
          ? idx.push(prev[f][0], cur[f][1], cur[f][0], prev[f][0], prev[f][1], cur[f][1])
          : idx.push(prev[f][0], cur[f][0], cur[f][1], prev[f][0], cur[f][1], prev[f][1]);
        prev = cur;
      }
    };
    for (const alongX of [true, false]) {
      const across = alongX ? H : W, along = alongX ? W : H, gap = alongX ? 58 : 124;
      for (let c = gap / 2; c < across; c += gap) {
        let start = -1;
        for (let u = 0; u <= along + 6; u += 6) {
          const ins = u <= along && (alongX ? inside(u, c) : inside(c, u));
          if (ins && start < 0) start = u;
          if (!ins && start >= 0) { if (u - start > 40) beam(alongX, c, start - (start > 0 ? r() * 34 : -3), u + (u < along ? r() * 34 : -9), alongX ? 2.2 : 3.4, alongX ? .26 : .42); start = -1; }
        }
      }
    }
    own.count = idx.length - own.first; own.dent = dent;
    return own;
  });

  const whole = slabs.pop();

  // Rest poses. Drop every slab until its lowest corner is `bury` metres into the mud.
  slabs.forEach((s, i) => {
    const spec = SLABS[i], q = Q.euler(...spec.rot), c = [wx(s.cx), 0, wz(s.cy)];
    s.c = c; s.restQ = q;
    let lo = Infinity;
    for (const [x, y] of s.pts) { const v = Q.rot(q, V.sub([wx(x), s.dent(x, y), wz(y)], c)); lo = Math.min(lo, v[1] - seabed(v[0] + spec.at[0], v[2] + spec.at[1])); }
    s.restP = [spec.at[0], FLOOR - lo - spec.bury, spec.at[1]];
    s.restM = M.mul(M.fromQT(q, s.restP), M.fromQT([0, 0, 0, 1], V.mul(c, -1)));
    /** World position of a page pixel once the slab is at rest. */
    s.world = (x, y, h = THICK / 2) => M.point(s.restM, [wx(x), h + s.dent(x, y), wz(y)]);
    s.has = (x, y) => Object.entries(spec.cut).every(([k, sg]) => sg * cuts[k](x, y) > 0);
  });
  const slabAt = (x, y) => slabs.findIndex(s => s.has(x, y));
  return { slabs, whole, slabAt, wx, wz, geo: { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), info: new Float32Array(info), idx: new Uint32Array(idx) } };
}

/** Sea floor mesh, denser in the middle where the light goes. */
function buildFloor() {
  const n = 220, R = 210, pos = new Float32Array((n + 1) ** 2 * 3), nor = new Float32Array((n + 1) ** 2 * 3), idx = [];
  const w = t => { const s = t * 2 - 1; return Math.sign(s) * (Math.abs(s) * .35 + Math.abs(s) ** 3 * .65) * R; };
  let k = 0;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++, k += 3) {
    const x = w(i / n), z = w(j / n), e = .4, N = V.norm([seabed(x - e, z) - seabed(x + e, z), 2 * e, seabed(x, z - e) - seabed(x, z + e)]);
    pos[k] = x; pos[k + 1] = FLOOR + seabed(x, z); pos[k + 2] = z; nor.set(N, k);
    if (i < n && j < n) { const a = j * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  }
  return { pos, nor, idx: new Uint32Array(idx) };
}

/** Sweep a circle along a polyline. Returns position, normal and (length along, angle). */
function sweep(path, radius, sides = 10, closed = false) {
  const pos = [], nor = [], uv = [], idx = [], n = path.length;
  let along = 0, up = [0, 1, 0];
  for (let i = 0; i < n; i++) {
    const a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const t = V.norm(V.sub(b, a)), x = V.norm(V.cross(t, up)); up = V.cross(x, t);
    if (i) along += V.len(V.sub(path[i], path[i - 1]));
    const r = typeof radius === 'function' ? radius(i / (n - 1)) : radius;
    for (let k = 0; k <= sides; k++) {
      const g = k / sides * TAU, N = V.add(V.mul(x, Math.cos(g)), V.mul(up, Math.sin(g)));
      pos.push(...V.add(path[i], V.mul(N, r))); nor.push(...N); uv.push(along, k / sides);
      if (i < n - 1 && k < sides) { const q = i * (sides + 1) + k; idx.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1); }
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint32Array(idx), length: along };
}

const RING = { c: [-2, 7.5, -62], r: 15, tilt: .16 };   // the webring, standing on the sea floor

/**
 * The cable, in two lengths. One runs out through the ring into the dark, the other crosses in front of
 * the wreck. Both start or stop by the last post, where somebody cut it.
 */
const CABLE = {
  out: [[-70, -200], [-26, -122], [-6, -84], [-1.5, -62], [2.5, -51], [7, -42.5], [12.2, -35.6]],
  home: [[15.2, -32.6], [18.6, -26.5], [26, -19.8], [30, -9.5], [25.5, -1.8], [14.5, -2.4], [4, -4.2], [-5, -2.2], [-15, 1.4], [-25, 9], [-44, 20], [-90, 40], [-190, 92]],
};
function cablePath(knots, cutAt) {
  const out = [];
  for (let i = 0; i < knots.length - 1; i++) {
    const p = k => knots[clamp(k, 0, knots.length - 1)], a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2), n = 16;
    for (let k = 0; k < n; k++) {
      const t = k / n, f = q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
      const x = f(0) + cpuNoise(i * 3 + t * 3, 7) * .7, z = f(1) + cpuNoise(i * 3 + t * 3, 19) * .7; out.push([x, FLOOR + seabed(x, z) + .16, z]);
    }
  }
  // The cut end lifts off the mud, towards its other half.
  const end = cutAt ? out : out.reverse(), n = end.length; for (let k = 0; k < 7; k++) end[n - 1 - k][1] += .95 * Math.pow(1 - k / 7, 2);
  return cutAt ? end : end.reverse();
}
