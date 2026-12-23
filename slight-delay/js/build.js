// Procedural geometry. Everything in the station is made here, no model files.

// Material ids, stored in the alpha of the vertex colour. The fragment shader switches on them.
export const MAT = { matte: 0, floor: 1, roof: 2, globe: 3, clock: 4, metal: 5, brick: 6, screen: 7, ballast: 8, sign: 9, city: 10, signal: 11, poster: 12, paint: 13, window: 14, lampglass: 15, wheel: 16 };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Builder {
  pos = []; nor = []; uv = []; col = []; idx = [];
  c = [128, 128, 128]; m = 0; u = null;
  // Sets the colour (hex), material and an optional fixed uv for whatever is added next.
  set(hex, mat = 0, uv = null) { this.c = [hex >> 16 & 255, hex >> 8 & 255, hex & 255]; this.m = mat; this.u = uv; return this; }
  v(p, n, u = 0, v = 0) {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]);
    this.uv.push(this.u ? this.u[0] : u, this.u ? this.u[1] : v);
    this.col.push(...this.c, this.m);
    return this.pos.length / 3 - 1;
  }
  quad(a, b, c, d, n = norm(cross(sub(b, a), sub(d, a))), us = [0, 0, 1, 0, 1, 1, 0, 1]) {
    const i = this.v(a, n, us[0], us[1]); this.v(b, n, us[2], us[3]); this.v(c, n, us[4], us[5]); this.v(d, n, us[6], us[7]);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    return this;
  }
  box(cx, cy, cz, sx, sy, sz) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    return this;
  }
  // Box section between two points, without end caps.
  beam(a, b, w, h = w, up = [0, 0, 1]) {
    const d = norm(sub(b, a)), x = norm(cross(d, up)), y = cross(x, d);
    const k = (p, i, j) => [0, 1, 2].map(q => p[q] + x[q] * w / 2 * i + y[q] * h / 2 * j);
    [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]].forEach(([i, j, k2, l]) => {
      const n = norm([0, 1, 2].map(q => x[q] * (i + k2) + y[q] * (j + l)));
      this.quad(k(a, i, j), k(a, k2, l), k(b, k2, l), k(b, i, j), n);
    });
    return this;
  }
  // Smooth surface patch from f(u, v) with normals from central differences. `flip` turns them round.
  grid(nu, nv, f, { flip = false, uvf = null } = {}) {
    const e = 1e-3, base = this.pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v);
      let v0 = Math.max(0, v - e), v1 = Math.min(1, v + e);
      let du = sub(f(u + e, v), f(u - e, v)), dv = sub(f(u, v1), f(u, v0));
      // At a pole the ring has no width, so borrow the direction from just inside.
      if (Math.hypot(...du) < 1e-7) { const w = v < .5 ? v + .02 : v - .02; du = sub(f(u + e, w), f(u - e, w)); }
      let n = norm(cross(du, dv));
      if (flip) n = n.map(q => -q);
      const t = uvf ? uvf(u, v) : [u, v];
      this.v(p, n, t[0], t[1]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + nu + 1;
      this.idx.push(a, a + 1, b + 1, a, b + 1, b);
    }
    return this;
  }
  // Surface of revolution about a vertical axis. profile: [[radius, y], ...] from bottom to top.
  lathe(cx, cz, profile, seg = 12) {
    const n = profile.length - 1;
    return this.grid(seg, n, (u, v) => {
      const k = Math.min(n - 1, Math.floor(v * n + 1e-9)), t = v * n - k, r = profile[k][0] + (profile[k + 1][0] - profile[k][0]) * t, y = profile[k][1] + (profile[k + 1][1] - profile[k][1]) * t;
      const a = -u * Math.PI * 2;
      return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    });
  }
  tube(pts, r, seg = 6) {
    const n = pts.length - 1, fr = typeof r === 'function' ? r : () => r;
    const at = v => { const x = Math.max(0, Math.min(1, v)) * n, k = Math.min(n - 1, Math.floor(x + 1e-9)), t = x - k; return pts[k].map((q, i) => q + (pts[k + 1][i] - q) * t); };
    return this.grid(seg, n, (u, v) => {
      const p = at(v), d = norm(sub(at(v + .5 / n), at(v - .5 / n)));
      const x = norm(cross(d, Math.abs(d[1]) > .9 ? [0, 0, 1] : [0, 1, 0])), y = cross(d, x), a = u * Math.PI * 2, q = fr(v);
      return [0, 1, 2].map(i => p[i] + (x[i] * Math.cos(a) + y[i] * Math.sin(a)) * q);
    });
  }
  ellipsoid(cx, cy, cz, rx, ry, rz, nu = 10, nv = 7) {
    return this.grid(nu, nv, (u, v) => {
      const a = -u * Math.PI * 2, b = (v - .5) * Math.PI, c = Math.cos(b);
      return [cx + Math.cos(a) * c * rx, cy + Math.sin(b) * ry, cz + Math.sin(a) * c * rz];
    });
  }
}

/* ---- The station -------------------------------------------------------- */

// Metres. The hall runs along z: concourse from 50 to 0, platforms from 0 to -200, open air beyond.
export const HALL = { half: 34, spring: 7, rise: 22, z0: 50, z1: -202, bay: 9 };
export const arch = (deg, inset = 0) => { const a = deg * Math.PI / 180; return [Math.cos(a) * (HALL.half - inset), HALL.spring + Math.sin(a) * (HALL.rise - inset)]; };

export const LAMP_Y = 4.6;
export const lamps = [];
for (const z of [6, 22, 38]) for (const x of [-7, 7, -21, 21]) lamps.push([x, LAMP_Y, z]);
for (let i = 0; i < 13; i++) for (const x of [0, -15, 15]) lamps.push([x, LAMP_Y, -10 - 14 * i]);

export const clocks = [];
for (let i = 0; i < 13; i++) clocks.push([0, 3.55, -3 - 14 * i]);

export const TRACKS = [-22, -8, 8, 22];

const IRON = 0x2f4a4a, IRON2 = 0x3b5a55, CREAM = 0xd8c9a0, RED = 0xa8321f;

function lampPost(b, [x, y, z], k) {
  b.set(0x24403c, MAT.metal).lathe(x, z, [[.26, 0], [.26, .12], [.17, .2], [.15, .75], [.19, .8], [.09, .95], [.065, 2.2], [.055, 3.9], [.1, 3.95], [.06, 4.05], [.09, y - .34], [.17, y - .3], [.17, y - .24]], 10);
  b.set(0xffffff, MAT.globe, [k, 0]).ellipsoid(x, y, z, .25, .27, .25, 14, 10);
  b.set(0x24403c, MAT.metal).lathe(x, z, [[.13, y + .25], [.05, y + .32], [.02, y + .5], [0, y + .52]], 8);
}

function clock(b, [x, y, z]) {
  const R = .78;
  b.set(0x24403c, MAT.metal).lathe(x, z, [[.2, 0], [.2, .3], [.12, .36], [.08, .5], [.06, y - R]], 10);
  for (const s of [1, -1]) {
    b.set(0xffffff, MAT.clock);
    const base = b.pos.length / 3, n = [0, 0, s];
    b.v([x, y, z + .16 * s], n, 0, 0);
    for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; b.v([x + Math.cos(a) * R * s, y + Math.sin(a) * R, z + .16 * s], n, Math.cos(a), Math.sin(a)); }
    for (let i = 1; i <= 40; i++) b.idx.push(base, base + i, base + i + 1);
  }
  b.set(RED, MAT.metal).grid(40, 4, (u, v) => {
    const a = u * Math.PI * 2, q = [[R, -.17], [R + .07, -.19], [R + .09, 0], [R + .07, .19], [R, .17]], k = Math.min(3, Math.floor(v * 4 + 1e-9)), t = v * 4 - k;
    const r = q[k][0] + (q[k + 1][0] - q[k][0]) * t, w = q[k][1] + (q[k + 1][1] - q[k][1]) * t;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r, z + w];
  });
}

function rib(b, z) {
  const N = 36, D = 1.25;
  b.set(IRON2, MAT.metal);
  const P = (i, d) => [...arch(i / N * 180, d), z];
  for (let i = 0; i < N; i++) {
    b.beam(P(i, 0), P(i + 1, 0), .34, .2);
    b.beam(P(i, D), P(i + 1, D), .3, .16);
    b.beam(P(i, 0), P(i, D), .1, .08);
    b.beam(i % 2 ? P(i, 0) : P(i, D), i % 2 ? P(i + 1, D) : P(i + 1, 0), .09, .07);
  }
  for (const s of [-1, 1]) {
    const x = s * (HALL.half - .55);
    b.set(IRON, MAT.metal).box(x, 3.3, z, .5, 6.6, .5);
    b.set(CREAM, MAT.matte).box(x, 6.7, z, 1.1, .35, .9).box(x, .5, z, .9, 1, .9);
    // Spandrel ring in the corner of each bracket.
    b.set(IRON2, MAT.metal).tube(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI * 2; return [x - s * 1.1 + Math.cos(a) * .5, 6.1 + Math.sin(a) * .5, z]; }), .05, 4);
    b.beam([x, 4.9, z], [x - s * 2, 7.9, z], .14, .12);
  }
}

function bench(b, x, z, dir) {
  b.set(0x6b3a22, MAT.matte);
  for (let i = 0; i < 4; i++) b.box(x + dir * (.1 + i * .12), .46, z, .09, .035, 2);
  for (let i = 0; i < 4; i++) b.box(x + dir * -.03 - dir * i * .025, .58 + i * .12, z, .03, .09, 2);
  b.set(0x24403c, MAT.metal);
  for (const s of [-.85, .85]) b.box(x + dir * .25, .22, z + s, .5, .44, .06).box(x - dir * .06, .7, z + s, .05, .55, .05);
}

function trolley(b, x, z, r) {
  b.set(0x8a4a24, MAT.matte).box(x, .52, z, 1.1, .08, 2.1);
  b.set(0x24403c, MAT.metal).box(x, .9, z + 1.05, 1.1, .9, .05);
  for (const sx of [-.45, .45]) for (const sz of [-.7, .7]) b.tube([[x + sx - .04, .24, z + sz], [x + sx + .04, .24, z + sz]], .24, 12);
  const cols = [0x8c3a22, 0xb98a4e, 0x3a4f48, 0x5a2d3c, 0xc9b27e, 0x2f3f5c];
  let y = .56;
  for (let layer = 0; layer < 3; layer++) {
    const h = .28 + r() * .16;
    for (const sx of [-.27, .27]) for (const sz of [-.66, 0, .66]) {
      if (r() < layer * .32) continue;
      const w = .46 + r() * .06, d = .5 + r() * .12, hh = h * (.8 + r() * .2);
      b.set(cols[Math.floor(r() * cols.length)], MAT.matte).box(x + sx, y + hh / 2, z + sz, w, hh, d);
      b.set(0x2a1c14, MAT.matte).box(x + sx - .12, y + hh / 2, z + sz, .035, hh + .01, d + .012).box(x + sx + .12, y + hh / 2, z + sz, .035, hh + .01, d + .012);
    }
    y += h;
  }
}

export function station() {
  const b = new Builder(), r = rng(1904), H = HALL.half;

  // Floors. The checker, slabs and edge lines are drawn in the shader from world position.
  const up = [0, 1, 0], slab = (x0, x1, z0, z1, y = 0, mat = MAT.floor, col = 0x8f8a80) => {
    b.set(col, mat).quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], up);
  };
  slab(-H, H, 0, 50);
  const beds = TRACKS.map(t => [t - 1.7, t + 1.7]);
  const plats = [[-H, beds[0][0]], [beds[0][1], beds[1][0]], [beds[1][1], beds[2][0]], [beds[2][1], beds[3][0]], [beds[3][1], H]];
  for (const [x0, x1] of plats) {
    slab(x0, x1, -200, 0);
    b.set(0x55514c, MAT.brick);
    b.quad([x1, -1.1, 0], [x1, -1.1, -200], [x1, 0, -200], [x1, 0, 0], [1, 0, 0]);
    b.quad([x0, -1.1, -200], [x0, -1.1, 0], [x0, 0, 0], [x0, 0, -200], [-1, 0, 0]);
  }
  for (const [i, [x0, x1]] of beds.entries()) {
    slab(x0, x1, -640, 0, -1.1, MAT.ballast, 0x4a4540);
    b.set(0x55514c, MAT.brick).quad([x0, -1.1, 0], [x1, -1.1, 0], [x1, 0, 0], [x0, 0, 0], [0, 0, -1]);
    const t = TRACKS[i];
    b.set(0x8a8f94, MAT.metal);
    for (const s of [-.75, .75]) b.box(t + s, -.98, -320, .07, .16, 640);
    // Buffer stop.
    b.set(RED, MAT.metal).box(t, .05, -1.1, 2.5, .5, .3);
    b.set(CREAM, MAT.metal).box(t - .9, .05, -1.27, .3, .5, .05).box(t + .9, .05, -1.27, .3, .5, .05).box(t, .05, -1.27, .3, .5, .05);
    b.set(0x2b2b2b, MAT.metal);
    for (const s of [-.86, .86]) b.tube([[t + s, .05, -1.2], [t + s, .05, -1.75]], .07, 8).tube([[t + s, .05, -1.75], [t + s, .05, -1.82]], .23, 12).ellipsoid(t + s, .05, -1.82, .23, .23, .04, 12, 4);
    for (const s of [-.8, .8]) b.beam([t + s, .1, -1.1], [t + s, -1.05, -.2], .14).beam([t + s, .1, -1.1], [t + s, -1.05, -2], .14);
  }
  // Ground outside.
  slab(-400, 400, -900, -200, -1.25, MAT.ballast, 0x2c2f35);

  // Roof: ribs, purlins and one curved sheet whose glazing is drawn in the shader.
  const bays = Math.round((HALL.z0 - HALL.z1) / HALL.bay);
  for (let i = 0; i <= bays; i++) rib(b, HALL.z0 - i * HALL.bay);
  b.set(IRON, MAT.metal);
  for (let d = 10; d <= 170; d += 10) { const p = arch(d, .35); b.beam([p[0], p[1], HALL.z0], [p[0], p[1], HALL.z1], .16, .3, [-Math.cos(d * Math.PI / 180), -Math.sin(d * Math.PI / 180), 0]); }
  b.set(0x39423f, MAT.roof).grid(60, 1, (u, v) => { const p = arch(u * 180, -.12); return [p[0], p[1], HALL.z0 + (HALL.z1 - HALL.z0) * v]; }, { uvf: (u, v) => [u * 180, HALL.z0 + (HALL.z1 - HALL.z0) * v] });

  // Side walls with a blind arcade, and the headwall behind the concourse.
  b.set(0x9a5a3c, MAT.brick);
  b.quad([-H, 0, 50], [-H, 0, -202], [-H, 7.1, -202], [-H, 7.1, 50], [1, 0, 0]);
  b.quad([H, 0, -202], [H, 0, 50], [H, 7.1, 50], [H, 7.1, -202], [-1, 0, 0]);
  const wall = b.set(0xb9ab8c, MAT.brick);
  for (let i = 0; i < 40; i++) { const p = arch(i * 4.5), q = arch((i + 1) * 4.5); wall.quad([q[0], 0, 50], [p[0], 0, 50], [p[0], p[1], 50], [q[0], q[1], 50], [0, 0, -1]); }

  // The fan window over the open end.
  const N = 48;
  b.set(0x39423f, MAT.screen);
  for (let i = 0; i < N; i++) {
    const a = i / N * 180, c = (i + 1) / N * 180, p = arch(a), q = arch(c);
    b.quad([p[0] * .02, 9, HALL.z1], [q[0] * .02, 9, HALL.z1], [q[0], Math.max(9, q[1]), HALL.z1], [p[0], Math.max(9, p[1]), HALL.z1], [0, 0, 1], [a, 0, c, 0, c, 1, a, 1]);
  }
  b.set(IRON2, MAT.metal).box(0, 8.8, HALL.z1, 68, .7, .6);
  for (const x of [-34, -15, 0, 15, 34]) b.box(x, 4, HALL.z1, .7, 9, .7);

  lamps.forEach((l, k) => lampPost(b, l, k));
  clocks.forEach(c => clock(b, c));

  // Furniture.
  for (let i = 0; i < 12; i++) for (const x of [0, -15, 15]) {
    const z = -6.5 - 14 * i - (x ? 7 : 0);
    if (r() < .75) { bench(b, x + .25, z, 1); bench(b, x - .25, z, -1); }
  }
  trolley(b, -4.7, -29, r); trolley(b, -4.6, 3.4, r); trolley(b, 12.2, -1.2, r); trolley(b, -12.8, -16, r); trolley(b, 14, -30, r); trolley(b, -3.6, -52, r); trolley(b, 17, 9, r); trolley(b, -24, 14, r);

  // Hoardings with posters, along the side walls and at the platform ends.
  let pk = 0;
  const poster = (x, y, z, w, h, ry) => {
    const c = Math.cos(ry), s = Math.sin(ry), n = [s, 0, c], k = pk++ % 4, u0 = k / 4, u1 = (k + 1) / 4;
    const P = (i, j, o) => [x + c * i * w / 2 + n[0] * o, y + j * h / 2, z - s * i * w / 2 + n[2] * o];
    b.set(0x2a211a, MAT.matte).quad(P(-1.08, -1.06, .02), P(1.08, -1.06, .02), P(1.08, 1.06, .02), P(-1.08, 1.06, .02), n);
    b.set(0xffffff, MAT.poster).quad(P(-1, -1, .05), P(1, -1, .05), P(1, 1, .05), P(-1, 1, .05), n, [u0, 0, u1, 0, u1, 1, u0, 1]);
  };
  for (let z = 41; z > -190; z -= 9) for (const s of [-1, 1]) poster(s * (H - .06), 2.7, z, 1.9, 2.9, -s * Math.PI / 2);

  // Semaphore signals at the far platform ends.
  for (const [i, t] of TRACKS.entries()) {
    const x = t + 2.4, z = -150;
    b.set(0xd8d4c6, MAT.metal).lathe(x, z, [[.12, 0], [.08, 7.4], [.12, 7.45], [0, 7.7]], 8);
    b.set(RED, MAT.matte).box(x - .75, 6.9, z, 1.3, .28, .05);
    b.set(0xffffff, MAT.signal, [i, 0]).ellipsoid(x + .2, 6.7, z + .1, .14, .14, .1, 10, 6);
  }

  // The town.
  for (let i = 0; i < 230; i++) {
    const z = -250 - r() * 420, x = (r() - .5) * 640, w = 9 + r() * 22, h = 5 + r() * r() * 34 + 6;
    if (Math.abs(x) < 34) continue;
    b.set(0x2b3040, MAT.city, [r(), h]).box(x, h / 2 - 1, z, w, h, 9 + r() * 14);
    if (r() < .14) b.lathe(x, z, [[2.4, h - 1], [2.2, h + 6], [0, h + 18 + r() * 14]], 6);
  }
  b.set(0x2b3040, MAT.city, [.3, 30]).lathe(-58, -420, [[34, 0], [34, 26], [22, 30], [21, 38], [23, 39], [20, 50], [12, 59], [3, 63], [2.6, 70], [0, 80]], 24);
  return b;
}
