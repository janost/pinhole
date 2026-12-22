// Mesh builder: everything in the scene is built from these few operations.
(() => {
  const { V, M } = EV;
  EV.MAT = { stone: 0, roof: 1, glass: 2, rose: 3, rubble: 4, wood: 5, metal: 6, floor: 7, inner: 8, lamp: 9, vault: 10, cloth: 11, skin: 12, dark: 13, linen: 14 };

  class Mesh {
    constructor(seg = 1.8) { this.p = []; this.n = []; this.m = []; this.t = []; this.i = []; this.M = M.ident(); this.seg = seg; this.mat = 0; }
    get count() { return this.p.length / 3; }
    with(mat, fn) { const s = this.M; this.M = M.mul(s, mat); fn(); this.M = s; }
    use(mat, fn) { const s = this.mat; this.mat = mat; fn(); this.mat = s; }
    // Wall frame: local +X runs along the wall, +Y up, +Z out of the wall.
    wall(o, out, fn) { const w = V.norm(out); this.with(M.basis(V.cross([0, 1, 0], w), [0, 1, 0], w, o), fn); }
    vert(p, n, u = 0, v = 0) {
      const q = M.pt(this.M, p), k = V.norm(M.dir(this.M, n));
      this.p.push(q[0], q[1], q[2]); this.n.push(k[0], k[1], k[2]); this.m.push(this.mat); this.t.push(u, v);
      return this.p.length / 3 - 1;
    }
    tri(a, b, c, out) {
      let n = V.cross(V.sub(b, a), V.sub(c, a));
      if (V.dot(n, out) < 0) n = V.mul(n, -1);
      this.i.push(this.vert(a, n), this.vert(b, n), this.vert(c, n));
    }
    // Quad a-b-c-d, subdivided so baked per-vertex occlusion has somewhere to live. `out` picks the facing side.
    quad(a, b, c, d, out, seg = this.seg, uv = null) {
      let n = V.cross(V.sub(c, a), V.sub(d, b));
      if (V.len(n) < 1e-9) return;
      if (V.dot(n, out) < 0) n = V.mul(n, -1);
      const nu = Math.max(1, Math.min(60, Math.ceil(Math.max(V.dist(a, b), V.dist(d, c)) / seg)));
      const nv = Math.max(1, Math.min(60, Math.ceil(Math.max(V.dist(a, d), V.dist(b, c)) / seg)));
      const base = this.count;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv;
        const p = V.lerp(V.lerp(a, b, u), V.lerp(d, c, u), v);
        uv ? this.vert(p, n, uv[0] + (uv[2] - uv[0]) * u, uv[1] + (uv[3] - uv[1]) * v) : this.vert(p, n);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const k = base + j * (nu + 1) + i;
        this.i.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
      }
    }
    box(x0, y0, z0, x1, y1, z1, skip = '') {
      const a = [x0, y0, z0], q = (...c) => this.quad(...c);
      if (!skip.includes('r')) q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
      if (!skip.includes('l')) q(a, [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
      if (!skip.includes('f')) q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
      if (!skip.includes('b')) q([x1, y0, z0], a, [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
      if (!skip.includes('t')) q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
      if (!skip.includes('d')) q(a, [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    }
    // Four-sided frustum around (cx, cz).
    taper(cx, cz, y0, y1, hx0, hz0, hx1, hz1, cap = false) {
      const c = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      for (let k = 0; k < 4; k++) {
        const a = c[k], b = c[(k + 1) % 4];
        this.quad([cx + a[0] * hx0, y0, cz + a[1] * hz0], [cx + b[0] * hx0, y0, cz + b[1] * hz0],
          [cx + b[0] * hx1, y1, cz + b[1] * hz1], [cx + a[0] * hx1, y1, cz + a[1] * hz1], [a[0] + b[0], 0.001, a[1] + b[1]]);
      }
      if (cap) this.quad([cx - hx1, y1, cz - hz1], [cx + hx1, y1, cz - hz1], [cx + hx1, y1, cz + hz1], [cx - hx1, y1, cz + hz1], [0, 1, 0]);
    }
    // n-sided cylinder / cone.
    prism(cx, cz, y0, y1, r0, r1, n, { smooth = false, rot = 0, cap = false, seg = this.seg } = {}) {
      const nv = Math.max(1, Math.ceil((y1 - y0) / seg)), sl = (r0 - r1) / (y1 - y0);
      if (smooth) {
        const b = this.count;
        for (let j = 0; j <= nv; j++) for (let k = 0; k <= n; k++) {
          const a = rot + k / n * 6.28318531, r = r0 + (r1 - r0) * j / nv, c = Math.cos(a), s = Math.sin(a);
          this.vert([cx + r * c, y0 + (y1 - y0) * j / nv, cz + r * s], [c, sl, s]);
        }
        for (let j = 0; j < nv; j++) for (let k = 0; k < n; k++) { const q = b + j * (n + 1) + k; this.i.push(q, q + n + 1, q + n + 2, q, q + n + 2, q + 1); }
      } else for (let k = 0; k < n; k++) {
        const a = rot + k / n * 6.28318531, d = rot + (k + 1) / n * 6.28318531, e = (a + d) / 2;
        this.quad([cx + r0 * Math.cos(a), y0, cz + r0 * Math.sin(a)], [cx + r0 * Math.cos(d), y0, cz + r0 * Math.sin(d)],
          [cx + r1 * Math.cos(d), y1, cz + r1 * Math.sin(d)], [cx + r1 * Math.cos(a), y1, cz + r1 * Math.sin(a)], [Math.cos(e), 0, Math.sin(e)], seg);
      }
      if (cap && r1 > 0) for (let k = 0; k < n; k++) {
        const a = rot + k / n * 6.28318531, d = rot + (k + 1) / n * 6.28318531;
        this.tri([cx, y1, cz], [cx + r1 * Math.cos(a), y1, cz + r1 * Math.sin(a)], [cx + r1 * Math.cos(d), y1, cz + r1 * Math.sin(d)], [0, 1, 0]);
      }
    }
    // Surface of revolution about Y. prof = [[r, y], ...]; fold(a, j) can push the radius in and out.
    lathe(prof, n, fold = null) {
      const b = this.count;
      for (let j = 0; j < prof.length; j++) {
        const p = prof[Math.max(0, j - 1)], q = prof[Math.min(prof.length - 1, j + 1)], tx = q[0] - p[0], ty = q[1] - p[1];
        for (let k = 0; k <= n; k++) {
          const a = k / n * 6.28318531, r = prof[j][0] * (fold ? fold(a, j) : 1), c = Math.cos(a), s = Math.sin(a);
          this.vert([r * c, prof[j][1], r * s], [ty * c, -tx, ty * s]);
        }
      }
      const up = prof[prof.length - 1][1] > prof[0][1];
      for (let j = 0; j < prof.length - 1; j++) for (let k = 0; k < n; k++) { const q = b + j * (n + 1) + k; this.i.push(q, q + n + 1, q + n + 2, q, q + n + 2, q + 1); }
      if (!up) for (let k = b * 3; k < this.n.length; k++) this.n[k] *= -1;
    }
    // Sweep a closed 2D profile along a curve lying in the plane with normal N. Profile x is in-plane, y is along N.
    sweep(pts, N, prof, closed = false) {
      if (this.seg < 3 && !closed) { // long straight runs need vertices in the open, or baked occlusion smears in from their buried ends
        const q = [pts[0]]; for (let i = 1; i < pts.length; i++) { const k = Math.ceil(V.dist(pts[i - 1], pts[i]) / 1.9); for (let j = 1; j <= k; j++) q.push(V.lerp(pts[i - 1], pts[i], j / k)); } pts = q;
      }
      const n = pts.length, np = prof.length, rings = [];
      const at = i => pts[closed ? (i + n) % n : EV.clamp(i, 0, n - 1)];
      for (let i = 0; i < n; i++) {
        let a = V.sub(at(i), at(i - 1)), b = V.sub(at(i + 1), at(i));
        if (V.len(a) < 1e-6) a = b; if (V.len(b) < 1e-6) b = a;
        a = V.norm(a); b = V.norm(b);
        const T = V.norm(V.add(a, b)), k = 1 / Math.max(0.35, V.dot(T, a)), S = V.mul(V.cross(N, T), k);
        rings.push(prof.map(q => V.add(pts[i], V.add(V.mul(S, q[0]), V.mul(N, q[1])))));
      }
      const m = closed ? n : n - 1;
      for (let i = 0; i < m; i++) {
        const r = rings[i], s = rings[(i + 1) % n];
        for (let k = 0; k < np; k++) {
          const l = (k + 1) % np, a = r[k], b = s[k], c = s[l], d = r[l];
          let nn = V.cross(V.sub(c, a), V.sub(d, b));
          const mid = V.mul(V.add(V.add(a, b), V.add(c, d)), 0.25), axis = V.mul(V.add(pts[i], pts[(i + 1) % n]), 0.5);
          if (V.dot(nn, V.sub(mid, axis)) < 0) nn = V.mul(nn, -1);
          const e = this.vert(a, nn); this.vert(b, nn); this.vert(c, nn); this.vert(d, nn);
          this.i.push(e, e + 1, e + 2, e, e + 2, e + 3);
        }
      }
    }
    // Typed arrays ready for upload. Vertex = pos f32x3, normal i8x4 (w = material), uv f32x2.
    pack() {
      const n = this.count, buf = new ArrayBuffer(n * 24), f = new Float32Array(buf), b = new Int8Array(buf);
      for (let k = 0; k < n; k++) {
        f[k * 6] = this.p[k * 3]; f[k * 6 + 1] = this.p[k * 3 + 1]; f[k * 6 + 2] = this.p[k * 3 + 2];
        for (let c = 0; c < 3; c++) b[k * 24 + 12 + c] = Math.round(this.n[k * 3 + c] * 127);
        b[k * 24 + 15] = this.m[k];
        f[k * 6 + 4] = this.t[k * 2]; f[k * 6 + 5] = this.t[k * 2 + 1];
      }
      return { verts: buf, index: new Uint32Array(this.i), count: n };
    }
  }
  EV.Mesh = Mesh;

  // ---- pointed arches -------------------------------------------------------
  // Points of a pointed arch of width w springing at height s. k = radius / width (1 is equilateral).
  const arch = EV.arch = (w, s, k = 1, n = 8) => {
    const R = k * w, h = w / 2, cx = R - h, t1 = Math.acos((h - R) / R), out = [];
    for (let i = 0; i <= n; i++) { const t = Math.PI + (t1 - Math.PI) * i / n; out.push([cx + R * Math.cos(t), s + R * Math.sin(t)]); }
    for (let i = n - 1; i >= 0; i--) out.push([-out[i][0], out[i][1]]);
    return out;
  };
  EV.rise = (w, k = 1) => Math.sqrt((k * w) ** 2 - (k * w - w / 2) ** 2);
  const P3 = (a, z = 0) => a.map(p => [p[0], p[1], z]);
  EV.P3 = P3;
  const bar = EV.bar = (a, b) => [[a, 0], [a * 0.45, b], [-a * 0.45, b], [-a, 0], [-a * 0.45, -b], [a * 0.45, -b]];
  EV.rect = (a, b) => [[a, b], [-a, b], [-a, -b], [a, -b]];

  Object.assign(Mesh.prototype, {
    // Flat panel in the wall frame with an arched hole. o = { c, w, sill, s, k, n }.
    panel(u0, u1, v0, v1, o, z = 0, face = 1) {
      const F = [0, 0, face], n = o.n || 8, h = o.w / 2, L = o.c - h, R = o.c + h, Q = (a, b, c, d) => this.quad([...a, z], [...b, z], [...c, z], [...d, z], F);
      if (o.sill > v0) Q([u0, v0], [u1, v0], [u1, o.sill], [u0, o.sill]);
      if (L > u0) Q([u0, o.sill], [L, o.sill], [L, o.s], [u0, o.s]);
      if (R < u1) Q([R, o.sill], [u1, o.sill], [u1, o.s], [R, o.s]);
      const A = arch(o.w, o.s, o.k, n);
      for (const side of [-1, 1]) {
        const ue = side < 0 ? u0 : u1, up = v1 - o.s, ac = Math.abs(o.c - ue), kc = EV.clamp(Math.round(n * up / (up + ac)), 1, n - 1);
        const bd = i => i <= kc ? [ue, o.s + up * i / kc] : [ue + (o.c - ue) * (i - kc) / (n - kc), v1];
        for (let i = 0; i < n; i++) {
          const a = [o.c - side * A[i][0], A[i][1]], b = [o.c - side * A[i + 1][0], A[i + 1][1]];
          Q(a, b, bd(i + 1), bd(i));
        }
      }
    },
    // The inside faces of that hole, from z0 back to z1. grow widens the front edge (a splayed reveal).
    reveal(o, z0, z1, grow = 0) {
      const n = o.n || 8, inner = arch(o.w, o.s, o.k, n), outer = arch(o.w + 2 * grow, o.s, o.k, n);
      const I = [[-o.w / 2, o.sill], ...inner, [o.w / 2, o.sill]], O = [[-o.w / 2 - grow, o.sill - grow], ...outer, [o.w / 2 + grow, o.sill - grow]];
      const cy = o.s;
      for (let i = 0; i < I.length; i++) {
        const j = (i + 1) % I.length, a = I[i], b = I[j], A = O[i], B = O[j], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        const out = j === 0 ? [0, 1, 0] : [-mx, i === 0 || i === I.length - 2 ? 0 : Math.min(0, cy - my) - 0.001, 0];
        this.quad([o.c + A[0], A[1], z0], [o.c + B[0], B[1], z0], [o.c + b[0], b[1], z1], [o.c + a[0], a[1], z1], out);
      }
    },
    // Solid wall panel with an arched opening right through it.
    wallArch(u0, u1, v0, v1, o, t, { back = true, front = true, inner = this.mat, grow = 0 } = {}) {
      const of = grow ? { ...o, w: o.w + 2 * grow, sill: o.sill - grow } : o;
      if (front) this.panel(u0, u1, v0, v1, of, 0, 1);
      this.reveal(o, 0, grow ? -t * 0.55 : -t, grow);
      if (grow) this.use(inner, () => this.reveal(o, -t * 0.55, -t));
      if (back) this.use(inner, () => this.panel(u0, u1, v0, v1, o, -t, -1));
    },
    // Moulding that follows an arched opening.
    hood(o, off, prof, z = 0, legs = 0) {
      const A = arch(o.w + 2 * off, o.s, o.k, o.n || 8).map(p => [p[0] + o.c, p[1], z]);
      const h = o.w / 2 + off;
      if (legs) { A.unshift([o.c - h, o.s - legs, z]); A.push([o.c + h, o.s - legs, z]); }
      this.sweep(A, [0, 0, 1], prof);
    },
    ring(cx, cy, z, r, prof, n = 16) {
      const p = []; for (let i = 0; i < n; i++) { const a = i / n * 6.28318531; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z]); }
      this.sweep(p, [0, 0, 1], prof, true);
    },
    // Glass filling an arched opening. cell = atlas rect [u0, v0, u1, v1].
    pane(o, z, cell, mat = EV.MAT.glass) {
      const n = o.n || 8, pts = [[-o.w / 2, o.sill], ...arch(o.w, o.s, o.k, n), [o.w / 2, o.sill]], top = o.s + EV.rise(o.w, o.k);
      this.use(mat, () => {
        const uv = p => [cell[0] + (cell[2] - cell[0]) * (p[0] / o.w + 0.5), cell[1] + (cell[3] - cell[1]) * (p[1] - o.sill) / (top - o.sill)];
        const c = [0, (o.sill + top) / 2], b = this.vert([o.c + c[0], c[1], z], [0, 0, 1], ...uv(c));
        for (const p of pts) this.vert([o.c + p[0], p[1], z], [0, 0, 1], ...uv(p));
        for (let i = 0; i < pts.length; i++) this.i.push(b, b + 1 + i, b + 1 + (i + 1) % pts.length);
      });
    },
    // Bar tracery: `lights` lancets with circles stacked above them.
    tracery(o, z, lights, th = 0.13) {
      const pr = bar(th, th * 1.5), thin = bar(th * 0.8, th * 1.2), N = [0, 0, 1], h = o.w / 2, top = o.s + EV.rise(o.w, o.k);
      this.sweep([[o.c - h, o.sill, z], ...arch(o.w, o.s, o.k, o.n || 8).map(p => [p[0] + o.c, p[1], z]), [o.c + h, o.sill, z]], N, pr);
      const lw = o.w / lights, s = o.s - lw * 0.55;
      for (let i = 1; i < lights; i++) this.sweep([[o.c - h + i * lw, o.sill, z], [o.c - h + i * lw, s, z]], N, pr);
      for (let i = 0; i < lights; i++) this.sweep(arch(lw, s, 0.9, 5).map(p => [p[0] + o.c - h + (i + 0.5) * lw, p[1], z]), N, thin);
      const lift = s + EV.rise(lw, 0.9);
      if (lights >= 4) {
        const hw = o.w / 2, sub = arch(hw, o.s - hw * 0.12, 0.95, 6);
        for (const q of [-1, 1]) {
          this.sweep(sub.map(p => [p[0] + o.c + q * hw / 2, p[1], z]), N, pr);
          this.ring(o.c + q * hw / 2, lift + lw * 0.42, z, lw * 0.36, thin, 12);
        }
        const r = o.w * 0.2, cy = top - r - o.w * 0.135;
        this.ring(o.c, cy, z, r, pr, 20);
        for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28318 + 0.5236; this.ring(o.c + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, z, r * 0.3, bar(th * 0.55, th * 0.8), 8); }
      } else {
        const r = o.w * 0.225, cy = top - r - o.w * 0.17;
        this.ring(o.c, cy, z, r, pr, 16);
        for (let k = 0; k < 4; k++) { const a = k / 4 * 6.28318 + 0.7854; this.ring(o.c + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5, z, r * 0.42, bar(th * 0.5, th * 0.8), 8); }
      }
    },
    // Leafy knob used along gables and spires.
    crocket(p, out, s) {
      const o = V.norm(out), tip = V.add(p, V.add(V.mul(o, s), [0, s * 0.75, 0])), side = V.mul(V.norm(V.cross(o, [0, 1, 0])), s * 0.38);
      const a = V.add(V.mad(p, side, 1), [0, -s * 0.35, 0]), b = V.add(V.mad(p, side, -1), [0, -s * 0.35, 0]), c = V.add(p, [0, s * 0.45, 0]), m = V.mad(V.mad(p, o, s * 0.95), [0, 1, 0], s * 0.1);
      this.tri(a, m, tip, V.add(o, side)); this.tri(m, b, tip, V.sub(o, side)); this.tri(a, tip, c, V.add(side, [0, 1, 0])); this.tri(b, tip, c, V.add(V.mul(side, -1), [0, 1, 0])); this.tri(a, b, m, [0, -1, 0]);
    },
    finial(x, y, z, s) {
      this.prism(x, z, y, y + s * 0.5, s * 0.12, s * 0.1, 6);
      this.prism(x, z, y + s * 0.5, y + s * 0.75, s * 0.12, s * 0.42, 6);
      this.prism(x, z, y + s * 0.75, y + s * 1.05, s * 0.42, s * 0.1, 6);
      this.prism(x, z, y + s * 1.05, y + s * 1.6, s * 0.16, 0.0, 6);
    },
    // Square shaft with four gablets and a crocketed spirelet.
    pinnacle(x, z, y0, w, h, hi = true) {
      const h1 = h * 0.38, r = w / 2;
      this.taper(x, z, y0, y0 + h1, r, r, r, r);
      if (hi) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.wall([x + dx * r, y0, z + dz * r], [dx, 0, dz], () => {
        this.tri([-r * 1.1, h1 * 0.8, 0.1 * w], [r * 1.1, h1 * 0.8, 0.1 * w], [0, h1 * 1.45, 0.1 * w], [0, 0, 1]);
        this.quad([-r * 1.1, h1 * 0.8, 0.1 * w], [0, h1 * 1.45, 0.1 * w], [0, h1 * 1.45, -r], [-r * 1.1, h1 * 0.8, -r], [-1, 1, 0]);
        this.quad([r * 1.1, h1 * 0.8, 0.1 * w], [0, h1 * 1.45, 0.1 * w], [0, h1 * 1.45, -r], [r * 1.1, h1 * 0.8, -r], [1, 1, 0]);
        this.sweep(P3(arch(w * 0.55, h1 * 0.5, 1, 3), 0.02), [0, 0, 1], EV.rect(0.04 * w, 0.05 * w));
      });
      const y1 = y0 + h1, y2 = y0 + h * 0.93;
      this.taper(x, z, y1, y2, r * 0.82, r * 0.82, r * 0.08, r * 0.08);
      if (hi) {
        const nc = Math.max(3, Math.round((y2 - y1) / (w * 0.55)));
        for (let c = 0; c < 4; c++) { const d = [[1, 1], [-1, 1], [-1, -1], [1, -1]][c]; for (let k = 1; k < nc; k++) { const t = (k + 0.35) / nc, q = r * (0.82 + (0.08 - 0.82) * t); this.crocket([x + d[0] * q, y1 + (y2 - y1) * t, z + d[1] * q], [d[0], 0, d[1]], w * 0.17); } }
        this.finial(x, y2 - 0.05, z, w * 0.42);
      } else this.taper(x, z, y2, y0 + h * 1.08, r * 0.2, r * 0.2, 0, 0);
    },
    // Straight moulding along local X at height y; the profile is [out, up].
    course(u0, u1, y, prof, z = 0) { this.sweep([[u0, y, z], [u1, y, z]], [0, 0, 1], prof.map(p => [p[1], p[0]])); },
    // Steep decorative gable over an opening, crocketed, with a finial.
    gablet(c, y0, y1, half, z, th, hi = true, fill = false) {
      if (fill) this.quad([c - half, y0, z - 0.04], [c + half, y0, z - 0.04], [c + 0.02, y1, z - 0.04], [c - 0.02, y1, z - 0.04], [0, 0, 1]);
      const pr = [[th, 0], [th * 0.5, th * 1.6], [-th, th * 1.2], [-th, -th], [th, -th]];
      this.sweep([[c - half, y0, z], [c, y1, z], [c + half, y0, z]], [0, 0, 1], pr);
      if (!hi) return;
      const L = Math.hypot(half, y1 - y0), n = Math.round(L / (th * 5));
      for (const s of [-1, 1]) for (let k = 1; k < n; k++) { const t = k / n; this.crocket([c + s * half * (1 - t), y0 + (y1 - y0) * t + th, z + th * 0.3], [s * (y1 - y0), half, 0], th * 1.5); }
      this.finial(c, y1, z, th * 5);
      const r = half * 0.3, cy = y0 + (y1 - y0) * 0.42;
      if (th > 0.1) this.ring(c, cy, z, r, bar(th * 0.5, th * 0.5), 10);
      if (fill) { for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28318 + 0.5236; this.ring(c + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6, z, r * 0.3, bar(0.05, 0.08), 8); } for (const s of [-1, 1]) this.sweep(arch(half * 0.42, y0 + (cy - y0) * 0.1, 1, 5).map(p => [p[0] + c + s * half * 0.56, p[1], z]), [0, 0, 1], bar(0.07, 0.09)); }
    },
    // Pierced parapet: rail, plinth and a run of little arches.
    balustrade(u0, u1, y, h, z, hi = true) {
      this.box(u0, y + h - 0.18, z - 0.16, u1, y + h, z + 0.16);
      this.box(u0, y, z - 0.14, u1, y + 0.14, z + 0.14);
      const n = Math.max(1, Math.round((u1 - u0) / (hi ? 0.95 : 2.2))), w = (u1 - u0) / n;
      for (let i = 0; i <= n; i++) this.box(u0 + i * w - 0.07, y + 0.14, z - 0.09, u0 + i * w + 0.07, y + h - 0.18, z + 0.09, 'td');
      if (hi) for (let i = 0; i < n; i++) this.sweep(arch(w - 0.1, y + h * 0.42, 0.8, 3).map(p => [p[0] + u0 + (i + 0.5) * w, p[1], z]), [0, 0, 1], EV.rect(0.05, 0.07));
    },
    // Standing robed figure, facing +Z of the current frame.
    saint(x, y, z, h, seed = 0) {
      const s = h / 1.8, w = (a, j) => 1 + 0.09 * Math.sin(a * 7 + seed + j * 0.5) * (1 - j / 9);
      this.with(M.mul(M.trans(x, y, z), M.scale(s)), () => {
        this.lathe([[0.3, 0], [0.27, 0.35], [0.24, 0.8], [0.27, 1.15], [0.29, 1.35], [0.2, 1.5], [0.08, 1.55], [0.07, 1.58]], 9, w);
        this.lathe([[0.05, 1.54], [0.12, 1.62], [0.13, 1.72], [0.09, 1.82], [0.0, 1.86]], 7);
        this.box(-0.16, 1.0, 0.18, 0.16, 1.2, 0.34);
      });
    },
  });
})();
