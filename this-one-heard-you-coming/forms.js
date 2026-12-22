// What the shingles build. Every form is a handful of surfaces P(u, v): u runs along a course, v runs up the
// slope. Courses are laid bottom to top with staggered joints, and the shingle size is solved per form so that
// each one uses exactly the same shingles. +z faces the visitor. Units are metres.
(function () {
  'use strict';
  const TAU = Math.PI * 2, { sin, cos, abs, sqrt, max, min, PI } = Math;
  const mix = (a, b, t) => a + (b - a) * t;

  // Polyline profile with smoothed corners, sampled by v in 0..1.
  const prof = (pts) => v => {
    const n = pts.length - 1, f = min(n - 1e-6, max(0, v * n)), i = f | 0, t = f - i;
    const p = k => pts[max(0, min(n, k))], a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
    return b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
  };

  function Builder() {
    const S = [];
    const b = {
      S,
      surf(P, o) { S.push(Object.assign({ P, c: [0, 0, 0] }, o)); return b; },
      // vertical wall from (x0,z0) to (x1,z1); hole(s, y) with s metres from the wall's middle
      wall(x0, z0, x1, z1, y0, y1, o = {}) {
        const L = Math.hypot(x1 - x0, z1 - z0);
        return b.surf((u, v) => [mix(x0, x1, u), mix(y0, y1, v), mix(z0, z1, u)], Object.assign({}, o, { hole: o.hole && ((p, u) => o.hole((u - .5) * L, p[1], p)) }));
      },
      box(cx, cz, hx, hz, y0, y1, o = {}) {
        const c = [cx, (y0 + y1) / 2, cz], q = Object.assign({ c }, o);
        b.wall(cx - hx, cz + hz, cx + hx, cz + hz, y0, y1, q).wall(cx + hx, cz + hz, cx + hx, cz - hz, y0, y1, q)
          .wall(cx + hx, cz - hz, cx - hx, cz - hz, y0, y1, q).wall(cx - hx, cz - hz, cx - hx, cz + hz, y0, y1, q);
        if (!o.open) b.surf((u, v) => [cx + (u * 2 - 1) * hx, y1, cz + (1 - v * 2) * hz], { c: [cx, y1 - 5, cz], hole: o.topHole });
        return b;
      },
      // four-sided roof; pr(v) -> [half x, half z, y]
      hip(cx, cz, pr, o = {}) {
        for (let k = 0; k < 4; k++) b.surf((u, v) => {
          const [hx, hz, y] = pr(v), s = u * 2 - 1;
          return k === 0 ? [cx + s * hx, y, cz + hz] : k === 1 ? [cx + hx, y, cz - s * hz] : k === 2 ? [cx - s * hx, y, cz - hz] : [cx - hx, y, cz + s * hz];
        }, Object.assign({ c: [cx, pr(0)[2] - 3, cz] }, o));
        return b;
      },
      // surface of revolution; pr(v) -> [r, y]
      spin(cx, cz, pr, o = {}) { return b.surf((u, v) => { const [r, y] = pr(v); return [cx + sin(u * TAU) * r, y, cz + cos(u * TAU) * r]; }, Object.assign({ c: [cx, 0, cz], loop: true }, o)); },
      // round post between two points
      tube(a, d, r0, r1, o = {}) {
        const ax = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], l = Math.hypot(...ax), n = ax.map(x => x / l);
        const e = abs(n[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
        let X = [e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]]; const xl = Math.hypot(...X); X = X.map(x => x / xl);
        const Y = [n[1] * X[2] - n[2] * X[1], n[2] * X[0] - n[0] * X[2], n[0] * X[1] - n[1] * X[0]];
        return b.surf((u, v) => { const r = mix(r0, r1, v), s = sin(u * TAU) * r, c = cos(u * TAU) * r; return [0, 1, 2].map(k => mix(a[k], d[k], v) + X[k] * s + Y[k] * c); },
          Object.assign({ axis: v => [0, 1, 2].map(k => mix(a[k], d[k], v)), loop: true }, o));
      }
    };
    return b;
  }

  // Lay the shingles at spacing s. Returns flat [x,y,z, qx,qy,qz,qw, painted side out] rows.
  function lay(surfs, s) {
    const out = [], e = 1e-3, course = s * .92;
    for (const f of surfs) {
      const { P } = f, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(a[0], a[1], a[2]);
      const NV = 40, NU = 40, um = f.um == null ? .5 : f.um; let acc = [0];
      for (let i = 1; i <= NV; i++) acc.push(acc[i - 1] + len(sub(P(um, i / NV), P(um, (i - 1) / NV))));
      const rows = max(1, Math.round(acc[NV] / course));
      for (let r = 0; r < rows; r++) {
        const want = (r + .5) / rows * acc[NV]; let i = 1; while (i < NV && acc[i] < want) i++;
        const v = (i - 1 + (want - acc[i - 1]) / (acc[i] - acc[i - 1] || 1)) / NV;
        const ua = [0]; let pp = P(0, v);
        for (let k = 1; k <= NU; k++) { const q = P(k / NU, v); ua.push(ua[k - 1] + len(sub(q, pp))); pp = q; }
        const L = ua[NU]; if (L < s * .6) continue;
        const n = max(1, Math.round(L / s)), odd = r & 1, m = odd && !f.loop ? n + 1 : n;
        let k = 1;
        for (let j = 0; j < m; j++) {
          const w = min(L * .9999, max(L * .0001, (odd ? (f.loop ? j : j) : j + .5) / n * L));
          while (k < NU && ua[k] < w) k++;
          const u = (k - 1 + (w - ua[k - 1]) / (ua[k] - ua[k - 1] || 1)) / NU, p = P(u, v);
          if (f.hole && f.hole(p, u, v)) continue;
          const u1 = min(1, u + e), u0 = max(0, u - e), v1 = min(1, v + e), v0 = max(0, v - e);
          let X = sub(P(u1, v), P(u0, v)), Y = sub(P(u, v1), P(u, v0));
          let l = len(X); if (l < 1e-9) continue; X = X.map(x => x / l);
          const d = X[0] * Y[0] + X[1] * Y[1] + X[2] * Y[2]; Y = Y.map((y, q) => y - X[q] * d); l = len(Y); if (l < 1e-9) continue; Y = Y.map(y => y / l);
          let Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
          const c = f.axis ? f.axis(v) : f.c, o = f.out ? f.out(p) : sub(p, c);
          if ((Z[0] * o[0] + Z[1] * o[1] + Z[2] * o[2] < 0) !== !!f.paintOut) { X = X.map(x => -x); Z = Z.map(z => -z); }
          // tip out a little, so each course rides over the one below
          const t = f.paintOut ? -.11 : .11, ct = cos(t), st = sin(t);
          const Y2 = Y.map((y, q) => y * ct - Z[q] * st), Z2 = Z.map((z, q) => z * ct + Y[q] * st);
          const q = quat(X, Y2, Z2), lift = .12 * s;
          const g = f.paintOut ? -lift : lift; out.push(p[0] + Z[0] * g, p[1] + Z[1] * g, p[2] + Z[2] * g, q[0], q[1], q[2], q[3], f.paintOut ? 1 : 0);
        }
      }
    }
    return out;
  }
  function quat(X, Y, Z) {
    const t = X[0] + Y[1] + Z[2]; let q;
    if (t > 0) { const s = sqrt(t + 1) * 2; q = [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; }
    else if (X[0] > Y[1] && X[0] > Z[2]) { const s = sqrt(1 + X[0] - Y[1] - Z[2]) * 2; q = [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; }
    else if (Y[1] > Z[2]) { const s = sqrt(1 + Y[1] - X[0] - Z[2]) * 2; q = [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; }
    else { const s = sqrt(1 + Z[2] - X[0] - Y[1]) * 2; q = [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s]; }
    return q;
  }

  const mod = (a, n) => ((a % n) + n) % n;
  const arch = (s, y, c, w, y0, y1) => abs(s - c) < w && y > y0 && (y < y1 || Math.hypot(s - c, y - y1) < w);

  // ---- the disguises ---------------------------------------------------------------------------------------
  const DISGUISES = [
    { say: 'It is pretending to be a ski lodge.', yaw: .62, lamp: [0, 4.6, 2.5], top: 17, dist: 31, make(b) {
      for (const s of [-1, 1]) b.surf((u, v) => [s * (9.6 * (1 - v) + .9 * (1 - v) * (1 - v)), .1 + 17.4 * v - 1.1 * sin(v * PI) * .4, (u * 2 - 1) * 10.4], { c: [0, 0, 0] });
      const half = y => 9.4 * (1 - y / 17.4);
      const gable = (z, sg, glass) => b.surf((u, v) => [(u * 2 - 1) * half(v * 16.6) * sg, v * 16.6, z], { um: .5, out: () => [0, 0, sg], hole: glass && ((p) => { const h = half(p[1]); return p[1] > .9 && abs(p[0]) < h - 1.3 && mod(p[0] + 1.1, 2.2) > .32 && mod(p[1] - .9, 2.9) > .36; }) });
      gable(8.9, 1, true); gable(-9.4, -1, false);
      b.box(4.4, -3.2, .85, .85, 7.5, 17.6);
      b.surf((u, v) => [(u * 2 - 1) * 7.5, .9 + .001 * v, mix(12.4, 8.9, v)], { c: [0, -9, 0] }).wall(-7.5, 12.4, 7.5, 12.4, .05, .9, { c: [0, 0, 0] });
    } },
    { say: 'It is pretending to be an opera house.', yaw: -.98, lamp: [0, 5, 3], top: 17, dist: 36, make(b) {
      const shell = (z0, h, w, L, dir, x0 = 0) => { for (const s of [-1, 1]) b.surf((u, v) => {
        const g = u * PI / 2, R = [0, h * Math.pow(sin(g), .85), -L + L * 1.5 * Math.pow(u, 1.25)], F = [s * w, 0, -.18 * L], q = 4 * v * (1 - v);
        return [x0 + mix(F[0], R[0], v) + s * w * .34 * q, 2.4 + mix(F[1], R[1], v) + h * .13 * q, z0 + dir * (mix(F[2], R[2], v) - L * .1 * q * (1 - u))];
      }, { um: .7, out: p => [s, .5, 0] }); };
      shell(9.0, 15, 6.6, 6.8, 1); shell(3.0, 12.6, 6, 6.2, 1); shell(-2.4, 9.6, 5.2, 5, 1); shell(-8.4, 8.8, 4.9, 5.2, -1);
      shell(9.5, 5.6, 2.7, 4.2, 1, 9.6); shell(6.6, 4.2, 2.3, 3.6, -1, 9.6);
      b.box(2, 1.5, 11.2, 14.5, .05, 2.4, { topHole: p => abs(p[0]) < 4.5 && p[2] > -9 && p[2] < 9 });
    } },
    { say: 'It is pretending to be from space.', yaw: .3, lamp: [0, 8, 0], top: 13, dist: 31, make(b) {
      const hull = prof([[2.0, 4.6], [5.6, 5.1], [9.2, 6.6], [10.6, 7.9], [9.4, 8.9], [6.4, 9.8], [4.6, 10.2]]);
      b.spin(0, 0, hull, { c: [0, 7.6, 0], hole: (p, u) => { const r = Math.hypot(p[0], p[2]); return p[1] > 8.0 && r > 7.4 && r < 8.5 && mod(u * 22, 1) > .28; } });
      b.spin(0, 0, v => [4.6 * cos(v * PI / 2) + .02, 10.2 + 3.1 * sin(v * PI / 2)], { c: [0, 9, 0], hole: (p, u) => p[1] > 10.9 && p[1] < 12.1 && mod(u * 9, 1) > .34 });
      for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .5, s = sin(a), c = cos(a); b.tube([s * 9.4, .3, c * 9.4], [s * 6, 6, c * 6], .3, .55); b.spin(s * 9.4, c * 9.4, v => [1.25 * (1 - v) + .05, .1 + .5 * v]); }
      b.surf((u, v) => [(u * 2 - 1) * 1.3, mix(.15, 5.0, v), mix(9.8, 2.4, v)], { out: () => [0, 1, .4] });
    } },
    { say: 'It is pretending to be a museum.', yaw: -.35, lamp: [0, 7, 0], top: 17, dist: 34, make(b) {
      const T = 4.3, at = u => [5.9 + .82 * u * T, 2.4 + u * T * 2.75];
      b.surf((u, v) => { const [r, y] = at(u), a = u * T * TAU, q = r + v * .5; return [sin(a) * q, y + v * 2.0, cos(a) * q]; }, { um: .5, out: p => [p[0], 0, p[2]] });
      b.surf((u, v) => { const [r, y] = at(u), a = u * T * TAU, q = r - 1.3 + v * 1.3; return [sin(a) * q, y - .02, cos(a) * q]; }, { um: .5, out: () => [0, -1, 0] });
      const top = 2.4 + T * 2.75 + .4, R = 5.9 + .82 * T;
      b.spin(0, 0, v => [R * (1 - v) + .02, top + 2.2 * sin(v * PI / 2) * v], { c: [0, 0, 0], hole: p => { const r = Math.hypot(p[0], p[2]); return r > 1.2 && r < 5 && mod(Math.atan2(p[0], p[2]) * 12 / TAU, 1) > .35; } });
      b.box(5.5, -1.5, 9.5, 5.2, .05, 2.2); b.box(-8, 2, 3.4, 2.4, .05, 3.4, { hole: (s, y) => y > 1.1 && y < 2.4 && mod(s, 1.1) > .35 });
    } },
    { say: 'It is pretending to be Brazilian.', yaw: .2, lamp: [0, 6, 0], top: 19, dist: 33, make(b) {
      const n = 16, Rr = y => sqrt(3.0 * 3.0 + (y - 12.6) * (y - 12.6) * .54);
      for (let i = 0; i < n; i++) {
        const a = i * TAU / n, S = sin(a), C = cos(a);
        const at = (v, dr, dt) => { const y = v * 19.4, r = Rr(y) + dr * mix(.85, .32, v), t = dt * mix(.62, .26, v); return [S * r + C * t, y + .05, C * r - S * t]; };
        const o = { axis: v => at(v, 0, 0) };
        b.surf((u, v) => at(v, 1, u * 2 - 1), o).surf((u, v) => at(v, -1, u * 2 - 1), o).surf((u, v) => at(v, u * 2 - 1, 1), o).surf((u, v) => at(v, u * 2 - 1, -1), o);
      }
      b.spin(0, 0, v => [3.0 + .5 * cos(v * TAU), 12.6 + .5 * sin(v * TAU)], { axis: () => [0, 12.6, 0], out: p => { const r = Math.hypot(p[0], p[2]) || 1; return [p[0] / r * (r - 3), p[1] - 12.6, p[2] / r * (r - 3)]; } });
      b.spin(0, 0, v => [mix(10.9, 10.2, v), v * .9 + .05]);
    } },
    { say: 'It is pretending to be social housing.', yaw: .55, lamp: [-2, 9, 0], top: 23, dist: 40, make(b) {
      const win = (s, y) => mod(s + .85, 1.7) > .42 && mod(s + .85, 1.7) < 1.3 && mod(y, 2.6) > .95 && mod(y, 2.6) < 2.05 && y > .8;
      b.box(-3.6, -1, 4.7, 3.3, .05, 23.4, { hole: win }); b.box(4.6, 2.2, 3.5, 3.4, .05, 15.6, { hole: win });
      b.box(-4.6, -1.4, 1.3, 1.2, 23.4, 25.6); b.box(5.4, 1.2, 1.0, 1.0, 15.6, 17.3);
      b.surf((u, v) => [mix(-2.2, 2.4, u), 3.0, mix(5.4, 2.2, v)], { c: [0, 0, 0] });
    } }
  ];

  // ---- the thing itself ------------------------------------------------------------------------------------
  // Three-tiered roof, two corner pavilions with tiered roofs of their own, four posts round the bimah.
  const TRUE = { say: 'It has stopped pretending.', yaw: 0, lamp: [0, 5.2, 0], top: 18.6, dist: 33, make(b) {
    const side = (s, y) => arch(s, y, -3.6, .8, 2.9, 4.7) || arch(s, y, 0, .8, 2.9, 4.7) || arch(s, y, 3.6, .8, 2.9, 4.7);
    b.wall(-7, 7, 7, 7, .1, 7, { hole: (s, y) => arch(s, y, 0, 1.35, -1, 2.9) || arch(s, y, -3.4, .62, 3.0, 4.5) || arch(s, y, 3.4, .62, 3.0, 4.5) });
    b.wall(7, 7, 7, -7, .1, 7, { hole: side }).wall(7, -7, -7, -7, .1, 7, { hole: side }).wall(-7, -7, -7, 7, .1, 7, { hole: side });
    const bell = (h0, h1, y0, y1, hx1, hz1) => v => { const h = mix(h0, h1, v), t = .5 * v + .5 * v * v; return [hx1 == null ? h : mix(h0, hx1, v), hz1 == null ? h : mix(h0, hz1, v), mix(y0, y1, t)]; };
    b.hip(0, 0, bell(8.7, 5.0, 5.9, 9.9));
    b.box(0, 0, 5.0, 5.0, 9.3, 10.9, { open: true });
    b.hip(0, 0, bell(6.3, 3.0, 10.1, 13.7));
    b.box(0, 0, 3.0, 3.0, 13.1, 14.6, { open: true });
    b.hip(0, 0, bell(4.1, 0, 13.8, 18.9, 1.5, .04));
    const inHall = p => abs(p[0]) < 7.06 && abs(p[2]) < 7.06;
    for (const s of [-1, 1]) {
      const cx = s * 8.1, cz = 7.0, w = (q, y, p) => inHall(p) || arch(q, y, 0, .5, 2.2, 3.3);
      b.box(cx, cz, 2.1, 2.1, .1, 5.2, { open: true, hole: w });
      b.hip(cx, cz, bell(3.2, 1.25, 4.8, 7.4), { hole: inHall });
      b.box(cx, cz, 1.25, 1.25, 7.0, 7.9, { open: true, hole: (q, y, p) => inHall(p) });
      b.hip(cx, cz, bell(2.0, .03, 7.5, 11.0), { hole: inHall });
      b.tube([s * 1.9, .1, 9.1], [s * 1.9, 4.5, 9.1], .16, .16);
      b.surf((u, v) => [s * mix(2.6, 0, v), mix(4.3, 5.9, v), mix(9.6, 7.05, u)], { c: [0, 0, 8] });
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.tube([x * 2.35, .1, z * 2.35], [x * 2.35, 16.2, z * 2.35], .27, .24, { paintOut: true });
  } };

  // Solve the spacing so the form takes n shingles; any left over double up on top of others.
  function build(form, n, rnd) {
    const b = Builder(); form.make(b);
    let s = .24, rows;
    for (let i = 0; i < 6; i++) { rows = lay(b.S, s); const k = rows.length / 8; if (k <= n && k > n * .985) break; s *= sqrt(k / n) * (k > n ? 1.003 : 1.001); }
    let k = rows.length / 8; if (k > n) k = n;
    const pos = new Float32Array(n * 3), rot = new Float32Array(n * 4), flip = new Float32Array(n), idx = new Uint32Array(rows.length / 8 | 0).map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0, t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    const cy = cos(form.yaw), sy = sin(form.yaw), hq = form.yaw / 2, qy = sin(hq), qw = cos(hq);
    for (let i = 0; i < n; i++) {
      const o = idx[i < k ? i : (rnd() * k | 0)] * 8, x = rows[o], z = rows[o + 2];
      flip[i] = rows[o + 7]; const X = rows[o + 3], Y = rows[o + 4], Z = rows[o + 5], W = rows[o + 6];
      pos[i * 3] = x * cy + z * sy; pos[i * 3 + 1] = rows[o + 1]; pos[i * 3 + 2] = -x * sy + z * cy;
      rot[i * 4] = qw * X + qy * Z; rot[i * 4 + 1] = qw * Y + qy * W; rot[i * 4 + 2] = qw * Z - qy * X; rot[i * 4 + 3] = qw * W - qy * Y;
    }
    const l = form.lamp;
    return { say: form.say, pos, rot, flip, size: s, lamp: [l[0] * cy + l[2] * sy, l[1], -l[0] * sy + l[2] * cy], top: form.top, dist: form.dist };
  }

  window.Forms = { DISGUISES, TRUE, build };
})();
