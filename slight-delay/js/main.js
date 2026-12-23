import { canvas, gl, program, texture, target, msaaTarget, bind, freeTarget, fullscreen, FULL_VS, mesh, M } from './gl.js';
import { station, lamps } from './build.js';
import { person } from './people.js';
import { crowd, KINDS } from './crowd.js';
import * as SH from './shaders.js';
import { emission, baseLevel, T_END, CUE, BEAT } from './score.js';
import { train } from './train.js';
import { signTextures, SIGN_W, SIGN_H } from './sign.js';
import { posters } from './posters.js';
import { autopilot, lineAt, LINES, STOPS } from './story.js';
import * as snd from './sound.js';

await document.fonts.load('40px Hammersmith').catch(() => {});

// Packed floats where the GPU can draw to them, half floats where it can't.
const HDR = gl.getExtension('EXT_color_buffer_float') ? 'r11' : (gl.getExtension('EXT_color_buffer_half_float'), 'rgba16f');
const SMALL = matchMedia('(pointer: coarse)').matches;
gl.getExtension('OES_texture_float_linear');

const P = {
  static: program('static', SH.STATIC_VS, SH.STATIC_FS),
  person: program('person', SH.PERSON_VS, SH.PERSON_FS),
  lampStatic: program('lampStatic', SH.LAMPSH_STATIC_VS, SH.NULL_FS),
  lampPerson: program('lampPerson', SH.LAMPSH_PERSON_VS, SH.NULL_FS),
  sunStatic: program('sunStatic', SH.SUNSH_STATIC_VS, SH.SUNSH_STATIC_FS),
  sunPerson: program('sunPerson', SH.SUNSH_PERSON_VS, SH.NULL_FS),
  train: program('train', SH.TRAIN_VS, SH.TRAIN_FS),
  her: program('her', SH.HER_VS, SH.HER_FS),
  sign: program('sign', SH.SIGN_VS, SH.SIGN_FS),
  lampTrain: program('lampTrain', SH.LAMPSH_TRAIN_VS, SH.SEEN_FS),
  lampHer: program('lampHer', SH.LAMPSH_HER_VS, SH.SEEN_FS),
  sunTrain: program('sunTrain', SH.SUNSH_TRAIN_VS, SH.SEEN_FS),
  sunHer: program('sunHer', SH.SUNSH_HER_VS, SH.SEEN_FS),
  fog: program('fog', FULL_VS, SH.FOG_FS),
  denoise: program('denoise', FULL_VS, SH.DENOISE_FS),
  comp: program('comp', FULL_VS, SH.COMPOSITE_FS),
  down: program('down', FULL_VS, SH.BLOOM_DOWN_FS),
  up: program('up', FULL_VS, SH.BLOOM_UP_FS),
  final: program('final', FULL_VS, SH.FINAL_FS),
};

/* ---- World -------------------------------------------------------------- */

const LAYOUT = [4, 4, 4];
const world = mesh(station());
const folk = KINDS.map(k => [1, 1.9, 3.4, 6].map(q => mesh(person(k, q), LAYOUT)));
const express = mesh(train());
const herMesh = mesh(person('her', .62));
const HER_COLS = [0xd01c5a, 0xd01c5a, 0xd01c5a, 0];
const people = crowd();
const scratch = KINDS.map((_, i) => [0, 1, 2, 3].map(() => new Float32Array(people[i].length)));
const counts = KINDS.map(() => [0, 0, 0, 0]);

const lampArr = new Float32Array(SH.NL * 4);
lamps.forEach((l, i) => lampArr.set(l, i * 4));

// Which six lamps matter to each 4 m square of floor.
const cells = new Uint8Array(34 * 63 * 4).fill(255);
for (let z = 0; z < 63; z++) for (let x = 0; x < 17; x++) {
  const cx = -34 + x * 4 + 2, cz = -200 + z * 4 + 2;
  lamps.map((l, k) => [Math.hypot(l[0] - cx, l[2] - cz), k]).sort((a, b) => a[0] - b[0]).slice(0, 6)
    .forEach(([, k], i) => { cells[(z * 34 + x + (i > 3 ? 17 : 0)) * 4 + (i & 3)] = k; });
}
const T = {
  cells: texture(34, 63, 'rgba8ui', { filter: gl.NEAREST, data: cells }),
  emit: texture(SH.EMIT_W, SH.NL * SH.EMIT_ROWS, 'r11', { data: emission() }),
  torch: texture(SH.TORCH_W, 2, 'rgba16fUp', { wrap: gl.REPEAT }),
  white: texture(1, 1, 'rgba8', { data: new Uint8Array([200, 190, 160, 255]) }),
};
T.poster = posters();
T.sign = signTextures();
const lampSh = target(null, texture(2048, 2048, 'depth', { compare: true }));
const SUN_RES = SMALL ? 2048 : 4096, sunSh = target(null, texture(SUN_RES, SUN_RES, 'depth', { compare: true }));

const SUN = (d => { const l = Math.hypot(...d); return d.map(x => x / l); })([-.50, .47, -.74]);
const sunM = (() => {
  const z = SUN, x0 = [-z[2], 0, z[0]], l = Math.hypot(...x0), x = x0.map(q => q / l), y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const v = M.view([0, 0, -30], x, y, z);
  return M.mul(M.ortho(-78, 78, -52, 52, -130, 130), v);
})();

/* ---- State -------------------------------------------------------------- */

const S = {
  t: -1, mph: 10, invC: 1 / 4.4704, tTrain: CUE.train, tBrolly: CUE.brolly, tSun: CUE.sun, tHats: CUE.hats, tRun: CUE.run, tSign: [6, 21], meet: [3.35, 0, 1.15], beat: BEAT,
  cam: { p: [2.6, 1.68, 11], yaw: -.06, pitch: .05, fov: 62 },
  torchPos: [3, 1.2, 10.4], scale: 1, frame: 0, reset: 1, fade: 1, dt: 1 / 60,
};

function common(p, eye = S.cam.p) {
  p.use().f('uT', S.t).f('uInvC', S.invC).f('uTEnd', T_END - .1).f('uEye', ...eye).f('uSun', ...SUN).f('uTSun', S.tSun).f('uTBrolly', S.tBrolly)
    .f('uTTrain', S.tTrain).f('uTHats', S.tHats).f('uBeat', S.beat).v4('uLamp', lampArr).tex('uEmit', T.emit).tex('uTorch', T.torch).m4('uSunM', sunM)
    .f('uTorchPos', ...S.torchPos, 0)
    .f('uTRun', S.tRun).f('uRunFrom', 6.0, 0, -31.7).f('uRunTo', ...S.meet).v4('uHerCols', HER_COLS).f('uEyeReal', ...S.cam.p);
  return p;
}
const withShadows = p => p.tex('uLampSh', lampSh.depth).tex('uSunSh', sunSh.depth);

/* ---- Targets ------------------------------------------------------------ */

let R = null;
function resize() {
  const iw = innerWidth, ih = innerHeight, k = Math.max(Math.min(devicePixelRatio || 1, 2) * S.scale, 300 / Math.min(iw, ih));
  const w = Math.round(iw * k), h = Math.round(ih * k);
  if (R && R.w === w && R.h === h) return;
  if (R) [R.ms, R.scene, R.refl, R.fogA, R.fogB, R.fogC, R.hdr, ...R.bloom].forEach(freeTarget);
  canvas.width = w; canvas.height = h;
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  const fw = Math.ceil(w * .36), fh = Math.ceil(h * .36), rw = Math.ceil(w * .45), rh = Math.ceil(h * .45);
  R = {
    w, h,
    ms: msaaTarget(w, h, samples, HDR === 'r11' ? gl.R11F_G11F_B10F : gl.RGBA16F),
    scene: target(texture(w, h, HDR), texture(w, h, 'depth', { filter: gl.NEAREST })),
    refl: target(texture(rw, rh, HDR), texture(rw, rh, 'depth', { filter: gl.NEAREST })),
    fogA: target(texture(fw, fh, 'rgba16f')), fogC: target(texture(fw, fh, 'rgba16f')), fogB: target(texture(fw, fh, 'rgba16f')),
    hdr: target(texture(w, h, HDR)),
    bloom: [],
  };
  for (let i = 0, bw = w >> 1, bh = h >> 1; i < 6 && bw > 8 && bh > 8; i++, bw >>= 1, bh >>= 1) R.bloom.push(target(texture(bw, bh, HDR)));
  S.reset = 1;
}

/* ---- Drawing ------------------------------------------------------------ */

function sortPeople(vp, eye) {
  for (let k = 0; k < KINDS.length; k++) {
    const src = people[k], c = counts[k]; c.fill(0);
    for (let i = 0; i < src.length; i += 12) {
      const x = src[i], z = src[i + 1];
      const w = vp[3] * x + vp[7] * 1.1 + vp[11] * z + vp[15];
      if (w < -1.5) continue;
      const cx = vp[0] * x + vp[4] * 1.1 + vp[8] * z + vp[12];
      if (Math.abs(cx) > w + 3) continue;
      const d = Math.hypot(x - eye[0], z - eye[2], 1.1 - eye[1]), l = d < 6 ? 0 : d < 17 ? 1 : d < 38 ? 2 : 3;
      scratch[k][l].set(src.subarray(i, i + 12), c[l]++ * 12);
    }
  }
}

const bare = gl.createVertexArray();
S.home = [2.6, 1.68, 10.9];
const signAt = () => ({ p: [2.6, 7.4 + (1 - Math.min(1, R.w / R.h / 1.25)) * 1.6, -7], w: 11.5 });

function drawScene(vp, eye, mirror) {
  const horizon = .5 + .5 * Math.tan(-S.cam.pitch) / Math.tan(S.fovy / 2);
  const setup = p => withShadows(common(p, eye)).m4('uVP', vp).tex('uCells', T.cells).tex('uRefl', mirror ? T.white : R.refl.color).tex('uFogPrev', mirror ? T.white : R.fogC.color)
    .tex('uPoster', T.poster).f('uScreen', 1 / R.w, 1 / R.h, mirror ? 1 : 0, horizon);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  setup(P.person).f('uHer', 0);
  for (let k = 0; k < KINDS.length; k++) for (let l = 0; l < 4; l++) folk[k][mirror ? Math.min(3, l + 1) : l].drawInstances(scratch[k][l].subarray(0, counts[k][l] * 12), counts[k][l]);
  setup(P.static);
  world.draw();
  if (S.t > S.tTrain - 8) {
    setup(P.train);
    for (const b of [1, -1]) { P.train.f('uBranch', b); express.draw(); }
    setup(P.her).f('uHer', 1);
    for (const b of [0, 1, 2]) { P.her.f('uBranch', b); herMesh.draw(); }
  }
  if (S.t > S.tSign[0] && S.t < S.tSign[1] + 16) {
    // The S hangs twice as far away and is twice as big, so it only looks like part of the word, and it arrives late.
    const at = signAt(), E = S.home;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    setup(P.sign).f('uSize', at.w, at.w * SIGN_H / SIGN_W).f('uSignT', ...S.tSign).f('uGain', 1);
    P.sign.f('uAt', ...at.p, 1).tex('uTex', T.sign.rest); gl.bindVertexArray(bare); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    P.sign.f('uAt', ...at.p.map((v, i) => E[i] + (v - E[i]) * 2), 2).tex('uTex', T.sign.s); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND); gl.depthMask(true);
  }
  gl.disable(gl.DEPTH_TEST);
}

function lampShadows(list) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, lampSh.fb);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.SCISSOR_TEST);
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
  for (const k of list) {
    const x = (k & 7) * 256, y = (k >> 3) * 256, L = lamps[k];
    gl.viewport(x, y, 256, 256); gl.scissor(x, y, 256, 256); gl.clear(gl.DEPTH_BUFFER_BIT);
    common(P.lampPerson).f('uL', ...L);
    for (let j = 0; j < KINDS.length; j++) {
      const src = people[j], out = scratch[j][0]; let n = 0;
      for (let i = 0; i < src.length; i += 12) if (Math.hypot(src[i] - L[0], src[i + 1] - L[2]) < 17) out.set(src.subarray(i, i + 12), n++ * 12);
      folk[j][2].drawInstances(out.subarray(0, n * 12), n);
    }
    if (S.t > S.tTrain - 4 && L[0] > -8 && L[0] < 22) { common(P.lampTrain).f('uL', ...L).f('uBranch', 1); express.draw(); }
    if (S.t > S.tTrain && Math.hypot(L[0] - 2.4, L[2] - 8.7) < 16) { common(P.lampHer).f('uL', ...L).f('uBranch', 0); herMesh.draw(); }
  }
  gl.disable(gl.SCISSOR_TEST); gl.disable(gl.POLYGON_OFFSET_FILL);
}

function sunShadows() {
  bind(sunSh); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
  common(P.sunStatic); world.draw();
  common(P.sunPerson);
  for (let j = 0; j < KINDS.length; j++) folk[j][2].drawInstances(people[j], people[j].length / 12);
  if (S.t > S.tTrain) { common(P.sunTrain).f('uBranch', 1); express.draw(); common(P.sunHer).f('uBranch', 0); herMesh.draw(); }
}

const pick = new Float32Array(14 * 4);
function pickLamps(eye, fwd) {
  // The dozen lamps that matter most to the air in view, faded so that swaps don't show.
  const s = lamps.map((l, k) => {
    const d = [l[0] - eye[0], l[1] - eye[1], l[2] - eye[2]], r = Math.hypot(...d), a = (d[0] * fwd[0] + d[1] * fwd[1] + d[2] * fwd[2]) / r;
    return [(a > .3 ? 1 : .25 + .75 * Math.max(0, (a + .6) / .9)) * 10 / (4 + r), k];
  }).sort((a, b) => b[0] - a[0]);
  const n = 12, cut = s[n][0];
  for (let i = 0; i < n; i++) { pick[i * 4] = s[i][1]; pick[i * 4 + 1] = Math.min(1, (s[i][0] - cut) / (cut * .18)); }
  return n;
}

// The air is thick on the platform and thins out for the view from above.
const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const fogAt = t => 1 - .86 * ramp(CUE.brolly - 7, CUE.brolly - 1, t) * (1 - ramp(CUE.sun - 2, CUE.sun + 12, t)) - .35 * ramp(CUE.sun, CUE.sun + 12, t);
let prevVP = null;

function render() {
  resize();
  const { p: eye, yaw, pitch } = S.cam, aspect = R.w / R.h;
  // Keep the horizontal view wide enough on a phone held upright.
  S.fovy = 2 * Math.atan(Math.tan(S.cam.fov * Math.PI / 360) * Math.max(1, Math.min(1.35, .95 / aspect)));
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const fwd = [sy * cp, sp, -cy * cp], x = [cy, 0, sy], up = [-sy * sp, cp, cy * sp], back = fwd.map(q => -q);
  const proj = M.persp(S.fovy, aspect, .1, 1100), vp = M.mul(proj, M.view(eye, x, up, back));
  const flip = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), vpM = M.mul(vp, flip), eyeM = [eye[0], -eye[1], eye[2]];

  if (S.frame === 0 || S.jumped) { lampShadows(lamps.map((_, i) => i)); sunShadows(); S.jumped = false; }
  else {
    // One lamp per frame, near ones more often. People move slowly enough not to notice.
    const near = lamps.map((l, i) => [Math.hypot(l[0] - eye[0], l[2] - eye[2]), i]).sort((a, b) => a[0] - b[0]);
    lampShadows([near[S.frame % 3 ? S.frame % 8 : S.frame / 3 % near.length][1]]);
    if (S.t > S.tSun - 1 && S.frame % 3 === 0) sunShadows();
  }
  sortPeople(vp, eye);

  // The mirror image is drawn from below the floor, so its light has further to come, as it should.
  bind(R.refl); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  drawScene(vpM, eyeM, true);

  bind(R.ms); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  drawScene(vp, eye, false);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.scene.fb);
  gl.blitFramebuffer(0, 0, R.w, R.h, 0, 0, R.w, R.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);

  const invVP = M.inv(vp), n = pickLamps(eye, fwd);
  bind(R.fogA);
  withShadows(common(P.fog)).tex('uDepth', R.scene.depth).tex('uPrev', R.fogB.color).m4('uInvVP', invVP).m4('uPrevVP', prevVP || vp).v4('uPick', pick).i('uNPick', n)
    .f('uFrame', S.frame).f('uReset', S.reset).f('uKeep', .88 ** (S.dt * 60)).f('uFogK', fogAt(S.t)).f('uSunFog', 1 - .45 * ramp(CUE.sun + 14, CUE.sun + 30, S.t)).f('uBase', S.t > CUE.brolly - 4 ? baseLevel(CUE.brolly) : baseLevel(20));
  fullscreen();
  bind(R.fogC); P.denoise.use().tex('uSrc', R.fogA.color); fullscreen();
  bind(R.hdr);
  common(P.comp).tex('uScene', R.scene.color).tex('uDepth', R.scene.depth).tex('uFog', R.fogC.color).m4('uInvVP', invVP);
  fullscreen();
  [R.fogA, R.fogB] = [R.fogB, R.fogA];

  P.down.use();
  let src = R.hdr;
  R.bloom.forEach((b, i) => { bind(b); P.down.tex('uSrc', src.color).f('uPx', 1 / src.w, 1 / src.h).f('uFirst', i ? 0 : 1); fullscreen(); src = b; });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  P.up.use();
  for (let i = R.bloom.length - 1; i > 0; i--) { const s = R.bloom[i]; bind(R.bloom[i - 1]); P.up.tex('uSrc', s.color).tex('uAdd', T.black).f('uPx', 1 / s.w, 1 / s.h); fullscreen(); }
  gl.disable(gl.BLEND);

  bind(null);
  P.final.use().tex('uSrc', R.hdr.color).tex('uBloom', R.bloom[0].color).f('uRes', R.w, R.h).f('uTime', S.frame * .137 % 10).f('uExp', 1.28 - .64 * ramp(CUE.sun + 1, CUE.sun + 13, S.t)).f('uFade', S.fade);
  fullscreen();
  prevVP = vp; S.frame++; S.reset = 0;
}
T.black = texture(1, 1, 'rgba8', { data: new Uint8Array([0, 0, 0, 255]) });

/* ---- The hand lamp ------------------------------------------------------ */

// Where the lamp pointed and how bright it was, sixty times a second. The shaders look up the moment the light left.
const logCol = new Float32Array(8); let logged = 0;
const ptr = { x: 0, y: 0, down: false, at: 0, level: 0, flash: 0, touches: new Map() };
function clearTorch() { gl.bindTexture(gl.TEXTURE_2D, T.torch.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SH.TORCH_W, 2, gl.RGBA, gl.FLOAT, new Float32Array(SH.TORCH_W * 8)); logged = Math.floor(S.t * SH.TORCH_RATE); }
function logTorch(dt) {
  const { yaw, pitch, p } = S.cam, tf = Math.tan((S.fovy || 1) / 2), as = R ? R.w / R.h : 1.8;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), f = [sy * cp, sp, -cy * cp], r = [cy, 0, sy], u = [-sy * sp, cp, cy * sp];
  ptr.ax = (ptr.ax || 0) + (ptr.x - (ptr.ax || 0)) * Math.min(1, dt * 16); ptr.ay = (ptr.ay || 0) + (ptr.y - (ptr.ay || 0)) * Math.min(1, dt * 16);
  const kx = ptr.ax * tf * as, ky = ptr.ay * tf, at = f.map((v, i) => p[i] + (v + r[i] * kx + u[i] * ky) * 14);
  const side = Math.min(.55, .3 * as);
  S.torchPos = p.map((v, i) => v + r[i] * side - u[i] * .62 + f[i] * .5);
  const d = at.map((v, i) => v - S.torchPos[i]), l = Math.hypot(...d);
  ptr.level += ((ptr.down && performance.now() - ptr.at > 90 ? 1 : 0) - ptr.level) * Math.min(1, dt * 26);
  ptr.flash = Math.max(0, ptr.flash - dt / .15);
  const cur = [d[0] / l, d[1] / l, d[2] / l, ptr.level > .01 ? ptr.level : 0, ...S.torchPos, ptr.flash > 0 ? 1 : 0], was = ptr.last || cur;
  const now = Math.floor(S.t * SH.TORCH_RATE) + 2, from = Math.max(logged + 1, now - 30);
  gl.bindTexture(gl.TEXTURE_2D, T.torch.tex);
  // Slow frames get the swing in between filled in, so the beam stays one unbroken ribbon.
  for (let c = from; c <= now; c++) if (c >= 0) { const k = (c - from + 1) / (now - from + 1); logCol.set(cur.map((v, i) => i === 7 ? v : was[i] + (v - was[i]) * k)); gl.texSubImage2D(gl.TEXTURE_2D, 0, c % SH.TORCH_W, 0, 1, 2, gl.RGBA, gl.FLOAT, logCol); }
  ptr.last = cur;
  logged = now;
}

/* ---- Walking and looking ------------------------------------------------ */

const walk = { z: 0, v: 0, used: -99, keys: {} }, look = { yaw: 0, pitch: 0 };
function moveCamera(dt) {
  const [x, y, z, yaw, pitch, fov] = autopilot(S.t, innerWidth / innerHeight), high = y > 3;
  const k = (walk.keys.f ? 1 : 0) - (walk.keys.b ? 1 : 0);
  if (k) { walk.v += (k * 8.5 - walk.v) * Math.min(1, dt * 3.5); walk.used = S.t; }
  else walk.v *= Math.exp(-dt * 2.6);
  walk.v = Math.max(-13, Math.min(13, walk.v));
  walk.z -= walk.v * dt;
  // Left alone, you drift back to where the next thing will happen.
  const free = S.t > CUE.walk - 1 && S.t < CUE.train - 15 || S.t > CUE.end;
  if (!free && S.t - walk.used > 4) walk.z -= Math.sign(walk.z) * Math.min(Math.abs(walk.z), Math.min(4.2, Math.abs(walk.z) * .8 + .1) * dt);
  const lo = high ? -10 : -118 - z, hi = high ? 8 : 42 - z;
  if (walk.z < lo) { walk.z = lo; walk.v = 0; } if (walk.z > hi) { walk.z = hi; walk.v = 0; }
  const e = Math.min(1, dt * 3.2);
  look.yaw += (ptr.x * .42 - look.yaw) * e; look.pitch += (ptr.y * .20 - look.pitch) * e;
  const off = high ? 0 : Math.min(1, Math.abs(walk.z) / 6), step = high ? 0 : Math.sin(walk.z * 2.4) * .02 * Math.min(1, Math.abs(walk.v));
  S.cam.p = [x + (2.9 - x) * off, y + step, z + walk.z]; S.cam.yaw = yaw + look.yaw; S.cam.pitch = pitch + look.pitch; S.cam.fov = fov;
}

/* ---- The page round it -------------------------------------------------- */

const $ = id => document.getElementById(id), ui = { sw: $('switch'), plate: $('plate'), text: $('say'), hint: $('hint'), line: $('line'), mph: $('mph'), snd: $('snd') };
let live = false, shown = null, ending = false, stopNow = -1;
const HINT = { lamp: SMALL ? 'Tap for a flash' : 'Click for a flash', walk: SMALL ? 'Two fingers to walk' : 'Scroll or use the arrow keys to walk' };
snd.addAnnouncements(LINES);

STOPS.forEach(([name, t], i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = '<i></i><span></span>'; b.lastChild.textContent = name; b.setAttribute('aria-label', name); b.onclick = () => jump(t); ui.line.append(b); });

function jump(t) {
  S.t = t; walk.z = walk.v = 0; walk.used = -99; S.reset = 1; S.jumped = true; clearTorch(); snd.start(); snd.seek(t); shown = null; ending = false; ui.sw.classList.add('gone'); ui.sw.classList.remove('end');
  if (t < CUE.normal) S.invC = 1 / (S.mph * .44704);
}
ui.sw.onclick = () => {
  snd.start();
  if (ending) {
    // By now the switch works at once.
    snd.seek(1e9); snd.clunk(); ui.sw.classList.remove('on'); S.fade = 0; live = false; ending = false; document.body.classList.remove('live');
    setTimeout(() => ui.sw.classList.add('gone'), 450);
    setTimeout(() => { ui.sw.classList.remove('gone', 'end'); S.t = -1; S.mph = 10; S.invC = 1 / 4.4704; S.reset = 1; S.jumped = true; walk.z = walk.v = 0; clearTorch(); label(); }, 1700);
    return;
  }
  if (live || S.t > -.5) return;
  ui.sw.classList.add('on'); live = true; S.t = 0; S.fade = 1; S.jumped = true; clearTorch();
  snd.seek(0); snd.clunk();
  setTimeout(() => { ui.sw.classList.add('gone'); document.body.classList.add('live'); }, 650);
};
const SPEEDS = [10, 20, 40, 5];
function label() { const n = S.t > CUE.normal ? '670,616,629' : String(S.mph); if (ui.mph.dataset.n !== n) { ui.mph.dataset.n = n; ui.mph.firstElementChild.textContent = n; ui.mph.classList.toggle('long', n.length > 3); ui.mph.setAttribute('aria-label', `Speed of light: ${n} miles an hour. Press to change it.`); } }
ui.mph.onclick = () => { if (S.t > CUE.normal) return; S.mph = SPEEDS[(SPEEDS.indexOf(S.mph) + 1) % SPEEDS.length]; label(); };
ui.snd.onclick = () => { const off = ui.snd.classList.toggle('off'); snd.start(); snd.mute(off); ui.snd.setAttribute('aria-pressed', String(!off)); };

function say() {
  const l = live ? lineAt(S.t) : null;
  if (l !== shown) {
    shown = l; ui.plate.classList.toggle('on', !!l);
    if (l) { ui.text.textContent = l[2]; ui.hint.textContent = l[3] ? HINT[l[3]] : ''; }
  }
  let s = 0; while (s < STOPS.length - 1 && S.t >= STOPS[s + 1][1] - .01) s++;
  if (s !== stopNow) { [...ui.line.children].forEach((b, i) => { b.classList.toggle('done', i < s); b.classList.toggle('now', i === s); }); stopNow = s; }
  if (live && !ending && S.t > CUE.end + 5) { ending = true; ui.sw.classList.add('end'); ui.sw.classList.remove('gone'); }
  label();
}

const place = e => { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = 1 - e.clientY / innerHeight * 2; };
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') ptr.touches.set(e.pointerId, e.clientY);
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  if (ptr.touches.size > 1) { ptr.down = false; return; }
  place(e); if (live) { ptr.down = true; ptr.at = performance.now(); snd.start(); snd.lampOn(); }
});
addEventListener('pointermove', e => {
  if (e.pointerType === 'touch' && ptr.touches.size > 1 && ptr.touches.has(e.pointerId)) { walk.v += (ptr.touches.get(e.pointerId) - e.clientY) * .06; walk.used = S.t; ptr.touches.set(e.pointerId, e.clientY); return; }
  if (e.pointerType !== 'touch' || ptr.touches.has(e.pointerId)) place(e);
});
const up = e => {
  const many = ptr.touches.size > 1; ptr.touches.delete(e.pointerId);
  if (ptr.down && !many && e.type === 'pointerup' && performance.now() - ptr.at < 260) { ptr.flash = 1; snd.flash(); }
  ptr.down = false;
};
addEventListener('pointerup', up); addEventListener('pointercancel', up);
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (!live) return; e.preventDefault(); const d = Math.max(-90, Math.min(90, e.deltaY * (e.deltaMode ? 30 : 1))); walk.v -= d * .028; walk.used = S.t; }, { passive: false });
const KEY = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b' };
addEventListener('keydown', e => { if (KEY[e.code] && live) { walk.keys[KEY[e.code]] = true; e.preventDefault(); } if (e.code === 'KeyM') ui.snd.click(); });
addEventListener('keyup', e => { if (KEY[e.code]) walk.keys[KEY[e.code]] = false; });
addEventListener('blur', () => { walk.keys = {}; ptr.down = false; });
document.addEventListener('visibilitychange', () => { document.hidden ? snd.suspend() : live && snd.resume(); last = 0; });
canvas.addEventListener('webglcontextlost', () => { document.body.classList.add('closed'); });

/* ---- Loop --------------------------------------------------------------- */

let last = 0, slow = 0, fast = 0, avg = 1 / 60, nextUp = 0;
// Holds the frame rate by giving up pixels, and tries for more again now and then.
function pace(dt, now) {
  avg += (dt - avg) * .06;
  slow = avg > .0235 ? slow + 1 : 0; fast = avg < .0178 ? fast + 1 : 0;
  if (slow > 24 && S.scale > .5) { S.scale = Math.max(.5, S.scale * (avg > .04 ? .75 : .87)); slow = 0; avg = 1 / 60; nextUp = now + 15000; }
  else if (fast > 240 && now > nextUp && S.scale < S.maxScale) { S.scale = Math.min(S.maxScale, S.scale * 1.12); fast = 0; nextUp = now + 9000; }
}
S.maxScale = Math.min(1, Math.sqrt(3.2e6 / (innerWidth * innerHeight * Math.min(devicePixelRatio || 1, 2) ** 2)));
S.scale = S.maxScale * .85;
function loop(now) {
  requestAnimationFrame(loop);
  const raw = last ? (now - last) / 1000 : 1 / 60, dt = Math.min(.2, raw); last = now;
  if (raw < .5) pace(raw, now);
  S.dt = dt; if (live) S.t += dt;
  // The next two scenes only work at the posted speed.
  if (S.t > CUE.train - 13 && S.t < CUE.run + 8) S.mph = 10;
  // Light speeds up gradually, so you can watch the present arrive from the edges inward.
  const want = S.t > CUE.normal ? 1 / 299792458 : 1 / (S.mph * .44704);
  S.invC += (want - S.invC) * Math.min(1, dt * (S.t > CUE.normal ? 1.1 : 2.2)); if (S.t > CUE.normal + 6) S.invC = want;
  if (live || S.t < 0) S.fade = Math.min(1, S.fade + dt * .7);
  moveCamera(dt); logTorch(dt); render(); if (live) snd.tick(S.t); say();
  if (S.frame === 3) document.body.classList.add('ready');
}
clearTorch();
requestAnimationFrame(loop);
