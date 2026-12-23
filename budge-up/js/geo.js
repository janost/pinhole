// A small mesh builder. The page and workshop/bake.mjs both run it, so vertex order must never depend on anything random.
export const MAT = {
  trim: 0, wall: 1, boards: 2, rug: 3, blanket: 4, linen: 5, dark: 6, wood: 7, brass: 8, shade: 9, curtain: 10, pane: 11,
  picture: 12, books: 13, china: 14, iron: 15, leather: 16, leaf: 17, clay: 18, cloth: 19, mirror: 20, cut: 21, ink: 22,
  bulb: 23, water: 24, gold: 25, paper: 26, keys: 27, ceiling: 28, dial: 29, globe: 30, duck: 31, plate: 32, brick: 33,
  tile: 34, glass: 35, neon: 36, lead: 37, canvas: 38, stone: 39, sign: 40, void: 41, house: 42, slate: 43, skyline: 44,
};
const { sin, cos, PI, sqrt, abs, max, min, round, sign, pow } = Math;
export const TAU = PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export class Geo {
  // q: 2 full detail, 1 seen from across the street, 0 a smudge
  constructor(q = 2) {
    this.q = q; this.p = []; this.n = []; this.uv = []; this.mt = []; this.tg = []; this.ix = [];
    this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; this.stack = []; this.mat = 0; this.tag = 0;
    this.e = [9, .5, .13][q];
  }
  get count() { return this.p.length / 3; }
  seg(len, least = 1) { return max(this.q ? least : 1, round(len / this.e)); }
  round(n) { return this.q === 2 ? n : max(4, round(n / (this.q ? 2 : 4))); }
  use(mat) { this.mat = MAT[mat]; if (this.mat === undefined) throw Error('no material ' + mat); return this; }
  as(tag, f) { const t = this.tag; this.tag = tag; f(); this.tag = t; }
  at(x, y, z, f, ry = 0, rx = 0, rz = 0, s = 1) {
    const k = this.m; this.m = mul(this.m, place(x, y, z, ry, rx, rz, s)); f(); this.m = k; return this;
  }
  v(x, y, z, a, b, c, u = 0, w = 0) {
    const m = this.m, l = 1 / (sqrt(a * a + b * b + c * c) || 1), i = this.count;
    this.p.push(m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]);
    const nx = m[0] * a + m[1] * b + m[2] * c, ny = m[4] * a + m[5] * b + m[6] * c, nz = m[8] * a + m[9] * b + m[10] * c, k = 1 / (sqrt(nx * nx + ny * ny + nz * nz) || 1);
    this.n.push(nx * k, ny * k, nz * k); this.uv.push(u, w); this.mt.push(this.mat); this.tg.push(this.tag); return i;
  }
  tri(a, b, c) { this.ix.push(a, b, c); }
  // Surface f(u, v) → [x, y, z, s?, t?], u and v from 0 to 1. Faces the way dP/du × dP/dv points.
  grid(nu, nv, f, flip = false) {
    const b = this.count, h = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v);
      const u0 = max(0, u - h), u1 = min(1, u + h), v0 = max(0, v - h), v1 = min(1, v + h);
      let a = f(u0, v), c = f(u1, v), d = f(u, v0), e = f(u, v1);
      let ax = c[0] - a[0], ay = c[1] - a[1], az = c[2] - a[2], bx = e[0] - d[0], by = e[1] - d[1], bz = e[2] - d[2];
      if (ax * ax + ay * ay + az * az < 1e-14) { const w = v < .5 ? v + 4 * h : v - 4 * h; a = f(u0, w); c = f(u1, w); ax = c[0] - a[0]; ay = c[1] - a[1]; az = c[2] - a[2]; }
      if (bx * bx + by * by + bz * bz < 1e-14) { const w = u < .5 ? u + 4 * h : u - 4 * h; d = f(w, v0); e = f(w, v1); bx = e[0] - d[0]; by = e[1] - d[1]; bz = e[2] - d[2]; }
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const s = flip ? -1 : 1;
      this.v(p[0], p[1], p[2], nx * s, ny * s, nz * s, p[3] ?? u, p[4] ?? v);
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const o = b + j * w + i;
      if (flip) { this.tri(o, o + w, o + 1); this.tri(o + 1, o + w, o + w + 1); } else { this.tri(o, o + 1, o + w); this.tri(o + 1, o + w + 1, o + w); }
    }
  }
  // Flat rectangle: corner o, edges a and b, facing a × b. uv in metres unless given a scale.
  quad(o, a, b, na = 1, nb = 1, k = 1) {
    const la = Math.hypot(...a) * k, lb = Math.hypot(...b) * k;
    this.grid(na, nb, (u, v) => [o[0] + a[0] * u + b[0] * v, o[1] + a[1] * u + b[1] * v, o[2] + a[2] * u + b[2] * v, u * la, v * lb]);
  }
  // Box standing on y, centred on x and z, with softened edges.
  box(x, y, z, w, h, d, r = .012, faces = 'xXyYzZ') {
    const c = [x, y + h / 2, z], s = [w / 2, h / 2, d / 2]; r = min(r, s[0], s[1], s[2]);
    const soft = this.q === 2 && r > 0;
    for (const [k, ax] of [['x', 0], ['X', 0], ['y', 1], ['Y', 1], ['z', 2], ['Z', 2]]) {
      if (!faces.includes(k)) continue;
      const sg = k < 'a' ? 1 : -1, a = (ax + 1) % 3, b = (ax + 2) % 3;
      const line = l => { const n = this.seg(2 * l), o = []; if (soft) o.push(-l); for (let i = 0; i <= n; i++) o.push(lerp(-l + (soft ? r : 0), l - (soft ? r : 0), i / n)); if (soft) o.push(l); return o; };
      const A = line(s[a]), B = line(s[b]), base = this.count;
      for (let j = 0; j < B.length; j++) for (let i = 0; i < A.length; i++) {
        const n = [0, 0, 0], p = [0, 0, 0]; n[ax] = sg; p[ax] = sg * s[ax]; p[a] = A[i]; p[b] = B[j];
        if (soft) {
          const ea = i === 0 ? -1 : i === A.length - 1 ? 1 : 0, eb = j === 0 ? -1 : j === B.length - 1 ? 1 : 0;
          if (ea || eb) { n[a] = ea; n[b] = eb; const l = 1 / Math.hypot(...n); for (const q of [ax, a, b]) { n[q] *= l; if (n[q]) p[q] = Math.sign(n[q]) * (s[q] - r) + n[q] * r; } }
        }
        const uvs = ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[0], p[2]] : [p[0], p[1]];
        this.v(c[0] + p[0], c[1] + p[1], c[2] + p[2], n[0], n[1], n[2], uvs[0] + s[ax === 0 ? 2 : 0], uvs[1] + s[ax === 1 ? 2 : 1]);
      }
      const wd = A.length;
      for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < wd - 1; i++) {
        const o = base + j * wd + i;
        if (sg > 0) { this.tri(o, o + 1, o + wd); this.tri(o + 1, o + wd + 1, o + wd); } else { this.tri(o, o + wd, o + 1); this.tri(o + 1, o + wd, o + wd + 1); }
      }
    }
    return this;
  }
  // Turned on a lathe. profile: [[radius, y], …] from the bottom up. Sharp corners: repeat the point.
  lathe(x, y, z, profile, n = 20, sq = 0) {
    n = this.round(n); let P = profile; if (this.q < 2 && P.length > 4) P = P.filter((_, i) => i % (this.q ? 2 : 3) === 0 || i === P.length - 1);
    let len = 0; const L = P.map((p, i) => len += i ? Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0);
    let from = 0;
    const strip = (a, b) => { // rows a..b share normals
      const base = this.count, rows = b - a + 1;
      for (let j = a; j <= b; j++) {
        const q = P[max(a, j - 1)], t = P[min(b, j + 1)]; const dr = t[0] - q[0], dy = t[1] - q[1];
        for (let i = 0; i <= n; i++) { const w = -i / n * TAU, c = cos(w), s = sin(w); this.v(x + P[j][0] * c, y + P[j][1], z + P[j][0] * s, dy * c, -dr, dy * s, i / n * TAU * max(.02, P[j][0]), L[j]); }
      }
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < n; i++) { const o = base + j * (n + 1) + i, w = n + 1; this.tri(o, o + 1, o + w); this.tri(o + 1, o + w + 1, o + w); }
    };
    for (let j = 1; j < P.length; j++) if (P[j][0] === P[j - 1][0] && P[j][1] === P[j - 1][1]) { if (j - 1 > from) strip(from, j - 1); from = j; }
    strip(from, P.length - 1); return this;
  }
  ball(x, y, z, rx, ry = rx, rz = rx, n = 18, m = 12) {
    n = this.round(n); m = this.q === 2 ? m : max(3, m >> 1);
    this.grid(n, m, (u, v) => { const a = -u * TAU, b = (v - .5) * PI; return [x + rx * cos(b) * cos(a), y + ry * sin(b), z + rz * cos(b) * sin(a), u, v]; });
    return this;
  }
  // Pillow or cushion: a puffed-up rectangle lying flat.
  cushion(x, y, z, w, h, d, pinch = .16, n = 14) {
    n = this.q === 2 ? n : 5; const f = (s) => (u, v) => {
      const a = u * 2 - 1, b = v * 2 - 1, k = pow(max(0, (1 - a * a) * (1 - b * b)), .38), px = 1 - pinch * (1 - b * b) * abs(a) * abs(a) * .5, pz = 1 - pinch * (1 - a * a) * abs(b) * abs(b) * .5;
      return [x + a * w / 2 * px, y + h / 2 + s * k * h / 2, z + b * d / 2 * pz, u * w, v * d];
    };
    this.grid(n, n, f(1), true); this.grid(n, n, f(-1)); return this;
  }
  // Pipe along a list of points.
  tube(pts, r, n = 8, k = 1) {
    n = this.q === 2 ? n : this.q ? 4 : 3; let P = pts;
    if (k > 1 && this.q === 2) { P = []; for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < k; j++) P.push(catmull(pts, i, j / k)); P.push(pts.at(-1)); }
    let up = [0, 1, 0], len = 0; const base = this.count, R = typeof r === 'function' ? r : () => r;
    P.forEach((p, i) => {
      const a = P[max(0, i - 1)], b = P[min(P.length - 1, i + 1)], t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      let s = cross(t, up); if (Math.hypot(...s) < .05) s = cross(t, [1, 0, .01]); s = norm(s); const w = cross(s, t); up = w;
      if (i) len += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1], p[2] - P[i - 1][2]); const rr = R(i / (P.length - 1));
      for (let j = 0; j <= n; j++) { const q = j / n * TAU, c = cos(q), d = sin(q), nx = s[0] * c + w[0] * d, ny = s[1] * c + w[1] * d, nz = s[2] * c + w[2] * d; this.v(p[0] + nx * rr, p[1] + ny * rr, p[2] + nz * rr, nx, ny, nz, j / n * TAU * rr, len); }
    });
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < n; j++) { const o = base + i * (n + 1) + j, w = n + 1; this.tri(o, o + 1, o + w); this.tri(o + 1, o + w + 1, o + w); }
    return this;
  }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = 1 / (Math.hypot(...a) || 1); return [a[0] * l, a[1] * l, a[2] * l]; };
const catmull = (P, i, t) => { const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)]; return [0, 1, 2].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)); };
const mul = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o.push(a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0)); return o; };
const place = (x, y, z, ry, rx, rz, s) => {
  const [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s], a = cos(ry), b = sin(ry), c = cos(rx), d = sin(rx), e = cos(rz), f = sin(rz);
  // R = Ry · Rx · Rz
  return [(a * e + b * d * f) * sx, (-a * f + b * d * e) * sy, b * c * sz, x, c * f * sx, c * e * sy, -d * sz, y, (-b * e + a * d * f) * sx, (b * f + a * d * e) * sy, a * c * sz, z];
};
// Repeatable random numbers for the furniture.
export const dice = seed => { let s = seed * 2654435761 >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
