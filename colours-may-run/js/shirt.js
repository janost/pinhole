// The shirt on the line: cut from a grid of threads, hung from two pegs, blown about by the wind. And its label, its rope, and all the others.
import { TAU, PI, min, max, abs, floor, sin, cos, sqrt, hypot, clamp, ramp, dot, sub, mix } from './gl.js';
import { full_V, shirt_F, rinse_F, cloth_V, cloth_F, prop_V, prop_F, label_V, label_F } from './shaders.js';
import { PACK } from './crowd.js';

export const TEE = 46, LINE = 46; // one pattern unit in metres (a real metre, near enough); height of the washing line
const half = [[0, -.012], [.095, -.006], [.235, .04], [.425, .175], [.367, .277], [.262, .218], [.257, .45], [.266, .72], [0, .725]], cut = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
/** How far (u, v) is outside the cut of the shirt; negative inside. */
function outside(u, v) { let d = 1e9, s = 1; for (let i = 0, j = cut.length - 1; i < cut.length; j = i++) { const [ax, ay] = cut[i], [bx, by] = cut[j], ex = bx - ax, ey = by - ay, wx = u - ax, wy = v - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)); d = min(d, hypot(wx - ex * t, wy - ey * t)); const a = v >= ay, b = v < by, c = ex * wy > ey * wx; if (a && b && c || !a && !b && !c) s = -s; } return s * d; }

/** Threads, knots and gravity. `pins` never move by themselves. */
function cloth(nx, ny, on, place, bend) {
  const n = nx * ny, p = new Float32Array(n * 3), q = new Float32Array(n * 3), w = new Float32Array(n), N = new Float32Array(n * 3), links = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; p.set(place(i, j), k * 3); w[k] = on(i, j) ? 1 : 0; } q.set(p);
  const tie = (a, b, k) => { if (w[a] && w[b]) links.push([a, b, hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]), k * .5]); };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (i + 1 < nx) tie(k, k + 1, 1); if (j + 1 < ny) tie(k, k + nx, 1); if (i + 1 < nx && j + 1 < ny) { tie(k, k + nx + 1, .4); tie(k + 1, k + nx, .4); } if (i + 2 < nx) tie(k, k + 2, bend); if (j + 2 < ny) tie(k, k + 2 * nx, bend); }
  const A = Int32Array.from(links, l => l[0] * 3), B = Int32Array.from(links, l => l[1] * 3), L = Float32Array.from(links, l => l[2]), S = Float32Array.from(links, l => l[3]);
  return { p, q, w, N, n, nx, ny,
    step(dt, force, fix, rounds = 9) {
      const f = [0, 0, 0]; for (let k = 0; k < n; k++) if (w[k]) { force(k, f); for (let m = 0; m < 3; m++) { const o = k * 3 + m, v = (p[o] - q[o]) * .985; q[o] = p[o]; p[o] += v + f[m] * dt * dt; } }
      for (let r = 0; r < rounds; r++) { for (let l = 0; l < A.length; l++) { const a = A[l], b = B[l], x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = sqrt(x * x + y * y + z * z) + 1e-9, s = S[l] * (d - L[l]) / d; p[a] += x * s; p[a + 1] += y * s; p[a + 2] += z * s; p[b] -= x * s; p[b + 1] -= y * s; p[b + 2] -= z * s; } fix(p); }
    },
    normals() { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, a = (j * nx + min(nx - 1, i + 1)) * 3, b = (j * nx + max(0, i - 1)) * 3, c = (min(ny - 1, j + 1) * nx + i) * 3, d = (max(0, j - 1) * nx + i) * 3, ux = p[a] - p[b], uy = p[a + 1] - p[b + 1], uz = p[a + 2] - p[b + 2], vx = p[d] - p[c], vy = p[d + 1] - p[c + 1], vz = p[d + 2] - p[c + 2]; const X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx, l = hypot(X, Y, Z) || 1; N[k * 3] = X / l; N[k * 3 + 1] = Y / l; N[k * 3 + 2] = Z / l; } } };
}
const quads = (nx, ny, want, base = 0) => { const o = []; for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; if (want([a, a + 1, a + nx, a + nx + 1])) o.push(a + base, a + nx + base, a + 1 + base, a + 1 + base, a + nx + base, a + nx + 1 + base); } return o; };

/** Rope and pegs, as triangles with a colour in every corner. */
function solids() {
  const V = [], I = [], box = (c, h, col, taper = 1, lean = 0) => { for (const [n, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]]) { const o = V.length / 9; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [0, 1, 2].map(m => n[m] + u[m] * a + v[m] * b), s = q[1] < 0 ? taper : 1; V.push(c[0] + q[0] * h[0] * s, c[1] + q[1] * h[1], c[2] + q[2] * h[2] * s + (q[1] < 0 ? -lean : lean), ...n, ...col); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); } };
  const wood = [.78, .52, .27]; for (const x of [-.19, .19]) { const X = x * TEE; box([X, 1.1, .75], [.62, 3.3, .36], wood, .8, .30); box([X, 1.1, -.75], [.62, 3.3, .36], wood, .8, -.30); for (let k = 0; k < 4; k++) box([X - .5 + k * .33, 1.1, 0], [.10, .45, 1.22], [.42, .43, .46]); }
  const pegs = I.length, rope = [.44, .47, .5], n = 160, o = V.length / 9; for (let i = 0; i <= n; i++) { const x = (i / n - .5) * 1100, y = -.9 * (.5 - .5 * cos(x / 25 * TAU / 2)) * .5; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; V.push(x, y + sin(a) * .16, cos(a) * .16, 0, sin(a), cos(a), ...rope); } if (i < n) for (let k = 0; k < 6; k++) { const a = o + i * 6 + k, b = o + i * 6 + (k + 1) % 6; I.push(a, a + 6, b, b, a + 6, b + 6); } }
  return { V: new Float32Array(V), I, pegs };
}

export function wardrobe(G, text) {
  const gl = G.gl, prog = { shirt: G.program('shirt', full_V, shirt_F), rinse: G.program('rinse', full_V, rinse_F), cloth: G.program('cloth', cloth_V, cloth_F), prop: G.program('prop', prop_V, prop_F), label: G.program('label', label_V, label_F) };
  const NX = 37, NY = 32, U = i => (i - 18) * .025, Vv = j => -.025 + j * .025, inside = new Float32Array(NX * NY); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) inside[j * NX + i] = outside(U(i), Vv(j));
  const pinned = []; for (let i = 0; i < NX; i++) if (abs(abs(U(i)) - .19) < .02) { const j = 2; pinned.push([(j * NX + i) * 3, U(i) * TEE]); }
  const C = cloth(NX, NY, (i, j) => inside[j * NX + i] < .03, (i, j) => [U(i) * TEE, LINE - Vv(j) * TEE + .02 * TEE, .3 * sin(i * 1.7 + j)], .10), puff = Float32Array.from(inside, d => .5 + 1.25 * ramp(0, .13, -d));
  const verts = new Float32Array(NX * NY * 2 * 9); for (let l = 0; l < 2; l++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) verts.set([0, 0, 0, 0, 0, 0, U(i), Vv(j), l ? 0 : 1], (l * NX * NY + j * NX + i) * 9);
  const want = q => q.some(k => inside[k] < .012) && q.every(k => C.w[k]), mesh = G.mesh(verts, [3, 3, 3], [...quads(NX, NY, want, NX * NY), ...quads(NX, NY, want)]);
  const T = 256, tee = new Float32Array(T * T * 4); for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) tee[(y * T + x) * 4] = outside(((x + .5) / T - .5) * 1.05, ((y + .5) / T - .05) * .95) + .004;
  const teeTex = G.tex(T, T, 'RGBA16F<', { data: tee }), solid = solids(), props = G.mesh(solid.V, [3, 3, 3], solid.I);
  // the label hangs by its top edge from the front of the shirt
  const LX = 7, LY = 10, LW = .118, LH = .17, at = [-.075, .455], M = cloth(LX, LY, () => true, (i, j) => [(at[0] + (i / (LX - 1) - .5) * LW) * TEE, LINE - (at[1] - .02 + j / (LY - 1) * LH) * TEE, 2.2 + j * .02], .55);
  const lv = new Float32Array(LX * LY * 8); for (let j = 0; j < LY; j++) for (let i = 0; i < LX; i++) lv.set([0, 0, 0, 0, 0, 1, i / (LX - 1), j / (LY - 1)], (j * LX + i) * 8); const label = G.mesh(lv, [3, 3, 2], quads(LX, LY, () => true));
  const surface = (u, v) => { const a = clamp((u + .45) / .025, 0, NX - 1.01), b = clamp((v + .025) / .025, 0, NY - 1.01), i = floor(a), j = floor(b), x = a - i, y = b - j, o = [0, 0, 0]; for (const [k, w] of [[j * NX + i, (1 - x) * (1 - y)], [j * NX + i + 1, x * (1 - y)], [(j + 1) * NX + i, (1 - x) * y], [(j + 1) * NX + i + 1, x * y]]) for (let m = 0; m < 3; m++) o[m] += w * (C.p[k * 3 + m] + C.N[k * 3 + m] * puff[k]); return o; };
  const words = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, words); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, text); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);

  const S = G.pair(1024, 1024, 'RGBA16F', { mips: true }), LAYERS = 8, SIZE = 512, rack = gl.createTexture(), rackFb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, rack); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 8, gl.RGBA16F, SIZE, SIZE, LAYERS);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
  const pack = l => new Float32Array(32).map((_, i) => i % 4 < 3 ? PACK[l[(i >> 2) % l.length]][i % 4] : 0);
  // red 0, orange 1, yellow 2, green 3, sky 4, blue 5, violet 6, pink 7
  const RACK = [[[2.4, 6, 1, 1], [0, 0, 2.1, 0], [7, 4, 2]], [[0, 12, 1, 1], [0, 0, 7.7, 1], [5, 4, 3, 2, 1, 0]], [[-1.7, 3, 1, 1], [0, 0, 3.3, 0], [6, 7, 1]], [[3.4, 3, 1, 1], [0, 0, 5.2, 0], [0, 2, 5]], [[0, 9, 1, 1], [0, 0, 1.4, 1], [6, 7, 4]], [[1.2, 10, 1, 1], [0, 0, 8.8, 0], [3, 2, 4, 5]], [[-2.8, 6, 1, 1], [0, 0, 6.1, 0], [1, 0, 7, 6]], [[.5, 8, 1, 1], [0, 0, 9.4, 1], [2, 1, 7, 6, 5]]];
  const L2 = new Float32Array(12 * 4), W = {
    C, wind: 1, rain: 0, pace: 1, soak: 0, tex: S, poke: null, dyes: ['shirt', 'rack'],
    /** Dyes the shirt on the line: out of a packet, or with whatever lies on the land. */
    dye(tie, tie2, colours, dyeTex) { G.pass(prog.shirt, S.now, { uTie: tie, uTie2: tie2, uFrom: colours ? colours.length : 0, uPack: pack(colours || [0]), uDye: dyeTex }); G.mipmap(S.now); W.soak = 0; },
    hang(k, dyeTex, own = null) { const [t, t2, c] = own ? [...own, null] : RACK[k]; gl.bindFramebuffer(gl.FRAMEBUFFER, rackFb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, rack, 0, k); G.pass(prog.shirt, { fb: rackFb, w: SIZE, h: SIZE }, { uTie: t, uTie2: t2, uFrom: c ? c.length : 0, uPack: pack(c || [0]), uDye: dyeTex }); if (k === LAYERS - 1 || own) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, rack); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } }, layers: LAYERS,
    /** The rain washes it out. */
    rinse(dt, t) { if (W.rain <= 0) return; G.pass(prog.rinse, S.next, { uShirt: S.now, uStep: [dt * W.pace, W.soak, t, 0] }); S.flip(); G.mipmap(S.now); },
    step(dt, t) {
      const sub_ = 2, h = min(dt, 1 / 30) / sub_, g = W.wind, poke = W.poke, heavy = 1 + W.soak * .5;
      for (let s = 0; s < sub_; s++) { const now = t + s * h, gust = .55 + .45 * sin(now * .7) * sin(now * .31 + 1) + .25 * sin(now * 1.9);
        C.step(h, (k, f) => { const x = C.p[k * 3], y = C.p[k * 3 + 1], z = C.p[k * 3 + 2], a = sin(x * .16 + now * 1.9 + sin(y * .11 - now * 1.2) * 1.3) + .6 * sin(x * .31 - y * .22 + now * 3.1), b = C.N[k * 3 + 2]; const push = g * (13 * gust * (.4 + .6 * a)) / heavy; f[0] = push * .25 + C.N[k * 3] * push * b; f[1] = -46; f[2] = push * (.35 + .65 * b * b) + 5 * g;
          const uu = U(k % NX), out = abs(uu) - .235; if (out > 0) { f[0] += (uu * TEE - x) * 16; f[1] += (LINE - Vv(floor(k / NX)) * TEE + .02 * TEE - y) * 9 * min(1, out * 9); }
          if (poke) { const [o, d, k2] = poke, r = [x - o[0], y - o[1], z - o[2]], l = dot(r, d), e = hypot(r[0] - d[0] * l, r[1] - d[1] * l, r[2] - d[2] * l); if (e < 7) { const q = (1 - e / 7) ** 2 * 620 * k2; f[0] += d[0] * q; f[1] += d[1] * q; f[2] += d[2] * q; } } },
          p => { for (const [k, X] of pinned) { p[k] = X; p[k + 1] = LINE - .4 + .02 * TEE - .025 * TEE + .9; p[k + 2] = 0; } }); C.normals();
        M.step(h, (k, f) => { const o = k * 3; const a = sin(now * 2.3 + M.p[o + 1] * .5) + .5 * sin(now * 4.1 + M.p[o] * .8); f[0] = 1.5 * a * g; f[1] = -46; f[2] = (6 * gust * (1 + a)) * g - 2; }, p => { for (let i = 0; i < LX; i++) p.set(surface(at[0] + (i / (LX - 1) - .5) * LW, at[1]).map((v, m) => v + (m === 2 ? .25 : 0)), i * 3); for (let j = 1; j < LY; j++) for (let i = 0; i < LX; i++) { const k = (j * LX + i) * 3, s = surface(p[k] / TEE, (LINE - p[k + 1]) / TEE + .02); if (p[k + 2] < s[2] + .35 + j * .03) p[k + 2] = s[2] + .35 + j * .03; } }, 7);
      } M.normals();
      const n = NX * NY; for (let k = 0; k < n; k++) for (let l = 0; l < 2; l++) { const o = (l * n + k) * 9, s = l ? -1 : 1, e = k * 3, u = puff[k] * s; verts[o] = C.p[e] + C.N[e] * u; verts[o + 1] = C.p[e + 1] + C.N[e + 1] * u; verts[o + 2] = C.p[e + 2] + C.N[e + 2] * u; verts[o + 3] = C.N[e] * s; verts[o + 4] = C.N[e + 1] * s; verts[o + 5] = C.N[e + 2] * s; }
      for (let k = 0; k < LX * LY; k++) { lv.set(M.p.subarray(k * 3, k * 3 + 3), k * 8); lv.set(M.N.subarray(k * 3, k * 3 + 3), k * 8 + 3); }
      gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts); gl.bindBuffer(gl.ARRAY_BUFFER, label.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lv);
    },
    /** Where the middle of the label is, and a spot on the hem. */
    labelAt() { const k = (5 * LX + 3) * 3; return [M.p[k], M.p[k + 1], M.p[k + 2]]; }, hem(u) { return surface(u, .716); },
    /** Draws the shirt, and `others`: a list of [x, y, z, layer + 1 + a random fraction, negative to turn it round]. */
    draw(light, others, view) {
      gl.disable(gl.CULL_FACE); G.use(prog.prop, light, { uMove: [0, LINE, 0, 0] }); gl.bindVertexArray(props.vao); const spots = [[0, 0, 0], ...others.filter(o => hypot(o[0], o[2]) < 130)]; for (const o of spots) { gl.uniform4fv(prog.prop.u.uMove.l, [o[0], LINE + o[1], o[2], 0]); gl.drawElements(gl.TRIANGLES, solid.pegs, gl.UNSIGNED_INT, 0); }
      for (const l of new Set([0, ...others.map(o => o[2])])) { gl.uniform4fv(prog.prop.u.uMove.l, [0, LINE, l, 0]); gl.drawElements(gl.TRIANGLES, props.n - solid.pegs, gl.UNSIGNED_INT, solid.pegs * 4); }
      const all = new Float32Array(576); all[3] = 1.5; others.slice(0, 143).forEach((o, i) => all.set(o, i * 4 + 4));
      G.use(prog.cloth, light, { uAt: all, uShirt: S.now, uTee: teeTex, uRack: rack, uWeave: view.weave, uMain: 1, uRain: W.rain, uSoak: W.soak }); gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.n, gl.UNSIGNED_INT, 0);
      if (others.length) { all.copyWithin(0, 4); gl.uniform4fv(prog.cloth.u.uAt.l, all); gl.uniform1f(prog.cloth.u.uMain.l, 0); gl.drawElementsInstanced(gl.TRIANGLES, mesh.n, gl.UNSIGNED_INT, 0, min(143, others.length)); }
      if (view.label) { G.use(prog.label, light, { uText: words }); gl.bindVertexArray(label.vao); gl.drawElements(gl.TRIANGLES, label.n, gl.UNSIGNED_INT, 0); }
    },
  };
  return W;
}

const FONT = '"Label"';
/** Weaves the label: the title, the signs, and the small print. */
export function labelling() {
  const c = document.createElement('canvas'), w = c.width = 880, h = c.height = 1264, x = c.getContext('2d'); x.fillStyle = '#f4f1e8'; x.fillRect(0, 0, w, h); x.fillStyle = x.strokeStyle = '#17161c'; x.textAlign = 'center';
  const fit = (t, y, wide, big, weight = 700, gap = 0) => { x.letterSpacing = gap + 'px'; x.font = `${weight} ${big}px ${FONT}`; const m = x.measureText(t).width; if (m > wide) x.font = `${weight} ${big * wide / m}px ${FONT}`; x.fillText(t, w / 2 + gap / 2, y); };
  x.setLineDash([26, 15]); x.lineWidth = 7; x.strokeStyle = '#c9c2b2'; x.beginPath(); x.moveTo(24, 44); x.lineTo(w - 24, 44); x.stroke(); x.setLineDash([]); x.strokeStyle = '#17161c';
  fit('COLOURS', 330, w - 120, 330); fit('MAY RUN', 610, w - 120, 330);
  [1, 8, 7, 2].map(k => signs[k]).forEach((s, i) => { x.save(); x.translate(96 + i * 172, 690); x.scale(1.72, 1.72); x.lineWidth = 6.5; x.lineCap = x.lineJoin = 'round'; for (const d of s.d) x.stroke(new Path2D(d)); x.restore(); });
  ['WASH ALONE', 'DO NOT WRING', 'DO NOT CHASE', 'MADE IN A HURRY'].forEach((t, i) => fit(t, 978 + i * 76, w - 160, 72, 500, 6)); return c;
}
/** Care signs, 80 units square. The page draws the same ones. */
const TUB = 'M4 22 L14 68 H66 L76 22 M4 26 C12 18 20 18 28 26 S44 34 52 26 S68 18 76 26', NOT = ' M10 10 L70 70 M70 10 L10 70';
export const signs = [
  { d: [TUB, 'M8 74 L74 8'] },
  { d: [TUB, 'M40 38 V56 M34 42 L40 38'] },
  { d: ['M40 5 A35 35 0 1 0 40.01 5 Z', 'M15 15 L65 65', 'M46 17 A3 3 0 1 0 46.010 17 Z', 'M42 29 L37 42 L47 50 L44 63', 'M37 42 L29 54 L18 51', 'M42 30 L51 38 L59 34', 'M42 30 L31 31 L26 40'] },
  { d: ['M8 8 H72 V72 H8 Z', 'M22 40 H34 M28 34 L34 40 L28 46', 'M58 40 H46 M52 34 L46 40 L52 46'] },
  { d: ['M8 8 H72 V72 H8 Z', 'M40 36 V18 M33 25 L40 18 L47 25', 'M40 44 V62 M33 55 L40 62 L47 55'] },
  { d: ['M8 8 H72 V72 H8 Z', 'M40 18 A22 22 0 1 0 40.010 18 Z', NOT] },
  { d: ['M4 40 C10 24 18 26 26 34 S42 48 54 34 S72 26 76 40 S66 56 54 46 S38 32 26 46 S10 56 4 40 Z', NOT] },
  { d: ['M8 8 H72 V72 H8 Z', 'M8 8 C20 34 60 34 72 8'] },
  { d: ['M40 10 L74 68 H6 Z', 'M10 12 L70 70', 'M70 12 L10 70'] },
];
