// The room and everything in it. Owns GPU resources and knows how to draw one view of the show.

const MATERIAL = {
  front: [0.5, 0.5, 0.5], back: null, thru: [0, 0, 0], crump: [1, 1, 0.3, 0.15], rough: 0.5, metal: 0, coat: 0, film: 0,
  backRough: null, backMetal: null, alpha: 1, sheen: 0, pat: 0, patP: [0, 0, 0, 0], print: null, strip: 0,
};
const material = o => {
  const m = { ...MATERIAL, ...o };
  m.back ??= m.front; m.backRough ??= m.rough; m.backMetal ??= m.metal;
  return m;
};

class Scene {
  constructor() {
    this.pCloth = program('cloth', CLOTH_VS, CLOTH_FS);
    this.pClothLite = program('clothLite', CLOTH_VS, CLOTH_FS, '#define LITE 1\n'); // for the reflection
    this.pDepth = program('depth', DEPTH_VS, DEPTH_FS);
    this.pEgg = program('egg', EGG_VS, EGG_FS);
    this.pRigid = program('rigid', RIGID_VS, RIGID_FS);
    this.pFlat = program('flat', RIGID_VS, 'out vec4 o; void main(){ o=vec4(1); }');
    this.pFloor = program('floor', FLOOR_VS, FLOOR_FS);
    this.pBack = program('back', FULL_VS.replace('0.,1.);', '1.,1.);'), BACK_FS); // at the far plane, drawn last
    this.pPop = program('pop', POP_VS, POP_FS);
    this.pCrumple = program('crumple', FULL_VS, CRUMPLE_FS);
    this.post = new Post();
    this.time = 0; this.open = 0; this.house = 1; this.gasp = 9; this.clap = 0; this.beat = 0;
    this.flash = { at: [0, 0, 0], power: 0 };
    this.pops = [];
    this.world = null; this.targets = null; this.photoTargets = null;
    this.kept = []; this.lineup = false;
    this.star = { egg: null, shoe: 'stiletto', glove: null, visible: true };
  }

  build() {
    const c = texture(1024, 1024, 'rgba8', { filter: gl.LINEAR, wrap: gl.REPEAT, mips: true });
    bind(target([c])); use(this.pCrumple); set({ uSeed: 0 }); fullscreen();
    gl.bindTexture(gl.TEXTURE_2D, c.tex); gl.generateMipmap(gl.TEXTURE_2D);
    if (ANISO) gl.texParameterf(gl.TEXTURE_2D, ANISO.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    this.crumple = c;
    const white = document.createElement('canvas'); white.width = white.height = 4;
    this.blank = canvasTexture(white);

    this.keyMap = this.shadowTarget(1536); this.flashMap = this.shadowTarget(1536);
    this.egg = eggMesh(64, 48);
    this.shoes = {};
    for (const k in SHOES) this.shoes[k] = meshField(SHOES[k], [-0.07, -0.13, -0.1], [0.07, 0.11, 0.21], 0.0062).mesh();
    this.gloves = [1, -1].map(s => meshField(gloveField(s), [-0.075, -0.48, -0.075], [0.075, -0.17, 0.075], 0.0055).mesh());
    const tube = p => { const r = Math.hypot(p[0], p[1]); return Math.max(Math.max(r - 0.056, 0.021 - r), Math.abs(p[2]) - 0.05) - 0.003; };
    this.roll = meshField(tube, [-0.065, -0.065, -0.06], [0.065, 0.065, 0.06], 0.0045).mesh();
    this.seats();
    const q = [[-1, -1], [1, -1], [-1, 1], [1, 1]].flat();
    this.quad = mesh([[0, 2, q]], [0, 1, 2, 2, 1, 3]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  shadowTarget(n) {
    const d = texture(n, n, 'depth', { filter: gl.LINEAR });
    gl.bindTexture(gl.TEXTURE_2D, d.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    return target([], d);
  }

  /** Raked trays of moulded pulp either side of the runway, a pit behind the cameras, an egg in every dimple. */
  seats() {
    const r = seeded(12), eggs = [], P = [], N = [], idx = [];
    const block = (rows, cols, place, height) => {
      for (let a = 0; a < rows; a++) for (let b = 0; b < cols; b++) {
        if (r() < 0.035) continue;
        const s = 0.150 + 0.014 * r(), [x, z] = place(a, b);
        eggs.push({ row: a, at: [x, height(a) + s * 1.02, z, s], v: [r(), r(), a < 2 ? r() : r() * 0.86, r()] });
      }
      const K = 7, w = rows * K, h = cols * K, base = P.length / 3;
      const cup = (a, b) => 0.055 + 0.125 * Math.pow(Math.abs(Math.sin(Math.PI * a) * Math.sin(Math.PI * b)), 1.3) - 0.03 * Math.cos(TAU * a) * Math.cos(TAU * b);
      const y = (i, j) => { const a = i / K, f = a - 0.5; return height(clamp(f, -0.5, rows - 0.5)) + cup(a - 0.5 + 0.5, b01(j)); };
      const b01 = j => j / K;
      for (let i = 0; i <= w; i++) for (let j = 0; j <= h; j++) {
        const [x, z] = place(i / K - 0.5, j / K - 0.5), e = 0.5;
        const px = place((i + e) / K - 0.5, j / K - 0.5), mx = place((i - e) / K - 0.5, j / K - 0.5), pz = place(i / K - 0.5, (j + e) / K - 0.5), mz = place(i / K - 0.5, (j - e) / K - 0.5);
        const du = [px[0] - mx[0], y(i + e, j) - y(i - e, j), px[1] - mx[1]], dv = [pz[0] - mz[0], y(i, j + e) - y(i, j - e), pz[1] - mz[1]];
        let n = V.norm(V.cross(dv, du)); if (n[1] < 0) n = V.mul(n, -1);
        // aP.y carries the absolute height; the shader reads local height through vL.y
        P.push(x, y(i, j), z); N.push(...n);
        if (i < w && j < h) { const k = base + i * (h + 1) + j; idx.push(k, k + 1, k + h + 1, k + h + 1, k + 1, k + h + 2); }
      }
    };
    for (const s of [-1, 1]) block(11, 57, (a, b) => [s * (2.2 + a * 0.52), -20.6 + b * 0.43], a => -0.30 + 0.17 * a + 0.012 * a * a);
    block(7, 21, (a, b) => [(b - 10) * 0.43, 6.0 + a * 0.52], a => -0.15 + 0.2 * a);
    eggs.sort((a, b) => a.row - b.row);
    const inst = list => [[2, 4, list.flatMap(e => e.at), 1], [3, 4, list.flatMap(e => e.v), 1]];
    this.front = eggs.filter(e => e.row < 2); this.backRows = eggs.filter(e => e.row >= 2);
    this.crowdNear = eggMesh(28, 18, inst(this.front)); this.crowdFar = eggMesh(16, 11, inst(this.backRows));
    this.eggs = eggs;
    this.pulp = mesh([[0, 3, P], [1, 3, N]], idx);
  }

  room(eye) {
    const w = this.world;
    set({
      uCore: w.core, uEdge: w.edge, uWall: w.wall, uAmb: w.amb, uKeyCol: w.key, uFloorCol: w.floor,
      uOpen: this.open, uHouse: this.house, uTime: this.time, uEye: eye,
      uKeyPos: this.keyPos, uKeyVP: this.keyVP, uFlashPos: this.flash.at, uFlashVP: this.flashVP,
      uFlashCol: V.mul([1, 0.98, 0.95], this.flash.power), uKeyMap: this.keyMap.depth, uFlashMap: this.flashMap.depth,
    });
    const p = new Float32Array(16);
    this.pops.slice(-4).forEach((q, i) => p.set([...q.at, q.power * 26], i * 4));
    setVec4s('uPops', p);
  }

  /** Shadow maps, once per frame however many views are drawn. */
  shadows(body, cloth) {
    const c = [0, 1.0, body.z - 0.35 * Math.cos(body.cue.yaw)];
    this.keyPos = [1.5, 7.2, body.z + 5.4];
    this.keyVP = M.mul(M.ortho(2.9, 2.9, 1, 14), M.look(this.keyPos, c));
    const f = this.flash, d = Math.max(V.len(V.sub(f.at, c)), 1), t = Math.min(2.6 / d, 1.2);
    this.flashVP = M.mul(M.frustum(-t, t, -t, t, 0.25, d + 6), M.look(f.at, c));
    const go = (T, vp) => {
      bind(T); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.clear(gl.DEPTH_BUFFER_BIT);
      if (!this.star.visible) return;
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      this.clothPass(this.pDepth, cloth, p => p.coarse, vp, m => m.alpha < 1 ? 0.22 : 1);
      this.flat(body, vp);
      gl.disable(gl.POLYGON_OFFSET_FILL);
    };
    go(this.keyMap, this.keyVP);
    if (f.power > 0) go(this.flashMap, this.flashVP);
  }

  clothPass(P, cloth, pickMesh, vp, solid) {
    use(P);
    set({ uPos: cloth.hi.colors[0], uNrm: cloth.nrm.colors[0], uQ: cloth.nrm.colors[1], uVP: vp, uPlace: M.id() });
    for (const p of cloth.patches) {
      const m = p.mat;
      setIv4('uRect', p.rect); setIv4('uTopo', p.topo); setI('mPat', m.pat);
      set({ uArea: p.area, mPatP: m.patP, uSolid: solid(m) });
      draw(pickMesh(p));
    }
  }

  cloth(cloth, vp, eye, coarse, place = M.id()) {
    use(coarse ? this.pClothLite : this.pCloth);
    set({ uPos: cloth.hi.colors[0], uNrm: cloth.nrm.colors[0], uQ: cloth.nrm.colors[1], uVP: vp, uPlace: place, uCrumple: this.crumple });
    this.room(eye);
    const base = texUnit;
    const one = p => {
      const m = p.mat; texUnit = base;
      setIv4('uRect', p.rect); setIv4('uTopo', p.topo); setI('mPat', m.pat); setI('uStrip', m.strip);
      set({
        uArea: p.area, uSize: p.area, uPrint: m.print || this.blank, mFront: m.front, mBack: m.back, mGlowThru: m.thru, mCrump: m.crump, mPatP: m.patP,
        mSurf: [m.rough, m.metal, m.coat, m.film], mSurf2: [m.backRough, m.backMetal, m.alpha, m.sheen],
      });
      draw(coarse ? p.coarse : p.fine);
    };
    gl.disable(gl.CULL_FACE);
    for (const p of cloth.patches) if (p.mat.alpha >= 1) {
      const net = [4, 9].includes(p.mat.pat) && !coarse;
      if (net) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      one(p);
      if (net) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    }
    const clear = cloth.patches.filter(p => p.mat.alpha < 1);
    if (clear.length) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.CULL_FACE);
      for (const f of [gl.FRONT, gl.BACK]) { gl.cullFace(f); clear.forEach(one); }
      gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
      if (!coarse) { // films are in focus too, so the lens needs their depth
        gl.colorMask(false, false, false, false); clear.forEach(one); gl.colorMask(true, true, true, true);
      }
    }
  }

  /** Keep a look exactly as it stands, for the line-up at the end. Positions are stored relative to the model. */
  keep(i, body, cloth) {
    const S = this.pKeep ||= program('keep', FULL_VS, `layout(location=0) out vec4 a; layout(location=1) out vec4 b; layout(location=2) out vec4 c;
      uniform sampler2D uPos,uNrm,uQ; uniform float uZ; void main(){ ivec2 q=ivec2(gl_FragCoord.xy); a=texelFetch(uPos,q,0)-vec4(0,0,uZ,0); b=texelFetch(uNrm,q,0); c=texelFetch(uQ,q,0); }`);
    const w = ATLAS_W * 2, h = ATLAS_H * 2, old = this.kept[i];
    const t = old ? old.t : target([texture(w, h, 'rgba16f'), texture(w, h, 'rgba16f'), texture(w, h, 'rg16f')]);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    bind(t); use(S); set({ uPos: cloth.hi.colors[0], uNrm: cloth.nrm.colors[0], uQ: cloth.nrm.colors[1], uZ: body.z }); fullscreen();
    const back = M.t(0, 0, -body.z), look = this.star.look;
    this.kept[i] = {
      t, look, stamp: this.star.stamp, egg: M.mul(back, body.egg()), rigids: this.rigids(body).map(([m, x, ...r]) => [m, M.mul(back, x), ...r]),
      cloth: { hi: { colors: [t.colors[0]] }, nrm: { colors: [t.colors[1], t.colors[2]] }, patches: cloth.patches },
    };
  }

  /** The kept looks, six down each side of the runway, turned half inward. */
  parade(vp, eye) {
    const live = this.star;
    this.kept.forEach((k, i) => {
      const side = i % 2 ? 1 : -1, P = M.chain(M.t(side * 1.08, 0, -3.2 - (i >> 1) * 2.5), M.ry(-side * 0.34), M.s(0.94, 0.94, 0.94));
      this.star = { look: k.look, stamp: k.stamp, egg: M.mul(P, k.egg), fixed: k.rigids.map(([m, x, ...r]) => [m, M.mul(P, x), ...r]) };
      this.solids(null, vp, eye); this.cloth(k.cloth, vp, eye, true, P);
    });
    this.star = live;
  }

  /** Every rigid piece of the current look as [mesh, matrix, material, kind, castsShadow]. */
  rigids(body) {
    const { look: L, extra, fixed } = this.star, out = [];
    if (fixed) return fixed;
    if (L.shoe && !this.star.bare) for (const f of [B.FOL, B.FOR]) out.push([this.shoes[L.shoe.kind], body.bones[f], L.shoe.mat]);
    if (L.glove && !this.star.bare) [B.FAL, B.FAR].forEach((f, i) => out.push([this.gloves[i], body.bones[f], L.glove]));
    if (L.props) out.push(...L.props(this, body));
    return extra ? out.concat(extra) : out;
  }

  /** Head halves: usually one whole egg, two jagged ones after an accident. */
  heads() {
    const s = this.star, k = s.look.egg.size, S = M.s(k, k, k);
    return s.halves ? s.halves.map(([m, dir]) => [M.mul(m, S), [0, 0.1, 0, dir]]) : s.egg ? [[M.mul(s.egg, S), [0, 0, 0, 0]]] : [];
  }

  /** Flat white, for shadow maps and the cover matte. */
  flat(body, vp) {
    use(this.pFlat); set({ uVP: vp }); gl.disable(gl.CULL_FACE);
    for (const [m] of this.heads()) { set({ uModel: m }); draw(this.egg); }
    for (const [msh, m, , , cast = true] of this.rigids(body)) if (cast) { set({ uModel: m }); draw(msh); }
  }

  solids(body, vp, eye) {
    const s = this.star, E = s.look.egg;
    gl.disable(gl.CULL_FACE);
    use(this.pEgg); this.room(eye);
    set({ uVP: vp, uCrowd: 0, uShell: E.shell, uSpeck: E.speck, uSkinP: [E.scale, E.amount, E.gloss, E.pearl], uStamp: s.stamp || this.blank, uStampOn: s.stamp ? E.stamp || 1.25 : 0 });
    for (const [m, cut] of this.heads()) { set({ uModel: m, uCut: cut }); draw(this.egg); }
    use(this.pRigid); this.room(eye); set({ uVP: vp });
    for (const [msh, m, mat, kind = 0] of this.rigids(body)) {
      if (kind === 2) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
      set({ uModel: m, uKind: kind, mFront: mat.front, mSurf: [mat.rough, mat.metal, mat.coat, 0] }); draw(msh);
      if (kind === 2) gl.disable(gl.BLEND);
    }
  }

  crowd(vp, eye, near) {
    use(this.pEgg); this.room(eye);
    set({ uVP: vp, uCrowd: 1, uCut: [0, 0, 0, 0], uStamp: this.blank, uGasp: this.gasp, uClap: this.clap, uBeat: this.beat, uStar: this.gaze, uSkinP: [1, 0, 0.4, 0] });
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    draw(this.crowdNear, this.front.length);
    if (!near) draw(this.crowdFar, this.backRows.length);
    gl.disable(gl.CULL_FACE);
  }

  /** cam: {eye, at, fov, roll, focus, aperture}; rect: sub-rectangle of the view in 0..1 (x0,y0,x1,y1), y up. */
  view(T, out, cam, body, cloth, { aspect, rect = [0, 0, 1, 1], taps = 34, grain = 0.035, fade = 1, blow = 0 } = {}) {
    const near = 0.12, far = 60, h = Math.tan(cam.fov * Math.PI / 360), w = h * aspect;
    const proj = M.frustum(mix(-w, w, rect[0]), mix(-w, w, rect[2]), mix(-h, h, rect[1]), mix(-h, h, rect[3]), near, far);
    const up = M.dir(M.rz(cam.roll || 0), [0, 1, 0]);
    const VP = M.mul(proj, M.look(cam.eye, cam.at, up)), RVP = M.mul(VP, M.s(1, -1, 1)), reye = [cam.eye[0], -cam.eye[1], cam.eye[2]];
    this.VP = VP;
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);

    // the runway's mirror image
    bind(T.refl); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.frontFace(gl.CW);
    if (this.star.visible) { this.cloth(cloth, RVP, reye, true); this.solids(body, RVP, reye); }
    this.crowd(RVP, reye, true);
    gl.frontFace(gl.CCW);
    gl.bindTexture(gl.TEXTURE_2D, T.refl.colors[0].tex); gl.generateMipmap(gl.TEXTURE_2D);

    bind(T.ms); gl.clear(gl.DEPTH_BUFFER_BIT);
    if (this.star.visible) this.solids(body, VP, cam.eye);
    if (this.lineup) this.parade(VP, cam.eye);
    this.crowd(VP, cam.eye, false);
    use(this.pRigid); this.room(cam.eye);
    set({ uVP: VP, uModel: M.id(), uKind: 1, mFront: [0.3, 0.29, 0.27], mSurf: [0.95, 0, 0, 0] }); draw(this.pulp);
    use(this.pFloor); this.room(cam.eye);
    set({ uVP: VP, uBox: [-1.7, PORTAL_Z, 1.7, 3.2], uY: 0, uRefl: T.refl.colors[0], uRes: [T.w, T.h], uGloss: this.world.gloss ?? 0.8 });
    gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.backdrop(VP, cam.eye);
    if (this.star.visible) this.cloth(cloth, VP, cam.eye, false);
    this.sprites(VP, aspect * (rect[2] - rect[0]) / (rect[3] - rect[1]), cam);

    this.post.run(T, out, { focus: cam.focus, aperture: cam.aperture ?? 1, near, far, taps, exposure: this.world.exposure ?? 1, grain, time: this.time, fade, blow });
  }

  backdrop(VP, eye) { use(this.pBack); this.room(eye); set({ uInvVP: M.inv(VP) }); fullscreen(); }

  sprites(vp, aspect) {
    if (!this.pops.length) return;
    const a = new Float32Array(96);
    this.pops.slice(-24).forEach((p, i) => a.set([...p.at, p.power], i * 4));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    use(this.pPop); set({ uVP: vp, uAspect: [1 / aspect, 1] }); setVec4s('uAt', a);
    draw(this.quad, Math.min(24, this.pops.length));
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  /** White-on-black silhouette of the look, used to slide the masthead behind her head. */
  matte(T, cam, body, cloth, aspect, rect) {
    const near = 0.12, h = Math.tan(cam.fov * Math.PI / 360), w = h * aspect;
    const proj = M.frustum(mix(-w, w, rect[0]), mix(-w, w, rect[2]), mix(-h, h, rect[1]), mix(-h, h, rect[3]), near, 60);
    const VP = M.mul(proj, M.look(cam.eye, cam.at, M.dir(M.rz(cam.roll || 0), [0, 1, 0])));
    bind(T.ms); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    this.clothPass(this.pDepth, cloth, p => p.fine, VP, () => 1);
    this.flat(body, VP);
    resolve(T.ms, T.color, gl.COLOR_BUFFER_BIT);
  }
}
