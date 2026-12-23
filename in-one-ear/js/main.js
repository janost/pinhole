import { GL, abs, clamp, min, max, round, mod } from './gl.js';
import { House } from './house.js';
import { Post, POST_SOURCES } from './post.js';
import { Show } from './show.js';
import { Conductor } from './conductor.js';
const canvas = document.querySelector('canvas'), $ = id => document.getElementById(id), stop = $('stop'), said = $('said'), page = document.body; let G;
const sorry = why => { page.className = why; }; try { G = new GL(canvas); } catch (e) { sorry('sorry'); throw e; }
const house = new House(G), P = {}; for (const k in POST_SOURCES) P[k] = G.program(k, ...POST_SOURCES[k]); const post = new Post(G, P), sound = new Conductor(), show = new Show(house.ear, sound); house.ear.load('ear.bin').catch(() => sorry('sorry'));

// ---- the picture: it starts at half size and grows for as long as the frames keep coming in time ----
const LEAST = .4, MOST = .8; let last = 0, scale = .5, slow = 0, quick = 0, lost = false, shown = {};
function resize() { const k = min(devicePixelRatio || 1, 2), W = max(1, round(innerWidth * k)), H = max(1, round(innerHeight * k)), most = Math.sqrt(1.5e6 / (W * H)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } const s = min(scale * (k > 1.4 ? .8 : 1), most, 1); post.resize(max(2, round(W * s)), max(2, round(H * s))); return W / H; }
/** Frames are timed on the graphics card where the browser allows it, and by the gap between them where it doesn't. Slow makes the picture coarser at once, quick makes it finer after a while.
    A long gap alone never goes below half size: some screens only show thirty frames a second. */
const gl = G.gl, clock = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let asked = null, cost = 0, told = -1e9, gap = 16;
function pace(ms, now) {
  gap += (ms - gap) * .1; if (asked && gl.getQueryParameter(asked, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(clock.GPU_DISJOINT_EXT)) { cost += (gl.getQueryParameter(asked, gl.QUERY_RESULT) / 1e6 - cost) * .15; told = now; } gl.deleteQuery(asked); asked = null; }
  const timed = now - told < 1000, late = gap > 24 && scale > .5, slowly = timed && cost > 13 || late, quickly = timed ? cost < 9 && gap < 40 : gap < 18.5;
  if (slowly) { quick = 0; if (++slow > 8 && scale > LEAST) { scale = max(late && cost < 13 ? .5 : LEAST, scale - .07); slow = -30; } } else { slow = slow < 0 ? slow + 1 : 0; quick = quickly ? quick + 1 : 0; if (quick > 100 && scale < MOST) { scale = min(MOST, scale + .05); quick = 0; } }
}
const text = (el, words) => { el.textContent = ''; el.classList.toggle('on', !!words); let i = 0; for (const word of (words || '').split(' ')) { const w = document.createElement('span'); for (const c of word) { const s = document.createElement('i'); s.textContent = c; s.style.setProperty('--i', i++); w.append(s); } el.append(w, ' '); i++; } };
function words(S) {
  if (shown.words !== S.words) { shown.words = S.words; text(said, S.words); }
  if (shown.stop !== S.stopLabel) { shown.stop = S.stopLabel; if (S.stopLabel) stop.textContent = S.stopLabel; stop.classList.toggle('on', !!S.stopLabel); stop.disabled = !S.stopLabel; }
  for (const k of ['title', 'credit']) if (shown[k] !== S[k]) { shown[k] = S[k]; $(k).classList.toggle('on', S[k]); }
}
function frame(now) {
  if (lost) return; requestAnimationFrame(frame); const ms = now - last, dt = clamp(ms / 1000, 0, .1); last = now; if (!G.ready()) return; if (ms < 200) pace(ms, now);
  const aspect = resize(), S = show.step(dt, aspect, post.h); const time = clock && !asked; if (time) { asked = gl.createQuery(); gl.beginQuery(clock.TIME_ELAPSED_EXT, asked); } if (S.state === 'arrive' && S.t > .3) house.warm(S, post.deep); house.draw(S, post.deep); post.finish(S.post); if (time) gl.endQuery(clock.TIME_ELAPSED_EXT); words(S);
}
requestAnimationFrame(t => { last = t; frame(t); });

// ---- hands ----
const at = e => [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; let held = null;
const point = e => { const [x, y] = at(e); show.pointer = [x, y, show.time]; return show.pick(x, y); };
canvas.addEventListener('pointerdown', e => { sound.wake(); canvas.setPointerCapture?.(e.pointerId); const k = point(e); if (show.state === 'arrive') show.button(); else if (k !== null) { show.strike(k); held = k; } });
canvas.addEventListener('pointermove', e => { const k = show.over = point(e); if (held !== null && k !== null && mod(k, 12) !== mod(held, 12)) { show.strike(k); held = k; } canvas.style.cursor = k !== null || show.state === 'arrive' ? 'pointer' : ''; });
for (const t of ['pointerup', 'pointercancel', 'pointerleave']) canvas.addEventListener(t, () => held = show.over = null);
addEventListener('wheel', e => { e.preventDefault(); if (show.state === 'arrive' && show.t > 1) { show.pushed = (show.pushed || 0) + abs(e.deltaY); if (show.pushed > 160) { show.pushed = 0; sound.wake(); show.button(); } } else show.rush = clamp(show.rush + e.deltaY * (e.deltaMode ? 16 : 1) * .004, -2.6, 5); }, { passive: false });
stop.addEventListener('click', () => { sound.wake(); show.button(); stop.blur(); });
const KEYS = 'awsedftgyhuj'; addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; const n = KEYS.indexOf(e.key.toLowerCase()); if (e.repeat) return; sound.wake(); if (n >= 0 && show.state === 'number') { const base = Math.ceil(show.phi); show.strike(base + mod(n - base, 12)); } else if (e.key === 'Escape' || (e.key === 'Enter' || e.key === ' ') && document.activeElement === page) { e.preventDefault(); if (shown.stop) show.button(); } else if (e.key === 'm') $('sound').click(); });
$('sound').addEventListener('click', e => { sound.wake(); const on = !sound.on; sound.quiet(!on); e.currentTarget.setAttribute('aria-pressed', on); });
document.addEventListener('visibilitychange', () => { if (document.hidden) sound.sleep(); else if (sound.D) sound.wake(); last = performance.now(); });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; sound.sleep(); sorry('lost'); });
