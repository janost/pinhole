// Losing the light. The pointer is the light in the picture. The painter (paint.js) keeps painting what the scene looks like in that light.
import { program, surface, grain } from './gl.js';
import { FULL, NOTHING, DIFFERENCE, BRUSHES, STROKE, BRISTLES, SHOW, COPY } from './paint.js';
import { start as startSound } from './sound.js';
import { COMMON } from './scenes/common.js';
import hay from './scenes/hay.js';
import table from './scenes/table.js';
import suns from './scenes/suns.js';
import rain from './scenes/rain.js';
import sea from './scenes/sea.js';
import pond from './scenes/pond.js';
import snow from './scenes/snow.js';
import painter from './scenes/painter.js';

const SCENES = [suns, table, rain, sea, hay, pond, snow, painter];
const canvas = document.querySelector('canvas'), still = matchMedia('(prefers-reduced-motion: reduce)');
const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

const BRUSH = 4096;        // brushes at work
const BANDS = 24;          // the picture is refreshed in this many horizontal bands, a few of them per frame
const PIXELS = 1.9e6;      // the full size of the canvas. A fast computer with a fine screen gets up to 1.5 times as many each way.
const ALONE = 18, STAY = 26; // seconds without a visitor before the light moves by itself, and how long it then stays with one picture

function start(gl) {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw Error('This browser cannot draw into half float textures.');
  const uGrain = grain(gl), none = gl.createVertexArray(), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const difference = program(gl, FULL, DIFFERENCE), brushes = program(gl, BRUSHES, NOTHING, ['b0', 'b1', 'b2', 'b3']), stroke = program(gl, STROKE, BRISTLES), show = program(gl, FULL, SHOW), copy = program(gl, FULL, COPY);
  const tools = [difference, brushes, stroke, show, copy];
  const load = s => s.look ??= program(gl, FULL, COMMON + s.text);

  // Two copies of the brushes: where they were and where they are. A stroke is drawn between the two.
  const buffers = [0, 1].map(() => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, BRUSH * 64, gl.DYNAMIC_COPY); return b; });
  const attribute = (place, buffer, at, each) => { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.enableVertexAttribArray(place); gl.vertexAttribPointer(place, 4, gl.FLOAT, false, 64, at * 16); gl.vertexAttribDivisor(place, each); };
  const step = buffers.map(b => { const v = gl.createVertexArray(); gl.bindVertexArray(v); for (let n = 0; n < 4; n++) attribute(n, b, n, 0); return v; });
  const pull = buffers.map((b, i) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); attribute(0, b, 0, 1); for (let n = 0; n < 4; n++) attribute(n + 1, buffers[1 - i], n, 1); return v; });
  const feedback = gl.createTransformFeedback(); gl.bindVertexArray(none); gl.bindBuffer(gl.ARRAY_BUFFER, null);

  let number = clamp(parseInt(location.hash.slice(1)) || 1, 1, SCENES.length) - 1, scene = SCENES[number], wanted = number, seed = 3; // #4 opens the fourth
  const at = [...scene.first]; // the light, in the units of the picture

  // ── sizes ──
  let W, H, mm, zoom, pxMm, can, see, off, sharp = .55, finest = 1; // sharp is the part of the full resolution that is in use. It starts low.
  const ages = new Float32Array(BANDS); // frames since a band of the picture was refreshed
  let unseen = BANDS;                   // bands that have not been drawn yet since the picture changed altogether
  const stale = () => { ages.fill(1e4); unseen = BANDS; };
  function size() {
    const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight), own = Math.min(devicePixelRatio || 1, 2), full = Math.min(own, Math.sqrt(PIXELS / (w * h))), k = full * sharp, nw = Math.max(2, Math.round(w * k)), nh = Math.max(2, Math.round(h * k));
    finest = Math.min(1.5, own / full); if (nw === W && nh === H) return; W = canvas.width = nw; H = canvas.height = nh;
    const old = can, shape = W / H, root = Math.sqrt(W * H); mm = [1000 * Math.sqrt(shape), 1000 / Math.sqrt(shape)]; pxMm = root / 1000;
    can = surface(gl, W, H, ['colour', 'two']).into(); gl.disable(gl.BLEND); gl.bindVertexArray(none);
    if (old) { copy.use().set({ uCan: old.textures[0], uHigh: old.textures[1] }); gl.drawArrays(gl.TRIANGLES, 0, 3); old.free(); } else { gl.clearBufferfv(gl.COLOR, 0, [.86, .82, .74, 1]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]); }
    off?.free(); off = surface(gl, Math.ceil(W / 4), Math.ceil(H / 4), ['half'], 1);
    const small = Math.sqrt(2.5e5 / (w * h)), sw = Math.round(w * small), sh = Math.round(h * small);
    if (sw !== see?.width || sh !== see?.height) { see?.free(); see = surface(gl, sw, sh, ['colour', 'colour'], 1); stale(); }
    frameScene();
  }
  // On a tall screen a scene is shown smaller, so that what matters in it still fits across.
  function frameScene() { const was = zoom; zoom = clamp((scene.wide ?? 1.25) / (innerWidth / innerHeight), 1, 2.3); if (was) { at[0] *= zoom / was; at[1] *= zoom / was; } }

  // ── what the visitor does ──
  let aim = null, quiet = still.matches ? 0 : ALONE, stay = 0, calm = 0;
  const here = e => { aim = [(e.clientX * 2 - innerWidth) / innerHeight, 1 - e.clientY * 2 / innerHeight]; quiet = stay = 0; };
  const go = by => { wanted = (wanted + by + SCENES.length) % SCENES.length; load(SCENES[wanted]); quiet = stay = 0; };
  let down = null, sound = null, busy = 0, seen = 0;
  const button = document.querySelector('#sound'), page = document.body.classList;
  const hear = () => { if (sound || !window.AudioContext) return; try { sound = startSound(new AudioContext()); page.add('sounding'); setTimeout(() => page.add('settled'), 5000); } catch { /* it stays silent */ } }; // browsers allow sound after a click
  const mute = () => { hear(); if (sound) button.setAttribute('aria-pressed', sound.toggle()); };
  button.addEventListener('click', mute); document.addEventListener('visibilitychange', () => sound?.hush(document.hidden));
  canvas.addEventListener('pointermove', here);
  canvas.addEventListener('pointerdown', e => { here(e); down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12 && performance.now() - down.t < 500) { hear(); go(1); } down = null; });
  canvas.addEventListener('pointercancel', () => { down = null; });
  let rolled = 0, lastRoll = -1e4, rolling = false; // one scroll gesture, however long, is one picture
  addEventListener('wheel', e => { e.preventDefault(); const now = performance.now(); if (now - lastRoll > 220) { rolling = false; if (now - lastRoll > 1500) rolled = 0; } lastRoll = now; if (rolling) return; rolled += e.deltaY * (e.deltaMode ? 30 : 1); if (Math.abs(rolled) > 60) { go(Math.sign(rolled)); rolled = 0; rolling = true; } }, { passive: false });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (move) { aim ??= at.map(x => x / zoom); aim = [clamp(aim[0] + move[0] * .1, -W / H, W / H), clamp(aim[1] + move[1] * .1, -1, 1)]; quiet = stay = 0; e.preventDefault(); }
    else if (e.key === 'm' || e.key === 'M') mute(); else if (e.target.closest?.('button')) return; else if (e.key === ' ' || e.key === 'Enter') { hear(); go(1); e.preventDefault(); } else if (+e.key >= 1 && +e.key <= SCENES.length) go(+e.key - 1 - wanted);
  });
  size(); load(scene);

  // ── how fast this computer is ──
  // GPU time in milliseconds: for one band of the picture, and for everything else. Without a timer it has to go by the time between frames.
  const cost = { scene: 0, rest: 0 }, waiting = []; let bands = 2, spare = null, long = 0, frames = 0, checked = 0, ceiling = 1.5, wish = sharp;
  function measure(what, draw) {
    if (!timer || waiting.length > 5) return draw(); const q = spare ?? gl.createQuery(); spare = null; gl.beginQuery(timer.TIME_ELAPSED_EXT, q); draw(); gl.endQuery(timer.TIME_ELAPSED_EXT); waiting.push({ q, what, bands });
  }
  function judge(dt) {
    while (waiting.length && gl.getQueryParameter(waiting[0].q, gl.QUERY_RESULT_AVAILABLE)) { const { q, what, bands: b } = waiting.shift(); if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; cost[what] = mix(cost[what] || (what === 'scene' ? ms / b : ms), what === 'scene' ? ms / b : ms, .12); } spare = q; }
    frames++; long = mix(long || dt, dt, .05);
    if (timer) { if (cost.scene && frames % 8 === 0) bands = clamp(Math.round(clamp(12 - cost.rest, 3.5, 5) / cost.scene), 1, Math.min(12, bands + 1)); } else bands = clamp(long < .019 ? bands + (frames % 30 === 0) : bands - (long > .024 && frames % 15 === 0), 1, 6);
    if (frames - checked < 40) return; checked = frames; const slow = timer ? cost.rest > 11.5 : long > .026, more = Math.min(ceiling, finest, sharp * 1.35), quick = timer ? cost.rest * (more / sharp) ** 2 < 7.5 : long < .0185;
    if (slow && sharp > .5) ceiling = wish = Math.max(.5, sharp * .8); else if (quick) wish = more;
  }

  let tick = 0, side = 0, last = 0, clock = 0, reach = 0, opening = true;
  function frame(now) {
    requestAnimationFrame(frame); if (gl.isContextLost()) return;
    if (!scene.look.ready() || !tools.every(t => t.ready())) { last = now; return; }
    const dt = clamp((now - last) / 1000, .001, .05); last = now; tick++; clock += dt; quiet += dt; sharp = wish; size();

    // Another picture on the same canvas. The new one spreads from the light.
    if (quiet > ALONE && !still.matches && (stay += dt) > STAY) { wanted = (number + 1) % SCENES.length; load(SCENES[wanted]); stay = 0; }
    if (clock > 16) page.add('read');
    if (wanted !== number && SCENES[wanted].look.ready()) { if (!wanted) seed += 7.31; number = wanted; scene = SCENES[number]; frameScene(); stale(); reach = 0; opening = false; calm = 0; bands = Math.min(bands, 4); }
    if (tick === 90 || stay > STAY - 8) load(SCENES[(number + 1) % SCENES.length]);
    if (!unseen) reach += dt * (opening ? 190 + reach * .8 : 420 + reach * 1.6);

    // The light goes to the pointer. Left alone, it wanders.
    const alone = quiet > ALONE && !still.matches || !aim, to = alone ? (still.matches ? scene.first : scene.path(clock)) : aim.map(x => x * zoom), was = [...at], ease = 1 - Math.exp(-dt * (alone ? 1.6 : 9)); for (let n = 0; n < 2; n++) at[n] += (to[n] - at[n]) * ease;
    const speed = Math.hypot(at[0] - was[0], at[1] - was[1]) / dt; calm += (Math.exp(-speed * 2.2) - calm) * (1 - Math.exp(-dt * (speed > .3 ? 5 : .45)));
    busy += (clamp(speed * .5 + (reach < 1400 ? .8 : 0)) - busy) * (1 - Math.exp(-dt * 3)); sound?.set(scene.sound(clamp((scene.dusk ?? -9) - at[1] + .05, 0, .1) * 10), busy, at[0] / (W / H * zoom));
    if (aim && !page.contains('read') && (seen += dt * (speed > .1 ? 1 : .35)) > 3.5) page.add('read'); // the card has been read by now
    const uAt = [(at[0] / zoom * H + W) / (2 * W), (at[1] / zoom + 1) / 2];
    gl.disable(gl.BLEND); gl.bindVertexArray(none);

    // 1. Some bands of the picture, as it looks now. Bands near the light go first.
    see.into(); gl.enable(gl.SCISSOR_TEST); scene.look.use().set({ uGrain, uRes: [see.width, see.height], uLight: at, uT: clock, uZoom: zoom, uSeed: seed, ...scene.live?.(dt, at) });
    const draw = () => { for (let k = 0; k < bands; k++) {
      let best = 0, most = -1; for (let n = 0; n < BANDS; n++) { const s = ages[n] * (1 + 1.5 * Math.exp(-5 * Math.abs((n + .5) / BANDS - uAt[1]))); if (s > most) { most = s; best = n; } }
      if (ages[best] >= 1e4) unseen--; ages[best] = 0; const y = Math.floor(best * see.height / BANDS); gl.scissor(0, y, see.width, Math.floor((best + 1) * see.height / BANDS) - y); gl.drawArrays(gl.TRIANGLES, 0, 3);
    } };
    for (let n = 0; n < BANDS; n++) ages[n]++;
    if (tick & 2) measure('scene', draw); else draw(); gl.disable(gl.SCISSOR_TEST);

    const paint = () => {
      if (!(tick & 1)) see.shrink(); const [uCan, uHigh] = can.textures, [uSee, uWay] = see.textures, uSize = mm;
      // 2. Where the canvas is wrong.
      if (tick & 1) { off.into(); difference.use().set({ uSee, uCan, uCell: [1 / off.width, 1 / off.height] }); gl.drawArrays(gl.TRIANGLES, 0, 3); off.shrink(); }
      // 3. The brushes move on, or go where they are needed. A painter in a hurry takes bigger ones.
      const [big, length, vary, wander] = scene.hand; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(step[side]); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, feedback); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buffers[1 - side]); gl.enable(gl.RASTERIZER_DISCARD);
      brushes.use().set({ uSee, uWay, uOff: off.textures[0], uCan, uSize, uAt, uCellMm: mm[0] / off.width, uSeeMm: mm[0] / see.width, uDt: dt, uTry: 1 - Math.exp(-dt * (opening ? 9 : 8.5)), uHurry: opening ? 3.4 : 3.8, uReach: reach, uTick: tick, uHand: [big * mix(1.3, .78, calm), length, vary * mix(1.15, .85, calm), wander], uBody: scene.body, uLarge: mix(1.4, .35, calm) });
      gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, BRUSH); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      // 4. They leave paint.
      can.into(); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(pull[side]);
      stroke.use().set({ uGrain, uSize, uDry: scene.body[1], uPxMm: pxMm }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, BRUSH); gl.disable(gl.BLEND); side = 1 - side;
      // 5. The canvas, in your light.
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.bindVertexArray(none);
      show.use().set({ uGrain, uCan, uHigh, uSize, uPx: [1 / W, 1 / H], uAt, uLamp: [1, .92, .8, .55], uPxMm: pxMm });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    if (tick & 2) paint(); else measure('rest', paint);
    judge(dt);
  }
  requestAnimationFrame(frame);
}

const say = name => document.body.classList.add(name);
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
canvas.addEventListener('webglcontextlost', () => say('lost'));
try { if (!gl) throw Error('no WebGL 2'); start(gl); } catch (e) { console.error(e); say('sorry'); }
