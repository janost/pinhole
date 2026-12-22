// Boot, loop, input.
(() => {
  const $ = s => document.querySelector(s), canvas = $('#c'), { clamp } = EV;
  let R, scale = 0.8, last = 0, running = false, slow = 0, fast = 0, ema = 16, top = 1, topT = 0, sinceUp = 1e9;
  const size = () => { const d = Math.min(devicePixelRatio || 1, 1.5), W = Math.max(2, Math.round(innerWidth * d)), H = Math.max(2, Math.round(innerHeight * d)); R.resize(W, H, scale); EV.dir.aspect = W / H; };

  // Fixed-ish steps of about a sixtieth, however long the frame took.
  const step = dt => { const n = Math.max(1, Math.round(dt * 60)); for (let i = 0; i < n; i++) EV.sim.tick(dt / n); };
  const draw = dt => { EV.dir.update(dt); R.frame(EV.sim.present(EV.dir.eye)); };

  const loop = now => {
    if (!running) return; requestAnimationFrame(loop);
    const raw = now - last; last = now; const dt = clamp(raw / 1000, 0.001, 0.05);
    step(dt); draw(dt); EV.ui.frame(dt); EV.sound.frame(dt);
    // Keep the frame rate by trading resolution.
    if (raw < 120) {
      ema += (raw - ema) * 0.08; sinceUp += raw; if ((topT -= raw) < 0) top = 1;
      if (ema > 21.5) { fast = 0; if (++slow > 30 && scale > 0.52) { if (sinceUp < 4000) { top = scale * 0.95; topT = 30000; } scale = Math.max(0.52, scale * 0.86); slow = 0; ema = 17; size(); } }
      else { slow = 0; if (ema < 17.7 && ++fast > 80 && scale * 1.09 <= top + 0.01) { scale = Math.min(1, scale * 1.09); fast = 0; sinceUp = 0; size(); } }
    }
  };

  const fail = m => { document.body.classList.remove('ready'); document.body.classList.add('failed'); $('#fail').textContent = m; };
  const boot = async () => {
    try { R = EV.Renderer(canvas); } catch (e) { return fail('This walk needs WebGL 2 with floating-point colour, and this browser or graphics driver does not offer it.'); }
    const yieldTo = () => new Promise(r => setTimeout(r, 0)), note = $('#load');
    try { for (const [label, fn] of R.steps) { note.textContent = label; await yieldTo(); while (label === 'Checking the tides' && !R.ready()) await new Promise(r => setTimeout(r, 30)); fn(); } } catch (e) { console.error(e); return fail('The building would not stand up: ' + e.message.slice(0, 300)); }
    EV.sim = new EV.Sim(); EV.dir = new EV.Director(EV.sim); EV.R = R;
    size(); addEventListener('resize', size);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); running = false; fail('The graphics driver let go of the picture. Reload to start again.'); });
    document.body.classList.add('ready');
    EV.ui.start(EV.sim, EV.dir); EV.sound.bind(EV.sim, EV.dir);
    running = true; last = performance.now(); requestAnimationFrame(loop);
  };
  addEventListener('load', boot);
})();
