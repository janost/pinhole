// Page: loading, text, input, and the clock.
'use strict';
(() => {
  const $ = (id) => document.getElementById(id), view = $('view'), title = $('title'), line = $('line'), hint = $('hint'), hintText = $('hintText'), ring = $('ring'), dot = $('dot'), S = Story.S, input = Story.input;
  let E, lineT, hintT, lastVP = null, labels = null, scale = 0.8, W = 0, H = 0;

  // ---- text ----
  const showHint = (s, ms) => { clearTimeout(hintT); hintText.textContent = s; hint.classList.toggle('off', !s); if (ms) hintT = setTimeout(() => hint.classList.add('off'), ms); };
  const names = Story.CAST.map((c) => { const d = document.createElement('div'); d.className = 'label off'; const b = document.createElement('b'); b.textContent = c.name; d.append(b, '\u25b3 ' + c.alt); document.body.insertBefore(d, title); return d; });
  const ui = {
    phase(p) {
      document.body.classList.toggle('ink', p === 'end');
      hint.querySelector('svg').style.display = p === 'title' || p === 'climb' ? '' : 'none';
      if (p === 'title') { title.classList.remove('off'); title.classList.remove('end'); showHint('hold to climb'); }
      if (p === 'climb') { title.classList.add('off'); }
      if (p === 'dark') showHint('');
      if (p === 'end') { title.classList.add('end'); title.classList.remove('off'); showHint('click, and they will move again'); }
      if (p === 'run') { title.classList.add('off'); }
      if (p === 'home') showHint('');
    },
    line(s, sec) { clearTimeout(lineT); if (!s) { line.style.opacity = 0; return; } const put = () => { line.textContent = s; line.style.opacity = 1; lineT = setTimeout(() => { line.style.opacity = 0; }, sec * 1000); }; if (+line.style.opacity) { line.style.opacity = 0; lineT = setTimeout(put, 700); } else put(); },
    hint() { showHint(matchMedia('(hover: none)').matches ? 'lean with a finger, tap to leap' : 'they go where you point. click to leap, again on landing to leap higher', 11000); },
    progress(u, hold) { ring.style.strokeDashoffset = 100 - 100 * u; dot.setAttribute('r', 3 + 3.5 * hold); if (u > 0.12) hint.classList.add('off'); },
    count(n) { Sound.voices(n); },
    labels(list, on) { labels = list; labels && (labels.on = on); if (!list) names.forEach((d) => d.classList.add('off')); },
  };
  function survey() {
    if (!labels || !lastVP) return; const placed = [];
    const at = labels.map((l) => ({ l, q: M4.project(lastVP, l.p) })).sort((a, b) => a.q[2] - b.q[2]);
    for (const { l, q } of at) {
      const d = names[l.i], x = (q[0] * 0.5 + 0.5) * W, y = (0.5 - q[1] * 0.5) * H - 34, box = title.classList.contains('off') ? null : title.getBoundingClientRect();
      const bad = q[2] < 0.5 || q[2] > 34 || x < 50 || x > W - 50 || y < 20 || y > H * 0.8 || placed.some((p) => Math.abs(p[0] - x) < 105 && Math.abs(p[1] - y) < 42) || (box && x > box.left - 60 && x < box.right + 60 && y > box.top - 50 && y < box.bottom + 20);
      d.classList.toggle('off', bad); if (bad) continue; placed.push([x, y]); d.style.opacity = labels.on * clamp(1.15 - q[2] / 34); d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
    }
  }

  // ---- hands ----
  let px = 0, py = 0, moved = 0;
  const point = (e) => { input.x = clamp(e.clientX / innerWidth * 2 - 1, -1, 1); input.y = clamp(1 - e.clientY / innerHeight * 2, -1, 1); input.seen = true; };
  view.addEventListener('pointerdown', (e) => { if (e.button) return; Sound.start(); view.setPointerCapture(e.pointerId); view.focus({ preventScroll: true }); point(e); input.down = true; input.lastT = S.t; px = e.clientX; py = e.clientY; moved = 0; });
  view.addEventListener('pointermove', (e) => {
    const drag = input.down && e.pointerType === 'mouse' && Story.phase !== 'climb' && Story.phase !== 'title'; if (!drag) point(e);
    if (input.down) { const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (drag && moved > 6) { const o = Story.orbit; o.az -= dx * 0.22; o.el = clamp(o.el + dy * 0.16, -30, 60); o.vaz = -dx * 5; o.vel = dy * 3; input.dragT = S.t; } }
  });
  const lift = (e) => { if (!input.down) return; input.down = false; input.lastT = S.t; if (moved < 8 && e.type === 'pointerup') Story.press(); };
  view.addEventListener('pointerup', lift); view.addEventListener('pointercancel', lift);
  view.addEventListener('wheel', (e) => { e.preventDefault(); const o = Story.orbit; o.zoom = clamp(o.zoom * Math.exp(e.deltaY * 0.0009), 0.45, 2.2); input.dragT = S.t; }, { passive: false });
  view.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    if (e.target === $('sound') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); if (e.repeat) return; Sound.start(); input.down = true; input.lastT = S.t; moved = 0; }
    if (e.code === 'ArrowLeft') input.keyX = -1; if (e.code === 'ArrowRight') input.keyX = 1; if (e.key === 'm') $('sound').click();
  });
  addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'ArrowUp') { if (e.target === $('sound')) return; input.down = false; input.lastT = S.t; Story.press(); } if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') input.keyX = 0; });
  document.addEventListener('visibilitychange', () => { Sound.sleep(document.hidden); last = 0; });
  addEventListener('blur', () => { input.down = false; input.keyX = 0; });
  $('sound').addEventListener('click', () => { Sound.mute(!Sound.muted); $('sound').textContent = Sound.muted ? 'sound off' : 'sound on'; });

  // ---- clock ----
  // Resolution follows the frame rate: down quickly when frames run long, up slowly when there is room.
  let last = 0, avg = 16, cool = 0;
  function pace(ms) {
    avg += (Math.min(ms, 80) - avg) * 0.06; cool -= ms; if (cool > 0) return;
    if (avg > 21.5 && scale > 0.42) { scale = Math.max(0.42, scale * clamp(18 / avg, 0.8, 0.95)); cool = 900; avg = 17.5; } else if (avg < 17.4 && scale < 1) { scale = Math.min(1, scale * 1.05); cool = 2600; }
  }
  function draw(dt) {
    const d = Math.min(devicePixelRatio || 1, 2), k = Math.min(1, 1920 / (innerWidth * d)); W = innerWidth; H = innerHeight;
    Story.update(dt); const r = E.render(S, dt, Math.round(W * d * k), Math.round(H * d * k), scale); lastVP = r.VP; survey();
  }
  function frame(t) { requestAnimationFrame(frame); const ms = last ? t - last : 16; last = t; if (ms < 200) pace(ms); draw(Math.min(ms / 1000, 0.05)); }

  (async () => {
    try {
      E = Engine(view); await Promise.all([E.load((u) => { $('loadText').textContent = 'Surveying ' + Math.round(u * 100) + '%'; }), document.fonts.ready]);
      Story.init(E, Sound, ui); draw(0.001); $('load').classList.add('off'); requestAnimationFrame(frame);
    } catch (err) { $('loadText').textContent = /WebGL2|float/.test(err.message) ? err.message + ' Try a current desktop browser with hardware acceleration on.' : 'Something slipped: ' + err.message; console.error(err); }
  })();
})();
