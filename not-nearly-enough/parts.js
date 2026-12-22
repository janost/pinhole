// The parts bin. Every mesh is unit-sized and instanced; the 4th position component marks vertices that move
// along x by the instance's length, so one mesh makes bars of any length without stretching their ends.
window.NNE = window.NNE || {};
NNE.parts = (() => {
  class Mesh {
    constructor() { this.v = []; this.i = []; }
    vert(x, y, z, e, nx, ny, nz) { const l = Math.hypot(nx, ny, nz) || 1; this.v.push(x, y, z, e, nx / l, ny / l, nz / l); return this.v.length / 7 - 1; }
    tri(a, b, c) { this.i.push(a, b, c); }
    quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
    done() { return { v: new Float32Array(this.v), i: new Uint16Array(this.i) }; }
  }
  const TAU = Math.PI * 2;

  // Flat plate from an outline [x, y, endFlag, nx, ny] with a spine to fan against. Faces get cushioned normals so flat metal still rolls the light.
  function plate(m, out, spine, t, cush = .55) {
    const n = out.length;
    for (const s of [1, -1]) {
      const ring = out.map(p => m.vert(p[0], p[1], s * t, p[2], p[3] * cush, p[4] * cush, s));
      const mid = out.map((p, k) => { const c = spine(p, k); return m.vert(c[0], c[1], s * t, c[2], 0, 0, s); });
      for (let k = 0; k < n; k++) { const q = (k + 1) % n; s > 0 ? m.quad(mid[k], ring[k], ring[q], mid[q]) : m.quad(mid[k], mid[q], ring[q], ring[k]); }
    }
    const a = out.map(p => m.vert(p[0], p[1], t, p[2], p[3], p[4], .35)), b = out.map(p => m.vert(p[0], p[1], -t, p[2], p[3], p[4], -.35));
    for (let k = 0; k < n; k++) { const q = (k + 1) % n; m.quad(a[k], b[k], b[q], a[q]); }
  }

  // bar with an eyelet at each end
  function link(waist = .5, seg = 6) {
    const m = new Mesh(), o = [], a0 = Math.asin(waist);
    for (let k = 0; k <= seg; k++) { const a = a0 + (TAU - 2 * a0) * k / seg; o.push([Math.cos(a), Math.sin(a), 0, Math.cos(a), Math.sin(a)]); }
    for (let k = 0; k <= seg; k++) { const a = Math.PI + a0 + (TAU - 2 * a0) * k / seg; o.push([Math.cos(a), Math.sin(a), 1, Math.cos(a), Math.sin(a)]); }
    plate(m, o, p => [0, 0, p[2]], 1);
    return m.done();
  }

  // fin blade: narrow root, broad rounded tip, a ridge down the middle
  function leaf() {
    const m = new Mesh(), o = [], w = .34;
    for (let k = 0; k <= 4; k++) { const a = Math.PI / 2 + Math.PI * k / 4; o.push([Math.cos(a) * w, Math.sin(a) * w, 0, Math.cos(a), Math.sin(a)]); }
    for (let k = 0; k <= 8; k++) { const a = -Math.PI / 2 + Math.PI * k / 8; o.push([Math.cos(a) * 1.5, Math.sin(a), 1, Math.cos(a), Math.sin(a)]); }
    plate(m, o, p => [0, 0, p[2]], 1, .8);
    return m.done();
  }

  function gear(Z, spokes, ri = .66) {
    const m = new Mesh(), P = [], rr = 1 - 2.2 / Z * .5, rt = 1 + 2.2 / Z * .5;
    for (let k = 0; k < Z; k++) for (const [f, r] of [[-.27, rr], [-.13, rt], [.13, rt], [.27, rr]]) { const a = (k + f) * TAU / Z; P.push([Math.cos(a) * r, Math.sin(a) * r, a, r]); }
    const n = P.length;
    if (!spokes) ri = .0;
    for (const s of [1, -1]) {
      const A = [], B = [];
      for (const p of P) { const c = Math.cos(p[2]), q = Math.sin(p[2]); A.push(m.vert(p[0], p[1], s, 0, c * .42, q * .42, s)); B.push(m.vert(c * (ri || .3), q * (ri || .3), s * (ri ? 1 : 1.25), 0, ri ? -c * .38 : c * .3, ri ? -q * .38 : q * .3, s)); }
      for (let k = 0; k < n; k++) { const q = (k + 1) % n; s > 0 ? m.quad(B[k], A[k], A[q], B[q]) : m.quad(B[k], B[q], A[q], A[k]); }
      if (!ri) { const c = m.vert(0, 0, s * 1.25, 0, 0, 0, s); for (let k = 0; k < n; k += 2) { const q = (k + 2) % n; s > 0 ? m.tri(c, B[k], B[q]) : m.tri(c, B[q], B[k]); } }
    }
    for (let k = 0; k < n; k++) { // flanks, flat shaded
      const a = P[k], b = P[(k + 1) % n], nx = b[1] - a[1], ny = a[0] - b[0];
      m.quad(m.vert(a[0], a[1], 1, 0, nx, ny, 0), m.vert(a[0], a[1], -1, 0, nx, ny, 0), m.vert(b[0], b[1], -1, 0, nx, ny, 0), m.vert(b[0], b[1], 1, 0, nx, ny, 0));
    }
    if (ri) {
      const K = 20, a = [], b = [];
      for (let k = 0; k < K; k++) { const t = k * TAU / K, c = Math.cos(t), s = Math.sin(t); a.push(m.vert(c * ri, s * ri, 1, 0, -c, -s, 0)); b.push(m.vert(c * ri, s * ri, -1, 0, -c, -s, 0)); }
      for (let k = 0; k < K; k++) { const q = (k + 1) % K; m.quad(a[q], b[q], b[k], a[k]); }
      for (let k = 0; k < spokes; k++) { // curved crossings, as in a watch
        const a0 = k * TAU / spokes, S = 2; let pa, pb, pc, pd;
        for (const s of [1, -1]) for (let j = 0; j <= S; j++) {
          const f = j / S, r = .08 + f * (ri - .05), w = .105 - .035 * f, a = a0 + f * .5, c = Math.cos(a), q = Math.sin(a);
          const l = m.vert(c * r - q * w, q * r + c * w, s * .7, 0, -q * .5, c * .5, s), g = m.vert(c * r + q * w, q * r - c * w, s * .7, 0, q * .5, -c * .5, s);
          if (j) s > 0 ? m.quad(pb, g, l, pa) : m.quad(pb, pa, l, g); pa = l; pb = g;
        }
        for (const e of [1, -1]) for (let j = 0; j <= S; j++) {
          const f = j / S, r = .08 + f * (ri - .05), w = .105 - .035 * f, a = a0 + f * .5, c = Math.cos(a), q = Math.sin(a), x = c * r - q * w * e, y = q * r + c * w * e;
          const t = m.vert(x, y, .7, 0, -q * e, c * e, 0), b2 = m.vert(x, y, -.7, 0, -q * e, c * e, 0);
          if (j) e > 0 ? m.quad(pc, t, b2, pd) : m.quad(pc, pd, b2, t); pc = t; pd = b2;
        }
      }
      revolve(m, [[[0, 1.5], [.10, 1.45], [.17, 1.2]], [[.17, 1.2], [.17, -1.2]], [[.17, -1.2], [.10, -1.45], [0, -1.5]]], 7, 'z');
    }
    return m.done();
  }

  // surface of revolution; profile = list of smooth runs of [radius, height], ordered top to bottom. flag(h) marks stretching ends.
  function revolve(m, runs, seg, axis = 'y', flag = null) {
    for (const run of runs) {
      const rows = run.map((p, k) => {
        const a = run[Math.max(k - 1, 0)], b = run[Math.min(k + 1, run.length - 1)]; let nr = a[1] - b[1], nh = b[0] - a[0]; const row = [];
        for (let j = 0; j <= seg; j++) {
          const t = j * TAU / seg, c = Math.cos(t), s = Math.sin(t), r = p[0], h = p[1], e = flag ? flag(p) : 0;
          if (axis === 'y') row.push(m.vert(s * r, h, c * r, e, s * nr, nh, c * nr));
          else if (axis === 'z') row.push(m.vert(c * r, s * r, h, e, c * nr, s * nr, nh));
          else row.push(m.vert(h, c * r, s * r, e, nh, c * nr, s * nr));
        }
        return row;
      });
      for (let k = 0; k + 1 < rows.length; k++) for (let j = 0; j < seg; j++) m.quad(rows[k][j], rows[k + 1][j], rows[k + 1][j + 1], rows[k][j + 1]);
    }
  }
  const lathe = (runs, seg, axis, flag) => { const m = new Mesh(); revolve(m, runs, seg, axis, flag); return m.done(); };

  // arbor through a joint, along x, domed ruby in a chaton at either end
  const pinRuns = (r = 1) => [
    [[0, .62], [.30, .56], [.56, .34]].map(p => [p[0] * r, p[1], 1]), [[.60, .40], [.80, .46], [.98, .30], [1, .1]].map(p => [p[0] * r, p[1], 1]), [[1, .1], [1, -.3]].map(p => [p[0] * r, p[1], 1]),
    [[.55, 0, 1], [.55, 0, 0]],
    [[1, .3], [1, -.1]].map(p => [p[0] * r, p[1], 0]), [[1, -.1], [.98, -.30], [.80, -.46], [.60, -.40]].map(p => [p[0] * r, p[1], 0]), [[.56, -.34], [.30, -.56], [0, -.62]].map(p => [p[0] * r, p[1], 0])];
  const pin = seg => lathe(pinRuns(), seg, 'x', p => p[2]);
  const rod = seg => lathe([[[0, 1, 1], [.7, .7, 1], [1, 0, 1], [1, 0, 0], [.7, -.7, 0], [0, -1, 0]]], seg, 'x', p => p[2]);

  function torus(R, r, a, b) {
    const m = new Mesh();
    for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) { const t = i * TAU / a, p = j * TAU / b, c = Math.cos(t), s = Math.sin(t), q = Math.cos(p); m.vert(s * (R + r * q), r * Math.sin(p), c * (R + r * q), 0, s * q, Math.sin(p), c * q); }
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const k = i * (b + 1) + j; m.quad(k, k + b + 1, k + b + 2, k + 1); }
    return m.done();
  }
  const arc = (r, a0, a1, n, cy = 0, sy = 1) => Array.from({ length: n + 1 }, (_, k) => { const a = a0 + (a1 - a0) * k / n; return [Math.cos(a) * r, cy + Math.sin(a) * r * sy]; });
  const H = Math.PI / 2;

  // flat spiral tube: a hairspring
  function spring(turns, seg) {
    const m = new Mesh(), n = turns * seg, w = .012;
    for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * TAU, r = .14 + t * .62, c = Math.cos(a), s = Math.sin(a); for (const [dr, z, nr, nz] of [[w, .05, 1, .6], [-w, .05, -1, .6], [-w, -.05, -1, -.6], [w, -.05, 1, -.6]]) m.vert(c * (r + dr), s * (r + dr), z, 0, c * nr, s * nr, nz); }
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + (j + 1) % 4; m.quad(a, b, b + 4, a + 4); }
    return m.done();
  }

  // half shell: an eyelid. pole along +y
  const lid = () => lathe([arc(1, H, 0, 9).map(p => p), [[1, 0], [.92, 0]], arc(.92, 0, H, 4)], 28);

  // the pen: a squid's gladius, literally a nib. length 1 along y, tip down at 0
  function gladius() {
    const m = new Mesh(), n = 18, prof = t => t < .16 ? .10 + t * .45 : t < .5 ? .172 : .172 + .30 * Math.pow(Math.sin((t - .5) / .5 * Math.PI * .92), 1.2) * (1 - (t - .5) * .3);
    for (const s of [1, -1]) { const base = m.v.length / 7; for (let i = 0; i <= n; i++) { const t = i / n, w = prof(t) * (i === n ? .05 : 1) * .5; for (const [x, z, nx] of [[-w, 0, -.8], [0, .05, 0], [w, 0, .8]]) m.vert(x, t, z * s + .006 * s, 0, nx, 0, s); }
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const a = base + i * 3 + j; s > 0 ? m.quad(a, a + 1, a + 4, a + 3) : m.quad(a, a + 3, a + 4, a + 1); } }
    return m.done();
  }

  return {
    link: link(.5, 6), linkFine: link(.42, 14), leaf: leaf(),
    gearA: gear(16, 5), gearB: gear(16, 0), wheel: gear(48, 6, .80), wheelC: gear(72, 7, .84),
    pinL: pin(18), pin: pin(8), pinS: pin(5), rod: rod(8),
    sphere: lathe([arc(1, H, -H, 20)], 40), ball: lathe([arc(1, H, -H, 6)], 10),
    lid: lid(), spring: spring(6, 22), gladius: gladius(),
    ring: torus(1, .07, 64, 10), ringFat: torus(1, .16, 48, 12), cup: torus(1, .26, 10, 5),
    // eye housing, along +z after rotation: a lens barrel, open at top (h=+)
    barrel: lathe([[[.93, .30], [1.02, .33], [1.10, .28]], [[1.10, .28], [1.13, .10]], [[1.13, .10], [1.24, .06], [1.26, -.02], [1.22, -.10]], [[1.22, -.10], [1.16, -.16], [1.14, -.55]], [[.93, .30], [.93, -.3]].reverse()], 48),
    // siphon
    funnel: lathe([[[.46, 1], [.52, 1.03], [.58, .98]], [[.58, .98], [.50, .80], [.46, .6]], [[.46, .6], [.54, .57], [.54, .50], [.47, .47]], [[.47, .47], [.55, .25], [.78, .05], [1, -.15]], [[.46, 1], [.40, .3]].reverse()], 32),
    // mantle tip
    finial: lathe([[[0, 1], [.05, .93], [.09, .78], [.10, .62]], [[.10, .62], [.17, .58], [.17, .52], [.11, .48]], [[.11, .48], [.24, .40], [.55, .20], [.90, .03], [1, -.05]], [[1, -.05], [1.06, -.09], [1.04, -.16], [.96, -.18]]], 40),
    // ink sac
    flask: lathe([[[.0, 1.15], [.16, 1.13], [.18, 1.0]], [[.18, 1.0], [.17, .86], [.36, .70], [.80, .42], [1, 0], [.86, -.52], [.5, -.86], [0, -1]]], 28),
    // machine foot and nib
    foot: lathe([[[.32, 1], [.38, .5], [.42, .28]], [[.42, .28], [.92, .22], [1, .12], [1, 0]]], 20),
    nib: lathe([[[.0, 1.02], [.5, 1.0], [.55, .9]], [[.55, .9], [.55, .6]], [[.55, .6], [.9, .56], [1, .5], [.9, .44]], [[.9, .44], [.62, .30], [.28, .10], [.05, 0]]], 12),
  };
})();
