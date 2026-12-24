// The two of them: the meshes, the sixteen bars they dance, and the skirt, which was worked out beforehand and is put together again here from its 160 ways of moving.
import { sin, cos, sqrt, floor } from './gl.js';
const TYPES = { uint8: Uint8Array, int8: Int8Array, int16: Int16Array, uint16: Uint16Array, float32: Float32Array };
export const BAR = 2.5; // seconds
export async function loadPair() {
  const [spec, bin] = await Promise.all([fetch('data/pair.json').then(r => r.json()), fetch('data/pair.bin').then(r => r.arrayBuffer())]);
  const get = k => new TYPES[spec[k].type](bin, spec[k].at, spec[k].n), F = spec.frames, NB = spec.bones.length, turn = get('turn'), move = get('move'), track = get('track'), feet = get('feet'), spun = track[(F - 1) * 5 + 2] * F / (F - 1);
  const rounds = Math.round(spun / (2 * Math.PI)) * 2 * Math.PI, wrap = i => (i % F + F) % F;
  // Smooth in between the 24 pictures a second that were stored
  const four = f => { const i = floor(f), t = f - i, t2 = t * t, t3 = t2 * t; return [[wrap(i - 1), wrap(i), wrap(i + 1), wrap(i + 2)], [-.5 * t3 + t2 - .5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + .5 * t, .5 * t3 - .5 * t2]]; };
  const pose = new Float32Array(NB * 12), pair = { spec, get, frames: F, him: new Float32Array(288), her: new Float32Array(288), x: 0, z: 0, yaw: 0, still: 0, perBar: spec.perBar };
  // where they are at a time in frames; the angle keeps counting, it does not jump back at the end of the dance
  pair.where = f => { const [I, W] = four(f); let x = 0, z = 0, yaw = 0, rise = 0, still = 0; const base = floor(f); for (let k = 0; k < 4; k++) { const a = I[k] * 5, lap = floor((base - 1 + k) / F); x += W[k] * track[a]; z += W[k] * track[a + 1]; yaw += W[k] * (track[a + 2] + lap * rounds); rise += W[k] * track[a + 3]; still += W[k] * track[a + 4]; } return { x, z, yaw, rise, still }; };
  pair.foot = (f, side) => { const a = (wrap(Math.round(f)) * 2 + side) * 3; return [feet[a], feet[a + 2]]; };
  const [M, N] = spec.skirt, mean = get('skirtMean'), basis = get('skirtBasis'), blend = get('skirtMix'), K = spec.skirtBasis.k, V = M * N * 3, small = new Float32Array(V), R = 2 * M - 1, C = 2 * N; // big sheet
  pair.sheet = { rows: R, cols: C, points: new Float32Array(R * C * 3), normals: new Int16Array(R * C * 4) }; const P = pair.sheet.points, Q = pair.sheet.normals, at = (i, j) => (i * C + j) * 3;
  pair.go = f => {
    const [I, W] = four(f), here = pair.where(f); Object.assign(pair, here);
    for (let b = 0; b < NB; b++) {
      let x = 0, y = 0, z = 0, w = 0, tx = 0, ty = 0, tz = 0; const a0 = (I[1] * NB + b) * 4;
      for (let k = 0; k < 4; k++) { const a = (I[k] * NB + b) * 4, t = (I[k] * NB + b) * 3, s = turn[a] * turn[a0] + turn[a + 1] * turn[a0 + 1] + turn[a + 2] * turn[a0 + 2] + turn[a + 3] * turn[a0 + 3] < 0 ? -W[k] : W[k]; x += s * turn[a]; y += s * turn[a + 1]; z += s * turn[a + 2]; w += s * turn[a + 3]; tx += W[k] * move[t]; ty += W[k] * move[t + 1]; tz += W[k] * move[t + 2]; }
      const l = 1 / sqrt(x * x + y * y + z * z + w * w), u = 4 / 32767, o = b * 12; x *= l; y *= l; z *= l; w *= l;
      pose[o] = 1 - 2 * (y * y + z * z); pose[o + 1] = 2 * (x * y - z * w); pose[o + 2] = 2 * (x * z + y * w); pose[o + 3] = tx * u; pose[o + 4] = 2 * (x * y + z * w); pose[o + 5] = 1 - 2 * (x * x + z * z); pose[o + 6] = 2 * (y * z - x * w); pose[o + 7] = ty * u; pose[o + 8] = 2 * (x * z - y * w); pose[o + 9] = 2 * (y * z + x * w); pose[o + 10] = 1 - 2 * (x * x + y * y); pose[o + 11] = tz * u;
    }
    for (const who of ['him', 'her']) spec[who].bones.forEach((b, i) => pair[who].set(pose.subarray(b * 12, b * 12 + 12), i * 12));
    // the skirt, first coarse and where she would be if she did not turn ...
    small.set(mean); for (let k = 0; k < K; k++) { let c = 0; for (let q = 0; q < 4; q++) c += W[q] * blend[I[q] * K + k]; c /= 127; const o = k * V; for (let i = 0; i < V; i++) small[i] += c * basis[o + i]; }
    // ... then turned and carried to where she is, on every second point of the fine sheet, and the points in between by a cubic
    const s = sin(here.yaw), c = cos(here.yaw);
    for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const a = (i * N + j) * 3, b = at(2 * i, 2 * j), x = small[a], z = small[a + 2]; P[b] = x * c + z * s + here.x; P[b + 1] = small[a + 1]; P[b + 2] = -x * s + z * c + here.z; }
    for (let i = 0; i < R; i += 2) for (let j = 1; j < C; j += 2) { const a = at(i, (j + C - 3) % C), b = at(i, j - 1), d = at(i, (j + 1) % C), e = at(i, (j + 3) % C), o = at(i, j); for (let q = 0; q < 3; q++) P[o + q] = (9 * (P[b + q] + P[d + q]) - P[a + q] - P[e + q]) / 16; }
    for (let i = 1; i < R; i += 2) for (let j = 0; j < C; j++) { const a = at(Math.max(0, i - 3), j), b = at(i - 1, j), d = at(i + 1, j), e = at(Math.min(R - 1, i + 3), j), o = at(i, j); for (let q = 0; q < 3; q++) P[o + q] = (9 * (P[b + q] + P[d + q]) - P[a + q] - P[e + q]) / 16; }
    for (let i = 0; i < R; i++) { const u = Math.max(0, i - 1), d = Math.min(R - 1, i + 1); for (let j = 0; j < C; j++) {
      const a = at(u, j), b = at(d, j), e = at(i, j ? j - 1 : C - 1), g = at(i, j + 1 < C ? j + 1 : 0), rx = P[b] - P[a], ry = P[b + 1] - P[a + 1], rz = P[b + 2] - P[a + 2], cx = P[g] - P[e], cy = P[g + 1] - P[e + 1], cz = P[g + 2] - P[e + 2];
      const nx = ry * cz - rz * cy, ny = rz * cx - rx * cz, nz = rx * cy - ry * cx, l = 32767 / (sqrt(nx * nx + ny * ny + nz * nz) || 1), o = (i * C + j) * 4; Q[o] = nx * l; Q[o + 1] = ny * l; Q[o + 2] = nz * l; } }
  };
  // a point that stands still between them, in the world
  pair.world = p => { const s = sin(pair.yaw), c = cos(pair.yaw); return [p[0] * c + p[2] * s + pair.x, p[1], -p[0] * s + p[2] * c + pair.z]; };
  return pair;
}
