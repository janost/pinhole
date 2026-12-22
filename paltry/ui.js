// Everything that is not the picture: the viewfinder, look titles, the carton, the news-stand.

const ui = (() => {
  let show, idle = 0, card = null;
  const eggs = [], titled = $('title'), finder = $('finder'), stand = $('stand'), rack = $('rack');

  /** A line of inkjet lettering as a canvas; `run` prints it left to right. */
  function printed(text, pitch, ink, seed = 1) {
    const d = Math.min(devicePixelRatio || 1, 2), cv = document.createElement('canvas'), w = dotWidth(text, pitch) + pitch * 2, h = pitch * 9;
    cv.width = w * d; cv.height = h * d; cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.setAttribute('aria-hidden', 'true');
    const c = cv.getContext('2d'); c.scale(d, d); dots(c, text, pitch, pitch, pitch, { ink, seed, wobble: 0.1 });
    return cv;
  }
  const say = (el, lines) => { el.replaceChildren(...lines.map(([t, p, ink], i) => { const c = printed(t, p, ink, i + 3); c.style.animationDelay = i * 0.35 + 's'; return c; })); el.classList.remove('gone'); };

  function pointer(e) {
    const a = show.aim, x = e.clientX / innerWidth, y = e.clientY / innerHeight, dx = x - a.x;
    a.x = x; a.y = y; idle = 0;
    if (show.phase !== 'show' || !show.cam) return;
    show.gust = V.add(show.gust, [clamp(dx * 9, -1.2, 1.2), 0, 0]).map(v => clamp(v, -2.5, 2.5));
    touch();
  }

  /** Some garments answer back: tape can be plucked, bubble wrap can be popped. */
  let lastNote = null;
  function touch() {
    const kind = show.L.touch;
    if (!kind || show.accident || show.warm) return;
    const [o, d] = show.ray(show.aim.x, show.aim.y), z = show.body.z, t = Math.hypot(o[0], o[2] - z), p = V.add(o, V.mul(d, t));
    const off = p[0] * Math.cos(Math.atan2(o[0], o[2] - z)) - (p[2] - z) * Math.sin(Math.atan2(o[0], o[2] - z));
    if (Math.abs(off) > 0.42 || p[1] < 0.05 || p[1] > 1.6) { lastNote = null; return; }
    if (kind === 'strings') { // six strings across, frets up the body
      const s = Math.floor((off + 0.42) / 0.14), f = Math.floor(p[1] * 8);
      if (lastNote !== null && s !== lastNote) { const scale = [0, 3, 5, 7, 10]; show.sound.ctx && show.sound.pluck(show.sound.now, 44 + s * 5 + scale[f % 5] + (f > 9 ? 12 : 0), 0.5, off * 2, show.sound.room); show.gust[0] += Math.sign(s - lastNote) * 0.6; }
      lastNote = s;
    } else {
      const s = Math.floor(off / 0.05) + 100 * Math.floor(p[1] / 0.05);
      if (lastNote !== null && s !== lastNote) show.sound.ctx && show.sound.popBubble(undefined, 0.45, off * 2);
      lastNote = s;
    }
  }

  const api = {
    bind(s) {
      show = s;
      let down = null;
      const stage = canvas;
      addEventListener('pointermove', e => { pointer(e); if (down && !down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) { down.moved = true; } });
      stage.addEventListener('pointerdown', e => {
        if (e.button) return;
        pointer(e); down = { x: e.clientX, y: e.clientY, at: performance.now(), moved: false };
        try { stage.setPointerCapture(e.pointerId); } catch { /* synthetic pointers cannot be captured */ }
        show.grab(show.aim.x, show.aim.y);
      });
      const up = e => {
        if (!down) return;
        const quick = !down.moved && performance.now() - down.at < 450; down = null; show.letGo();
        if (quick && e.type === 'pointerup') show.phase === 'invite' ? show.seat() : show.shoot();
      };
      stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
      addEventListener('wheel', e => { if (stand.open) return; show.aim.size = clamp(show.aim.size * Math.exp(-e.deltaY * 0.0011), 0.16, 0.96); idle = 0; }, { passive: true });
      addEventListener('keydown', e => {
        if (stand.open || e.metaKey || e.ctrlKey || e.altKey) return;
        const onButton = document.activeElement?.matches('button'), k = e.key;
        if ((k === ' ' || k === 'Enter') && !onButton) { e.preventDefault(); if (!e.repeat) show.phase === 'invite' ? show.seat() : show.shoot(); }
        else if (show.phase === 'show' && (k === 'ArrowRight' || k === 'ArrowLeft')) show.cue((show.look + (k === 'ArrowRight' ? 1 : 12)) % 13);
        else if (k === 'm' || k === 'M') api.mute();
        else if (k === 'c' || k === 'C') api.open();
      });
      $('enter').addEventListener('click', () => show.seat());
      $('mute').addEventListener('click', () => api.mute());
      $('pile').addEventListener('click', () => api.open());
      $('close').addEventListener('click', () => stand.close());
      addEventListener('resize', () => show.resize());
      document.addEventListener('visibilitychange', () => { const c = show.sound.ctx; if (!c) return; document.hidden ? c.suspend() : c.resume(); });
      LOOKS.forEach((L, i) => {
        const b = document.createElement('button'), e = document.createElement('i');
        b.type = 'button'; b.setAttribute('aria-label', `Look ${L.no}, ${L.title.toLowerCase()}`); b.title = L.title;
        const rgb = L.egg.shell.map(v => Math.round(255 * Math.pow(clamp(v), 1 / 2.2))).join(); e.style.setProperty('--shell', `rgb(${rgb})`);
        b.append(e); b.addEventListener('click', () => { if (show.phase === 'show') show.cue(i); }); $('carton').append(b); eggs.push(b);
      });
      api.label();
      say($('foot'), [['CONTAINS FLASH PHOTOGRAPHY. BEST WITH SOUND.', 2, 'rgba(255,244,230,.62)']]);
    },
    label() { const on = show.sound.on; $('mute').replaceChildren(printed(on ? 'SOUND ON' : 'SOUND OFF', 2, '#fff')); $('mute').setAttribute('aria-label', on ? 'Mute' : 'Unmute'); },
    mute() { show.sound.mute(show.sound.on); api.label(); },
    seated() { document.body.classList.remove('lobby'); $('enter').hidden = true; $('foot').classList.add('gone'); },
    invite() { document.body.classList.add('lobby'); $('enter').hidden = false; $('foot').classList.remove('gone'); titled.classList.add('gone'); },
    hush() { titled.classList.add('gone'); },

    look(L, i) {
      $('live').textContent = `Look ${L.no}. ${L.title}. ${L.note}`;
      titled.classList.add('gone');
      clearTimeout(api.t1); clearTimeout(api.t2); clearTimeout(api.t3);
      api.t1 = setTimeout(() => { const n = innerWidth < 700 ? 0.62 : 1; say(titled, [[i === 12 ? 'AND FINALLY' : `LOOK ${String(L.no).padStart(2, '0')} OF 12`, 2.6 * n, '#fff'], [L.title, 7 * n, L.accent], [L.note, 2.6 * n, '#fff']]); }, 2300);
      api.t2 = setTimeout(() => titled.classList.add('gone'), 9500);
      if (i === 0 && !api.told) { api.told = true; api.t3 = setTimeout(() => { say($('foot'), [[matchMedia('(pointer: coarse)').matches ? 'TAP TO TAKE THE PICTURE. DRAG TO PULL THE CLOTHES.' : 'CLICK TO TAKE THE PICTURE. DRAG TO PULL THE CLOTHES.', 2.2, '#fff']]); setTimeout(() => $('foot').classList.add('gone'), 9000); }, 10500); }
      eggs.forEach((b, k) => { b.classList.toggle('laid', show.seen.has(k)); if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    },

    /** A finished cover: hold it up, then drop it on the pile. */
    cover(cv, L) {
      cv.toBlob(blob => {
        const url = URL.createObjectURL(blob), n = show.covers.issue, a = document.createElement('a'), img = new Image();
        img.src = url; img.alt = `Paltry number ${n}: ${L.title.toLowerCase()}`; a.href = url; a.download = `paltry-${String(n).padStart(2, '0')}.jpg`; a.append(img);
        const cap = printed('SAVE', 2, '#fff'); a.append(cap); a.setAttribute('aria-label', `Save cover ${n}`); rack.prepend(a);
        card?.remove(); card = new Image(); card.src = url; card.className = 'card'; card.alt = ''; card.style.setProperty('--tilt', (Math.random() * 6 - 3).toFixed(1) + 'deg');
        const mine = card; document.body.append(mine);
        setTimeout(() => mine.classList.add('filed'), 2600);
        setTimeout(() => { mine.remove(); const p = $('pile'); p.hidden = false; p.replaceChildren(...[...rack.querySelectorAll('img')].slice(0, 3).reverse().map(i => { const c = i.cloneNode(); c.alt = ''; return c; })); p.setAttribute('aria-label', `News-stand, ${rack.children.length} covers`); }, 3150);
      }, 'image/jpeg', 0.93);
    },
    open() { if (rack.children.length && !stand.open) stand.showModal(); },

    frame(s, dt) {
      idle += dt;
      const away = idle > 3.2 || s.phase !== 'show' || !!s.tug, f = s.finder();
      finder.classList.toggle('gone', away); document.body.classList.toggle('idle', idle > 3.2 && s.phase === 'show');
      if (!away) finder.style.cssText = `width:${f.w}px;height:${f.h}px;transform:translate(${f.x}px,${f.y}px)`;
      document.body.style.cursor = s.phase === 'invite' ? 'pointer' : idle > 3.2 ? 'none' : s.tug ? 'grabbing' : 'crosshair';
    },
  };
  return api;
})();

// --- doors open ---
(async () => {
  if (!GL_OK) { document.body.classList.add('broken'); $('sorry').hidden = false; return; }
  await Promise.all([document.fonts.load('700 40px "Bodoni Moda"'), document.fonts.load('italic 800 40px "Bodoni Moda"')]).catch(() => {});
  await new Promise(r => setTimeout(r)); // let the page paint black before the compile
  const show = window.show = new Show(); // on window for poking at from the console
  ui.bind(show); show.invite(); show.resize();
  setInterval(() => { if (show.phase === 'show' && !show.accident) show.sound.pump(show); }, 40);
  const loop = ms => { show.tick(ms); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
})();
