/* Geometry: pasta letters swept along hand-drawn skeletons, the plate, the spoon, shakers. */
'use strict';
const Shapes = (() => {
  const TAU = Math.PI * 2;
  const arc = (cx, cy, rx, ry, a0, a1, n = 18) => { const o = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; o.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return o; };

  /* Each glyph: [width, ...strokes]. Cap height is 1, y runs down. Strokes are cut wherever the pen turns a sharp corner. */
  const G = {
    A: [.82, [[0, 1], [.41, 0]], [[.41, 0], [.82, 1]], [[.16, .66], [.66, .66]]],
    B: [.62, [[0, 0], [0, 1]], [[0, 0], [.3, 0], ...arc(.32, .235, .25, .235, -90, 90, 12), [.3, .47], [0, .47]], [[0, .47], [.34, .47], ...arc(.35, .735, .27, .265, -90, 90, 12), [.34, 1], [0, 1]]],
    C: [.78, arc(.45, .5, .45, .5, -48, -312, 24)],
    D: [.74, [[0, 0], [0, 1]], [[0, 0], [.24, 0], ...arc(.26, .5, .48, .5, -90, 90, 18), [.24, 1], [0, 1]]],
    E: [.58, [[0, 0], [0, 1]], [[0, 0], [.58, 0]], [[0, .49], [.5, .49]], [[0, 1], [.58, 1]]],
    F: [.56, [[0, 0], [0, 1]], [[0, 0], [.56, 0]], [[0, .48], [.48, .48]]],
    G: [.84, arc(.45, .5, .45, .5, -48, -340, 26), [[.86, .6], [.5, .6]], [[.86, .6], [.86, .84]]],
    H: [.7, [[0, 0], [0, 1]], [[.7, 0], [.7, 1]], [[0, .5], [.7, .5]]],
    I: [0, [[0, 0], [0, 1]]],
    J: [.5, [[.5, 0], [.5, .72], ...arc(.24, .74, .26, .26, 0, 165, 12)]],
    K: [.68, [[0, 0], [0, 1]], [[.64, 0], [0, .6]], [[.24, .4], [.68, 1]]],
    L: [.54, [[0, 0], [0, 1]], [[0, 1], [.54, 1]]],
    M: [.96, [[0, 1], [.1, 0]], [[.1, 0], [.48, .74]], [[.48, .74], [.86, 0]], [[.86, 0], [.96, 1]]],
    N: [.72, [[0, 1], [0, 0]], [[0, 0], [.72, 1]], [[.72, 1], [.72, 0]]],
    O: [.9, arc(.45, .5, .45, .5, 0, 360, 32)],
    P: [.62, [[0, 0], [0, 1]], [[0, 0], [.34, 0], ...arc(.34, .28, .28, .28, -90, 90, 12), [.34, .56], [0, .56]]],
    Q: [.9, arc(.45, .5, .45, .5, 0, 360, 32), [[.56, .7], [.92, 1.06]]],
    R: [.66, [[0, 0], [0, 1]], [[0, 0], [.34, 0], ...arc(.34, .27, .28, .27, -90, 90, 12), [.34, .54], [0, .54]], [[.32, .54], [.66, 1]]],
    S: [.62, [...arc(.32, .255, .3, .255, -30, -270, 16), ...arc(.32, .745, .31, .255, -90, 152, 16)]],
    T: [.76, [[0, 0], [.76, 0]], [[.38, 0], [.38, 1]]],
    U: [.7, [[0, 0], [0, .64], ...arc(.35, .65, .35, .35, 180, 0, 16), [.7, .64], [.7, 0]]],
    V: [.8, [[0, 0], [.4, 1]], [[.4, 1], [.8, 0]]],
    W: [1.1, [[0, 0], [.26, 1]], [[.26, 1], [.55, .22]], [[.55, .22], [.84, 1]], [[.84, 1], [1.1, 0]]],
    X: [.72, [[0, 0], [.72, 1]], [[.72, 0], [0, 1]]],
    Y: [.76, [[0, 0], [.38, .5]], [[.76, 0], [.38, .5]], [[.38, .5], [.38, 1]]],
    Z: [.66, [[.02, 0], [.66, 0]], [[.66, 0], [0, 1]], [[0, 1], [.68, 1]]],
    '?': [.58, [...arc(.29, .28, .29, .28, 195, 400, 16), [.3, .6], [.29, .7]], [[.29, .985], [.29, .99]]],
    '!': [0, [[0, 0], [0, .66]], [[0, .985], [0, .99]]],
    '.': [.3, arc(.15, .5, .15, .15, 0, 360, 16)],   // a ring of chive, does for a full stop
  };
  const CHARS = Object.keys(G);
  const HALF = .118, THICK = .1; // stroke half width / half height, in cap heights

  /* Sweep a superellipse along one stroke, rounded at both ends. Output is centred on the glyph. */
  function sweep(out, pts, ox, oy, a, b) {
    const SEG = 10, base = [];
    for (let i = 0; i < SEG; i++) {
      const t = i / SEG * TAU, c = Math.cos(t), s = Math.sin(t), e = .72;
      const nx = Math.sign(c) * Math.pow(Math.abs(c), 2 - e) / a, ny = Math.sign(s) * Math.pow(Math.abs(s), 2 - e) / b, nl = Math.hypot(nx, ny);
      base.push([Math.sign(c) * Math.pow(Math.abs(c), e) * a, Math.sign(s) * Math.pow(Math.abs(s), e) * b, nx / nl, ny / nl]);
    }
    const n = pts.length, closed = Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1]) < 1e-4;
    const rings = [];
    const tan = i => { const p = closed ? pts[(i - 1 + n - 1) % (n - 1)] : pts[Math.max(0, i - 1)], q = closed ? pts[(i + 1) % (n - 1)] : pts[Math.min(n - 1, i + 1)]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
    const cap = (p, t, dir) => { const r = []; for (const k of [1, .86, .6, .28]) { const w = Math.sqrt(1 - k * k); r.push([p[0] + t[0] * a * k * dir, p[1] + t[1] * a * k * dir, t, Math.max(w, .02), Math.max(Math.pow(w, .6), .02), k * dir]); } return r; };
    if (!closed) rings.push(...cap(pts[0], tan(0), -1));
    for (let i = 0; i < n; i++) rings.push([pts[i][0], pts[i][1], tan(i), 1, 1, 0]);
    if (!closed) rings.push(...cap(pts[n - 1], tan(n - 1), 1).reverse());
    const v0 = out.pos.length / 3;
    for (const [x, y, t, sw, sh, k] of rings) for (const [px, py, nx, ny] of base) {
      const rx = -t[1], ry = t[0]; // right vector in the glyph plane
      out.pos.push(x + rx * px * sw - ox, py * sh, y + ry * px * sw - oy);
      const kk = Math.sqrt(1 - k * k);
      const N = [rx * nx * kk + t[0] * k, ny * Math.max(kk, .3), ry * nx * kk + t[1] * k], l = Math.hypot(...N);
      out.nor.push(N[0] / l, N[1] / l, N[2] / l);
    }
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < SEG; i++) {
      const j = (i + 1) % SEG, A = v0 + r * SEG + i, B = v0 + r * SEG + j, C = A + SEG, D = B + SEG;
      out.idx.push(A, C, B, B, C, D);
    }
  }

  /* One merged mesh, with an index range per glyph. */
  function letters() {
    const out = { pos: [], nor: [], idx: [] }, range = {}, metric = {};
    for (const c of CHARS) {
      const start = out.idx.length, w = G[c][0], chive = c === '.';
      for (const s of G[c].slice(1)) sweep(out, s, w / 2, .5, chive ? .055 : HALF, chive ? .12 : THICK);
      range[c] = [start, out.idx.length - start];
      metric[c] = w;
    }
    return { mesh: out, range, metric };
  }

  /* Distance to the edge of each glyph (negative inside), 8 x 4 cells, each spanning 2.2 cap heights. */
  const ATLAS = { cols: 8, rows: 4, cell: 96, span: 2.2 };
  function atlas() {
    const { cols, rows, cell, span } = ATLAS, W = cols * cell, H = rows * cell, d = new Float32Array(W * H).fill(1);
    CHARS.forEach((c, k) => {
      const segs = [], w = G[c][0], hw = c === '.' ? .055 : HALF;
      for (const s of G[c].slice(1)) for (let i = 0; i < s.length - 1; i++) segs.push([s[i][0] - w / 2, s[i][1] - .5, s[i + 1][0] - w / 2, s[i + 1][1] - .5]);
      const X = k % cols * cell, Y = (k / cols | 0) * cell;
      for (let j = 0; j < cell; j++) for (let i = 0; i < cell; i++) {
        const x = ((i + .5) / cell - .5) * span, y = ((j + .5) / cell - .5) * span;
        let m = 9;
        for (const [ax, ay, bx, by] of segs) {
          const ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey + 1e-9)));
          m = Math.min(m, Math.hypot(x - ax - ex * t, y - ay - ey * t));
        }
        d[(Y + j) * W + X + i] = m - hw;
      }
    });
    return { data: d, w: W, h: H };
  }

  /* Surface of revolution. prof: [[r, y], ...] outside-in; normals from finite differences. */
  function lathe(prof, seg = 128) {
    const out = { pos: [], nor: [], uv: [], idx: [] }, n = prof.length;
    for (let i = 0; i < n; i++) {
      const p = prof[Math.max(0, i - 1)], q = prof[Math.min(n - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const nr = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l;
      for (let j = 0; j <= seg; j++) {
        const a = j / seg * TAU, c = Math.cos(a), s = Math.sin(a);
        out.pos.push(prof[i][0] * c, prof[i][1], prof[i][0] * s); out.nor.push(nr * c, ny, nr * s); out.uv.push(j / seg, i / (n - 1));
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; out.idx.push(a, b, a + 1, a + 1, b, b + 1); }
    return out;
  }
  function smooth(pts, per = 6) { // Catmull-Rom through profile points
    const o = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < per; k++) { const t = k / per; o.push([0, 1].map(c => .5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t))); }
    }
    o.push(pts[pts.length - 1]); return o;
  }

  /* Inside of the plate: height as a function of radius, and its inverse. */
  const PLATE = { y0: .12, k: .46, r: 1.06 };
  const plateY = r => PLATE.y0 + PLATE.k * Math.pow(r / PLATE.r, 3);
  const plateR = y => PLATE.r * Math.cbrt(Math.max(0, (y - PLATE.y0) / PLATE.k));

  function plate() {
    const prof = [];
    const outer = smooth([[.60, 0], [.64, .0], [.66, .05], [.82, .13], [1.0, .33], [1.1, .50], [1.2, .565], [1.36, .625], [1.425, .665], [1.44, .695]], 5);
    prof.push(...outer.slice(0, -1));
    prof.push(...smooth([[1.44, .695], [1.43, .717], [1.39, .717], [1.26, .672], [1.14, .632], [1.09, .612]], 5));
    for (let i = 0; i <= 26; i++) { const r = 1.06 * (1 - i / 26); prof.push([r, plateY(r) + (i < 3 ? (2 - i) * .001 : 0)]); }
    return lathe(prof, 160);
  }

  /* Flat disc for the soup surface: unit radius, denser towards the rim. */
  function disc(rings, seg) {
    const out = { pos: [], idx: [] };
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) { const r = i / rings, a = j / seg * TAU; out.pos.push(r * Math.cos(a), 0, r * Math.sin(a)); }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; out.idx.push(a, a + 1, b, a + 1, b + 1, b); }
    return out;
  }

  /* Soup spoon. The bowl is centred on the origin and level; the handle runs along +x and rises. */
  const SPOON = { a: .3, b: .2, depth: .085 };
  function spoon() {
    const out = { pos: [], nor: [], idx: [] }, NS = 84, NT = 12, T = .012;
    const L = 2.75, section = [];
    for (let i = 0; i <= NS; i++) {
      const u = i / NS, x = u < .42 ? -SPOON.a + (u / .42) * (SPOON.a * 2 + .08) : SPOON.a + .08 + Math.pow((u - .42) / .58, 1.1) * (L - SPOON.a - .08);
      let e = x < SPOON.a ? Math.sqrt(Math.max(0, 1 - (x / SPOON.a) ** 2)) : 0;
      const neck = .036, tail = .036 + .05 * Math.pow(Math.max(0, (x - .5) / (L - .5)), 1.6);
      let w = x < SPOON.a ? Math.max(SPOON.b * Math.pow(e, .92), x > .1 ? neck : .002) : tail;
      if (x > L - .1) w *= Math.sqrt(Math.max(.0004, 1 - ((x - L + .1) / .1) ** 2));
      const h = Math.max(0, x - SPOON.a * .75), y = h * .5 - .13 * h * h * .55 + .02 * Math.sin(Math.min(h * 3, Math.PI)); // rises, then flattens
      section.push([x, y, w, SPOON.depth * e * e]);
    }
    const ring = 2 * (NT + 1);
    for (const [x, y, w, d] of section) {
      for (let j = 0; j <= NT; j++) { const t = j / NT * 2 - 1; out.pos.push(x, y - d * (1 - t * t) + (w < .1 ? .012 * (1 - t * t) : 0) * (d > .02 ? 0 : 1), t * w); }
      for (let j = NT; j >= 0; j--) { const t = j / NT * 2 - 1; out.pos.push(x, y - d * (1 - t * t) - T, t * w); }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < ring; j++) { const k = (j + 1) % ring, a = i * ring + j, b = i * ring + k; out.idx.push(a, b, a + ring, b, b + ring, a + ring); }
    normals(out); return out;
  }
  function normals(m) {
    const p = m.pos, n = new Float64Array(p.length);
    for (let i = 0; i < m.idx.length; i += 3) {
      const [a, b, c] = [m.idx[i] * 3, m.idx[i + 1] * 3, m.idx[i + 2] * 3];
      const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      const x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0];
      for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; }
    }
    m.nor = []; for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; m.nor.push(n[i] / l, n[i + 1] / l, n[i + 2] / l); }
  }

  function sphere(nu = 14, nv = 9, half = false) {
    const out = { pos: [], nor: [], idx: [] };
    for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { const t = i / nv * (half ? Math.PI / 2 : Math.PI), a = j / nu * TAU; const p = [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)]; out.pos.push(...p); out.nor.push(...p); }
    for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; out.idx.push(a, a + 1, b, a + 1, b + 1, b); }
    return out;
  }

  /* A sheet in xz, u right, v down, gently curled. */
  function sheet(w, h, curl, nu = 24, nv = 32) {
    const out = { pos: [], nor: [], uv: [], idx: [] };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, x = (u - .5) * w, z = (v - .5) * h;
      out.pos.push(x, curl(u, v), z); out.uv.push(u, v);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; out.idx.push(a, b, a + 1, a + 1, b, b + 1); }
    normals(out); return out;
  }

  const shaker = () => lathe(smooth([[.19, 0], [.2, .02], [.19, .2], [.165, .42], [.16, .5]], 5).concat(smooth([[.172, .5], [.172, .6], [.15, .66], [.08, .7], [0, .71]], 5)), 48);
  const bottle = () => lathe(smooth([[.25, 0], [.265, .03], [.265, .5], [.26, .78], [.2, .92], [.1, 1.0]], 5).concat(smooth([[.1, 1.0], [.085, 1.03], [.05, 1.22], [.022, 1.4], [0, 1.41]], 5)), 48);

  return { G, CHARS, HALF, letters, atlas, ATLAS, lathe, plate, plateY, plateR, disc, spoon, SPOON, sphere, sheet, shaker, bottle };
})();
