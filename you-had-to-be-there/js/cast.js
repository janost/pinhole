// Finds a sky for any place among the stars. Runs in a worker.
// At home the figures go where Dürer put them. Anywhere else, every figure is tried on thousands of times over the stars that are bright
// from there, and gets the place where the most of its own stars fall on real ones, without lying on top of anybody else.
let xyz, abs, figures, verts, uvp, index;                       // star places (light years from the Sun), absolute magnitudes, the figure table, vertices as [u, v, x, y]

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lift = (x, y) => { const s = x * x + y * y, k = 2 / (1 + s); return [x * k, y * k, (1 - s) / (1 + s)]; };   // plane to sphere, and conformal, so nobody's face changes
const basis = c => { const x = unit(cross([0, 0, 1], c)); return [x, cross(c, x), c]; };                            // its y points to the north of the ecliptic
const turn = (B, d) => [0, 1, 2].map(i => B[0][i] * d[0] + B[1][i] * d[1] + B[2][i] * d[2]);

// A smooth surface through scattered values (thin plate). `soft` lets it miss them a little.
function plate(points, values, soft) {
  const n = points.length, N = n + 3, wide = values[0].length, A = [];
  const U = r2 => r2 > 1e-12 ? r2 * Math.log(r2) * .5 : 0;
  for (let i = 0; i < N; i++) A.push(new Float64Array(N + wide));
  for (let i = 0; i < n; i++) {
    const [x, y] = points[i];
    for (let j = 0; j < n; j++) A[i][j] = U((x - points[j][0]) ** 2 + (y - points[j][1]) ** 2);
    A[i][i] += soft; A[i][n] = A[n][i] = 1; A[i][n + 1] = A[n + 1][i] = x; A[i][n + 2] = A[n + 2][i] = y;
    for (let k = 0; k < wide; k++) A[i][N + k] = values[i][k];
  }
  for (let i = n; i < N; i++) A[i][i] -= 1e-9;
  for (let c = 0; c < N; c++) {
    let p = c; for (let r = c + 1; r < N; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; const d = A[c][c] || 1e-12;
    for (let r = 0; r < N; r++) if (r !== c) { const f = A[r][c] / d; if (f) for (let k = c; k < N + wide; k++) A[r][k] -= f * A[c][k]; }
  }
  const w = A.map((row, i) => Array.from({ length: wide }, (_, k) => row[N + k] / (row[i] || 1e-12)));
  return (x, y) => { const out = w[n].map((v, k) => v + w[n + 1][k] * x + w[n + 2][k] * y); for (let j = 0; j < n; j++) { const u = U((x - points[j][0]) ** 2 + (y - points[j][1]) ** 2); for (let k = 0; k < wide; k++) out[k] += w[j][k] * u; } return out; };
}

const GRID = 34;                                          // the sky as six squares, to look up what is where
function square(d) {
  const a = Math.abs(d[0]), b = Math.abs(d[1]), c = Math.abs(d[2]); let f, u, v, m;
  if (a >= b && a >= c) { f = d[0] > 0 ? 0 : 1; u = d[1]; v = d[2]; m = a; } else if (b >= c) { f = d[1] > 0 ? 2 : 3; u = d[0]; v = d[2]; m = b; } else { f = d[2] > 0 ? 4 : 5; u = d[0]; v = d[1]; m = c; }
  const i = Math.min(GRID - 1, (Math.atan(u / m) / Math.PI * 2 + .5) * GRID | 0), j = Math.min(GRID - 1, (Math.atan(v / m) / Math.PI * 2 + .5) * GRID | 0);
  return (f * GRID + j) * GRID + i;
}

// The stars that are bright from here, brightest first.
function bright(from, limit, most) {
  const list = [];
  for (let i = 0; i < abs.length; i++) {
    const x = xyz[3 * i] - from[0], y = xyz[3 * i + 1] - from[1], z = xyz[3 * i + 2] - from[2], d = Math.hypot(x, y, z); if (d < .3) continue;
    const m = abs[i] + 5 * Math.log10(d / 32.61564); if (m < limit) list.push({ i, m, d, u: [x / d, y / d, z / d] });
  }
  return list.sort((a, b) => a.m - b.m).slice(0, most);
}

function random(seed) { let s = seed >>> 0 || 1; return () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Where everybody goes. `ahead` is where the visitor will be looking.
function fit(from, ahead, seed) {
  const rnd = random(seed), stars = bright(from, 5.4, 900), taken = new Uint8Array(6 * GRID * GRID), used = new Set(), out = [];
  const near = new Map(), CELL = .11, key = (a, b, c) => (a + 32) * 4096 + (b + 32) * 64 + c + 32;
  stars.forEach((s, n) => { const k = key(...s.u.map(v => Math.floor(v / CELL))); near.has(k) ? near.get(k).push(n) : near.set(k, [n]); });
  const nearest = (d, reach) => { let best = -1, b2 = reach * reach; const [a, b, c] = d.map(v => Math.floor(v / CELL)); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const l = near.get(key(a + i, b + j, c + k)); if (l) for (const n of l) { if (used.has(n)) continue; const u = stars[n].u, r2 = (u[0] - d[0]) ** 2 + (u[1] - d[1]) ** 2 + (u[2] - d[2]) ** 2; if (r2 < b2) { b2 = r2; best = n; } } } return [best, Math.sqrt(b2)]; };
  const size = f => { let m = 0; for (const [x, y] of f.body) m = Math.max(m, Math.hypot(x, y)); return m * 4; };          // about its angular size
  const STARRING = ['Ursa Major', 'Leo', 'Taurus', 'Pegasus', 'Cetus', 'Scorpius', 'Virgo', 'Centaurus', 'Sagittarius', 'Orion', 'Cygnus', 'Capricornus', 'Hydra'];
  const order = figures.map((f, n) => ({ f, n, big: size(f) * (.75 + .5 * rnd()) })).sort((a, b) => b.big - a.big);
  const first = order.filter(o => STARRING.includes(o.f.name)).sort(() => rnd() - .5).slice(0, 3); const right = unit(cross(ahead, [0, 0, 1]));
  const spots = [ahead, unit(ahead.map((v, i) => v + right[i] * .75)), unit(ahead.map((v, i) => v - right[i] * .75))];
  for (const [turnNo, o] of [...first, ...order.filter(o => !first.includes(o))].entries()) {
    const { f, n } = o, at = f.at, big = size(f), spot = spots[turnNo]; let best = null;
    const tries = turnNo < 3 ? 5000 : 2600;
    for (let t = 0; t < tries; t++) {
      const top = Math.min(at.length, 9), i = rnd() * top | 0; let j = rnd() * top | 0; if (i === j) continue;
      const flip = rnd() < .5 ? -1 : 1, a = [at[i][0] * flip, at[i][1]], b = [at[j][0] * flip, at[j][1]], gap = 2 * Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap < big * .22) continue;
      const s = Math.floor(rnd() ** 1.6 * stars.length); if (used.has(s)) continue; const S = stars[s].u; if (spot && dot(S, spot) < .86) continue;
      let e = -1, T; for (let q = 0; q < 6; q++) { const c = Math.floor(rnd() ** 1.3 * stars.length); if (c === s || used.has(c)) continue; const g = Math.acos(Math.min(1, dot(S, stars[c].u))); if (g > gap * .62 && g < gap * 1.55) { e = c; T = stars[c].u; break; } } if (e < 0) continue;
      // the size that makes the two pairs match, then the turn that lays one on the other
      const want = Math.acos(Math.min(1, dot(S, T))); let k = want / gap; for (let r = 0; r < 4; r++) k *= want / Math.acos(Math.min(1, dot(lift(a[0] * k, a[1] * k), lift(b[0] * k, b[1] * k))));
      if (!(k > .55 && k < 1.7)) continue;
      const p = lift(a[0] * k, a[1] * k), q = lift(b[0] * k, b[1] * k), P2 = unit(cross(p, q)), P3 = cross(p, P2), S2 = unit(cross(S, T)), S3 = cross(S, S2);
      const R = d => { const u = dot(d, p), v = dot(d, P2), w = dot(d, P3); return [u * S[0] + v * S2[0] + w * S3[0], u * S[1] + v * S2[1] + w * S3[1], u * S[2] + v * S2[2] + w * S3[2]]; };
      const c = R([0, 0, 1]); if (spot && dot(c, spot) < (turnNo ? .93 : .965)) continue; if (Math.abs(c[2]) > .985) continue;
      const north = R([0, 1, 0])[2] / Math.sqrt(1 - c[2] * c[2]); if (spot && north < .8) continue;            // the first three stand upright
      let over = 0; for (const [x, y] of f.body) if (taken[square(R(lift(x * k * flip, y * k)))]) over++; over /= f.body.length; if (over > .07) continue;
      let cost = 0, all = 0; const reach = .1 * big * k; for (let m = 0; m < at.length; m++) { const w = 1 / (1 + m * .2), [, r] = nearest(R(lift(at[m][0] * k * flip, at[m][1] * k)), reach); cost += w * (r / reach) ** 2; all += w; }
      const score = cost / all + 2.2 * over + .16 * Math.abs(Math.log(k * .95)) + .22 * (1 - north) / 2;
      if (!best || score < best.score) best = { score, k, flip, R };
    }
    if (!best) continue;
    const { k, flip, R } = best, pairs = [], reach = .15 * big * k;
    for (let m = 0; m < at.length; m++) { const [s, r] = nearest(R(lift(at[m][0] * k * flip, at[m][1] * k)), reach); if (s >= 0) { used.add(s); pairs.push([m, s, r]); } }
    if (pairs.length < 3) continue;
    // back to its own plane, to find how far each of its stars has to be pulled
    const E = [R([1, 0, 0]), R([0, 1, 0]), R([0, 0, 1])];
    const pins = pairs.map(([m, s]) => { const u = stars[s].u, h = 1 / (1 + dot(u, E[2])); return { p: at[m], to: [dot(u, E[0]) * h / k * flip, dot(u, E[1]) * h / k], star: stars[s] }; });
    // Few stars, or stars in a row, can pull a figure inside out. Then it is held more and more stiffly until it keeps its shape.
    let pull; for (const soft of [.004, .05, 1]) {
      const wild = plate(pins.map(q => q.p), pins.map(q => [q.to[0] - q.p[0], q.to[1] - q.p[1]]), soft), shift = [0, 1].map(i => pins.reduce((s, q) => s + q.to[i] - q.p[i], 0) / pins.length);
      const worst = Math.max(...f.body.map(([x, y]) => { const [a, b] = wild(x, y); return Math.hypot(a, b); }));
      pull = worst < big * .055 ? wild : () => shift; if (pull === wild) break;
    }
    const place = (x, y) => { const [dx, dy] = pull(x, y); return R(lift((x + dx) * k * flip, (y + dy) * k)); };
    for (const [x, y] of f.body) taken[square(place(x, y))] = 1;
    out.push({ n, place, pins: pins.map(q => ({ p: q.p, u: q.star.u, d: q.star.d, i: q.star.i, m: q.star.m })) });
  }
  return out;
}

const home = () => figures.map((f, n) => { const B = basis(f.c); return { n, place: (x, y) => turn(B, lift(x, y)), pins: f.stars.map((i, m) => { const v = [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]], d = Math.hypot(...v); return { p: f.at[m], u: unit(v), d, i, m: abs[i] + 5 * Math.log10(d / 32.61564) }; }) }; });

// Vertices as [x, y, z, how far from one of its stars], relative to the place, and the threads between the stars.
function make(from, placed) {
  const out = new Float32Array(verts * 4).fill(0), shown = [], threads = [];
  for (const { n, place, pins } of placed) {
    const f = figures[n]; let low = 1e9, high = 0; for (const p of pins) { low = Math.min(low, p.d); high = Math.max(high, p.d); }
    const deep = plate(pins.map(p => p.p), pins.map(p => [Math.log(p.d)]), 2e-4), mid = [0, 0, 0]; let far = 0;
    for (let v = f.v; v < f.v + f.n; v++) {
      const x = uvp[4 * v + 2], y = uvp[4 * v + 3], u = place(x, y), d = Math.exp(Math.min(Math.log(high) + .05, Math.max(Math.log(low) - .05, deep(x, y)[0]))); let e = 9;
      for (const p of pins) e = Math.min(e, Math.hypot(x - p.p[0], y - p.p[1]));
      out[4 * v] = u[0] * d; out[4 * v + 1] = u[1] * d; out[4 * v + 2] = u[2] * d; out[4 * v + 3] = e; far = Math.max(far, e); mid[0] += u[0] * d / f.n; mid[1] += u[1] * d / f.n; mid[2] += u[2] * d / f.n;
    }
    for (let v = f.v; v < f.v + f.n; v++) out[4 * v + 3] /= far || 1;
    shown.push({ n, mid, dir: unit(place(0, 0)), stars: pins.map(p => p.i) });
    // the shortest thread that joins all its stars
    const inside = [0], left = pins.map((_, i) => i).slice(1); while (left.length) { let b = null; for (const i of inside) for (const j of left) { const g = 1 - dot(pins[i].u, pins[j].u); if (!b || g < b.g) b = { g, i, j }; } inside.push(b.j); left.splice(left.indexOf(b.j), 1); const a = pins[b.i], c = pins[b.j]; threads.push(...a.u.map(v => v * a.d), inside.length / pins.length, ...c.u.map(v => v * c.d), n); }
  }
  const normals = new Float32Array(verts * 3); for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]], e = [0, 1, 2].map(i => out[4 * b + i] - out[4 * a + i]), g = [0, 1, 2].map(i => out[4 * c + i] - out[4 * a + i]), n = unit(cross(e, g)); for (const v of [a, b, c]) for (let i = 0; i < 3; i++) normals[3 * v + i] += n[i];
  }
  return { out, shown, normals, threads: new Float32Array(threads) };
}

onmessage = ({ data }) => {
  if (data.xyz) { ({ xyz, abs, figures, verts, uvp, index } = data); return; }
  const { id, from, ahead, seed } = data, placed = ahead ? fit(from, ahead, seed) : home(), r = make(from, placed);
  postMessage({ id, from, ...r }, [r.out.buffer, r.threads.buffer, r.normals.buffer]);
};
