import { createCat } from './cat.js';
import { target } from './gl.js';
import { createStrings } from './strings.js';
import { createHarp } from './harp.js';
import { createMind, ORDER } from './mind.js';
import { createSound, SCALE } from './sound.js';
import { NOTES, BAR, LENGTH } from './fugue.js';

const canvas = document.querySelector('canvas'), button = document.querySelector('button'), sorry = document.querySelector('p'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
const fail = text => { sorry.textContent = text; sorry.hidden = false; canvas.hidden = true; };
if (!gl || !gl.getExtension('EXT_color_buffer_float')) fail('This needs WebGL 2, and this browser will not give me any.'); else start();

function start() {
  const COUNT = Math.min(innerWidth, innerHeight) < 600 ? 10500 : 14000, MAX = .25, AREA = 48000, PIXELS = 1.95e6, LEVELS = [.5, .62, .75, .87, 1], clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const cat = createCat(gl), strings = createStrings(gl, COUNT), harp = createHarp(strings, { calm }), sound = createSound(), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let w = 0, h = 0, picture = null, view = [3, 1.6, 0, .25], level = 1, ceiling = LEVELS.length - 1, cost = 0, pace = 16, thin = false, ask = null, frames = 0, again = 1e9, patience = 5, last = 0, clock = 0, opened = false, lost = false;
  const mouse = { u: 0, v: 0, x: 0, y: 0, on: false, still: 1e3, speed: 0, down: false }, fingers = new Map(); let idle = 1e3, note = -1, noteAt = -9;

  const mind = createMind({
    calm, strike(u, v) { const [x, y] = toScreen(u, v); harp.tap(x, y, 9, 20, 46); for (let i = 0; i < 3; i++) sound.play('harp', scale(x / w) + [0, 7, 12][i] % 24, .22, x / w * 1.4 - .7, i * .03); mind.hear(u); },
    onLeave() { sound.hiss(); for (const id of [...harp.hooks.keys()]) letGo(id); }, onArrive() { harp.restring(1.9); position = 0; },
  });
  const wanted = new URLSearchParams(location.search).get('cat'); if (ORDER.includes(wanted)) mind.coat = wanted; // ?cat=siamese

  // The picture is sized in cats: high enough for a head and two paws in a wide window, and wide enough for a head in a tall one.
  const toScreen = (u, v) => [(u / view[0] + 1) / 2 * w, (1 - (v - view[3]) / view[1]) / 2 * h], toView = (x, y) => [(x / w * 2 - 1) * view[0], (1 - y / h * 2) * view[1] + view[3]];
  const scale = x => { const k = clamp(Math.floor(x * 30), 0, 29); return 43 + 12 * Math.floor(k / 7) + SCALE[k % 7]; };

  function size() {
    const s = LEVELS[level], dpr = Math.min(devicePixelRatio || 1, 2), k = Math.min(dpr, Math.sqrt(PIXELS / (w * h))) * s; canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); strings.resize(picture.w, picture.h, canvas.width, canvas.height);
  }
  function layout() {
    w = innerWidth; h = innerHeight; const a = w / h, V = Math.max(1.6, 1.42 / a), sh = Math.round(Math.sqrt(AREA / a)), sw = Math.round(AREA / sh); view = [V * a, V, 0, .25 - (V - 1.6) * .8]; mind.pose.lamp = [0, .35, Math.min(1.55, V * a * 1.02)];
    if (!picture || picture.w !== sw || picture.h !== sh) { picture?.free(); picture = target(gl, sw, sh, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT); } strings.layout(w, h); size(); harp.layout(w, h); harp.restring(opened ? 1 : 2.4);
  }
  layout(); let soon = 0; addEventListener('resize', () => { clearTimeout(soon); soon = setTimeout(() => { if (innerWidth !== w || innerHeight !== h) layout(); }, 150); });

  // Fingers and mice
  function ring(x, hits, strength) { const k = scale(x / w); if (!hits || k === note && clock - noteAt < .16 || clock - noteAt < .045) return; note = k; noteAt = clock; sound.play('harp', k, clamp(.07 + strength * .012, .07, .3), x / w * 1.4 - .7); mind.hear(mouse.u); }
  function letGo(id) {
    const r = harp.release(id); mouse.down = harp.hooks.size > 0; if (!r || !r.count) return; const force = clamp(r.count / 260, .15, 1) * clamp(r.far / 130, .1, 1.3), n = Math.round(3 + 9 * clamp(force, 0, 1)), x = mouse.x / w, base = Math.max(0, Math.round(x * 30 - n * .6));
    for (let i = 0; i < n; i++) { const k = clamp(base + i * 2 - (i & 1), 0, 29); sound.play('harp', 31 + 12 * Math.floor(k / 7) + SCALE[k % 7] + (i > 5 ? 12 : 0), (.16 + .24 * force) * (1 - i / n * .5), x * 1.4 - .7, i * .013); }
    if (force > .12) mind.startle(force * 1.1); mind.annoy(force * .12);
  }
  function move(id, x, y, firm) {
    const [u, v] = toView(x, y), now = performance.now(), dt = Math.max(.004, (now - (mouse.t || now - 16)) / 1000), v0 = Math.hypot(u - mouse.u, v - mouse.v) / dt, fresh = !mouse.on || dt > .4; mouse.t = now; mouse.speed = fresh ? 0 : mouse.speed * .7 + v0 * .3;
    if (harp.hooks.has(id)) { const n = harp.drag(id, x, y); if (n) { sound.snap(x / w * 1.4 - .7, .10 + .02 * n); mind.annoy(n / 800); mind.startle(.03 * n); } }
    else if (!fresh || firm) { const px = Math.hypot(x - mouse.x, y - mouse.y), soft = mind.bliss > .05 ? .45 : 1; ring(x, harp.strum(mouse.x, mouse.y, x, y, clamp(px * .5, 0, 20) * soft), clamp(px * .6, 2, 20) * soft); }
    Object.assign(mouse, { x, y, u, v, on: true, still: 0 }); idle = 0;
  }
  const grab = (id, x, y) => { harp.grab(id, x, y, 13); mouse.down = true; idle = 0; sound.play('harp', scale(x / w), .1, x / w * 1.4 - .7); };
  canvas.addEventListener('pointerdown', e => { sound.wake(); mark(); try { canvas.setPointerCapture(e.pointerId); } catch {} const f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, touch: e.pointerType !== 'mouse', timer: 0, grabbed: false }; fingers.set(e.pointerId, f); mouse.on ||= !f.touch; if (f.touch) mouse.on = false;
    move(e.pointerId, f.x, f.y); if (!f.touch || fingers.size > 1) { f.grabbed = true; grab(e.pointerId, f.x, f.y); } else { harp.tap(f.x, f.y, 7, 14, 24); sound.play('harp', scale(f.x / w), .3, f.x / w * 1.4 - .7); f.timer = setTimeout(() => { if (fingers.get(e.pointerId) === f && !f.moved) { f.grabbed = true; grab(e.pointerId, f.x, f.y); } }, 170); } });
  canvas.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (f) { if (Math.hypot(e.clientX - f.x0, e.clientY - f.y0) > 7) f.moved = true; f.x = e.clientX; f.y = e.clientY; } else if (e.pointerType !== 'mouse') return; for (const m of (f?.grabbed ? null : e.getCoalescedEvents?.()) || []) if (m.clientX || m.clientY) move(e.pointerId, m.clientX, m.clientY); move(e.pointerId, e.clientX, e.clientY); });
  const up = e => { const f = fingers.get(e.pointerId); if (!f) return; clearTimeout(f.timer); fingers.delete(e.pointerId); letGo(e.pointerId); if (f.touch) { mouse.still = Math.max(mouse.still, .3); } }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  document.documentElement.addEventListener('pointerleave', () => { mouse.on = fingers.size > 0; }); canvas.addEventListener('contextmenu', e => e.preventDefault());
  // The keyboard is a harp as well.
  const KEYS = 'zxcvbnm,./asdfghjkl;qwertyuiop1234567890'; addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; const k = KEYS.indexOf(e.key.toLowerCase()); if (k < 0) return; sound.wake(); mark(); const row = k < 10 ? 0 : k < 20 ? 1 : k < 30 ? 2 : 3, x = (k % 10 + .5) / 10 * w, y = h * (.86 - row * .22); harp.tap(x, y, 8, 18, 40); sound.play('harp', scale(clamp((k / 40) + .02, 0, .99)), .34, x / w * 1.4 - .7); mind.hear(x / w * 6 - 3); idle = 0; });
  const mark = () => { button.setAttribute('aria-pressed', String(sound.woken && !sound.muted)); }; button.addEventListener('click', () => { if (!sound.woken) sound.wake(); else sound.mute(!sound.muted); mark(); });
  document.addEventListener('visibilitychange', () => { sound.sleep(document.hidden); last = 0; });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; fail('The graphics card has dropped the strings. Reload the page to pick them up.'); });

  // The tune: Scarlatti's fugue, whenever the cat is left alone with it. position is in quavers.
  let position = 0, sent = 0, playing = false; const QUAVER = .30, AHEAD = .7, pending = []; // seconds a quaver lasts, and how early a paw hears of a note
  function music(dt) {
    const want = mind.ready && opened && idle > 3.2 && !mouse.down; if (want !== playing) { playing = want; pending.length = 0; sent = Math.max(0, Math.floor((position + .01) / BAR) * BAR); position = want ? sent - 1.5 : sent; } // starts again from the top of the bar
    if (!playing) return; const slow = position > LENGTH - 12 ? .62 : 1; position += dt / QUAVER * slow; const until = position + AHEAD / QUAVER * slow;
    for (const [at, midi] of NOTES) { if (at < sent || at >= until) continue; const when = clock + (at - position) * QUAVER / slow, u = clamp((midi - 64) / 21, -1.05, 1.05) * Math.min(2.1, view[0] * .8), v = view[3] - view[1] * .62 + .22 * Math.sin(midi * 1.7); mind.tap(u, v, when, clock); pending.push({ when, midi, u, v }); }
    sent = Math.max(sent, until);
    for (let i = pending.length - 1; i >= 0; i--) { const n = pending[i]; if (n.when > clock + .02) continue; pending.splice(i, 1); const [x, y] = toScreen(n.u, n.v); harp.tap(x, y, 6, 15, 30); sound.play('spinet', n.midi, .42, n.u / 3.4, n.when - clock); }
    if (position > LENGTH + 6) { position = sent = 0; idle = -1; mouse.on = mouse.on && mouse.still < 60; mind.bow(); }
  }

  function frame(now) {
    if (lost) return; requestAnimationFrame(frame); if (!cat.ready() || !strings.ready()) return; const dt = clamp((now - (last || now - 16)) / 1000, .001, .05); const real = now - last; last = now; clock += dt; frames++;
    // Sharper while there is time to spare, coarser when there is not.
    if (timer) { if (ask && gl.getQueryParameter(ask, gl.QUERY_RESULT_AVAILABLE)) { const ms = gl.getQueryParameter(ask, gl.QUERY_RESULT) / 1e6; if (!gl.getParameter(timer.GPU_DISJOINT_EXT) && ms > 0 && ms < 400) cost = cost ? cost * .8 + ms * .2 : ms; gl.deleteQuery(ask); ask = null; } } else { pace = pace * .95 + Math.min(real || 16, 100) * .05; cost = pace > 23 ? 20 : pace < 18.5 ? 6 : 13; }
    if (frames % 24 === 0 && cost) { if (clock > again) { ceiling = LEVELS.length - 1; again = 1e9; } if (cost > 28 && level === 0 && !thin) { thin = true; strings.most = 8000; cost = 0; layout(); } else if (cost > 15 && level > 0) { ceiling = Math.max(0, --level); again = clock + (patience *= 1.7); cost = 0; size(); } else if (level < ceiling && cost * (LEVELS[level + 1] / LEVELS[level]) ** 2 < 12.5) { level++; cost = 0; size(); } }
    const query = timer && !ask && frames % 5 === 0; if (query) { ask = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, ask); }

    idle += dt; mouse.still += dt; if (mouse.still > .08) mouse.speed *= Math.exp(-dt * 8); if (!opened) { mind.wake(clamp((clock - 1.7) / .7, 0, 1)); opened = clock > 2.6; }
    music(dt); const s = mind.step(dt, clock, { ...mouse, playing, view }); sound.purr(mind.bliss > .12 ? Math.min(1, mind.bliss * 1.6) : 0);
    if (mind.bliss > .2 && !calm) { const [x, y] = toScreen(s.head[0] + (Math.random() - .5) * .5, s.head[1] - .95 + (Math.random() - .5) * .3); harp.tap(x, y, 3, 1 + 4 * mind.bliss, 7); }
    harp.step(dt); if (frames % 6 < 2) strings.sense(harp.lit, harp.colour);
    gl.bindFramebuffer(gl.FRAMEBUFFER, picture.fbo); gl.disable(gl.BLEND); cat.draw(s, mind.coat, view, picture.w, picture.h, clock); strings.solve(picture, clamp(Math.round(dt * 180), 2, 5), MAX); strings.draw(harp.live, clock % 100, harp.loose);
    if (query) gl.endQuery(timer.TIME_ELAPSED_EXT);
  }
  requestAnimationFrame(frame);
}
