// Boot, input, words, and a frame loop that gives up resolution before it gives up frames.
import { canvas, supported } from './gl.js';
import { Render } from './render.js';
import { Sound } from './sound.js';
import { Show } from './show.js';

const $ = id => document.getElementById(id), dev = location.hash === '#dev', touch = matchMedia('(pointer: coarse)').matches;
const Press = touch ? 'Touch' : 'Click';

const page = {
  phase(p, rounds = 0) { document.body.dataset.phase = p; if (p === 'wait') { page.say(); $('start').textContent = rounds ? `${Press} when you think she is ready.` : `${Press}, and she will begin.`; } if (p === 'aria') setTimeout(() => page.hint(`Press and hold, and she will hold the note. It costs her.`), 9000); },
  say(it = '', en = '') { const n = $('words'); clearTimeout(page.w); n.classList.remove('on'); if (it || en) page.w = setTimeout(() => { $('it').textContent = it; $('en').textContent = en; n.classList.add('on'); }, 180); },
  aside(x) { const n = $('aside'); n.textContent = x; n.classList.add('on'); clearTimeout(page.a); page.a = setTimeout(() => n.classList.remove('on'), 2600); },
  hint(x) { const n = $('hint'); clearTimeout(page.h); if (!x || document.body.dataset.phase !== 'aria' || page.known) { page.known ||= !x; n.classList.remove('on'); return; } n.textContent = x; n.classList.add('on'); page.h = setTimeout(() => n.classList.remove('on'), 9000); },
  count(n) { $('count').textContent = n > 1 ? n.toLocaleString('en') : ''; },
};

function boot() {
  if (!supported) throw new Error('no WebGL2 float targets');
  const render = new Render(), sound = new Sound(), show = new Show(render, sound, page), s = show.s;
  for (const p of render.programs) p.ready();
  let scale = 1, sum = 0, n = -90, calm = 0, wait = 0, tried = null;
  const fit = () => { const d = Math.min(devicePixelRatio || 1, 2), w = innerWidth * d, h = innerHeight * d, k = Math.min(1, Math.sqrt(2.2e6 / (w * h))) * scale; render.resize(w * k, h * k); };
  fit(); addEventListener('resize', fit); page.phase('wait');

  const xy = e => [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2];
  canvas.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); canvas.setPointerCapture?.(e.pointerId); show.press(...xy(e)); });
  addEventListener('pointermove', e => show.move(...xy(e))); for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, () => show.lift());
  addEventListener('pointerup', () => { if (sound.ctx) sound.open(); }); // on touch screens only lifting the finger counts as permission to make noise
  canvas.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('pointerleave', () => { show.mouse.x = 9; });
  addEventListener('keydown', e => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Space' || e.code === 'Enter') { if (e.target === $('sound')) return; e.preventDefault(); if (show.phase === 'wait') show.begin(); else if (show.phase === 'aria') show.holding = true; } if (e.key === 'm') mute(); });
  addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'Enter') show.lift(); });
  const mute = () => { sound.mute(!sound.muted); $('sound').textContent = sound.muted ? 'Sound off' : 'Sound on'; }; $('sound').addEventListener('click', mute);
  document.addEventListener('visibilitychange', () => { last = 0; if (sound.ctx) document.hidden ? sound.ctx.suspend() : sound.ctx.resume(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });

  const step = dt => { show.update(dt); render.frame(dt, s); };
  step(1 / 60); for (let i = 0; i < 150; i++) render.pour(.033, s); // let the colours settle before anyone sees them
  let last = 0; const loop = now => {
    requestAnimationFrame(loop); if (!last) { last = now; return; } const raw = now - last; last = now; step(Math.min(raw / 1000, .05));
    // Every 40 frames: drop the resolution if they ran long, undo it if that did not help, creep back when there is room.
    if (raw < 250 && ++n > 0) { sum += raw; if (n === 40) { const ms = sum / n; sum = n = 0; if (wait) wait--; if (tried && ms > tried.ms * .93) { scale = tried.scale; wait = 14; tried = null; fit(); } else { tried = null; if (ms > 20.5 && scale > .5 && !wait) { tried = { scale, ms }; scale = Math.max(.5, scale * (ms > 30 ? .78 : .88)); calm = 0; fit(); } else if (ms < 17.6 && scale < 1) { if (++calm > 7) { scale = Math.min(1, scale * 1.1); calm = 0; fit(); } } else calm = 0; } } }
  };
  window.SOAP = { render, sound, show, s, step, fit, get scale() { return scale; } }; // #dev stops the clock so the piece can be stepped by hand
  if (!dev) requestAnimationFrame(loop); document.body.classList.add('up');
}

// Let the title paint before the house is built. A tab opened in the background gets no animation frames, so it goes by the clock.
let begun = false;
const start = () => { if (begun) return; begun = true; try { boot(); } catch (e) { console.error(e); $('start').textContent = 'This needs WebGL2 with float render targets, and this browser does not have them.'; document.body.classList.add('up'); } };
if (dev) start(); else { requestAnimationFrame(() => setTimeout(start, 40)); setTimeout(start, 1200); }
