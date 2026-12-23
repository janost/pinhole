import { Builder, MAT } from './build.js';

/* The 19.04. Local z is the distance from the tip of the nose (negative going back), and y is height above the platform.
   Long surfaces are cut every half metre, because each vertex works out for itself when it was seen. */
const RAIL = -.9;

export function train() {
  const b = new Builder(), P = MAT.paint;
  const sp = (x, e) => Math.sign(x) * Math.abs(x) ** e;
  const ease = (a, c, x) => { const t = Math.max(0, Math.min(1, (x - a) / (c - a))); return t * t * (3 - 2 * t); };

  // Streamlined casing, one skin from the nose to the back of the cab.
  const L = 15.5, section = s => {
    const k = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, s / 3.4)) ** 2)), kt = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, s / 5.2)) ** 2));
    const top = 1.0 + (2.55 - 1.0) * kt + .35 * ease(11.2, 12.6, s), bot = 1.0 - 1.62 * k;
    return [1.36 * k, top, bot + .95 * ease(4.6, 5.5, s) * (1 - ease(11.4, 12.4, s))];
  };
  b.set(0x9c1420, P);
  b.grid(34, 62, (u, v) => {
    const s = L * v * (.35 + .65 * v), [w, top, bot] = section(s), a = (1 - Math.max(0, Math.min(1, u))) * Math.PI, e = .62;
    return [w * sp(Math.cos(a), e), bot + (top - bot) * Math.sin(a) ** e, -s];
  }, { uvf: (u, v) => [u, L * v * (.35 + .65 * v)] });
  // Chimney and dome, faired into the back.
  b.set(0x7c0f1a, P, [.5, 6]).grid(14, 10, (u, v) => { const a = u * Math.PI, z = -5.4 - v * 2.6, h = Math.sin(v * Math.PI) ** .6; return [Math.cos(a) * -.42 * h, 2.42 + Math.sin(a) * .36 * h, z]; });
  b.set(0x15110f, MAT.metal).tube([[0, 2.7, -6.2], [0, 2.86, -6.2]], .26, 14);
  // Headlamp and its bezel, number plate, buffers.
  b.set(0xf0b83a, MAT.metal).tube([[0, 1.0, .02], [0, 1.0, -.22]], .40, 24);
  b.set(0xffffff, MAT.lampglass).ellipsoid(0, 1.0, .01, .34, .34, .10, 20, 8);
  for (const s of [-1, 1]) {
    b.set(0x2a2a2c, MAT.metal).tube([[s * .86, .05, -.9], [s * .86, .05, -.12]], .09, 8).tube([[s * .86, .05, -.12], [s * .86, .05, -.05]], .23, 14).ellipsoid(s * .86, .05, -.05, .23, .23, .04, 14, 4);
    b.set(0xffffff, MAT.lampglass).ellipsoid(s * .92, .62, -.98, .11, .11, .06, 10, 6);
  }
  // Tender.
  const coach = (z0, len, w, top, bot, col, uvo) => {
    const n = Math.ceil(len / .5);
    b.set(col, P).grid(22, n, (u, v) => { const a = (1 - Math.max(0, Math.min(1, u))) * Math.PI, e = .46; return [w * sp(Math.cos(a), e), bot + (top - bot) * Math.sin(a) ** e, z0 - v * len]; }, { uvf: (u, v) => [u, uvo + v * len] });
    for (const [z, d] of [[z0, 1], [z0 - len, -1]]) for (let i = 0; i < 8; i++) b.set(0x1a1512, MAT.metal).quad([-w * .97, bot + (top - bot) * i / 9, z], [w * .97, bot + (top - bot) * i / 9, z], [w * .97 * (i > 6 ? .8 : 1), bot + (top - bot) * (i + 1) / 9, z], [-w * .97 * (i > 6 ? .8 : 1), bot + (top - bot) * (i + 1) / 9, z], [0, 0, d]);
  };
  coach(-15.7, 7.4, 1.33, 2.45, -.3, 0x9c1420, 100);
  // Five coaches. uv.y starts at 1000 per coach so that the shader can draw windows and doors.
  for (let i = 0; i < 5; i++) coach(-23.6 - i * 18.5, 18, 1.38, 2.95, -.28, 0x9c1420, 1000 + i * 100);

  // Wheels: flat discs, spoked by the shader. uv carries the position in the wheel; radius goes in the colour.
  const wheel = (s, z, r) => {
    const x = s * .80, y = RAIL + r, n = [s, 0, 0], seg = 24;
    b.set(Math.round(r * 100) << 16 | 0x2020, MAT.wheel);
    const c = b.v([x, y, z], n, 0, 0);
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; b.v([x, y + Math.sin(a) * r, z + Math.cos(a) * r], n, Math.cos(a), Math.sin(a)); }
    for (let i = 1; i <= seg; i++) b.idx.push(c, c + i, c + i + 1);
  };
  for (const s of [-1, 1]) {
    for (const z of [-6.4, -8.6, -10.8]) wheel(s, z, 1.02);
    for (const z of [-2.6, -4.2]) wheel(s, z, .47);
    wheel(s, -13.4, .58);
    for (const z of [-17, -19.2, -21.4]) wheel(s, z, .60);
    for (let i = 0; i < 5; i++) for (const z of [2.4, 4.6, 13.4, 15.6]) wheel(s, -23.6 - i * 18.5 - z, .47);
    // Coupling rods; the shader carries them round.
    b.set(0xb9bfc4, MAT.metal, [77, 0]);
    for (let i = 0; i < 9; i++) b.box(s * .93, RAIL + 1.02, -6.4 - (i + .5) * 4.4 / 9, .05, .13, 4.4 / 9);
  }
  // Frames and underside.
  b.set(0x14110f, MAT.metal);
  for (let z = -1.4; z > -115; z -= 1) b.box(0, -.42, z, 1.3, .5, 1.0);
  return b;
}
