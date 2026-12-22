'use strict';
/* Everything that lives inside the mold: its shape, the roads, the towns, the traffic,
   the light the traffic gives off, and the elastic body that carries all of it.
   Units: 1 = about 100 m of highway, or about 12 cm of dessert. */

const LO = [-1.2, 0, -1.2], HI = [1.2, 1.02, 1.2];
const EXT = [HI[0] - LO[0], HI[1] - LO[1], HI[2] - LO[2]];
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---- the mold (same function as jelly() in shaders.js) ---- */
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
function quat2(x, z, a, R, n, amp) {
  const qx = Math.sqrt(x * x + 6e-4) - a, qz = Math.sqrt(z * z + 6e-4) - a;
  const th = Math.atan2(qz, qx) - Math.PI / 4;
  return smin(Math.hypot(qx, qz) - R - amp * Math.cos(n * th), Math.hypot(x, z) - a, 0.08);
}
function tier(d2, y, top, r) {
  const wx = d2 + r, wy = y - top + r;
  return Math.min(Math.max(wx, wy), 0) + Math.hypot(Math.max(wx, 0), Math.max(wy, 0)) - r;
}
function jelly(x, y, z) {
  const t1 = tier(quat2(x, z, 0.5, 0.60 - 0.09 * y, 16, 0.011), y, 0.35, 0.075);
  const rx = (x + z) * Math.SQRT1_2, rz = (z - x) * Math.SQRT1_2;
  const t2 = tier(quat2(rx, rz, 0.3, 0.335 - 0.115 * (y - 0.35), 12, 0.009), y, 0.61, 0.06);
  const r = Math.hypot(x, z);
  const t3 = tier(r - 0.37 + 0.133 * (y - 0.6) - 0.011 * Math.cos(12 * Math.atan2(z, x)), y + 0.35 * r * r, 0.94, 0.12);
  return Math.max(smin(smin(t1, t2, 0.045), t3, 0.045), -y);
}

/* ---- roads ---- */
function quatrefoil(c, r, yLow, yHigh, rot) {
  // One closed road: straight on, loop ramp right through 270 degrees, four times over. You end where you began.
  const o = c - r, pts = [];
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const push = (x, y, z) => pts.push([x * cs - z * sn, y, x * sn + z * cs]);
  for (let k = 0; k < 4; k++) {
    // local frame: travelling +x at z=+o, loop centre (c, c), leaving towards -z. Each quarter turns the frame by -90 deg.
    const a = -k * Math.PI / 2, ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a));
    const y0 = k % 2 ? yHigh : yLow, y1 = k % 2 ? yLow : yHigh;
    const put = (x, y, z) => push(x * ca - z * sa, y, x * sa + z * ca);
    for (let i = 0; i < 40; i++) put(mix(-c, c, i / 40), y0, o);
    for (let i = 0; i < 90; i++) {
      const t = i / 90, th = -Math.PI / 2 + t * 1.5 * Math.PI;
      put(c + r * Math.cos(th), mix(y0, y1, smooth(0.04, 0.96, t)), c + r * Math.sin(th));
    }
  }
  return pts;
}

function cloverRing(inset) {
  const pts = [];
  for (let i = 0; i < 720; i++) {
    const th = -i / 720 * TAU, dx = Math.cos(th), dz = Math.sin(th);
    let t = 1.3;
    for (let k = 0; k < 60; k++) t -= quat2(dx * t, dz * t, 0.5, 0.60, 1, 0) + inset;
    pts.push([dx * t, 0, dz * t]);
  }
  for (let pass = 0; pass < 60; pass++) {
    const src = pts.map(p => p.slice());
    pts.forEach((p, i) => { const a = src[(i + 719) % 720], b = src[(i + 1) % 720]; p[0] = (a[0] + b[0] + 2 * p[0]) / 4; p[2] = (a[2] + b[2] + 2 * p[2]) / 4; });
  }
  pts.forEach(p => { p[1] = 0.078 + 0.055 * (1 + Math.cos(4 * Math.atan2(p[2], p[0]))); });
  return pts;
}

function trefoil() {
  const pts = [];
  for (let i = 0; i < 600; i++) {
    const t = i / 600 * TAU, R = 0.185 + 0.085 * Math.cos(3 * t);
    pts.push([R * Math.cos(2 * t), 0.755 + 0.07 * Math.sin(3 * t), R * Math.sin(2 * t)]);
  }
  return pts;
}

function resample(pts, step) {
  const n = pts.length, cum = [0];
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
  const L = cum[n], m = Math.round(L / step), out = [];
  let j = 0;
  for (let i = 0; i < m; i++) {
    const s = i / m * L;
    while (cum[j + 1] < s) j++;
    const a = pts[j], b = pts[(j + 1) % n], f = (s - cum[j]) / (cum[j + 1] - cum[j]);
    out.push([mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]);
  }
  return { pts: out, len: L };
}

const ROADS = [
  { name: 'Route 41', pts: quatrefoil(0.5, 0.44, 0.08, 0.182, 0), hw: 0.036, lanes: [-0.0165, 0.0165], step: 0.036, v: 0.20, share: 1 },
  { name: 'the Beltway', pts: cloverRing(0.074), hw: 0.036, lanes: [-0.0165, 0.0165], step: 0.034, v: 0.23, share: 0.9 },
  { name: 'the Upper Deck', pts: quatrefoil(0.3, 0.252, 0.415, 0.502, Math.PI / 4), hw: 0.034, lanes: [-0.0155, 0.0155], step: 0.026, v: 0.16, share: 0.8 },
  { name: 'the Trefoil', pts: trefoil(), hw: 0.021, lanes: [0], step: 0.022, v: 0.14, share: 0.7 },
];
const SEG_ROW = 1024;
let segCount = 0;
const segData = new Float32Array(SEG_ROW * 2 * 4);
ROADS.forEach((R, id) => {
  const { pts, len } = resample(R.pts, R.step);
  R.P = pts; R.len = len; R.ds = len / pts.length; R.first = segCount;
  for (let i = 0; i <= pts.length; i++) {
    const p = pts[i % pts.length], q = pts[(i + 1) % pts.length];
    segData.set([p[0], p[1], p[2], i * R.ds], segCount * 4);
    // w of row 1: half width, negative on the closing duplicate so the bake knows not to bridge two roads
    segData.set([q[0] - p[0], q[1] - p[1], q[2] - p[2], i === pts.length ? -1 : R.hw], (SEG_ROW + segCount) * 4);
    segCount++;
  }
});

function roadAt(R, s, out) {
  const n = R.P.length;
  let f = s / R.ds; let i = Math.floor(f); f -= i; i = ((i % n) + n) % n;
  const p0 = R.P[(i + n - 1) % n], p1 = R.P[i], p2 = R.P[(i + 1) % n], p3 = R.P[(i + 2) % n];
  // Position on the chord (what the shader draws), heading from blended tangents so cars don't twitch at joints.
  for (let k = 0; k < 3; k++) {
    out[k] = p1[k] + (p2[k] - p1[k]) * f;
    out[3 + k] = mix(p2[k] - p0[k], p3[k] - p1[k], f);
  }
  const l = Math.hypot(out[3], out[4], out[5]);
  out[3] /= l; out[4] /= l; out[5] /= l;
  return out;
}

function roadClearance(x, z, yMax) {
  let d = 9;
  for (const R of ROADS) for (const p of R.P) if (p[1] < yMax) d = Math.min(d, Math.hypot(p[0] - x, p[2] - z) - R.hw);
  return d;
}

/* ---- the towns ---- */
const T = { TREE: 0, PINE: 1, HOUSE: 2, CHURCH: 3, MOTEL: 4, SIGN: 5, LAMP: 6, SCREEN: 7, POOL: 8, PILLAR: 9, SLICE: 10, TOWER: 11, STAND: 12 };
const GROUND = 0.024;
const objects = [], parked = [], staticLights = [];
(function furnish() {
  const R = rng(4111961);
  const put = (type, x, y, z, rot, scale, color, seed = R()) => { objects.push({ type, x, y, z, rot, scale, color, seed }); };
  const light = (x, y, z, r, g, b) => staticLights.push([x, y, z, r, g, b]);
  const taken = [];
  const free = (x, z, r) => taken.every(t => Math.hypot(t[0] - x, t[1] - z) > t[2] + r);
  const claim = (x, z, r) => taken.push([x, z, r]);
  const G = GROUND;

  // South-east loop: the quince orchard and the cottage nobody has got out of since 1956.
  {
    const cx = 0.5, cz = 0.5;
    put(T.HOUSE, cx - 0.02, G, cz - 0.02, 0.5, 0.05, [0.93, 0.88, 0.74], 0.31); claim(cx - 0.02, cz - 0.02, 0.085);
    light(cx + 0.03, G + 0.05, cz + 0.05, 1.1, 0.62, 0.22);
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      const x = cx + i * 0.078 + (j & 1) * 0.02, z = cz + j * 0.072;
      if (Math.hypot(x - cx, z - cz) > 0.335 || !free(x, z, 0.03)) continue;
      put(T.TREE, x + (R() - 0.5) * 0.012, G, z + (R() - 0.5) * 0.012, R() * TAU, 0.029 + R() * 0.008, [0.36, 0.50, 0.16], 0.6 + R() * 0.4);
    }
  }
  // South-west loop: the drive-in.
  {
    const cx = -0.5, cz = 0.5;
    put(T.SCREEN, cx - 0.22, G, cz - 0.08, 0.35, 0.105, [0.9, 0.9, 0.88], 0.5); claim(cx - 0.22, cz - 0.08, 0.13);
    put(T.STAND, cx + 0.13, G, cz + 0.05, 0.35, 0.04, [0.86, 0.36, 0.26], 0.2); claim(cx + 0.13, cz + 0.05, 0.06);
    light(cx + 0.13, G + 0.05, cz + 0.05, 1.3, 0.7, 0.3);
    const c = Math.cos(0.35), s = Math.sin(0.35);
    for (let row = 0; row < 4; row++) for (let k = -3; k <= 3; k++) {
      const u = 0.17 + row * 0.075, v = k * 0.052 * (1 + row * 0.06), bow = v * v * 0.5;
      const lx = u - bow, x = cx - 0.22 + lx * c - v * s, z = cz - 0.08 + lx * s + v * c;
      if (Math.hypot(x - cx, z - cz) > 0.35 || Math.hypot(x - cx - 0.13, z - cz - 0.05) < 0.075 || R() < 0.22) continue;
      parked.push([x, z, 0.35 + Math.PI + v * 0.6]); claim(x, z, 0.03);
    }
  }
  // North-east loop: the motel, with a pool, no vacancies.
  {
    const cx = 0.5, cz = -0.5;
    put(T.MOTEL, cx + 0.02, G, cz - 0.14, 0, 0.062, [0.55, 0.80, 0.76], 0.4); claim(cx - 0.09, cz - 0.14, 0.08); claim(cx + 0.02, cz - 0.14, 0.08); claim(cx + 0.13, cz - 0.14, 0.08);
    put(T.MOTEL, cx + 0.21, G, cz + 0.03, Math.PI / 2, 0.05, [0.55, 0.80, 0.76], 0.7); claim(cx + 0.21, cz - 0.03, 0.06); claim(cx + 0.21, cz + 0.08, 0.06);
    put(T.POOL, cx + 0.04, G, cz + 0.02, 0, 0.06, [0.2, 0.75, 0.8], 0.4); claim(cx + 0.04, cz + 0.02, 0.09);
    put(T.SIGN, cx - 0.14, G, cz + 0.12, -0.5, 0.05, [0.95, 0.35, 0.3], 0.5); claim(cx - 0.14, cz + 0.12, 0.05);
    light(cx + 0.04, G + 0.03, cz + 0.02, 0.15, 1.5, 1.6); light(cx - 0.14, G + 0.14, cz + 0.12, 2.2, 0.35, 0.45);
    light(cx - 0.04, G + 0.05, cz - 0.06, 0.8, 0.5, 0.25); light(cx + 0.1, G + 0.05, cz - 0.06, 0.8, 0.5, 0.25);
    for (let k = 0; k < 6; k++) { parked.push([cx - 0.1 + k * 0.045, cz - 0.075, Math.PI / 2 + 0.25]); claim(cx - 0.1 + k * 0.045, cz - 0.075, 0.03); }
  }
  // North-west loop: a church, a water tower, a dead-end street.
  {
    const cx = -0.5, cz = -0.5;
    put(T.CHURCH, cx + 0.05, G, cz - 0.05, 0.6, 0.058, [0.95, 0.94, 0.90], 0.5); claim(cx + 0.05, cz - 0.05, 0.1);
    light(cx + 0.09, G + 0.05, cz + 0.02, 0.8, 0.5, 0.2);
    put(T.TOWER, cx - 0.22, G, cz - 0.12, 0, 0.07, [0.80, 0.86, 0.84], 0.5); claim(cx - 0.22, cz - 0.12, 0.07);
    const walls = [[0.86, 0.48, 0.36], [0.62, 0.78, 0.74], [0.94, 0.82, 0.48], [0.90, 0.88, 0.82], [0.72, 0.42, 0.42]];
    [[-0.19, 0.06, 0.4], [-0.07, 0.17, 0.9], [0.09, 0.2, 1.4], [0.22, 0.1, 2.0], [0.2, -0.16, 2.7]].forEach(([x, z, a], i) => {
      put(T.HOUSE, cx + x, G, cz + z, a, 0.038, walls[i], R()); claim(cx + x, cz + z, 0.065); light(cx + x * 0.8, G + 0.04, cz + z * 0.8, 0.7, 0.4, 0.15);
    });
  }
  // Whatever the bulldozers missed.
  for (let k = 0; k < 2600 && objects.length < 170; k++) {
    const x = (R() - 0.5) * 2.2, z = (R() - 0.5) * 2.2;
    if (quat2(x, z, 0.5, 0.60, 1, 0) > -0.05 || !free(x, z, 0.032) || roadClearance(x, z, 0.24) < 0.03) continue;
    const pine = (x > 0 && z < 0) || R() < 0.25;
    put(pine ? T.PINE : T.TREE, x, G, z, R() * TAU, pine ? 0.03 + R() * 0.014 : 0.026 + R() * 0.012, pine ? [0.13, 0.33, 0.20] : [0.25 + R() * 0.12, 0.42, 0.14], R() * 0.5);
    claim(x, z, 0.03);
  }
  // Street lamps and pillars along the two ground-level roads.
  const o = new Float32Array(6);
  for (const Rd of ROADS) {
    const gap = Rd === ROADS[3] ? 0.3 : 0.235, n = Math.round(Rd.len / gap);
    for (let i = 0; i < n; i++) {
      roadAt(Rd, (i + 0.5) * Rd.len / n, o);
      const side = i & 1 ? 1 : -1, l = Math.hypot(o[3], o[5]), sx = -o[5] / l * side, sz = o[3] / l * side;
      const x = o[0] + sx * (Rd.hw + 0.002), z = o[2] + sz * (Rd.hw + 0.002);
      if (roadBlocked(x, o[1] + 0.03, z, Rd, i)) continue;
      put(T.LAMP, x, o[1], z, Math.atan2(-sz, -sx), 0.052, [0.3, 0.36, 0.36], 0.5);
      light(x - sx * 0.018, o[1] + 0.045, z - sz * 0.018, 0.40, 0.25, 0.09);
    }
  }
  for (const Rd of ROADS.slice(0, 2)) {
    const n = Math.round(Rd.len / 0.2);
    for (let i = 0; i < n; i++) {
      roadAt(Rd, i * Rd.len / n, o);
      if (o[1] < 0.075 || roadClearanceBelow(o[0], o[2], o[1] - 0.05) < 0.02) continue;
      put(T.PILLAR, o[0], G - 0.01, o[2], Math.atan2(o[5], o[3]), o[1] - G + 0.006, [0.72, 0.70, 0.66], 0.5);
    }
  }
  // Fruit, suspended.
  [[0.98, 0.52, 0.235, 0.075, 0.15], [-0.62, 0.98, 0.225, 0.07, 0.6], [-0.97, -0.45, 0.24, 0.07, 0.85], [0.45, -0.96, 0.23, 0.075, 0.35]].forEach(([x, z, y, r, seed]) => { put(T.SLICE, x * 0.93, y + 0.02, z * 0.93, Math.atan2(z, x), r, [0.98, 0.80, 0.38], seed); });

  function roadBlocked(x, y, z, self) {
    for (const q of ROADS) for (const p of q.P) {
      const h = Math.hypot(p[0] - x, p[2] - z) - q.hw;
      if (h < 0.004 && p[1] - y > -0.035 && p[1] - y < 0.04 && !(q === self && h > -0.004)) return true;
    }
    return false;
  }
  function roadClearanceBelow(x, z, y) {
    let d = 9;
    for (const q of ROADS) for (const p of q.P) if (p[1] < y) d = Math.min(d, Math.hypot(p[0] - x, p[2] - z) - q.hw);
    return d;
  }
})();

const OBJ_ROW = 512;
const objData = new Float32Array(OBJ_ROW * 3 * 4);
objects.forEach((o, i) => {
  objData.set([o.x, o.y, o.z, o.type], i * 4);
  objData.set([Math.cos(o.rot), Math.sin(o.rot), o.scale, o.seed], (OBJ_ROW + i) * 4);
  objData.set([...o.color, 0], (OBJ_ROW * 2 + i) * 4);
});

/* ---- traffic ----
   Intelligent Driver Model, one queue per lane. Nobody is told to make a jam. Short headways and
   the odd nodding driver are enough, and the jam then travels backwards on its own. */
const CAR_LEN = 0.046, CAR_MAX = 512;
const PAINT = [[0.95, 0.93, 0.86], [0.36, 0.72, 0.70], [0.90, 0.36, 0.26], [0.97, 0.80, 0.38], [0.10, 0.10, 0.12], [0.66, 0.84, 0.72], [0.52, 0.68, 0.84], [0.46, 0.10, 0.13], [0.96, 0.62, 0.55]];

class Traffic {
  constructor() {
    this.r = rng(1741);
    this.lanes = [];
    ROADS.forEach((road, ri) => road.lanes.forEach((off, li) => this.lanes.push({ road, ri, off, len: road.len, cars: [], v0: road.v * (li ? 0.92 : 1.05) })));
    this.data = new Float32Array(CAR_MAX * 3 * 4);
    this.count = 0;
    this.time = 0;
    this.frame = new Float32Array(6);
  }
  target(lane, density) { return Math.round(lane.len / 0.135 * density * lane.road.share); }
  make(lane, s, scale) {
    return { lane, s, v: lane.v0 * 0.6, a: 0, scale, dying: false, paint: Math.floor(this.r() * PAINT.length), nap: 0, scare: 0, brake: 0, temper: 0.85 + this.r() * 0.3, pos: [0, 0, 0], dir: [1, 0, 0] };
  }
  fill(density) {
    for (const L of this.lanes) {
      const n = this.target(L, density);
      L.cars = [];
      for (let i = 0; i < n; i++) L.cars.push(this.make(L, (i + this.r() * 0.35) * L.len / n, 1));
    }
  }
  step(dt, density, drowsy) {
    this.time += dt;
    for (const L of this.lanes) {
      const cars = L.cars, want = this.target(L, density);
      if (cars.length < want && this.r() < dt * 3) {
        let best = -1, gap = 0.13;
        for (let i = 0; i < cars.length; i++) { const g = ((cars[(i + 1) % cars.length].s - cars[i].s) % L.len + L.len) % L.len || L.len; if (g > gap) { gap = g; best = i; } }
        if (!cars.length) cars.push(this.make(L, this.r() * L.len, 0));
        else if (best >= 0) { const s = (cars[best].s + gap / 2) % L.len; const c = this.make(L, s, 0); c.v = cars[best].v; cars.splice(best + 1, 0, c); }
      } else if (cars.length > want && this.r() < dt * 3) {
        const c = cars[Math.floor(this.r() * cars.length)];
        if (c !== this.rider) c.dying = true;
      }
      const n = cars.length;
      for (let i = 0; i < n; i++) {
        const c = cars[i], lead = cars[(i + 1) % n];
        let gap = n > 1 ? ((lead.s - c.s) % L.len + L.len) % L.len - CAR_LEN : 9;
        let v0 = L.v0 * c.temper * (1 - 0.35 * drowsy);
        if (c.nap > 0) { c.nap -= dt; v0 *= 0.12; }
        else if (this.r() < dt * (0.004 + 0.02 * drowsy)) c.nap = 0.8 + this.r() * 2.2;
        if (c.scare > 0) { c.scare -= dt; v0 *= 0.05; }
        const T0 = 0.32, a = 0.16, b = 0.34, s0 = 0.014;
        const dv = c.v - (n > 1 ? lead.v : c.v);
        const sStar = s0 + Math.max(0, c.v * T0 + c.v * dv / (2 * Math.sqrt(a * b)));
        gap = Math.max(gap, 0.002);
        c.a = clamp(a * (1 - Math.pow(c.v / v0, 4) - (sStar / gap) ** 2), -1.2, a);
        c.brake += ((c.a < -0.06 || c.v < 0.01 ? 1 : 0) - c.brake) * Math.min(1, dt * 9);
      }
      for (let i = 0; i < n; i++) {
        const c = cars[i];
        c.v = Math.max(0, c.v + c.a * dt);
        c.s += c.v * dt;
        if (c.s >= L.len) c.s -= L.len;
        c.scale = clamp(c.scale + (c.dying ? -1.5 : 1.5) * dt, 0, 1);
      }
      for (let i = n - 1; i >= 0; i--) if (cars[i].dying && cars[i].scale <= 0) cars.splice(i, 1);
    }
  }
  place(c) {
    const f = roadAt(c.lane.road, c.s, this.frame), l = Math.hypot(f[3], f[5]);
    c.pos[0] = f[0] - f[5] / l * c.lane.off; c.pos[1] = f[1] + 0.0062; c.pos[2] = f[2] + f[3] / l * c.lane.off;
    c.dir[0] = f[3]; c.dir[1] = f[4]; c.dir[2] = f[5];
  }
  /* Writes car rows and hands every live car to visit(index, car). */
  pack(visit) {
    const D = this.data; let n = 0;
    const row = (p, d, scale, paint, brake, head) => {
      const i = n * 4;
      D[i] = p[0]; D[i + 1] = p[1]; D[i + 2] = p[2]; D[i + 3] = scale;
      const j = (CAR_MAX + n) * 4; D[j] = d[0]; D[j + 1] = d[1]; D[j + 2] = d[2]; D[j + 3] = paint;
      const k = (CAR_MAX * 2 + n) * 4; D[k] = brake; D[k + 1] = head; D[k + 2] = 0; D[k + 3] = 0;
    };
    n = 1; // index 0 means "no car" in the grid
    for (const L of this.lanes) for (const c of L.cars) {
      if (n >= CAR_MAX) break;
      this.place(c); c.index = n;
      row(c.pos, c.dir, c.scale, c.paint, c.brake, 1);
      visit(n, c.pos, c.dir, c.scale, c.brake, 1);
      n++;
    }
    parked.forEach(([x, z, a], i) => {
      if (n >= CAR_MAX) return;
      const p = [x, GROUND + 0.001, z], d = [Math.cos(a), 0, Math.sin(a)];
      row(p, d, 1, i * 7 % PAINT.length, 0, 0); visit(n, p, d, 1, 0, 0); n++;
    });
    this.count = n;
  }
}

/* ---- which cars are near which cell, for the ray marcher ---- */
const CELLS = [64, 26, 64];
class CarGrid {
  constructor() {
    this.data = new Uint16Array(CELLS[0] * CELLS[1] * CELLS[2] * 4);
    this.touched = [];
    this.cs = [EXT[0] / CELLS[0], EXT[1] / CELLS[1], EXT[2] / CELLS[2]];
  }
  clear() { for (const i of this.touched) { this.data[i] = this.data[i + 1] = this.data[i + 2] = this.data[i + 3] = 0; } this.touched.length = 0; }
  add(n, p, d) {
    const m = 0.012, hl = 0.024, hw = 0.011, cs = this.cs;
    const ex = Math.abs(d[0]) * hl + Math.abs(d[2]) * hw + m, ez = Math.abs(d[2]) * hl + Math.abs(d[0]) * hw + m;
    const x0 = clamp(Math.floor((p[0] - ex - LO[0]) / cs[0]), 0, CELLS[0] - 1), x1 = clamp(Math.floor((p[0] + ex - LO[0]) / cs[0]), 0, CELLS[0] - 1);
    const y0 = clamp(Math.floor((p[1] - m) / cs[1]), 0, CELLS[1] - 1), y1 = clamp(Math.floor((p[1] + 0.02 + m) / cs[1]), 0, CELLS[1] - 1);
    const z0 = clamp(Math.floor((p[2] - ez - LO[2]) / cs[2]), 0, CELLS[2] - 1), z1 = clamp(Math.floor((p[2] + ez - LO[2]) / cs[2]), 0, CELLS[2] - 1);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = ((z * CELLS[1] + y) * CELLS[0] + x) * 4, D = this.data;
      if (!D[i]) { D[i] = n; this.touched.push(i); } else if (!D[i + 1]) D[i + 1] = n; else if (!D[i + 2]) D[i + 2] = n; else if (!D[i + 3]) D[i + 3] = n;
    }
  }
}

/* ---- light in the jelly: a coarse volume every lamp is splatted into ---- */
const LV = [64, 28, 64];
class LightVolume {
  constructor() {
    const n = LV[0] * LV[1] * LV[2] * 4;
    this.base = new Float32Array(n); this.data = new Float32Array(n); this.bytes = new Uint8Array(n);
    this.cs = [EXT[0] / LV[0], EXT[1] / LV[1], EXT[2] / LV[2]];
    for (const l of staticLights) this.splat(this.base, l[0], l[1], l[2], l[3], l[4], l[5], l[4] < 0.3 ? 0.085 : 0.16);
  }
  begin(night) { const a = this.data, b = this.base; for (let i = 0; i < a.length; i++) a[i] = b[i] * night; }
  /* Square-root encoded so 8 bits are enough; the shader squares it back. */
  encode() { const a = this.data, o = this.bytes; for (let i = 0; i < a.length; i += 4) { o[i] = Math.sqrt(a[i] * 0.25) * 255; o[i + 1] = Math.sqrt(a[i + 1] * 0.25) * 255; o[i + 2] = Math.sqrt(a[i + 2] * 0.25) * 255; } return o; }
  splat(A, x, y, z, r, g, b, R) {
    const cs = this.cs;
    const fx = (x - LO[0]) / cs[0] - 0.5, fy = (y - LO[1]) / cs[1] - 0.5, fz = (z - LO[2]) / cs[2] - 0.5;
    const nx = R / cs[0], ny = R / cs[1], nz = R / cs[2];
    const x0 = Math.max(0, Math.ceil(fx - nx)), x1 = Math.min(LV[0] - 1, Math.floor(fx + nx));
    const y0 = Math.max(0, Math.ceil(fy - ny)), y1 = Math.min(LV[1] - 1, Math.floor(fy + ny));
    const z0 = Math.max(0, Math.ceil(fz - nz)), z1 = Math.min(LV[2] - 1, Math.floor(fz + nz));
    for (let k = z0; k <= z1; k++) { const dz = (k - fz) / nz;
      for (let j = y0; j <= y1; j++) { const dy = (j - fy) / ny, e = dz * dz + dy * dy; if (e >= 1) continue;
        let o = ((k * LV[1] + j) * LV[0] + x0) * 4;
        for (let i = x0; i <= x1; i++, o += 4) { const dx = (i - fx) / nx, w0 = 1 - e - dx * dx; if (w0 <= 0) continue; const w = w0 * w0 * w0; A[o] += r * w; A[o + 1] += g * w; A[o + 2] += b * w; }
      } }
  }
}

/* ---- the wobble ----
   A coarse lattice of displacements obeying the elastic wave equation, stuck to the plate at the
   bottom and free everywhere else. Tapping it sends real shear waves through the whole town. */
const SB = [19, 11, 19];
class SoftBody {
  constructor() {
    const [nx, ny, nz] = SB, n = nx * ny * nz;
    this.u = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.f = new Float32Array(n * 3);
    this.out = new Float32Array(n * 4);
    this.inside = new Uint8Array(n);
    this.pos = new Float32Array(n * 3);
    this.h = [EXT[0] / (nx - 1), EXT[1] / (ny - 1), EXT[2] / (nz - 1)];
    this.list = []; this.shell = [];
    for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let x = 0; x < nx; x++, i++) {
      const p = [LO[0] + x * this.h[0], LO[1] + j * this.h[1], LO[2] + k * this.h[2]];
      this.pos.set(p, i * 3);
      if (jelly(p[0], Math.max(p[1], 0.01), p[2]) < 0.045) { this.inside[i] = 1; if (j > 0) this.list.push(i); }
    }
    const nb = this.nb = new Int32Array(n * 6).fill(-1);
    const all = new Int32Array(n * 6).fill(-1);
    for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let x = 0; x < nx; x++, i++) {
      const c = [x > 0 ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, j > 0 ? i - nx : -1, j < ny - 1 ? i + nx : -1, k > 0 ? i - nx * ny : -1, k < nz - 1 ? i + nx * ny : -1];
      c.forEach((m, q) => { if (m < 0) return; all[i * 6 + q] = m; if (this.inside[m]) nb[i * 6 + q] = m; });
      if (!this.inside[i]) this.shell.push(i);
    }
    this.all = all;
    this.w = [1 / this.h[0] ** 2, 1 / this.h[0] ** 2, 1 / this.h[1] ** 2, 1 / this.h[1] ** 2, 1 / this.h[2] ** 2, 1 / this.h[2] ** 2];
    this.energy = 0; this.max = 0; this.sway = [0, 0, 0];
    this.grab = null;
  }
  poke(p, dir, power, radius) {
    for (const i of this.list) {
      const dx = this.pos[i * 3] - p[0], dy = this.pos[i * 3 + 1] - p[1], dz = this.pos[i * 3 + 2] - p[2];
      const g = Math.exp(-(dx * dx + dy * dy + dz * dz) / (radius * radius)) * power;
      this.v[i * 3] += dir[0] * g; this.v[i * 3 + 1] += dir[1] * g; this.v[i * 3 + 2] += dir[2] * g;
    }
  }
  step(dt) {
    const { u, v, f, nb, w, list } = this, c2 = 30, visc = 0.085, drag = 0.42;
    const subs = 5, h = Math.min(dt, 1 / 30) / subs;
    for (let s = 0; s < subs; s++) {
      for (const i of list) {
        let fx = 0, fy = 0, fz = 0; const a = i * 3;
        for (let q = 0; q < 6; q++) {
          const m = nb[i * 6 + q]; if (m < 0) continue;
          const b = m * 3, k = w[q];
          fx += k * (c2 * (u[b] - u[a]) + visc * (v[b] - v[a]));
          fy += k * (c2 * (u[b + 1] - u[a + 1]) + visc * (v[b + 1] - v[a + 1]));
          fz += k * (c2 * (u[b + 2] - u[a + 2]) + visc * (v[b + 2] - v[a + 2]));
        }
        f[a] = fx; f[a + 1] = fy; f[a + 2] = fz;
      }
      const g = this.grab;
      if (g) for (const i of list) {
        const a = i * 3, dx = this.pos[a] - g.p[0], dy = this.pos[a + 1] - g.p[1], dz = this.pos[a + 2] - g.p[2];
        const m = Math.exp(-(dx * dx + dy * dy + dz * dz) / (g.r * g.r)) * g.k;
        for (let q = 0; q < 3; q++) f[a + q] += m * (g.to[q] - u[a + q]) - m * 0.03 * v[a + q];
      }
      const damp = Math.exp(-drag * h);
      for (const i of list) for (let q = i * 3; q < i * 3 + 3; q++) { v[q] = (v[q] + f[q] * h) * damp; u[q] += v[q] * h; }
    }
    // Carry the displacement a little way outside the body so interpolation at the skin is clean.
    for (let pass = 0; pass < 2; pass++) for (const i of this.shell) {
      let n = 0, x = 0, y = 0, z = 0;
      for (let q = 0; q < 6; q++) { const m = this.all[i * 6 + q]; if (m < 0) continue; const k = this.inside[m] ? 6 : 1; n += k; x += u[m * 3] * k; y += u[m * 3 + 1] * k; z += u[m * 3 + 2] * k; }
      u[i * 3] = x / n; u[i * 3 + 1] = i % (SB[0] * SB[1]) < SB[0] ? 0 : y / n; u[i * 3 + 2] = z / n;
    }
    let e = 0, max = 0, sx = 0, sy = 0, sz = 0;
    for (const i of list) {
      const a = i * 3;
      e += v[a] * v[a] + v[a + 1] * v[a + 1] + v[a + 2] * v[a + 2];
      max = Math.max(max, Math.abs(u[a]), Math.abs(u[a + 1]), Math.abs(u[a + 2]));
      sx += u[a]; sy += u[a + 1]; sz += u[a + 2];
    }
    const n = list.length;
    this.energy = e / n; this.max = max; this.sway[0] = sx / n; this.sway[1] = sy / n; this.sway[2] = sz / n;
    for (let i = 0, a = 0, b = 0; a < u.length; i++, a += 3, b += 4) { this.out[b] = u[a]; this.out[b + 1] = u[a + 1]; this.out[b + 2] = u[a + 2]; }
  }
  /* Displacement at a rest-space point. */
  at(p, out = [0, 0, 0]) {
    const [nx, ny] = SB, h = this.h;
    const fx = clamp((p[0] - LO[0]) / h[0], 0, SB[0] - 1.001), fy = clamp((p[1] - LO[1]) / h[1], 0, SB[1] - 1.001), fz = clamp((p[2] - LO[2]) / h[2], 0, SB[2] - 1.001);
    const x = Math.floor(fx), y = Math.floor(fy), z = Math.floor(fz), a = fx - x, b = fy - y, c = fz - z;
    out[0] = out[1] = out[2] = 0;
    for (let k = 0; k < 8; k++) {
      const w = (k & 1 ? a : 1 - a) * (k & 2 ? b : 1 - b) * (k & 4 ? c : 1 - c);
      const i = ((z + (k >> 2 & 1)) * ny + y + (k >> 1 & 1)) * nx + x + (k & 1);
      out[0] += this.u[i * 3] * w; out[1] += this.u[i * 3 + 1] * w; out[2] += this.u[i * 3 + 2] * w;
    }
    return out;
  }
}
