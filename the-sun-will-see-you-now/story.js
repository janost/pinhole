'use strict';
/* ---------- hands ---------- */
const body = document.body, said = $('#said'), next = $('#next'), nextB = $('#next button'), tag = $('#tag');
const I = { dx: 0, dy: 0, moved: 0, clicks: [], hold: 0, px: innerWidth / 2, py: innerHeight / 2 };
const point = e => { I.px = e.clientX; I.py = e.clientY; M.nx = e.clientX / innerWidth * 2 - 1; M.ny = 1 - e.clientY / innerHeight * 2; };
addEventListener('pointermove', e => { const ox = I.px, oy = I.py; point(e); if (M.down) { I.dx += I.px - ox; I.dy += I.py - oy; I.moved += Math.abs(I.px - ox) + Math.abs(I.py - oy); } });
addEventListener('pointerdown', e => { if (e.target.closest('#mute,#card')) return; AU.init(); point(e); if (!S.lens && S.scene !== 'macro') { M.x = M.nx; M.y = M.ny; } M.down = true; I.moved = 0; I.t0 = T; body.classList.add('down'); });
const release = e => { if (!M.down) return; M.down = false; body.classList.remove('down'); if (I.moved < 8) fire(); };
addEventListener('pointerup', release); addEventListener('pointercancel', () => { M.down = false; });
addEventListener('keydown', e => { if (e.key === 'm') return toggleMute(); const a = { ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, -40], ArrowDown: [0, 40] }[e.key]; if (a) { I.dx += a[0]; I.dy += a[1]; return; } if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !e.target.closest('#mute,#card')) { e.preventDefault(); AU.init(); fire(); } });
addEventListener('contextmenu', e => e.preventDefault());
const fire = () => { const c = I.clicks; I.clicks = []; c.forEach(f => f()); };
const click = () => new Promise(r => I.clicks.push(r));
const toggleMute = () => { $('#mute').textContent = 'sound: ' + (AU.mute() ? 'off' : 'on'); };
$('#mute').onclick = e => { AU.init(); toggleMute(); e.currentTarget.blur(); }; if (AU.muted) $('#mute').textContent = 'sound: off';
$('#again').onclick = () => { location.hash = AU.muted ? 'quiet' : ''; location.reload(); };
document.addEventListener('visibilitychange', () => AU.suspend(document.hidden));
const mode = c => { body.classList.remove('go', 'grab', 'tool'); c && body.classList.add(c); };
const drag = () => { const d = [I.dx, I.dy]; I.dx = I.dy = 0; return d; };

/* ---------- talk ---------- */
const show = (el, on) => el.classList.toggle('on', on);
const put = (who, text) => { said.className = who; said.textContent = text; requestAnimationFrame(() => show(said, true)); };
const hush = () => { show(said, false); show(next, false); };
const her = async (text, extra = 0, pitch) => { show(next, false); put('s', text); await wait(Math.max(AU.voice(text, pitch) + .3, .9 + text.length * .042) + extra); };
const you = async (text, extra = 0) => { put('d', text); await wait(.75 + text.length * .034 + extra); };
const offer = (text, hint) => { nextB.textContent = text; next.classList.toggle('hint', !!hint); show(next, true); };
// one of your lines: shown as something you could say, said when you click
const ask = async (text, extra) => { offer(text); mode('go'); await click(); mode(); show(next, false); AU.hit.tick(); await you(text, extra); };
const hint = text => offer(text, true), unhint = () => show(next, false);

/* ---------- props ---------- */
const prop = (k, on) => { if (TOOL[k]) TOOL[k].on = on; };
const lay = dt => { // instruments follow the hand
  const h = innerHeight, sx = (S.lx + 1) / 2 * innerWidth, sy = (1 - S.ly) / 2 * h, hx = I.px, hy = I.py, ew = earthPx();
  const put = (k, x, y, w) => { const s = TOOL[k]; if (!s) return; s.a += (s.on - s.a) * Math.min(1, dt * 9); if (!s.on && s.a < .01) s.a = 0; s.x = x; s.y = y; s.w = w; };
  let w = lensR() * h / 2 / .300 * (.7 + .3 * S.lens); put('scope', sx - w / 2, sy - w / 2, w);
  w = h * .72; put('scalpel', hx - w * .07, hy - w * .07, w);
  w = S.tz || ew / .16; put('tweezers', hx - w * .19, hy - w * .19, w);
  let ex = hx, ey = hy; if (S.earthAt) { const n = proj(S.earthAt); ex = (n[0] + 1) / 2 * innerWidth; ey = (1 - n[1]) / 2 * h; } put('earth', ex - ew / 2, ey - ew / 2, ew);
  if (tagAt) tag.style.transform = `translate(${tagAt()[0]}px,${tagAt()[1]}px)`;
};
const earthPx = () => .2 / (Math.max(1, S.D - R) * TANY * 2 * base()[1]) * innerHeight;
const proj = p => { const l = Math.hypot(p[0], p[1]) + 1e-6, a = l / R, w = [p[0] / l * Math.sin(a) * R - camEye[0], p[1] / l * Math.sin(a) * R - camEye[1], Math.cos(a) * R - camEye[2]], m = camMat, e = [0, 1, 2].map(i => m[3 * i] * w[0] + m[3 * i + 1] * w[1] + m[3 * i + 2] * w[2]); return [e[0] / e[2] / tan[0] + ctr[0], e[1] / e[2] / tan[1] + ctr[1]]; };
let tagAt = null; const label = (text, at) => { if (text) tag.textContent = text; tagAt = at || tagAt; tag.style.opacity = text ? 1 : 0; };
const rows = [...document.querySelectorAll('#chart div')];
const now_ = i => rows.forEach((r, k) => r.classList.toggle('now', k === i)); const mark = (i, t) => { rows[i].querySelector('u').textContent = t; rows[i].classList.add('done'); AU.hit.pen(); };
const acts = new Set(); every = dt => { acts.forEach(f => f(dt)); lay(dt); };
const during = f => { acts.add(f); return () => acts.delete(f); };

// where is she about to be?
const CITIES = [['Auckland', -36.8, 174.8], ['Suva', -18.1, 178.4], ['Sydney', -33.9, 151.2], ['Port Moresby', -9.4, 147.2], ['Tokyo', 35.7, 139.7], ['Seoul', 37.6, 127], ['Manila', 14.6, 121], ['Perth', -31.9, 115.9], ['Hong Kong', 22.3, 114.2], ['Hanoi', 21, 105.8], ['Bangkok', 13.8, 100.5], ['Dhaka', 23.8, 90.4], ['Kathmandu', 27.7, 85.3], ['Colombo', 6.9, 79.9], ['Mumbai', 19.1, 72.9], ['Karachi', 24.9, 67], ['Samarkand', 39.7, 67], ['Muscat', 23.6, 58.4], ['Mauritius', -20.2, 57.5], ['Tbilisi', 41.7, 44.8], ['Nairobi', -1.3, 36.8], ['Cairo', 30, 31.2], ['Istanbul', 41, 29], ['Cape Town', -33.9, 18.4], ['Budapest', 47.5, 19], ['Rome', 41.9, 12.5], ['Lagos', 6.5, 3.4], ['Paris', 48.9, 2.4], ['Lisbon', 38.7, -9.1], ['Dakar', 14.7, -17.5], ['Reykjavik', 64.1, -21.9], ['Ponta Delgada', 37.7, -25.7], ['Recife', -8, -34.9], ['Rio de Janeiro', -22.9, -43.2], ['Buenos Aires', -34.6, -58.4], ['Halifax', 44.6, -63.6], ['Caracas', 10.5, -66.9], ['New York', 40.7, -74], ['Lima', -12, -77], ['Havana', 23.1, -82.4], ['Chicago', 41.9, -87.6], ['Mexico City', 19.4, -99.1], ['Denver', 39.7, -105], ['Los Angeles', 34, -118.2], ['Anchorage', 61.2, -149.9], ['Honolulu', 21.3, -157.9], ['Apia', -13.8, -171.8]];
const dawnCity = (d = new Date()) => { const day = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5, h = d.getUTCHours() + d.getUTCMinutes() / 60, rad = Math.PI / 180, B = TAU * (day - 81) / 364, eq = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B), dec = 23.44 * rad * Math.sin(TAU * (284 + day) / 365); let best, bs = 1e9; for (const [n, la, lo] of CITIES) { let H = ((h - 12) * 15 + lo + eq / 4 + 540) % 360 - 180; if (H > 0) continue; const alt = Math.asin(Math.sin(la * rad) * Math.sin(dec) + Math.cos(la * rad) * Math.cos(dec) * Math.cos(H * rad)) / rad, s = Math.abs(alt + 4); if (s < bs) { bs = s; best = n; } } return best; };

/* ---------- the appointment ---------- */
const doorScene = async () => {
  Object.assign(S, { scene: 'door', door: 1, sun: 0, E: 1.15, L: 1, sway: 1, black: 1, amb: 1 }); S.view = { x: .5, y: .5, z: 1 };
  await loadPlates(['D_door', 'D_amb']); loadPlates(['R_sun', 'R_mask', 'R_win']); wait(.5).then(compiled); loadTools();
  tw(S, 'black', 0, 2.2); tw(S.view, 'z', 1.07, 40, lin); await wait(1.6); mode('go'); hint('knock');
  const near = during(() => { const [u, v] = [(M.nx * .5) * vv[2] + vv[0], (-M.ny * .5) * vv[3] + vv[1]]; const over = u > .41 && u < .59 && v > .08 && v < .78; S.L += ((over ? 1.35 : 1) - S.L) * .05; });
  await click(); near(); unhint(); mode(); await compiled(); AU.hit.latch(); AU.set('hum', .5, 1.2); await wait(.16);
  await Promise.all([loadPlates(['R_sun', 'R_mask', 'R_win']), tw(S, 'open', 1.35, 1.5, eio), tw(S, 'E', 7, 1.5, ein), tw(S.view, 'z', 2.1, 1.6, ein), wait(.8).then(() => tw(S, 'white', 1.4, .75, ein))]);
};
const roomSetup = () => { Object.assign(S, { scene: 'room', door: 0, open: 0, sun: 1, D: D0, near: 0, tilt: 0, az: 0, cx: 0, cy: 0, L: .62, spot: 1, e: .62, loops: .7, loopCol: [1.5, .42, .14], lens: 0, sway: 1, black: 0, jar: 0, aur: 0 }); S.view = { x: .5, y: .5, z: 1.06 }; q = qnorm(qmul(qax(0, 1, 0, 2.55), qax(1, 0, 0, .35))); setPoles(); buildLoops(); AU.set('hum', .42, 1); AU.set('room', .5, 1); };
const roomScene = async () => {
  await loadPlates(['R_sun', 'R_mask', 'R_win']); roomSetup(); S.E = 9; S.white = 1.4; loadPlates(['R_jar']);
  const spin = during(dt => { if (!S.held) q = qnorm(qmul(qax(0, 1, 0, dt * .035), q)); S.spin = (S.spin || 0) + dt * .1; });
  tw(S, 'white', 0, 1.8, eout); tw(S, 'E', 1, 3.2, eout); tw(S.view, 'z', 1, 5, eout); await wait(3.0);
  await her('Thank you for seeing me.'); await her('Most people look away.', .3);
  await ask('Age?'); await her('Four and a half billion.', .7); await her('Put four.');
  await ask('And what do you do?'); await her('Days.', .3);
  await ask('How much time do you spend in the sun?'); await her('All of it.', .3);
  await ask('Any weight loss?'); await her('Four million tonnes a second.');
  await ask('Is that deliberate?'); await her('It’s the light. It has to come from somewhere.', .4);
  await ask('Let me listen to your chest.'); await you('Breathe in.', -.6); hint('hold'); mode('go');
  await until(() => M.down || I.clicks.length === 0 && 0); unhint(); AU.set('roar', .5, 1.4); AU.set('hum', .95, 1.4);
  { let t = 0; await until(dt => { t += dt; S.breath += (1.115 - S.breath) * dt * 1.15; S.L += (.86 - S.L) * dt * 1.1; return t > 1.5 && !M.down || t > 4; }); }
  mode(); await you('And out.', -.5); AU.set('roar', 0, 3); AU.set('hum', .42, 3); tw(S, 'L', .62, 2.6); await tw(S, 'breath', .985, 2.4); tw(S, 'breath', 1, 1.6);
  await you('Every five minutes. Like a clock.', .3);
  await ask('And cough.'); await her('I’d rather not.'); await ask('Just a small one.'); hush(); await wait(.5);
  AU.hit.cough(); tw(S, 'breath', 1.05, .2, eout).then(() => tw(S, 'breath', 1, .5)); await wait(.28); S.cme = .001; tw(S, 'cme', 1, 3.6, lin).then(() => S.cme = 0); S.shock = .001; tw(S, 'shock', 1, 1.5, eout).then(() => S.shock = 0); S.flarePos = [30, 30];
  tw(S, 'flare', 1, .07, eout).then(() => tw(S, 'flare', 0, 3.4, eout)); tw(S, 'E', 1.7, .08).then(() => tw(S, 'E', .8, 1.6)); await wait(2.4); tw(S, 'aur', .42, 4); await wait(2.0);
  await her('Sorry.', .4); await you('That’ll be Quebec.', .5); tw(S, 'E', 1, 3);
  await ask('So. What’s brought you in?'); await her('There’s something on my back. I can’t see it myself.'); await her('It wasn’t there last week.', .2);
  await ask('Turn round for me.', -.3); hint('drag her round'); mode('grab'); spin(); drag(); tw(S, 'aur', .16, 9);
  { let vx = 0, vy = 0, found = 0; await until(dt => { const [dx, dy] = drag(); if (M.down || dx) { vx = mix(vx, dx * .0062 / Math.max(dt, .004), .5); vy = mix(vy, dy * .0062 / Math.max(dt, .004), .5); } else { vx *= Math.exp(-dt * 1.8); vy *= Math.exp(-dt * 1.8); }
      vx = clamp(vx, -5, 5); vy = clamp(vy, -5, 5); q = qnorm(qmul(qmul(qax(0, 1, 0, vx * dt), qax(1, 0, 0, vy * dt)), q)); const z = spotDir()[2]; if (z > .80) found += dt; else found = 0; return z > .955 || found > .7; }); }
  unhint(); mode(); AU.set('hum', .2, 1.5); await faceUs(1.8); await wait(.5); await her('You’ve gone quiet.', .4);
  await ask('I’ll just take a closer look.', -.8);
};
const faceUs = d => { const a = q[0] < 0 ? q.map(x => -x) : q.slice(); S.sl = 0; const off = during(() => { q = qnorm(a.map((x, i) => mix(x, i ? 0 : 1, S.sl))); }); return tw(S, 'sl', 1, d).then(off); };
const DM = () => R + 1.78 / Math.min(TANY * base()[1], TANX * base()[0]); // far enough back to see all of it, whichever way up the screen is
const flyIn = async () => {
  hush(); S.scene = 'macro'; AU.set('room', 0, 1); AU.set('roar', .75, 3.5); AU.set('hum', .28, 3);
  const zoom = during(() => { const z = Math.pow(D0 / S.D, .85); S.view.z = z; }); tw(S, 'near', 1, 3.0, ein); tw(S, 'loops', .9, 2); tw(S, 'E', .92, 3);
  const o = { l: Math.log(D0 - R) }, off = during(() => { S.D = R + Math.exp(o.l); }); tw(S, 'tilt', 1.16, 4.4, eio); tw(S, 'az', -.9, 4.6, eio); await tw(o, 'l', Math.log(3.1), 4.6, eio); zoom();
  tw(S, 'az', .15, 5.2, eio); tw(o, 'l', Math.log(DM() - R), 5.2, eio); await wait(1.6); tw(S, 'tilt', .10, 3.6, eio); await tw(S, 'loops', 0, 3.4); off(); tw(S, 'az', 0, 2);
};
const macroSetup = () => { roomSetup(); q = [1, 0, 0, 0]; Object.assign(S, { scene: 'macro', near: 1, D: DM(), tilt: .10, loops: 0, E: .92, white: 0 }); AU.set('roar', .75, 1); AU.set('hum', .25, 1); AU.set('room', 0, 1); };
const FN = ['white light', 'hydrogen, 656 nm', 'calcium, 393 nm', 'iron at ten million degrees, 13 nm', 'magnetism'];
const macroScene = async () => {
  const sway = during(dt => { S.tx += (M.nx * .16 - S.tx) * dt * 2; S.ty += (M.ny * .12 - S.ty) * dt * 2; if (S.lens > 0) { S.lx = M.x; S.ly = M.y; } });
  rows.forEach(r => r.classList.remove('done', 'now')); show($('#chart'), true); await wait(.7);
  // A
  now_(0); put('d', 'Is one half like the other?'); S.lx = M.x = M.nx; S.ly = M.y = M.ny; mode('tool'); prop('scope', 1); AU.hit.click(); tw(S, 'lens', 1, .5, eout); tw(S, 'foldOn', 1, .8);
  hint('click if the two halves ever match'); const turn = during(dt => { S.fold += dt * .42; });
  for (let i = 0; i < 3; i++) { await click(); AU.hit.click(); if (i < 2) { put('d', ['No.', 'Not there either.'][i]); await wait(.5); } }
  unhint(); mark(0, 'no'); await you('No.'); turn(); await tw(S, 'foldOn', 0, .8); await her('Is that bad?'); await you('It’s one of five.', .3);
  // B
  now_(1); seen.fill(0); upload(seenT, seen); put('d', 'Is the edge even?'); hint('go round it with the glass'); S.trace = 1; tw(S, 'mag', 1.35, .6); AU.set('trace', 0, .1); let still = 0;
  await until(dt => { const p = pick(S.lx, S.ly); let c = 0, hit = 0; if (p) { const r = Math.hypot(...p), a = Math.atan2(p[1], p[0]) / TAU + .5, b = a * 128 | 0; if (r > .40 && r < 1.75) for (let k = -5; k <= 5; k++) { const i = 2 * ((b + k + 128) % 128); if (seen[i] < .5) hit = 1; seen[i] = Math.min(1, seen[i] + dt * 9 * (1 - Math.abs(k) / 7)); } if (AU.lv.traceOsc) { const f = 520 + 240 * Math.sin(a * TAU * 3) + 90 * Math.sin(a * TAU * 11); AU.lv.traceOsc.frequency.setTargetAtTime(f, AU.ctx.currentTime, .05); AU.lv.traceOsc2.frequency.setTargetAtTime(f * 1.502, AU.ctx.currentTime, .05); } } still = hit ? .25 : still - dt; AU.set('trace', still > 0 ? .5 : 0, .2); for (let i = 0; i < 128; i++) c += seen[2 * i] > .5; upload(seenT, seen); return c > 121; });
  AU.set('trace', 0, .3); unhint(); mark(1, 'no'); await you('No.'); await her('That tickles.', .2); tw(S, 'trace', 0, 1.2); tw(S, 'mag', 1.06, .9, eio); tw(S, 'lr', .66, .9, eio);
  // C
  now_(2); put('d', 'Is it all one colour?'); label('white light', () => [(S.lx + 1) / 2 * innerWidth - lensR() * innerHeight * .25, (1 - S.ly) / 2 * innerHeight - lensR() * innerHeight / 2 - innerHeight * .105]); hint('click to change the glass');
  for (const f of [1, 2, 4, 3]) { await click(); AU.hit.click(); S.prev = S.filter; S.filter = f; S.wipe = 0; label(FN[f]); if (f === 3) { AU.set('loops', 1, 1.5); unhint(); } await tw(S, 'wipe', 1, .45); }
  await wait(3.6); mark(2, 'no'); await you('No.', .4); await her('Nobody’s ever looked this long.', .8);
  await ask('Nearly done.', -.4); AU.set('loops', 0, 1.5); label(''); S.prev = 3; S.filter = 0; S.wipe = 0; AU.hit.click(); await tw(S, 'wipe', 1, .45);
  // D
  now_(3); prop('scope', 0); await tw(S, 'lens', 0, .4); S.lr = .46; S.mag = 1.55; S.earthAt = null; S.tz = 0; prop('earth', 1); prop('tweezers', 1); put('d', 'Is it bigger than a pencil rubber?'); hint('put this next to it');
  for (;;) { await click(); const p = pick(M.nx, M.ny); if (p && Math.hypot(...p) < 2.4) { S.earthAt = p; break; } } AU.hit.tink(); unhint(); prop('tweezers', 0); mode(); await wait(.7);
  await her('What’s that?'); await ask('Earth. For scale.'); await her('…', .9, .9); await her('Is that everyone?', .6); await ask('That’s everyone.', 1.2); mark(3, 'yes'); await you('Bigger.', .3); prop('earth', 0); await wait(.4);
  // E
  now_(4); put('d', 'Is it changing?'); hint('drag back and forth through the fortnight'); mode('grab'); drag(); const o = { t: S.e }; let lo = S.e, hi = S.e, built = 9; label('today', () => [I.px + 22, I.py - 30]); tw(S, 'loops', .42, 1.5); AU.set('loops', .35, 2);
  await until(dt => { o.t = clamp(o.t + drag()[0] / innerWidth * 1.5); const v = Math.abs(o.t - S.e); S.e += (o.t - S.e) * Math.min(1, dt * 5); lo = Math.min(lo, S.e); hi = Math.max(hi, S.e); built += dt; if (v > .002 && built > .05) { setPoles(); buildLoops(); built = 0; } AU.set('roar', .75 + v * 4, .2); const d = Math.round((S.e - .62) * 15); label(d === 0 ? 'today' : d < 0 ? (d === -1 ? 'yesterday' : -d + ' days ago') : d === 1 ? 'tomorrow' : 'in ' + d + ' days'); return lo < .12 && hi > .90 && !M.down; });
  unhint(); label(''); mode(); mark(4, 'yes'); AU.set('roar', .7, 1); const back = during(() => { setPoles(); buildLoops(); }); tw(S, 'e', .62, 2).then(back); await you('Yes.'); await her('I thought I felt that.', .3); tw(S, 'loops', 0, 2); AU.set('loops', 0, 2);
  await ask('That’s all five.', .4); show($('#chart'), false); await her('Say something ordinary.', .3);
  await ask('I’d like to take it off.'); await her('Today?'); await ask('Today.'); await her('It’s the only part of me that’s ever cold.', .6); await ask('Then you won’t feel much.', .2); sway();
};
const cutScene = async () => {
  const hold = during(dt => { S.tx += (M.nx * .07 - S.tx) * dt * 2; S.ty += (M.ny * .05 - S.ty) * dt * 2; });
  for (let i = 0; i < 128; i++) { cutR[2 * i] = 1.3; cutR[2 * i + 1] = 0; } upload(cutT, cutR); put('d', 'Hold still.'); hint('hold, and cut all the way round it'); mode('tool'); prop('scalpel', 1); drag(); S.cut = 1; let pa = null, pr = 1.3, heat = 0;
  await until(dt => {
    const p = M.down ? pick(M.nx, M.ny) : null; let moving = 0;
    if (p) { const r0 = Math.hypot(...p); if (r0 > .55 && r0 < 2.6) { const r = clamp(r0, 1.16, 1.62), a = Math.atan2(p[1], p[0]) / TAU + .5; if (pa !== null) { let d = a - pa; d -= Math.round(d); const n = Math.max(1, Math.ceil(Math.abs(d) * 256)); moving = Math.abs(d) * 60; if (Math.abs(d) < .2) for (let k = 0; k <= n; k++) { const i = 2 * (((pa + d * k / n) * 128 + 256 | 0) % 128); if (cutR[i + 1] < .5) cutR[i] = mix(pr, r, k / n); cutR[i + 1] = 1; } } pa = a; pr = r; S.flarePos = p; } else pa = null; } else pa = null;
    heat += (Math.min(1, moving) - heat) * Math.min(1, dt * 7); S.flare = heat * .06; AU.set('sizzle', heat * .8, .1); let c = 0; for (let i = 0; i < 128; i++) c += cutR[2 * i + 1]; upload(cutT, cutR); return c >= 126; });
  for (let i = 0; i < 128; i++) cutR[2 * i + 1] = 1; for (let k = 0; k < 6; k++) { const o = cutR.slice(); for (let i = 0; i < 128; i++) cutR[2 * i] = (o[2 * ((i + 127) % 128)] + 2 * o[2 * i] + o[2 * ((i + 1) % 128)]) / 4; } upload(cutT, cutR);
  AU.set('sizzle', .12, .6); tw(S, 'flare', 0, .6); prop('scalpel', 0); tw(S, 'tilt', .78, 2.4); S.tz = innerHeight * 1.05; prop('tweezers', 1); hint('now lift it out'); drag(); let up = 0;
  click().then(() => { up = 1; }); await until(dt => { const [dx, dy] = drag(); up += Math.max(0, -dy) / innerHeight * 1.5 + Math.abs(dx) / innerHeight * .4; S.ph += (up * .9 - S.ph) * Math.min(1, dt * 9); if (S.ph > .01) S.dig = Math.min(1, S.dig + dt * 2); return up > .62; });
  unhint(); hush(); AU.hit.lift(); AU.set('sizzle', 0, 1); S.dig = Math.max(S.dig, .4); tw(S, 'dig', 1, .4); tw(S, 'px', 1.0, 2.4, ein); tw(S, 'py', .9, 2.4, ein); tw(S, 'E', .72, 1.2); await tw(S, 'ph', 1.7, 2.0, eio); prop('tweezers', 0); mode(); tw(S, 'px', 6.5, 1.6, ein); tw(S, 'py', 5, 1.6, ein); await wait(1.5); S.ph = 0; AU.hit.close(); tw(S, 'tilt', .10, 3.2, eio); tw(S, 'cut', 0, 2.6); await tw(S, 'hole', 0, 2.6, eio); S.healed = 1; S.dig = 0; S.cut = 0; tw(S, 'E', .92, 1.5);
  await her('Is it out?'); await ask('It’s out.'); await her('What does it look like?'); await ask('Dark.', .5); await her('I’ve never seen dark.', 2.2); hold(); hush(); await tw(S, 'white', 1.2, .9, ein);
};
const room2Scene = async () => {
  await loadPlates(['R_sun', 'R_win', 'R_mask', 'R_jar']); const jar = S.jar; roomSetup(); q = qax(0, 1, 0, .4); S.loops = 0; S.healed = 1; S.white = 1.2; S.E = 1; Object.assign(S, { jar: .42, fx: A.jar[0], fy: A.jar[1], fr: .0275, fGain: 1, fIso: 1, fTilt: .55, glow: 0, tx: 0, ty: 0, cut: 0, dig: 0 });
  during(dt => { S.fRot += dt * .10; }); const spin = during(dt => { q = qnorm(qmul(qax(0, 1, 0, dt * .035), q)); }); tw(S, 'white', 0, 1.6, eout); AU.set('roar', 0, 1.2); await wait(2.4);
  await her(`I should go. It’s nearly morning in ${dawnCity()}.`, .3); await ask('We’ll write to you.'); await her('Mind your eyes.', .1); hush(); loadPlates(['L_moon', 'L_rise', 'L_dome', 'L_lan', 'L_mask', 'L_alpha']);
  AU.hit.pass(); AU.set('hum', 1.1, 3); const o = { l: Math.log(D0 - R) }, off = during(() => { S.D = R + Math.exp(o.l); S.near = ss(30, 12, S.D); S.cx = .10 * ss(3.8, 1, o.l); S.white = 1.6 * ss(1.9, .05, o.l); }); tw(S, 'L', 2.2, 3.4, ein); tw(S, 'breath', 1.02, 3); tw(S, 'bloom', .30, 3.4, ein); await tw(o, 'l', Math.log(.9), 3.5, ein); off(); spin();
};
const darkScene = async () => {
  tweens.length = 0; AU.set('hum', 0, .05); AU.set('room', 0, .05); AU.set('roar', 0, .05); await loadPlates(['R_sun', 'R_jar', 'R_win', 'R_mask']);
  Object.assign(S, { scene: 'room', door: 0, sun: 0, L: 0, white: 0, black: 0, E: 1, bloom: .18, D: D0, near: 0, cx: 0, cy: 0, aur: 0, stars: .3, jar: .42, fx: A.jar[0], fy: A.jar[1], fr: .0275, fGain: 1, fIso: 1, fTilt: .55, glow: 0, spot: 1, e: .62, healed: 1, sway: 1, flare: 0 }); S.view = { x: .70, y: .62, z: 1.9 };
  if (!S.fRot) during(dt => { S.fRot += dt * .10; });
  // what is left of her on the back of the eye, wandering wherever you look
  Object.assign(S, { after: 1, ar: .62, ax: .5, ay: .5, ac: [.30, .46, .16, 1] }); const eye = during(dt => { S.ax += (.5 + M.nx * .16 - S.ax) * dt * 3; S.ay += (.5 + M.ny * .16 - S.ay) * dt * 3; const t = S.at = (S.at || 0) + dt, k = clamp(t / 9); S.ac = [mix(.30, .20, k) + .16 * ss(.15, .4, k) * (1 - ss(.5, .9, k)), mix(.46, .03, ss(0, .45, k)), mix(.16, .34, ss(.1, .5, k)), 1 - k * .7]; }); S.at = 0;
  AU.set('tinnitus', 1, .1); await wait(1.4); AU.set('tinnitus', 0, 8); tw(S, 'after', 0, 11, t => 1 - (1 - t) ** 1.6); const o = { l: 0 }, adapt = during(() => { S.E = Math.exp(o.l); });
  tw(o, 'l', Math.log(20), 13, t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2); await wait(3.4); tw(S, 'glow', 1, 7); AU.pad([110, 164.8, 246.9], 11, .055, 5); await wait(2.6); tw(S.view, 'z', 1, 9, eio); tw(S.view, 'x', .5, 9, eio); tw(S.view, 'y', .5, 9, eio); await wait(4.4); AU.pad([92.5, 138.6, 220, 277.2, 415.3], 9, .05, 4); await wait(4.8); eye(); adapt(); S.after = 0;
  await wait(1.0); hint('let it out'); mode('go'); await click(); unhint(); mode(); AU.hit.tink(); AU.pad([73.4, 146.8, 220, 277.2, 329.6, 554.4], 9, .055, 3);
  S.lr1 = 1; S.lg1 = .30; S.lb1 = .072; tw(S, 'fTilt', .15, 3); tw(S, 'fy', .53, 2.6); const j0 = { k: 1 }; tw(j0, 'k', .45, 2.4); const dim = during(() => { S.jar = .42 * j0.k; S.L = .034 * (1 - j0.k); }); await wait(2.4); dim(); const p = { t: 0 }, fly = during(() => { const t = p.t; S.fx = mix(A.jar[0], .50, ss(0, .5, t)) + (A.win[0] - .50) * ss(.46, 1, t); S.fy = mix(.53, .42, ss(0, .55, t)) + (A.win[1] - .42) * ss(.55, 1, t) - .05 * Math.sin(t * Math.PI); S.fr = mix(.0275, .115, ss(0, .45, t)) - .090 * ss(.5, 1, t); S.jar = .42 * .45 * (1 - ss(0, .30, t)); S.L = mix(.0187, .05, ss(0, .45, t)) * (1 - ss(.62, .93, t)); S.aw = t > .5; S.aur = .10 * ss(.72, 1, t); S.fGain = 1 - ss(.93, 1, t); S.glow = 1 - ss(.9, 1, t); });
  await tw(p, 't', 1, 7.5, eio); AU.set('wind', .35, 3); await wait(.8); tw(S, 'aur', 0, 2.2); await tw(S, 'black', 1, 2.4); fly(); S.lr1 = S.lg1 = S.lb1 = undefined; S.aw = 0;
};
const landScene = async () => {
  tweens.length = 0;
  await loadPlates(['L_moon', 'L_rise', 'L_dome', 'L_lan', 'L_mask', 'L_alpha']); if (!S.fRot) during(dt => { S.fRot += dt * .06; });
  Object.assign(S, { scene: 'land', door: 0, black: 1, white: 0, E: 13, bloom: .17, sun: 0, sunX: .53, sunY: 1.34, sunR: .58, dawn: 0, moon: 1, flame: 1, aur: .012, fx: A.moon[0], fy: A.moon[1], fr: .056, fGain: 1, fIso: 1, fTilt: 0, spot: 1, e: .62, healed: 0, sway: .7, vig: .3 }); S.view = { x: .54, y: .52, z: 1.12 }; 
  const fl = { on: 1 }, lamp = during(() => { S.flame = fl.on * (.82 + .12 * Math.sin(T * 11) + .09 * Math.sin(T * 17.3 + 1) + .07 * Math.sin(T * 5.1)); }); AU.set('wind', .5, 3); AU.set('crickets', .55, 5); tw(S, 'black', 0, 3.6); tw(S.view, 'z', 1.0, 60, eout);
  await wait(4.2); AU.pad([110, 164.8, 220, 277.2], 9, .05); await you('Dear Sun,', 2.0); await you('your results are back.', 2.2); AU.pad([92.5, 138.6, 185, 277.2, 329.6], 9, .05); await you('It’s benign.', 2.6); hush(); await wait(1.4);
  AU.hit.puff(); fl.on = 1.7; await wait(.09); await tw(fl, 'on', 0, .30, eout); lamp(); S.flame = 0; tw(S, 'E', 17, 5); await wait(3.4); AU.pad([146.8, 220, 277.2, 370], 11, .05); await you('It was never dark.', 3.0); hush(); await wait(.6);
  // she comes up behind it
  S.sun = .0001; const o = { t: 0 }, rise = during(() => { const t = o.t; S.sunY = mix(1.34, .575, ss(0, 1, t)); const d = ss(.02, .92, t); S.dawn = Math.pow(d, 2.2); S.sun = ss(.0, .30, t); const vis = clamp((.70 - (S.sunY - S.sunR)) / .7); S.E = 1 / (1 / 17 + Math.pow(ss(.0, .62, t), 2.0) * .70 * (.25 + .75 * vis)); S.moon = 1 - ss(.35, .8, t); S.aur = .012 * (1 - ss(0, .3, t)); S.fIso = 1 - ss(.55, .95, t); });
  AU.set('crickets', 0, 9); AU.set('hum', .75, 16); AU.set('roar', .22, 14); AU.pad([110, 164.8, 220, 277.2, 440], 9, .055, 5); wait(8).then(() => { AU.pad([73.4, 146.8, 220, 293.7, 370, 554.4], 9, .06, 4); }); wait(15.5).then(() => AU.pad([110, 164.8, 220, 277.2, 329.6, 440, 554.4, 659.3], 15, .062, 4));
  const birds = during(dt => { if (o.t > .3 && Math.random() < dt * 1.5 * o.t) AU.hit.bird(); }); await tw(o, 't', 1, 19, t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2); rise(); await wait(1.2);
  await you('It was only next to you.', 6); hush(); tw(S.view, 'z', 1, 1); await wait(1); const d = new Date(); d.setFullYear(d.getFullYear() + 11); $('#when').textContent = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); show($('#card'), true); $('#card').removeAttribute('aria-hidden'); AU.hit.pen(); await wait(6); birds();
};

const CH = [doorScene, roomScene, flyIn, macroScene, cutScene, room2Scene, darkScene, landScene];
const loadTools = () => { const s = document.createElement('script'); s.src = 'plates/tools.js'; document.head.append(s); };
const START = { door: 0, room: 1, fly: 2, macro: 3, cut: 4, room2: 5, dark: 6, land: 7 };
(async () => {
  let i = START[(location.hash.match(/at=(\w+)/) || [])[1]] || 0; S.black = i ? 0 : 1; if (i === 2) { await loadPlates(['R_sun', 'R_win', 'R_mask']); roomSetup(); q = [1, 0, 0, 0]; } if (i === 3 || i === 4) macroSetup();
  if (i) { await compiled(); loadTools(); } resize(); requestAnimationFrame(t => { last = t; frame(t); });
  // if the graphics driver drops us, pick up at the chapter we were in
  canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => { location.hash = (AU.muted ? 'quiet&' : '') + 'at=' + Object.keys(START)[i]; location.reload(); });
  for (; i < CH.length; i++) await CH[i]();
})().catch(e => { console.error(e); window.__err = String(e && e.stack || e); });
