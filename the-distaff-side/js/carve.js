// A worker that needle-felts the scenery: each thing is a soft union of balls, rods and boxes, meshed with surface nets.
import { THINGS } from './things.js';
import { min, max, abs, floor, ceil, exp, hypot, sin, cos, random, clamp } from './maths.js';

const lin = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };

class Lump {
  constructor() { this.prims = []; }
  // r: a radius or [rx, ry, rz]
  ball(x, y, z, r, col, k = 0.05) { const q = Array.isArray(r) ? r : [r, r, r]; this.prims.push({ t: 0, a: [x, y, z], q, m: max(...q), c: lin(col), k }); return this; }
  rod(a, b, ra, rb, col, k = 0.04) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; this.prims.push({ t: 1, a, d, l: max(1e-9, d[0] ** 2 + d[1] ** 2 + d[2] ** 2), ra, rb, c: lin(col), k }); return this; }
  // yaw turns it about y, pitch about x, roll about z
  box(x, y, z, h, r, col, k = 0.02, [yaw, pitch, roll] = [0, 0, 0]) { this.prims.push({ t: 2, a: [x, y, z], h: h.map((v) => max(0.001, v - r)), r, m: hypot(...h), c: lin(col), k, w: [cos(yaw), sin(yaw), cos(pitch), sin(pitch), cos(roll), sin(roll)] }); return this; }
  arc(points, r0, r1, col, k) { for (let i = 1; i < points.length; i++) { const f = (j) => r0 + (r1 - r0) * j / (points.length - 1); this.rod(points[i - 1], points[i], f(i - 1), f(i), col, k); } return this; }
}
function dist(p, x, y, z) {
  const X = x - p.a[0], Y = y - p.a[1], Z = z - p.a[2];
  if (p.t === 0) { const [a, b, c] = p.q; if (a === b && b === c) return hypot(X, Y, Z) - a; const k0 = hypot(X / a, Y / b, Z / c), k1 = hypot(X / a / a, Y / b / b, Z / c / c); return k1 < 1e-9 ? -min(a, b, c) : k0 * (k0 - 1) / k1; }
  if (p.t === 1) { const h = clamp((X * p.d[0] + Y * p.d[1] + Z * p.d[2]) / p.l); return hypot(X - p.d[0] * h, Y - p.d[1] * h, Z - p.d[2] * h) - (p.ra + (p.rb - p.ra) * h); }
  const [cy, sy, cp, sp, cr, sr] = p.w, x1 = cy * X - sy * Z, z1 = sy * X + cy * Z, y1 = cp * Y + sp * z1, z2 = -sp * Y + cp * z1, x2 = cr * x1 + sr * y1, y2 = -sr * x1 + cr * y1, a = abs(x2) - p.h[0], b = abs(y2) - p.h[1], c = abs(z2) - p.h[2];
  return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - p.r;
}
function solid(list, x, y, z) { let d = 1e3; for (const p of list) { const e = dist(p, x, y, z), h = max(p.k - abs(d - e), 0) / p.k; d = min(d, e) - h * h * p.k * 0.25; } return d; }

export function carve(name) {
  const def = THINGS[name], L = new Lump(), r = random(name.length * 97 + name.charCodeAt(0) * 13 + name.charCodeAt(1)); def.make(L, r);
  const P = L.prims, s = def.cell, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of P) for (let i = 0; i < 3; i++) { const q = p.t === 1 ? [min(p.a[i], p.a[i] + p.d[i]) - max(p.ra, p.rb), max(p.a[i], p.a[i] + p.d[i]) + max(p.ra, p.rb)] : [p.a[i] - (p.t ? p.m : p.q[i]), p.a[i] + (p.t ? p.m : p.q[i])]; lo[i] = min(lo[i], q[0] - s * 1.5); hi[i] = max(hi[i], q[1] + s * 1.5); }
  const n = lo.map((l, i) => ceil((hi[i] - l) / s) + 1), [nx, ny, nz] = n, field = new Float32Array(nx * ny * nz).fill(1), B = 6, near = new Map(), key = (i, j, k) => i + 400 * (j + 400 * k), diag = B * s * 0.87;
  for (let k = 0; k * B < nz; k++) for (let j = 0; j * B < ny; j++) for (let i = 0; i * B < nx; i++) {
    const c = [lo[0] + (i + 0.5) * B * s, lo[1] + (j + 0.5) * B * s, lo[2] + (k + 0.5) * B * s], list = P.filter((p) => dist(p, ...c) < diag * 1.25 + p.k * 2 + s); if (!list.length) continue; near.set(key(i, j, k), list);
    for (let z = k * B; z < min(nz, k * B + B); z++) for (let y = j * B; y < min(ny, j * B + B); y++) for (let x = i * B; x < min(nx, i * B + B); x++) field[x + nx * (y + ny * z)] = solid(list, lo[0] + x * s, lo[1] + y * s, lo[2] + z * s);
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], col = [], tri = [], e = s * 0.4;
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let inside = 0, cx = 0, cy = 0, cz = 0, m = 0; const at = (a, b, c) => field[x + a + nx * (y + b + ny * (z + c))], v = [at(0, 0, 0), at(1, 0, 0), at(0, 1, 0), at(1, 1, 0), at(0, 0, 1), at(1, 0, 1), at(0, 1, 1), at(1, 1, 1)];
    for (let i = 0; i < 8; i++) if (v[i] < 0) inside |= 1 << i; if (inside === 0 || inside === 255) continue;
    for (const [a, b, ax] of EDGES) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); cx += (a & 1) + (ax === 0 ? t : 0); cy += (a >> 1 & 1) + (ax === 1 ? t : 0); cz += (a >> 2) + (ax === 2 ? t : 0); m++; }
    let X = lo[0] + (x + cx / m) * s, Y = lo[1] + (y + cy / m) * s, Z = lo[2] + (z + cz / m) * s; const list = near.get(key(floor(x / B), floor(y / B), floor(z / B))) || P, f = (a, b, c) => solid(list, a, b, c);
    let gx = f(X + e, Y, Z) - f(X - e, Y, Z), gy = f(X, Y + e, Z) - f(X, Y - e, Z), gz = f(X, Y, Z + e) - f(X, Y, Z - e); const g = hypot(gx, gy, gz) || 1; gx /= g; gy /= g; gz /= g; const d = clamp(f(X, Y, Z), -s, s); X -= gx * d; Y -= gy * d; Z -= gz * d;
    let ao = 0; for (const h of [2.2 * s, 5 * s]) ao += clamp((h - f(X + gx * h, Y + gy * h, Z + gz * h)) / h); if (def.ground !== false) ao += 0.8 * clamp(1 - Y / (6 * s));
    let w = 0; const c = [0, 0, 0], ds = list.map((p) => dist(p, X, Y, Z)), least = min(...ds); list.forEach((p, i) => { const q = exp((least - ds[i]) / (s * 0.35)); w += q; for (let j = 0; j < 3; j++) c[j] += p.c[j] * q; });
    id[x + nx * (y + ny * z)] = pos.length / 3; pos.push(X, Y, Z); nor.push(gx * 127, gy * 127, gz * 127, 127 * clamp(1 - ao * 0.42, 0.15, 1)); col.push(c[0] / w, c[1] / w, c[2] / w, 255 * clamp((def.fuzz ? def.fuzz([X, Y, Z], c.map((v) => v / w)) : def.len || 0.03) / 0.5));
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? tri.push(a, c, b, b, c, d) : tri.push(a, b, c, b, d, c); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const o = x + nx * (y + ny * z), a = field[o] < 0;
    if (a !== field[o + 1] < 0) quad(id[o - nx - nx * ny], id[o - nx * ny], id[o - nx], id[o], !a);
    if (a !== field[o + nx] < 0) quad(id[o - 1 - nx * ny], id[o - nx * ny], id[o - 1], id[o], a);
    if (a !== field[o + nx * ny] < 0) quad(id[o - 1 - nx], id[o - nx], id[o - 1], id[o], !a);
  }
  // Loose fibres, spread by area.
  const area = []; let sum = 0; for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = [tri[i] * 3, tri[i + 1] * 3, tri[i + 2] * 3], u = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), v = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]); sum += hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); area.push(sum); }
  const N = def.fibres ?? 1500, hair = new ArrayBuffer(N * 20), hf = new Float32Array(hair), hi8 = new Int8Array(hair), hu8 = new Uint8Array(hair), order = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) { const j = floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  let t = 0; for (let i = 0; i < N; i++) { const want = (i + r()) / N * sum; while (area[t] < want && t < area.length - 1) t++; let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const [a, b, c] = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]], q = order[i], m = (k) => pos[a * 3 + k] * (1 - u - v) + pos[b * 3 + k] * u + pos[c * 3 + k] * v; hf.set([m(0), m(1), m(2)], q * 5); for (let k = 0; k < 4; k++) { hi8[q * 20 + 12 + k] = nor[a * 4 + k]; hu8[q * 20 + 16 + k] = col[a * 4 + k]; } }
  const V = pos.length / 3, mesh = new ArrayBuffer(V * 20), mf = new Float32Array(mesh), mi = new Int8Array(mesh), mu = new Uint8Array(mesh);
  for (let i = 0; i < V; i++) { mf.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], i * 5); for (let k = 0; k < 4; k++) { mi[i * 20 + 12 + k] = nor[i * 4 + k]; mu[i * 20 + 16 + k] = col[i * 4 + k]; } }
  return { name, mesh, index: new Uint32Array(tri), hair, fibres: N, size: max(...hi.map((h, i) => h - lo[i])) };
}
// corner, corner, axis
const EDGES = [[0, 1, 0], [2, 3, 0], [4, 5, 0], [6, 7, 0], [0, 2, 1], [1, 3, 1], [4, 6, 1], [5, 7, 1], [0, 4, 2], [1, 5, 2], [2, 6, 2], [3, 7, 2]];

if (typeof WorkerGlobalScope !== 'undefined') for (const name in THINGS) { const m = carve(name); postMessage(m, [m.mesh, m.index.buffer, m.hair]); }
