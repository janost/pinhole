// Please hold. King Canute stops the sea for as long as you press, and the sea does not go away. It waits, standing up.
//   story.js      what happens when          sea.js     sky, sand and water
//   bay.js        who is in the water        king.js    the king, his cloak, his crown
//   creatures.js  what they look like        spray.js   drops, mist, gulls, bubbles
//   lens.js       after the picture          sound.js   the hold music
import { kit, V, M, clamp, smooth, lerp } from './gl.js';
import { waveFS, noiseFS, causticFS, seaFS } from './sea.js';
import { bay } from './bay.js';
import { king } from './king.js';
import { story } from './story.js';
import { spray } from './spray.js';
import { sound } from './sound.js';
import { settleFS, downFS, upFS, beamFS, showFS } from './lens.js';

const $ = id => document.getElementById(id), canvas = $('c'), sayBox = $('say'), hint = $('hint'), button = $('sound');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
if (gl && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) begin(); else document.body.className = 'nogl';

async function begin() {
  gl.getExtension('OES_texture_float_linear');
  const K = kit(gl), S = { sun: [.17, .135, -1], t: 0, still: matchMedia('(prefers-reduced-motion: reduce)').matches }, tale = story(S), noises = sound();
  const P = {
    caustic: K.program('caustic', '', causticFS), sea: K.program('sea', '', seaFS), settle: K.program('settle', '', settleFS),
    down: K.program('down', '', downFS), up: K.program('up', '', upFS), beam: K.program('beam', '', beamFS), show: K.program('show', '', showFS),
  };
  const wet = bay(K);
  const tile = (fs, size, format) => { const t = K.target(size, size, format, { repeat: true, mips: true }); K.full(K.program('tile', '', fs), t, { uSize: [size, size] }); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); return t.tex; };
  const wave = tile(waveFS, 512, 'rgba16f'), noise = tile(noiseFS, 256, 'rgba8'), caustic = K.target(256, 256, 'rgba8', { repeat: true, mips: true });
  const man = king(K), foam = spray(K);

  // ── size: starts small, and grows only while the graphics chip has time to spare ──
  const coarse = matchMedia('(pointer: coarse)').matches, STEPS = [1, .87, .76, .66, .57, .5, .43, .37, .32], clock = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let W, H, T = null, step = 0, lastVP = null, carry = null, since = 0, late = 0, busy = 0, asked = null, ceiling = 0;
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(2, Math.round(innerWidth * dpr)); canvas.height = Math.max(2, Math.round(innerHeight * dpr));
    W = Math.max(16, Math.round(canvas.width * STEPS[step])); H = Math.max(16, Math.round(canvas.height * STEPS[step]));
    if (T) { carry?.free(); carry = T.last[frame & 1]; for (const k in T) [T[k]].flat().forEach(t => t !== carry && t.free()); }
    const small = i => K.target(Math.max(1, W >> i), Math.max(1, H >> i), 'rgba16f');
    T = { things: K.target(W, H, 'rgba16f', { depth: true, nearest: true }), king: K.target(W >> 1, H >> 1, 'rgba16f', { depth: true }), now: K.target(W, H, 'rgba16f', { depth: true, nearest: true }),
      last: [0, 1].map(() => K.target(W, H, 'rgba16f')), down: [1, 2, 3, 4, 5, 6].map(small), up: [1, 2, 3, 4, 5].map(small), beam: small(2) };
    since = 0; late = 0; busy = 0;
  }
  let frame = 0;
  { const px = innerWidth * innerHeight * Math.min(devicePixelRatio || 1, 2) ** 2; while (step < STEPS.length - 1 && px * STEPS[step] ** 2 > (coarse ? 3.6e5 : 5.2e5)) step++; }
  size(); addEventListener('resize', size);
  function pace(ms) {
    if (clock && asked && gl.getQueryParameter(asked, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(clock.GPU_DISJOINT_EXT)) { const g = gl.getQueryParameter(asked, gl.QUERY_RESULT) / 1e6; busy = busy ? lerp(busy, g, .12) : g; } gl.deleteQuery(asked); asked = null; }
    if (++since < 25 || ms > 250) return;
    late = lerp(late, ms > 21 ? 1 : 0, .06);
    if ((late > .65 && !(busy > 0 && busy < 10) || busy > 17) && step < STEPS.length - 1) { ceiling = Math.max(ceiling, step + 1); step++; size(); }
    else if (since > 70 && busy > 0 && busy < 8.5 && step > ceiling) { step--; size(); }
  }

  // ── the hand ──
  // A phone only allows sound once a finger has been lifted, so there the first tap is spent on being connected.
  S.gate = coarse;
  const aim = e => { S.point = [clamp(e.clientX / innerWidth * 2 - 1, -1, 1), clamp(1 - e.clientY / innerHeight * 2, -1, 1)]; };
  let finger = null;
  const down = () => { if (S.gate) return; noises.start(S); button.classList.add('on'); tale.press(); }, up = () => { finger = null; tale.release(); }, connect = () => { S.gate = false; S.since = 0; S.say = null; noises.start(S); button.classList.add('on'); };
  canvas.addEventListener('pointerdown', e => { if (finger !== null || e.button) return; finger = e.pointerId; aim(e); try { canvas.setPointerCapture(e.pointerId); } catch { } down(); });
  addEventListener('pointermove', e => { if (finger === null || e.pointerId === finger) aim(e); });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerId !== finger) return; if (S.gate && n === 'pointerup') connect(); else if (e.pointerType !== 'mouse') noises.wake(); up(); });
  addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && e.target !== button && !e.repeat) { e.preventDefault(); S.gate ? connect() : down(); } });
  addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') up(); });
  addEventListener('contextmenu', e => e.preventDefault()); addEventListener('blur', up);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { up(); noises.sleep(); } else noises.wake(); });
  button.addEventListener('click', () => { noises.mute(noises.on); button.textContent = noises.on ? 'sound on' : 'sound off'; });
  canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => location.reload());
  tale.on(what => noises.event(what));

  let spoken = null, patience = 0;
  function speak(dt) {
    if (S.say !== spoken) { spoken = S.say; if (spoken) { sayBox.textContent = spoken; sayBox.className = (S.mode === 'idle' && !S.floods && !S.gate ? 'title' : '') + ' on'; } else sayBox.classList.remove('on'); }
    patience = S.mode === 'idle' && !S.held && !S.gate ? patience + dt : 0; hint.classList.toggle('on', patience > 4.5);
  }

  // let the shaders compile without freezing the page, if the browser can
  sayBox.textContent = 'Connecting you.'; const slowLoad = setTimeout(() => sayBox.classList.add('on'), 700);
  const par = gl.getExtension('KHR_parallel_shader_compile'), all = [...Object.values(P), ...Object.values(wet.prog), man.prog, ...foam.progs];
  if (par) while (!all.every(p => gl.getProgramParameter(p.p, par.COMPLETION_STATUS_KHR))) await new Promise(r => setTimeout(r, 30));
  all.forEach(p => p.ready());
  for (let i = 0; i < 90; i++) { S.t += 1 / 60; man.sew(S, 1 / 60); }
  clearTimeout(slowLoad); sayBox.classList.remove('on');

  const NEAR = .2, FAR = 5000, zy = (FAR + NEAR) / (FAR - NEAR), zx = -2 * FAR * NEAR / (FAR - NEAR);
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  let before = 0;
  S.fade = 0;

  function tick(now) {
    requestAnimationFrame(tick);
    const ms = before ? now - before : 16, dt = clamp(ms / 1000, .001, .05); before = now; S.t += dt; S.aspect = W / H; pace(ms);
    for (let i = S.skip || 1; i--;) tale.update(dt); S.skip = 0;
    S.fade = Math.min(1, S.fade + dt * .8); speak(dt); noises.update(dt);

    const fwd = V.norm(V.sub(S.look, S.cam)), right = V.norm(V.cross(fwd, [0, 1, 0])), over = V.cross(right, fwd);
    const ty = Math.tan(S.fov * Math.PI / 360), tx = ty * W / H, j = frame % 16 + 1, jx = (halton(j, 2) - .5) * 2 / W, jy = (halton(j, 3) - .5) * 2 / H;
    const view = new Float32Array([right[0], over[0], -fwd[0], 0, right[1], over[1], -fwd[1], 0, right[2], over[2], -fwd[2], 0, -V.dot(right, S.cam), -V.dot(over, S.cam), V.dot(fwd, S.cam), 1]);
    const proj = (a, b) => M.mul(new Float32Array([1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, a, b, -zy, -1, 0, 0, zx, 0]), view), VP = proj(jx, jy), VP0 = proj(0, 0);
    const sun = V.norm(S.sun), far = V.add(S.cam, V.mul(sun, 1000)), clip = [0, 1, 3].map(r => VP0[r] * far[0] + VP0[4 + r] * far[1] + VP0[8 + r] * far[2] + VP0[12 + r]);
    const lit = Math.min(1, S.H * .1);
    const U = {
      uCam: S.cam, uRight: right, uUp: over, uFwd: fwd, uLens: [tx, ty, jx * tx, jy * ty], uRes: [W, H], uVP: VP, uT: S.t, uZ: [zx, zy], uSun: sun,
      uSea: [S.H, S.D, S.lean, S.coveX], uSea2: [S.cove, S.coveW, S.foam, S.calm], uHand: S.hand, uLight: [sun[1], S.dusk, S.murk, S.inner], uUnder: S.under, uAll: S.under * .30, uWet: S.wet, uQuiet: S.near,
      uWave: wave, uNoise: noise, uCaustic: caustic, uDither: (frame * .61803) % 1, uLastVP: lastVP || VP0, uEye: S.eye, uEyeAt: [-1, -.020, .287],
    };
    S.glow = [.05 * lit, .30 * lit, .27 * lit];

    K.full(P.caustic, caustic, { uSize: [256, 256], uT: S.t }); gl.bindTexture(gl.TEXTURE_2D, caustic.tex); gl.generateMipmap(gl.TEXTURE_2D);
    const q = clock && !asked ? gl.createQuery() : null; if (q) gl.beginQuery(clock.TIME_ELAPSED_EXT, q);
    // everything in the water, as seen through its face
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.clearColor(0, 0, 0, 0);
    wet.update(S, dt); man.sew(S, dt);
    K.into(T.things); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (S.H > .5) wet.draw(U, S.near);
    gl.flush();                                              // several short jobs, so the rest of the desktop gets a turn
    // the king upside down, for the wet sand
    K.into(T.king); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (!S.under) man.draw(U, S, 1);
    const last = carry || T.last[frame & 1], next = T.last[1 - (frame & 1)];
    gl.depthFunc(gl.ALWAYS); K.full(P.sea, T.now, U, { uThings: T.things, uLast: last, uKing: T.king }); gl.flush();
    gl.depthFunc(gl.LESS); man.draw(U, S, 0); foam.draw(U, S, Math.round(clamp(W * H / 9e5, .35, 1) * 24000));
    gl.disable(gl.DEPTH_TEST);
    K.full(P.settle, next, U, { uNow: T.now, uLast: last, uKeep: lastVP ? .9 : 0 }); if (carry) { carry.free(); carry = null; }

    let src = next; for (const d of T.down) { K.full(P.down, d, { uSrc: src, uStep: [.5 / d.w, .5 / d.h] }); src = d; }
    for (let i = 4; i >= 0; i--) { const d = T.up[i], s = i === 4 ? T.down[5] : T.up[i + 1]; K.full(P.up, d, { uSrc: s, uAdd: T.down[i], uStep: [1 / s.w, 1 / s.h], uSize: [d.w, d.h] }); }
    K.full(P.beam, T.beam, { uSrc: T.down[2], uSize: [T.beam.w, T.beam.h], uSunAt: [clip[0] / clip[2] * .5 + .5, clip[1] / clip[2] * .5 + .5, smooth(.1, .6, V.dot(sun, fwd)) * .20, S.under ? .25 : lerp(.9, .30, clamp(S.H / 20))] });
    K.full(P.show, null, { uPic: next, uBloom: T.up[0], uBeam: T.beam, uNoise: noise, uSize: [canvas.width, canvas.height], uTexel: [1 / W, 1 / H], uT: S.t, uFade: smooth(0, 1, S.fade), uGain: S.gain, uDrops: S.drops, uAspect: W / H, uWhite: S.white });
    if (q) { gl.endQuery(clock.TIME_ELAPSED_EXT); asked = q; } gl.flush();
    lastVP = VP0; frame++;
  }
  requestAnimationFrame(tick);
  if (location.hash === '#lab') globalThis.sea = Object.assign(S, { tale, noises, gl, bay: wet, pace: () => [step, W, H, busy, late], freeze: n => { ceiling = step = n; size(); } });
}
