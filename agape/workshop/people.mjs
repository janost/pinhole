import { smin, smax, ell, sph, box, cap, hypot2, hypot3, noise, clamp, mix, ss, abs, min, max, sin, cos, sqrt, atan2, PI, floor, exp } from './sdf.mjs';

// Head space: +z is the way the face looks, y up, x to the bather's left.
// Mouth line at y = -0.26, ears near y = 0. The jaw is a separate block hinged by the ears.
export const MOUTH = -0.26, EYE = [0.135, 0.055, 0.283], EYE_R = 0.088, HINGE = [0, -0.03, -0.08];

const base = {
  w: 1, h: 1, jw: 0.15, noseL: 0.475, noseY: -0.105, noseR: 0.056, noseB: 0.035, wing: 0.04, brow: 0.045, browY: 0.14, browT: 0.012,
  cheek: 0.085, bone: 1, chin: 0.085, chinZ: 0.27, jowl: 1, ear: 1, lip: 0.024, eyeS: 1, bags: 0.6, age: 0.5, neck: 0,
  hair: 'bald', hat: null, beard: null, mous: null, rouge: 0.55,
};

// ridged strand pattern used for hair, beards, rays
const strand = (a) => { const t = a - floor(a); return abs(t - 0.5) * 2; };

export const HEADS = [
  { name: 'burgher', w: 1.13, jowl: 1.28, cheek: 0.115, chin: 0.1, noseR: 0.066, noseL: 0.47, lip: 0.029, hair: 'fringe', bags: 1, age: 0.4, jw: 0.165 },
  { name: 'moustache', w: 0.95, noseL: 0.5, noseR: 0.052, chin: 0.09, hair: 'parted', mous: 'handlebar', browT: 0.03 },
  { name: 'elder', w: 0.97, noseL: 0.505, noseY: -0.12, cheek: 0.07, hair: 'fringe', beard: 'wave', mous: 'walrus', age: 1, bags: 1, brow: 0.055 },
  { name: 'bun', rouge: 0.95, w: 0.93, noseL: 0.455, noseR: 0.046, wing: 0.033, brow: 0.03, browY: 0.155, chin: 0.072, lip: 0.03, jw: 0.13, hair: 'bun', age: 0, bags: 0.2, eyeS: 1.06, jowl: 0.93 },
  { name: 'kerchief', rouge: 0.95, w: 1.02, noseL: 0.53, noseY: -0.13, noseR: 0.06, cheek: 0.095, chin: 0.095, chinZ: 0.3, hair: 'bald', hat: 'kerchief', age: 1, bags: 1, jw: 0.14 },
  { name: 'felt', w: 1.05, noseL: 0.49, noseR: 0.075, noseB: 0.04, cheek: 0.1, hair: 'fringe', hat: 'felt', mous: 'walrus', age: 0.6 },
  { name: 'turban', rouge: 0.95, w: 0.94, noseL: 0.465, noseR: 0.047, wing: 0.035, brow: 0.032, browY: 0.16, chin: 0.07, lip: 0.032, jw: 0.135, hair: 'bald', hat: 'turban', age: 0.1, bags: 0.3, eyeS: 1.05 },
  { name: 'bishop', w: 0.93, noseL: 0.515, noseY: -0.125, noseR: 0.05, cheek: 0.06, bone: 1.15, chin: 0.078, hair: 'fringe', hat: 'mitre', age: 0.9, bags: 1 },
  { name: 'king', w: 1.04, noseL: 0.49, noseR: 0.06, hair: 'long', hat: 'crown', beard: 'block', mous: 'handlebar', brow: 0.052 },
  { name: 'tommy', w: 0.91, noseL: 0.47, noseR: 0.05, cheek: 0.055, bone: 1.1, chin: 0.075, hair: 'fringe', hat: 'brodie', age: 0.2, bags: 0.9, ear: 1.15 },
  { name: 'child', rouge: 0.95, w: 1.02, noseL: 0.425, noseR: 0.05, noseY: -0.09, noseB: 0.025, brow: 0.026, browY: 0.17, cheek: 0.115, chin: 0.07, chinZ: 0.25, hair: 'bowl', ear: 1.35, eyeS: 1.18, age: 0, bags: 0, lip: 0.026, jw: 0.135 },
  { name: 'bowler', w: 0.99, noseL: 0.5, noseR: 0.058, hair: 'fringe', hat: 'bowler', beard: 'block', mous: 'handlebar', age: 0.4 },
];

export function makeHead(spec, giant = false) {
  const P = { ...base, ...spec };
  const seed = (spec.name.charCodeAt(0) * 31 + spec.name.charCodeAt(1)) % 97;
  const W = P.w, eR = EYE_R * P.eyeS, ex = EYE[0], ey = EYE[1], ez = EYE[2] - (P.eyeS - 1) * 0.07;

  // the flesh: one smooth face, before anything is cut out of it
  const flesh = (x0, y, z) => {
    x0 += 0.012 * noise(y * 3 + seed, z * 3, 1.5); y += 0.01 * noise(x0 * 3, z * 3 + seed, 7.5);
    const x = abs(x0) / W;
    let d = ell(x, y, z, 0, 0.17, -0.06, 0.35, 0.37, 0.42);
    d = smin(d, ell(x, y, z, 0, -0.07, 0.06, 0.285, 0.44, 0.335), 0.1);
    d = smin(d, ell(x, y, z, 0, -0.29, 0.05, 0.24 * P.jowl, 0.22 * (0.6 + 0.4 * P.jowl), 0.28), 0.1);
    d = smin(d, sph(x, y, z, 0, -0.45, P.chinZ, P.chin), 0.09);
    if (P.chin > 0.09) d = smax(d, -cap(x, y, z, 0, -0.47, P.chinZ + P.chin + 0.01, 0, -0.42, P.chinZ + P.chin + 0.012, 0.012), 0.03);
    d = smin(d, ell(x, y, z, 0.19, -0.005, 0.25, 0.095 * P.bone, 0.06, 0.09), 0.07);
    d = smin(d, sph(x, y, z, 0.165, -0.13, 0.27, P.cheek), 0.06);
    // temples, sockets, brows
    d = smax(d, -ell(x, y, z, 0.36, 0.14, 0.25, 0.09, 0.12, 0.14), 0.08);
    d = smin(d, cap(x, y, z, 0.045, P.browY - 0.01, 0.375, 0.225, P.browY + P.browT, 0.285, P.brow, P.brow * 0.75), 0.05);
    d = smax(d, -ell(x, y, z, ex, ey - 0.005, 0.44, 0.1 * P.eyeS, 0.074 * P.eyeS, 0.115), 0.035);
    if (P.bags > 0) d = smin(d, cap(x, y, z, ex - 0.06, ey - 0.085, 0.345, ex + 0.06, ey - 0.075, 0.325, 0.017 * P.bags), 0.025);
    // nose
    let n = cap(x, y, z, 0, 0.115, 0.37, 0, P.noseY + 0.02, P.noseL - 0.02, P.noseB, P.noseR * 0.86);
    n = smin(n, sph(x, y, z, 0, P.noseY, P.noseL - 0.012, P.noseR), 0.035);
    n = smin(n, ell(x, y, z, P.noseR * 0.93, P.noseY - 0.008, P.noseL - 0.065, P.wing, P.wing * 0.85, P.wing * 1.25), 0.02);
    d = smin(d, n, 0.032);
    d = smax(d, -ell(x, y, z, 0.029, P.noseY - P.noseR * 0.98, P.noseL - 0.035, 0.017, 0.022, 0.026), 0.012);
    // folds from nose to mouth corner, crow's feet, forehead
    const fold = P.age * 0.012 + 0.006;
    d = smax(d, -cap(x, y, z, 0.085, P.noseY + 0.0, 0.405, 0.172, -0.255, 0.335, fold), 0.035);
    if (P.age > 0.3 && y > 0.18 && z > 0.1) d += 0.0055 * P.age * ss(0.18, 0.24, y) * ss(0.42, 0.34, y) * ss(0.27, 0.1, x) * (1 - strand((y + 0.03 * cos(x * 9)) * 17));
    // lips
    const lx = P.jw * 0.8;
    d = smin(d, cap(x, y, z, 0, MOUTH + 0.028, 0.386, lx, MOUTH + 0.012, 0.335, P.lip, P.lip * 0.5), 0.018);
    d = smin(d, cap(x, y, z, 0, MOUTH - 0.03, 0.38, lx, MOUTH - 0.014, 0.333, P.lip * 1.12, P.lip * 0.5), 0.018);
    d = smax(d, -cap(x, y, z, 0, MOUTH + 0.065, 0.415, 0, -0.17, 0.43, 0.012), 0.02);
    d = smax(d, -cap(x, y, z, 0, MOUTH - 0.095, 0.39, 0.06, MOUTH - 0.085, 0.375, 0.016), 0.04);
    // ears
    if (P.hat !== 'kerchief' && !giant) {
      const E = P.ear, exx = 0.335 + 0.03 * E;
      let e = ell(x, y, z, exx, 0.0, -0.04, 0.035, 0.1 * E, 0.065 * E);
      e = smax(e, -ell(x, y, z, exx + 0.032, 0.005, -0.022, 0.03, 0.068 * E, 0.038 * E), 0.02);
      e = smin(e, ell(x, y, z, exx - 0.005, -0.075 * E, -0.02, 0.025, 0.03 * E, 0.028 * E), 0.02);
      d = smin(d, e, 0.02);
    }
    return d;
  };

  const hair = (x0, y, z) => {
    const x = abs(x0) / W; let d = 9;
    if (P.hair === 'fringe') {
      d = ell(x, y, z, 0, 0.1, -0.09, 0.385, 0.33, 0.43);
      d = max(d, y - 0.2 - 0.05 * noise(x0 * 9, 2, z * 9), z - 0.13 + y * 0.25, -y - 0.23);
      const a = atan2(x, -z); d += 0.013 * strand(a * 7 + y * 4 + 0.5 * noise(x * 6, y * 6, z * 6));
    } else if (P.hair === 'parted') {
      d = ell(x, y, z, 0, 0.19, -0.075, 0.385, 0.385, 0.44);
      d = smax(d, -box(x0 - 0.03, y, z, 0, 0.0, 0.33, 0.4, 0.26 + 0.05 * cos(x0 * 7), 0.27, 0.05), 0.02);
      d = max(d, -y - 0.2 + (z > 0.05 ? 0.12 : 0));
      const px = x0 - 0.13; d += 0.016 * strand((px > 0 ? 1 : -1) * z * 6 + abs(px) * 5 + y * 4 + 0.4 * noise(x0 * 5, y * 5, z * 5));
      d = smax(d, -cap(x0, y, z, 0.13, 0.5, 0.3, 0.13, 0.62, -0.2, 0.014), 0.02);
    } else if (P.hair === 'bun') {
      d = ell(x, y, z, 0, 0.17, -0.08, 0.385, 0.4, 0.43);
      d = smax(d, -ell(x, y, z, 0, -0.06, 0.38, 0.27, 0.36, 0.33), 0.03);
      d = max(d, -y - 0.12 + z * 0.2);
      d += 0.014 * strand(atan2(z + 0.1, x) * 6 + y * 1.5);
      let b = ell(x, y, z, 0, 0.55, -0.2, 0.16, 0.14, 0.16); b += 0.016 * strand((atan2(z + 0.2, x0) / PI) * 6 + y * 8);
      d = smin(d, b, 0.02);
    } else if (P.hair === 'bowl') {
      d = ell(x, y, z, 0, 0.16, -0.05, 0.405, 0.42, 0.45);
      d = max(d, 0.17 - 0.03 * x - (z < 0.1 ? (0.1 - z) * 0.55 : 0) - y);
      d += 0.014 * strand(atan2(z + 0.03, x0) * 7.6 + 0.15 * noise(x0 * 6, y * 6, z * 6));
    } else if (P.hair === 'long') {
      d = ell(x, y, z, 0, 0.13, -0.09, 0.4, 0.4, 0.44);
      const sway = 0.02 * sin(y * 16);
      d = smin(d, cap(x, y, z, 0.31 + sway, 0.0, -0.05, 0.36 + sway, -0.5, 0.0, 0.11, 0.08), 0.06);
      d = smax(d, -ell(x, y, z, 0, -0.1, 0.36, 0.275, 0.5, 0.33), 0.03);
      d += 0.018 * strand(x * 13 + z * 5 + sin(y * 14) * 0.5);
    }
    return d;
  };

  const hat = (x0, y, z) => {
    const x = abs(x0) / W; let d = 9;
    if (P.hat === 'felt') {
      // a banya hat: soft cone with a rolled brim and a drooping tip
      const lean = max(y - 0.5, 0) * 0.35, r = hypot2(x0 + lean * 0.6, z + 0.05 + lean), c = clamp((y - 0.2) / 0.75, 0, 1);
      d = (r - mix(0.42, 0.05, c ** 0.85)) * 0.82; d = smax(d, y - 0.95, 0.06); d = max(d, 0.19 - y);
      d = smin(d, hypot2(hypot2(x0, z + 0.05) - 0.43, (y - 0.21 - z * 0.03) * 0.8) - 0.045, 0.02);
      d += 0.004 * strand(y * 22) * ss(0.3, 0.34, y);
    } else if (P.hat === 'turban') {
      const q = ell(x0, y, z, 0, 0.33, -0.08, 0.4, 0.27, 0.42);
      const sw = y * 5.2 + x0 * 1.6 * (z > -0.08 ? 1 : -1);
      d = q - 0.045 * sqrt(max(1 - strand(sw) ** 2, 0)); d = max(d * 0.8, 0.13 + x * x * 0.3 - y - (z < 0 ? -z * 0.3 : 0));
      d = smin(d, ell(x0, y, z, 0.02, 0.36, 0.36, 0.075, 0.09, 0.06), 0.015);
    } else if (P.hat === 'kerchief') {
      d = ell(x, y, z, 0, 0.13, -0.07, 0.4, 0.42, 0.45);
      d = smin(d, ell(x, y, z, 0, -0.32, 0.02, 0.29, 0.22, 0.28), 0.1);
      d = smax(d, -ell(x, y, z, 0, -0.08, 0.42, 0.262, 0.375, 0.4), 0.03);
      d += 0.008 * strand(hypot2(x, y + 0.08) * 11) * ss(0.0, 0.2, z) + 0.01 * strand(atan2(y - 0.4, z) * 3) * ss(0.1, -0.1, z);
      if (y < -0.45) d = smin(d, min(ell(x, y, z, 0.06, -0.545, 0.2, 0.075, 0.035, 0.04), sph(x, y, z, 0, -0.54, 0.215, 0.032)), 0.015);
      const jx = P.jw + 0.02; if (y > -0.5) d = max(d, -box(x0, y, z, 0, -0.5, 0.45, jx * W, 0.3, 0.34));
    } else if (P.hat === 'mitre') {
      const c = clamp((y - 0.2) / 0.8, 0, 1), zz = abs(z + 0.05), th = mix(0.425, 0.2, ss(0, 1, c));
      const arch = y < 0.42 ? x - 0.415 - (y - 0.2) * 0.1 : hypot2(x + 0.26, y - 0.42) - 0.697; // pointed arch from two circles
      d = smax(arch, (hypot2(x * mix(0.98, 0.12, ss(0, 0.6, c)), zz) - th) * 0.9, 0.03); d = max(d, 0.19 - y);
      d = max(d, (0.125 * ss(0.4, 0.8, y) - 0.02 - zz) * 0.9); // the cleft between front and back horns
      const face = zz > 0.05 ? 1 : 0;
      d -= face * (0.014 * ss(0.03, 0.02, x) + 0.014 * ss(0.03, 0.02, abs(y - 0.6)) * ss(0.21, 0.19, x)) + 0.018 * ss(0.045, 0.035, abs(y - 0.24)) + 0.012 * face * ss(-0.05, -0.038, arch);
    } else if (P.hat === 'crown') {
      const r = hypot2(x0, z + 0.06), a = atan2(x0, z + 0.06), pt = abs(((a / (2 * PI)) * 8 + 40) % 1 - 0.5) * 2;
      const top = 0.38 + 0.2 * (pt ** 1.4), R = 0.4 + (y - 0.2) * 0.13;
      d = max(abs(r - R) - 0.028, 0.18 - y, (y - top) * 0.7);
      d = min(d, hypot2(r - 0.405, y - 0.225) - 0.036, hypot2(r - 0.415, y - 0.33) - 0.018);
      const sa = ((a / (2 * PI)) * 8 + 40.5) % 1 - 0.5; d = min(d, hypot3(r - R - 0.012, y - 0.6, sa * 2.6) - 0.042);
      d = min(d, ell(x0, y, z, 0, 0.2, -0.06, 0.37, 0.36, 0.42));
    } else if (P.hat === 'brodie') {
      const r = hypot2(x0, (z + 0.03) * 0.93);
      d = ell(x0, y, z, 0, 0.2, -0.03, 0.405, 0.37, 0.435); d = max(d, 0.2 - y);
      const by = 0.235 - 0.35 * max(r - 0.4, 0); d = smin(d, max(abs(y - by) - 0.016, r - 0.57), 0.05);
      d = min(d, cap(x, y, z, 0.375, 0.2, 0.05, 0.27, -0.42, 0.17, 0.013));
    } else if (P.hat === 'bowler') {
      const r = hypot2(x0, (z + 0.05) * 0.95);
      d = ell(x0, y, z, 0, 0.27, -0.05, 0.375, 0.36, 0.42); d = max(d, 0.2 - y);
      d = min(d, max(r - 0.395, abs(y - 0.275) - 0.045));
      const by = 0.215 + 0.32 * max(x - 0.38, 0); d = smin(d, max(abs(y - by) - 0.017, r - 0.54), 0.02);
    }
    return d;
  };

  const mous = (x0, y, z) => {
    if (!P.mous) return 9;
    const x = abs(x0) / W; let d;
    if (P.mous === 'handlebar') {
      d = cap(x, y, z, 0.012, -0.2, 0.43, 0.12, -0.225, 0.395, 0.03, 0.028);
      d = smin(d, cap(x, y, z, 0.12, -0.225, 0.395, 0.225, -0.2, 0.33, 0.028, 0.016), 0.02);
      d = smin(d, cap(x, y, z, 0.225, -0.2, 0.33, 0.265, -0.13, 0.31, 0.016, 0.011), 0.015);
      d += 0.007 * strand(y * 34 + x * 9);
    } else {
      d = ell(x, y, z, 0.075, -0.235, 0.385, 0.105, 0.052, 0.055); d = smin(d, cap(x, y, z, 0.12, -0.24, 0.375, 0.19, -0.33, 0.315, 0.035, 0.014), 0.03);
      d += 0.01 * strand(x * 22 - y * 7);
    }
    return d;
  };

  const beard = (x0, y, z) => {
    if (!P.beard) return 9;
    const x = abs(x0) / W; let d;
    if (P.beard === 'block') {
      d = box(x, y, z + (y + 0.35) * 0.12, 0, -0.5, 0.3, 0.135 + (y + 0.7) * 0.06, 0.19, 0.095, 0.03);
      d = smax(d, -sph(x, y, z, 0, MOUTH - 0.03, 0.42, 0.085), 0.02);
      d += 0.012 * strand(x0 * 15 + 0.35 * sin(y * 18));
    } else if (P.beard === 'wave') {
      const w = mix(0.2, 0.05, clamp((-y - 0.35) / 0.55, 0, 1));
      const sway = 0.03 * sin(y * 11);
      d = ell(x, y, z, 0, -0.45, 0.24, 0.2, 0.2, 0.17); d = smin(d, cap(x0 - sway, y, z, 0, -0.5, 0.29, 0, -0.9, 0.36, 0.13, 0.03), 0.08);
      d = smax(d, -sph(x, y, z, 0, MOUTH - 0.03, 0.42, 0.085), 0.02);
      d += 0.022 * strand(x0 * (0.9 / (w + 0.08)) + sin(y * 15 + x0 * 5) * 0.55);
    }
    return d;
  };

  const slot = (x, y, z, g) => max(abs(x) - (P.jw * W + g), y - (MOUTH + g * 0.5), (0.055 - g) - z);
  const cavity = (x, y, z) => max(box(x, y, z, 0, -0.235, 0.17, P.jw * W * 0.9, 0.082, 0.155, 0.05), flesh(x, y, z) + 0.03);
  const bowl = (x, y, z) => max(abs(x) - P.jw * W * 0.74, y - MOUTH - 0.1, MOUTH - 0.085 - y, z - 0.325, 0.02 - z, flesh(x, y, z) + 0.034);
  const arcZ = (x, z, r) => { const q = hypot2(x / (P.jw * W * 0.82) * 0.12, z - 0.2); return abs(q - r); }; // dental arch
  const teethUp = (x, y, z) => { if (z < 0.19) return 9; let d = max(arcZ(x, z, 0.127) - 0.014, MOUTH - 0.024 - y, y - (MOUTH + 0.07)); return d + 0.006 * (1 - ss(0.0, 0.18, strand(x * 21))); };
  const teethDn = (x, y, z) => { if (z < 0.19) return 9; let d = max(arcZ(x, z, 0.106) - 0.013, MOUTH - 0.06 - y, y - (MOUTH - 0.002)); return d + 0.006 * (1 - ss(0.0, 0.18, strand(x * 21 + 0.5))); };
  const tongue = (x, y, z) => smax(ell(x, y, z, 0, MOUTH - 0.055, 0.19, 0.08, 0.06, 0.13), -cap(x, y, z, 0, MOUTH + 0.01, 0.1, 0, MOUTH + 0.01, 0.3, 0.012), 0.03);
  const eyeHole = (x, y, z) => sph(abs(x), y, z, ex * W, ey, ez, eR + 0.004);

  const outer = (x, y, z) => { // what gets the gouge: flesh + everything static on it
    let d = flesh(x, y, z);
    d = smin(d, hair(x, y, z), 0.012); d = min(d, hat(x, y, z)); d = smin(d, mous(x, y, z), 0.008);
    return d;
  };
  const size = (x, y, z) => { // half-width of gouge cut by region
    const X = abs(x) / W;
    if (hat(x, y, z) < 0.012 || hair(x, y, z) < 0.01 || mous(x, y, z) < 0.008) return P.hat === 'felt' || P.hat === 'turban' ? 0.03 : 0;
    const eye = hypot3(X - ex, y - ey, z - 0.36), m = hypot3(X * 0.6, y - MOUTH, z - 0.36), n = hypot3(X, y - P.noseY, z - P.noseL);
    const q = min(eye - 0.05, m - 0.05, n - 0.05);
    return clamp(0.016 + q * 0.11, 0.013, 0.036);
  };
  return { P, W, flesh, hair, hat, mous, beard, outer, size, slot, cavity, bowl, teethUp, teethDn, tongue, eyeHole, ex, ey, ez, eR, seed };
}

// Upper eyelid: a shell around the eyeball, open position, rotates about the eye's x axis. x is taken from the eye's own centre.
export const lid = (eR) => (x, y, z) => { const r = hypot3(x, y, z); return max(abs(r - eR - 0.0075) - 0.0065, -y * 1.0 - 0.0 - z * 0.02, -z - 0.03); };

// ---- torsos: chest-deep in water, so only shoulders, ribs, arms, hands on the rim ----
export const BODIES = [
  { name: 'spare', w: 0.94, fat: 0, ribs: 1, hands: 'rim' },
  { name: 'stout', w: 1.16, fat: 1, ribs: 0.4, hands: 'rim' },
  { name: 'matron', w: 0.98, fat: 0.4, ribs: 0.5, hands: 'none', bust: 1, wrap: 1 },
  { name: 'plain', w: 1.03, fat: 0.3, ribs: 0.8, hands: 'none' },
  { name: 'folded', w: 1.0, fat: 0.2, ribs: 0.8, hands: 'heart' },
];

// Body space: shares the head's origin. Neck meets skull at y=-0.35; waterline is around y=-1.42; rim is at z=+0.74.
export function makeBody(B) {
  const W = B.w, F = B.fat;
  const slats = (x, y, z) => { // openwork over the lungs: slanted slots either side of the breastbone
    const X = abs(x) / W, cx = 0.215, cy = -1.13;
    const lung = sqrt(((X - cx) / 0.135) ** 2 + ((y - cy + (X - cx) * 0.5) / 0.235) ** 2) - 1;
    const s = strand((y + X * 0.5) * 11.0);
    return max(lung * 0.12, (0.42 - s) * 0.045);
  };
  const flesh = (x0, y, z) => {
    x0 += 0.014 * noise(y * 2.5 + W * 9, z * 3, 3.5);
    const x = abs(x0) / W;
    let d = cap(x, y, z, 0, -0.33, -0.085, 0, -0.75, -0.1, 0.148 + F * 0.03, 0.19 + F * 0.05);
    d = smin(d, ell(x, y, z, 0, -1.22, -0.08, 0.5, 0.5, 0.285 + F * 0.09), 0.13);
    d = smin(d, cap(x, y, z, 0.1, -0.8, -0.13, 0.52, -0.95, -0.1, 0.12, 0.155 + F * 0.03), 0.12);
    d = smin(d, ell(x, y, z, 0.2, -1.12, 0.11, 0.21, 0.17, 0.1 + F * 0.04 + (B.bust ? 0.09 : 0)), 0.1);
    d = smin(d, ell(x, y, z, 0, -1.6, 0.02 + F * 0.06, 0.45 + F * 0.07, 0.4, 0.28 + F * 0.14), 0.15);
    d = smin(d, cap(x, y, z, 0.045, -0.8, 0.085, 0.42, -0.83, 0.02, 0.028, 0.03), 0.05); // collarbones
    d = smax(d, -cap(x, y, z, 0, -0.95, 0.26, 0, -1.35, 0.3, 0.03), 0.1);
    d = smax(d, -sph(x, y, z, 0, -0.78, 0.14, 0.035), 0.06);
    // arms
    const S = [0.585, -1.0, -0.08];
    let a;
    if (B.hands === 'rim') { a = smin(cap(x, y, z, ...S, 0.68, -1.5, 0.12, 0.125 + F * 0.03, 0.1 + F * 0.02), cap(x, y, z, 0.68, -1.5, 0.12, 0.42, -1.29, 0.62, 0.1 + F * 0.02, 0.062), 0.05); }
    else if (B.hands === 'heart') { a = smin(cap(x, y, z, ...S, 0.7, -1.5, 0.1, 0.125, 0.1), cap(x, y, z, 0.7, -1.5, 0.1, 0.12, -1.35, 0.42, 0.1, 0.062), 0.05); }
    else a = cap(x, y, z, ...S, 0.67, -1.65, 0.02, 0.13 + F * 0.03, 0.105);
    d = smin(d, a, 0.06);
    if (B.wrap) { const q = ell(x, y, z, 0, -1.3, -0.06, 0.545, 0.6, 0.345); d = min(d, max(q - 0.02 - 0.012 * strand(x0 * 6 + y * 3), y + 1.2 - x * 0.12 - 0.03 * cos(x * 7))); }
    // hands
    if (B.hands === 'rim') {
      d = smin(d, ell(x, y, z, 0.4, -1.245, 0.675, 0.088, 0.045, 0.085), 0.04);
      for (let i = 0; i < 4; i++) {
        const fx = 0.335 + i * 0.045, l = 0.02 * (i === 0 || i === 3 ? 0 : 1);
        d = smin(d, cap(x, y, z, fx, -1.235, 0.73, fx - 0.004, -1.25, 0.82 + l, 0.024, 0.023), 0.012);
        d = smin(d, cap(x, y, z, fx - 0.004, -1.25, 0.82 + l, fx - 0.006, -1.35 - l, 0.845 + l, 0.023, 0.018), 0.01);
      }
      d = smin(d, cap(x, y, z, 0.32, -1.25, 0.65, 0.262, -1.255, 0.75, 0.027, 0.02), 0.02);
    } else if (B.hands === 'heart') {
      d = smin(d, ell(x, y, z, 0.07, -1.32, 0.455, 0.085, 0.06, 0.045), 0.04);
      for (let i = 0; i < 4; i++) d = smin(d, cap(x, y, z, 0.07, -1.27 - i * 0.036, 0.485, -0.02, -1.24 - i * 0.036, 0.49, 0.02, 0.016), 0.01);
    }
    return d;
  };
  const size = (x, y, z) => (hypot3(abs(x) / W - 0.38, y + 1.28, z - 0.76) < 0.17 ? 0.014 : B.wrap && y < -1.15 && abs(x) < 0.5 ? 0 : abs(x) / W < 0.38 && y < -0.9 && y > -1.38 && z > 0 ? 0.03 : 0.048);
  return { B, W, flesh, slats, size };
}
