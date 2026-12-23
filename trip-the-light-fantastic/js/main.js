import { GL, clamp, min, max, round, sqrt } from './gl.js';
import { Stage } from './stage.js';
import { Show, MANY, START } from './show.js';
import { Sound, tune } from './sound.js';
const canvas = document.querySelector('canvas'), page = document.body, $ = id => document.getElementById(id), title = document.querySelector('h1'); let G; try { G = new GL(canvas); } catch (e) { page.className = 'sorry'; throw e; }
const gl = G.gl, stage = new Stage(G, MANY), sound = new Sound(), show = new Show(sound); show.gentle = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- the picture: it starts at about half size and grows for as long as the frames keep coming in time ----
const LEAST = .36, MOST = .85; let last = 0, scale = .55, slow = 0, quick = 0, lost = false, ready = false;
function resize() { const k = min(devicePixelRatio || 1, 2), W = max(1, round(innerWidth * k)), H = max(1, round(innerHeight * k)), most = sqrt(1.4e6 / (W * H)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } const s = min(scale, most); stage.size(max(16, round(W * s / 8) * 8), max(16, round(H * s / 8) * 8)); return W / H; }
const clock = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let asked = null, cost = 0, told = -1e9, gap = 16;
/** Frames are timed on the graphics card where the browser allows it, and by the gap between them where it doesn't. A long gap alone never goes below half size: some screens only show thirty frames a second. */
function pace(ms, now) {
  gap += (ms - gap) * .1; if (asked && gl.getQueryParameter(asked, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(clock.GPU_DISJOINT_EXT)) { cost += (gl.getQueryParameter(asked, gl.QUERY_RESULT) / 1e6 - cost) * .15; told = now; } gl.deleteQuery(asked); asked = null; }
  const timed = now - told < 1000, late = gap > 24 && scale > .5, slowly = timed && cost > 12 || late, quickly = timed ? cost < 8 && gap < 40 : gap < 18.5;
  if (slowly) { quick = 0; if (++slow > 8 && scale > LEAST) { scale = max(late && cost < 12 ? .5 : LEAST, scale - .06); slow = -30; } } else { slow = slow < 0 ? slow + 1 : 0; quick = quickly ? quick + 1 : 0; if (quick > 90 && scale < MOST) { scale = min(MOST, scale + .05); quick = 0; } }
}

// ---- words ----
let shown = '';
function words() {
  const mode = show.state === 'wait' ? 'wait' : show.state === 'thanks' && show.t > 5.2 ? 'thanks' : ''; if (page.className !== mode && !lost) { page.className = mode; if (mode === 'thanks') { title.textContent = 'Thank you for the dance'; $('ask').textContent = 'Once more'; } }
  const text = show.caption(); if (text !== shown) { shown = text; if (text) $('card').textContent = text; $('card').classList.toggle('on', !!text); } if (mode) title.style.setProperty('--x', (.4 + show.lead[0] * 1.6).toFixed(2));
}

function frame(now) {
  if (lost) return; requestAnimationFrame(frame); const ms = now - last, dt = clamp(ms / 1000, 0, .1); last = now; if (!ready) { if (stage.prepare()) { ready = true; tune().catch(() => {}); } return; } if (ms < 200) pace(ms, now);
  const aspect = resize(), S = show.step(dt, aspect, (all, jumped) => stage.lamps.record(all, jumped)); stage.lamps.dress(show.rows); words(); const time = clock && !asked; if (time) { asked = gl.createQuery(); gl.beginQuery(clock.TIME_ELAPSED_EXT, asked); }
  if (S.peek >= 0) stage.peek(S.dawn, START.eye, S.peek); stage.draw(S); if (time) gl.endQuery(clock.TIME_ELAPSED_EXT);
}
requestAnimationFrame(t => { last = t; frame(t); });

// ---- hands ----
const point = e => { show.pointer = { at: [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2], on: true, since: show.time }; }, ask = () => { sound.wake(); show.ask(); };
canvas.addEventListener('pointermove', point); canvas.addEventListener('pointerleave', () => { if (show.pointer) show.pointer.on = false; });
canvas.addEventListener('pointerdown', e => { point(e); canvas.setPointerCapture?.(e.pointerId); if (show.state === 'dance') { sound.wake(); show.hold(true); } else ask(); });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => show.hold(false)); addEventListener('blur', () => show.hold(false));
$('ask').addEventListener('click', () => { ask(); $('ask').blur(); canvas.focus({ preventScroll: true }); });
addEventListener('wheel', e => { e.preventDefault(); show.push(e.deltaY * (e.deltaMode ? 30 : 1)); }, { passive: false });
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const a = ARROWS[e.key], button = e.target.tagName === 'BUTTON'; if (e.key === 'm' || e.key === 'M') $('sound').click();
  if ((e.key === ' ' || e.key === 'Enter') && !button) { e.preventDefault(); if (!e.repeat) { if (show.state === 'dance') show.hold(true); else ask(); } } if (a) { e.preventDefault(); const at = show.pointer?.at || [0, 0]; show.pointer = { at: a.map((v, i) => clamp(v || at[i] * .6, -1, 1)), on: true, since: show.time }; }
});
addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') show.hold(false); });
$('sound').addEventListener('click', () => { sound.volume(!sound.on); $('sound').setAttribute('aria-pressed', sound.on); $('sound').blur(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { sound.sleep(); show.hold(false); } else if (sound.ctx) sound.wake(); last = performance.now(); });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; sound.sleep(); page.className = 'lost'; });

// #bar=60 opens the evening at bar 60, and `evening` is the show, for anybody with a console.
if (location.hash.startsWith('#bar=')) show.skip(clamp(parseFloat(location.hash.slice(5)) || 0, 0, 122)); window.evening = show; Object.defineProperty(show, 'scale', { get: () => scale });
