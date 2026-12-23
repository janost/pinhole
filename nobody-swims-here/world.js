// Puts the frame together: light first, then the lido, then the water that carries it.
const World = (() => {
  // ---- the day. Sun position and colours by the clock; everything between two rows is blended. ----
  //        hour  sun direction (x, y, z)   sun colour          zenith              horizon             glow                sky light           lamp night cloud stars windows exposure
  const DAY = [
    [11.8, [-.34, .86, -.40], [4.9, 4.55, 3.95], [.13, .42, 1.15], [.95, 1.25, 1.55], [.55, .50, .40], [.46, .60, .80], 0, 0, 0, 0, 0, .46],
    [15.0, [.22, .80, -.50], [4.9, 4.45, 3.70], [.13, .40, 1.08], [1.05, 1.27, 1.48], [.60, .50, .36], [.45, .58, .76], 0, 0, 0, 0, 0, .46],
    [17.0, [.38, .62, -.68], [5.0, 4.1, 2.95], [.14, .39, .98], [1.28, 1.22, 1.18], [.8, .60, .38], [.45, .53, .67], 0, 0, 0, 0, 0, .47],
    [18.6, [.50, .42, -.76], [5.0, 3.55, 2.15], [.15, .34, .78], [1.35, 1.12, .88], [1.1, .70, .34], [.42, .48, .60], 0, 0, 0, 0, 0, .50],
    [20.2, [.56, .155, -.82], [4.6, 2.05, .78], [.14, .22, .47], [1.25, .70, .40], [1.6, .72, .25], [.36, .35, .46], .0, 0, 0, 0, .04, .60],
    [21.0, [.58, .015, -.81], [1.3, .36, .12], [.07, .10, .27], [.62, .28, .26], [.9, .26, .12], [.17, .16, .27], .35, .5, .25, .15, .15, 1.15],
    [21.8, [.58, -.12, -.81], [0, 0, 0], [.012, .020, .058], [.050, .050, .085], [.03, .015, .012], [.030, .038, .070], 1, 1, .85, .9, .3, 1.0],
    [23.0, [.58, -.3, -.81], [0, 0, 0], [.006, .010, .034], [.026, .030, .058], [0, 0, 0], [.020, .026, .052], 1, 1, 1, 1, .4, 1.0],
  ];
  function day(h) {
    let i = 0; while (i < DAY.length - 2 && h > DAY[i + 1][0]) i++;
    const a = DAY[i], b = DAY[i + 1], t = clamp((h - a[0]) / (b[0] - a[0])), m = k => Array.isArray(a[k]) ? V.mix(a[k], b[k], t) : mix(a[k], b[k], t);
    const sun = V.norm(m(1)), sy = Math.max(sun[1], .02), hz = Math.hypot(sun[0], sun[2]) || 1, sr = Math.sqrt(1 - sy * sy) / 1.333, lean = Math.min(1.15, POOL.D * sr / Math.sqrt(1 - sr * sr));
    return { uSun: sun, uSunCol: m(2), uZenith: m(3), uHorizon: m(4), uGlow: m(5), uAmb: m(6), lamp: m(7), uNight: m(8), uCloudy: m(9), uStars: m(10), uWindows: m(11), exposure: m(12), uLean: [-sun[0] / hz * lean, -sun[2] / hz * lean] };
  }

  let lido, water, noise, ground, ao, aoW, shadow, signs, decal, cube, signCanvas, board = '';
  let hdr, hdrMS, mirror, half, rough, bloom = [], W = 0, H = 0, frameN = 0, shadowAge = 1e9, lastSun = [0, 0, 0];
  const Q = { nx: 512, floor: 2048, cast: 1024, samples: 4, scale: 1 };

  // ---- things painted by hand ----
  const FONT = 'Lido, "Gill Sans", sans-serif';
  function paintDecals() {
    const c = document.createElement('canvas'), k = 64; c.width = 32 * k; c.height = 26 * k; const g = c.getContext('2d'); g.scale(k, k); g.translate(6, 8);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const t = (s, x, z, px, rot, col) => { g.save(); g.translate(x, z); g.rotate(rot); g.fillStyle = col; g.font = `700 ${px}px ${FONT}`; g.letterSpacing = px * .06 + 'px'; g.fillText(s, 0, 0); g.restore(); };
    const navy = '#0a2a50', coral = '#a02a1c';
    t('NO RUNNING', 4.6, 12.35, .52, 0, navy); t('NO BOMBING', 15.6, 12.35, .52, 0, navy); t('NO PETTING', 4.6, -2.35, .52, Math.PI, navy); t('NO DIVING', 15.4, -2.35, .52, Math.PI, navy);
    t('DEEP END', 22.6, 9.6, .5, -Math.PI / 2, coral); t('OTHER END', -2.35, 9.2, .5, Math.PI / 2, coral);
    for (const [x, z, r] of [[10, 11.55, 0], [10, -1.55, Math.PI]]) t('2.4 m', x + (r ? 2 : -2.2), z, .3, r, navy);
    decal = upload(c, true);
  }
  function upload(c, mip, tex) {
    if (!tex) { tex = texture(c.width, c.height, 'rgba8', { linear: true, mips: mip }); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e && mip) { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8); } }
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }
  /** The clock and the board on the tower. Only repainted when something on them changes. */
  function paintSigns(hour, bathers) {
    const key = `${Math.floor(hour * 60)}|${bathers}`; if (key === board) return; board = key;
    signCanvas ||= Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }); const g = signCanvas.getContext('2d');
    for (const s of lido.signs) {
      g.save(); g.translate(0, s.y); g.beginPath(); g.rect(0, 0, s.w, s.h); g.clip();
      if (s.clock) {
        g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, 256, 256); g.translate(128, 128); g.fillStyle = g.strokeStyle = '#16325a';
        for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * TAU / 12); g.fillRect(-5, -116, 10, i % 3 ? 20 : 34); g.restore(); }
        const hand = (a, l, w) => { g.save(); g.rotate(a * TAU); g.fillRect(-w / 2, -l, w, l + 18); g.restore(); }; hand(hour / 12 % 1, 62, 13); hand(hour % 1, 98, 8); g.fillStyle = '#d8452f'; g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.fill();
      } else if (s.text) {
        g.fillStyle = '#f6f3ec'; g.fillRect(0, 0, 512, 70); g.fillStyle = '#16508c'; g.font = `700 78px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '14px'; g.fillText(s.text, 263, 39); g.letterSpacing = '0px';
      } else if (s.board) {
        g.fillStyle = '#11151c'; g.fillRect(0, 0, 512, 320); g.fillStyle = '#1a1f28'; for (let y = 6; y < 320; y += 13) g.fillRect(0, y, 512, 3);
        g.fillStyle = '#f4efe2'; g.textBaseline = 'middle'; const row = (a, b, y, px, col) => { g.fillStyle = col || '#f4efe2'; g.font = `700 ${px}px ${FONT}`; g.textAlign = 'left'; g.fillText(a, 30, y); g.textAlign = 'right'; g.fillText(b, 484, y); };
        row('WATER', '61°F', 58, 58); row('BATHERS', String(bathers), 158, 80); row('LAST DAY OF SEASON', '', 262, 40, '#f0b53c');
      }
      g.restore();
    }
    signs = upload(signCanvas, true, signs);
  }

  function bakeSkyLight() {
    aoW = 512; const h = Math.ceil(lido.verts / aoW); ao = target(aoW, h, 'rg16f'); ground = target(1024, 512, 'rg16f', { linear: true });
    const map = depthMap(1024), N = 56, clearTo = t => { into(t); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }; clearTo(ao); clearTo(ground);
    for (let i = 0; i < N; i++) {
      const y = 1 - (i + .5) / N * .94, r = Math.sqrt(1 - y * y), a = i * 2.39996, dir = [Math.cos(a) * r, y, Math.sin(a) * r], vp = lightVP(dir, 38, 26);
      drawDepth(map, vp);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); into(ao); use(S_AO, { uShadow: map.depth, uShadowVP: vp, uDir: dir, uAOSize: [aoW, h], uFlat: 0 }); gl.bindVertexArray(lido.vao); gl.drawArrays(gl.POINTS, 0, lido.verts);
      into(ground); use(S_AO, { uFlat: 1 }); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
    }
    gl.deleteFramebuffer(map.fb); gl.deleteTexture(map.depth);
  }
  function depthMap(n) {
    const t = texture(n, n, 'depth', { compare: true, linear: true }), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return { fb, depth: t, w: n, h: n };
  }
  /** Looks along the light at the middle of the lido. */
  function lightVP(dir, w, h) {
    const b = dir, r = V.norm(V.cross(Math.abs(b[1]) > .98 ? [0, 0, -1] : [0, 1, 0], b)), u = V.cross(b, r), c = [6.5, 2, 6];
    return mul4(ortho(w, h, 1, 120), viewMat(V.add(c, b, 60), r, u, b));
  }
  function drawDepth(map, vp) {
    into(map); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    use(S_SHADOW, { uVP: vp }); gl.bindVertexArray(lido.vao); gl.drawElements(gl.TRIANGLES, lido.near, gl.UNSIGNED_INT, 0); gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.DEPTH_TEST);
  }

  function resize(w, h) {
    if (w === W && h === H) return; W = w; H = h;
    for (const t of [hdr, hdrMS, mirror, half, rough, ...bloom]) if (t) t.free();
    hdr = target(w, h, 'r11g11b10', { linear: true });
    hdr.depth = texture(w, h, 'depth'); gl.bindFramebuffer(gl.FRAMEBUFFER, hdr.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, hdr.depth, 0);
    hdrMS = msaa(hdr, 'r11g11b10', Q.samples, true);
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1);
    mirror = target(hw, hh, 'r11g11b10', { linear: true, depth: true }); half = target(Math.max(2, Math.round(w / 2.5)), Math.max(2, Math.round(h / 2.5)), 'r11g11b10', { linear: true }); rough = target(half.w, half.h, 'r11g11b10', { linear: true });
    bloom = []; for (let i = 0, a = hw, b = hh; i < 6 && b > 4; i++, a = Math.max(2, a >> 1), b = Math.max(2, b >> 1)) bloom.push(target(a, b, 'r11g11b10', { linear: true }));
  }

  // ---- drops of real water, for the splashes ----
  const drops = [], dropData = new Float32Array(900 * 4); let dropVAO, dropBuf;
  function splash(x, z, power) {
    const n = Math.round(70 * power);
    for (let i = 0; i < n && drops.length < 900; i++) { const a = Math.random() * TAU, r = Math.random(), up = (2.2 + 3.6 * Math.random()) * Math.sqrt(power), out = (.3 + 1.7 * r) * Math.sqrt(power); drops.push({ p: [x + Math.cos(a) * .12 * power, .02, z + Math.sin(a) * .12 * power], v: [Math.cos(a) * out, up * (1 - .35 * r), Math.sin(a) * out], s: .014 + .035 * Math.random() ** 3 * power }); }
  }
  function moveDrops(dt) {
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.v[1] -= 9.81 * dt; d.p = V.add(d.p, d.v, dt);
      if (d.p[1] < 0) { if (d.p[0] > 0 && d.p[0] < POOL.L && d.p[2] > 0 && d.p[2] < POOL.W && d.s > .02) water.touch(d.p[0], d.p[2], .09, -.014); drops[i] = drops[drops.length - 1]; drops.pop(); }
    }
  }

  /** cam: eye, basis x y z (right, up, back), tan (vertical half-angle). s: the state of the evening. */
  function frame(cam, s, dt) {
    frameN++; paintSigns(s.hour, s.bathers);
    const asp = W / H, d = day(s.hour), lamp = d.lamp * s.lamp, near = .12, far = 6000, tan = [cam.tan * asp, cam.tan];
    const under = cam.eye[1] < 0, F = {
      ...d, uEye: cam.eye, uTime: s.t, uLamp: [lamp, lamp, lamp], uNoise: noise, uFloor: water.floor, uSlope: water.slope, uVol: water.volume, uGround: ground, uShadow: shadow.depth, uShadowVP: shadow.vp,
      uX: cam.x, uY: cam.y, uZ: cam.z, uTan: tan, uRes: [W, H], uDecal: decal, uSigns: signs, uAO: ao, uAOW: aoW, uFlip: 1,
    };
    F.uStars = d.uStars * s.stars; F.uCloudy = d.uCloudy * s.clouds; F.uWindows = clamp(d.uWindows + s.windows);
    if (V.len(V.sub(d.uSun, lastSun)) > .004 && ++shadowAge > 6 && d.uSun[1] > 0) { lastSun = d.uSun; shadowAge = 0; shadow.vp = F.uShadowVP = lightVP(d.uSun, 30, 24); drawDepth(shadow, shadow.vp); }
    const beam = !under && lamp > .3 && s.beam > .01;
    water.slices();
    const vp = mul4(perspective(cam.tan, asp, near, far), viewMat(cam.eye, cam.x, cam.y, cam.z));
    const scene = (vp, F, extra = {}) => { gl.bindVertexArray(lido.vao); use(S_MESH, F, { uVP: vp }, extra); gl.drawElements(gl.TRIANGLES, lido.count, gl.UNSIGNED_INT, 0); };
    const backdrop = (vp, F) => { gl.bindVertexArray(emptyVAO); use(S_SEA, F, { uVP: vp }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); use(S_SKY, F); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS); gl.depthMask(true); };
    const clear = () => { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); };

    gl.enable(gl.DEPTH_TEST);
    if (under || s.nearDive) { // look out of the water, one side of a cube at a time
      const n = cube.fresh ? 1 : 5; cube.fresh = true;
      for (let k = 0; k < n; k++) {
        const f = cube.next = (cube.next + 1) % 5, i = [0, 1, 2, 4, 5][f], [fw, up] = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]][i];
        const z = fw.map(x => -x), x = V.cross(up, z), eye = [mix(cam.eye[0], 10, .3), .3, mix(cam.eye[2], 5, .3)], G = { ...F, uEye: eye, uX: x, uY: up, uZ: z, uTan: [1, 1], uRes: [256, 256] };
        gl.bindFramebuffer(gl.FRAMEBUFFER, cube.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, cube.tex, 0); gl.viewport(0, 0, 256, 256); clear();
        const v = mul4(perspective(1, 1, .05, far), viewMat(eye, x, up, z)); scene(v, G); backdrop(v, G);
      }
    } else cube.fresh = false;

    if (under) { gl.disable(gl.DEPTH_TEST); pass(hdr, S_UNDER, F, { uAbove: cube.tex }); }
    else {
      const mirrored = -cam.z[1] > -.93 && cam.eye[1] < 14;
      if (mirrored) {
        const flip = a => [a[0], -a[1], a[2]], eye = flip(cam.eye), G = { ...F, uX: flip(cam.x), uY: flip(cam.y), uZ: flip(cam.z), uFlip: -1 };
        // the scene is squashed upside down instead of the camera, so the picture lines up with the screen
        into(mirror); clear(); const m = mul4(perspective(cam.tan, asp, near, far), viewMat(cam.eye, cam.x, cam.y, cam.z));
        scene(m, { ...F, uEye: eye }, { uFlip: -1 });
        gl.depthMask(false); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(emptyVAO); use(S_SKY, G); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS); gl.depthMask(true);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, hdrMS.fb); gl.viewport(0, 0, W, H); clear();
      scene(vp, F); gl.bindVertexArray(emptyVAO); use(S_WATER, F, { uVP: vp, uMirror: mirror, uHasMirror: mirrored ? 1 : 0 }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); backdrop(vp, F);
      if (drops.length) {
        drops.forEach((d, i) => dropData.set([...d.p, d.s * 2], i * 4)); gl.bindVertexArray(dropVAO); gl.bindBuffer(gl.ARRAY_BUFFER, dropBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dropData, 0, drops.length * 4);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); use(S_DROPS, F, { uVP: vp, uH: H / cam.tan / 2 }); gl.drawArrays(gl.POINTS, 0, drops.length); gl.depthMask(true); gl.disable(gl.BLEND);
      }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, hdrMS.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, hdr.fb); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | (beam ? gl.DEPTH_BUFFER_BIT : 0), gl.NEAREST);
      gl.disable(gl.DEPTH_TEST);
    }
    const shafts = under || beam;
    if (shafts) { pass(rough, S_SHAFTS, F, { uRes: [half.w, half.h], uDepth: hdr.depth, uWet: under ? 1 : 0, uClip: [near, far] }); pass(half, S_SMOOTH, { uT: rough }); } else { into(half); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    bloom.forEach((b, i) => pass(b, S_DOWN, { uT: i ? bloom[i - 1] : hdr, uRes: [b.w, b.h], uKnee: i ? 0 : .55 }));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = bloom.length - 2; i >= 0; i--) pass(bloom[i], S_UP, { uT: bloom[i + 1], uB: black, uRes: [bloom[i].w, bloom[i].h], uMix: .85 }); gl.disable(gl.BLEND);
    pass(null, S_FINAL, { uT: hdr, uBloom: bloom[0], uShafts: half, uNoise: noise, uRes: [canvas.width, canvas.height], uExposure: d.exposure * (s.exposure ?? 1) * (under ? 1.04 : 1), uBloomK: mix(.05, .16, d.uNight), uShaftK: under ? 1 : s.beam, uFade: s.fade || 0, uFadeCol: s.fadeCol || [0, 0, 0], uTime: s.t % 100, uUnder: under ? 1 : 0, uPlunge: s.plunge || 0 });
  }
  let black;
  return {
    Q, day, splash, moveDrops, resize, frame, get water() { return water; }, get size() { return [W, H]; },
    /** For a graphics card that cannot keep up: a coarser surface, a quarter of the work. */
    lighten() { if (Q.nx > 256) { Q.nx = 256; Q.floor = 1024; water = Water(Q.nx, Q.nx / 2, Q.floor); } },
    /** Builds everything. Call after the fonts are in. */
    async init(progress = async () => { }) {
      water = Water(Q.nx, Q.nx / 2, Q.floor); Cast.init(Q.cast); await progress();
      noise = texture(512, 512, 'rgba8', { linear: true, mips: true, repeat: true }); const nt = target(512, 512, 'rgba8', { tex: noise }); pass(nt, S_NOISE, { uRes: [512, 512] }); mips(noise);
      black = texture(1, 1, 'rgba8', { data: new Uint8Array([0, 0, 0, 255]) });
      lido = Lido.build(); await progress(); paintDecals(); bakeSkyLight(); shadow = depthMap(2048); shadow.vp = new Float32Array(16); await progress();
      dropBuf = gl.createBuffer(); dropVAO = gl.createVertexArray(); gl.bindVertexArray(dropVAO); gl.bindBuffer(gl.ARRAY_BUFFER, dropBuf); gl.bufferData(gl.ARRAY_BUFFER, dropData.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
      const ct = gl.createTexture(); ct.target = gl.TEXTURE_CUBE_MAP; gl.bindTexture(ct.target, ct); gl.texStorage2D(ct.target, 1, gl.R11F_G11F_B10F, 256, 256); gl.texParameteri(ct.target, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(ct.target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const fb = gl.createFramebuffer(), rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, 256, 256); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
      cube = { tex: ct, fb, next: 0, fresh: false };
    },
  };
})();
