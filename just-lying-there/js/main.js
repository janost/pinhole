'use strict';
(() => {
  if (!JLT.gl) return;
  const { gl, texture, target } = JLT.G, { M, Land, Post, Ground, Props, Slide, Snow, Crystal, Spring, Case, Sound, clamp, smooth, lerp } = JLT;
  const $ = (s) => document.querySelector(s), body = document.body, canvas = gl.canvas;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };

  // ------------------------------------------------------------------ state
  const W = {                       // the world as drawn this frame
    t: -1, rate: 0,                 // avalanche clock (seconds) and how fast it runs
    slide: null, slides: [],
    dawn: 0, melt: 0, clear: 1, white: 0, black: 1, grow: 0, snowing: .8,
    rise: -1, fall: 0, bloom: 0, spin: 0,
    micro: 0, zoom: 60, crystal: 1, flake: 0, hero: 1, heroScale: 1,
    ott: true, tied: false, returned: 0, shake: 0, wind: .8, custody: 0, court: null,
  };
  const E = { env: {}, scar: {}, lamps: new Float32Array(16), frame: 0 };
  let now = 0, mouse = [0, 0], soft = [0, 0], scale = .72, slow = 0, quick = 0, lastT = 0, simSpeed = 0;

  // ------------------------------------------------------------------ time, tweens, waiting
  const jobs = new Set();
  const wait = (s) => new Promise((done) => { const j = { until: now + s, skip: true, done }; jobs.add(j); });
  const tween = (dur, fn, e = ease) => new Promise((done) => { const t0 = now; jobs.add({ step: () => { const x = clamp((now - t0) / dur, 0, 1); fn(e(x), x); return x >= 1; }, done }); });
  const until = (fn) => new Promise((done) => jobs.add({ step: fn, done }));
  function runJobs() { for (const j of [...jobs]) if (j.step ? j.step() : now >= j.until) { jobs.delete(j); j.done(); } }
  // A click or a key moves the text along when nothing else is being asked.
  function hurry() { if ($('#choices').childElementCount || !$('#witness').hidden) return; for (const j of jobs) if (j.skip && j.until - now > .25) { j.until = now + .02; } }

  // ------------------------------------------------------------------ words on the glass
  const cap = $('#caption');
  async function say(text, hold = 3, cls = '') {
    cap.classList.remove('on'); await wait(.18); cap.className = cls; cap.textContent = text; void cap.offsetWidth; if (text) cap.classList.add('on');
    if (hold) { await wait(hold); cap.classList.remove('on'); await wait(.45); }
  }
  const hush = () => cap.classList.remove('on');
  function choose(options, cls = '') {
    const box = $('#choices'); box.className = cls; box.replaceChildren();
    return new Promise((done) => options.forEach((label, i) => {
      const b = document.createElement('button'); b.textContent = label; b.style.animationDelay = i * .12 + 's'; box.append(b);
      b.onclick = () => { Sound.click(); box.replaceChildren(); done(i); }; if (!i) b.focus({ preventScroll: true });
    }));
  }

  // ------------------------------------------------------------------ camera
  const portrait = () => innerWidth / innerHeight < 1;
  const cam = { pos: [0, 0, 0], tgt: [0, 0, -1], fov: 45, from: null, mode: null };
  const orbit = { on: false, c: [20, 370, 0], yaw: .34, pitch: .15, dist: 2150, vy: 0, vp: 0, vd: 0 };
  const shots = {
    title: () => portrait() ? { pos: [1.1, gy(1.1, 628.6) + 1.6, 628.6], tgt: [30, 420, -800], fov: 66 } : { pos: [2.4, gy(2.4, 627.4) + 1.5, 627.4], tgt: [30, 500, -800], fov: 45 },
    push: () => portrait() ? { pos: [1.0, gy(1, 627.6) + 1.5, 627.6], tgt: [26, 430, -800], fov: 63 } : { pos: [2.1, gy(2.1, 626.7) + 1.4, 626.7], tgt: [24, 480, -800], fov: 44 },
    hat: () => { const h = hatAt(); return { pos: [h[0] + 1.3, h[1] + 1.15, h[2] + 4.6], tgt: [h[0] + (portrait() ? 0 : .9), h[1] + .35, h[2]], fov: 40 }; },
    orbit: () => { const o = orbit, cp = Math.cos(o.pitch), p = [o.c[0] + Math.sin(o.yaw) * cp * o.dist, o.c[1] + Math.sin(o.pitch) * o.dist, o.c[2] + Math.cos(o.yaw) * cp * o.dist]; p[1] = Math.max(p[1], gy(p[0], p[2]) + 4); return { pos: p, tgt: o.c, fov: portrait() ? 62 : 49 }; },
    court: () => ({ pos: [0, 96, 1120], tgt: [0, 480, 60], fov: portrait() ? 72 : 50 }),
    meadow: () => { const a = Math.sin(now * .05) * .5, o = Props.ott; return portrait() ? { pos: [o[0] + .6 + a, o[1] + 1.35, o[2] + 5.2], tgt: [o[0] + 8, o[1] + 86, o[2] - 520], fov: 64 } : { pos: [o[0] + 1.7 + a, o[1] + 1.15, o[2] + 5.0], tgt: [o[0] + 34, o[1] + 96, o[2] - 520], fov: 57 }; },
  };
  const gy = (x, z) => Land.height(x, z);
  let follow = null;
  // Cut or glide to a named shot (or a function returning one).
  function shot(name, dur = 0) { const f = typeof name === 'function' ? name : shots[name]; cam.from = dur ? { pos: cam.pos.slice(), tgt: cam.tgt.slice(), fov: cam.fov, t0: now, dur } : null; cam.mode = f; orbit.on = name === 'orbit'; body.classList.toggle('free', orbit.on); return dur ? wait(dur) : Promise.resolve(); }
  function moveCamera(dt) {
    if (orbit.on) { const k = Math.exp(-dt * 4.5); orbit.yaw += orbit.vy * dt; orbit.pitch = clamp(orbit.pitch + orbit.vp * dt, .02, 1.35); orbit.dist = clamp(orbit.dist * Math.exp(orbit.vd * dt), 60, 2700); orbit.vy *= k; orbit.vp *= k; orbit.vd *= k; if (!drag && !calm) orbit.yaw += dt * .008 * Math.cos(now * .05); if (Math.abs(orbit.yaw) > 1.2) orbit.yaw += (Math.sign(orbit.yaw) * 1.2 - orbit.yaw) * Math.min(1, dt * 6); }
    const s = cam.mode(); let { pos, tgt, fov } = s;
    if (cam.from) { const f = cam.from, x = ease((now - f.t0) / f.dur); if (x >= 1) cam.from = null; else { const mid = Math.sin(Math.PI * x) * M.len(M.sub(pos, f.pos)) * .05; pos = M.mix(f.pos, pos, x); pos[1] += mid; tgt = M.mix(f.tgt, tgt, x); fov = lerp(f.fov, fov, x); pos[1] = Math.max(pos[1], gy(pos[0], pos[2]) + 1); } }
    cam.pos = pos; cam.tgt = tgt; cam.fov = fov;
  }

  // ------------------------------------------------------------------ the dead snowman's effects
  const hatAt = () => { const o = Props.ott; return [o[0] + .25, o[1] + W.slide.pile + .1, o[2] + .3]; };
  function ott() {
    const o = Props.ott, L = Props.lantern;
    if (W.melt > .35) return { pos: [o[0], o[1] + .02, o[2]], state: 2 + W.returned * .2, hat: [o[0] + .1, o[1] + .13, o[2] - .1], hatUp: [.32, 1, .42], lantern: [L[0] - .48, o[1] + .04, L[2] + .36], flame: 0 };
    if (!W.ott) { const h = hatAt(); return { pos: [o[0], h[1] - .1, o[2]], state: 1, hat: h, hatUp: [.42, 1, .5], lantern: [h[0] + 1.35, h[1] - .30, h[2] - .5], flame: 0 }; }
    return { pos: o, state: 0, hat: [o[0] - .03, o[1] + 2.33, o[2] - .02], hatUp: [-.16, 1, .03], lantern: L, flame: 1 - smooth(.2, .6, W.dawn) };
  }

  // ------------------------------------------------------------------ one frame
  const zero = texture(1, 1, 'rgba16f', { data: new Uint16Array(4) });
  const SUN = [[0, .80, .135, .52, 3.9, 1.55, .72, 420], [.35, .84, .20, .50, 4.0, 2.05, 1.05, 170], [.65, .78, .36, .50, 3.1, 2.35, 1.65, -300], [1, .74, .47, .52, 2.55, 2.15, 1.70, -900]];
  function sun(x) { let i = 0; while (i < SUN.length - 2 && x > SUN[i + 1][0]) i++; const a = SUN[i], b = SUN[i + 1], k = clamp((x - a[0]) / (b[0] - a[0]), 0, 1), v = a.map((q, j) => lerp(q, b[j], k)); return { dir: M.norm([v[1], v[2], v[3]]), col: [v[4], v[5], v[6]], line: v[7] }; }

  function draw(dt) {
    const w = Math.max(320, Math.round(canvas.width * scale)), h = Math.max(200, Math.round(canvas.height * scale)); Post.resize(w, h);
    const s = sun(W.dawn), day = smooth(.12, .9, W.dawn);
    let { pos, tgt } = cam; const q = W.shake * (calm ? .15 : 1);
    if (q > .001) { const n = (k) => Math.sin(now * k) * .5 + Math.sin(now * k * 1.7 + k) * .5; const d = M.len(M.sub(tgt, pos)); pos = M.add(pos, [n(31) * q * .05, n(37) * q * .06, 0]); tgt = M.add(tgt, [n(29) * q * d * .006, n(33) * q * d * .007, 0]); }
    const fov = cam.fov * Math.PI / 180, vp = M.viewProj(M.sub(tgt, pos), [0, 1, 0], fov, w / h, .35, 42000), view = { vp, fov, pos, focus: pos };
    E.frame++; E.vp = vp; E.pos = pos;
    E.env = { uSunDir: s.dir, uSunCol: s.col, uCam: pos, uDay: day, uMelt: W.melt, uTime: now, uLine: s.line, uShadow: Land.shadow.c[0] };
    const S = W.slide, on = S && W.t >= 0;
    E.scar = { uScar: S ? S.scar : zero, uCrack: S ? S.crackTex : zero, uT: on ? W.t : -1, uScarOn: on ? 1 : 0 };
    E.clear = W.clear; E.grow = W.grow; E.snowing = W.snowing;
    Land.bakeShadow(s.dir); E.env.uFog = Ground.fog; Ground.haze(E);
    Post.scene.bind(); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT);
    if (W.micro < .999) {
      E.ott = ott(); const L = E.ott.lantern, R = Props.refuge;
      E.lamps.set([L[0], L[1] + .25, L[2], 11 * E.ott.flame, R[0], R[1], R[2], 60]);
      Ground.draw(E, view); Props.draw(E, view); Spring.draw(E, view); Ground.sky(E, view);
      if (on) {
        E.path = S.tex; E.drift = Slide.curve(S.drift, W.t);
        if (W.clear > .001) { if (W.t > 1) Snow.cloud(E, view, Post); else Snow.noCloud(Post); if (W.rise < 0) Snow.flakes(E, view, Post); }
      }
      if (W.rise >= 0) { const c = W.court, z = M.norm(M.sub(pos, c.c)), sway = Math.sin(now * .21) * .10, zz = M.norm([z[0] + sway, z[1], z[2]]), x = M.norm(M.cross([0, 1, 0], zz)); E.path = S.tex; E.count = W.fall >= 1 ? Snow.COUNT >> 1 : Snow.COUNT; Snow.court(E, view, Post, { rise: W.rise, fall: W.fall, bloom: W.bloom, spin: W.spin, scale: c.r, c: c.c, x, y: M.cross(zz, x), z: zz }); }
      if (W.snowing > .01) Snow.fall(E, view, Post);
    }
    if (W.micro > .001) {
      Crystal.grow(W.flake, W.crystal); const hue = Crystal.hash(W.flake * 5 + 2), p = portrait();
      Crystal.draw(Post.scene, { fade: W.micro, zoom: W.zoom, ctr: p ? [0, .34] : [-.40, 0], scale: (p ? .46 * Math.min(1, w / h * 1.6) : Math.min(.80, w / h * .47)) * W.heroScale, hero: W.hero, time: now, mouse: soft,
        tilt: [-soft[1] * .55 + .16 + .05 * Math.sin(now * .5), soft[0] * .65 - .12 + .06 * Math.sin(now * .37), now * .05 + W.flake],
        cold: [.12 + .10 * hue, .40, 1.20 - .15 * hue], warm: [1.0, .30 + .26 * hue, .52 - .30 * hue], key: [1.5, .85, .45] });
    }
    Post.finish(canvas.width, canvas.height, { uExpo: lerp(1, .88, day), uBloomK: lerp(.075, .045, day), uVig: .36, uWhite: W.white, uBlack: W.black, uTime: now % 60, uSat: 1.09, uTint: [1, 1, 1], uGrain: .022 });
  }

  // ------------------------------------------------------------------ loop
  let raf = 0, prev = 0;
  function loop(ms) {
    raf = requestAnimationFrame(loop); const real = (ms - prev) / 1000 || .016; prev = ms; const dt = Math.min(real, .07); now += dt;
    if (W.rate && W.slide) { W.t = clamp(W.t + dt * W.rate, 0, Slide.T); }
    if (W.tied) W.ott = W.t < W.slide.tHit + .3;  // while time is in the player's hands, Ott comes and goes with it
    simSpeed += ((W.t - lastT) / dt - simSpeed) * .35; lastT = W.t;
    soft = [soft[0] + (mouse[0] - soft[0]) * Math.min(1, dt * 4), soft[1] + (mouse[1] - soft[1]) * Math.min(1, dt * 4)];
    runJobs(); moveCamera(dt); hear(dt); if (!$('#tools').hidden) needle(); draw(dt);
    // Keep the motion smooth on small machines by trading resolution, never flakes.
    if (real < .2 && W.white < .5) { slow = slow * .95 + real * .05; quick++; const cap_ = Math.min(1, 1680 / canvas.width); if (quick > 45) { if (slow > .0265 && scale > .46) { scale = Math.max(.46, scale * .88); quick = 0; } else if (slow < .0175 && scale < cap_ && quick > 150) { scale = Math.min(cap_, scale * 1.08); quick = 0; } } }
  }
  function hear(dt) {
    let e = 0, near = 0; const S = W.slide;
    if (S && W.t >= 0 && W.rise < 0) { e = Slide.curve(S.energy, W.t) * W.clear; const f = S.front(W.t), d = Math.hypot(cam.pos[0] - f[0], cam.pos[1] - f[1] - 30, cam.pos[2] - f[2]); near = Math.exp(-Math.max(0, d - 60) / 420); }
    Sound.frame(dt, e, near * (1 - W.micro * .8), simSpeed, W.wind * (1 - W.micro * .7), now);
  }
  function fit() { const r = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(innerWidth * r); canvas.height = Math.round(innerHeight * r); scale = Math.min(scale, 1680 / canvas.width); if (!$('#tools').hidden) paper(); }

  // ------------------------------------------------------------------ the trace: energy, drawn the way a seismograph would
  const clockText = (t) => { const s = 6 * 3600 + 14 * 60 + 3 + Math.max(0, Math.floor(t)); return `${s / 3600 | 0}:${String((s / 60 | 0) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  function paper() {
    const c = $('#trace canvas'), r = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth * r, h = c.clientHeight * r; if (!w || !W.slide) return; c.width = w; c.height = h; const g = c.getContext('2d'); g.strokeStyle = 'rgba(251,250,246,.92)'; g.lineWidth = 1.5 * r; g.lineJoin = 'round'; g.beginPath();
    const n = Math.floor(w / (1.6 * r)); for (let i = 0; i <= n; i++) { const t = i / n * Slide.T, a = .025 + .95 * Math.pow(Slide.curve(W.slide.energy, t), .8), y = h / 2 + (i % 2 ? 1 : -1) * a * h * .47 * (.35 + .65 * Crystal.hash(i * 3 + 1)); i ? g.lineTo(i / n * w, y) : g.moveTo(0, y); } g.stroke();
  }
  function needle() { const go = W.rate && W.t < Slide.T; if (W.rate && !go) W.rate = 0; if (play.textContent !== (go ? 'Pause' : 'Play')) play.textContent = go ? 'Pause' : 'Play'; const x = clamp(W.t, 0, Slide.T) / Slide.T; $('#trace i').style.left = x * 100 + '%'; const t = clockText(W.t); if ($('#clock b').textContent !== t) { $('#clock b').textContent = t; $('#trace').setAttribute('aria-valuenow', Math.round(W.t)); $('#trace').setAttribute('aria-valuetext', t); } }
  const play = $('#play'); play.onclick = () => { if (busy) return; if (!W.rate && W.t > Slide.T - .5) W.t = 0; W.rate = W.rate ? 0 : 1.36; };
  let scrub = null;
  const tr = $('#trace'); const at = (e) => { const r = tr.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * Slide.T; };
  tr.addEventListener('pointerdown', (e) => { if (busy) return; tr.setPointerCapture(e.pointerId); scrub = at(e); W.rate = 0; });
  tr.addEventListener('pointermove', (e) => { if (scrub !== null) scrub = at(e); });
  for (const k of ['pointerup', 'pointercancel']) tr.addEventListener(k, () => { scrub = null; });
  tr.addEventListener('keydown', (e) => { if (busy) return; const d = { ArrowLeft: -1, ArrowRight: 1, PageDown: -6, PageUp: 6 }[e.key]; if (d) { W.rate = 0; W.t = clamp(W.t + d, 0, Slide.T); e.preventDefault(); } else if (e.key === ' ') { play.click(); e.preventDefault(); } });

  // ------------------------------------------------------------------ hands
  let drag = null, busy = true, onTap = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, far: 0, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); body.classList.add('dragging'); });
  addEventListener('pointermove', (e) => {
    mouse = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2];
    if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
    if (orbit.on && !busy) { orbit.yaw -= dx * .0042; orbit.pitch = clamp(orbit.pitch + dy * .0034, .02, 1.35); orbit.vy = -dx * .05; orbit.vp = dy * .04; }
  });
  const lift = (e) => { if (drag && e.type === 'pointerup' && drag.far < 7) onTap ? onTap(e.clientX, e.clientY) : hurry(); drag = null; body.classList.remove('dragging'); };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (orbit.on && !busy) orbit.vd += clamp(e.deltaY, -120, 120) * .010; }, { passive: false });
  addEventListener('keydown', (e) => { if (e.key === 'm' || e.key === 'M') $('#mute').click(); if ((e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') && (e.target === body || e.target === canvas)) { $('#begin').disabled ? hurry() : $('#begin').click(); e.preventDefault(); } });
  $('#mute').onclick = () => { const m = Sound.on; Sound.mute(m); $('#mute').textContent = m ? 'Sound off' : 'Sound on'; $('#mute').setAttribute('aria-pressed', m); };
  addEventListener('resize', fit);
  document.addEventListener('visibilitychange', () => { if (Sound.ctx) document.hidden ? Sound.ctx.suspend() : Sound.ctx.resume(); });

  // ------------------------------------------------------------------ pointing at things
  function rayAt(x, y) { const v = E.vp, t = 1 / v.t, a = (x / innerWidth * 2 - 1) * t * v.aspect, b = (1 - y / innerHeight * 2) * t; return M.norm(M.add(v.f, M.add(M.mul(v.r, a), M.mul(v.u, b)))); }
  function ground(o, d) { let t = 2; for (let i = 0; i < 700; i++) { const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], h = p[1] - gy(p[0], p[2]); if (h < .1 + t * .0006) return p; t += Math.max(.6, h * .45); if (t > 6500 || p[1] > 1900) break; } return null; }
  const near = (o, d, c, r) => { const v = M.sub(c, o), k = M.dot(v, d); return k > 0 && M.len(M.sub(v, M.mul(d, k))) < r; };
  function pointed(x, y) {
    const o = E.pos, d = rayAt(x, y), g = ground(o, d), far = g ? M.len(M.sub(g, o)) : 1e9;
    if (!g && M.dot(d, E.moon) > .9992) return { kind: 'moon' };
    const n = Props.ott; if (near(o, d, M.add(W.ott ? n : hatAt(), [0, W.ott ? 1.2 : .1, 0]), W.ott ? 1.5 + far * .006 : 1 + far * .004) && far > M.len(M.sub(n, o)) - 60) return { kind: W.ott ? 'ott' : 'hat' };
    // Snow in the air counts too: whoever is nearest the line of sight.
    { let best = -1, bd = 1; const S = W.slide; for (let p = 0; p < Slide.NP && W.clear > .05; p++) { if (S.rel[p] > W.t || (p < Slide.CORE && S.stop[p] < W.t)) continue; const c = flakeAt(p, W.t), v = M.sub(c, o), k = M.dot(v, d); if (k < 5 || k > far + 80) continue; const q = M.len(M.sub(v, M.mul(d, k))) / (16 + k * .008); if (q < bd) { bd = q; best = p; } } if (best >= 0) return { kind: 'flake', p: best }; }
    if (!g) return null;
    if (Math.hypot(g[0] - 398, g[2] + 262) < 26) return { kind: 'refuge' };
    if (Math.hypot(g[0] - 480, g[2] - 985) < 150) return { kind: 'village' };
    let best = -1, bd = 40 * 40; const S = W.slide; for (const t of [W.t, 0]) for (let p = 0; p < Slide.CORE && (t || best < 0); p++) { const q = Slide.parcel(S, p, t), k = (q[0] - g[0]) ** 2 + (q[1] - g[2]) ** 2; if (k < bd) { bd = k; best = p; } } // where it is now, or where it used to lie
    if (best >= 0) return { kind: 'flake', p: best };
    const e = 6, sl = Math.hypot(gy(g[0] + e, g[2]) - gy(g[0] - e, g[2]), gy(g[0], g[2] + e) - gy(g[0], g[2] - e)) / (2 * e); if (sl > 1.15) return { kind: 'rock' };
    return { kind: Props.wooded(g[0], g[2]) ? 'forest' : 'still' };
  }
  const said = {}; const remark = (k) => { const a = Case.REMARKS[k]; said[k] = (said[k] ?? -1) + 1; return a[said[k] % a.length]; };

  // ------------------------------------------------------------------ flakes and what they say
  const flakeOf = (p, salt) => p + Slide.NP * Math.floor(Crystal.hash(p * 31 + salt * 977 + 5) * 170);
  const flakeAt = (p, t) => { const q = Slide.parcel(W.slide, p, t); return [q[0], gy(q[0], q[1]) + 1 + (p >= Slide.CORE ? q[2] * .4 : 0), q[1]]; };
  // The last flake to land in each run. Pick one with proper arms: it has to carry the ending.
  function culprit(S) { for (let k = 11; k < 170; k++) { const id = S.first + Slide.NP * k, c = Crystal.params(id); if (c.kind < 2 && c.A[3] > .6 && c.A[2] > 6 && c.B[0] > .4) return id; } return S.first + Slide.NP * 11; }

  async function into(p) { // from the open air down to one flake
    const c = flakeAt(p, W.t), a = cam.pos.slice(), dir = M.norm(M.sub(a, c)); dir[1] = Math.max(dir[1], .25); const D = M.len(M.sub(a, c)); W.zoom = 60; W.crystal = .12; W.hero = 1; W.heroScale = 1;
    shot(() => { const k = ease((now - t0) / 1.5), d = Math.exp(lerp(Math.log(D), Math.log(2.2), k)); return { pos: M.add(c, M.mul(M.norm(dir), d)), tgt: M.mix(tgt0, c, smooth(0, .5, k)), fov: 42 }; }); const t0 = now, tgt0 = cam.tgt.slice();
    await wait(.62); tween(.6, (x) => { W.micro = x; }); Sound.crystal(W.flake); await tween(1.7, (x, l) => { W.zoom = Math.exp(lerp(Math.log(60), Math.log(3.2), 1 - Math.pow(1 - l, 3))); W.crystal = .12 + .88 * smooth(.25, 1, l); }, (x) => x);
  }
  async function outOf() { $('#witness').hidden = true; await Promise.all([tween(.7, (x) => { W.zoom = 3.2 + 30 * x * x; W.micro = 1 - smooth(.35, 1, x); })]); }
  function witness(id, quote, buttons, extra) {
    const w = $('#witness'); w.querySelector('.no').textContent = Case.no(id) + (extra ? '. ' + extra : ''); w.querySelector('h2').textContent = Case.name(id); w.querySelector('.body').textContent = Case.body(id);
    w.querySelector('dl').replaceChildren(...Case.past(id).flatMap(([y, s]) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = y; b.textContent = s[0].toUpperCase() + s.slice(1) + '.'; return [a, b]; }));
    w.querySelector('blockquote').textContent = '\u201c' + quote + '\u201d'; w.hidden = false; w.style.animation = 'none'; void w.offsetWidth; w.style.animation = '';
    return new Promise((done) => { const ask = w.querySelector('.ask'); ask.replaceChildren(...buttons.map((label, i) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { Sound.click(); ask.replaceChildren(); done(i); }; return b; })); ask.firstChild.focus({ preventScroll: true }); });
  }

  // Ride backwards along whoever was pushed, to the moment they were hit.
  const stamp = () => { const c = $('#custody'), t = clockText(W.t); c.hidden = false; if (c.textContent !== t) c.textContent = t; };
  const eye = [0, 0, 0], look = [0, 0, 0];
  function ride(c, k, dist, rise) { const want = [c[0] + dist * .42, c[1] + rise, c[2] + dist]; want[1] = Math.max(want[1], gy(want[0], want[2]) + 40); for (let i = 0; i < 3; i++) { eye[i] += (want[i] - eye[i]) * k; look[i] += (c[i] + (i === 1 ? 14 : 0) - look[i]) * k; } eye[1] = Math.max(eye[1], gy(eye[0], eye[2]) + 6); return { pos: eye.slice(), tgt: look.slice(), fov: 46 }; }
  async function back(p) {
    const S = W.slide, t0 = W.t, t1 = Math.max(0, Math.min(t0, S.rel[p])), dur = clamp((t0 - t1) * .16, 1.3, 3.8); let c = flakeAt(p, t0);
    for (let i = 0; i < 3; i++) { eye[i] = c[i] + [34, 40, 90][i]; look[i] = c[i]; } tween(.8, (x) => { W.clear = lerp(W.clear, .34, x); }); shot(() => ride(c, .10, 175, -46));
    await outOf(); await tween(dur, (x) => { W.t = lerp(t0, t1, x); stamp(); c = flakeAt(p, W.t); }); W.t = t1;
  }

  // ------------------------------------------------------------------ the inquiry
  let questioned = 0;
  async function inquiry() {
    const S = W.slide, end = culprit(S); questioned = 0;
    $('#tools').hidden = false; paper(); $('#hint').style.opacity = 1; $('#hint').textContent = matchMedia('(pointer: coarse)').matches ? 'Drag the trace to wind time back. Tap the snow to question a snowflake.' : 'Drag the trace to wind time back, and the view to look around. Click the snow to question a snowflake.'; $('#clock span').textContent = '\u221214 °C';
    Sound.mood('inquiry'); busy = false; W.tied = true; let p = -1;
    const pull = { step: () => { if (scrub !== null) W.t += (scrub - W.t) * .16; return false; }, done() {} }; jobs.add(pull);
    while (p < 0) {
      const hit = await new Promise((done) => { onTap = (x, y) => done(pointed(x, y)); }); if (!hit || busy) continue;
      if (hit.kind === 'flake') p = hit.p; else { Sound.click(); say(remark(hit.kind), 4, 'low'); }
    }
    onTap = null; busy = true; scrub = null; W.rate = 0; hush(); jobs.delete(pull); $('#hint').style.opacity = 0;
    if (W.t < S.rel[p] + .5 && S.rel[p] < 1e5) { const a = W.t, b = Math.min(S.rel[p] + 3.5, Slide.T); $('#tools').hidden = true; await tween(1.3, (x) => { W.t = lerp(a, b, x); }); }
    $('#tools').hidden = true;

    let id = flakeOf(p, 1), par;
    for (let hop = 0; ; hop++) {
      W.flake = id; $('#custody').hidden = true; await into(p); questioned++; par = S.par[p]; if (par < 0) par = S.first; const next = par === S.first ? end : flakeOf(par, hop + 2);
      const pick = await witness(id, Case.says(next), hop < 2 ? ['Who pushed you?'] : ['Keep asking']); void pick; await back(p); p = par; id = next;
      if (hop >= 2 || p === S.first) break;
    }
    if (p !== S.first) await chorus(p);
    // The first one, or the last one, depending on how you count.
    W.flake = end; W.zoom = 60; W.crystal = .12; W.hero = 1; W.heroScale = 1; tween(.7, (x) => { W.micro = x; });
    await wait(.35); Sound.crystal(end, 1.6); await tween(2.6, (x, l) => { W.zoom = Math.exp(lerp(Math.log(60), Math.log(3.2), 1 - Math.pow(1 - l, 3))); W.crystal = .12 + .88 * smooth(.3, 1, l); }, (x) => x);
    W.tied = false; return end;
  }
  // Too many to interview. They answer all at once.
  async function chorus(p) {
    const S = W.slide, chain = [p]; while (S.par[chain[chain.length - 1]] >= 0) chain.push(S.par[chain[chain.length - 1]]);
    const box = $('#chorus'), keys = []; let t = W.t, at_ = 0; keys.push([0, t, p]);
    chain.forEach((q, i) => { const r = Math.max(0, S.slabby[q] ? S.crack[q] : S.rel[q]), d = Math.max(.13, .62 * Math.pow(.88, i)) + (t - r) * .085; at_ += d; t = Math.min(t, r); keys.push([at_, t, chain[i + 1] ?? q]); });
    let k = 0, c = flakeAt(p, W.t); const T0 = now, stretch = clamp(12.5 / at_, .7, 2.6); Sound.mood('');
    shot(() => ride(c, .075, 215, -62));
    let murmur = now + .8;
    await until(() => {
      const u = (now - T0) / stretch;
      if (now > murmur) { murmur = now + Math.max(.055, .62 * Math.exp(-(now - T0) * .26)); const f = document.createElement('span'); f.textContent = 'not me'; f.style.left = 4 + 92 * Math.random() + '%'; f.style.top = 5 + 86 * Math.random() + '%'; f.style.fontSize = 18 + 16 * Math.random() + 'px'; box.append(f); setTimeout(() => f.remove(), 1500); Sound.whisper(null, .13); }
      while (k < keys.length - 2 && u > keys[k + 1][0]) {
        k++; const q = keys[k][2], pos = flakeAt(q, keys[k][1]), s = project(pos); const e = document.createElement('span'); e.textContent = Case.SHORT[k % Case.SHORT.length].replace('{P}', Case.name(flakeOf(q, 3)));
        e.style.left = clamp(s ? s[0] + (Crystal.hash(k * 7) - .5) * innerWidth * .42 : innerWidth * .5, 130, innerWidth - 130) + 'px'; e.style.top = clamp((s ? s[1] : innerHeight * .5) + (Crystal.hash(k * 5) - .62) * innerHeight * .4, 50, innerHeight - 90) + 'px'; e.style.fontSize = 27 + 30 * Crystal.hash(k * 11) + 'px'; box.append(e); setTimeout(() => e.remove(), 1500);
        Sound.whisper(null, .34, s ? clamp(s[0] / innerWidth * 2 - 1, -.9, .9) : 0); questioned++;
      }
      const [a, ta, q] = keys[k], [b, tb] = keys[k + 1], x = clamp((u - a) / (b - a), 0, 1); W.t = lerp(ta, tb, x * x * (3 - 2 * x)); stamp(); c = flakeAt(q, W.t); return u >= keys[keys.length - 1][0];
    });
    W.t = 0; stamp(); await wait(.5); $('#custody').hidden = true;
  }
  function project(p) { const v = E.vp, d = M.sub(p, E.pos), z = M.dot(d, v.f); if (z < 1) return null; return [(M.dot(d, v.r) / z * v.t / v.aspect * .5 + .5) * innerWidth, (.5 - M.dot(d, v.u) / z * v.t * .5) * innerHeight]; }

  // ------------------------------------------------------------------ letting it happen
  async function avalanche(rate, { hold = true, cut = 'push', whump = 1.6 } = {}) {
    const S = W.slide; W.t = 0; lastT = 0; W.rate = rate; W.ott = true; W.clear = 1; W.white = 0; if (whump >= 0) Sound.whumpf(whump / Math.max(1, rate * .6)); if (cut === 'push') { if (!hold) shot('title'); moveCamera(0); shot('push', 22 / rate); } else shot(cut);
    await until(() => { const d = S.tHit - W.t; W.shake = cut === 'push' ? Math.pow(clamp(1 - d / 15, 0, 1), 2.2) : 0; W.wind = .8 + 2.4 * clamp(1 - d / 6, 0, 1); return d < .35; });
    await tween(clamp(1.0 / Math.sqrt(rate), .3, 1), (x) => { W.white = Math.max(W.white, x); });
    W.ott = false; W.shake = 0; W.wind = .3; if (!hold) return; await until(() => W.t > S.tHit + 3); W.rate = 0;
  }
  const paperWhite = (on) => { body.classList.toggle('white', on); };
  // Spare slides are worked out behind the white screen, where a dropped frame shows nothing.
  function* others() { for (const r of [1, 2]) if (!W.slides[r]) W.slides[r] = yield* Slide.simulate(r); }
  let spare = others(); const crunch = (ms) => { const t = performance.now(); while (spare && performance.now() - t < ms) if (spare.next().done) spare = null; };
  const spareWork = { step: () => { crunch(W.white > .98 ? 34 : 5); return !spare; }, done() {} };

  // ------------------------------------------------------------------ the story
  async function story() {
    Case.shuffle(Date.now() % 9973); Sound.horn(Sound.CALL, .74, .16, .5);
    await wait(1.2);
    await say('This is Ott.', 3); await say('He owes for the hat, the scarf, the carrot, the coal and the lantern.', 4.6); await say('He has never paid for anything.', 3.4);
    await say('6:14 in the morning. A snowflake lands.', 0); Sound.land(); wait(3.4).then(hush); W.slide = W.slides[0];
    await avalanche(1.36);
    paperWhite(true); jobs.add(spareWork); await wait(.9); await say('Ott is dead.', 3.2, 'mid ink'); await say('1,048,576 snowflakes came down on him.', 3.4, 'mid ink'); await say('One of them started it.', 0, 'mid ink'); await wait(1.2);
    await until(() => !spare); await choose(['Find out which'], 'mid ink'); hush();

    W.t = Slide.T - .01; W.clear = .0; shot('hat'); orbit.yaw = .34; orbit.pitch = .15; orbit.dist = portrait() ? 2600 : 2150; W.wind = .5; paperWhite(false);
    await tween(2.4, (x) => { W.white = 1 - x; }); await wait(1.5); shot('orbit', 5.5); await wait(3.2); await tween(1.6, (x) => { W.clear = x * .92; }); await wait(.7);
    const one = await inquiry();
    await witness(one, Case.LAST[0][0], ['Who pushed you?'], 'Last to land, 6:14:03'); await witness(one, Case.LAST[0][1], ['Arrest it'], 'Last to land, 6:14:03');
    await arrest(1);

    await say('Same morning. Without it.', 0); await choose(['Run it again']); hush(); Sound.mood('');
    W.t = -1; W.slide = W.slides[1]; await wait(.6); await say('6:14:03. Nothing lands.', 3.4); await wait(1.6); await say('Nothing happens.', 3.2); Sound.horn([[8, 1], [10, 2]], .7, .09); await wait(3.2);
    await say('6:14:09. A different one lands.', 0); Sound.land(); wait(2.4).then(hush); await avalanche(2.3, { whump: 1.2 }); paperWhite(true); await wait(.5); await say('Ott is dead again.', 2.6, 'mid ink');
    const two = culprit(W.slide); W.flake = two; W.zoom = 3.2; W.crystal = 1; W.hero = 1; W.heroScale = 1; W.micro = 1; W.t = 0; W.rate = 0; paperWhite(false); Sound.crystal(two, 1.4); tween(1.2, (x) => { W.white = 1 - x; });
    await wait(.7); await witness(two, Case.LAST[1][0], ['Arrest that one too'], 'Last to land, 6:14:09'); await arrest(2);
    await montage();

    await say('Take away any snowflake you like. The slope was ready.', 4.6, 'mid ink');
    for (;;) {
      say('So who did it?', 0, 'mid ink'); const k = await choose(['The last one to land', 'None of them', 'All of them'], 'mid ink'); hush(); if (k === 2) break;
      await say(k ? 'Then who is that on top of Ott?' : 'There is always a last one to land.', 3.2, 'mid ink');
    }
    await court(one); await spring();
  }

  async function arrest(n) {
    $('#witness').hidden = true; Sound.knock(); W.custody = n; const c = $('#custody'); c.hidden = false; c.textContent = `In custody: ${Case.nf(n)}`;
    await tween(1.1, (x) => { W.heroScale = 1 - x * .9; W.hero = 1 - smooth(.55, 1, x); }); W.t = -1; W.ott = true; W.slide = n === 1 ? W.slides[1] : W.slide; shot('title');
    if (n === 1) { await tween(1.4, (x) => { W.micro = 1 - x; }); }
  }
  // The same morning, over and over, with fewer and fewer suspects at large.
  async function montage() {
    const c = $('#custody'), views = [
      () => ({ pos: [930, 330, 760], tgt: [40, 260, -120], fov: 44 }), 'push', () => ({ pos: [-360, 640, -420], tgt: [40, 300, 10], fov: 58 }), () => ({ pos: [60, 210, 330], tgt: [40, 520, -900], fov: 50 }), 'push', () => ({ pos: [1300, 900, 300], tgt: [0, 330, -300], fov: 40 }), 'push', 'push'];
    const counts = [3, 11, 96, 1204, 20417, 163840, 524288, 1048576], rates = [5, 7, 9, 12, 15, 19, 24, 30]; let from = 2;
    tween(.5, (x) => { W.micro = 1 - x; });
    for (let i = 0; i < views.length; i++) {
      W.slide = W.slides[[2, 0, 1, 2, 0, 1, 2, 0][i]]; W.white = 0; const a = from, b = counts[i]; from = b; const T = W.slide.tHit / rates[i];
      tween(T, (x, l) => { c.textContent = `In custody: ${Case.nf(Math.round(Math.exp(lerp(Math.log(a), Math.log(b), l))))}`; }, (x) => x); Sound.land();
      await avalanche(rates[i], { hold: false, cut: views[i], whump: i < 4 ? 0 : -1 }); W.rate = 0;
    }
    c.textContent = `In custody: ${Case.nf(1048576)}`; W.white = 1; paperWhite(true); W.slide = W.slides[0]; W.t = Slide.T - .01; W.clear = 0; W.ott = false; await wait(1.4); c.hidden = true;
  }

  async function court(id) {
    Snow.summon(id); W.court = { c: [0, 505, 60], r: 385 }; W.rise = 0; W.spin = .3; shot('court'); W.wind = .2; await wait(.5); paperWhite(false); await tween(2.2, (x) => { W.white = 1 - x; });
    await say('All rise.', 2.2, 'mid vast'); shot(() => { const s = shots.court(), a = Math.sin((now - t0) * .055) * .20; return { pos: [Math.sin(a) * 1060, 96 + 26 * Math.sin((now - t0) * .07), 60 + Math.cos(a) * 1060], tgt: s.tgt, fov: s.fov }; }, 3); const t0 = now;
    tween(15, (x, l) => { W.rise = l; W.spin = .3 + l * .35; W.snowing = .8 * (1 - l); Sound.swell(l); }, (x) => x); await wait(14.2);
    const turning = { step: () => { W.spin += .0009; return W.fall >= 1; }, done() {} }; jobs.add(turning);
    await wait(1.4); await say('1,048,576 defendants. How do you plead?', 0, 'low'); tween(1.2, (x) => Sound.swell(1 - .88 * x)); await wait(1.7);
    const box = $('#chorus'); box.classList.add('crowd'); let next = now; const T = now;
    const plea = { step: () => { const u = now - T; if (u > 5.2) return true; if (now > next) { next = now + Math.max(.022, .34 * Math.exp(-u * 1.0)); Sound.whisper(u < 3 ? 'notme' : null, .10 + .16 * Math.exp(-u)); if (box.childElementCount < 90) { const e = document.createElement('span'); e.textContent = 'not me'; const a = Math.random() * 6.283, r = .08 + .38 * Math.sqrt(Math.random()); e.style.left = 50 + Math.cos(a) * r * 62 * Math.min(1.3, innerHeight / innerWidth * 1.4) + '%'; e.style.top = 42 + Math.sin(a) * r * 82 + '%'; e.style.fontSize = 19 + 24 * Math.random() + 'px'; box.append(e); setTimeout(() => e.remove(), 3400); } } return false; }, done() {} };
    jobs.add(plea); hush(); await wait(7.4); box.classList.remove('crowd');
    await say('Guilty, every one.', 3, 'low'); Sound.knock(); await wait(.4); await say('This court sentences you to', 2.3, 'low'); jobs.delete(turning);
  }

  async function spring() {
    say('spring.', 0, 'mid vast'); wait(4).then(hush); Sound.swell(1, .7); Sound.mood('spring'); Sound.horn(Sound.TUNE, .74, .15, 1.2);
    const spin = { step: () => { W.spin += .0011 * (1 - W.fall); return W.fall >= 1; }, done() {} }; jobs.add(spin);
    tween(15, (x, l) => { W.dawn = l; }, (x) => x); wait(5).then(() => tween(17, (x, l) => { W.melt = .80 * smooth(0, 1, l); if (W.melt > .02) W.ott = false; }, (x) => x));
    await wait(1.6); tween(19, (x, l) => { W.fall = l; }, (x) => x); await wait(12.5); shot('meadow', 9); W.t = -1; tween(9, (x) => { W.grow = x; W.bloom = x; }); W.snowing = .5; await wait(6); tween(9, (x) => Sound.swell(1 - x * .8, .7)); await wait(5.4);
    await say('Ott was found in June.', 3.6, 'leaf'); [1.1, 1.8, 2.4, 3.1].forEach((s, i) => wait(s).then(() => { W.returned = i + 1; Sound.click(); })); await say('The hat, the scarf, the coal and the lantern went back to their owners. The carrot is in dispute.', 6.6, 'leaf'); await say('The snow was released into the river.', 3.8, 'leaf');
    say('It is expected to reoffend.', 0, 'leaf'); await wait(1.6); onTap = (x, y) => { const g = ground(E.pos, rayAt(x, y)); if (!g) return; const id = Math.floor(Crystal.hash(Math.round(g[0] * 8) * 7919 + Math.round(g[2] * 8)) * 1048576), what = ['a gentian', 'a buttercup', 'a daisy', 'a blade of grass', 'an aster', 'a cow, briefly'][Math.floor(Crystal.hash(id) * 5.15)]; say(`${Case.no(id)}, ${Case.name(id)}. Now ${what}.`, 0, 'leaf'); Sound.crystal(id, .6); };
    await choose(['Next winter'], 'leaf'); onTap = null; hush(); Sound.swell(0); Sound.mood('');
    await tween(1.8, (x) => { W.white = x; }); Object.assign(W, { t: -1, rate: 0, dawn: 0, melt: 0, clear: 1, grow: 0, bloom: 0, rise: -1, fall: 0, snowing: .8, ott: true, wind: .8, slide: W.slides[0], custody: 0, returned: 0 }); shot('title'); await tween(2.2, (x) => { W.white = 1 - x; });
    story();
  }

  // ------------------------------------------------------------------ opening the valley
  async function open() {
    const b = $('#begin'), breath = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; const go = () => c.port2.postMessage(0); document.hidden ? go() : (requestAnimationFrame(go), setTimeout(go, 60)); }), // let one paint through, unless nobody is looking
      count = (x) => { b.textContent = `Snow is falling: ${Case.nf(Math.round(x * 1048576))}`; };
    count(.004); await document.fonts.ready.catch(() => 0); await breath(); await breath(); fit();
    E.vol = Post.volume(); E.tile = Post.tile(); count(.06); await breath(); Land.make(); count(.24); await breath(); Ground.init(); Props.init(); count(.33); await breath(); Crystal.init(); Snow.init(); count(.41); await breath();
    const g = Slide.simulate(0); let r, last_ = performance.now(); while (!(r = g.next()).done) { if (performance.now() - last_ > 40) { count(.41 + .5 * r.value); await breath(); last_ = performance.now(); } }
    W.slides[0] = W.slide = r.value; E.moon = M.norm([-.36, .50, -.8]);
    // Touch every shader once behind the curtain so nothing stutters later.
    shot('title'); moveCamera(0); const keep = scale; scale = .2; for (const p of JLT.G.programs) p.use(); count(.96); await breath();
    W.black = 0; Object.assign(W, { t: 12, micro: .5, grow: 1, court: { c: [0, 470, 60], r: 300 } }); Snow.summon(5); W.rise = .5; draw(0); W.rise = -1; draw(0); gl.finish(); Object.assign(W, { t: -1, micro: 0, grow: 0 }); scale = keep; draw(0);
    b.textContent = 'Begin'; b.disabled = false; body.classList.add('lit'); prev = performance.now(); raf = requestAnimationFrame(loop);
    b.onclick = () => { b.disabled = true; Sound.start(); $('#title').classList.add('gone'); story(); };
  }
  JLT.debug = { W, E, orbit, shot, cam, get scale() { return scale; }, get fps() { return 1 / slow; }, story: { inquiry, court, spring, montage, avalanche }, crunch, culprit };
  open().catch((e) => { $('#sorry').hidden = false; $('#title').hidden = true; console.error(e); });
})();
