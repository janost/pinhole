// The audience: about two thousand turned-wood puppets in white gloves. Each one keeps its own clapping
// rhythm and is pulled toward the rhythm of the room (a Kuramoto model, which is how real applause locks in).
'use strict';

const Crowd = {
  SK: 0, HAIR: 1, HAT: 2, COAT: 3, SHIRT: 4, GLOVE: 5, DARK: 6,
  TYPES: 10,

  buildMesh() {
    // Vertex: position3, normal3, part, material, occlusion.
    const verts = [], idx = []; this.range = []; // [lod][type] = [start, count]
    const add = (p, n, part, mat, ao) => { verts.push(p[0], p[1], p[2], n[0], n[1], n[2], part, mat, ao); return verts.length / 9 - 1; };
    const grid = (nu, nv, f) => { const id = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) id.push(add(...f(i / nu, j / nv))); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(id[a], id[b], id[d], id[a], id[d], id[c]); } };
    const lathe = (prof, seg, part, mat, ao, ex = 1, ez = 1, c = [0, 0, 0]) => { // smooth elliptical lathe
      const N = prof.map((p, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)]; return [b[1] - a[1], -(b[0] - a[0])]; });
      grid(seg, prof.length - 1, (u, v) => { const k = Math.round(v * (prof.length - 1)), a = u * TAU, ca = Math.cos(a), sa = Math.sin(a), [r, y] = prof[k], [nr, ny] = N[k]; return [[c[0] + ca * r * ex, c[1] + y, c[2] + sa * r * ez], V.norm([ca * nr / ex, ny, sa * nr / ez]), part, mat, typeof ao === 'function' ? ao(y) : ao]; }); };
    const ell = (c, r, su, sv, part, mat, ao = 1, warp = null, v0 = 0, v1 = 1) => grid(su, sv, (u, v) => { const a = u * TAU, t = mix(v0, v1, v) * Math.PI, s = Math.sin(t); let n = [Math.cos(a) * s, -Math.cos(t), Math.sin(a) * s]; let p = [n[0] * r[0], n[1] * r[1], n[2] * r[2]]; const q = V.norm([n[0] / r[0], n[1] / r[1], n[2] / r[2]]); if (warp) p = warp(p, n); return [V.add(c, p), q, part, mat, ao]; });
    const HC = [0, 1.50, 0], HR = [.138, .168, .148];
    const chin = p => { const k = 1 - .20 * smooth(.02, -.17, p[1]); return [p[0] * k, p[1], p[2] * k - .012 * smooth(0, -.16, p[1])]; };
    // Hair and scarves: a shell over the skull that tapers into it at the hairline. mask > 0 where covered.
    const shell = (su, sv, mat, th, mask, part = 1) => grid(su, sv, (u, v) => { const a = u * TAU, t = v * Math.PI, s = Math.sin(t), n = [Math.cos(a) * s, -Math.cos(t), Math.sin(a) * s]; const p = chin([n[0] * HR[0], n[1] * HR[1], n[2] * HR[2]]); const m = mask(p, n), k = m > 0 ? th(p, n) * smooth(0, .035, m) + .002 : -.02; const q = V.norm([n[0] / HR[0], n[1] / HR[1], n[2] / HR[2]]); return [V.add(HC, V.mad(p, q, k)), q, part, mat, .92]; });
    const hairline = (front, side, back) => p => { const f = smooth(.06, -.09, p[2]); const line = mix(mix(back, side, smooth(.10, .0, p[2])), front, f); return p[1] - line; };
    const glove = [], G = gloveSDF({ curl: .1 });
    for (const cell of [.0105, .019]) glove.push(surfaceNets(G, [-.05, -.10, -.065], [.05, .15, .095], cell));
    const hand = (lod, sg) => {
      const part = sg < 0 ? 2 : 3, K = 1.22; // puppet hands run large
      if (lod < 2) { const g = glove[lod], b = verts.length / 9; for (let i = 0; i < g.pos.length; i += 3) add([g.pos[i] * sg * K, g.pos[i + 1] * K, g.pos[i + 2] * K], [g.nor[i] * sg, g.nor[i + 1], g.nor[i + 2]], part, this.GLOVE, 1); for (const k of g.idx) idx.push(b + k); }
      else { ell([0, .02, 0], [.027, .115, .058], 5, 4, part, this.GLOVE); }
    };
    for (let lod = 0; lod < 3; lod++) {
      this.range.push([]); const q = [1, .55, .3][lod], S = n => Math.max(5, Math.round(n * q));
      for (let type = 0; type < this.TYPES; type++) {
        const start = idx.length, { SK, HAIR, HAT, COAT, SHIRT, GLOVE, DARK } = this; const dress = type === 3 || type === 4 || type === 6 || type === 8 || type === 9;
        // Body.
        const prof = dress ? [[.27, .1], [.235, .5], [.185, .78], [.205, .98], [.198, 1.10], [.145, 1.215], [.085, 1.262], [.056, 1.29], [.053, 1.40]] : [[.225, .1], [.225, .5], [.215, .8], [.225, 1.0], [.218, 1.12], [.165, 1.222], [.095, 1.268], [.060, 1.29], [.057, 1.40]];
        lathe(lod === 2 ? [prof[1], prof[3], prof[5], prof[8]] : prof, S(22), 0, COAT, y => .22 + .78 * smooth(.55, 1.2, y), 1, .70);
        if (lod < 2) { lathe([[.09, 1.235], [.112, 1.262], [.104, 1.300], [.078, 1.318], [.066, 1.300]], S(18), 0, dress ? HAT : COAT, .9, 1, .86); lathe([[.068, 1.28], [.070, 1.325], [.058, 1.335]], S(14), 0, SHIRT, .9); }
        if (lod === 0) { for (let i = 0; i < 3; i++) ell([0, 1.12 - i * .13, -.153 - .004 * i], [.013, .013, .008], 7, 4, 0, DARK); }
        // Head.
        ell(HC, HR, S(26), S(18), 1, SK, 1, chin);
        if (lod < 2) { for (const s of [-1, 1]) if (type !== 6 && type !== 7 && type !== 4) ell([s * .137, 1.495, .012], [.016, .036, .024], S(9), S(7), 1, SK, .9); const nw = [.020, .017, .024, .015, .016, .021, .018, .026, .015, .016][type]; ell([0, 1.482, -.156], [nw, .030, .026], S(10), S(8), 1, SK); }
        // Headgear and hair.
        const su = S(28), sv = S(20);
        if (type === 0) shell(su, sv, HAIR, () => .016, p => Math.min(hairline(.5, -.03, -.09)(p), .055 - p[1]));
        if (type === 1) shell(su, sv, HAIR, (p) => .012 + .026 * smooth(.05, .16, p[1]), hairline(.088, .0, -.085));
        if (type === 2 || type === 5 || type === 9) shell(su, sv, HAIR, () => type === 9 ? .024 : .011, type === 9 ? hairline(.08, -.05, -.12) : hairline(.10, .0, -.09));
        if (type === 2) { ell([0, 1.612, .004], [.178, .062, .192], su, S(12), 1, HAT, 1, (p, n) => [p[0], p[1] * (n[1] < 0 ? .7 : 1), p[2]]); ell([0, 1.588, -.165], [.105, .012, .062], S(16), S(6), 1, HAT); }
        if (type === 3) { shell(su, sv, HAIR, (p, n) => .020 + .004 * Math.sin(Math.atan2(n[0], n[2]) * 14), hairline(.085, -.06, -.12)); ell([0, 1.625, .105], [.066, .060, .062], S(14), S(10), 1, HAIR); }
        if (type === 4) shell(su, sv, HAIR, (p, n) => .034 + .03 * smooth(.02, -.14, p[1]) + .004 * Math.sin(Math.atan2(n[0], n[2]) * 18), p => { const f = -p[2] - .058; return f > 0 && p[1] < .075 ? -f : hairline(.075, -.155, -.16)(p); });
        if (type === 5) { lathe([[.172, 1.585], [.206, 1.596], [.212, 1.608], [.200, 1.606], [.160, 1.598], [.156, 1.63], [.158, 1.68], [.146, 1.73], [.108, 1.765], [.05, 1.78], [0, 1.782]].map(([r, y]) => [r, y]), su, 1, HAT, 1, .95, 1.06); }
        if (type === 6) { shell(su, sv, HAT, (p, n) => .020 + .006 * Math.sin(p[1] * 60), p => { const r = Math.hypot(p[0] / .105, (p[1] + .01) / .135); return p[2] < -.02 ? (r - 1) * .09 : .1; }); ell([0, 1.335, -.115], [.035, .022, .022], S(10), S(6), 1, HAT); for (const s of [-1, 1]) ell([s * .035, 1.300, -.125], [.022, .045, .010], S(8), S(6), 1, HAT); }
        if (type === 7) { const fur = .006; shell(su, sv, HAIR, (p, n) => .034 + fur * Math.sin(n[0] * 40) * Math.sin(n[1] * 37), p => { const f = smooth(-.05, -.09, p[2]); return mix(p[1] - (Math.abs(p[0]) > .07 ? -.10 : -.05), Math.abs(p[1] - .115) < .05 ? .05 : p[1] - .07, f); }); ell([0, 1.635, .004], [.152, .085, .160], su, S(12), 1, HAT); }
        if (type === 8) { shell(su, sv, HAIR, () => .022, hairline(.078, -.05, -.11)); ell([0, 1.69, .045], [.128, .150, .128], su, S(14), 1, HAIR, 1, (p, n) => { const k = 1 + .035 * Math.sin(p[1] * 75); return [p[0] * k, p[1], p[2] * k]; }); }
        if (type === 9) { lathe([[.118, 1.625], [.122, 1.640], [.119, 1.715], [.108, 1.724], [0, 1.728]], su, 1, HAT, 1, 1, 1, [.02, 0, .01]); }
        // Arms as capsules resolved in the vertex shader: x = position along the bone, y,z = radial offset, normal.x along the bone.
        const cap = (part, r0, r1, mat, seg) => { const rows = lod === 2 ? [[0, 0], [1, 0]] : [[0, -1], [0, -.6], [0, 0], [1, 0], [1, .6], [1, 1]]; grid(seg, rows.length - 1, (u, v) => { const [t, c] = rows[Math.round(v * (rows.length - 1))], a = u * TAU, s = Math.sqrt(1 - c * c), r = t ? r1 : r0; return [[t * 10 + c * r, Math.cos(a) * r * s, Math.sin(a) * r * s], [c, Math.cos(a) * s, Math.sin(a) * s], part, mat, .85]; }); };
        for (const s of [0, 2]) { cap(4 + s, .066, .054, COAT, S(11)); cap(5 + s, .054, .046, COAT, S(11)); }
        hand(lod, -1); hand(lod, 1);
        this.range[lod].push([start, idx.length - start]);
      }
    }
    const gl = GLX.gl; this.vb = GLX.buffer(new Float32Array(verts)); this.ib = gl.createBuffer(); gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW); this.triCounts = this.range.map(r => r.map(x => x[1] / 3));
  },

  // Seats the house. `you` = [x, z] is left empty.
  seat(you, seed = 1) {
    const { rake, rail, TIERS, OUT } = HOUSE, R = rng(seed), P = [], seats = [];
    const put = (x, y, z, yaw, tier) => P.push({ x, y, z, yaw, tier, r: R(), s: R(), h: R(), ty: R() });
    for (let k = 0; k < 27; k++) {
      const r = 18.4 + k * .97, step = .62 / r, n = Math.floor(.62 / step);
      for (let i = -n; i <= n; i++) {
        const a = (i + (k & 1) * .5) * step, x = Math.sin(a) * r, z = Math.cos(a) * r - 14.2; if (rail(x, z) > -.05 || Math.abs(Math.abs(x) - 4.6 - k * .02) < .42) continue;
        const y = rake(z); seats.push([x, y, z, a]); put(x, y, z, a, 0);
      }
    }
    for (let t = 0; t < 3; t++) for (let k = 0; k < 4; k++) {
      const off = .52 + k * .95, L = House.U.L, n = Math.floor(L * (1 + off / HOUSE.R * .5) / .63);
      for (let i = 0; i < n; i++) { const s = (i + .5 + (k & 1) * .25) / n; if (s < .012 || s > .988) continue; const [x, z] = House.curve(s, off); if (z < 1.4 || (t === 2 && k === 3 && Math.abs(x) < 1.6 && z > 20)) continue; put(x, TIERS[t] - .85 + k * .48, z, Math.atan2(x, z + 4) * 1.0, t + 1); }
    }
    // Your seat is the one nearest the point asked for. Its puppet stays hidden until you have left it.
    let heir = P[0]; for (const p of P) if (p.tier === 0 && Math.hypot(p.x - you[0], p.z - you[1]) < Math.hypot(heir.x - you[0], heir.z - you[1])) heir = p;
    you = [heir.x, heir.z]; this.yourSeat = [heir.x, heir.y, heir.z]; heir.heir = true; heir.ty = .1; heir.r = .4353; heir.h = .31; heir.s = .3;
    // Sort by type so every pass can draw each type as one contiguous run.
    for (const p of P) {
      const near = Math.hypot(p.x - you[0], p.z - you[1]), lane = p.z < you[1] && you[1] - p.z < 4.5 && Math.abs(p.x - you[0] * (p.z / you[1])) < 1.2;
      p.type = Math.floor(p.ty * 10) % 10; if (lane && (p.type === 5 || p.type === 8 || p.type === 9)) p.type = [1, 0, 3][Math.floor(p.r * 3)]; p.near = near;
      p.scale = .94 + p.h * .12; if (lane) p.scale = .93; if (p.heir) p.type = 1;
    }
    P.sort((a, b) => a.type - b.type); this.P = P; const n = this.n = P.length; House.setSeats(seats);
    this.typeRange = []; for (let t = 0; t < this.TYPES; t++) { const a = P.findIndex(p => p.type === t); let c = 0; for (const p of P) if (p.type === t) c++; this.typeRange.push([a, c]); }
    for (const k of ['phase', 'om', 'amp', 'ampT', 'look', 'lookV', 'lookT', 'stand', 'standT', 'delay', 'high']) this[k] = new Float32Array(n);
    this.d = new Float32Array(n * 12); this.vis = new Float32Array(n * 12);
    for (let i = 0; i < n; i++) { const p = P[i]; this.phase[i] = R(); this.om[i] = (R() + R() + R() - 1.5) / 1.5; this.d.set([p.x, p.y, p.z, p.yaw + (R() - .5) * .12, p.r, p.scale, 0, p.h], i * 12); }
    const gl = GLX.gl; this.bAll = this.bAll || gl.createBuffer(); this.bVis = this.bVis || gl.createBuffer();
    for (const b of [this.bAll, this.bVis]) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, this.d.byteLength, gl.DYNAMIC_DRAW); }
    if (!this.vaos) { this.vaos = [this._vao(this.bAll), this._vao(this.bVis)]; }
    this.heir = P.findIndex(p => p.heir); this.showHeir(false);
    // Rings of distance from you, for anything that spreads through the room.
    for (const p of P) p.far = Math.hypot(p.x - you[0], (p.y - this.yourSeat[1]) * 1.4, p.z - you[1]);
    this.psi = 0; this.r = 0; this.events = [];
  },
  showHeir(on) { this.d[this.heir * 12 + 5] = on ? .9 : 0; },
  _vao(inst) { const gl = GLX.gl, f = gl.FLOAT, v = GLX.vao([[0, 3, f, false, 36, 0, 0, this.vb], [1, 3, f, false, 36, 12, 0, this.vb], [2, 3, f, false, 36, 24, 0, this.vb], [4, 4, f, false, 48, 0, 1, inst], [5, 4, f, false, 48, 16, 1, inst], [6, 4, f, false, 48, 32, 1, inst]]); gl.bindVertexArray(v.v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bindVertexArray(null); return { v: v.v, inst }; },

  // freq: mean clap rate in Hz, spread: how much people differ, K: coupling. `ear` receives nearby claps.
  update(dt, { freq = 3, spread = .5, K = 0, ear = null, earR = 5, euph = 0 }) {
    const { n, phase, om, amp, ampT, look, lookV, lookT, stand, standT, delay, d, P, high } = this;
    let sx = 0, sy = 0, m = 0; for (let i = 0; i < n; i++) if (amp[i] > .2) { const a = phase[i] * TAU; sx += Math.cos(a); sy += Math.sin(a); m++; }
    this.r = m ? Math.hypot(sx, sy) / m : 0; this.psi = Math.atan2(sy, sx); this.clapping = m; this.events.length = 0; let lvl = 0;
    for (let i = 0; i < n; i++) {
      if (delay[i] > 0) { delay[i] -= dt; } else {
        amp[i] += (ampT[i] - amp[i]) * Math.min(1, dt * (ampT[i] > amp[i] ? 5 : 3.2)); stand[i] += (standT[i] - stand[i]) * Math.min(1, dt * 3);
      }
      const w = freq * (1 + om[i] * spread) + K * this.r * Math.sin(this.psi - phase[i] * TAU); let ph = phase[i] + w * dt;
      if (ph >= 1) { ph -= Math.floor(ph); if (amp[i] > .35 && ear && P[i].near < earR) this.events.push(i); } else if (ph < 0) ph += 1; phase[i] = ph; lvl += amp[i];
      // Heads swing on a slightly loose spring.
      lookV[i] += ((lookT[i] - look[i]) * 46 - lookV[i] * 9) * dt; look[i] += lookV[i] * dt;
      const o = i * 12; high[i] += ((P[i].s < .16 ? 1 : P[i].s * .5) * euph - high[i]) * Math.min(1, dt * 2); d[o + 6] = high[i]; d[o + 8] = ph; d[o + 9] = amp[i]; d[o + 10] = look[i]; d[o + 11] = stand[i];
    }
    this.level = lvl / n;
  },

  // Sorts visible puppets into (detail, type) runs for the main view.
  cull(vp, cam) {
    const { n, d, vis, P } = this, T = this.TYPES, cnt = new Int32Array(T * 3), slot = this._slot || (this._slot = new Int16Array(this.n + 1000)), c = this._c || (this._c = new Float32Array(1));
    for (let i = 0; i < n; i++) {
      const o = i * 12, x = d[o], y = d[o + 1] + .9, z = d[o + 2], w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15], X = vp[0] * x + vp[4] * y + vp[8] * z + vp[12], Y = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
      if (d[o + 5] === 0 || w < -1.2 || Math.abs(X) > w + 1.6 || Math.abs(Y) > w + 2.4) { slot[i] = -1; continue; }
      const L = w * cam.fov; slot[i] = (L < 3.8 ? 0 : L < 10.5 ? 1 : 2) * T + P[i].type; cnt[slot[i]]++;
    }
    const st = new Int32Array(T * 3); for (let k = 1; k < T * 3; k++) st[k] = st[k - 1] + cnt[k - 1]; const cur = st.slice();
    for (let i = 0; i < n; i++) { const s = slot[i]; if (s < 0) continue; const o = i * 12, q = cur[s]++ * 12; for (let k = 0; k < 12; k++) vis[q + k] = d[o + k]; }
    this.runs = []; for (let k = 0; k < T * 3; k++) if (cnt[k]) this.runs.push([k / T | 0, k % T, st[k], cnt[k]]);
    const gl = GLX.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.bVis); gl.bufferSubData(gl.ARRAY_BUFFER, 0, vis); gl.bindBuffer(gl.ARRAY_BUFFER, this.bAll); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d);
    this.allRuns = this.typeRange.map(([a, k], t) => [2, t, a, k]);
  },

  programs() {
    // Shared pose code: turns a mesh vertex into a world position and normal.
    const POSE = GL_FRAME + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aM; layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC;
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float wrapA(float a){ return mod(a + PI, 2. * PI) - PI; }
void pose(out vec3 P, out vec3 N, out vec2 gaze){
  vec3 p = aP, n = aN; int part = int(aM.x + .5); float ph = iC.x, amp = clamp(iC.y, 0., 1.), look = iC.z, hi = iB.z, sd = iB.x; gaze = vec2(0.);
  float q = ph < .62 ? ph / .62 * .5 : .5 + (ph - .62) / .38 * .5; float open = pow(abs(sin(PI * q)), .8);
  float up = smoothstep(.45, .9, hi), wide = mix(.085, .16, hi) * (.8 + .5 * fract(sd * 13.7));
  vec3 hc = vec3((fract(sd * 7.3) - .5) * .07, mix(1.06 + .22 * hi, 1.80, up), mix(-.33, -.12, up)) , hr = vec3(0., .84, -.23); vec3 hp = mix(hr, hc, smoothstep(0., 1., amp)); float gap = .030 + open * wide * amp;
  float bob = (cos(ph * 6.283) * .5) * amp * .014; float lean = (1. - iC.w) * .06 + sin(uCam.w * .7 + sd * 40.) * .012;
  if (part == 1) { // head, turning toward the stage or toward you
    vec3 piv = vec3(0., 1.335, 0.); vec3 w = iA.xyz + vec3(0., 1.5 - .42 * (1. - iC.w), 0.); vec3 a = uLookA.xyz - w, b = uLookB.xyz - w;
    float ya = wrapA(atan(-a.x, -a.z) - iA.w * 1.), yb = wrapA(atan(-b.x, -b.z) - iA.w * 1.); ya = wrapA(ya); float pa = atan(a.y, length(a.xz)), pb = atan(b.y, length(b.xz)); ya = clamp(ya, -1.2, 1.2);
    float yw = mix(ya, yb, look) + sin(uCam.w * .43 + sd * 71.) * .05, pt = clamp(mix(pa, pb, clamp(look, 0., 1.)), -.75, .8); float el = smoothstep(.0, .3, look); gaze = vec2(clamp(wrapA(mix(ya, yb, el) - yw), -1., 1.), clamp(mix(pa, pb, el) - pt, -.5, .5));
    p -= piv; float tilt = sin(uCam.w * .3 + sd * 17.) * .06 + bob; p.xy = rot(tilt) * p.xy; n.xy = rot(tilt) * n.xy; p.yz = rot(pt) * p.yz; n.yz = rot(pt) * n.yz; p.xz = rot(-yw) * p.xz; n.xz = rot(-yw) * n.xz; p += piv + vec3(0., bob, 0.);
  } else if (part == 2 || part == 3) { float s = part == 2 ? -1. : 1.; float tw = mix(.9, .5, up) , yaw = s * open * .32 * amp; vec3 g = p;
    g.xz = rot(-yaw) * g.xz; n.xz = rot(-yaw) * n.xz; float fl = mix(1.35, tw - .25 * hi, amp); g.yz = rot(-fl) * g.yz; n.yz = rot(-fl) * n.yz; float rl = s * mix(.9, .10, amp); g.xy = rot(rl) * g.xy; n.xy = rot(rl) * n.xy; p = g + hp + vec3(s * gap, 0., s * .006);
  } else if (part >= 4) { float s = part < 6 ? -1. : 1.; vec3 S = vec3(s * .195, 1.145 + bob, .0), H = hp + vec3(s * (gap + .012), -.085 + .05 * (1. - amp), mix(.075, .045, up)); vec3 mid = (S + H) * .5; vec3 E = mid + vec3(s * mix(.13, .17, up), mix(-.13, .02, up), .07 + .02 * up);
    vec3 A = (part & 1) == 0 ? S : E, B = (part & 1) == 0 ? E : H; vec3 ax = normalize(B - A), u = normalize(cross(ax, vec3(.0, .3, 1.))), v = cross(ax, u); float t = step(5., aP.x); p = mix(A, B, t) + ax * (aP.x - t * 10.) + u * aP.y + v * aP.z; n = ax * aN.x + u * aN.y + v * aN.z;
  } else { p.xz *= mix(1., 1.02, bob * 30.); p.y += bob * smoothstep(.6, 1.2, p.y); }
  float ca = lean; p.z += p.y * ca * -.3; p.y -= .42 * (1. - iC.w); p *= iB.y; p.xz = rot(-iA.w) * p.xz; n.xz = rot(-iA.w) * n.xz; P = p + iA.xyz; N = n; }`;
    const VS = POSE + `
out vec3 vP, vN, vH, vA, vB; out vec2 vGz; flat out vec4 vS; out float vAO; flat out int vMt;
const vec3 COAT[12] = vec3[](vec3(.055,.058,.07), vec3(.035,.05,.10), vec3(.13,.075,.045), vec3(.085,.09,.05), vec3(.10,.045,.085), vec3(.33,.22,.11), vec3(.17,.17,.175), vec3(.03,.085,.065), vec3(.15,.035,.04), vec3(.08,.12,.17), vec3(.34,.17,.05), vec3(.27,.12,.13));
const vec3 HAIRC[8] = vec3[](vec3(.02,.016,.014), vec3(.06,.03,.018), vec3(.13,.065,.03), vec3(.30,.12,.04), vec3(.42,.28,.12), vec3(.42,.41,.40), vec3(.62,.60,.56), vec3(.03,.026,.03));
const vec3 SKIN[6] = vec3[](vec3(.80,.50,.36), vec3(.74,.43,.29), vec3(.62,.34,.21), vec3(.40,.20,.115), vec3(.24,.115,.07), vec3(.86,.58,.45));
void main(){ vec3 P, N; vec2 g; pose(P, N, g); vP = P; vN = N; vGz = g; vH = aP; float s = iB.x, h = iB.w; vMt = int(aM.y + .5); vS = vec4(s, h, fract(s * 57.3), fract(h * 91.7)); vAO = aM.z;
  vec3 coat = COAT[int(fract(s * 23.17) * 12.)], hat = COAT[int(fract(h * 37.7) * 12.)] * 1.25 + .01; vA = vMt == 0 ? SKIN[int(fract(s * 71.9) * 6.)] : vMt == 1 ? HAIRC[int(fract(h * 53.3) * 8.)] : vMt == 2 ? hat : vMt == 3 ? coat : vMt == 4 ? vec3(.72, .70, .64) : vMt == 5 ? vec3(.86, .84, .79) : vec3(.35, .22, .08); vB = coat;
  gl_Position = uVP * vec4(P, 1.); }`;
    const FS = GL_LIGHT + `in vec3 vP, vN, vH, vA, vB; in vec2 vGz; flat in vec4 vS; in float vAO; flat in int vMt; out vec4 o;
void main(){ vec3 P = vP, N = normalize(vN), V0 = normalize(uCam.xyz - P); if (dot(N, V0) < 0.) N = -N; vec3 alb = vA; float rough = .55, sheen = 0., metal = 0., ao = vAO; float nz = texture(uNoise, vH.xy * 3.1 + vS.xy).r;
  if (vMt == 0) { // painted face
    alb *= mix(.92, 1.04, nz); rough = .34; vec3 h = vH - vec3(0., 1.5, 0.); if (h.z < -.02) { float ax = abs(h.x), sg = sign(h.x); float aa = max(fwidth(h.x), fwidth(h.y)) * 1.0;
      vec2 ch = vec2(ax - .072, h.y + .045); alb = mix(alb, vec3(.85, .20, .15) * (.4 + alb.r * .7), smoothstep(.034, .012, length(ch)) * .62);
      float bl = step(.985, fract(uCam.w * .19 + vS.x * 13.)) ; vec2 e = vec2(ax - .049, h.y - .018); float ed = (length(e / vec2(.026, .031)) - 1.) * .026; alb = mix(alb, vec3(.03, .015, .012), smoothstep(aa, -aa, ed - .003)); float ie = smoothstep(aa, -aa, ed); alb = mix(alb, mix(vec3(.92, .90, .84), vA * .8, bl), ie);
      vec2 pc = vec2(vec2(-vGz.x, vGz.y) * .022); vec2 pe = vec2(h.x - sg * .049, h.y - .018) - clamp(pc, vec2(-.014), vec2(.014)); float pd = length(pe) - .0125; alb = mix(alb, vec3(.012), smoothstep(aa, -aa, pd) * ie * (1. - bl)); alb = mix(alb, vec3(1.), smoothstep(aa, -aa, length(pe - vec2(.004, .005)) - .0032) * ie * (1. - bl)); if (ie > .5) rough = .08;
      vec2 b = vec2(ax - .050, h.y - .066 - .008 * uMisc.w * (1. - ax * 10.)); b.y += b.x * (.12 + .3 * (vS.z - .5)) + b.x * b.x * 7.; alb = mix(alb, vec3(.05, .03, .02), smoothstep(aa, -aa, max(abs(b.y) - .0042 - .003 * vS.w, abs(b.x) - .026)) * .9);
      float sm = mix(9., 1.2, uMisc.w) + 3. * vS.z; float my = h.y + .083 - h.x * h.x * sm + .012; float mw = .042 + .014 * vS.w; float mo = max(abs(my) - .0044 * (1. + 1.4 * step(.45, vS.z) * (1. - ax / mw)), ax - mw); alb = mix(alb, vec3(.30, .03, .035), smoothstep(aa, -aa, mo));
      if (vS.w > .80 && vS.x > .3) { vec2 t = vec2(ax - .026, h.y + .056 - ax * ax * 4. + ax * .10); alb = mix(alb, vec3(.06, .035, .025), smoothstep(aa, -aa, (length(t / vec2(.034, .012)) - 1.) * .012)); }
      if (vS.z > .82) { float gd = abs(length(e / vec2(.036, .038)) - 1.) * .036 - .0032; gd = min(gd, max(abs(h.y - .022) - .0025, ax - .016)); float gm = smoothstep(aa, -aa, gd); alb = mix(alb, vec3(.03, .02, .02), gm); } } }
  else if (vMt == 1) { float st = sin(atan(vH.x, vH.z) * 60. + nz * 4.); alb *= .85 + .3 * nz + .12 * st; rough = .45; }
  else if (vMt == 2) { float a = atan(vH.x, vH.z); if (vS.z > .6) { vec2 q = fract(vec2(a * 5., vH.y * 26.)) - .5; alb = mix(alb, vec3(.55, .47, .36), smoothstep(.26, .2, length(q)) * .8); } rough = .85; sheen = .5; }
  else if (vMt == 3) { vec2 q = vec2(atan(vH.x, vH.z) * .21, vH.y); vec4 t = texture(uMats, vec3(q * 3.2, 3.)); float pt = vS.z; if (pt > .66) alb *= mix(.72, 1.25, t.a); else if (pt > .5) alb = mix(alb, alb * 2.2 + .02, smoothstep(.08, .03, abs(fract(q.x * 28.) - .5)) * .5); alb *= .8 + .4 * nz; rough = .9; sheen = .6; }
  else if (vMt == 5) { rough = .75; sheen = .7; alb *= .94 + .08 * nz; }
  else if (vMt == 6) { rough = .3; metal = .8; }
  vec3 c = shade(P, N, alb, rough, metal, ao, sheen); o = vec4(haze(c, P), 1.); }`;
    this.prog = GLX.program('crowd', VS, FS); this.progFar = GLX.program('crowdFar', VS, FS, '#define LITE');
    // Cheap variant for the cube map: flat lighting, no face paint.
    this.progEnv = GLX.program('crowdEnv', VS, GL_LIGHT + `in vec3 vP, vN, vH, vA, vB; in vec2 vGz; flat in vec4 vS; in float vAO; flat in int vMt; out vec4 o; void main(){ o = vec4(shade(vP, normalize(vN), vA, .8, 0., vAO, .5), 1.); }`);
    this.progDepth = GLX.program('crowdDepth', POSE + `uniform mat4 uDVP; void main(){ vec3 P, N; vec2 g; pose(P, N, g); gl_Position = uDVP * vec4(P, 1.); }`, `out vec4 o; void main(){ o = vec4(1.); }`);
  },
  _runs(vao, runs) {
    const gl = GLX.gl; gl.bindVertexArray(vao.v); gl.bindBuffer(gl.ARRAY_BUFFER, vao.inst);
    for (const [lod, type, a, n] of runs) { if (!n) continue; for (let k = 0; k < 3; k++) gl.vertexAttribPointer(4 + k, 4, gl.FLOAT, false, 48, a * 48 + k * 16); const [s, c] = this.range[lod][type]; gl.drawElementsInstanced(gl.TRIANGLES, c, gl.UNSIGNED_INT, s * 4, n); }
  },
  draw(env) { const gl = GLX.gl; gl.useProgram((env ? this.progEnv : this.prog).p); if (env) return this._runs(this.vaos[0], this.allRuns); this._runs(this.vaos[1], this.runs.filter(r => r[0] < 2)); gl.useProgram(this.progFar.p); this._runs(this.vaos[1], this.runs.filter(r => r[0] === 2)); },
  drawDepth(vp) { const gl = GLX.gl; gl.useProgram(this.progDepth.p); gl.uniformMatrix4fv(this.progDepth.u.uDVP, false, vp); this._runs(this.vaos[0], this.allRuns); },
};
