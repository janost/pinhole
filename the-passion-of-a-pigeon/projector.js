// Threads the film: fonts, input, sound permission, the clock.
'use strict';

(async () => {
  const cv = document.getElementById('screen'), margin = document.getElementById('margin'), sorry = document.getElementById('sorry');
  let film;
  try {
    await Cards.fonts();
    film = window.film = new Film(cv);
  } catch (e) {
    console.error(e);
    sorry.style.display = 'flex';
    sorry.textContent = 'The projector will not start. This picture needs a browser with WebGL 2.';
    return;
  }

  const say = (text, act) => {
    margin.classList.toggle('on', !!text);
    if (!text) return;
    margin.textContent = '';
    if (act) { const b = document.createElement('button'); b.textContent = text; b.onclick = act; margin.append(b); } else margin.textContent = text;
  };

  // Sound may only begin with a gesture, which is just as well: the picture has none until it is looked into.
  const listen = () => {
    if (!film.sound) { const C = window.AudioContext || window.webkitAudioContext; if (C) film.sound = new Sound(new C({ latencyHint: 'interactive' })); }
    if (film.sound && film.sound.c.state !== 'running') film.sound.c.resume();
  };

  const place = e => { const r = cv.getBoundingClientRect(); film.ptr = [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2]; film.ptrIn = true; };
  const press = () => {
    const n = film.s.name;
    if (n === 'gaze') { listen(); film.sound && film.sound.wake(); film.held = true; } else if (n === 'inside') {
      if (film.sound) film.sound.answer(film.ptr[0] * 0.8);
      film.ripple = film.strike();
    } else if (!film.s.last) film.cut(film.i + 1);
  };
  const release = () => { film.held = false; };

  cv.addEventListener('pointermove', place);
  cv.addEventListener('pointerdown', e => { place(e); cv.setPointerCapture(e.pointerId); press(); });
  for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, release);
  addEventListener('blur', release);
  cv.addEventListener('pointerleave', () => { film.ptrIn = false; });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLButtonElement) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(); }
    if (e.key === 'ArrowRight' && !film.s.last && film.s.name !== 'gaze') film.cut(film.i + 1);
  });
  addEventListener('keyup', release);

  film.onCut = s => {
    if (s.name === 'wide') say('a click hurries the court'); else if (s.name === 'glass') say('');
    if (s.name === 'back') say('');
    if (s.last) setTimeout(() => film.s === s && say('again', () => { say(''); film.company = 0; film.cut(0); }), 24000);
    cv.style.cursor = s.name === 'inside' ? 'none' : 'default';
  };

  // Resolution follows the machine: it drops when frames run long and is left alone otherwise.
  let last = 0, long = 0, seen = 0, was = '';
  const loop = now => {
    const dt = Math.min(0.1, (now - last) / 1000 || 0.016); last = now;
    film.tick(dt);
    const kind = film.s.live ? 'live' : 'still';
    if (kind !== was) { was = kind; seen = long = 0; }
    seen++; if (dt > (film.s.live ? 0.0235 : 0.055)) long++;
    if (seen === 45) { if (long > 22 && film.quality[kind] > 0.5) film.quality[kind] *= 0.84; seen = long = 0; }
    if (film.s.waits && film.t0 > 7 && !film.held && film.hold === 0 && !margin.classList.contains('on')) say('press and hold');
    if (film.held) say('');
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  document.addEventListener('visibilitychange', () => {
    last = performance.now();
    if (film.sound) document.hidden ? film.sound.c.suspend() : film.sound.c.resume();
  });
})();
