// The etymologist and the dog. Both are modelled as distance fields, meshed once with surface nets,
// then skinned. The dog also gets shells of fur.
(() => {
  const V = DB.V, { add, sub, mul, dot, cross, norm, len, mad, mix } = V;

  // KIT is self-contained so its source can also run inside a worker.
  const KIT = () => {
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  /* ---------- affine 3x4 matrices as [r0,r1,r2 rows as flat 9, t3] ---------- */
  const M = {
    id: () => ({ r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] }),
    rot: (m, v) => { const r = m.r; return [r[0] * v[0] + r[1] * v[1] + r[2] * v[2], r[3] * v[0] + r[4] * v[1] + r[5] * v[2], r[6] * v[0] + r[7] * v[1] + r[8] * v[2]]; },
    pt: (m, v) => add(M.rot(m, v), m.t),
    mul: (a, b) => { const r = [], x = a.r, y = b.r; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(x[i * 3] * y[j] + x[i * 3 + 1] * y[3 + j] + x[i * 3 + 2] * y[6 + j]); return { r, t: M.pt(a, b.t) }; },
    axis: (ax, a) => { const [x, y, z] = norm(ax), c = Math.cos(a), s = Math.sin(a), k = 1 - c; return { r: [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k], t: [0, 0, 0] }; },
    euler: (x, y, z) => M.mul(M.axis([0, 1, 0], y), M.mul(M.axis([1, 0, 0], x), M.axis([0, 0, 1], z))),
    align: (a, b) => { const d = Math.min(1, Math.max(-1, dot(a, b))); const c = cross(a, b); if (len(c) < 1e-5) return d > 0 ? M.id() : M.axis([1, 0, 0], Math.PI); return M.axis(c, Math.acos(d)); },
    about: (p, rot, to) => ({ r: rot.r, t: sub(to || p, M.rot(rot, p)) }), // rotate about p, land p on `to`
    place: (pos, yaw) => ({ r: M.axis([0, 1, 0], yaw).r, t: pos }),
    inv: m => { const r = m.r, q = [r[0], r[3], r[6], r[1], r[4], r[7], r[2], r[5], r[8]]; const k = { r: q, t: [0, 0, 0] }; k.t = mul(M.rot(k, m.t), -1); return k; },
  };

  /* ---------- primitives ---------- */
  const cone = (bone, a, b, ra, rb, k, col, o = {}) => { const ba = sub(b, a), l2 = dot(ba, ba); return { bone, k, col, ...o, f: p => { const x = p[0] - a[0], y = p[1] - a[1], z = p[2] - a[2]; let h = (x * ba[0] + y * ba[1] + z * ba[2]) / l2; h = h < 0 ? 0 : h > 1 ? 1 : h; return Math.hypot(x - ba[0] * h, y - ba[1] * h, z - ba[2] * h) - (ra + (rb - ra) * h); } }; };
  const ell = (bone, c, r, k, col, o = {}) => ({ bone, k, col, ...o, f: p => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2]; const a = Math.sqrt(x * x + y * y + z * z), b = Math.hypot(x / r[0], y / r[1], z / r[2]); return b < 1e-6 ? -Math.min(...r) : a * (a - 1) / b; } });
  const box = (bone, c, h, rad, k, col, o = {}) => ({ bone, k, col, ...o, f: p => { const x = Math.abs(p[0] - c[0]) - h[0] + rad, y = Math.abs(p[1] - c[1]) - h[1] + rad, z = Math.abs(p[2] - c[2]) - h[2] + rad; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - rad; } });
  const both = f => [f(1), f(-1)];

  /* ---------- naive surface nets with block culling ---------- */
  function mesh(prims, lo, hi, h, paint) {
    const N = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h / 4) * 4 + 1), [nx, ny, nz] = N, grid = new Float32Array(nx * ny * nz).fill(1), at = (x, y, z) => x + nx * (y + ny * z);
    const field = (p, set) => { let d = 1e3; for (const q of set) { const e = q.f(p); if (q.hard) { if (e < d) d = e; continue; } const k = q.k, g = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - g * g * k * .25; } return d; };
    const p = [0, 0, 0], B = 4, near = new Map();
    for (let z = 0; z < nz - 1; z += B) for (let y = 0; y < ny - 1; y += B) for (let x = 0; x < nx - 1; x += B) {
      p[0] = lo[0] + (x + 2) * h; p[1] = lo[1] + (y + 2) * h; p[2] = lo[2] + (z + 2) * h; const d = field(p, prims); if (Math.abs(d) > h * 5.5) { if (d < 0) for (let k = 0; k <= B; k++) for (let j = 0; j <= B; j++) for (let i = 0; i <= B; i++) grid[at(x + i, y + j, z + k)] = -1; continue; }
      const set = prims.filter(q => q.f(p) < h * 9 + q.k); near.set(at(x, y, z), set); // only the parts that can matter in this block
      for (let k = 0; k <= B; k++) for (let j = 0; j <= B; j++) for (let i = 0; i <= B; i++) { const q = at(x + i, y + j, z + k); if (grid[q] === 1) { p[0] = lo[0] + (x + i) * h; p[1] = lo[1] + (y + j) * h; p[2] = lo[2] + (z + k) * h; grid[q] = field(p, set); } }
    }
    const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      let m = 0, sx = 0, sy = 0, sz = 0, n = 0; const g = []; for (let c = 0; c < 8; c++) { const v = grid[at(x + (c & 1), y + (c >> 1 & 1), z + (c >> 2))]; g.push(v); if (v < 0) m |= 1 << c; } if (m === 0 || m === 255) continue;
      for (let a = 0; a < 8; a++) for (let b = 1; b < 8; b <<= 1) { if (a & b) continue; const c = a | b; if ((g[a] < 0) === (g[c] < 0)) continue; const t = g[a] / (g[a] - g[c]); sx += (a & 1) + (b === 1 ? t : 0); sy += (a >> 1 & 1) + (b === 2 ? t : 0); sz += (a >> 2) + (b === 4 ? t : 0); n++; }
      id[at(x, y, z)] = pos.length / 3; pos.push(lo[0] + (x + sx / n) * h, lo[1] + (y + sy / n) * h, lo[2] + (z + sz / n) * h);
    }
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
      const s = grid[at(x, y, z)] < 0; const q = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
      if (s !== grid[at(x + 1, y, z)] < 0) q(id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)], s);
      if (s !== grid[at(x, y + 1, z)] < 0) q(id[at(x - 1, y, z - 1)], id[at(x - 1, y, z)], id[at(x, y, z)], id[at(x, y, z - 1)], s);
      if (s !== grid[at(x, y, z + 1)] < 0) q(id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)], s);
    }
    const setAt = v => { const c = [0, 1, 2].map(i => Math.min(N[i] - 2, Math.max(0, Math.floor((v[i] - lo[i]) / h))) & ~3); return near.get(at(...c)) || prims; };
    const nv = pos.length / 3, nor = new Float32Array(nv * 3), col = new Float32Array(nv * 4), bi = new Float32Array(nv * 4), bw = new Float32Array(nv * 4), e = h * .7;
    for (let i = 0; i < nv; i++) {
      const v = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], set = setAt(v), g = [0, 1, 2].map(a => { const u = v.slice(), w = v.slice(); u[a] += e; w[a] -= e; return field(u, set) - field(w, set); }), n = norm(g); nor.set(n, i * 3);
      const best = {}; let dm = 1e3, pr = null; for (const q of set) { const d = q.f(v); if (d < (best[q.bone] ?? 1e3)) best[q.bone] = d; if (d - (q.pri || 0) < dm) { dm = d - (q.pri || 0); pr = q; } }
      const dmin = Math.min(...Object.values(best)); let ws = Object.entries(best).map(([b, d]) => [+b, Math.exp(-(d - dmin) * (pr.stiff || 55))]).sort((a, b) => b[1] - a[1]).slice(0, 4); if (pr.rigid) ws = [[pr.bone, 1]]; const sw = ws.reduce((a, b) => a + b[1], 0);
      ws.forEach(([b, w], k) => { bi[i * 4 + k] = b; bw[i * 4 + k] = w / sw; }); col.set(paint(v, n, pr), i * 4);
    }
    return { pos: new Float32Array(pos), nor, col, bi, bw, idx: new Uint32Array(idx) };
  }
  // small rigid parametric patches (eyes, nose, tongue, spectacles) appended to a mesh; f(u, v) -> [point, normal]
  function patch(m, bone, f, nu, nv, col) {
    const base = m.pos.length / 3, P = [], N = [], I = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, n] = f(i / nu * 2 * Math.PI, j / nv); P.push(...p); N.push(...norm(n)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; I.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1); }
    const n = P.length / 3, cat = (x, y) => { const o = new Float32Array(x.length + y.length); o.set(x); o.set(y, x.length); return o; }, rep = v => { const o = []; for (let i = 0; i < n; i++) o.push(...v); return o; };
    const ix = new Uint32Array(m.idx.length + I.length); ix.set(m.idx); ix.set(I.map(q => q + base), m.idx.length);
    return { pos: cat(m.pos, P), nor: cat(m.nor, N), col: cat(m.col, rep(col)), bi: cat(m.bi, rep([bone, 0, 0, 0])), bw: cat(m.bw, rep([1, 0, 0, 0])), idx: ix };
  }
  const ball = (m, bone, c, r, col, tilt) => { const T = tilt ? M.axis([1, 0, 0], tilt) : M.id(); return patch(m, bone, (f, v) => { const t = v * Math.PI, d = [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)]; return [add(c, M.rot(T, [d[0] * r[0], d[1] * r[1], d[2] * r[2]])), M.rot(T, [d[0] / r[0], d[1] / r[1], d[2] / r[2]])]; }, 14, 10, col); };
  const ring = (m, bone, c, R, r, col) => patch(m, bone, (f, v) => { const t = v * Math.PI * 2, n = [Math.cos(f) * Math.cos(t), Math.sin(f) * Math.cos(t), Math.sin(t)]; return [[c[0] + Math.cos(f) * R + n[0] * r, c[1] + Math.sin(f) * R + n[1] * r, c[2] + n[2] * r], n]; }, 24, 7, col);

  /* ================================================================ the dog */
  const DOG = {
    pelvis: 0, chest: 1, neck: 2, head: 3, jaw: 4, earL: 5, earR: 6, t1: 7, t2: 8, t3: 9, t4: 10, fL: 11, fR: 14, hL: 17, hR: 20,
    J: [[0, .50, -.24], [0, .52, 0], [0, .59, .20], [0, .735, .325], [0, .722, .375], [.050, .815, .335], [-.050, .815, .335], [0, .575, -.335], [0, .635, -.445], [0, .735, -.500], [0, .835, -.480],
      ...both(s => [[s * .078, .47, .175], [s * .085, .305, .125], [s * .085, .115, .160]]).flat(), ...both(s => [[s * .075, .47, -.265], [s * .090, .305, -.185], [s * .088, .155, -.335]]).flat()],
    PAR: [-1, 0, 1, 2, 3, 3, 3, 0, 7, 8, 9, 1, 11, 12, 1, 14, 15, 0, 17, 18, 0, 20, 21],
  };
  const TAN = [.56, .29, .105], CREAM = [.86, .69, .46], DARK = [.20, .095, .045];
  function buildDog() {
    const D = DOG, pr = [
      cone(1, [0, .515, .13], [0, .53, -.06], .128, .118, .06, 0, { fur: .050 }), cone(0, [0, .53, -.06], [0, .535, -.27], .116, .108, .06, 0, { fur: .046 }),
      ell(1, [0, .455, .12], [.105, .135, .155], .06, 0, { fur: .050 }), cone(2, [0, .56, .17], [0, .715, .315], .108, .070, .07, 0, { fur: .058 }),
      ell(3, [0, .775, .345], [.074, .066, .084], .03, 1, { fur: .020 }), ...both(s => ell(3, [s * .036, .742, .372], [.042, .040, .055], .03, 1, { fur: .022 })),
      cone(3, [0, .752, .400], [0, .742, .500], .041, .027, .022, 2, { fur: .006 }), ...both(s => ell(3, [s * .026, .806, .392], [.024, .017, .026], .02, 1, { fur: .009 })),
      cone(4, [0, .722, .395], [0, .715, .485], .024, .015, .010, 2, { fur: .008 }),
      ...both(s => cone(s > 0 ? 5 : 6, [s * .050, .815, .338], [s * .066, .895, .332], .027, .007, .022, 3, { fur: .014 })), ...both(s => cone(s > 0 ? 5 : 6, [s * .040, .815, .343], [s * .064, .888, .336], .020, .006, .02, 3, { fur: .014 })),
      cone(7, [0, .575, -.335], [0, .635, -.445], .036, .036, .03, 4, { fur: .075 }), cone(8, [0, .635, -.445], [0, .735, -.500], .034, .034, .03, 4, { fur: .092 }), cone(9, [0, .735, -.500], [0, .835, -.480], .032, .028, .03, 4, { fur: .096 }), cone(10, [0, .835, -.480], [0, .895, -.400], .026, .014, .03, 4, { fur: .085 }),
      ...both(s => { const b = s > 0 ? D.fL : D.fR; return [cone(b, [s * .072, .47, .165], [s * .085, .305, .125], .062, .038, .045, 5, { fur: .028 }), cone(b + 1, [s * .085, .305, .125], [s * .085, .115, .160], .036, .023, .02, 5, { fur: .014 }), cone(b + 2, [s * .085, .115, .160], [s * .086, .035, .178], .023, .027, .02, 6, { fur: .010 }), ell(b + 2, [s * .086, .024, .198], [.031, .024, .044], .02, 6, { fur: .010 })]; }).flat(),
      ...both(s => { const b = s > 0 ? D.hL : D.hR; return [cone(b, [s * .070, .475, -.255], [s * .090, .315, -.190], .088, .050, .05, 5, { fur: .036 }), cone(b + 1, [s * .090, .310, -.185], [s * .088, .155, -.335], .046, .024, .025, 5, { fur: .022 }), cone(b + 2, [s * .088, .155, -.335], [s * .088, .035, -.300], .023, .025, .02, 6, { fur: .010 }), ell(b + 2, [s * .088, .023, -.278], [.030, .023, .045], .02, 6, { fur: .010 })]; }).flat(),
    ];
    const paint = (v, n, q) => {
      let c = TAN; const [x, y, z] = v;
      const under = Math.max(0, Math.min(1, (-n[1] - .05) * 1.6 + (q.col === 0 ? (.50 - y) * 7 : 0)));
      if (q.col === 0) { c = mix(TAN, DARK, Math.max(0, Math.min(1, (y - .585) * 13)) * .75); c = mix(c, CREAM, Math.min(1, under + Math.max(0, Math.min(1, (z - .13) * 7)) * Math.max(0, Math.min(1, (.60 - y) * 6)))); }
      if (q.col === 1) { c = mix(TAN, DARK, Math.max(0, Math.min(1, (y - .81) * 16)) * .5); c = mix(c, CREAM, Math.max(0, Math.min(1, (.752 - y) * 26))); const b = Math.hypot(Math.abs(x) - .027, y - .808, z - .415); c = mix(c, CREAM, Math.max(0, 1 - b * 55)); }
      if (q.col === 2) c = mix(CREAM, DARK, Math.max(0, Math.min(1, (y - .762) * 40)) * .55);
      if (q.col === 3) c = z > .343 && n[2] > .35 ? mix(CREAM, [.7, .4, .32], .5) : mix(TAN, DARK, .55);
      if (q.col === 4) c = mix(TAN, CREAM, Math.max(0, Math.min(1, n[1] * -1.4 + (z + .47) * 6)));
      if (q.col === 5) c = mix(TAN, CREAM, Math.max(0, Math.min(1, (.25 - y) * 7)));
      if (q.col === 6) c = CREAM;
      const ex = Math.hypot(Math.abs(x) - .0365, y - .786, z - .412); let fur = q.fur; if (z > .3 && y > .7) { fur *= Math.max(.12, Math.min(1, (ex - .014) * 26)); c = mix(DARK, c, Math.max(0, Math.min(1, (ex - .0165) * 130))); if (q.col === 2 || q.bone === 4) c = mix([.05, .025, .02], c, Math.min(1, Math.abs(y - .7265) * 260)); }
      return [...c, Math.max(fur, .0008)];
    };
    let m = mesh(pr, [-.20, -.03, -.58], [.20, .95, .58], .0098, paint);
    for (const s of [1, -1]) m = ball(m, 3, [s * .0365, .786, .4135], [.0140, .0142, .0120], [.030, .012, .005, -1]);
    m = ball(m, 3, [0, .757, .521], [.0185, .0135, .0135], [.018, .014, .014, -2]); m = ball(m, 4, [0, .728, .470], [.0150, .0045, .042], [.72, .16, .17, -3], .12);
    return m;
  }

  /* ================================================================ the etymologist */
  const MAN = {
    pelvis: 0, chest: 1, head: 2, aL: 3, aR: 5, lL: 7, lR: 10,
    J: [[0, .95, 0], [0, 1.10, 0], [0, 1.50, .005], ...both(s => [[s * .185, 1.415, 0], [s * .245, 1.135, -.01]]).flat(), ...both(s => [[s * .092, .92, 0], [s * .102, .50, .012], [s * .108, .085, -.015]]).flat()],
    PAR: [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11],
  };
  function buildMan() {
    const TWEED = 0, CORD = 1, SKIN = 2, HAIR = 3, BOOT = 4, BOOK = 5, STRAP = 6, CAP = 7, GLOVE = 8;
    const pr = [
      cone(1, [0, 1.12, .0], [0, 1.34, -.005], .142, .150, .06, TWEED), cone(1, [-.125, 1.405, -.005], [.125, 1.405, -.005], .074, .074, .06, TWEED), ell(0, [0, .985, 0], [.165, .15, .128], .06, TWEED), cone(0, [0, .93, -.01], [0, .80, -.02], .150, .152, .05, TWEED),
      cone(2, [0, 1.45, 0], [0, 1.56, .012], .054, .050, .03, SKIN), ell(2, [0, 1.655, .015], [.074, .100, .090], .02, SKIN, { stiff: 200 }), cone(2, [0, 1.665, .095], [0, 1.640, .122], .010, .016, .012, SKIN, { stiff: 200 }),
      ell(2, [0, 1.582, .064], [.062, .066, .050], .02, HAIR, { stiff: 200 }), ell(2, [0, 1.655, -.022], [.084, .088, .084], .02, HAIR, { stiff: 200 }), ...both(s => ell(2, [s * .080, 1.648, .010], [.014, .028, .019], .01, SKIN, { stiff: 200 })),
      ell(2, [0, 1.737, .004], [.104, .044, .118], .02, CAP, { stiff: 200, pri: .004 }), ell(2, [0, 1.722, .112], [.070, .013, .052], .02, CAP, { stiff: 200 }), cone(1, [-.05, 1.475, .02], [.05, 1.475, .02], .062, .062, .03, STRAP + 3),
      ...both(s => { const b = s > 0 ? 3 : 5; return [cone(b, [s * .185, 1.405, 0], [s * .245, 1.135, -.01], .064, .052, .05, TWEED), cone(b + 1, [s * .245, 1.135, -.01], [s * .272, .885, .035], .050, .040, .025, TWEED), ell(b + 1, [s * .278, .825, .050], [.034, .052, .040], .012, GLOVE)]; }).flat(),
      ...both(s => { const b = s > 0 ? 7 : 10; return [cone(b, [s * .088, .92, 0], [s * .102, .50, .012], .092, .062, .05, CORD), cone(b + 1, [s * .102, .50, .012], [s * .108, .13, -.015], .061, .048, .03, CORD), cone(b + 2, [s * .108, .16, -.018], [s * .108, .07, -.012], .055, .052, .012, BOOT), ell(b + 2, [s * .110, .045, .055], [.052, .046, .128], .03, BOOT)]; }).flat(),
      box(1, [0, 1.225, -.205], [.145, .195, .062], .012, .008, BOOK, { hard: true, rigid: true }), ...both(s => cone(1, [s * .092, 1.05, -.13], [s * .092, 1.40, -.115], .013, .013, .01, STRAP, { hard: true })), ...both(s => cone(1, [s * .092, 1.41, -.10], [s * .088, 1.40, .078], .014, .014, .01, STRAP, { hard: true })), ...both(s => cone(1, [s * .088, 1.40, .078], [s * .100, 1.10, .140], .014, .014, .01, STRAP, { hard: true })),
      cone(0, [-.135, 1.005, .04], [.135, 1.005, .04], .020, .020, .01, STRAP, { hard: true }), ell(0, [0, 1.0, .150], [.028, .034, .018], .01, STRAP),
      ell(3, [.232, 1.165, -.055], [.026, .045, .016], .01, STRAP), ell(5, [-.232, 1.165, -.055], [.026, .045, .016], .01, STRAP),
    ];
    const C = [[.235, .165, .090], [.150, .085, .042], [.60, .33, .22], [.74, .70, .64], [.085, .042, .022], [.34, .030, .022], [.20, .095, .038], [.150, .130, .085], [.30, .17, .075], [.55, .05, .035]];
    const paint = (v, n, q) => { let c = C[q.col], mat = [0, 1, 3, 4, 2, 5, 2, 0, 2, 0][q.col]; if (q.col === BOOK && (Math.abs(n[1]) > .7 || Math.abs(n[0]) > .7) && v[2] < -.153 && v[2] > -.257) { c = [.80, .70, .50]; mat = 6; } return [...c, mat]; };
    let m = mesh(pr, [-.36, -.02, -.30], [.36, 1.82, .26], .0125, paint);
    m = ball(m, 2, [0, 1.752, .126], [.024, .024, .016], [1, .92, .75, 7]);
    for (const s of [1, -1]) { m = ring(m, 2, [s * .032, 1.664, .112], .0245, .0024, [.55, .42, .20, 8]); m = ball(m, 2, [s * .031, 1.665, .100], [.0080, .0090, .006], [.02, .012, .01, -1]); }
    for (const s of [1, -1]) m = ball(m, 2, [s * .067, 1.668, .070], [.0022, .0022, .046], [.55, .42, .20, 8]); m = ball(m, 2, [0, 1.669, .114], [.009, .002, .002], [.55, .42, .20, 8]);
    return m;
  }

  return { M, DOG, MAN, buildDog, buildMan };
  };
  const kit = KIT(), { M, DOG, MAN } = kit; Object.assign(DB, { M, DOG, MAN });

  DB.buildBodies = async () => {
    const up = m => Object.assign(DB.mesh([[m.pos, 3], [m.nor, 3], [m.col, 4], [m.bi, 4], [m.bw, 4]], m.idx), { tris: m.idx.length / 3 });
    const inWorker = fn => new Promise((ok, no) => {
      const w = new Worker(URL.createObjectURL(new Blob([`postMessage((${KIT})().${fn}())`], { type: 'text/javascript' })));
      w.onmessage = e => { ok(e.data); w.terminate(); }; w.onerror = e => { e.preventDefault(); no(e); };
    });
    const get = async fn => { try { return await inWorker(fn); } catch (e) { return kit[fn](); } };
    const [d, m] = await Promise.all([get('buildDog'), get('buildMan')]); DB.dogMesh = up(d); DB.manMesh = up(m);
  };

  /* ---------- posing ---------- */
  // Two-bone IK. Returns the joint between a and the clamped target.
  const ik = (a, target, l1, l2, pole) => { let d = sub(target, a), L = len(d); const mx = (l1 + l2) * .998; if (L > mx) { d = mul(d, mx / L); L = mx; } if (L < Math.abs(l1 - l2) + .01) L = Math.abs(l1 - l2) + .01; const u = norm(d), x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(l1 * l1 - x * x, 0)); let q = sub(pole, mul(u, dot(pole, u))); q = norm(q); return { knee: add(add(a, mul(u, x)), mul(q, h)), end: add(a, mul(u, L)) }; };
  DB.ik = ik;
  // Aim a bone whose rest joints are r0->r1 so it runs p0->p1, keeping the parent's twist.
  const aim = (parent, r0, r1, p0, p1) => { const d0 = M.rot(parent, norm(sub(r1, r0))), q = M.align(d0, norm(sub(p1, p0))), r = M.mul(q, { r: parent.r, t: [0, 0, 0] }); return M.about(r0, r, p0); };
  DB.aim = aim;
  // Rotate bone b by R (model axes) about its joint, on top of its parent
  DB.turn = (parent, joint, R) => M.mul(parent, M.about(joint, R));
  DB.packBones = (list, out) => { list.forEach((m, i) => { const r = m.r, t = m.t; out.set([r[0], r[3], r[6], 0, r[1], r[4], r[7], 0, r[2], r[5], r[8], 0, t[0], t[1], t[2], 1], i * 16); }); return out; };

  /* ---------- shading ---------- */
  const BVS = DB.COMMON + `
  layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec4 aB; layout(location=4) in vec4 aW;
  uniform mat4 uVP, uB[23]; uniform float uShells, uWind, uLid; uniform vec3 uCam; out vec3 vP, vN, vR, vT; out vec4 vC; out float vL;
  void main(){ mat4 m=uB[int(aB.x)]*aW.x+uB[int(aB.y)]*aW.y+uB[int(aB.z)]*aW.z+uB[int(aB.w)]*aW.w; vec3 a0=aP; if(aC.a<-.5&&aC.a>-1.5) a0=mix(a0,vec3(sign(aP.x)*.0335,.785,.398),uLid); vec3 p=(m*vec4(a0,1.)).xyz, n=normalize(mat3(m)*aN); vL=0.; vC=aC; vR=aP; vT=n;
    if(uShells>0.){ float len=aC.a; if(len>0.){ vL=1.-float(gl_InstanceID)/uShells; vec3 comb=vec3(0.,-.34,-.94); if(aP.z<-.33&&aP.y>.54) comb=normalize(vec3(0.,.55,.35)); if(aP.y<.42) comb=vec3(0.,-1.,0.); if(aP.z>.30&&aP.y>.68) comb=normalize(vec3(aP.x*4.,.25,-1.)); vec3 cw=normalize(mat3(m)*comb); cw-=n*dot(cw,n); float lay=vL; vec3 off=n*(lay*.80)+cw*(lay*lay*.62)+vec3(0.,-.22*lay*lay,0.); off+=vec3(sin(uTime*2.1+p.x*9.),0.,cos(uTime*1.7+p.z*7.))*.09*lay*lay*uWind; p+=off*len; vT=normalize(n*.80+cw*(1.25*lay)); } else if(gl_InstanceID>0) p=vec3(0.,1e5,0.); }
    vP=p; vN=n; gl_Position=uVP*vec4(p,1.); }`;
  const LIGHTS = DB.NOISE + `
  uniform vec3 uCam,uLamp,uLampD,uKeyD,uKeyC,uAmbU,uAmbD,uBncD,uBncC; uniform float uLampI,uOut; in vec3 vP,vN,vR,vT; in vec4 vC; in float vL; out vec4 o;
  float spot(vec3 p,out vec3 l){ vec3 v=uLamp-p; float d=length(v); l=v/d; float c=dot(-l,uLampD); return smoothstep(.72,.97,c)*uLampI/(1.+d*d*.42); }`;
  const BODYFS = DB.COMMON + LIGHTS + `
  void main(){ vec3 n=normalize(vN), v=normalize(uCam-vP), c=vC.rgb; float mat=vC.a, ro=.85, sp=.03; float emit=0.;
    if(mat<.5&&mat>-.5){ vec2 q=vR.xy*vec2(150.,150.)+vR.z*90.; float w=sin(q.x+q.y)*sin(q.x-q.y); c*=.80+.30*w; c*=.8+.45*n3(vR*230.); float chk=smoothstep(.96,1.,sin(vR.x*78.))+smoothstep(.96,1.,sin(vR.y*78.)); c=mix(c,vec3(.33,.17,.07),chk*.22); sp=.02; }
    else if(mat>.5&&mat<1.5){ c*=.72+.45*smoothstep(-.6,.8,sin(atan(vR.x-sign(vR.x)*.1,vR.z)*34.)); }
    else if(mat>1.5&&mat<2.5){ ro=.42; sp=.05; c*=.8+.4*n3(vR*90.); } else if(mat>2.5&&mat<3.5){ ro=.5; sp=.035;  } else if(mat>3.5&&mat<4.5){ c*=.65+.6*n3(vR*vec3(260.,40.,260.)); ro=.6; }
    else if(mat>4.5&&mat<5.5){ ro=.35; sp=.05; vec3 g=vec3(.95,.62,.20); vec2 b=vR.xy-vec2(0.,1.225); float fr=smoothstep(.0035,.0015,abs(max(abs(b.x)-.120,abs(b.y)-.168))); float ast=0.; vec2 z=b-vec2(0.,.03); float a=abs(mod(atan(z.x,z.y)+PI/6.,PI/3.)-PI/6.), rr=length(z); vec2 w=rr*vec2(cos(a),sin(a)); ast=step(w.y,.013*sqrt(max(w.x/.062,0.))*step(w.x,.062)); float ln=step(abs(b.x),.055)*step(abs(abs(b.y+.085)-.010),.0022); float gm=max(max(fr,ast),ln)*step(vR.z,-.255); c=mix(c*(.75+.4*n3(vR*60.)),g,gm); sp=mix(sp,.6,gm); ro=mix(ro,.28,gm); }
    else if(mat>5.5&&mat<6.5){ c*=.75+.35*sin(vR.z*1500.); } else if(mat>6.5&&mat<7.5){ emit=1.; } else if(mat>7.5){ sp=.5; ro=.3; }
    if(mat<-.5){ sp=mat<-2.5?.04:.06; ro=mat<-1.5?.34:.16; if(mat>-1.5){ vec3 h=reflect(-v,n); emit=.018*smoothstep(.86,.90,dot(h,normalize(vec3(.35,.85,.30))))+.012*uFire*uOut*smoothstep(.93,.97,dot(h,normalize(uFireP+vec3(0.,.4,0.)-vP))); } }
    vec3 L[5]; vec3 E[5]; L[0]=uKeyD; E[0]=uKeyC; L[1]=uBncD; E[1]=uBncC; vec3 f=uFireP+vec3(0.,.35,0.)-vP; float fd=dot(f,f); L[2]=f/sqrt(fd); E[2]=vec3(1.,.54,.23)*uFire*uOut*11./(1.+fd*.55); vec3 l; float s=spot(vP,l); L[3]=l; E[3]=vec3(1.,.9,.74)*s*24.; L[4]=normalize(vec3(-vP.x,BOT-vP.y,-vP.z)); E[4]=vec3(1.,.16,.07)*uHole*uOut*.36;
    vec3 r=vec3(0); for(int i=0;i<5;i++){ float nl=dot(n,L[i]); float d=max((nl+.18)/1.18,0.); vec3 h=normalize(v+L[i]); float a=ro*ro; float nh=max(dot(n,h),0.); float D_=a*a/(PI*pow(nh*nh*(a*a-1.)+1.,2.)); r+=E[i]*(c*d/PI*2.2+(sp+(1.-sp)*pow(1.-max(dot(v,h),0.),5.))*D_*max(nl,0.)*.6); }
    float fr=pow(1.-max(dot(n,v),0.),3.); r+=c*mix(uAmbD,uAmbU,n.y*.5+.5)*(.55+.45*smoothstep(-1.,.2,n.y)); r+=mix(uAmbD,uAmbU,n.y*.5+.5)*fr*.35; r+=emit*vec3(1.,.9,.72)*22.*(mat<0.?1.:max(dot(n,v),0.)*uLampI); o=vec4(r,1.); }`;
  const FURFS = DB.COMMON + LIGHTS + `
  void main(){ if(vC.a<=0.) discard; vec3 q=vR*(vC.a<.016?520.:300.); vec3 id=floor(q); float h=h31(id), h2=h31(id+17.); vec3 e=fract(q)-.5; float r=length(e+(vec3(h31(id+3.),h31(id+5.),h31(id+9.))-.5)*.5); float tip=.45+.55*h; float clump=.62+.38*n3(vR*46.); if(vL>.02&&(vL>tip*clump*1.12||r>.60*(1.-.62*vL/tip))) discard;
    vec3 v=normalize(uCam-vP), T=normalize(vT), n=normalize(vN), c=vC.rgb; c*=c*.0+(.62+.62*h2); c=mix(c*.34,c*1.18,pow(vL,.75)); 
    vec3 L[5]; vec3 E[5]; L[0]=uKeyD; E[0]=uKeyC; L[1]=uBncD; E[1]=uBncC; vec3 f=uFireP+vec3(0.,.35,0.)-vP; float fd=dot(f,f); L[2]=f/sqrt(fd); E[2]=vec3(1.,.54,.23)*uFire*uOut*11./(1.+fd*.55); vec3 l; float s=spot(vP,l); L[3]=l; E[3]=vec3(1.,.9,.74)*s*24.; L[4]=normalize(vec3(-vP.x,BOT-vP.y,-vP.z)); E[4]=vec3(1.,.16,.07)*uHole*uOut*.36;
    vec3 rr=vec3(0); for(int i=0;i<5;i++){ float tl=dot(T,L[i]), nl=dot(n,L[i]); float wrap=smoothstep(-.35,.75,nl); float diff=sqrt(max(1.-tl*tl,0.))*wrap; float tv=dot(T,v); float sp=pow(max(sqrt(max(1.-tl*tl,0.))*sqrt(max(1.-tv*tv,0.))-tl*tv,0.),28.)*wrap; float back=pow(max(dot(-v,L[i]),0.),3.)*pow(vL,1.5)*smoothstep(-.6,.3,nl)*1.7; rr+=E[i]*(c*(diff*.75+back)+vec3(.10)*sp*vL); }
    rr+=c*mix(uAmbD,uAmbU,n.y*.5+.5)*(.35+.65*vL); float fr=pow(1.-max(dot(n,v),0.),2.5); rr+=c*mix(uAmbD,uAmbU,.6)*fr*vL*1.1; o=vec4(rr,1.); }`;
  DB.initBodies = () => { DB.bodyP = DB.program(BODYFS, BVS, 'body'); DB.furP = DB.program(FURFS, BVS, 'fur'); };
  DB.drawBodies = (S, U) => {
    const gl = DB.gl; if (S.man) DB.bodyP.use(U).set({ uShells: 0, uB: S.man }), DB.manMesh.draw();
    if (S.dog) { DB.bodyP.use(U).set({ uShells: 0, uB: S.dog }); DB.dogMesh.draw(); const n = S.fur || 22; DB.furP.use(U).set({ uShells: n, uB: S.dog, uWind: 1 }); DB.dogMesh.draw(n); }
  };
})();
