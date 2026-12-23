// Everything there is to eat. Each sculpture is about two units long, stands along y and shows its best side to +z.
// Materials: 0 matte 1 waxy 2 velvet 3 wet 4 feather 5 glazed 6 metal 7 glowing 8 jelly 9 leaf 10 blue china 11 clock dial 12 iris 13 strawberry
// 10 to 13 are plain here; the page paints the pattern on.
import * as K from './clay.mjs';
const { min, max, abs, sqrt, hypot, sin, cos, atan2, floor, round, PI, TAU, exp, pow, clamp, mix, step, smin, smax, mixc, hex, noise, ball, ell, cone, box, torus, disc, lathe, spline, tube, turn, petals, part, cut } = K;
export const LARDER = [];
/** half extents, sculpture, triangles at full detail */
const def = (name, size, f, tris = 1400) => LARDER.push({ name, size, f, tris });
const n1 = (x, y, z, s) => noise(x * s + 40, y * s + 40, z * s + 40);
const GREEN = hex(0x5f8f2a), DARK = hex(0x2c4a16), STEM = hex(0x6b4a22), CREAM = hex(0xf4e6c8), GOLD = hex(0xe2b04a), INK = hex(0x0c0a10);

/* ── the orchard ── */
def('apple', [1, 1.15, 1], (x, y, z) => {
  const r = hypot(x, z), a = atan2(x, z);
  part(hypot(r - .27, (y + .02) * .93 + .10 * r * r - .06) - .62 + .03 * (y < 0 ? cos(a * 5) : 0) * r, () => mixc(mixc(hex(0xc81e1a), hex(0x8c0f14), n1(x * 5, y * .5, z * 5, 1)), hex(0xe6b23a), step(.45, .95, noise(a * 6 + 40, y * 1.2 + 40, 3)) * .5 + step(.40, .05, r) * .9), 1);
  part(ell(x, y, z, .6, .45, .6), hex(0xd8902a), 1, .1);
  part(cone(x, y, z, 0, .3, 0, .13, 1.0, .05, .045, .07), STEM, 0, .05);
});
def('pear', [.85, 1.2, .85], (x, y, z) => {
  part(lathe([[0, -.92], [.35, -.95], [.72, -.72], [.80, -.42], [.68, -.05], [.45, .28], [.35, .55], [.28, .72], [.12, .82], [0, .8]])(x, y, z) - .04, () => mixc(mixc(hex(0xc9c23a), hex(0x8fa52c), n1(x, y, z, 2.2)), hex(0xc9582a), step(.1, .75, x * .8 + z * .35 - y * .25) * .8), 1);
  part(cone(x, y, z, 0, .75, 0, .16, 1.13, .02, .05, .065), STEM, 0, .06);
});
def('peach', [1, 1, 1], (x, y, z) => {
  const g = exp(-((x / .1) ** 2)) * step(-.95, .2, z) * .10 * step(1, -.4, abs(y - .2));
  part(ell(x, y, z, .92, .9, .9) + g, () => mixc(hex(0xf2a94e), hex(0xc42c3a), step(-.5, .8, x * .7 + y * .6 + (n1(x, y, z, 3) - .5) * .9)), 2);
});
def('grapes', [.85, 1.15, .7], (x, y, z) => {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 34; i++) { const t = i / 33, w = .56 * pow(sin(PI * min(1, .25 + t * .8)), .8), a = i * 2.4, q = i % 3 ? 1 : .45; part(ball(x - sin(a) * w * q, y - .72 + t * 1.55, z - cos(a) * w * q * .7, .225 + .03 * r()), i % 4 ? hex(0x4a1c4e) : hex(0x6e2a52), 8, .015); }
  part(cone(x, y, z, 0, .7, 0, .08, 1.1, 0, .05, .06), STEM, 0);
}, 2200);
def('berry', [1, 1, 1], (x, y, z) => { part(ball(x, y, z, .92), hex(0x4b1b50), 8); part(torus(x, y - .1, z - .87, .13, .05), hex(0x2a1428), 0, .08); }, 300);
def('cherry', [.9, 1.3, .9], (x, y, z) => { part(ell(x, y + .35, z, .85, .8, .82) + .12 * exp(-((hypot(x, z) / .22) ** 2)) * (y > 0 ? 1 : 0), () => mixc(hex(0xa30f1c), hex(0x5c0610), step(.3, -.9, y)), 1); part(tube(x, y, z, spline([[0, .3, 0, .045], [.05, .8, .02, .04], [.28, 1.25, .1, .06]], 6)), GREEN, 0, .04); }, 900);
def('chilli', [.55, 1.15, .42], (x, y, z) => {
  part(tube(x, y, z, spline([[.02, .82, 0, .20], [-.10, .45, .02, .29], [-.16, 0, .02, .27], [-.05, -.5, 0, .18], [.22, -1.0, 0, .035]], 14)), () => mixc(hex(0xd4161a), hex(0x8f0a12), step(.2, -.9, y)), 5);
  part(tube(x, y, z, [[.02, .76, 0, .225], [.04, .92, 0, .12], [.16, 1.1, 0, .06]]), GREEN, 1, .03);
}, 900);
def('peapod', [.62, 1.15, .45], (x, y, z) => {
  const c = .28 * (1 - y * y), X = x + c - .1, w = .36 * sqrt(max(.02, 1 - (y / 1.02) ** 2));
  part(smax(ell(X, y, z, .38, 1.05, .33), -ell(X - .03, y, z - .22, .25, .93, .33), .05), hex(0x7cab35), 1);
  for (let i = -3; i <= 3; i++) part(ball(X - .02, y - i * .24, z - .08, .155 - abs(i) * .016), hex(0xa6cf4a), 1);
  part(tube(x, y, z, [[-.02 + .1, 1.0, 0, .07], [.2, 1.13, 0, .05]]), DARK, 0, .05);
});
def('mushroom', [.95, 1, .55], (x, y, z) => {
  // cut in half, so it can be an ear
  const r = hypot(x, z * .9);
  part(smax(smax(ell(x, y - .1, z, .92, .82, .75), -(y + .12 + .18 * r * r), .1), z - .16, .05), () => z > .1 ? mixc(CREAM, hex(0xb78a62), step(.55, .75, hypot(x, (y - .1) * 1.1)) * .8 + step(.12, -.08, y) * step(.2, .6, abs(x))) : hex(0xb98a5e), 0);
  part(smax(cone(x, y, z, 0, .1, 0, 0, -.85, 0, .24, .33), z - .16, .05), CREAM, 0, .08);
});
def('corn', [.62, 1.2, .6], (x, y, z) => {
  const t = clamp((y + 1) / 2), R = .36 * sqrt(max(.01, 1 - ((y + .15) / 1.2) ** 2)) + .06, a = atan2(x, z), rows = 14, i = round(a / TAU * rows), b = (a - i * TAU / rows) * R, yy = y * 8 + (i & 1) * .5, c = (yy - round(yy)) / 8;
  part(y > 1.02 ? ball(x, y - 1, z, .1) : max(hypot(max(0, hypot(x, z) - R + .05), b * .9, c * .9) - .078, abs(y) - 1.05), () => mixc(hex(0xf2c02c), hex(0xe08a1a), noise(i * 3.7 + 9, round(yy) * 1.9, 3)), 5);
  part(ell(x, y, z, .38, 1.06, .38), hex(0xc98a1e), 1);
  for (let k = 0; k < 3; k++) { const [X, Z] = turn(x, z, k * 1.9 + 2.1), o = .42 + .16 * step(-.9, .5, y), w = .42 * sqrt(max(0, 1 - ((y + .35) / .8) ** 2)); part(max(abs(Z + hypot(X * .4) - o) - .03, abs(X) - w), () => mixc(hex(0x9db548), hex(0xd9cf86), step(-.2, .5, y)), 9, .03); }
}, 2400);
const leaf = (c1, c2, lobes) => (x, y, z) => {
  const a = atan2(x, y + .15), r = hypot(x, y + .15), R = (lobes ? .62 + .20 * cos(a * 5) + .07 * cos(a * 25) : .5 + .45 * cos(a) ** 2 * (y > 0 ? 1 : .7)) * (1 - .35 * exp(-(((abs(a) - PI) / .35) ** 2))), zz = z - .22 * r * r * cos(a * 2.5) + .12 * abs(x) - .05;
  const v = min(1, abs(sin(a * 2.5 + .0)) * r * 8);
  part(max(abs(zz) - .028 + .012 * v, r - R), () => mixc(mixc(c1, c2, n1(x, y, 0, 3)), hex(0xc7cf7a), (1 - v) * .55), 9);
  part(cone(x, y, z, 0, -.2, .02, .05, -1.05, -.05, .035, .045), STEM, 0);
};
def('vine', [1, 1.1, .4], leaf(hex(0x4f7d22), hex(0x7da034), true), 700);
def('autumn', [1, 1.1, .4], leaf(hex(0xc4501c), hex(0xe2a22c), true), 700);
def('lemon', [.8, 1.15, .8], (x, y, z) => { part(ell(x, y, z, .72, .88, .72) - .012 * n1(x, y, z, 9), hex(0xf4cf2e), 1); part(cone(x, y, z, 0, .7, 0, 0, 1.0, 0, .26, .09), hex(0xe8c62c), 1, .2); part(cone(x, y, z, 0, -.7, 0, 0, -.98, 0, .2, .08), hex(0xb8b040), 1, .2); }, 900);
def('strawberry', [.85, 1.15, .85], (x, y, z) => {
  part(lathe([[0, -1.0], [.2, -.92], [.55, -.3], [.74, .3], [.6, .66], [.2, .72], [0, .68]])(x, y, z) - .05, () => mixc(hex(0xd8161e), hex(0xe8564a), step(.4, .8, y)), 13);
  const [u, v] = petals(x, z, 7); part(max(abs(y - .74 - .16 * sin(v * 5)) - .03, ell(u, 0, v - .3, .15, 1, .42)), GREEN, 9, .02); part(cone(x, y, z, 0, .7, 0, .08, 1.1, 0, .05, .06), GREEN, 0, .05);
});
def('aubergine', [.66, 1.2, .62], (x, y, z) => { part(tube(x, y, z, spline([[.12, .7, 0, .24], [.05, .3, 0, .34], [-.05, -.2, 0, .47], [-.06, -.55, 0, .54]], 10)), () => mixc(hex(0x2c0f38), hex(0x54205a), step(.5, 1, z + .5)), 5); const [u, v] = petals(x - .12, z, 5); part(max(abs(y - .76 + v * .55) - .06, abs(u) - .26 + v * .4), hex(0x5f7d34), 1, .04); part(cone(x, y, z, .12, .75, 0, .2, 1.15, 0, .1, .09), hex(0x5f7d34), 1, .06); }, 900);
def('artichoke', [.95, 1.05, .95], (x, y, z) => {
  part(ell(x, y, z, .66, .74, .66), hex(0x3f5a2c), 0);
  for (let k = 0; k < 7; k++) { const t = k / 5, yy = -.62 + t * 1.25, R = .84 * sqrt(max(.04, 1 - (yy / .95) ** 2)), [u, v] = petals(x, z, k > 4 ? 5 : 9, k * .35); const f = v - R + (y - yy) * .28 - .02; part(max(abs(f) - .06, hypot(u / .34, (y - yy - .1) / .44) * .34 - .34 + .0), () => mixc(hex(0x86a452), hex(0x6a4468), step(.1, .5, y - yy)), 0, .02); }
}, 2200);
def('pumpkin', [1.1, .95, 1.1], (x, y, z) => { const a = atan2(x, z), l = abs(sin(a * 5)); part(hypot(hypot(x, z) - .5 + .02, y * .86) - .47 - .09 * pow(l, .6), () => mixc(hex(0xa8480c), hex(0xf0902a), pow(l, .5)), 1); part(ell(x, y, z, .7, .5, .7), hex(0xe07818), 1, .1); part(cone(x, y, z, 0, .4, 0, .12, .88, .1, .12, .09), hex(0x7d8a45), 0, .12); }, 1600);
def('wheat', [.5, 1.25, .42], (x, y, z) => {
  part(cone(x, y, z, 0, -1.2, 0, 0, .7, 0, .04, .05), hex(0xc99a3c), 0);
  for (let i = 0; i < 9; i++) { const Y = -.45 + i * .15, s = i & 1 ? 1 : -1; for (const [dx, dz] of [[s, .1], [-s * .35, .8]]) { const X = x - dx * .13, YY = y - Y, Z = z - dz * .12, [a, b] = turn(X, YY, dx * .42); part(ell(a, b, Z, .09, .19, .085), hex(0xe4b54e), 1, .02); part(cone(a, b, Z, 0, .15, 0, .02, .62, dz * .05, .022, .008), hex(0xe9c878), 0); } }
}, 1500);
def('carrot', [.45, 1.3, .45], (x, y, z) => { part(cone(x, y, z, 0, .55, 0, .06, -1.2, 0, .34, .03) + .012 * sin(y * 26 + n1(x, y, z, 3) * 9), () => mixc(hex(0xf07818), hex(0xc9500e), n1(0, y, 0, 9)), 1); for (let i = 0; i < 5; i++) { const a = i * 1.26; part(cone(x, y, z, sin(a) * .08, .8, cos(a) * .08, sin(a) * .22, 1.25, cos(a) * .22, .05, .03), GREEN, 0, .03); } }, 800);
def('eyefruit', [1, 1, 1.05], (x, y, z) => { part(ball(x, y, z, .92), hex(0xf6efdc), 8); part(ball(x, y, z - .42, .60), INK, 5, .02); part(torus(x, y, z - .74, .47, .075), hex(0x7a3b12), 1, .03); }, 2600);

def('pip', [.62, .85, .4], (x, y, z) => { part(ell(x, y, z, .46 + .12 * y, .72, .26), hex(0xf8f0dc), 5); }, 260);
def('pearl', [1, 1, 1], (x, y, z) => { part(ball(x, y, z, .92), hex(0xf4ece4), 5); }, 260);

/* ── the sea ── */
const fish = (H, T, back, side, belly, stripe, tail) => (x, y, z) => {
  const t = (y + .62) / 1.55, prof = pow(max(.001, sin(PI * clamp(.06 + t * .9))), .75) * (1 - .25 * (t < .3 ? 1 - t / .3 : 0)), h = H * prof + .02, w = T * prof + .015;
  const st = stripe ? step(.45, .62, sin(y * 24 + x * 9 + n1(x, y, 0, 4) * 4) * .5 + .5) * step(.02, .2, x / H + .15) : 0, sc = (abs(sin(y * 26 + x * 26)) * abs(sin(y * 26 - x * 26)));
  part(hypot(x / h, z / w, y > .93 ? (y - .93) / .1 : y < -.62 ? (y + .62) / .06 : 0) < 1e-4 ? -w : (() => { const k = hypot(x / h, z / w, max(0, y - .9) / .1, max(0, -.62 - y) / .08), g = hypot(x / h / h, z / w / w, 1e-3); return k * (k - 1) / g * .8; })(),
    () => mixc(mixc(mixc(belly, side, step(-.8, -.1, x / H)), back, step(.05, .55, x / H)), INK, st * .75), 3);
  const u = -.62 - y, f = max(abs(z) - .035 + .012 * abs(sin(atan2(x, u + .05) * 22)), max(abs(x) - .05 - u * tail, u - .36 - .28 * min(1, abs(x) / .28)), -u - .1);
  part(f, back, 3, .04);
  part(max(abs(z) - .03, ell(x - H * .92, y + .02 + x * .4, 0, .20, .32, 1), -x), back, 3, .03);
  part(max(abs(z - .02) - .03, ell(x + H * .92, y + .1 - x * .4, 0, .15, .22, 1), x), side, 3, .03);
  part(max(abs(z - w - .02 + (y - .38) * .15) - .025, ell(x + .05, y - .28, 0, .10, .20, 1)), side, 3, .02);
  part(cone(x, y, z, .02, .72, .02, .02, .72, w * .96, .085, .085), hex(0xe9dfa0), 5, .01); part(cone(x, y, z, .02, .72, .02, .02, .72, w + .035, .05, .045), INK, 5);
  cut(max(cone(x, y, z, -.10, .80, 0, -.03, 1.02, 0, .012, .02) - .008, abs(z) - .3), hex(0x3a1a1a), 3);
};
def('mackerel', [.45, 1.32, .26], fish(.26, .18, hex(0x175a78), hex(0x9fc4cc), hex(0xf0ece0), 1, .75), 1500);
def('mullet', [.62, 1.32, .32], fish(.40, .23, hex(0xd6321e), hex(0xf27a4a), hex(0xffd2b0), 0, .8), 1500);
def('scallop', [1.02, 1, .5], (x, y, z) => { const a = atan2(x, y + .8), r = hypot(x, y + .8), l = cos(a * 19), R = 1.62 * pow(max(0, cos(a * .86)), .28) + .03 * l, dome = .42 * sqrt(max(0, 1 - ((r - .75) / .95) ** 2)) + .045 * l * min(1, r); part(max(abs(z - dome + .15) - .05, r - R, abs(a) - 1.02), () => mixc(mixc(hex(0xf6d3b4), hex(0xd9684a), step(.35, .65, sin(r * 11) * .5 + .5) * .75), hex(0x9c3a38), step(.5, .1, r)), 5); part(box(x, y + .82, z + .02, .38, .12, .08, .04), hex(0xe8a884), 5, .04); }, 1800);
def('whelk', [.72, 1.25, .72], (x, y, z) => {
  const pts = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * TAU * 5.2, s = pow(1 - t, 1.25), R = .40 * s; pts.push([sin(a) * R, -.55 + 1.65 * (1 - pow(1 - t, 1.6)) - (1 - t) * .1, cos(a) * R, .33 * s + .02]); }
  part(tube(x, y, z, pts) + .008 * sin(y * 50), () => mixc(hex(0xf3dcb8), hex(0xb4562c), step(.4, .7, sin(tube.t * 60 + x * 3) * .5 + .5) * .8), 5);
  part(cone(x, y, z, 0, -.5, 0, .05, -1.15, .08, .36, .08), hex(0xeec9a0), 5, .12);
}, 1800);
def('starfish', [1.05, 1.05, .4], (x, y, z) => { const [u, v] = petals(x, y, 5), t = clamp(v); part(ell(u, 0, z, .26 * (1 - t * .8) + .05, 1, .22 * (1 - t * .7) + .04) * .8 + max(0, v - 1) * .8 - .02 * max(0, sin(v * 26)) * step(.1, .0, abs(u)) - .03 * noise(x * 13 + 50, y * 13 + 50, 0), () => mixc(hex(0xe8562a), hex(0xf8b36a), step(.35, .7, noise(x * 13 + 50, y * 13 + 50, 0))), 0); }, 1600);
def('prawn', [.72, 1.1, .4], (x, y, z) => {
  const P = spline([[.35, 1.0, 0, .05], [.02, .72, 0, .22], [-.25, .3, 0, .30], [-.30, -.15, 0, .27], [-.08, -.55, 0, .2], [.28, -.78, 0, .13]], 24), d = tube(x, y, z, P), t = tube.t;
  part(d + .03 * pow(abs(sin(t * 26)), 6), () => mixc(hex(0xf58a5c), hex(0xffd6bc), pow(abs(sin(t * 26)), 2)), 3);
  for (let i = 0; i < 6; i++) { const y0 = .35 - i * .16; part(cone(x, y, z, -.05, y0, .08, .32 - i * .015, y0 - .16, .12, .04, .02), hex(0xf27a4c), 3, .03); }
  part(max(abs(z + .02) - .05, ell(x - .47, y + .86, 0, .24, .13, 1)), hex(0xe8552e), 3, .05); part(ball(x - .1, y - .82, z - .2, .07), INK, 5);
  part(tube(x, y, z, spline([[.3, .95, 0, .02], [.55, .7, .1, .016], [.62, .2, .1, .012]], 6)), hex(0xe8552e), 3);
}, 1500);
def('crab', [1.1, .85, .45], (x, y, z) => {
  const X = abs(x); part(ell(x, y, z, .62, .46, .28) - .02 * noise(x * 9 + 50, y * 9 + 50, 0), () => mixc(hex(0xd23a1c), hex(0xf28a4a), noise(x * 9 + 50, y * 9 + 50, 1)), 3);
  for (let i = 0; i < 3; i++) part(tube(X, y, z, [[.5, -.05 - i * .13, 0, .08], [.85, -.02 - i * .2, .16, .06], [1.03, -.32 - i * .2, 0, .02]]), hex(0xd8481e), 3, .03);
  part(tube(X, y, z, [[.45, .2, 0, .09], [.78, .38, .05, .1]]), hex(0xd23a1c), 3, .04); part(smax(ell(X - .78, y - .62, z - .05, .2, .27, .12), -cone(X, y, z, .74, .74, .05, .68, 1, .05, .03, .1), .03), hex(0xb82a14), 3, .03);
  part(cone(X, y, z, .16, .4, .1, .18, .54, .14, .04, .06), INK, 5);
}, 2000);
def('tentacle', [.75, 1.2, .45], (x, y, z) => {
  const P = spline([[.35, -1.1, 0, .30], [.18, -.5, 0, .26], [-.18, 0, 0, .20], [-.12, .5, 0, .15], [.26, .72, 0, .11], [.42, .42, 0, .075], [.18, .28, 0, .04]], 40), d = tube(x, y, z, P), t = tube.t; part(d, () => mixc(hex(0x9c2a5a), hex(0xe88aa0), step(.02, .2, z) * .9 + noise(x * 8 + 50, y * 8 + 50, z * 8 + 50) * .3), 3);
  for (let i = 0; i < 17; i++) { const p = P[round(i * 2.2)], s = i & 1 ? 1 : -1; part(torus(x - p[0] - s * p[3] * .42, y - p[1], z - p[3] * .92, p[3] * .26, p[3] * .13), hex(0xffd9cf), 3, .015); }
}, 2200);
def('oyster', [1, 1.05, .5], (x, y, z) => { const a = atan2(x, y), r = hypot(x, y), R = .86 + .07 * sin(a * 7) + .05 * sin(a * 13 + 1), b = .20 * sin(r * 14 + noise(x * 5 + 50, y * 5 + 50, 0) * 4) * .15; part(max(abs(z + .12 - .22 * r * r - b) - .06, r - R), () => mixc(hex(0xe9e6ee), hex(0x5a5648), step(.62, .85, r)), 5); part(ball(x, y + .02, z - .12, .26), hex(0xfff4ea), 5); }, 1500);
def('eyefish', [1, 1, .95], (x, y, z) => { part(ball(x, y, z, .88), hex(0xe8d46a), 5); part(ball(x, y, z - .42, .56), INK, 5, .01); part(torus(x, y, z - .28, .82, .11), hex(0xb8482a), 3, .06); }, 2200);

/* ── the birds ── */
const songbird = (back, wing, breast, cap) => (x, y, z) => {
  part(ell(x + .05 + .12 * y, y + .02, z, .37, .60, .34), () => mixc(back, breast, step(.0, -.2, x + .1 * y)), 4);
  part(ell(x - .02, y - .58, z, .27, .29, .26), () => mixc(cap, breast, step(.02, -.16, x)), 4, .18);
  part(cone(x, y, z, -.02, .82, 0, -.06, 1.08, 0, .085, .012), hex(0x3a2c1c), 5, .02);
  part(max(abs(z) - .06, box(x - .06 + y * .10, y + .86, 0, .12, .42, .1, .04)), wing, 4, .06);
  for (const s of [1, -1]) { const v = y + .15, q = max(ell(x - .10 + .1 * v, v, 0, .25 - .1 * step(-.1, -.7, v), .60, 1), abs(z * s - .31 + .30 * abs(v) ** 2.2 + .15 * x * x) - .05); part(q, () => mixc(wing, INK, pow(abs(sin(v * 15 + x * 9)), 8) * .6 + step(-.2, -.6, v) * .35), 4, .03); part(ball(x - .03, y - .66, z - s * .22, .062), INK, 5); part(torus(x - .03, y - .66, z - s * .215, .062, .018), CREAM, 4); }
};
def('robin', [.52, 1.32, .42], songbird(hex(0x6e5636), hex(0x5a4426), hex(0xd8501c), hex(0xc8481a)), 1600);
def('bluetit', [.52, 1.32, .42], songbird(hex(0x7a9a3c), hex(0x2c6cc0), hex(0xf4cf3a), hex(0x3a86dc)), 1600);
def('flamingo', [.75, 1.25, .45], (x, y, z) => { // head and neck, bill down: the nose
  part(tube(x, y, z, spline([[-.2, -1.2, 0, .20], [.12, -.6, 0, .17], [.12, .1, 0, .15], [-.1, .7, 0, .17], [-.02, .95, .1, .22]], 20)), hex(0xf2708c), 4); part(ell(x, y - .92, z - .16, .25, .24, .32), hex(0xf58aa0), 4, .1);
  part(tube(x, y, z, [[0, .86, .38, .15], [0, .62, .52, .12]]), hex(0xf6dcc8), 5, .05); part(tube(x, y, z, [[0, .60, .52, .125], [0, .32, .40, .04]]), INK, 5, .02);
  for (const s of [1, -1]) part(ball(x - s * .2, y - .98, z - .28, .05), hex(0xf5d020), 5);
}, 1300);
def('toucan', [.55, 1.2, .8], (x, y, z) => { // the bill is the nose, straight at you and down
  part(ell(x, y - .62, z + .15, .42, .46, .48), INK, 4);
  part(tube(x, y, z, spline([[0, .55, .28, .30], [0, .2, .50, .27], [0, -.35, .56, .20], [0, -.9, .30, .05]], 16)), () => mixc(mixc(hex(0xf6a81c), hex(0xe8431a), step(-.1, -.6, y)), INK, step(-.72, -.8, y)), 5, .04);
  for (const s of [1, -1]) { part(ell(x - s * .34, y - .72, z - .16, .1, .17, .17), hex(0x4ab8e8), 4, .02); part(ball(x - s * .41, y - .74, z - .2, .07), INK, 5); }
}, 1400);
def('feather', [.5, 1.3, .25], (x, y, z) => { const zz = z - .12 * y * y + .1, t = (y + .5) / 1.6, w = t > 0 && t < 1 ? .30 * pow(sin(PI * pow(t, .8)), .6) * (1 - .06 * sin(y * 60 - abs(x) * 40)) : 0; part(max(abs(zz + abs(x) * .3) - .02, abs(x) - w), () => mixc(mixc(hex(0x2a7a6a), hex(0x2440a8), step(.3, .9, t)), GOLD, pow(abs(sin(y * 9)), 10) * .7), 4); part(cone(x, y, zz, 0, -1.25, 0, 0, 1.0, 0, .035, .012), CREAM, 5); }, 900);
def('egg', [.8, 1, .8], (x, y, z) => { part(ell(x, y, z, .74 - .12 * y, .96, .74 - .12 * y), () => mixc(hex(0x8fd0c8), hex(0x5a3a22), step(.68, .74, n1(x, y, z, 6.5)) * .9), 1); }, 700);
def('nest', [1.1, 1.1, .6], (x, y, z) => { const r = hypot(x, y), a = atan2(x, y); let d = 1e9; for (let i = 0; i < 7; i++) d = min(d, hypot(r - .72 - .10 * sin(a * (2 + i % 3) + i * 2.1), z + .05 - .16 * cos(a * (3 - i % 2) + i * 1.3)) - .085); part(d, () => mixc(hex(0x8a6232), hex(0xc49a58), noise(a * 30 + 99, r * 14, z * 20 + 50)), 0, .02); part(ell(x, y, z + .32, .7, .7, .2), hex(0x4a3218), 0, .05); for (let i = 0; i < 3; i++) { const b = i * 2.1; part(ell(x - sin(b) * .26, y - cos(b) * .26, z - .02, .22, .27, .22), hex(0x8fd0c8), 1); } }, 2200);
def('eyeowl', [1.15, 1.15, .95], (x, y, z) => { part(ball(x, y, z, .84), hex(0xf08a10), 5); part(ball(x, y, z - .40, .54), INK, 5, .01); const r = hypot(x, y), a = atan2(x, y); part(max(abs(z - .22 + .25 * r) - .05 - .02 * sin(a * 30), abs(r - .96) - .17), () => mixc(CREAM, hex(0x5a3c1e), step(.4, .6, sin(a * 15) * .5 + .5)), 4, .03); }, 2000);

/* ── the flower beds ── */
def('rose', [1.02, 1.02, .8], (x, y, z) => {
  const r = hypot(x, y) + 1e-6, a = atan2(x, y), lift = z + .45, flare = 1 + .42 * step(.2, .95, lift) , q = r / flare, b = .145, k = round((q - .05) / b - a / TAU), R = .05 + b * (k + a / TAU);
  const turnN = k + a / TAU, top = .52 - .055 * turnN - .07 * (1 + cos(a * 3 + k * 2.4)) - (turnN > 5.2 ? 9 : 0);
  part(max(abs(q - R) * .8 - .034, z - top, -.5 - z, turnN < -.2 ? 1 : -9), () => mixc(hex(0xb01030), hex(0xf0476a), step(.1, .55, z) * .8 + turnN * .06), 2);
  part(ell(x, y, z + .55, .72, .72, .35), hex(0x9c0f2c), 2, .06);
}, 2600);
def('tulip', [.72, 1.2, .72], (x, y, z) => { for (let k = 0; k < 2; k++) { const [u, v] = petals(x, z, 3, k * PI / 3), t = clamp((y + .35) / 1.35), R = .50 * pow(sin(PI * (.10 + t * .74)), .6) * (1 - k * .12), w = .52 * pow(sin(PI * clamp(.08 + t * .92)), .75); part(max(abs(hypot(u * .9, v) - R) - .035, abs(u) - w, abs(y - .32) - .7, -v), () => mixc(hex(0xf4b81e), hex(0xe0281e), step(.0, .22, abs(u)) * .3 + step(.9, .2, t) * .75), 9, .02); } part(cone(x, y, z, 0, -.35, 0, .05, -1.15, 0, .12, .07), GREEN, 0, .1); }, 1500);
def('daisy', [1.05, 1.05, .35], (x, y, z) => { for (let k = 0; k < 2; k++) { const [u, v, i] = petals(x, y, 13, k * .24); part(max(abs(z - .10 + .22 * (v - .4) ** 2 - .25 * u * u * 4 + k * .08) - .026, ell(u, v - .62, 0, .145, .40, 1)), () => mixc(CREAM, hex(0xffffff), v), 9); } part(ell(x, y, z - .08, .27, .27, .16) - .02 * n1(x, y, z, 16), () => mixc(hex(0xf6b81a), hex(0xc87810), step(.12, .26, hypot(x, y))), 0); }, 1800);
def('pansy', [1.02, 1.02, .3], (x, y, z) => { const P = [[0, -.42, .62, .50, .0, 0], [-.45, .02, .46, .42, .05, 1], [.45, .02, .46, .42, .05, 1], [-.30, .48, .48, .48, -.05, 2], [.30, .48, .48, .48, -.08, 2]]; for (const [cx, cy, a, b, h, c] of P) { const e = hypot((x - cx) / a, (y - cy) / b); part(max(abs(z - h - .05 * cos(hypot(x, y) * 7)) - .03, (e - 1 + .04 * sin(atan2(x - cx, y - cy) * 9)) * min(a, b)), () => mixc(mixc([hex(0xf6c81e), hex(0xb48ae8), hex(0x4a1e9a)][c], hex(0x1a0830), step(.62, .30, hypot(x, y)) * (c < 2 ? 1 : .3) * step(.3, .6, sin(atan2(x, y) * 17) * .5 + .6)), hex(0xffffff), 0), 9); } part(ball(x, y, z - .08, .09), hex(0xf6b81a), 0, .02); }, 1600);
def('lily', [.95, 1.25, .95], (x, y, z) => { const t = clamp((y + 1.1) / 2), R = .12 + .75 * pow(t, 2.6), [u, v] = petals(x, z, 6); part(max(abs(hypot(x, z) - R) * (1 - .4 * t) - .03, y - .95 + .5 * abs(u) + .0, -y - 1.1, abs(u) - .11 - R * .42 * (1 - pow(t, 6) * .5)), () => mixc(mixc(hex(0xfdf4ee), hex(0xe85c94), step(.13, .0, abs(u)) * .7), GREEN, step(.3, .0, t) * .7), 9); for (let i = 0; i < 5; i++) { const a = i * 1.257; part(cone(x, y, z, 0, 0, 0, sin(a) * .22, .75, cos(a) * .22, .02, .02), hex(0xd8e0a0), 0); part(ell(x - sin(a) * .22, y - .77, z - cos(a) * .22, .04, .09, .04), hex(0x8a3a10), 0); } }, 1800);
def('eyedaisy', [1.12, 1.12, .8], (x, y, z) => { for (let k = 0; k < 2; k++) { const [u, v] = petals(x, y, 15, k * .21); part(max(abs(z - .15 + .30 * (v - .5) ** 2 + k * .08) - .03, ell(u, v - .72, 0, .15, .38, 1)), hex(0xfffaf0), 9); } part(ell(x, y, z - .10, .52, .52, .48), hex(0x140a10), 5); part(torus(x, y, z - .20, .50, .07), hex(0xe8920e), 0, .03); }, 2400);

/* ── afternoon tea ── */
const cupwall = lathe([[0, -.60], [.36, -.60], [.36, -.52], [.30, -.48], [.56, -.22], [.76, .18], [.86, .52], [.80, .53], [.70, .20], [.50, -.16], [.2, -.38], [0, -.40]]);
const CHINA = hex(0xf7f5ee), BLUE = hex(0x1c3f9c);
def('teacup', [1.3, .75, .95], (x, y, z) => { const X = x + .22; part(cupwall(X, y, z) - .015, CHINA, 10); part(torus(X - .92, y - .08, z, .27, .06), CHINA, 5, .06); part(max(hypot(X, z) - .74, abs(y - .28) - .03), hex(0x7a3410), 5); }, 1800);
def('eyecup', [1.2, 1.1, .75], (x, y, z) => { // straight down into a cup of black coffee
  part(cupwall(x, z - .35, y) - .02, CHINA, 10); part(torus(x - .92, z - .3, y, .22, .06), CHINA, 5, .05); part(max(hypot(x, y) - .76, abs(z - .60) - .06), () => hypot(x, y) > .62 ? hex(0x8a4a1c) : hex(0x120604), 5); }, 1700);
def('teapot', [1.28, .95, .85], (x, y, z) => { part(ell(x, y + .08, z, .72, .60, .72), CHINA, 10); part(tube(x, y, z, spline([[.5, -.25, 0, .18], [.85, -.02, 0, .12], [1.0, .34, 0, .08], [1.18, .48, 0, .075]], 12)), CHINA, 5, .1); part(torus(x + .82, y - .02, z, .32, .07), CHINA, 5, .06); part(ell(x, y - .46, z, .36, .13, .36), BLUE, 5, .04); part(ball(x, y - .68, z, .12), BLUE, 5, .05); part(max(hypot(x, z) - .4, abs(y + .66) - .06), CHINA, 5, .05); }, 2200);
def('spout', [.75, 1.25, .8], (x, y, z) => { // a teapot hung by the handle, so the spout is a nose
  part(ell(x, y - .45, z + .28, .55, .72, .42), CHINA, 10); part(tube(x, y, z, spline([[0, .55, 0, .26], [0, .0, .28, .25], [0, -.55, .46, .20], [0, -.95, .58, .17]], 14)), () => mixc(CHINA, BLUE, step(-.8, -.86, y) * .9), 5, .16); cut(cone(x, y, z, 0, -.9, .60, 0, -1.3, .74, .10, .12), hex(0x2a1c18), 5); }, 1300);
def('plate', [1.02, 1.02, .2], (x, y, z) => { const r = hypot(x, y); part(max(abs(z + .05 - .16 * step(.6, .95, r)) - .035, r - .98) - .01, CHINA, 10); }, 1300);
def('spoon', [.35, 1.35, .28], (x, y, z) => { part(max(ell(x, y - .85, z + .08, .30, .45, .22), -ell(x, y - .85, z - .06, .25, .39, .20)), hex(0xd8d2c4), 6); part(tube(x, y, z, spline([[0, .5, -.05, .05], [0, -.2, .02, .045], [0, -1.15, -.06, .06]], 8)), hex(0xd8d2c4), 6, .08); part(ell(x, y + 1.18, z + .05, .13, .17, .06), hex(0xd8d2c4), 6, .05); }, 900);
def('battenberg', [.85, .85, .6], (x, y, z) => { part(box(x, y, z, .74, .74, .46, .05), () => max(abs(x), abs(y)) > .64 ? hex(0xf4d060) : abs(x) < .025 || abs(y) < .025 ? hex(0xf0b040) : x * y > 0 ? hex(0xf08aa4) : hex(0xf8dc82), 0); }, 1500);
def('bun', [1, .72, 1], (x, y, z) => { part(ell(x, y, z, .92, .56, .92), () => mixc(hex(0xc87a30), hex(0xf0c888), step(.1, -.35, y)), 0); const r = hypot(x, z), a = atan2(x, z); part(max(ell(x, y - .05, z, .90, .60, .90), -(y - .12 - .10 * sin(a * 5) - .06 * sin(a * 9 + 1))) - .02, hex(0xf8a0be), 5, .02); part(ball(x, y - .70, z, .17), hex(0xc8141e), 5, .02); }, 1300);
def('sugar', [.7, .7, .7], (x, y, z) => { part(box(x, y, z, .58, .58, .58, .05) - .03 * n1(x, y, z, 14), hex(0xfdfaf4), 0); }, 700);

/* ── somebody ate a light bulb ── */
def('bulb', [.8, 1.25, .8], (x, y, z) => { part(lathe([[0, 1.05], [.4, .96], [.68, .62], [.70, .30], [.5, -.12], [.30, -.42], [.28, -.6], [0, -.6]])(x, y, z) - .02, hex(0xffe2a0), 7); part(cone(x, y, z, 0, -.55, 0, 0, -1.0, 0, .30, .27) - .03 * sin(y * 34), hex(0xc89a4a), 6); part(ball(x, y + 1.12, z, .13), hex(0x3a3028), 6); }, 1000);
def('candle', [.45, 1.3, .45], (x, y, z) => { const a = atan2(x, z); part(max(hypot(x, z) - .30 - .04 * max(0, sin(a * 3 + 1)) * step(-.4, .3, y), abs(y + .45) - .75), hex(0xf6ead0), 8, .03); part(ell(x - .03 * sin(y * 7), y - .78, z, .17 * (1 - step(.7, 1.25, y) * .75), .46, .17 * (1 - step(.7, 1.25, y) * .75)), hex(0xffb040), 7); part(cone(x, y, z, 0, .28, 0, 0, .5, 0, .03, .03), INK, 0); }, 800);
def('valve', [.6, 1.2, .6], (x, y, z) => { part(lathe([[0, 1.1], [.12, 1.0], [.16, .86], [.42, .68], [.46, .4], [.46, -.45], [.40, -.55], [0, -.55]])(x, y, z) - .02, hex(0xff7a30), 7); part(max(hypot(x, z) - .5, abs(y + .72) - .2), hex(0x2a2224), 5, .02); for (let i = 0; i < 6; i++) part(cone(x, y, z, sin(i * 1.05) * .3, -.9, cos(i * 1.05) * .3, sin(i * 1.05) * .3, -1.18, cos(i * 1.05) * .3, .04, .04), hex(0xd0c8b8), 6); }, 1000);
def('plug', [.8, 1.1, .5], (x, y, z) => { part(smax(box(x, y - .1, z, .62, .55, .3, .16), -(y + .15 + .5 - abs(x) * .3), .1), hex(0xf6f2ea), 5); part(cone(x, y, z, 0, -.4, 0, .05, -1.05, 0, .16, .1), hex(0xf6f2ea), 5, .08); for (const [a, b, h] of [[0, .16, .9], [-.34, 0, .75], [.34, 0, .75]]) part(box(x - a, y - .8, z - b * .3, a ? .11 : .05, h * .38, .05, .02), hex(0xc89a4a), 6); }, 900);
def('eyelamp', [1.05, 1.05, .9], (x, y, z) => { part(ell(x, y, z, .86, .86, .74), hex(0xfff2cc), 7); part(ball(x, y, z - .40, .44), INK, 5); part(torus(x, y, z - .15, .86, .13), hex(0xc89a4a), 6, .02); }, 1800);

/* ── sweets ── */
def('humbug', [.85, 1.05, .75], (x, y, z) => { const t = y * .9; const [X, Z] = turn(x, z, t); part(pow(pow(abs(X / .72), 3) + pow(abs(y / .92), 3) + pow(abs(Z / .58), 3), 1 / 3) * .6 - .6, () => sin(atan2(X, Z) * 6) > 0 ? hex(0x1a0f0c) : hex(0xf8e8c0), 5); }, 1800);
def('lollipop', [.85, 1.3, .3], (x, y, z) => { const Y = y - .45, r = hypot(x, Y), a = atan2(x, Y); part(max(hypot(max(0, r - .62), z) - .16, 0) + min(max(r - .78, abs(z) - .16), 0) - .02 * sin(r * 30 - a * 3), () => [hex(0xf0286a), hex(0xfff2e6), hex(0x28b8d8), hex(0xfff2e6), hex(0xf8c81e), hex(0xfff2e6)][((floor((r * 4.8 - a / TAU * 2) * 3) % 6) + 6) % 6], 5); part(cone(x, y, z, 0, -.2, 0, 0, -1.25, 0, .055, .055), hex(0xffffff), 0); }, 2400);
def('allsort', [.8, .8, .8], (x, y, z) => { part(box(x, y, z, .66, .66, .66, .08), () => [hex(0xf46a9a), hex(0x140e12), hex(0xffffff), hex(0x140e12), hex(0xf8c81e)][clamp(floor((y + .66) / .264), 0, 4)], 0); }, 1300);
def('doughnut', [1.02, 1.02, .5], (x, y, z) => { const a = atan2(x, y), r = hypot(x, y); part(torus(x, y, z, .58, .38), hex(0xd89a50), 0); part(max(torus(x, y, z, .58, .405), -(z - .04 - .06 * sin(a * 5) - .04 * sin(a * 11 + 2))) - .012, hex(0xf070b0), 5, .01); for (let i = 0; i < 26; i++) { const b = i * 2.4, R = .58 + .22 * sin(i * 5.1), c = i * 1.7, X = x - sin(b) * R, Y = y - cos(b) * R, Z = z - sqrt(max(0, .165 - (R - .58) ** 2)) ; part(cone(X, Y, Z, -sin(c) * .06, -cos(c) * .06, .0, sin(c) * .06, cos(c) * .06, 0, .026, .026), [hex(0xffffff), hex(0x30c8e8), hex(0xf8d020), hex(0x60d050)][i & 3], 5); } }, 2400);
def('jellybaby', [.75, 1.1, .5], (x, y, z) => { const c = hex(0xf04a28), X = abs(x); part(ell(x, y - .60, z, .42, .40, .34), c, 8); part(ell(x, y + .05, z, .44, .48, .32), c, 8, .12); part(cone(X, y, z, .36, .18, .1, .30, -.08, .26, .14, .13), c, 8, .06); part(cone(X, y, z, .2, -.4, 0, .26, -.82, .04, .19, .20), c, 8, .1); for (const s of [.15]) cut(ball(X - s, y - .68, z - .33, .05), hex(0xa02010), 8, .02); cut(torus(x, y - .56, z - .33, .13, .02) + (y > .56 ? 1 : 0), hex(0xa02010), 8, .02); }, 1500);
def('cone', [.7, 1.3, .8], (x, y, z) => { // an ice cream, dropped: the nose
  const [a, b] = turn(y, z, .25); part(cone(x, y, z, 0, -1.0, .30, 0, .25, .12, .05, .42) + .02 * max(sin((x + y) * 16), sin((x - y) * 16)), hex(0xe0a050), 0); part(ell(x, y - .52, z - .05, .54, .52, .52) - .05 * n1(x, y, z, 5), hex(0xf8a8c0), 8, .04); part(ell(x, y - .95, z + .02, .36, .30, .36), hex(0xfff4dc), 8, .06); }, 1300);
def('cane', [.65, 1.25, .25], (x, y, z) => { const P = spline([[.3, -1.15, 0, .15], [.3, -.4, 0, .15], [.3, .4, 0, .15], [.12, .85, 0, .15], [-.22, .85, 0, .15], [-.38, .45, 0, .15]], 40); part(tube(x, y, z, P), () => sin(tube.t * 74 + atan2(z, x - .3) * 1) > -.1 ? hex(0xe0141e) : hex(0xfffaf4), 5); }, 1900);
def('eyegob', [1, 1, 1], (x, y, z) => { const r = acos_(z / hypot(x, y, z)); part(ball(x, y, z, .92), () => r < .46 ? INK : r < .62 ? hex(0x28b8d8) : r < .80 ? hex(0xf0286a) : r < .92 ? hex(0xf8c81e) : hex(0xfffaf4), 5); }, 2600);
function acos_(v) { return Math.acos(clamp(v, -1, 1)); }

/* ── the clockmaker's ── */
const BRASS = hex(0xd8a040), STEEL = hex(0xc4c8d0);
const gear = (n, R) => (x, y, z) => { const r = hypot(x, y), a = atan2(x, y), tooth = clamp(sin(a * n) * 3, -1, 1); part(max(abs(z) - .10, r - R - .08 * tooth), BRASS, 6); cut(max(abs(z) - .2, -(min(abs(r - R * .52) * -1 + R * .25, abs(sin(a * 2.5)) * r - .10))), BRASS, 6, .02); part(max(abs(z) - .16, r - .20), BRASS, 6); cut(max(r - .08, abs(z) - .3), INK, 6); };
def('cog', [1.02, 1.02, .25], gear(18, .9), 2200);
def('watch', [.9, 1.2, .35], (x, y, z) => { const Y = y + .22; part(ell(x, Y, z + .04, .86, .86, .24), BRASS, 6); part(max(hypot(x, Y) - .74, abs(z - .17) - .06), CREAM, 11); part(torus(x, Y, z - .18, .76, .06), BRASS, 6); part(max(hypot(x, z) - .11, abs(y - .72) - .10), BRASS, 6, .04); part(torus(x, y - .95, z, .17, .04), BRASS, 6); }, 1800);
def('key', [.5, 1.25, .2], (x, y, z) => { part(torus(x, y - .78, z, .28, .08), BRASS, 6); part(torus(abs(x) - .20, y - .52, z, .13, .055), BRASS, 6, .02); part(cone(x, y, z, 0, .5, 0, 0, -1.15, 0, .08, .08), BRASS, 6, .04); for (const [a, w] of [[-1.0, .30], [-.76, .22]]) part(box(x - w / 2 - .04, y - a, z, w / 2 + .04, .08, .045, .01), BRASS, 6); part(torus(x, z, y - .4, .1, .035), BRASS, 6, .02); }, 1400);
def('spring', [.5, 1.2, .5], (x, y, z) => { const P = Array.from({ length: 150 }, (_, i) => { const t = i / 149; return [sin(t * TAU * 7) * .34, -1.08 + t * 2.16, cos(t * TAU * 7) * .34, .062]; }); part(tube(x, y, z, P), STEEL, 6); }, 2400);
def('bell', [.9, 1.1, .9], (x, y, z) => { part(lathe([[0, .72], [.24, .70], [.42, .5], [.50, .0], [.60, -.38], [.82, -.66], [.76, -.72], [.52, -.42], [.4, .0], [.3, .42], [0, .6]])(x, y, z) - .015, BRASS, 6); part(ball(x, y + .72, z, .17), BRASS, 6); part(torus(x, y - .86, z, .15, .05), BRASS, 6, .03); }, 1500);
def('eyeclock', [1, 1, .7], (x, y, z) => { const r = hypot(x, y); part(ell(x, y, z, .92, .92, .45), BRASS, 6); part(max(r - .78, abs(z - .38) - .08), CREAM, 11); part(ell(x, y, z - .40, .42, .42, .24), INK, 5); part(torus(x, y, z - .38, .84, .09), BRASS, 6); }, 2000);

/* ── parts of other people ── */
const SKIN = hex(0xe8a586), LIP = hex(0xc8303e);
def('eyeball', [1, 1, 1.05], (x, y, z) => { part(ball(x, y, z, .92), hex(0xfbf4ea), 12); part(ell(x, y, z - .50, .52, .52, .48), hex(0xfbf4ea), 12, .03); }, 2400);
def('mouth', [1.05, .62, .5], (x, y, z) => { const t = clamp(1 - (x / .98) ** 2), q = sqrt(t); part(ell(x, y, z, .95, .42, .16), LIP, 5); const bow = .10 * exp(-((x / .16) ** 2)); part(hypot(max(0, abs(x) - .95), y - .19 * q + bow * .6, z - .12 * t) - .16 * q * (1 + .1 * sin(x * 40) * .2) - .015, LIP, 5, .05); part(hypot(max(0, abs(x) - .95), y + .22 * q, z - .14 * t) - .20 * q - .015, LIP, 5, .05); part(box(x, y - .02, z - .12 * t, .62, .09, .06, .03) + (abs(sin(x * 14)) < .1 ? .01 : 0), hex(0xfffaf0), 5); }, 1600);
def('ear', [.75, 1.05, .45], (x, y, z) => { const Y = y - .05; part(ell(x, y, z + .1, .50, .80, .18), SKIN, 8); part(tube(x, y, z, spline([[-.28, -.02, .10, .06], [-.02, .22, .16, .07], [-.30, .55, .16, .09], [.0, .86, .16, .11], [.40, .66, .16, .11], [.50, .15, .16, .10], [.30, -.42, .14, .10], [.0, -.78, .1, .19], [-.18, -.62, .06, .12]], 40)), SKIN, 8, .10); part(tube(x, y, z, spline([[.12, .52, .1, .06], [.24, .1, .13, .07], [.04, -.28, .12, .07], [-.2, -.25, .1, .06]], 14)), SKIN, 8, .10); cut(ell(x + .06, y - .02, z - .15, .16, .22, .22), hex(0x9c4a3a), 8, .12); }, 1700);
def('nose', [.8, 1.1, .85], (x, y, z) => { part(tube(x, y, z, spline([[0, 1.0, -.25, .14], [0, .4, .0, .20], [0, -.2, .28, .27], [0, -.42, .36, .32]], 12)), SKIN, 8); part(ell(abs(x) - .36, y + .52, z - .06, .25, .24, .28), SKIN, 8, .18); part(ell(x, y, z + .45, .52, .95, .28), SKIN, 8, .35); cut(ell(abs(x) - .22, y + .78, z - .14, .11, .16, .16), hex(0x5a2018), 8, .06); }, 1400);
def('finger', [.42, 1.2, .42], (x, y, z) => { part(tube(x, y, z, spline([[0, -1.1, 0, .30], [.02, -.3, .04, .27], [-.01, .15, 0, .29], [0, .75, 0, .25], [0, .85, .02, .24]], 16)), SKIN, 8); part(max(ell(x, y - .78, z - .08, .19, .28, .185), -(z - .1)), hex(0xc8203a), 5, .02); }, 900);

/* ── you ── */
const poly = (P, h) => (x, y, z) => { let d = 1e9, s = 1; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, ay] = P[i], [bx, by] = P[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)); d = min(d, hypot(wx - ex * t, wy - ey * t)); const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx; if (c1 && c2 && c3 || !c1 && !c2 && !c3) s = -s; } d *= s; const a = d, b = abs(z) - h; return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)); };
const arrow = poly([[-.55, 1.05], [-.55, -.62], [-.18, -.28], [.08, -.92], [.36, -.80], [.10, -.18], [.60, -.18]], .10);
def('pointer', [.85, 1.25, .35], (x, y, z) => { part(arrow(x, y, z) - .10, hex(0x08080c), 5); part(max(arrow(x, y, 0) + .015, abs(z) - .24) - .01, hex(0xffffff), 5); }, 900);
def('ibeam', [.5, 1.2, .25], (x, y, z) => { const d = min(box(x, y, z, .07, .95, .1, .02), box(abs(x) - .17, abs(y) - 1.0, z, .15, .07, .1, .02)); part(d - .07, hex(0x08080c), 5); part(max(d, abs(z) - .22), hex(0xffffff), 5); part(box(x, y, z, .07, .95, .19, .02), hex(0xffffff), 5); part(box(abs(x) - .17, abs(y) - 1.0, z, .15, .07, .19, .02), hex(0xffffff), 5); }, 700);
def('hourglass', [.75, 1.1, .75], (x, y, z) => { const r = hypot(x, z), R = .10 + .52 * pow(abs(y) / .8, 1.1); part(max(abs(y) - .82, r - min(R, .56)), () => (y < 0 ? y < -.35 : y < .45) ? hex(0xf0c060) : hex(0xcfe8f0), 8); part(max(abs(abs(y) - .92) - .10, r - .68), hex(0x18181e), 5, .02); for (let i = 0; i < 3; i++) part(cone(x, y, z, sin(i * 2.1) * .58, -.9, cos(i * 2.1) * .58, sin(i * 2.1) * .58, .9, cos(i * 2.1) * .58, .05, .05), hex(0x18181e), 5); }, 1300);
def('eyewait', [1, 1, .8], (x, y, z) => { const a = atan2(x, y), r = hypot(x, y); part(ell(x, y, z, .94, .94, .55), () => { const k = (((a / TAU + 1 + r * .22) * 6) % 6), P = [hex(0xf03a3a), hex(0xf8a020), hex(0xf0e030), hex(0x40c050), hex(0x3080f0), hex(0x9040d0)], i = floor(k); return mixc(P[i], P[(i + 1) % 6], step(.7, 1, k - i)); }, 5); part(ell(x, y, z - .38, .40, .40, .26), INK, 5); }, 2400);
