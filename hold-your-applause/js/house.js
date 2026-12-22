// The theatre: one static mesh with a material id per vertex, plus instanced seats, bulbs and falling plaster.
'use strict';

const MAT = { plaster: 0, frieze: 1, gilt: 2, damask: 3, curtain: 4, seat: 5, planks: 6, black: 7, fresco: 8, bulb: 9, moulding: 10, carpet: 11, sign: 12, exit: 13, brass: 14 };

class MeshBuilder {
  constructor() { this.v = []; this.i = []; this.n = 0; }
  // Position, normal, uv, material, occlusion, tint.
  vert(p, n, u, v, mat, ao = 1, tint = 0) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], u, v, mat, ao, tint); return this.n++; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // Grid over (s, t) in [0,1]^2. f returns {p, u, v, mat, ao, tint}; normals come from finite differences of f.
  grid(nu, nv, f, flip = false) {
    const id = [], e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv, a = f(s, t);
      const s1 = Math.min(s + e, 1), s0 = Math.max(s - e, 0), t1 = Math.min(t + e, 1), t0 = Math.max(t - e, 0);
      let n = V.norm(V.cross(V.sub(f(s1, t).p, f(s0, t).p), V.sub(f(s, t1).p, f(s, t0).p)));
      if (flip) n = V.mul(n, -1);
      id.push(this.vert(a.p, n, a.u, a.v, a.mat, a.ao ?? 1, a.tint ?? 0));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      if (flip) this.quad(id[a], id[a + nu + 1], id[a + nu + 2], id[a + 1]); else this.quad(id[a], id[a + 1], id[a + nu + 2], id[a + nu + 1]);
    }
  }
  // Surface of revolution around an axis at c. prof: [[r, y], ...]. Flat rings are fine.
  lathe(c, prof, seg, mat, ao = 1, tint = 0, uk = 1) {
    let vy = 0;
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l;
      const row = [];
      for (let i = 0; i <= seg; i++) {
        const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a), n = [ca * nr, ny, sa * nr];
        row.push(this.vert([c[0] + ca * r0, c[1] + y0, c[2] + sa * r0], n, i / seg * uk, vy, mat, ao, tint),
          this.vert([c[0] + ca * r1, c[1] + y1, c[2] + sa * r1], n, i / seg * uk, vy + l, mat, ao, tint));
      }
      for (let i = 0; i < seg; i++) this.quad(row[i * 2], row[i * 2 + 1], row[i * 2 + 3], row[i * 2 + 2]);
      vy += l;
    }
  }
}

const House = {
  // Point on the horseshoe at arc parameter s in [0,1], pushed `off` metres outside the rail.
  U: { L1: HOUSE.CZ - HOUSE.Z0, get L() { return this.L1 * 2 + Math.PI * HOUSE.R; } },
  curve(s, off) {
    const { R, CZ, Z0 } = HOUSE, { L1, L } = this.U, d = s * L, r = R + off;
    if (d < L1) return [-r, Z0 + d, 1, 0];           // left side; last two are the inward normal
    if (d > L - L1) return [r, Z0 + (L - d), -1, 0];
    const a = (d - L1) / R; // 0 at left, PI at right
    return [-Math.cos(a) * r, CZ + Math.sin(a) * r, Math.cos(a), -Math.sin(a)];
  },
  // Sweeps profile segments around the horseshoe. prof: [{o, y, v}], each consecutive pair becomes a strip.
  sweep(b, prof, mat, { seg = 96, ao = null, tint = 0, s0 = 0, s1 = 1, uscale = 1 } = {}) {
    const L = this.U.L;
    // Smooth normals across the profile except at points flagged `hard`.
    const nseg = prof.length - 1, sn = [];
    for (let k = 0; k < nseg; k++) { const a = prof[k], c = prof[k + 1], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; sn.push([(c[1] - a[1]) / l, -(c[0] - a[0]) / l]); }
    let vv = 0;
    for (let k = 0; k < nseg; k++) {
      const a = prof[k], c = prof[k + 1], l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const nm = (q, m) => { if (prof[q][3] || m < 0 || m >= nseg) return sn[k]; const x = sn[k][0] + sn[m][0], y = sn[k][1] + sn[m][1], d = Math.hypot(x, y) || 1; return [x / d, y / d]; };
      const n0 = nm(k, k - 1), n1 = nm(k + 1, k + 1), v0 = a[2] ?? vv, v1 = c[2] ?? vv + l; vv += l;
      let last = null;
      for (let i = 0; i <= seg; i++) {
        const s = mix(s0, s1, i / seg), P0 = this.curve(s, a[0]), P1 = this.curve(s, c[0]);
        // Profile normal: x component points outward from the rail, so flip onto the inward direction.
        const N = n => [-n[0] * -P0[2] * -1, n[1], -n[0] * -P0[3] * -1];
        const u = s * L * uscale, ao0 = ao ? ao(a[0], a[1]) : 1, ao1 = ao ? ao(c[0], c[1]) : 1;
        const A = b.vert([P0[0], a[1], P0[1]], N(n0), u, v0, mat, ao0, tint), B = b.vert([P1[0], c[1], P1[1]], N(n1), u, v1, mat, ao1, tint);
        if (last) b.quad(last[0], A, B, last[1]);
        last = [A, B];
      }
    }
  },
  opening(t) { // proscenium outline, t in [0,1] from stage left up and over; returns [x, y, nx, ny] (n points away from the opening)
    const w = 6.6, y0 = HOUSE.STAGE, ys = 7.4, h = 3.0, side = ys - y0, arc = 17.2, L = side * 2 + arc; let d = t * L;
    if (d < side) return [-w, y0 + d, -1, 0];
    if (d > L - side) return [w, y0 + (L - d), 1, 0];
    const a = Math.PI * (d - side) / arc, c = Math.cos(a), s = Math.sin(a), e = 0.72; // squashed superellipse
    const x = -w * Math.sign(c) * Math.pow(Math.abs(c), e), y = ys + h * Math.pow(s, e);
    const nx = -Math.sign(c) * Math.pow(Math.abs(c), 2 - e) / w, ny = Math.pow(s, 2 - e) / h, l = Math.hypot(nx, ny) || 1;
    return [x, y, nx / l, ny / l];
  },

  build() {
    const b = new MeshBuilder(), { OUT, TIERS, TOP, STAGE, LIP, DOME, rake } = HOUSE, R = rng(9);
    // Outer wall with a dado, then a cove up to the ceiling.
    const under = (o, y) => { let a = 1; for (const T of TIERS) if (y < T - 1 && o > -0.4) a = Math.min(a, 0.25 + 0.75 * smooth(3.2, -0.3, o) + 0.12 * (T - 1 - y)); return clamp(a); };
    this.sweep(b, [[OUT, 0, 0], [OUT, 1.6, 0.67], [OUT, 14.0, 6]], MAT.damask, { ao: (o, y) => under(o - 0.4, y), uscale: 1 / 2.4 });
    const cove = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; cove.push([OUT - (1 - Math.cos(a)) * 1.5, 14.0 + Math.sin(a) * 1.5, i / 8]); }
    this.sweep(b, [[OUT, 13.75, 0], [OUT - 0.16, 13.82, .2], [OUT - 0.16, 13.98, .8], [OUT, 14.02, 1]], MAT.moulding, { uscale: 0.6 });
    this.sweep(b, cove, MAT.plaster, { uscale: 0.35 });
    const marks = [0, b.i.length];
    // Balconies.
    for (let k = 0; k < 3; k++) {
      const T = TIERS[k], belly = [];
      // Bombé parapet front.
      for (let i = 0; i <= 10; i++) { const t = i / 10; belly.push([-0.34 * Math.sin(Math.PI * Math.pow(t, 0.75)) - 0.02, mix(T - 0.98, T - 0.06, t), t]); }
      this.sweep(b, belly, MAT.frieze, { seg: 120, uscale: 1 / 2.42 });
      this.sweep(b, [[-0.02, T - 1.16, 0], [-0.16, T - 1.13, .3], [-0.16, T - 1.0, .8], [-0.02, T - 0.97, 1]], MAT.moulding, { uscale: 0.55 });
      this.sweep(b, [[-0.05, T - 0.07, 0], [-0.14, T - 0.03, .1], [-0.13, T + 0.05, .2], [0, T + 0.1, .3], [0.2, T + 0.08, .4], [0.24, T - 0.02, .5], [0.2, T - 0.85, 1]], MAT.seat, { tint: 1 });
      const steps = [[0.2, T - 0.85, 0, 1]];
      for (let r = 1; r < 4; r++) steps.push([0.05 + r * 0.95, T - 0.85 + (r - 1) * 0.48, , 1], [0.05 + r * 0.95, T - 0.85 + r * 0.48, , 1]);
      steps.push([OUT, T - 0.85 + 3 * 0.48, , 1]);
      this.sweep(b, steps, MAT.carpet, { ao: () => 0.35 });
      this.sweep(b, [[OUT, T - 1.42, 0], [2, T - 1.38, 1], [0.5, T - 1.28, 1.6], [-0.02, T - 1.16, 2]], MAT.plaster, { ao: (o) => 0.35 + 0.5 * smooth(3.5, -0.2, o), tint: 0.4, uscale: 0.35 });
    }
    marks.push(b.i.length);
    // Ceiling with its dome. Triangles outside the walls are dropped.
    {
      const n = 72, id = new Map(), at = (i, j) => { const x = (i / n - .5) * 27.6, z = HOUSE.Z0 + j / n * 31.2; return [x, z]; };
      const yOf = (x, z) => { const d = Math.hypot(x - DOME[0], z - DOME[1]) / DOME[2]; return TOP + (d < 1 ? 2.4 * Math.sqrt(1 - d * d * 0.98) : 0) + 0.02; };
      const get = (i, j) => { const k = j * 100 + i; if (id.has(k)) return id.get(k); const [x, z] = at(i, j), e = .05;
        const N = V.norm([(yOf(x + e, z) - yOf(x - e, z)) / (2 * e), -1, (yOf(x, z + e) - yOf(x, z - e)) / (2 * e)]);
        const r = b.vert([x, yOf(x, z), z], N, x / 7, z / 7, MAT.fresco, 1); id.set(k, r); return r; };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [x, z] = at(i + .5, j + .5); if (HOUSE.rail(x, z) > OUT - 1.0) continue; b.quad(get(i, j), get(i + 1, j), get(i + 1, j + 1), get(i, j + 1)); }
      // Ring mouldings.
      for (const [rr, h, w] of [[DOME[2], .34, .5], [DOME[2] + 1.1, .16, .24]]) b.grid(96, 8, (s, t) => { const a = s * TAU, q = t * Math.PI, r = rr + Math.cos(q) * w * .5, y = TOP + .05 - Math.sin(q) * h; return { p: [DOME[0] + Math.cos(a) * r, y, DOME[1] + Math.sin(a) * r], u: s * 14, v: t, mat: MAT.moulding }; }, true);
    }
    // Proscenium wall.
    {
      const seg = 110, rings = 5, id = [];
      for (let i = 0; i <= seg; i++) {
        const [x, y] = this.opening(i / seg), cy = 4.4; const dx = x || 1e-6, dy = y - cy;
        const k = Math.min(Math.abs(13.9 / dx), dy > 0 ? (TOP + .3 - cy) / dy : (cy - 1.1) / -dy);
        for (let r = 0; r <= rings; r++) { const f = r / rings, X = dx * mix(1, k, f), Y = cy + dy * mix(1, k, f); id.push(b.vert([X, Y, HOUSE.Z0], [0, 0, 1], X / 2.4, Y / 2.4, Y < 2.9 ? MAT.damask : MAT.damask, 1)); }
      }
      for (let i = 0; i < seg; i++) for (let r = 0; r < rings; r++) { const a = i * (rings + 1) + r; b.quad(id[a], id[a + 1], id[a + rings + 2], id[a + rings + 1]); }
      // Frame: outer egg-and-dart, a wide acanthus band, an inner roll, then the reveal going back.
      const strip = (prof, mat, us, seg = 150) => b.grid(seg, prof.length - 1 > 6 ? prof.length - 1 : 8, (s, t) => {
        const [x, y, nx, ny] = this.opening(s), f = t * (prof.length - 1), k = Math.min(prof.length - 2, Math.floor(f)), o = mix(prof[k][0], prof[k + 1][0], f - k), z = mix(prof[k][1], prof[k + 1][1], f - k);
        return { p: [x + nx * o, y + ny * o, HOUSE.Z0 + z], u: s * 29 * us, v: t, mat };
      });
      strip([[1.36, 0], [1.34, .16], [1.24, .24], [1.12, .2], [1.08, .06]], MAT.moulding, .5);
      strip([[1.08, .06], [.9, .16], [.65, .24], [.4, .2], [.2, .06]], MAT.frieze, 1 / 2.2);
      strip([[.22, .06], [.2, .2], [.1, .3], [-.04, .26], [-.1, .1]], MAT.moulding, .7);
      strip([[-.1, .1], [-.1, -.5], [-.05, -1.2]], MAT.gilt, .5);
    }
    marks.push(b.i.length);
    // Lit sign over the arch: gilt case and a glass face drawn from a texture.
    {
      const cx = 0, cy = 11.65, w = 2.5, h = .62, z = HOUSE.Z0 + .75;
      const face = (p, u, v, mat, tint = 0) => { const n = V.norm(V.cross(V.sub(p[1], p[0]), V.sub(p[3], p[0]))); const q = p.map((P, i) => b.vert(P, n, u[i], v[i], mat, 1, tint)); b.quad(...q); };
      face([[cx - w, cy - h, z], [cx + w, cy - h, z], [cx + w, cy + h, z], [cx - w, cy + h, z]], [0, 1, 1, 0], [0, 0, 1, 1], MAT.sign);
      const W = w + .14, H = h + .14, z0 = HOUSE.Z0;
      for (const [x0, y0, x1, y1] of [[-W, -H, W, -h], [-W, h, W, H], [-W, -h, -w, h], [w, -h, W, h]]) face([[cx + x0, cy + y0, z + .05], [cx + x1, cy + y0, z + .05], [cx + x1, cy + y1, z + .05], [cx + x0, cy + y1, z + .05]], [0, 2, 2, 0], [0, 0, .3, .3], MAT.gilt);
      face([[-W, cy - H, z0], [W, cy - H, z0], [W, cy - H, z + .05], [-W, cy - H, z + .05]], [0, 2, 2, 0], [0, 0, .3, .3], MAT.gilt);
      face([[W, cy - H, z0], [W, cy + H, z0], [W, cy + H, z + .05], [W, cy - H, z + .05]], [0, 2, 2, 0], [0, 0, .3, .3], MAT.gilt);
      face([[-W, cy + H, z0], [-W, cy - H, z0], [-W, cy - H, z + .05], [-W, cy + H, z + .05]], [0, 2, 2, 0], [0, 0, .3, .3], MAT.gilt);
      face([[W, cy + H, z0], [-W, cy + H, z0], [-W, cy + H, z + .05], [W, cy + H, z + .05]], [0, 2, 2, 0], [0, 0, .3, .3], MAT.gilt);
    }
    // Stage: boards, apron front, wings, and the back curtain.
    const lip = x => LIP - 0.012 * x * x;
    b.grid(28, 14, (s, t) => { const x = mix(-9, 9, s), z = mix(-9.5, Math.abs(x) < 6.7 ? lip(x) : HOUSE.Z0, t); return { p: [x, STAGE, z], u: x / 2.2, v: z / 2.2, mat: MAT.planks, ao: 1 }; }, true);
    b.grid(40, 3, (s, t) => { const x = mix(-6.7, 6.7, s); return { p: [x, t * STAGE, lip(x)], u: x / 2.42, v: t, mat: MAT.frieze, ao: .3 + t * .5 }; });
    b.grid(1, 1, (s, t) => ({ p: [mix(-13.9, -6.6, s), t * STAGE, HOUSE.Z0], u: s * 3, v: t, mat: MAT.damask, ao: .4 }));
    b.grid(1, 1, (s, t) => ({ p: [mix(6.6, 13.9, s), t * STAGE, HOUSE.Z0], u: s * 3, v: t, mat: MAT.damask, ao: .4 }));
    b.grid(1, 1, (s, t) => ({ p: [-9, mix(STAGE, 13, t), mix(-9.5, .55, s)], u: 0, v: 0, mat: MAT.black }), true);
    b.grid(1, 1, (s, t) => ({ p: [9, mix(STAGE, 13, t), mix(-9.5, .55, s)], u: 0, v: 0, mat: MAT.black }));
    b.grid(1, 1, (s, t) => ({ p: [mix(-9, 9, s), 13, mix(-9.5, .55, t)], u: 0, v: 0, mat: MAT.black }));
    const pleat = (x, k) => Math.sin(x * k) * .5 + Math.sin(x * k * 2.13 + 1.3) * .22 + Math.sin(x * k * .37 + .4) * .35;
    b.grid(260, 14, (s, t) => { const x = mix(-9, 9, s), y = mix(STAGE + .02, 13, t), a = mix(.34, .2, t); return { p: [x, y, -7.6 + pleat(x + .12 * Math.sin(y * .5 + x), 4.6) * a], u: x / 2, v: y / 2, mat: MAT.curtain, ao: .65 + .35 * sat01(.5 + pleat(x + .12 * Math.sin(y * .5 + x), 4.6) * .7) }; });
    function sat01(x) { return clamp(x); }
    // Tied-back tabs either side.
    for (const sg of [-1, 1]) b.grid(70, 36, (s, t) => {
      const y = mix(STAGE + .02, 10.2, t), tie = Math.exp(-Math.pow((y - 3.9) / 1.5, 2)), wide = mix(1.55, .42, tie) * (y > 3.9 ? 1 + (y - 3.9) * .12 : .72);
      const x = sg * (6.95 - s * wide), f = Math.sin(s * 34 + Math.sin(y * .8) * .5) * mix(.16, .06, tie) + Math.sin(s * 13) * .1;
      return { p: [x, y, -.72 + f + .1 * tie], u: s * 1.2, v: y / 2, mat: MAT.curtain, ao: .55 + .45 * clamp(.5 + f * 3) };
    }, sg > 0);
    for (const sg of [-1, 1]) b.grid(20, 8, (s, t) => { const a = s * Math.PI, q = t * TAU; return { p: [sg * (6.75 - .28 * Math.sin(a) - .15), 3.9 + .05 * Math.sin(q) - .1 * Math.sin(a), -.72 + .34 * Math.cos(a) + .05 * Math.cos(q)], u: s, v: t, mat: MAT.gilt }; }, sg > 0);
    // Swagged valance across the arch.
    const SW = 5;
    for (let k = 0; k < SW; k++) {
      const x0 = mix(-6.9, 6.9, k / SW), x1 = mix(-6.9, 6.9, (k + 1) / SW), top = 10.7;
      b.grid(44, 26, (s, t) => {
        const c = 4 * s * (1 - s), drop = mix(.75, 1.95, Math.pow(c, .8)), y = top - t * (drop + .5) - .22 * Math.sin((k + .5) / SW * Math.PI) * -1;
        const ph = t * 6.2 * TAU / 2 + c * .4, f = Math.sin(ph) * .13 * c * Math.min(1, t * 3) + Math.sin(s * 40) * .03 * (1 - c);
        return { p: [mix(x0, x1, s), y, -.35 + .34 * c * Math.sin(Math.PI * Math.min(1, t * .75 + .1)) + f], u: s, v: t, mat: MAT.curtain, ao: .55 + .45 * clamp(.6 + f * 3.2), tint: t > .955 ? 1 : 0 };
      }, true);
      for (const x of k ? [x0] : []) b.lathe([x, 7.6, -.12], [[.02, 0], [.1, .05], [.14, .2], [.06, .42], [.1, .5], [.05, .6], [.03, 1.8]], 10, MAT.gilt);
    }
    // Columns holding the balconies, and globe bulbs along the fronts.
    const cols = [], bulbs = [];
    for (let i = 0; i < 15; i++) {
      const s = mix(.075, .925, i / 14), [x, z] = this.curve(s, .42);
      for (let k = 0; k < 3; k++) {
        const y0 = k ? TIERS[k - 1] - .85 : rake(z), y1 = TIERS[k] - 1.26;
        b.lathe([x, 0, z], [[.17, y0], [.17, y0 + .22], [.12, y0 + .3], [.085, y0 + .42], [.07, y1 - .62], [.11, y1 - .56], [.08, y1 - .5], [.12, y1 - .3], [.2, y1 - .1], [.23, y1]], 10, MAT.gilt, .8);
      }
    }
    for (let k = 0; k < 3; k++) for (let i = 0; i < 30; i++) {
      const [x, z] = this.curve((i + .5) / 30, -.56), dead = R() < .17 ? 1 : 0, y = TIERS[k] - .34;
      for (const [dx, dy] of [[-.15, 0], [.15, 0], [0, -.16]]) { const [nx, nz] = [this.curve((i + .5) / 30, 0)[2], this.curve((i + .5) / 30, 0)[3]]; bulbs.push([x - nz * dx, y + dy, z + nx * dx, .062, dead || R() < .08 ? 1 : 0, R()]); }
    }
    // Footlight shells.
    for (let i = 0; i < 17; i++) {
      const x = mix(-5.9, 5.9, i / 16), z = lip(x) - .16;
      b.grid(10, 6, (s, t) => { const a = s * Math.PI, q = t * Math.PI * .5; return { p: [x + Math.cos(a) * .2 * Math.cos(q * .4), STAGE + Math.sin(a) * .24 * Math.cos(q * .3), z + .1 - Math.sin(a) * Math.sin(q) * -.06], u: s, v: t, mat: MAT.gilt }; });
      bulbs.push([x, STAGE + .1, z - .04, .055, R() < .15 ? 1 : 0, R() + 2]);
    }
    // Projection booth window at the back of the gods.
    b.grid(1, 1, (s, t) => ({ p: [mix(.9, -.9, s), mix(12.6, 13.4, t), 31.62], u: s, v: t, mat: MAT.bulb, tint: 1 }));
    // Stalls floor.
    b.grid(24, 40, (s, t) => { const z = mix(.4, 31.9, t), x = mix(-14, 14, s); return { p: [x, rake(z), z], u: x / 2, v: z / 2, mat: MAT.carpet, ao: .3 }; }, true);
    // Exit signs under the first balcony.
    for (const s of [.16, .36, .64, .84]) { const [x, z, nx, nz] = this.curve(s, OUT - .06), tx = -nz, tz = nx, y = 3.05; const q = [[-.42, -.14], [.42, -.14], [.42, .14], [-.42, .14]].map(([a, c], i) => b.vert([x + tx * a, y + c, z + tz * a], [nx, 0, nz], [0, 1, 1, 0][i], [0, 0, 1, 1][i], MAT.exit)); b.quad(...q); }

    const gl = GLX.gl, buf = GLX.buffer(new Float32Array(b.v)), S = 44, f = gl.FLOAT;
    this.mesh = GLX.vao([[0, 3, f, false, S, 0, 0, buf], [1, 3, f, false, S, 12, 0, buf], [2, 2, f, false, S, 24, 0, buf], [3, 3, f, false, S, 32, 0, buf]], new Uint32Array(b.i));
    marks.push(b.i.length); this.verts = b.n; this.order = [1, 3, 0, 2].map(k => [marks[k], marks[k + 1] - marks[k]]); // balconies and stage first, then the walls and ceiling behind them

    // Seat: a buttoned back, a cushion and two arms, instanced under the stalls crowd.
    const q = new MeshBuilder();
    q.grid(6, 6, (s, t) => { const a = s * TAU / 2, w = .27 * (1 - .12 * t * t); return { p: [-Math.cos(a) * w, mix(.36, .96 + .05 * Math.sin(a), t), .24 + Math.sin(a) * .075 + t * .05], u: s, v: t, mat: MAT.seat, ao: .35 + .65 * t }; });
    q.grid(6, 5, (s, t) => { return { p: [mix(.27, -.27, s) * (1 - .12 * t * t), mix(.36, .96 + .05 * Math.sin(s * Math.PI), t), .235 + t * .05 - .02 * Math.sin(s * Math.PI)], u: s, v: t, mat: MAT.seat, ao: .3 + .7 * t }; });
    for (const x of [-.29, .29]) q.lathe([x, 0, .1], [[.03, 0], [.03, .55], [.05, .6], [0, .64]], 6, MAT.brass, .5);
    const sb = GLX.buffer(new Float32Array(q.v)); this.seatInst = GLX.buffer(new Float32Array(4));
    this.seat = GLX.vao([[0, 3, f, false, S, 0, 0, sb], [1, 3, f, false, S, 12, 0, sb], [2, 2, f, false, S, 24, 0, sb], [3, 3, f, false, S, 32, 0, sb], [4, 4, f, false, 0, 0, 1, this.seatInst]], new Uint32Array(q.i));

    // Bulbs: low-poly spheres, instanced; the same instances also drive soft halos.
    const g = new MeshBuilder(); g.lathe([0, 0, 0], [[0, -1], [.6, -.8], [.95, -.31], [.95, .31], [.6, .8], [0, 1]], 8, MAT.bulb);
    const gb = GLX.buffer(new Float32Array(g.v)); this.bulbData = new Float32Array(bulbs.flat()); const bi = GLX.buffer(this.bulbData);
    this.bulb = GLX.vao([[0, 3, f, false, S, 0, 0, gb], [4, 4, f, false, 24, 0, 1, bi], [5, 2, f, false, 24, 16, 1, bi]], new Uint32Array(g.i));
    this.halo = GLX.vao([[4, 4, f, false, 24, 0, 1, bi], [5, 2, f, false, 24, 16, 1, bi]]);
    this.nBulbs = bulbs.length;
    this._chandelier(); this._programs(); this._sign();
  },

  setSeats(list) { const gl = GLX.gl, d = new Float32Array(list.flat()); gl.bindBuffer(gl.ARRAY_BUFFER, this.seatInst); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); this.nSeats = list.length; },

  _chandelier() {
    // Hung at the origin, extending down. Rings of arms, candles as bulbs, strings of drops.
    const b = new MeshBuilder(), gl = GLX.gl, f = gl.FLOAT, bulbs = [], drops = [];
    b.lathe([0, 0, 0], [[.03, 3.2], [.03, .3], [.1, .25], [.16, .1], [.07, -.1], [.2, -.3], [.28, -.5], [.12, -.8], [.2, -1.1], [.34, -1.35], [.2, -1.65], [.05, -1.85], [0, -1.95]], 14, MAT.gilt);
    for (const [n, r, y, h] of [[16, 1.75, -1.15, .55], [10, 1.05, -.45, .5]]) for (let i = 0; i < n; i++) {
      const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a);
      b.grid(10, 5, (u, v) => { const q = v * TAU, t = u, R0 = mix(.15, r, t), yy = y - h * Math.sin(t * Math.PI) * .7 * (1 - t * .3), w = .028; return { p: [c * R0 - s * Math.cos(q) * w, yy + Math.sin(q) * w, s * R0 + c * Math.cos(q) * w], u: t, v, mat: MAT.gilt }; });
      b.lathe([c * r, y, s * r], [[.02, -.02], [.1, .02], [.04, .04], [.026, .06], [.026, .2]], 7, MAT.gilt); bulbs.push([c * r, y + .26, s * r, .055, 0, i * .37 % 1]);
      for (let k = 0; k <= 10; k++) { const a2 = (i + k / 10) / n * TAU, sag = .28 * Math.sin(k / 10 * Math.PI); drops.push([Math.cos(a2) * r, y - .02 - sag, Math.sin(a2) * r, .036]); }
      for (let k = 1; k < 4; k++) drops.push([c * r, y - .09 * k, s * r, .03 + .008 * k]);
    }
    for (let j = 0; j < 9; j++) { const r = 1.5 * Math.sqrt(1 - Math.pow(j / 9, 2)) * .82, n = Math.max(6, Math.round(r * 24)); for (let i = 0; i < n; i++) { const a = (i + (j & 1) * .5) / n * TAU; drops.push([Math.cos(a) * r, -1.5 - j * .13, Math.sin(a) * r, .045]); } }
    const S = 44, cb = GLX.buffer(new Float32Array(b.v));
    this.chand = GLX.vao([[0, 3, f, false, S, 0, 0, cb], [1, 3, f, false, S, 12, 0, cb], [2, 2, f, false, S, 24, 0, cb], [3, 3, f, false, S, 32, 0, cb]], new Uint32Array(b.i));
    const o = new MeshBuilder(); o.lathe([0, 0, 0], [[0, -1.5], [.75, -.35], [.55, .35], [0, 1]], 5, MAT.brass);
    const ob = GLX.buffer(new Float32Array(o.v)), di = GLX.buffer(new Float32Array(drops.flat()));
    this.drops = GLX.vao([[0, 3, f, false, S, 0, 0, ob], [1, 3, f, false, S, 12, 0, ob], [4, 4, f, false, 0, 0, 1, di]], new Uint32Array(o.i)); this.nDrops = drops.length;
    const g = new MeshBuilder(); g.lathe([0, 0, 0], [[0, -1], [.8, -.5], [.8, .3], [.3, 1.2], [0, 1.9]], 7, MAT.bulb);
    const gb = GLX.buffer(new Float32Array(g.v)), bi = GLX.buffer(new Float32Array(bulbs.flat()));
    this.cbulb = GLX.vao([[0, 3, f, false, S, 0, 0, gb], [4, 4, f, false, 24, 0, 1, bi], [5, 2, f, false, 24, 16, 1, bi]], new Uint32Array(g.i));
    this.chalo = GLX.vao([[4, 4, f, false, 24, 0, 1, bi], [5, 2, f, false, 24, 16, 1, bi]]); this.nCBulbs = bulbs.length;
  },

  _sign() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 256); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '900 178px "Arial Narrow","Liberation Sans Narrow","Nimbus Sans Narrow",Impact,"Arial Black",sans-serif';
    const w = x.measureText('APPLAUSE').width; x.save(); x.translate(512, 138); x.scale(Math.min(1.5, 900 / w), 1.05); x.fillText('APPLAUSE', 0, 0); x.restore();
    const gl = GLX.gl; this.signTex = gl.createTexture(); GLX.tex(5, gl.TEXTURE_2D, this.signTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  },

  _programs() {
    const VS = GL_FRAME + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUV; layout(location=3) in vec3 aM;
#ifdef INST
layout(location=4) in vec4 aI;
#endif
out vec3 vP; out vec3 vN; out vec2 vUV; out vec3 vM; uniform mat4 uModel;
void main(){ vec3 p = aP, n = aN; vUV = aUV; vM = aM;
#ifdef INST
  float c = cos(aI.w), s = sin(aI.w); p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z) + aI.xyz; n = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z);
#else
  p = (uModel * vec4(p, 1.)).xyz; n = mat3(uModel) * n;
#endif
  vP = p; vN = n; gl_Position = uVP * vec4(p, 1.); }`;
    const FS = GL_LIGHT + `
in vec3 vP; in vec3 vN; in vec2 vUV; in vec3 vM; out vec4 o; uniform sampler2D uB;
vec3 bump(vec3 N, vec2 uv, vec4 t, float k){ vec3 dp1 = dFdx(vP), dp2 = dFdy(vP); vec2 d1 = dFdx(uv), d2 = dFdy(uv); vec3 a = cross(dp2, N), b = cross(N, dp1);
  vec3 T = a * d1.x + b * d2.x, B = a * d1.y + b * d2.y; float m = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); vec2 n = (t.rg * 2. - 1.) * k; return normalize(N + (T * n.x + B * n.y) * m); }
void main(){
  vec3 P = vP, N = normalize(vN); if (dot(N, uCam.xyz - P) < 0.) N = -N; int m = int(vM.x + .5); vec2 uv = vUV; float ao = vM.y;
  vec3 alb = vec3(.5), em = vec3(0.); float rough = .8, metal = 0., sheen = 0.; vec4 t; float g = texture(uNoise, P.xz * .021 + P.y * .013).r, g2 = texture(uNoise, P.xy * .0061 + P.z * .0043).g;
  const vec3 PIST = vec3(.40, .56, .44), SALM = vec3(.66, .33, .26), GOLD = vec3(.83, .56, .22);
  if (m == 0) { t = texture(uMats, vec3(uv, 0.)); alb = mix(PIST, vec3(.62, .55, .42), g2 * .4); alb = mix(alb, SALM * .7, t.a * .85); N = bump(N, uv, t, .8); rough = .85; }
  else if (m == 1) { t = texture(uMats, vec3(uv, 1.)); vec4 w = texture(uMats, vec3(uv * .7 + .3, 0.)); float gi = t.a * (1. - .75 * w.a * smoothstep(.35, .6, g2)); N = bump(N, uv, t, 1.25);
    alb = mix(mix(PIST * 1.05, SALM, .25 * w.a), GOLD, gi); metal = gi * .92; rough = mix(.8, .34 + .2 * g, gi); ao *= mix(.45, 1.15, smoothstep(.46, .85, t.b)); alb *= mix(.75, 1., g); }
  else if (m == 2 || m == 14) { alb = GOLD * mix(.75, 1., g); metal = .95; rough = .32 + .2 * g; }
  else if (m == 3) { t = texture(uMats, vec3(uv * 1.5, 2.)); vec4 w = texture(uMats, vec3(uv * .5, 0.)); alb = mix(uWall.rgb, uWall.rgb * 1.32 + .075, t.a); rough = mix(.85, .5, t.a); N = bump(N, uv, t, .5);
    float peel = smoothstep(.35, .75, w.a) * smoothstep(.30, .62, g2 + .1 * sin(P.x)); alb = mix(alb, PIST * .8, peel); alb *= mix(.6, 1., smoothstep(0., 3., P.y)); }
  else if (m == 4) { t = texture(uMats, vec3(uv * 2., 3.)); alb = mix(uCurt.rgb, uCurt.rgb * 1.4 + .005, g) ; if (vM.z > .5) { alb = GOLD * .8; metal = .4; } sheen = .75; rough = .62; float f = pow(1. - clamp(dot(N, normalize(uCam.xyz - P)), 0., 1.), 2.5); alb += uCurt.rgb * f * 1.5; }
  else if (m == 5) { t = texture(uMats, vec3(uv, 3.)); alb = mix(vec3(.52, .31, .06), vec3(.60, .38, .09), g); if (vM.z > .5) alb = mix(vec3(.33, .05, .07), vec3(.42, .08, .09), g); sheen = .6; rough = .7; float f = pow(1. - clamp(dot(N, normalize(uCam.xyz - P)), 0., 1.), 2.); alb *= 1. + f; }
  else if (m == 6) { t = texture(uMats, vec3(uv.yx, 4.)); t.rg = t.gr; alb = mix(vec3(.16, .085, .045), vec3(.36, .21, .115), t.a); N = bump(N, uv, t, .5); rough = .38 + .3 * g2; }
  else if (m == 7) { alb = vec3(.012); rough = .95; }
  else if (m == 8) { // painted sky, flaking; torn open where the Leader leaves
    vec2 h = P.xz - uHole.xy; float hr = length(h) - holeR(h); if (uHole.z > .05 && hr < 0.) discard;
    t = texture(uMats, vec3(uv, 7.)); float d = length(P.xz - vec2(0., 12.5)); float cl = t.a; vec3 sky = mix(vec3(.17, .36, .50), vec3(.32, .50, .56), smoothstep(6., 0., d)); alb = mix(sky, vec3(.80, .52, .44), cl * .8); alb = mix(alb, vec3(.85, .74, .55), smoothstep(.6, 1., cl) * .5);
    vec4 w = texture(uMats, vec3(uv * 1.7, 0.)); alb = mix(alb, vec3(.42, .37, .30), smoothstep(.4, .8, w.a) * smoothstep(.45, .6, g2)); N = bump(N, uv, t, .4); if (d > 6.3) { float st = step(.5, fract(atan(P.x, P.z - 12.5) * 24. / 6.2832)); alb = mix(PIST * .9, mix(PIST, SALM, .5), st * .4); if (d > 7.6) alb = PIST * mix(.7, 1., g); alb = mix(alb, vec3(.42, .30, .24), w.a * .7); }
    if (uHole.z > .05) { float edge = smoothstep(.55, .0, hr); alb = mix(alb, vec3(.55, .48, .38) * (.6 + .5 * step(.5, fract(hr * 14. + g))), edge); ao *= mix(1., .6, edge); }
    rough = .9; }
  else if (m == 9) { em = vM.z > .5 ? uSpotC.rgb * .6 : vec3(1.); alb = vec3(0.); }
  else if (m == 10) { t = texture(uMats, vec3(uv, 6.)); N = bump(N, uv, t, 1.3); float w = smoothstep(.55, .8, g2 + .3 * g); alb = mix(GOLD * .95, PIST * .8, w); metal = .92 * (1. - w); rough = mix(.36, .8, w); ao *= mix(.4, 1.1, smoothstep(.45, .7, t.b)); }
  else if (m == 11) { t = texture(uMats, vec3(uv * 3., 3.)); alb = mix(vec3(.20, .035, .04), vec3(.12, .02, .03), t.a); rough = .95; }
  else if (m == 12) { float a = texture(uB, uv).r; vec3 on = mix(vec3(.02), uSign.rgb, 1.); em = mix(on * .22, vec3(.004), a) * (.8 + .2 * sin(uv.x * 3.14)); em = mix(vec3(.01, .004, .003) + uSign.rgb * .035, uSign.rgb * 1.15, a); alb = mix(vec3(.05, .012, .01), vec3(.5, .42, .36), a) * .5; rough = .15; }
  else if (m == 13) { vec2 q = abs(uv - .5); em = vec3(.02, .5, .18) * 1.1 * (1. - .7 * step(.42, max(q.x, q.y * .95))); vec2 r = fract(uv * vec2(4.6, 1.) - vec2(.3, 0.)); em *= mix(1., .15, step(.25, uv.y) * step(uv.y, .75) * step(.06, uv.x) * step(uv.x, .94) * step(.3, r.x)); alb = vec3(.02); }
#ifdef CHEAP
  vec3 c = shade(P, N, alb, max(rough, .5), metal * .6, ao, sheen);
#else
  vec3 c = shade(P, N, alb, rough, metal, ao, sheen);
#endif
  o = vec4(haze(c + em, P), 1.);
}`;
    this.prog = GLX.program('house', VS, FS);
    this.progSeat = GLX.program('seat', VS, FS, '#define INST\n#define LITE');
    // Bulbs, their halos, and the crystal drops.
    this.progBulb = GLX.program('bulb', `layout(location=0) in vec3 aP; layout(location=4) in vec4 aI; layout(location=5) in vec2 aJ; uniform mat4 uModel; uniform vec4 uTintB; out float vOn;
${GL_FRAME} void main(){ vec3 p = aP * aI.w + aI.xyz; vOn = aJ.x > .5 ? .03 : 1. - .5 * step(.985, hash1(floor(uCam.w * 14.) + aJ.y * 91.)) ; gl_Position = uVP * uModel * vec4(p, 1.); }`,
      `in float vOn; out vec4 o; uniform vec4 uTintB; void main(){ o = vec4(uTintB.rgb * vOn, 1.); }`);
    this.progHalo = GLX.program('halo', `layout(location=4) in vec4 aI; layout(location=5) in vec2 aJ; uniform mat4 uModel; out vec2 vQ; out float vOn; uniform vec2 uHS;
${GL_FRAME} void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vQ = q; vOn = aJ.x > .5 ? 0. : 1.; vec4 c = uVP * uModel * vec4(aI.xyz, 1.); c.xy += q * uHS * aI.w * 9.; c.z -= .1; gl_Position = c; }`,
      `in vec2 vQ; in float vOn; out vec4 o; uniform vec4 uTintB; void main(){ float r = length(vQ); float a = max(0., 1. - r); o = vec4(uTintB.rgb * vOn * a * a * a * .16, 0.); }`);
    this.progDrop = GLX.program('drop', `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=4) in vec4 aI; uniform mat4 uModel; out vec3 vP; out vec3 vN; out float vS;
${GL_FRAME} void main(){ vec3 p = aP * aI.w + aI.xyz; vP = (uModel * vec4(p, 1.)).xyz; vN = mat3(uModel) * aN; vS = hash1(aI.x * 17. + aI.z * 31. + aI.y * 7.); gl_Position = uVP * vec4(vP, 1.); }`,
      GL_LIGHT + `in vec3 vP; in vec3 vN; in float vS; out vec4 o; void main(){ vec3 Vv = normalize(uCam.xyz - vP), N = normalize(vN); vec3 r = refract(-Vv, N, .66); if (dot(r, r) < .1) r = reflect(-Vv, N); vec3 c = textureLod(uEnv, r, 1.).rgb * 1.1 + textureLod(uEnv, reflect(-Vv, N), 1.).rgb * .3;
  float tw = pow(sat(sin(dot(Vv, vec3(41., 67., 53.)) * 3. + vS * 40.)), 24.); c += tw * (uChC.rgb * 1.5 + uSpotC.rgb * .05) * vec3(1. + .4 * sin(vS * 9.), 1., 1. + .4 * cos(vS * 7.)); o = vec4(c, 1.); }`);
    this.progDepth = GLX.program('houseDepth', `layout(location=0) in vec3 aP; uniform mat4 uModel, uDVP; out vec3 vP; void main(){ vP = (uModel * vec4(aP, 1.)).xyz; gl_Position = uDVP * vec4(vP, 1.); }`,
      GL_FRAME + `in vec3 vP; out vec4 o; float hr(vec2 d){ float a = atan(d.y, d.x), s = uHole.w; return uHole.z * (1. + .16 * sin(a * 3. + s) + .11 * sin(a * 7. + s * 2.) + .07 * sin(a * 13. + s * 5.) + .05 * sin(a * 29.)); }
void main(){ if (vP.y > 15.4 && uHole.z > .05 && length(vP.xz - uHole.xy) < hr(vP.xz - uHole.xy)) discard; o = vec4(1.); }`);
  },

  ident: M.ident(),
  draw(env = false) {
    const gl = GLX.gl; GLX.tex(5, gl.TEXTURE_2D, this.signTex);
    gl.useProgram(this.prog.p); gl.uniformMatrix4fv(this.prog.u.uModel, false, this.ident);
    gl.bindVertexArray(this.mesh.v); for (const [a, n] of this.order) gl.drawElements(gl.TRIANGLES, n, this.mesh.itype, a * 4);
    if (this.chandOn) { gl.uniformMatrix4fv(this.prog.u.uModel, false, this.chandM); gl.bindVertexArray(this.chand.v); gl.drawElements(gl.TRIANGLES, this.chand.n, this.chand.itype, 0); }
    if (!env && this.nSeats) { gl.useProgram(this.progSeat.p); gl.bindVertexArray(this.seat.v); gl.drawElementsInstanced(gl.TRIANGLES, this.seat.n, this.seat.itype, 0, this.nSeats); }
    gl.useProgram(this.progBulb.p); gl.uniformMatrix4fv(this.progBulb.u.uModel, false, this.ident); gl.uniform4f(this.progBulb.u.uTintB, ...this.bulbCol, 1);
    gl.bindVertexArray(this.bulb.v); gl.drawElementsInstanced(gl.TRIANGLES, this.bulb.n, this.bulb.itype, 0, this.nBulbs);
    if (this.chandOn) {
      gl.uniformMatrix4fv(this.progBulb.u.uModel, false, this.chandM); gl.uniform4f(this.progBulb.u.uTintB, ...this.chandCol, 1); gl.bindVertexArray(this.cbulb.v); gl.drawElementsInstanced(gl.TRIANGLES, this.cbulb.n, this.cbulb.itype, 0, this.nCBulbs);
      if (!env) { gl.useProgram(this.progDrop.p); gl.uniformMatrix4fv(this.progDrop.u.uModel, false, this.chandM); gl.bindVertexArray(this.drops.v); gl.drawElementsInstanced(gl.TRIANGLES, this.drops.n, this.drops.itype, 0, this.nDrops); }
    }
  },
  drawHalos(sx, sy) {
    const gl = GLX.gl, p = this.progHalo; gl.useProgram(p.p); gl.uniform2f(p.u.uHS, sx, sy); gl.uniformMatrix4fv(p.u.uModel, false, this.ident); gl.uniform4f(p.u.uTintB, ...this.bulbCol, 1);
    gl.bindVertexArray(this.halo.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nBulbs);
    if (this.chandOn) { gl.uniformMatrix4fv(p.u.uModel, false, this.chandM); gl.uniform4f(p.u.uTintB, ...this.chandCol, 1); gl.bindVertexArray(this.chalo.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nCBulbs); }
  },
  drawDepth(vp) { const gl = GLX.gl; gl.useProgram(this.progDepth.p); gl.uniformMatrix4fv(this.progDepth.u.uDVP, false, vp); gl.uniformMatrix4fv(this.progDepth.u.uModel, false, this.ident); gl.bindVertexArray(this.mesh.v); gl.drawElements(gl.TRIANGLES, this.mesh.n, this.mesh.itype, 0); },
  bulbCol: [6, 3.6, 1.5], chandCol: [8, 5, 2.4], chandOn: true, chandM: M.trs([0, 14.2, 12.5]), nSeats: 0,
};
