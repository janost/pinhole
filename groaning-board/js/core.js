'use strict';
// Math, random numbers and mesh building. Everything on the table is generated here at load, nothing is downloaded.

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const fract = x => x - Math.floor(x);
const TAU = Math.PI * 2;

function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.sign = () => f() < .5 ? -1 : 1;
  return f;
}

// Rigid frames are stored as {o, x, y, z} with an optional uniform scale s. They compose in double precision.
const F = {
  make: (o, x, y, z, s = 1) => ({ o, x, y, z, s }),
  id: () => ({ o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], s: 1 }),
  dir: (f, d) => [f.x[0] * d[0] + f.y[0] * d[1] + f.z[0] * d[2], f.x[1] * d[0] + f.y[1] * d[1] + f.z[1] * d[2], f.x[2] * d[0] + f.y[2] * d[1] + f.z[2] * d[2]],
  pt: (f, p) => V.mad(f.o, F.dir(f, p), f.s),
  idir: (f, d) => [V.dot(f.x, d), V.dot(f.y, d), V.dot(f.z, d)],
  ipt: (f, p) => V.mul(F.idir(f, V.sub(p, f.o)), 1 / f.s),
  mul: (a, b) => ({ o: F.pt(a, b.o), x: F.dir(a, b.x), y: F.dir(a, b.y), z: F.dir(a, b.z), s: a.s * b.s }),
  at: (x, y, z, ry = 0, s = 1) => { const c = Math.cos(ry), n = Math.sin(ry); return { o: [x, y, z], x: [c, 0, -n], y: [0, 1, 0], z: [n, 0, c], s }; },
  euler: (o, rx, ry, rz, s = 1) => {
    const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
    return { o, x: [c * e, b * d * e + a * f, -a * d * e + b * f], y: [-c * f, -b * d * f + a * e, a * d * f + b * e], z: [d, -b * c, a * c], s };
  },
};

const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(fy, asp, n, f) { const t = 1 / Math.tan(fy / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
  // rotation-only view matrix from camera basis (right, up, back); positions are camera-relative
  view(r, u, b) { return new Float32Array([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, 0, 0, 0, 1]); },
  // orthographic light matrix centred on c
  ortho(r, u, d, c, half, zr) {
    const o = new Float32Array(16);
    for (let i = 0; i < 3; i++) { o[i * 4] = r[i] / half; o[i * 4 + 1] = u[i] / half; o[i * 4 + 2] = d[i] / zr; }
    o[12] = -V.dot(r, c) / half; o[13] = -V.dot(u, c) / half; o[14] = -V.dot(d, c) / zr; o[15] = 1; return o;
  },
};

// material ids, shared with the shaders
const MAT = { WOOD: 0, CHINA: 1, SILVER: 2, GOLD: 3, LINEN: 4, WAX: 5, FLAME: 6, ROAST: 7, CRUST: 8, JELLY: 9, FRUIT: 10, GLASS: 11, WINE: 12, ICING: 13, SHELL: 14, VELVET: 15, LEAF: 16, CHEESE: 17, BONE: 18, DISH: 19, GROUND: 20, PORTAL: 21, PAPER: 22, DARK: 23 };

let LOD = 1; // detail factor while building; distant copies are built with a lower one
const segs = n => Math.max(5, Math.round(n * LOD));
class MB {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; } // p: xyz+param, n: xyz+ao, c: rgb+mat
  get count() { return this.p.length / 4; }
  vert(x, y, z, nx, ny, nz, o, ao = 1, param) {
    const c = o.color || [1, 1, 1];
    this.p.push(x, y, z, param !== undefined ? param : (o.param || 0)); this.n.push(nx, ny, nz, ao); this.c.push(c[0], c[1], c[2], o.mat);
    return this.count - 1;
  }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  merge(m, f = F.id(), tint) {
    const base = this.count;
    for (let k = 0; k < m.count; k++) {
      const p = F.pt(f, [m.p[k * 4], m.p[k * 4 + 1], m.p[k * 4 + 2]]), n = F.dir(f, [m.n[k * 4], m.n[k * 4 + 1], m.n[k * 4 + 2]]);
      this.p.push(p[0], p[1], p[2], m.p[k * 4 + 3]); this.n.push(n[0], n[1], n[2], m.n[k * 4 + 3]);
      const t = tint || [1, 1, 1];
      this.c.push(m.c[k * 4] * t[0], m.c[k * 4 + 1] * t[1], m.c[k * 4 + 2] * t[2], m.c[k * 4 + 3]);
    }
    for (const q of m.i) this.i.push(q + base);
    return this;
  }
  scale(sx, sy, sz) {
    for (let k = 0; k < this.count; k++) {
      this.p[k * 4] *= sx; this.p[k * 4 + 1] *= sy; this.p[k * 4 + 2] *= sz;
      const n = V.norm([this.n[k * 4] / sx, this.n[k * 4 + 1] / sy, this.n[k * 4 + 2] / sz]);
      this.n[k * 4] = n[0]; this.n[k * 4 + 1] = n[1]; this.n[k * 4 + 2] = n[2];
    }
    return this;
  }
  // surface of revolution from [r, y] pairs. opts.mod(angle, y, r) scales the radius (fluting)
  lathe(prof, seg, o) {
    seg = o.mod && LOD < 1 ? Math.max(segs(seg), 16) : segs(seg); const n = prof.length, sn = [];
    for (let k = 0; k < n - 1; k++) { const dr = prof[k + 1][0] - prof[k][0], dy = prof[k + 1][1] - prof[k][1], l = Math.hypot(dr, dy) || 1; sn.push([dy / l, -dr / l]); }
    const lim = o.crease === undefined ? .6 : o.crease;
    for (let k = 0; k < n - 1; k++) {
      let a = sn[k], b = sn[k];
      if (k > 0 && a[0] * sn[k - 1][0] + a[1] * sn[k - 1][1] > lim) { a = [a[0] + sn[k - 1][0], a[1] + sn[k - 1][1]]; }
      if (k < n - 2 && b[0] * sn[k + 1][0] + b[1] * sn[k + 1][1] > lim) { b = [b[0] + sn[k + 1][0], b[1] + sn[k + 1][1]]; }
      const rows = [[prof[k], a], [prof[k + 1], b]], base = this.count;
      for (const [q, m] of rows) {
        const ml = Math.hypot(m[0], m[1]) || 1;
        for (let j = 0; j <= seg; j++) {
          const t = j / seg * TAU, c = Math.cos(t), s = Math.sin(t);
          let r = q[0], nx = c * m[0] / ml, nz = s * m[0] / ml, ny = m[1] / ml;
          if (o.mod) { const e = .01, m0 = o.mod(t, q[1], r), dm = (o.mod(t + e, q[1], r) - m0) / e; r *= m0; const g = -dm * m[0] / ml; nx += -s * g; nz += c * g; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; }
          this.vert(c * r, q[1], s * r, nx, ny, nz, o, q[2] === undefined ? 1 : q[2]);
        }
      }
      for (let j = 0; j < seg; j++) { const w = seg + 1; this.quad(base + j, base + w + j, base + w + j + 1, base + j + 1); }
    }
    return this;
  }
  // tube along points with a radius per point
  tube(pts, rad, seg, o) {
    if (LOD < 1) { seg = Math.max(4, Math.round(seg * LOD)); if (pts.length > 8 && typeof rad !== 'object') pts = pts.filter((_, k) => k % 2 === 0 || k === pts.length - 1); }
    const base = this.count, n = pts.length;
    let ref = Math.abs(V.norm(V.sub(pts[1], pts[0]))[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
    for (let k = 0; k < n; k++) {
      const t = V.norm(V.sub(pts[Math.min(n - 1, k + 1)], pts[Math.max(0, k - 1)]));
      const a = V.norm(V.sub(ref, V.mul(t, V.dot(ref, t)))), b = V.cross(t, a); ref = a;
      const r = typeof rad === 'number' ? rad : typeof rad === 'function' ? rad(k / (n - 1)) : rad[k];
      for (let j = 0; j <= seg; j++) {
        const q = j / seg * TAU, c = Math.cos(q), s = Math.sin(q), d = V.add(V.mul(a, c), V.mul(b, s));
        this.vert(pts[k][0] + d[0] * r, pts[k][1] + d[1] * r, pts[k][2] + d[2] * r, d[0], d[1], d[2], o, 1, o.paramAlong ? k / (n - 1) : undefined);
      }
    }
    for (let k = 0; k < n - 1; k++) for (let j = 0; j < seg; j++) { const w = seg + 1, q = base + k * w + j; this.quad(q, q + 1, q + w + 1, q + w); }
    return this;
  }
  ball(c, r, seg, o, sq = [1, 1, 1]) {
    seg = segs(seg); const base = this.count, rows = Math.max(4, seg >> 1);
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
      const a = i / rows * Math.PI, b = j / seg * TAU, x = Math.sin(a) * Math.cos(b), y = Math.cos(a), z = Math.sin(a) * Math.sin(b);
      const n = V.norm([x / sq[0], y / sq[1], z / sq[2]]);
      this.vert(c[0] + x * r * sq[0], c[1] + y * r * sq[1], c[2] + z * r * sq[2], n[0], n[1], n[2], o, o.aoDown ? .55 + .45 * (y * .5 + .5) : 1);
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const w = seg + 1, q = base + i * w + j; this.quad(q, q + 1, q + w + 1, q + w); }
    return this;
  }
  // flat-shaded polygon
  poly(pts, o) {
    const n = V.norm(V.cross(V.sub(pts[1], pts[0]), V.sub(pts[2], pts[0]))), base = this.count;
    pts.forEach((p, k) => this.vert(p[0], p[1], p[2], n[0], n[1], n[2], o, 1, o.params ? o.params[k] : undefined));
    for (let k = 1; k < pts.length - 1; k++) this.i.push(base, base + k, base + k + 1);
    return this;
  }
  box(c, h, o) {
    const [x, y, z] = c, [a, b, d] = h;
    const P = (i, j, k) => [x + a * i, y + b * j, z + d * k];
    this.poly([P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)], o); this.poly([P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), P(-1, -1, -1)], o);
    this.poly([P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1)], o); this.poly([P(-1, -1, 1), P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1)], o);
    this.poly([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], o); this.poly([P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)], o);
    return this;
  }
  // surface nets over a signed distance function. col(x,y,z,n) returns {mat,color,param}
  sdf(f, lo, hi, cell, col) {
    cell /= LOD < 1 ? Math.sqrt(LOD) * .8 : 1; const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
    const D = new Float32Array(nx * ny * nz), B = 4, id = (i, j, k) => i + nx * (j + ny * k);
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      const h = (B - 1) / 2, c = f(lo[0] + (i + h) * cell, lo[1] + (j + h) * cell, lo[2] + (k + h) * cell);
      const far = Math.abs(c) > cell * B * 1.35;
      for (let c2 = k; c2 < Math.min(nz, k + B); c2++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++)
        D[id(a, b, c2)] = far ? c : f(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c2 * cell);
    }
    const vid = new Int32Array(nx * ny * nz).fill(-1), e = cell * .35;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mask = 0, sx = 0, sy = 0, sz = 0, n = 0;
      const g = q => D[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))];
      const d = [g(0), g(1), g(2), g(3), g(4), g(5), g(6), g(7)];
      for (let q = 0; q < 8; q++) if (d[q] < 0) mask |= 1 << q;
      if (mask === 0 || mask === 255) continue;
      for (let q = 0; q < 8; q++) for (let ax = 0; ax < 3; ax++) {
        const r = q | (1 << ax); if (r === q) continue;
        if ((d[q] < 0) === (d[r] < 0)) continue;
        const t = d[q] / (d[q] - d[r]);
        sx += (q & 1) + (ax === 0 ? t : 0); sy += (q >> 1 & 1) + (ax === 1 ? t : 0); sz += (q >> 2) + (ax === 2 ? t : 0); n++;
      }
      let x = lo[0] + (i + sx / n) * cell, y = lo[1] + (j + sy / n) * cell, z = lo[2] + (k + sz / n) * cell;
      let N;
      for (let it = 0; it < 2; it++) {
        const v = f(x, y, z);
        N = V.norm([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]);
        if (it === 0) { const s = clamp(v, -cell * .5, cell * .5) * .9; x -= N[0] * s; y -= N[1] * s; z -= N[2] * s; }
      }
      let ao = 0, wsum = 0;
      for (let q = 1; q <= 4; q++) { const h = cell * q * 1.6, w = 1 / q; ao += w * clamp(f(x + N[0] * h, y + N[1] * h, z + N[2] * h) / h, 0, 1); wsum += w; }
      vid[id(i, j, k)] = this.vert(x, y, z, N[0], N[1], N[2], col(x, y, z, N), .25 + .75 * ao / wsum);
    }
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s = D[id(i, j, k)] < 0;
      const q = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? this.quad(a, d, c, b) : this.quad(a, b, c, d); };
      if (s !== (D[id(i + 1, j, k)] < 0)) q(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !s);
      if (s !== (D[id(i, j + 1, k)] < 0)) q(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !s);
      if (s !== (D[id(i, j, k + 1)] < 0)) q(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !s);
    }
    return this;
  }
  pack() {
    const n = this.count, buf = new ArrayBuffer(n * 24), f = new Float32Array(buf), b = new Int8Array(buf), u = new Uint8Array(buf);
    let r2 = 0, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let k = 0; k < n; k++) {
      for (let q = 0; q < 4; q++) f[k * 6 + q] = this.p[k * 4 + q];
      for (let q = 0; q < 4; q++) b[k * 24 + 16 + q] = Math.round(clamp(this.n[k * 4 + q], -1, 1) * 127);
      for (let q = 0; q < 3; q++) u[k * 24 + 20 + q] = Math.round(clamp(this.c[k * 4 + q]) * 255);
      u[k * 24 + 23] = this.c[k * 4 + 3];
      for (let q = 0; q < 3; q++) { const v = this.p[k * 4 + q]; if (v < lo[q]) lo[q] = v; if (v > hi[q]) hi[q] = v; }
    }
    const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    for (let k = 0; k < n; k++) { const d = (this.p[k * 4] - c[0]) ** 2 + (this.p[k * 4 + 1] - c[1]) ** 2 + (this.p[k * 4 + 2] - c[2]) ** 2; if (d > r2) r2 = d; }
    // glass is drawn in its own pass, so its triangles go last
    const solid = [], glass = [];
    for (let k = 0; k < this.i.length; k += 3) (this.c[this.i[k + 2] * 4 + 3] === MAT.GLASS ? glass : solid).push(this.i[k], this.i[k + 1], this.i[k + 2]);
    return { verts: buf, idx: new Uint32Array(solid.concat(glass)), center: c, radius: Math.sqrt(r2), height: hi[1], n: solid.length, ng: glass.length };
  }
}

// signed distance helpers
const S = {
  smin: (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; },
  smax: (a, b, k) => -S.smin(-a, -b, k),
  sph: (x, y, z, r) => Math.sqrt(x * x + y * y + z * z) - r,
  ell: (x, y, z, a, b, c) => { const k0 = Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2), k1 = Math.sqrt((x / a / a) ** 2 + (y / b / b) ** 2 + (z / c / c) ** 2); return k1 < 1e-9 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1; },
  box: (x, y, z, a, b, c, r = 0) => { const p = Math.abs(x) - a + r, q = Math.abs(y) - b + r, s = Math.abs(z) - c + r; return Math.hypot(Math.max(p, 0), Math.max(q, 0), Math.max(s, 0)) + Math.min(Math.max(p, q, s), 0) - r; },
  cyl: (x, y, z, r, h, k = 0) => { const p = Math.hypot(x, z) - r + k, q = Math.abs(y) - h + k; return Math.min(Math.max(p, q), 0) + Math.hypot(Math.max(p, 0), Math.max(q, 0)) - k; },
  // capsule with a different radius at each end
  cap: (x, y, z, a, b, ra, rb = ra) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
    const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
  },
};
