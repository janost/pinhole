(() => {
  'use strict';
  const { sin, cos, tan, atan2, PI, abs, min, max, floor, pow, sqrt, exp, log, hypot } = Math;
  const $ = s => document.querySelector(s);
  const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const v3 = { lerp: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], norm: a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] };

  // ------------------------------------------------------------------ GL plumbing
  const canvas = $('#field');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) { document.body.classList.add('nogl'); return; }
  gl.getExtension('OES_texture_float_linear');

  const DEBUG = /[?&]debug/.test(location.search);
  function program(vs, fs, name) {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); p['s' + t] = s; }
    gl.linkProgram(p); p.label = name; return p;
  }
  const P = {
    state: program(GLSL.FULL_VS, GLSL.STATE_FS, 'state'), glow: program(GLSL.FULL_VS, GLSL.GLOWSRC_FS, 'glow'), blur: program(GLSL.FULL_VS, GLSL.BLUR_FS, 'blur'), pic: program(GLSL.FULL_VS, GLSL.PIC_FS, 'pic'),
    mesh: program(GLSL.MESH_VS, GLSL.MESH_FS, 'mesh'), card: program(GLSL.CARD_VS, GLSL.CARD_FS, 'card'), meshD: program(GLSL.MESH_VS, GLSL.DEPTH_FS, 'meshD'), cardD: program(GLSL.CARD_VS, GLSL.DEPTH_CARD_FS, 'cardD'),
    ground: program(GLSL.GROUND_VS, GLSL.GROUND_FS, 'ground'), sky: program(GLSL.FULL_VS, GLSL.SKY_FS, 'sky'), tree: program(GLSL.TREE_VS, GLSL.TREE_FS, 'tree'), prop: program(GLSL.PROP_VS, GLSL.PROP_FS, 'prop'), propD: program(GLSL.PROP_VS, GLSL.DEPTH_FS, 'propD'),
    puff: program(GLSL.PUFF_VS, GLSL.PUFF_FS, 'puff'), flake: program(GLSL.FLAKE_VS, GLSL.FLAKE_FS, 'flake'),
    down: program(GLSL.FULL_VS, GLSL.DOWN_FS, 'down'), up: program(GLSL.FULL_VS, GLSL.UP_FS, 'up'), coc: program(GLSL.FULL_VS, GLSL.COC_FS, 'coc'), bokeh: program(GLSL.FULL_VS, GLSL.BOKEH_FS, 'bokeh'), post: program(GLSL.FULL_VS, GLSL.POST_FS, 'post')
  };
  function introspect(p) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const m = p.label + ': ' + [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map(t => gl.getShaderInfoLog(p['s' + t])).join('\n') + gl.getProgramInfoLog(p); console.error(m); throw new Error(m); }
    p.u = {}; let unit = 0;
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), name = a.name.replace('[0]', ''); const sampler = a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_2D_SHADOW; p.u[name] = { l: gl.getUniformLocation(p, a.name), t: a.type, unit: sampler ? unit++ : -1 }; }
    p.ready = true;
  }
  const G = {}; // uniforms every program may ask for
  function use(p, extra) {
    if (!p.ready) introspect(p);
    gl.useProgram(p);
    for (const k in p.u) {
      const u = p.u[k]; let v = extra && k in extra ? extra[k] : G[k]; if (v === undefined || v === null) continue;
      switch (u.t) {
        case gl.FLOAT: gl.uniform1f(u.l, v); break; case gl.INT: gl.uniform1i(u.l, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.l, false, v); break;
        default: gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(u.l, u.unit);
      }
    }
  }
  function tex(w, h, ifmt, fmt, type, filter, mips) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips || 1, ifmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); t.w = w; t.h = h; return t;
  }
  function fbo(colors, depth) {
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    colors.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c, 0));
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    if (colors.length > 1) gl.drawBuffers(colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); f.w = (colors[0] || depth).w; f.h = (colors[0] || depth).h; return f;
  }
  const emptyVAO = gl.createVertexArray(), quadVAO = gl.createVertexArray();
  { const q = new Uint32Array(512 * 220 * 6); for (let i = 0; i < q.length / 6; i++) q.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6); gl.bindVertexArray(quadVAO); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, q, gl.STATIC_DRAW); gl.bindVertexArray(null); }
  const quads = n => { gl.bindVertexArray(quadVAO); gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_INT, 0); };
  const bind = (f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w || f.w, h || f.h); };
  const tri = () => { gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  // ------------------------------------------------------------------ matrices (column major)
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const persp = (fy, asp, n, f) => { const t = 1 / tan(fy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
  const ortho = (w, h, n, f) => new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
  const look = (e, t, up = [0, 1, 0]) => { const z = v3.norm(v3.sub(e, t)), x = v3.norm(v3.cross(up, z)), y = v3.cross(z, x); const m = new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -v3.dot(x, e), -v3.dot(y, e), -v3.dot(z, e), 1]); m.x = x; m.y = y; m.z = z; return m; };
  function invert(m) { const a = Array.from(m), o = new Float32Array(16), r = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; for (let i = 0; i < 4; i++) { let p = i; for (let j = i + 1; j < 4; j++) if (abs(a[i * 4 + j]) > abs(a[i * 4 + p])) p = j; if (p !== i) for (let k = 0; k < 4; k++) { [a[k * 4 + i], a[k * 4 + p]] = [a[k * 4 + p], a[k * 4 + i]]; [r[k * 4 + i], r[k * 4 + p]] = [r[k * 4 + p], r[k * 4 + i]]; } const d = a[i * 4 + i]; for (let k = 0; k < 4; k++) { a[k * 4 + i] /= d; r[k * 4 + i] /= d; } for (let j = 0; j < 4; j++) if (j !== i) { const f = a[i * 4 + j]; for (let k = 0; k < 4; k++) { a[k * 4 + j] -= f * a[k * 4 + i]; r[k * 4 + j] -= f * r[k * 4 + i]; } } } o.set(r); return o; }

  // ------------------------------------------------------------------ the field, mirrored from LAYOUT in shaders.js
  const NC = 400, NR = 280, COUNT = NC * NR, DEPTH = 489.4;
  const rowD = r => 1.3 * r + .0016 * r * r, spc = d => lerp(.98, 1.52, d / DEPTH);
  function manAt(c, r, mix) { const a = (c + r) & 1, j = c >> 1, d = rowD(r + .5 * (c & 1)), s = spc(d); const xF = (c - 199.5) * s, xI = a ? 16 + (j + .5) * s * 1.04 : -16 - (199 - j + .5) * s * 1.04; return [lerp(xI, xF, mix), 0, -d]; }
  // The photographer's basket. The picture is only true from here.
  const BASKET = [0, 250, 300], TILT = 28.7 * PI / 180, UNIT = .2;
  const refView = look(BASKET, [0, 250 - sin(TILT), 300 - cos(TILT)]);
  const refVP = mul(new Float32Array([1 / UNIT, 0, 0, 0, 0, 1 / UNIT, 0, 0, 0, 0, -1, -1, 0, 0, 0, 0]), refView);

  // ------------------------------------------------------------------ static buffers
  const buf = (target, data, usage) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, usage || gl.STATIC_DRAW); return b; };
  const idCap = 6000, idBufs = [];
  function soldierVAO(m) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buf(gl.ARRAY_BUFFER, m.v);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
    const ids = buf(gl.ARRAY_BUFFER, new Float32Array(idCap), gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(3, 1); buf(gl.ELEMENT_ARRAY_BUFFER, m.i); gl.bindVertexArray(null);
    return { vao, ids, n: m.i.length, list: new Float32Array(idCap), k: 0 };
  }
  const HI = soldierVAO(Models.soldier(true)), LO = soldierVAO(Models.soldier(false));
  const idTex = () => { const t = tex(512, 220, gl.R32F, gl.RED, gl.FLOAT, gl.NEAREST); return { t, list: new Float32Array(512 * 220), k: 0 }; };
  const CARDS = idTex(), CAST = idTex(), PUFFS = idTex(), HAZE = idTex();
  for (let i = 0; i < 7000; i++) HAZE.list[HAZE.k++] = floor(Math.random() * COUNT);
  const treeData = Models.trees(2400), treeN = treeData.length / 5;
  const treeVAO = gl.createVertexArray(); gl.bindVertexArray(treeVAO); buf(gl.ARRAY_BUFFER, treeData); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(0, 1); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(1, 1);
  const pr = Models.props(), propVAO = gl.createVertexArray(); gl.bindVertexArray(propVAO); buf(gl.ARRAY_BUFFER, pr.v); [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); }); buf(gl.ELEMENT_ARRAY_BUFFER, pr.i); gl.bindVertexArray(null);

  // Blocks of one army, 8 men by 8 ranks: the unit of culling.
  const BLOCKS = [];
  for (let a = 0; a < 2; a++) for (let r = 0; r < NR; r += 8) for (let j = 0; j < 200; j += 8) { const ids = []; for (let y = r; y < min(r + 8, NR); y++) for (let q = j; q < min(j + 8, 200); q++) ids.push(y * NC + 2 * q + ((y + a) & 1)); BLOCKS.push({ a, r, j, r1: min(r + 7, NR - 1), j1: min(j + 7, 199), ids: new Float32Array(ids), c: [0, 0, 0], rad: 0 }); }
  BLOCKS.sort((p, q) => p.r - q.r);

  // ------------------------------------------------------------------ render targets
  const HF = gl.RGBA16F, HT = gl.HALF_FLOAT;
  const S = [0, 1].map(() => { const a = tex(NC, NR, HF, gl.RGBA, HT, gl.NEAREST), b = tex(NC, NR, HF, gl.RGBA, HT, gl.NEAREST); return { a, b, f: fbo([a, b]) }; }); let cur = 0;
  for (const s of S) { bind(s.f); gl.clearBufferfv(gl.COLOR, 0, [.36, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [0, 1, .5, 0]); }
  const PICW = 672, PICH = 296, picT = tex(PICW, PICH, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR), picF = fbo([picT]);
  const glowT = [0, 1].map(i => tex(200, 140, HF, gl.RGBA, HT, gl.LINEAR, i ? 1 : 7)), glowF = glowT.map(t => fbo([t]));
  const SHW = 2048, shT = (() => { const t = tex(SHW, SHW, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); return t; })(), shF = fbo([], shT); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);

  let W = 0, H = 0, RT = null, quality = { scale: 1, msaa: 4 };
  const CF = gl.R11F_G11F_B10F;
  function targets() {
    const cw = canvas.clientWidth || innerWidth, ch = canvas.clientHeight || innerHeight, dpr = min(devicePixelRatio || 1, 2);
    const s = min(1, sqrt(2.1e6 / (cw * ch * dpr * dpr))) * dpr * quality.scale; const w = max(320, floor(cw * s / 2) * 2), h = max(200, floor(ch * s / 2) * 2);
    if (RT && w === W && h === H && RT.msaa === quality.msaa) return;
    if (RT) { RT.tex.forEach(t => gl.deleteTexture(t)); RT.fb.forEach(f => gl.deleteFramebuffer(f)); RT.rb.forEach(r => gl.deleteRenderbuffer(r)); }
    W = canvas.width = w; H = canvas.height = h; const R = RT = { msaa: quality.msaa, tex: [], fb: [], rb: [] };
    const T = (...a) => { const t = tex(...a); R.tex.push(t); return t; }, F = (...a) => { const f = fbo(...a); R.fb.push(f); return f; };
    R.col = T(w, h, CF, 0, 0, gl.LINEAR); R.dep = T(w, h, gl.DEPTH_COMPONENT24, 0, 0, gl.NEAREST); R.main = F([R.col], R.dep); R.colF = F([R.col]);
    if (R.msaa) { const smp = min(R.msaa, gl.getParameter(gl.MAX_SAMPLES)); R.ms = gl.createFramebuffer(); R.fb.push(R.ms); gl.bindFramebuffer(gl.FRAMEBUFFER, R.ms); for (const [at, f] of [[gl.COLOR_ATTACHMENT0, CF], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) { const r = gl.createRenderbuffer(); R.rb.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); } if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { R.ms = null; R.msaa = 0; } }
    R.bloom = []; let bw = w >> 1, bh = h >> 1; for (let i = 0; i < 6 && bh > 6; i++, bw >>= 1, bh >>= 1) { const t = T(bw, bh, CF, 0, 0, gl.LINEAR); R.bloom.push({ t, f: F([t]) }); }
    R.half = [0, 1].map(() => { const t = T(w >> 1, h >> 1, HF, 0, 0, gl.LINEAR); return { t, f: F([t]) }; });
  }

  // ------------------------------------------------------------------ words on the field
  const textCanvas = document.createElement('canvas'); textCanvas.width = 1250; textCanvas.height = 550; const tx = textCanvas.getContext('2d', { willReadFrequently: true });
  const textT = tex(1250, 550, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); let textWords = 1;
  function setText(str) {
    const words = str.toUpperCase().replace(/[“”"]/g, '').trim().split(/\s+/); textWords = words.length;
    const BW = 865, BH = 450, face = 'Shrikhand, "Arial Black", Impact, serif'; let best = null;
    for (let lines = 1; lines <= min(5, words.length); lines++) {
      // split into `lines` rows of roughly equal length, breaking after a comma when there is one
      const total = words.join(' ').length, rows = []; let row = [], len = 0, left = lines;
      words.forEach((w, i) => { row.push([w, i]); len += w.length + 1; const rest = words.length - i - 1; if (left > 1 && rest >= left - 1 && (len >= total / lines * .92 || (/[,;:]$/.test(w) && len > total / lines * .6) || rest === left - 1)) { rows.push(row); row = []; len = 0; left--; } }); if (row.length) rows.push(row);
      tx.font = `100px ${face}`; const widest = max(...rows.map(r => tx.measureText(r.map(q => q[0]).join(' ')).width)); const size = min(BW / widest * 100, BH / (rows.length * .93)); if (!best || size > best.size * 1.12) best = { size, rows };
    }
    tx.globalCompositeOperation = 'source-over'; tx.fillStyle = '#000'; tx.fillRect(0, 0, 1250, 550); tx.font = `${best.size}px ${face}`; tx.textBaseline = 'alphabetic'; tx.lineJoin = 'round';
    const lh = best.size * .93, y0 = 275 - lh * best.rows.length / 2 + lh * .80;
    best.rows.forEach((r, k) => { const s = r.map(q => q[0]).join(' '); let x = 625 - tx.measureText(s).width / 2; for (const [w, i] of r) { tx.fillStyle = `rgb(255,0,${min(i + 1, 15) * 17})`; tx.fillText(w, x, y0 + lh * k); x += tx.measureText(w + ' ').width; } });
    gl.bindTexture(gl.TEXTURE_2D, textT); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }

  // ------------------------------------------------------------------ light through the day
  const deg = PI / 180, dir = (az, el) => [sin(az * deg) * cos(el * deg), sin(el * deg), -cos(az * deg) * cos(el * deg)];
  const LIGHT = { // tod: 0 dawn, 1 day, 2 sunset, 2.5 dusk, 3 night, 3.6 before dawn, 4 dawn
    keys: [0, 1, 2, 2.45, 3, 3.6, 4],
    zen: [[.10, .15, .36], [.13, .30, .64], [.11, .10, .33], [.030, .032, .12], [.0045, .008, .026], [.02, .03, .09], [.10, .15, .36]],
    hor: [[.60, .40, .46], [.60, .72, .86], [.86, .44, .36], [.24, .10, .20], [.014, .020, .050], [.12, .10, .18], [.60, .40, .46]],
    horSun: [[1.7, .78, .36], [.95, .90, .80], [2.4, .78, .26], [.95, .26, .20], [.016, .024, .055], [.35, .18, .18], [1.7, .78, .36]],
    sun: [[4.6, 2.35, 1.15], [3.9, 3.3, 2.55], [4.4, 1.75, .70], [0, 0, 0], [.055, .080, .150], [0, 0, 0], [4.6, 2.35, 1.15]],
    amb: [[.27, .30, .50], [.42, .51, .70], [.27, .25, .42], [.060, .055, .135], [.011, .017, .040], [.06, .06, .13], [.27, .30, .50]],
    fog: [[.0015], [.00030], [.0007], [.0008], [.0005], [.0012], [.0015]],
    exp: [[1.0], [.84], [1.0], [1.25], [1.45], [1.3], [1.0]],
    az: [[50], [140], [216], [232], [342], [346], [410]], el: [[8.5], [36], [11], [1.5], [24], [16], [8.5]]
  };
  function daylight(tod) {
    tod = ((tod % 4) + 4) % 4; const k = LIGHT.keys; let i = 0; while (i < k.length - 2 && tod >= k[i + 1]) i++; const t = smooth(k[i], k[i + 1], tod);
    const at = n => LIGHT[n][i].map((v, q) => lerp(v, LIGHT[n][i + 1][q], t));
    let az = at('az')[0], el = at('el')[0]; if (i === 3) { az = LIGHT.az[4][0]; el = LIGHT.el[4][0]; } if (i === 5) { az = LIGHT.az[6][0]; el = 5; }
    if (i === 5) el = lerp(2, 8.5, t);
    G.uSun = dir(az, el); G.uSun2 = G.uSun; G.uZen = at('zen'); G.uHor = at('hor'); G.uHorSun = at('horSun'); G.uSunCol = at('sun'); G.uAmb = at('amb'); G.uFog = at('fog')[0]; G.uExp = at('exp')[0]; G.uNightK = smooth(2.3, 2.9, tod) * (1 - smooth(3.3, 3.8, tod)); G.uMoon = dir(LIGHT.az[4][0], LIGHT.el[4][0]);
  }

  // ------------------------------------------------------------------ the story, in beats
  const BPM = Band.BPM, SPB = 60 / BPM;
  const ACT = { reach: 60, cross: 70, blue: 74, rise: 78, charge: 96, met: 112, ranks: 138, words: 148, boogie: 180, chorus: 48 };
  let started = false, beat = 0, clock = 0, ladder = Mishear.CLASSIC.ladder, freeOrder = null;

  // How many men the whisper has reached by a given beat: slow enough to overhear, then faster than anyone can check.
  const FRONT = (() => {
    const pace = b => b < 2 ? .5 : b < 8 ? .19 : b < 15 ? lerp(.19, .5, (b - 8) / 7) : b < 34 ? .5 * pow(24, (b - 15) / 19) : b < 46 ? 12 : b < 57 ? 12 * pow(.022, (b - 46) / 11) : .264;
    const T = [], dt = 1 / 16; let k = -1.3; for (let b = 0; b <= ACT.reach + 1; b += dt) { T.push(k); k += pace(b) * dt; }
    const i0 = 15 / dt, i1 = 57 / dt, end = T[ACT.reach / dt], want = 198.6, sc = (want - T[i0] - (end - T[i1])) / (T[i1] - T[i0]);
    const base = T[i0], fast = T[i1]; for (let i = 0; i < T.length; i++) if (i > i0) T[i] = i < i1 ? base + (T[i] - base) * sc : base + (fast - base) * sc + (T[i] - fast);
    const at = b => { const x = clamp(b / dt, 0, T.length - 1.001), i = floor(x); return lerp(T[i], T[i + 1], x - i); };
    return { at, pace: b => (at(b + .25) - at(b - .25)) * 2 };
  })();
  const blueFront = b => b < ACT.blue ? -4 : 205 * pow((b - ACT.blue) / 15, 2.1);
  const mixKeys = [[ACT.charge, 0], [ACT.met, .072], [ACT.met + 8, .15], [ACT.ranks, 1]];
  function mixAt(b) { if (b <= mixKeys[0][0]) return 0; const [a, m, n, e] = mixKeys; if (b < m[0]) { const t = (b - a[0]) / (m[0] - a[0]); return m[1] * t * t * (1.6 - .6 * t); } if (b < n[0]) return lerp(m[1], n[1], (b - m[0]) / (n[0] - m[0])); if (b >= e[0]) return 1; const t = (b - n[0]) / (e[0] - n[0]); return n[1] + (1 - n[1]) * t * t * (3 - 2 * t); }

  // scene numbers match scene() in the picture shader; 3 is the mouth, and the band sings when it is up
  const PLAY = [ // one entry per chorus once the dancing starts: [picture, time of day at its start, at its end]
    [2, 1.0, 1.25], [3, 1.25, 1.6], [4, 1.6, 2.1], [5, 2.55, 3.0], [6, 3.0, 3.05], [2, 3.05, 3.1], [4, 3.1, 3.2], [3, 3.2, 3.95], [5, 4.35, 5.0], [6, 5.0, 5.0]
  ];
  const play = ch => PLAY[ch < PLAY.length ? ch : (ch - PLAY.length) % PLAY.length];
  Band.scatAt = ch => play(ch)[0] === 3;
  const picture = { a: 0, b: 0, wipe: 1, at: 0 };
  function show(id, b) { if (picture.b === id) return; picture.a = picture.b; picture.b = id; picture.wipe = 0; picture.at = b; }

  function story() {
    const b = beat; let tod = 0, disp = 0, want = 0;
    G.uFront = [-9, -9]; G.uSpan = 1; G.uDance = 0; G.uPairs = 0;
    if (started && b < ACT.boogie) {
      const pace = FRONT.pace(b);
      G.uFront = [b < ACT.reach ? FRONT.at(b) : 198.6 + (b - ACT.reach) * .11 + (b > ACT.cross ? (b - ACT.cross) * 3 : 0), blueFront(b)];
      G.uSpan = b < ACT.reach ? max(1, pace * .95) : b < ACT.blue ? 1 : clamp((b - ACT.blue) * 1.8, 1.2, 14);
      tod = b < ACT.rise ? .12 * b / ACT.rise : lerp(.12, 1, smooth(ACT.rise, ACT.ranks, b)); disp = smooth(ACT.ranks - 1, ACT.ranks + 5, b);
      if (b > ACT.words - 1.5) want = 1; G.uDance = smooth(ACT.words + 8, ACT.boogie, b) * .22;
    }
    if (b >= ACT.boogie) {
      const f = b - ACT.boogie, ch = floor(f / ACT.chorus), u = (f % ACT.chorus) / ACT.chorus; const q = play(ch);
      want = q[0]; tod = lerp(q[1], q[2], u); disp = 1; G.uDance = lerp(.22, 1, smooth(0, 3, f));
      if (freeOrder && b > freeOrder.words && b < freeOrder.end) want = 1;
    }
    show(want, b); picture.wipe = min(1, (b - picture.at) / 2.2);
    daylight(tod); const t4 = ((tod % 4) + 4) % 4;
    G.uNight = smooth(2.5, 2.62, t4) * (1 - smooth(3.82, 3.92, t4)); G.uLamp = smooth(2.25, 2.7, t4) * (1 - smooth(3.7, 3.95, t4)); G.uDisp = disp;
    const m = mixAt(b); G.uMix = started ? m : 0; G.uMixV = started ? (mixAt(b + .1) - mixAt(b - .1)) / (.2 * SPB) : 0; G.uTramp = .75;
    // somebody left a football in no man's land, and somebody was always going to kick it
    { const t = max(0, (b - ACT.met + 1.2) * SPB); G.uBall = started && t < 3 ? [.35 - 4.5 * t, max(.17, .17 + 12.2 * t - 4.9 * t * t), -6 - 9 * t, -9 * t] : [0, -9, 0, 0]; if (!started || b < ACT.met) G.uBall = [.35, .17, -6, 0]; }
    // inside the picture
    const w0 = freeOrder && want === 1 ? freeOrder.words : ACT.words; G.uSceneT = (b - w0) / clamp(20 / textWords, .75, 3) + 1;
    const pb = floor((b - picture.at) / 8) % 6; const full = [0, .97, .93];
    let shot = full; if (want === 2) shot = [full, full, [0, .93, 2.0], full, [0, 1.42, 2.1], full][pb]; if (want === 6) shot = [full, [0, 1.30, 1.7], full, [0, .45, 1.8], full, full][pb]; if (want === 5) shot = [[0, .96, .93], [0, .96, .93], [0, 1.28, 1.4], [0, .96, .93], [0, .96, .93], [0, 1.22, 1.3]][pb]; G.uShot = shot;
    const mouth = Band.mouth(b); G.uOpen = want === 3 ? mouth.open : .35 + .3 * sin(b * PI * .5); G.uWide = mouth.wide;
  }

  // ------------------------------------------------------------------ camera
  const cam = { p: [0, 1.6, 5], t: [0, 1.4, 0], fov: 40, focus: 4, blur: 0 };
  const asp = () => W / H;
  const telephoto = () => { const need = 1.9 * UNIT; return max(24.6, 2 * Math.atan(need / asp()) / deg); };
  const mouse = { x: 0, y: 0, sx: 0, sy: 0, down: false, px: 0, py: 0, moved: 0, inside: false };
  const PACE = .98 * 1.04; const man0 = j => manAt(2 * j, 0, 0); // front rank, red
  const blend = (A, B, t) => { const la = log(max(A.p[1], .3)), lb = log(max(B.p[1], .3)); const p = v3.lerp(A.p, B.p, t); p[1] = exp(lerp(la, lb, t)); const da = v3.sub(A.t, A.p), db = v3.sub(B.t, B.p), La = hypot(...da), Lb = hypot(...db), d = v3.norm(v3.lerp(v3.norm(da), v3.norm(db), t)), L = lerp(La, Lb, t); return { p, t: [p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L], fov: lerp(A.fov, B.fov, t), focus: exp(lerp(log(A.focus), log(B.focus), t)), blur: lerp(A.blur, B.blur, t) }; };
  const basket = (fov, tilt = TILT, pan = 0) => { const s = clock; const p = [BASKET[0] + 1.2 * sin(s * .31), BASKET[1] + .8 * sin(s * .43), BASKET[2] + sin(s * .23)]; return { p, t: [p[0] + 400 * sin(pan) * cos(tilt), p[1] - 400 * sin(tilt), p[2] - 400 * cos(pan) * cos(tilt)], fov, focus: 500, blur: 0 }; };
  const ground = (x, z, yaw, dist, h, ty, fov) => ({ p: [x + sin(yaw) * dist, h, z + cos(yaw) * dist], t: [x, ty, z], fov, focus: dist, blur: .8 });

  // between the snow and the basket: rise first, then drift back (or arrive high and sink)
  const crane = (A, Z, t) => { const up = 1 - pow(1 - t, 2.2), off = pow(t, 1.8), d = v3.norm(v3.lerp(v3.norm(v3.sub(A.t, A.p)), v3.norm(v3.sub(Z.t, Z.p)), smooth(.04, .7, t))); const p = [lerp(A.p[0], Z.p[0], off), exp(lerp(log(A.p[1]), log(Z.p[1]), up)), lerp(A.p[2], Z.p[2], off)]; return { p, t: v3.add(p, d.map(q => q * 60)), fov: lerp(A.fov, Z.fov, off), focus: exp(lerp(log(A.focus), log(Z.focus), t)), blur: A.blur * (1 - smooth(0, .3, t)) }; };
  // middle of a red-and-blue pair near a point: columns 2k and 2k+1 stand side by side
  const pairAt = (x, z) => { const d = max(0, -z), r = clamp(Math.round((-1.3 + sqrt(1.69 + .0064 * d)) / .0032 - .25), 1, NR - 2), c = clamp(2 * Math.round((x / spc(d) + 199) / 2), 0, NC - 2); const a = manAt(c, r, 1), b = manAt(c + 1, r, 1); return [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2]; };
  function titleShot() { const m = man0(0), s = clock; const wide = clamp(asp() / 1.6, .5, 1); return { p: [m[0] - 1.05 + .10 * sin(s * .13), 1.42 + .04 * sin(s * .21), 3.35 + .12 * sin(s * .17)], t: [m[0] - .55 * wide + .02 * sin(s * .4), 1.50, -.4], fov: 34 / wide, focus: 3.5, blur: 1 }; }
  function whisperShot(b) {
    const K = FRONT.at(b), pace = FRONT.pace(b), sp = smooth(.6, 8, pace); const lead = .55; const m = man0(0)[0] + (K + lead) * PACE;
    const slow = { p: [m - 1.25, 1.47, 3.0], t: [m + .10, 1.42, -.3], fov: 36, focus: 3.2, blur: 1 }; const fast = { p: [m - 4.6, 2.35, 4.7], t: [m + 5.0, 1.25, -3.2], fov: 52, focus: 6.2, blur: .55 };
    return blend(slow, fast, sp);
  }
  function crossShot(b) { const a = { p: [-18.7, 1.62, 2.75], t: [-10.4, 1.36, -2.3], fov: 43, focus: 3.2, blur: 1 }; const c = { p: [13.9, 1.52, 2.4], t: [17.0, 1.42, -.5], fov: 37, focus: 3.6, blur: 1 }; const n = b < ACT.cross + .0 ? a : c; const d = (b - (b < ACT.cross ? ACT.reach : ACT.cross)) * .03; n.p = [n.p[0] + d, n.p[1], n.p[2]]; return n; }
  function film(b) {
    if (!started) return titleShot();
    if (b < 3) return blend(titleShot(), whisperShot(b), smooth(0, 3, b));
    if (b < ACT.reach) return blend(whisperShot(b), crossShot(b), smooth(ACT.reach - 5, ACT.reach, b));
    if (b < ACT.rise) return crossShot(b);
    if (b < ACT.charge - 2) { // up from the blue ranks to the basket: height first, then back
return crane(crossShot(ACT.rise), basket(telephoto() + 19, TILT - 9 * deg), smooth(0, 1, (b - ACT.rise) / (ACT.charge - 5 - ACT.rise)));
    }
    if (b < ACT.met + 8) { const t = (b - ACT.charge + 2) / (ACT.met + 10 - ACT.charge); const over = smooth(ACT.met - 5, ACT.met, b), h = lerp(.55, 2.45, over); return { p: [0, h, lerp(3.5, -3, t)], t: [0, lerp(11, -6.5, over), -60], fov: lerp(60, 52, t), focus: lerp(9, 14, over), blur: .2 }; } // lie in the snow, then stand up on tiptoe as they meet
    if (b < ACT.words) { const t = smooth(ACT.met + 8, ACT.words - 4, b); return basket(lerp(telephoto() + 17, telephoto() + .5, t), TILT - lerp(8, .0, t) * deg); }
    const fv = telephoto(); if (b < ACT.boogie) return basket(fv + .6 * smooth(ACT.words, ACT.boogie, b));
    const f = b - ACT.boogie, ch = floor(f / 48), u = f % 48, high = basket(fv + .4 * sin(f * .05) + (f % 4 < 1 ? -.12 * exp(-(f % 1) * 5) : 0));
    if (freeOrder && b < freeOrder.end) return high;
    if (ch % 2 === 0) { // look up, and take in the country
      const w = smooth(26, 32, u) * (1 - smooth(40, 46, u)); return blend(high, basket(fv + 19, TILT - 9.5 * deg, .10 * sin(u * .13)), w);
    }
    // down among them
const down = smooth(18, 28, u) * (1 - smooth(38, 48, u)), spot = pairAt(...SPOTS[(ch >> 1) % SPOTS.length]); if (down <= 0) return high;
    const g = ground(spot[0], spot[1], SPOTS[(ch >> 1) % SPOTS.length][2] + (u - 32) * .045, 3.75, 1.45, 1.12, 50); G.uFocus = [spot[0], spot[1], 55]; G.uPairs = smooth(.45, .9, down); return crane(g, high, 1 - down);
  }
  const SPOTS = [[14, -52, .45], [-60, -120, -.5], [40, -200, .25], [-10, -30, .8]]; // x, z, bearing

  // hands on: wheel goes down to a man, drag looks round
  const user = { on: 0, a: 0, aT: 0, g: [0, -120], gT: [0, -120], yaw: 0, yawT: 0, pit: 0, pitT: 0, last: -99 };
  function hand() {
    const a = user.a, high = basket(telephoto()); const gz = ground(user.g[0], user.g[1], user.yaw, 3.9, 1.5 + max(0, -user.pit) * 5, 1.12 + max(0, user.pit) * 1.6, 50);
    G.uFocus = [user.g[0], user.g[1], 55]; G.uPairs = G.uDance > .5 ? smooth(.55, .9, a) : 0; return crane(gz, high, 1 - a);
  }
  function placeCamera(dt) {
    mouse.sx += (mouse.x - mouse.sx) * min(1, dt * 3); mouse.sy += (mouse.y - mouse.sy) * min(1, dt * 3);
    const free = started && beat >= ACT.boogie; if (free && clock - user.last > 14 && user.on) { user.aT = 0; user.yawT = 0; user.pitT = 0; if (user.a < .02) user.on = 0; }
    const e = min(1, dt * 3.2); user.a += (user.aT - user.a) * e; user.yaw += (user.yawT - user.yaw) * e * 1.6; user.pit += (user.pitT - user.pit) * e * 1.6; user.g[0] += (user.gT[0] - user.g[0]) * e; user.g[1] += (user.gT[1] - user.g[1]) * e;
    user.w = clamp((user.w || 0) + dt * (user.on ? 1.4 : -.7));
    G.uFocus = [0, 0, 1]; const f = film(beat), pf = [G.uFocus, G.uPairs]; let c = f; if (user.w > 0) { const h = hand(); if (user.w < .5) { G.uFocus = pf[0]; G.uPairs = pf[1]; } c = blend(f, h, smooth(0, 1, user.w)); }
    // a little parallax from the pointer, only near the ground, where it does not break the picture
    const low = 1 - smooth(3, 30, c.p[1]); const d = v3.sub(c.t, c.p), L = hypot(...d); const rt = v3.norm(v3.cross(d, [0, 1, 0])); const k = low * min(L, 6) * .05; c.p = [c.p[0] + rt[0] * mouse.sx * k, max(.4, c.p[1] + mouse.sy * k * .5), c.p[2] + rt[2] * mouse.sx * k];
    // the ground shakes when they run
    const run = started ? smooth(ACT.charge + 4, ACT.met, beat) * (1 - smooth(ACT.met + 6, ACT.met + 9, beat)) : 0; if (run > 0) { const s = beat * PI; c.p[1] += .02 * run * abs(cos(s)) + .01 * run * sin(s * 7.3); c.p[0] += .012 * run * sin(s * 5.1); }
    if (started && c.p[1] < 14 && asp() < 1.1) c.fov = 2 * Math.atan(tan(c.fov * deg / 2) * min(1.6, pow(1.1 / asp(), .75))) / deg; // tall screens step back a little
    Object.assign(cam, c);
    const V = look(cam.p, cam.t), near = cam.p[1] > 40 ? 30 : lerp(.12, 6, smooth(3, 40, cam.p[1])), far = 9000; const Pm = persp(cam.fov * deg, asp(), near, far); const VP = mul(Pm, V);
    G.uVP = VP; G.uIVP = invert(VP); G.uEye = cam.p; G.uEye2 = cam.p; G.uRt = V.x; G.uUpv = V.y; G.uNF = [near, far]; G.uPx = H / (2 * tan(cam.fov * deg / 2)); cam.V = V; cam.VP = VP;
    G.uLens = [cam.focus, H * .0105 * cam.blur * (36 / cam.fov) * .5 * 2.2, H * .5 * .022]; G.dof = cam.blur > .08 && cam.p[1] < 12;
  }
  const project = p => { const m = cam.VP, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, w]; };
  function groundHit(nx, ny) { const m = G.uIVP, h = q => { const w = m[3] * nx + m[7] * ny + m[11] * q + m[15]; return [(m[0] * nx + m[4] * ny + m[8] * q + m[12]) / w, (m[1] * nx + m[5] * ny + m[9] * q + m[13]) / w, (m[2] * nx + m[6] * ny + m[10] * q + m[14]) / w]; }; const a = h(-1), b = h(1), d = v3.sub(b, a); if (d[1] >= 0) return null; const t = (1 - a[1]) / d[1]; return t < 0 ? null : [a[0] + d[0] * t, 0, a[2] + d[2] * t]; }

  // ------------------------------------------------------------------ who gets drawn, and how well
  const planes = new Float32Array(24);
  const makeWay = m => { if (!G.uPairs) return m; const x = m[0] - G.uFocus[0], z = m[2] - G.uFocus[1], r = hypot(x, z) || .001, k = (sqrt(r * r + 4.6 * 4.6 * smooth(.80, 1.02, r) * G.uPairs) - r) / r; return [m[0] + x * k, 0, m[2] + z * k]; };
  function muster() {
    const m = cam.VP, e = cam.p; for (let i = 0; i < 6; i++) { const r = i >> 1, s = i & 1 ? -1 : 1; let a = m[3] + s * m[r], b = m[7] + s * m[4 + r], c = m[11] + s * m[8 + r], d = m[15] + s * m[12 + r]; const l = hypot(a, b, c); planes.set([a / l, b / l, c / l, d / l], i * 4); }
    HI.k = LO.k = CARDS.k = CAST.k = PUFFS.k = 0; const mix = G.uMix; const hiR = 9 * quality.lod, loR = 42 * quality.lod, sc = shadowRegion();
    for (const B of BLOCKS) {
      const c0 = 2 * B.j + ((B.r + B.a) & 1), c1 = 2 * B.j1 + ((B.r1 + B.a) & 1), p = manAt(c0, B.r, mix), q = manAt(c1, B.r1, mix), x0 = p[0], x1 = q[0], qx = manAt(2 * B.j + ((B.r1 + B.a) & 1), B.r1, mix)[0], px = manAt(2 * B.j1 + ((B.r + B.a) & 1), B.r, mix)[0];
      const xa = min(x0, x1, qx, px), xb = max(x0, x1, qx, px), cx = (xa + xb) / 2, cz = (p[2] + q[2]) / 2, rad = hypot(xb - xa, q[2] - p[2]) / 2 + 1.6;
      const ds = hypot(cx - sc.c[0], cz - sc.c[2]); if (ds < sc.r + rad + sc.reach) { CAST.list.set(B.ids, CAST.k); CAST.k += B.ids.length; }
      let vis = true; for (let i = 0; i < 6 && vis; i++) if (planes[i * 4] * cx + planes[i * 4 + 1] * 1 + planes[i * 4 + 2] * cz + planes[i * 4 + 3] < -rad - .8 - (G.uPairs ? 5 : 0)) vis = false; if (!vis) continue;
      const dist = hypot(cx - e[0], 1 - e[1], cz - e[2]);
      if (dist - rad - (G.uPairs ? 5 : 0) > loR) { CARDS.list.set(B.ids, CARDS.k); CARDS.k += B.ids.length; continue; }
      for (const id of B.ids) { const M = makeWay(manAt(id % NC, floor(id / NC), mix)), d = hypot(M[0] - e[0], 1 - e[1], M[2] - e[2]); if (d < hiR && HI.k < idCap) HI.list[HI.k++] = id; else if (d < loR && LO.k < idCap) LO.list[LO.k++] = id; else CARDS.list[CARDS.k++] = id; if (d < 26) PUFFS.list[PUFFS.k++] = id; }
    }
    for (const M of [HI, LO]) if (M.k) { gl.bindBuffer(gl.ARRAY_BUFFER, M.ids); gl.bufferSubData(gl.ARRAY_BUFFER, 0, M.list, 0, M.k); }
    for (const T of [CARDS, CAST, PUFFS, HAZE]) if (T.k) { gl.bindTexture(gl.TEXTURE_2D, T.t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, Math.ceil(T.k / 512), gl.RED, gl.FLOAT, T.list); }
  }
  function shadowRegion() { const h = cam.p[1]; let r, c; if (h > 60) { r = 400; c = [0, 0, -245]; } else { const d = v3.sub(cam.t, cam.p), l = hypot(d[0], d[2]) || 1; r = clamp(16 + h * 9, 22, 330); c = [cam.p[0] + d[0] / l * r * .8, 0, cam.p[2] + d[2] / l * r * .8]; } const s = G.uSun; const L = { r, c, reach: min(40, 2 / max(s[1], .05)) }; return L; }

  function shadows() {
    const R = shadowRegion(), s = G.uSun; const e = v3.add(R.c, s.map(q => q * 600)); const V = look(e, R.c); const hy = max(R.r * s[1] + 2.4, R.r * .42); const VP = mul(ortho(R.r, hy, 600 - R.r * 1.05 - 40, 600 + R.r * 1.05 + 40), V); G.uShVP = VP; G.uShPx = [1 / SHW, 1 / SHW]; G.uSh = shT;
    bind(shF); gl.colorMask(false, false, false, false); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); if (G.uSunCol[0] + G.uSunCol[2] < .02) { gl.colorMask(true, true, true, true); return; }
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 2.5);
    // a card turned to the sun throws a good enough shadow; men close to the lens add their real limbs
    use(P.cardD, { uVP: VP, uEye2: e, uIds: CAST.t, uCard: 1 }); quads(CAST.k); if (HI.k) { use(P.meshD, { uVP: VP }); gl.bindVertexArray(LO.vao); gl.bindBuffer(gl.ARRAY_BUFFER, LO.ids); gl.bufferSubData(gl.ARRAY_BUFFER, 0, HI.list, 0, HI.k); gl.drawElementsInstanced(gl.TRIANGLES, LO.n, gl.UNSIGNED_SHORT, 0, HI.k); gl.bufferSubData(gl.ARRAY_BUFFER, 0, LO.list, 0, max(LO.k, 1)); }
    if (cam.p[1] < 14) { use(P.propD, { uVP: VP }); gl.bindVertexArray(propVAO); gl.drawElements(gl.TRIANGLES, pr.i.length, gl.UNSIGNED_INT, 0); }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true);
  }

  // ------------------------------------------------------------------ simulation step
  const pokes = []; const poke = (x, z, r, s) => { pokes.push([x, z, r, s, .12]); if (pokes.length > 6) pokes.shift(); };
  simulate.n = 0; // men take a tenth of a second to turn, so the picture is only redrawn every other frame
  function simulate(dt) {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    if (G.uDisp > 0 && (++simulate.n & 1 || dt > 1 / 45)) { bind(picF); use(P.pic, { uText: textT, uA: picture.a, uB: picture.b, uWipe: picture.wipe }); tri(); }
    const steps = clamp(Math.ceil(dt * 90), 1, 4), h = min(dt / steps, 1 / 60); G.uPic = picT; G.uRef = refVP;
    for (let i = 0; i < steps; i++) {
      const arr = new Float32Array(24); pokes.forEach((p, k) => arr.set([p[0], p[1], p[2], p[3]], k * 4)); const n = 1 - cur; bind(S[n].f); use(P.state, { uState: S[cur].a, uAux: S[cur].b, uDt: h, uPoke: arr }); tri(); cur = n;
      for (let k = pokes.length - 1; k >= 0; k--) if ((pokes[k][4] -= h) <= 0) pokes.splice(k, 1);
    }
    G.uState = S[cur].a; G.uAux = S[cur].b;
    if (G.uLamp > 0) { bind(glowF[0]); use(P.glow); tri(); for (let k = 0; k < 2; k++) { bind(glowF[1]); use(P.blur, { uT: glowT[0], uD: [1.1 / 200, 0] }); tri(); bind(glowF[0]); use(P.blur, { uT: glowT[1], uD: [0, 1.1 / 140] }); tri(); } gl.bindTexture(gl.TEXTURE_2D, glowT[0]); gl.generateMipmap(gl.TEXTURE_2D); }
    G.uGlow = glowT[0];
  }

  // ------------------------------------------------------------------ one frame
  function render() {
    muster(); shadows();
    const ms = RT.ms, F = ms || RT.main; bind(F, W, H); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT);
    G.uA2C = ms ? 1 : 0; G.uNear = cam.p[1];
    gl.depthFunc(gl.LEQUAL);
    if (HI.k + LO.k) { use(P.mesh); for (const M of [HI, LO]) if (M.k) { gl.bindVertexArray(M.vao); gl.drawElementsInstanced(gl.TRIANGLES, M.n, gl.UNSIGNED_SHORT, 0, M.k); } }
    if (ms) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (CARDS.k) { use(P.card, { uIds: CARDS.t, uCard: 1 + .62 * smooth(40, 220, cam.p[1]) }); quads(CARDS.k); }
    if (ms) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    use(P.prop); gl.bindVertexArray(propVAO); gl.drawElements(gl.TRIANGLES, pr.i.length, gl.UNSIGNED_INT, 0);
    use(P.tree, { uFlat: 0 }); gl.bindVertexArray(treeVAO); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, treeN);
    use(P.ground); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    use(P.sky); gl.bindVertexArray(emptyVAO); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    if (G.uSunCol[0] > .3) { gl.blendFunc(gl.DST_COLOR, gl.ZERO); use(P.tree, { uFlat: 1 }); gl.bindVertexArray(treeVAO); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, treeN); }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(emptyVAO); const lampAvg = G.uLampR.map((v, i) => (v + G.uLampB[i]) * .10 * G.uLamp);
    if (abs(G.uMixV) > .001) { const low = cam.p[1] < 12; use(P.puff, { uIds: (low ? PUFFS : HAZE).t, uKind: low ? 1 : 2, uLampAvg: lampAvg }); quads((low ? PUFFS : HAZE).k); if (low) { use(P.puff, { uIds: HAZE.t, uKind: 2, uLampAvg: lampAvg }); quads(HAZE.k); } }
    if (PUFFS.k) { use(P.puff, { uIds: PUFFS.t, uKind: 0, uLampAvg: lampAvg }); quads(PUFFS.k); }
    if (cam.p[1] < 30) { use(P.flake, { uFall: 1 }); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.POINTS, 0, 2600); }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    if (ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, RT.main); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | (G.dof ? gl.DEPTH_BUFFER_BIT : 0), gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }
    // bloom
    let src = RT.col; RT.bloom.forEach((b, i) => { bind(b.f); use(P.down, { uT: src, uPx: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); tri(); src = b.t; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = RT.bloom.length - 1; i > 0; i--) { const a = RT.bloom[i].t; bind(RT.bloom[i - 1].f); use(P.up, { uT: a, uPx: [1 / a.w, 1 / a.h], uK: .62 }); tri(); } gl.disable(gl.BLEND);
    if (G.dof) { bind(RT.half[0].f); use(P.coc, { uT: RT.col, uD: RT.dep }); tri(); bind(RT.half[1].f); use(P.bokeh, { uT: RT.half[0].t, uPx: [2 / W, 2 / H], uMax: G.uLens[2] }); tri(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); use(P.post, { uT: RT.col, uBloom: RT.bloom[0].t, uDof: RT.half[1].t, uDofOn: G.dof ? 1 : 0, uRes: [W, H], uBloomK: lerp(.07, .12, G.uNightK), uFade: fade, uFlash: 0 }); tri();
  }
  let fade = 0;

  // ------------------------------------------------------------------ speech
  const say = $('#say'), sayText = $('#say span'); let said = '', saidPrev = '';
  function speak(text, at, blue, opt = {}) {
    if (!text) { say.classList.remove('on'); said = ''; return; }
    if (text !== said) {
      const old = saidPrev.toLowerCase().split(/\s+/); sayText.textContent = '';
      text.split(/\s+/).forEach((w, i) => { const s = document.createElement('i'); s.textContent = w + ' '; if (saidPrev && !opt.plain && !old.includes(w.toLowerCase())) s.className = 'new'; sayText.append(s); }); said = saidPrev = text; say.classList.remove('pop'); void say.offsetWidth; say.classList.add('pop');
    }
    say.classList.toggle('blue', !!blue); say.classList.toggle('small', !!opt.small);
    const q = project(at), cw = canvas.clientWidth, ch = canvas.clientHeight; if (q[2] <= 0) { say.classList.remove('on'); return; }
    const w = say.offsetWidth, h = say.offsetHeight; let x = (q[0] * .5 + .5) * cw, y = (.5 - q[1] * .5) * ch; const left = clamp(x - w * (opt.side ?? .3), 14, max(14, cw - w - 14)), top = clamp(y - h - 26, 14, ch - h - 40); say.style.transform = `translate(${left.toFixed(1)}px,${top.toFixed(1)}px)`; say.style.setProperty('--tail', clamp(x - left, 34, max(34, w - 34)).toFixed(1) + 'px'); say.classList.add('on');
  }
  const headOf = (j, blue) => { const c = blue ? 2 * j + 1 : 2 * j; const m = manAt(c, 0, G.uMix); return [m[0], 1.98, m[2]]; };
  function speech() {
    const b = beat, L = ladder, n = L.length - 1; if (!started) return speak('');
    if (b < ACT.reach - .5) {
      if (b < 2.2) return speak('');
      const marks = [9.5, 17, 27, 41, 55]; let s = 0; for (let i = 0; i < marks.length; i++) if (b >= marks[i]) s = i + 1; s = min(s, n); if (b >= marks[marks.length - 1]) s = n;
      const K = FRONT.at(b), j = clamp(FRONT.pace(b) > 3 ? K : floor(K), 0, 199), m = man0(0); return speak(L[s], [m[0] + j * PACE, 1.98, 0], false, { side: .35 });
    }
    if (b < ACT.cross - .4) return speak(tailOf(L[n]) + '!', headOf(199, false), false, { side: .22, plain: true });
    if (b < ACT.blue - .9) return b < ACT.cross + .6 ? speak('') : speak(echo(L[n]) + '?', headOf(0, true), true, { side: .3, plain: true });
    if (b < ACT.rise + 1) return speak(echo(L[n]) + '!', headOf(0, true), true, { side: .3, plain: true });
    if (freeOrder && b < freeOrder.words - .5 && b >= freeOrder.start) { const f = freeOrder, t = (b - f.start) / (f.words - .5 - f.start), s = min(f.ladder.length - 1, floor(t * f.ladder.length)); const p = v3.lerp(f.from, f.to, t); if (b > f.next) { poke(p[0], p[2], 9, 330); f.next = b + .5; } return speak(f.ladder[s], [p[0], 2.4, p[2]], (s & 1) === 1, { small: true, side: .4 }); }
    speak('');
  }
  // the clause a man would shout, and the word his enemy would repeat
  const tailOf = s => { const p = s.split(/,\s*/); const t = p[p.length - 1].replace(/[.!?]+$/, ''); return t.charAt(0).toUpperCase() + t.slice(1); };
  const echo = s => { const w = tailOf(s).split(/\s+/); const t = w.slice(/^(a|an|the|my|your|our|his|her)$/i.test(w[w.length - 2] || '') ? -2 : -1).join(' '); return t.charAt(0).toUpperCase() + t.slice(1); };

  // ------------------------------------------------------------------ giving orders
  const form = $('#order'), input = $('#phrase'); const ui = document.body.classList;
  const clean = s => s.replace(/\s+/g, ' ').replace(/[<>]/g, '').trim().slice(0, 64);
  function begin(phrase) {
    ladder = Mishear.ladder(phrase || Mishear.CLASSIC.order, 5, floor(Math.random() * 1e6)); setText(ladder[ladder.length - 1]); saidPrev = ''; started = true; beat = 0; user.on = 0; ui.add('playing'); Band.start(() => beat); Band.sync(0);
  }
  function pass(phrase) { const L = Mishear.ladder(phrase, 5, floor(Math.random() * 1e6)); const s = Math.ceil(beat / 4) * 4, left = Math.random() < .5; saidPrev = ''; const z = -60 - Math.random() * 220; freeOrder = { ladder: L, start: s - 2, words: s + 16, end: s + 40, next: 0, from: [left ? -190 : 190, 0, z], to: [left ? 170 : -170, 0, -60 - Math.random() * 220] }; setText(L[L.length - 1]); user.aT = 0; user.yawT = 0; user.pitT = 0; user.on = 0; }
  form.addEventListener('submit', e => { e.preventDefault(); const p = clean(input.value); input.blur(); if (!started) { if (!p) input.value = Mishear.CLASSIC.order; begin(p); input.value = ''; input.placeholder = 'Whisper something else'; } else if (p && beat >= ACT.boogie) { pass(p); input.value = ''; } });
  $('#skip').addEventListener('click', () => jump(ACT.words - 2)); $('#sound').addEventListener('click', hush);
  function hush() { const m = Band.toggle(); $('#sound').textContent = m ? 'Sound off' : 'Sound on'; $('#sound').setAttribute('aria-pressed', String(!m)); }
  $('#again').addEventListener('click', () => { freeOrder = null; const L = Mishear.CLASSIC.order; begin(clean(input.value) || L); input.value = ''; });
  function jump(b) { beat = b; Band.sync(b); picture.wipe = 1; }

  // ------------------------------------------------------------------ hands
  const free = () => started && beat >= ACT.boogie;
  const ndc = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2]; };
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); mouse.down = true; mouse.px = e.clientX; mouse.py = e.clientY; mouse.moved = 0; mouse.btn = e.button; const h = groundHit(...ndc(e)); if (h && (cam.p[1] < 60 || user.a < .4)) { const near = cam.p[1] < 30; poke(h[0], h[2], near ? 1.8 : 11, near ? 90 : 420); Band.cheer(near ? .25 : .5); } touchCount.add(e.pointerId); });
  const touchCount = new Set();
  addEventListener('pointermove', e => { [mouse.x, mouse.y] = ndc(e); mouse.inside = true; if (!mouse.down) return; const dx = e.clientX - mouse.px, dy = e.clientY - mouse.py; mouse.px = e.clientX; mouse.py = e.clientY; mouse.moved += abs(dx) + abs(dy);
    if (free() && user.a > .35) { user.on = 1; user.last = clock; user.yawT -= dx * .005; user.pitT = clamp(user.pitT + dy * .004, -1, 1); }
    else { const h = groundHit(mouse.x, mouse.y); if (h && mouse.moved > 18) { mouse.moved = 0; const near = cam.p[1] < 30; poke(h[0], h[2], near ? 1.5 : 8, near ? 60 : 300); } } });
  addEventListener('pointerup', e => { mouse.down = false; touchCount.delete(e.pointerId); }); addEventListener('pointercancel', () => { mouse.down = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (!free()) return; const h = groundHit(...ndc(e)); if (!user.on) { user.a = user.aT = 0; } user.on = 1; user.last = clock; if (e.deltaY < 0 && h && user.a < .6) user.gT = pairAt(clamp(h[0], -190, 190), clamp(h[2], -440, -8)); user.aT = clamp(user.aT - e.deltaY * .0011); }, { passive: false });
  addEventListener('keydown', e => { if (e.target === input) { if (e.key === 'Escape') input.blur(); return; } const k = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (k && free() && user.a > .2) { e.preventDefault(); user.last = clock; const c = cos(user.yaw), s = sin(user.yaw); user.gT[0] = clamp(user.gT[0] + (k[0] * c + k[1] * s) * 3, -200, 200); user.gT[1] = clamp(user.gT[1] + (k[1] * c - k[0] * s) * 3, -470, -4); } if (e.key === 'm') $('#sound').click(); });
  // the controls bow out when nobody is touching anything
  let nap = 0; const wake = () => { ui.remove('idle'); clearTimeout(nap); nap = setTimeout(() => ui.add('idle'), 4500); }; for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(e, wake, { passive: true });

  // ------------------------------------------------------------------ the loop
  Object.assign(G, { uLampR: [2.6, .74, .20], uLampB: [.12, 1.02, 1.35], uTramp: 1 });
  const load = { avg: 16, n: 0, hold: 0 }; quality.lod = 1;
  function adapt(ms) { if (ms > 250) return; load.avg += (ms - load.avg) * .05; load.n++; if (load.n < 70) return; if (load.avg > 23) { if (quality.scale > .62) quality.scale = max(.6, quality.scale - .1); else if (quality.msaa > 2) quality.msaa = 2; else if (quality.lod > .6) quality.lod = .6; else return; load.n = 0; load.avg = 17; load.hold = 1; } }
  function advance(dt) {
    targets();
    clock += dt; if (started) { beat = Band.follow(beat + dt / SPB); }
    G.uClock = clock; G.uBeat = started ? beat : clock * .5; story(); placeCamera(dt); simulate(dt); render(); speech(); Band.listen(cam.p[1], G.uNightK); fade = min(1, fade + dt * .5);
    ui.toggle('free', free()); ui.toggle('film', started && !free()); if (freeOrder && beat > freeOrder.end) freeOrder = null;
  }
  let prev = 0; function tick(now) { requestAnimationFrame(tick); const ms = now - prev; prev = now; if (ms <= 0) return; adapt(ms); advance(min(ms / 1000, .05)); }
  document.addEventListener('visibilitychange', () => Band.pause(document.hidden));
  const ready = document.fonts ? Promise.all([document.fonts.load('80px Shrikhand'), document.fonts.load('italic 24px "Old Standard TT"')]) : Promise.resolve();
  ready.catch(() => { }).then(() => { setText(ladder[ladder.length - 1]);
    // finish every shader now, under the fade, not halfway through the charge
    for (const k in P) if (!P[k].ready) introspect(P[k]); targets(); story(); bind(picF); use(P.pic, { uText: textT, uA: 2, uB: 2, uWipe: 1 }); tri();
    if (/[?&]mute/.test(location.search)) hush(); if (DEBUG) { window.piece = { gl, G, P, S, cam, user, quality, picture, ACT, poke, begin, jump, pass, setText, RT: () => RT, advance, story, state: () => ({ beat, clock, hi: HI.k, lo: LO.k, cards: CARDS.k, W, H, avg: load.avg }), set(o) { if ('beat' in o) { started = true; beat = o.beat; ui.add('playing'); } if ('clock' in o) clock = o.clock; fade = 1; }, run(n, dt = 1 / 30) { for (let i = 0; i < n; i++) advance(dt); } }; ui.add('debug'); } if (!/[?&]still/.test(location.search)) requestAnimationFrame(t => { prev = t; if (DEBUG) window.piece.first = performance.now(); tick(t); }); });
})();
