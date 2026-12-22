// Solid geometry: eggs by formula, shoes and rubber gloves by meshing distance fields.

function eggMesh(seg, rings, instances) {
  const p = [], n = [], idx = [];
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
    const t = Math.PI * j / rings, a = TAU * i / seg, r = t => Math.sin(t) * (1 - 0.13 * Math.cos(t)), y = t => 1.32 * Math.cos(t);
    const e = 1e-3, dr = (r(t + e) - r(t - e)), dy = (y(t + e) - y(t - e)), l = Math.hypot(dr, dy);
    p.push(Math.sin(a) * r(t), y(t), Math.cos(a) * r(t));
    n.push(Math.sin(a) * -dy / l, dr / l, Math.cos(a) * -dy / l);
    if (j < rings && i < seg) { const k = j * (seg + 1) + i; idx.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
  }
  return mesh([[0, 3, p], [1, 3, n], ...(instances || [])], idx);
}

/** Naive surface nets over a box; normals come from the field itself. */
function meshField(f, lo, hi, cell) {
  const n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / cell) + 1), at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const F = new Float32Array(n[0] * n[1] * n[2]), pos = (i, j, k) => [lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) F[at(i, j, k)] = f(pos(i, j, k));
  const id = new Int32Array(F.length).fill(-1), P = [], N = [], idx = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = [0, 0, 0], m = 0;
    const v = q => F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2 & 1))];
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      if (a & bit) continue;
      const x = v(a), y = v(a | bit);
      if (x < 0 === y < 0) continue;
      const t = x / (x - y);
      c[0] += (a & 1) + (bit === 1 ? t : 0); c[1] += (a >> 1 & 1) + (bit === 2 ? t : 0); c[2] += (a >> 2 & 1) + (bit === 4 ? t : 0); m++;
    }
    if (!m) continue;
    id[at(i, j, k)] = P.length / 3;
    const p = [lo[0] + (i + c[0] / m) * cell, lo[1] + (j + c[1] / m) * cell, lo[2] + (k + c[2] / m) * cell], e = cell * 0.6;
    const g = V.norm([0, 1, 2].map(q => { const a = [...p], b = [...p]; a[q] += e; b[q] -= e; return f(a) - f(b); }));
    P.push(...p); N.push(...g);
  }
  const step = [1, n[0], n[0] * n[1]];
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const o = at(i, j, k), s = F[o] < 0;
    for (let q = 0; q < 3; q++) {
      if (s === F[o + step[q]] < 0) continue;
      const u = step[(q + 1) % 3], w = step[(q + 2) % 3], a = id[o - u - w], b = id[o - w], c = id[o], d = id[o - u];
      if (s) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
    }
  }
  return { P, N, idx, mesh: () => mesh([[0, 3, P], [1, 3, N]], idx) };
}

const sd = {
  cap(p, a, b, ra, rb) {
    const ba = V.sub(b, a), pa = V.sub(p, a), h = clamp(V.dot(pa, ba) / V.dot(ba, ba));
    return Math.hypot(pa[0] - ba[0] * h, pa[1] - ba[1] * h, pa[2] - ba[2] * h) - mix(ra, rb, h);
  },
  ell(p, c, r) {
    const q = [(p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]], k = V.len(q);
    return (k - 1) * Math.min(...r) * (k > 1 ? 1.2 : 1);
  },
  join(a, b, k) { const h = clamp(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1 - h); },
};

/** Feet, in the ankle's frame; the ground is at y = -0.12. */
const SHOES = {
  stiletto(p) {
    let d = sd.ell(p, [0, -0.037, -0.03], [0.031, 0.036, 0.042]);
    d = sd.join(d, sd.cap([p[0] * 0.92, p[1], p[2]], [0, -0.03, 0.0], [0, -0.092, 0.095], 0.034, 0.021), 0.03);
    d = sd.join(d, sd.ell(p, [0, -0.106, 0.128], [0.035, 0.013, 0.062]), 0.016);
    d = sd.join(d, sd.cap(p, [0, -0.02, -0.006], [0, 0.09, 0], 0.034, 0.041), 0.03);
    d = sd.join(d, sd.cap(p, [0, -0.055, -0.055], [0, -0.125, -0.06], 0.02, 0.0065), 0.012);
    return Math.max(d, -0.12 - p[1]);
  },
  clog(p) {
    let d = sd.ell(p, [0, -0.04, -0.03], [0.04, 0.042, 0.05]);
    d = sd.join(d, sd.cap(p, [0, -0.03, 0.0], [0, -0.055, 0.09], 0.038, 0.034), 0.03);
    d = sd.join(d, sd.ell(p, [0, -0.055, 0.12], [0.046, 0.032, 0.058]), 0.02);
    d = sd.join(d, sd.cap(p, [0, -0.02, -0.006], [0, 0.09, 0], 0.038, 0.043), 0.03);
    const z = p[2] - 0.045, w = 0.043 - 0.006 * Math.cos(z * 38), sole = Math.max(Math.hypot(p[0] / w, Math.max(Math.abs(z) - 0.07, 0) / 0.05) - 1, 0) * 0.04 - 0.004;
    d = sd.join(d, Math.max(sole, p[1] + 0.068), 0.004);
    return Math.max(d, -0.12 - p[1]);
  },
};

/** A washing-up glove, in the forearm's frame, wrist at y = -0.27. */
function gloveField(side) {
  const F = [[-0.026, 0.0, 0.070, 0.0095], [-0.009, 0.004, 0.080, 0.0100], [0.009, 0.003, 0.074, 0.0098], [0.025, -0.002, 0.058, 0.0088]];
  return p0 => {
    const p = [p0[0], p0[1] + 0.27, p0[2]], q = [p[2] * -side, p[1], p[0] * side];
    let d = sd.cap(q, [0, 0.10, 0], [0, -0.01, 0], 0.040, 0.027);
    d = sd.join(d, sd.ell(q, [0, -0.058, 0], [0.040, 0.050, 0.018]), 0.02);
    for (const [x, z, l, r] of F) {
      const a = [x, -0.095, z], k = [x * 1.15, -0.095 - l * 0.55, z + 0.004], t = [x * 1.1, -0.095 - l, z + 0.020];
      d = sd.join(d, sd.cap(q, a, k, r * 1.1, r), 0.008); d = sd.join(d, sd.cap(q, k, t, r, r * 0.9), 0.004);
    }
    d = sd.join(d, sd.join(sd.cap(q, [-0.03, -0.04, 0.004], [-0.053, -0.075, 0.014], 0.013, 0.011), sd.cap(q, [-0.053, -0.075, 0.014], [-0.056, -0.108, 0.022], 0.011, 0.0095), 0.004), 0.012);
    return Math.max(d, q[1] - 0.085);
  };
}
