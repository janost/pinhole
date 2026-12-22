// WebGL2 renderer. EV.Renderer(canvas) builds and bakes everything, then draws one state object per frame.
(() => {
  const { M, V } = EV;

  EV.Renderer = function (canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('no-webgl2');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no-hdr');
    gl.getExtension('EXT_float_blend'); gl.getExtension('OES_texture_float_linear');
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const R = { gl, scale: 1, W: 0, H: 0, rW: 0, rH: 0, msaa: Math.min(4, gl.getParameter(gl.MAX_SAMPLES)) };

    // ---- programs ----
    const compile = (name, vs, fs) => {
      const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); return h; });
      gl.linkProgram(p);
      return { name, p, sh, u: null };
    };
    const finish = P => {
      if (!gl.getProgramParameter(P.p, gl.LINK_STATUS)) { const log = P.sh.map(h => gl.getShaderInfoLog(h)).join('\n') + gl.getProgramInfoLog(P.p); throw new Error('shader ' + P.name + ': ' + log); }
      P.u = {}; let unit = 0; gl.useProgram(P.p);
      for (let i = 0, n = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS); i < n; i++) {
        const a = gl.getActiveUniform(P.p, i), k = a.name.replace('[0]', ''), l = gl.getUniformLocation(P.p, a.name), smp = a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_2D_SHADOW;
        P.u[k] = { l, t: a.type, unit: smp ? unit : -1 }; if (smp) gl.uniform1i(l, unit++);
      }
    };
    const S = EV.SHADERS, P = {};
    const LIST = [['noise', S.full, S.noise], ['pano', S.full, S.pano], ['depth', S.depthV, S.depthF], ['bake', S.bakeV, S.bakeF], ['obj', S.objV, S.objF], ['ground', S.groundV, S.groundF], ['cliff', S.cliffV, S.cliffF], ['sky', S.skyV, S.skyF], ['fish', S.fishV, S.fishF], ['gull', S.gullV, S.gullF], ['part', S.partV, S.partF], ['vol', S.full, S.vol], ['volBlur', S.full, S.volBlur], ['ssao', S.full, S.ssao], ['ssaoBlur', S.full, S.ssaoBlur], ['comp', S.full, S.comp], ['down', S.full, S.down], ['up', S.full, S.up], ['tone', S.full, S.tone], ['fxaa', S.full, S.fxaa], ['trail', S.trailV, S.trailF]];
    for (const [n, v, f] of LIST) P[n] = compile(n, v, f);
    R.ready = () => { const x = gl.getExtension('KHR_parallel_shader_compile'); return !x || Object.values(P).every(p => gl.getProgramParameter(p.p, x.COMPLETION_STATUS_KHR)); };

    let cur = null;
    const use = (p, ...sets) => { cur = p; gl.useProgram(p.p); for (const s of sets) set(s); };
    const set = o => {
      for (const k in o) {
        const u = cur.u[k]; if (!u) continue; const v = o[k];
        switch (u.t) {
          case gl.FLOAT: gl.uniform1f(u.l, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(u.l, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(u.l, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(u.l, v); break;
          case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.l, false, v); break;
          default: gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v);
        }
      }
    };

    // ---- textures and targets ----
    const FMT = { r11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT], f16: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], u8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], d24: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT] };
    const tex = (w, h, f, { mip = false, wrap = gl.CLAMP_TO_EDGE, filter = gl.LINEAR, wrapT = wrap } = {}) => {
      const t = gl.createTexture(), F = FMT[f]; gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, F[0], w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
      return { tex: t, w, h, f };
    };
    const fbo = (cols, depth) => {
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      cols.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.tex, 0));
      if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.tex, 0);
      if (!cols.length) { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); } else gl.drawBuffers(cols.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
      return f;
    };
    const mips = t => { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); };
    const to = (f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); };
    const empty = gl.createVertexArray();
    const tri = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const fromCanvas = (c, wrap) => {
      const t = tex(c.width, c.height, 'u8', { mip: true, wrap }); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
    };

    const shadowDepth = () => { const t = tex(R.shadowSize, R.shadowSize, 'd24'); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); return t; };
    R.shadowSize = 2048;

    // ---- meshes ----
    const mesh = {};
    const upload = (name, d, stride = 24, extra) => {
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, d.verts, gl.STATIC_DRAW);
      if (stride === 24) { gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 24, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16); }
      else { gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0); }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.index, gl.STATIC_DRAW);
      if (extra) extra(); else gl.vertexAttrib2f(3, 0.6, 0.35);
      gl.bindVertexArray(null);
      return mesh[name] = { vao, n: d.index.length, count: d.count, verts: d.verts };
    };
    const draw = m => { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); };

    // Sky visibility per vertex: depth-render the mesh from many directions, test every vertex against each one.
    const bake = (m, dirs) => {
      const f = new Float32Array(m.verts); let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let i = 0; i < m.count; i++) for (let c = 0; c < 3; c++) { const v = f[i * 6 + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
      const c = V.mul(V.add(lo, hi), 0.5), r = V.dist(lo, hi) / 2 + 0.5, sz = 2048, w = 1024, h = Math.ceil(m.count / w);
      const dt = tex(sz, sz, 'd24'); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      const df = fbo([], dt), acc = tex(w, h, 'f16', { filter: gl.NEAREST }), af = fbo([acc]); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      for (let i = 0; i < dirs; i++) {
        const y = 1 - 2 * (i + 0.5) / dirs, a = i * 2.39996323, q = Math.sqrt(1 - y * y), d = [Math.cos(a) * q, y, Math.sin(a) * q];
        const mvp = M.mul(M.ortho(-r, r, -r, r, 0, 2 * r), M.rigidInv(M.camera(V.mad(c, d, r), c, Math.abs(y) > 0.98 ? [0, 0, 1] : [0, 1, 0])));
        to(df, sz, sz); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT); use(P.depth, { uMVP: mvp }); draw(m);
        to(af, w, h); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use(P.bake, { uMVP: mvp, uDir: d, uRes: [w, h], uD: dt }); gl.bindVertexArray(m.vao); gl.drawArrays(gl.POINTS, 0, m.count);
      }
      gl.disable(gl.BLEND);
      const px = new Float32Array(w * h * 4), out = new Uint8Array(m.count * 2); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, px);
      for (let i = 0; i < m.count; i++) { const s = Math.max(1e-4, px[i * 4 + 2]); out[i * 2] = Math.min(255, 255 * px[i * 4] / s); out[i * 2 + 1] = Math.min(255, 255 * px[i * 4 + 1] / s); }
      const b = gl.createBuffer(); gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, out, gl.STATIC_DRAW); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.UNSIGNED_BYTE, true, 0, 0); gl.bindVertexArray(null);
      for (const t of [dt, acc]) gl.deleteTexture(t.tex); gl.deleteFramebuffer(df); gl.deleteFramebuffer(af);
    };

    // Instanced streams.
    const stream = (loc, size, cap) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, cap * size * 4, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(loc, 1); return b; };
    const feed = (b, a, n) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a, 0, n); };
    const inst = {};
    const G = {}; // targets and textures

    R.steps = [
      ['Mixing the lime', () => {
        for (const n of ['noise', 'depth', 'bake', 'trail']) finish(P[n]);
        G.noise = tex(1024, 1024, 'u8', { mip: true, wrap: gl.REPEAT }); const f = fbo([G.noise]); to(f, 1024, 1024); gl.disable(gl.DEPTH_TEST); use(P.noise, { uRes: [1024, 1024] }); tri(); gl.deleteFramebuffer(f); mips(G.noise);
        if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        G.trail = tex(2048, 2048, 'r8', { mip: true }); G.trailF = fbo([G.trail]); to(G.trailF, 2048, 2048); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); mips(G.trail);
        G.sh = shadowDepth(); G.shF = fbo([], G.sh);
        for (const k of ['A', 'B']) { G['pano' + k] = tex(4096, 768, 'r11', { mip: true, wrap: gl.REPEAT, wrapT: gl.CLAMP_TO_EDGE }); G['panoF' + k] = fbo([G['pano' + k]]); }
      }],
      ['Leading the glass', () => { G.glass = fromCanvas(EV.paintWindows(), gl.CLAMP_TO_EDGE); }],
      ['Truing the rose', () => { G.rose = fromCanvas(EV.paintRose(), gl.CLAMP_TO_EDGE); }],
      ['Raising the nave', () => { upload('body', EV.buildBody(true).pack()); }],
      ['Raising the nave', () => {
        upload('bodyLo', EV.buildBody(false).pack()); upload('rose', EV.buildRose(true).pack()); upload('roseLo', EV.buildRose(false).pack()); upload('arm', EV.buildArm(true).pack()); upload('armLo', EV.buildArm(false).pack());
        upload('pier', EV.buildPier(true).pack()); upload('pierLo', EV.buildPier(false).pack()); upload('bell', EV.buildBell().pack()); upload('door', EV.buildDoor().pack());
        upload('verger', EV.buildVerger().pack()); upload('crutch', EV.buildCrutch().pack()); upload('lantern', EV.buildLantern().pack());
        upload('cliffs', EV.buildCliffs()); upload('ground', EV.buildGround(), 8);
        upload('fish', EV.buildFish(), 24, () => { inst.fishP = stream(4, 4, EV.NFISH); inst.fishD = stream(5, 4, EV.NFISH); inst.fishM = stream(6, 2, EV.NFISH); });
        upload('gull', EV.buildGull(), 24, () => { inst.gullP = stream(4, 4, EV.NGULL); inst.gullD = stream(5, 4, EV.NGULL); });
        const v = gl.createVertexArray(); gl.bindVertexArray(v); inst.pP = stream(4, 4, EV.NPART); inst.pC = stream(5, 4, EV.NPART); inst.pK = stream(6, 2, EV.NPART); gl.bindVertexArray(null); mesh.part = { vao: v };
      }],
      ['Letting the light in', () => { bake(mesh.body, 48); }],
      ['Letting the light in', () => { bake(mesh.bodyLo, 40); for (const k of ['rose', 'roseLo', 'arm', 'armLo', 'pier', 'pierLo', 'bell', 'verger']) bake(mesh[k], 32); for (const k in mesh) delete mesh[k].verts; }],
      ['Checking the tides', () => { for (const n of ['pano', 'obj', 'ground', 'cliff', 'sky', 'fish']) finish(P[n]); }],
      ['Checking the tides', () => { for (const n of ['gull', 'part', 'vol', 'volBlur', 'ssao', 'ssaoBlur', 'comp', 'down', 'up', 'tone', 'fxaa']) finish(P[n]); }],
    ];

    // ---- resize ----
    const freeT = k => { for (const n of k) if (G[n]) { const g = G[n]; g.tex ? gl.deleteTexture(g.tex) : g instanceof WebGLFramebuffer ? gl.deleteFramebuffer(g) : gl.deleteRenderbuffer(g); G[n] = null; } };
    R.resize = (W, H, scale) => {
      const rW = Math.max(320, Math.round(W * scale / 4) * 4), rH = Math.max(180, Math.round(H * scale / 4) * 4);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      if (R.W === W && R.H === H && R.rW === rW && R.rH === rH) return;
      Object.assign(R, { W, H, rW, rH });
      freeT(['msC', 'msD', 'msF', 'sc', 'dp', 'scF', 'hdr', 'hdrF', 'refl', 'reflF', 'reflD', 'v1', 'v2', 'vF', 'w1', 'w2', 'wF', 'ao', 'aoF', 'ao2', 'ao2F', 'ldr', 'ldrF']);
      (G.bl || []).forEach(b => { gl.deleteTexture(b.t.tex); gl.deleteFramebuffer(b.f); gl.deleteTexture(b.u.tex); gl.deleteFramebuffer(b.g); });
      G.msC = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, G.msC); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, R.msaa, gl.R11F_G11F_B10F, rW, rH);
      G.msD = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, G.msD); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, R.msaa, gl.DEPTH_COMPONENT24, rW, rH);
      G.msF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, G.msF); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, G.msC); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, G.msD);
      G.sc = tex(rW, rH, 'r11'); G.dp = tex(rW, rH, 'd24', { filter: gl.NEAREST }); G.scF = fbo([G.sc], G.dp);
      G.hdr = tex(rW, rH, 'r11'); G.hdrF = fbo([G.hdr]);
      const a = rW >> 1, b = rH >> 1; G.refl = tex(a, b, 'f16', { mip: true }); G.reflD = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, G.reflD); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, a, b); G.reflF = fbo([G.refl]); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, G.reflD);
      const vw = Math.round(rW / 3), vh = Math.round(rH / 3); for (const [x, y, f] of [['v1', 'v2', 'vF'], ['w1', 'w2', 'wF']]) { G[x] = tex(vw, vh, 'f16'); G[y] = tex(vw, vh, 'f16'); G[f] = fbo([G[x], G[y]]); }
      for (const [x, f] of [['ao', 'aoF'], ['ao2', 'ao2F']]) { G[x] = tex(a, b, 'f16'); G[f] = fbo([G[x]]); }
      G.ldr = tex(W, H, 'u8'); G.ldrF = fbo([G.ldr]);
      G.bl = []; let bw = a, bh = b; for (let i = 0; i < 6; i++) { const t = tex(bw, bh, 'r11'), u = tex(bw, bh, 'r11'); G.bl.push({ t, u, f: fbo([t]), g: fbo([u]), w: bw, h: bh }); bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); }
    };

    // ---- sky panorama: drawn a slice at a time, then cross-faded ----
    let slice = 0, back = 'B', front = 'A', fade = 1, primed = false; const SL = 40;
    const panoU = st => ({ uRes: [4096, 768], uTime: st.time, uCloudL: st.sky.cloudL, uCloudD: st.sky.cloudD, uCloud: st.sky.cloud, uNoise: G.noise, uSun: st.sun, uSunCol: st.sky.sunC, uZen: st.sky.zen, uMid: st.sky.mid, uHorS: st.sky.horS, uHorA: st.sky.horA });
    const paintSky = st => {
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      if (!primed) { for (const k of ['A', 'B']) { to(G['panoF' + k], 4096, 768); use(P.pano, panoU(st)); tri(); mips(G['pano' + k]); } primed = true; slice = 0; fade = 1; return; }
      if (fade < 1) { fade = Math.min(1, fade + 1 / 26); return; }
      to(G['panoF' + back], 4096, 768); gl.enable(gl.SCISSOR_TEST); gl.scissor(slice * 4096 / SL | 0, 0, Math.ceil(4096 / SL) + 1, 768); use(P.pano, R.sliceU = slice ? R.sliceU : panoU(st)); tri(); gl.disable(gl.SCISSOR_TEST);
      if (++slice === SL) { slice = 0; mips(G['pano' + back]); [front, back] = [back, front]; fade = 0; }
    };

    R.newSky = () => { primed = false; };

    // Stamp prints and scars into the sand. q = [x, z, half width, half length, angle, depth, softness].
    R.stamp = list => {
      if (!list.length) return; to(G.trailF, 2048, 2048); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(empty);
      for (const q of list) { use(P.trail, { uA: q.slice(0, 4), uB: [q[4], q[5], q[6] || 0.4, q[7] || 0] }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); mips(G.trail);
    };
    R.clearTrail = () => { to(G.trailF, 2048, 2048); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); mips(G.trail); };

    // ---- frame ----
    let frameNo = 0;
    R.frame = st => {
      frameNo++;
      const { rW, rH, W, H } = R, cam = st.cam;
      if (st.stamps.length) { R.stamp(st.stamps); st.stamps.length = 0; }
      paintSky(st);
      const proj = M.persp(cam.fov, rW / rH, 0.25, 4200), camM = cam.m, view = M.rigidInv(camM), vp = M.mul(proj, view), eye = [camM[12], camM[13], camM[14]];
      const inv4 = invVP(cam.fov, rW / rH, 0.25, 4200, camM);
      const under = eye[1] < 0, pk = front === 'A' ? 1 - fade : fade, pa = { uPanoA: G.panoA, uPanoB: G.panoB, uPanoK: 0 };
      // fade: 0 shows the old panorama, 1 the new front one.
      pa.uPanoK = front === 'B' ? fade : 1 - fade;
      const tan = [Math.tan(cam.fov / 2) * rW / rH, Math.tan(cam.fov / 2)];

      // Sun shadow.
      const sunUp = st.sun[1] > 0.004 && st.shadow !== false; let shM = M.ident();
      const c = M.pt(st.body, [0, 22, -2]), rad = 88;
      if (sunUp) {
        const L = M.camera(V.mad(c, st.sun, 260), c); shM = M.mul(M.ortho(-rad, rad, -62, 62, 20, 560), M.rigidInv(L));
        const s = R.shadowSize; to(G.shF, s, s); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
        use(P.depth, { uMVP: M.mul(shM, st.body) }); draw(mesh.bodyLo);
        for (const q of st.parts) { if (!q.shadow) continue; set({ uMVP: M.mul(shM, q.m) }); draw(mesh[q.mesh + 'Lo'] || mesh[q.mesh]); }
        gl.disable(gl.POLYGON_OFFSET_FILL);
      }
      const base = { uTime: st.time, uCam: eye, uSun: st.sun, uSunCol: st.sky.sunC, uZen: st.sky.zen, uMid: st.sky.mid, uHorS: st.sky.horS, uHorA: st.sky.horA, uGnd: st.sky.gnd, uWaterC: st.sky.water, uNoise: G.noise, ...pa, uGlassT: G.glass, uRoseT: G.rose, uLit: st.lit, uRoseL: st.roseL, uRoseA: st.roseA, uInvBody: st.invBody, uBody: st.body, uShadow: G.sh, uShadowM: shM, uShadowOn: sunUp ? 1 : 0, uLantern: st.lantern, uLampCol: st.lampCol, uWet: st.wet, uClear: st.clear, uWetCam: under ? 1 : 0, uShaft: st.shaft };

      const objects = (u, lo) => {
        use(P.obj, u, { uModel: st.body, uPart: 0, uSway: 0 }); draw(lo ? mesh.bodyLo : mesh.body);
        for (const q of st.parts) { if (lo && q.skipLo) continue; set({ uModel: q.m, uPart: q.part, uSway: q.sway || 0 }); draw((lo && mesh[q.mesh + 'Lo']) || mesh[q.mesh]); }
      };

      // Mirror image for the wet sand and the sea.
      const reflOn = !under && eye[1] < 90;
      if (reflOn) {
        const y0 = st.mirrorY, mir = M.mul(M.trans(0, 2 * y0, 0), M.scale(1, -1, 1)), rvp = M.mul(vp, mir);
        to(G.reflF, rW >> 1, rH >> 1); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const u = { ...base, uVP: rvp, uCam: [eye[0], 2 * y0 - eye[1], eye[2]], uClip: [0, 1, 0, -y0 + 0.02], uFogIn: 1 };
        objects(u, true); use(P.cliff, u); draw(mesh.cliffs);
        mips(G.refl);
      }

      // Main pass.
      to(G.msF, rW, rH); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const u = { ...base, uVP: vp, uClip: [0, 0, 0, 1], uFogIn: 0 };
      objects(u, false);
      if (st.nFish) { const m = mesh.fish; gl.bindVertexArray(m.vao); feed(inst.fishP, st.fishP, st.nFish * 4); feed(inst.fishD, st.fishD, st.nFish * 4); feed(inst.fishM, st.fishM, st.nFish * 2); use(P.fish, u); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, st.nFish); }
      if (st.nGull && !under) { const m = mesh.gull; gl.bindVertexArray(m.vao); feed(inst.gullP, st.gullP, st.nGull * 4); feed(inst.gullD, st.gullD, st.nGull * 4); use(P.gull, u); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, st.nGull); }
      use(P.ground, u, { uRefl: G.refl, uTrail: G.trail, uRes: [rW, rH], uReflOn: reflOn ? 1 : 0 }); draw(mesh.ground);
      if (!under) { use(P.cliff, u); draw(mesh.cliffs); }
      gl.depthFunc(gl.LEQUAL); use(P.sky, base, { uInvVP: inv4, uDisc: st.sky.disc }); tri();

      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, G.msF); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, G.scF);
      gl.blitFramebuffer(0, 0, rW, rH, 0, 0, rW, rH, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, rW, rH, 0, 0, rW, rH, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      gl.disable(gl.DEPTH_TEST);
      const uProj = [0, 0, proj[10], proj[14]];

      to(G.aoF, rW >> 1, rH >> 1); use(P.ssao, { uDepth: G.dp, uRes: [rW >> 1, rH >> 1], uProj, uTan: tan }); tri();
      to(G.ao2F, rW >> 1, rH >> 1); use(P.ssaoBlur, { uA: G.ao }); tri();

      const vw = G.v1.w, vh = G.v1.h;
      to(G.vF, vw, vh); use(P.vol, base, { uDepth: G.dp, uRes: [vw, vh], uInvVP: inv4, uHaze: st.haze, uGlow: st.glow, uFrame: frameNo }); tri();
      to(G.wF, vw, vh); use(P.volBlur, { uA: G.v1, uB: G.v2, uDirPx: [1, 0] }); tri();
      to(G.vF, vw, vh); use(P.volBlur, { uA: G.w1, uB: G.w2, uDirPx: [0, 1] }); tri();

      to(G.hdrF, rW, rH); use(P.comp, base, { uScene: G.sc, uDepth: G.dp, uV2: G.v2, uRefl: G.refl, uAO: G.ao2, uRes: [rW, rH], uInvVP: inv4, uVP: vp, uFog: st.fog, uReflOn: reflOn ? 1 : 0, uChop: st.chop, uSwell: st.swell, uFeet: st.feet }); tri();

      if (st.nPart) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(mesh.part.vao); feed(inst.pP, st.partP, st.nPart * 4); feed(inst.pC, st.partC, st.nPart * 4); feed(inst.pK, st.partK, st.nPart * 2);
        use(P.part, base, { uVP: vp, uRight: [camM[0], camM[1], camM[2]], uUp: [camM[4], camM[5], camM[6]], uDepth: G.dp, uRes: [rW, rH], uProj, uUnder: under ? 1 : 0 }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, st.nPart); gl.disable(gl.BLEND);
      }

      // Bloom.
      let src = G.hdr, sw = rW, sh = rH; const B = G.bl;
      B.forEach((b, i) => { to(b.f, b.w, b.h); use(P.down, { uA: src, uPx: [1 / sw, 1 / sh], uRes: [b.w, b.h], uKnee: i ? [0, 0] : [st.knee, 40] }); tri(); src = b.t; sw = b.w; sh = b.h; });
      let acc = B[5].t;
      for (let i = 4; i >= 0; i--) { const b = B[i]; to(b.g, b.w, b.h); use(P.up, { uA: acc, uPx: [1 / (b.w >> 1), 1 / (b.h >> 1)], uRes: [b.w, b.h], uGain: 0.82 }); tri(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use(P.up, { uA: b.t, uPx: [1 / b.w, 1 / b.h], uRes: [b.w, b.h], uGain: 0.5 }); tri(); gl.disable(gl.BLEND); acc = b.u; }

      to(G.ldrF, W, H); use(P.tone, { uA: G.hdr, uBloom: acc, uV1: G.v1, uRes: [rW, rH], uOut: [W, H], uExp: st.exposure, uTime: st.time, uSat: st.sat, uVig: 0.55, uBar: st.bar, uFade: st.fade, uTint: st.tint, uDepth: G.dp, uProj: [st.haze[3], 0, proj[10], proj[14]], uTan: tan }); tri();
      to(null, W, H); use(P.fxaa, { uA: G.ldr, uOut: [W, H] }); tri();
    };

    // Inverse view-projection, built directly rather than by general inversion.
    function invVP(fov, asp, n, f, camM) {
      const t = Math.tan(fov / 2), a = (f + n) / (n - f), b = 2 * f * n / (n - f);
      return M.mul(camM, new Float32Array([t * asp, 0, 0, 0, 0, t, 0, 0, 0, 0, 0, 1 / b, 0, 0, -1, a / b]));
    }
    R.G = G;
    return R;
  };

  EV.SHADERS.trailV = `#version 300 es
uniform vec4 uA,uB; out vec2 vQ; void main(){ vec2 q=vec2((gl_VertexID&1)*2-1,(gl_VertexID>>1)*2-1)*1.0; vec2 s=uA.zw+vec2(1.6); vQ=q*s; float c=cos(uB.x),k=sin(uB.x); vec2 r=vec2(c*vQ.x+k*vQ.y,-k*vQ.x+c*vQ.y); gl_Position=vec4((uA.xy+r+vec2(210.,215.))/420.*2.-1.,0.,1.); }`;
  EV.SHADERS.trailF = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform vec4 uA,uB; void main(){ vec2 d=abs(vQ)-uA.zw; float s=length(max(d,0.))+min(max(d.x,d.y),0.); o=vec4(uB.y*smoothstep(uB.z,-uB.z,s)); }`;
})();
