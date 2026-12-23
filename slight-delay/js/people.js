import { Builder } from './build.js';

// Colour slots. A person's vertex colour holds a slot, the instance holds the actual colours.
const S = { coat: 0, hat: 1, skin: 2, dark: 3, hair: 4, brolly: 5, case: 6, trim: 7, handle: 8 };
// Bones, in uv.x.
const B = { body: 0, head: 1, armLU: 2, armLF: 3, armRU: 4, armRF: 5, legLU: 6, legLF: 7, legRU: 8, legRF: 9, brolly: 10, case: 11 };
const slot = s => s << 16;

/* One figure, facing +z, 1.75 m tall. His left is +x.
   kind: man, bowler, woman, wide, porter, child. q: detail, 1 for up close, 2 for far away. */
export function person(kind, q = 1) {
  const b = new Builder(), seg = n => Math.max(4, Math.round(n / q));
  const lady = kind === 'woman' || kind === 'wide' || kind === 'her', part = (s, bone) => b.set(slot(s), 0, [bone, 0]);

  // Coat: a loft of ellipses. [y, half width, half depth, forward offset]
  const coat = lady
    ? [[.36, .285, .27, .0], [.55, .245, .22, 0], [.8, .2, .175, 0], [.98, .165, .14, 0], [1.06, .15, .125, .003], [1.2, .17, .14, .012], [1.32, .185, .13, .008], [1.4, .165, .1, 0], [1.44, .11, .08, -.004], [1.49, .062, .062, 0], [1.52, .052, .055, 0]]
    : kind === 'porter'
      ? [[.74, .205, .15, 0], [.9, .19, .14, 0], [1.02, .185, .135, 0], [1.2, .205, .145, .006], [1.33, .215, .135, .004], [1.41, .19, .105, 0], [1.45, .12, .08, -.004], [1.5, .064, .064, 0], [1.53, .055, .058, 0]]
      : [[.4, .245, .19, .0], [.62, .225, .175, 0], [.85, .205, .16, 0], [1.0, .195, .15, 0], [1.2, .213, .15, .008], [1.33, .222, .138, .005], [1.41, .2, .108, 0], [1.45, .125, .082, -.004], [1.5, .064, .064, 0], [1.53, .055, .058, 0]];
  const at = v => {
    const n = coat.length - 1, x = Math.min(1, Math.max(0, v)) * n, k = Math.min(n - 1, Math.floor(x + 1e-9)), t = x - k;
    const g = i => coat[Math.max(0, Math.min(n, i))];
    // Catmull-Rom, so the silhouette is a curve and not a stack of cones.
    return [0, 1, 2, 3].map(i => { const [a, c, d, e] = [g(k - 1)[i], g(k)[i], g(k + 1)[i], g(k + 2)[i]]; return .5 * (2 * c + (d - a) * t + (2 * a - 5 * c + 4 * d - e) * t * t + (3 * c - a - 3 * d + e) * t * t * t); });
  };
  part(S.coat, B.body).grid(seg(22), seg(20), (u, v) => {
    const [y, rx, rz, oz] = at(v), a = -u * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = .8;
    const fold = 1 + Math.max(0, .95 - y) * (lady ? .1 : .05) * Math.cos(a * (lady ? 9 : 5) + 1);
    return [Math.sign(c) * Math.abs(c) ** e * rx * fold, y, Math.sign(s) * Math.abs(s) ** e * rz * fold + oz];
  });
  // Underside, so that nobody is hollow from below.
  part(S.dark, B.body).ellipsoid(0, coat[0][0] + .02, 0, coat[0][1] * .93, .05, coat[0][2] * .93, seg(14), 3);
  if (lady) {
    // Fur collar and cuffs.
    part(S.trim, B.body).grid(seg(16), seg(8), (u, v) => { const a = u * Math.PI * 2, w = v * Math.PI * 2, r = .034 + .004 * Math.cos(a * 7); return [Math.cos(a) * (.088 + r * Math.cos(w)), 1.455 - Math.sin(a) * .025 + r * Math.sin(w), Math.sin(a) * (.082 + r * Math.cos(w))]; }, { flip: true });
  } else if (kind !== 'porter') {
    // Turned-up collar.
    part(S.coat, B.body).grid(seg(16), 2, (u, v) => { const a = u * Math.PI * 2; return [Math.cos(a) * (.082 + v * .022), 1.45 + v * .075 - Math.sin(a) * .025, Math.sin(a) * (.08 + v * .02) - .008]; }, { flip: true });
  }

  // Legs.
  for (const [s, up, lo] of [[1, B.legLU, B.legLF], [-1, B.legRU, B.legRF]]) {
    const x = .09 * s, r = lady ? .05 : .078, r2 = lady ? .034 : .066;
    part(lady ? S.skin : S.dark, up).tube([[x, .92, 0], [x, .7, 0], [x, .47, 0]], v => r + (r2 - r) * v * .5, seg(8));
    part(lady ? S.skin : S.dark, lo).tube([[x, .5, 0], [x, .36, -.004], [x, .2, -.004], [x, .07, 0]], v => lady ? .043 - .02 * v + .006 * Math.sin(v * 3) : r2 + .006 * v, seg(8));
    part(S.dark, lo).ellipsoid(x, .045, .05, .044, .045, .125, seg(8), seg(6));
    if (lady) b.box(x, .02, -.05, .03, .05, .03);
  }

  // Arms. The hands hang at (±.26, .83, .04).
  for (const [s, up, lo] of [[1, B.armLU, B.armLF], [-1, B.armRU, B.armRF]]) {
    const x = (lady ? .195 : .225) * s, k = lady ? .85 : 1;
    part(S.coat, up).tube([[x * .55, lady ? 1.372 : 1.385, 0], [x * .86, lady ? 1.345 : 1.358, 0], [x + .008 * s, 1.275, -.006], [x + .026 * s, 1.19, -.01], [x + .032 * s, 1.1, -.012]], v => (.022 + .040 * Math.min(1, v * 3.0) - .012 * v) * k, seg(9)).ellipsoid(x + .032 * s, 1.105, -.012, .05 * k, .05 * k, .05 * k, seg(8), seg(5));
    part(S.coat, lo).tube([[x + .032 * s, 1.11, -.012], [x + .036 * s, .98, .004], [x + .034 * s, .875, .018]], v => (.049 - .006 * v) * k, seg(9));
    if (lady) part(S.trim, lo).ellipsoid(x + .034 * s, .885, .017, .052, .032, .052, seg(9), seg(5));
    part(S.skin, lo).ellipsoid(x + .032 * s, .83, .026, .024, .055, .036, seg(8), seg(5));
  }

  // Head. The face is painted by the shader; the nose is real.
  part(S.skin, B.head).grid(seg(18), seg(12), (u, v) => {
    const a = -u * Math.PI * 2, t = (v - .5) * Math.PI, c = Math.cos(t), y = Math.sin(t), jaw = y < 0 ? 1 - .24 * y * y : 1;
    return [Math.cos(a) * c * .083 * jaw, 1.635 + y * .118, Math.sin(a) * c * (.1 - .008 * (y < 0 ? -y : 0)) + .008 + (y < 0 ? .008 * -y : 0)];
  });
  part(S.skin, B.head).ellipsoid(0, 1.622, .113, .0125, .02, .021, seg(8), seg(6));
  part(S.skin, B.body).tube([[0, 1.46, -.004], [0, 1.56, .004]], .047, seg(10));
  const hat = (prof, dz = 0, sx = 1, sz = 1.12, bend = null) => {
    const n = prof.length - 1;
    part(S.hat, B.head).grid(seg(22), n, (u, v) => {
      const k = Math.min(n - 1, Math.floor(v * n + 1e-9)), t = v * n - k, r = prof[k][0] + (prof[k + 1][0] - prof[k][0]) * t, a = -u * Math.PI * 2;
      let y = prof[k][1] + (prof[k + 1][1] - prof[k][1]) * t;
      const x = Math.cos(a) * r * sx, z = Math.sin(a) * r * sz;
      if (bend) y += bend(x, z, r, a, y);
      return [x, y, z + dz];
    });
  };
  const band = (r, y) => part(S.trim, B.head).grid(seg(18), 1, (u, v) => { const a = -u * Math.PI * 2; return [Math.cos(a) * r, y + v * .03, Math.sin(a) * r * 1.12 + .004]; });
  if (lady) {
    // Bobbed hair.
    part(S.hair, B.head).grid(seg(18), seg(9), (u, v) => {
      const a = -u * Math.PI * 2, t = -1.0 + v * 2.55, c = Math.cos(t), s = Math.sin(a), front = Math.max(0, s);
      return [Math.cos(a) * c * .101, 1.645 + Math.sin(t) * .125 + front * front * (t < .5 ? .085 * (1 - v) : 0), s * c * (.108 - front * .012) - .006 - front * .03 * (1 - v)];
    });
    if (kind === 'her') for (const s of [-1, 1]) part(S.hair, B.head).ellipsoid(s * .082, 1.605, .022, .024, .055, .04, 14, 10);
  } else part(S.hair, B.head).ellipsoid(0, 1.65, -.018, .09, .1, .1, seg(14), seg(8));
  if (kind === 'man' || kind === 'child') hat([[.092, 1.695], [.165, 1.69], [.168, 1.697], [.096, 1.708], [.092, 1.76], [.085, 1.81], [.055, 1.822], [0, 1.806]], .004, 1, 1.12, (x, z, r) => r > .12 ? -z * .1 + x * x * .5 : r < .09 && r > .001 ? -Math.abs(z) * .02 : 0), band(.0965, 1.708);
  if (kind === 'bowler') hat([[.092, 1.7], [.14, 1.698], [.145, 1.71], [.097, 1.708], [.098, 1.76], [.09, 1.805], [.065, 1.838], [.03, 1.852], [0, 1.855]], .004, 1, 1.12, (x, z, r) => r > .12 ? x * x * 1.1 : 0), band(.099, 1.708);
  if (kind === 'woman' || kind === 'her') hat([[.112, 1.638], [.128, 1.632], [.13, 1.638], [.108, 1.665], [.106, 1.71], [.1, 1.76], [.078, 1.795], [.04, 1.812], [0, 1.816]], .0, 1, 1.08, (x, z, r) => r > .105 ? (z > 0 ? z * .22 : z * .06) : 0), band(.1085, 1.668);
  if (kind === 'wide') hat([[.1, 1.69], [.2, 1.675], [.235, 1.665], [.236, 1.672], [.11, 1.705], [.105, 1.75], [.09, 1.785], [.05, 1.8], [0, 1.8]], -.01, 1, 1.05, (x, z, r) => r > .15 ? -x * .16 - z * .05 : 0), band(.111, 1.705);
  if (kind === 'porter') hat([[.09, 1.69], [.098, 1.692], [.1, 1.725], [.122, 1.765], [.118, 1.785], [.05, 1.795], [0, 1.797]], .0, 1, 1.12, (x, z) => z * .12), part(S.dark, B.head).grid(seg(12), 2, (u, v) => { const a = (.15 + u * .7) * Math.PI; return [Math.cos(a) * (.098 + v * .02), 1.7 - v * .022, Math.sin(a) * (.108 + v * .06)]; }, { flip: true });

  // Umbrella: shaft from the hand, canopy given as (angle, along the rib) for the shader to fold and unfold.
  part(S.handle, B.brolly).tube([[0, -.1, .06], [0, -.14, .04], [0, -.13, 0], [0, -.06, 0], [0, .4, 0], [0, .88, 0]], v => v < .5 ? .011 : .007, seg(6));
  const ribs = 8, sub = q === 1 ? 4 : 2, rows = q === 1 ? 7 : 3, base = b.pos.length / 3;
  b.set(slot(S.brolly), 0);
  for (let j = 0; j <= rows; j++) for (let i = 0; i < ribs * sub; i++) for (const e of [0, 1]) {
    // uv.x above 100 marks the canopy: 100 + segment.
    const seg = Math.floor(i / sub);
    b.u = [100 + seg, 0];
    b.v([(i + e) / (ribs * sub), j / rows, (i + e - seg * sub) / sub], [0, 1, 0]);
  }
  const row = ribs * sub * 2;
  for (let j = 0; j < rows; j++) for (let i = 0; i < ribs * sub; i++) { const a = base + j * row + i * 2; b.idx.push(a, a + 1, a + row + 1, a, a + row + 1, a + row); }

  // Suitcase in the left hand.
  if (kind === 'man' || kind === 'woman' || kind === 'porter' || kind === 'her') {
    const x = lady ? .235 : .262;
    part(S.case, B.case).box(x, .52, .03, .16, .4, .58);
    part(S.handle, B.case).box(x, .52, -.12, .166, .406, .035).box(x, .52, .18, .166, .406, .035);
    b.tube([[x, .72, -.05], [x, .78, -.03], [x, .78, .09], [x, .72, .11]], .011, 5);
  }
  return b;
}
