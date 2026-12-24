// Boot, input, the frame loop, and keeping up with whatever GPU this is.
import { clamp, ease, max, min, sqrt } from './gl.js';
import { Render } from './render.js';
import { Hands } from './hands.js';
import { Show } from './story.js';

const $ = s => document.querySelector(s), canvas = $('canvas'), body = document.body, fail = e => { console.error(e); if (/hands|fetch/i.test(e.message)) $('#sorry').textContent = 'The hands didn\u2019t arrive. Reload the page to try again.'; body.className = 'sorry'; };
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); body.className = 'lost'; });

try {
  const R = new Render(canvas), H = await Hands.load(R.G, 'models/'), show = new Show(R, H), ptr = [0, 0], aim = [0, 0]; let last = 0, ready = false, n = 0, sum = 0, was = 0, cap = 1, rest = 0, top = 1;
  // Pixels: about two million on the screen at most. The scene behind them gets 1.1 million at most, and fewer if this machine can't draw them in time.
  const fit = () => { const d = min(devicePixelRatio || 1, 2), W = innerWidth * d, H_ = innerHeight * d, k = min(1, sqrt(2.05e6 / (W * H_))); top = min(1, sqrt(1.1e6 / (W * k * H_ * k))); R.scale = min(R.scale, top); R.resize(max(2, W * k), max(2, H_ * k)); };
  R.scale = .75; addEventListener('resize', fit);
  // Slow frames cost a step of resolution. If that doesn't help, something else is slow, so the step is taken back. Quick frames earn a step up.
  const govern = gap => {
    if (was) { if (gap > was * .93) { R.scale = min(top, R.scale / .85); rest = 25; } else cap = min(cap, R.scale + .05); was = 0; fit(); return; } if (rest-- > 0) return;
    if (gap > .0225 && R.scale > .45) { was = gap; R.scale *= .85; fit(); } else if (gap < .0185 && R.scale < min(cap, top)) { R.scale = min(cap, top, R.scale + .1); fit(); }
  };
  const see = e => { aim[0] = clamp(e.clientX / innerWidth * 2 - 1, -1, 1); aim[1] = clamp(1 - e.clientY / innerHeight * 2, -1, 1); };
  addEventListener('pointermove', see, { passive: true }); addEventListener('pointerdown', e => { see(e); if (e.target === canvas || e.target === body) show.press([...aim], e); });
  addEventListener('touchmove', e => { if (e.cancelable) e.preventDefault(); }, { passive: false }); addEventListener('touchstart', e => show.touches = e.touches.length, { passive: true });
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'm') return show.sound.toggle(); show.key(e.key, e); });
  document.addEventListener('visibilitychange', () => show.sound.hush(document.hidden));
  const frame = now => {
    requestAnimationFrame(frame); now /= 1000; const gap = now - last; last = now; if (R.G.gl.isContextLost()) return; if (!ready) { try { if (!R.G.ready()) return; } catch (e) { fail(e); return; } ready = true; fit(); body.classList.add('ready'); show.begin(); return; }
    const dt = clamp(gap, .001, .05);
    if (gap < .25) { sum += gap; if (++n >= 40) { govern(sum / n); n = sum = 0; } }
    const t = show.reduced ? 3 : 9; // The view follows the hand, but takes most of a second to cross the screen. Any faster and shaking the mouse makes the colours flash.
    for (const i of [0, 1]) ptr[i] += clamp(ease(ptr[i], aim[i], t, dt) - ptr[i], -2.2 * dt, 2.2 * dt);
    show.frame(now, dt, ptr, R.canvas.width / R.canvas.height);
  };
  requestAnimationFrame(frame); if (/bench/.test(location.hash)) window.__show = show;   // for the test bench
} catch (e) { fail(e); }
