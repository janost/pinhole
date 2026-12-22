// Turns a plain state object into a frame: scene pass, meshes, bloom, grade, FXAA.
(() => {
  const V = DB.V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len: a => Math.hypot(a[0], a[1], a[2]),
    norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  };

  const R = DB.render = { scale: 1, w: 0, h: 0, layers: [] };
  let gl, P, T = null;

  R.init = () => {
    gl = DB.gl;
    P = R.P = {
      shaft: DB.program(DB.sceneFS(false), 0, 'shaft'), both: DB.program(DB.sceneFS(true), 0, 'both'),
      bright: DB.program(DB.brightFS, 0, 'bright'), up: DB.program(DB.upFS, 0, 'up'), grade: DB.program(DB.gradeFS, 0, 'grade'), fxaa: DB.program(DB.fxaaFS, 0, 'fxaa'),
    };
  };
  R.programsReady = () => Object.values(P).every(p => p.ready());

  R.resize = (w, h) => { // w,h = internal render size
    w = Math.max(64, Math.round(w)); h = Math.max(64, Math.round(h)); if (T && T.w === w && T.h === h) return;
    if (T) { [T.scene, ...T.down, ...T.up, T.ldr].forEach(x => { DB.freeFbo(x.f); DB.freeTex(x.t); }); }
    const mk = (w, h, fmt, depth) => { const t = DB.texture(w, h, fmt); return { t, f: DB.fbo([{ tex: t }], depth), w, h }; };
    T = { w, h, scene: mk(w, h, 'RGBA16F', true), down: [], up: [], ldr: mk(w, h, 'RGBA8') };
    let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(4, a >> 1); b = Math.max(4, b >> 1); T.down.push(mk(a, b, 'R11')); if (i < 5) T.up.push(mk(a, b, 'R11')); }
    R.w = w; R.h = h; R.T = T;
  };

  // S: {cam:[x,y,z], m:[right, up, fwd], tan, time, ...uniforms}
  R.frame = S => {
    const m = new Float32Array([...S.m[0], ...S.m[1], ...S.m[2]]), W = DB.wall;
    const n = DB.DIM.NEAR, f = DB.DIM.FAR, asp = T.w / T.h, sx = 1 / (S.tan * asp), sy = 1 / S.tan;
    // view-projection matching the ray setup (fwd is +z in view space)
    const r = S.m[0], u = S.m[1], w = S.m[2], c = S.cam, d3 = V.dot, A = (f + n) / (f - n), B = -2 * f * n / (f - n);
    const vp = new Float32Array([r[0] * sx, u[0] * sy, w[0] * A, w[0], r[1] * sx, u[1] * sy, w[1] * A, w[1], r[2] * sx, u[2] * sy, w[2] * A, w[2], -d3(r, c) * sx, -d3(u, c) * sy, -d3(w, c) * A + B, -d3(w, c)]);
    const U = R.U = Object.assign({
      uRes: [T.w, T.h], uTan: S.tan, uFrame: S.frame || 0, uCam: S.cam, uM: m, uVP: vp, uTime: S.time, uFireP: DB.DIM.FIRE,
      tH: W && W.H, tA: W && W.A, tB: W && W.B, tG: W && W.G, tN: DB.noise3, tSky: DB.sky,
    }, S.u);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(true);
    DB.target(T.scene.f); (S.zone === 0 ? P.shaft : P.both).use(U).draw();
    gl.depthFunc(gl.LESS);
    for (const L of R.layers) L(S, U);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false);
    let src = T.scene; T.down.forEach((d, i) => { DB.target(d.f); P.bright.use({ uS: src.t, uPx: [.5 / src.w * (i ? 1.2 : 1), .5 / src.h * (i ? 1.2 : 1)], uFirst: i ? 0 : 1 }).draw(); src = d; });
    for (let i = 4; i >= 0; i--) { const lo = i === 4 ? T.down[5] : T.up[i + 1]; DB.target(T.up[i].f); P.up.use({ uS: lo.t, uP: T.down[i].t, uPx: [1 / lo.w, 1 / lo.h], uMix: .62 }).draw(); }
    DB.target(T.ldr.f); P.grade.use({ uS: T.scene.t, uB: T.up[0].t, uRes: [T.w, T.h], uTime: S.time, uBloom: S.bloom == null ? .16 : S.bloom, uFade: S.fade == null ? 1 : S.fade, uExp: S.exp || 1, uCA: .006, uVig: .62, uTint: S.tint || [1, 1, 1] }).draw();
    DB.target(null); P.fxaa.use({ uS: T.ldr.t, uPx: [1 / T.w, 1 / T.h] }).draw();
  };
  R.look = (cam, at, roll = 0) => { const f = V.norm(V.sub(at, cam)); let up = [0, 1, 0]; if (Math.abs(f[1]) > .999) up = [0, 0, -1]; let r = V.norm(V.cross(f, up)), u = V.cross(r, f); if (roll) { const c = Math.cos(roll), s = Math.sin(roll), r2 = V.add(V.mul(r, c), V.mul(u, s)); u = V.sub(V.mul(u, c), V.mul(r, s)); r = r2; } return [r, u, f]; };
})();
