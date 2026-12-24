// The people behind the pins: one human mesh in five shapes, a skeleton, and a smoother copy of the mesh for close up.
import { gl, texture } from './gl.js';

export const q = {
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  inv: a => [-a[0], -a[1], -a[2], a[3]],
  axis: (v, t) => { const l = Math.hypot(...v) || 1, s = Math.sin(t / 2) / l; return [v[0] * s, v[1] * s, v[2] * s, Math.cos(t / 2)]; },
  rot: (a, v) => { const x = 2 * (a[1] * v[2] - a[2] * v[1]), y = 2 * (a[2] * v[0] - a[0] * v[2]), z = 2 * (a[0] * v[1] - a[1] * v[0]); return [v[0] + a[3] * x + a[1] * z - a[2] * y, v[1] + a[3] * y + a[2] * x - a[0] * z, v[2] + a[3] * z + a[0] * y - a[1] * x]; },
  mix: (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -t : t, r = a.map((x, i) => x * (1 - t) + b[i] * s), l = Math.hypot(...r); return r.map(x => x / l); },
  /** The shortest turn that takes direction a to direction b. */
  from: (a, b) => { const la = Math.hypot(...a), lb = Math.hypot(...b), d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb), k = 1 / (la * lb), r = [(a[1] * b[2] - a[2] * b[1]) * k, (a[2] * b[0] - a[0] * b[2]) * k, (a[0] * b[1] - a[1] * b[0]) * k, 1 + d], l = Math.hypot(...r); return l < 1e-4 ? [1, 0, 0, 0] : r.map(x => x / l); },
  /** The turn whose columns are the given right-handed axes. */
  basis: (x, y, z) => { const t = x[0] + y[1] + z[2]; let r;
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; r = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
    else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; r = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
    else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; r = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
    else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; r = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; } return r; },
};
export const v = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

export const VERT = `
layout(location=0) in vec3 pos; layout(location=1) in uvec4 bone; layout(location=2) in vec4 weight; layout(location=3) in float id;
uniform sampler2D bones, morphs; uniform vec2 size; uniform int row; uniform float face[8], deep; uniform int faceRows;
out float z;
void main() {
  vec3 p = pos;
  if (faceRows > 0) for (int k = 0; k < 8; k++) if (face[k] != 0.) { int n = int(id); p += face[k] * texelFetch(morphs, ivec2(n & 255, (n >> 8) + k * faceRows), 0).xyz; }
  vec3 o = vec3(0);
  for (int i = 0; i < 4; i++) { if (weight[i] == 0.) continue; int b = int(bone[i]) * 2; vec4 q = texelFetch(bones, ivec2(b, row + gl_InstanceID), 0), t = texelFetch(bones, ivec2(b + 1, row + gl_InstanceID), 0);
    vec3 c = p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); o += weight[i] * (c * t.w + t.xyz); }
  z = o.z * deep; gl_Position = vec4(o.xy / size * 2. - 1., clamp(-o.z / 900., -1., 1.), 1.);
}`;
export const FRAG = `in float z; out float o; void main() { o = z; }`;

export const DEEP = .6;    // depth is squeezed a little, as in any relief
export const ROWS = 56;   // how many bodies can be drawn in one frame
export let B = null;      // everything read from people.bin
let boneTex, boneData, morphTex;

export async function load(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('people.bin ' + r.status);
  const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const T = { int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array, float32: Float32Array }, a = {};
  for (const k in h.arrays) { const [at, size, type] = h.arrays[k]; a[k] = new T[type](buf, 4 + n + at, size); }
  B = { ...h, a, id: Object.fromEntries(h.bones.map((b, i) => [b, i])), joints: {}, vao: {}, units: h.units };
  for (const p of h.people) { const j = a['j_' + p]; B.joints[p] = Array.from({ length: j.length / 3 }, (_, i) => [j[i * 3], j[i * 3 + 1], j[i * 3 + 2]]); }
  boneData = new Float32Array(ROWS * h.bones.length * 8); boneTex = texture(h.bones.length * 2, ROWS, gl.RGBA32F, gl.RGBA, gl.FLOAT, boneData);
  return B;
}

/** Catmull-Clark on the shared topology. Returns a function that refines any per-vertex array, and the new faces. */
function refine(F, n) {
  const m = F.length / 4, edge = new Map(), ends = [], near = [], FE = new Int32Array(m * 4);
  for (let f = 0; f < m; f++) for (let k = 0; k < 4; k++) {
    const a = F[f * 4 + k], b = F[f * 4 + (k + 1) % 4], key = a < b ? a * 65536 + b : b * 65536 + a; let e = edge.get(key);
    if (e === undefined) { e = ends.length; edge.set(key, e); ends.push([a, b]); near.push([]); } near[e].push(f); FE[f * 4 + k] = e;
  }
  const E = ends.length, N = n + E + m, deg = new Uint8Array(n), rim = new Uint8Array(n);
  ends.forEach(([a, b], e) => { deg[a]++; deg[b]++; if (near[e].length === 1) rim[a] = rim[b] = 1; });
  const faces = new Uint16Array(m * 16); let o = 0;
  for (let f = 0; f < m; f++) for (let k = 0; k < 4; k++) { faces[o++] = F[f * 4 + k]; faces[o++] = n + FE[f * 4 + k]; faces[o++] = n + E + f; faces[o++] = n + FE[f * 4 + (k + 3) % 4]; }
  const run = (s, c) => { const d = new Float32Array(N * c), sum = new Float32Array(n * c);
    for (let f = 0; f < m; f++) for (let i = 0; i < c; i++) { let t = 0; for (let k = 0; k < 4; k++) t += s[F[f * 4 + k] * c + i]; d[(n + E + f) * c + i] = t / 4; }
    for (let f = 0; f < m; f++) for (let k = 0; k < 4; k++) { const a = F[f * 4 + k]; if (!rim[a]) for (let i = 0; i < c; i++) sum[a * c + i] += d[(n + E + f) * c + i] / deg[a]; }
    for (let e = 0; e < E; e++) { const [a, b] = ends[e], two = near[e].length === 2; for (let i = 0; i < c; i++) { const mid = (s[a * c + i] + s[b * c + i]) / 2;
      d[(n + e) * c + i] = two ? mid / 2 + (d[(n + E + near[e][0]) * c + i] + d[(n + E + near[e][1]) * c + i]) / 4 : mid;
      if (two) { if (!rim[a]) sum[a * c + i] += 2 * mid / deg[a]; if (!rim[b]) sum[b * c + i] += 2 * mid / deg[b]; } else { sum[a * c + i] += mid / 4; sum[b * c + i] += mid / 4; } } }
    for (let a = 0; a < n; a++) for (let i = 0; i < c; i++) d[a * c + i] = rim[a] ? sum[a * c + i] + s[a * c + i] / 2 : deg[a] ? (sum[a * c + i] + (deg[a] - 3) * s[a * c + i]) / deg[a] : s[a * c + i];
    return d; };
  return { N, faces, run, ends, E, n, m };
}

const buffer = (kind, data) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
const triangles = F => { const t = new Uint16Array(F.length * 1.5); for (let i = 0, o = 0; i < F.length; i += 4) { t[o++] = F[i]; t[o++] = F[i + 1]; t[o++] = F[i + 2]; t[o++] = F[i]; t[o++] = F[i + 2]; t[o++] = F[i + 3]; } return t; };

let fine = null;
function prepare() {   // the parts all five people share
  const { a, verts: n } = B, r = refine(a.faces, n), bone = new Uint8Array(r.N * 4), weight = new Uint8Array(r.N * 4);
  const blend = (at, from) => { const s = {}; for (const k of from) for (let i = 0; i < 4; i++) { const w = a.weight[k * 4 + i]; if (w) s[a.bone[k * 4 + i]] = (s[a.bone[k * 4 + i]] || 0) + w; }
    const l = Object.entries(s).sort((x, y) => y[1] - x[1]).slice(0, 4), t = l.reduce((x, y) => x + y[1], 0); let left = 255; l.forEach(([b, w], i) => { const u = i ? Math.floor(w / t * 255) : 0; bone[at * 4 + i] = b; weight[at * 4 + i] = u; left -= u; }); weight[at * 4] = left; };
  for (let i = 0; i < n; i++) blend(i, [i]);
  r.ends.forEach((e, i) => blend(n + i, e)); for (let f = 0; f < r.m; f++) blend(n + r.E + f, a.faces.subarray(f * 4, f * 4 + 4));
  const rows = Math.ceil(r.N / 256), data = new Float32Array(256 * rows * 8 * 4);
  B.units.forEach((u, k) => { const s = new Float32Array(n * 3), ui = a['ui_' + u], ud = a['ud_' + u]; ui.forEach((p, i) => { for (let c = 0; c < 3; c++) s[p * 3 + c] = ud[i * 3 + c] / B.scale / 4; });
    const d = r.run(s, 3); for (let i = 0; i < r.N; i++) for (let c = 0; c < 3; c++) data[(k * rows * 256 + i) * 4 + c] = d[i * 3 + c]; });
  morphTex = texture(256, rows * 8, gl.RGBA32F, gl.RGBA, gl.FLOAT, data);
  const attributes = (bone, weight, faces, N) => ({ bone: buffer(gl.ARRAY_BUFFER, bone), weight: buffer(gl.ARRAY_BUFFER, weight), id: buffer(gl.ARRAY_BUFFER, Float32Array.from({ length: N }, (_, i) => i)), tri: triangles(faces) });
  gl.bindVertexArray(null);
  fine = { r, rows, near: attributes(bone, weight, r.faces, r.N), far: attributes(a.bone, a.weight, a.faces, n) };
}

/** The mesh of one person, near (smooth, with a face that moves) or far. Built the first time it is asked for. */
function mesh(person, near) {
  const key = person + near; if (B.vao[key]) return B.vao[key]; if (!fine) prepare();
  const s = Float32Array.from(B.a['v_' + person], x => x / B.scale), pos = near ? fine.r.run(s, 3) : s, A = near ? fine.near : fine.far;
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  buffer(gl.ARRAY_BUFFER, pos); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, A.bone); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 4, gl.UNSIGNED_BYTE, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, A.weight); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, A.id); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0);
  A.index ||= gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, A.index); if (!A.sent) { gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, A.tri, gl.STATIC_DRAW); A.sent = true; }
  gl.bindVertexArray(null); return B.vao[key] = vao;
}
export const warm = (person, near) => mesh(person, near);

/** A pose is a turn in world axes per bone (rest pose = no turn) and a place for the root. This writes it into a row of the bone texture. */
export function write(row, person, pose, place) {   // place: { at: [x, y, z], turn: quaternion, scale }
  const J = B.joints[person], n = B.bones.length, P = pose.P ||= [], s = place.scale;
  for (let i = 0; i < n; i++) { const p = B.parent[i]; P[i] = p < 0 ? pose.root : v.add(P[p], q.rot(pose.R[p], v.sub(J[i], J[p]))); }
  for (let i = 0; i < n; i++) {
    const R = q.mul(place.turn, pose.R[i]), t = v.add(place.at, v.sub(q.rot(place.turn, P[i]), q.rot(R, J[i])), s), o = (row * n + i) * 8;
    boneData.set(R, o); boneData.set(t, o + 4); boneData[o + 7] = s;
  }
}
/** The same for a few bones that are already in place around `at`. */
export function put(row, list, J, R, P, s, at) { const n = B.bones.length; for (const i of list) { const o = (row * n + i) * 8, t = v.add(at, v.sub(P[i], q.rot(R[i], J[i])), s); boneData.set(R[i], o); boneData.set(t, o + 4); boneData[o + 7] = s; } }
/** Sends the poses, then draws. jobs: { person, near, row, count, parts: [0..3] or null, face: weights or null } */
export function draw(prog, into, size, jobs) {
  const n = B.bones.length, u = prog.u; let rows = 0; for (const j of jobs) rows = Math.max(rows, j.row + (j.count || 1));
  gl.useProgram(prog.id); gl.bindFramebuffer(gl.FRAMEBUFFER, into.fb); gl.viewport(0, 0, into.w, into.h);
  gl.enable(gl.DEPTH_TEST); gl.clearColor(-99, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, boneTex); if (rows) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n * 2, rows, gl.RGBA, gl.FLOAT, boneData);
  gl.uniform1i(u.bones, 0); gl.uniform1i(u.morphs, 1); gl.uniform2f(u.size, ...size); gl.uniform1f(u.deep, DEEP);
  for (const j of jobs) {
    const vao = mesh(j.person, !!j.near), m = j.near ? 24 : 6; gl.useProgram(prog.id); gl.bindVertexArray(vao); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, morphTex);
    gl.uniform1i(u.row, j.row); gl.uniform1i(u.faceRows, j.near && j.face ? fine.rows : 0); if (j.face) gl.uniform1fv(u.face, j.face);
    let at = 0; B.parts.forEach((c, k) => { if (!j.parts || j.parts.includes(k)) gl.drawElementsInstanced(gl.TRIANGLES, c * m, gl.UNSIGNED_SHORT, at * m * 2, j.count || 1); at += c; });
  }
  gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST);
}
export const rest = person => ({ R: B.bones.map(() => [0, 0, 0, 1]), root: B.joints[person][0].slice() });
