// The film: what happens when, where the camera is, and how the visitor joins in.
(() => {
  const $ = (id) => document.getElementById(id);
  if (M.unsupported) { document.body.classList.add('nogl'); return; }
  const { gl, v3, m4, clamp, mix, mix3, smooth, smoother, damp } = M;
  const { sin, cos, PI, max, min, abs, floor, exp } = Math;
  const F = M.field, C = M.cow, A = M.audio;
  const calm = (M.calm = matchMedia('(prefers-reduced-motion: reduce)').matches);

  const HOME = { pos: [34, 0, -262], heading: PI + 0.36 };
  const ASK = 'wonder here';
  const HINT = matchMedia('(hover: hover)').matches ? 'Write what you have been wondering. She will chew it over. Scroll to look inside her.' : 'Tap the field and write what you have been wondering. Pinch to look inside her.';
  const CAPTIONS = {
    rumen: ['Rumen', 'A bed for the night. One letter to a bed.'],
    reticulum: ['Reticulum', 'The honeycomb. She keeps everything here, even the nails she swallowed.'],
    omasum: ['Omasum', 'Also called the manyplies, or the bible. She reads you over, a hundred leaves at a time.'],
    abomasum: ['Abomasum', 'The true stomach. Whatever still holds together after this is your answer.'],
  };

  // --- state -----------------------------------------------------------------------
  const st = (M.state = { shot: 'idle', t0: 0, now: 0, typed: '', question: '', answer: '', hour: ['dusk', 'dusk', 0], zoom: 0, zoomTo: 0, orbit: [0, 0], orbitTo: [0, 0], mouse: [0, 0], look: [0, 0], excite: 0, asked: 0, scripted: null });
  let lift = null;

  // --- the animal, when nobody is directing her ----------------------------------------
  const rnd = M.rng(12); const nerve = { blink: 3, earL: 2, earR: 5, tail: 1, chewUntil: 1e9 };
  const pulse = (t, at, len) => { const k = (t - at) / len; return k > 0 && k < 1 ? sin(k * PI) : 0; };
  const habits = (t, chewing = 1) => {
    const P = C.pose;
    if (t > nerve.blink + 0.32) nerve.blink = t + 1.8 + rnd() * 5; if (t > nerve.earL + 0.5) nerve.earL = t + 1.5 + rnd() * 6; if (t > nerve.earR + 0.5) nerve.earR = t + 1.5 + rnd() * 7;
    P.blink = pulse(t, nerve.blink, 0.30); P.earL = 0.12 + 0.75 * pulse(t, nerve.earL, 0.42) * (1 + 0.3 * sin(t * 40)); P.earR = 0.12 + 0.75 * pulse(t, nerve.earR, 0.42) * (1 + 0.3 * sin(t * 40));
    P.breath = sin(t * 0.85); P.sway = [sin(t * 0.62) * 0.9 + sin(t * 1.7) * 0.25, sin(t * 0.62 - 0.9) * 0.9];
    const c = t * 5.2, on = chewing * smooth(0, 1.2, (t % 23) - 1.6); P.jaw = max(0, sin(c)) * 0.20 * on; P.chew = sin(c + 1.1) * on;
    if (on > 0.5 && floor(c / (2 * PI)) !== nerve.bite) { nerve.bite = floor(c / (2 * PI)); if (st.shot === 'idle') A.chew(); }
  };

  // --- shots -------------------------------------------------------------------------------
  const lens = () => { const a = M.target.w / M.target.h; return a < 1 ? 1.30 : a < 1.4 ? 1.06 : 0.92; };
  const shots = {
    // the field at rest. She chews; you write.
    idle(t, dt) {
      habits(st.now);
      C.pos = HOME.pos; C.heading = HOME.heading; C.hairs = st.zoom > 0.35 ? 3 : 1; C.hairL = 0.75;
      const P = C.pose, ex = st.excite;
      P.neck = 0.20 + 0.05 * sin(st.now * 0.23) + ex * 0.06; P.head = -0.12 + 0.05 * sin(st.now * 0.31 + 1); P.yaw = 0.05 * sin(st.now * 0.17) + ex * 0.55; P.tilt = ex * 0.05 * sin(st.now * 0.7); P.gaze = [0, -0.1 * ex];
      const m = st.look, port = M.target.w < M.target.h, z = st.zoom;
      const base = [m[0] * 7, 17 + m[1] * 5 + (port ? 9 : 0), 4 + (port ? 12 : 0)], at = [-2 + m[0] * 3 + (port ? -18 : 0), 20.5 + (port ? 6 : 0), -100];
      const mid = [HOME.pos[0] - 6, 62, HOME.pos[2]], yaw = st.orbit[0] - 0.02, pit = clamp(0.06 + st.orbit[1], -0.20, 0.85), D = mix(260, 74, z);
      const orb = v3.add(mid, [sin(yaw) * cos(pit) * D, sin(pit) * D, cos(yaw) * cos(pit) * D]); orb[1] = max(orb[1], 3);
      const k = smooth(0, 0.28, max(z, abs(st.orbit[0]) + abs(st.orbit[1]) > 0.002 ? 0.28 * smooth(0, 0.25, abs(st.orbit[0]) + abs(st.orbit[1])) : 0));
      const cam = mix3(base, orb, k), look = mix3(at, mid, k); let fov = mix(lens(), 0.80, k);
      const intro = st.asked || calm ? 1 : smoother(0, 7, t); cam[1] = mix(3.2, cam[1], intro); cam[2] = mix(14, cam[2], intro); look[1] = mix(30, look[1], intro);
      F.hour(...st.hour);
      const vx = -330 + ((st.now * 7) % 640);
      F.draw({ cam, at: look, fov, van: [vx, -189 - (vx + 330) * 0.0545, 0.0545], lamp: 1, near: 0.4, mist: 1 - k });
      return { exp: F.now.exp, fade: st.asked ? 1 : smooth(0, 2.4, t) };
    },
    // she has noticed
    notice(t) {
      habits(st.now, 1 - smooth(0, 0.8, t)); const k = smoother(0.3, 2.6, t), P = C.pose;
      C.pos = HOME.pos; C.heading = HOME.heading; C.hairs = 1; P.neck = mix(0.22, 0.30, k); P.head = mix(-0.12, -0.02, k); P.yaw = mix(st.excite * 0.55, 0.95, k); P.tilt = 0.10 * smooth(1.8, 3.2, t); P.earL = mix(P.earL, 0.62, k); P.earR = mix(P.earR, 0.62, k);
      F.hour('dusk', 'night', smooth(0.4, 4.2, t)); if (st.from === 'dawn') F.hour('dawn', 'night', smooth(0.2, 4.0, t));
      const port = M.target.w < M.target.h, g = smoother(0, 4.4, t);
      F.draw({ cam: [mix(0, -4, g), 17 + (port ? 9 : 0) + g * 2, mix(4, 0, g) + (port ? 12 : 0)], at: [mix(-2, -11, g) + (port ? -18 : 0), mix(20.5, 21, g), -100], fov: lens() * mix(1, 0.97, g), lamp: 1 + 0.8 * exp(-t * 1.6), van: [-60, -204, 0.0545] });
      return { exp: F.now.exp, fade: 1 - smooth(4.15, 4.4, t) };
    },
    // the question, read back to front in a very large eye
    eye(t) {
      const P = C.pose, N = st.now; habits(N, 0); C.pos = [30, 0, -150]; C.heading = PI + 0.5; C.hairs = 6; C.hairL = 0.8;
      Object.assign(P, { neck: 0.05, head: -0.10, yaw: 0.35, tilt: 0.05, blink: pulse(t, 3.1, 0.42), earL: 0.3, earR: 0.3, read: 1, gaze: [0.10 * sin(t * 0.8), -0.32], jaw: 0, chew: 0 });
      F.hour('night'); const M_ = C.matrices(), k = smoother(0, 5.6, t), s = -1;
      const e = C.headWorld(0.168, 0.002, 0.104 * s, M_), c = C.headWorld(mix(0.30, 0.225, k), mix(0.115, 0.045, k), mix(0.36, 0.225, k) * s, M_), up = v3.sub(C.headWorld(0.0, 0.2, 0, M_), C.headWorld(0.12, 0.0, 0, M_));
      F.draw({ cam: v3.add(c, [st.look[0] * 0.6, st.look[1] * 0.6, 0]), at: e, fov: 0.62, near: 0.05, lamp: 1.35, mist: 0.6, motes: 2600, rise: 5, reach: 14, van: null, rooks: false });
      return { exp: 1.7, bloom: 0.04, fade: smooth(0, 0.35, t) * (1 - smooth(5.2, 5.5, t)) };
    },
    // and down she comes
    graze(t) {
      const P = C.pose, N = st.now; habits(N, 0); C.heading = -PI / 2; C.hairs = 5; C.hairL = 0.9;
      const d = smoother(0.2, 7.2, t), lunge = smoother(8.7, 10.3, t), sniff = sin(t * 5) * 0.012 * smooth(4, 6, t) * (1 - lunge);
      Object.assign(P, { neck: mix(0.34, -1.56, d) + sniff, head: mix(-0.16, 1.12, smooth(0.35, 1, d)) + 0.22 * smooth(6.6, 8.6, t) + 0.18 * lunge, yaw: 0.05 * sin(t * 0.7) * (1 - lunge), tilt: 0.05 * sin(t * 0.5), jaw: 0.10 * smooth(5, 6, t) + 1.75 * smoother(6.4, 8.8, t), chew: 0, blink: pulse(t, 5.2, 0.4), earL: 0.35 + 0.2 * sin(t * 2.0), read: 0, earR: 0.35 + 0.2 * sin(t * 1.7 + 1), gaze: [0, -0.3] });
      C.pos = [0, 0, -150]; const tip = C.headWorld(0.47, -0.02, 0); // muzzle, to be brought over the words
      const goal = [0, 0, mix(-52, -33.5, lunge)]; C.pos = [0, 0, -150 + goal[2] - (tip[2]) * 1 + (1 - d) * -16];
      F.hour('night'); const M_ = C.matrices(), mouth = C.headWorld(0.33, -0.085, 0, M_), lip = C.headWorld(0.47, -0.07, 0, M_);
      const cam = [st.look[0] * 1.5, mix(mix(1.9, 3.4, d), lip[1], lunge * 0.9), mix(-15, -16.5, d)], look = mix3([0, mix(38, 11, smooth(0.1, 0.95, d)), -70], mouth, smooth(0.6, 1, d) * 0.75 + 0.25 * lunge);
      if (lunge > 0) { const q = smoother(0.35, 1, lunge); const p = mix3(cam, C.headWorld(0.36, -0.085, 0, M_), q); cam.splice(0, 3, ...p); }
      // the lamps go out and the letters stand up out of the field
      if (!lift) { lift = { set: M.letterSet(F.words.chars.map((c, i) => ({ ch: c.ch, m: m4.id(), c: [1, i, 0, 0], g: c, i, p: F.charPlace(c), row: 0 })), 'hi') }; const ys = [...new Set(F.words.chars.map((c) => c.y))].sort((a, b) => b - a); lift.set.items.forEach((it) => { it.row = ys.indexOf(it.g.y); }); lift.wide = max(6, ...lift.set.items.map((it) => abs(it.p.x - F.rect.x - 35) + it.p.cap * 0.5)); }
      const n = lift.set.items.length;
      for (const it of lift.set.items) {
        const q = it.p, a = clamp((t - 3.0 - (it.i / n) * 1.2) / 2.6), r = smoother(0, 1, a), eat = smoother(0, 1, clamp((t - 6.9 - (it.i / n) * 1.9) / 1.15)), fit = min(0.62, 2.9 / q.cap, (M.target.w < M.target.h ? 7 : 15.5) / lift.wide), sc = q.cap * mix(1, fit, r);
        it.g.gone = smooth(0, 0.35, a); if (a > 0 && a < 1) F.words.dirty = true;
        const p0 = [q.x, 0.9, q.z], p1 = [(q.x - F.rect.x - 35) * fit, 5.6 + it.row * q.cap * fit * 1.4 + 0.35 * sin(t * 1.1 + it.i), -43 + 0.012 * q.x * q.x * fit], p = mix3(mix3(p0, p1, r), mouth, eat), s = sc * mix(1, 0.32, eat);
        it.m = a <= 0 ? new Float32Array(16) : m4.mul(m4.tr(...p), m4.ry(0.3 * sin(t + it.i) * r + eat * 3), m4.rx(-PI / 2 * (1 - r) + 0.15 * sin(t * 1.3 + it.i) * r), m4.sc(s, s * mix(it.g.str, 1, r), s)); it.c[0] = mix(1.4, 0.16, r) * (eat >= 1 ? 0 : 1); if (eat >= 1) it.m.fill(0);
      }
      lift.set.update();
      F.draw({ cam, at: look, fov: mix(1.12, 1.0, d) * (M.target.w < M.target.h ? 1.2 : 1), near: 0.12, lod: 17, lamp: 1.1, letters: lift.set, part: [cam[0], cam[2], 3.2, 0.7], mist: 0.5, motes: 2600, rise: 1.6, reach: 14, roll: 0.02 * sin(t), van: null });
      return { exp: 1.55, fade: smooth(0, 0.5, t) * (1 - smooth(9.3, 9.62, t)) };
    },
    rumen: (t) => M.rumen.draw(t, st.look), reticulum: (t) => M.reticulum.draw(t, st.look), omasum: (t) => M.omasum.draw(t, st.look), abomasum: (t) => M.abomasum.draw(t, st.look),
    // morning, and what is left of it, written in the field
    dawn(t) {
      habits(st.now, smooth(5, 7, t)); C.pos = HOME.pos; C.heading = HOME.heading; C.hairs = 1; C.hairL = 0.75; const P = C.pose; P.neck = 0.2; P.head = -0.12; P.yaw = 0.5 * (1 - smooth(6, 10, t)); P.tilt = 0;
      F.hour('dawn'); const k = smoother(1.2, 8.6, t), port = M.target.w < M.target.h;
      const cx = port ? -13 : 0, cam = [mix(cx, 0, k), mix(port ? 88 : 66, 17 + (port ? 9 : 0), k), mix(-52, 4 + (port ? 12 : 0), k)], at = [mix(cx, -2 + (port ? -18 : 0), k), mix(0, 20.5 + (port ? 6 : 0), smooth(0.2, 1, k)), mix(-68, -100, k)];
      F.draw({ cam, at, fov: mix(1.0, lens(), k), lamp: 1 + 1.2 * exp(-t * 0.9), motes: 2600, rise: 2.5, reach: 16, van: [-330 + ((st.now * 7) % 640), -192, 0.0545] });
      return { exp: F.now.exp * mix(1.05, 1, k), fade: smooth(0, 1.6, t), fadeCol: [1, 0.74, 0.36] };
    },
  };
  const LENGTH = { notice: 4.4, eye: 5.5, graze: 9.7, rumen: M.rumen.duration, reticulum: M.reticulum.duration, omasum: M.omasum.duration, abomasum: M.abomasum.duration, dawn: 11.5 };
  const NEXT = { notice: 'eye', eye: 'graze', graze: 'rumen', rumen: 'reticulum', reticulum: 'omasum', omasum: 'abomasum', abomasum: 'dawn', dawn: 'idle' };

  // --- moving between shots -----------------------------------------------------------------
  const caption = (name) => { const c = CAPTIONS[name], el = $('caption'); el.classList.remove('on'); if (!c) return; $('chamber').textContent = c[0]; $('line').textContent = c[1]; setTimeout(() => st.shot === name && el.classList.add('on'), name === 'rumen' ? 7500 : 2200); setTimeout(() => st.shot === name && el.classList.remove('on'), name === 'rumen' ? 17000 : 13000); };
  const go = (name, t = 0) => {
    const prev = st.shot; st.shot = name; st.t0 = st.now - t; document.body.dataset.shot = name;
    if (prev === 'graze' && lift) { lift.set.free(); lift = null; }
    if (name === 'graze') F.write(st.question, st.now, { instant: true });
    if (name === 'dawn') { st.hour = ['dawn', 'dawn', 0]; F.write(st.answer, st.now + 0.9, {}); F.words.chars.forEach((c, i) => { c.born = st.now + 0.7 + i * 0.09; }); F.words.until = st.now + 8; }
    if (name === 'idle') { st.asked++; $('q').value = ''; st.typed = ''; ready(); }
    caption(name); A.scene(name);
  };
  const ready = () => {
    const d = document.body.classList; d.remove('busy');
    $('hint').textContent = st.asked ? st.known ? `Made only from your letters.${st.left ? ' Left over: ' + st.left : ''}` : 'She could make nothing of those letters.' : HINT;
    $('feed').textContent = 'Let her choose'; focus();
  };
  const focus = () => { if (matchMedia('(hover: hover)').matches) $('q').focus({ preventScroll: true }); };
  const submit = () => {
    if (st.shot !== 'idle' || st.scripted) return;
    let q = $('q').value.replace(/\s+/g, ' ').trim();
    if (!q) { // she picks one, and it is typed for you
      const pick = ['why is yawning contagious', 'is anybody out there', 'where do odd socks go', 'what is the point of mosquitoes', 'why do cats knead blankets', 'what did i come in here for', 'do trees mind', 'how do magnets work', 'what happens to the light when i shut the fridge'][floor(Math.random() * 9)];
      st.scripted = { text: pick, i: 0, at: st.now }; return;
    }
    st.question = q; const d = digest(q); st.answer = d.answer; st.from = st.hour[0]; st.zoomTo = 0; st.orbitTo = [0, 0];
    document.body.classList.add('busy'); $('q').blur();
    F.write(q, st.now, { instant: true }); A.start(); A.moo();
    // everything heavy is made while she is still looking at you
    st.jobs = [() => [...q.toUpperCase()].forEach((c) => c.trim() && M.glyph(c)), () => [...st.answer].forEach((c) => c.trim() && M.glyph(c)), () => M.rumen.setup(q), () => M.reticulum.setup(q), () => M.omasum.setup(q), () => M.omasum.prepare(), () => M.omasum.prepare(), () => M.omasum.prepare(), () => { M.abomasum.setup(q, st.answer); st.left = M.abomasum.left; st.known = d.known; },
      // draw each room once, unseen, so the driver has met every shader before it matters
      () => M.rumen.draw(12, [0, 0]), () => M.reticulum.draw(10, [0, 0]), () => M.omasum.draw(10, [0, 0]), () => M.abomasum.draw(10, [0, 0])];
    go('notice');
  };
  const typed = () => {
    if (st.shot !== 'idle') return; const v = $('q').value; st.zoomTo = 0; st.orbitTo = [0, 0]; if (st.asked && st.hour[0] === 'dawn') { st.hour = ['dawn', 'dusk', 0]; st.turn = st.now; }
    F.write(v.trim() ? v.replace(/^\s+/, '') : ASK, st.now, v.trim() ? { caret: true } : { dim: 0.66, caret: true, instant: true });
    st.excite = min(1, st.excite + 0.30); nerve.earL = min(nerve.earL, st.now + 0.05); $('feed').textContent = v.trim() ? 'Feed it to her' : 'Let her choose'; $('hint').textContent = v.trim() ? '' : HINT; A.start(); A.key(v.length);
  };

  // --- hands --------------------------------------------------------------------------------------
  $('q').addEventListener('input', typed);
  addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && document.activeElement !== $('sound') && document.activeElement !== $('skip')) { e.preventDefault(); submit(); return; }
    if (e.key === 'ArrowRight' && st.shot !== 'idle') { skip(); return; }
    if (e.key === 'Escape' && st.shot !== 'idle') { home(); return; }
    if (st.shot === 'idle' && document.activeElement !== $('q') && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) $('q').focus({ preventScroll: true });
  });
  const skip = () => { if (st.shot !== 'idle') { while (st.jobs?.length) st.jobs.shift()(); go(NEXT[st.shot]); } };
  const home = () => { while (st.jobs?.length) st.jobs.shift()(); if (st.shot !== 'dawn') go('dawn'); else go('idle'); };
  $('feed').addEventListener('click', submit); $('skip').addEventListener('click', skip);
  $('sound').addEventListener('click', () => { $('sound').textContent = A.toggle() ? 'Mute' : 'Unmute'; });
  M.canvas.addEventListener('webglcontextlost', (e) => e.preventDefault()); M.canvas.addEventListener('webglcontextrestored', () => location.reload());
  let drag = null, pinch = 0; const cv = M.canvas, ptr = new Map();
  cv.addEventListener('pointerdown', (e) => { ptr.set(e.pointerId, [e.clientX, e.clientY]); drag = { x: e.clientX, y: e.clientY, o: [...st.orbitTo], moved: false }; cv.setPointerCapture(e.pointerId); A.start(); });
  cv.addEventListener('pointermove', (e) => {
    st.mouse = [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * -2 + 1];
    if (ptr.has(e.pointerId)) ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) st.zoomTo = clamp(st.zoomTo + (d - pinch) / 320); pinch = d; drag = null; return; }
    if (drag && (abs(e.clientX - drag.x) + abs(e.clientY - drag.y) > 5 || drag.moved)) { drag.moved = true; if (st.shot === 'idle') st.orbitTo = [clamp(drag.o[0] - (e.clientX - drag.x) * 0.005, -2.6, 2.6), clamp(drag.o[1] + (e.clientY - drag.y) * 0.004, -0.2, 0.8)]; }
  });
  const up = (e) => { ptr.delete(e.pointerId); pinch = 0; if (drag && !drag.moved && st.shot === 'idle') $('q').focus({ preventScroll: true }); drag = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); if (st.shot === 'idle') { st.zoomTo = clamp(st.zoomTo - e.deltaY * 0.0009); if (st.zoomTo < 0.02) st.orbitTo = [0, 0]; } }, { passive: false });

  // --- frames ---------------------------------------------------------------------------------------
  const Q = { scale: 1, ms: 16, n: 0, hold: 0 };
  const size = () => {
    const d = min(devicePixelRatio || 1, 2), w = max(2, Math.round(innerWidth * d)), h = max(2, Math.round(innerHeight * d));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const cap = Math.sqrt(min(1, 2.1e6 / (w * h))); M.resize(max(2, Math.round((w * cap * Q.scale) / 8) * 8), max(2, Math.round((h * cap * Q.scale) / 8) * 8));
  };
  const step = (dt) => {
    st.now += dt; const N = st.now; M.globals.uTime = N;
    const s = calm ? 0.35 : 1; st.look = [damp(st.look[0], st.mouse[0] * s, 2.2, dt), damp(st.look[1], st.mouse[1] * s, 2.2, dt)];
    st.zoom = damp(st.zoom, st.zoomTo, 3, dt); st.orbit = [damp(st.orbit[0], st.orbitTo[0], 5, dt), damp(st.orbit[1], st.orbitTo[1], 5, dt)]; st.excite = damp(st.excite, 0, 0.45, dt);
    if (st.turn) { const k = smooth(0, 5, N - st.turn); st.hour[2] = k; if (k >= 1) { st.hour = ['dusk', 'dusk', 0]; st.turn = 0; } }
    if (st.scripted) { const z = st.scripted, i = floor((N - z.at) / 0.075); if (i > z.i) { z.i = min(i, z.text.length); $('q').value = z.text.slice(0, z.i); typed(); } if (i > z.text.length + 9) { st.scripted = null; submit(); } }
    if (st.jobs?.length && N - st.t0 > 0.25) st.jobs.shift()();
    let t = N - st.t0; if (LENGTH[st.shot] && t >= LENGTH[st.shot]) { go(NEXT[st.shot]); t = 0; }
    F.updateWords(N); A.frame(st.shot, t);
    M.end(shots[st.shot](t, dt));
  };
  let last = 0;
  const loop = (ts) => {
    requestAnimationFrame(loop); const ms = ts - last; last = ts; if (document.hidden) return;
    // hold a steady frame rate by trading resolution
    if (ms < 200) { Q.ms = Q.ms * 0.95 + ms * 0.05; if (++Q.n > 45 && ts > Q.hold) { if (Q.ms > 23 && Q.scale > 0.45) { Q.scale = max(0.45, Q.scale * 0.86); Q.n = 0; Q.hold = ts + 900; } else if (Q.ms < 17.4 && Q.scale < 1) { Q.scale = min(1, Q.scale * 1.08); Q.n = 0; Q.hold = ts + 4000; } } }
    size(); step(clamp(ms / 1000, 0.001, 0.05));
  };
  M.film = { step, go, size, Q, submit, st, shots, LENGTH, run: () => { while (st.jobs?.length) st.jobs.shift()(); } };

  Promise.all([C.load(), document.fonts.load('40px Caprasimo'), document.fonts.load('40px "IM Fell DW Pica"'), document.fonts.load('italic 40px "IM Fell DW Pica Italic"')]).then(async () => {
    size(); F.hour('dusk'); F.write(ASK, 0, { dim: 0.66, caret: true, instant: true });
    // cut the alphabet while the shaders compile
    const abc = [...'ETAOINSHRDLUWYCMFGPBVKJXQZ?'];
    for (;;) { const a = performance.now(); if (abc.length) while (abc.length && performance.now() - a < 80) M.glyph(abc.shift()); else if (M.programs.every((p) => p.ready())) break; await new Promise((r) => setTimeout(r, abc.length ? 0 : 30)); }
    document.body.dataset.shot = 'idle'; ready(); step(0.001); step(0.001); // first frames drawn before anyone sees them
    document.body.classList.add('live'); requestAnimationFrame((t) => { last = t; loop(t); });
  }).catch((e) => { console.error(e); document.body.classList.add('nogl'); });
})();
