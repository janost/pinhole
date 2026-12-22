'use strict';
const $ = id => document.getElementById(id), body = document.body;

// ---- brands ------------------------------------------------------------------
const BRANDS = [
  ['Rocking C', 'M16 6.500a5.500 5.500 0 1 0 0 7M3 18q9 5 18 0'], ['Bar Cumulus', 'M5 14.500a3.800 3.800 0 0 1 2.500-6.500 5 5 0 0 1 9.300-.5 3.700 3.700 0 0 1 2.400 7zM3 20h18'], ['Flying N', 'M8 20V9l8 11V9M8 9C6.500 4 3.500 4 1.500 6.500M16 9c1.500-5 4.500-5 6.500-2.500'],
  ['Lazy Drop', 'M2.500 12c6-1 8-6 13-6a6 6 0 0 1 0 12c-5 0-7-5-13-6z'], ['Running W', 'M2 7c2.500 0 2 10 5 10s2-9 5-9 2 9 5 9 2.500-10 5-10'], ['Broken Arrow', 'M2 12h6l2-5 4 10 2-5h5M17.500 8l4 4-4 4'],
  ['Box Nine', 'M3 3h18v18H3zM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0c0 4-1.500 6-4.500 7'], ['Tumbling Seven', 'M4 9l13-4-4 15M2 20h5'], ['The Ladder', 'M7 3v18M17 3v18M7 7.500h10M7 12h10M7 16.500h10']];
const MAVERICK = ['Maverick', 'M12 4a8 8 0 0 1 5.700 2.300M20 12a8 8 0 0 1-2.300 5.700M12 20a8 8 0 0 1-5.700-2.300M4 12a8 8 0 0 1 2.300-5.700'];
const marks = BRANDS.map((b, i) => { const e = document.createElement('button'); e.type = 'button'; const s = `<svg viewBox="0 0 24 24"><path d="${b[1]}"/></svg>`; e.innerHTML = s + s; e.addEventListener('click', () => { const c = Herd.cows[i]; start(); if (!c.gone) rope(c); }); $('brands').append(e); return { e, p: [...e.querySelectorAll('path')], f: e.lastChild, name: b[0] }; });
function ledger() {
  Herd.cows.forEach((c, i) => { const m = marks[i], mav = c.age < 90 && c.full < .69 && c.born, b = mav ? MAVERICK : BRANDS[i]; if (m.name !== b[0] || !m.set) { m.name = b[0]; m.set = 1; m.p.forEach(p => p.setAttribute('d', b[1])); } m.f.style.clipPath = `inset(${(100 - c.water * 100).toFixed(0)}% 0 0 0)`; m.e.className = c.gone ? 'gone' : ''; m.e.dataset.t = c.gone ? `${b[0]}, evaporated` : `${b[0]}, ${c.kind}, ${c.water < .06 ? 'nearly out of rain' : Math.round(c.water * 100) + '% rain'}`; m.e.setAttribute('aria-label', m.e.dataset.t); });
  // a full cloud of this size carries about forty tonnes; a ten-gallon hat holds three quarts
  const n = Math.round(Herd.rained * 38000); $('hats').textContent = n ? `${n.toLocaleString('en-US')} hat${n === 1 ? '' : 's'} of rain` : 'no rain yet';
}

// ---- asides --------------------------------------------------------------------
let sayT = 0; const said = {};
function say(key, text, once = true) { if (once && said[key]) return; if (sayT > 0) return; said[key] = 1; $('say').textContent = text; $('say').classList.add('on'); sayT = 7; }
App.onTown = () => { if (App.sound) App.sound.town(); const n = App.townN = (App.townN || 0) + 1; say('town', n === 1 ? 'It is raining in Three Quarts, pop. 41, for the first time since they put up the sign.' : n === 2 ? 'Raining in Three Quarts again. The barber has gone out to look at it.' : 'Raining in Three Quarts. They have stopped going out to look.', n > 3); };
App.onEvent = e => { if (e.type === 'gone') say('gone', `${marks[e.cow.i].name} has evaporated.`, false); if (e.type === 'born') { e.cow.born = true; say('born', 'A new one has got up out of the lake. Nobody has told it about legs yet.'); } };

// ---- input ---------------------------------------------------------------------
const ptr = { x: 0, y: 0, on: false }, touches = new Map(); let drag = null, over = null, hurry = false;
const ndc = (x, y) => [x / innerWidth * 2 - 1, 1 - y / innerHeight * 2];
// The nearest animal whose body is under the pointer, or failing that the closest miss.
const p0 = c => [c.x - Cam.eye[0], c.z - Cam.eye[2]];
function cowAt(x, y, reach = 1) { let b = null, bd = 1e9; const [nx, ny] = ndc(x, y), a = innerWidth / innerHeight; for (const c of Herd.alive()) { if (c.pres < .6) continue; const p = Cam.project([c.x, c.y + .7 * c.scale, c.z]); if (p[2] < .1) continue; const r = c.scale / p[2] / Cam.tan[1], across = .45 + .4 * Math.abs(Math.sin(c.yaw - Math.atan2(p0(c)[1], p0(c)[0]))), d = Math.hypot((p[0] - nx) * a / across, (p[1] - ny) / .55) / r; if (d > reach * 1.6) continue; const q = d < 1 ? p[2] : 100 + d; if (q < bd) { bd = q; b = c; } } return b; }
function rope(c) { if (Drover.throwAt(c)) { App.nextRope = 24; App.roped = 1; } }
function wake() { App.idle = 0; body.classList.remove('idle'); }
function start() {
  if (!App.begun) { App.begun = true; body.classList.add('begun'); }
  if (!App.sound && !App.mute) { try { const ctx = new (window.AudioContext || window.webkitAudioContext)(); App.sound = new Sound(ctx); ctx.resume(); } catch (e) { App.mute = true; } }
}
canvas.addEventListener('pointerdown', e => { if (!App.running) return; canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true; body.classList.toggle('fine', e.pointerType === 'mouse'); drag = { x: e.clientX, y: e.clientY, moved: 0, type: e.pointerType, pinch: 0, two: touches.size > 1 }; wake(); });
canvas.addEventListener('pointermove', e => {
  if (!App.running) return; const was = touches.get(e.pointerId); if (e.pointerType === 'mouse') body.classList.add('fine');
  if (was && drag) {
    const dx = e.clientX - was[0], dy = e.clientY - was[1]; drag.moved += Math.hypot(dx, dy); touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size > 1) { drag.two = true; const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (drag.pinch) Cam.tdist = clamp(Cam.tdist * drag.pinch / d, 1.5, 11); drag.pinch = d; orbit(dx * .5, dy * .5); }
    else if (drag.type === 'mouse' && drag.moved > 6) orbit(dx, dy); else if (drag.type !== 'mouse') { ptr.x = e.clientX; ptr.y = e.clientY; }
  } else { ptr.x = e.clientX; ptr.y = e.clientY; }
  ptr.on = true; if (Math.hypot(e.movementX || 0, e.movementY || 0) > 0 || was) wake();
});
const orbit = (dx, dy) => { Cam.held = 25; Cam.tyaw += dx * .0042; Cam.tpitch = clamp(Cam.tpitch + dy * .0028, .012, 1.15); };
const release = e => { const d = drag; touches.delete(e.pointerId); if (!d || touches.size) return; drag = null; if (d.moved < 8 && !d.two && e.type === 'pointerup') { const first = !App.begun; start(); const c = cowAt(e.clientX, e.clientY, 1.5); if (c) rope(c); else if (!first) Drover.hopHat(.5); } };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', e => { e.preventDefault(); if (!App.running) return; Cam.held = 25; Cam.tdist = clamp(Cam.tdist * Math.exp(clamp(e.deltaY, -120, 120) * .0016), 1.5, 11); wake(); }, { passive: false });
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); if (k === 't') { hurry = true; wake(); } else if (k === 'm') sound(); else if (k === 'h') words(); else if (k === 'f') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); } else if (k >= '1' && k <= '9') { start(); const c = Herd.cows[+k - 1]; if (c && !c.gone) rope(c); } });
addEventListener('keyup', e => { if (e.key.toLowerCase() === 't') hurry = false; }); addEventListener('blur', () => { hurry = false; });
function sound() { App.mute = !App.mute; if (!App.sound && !App.mute) start(); if (App.sound) App.sound.out.gain.setTargetAtTime(App.mute ? 0 : .72, App.sound.ctx.currentTime, .15); $('bSound').setAttribute('aria-pressed', String(!App.mute)); }
function words() { const q = body.classList.toggle('quiet'); $('bWords').setAttribute('aria-pressed', String(!q)); }
$('bSound').addEventListener('click', () => { if (!App.sound && !App.mute) start(); else sound(); wake(); }); $('bWords').addEventListener('click', words);
document.addEventListener('visibilitychange', () => { if (App.sound) document.hidden ? App.sound.ctx.suspend() : App.sound.ctx.resume(); last = 0; });

// ---- clock -----------------------------------------------------------------------
let last = 0, acc = 0, cnt = 0, slow = 0, hold = 8000, patience = 8000, shotT = 30, uiT = 0, ang = 0; const LEVELS = [1, .86, .74, .64, .54, .45]; let lvl = 1;
function quality(ms) {
  // settle on the finest picture this machine can keep at 60 a second; after each step down, wait longer before trying finer again
  acc += ms; cnt++; if (cnt < 45 && acc < 1400) return; const m = acc / cnt; hold -= acc; acc = cnt = 0;
  if (m > 19.5) { if (++slow >= 2 || m > 45) { slow = 0; lvl = Math.min(LEVELS.length - 1, lvl + (m > 40 ? 2 : 1)); patience = Math.min(patience * 2, 240000); hold = patience; } }
  else { slow = 0; if (m < 17.6 && hold < 0 && lvl > 0) { lvl--; hold = patience; } }
  App.scale = LEVELS[lvl];
}
function direct(dt) {
  // a new vantage every so often, picked by where the light is
  if (!App.auto || Cam.held > 0) { shotT = 12; return; } shotT -= dt; if (shotT > 0) return; shotT = rnd(26, 40); const s = Math.atan2(L.dir[2], L.dir[0]), pick = [2.55, -2.55, 2.0, -2.1, .8, -.8, 3.0][Math.random() * 7 | 0]; let y = s + pick; y = Cam.tyaw + wrapPi(y - Cam.tyaw); const lim = 1.5; Cam.tyaw += clamp(y - Cam.tyaw, -lim, lim); Cam.tdist = rnd(3.4, 6.4); Cam.tpitch = Math.random() < .72 ? rnd(.02, .10) : rnd(.22, .5); Cam.lazy = 1;
}
function frame(now) {
  requestAnimationFrame(frame); if (!last) { last = now; return; } const ms = now - last; last = now; if (ms > 900) return; quality(ms); const dt = Math.min(ms / 1000, .08);
  if (App.idle < 14 && ptr.on && !App.auto) { const [nx, ny] = ndc(ptr.x, ptr.y), p = Cam.pick(nx, ny); const r = Math.hypot(p[0] - .2, p[1] - .4), k = r > 7.5 ? 7.5 / r : 1; Drover.tx = .2 + (p[0] - .2) * k; Drover.tz = .4 + (p[1] - .4) * k; }
  if (hurry) App.day = (App.day + dt * 11 / DAY) % 1; direct(dt); if (App.idle < .1) Cam.lazy = 0; App.tick(dt); if (App.sound && !App.mute) App.sound.update(dt);
  uiT -= dt; if (uiT < 0) { uiT = .25; ledger(); over = ptr.on ? cowAt(ptr.x, ptr.y) : null; $('ring').classList.toggle('over', !!over); body.classList.toggle('idle', App.idle > 14); if (!App.begun && App.t > 26) body.classList.add('begun'); if (App.roped && Drover.lasso.st === 3) say('rope', 'Rain, as requested.'); if (L.night > .9 && App.begun) say('night', 'Cattle sleep standing up. So does weather.'); }
  if (sayT > 0) { sayT -= dt; if (sayT <= 1.2) $('say').classList.remove('on'); }
  ang += dt * (over ? 9 : 2.4); $('ring').style.transform = `translate(${ptr.x}px,${ptr.y}px) rotate(${Math.sin(ang) * 14}deg)`;
}
function titleSVG() {
  const r = ropeText('nine head in the clouds'), st = (d, m) => `<g ${m}><path d="${d}" stroke="#20130a" stroke-width="2.700"/><path d="${d}" stroke="#b98a55" stroke-width="1.950"/><path d="${d}" stroke="#f5dfb6" stroke-width="1.700" stroke-dasharray=".62 .7" stroke-linecap="butt"/></g>`;
  $('title').innerHTML = `<svg viewBox="-30 -26 ${r.w + 34} 40"><mask id="mk" maskUnits="userSpaceOnUse" x="-80" y="-40" width="500" height="80"><path id="mp" d="${r.d}" fill="none" stroke="#fff" stroke-width="4"/></mask><g fill="none" stroke-linecap="round" stroke-linejoin="round">${st(r.d, 'mask="url(#mk)"')}${st(r.bits, 'id="bits" opacity="0"')}</g></svg>`;
  const p = $('mp'), n = p.getTotalLength(); p.style.strokeDasharray = n; p.style.strokeDashoffset = n; p.animate([{ strokeDashoffset: n }, { strokeDashoffset: 0 }], { duration: 5200, delay: 700, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' }); $('bits').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 5600, fill: 'forwards' });
}
function boot() {
  if (App.running) return;
  let ok = false; try { ok = build(); } catch (e) { console.error(e); }
  if (!ok) { $('wait').textContent = 'This needs WebGL 2 with float render targets, and this browser does not have them.'; return; }
  App.scale = LEVELS[lvl]; Herd.init(); Drover.init(); lighting(); camera(0); for (let i = 0; i < 3; i++) App.tick(.016); App.running = true; body.classList.add('up'); titleSVG(); if (matchMedia('(pointer: fine)').matches) body.classList.add('fine'); requestAnimationFrame(frame);
}
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); App.running = false; }); canvas.addEventListener('webglcontextrestored', () => location.reload());
requestAnimationFrame(() => setTimeout(boot, 30));
