import { Renderer, Stocks } from './render.js';
import { Rig, clamp, lerp, ease } from './fold.js';
import * as sound from './sound.js';
import { binding, between, covers, W, H, LEAVES } from './book.js';
import { scenes, poses } from './scenes.js';
import land from './spreads/land.js';
import sea from './spreads/sea.js';
import town from './spreads/town.js';
import sky from './spreads/sky.js';
import turtle from './spreads/turtle.js';
import you, { TABLE } from './spreads/you.js';
import globe from './spreads/globe.js';

const canvas = document.querySelector('canvas');
const stocks = new Stocks(), R = new Renderer(canvas, stocks);
R.loadLand('land.png');
const book = covers(stocks.get); R.upload(book);
const PAGES = [land, sea, town, sky, turtle, you, globe], spreads = [];
// Each spread is cut out when it is first needed, or beforehand while the book is still shut.
const spread = i => { if (!spreads[i]) { const g = new Rig(stocks.get, W, H); PAGES[i](g); R.upload(g); spreads[i] = g; } return spreads[i]; };
spread(0);
const YOU = 5;      // the spread with a reader in it, whose table has this same book on it
const DOWN = 3;     // how many books deep the end happens

// ── the line ──
// T runs from the shut book (0) past the open spreads (1 to 6), down through the reader's own copy to the last spread (7),
// shuts that (8), comes back out through every reader and room on the way, shutting each (9), and turns the book over (10 = 0).
const OPEN = [1, 1, 1, 1, 1, 1, 0, 0];
const compose = (a, b) => [a[0] + a[3] * b[0], a[1] + a[3] * b[1], a[2] + a[3] * b[2], a[3] * b[3]];
// Where the table puts the small book, in the coordinates of the book it is in.
function onTable({ u, at }) { const s = between(binding(u, at), YOU), m = (s.a + s.b) / 2; return [s.O[0] + Math.cos(m) * TABLE.y, s.O[1] + Math.sin(m) * TABLE.y, -TABLE.v, TABLE.s]; }
const TO = onTable({ u: OPEN }), FIX = TO.slice(0, 3).map(v => v / (1 - TABLE.s)), UP = [-TO[0] / TABLE.s, -TO[1] / TABLE.s, -TO[2] / TABLE.s, 1 / TABLE.s];

function levels(T) {
  let d = 0, uAt, cam = T;
  if (T <= 6) { const u = Array.from({ length: LEAVES }, (_, j) => clamp(T - j)), q = clamp(T - YOU); uAt = k => k ? q > 0 && { u: [q, q, q, q, q, q, 0, 0], at: 6 } : { u }; }
  else if (T <= 7) {
    const q = T - 6, t = clamp((q - .62) / .38); d = DOWN * dive(q / .62); cam = 6 + t;
    uAt = k => k < DOWN ? { u: OPEN } : k === DOWN ? { u: [1, 1, 1, 1, 1, 1, t, 0] } : t < 1 && { u: [1, 1, 1, 1, 1, 1, t, t], at: 6 };
  } else if (T <= 8) { d = DOWN; uAt = k => k < DOWN ? { u: OPEN } : k === DOWN && { u: [1, 1, 1, 1, 1, 1, 1, T - 7] }; }
  else if (T <= 9) {
    const q = (T - 8) * DOWN, i = Math.min(DOWN - 1, Math.floor(q)), s = q - i, shut = DOWN - 1 - i; d = shut + 1 - ease(s, 0, .6);
    uAt = k => { const c = k > shut ? 1 : k === shut ? clamp((s - .28) / .64) ** 2.6 : 0; return k <= DOWN && { u: [1, 1, 1, 1, 1, 1, c, c], at: 6 }; };
  } else uAt = k => !k && { u: Array(LEAVES).fill(10 - T), at: LEAVES };
  const base = Math.min(DOWN, Math.floor(d + 1e-6)), frac = clamp(d - base), list = [];
  let sim = [0, 0, 0, 1];
  for (let k = base; k < base + 4; k++) { const s = uAt(k); if (!s) break; const g = between(binding(s.u, s.at), YOU); list.push({ ...s, sim }); if (g.b - g.a < .02) break; sim = compose(sim, onTable(s)); }
  sim = [0, 0, 0, 1];
  for (let k = base - 1; k >= 0; k--) { sim = compose(sim, UP); if (k > base - 3) list.push({ ...uAt(k), sim }); }
  return { list, frac, floor: sim, cam };
}
const dive = t => { t = clamp(t); return t * t * t * (t * (6 * t - 15) + 10); };

// ── state ──
let T = 0, time = 0, last = 0, flop = 0, flopV = 0, speed = 0;
const pointer = [0, 0], look = [0, 0];

function blend(list, T) { const i = Math.min(list.length - 2, Math.floor(T)), f = ease(T - i), a = list[i], b = list[i + 1], o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, j) => lerp(v, b[k][j], f)) : lerp(a[k], b[k], f); return o; }

function render() {
  const dpr = Math.min(devicePixelRatio || 1, 2) * quality, [w, h] = flat.size || [Math.round(innerWidth * dpr), Math.round(innerHeight * dpr)];
  R.resize(w, h);
  const items = [], lamps = [], S = levels(T); let base = 0;
  const push = (rig, sim) => { rig.write(R.panels, base * 16); items.push({ rig, base, sim, combs: rig.combs.map(c => ({ c, O: c.O, D: c.D, E: c.E, F: c.F, psi: c.psi, spin: c.spin })) }); base += rig.P.length; };
  for (const l of S.list) {
    const B = binding(l.u, l.at); book.bind(B); push(book, l.sim);
    for (let i = 0; i < LEAVES - 1; i++) {
      const s = between(B, i); if (s.b - s.a < .012) continue;
      const g = spread(i); g.eye = look; g.flop = flop * (T < i + 1.001 ? 1 : -1); g.set(s.a, s.b, s.O, time); push(g, l.sim);
      if (lamps.length < 8 && l.sim[3] < 3) for (const k of g.lights) lamps.push({ p: k.p.map((v, j) => v * l.sim[3] + l.sim[j]), c: k.c, r: k.r * l.sim[3] });
    }
  }
  const pose = blend(poses, S.cam), env = blend(scenes, S.cam);
  const fov = 28 * Math.PI / 180, asp = w / h, tf = Math.tan(fov / 2), unit = TABLE.s ** S.frac;
  const turning = Math.sin(Math.PI * clamp(S.cam % 1)), room = 1 + turning * (S.cam < 1 || (S.cam > 7 && S.cam < 8) || S.cam > 9 ? .2 : .05);
  const dist = Math.max(pose.hh / tf, pose.hw / (tf * asp)) * room, az = pose.az + look[0] * -.42 + .06 * Math.sin(time * .23) * (S.frac ? 0 : 1), el = clamp(pose.el + look[1] * .22 + (asp < .8 ? .11 : 0), .1, 1.5);
  const at = [pose.x, pose.y - Math.max(0, look[1]) * 1.5, pose.z], eye = [at[0] + Math.sin(az) * Math.cos(el) * dist, at[1] + Math.sin(el) * dist, at[2] + Math.cos(az) * Math.cos(el) * dist];
  const near = v => v.map((x, i) => FIX[i] + unit * (x - FIX[i]));   // on the way down everything shrinks towards one point
  const cam = { fov, eye: near(eye), at: near(at), near: dist * unit * .05, far: dist * unit * 40, focus: dist * unit * .97, lens: 1.25 };
  const l = Math.hypot(...env.dir);
  R.draw({ items, panels: base, cam, env: { ...env, lamps }, light: { dir: env.dir.map(v => v / l), at: near([pose.x * .5, 3, 0]), r: 17 * unit }, floor: S.floor, time, unit });
}

// ── turning ──
// Everything goes through T: a drag or the wheel moves it directly, letting go sends it to the next stop.
const LAST = 10, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let quality = R.small ? .8 : 1, turn = null, grab = null, started = false, idle = 0, wheelRest = 0, wheelDir = 0, rest = 0, next = 0, onward = false, shown = false;
const TIME = [3.1, 3.1, 3.1, 3.1, 3.1, 3.1, 8.8, 2.4, 8, 2.4];
const span = (a, b) => Math.max(...TIME.slice(Math.floor(Math.min(a, b)), Math.ceil(Math.max(a, b))));
function go(to, quick) { next = 0; to = clamp(to, 0, LAST); if (Math.abs(to - T) < 1e-4) return; const far = Math.abs(to - T); turn = { from: T, to, t: 0, tail: to > T && to > 7 ? to === 9 ? 1 : .8 : 1.45, d: Math.max(.35, span(T, to) * Math.min(1, far) ** .6) * (quick ? .75 : 1) }; }
// Pages open slowest at the end, where most of the rising happens. Books shut with a slam.
const glide = (t, tail) => 1 - (1 - t * t * (3 - 2 * t)) ** tail;
function begin() { if (!started) { started = true; document.body.classList.add('started'); } idle = 0; sound.start(); }
// Asking again while a page is on its way hurries it along and turns the one after.
const step = dir => { begin(); if (!turn) go(Math.round(T) + dir); else if (Math.sign(turn.to - turn.from) === dir) { next = dir; turn.hurry = 1.7; } else { next = 0; go(turn.to + dir); } };

canvas.addEventListener('pointerdown', e => { if (e.button || !e.isPrimary) return; begin(); canvas.setPointerCapture(e.pointerId); grab = { x: e.clientX, y: e.clientY, T, moved: false, v: 0, lx: e.clientX, lt: performance.now() }; });
addEventListener('pointermove', e => {
  if (e.isPrimary === false) return;
  const px = e.clientX / innerWidth * 2 - 1, py = e.clientY / innerHeight * 2 - 1;
  if (!grab && e.pointerType === 'mouse') flopV += clamp((px - pointer[0]) * .16, -.05, .05);   // a draught as the hand goes past
  if (e.pointerType === 'mouse' || grab) { pointer[0] = px; pointer[1] = py; }
  if (!grab) return;
  const dx = e.clientX - grab.x; if (!grab.moved && Math.abs(dx) > 7) { grab.moved = true; grab.x = e.clientX; grab.T = T; turn = null; document.body.classList.add('held'); return; }
  if (!grab.moved) return;
  const now = performance.now(), w = Math.min(innerWidth, 1000) * .62; grab.v = lerp(grab.v, (grab.lx - e.clientX) / w / Math.max(4, now - grab.lt) * 1000, .5); grab.lx = e.clientX; grab.lt = now;
  let to = grab.T - dx / w; const lo = Math.floor(grab.T + 1e-6), hi = Math.ceil(grab.T - 1e-6); to = clamp(to, Math.max(0, Math.min(lo, hi - 1)), Math.min(LAST, Math.max(hi, lo + 1))); grab.to = to;
});
const drop = e => { if (!grab) return; const g = grab; grab = null; document.body.classList.remove('held'); if (e.pointerType !== 'mouse') pointer[0] = pointer[1] = 0;
  if (!g.moved) { if (e.type !== 'pointercancel') step(e.clientX < innerWidth * .3 ? -1 : 1); return; }
  const v = performance.now() - g.lt > 90 ? 0 : g.v, home = Math.round(g.T), off = T - home; go(Math.abs(v) > .35 ? (v > 0 ? Math.ceil(T - 1e-3) : Math.floor(T + 1e-3)) : Math.abs(off) > .22 ? home + Math.sign(off) : home, true); };
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey) return; begin(); const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 30 : 1); if (!d) return; turn = null; wheelDir = Math.sign(d); wheelRest = .16; const at = rest; rest = clamp(at + clamp(d, -240, 240) / 1500, 0, LAST); }, { passive: false });
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key; if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k) && !(e.target.id === 'mute')) { e.preventDefault(); step(1); } else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); step(-1); } else if (k === 'Home') { begin(); go(0); } else if (k === 'm') toggle(); });
const muteBtn = document.querySelector('#mute'); let quiet = false;
function toggle() { quiet = !quiet; begin(); sound.mute(quiet); muteBtn.setAttribute('aria-pressed', quiet); }
muteBtn.addEventListener('click', toggle);
canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => location.reload());
document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));

const SAID = ['The world is flat: a proof, with pictures.', 'This is some land. It is flat.', 'The sea is flat too, and there is nothing in it.', 'Towns are flat. That is why people live in flats.', 'The sky is a ceiling. The lights are painted on.', 'The world does not rest on a turtle.', 'You are flat as well. Nobody likes to mention it.', 'In conclusion, the world is flat.', 'There you are. Flat.', 'There you are. Flat.'];
const live = document.querySelector('#said'), hint = document.querySelector('#hint'); let saidAt = -1;

function advance(dt) {
  const was = T;
  if (turn) { turn.t += dt / turn.d * (turn.hurry || 1); T = lerp(turn.from, turn.to, glide(clamp(turn.t), turn.tail)); if (turn.t >= 1) { const d = next; T = turn.to; onward = turn.from < T; turn = null; if (d && T < LAST) go(T + d, true); } rest = T; }
  else if (grab && grab.moved) { if (grab.to !== undefined) T += (grab.to - T) * (1 - Math.exp(-dt * 16)); rest = T; }
  else if (wheelRest > 0 || Math.abs(rest - T) > .002) { T += (rest - T) * (1 - Math.exp(-dt * 9)); if ((wheelRest -= dt) <= 0) { const f = T - Math.floor(T); go(wheelDir > 0 ? (f > .1 ? Math.ceil(T) : Math.floor(T)) : (f < .9 ? Math.floor(T) : Math.ceil(T))); } }
  else {
    idle += dt;
    if (!still && T < .2 && idle > 0) { // something knocks on the lid until somebody comes; the first time, it lets itself out
      if (!started && !shown && idle > 8.5) { shown = true; hint.textContent = 'Now turn the page.'; go(1); } else { const k = (idle + 1.2) % 3, up = k < .9 ? Math.sin(k / .9 * Math.PI) ** 2 * .075 : 0; T = rest = up; }
    }
    if (T === 8 && onward && idle > 1.5) go(9);
    if (T === 9 && onward && idle > 12) go(10);
    if (T === LAST) { T = rest = 0; idle = -4; }
  }
  if (turn || grab) idle = 0;
  const v = dt > 0 ? clamp((T - was) / dt, -3, 3) : 0, a = v - speed; speed = v;
  flopV += a * .16 * (T > 6 && T < 6.6 ? 0 : 1) + (-flop * 130 - flopV * 3.4) * dt; flop = clamp(flop + flopV * dt, -.03, .03); if (still) flop = 0;
  // Landings, and the slams at the end
  for (const h of [1, 2, 3, 4, 5, 6, 7]) if (was < h - .012 && T >= h - .012) { sound.land(.5 + Math.min(1, Math.abs(v))); flopV -= .1; }
  for (const h of [8, 8.307, 8.64, 8.973, 10]) if (was < h - .008 && T >= h - .008) sound.shut(h === 10 ? .5 : 1);
  if (was > .012 && T <= .012 && (turn || grab)) sound.shut(.7);
  const n = Math.round(T) % 10; if (Math.abs(T - Math.round(T)) < .02 && n !== saidAt) { saidAt = n; live.textContent = SAID[n]; }
  sound.update(PAGES.map((_, i) => { const d = T <= 6 ? T - (i + 1) : i < 6 ? (T < 7 ? (i === 5 ? -Math.max(0, (T - 6 - .62) / .38) : -1) : i === 5 && T > 8 && T < 9 ? -1 : -1) : T <= 7 ? -1 + Math.max(0, (T - 6 - .62) / .38) : 7 - T; return clamp(1 - Math.abs(d)); }), Math.abs(v) + Math.abs(flopV) * .4);
}

// Handy from the console: flat.pose(5, 0, 0, 0) goes straight to the turtle.
const flat = window.flat = { tick, wake: () => { ready = true; }, R, spreads, book, render, pose(t, x, y, s) { T = rest = t; look[0] = pointer[0] = x; look[1] = pointer[1] = y; time = s; }, get T() { return T; } };
let slow = 0, ready = false, frames = 0;
function tick(dt) {
  time += dt; if (ready) advance(dt);
  for (const i of [0, 1]) look[i] += (pointer[i] - look[i]) * (1 - Math.exp(-dt * 3));
  render();
}
function frame(now) {
  const raw = (now - last) / 1000; last = now; tick(Math.min(.05, raw || .016));
  // Fall back to fewer pixels if the machine cannot keep up.
  if (ready && raw < .2) { slow += raw > .024 ? 1 : -1.5; if (slow > 50 && quality > .5) { quality *= .84; slow = 0; } slow = Math.max(slow, -30); }
  if (!ready) { ready = true; document.body.classList.add('ready'); }
  if (++frames % 5 === 0) for (let i = 0; i < PAGES.length; i++) if (!spreads[i]) { spread(i); break; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
