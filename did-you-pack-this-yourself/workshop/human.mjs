// A person, 172 cm tall, one unit is 10 cm. y up, facing +z, their left is +x. Standing with the arms 22 degrees out.
import { V, M, D, Model, mix, clamp, smooth, TAU, tube, curve, ball, blob, nets, xf, invert, join, lathe, ring, box, extrude, circle, rng } from './mesh.mjs';

export const MAT = {
  flesh: { z: 0, s: .15, t: .02 }, air: { z: 0, s: .11 }, bone: { z: .92, s: .42, t: .085 }, spongy: { z: .85, s: .26, t: .07 }, thin: { z: .9, s: .5, t: .06 }, tooth: { z: 1.15, s: 1.6, t: .12 }, cart: { z: .3, s: .25, t: .02 }, heart: { z: 3, s: .62, t: .1 },
};

// ---------- joints
const A = 22 * Math.PI / 180, sA = Math.sin(A), cA = Math.cos(A);
const SH = [1.74, 13.72, -.12], UP = 3.05, LO = 2.5, arm = (y, x = 0, z = 0) => [SH[0] + sA * y + cA * x, SH[1] - cA * y + sA * x, SH[2] + z];
export const JOINTS = [ // name, parent, position
  ['pelvis', -1, [0, 9.3, 0]], ['lumbar', 0, [0, 9.9, -.05]], ['chest', 1, [0, 11.3, -.25]], ['neck', 2, [0, 14.1, -.1]], ['head', 3, [0, 15.45, .02]], ['jaw', 4, [0, 15.6, .12]],
  ['clavL', 2, [.2, 13.85, .45]], ['armL', 6, SH], ['foreL', 7, arm(UP)], ['handL', 8, arm(UP + LO)], ['fingL', 9, arm(UP + LO + .98)], ['tipsL', 10, arm(UP + LO + 1.42)],
  ['thighL', 0, [.88, 9.0, .1]], ['shinL', 12, [.86, 4.85, .08]], ['footL', 13, [.86, .82, -.12]],
  ['clavR', 2, [-.2, 13.85, .45]], ['armR', 15, SH], ['foreR', 16, arm(UP)], ['handR', 17, arm(UP + LO)], ['fingR', 18, arm(UP + LO + .98)], ['tipsR', 19, arm(UP + LO + 1.42)],
  ['thighR', 0, [-.88, 9.0, .1]], ['shinR', 21, [-.86, 4.85, .08]], ['footR', 22, [-.86, .82, -.12]], ['heart', 2, [.25, 12.55, .3]],
].map(([n, p, q]) => ({ name: n, parent: p, at: /^(arm|fore|hand|fing|tips)R/.test(n) ? [-q[0], q[1], q[2]] : q }));
const J = Object.fromEntries(JOINTS.map((j, i) => [j.name, i]));

export function person(lod = 2) { // 2 close up, 1 across the room, 0 one of two hundred
  const hq = lod === 2;
  const m = new Model('person' + lod), c = [4.8, 2.9, 1][lod], seg = n => hq ? n : Math.max(3, Math.ceil(n * (lod ? .45 : .26)));
  const both = (p, mat, joint) => { m.add(p, mat, null, J[joint + 'L']); m.add(p, mat, M.s(-1, 1, 1), J[joint + 'R']); };

  // ----- skull, about the point where it sits on the spine
  const H = M.t(0, 15.45, .02), k = .16;
  const vault = D.smin(.25, D.ell([0, .74, -.1], [.7, .66, .9]), D.ell([0, .62, -.42], [.62, .55, .58]), D.ell([0, .72, .42], [.56, .55, .44]));
  const orbit = D.ell([.335, .36, .86], [.215, .185, .42], M.chain(M.ry(.32), M.rx(-.08))), nose = D.smin(.08, D.ell([.06, .0, .98], [.085, .1, .3]), D.ell([-.06, .0, .98], [.085, .1, .3]), D.ell([0, .17, .98], [.06, .17, .26]));
  const face = D.mirror(D.smin(k, vault,
    D.cap([.12, .56, .86], [.44, .56, .72], .1, .1), D.ell([0, .5, .86], [.14, .12, .12]), D.cap([0, .42, .93], [0, .2, 1.03], .06, .045),   // brow, nasal bones
    D.cap([.51, .5, .66], [.52, .22, .62], .06, .08), D.cap([.52, .18, .62], [.3, .08, .82], .1, .12),                                          // cheek
    D.ell([0, -.14, .72], [.34, .24, .3]), D.ell([.2, .1, .76], [.17, .24, .2]), D.ell([0, .08, .3], [.4, .16, .5]),                              // upper jaw, base
    D.cap([.5, .02, -.12], [.47, -.2, -.06], .13, .07), D.ell([0, .08, -.36], [.44, .13, .36])));                                               // mastoid, occiput
  const arch = D.cap([.55, .18, .55], [.64, .18, .3], .05, .04), arch2 = D.cap([.64, .18, .3], [.6, .16, 0], .04, .06);
  const skull = D.smin(.07, D.sub(.05, face, D.mirror(orbit), nose, D.ell([0, -.18, .42], [.22, .14, .3]), D.cap([0, -.2, -.12], [0, .2, -.12], .14)), D.mirror(D.min(arch, arch2)));
  m.add(nets(skull, [-.86, -.42, -1.14], [.86, 1.5, 1.2], .042 * c), { z: .92, s: .3, t: .07 }, H, J.head);
  m.add(invert(nets(p => vault(p) + .075, [-.8, .0, -1.1], [.8, 1.4, .95], .07 * c)), { z: .92, s: .3, t: .02 }, H, J.head);
  m.add(invert(ball(.12, .1, .13, hq ? 12 : 8)), { z: .92, s: .3 }, M.chain(H, M.t(0, .22, .42)), J.head);                                      // sinus
  // teeth on two arches
  const teeth = (y, dir, joint) => { for (let i = 0; i < 16; i++) { const u = (i + .5) / 16 * 2 - 1, a = u * 1.42, x = Math.sin(a) * .3, z = .52 + Math.cos(a) * .46 - .0, mol = Math.abs(u) > .55, w = mol ? .052 : .034, h = mol ? .075 : .1; if (!hq && i % (lod ? 2 : 4) !== (lod ? 0 : 1)) continue; const s = [3.6, 1.9, 1][lod]; m.add(blob((p, v) => { const t = v * Math.PI, r = Math.sin(t) ** .6; return [Math.cos(p * TAU) * r * w * s, Math.cos(t) * h * (Math.cos(t) * dir > 0 ? 1.25 : .85), Math.sin(p * TAU) * r * (mol ? .06 : .035)]; }, hq ? 8 : 5, hq ? 7 : 4), MAT.tooth, M.chain(H, M.t(x, y, z), M.ry(a)), joint); } };
  teeth(-.33, 1, J.head); teeth(-.49, -1, J.jaw);
  const jaw = D.mirror(D.smin(.12, D.path(curve([[.52, .1, .1], [.5, -.1, .06], [.47, -.46, .14], [.4, -.6, .4], [.26, -.67, .74], [0, -.7, .92]], 14), t => t < .25 ? .075 : mix(.1, .125, t)), D.cap([.5, .02, .3], [.46, -.38, .3], .05, .1), D.path(curve([[.38, -.52, .42], [.26, -.53, .8], [0, -.55, .93]], 6), .085)));
  m.add(nets(jaw, [-.7, -.95, -.1], [.7, .28, 1.16], .045 * c), MAT.bone, H, J.jaw);

  // ----- spine
  const S = curve([[0, 15.32, .0], [0, 14.85, .14], [0, 14.25, 0], [0, 13.9, -.14], [0, 12.7, -.5], [0, 11.5, -.36], [0, 10.55, -.02], [0, 9.72, -.02]], 200), Sat = y => { let b = S[0]; for (const p of S) if (Math.abs(p[1] - y) < Math.abs(b[1] - y)) b = p; return b; };
  const ys = []; { let y = 15.3; const h = [...Array(7).fill(.185), ...Array.from({ length: 12 }, (_, i) => mix(.205, .27, i / 11)), ...Array.from({ length: 5 }, (_, i) => mix(.325, .345, i / 4))], tot = h.reduce((a, b) => a + b); for (const q of h) { const s = q * (15.36 - 9.62) / tot; ys.push([y - s / 2, s]); y -= s; } }
  ys.forEach(([y, h], i) => {
    const cv = i < 7, lum = i >= 19, w = cv ? .19 : lum ? mix(.26, .29, (i - 19) / 4) : mix(.16, .25, (i - 7) / 11), dp = w * (cv ? .72 : lum ? .74 : .95), p = Sat(y), a = Sat(y + .1), b = Sat(y - .1), T = M.look([p[0], p[1], p[2]], V.add(p, V.sub(a, b)), [0, 0, 1]);
    const wt = y > 14.1 ? [J.chest, J.neck, smooth(14, 14.6, y)] : y > 11.3 ? [J.lumbar, J.chest, smooth(11, 11.9, y)] : [J.pelvis, J.lumbar, smooth(9.7, 10.5, y)], jt = y > 14.75 ? [J.neck, J.head, smooth(14.75, 15.4, y)] : wt, hh = h * .39;
    m.add(xf(lathe([[0, -hh], [w * .9, -hh], [w, -hh * .8], [w * .86, 0], [w, hh * .8], [w * .9, hh], [0, hh]], [6, 9, 18][lod]), M.s(1, 1, dp / w)), MAT.spongy, T, jt);
    if (!lod && i % 2) return; const back = -dp, L = cv ? .22 : lum ? .32 : .34, dr = cv ? -.1 : lum ? -.12 : -.34;
    if (lod) for (const s of [-1, 1]) {
      m.add(tube(curve([[s * w * .6, hh * .3, back * .75], [s * w * .72, hh * .2, back - .1], [s * w * .35, -hh * .2, back - .24], [0, -hh * .3, back - .28]], seg(7)), .045, { sides: [3, 4, 7][lod] }), MAT.bone, T, jt);
      m.add(tube(curve([[s * w * .7, hh * .15, back - .06], [s * (w + (cv ? .1 : lum ? .24 : .22)), hh * (lum ? .1 : .3), back - (lum ? .06 : .17)]], 3), t => .05 - t * .012, { sides: [3, 4, 7][lod] }), MAT.bone, T, jt);
      if (hq) m.add(tube([[s * w * .62, hh * 1.15, back - .13], [s * w * .62, -hh * 1.3, back - .16]], .055, { sides: 7 }), MAT.bone, T, jt);
    }
    m.add(tube(curve([[0, -hh * .2, back - .24], [0, dr * .5, back - .24 - L * .6], [0, dr, back - .22 - L]], seg(5)), t => [.035, .06 + t * .03], { sides: [3, 4, 7][lod], up: [0, 1, .1] }), MAT.bone, T, jt);
  });

  // ----- ribs
  for (let i = 0; i < 12; i++) {
    const yb = ys[7 + i][0] + .06, zb = Sat(yb)[2] - .22, wd = [.72, .98, 1.16, 1.28, 1.36, 1.41, 1.44, 1.44, 1.4, 1.32, 1.18, .95][i], fr = [.45, .62, .75, .85, .92, .97, .98, .95, .9, .8, .35, .05][i], drop = [.45, .68, .85, 1.0, 1.12, 1.22, 1.3, 1.35, 1.35, 1.25, .8, .45][i], arc = [2.45, 2.5, 2.52, 2.52, 2.5, 2.45, 2.36, 2.22, 2.05, 1.9, 1.35, .9][i];
    const cz = (zb + fr) / 2, rz = (fr - zb) / 2 + .1, P = []; for (let q = 0; q <= 14; q++) { const t = q / 14, a = -Math.PI / 2 + .16 + t * arc, x = Math.cos(a) * wd, z = cz + Math.sin(a) * rz; P.push([x, yb - drop * smooth(-.05, 1.05, t) - .1 * Math.sin(t * Math.PI), z]); }
    const pth = curve([[.18, yb + .03, zb + .06], ...P], [6, 16, 40][lod]);
    const rib = tube(pth, t => [mix(.035, .03, t), mix(.05, .075, smooth(0, .4, t))], { sides: hq ? 8 : 4, up: [0, 1, 0] }); both(rib, MAT.bone, 'clav'); // re-jointed below
    for (let q = 0; q < rib.P.length * 2; q++) { const o = m.jnt.length - 1 - q * 3; m.jnt[o] = 0; m.jnt[o - 1] = J.chest; m.jnt[o - 2] = J.chest; }
    if (i < 10) { const e = P[14], st = i < 7 ? [.17, 13.55 - i * .235, .86 + i * .035] : [.45 + (i - 7) * .16, 11.95 - (i - 7) * .14, .98 - (i - 7) * .05]; const cr = tube(curve([e, V.add(V.mix(e, st, .55), [0, -.06, .05]), st], seg(10)), [.045, .065], { sides: [3, 4, 7][lod], up: [0, 1, 0] }); m.add(cr, MAT.cart, null, J.chest); m.add(cr, MAT.cart, M.s(-1, 1, 1), J.chest); }
  }
  m.add(extrude(curve([[.0, .34], [.26, .3], [.24, .08], [.12, 0], [.15, -.3], [.19, -.75], [.17, -1.15], [.07, -1.28], [.04, -1.6], [0, -1.66], [-.04, -1.6], [-.07, -1.28], [-.17, -1.15], [-.19, -.75], [-.15, -.3], [-.12, 0], [-.24, .08], [-.26, .3]].map(p => [p[0], p[1], 0]), seg(50), true).slice(0, -1).map(p => [p[0], p[1]]), .11, { soft: true }), MAT.spongy, M.chain(M.t(0, 13.62, .78), M.rx(-.13)), J.chest);

  // ----- shoulder
  both(tube(curve([[.17, 13.9, .74], [.6, 13.98, .82], [1.05, 14.08, .5], [1.42, 14.12, .12], [1.7, 14.08, 0]], seg(20)), t => [.075 + .02 * Math.cos(t * TAU), .06 + .015 * Math.cos(t * TAU)], { sides: [3, 5, 9][lod] }), MAT.bone, 'clav');
  const sc = D.smin(.06, D.and(.05, D.shell(D.ell([.55, 12.95, .55], [1.05, 1.75, 1.42]), [.1, .07, .036][lod]), D.plane([.93, -.36, 0], -3.35), D.plane([-1, .06, 0], .16), D.plane([.05, 1, 0], 13.78), D.plane([0, 0, 1], .1)),
    D.path(curve([[.72, 13.35, -.78], [1.15, 13.62, -.72], [1.52, 13.98, -.42], [1.75, 14.08, -.12]], 8), t => mix(.03, .075, t)), D.cap([1.42, 13.7, -.2], [1.5, 13.55, -.16], .13, .11), D.cap([1.38, 13.75, -.1], [1.42, 13.84, .22], .07, .05), D.path([[1.45, 13.5, -.3], [1.25, 12.7, -.72], [1.0, 12.1, -.78]], .035));
  both(nets(sc, [.5, 11.7, -1.05], [1.95, 14.25, .4], [.042 * c, .05 * c, .042 * c]), MAT.thin, 'clav');

  // ----- arm, modelled straight down and swung out
  const AR = M.chain(M.t(...SH), M.rz(A)), dn = (x, y, z) => [x, -y, z];
  const hum = D.smin(.12, D.ball([-.12, .04, .02], .215), D.path(curve([[.05, 0, 0], [.04, -.5, .0], [.02, -1.5, .02], [0, -2.6, 0]], 10), t => mix(.15, .105, smooth(0, .3, t))), D.ball([.12, 0, .03], .15), D.cap([-.24, -2.92, 0], [.22, -2.92, 0], .1, .1), D.cap([0, -2.5, 0], [-.27, -2.82, -.02], .09, .08), D.cap([0, -2.5, 0], [.22, -2.8, 0], .08, .08));
  const far = (pts, r0, r1, joint, X = null) => { const t = tube(curve(pts, 5), t => mix(r0, r1, t) * (1 + .9 * Math.abs(2 * t - 1) ** 3), { sides: 5 }); both(X ? xf(t, X) : t, MAT.bone, joint); };
  if (!lod) far([[0, 0, 0], [0, -1.5, 0], [0, -2.95, 0]], .12, .12, 'arm', AR); else both(xf(nets(hum, [-.5, -3.15, -.35], [.42, .4, .35], [.05 * c, .09 * c, .05 * c]), AR), MAT.bone, 'arm');
  const FO = M.chain(AR, M.t(0, -UP, 0));
  both(xf(tube(curve([dn(-.04, -.32, -.1), dn(-.03, 0, -.12), dn(0, .5, -.12), dn(.02, 1.4, -.16), dn(0, 2.35, -.19), dn(0, 2.46, -.19)], seg(22)), t => mix(.13, .062, smooth(.05, .5, t)) + .025 * smooth(.9, 1, t), { sides: [3, 5, 9][lod] }), FO), MAT.bone, 'fore');
  both(xf(tube(curve([dn(.08, .06, .09), dn(.06, .2, .07), dn(.02, .6, .05), dn(.08, 1.3, .13), dn(.04, 2.1, .13), dn(0, 2.45, .1)], seg(22)), t => t < .06 ? .11 : mix(.07, .075, t) + .075 * smooth(.75, 1, t) + .02 * smooth(.2, .06, t), { sides: [3, 5, 9][lod] }), FO), MAT.bone, 'fore');

  // ----- hand. thumb forward, palm towards the body. x is the back of the hand, z runs across it
  const HA = M.chain(FO, M.t(0, -LO, 0));
  for (const [x, y, z, r] of [[0, .14, .17, .1], [0, .12, .01, .1], [0, .15, -.15, .085], [-.09, .16, -.16, .055], [0, .33, .27, .085], [0, .33, .15, .075], [.01, .34, .01, .1], [0, .33, -.15, .09]]) lod && both(xf(ball(r, r * .95, r, hq ? 10 : 6), M.chain(HA, M.t(x, -y, z))), MAT.spongy, 'hand');
  const FIN = [[.22, .98, .84 * .5, .3, .2], [.07, 1.02, .5, .34, .21], [-.09, .96, .46, .31, .2], [-.23, .86, .36, .23, .18]], fb = (a, b, r, j) => both(xf(tube(lod ? [a, V.mix(a, b, .12), V.mix(a, b, .5), V.mix(a, b, .88), b] : [a, b], t => r * (lod ? 1 : 1.4) * (1 + .55 * (2 * t - 1) ** 4 + .15 * Math.abs(2 * t - 1)), { sides: [3, 4, 8][lod] }), HA), MAT.bone, j);
  const fingers = [];
  for (const [z, mc, a, b, d] of FIN) { const z2 = z * 1.35; const p = [[0, -.42, z * .82], [0, -mc + .02, z2], [-.02, -mc - .04, z2], [-.05, -mc - .04 - a, z2 * 1.06], [-.06, -mc - .09 - a, z2 * 1.06], [-.11, -mc - .09 - a - b, z2 * 1.04], [-.12, -mc - .13 - a - b, z2 * 1.04], [-.17, -mc - .13 - a - b - d, z2]]; fb(p[0], p[1], .052, 'hand'); fb(p[2], p[3], .046, 'fing'); fb(p[4], p[5], .038, 'tips'); if (lod) fb(p[6], p[7], .031, 'tips'); fingers.push(p); }
  const th = [[-.05, -.3, .3], [-.2, -.66, .52], [-.21, -.7, .54], [-.3, -1.0, .66], [-.31, -1.04, .67], [-.38, -1.27, .72]]; fb(th[0], th[1], .058, 'hand'); fb(th[2], th[3], .05, 'hand'); fb(th[4], th[5], .04, 'hand');

  // ----- pelvis
  const wing = D.and(.06, D.shell(D.ell([.1, 9.75, .72], [1.32, 1.5, 1.42]), [.15, .1, .05][lod]), D.plane([0, 0, 1], .72), D.plane([-1, 0, -.35], -.18), D.plane([0, -1, .25], -8.98), D.ball([.75, 9.35, .02], 1.16));
  const hip = D.sub(.05, D.smin(.1, wing, D.path(curve([[.48, 9.98, -.72], [.78, 10.33, -.42], [1.18, 10.38, .1], [1.27, 10.12, .55], [1.18, 9.86, .76]], 12), .075), D.cap([1.18, 9.84, .74], [1.0, 9.4, .5], .07, .09),
    D.ball([.92, 9.02, .1], .36), D.path(curve([[.9, 9.2, .4], [.5, 8.98, .68], [.13, 8.86, .84]], 8), .1), D.cap([.12, 8.9, .84], [.12, 8.56, .72], .11, .1), D.path(curve([[.14, 8.5, .7], [.36, 8.25, .42], [.56, 8.02, .02]], 6), .085), D.path(curve([[.9, 8.8, -.12], [.72, 8.4, -.22], [.58, 8.06, -.08]], 6), t => mix(.17, .17, t)), D.cap([.72, 9.3, -.35], [.5, 9.75, -.55], .14, .13)),
    D.ball([1.07, 8.98, .14], .29));
  both(nets(hip, [.0, 7.75, -1.0], [1.6, 10.6, 1.08], .062 * c), MAT.spongy, 'thigh');
  const sac = D.sub(.04, D.smin(.08, D.path(curve([[0, 9.52, -.18], [0, 9.2, -.42], [0, 8.8, -.6], [0, 8.5, -.56], [0, 8.3, -.4]], 10), t => mix(.2, .05, t)), D.mirror(D.cap([.1, 9.45, -.3], [.42, 9.38, -.45], .19, .16)), D.mirror(D.cap([.4, 9.35, -.48], [.1, 8.75, -.62], .13, .08))), ...[0, 1, 2, 3].map(i => D.mirror(D.cap([.2 - i * .02, 9.28 - i * .17, -1.1], [.2 - i * .02, 9.28 - i * .17, 0], .035))));
  m.add(nets(sac, [-.72, 8.1, -.95], [.72, 9.8, .12], .05 * c), MAT.spongy, null, J.pelvis);

  // ----- leg
  const fem = D.smin(.1, D.ball([.9, 9.0, .12], .25), D.cap([1.0, 8.93, .1], [1.42, 8.62, .06], .15, .17), D.ell([1.5, 8.66, 0], [.19, .3, .2]), D.ball([1.27, 8.25, -.08], .13), D.path(curve([[1.42, 8.55, .02], [1.3, 7.6, .14], [1.1, 6.4, .18], [.93, 5.4, .08]], 14), t => mix(.17, .135, smooth(0, .2, t)) + .06 * smooth(.8, 1, t)), D.ell([.67, 5.0, 0], [.2, .24, .32]), D.ell([1.07, 5.02, 0], [.2, .23, .32]), D.ell([.87, 5.12, .16], [.24, .2, .18]));
  if (!lod) { far([[1.45, 8.6, .02], [1.15, 6.6, .16], [.88, 4.95, .03]], .15, .17, 'thigh'); far([[.9, 9, .12], [1.45, 8.65, .05]], .16, .14, 'thigh'); } else both(nets(D.sub(.06, fem, D.cap([.87, 4.72, -.45], [.87, 5.0, -.2], .1)), [.42, 4.7, -.42], [1.76, 9.32, .46], [.062 * c, .1 * c, .062 * c]), MAT.bone, 'thigh');
  both(xf(ball(.2, .21, .1, hq ? 14 : 8), M.t(.87, 5.12, .47)), MAT.spongy, 'shin');
  const tib = D.smin(.1, D.ell([.87, 4.6, -.02], [.4, .17, .28]), D.path(curve([[.87, 4.5, .02], [.84, 3.9, .1], [.82, 2.4, .04], [.84, .95, -.08]], 14), t => mix(.24, .115, smooth(0, .22, t)) + .09 * smooth(.82, 1, t)), D.cap([.7, 1.0, -.06], [.66, .74, -.06], .1, .08));
  if (!lod) far([[.86, 4.6, .0], [.82, 2.4, .04], [.84, .75, -.08]], .16, .1, 'shin'); else both(nets(tib, [.38, .6, -.4], [1.36, 4.85, .4], [.055 * c, .1 * c, .055 * c]), MAT.bone, 'shin');
  both(tube(curve([[1.24, 4.42, -.16], [1.22, 4.1, -.16], [1.16, 2.6, -.2], [1.08, 1.1, -.16], [1.07, .68, -.12]], seg(18)), t => .06 + .045 * (2 * t - 1) ** 6, { sides: [3, 4, 8][lod] }), MAT.bone, 'shin');
  const heel = D.smin(.08, D.path(curve([[.88, .42, .05], [.92, .33, -.3], [.92, .28, -.62]], 5), t => mix(.17, .21, t)), D.ell([.86, .63, -.02], [.2, .16, .28]), D.ball([.84, .55, .26], .13));
  both(nets(heel, [.5, 0, -.95], [1.25, .9, .5], .055 * c), MAT.spongy, 'foot');
  for (const [x, y, z, r] of [[.78, .52, .42, .14], [1.05, .38, .4, .13], [.68, .46, .6, .11], [.84, .47, .6, .1], [.98, .43, .58, .1]]) both(xf(ball(r, r, r * 1.05, hq ? 10 : 6), M.t(x, y, z)), MAT.spongy, 'foot');
  for (let i = 0; i < 5; i++) { const x0 = .66 + i * .115, x1 = .55 + i * .165, zl = [1.32, 1.42, 1.38, 1.3, 1.2][i], r = i ? .045 : .075, tl = (a, b, q) => both(tube(lod ? [a, V.mix(a, b, .12), V.mix(a, b, .5), V.mix(a, b, .88), b] : [a, b], t => q * (lod ? 1 : 1.3) * (1 + .7 * (2 * t - 1) ** 4), { sides: [3, 4, 7][lod] }), MAT.bone, 'foot'); const h = [x1, .16, zl]; tl([x0, .42 - i * .03, .7], h, r); const t1 = [x1 + (i - 1) * .015, .12, zl + (i ? .24 : .3)], t2 = [t1[0], .1, t1[2] + (i ? .12 : .22)]; tl(V.add(h, [0, -.01, .04]), t1, r * .85); tl(V.add(t1, [0, 0, .03]), t2, r * .75); if (i && hq) tl(V.add(t2, [0, 0, .03]), V.add(t2, [0, 0, .11]), .028); }

  // pelvis halves were added with the thigh joints, move them over
  fixJoint(m, v => v[1] > 7.7 && v[1] < 10.7, MAT.spongy, [J.thighL, J.thighR], J.pelvis);

  // ----- soft tissue
  const armPath = (a, b, r0, r1) => D.cap(M.p(AR, [0, -a, 0]), M.p(AR, [0, -b, 0]), r0, r1), fg = fingers.map(p => D.path([p[1], p[3], p[5], p[7]].map(q => M.p(HA, q)), t => .095 - t * .02)), thumb = D.path([th[0], th[1], th[3], th[5]].map(q => M.p(HA, q)), t => .15 - t * .05);
  const armF = D.smin(.12, D.smin(.3, D.ball(M.p(AR, [-.05, -.05, 0]), .5), armPath(.1, 1.6, .46, .43), armPath(1.5, 3.0, .43, .34), armPath(3, 3.9, .36, .37), armPath(3.9, 5.5, .37, .21)), D.box(M.p(HA, [0, -.62, 0]), [.13, .44, .36], .12, M.rz(A)), thumb, ...fg);
  const body = D.smin(.4, D.ell([0, 12.75, .02], [1.52, 1.75, 1.02]), D.ell([0, 10.9, .12], [1.22, 1.5, .88]), D.ell([0, 9.35, 0], [1.6, 1.15, 1.04]), D.cap([0, 13.75, -.18], [1.5, 13.7, -.15], .5, .42), D.cap([0, 13.8, -.05], [0, 15.3, .1], .56, .52));
  const legF = D.smin(.3, D.cap([.92, 9.0, .05], [.9, 5.1, .1], .84, .54), D.cap([.88, 5.2, .1], [.88, 3.6, -.12], .5, .5), D.cap([.88, 3.6, -.12], [.87, .9, -.1], .5, .3), D.path([[.88, .4, -.45], [.86, .42, .3], [.86, .22, 1.3]], t => mix(.33, .24, t)), D.ell([.86, .3, .9], [.42, .25, .75]));
  const headF = D.smin(.16, p => vault([p[0], p[1] - 15.45, p[2] - .02]) - .07, D.ell([0, 15.55, .52], [.64, .75, .58]), D.path(curve([[.56, 15.3, .15], [.5, 14.95, .22], [.3, 14.82, .74], [0, 14.78, .94]], 8), .16), D.ell([0, 15.2, .75], [.4, .42, .38]), D.cap([0, 15.95, 1.0], [0, 15.62, 1.24], .06, .11), D.cap([-.14, 15.08, 1.06], [.14, 15.08, 1.06], .1), D.ell([.76, 15.7, -.04], [.07, .28, .16]));
  const skin = D.mirror(D.smin(.25, body, armF, legF, headF));
  const segs = JOINTS.map((j, i) => { const ch = JOINTS.filter(x => x.parent === i && !/heart|jaw|clav/.test(x.name)); let e = ch[0]?.at || { head: [0, 16.6, 0], tipsL: V.add(j.at, [.15, -.4, 0]), tipsR: V.add(j.at, [-.15, -.4, 0]), footL: [.86, .3, 1.2], footR: [-.86, .3, 1.2] }[j.name]; if (/clav|jaw|heart|fing/.test(j.name) || !e) return null; let a = j.at; if (j.name === 'pelvis') { a = [0, 9.0, 0]; e = [0, 9.9, 0]; } if (j.name === 'chest') e = [0, 13.8, -.1]; return [a, e, i]; }).filter(Boolean);
  const wOf = p => { const d = segs.map(([a, b, i]) => { const ab = V.sub(b, a), t = clamp(V.dot(V.sub(p, a), ab) / V.dot(ab, ab)); const n = JOINTS[i].name; if (Math.sign(p[0]) * (/L$/.test(n) ? 1 : /R$/.test(n) ? -1 : 0) < 0) return [9e9, i]; let w = 1; if (/chest|lumbar|pelvis/.test(n)) w = .52; return [V.len(V.sub(p, V.mad(a, ab, t))) * w, i]; }).sort((a, b) => a[0] - b[0]); const [x, y] = d, near = JOINTS[x[1]].parent === y[1] || JOINTS[y[1]].parent === x[1] || /arm/.test(JOINTS[x[1]].name + JOINTS[y[1]].name); if (!near) return [x[1], x[1], 0]; const q = clamp(.5 - (y[0] - x[0]) / (.55 * (x[0] + y[0]) + .1), 0, .5); return [x[1], y[1], q]; };
  m.add(nets(skin, [-5.3, -.15, -1.45], [5.3, 17.35, 1.7], [.38, .24, .115][lod]), MAT.flesh, null, wOf);
  // lungs hold air, which takes tissue away
  const lung = D.sub(.1, D.and(.2, D.ell([.72, 12.6, .02], [.62, 1.35, .78]), D.plane([0, -1, .12], -11.75)), D.ball([.32, 12.45, .35], .42));
  for (const s of [1, -1]) m.add(invert(nets(lung, [0, 11.2, -.9], [1.45, 14.1, .95], .12 * c)), MAT.air, M.s(s, 1, 1), J.chest);
  // heart, with the great vessels
  const hrt = D.smin(.12, D.ell([.22, 12.42, .36], [.36, .48, .33], M.chain(M.rz(.55), M.rx(.2))), D.ell([.04, 12.66, .28], [.3, .3, .28]), D.path(curve([[.1, 12.75, .3], [.06, 13.15, .28], [.12, 13.32, .12], [.18, 13.2, -.1]], 8), .1), D.path([[.16, 12.75, .42], [.2, 13.05, .3]], .09), D.cap([-.16, 12.7, .22], [-.16, 13.15, .22], .075));
  m.add(nets(hrt, [-.45, 11.75, -.3], [.8, 13.55, .85], .062 * c), MAT.heart, null, J.heart);
  return m;
}
function fixJoint(m, test, mat, from, to) { for (let i = 0; i < m.pos.length / 3; i++) if (from.includes(m.jnt[i * 3]) && m.mat[i * 3] === mat.z && m.mat[i * 3 + 1] === mat.s && test([m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]])) { m.jnt[i * 3] = m.jnt[i * 3 + 1] = to; } }
