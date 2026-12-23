// Boot, input, the frame loop, and keeping up with whatever GPU this is.
import { clamp, ease, min, max, sqrt } from './math.js';
import { Stage } from './render.js';
import { Show } from './show.js';
import { Sound } from './sound.js';

const $ = s => document.querySelector(s), canvas = $('canvas'), body = document.body, said = $('#say'), fail = e => { console.error(e); body.className = 'sorry'; };
let stopped = false; canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stopped = true; body.className = 'lost'; });
const asks = { ready: $('#ready'), lot: $('#lots'), sure: $('#sure'), again: $('#again') }, lots = [...asks.lot.children]; let asking = null, hushed = 0;

/** A line, one word after another. '' clears it. */
function say(text, how = '') { clearTimeout(hushed); said.classList.add('gone'); hushed = setTimeout(() => { said.className = how; said.replaceChildren(...text.split(' ').flatMap((w, i) => { const s = document.createElement('span'); s.textContent = w; s.style.setProperty('--i', i); return [s, ' ']; })); }, said.textContent.trim() ? 260 : 0); }

try {
  const small = min(screen.width, screen.height) < 600 || innerWidth < 600, still = matchMedia('(prefers-reduced-motion: reduce)').matches, R = new Stage(canvas, small), sound = new Sound(), p = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 };
  const ask = (what, names) => { asking = what; for (const k in asks) asks[k].hidden = k !== what; if (what === 'lot') lots.forEach((b, i) => { b.querySelector('i').textContent = names[i].join(', '); b.classList.remove('over'); }); };
  const show = new Show(R, { say, ask, sound, still }); if (/^#at=/.test(location.hash)) globalThis.trick = show;
  const answer = n => { if (!asking) return; const was = asking; if (was !== 'lot' || n < 3) { show.answer = n; show.idle = false; } canvas.focus({ preventScroll: true }); };
  asks.ready.addEventListener('click', () => answer(0)); asks.again.addEventListener('click', () => answer(0)); [...asks.sure.children].forEach((b, i) => b.addEventListener('click', () => answer(i)));
  lots.forEach((b, i) => { b.addEventListener('click', () => answer(i)); for (const n of ['pointerenter', 'focus']) b.addEventListener(n, () => { if (asking === 'lot' && show.over !== i) { show.over = i; sound.card(i * 9); } }); for (const n of ['pointerleave', 'blur']) b.addEventListener(n, () => { if (asking === 'lot') show.over = -1; }); });
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'm') return void toggle(); sound.begin(); if (asking === 'lot') { const n = '123'.indexOf(e.key); if (n >= 0) answer(n); else if (/^Arrow/.test(e.key)) { const at = lots.indexOf(document.activeElement); lots[clamp(at < 0 ? 1 : at + (/Right|Down/.test(e.key) ? 1 : -1), 0, 2)].focus(); } } else if ((e.key === ' ' || e.key === 'Enter') && document.activeElement.tagName !== 'BUTTON' && (asking === 'ready' || asking === 'again')) { e.preventDefault(); answer(0); } });
  const see = e => { p.tx = clamp(e.clientX / innerWidth * 2 - 1, -1, 1); p.ty = clamp(1 - e.clientY / innerHeight * 2, -1, 1); }; addEventListener('pointermove', see, { passive: true }); addEventListener('pointerdown', e => { see(e); if (!e.target.closest('#sound')) sound.begin(); if (e.target === canvas && asking === 'ready') answer(0); }); addEventListener('touchmove', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  const button = $('#sound'), toggle = () => button.setAttribute('aria-pressed', sound.toggle()); button.addEventListener('click', toggle); document.addEventListener('visibilitychange', () => sound.hush(document.hidden));

  /* About two million pixels on the screen at most. The scene behind them gets fewer if this machine can't draw them in time. */
  let top = 1; const fit = () => { const d = min(devicePixelRatio || 1, 2), k = min(1, sqrt(2.05e6 / (innerWidth * innerHeight * d * d))), W = innerWidth * d * k, H = innerHeight * d * k; top = min(1, sqrt(1.35e6 / (W * H))); R.scale = min(R.scale, top); R.resize(max(2, W), max(2, H)); }; addEventListener('resize', fit);
  let last = 0, sum = 0, n = 0, was = 0, cap = 1, rest = 2;
  const govern = gap => { if (was) { if (gap > was * .94) { R.scale = min(top, R.scale / .85); rest = 12; } else cap = min(cap, R.scale + .04); was = 0; fit(); return; } if (rest-- > 0) return; if (gap > .0215 && R.scale > .42) { was = gap; R.scale *= .85; fit(); } else if (gap < .0178 && R.scale < min(cap, top)) { R.scale = min(cap, top, R.scale + .07); rest = 1; fit(); } };

  let build = null, begun = false, fonts = false; document.fonts.load('40px Pasteboard').catch(() => {}).then(() => fonts = true);
  const frame = now => {
    if (stopped) return; requestAnimationFrame(frame); now /= 1000; const gap = now - last; last = now; const dt = clamp(gap, .001, .045);
    if (!begun) { try { if (!R.G.ready() || !fonts) return; for (let i = 0; i < 3 && R.printed < 23; i++) R.print(); if (R.printed < 23) return; } catch (e) { return void fail(e); } begun = true; fit(); body.classList.add('ready'); return; }
    /* the rest of the pack is printed while the title is being dealt, and the scenery after that */
    if (!R.print()); else if (!build) build = R.build(); else if (!R.built) R.built = build.next().done;
    const k = 1 - Math.exp(-dt * 14); p.vx += ((p.tx - p.x) * 14 - p.vx) * k; p.vy += ((p.ty - p.y) * 14 - p.vy) * k; p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k;
    const S = show.frame(dt, canvas.width / canvas.height, p); R.fly(S, dt); R.draw(S); sound.tick(show, dt); if (asking === 'lot') show.areas().forEach((a, i) => { const s = lots[i].style; s.left = a[0] * 100 + '%'; s.top = a[1] * 100 + '%'; s.width = a[2] * 100 + '%'; s.height = a[3] * 100 + '%'; lots[i].classList.toggle('over', show.over === i); });
    if (gap < .2) { sum += gap; if (++n >= 45) { govern(sum / n); n = sum = 0; } }
  };
  requestAnimationFrame(frame);
} catch (e) { fail(e); }
