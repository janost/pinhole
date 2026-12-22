'use strict';
// Things that move in or grew on the wreck, and the letters that become birds.

/** Collects skeleton-and-skin vertices: axis point, offset from it, normal, (birth, glow). */
function skin() {
  const ax = [], off = [], nor = [], bg = [], idx = [];
  const add = (a, o, n, b, g) => { ax.push(...a); off.push(...o); nor.push(...n); bg.push(b, g); return ax.length / 3 - 1; };
  return {
    idx, add,
    /** Tapered tube through pts with radii rs, births bs and glows gs. */
    tube(pts, rs, bs, gs, sides = 5, cap = true) {
      let up = Math.abs(V.norm(V.sub(pts[1], pts[0]))[1]) > .9 ? [1, 0, 0] : [0, 1, 0], prev = -1;
      pts.forEach((p, i) => {
        const t = V.norm(V.sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])), x = V.norm(V.cross(t, up)); up = V.cross(x, t);
        const at = ax.length / 3;
        for (let k = 0; k < sides; k++) { const g = k / sides * TAU, N = V.add(V.mul(x, Math.cos(g)), V.mul(up, Math.sin(g))); add(p, V.mul(N, rs[i]), N, bs[i], gs[i]); }
        if (prev >= 0) for (let k = 0; k < sides; k++) { const a = prev + k, b = prev + (k + 1) % sides, c = at + k, d = at + (k + 1) % sides; idx.push(a, b, c, b, d, c); }
        prev = at;
      });
      if (cap) { const i = pts.length - 1, t = V.norm(V.sub(pts[i], pts[i - 1])), c = add(pts[i], V.mul(t, rs[i] * .8), t, bs[i], gs[i]); for (let k = 0; k < sides; k++) idx.push(prev + k, prev + (k + 1) % sides, c); }
    },
    done: () => ({ ax: new Float32Array(ax), off: new Float32Array(off), nor: new Float32Array(nor), bg: new Float32Array(bg), idx: new Uint32Array(idx) }),
  };
}

const GROWTH = {
  // Sea fan. Branches keep to a plane and never cross.
  fan(seed) {
    const s = skin(), r = rng(seed);
    const grow = (p, a, len, rad, birth, depth) => {
      const n = 3, pts = [p], rs = [rad], bs = [birth], gs = [depth > 4 ? .5 : 0]; let q = p;
      for (let i = 1; i <= n; i++) { a += (r() - .5) * .28; q = V.add(q, [Math.sin(a) * len / n, Math.cos(a) * len / n, (r() - .5) * .025]); pts.push(q); rs.push(rad * (1 - .3 * i / n)); bs.push(birth + .13 * i / n); gs.push(depth >= 5 ? i / n : 0); }
      s.tube(pts, rs, bs, gs, 4, depth >= 6);
      if (depth < 6) { const f = depth === 0 ? .52 : .34; grow(q, a - f * (.6 + r() * .7), len * (.72 + r() * .2), rad * .68, birth + .13, depth + 1); grow(q, a + f * (.6 + r() * .7), len * (.72 + r() * .2), rad * .68, birth + .13, depth + 1); }
    };
    grow([0, -.05, 0], 0, .27, .032, 0, 0); return s.done();
  },
  // Branching bush.
  bush(seed) {
    const s = skin(), r = rng(seed);
    const grow = (p, d, len, rad, birth, depth) => {
      const pts = [p], rs = [rad], bs = [birth], gs = [0]; let q = p;
      for (let i = 1; i <= 2; i++) { d = V.norm(V.add(d, [(r() - .5) * .5, .18, (r() - .5) * .5])); q = V.add(q, V.mul(d, len / 2)); pts.push(q); rs.push(rad * (1 - .16 * i)); bs.push(birth + .1 * i); gs.push(depth >= 3 ? i / 2 : 0); }
      s.tube(pts, rs, bs, gs, 5, depth >= 3);
      if (depth < 3) { const k = depth === 0 ? 5 : 3; for (let i = 0; i < k; i++) { const a = (i + r() * .6) / k * TAU; grow(q, V.norm(V.add(V.mul(d, .75), [Math.cos(a) * .75, .1, Math.sin(a) * .75])), len * (.66 + r() * .25), rad * .68, birth + .22, depth + 1); } }
    };
    grow([0, -.05, 0], [0, 1, 0], .22, .055, 0, 0); return s.done();
  },
  anemone(seed) {
    const s = skin(), r = rng(seed);
    s.tube([[0, -.05, 0], [0, .12, 0], [0, .3, 0], [0, .38, 0]], [.2, .14, .16, .19], [0, .1, .2, .3], [0, 0, 0, .05], 10, true);
    for (let i = 0; i < 38; i++) {
      const a = i * 2.39996, ring = Math.sqrt(i / 38), lean = .25 + ring * 1.15, p0 = [Math.cos(a) * ring * .16, .38, Math.sin(a) * ring * .16], pts = [p0]; let q = p0;
      const len = .34 + r() * .14; for (let k = 1; k <= 4; k++) { const l = lean + k * .16; q = V.add(q, V.mul([Math.cos(a) * Math.sin(l), Math.cos(l), Math.sin(a) * Math.sin(l)], len / 4)); pts.push(q); }
      s.tube(pts, [.02, .018, .015, .012, .012], [.4, .5, .6, .7, .8], [0, .1, .25, .6, 1], 4, true);
    }
    return s.done();
  },
  // Sea lily: a stalk and a crown of feathered arms.
  lily(seed) {
    const s = skin(), r = rng(seed), stalk = [], n = 8; let q = [0, -.05, 0], d = [0, 1, 0];
    for (let i = 0; i <= n; i++) { stalk.push(q); d = V.norm(V.add(d, [(r() - .5) * .22, .1, (r() - .5) * .22])); q = V.add(q, V.mul(d, .13)); }
    s.tube(stalk, stalk.map((_, i) => .02 - i * .001), stalk.map((_, i) => i / n * .5), stalk.map(() => 0), 5, false);
    const top = stalk[n];
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * TAU + r() * .2, pts = [top], out = [Math.cos(a), 0, Math.sin(a)]; let p = top;
      for (let k = 1; k <= 6; k++) { const l = .35 + k * .23; p = V.add(p, [out[0] * Math.sin(l) * .085, Math.cos(l) * .085, out[2] * Math.sin(l) * .085]); pts.push(p); }
      s.tube(pts, [.014, .012, .011, .01, .008, .006, .004], pts.map((_, k) => .5 + k * .07), pts.map((_, k) => k / 6 * .8), 3, true);
      const side = [-out[2], 0, out[0]];
      for (let k = 1; k <= 6; k++) for (const sg of [-1, 1]) { const b = pts[k], t = V.add(b, V.add(V.mul(side, sg * .075 * (1.1 - k * .1)), [out[0] * .02, .03, out[2] * .02])); s.tube([b, t], [.0055, .003], [.55 + k * .07, .62 + k * .07], [.2, .9], 3, false); }
    }
    return s.done();
  },
  sponge(seed) {
    const s = skin(), r = rng(seed);
    for (let i = 0; i < 6; i++) {
      const a = r() * TAU, o = i ? .06 + r() * .13 : 0, h = .35 + r() * .5, p = [Math.cos(a) * o, -.05, Math.sin(a) * o], l = [Math.cos(a) * o * 1.6, 0, Math.sin(a) * o * 1.6], R = .045 + r() * .03;
      const at = t => V.add(p, [l[0] * t, h * t, l[2] * t]);
      s.tube([at(0), at(.35), at(.7), at(.95), at(1), at(.97), at(.8)], [R * .7, R, R * 1.15, R * 1.3, R * 1.22, R * .95, R * .85], [0, .3, .6, .8, .9, .9, .9], [0, 0, 0, .25, 1, .7, .3], 9, false);
    }
    return s.done();
  },
  barnacle() {
    const s = skin(), n = 7; const ring = (y, R, ny, g) => { const at = []; for (let k = 0; k < n; k++) { const a = k / n * TAU, q = R * (1 + .12 * Math.sin(k * 3.1)); at.push(s.add([0, 0, 0], [Math.cos(a) * q, y, Math.sin(a) * q], V.norm([Math.cos(a), ny, Math.sin(a)]), 0, g)); } return at; };
    const rs = [ring(-.1, 1, .5, 0), ring(.75, .5, .6, 0), ring(.72, .36, 1, 0), ring(.3, .2, .4, 0)];
    for (let i = 0; i < 3; i++) for (let k = 0; k < n; k++) { const a = rs[i][k], b = rs[i][(k + 1) % n], c = rs[i + 1][k], d = rs[i + 1][(k + 1) % n]; s.idx.push(a, c, b, b, c, d); }
    return s.done();
  },
  // Rusticle: iron icicle. Grows down from y = 0.
  rusticle(seed) {
    const s = skin(), r = rng(seed);
    for (let i = 0; i < 3; i++) { const x = (r() - .5) * .22, z = (r() - .5) * .12, h = .5 + r() * .5, pts = [], rs = [], bs = [], gs = []; for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push([x + (r() - .5) * .03, .06 - t * h, z + (r() - .5) * .03]); rs.push((.075 - .06 * t) * (.8 + r() * .5)); bs.push(t * .9); gs.push(0); } s.tube(pts, rs, bs, gs, 5, true); }
    return s.done();
  },
};

/** Palette slots used by plantLife. [root colour, tip colour] in linear light. */
const PALETTE = [
  [[.42, .035, .030], [.80, .16, .07]],     // crimson
  [[.55, .16, .035], [.92, .42, .12]],      // orange
  [[.50, .40, .26], [.86, .78, .62]],       // bone
  [[.20, .05, .26], [.52, .20, .55]],       // violet
  [[.45, .22, .20], [.90, .52, .46]],       // dove pink
  [[.50, .47, .39], [.80, .76, .66]],       // barnacle
  [[.20, .060, .018], [.40, .15, .045]],    // rusticle
  [[.48, .36, .06], [.86, .70, .20]],       // ochre
];

/** Decide where everything grows. Returns instance lists per species. */
function plantLife(wreck, ringPts, cable) {
  const r = rng(1914), out = {}, put = (kind, p, n, scale, col, birth) => {
    const spin = Q.axis(0, 1, 0, r() * TAU), c = V.cross([0, 1, 0], n), d = clamp(n[1], -1, 1), q = V.len(c) < 1e-4 ? (d > 0 ? [0, 0, 0, 1] : [1, 0, 0, 0]) : Q.axis(...c, Math.acos(d));
    (out[kind] ||= []).push({ p, q: Q.mul(q, spin), s: scale, col, birth, seed: r(), sway: 1 });
  };
  const pick = a => a[Math.floor(r() * a.length)];
  const colony = (p, n, big, birth) => {
    const k = r(), up = V.norm(V.add(n, [0, .9, 0])), z = Math.pow(r(), 1.6);
    if (k < .30) put(pick(['fan0', 'fan1', 'fan2']), p, up, (1.1 + z * 2.6) * big, pick([0, 0, 1, 3, 4, 7]), birth);
    else if (k < .52) put(pick(['bush0', 'bush1']), p, up, (.7 + z * 1.3) * big, pick([2, 2, 1, 4, 0]), birth);
    else if (k < .72) put('anemone', p, n, (.5 + z * 1.0) * big, pick([4, 2, 3, 1, 0]), birth);
    else if (k < .88) put('lily', p, up, (1.0 + z * 1.5) * big, pick([7, 0, 2, 4]), birth);
    else put('sponge', p, up, (.8 + z * 1.3) * big, pick([2, 7, 3]), birth);
  };

  wreck.slabs.forEach(s => {
    const q = s.restQ;
    s.rims.forEach(([x, y, N, l]) => {
      const n = Q.rot(q, N), p = s.world(x, y, 0), above = p[1] - FLOOR - seabed(p[0], p[2]); if (above < -.1) return;
      // Colonise in patches so some stretches of torn edge stay bare.
      const patch = cpuNoise(p[0] * .35 + 5, p[2] * .35 + p[1] * .3);
      if (n[1] > .25 && r() < (patch > .05 ? .42 : .05) * Math.min(1, l / 8)) colony(p, n, .9, .25 + r() * .45);
      if (n[1] < .2 && r() < .55 * l / 10) put('rusticle', V.add(p, V.mul(n, .05)), [0, 1, 0], .5 + Math.pow(r(), 2) * 2.4, 6, r() * .5);
      if (r() < .5) put('barnacle', V.add(p, V.mul(Q.rot(q, [0, 1, 0]), (r() - .5) * THICK)), n, .05 + r() * .09, 5, r() * .6);
    });
    // Faces. Lettering stays mostly clear, the way a reef keeps off polished metal.
    const area = s.pts.length;
    for (let i = 0; i < area * .75; i++) {
      const [x, y] = pick(s.pts), back = r() < .35, side = back ? -1 : 1, n = Q.rot(q, [0, side, 0]), p = s.world(x + (r() - .5) * 10, y + (r() - .5) * 10, side * THICK / 2), above = p[1] - FLOOR - seabed(p[0], p[2]); if (above < 0) continue;
      const cl = cpuNoise(x * .03 + 3 + s.cx, y * .03 + s.cy);
      if (cl > .18 || r() < .08) for (let k = 0; k < 2; k++) put('barnacle', s.world(x + (r() - .5) * 14, y + (r() - .5) * 14, side * THICK / 2), n, .035 + Math.pow(r(), 2) * .1, 5, .1 + r() * .6);
      const margin = x < 24 || x > 736 || Math.abs(x - 537) < 10 || y > 985 || (x > 330 && y < 112);
      if (r() < (back ? .05 : margin ? .07 : .006)) colony(p, n, margin || back ? .75 : .4, .3 + r() * .5);
    }
  });
  // Mud between the pieces.
  for (let i = 0; i < 1500; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 62, x = Math.cos(a) * d, z = Math.sin(a) * d - 12; if (cpuFbm(x * .05 + 70, z * .05, 3) < .08 - .1 * (d < 26)) continue;
    colony([x, FLOOR + seabed(x, z), z], [0, 1, 0], .8 + r() * .5, .35 + r() * .55);
  }
  ringPts.forEach(([p, n]) => { const ab = p[1] - FLOOR - seabed(p[0], p[2]); if (ab < 0) return; if (n[1] > .1 && r() < .30) colony(p, n, .9, .3 + r() * .5); if (n[1] < -.2 && r() < .5) put('rusticle', p, [0, 1, 0], .6 + r() * 1.8, 6, r() * .5); if (r() < .35) put('barnacle', p, n, .06 + r() * .1, 5, r() * .6); });
  cable.forEach((p, i) => { if (Math.abs(p[0]) > 60) return; for (let k = 0; k < 2; k++) { const a = r() * Math.PI, n = [Math.cos(a) * .7, Math.sin(a), Math.cos(a) * .7]; if (r() < .7) put('barnacle', V.add(p, V.mul(V.norm(n), .22)), V.norm(n), .04 + r() * .07, 5, r() * .6); } if (r() < .09) colony(p, [0, 1, 0], .6, .4 + r() * .4); });
  return out;
}

/** A turtledove drawn as lines of text. Returns glyph slots: position, reading direction, up, wing arm, tint. */
function doveSlots() {
  const out = [], STEP = .185;
  const line = (p, d, len, upv, arm, tint, skip = 0) => { d = V.norm(d); for (let s = skip; s < len; s += STEP) out.push({ p: V.add(p, V.mul(d, s)), R: d, U: upv, arm: typeof arm === 'function' ? arm(s / len) : arm, tint: tint(s / len) }); };
  const plain = () => .15;
  for (const sd of [-1, 1]) {
    const inWing = d => V.norm(V.cross([0, 1, 0], d));
    const outer = () => sd * 1.5, inner = () => sd * .5;
    // Primaries fan out from the wrist, the longest at the leading edge.
    for (let i = 0; i < 11; i++) {
      const t = i / 10, a = lerp(.10, 1.28, t), len = lerp(4.5, 2.35, Math.pow(t, .8)) * (i === 0 ? .93 : 1), root = [sd * lerp(3.15, 2.62, t), .18, lerp(1.62, 1.12, t)], d = [sd * Math.cos(a), 0, -Math.sin(a)];
      line(root, d, len, inWing(d), outer, u => u > .86 ? .55 : .05); if (i < 10) line(V.add(root, [0, -.03, -.07]), [sd * Math.cos(a + .055), 0, -Math.sin(a + .055)], len * .94, inWing(d), outer, u => .02, .1);
    }
    for (let i = 0; i < 13; i++) {
      const t = i / 12, x = lerp(2.62, .5, t), a = lerp(1.34, 1.62, t), d = [sd * Math.cos(a), 0, -Math.sin(a)], root = [sd * x, .18, lerp(1.1, .75, t)];
      line(root, d, lerp(2.3, 1.75, t), inWing(d), inner, u => u > .8 ? .5 : .08);
    }
    // Scalloped coverts, two rows above the flight feathers.
    for (const [n, off, len, y] of [[17, .28, 1.15, .24], [15, .5, .62, .29]]) for (let i = 0; i < n; i++) {
      const t = i / (n - 1), x = lerp(3.3, .5, t), a = lerp(.75, 1.6, Math.min(1, t * 1.6)), d = [sd * Math.cos(a), 0, -Math.sin(a)], root = [sd * x, y, lerp(1.62, .95, Math.pow(t, .9)) + off * .12];
      line(root, d, len, inWing(d), x > 2.62 ? outer : inner, u => u > .7 ? .75 : .2);
    }
    // Leading edge.
    for (const y of [.2, .28]) { line([sd * .4, y, 1.02], [sd * 1, 0, .16], 2.24, [0, 0, 1], inner, plain); line([sd * 2.62, y, 1.4], [sd * 1, 0, .30], .85, [0, 0, 1], outer, plain); }
  }
  // Body: rows of text from beak to rump.
  const prof = z => { const k = [[-1.9, .16], [-1.4, .36], [-.7, .62], [.2, .78], [.9, .70], [1.45, .46], [1.75, .40], [2.15, .43], [2.45, .34], [2.62, .14], [2.95, .03]]; let i = 0; while (i < k.length - 2 && z > k[i + 1][0]) i++; const t = clamp((z - k[i][0]) / (k[i + 1][0] - k[i][0])); return lerp(k[i][1], k[i + 1][1], t * t * (3 - 2 * t)); };
  const lift = z => z > 1.2 ? (z - 1.2) * .32 : 0;
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * TAU + .13; for (let z = 2.9 - (i % 2) * .09; z > -1.9; z -= STEP) {
      const R = prof(z); if (R < .2 && i % 3) continue; const n = [Math.cos(a), Math.sin(a) * .94, 0], R2 = prof(z - .1), d = V.norm([n[0] * (R2 - R) / .1, n[1] * (R2 - R) / .1, -1]);
      const patch = z > 1.35 && z < 1.85 && Math.abs(Math.sin(a)) < .62; out.push({ p: [n[0] * R, n[1] * R + lift(z), z], R: d, U: V.norm(V.cross(d, n)), arm: 0, tint: patch ? ((i + Math.round(z / STEP)) % 2 ? 1 : 0) : Math.sin(a) < -.3 ? .45 : .15 });
    }
  }
  // Tail, white at the rim.
  for (let i = 0; i < 13; i++) { const t = i / 12 * 2 - 1, a = t * .42, d = [Math.sin(a), -.03, -Math.cos(a)]; for (const o of [0, .09]) line([t * .22 + o * Math.cos(a), .06 - Math.abs(t) * .05, -1.45], d, 2.75 - Math.abs(t) * .45, V.norm(V.cross([0, 1, 0], d)), 0, u => u > .8 ? 1 : .08); }
  return out;
}

/** Sperm whale, nose at x = .5, flukes at x = -.5. */
function buildWhale() {
  const pos = [], nor = [], uv = [], idx = [], n = 46, m = 26;
  const key = [[-.5, .006, .010], [-.44, .012, .010], [-.34, .028, .020], [-.2, .056, .046], [-.05, .080, .072], [.1, .090, .080], [.22, .092, .076], [.34, .090, .066], [.44, .082, .056], [.485, .064, .044], [.5, .03, .02]];
  const at = x => { let i = 0; while (i < key.length - 2 && x > key[i + 1][0]) i++; let t = (x - key[i][0]) / (key[i + 1][0] - key[i][0]); t = t * t * (3 - 2 * t) * .5 + t * .5; return [lerp(key[i][1], key[i + 1][1], t), lerp(key[i][2], key[i + 1][2], t)]; };
  for (let i = 0; i <= n; i++) {
    const x = lerp(-.5, .5, i / n), [h, w] = at(x);
    for (let k = 0; k <= m; k++) {
      const a = k / m * TAU, c = Math.cos(a), s = Math.sin(a); let y = s * h, z = c * w;
      if (x > .12 && s < -.35) { const jaw = smooth(.12, .3, x) * smooth(-.35, -.75, s); z *= 1 - jaw * .62; y *= 1 - .22 * smooth(.38, .5, x); }
      y += .016 * Math.exp(-(((x + .18) / .03) ** 2)) * Math.max(s, 0) + .008 * Math.exp(-(((x + .26) / .02) ** 2)) * Math.max(s, 0) + (x > .1 ? .006 : 0);
      pos.push(x, y, z); uv.push(i / n, k / m); nor.push(0, 0, 0);
      if (i < n && k < m) { const q = i * (m + 1) + k; idx.push(q, q + m + 1, q + 1, q + 1, q + m + 1, q + m + 2); }
    }
  }
  const slab = (outline, y, thick) => { // flat fin: outline in xz, or any [x,y,z] list, fanned from its centroid
    for (const sg of [1, -1]) { const b = pos.length / 3, c = outline.reduce((a, p) => V.add(a, p), [0, 0, 0]).map(v => v / outline.length); pos.push(c[0], c[1] + sg * thick, c[2]); uv.push(0, 0); nor.push(0, 0, 0); outline.forEach(p => { pos.push(...p); uv.push(0, 0); nor.push(0, 0, 0); }); for (let i = 0; i < outline.length; i++) { const j = (i + 1) % outline.length; sg > 0 ? idx.push(b, b + 1 + i, b + 1 + j) : idx.push(b, b + 1 + j, b + 1 + i); } }
  };
  for (const sd of [-1, 1]) {
    slab([[-.455, 0, 0], [-.475, 0, sd * .035], [-.51, 0, sd * .085], [-.555, 0, sd * .128], [-.572, 0, sd * .135], [-.560, 0, sd * .09], [-.545, 0, sd * .045], [-.528, 0, 0]], 0, .006);
    slab([[.10, -.050, sd * .060], [.075, -.066, sd * .085], [.03, -.085, sd * .112], [.005, -.088, sd * .110], [.02, -.066, sd * .075], [.05, -.050, sd * .062]], 0, .006);
  }
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]].map(q => q * 3), p = q => [pos[q], pos[q + 1], pos[q + 2]], N = V.cross(V.sub(p(b), p(a)), V.sub(p(c), p(a))); for (const q of [a, b, c]) for (let d = 0; d < 3; d++) nor[q + d] += N[d]; }
  for (let i = 0; i <= n; i++) { const a = i * (m + 1) * 3, b = (i * (m + 1) + m) * 3; for (let d = 0; d < 3; d++) { const s = nor[a + d] + nor[b + d]; nor[a + d] = nor[b + d] = s; } }
  for (let i = 0; i < nor.length; i += 3) { const N = V.norm([nor[i], nor[i + 1], nor[i + 2]]); nor[i] = N[0]; nor[i + 1] = N[1]; nor[i + 2] = N[2]; }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint32Array(idx) };
}

/** Jellyfish: bell then tentacles. w marks which is which. */
function buildJelly() {
  const p = [], idx = [], n = 9, m = 22, r = rng(5);
  for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) { const t = i / n * 1.62, a = k / m * TAU, R = Math.sin(t) * (1 + .035 * Math.sin(a * 11) * (i / n)); p.push(Math.cos(a) * R, Math.cos(t) * .82, Math.sin(a) * R, 0); if (i < n && k < m) { const q = i * (m + 1) + k; idx.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1); } }
  for (let k = 0; k < 26; k++) { const inner = k < 7, a = k * 2.4, R = inner ? .12 + r() * .18 : .97, L = inner ? 2.2 : 3.2 + r() * 2.4, w = inner ? .10 : .016, seg = 12, b = p.length / 4; for (let i = 0; i <= seg; i++) { const y = -.05 - L * i / seg, ww = w * (1 - .7 * i / seg) * (inner ? 1 + .5 * Math.sin(i * 2.2) : 1); p.push(Math.cos(a) * R - Math.sin(a) * ww, y, Math.sin(a) * R + Math.cos(a) * ww, 1, Math.cos(a) * R + Math.sin(a) * ww, y, Math.sin(a) * R - Math.cos(a) * ww, 1); if (i < seg) { const q = b + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } }
  return { p: new Float32Array(p), idx: new Uint32Array(idx) };
}

/** Four fish, as people used to type them. */
function drawGlyphFish() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 512); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  ['><>', "><(((o>", '>=>', "><)))'>"].forEach((t, i) => { g.font = `bold ${t.length > 3 ? 58 : 118}px "Courier New", "DejaVu Sans Mono", monospace`; const w = g.measureText(t).width; g.save(); g.translate(128, i * 128 + 64); g.scale(Math.min(1.5, 246 / w), 1.15); g.fillText(t, 0, 0); g.restore(); });
  return c;
}

/** The webring's name, for the riveted band. */
function drawRingText() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 128); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = 'bold 84px "Trebuchet MS", Verdana, "DejaVu Sans", sans-serif';
  const t = '<< prev   cable ships webring   next >>   ', w = g.measureText(t).width; g.scale(2048 / w, 1); g.fillText(t, 0, 66); return c;
}
