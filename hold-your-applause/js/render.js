// Frame pipeline: shadow maps, live cube map, multisampled HDR scene, light shafts, depth of field, bloom, grade.
'use strict';

const Render = {
  scale: 1, ENV: 256, envFace: 0, samples: 4,
  init(canvas) {
    const gl = GLX.init(canvas); this.canvas = canvas; F.init(); bakeLayers();
    const E = this.ENV; this.env = gl.createTexture(); GLX.tex(0, gl.TEXTURE_CUBE_MAP, this.env);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 9, gl.R11F_G11F_B10F, E, E);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.envT = GLX.target(E, E, { depth: true });
    const sh = s => { const t = GLX.target(s, s, { fmt: null, depth: true }); GLX.tex(1, gl.TEXTURE_2D, t.depth); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return t; };
    this.shSpot = sh(1536); this.shSun = sh(1024);
    this.vaoNone = gl.createVertexArray();
    const FX = (n, fs) => GLX.program(n, GL_TRI, GL_FRAME + fs);
    this.pSky = FX('sky', `in vec2 vUV; out vec4 o; uniform mat4 uIVP; uniform sampler2D uNoise;
vec3 sky(vec3 d){ float s = max(dot(d, uSunD.xyz), 0.); float h = max(d.y, 0.); vec3 c = mix(vec3(1.02, .56, .38), vec3(.20, .40, .74), pow(h, .5)); c += uSunC.rgb * (.06 * pow(s, 8.) + .16 * pow(s, 90.) + 4. * pow(s, 2500.)); vec2 q = d.xz / (h + .25); float n = texture(uNoise, q * .012 + uCam.w * .0004).r * .5 + texture(uNoise, q * .031).g * .3 + texture(uNoise, q * .067).b * .2; c = mix(c, vec3(1.25, .86, .74), smoothstep(.52, .78, n) * .5 * smoothstep(0., .3, h)); if (uMisc.z < .5) c = mix(uFog.rgb + uSunC.rgb * (.040 * pow(s, 5.) + .10 * pow(s, 30.)), c, smoothstep(-.005, .11, d.y)); return c; }
void main(){ vec4 a = uIVP * vec4(vUV * 2. - 1., 1., 1.); vec3 d = normalize(a.xyz / a.w - uCam.xyz); o = vec4(sky(d) * uSky.w, 1.); }`);
    // Light shafts: march toward the far surface, sampling the shadow maps and drifting dust.
    this.pShaft = GLX.program('shaft', GL_TRI, GL_FRAME + `in vec2 vUV; out vec4 o; uniform sampler2D uB; uniform mat4 uIVP; uniform sampler2DShadow uShadowMap, uA; uniform sampler2D uNoise;
float holeR(vec2 d){ float a = atan(d.y, d.x), s = uHole.w; return uHole.z * (1. + .16 * sin(a * 3. + s) + .11 * sin(a * 7. + s * 2.) + .07 * sin(a * 13. + s * 5.) + .05 * sin(a * 29.)); }
float sh(sampler2DShadow m, mat4 vp, vec3 P){ vec4 c = vp * vec4(P, 1.); vec3 q = c.xyz / c.w * .5 + .5; if (any(lessThan(q.xy, vec2(0.))) || any(greaterThan(q.xy, vec2(1.)))) return 1.; return texture(m, q); }
void main(){ float z = texture(uB, vUV).r; vec4 a = uIVP * vec4(vUV * 2. - 1., z * 2. - 1., 1.); vec3 E = uCam.xyz, D = a.xyz / a.w - E; float L = length(D); D /= L; L = min(L, 42.);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uMisc.y); const int N = 18; float dt = L / float(N); vec3 s = vec3(0.);
  float ph = max(dot(D, -uSpotD.xyz), 0.); float mie = .30 + .45 * pow(ph, 6.) + .9 * pow(ph, 80.); float ps = max(dot(D, uSunD.xyz), 0.), ms = .45 + 1.6 * pow(ps, 5.);
  for (int i = 0; i < N; i++) { vec3 P = E + D * (float(i) + j) * dt; vec3 w = P * .045 + vec3(uCam.w * .006, -uCam.w * .003, 0.); float n = .35 + 1.3 * texture(uNoise, w.xy * .31 + w.z * .17).r * texture(uNoise, w.zy * .23 + w.x * .11 + .4).g * 2.;
    vec3 d = P - uSpotP.xyz; float l = length(d); d /= l; float c = smoothstep(uSpotD.w, uSpotC.w, dot(d, uSpotD.xyz)); if (c > .001) { float g = c * 9. / (l + 5.); g *= sh(uShadowMap, uSpotVP, P); s += uSpotC.rgb * g * n * mie * .0115; }
    if (uHole.z > .05) { float t = (15.9 - P.y) / uSunD.y; vec2 q = P.xz + uSunD.xz * t - uHole.xy; float hr = length(q) - holeR(q); if (hr < 0. && P.y < 16.) s += uSunC.rgb * smoothstep(0., -.35, hr) * sh(uA, uSunVP, P) * n * ms * .0036 * uMisc.z; } }
  o = vec4(s * dt, 1.); }`);
    this.pBlur = FX('blur', `in vec2 vUV; out vec4 o; uniform sampler2D uB; uniform vec2 uD; void main(){ vec3 s = texture(uB, vUV).rgb * .28; s += (texture(uB, vUV + uD).rgb + texture(uB, vUV - uD).rgb) * .22; s += (texture(uB, vUV + uD * 2.2).rgb + texture(uB, vUV - uD * 2.2).rgb) * .14; o = vec4(s, 1.); }`);
    this.pDown = FX('down', `in vec2 vUV; out vec4 o; uniform sampler2D uB; uniform vec2 uD; uniform float uT; void main(){ vec3 s = texture(uB, vUV).rgb * 4.; s += texture(uB, vUV + uD).rgb + texture(uB, vUV - uD).rgb + texture(uB, vUV + vec2(uD.x, -uD.y)).rgb + texture(uB, vUV + vec2(-uD.x, uD.y)).rgb; s *= .125; if (uT > 0.) { float l = max(s.r, max(s.g, s.b)); s *= smoothstep(uT * .5, uT * 2.5, l); s = min(s, vec3(14.)); } o = vec4(s, 1.); }`);
    this.pUp = FX('up', `in vec2 vUV; out vec4 o; uniform sampler2D uB; uniform vec2 uD; void main(){ vec3 s = vec3(0.); for (int i = 0; i < 8; i++) { float a = float(i) * .7854; s += texture(uB, vUV + vec2(cos(a), sin(a)) * uD).rgb; } o = vec4(s * .125, 1.); }`);
    // Depth of field at half resolution. uF = focus distance, strength, near, far.
    this.pDof = FX('dof', `in vec2 vUV; out vec4 o; uniform sampler2D uB, uC; uniform vec4 uF; uniform vec2 uD;
float dist(vec2 u){ float z = texture(uC, u).r * 2. - 1.; return 2. * uF.z * uF.w / (uF.w + uF.z - z * (uF.w - uF.z)); } float coc(vec2 u){ float d = dist(u); float c = clamp((1. / uF.x - 1. / d) * uF.y, -.62, 1.); return c * smoothstep(.45, 1.5, d); } // your own hands stay sharp
void main(){ float c0 = coc(vUV); vec3 s = texture(uB, vUV).rgb; float w = 1., m = abs(c0); float j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) * 6.28;
  for (int i = 1; i < 26; i++) { float r = sqrt(float(i) / 25.), a = float(i) * 2.39996 + j * .2; vec2 u = vUV + vec2(cos(a), sin(a)) * r * uD; float c = coc(u); float k = smoothstep(r - .12, r + .04, abs(c)); if (c > c0 + .02 ) k = min(k, abs(c0) * 1.2 + .0); vec3 t = texture(uB, u).rgb; float b = 1. + min(max(t.r, max(t.g, t.b)), 6.) * .5; s += t * k * b; w += k * b; m = max(m, k * abs(c)); }
  o = vec4(s / w, m); }`);
    this.pFinal = FX('final', `in vec2 vUV; out vec4 o; uniform sampler2D uB, uC, uD0, uD; uniform sampler2D uNoise; uniform vec4 uG, uG2; uniform vec2 uPx;
vec3 tm(vec3 x){ x *= uG.x; float p = max(x.r, max(x.g, x.b)); vec3 c = (x * (2.35 * x + .03)) / (x * (2.25 * x + .62) + .10); float q = max(c.r, max(c.g, c.b)); vec3 hue = x / max(p, 1e-4) * q; return clamp(mix(c, hue, .35), 0., 1.); }
void main(){ vec2 d = vUV - .5; float r2 = dot(d, d); vec2 ca = d * r2 * uG2.x; vec3 c = vec3(texture(uB, vUV + ca).r, texture(uB, vUV).g, texture(uB, vUV - ca).b);
  vec4 f = texture(uD0, vUV); vec3 fc = vec3(texture(uD0, vUV + ca).r, f.g, texture(uD0, vUV - ca).b); c = mix(c, fc, smoothstep(.10, .34, f.a));
  if (uG2.y > .001) { vec3 s = c; for (int i = 1; i < 9; i++) s += texture(uB, vUV - d * uG2.y * (float(i) + hash2(gl_FragCoord.xy)) / 9.).rgb; c = s / 9.; }
  c += texture(uC, vUV).rgb; c += texture(uD, vUV).rgb * uG.y;
  c = mix(c, uG2.z * vec3(1., .97, .90), uG2.w);
  c *= 1. - uG.z * smoothstep(.12, .75, r2 * 1.5); c = tm(c); c = pow(c, vec3(1. / 2.2));
  c = mix(c, c * c * (3. - 2. * c), .22); float l = dot(c, vec3(.3, .6, .1)); c = mix(vec3(l), c, 1.06); c += vec3(-.004, .002, .012) * (1. - l);
  float g = texelFetch(uNoise, ivec2(gl_FragCoord.xy + uMisc.y * vec2(917., 631.)) & 255, 0).a - .5; c += g * .035 * (1. - .5 * l); o = vec4(c * uG.w, 1.); }`);
    // Post samplers live on units 5-8.
    for (const p of [this.pShaft, this.pBlur, this.pDown, this.pUp, this.pDof, this.pFinal]) { gl.useProgram(p.p); const s = (n, u) => p.u[n] && gl.uniform1i(p.u[n], u); s('uB', 5); s('uC', 6); s('uD0', 7); if (p === this.pFinal) s('uD', 8); }
    this.exposure = 1; this.fade = 1; this.focus = 15; this.dof = 1; this.bloom = .9; this.zoomBlur = 0; this.white = 0; this.vig = .55;
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  },
  resize(w, h) {
    const cw = Math.max(320, Math.round(w)), ch = Math.max(200, Math.round(h)), rw = Math.round(cw * this.scale), rh = Math.round(ch * this.scale);
    if (this.rw === rw && this.rh === rh && this.canvas.width === cw && this.canvas.height === ch) return;
    this.canvas.width = cw; this.canvas.height = ch; this.rw = rw; this.rh = rh;
    [this.ms, this.res, this.half, this.shaftA, this.shaftB, ...(this.mips || [])].forEach(t => GLX.free(t));
    const gl = GLX.gl; this.ms = GLX.targetMS(rw, rh, this.samples); this.res = GLX.target(rw, rh, { depth: true });
    this.half = GLX.target(rw >> 1, rh >> 1, { fmt: gl.RGBA16F }); const q = 3; this.shaftA = GLX.target(rw / q | 0, rh / q | 0); this.shaftB = GLX.target(rw / q | 0, rh / q | 0);
    this.mips = []; for (let i = 1; i <= 6; i++) this.mips.push(GLX.target(Math.max(2, rw >> i), Math.max(2, rh >> i)));
  },
  tri(prog, t) { const gl = GLX.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : this.canvas.width, t ? t.h : this.canvas.height); gl.useProgram(prog.p); gl.bindVertexArray(this.vaoNone); },
  invert(m) { // general 4x4 inverse
    const a = m, o = new Float32Array(16), b = [];
    const s = (i, j, k, l) => a[i] * a[j] - a[k] * a[l];
    b[0] = s(0, 5, 1, 4); b[1] = s(0, 6, 2, 4); b[2] = s(0, 7, 3, 4); b[3] = s(1, 6, 2, 5); b[4] = s(1, 7, 3, 5); b[5] = s(2, 7, 3, 6);
    b[6] = s(8, 13, 9, 12); b[7] = s(8, 14, 10, 12); b[8] = s(8, 15, 11, 12); b[9] = s(9, 14, 10, 13); b[10] = s(9, 15, 11, 13); b[11] = s(10, 15, 11, 14);
    const d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]);
    o[0] = (a[5] * b[11] - a[6] * b[10] + a[7] * b[9]) * d; o[1] = (a[2] * b[10] - a[1] * b[11] - a[3] * b[9]) * d; o[2] = (a[13] * b[5] - a[14] * b[4] + a[15] * b[3]) * d; o[3] = (a[10] * b[4] - a[9] * b[5] - a[11] * b[3]) * d;
    o[4] = (a[6] * b[8] - a[4] * b[11] - a[7] * b[7]) * d; o[5] = (a[0] * b[11] - a[2] * b[8] + a[3] * b[7]) * d; o[6] = (a[14] * b[2] - a[12] * b[5] - a[15] * b[1]) * d; o[7] = (a[8] * b[5] - a[10] * b[2] + a[11] * b[1]) * d;
    o[8] = (a[4] * b[10] - a[5] * b[8] + a[7] * b[6]) * d; o[9] = (a[1] * b[8] - a[0] * b[10] - a[3] * b[6]) * d; o[10] = (a[12] * b[4] - a[13] * b[2] + a[15] * b[0]) * d; o[11] = (a[9] * b[2] - a[8] * b[4] - a[11] * b[0]) * d;
    o[12] = (a[5] * b[7] - a[4] * b[9] - a[6] * b[6]) * d; o[13] = (a[0] * b[9] - a[1] * b[7] + a[2] * b[6]) * d; o[14] = (a[13] * b[1] - a[12] * b[3] - a[14] * b[0]) * d; o[15] = (a[8] * b[3] - a[9] * b[1] + a[10] * b[0]) * d;
    return o;
  },
  // Points the follow spot and prepares its shadow camera.
  spot(p, target, half, col) {
    const d = V.norm(V.sub(target, p)); F.set('uSpotP', ...p, 1); F.set('uSpotD', ...d, Math.cos(half * 1.12)); F.set('uSpotC', ...col, Math.cos(half * .86));
    this.spotVP = M.mul(M.persp(half * 2.5, 1, 4, 60), M.look(p, target)); F.set('uSpotVP', this.spotVP); this.spotOn = col[0] + col[1] + col[2] > .01;
  },
  sun(dir, hole, col) { // dir toward the sun
    F.set('uSunD', ...dir, 0); F.set('uSunC', ...col, 0); F.set('uHole', ...hole); this.sunOn = hole[2] > .05;
    if (this.sunOn) { const t = [hole[0] - dir[0] * 13 / dir[1], 2.5, hole[1] - dir[2] * 13 / dir[1]], p = V.mad(t, dir, 24); this.sunVP = M.mul(M.ortho(15, 15, 2, 45), M.look(p, t, [0, 0, 1])); F.set('uSunVP', this.sunVP); }
  },
  FACES: [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]],
  SEQ: [4, 0, 4, 1, 4, 2, 4, 3, 4, 5],

  // scene: { cam: {pos, r, u, b, fov, near, far}, drawDepth(vp, light), draw(env, face), blend(), sky }
  frame(scene) {
    const gl = GLX.gl; gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    const bindEnv = () => { GLX.tex(0, gl.TEXTURE_CUBE_MAP, this.env); };
    if (scene.indoor) {
      const depthPass = (t, vp, which) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); scene.drawDepth(vp, which); gl.disable(gl.POLYGON_OFFSET_FILL); };
      F.set('uVP', M.ident()); F.push();
      GLX.tex(1, gl.TEXTURE_2D, null); GLX.tex(4, gl.TEXTURE_2D, null);
      if (this.spotOn) depthPass(this.shSpot, this.spotVP, 0);
      this.tick = (this.tick || 0) + 1; if (this.sunOn && (this.tick % 3 === 0 || !this.sunWas)) depthPass(this.shSun, this.sunVP, 1); this.sunWas = this.sunOn; // slow light, so a third of the frames is enough
      GLX.tex(1, gl.TEXTURE_2D, this.shSpot.depth); GLX.tex(4, gl.TEXTURE_2D, this.shSun.depth); bindEnv();
      const n = scene.envAll ? 6 : 1;
      for (let q = 0; q < n; q++) {
        const f = scene.envAll ? q : this.SEQ[this.envFace = (this.envFace + 1) % this.SEQ.length], [d, up] = this.FACES[f], pp = scene.probe, b = V.mul(d, -1), r = V.norm(V.cross(up, b));
        const vp = M.mul(M.persp(Math.PI / 2, 1, .3, 60), M.view(pp, r, V.cross(b, r), b)); F.set('uVP', vp); const cam = [F.data[F.off.uCam], F.data[F.off.uCam + 1], F.data[F.off.uCam + 2]], w = F.data[F.off.uCam + 3];
        F.set('uCam', ...pp, w); F.push(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.envT.fb); gl.viewport(0, 0, this.ENV, this.ENV); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        this.skyPass(vp, scene); scene.draw(true, f); F.set('uCam', ...cam, w);
        GLX.tex(0, gl.TEXTURE_CUBE_MAP, this.env); gl.copyTexSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, 0, 0, 0, 0, 0, this.ENV, this.ENV);
      }
      gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    }
    if (scene.outdoor) {
      const t = this.shSun; F.set('uVP', M.ident()); F.push(); GLX.tex(4, gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); gl.clear(gl.DEPTH_BUFFER_BIT); scene.drawDepth(scene.sunVP); GLX.tex(1, gl.TEXTURE_2D, this.shSpot.depth); GLX.tex(4, gl.TEXTURE_2D, t.depth);
      if (scene.envOnce) { for (let f = 0; f < 6; f++) { const [d, up] = this.FACES[f], b = V.mul(d, -1), r = V.norm(V.cross(up, b)), vp = M.mul(M.persp(Math.PI / 2, 1, .3, 60), M.view(scene.cam.pos, r, V.cross(b, r), b)); F.set('uCam', ...scene.cam.pos, scene.time); F.set('uVP', vp); F.push(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.envT.fb); gl.viewport(0, 0, this.ENV, this.ENV); gl.clearColor(.30, .24, .22, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); this.skyPass(vp, scene); GLX.tex(0, gl.TEXTURE_CUBE_MAP, this.env); gl.copyTexSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, 0, 0, 0, 0, 0, this.ENV, this.ENV); } gl.generateMipmap(gl.TEXTURE_CUBE_MAP); }
      GLX.tex(0, gl.TEXTURE_CUBE_MAP, this.env);
    }
    const c = scene.cam, proj = M.persp(c.fov, this.rw / this.rh, c.near, c.far), vp = M.mul(proj, M.view(c.pos, c.r, c.u, c.b)); this.vp = vp; this.proj = proj; const ivp = this.invert(vp);
    F.set('uVP', vp); F.set('uCam', ...c.pos, scene.time); F.push();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.fb); gl.viewport(0, 0, this.rw, this.rh); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    scene.draw(false, -1); this.skyPass(vp, scene, ivp);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); scene.blend(proj); gl.disable(gl.BLEND); gl.depthMask(true);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.res.fb);
    gl.blitFramebuffer(0, 0, this.rw, this.rh, 0, 0, this.rw, this.rh, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, this.rw, this.rh, 0, 0, this.rw, this.rh, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST);
    const T = (u, t) => GLX.tex(u, gl.TEXTURE_2D, t), go = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (scene.indoor) {
      T(5, this.res.depth); this.tri(this.pShaft, this.shaftA); gl.uniformMatrix4fv(this.pShaft.u.uIVP, false, ivp); go();
      { T(5, this.shaftA.tex); this.tri(this.pBlur, this.shaftB); gl.uniform2f(this.pBlur.u.uD, 1.4 / this.shaftA.w, 0); go(); T(5, this.shaftB.tex); this.tri(this.pBlur, this.shaftA); gl.uniform2f(this.pBlur.u.uD, 0, 1.4 / this.shaftA.h); go(); }
    } else { gl.bindFramebuffer(gl.FRAMEBUFFER, this.shaftA.fb); gl.clear(gl.COLOR_BUFFER_BIT); }
    // Bloom chain.
    { const m = this.mips[0]; T(5, this.res.tex); this.tri(this.pDown, m); gl.uniform2f(this.pDown.u.uD, .5 / m.w, .5 / m.h); gl.uniform1f(this.pDown.u.uT, 0); go(); }
    // Half-res depth of field reads the first mip.
    T(5, this.mips[0].tex); T(6, this.res.depth); this.tri(this.pDof, this.half); gl.uniform4f(this.pDof.u.uF, this.focus, this.dof * (scene.dofk || 1), c.near, c.far); gl.uniform2f(this.pDof.u.uD, .0125 * this.rh / this.rw, .0125); go();
    // Threshold into mip 1, then upsample additively.
    T(5, this.mips[0].tex); this.tri(this.pDown, this.mips[1]); gl.uniform2f(this.pDown.u.uD, .5 / this.mips[1].w, .5 / this.mips[1].h); gl.uniform1f(this.pDown.u.uT, 1.1); go();
    for (let i = 2; i < this.mips.length; i++) { T(5, this.mips[i - 1].tex); this.tri(this.pDown, this.mips[i]); gl.uniform2f(this.pDown.u.uD, .5 / this.mips[i].w, .5 / this.mips[i].h); gl.uniform1f(this.pDown.u.uT, 0); go(); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.mips.length - 1; i > 1; i--) { T(5, this.mips[i].tex); this.tri(this.pUp, this.mips[i - 1]); gl.uniform2f(this.pUp.u.uD, 1.2 / this.mips[i].w, 1.2 / this.mips[i].h); go(); }
    gl.disable(gl.BLEND);
    T(5, this.res.tex); T(6, this.shaftA.tex); T(7, this.half.tex); T(8, this.mips[1].tex); this.tri(this.pFinal, null);
    const g = this.pFinal.u; gl.uniform4f(g.uG, this.exposure, this.bloom * .16, this.vig, this.fade); gl.uniform4f(g.uG2, .006, this.zoomBlur, 4, this.white); go();
    gl.enable(gl.DEPTH_TEST);
  },
  skyPass(vp, scene, ivp) { if (!scene.sky) return; const gl = GLX.gl; gl.useProgram(this.pSky.p); gl.bindVertexArray(this.vaoNone); gl.uniformMatrix4fv(this.pSky.u.uIVP, false, ivp || this.invert(vp)); gl.depthMask(false); gl.depthFunc(gl.LEQUAL);
    // The triangle sits at z = 0 in clip space; push it to the far plane through the depth range.
    gl.depthRange(1, 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthRange(0, 1); gl.depthMask(true); },
};
