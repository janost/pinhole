// The face mesh that every head shares: 468 points of a standard head, 10 more for the irises, and four rings round it for hair, hat, neck and background.
// A point has the same number in every portrait, which is why any face can turn into any other one.
export const PIVOT = [0, -1, -3], SIDE = 40, DOWN = 1; // cm. A picture shows SIDE x SIDE round the pivot, moved DOWN by that much.
export const RAYS = 36, RINGS = 4, POINTS = 478 + RAYS * RINGS;
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
export const EYES = [ // corners, then upper lid and the point of the lower lid under it, and the skin above that has to follow
  { iris: 468, corners: [33, 133], upper: [246, 161, 160, 159, 158, 157, 173], lower: [7, 163, 144, 145, 153, 154, 155], over: [247, 30, 29, 27, 28, 56, 190], under: [25, 110, 24, 23, 22, 26, 112] },
  { iris: 473, corners: [263, 362], upper: [466, 388, 387, 386, 385, 384, 398], lower: [249, 390, 373, 374, 380, 381, 382], over: [467, 260, 259, 257, 258, 286, 414], under: [255, 339, 254, 253, 252, 256, 341] }];
export const LIPS = { upper: [191, 80, 81, 82, 13, 312, 311, 310, 415], lower: [95, 88, 178, 87, 14, 317, 402, 318, 324], corners: [78, 308] };
export const SHAPES = ['blinkL', 'blinkR', 'browL', 'browR', 'frown', 'jaw', 'smile', 'pucker', 'sad', 'puff', 'sneer', 'side'];
export const S = Object.fromEntries(SHAPES.map((name, n) => [name, n]));

const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export function build(standard) {
  const V = standard.points, T = standard.triangles, at = i => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]];
  // Triangles. Eye openings and the gap between the lips get points of their own, because they are painted in another way.
  const point = [], part = [], u = [], index = [], extra = new Map();
  for (let i = 0; i < POINTS; i++) { point.push(i); part.push(0); u.push(0, 0); }
  const eye = EYES.map(e => new Set([...e.corners, ...e.upper, ...e.lower])), mouth = new Set([...LIPS.upper, ...LIPS.lower, ...LIPS.corners]);
  const twin = (i, p) => {
    const key = p * 1000 + i; if (extra.has(key)) return extra.get(key);
    point.push(i); part.push(p); const row = LIPS.upper.includes(i) ? 0 : LIPS.lower.includes(i) ? 1 : .5; u.push(V[i * 3] / 2.2, row); extra.set(key, point.length - 1); return point.length - 1;
  };
  for (let t = 0; t < T.length; t += 3) {
    const f = [T[t], T[t + 1], T[t + 2]], p = f.every(i => eye[0].has(i)) ? 1 : f.every(i => eye[1].has(i)) ? 2 : f.every(i => mouth.has(i)) ? 3 : 0;
    index.push(...(p ? f.map(i => twin(i, p)) : f));
  }
  const ring = (r, k) => r < 0 ? OVAL[k % RAYS] : 478 + r * RAYS + k % RAYS;
  for (let r = -1; r < RINGS - 1; r++) for (let k = 0; k < RAYS; k++) index.push(ring(r, k), ring(r + 1, k), ring(r, k + 1), ring(r, k + 1), ring(r + 1, k), ring(r + 1, k + 1));

  // The same mesh with a third of the triangles, for heads the size of a stamp: every point that is left out moves to the nearest one that stays.
  const stays = new Set([...EYES.flatMap(e => [...e.corners, ...e.upper, ...e.lower]), ...mouth, 61, 185, 40, 37, 0, 267, 270, 409, 291, 146, 91, 84, 17, 314, 321, 375, 70, 105, 107, 336, 334, 300, 1, 4, 5, 6, 168, 195, 2, 98, 327, 48, 278, 50, 280, 205, 425, 187, 411, 101, 330, 151, 108, 337, 69, 299, 199, 18, 204, 424, ...OVAL.filter((_, k) => k % 2 === 0)]);
  const to = Array.from({ length: POINTS }, (_, i) => { if (i >= 478) return i - (i - 478) % RAYS % 2; if (i >= 468 || stays.has(i)) return i; const o = OVAL.indexOf(i); if (o >= 0) return OVAL[o - 1]; let best = i, d = 1e9; for (const j of stays) { const e = (V[i * 3] - V[j * 3]) ** 2 + (V[i * 3 + 1] - V[j * 3 + 1]) ** 2 + .3 * (V[i * 3 + 2] - V[j * 3 + 2]) ** 2; if (e < d) { d = e; best = j; } } return best; }), few = [];
  for (let t = 0; t < index.length; t += 3) { const f = [0, 1, 2].map(k => index[t + k] < POINTS ? to[index[t + k]] : index[t + k]); if (f[0] !== f[1] && f[1] !== f[2] && f[2] !== f[0]) few.push(...f); }

  // How much of the turning of the head each point takes part in.
  const turn = new Float32Array(POINTS).fill(1);
  for (let k = 0; k < RAYS; k++) { const down = smooth(-.35, -.9, Math.cos(k / RAYS * 2 * Math.PI)); [.92 - .3 * down, .5 - .34 * down, .12 - .12 * down, 0].forEach((w, r) => turn[ring(r, k)] = w); }

  // Which side of the mouth a point is on: 1 is the lower lip and the jaw, -1 the upper lip and everything above.
  const line = x => { const X = Math.min(2.4, Math.abs(x)); let best = 0, n = 0; for (const [a, b] of LIPS.upper.map((i, k) => [i, LIPS.lower[k]])) { const w = Math.exp(-(((Math.abs(V[a * 3]) - X) / .3) ** 2)); best += w * (V[a * 3 + 1] + V[b * 3 + 1]) / 2; n += w; } return best / n; };
  const side = new Float32Array(POINTS);
  for (let i = 0; i < 468; i++) side[i] = V[i * 3 + 1] < line(V[i * 3]) ? 1 : -1;
  for (const i of LIPS.lower) side[i] = 1; for (const i of LIPS.upper) side[i] = -1; for (const i of [...LIPS.corners, 61, 291, 76, 62, 306, 292]) side[i] = 0;

  // What each part of an expression does to each point, in cm.
  const moves = new Float32Array(POINTS * SHAPES.length * 4);
  const near = (p, x, y, r) => Math.exp(-((p[0] - x) ** 2 + (p[1] - y) ** 2) / (r * r));
  for (let i = 0; i < 468; i++) {
    const p = at(i), [x, y, z] = p, sx = Math.sign(x), ax = Math.abs(x), low = side[i] > 0, set = (name, dx, dy, dz) => { const o = (S[name] * POINTS + i) * 4; moves[o] = dx; moves[o + 1] = dy; moves[o + 2] = dz; };
    for (const [name, s] of [['browL', -1], ['browR', 1]]) { const a = near(p, 4 * s, 5.4, 2.5) + .45 * near(p, 2 * s, 5.6, 1.6), lid = near(p, 3.3 * s, 3.4, 1.2); set(name, 0, Math.min(1, a) * 1.15 * smooth(2.7, 4.4, y) + lid * .12 * (y > 2.75 ? 1 : 0), 0); }
    { const a = near(p, 2.3 * sx, 5, 2) * smooth(2.8, 4.2, y), root = near(p, 0, 3.4, 1.6); set('frown', -sx * .55 * a * smooth(.2, 1.4, ax), -.75 * a - .12 * root, .25 * a); }
    { // the jaw: the lips part in an oval, the chin goes down, the cheeks are pulled along
      const lip = Math.sqrt(Math.max(0, 1 - (x / 2.42) ** 2)), cheek = smooth(-.5, -8, y) * (1 - .55 * smooth(4.5, 7.6, ax)), mouthy = near(p, 0, -4.4, 2.7);
      let j = low ? (y > -5.9 && ax < 2.8 ? Math.max(lip * .94, .3 * smooth(3.2, 2.2, ax), cheek * .7) : Math.max(cheek, lip * smooth(-5, -7, y))) : cheek * .5 * smooth(1.8, 3.4, ax); if (!side[i]) j = .3;
      set('jaw', -sx * .3 * near(p, 2.4 * sx, -4.3, 1.2), -2.7 * j + (low ? 0 : .22 * mouthy * lip), -.9 * j);
    }
    { const c = near(p, 2.5 * sx, -4.3, 2), cheek = near(p, 4.4 * sx, -.6, 2.2), lid = near(p, 3.1 * sx, 1.9, 1.1) * (y < 2.75 ? 1 : 0), lips = near(p, 0, -4.3, 2.6); set('smile', sx * (.72 * c + .12 * cheek) + .12 * x * lips, .85 * c * smooth(.6, 2.2, ax) + .5 * cheek + .16 * lid - .1 * lips * (1 - smooth(0, 1.6, ax)), -.45 * c + .4 * cheek); }
    { const a = near(p, 0, -4.3, 2.8), l = near(p, 0, -4.3, 1.7); set('pucker', -.44 * x * a, (y + 4.3) * .32 * l, 1.1 * a); }
    { const c = near(p, 2.5 * sx, -4.5, 1.8), chin = near(p, 0, -6.6, 1.8), brow = near(p, 1.7 * sx, 5, 1.7) * smooth(2.9, 4, y); set('sad', .1 * sx * c, -.85 * c * smooth(.4, 2, ax) + .3 * chin + .12 * near(p, 0, -5, 1.2) + .55 * brow, 0); }
    { const a = near(p, 4.9 * sx, -3.4, 2.9) * smooth(1, 3, ax), l = near(p, 0, -4.3, 1.6); set('puff', sx * 1.25 * a - .22 * x * l, .1 * a, 1.3 * a + .3 * l); }
    { const n = near(p, 1.2 * sx, -.7, 1.5), l = near(p, 1.4 * sx, -3.2, 1.3) * (low ? 0 : 1), e = near(p, 3 * sx, 1.9, 1.2) * (y < 2.75 ? 1 : 0); set('sneer', sx * .16 * n, .5 * n + .62 * l + .22 * e, .15 * n); }
    { const a = near(p, 0, -4.6, 3.1), chin = near(p, 0, -8.6, 3); set('side', 1.5 * a + .55 * chin, .25 * a * x / 2.5, 0); }
  }
  for (let k = 0; k < RAYS; k++) for (let n = 2; n < SHAPES.length; n++) for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) moves[(n * POINTS + ring(r, k)) * 4 + c] = moves[(n * POINTS + OVAL[k]) * 4 + c] * [.62, .2][r];

  // Neighbours, for the rubber.
  const next = Array.from({ length: POINTS }, () => new Set());
  for (let t = 0; t < index.length; t += 3) { const f = [0, 1, 2].map(k => point[index[t + k]]); for (let a = 0; a < 3; a++) { next[f[a]].add(f[(a + 1) % 3]); next[f[a]].add(f[(a + 2) % 3]); } }
  return { point: new Uint16Array(point), part: new Uint8Array(part), u: new Float32Array(u), index: new Uint16Array(index), few: new Uint16Array(few), turn, side, moves, next: next.map(s => [...s]), V };
}

// One head: its 478 points become all POINTS (with the rings worked out), and how its own eyelids close.
export function complete(mesh, raw, P, blink) {
  for (let i = 0; i < 478 * 3; i++) P[(i / 3 | 0) * 4 + i % 3] = raw[i] / 1000;
  // What is turned away from us can't be seen in the painting. Those points come forward to the outline of the face, so that skin and not hair turns up when the head is turned.
  const N = new Float32Array(468 * 3), { index, point, next } = mesh;
  for (let t = 0; t < index.length; t += 3) {
    const f = [0, 1, 2].map(k => point[index[t + k]]); if (f.some(i => i >= 468)) continue; const [a, b, c] = f.map(i => i * 4), u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of f) for (let k = 0; k < 3; k++) N[i * 3 + k] += n[k];
  }
  const sure = Array.from({ length: 468 }, (_, i) => Math.abs(mesh.V[i * 3]) < 3 || N[i * 3 + 2] > .3 * Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2])), from = sure.map((s, i) => s ? i : -1); let list = [...from.keys()].filter(i => sure[i]);
  while (list.length) { const more = []; for (const i of list) for (const j of next[i]) if (j < 468 && from[j] < 0) { from[j] = from[i]; more.push(j); } list = more; }
  for (let i = 0; i < 468; i++) if (from[i] !== i && from[i] >= 0) { P[i * 4] = P[from[i] * 4]; P[i * 4 + 1] = P[from[i] * 4 + 1]; }
  let cx = 0, cy = 0; for (const i of OVAL) { cx += P[i * 4] / RAYS; cy += P[i * 4 + 1] / RAYS; }
  // The rings go round the outline of the face at even angles, however the points of the outline are bunched up.
  const A = [], L = []; for (let k = 0; k < RAYS; k++) { const i = OVAL[k] * 4, dx = P[i] - cx, dy = P[i + 1] - cy; let a = Math.atan2(dx, dy); if (k) { while (a < A[k - 1] - Math.PI) a += 2 * Math.PI; while (a > A[k - 1] + Math.PI) a -= 2 * Math.PI; a = Math.max(a, A[k - 1]); } A.push(a); L.push(Math.hypot(dx, dy)); }
  const lean = A.reduce((s, a, k) => s + a - k * 2 * Math.PI / RAYS, 0) / RAYS, far_ = a => { a = A[0] + ((a - A[0]) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); let k = RAYS - 1; while (k && A[k] > a) k--; const b = k < RAYS - 1 ? A[k + 1] : A[0] + 2 * Math.PI, f = b > A[k] ? Math.min(1, (a - A[k]) / (b - A[k])) : 0; return L[k] + (L[(k + 1) % RAYS] - L[k]) * f; };
  for (let k = 0; k < RAYS; k++) [1.22, 1.6, 2.1, 30].forEach((f, r) => {
    const a = A[k] + (lean + k * 2 * Math.PI / RAYS - A[k]) * [.5, .8, 1, 1][r], dx = Math.sin(a) * far_(a), dy = Math.cos(a) * far_(a), edge = Math.min((SIDE / 2) / Math.abs(dx || 1e-6), (SIDE / 2) / Math.abs(dy || 1e-6)), g = r < 3 ? Math.min(f, edge * [.6, .78, .95][r]) : f, o = (478 + r * RAYS + k) * 4;
    P[o] = cx + dx * g; P[o + 1] = cy + dy * g; P[o + 2] = P[OVAL[k] * 4 + 2] - [3, 6, 8, 8][r];
  });
  blink.fill(0);
  EYES.forEach(e => e.upper.forEach((a, k) => { const b = e.lower[k], shut = (i, f, g = 0) => { for (let c = 0; c < 3; c++) blink[i * 4 + c] = (P[b * 4 + c] - P[a * 4 + c]) * f + (c === 1 ? g : 0); }; shut(a, .88); shut(e.over[k], .5); shut(b, -.1); shut(e.under[k], -.04); }));
}
