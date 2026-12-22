// Boot, input, and the frame loop with a resolution governor.
'use strict';

(() => {
  const cv = document.getElementById('stage'), dev = /dev/.test(location.hash);
  // Let the first line of text paint before the shaders and the seating plan block the thread.
  if (dev) main(); else { let begun = false; const go = () => { if (!begun) { begun = true; main(); } }; requestAnimationFrame(() => setTimeout(go, 30)); setTimeout(go, 1500); }

  function main() {
  try { Show.start(); } catch (e) { const x = document.getElementById('err'); x.style.display = 'grid'; x.textContent = 'This piece needs WebGL2 with float render targets, and this browser said no.'; document.getElementById('cc').className = ''; console.error(e); return; }
  document.getElementById('cc').className = '';

  let cap = 1, acc = 0, n = 0, calm = 0, hold = 0, tried = null;
  const base = () => { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2), W = w * d, H = h * d, k = Math.min(1, Math.sqrt(2.1e6 / (W * H))); return [W, H, k]; };
  const fit = () => { const [W, H, k] = base(); Render.scale = clamp(k * cap, .35, 1); Render.resize(W, H); };
  fit(); addEventListener('resize', fit);

  const move = e => { Show.mx = clamp(e.clientX / innerWidth * 2 - 1, -1, 1); Show.my = clamp(e.clientY / innerHeight * 2 - 1, -1, 1); };
  cv.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); if (e.pointerType !== 'touch') move(e); Show.press(); });
  addEventListener('pointermove', move); for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, () => Show.release()); cv.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => { if (e.repeat) return; if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); Show.press(); } if (e.key === 'm') Sound.mute(!Sound.muted); }); addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'Enter') Show.release(); });
  document.addEventListener('visibilitychange', () => { last = 0; if (Sound.ctx) document.hidden ? Sound.ctx.suspend() : Sound.ctx.resume(); });
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });

  let last = 0;
  function loop(now) {
    requestAnimationFrame(loop); if (!last) { last = now; return; } const raw = now - last; last = now; const dt = Math.min(raw / 1000, .05);
    Show.update(dt); Show.render();
    // Every 45 frames: lower the resolution if they ran long, but undo it if that did not help (then the
    // hold-up is elsewhere), and creep back up when there is room.
    if (raw < 200) { acc += raw; if (++n === 45) { const ms = acc / n; acc = n = 0; if (hold > 0) hold--;
      if (tried && ms > tried.ms * .92) { cap = tried.cap; hold = 12; tried = null; Show.sub = 8; fit(); } else { tried = null; if (ms > 21 && cap > .55 && !hold) { tried = { cap, ms }; cap = Math.max(.55, cap * (ms > 30 ? .8 : .9)); calm = 0; fit(); } else if (ms < 17.5 && cap < 1) { if (++calm > 8) { cap = Math.min(1, cap * 1.08); calm = 0; Show.sub = 12; fit(); } } else calm = 0; } } }
  }
  // #dev in the URL stops the clock so the piece can be stepped by hand; #mute starts it silent.
  window.HYA = { fit, step(dt, n = 1) { for (let i = 0; i < n; i++) Show.update(dt); }, get cap() { return cap; } };
  if (!dev) requestAnimationFrame(loop);
  }
})();
