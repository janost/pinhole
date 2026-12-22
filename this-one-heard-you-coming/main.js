// What happens, in order: a flock comes down and pretends to be a building. Fast hands frighten it off and it
// comes back as something else. Leave it alone (or stroke it slowly) and night falls, and it stops pretending.
(function () {
  'use strict';
  const { sin, cos, max, min, exp, PI, hypot, atan2 } = Math;
  const N = 28000, rnd = Math.random;
  const $ = id => document.getElementById(id), canvas = $('c'), cap = $('say'), bpmEl = $('bpm'), title = $('title'), ring = $('ring'), snd = $('snd');
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
  const ease = (a, b, dt, k) => a + (b - a) * (1 - exp(-dt * k));

  // ---- the light goes as it calms down ---------------------------------------------------------------------
  const KEYS = [ // dusk, zenith, horizon, sun, ambient, bounce, exposure, sun elevation
    [0, [.20, .31, .47], [.66, .73, .80], [2.5, 2.0, 1.42], [.40, .49, .64], .62, .82, .40],
    [.34, [.23, .31, .50], [.98, .70, .55], [2.5, 1.22, .62], [.38, .38, .50], .60, .96, .20],
    [.56, [.075, .12, .28], [.52, .36, .42], [.30, .15, .14], [.15, .18, .31], .55, 1.15, .10],
    [.60, [.055, .095, .24], [.36, .30, .42], [0, 0, 0], [.12, .155, .28], .52, 1.2, .5],
    [.80, [.016, .032, .085], [.085, .11, .20], [.05, .075, .13], [.05, .072, .14], .5, 1.3, .62],
    [1, [.0045, .008, .024], [.024, .036, .078], [.052, .078, .135], [.030, .045, .092], .5, 1.4, .62]];
  function light(D) {
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] < D) i++; const a = KEYS[i], b = KEYS[i + 1], t = clamp((D - a[0]) / (b[0] - a[0]), 0, 1), v = k => a[k].map ? a[k].map((x, j) => mix(x, b[k][j], t)) : mix(a[k], b[k], t);
    const day = D < .585, el = v(7), az = day ? -2.25 : -.72, ce = cos(el), sun = day ? [sin(az) * ce, sin(el), cos(az) * ce] : [sin(az) * cos(.62), sin(.62), cos(az) * cos(.62)];
    return { zen: v(1), hor: v(2), sunC: v(3), amb: v(4), bounce: v(5), exposure: v(6), sun, day };
  }

  // ---- routes through the sky ------------------------------------------------------------------------------
  const P = window.Flock.path;
  const ROUTE = {
    wait: t => (t, o) => { const a = t * .34; o[0] = sin(a) * 30 + sin(a * 2.3) * 8; o[1] = 34 + sin(a * 1.7) * 8; o[2] = -46 + cos(a * 1.0) * 20; return o; },
    arrive: m => P([[-10, m * -40, 52, -330], [-3, m * -34, 40, -72], [0, m * -30, 34, -44], [2, m * 6, 27, -30], [3.8, m * 24, 17, -4], [5.4, m * 9, 11, 24], [6.8, m * -15, 15, 20], [8.4, m * -15, 19, -6], [10, m * 3, 20, -8], [12, m * 7, 19, 4], [14, m * -5, 19, 5], [16, m * -4, 19, -5], [20, 0, 19, 0]]),
    flee: (m, y) => P([[-3, 0, y, 0], [0, 0, y, 0], [1.3, m * 13, 21, -8], [3, m * 32, 27, -20], [4.8, m * 8, 31, -30], [6.3, m * -25, 21, -14], [7.7, m * -15, 13, 15], [8.9, m * 5, 12, 29], [10.2, m * 22, 17, 17], [11.6, m * 13, 20, -7], [13, m * -3, 20, -6], [15, m * -5, 19, 5], [17, m * 5, 19, 4], [20, 0, 19, 0]]),
    // one slow wheel straight overhead, then away over the trees
    leave: (() => { const off = P([[-9, 0, 0, 0], [11, 0, 0, 0], [14, 4, 4, -16], [18, -10, 6, -48], [23, -4, 2, -95], [30, 26, 2, -165], [44, 60, 8, -330]]); return (t, o) => { off(t, o); const a = t * .55, r = 9 * ss(-1, 4, t) * (1 - ss(13, 20, t) * .6); o[0] += sin(a) * r; o[1] += 19 + 17 * ss(-1, 12, t); o[2] += cos(a) * r; return o; }; })()
  };
  const spiral = (t, o) => { const a = t * .72; const r = 13 + 3 * sin(t * .4); o[0] = sin(a) * r; o[1] = 9 + 8 * ss(0, 6, t) + 2.5 * sin(t * .8); o[2] = cos(a) * r; return o; };

  // ---- state -----------------------------------------------------------------------------------------------
  let R, fl, forms = [], truth, deck = [], mode = 'load', tm = 0, now = 0, trust = 0, fear = 0, dusk = 0, roof = .3, fall = 0, floor = 0, inside = 0, phase = 0, sinceBeat = 9, beats = 0;
  let pet = 0, told = {}, pulse = 0, scale = 1, started = false, muted = new URLSearchParams(location.search).has('mute'), visits = 0, warned = -99, heard = false;
  const ptr = { x: .3, y: .1, px: null, py: null, moved: 0, speed: 0, on: false, touch: 0, last: -99 };
  const cam = { eye: [0, 1.75, 40], yaw: 0, pitch: .15, fov: .84, tilt: [0, 0], vy: 0, vp: 0 }, lamp = [0, 30, -40];
  const go = m => { mode = m; tm = 0; told = {}; };
  const once = (k, at, fn) => { if (!told[k] && tm >= at) { told[k] = 1; fn(); } };

  // ---- words -----------------------------------------------------------------------------------------------
  let sayT = 0; const say = (s, d) => { cap.classList.remove('on'); clearTimeout(say.h); say.h = setTimeout(() => { cap.textContent = s; cap.classList.add('on'); sayT = d || 5; }, cap.textContent && sayT > 0 ? 420 : 30); };
  const SCARED = ['You frightened it.', 'Duly startled.', 'That was you.', 'There it goes.', 'It thought you were something else.', 'Gone. It will come back as something else.'];

  // ---- comings and goings ----------------------------------------------------------------------------------
  function nextForm() { if (!deck.length) { deck = forms.slice(1); for (let i = deck.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0;[deck[i], deck[j]] = [deck[j], deck[i]]; } deck.push(forms[0]); } return deck.shift(); }
  function flee(from) {
    trust = max(0, trust - .3); visits++; const m = from[0] > 0 ? -1 : 1;
    fl.flush({ from, speed: 24, ragged: .28, kick: 9, route: ROUTE.flee(m, fl.form.top * .7), next: nextForm(), homeAt: 11, spread: 4.6, lag: 2.3, radius: 6 });
    Sound.flush(1); go('flee');
  }
  function turn() { fl.flush({ from: [0, 22, 0], speed: 4.6, ragged: .7, kick: 2.6, gentle: true, route: spiral, next: truth, homeAt: 8.5, spread: 8.5, lag: 7, radius: 5 }); Sound.flush(.25); go('turn'); }
  function leave() { fl.flush({ from: [0, 19, 0], speed: 2.7, ragged: .8, kick: 3.4, gentle: true, route: ROUTE.leave, next: nextForm(), homeAt: Infinity, spread: 5, lag: 7, radius: 5.5 }); Sound.flush(.6); go('leave'); }
  function begin() { if (mode !== 'wait') return; started = true; title.classList.add('off'); fl.reroute({ route: ROUTE.arrive(rnd() < .5 ? 1 : -1), at: 0, homeAt: 8.2, spread: 4.6, lag: 2.4, radius: 6.6 }); go('arrive'); }

  function startle(k) { if (mode === 'perch' || mode === 'inside') fear += k; }
  addEventListener('pointermove', e => { const h = innerHeight; if (ptr.px != null && e.pointerType === 'mouse' || ptr.down) ptr.moved += hypot(e.clientX - ptr.px, e.clientY - ptr.py) / h; ptr.px = e.clientX; ptr.py = e.clientY; ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = 1 - e.clientY / h * 2; ptr.on = true; ptr.last = now; });
  addEventListener('pointerdown', e => { if (e.target === snd) return; wake(); ptr.px = e.clientX; ptr.py = e.clientY; ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = 1 - e.clientY / innerHeight * 2; ptr.down = ptr.on = true; ptr.last = now; if (mode === 'wait') begin(); else if (e.pointerType === 'mouse') { startle(.62); Sound.twig(); } });
  addEventListener('pointerup', e => { ptr.down = false; if (e.pointerType !== 'mouse') ptr.on = false; }); addEventListener('pointercancel', () => { ptr.down = false; });
  document.addEventListener('mouseleave', () => { ptr.on = false; });
  const label = () => { snd.textContent = heard && !muted ? 'sound on' : 'sound off'; }, wake = () => { heard = true; Sound.start(muted); label(); };
  const toggle = () => { muted = heard && !muted; wake(); Sound.mute(muted);  };
  snd.addEventListener('click', toggle);
  addEventListener('keydown', e => { if (e.key === 'm' || e.key === 'M') return toggle(); if (e.key === ' ' || e.key === 'Enter') { if (e.target === snd) return; wake(); if (mode === 'wait') begin(); else { startle(.62); Sound.twig(); } e.preventDefault(); } });
  document.addEventListener('visibilitychange', () => Sound.hush(document.hidden));

  // ---- one step --------------------------------------------------------------------------------------------
  function step(dt) {
    now += dt; tm += dt; sinceBeat += dt;
    const inst = ptr.moved / dt; ptr.moved = 0; ptr.speed = ease(ptr.speed, inst, dt, inst > ptr.speed ? 14 : 5);
    const perched = mode === 'perch' || mode === 'true' || mode === 'enter' || mode === 'inside';
    // fear
    if (perched) {
      if (mode === 'perch' || mode === 'inside') fear += max(0, ptr.speed - .42) * dt * (mode === 'inside' ? .14 : .85) * (fl.hit ? 1.25 : 1);
      fear = max(0, fear - dt * (.10 + fear * .28));
    } else fear = ease(fear, mode === 'flee' ? 1 : mode === 'leave' ? .55 : mode === 'turn' ? .12 : .25, dt, mode === 'flee' ? 3 : .7);
    fear = min(fear, 1.25);
    const over = fl.hit && ptr.on; ptr.touch = ease(ptr.touch, over ? min(1, .42 + ptr.speed * 2.4) * (now - ptr.last < 6 ? 1 : .35) : 0, dt, 6);
    const stroking = over && ptr.speed > .012 && ptr.speed < .42; pet = ease(pet, stroking ? 1 : 0, dt, 3);

    if (mode === 'wait') { if (tm > 16) begin(); }
    else if (mode === 'arrive' || mode === 'flee') {
      if (mode === 'flee') once('sc', 1.5, () => say(SCARED[(visits - 1) % SCARED.length], 4));
      if (fl.perched) { go('perch'); fear = .3; roof = 0; }
      if (fl.air > .98) roof = 0;
    } else if (mode === 'perch') {
      roof = min(.8, roof + dt / 16); once('say', .7, () => say(fl.form.say, 5));
      if (visits === 0) once('hint', 7.2, () => say('It has seen you. Move slowly.', 6)); else once('hint', 7.2, () => say(trust > .3 ? 'It remembers you.' : 'Try again. Slower.', 4.5));
      if (fear > .62 && now - warned > 7) { warned = now; say(fear > .85 ? 'Too late.' : 'Slower.', 2.2); }
      if (fear < .4 && tm > 2) { trust += dt * (1 / 46 + pet / 20); }
      if (pet > .8) told.petT = (told.petT || 0) + dt; if (told.petT > 2.2 && !told.pet && tm > 9) { told.pet = 1; say('It likes that.', 4); }
      if (trust > .62) once('near', 12, () => say('It is almost sure about you.', 5));
      if (fear >= 1) flee(fl.hit || [ptr.x * 12, 4, 10]); else if (trust >= 1) { trust = 1; say('', .1); turn(); }
    } else if (mode === 'turn') { if (fl.air > .97) roof = 0; if (fl.perched) { go('true'); fear = 0; } }
    else if (mode === 'true') { roof = min(.7, roof + dt / 22); once('stop', 1, () => say('It has stopped pretending.', 5.5)); once('in', 8, () => say('You can come in.', 5)); if (tm > 10.5) go('enter'); }
    else if (mode === 'enter') { if (tm > 20) go('inside'); }
    else if (mode === 'inside') { if (ptr.on) once('light', 5, () => say('You are holding the light.', 5)); if (tm > 58 || (fear >= 1 && tm > 6)) { say('', .1); leave(); } }
    else if (mode === 'leave') {
      once('a', 12.5, () => say('There were hundreds of these, all of wood, from Poland to Ukraine.', 6.6));
      once('b', 20.5, () => say('In the war the Germans burned almost every one still standing.', 6.6));
      once('c', 28.5, () => say('This one heard them coming.', 8.5));
      if (tm > 44) { trust = 0; visits = 0; if (fl.next) { fl.setForm(fl.next); fl.next = null; } fl.homing = false; fl.scatter({ route: ROUTE.arrive(rnd() < .5 ? 1 : -1), at: -7.5, homeAt: 8.2, spread: 4.6, lag: 2.4, radius: 6.6 }); go('arrive'); }
    }
    if (sayT > 0 && (sayT -= dt) <= 0) cap.classList.remove('on');

    // the hour
    const dT = mode === 'leave' ? (tm < 21 ? 1 : max(0, 1 - (tm - 21) / 20)) : mode === 'wait' || mode === 'arrive' ? 0 : mode === 'perch' || mode === 'flee' ? ss(0, 1, trust) * .84 : 1;
    dusk = mode === 'leave' ? min(dusk, dT) : mode === 'turn' || mode === 'true' ? min(1, dusk + dt * .02) : ease(dusk, dT, dt, .5);
    fall = ease(fall, mode === 'leave' ? .25 : mode === 'arrive' || mode === 'wait' ? .12 : ss(.1, .8, trust) * .9 + .1, dt, .4);
    floor = clamp(floor + (mode === 'true' || mode === 'enter' || mode === 'inside' ? dt / 5 : mode === 'leave' ? (tm > 9 ? -dt / 9 : 0) : mode === 'turn' && tm > 12 ? dt / 12 : -dt), 0, 1);
    inside = mode === 'enter' ? ss(11, 13.5, tm) : mode === 'inside' ? 1 : mode === 'leave' ? 1 - ss(1.5, 8, tm) : 0;

    // heart
    const bpm = mode === 'wait' ? 74 : 56 + 118 * Math.pow(fear, .8); phase += dt * bpm / 60;
    if (phase >= 1) { phase -= 1; sinceBeat = 0; Sound.beat(fear, inside); pulse = .35 + fear * .65; bpmEl.classList.remove('b'); void bpmEl.offsetWidth; bpmEl.classList.add('b'); if (!(beats++ & 1) || fear > .4) bpmEl.lastChild.textContent = Math.round(bpm); }
    pulse *= exp(-dt * 6);

    camera(dt);

    // pointer ray
    const s = { yaw: cam.yaw, pitch: cam.pitch, tilt: cam.tilt }, { Xc, Yc, Zc } = R.axes(s), th = Math.tan(cam.fov / 2), as = innerWidth / innerHeight;
    let rd = [0, 1, 2].map(k => -Zc[k] + Xc[k] * ptr.x * th * as + Yc[k] * ptr.y * th); const l = hypot(...rd); rd = rd.map(x => x / l);
    fl.step(dt, now, { ro: cam.eye, rd, hit: ptr.on ? fl.hit : null, fear: min(1, mode === 'inside' ? fear * .8 : fear), touch: ptr.touch * (mode === 'enter' ? .3 : 1), sinceBeat, hawk: ptr.on && started && mode !== 'turn' ? min(1, .25 + ptr.speed) * (now - ptr.last < 2.5 ? 1 : 0) : 0, eye: cam.eye });
    if (fl.landed.length) Sound.land(fl.landed, fl.form === truth);

    document.body.classList.toggle('in', inside > .5);

    // the lamp lives in the middle of whatever they are being, and travels with them
    let L = mode === 'leave' ? [0, 13 + tm, 0] : fl.form.lamp, k = 2.4;
    if (fl.air > (mode === 'leave' ? .8 : .35) && mode !== 'turn') { L = fl.centre; k = mode === 'leave' ? 1.2 : 5; }
    if (mode === 'enter' && tm > 9) { const u = ss(9, 18, tm); L = [mix(0, -1.3, u), mix(5.2, 2.6, u), mix(0, -1.5, u)]; k = 3; }
    // inside, the visitor holds it, two thirds of the way out to the boards
    if (mode === 'inside') { const a = ptr.on && now - ptr.last < 9 ? rd : [0, 1, 2].map(q => -Zc[q] + Xc[q] * (.62 * sin(now * .23)) + Yc[q] * (.5 * cos(now * .31) - .1)), h = hypot(...a), up = a[1] / h, D = .62 * min(6.6 / (Math.sqrt(1 - up * up) + .01), 15 / max(.05, up), 11); L = a.map((x, q) => cam.eye[q] + x / h * D); L[1] = max(.7, L[1]); k = 5; }
    for (let q = 0; q < 3; q++) lamp[q] = ease(lamp[q], L[q], dt, k);

    Sound.set({ air: fl.air, near: fl.near, fear, dusk, inside, pet: mode === 'perch' ? pet * (1 - fear) : 0, mode, tm });
  }

  function lookAt(p) { const d = [p[0] - cam.eye[0], p[1] - cam.eye[1], p[2] - cam.eye[2]]; return [atan2(-d[0], -d[2]), atan2(d[1], hypot(d[0], d[2]))]; }
  const ENTER = P([[-1, 0, 0, 27], [0, 0, 0, 27], [5, 0, 0, 16.5], [9, 0, .08, 9.2], [12, 0, .15, 5.4], [15, 0, .15, 2.0], [18, 0, .15, 0], [30, 0, .15, 0]]);
  function camera(dt) {
    let eye, yaw, pitch, fov = .84, k = 1.6;
    const par = [ptr.on ? ptr.x : 0, ptr.on ? ptr.y : 0];
    if (mode === 'enter' || mode === 'inside') {
      const t = mode === 'enter' ? tm : 30, o = ENTER(t, [0, 0, 0]), z0 = cam.enterFrom || (cam.enterFrom = [...cam.eye]), u = ss(0, 4, t);
      eye = [mix(z0[0], o[0], u), mix(z0[1], 1.75 + o[1], ss(0, 6, t)), mix(z0[2], o[2], u)]; pitch = mix(.17 - .05 * ss(3, 9, t), PI / 2 - .015, ss(10.5, 19.5, t)); yaw = 0; if (mode === 'inside') cam.spin = (cam.spin || 0) + dt * .018 * ss(0, 6, tm); yaw = cam.spin || 0;
      fov = mix(.84, 1.5, ss(9, 18, t)) - (mode === 'inside' ? .16 * sin(tm * .11) ** 2 : 0); k = mode === 'inside' ? 3 : 2.2;
    } else if (mode === 'leave') {
      eye = [0, 1.9, 0]; const u = ss(12, 23, tm); pitch = mix(PI / 2 - .015, .09, u); yaw = (cam.spin || 0) * (1 - ss(10, 20, tm)); fov = mix(1.5, .95, u); k = 1.5;
      if (tm > 33) { eye = [0, 1.75, mix(0, 34, ss(33, 44, tm))]; }
    } else {
      cam.enterFrom = null; cam.spin = 0; const f = fl.form, air = fl.air, wide = clamp(1.5 / (innerWidth / innerHeight), 1, 1.9);
      const dist = mode === 'true' || mode === 'turn' ? mix(38, 29, mode === 'true' ? ss(0, 10, tm) : 0) : (mode === 'wait' ? 40 : f.dist + 7 - trust * 9) * (1 + (wide - 1) * .6), az = (mode === 'true' ? 1 - ss(0, 9, tm) : 1) * (sin(now * .06) * .10 + par[0] * .05);
      eye = [sin(az) * dist, 1.75, cos(az) * dist];
      const b = lookAt([0, f.top * .40, 0]), c = lookAt(fl.centre); let w = clamp(air * 1.3 - .1, 0, 1) * (mode === 'turn' ? .25 : .82);
      if (mode === 'wait') { yaw = 0; pitch = .33; } else {
        const over = ss(eye[2] - 12, eye[2] - 2, fl.centre[2]); // passing overhead: tip back rather than spin round
        yaw = mix(b[0], clamp(c[0] - b[0], -.62, .62) + b[0], w * (1 - over)); pitch = mix(b[1], clamp(c[1] + over * .35, .05, .98), w);
      }
      fov = .84 + .10 * w; k = 1.25;
    }
    for (let i = 0; i < 3; i++) cam.eye[i] = ease(cam.eye[i], eye[i], dt, mode === 'enter' || mode === 'inside' ? 6 : .9);
    if (mode !== 'enter' && mode !== 'inside') { const g = R.ground(cam.eye[0], cam.eye[2]); cam.eye[1] = max(cam.eye[1], g + 1.6); }
    // sprung, so it never snaps
    const spr = (p, v, t) => { const a = (t - p) * k * k - v * 2 * k; v += a * dt; return [p + v * dt, v]; };
    [cam.yaw, cam.vy] = spr(cam.yaw, cam.vy, yaw); [cam.pitch, cam.vp] = spr(cam.pitch, cam.vp, pitch); cam.fov = ease(cam.fov, fov, dt, 1.2);
    const near = min(1, fl.near * .9) * (fl.air > .3 ? 1 : 0), ti = mode === 'inside' ? .16 : .035;
    cam.tilt[0] = ease(cam.tilt[0], par[0] * ti + sin(now * 31) * .004 * near, dt, 2.5); cam.tilt[1] = ease(cam.tilt[1], par[1] * ti + sin(now * 37) * .004 * near, dt, 2.5);
  }

  function draw() {
    const L = light(dusk), fl1 = .93 + .05 * sin(now * 11.3) + .04 * sin(now * 7.1 + 1) + .03 * sin(now * 23), beat = exp(-sinceBeat * 5) * (.10 + .3 * fear), nite = ss(.3, .9, dusk);
    const I = (mix(.3, 2.7, nite) * mix(1, 2.5, inside)) * (fl1 + beat), jit = [sin(now * 9.1) * .03, sin(now * 12.7) * .035, sin(now * 10.3 + 2) * .03];
    R.draw({
      eye: cam.eye, yaw: cam.yaw, pitch: cam.pitch, tilt: cam.tilt, fov: innerWidth < innerHeight ? min(1.75, cam.fov * 1.25) : cam.fov, time: now,
      sun: L.sun, sunC: L.sunC, halo: L.day ? 1 : .5, zen: L.zen, hor: L.hor, amb: L.amb.map((a, i) => a + inside * [.23, .175, .125][i]), bounce: L.bounce, exposure: L.exposure * mix(1, .92, inside),
      lamp: lamp.map((x, i) => x + jit[i]), lampC: [I, I * mix(.60, .74, inside), I * mix(.285, .50, inside)], isTrue: fl.form === truth, air: mix(mix(.0, .016, nite), .0035, inside), fog: mix(.0066, .0066, nite), stars: ss(.62, .95, dusk) * mix(1, 1.4, inside), roof, size: fl.form.size, flySize: .29, fear: min(1, fear), inside,
      floor, fall, flame: mix(mix(.55, .8, nite),   .5, inside), flameI: mix(.8, 1.1, nite) * mix(1, .75, inside), thr: mix(1.7, .62, nite), bloom: mix(.055, .16, nite) * mix(1, .6, inside), rays: L.day ? mix(.16, .5, nite) : mix(1, .22, inside), rayLamp: !L.day, rayC: L.day ? [1, .95, .9] : [1, .9, .8], sat: mix(1.0, 1.06, inside), pulse: pulse * fear
    }, fl.dyn);
    document.documentElement.style.setProperty('--ink', dusk > .42 ? '#f3e6cb' : '#1d1a18');
    if (ptr.on && ptr.px != null) { const r = 7 + min(1, ptr.speed / 2.2) * 40; ring.style.transform = `translate(${ptr.px}px,${ptr.py}px) scale(${r / 20})`; ring.style.opacity = mode === 'inside' || mode === 'enter' ? 0 : .3 + min(.6, fear * .6); } else ring.style.opacity = 0;
  }

  // ---- frame loop, with the resolution following the machine -----------------------------------------------
  let last = 0, slow = 0, fast = 0, cool = 0, ceil = 1, ms = 1 / 60, was = null;
  function fit() { const d = min(devicePixelRatio || 1, 2), w = innerWidth * d, h = innerHeight * d, k = min(1, Math.sqrt(2.4e6 / (w * h))) * scale; R.size(max(2, w * k | 0), max(2, h * k | 0)); }
  function frame(t) {
    requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; const whole = clamp(raw, .001, .14), n = Math.ceil(whole / .034); // slow frames get several short steps
    if (raw < .2) {
      cool -= raw; ms += (raw - ms) * .06; if (raw > .0225) { slow++; fast = 0; } else { slow = max(0, slow - .5); fast++; }
      if (was && cool <= 0) { if (ms > was.ms * .9) { scale = was.scale; cool = 12; } was = null; slow = 0; } // fewer pixels did not help, so give them back
      else if (slow > 24 && cool <= 0 && scale > .56) { was = { scale, ms }; ceil = scale; scale *= .84; slow = 0; cool = 1.4; }
      else if (fast > 400 && scale < min(1, ceil)) { scale = min(1, ceil, scale / .84); fast = 0; cool = 2; }
    }
    fit(); for (let i = 0; i < n; i++) step(whole / n); draw();
  }

  async function boot() {
    try { await document.fonts.load('700 40px Ruhl', 'אבג'); await document.fonts.load('400 40px Ruhl', 'a'); } catch (e) { /* falls back to a system serif */ }
    await new Promise(r => setTimeout(r, 30));
    truth = window.Forms.build(window.Forms.TRUE, N, rnd); forms = window.Forms.DISGUISES.map(d => window.Forms.build(d, N, rnd));
    R = window.Renderer(canvas, N, window.Painting.draw(4096), truth, rnd);
    if (!R) { title.querySelector('.go').textContent = 'This needs WebGL 2, which this browser does not have.'; title.classList.remove('hold'); return; }
    fl = window.Flock(N, rnd); fl.swapped = f => R.setRest(f.rot);
    fl.onLaunch = (x, y, z, vx, vy, vz, s) => { if (roof > .12 && s < .34 && mode !== 'leave') R.puff(x, y, z, vx * .3, vy * .3, vz * .3, now, 1.3 + s * 5); else if (mode === 'leave' && s < .06) R.puff(x, y, z, vx * .2, vy * .1, vz * .2, now, 2.5); };
    fl.onLand = (x, y, z, s) => { if (y < 1.2 && s < .5) R.puff(x, y, z, x * .12, .7, z * .12, now, 1 + s * 2); };
    fl.setForm(forms[0]); fl.scatter({ route: ROUTE.wait(), at: 0, homeAt: Infinity, spread: 5, lag: 3.4, radius: 7 }); for (let i = 0; i < 90; i++) fl.step(1 / 30, i / 30, { ro: [0, 0, 0], rd: [0, 1, 0], hit: null, fear: 0, touch: 0, sinceBeat: 9, hawk: 0, eye: [0, 2, 38] });
    lamp.splice(0, 3, ...fl.centre); label(); fit(); draw(); canvas.classList.add('on'); go('wait'); title.classList.remove('hold');
    requestAnimationFrame(t => { last = t; frame(t); });
  }
  boot().catch(e => { console.error(e); title.classList.remove('hold'); title.querySelector('.go').textContent = 'Something went wrong while starting. Reloading may help.'; });
})();
