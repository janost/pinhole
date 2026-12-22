// Upholstered letters. Any character the font (or a fallback) can draw is
// inflated into a closed mesh on first use, at two levels of detail.
(() => {
  const { gl, clamp } = M;
  const { sqrt, abs, min, max, hypot } = Math;
  const RES = 200, cv = document.createElement('canvas');
  cv.width = cv.height = RES;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  M.FONT = 'Caprasimo, "Cooper Black", "Bookman Old Style", Georgia, serif';

  // Caprasimo has no double acutes, so those are drawn by hand.
  const DOUBLE = { Ő: 'O', Ű: 'U', ő: 'o', ű: 'u' };
  M.drawChar = (ctx, ch, x, y, size) => {
    const base = DOUBLE[ch];
    ctx.fillText(base || ch, x, y);
    if (!base) return;
    const w = ctx.measureText(base).width, up = ch === ch.toUpperCase() ? 0.70 : 0.52;
    ctx.save(); ctx.translate(x + (ctx.textAlign === 'center' ? 0 : w / 2), y - size * up);
    for (const s of [-0.13, 0.05]) { ctx.beginPath(); ctx.moveTo(size * s, -size * 0.05); ctx.lineTo(size * (s + 0.07), -size * 0.22); ctx.lineTo(size * (s + 0.17), -size * 0.19); ctx.lineTo(size * (s + 0.06), -size * 0.04); ctx.fill(); }
    ctx.restore();
  };

  // exact squared distance transform, one row or column at a time
  const edt1 = (f, n, get, put) => {
    const v = new Int16Array(n), z = new Float32Array(n + 1), g = new Float32Array(n);
    for (let i = 0; i < n; i++) g[i] = f[get(i)];
    let k = 0; v[0] = 0; z[0] = -1e9; z[1] = 1e9;
    for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e9; }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; f[put(q)] = (q - r) * (q - r) + g[r]; }
  };
  const edt = (f) => { for (let x = 0; x < RES; x++) edt1(f, RES, (i) => i * RES + x, (i) => i * RES + x); for (let y = 0; y < RES; y++) edt1(f, RES, (i) => y * RES + i, (i) => y * RES + i); };

  const SPAN = 1.9; // world size of the glyph canvas, with cap height = 1
  function heights(ch) {
    cx.clearRect(0, 0, RES, RES); cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'alphabetic';
    const size = (RES / SPAN) / 0.70; cx.font = `${size}px ${M.FONT}`;
    M.drawChar(cx, ch, RES / 2, RES * 0.5 + (RES / SPAN) * 0.5, size);
    const px = cx.getImageData(0, 0, RES, RES).data, inn = new Float32Array(RES * RES), out = new Float32Array(RES * RES);
    for (let i = 0; i < RES * RES; i++) { const a = px[i * 4 + 3] / 255; inn[i] = a > 0.5 ? 1e8 : 0; out[i] = a > 0.5 ? 0 : 1e8; }
    edt(inn); edt(out);
    const h = new Float32Array(RES * RES), u = SPAN / RES, R = 0.20, T = 0.185;
    for (let i = 0; i < h.length; i++) { const d = (sqrt(inn[i]) - sqrt(out[i])) * u; if (d > 0) { const t = 1 - min(d / R, 1); h[i] = T * sqrt(1 - t * t); } else h[i] = -min(-d, 0.4); }
    // soften the ridge the distance field leaves down the middle of a stroke
    const tmp = new Float32Array(h.length), r = 4;
    for (let pass = 0; pass < 2; pass++) for (const [src, dst, sx, sy] of [[h, tmp, 1, 0], [tmp, h, 0, 1]])
      for (let y = 0; y < RES; y++) for (let x = 0; x < RES; x++) { let s = 0, w = 0; for (let k = -r; k <= r; k++) { const X = clamp(x + k * sx, 0, RES - 1), Y = clamp(y + k * sy, 0, RES - 1), q = src[Y * RES + X]; if (src === h || true) { const g = 1 - abs(k) / (r + 1); s += q * g; w += g; } } dst[y * RES + x] = s / w; }
    return h;
  }

  function nets(h, n, nz) {
    const step = SPAN / (n - 1), zs = 0.52 / (nz - 1), F = new Float32Array(n * n * nz), id = (i, j, k) => i + n * (j + n * k);
    const H = (x, y) => { const a = clamp((x / SPAN + 0.5) * RES - 0.5, 0, RES - 1.001), b = clamp((0.5 - y / SPAN) * RES - 0.5, 0, RES - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j; return (h[j * RES + i] * (1 - u) + h[j * RES + i + 1] * u) * (1 - v) + (h[(j + 1) * RES + i] * (1 - u) + h[(j + 1) * RES + i + 1] * u) * v; };
    const f = (x, y, z) => { const q = H(x, y); return q > 0 ? abs(z) - q : hypot(q, z); };
    for (let k = 0; k < nz; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) F[id(i, j, k)] = f(i * step - SPAN / 2, j * step - SPAN / 2, k * zs - 0.26);
    const vid = new Int32Array(n * n * nz).fill(-1), P = [], N = [], I = [], g = new Float32Array(8);
    const E = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      let m = 0; for (let c = 0; c < 8; c++) { g[c] = F[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (g[c] < 0) m |= 1 << c; }
      if (!m || m === 255) continue;
      let x = 0, y = 0, z = 0, w = 0;
      for (let e = 0; e < 24; e += 2) { const a = E[e], b = E[e + 1]; if (g[a] < 0 === g[b] < 0) continue; const t = g[a] / (g[a] - g[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; w++; }
      const X = (i + x / w) * step - SPAN / 2, Y = (j + y / w) * step - SPAN / 2, Z = (k + z / w) * zs - 0.26, e = 0.022;
      vid[id(i, j, k)] = P.length / 3; P.push(X, Y, Z);
      const G = (a, b, c) => { const q = H(a, b); return abs(c) < 0.03 && q < 0.05 ? c * c * 12 - q : abs(c) - max(q, -0.2); };
      let nx = G(X + e, Y, Z) - G(X - e, Y, Z), ny = G(X, Y + e, Z) - G(X, Y - e, Z), nzz = G(X, Y, Z + e) - G(X, Y, Z - e); const l = hypot(nx, ny, nzz) || 1;
      N.push(nx / l, ny / l, nzz / l);
    }
    const quad = (a, b, c, d, fl) => { if (min(a, b, c, d) < 0) return; fl ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const a = F[id(i, j, k)] < 0;
      if (a !== F[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !a);
      if (a !== F[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !a);
      if (a !== F[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !a);
    }
    return { P: new Float32Array(P), N: new Float32Array(N), I: new Uint16Array(I) };
  }

  const cache = new Map(), raw = new Map();
  M.glyph = (ch) => {
    if (cache.has(ch)) return cache.get(ch);
    const h = heights(ch), hi = nets(h, 54, 15), lo = nets(h, 20, 7);
    const g = { hi, mid: nets(h, 30, 9), lo }; cache.set(ch, g); raw.set(ch, h);
    return g;
  };
  // Set a line of type: the x of every character's middle, in cap heights, centred on 0.
  M.setLine = (line) => { cx.font = `100px ${M.FONT}`; const w = (q) => cx.measureText(q).width / 70, a = [...line], full = w(line); return { width: full, x: a.map((ch, i) => w(a.slice(0, i).join('')) + (w(a.slice(0, i + 1).join('')) - w(a.slice(0, i).join(''))) / 2 - full / 2) }; };
  // Surface points of a letter, for dissolving it into dust.
  M.glyphPoints = (ch, n, rnd) => { const { hi } = M.glyph(ch), out = []; for (let i = 0; i < n; i++) { const k = ((rnd() * hi.P.length) / 3) | 0; out.push(hi.P[k * 3] || 0, hi.P[k * 3 + 1] || 0, hi.P[k * 3 + 2] || 0); } return out; };

  // A crowd of letters: one instanced draw per distinct character.
  // items: { ch, m: mat4, c: [glow, hueSeed, phase, extra] }
  M.letterSet = (items, lod = 'hi') => {
    const by = new Map();
    for (const it of items) { if (!by.has(it.ch)) by.set(it.ch, []); by.get(it.ch).push(it); }
    const sets = [...by].map(([ch, list]) => {
      const g = M.glyph(ch)[lod], data = new Float32Array(list.length * 20), buf = M.buffer(data, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), at = {};
      for (let i = 0; i < 5; i++) at[3 + i] = [buf, 4, { stride: 80, offset: i * 16, divisor: 1 }];
      return { list, data, buf, mesh: M.mesh({ attrs: { 0: [g.P, 3], 1: [g.N, 3], ...at }, index: g.I }) };
    });
    const S = {
      items,
      update() { for (const s of sets) { s.list.forEach((it, i) => { s.data.set(it.m, i * 20); s.data.set(it.c, i * 20 + 16); }); gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.data); } },
      draw() { for (const s of sets) s.mesh.draw(s.list.length); },
      free() { for (const s of sets) { gl.deleteVertexArray(s.mesh.vao); gl.deleteBuffer(s.buf); } },
    };
    S.update();
    return S;
  };
  // Same idea, but the list changes as the camera travels.
  M.letterPool = (lod) => {
    const by = new Map();
    return {
      fill(items) {
        for (const s of by.values()) s.n = 0;
        for (const it of items) {
          let s = by.get(it.ch);
          if (!s) { const g = M.glyph(it.ch)[lod], buf = M.buffer(64 * 80, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), at = {}; for (let i = 0; i < 5; i++) at[3 + i] = [buf, 4, { stride: 80, offset: i * 16, divisor: 1 }]; s = { n: 0, cap: 64, buf, data: new Float32Array(64 * 20), mesh: M.mesh({ attrs: { 0: [g.P, 3], 1: [g.N, 3], ...at }, index: g.I }) }; by.set(it.ch, s); }
          if (s.n === s.cap) { s.cap *= 2; const d = new Float32Array(s.cap * 20); d.set(s.data); s.data = d; s.grow = true; }
          s.data.set(it.m, s.n * 20); s.data.set(it.c, s.n * 20 + 16); s.n++;
        }
        for (const s of by.values()) if (s.n) { gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); if (s.grow) { gl.bufferData(gl.ARRAY_BUFFER, s.data, gl.DYNAMIC_DRAW); s.grow = false; } else gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.data, 0, s.n * 20); }
      },
      draw() { for (const s of by.values()) if (s.n) s.mesh.draw(s.n); },
    };
  };
  M.letterVS = `
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=3) in mat4 aM;layout(location=7) in vec4 aC;
out vec3 vW,vN,vL;out vec4 vC;`;
  M.letterMain = `void main(){vec3 p=aP;vec4 w=aM*vec4(p,1.);vW=w.xyz;vN=normalize(mat3(aM)*aN);vL=aP;vC=aC;gl_Position=uVP*w;}`;
})();
