// The lido: an art deco pool on the sea front, modelled out of a few basic shapes. Metres, y up, the sea is towards -z.
const DECK = .16; // height of the paving above the water
// materials, shared with the shader
const M = { PAINT: 0, PAVING: 1, CLOTH: 2, METAL: 3, SIGN: 4, HOUSE: 5, GRASS: 6, COPING: 7, GLOW: 8 };

const Lido = (() => {
  const vtx = [], idx = [];
  const C = { white: [.93, .91, .86], cream: [.90, .84, .72], coral: [.90, .36, .28], lemon: [.96, .77, .28], mint: [.42, .74, .62], sky: [.35, .62, .82], navy: [.07, .16, .33], blue: [.10, .34, .62], pink: [.93, .62, .58], wood: [.55, .36, .20], steel: [.75, .78, .8], dark: [.08, .09, .11] };
  let col = C.white, mat = 0;
  const paint = (c, m = M.PAINT) => { col = c; mat = m; };
  const v = (p, n, u = 0, w = 0) => { vtx.push([p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], mat, u, w]); return vtx.length - 1; };
  const tri = (a, b, c) => idx.push(a, b, c);
  /** Four corners in order; subdivided n by m. uv runs 0..1. */
  function quad(a, b, c, d, n = 1, m = 1, uv = [0, 0, 1, 1]) {
    const N = V.norm(V.cross(V.sub(b, a), V.sub(d, a))), base = vtx.length;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) v(V.mix(V.mix(a, b, i / n), V.mix(d, c, i / n), j / m), N, mix(uv[0], uv[2], i / n), mix(uv[1], uv[3], j / m));
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i; tri(q, q + 1, q + n + 2); tri(q, q + n + 2, q + n + 1); }
  }
  /** Axis box from min to max, optionally moved by f(p). */
  function box(x0, y0, z0, x1, y1, z1, f = p => p, sub = 1) {
    const P = (x, y, z) => f([x, y, z]), sx = Math.ceil((x1 - x0) * sub), sy = Math.ceil((y1 - y0) * sub), sz = Math.ceil((z1 - z0) * sub), k = n => clamp(n, 1, 40);
    quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), k(sx), k(sy)); quad(P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), k(sx), k(sy));
    quad(P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), k(sz), k(sy)); quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), k(sz), k(sy));
    quad(P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), k(sx), k(sz)); quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), k(sx), k(sz));
  }
  /** Smooth grid of points f(u, v), u and v in 0..1. */
  function grid(f, n, m, flip = false) {
    const base = vtx.length, e = 1e-3;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const u = i / n, w = j / m, du = V.sub(f(Math.min(1, u + e), w), f(Math.max(0, u - e), w)), dv = V.sub(f(u, Math.min(1, w + e)), f(u, Math.max(0, w - e)));
      let N = V.norm(V.cross(du, dv)); if (flip) N = N.map(x => -x); v(f(u, w), N, u, w);
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i, r = q + n + 1; if (flip) { tri(q, r, q + 1); tri(q + 1, r, r + 1); } else { tri(q, q + 1, r); tri(q + 1, r + 1, r); } }
  }
  /** Round bar through points. */
  function tube(pts, r, seg = 8, caps = true) {
    const base = vtx.length; let u = [0, 1, 0];
    pts.forEach((p, i) => {
      const t = V.norm(V.sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]));
      if (Math.abs(V.dot(u, t)) > .95) u = [1, 0, 0]; const a = V.norm(V.sub(u, t.map(x => x * V.dot(u, t)))), b = V.cross(t, a); u = a;
      for (let k = 0; k < seg; k++) { const q = k / seg * TAU, n = V.add(a.map(x => x * Math.cos(q)), b, Math.sin(q)); v(V.add(p, n, typeof r === 'function' ? r(i / (pts.length - 1)) : r), n, k / seg, i / (pts.length - 1)); }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) { const a = base + i * seg + k, b = base + i * seg + (k + 1) % seg; tri(a, b, a + seg); tri(b, b + seg, a + seg); }
    if (caps) for (const e of [0, pts.length - 1]) { const n = V.norm(V.sub(pts[e], pts[e ? e - 1 : 1])), c = v(pts[e], n); for (let k = 0; k < seg; k++) { const a = v(vtx[base + e * seg + k], n), b = v(vtx[base + e * seg + (k + 1) % seg], n); e ? tri(c, a, b) : tri(c, b, a); } }
  }
  /** Flat outline in x,z swept from y0 to y1. pts go round counter-clockwise seen from above. */
  function prism(pts, y0, y1, top = true, bottom = true) {
    const n = pts.length, c = pts.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], nx = p => { const q = pts[(p + n - 1) % n], r = pts[(p + 1) % n]; return V.norm([-(r[1] - q[1]), 0, r[0] - q[0]]); };
      const sharp = V.norm([-(b[1] - a[1]), 0, b[0] - a[0]]), pick = N => V.dot(N, sharp) > .85 ? N : sharp, na = pick(nx(i)), nb = pick(nx((i + 1) % n));
      const p = v([a[0], y0, a[1]], na, 0, 0), q = v([b[0], y0, b[1]], nb, 1, 0), r = v([b[0], y1, b[1]], nb, 1, 1), s = v([a[0], y1, a[1]], na, 0, 1); tri(p, r, q); tri(p, s, r);
    }
    for (const [on, y, N] of [[top, y1, [0, 1, 0]], [bottom, y0, [0, -1, 0]]]) if (on) {
      const m = v([c[0], y, c[1]], N), ring = pts.map(p => v([p[0], y, p[1]], N));
      for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; N[1] > 0 ? tri(m, a, b) : tri(m, b, a); }
    }
  }
  /** Rounded rectangle, wound for prism(). */
  const rrect = (x0, z0, x1, z1, r, seg = 8) => { const o = []; for (const [cx, cz, a] of [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]]) for (let i = 0; i <= seg; i++) { const q = (a + i / seg) * TAU / 4; o.push([cx + Math.cos(q) * r, cz + Math.sin(q) * r]); } return o.reverse(); };
  const place = (x, y, z, rot, s = 1) => { const c = Math.cos(rot) * s, n = Math.sin(rot) * s; return p => [x + p[0] * c + p[2] * n, y + p[1] * s, z - p[0] * n + p[2] * c]; };
  const disc = (c, r, N, seg = 32) => { // facing N, uv covers the square around it
    const a = V.norm(V.cross(Math.abs(N[1]) > .9 ? [1, 0, 0] : [0, 1, 0], N)), b = V.cross(N, a), m = v(c, N, .5, .5);
    const ring = Array.from({ length: seg }, (_, i) => { const q = i / seg * TAU; return v(V.add(V.add(c, a, Math.cos(q) * r), b, Math.sin(q) * r), N, .5 + .5 * Math.cos(q), .5 + .5 * Math.sin(q)); });
    ring.forEach((p, i) => tri(m, p, ring[(i + 1) % seg]));
  };

  const { L, W, D } = POOL, signs = [];
  /** A flat sign; its picture is painted into the atlas by draw(g, w, h). */
  let atlasY = 0;
  function sign(a, b, c, d, w, h, draw) { const y = atlasY; atlasY += h; signs.push({ y, w, h, draw }); paint([1, 1, 1], M.SIGN); quad(a, b, c, d, 1, 1, [0, (y + h) / 1024, w / 1024, y / 1024]); }

  // ---- ground ----
  function ground() {
    const X0 = -26, X1 = 31, Z0 = -8, Z1 = 19.5, e = .42, y = DECK;
    paint(C.cream, M.PAVING);
    const q = (x0, z0, x1, z1) => quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], Math.ceil((x1 - x0) / 2), Math.ceil((z1 - z0) / 2));
    q(X0, Z0, X1, -e); q(X0, W + e, X1, Z1); q(X0, -e, -e, W + e); q(L + e, -e, X1, W + e);
    // coping: a rolled edge all the way round
    paint(C.white, M.COPING);
    const prof = [[-.42, 0], [-.42, .045], [-.38, .07], [.0, .07], [.05, .045], [.055, 0], [.03, -.045], [0, -.06], [0, -.2]];
    for (const [ax, az, bx, bz, nx, nz] of [[0, 0, L, 0, 0, 1], [L, 0, L, W, -1, 0], [L, W, 0, W, 0, -1], [0, W, 0, 0, 1, 0]]) {
      const dx = Math.sign(bx - ax), dz = Math.sign(bz - az), len = Math.abs(bx - ax) + Math.abs(bz - az), seg = Math.ceil(len);
      grid((u, w) => { const k = w * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(k)), p = V.mix([...prof[i], 0], [...prof[i + 1], 0], k - i), ext = -p[0]; const s = mix(-ext, len + ext, u); return [ax + dx * s + nx * p[0], y + p[1], az + dz * s + nz * p[0]]; }, seg, 16);
    }
    paint(C.white); box(X0, -4, Z0 - .5, X1, y + .02, Z0); // sea wall
    box(X0, y, Z0 - .5, X1, y + .22, Z0 - .12, undefined, .5);
    box(X1, -4, Z0 - .5, X1 + .5, y + .22, Z1 + .5, undefined, .5); box(X0, -4, Z1, X1, y + .22, Z1 + .5, undefined, .5);
    paint(C.white, M.METAL);
    const rail = (a, b) => { const l = V.len(V.sub(b, a)), n = Math.round(l / 2); for (let i = 0; i <= n; i++) { const p = V.mix(a, b, i / n); tube([p, V.add(p, [0, 1.12, 0])], .035, 6); } for (const h of [.55, .85, 1.12]) tube(Array.from({ length: n + 1 }, (_, i) => V.add(V.mix(a, b, i / n), [0, h, 0])), h > 1 ? .04 : .022, 6); };
    rail([X0, y, Z0 - .3], [X1 + .3, y, Z0 - .3]); rail([X1 + .3, y, Z0 - .3], [X1 + .3, y, Z1 + .3]); rail([X0, y, Z1 + .3], [X1 + .3, y, Z1 + .3]);
  }

  function tower() {
    const x = L + 4.1, z = W / 2, y = DECK, w = 1.35;
    // the fin: a leaning S, thick at the foot
    const c = t => [x + .9 - 3.1 * Math.pow(t, 1.5) + 1.9 * Math.pow(t, 4), y + 8.4 * t], th = t => mix(.95, .3, Math.pow(t, .6)), S = 72;
    paint(C.white);
    const edge = (t, s) => { const a = c(t), b = c(t + .01), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; return [a[0] + n[0] * th(t) * s, a[1] + n[1] * th(t) * s]; };
    grid((u, t) => { const p = edge(t, 1); return [p[0], p[1], mix(z + w, z - w, u)]; }, 4, S); grid((u, t) => { const p = edge(t, -1); return [p[0], p[1], mix(z - w, z + w, u)]; }, 4, S);
    for (const s of [1, -1]) grid((u, t) => { const p = edge(t, s > 0 ? mix(-1, 1, u) : mix(1, -1, u)); return [p[0], p[1], z + w * s]; }, 3, S);
    { const a = edge(1, -1), b = edge(1, 1); quad([a[0], a[1], z + w], [b[0], b[1], z + w], [b[0], b[1], z - w], [a[0], a[1], z - w]); }
    // platforms, each further out over the water
    [[3.0, 19.4, 1.0], [5.2, 18.9, 1.15], [7.6, 18.3, 1.3]].forEach(([h, x0, hw], i) => {
      const x1 = c(h / 8.4)[0] + .9, R = rrect(x0, z - hw, x1, z + hw, .5);
      paint(C.white); prism(R, y + h, y + h + .16, true, false); paint([C.lemon, C.mint, C.coral][i]); prism(rrect(x0 + .02, z - hw + .02, x1 - .02, z + hw - .02, .5), y + h - .1, y + h, false, true);
      paint([C.sky, C.sky, C.coral][i]); prism(rrect(x0 + .22, z - hw + .22, x1 - 1.1, z + hw - .22, .32), y + h + .16, y + h + .172, true, true); paint(C.white); for (let k = 0; k < 9; k++) box(mix(x0 + .5, x1 - 1.5, k / 8), y + h + .172, z - hw + .34, mix(x0 + .5, x1 - 1.5, k / 8) + .05, y + h + .176, z + hw - .34, undefined, .1);
      paint(C.white, M.METAL);
      for (const s of [1, -1]) {
        const zz = z + s * (hw - .08), pts = []; for (let k = 0; k <= 12; k++) pts.push([mix(x1, x0 + 1.1, k / 12), y + h + 1.05, zz]);
        pts.push([x0 + .95, y + h + .98, zz], [x0 + .88, y + h + .8, zz], [x0 + .88, y + h + .16, zz]); tube(pts, .028, 6); tube(pts.slice(0, 13).map(p => [p[0], p[1] - .5, p[2]]), .018, 6);
        for (let k = 0; k < 4; k++) { const xx = mix(x1, x0 + 1.4, k / 3.2); tube([[xx, y + h, zz], [xx, y + h + 1.05, zz]], .02, 6); }
      }
    });
    // the way up
    paint(C.white, M.METAL); for (const s of [1, -1]) tube([[x + 2.4, y, z + s * .32], [x + 1.55, y + 8.4, z + s * .32], [x + 1.4, y + 9.1, z + s * .32]], .035, 6);
    for (let k = 1; k < 28; k++) { const t = k / 28; tube([[x + 2.4 - .85 * t, y + 8.4 * t, z - .32], [x + 2.4 - .85 * t, y + 8.4 * t, z + .32]], .018, 5); }
  }

  function pavilion() {
    const x0 = -15, x1 = -8.6, z0 = -5.6, z1 = 16, y = DECK, h = 3.3;
    paint(C.white); prism(rrect(x0, z0, x1, z1, 2.6, 14), y, y + h, false, false);
    paint(C.white); prism(rrect(x0 - .7, z0 - .7, x1 + 1.5, z1 + .7, 3.4, 16), y + h, y + h + .3);
    paint(C.blue); prism(rrect(x0 - .73, z0 - .73, x1 + 1.53, z1 + .73, 3.43, 16), y + h + .1, y + h + .2, false, false);
    paint(C.white); prism(rrect(x0 + .8, z0 + 1.2, x1 - 1.6, z1 - 1.2, 2.2, 14), y + h + .3, y + h + 1.5); paint(C.coral); prism(rrect(x0 + .77, z0 + 1.17, x1 - 1.57, z1 - 1.17, 2.23, 14), y + h + 1.2, y + h + 1.32, false, false);
    // changing cabins
    const N = 14, doors = [C.coral, C.lemon, C.mint, C.sky];
    for (let i = 0; i < N; i++) {
      const z = mix(z0 + 3.1, z1 - 3.1, (i + .5) / N); if (Math.abs(z - 5) < 1.5) continue;
      paint(doors[i % 4]); box(x1 - .05, y, z - .4, x1 + .05, y + 2.15, z + .4); paint(C.white); disc([x1 + .056, y + 1.6, z], .17, [1, 0, 0], 20); paint(C.navy); disc([x1 + .06, y + 1.6, z], .13, [1, 0, 0], 20);
    }
    paint(C.white); for (let i = 0; i < 6; i++) { const z = mix(z0 + 1.4, z1 - 1.4, i / 5); if (Math.abs(z - 5) > 1.6) tube([[x1 + 1.1, y, z], [x1 + 1.1, y + h, z]], .07, 12); }
    // clock tower, with the board that says how many are in
    paint(C.white); prism(rrect(x1 - 1.6, 3.5, x1 + .5, 6.5, .5, 8), y, y + 9.6); paint(C.blue); for (const h2 of [8.5, 8.8, 9.1]) prism(rrect(x1 - 1.63, 3.47, x1 + .53, 6.53, .52, 8), y + h2, y + h2 + .12, false, false);
    paint(C.lemon); prism(rrect(x1 - .7, 4.75, x1 - .4, 5.25, .1), y + 9.6, y + 11.6);
    const fx = x1 + .505;
    paint([1, 1, 1], M.SIGN); signs.push({ y: atlasY, w: 256, h: 256, draw: null, clock: true });
    { const n0 = vtx.length; disc([fx + .02, y + 7.1, 5], 1.05, [1, 0, 0], 48); for (let i = n0; i < vtx.length; i++) { vtx[i][10] = (1 - vtx[i][10]) * 256 / 1024; vtx[i][11] = (atlasY + (1 - vtx[i][11]) * 256) / 1024; } }
    atlasY += 256; paint(C.navy, M.METAL); tube(Array.from({ length: 49 }, (_, i) => [fx + .02, y + 7.1 + Math.sin(i / 48 * TAU) * 1.08, 5 + Math.cos(i / 48 * TAU) * 1.08]), .05, 6, false);
    signs.push({ y: atlasY, w: 512, h: 320, board: true }); paint([1, 1, 1], M.SIGN); quad([fx + .03, y + 3.75, 6.3], [fx + .03, y + 3.75, 3.7], [fx + .03, y + 5.4, 3.7], [fx + .03, y + 5.4, 6.3], 1, 1, [0, (atlasY + 320) / 1024, .5, atlasY / 1024]); atlasY += 320;
    // the name, either side of the clock
    for (const [text, za, zb] of [['OPEN AIR', 13.6, 7.4], ['BATHS', 2.6, -3.0]]) { signs.push({ y: atlasY, w: 512, h: 70, text }); paint([1, 1, 1], M.SIGN); const X = x1 - 1.555; quad([X, y + h + .36, za], [X, y + h + .36, zb], [X, y + h + 1.15, zb], [X, y + h + 1.15, za], 1, 1, [0, (atlasY + 70) / 1024, .5, atlasY / 1024]); atlasY += 70; }
    paint(C.dark); box(fx - .02, y + 3.68, 3.63, fx + .02, y + 5.47, 6.37);
    paint(C.coral); box(x1 + .4, y, 4.2, x1 + .54, y + 2.4, 5.8); paint(C.white); disc([x1 + .56, y + 1.6, 4.6], .2, [1, 0, 0], 20); disc([x1 + .56, y + 1.6, 5.4], .2, [1, 0, 0], 20);
  }

  function parasol(x, z, r, a, b, tilt = .1) {
    const y = DECK, h = 2.35, n = 10, T = p => [x + p[0] + (p[1] - h) * tilt, y + p[1], z + p[2]];
    paint(C.white, M.METAL); tube([T([0, 0, 0]), T([0, h + .55, 0])], .03, 8);
    for (let i = 0; i < n; i++) {
      paint(i % 2 ? a : b, M.CLOTH); const q0 = i / n * TAU, q1 = (i + 1) / n * TAU;
      const f = (u, w) => { const q = mix(q0, q1, u), sag = 1 - .07 * Math.sin(u * Math.PI) * w; return T([Math.cos(q) * r * w * sag, h + .5 - .62 * Math.pow(w, 1.35) + .05 * Math.sin(u * Math.PI) * w, Math.sin(q) * r * w * sag]); };
      grid((u, w) => f(1 - u, w), 4, 6); grid((u, w) => V.add(f(u, w), [0, -.012, 0]), 4, 6);
      grid((u, w) => { const p = f(u, 1), s = f(u, .97); return [p[0] + (p[0] - s[0]) * .1 * w, p[1] - .17 * w * (.75 + .25 * Math.cos(u * TAU)), p[2]]; }, 6, 1); grid((u, w) => { const p = f(1 - u, 1); return [p[0], p[1] - .17 * w * (.75 + .25 * Math.cos(u * TAU)), p[2]]; }, 6, 1);
    }
    paint(C.white); grid((u, w) => { const q = u * TAU, k = Math.sin(w * Math.PI) * .05; return T([Math.cos(q) * k, h + .52 + w * .1, -Math.sin(q) * k]); }, 8, 6);
    paint([.8, .78, .74]); prism(rrect(x - .28 - h * tilt, z - .28, x + .28 - h * tilt, z + .28, .27), y, y + .1);
  }
  /** A striped deckchair, facing -z before rotation. */
  function deckchair(x, z, rot, a, b) {
    const T = place(x, DECK, z, rot), w = .29;
    paint(C.wood); for (const s of [1, -1]) { tube([T([s * (w + .03), .02, .52]), T([s * (w + .03), .92, -.0 + .62 + .0]), ].map((p, i) => i ? T([s * (w + .03), .98, .60]) : T([s * (w + .03), .02, -.42])), .02, 5); tube([T([s * w, .02, .55]), T([s * w, .44, -.45])], .02, 5); }
    tube([T([-w, .98, .60]), T([w, .98, .60])], .02, 5); tube([T([-w, .44, -.45]), T([w, .44, -.45])], .02, 5);
    const S = 7; for (let i = 0; i < S; i++) {
      paint(i % 2 ? b : a, M.CLOTH); const x0 = mix(-w, w, i / S), x1 = mix(-w, w, (i + 1) / S), prof = t => { const s = mix(-.45, .6, t), yy = mix(.44, .98, t) - .3 * Math.sin(Math.PI * Math.pow(t, .8)); return [yy, s]; };
      grid((u, t) => { const p = prof(t); return T([mix(x0, x1, u), p[0], p[1]]); }, 1, 12, true); grid((u, t) => { const p = prof(t); return T([mix(x0, x1, u), p[0] - .008, p[1]]); }, 1, 12);
    }
  }
  function towel(x, z, rot, a, b) { const T = place(x, DECK, z, rot), S = 9; for (let i = 0; i < S; i++) { paint(i % 2 ? b : a, M.CLOTH); const z0 = mix(-.95, .95, i / S), z1 = mix(-.95, .95, (i + 1) / S); const y = (px, pz) => .018 + .012 * Math.sin(px * 7 + pz * 3) * Math.sin(pz * 5); grid((u, w) => { const px = mix(-.42, .42, u), pz = mix(z1, z0, w); return T([px, y(px, pz), pz]); }, 6, 3); } }
  function ladder(z, side) {
    const x = side > 0 ? L : 0, s = side; paint(C.steel, M.METAL);
    for (const d of [-.26, .26]) { const p = []; for (let i = 0; i <= 14; i++) { const q = i / 14 * Math.PI; p.push([x + s * (.28 + .36 * -Math.cos(q)) , DECK + .55 + .32 * Math.sin(q), z + d]); } tube([[x - s * .08, -.6, z + d], ...p, [x + s * .64, DECK, z + d]], .022, 8); }
    tube([[x - s * .08, -.28, z - .26], [x - s * .08, -.28, z + .26]], .02, 6);
  }
  function guardChair(x, z) {
    const y = DECK, h = 1.9; paint(C.white);
    for (const sx of [1, -1]) for (const sz of [1, -1]) tube([[x + sx * .5, y, z + sz * .5], [x + sx * .3, y + h, z + sz * .3]], .035, 6);
    for (let i = 1; i < 6; i++) { const t = i / 6, k = mix(.5, .3, t); tube([[x - k, y + h * t, z + k], [x + k, y + h * t, z + k]], .022, 5); }
    paint(C.coral); box(x - .36, y + h, z - .34, x + .36, y + h + .06, z + .34); box(x - .36, y + h + .06, z - .36, x + .36, y + h + .75, z - .3); paint(C.white); for (const s of [1, -1]) tube([[x + s * .34, y + h + .3, z - .32], [x + s * .34, y + h + .3, z + .3], [x + s * .34, y + h, z + .32]], .025, 6);
  }
  function tannoy(x, z, rots) {
    const y = DECK, h = 4.4; paint(C.white, M.METAL); tube([[x, y, z], [x, y + h, z]], t => mix(.07, .045, t), 10);
    for (const r of rots) { const T = place(x, y + h - .15, z, r); paint([.62, .66, .66], M.METAL); const f = (u, w) => { const q = u * TAU, R = .05 + .24 * Math.pow(w, 2.2); return T([Math.cos(q) * R, Math.sin(q) * R - .1 * w, .08 + .5 * w]); }; grid(f, 20, 10); grid(f, 20, 10, true); }
  }
  function lifering(x, y, z) { for (let k = 0; k < 8; k++) { paint(k % 2 ? C.white : C.coral); grid((u, w) => { const q = (k + u) / 8 * TAU, p = w * TAU, R = .3 + .075 * Math.cos(p); return [x + Math.cos(q) * R, y + Math.sin(q) * R, z + .075 * Math.sin(p)]; }, 5, 10); } }
  function bunting(a, b, sag, n) {
    const P = t => { const p = V.mix(a, b, t); p[1] -= sag * 4 * t * (1 - t); return p; }; paint(C.white); tube(Array.from({ length: 33 }, (_, i) => P(i / 32)), .012, 4, false);
    const cs = [C.coral, C.lemon, C.white, C.mint, C.sky]; for (let i = 0; i < n; i++) { paint(cs[i % 5], M.CLOTH); const p = P((i + .15) / n), q = P((i + .85) / n), m = V.add(V.mix(p, q, .5), [0, -.36, .05]); const N = V.norm(V.cross(V.sub(q, p), V.sub(m, p))); for (const s of [1, -1]) { const a1 = v(p, N.map(x => x * s)), b1 = v(q, N.map(x => x * s)), c1 = v(m, N.map(x => x * s)); s > 0 ? tri(a1, b1, c1) : tri(a1, c1, b1); } }
  }
  function flipflops(x, z, rot, c) { for (const s of [1, -1]) { const T = place(x + s * .09, DECK, z + s * .03, rot + s * .12); paint(c, M.CLOTH); const pts = Array.from({ length: 16 }, (_, i) => { const q = -i / 16 * TAU; const p = T([Math.cos(q) * (.05 + .008 * Math.sin(q)), 0, Math.sin(q) * .135]); return [p[0], p[2]]; }); prism(pts, DECK, DECK + .022); paint(C.white); tube([T([-.035, .02, .02]), T([-.015, .055, -.03]), T([0, .022, -.075]), T([.015, .055, -.03]), T([.035, .02, .02])], .007, 5); } }

  // ---- across the bay ----
  const land = (x, z) => { // height of the headland
    const d = Math.hypot((x + 330) / 330, (z + 420) / 170), e = Math.hypot((x - 420) / 260, (z + 620) / 120), n = Math.sin(x * .021) * Math.cos(z * .027) * 6 + Math.sin(x * .05 + z * .04) * 3;
    return Math.max(78 * (1 - Math.pow(Math.min(d, 1.3), 1.6)) + n * (d < 1 ? 1 : 0), 62 * (1 - Math.pow(Math.min(e, 1.3), 1.5)) + n * .7) - 7;
  };
  function bay() {
    paint([.22, .30, .13], M.GRASS); const N = 110, K = 40, base = vtx.length;
    const P = (i, j) => { const x = mix(-620, 700, i / N), z = mix(-150, -760, j / K); return [x, Math.max(-9, land(x, z)), z]; };
    for (let j = 0; j <= K; j++) for (let i = 0; i <= N; i++) { const p = P(i, j), a = P(i + 1, j), b = P(i, j + 1); v(p, V.norm(V.cross(V.sub(a, p), V.sub(b, p)).map(x => x)), p[0], p[2]); }
    for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) { const q = base + j * (N + 1) + i; if (Math.max(...[q, q + 1, q + N + 1, q + N + 2].map(k => vtx[k][1])) < -4) continue; tri(q, q + 1, q + N + 1); tri(q + 1, q + N + 2, q + N + 1); }
    const walls = [C.white, C.cream, C.pink, [.75, .85, .88], [.93, .85, .62], [.80, .88, .78]]; let id = 0;
    for (let row = 0; row < 11; row++) for (let k = 0; k < 100; k++) {
      const r = hash(row * 97 + k), right = k > 66; let x, z;
      if (right) { x = 235 + (k - 67) * 12 + r * 6; z = -545 - row * 13; if (row > 4 || r < .25) continue; }
      else { x = -640 + k * 9.6 + (r - .5) * 3; z = -268 - row * 17 - 52 * Math.pow(Math.abs((x + 330) / 330), 2) + 5 * Math.sin(x * .04 + row); if (hash(Math.floor(k / 5) * 13 + row * 7) < .16 + row * .055 || r < .1) continue; }
      const y = land(x, z); if (y < 1.5 || y > 58) continue;
      const w = 3.6 + r * 1.4, h = 4.2 + 2.6 * hash(k * 3 + row), dz = 3.4; id++;
      paint(walls[Math.floor(hash(id * 7) * 6)], M.HOUSE); const a = [x - w, y - 4, z + dz], b = [x + w, y - 4, z + dz]; const U = id * 8;
      quad(a, b, [x + w, y + h, z + dz], [x - w, y + h, z + dz], 1, 1, [U, -4, U + w * 2, h]); quad([x + w, y - 4, z + dz], [x + w, y - 4, z - dz], [x + w, y + h, z - dz], [x + w, y + h, z + dz], 1, 1, [0, -9, 0, -9]); quad([x - w, y - 4, z - dz], [x - w, y - 4, z + dz], [x - w, y + h, z + dz], [x - w, y + h, z - dz], 1, 1, [0, -9, 0, -9]);
      paint([.36, .22, .18]); const rh = 3; quad([x - w - .3, y + h, z + dz + .3], [x + w + .3, y + h, z + dz + .3], [x + w + .3, y + h + rh, z], [x - w - .3, y + h + rh, z]);
      paint(C.white); for (const s of [1, -1]) { const p0 = v([x + s * w, y + h, z + dz], [s, 0, 0]), p1 = v([x + s * w, y + h, z - dz], [s, 0, 0]), p2 = v([x + s * w, y + h + rh, z], [s, 0, 0]); s > 0 ? tri(p0, p1, p2) : tri(p1, p0, p2); }
    }
    // a pier, because there is always a pier
    paint([.3, .28, .27]); box(92, 1.6, -250, 210, 2.6, -238, undefined, .02); for (let i = 0; i < 20; i++) tube([[95 + i * 6, -6, -244], [95 + i * 6, 2, -244]], .5, 5); paint(C.white); prism(rrect(160, -252, 196, -236, 7, 8), 2.6, 9); paint(C.coral); grid((u, w) => { const q = u * TAU, s = Math.sin(w * Math.PI / 2), c = Math.cos(w * Math.PI / 2); return [178 + Math.cos(q) * 14 * c, 9 + 7 * s, -244 - Math.sin(q) * 6 * c]; }, 24, 8);
  }

  function build() {
    ground(); tower(); pavilion();
    const cs = [[C.coral, C.white], [C.lemon, C.white], [C.sky, C.white], [C.mint, C.white]];
    [[1.2, -4.3], [5.4, -4.6], [14.6, -4.6], [18.8, -4.3], [2.6, 14.2], [7.0, 14.6], [13.0, 14.6], [17.4, 14.2]].forEach(([x, z], i) => {
      const [a, b] = cs[(i * 3 + (i > 3 ? 1 : 0)) % 4]; parasol(x, z, 1.55, a, b, i % 2 ? .08 : -.07);
      const back = z < 0 ? Math.PI : 0; deckchair(x - .75, z + (z < 0 ? .9 : -.9), back + .15, a, b); deckchair(x + .8, z + (z < 0 ? 1.0 : -.95), back - .2, b, cs[(i + 2) % 4][0]);
    });
    towel(9.3, 11.75, .12, C.coral, C.white); towel(3.9, -1.9, -.3, C.sky, C.lemon); flipflops(10.15, 11.25, .5, C.lemon);
    guardChair(10, -1.7); tannoy(-1.4, -3.4, [.7, 2.2]); tannoy(L + 1.6, -3.4, [-.7, -2.2]);
    ladder(1.4, 1); ladder(W - 1.4, 1); ladder(1.4, -1); ladder(W - 1.4, -1);
    for (const x of [-5, 7, 13, 27]) lifering(x, DECK + .75, -7.85);
    for (const x of [-8, 0, 10, 20, 30]) { paint(C.white, M.METAL); tube([[x, DECK, -7.4], [x, DECK + 4.2, -7.4]], .045, 8); }
    for (let i = 0; i < 4; i++) { const xs = [-8, 0, 10, 20, 30]; bunting([xs[i], DECK + 4.15, -7.4], [xs[i + 1], DECK + 4.15, -7.4], .75, i ? 15 : 12); }
    paint(C.white); // somebody has left a ball
    for (let k = 0; k < 6; k++) { paint([C.coral, C.white, C.lemon, C.white, C.sky, C.white][k], M.CLOTH); grid((u, w) => { const q = (k + u) / 6 * TAU, p = w * Math.PI, R = .24; return [16.3 + Math.cos(q) * Math.sin(p) * R, DECK + .24 + (Math.cos(p) * .9 + Math.cos(q) * Math.sin(p) * .43) * R, 11.4 + Math.sin(q) * Math.sin(p) * R]; }, 5, 12, true); }
    const nearCount = idx.length; bay();
    const data = new Float32Array(vtx.length * 12); vtx.forEach((a, i) => data.set(a, i * 12));
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 2, 40]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 48, o); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW); gl.bindVertexArray(null);
    return { vao, count: idx.length, near: nearCount, verts: vtx.length, signs };
  }
  return { build, C };
})();
