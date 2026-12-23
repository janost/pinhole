// Works out where every hole in the stone goes. Runs in workers, one day at a time (and in node, for workshop/preview.js).
//
// The stone is a slab standing in the plane z = 0, y up, x to the west, z to the north. A hole is a point on the north
// face and a step: the moment of the year when the Sun is straight behind it. There are 30 steps to a second of film.
'use strict';
const STONE = [[-6.8, -.6], [-7.0, 2.6], [-6.8, 5.6], [-7.2, 8.8], [-7.1, 12.4], [-6.5, 15.8], [-6.2, 18.6], [-5.3, 20.3], [-3.5, 20.95], [-1.7, 20.35], [.5, 20.0], [2.2, 19.0], [4.0, 18.7], [5.7, 17.5], [6.3, 15.6], [6.75, 13.0], [7.25, 10.4], [7.05, 7.6], [7.4, 4.6], [7.15, 1.9], [7.3, -.6]];
const UX = 8.192, KU = 4000, KV = 2700;

const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
};
const { sin, cos, sqrt, min, max, abs, ceil, PI } = Math, TAU = PI * 2;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
const curve = (k, t) => { const n = k.length - 1, x = clamp(t) * n, i = min(n - 1, x | 0), f = x - i, p = j => k[clamp(j, 0, n)]; return p(i) + .5 * f * (p(i + 1) - p(i - 1) + f * (2 * p(i - 1) - 5 * p(i) + 4 * p(i + 1) - p(i + 2) + f * (3 * (p(i) - p(i + 1)) + p(i + 2) - p(i - 1)))); };
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Signed distance to the outline of the stone, negative inside.
function outline(x, y) {
  let d = 1e9, inside = false;
  for (let i = 0, j = STONE.length - 1; i < STONE.length; j = i++) {
    const [ax, ay] = STONE[i], [bx, by] = STONE[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)); d = min(d, Math.hypot(wx - ex * t, wy - ey * t));
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -d : d;
}
const solid = (() => { const W = 170, H = 220, G = new Uint8Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) G[j * W + i] = outline(i * .1 - 8.5, j * .1) < -.24 ? 1 : 0; return (x, y) => { const i = (x + 8.55) * 10 | 0, j = (y + .05) * 10 | 0; return i >= 0 && j >= 3 && i < W && j < H && G[j * W + i]; }; })();

// n spots, evenly scattered over a w by h strip that joins up along h. As a list of [0..1, 0..1].
function scatter(n, w, h, r) {
  const X = new Float32Array(n), Y = new Float32Array(n);
  for (let i = 0; i < n; i++) { let best = -1; for (let c = 0; c < 7; c++) { const x = r() * w, y = r() * h; let d = min(x, w - x) ** 2 * 5; for (let j = 0; j < i && d > best; j++) { let e = abs(Y[j] - y); if (e > h / 2) e = h - e; const f = X[j] - x, g = f * f + e * e; if (g < d) d = g; } if (d > best) { best = d; X[i] = x; Y[i] = y; } } }
  return Array.from(X, (x, i) => [x / w, Y[i] / h]);
}

// ── bodies ── radii are fractions of a grown-up's height. Torso rings run from the seat to the collar: half width, half depth.
const J = Object.fromEntries(['hips', 'lHip', 'lKnee', 'lFoot', 'lToe', 'lTip', 'rHip', 'rKnee', 'rFoot', 'rToe', 'rTip', 'spine', 'chest', 'neck', 'head', 'crown', 'lArm', 'lElbow', 'lHand', 'lFinger', 'rArm', 'rElbow', 'rHand', 'rFinger'].map((k, i) => [k, i]));
const BUILD = {
  man:   { w: [.062, .094, .082, .096, .112, .072], d: [.05, .066, .056, .068, .062, .036], limb: 1 },
  woman: { w: [.066, .102, .070, .083, .095, .056], d: [.056, .072, .052, .068, .054, .032], limb: .9 },
  teen:  { w: [.056, .084, .068, .080, .092, .054], d: [.046, .060, .048, .058, .052, .032], limb: .86 },
  child: { w: [.060, .084, .076, .078, .086, .050], d: [.052, .066, .062, .060, .052, .032], limb: .92 },
  baby:  { w: [.082, .108, .106, .094, .090, .050], d: [.088, .096, .092, .076, .064, .034], limb: 1.3 },
  old:   { w: [.064, .098, .088, .090, .096, .054], d: [.054, .070, .070, .072, .062, .034], limb: .92 }
};
const LIMBS = [ // from, to, radius at each end, group
  ['lHip', 'lKnee', .050, .034, 1], ['lKnee', 'lFoot', .034, .019, 1], ['lFoot', 'lTip', .020, .015, 1], ['rHip', 'rKnee', .050, .034, 2], ['rKnee', 'rFoot', .034, .019, 2], ['rFoot', 'rTip', .020, .015, 2],
  ['lArm', 'lElbow', .029, .023, 3], ['lElbow', 'lHand', .022, .014, 3], ['lHand', 'lFinger', .017, .012, 3], ['rArm', 'rElbow', .029, .023, 4], ['rElbow', 'rHand', .022, .014, 4], ['rHand', 'rFinger', .017, .012, 4], ['neck', 'head', .030, .030, 0]].map(([a, b, r0, r1, g]) => ({ a: J[a], b: J[b], r0, r1, g, calf: r0 === .034 }));

// One person: a fixed set of spots on the skin, which are then followed through the whole film.
function makePerson(p, joints, quality, r) {
  const b = BUILD[p.kind], sizes = Array.isArray(p.size) ? p.size : null, S0 = sizes ? sizes[0] : p.size, spots = [], per = quality * 2000 * Math.pow(S0 / 9.6, .8);
  const cover = (w, h, f) => { for (const [a, c] of scatter(Math.round(w * h * per), w, h, r)) spots.push({ rank: r(), t: a, th: c * TAU, z: a * 2 - 1, u: c, ...f }); };
  LIMBS.forEach((l, i) => cover(V.len(V.sub(joints(0, l.b), joints(0, l.a))) / S0 + l.r1, (l.r0 + l.r1) * b.limb * PI, { k: 0, l: i, r0: l.r0 * b.limb, r1: l.r1 * b.limb, g: l.g }));
  cover(.30, .085 * TAU, { k: 1, g: 0 });
  const hl = V.len(V.sub(joints(0, J.crown), joints(0, J.head))) / S0, ball = (R, f) => cover(R * 2, R * TAU, f);
  ball(hl * .88, { k: 2, g: 5 }); if (p.hair === 'bun') ball(hl * .42, { k: 3, g: 6 });
  for (const e of [-1, 1]) cover(hl * .42, hl * .5, { k: 7, e, g: 8 }); cover(hl * .34, hl * .5, { k: 8, g: 5 });
  const tails = p.hair === 'tail' ? [0] : p.hair === 'tail2' ? [-1, 1] : []; tails.forEach((s, i) => cover(.2, .024 * TAU, { k: 4, tail: i, g: 6 }));
  if (p.skirt) cover(p.skirt === 2 ? .34 : .24, .74, { k: 5, g: 7 }); if (p.veil) cover(.34, .3, { k: 6, g: 6 });
  return { p, b, spots, sizeAt: i => sizes ? sizes[min(i, sizes.length - 1)] : S0, S0, hl, joints, cloth: p.skirt ? skirt(p, joints, S0, b) : null, tails: tails.map(s => tail(p, joints, S0, hl, s)), veil: p.veil ? veil(p, joints, S0, hl) : null };
}
function frames(joints, f) { // the axes of the hips, the shoulders and the head
  const g = i => joints(f, i), hipX = V.norm(V.sub(g(J.lHip), g(J.rHip))), shX = V.norm(V.sub(g(J.lArm), g(J.rArm))), up = V.norm(V.sub(g(J.neck), g(J.hips)));
  const hUp = V.norm(V.sub(g(J.crown), g(J.neck))), hZ = V.norm(V.cross(shX, hUp)); return { hipX, shX, up, hUp, hZ, hX: V.cross(hUp, hZ) };
}
// A skirt: a ring of springs hung from the waist, with the legs inside it. Runs once, for the whole day.
const SA = 22, SR = 8;
function skirt(p, joints, S, b) {
  const len = (p.skirt === 2 ? .335 : .235) * S, n = p.n, out = new Float32Array(n * SA * SR * 3), P = new Float32Array(SA * SR * 3), O = new Float32Array(SA * SR * 3), g = 9.8 * S / 1.75, SUB = 5, dt = 1 / 30 / SUB, seg = len / (SR - 1);
  const pin = (f, a) => { const i = Math.min(n - 2, f | 0), t = f - i, J0 = k => V.mix(joints(i, k), joints(i + 1, k), t), x = V.norm(V.sub(J0(J.lHip), J0(J.rHip))), up = V.norm(V.sub(J0(J.spine), J0(J.hips))), z = V.norm(V.cross(x, up)), c = V.add(J0(J.hips), up, .055 * S), th = a / SA * Math.PI * 2; return V.add(V.add(c, x, Math.cos(th) * b.w[1] * .86 * S), z, Math.sin(th) * b.d[1] * .98 * S); };
  for (let a = 0; a < SA; a++) for (let r = 0; r < SR; r++) { const q = pin(0, a), c = joints(0, J.hips), k = (a * SR + r) * 3, fl = 1 + r * .11; P[k] = c[0] + (q[0] - c[0]) * fl; P[k + 1] = q[1] - r * seg; P[k + 2] = c[2] + (q[2] - c[2]) * fl; }
  O.set(P);
  const ring = r => 2 * Math.PI * ((b.w[1] + b.d[1]) / 2 * .92 * S + r * seg * .42) / SA;
  const link = (i, j, L, soft) => { const dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2], d = sqrt(dx * dx + dy * dy + dz * dz) || 1, e = (d - L) / d * .5 * soft; P[i] += dx * e; P[i + 1] += dy * e; P[i + 2] += dz * e; P[j] -= dx * e; P[j + 1] -= dy * e; P[j + 2] -= dz * e; };
  const near = (k, A, B, r0, r1) => {
    const ex = B[0] - A[0], ey = B[1] - A[1], ez = B[2] - A[2]; let h = ((P[k] - A[0]) * ex + (P[k + 1] - A[1]) * ey + (P[k + 2] - A[2]) * ez) / (ex * ex + ey * ey + ez * ez); h = h < 0 ? 0 : h > 1 ? 1 : h;
    const dx = P[k] - A[0] - ex * h, dy = P[k + 1] - A[1] - ey * h, dz = P[k + 2] - A[2] - ez * h, d = sqrt(dx * dx + dy * dy + dz * dz) || 1, r = r0 + (r1 - r0) * h;
    if (d < r) { const m = r / d; P[k] = A[0] + ex * h + dx * m; P[k + 1] = A[1] + ey * h + dy * m; P[k + 2] = A[2] + ez * h + dz * m; }
  }, RL = Array.from({ length: SR }, (_, r) => ring(r));
  for (let f = -16; f < n; f++) {
    for (let s = 0; s < SUB; s++) {
      const F = clamp(f + s / SUB, 0, n - 1.001), i = F | 0, t = F - i, g2 = k => V.mix(joints(i, k), joints(i + 1, k), t), lh = g2(J.lHip), lk = g2(J.lKnee), lf = g2(J.lFoot), rh = g2(J.rHip), rk = g2(J.rKnee), rf = g2(J.rFoot), floor = min(lf[1], rf[1]) - .03 * S, pins = Array.from({ length: SA }, (_, a) => pin(F, a));
      for (let k = 0; k < P.length; k++) { const v = clamp((P[k] - O[k]) * .985, -S * .05, S * .05); O[k] = P[k]; P[k] += v - (k % 3 === 1 ? g * dt * dt : 0); }
      for (let it = 0; it < 4; it++) {
        for (let a = 0; a < SA; a++) P.set(pins[a], a * SR * 3);
        for (let a = 0; a < SA; a++) for (let r = 0; r < SR; r++) { const i0 = (a * SR + r) * 3; if (r < SR - 1) link(i0, i0 + 3, seg, 1); if (r < SR - 2) link(i0, i0 + 6, seg * 2, .35); if (r) link(i0, ((a + 1) % SA * SR + r) * 3, RL[r], .7); }
        if (it & 1) for (let k = 0; k < P.length; k += 3) { near(k, lh, lk, .056 * S, .040 * S); near(k, lk, lf, .040 * S, .026 * S); near(k, rh, rk, .056 * S, .040 * S); near(k, rk, rf, .040 * S, .026 * S); if (P[k + 1] < floor) P[k + 1] = floor; const r = k / 3 % SR, lid = pins[(k / 3 / SR) | 0][1] - r * seg * .22; if (P[k + 1] > lid) { P[k + 1] = lid; O[k + 1] = max(O[k + 1], lid); } }
      }
    }
    if (f >= 0) out.set(P, f * P.length);
  }
  return out;
}
const headBack = (joints, f, S, hl, side) => { const F = frames(joints, f), c = V.add(joints(f, J.head), F.hUp, hl * .5 * S); return V.add(V.add(V.add(c, F.hZ, -hl * (side ? .35 : .8) * S), F.hUp, hl * .35 * S), F.hX, side * hl * .75 * S); };
function chain(n, S, N, len, root, keepOut, stiff) {
  const out = new Float32Array(n * N * 3), P = [], O = [], g = 9.8 * S / 1.75, SUB = 4, dt = 1 / 30 / SUB; for (let i = 0; i < N; i++) { const q = root(0); q[1] -= i * len / (N - 1); P.push(q); O.push([...q]); }
  for (let f = -15; f < n; f++) {
    for (let s = 0; s < SUB; s++) {
      const F = clamp(f, 0, n - 1);
      for (let i = 1; i < N; i++) for (let c = 0; c < 3; c++) { const v = clamp((P[i][c] - O[i][c]) * .97, -S * .06, S * .06); O[i][c] = P[i][c]; P[i][c] += v - (c === 1 ? g * dt * dt : 0); }
      for (let it = 0; it < 4; it++) { P[0] = root(F); for (let i = 1; i < N; i++) { const d = V.sub(P[i], P[i - 1]), l = V.len(d) || 1, e = (l - len / (N - 1)) / l; P[i] = V.add(P[i], d, -e); } if (keepOut) for (let i = 1; i < N; i++) P[i] = keepOut(F, P[i]); }
    }
    if (f >= 0) for (let i = 0; i < N; i++) out.set(P[i], (f * N + i) * 3);
  }
  return out;
}
const tail = (p, joints, S, hl, side) => chain(p.n, S, 6, .17 * S, f => headBack(joints, f, S, hl, side), (f, q) => { const c = V.add(joints(f, J.neck), [0, 0, 0]), d = V.sub(q, c), l = V.len(d), r = .062 * S; return l < r ? V.add(c, d, r / l) : q; });
const veil = (p, joints, S, hl) => [-1, -.5, 0, .5, 1].map(k => chain(p.n, S, 7, .36 * S, f => { const F = frames(joints, f); return V.add(V.add(headBack(joints, f, S, hl, 0), F.hX, k * hl * .8 * S), F.hUp, hl * .2 * S); }, (f, q) => { const c = joints(f, J.chest), d = V.sub(q, c), l = V.len(d), r = .12 * S; return l < r ? V.add(c, d, r / l) : q; }));


// Everything that could have a hole at this step, before anything is hidden: x, y, z, brightness, group, gap.
const buf = new Float32Array(6 * 30000); let nb = 0;
const emit = (x, y, z, b, g, gap) => { const o = nb++ * 6; buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = b; buf[o + 4] = g; buf[o + 5] = gap; };
const glow = nz => nz < .02 ? 0 : .42 + .75 * Math.pow(1 - nz, 1.6);

// Puts one person into the buffer. born and gone run from 0 to 1 and light the spots or put them out one after another.
function pose(M, f, id, born, gone, lift, sag) {
  const S = M.sizeAt(f), g = i => M.joints(f, i), F = frames(M.joints, f), { b, hl } = M, seat = V.add(g(J.hips), F.up, -.075 * S), spine = [seat, V.add(g(J.hips), F.up, .01 * S), g(J.spine), g(J.chest), V.add(V.mix(g(J.lArm), g(J.rArm), .5), F.up, -.012 * S), V.add(g(J.neck), F.up, -.015 * S)];
  const axes = LIMBS.map(l => { const A = g(l.a), d = V.sub(g(l.b), A), n = V.norm(d), x = V.norm(V.cross(n, abs(n[2]) < .9 ? [0, 0, 1] : [0, 1, 0])); return { A, d, x, z: V.cross(n, x) }; }), centre = V.add(g(J.head), F.hUp, hl * .45 * S), few = Math.pow(S / M.S0, 1.5), boost = S < 5 ? 1.12 : 1, hips = g(J.hips);
  for (const s of M.spots) {
    if (s.rank > few) continue; const dim = ease(s.rank * .8, s.rank * .8 + .2, born) * (1 - ease(s.rank * .88, s.rank * .88 + .12, gone)); if (dim <= 0 && s.k !== 1) continue; let x, y, z, nz;
    if (s.k === 0) { const L = axes[s.l], t = s.t * 1.05, c = cos(s.th), d = sin(s.th), h = min(1, t), r = lerp(s.r0, s.r1, h) * (LIMBS[s.l].calf ? 1 + .25 * sin(min(1, t * 1.6) * PI) : 1) * S * (t > 1 ? .7 : 1); nz = L.x[2] * c + L.z[2] * d; x = L.A[0] + L.d[0] * t + (L.x[0] * c + L.z[0] * d) * r; y = L.A[1] + L.d[1] * t + (L.x[1] * c + L.z[1] * d) * r; z = L.A[2] + L.d[2] * t + nz * r; }
    else if (s.k === 1) {
      const q = s.t * 5, j = min(4, q | 0), o = V.mix(spine[j], spine[j + 1], q - j), X = V.norm(V.mix(F.hipX, F.shX, s.t)), Z = V.norm(V.cross(X, F.up)), a = cos(s.th), d = sin(s.th), w = curve(b.w, s.t) * S, e = curve(b.d, s.t) * S;
      x = o[0] + X[0] * a * w + Z[0] * d * e; y = o[1] + X[1] * a * w + Z[1] * d * e; z = o[2] + X[2] * a * w + Z[2] * d * e; const m = [X[0] * a / w + Z[0] * d / e, X[1] * a / w + Z[1] * d / e, X[2] * a / w + Z[2] * d / e]; nz = m[2] / V.len(m);
    } else if (s.k === 2) { const r = sqrt(1 - s.z * s.z), a = r * cos(s.th), d = r * sin(s.th), jaw = s.z < 0 ? 1 + s.z * .22 : 1, A = a * hl * .72 * jaw * S, D = d * hl * .86 * jaw * S, U = s.z * hl * .98 * S; nz = F.hX[2] * a + F.hZ[2] * d + F.hUp[2] * s.z; x = centre[0] + F.hX[0] * A + F.hZ[0] * D + F.hUp[0] * U; y = centre[1] + F.hX[1] * A + F.hZ[1] * D + F.hUp[1] * U; z = centre[2] + F.hX[2] * A + F.hZ[2] * D + F.hUp[2] * U; }
    else if (s.k === 7) { const r = sqrt(s.t) * hl * .24 * S, a = cos(s.th) * r * .7, d = sin(s.th) * r, o = s.e * (hl * .74 * S + abs(a) * .5); x = centre[0] + F.hX[0] * o - F.hZ[0] * (a + hl * .05 * S) + F.hUp[0] * d; y = centre[1] + F.hX[1] * o - F.hZ[1] * (a + hl * .05 * S) + F.hUp[1] * d; z = centre[2] + F.hX[2] * o - F.hZ[2] * a + F.hUp[2] * d; nz = .25; }
    else if (s.k === 8) { const w = s.t, a = cos(s.th) * w * hl * .13 * S, u = (-.20 + .30 * (1 - w)) * hl * S, o = (.80 + .24 * w) * hl * S; nz = F.hZ[2] * .8 + F.hX[2] * cos(s.th) * .6; x = centre[0] + F.hZ[0] * o + F.hX[0] * a + F.hUp[0] * u; y = centre[1] + F.hZ[1] * o + F.hX[1] * a + F.hUp[1] * u; z = centre[2] + F.hZ[2] * o + F.hX[2] * a + F.hUp[2] * u; }
    else if (s.k === 3) { const r = sqrt(1 - s.z * s.z), R = hl * .42 * S; nz = r * sin(s.th); x = centre[0] - F.hZ[0] * hl * .95 * S + F.hUp[0] * R + r * cos(s.th) * R; y = centre[1] - F.hZ[1] * hl * .95 * S + F.hUp[1] * R + s.z * R; z = centre[2] - F.hZ[2] * hl * .95 * S + F.hUp[2] * R + nz * R; }
    else if (s.k === 4) { const T = M.tails[s.tail], q = s.t * 5, j = min(4, q | 0), o = (f * 6 + j) * 3, e = q - j, R = (.024 * sin(min(1, .25 + s.t * .85) * PI) + .004) * S; nz = sin(s.th); x = lerp(T[o], T[o + 3], e) + cos(s.th) * R; y = lerp(T[o + 1], T[o + 4], e); z = lerp(T[o + 2], T[o + 5], e) + nz * R; }
    else {
      const isV = s.k === 6, na = isV ? 4 : SA, nr = isV ? 6 : SR - 1, X = s.u * na, Y = s.t * nr, i = min(na - 1, X | 0), j = min(nr - 1, Y | 0), at = (a, r) => { const C = isV ? M.veil[a] : M.cloth, o = isV ? (f * 7 + r) * 3 : ((f * SA + a % SA) * SR + r) * 3; return [C[o], C[o + 1], C[o + 2]]; }, A = at(i, j), B = at(i + 1, j), C = at(i, j + 1), D = at(i + 1, j + 1);
      const q = V.mix(V.mix(A, B, X - i), V.mix(C, D, X - i), Y - j), n = V.norm(V.cross(V.sub(B, A), V.sub(C, A))); [x, y, z] = q; nz = n[2]; if (isV) nz = abs(nz); else if (n[0] * (x - hips[0]) + n[2] * (z - hips[2]) < 0) nz = -nz;
    }
    emit(x, y + lift + (sag ? sag * cos(x * .5) : 0), z + id * .001, glow(nz) * dim * boost, id * 16 + s.g, S * .028);
  }
}

// ── a hand ── drawn round, the way a child does it. About one unit from wrist to fingertip. Theirs and yours are the same.
const FINGERS = [[-.165, .16, -.86, .36, .058], [-.135, .47, -.21, .40, .049], [-.045, .50, -.02, .45, .050], [.050, .48, .17, .41, .048], [.135, .42, .41, .32, .043]]; // foot x, y, lean, length, radius
const HAND = (() => {
  const s = [], step = .047; FINGERS.forEach(([, , , L, r], j) => { const from = j ? .03 : .08; for (let d = from; d < L; d += step) s.push({ j, d, c: -1, b: 1 }, { j, d, c: 1, b: 1 }); for (let i = 1; i < 4; i++) { const a = i / 4 * PI; s.push({ j, d: L + sin(a) * r, c: -cos(a), b: 1 }); } for (let d = .06; d < L; d += .085) s.push({ j, d, c: (s.length * .618 % 1 - .5) * .9, b: .42 }); });
  const line = (pts, b) => { for (let i = 1; i < pts.length; i++) { const [a, c] = pts[i - 1], [e, f] = pts[i], n = Math.round(Math.hypot(e - a, f - c) / step); for (let k = 0; k < n; k++) s.push({ j: -1, u: lerp(a, e, k / n), v: lerp(c, f, k / n), b }); } };
  line([[.185, .41], [.18, .22], [.125, .02]], 1); line([[-.115, .02], [-.165, .10]], 1); line([[-.178, .44], [-.185, .33]], 1);
  const r = rng(5); for (const [a, b] of scatter(34, .30, .42, r)) s.push({ j: -1, u: (a - .5) * .29, v: .05 + b * .40, b: .4 });
  for (let v = -.05; v > -1.3; v -= .062) { const e = 1 + v / 1.36; s.push({ j: -1, u: -.112 + v * .018, v, b: e }, { j: -1, u: .122 - v * .018, v, b: e }, { j: -1, u: (r() - .5) * .18, v, b: e * .4 }); }
  s.forEach((q, i) => { q.rank = r(); }); return s;
})();
// open: 0 is a fist, 1 is spread. bend: how far the palm is tipped back to hold something up. live: how many of the spots are lit.
function hand(x, y, z, size, rot, flip, open, bend, live, id) {
  const c = cos(rot), s = sin(rot), cb = cos(bend), curl = (1 - open) * 1.25, c1 = cos(curl), c2 = cos(curl * 1.9);
  for (const h of HAND) {
    const on = ease(h.rank * .8, h.rank * .8 + .2, live) * h.b; if (on <= .02) continue; let u, v;
    if (h.j < 0) { u = h.u; v = h.v; } else { const [bx, by, a0, L, r] = FINGERS[h.j], a = a0 * lerp(.35, 1, open), d = h.d, run = min(d, L * .5) * c1 + max(0, d - L * .5) * c2, w = h.c * r * (1 - .18 * d / L); u = bx + sin(a) * run + cos(a) * w; v = by + cos(a) * run - sin(a) * w; }
    if (v > 0) v *= cb; u *= flip; emit(x + (u * c - v * s) * size, y + (u * s + v * c) * size, z, on, id, .3);
  }
}

// ── lettering ── drilled along single strokes, the way a mason would set it out
const GLYPHS = (() => {
  const arc = (cx, cy, rx, ry, a, b) => { const p = [], n = Math.ceil(Math.abs(b - a) / 15); for (let i = 0; i <= n; i++) { const t = (a + (b - a) * i / n) * Math.PI / 180; p.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]); } return p; }, l = (...p) => p;
  return {
    A: [.74, l([0, 0], [.37, 1], [.74, 0]), l([.14, .36], [.6, .36])], B: [.58, l([0, 0], [0, 1], [.3, 1], ...arc(.3, .77, .22, .23, 90, -90), [0, .54]), l([.3, .54], ...arc(.3, .27, .28, .27, 90, -90), [0, 0])], C: [.74, arc(.46, .5, .46, .5, 50, 310)], D: [.72, l([0, 0], [0, 1], [.24, 1], ...arc(.24, .5, .48, .5, 90, -90), [0, 0])],
    E: [.52, l([.52, 1], [0, 1], [0, 0], [.52, 0]), l([0, .52], [.42, .52])], G: [.78, l(...arc(.46, .5, .46, .5, 50, 335), [.8, .44], [.52, .44])], H: [.66, l([0, 0], [0, 1]), l([.66, 0], [.66, 1]), l([0, .52], [.66, .52])], I: [0, l([0, 0], [0, 1])], J: [.34, l([.34, 1], [.34, .26], ...arc(.1, .26, .24, .26, 0, -110))], K: [.6, l([0, 0], [0, 1]), l([.56, 1], [0, .42]), l([.2, .6], [.62, 0])],
    L: [.46, l([0, 1], [0, 0], [.48, 0])], M: [.86, l([0, 0], [.1, 1], [.43, .22], [.76, 1], [.86, 0])], N: [.68, l([0, 0], [0, 1], [.68, 0], [.68, 1])], O: [.94, arc(.47, .5, .47, .5, 90, 450)], P: [.54, l([0, 0], [0, 1], [.28, 1], ...arc(.28, .74, .26, .26, 90, -90), [0, .48])], R: [.6, l([0, 0], [0, 1], [.28, 1], ...arc(.28, .74, .26, .26, 90, -90), [0, .48]), l([.24, .48], [.62, 0])],
    S: [.5, l(...arc(.26, .75, .23, .25, 40, 270), ...arc(.24, .25, .26, .25, 90, -140))], T: [.7, l([0, 1], [.7, 1]), l([.35, 1], [.35, 0])], U: [.64, l([0, 1], [0, .32], ...arc(.32, .32, .32, .32, 180, 360), [.64, 1])], V: [.72, l([0, 1], [.36, 0], [.72, 1])], W: [1.04, l([0, 1], [.27, 0], [.52, .9], [.77, 0], [1.04, 1])], Y: [.68, l([0, 1], [.34, .48], [.68, 1]), l([.34, .48], [.34, 0])], ' ': [.3],
    0: [.58, arc(.29, .5, .29, .5, 90, 450)], 1: [.2, l([0, .8], [.2, 1], [.2, 0])], 2: [.54, l(...arc(.26, .73, .25, .27, 160, -35), [0, 0], [.55, 0])], 3: [.52, l(...arc(.24, .76, .23, .24, 140, -90), ...arc(.24, .26, .28, .26, 90, -140))], 4: [.6, l([.44, 0], [.44, 1], [0, .28], [.6, .28])], 5: [.52, l([.48, 1], [.08, 1], [.04, .56], ...arc(.24, .31, .28, .31, 110, -140))], 6: [.56, l([.44, 1], ...arc(.28, .31, .28, .31, 150, 510))], 7: [.52, l([0, 1], [.54, 1], [.16, 0])], 8: [.52, arc(.26, .76, .21, .24, 90, 450), arc(.26, .27, .26, .27, 90, 450)], 9: [.56, l([.12, 0], ...arc(.28, .69, .28, .31, -30, 330))]
  };
})();
function letters(text, cx, y, h, gap = .3, pitch = .115) {
  const G = [...text].map(c => GLYPHS[c]), W = G.reduce((a, g) => a + g[0] + gap, -gap) * h; let x = cx - W / 2; const out = [];
  for (const [w, ...strokes] of G) { for (const s of strokes) { let left = 0; for (let i = 1; i < s.length; i++) { const [ax, ay] = s[i - 1], [bx, by] = s[i], L = Math.hypot(bx - ax, by - ay) * h; let d = i === 1 ? 0 : left; for (; d <= L + 1e-6; d += pitch) out.push([x + lerp(ax, bx, d / L) * h, y + lerp(ay, by, d / L) * h]); left = d - L; } } x += (w + gap) * h; }
  return out;
}

// ── the year ── film: seconds of figures. lead: seconds of lettering before them. hands: seconds of hands after them.
const STEPS = 30, LEAD = 1.9, TITLE = 3.6;
const DAYS = [
  { name: 'crawl', date: '21 JUNE', dec: 23.44, h0: -52, h1: 56, title: true }, { name: 'ring', date: '19 JULY', dec: 20.9, h0: -50, h1: 50 }, { name: 'leap', date: '20 AUGUST', dec: 12.5, h0: -52, h1: 54 }, { name: 'dance', date: '23 SEPTEMBER', dec: 0, h0: -46, h1: 84 }, { name: 'wedding', date: '9 OCTOBER', dec: -6.4, h0: -50, h1: 52 },
  { name: 'swing', date: '25 OCTOBER', dec: -12.1, h0: -48, h1: 52 }, { name: 'goodbye', date: '8 NOVEMBER', dec: -16.6, h0: -44, h1: 50 }, { name: 'comfort', date: '22 NOVEMBER', dec: -20.1, h0: -42, h1: 40 }, { name: 'winter', date: '6 DECEMBER', dec: -22.5, h0: -36, h1: 36 }, { name: 'lie', date: '21 DECEMBER', dec: -23.44, h0: -34, h1: 38, hands: 14.5 }];
for (const [i, d] of DAYS.entries()) { d.i = i; d.m = MOTION.days.find(x => x.name === d.name); d.lead = d.title ? TITLE : LEAD; d.film = d.m.n / STEPS; d.len = d.lead + d.film + (d.hands || .6); d.steps = ceil(d.len * STEPS) + 1; }

// The last day. Whoever is lying down is passed up from row to row and out over the top.
const LIFT = (() => { const r = rng(11), H = []; for (let row = 0; row < 7; row++) for (let k = 0; k < 6; k++) H.push({ x: (k - 2.5 + (row % 2 ? .28 : -.22)) * 2.32 + (r() - .5) * .7, y: -.2 + row * 2.75 + (r() - .5) * .8, size: 2.0 + r() * .7, rot: (r() - .5) * .44, flip: r() < .5 ? -1 : 1, ph: r() * 6.28, late: r(), z: r() }); H.push({ x: -.5, y: 6.6, size: 1.15, rot: .05, flip: 1, ph: 0, late: 2, z: 2 }); H.slice(0, -1).sort((a, b) => Math.hypot(a.x + 1.9, a.y - 6.2) - Math.hypot(b.x + 1.9, b.y - 6.2))[0].late = 1; return H; })();   // the one beside the small one is the last to go
const liftY = t => { const a = ease(1.1, 9.8, t); return 23 * (a * .75 + .25 * a * a) + .28 * sin(t * 2.3) * ease(1, 2.4, t); };

const GX = 150, GY = 200, CELL = .13, depth = new Float32Array(GX * GY), group = new Int16Array(GX * GY), SPLAT = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j < 6) SPLAT.push(j * GX + i);
function drill(d, motion, quality, say) {
  let told = 0;
  let cap = 1 << 18, D = new Uint16Array(cap * 4), n = 0; const starts = new Uint32Array(d.steps + 1), N = d.m.n, T = d.film, crowd = d.m.people.length > 3 ? .72 : 1;
  const hole = (x, y, step, b) => { if (b <= .03 || !solid(x, y)) return; if (n === cap) { cap *= 2; const E = new Uint16Array(cap * 4); E.set(D); D = E; } const o = n++ * 4; D[o] = (x + UX) * KU; D[o + 1] = y * KV; D[o + 2] = step; D[o + 3] = min(b, 2) * 30000; };
  // Spots that have somebody else's arm in front of them don't get a hole. A small dark gap is left round whatever is in front.
  const flush = step => {
    depth.fill(-1e9); for (let i = 0; i < nb; i++) { const o = i * 6, X = (buf[o] + 9.75) / CELL | 0, Y = (buf[o + 1] + 1) / CELL | 0; if (X < 2 || Y < 2 || X >= GX - 2 || Y >= GY - 2) { buf[o + 3] = 0; continue; } const c = Y * GX + X, z = buf[o + 2]; for (const e of SPLAT) if (z > depth[c + e]) { depth[c + e] = z; group[c + e] = buf[o + 4]; } }
    for (let i = 0; i < nb; i++) { const o = i * 6; if (buf[o + 3] <= 0) continue; const c = ((buf[o + 1] + 1) / CELL | 0) * GX + ((buf[o] + 9.75) / CELL | 0); if (group[c] !== buf[o + 4] && depth[c] > buf[o + 2] + buf[o + 5]) continue; hole(buf[o], buf[o + 1], step, buf[o + 3]); }
    nb = 0;
  };
  const people = d.m.people.map((p, i) => { const at = p.at, last = p.n - 1, joints = (f, k) => { const o = at + ((f < last ? f : last) * 24 + k) * 3; return [motion[o] / 500, motion[o + 1] / 500, motion[o + 2] / 500]; }; return makePerson(p, joints, quality * crowd, rng(d.i * 10 + i)); });
  const text = d.title ? [...letters('MANY HANDS', .05, 13.0, 1.32), ...letters('MAKE', .05, 10.3, 1.32), ...letters('LIGHT WORK', .05, 7.6, 1.32)] : letters(d.date, .05, 9.4, d.date.length > 11 ? 1.02 : 1.15), r = rng(d.i + 1), order = text.map(p => (p[0] + 7) / 14 * .55 + r() * .45), props = rng(3), pr = Array.from({ length: 512 }, props);
  for (let s = 0; s < d.steps; s++) {
    const t = s / STEPS, on = d.title ? .5 : .12, off = d.lead - (d.title ? .95 : 1.0), f = Math.round((t - d.lead) * STEPS), ft = f / STEPS, all = ease(-.45, .25, ft) * (d.hands ? 1 : 1 - ease(T - .1, T + .5, ft)); starts[s] = n; if (say && s % 40 === 0) { say(n - told); told = n; }
    if (t < d.lead + .2) text.forEach((p, i) => hole(p[0], p[1], s, ease(on + order[i] * .5, on + .2 + order[i] * .5, t) * (1 - ease(off + order[i] * .55, off + .3 + order[i] * .55, t)) * 1.1));
    if (all > 0) {
      const F = clamp(f, 0, N - 1), up = d.hands ? liftY(ft - T) : 0, sag = d.hands ? -.25 * ease(1.4, 3, ft - T) : 0;
      if (up < 22) people.forEach((M, i) => { const gone = M.p.fade ? ease(M.p.fade[0], M.p.fade[1], ft / T) : 0; if (gone < 1) pose(M, min(F, M.p.n - 1), i, all, gone, up, sag); }); flush(s);
      for (const P of d.m.props) { const o = P.at + min(F, P.n - 1) * 6, ax = motion[o] / 500, ay = motion[o + 1] / 500, bx = motion[o + 3] / 500, by = motion[o + 4] / 500, k = ceil(Math.hypot(bx - ax, by - ay) / (P.r > .1 ? .16 : .24)); for (let i = 0; i <= k; i++) hole(lerp(ax, bx, i / k), lerp(ay, by, i / k), s, .8 * ease(pr[i & 511] * .8, pr[i & 511] * .8 + .2, all)); }
    }
    if (d.hands && ft > T - .4) {
      const t2 = ft - T, body = 1.6 + liftY(t2), end = d.hands;
      LIFT.forEach((h, i) => {
        const near = h.y + h.size * .97 - body + .75, last = h.late > 1, wake = ease(-1.9, .1, -near) * ease(-.3, .9, t2 - h.late * .5), bye = last ? end - .9 : lerp(end - 5.4, end - 2.2, h.late), live = (last ? ease(end - 4.4, end - 3.2, t2) : wake) * (1 - ease(bye, bye + .6, t2)); if (live <= .01) return;
        const up = max(0, -near), reach = up < 2.7 ? up : 2.7 * (1 - ease(2.7, 5.6, up) * .9), touch = clamp(1 - (up - reach) / .6) * (near < 1 ? 1 : 0), sway = sin(t2 * 1.7 + h.ph) * .09 * (1 - touch);
        hand(h.x + sway * 1.5, h.y + (1 - wake) * -1.6 * (last ? 0 : 1) + (last ? 0 : reach) + .1 * sin(t2 * 1.3 + h.ph * 2) * (1 - touch), -3 - h.z * 2, h.size, h.rot + sway, h.flip, lerp(.6, 1, max(wake, touch)), touch * .6, live, 200 + i);
      });
      flush(s);
    }
  }
  starts[d.steps] = n; return { day: d.i, data: D.slice(0, n * 4), starts, count: n };
}
// Your hand: opens, stays a while and closes. Steps are counted from s0.
const stay = h => h.day === 9 ? max(66, DAYS[9].steps - 20 - h.s0) : 66;   // on the last day it stays up with the others
function drillHand(h, s0) { const D = [], starts = [], n = stay(h), end = n / STEPS; for (let s = 0; s < n; s++) { starts.push(D.length / 4); const t = s / STEPS, live = ease(0, .3, t) * (1 - ease(end - .6, end - .05, t)); hand(h.x, h.y - h.size * .45, 0, h.size, h.rot + .05 * sin(t * 4), h.flip, lerp(.5, 1, ease(0, .45, t)), 0, live, 0); for (let i = 0; i < nb; i++) { const o = i * 6; if (buf[o + 3] > .03 && solid(buf[o], buf[o + 1])) D.push((buf[o] + UX) * KU, buf[o + 1] * KV, s0 + s, buf[o + 3] * 44000); } nb = 0; } starts.push(D.length / 4); return { data: new Uint16Array(D), starts }; }

if (typeof importScripts === 'function') onmessage = e => { const { motion, days, quality } = e.data; for (const i of days) { const r = drill(DAYS[i], motion, quality, n => postMessage(n)); postMessage(r, [r.data.buffer, r.starts.buffer]); } };
if (typeof module !== 'undefined') module.exports = { drill, DAYS, STEPS, outline, STONE, UX, KU, KV };
