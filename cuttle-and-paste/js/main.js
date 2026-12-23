// The page around it: pointer, keys, cards, tiles, and a frame loop that keeps up with whatever GPU this is.
'use strict';
(() => {
  const $ = id => document.getElementById(id), body = document.body, canvas = $('c');
  const C = Scene(canvas); if (!C) { $('no').hidden = false; $('bar').hidden = true; body.classList.remove('loading'); return; }
  const NAMES = ['Sand', 'A chessboard', 'A rug', 'The morning paper', 'A screensaver', 'A mirror', 'Nothing', 'Something of yours'];
  const FACE = ['radial-gradient(circle at 30% 30%, #e6cfa2, #b98f58)', 'conic-gradient(#14110f 25%, #efe5cc 0 50%, #14110f 0 75%, #efe5cc 0) center/19px 19px', '', '', 'linear-gradient(115deg, #e8574a 0 18%, #fbe3b8 0 34%, #1996a4 0 52%, #fbb21f 0 68%, #3b2f82 0 84%, #f08a9c 0)', 'linear-gradient(150deg, #cfe9ea, #4f93a0 45%, #e8f6f4 52%, #2b6876)', '#050304', ''];

  let sayT = 0;
  const ui = {
    say(a, b) { const c = $('card'); clearTimeout(sayT); if (!a) { c.classList.remove('on'); return; } const put = () => { $('say').textContent = a; $('hint').textContent = b || ''; c.classList.add('on'); }; if (c.classList.contains('on')) { c.classList.remove('on'); sayT = setTimeout(put, 380); } else put(); },
    mark(i) { [...$('tiles').children].forEach((t, k) => t.setAttribute('aria-current', k === i)); },
    fit: d => Math.min(1, C.cam.wide * .53 / (Math.abs(ui.turn(d)) > 1 ? d.hz : d.hx)),
    turn: d => (C.cam.a < .8 && d.kind > 1.5 ? Math.PI / 2 : 0) + (d.kind < 1 ? -.02 : d.kind === 1 ? -.012 : .008),
    place(n, now = S.fade < .1) { const l = C.cam.land, base = mix(Math.PI + .88, Math.PI + .49, l); const P = [[base, mix(1.75, 2.35, l), mix(-1.9, -.5, l)], [mix(1.2, .35, l), mix(-1.6, -3.8, l), mix(3.2, 1.4, l)], [mix(Math.PI * 1.5, Math.PI - .5, l), mix(.5, 4.0, l), mix(4, -2.4, l)], [mix(Math.PI - 1.1, -.4, l), mix(1.4, -2.2, l), mix(6, -1.4, l)]][n ? 1 + (n - 1) % 3 : 0]; S.yawTo = P[0]; if (now) S.yaw = P[0]; story.to('hx', P[1], now ? 0 : 2); story.to('hz', P[2], now ? 0 : 2); },
  };
  const snd = Sound(), story = Story(C, snd, ui), { S, st } = story;

  // ── pointer ──
  const pts = new Map(); let pinch = null, mode = '';
  const ndc = e => [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2];
  const zoomAt = (n, z) => { z = clamp(z, 1, 14); const px = n[0] / S.zoom + S.zx, py = n[1] / S.zoom + S.zy, m = 1 - 1 / z; S.zoom = z; S.zx = clamp(px - n[0] / z, -m, m); S.zy = clamp(py - n[1] / z, -m, m); st.last = st.now; };
  const onEye = d => S.lid + S.lidTo > -1 && st.E && story.rayDist(st.E, d) < .85;
  const point = e => { const n = ndc(e), d = C.ray(n[0], n[1]); st.mouse = d; st.mouseAt = st.now; st.n = n; return d; };
  canvas.addEventListener('pointerdown', e => {
    if (body.classList.contains('loading') || e.button > 0) return; canvas.setPointerCapture(e.pointerId); snd.start(); pts.set(e.pointerId, ndc(e));
    if (pts.size === 2) { story.release(); const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], (a[1] - b[1]) / C.cam.a), z: S.zoom }; mode = 'pinch'; return; }
    const d = point(e); mode = story.press(d, onEye(d)) || (S.zoom > 1.05 ? 'pan' : ''); canvas.classList.toggle('pan', mode === 'pan');
  });
  canvas.addEventListener('pointermove', e => {
    const n = ndc(e), o = pts.get(e.pointerId);
    if (o && mode === 'pinch' && pts.size === 2) { const m0 = [...pts.values()], c0 = [(m0[0][0] + m0[1][0]) / 2, (m0[0][1] + m0[1][1]) / 2]; pts.set(e.pointerId, n); const [a, b] = [...pts.values()], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const m = 1 - 1 / S.zoom; S.zx = clamp(S.zx - (c[0] - c0[0]) / S.zoom, -m, m); S.zy = clamp(S.zy - (c[1] - c0[1]) / S.zoom, -m, m); zoomAt(c, pinch.z * Math.hypot(a[0] - b[0], (a[1] - b[1]) / C.cam.a) / Math.max(pinch.d, .01)); return; }
    if (o && mode === 'pan') { const m = 1 - 1 / S.zoom; S.zx = clamp(S.zx - (n[0] - o[0]) / S.zoom, -m, m); S.zy = clamp(S.zy - (n[1] - o[1]) / S.zoom, -m, m); pts.set(e.pointerId, n); st.last = st.now; return; }
    const d = point(e); if (o) { pts.set(e.pointerId, n); story.drag(d); } else canvas.classList.toggle('on', onEye(d) || !!story.bodyAt(story.hit(d)));
    if (e.pointerType === 'mouse') { st.swayTo = [n[0], n[1]]; if (!st.touched && story.bodyAt(story.hit(d)) && st.now > 3.2) st.touched = true; }
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) { story.release(); mode = ''; canvas.classList.remove('pan'); } else if (mode === 'pinch') mode = 'done'; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('lostpointercapture', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoomAt(ndc(e), S.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : e.deltaMode ? .05 : .0016))); }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', () => { pts.clear(); story.release(); });

  // ── tiles and keys ──
  const pick = i => { snd.start(); if (i === 7) { $('file').click(); return; } story.go(i); };
  NAMES.forEach((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.title = n; b.setAttribute('aria-label', n); b.style.background = FACE[i]; if (i === 7) { b.className = 'yours'; b.innerHTML = '<svg viewBox="0 0 32 32"><path d="M16 8v16M8 16h16"/></svg>'; b.style.background = ''; } b.onclick = () => pick(i); $('tiles').append(b); });
  const face = (i, cv) => { const t = document.createElement('canvas'); t.width = t.height = 96; const s = Math.min(cv.width, cv.height) * (i === 3 ? .5 : .62); t.getContext('2d').drawImage(cv, (cv.width - s) / 2, (cv.height - s) / (i === 3 ? 4.2 : 2), s, s, 0, 0, 96, 96); $('tiles').children[i].style.background = `center/cover url(${t.toDataURL('image/jpeg', .85)})`; };
  const mine = async f => { if (!f || !f.type.startsWith('image/')) return; try { const url = URL.createObjectURL(f), im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = url; }); const d = Sheets.yours(im); URL.revokeObjectURL(url); face(7, d.truth); $('tiles').children[7].textContent = ''; const s = C.load(d); s.own = true; C.remember(0, s.ta); st.yours = s; story.go(7); } catch { ui.say('It could not make anything of that file.'); setTimeout(() => ui.say(''), 3000); } };
  $('file').onchange = e => { mine(e.target.files[0]); e.target.value = ''; };
  addEventListener('dragover', e => { e.preventDefault(); body.classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) body.classList.remove('drop'); });
  addEventListener('drop', e => { e.preventDefault(); body.classList.remove('drop'); snd.start(); mine(e.dataTransfer.files[0]); });
  const eyeBtn = v => { if (v === st.eyeBtn) return; st.eyeBtn = v; $('eye').setAttribute('aria-pressed', v); snd.start(); snd.vision(v); };
  $('eye').onclick = () => eyeBtn(!st.eyeBtn);
  const mute = () => { if (!snd.start()) snd.toggle(); $('snd').setAttribute('aria-pressed', snd.on()); };
  $('snd').onclick = mute; snd.onstart = () => $('snd').setAttribute('aria-pressed', snd.on());
  addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || body.classList.contains('loading')) return; const k = e.key.toLowerCase();
    if (k === 'arrowright') pick((st.trial + 1) % 7); else if (k === 'arrowleft') pick((st.trial + 6) % 7); else if (k === 'e') eyeBtn(true); else if (k === 'm') mute(); else if (k === '+' || k === '=') zoomAt(st.n || [0, 0], S.zoom * 1.5); else if (k === '-') zoomAt([0, 0], S.zoom / 1.5); else if (k === 'escape') { zoomAt([0, 0], 1); eyeBtn(false); } else if (k >= '1' && k <= '8') pick(+k - 1); });
  addEventListener('keyup', e => { if (e.key.toLowerCase() === 'e') eyeBtn(false); });

  // ── frames ──
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches; // then the camera stays put
  let last = 0, slow = 0, fast = 0, ups = 4, avg = 16, ready = false, dead = false;
  const frame = n => {
    if (dead) return; requestAnimationFrame(frame); if (!ready) return; const raw = n - last; last = n; if (document.hidden || raw > 400) return;
    const dt = Math.min(raw / 1000, .05); avg += (Math.min(raw, 70) - avg) * .05;
    // if it cannot keep up, think every other frame, then draw fewer pixels; put them back if that turns out to be too pessimistic
    if (avg > 25) { if (++slow > 50 && C.Q.scale > .5) { if (!C.Q.half) C.Q.half = true; else { C.Q.scale *= .84; ups--; } slow = fast = 0; avg = 17; } } else { slow = Math.max(0, slow - 1); if (avg < 17.6 && C.Q.scale < 1 && ups > 0 && ++fast > 300) { C.Q.scale = Math.min(1, C.Q.scale / .84); fast = 0; } }
    const sw = st.swayTo || [0, 0], am = still ? 0 : .8 * smooth(4, 9, st.now), f = 1 - Math.exp(-dt * 1.2); S.swayX += ((sw[0] + .25 * Math.sin(st.now * .21)) * am - S.swayX) * f; S.swayY += ((sw[1] + .25 * Math.sin(st.now * .17)) * am - S.swayY) * f;
    C.resize(); C.view(S); story.step(dt); C.draw(S, dt, st.now);
  };
  const title = () => { const d = C.load(Sheets.title(C.cam.a < .8)); C.unload(st.title || {}); st.tall = C.cam.a < .8; st.title = Object.assign(d, { k: ui.fit(d), r: ui.turn(d), x: 0, y: d.z }); S.sheets[0] = d; };
  document.addEventListener('visibilitychange', () => { avg = 16; slow = fast = 0; });
  addEventListener('resize', () => { if (!ready) return; C.resize(); C.view(S); if (!st.place) ui.place(0, true); if (st.title && st.tall !== C.cam.a < .8) title(); const s = S.sheets[1]; if (s) { s.k = ui.fit(s); s.r = ui.turn(s); } });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); dead = true; ui.say('The graphics card let go. Reload to start again.'); });

  (async () => {
    // hands the thread back between jobs; not a timer, because timers crawl in a background tab
    const rest = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    await C.warm(rest); C.resize(); C.view(S); ui.place(0, true);
    await Promise.all(['700 20px UnifrakturCook', '20px "Old Standard TT"', '700 20px "Old Standard TT"', 'italic 20px "Old Standard TT"', '20px Corben', '20px Caprasimo'].map(f => document.fonts.load(f).catch(() => {})));
    for (const [i, n] of [[1, 'chess'], [2, 'rug'], [3, 'paper']]) { await rest(); const d = Sheets[n](C.cam.a < .8); face(i, d.truth); story.cache[n] = C.load(d); C.remember(i - 1, d.ta); }
    for (const n of ['saver', 'mirror']) story.build(n);
    await snd.prepare(rest);
    title();
    story.step(.016); S.rate = 60; for (let i = 0; i < 12; i++) C.draw(S, .05, i * .05); S.rate = 14; // let the skin find the sand before anybody looks
    C.remember(3, story.cache.saver.ta); await rest();
    story.start();
    ready = true; last = performance.now(); body.classList.remove('loading');
  })().catch(e => { console.error(e); ui.say('Something went wrong down here. Reload to try again.'); });
  requestAnimationFrame(frame);
})();
