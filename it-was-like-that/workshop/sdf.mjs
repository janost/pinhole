// The dragon, carved out of distance functions. x points at the nose, y up the back, z to its left. A head is about one unit long.
const { min, max, abs, sqrt, sin, cos } = Math, hypot = (x, y, z) => sqrt(x * x + y * y + z * z);
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const ball = (x, y, z, cx, cy, cz, r) => hypot(x - cx, y - cy, z - cz) - r;
const egg = (x, y, z, cx, cy, cz, rx, ry, rz) => { x -= cx; y -= cy; z -= cz; const a = hypot(x / rx, y / ry, z / rz), b = hypot(x / rx / rx, y / ry / ry, z / rz / rz); return b < 1e-6 ? -min(rx, ry, rz) : a * (a - 1) / b; };
// Tapered capsule.
const cone = (x, y, z, a, b, r1, r2) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; x -= a[0]; y -= a[1]; z -= a[2]; const h = clamp((x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz)); return hypot(x - h * dx, y - h * dy, z - h * dz) - (r1 + (r2 - r1) * h); };
// A tapering tube through points: Catmull-Rom, cut into straight cones.
export const tube = (pts, r0, r1, n = 10, pow = 1) => {
  const P = i => pts[clamp(i, 0, pts.length - 1)], out = [], m = pts.length - 1;
  for (let i = 0; i <= n; i++) { const u = i / n * m, k = min(m - 1, u | 0), t = u - k, a = P(k - 1), b = P(k), c = P(k + 1), d = P(k + 2);
    out.push([0, 1, 2].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); }
  const R = out.map((_, i) => mix(r0, r1, (i / n) ** pow)), c = [0, 1, 2].map(j => out.reduce((s, p) => s + p[j], 0) / out.length), br = max(...out.map(p => hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]))) + max(r0, r1);
  const S = new Float64Array(n * 8), L = new Float64Array(n); for (let i = 0; i < n; i++) { const a = out[i], b = out[i + 1], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; S.set([...a, ...e, R[i], R[i + 1] - R[i]], i * 8); L[i] = 1 / (e[0] ** 2 + e[1] ** 2 + e[2] ** 2); }
  return (x, y, z) => { const far = hypot(x - c[0], y - c[1], z - c[2]) - br; if (far > .15) return far; let d = 1e9; for (let i = 0; i < n; i++) { const k = i * 8, ax = x - S[k], ay = y - S[k + 1], az = z - S[k + 2], dx = S[k + 3], dy = S[k + 4], dz = S[k + 5]; let h = (ax * dx + ay * dy + az * dz) * L[i]; h = h < 0 ? 0 : h > 1 ? 1 : h; const qx = ax - h * dx, qy = ay - h * dy, qz = az - h * dz, v = sqrt(qx * qx + qy * qy + qz * qz) - S[k + 6] - S[k + 7] * h; if (v < d) d = v; } return d; };
};

// ---- head ----
const horn = tube([[-.02, .24, .09], [-.16, .42, .15], [-.42, .53, .22], [-.72, .56, .24], [-.98, .68, .22]], .066, .014, 26, .8);
const tine = tube([[-.34, .50, .20], [-.40, .66, .25], [-.54, .80, .28]], .042, .010, 12);
const tine2 = tube([[-.10, .34, .13], [-.06, .46, .17], [-.10, .56, .2]], .036, .010, 9);
const brows = [[.44, .235, .13, .40, .35, .17, .29, .43, .22, .17, .56, .24], [.38, .27, .15, .29, .37, .20, .15, .42, .27, .00, .53, .30], [.31, .29, .17, .20, .365, .23, .03, .385, .30, -.13, .47, .35], [.23, .29, .19, .10, .33, .27, -.07, .32, .34, -.22, .38, .41], [.16, .26, .215, .03, .27, .285, -.12, .25, .35, -.25, .28, .43]]
  .map((a, i) => tube([0, 3, 6, 9].map(k => a.slice(k, k + 3)), .056 - i * .003, .005, 10));
const frill = [[-.16, -.02, .30, -.42, .06, .44, -.66, .02, .50], [-.17, -.11, .29, -.44, -.09, .43, -.70, -.16, .47], [-.14, -.20, .26, -.38, -.24, .38, -.60, -.35, .41], [-.08, -.27, .21, -.28, -.37, .31, -.46, -.50, .33]].map(a => tube([a.slice(0, 3), a.slice(3, 6), a.slice(6)], .066, .005, 10));
const lipCurl = tube([[.30, -.075, .165], [.47, -.045, .165], [.62, -.095, .15], [.77, -.06, .125], [.90, .015, .085], [.965, .10, .035]], .036, .03, 14);
const fang = tube([[.83, -.03, .098], [.845, -.13, .108], [.81, -.215, .104]], .032, .005, 6);
const teethUp = [[.72, -.075, .112, .055], [.63, -.09, .125, .05], [.54, -.075, .135, .045], [.45, -.065, .138, .045], [.925, .0, .055, .05]];
const ear = tube([[-.11, .20, .20], [-.20, .27, .36], [-.34, .29, .47]], .05, .012, 7);

export const M = { SKIN: 0, HORN: 1, TOOTH: 2, EYE: 3, TONGUE: 4, HAIR: 5, CLAW: 6, GUM: 7 };
export const EYE = [.285, .205, .175, .104];

// Returns [distance, material]. The jaw is a second solid so that it can open.
export function skull(x, y, z) {
  z = abs(z);
  let d = egg(x, y, z, -.02, .06, 0, .33, .245, .245);
  // muzzle: long, square in section, dipping at the bridge
  const mz = .118 + .03 * ss(.9, .3, x), top = .115 + .05 * ss(.45, .2, x) + .028 * ss(.62, .85, x), bot = -.085;
  let q = smax(smax(abs(z) - mz, max(y - top, bot - y), .11), max(x - .93, .1 - x), .12);
  d = smin(d, q - .012, .13);
  // the nose: a turned-up bulb with wide wings
  d = smin(d, egg(x, y, z, .885, .165, 0, .10, .115, .10), .06);
  d = smin(d, egg(x, y, z, .865, .135, .115, .095, .078, .072), .04);
  d = smin(d, tube_(x, y, z), .03);
  d = smax(d, -egg(x, y, z, .935, .125, .135, .05, .034, .045), .025);
  // ridge down the bridge with folds across it
  const fold = .010 * sin(x * 46 + 60 * z * z + 9 * y) * (.7 + .3 * sin(x * 23)) * ss(.40, .5, x) * ss(.82, .72, x) * ss(-.02, .06, y);
  d = smin(d, cone(x, y, z, [.36, .20, 0], [.80, .165, 0], .055, .04), .06) - fold;
  // sockets and brow ridge
  d = smin(d, egg(x, y, z, .275, .19, .15, .155, .135, .10), .05);
  d = smax(d, -egg(x, y, z, .30, .195, .245, .125, .09, .07), .03);
  // cheeks
  d = smin(d, egg(x, y, z, .02, -.07, .185, .17, .135, .115), .06);
  d = smin(d, ball(x, y, z, .175, -.045, .205, .068), .03);
  d = smin(d, ball(x, y, z, .10, .045, .235, .05), .03);
  d = smin(d, egg(x, y, z, -.22, .02, 0, .3, .22, .21), .1);
  // upper lip rolls up and out
  d = smin(d, lipCurl(x, y, z), .035);
  // roof of the mouth
  d = smax(d, -egg(x, y, z, .52, -.125, 0, .44, .085, .105), .04);
  // the bump on the crown, which is what they fly with
  d = smin(d, egg(x, y, z, .06, .28, 0, .12, .07, .08), .06);
  for (const f of frill) d = smin(d, f(x, y, z), .035);
  let m = M.SKIN;
  let b = 1e9; for (const f of brows) b = smin(b, f(x, y, z), .012);
  const bb = smin(d, b, .02); if (b < d + .006) m = M.HAIR; d = bb;
  const e = ear(x, y, z); if (e < d) m = M.SKIN; d = smin(d, max(e, -ball(x, y, z, -.23, .33, .43, .06)), .03);
  const h = smin(smin(horn(x, y, z), tine(x, y, z), .03), tine2(x, y, z), .03); if (h < d) m = M.HORN; d = smin(d, h, .025);
  let t = fang(x, y, z); for (const a of teethUp) t = min(t, cone(x, y, z, [a[0], a[1], a[2]], [a[0] - .012, a[1] - a[3], a[2]], .021, .004)); if (t < d) m = M.TOOTH; d = min(d, t);
  const ey = ball(x, y, z, ...EYE); if (ey < d) m = M.EYE; d = min(d, ey);
  return [d, m];
}
const wing = tube([[.77, .13, .17], [.81, .215, .175], [.90, .235, .16], [.965, .175, .12]], .026, .018, 10);
const tube_ = (x, y, z) => wing(x, y, z);

// Hinge at (.02, -.12). Modelled hanging open by about 24 degrees; the shader turns it.
export const HINGE = [.02, -.12];
const fangLow = tube([[.735, -.335, .078], [.75, -.245, .092], [.725, -.175, .094]], .028, .005, 6);
const lipLow = tube([[.10, -.215, .165], [.30, -.265, .148], [.52, -.335, .12], [.70, -.365, .088], [.79, -.352, .03], [.795, -.35, 0]], .03, .027, 12);
const tongue = tube([[.08, -.20, 0], [.30, -.235, 0], [.52, -.265, 0], [.70, -.225, 0], [.86, -.20, 0], [.985, -.265, 0]], .06, .012, 14, 1.4);
const beard = [0, 1, 2].map(i => tube([[.70 - i * .10, -.40 + i * .01, .03 + i * .025], [.67 - i * .11, -.52, .05 + i * .03], [.55 - i * .12, -.63 + i * .03, .055 + i * .04]], .045, .005, 9));
export function jaw(x, y, z) {
  z = abs(z);
  const slope = -.235 - .25 * (x - .1);
  let d = cone(x, y, z, [.04, -.17, .10], [.70, -.385, .035], .085, .062);
  d = smin(d, cone(x, y, z, [.0, -.14, .15], [.22, -.24, .13], .09, .07), .06);
  d = smin(d, cone(x, y, z, [.10, -.22, 0], [.72, -.39, 0], .07, .06), .07);
  d = smax(d, y - slope, .05);
  d = smin(d, lipLow(x, y, z), .03);
  d = smin(d, ball(x, y, z, .70, -.41, 0, .062), .05);
  let m = M.SKIN;
  let b = 1e9; for (const f of beard) b = smin(b, f(x, y, z), .015); if (b < d) m = M.HAIR; d = smin(d, b, .02);
  let t = fangLow(x, y, z); for (const a of [[.62, .098], [.53, .115], [.44, .125], [.35, .132], [.785, .04]]) { const yy = -.235 - .25 * (a[0] - .1); t = min(t, cone(x, y, z, [a[0], yy, a[1]], [a[0] + .005, yy + .06, a[1]], .02, .004)); }
  if (t < d) m = M.TOOTH; d = min(d, t);
  const zz = z * .55; const g = tongue(x, y, zz); if (g < d) m = M.TONGUE; d = min(d, g * .75);
  return [d, m];
}

// ---- leg: hip at the origin, elbow back, foot forward ----
export const KNEE = [-.30, -.26], ANKLE = [.02, -.62];
const claw = (a, b, c, d) => [tube([a, b, c], .05, .038, 8), tube([c, [(c[0] + d[0]) / 2 + .02, (c[1] + d[1]) / 2 + .035, (c[2] + d[2]) / 2], d], .038, .004, 8)];
const toes = [
  claw([.05, -.65, .05], [.20, -.63, .17], [.29, -.72, .23], [.36, -.87, .25]),
  claw([.06, -.65, .02], [.25, -.62, .06], [.36, -.71, .085], [.44, -.87, .09]),
  claw([.06, -.65, -.02], [.25, -.63, -.06], [.36, -.72, -.085], [.43, -.88, -.09]),
  claw([.05, -.66, -.05], [.19, -.65, -.16], [.28, -.74, -.22], [.34, -.89, -.24]),
  claw([-.01, -.66, .0], [-.12, -.72, .02], [-.19, -.80, .02], [-.17, -.94, .02])];
const tuft = [[-.36, -.24, .0, -.56, -.16, .03, -.80, -.22, .06], [-.36, -.28, .02, -.58, -.29, .05, -.78, -.40, .05], [-.33, -.32, .0, -.50, -.40, .0, -.64, -.55, .0], [-.34, -.20, -.02, -.50, -.06, -.02, -.70, -.02, .0]].map(a => tube([a.slice(0, 3), a.slice(3, 6), a.slice(6)], .06, .005, 10));
export function leg(x, y, z) {
  let d = cone(x, y, z, [.05, .04, 0], [-.30, -.26, 0], .20, .095);
  d = smin(d, egg(x, y, z, .0, .0, 0, .24, .17, .13), .08);
  d = smin(d, cone(x, y, z, [-.30, -.26, 0], [.02, -.62, 0], .10, .052), .05);
  d = smin(d, egg(x, y, z, -.17, -.40, 0, .13, .085, .08), .06);
  d = smin(d, egg(x, y, z, .05, -.655, 0, .10, .062, .10), .05);
  let m = M.SKIN;
  let c = 1e9; for (const [toe, nail] of toes) { d = smin(d, toe(x, y, z), .03); c = min(c, nail(x, y, z)); }
  let b = 1e9; for (const f of tuft) b = smin(b, f(x, y, z), .015); if (b < d) m = M.HAIR; d = smin(d, b, .03);
  if (c < d) m = M.CLAW; d = smin(d, c, .008);
  return [d, m];
}
