// Turns a scene description into pixels. Knows nothing about the story.
'use strict';
function Engine(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('This piece needs WebGL2.');
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This piece needs float render targets.');
  gl.getExtension('OES_texture_float_linear');
  const K = GLKit(gl), G = GLSL, HERD = 11, NB = Horse.NB;
  const P = {};
  const compile = {
    horse: () => K.program('horse', G.horseVS(false), G.horseFS), horseD: () => K.program('horseD', G.horseVS(true)),
    shell: () => K.program('shell', G.shellVS(false), G.shellFS), shellD: () => K.program('shellD', G.shellVS(true)),
    tree: () => K.program('tree', G.treeVS, G.treeFS), prop: () => K.program('prop', G.propVS, G.propFS), eye: () => K.program('eye', G.eyeVS, G.eyeFS),
    sky: () => K.program('sky', G.quad, G.skyFS), cloud: () => K.program('cloud', G.quad, G.cloudFS), splat: () => K.program('splat', G.splatVS, G.splatFS),
    taa: () => K.program('taa', G.quad, G.taaFS), comp: () => K.program('comp', G.quad, G.compFS), part: () => K.program('part', G.partVS, null, ['oP', 'oV', 'oM']), partD: () => K.program('partD', G.partDrawVS, G.partFS),
    glow: () => K.program('glow', G.glowVS, G.glowFS), vol: () => K.program('vol', G.quad, G.volFS), down: () => K.program('down', G.quad, G.downFS), up: () => K.program('up', G.quad, G.upFS), final: () => K.program('final', G.quad, G.finalFS),
  };

  // ---- volumes ----
  let tNoise, tCloud;
  const volume = (n, mode) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texStorage3D(gl.TEXTURE_3D, Math.log2(n) + 1, gl.RGBA8, n, n, n);
    for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, a, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, n, n);
    for (let z = 0; z < n; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, z); P.vol.use({ uZ: (z + 0.5) / n, uMode: mode }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.deleteFramebuffer(f); gl.bindTexture(gl.TEXTURE_3D, t); gl.generateMipmap(gl.TEXTURE_3D); return t;
  };

  // ---- animals ----
  const relief = (x, y, z, nx, ny, nz) => {
    const head = smooth(1.04, 1.16, x) * smooth(1.42, 1.62, y), leg = smooth(0.98, 0.72, y);
    let a = lerp(0.092, 0.018, leg); a = lerp(a, 0.0045, head);
    const tail = smooth(-0.84, -0.92, x); a = lerp(a, 0.012, tail);
    const wx = x + 0.10 * Noise.val(x * 3, y * 3, z * 3 + 7), r = Noise.ridged(wx * 3.9 + 5, y * 0.95 + nz * 0.25, z * 1.7, 4) - 0.55, f = Noise.ridged(wx * 11 + 2, y * 4.2, z * 9 + 9, 3) - 0.5;
    const top = smooth(0.35, 0.9, ny) * (1 - head) * (1 - leg) * (1 - tail);
    return a * (r + f * 0.42) + top * 0.045 * (Noise.ridged(x * 5.2, 3, z * 2.4, 3) - 0.45);
  };
  const lods = [], pack = (m) => {
    const stride = 24, ab = new ArrayBuffer(m.nv * stride), f = new Float32Array(ab), i8 = new Int8Array(ab), u8 = new Uint8Array(ab);
    for (let v = 0; v < m.nv; v++) {
      f[6 * v] = m.pos[3 * v]; f[6 * v + 1] = m.pos[3 * v + 1]; f[6 * v + 2] = m.pos[3 * v + 2];
      for (let c = 0; c < 3; c++) i8[stride * v + 12 + c] = Math.round(m.nrm[3 * v + c] * 127); i8[stride * v + 15] = Math.round((m.ao[v] * 2 - 1) * 127);
      for (let c = 0; c < 4; c++) { u8[stride * v + 16 + c] = m.skin[4 * v + c]; u8[stride * v + 20 + c] = m.wgt[4 * v + c]; }
    }
    const b = K.buffer(ab), ib = K.buffer(m.index, gl.ELEMENT_ARRAY_BUFFER);
    return { n: m.index.length, vao: K.vao([[0, b, 3, gl.FLOAT, false, false, 0, stride, 0], [1, b, 4, gl.BYTE, true, false, 0, stride, 12], [2, b, 4, gl.UNSIGNED_BYTE, false, true, 0, stride, 16], [3, b, 4, gl.UNSIGNED_BYTE, true, false, 0, stride, 20]], ib) };
  };
  const meshes = [];
  const bones = new Float32Array(HERD * 2 * NB * 12), lieM = new Float32Array(NB * 12);
  const tBones = K.tex(NB * 3, HERD * 2, 'rgba32', { filter: gl.NEAREST });

  // ---- sleeping ranges ----
  const EXT = [4.8, 3.6], HX = 480, HZ = 360, field = [0, 1, 2].map(() => new Float32Array(HX * HZ)) // horse, crag, village hill;
  let tH, gridVao, gridN, gridLoVao, gridLoN;
  const cone = (h, slope) => {
    const dx = EXT[0] / HX, dz = EXT[1] / HZ, dd = Math.hypot(dx, dz);
    for (let pass = 0; pass < 2; pass++) for (const s of [1, -1]) {
      for (let a = 0; a < HZ; a++) { const j = s > 0 ? a : HZ - 1 - a; for (let b = 0; b < HX; b++) {
        const i = s > 0 ? b : HX - 1 - b, o = i + j * HX, sl = slope[o]; let m = h[o];
        if (i - s >= 0 && i - s < HX) m = Math.max(m, h[o - s] - sl * dx);
        if (j - s >= 0 && j - s < HZ) { m = Math.max(m, h[o - s * HX] - sl * dz); if (i > 0) m = Math.max(m, h[o - s * HX - 1] - sl * dd); if (i < HX - 1) m = Math.max(m, h[o - s * HX + 1] - sl * dd); }
        h[o] = m; } }
    }
  };
  function ranges() {
    const wx = (i) => ((i + 0.5) / HX - 0.5) * EXT[0] + 0.15, wz = (j) => ((j + 0.5) / HZ - 0.5) * EXT[1];
    const slope = new Float32Array(HX * HZ), body = field[0].fill(-2), m = meshes[1];
    Horse.pose(Horse.LIE, { x: 0, y: 0, z: 0, yaw: 0, s: 1 }, lieM, 0);
    for (let v = 0; v < m.nv; v++) {
      const p = Horse.skinned(m, lieM, 0, v), i = Math.round(((p[0] - 0.15) / EXT[0] + 0.5) * HX - 0.5), j = Math.round((p[2] / EXT[1] + 0.5) * HZ - 0.5);
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const o = i + a + (j + b) * HX; if (body[o] < p[1]) body[o] = p[1]; }
    }
    const bare = body.slice();
    for (let j = 0; j < HZ; j++) for (let i = 0; i < HX; i++) slope[i + j * HX] = 0.62 + 1.25 * Noise.ridged(wx(i) * 1.5 + 3, 1, wz(j) * 1.5, 3) * (0.6 + 0.4 * Noise.val(wx(i) * 4, 2, wz(j) * 4));
    cone(body, slope);
    const peak = field[1], hill = field[2];
    for (let j = 0; j < HZ; j++) for (let i = 0; i < HX; i++) {
      const x = wx(i), z = wz(j), o = i + j * HX, r = Math.hypot((x - 0.15) * 0.75, z), w = Noise.fbm(x * 1.1, 5, z * 1.1, 3) * 0.35;
      const far = clamp((body[o] - bare[o]) * 6), rd = Noise.ridged(x * 1.9 + 1, 4, z * 1.9 + 2, 6);
      body[o] += 0.030 + (rd - 0.52) * lerp(0.075, 0.34, far) * smooth(-0.6, 0.2, body[o]);
      peak[o] = -0.75 + 1.75 * Math.max(0, 1 - (r + w * 0.75) / 1.7) ** 1.05 + (Noise.ridged(x * 1.15 + 9, 7, z * 1.15 + 4, 6) - 0.45) * 0.62 * smooth(1.7, 0.5, r);
      hill[o] = -0.9 + 1.32 * smooth(1.75, 0.45, r + w * 0.55) + 0.10 * Noise.fbm(x * 1.3, 3, z * 1.3, 4) + 0.22 * smooth(0.5, 1.2, r) * (Noise.ridged(x * 1.7 + 4, 2, z * 1.7, 5) - 0.4);
      const edge = Math.min(i, HX - 1 - i, j, HZ - 1 - j) / 30; if (edge < 1) for (const h of field) h[o] = lerp(-1.2, h[o], smooth(0, 1, edge));
    }
    const data = new Float32Array(HX * HZ * 3 * 4), dx = EXT[0] / HX, dz = EXT[1] / HZ;
    field.forEach((h, k) => {
      const A = (i, j) => h[clamp(i, 0, HX - 1) + clamp(j, 0, HZ - 1) * HX];
      for (let j = 0; j < HZ; j++) for (let i = 0; i < HX; i++) {
        const c = A(i, j), nx = -(A(i + 1, j) - A(i - 1, j)) / (2 * dx), nz = -(A(i, j + 1) - A(i, j - 1)) / (2 * dz), l = 1 / Math.hypot(nx, 1, nz);
        let oc = 0; for (const r of [4, 10, 22]) oc += Math.max(0, (A(i + r, j) + A(i - r, j) + A(i, j + r) + A(i, j - r)) / 4 - c) / (r * dx);
        const q = 4 * (i + (j + k * HZ) * HX); data[q] = c; data[q + 1] = nx * l; data[q + 2] = nz * l; data[q + 3] = clamp(1 - oc * 0.8, 0.25, 1);
      }
    });
    tH = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tH); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, HX, HZ * 3, 0, gl.RGBA, gl.FLOAT, data);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    const grid = (nx, nz) => {
      const g = new Float32Array((nx + 1) * (nz + 1) * 2), id = new Uint32Array(nx * nz * 6);
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const o = 2 * (i + j * (nx + 1)); g[o] = 0.002 + 0.996 * i / nx; g[o + 1] = 0.002 + 0.996 * j / nz; }
      let q = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = i + j * (nx + 1), b = a + nx + 1; id[q++] = a; id[q++] = b; id[q++] = a + 1; id[q++] = a + 1; id[q++] = b; id[q++] = b + 1; }
      return [K.vao([[0, K.buffer(g), 2, gl.FLOAT]], K.buffer(id, gl.ELEMENT_ARRAY_BUFFER)), id.length];
    };
    [gridVao, gridN] = grid(340, 250); [gridLoVao, gridLoN] = grid(120, 90);
  }
  // height of range k at local x, z
  const height = (k, x, z) => {
    const u = clamp(((x - 0.15) / EXT[0] + 0.5) * HX - 0.5, 0, HX - 1.001), v = clamp((z / EXT[1] + 0.5) * HZ - 0.5, 0, HZ - 1.001), i = u | 0, j = v | 0, h = field[k], o = i + j * HX;
    return lerp(lerp(h[o], h[o + 1], u - i), lerp(h[o + HX], h[o + HX + 1], u - i), v - j);
  };

  // ---- forest ----
  let treeHide, treeHideN, treeGeoN; const wood = {};
  function forest() {
    const vtx = [], N = 6;
    for (const [r, y0, y1] of [[0.30, 0.06, 0.62], [0.20, 0.42, 1.0]]) for (let i = 0; i < N; i++) {
      const a = i / N * 6.283, b = (i + 1) / N * 6.283;
      vtx.push(Math.cos(a) * r, y0, Math.sin(a) * r, 0.15, 0, y1, 0, 0.75, Math.cos(b) * r, y0, Math.sin(b) * r, 0.15);
    }
    treeGeoN = vtx.length / 4; const gb = K.buffer(new Float32Array(vtx));
    const make = (T, U, S8, W8) => K.vao([[0, gb, 4, gl.FLOAT], [1, K.buffer(new Float32Array(T)), 4, gl.FLOAT, false, false, 1], [2, K.buffer(new Float32Array(U)), 4, gl.FLOAT, false, false, 1], [3, K.buffer(new Uint8Array(S8)), 4, gl.UNSIGNED_BYTE, false, true, 1], [4, K.buffer(new Uint8Array(W8)), 4, gl.UNSIGNED_BYTE, true, false, 1]]);
    let seed = 7; const R = () => { seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x6D2B79F5 | 0; return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296; };
    let T = [], U = [], S8 = [], W8 = []; const m = meshes[0];
    for (let t = 0; t < 120000 && T.length < 4 * 13000; t++) {
      const v = (R() * m.nv) | 0, x = m.pos[3 * v], y = m.pos[3 * v + 1], z = m.pos[3 * v + 2], ny = m.nrm[3 * v + 1];
      if (y > 1.36 || y < 0.30 || ny < -0.25 || (x > 1.0 && y > 1.3) || x < -0.88) continue;
      const cl = Noise.fbm(x * 4, y * 4, z * 4, 3);
      if (cl + (1.02 - y) * 0.55 - Math.max(0, y - 1.12) * 1.8 + (R() - 0.5) * 0.35 < 0.04) continue;
      const up = V.norm([m.nrm[3 * v] * 0.55, m.nrm[3 * v + 1] * 0.55 + 0.75, m.nrm[3 * v + 2] * 0.55]);
      T.push(x, y - 0.002, z, 0.017 + 0.020 * R() * R() + 0.006 * cl); U.push(...up, R());
      for (let c = 0; c < 4; c++) { S8.push(m.skin[4 * v + c]); W8.push(m.wgt[4 * v + c]); }
    }
    const zAt = (x, y) => { let z = 0.05; for (let v = 0; v < m.nv; v++) if (Math.abs(m.pos[3 * v] - x) < 0.007 && Math.abs(m.pos[3 * v + 1] - y) < 0.007) z = Math.max(z, m.pos[3 * v + 2]); return z - 0.0015; };
    for (const sd of [1, -1]) for (let i = 0; i < 19; i++) { // and a row of them for lashes
      const t = i / 18 * 2 - 1, ex = t * 0.96, ey = 0.72 * Math.sqrt(1 - ex * ex * 0.92) + 0.05 + R() * 0.05, dx = ex * 0.93 - ey * 0.36, dy = ey * 0.93 + ex * 0.36;
      T.push(1.243 + dx * 0.030, 1.838 + dy * 0.030, sd * zAt(1.243 + dx * 0.030, 1.838 + dy * 0.030), 0.0065 + 0.0065 * R()); U.push(...V.norm([dx * 0.7, dy * 0.8 + 0.1, sd * 0.75]), R()); S8.push(Horse.B.head, 0, 0, 0); W8.push(255, 0, 0, 0);
    }
    treeHide = make(T, U, S8, W8); treeHideN = T.length / 4;
    for (const [k, y0, y1, max] of [[0, -0.12, 0.42, 9000], [2, -0.3, 0.40, 4500]]) {
      T = []; U = []; S8 = []; W8 = [];
      for (let t = 0; t < 200000 && T.length < 4 * max; t++) {
        const x = (R() - 0.5) * EXT[0] * 0.9 + 0.15, z = (R() - 0.5) * EXT[1] * 0.9, y = height(k, x, z); if (y < y0 || y > y1 || (k && Math.hypot((x - 0.15) * 0.8, z) < 0.74)) continue;
        const cl = Noise.fbm(x * 3, 1 + k, z * 3, 3); if (cl + (0.16 - y) * (k ? 0.2 : 0.9) + (R() - 0.5) * 0.25 < (k ? -0.12 : 0.05)) continue;
        T.push(x, y - 0.003, z, 0.018 + 0.020 * R() * R()); U.push(0, 1, 0, R()); S8.push(0, 0, 0, 0); W8.push(255, 0, 0, 0);
      }
      wood[k] = [make(T, U, S8, W8), T.length / 4];
    }
  }

  // ---- spindrift ----
  const PMAX = 90000, HEROP = 0.52; let tEmit, pb, pv, pd, cur = 0, seed = 1, tf;
  function emitters() {
    const W = 2048, rows = 8, d = new Float32Array(W * rows * 4), m = meshes[0], sel = [[], [], []];
    for (let v = 0; v < m.nv; v++) {
      const x = m.pos[3 * v], y = m.pos[3 * v + 1], z = m.pos[3 * v + 2], ny = m.nrm[3 * v + 1];
      if (Math.abs(z) < 0.030 && x > 0.40 && x < 1.16 && y > 1.55 && ny > 0.35 && y > 1.36 + (x - 0.4) * 0.72) sel[0].push(v);
      if (x < -0.86 && y > 0.8) sel[1].push(v);
      if (y > 0.5 && ny > -0.2) sel[2].push(v);
    }
    const put = (row, i, v) => { const o = 4 * (row * W + i * 3); for (let c = 0; c < 3; c++) d[o + c] = m.pos[3 * v + c]; for (let c = 0; c < 4; c++) { d[o + 4 + c] = m.skin[4 * v + c]; d[o + 8 + c] = m.wgt[4 * v + c] / 255; } };
    for (let row = 0; row < 6; row++) { const s = sel[Math.min(row, 2)]; for (let i = 0; i < 682; i++) put(row, i, s[(Math.random() * s.length) | 0]); }
    for (let i = 0; i < 682; i++) { const l = i & 3, fore = l < 2, z = l & 1 ? -1 : 1, o = 4 * (6 * W + i * 3); d.set([fore ? 0.52 : -0.665, 0.03, z * (fore ? 0.15 : 0.14), 1, Horse.B[(fore ? 'hoof' : 'hhoo') + (l & 1 ? 'R' : 'L')], 0, 0, 0, 1, 0, 0, 0], o); }
    tEmit = K.tex(W, rows, 'rgba32', { filter: gl.NEAREST, data: d });
    const init = new Float32Array(PMAX * 12); for (let i = 0; i < PMAX; i++) init[12 * i + 3] = 1;
    pb = [0, 1].map(() => K.buffer(init, gl.ARRAY_BUFFER, gl.DYNAMIC_COPY));
    const at = (b, dv) => K.vao([0, 1, 2].map((l) => [l, b, 4, gl.FLOAT, false, false, dv, 48, l * 16]));
    pv = pb.map((b) => at(b, 0)); pd = pb.map((b) => at(b, 1));
    tf = pb.map((b) => { const t = gl.createTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, t); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, b); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); return t; });
  }

  // ---- little solid things ----
  // parts: {c:[x,y,z], s:[sx,sy,sz], col, em, rot:[rx,ry,rz] degrees, roof}
  function solid(parts) {
    const pos = [], nrm = [], col = [], D = Math.PI / 180;
    for (const { c, s, col: k, em = 0, rot = [0, 0, 0], roof } of parts) {
      const tr = (v, n) => {
        let [x, y, z] = v; const [a, b, g] = rot.map((r) => r * D);
        [x, y] = [x * Math.cos(g) - y * Math.sin(g), x * Math.sin(g) + y * Math.cos(g)]; [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]; [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
        return n ? [x, y, z] : [x + c[0], y + c[1], z + c[2]];
      };
      const face = (vs) => { const p = vs.map((v) => tr([v[0] * s[0] / 2, v[1] * s[1] / 2, v[2] * s[2] / 2])), n = V.norm(V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0]))); for (let i = 1; i + 1 < p.length; i++) for (const q of [p[0], p[i], p[i + 1]]) { pos.push(...q); nrm.push(...n); col.push(...k, em); } };
      if (roof) { face([[-1, -1, 1], [1, -1, 1], [1, 1, 0], [-1, 1, 0]]); face([[1, -1, -1], [-1, -1, -1], [-1, 1, 0], [1, 1, 0]]); face([[1, -1, 1], [1, -1, -1], [1, 1, 0]]); face([[-1, -1, -1], [-1, -1, 1], [-1, 1, 0]]); }
      else { face([[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]); face([[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]); face([[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]); face([[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]); face([[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]); face([[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]); }
    }
    return { n: pos.length / 3, vao: K.vao([[0, K.buffer(new Float32Array(pos)), 3, gl.FLOAT], [1, K.buffer(new Float32Array(nrm)), 3, gl.FLOAT], [2, K.buffer(new Float32Array(col)), 4, gl.FLOAT]]) };
  }
  let sphere, glowVao, glowBuf, splatVao, splatBuf;
  function odds() {
    const p = [], id = [], A = 40, B = 28;
    for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const a = i / A * 2 * Math.PI, b = j / B * Math.PI; p.push(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); }
    for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = i + j * (A + 1), b = a + A + 1; id.push(a, a + 1, b, a + 1, b + 1, b); }
    sphere = { n: id.length, vao: K.vao([[0, K.buffer(new Float32Array(p)), 3, gl.FLOAT]], K.buffer(new Uint32Array(id), gl.ELEMENT_ARRAY_BUFFER)) };
    glowBuf = K.buffer(new Float32Array(8 * 128), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); glowVao = K.vao([[0, glowBuf, 4, gl.FLOAT, false, false, 1, 32, 0], [1, glowBuf, 4, gl.FLOAT, false, false, 1, 32, 16]]);
    splatBuf = K.buffer(new Float32Array(8 * 256), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); splatVao = K.vao([[0, splatBuf, 4, gl.FLOAT, false, false, 1, 32, 0], [1, splatBuf, 4, gl.FLOAT, false, false, 1, 32, 16]]);
  }

  // ---- targets ----
  const S0 = 2048, S1 = 2048, tS0 = K.tex(S0, S0, 'd24', { shadow: true }), tS1 = K.tex(S1, S1, 'd24', { shadow: true }), fS0 = K.fbo(null, tS0), fS1 = K.fbo(null, tS1);
  const DW = 384, tDist = K.tex(DW, DW, 'rgba16'), fDist = K.fbo(tDist), DEXT = 13;
  const empty = gl.createVertexArray();
  let T = null, msaa = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  function resize(w, h) {
    if (T && T.w === w && T.h === h) return;
    if (T) { T.tex.forEach((t) => gl.deleteTexture(t)); T.fb.forEach((f) => gl.deleteFramebuffer(f)); T.rb.forEach((r) => gl.deleteRenderbuffer(r)); }
    const lw = Math.ceil(w / 2), lh = Math.ceil(h / 2);
    const tex = [], fb = [], rb = [], tx = (...a) => { const t = K.tex(...a); tex.push(t); return t; }, fo = (...a) => { const f = K.fbo(...a); fb.push(f); return f; };
    const tCol = tx(w, h, 'r11'), tDepth = tx(w, h, 'd24', { filter: gl.NEAREST }), tCl = tx(lw, lh, 'rgba16'), tH1 = tx(lw, lh, 'rgba16'), tH2 = tx(lw, lh, 'rgba16'), tHdr = tx(w, h, 'rgba16');
    const ms = gl.createFramebuffer(); fb.push(ms); gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    for (const [att, fmt] of [[gl.COLOR_ATTACHMENT0, gl.R11F_G11F_B10F], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) { const r = gl.createRenderbuffer(); rb.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, msaa, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, att, gl.RENDERBUFFER, r); }
    const bloom = []; let bw = w, bh = h; for (let i = 0; i < 6; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); const t = tx(bw, bh, 'r11'); bloom.push({ w: bw, h: bh, t, f: fo(t) }); }
    T = { w, h, lw, lh, tCol, tDepth, tCl, tHdr, ms, fRes: fo(tCol, tDepth), fCl: fo(tCl), hist: [[tH1, fo(tH1)], [tH2, fo(tH2)]], fresh: true, fHdr: fo(tHdr), fHdrD: fo(tHdr, tDepth), bloom, tex, fb, rb };
  }

  const tri = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const sunView = (sun, c, half, res) => {
    const eye = V.add(c, V.mul(sun, 40)), up = Math.abs(sun[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], v = M4.look(eye, c, up);
    const q = half * 2 / res; v[12] = Math.round(v[12] / q) * q; v[13] = Math.round(v[13] / q) * q; // snap to texels so shadows do not crawl
    return M4.mul(M4.ortho(half, half, 5, 80), v);
  };

  // stop down when looking into the sun, and again when it is behind the camera and the snow glares
  const metered = (mu) => 1 - 0.36 * smooth(0.25, 0.95, mu) - 0.42 * smooth(0.0, -0.8, mu);
  // bones: this frame in the first rows, last frame below, so snow can inherit speed
  function pose(S) {
    const row = NB * 12; bones.copyWithin(HERD * row, 0, HERD * row);
    S.herd.forEach((a, i) => { if (a.show) Horse.pose(a.pose, a, bones, i * row); });
    if (S.cut) bones.copyWithin(HERD * row, 0, HERD * row);
  }

  let steps = 40, frameNo = 0, prevVP = null;
  function render(S, dt, outW, outH, scale) {
    const w = Math.max(320, Math.round(outW * scale)), h = Math.max(180, Math.round(outH * scale)); resize(w, h);
    if (canvas.width !== outW || canvas.height !== outH) { canvas.width = outW; canvas.height = outH; }
    frameNo++;
    gl.bindTexture(gl.TEXTURE_2D, tBones); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NB * 3, HERD * 2, gl.RGBA, gl.FLOAT, bones);
    const inst = new Float32Array(96); S.herd.forEach((a, i) => { inst.set([a.seed, a.snow, a.trees, a.vein, ...a.tint, clamp(a.eye)], i * 8); });

    const asp = w / h, view = M4.look(S.eye, S.at, S.up || [0, 1, 0]), near = S.near || 0.03, far = 260, proj = M4.persp(S.fov * Math.PI / 180, asp, near, far), VP = M4.mul(proj, view), IVP = M4.inv(VP), px = proj[5];
    const LS0 = sunView(S.sun, S.focus, S.focusR || 1.75, S0), LS1 = sunView(S.sun, S.focus1 || S.focus, 14, S1), L = S.look;
    const F = { uVP: VP, uIVP: IVP, uS0: LS0, uS1: LS1, uCam: S.eye, uT: S.t, uSun: S.sun, uSunC: L.sunC, uDawn: S.dawn, uZen: L.zen, uHor: L.hor, uGlow: L.glow, uAmbU: L.ambU, uAmbD: L.ambD, uStars: L.stars, uFog: L.fog, uCirrus: L.cirrus, uCloudY: S.cloudY, tNoise, tCloud, uLamp: S.lamp, uLampC: S.lampC, tS0, tS1, tBones, uRows: HERD, uVein: S.vein, uInst: inst, tH, uExt: EXT };
    const seen = (p, r) => { const q = M4.project(VP, p); if (q[2] < -r) return false; const m = 1 + r * px / Math.max(q[2], 0.05); return Math.abs(q[0]) < m && Math.abs(q[1]) < m || V.len(V.sub(p, S.eye)) < r; };
    const live = S.herd.map((a, i) => i).filter((i) => S.herd[i].show);
    const dist = (a) => V.len(V.sub([a.x, a.y + 1, a.z], S.eye)) / a.s;
    const vis = live.filter((i) => { const a = S.herd[i]; return seen([a.x, a.y + 1.1 * a.s, a.z], 1.9 * a.s); });
    const hi = vis.filter((i) => dist(S.herd[i]) < 3.2).slice(0, 2), mid = vis.filter((i) => !hi.includes(i) && dist(S.herd[i]) < 11), lo = vis.filter((i) => !hi.includes(i) && !mid.includes(i));
    const uMap = new Int32Array(12), drawHerd = (prog, set, lod) => { if (!set.length) return; for (let k = 0; k < set.length; k++) uMap[k] = set[k]; gl.uniform1iv(gl.getUniformLocation(prog.p, 'uMap'), uMap); gl.bindVertexArray(lods[lod].vao); gl.drawElementsInstanced(gl.TRIANGLES, lods[lod].n, gl.UNSIGNED_INT, 0, set.length); };
    const shellSet = (list) => { const u = new Float32Array(144); list.forEach((q, i) => u.set([q.x, q.z, q.yaw, q.s, q.seed, q.snow, q.collapse || 0, q.kind || 0, ...q.tint, q.lift || 0], i * 12)); return u; };
    const shells = S.shells.filter((q) => (q.collapse || 0) < 1), vsh = shells.filter((q) => seen([q.x, 0.2, q.z], 2.3 * q.s));
    const sd = (q) => Math.hypot(q.x - S.eye[0], q.z - S.eye[2]) / q.s, nearS = vsh.filter((q) => sd(q) < 5).slice(0, 12), farS = vsh.filter((q) => sd(q) >= 5).slice(0, 12);

    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true); gl.colorMask(true, true, true, true);

    // spindrift
    if (dt > 0) {
      const em = new Float32Array(48), hf = new Float32Array(48); S.herd.forEach((a, i) => { if (a.show) em.set(a.emit, i * 4); hf.set(a.hoof, i * 4); });
      gl.enable(gl.RASTERIZER_DISCARD); P.part.use({ uDt: dt, uT: S.t, uSeed: seed = (seed * 48271) % 65521, uWind: S.wind, uGust: S.gust, uEm: em, uHoof: hf, uHero: Math.round(PMAX * HEROP), uRowsN: HERD, tEmit, tNoise, tBones });
      gl.bindVertexArray(pv[cur]); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf[1 - cur]); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, PMAX); gl.endTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.disable(gl.RASTERIZER_DISCARD); cur = 1 - cur;
    }

    // cloud disturbance
    const DC = [S.focus[0], S.focus[2], DEXT, 0]; F.uDC = DC; F.tDist = tDist;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fDist); gl.viewport(0, 0, DW, DW); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const ns = Math.min(256, S.splats.length); if (ns) {
      const d = new Float32Array(8 * ns); for (let i = 0; i < ns; i++) d.set(S.splats[S.splats.length - 1 - i], 8 * i);
      gl.bindVertexArray(splatVao); gl.bindBuffer(gl.ARRAY_BUFFER, splatBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); P.splat.use({ uDC: DC }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ns); gl.disable(gl.BLEND);
    }

    // shadows
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
    const inR = (x, z, r) => Math.hypot(x - S.focus[0], z - S.focus[2]) < r;
    for (const [f, n, m, big] of [[fS0, S0, LS0, false], [fS1, S1, LS1, true]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, n, n); gl.clear(gl.DEPTH_BUFFER_BIT);
      const set = live.filter((i) => inR(S.herd[i].x, S.herd[i].z, big ? 24 : 5)); P.horseD.use(F, { uLVP: m, uFirst: 0 }); drawHerd(P.horseD, set, big ? 2 : 1);
      const ss = shells.filter((q) => inR(q.x, q.z, big ? 24 : 6)).slice(0, 12); if (ss.length) { P.shellD.use(F, { uLVP: m, uSh: shellSet(ss) }); gl.bindVertexArray(big ? gridLoVao : gridVao); gl.drawElementsInstanced(gl.TRIANGLES, big ? gridLoN : gridN, gl.UNSIGNED_INT, 0, ss.length); }
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // solids
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.viewport(0, 0, w, h); gl.clear(gl.DEPTH_BUFFER_BIT);
    P.horse.use(F, { uFirst: 0 }); drawHerd(P.horse, hi, 0); drawHerd(P.horse, mid, 1); drawHerd(P.horse, lo, 2);
    if (vsh.length) { P.shell.use(F); for (const [ss, v, n] of [[nearS, gridVao, gridN], [farS, gridLoVao, gridLoN]]) if (ss.length) { P.shell.set({ uSh: shellSet(ss) }); gl.bindVertexArray(v); gl.drawElementsInstanced(gl.TRIANGLES, n, gl.UNSIGNED_INT, 0, ss.length); } }
    P.tree.use(F);
    for (const i of vis) { const a = S.herd[i], d = dist(a); if (d > 9 || a.trees < 0.2) continue; const keep = i === 0 || a.seed > 90 ? 1 : 0.8; P.tree.set({ uRow: i, uShell: [0, 0, 0, 0], uKeep: keep }); gl.bindVertexArray(treeHide); gl.drawArraysInstanced(gl.TRIANGLES, 0, treeGeoN, Math.round(treeHideN * clamp(7 / d - 0.45, 0.12, 1))); }
    for (const q of vsh) { const d = sd(q); if (!wood[q.kind || 0] || d > 9 || (q.collapse || 0) > 0.02) continue; P.tree.set({ uRow: 0, uShell: [q.x, q.z, q.yaw, q.s], uLift: q.lift || 0, uKeep: 1 }); gl.bindVertexArray(wood[q.kind || 0][0]); gl.drawArraysInstanced(gl.TRIANGLES, 0, treeGeoN, Math.round(wood[q.kind || 0][1] * clamp(7 / d - 0.45, 0.12, 1))); }
    P.prop.use(F); for (const q of S.props) { P.prop.set({ uM: q.m, uEmber: q.ember ?? 1 }); gl.bindVertexArray(q.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, q.mesh.n); }
    P.eye.use(F); gl.bindVertexArray(sphere.vao);
    for (const i of vis) { const a = S.herd[i]; if (dist(a) > 9 || a.eye <= 0.01) continue; for (const side of [1, -1]) { P.eye.set({ uRow: i, uEye: Horse.EYE, uSide: side, uOpen: a.eye, uGaze: a.gaze || 0, uWake: a.wake || 0, uGrow: 1 }); gl.drawElements(gl.TRIANGLES, sphere.n, gl.UNSIGNED_INT, 0); } }
    P.sky.use(F, { uMoon: S.moon }); tri();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.fRes); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);

    // cloud, then snow over it
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fCl); gl.viewport(0, 0, T.lw, T.lh); P.cloud.use(F, { tDepth: T.tDepth, uPix: [1 / T.lw, 1 / T.lh], uShafts: S.shafts, uSteps: steps, uFrame: frameNo % 32 }); tri();
    const [hNew, hOld] = frameNo & 1 ? T.hist : [T.hist[1], T.hist[0]];
    gl.bindFramebuffer(gl.FRAMEBUFFER, hNew[1]); P.taa.use(F, { tCl: T.tCl, tHist: hOld[0], tDepth: T.tDepth, uPVP: prevVP || VP, uPix: [1 / T.lw, 1 / T.lh], uKeep: T.fresh || S.cut || !prevVP ? 0 : 0.88 }); tri(); T.fresh = false; prevVP = VP;
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fHdr); gl.viewport(0, 0, w, h); P.comp.use({ tCol: T.tCol, tDepth: T.tDepth, tCl: hNew[0], uLow: [T.lw, T.lh], uNF: [near, far] }); tri();
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fHdrD); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    P.partD.use(F, { uFlow: S.flow, uAsp: asp, uPx: px }); gl.bindVertexArray(pd[cur]); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, PMAX);
    if (S.glows.length) { const n = Math.min(128, S.glows.length), d = new Float32Array(8 * n); for (let i = 0; i < n; i++) d.set(S.glows[i], 8 * i); gl.bindVertexArray(glowVao); gl.bindBuffer(gl.ARRAY_BUFFER, glowBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); gl.blendFunc(gl.ONE, gl.ONE); P.glow.use(F, { uAsp: asp, uPx: px }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

    // lens
    let src = T.tHdr, sw = w, sh = h;
    for (const b of T.bloom) { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); P.down.use({ tCol: src, uPix: [1 / sw, 1 / sh], uKnee: b === T.bloom[0] ? S.knee || 0.7 : 0 }); tri(); src = b.t; sw = b.w; sh = b.h; }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = T.bloom.length - 1; i > 0; i--) { const b = T.bloom[i - 1], s = T.bloom[i]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); P.up.use({ tCol: s.t, uPix: [1 / s.w, 1 / s.h], uK: 0.85 }); tri(); }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, outW, outH);
    P.final.use({ tCol: T.tHdr, tBloom: T.bloom[0].t, uPix: [1 / w, 1 / h], uT: S.t, uExp: S.exposure * lerp(1, metered(V.dot(V.norm(V.sub(S.at, S.eye)), S.sun)), smooth(0.5, 2, L.sunC[0])), uFade: S.fade, uBloom: S.bloom ?? 0.10, uKick: S.kick || [0, 0] }); tri();
    return { VP, vis: vis.length, shells: vsh.length };
  }

  // Loading in slices, so the page can breathe between them.
  async function load(tick) {
    const names = Object.keys(compile); let n = 0; const total = names.length + 6;
    const step = async (f) => { f(); tick(++n / total); await new Promise((r) => setTimeout(r)); };
    for (const k of names) await step(() => { P[k] = compile[k](); });
    await step(() => { gl.bindVertexArray(empty); tNoise = volume(64, 0); tCloud = volume(64, 1); });
    for (const c of [0.0095, 0.017, 0.028]) await step(() => { const m = Horse.build(c, relief); meshes.push(m); lods.push(pack(m)); });
    await step(ranges); await step(() => { forest(); emitters(); odds(); });
  }
  return { gl, load, pose, render, solid, height, meshes, bones, lieM, HERD, get steps() { return steps; }, set steps(v) { steps = v; }, get size() { return T && [T.w, T.h]; } };
}
