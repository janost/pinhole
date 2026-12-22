// Sculpts the cow as a signed distance field, meshes it with surface nets and
// writes js/cow.data.js. Run from this directory: node tools/build-cow.mjs
// Units are metres on a life-size cow: +x is forward, +y is up, z is across.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const { sqrt, abs, min, max, sin, cos, hypot, exp, PI } = Math;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

// --- primitives -----------------------------------------------------------
const ell = (x, y, z, rx, ry, rz) => {
  const a = x / rx, b = y / ry, c = z / rz;
  const k0 = hypot(a, b, c), k1 = hypot(a / rx, b / ry, c / rz);
  return k1 < 1e-9 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
const rotEll = (x, y, z, ang, rx, ry, rz) => {
  const c = cos(ang), s = sin(ang);
  return ell(x * c + y * s, -x * s + y * c, z, rx, ry, rz);
};
// capsule with two radii, and an optional squash of z
const cone = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  const h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz));
  return hypot(px - dx * h, py - dy * h, pz - dz * h) - mix(ra, rb, h);
};

// --- head frame: u runs from poll to muzzle, v out of the forehead -----------
const POLL = [1.25, 1.36], HA = 47 * PI / 180;
const UX = cos(HA), UY = -sin(HA), VX = sin(HA), VY = cos(HA);
const headLocal = (x, y) => { const a = x - POLL[0], b = y - POLL[1]; return [a * UX + b * UY, a * VX + b * VY]; };
export const headPoint = (u, v, z) => [POLL[0] + u * UX + v * VX, POLL[1] + u * UY + v * VY, z];
const EYE = [0.168, 0.002, 0.102], EYE_R = 0.03;
const JAW_PIVOT = [0.13, -0.10], JAW_OPEN = 0.17;

function cranium(u, v, z) {
  const az = abs(z);
  let d = ell(u - 0.10, v + 0.045, z, 0.155, 0.10, 0.098);
  d = smin(d, ell(u - 0.09, v - 0.004, z, 0.14, 0.044, 0.100), 0.05);           // forehead plate
  d = smin(d, ell(u + 0.005, v + 0.012, z, 0.045, 0.045, 0.075), 0.06);         // poll
  d = smin(d, cone(u, v, z * 0.98, 0.18, -0.036, 0, 0.44, -0.028, 0, 0.076, 0.062), 0.07); // nose
  d = smin(d, cone(u, v, az, 0.17, -0.05, 0.05, 0.40, -0.052, 0.030, 0.036, 0.026), 0.05); // cheek bone
  d = smin(d, ell(u - 0.466, v + 0.030, z, 0.066, 0.069, 0.092), 0.05);         // muzzle
  d = smin(d, ell(u - 0.498, v + 0.056, z, 0.042, 0.042, 0.080), 0.035);         // upper lip
  // brow and the bulge that holds the eye
  d = smin(d, ell(u - (EYE[0] - 0.008), v - EYE[1] - 0.006, az - EYE[2] + 0.012, 0.052, 0.040, 0.030), 0.035);
  // eye opening: an almond, slightly tilted
  const a = 0.22, du = u - EYE[0], dv = v - EYE[1], cu = du * cos(a) + dv * sin(a), cv = -du * sin(a) + dv * cos(a);
  const almond = hypot(cu / 0.034, cv / 0.0215, 0) - 1;
  d = smax(d, -max(almond * 0.02, -(az - EYE[2] + 0.004)), 0.008);
  // nostrils
  const nu = u - 0.512, nv = v - 0.006, nz = az - 0.052;
  const nost = ell(nu * 0.9 + nz * 0.35, nv - nz * 0.25, nz * 0.85 - nu * 0.3, 0.026, 0.014, 0.019);
  d = smin(d, ell(nu + 0.004, nv + 0.002, nz + 0.001, 0.034, 0.026, 0.030), 0.02);
  d = smax(d, -nost, 0.012);
  return d;
}
function mandible(u, v, z) {
  // rotated open in the sculpted pose, so the mouth resolves on the grid
  const c = cos(JAW_OPEN), s = sin(JAW_OPEN), a = u - JAW_PIVOT[0], b = v - JAW_PIVOT[1];
  const U = a * c - b * s + JAW_PIVOT[0], V = a * s + b * c + JAW_PIVOT[1], az = abs(z);
  let d = cone(U, V, az, 0.11, -0.10, 0.048, 0.40, -0.098, 0.020, 0.042, 0.030);
  d = smin(d, ell(U - 0.443, V + 0.094, z, 0.055, 0.030, 0.064), 0.03);        // chin
  d = smin(d, ell(U - 0.13, V + 0.095, z, 0.085, 0.075, 0.078), 0.05);         // jowl
  // hollow for tongue
  d = smax(d, -ell(U - 0.40, V + 0.056, z, 0.13, 0.026, 0.040), 0.012);
  d = smin(d, ell(U - 0.375, V + 0.074, z, 0.10, 0.018, 0.028), 0.014);        // tongue
  return d;
}
function ear(u, v, z) {
  const az = abs(z) - 0.085, cu = u - 0.045, cv = v + 0.028;
  const t = clamp(az / 0.23), droop = 0.10 * t * t;
  const w = 0.014 + 0.052 * sin(PI * clamp(0.10 + t * 0.92)) ** 0.8;
  const y = cv + droop * 0.5, x = cu - droop * 0.35;
  const sheet = ell(x, y - (x * x) * 5.5, az - 0.115, w, 0.0135, 0.128);
  return sheet;
}

// Everything but the jaw. `part` mode reports the pieces for materials.
function cow(x, y, z) {
  const az = abs(z);
  let d;
  // trunk
  d = ell(x - 0.18, y - 0.985, z, 0.64, 0.42, 0.315);
  d = smin(d, ell(x + 0.17, y - 0.915, z, 0.60, 0.425, 0.405), 0.12);           // the great barrel
  d = smin(d, ell(x + 0.10, y - 0.80, z, 0.50, 0.30, 0.33), 0.12);
  d = smin(d, cone(x, y, z, 0.50, 1.335, 0, 0.05, 1.30, 0, 0.085, 0.085), 0.12); // withers
  d = smin(d, cone(x, y, z, 0.05, 1.30, 0, -0.62, 1.325, 0, 0.085, 0.10), 0.12); // topline
  d = smin(d, rotEll(x - 0.55, y - 1.04, az - 0.165, 0.18, 0.20, 0.36, 0.115), 0.10); // shoulder
  d = smin(d, ell(x + 0.585, y - 1.335, az - 0.205, 0.075, 0.055, 0.060), 0.12); // hooks
  d = smin(d, rotEll(x + 0.74, y - 1.13, az - 0.115, -0.2, 0.27, 0.27, 0.145), 0.10); // rump
  d = smin(d, ell(x + 0.985, y - 1.235, az - 0.095, 0.045, 0.05, 0.04), 0.09);  // pins
  d = smin(d, rotEll(x + 0.72, y - 0.90, az - 0.185, 0.22, 0.205, 0.36, 0.10), 0.10); // thigh
  d = smin(d, ell(x + 0.52, y - 0.79, az - 0.225, 0.13, 0.12, 0.075), 0.10);    // stifle
  d = smin(d, ell(x - 0.70, y - 0.86, z, 0.17, 0.24, 0.150), 0.12);             // brisket
  // hollow of the flank, in front of the hooks
  d = smax(d, -ell(x + 0.40, y - 1.20, az - 0.40, 0.13, 0.11, 0.10), 0.16);
  // tail root
  d = smin(d, cone(x, y, z, -0.80, 1.33, 0, -1.02, 1.315, 0, 0.06, 0.040), 0.08);

  // neck: a tapering ellipse, with a dewlap hanging off it
  {
    const ax = 0.56, ay = 1.11, bx = 1.22, by = 1.265, dx = bx - ax, dy = by - ay;
    const px = x - ax, py = y - ay, L2 = dx * dx + dy * dy;
    const h = clamp((px * dx + py * dy) / L2), qx = px - dx * h, qy = py - dy * h;
    const tall = mix(0.255, 0.128, h ** 0.8), wide = mix(0.165, 0.098, h);
    const n = ell(hypot(qx, qy), 0, z, tall, 1, wide);
    d = smin(d, n, 0.10);
    // dewlap
    const top = 1.03 + 0.10 * h, low = mix(0.66, 1.06, smooth(0.05, 1.0, h));
    const cy = clamp(y, low, top);
    const fold = 0.010 * sin(x * 46 + y * 18) * smooth(top, low, y);
    const sheet = hypot(max(0, x - 1.16) + max(0, 0.66 - x), y - cy, z - fold) - 0.022;
    d = smin(d, sheet, 0.07);
  }
  // legs: joints as [x, y, |z|, r]
  const L = z > 0 ? 1 : 0;
  const fx = L ? 0.10 : -0.07, hx = L ? -0.10 : 0.11;
  const f = [[0.50, 0.86, 0.19, 0.105], [0.535 + fx * 0.35, 0.60, 0.175, 0.070], [0.545 + fx * 0.75, 0.425, 0.165, 0.050], [0.54 + fx, 0.155, 0.160, 0.034], [0.575 + fx, 0.075, 0.160, 0.040]];
  let leg = 9;
  for (let i = 0; i < 4; i++) leg = smin(leg, cone(x, y, az, f[i][0], f[i][1], f[i][2], f[i + 1][0], f[i + 1][1], f[i + 1][2], f[i][3], f[i + 1][3]), 0.035);
  leg = smin(leg, ell(x - f[2][0] - 0.008, y - 0.43, az - 0.165, 0.054, 0.068, 0.052), 0.04);  // knee
  leg = smin(leg, ell(x - f[3][0] + 0.004, y - 0.150, az - 0.160, 0.045, 0.040, 0.044), 0.03); // fetlock
  leg = smin(leg, cone(x, y, az, f[3][0] - 0.040, 0.135, 0.18, f[3][0] - 0.046, 0.115, 0.18, 0.012, 0.007), 0.015); // dew claws
  let fore = leg;
  const h = [[-0.56, 0.84, 0.205, 0.115], [-0.70 + hx * 0.3, 0.66, 0.200, 0.078], [-0.845 + hx * 0.8, 0.505, 0.190, 0.050], [-0.80 + hx, 0.160, 0.180, 0.037], [-0.755 + hx, 0.078, 0.180, 0.041]];
  leg = 9;
  for (let i = 0; i < 4; i++) leg = smin(leg, cone(x, y, az, h[i][0], h[i][1], h[i][2], h[i + 1][0], h[i + 1][1], h[i + 1][2], h[i][3], h[i + 1][3]), 0.035);
  leg = smin(leg, cone(x, y, az, h[2][0] - 0.045, 0.555, 0.190, -0.80 + hx * 0.4, 0.80, 0.190, 0.022, 0.05), 0.07); // achilles
  leg = smin(leg, ell(x - h[2][0], y - 0.505, az - 0.190, 0.060, 0.062, 0.046), 0.03); // hock
  leg = smin(leg, ell(x - h[3][0] + 0.004, y - 0.155, az - 0.180, 0.047, 0.042, 0.046), 0.03);
  leg = smin(leg, cone(x, y, az, h[3][0] - 0.042, 0.138, 0.20, h[3][0] - 0.048, 0.118, 0.20, 0.012, 0.007), 0.015);
  d = smin(d, smin(fore, leg, 0.02), 0.07);
  // cloven hooves
  let hoof = 9;
  for (const [ox, oz] of [[f[4][0], 0.160], [h[4][0], 0.180]]) for (const s of [-1, 1]) {
    const lx = x - ox - 0.012, lz = az - oz - s * 0.0255, w = clamp(y / 0.075);
    let c = ell(lx - (1 - w) * 0.016, 0, lz, mix(0.062, 0.042, w), 1, mix(0.028, 0.0225, w));
    c = max(c * 0.8, y - 0.074, -y);
    hoof = min(hoof, c);
  }
  d = smin(d, hoof, 0.012);

  // udder
  const udder = smin(ell(x + 0.47, y - 0.635, az - 0.055, 0.185, 0.135, 0.105), ell(x + 0.42, y - 0.66, z, 0.18, 0.11, 0.13), 0.06);
  let teats = 9;
  for (const [tx, tz] of [[-0.40, 0.075], [-0.555, 0.062]]) teats = min(teats, cone(x, y, az, tx, 0.53, tz, tx - 0.004, 0.462, tz + 0.012, 0.021, 0.0135));
  d = smin(d, smin(udder, teats, 0.03), 0.045);

  // head
  const [u, v] = headLocal(x, y);
  if (u > -0.35) {
    d = smin(d, cranium(u, v, z), 0.045);
    d = smin(d, ear(u, v, z), 0.022);
  }
  return { d, hoof, udder: min(udder, teats) };
}
const jawField = (x, y, z) => { const [u, v] = headLocal(x, y); return mandible(u, v, z); };
const upper = (x, y, z) => {
  const [u, v] = headLocal(x, y);
  let d = cow(x, y, z).d;
  // the roof of the mouth: keep the upper head clear of the open jaw
  if (u > 0.05) {
    const U = u - JAW_PIVOT[0], V = v - JAW_PIVOT[1];
    const wedge = max(-(U - 0.205), V - 0.040 + U * 0.055, -(V + 0.12), abs(z) - 0.085);
    d = smax(d, -wedge, 0.018);
    d = smax(d, -ell(u - 0.33, v + 0.085, z, 0.17, 0.030, 0.044), 0.02);
  }
  return d;
};
const whole = (x, y, z) => { const j = jawField(x, y, z); return smin(upper(x, y, z), j, 0.006 + 0.05 * smooth(0.20, 0.08, headLocal(x, y)[0])); };

// --- surface nets on a warped grid ----------------------------------------
// Grid lines are denser where the detail is.
function axis(a, b, stepAt) { const out = [a]; while (out[out.length - 1] < b) out.push(out[out.length - 1] + stepAt(out[out.length - 1])); return Float64Array.from(out); }
function nets(f, X, Y, Z) {
  const nx = X.length, ny = Y.length, nz = Z.length, F = new Float32Array(nx * ny * nz).fill(1), id = (i, j, k) => i + nx * (j + ny * k);
  const S = 5, seen = new Uint8Array(nx * ny * nz);
  for (let k = 0; k < nz; k += S) for (let j = 0; j < ny; j += S) for (let i = 0; i < nx; i += S) {
    const i1 = min(i + S, nx - 1), j1 = min(j + S, ny - 1), k1 = min(k + S, nz - 1);
    const c = f((X[i] + X[i1]) / 2, (Y[j] + Y[j1]) / 2, (Z[k] + Z[k1]) / 2);
    const r = hypot(X[i1] - X[i], Y[j1] - Y[j], Z[k1] - Z[k]);
    const far = abs(c) > r * 1.6 + 0.02;
    for (let c2 = k; c2 <= k1; c2++) for (let b = j; b <= j1; b++) for (let a = i; a <= i1; a++) {
      const n = id(a, b, c2); if (seen[n]) continue;
      if (far) F[n] = c; else { F[n] = f(X[a], Y[b], Z[c2]); seen[n] = 1; }
    }
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const g = [F[id(i, j, k)], F[id(i + 1, j, k)], F[id(i, j + 1, k)], F[id(i + 1, j + 1, k)], F[id(i, j, k + 1)], F[id(i + 1, j, k + 1)], F[id(i, j + 1, k + 1)], F[id(i + 1, j + 1, k + 1)]];
    let m = 0; for (let c = 0; c < 8; c++) if (g[c] < 0) m |= 1 << c;
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) if ((g[a] < 0) !== (g[b] < 0)) {
      const t = g[a] / (g[a] - g[b]);
      sx += mix(a & 1, b & 1, t); sy += mix((a >> 1) & 1, (b >> 1) & 1, t); sz += mix(a >> 2, b >> 2, t); n++;
    }
    vid[id(i, j, k)] = P.length / 3;
    P.push(mix(X[i], X[i + 1], sx / n), mix(Y[j], Y[j + 1], sy / n), mix(Z[k], Z[k + 1], sz / n));
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = F[id(i, j, k)] < 0;
    if (a !== F[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !a);
    if (a !== F[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !a);
    if (a !== F[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !a);
  }
  return { P, I };
}
const grad = (f, x, y, z, e = 0.0025) => {
  const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
  const n = [a - b - c + d, -a - b + c + d, -a + b - c + d], l = hypot(...n) || 1;
  return n.map((q) => q / l);
};
const dirs = Array.from({ length: 26 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 26, r = sqrt(1 - y * y), a = i * 2.399963; return [cos(a) * r, y, sin(a) * r]; });
function occlusion(p, n) {
  let o = 0, w = 0;
  for (const d of dirs) {
    const c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (c < 0.12) continue;
    let v = 1;
    for (const t of [0.018, 0.045, 0.10, 0.20, 0.36]) v = min(v, clamp(0.5 + (whole(p[0] + n[0] * 0.006 + d[0] * t, p[1] + n[1] * 0.006 + d[1] * t, p[2] + n[2] * 0.006 + d[2] * t) / t) * 0.9));
    o += v * c; w += c;
  }
  return o / w;
}

// hair lies away from the muzzle, back along the trunk and down the legs
function flow(x, y, z) {
  const [u, v] = headLocal(x, y);
  const head = smooth(1.02, 1.16, x) * smooth(-0.1, 0.02, u);
  const leg = smooth(0.75, 0.55, y);
  const a = [mix(-0.92, 0.05, leg), mix(-0.38 - 0.4 * smooth(0.2, -0.6, x), -1, leg), 0];
  const h = [-UX, -UY, 0];
  const r = a.map((q, i) => mix(q, h[i], head));
  return r;
}

const S = 1 / 0;
const stepX = (x) => (x > 1.08 ? 0.0068 : x > 0.98 ? 0.0095 : 0.0145);
const X = axis(-1.13, 1.80, stepX), Y = axis(-0.02, 1.56, (y) => (y < 0.1 ? 0.0095 : 0.0135)), Z = axis(-0.55, 0.55, (z) => (abs(z) < 0.34 ? 0.0125 : 0.0145));
const HX = axis(1.02, 1.80, () => 0.0062), HY = axis(0.78, 1.52, () => 0.0062), HZ = axis(-0.40, 0.40, () => 0.0062);
const CUT = 1.06;
console.time('mesh');
const bodyM = nets(upper, axis(-1.13, CUT + 0.03, stepX), Y, Z);
const headM = nets(upper, HX, HY, HZ);
const jawM = nets(jawField, HX, HY, HZ);
console.timeEnd('mesh');

const V = [], T = [];
const oct = (n) => { const s = abs(n[0]) + abs(n[1]) + abs(n[2]) || 1; let a = n[0] / s, b = n[1] / s; if (n[2] < 0) { const t = (1 - abs(b)) * (a >= 0 ? 1 : -1); b = (1 - abs(a)) * (b >= 0 ? 1 : -1); a = t; } return [a, b]; };
const NA = [0.60, 1.10], NB = [1.19, 1.27];
function emit(m, f, jaw, keep) {
  const map = new Int32Array(m.P.length / 3).fill(-1);
  const add = (i) => {
    if (map[i] >= 0) return map[i];
    const p = [m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2]], n = grad(f, ...p), [u, v] = headLocal(p[0], p[1]);
    const nd = [NB[0] - NA[0], NB[1] - NA[1]], L2 = nd[0] ** 2 + nd[1] ** 2;
    const s = clamp(((p[0] - NA[0]) * nd[0] + (p[1] - NA[1]) * nd[1]) / L2);
    // mat: r wet muzzle, g horn/hoof, b bare skin (udder, inner ear, mouth)
    let wet = 0, horn = 0, skin = 0;
    const info = cow(p[0], p[1], p[2]);
    if (!jaw) {
      wet = p[0] < 1.3 ? 0 : smooth(0.452, 0.485, u + 0.10 * max(0, v + 0.01) - abs(p[2]) * 0.10) * smooth(0.075, 0.03, v);
      horn = p[1] < 0.0775 && info.hoof < 0.006 ? 1 : 0;
      skin = smooth(0.012, -0.002, info.udder - 0.004) * smooth(0.80, 0.70, p[1]);
      const az = abs(p[2]);
      if (p[0] > 1.1 && az > 0.105 && u < 0.16) skin = max(skin, smooth(0.1, 0.55, n[0] * VX + n[1] * VY) * 0.8 * smooth(0.10, 0.16, az) * smooth(0.055, 0.025, abs(u - 0.045)));
      const inMouth = p[0] > 1.2 && u > 0.2 && n[0] * VX + n[1] * VY < -0.35 && v > -0.12 && jawField(...p) < 0.10 && az < 0.058;
      if (inMouth) skin = 1;
    } else {
      const c = cos(JAW_OPEN), q = sin(JAW_OPEN), a = u - JAW_PIVOT[0], b = v - JAW_PIVOT[1], U = a * c - b * q + JAW_PIVOT[0], Vv = a * q + b * c + JAW_PIVOT[1];
      wet = smooth(0.445, 0.475, U);
      if (n[0] * VX + n[1] * VY > 0.25 && U > 0.17 && Vv > -0.105) skin = 1;
    }
    const earW = jaw ? 0 : smooth(0.085, 0.14, abs(p[2])) * smooth(0.17, 0.12, u) * smooth(1.10, 1.17, p[0]);
    const jawW = jaw ? smooth(0.02, 0.12, u) : smooth(0.0, 1.0, 0);
    map[i] = V.length;
    V.push({ p, n, ao: occlusion(p, n), s, jaw: jawW, ear: earW, wet, horn, skin, flow: flow(...p) });
    return map[i];
  };
  for (let t = 0; t < m.I.length; t += 3) {
    const a = m.I[t], b = m.I[t + 1], c = m.I[t + 2];
    if (!keep(a) || !keep(b) || !keep(c)) continue;
    T.push(add(a), add(b), add(c));
  }
}
console.time('bake');
emit(bodyM, upper, false, (i) => bodyM.P[i * 3] < CUT + 0.02);
emit(headM, upper, false, (i) => headM.P[i * 3] > CUT);
const jawKeep = (i) => { const x = jawM.P[i * 3], y = jawM.P[i * 3 + 1], z = jawM.P[i * 3 + 2]; return upper(x, y, z) > -0.012; };
emit(jawM, jawField, true, jawKeep);
console.timeEnd('bake');

// 24 bytes a vertex: pos u16x3 + s u16 | normal i16x2 | flow i8x2, ao u8, jaw u8 | ear, wet, horn, skin u8 | pad
const N = V.length, buf = new ArrayBuffer(N * 20), dv = new DataView(buf);
const LO = [-1.2, -0.1, -0.6], SZ = [3.1, 1.8, 1.2];
V.forEach((v, i) => {
  const o = i * 20;
  for (let c = 0; c < 3; c++) dv.setUint16(o + c * 2, Math.round(clamp((v.p[c] - LO[c]) / SZ[c]) * 65535), true);
  dv.setUint16(o + 6, Math.round(v.s * 65535), true);
  const n = oct(v.n), f = oct(v.flow);
  dv.setInt16(o + 8, Math.round(n[0] * 32767), true); dv.setInt16(o + 10, Math.round(n[1] * 32767), true);
  dv.setInt8(o + 12, Math.round(f[0] * 127)); dv.setInt8(o + 13, Math.round(f[1] * 127));
  [v.ao, v.jaw, v.ear, v.wet, v.horn, v.skin].forEach((q, c) => dv.setUint8(o + 14 + c, Math.round(clamp(q) * 255)));
});
const idx = new Uint32Array(T);
// triangles as deltas from the previous index: long runs of small numbers gzip well
const del = new Int32Array(idx.length); idx.forEach((q, i) => { del[i] = q - (i ? idx[i - 1] : 0); });
// vertex bytes split into planes, for the same reason
const planes = new Uint8Array(N * 20), raw = new Uint8Array(buf);
for (let i = 0; i < N; i++) for (let c = 0; c < 20; c++) planes[c * N + i] = (raw[i * 20 + c] - (i ? raw[i * 20 - 20 + c] : 0)) & 255;
const dp = new Uint8Array(del.buffer), db = new Uint8Array(dp.length);
for (let i = 0; i < del.length; i++) for (let c = 0; c < 4; c++) db[c * del.length + i] = dp[i * 4 + c];
const b64 = (b) => gzipSync(Buffer.from(b), { level: 9 }).toString('base64');
writeFileSync(new URL('../js/cow.data.js', import.meta.url), `// Generated by tools/build-cow.mjs. Do not edit.\nwindow.COW_DATA=${JSON.stringify({ n: N, lo: LO, size: SZ, verts: b64(planes), tris: b64(db), poll: POLL, headAngle: HA, eye: EYE, eyeR: EYE_R, jawPivot: JAW_PIVOT, jawOpen: JAW_OPEN, neckA: NA, neckB: NB })};\n`);
console.log('verts', N, 'tris', T.length / 3);
