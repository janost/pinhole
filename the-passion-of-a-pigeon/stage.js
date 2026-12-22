// Turns a scene description into a finished frame: shadow map, multisampled colour, focus, bloom, print.
'use strict';

const SHADOW = 2048;

class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const g = this.gpu = new GPU(canvas), gl = g.gl;
    this.bird = new Bird(g);
    const P = (n, v, f) => this[n] = g.program(n, v, f);
    P('pFeather', G.featherV(false), G.featherF); P('pFeatherS', G.featherV(true), G.featherShadowF);
    P('pSkin', G.skinV, G.skinF); P('pSkinS', G.skinV, G.nullF);
    P('pMesh', G.meshV, G.meshF); P('pMeshS', G.meshV, G.nullF); P('pWall', G.meshV, G.wallF);
    P('pEye', G.eyeV, G.eyeF); P('pDrop', G.dropV, G.dropF);
    P('pCity', G.triV, G.cityF); P('pFlake', G.flakeV, G.flakeF);
    P('pSky', G.triV, G.skyF); P('pCloud', G.triV, G.cloudF); P('pOver', G.triV, G.overF); P('pField', G.fieldV, G.fieldF); P('pFlock', G.flockV, G.flockF); P('pTunnel', G.triV, G.tunnelF);
    P('pCopy', G.triV, G.copyF); P('pDecode', G.triV, G.decodeF); P('pDof', G.triV, G.dofF); P('pDown', G.triV, G.downF); P('pUp', G.triV, G.upF); P('pPrint', G.triV, G.printF);
    this.shadow = g.target(SHADOW, SHADOW, { color: false, depth: true });
    this.black = g.texture(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, new Uint8Array([0, 0, 0, 255]));
    this.bench = this.black;
    this.sets = new Sets(g);
    this.volume = this.noiseVolume();
    this.w = this.h = 0;
  }

  resize(w, h) {
    if (w === this.w && h === this.h) return;
    const g = this.gpu, gl = g.gl;
    this.w = w; this.h = h;
    for (const t of [this.ms, this.res, this.hdr, this.half, this.cloud, ...(this.chain || []), ...(this.chainUp || [])]) g.free(t);
    this.ms = g.target(w, h, { internal: gl.RGB10_A2, samples: Math.min(4, gl.getParameter(gl.MAX_SAMPLES)) });
    this.res = g.target(w, h, { internal: gl.RGB10_A2, depth: true }); // resolved, still encoded; owns the depth
    this.hdr = g.target(w, h, { internal: gl.R11F_G11F_B10F });
    this.half = g.target(w >> 1, h >> 1, { internal: gl.RGBA16F });
    this.cloud = g.target(w >> 1, h >> 1, { internal: gl.RGBA16F });
    this.chain = []; this.chainUp = [];
    for (let i = 1; i <= 6; i++) {
      const s = { internal: gl.R11F_G11F_B10F }, a = Math.max(2, w >> i), b = Math.max(2, h >> i);
      this.chain.push(g.target(a, b, s)); this.chainUp.push(g.target(a, b, s));
    }
  }

  // Tileable 64^3 volume: billows in red, wisps in green.
  noiseVolume() {
    const N = 64, R = rng(77), gl = this.gpu.gl, data = new Uint8Array(N * N * N * 2);
    const cells = [4, 8, 16].map(n => ({ n, p: Float32Array.from({ length: n * n * n * 3 }, R) }));
    const worley = ({ n, p }, x, y, z) => {
      const a = x * n, b = y * n, c = z * n, i = Math.floor(a), j = Math.floor(b), k = Math.floor(c); let m = 9;
      for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (let w = -1; w < 2; w++) {
        const q = (((i + u + n) % n) * n * n + ((j + v + n) % n) * n + (k + w + n) % n) * 3, dx = i + u + p[q] - a, dy = j + v + p[q + 1] - b, dz = k + w + p[q + 2] - c, d = dx * dx + dy * dy + dz * dz;
        if (d < m) m = d;
      }
      return 1 - Math.min(1, Math.sqrt(m));
    };
    for (let k = 0, o = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, o += 2) {
      const x = i / N, y = j / N, z = k / N, a = worley(cells[0], x, y, z), b = worley(cells[1], x, y, z), c = worley(cells[2], x, y, z);
      data[o] = 255 * clamp(a * 0.72 + b * 0.32 - 0.02); data[o + 1] = 255 * clamp(b * 0.55 + c * 0.5);
    }
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, N, N, N, 0, gl.RG, gl.UNSIGNED_BYTE, data);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    return { t };
  }

  canvasTexture(cv, old) {
    const gl = this.gpu.gl;
    const t = old || this.gpu.texture(cv.width, cv.height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
    gl.bindTexture(gl.TEXTURE_2D, t.t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    return t;
  }

  /**
   * scene: { cam:{eye,at,up,fov,roll,near,far,zoom}, light, shadow:{c,r}, bird:{model,...}|null, set:fn, back:fn, over:fn,
   *          card:{tex,rect,gain}, focus, aperture, gate:[x,y,w,h], print:{...}, reveal }
   */
  render(sc) {
    const g = this.gpu, gl = g.gl, { w, h } = this;
    const gate = sc.gate || [0, 0, w, h];
    if (sc.card) {
      const r = sc.card.rect || gate;
      g.bind(this.hdr);
      g.blit(this.pCopy, { uTex: sc.card.tex, uRect: [r[0] / w, r[1] / h, r[2] / w, r[3] / h], uGain: sc.card.gain ?? 1, uUpright: sc.card.upright ? 1 : 0 });
    } else this.renderScene(sc, gate);
    if (sc.caption) {
      g.bind(this.hdr); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      g.blit(this.pCopy, { uTex: sc.caption, uRect: [gate[0] / w, gate[1] / h, gate[2] / w, gate[3] / h], uGain: 1.3, uUpright: 0 });
      gl.disable(gl.BLEND);
      if (this.useBlur && !sc.card) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.half.f); gl.viewport(0, 0, this.half.w, this.half.h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); g.blit(this.pCopy, {}); gl.disable(gl.BLEND); }
    }
    this.finishFrame(sc, gate);
  }

  renderScene(sc, gate) {
    const g = this.gpu, gl = g.gl, { w, h } = this, L = sc.light, cam = sc.cam;
    const near = cam.near || 0.02, far = cam.far || 60;
    const proj = M.persp(cam.fov, w / h, near, far), zoom = cam.zoom || 1;
    proj[0] *= zoom; proj[5] *= zoom;
    // The gate may sit off-centre in the canvas; keep the lens axis in its middle.
    proj[8] -= (gate[0] + gate[2] / 2) / w * 2 - 1; proj[9] -= (gate[1] + gate[3] / 2) / h * 2 - 1;
    const view = M.look(cam.eye, cam.at, cam.up || [0, 1, 0], cam.roll || 0), vp = M.mul(proj, view);
    this.vp = vp; this.camEye = cam.eye;
    const key = V.norm(L.keyDir), sr = sc.shadow.r, sd = sc.shadow.depth || sr * 4;
    const sv = M.look(V.mad(sc.shadow.c, key, sd * 0.5), sc.shadow.c, Math.abs(key[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]);
    const svp = M.mul(M.ortho(sr, sr, 0, sd), sv);
    const lit = this.lit = {
      uVP: vp, uEye: cam.eye, uKeyDir: key, uKeyCol: L.key, uSky: L.sky, uGnd: L.gnd, uRimDir: V.norm(L.rimDir || [0, 0, -1]), uRimCol: L.rim || [0, 0, 0],
      uShadowM: svp, uShadow: this.shadow.d, uShadowTexel: 2 * sr / SHADOW, uHaze: L.haze || [0, 0, 0, 0], uHazeSun: L.hazeSun || [0, 0, 0], uHazeY: L.hazeY || 0,
      uMono: sc.mono ?? 0, uKeep: sc.keep ?? 0, uReveal: sc.reveal || [0, 0, 0, 1], uBench: this.bench, uEnv: sc.env || 0, uEnvGain: sc.envGain ?? 1,
    };

    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
    g.bind(this.shadow); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    if (sc.bird) this.drawBird(sc.bird, { uVP: svp }, true);
    if (sc.set) sc.set(this, { uVP: svp }, true);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    g.bind(this.ms);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); // or the margins would glow with whatever was there before
    gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(gate[0]) - 2, Math.floor(gate[1]) - 2, Math.ceil(gate[2]) + 4, Math.ceil(gate[3]) + 4);
    gl.clearColor(...(L.back || [0, 0, 0]), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (sc.set) sc.set(this, lit, false);
    if (sc.bird) this.drawBird(sc.bird, lit, false);
    if (sc.back) sc.back(this, lit);
    if (sc.over) sc.over(this, lit);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.res.f);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    g.bind(this.hdr); g.blit(this.pDecode, { uTex: this.res });
    if (sc.after) sc.after(this, lit, { near, far, proj, view });
    this.useBlur = 0;
    if (sc.aperture > 0) {
      g.bind(this.half);
      g.blit(this.pDof, { uTex: this.hdr, uDepth: this.res.d, uPx: [1 / w, 1 / h], uFocus: sc.focus, uAperture: sc.aperture, uMaxR: gate[3] * 0.024, uNear: near, uFar: far });
      this.useBlur = 1;
    }
    if (sc.top) for (const t of [this.hdr, this.useBlur ? this.half : null]) if (t) { g.bind(t); sc.top(this, lit); }
  }

  drawBird(b, base, shadow) {
    const g = this.gpu, gl = g.gl, bird = b.puppet || this.bird, model = b.model, p = bird.pose;
    const u = { ...base, uModel: model, uPos: bird.tPos, uNrm: bird.tNrm, uFlat: p.unroll };
    g.use(shadow ? this.pSkinS : this.pSkin, u);
    gl.bindVertexArray(bird.vSkin); gl.drawElements(gl.TRIANGLES, p.unroll > 0.02 ? bird.skinTornN : bird.skinN, gl.UNSIGNED_INT, 0);

    const mesh = shadow ? this.pMeshS : this.pMesh;
    g.use(mesh, { ...base, uModel: M.mul(model, bird.headM) });
    gl.bindVertexArray(bird.vBill); gl.drawElements(gl.TRIANGLES, bird.billN, gl.UNSIGNED_INT, 0);
    if (!b.noFeet) for (const sd of [0, 1]) {
      const l = p.legs[sd];
      g.set({ uModel: M.mul(model, M.trs(0, l.lift, (sd ? -1 : 1) * 0.19 + l.dz)) });
      gl.bindVertexArray(bird.vFoot); gl.drawElements(gl.TRIANGLES, bird.footN, gl.UNSIGNED_INT, 0);
    }

    g.use(shadow ? this.pFeatherS : this.pFeather, {
      ...u, uTime: b.time || 0, uAspect: this.w / this.h, uRuffle: b.ruffle || 0, uPuff: p.puff, uWind: b.wind || 0, uTouch: b.touch || [9, 9, 1, 0], uTouchDir: b.touchDir || [0, 0],
      uWave: b.wave || [0, 0, 0, 0], uFlat: p.unroll, uFilm: b.film ?? 1, uSheen: b.sheen ?? 0.42, uGloss: b.gloss ?? 1, uDetail: b.detail ?? 1,
    });
    if (!shadow) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    for (const f of shadow ? bird.silhouettes : bird.plumage) { gl.bindVertexArray(f.vao); gl.drawElementsInstanced(gl.TRIANGLES, f.n, gl.UNSIGNED_SHORT, 0, f.count); }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);

    if (!shadow) for (const sd of [0, 1]) {
      g.use(this.pEye, { ...u, uModel: M.mul(model, bird.eyeMatrix(sd)), uPart: 0, uBlink: p.blink[sd], uNict: p.nict[sd], uPupil: p.pupil, uIrisKeep: b.irisKeep || 0, uGlow: b.glow || 0, uTear: b.tear || 0 });
      gl.bindVertexArray(bird.vPolar); gl.drawElements(gl.TRIANGLES, bird.polarN, gl.UNSIGNED_SHORT, 0);
      g.set({ uPart: 1 }); gl.drawElements(gl.TRIANGLES, bird.polarN, gl.UNSIGNED_SHORT, 0);
    }
  }

  drawMesh(m, base, shadow, model, program) {
    const g = this.gpu, gl = g.gl;
    g.use(shadow ? this.pMeshS : program || this.pMesh, { ...base, uModel: model || M.id() });
    gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
  }

  finishFrame(sc, gate) {
    const g = this.gpu, { w, h } = this, p = sc.print || {}, src = this.useBlur && !sc.card ? this.half : this.hdr;
    let prev = src;
    this.chain.forEach((t, i) => { g.bind(t); g.blit(this.pDown, { uTex: prev, uPx: [0.5 / t.w, 0.5 / t.h], uThr: i ? 0 : (p.threshold ?? 0.6) }); prev = t; });
    let acc = this.chain[5];
    for (let i = 4; i >= 0; i--) { const t = this.chainUp[i]; g.bind(t); g.blit(this.pUp, { uTex: acc, uBase: this.chain[i], uPx: [1 / acc.w, 1 / acc.h], uMix: 0.95 }); acc = t; }
    g.bind(null, w, h);
    g.blit(this.pPrint, {
      uTex: this.hdr, uBlur: this.half, uBloom: acc, uRes: [w, h], uGate: gate, uFrame: p.frame || 0, uAge: p.age ?? 1, uExposure: p.exposure ?? 1, uUseBlur: sc.card ? 0 : this.useBlur,
      uBloomAmt: p.bloom ?? 0.18, uCalm: p.calm ?? 1, uTime: p.time || 0, uFade: p.fade ?? 1, uSat: p.sat ?? 1, uGateSoft: p.gateSoft ?? 1, uIris: p.iris || [0.5, 0.5, 3], uReveal: sc.reveal || [0, 0, 0, 1],
    });
  }
}
