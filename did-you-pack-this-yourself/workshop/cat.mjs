// A cat asleep in a circle, seen from above: x to the right, z towards the viewer, y up. It lies on its side with its back outwards.
import { V, M, D, Model, mix, clamp, smooth, TAU, tube, curve, ball, blob, nets, xf, invert, join, lathe, ring, box, sheet, at, even } from './mesh.mjs';
import { MAT } from './human.mjs';

const pol = (deg, r, y = 0) => { const a = deg * Math.PI / 180; return [Math.cos(a) * r, y, -Math.sin(a) * r]; };
export const HEAD = [.86, .14, 1.06];
export const CATJ = [['body', -1, [0, 0, 0]], ['neck1', 0, [1.28, 0, .1]], ['neck2', 1, [1.2, .02, .62]], ['head', 2, HEAD], ['jaw', 3, [HEAD[0] - .22, HEAD[1] - .13, HEAD[2]]], ['tail1', 0, [-1.55, 0, .9]], ['tail2', 5, [-1.15, 0, 1.65]], ['tail3', 6, [-.1, 0, 1.98]], ['tail4', 7, [.95, 0, 1.75]], ['heart', 0, [.75, 0, -.4]], ['earL', 3, [HEAD[0] + .12, .5, HEAD[2] - .17]], ['earR', 3, [HEAD[0] + .12, .5, HEAD[2] + .17]]].map(([name, parent, at]) => ({ name, parent, at }));
const spineP = even(curve([pol(222, 1.42), pol(205, 1.3), pol(180, 1.3), pol(140, 1.42), pol(95, 1.5), pol(50, 1.5), pol(15, 1.38), pol(-12, 1.28), [1.24, .02, .58], [1.12, .06, .88], [HEAD[0] + .05, HEAD[1], HEAD[2]]], 400), 240), SL = spineP.length3;
const tailP = even(curve([pol(222, 1.42), [-1.42, 0, 1.18], [-1.05, 0, 1.7], [-.45, 0, 1.95], [.2, 0, 1.98], [.8, 0, 1.83], [1.3, 0, 1.45], [1.58, .05, 1.05]], 400), 160);

// skull in its own space: nose along +z, y up, the neck joins at the origin
export function catSkull(m, H, j, jaw, c = 1) {
  const cran = D.smin(.1, D.ell([0, .13, .22], [.2, .18, .26]), D.ell([0, .13, .4], [.15, .14, .2]));
  const orb = D.ell([.175, .13, .52], [.12, .115, .13], M.ry(.5));
  const sk = D.sub(.03, D.mirror(D.smin(.06, cran, D.ell([0, .04, .62], [.13, .1, .2]), D.ell([.07, .0, .68], [.07, .07, .1]), D.cap([.14, .22, .44], [.24, .19, .4], .03, .015), D.path(curve([[.15, -.02, .58], [.27, .02, .44], [.3, .05, .3], [.21, .06, .16]], 10), .032), D.ell([.1, -.05, .12], [.075, .07, .1]), D.cap([0, -.0, .1], [0, -.02, .55], .06))), D.mirror(orb), D.ell([0, .07, .84], [.05, .045, .1]));
  m.add(nets(sk, [-.36, -.16, -.08], [.36, .36, .86], .02 * c), { z: .95, s: .9, t: .09 }, H, j);
  m.add(invert(ball(.165, .145, .2, 16)), { z: .95, s: .9 }, M.chain(H, M.t(0, .14, .24)), j);
  const jw = D.mirror(D.smin(.05, D.path(curve([[.2, .04, .24], [.17, -.1, .3], [.12, -.12, .5], [.04, -.1, .76]], 10), t => mix(.032, .035, t)), D.cap([.19, -.08, .27], [.18, .08, .34], .025, .015)));
  m.add(nets(jw, [-.27, -.2, .16], [.27, .14, .84], .02 * c), { z: .95, s: 1, t: .08 }, H, jaw);
  const tooth = (x, y, z, l, r, jj, a = 0) => m.add(tube([[x, y, z], [x, y + l * .5, z + a * .3], [x, y + l, z + a]], t => r * (1.02 - t), { sides: 6 }), { z: 1.1, s: 3, t: .1 }, H, jj);
  for (const s of [-1, 1]) { tooth(s * .065, -.05, .76, -.13, .024, j, -.02); tooth(s * .05, -.08, .77, .1, .02, jaw, -.01); for (let i = 0; i < 3; i++) { tooth(s * (.1 + i * .015), -.05, .66 - i * .07, -.05, .025, j); tooth(s * (.095 + i * .015), -.09, .64 - i * .07, .05, .022, jaw); tooth(s * (.01 + i * .014), -.05, .8, -.025, .008, j); } }
}

export function cat() {
  const m = new Model('cat'), B = CATJ.findIndex(j => j.name === 'body'), J = Object.fromEntries(CATJ.map((j, i) => [j.name, i]));
  const jSpine = p => p[0] > .8 && p[2] > -.1 ? (p[2] < .4 ? [J.body, J.neck1, smooth(-.1, .4, p[2])] : p[2] < .75 ? [J.neck1, J.neck2, smooth(.35, .75, p[2])] : [J.neck2, J.head, smooth(.72, .95, p[2])]) : [J.body, J.body, 0];
  // vertebrae: 3 fused, 7 lumbar, 13 thoracic, 7 cervical
  const P = u => { const k = u * 240, i = Math.min(239, Math.floor(k)); return V.mix(spineP[i], spineP[i + 1], k - i); }, frame = u => { const p = P(u), t = V.norm(V.sub(P(Math.min(1, u + .004)), P(Math.max(0, u - .004)))), o = V.norm(V.cross(t, [0, 1, 0])), out = V.dot(o, [p[0], 0, p[2]]) > 0 ? o : V.mul(o, -1); return [p, t, out]; };
  const N = 30; for (let i = 0; i < N; i++) {
    const u = .015 + (i + .5) / N * .975, [p, t, o] = frame(u), h = .975 / N * SL * .5, cv = i >= 23, r = cv ? .075 : i < 3 ? .1 : i < 10 ? .1 : .075, j = jSpine(p), T = [o[0], t[0], 0, p[0], o[1], t[1], 1, p[1], o[2], t[2], 0, p[2]];
    m.add(lathe([[0, -h * .8], [r, -h * .8], [r * .75, 0], [r, h * .8], [0, h * .8]], 10), { z: .9, s: 1.1, t: .07 }, T, j);
    const sp = i < 3 ? .1 : i < 10 ? .16 : cv ? .08 : .2, lean = i < 10 ? .1 : cv ? .02 : -.14;
    m.add(tube([[r, 0, 0], [r + sp * .5, lean * .5, 0], [r + sp, lean, 0]], q => [.022, .07 - q * .025], { sides: 6, up: [0, 1, 0] }), { z: .9, s: 1.1, t: .06 }, T, j);
    for (const s of [-1, 1]) m.add(tube([[0, 0, s * r * .7], [-.03, i < 10 ? .1 : 0, s * (r + (i < 10 ? .2 : .08))]], q => [.03 - q * .012, .045 - q * .02], { sides: 5 }), { z: .9, s: 1.1, t: .05 }, T, j);
    if (i >= 10 && i < 23) { // ribs run inwards, over and under
      const q = (22 - i) / 12, L = mix(.62, 1.02, Math.sin(clamp(q * 1.25) * Math.PI * .72)), w = mix(.3, .52, smooth(0, .6, q)), c = V.mul(o, -1), back = V.mul(t, -1);
      for (const s of [-1, 1]) { const R = curve([[0, 0], [.02, .55], [.35, 1], [.75, .82], [1, .28]].map(([a, b]) => { const e = V.mad(V.mad(p, c, a * L), back, a * a * .34); return [e[0], e[1] + s * b * w, e[2]]; }), 16); m.add(tube(R, .026, { sides: 6 }), { z: .85, s: 1.2, t: .06 }, null, B); }
    }
  }
  // tail, 21 bones getting smaller
  const jt = p => { const w = [[-1.4, 1.1], [-.8, 1.85], [.3, 1.98], [1.1, 1.6]], a = p[0]; if (p[2] < 1) return p[0] < 0 ? [J.body, J.tail1, smooth(.6, 1, p[2])] : [J.tail4, J.tail4, 0]; if (a < -1.0) return [J.tail1, J.tail2, smooth(1.2, 1.75, p[2])]; if (a < .2) return [J.tail2, J.tail3, smooth(-.6, .2, a)]; return [J.tail3, J.tail4, smooth(.5, 1.2, a)]; };
  for (let i = 0; i < 21; i++) { const a = tailP[Math.floor(4 + i * 7.2)], b = tailP[Math.floor(4 + i * 7.2 + 6)], r = mix(.07, .018, i / 20); m.add(tube([a, V.mix(a, b, .15), V.mix(a, b, .5), V.mix(a, b, .85), b], t => r * (.6 + .5 * (2 * t - 1) ** 2), { sides: 8 }), { z: .88, s: 1.4, t: .06 }, null, jt(a)); }
  // legs
  const bone = (a, b, r0, r1, j = B) => m.add(tube(curve([a, V.mix(a, b, .5), b], 10), t => mix(r0, r1, t) * (1 + .7 * Math.abs(2 * t - 1) ** 3.5), { sides: 9 }), { z: .92, s: 1.2, t: .08 }, null, j), pads = [];
  for (const s of [-1, 1]) {
    const y = s * .26, k = s > 0 ? 0 : .13, sh = [.78, y, -.02 - k], el = [.2, y * 1.25, -.42 - k], wr = [-.02 - k, y * 1.1, .3], pw = [-.32 - k * 1.5, y * .9, .42];
    m.add(sheet((u, v) => { const a = V.mix([1.28, y * 1.4, -.55], [.98, y * 1.4, -.9], u), b = sh; return V.mad(V.mix(a, b, v), [0, 1, 0], Math.sin(u * Math.PI) * .05); }, 8, 8), { z: .9, t: .17 }, null, B); bone([1.18, y * 1.5, -.7], sh, .035, .05);
    bone(sh, el, .062, .055); bone(V.add(el, [-.03, .03, 0]), V.add(wr, [0, .02, 0]), .042, .04); bone(V.add(el, [.05, -.05, -.06]), V.add(wr, [.04, -.03, 0]), .04, .024);
    const hp = [-.98, y * .95, .34 + k * .3], kn = [-.28 + k, y * 1.35, -.18], hk = [-.86 + k, y * 1.2, .66], ft = [-.3 + k * .6, y, .92];
    m.add(ball(.09, .09, .09, 12), { z: .92, s: 1, t: .07 }, M.t(...hp), B); bone(hp, kn, .062, .066); bone(V.add(kn, [0, 0, .03]), hk, .06, .045); bone(V.add(kn, [.02, -.05, .06]), V.add(hk, [.05, -.04, 0]), .02, .02); m.add(ball(.05, .05, .07, 10), { z: .92, s: 1.4, t: .07 }, M.t(kn[0] + .13, kn[1], kn[2] - .04), B); bone([hk[0] - .16, hk[1], hk[2] - .06], [hk[0] + .1, hk[1], hk[2] + .04], .055, .045);
    m.add(tube(curve([[-1.4, y * .5, -.05], [-1.12, y * .9, .22], [-.98, y * .95, .38], [-.72, y * .5, .5]], 12), t => [.05, .09 + .03 * Math.cos(t * 9)], { sides: 9, up: [0, 1, 0] }), { z: .88, s: .9, t: .07 }, null, B);
    for (const [a, b] of [[wr, pw], [hk, ft]]) { const d = V.norm(V.sub(b, a)), c = V.norm(V.cross(d, [0, 1, 0])); for (let i = 0; i < 4; i++) { const f = (i - 1.5) * .05, q0 = V.mad(a, c, f * .8), q1 = V.mad(b, c, f * 1.7), q2 = V.mad(V.mad(q1, d, .12), [0, 1, 0], .03), q3 = V.mad(V.mad(q2, d, .07), [0, 1, 0], -.04); bone(q0, q1, .022, .022); bone(V.mad(q1, d, .02), q2, .02, .018); bone(q2, q3, .018, .012); m.add(tube(curve([q3, V.mad(V.mad(q3, d, .05), [0, 1, 0], .03), V.mad(V.mad(q3, d, .09), [0, 1, 0], -.02)], 5), t => .014 * (1.05 - t), { sides: 5 }), { z: .7, s: 3, t: .1 }, null, B); } pads.push([a, b]); }
  }
  // head: nose towards -x
  const HM = M.chain(M.t(...HEAD), M.ry(-Math.PI / 2 - .12), M.rx(.05)); catSkull(m, HM, J.head, J.jaw);
  for (const s of [-1, 1]) { m.add(ball(.105, .105, .1, 14), { z: 0, s: 1.1, t: .05 }, M.chain(HM, M.t(s * .165, .125, .52)), J.head); m.add(ball(.05, .055, .03, 10), { z: .5, s: 2, t: .05 }, M.chain(HM, M.t(s * .185, .13, .585), M.ry(s * .3)), J.head); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const a = -.35 + i * .13; m.add(tube(curve([[s * .09, .0 + (i % 3) * .025, .72], [s * .32, a * .35 + .02, .72 - i * .015], [s * .58, a * .7 - .06, .62 - i * .03]], 9), t => .0075 * (1.1 - t), { sides: 4 }), { z: .1, s: 9, t: .13 }, HM, J.head); }
  // skin
  const mid = [], midR = []; for (let i = 0; i <= 14; i++) { const u = .02 + i / 14 * .74, [p, , o] = frame(u); mid.push(V.mad(p, o, -mix(.3, .36, Math.sin(i / 14 * Math.PI)) + (i > 11 ? (i - 11) * .06 : 0))); midR.push(mix(.56, .66, Math.sin(i / 14 * Math.PI)) - (i > 11 ? (i - 11) * .04 : 0)); }
  const flat = f => p => f([p[0], p[1] * 1.08, p[2]]);
  const skin = D.smin(.14, flat(D.path(mid, t => midR[Math.round(t * 14)])), D.ell([-.82, 0, .28], [.6, .52, .6]), D.path([[1.05, 0, .0], [1.12, .02, .5], [1.0, .08, .85]], t => mix(.42, .34, t)), ...pads.map(([a, b]) => D.cap(a, V.mad(b, V.norm(V.sub(b, a)), .15), .12, .15)));
  const headS = D.smin(.08, D.ell([0, .11, .24], [.33, .29, .34]), D.ell([0, .05, .5], [.26, .24, .24]), D.ell([.07, -.03, .74], [.1, .08, .1]), D.ell([-.07, -.03, .74], [.1, .08, .1]), D.ell([0, .03, .82], [.045, .04, .04]));
  const inv = (() => { const m2 = HM; return p => { const q = [p[0] - m2[3], p[1] - m2[7], p[2] - m2[11]]; return [m2[0] * q[0] + m2[4] * q[1] + m2[8] * q[2], m2[1] * q[0] + m2[5] * q[1] + m2[9] * q[2], m2[2] * q[0] + m2[6] * q[1] + m2[10] * q[2]]; }; })();
  const FL = { z: 0, s: .34, t: .03 };
  m.add(nets(D.smin(.1, skin, p => headS(inv(p))), [-1.95, -.85, -2], [1.95, .85, 1.65], .058), FL, null, p => { const q = inv(p); if (q[2] > -.1 && headS(q) < .1) return [J.neck2, J.head, smooth(-.1, .12, q[2])]; return jSpine(p); });
  m.add(tube(tailP.filter((_, i) => i % 4 === 0), t => mix(.17, .09, t) , { sides: 12 }), FL, null, jt);
  // fur, a halo of fine hairs along the back
  for (const s of [-1, 1]) { const e = (u, v) => { const w = (1 - v) * .16 * (1 - Math.abs(2 * u - 1) ** 1.4), h = v * .36; return [s * (.2 + (2 * u - 1) * .13 + v * .05), .28 + h, .2 + w * .5 + Math.abs(2 * u - 1) * -.03]; }; m.add(sheet((u, v) => { const w = (1 - v) * (2 * u - 1); return [s * (.2 + w * .15 + v * .07), .27 + v * .34, .2 + .07 * (1 - w * w) * (1 - v)]; }, 10, 8), { z: 0, t: .14 }, HM, s < 0 ? J.earL : J.earR); m.add(sheet((u, v) => { const w = (1 - v) * (2 * u - 1); return [s * (.2 + w * .15 + v * .07), .27 + v * .34, .2 - .05 * (1 - w * w) * (1 - v)]; }, 10, 8), { z: 0, t: .1 }, HM, s < 0 ? J.earL : J.earR); }
  // lungs, heart, and what it ate
  const [lp, , lo] = frame(.6); m.add(invert(ball(.42, .3, .3, 14)), { z: 0, s: .22 }, M.t(...V.mad(lp, lo, -.42)), B);
  m.add(nets(D.smin(.06, D.ell([.75, 0, -.4], [.17, .16, .22], M.ry(.6)), D.cap([.8, 0, -.5], [.95, 0, -.72], .05, .04)), [.4, -.3, -.95], [1.1, .3, -.05], .04), { z: 3, s: 1.5, t: .12 }, null, J.heart);
  m.add(ball(.3, .24, .22, 16), { z: 0, s: .3, t: .02 }, at(-.1, 0, -.82, 0, .3), B);
  { // a toy mouse with a bell in it
    const T = at(-.1, 0, -.84, 0, .5, 0, .8); m.add(ball(.17, .08, .09, 14), { z: .2, s: 1.2, t: .05 }, T, B); m.add(ball(.05, .05, .05, 12), { z: 2, t: .35 }, T, B); m.add(ball(.018, .018, .018, 6), { z: 2, s: 40 }, T, B); for (const s of [-1, 1]) m.add(ring(.035, .01, 10, 5), { z: .3, s: 5, t: .1 }, M.chain(T, M.t(.13, .02, s * .07), M.rx(1.3)), B); m.add(tube(curve([[-.16, 0, 0], [-.24, 0, .05], [-.3, 0, -.02], [-.38, 0, .03]], 10), .01, { sides: 5 }), { z: .3, s: 8, t: .1 }, T, B); }
  // collar, bell, tag, microchip
  const CT = M.chain(M.look([1.13, .04, .62], [1.03, .1, .86], [0, 1, 0])); m.add(ring(.37, .03, 40, 8, 1.8), { z: .15, s: 1.5, t: .06 }, CT, J.neck2); m.add(box(.12, .09, .03, .01), { z: 2, s: 6, t: .15 }, M.chain(CT, M.t(0, 0, .37)), J.neck2);
  m.add(ball(.075, .075, .075, 16), { z: 2, t: .3 }, M.chain(CT, M.t(.43, 0, .02)), J.neck2); m.add(ball(.025, .025, .025, 8), { z: 2, s: 20 }, M.chain(CT, M.t(.46, 0, .02)), J.neck2); m.add(lathe([[0, 0], [.1, 0], [.1, .016], [0, .016]], 20), { z: 2, s: 12, t: .1 }, M.chain(CT, M.t(.42, .02, -.16), M.rz(1.9)), J.neck2);
  m.add(tube([[1.2, .2, -.34], [1.24, .2, -.24]], .016, { sides: 8 }), { z: 2, s: 12, t: .3 }, null, B);
  return m;
}
