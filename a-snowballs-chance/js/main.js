import { createGame } from './game.js';
import { createDrawing, look } from './draw.js';
import { createSpecks } from './specks.js';
import { createSound } from './sound.js';

const { sin, cos, min, max, exp, sqrt, PI, random } = Math, clamp = (x, a, b) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, $ = s => document.querySelector(s);
const canvas = $('canvas'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fail = text => { $('#sorry').textContent = text; $('#sorry').hidden = false; $('#wait')?.remove(); canvas.hidden = true; $('#how').className = 'off'; };
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics card has let go of Hell. Reload the page to get it back.'); });
if (!gl) fail('This needs WebGL 2, and this browser will not give me any.'); else createDrawing(gl).then(start, e => { if (!gl.isContextLost()) fail('Hell did not load. ' + e.message); });

function start(drawing) {
  const game = createGame(), specks = createSpecks(), sound = createSound(), LEVELS = [.5, .62, .75, .87, 1], PIXELS = 1.85e6, timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  window.table = game; // for whoever opens the console
  let w = 0, h = 0, level = 2, ceiling = 4, cost = 0, good = 0, ask = null, count = 0, clock = 0, last = 0, flash = 0, fx = .5, fy = 1, dark = 0, wave = -1, hall = 0;
  const cam = {}, trail = [];

  function size() { const dpr = min(devicePixelRatio || 1, 2), k = min(dpr, sqrt(PIXELS / (w * h))) * LEVELS[level]; canvas.width = max(2, Math.round(w * k)); canvas.height = max(2, Math.round(h * k)); drawing.resize(canvas.width, canvas.height); }
  const layout = () => { w = innerWidth; h = innerHeight; size(); }; layout(); let soon; addEventListener('resize', () => { clearTimeout(soon); soon = setTimeout(layout, 120); });

  // ---- The knives ----
  const down = new Map(); let mine = 0; // which key or finger holds which knife
  function hands() { if (!game.auto) game.hold = [0, 1].map(i => [...down.values()].some(v => v === i || v === 2)); }
  function press(id, knife) { sound.wake(); mark(); down.set(id, knife); mine = clock; if (game.auto) { game.auto = false; tell(); } hands(); }
  const release = id => { if (down.delete(id)) hands(); };
  const KEYS = { ArrowLeft: 0, KeyA: 0, KeyZ: 0, ShiftLeft: 0, ArrowRight: 1, KeyD: 1, Slash: 1, ShiftRight: 1, Space: 2, ArrowUp: 2, Enter: 2, ArrowDown: 2 };
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'KeyM' && !e.repeat) return button.click(); if (!(e.code in KEYS) || e.target === button && (e.code === 'Space' || e.code === 'Enter')) return; e.preventDefault(); if (!e.repeat) press(e.code, KEYS[e.code]); });
  addEventListener('keyup', e => release(e.code)); addEventListener('blur', () => { down.clear(); hands(); });
  canvas.addEventListener('pointerdown', e => { try { canvas.setPointerCapture(e.pointerId); } catch {} press('p' + e.pointerId, e.button === 2 ? 1 : e.clientX < innerWidth / 2 ? 0 : 1); });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { if (n === 'pointerup') sound.wake(); release('p' + e.pointerId); });
  document.addEventListener('visibilitychange', () => { down.clear(); hands(); sound.sleep(document.hidden); }); canvas.addEventListener('contextmenu', e => e.preventDefault());
  const button = $('button'), mark = () => button.setAttribute('aria-pressed', String(sound.woken && !sound.muted)); button.addEventListener('click', () => { if (!sound.woken) sound.wake(); else sound.mute(!sound.muted); mark(); button.blur(); });

  // ---- What is written ----
  const tell = () => { $('#how').className = game.auto ? '' : 'off'; };
  function roman(n) { const small = v => { let s = ''; for (const [k, t] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (v >= k) { s += t; v -= k; } return s; }; n = min(n, 3999999); return n < 4000 ? small(n) : `<b>${small(Math.floor(n / 1000))}</b>${small(n % 1000)}`; } // a line on top means thousands
  let shown = 0, quiet = 0, loud = 0; function cry(text, cold = false, long = 1.9) { if (clock < loud) return; if (long > 5) loud = clock + long; const c = $('#cry'); c.textContent = text; c.className = cold ? 'on cold' : 'on'; quiet = clock + long; }
  function write() { if (count % 5) return; if (shown < game.score) { shown = game.score - shown < 60 ? game.score : shown + Math.ceil((game.score - shown) * .35 / 10) * 10; $('#score').innerHTML = roman(shown); } if (quiet && clock > quiet) { quiet = 0; $('#cry').classList.remove('on'); } }

  // ---- Where one looks from ----
  function camera(dt) {
    const tall = w / h, wide = tall < 1, ball = game.balls.filter(b => b.h < .4).sort((a, b) => a.y - b.y)[0], b = ball ? ball.y : 1.3, up = ease((b - .7) / 1.5), first = 1 - ease((clock - .5) / 4.5);
    // Up close when the ball is near the knives, and farther back when it is far away, so that the knives are always there.
    const aim = { x: ball ? (ball.x - .5) * (wide ? .03 : .10) : 0, y: wide ? mix(1.17, 1.24, up) : mix(1.02, 1.25, up), near: wide ? max(2.5, 1.08 / tall) : max(mix(1.34, 1.60, up), 1.14 / tall), tilt: wide ? 60 : mix(43, 39, up), turn: calm ? 0 : .05 * sin(clock * .13) };
    if (!wide) { aim.near += first * .45; aim.tilt -= first * 8; aim.y += first * .22; }
    const k = cam.near ? 1 - exp(-dt * 2) : 1; for (const n in aim) cam[n] = mix(cam[n] ?? 0, aim[n], k);
    // When Hell freezes over, one sees how much of it there is.
    const t = game.since, to = game.mode === 'freezing' ? ease((t - .7) / 4.2) : game.mode === 'frozen' ? 1 - ease((t - 2.2) / 3.8) : 0; hall += (to - hall) * min(1, dt * 9); if (hall < .001) hall = 0;
    const v = { x: cam.x, y: mix(cam.y, wide ? .9 : 1.15, hall), near: cam.near * (wide ? 3.4 : 7) ** hall, tilt: mix(cam.tilt, wide ? 34 : 27, hall), turn: mix(cam.turn, calm ? .3 : .34 + .035 * (game.mode === 'frozen' ? t + 7 : t), hall) }; if (game.cam) Object.assign(v, game.cam);
    const fov = 32 * PI / 180, d = v.near / (2 * Math.tan(fov / 2)), a = v.tilt * PI / 180, s = calm ? 0 : game.shake * .011, at = [v.x + s * sin(clock * 47), .02 + s * sin(clock * 53), -v.y];
    return look([at[0] + sin(v.turn) * cos(a) * d, at[1] + sin(a) * d, at[2] + cos(v.turn) * cos(a) * d], at, fov, tall);
  }

  // ---- What the notes from the game look like ----
  const react = {
    hit(e) { if (e.who !== 'wall' && e.who !== 'knife') specks.snow(e.x, e.y, e.kick ? 16 : 7, e.kick ? 1 : .6); else if (e.hard > .8) specks.snow(e.x, e.y, 4, .4); if (e.who === 'gurdy') game.crankSpeed = 7; },
    hiss(e) { specks.steam(e.x, e.y, 6, .05); specks.spark(e.x, e.y, .03, 8, .4); }, land(e) { specks.snow(e.x, e.y, 26, 1.1); }, oof(e) { specks.snow(e.x, e.y, 12, .9); }, plop(e) { specks.drop(e.x, e.y, .02, 12); }, splash(e) { specks.drop(e.x, e.y, .02, 26); specks.snow(e.x, e.y, 18, 1.2); },
    out(e) { specks.steam(e.x, e.y, 16, e.size * .8); specks.snow(e.x, e.y, 20, 1); if (e.left) cry(['One fire', 'Two fires', 'Three fires', 'Four fires', 'Five fires', 'Six fires', 'Seven fires', 'Eight fires'][e.left - 1] + ' left', false, 1.5); },
    brain(e) { specks.steam(e.x, 1.1, 16, .10, true); specks.snow(e.x, 1.05, 40, 1.4, .2); flash = .5; fx = .8; fy = 1.05; cry('Brain freeze', true); }, all() { cry('Another snowball'); }, thaw() { cry('It was nice while it lasted', false, 3); },
    freeze(e) { flash = 1; fx = e.x; fy = e.y; wave = 0; specks.snow(e.x, e.y, 60, 2.2); cry('Hell has frozen over', true, 6); }, melt(e) { specks.steam(e.x, e.y, 10, .04); specks.drop(e.x, e.y, .02, 14); }, drain(e) { specks.steam(e.x, .12, 9, .05); }, drift(e) { specks.snow(e.x, .26, 24, 1.4); }, target(e) { specks.snow(e.x, e.y, 12, .9); },
  };
  let puff = 0;
  function weather(dt) {
    puff += dt; if (puff > .05) { puff = 0;
      for (const f of game.fires) if (f.life > .05) { if (random() < .55 * f.life) specks.spark(f.x + (random() - .5) * f.size * .6, f.y, f.size * .5, 1, .16 + f.size); if (random() < .05) specks.smoke(f.x, f.y + f.size * .7, f.size * 1.1); } else if (f.dark < 9 && random() < .2) specks.steam(f.x, f.y, 1, f.size * .5);
      for (const b of game.balls) if (!b.held && b.wet > .3 && b.h < .03 && random() < b.wet * .6) specks.drop(b.x, b.y, .01, 1); }
    specks.update(dt, clock); flash = max(0, flash - dt * .9);
    for (const b of game.balls) if (!b.gone) specks.list.push({ x: b.x, y: b.y, h: b.h + b.r, vx: 0, vy: 0, vh: 0, fall: 0, slow: 0, grow: 0, a: 0, w: 0, t: .001, size: b.r * 3.2, c: [.06, .09, .15, 0].map(v => v * (1 - game.frost)), kind: 0 }); // its glow
  }

  // ---- Every frame ----
  function frame(now) {
    requestAnimationFrame(frame); const dt = min(.05, (now - last) / 1000 || .016); last = now; clock += dt; if (gl.isContextLost()) return;
    if (!game.auto && !down.size && clock - mine > 25) { game.auto = true; tell(); } // nobody there any more
    const own = game.auto; if (hall > .3) game.auto = true; game.update(dt); game.auto = own; if (hall > .3 && !own) hands();
    for (const e of game.events) { react[e.type]?.(e); sound.note(e); } game.events.length = 0; sound.frame(game, dt); weather(dt); write(); dark = min(1, dark + dt * 1.6);
    if (wave >= 0) wave = game.mode === 'freezing' || game.mode === 'frozen' ? .5 * max(0, game.since + (game.mode === 'frozen' ? 7 : 0) - 1.7) ** 2.25 : wave > .3 ? min(wave, 40) * exp(-dt * 1.3) : -1;
    if (count % 6 === 0) { const b = game.balls.find(b => !b.gone); trail.unshift(b ? [b.x, b.y, b.r] : [0, 0, 0]); trail.length = min(trail.length, 200); } // the other tables play what this one has played
    const eye = camera(dt), echo = [40, 85, 130, 175].flatMap(i => [...(trail[min(i, trail.length - 1)] || [0, 0, 0]), 0]); let q = null; if (timer && !ask && count % 8 === 0) { q = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); }
    drawing.draw(game, eye, specks.list, clock, { light: 1, flash, fx, fy, wave, others: mix(.50, 1.05, hall), hall, echo, flakes: w * h > 4e5 ? 1100 : 500, dark: ease(dark) }); if (q) { gl.endQuery(timer.TIME_ELAPSED_EXT); ask = q; }
    if (ask && gl.getQueryParameter(ask, gl.QUERY_RESULT_AVAILABLE)) { const ms = gl.getParameter(timer.GPU_DISJOINT_EXT) ? cost : gl.getQueryParameter(ask, gl.QUERY_RESULT) / 1e6; cost = cost ? mix(cost, ms, .25) : ms; gl.deleteQuery(ask); ask = null; pace(cost, 11, 5.5); }
    if (!timer && count > 30) { cost = cost ? mix(cost, dt * 1000, .06) : dt * 1000; if (count % 40 === 0) pace(cost, 24, 17.5); } count++;
  }
  // Fewer pixels when the graphics card is slow, more when it is not.
  function pace(ms, slow, fast) { if (ms > slow && level > 0) { level--; ceiling = max(level, ceiling - 1); good = cost = 0; size(); } else if (ms < fast && level < ceiling && ++good > 4) { level++; good = cost = 0; size(); } }
  $('#wait').remove(); tell(); requestAnimationFrame(frame);
}
