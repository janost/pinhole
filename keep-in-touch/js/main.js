import { gl, start } from './gl.js';
import * as people from './people.js';
import * as moves from './moves.js';
import * as pins from './pins.js';
import { Mind } from './mind.js';
import { Sound } from './sound.js';

const canvas = document.querySelector('canvas'), fail = m => { document.body.className = m; };
let F, mind, kx, ky, native, pitch, first = true, last = 0, eye = [0, 0], lost = false, text = '';

/** Pins are a whole number of pixels wide, or the plain wall would shimmer. */
function fit() {
  const w = innerWidth, h = innerHeight, dpr = devicePixelRatio || 1; native = Math.max(4, Math.round(Math.min(8, Math.max(3.6, w / 319)) * dpr)); pitch = native / dpr; ky = Math.round(native * .866);
  const nx = Math.ceil(w / pitch), row = ky / native, ny = Math.ceil(h / pitch / row); kx = native; while (kx > 4 && nx * kx * ny * kx * row > 2.0e6) kx--;
  F = pins.field(nx, ny, row); canvas.style.width = nx * pitch + 'px'; canvas.style.height = ny * pitch * row + 'px'; scaleTo(kx); first = true;
  if (mind) mind.resize(F.size); eye = [F.size[0] / 2, F.size[1] / 2];
}
function scaleTo(k) { kx = k; canvas.width = F.nx * k; canvas.height = F.ny * Math.round(k * F.row); }

// ---- the visitor -------------------------------------------------------------------------------------------------------
const fingers = new Map(); let hover = null, stroke = null, moved = 0;   // moved: when the drawing finger last moved
const at = e => { const p = [e.clientX / pitch, F.size[1] - e.clientY / pitch]; return [p[0], Math.max(0, p[1])]; };
const dm = p => [p[0] / mind.S, p[1] / mind.S];
canvas.addEventListener('pointerdown', e => { if (!mind) return; try { canvas.setPointerCapture(e.pointerId); } catch {} const p = at(e); fingers.set(e.pointerId, { p, from: p, t: performance.now(), far: 0 }); if (fingers.size === 1) stroke = [dm(p)]; else stroke = null; if (e.pointerType === 'mouse') hover = p; });
canvas.addEventListener('pointermove', e => { if (!mind) return; const p = at(e), f = fingers.get(e.pointerId); if (e.pointerType === 'mouse') hover = p; if (!f) return; f.p = p; f.far = Math.max(f.far, Math.hypot(p[0] - f.from[0], p[1] - f.from[1])); if (stroke) { const a = dm(p), b = stroke.at(-1); if (Math.hypot(a[0] - b[0], a[1] - b[1]) > .03) { stroke.push(a); moved = performance.now(); } } });
const up = e => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); const quick = performance.now() - f.t < 300 && f.far < 5; if (quick && e.type === 'pointerup') mind.tap(...dm(f.p)); else if (stroke && f.far > 9 && performance.now() - moved < 1600) mind.draw(stroke); stroke = null; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
document.addEventListener('pointerleave', () => { hover = null; }); canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !fingers.size) hover = null; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; fail('lost'); });

// ---- sound: starts with the first press, M or the button turns it off --------------------------------------------------
let ears = null, on = true; const button = document.querySelector('button');
function listen() { if (!ears && on) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ears = new Sound(new C()); } if (ears && on && ears.ctx.state !== 'running') ears.ctx.resume(); }
function toggle() { on = !on; button.setAttribute('aria-pressed', on); if (on) listen(); else ears?.ctx.suspend(); }
for (const e of ['pointerup', 'keydown']) addEventListener(e, () => listen()); button.addEventListener('click', toggle); addEventListener('keydown', e => { if ((e.key === 'm' || e.key === 'M') && !e.repeat && !e.ctrlKey && !e.metaKey) toggle(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) ears?.ctx.suspend(); else if (on) ears?.ctx.resume(); });

// ---- every frame -------------------------------------------------------------------------------------------------------
let sum = 0, count = 0, tried = null, top = 99, hold = 60;
/** Fewer pixels when frames are late, more when there is time to spare, and no change that does not help. */
function pace(ms) {
  if (ms > 150 || hold-- > 0) return; sum += ms; if (++count < 40) return; const mean = sum / count, was = tried; sum = count = 0; tried = null;
  if (was && was.from > kx && mean > was.mean * .93) { top = was.from; hold = 900; return scaleTo(was.from); }   // it was not the pixels
  if (was && was.from < kx && mean > was.mean * 1.12) { top = was.from; return scaleTo(was.from); }
  if (mean > 22 && kx > 4) { tried = { from: kx, mean }; hold = 8; scaleTo(kx - 1); } else if (mean < 17.6 && kx < Math.min(native, top) && F.nx * (kx + 1) * F.ny * (kx + 1) * F.row < 4.2e6) { tried = { from: kx, mean }; hold = 8; scaleTo(kx + 1); }
}
function loop(now) {
  if (lost) return; requestAnimationFrame(loop); const ms = now - last, dt = Math.min(.05, Math.max(.001, ms / 1000)); last = now; pace(ms); const t = now / 1000;
  const down = [...fingers.values()], list = down.length ? down.map(f => f.p) : hover ? [hover] : [];
  mind.feel(list.map(p => { const [x, y] = dm(p); return { x, y, down: down.length > 0 }; }), dt); mind.frame(dt, !!(stroke && down[0]?.far > 9 && performance.now() - moved < 450));
  const s = mind.scene(dt), marking = down.length > 0;
  s.touches = list.map(([x, y], i) => { const f = down[i], age = f ? performance.now() - f.t : 0; return { x, y, r: marking ? 7 : 6, depth: marking ? Math.min(11, 4 + age * .05) : 4.5, mark: marking && f.far > 5 ? 1 : 0 }; });
  const g = [F.size[0] / 2 + (list[0] ? (list[0][0] - F.size[0] / 2) * .35 : Math.sin(t * .31) * F.size[0] * .12), F.size[1] / 2 + (list[0] ? (list[0][1] - F.size[1] / 2) * .3 : Math.cos(t * .23) * F.size[1] * .1)]; eye = eye.map((e, i) => e + (g[i] - e) * Math.min(1, dt * 1.6));
  const a = 2.78 + .25 * Math.sin(t * .11); s.eye = [...eye, Math.max(F.size[0], F.size[1]) * 2]; s.fine = kx >= native - 1; s.fresh = first; first = false;
  s.lamps = [{ dir: [Math.cos(a), Math.sin(a)], low: .16, color: [2.15, 2.0, 1.8] }, { dir: [Math.cos(a + 2.95), Math.sin(a + 2.95)], low: .17, color: [.36, .56, 1.05] }];
  if (s.text && s.text !== text) { const tall = Math.min(15, F.size[0] / 9, F.size[1] / 11); pins.letter(s.text, tall, F.size[0] / 2, tall * 1.25); } text = s.text;
  pins.frame(s, dt);
  if (on && down.length && navigator.vibrate) for (const e of s.events) if (e.kind === 'heart') navigator.vibrate([16, 230, 12]); else if (e.kind === 'knock') navigator.vibrate(24);   // on a phone you can feel it
  if (ears && ears.ctx.state === 'running') { const n = mind.noise(); ears.frame(n.stir, n.near, n.bond, n.breath, on ? s.events : []); }
}

try {
  if (!start(canvas)) fail('sorry');
  else {
    await Promise.all([people.load('people.bin'), pins.build()]); await moves.load('moves.bin'); fit(); mind = new Mind(F.size); people.warm(mind.name, true); for (const p of people.B.people) people.warm(p, false);
    let wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(fit, 120); }); canvas.className = 'on'; last = performance.now(); requestAnimationFrame(loop);
  }
} catch (e) { console.error(e); fail(gl && gl.isContextLost() ? 'lost' : 'sorry'); }
