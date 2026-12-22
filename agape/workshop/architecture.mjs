// The building: the giant on the end wall, a rib-and-vertebra bay for the vault, the tiered trough, the windpipe.
import { gouge, noise, smin, smax, ell, sph, box, cap, hypot2, hypot3, clamp, mix, ss, abs, min, max, sin, cos, sqrt, atan2, PI, floor } from './sdf.mjs';
import { makeHead } from './people.mjs';
const strand = (a) => { const t = a - floor(a); return abs(t - 0.5) * 2; };
const plain = () => ({});

// Everything below is authored at roughly head scale and enlarged at runtime.
export const ARCHITECTURE = {
  giant({ carveHead, save }) {
    const spec = { name: 'giant', w: 1.02, jw: 0.205, noseL: 0.5, noseR: 0.06, noseB: 0.04, brow: 0.056, browY: 0.145, cheek: 0.09, bone: 1.1, chin: 0.1, lip: 0.03, age: 0.7, bags: 0.9, hair: 'none', eyeS: 1.06, rouge: 0.85 };
    const mane = (x, y, z) => {
      const X = abs(x), R = hypot2(X, y - 0.02), a = atan2(X, y - 0.02) / PI; // 0 crown .. 1 chin
      const w = sin(R * 17 - a * 5) * 0.32 * ss(0.3, 0.55, R);
      const s = strand(a * 13 + w), fine = strand(a * 39 + w * 3);
      const top = 0.12 - 0.3 * ss(0.3, 1.15, R) + 0.075 * sqrt(max(1 - s * s, 0)) + 0.012 * fine;
      let d = (z - top) * 0.62;
      return max(d, 0.29 + 0.05 * (1 - a) - R + (z - 0.1) * 0.15);
    };
    const slab = (x, y, z) => z + 0.17;
    const passage = (x, y, z) => box(x, y, z, 0, -0.52, -0.2, 0.2, 0.335, 0.52, 0.09);
    const jawBeard = (x, y, z) => {
      const X = abs(x); let d = ell(x, y, z, 0, -0.52, 0.23, 0.2, 0.2, 0.17); d = smin(d, ell(x, y, z, 0, -0.75, 0.3, 0.17, 0.26, 0.13), 0.08);
      d = smax(d, -ell(x, y, z, 0, -0.29, 0.42, 0.12, 0.1, 0.12), 0.03);
      return d + 0.03 * strand(x * 7.5 + sin(y * 14 + X * 6) * 0.42) + 0.006 * strand(x * 30 + sin(y * 14 + X * 6) * 1.7);
    };
    const H = makeHead(spec, true);
    const r = carveHead(spec, {
      giant: true, h: 0.0125, lo: [-1.2, -0.68, -0.34], hi: [1.2, 0.86, 0.62], step: 0.017,
      wrap: (outer) => (x, y, z) => max(min(smin(outer(x, y, z), mane(x, y, z), 0.02), slab(x, y, z)), -0.322 - z),
      size: (H) => (x, y, z) => (mane(x, y, z) < 0.01 ? 0 : z < -0.1 ? 0.035 : H.size(x, y, z) * 0.72),
      cut: passage, beard: jawBeard, lods: [[52000, 20000, 7000], [9000, 4000, 1500]], eyeLods: [[1800, 900, 400], [1800, 900, 400]], reach: 0.6,
      paint: (x, y, z, n, g) => (passage(x, y, z) < 0.025 && g < -0.045 && z < 0.3 && z > -0.31 ? { r: 1, g: 0, a: 0 } : mane(x, y, z) < 0.025 && H.flesh(x, y, z) > 0.012 ? { g: 1 - 0.8 * ss(0.42, 0.95, hypot2(x, y)), b: 0, r: 0 } : null),
    });
    return [save('giant', r.parts, 1.25), { eye: r.eye }, r.cuts];
  },

  rib({ part, save, gouge }) {
    const RX = 1.42, RY = 0.98, Y0 = 0.62;
    const f = (x0, y, z) => {
      const x = abs(x0), v = y - Y0; let e, a;
      if (v > 0) { const p = x / RX, q = v / RY, k = sqrt(p * p + q * q), g = hypot2(p / RX, q / RY); e = (k * (k - 1)) / (g || 1); a = atan2(v / RY, x / RX) / (PI / 2); } else { e = x - RX; a = 0; }
      const sweep = z - 0.035 * sin(a * PI) + 0.02 * a, t = mix(0.05, 0.066, a) * (1 + 0.16 * sin(a * 9 + 1)), w = mix(0.036, 0.05, a);
      let d = (sqrt((e / t) ** 2 + (sweep / w) ** 2) - 1) * w * 0.9;
      d = smax(d, -(hypot2(e + t * 1.05, sweep) - 0.013), 0.012);              // groove along the inner edge
      d = max(d, 0.24 - y);
      d = smin(d, ell(x, y, z, RX - 0.01, Y0 - 0.02, 0, 0.085, 0.07, 0.07), 0.04);  // boss where the arch springs
      d = smin(d, ell(x, y, z, RX, 0.27, 0, 0.1, 0.06, 0.09), 0.03);
      // vertebra
      let b = ell(x, y, z, 0, 1.6, 0, 0.17, 0.115, 0.125);
      b = smin(b, cap(x, y, z, 0, 1.56, 0, 0.3, 1.555, -0.02, 0.066, 0.05), 0.05);
      b = smin(b, cap(x, y, z, 0, 1.55, 0, 0, 1.36, 0.065, 0.05, 0.034), 0.05);
      b = smin(b, sph(x, y, z, 0, 1.335, 0.075, 0.052), 0.03);
      b = smin(b, cap(x, y, z, 0.07, 1.53, 0.09, 0.1, 1.45, 0.12, 0.035, 0.022), 0.03);
      d = smin(d, b, 0.05);
      d = smin(d, ell(x, y, abs(z) - 0.17, 0, 1.6, 0, 0.12, 0.085, 0.055), 0.02); // discs between
      return d;
    };
    const lo = [-1.56, 0.2, -0.17], hi = [1.56, 1.72, 0.17], g = gouge(f, lo, hi, { seed: 9, size: () => 0.021, step: 0.014, dir: (x, y) => [-(y - Y0) / RY, abs(x) / RX * Math.sign(x || 1), 0], long: 2.6, bite: 0.2 });
    return [save('rib', [part(7, g, lo, hi, 0.011, { ao: f, paint: plain, lods: [15000, 5000, 1700], reach: 0.35 })], 1.75), {}, g.cuts];
  },

  tier({ part, save, gouge }) {
    // front of one trough: rolled rim, running-wave frieze, beads. x>0 is into the bench, y=0 rim top, length 1.7 along z
    const L = 0.425;
    const wave = (z, y) => { // running dog scroll: height of relief
      let u = ((z / L) % 1 + 1) % 1 - 0.5; u *= L; const v = y + 0.33;
      const r = hypot2(u, v), th = atan2(v, u) / (2 * PI);
      const curl = 1 - strand(th + r * 8.5 + 0.15), inC = ss(0.155, 0.135, r);
      const sw = v + 0.1 - 0.055 * cos((u / L) * 2 * PI + 2.2), tail = ss(0.03, 0.0, abs(sw)) * (1 - inC);
      return max(curl * inC, tail);
    };
    const f = (x, y, z) => {
      let d = box(x, y, z, 0.11, -0.45, 0, 0.11, 0.42, 9, 0.02);
      d -= 0.022 * wave(z, y) * ss(0.06, 0.0, x);
      d = smin(d, hypot2(x - 0.07, y + 0.075) - 0.085, 0.02);
      d = smin(d, box(x, y, z, 0.09, -0.62, 0, 0.12, 0.028, 9, 0.02), 0.015);
      const bz = (((z / 0.0708) % 1) + 1) % 1 - 0.5; d = smin(d, hypot3(x + 0.0, y + 0.155, bz * 0.0708) - 0.024, 0.01);
      return max(d, y - 0.02, abs(z) - 0.85);
    };
    const lo = [-0.08, -0.84, -0.9], hi = [0.26, 0.06, 0.9];
    const g = gouge(f, lo, hi, { seed: 4, size: (x, y, z) => (abs(z) > 0.84 || x > 0.12 ? 0 : y > -0.14 ? 0.024 : 0.015), step: 0.015, dir: (x, y) => (y > -0.14 ? [0.3, 0.3, 1] : [0, 1, 1]), long: 2.4 });
    return [save('tier', [part(8, g, lo, hi, 0.0125, { ao: f, paint: plain, lods: [9000, 2600, 500], reach: 0.25 })], 1), {}, g.cuts];
  },

  windpipe({ part, save, gouge }) {
    // one cartilage ring and the soft wall either side of it, radius 1
    const f = (x, y, z) => {
      const a = atan2(x, -y), r = hypot2(x, y) + 0.02 * noise(x * 4, y * 4, z * 4);
      const wall = 1.06 - r, ring = hypot2((r - 1.0) * 0.8, z - 0.03 * sin(a * 3)) - 0.105 * (1 - 0.35 * ss(2.6, 3.1, abs(a)));
      let d = smin(wall, ring, 0.09); d += 0.008 * strand((a / PI) * 24 + z * 3) * ss(0.12, 0.2, abs(z));
      return max(d, r - 1.2, abs(z) - 0.25);
    };
    const lo = [-1.25, -1.25, -0.28], hi = [1.25, 1.25, 0.28], g = gouge(f, lo, hi, { seed: 12, size: (x, y, z) => (abs(z) > 0.24 || hypot2(x, y) > 1.08 ? 0 : 0.045), step: 0.02, dir: (x, y) => [-y, x, 0] });
    return [save('windpipe', [part(9, g, lo, hi, 0.018, { ao: f, paint: () => ({ r: 0.35, a: 0.05 }), lods: [9000, 3000, 900], reach: 0.4 })], 1.3), {}, g.cuts];
  },

  duck({ part, save, gouge }) {
    const f = (x0, y, z) => {
      const x = abs(x0); let d = ell(x, y, z, 0, 0, -0.05, 0.27, 0.2, 0.42);
      d = smin(d, cap(x, y, z, 0, 0.05, -0.42, 0, 0.2, -0.56, 0.1, 0.03), 0.1);
      d = smin(d, cap(x, y, z, 0, 0.08, 0.2, 0, 0.32, 0.27, 0.13, 0.1), 0.08);
      d = smin(d, ell(x, y, z, 0, 0.42, 0.3, 0.13, 0.13, 0.16), 0.04);
      d = smin(d, ell(x, y, z, 0.24, 0.05, -0.12, 0.05, 0.12, 0.27), 0.03);
      d = smin(d, ell(x, y, z, 0, 0.385, 0.5, 0.062, 0.022, 0.12), 0.025);
      return d;
    };
    const lo = [-0.4, -0.3, -0.75], hi = [0.4, 0.65, 0.75], g = gouge(f, lo, hi, { seed: 3, size: () => 0.03, step: 0.02, dir: () => [0, 0, 1] });
    return [save('duck', [part(10, g, lo, hi, 0.0125, { ao: f, paint: (x, y, z) => ({ r: z > 0.43 && y > 0.3 ? 0.8 : 0, g: y > 0.28 && z < 0.44 ? 0.9 : 0, white: hypot3(abs(x) - 0.115, y - 0.45, z - 0.37) < 0.03 ? 1 : 0 }), lods: [3000, 900, 250], reach: 0.3 })], 1), {}, g.cuts];
  },
};
