// The animal, the eight machines and the linkage. Pure kinematics: every bar here is rigid, every joint is a hinge.
window.NNE = window.NNE || {};
(() => {
  const { cross, dot, nrm } = NNE.M, TAU = Math.PI * 2, { sin, cos, exp, min, max, abs, hypot, sqrt, atan2, acos, PI, floor } = Math;
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const hash = n => { const x = sin(n * 127.1 + 11.7) * 43758.5453; return x - floor(x); };
  Object.assign(NNE, { lerp, clamp, ss, mad, sub, mix3, hash });

  // ---------- planar four-bars, solved by walking their configuration curve ----------
  const along = (a, b, u, v) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy); return [a[0] + u * dx - v * dy / l, a[1] + u * dy + v * dx / l]; };
  function trace(O, Q, a, b, c, A, B) {
    // free joints A, B with |OA|=a |AB|=b |BQ|=c. Tangent = null vector of the 3x4 Jacobian; Newton pulls each step back onto the bars.
    const x = [...A, ...B], out = []; let prev = null; const ds = .012;
    const J = () => [[2 * (x[0] - O[0]), 2 * (x[1] - O[1]), 0, 0], [2 * (x[0] - x[2]), 2 * (x[1] - x[3]), 2 * (x[2] - x[0]), 2 * (x[3] - x[1])], [0, 0, 2 * (x[2] - Q[0]), 2 * (x[3] - Q[1])]];
    const res = () => [(x[0] - O[0]) ** 2 + (x[1] - O[1]) ** 2 - a * a, (x[0] - x[2]) ** 2 + (x[1] - x[3]) ** 2 - b * b, (x[2] - Q[0]) ** 2 + (x[3] - Q[1]) ** 2 - c * c];
    const d3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const newton = () => { for (let it = 0; it < 12; it++) { const j = J(), r = res(), G = j.map(p => j.map(q => p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3])), D = d3(G), y = [0, 1, 2].map(k => d3(G.map((row, i) => row.map((v, c2) => c2 === k ? r[i] : v))) / D); let e = 0; for (let v = 0; v < 4; v++) { const s = j[0][v] * y[0] + j[1][v] * y[1] + j[2][v] * y[2]; x[v] -= s; e += abs(s); } if (e < 1e-11) break; } };
    newton(); const s0 = x.slice();
    for (let s = 0; s < 5000; s++) {
      out.push(x.slice()); const j = J(), t = [0, 1, 2, 3].map(k => (k & 1 ? -1 : 1) * d3(j.map(r => r.filter((_, i) => i !== k)))), l = hypot(...t) * (prev && t[0] * prev[0] + t[1] * prev[1] + t[2] * prev[2] + t[3] * prev[3] < 0 ? -1 : 1);
      for (let v = 0; v < 4; v++) t[v] /= l; prev = t; for (let v = 0; v < 4; v++) x[v] += ds * t[v]; newton();
      if (s > 20 && hypot(x[0] - s0[0], x[1] - s0[1], x[2] - s0[2], x[3] - s0[3]) < ds * .8) break;
    }
    return out;
  }
  // who tried, the bars, the pen's place on the coupler (u along, v across), and how far it wanders to fill out a figure
  const TRIES = [
    { who: 'Watt', O: [-2.1, 0], Q: [2.1, 0], a: 2.2, b: 1.2, c: 2.2, A: [0, .6], B: [0, -.6], u: .5, v: 0, du: .36, dv: .20, rot: PI / 2 },
    { who: 'Evans', O: [0, 0], Q: [-1, 1.6], a: 1, b: 1, c: 1.4, A: [1, 0], B: [.4, 1.4], u: 2, v: 0, du: .42, dv: .24, rot: .15 },
    { who: 'Roberts', O: [-1, 0], Q: [1, 0], a: 1.2, b: 1, c: 1.2, A: [-.5, 1.1], B: [.5, 1.1], u: .5, v: -sqrt(1.19), du: .06, dv: .40, rot: 0 },
    { who: 'Chebyshev', O: [-1, 0], Q: [1, 0], a: 2.5, b: 1, c: 2.5, A: [.5, 2], B: [-.5, 2], u: .5, v: 0, du: .12, dv: .46, rot: 0 },
    { who: 'Chebyshev', O: [0, 0], Q: [2, 0], a: 1, b: 2.5, c: 2.5, A: [1, 0], B: [2, 2], u: 2, v: 0, du: .24, dv: .46, rot: 0 },
    { who: 'Chebyshev', O: [0, 0], Q: [2, 0], a: 1, b: 2.5, c: 2.5, A: [1, 0], B: [2, 2], u: 1.55, v: .55, du: -.18, dv: .5, rot: .3 },
    { who: 'Chebyshev', O: [-1, 0], Q: [1, 0], a: 1.6, b: 1.1, c: 1.6, A: [-.5, 1.4], B: [.5, 1.4], u: .5, v: -1.0, du: .18, dv: .42, rot: 0 },
    { who: 'Chebyshev', O: [0, 0], Q: [2.2, 0], a: .8, b: 2.3, c: 1.9, A: [.8, 0], B: [2, 1.8], u: 1.7, v: -.25, du: .26, dv: .46, rot: -.2 },
  ];
  NNE.TRIES = TRIES;
  for (const t of TRIES) {
    t.path = trace(t.O, t.Q, t.a, t.b, t.c, t.A, t.B); const P = t.path.map(x => along([x[0], x[1]], [x[2], x[3]], t.u, t.v));
    // the stretch where it is most nearly straight, at least 45% of the figure long
    let ext = 0; for (let i = 0; i < P.length; i += 12) for (let j = 0; j < P.length; j += 12) ext = max(ext, hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]));
    let best = { e: 9 }; const n = P.length;
    for (let i = 0; i < n; i += 9) for (let w = 24; w < n * .7; w += 9) {
      const p = P[i], q = P[(i + w) % n], l = hypot(q[0] - p[0], q[1] - p[1]); if (l < ext * .45) continue; let d = 0;
      for (let k = 0; k <= w; k += 5) { const r = P[(i + k) % n]; d = max(d, abs((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / l); } if (d / l < best.e) best = { e: d / l, p, q }; if (d / l > .2) break;
    }
    // bring the figure (with its wandering pen) into a 2.1 unit box
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const cr = cos(t.rot), sr = sin(t.rot), rt = p => [p[0] * cr - p[1] * sr, p[0] * sr + p[1] * cr];
    for (const q of [...P, t.O, t.Q]) { const r = rt(q); x0 = min(x0, r[0]); x1 = max(x1, r[0]); y0 = min(y0, r[1]); y1 = max(y1, r[1]); }
    t.k = min(2.35 / (x1 - x0), 2.2 / (y1 - y0)); t.at = p => { const r = rt(p); return [(r[0] - (x0 + x1) / 2) * t.k, (r[1] - (y0 + y1) / 2) * t.k]; }; t.err = best.e; t.want = best.p && [t.at(best.p), t.at(best.q)];
  }

  // ---------- Peaucellier's cell ----------
  const PL = NNE.PL = { R: 1, s: .55, r: .38 }; PL.K = PL.R ** 2 - PL.s ** 2; PL.y = PL.K / (2 * PL.r); PL.half = f => PL.y * Math.tan(f); PL.max = .80;
  PL.solve = f => {
    const s = sin(f), c = cos(f), ob = 2 * PL.r * c, od = PL.K / ob, m = (ob + od) / 2, h = sqrt(max(PL.R ** 2 - m * m, 0));
    return { O: [0, 0], C: [0, -PL.r], B: [ob * s, -ob * c], D: [od * s, -od * c], A: [m * s + h * c, -m * c + h * s], E: [m * s - h * c, -m * c - h * s] };
  };

  // ---------- the squid ----------
  const EYE = NNE.EYE = { az: .95, up: .10, d: .50, r: .34 }, NA = 10, SEG = 38, TSEG = 52, MROW = 15, MN = 14;
  NNE.Squid = class {
    constructor() {
      this.p = [0, 3.35, 0]; this.F = [0, 0, 1]; this.U = [0, 1, 0]; this.R = [1, 0, 0]; this.crank = 0; this.work = 0; this.time = 0; this.breath = 0;
      this.arms = [];
      for (let k = 0; k < NA; k++) {
        const tent = k > 7, n = tent ? TSEG : SEG, r = new Float32Array(n + 1), l = new Float32Array(n);
        for (let i = 0; i <= n; i++) { const s = i / n; r[i] = tent ? (.066 - .018 * s + .062 * ss(.70, .80, s) * (1 - ss(.80, 1.0, s) * .95)) : max(.172 * Math.pow(.9435, i), .018); }
        let L = 0; const acc = new Float32Array(n + 1); for (let i = 0; i < n; i++) { l[i] = r[i] + r[i + 1]; L += l[i]; acc[i + 1] = L; }
        this.arms.push({ k, tent, n, r, l, L, acc, az: tent ? (k === 8 ? .20 : -.20) : (k + .5) * TAU / 8, cur: null, t: new Float32Array((n + 1) * 3), tmp: new Float32Array((n + 1) * 3), w: { curl: 1, reach: 0, hang: 0, hold: 0, bloom: 0 }, tw: { curl: 1, reach: 0, hang: 0, hold: 0, bloom: 0 }, stiff: 0, B: [0, 1, 0], uncurl: 0, aim: null });
      }
      this.mr = new Float32Array(MROW + 1); this.my = new Float32Array(MROW + 1); this.rest = [];
      const prof = s => .93 * Math.pow(max(1 - Math.pow(s, 2.3), 0), .60) * lerp(.80, 1, ss(0, .24, s));
      this.prof = prof;
      for (let i = 0; i <= MROW; i++) this.rest.push(prof(i / MROW * .968));
      this.barL = []; for (let i = 0; i < MROW; i++) { const a = this.rest[i], b = this.rest[i + 1], dz = lerp(.285, .175, i / MROW); this.barL.push(sqrt(dz * dz + a * a + b * b - 2 * a * b * cos(PI / MN))); }
      this.eye = { up: [0, 0], lo: [0, 0], pupil: .1, look: [0, 0, 1], tilt: 0, ember: 0, lookT: [0, 2, 10], dirs: [[0, 0, 1], [0, 0, 1]] };
      this.machine = TRIES.map((t, k) => { const a = this.arms[k].az, o = [sin(a), 0, cos(a)], x = [cos(a), 0, -sin(a)]; return { t, k, c: [o[0] * 4.55, 0, o[2] * 4.55], o, x, rise: 0, ph: hash(k + 3) * t.path.length, work: 0, last: null, pen: 1, ghost: false }; });
      this.g = { p: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], s: 0, f: 0 };
      this.siphon = [0, -.4, 1]; this.wave = 1; this.jet = 0;
    }
    w(x, y, z) { const { p, R, U, F } = this; return [p[0] + R[0] * x + U[0] * y + F[0] * z, p[1] + R[1] * x + U[1] * y + F[1] * z, p[2] + R[2] * x + U[2] * y + F[2] * z]; }
    d(x, y, z) { const { R, U, F } = this; return [R[0] * x + U[0] * y + F[0] * z, R[1] * x + U[1] * y + F[1] * z, R[2] * x + U[2] * y + F[2] * z]; }
    face(f, u) { this.F = nrm(f); this.R = nrm(cross(u, this.F)); this.U = cross(this.F, this.R); }
    root(a) { const r = a.tent ? .30 : .38; return this.w(sin(a.az) * r, -.56, cos(a.az) * r); }

    // ----- arm poses. Each fills out[] with joint positions; segment lengths are exact by construction or by the final pass -----
    // heading integrated in the arm's own plane: curvature ~ 1/(remaining length) is a logarithmic spiral, a fiddlehead
    planar(a, out, a0, kap, sway) {
      const o = this.d(sin(a.az), 0, cos(a.az)), t = this.d(cos(a.az), 0, -sin(a.az)), u = this.U, c = cos(sway), s = sin(sway), ox = mad(mad([0, 0, 0], o, c), t, s); let p = this.root(a), h = a0;
      out[0] = p[0]; out[1] = p[1]; out[2] = p[2];
      for (let i = 0; i < a.n; i++) { const l = a.l[i]; h += kap(a.acc[i] / a.L, a.L - a.acc[i]) * l; const ch = cos(h) * l, sh = sin(h) * l; p = [p[0] + ox[0] * ch + u[0] * sh, p[1] + ox[1] * ch + u[1] * sh, p[2] + ox[2] * ch + u[2] * sh]; out[i * 3 + 3] = p[0]; out[i * 3 + 4] = p[1]; out[i * 3 + 5] = p[2]; }
    }
    curl(a, out) { const t = this.time, w = 1 - a.uncurl, c = lerp(.4, a.tent ? 3.4 : 3.9, w), j = a.k * 1.7; this.planar(a, out, lerp(-.75, -.42, w) + .05 * sin(t * .5 + j), (s, rem) => c / (rem + .10) + (.10 + .16 * (1 - w)) * sin(s * 5 - t * .9 + j) * s * 2, .10 * sin(t * .31 + j) + (a.sway || 0)); }
    hang(a, out) {
      const t = this.time * .55, j = a.k * 2.4 + 1, sg = a.k % 2 ? 1 : -1, spread = lerp(-.55, -1.05, hash(a.k + 9));
      this.planar(a, out, spread + .08 * sin(t + j), (s, rem) => -.42 * (1 - ss(.0, .5, s)) + (.62 * sin(s * 5.2 - t * 1.6 + j)) * ss(.05, .6, s) + 2.3 * sg * ss(.45, 1, s) / (rem + .16) * (.75 + .25 * sin(t * .7 + j)), .30 * sin(t * .5 + j));
    }
    // the arms it has to spare, thrown out like the scrolls on a violin
    bloom(a, out) { const t = this.time, j = a.k * 1.9, back = abs(a.az - PI) / PI; this.planar(a, out, lerp(-.62, -.10, back) + .05 * sin(t * .7 + j), (s, rem) => -.30 * (1 - ss(0, .35, s)) + 4.6 * ss(.12, .75, s) / (rem + .13) * (.80 + .07 * sin(t * .6 + j)) + .12 * sin(s * 6 - t * 1.3 + j), lerp(0, .35 * (a.az < PI ? -1 : 1), back)); }
    // root to target through a cubic whose bulge is solved so the arc is exactly as long as the arm available
    bezier(a, out, d1, d2, T, m) {
      const P = this.root(a), want = a.acc[m], N = 26, q = new Float32Array((N + 1) * 3); let lo = .05, hi = 7, len = 0;
      const run = b => { const A = mad(P, d1, b), B = mad(T, d2, b); len = 0; for (let i = 0; i <= N; i++) { const t = i / N, u = 1 - t, c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t; for (let c = 0; c < 3; c++) q[i * 3 + c] = P[c] * c0 + A[c] * c1 + B[c] * c2 + T[c] * c3; if (i) len += hypot(q[i * 3] - q[i * 3 - 3], q[i * 3 + 1] - q[i * 3 - 2], q[i * 3 + 2] - q[i * 3 - 1]); } return len; };
      for (let it = 0; it < 13; it++) { const b = (lo + hi) / 2; if (run(b) > want) hi = b; else lo = b; }
      let j = 0, s0 = 0, sl = 0; const k = len / want;
      for (let i = 0; i <= m; i++) { const s = a.acc[i] * k; while (j < N - 1) { sl = hypot(q[j * 3 + 3] - q[j * 3], q[j * 3 + 4] - q[j * 3 + 1], q[j * 3 + 5] - q[j * 3 + 2]); if (s0 + sl >= s) break; s0 += sl; j++; } sl = hypot(q[j * 3 + 3] - q[j * 3], q[j * 3 + 4] - q[j * 3 + 1], q[j * 3 + 5] - q[j * 3 + 2]) || 1; const f = clamp((s - s0) / sl); for (let c = 0; c < 3; c++) out[i * 3 + c] = lerp(q[j * 3 + c], q[j * 3 + 3 + c], f); }
    }
    // rest of the arm wound round a post at c with axis n
    wind(a, out, m, n, rad, tight, lift) {
      let p = [out[m * 3], out[m * 3 + 1], out[m * 3 + 2]], t = nrm([p[0] - out[m * 3 - 3], p[1] - out[m * 3 - 2], p[2] - out[m * 3 - 1]]);
      for (let i = m; i < a.n; i++) { const l = a.l[i], f = (i - m) / (a.n - m), k = l / (rad * lerp(1, tight, f)); t = nrm(mad(t, n, lift - dot(t, n) * .35)); const b = nrm(cross(n, t)); t = nrm([t[0] * cos(k) + b[0] * sin(k), t[1] * cos(k) + b[1] * sin(k), t[2] * cos(k) + b[2] * sin(k)]); p = mad(p, t, l); out[i * 3 + 3] = p[0]; out[i * 3 + 4] = p[1]; out[i * 3 + 5] = p[2]; }
    }
    reach(a, out) { // to its machine's crank handle
      const M = this.machine[a.k], h = M.handle || M.c, o = this.d(sin(a.az), 0, cos(a.az)), m = floor(a.n * .74), T = mad([h[0], h[1] + .06, h[2]], M.x, -.12);
      this.bezier(a, out, nrm([o[0], .55, o[2]]), nrm([-M.o[0] * .25, 1, -M.o[2] * .25]), T, m); this.wind(a, out, m, [0, 1, 0], .15, .55, .05);
    }
    hold(a, out) { // to a joint of the linkage
      const A = a.aim; if (!A) return this.hang(a, out);
      const m = floor(a.n * A.frac); this.bezier(a, out, nrm(A.d1), nrm(A.d2), A.p, m); this.wind(a, out, m, A.n, A.rad, A.tight, A.lift || 0);
    }

    update(dt, c) {
      this.time += dt; this.crank += c.speed * dt; this.work += abs(c.speed) * dt;
      // breathing: a wave of radius runs up the mantle; bar lengths are fixed, so height is whatever is left
      this.breath += dt * (1.25 + abs(c.speed) * .10); let y = 0; this.my[0] = 0;
      for (let i = 0; i <= MROW; i++) { const s = i / MROW, w = sin(this.breath - s * 2.6), sq = this.jet * exp(-(((s - .35) / .4) ** 2)); this.mr[i] = this.rest[i] * (1 + (.062 * w * ss(0, .25, s) - .20 * sq)); if (i) { const a = this.mr[i - 1], b = this.mr[i], L = this.barL[i - 1]; y += sqrt(max(L * L - (a * a + b * b - 2 * a * b * cos(PI / MN)), 1e-4)); } this.my[i] = y; }
      // machines
      for (const M of this.machine) {
        if (M.rise <= 0) continue; const t = M.t, n = t.path.length, sp = c.draw * c.speed * (.80 + .16 * hash(M.k)) * n; const subs = max(1, min(64, Math.ceil(abs(sp) * dt / 7)));
        for (let q = 0; q < subs; q++) {
          M.ph += sp * dt / subs; M.work += abs(sp) * dt / subs / n; const x = this.conf(M), on = M.rise > .985 && c.draw > 0 && c.ink, W = this.pens(M).map(([u, v]) => { const L = t.at(along([x[0], x[1]], [x[2], x[3]], u, v)); return [M.c[0] + M.x[0] * L[0] + M.o[0] * L[1], M.c[2] + M.x[2] * L[0] + M.o[2] * L[1]]; }), first = M.work < 1.15;
          M.P = W[0]; if (on && M.last && M.work < 15.1) for (let i = 0; i < (first ? 1 : 3); i++) c.ink(M.last[i][0], M.last[i][1], W[i][0], W[i][1], first ? .0135 : .0046, first ? .96 : .72); M.last = on ? W : null;
        }
        const x = this.conf(M), A = t.at([x[0], x[1]]); M.h = lerp(-1.1, 0, ss(0, 1, M.rise)); M.handle = [M.c[0] + M.x[0] * A[0] + M.o[0] * A[1], M.h + .52, M.c[2] + M.x[2] * A[0] + M.o[2] * A[1]];
      }
      // arms: blend poses, let the thin end lag, then restore every segment to its exact length
      for (const a of this.arms) {
        const { t, tmp, n } = a; let W = 0; for (const k in a.w) { a.w[k] += (a.tw[k] - a.w[k]) * (1 - exp(-dt * (a.rate || 1.6))); if (a.w[k] > .002) W += a.w[k]; } t.fill(0);
        let B0 = [0, 0, 0]; const tan = this.d(cos(a.az), 0, -sin(a.az));
        for (const k in a.w) if (a.w[k] > .002) { this[k](a, tmp); const w = a.w[k] / W; for (let i = 0; i < t.length; i++) t[i] += tmp[i] * w; const b = k === 'reach' ? [0, -1, 0] : k === 'hold' && a.aim ? a.aim.n : tan; B0 = mad(B0, b, w); }
        a.B = B0; if (!a.cur) a.cur = t.slice(); const cur = a.cur, grip = max(a.w.reach, a.w.hold), base = lerp(5, 26, grip);
        for (let i = 0; i <= n; i++) { const s = i / n, k = i === 0 ? 1 : 1 - exp(-dt * base * lerp(2.2, .75, s)); for (let c2 = 0; c2 < 3; c2++) cur[i * 3 + c2] += (t[i * 3 + c2] - cur[i * 3 + c2]) * k; }
        for (let i = 0; i < n; i++) { const o = i * 3; let dx = cur[o + 3] - cur[o], dy = cur[o + 4] - cur[o + 1], dz = cur[o + 5] - cur[o + 2]; const q = a.l[i] / (hypot(dx, dy, dz) || 1); cur[o + 3] = cur[o] + dx * q; cur[o + 4] = cur[o + 1] + dy * q; cur[o + 5] = cur[o + 2] + dz * q; }
      }
    }
    // Three nibs on the coupler. The first draws the honest attempt; then all three creep outwards and fill in the family it belongs to.
    pens(M) { const t = M.t, w = min(1, max(M.work - 1.15, 0) / 14), f = w; return [[t.u + t.du * f, t.v + t.dv * f], [t.u - t.du * f, t.v - t.dv * f], [t.u + t.du * (1 + f) * (w > 0 ? 1 : 0), t.v + t.dv * (1 + f) * (w > 0 ? 1 : 0)]]; }
    conf(M) { const p = M.t.path, n = p.length; let i = M.ph % n; if (i < 0) i += n; const a = floor(i), f = i - a, x = p[a], y = p[(a + 1) % n]; return [lerp(x[0], y[0], f), lerp(x[1], y[1], f), lerp(x[2], y[2], f), lerp(x[3], y[3], f)]; }

    // ---------- emit instances ----------
    bar(mesh, A, B, n, w, t, mat, seed, hue) {
      let x = sub(B, A); const l = hypot(...x) || 1e-6; x = [x[0] / l, x[1] / l, x[2] / l]; const k = dot(n, x); let z = nrm([n[0] - x[0] * k, n[1] - x[1] * k, n[2] - x[2] * k]); const y = cross(z, x);
      this.e.put(mesh, x[0] * w, x[1] * w, x[2] * w, y[0] * w, y[1] * w, y[2] * w, z[0] * t, z[1] * t, z[2] * t, A[0], A[1], A[2], mat, seed, hue, l / w);
    }
    pin(mesh, C, d, hl, r, mat, seed, hue) { if (mesh !== 'rod') { const v = r / (hypot(C[0] - this.eyeAt[0], C[1] - this.eyeAt[1], C[2] - this.eyeAt[2]) + .01); mesh = v > .011 ? 'pinL' : v > .0042 ? 'pin' : 'pinS'; } const q = abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0], y = nrm(cross(q, d)), z = cross(d, y); this.e.put(mesh, d[0] * r, d[1] * r, d[2] * r, y[0] * r, y[1] * r, y[2] * r, z[0] * r, z[1] * r, z[2] * r, C[0] - d[0] * hl, C[1] - d[1] * hl, C[2] - d[2] * hl, mat, seed, hue, 2 * hl / r); }
    disc(mesh, C, n, x, ang, r, t, mat, seed, hue) { const y = cross(n, x), c = cos(ang), s = sin(ang), X = [x[0] * c + y[0] * s, x[1] * c + y[1] * s, x[2] * c + y[2] * s], Y = cross(n, X); this.e.put(mesh, X[0] * r, X[1] * r, X[2] * r, Y[0] * r, Y[1] * r, Y[2] * r, n[0] * t, n[1] * t, n[2] * t, C[0], C[1], C[2], mat, seed, hue, 0); }
    // mesh with its +y along u and +z towards f, per-axis scale
    solid(mesh, C, u, f, sx, sy, sz, mat, seed, hue) { const x = nrm(cross(u, f)), z = cross(x, u); this.e.put(mesh, x[0] * sx, x[1] * sx, x[2] * sx, u[0] * sy, u[1] * sy, u[2] * sy, z[0] * sz, z[1] * sz, z[2] * sz, C[0], C[1], C[2], mat, seed, hue, 0); }

    emit(e, eye) { this.e = e; this.eyeAt = eye; this.emitArms(); this.emitBody(); for (const M of this.machine) if (M.rise > .001) this.emitMachine(M); if (this.g.s > .01) this.emitCell(); }

    emitArms() {
      const Z = 16, cr = this.crank * TAU;
      for (const a of this.arms) {
        const { cur, n, r } = a, at = i => [cur[i * 3], cur[i * 3 + 1], cur[i * 3 + 2]]; let B = this.d(cos(a.az), 0, -sin(a.az)), g = cr * (a.k % 2 ? 1 : -1) * 1.0, T0 = null; const pts = []; for (let i = 0; i <= n; i++) pts.push(at(i));
        for (let i = 0; i <= n; i++) {
          const p = pts[i], q = pts[min(i + 1, n)], pr = pts[max(i - 1, 0)], T = i < n ? nrm(sub(q, p)) : T0; if (!T0) T0 = T;
          // transport the hinge axis, easing towards the one the pose wants
          const ft = i / n, want = a.B; let b = mad(B, want, .10 + .25 * ft); const Ta = nrm([T[0] + T0[0], T[1] + T0[1], T[2] + T0[2]]); let k = dot(b, Ta); B = nrm([b[0] - Ta[0] * k, b[1] - Ta[1] * k, b[2] - Ta[2] * k]);
          const ri = r[i], hue = a.k * .37 + ft * 2.2, seed = hash(a.k * 41 + i);
          // rolling contact: each wheel's angle follows from the last one and the bend between them
          if (i) { const c = cross(T0, T), beta = atan2(dot(c, B), dot(T0, T)); g = PI - PI / Z - g - beta; }
          const N = cross(B, T); // in-plane normal
          this.disc(ri > .045 ? 'gearA' : 'gearB', p, B, T, g, ri, ri * .20, i % 7 === 3 ? 2 : 0, seed, hue);
          if (i < n) {
            const off = ri * (i % 2 ? .34 : .46), w = ri * .40;
            for (const s of [1, -1]) this.bar('link', mad(p, B, off * s), mad(q, B, off * s), [B[0] * s, B[1] * s, B[2] * s], w, ri * .06, 0, seed * .7 + .1 * s, hue);
          }
          this.pin(ri > .06 ? 'pin' : 'pinS', p, B, ri * .56, ri * .27, 3, seed, hue);
          // sucker cup, and a dorsal scale like a lame of armour
          if (ri > .03) this.solid('cup', mad(p, N, -ri * 1.10), N, T, ri * .36, ri * .5, ri * .36, 1, seed, hue);
          T0 = T;
        }
      }
    }

    emitBody() {
      const { p, U, F, R, mr, my, time } = this, cr = this.crank * TAU;
      this.solid('sphere', p, U, F, .70, .58, .66, 10, .3, .2);
      this.solid('ringFat', this.w(0, -.44, 0), U, F, .44, .36, .44, 0, .2, .3); this.solid('ring', this.w(0, -.55, 0), U, F, .37, .5, .37, 2, .6, .3); this.solid('sphere', this.w(0, -.52, 0), U, F, .33, .20, .33, 1, .7, .3);
      this.solid('ringFat', this.w(0, .46, 0), U, F, .60, .34, .60, 0, .5, .4); this.disc('wheelC', this.w(0, .60, 0), U, F, cr * .5, .80, .035, 0, .35, .45); this.solid('ring', this.w(0, .66, 0), U, F, .70, .5, .70, 2, .3, .5);
      for (let i = 0; i < 16; i++) { const a = i * TAU / 16; this.pin('pin', this.w(sin(a) * .69, .47, cos(a) * .69), this.d(sin(a), 0, cos(a)), .015, .032, 4, hash(i), .4); }
      // the lattice
      const y0 = .66, node = []; for (let i = 0; i <= MROW; i++) { const row = []; for (let j = 0; j < MN; j++) { const a = (j + (i & 1) * .5) * TAU / MN; row.push([this.w(sin(a) * mr[i], y0 + my[i], cos(a) * mr[i]), this.d(sin(a), 0, cos(a))]); } node.push(row); }
      for (let i = 0; i <= MROW; i++) for (let j = 0; j < MN; j++) {
        const [q, n] = node[i][j], hue = 1 + i / MROW * 1.6 + j * .04, sd = hash(i * 31 + j), wd = lerp(.046, .026, i / MROW); this.pin('pin', q, n, .030, wd * .72, 3, sd, hue);
        if (i < MROW) { const jr = i & 1 ? [j, (j + 1) % MN] : [j, (j + MN - 1) % MN]; const b1 = node[i + 1][jr[0]], b2 = node[i + 1][jr[1]]; this.bar('link', mad(q, n, .014), mad(b1[0], b1[1], .014), n, wd, .010, 0, sd, hue); this.bar('link', mad(q, n, -.012), mad(b2[0], b2[1], -.012), n, wd, .010, 1, sd * .5, hue); }
      }
      const top = y0 + my[MROW]; this.solid('finial', this.w(0, top + .02, 0), U, F, mr[MROW] * 1.03, .52, mr[MROW] * 1.03, 10, .4, 2.6);
      // fins: ruffles of hinged blades
      const NB = 24; for (const sd of [1, -1]) for (let i = 0; i < NB; i++) {
        const t = (i + .5) / NB, s = lerp(.50, .985, t), fi = s * MROW, i0 = min(floor(fi), MROW - 1), f = fi - i0, r = lerp(mr[i0], mr[i0 + 1], f), yy = y0 + lerp(my[i0], my[i0 + 1], f), len = 1.18 * Math.pow(sin(PI * Math.pow(t, .82)), .72) + .06;
        const ph = time * 1.9 - t * 6.2 + (sd > 0 ? 0 : .35), an = .42 * this.wave * sin(ph) - .08, d = nrm(this.d(sd * cos(an), .16 + .55 * (t - .4), sin(an))), root = this.w(sd * r * 1.02, yy, 0), tipx = cos(ph) * .25; const n = nrm(cross(d, this.d(0, 1, tipx))); const wd = .062;
        this.bar('leaf', root, mad(root, d, len), sd > 0 ? n : [-n[0], -n[1], -n[2]], wd, .006, i % 2 ? 0 : 1, hash(i * 3 + sd), 1.9 + t * .9); this.pin('pinS', root, nrm(cross(d, n)), .03, .026, 3, hash(i), 2);
      }
      // inside: the pen, three hearts, a train of wheels, the ink
      this.solid('gladius', this.w(0, y0 + .02, -.30), U, F, .95, top - y0 - .12, .9, 6, .5, 0);
      const hb = [[0, 1.42, .16, .30, 1], [.40, 1.02, .22, .19, 1.9], [-.40, 1.02, .22, .19, 1.9]];
      hb.forEach(([x, y, z, r, w], i) => { const an = 1.9 * sin(time * 3.1 * w * .5 + i * .4), C = this.w(x, y0 + y * .92 - .3, z); this.disc('wheel', C, F, U, an, r, .016, 0, .2 + i * .3, .8); this.disc('spring', mad(C, F, .03), F, U, an * .5, r * .82, .15, 2, .4, .8); this.pin('pin', C, F, .07, .034, 3, .3, .8); for (let j = 0; j < 8; j++) { const q = an + j * TAU / 8, b = mad(mad(C, U, cos(q) * r * 1.03), R, -sin(q) * r * 1.03); this.pin('pinS', b, nrm(sub(b, C)), .012, .016, 4, hash(j), .8); } });
      let cx = .0, cy = 2.02, ang = cr * .35; const tr = [[.33, 'wheel', 0], [.11, 'gearA', 1.0], [.27, 'wheel', 2.3], [.09, 'gearA', 1.1], [.21, 'wheel', 1.95], [.07, 'gearA', 1.0]]; let pr = 0, dr = 1;
      tr.forEach(([r, m, th], i) => { if (i) { cx += cos(th) * (pr + r); cy += sin(th) * (pr + r); dr *= -pr / r; } const C = this.w(cx, y0 + cy, i % 2 ? .02 : .05); this.disc(m, C, F, R, ang * dr + i * .2, r, .02, i % 2 ? 2 : 0, .15 * i, 1 + i * .1); this.pin('pin', C, F, .06, r > .15 ? .035 : .024, 3, .4, 1); pr = r; });
      this.solid('flask', this.w(.02, y0 + .66, -.06), U, F, .17, .26, .17, 7, 0, 0); this.solid('ringFat', this.w(.02, y0 + .92, -.06), U, F, .04, .06, .04, 0, 0, 0);
      // eyes
      const E = this.eye; for (const k of [0, 1]) {
        const s = k ? -1 : 1, az = s * EYE.az, ax = nrm(this.d(sin(az), EYE.up, cos(az))), C = mad(this.w(0, .05, 0), ax, EYE.d), r = EYE.r; const up0 = nrm(sub(U, mad([0, 0, 0], ax, dot(U, ax)))), rt = cross(up0, ax);
        this.solid('barrel', mad(C, ax, .05), ax, up0, r, r * .9, r, 0, .25, .3); const q = E.dirs[k]; this.solid('sphere', C, nrm(sub(U, mad([0, 0, 0], q, dot(U, q)))), q, r, r, r, 5, E.pupil, E.ember);
        const tl = E.tilt * s, x2 = nrm(mad(mad([0, 0, 0], rt, cos(tl)), up0, sin(tl))), y2 = nrm(cross(ax, x2)); // lid hinge line
        for (const [o, sg, rr] of [[E.up[k], 1, 1.075], [E.lo[k], -1, 1.05]]) { const h = PI / 2 + o, pole = nrm(mad(mad([0, 0, 0], ax, cos(h)), y2, sin(h) * sg)); this.solid('lid', C, pole, x2, r * rr, r * rr, r * rr, 10, .62, .3); }
        for (let j = 0; j < 12; j++) { const a = j * TAU / 12, dd = nrm(mad(mad([0, 0, 0], rt, cos(a)), up0, sin(a))); this.pin('pinS', mad(mad(C, ax, .055), dd, r * 1.17), ax, .012, .020, 4, hash(j + k), .3); }
      }
      // siphon
      const sp = this.w(0, -.24, .50), sd = nrm(this.siphon); this.solid('ball', sp, U, F, .13, .13, .13, 0, .2, .3); this.solid('funnel', mad(sp, sd, .04), sd, abs(dot(sd, U)) > .95 ? F : U, .155, .36, .155, 0, .45, .3); this.solid('sphere', mad(sp, sd, .30), sd, abs(dot(sd, U)) > .95 ? F : U, .060, .01, .060, 7, 0, 0);
    }

    emitMachine(M) {
      const t = M.t, x = this.conf(M), h = M.h, up = [0, 1, 0], W = (q, y) => { const a = t.at(q); return [M.c[0] + M.x[0] * a[0] + M.o[0] * a[1], h + y, M.c[2] + M.x[2] * a[0] + M.o[2] * a[1]]; }, A = [x[0], x[1]], B = [x[2], x[3]], hue = M.k * .4;
      for (const [q, c, y] of [[t.O, A, .33], [t.Q, B, .33]]) {
        const f = W(q, 0); this.solid('foot', f, up, M.o, .17, .10, .17, 10, .4, hue); this.pin('rod', [f[0], h + .19, f[2]], up, .17, .030, 0, .5, hue); const c2 = W(c, y); this.bar('linkFine', W(q, y), c2, up, .058, .013, 0, .3, hue); this.pin('pin', W(q, y), up, .035, .036, 3, .3, hue); const an = atan2(c2[0] - f[0], c2[2] - f[2]);
        this.disc('wheel', [f[0], h + .235, f[2]], up, M.x, an * 1, .27, .016, 0, .6, hue); this.pin('pinS', [c2[0], h + .36, c2[2]], up, .055, .030, 3, .4, hue);
      }
      const [Pa, Pb, Pc] = this.pens(M).map(([u, v]) => along(A, B, u, v)), P = Pa, a1 = W(A, .37), b1 = W(B, .37), p1 = W(P, .385);
      this.bar('linkFine', a1, b1, up, .05, .012, 0, .8, hue); const near = u => along(A, B, u, 0); this.bar('linkFine', W(near(t.u > .9 ? .75 : .1), .395), p1, up, .036, .010, 2, .4, hue); this.bar('linkFine', t.u > .9 ? b1 : W(near(.9), .40), [p1[0], p1[1] + .012, p1[2]], up, .036, .010, 2, .7, hue);
      this.pin('pin', [p1[0], p1[1] + .01, p1[2]], up, .035, .034, 3, .4, hue); this.pin('rod', [p1[0], h + .27, p1[2]], up, .10, .017, 0, .3, hue); this.solid('nib', [p1[0], h + .002, p1[2]], up, M.o, .034, .20, .034, 0, .3, hue);
      for (const q of [Pb, Pc]) { const e2 = W(q, .385); if (hypot(e2[0] - p1[0], e2[2] - p1[2]) < .04) continue; this.bar('linkFine', p1, e2, up, .026, .007, 0, .5, hue); this.pin('pinS', e2, up, .025, .026, 3, .4, hue); this.pin('rod', [e2[0], h + .27, e2[2]], up, .10, .012, 0, .3, hue); this.solid('nib', [e2[0], h + .002, e2[2]], up, M.o, .026, .20, .026, 0, .3, hue); }
      const hd = M.handle; this.pin('rod', [hd[0], h + .54, hd[2]], up, .16, .024, 0, .3, hue); this.solid('ball', [hd[0], h + .73, hd[2]], up, M.o, .045, .045, .045, 3, 0, 0);
    }

    cellAt(q, z = 0) { const g = this.g, s = g.s; return [0, 1, 2].map(i => g.p[i] + (g.x[i] * q[0] + g.y[i] * q[1] + g.z[i] * z) * s); }
    emitCell() {
      const g = this.g, c = PL.solve(g.f), k = g.s, z = .035, L = (a, b, dz, w = .044, m = 9) => this.bar('linkFine', this.cellAt(a, dz), this.cellAt(b, dz), g.z, w * k, .012 * k, m, .4, 0);
      L(c.O, c.C, -z, .055, 0); L(c.O, c.A, z * 1.0); L(c.O, c.E, z * 1.8); L(c.C, c.B, 0, .042); L(c.A, c.B, 0); L(c.E, c.B, z); L(c.A, c.D, -z * .2); L(c.E, c.D, z * .8);
      for (const [q, r] of [[c.O, .052], [c.C, .042], [c.A, .038], [c.E, .038], [c.B, .040], [c.D, .040]]) this.pin('pin', this.cellAt(q, z * .5), g.z, .062 * k, r * k, 3, .5, 0);
      this.solid('nib', this.cellAt([c.D[0], c.D[1] - .008], -.06), g.y, g.z, .036 * k, .19 * k, .036 * k, 0, .3, 0);
    }
  };
})();
