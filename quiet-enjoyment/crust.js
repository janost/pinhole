'use strict';
// The caramel crust: one convex plate that is split into smaller convex plates each time the spoon lands.
// Plates live in "rest" space; warp() bends that space a little so straight cuts come out as curved cracks.

const H_GRID = 1 / 60, MAX_PLATES = 1500, MIN_AREA = .0011;

function warpBy(x, z) {
  return [.020 * noise2(x * 5 + 3, z * 5) + .0045 * noise2(x * 23, z * 23 + 9), .020 * noise2(x * 5 + 40, z * 5 + 17) + .0045 * noise2(x * 23 + 5, z * 23 + 31)];
}
const warp = (x, z) => { const w = warpBy(x, z); return [x + w[0], z + w[1]]; };
function unwarp(x, z) { let a = x, b = z; for (let i = 0; i < 4; i++) { const w = warpBy(a, b); a = x - w[0]; b = z - w[1]; } return [a, b]; }

// Keep the part of a convex polygon where n.p <= d.
function clipHalf(poly, nx, nz, d) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = a[0] * nx + a[1] * nz - d, db = b[0] * nx + b[1] * nz - d;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
function polyArea(p) { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
// Outward half-planes of a counter-clockwise convex polygon.
function edgesOf(p) {
  const e = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    if (l > 1e-7) e.push({ nx: dz / l, nz: -dx / l, d: (a[0] * dz - a[1] * dx) / l, a, b, l });
  }
  return e;
}
const intersect = (poly, edges) => { for (const e of edges) { if (poly.length < 3) return poly; poly = clipHalf(poly, e.nx, e.nz, e.d); } return poly; };

class Plate {
  constructor(poly, from) {
    this.poly = poly; this.edges = edgesOf(poly); this.area = Math.abs(polyArea(poly));
    let x = 0, z = 0; for (const p of poly) { x += p[0]; z += p[1]; }
    [this.cx, this.cz] = warp(x / poly.length, z / poly.length);
    this.size = Math.max(...poly.map(p => Math.hypot(p[0] - x / poly.length, p[1] - z / poly.length)));
    // position (tilt x, tilt z, lift), velocity, goal
    this.p = [0, 0, 0]; this.v = [0, 0, 0]; this.g = [0, 0, 0];
    this.open = 0; this.openGoal = 0; this.wake = Infinity; this.cv = 0;
    if (from) { this.p[0] = from.p[0]; this.p[1] = from.p[1]; this.p[2] = from.p[2] + from.p[0] * (this.cx - from.cx) + from.p[1] * (this.cz - from.cz); this.g = this.p.slice(); this.open = from.open; this.openGoal = from.openGoal; this.cv = from.cv; }
    this.data = this.tessellate();
  }
  contains(x, z) { for (const e of this.edges) if (x * e.nx + z * e.nz > e.d + 1e-6) return false; return true; }
  tessellate() {
    const E = this.edges, out = [], h = H_GRID;
    const vert = (x, z) => {
      let m = 1, ix = 0, iz = 0;
      for (const e of E) { const d = e.d - x * e.nx - z * e.nz; if (d < m) m = d; if (d < 1e-5) { ix -= e.nx; iz -= e.nz; } }
      const l = Math.hypot(ix, iz) || 1, w = warp(x, z);
      return [w[0], w[1], ix / l, iz / l, Math.max(0, m)];
    };
    const emit = (v, kind) => out.push(v[0], v[1], v[2], v[3], v[4], kind, 0), put = (x, z, kind) => emit(vert(x, z), kind);
    const nodes = new Map(), node = (i, j) => { const k = i * 4096 + j; let v = nodes.get(k); if (!v) nodes.set(k, v = vert(i * h, j * h)); return v; };
    let x0 = 9, x1 = -9, z0 = 9, z1 = -9;
    for (const p of this.poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    for (let i = Math.floor(x0 / h); i * h < x1; i++) for (let j = Math.floor(z0 / h); j * h < z1; j++) {
      // Whole cells share their corners; only cells the outline passes through are cut.
      let q = null, gone = false; const mx = i * h + h / 2, mz = j * h + h / 2;
      for (const e of E) {
        const d = mx * e.nx + mz * e.nz - e.d, reach = (Math.abs(e.nx) + Math.abs(e.nz)) * h / 2;
        if (d >= reach) { gone = true; break; }
        if (d > -reach) { q = clipHalf(q || [[i * h, j * h], [i * h + h, j * h], [i * h + h, j * h + h], [i * h, j * h + h]], e.nx, e.nz, e.d); if (q.length < 3) { gone = true; break; } }
      }
      if (gone) continue;
      if (!q) { const a = node(i, j), b = node(i + 1, j), c = node(i + 1, j + 1), d = node(i, j + 1); emit(a, 0); emit(b, 0); emit(c, 0); emit(a, 0); emit(c, 0); emit(d, 0); continue; }
      for (let k = 1; k + 1 < q.length; k++) { put(q[0][0], q[0][1], 0); put(q[k][0], q[k][1], 0); put(q[k + 1][0], q[k + 1][1], 0); }
    }
    for (const e of E) {
      if (Math.hypot(...e.a) > 1 && Math.hypot(...e.b) > 1) continue;
      const n = Math.max(1, Math.ceil(e.l / h));
      for (let k = 0; k < n; k++) {
        const at = t => [e.a[0] + (e.b[0] - e.a[0]) * t, e.a[1] + (e.b[1] - e.a[1]) * t], a = at(k / n), b = at((k + 1) / n);
        put(...a, 1); put(...b, 1); put(...b, 2); put(...a, 1); put(...b, 2); put(...a, 2);
      }
    }
    return new Float32Array(out);
  }
}

const Crust = {
  plates: [], total: 0, tex: null, vao: null, vbo: null, texData: new Float32Array(256 * 12 * 4), woke: [],
  init() {
    this.tex = tex(256, 12, 'rgba32f', gl.NEAREST);
    this.vao = gl.createVertexArray(); this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
    gl.bindVertexArray(null);
    this.reset();
  },
  reset() {
    const p = []; for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; p.push([Math.cos(a) * 1.045, Math.sin(a) * 1.045]); }
    this.plates = [new Plate(p)]; this.upload();
  },
  upload() {
    let n = 0; for (const p of this.plates) n += p.data.length;
    const all = new Float32Array(n); let o = 0;
    this.plates.forEach((p, id) => { p.id = id; p.start = o / 7; p.count = p.data.length / 7; for (let k = 6; k < p.data.length; k += 7) p.data[k] = id; all.set(p.data, o); o += p.data.length; });
    this.total = n / 7;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferData(gl.ARRAY_BUFFER, all, gl.DYNAMIC_DRAW);
    this.push();
  },
  push() {
    const d = this.texData;
    this.plates.forEach((p, i) => {
      const o = (Math.floor(i / 128) * 256 + (i % 128) * 2) * 4;
      d[o] = p.p[0]; d[o + 1] = p.p[1]; d[o + 2] = p.p[2]; d[o + 3] = p.open; d[o + 4] = p.cx; d[o + 5] = p.cz;
    });
    gl.activeTexture(gl.TEXTURE0 + UNITS.sPlate); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 12, gl.RGBA, gl.FLOAT, d);
  },
  at(x, z) { const [a, b] = unwarp(x, z); return this.plates.find(p => p.contains(a, b)); },
  // Height a shard adds under a point.
  lift(p, x, z) { return p ? p.p[2] + p.p[0] * (x - p.cx) + p.p[1] * (z - p.cz) : 0; },

  // Break everything within reach of an impact. The crack front travels outward, so plates wake in order of distance.
  crack(x, z, reach, now, healedAll) {
    if (healedAll && this.plates.length > 1) this.reset();
    const R = Math.random, [ux, uz] = unwarp(x, z), seeds = [];
    let r = .040 + R() * .012;
    for (let k = 0; r < reach * 1.45; k++, r *= 1.62 + R() * .25) {
      const n = 5 + Math.min(5, k) + (R() < .4 ? 1 : 0), a0 = R() * 6.283;
      for (let i = 0; i < n; i++) { const a = a0 + (i + (R() - .5) * .75) / n * 6.283, q = r * (1 + (R() - .5) * .5); seeds.push([ux + Math.cos(a) * q, uz + Math.sin(a) * q]); }
    }
    if (reach > 1) for (let i = 0; i < 26; i++) { const a = R() * 6.283, q = Math.sqrt(R()) * .98; if (Math.hypot(Math.cos(a) * q - ux, Math.sin(a) * q - uz) > .35) seeds.push([Math.cos(a) * q, Math.sin(a) * q]); }
    const cells = seeds.filter(s => Math.hypot(...s) < 1.25).map((s, i, list) => {
      let c = [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]];
      for (const t of list) if (t !== s && c.length > 2) { const nx = t[0] - s[0], nz = t[1] - s[1]; c = clipHalf(c, nx, nz, (t[0] * t[0] + t[1] * t[1] - s[0] * s[0] - s[1] * s[1]) / 2); }
      return c;
    }).filter(c => c.length > 2).map(c => ({ e: edgesOf(c), x0: Math.min(...c.map(p => p[0])), x1: Math.max(...c.map(p => p[0])), z0: Math.min(...c.map(p => p[1])), z1: Math.max(...c.map(p => p[1])) }));
    const next = [], hit = [], broken = new Set();
    for (const p of this.plates) {
      const d = Math.hypot(p.cx - x, p.cz - z) - p.size;
      if (d > reach) { next.push(p); continue; }
      if (p.area < (p.cv > .3 ? .006 : MIN_AREA) || this.plates.length > MAX_PLATES) // loose shards mostly just get knocked about
        { next.push(p); hit.push(p); continue; }
      const parts = [], px = p.poly.map(q => q[0]), pz = p.poly.map(q => q[1]), bx0 = Math.min(...px), bx1 = Math.max(...px), bz0 = Math.min(...pz), bz1 = Math.max(...pz);
      for (const c of cells) {
        if (c.x0 > bx1 || c.x1 < bx0 || c.z0 > bz1 || c.z1 < bz0) continue;
        const q = intersect(p.poly, c.e); if (q.length > 2 && Math.abs(polyArea(q)) > 6e-6) parts.push(q);
      }
      if (parts.length < 2 || next.length + parts.length > MAX_PLATES) { next.push(p); hit.push(p); continue; }
      broken.add(p);
      for (const q of parts) { const n = new Plate(q, p); next.push(n); hit.push(n); }
    }
    this.plates = next; this.upload();
    for (const p of hit) {
      const dx = p.cx - x, dz = p.cz - z, d = Math.hypot(dx, dz) + 1e-4, near = Math.exp(-d / .26);
      const mag = Math.min(.034 / Math.max(.02, p.size), .34 * near * (.5 + R()) + .03), wild = Math.min(.05, .012 / Math.max(.02, p.size));
      p.goal = [dx / d * mag + (R() - .5) * wild * 2, dz / d * mag + (R() - .5) * wild * 2, .016 * near * (R() * 1.3 - .25) + (R() - .4) * .0035 - .020 * Math.exp(-d / .06)];
      p.kick = near; p.wake = now + Math.max(0, d - p.size * .5) / 2.6; p.cv = Math.max(p.cv, 1 - smooth(.62, 1.02, Math.max(0, d - p.size * .3) / reach));
    }
    return { hit, broken };
  },
  update(dt, now) {
    this.woke.length = 0;
    for (const p of this.plates) {
      if (now >= p.wake) { p.wake = Infinity; p.g = p.goal; p.openGoal = 1; p.v[2] += .10 * p.kick; p.v[0] += p.g[0] * 5; p.v[1] += p.g[1] * 5; this.woke.push(p); }
      if (!p.openGoal) continue;
      p.open = damp(p.open, 1, 9, dt);
      for (let k = 0; k < 3; k++) { p.v[k] += ((p.g[k] - p.p[k]) * 230 - p.v[k] * 13) * dt; p.p[k] += p.v[k] * dt; }
    }
    this.push();
  },
};
