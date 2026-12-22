'use strict';
// The director: what the visitor's clicks mean, where the painter stands, and when the picture is a picture.
(() => {
  const $ = id => document.getElementById(id), canvas = $('paint'), card = $('card');
  let rnd; const town = buildTown(7);
  try { rnd = new Renderer(canvas, town); } catch (e) { $('fail').hidden = false; canvas.hidden = true; throw e; }
  const sim = new Sim(town, rnd), chalk = new Chalk($('chalk')), sound = new Sound();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RUN = 20; // seconds of open country before the town starts looking for somewhere to sit

  const cam = { eye: [0, 0, 0], look: [0, 0, 0], fwd: [0, 0, 1], fov: .85, ox: 0, oy: 0, focus: [0, 0, 0] };
  const st = { cam, frame: 1, crack: 1, flash: 0, ext: 125, plane: 64 };
  const D = { state: 'hung', count: 0, t: 0, act: 0, plate: 0, frameT: 1, front: null, sky: 0, sunA: null, ptr: [0, 0], ptrOn: false, seen: false, lastHut: 0, next: null, near: false };

  // ---- hanging the picture ----------------------------------------------------------------------
  const layout = { rect: [0, 0, 0, 0], fw: 0 };
  function place() {
    const W = innerWidth, H = innerHeight, fw = Math.min(W, H) * .062; let cx, cy, hw, hh;
    if (W > H * 1.18) {
      const cw = clamp(W * .165, 190, 280), gap = fw * 1.55; hh = H * .372; hw = Math.min((W - cw - gap - fw * 3.4) / 2, hh * 1.62); if (hw < hh * 1.1) hh = hw / 1.1;
      const total = hw * 2 + fw * 2 + gap + cw; cx = (W - total) / 2 + fw + hw; cy = H * .485; card.style.cssText = `width:${cw}px;left:${cx + hw + fw + gap}px;bottom:${H - (cy + hh + fw * .8)}px;font-size:${clamp(cw / 15.5, 13, 17)}px`;
    } else {
      hw = W / 2 - fw * 1.6; const cw = Math.min(W - fw * 2.4, 420); hh = Math.min(hw * 1.18, H * .33); cx = W / 2; cy = hh + fw * 1.75; card.style.cssText = `width:${cw}px;left:${(W - cw) / 2}px;top:${cy + hh + fw * 2.1}px;font-size:${clamp(W / 27, 13, 16)}px`;
    }
    layout.rect = [cx, cy, hw, hh]; layout.fw = fw;
  }
  addEventListener('resize', place); place();

  function label() {
    const n = D.plate < LABELS.length ? D.plate : 6 + (D.plate - 6) % (LABELS.length - 6), L = LABELS[n], now = new Date(), v = { km: (sim.dist / 1000).toFixed(1), click: matchMedia('(pointer: coarse)').matches ? 'tap' : 'click', day: now.toLocaleDateString('en-GB', { weekday: 'long' }), time: now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) }, f = s => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
    card.innerHTML = `<h1>Joos van Loopen</h1><p class="life">${f(L.life)}</p><h2>${f(L.title)}</h2><p class="med">${f(L.medium)}</p><p>${f(L.text)}</p><p class="inv">${f(L.inv)}</p><button type="button">Audio guide: ${sound.off ? 'off' : 'on'}</button>`;
    const b = card.querySelector('button'); b.onpointerdown = e => e.stopPropagation(); b.onkeydown = e => e.stopPropagation(); b.onclick = () => { sound.wake(); toggleSound(); };
    requestAnimationFrame(() => card.classList.add('on'));
  }

  function toggleSound() { sound.mute(); const b = card.querySelector('button'); if (b) b.textContent = `Audio guide: ${sound.off ? 'off' : 'on'}`; }

  // ---- the snap count -----------------------------------------------------------------------------
  function call() {
    sound.wake();
    if (D.state === 'hung') {
      if (sim.t - D.lastHut < .22) return; D.lastHut = sim.t; D.count++;
      if (D.count < 3) { sim.hut(D.count); sound.shout('hut', D.count); chalk.hut(D.count, D.count === 1 ? marks() : null, layout.rect); st.kick = D.count === 1 ? .5 : .8; }
      else hike();
    } else if (D.state === 'run' && D.act > 3.4) { if (sim.jump()) sound.shout('hup'); }
  }
  function hike() {
    D.state = 'run'; D.count = 0; D.act = 0; D.near = false; sim.hike(); sound.shout('hike'); sound.music(true); chalk.hike(layout.rect); card.classList.remove('on'); st.kick = 1.6; st.flash = calm ? 0 : .1; D.front = null; D.hold = cam.eye.slice(); D.side = sim.r.sign(); D.passed = 0; document.body.classList.add('steer');
  }
  // chalk marks need screen positions
  const project = (x, y, z) => { const m = cam.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5, .5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5, w]; };
  const inPic = p => { const [cx, cy, hw, hh] = layout.rect; return p[2] > 1 && Math.abs(p[0] * innerWidth - cx) < hw * .95 && Math.abs(p[1] * innerHeight - cy) < hh * .92; };
  function marks() { return sim.houses.map(h => ({ p: project(h.x, h.y + h.top * .45, h.z), r: h.top * .62 + h.w * .2, h })).filter(o => inPic(o.p)).sort((a, b) => a.p[2] - b.p[2]).filter((o, i, a) => a.slice(0, i).every(q => Math.hypot((q.p[0] - o.p[0]) * 1.8, q.p[1] - o.p[1]) > .11)).slice(0, 11).map(o => ({ x: o.p[0] * innerWidth, y: o.p[1] * innerHeight, r: clamp(o.r / o.p[2] * innerHeight / 2 / cam.th, 16, 90) })); }

  // ---- input ----------------------------------------------------------------------------------------
  addEventListener('pointermove', e => { D.ptr = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; D.ptrOn = true; });
  addEventListener('pointerdown', e => { D.ptr = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; D.ptrOn = true; if (e.button === 0) call(); });
  addEventListener('pointerup', e => { if (e.pointerType === 'touch') D.ptr = [0, 0]; });
  const keys = {};
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); call(); } if (e.key === 'm' || e.key === 'M') toggleSound(); if (e.key.startsWith('Arrow')) { keys[e.key] = true; e.preventDefault(); } });
  addEventListener('keyup', e => { keys[e.key] = false; });
  addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('visibilitychange', () => sound.pause(document.hidden));

  // Where the pointer touches the ground, by walking down the ray.
  function ground() { const [px, py] = D.ptr, d = V.norm(V.mad(V.mad(cam.fwd, cam.right, (px - cam.ox) * cam.th * cam.asp), cam.up, (py - cam.oy) * cam.th)); if (d[1] > -.01) return null; for (let s = 20; s < 260; s += 2) { const p = V.mad(cam.eye, d, s); if (p[1] <= height(p[0], p[2]) + 2) return p; } return null; }

  // ---- cameras ----------------------------------------------------------------------------------------
  function hungView(s) { const b = calm ? 0 : 1, px = D.ptrOn ? D.ptr[0] : 0, py = D.ptrOn ? D.ptr[1] : 0, t = sim.t; const eye = [s.ex + s.r[0] * (px * 2.6 + Math.sin(t * .11) * .8 * b), s.ey + py * 1.1 + Math.sin(t * .17) * .3 * b, s.ez + s.r[1] * (px * 2.6 + Math.sin(t * .11) * .8 * b)]; const L = 105; return { eye, look: [s.ex + s.f[0] * L, s.ey - Math.tan(.142) * L, s.ez + s.f[1] * L] }; }
  // Round the herd once, outside it: high behind while the season spreads, low alongside, then out in front.
  function chaseView() {
    const h = sim.herd, t = D.act - D.passed, psi = .28 + 1.17 * smooth(4, 10, t) + 1.2 * smooth(12.5, 19, t), a = siteAxes(h.th), b = siteAxes(h.th - psi * D.side), ext = Math.hypot(56 * Math.sin(psi), 80 * Math.cos(psi)) + mix(46, 50, Math.sin(psi) ** 2);
    const x = h.x - b.f[0] * ext, z = h.z - b.f[1] * ext, gy = height(h.x, h.z), up = 24 - 19 * smooth(4.5, 9.5, t) + 5 * smooth(14, 19, t), lead = 10 * Math.sin(psi) - 22 * smooth(12.5, 19, t);
    return { eye: [x, Math.max(height(x, z) + mix(7, 3.4, smooth(4.5, 9.5, t)), gy + up), z], look: [h.x + a.f[0] * lead, gy + mix(4, 10, Math.sin(psi)), h.z + a.f[1] * lead] };
  }
  function moveCamera(dt) {
    let v, k; const s = sim.site, h = sim.herd;
    if (D.state === 'hung') { v = hungView(s); k = 3.2; }
    else if (D.state === 'run' && !D.passed) { // stand still, sink to the ground, and let them come over the top
      const f = siteAxes(h.th).f, e = D.hold, gone = (h.x - e[0]) * f[0] + (h.z - e[2]) * f[1]; sim.part = gone > -14 ? cam.eye : null; sim.over = cam.eye; if (gone > 48) { D.passed = D.act; sim.over = null; }
      const sink = smooth(.9, 4.1, D.act) * (1 - smooth(-6, 50, gone) * .82), y = mix(e[1], height(e[0], e[2]) + 1.5, sink), yaw = s.phi + Math.PI * D.side * smooth(-50, 8, gone), pitch = mix(-.142, .1, smooth(1.2, 4.2, D.act)) + .12 * smooth(-60, -36, gone) * smooth(0, -20, gone) - .24 * smooth(0, 40, gone);
      v = { eye: [e[0], y, e[2]], look: [e[0] + Math.sin(yaw) * 60, y + Math.tan(pitch) * 60, e[2] + Math.cos(yaw) * 60] }; k = 4.5;
    } else if (D.state === 'run') { sim.part = cam.eye; v = chaseView(); const u = smooth(0, 5, D.act - D.passed), f = siteAxes(h.th).f, g = h.v * dt * u; k = mix(.35, 1.7, u); cam.eye[0] += f[0] * g; cam.eye[2] += f[1] * g; cam.look[0] += f[0] * g; cam.look[2] += f[1] * g; }
    else { sim.part = cam.eye; v = hungView(s); v.eye[1] += 4 * (1 - smooth(3, 9, D.settleT)); k = mix(.5, 1.7, smooth(0, 8, D.settleT)); }
    if (D.passed || D.state === 'settle') { let roof = -1e3; for (const o of sim.houses) { const d = Math.hypot(o.x - v.eye[0], o.z - v.eye[2]), d2 = Math.hypot(o.x - cam.eye[0], o.z - cam.eye[2]); if (Math.min(d, d2) < o.R + 7) roof = Math.max(roof, o.by + Math.min(o.top, 17) + 3); } D.roof = Math.max(roof, (D.roof ?? -1e3) - dt * 6); if (v.eye[1] < D.roof) { v.eye[1] = D.roof; } }
    const e = 1 - Math.exp(-dt * k), e2 = 1 - Math.exp(-dt * k * (D.state === 'run' ? 1.5 : 1.25)); cam.eye = V.mix(cam.eye, v.eye, e); cam.look = V.mix(cam.look, v.look, e2);
    const gy = height(cam.eye[0], cam.eye[2]) + 3.2; if (cam.eye[1] < gy) cam.eye[1] = gy;
    cam.fwd = V.norm(V.sub(cam.look, cam.eye)); cam.rest = V.len(V.sub(cam.eye, v.eye));
    st.kick = (st.kick || 0) * Math.exp(-dt * 6); const j = calm ? 0 : Math.min(1, sim.shake * .55 + st.kick * .5) * .011, t = sim.t * 37; cam.fwd = V.norm([cam.fwd[0] + Math.sin(t) * j, cam.fwd[1] + Math.sin(t * 1.31 + 2) * j, cam.fwd[2] + Math.sin(t * .83 + 4) * j]);
    const inset = 2 * Math.atan(.344 / clamp(layout.rect[3] * 2 / innerHeight * 1.12, .5, 1)), want = D.state === 'run' && D.passed ? .80 : D.state === 'run' && D.act > 2.6 ? .92 : D.state === 'settle' && !D.near ? .7 : inset; cam.fov = mix(cam.fov, want * (innerHeight > innerWidth ? 1.18 : 1), 1 - Math.exp(-dt * 1.3));
    const fx = D.state === 'hung' ? s.cx + s.f[0] * 14 : D.passed ? h.x + siteAxes(h.th).f[0] * 6 : h.x, fz = D.state === 'hung' ? s.cz + s.f[1] * 14 : D.passed ? h.z + siteAxes(h.th).f[1] * 6 : h.z; const fk = 1 - Math.exp(-dt * 4); cam.focus = V.mix(cam.focus, [fx, height(fx, fz), fz], fk);
  }

  // ---- the year turns ----------------------------------------------------------------------------------
  function turnYear() { const n = (sim.season + 1) % SEASONS.length; D.front = { t: 0, x: sim.herd.x, z: sim.herd.z, r: 0, from: sim.season, to: n }; aimSun(SEASONS[n], sim.herd.th + Math.PI); D.sky = 0; sound.season(n); }
  function stepYear(dt) {
    const f = D.front; if (!f) return; f.t += dt; const u = f.t / 8.5; f.r = 6 * f.t + 1500 * Math.pow(clamp(u, 0, 1), 3.4); D.sky = smooth(.12, .95, u); if (f.t > 1.4 && sim.season !== f.to) sim.season = f.to; if (u >= 1) { D.front = null; D.sky = 0; }
  }

  function step(dt) {
    D.t += dt; D.act += dt; chalk.t = sim.t;
    if (D.state === 'run') {
      if (D.passed) { // they run towards the pointer, whichever side we are watching from
        let px = D.ptrOn ? D.ptr[0] : 0, py = 0; if (keys.ArrowLeft) px = -.9; if (keys.ArrowRight) px = .9; px = Math.sign(px) * Math.max(0, Math.abs(px) - .06); const side = siteAxes(sim.herd.th).r, dot = cam.right[0] * side[0] + cam.right[2] * side[1], along = cam.fwd[0] * side[0] + cam.fwd[2] * side[1]; py = D.ptrOn ? clamp(D.ptr[1] * 1.3, -1, 1) : 0;
        D.turn = mix(D.turn || 0, px * dot + py * along * Math.abs(along) * .8, 1 - Math.exp(-dt * 2.4)); sim.herd.th -= D.turn * .5 * dt;
      }
      sim.herd.vT = 16.5; if (D.passed && !D.turned) { D.turned = true; turnYear(); if (!D.seen) { D.seen = true; chalk.hint(matchMedia('(pointer: coarse)').matches ? ['TOUCH TO STEER', 'TAP TO JUMP'] : ['POINT TO STEER', 'CLICK TO JUMP']); } }
      if (D.passed && D.act - D.passed > RUN) { const h = sim.herd, f = siteAxes(h.th).f; sim.nextSeason = sim.season; const s = sim.findSite(h.x + f[0] * 118, h.z + f[1] * 118, h.th + Math.PI, 55, .35, 260); sim.settle(s); D.state = 'settle'; D.roof = -1e3; D.settleT = 0; D.turned = false; sound.music(false); document.body.classList.remove('steer'); }
    } else if (D.state === 'settle') {
      D.settleT += dt; if (!D.near && (sim.mode === 'sit' || D.settleT > 14 || (D.settleT > 9 && sim.houses.filter(h => h.arrived).length > sim.houses.length - 4)) && cam.rest < 6) { D.near = true; D.nearT = 0; } if (D.near) D.nearT += dt; if (D.near && D.nearT > 1.6) { D.state = 'hung'; D.count = 0; D.plate++; sim.old = null; sim.perchCrows(); label(); sound.hang(); }
    } else if (D.count && sim.t - D.lastHut > 9) { D.count = 0; for (const h of sim.houses) h.crouch = false; chalk.wipe(); }
    if (D.state === 'hung' && D.ptrOn && !D.count && !calm) { const g = ground(); if (g && inPic([D.ptr[0] * .5 + .5, .5 - D.ptr[1] * .5, 9])) sim.poke(g[0], g[2]); else sim.poked = null; }
    // the frame opens once they are through it, and closes round whatever they have become
    const want = D.state === 'hung' || (D.state === 'settle' && D.near) ? 1 : D.state === 'run' && D.act < 3.4 ? 1 : 0; D.frameV = clamp((want - D.frameT) / dt, -1 / 1.7, 1 / 1.9); D.frameT = clamp(D.frameT + D.frameV * dt, 0, 1);
    st.crack = mix(st.crack, D.state === 'hung' && !D.count ? 1 : D.state === 'run' || D.state === 'settle' ? 0 : .6, 1 - Math.exp(-dt * (D.state === 'run' ? 5 : .9))); st.flash *= Math.exp(-dt * 7);
    st.plane = D.state === 'run' ? 64 + 36 * smooth(.4, 2.2, D.act) : 64; // how near a thing must be to count as out of the picture
    stepYear(dt); sim.step(dt); moveCamera(dt); sound.frame(sim, cam, D, dt); sim.events.length = 0;
  }

  const comet = () => { const want = (D.state === 'run' ? sim.herd.th + Math.PI : sim.site.phi) - .3; D.cometA ??= want; D.cometA += angDiff(want, D.cometA) * .012; return V.norm([Math.sin(D.cometA), .095, Math.cos(D.cometA)]); };
  const seas = new Float32Array(132), wind = [0, 0, 0, 0], sun = [0, 1, 0], fV = new Float32Array(8), fC = new Float32Array(8), fD = new Float32Array(8);
  function render() {
    const a = SEASONS[D.front ? D.front.from : sim.season], b = SEASONS[D.front ? D.front.to : sim.season], m = D.front ? D.sky : 0; seas.set(a.pack, 0); seas.set(b.pack, 66);
    const sd = V.norm(V.mix(a.dir, b.dir, m)); if (sd[1] < .16) sd[1] = .16; const gale = mix(Math.hypot(...a.fall.v) > 20 ? 1 : 0, Math.hypot(...b.fall.v) > 20 ? 1 : 0, m); wind[0] = mix(a.fall.v[0], b.fall.v[0], m) * .12 + .15 * Math.sin(sim.t * .7) + gale * .8 * Math.sin(sim.t * 1.9); wind[1] = mix(a.fall.v[2], b.fall.v[2], m) * .12; sim.wind = [wind[0], wind[1]];
    [a, b].forEach((s, i) => { fV.set([...s.fall.v, s.fall.n], i * 4); fC.set([...hex(s.fall.col), 1], i * 4); fD.set([s.fall.size, s.fall.len, 0, 0], i * 4); });
    rnd.resize(); const W = canvas.width, H = canvas.height, k = W / innerWidth, e = D.frameT, u = 1 - e, o = u * u * (3 - 2 * u), [cx, cy, hw, hh] = layout.rect, fw = layout.fw * (1 + o * 1.6);
    const X = mix(cx, innerWidth / 2, o), Y = mix(cy, innerHeight / 2, o), HW = mix(hw, innerWidth / 2 + fw * 2.2, o), HH = mix(hh, innerHeight / 2 + fw * 2.2, o); cam.ox = (X / innerWidth - .5) * 2; cam.oy = -(Y / innerHeight - .5) * 2;
    rnd.matrices(cam); sim.eye = cam.eye; sim.gatherTrees(cam); sim.write(cam);
    Object.assign(st, { sun: sd, shadowExt: st.ext, focus: cam.focus, time: sim.t, seasons: seas, front: D.front ? [D.front.x, D.front.z, D.front.r, m] : [0, 0, -1e5, 0], wind, comet: comet(), cometOn: 1, fallV: fV, fallC: fC, fallD: fD, nFall: 2200, frame: e, rect: [X * k, H - Y * k, HW * k, HH * k], frameW: fw * k, night: mix(a.night, b.night, m),
      nDyn: sim.nDyn, nBlobs: sim.nBlobs, nPrints: sim.nPrints, printsDirty: sim.printsDirty, nTrees: sim.nTrees, nNear: sim.nNear }); sim.printsDirty = false;
    rnd.draw(st); chalk.draw(sim.t, st.frame);
  }

  // Trade antialiasing, then resolution, for smoothness when the machine asks for it.
  const pace = { n: 0, slow: 0, ms: 0, wait: 4000 };
  function adapt(ms) {
    if (ms > 1500 || (pace.wait -= ms) > 0) return; pace.n++; pace.ms += ms; if (ms > 19.5) pace.slow++; if (pace.n < 60 && !(pace.ms > 2500 && pace.n > 7)) return;
    const bad = pace.slow / pace.n; pace.n = pace.slow = pace.ms = 0; if (bad < .4) return; pace.wait = 700; if (rnd.samples > 2) rnd.samples = 2; else rnd.scale = Math.max(.55, rnd.scale * .88);
  }

  // ---- opening night -------------------------------------------------------------------------------------
  sim.compose(sim.findSite(0, 0, 0, 900, 3.14, 700), true); aimSun(SEASONS[sim.season], sim.site.phi); sim.settleNow(); sim.perchCrows(); for (const h of sim.houses) h.lamp = h.lampT = SEASONS[sim.season].lamps; { const v = hungView(sim.site); cam.eye = v.eye; cam.look = v.look; cam.focus = [sim.site.cx, sim.site.gy, sim.site.cz]; }
  for (let i = 0; i < 400; i++) { sim.step(1 / 60); } sim.events.length = 0; moveCamera(.01); label();
  let last = 0;
  function loop(now) { const ms = last ? now - last : 16; last = now; step(clamp(ms / 1000, .001, 1 / 20)); render(); adapt(ms); requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
})();
