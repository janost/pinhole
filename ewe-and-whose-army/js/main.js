// A down, a dog and a flock. You are the dog. While it lies still the sheep believe that nobody is watching.
import { Flock, STARE, FIGURE, turn } from './flock.js';
import { Dog } from './dog.js';
import { Picture } from './draw.js';
import { thing } from './land.js';
import { WORLD, wall } from './field.js';
import { GAP, setGap, mix, clamp, ease, rosette, horse, counting, eye, whirl, hand, wolf } from './shapes.js';
import { Sound, BEAT } from './sound.js';

const { sin, cos, max, min, abs, hypot, atan2, PI, exp, log, random, floor } = Math, $ = q => document.querySelector(q);
const canvas = $('canvas'), query = new URLSearchParams(location.search), small = min(screen.width, screen.height) < 600 || innerWidth < 600, N = small ? 4700 : 8600, SIZE = small ? .74 : 1;
setGap(1.44 / SIZE);

// The programme. close(t, end) is how near the camera is: 0 shows the whole figure, 1 the dog and whoever is next to it.
const near = (t, a, b, c, d) => ease(a, b, t) * (1 - ease(c, d, t));
const ACTS = [
  { name: 'rosette', make: () => rosette(), close: t => .62 * near(t, 15, 18, 20.5, 24) },
  { name: 'horse', flips: true, make: f => horse(f), close: () => 0 },
  { name: 'counting', flips: true, make: f => counting(f), close: () => 0 },
  { name: 'eye', make: () => eye(), close: t => .8 * near(t, 13.8, 16.4, 30, 31) },
  { name: 'whirl', make: () => whirl(small ? 4300 : 7600), close: () => 0 },
  { name: 'hand', flips: true, make: f => hand(f), close: t => .74 * near(t, 8.2, 10.4, 15.4, 18) },
];
const LAND = [322, 184], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const dog = new Dog(0, 0), flock = new Flock(N), sound = new Sound(), camera = { x: 0, y: 0, turn: 0, high: 24, wide: 48 };
let picture, state = 'show', since = 0, now = 0, day = +(query.get('day') ?? .07), act = max(0, ACTS.findIndex(a => '#' + a.name === location.hash)), shape, frame, ends = 0, shown = 0, anger = location.hash === '#wolf' ? 99 : 0, rest = 0, moved = 0, hunt = null, faced = null, travelled = 0, lastMove = 0, started = false, first = true;
const say = s => { state = s; since = 0; document.body.dataset.state = s; if (s === 'free') document.body.classList.add('met'); };

// ---- the show

// Finds a way to turn the figure so that it fits inside the wall with the dog where the figure wants it.
function fit(a) {
  let best = null; for (const flip of a.flips ? [1, -1] : [1]) {
    const s = a.make(flip), [x0, y0, x1, y1] = s.box.map(v => v * SIZE); for (const q of [0, PI / 2, -PI / 2, PI / 4, -PI / 4, PI]) {
      if (s.round && q) continue; const t = camera.turn + q, c = cos(t), n = sin(t); let l = 0, r = 0, b = 0, u = 0; for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) { const px = dog.x + x * c - y * n, py = dog.y + x * n + y * c; l = max(l, -LAND[0] - px); r = max(r, px - LAND[0]); b = max(b, -LAND[1] - py); u = max(u, py - LAND[1]); }
      const dx = l - r, dy = b - u, cost = hypot(dx, dy) + abs(q) * 40; if (!best || cost < best.cost) best = { s, flip, turn: t, dx, dy, cost };
    }
  } return best;
}
function perform(nowAt = false) {
  const a = ACTS[act], f = fit(a); shape = f.s; frame = { x: dog.x + f.dx, y: dog.y + f.dy, turn: f.turn, a, flip: f.flip }; flock.form(shape, { x: frame.x, y: frame.y, turn: f.turn, size: SIZE, now: nowAt }); dog.carried = null; if (hypot(f.dx, f.dy) > 5 && !nowAt) { dog.carried = { x: frame.x, y: frame.y, t: 0 }; flock.lift(dog); } shown = nowAt ? 2.4 : 0; ends = (shape.beats || 24) * BEAT; say('show'); document.body.dataset.act = a.name;
}
const next = () => { act = (act + 1) % ACTS.length; };

function wake(bark) {
  const bluff = state === 'wolf' && hunt.t > 5.5; if (bark) sound.bark(); if (state === 'wolf' && !bluff) return; // a wolf made of sheep does not stand up to one good bark
  if (state === 'show' || bluff) { if (!bluff) next(); sound.cut(); flock.freeze(dog); dog.twitch = 1; dog.asleep = false; dog.lying = !bluff; say('stare'); faced = bluff ? hunt : null; if (bluff) { hunt = null; anger = -30; } }
  else if (bark && state === 'free') { flock.bark(dog.x, dog.y); anger += 1.2; }
}

// ---- what you do

const spot = e => { const r = canvas.getBoundingClientRect(), u = ((e.clientX - r.left) / r.width - .5) * camera.wide, v = (.5 - (e.clientY - r.top) / r.height) * camera.high, c = cos(camera.turn), s = sin(camera.turn); return [camera.x + u * c - v * s, camera.y + u * s + v * c]; };
const send = (x, y) => { const w = wall.at(x, y), d = wall.data[w]; if (d < 7) { x += wall.data[w + 1] * (7 - d); y += wall.data[w + 2] * (7 - d); } dog.go(clamp(x, -334, 334), clamp(y, -200, 200)); rest = 0; };
let px = null, py = 0, held = false;
const nudge = (e, sure) => {
  if (!started) return; if (px !== null) { if (now - lastMove > .7) travelled = 0; travelled += hypot(e.clientX - px, e.clientY - py); } px = e.clientX; py = e.clientY; lastMove = now; canvas.style.cursor = '';
  if (state === 'show') { if (first && now < 5.5 && !sure) { if (travelled > 30) dog.twitch = max(dog.twitch, .8); return; } if (!sure && travelled < 40) return; wake(false); }
  if (state !== 'wolf' || !hunt?.over) send(...spot(e));
};
canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || held) nudge(e); });
canvas.addEventListener('pointerdown', e => { held = true; try { canvas.setPointerCapture(e.pointerId); } catch {} sound.start(); const was = state; travelled = 99; nudge(e, true); if (was !== 'show' && was !== 'stare' && e.pointerType === 'mouse') wake(true); });
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { held = false; });
let zoom = 0, zoomed = -9; canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = clamp(zoom + e.deltaY * (e.deltaMode ? 16 : 1) * .0014, -1.7, .7); zoomed = now; }, { passive: false });
const keys = new Set(), WAY = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (WAY[e.key]) { keys.add(e.key); e.preventDefault(); sound.start(); if (state === 'show') wake(); } else if (e.key === ' ' && e.target === document.body) { e.preventDefault(); sound.start(); const was = state; if (was === 'show') wake(); else wake(true); } else if (e.key === 'm' || e.key === 'M') hush(); });
addEventListener('keyup', e => keys.delete(e.key)); addEventListener('blur', () => { keys.clear(); held = false; });
const button = $('button'), hush = () => { const on = sound.toggle(); button.setAttribute('aria-pressed', on); button.classList.toggle('on', on); }; button.addEventListener('click', hush);
sound.onchange = on => { button.setAttribute('aria-pressed', on); button.classList.toggle('on', on); };

// ---- the light: a short day with long shadows, and a night with a moon

const lerp3 = (a, b, t) => a.map((v, k) => mix(v, b[k], t));
function light() {
  const d = day % 1, D = .74, sunny = d < D, u = sunny ? d / D : (d - D) / (1 - D), az = sunny ? mix(.10, PI - .10, u) : mix(.5, 2.5, u), high = sin(PI * u), el = sunny ? .22 + .36 * high ** 1.4 : .42 + .15 * high, up = sin(el), key = ease(0, .035, u) * (1 - ease(.965, 1, u)), c = ease(.0, .62, high);
  const rose = sunny && u > .5 ? 1 - c : 0, K = sunny ? lerp3(lerp3([1.62, .86, .36], [1.66, .74, .40], rose), [1.34, 1.24, 1.0], c) : [.46, .60, .92], S = sunny ? lerp3(lerp3([.40, .42, .60], [.46, .36, .58], rose), [.47, .55, .66], c) : [.085, .13, .27], edge = sunny ? (1 - key) : 0, dim = lerp3(S, [.20, .24, .42], edge);
  return { sun: [cos(az) * cos(el), -sin(az) * cos(el), up], key: K.map(v => v * mix(.04, 1, key)), sky: sunny ? dim : S.map((v, k) => mix([.20, .24, .42][k], v, key)), night: sunny ? edge * .8 : mix(.8, 1, key) };
}

// ---- the camera

function look(dt) {
  const aspect = canvas.clientWidth / canvas.clientHeight; let x, y, high, turnTo = camera.turn, pace = 1.1;
  if ((state === 'show' || state === 'stare') && shape) {
    const [x0, y0, x1, y1] = shape.box.map(v => v * SIZE), c = cos(frame.turn), s = sin(frame.turn), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, near = state === 'show' ? calm ? 0 : max(frame.a.close(shown), dog.carried ? .5 : 0) : camera.near || 0; camera.near = near;
    const whole = max(y1 - y0, (x1 - x0) / aspect) * 1.07; x = mix(frame.x + mx * c - my * s, dog.x, near); y = mix(frame.y + mx * s + my * c, dog.y, near); high = exp(mix(log(whole), log(min(46, whole)), near)); turnTo = frame.turn; pace = first ? .55 : 1.0; if (state === 'stare') { x = dog.x; y = dog.y; high = max(58, 48 / aspect); if (faced) { x = mix(x, faced.x - faced.flip * 60, .5); y = mix(y, faced.y, .5); high = camera.high * exp(-zoom); } turnTo = camera.turn; pace = since < .25 ? 0 : 3.2; }
  } else if (state === 'wolf' && hunt) { x = mix(dog.x, hunt.x - cos(hunt.turn) * hunt.flip * 60, .5); y = mix(dog.y, hunt.y - sin(hunt.turn) * hunt.flip * 60, .5); high = max(150, 150 / aspect * 1.2) + min(110, hypot(dog.x - hunt.x, dog.y - hunt.y) * .7); if (hunt.over) { x = dog.x; y = dog.y; high = max(110, 120 / aspect); } pace = 1.3; }
  else { // keeps the dog in the picture, and as much of the flock as it can
    let mx = 0, my = 0; for (let i = 0; i < flock.n; i += 23) { mx += flock.x[i]; my += flock.y[i]; } const k = 23 / flock.n, c = cos(camera.turn), s = sin(camera.turn), ex = mx * k - dog.x, ey = my * k - dog.y, u = clamp((ex * c + ey * s) * .35, -camera.wide * .24, camera.wide * .24), v = clamp((-ex * s + ey * c) * .35, -camera.high * .22, camera.high * .22);
    x = dog.x + dog.vx * .4 + u * c - v * s; y = dog.y + dog.vy * .4 + u * s + v * c; high = max(86, 70 / aspect) + min(30, dog.speed * 1.1); pace = 1.5; }
  if (now - zoomed > 6) zoom *= exp(-dt * .5); const k = 1 - exp(-dt * pace); high *= exp(zoom);
  camera.x += (x - camera.x) * k; camera.y += (y - camera.y) * k; camera.high = exp(mix(log(camera.high), log(high), 1 - exp(-dt * (now - zoomed < 1 ? 7 : pace)))); camera.turn += turn(turnTo - camera.turn) * (1 - exp(-dt * .8)); camera.wide = camera.high * aspect;
}

// ---- one step of the world

function hunting(dt) {
  const h = hunt, dx = dog.x - h.x, dy = dog.y - h.y, d = hypot(dx, dy) || 1; h.t += dt; if (h.over) return;
  const to = clamp(turn(atan2(dy, dx * h.flip)) * h.flip, -.9, .9), v = h.t < 4.2 ? 0 : min(25, 8 + (h.t - 4.2) * 3.4); h.turn += clamp(to - h.turn, -dt * .11, dt * .11); h.x += dx / d * min(v, d * 1.5) * dt; h.y += dy / d * min(v, d * 1.5) * dt;
  shape.jaws.open += ((h.t < 3.4 ? .15 : d < 46 ? 1 : .65 + .35 * sin(h.t * 3.4)) - shape.jaws.open) * min(1, dt * 4); if (h.t > 4 && !h.growled) { h.growled = true; sound.growl(); }
  if (d < 7 && h.t > 4.2 || h.t > 26) { h.over = true; sound.cut(); dog.lying = true; dog.go(dog.x, dog.y); dog.twitch = 1; flock.freeze(dog); faced = null; say('stare'); }
}
function startHunt() {
  const flip = dog.x > 0 ? 1 : -1, x = clamp(dog.x - flip * 120, -60, 60) , y = clamp(dog.y, -40, 70); shape = wolf(flip); shape.jaws.open = .15; hunt = { x, y, turn: 0, flip, t: 0, over: false }; flock.form(shape, { x, y, turn: 0, size: SIZE }); anger = 0; sound.hunt(); say('wolf'); document.body.dataset.act = 'wolf';
}

function step(dt) {
  since += dt; now += dt; day += dt / 330; dog.look += ((state === 'stare' && since > .5 ? sin(since * 6.5) * .9 : 0) - dog.look) * min(1, dt * 12); dog.update(dt, now);
  if (keys.size && state !== 'stare') { let a = 0, b = 0; for (const k of keys) { a += WAY[k][0]; b += WAY[k][1]; } const c = cos(camera.turn), s = sin(camera.turn); if (!hunt?.over) send(dog.x + (a * c - b * s) * 26, dog.y + (a * s + b * c) * 26); }
  if (state === 'show') {
    shown += dt; const late = flock.figure.t; flock.place(max(late, shown - 2.4), max(late, shown - 2.4) - late); if (act === 5 && shown > 10.4 && shown < 17) dog.kick = 1; if (shown > ends + 2.4) { first = false; next(); perform(); }
  } else if (state === 'stare') {
    if (since > (hunt ? 2.8 : 1.75)) { flock.scatter(dog); first = false; if (hunt) { hunt = null; dog.go(dog.x, dog.y); rest = 0; anger = -30; } dog.lying = false; sound.graze(); say('free'); }
  } else if (state === 'wolf') { flock.figure.x = hunt.x; flock.figure.y = hunt.y; flock.figure.turn = hunt.turn; flock.place(flock.figure.t + dt, dt); hunting(dt); }
  else {
    if (flock.solo >= 0 && flock.solo < 6) flock.place(flock.figure.t + dt, dt);
    const was = rest; rest = dog.far < 1.2 && !keys.size && !held ? rest + dt : dog.far < 1.2 && !keys.size && now - lastMove > 1.2 ? rest + dt : 0; dog.lying = rest > 1.5; if (was <= 1.9 && rest > 1.9) flock.send(dog); if (rest < was) flock.scout = -1; dog.asleep = rest > 3.4; if (rest === 0) dog.asleep = dog.lying = false;
    anger = max(-30, anger + dt * (flock.alarm > .045 && dog.speed > 6 ? 1 : -.35)); if (anger < 0 && !flock.alarm) anger = min(0, anger + dt * .6); if (rest > 4.4) { anger = min(anger, 0); perform(); sound.play(); } else if (anger > 24 && since > 1.5) startHunt();
  }
  flock.update(dt, dog);
}

// ---- things that move but are not sheep

const loose = [], still = [];
function shepherd(out) { // "where a good shepherd watches"
  const x = -118, y = -186, a = .12, b = 1 + .05 * sin(now * 1.3), put = (dx, dy, z, l, w, h, c, s = 0) => thing(out, x + (dx * cos(a) - dy * sin(a)) * 1.25, y + (dx * sin(a) + dy * cos(a)) * 1.25, z, a + s, l * 1.25, w * 1.25, h * 1.25, c, 3), coat = [.30, .36, .42], legs = [.42, .30, .18];
  put(0, 0, .5, .85, .48, .40 * b, coat); put(-1.2, .20, .3, .75, .19, .19, legs, .06); put(-1.2, -.18, .3, .75, .19, .19, legs, -.05); put(-2.0, .28, .32, .16, .13, .26, [.12, .08, .06]); put(-2.0, -.24, .32, .16, .13, .26, [.12, .08, .06]); put(.30, .52, .55, .42, .13, .13, coat, 2.2); put(.30, -.52, .55, .42, .13, .13, coat, -2.2); put(1.12, 0, .72, .62, .60, .07, [.80, .62, .30]); put(1.10, 0, .85, .32, .32, .22, [.86, .69, .36]); put(1.10, 0, .84, .34, .34, .09, [.62, .14, .10]);
  put(-.2, 1.35, .2, 2.1, .05, .05, [.45, .28, .14], .1); put(1.95, 1.72, .2, .2, .05, .05, [.45, .28, .14], 1.4); put(1.80, 1.98, .2, .2, .05, .05, [.45, .28, .14], 3.0);
}
function kite(out) { // a red one, going round
  const t = now * .07, x = 150 * sin(t) + 60 * sin(t * 2.3), y = 90 * cos(t * 1.3) + 20, u = 150 * cos(t) + 138 * cos(t * 2.3), v = -117 * sin(t * 1.3), a = atan2(v, u), c = cos(a), s = sin(a), z = 14.5, put = (dx, dy, dz, l, w, h, col, q = 0) => thing(out, x + (dx * c - dy * s) * 1.5, y + (dx * s + dy * c) * 1.5, z + dz, a + q, l * 1.5, w * 1.5, h, col, 3), R = [.50, .20, .08], D = [.10, .07, .06], P = [.80, .62, .48];
  put(0, 0, 0, .85, .17, .15, R); put(.85, 0, 0, .2, .12, .1, P); for (const e of [1, -1]) { put(.12, e * .85, .1, .26, .80, .05, R, e * .22); put(-.05, e * 1.95, .15, .22, .62, .05, P, e * .45); put(-.28, e * 2.6, .15, .16, .45, .05, D, e * .7); put(-1.15, e * .16, 0, .45, .10, .04, R, -e * .28); }
}

// ---- the frame

let quality = query.has('full') ? 1 : .7, slow = 0, fast = 0, patience = 20, last = 0, press = 0, fade = 0, timer = null, waiting = null;
function fitCanvas() { const r = min(devicePixelRatio || 1, 2), w = canvas.clientWidth * r, h = canvas.clientHeight * r, k = min(1, Math.sqrt(2.3e6 / (w * h))) * quality; picture.resize(max(2, Math.round(w * k)), max(2, Math.round(h * k))); }
function judge(ms, gpu) { // sharper while there is time for it
  if (query.has('full')) return; const over = gpu ? 11.5 : 23, under = gpu ? 7.5 : 17.6; slow = ms > over ? slow + 1 : max(0, slow - .5); fast = ms < under ? fast + 1 : 0; if (slow > 14) { quality = max(.4, quality * .86); slow = fast = 0; patience = 150; } else if (fast > patience && quality < 1) { quality = min(1, quality * 1.12); fast = slow = 0; }
}
function paint(ms) {
  requestAnimationFrame(paint); const dt = min(.1, (ms - last) / 1000 || .016); last = ms; if (picture.gl.isContextLost()) return;
  for (let left = dt, n = 0; left > 1e-4 && n < 4; n++) { const d = min(left, 1 / 30); step(d); left -= d; } look(dt); fitCanvas();
  loose.length = 0; dog.parts(loose, now); shepherd(loose); kite(loose); picture.load(flock, camera); const lamp = light(); press += dt; fade += dt; const treading = fade > .15 ? (fade = 0, -1) : press > 1 / 12 ? (press = 0, state === 'show' || state === 'wolf' ? 2 : 0) : 0;
  const gl = picture.gl; if (timer && !waiting) { waiting = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, waiting); picture.draw({ camera, light: lamp, now, things: new Float32Array(loose), treading }); gl.endQuery(timer.TIME_ELAPSED_EXT); }
  else { picture.draw({ camera, light: lamp, now, things: new Float32Array(loose), treading }); if (waiting && gl.getQueryParameter(waiting, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) judge(gl.getQueryParameter(waiting, gl.QUERY_RESULT) / 1e6, true); gl.deleteQuery(waiting); waiting = null; } }
  if (now - lastMove > 2.5 && canvas.style.cursor !== 'none') canvas.style.cursor = 'none';
  if (!timer) judge(dt * 1000, false); sound.follow({ state, flock, night: lamp.night });
}

function begin() {
  try { picture = new Picture(canvas, N, small); } catch (e) { console.warn(e); $('#sorry').hidden = false; return; }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); $('#lost').hidden = false; }); timer = picture.gl.getExtension('EXT_disjoint_timer_query_webgl2'); const work = picture.prepare(), bar = $('#wait');
  const go = () => { try { const { value, done } = work.next(); if (!done) { bar.style.setProperty('--far', value); requestAnimationFrame(go); return; } } catch (e) { if (picture.gl.isContextLost()) return; console.error(e); $('#sorry').hidden = false; return; }
    bar.hidden = true; perform(true); sound.play(); camera.x = dog.x; camera.y = dog.y; last = performance.now(); started = true; document.body.classList.add('ready'); requestAnimationFrame(paint); };
  requestAnimationFrame(go);
}
begin();
