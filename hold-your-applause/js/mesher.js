// Naive surface nets over a distance function, plus the white glove everyone in the house wears.
'use strict';

function surfaceNets(sdf, lo, hi, cell) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), [nx, ny, nz] = n, g = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => k * nx * ny + j * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[at(i, j, k)] = sdf(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0; const v = [];
    for (let q = 0; q < 8; q++) v.push(g[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]);
    for (let q = 0; q < 8; q++) for (const b of [1, 2, 4]) if (!(q & b)) { const a = v[q], d = v[q | b]; if ((a < 0) !== (d < 0)) { const t = a / (a - d); x += (q & 1) + (b === 1 ? t : 0); y += (q >> 1 & 1) + (b === 2 ? t : 0); z += (q >> 2) + (b === 4 ? t : 0); c++; } }
    if (!c) continue;
    id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / c) * cell, lo[1] + (j + y / c) * cell, lo[2] + (k + z / c) * cell);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = g[at(i, j, k)] < 0;
    const quad = (b, p, q, r, s) => { if (a !== b) { if (a) idx.push(p, q, r, p, r, s); else idx.push(p, r, q, p, s, r); } };
    quad(g[at(i + 1, j, k)] < 0, id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)]);
    quad(g[at(i, j + 1, k)] < 0, id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)]);
    quad(g[at(i, j, k + 1)] < 0, id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)]);
  }
  const nor = [], e = cell * .5;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], d = sdf(x, y, z), nn = V.norm([sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e)]);
    pos[i] -= nn[0] * d * .7; pos[i + 1] -= nn[1] * d * .7; pos[i + 2] -= nn[2] * d * .7; nor.push(...nn); // settle onto the surface
  }
  return { pos, nor, idx };
}

// Right hand, palm facing -x, fingers toward +y, thumb toward +z. Origin at the palm. Units: metres.
// `fat` swells it into a balloon hand, `curl` bends the fingers.
function gloveSDF({ fat = 0, curl = .12, spread = 1 } = {}) {
  const cap = (x, y, z, a, b, r0, r1) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - mix(r0, r1, t); };
  const F = [[-.031, .040, .072, .0098], [-.0105, .046, .083, .0104], [.0105, .046, .078, .0104], [.031, .041, .066, .0100]].map(([z, y0, len, r], i) => {
    const a = (z * 5.2) * spread, c = curl * (1 + .1 * i), d1 = [-Math.sin(c), Math.cos(c) * Math.cos(a), Math.sin(a)], d2 = [-Math.sin(c * 2.6), Math.cos(c * 2.6) * Math.cos(a), Math.sin(a)];
    const p0 = [.002, y0, z], p1 = V.mad(p0, d1, len * .52), p2 = V.mad(p1, d2, len * .48); return { p0, p1, p2, r: r * (1 + fat * .75) };
  });
  return (x, y, z) => {
    // Palm: a pillow, flattened across x and slightly hollow on the inside.
    const sx = x * mix(1.75, 1.32, fat), wz = .015 + .10 * Math.max(0, y) , py = Math.abs(y - .002) - .022, pz = Math.abs(z - .001) - wz, px = Math.abs(sx) - .002;
    let d = (Math.hypot(Math.max(px, 0), Math.max(py, 0), Math.max(pz, 0)) + Math.min(Math.max(px, py, pz), 0) - .0275 - fat * .009) * .72;
    d = S2.smin(d, cap(x, y, z, [-.004, -.015, .028], [-.008, .010, .040], .017 + fat * .01, .015 + fat * .008), .015);
    for (const f of F) { const q = Math.min(cap(x, y, z, f.p0, f.p1, f.r * 1.05, f.r), cap(x, y, z, f.p1, f.p2, f.r, f.r * .84)); d = S2.smin(d, q, .009); }
    d = S2.smin(d, Math.min(cap(x, y, z, [-.004, -.010, .038], [-.010, .022, .064], .0135 * (1 + fat * .5), .0115 * (1 + fat * .6)), cap(x, y, z, [-.010, .022, .064], [-.012, .052, .072], .0115 * (1 + fat * .6), .0095 * (1 + fat * .7))), .010);
    d = S2.smin(d, cap(x, y, z, [0, -.045, 0], [0, -.085, 0], .024 + fat * .006, .029 + fat * .004), .02);
    return Math.max(d, -.082 - y);
  };
}
