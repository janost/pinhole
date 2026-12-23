// The running order: the clock, the visitor's hand, the captions.
(async () => {
  const $ = id => document.getElementById(id), sayEl = $('say'), hintEl = $('hint');
  if (!gl || !FLOAT_OK) { document.body.className = 'closed'; return; }
  const hasKeys = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  await Promise.all(['40px Script', '700 40px Lido'].map(f => document.fonts.load(f, 'Come in, NOBODY 0'))).catch(() => { });
  if (matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600) Object.assign(World.Q, { nx: 256, floor: 1024 }); // a phone will not show the difference
  await World.init(() => new Promise(r => setTimeout(r)));

  // ---- size ----
  let scale = 1, cssW = 1, cssH = 1, slow = 0, quick = 0;
  function fit() {
    cssW = innerWidth; cssH = innerHeight; const d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.5e6 / (cssW * cssH)));
    const w = Math.max(2, Math.round(cssW * d)), h = Math.max(2, Math.round(cssH * d)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    World.resize(Math.max(2, Math.round(w * scale)), Math.max(2, Math.round(h * scale)));
  }
  addEventListener('resize', () => { fit(); written = ''; });

  // ---- words in light ----
  let written = '', typed = '', typedAt = -1e9, typing = 0;
  const upright = () => cssW < cssH;
  function wrap(t, n) { const o = ['']; for (const w of t.split(' ')) { const l = o[o.length - 1]; if (l && (l + ' ' + w).length > n) o.push(w); else o[o.length - 1] = l ? l + ' ' + w : w; } return o; }
  function write(b) {
    let lines, up = upright(); const flat = b > Story.at('night');
    if (typing > .01 && typed) lines = wrap(typed, up ? 9 : 15); else if (flat) { lines = ['Goodnight']; up = false; } else lines = up ? ['Come in,', 'the', 'water’s', 'lovely'] : ['Come in,', 'the water’s lovely'];
    if (flat && typing > .01) up = false;
    const key = lines.join('|') + up; if (key === written) return; written = key; Cast.write(lines, 'Script', up ? 200 : 210, up, Show.mid);
  }

  // ---- the tannoy ----
  let s = 0, lineAt = 0, lineEnds = 0, lastLine = -99, extras = [], said = new Set();
  function announce(text) {
    const [lead, len] = Sound.say(text, s - lastLine > 7), words = text.split(' '); lastLine = s; lineEnds = s + lead + len + 1.7;
    sayEl.replaceChildren(...words.map((w, i) => { const e = document.createElement('span'); e.textContent = w + ' '; e.style.animationDelay = `${(lead + len * i / words.length).toFixed(2)}s`; return e; })); sayEl.className = 'on'; sayEl.style.transitionDelay = `${Math.max(0, lead - .06)}s`;
  }
  /** Something the visitor did is worth remarking on, once, when there is a gap. */
  const remark = (id, text) => { if (!said.has(id)) { said.add(id); extras.push([text, s]); } };
  function captions(b) {
    if (lineEnds && s > lineEnds) { sayEl.className = ''; sayEl.style.transitionDelay = '0s'; lineEnds = 0; }
    while (lineAt < Story.LINES.length && b >= Story.LINES[lineAt][0]) { if (b - Story.LINES[lineAt][0] < 1.2) announce(Story.LINES[lineAt][1]); lineAt++; }
    if (extras.length && !lineEnds) { const next = Story.LINES[lineAt], room = next ? (next[0] - b) * BAR : 99; if (room > 5.2 && s - lastLine > 1.5) { const [t, at] = extras.shift(); if (s - at < 14) announce(t); } }
  }
  function jump(bar) {
    s = bar * BAR; Story.reset(); Sound.seek(s); lineAt = Story.LINES.findIndex(l => l[0] >= bar - .01); if (lineAt < 0) lineAt = Story.LINES.length; extras = []; sayEl.className = ''; sayEl.style.transitionDelay = '0s'; lineEnds = 0; lastLine = -99; cut = 1; typed = ''; typing = 0;
  }

  // ---- the hand ----
  const hand = { px: .5, py: .5, down: false, since: 0, dive: false, age: 99, at: null, last: null, used: 0 }, view = { eye: [0, 1, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], tan: .5 };
  const ray = (px, py) => V.norm(V.add(V.add(view.z.map(v => -v), view.x, (px * 2 - 1) * view.tan * cssW / cssH), view.y, (1 - py * 2) * view.tan));
  /** Where on the water a point of the screen is. The sky counts, on the night it is lit by the pool. */
  function onWater(px, py) {
    const d = ray(px, py), e = view.eye; let x, z, sky = false;
    if (e[1] < 0) { if (d[1] < .02) return null; const t = -e[1] / d[1]; x = e[0] + d[0] * t; z = e[2] + d[2] * t; }
    else if (d[1] < -.01) { const t = -e[1] / d[1]; x = e[0] + d[0] * t; z = e[2] + d[2] * t; }
    else if (state.beam > .5 && d[1] > .05) { const t = (150 - e[1]) / d[1]; x = ((e[0] + d[0] * t - 18) / 15.5) + CX; z = CZ - (e[2] + d[2] * t + 205) / 27; sky = true; }
    else return null;
    return x > 0 && x < POOL.L && z > 0 && z < POOL.W ? [x, z, sky] : null;
  }
  const state = { stars: 1, clouds: 1, windows: 0, lamp: 0, beam: 0, bathers: 0, hour: 12, t: 0 }; let before = 0, stuck = 0, lastHeard = null, shock = 0, dive = 0, yaw = 0, pitch = 0, plunge = 0, wasUnder = false, cut = 0;
  function move(e, first) {
    hand.px = e.clientX / cssW; hand.py = e.clientY / cssH; const p = onWater(hand.px, hand.py); if (!p) { hand.last = null; return; }
    const lean = World.day(state.hour).uLean, k = p[2] ? 0 : 1; hand.at = [clamp(p[0] - lean[0] * k, .4, POOL.L - .4), clamp(p[1] - lean[1] * k, .4, POOL.W - .4)]; hand.age = 0;
    if (hand.last && !first) { const l = Math.hypot(p[0] - hand.last[0], p[1] - hand.last[1]); if (l < .16) return; const n = Math.min(7, Math.ceil(l / .22)); for (let i = 1; i <= n; i++) World.water.touch(mix(hand.last[0], p[0], i / n), mix(hand.last[1], p[1], i / n), p[2] ? .3 : .15, -Math.min(.034, .012 + l * .03) * (p[2] ? 1.6 : 1)); if ((hand.trail = (hand.trail || 0) + l) > 1.1) { hand.trail = 0; Sound.drip(s, p[0] / POOL.L, .8); } if (++hand.used > 6) { remark('in', 'Ah. Somebody is in.'); } }
    hand.last = p;
  }
  canvas.addEventListener('pointerdown', e => { if (e.button) return; try { canvas.setPointerCapture(e.pointerId); } catch { } Sound.wake(s); hand.down = true; hand.since = performance.now(); hand.x0 = e.clientX; hand.y0 = e.clientY; hand.far = false; move(e, true); });
  canvas.addEventListener('pointermove', e => { if (hand.down && Math.hypot(e.clientX - hand.x0, e.clientY - hand.y0) > 14) hand.far = true; move(e); });
  const lift = e => {
    if (!hand.down) return; hand.down = false;
    if (hand.dive) { hand.dive = false; return; }
    if (e.type === 'pointerup' && !hand.far) { const p = onWater(hand.px, hand.py); if (p) { if (p[2]) { World.water.touch(p[0], p[1], .5, -.16); Sound.drip(s, p[0] / POOL.L, 2); } else { Story.bomb(p[0], p[1], view.eye[1] < 0 ? .5 : 1); shock = 1; for (const w of [Story.nobody, ...Story.crowd]) { const d = Math.hypot(w.x - p[0], w.z - p[1]); if (d < 3) { w.pushed = -1.6 * (1 - d / 3); w.tuck = Math.max(w.tuck, .7 * (1 - d / 3)); } } remark('splash', 'Somebody splashed nobody.'); } done.splash = true; } }
    if (e.pointerType !== 'mouse') hand.last = null;
  };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('contextmenu', e => e.preventDefault());
  const done = { splash: false, dive: false };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter') && !(typed && performance.now() - typedAt < 5200)) return;
    if (e.key === 'ArrowRight') return later(); if (e.key === 'ArrowLeft') return earlier();
    if (e.key === 'Escape') { typedAt = -1e9; return; }
    const now = performance.now(); if (now - typedAt > 6000 && e.key.length === 1) typed = '';
    if (e.key === 'Backspace') typed = typed.slice(0, -1); else if (e.key.length === 1 && typed.length < 44 && !(e.key === ' ' && !typed)) typed += e.key; else return;
    e.preventDefault(); typedAt = now; Sound.wake(s); World.water.touch(Math.random() * POOL.L, Math.random() * POOL.W, .2, -.03); Sound.drip(s, Math.random(), 1); remark('type', 'Somebody would like to make an announcement.');
  });
  function earlier() { const b = s / BAR, a = Story.act(b); jump(b - a.start > 2 || !a.start ? a.start : Story.act(a.start - 1).start); }
  function later() { const b = s / BAR, i = Story.ACTS.findIndex(a => a.start > b + .5); jump(i < 0 ? 0 : Story.ACTS[i].start); Sound.wake(s); }
  document.querySelector('nav').addEventListener('click', e => { if (e.detail) e.target.blur(); }); // so that typing afterwards does not press it again
  $('later').onclick = later;
  $('sound').onclick = () => { if (!Sound.running) Sound.wake(s); else Sound.mute(Sound.wanted); label(); }; const label = () => { $('sound').textContent = Sound.running && Sound.wanted ? 'Sound off' : 'Sound on'; $('sound').setAttribute('aria-pressed', String(Sound.running && Sound.wanted)); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { hand.down = hand.dive = false; Sound.sleep(); } else if (Sound.time() === null && slept) { Sound.wake(s); } slept = Sound.running || slept; }); let slept = false;
  canvas.addEventListener('webglcontextlost', () => setTimeout(() => location.reload(), 600));

  // ---- a frame ----
  function step(dt) {
    // the band keeps the time, unless its clock has stuck
    const heard = Sound.time(); stuck = heard === lastHeard ? stuck + dt : 0; lastHeard = heard;
    if (heard !== null && stuck < .3) { slept = true; if (heard < s - .4) Sound.seek(s); else s = Math.max(s, heard); } else s += dt;
    if (s >= Story.bars * BAR) { jump(0); cut = 0; said.clear(); }
    for (const at of Story.SWITCH) if (before < at && s / BAR >= at && s / BAR - at < 1) Sound.clunk(); before = s / BAR;
    const b = s / BAR, asp = cssW / cssH, w = Story.weather(b), day = World.day(w.hour); Object.assign(state, w); state.t = s; hand.age += dt; shock = Math.max(0, shock - dt * .8);
    Show.centre(day.uLean); World.moveDrops(dt);

    const spelling = performance.now() - typedAt < 5200 && typed ? 1 : 0; typing += clamp(spelling - typing, -dt * 1.1, dt * 1.6); if (typing <= 0 && !spelling) typed = '';
    Cast.dim = 1 - smooth(0, .7, typing); Cast.clear();
    const o = Story.people(b, dt, hand.at && hand.age < 6 ? hand : null); Story.kicks(b); write(b); if (typing > 0) o.uWord = Math.max(typed && written ? smooth(.2, 1, typing) : 0, typing > .3 ? 0 : o.uWord);
    const mu = Cast.paint({ ...o, uBase: w.base, uLocal: w.local });
    World.water.step(mu, { dt, time: s, wind: w.wind, calm: mix(.22, 1, shock), rounds: World.Q.rounds }); World.water.light();

    // camera: the shot, or the ceiling if the visitor is typing, or under water if they hold on
    if (hand.down && !hand.far && !hand.dive && performance.now() - hand.since > 320 && (onWater(hand.px, hand.py) || dive > 0)) { hand.dive = true; hand.deep = performance.now(); hand.spot = hand.at || [CX, CZ]; done.dive = true; remark('dive', 'Somebody has gone under. Nobody is worried.'); }
    if (hand.dive && performance.now() - hand.deep > 13000) remark('long', 'Nobody can hold their breath that long.');
    const down = hand.dive || w.dive && !calm && !spelling ? 1 : 0; dive = clamp(dive + (down ? dt / 1.5 : -dt / 1.25));
    let c = Story.camera(b, asp); if (typing > 0) c = Story.blendCam(c, Story.over(asp), smooth(0, 1, typing));
    const [ax, , az] = Quat.axes(c.q), sway = calm ? 0 : 1; yaw += ((hand.px - .5) * (dive > .5 ? -1.5 : -.05) * sway - yaw) * Math.min(1, dt * 3); pitch += ((hand.py - .5) * (dive > .5 ? -.9 : -.03) * sway - pitch) * Math.min(1, dt * 3);
    if (dive > 0) {
      const auto = !hand.dive && w.dive, u = smooth(0, 1, dive), k = (b - Story.at('gala') - 17) / 16; let eye, face;
      if (auto || !hand.spot) { const a = Math.PI + .5 - k * 1.9; eye = [CX + Math.cos(a) * 6.6, -1.62 + .25 * Math.sin(k * 6), clamp(CZ + Math.sin(a) * 3.9, .7, 9.3)]; face = V.norm([CX + .4 - eye[0], .24 + .1 * Math.sin(k * 5), CZ - eye[2]]); hand.spot = null; }
      else { const f = Math.abs(az[1]) > .8 ? V.sub([CX, 0, CZ], [hand.spot[0], 0, hand.spot[1]]) : [-az[0], 0, -az[2]], l = Math.hypot(f[0], f[2]); const n = l > .8 ? [f[0] / l, 0, f[2] / l] : [1, 0, 0]; eye = [clamp(hand.spot[0] - n[0] * 3, .8, POOL.L - .8), -1.45 + .1 * Math.sin(s * .7), clamp(hand.spot[1] - n[2] * 3, .8, POOL.W - .8)]; face = V.norm([n[0], .06, n[2]]); }
      const z = face.map(v => -v), x = V.norm(V.cross([0, 1, 0], z)), deep = { eye, q: Quat.from(x, V.cross(z, x), z), tan: asp < 1 ? 1.05 : .74 };
      const m = Story.blendCam(c, deep, u); m.eye[1] = mix(c.eye[1], eye[1], Math.pow(u, .8)); m.eye[0] = mix(c.eye[0], eye[0], smooth(0, .75, u)); m.eye[2] = mix(c.eye[2], eye[2], smooth(0, .75, u)); c = m;
    } else if (!hand.dive) hand.spot = null;
    let q = Quat.mul(Quat.axis([0, 1, 0], dive > 0 ? yaw * smooth(.4, 1, dive) : 0), c.q); q = Quat.mul(q, Quat.axis([1, 0, 0], pitch * (dive > 0 ? smooth(.4, 1, dive) : 1))); if (dive <= 0) q = Quat.mul(q, Quat.axis([0, 1, 0], yaw));
    const [x, y, z] = Quat.axes(q); Object.assign(view, { eye: c.eye, x, y, z, tan: c.tan });
    const under = c.eye[1] < 0; if (under !== wasUnder) { wasUnder = under; plunge = calm ? .3 : 1; Sound.bubbles(); if (under) World.water.touch(clamp(c.eye[0], .3, 19.7), clamp(c.eye[2], .3, 9.7), .5, -.12); } plunge = Math.max(0, plunge - dt * 1.7);
    state.nearDive = dive > .02; state.plunge = plunge; cut = Math.max(0, cut - dt * 1.8); state.fade = Math.max(w.fade, cut); state.bathers = hand.age < 5 && hand.used > 6 || hand.dive ? 1 : 0;
    World.frame(view, state, dt); Sound.tick(s, under, w.hour); captions(b);
    const tip = typing || b < 1.6 ? 0 : !(done.splash && done.dive) && b < Story.at('lengths') + 12 ? 1 : !said.has('type') && b < Story.at('crowd') + 6 && hasKeys ? 2 : 0;
    if (tip) hintEl.textContent = tip === 1 ? 'Touch the water. Hold to go under.' : 'Type, and the light will spell it.'; hintEl.className = tip ? 'on' : '';
  }
  let last = 0;
  function loop(ms) {
    requestAnimationFrame(loop); const gap = ms - last; last = ms; if (gap <= 0) return;
    // give up resolution before giving up frames
    if (gap < 200) { slow = mix(slow, gap > 21 ? 1 : 0, .03); if (slow > .55 && scale > .5) { scale = Math.max(.5, scale * .85); if (scale < .53) scale = .5; slow = 0; quick = 0; fit(); } else if (slow > .8 && scale <= .5) { World.lighten(); slow = 0; } else if (slow < .02 && scale < 1 && ++quick > 900) { quick = 0; scale = Math.min(1, scale * 1.12); fit(); } }
    step(Math.min(gap / 1000, .05)); label();
  }
  fit(); document.body.className = 'open';
  window.lido = { step, jump, fit, get s() { return s; }, get scale() { return scale; }, hand, view, state };
  requestAnimationFrame(loop);
})();
