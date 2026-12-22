// The accused. One unit is ten centimetres. x points where the bird faces, y is up, z is the bird's right.
//
// Every feather is rooted on one of seven parametric sheets (body, head, two wings, tail, two thighs). The sheets are
// evaluated here on the CPU each frame and handed to the GPU as a texture, so posing the bird means bending a sheet and
// the plumage follows.
'use strict';

const NS = 96, NT = 48, LAYERS = 7;
const BODY = 0, HEAD = 1, WING_R = 2, WING_L = 3, TAIL = 4, THIGH_R = 5, THIGH_L = 6;
const PERCH_Y = 0.5;
const EYE = { x: 0.045, y: 0.028, z: 0.129 };

// Catmull-Rom through rows of numbers, t in 0..1 across the whole table.
function spline(rows, t) {
  const n = rows.length - 1, f = clamp(t) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
  const a = rows[Math.max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[Math.min(n, i + 2)];
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u));
}
// Same, for tables whose first column is the position to look up.
function tableAt(rows, x) {
  let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < x) i++;
  const u = clamp((x - rows[i][0]) / (rows[i + 1][0] - rows[i][0]));
  return spline(rows, (i + u) / (rows.length - 1));
}

const HEAD_PROFILE = [ // x, centre y, up, down, half width
  [-0.205, -0.025, 0.0, 0.0, 0.0],
  [-0.19, -0.025, 0.062, 0.07, 0.062],
  [-0.14, -0.015, 0.118, 0.13, 0.112],
  [-0.06, 0.0, 0.15, 0.16, 0.138],
  [0.02, 0.004, 0.152, 0.15, 0.136],
  [0.08, 0.0, 0.134, 0.124, 0.116],
  [0.13, -0.007, 0.104, 0.092, 0.088],
  [0.165, -0.014, 0.07, 0.064, 0.063],
  [0.195, -0.022, 0.044, 0.044, 0.044],
];
const WING_SPINE = [ // x, y, z, half height
  [0.44, 1.60, 0.34, 0.05], [0.27, 1.56, 0.47, 0.25], [-0.08, 1.44, 0.535, 0.35], [-0.48, 1.29, 0.47, 0.32],
  [-0.92, 1.10, 0.29, 0.19], [-1.3, 0.96, 0.16, 0.085], [-1.68, 0.83, 0.09, 0.02],
];

const ring = (cx, cy, up, dn, w, th) => {
  const c = Math.cos(th), s = Math.sin(th);
  return [cx, cy + c * (c > 0 ? up : dn), s * w];
};

const RIGID = {
  [HEAD]: (s, t) => { const r = tableAt(HEAD_PROFILE, mix(-0.205, 0.195, s)); return ring(mix(-0.205, 0.195, s), r[1], Math.max(0, r[2]), Math.max(0, r[3]), Math.max(0, r[4]), t * 2 * Math.PI); },
  wing(s, t, side) {
    const u = 1 - s, c = spline(WING_SPINE, u), e = spline(WING_SPINE, Math.min(1, u + 0.02)), d = spline(WING_SPINE, Math.max(0, u - 0.02));
    const l = Math.hypot(e[0] - d[0], e[1] - d[1]), tx = (e[0] - d[0]) / l, ty = (e[1] - d[1]) / l, q = 2 * t - 1;
    const wrap = Math.sqrt(1 - (q < 0 ? 0.86 : 0.55) * q * q);
    return [c[0] - ty * q * c[3], c[1] + tx * q * c[3], side * c[2] * wrap];
  },
  [WING_R]: (s, t) => RIGID.wing(s, t, 1),
  [WING_L]: (s, t) => RIGID.wing(s, t, -1),
  [TAIL]: (s, t) => { const u = 1 - s, q = 2 * t - 1, w = mix(0.1, 0.19, u); return [-0.95 - 1.08 * u, 1.07 - 0.36 * u + 0.05 * u * u - 0.05 * q * q, q * w]; },
  thigh(s, t, side) { const u = 1 - s, r = mix(0.2, 0.042, Math.pow(u, 0.8)), a = t * 2 * Math.PI; return [-0.1 - 0.07 * u + Math.cos(a) * r * 1.15, 1.2 - 0.34 * u, side * (0.2 - 0.02 * u) + Math.sin(a) * r]; },
  [THIGH_R]: (s, t) => RIGID.thigh(s, t, 1),
  [THIGH_L]: (s, t) => RIGID.thigh(s, t, -1),
};

/** Mutable pose. Angles in radians; yaw is positive towards the bird's left. */
function restPose() {
  return {
    neck: [0.57, 2.42, 0],            // where the skull hinges on the neck
    yaw: 0, pitch: 0, roll: 0,        // skull
    lean: 0, leanSide: 0,             // trunk, about the hips
    puff: 0, breath: 0, sitting: false,
    unroll: 0,                        // 1 lays the trunk out flat as a country of feathers,
    blink: [0, 0], nict: [0, 0], pupil: 0.42,
    legs: [{ dz: 0, lift: 0 }, { dz: 0, lift: 0 }],
  };
}

const HIP = [-0.05, 1.05, 0];
const LAND_WIDTH = 3.4;

// Rolling ground for the unrolled bird; it falls away at the edges.
const downs = (x, z) => 0.075 * Math.sin(x * 2.3 + 0.6) * Math.cos(z * 2.7 + 0.4) + 0.045 * Math.sin(x * 4.7 + z * 3.3) + 0.03 * Math.cos(z * 7.1 - x * 2.2) - 0.55 * Math.pow(Math.abs(z) / 1.7, 4);

class Bird {
  constructor(gpu) {
    this.gpu = gpu;
    this.pose = restPose();
    this.pos = new Float32Array((NT + 1) * NS * LAYERS * 4);
    this.nrm = new Float32Array((NT + 1) * NS * LAYERS * 4);
    this.rest = { pos: new Float32Array(this.pos.length), nrm: new Float32Array(this.pos.length) };
    for (let l = 1; l < LAYERS; l++) this.fill(this.rest, l, RIGID[l]);
    const gl = gpu.gl;
    this.tPos = gpu.texture(NT + 1, NS * LAYERS, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST);
    this.tNrm = gpu.texture(NT + 1, NS * LAYERS, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST);
    this.land = null;
    this.update();
    this.survey();
    this.buildFeathers();
    this.buildMeshes();
  }

  idx(l, i, j) { return ((l * NS + i) * (NT + 1) + j) * 4; }

  // Samples a surface function over one sheet and derives outward normals from it.
  fill(dst, l, fn) {
    for (let i = 0; i < NS; i++) for (let j = 0; j <= NT; j++) {
      const p = fn(i / (NS - 1), j / NT), k = this.idx(l, i, j);
      dst.pos[k] = p[0]; dst.pos[k + 1] = p[1]; dst.pos[k + 2] = p[2];
    }
    this.normals(dst, l);
  }

  normals(dst, l) {
    const P = dst.pos, N = dst.nrm, wrap = l !== WING_R && l !== WING_L && l !== TAIL, flip = l === WING_L ? -1 : 1;
    for (let i = 0; i < NS; i++) for (let j = 0; j <= NT; j++) {
      const a = this.idx(l, Math.min(NS - 1, i + 1), j), b = this.idx(l, Math.max(0, i - 1), j);
      const c = this.idx(l, i, wrap ? (j + 1) % NT : Math.min(NT, j + 1)), d = this.idx(l, i, wrap ? (j + NT - 1) % NT : Math.max(0, j - 1));
      const sx = P[a] - P[b], sy = P[a + 1] - P[b + 1], sz = P[a + 2] - P[b + 2], tx = P[c] - P[d], ty = P[c + 1] - P[d + 1], tz = P[c + 2] - P[d + 2];
      let nx = ty * sz - tz * sy, ny = tz * sx - tx * sz, nz = tx * sy - ty * sx;
      const m = flip / (Math.hypot(nx, ny, nz) || 1), k = this.idx(l, i, j);
      N[k] = nx * m; N[k + 1] = ny * m; N[k + 2] = nz * m;
    }
  }

  // Measures the resting trunk so it can be unrolled without distorting the plumage: x along the ground and the local
  // enlargement, both per row, chosen so the map stays conformal.
  survey() {
    const x = [0], f = [], c = [];
    for (let i = 0; i < NS; i++) {
      let circ = 0;
      for (let j = 0; j < NT; j++) { const a = this.idx(BODY, i, j), b = a + 4, P = this.pos; circ += Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); }
      c.push(circ); f.push(LAND_WIDTH / circ);
      if (i) x.push(x[i - 1] + V.len(V.sub(this.at(BODY, i / (NS - 1), 0.25), this.at(BODY, (i - 1) / (NS - 1), 0.25))) * (f[i] + f[i - 1]) / 2);
    }
    const end = x[NS - 1];
    this.land = { x: x.map(v => v - end + 1.7), f, c };
  }

  // Ground point under the unrolled bird: s along, z across.
  ground(s, z) {
    const i = clamp(s) * (NS - 1), a = Math.min(NS - 2, Math.floor(i)), x = mix(this.land.x[a], this.land.x[a + 1], i - a);
    return [x, 1.55 + downs(x, z), z];
  }

  // How unrolled a given row still is. The neck closes first and the rest follows it back to the tail.
  unrolled(s) { return clamp(this.pose.unroll * 1.9 - 0.9 * s); }

  headMatrix() {
    const p = this.pose;
    if (p.unroll > 0) {
      const k = ease(this.unrolled(1)), at = V.add(V.lerp(p.neck, [2.25, 0.35, 0], k), [0, 0.35 * Math.sin(k * Math.PI), 0]);
      return chain(M.trs(...at), M.ry(p.yaw), M.rz(p.pitch - 0.5 * Math.sin(k * Math.PI)), M.rx(p.roll), M.trs(0.06, 0.075, 0));
    }
    return chain(M.trs(...p.neck), M.ry(p.yaw), M.rz(p.pitch), M.rx(p.roll), M.trs(0.06, 0.075, 0));
  }

  trunkMatrix() {
    const p = this.pose;
    return chain(M.trs(...HIP), M.rx(p.leanSide), M.rz(p.lean), M.trs(-HIP[0], -HIP[1], -HIP[2]));
  }

  // Rebuilds the sheets for the current pose and uploads them.
  update() {
    const p = this.pose, P = this.pos, N = this.nrm;
    const trunk = this.trunkMatrix(), head = this.headM = this.headMatrix();
    const inv = M.inv(trunk), hinge = M.point(inv, p.neck), headLocal = M.mul(inv, head);
    const up = V.norm(M.dir(headLocal, [0, 1, 0]));
    // Neck: a cubic from the breast up to the skull hinge.
    const c0 = [0.25, 1.62, 0], d = V.len(V.sub(hinge, c0));
    const c1 = V.mad(c0, [0.62, 0.78, 0], 0.36 * d), c2 = V.mad(hinge, V.norm(V.lerp([0.05, 1, 0], up, 0.6)), -0.34 * d), short = clamp(0.88 / d, 0.75, 1.5);
    const bez = t => { const m = 1 - t, a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, e = t * t * t; return [0, 1, 2].map(k => a * c0[k] + b * c1[k] + c * c2[k] + e * hinge[k]); };
    const br = 1 + 0.018 * Math.sin(p.breath), pf = 1 + 0.2 * p.puff, np = (1 + 0.42 * p.puff) * Math.pow(short, 0.55);
    const rows = [
      [-1.12, 1.05, 0, 0.09, 0.10, 0.15], [-0.86, 1.16, 0, 0.19, 0.22, 0.29], [-0.5, 1.30, 0, 0.32 * (1 + 0.04 * p.puff), 0.37 * (1 + 0.08 * p.puff), 0.41 * (1 + 0.05 * p.puff)],
      [-0.1, 1.46, 0, 0.40 * br * (1 + 0.08 * p.puff), 0.47 * br * (1 + 0.14 * p.puff), 0.49 * br * (1 + 0.10 * p.puff)], [0.25, 1.62, 0, 0.40 * br * pf, 0.48 * br * pf, 0.485 * br * pf],
      [...bez(0.36), 0.31 * np, 0.38 * np, 0.38 * np], [...bez(0.64), 0.212 * np, 0.25 * np, 0.25 * np],
      [...bez(0.85), 0.152 * (1 + 0.6 * (np - 1)), 0.172 * (1 + 0.6 * (np - 1)), 0.163 * (1 + 0.6 * (np - 1))], [...bez(1), 0.112, 0.12, 0.112],
    ];
    const fr = [];
    for (let i = 0; i < NS; i++) fr.push(spline(rows, i / (NS - 1)));
    const twist = p.yaw * 0.55;
    for (let i = 0; i < NS; i++) {
      const f = fr[i], a = fr[Math.max(0, i - 1)], b = fr[Math.min(NS - 1, i + 1)];
      const T = V.norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), tw = twist * smooth(0.55, 1, i / (NS - 1));
      let S = V.norm(V.cross(T, V.norm(V.cross([0, 0, 1], T))));
      let U = V.cross(S, T);
      const cs = Math.cos(tw), sn = Math.sin(tw), S1 = V.add(V.mul(S, cs), V.mul(U, sn)); U = V.sub(V.mul(U, cs), V.mul(S, sn)); S = S1;
      for (let j = 0; j <= NT; j++) {
        const th = j / NT * 2 * Math.PI, c = Math.cos(th), s = Math.sin(th), ru = c * (c > 0 ? f[3] : f[4]), rs = s * f[5], k = this.idx(BODY, i, j);
        for (let q = 0; q < 3; q++) P[k + q] = f[q] + U[q] * ru + S[q] * rs;
        P[k + 3] = 1;
      }
      if (p.unroll > 0) this.unrollRow(i, V.mad(f, U, f[3]), U, S);
    }
    this.normals(this, BODY);
    const apply = (m, l, src) => {
      const e = this.idx(l + 1, 0, 0), sp = src.pos, sn = src.nrm;
      for (let k = this.idx(l, 0, 0); k < e; k += 4) {
        const x = sp[k], y = sp[k + 1], z = sp[k + 2], a = sn[k], b = sn[k + 1], c = sn[k + 2];
        P[k] = m[0] * x + m[4] * y + m[8] * z + m[12]; P[k + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; P[k + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; if (l) P[k + 3] = l === HEAD ? Math.hypot(m[0], m[1], m[2]) : 1;
        N[k] = m[0] * a + m[4] * b + m[8] * c; N[k + 1] = m[1] * a + m[5] * b + m[9] * c; N[k + 2] = m[2] * a + m[6] * b + m[10] * c;
      }
    };
    apply(trunk, BODY, this);
    apply(head, HEAD, this.rest);
    const away = ease(clamp(p.unroll * 1.25)), parts = [[WING_R, [0.3, -1.9, 1.7]], [WING_L, [0.3, -1.9, -1.7]], [TAIL, [-1.6, -2.2, 0]], [THIGH_R, [0, -2.5, 0]], [THIGH_L, [0, -2.5, 0]]];
    const spread = M.id(); spread[10] = (1 + 0.13 * p.puff) * br;
    if (p.sitting) for (const q of parts.slice(3)) q[1] = [0, 0.34, 0];
    for (const [l, off] of parts) apply(chain(M.trs(...V.mul(off, p.sitting && off[1] > 0 ? 1 : away)), trunk, spread), l, this.rest);
    const gl = this.gpu.gl;
    for (const [t, d2] of [[this.tPos, P], [this.tNrm, N]]) {
      gl.bindTexture(gl.TEXTURE_2D, t.t);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NT + 1, NS * LAYERS, gl.RGBA, gl.FLOAT, d2);
    }
  }

  // Uncurls one ring of the trunk about its dorsal point and carries it towards its place on the ground.
  unrollRow(i, dorsal, U, S) {
    const u = this.unrolled(i / (NS - 1)), k = 1 - u, L = this.land, P = this.pos, g = ease(u);
    const C = mix(L.c[i], LAND_WIDTH, g), D = V.lerp(dorsal, [L.x[i], 1.55, 0], g), up = V.norm(V.lerp(U, [0, 1, 0], g)), sd = V.norm(V.lerp(S, [0, 0, 1], g));
    const settle = smooth(0.7, 1, k), curl = Math.max(1e-3, k * k * (3 - 2 * k)), scale = mix(1, L.f[i], g);
    for (let j = 0; j <= NT; j++) {
      const t = j / NT, w = t <= 0.5 ? t : t - 1, ph = w * 2 * Math.PI * curl, r = C / (2 * Math.PI * curl), a = r * Math.sin(ph), b = -r * (1 - Math.cos(ph)) + g * downs(D[0], w * C);
      const q = this.idx(BODY, i, j);
      for (let c = 0; c < 3; c++) P[q + c] = mix(D[c] + sd[c] * a + up[c] * b, P[q + c], settle);
      P[q + 3] = scale;
    }
  }

  // Point on a sheet, in bird space, for the current pose.
  at(l, s, t) {
    const k = this.idx(l, Math.round(clamp(s) * (NS - 1)), Math.round(((t % 1) + 1) % 1 * NT));
    return [this.pos[k], this.pos[k + 1], this.pos[k + 2]];
  }

  buildFeathers() {
    const R = rng(1908), out = [], j = k => (R() - 0.5) * 2 * k;
    // layer, s, t, length, half width, angle, lift, colour, iridescence, kind, band start, band end, cup
    const put = (l, s, t, L, W, ang, lift, col, ir = 0, kind = 0, b0 = 2, b1 = 2, cup = 0.3) => {
      const tone = 1 + j(0.13);
      out.push(l, s, ((t % 1) + 1) % 1, R(), L * (1 + j(kind === 2 ? 0.02 : 0.16)), W * (1 + j(0.08)), ang + j(kind === 2 ? 0.02 : kind ? 0.09 : 0.15), lift * (1 + j(0.35)), col[0] * tone, col[1] * tone, col[2] * tone, ir, kind, b0, b1, cup);
    };
    const lerp3 = (stops, x) => { let i = 0; while (i < stops.length - 2 && stops[i + 1][0] < x) i++; const u = smooth(stops[i][0], stops[i + 1][0], x); return stops[i].slice(1).map((v, k) => mix(v, stops[i + 1][k + 1], u)); };

    // Trunk and neck, in staggered rows from rump to nape. Rows are spaced by arc length.
    const SLATE = [0.066, 0.078, 0.1];
    const back = [[0, 0.62, 0.64, 0.67], [0.2, 0.55, 0.58, 0.62], [0.34, 0.33, 0.36, 0.41], [0.55, 0.2, 0.225, 0.27], [0.66, 0.075, 0.085, 0.105], [1, ...SLATE]];
    const belly = [[0, 0.36, 0.39, 0.44], [0.4, 0.26, 0.285, 0.335], [0.55, 0.17, 0.18, 0.215], [0.66, 0.09, 0.09, 0.11], [1, ...SLATE]];
    const len = s => mix(0.22, 0.062, smooth(0.28, 0.72, s)), arc = [];
    let total = 0;
    for (let i = 0; i < NS; i++) { if (i) total += V.len(V.sub(this.at(BODY, i / (NS - 1), 0.25), this.at(BODY, (i - 1) / (NS - 1), 0.25))); arc.push(total); }
    const sAt = a => { let i = 1; while (i < NS - 1 && arc[i] < a) i++; return (i - 1 + (a - arc[i - 1]) / (arc[i] - arc[i - 1])) / (NS - 1); };
    let row = 0;
    for (let a = 0.02; a < total * 0.997; row++) {
      const s = sAt(a), L = len(s), W = L * mix(0.34, 0.25, s);
      let circ = 0;
      for (let q = 0; q < NT; q++) circ += V.len(V.sub(this.at(BODY, s, (q + 1) / NT), this.at(BODY, s, q / NT)));
      const n = Math.max(8, Math.round(circ / (W * 1.02)));
      for (let q = 0; q < n; q++) {
        const t = (q + (row % 2) * 0.5 + j(0.16)) / n, dn = 0.5 - 0.5 * Math.cos(t * 2 * Math.PI), v = lerp3(back, s), b = lerp3(belly, s), m = smooth(0.35, 0.75, dn);
        const ir = smooth(0.565, 0.68, s) * (1 - smooth(0.95, 1, s)) * (0.85 + 0.15 * R());
        put(BODY, s + j(0.004), t, L, W, 0, mix(0.16, 0.13, s), [0, 1, 2].map(k => mix(v[k], b[k], m)), ir, 0, 2, 2, 0.34);
      }
      a += L * 0.265;
    }

    // Skull: tiny bristling feathers that part around the eye the way water parts around a stone, then pour down the neck.
    for (let r = 0, x = 0.975; x > 0.07; r++) {
      const hx = mix(-0.205, 0.195, x), L0 = mix(0.07, 0.03, smooth(0.3, 0.95, x)), W0 = L0 * 0.17;
      const pr = tableAt(HEAD_PROFILE, hx), circ = Math.PI * (pr[2] / 2 + pr[3] / 2 + pr[4]), n = Math.round(circ / (W0 * 1.05));
      for (let q = 0; q < n; q++) {
        const t = (q + (r % 2) * 0.5 + j(0.4)) / n, sx = x + j(0.014), p = RIGID[HEAD](sx, t), right = p[2] > 0;
        const ex = p[0] - EYE.x, ey = p[1] - EYE.y, side = Math.abs(p[2]) > 0.05, d = side ? Math.hypot(ex, ey) : 9;
        if (d < 0.056) continue;
        const R2 = Math.min(0.5, 0.0036 / (d * d)), ph = Math.atan2(ey, ex), pour = Math.max(smooth(0.05, -0.13, p[0]) * smooth(0.1, -0.05, p[1]), smooth(-0.045, -0.095, p[1]) * smooth(0.12, 0.07, p[0]));
        const vx = -(1 - R2 * Math.cos(2 * ph)) * mix(1, 0.3, pour), vy = R2 * Math.sin(2 * ph) - 0.12 - pour * 0.95;
        const toward = side && ex > 0 ? Math.min(1, (d - 0.042) / 0.04) : 1, L = L0 * (1 + 0.9 * pour);
        put(HEAD, sx, t, L * Math.max(0.35, toward), W0 * (1 + 0.3 * pour), Math.atan2(vy * (right ? -1 : 1), -vx), 0.17 + 0.10 * pour, V.mul(SLATE, 1.12 + 0.3 * smooth(0.8, 1, x)), 0, pour > 0.66 ? 1.25 : 1, 2, 2, 0.3);
      }
      x -= L0 * 0.24 / 0.4;
    }

    // A last ring of down pressed close around the lids.
    for (const right of [true, false]) for (let q = 0; q < 96; q++) {
      const ph = q / 96 * 2 * Math.PI + j(0.03), d = 0.0575 + 0.004 * R(), x = EYE.x + Math.cos(ph) * d, y = EYE.y + Math.sin(ph) * d, pr = tableAt(HEAD_PROFILE, x);
      const th = Math.acos(clamp((y - pr[1]) / (y > pr[1] ? pr[2] : pr[3]), -1, 1)) / (2 * Math.PI), out = 0.35 + 0.35 * Math.max(0, -Math.cos(ph)), sg = Math.sin(ph) >= 0 ? 1 : -1;
      const vx = -Math.abs(Math.sin(ph)) - 0.25 + out * Math.cos(ph), vy = sg * Math.cos(ph) + out * Math.sin(ph) - 0.06;
      put(HEAD, (x + 0.205) / 0.4, right ? th : 1 - th, 0.032, 0.0062, Math.atan2(vy * (right ? -1 : 1), -vx), 0.16, V.mul(SLATE, 1.05), 0, 1, 2, 2, 0.3);
    }

    // Folded wings. Rows run from the shoulder back; each kind overlaps the next.
    const PALE = [0.36, 0.39, 0.44], DUSK = [0.1, 0.098, 0.1];
    for (const l of [WING_R, WING_L]) {
      for (let r = 0, u = 0.03; u < 0.44; r++, u += 0.036) {
        const n = Math.round(mix(5, 13, smooth(0, 0.25, u)));
        for (let q = 0; q <= n; q++) put(l, 1 - u, clamp((q + (r % 2) * 0.5) / n, 0.01, 0.99), mix(0.17, 0.26, u / 0.44), mix(0.055, 0.075, u / 0.44), 0.0, 0.13, PALE, 0, 0, 2, 2, 0.32);
      }
      for (let q = 0; q <= 11; q++) put(l, 1 - 0.40 - 0.02 * Math.sin(q), 0.02 + q / 11 * 0.95, 0.4, 0.085, 0.0, 0.1, PALE, 0, 2, 0.5, 0.82, 0.24);
      for (let q = 0; q <= 9; q++) put(l, 1 - 0.46, 0.05 + q / 9 * 0.8, 0.6, 0.085, 0.0, 0.075, V.mul(PALE, 0.92), 0, 2, 0.58, 0.82, 0.2);
      for (let q = 0; q <= 5; q++) put(l, 1 - 0.5, 0.02 + q / 5 * 0.45, 0.66, 0.09, 0.02, 0.06, V.mul(PALE, 0.8), 0, 2, 0.74, 1.1, 0.2);
      for (let q = 0; q < 8; q++) put(l, 1 - 0.55 - q * 0.006, 0.9 - q * 0.085, 0.86 + q * 0.055, 0.062, -0.015 * q, 0.05 - q * 0.003, V.mul(DUSK, 1 + q * 0.07), 0, 2, 0.94, 1.1, 0.16);
    }

    // Tail fan, outermost first so the central pair lies on top.
    for (let q = 0; q < 12; q++) { const k = Math.floor(q / 2), sd = q % 2 ? 1 : -1; put(TAIL, 0.97, 0.5 + sd * (0.46 - k * 0.085), 0.99, 0.088, 0, 0.012 + k * 0.006, [0.24, 0.26, 0.3], 0, 2, 0.74, 0.93, 0.1); }

    for (const l of [THIGH_R, THIGH_L]) for (let r = 0; r < 14; r++) {
      const s = 1 - r / 14, n = Math.round(mix(9, 22, s));
      for (let q = 0; q < n; q++) put(l, s, (q + (r % 2) * 0.5) / n, 0.13, 0.042, 0, 0.1, [0.4, 0.42, 0.46], 0, 0);
    }

    // Bristles get a coarser strip than vanes, so they are drawn as a separate list.
    const pick = f => { const o = []; for (let k = 0; k < out.length; k += 16) if (f(out[k + 12])) o.push(...out.slice(k, k + 16)); return new Float32Array(o); };

    // One vane: a strip of quads, denser towards the tip where the outline turns.
    const list = (cols, rowsN, data) => {
      const vane = [], index = [];
      for (let a = 0; a <= rowsN; a++) for (let b = 0; b <= cols; b++) vane.push(b / cols * 2 - 1, 1 - Math.pow(1 - a / rowsN, 1.55));
      for (let a = 0; a < rowsN; a++) for (let b = 0; b < cols; b++) { const k = a * (cols + 1) + b; index.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1); }
      return { n: index.length, count: data.length / 16, vao: this.gpu.vao([
        { data: new Float32Array(vane), stride: 2, layout: [[0, 2, 0]] },
        { data, stride: 16, div: 1, layout: [[1, 4, 0], [2, 4, 4], [3, 4, 8], [4, 4, 12]] },
      ], new Uint16Array(index)) };
    };
    const vanes = pick(k => k === 0), down = pick(k => k >= 1 && k < 2), quills = pick(k => k === 2);
    this.plumage = [list(4, 8, vanes), list(2, 4, down), list(4, 10, quills)];
    this.silhouettes = [list(2, 4, vanes), list(1, 3, down), list(2, 5, quills)]; // coarser, for shadows
    this.count = out.length / 16;
  }

  buildMeshes() {
    const gpu = this.gpu;
    // Skin under the feathers: the sheets themselves.
    // The strip along the belly comes last: unrolling the bird tears it, so it is left out then.
    const idx = [], seam = [];
    for (let l = 0; l < LAYERS; l++) for (let i = 0; i < NS - 1; i++) for (let j = 0; j < NT; j++) {
      const k = (l * NS + i) * (NT + 1) + j;
      (l === BODY && j === NT / 2 ? seam : idx).push(k, k + 1, k + NT + 1, k + 1, k + NT + 2, k + NT + 1);
    }
    this.skinTornN = idx.length; idx.push(...seam);
    this.skinN = idx.length;
    this.vSkin = gpu.vao([], new Uint32Array(idx));

    // Bill: two horny mandibles and the white cere.
    const b = new MeshBuilder();
    const up = [[0, 0.02, -0.036, 0.04], [0.3, 0.014, -0.039, 0.033], [0.5, -0.004, -0.042, 0.026], [0.72, -0.011, -0.047, 0.022], [0.88, -0.026, -0.056, 0.0165], [0.97, -0.05, -0.069, 0.009], [1, -0.0745, -0.077, 0.001]];
    const lo = [[0, -0.028, -0.070, 0.036], [0.4, -0.032, -0.070, 0.028], [0.7, -0.038, -0.068, 0.0195], [0.92, -0.047, -0.065, 0.011], [1, -0.058, -0.060, 0.001]];
    const loft = (tab, x0, x1, mat, flat) => b.grid(30, 28, (u, v) => {
      const r = tableAt(tab, u), a = v * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), e = flat ? 0.72 : 1;
      const mid = mix(r[1], r[2], flat ? 0.78 : 0.3), h = s > 0 ? r[1] - mid : mid - r[2];
      return [mix(x0, x1, u), mid + Math.sign(s) * Math.pow(Math.abs(s), flat && s < 0 ? 1.6 : 1) * h, Math.sign(c) * Math.pow(Math.abs(c), e) * r[3]];
    }, mat, -1);
    loft(up, 0.14, 0.392, 0, true);
    loft(lo, 0.14, 0.362, 0.5, false);
    for (const sd of [-1, 1]) b.grid(18, 24, (u, v) => {
      const a = u * Math.PI, c = v * 2 * Math.PI, k = Math.sin(a), w = 1 + 0.07 * Math.sin(c * 3 + u * 9) * k;
      const x = -Math.cos(a) * 0.047, y = Math.sin(c) * k * 0.0225 * w * (1.1 - x * 6), z = Math.cos(c) * k * 0.021 * w;
      return [0.206 + x, 0.012 + y - x * 0.16, sd * 0.0165 + z];
    }, 1, -1);
    this.vBill = b.vao(gpu); this.billN = b.count;

    // One foot, modelled for the right side and shifted for the left.
    const f = new MeshBuilder(), y0 = PERCH_Y;
    f.tube([[-0.17, 0.9, 0], [-0.155, 0.84, 0], [-0.1, 0.7, 0], [-0.045, 0.575, 0], [-0.02, y0 + 0.035, 0]], [0.04, 0.047, 0.034, 0.034, 0.045], 2, 22, 16, 9);
    const toe = (ang, L, r) => {
      const c = Math.cos(ang), s = Math.sin(ang), P0 = [-0.02, 0];
      const at = (d, h) => [P0[0] + c * d, y0 + h, P0[1] + s * d];
      f.tube([at(0, 0.036), at(L * 0.25, 0.04), at(L * 0.6, 0.028), at(L * 0.92, 0.024), at(L, 0.022)], [r * 1.1, r, r * 0.86, r * 0.78, r * 0.55], 2, 22, 14, 6);
      f.tube([at(L * 0.94, 0.026), at(L * 1.08, 0.036), at(L * 1.2, 0.022), at(L * 1.27, 0.002)], [r * 0.55, r * 0.5, r * 0.3, 0.001], 3, 10, 10, 0);
    };
    toe(0.05, 0.3, 0.03); toe(0.62, 0.25, 0.028); toe(-0.55, 0.23, 0.028); toe(2.9, 0.15, 0.026);
    this.vFoot = f.vao(gpu); this.footN = f.count;

    // Eye and lids are drawn from polar coordinates; the vertex shader shapes them.
    const polar = (nr, na) => {
      const v = [], id = [];
      for (let i = 0; i <= nr; i++) for (let k = 0; k <= na; k++) v.push(i / nr, k / na * 2 * Math.PI);
      for (let i = 0; i < nr; i++) for (let k = 0; k < na; k++) { const q = i * (na + 1) + k; id.push(q, q + na + 1, q + 1, q + 1, q + na + 1, q + na + 2); }
      return [gpu.vao([{ data: new Float32Array(v), stride: 2, layout: [[0, 2, 0]] }], new Uint16Array(id)), id.length];
    };
    [this.vPolar, this.polarN] = polar(20, 64);
  }

  // Matrix of an eye: x forward along the face, y up, z straight out of the pupil. The left eye is a mirror image.
  eyeMatrix(side) { // 0 right, 1 left
    const sg = side ? -1 : 1, z = V.norm([0.2, 0.07, sg]), x = V.norm(V.cross(V.cross(z, [1, 0, 0]), z)), y = V.mul(V.cross(z, x), sg);
    return M.mul(this.headM, new Float32Array([...x, 0, ...y, 0, ...z, 0, EYE.x, EYE.y, sg * EYE.z, 1]));
  }
}

/** Collects parametric patches into one indexed mesh: position, normal, uv, material. */
class MeshBuilder {
  constructor() { this.v = []; this.i = []; }
  get count() { return this.i.length; }

  // fn(u, v) -> point, u and v in 0..1. Normals come from finite differences and face away from cross(dv, du).
  grid(nu, nv, fn, mat, flip = 1) {
    const base = this.v.length / 9, e = 1e-3;
    for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) {
      const u = a / nu, v = b / nv, p = fn(u, v), uu = clamp(u, 2 * e, 1 - 2 * e);
      const du = V.sub(fn(uu + e, v), fn(uu - e, v)), dv = V.sub(fn(uu, v + e), fn(uu, v - e));
      const n = V.mul(V.norm(V.cross(dv, du)), flip);
      this.v.push(...p, ...n, u, v, mat);
    }
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
      const k = base + a * (nv + 1) + b;
      this.i.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1);
    }
  }

  tube(pts, radii, mat, nu, nv, scutes) {
    const at = u => spline(pts, u), ref = Math.abs(pts[0][1] - pts[pts.length - 1][1]) > 0.2 ? [0, 0, 1] : [0, 1, 0];
    this.grid(nu, nv, (u, v) => {
      const c = at(u), T = V.norm(V.sub(at(Math.min(1, u + 0.01)), at(Math.max(0, u - 0.01)))), S = V.norm(V.cross(T, ref)), U = V.cross(S, T);
      const r = Math.max(0, spline(radii.map(q => [q]), u)[0]) * (1 + (scutes ? 0.05 * Math.abs(Math.sin(u * scutes * Math.PI)) : 0)), a = v * 2 * Math.PI;
      return V.add(c, V.add(V.mul(S, Math.cos(a) * r), V.mul(U, Math.sin(a) * r)));
    }, mat, -1);
  }

  // Axis-aligned box with bevelled reading left to the shader.
  box(x0, y0, z0, x1, y1, z1, mat) {
    const f = (o, a, b) => this.grid(1, 1, (u, v) => [0, 1, 2].map(k => o[k] + a[k] * u + b[k] * v), mat);
    const X = x1 - x0, Y = y1 - y0, Z = z1 - z0;
    f([x0, y1, z0], [X, 0, 0], [0, 0, Z]); f([x0, y0, z0], [0, 0, Z], [X, 0, 0]);
    f([x0, y0, z1], [0, Y, 0], [X, 0, 0].map(q => q)); f([x0, y0, z0], [X, 0, 0], [0, Y, 0]);
    f([x1, y0, z0], [0, 0, Z], [0, Y, 0]); f([x0, y0, z0], [0, Y, 0], [0, 0, Z]);
  }

  vao(gpu) {
    return gpu.vao([{ data: new Float32Array(this.v), stride: 9, layout: [[0, 3, 0], [1, 3, 3], [2, 2, 6], [3, 1, 8]] }], new Uint32Array(this.i));
  }
}
