// The man underneath: a head and shoulders as a distance field, and the packing of slots all over him.
import { min, max, abs, sqrt, hypot, sin, cos, exp, PI, clamp, mix, step, smin, smax, ell, cone, noise, part, cut } from './clay.mjs';
import { ROLES } from '../js/menu.js';
export const EYE = [.335, .13, .70], MOUTH = [0, -.60, .84];
export function head(x, y, z, open = 0) {
  const X = abs(x);
  let d = ell(x, y - .30, z + .05, .80, .88, .92);                                            // skull
  d = smin(d, ell(x, y + .42, z - .16, .58, .66, .66), .30);                                   // face
  d = smin(d, cone(X, y, z, .50, -.55, .0, .10, -.98, .52, .20, .20), .28);                    // jaw
  d = smin(d, ell(X - .40, y + .22, z - .56, .25, .22, .24), .20);                             // cheeks
  d = smin(d, cone(X, y, z, .14, .34, .80, .46, .36, .66, .10, .09), .16);                     // brow
  d = smin(d, cone(x, y, z, 0, .26, .84, 0, -.20, 1.04, .09, .16), .14);                       // nose
  d = smin(d, ell(x, y + .60, z - .72, .32, .20, .22), .14);                                   // muzzle
  d = smin(d, ell(x, y + .95, z - .60, .22, .18, .20), .16);                                   // chin
  d = smax(d, -ell(X - .34, y - .13, z - .92, .21, .17, .24), .10);                            // sockets
  let b = cone(x, y, z, 0, -.8, -.12, 0, -1.6, -.18, .46, .52);                                // neck
  b = smin(b, ell(x, y + 2.35, z + .12, 1.62, .92, .78), .35);                                 // shoulders
  b = smin(b, ell(x, y + 2.7, z - .15, 1.15, 1.0, .75), .3);
  return smin(d, b, .16);
}
const N = (f, x, y, z, e = .01) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = hypot(a, b, c); return [a / l, b / l, c / l]; };
const norm = a => { const l = hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** How much a point follows the jaw, and how much it follows the head rather than the shoulders. */
export const jawOf = (x, y, z) => step(.02, -.10, y + .60 + .25 * step(.30, .62, abs(x))) * step(-.45, .15, z) * step(-1.55, -1.15, y);
export const headOf = y => step(-1.62, -1.05, y);

export function pack() {
  let s = 77; const rnd = () => (s = Math.imul(s, 48271) % 2147483647, (s & 0x7fffffff) / 2147483647), slots = [], role = r => { const i = ROLES.indexOf(r); if (i < 0) throw r; return i; };
  const add = (r, p, n, t, size, jaw, order = 0) => { n = norm(n); t = norm(t.map((v, i) => v - n[i] * dot(t, n))); slots.push({ role: role(r), p, n, t, r: size, jaw: jaw ?? jawOf(...p), head: headOf(p[1]), seed: rnd() }); };
  const on = (x, y, z0 = 2) => { let z = z0; for (let i = 0; i < 60; i++) z -= head(x, y, z) * .8; return z; };
  // The features, by hand. Everything with a side comes in pairs.
  for (const m of [1, -1]) {
    add('eye', [EYE[0] * m, EYE[1], EYE[2]], [.10 * m, 0, 1], [0, 1, 0], .165, 0);
    add('lidU', [.345 * m, .315, .79], [.16 * m, .55, .85], [-.10 * m, 1, 0], .235, 0);
    add('lidL', [.345 * m, -.055, .80], [.15 * m, -.35, 1], [-.05 * m, -1, 0], .20, 0);
    add('brow', [.37 * m, .49, .87], [.25 * m, .30, .9], [.22 * m, 1, 0], .30, 0);
    add('nostril', [.155 * m, -.23, 1.00], [.65 * m, -.10, .75], [0, 1, 0], .105, 0);
    add('cheek', [.50 * m, -.20, .80], [.55 * m, .05, .85], [.25 * m, 1, 0], .27, .12);
    add('tache', [.27 * m, -.455, 1.00], [.25 * m, -.15, 1], [.42 * m, 1, 0], .27, .06);
    add('lipU', [.145 * m, -.555, .985], [.18 * m, .15, 1], [.32 * m, 1, 0], .185, 0);
    add('ear', [.88 * m, .02, .02], [.75 * m, 0, .66], [.18 * m, 1, 0], .30, 0);
  }
  add('nose', [0, .02, 1.06], [0, .10, 1], [0, 1, 0], .335, 0);
  add('lipL', [0, -.70, .965], [0, -.10, 1], [0, -1, 0], .245, 1);
  add('chin', [0, -.97, .84], [0, -.25, 1], [0, 1, 0], .235, 1);
  add('tongue', [0, -.72, .62], [0, .75, .65], [0, .2, 1], .20, .85);
  for (let i = -2.5; i < 3; i++) add('tooth', [i * .088, -.565 - .010 * i * i, .855 - .012 * i * i], [i * .06, 0, 1], [0, 1, 0], .058, 0);
  for (let i = 0; i < 9; i++) { const a = (i - 4) * .37; add('collar', [sin(a) * .78, -1.42 + .10 * a * a, cos(a) * .72 - .05], [sin(a) * .8, .55, cos(a) * .8], [sin(a), -.9, cos(a) * .5], .285, 0); }
  add('crown', [-.05, 1.24, .34], [0, .55, .9], [0, 1, -.3], .44, 0);
  for (const m of [1, -1]) { add('crown', [.55 * m + .02, 1.10, .28], [.5 * m, .5, .8], [.6 * m, 1, 0], .36, 0); add('crown', [.95 * m, .70, .02], [.75 * m, .35, .7], [.8 * m, .8, 0], .33, 0); add('hairLong', [.30 * m, 1.62, .05], [.2 * m, .3, 1], [.35 * m, 1, 0], .30, 0); add('hairLong', [.86 * m, 1.32, -.02], [.3 * m, .25, 1], [.75 * m, 1, 0], .29, 0); add('hairBig', [1.12 * m, .30, -.05], [.7 * m, .1, .8], [1 * m, .35, 0], .28, 0); }
  const fixed = slots.length, close = (p, r) => slots.some((q, i) => { const t = ROLES[q.role]; if (t === 'tooth' || t === 'tongue') return false; return hypot(p[0] - q.p[0], p[1] - q.p[1], p[2] - q.p[2]) < (i < fixed ? .78 : .80) * (r + q.r); });
  // Everything else, thrown at him in falling sizes and kept where it fits.
  const hairline = (x, y, z) => step(-.06, .10, y - (.72 - .55 * x * x) + max(0, .45 - z) * 1.1 - (abs(x) > .62 ? (.62 - abs(x)) * 2.2 : 0)) ;
  const throwAt = (tries, sizes, box, keep) => { for (const r of sizes) for (let i = 0; i < tries; i++) {
    let p = box.map(([a, b]) => mix(a, b, rnd())); let n; for (let k = 0; k < 5; k++) { n = N(head, ...p); const d = head(...p); p = p.map((v, j) => v - n[j] * d); }
    n = N(head, ...p); if (abs(head(...p)) > .02 || n[2] < -.35 || p[2] < -.55) continue;
    const k = keep(p, n, r); if (!k || close(p, r * k.g)) continue;
    const sock = min(hypot(abs(p[0]) - EYE[0], p[1] - EYE[1]), 9); if (p[2] > .4 && sock < .19) continue;
    if (p[2] > .6 && abs(p[0]) < .32 && abs(p[1] + .63) < .13) continue;                      // leave the mouth open
    add(k.role, p.map((v, j) => v + n[j] * r * k.out), n.map((v, j) => v + (k.lean ? k.lean[j] : 0)), k.t, r, undefined);
  } };
  throwAt(5000, [.135, .105, .080, .060, .046], [[-1, 1], [-1.15, 1.1], [-.2, 1.2]], (p, n, r) => p[1] < -1.12 || hairline(...p) > .5 ? 0 : { role: p[1] < -.62 && r < .11 && rnd() < .0 ? 'beard' : r > .10 ? 'big' : r > .07 ? 'mid' : 'small', g: 1, out: .25, t: [p[0] * .8, p[1] + .1, 0] });
  throwAt(7000, [.27, .21, .16, .12, .085], [[-1.1, 1.1], [-.9, 1.4], [-.6, 1]], (p, n, r) => p[1] < -.85 || hairline(...p) <= .42 ? 0 : { role: r > .19 ? 'hairBig' : r > .14 ? 'hairLong' : 'hairSmall', g: .74, out: r > .19 ? .55 : .75, t: [p[0] * 1.2 + (rnd() - .5) * .7, .75 + (rnd() - .5) * .7, -.2], lean: [n[0] * .2, .15, .25] });
  throwAt(4500, [.32, .25, .19, .135, .10], [[-1.75, 1.75], [-3.1, -1.1], [-.5, 1]], (p, n, r) => p[1] > -1.25 || p[1] < -2.95 ? 0 : { role: r > .22 ? 'chestBig' : r > .15 ? 'chestMid' : rnd() < .5 ? 'mid' : 'chestMid', g: .80, out: r > .22 ? .30 : .45, t: [p[0] * .6 + (rnd() - .5) * 1.4, 1, 0] });
  // and small change in the gaps
  throwAt(9000, [.070, .055, .042], [[-1.05, 1.05], [-1.2, 1.2], [-.3, 1.2]], (p, n, r) => p[1] < -1.2 ? 0 : { role: hairline(...p) > .5 ? 'hairSmall' : 'small', g: .84, out: .1, t: [p[0], p[1], 0] });
  // A beard hangs from the jaw in three rows.
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9 - row * 2; i++) { const a = (i - (8 - row * 2) / 2) * .235, X = sin(a) * (.70 - row * .10), Y = -.98 - row * .17 + .34 * a * a * (1 - row * .2), Z = .40 + cos(a) * (.36 + row * .04) - row * .04; add('beard', [X, Y, Z], [sin(a) * .5, -.25, 1], [sin(a) * .5 + (rnd() - .5) * .3, 1, 0], .185 - row * .012, 1); }
  return slots;
}
