'use strict';
// The person at the table: input, what it disturbs, what gets said about it, and the frame loop.

(async () => {
  const $ = id => document.getElementById(id), cv = $('c'), front = $('front'), sit = $('sit'), course = $('course'), hint = $('hint');
  const G = { seated: false, vel: 0, hold: 0, recess: false, down: null, drag: false, ptr: [0, 0], brush: 0, brushAt: null, idle: 0, said: {}, tauPrev: null, k: {}, fid: 0, lastFid: -99, lastBack: -99, fast: 0, par: [0, 0], off: [0, 0], ms: [], ceil: 1, calm: 0 };
  window.GUEST = G;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cycle = (k, urgent) => { const a = RECORD[k], i = (G.k[k] = (G.k[k] === undefined ? -1 : G.k[k]) + 1); Reporter.say(a[i % a.length], urgent); };
  const size = () => { const r = Math.min(window.devicePixelRatio || 1, 1.5); GB.R.resize(Math.round(innerWidth * r), Math.round(innerHeight * r)); };

  // ---- what the fork is pointing at
  function ray(x, y) { const c = GB.cam, th = Math.tan(c.fov * Math.PI / 360), sx = (x / innerWidth * 2 - 1) * th * innerWidth / innerHeight, sy = (1 - y / innerHeight * 2) * th; return V.norm(V.add(V.add(V.mul(c.x, sx), V.mul(c.y, sy)), V.mul(c.z, -1))); }
  function hit(x, y) {
    const c = GB.cam; if (!c) return null; const w = GB.world(c.n), d = ray(x, y), o = c.o; let best = null, bt = 1e9;
    const sph = (f, m, k, what) => { const q = V.sub(F.pt(f, m.c), o), t = V.dot(q, d); if (t < 0 || t > bt) return; const r = m.r * f.s * k; if (V.dot(q, q) - t * t < r * r) { bt = t; best = { ...what, t, p: V.mad(o, d, t) }; } };
    for (const it of w.items) if (it.F) sph(it.F, GB.R.meshes[it.mesh], it.mesh === 'pie' ? .85 : .72, { kind: it.mesh === 'pie' ? 'pie' : 'item', it });
    for (const ch of w.chairs) if (ch.body) sph(ch.body, GB.R.meshes[ch.kind], .62, { kind: 'chair', ch });
    for (let t = 2; t < 900; t *= 1.035) { // the board, its cloth and its legs, then the ground
      if (t > bt) break; const p = V.mad(o, d, t), l = F.ipt(w.frame(0), p), f = Math.abs(l[0]) < 175 ? w.frame(clamp(l[0], -150, 150)) : null;
      if (f) { const q = F.idir(f, V.sub(p, f.o)); if (Math.abs(q[0]) < 6 + t * .04 && Math.abs(q[2]) < 30 && q[1] < 1 && q[1] > -23) return { kind: 'table', t, p, x: clamp(l[0], -150, 150), z: q[2] }; }
      if (p[1] < terrain(p[0], p[2])) { const near = w.legs.find(L => L.foot && Math.hypot(L.foot.o[0] - p[0], L.foot.o[2] - p[2]) < 16); if (!best) return near ? { kind: 'table', t, p, x: near.x, z: 0 } : { kind: 'ground', t, p }; break; }
    }
    return best;
  }
  const near = (p, ref) => { const d = V.len(V.sub(p, GB.cam.o)); return 1 / (1 + Math.pow(d / ref, 1.6)); }, pan = p => clamp(V.dot(V.norm(V.sub(p, GB.cam.o)), GB.cam.x) * .9, -1, 1);

  function disturb(x, y) {
    const h = hit(x, y), w = GB.world(GB.cam.n); if (!h) return;
    if (h.kind === 'item') {
      const it = h.it; w.strike(it.x, it.z, .75); it.vh += 9 / Math.sqrt(it.mass); it.ux += (Math.random() - .5) * 26; it.uz += (Math.random() - .5) * 26; it.vs -= 6; Sound.voice(it.voice, .8, pan(h.p), Math.sqrt(it.s)); if (G.gateSay()) cycle(it.voice, true); w.fidget = Math.min(1, w.fidget + .2);
    } else if (h.kind === 'pie') { w.strike(PIE_X, 0, .6); w.pie.vh += 3; const ch = GB.world(GB.cam.n + 1); ch.flinch(1); ch.strike(0, 0, 1); ch.scatter(1); Sound.voice('thud', 1, pan(h.p)); Sound.play('groan3', .25, 3.2, pan(h.p), .4); if (G.gateSay()) cycle('pie', true); }
    else if (h.kind === 'chair') { h.ch.vh = 120; h.ch.vt = 3; w.scatter(.9, h.p); Sound.play('clack' + (Math.random() * 4 | 0), .8, .7, pan(h.p), .4); Sound.groan(.3 * near(h.p, 160), 2.4, pan(h.p)); if (G.gateSay()) cycle('chairs', true); }
    else if (h.kind === 'table') { w.flinch(1); w.strike(h.x, h.z, .9); w.scatter(1); Sound.play('thump' + (Math.random() * 4 | 0), 1, 1.3, pan(h.p), .5); setTimeout(() => Sound.groan(.35 + .6 * near(h.p, 220), 1.05, pan(h.p)), 130); if (G.gateSay()) cycle('table', true); }
    else { for (let k = 0; k < 16; k++) { const a = Math.random() * TAU, v = 8 + 22 * Math.random(), s = clamp(h.t / 160, .25, 2.2); w.puffs.push({ p: V.add(h.p, [0, 1, 0]), v: [Math.cos(a) * v * s, (6 + 16 * Math.random()) * s, Math.sin(a) * v * s], r: 4 * s, g: 12 * s, a: .6, l: 0, m: 2.4 + 1.5 * Math.random(), c: w.c.A, s: Math.random() }); } w.scatter(1.1, h.p); Sound.play(w.k === 1 ? 'splash' : 'thump' + (Math.random() * 4 | 0), .5, 1.2, pan(h.p), .4); if (G.gateSay()) Reporter.say(RECORD.ground[w.k], true); }
  }
  G.gateSay = () => { const t = performance.now() / 1000; if (t - (G.lastSay || -9) < 2.2) return false; G.lastSay = t; return true; };

  // brushing past things makes them tremble
  function brush(x, y, sp) {
    const c = GB.cam; if (!c || c.tau < 36) return; const w = GB.world(c.n), d = ray(x, y), o = c.o, k = clamp(sp / 900, 0, 1.6); if (k < .06) return; let n = 0;
    for (const it of w.items) { if (!it.F || it.mesh === 'pie') continue; const q = V.sub(F.pt(it.F, GB.R.meshes[it.mesh].c), o), t = V.dot(q, d); if (t < 1 || t > 130) continue; const m = Math.sqrt(Math.max(0, V.dot(q, q) - t * t)) - it.rad; if (m > 1.6) continue; const e = k * (m < 0 ? 1 : 1 - m / 1.6); it.vx += (Math.random() - .5) * 2.4 * e / it.mass; it.vz += (Math.random() - .5) * 2.4 * e / it.mass; it.ux += (Math.random() - .5) * 9 * e + 3 * e; it.uz += (Math.random() - .5) * 9 * e; it.vs -= e; if (n++ < 2 && Sound.ctx && Sound.gate('b' + it.voice, .09)) Sound.voice(it.voice, .22 * e, pan(it.F.o), Math.sqrt(it.s)); }
  }

  // ---- input
  cv.addEventListener('pointerdown', e => { G.down = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, ly: e.clientY }; G.drag = false; try { cv.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointers cannot be captured */ } });
  cv.addEventListener('pointermove', e => {
    const now = performance.now(), dx = e.clientX - (G.px ?? e.clientX), dy = e.clientY - (G.py ?? e.clientY), dt = Math.max(8, now - (G.pt || now)); G.px = e.clientX; G.py = e.clientY; G.pt = now; G.ptr = [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1];
    if (G.down) { if (!G.drag && Math.hypot(e.clientX - G.down.x, e.clientY - G.down.y) > 6) { G.drag = true; cv.classList.add('held'); } if (G.drag) { const k = 2.1 / innerHeight; G.off[0] -= (e.clientX - G.down.lx) * k; G.off[1] = clamp(G.off[1] + (e.clientY - G.down.ly) * k, -1.35, 1.35); G.down.lx = e.clientX; G.down.ly = e.clientY; G.idle = 0; } }
    else if (G.seated) { const sp = Math.hypot(dx, dy) / dt * 1000; brush(e.clientX, e.clientY, sp); G.fid += Math.min(sp, 4000) * dt / 1000; }
  });
  const up = e => { if (G.down && !G.drag && G.seated && e.type === 'pointerup' && performance.now() - G.down.t < 600) disturb(e.clientX, e.clientY); G.down = null; G.drag = false; cv.classList.remove('held'); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  addEventListener('wheel', e => { e.preventDefault(); if (!G.seated) return; if (G.recess) recess(); const d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaMode === 2 ? e.deltaY * 500 : e.deltaY; G.vel = clamp(G.vel + d * .018, -16, 16); }, { passive: false });
  const recess = () => { G.recess = !G.recess; cycle(G.recess ? 'recess' : 'resume', true); };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; if (!G.seated) return;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) recess(); } else if (e.key === 'm' || e.key === 'M') Sound.mute(!Sound.muted);
    else if (e.key === 'ArrowDown' || e.key === 'PageDown') G.vel = clamp(G.vel + 1.6, -16, 16); else if (e.key === 'ArrowUp' || e.key === 'PageUp') G.vel = clamp(G.vel - 1.6, -16, 16); else if (e.key === 'ArrowLeft') { G.off[0] -= .12; G.idle = 0; } else if (e.key === 'ArrowRight') { G.off[0] += .12; G.idle = 0; }
  });
  addEventListener('resize', size); document.addEventListener('visibilitychange', () => { if (Sound.ctx) document.hidden ? Sound.ctx.suspend() : Sound.ctx.resume(); });
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });

  // ---- what the courses say, and what they sound like
  function programme(cam, dt) {
    const { n, tau } = cam, w = GB.world(n), was = G.tauPrev && G.tauPrev[0] === n ? G.tauPrev[1] : tau > 40 ? 99 : -1, i = ((n % 7) + 7) % 7, cyc = Math.floor(n / 7);
    RECORD.course.forEach(([t, L], j) => { if (was < t && tau >= t && !G.recess) { Reporter.say(L[(((i + cyc * (j + 2)) % 7) + 7) % 7]); } });
    if (was < 34.9 && tau >= 34.9) { w.groan = 1; w.fidget = Math.min(1, w.fidget + .35); Sound.groan(.95, .8 + w.k * .03, 0); }
    if (was < 10.6 && tau >= 10.6) { w.groan = 1; Sound.groan(.6, .72, .1); }
    G.tauPrev = [n, tau];
    // course card
    const a = n === -1 && tau > 40 ? 0 : sstep(2, 4, tau) * sstep(9.5, 7.5, tau) * (Math.abs(G.vel) > 9 ? .4 : 1); if (a > 0 && G.card !== n) { G.card = n; course.children[0].textContent = courseName(n); course.children[1].textContent = COURSES[i].name + ['', ', again', ', still', ', always'][clamp(cyc, 0, 3)]; } course.style.opacity = a.toFixed(3);
    // feet, china, chairs
    if (!Sound.ctx) return;
    for (const e of w.events) {
      if (e.kind === 'foot') { const g = near(e.p, e.big ? 170 : 90); if (e.big) { Sound.play('thump' + (Math.random() * 4 | 0), .75 * g, .85 + Math.random() * .2, pan(e.p), .35); if (w.k === 1) Sound.play('splash', .3 * g, .8, pan(e.p), .3); if (Math.random() < .09) Sound.groan(.35 * g + .05, .75 + Math.random() * .3, pan(e.p)); } else if (g > .06 && Sound.gate('clack', .05)) Sound.play('clack' + (Math.random() * 4 | 0), .3 * g, (e.c.kind === 'armchair' ? .6 : 1.05) / Math.sqrt(e.c.s) + Math.random() * .1, pan(e.p), .25); }
      else if (e.kind === 'land') { const g = near(e.it.F.o, 34) * clamp(e.v / 14, .15, 1); if (g > .02 && Sound.gate('l' + e.it.voice, .035)) Sound.voice(e.it.voice, .4 * g, pan(e.it.F.o), Math.sqrt(e.it.s)); }
      else if (e.kind === 'chair') { const g = near(e.p, 120); Sound.play('clack' + (Math.random() * 4 | 0), .7 * g, .6, pan(e.p), .4); }
    }
    if (tau > 60) { const ch = GB.world(n + 1), g = sstep(60, 73, tau) * .3; for (const e of ch.events) if (e.kind === 'foot' && e.big) Sound.play('clack' + (Math.random() * 4 | 0), g, 2.6 + Math.random() * .6, 0, .5); if (Math.random() < dt * .22) Sound.play('groan' + (Math.random() * 7 | 0), g * .5, 3.6, 0, .6); } // very small, under the crust
    if (tau < 26 && Math.random() < dt * .07) Sound.play('groan' + (Math.random() * 7 | 0), .4, .32, Math.random() - .5, 1); // very large, overhead
  }

  // ---- one frame
  let last = 0, sayT = 0;
  function frame(now) {
    requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (raw > 1) return; const dt = clamp(raw, .001, .05);
    // keep it smooth: trade pixels for time
    if (raw < .2) { G.ms.push(raw * 1000); if (G.ms.length >= 45) { const s = G.ms.sort((a, b) => a - b), m = s[Math.floor(s.length * .6)]; G.ms = []; const R = GB.R; if (m > 21 && R.scale > .55) { G.ceil = Math.max(.62, R.scale * .97); R.scale = Math.max(.55, R.scale * (m > 32 ? .85 : .92)); G.calm = 0; size(); } else if (m < 17.6 && ++G.calm > 4 && R.scale < G.ceil * .99) { R.scale = Math.min(G.ceil, R.scale * 1.07); G.calm = 0; size(); } else if (G.calm > 16) { G.ceil = Math.min(1, G.ceil * 1.1); G.calm = 5; } } }
    // path time
    G.vel *= Math.exp(-dt * 1.15); if (Math.abs(G.vel) < .01) G.vel = 0; const want = !G.seated ? 0 : G.recess ? 0 : G.drag ? .3 : calm ? .5 : 1; GB.rate += (want - GB.rate) * Math.min(1, dt * 2.4); GB.slip = Math.max(0, G.vel) / 1.15; const du = (GB.rate + G.vel) * dt; GB.u += du;
    if (!G.seated) GB.u = -5.1 + .45 * Math.sin(now * .00021); G.fast += (Math.abs(G.vel) - G.fast) * Math.min(1, dt * 4);
    if (G.vel < -5 && now - G.lastBack > 26000) { G.lastBack = now; cycle('back', true); }
    // where we look
    G.idle += dt; if (!G.down && G.idle > 1.6 && !G.recess) { const k = Math.exp(-dt * .8); G.off[0] *= k; G.off[1] *= k; } const e = Math.min(1, dt * 3.5), tp = G.down ? G.par : [G.ptr[0] * .1, -G.ptr[1] * .06]; G.par[0] += (tp[0] - G.par[0]) * e; G.par[1] += (tp[1] - G.par[1]) * e; GB.look = [GB.look[0] + (G.off[0] + G.par[0] - GB.look[0]) * Math.min(1, dt * 11), GB.look[1] + (G.off[1] + G.par[1] - GB.look[1]) * Math.min(1, dt * 11)];
    G.fid *= Math.exp(-dt * .5); if (G.fid > 3400 && now - G.lastFid > 16000) { G.lastFid = now; G.fid = 0; cycle('fidget'); const w = GB.world(Math.floor(GB.u / LEG)); w.fidget = 1; w.scatter(.5); }
    GB.fade += ((GB.lit ? 1 : 0) - GB.fade) * Math.min(1, dt * 1.6); GB.step(dt); GB.draw(); programme(GB.cam, dt); Sound.frame(GB.u / LEG, .012 * G.fast + (GB.cam.tau < 6 || GB.cam.tau > 72 ? .16 : 0), G.fast + (GB.cam.tau < 5 ? 8 : 0)); if (G.seated) Reporter.update(now / 1000);
  }

  try {
    Reporter.init(); let k = 0; const say = ['The table is being set', 'The legs are being told', 'The jelly is being warned', 'The chairs are being caught']; await GB.build(() => { sit.textContent = say[Math.min(3, (k++ / 13) | 0)]; });
    await document.fonts.ready.catch(() => {}); GB.R.scale = .75; GB.u = -5.1; size(); GB.R.setTape(Reporter.cv); GB.step(0); GB.draw(); // compiles everything while the loader still shows
    GB.lit = true; Sound.prepare(); sit.disabled = false; sit.textContent = 'Be seated'; sit.focus({ preventScroll: true }); requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
  } catch (e) { sit.textContent = e.message.slice(0, 160); $('sub').textContent = 'Supper could not be served.'; console.error(e); return; }
  sit.addEventListener('click', () => { if (G.seated) return; G.seated = true; sit.blur(); front.classList.add('gone'); Sound.start(); $('desk').style.opacity = 1; Reporter.say('(There is a light on in the pie.)'); setTimeout(() => hint.style.opacity = .9, 9000); setTimeout(() => hint.style.opacity = 0, 24000); });
})();
