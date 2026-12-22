// The smithy: tiny vector maths plus the mesh tools every iron part is made with.
(() => {
const V = BY.V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

// Column-major 4x4.
const M = BY.M = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
    return o;
  },
  persp(fov, asp, n, f) {
    const t = 1 / Math.tan(fov / 2);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
  },
  look(eye, at, up = [0, 1, 0]) {
    const z = V.norm(V.sub(eye, at)), x = V.norm(V.cross(up, z)), y = V.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1]);
  },
  // translate * rotate(yaw, pitch, roll) * scale
  trs(t, ry = 0, rx = 0, rz = 0, s = 1) {
    const [sx, sy, sz] = s.length ? s : [s, s, s];
    const cy = Math.cos(ry), ny = Math.sin(ry), cx = Math.cos(rx), nx = Math.sin(rx), cz = Math.cos(rz), nz = Math.sin(rz);
    return new Float32Array([
      (cy * cz + ny * nx * nz) * sx, cx * nz * sx, (-ny * cz + cy * nx * nz) * sx, 0,
      (-cy * nz + ny * nx * cz) * sy, cx * cz * sy, (ny * nz + cy * nx * cz) * sy, 0,
      ny * cx * sz, -nx * sz, cy * cx * sz, 0,
      t[0], t[1], t[2], 1,
    ]);
  },
  point(m, p) {
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [
      (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w,
      (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w,
      (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]) / w,
    ];
  },
};

// Materials understood by the iron shader.
BY.MAT = { BAR: 0, BODY: 1, CLOTH: 2, GLASS: 3, PIPE: 4, GOLD: 5, STONE: 6 };

const STRIDE = 12; // pos3 normal3 along,around material flow grow tint

BY.Mesh = class {
  constructor() { this.v = []; this.i = []; this.mat = 0; this.tint = 0; this.flow = p => p[1]; this.grow = p => p[1]; this.xf = null; }
  get n() { return this.v.length / STRIDE; }
  vert(p, n, along, around) {
    if (this.xf) { const q = this.xf(p); n = V.sub(this.xf(V.mad(p, n, 1e-3)), q); p = q; }
    n = V.norm(n);
    this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], along, around, this.mat, this.flow(p, along), this.grow(p, along), this.tint);
    return this.n - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }

  // A flat bar bent along pts [{p, n, w, t}]: n is the plane normal, w half width along n, t half thickness.
  bar(pts) {
    const N = pts.length;
    let along = 0, prev = null;
    for (let k = 0; k < N; k++) {
      const { p, n, w, t } = pts[k];
      const tan = V.norm(V.sub(pts[Math.min(N - 1, k + 1)].p, pts[Math.max(0, k - 1)].p));
      const s = V.norm(V.cross(n, tan)), m = V.cross(tan, s);
      if (k) along += V.len(V.sub(p, pts[k - 1].p));
      const at = (a, b) => V.mad(V.mad(p, m, a * w), s, b * t);
      const ms = V.mul(m, -1), ss = V.mul(s, -1);
      const r = [
        this.vert(at(1, -1), m, along, 0), this.vert(at(1, 1), m, along, 1),
        this.vert(at(1, 1), s, along, 0), this.vert(at(-1, 1), s, along, 1),
        this.vert(at(-1, 1), ms, along, 0), this.vert(at(-1, -1), ms, along, 1),
        this.vert(at(-1, -1), ss, along, 0), this.vert(at(1, -1), ss, along, 1),
      ];
      if (prev) for (let f = 0; f < 8; f += 2) this.quad(prev[f], r[f], r[f + 1], prev[f + 1]);
      if (k === 0) this.quad(r[0], r[2], r[4], r[6]);
      if (k === N - 1) this.quad(r[6], r[4], r[2], r[0]);
      prev = r;
    }
  }

  // Round tube; radius may vary, lobes(a, k01) scales the radius around the ring.
  tube(path, radius, seg = 10, lobes = null, ref = [0, 0, 1]) {
    const N = path.length, R = typeof radius === 'function' ? radius : () => radius;
    let along = 0, prev = null, u = ref;
    for (let k = 0; k < N; k++) {
      const tan = V.norm(V.sub(path[Math.min(N - 1, k + 1)], path[Math.max(0, k - 1)]));
      u = V.norm(V.mad(u, tan, -V.dot(u, tan)));
      const w = V.cross(tan, u), f = k / (N - 1);
      if (k) along += V.len(V.sub(path[k], path[k - 1]));
      const slope = (R(Math.min(1, f + .5 / N)) - R(Math.max(0, f - .5 / N))) / (V.len(V.sub(path[Math.min(N - 1, k + 1)], path[Math.max(0, k - 1)])) / 2 + 1e-5);
      const ring = [];
      for (let j = 0; j <= seg; j++) {
        const a = j / seg * Math.PI * 2, r = R(f) * (lobes ? lobes(a, f) : 1);
        const d = V.add(V.mul(u, Math.cos(a)), V.mul(w, Math.sin(a)));
        ring.push(this.vert(V.mad(path[k], d, r), V.mad(d, tan, -Math.max(-4, Math.min(4, slope))), along, j / seg));
      }
      if (prev) for (let j = 0; j < seg; j++) this.quad(prev[j], prev[j + 1], ring[j + 1], ring[j]);
      prev = ring;
    }
  }

  // Surface of revolution about y through c. profile: [[r, y], ...] bottom to top. Repeat a point for a crease.
  lathe(profile, seg = 24, c = [0, 0, 0], squash = 1, lobes = null) {
    let prev = null, along = 0;
    const P = profile;
    for (let k = 0; k < P.length; k++) {
      const [r, y] = P[k];
      let a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)];
      if (k && a[0] === r && a[1] === y) a = P[k];
      if (k < P.length - 1 && b[0] === r && b[1] === y) b = P[k];
      const dr = b[0] - a[0], dy = b[1] - a[1];
      if (k) along += Math.hypot(r - P[k - 1][0], y - P[k - 1][1]);
      const ring = [];
      for (let j = 0; j <= seg; j++) {
        const t = j / seg * Math.PI * 2, x = Math.cos(t), z = Math.sin(t), q = r * (lobes ? lobes(t, y) : 1);
        ring.push(this.vert([c[0] + x * q, c[1] + y, c[2] + z * q * squash], [x * dy, -dr, z * dy / squash], along, j / seg));
      }
      if (prev) for (let j = 0; j < seg; j++) this.quad(prev[j], ring[j], ring[j + 1], prev[j + 1]);
      prev = ring;
    }
  }
  ball(c, r, seg = 12, sy = 1) {
    const p = [];
    for (let i = 0; i <= seg / 2; i++) { const a = i / (seg / 2) * Math.PI - Math.PI / 2; p.push([Math.cos(a) * r, Math.sin(a) * r * sy]); }
    this.lathe(p, seg, c);
  }

  // Extrudes a 2D outline (fan-filled from its centroid, so keep it star-shaped-ish). map(x, y, z) places it.
  slab(outline, depth, map = (x, y, z) => [x, y, z]) {
    const n = outline.length;
    let cx = 0, cy = 0;
    for (const [x, y] of outline) { cx += x / n; cy += y / n; }
    let area = 0;
    for (let i = 0; i < n; i++) { const a = outline[i], b = outline[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) outline = outline.slice().reverse();
    for (const s of [1, -1]) {
      const z = s * depth, o = map(cx, cy, z), nn = V.sub(map(cx, cy, z + s * .01), o);
      const c = this.vert(o, nn, 0, 0), ids = outline.map(([x, y]) => this.vert(map(x, y, z), nn, y, x));
      for (let i = 0; i < n; i++) s > 0 ? this.tri(c, ids[i], ids[(i + 1) % n]) : this.tri(c, ids[(i + 1) % n], ids[i]);
    }
    for (let i = 0; i < n; i++) {
      const a = outline[i], b = outline[(i + 1) % n], e = [b[1] - a[1], a[0] - b[0]];
      const nn = V.sub(map(a[0] + e[0] * .1, a[1] + e[1] * .1, 0), map(a[0], a[1], 0));
      const q = [map(a[0], a[1], depth), map(a[0], a[1], -depth), map(b[0], b[1], -depth), map(b[0], b[1], depth)].map((p, k) => this.vert(p, nn, 0, k > 1 ? 1 : 0));
      this.quad(...q);
    }
  }

  // A forged leaf: centreline in a plane, creased down the middle, dished towards n.
  leaf(o, dir, n, len, width, curl) {
    const side = V.cross(n, dir), K = 12;
    let p = o, a = 0, prev = null;
    for (let k = 0; k <= K; k++) {
      const f = k / K, d = V.add(V.mul(dir, Math.cos(a)), V.mul(side, Math.sin(a))), s = V.cross(n, d);
      const w = width * Math.pow(Math.sin(Math.PI * Math.min(1, .10 + f * .9)), .8) * (1 + .22 * Math.sin(f * 21)) * (f < 1 ? 1 : 0);
      const lift = len * .10 * Math.sin(f * Math.PI);
      const mid = V.mad(p, n, lift + width * .35 * (1 - f));
      const L = V.mad(V.mad(p, s, w), n, lift), R = V.mad(V.mad(p, s, -w), n, lift);
      const nl = V.norm(V.add(V.mul(n, 1), V.mul(s, .55))), nr = V.norm(V.add(V.mul(n, 1), V.mul(s, -.55)));
      const r = [this.vert(L, nl, f * len, 0), this.vert(mid, nl, f * len, .5), this.vert(mid, nr, f * len, .5), this.vert(R, nr, f * len, 1)];
      if (prev) { this.quad(prev[0], prev[1], r[1], r[0]); this.quad(prev[2], prev[3], r[3], r[2]); }
      prev = r;
      p = V.mad(p, d, len / K);
      a += curl / K * (1 + 1.6 * f);
    }
  }

  upload(gl) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(this.i), gl.STATIC_DRAW);
    [3, 3, 2, 4].reduce((off, size, at) => {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, STRIDE * 4, off * 4);
      return off + size;
    }, 0);
    gl.bindVertexArray(null);
    const count = this.i.length;
    this.v = this.i = null;
    return { vao, count };
  }
};

// ---- scroll curves -------------------------------------------------------
// A scroll is a line whose curvature runs away at both ends, which is how a smith makes one:
// each end is wound tighter and tighter around the jig. turnsA/B are radians of winding,
// `s` true gives an S scroll, false a C scroll. Returns unit-ish [x, y] points and f in 0..1.
BY.scroll = ({ a = 9, b = 9, s = false, N = 84, eye = .045, bias = 0, flat = 0 } = {}) => {
  const L = 1 + eye, K = Math.log(L / (L - 1)), ca = a / K, cb = b / K;
  const pts = [];
  let x = 0, y = 0, th = 0;
  const half = [];
  for (const side of [-1, 1]) {
    x = 0; y = 0; th = side < 0 ? Math.PI : 0;
    const c = side < 0 ? ca : cb, len = side < 0 ? 1 + bias : 1 - bias, out = [];
    // step in log space so the eye is as smooth as the back
    const M = N * 3;
    let sPrev = 0;
    for (let k = 1; k <= M; k++) {
      const sN = L * (1 - Math.pow((L - 1) / L, k / M)), ds = (sN - sPrev) * len;
      const mid = (sN + sPrev) / 2, sign = (side < 0 ? -1 : 1) * (s && side < 0 ? -1 : 1) * 1;
      const ease = Math.min(1, flat ? mid / flat : 1) * (s ? Math.min(1, mid / .10) : 1);
      th += sign * c / (L - mid) * (sN - sPrev) * ease;
      x += Math.cos(th) * ds; y += Math.sin(th) * ds;
      sPrev = sN;
      if (k % 6 === 0) out.push([x, y]);
    }
    half.push(out);
  }
  const all = [...half[0].reverse(), [0, 0], ...half[1]];
  all.forEach((p, i) => pts.push([p[0], p[1], i / (all.length - 1)]));
  return pts;
};

// A shoot leaving `curve` at parameter f, winding up into its own eye. side is +1 or -1.
BY.shoot = (curve, f, len, side, turns = 9, away = .30, back = false) => {
  const i = Math.max(1, Math.min(curve.length - 2, Math.round(f * (curve.length - 1)))), a = curve[i - 1], b = curve[i + 1];
  let th = Math.atan2(b[1] - a[1], b[0] - a[0]) + (back ? Math.PI : 0) + side * away, x = curve[i][0], y = curve[i][1], prev = 0;
  const L = 1.05, c = turns / Math.log(L / (L - 1)), M = 120, out = [[x, y, .5]];
  for (let k = 1; k <= M; k++) {
    const s = L * (1 - Math.pow((L - 1) / L, k / M)), ds = s - prev;
    th += side * c / (L - (s + prev) / 2) * ds * Math.min(1, s / .25);
    x += Math.cos(th) * ds * len; y += Math.sin(th) * ds * len; prev = s;
    if (k % 3 === 0) out.push([x, y, .5 + k / M / 2]);
  }
  return out;
};

// Rotates by rot, then fits the curve into the box x0,y0,x1,y1 (stretching at most `give` off square).
BY.fit = (pts, [x0, y0, x1, y1], { rot = 0, flipX = false, flipY = false, give = 1.25 } = {}) => {
  const c = Math.cos(rot), s = Math.sin(rot);
  let q = pts.map(([x, y, f]) => [(x * c - y * s) * (flipX ? -1 : 1), (x * s + y * c) * (flipY ? -1 : 1), f]);
  let ax = 1e9, ay = 1e9, bx = -1e9, by = -1e9;
  for (const [x, y] of q) { ax = Math.min(ax, x); bx = Math.max(bx, x); ay = Math.min(ay, y); by = Math.max(by, y); }
  let kx = (x1 - x0) / (bx - ax), ky = (y1 - y0) / (by - ay);
  if (kx > ky * give) kx = ky * give; if (ky > kx * give) ky = kx * give;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, cx = (ax + bx) / 2, cy = (ay + by) / 2;
  return q.map(([x, y, f]) => [mx + (x - cx) * kx, my + (y - cy) * ky, f]);
};

// Forges a 2D curve onto a surface. place(x, y) -> { p, n }. Ends taper and finish in a snub.
BY.forge = (mesh, curve, place, w, t, { taper = .55, eyes = true } = {}) => {
  mesh.bar(curve.map(([x, y, f]) => {
    const k = 1 - taper * Math.pow(Math.abs(f * 2 - 1), 4), q = place(x, y);
    return { p: q.p, n: q.n, w: w * (.55 + .45 * k), t: t * k };
  }));
  if (eyes) for (const e of eyes === 'end' ? [curve[curve.length - 1]] : [curve[0], curve[curve.length - 1]]) {
    const { p, n } = place(e[0], e[1]);
    BY.stud(mesh, p, n, t * 1.9, w * 1.25);
  }
};

// Short domed cylinder along n, used for snubs, rivets and rosettes.
BY.stud = (mesh, p, n, r, h, seg = 10) => {
  const u = V.norm(Math.abs(n[1]) < .9 ? V.cross([0, 1, 0], n) : V.cross([1, 0, 0], n)), v = V.cross(n, u);
  const prof = [[0, -h], [r, -h * .8], [r, h * .7], [r * .6, h * 1.1], [0, h * 1.25]];
  let prev = null;
  prof.forEach(([rr, y], k) => {
    const ring = [];
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * Math.PI * 2, d = V.add(V.mul(u, Math.cos(a)), V.mul(v, Math.sin(a)));
      const nn = V.add(V.mul(d, k === 1 || k === 2 ? 1 : .45), V.mul(n, k < 2 ? -.4 : k === 2 ? .4 : 1));
      ring.push(mesh.vert(V.mad(V.mad(p, d, rr), n, y), nn, y, j / seg));
    }
    if (prev) for (let j = 0; j < seg; j++) mesh.quad(prev[j], prev[j + 1], ring[j + 1], ring[j]);
    prev = ring;
  });
};
})();
