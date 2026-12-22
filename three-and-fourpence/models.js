// Geometry. One soldier at two levels of detail, plus trees, a village and two sausage balloons.
const Models = (() => {
  'use strict';
  const { sin, cos, PI, abs, max, min, pow, sqrt } = Math;
  const TAU = PI * 2;

  class Mesh {
    constructor() { this.v = []; this.i = []; this.n = 0; }
    // Parametric patch f(u,v) -> [x,y,z], normals from finite differences.
    patch(f, nu, nv, bone, mat, flip) {
      const e = 1e-3, base = this.n;
      for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) {
        const u = a / nu, v = b / nv, p = f(u, v);
        const cu = min(max(u, e), 1 - e), cv = min(max(v, e), 1 - e);
        const pu = f(cu + e, cv), mu = f(cu - e, cv), pv = f(cu, cv + e), mv = f(cu, cv - e);
        const x = [pu[0] - mu[0], pu[1] - mu[1], pu[2] - mu[2]], y = [pv[0] - mv[0], pv[1] - mv[1], pv[2] - mv[2]];
        let n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
        const l = Math.hypot(...n) || 1, s = (flip ? -1 : 1) / l;
        this.v.push(p[0], p[1], p[2], n[0] * s, n[1] * s, n[2] * s, bone, mat); this.n++;
      }
      for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) {
        const q = base + b * (nu + 1) + a, r = q + nu + 1;
        this.i.push(q, q + 1, r, q + 1, r + 1, r);
      }
      return this;
    }
    // Surface of revolution through [radius, y] points, elliptical by sx/sz, optional ripple(angle, t).
    lathe(prof, nu, nv, bone, mat, o = {}) {
      const { x = 0, y = 0, z = 0, sx = 1, sz = 1, ripple } = o, m = prof.length - 1;
      const at = t => { const k = min(t * m, m - 1e-6), i = k | 0, f = k - i, g = f * f * (3 - 2 * f), h = o.hard ? f : f * .5 + g * .5; return [prof[i][0] + (prof[i + 1][0] - prof[i][0]) * h, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f]; };
      return this.patch((u, v) => { const [r, h] = at(v), a = u * TAU, k = ripple ? ripple(a, v) : 1; return [x + sin(a) * r * sx * k, y + h, z + cos(a) * r * sz * k]; }, nu, nv, bone, mat);
    }
    ball(c, r, nu, nv, bone, mat) {
      return this.patch((u, v) => { const a = u * TAU, b = (v - .5) * PI; return [c[0] + sin(a) * cos(b) * r[0], c[1] + sin(b) * r[1], c[2] + cos(a) * cos(b) * r[2]]; }, nu, nv, bone, mat);
    }
  }

  function soldier(hi) {
    const M = new Mesh();
    const S = (a, b) => hi ? a : b;
    // greatcoat: skirt follows the legs, body follows the chest
    M.lathe([[.375, .30], [.33, .45], [.275, .68], [.222, .95]], S(28, 9), S(6, 2), 0, 0, { sz: .86, ripple: hi ? (a, v) => 1 + .075 * (1 - v) * cos(a * 8) + .02 * (1 - v) * cos(a * 3 + 1) : null });
    M.lathe([[.219, .93], [.232, 1.05], [.262, 1.2], [.262, 1.31], [.20, 1.39], [.085, 1.45]], S(18, 8), S(9, 3), 1, 0, { sz: .80 });
    if (hi) {
      M.lathe([[.30, .32], [.05, .34]], 20, 1, 0, 11, { sz: .86 });
      M.lathe([[.226, .915], [.240, .925], [.240, .975], [.226, .985]], 24, 3, 1, 9, { sz: .84 });
      M.patch((u, v) => { const a = u * TAU, b = v * TAU; return [sin(a) * (.115 + .048 * cos(b)), 1.425 + .045 * sin(b) + .012 * sin(a * 2), cos(a) * (.105 + .048 * cos(b)) + .006]; }, 16, 6, 1, 4);
      M.patch((u, v) => { const w = (u - .5) * .11; return [-.07 + w + .02 * sin(v * 5), 1.41 - v * .40, -.165 - .07 * sin(min(1, v * 2.2) * PI * .5) - .012 * cos(u * PI)]; }, 3, 6, 1, 4, true);
      M.patch((u, v) => { const w = (u - .5) * .10; return [.05 + w, 1.40 - v * .30, .13 + .085 * sin(min(1, v * 2) * PI * .5) + .014 * cos((u - .5) * PI)]; }, 3, 5, 1, 4);
    } else M.lathe([[.15, 1.38], [.10, 1.47]], 6, 1, 1, 4, { hard: 1 });
    // head
    M.ball([0, 1.585, 0], [.136, .158, .142], S(18, 7), S(12, 5), 2, 1);
    if (hi) {
      M.ball([0, 1.572, .146], [.027, .030, .033], 10, 8, 2, 1);
      for (const s of [-1, 1]) {
        M.ball([s * .134, 1.585, -.008], [.018, .036, .026], 8, 6, 2, 1);
        M.ball([s * .050, 1.612, .1235], [.0155, .0195, .012], 10, 8, 2, 6);
        M.ball([s * .053, 1.650, .1245], [.028, .0065, .010], 8, 5, 2, 5);
        M.patch((u, v) => { const a = u * PI * .96, r = .020 * (1 - u * .82), b = v * TAU, x = .004 + .075 * u, y = 1.532 + .020 * sin(a * 1.9 - .4) * u - .010 * (1 - u) + .022 * u * u; return [s * x, y + r * sin(b), .134 - .030 * u * u + r * cos(b)]; }, 8, 6, 9, 5, s < 0);
      }
      M.ball([0, 1.493, .1185], [.030, .011, .013], 12, 6, 8, 8);
      M.lathe([[.137, 1.50], [.146, 1.58], [.144, 1.66]], 20, 4, 2, 5, { sx: 1.0, z: -.012, ripple: a => cos(a) > .12 ? .9 : 1 });
    }
    // red army: kepi. blue army: beret and bobble
    M.lathe([[.150, 1.655], [.153, 1.72], [.132, 1.825], [.120, 1.838], [0, 1.835]], S(20, 7), S(8, 3), 2, 20, { z: -.004, hard: 1 });
    if (hi) M.patch((u, v) => { const a = (u - .5) * 2.2, r = .145 + .078 * v; return [sin(a) * r * .96, 1.668 - .030 * v * v, cos(a) * r - .004 + .01 * v]; }, 12, 3, 2, 2, true);
    if (hi) M.patch((u, v) => { const a = (u - .5) * 2.2, r = .145 + .078 * v; return [sin(a) * r * .96, 1.662 - .030 * v * v, cos(a) * r - .004 + .01 * v]; }, 12, 3, 2, 2);
    M.patch((u, v) => { const a = u * TAU, b = (v - .28) / .72 * PI * .5, r = v < .28 ? .150 + .045 * v / .28 : .195 * cos(b); return [sin(a) * r + .020 * v, 1.655 + (v < .28 ? .055 * v / .28 : .055 + .066 * sin(b)), cos(a) * r - .012]; }, S(20, 7), S(8, 3), 2, 21);
    M.ball([.02, 1.80, -.012], [.050, .046, .050], S(9, 5), S(6, 3), 2, 22);
    // legs
    for (const s of [-1, 1]) {
      const b = s < 0 ? 5 : 6;
      M.lathe([[.088, .30], [.10, .42], [.105, .80]], S(10, 5), S(4, 1), b, 3, { x: s * .10 });
      M.lathe([[.062, .06], [.072, .16], [.082, .34], [.090, .42]], S(9, 5), S(4, 1), b, 2, { x: s * .10 });
      M.ball([s * .105, .052, .045], [.066, .058, .135], S(10, 5), S(6, 3), b, 2);
    }
    // arms
    for (const s of [-1, 1]) {
      const b = s < 0 ? 3 : 4, x = s * .235;
      M.lathe([[.052, .845], [.064, .90], [.066, 1.05], [.080, 1.24], [.078, 1.34], [.03, 1.40]], S(10, 5), S(9, 4), b, 0, { x });
      M.ball([x, .81, 0], [.050, .062, .052], S(9, 5), S(6, 3), b, 13);
      if (hi) M.ball([x - s * .012, .825, .050], [.020, .036, .022], 8, 6, b, 13);
    }
    // rusk, in the left hand of every third man
    if (hi) { M.patch((u, v) => { const a = u * TAU, sq = 1 / pow(pow(abs(sin(a)), 4) + pow(abs(cos(a)), 4), .25), b = (v - .5) * PI, k = pow(abs(cos(b)), .35); return [-.235 + sin(a) * sq * .050 * k, .735 + cos(a) * sq * .068 * k, .012 * Math.sign(sin(b)) * pow(abs(sin(b)), .5) + .055]; }, 16, 8, 10, 12); }
    // paper lantern
    M.lathe([[.02, -.30], [.085, -.285], [.128, -.21], [.128, -.15], [.085, -.075], [.02, -.06]], S(14, 7), S(8, 4), 7, 10, { ripple: null });
    if (hi) M.lathe([[.004, -.06], [.004, .0]], 4, 1, 7, 11);
    return { v: new Float32Array(M.v), i: new Uint16Array(M.i), tris: M.i.length / 3 };
  }

  const rand = (s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(20);

  // [x, z, height, half width, kind]
  function trees(n) {
    const out = [];
    const ok = (x, z) => { const d = -z; const w = 215 + (.33 * max(d, 0)); return !(abs(x) < w + 26 && d > -170 && d < 520); };
    const put = (x, z, h, k) => { if (ok(x, z)) out.push(x, z, h, k < .5 ? h * .20 : h * .34, k); };
    // rows along lanes
    for (let l = 0; l < 34; l++) {
      const a = rand() * PI, cx = (rand() - .5) * 2400, cz = -1500 * rand() + 40, L = 120 + rand() * 380, k = rand() < .35 ? rand() * .49 : .5 + rand() * .5;
      for (let s = -L / 2; s < L / 2; s += 9 + rand() * 5) put(cx + cos(a) * s, cz + sin(a) * s, 9 + rand() * 9, k);
    }
    for (let w = 0; w < 26; w++) {
      const cx = (rand() - .5) * 2600, cz = -1700 * rand() - 60, R = 40 + rand() * 110, m = 40 + rand() * 60;
      for (let i = 0; i < m; i++) { const r = sqrt(rand()) * R, a = rand() * TAU; put(cx + cos(a) * r * 1.6, cz + sin(a) * r, 10 + rand() * 12, rand() * .49); }
    }
    while (out.length / 5 < n) { const x = (rand() - .5) * 2600, z = -2000 * rand() + 60; put(x, z, 7 + rand() * 9, rand()); }
    return new Float32Array(out);
  }

  function props() {
    const v = [], idx = []; let n = 0;
    const quad = (a, b, c, d, col) => {
      const x = b.map((q, i) => q - a[i]), y = d.map((q, i) => q - a[i]); const m = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; const l = Math.hypot(...m) || 1;
      for (const p of [a, b, c, d]) { v.push(...p, m[0] / l, m[1] / l, m[2] / l, ...col); n++; }
      idx.push(n - 4, n - 3, n - 2, n - 4, n - 2, n - 1);
    };
    const house = (x, z, w, d, h, r, wall, roof) => {
      const X = x - w / 2, Y = x + w / 2, Z = z + d / 2, W = z - d / 2, t = h + r, e = .5;
      const a = [...wall, 1], b = [...roof, 0];
      quad([X, 0, Z], [Y, 0, Z], [Y, h, Z], [X, h, Z], a); quad([Y, 0, W], [X, 0, W], [X, h, W], [Y, h, W], a);
      quad([Y, 0, Z], [Y, 0, W], [Y, h, W], [Y, h, Z], a); quad([X, 0, W], [X, 0, Z], [X, h, Z], [X, h, W], a);
      quad([Y, h, Z], [Y, h, W], [Y, t, z], [Y, t, z], a); quad([X, h, W], [X, h, Z], [X, t, z], [X, t, z], a);
      quad([X - e, h - .2, Z + e], [Y + e, h - .2, Z + e], [Y + e, t, z], [X - e, t, z], b); quad([Y + e, h - .2, W - e], [X - e, h - .2, W - e], [X - e, t, z], [Y + e, t, z], b);
    };
    const snow = [.78, .81, .90];
    const VX = -250, VZ = -690;
    for (let i = 0; i < 46; i++) { const a = rand() * TAU, r = 24 + rand() * 120; const g = .20 + rand() * .22; house(VX + cos(a) * r * 1.5, VZ + sin(a) * r * .6, 8 + rand() * 7, 7 + rand() * 4, 3.6 + rand() * 2.6, 3 + rand() * 2.4, [g * 1.25, g, g * .78], snow); }
    house(VX, VZ, 30, 11, 11, 8, [.36, .32, .27], snow); // church
    house(VX - 19, VZ, 8.5, 8.5, 24, 0, [.34, .30, .26], snow);
    { const x = VX - 19, z = VZ, c = [.13, .15, .19, 0]; const p = [[x - 4.7, 23.8, z + 4.7], [x + 4.7, 23.8, z + 4.7], [x + 4.7, 23.8, z - 4.7], [x - 4.7, 23.8, z - 4.7]], t = [x, 47, z]; for (let i = 0; i < 4; i++) quad(p[i], p[(i + 1) % 4], t, t, c); }
    // sausage balloons, one per army
    const balloon = (cx, cy, cz, L, R, yaw, col, id) => {
      const nu = 26, nv = 22, c = cos(yaw), s = sin(yaw);
      const add = (f, nu, nv, colf) => { const e = 1e-3, base = n; for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) { const u = a / nu, w = b / nv, cu = min(max(u, e), 1 - e), cw = min(max(w, e), 1 - e); const p = f(u, w), pu = f(cu + e, cw), mu = f(cu - e, cw), pv = f(cu, cw + e), mv = f(cu, cw - e); const x = pu.map((q, i) => q - mu[i]), y = pv.map((q, i) => q - mv[i]); let m = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; const l = Math.hypot(...m) || 1; const R3 = q => [q[0] * c + q[2] * s, q[1], -q[0] * s + q[2] * c]; const P = R3(p), N = R3(m); v.push(cx + P[0], cy + P[1], cz + P[2], N[0] / l, N[1] / l, N[2] / l, ...colf(u, w), id); n++; } for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) { const q = base + b * (nu + 1) + a, r = q + nu + 1; idx.push(q, r, q + 1, q + 1, r, r + 1); } };
      const stripe = (u, w) => { const k = (((u * 13) | 0) & 1) ? 1 : .80; return [col[0] * k, col[1] * k, col[2] * k]; };
      add((u, w) => { const a = u * TAU, b = (w - .5) * PI, r = R * pow(cos(b), .8) * (1 - .10 * sin(b)); return [L * sin(b), cos(a) * r * 1.05 + 2.2 * sin(b), sin(a) * r]; }, nu, nv, stripe);
      for (const [fy, fz] of [[-1.0, 0], [.35, 1], [.35, -1]]) add((u, w) => { const a = u * TAU, b = (w - .5) * PI, r = R * .52 * pow(max(cos(b), 0), .7); return [-L * .72 + L * .36 * sin(b), fy * R * .95 - 1.5 + cos(a) * r, fz * R * .98 + sin(a) * r]; }, 16, 12, () => col.map(q => q * .86));
      add((u, w) => { const a = u * TAU; return [sin(a) * 1.5 * (.8 + .3 * w), -R - 15 + 2.6 * w, cos(a) * 1.5 * (.8 + .3 * w)]; }, 8, 1, () => [.22, .13, .06]);
      const cab = (x0, y0, x1, y1, th) => add((u, w) => { const a = u * TAU; return [x0 + (x1 - x0) * w + sin(a) * th, y0 + (y1 - y0) * w, cos(a) * th]; }, 4, 1, () => [.05, .05, .06]);
      for (const k of [-.6, -.2, .2, .6]) cab(L * k, -R * .8, k * 2, -R - 12.4, .10); cab(0, -R - 15, 40, -cy, .13);
    };
    balloon(-330, 150, -560, 27, 10.5, .5, [.62, .40, .30], 2);
    balloon(420, 205, -860, 27, 10.5, -.9, [.40, .46, .56], 3);
    // a football, left out in the middle
    { const R = .19, nu = 28, nv = 18, base = n; for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) { const t = a / nu * TAU, f = (b / nv - .5) * PI, N = [sin(t) * cos(f), sin(f), cos(t) * cos(f)]; const seam = abs(((b / nv * 6) % 1) - .5) > .40 || abs(((a / nu * 4 + (b / nv * 6 | 0) * .5) % 1) - .5) > .455 ? .35 : 1; v.push(N[0] * R, N[1] * R, N[2] * R, ...N, .42 * seam, .19 * seam, .07 * seam, 5); n++; } for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) { const q = base + b * (nu + 1) + a, r = q + nu + 1; idx.push(q, q + 1, r, q + 1, r + 1, r); } }
    return { v: new Float32Array(v), i: new Uint32Array(idx) };
  }

  return { soldier, trees, props };
})();
