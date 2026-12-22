/* The argument itself: typing, thinking, talking back, being eaten. */
'use strict';
(() => {
  const S = Sim.S, $ = id => document.getElementById(id), canvas = $('c'), input = $('in'), live = $('say');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, params = new URLSearchParams(location.search);
  if (params.has('silent')) Sound.mute(true);
  let phase = 'load', raw = '', shown = '', mine = [], queue = [], task = null, claims = 0, spoons = 0, lisp = 0, idle = 0, slow = 1, slowT = 1, shake = 0, proven = 0, scale = 1, clock = 0;
  const fx = { steam: .5, scald: 0, fade: 0, gold: 0, exposure: .80, puff: 0, part: 0 }; let goldT = 0;
  const ptr = { x: .5, y: .5, in: false, down: false, seen: false, still: 0 };

  /* ---------------------------------------------- little coroutines: yield seconds, or a function to wait on */
  const run = g => { task = { g, w: 0 }; };
  function tickTask(dt) { if (!task) return; const t = task; if (typeof t.w === 'function') { if (!t.w()) return; } else if ((t.w -= dt) > 0) return; const r = t.g.next(); if (task !== t) return; if (r.done) task = null; else t.w = r.value || 0; }

  /* ---------------------------------------------- camera */
  const shot = { tilt: .66, dist: 6, az: 0, x: 0, y: .42, z: 0, aper: .9, ease: 2.2 }, now_ = Object.assign({}, shot);
  function frameMain() {
    const a = Scene.size[0] / Scene.size[1], f = 2 * Math.tan(Scene.cam.fov / 2); shot.az = 0; shot.tilt = .66; shot.y = .42; shot.aper = .30; shot.ease = 2.2;
    if (a >= 1) { shot.dist = Math.max(2.74 / f, 4.42 / (f * a)); shot.z = .03; if (a > 1.55) { shot.x = -.50; Object.assign(Scene.bill, { x: -2.10, z: -.02, a: .09, s: 1.13 }); } else { shot.x = -.64; Object.assign(Scene.bill, { x: -2.03, z: .02, a: .07, s: 1 }); } }
    else { shot.dist = Math.max(3.02 / (f * a), 5.4 / f); shot.x = 0; shot.z = -.98; shot.aper *= .5; Object.assign(Scene.bill, { x: -.30, z: -3.28, a: .05, s: 1.18 }); }
    shot0 = shot.dist;
  }
  const wide = w => w / (2 * Math.tan(Scene.cam.fov / 2) * Scene.size[0] / Scene.size[1]); // distance at which w fits across
  let focusT = 6, focusOn = null;
  const frameLeap = () => { const a = Scene.size[0] / Scene.size[1]; Object.assign(shot, { tilt: 1.16, dist: Math.max(4.3, wide(3.1)), x: 0, y: 1.10, z: 0, az: -.10, aper: 1.0, ease: 4.6 }); };
  let shot0 = 6;
  function moveCam(dt) {
    const sp = S.spoon, look = focusOn || (sp.mode === 'hold' && sp.t > .15 ? [sp.x, sp.y, sp.z] : null);
    const e = 1 - Math.exp(-dt * shot.ease); for (const k of ['tilt', 'dist', 'az', 'x', 'y', 'z', 'aper']) now_[k] += (shot[k] - now_[k]) * e;
    const t = clock, m = calm ? 0 : 1, sway = [Math.sin(t * .31) * .012, Math.sin(t * .23 + 1) * .008], px = ptr.seen ? (ptr.x - .5) * .05 : 0, py = ptr.seen ? (ptr.y - .5) * .04 : 0;
    const th = now_.tilt + (sway[1] - py) * m, az = now_.az + (sway[0] + px) * m, d = now_.dist, C = Scene.cam, q = shake * m;
    C.at = [now_.x + Math.sin(t * 41) * q, now_.y + Math.sin(t * 53) * q, now_.z]; C.pos = [C.at[0] + Math.sin(az) * Math.sin(th) * d, C.at[1] + Math.cos(th) * d, C.at[2] + Math.cos(az) * Math.sin(th) * d];
    focusT += ((look ? GLX.V.dot(GLX.V.sub(look, C.pos), GLX.V.norm(GLX.V.sub(C.at, C.pos))) : GLX.V.dot(GLX.V.sub([0, S.level, .1], C.pos), GLX.V.norm(GLX.V.sub(C.at, C.pos)))) - focusT) * (1 - Math.exp(-dt * 7)); C.focus = focusT; C.aper = now_.aper * 5.2; shake *= Math.exp(-dt * 5);
  }

  /* ---------------------------------------------- talking */
  const opts = (extra = {}) => Object.assign({ pool: Sim.pool(), fits: t => Sim.fits(t) && Words.letters(t) <= 40 }, extra);
  function speak(text, o = {}) {
    if (!text) return 0; const n = Sim.say(text, o); live.textContent = text; Sound.say(text, { rate: .07, vol: .45 }); fx.partT = 1; return n;
  }
  /* Whatever it can still manage. */
  const any = f => { const o = opts(), n = letterCount(); return (n > 13 && f(o)) || Words.small(o); };
  const letterCount = () => S.letters.filter(l => /[A-Z]/.test(l.c) && !l.self && !l.gone && !l.dying && l.mode !== 'spoon').length;

  function setLevel() { const q = Math.min(1, letterCount() / 74); S.levelT = letterCount() ? .23 + .27 * Math.min(1, .22 + .80 * q) : .235; }

  /* ---------------------------------------------- typing. Keys wait their turn in one queue: letters, \n to serve, \b to take back */
  function type(ch) {
    if (phase === 'empty') { if (S.levelT < .13 && task === null) refill(); return; }
    if (phase === 'load' || phase === 'pour') return;
    if (phase === 'brew') { if (queue.length < 60) queue.push(ch); return; }
    if (ch === '\n') return serve(); if (ch === '\b') return erase();
    if (lisp && /s/i.test(ch)) { ch = ch === 's' ? 'th' : 'TH'; }
    for (const c of ch) put(c);
  }
  function put(c) {
    if (phase !== 'type') { // a new claim: the soup's last words drift off
      task = null; raw = shown = ''; mine = []; Sim.release(); const I = phase === 'final'; phase = 'type'; S.heatT = Math.max(S.heatT, .42);
      if (I) { frameMain(); S.shy = true; S.selfEdible = false; goldT = 0; const me = S.letters.find(l => l.self); if (me) { me.stand = false; mine = [me]; } typingI = !!me; } else typingI = false;
    }
    const next = raw + c, s = Words.normalize(next), full = typingI ? ('I ' + s).trim() : s, items = Sim.layout(full);
    if (!items) { shake = .02; Sound.play('clink', .3, -.5); Bill.notes(['That is all the plate can hold.', 'Press Enter and let it answer.', '']); return; }
    raw = next; shown = full; const chars = shown.replace(/ /g, '');
    while (mine.length < chars.length) { const i = mine.length, l = Sim.drop(chars[i], items[i].x, items[i].z, claims + 1); mine.push(l); }
    place(items); ptr.still = 9; Bill.live(raw); Sound.play('pen'); S.heatT = Math.min(.6, S.heatT + .008); idle = 0; fx.partT = 1;
  }
  let typingI = false;
  function place(items) {
    let x = 0, z = 0; items.forEach((it, i) => { const l = mine[i]; if (!l || l.gone) return; if (l.mode === 'air') { l.fall.x = it.x; l.fall.z = it.z; } l.target = Object.assign(l.target || { yaw: Math.random() * .1 - .05 }, { x: it.x, z: it.z, k: 26 }); l.sinkT = 0; x = Math.max(x, Math.abs(it.x)); z = Math.max(z, Math.abs(it.z)); });
    S.spoken = { text: shown, used: new Set(mine), box: [x + .12, z + .13] }; for (const l of S.letters) if (l.mode === 'float' && !S.spoken.used.has(l) && Math.abs(l.x) < x + .14 && Math.abs(l.z) < z + .15) l.sinkT = 1;
  }
  function erase() {
    if (phase !== 'type' || !raw) return; raw = raw.slice(0, -1); shown = Words.normalize(raw); if (typingI) shown = ('I ' + shown).trim(); const n = shown.replace(/ /g, '').length;
    while (mine.length > n) { const l = mine.pop(); if (l.self) { mine.push(l); break; } if (l.gone || l.mode === 'spoon') continue; l.mode = 'up'; l.vy = .6; l.target = null; Sim.splash(l.x, l.z, .6, 3); }
    Bill.live(raw); const it = Sim.layout(shown); if (it) place(it); if (!raw && !typingI) { phase = 'listen'; Sim.release(); Bill.live(null); }
  }
  function serve() {
    if (phase === 'type' && raw.trim()) {
      const claim = raw.trim(); claims++; if (lisp) lisp--; if (!lisp) Bill.notes(null); Bill.add(claim, 'no'); idle = 0; phase = 'brew';
      if (typingI && /^(am|m|exist|am here|am real|do exist|am i)[.! ]*$/i.test(claim)) return run(iAm());
      run(brew(claim, mine.filter(l => !l.self && !l.gone), shown));
    } else if (phase === 'listen' || phase === 'speak') { phase = 'brew'; run((function* () { S.heatT = .6; yield .3; speak(Words.answer('', opts()).text); phase = 'speak'; })()); }
  }

  /* ---------------------------------------------- thinking */
  function* brew(claim, letters, full) {
    setLevel(); Sim.thin(letters); S.heatT = Math.min(1, .66 + claims * .05); yield .5; S.heatT = 1; shake = .02;
    for (const l of letters) { l.target = null; l.drift = 9; l.sinkT = 0; } S.spoken = null; S.vortexT = 1; Sound.play('boom'); for (const l of S.letters) if (!letters.includes(l) && l.mode === 'float') { l.sinkT = 1; l.drift = 6; }
    // spread the search over the frames it spends spinning
    const g = Words.anagram(full, 2.6e6); let found = null, done = false; const t0 = clock;
    while (!done || clock - t0 < 1.5) { const f0 = performance.now(); while (!done && performance.now() - f0 < 3.5) { const r = g.next(); if (r.done) { done = true; found = r.value; } } if (clock - t0 > 3.4) break; yield 0; }
    S.vortexT = 0; S.heatT = .72; yield .25;
    const fresh = Words.countOf(full), reply = Words.answer(claim, opts({ fresh }));
    if (reply.kind === 'paradox') { yield* boilOver(); yield* hold(reply.text); return; }
    const jump = claims % 3 === 0 || (claims > 3 && Math.random() < .16);
    if (jump) yield* leapUp(Words.leap(opts({ fits: t => Words.letters(t) <= 9 })));
    const good = found && found.score > 3.4 && Sim.fits(found.text) && letters.filter(l => l.mode === 'float').length === full.replace(/ /g, '').length;
    if (good) {
      speak(found.text, { from: letters.filter(l => l.mode === 'float'), k: 13, stagger: .035 }); Bill.add(found.text.toLowerCase(), '=', { sub: true }); phase = 'speak'; S.heatT = .5;
      yield 4.4 + Words.letters(found.text) * .05;
      if (Math.random() < .3) { yield* hold(Words.smug(opts())); yield 3.2; }
    }
    if (claims >= 7 && claims % 7 === 0) { yield* boilOver(); yield* hold(Words.boil(opts()) || reply.text); return; }
    yield* hold(reply.text);
  }
  function* hold(text) { phase = 'speak'; speak(text || any(Words.idle)); S.heatT = .46; yield 3.2; S.heatT = .33; idle = 0; }

  /* The word leaves the bowl. Time is asked to wait. */
  function* leapUp(word) {
    if (!word) return; frameLeap(); S.heatT = 1; yield .45; focusOn = [0, S.level + .95, -.02];
    const th = shot.tilt; if (!Sim.leap(word, { T: .52, at: [0, S.level + .95, -.02], pitch: th, scale: Math.min(2.3, 1.22 / Math.max(.42, ...Sim.layout(word, 1.25).map(i => Math.abs(i.x)))) })) { focusOn = null; frameMain(); return; }
    live.textContent = word; shake = .05; Sound.play('boom'); yield .34; slowT = .05; shot.dist *= .90; shot.az = .13; shot.ease = .8; Sound.say(word, { rate: .20, pitch: 46, vol: .9 }); yield 2.5; slowT = 1; yield .62; shake = .05; focusOn = null; frameMain(); S.heatT = .7; yield .75;
  }
  function* boilOver() {
    S.heatT = 1.25; S.vortexT = .5; Sound.play('boom'); live.textContent = 'The soup boils over.';
    for (let i = 0; i < 34; i++) { shake = Math.min(.045, .01 + i * .002); S.swellT = Math.min(.10, i * .005); if (i > 9) { for (let j = 0; j < 6; j++) { const a = Math.random() * 6.28, v = .4 + Math.random() * 1.3, r = S.R * (.6 + .38 * Math.random()); Sim.droplet(Math.cos(a) * r, S.level + .08, Math.sin(a) * r, Math.cos(a) * v, 1.2 + Math.random() * 3.1, Math.sin(a) * v, .009 + Math.random() * Math.random() * .035); } S.src.push([Math.random() - .5, Math.random() - .5, .14, .035]); if (i % 4 === 0) Sound.play('burst', Math.random() * 2 - 1); }
      if (i > 14 && i % 3 === 0) { const a = Math.random() * 6.28, n = 4 + Math.random() * 7 | 0; let b = a, w = .055 + Math.random() * .06; for (let k = 0; k < n; k++) { const q = 1.09 + k * .040; b += (Math.random() - .5) * .05; Sim.stain(Math.cos(b) * q, Math.sin(b) * q, w, Math.cos(b), Math.sin(b), 1); w *= .93; } } yield .07; }
    S.swellT = 0; S.vortexT = 0; S.heatT = .5; yield .8;
  }

  /* ---------------------------------------------- eating */
  function press() {
    const s = S.spoon; if (phase === 'empty') { if (task === null) refill(); return; }
    if (phase === 'load' || phase === 'pour' || s.mode === 'dip' || s.mode === 'hold' || s.mode === 'eat') return;
    const p = aimAt(S.level); if (Math.hypot(p[0], p[2]) > S.R + .12) return;
    s.mode = 'dip'; s.t = 0; s.letGo = false; s.tx = p[0]; s.tz = p[2]; s.ty = S.level - .055; Sound.play('scoop');
  }
  const aimAt = h => Scene.pick(ptr.x * 2 - 1, 1 - ptr.y * 2, h);
  function lipsAt(d, down) { const C = Scene.cam, f = Scene.cam.fwd, r = [Math.cos(now_.az), 0, -Math.sin(now_.az)], u = GLX.V.cross(r, f); return [0, 1, 2].map(i => C.pos[i] + f[i] * d - u[i] * down + r[i] * d * .02); }
  function spoonLogic(dt) {
    const s = S.spoon; ptr.still += dt;
    if (s.mode === 'dip') { if (s.t > .20) { Sim.scoop(); s.mode = 'hold'; s.t = 0; s.heat = S.heat; s.got = s.load.length; Sim.splash(s.x, s.z, .8, 4); if (S.shy && Math.random() < .5) Sound.play('clink', .35, s.x); } }
    else if (s.mode === 'hold') {
      const p = lipsAt(now_.dist * .50, now_.dist * .062); [s.tx, s.ty, s.tz] = p; const c = s.t > .35; if (c) s.heat = Math.max(0, s.heat - dt * .36); s.blow = c && s.heat > .30 ? 1 : 0;
      if (Math.random() < dt * 14 * Math.max(0, 1 - s.t * .8)) Sim.droplet(s.x, s.y - .1, s.z, 0, -.2, 0, .012);
      if (s.letGo && s.t > .32) { s.mode = 'eat'; s.t = 0; s.blow = 0; }
    } else if (s.mode === 'eat') { [s.tx, s.ty, s.tz] = lipsAt(now_.dist * .13, now_.dist * .10); if (s.t > .36) swallow(); }
    else if (now_.dist < shot0 * .82 || focusOn) { s.mode = 'rest'; s.tx = 3.1; s.ty = 1.0; s.tz = 2.2; } // out of the close-ups
    else if (ptr.in && !(S.spoken && ptr.still > 2.4)) { // a spoon left alone gets out of the way of the words
      const over = aimAt(S.level + .05), r = Math.hypot(over[0], over[2]); s.mode = r < S.R - .06 ? 'stir' : 'hover';
      if (s.mode === 'stir') { s.tx = over[0]; s.tz = over[2]; const q = Math.max(0, r - (S.R - .34)) / .28; s.ty = S.level + .052 + q * q * .12; if (!s.was && phase !== 'empty') Sound.play('clink', .5, over[0]); s.was = true; }
      else { const h = aimAt(.98); s.tx = h[0]; s.tz = h[2]; s.ty = .98; s.was = false; }
      if (S.levelT < .13) { s.ty = Math.max(s.ty, .42); }
    } else { s.mode = 'rest'; s.tx = 1.52; s.ty = 1.02; s.tz = .92; }
    if (s.mode === 'stir' || s.mode === 'hover' || s.mode === 'rest') { s.liquid = Math.max(0, s.liquid - dt * 5); s.blow = 0; }
    fx.puff += ((s.mode === 'hold' ? Math.max(0, s.heat - .12) * 1.6 : 0) - fx.puff) * (1 - Math.exp(-dt * 5));
  }
  function swallow() {
    const s = S.spoon; s.mode = 'hover'; s.t = 0;
    if (s.heat > .40) { // too soon
      fx.scald = calm ? .35 : 1; lisp = 2; shake = .06; Sound.play('scald'); Sim.unscoop(); Bill.notes(['Too hot. Hold it longer and it cools.', 'Your tongue is burnt. You may thlur a little.', '']);
      if (phase === 'speak' || phase === 'listen') { phase = 'brew'; run((function* () { yield 1.3; yield* hold(any(Words.scald)); })()); } return;
    }
    const eaten = s.load, was = s.load.map(l => l.c); Sound.play('slurp'); s.liquid = 0; s.load = []; for (const l of eaten) { l.gone = true; l.mode = 'out'; } S.letters = S.letters.filter(l => !l.gone); spoons++; idle = 0;
    if (eaten.some(l => l.self)) return emptyPlate();
    setLevel(); const left = letterCount();
    if (left === 0) return finale();
    if (phase === 'speak' || phase === 'listen' || (phase === 'brew' && !task)) {
      const c = was.find(k => /[A-Z]/.test(k) && !Sim.pool()[k]), o = opts();
      let t = null; if (c && left > 12 && Math.random() < .28) t = ['YOU ATE MY LAST _', 'I NEEDED THAT _', 'WHO TOOK MY _?'].sort(() => Math.random() - .5).find(x => Sim.fits(x) && Words.shortfall(x.replace('_', ''), o.pool) === 0);
      if (!was.length && Math.random() < .5) return;
      if (t || left < 34 || Math.random() < .5) { const line = t || (left > 42 ? Words.eaten(o) : left > 7 ? Words.fewer(o) : null) || Words.small(o); phase = 'speak'; run((function* () { yield .5; speak(line); S.heatT = Math.min(.42, S.heatT + .05); yield 3; S.heatT = .30; })()); }
    }
  }

  /* ---------------------------------------------- the last letter */
  function finale() {
    phase = 'brew'; run((function* () {
      Sim.release(); S.heatT = 0; S.shy = true; setLevel(); for (const l of S.letters) if (!l.self) { l.dying = 1.5; l.sinkT = 1; }
      const me = S.letters.find(l => l.self); live.textContent = 'One letter is left: I.'; yield 1.6;
      Object.assign(shot, { tilt: 1.02, dist: Math.max(Math.min(2.7, now_.dist * .5), wide(1.3)), x: 0, y: .30, z: .02, az: -.20, aper: 1.1, ease: .7 }); goldT = 1; me.target = { x: 0, z: .02, yaw: 0, k: 6 }; me.sinkT = 0; me.scale = 1.12; yield 2.2; me.stand = true; Sound.play('gold'); yield 1.2;
      Bill.add('I', '?'); Bill.notes(['One letter left. It cannot doubt that one.', 'Finish its sentence, or finish your soup.', '']); phase = 'final'; yield 5.5; frameMain(); shot.ease = .7; S.selfEdible = true; S.shy = false; me.target.k = 14;
    })());
  }
  function* iAm() { // the one claim it accepts
    S.heatT = .1; yield 1.2; goldT = 1; proven++; Bill.mark('yes'); Bill.total(proven); Sound.say('I AM', { rate: .30, pitch: 58, vol: .7 }); Sound.play('gold'); live.textContent = 'I am. Total true: ' + proven; Object.assign(shot, { tilt: .92, dist: Math.max(Math.min(3.3, now_.dist * .6), wide(1.5)), x: 0, y: .3, z: .02, az: .14, aper: 1.0, ease: .6 });
    Bill.notes(['That one holds.', 'Finish your soup.', '']); yield 6.5; frameMain(); shot.ease = .7; phase = 'speak'; S.selfEdible = true; S.shy = false; finished = true;
  }
  let finished = false;
  function emptyPlate() {
    phase = 'empty'; run((function* () {
      S.letters.forEach(l => { l.dying = .5; }); Sim.release(); S.levelT = .10; S.heatT = 0; goldT = .5; Object.assign(shot, { tilt: .50, dist: Math.max(Math.min(5, now_.dist * 1.05), wide(2.3)), x: 0, y: .2, z: 0, az: 0, aper: .8, ease: .9 }); live.textContent = 'The plate is empty. At the bottom it says: WHAT SOUP?';
      Bill.add('1 soup, eaten', '?'); Bill.notes(['The kitchen has no record of any soup.', 'Press any key for another plate.', '']); yield 6; frameMain(); shot.ease = .8; yield .5;
    })());
  }
  function refill() {
    phase = 'pour'; goldT = 0; claims = 0; spoons = 0; lisp = 0; finished = false; S.selfEdible = false; S.shy = true; Bill.clear(); frameMain();
    run((function* () { // a ladle from above
      Sim.fill(); const all = S.letters; S.letters = []; S.dots = S.dots.filter(d => d.kind === 0); const fats = []; S.levelT = .505;
      for (let i = 0; i < 40; i++) { for (let k = 0; k < 11; k++) { const a = Math.random() * 6.28, r = Math.random() * .06; Sim.droplet(.12 + Math.cos(a) * r, 2.3 + Math.random() * .5, -.1 + Math.sin(a) * r, .0, -2.6, 0, .03 + Math.random() * .03); } S.src.push([.12, -.1, .10, -.03]); Flow.splat(.12, -.1, .2, 0, 0, .2, .7); if (i % 3 === 0) Sound.play('plop', 1.3, 0);
        const n = Math.ceil(all.length / 36); for (const l of all.splice(0, n)) { const r = Math.random() * S.R * .7, a = Math.random() * 6.28; l.mode = 'air'; l.y = S.level + 2.4; l.fall = { x: Math.cos(a) * r, z: Math.sin(a) * r, x0: .12, z0: -.1, yaw0: l.yaw, p0: 3, r0: -2, t: 0, T: .73, y0: S.level + 2.4 }; l.sink = 0; S.letters.push(l); } yield .045; }
      yield .9; fatten(); S.heatT = .6; phase = 'speak'; yield .8; speak('SAY SOMETHING TRUE'); S.heatT = .35;
    })());
  }
  function fatten() { for (let i = 0; i < 40; i++) { const r = Math.sqrt(Math.random()) * .9 * S.R, a = Math.random() * 6.28; S.dots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: .018 + Math.pow(Math.random(), 2.2) * .06, kind: 1, vx: 0, vz: 0 }); } }

  /* ---------------------------------------------- arriving */
  function* arrive() {
    phase = 'intro'; frameMain(); Object.assign(now_, { tilt: 1.22, dist: Math.max(1.75, wide(.8)), az: .55, x: .12, y: .50, z: .10, aper: 1.6 }); Object.assign(shot, now_, { az: .25, dist: Math.max(2, wide(.92)), ease: .5 });
    S.heat = .7; S.heatT = .5; yield 2.3; frameMain(); shot.ease = 1.15; yield 1.0; // framed now, not earlier: the window may have changed size
    phase = 'speak'; speak('SAY SOMETHING TRUE', { stagger: .05 }); S.heatT = .33; yield 2.5; shot.ease = 2.2;
  }

  /* ---------------------------------------------- input */
  function point(e) { ptr.x = e.clientX / innerWidth; ptr.y = e.clientY / innerHeight; ptr.in = true; ptr.seen = true; ptr.still = 0; }
  canvas.addEventListener('pointermove', point);
  canvas.addEventListener('pointerdown', e => { Sound.start(); point(e); canvas.setPointerCapture(e.pointerId); const b = Scene.bill, p = aimAt(0), c = Math.cos(b.a), s = Math.sin(b.a), x = p[0] - b.x, z = p[2] - b.z;
    const onBill = Math.abs(c * x - s * z) < .56 * b.s && Math.abs(s * x + c * z) < .56 * b.h * b.s && Math.hypot(p[0], p[2]) > 1.3; if (e.pointerType === 'mouse' || onBill) { e.preventDefault(); input.focus({ preventScroll: true }); } if (!onBill) { ptr.down = true; press(); } });
  const lift = e => { ptr.down = false; S.spoon.letGo = true; if (e.pointerType !== 'mouse') ptr.in = false; };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift); document.documentElement.addEventListener('mouseleave', () => { ptr.in = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.target === $('mute')) { if (e.key === 'Enter' || e.key === ' ') return; } Sound.start(); input.focus({ preventScroll: true });
    if (e.key === 'Enter') { e.preventDefault(); typed.push('\n'); } else if (e.key === 'Backspace') { e.preventDefault(); typed.push('\b'); }
  });
  input.addEventListener('input', e => { if (e.isComposing) return; const v = input.value.replace(/^\u200b/, ''); input.value = '\u200b'; typed.push(...(e.inputType === 'deleteContentBackward' ? '\b' : e.inputType === 'insertLineBreak' ? '\n' : v.slice(0, 80))); });
  input.addEventListener('compositionend', () => { const v = input.value.replace(/^\u200b/, ''); input.value = '\u200b'; typed.push(...v); });
  const typed = []; let typeGap = 0;
  const muteBtn = $('mute'); const paint = () => { muteBtn.setAttribute('aria-pressed', Sound.muted); muteBtn.textContent = Sound.muted ? 'sound is off' : 'sound is on'; };
  muteBtn.addEventListener('click', () => { Sound.start(); Sound.mute(!Sound.muted); paint(); input.focus({ preventScroll: true }); }); paint();

  Object.assign(S.on, { plop: (s, x) => Sound.play('plop', s, x), pop: (s, x) => Sound.play('pop', s, x), burst: x => Sound.play('burst', x), buzz: (x, on) => Sound.play('buzz', x, on), drip: () => { if (Math.random() < .3) Sound.play('drip'); } });

  /* ---------------------------------------------- the clock */
  let prev = 0, acc = 0, slowFrames = 0, frames = 0, sum = 0, raised = 0;
  function fit() { const dpr = Math.min(devicePixelRatio || 1, 2), cap = Math.sqrt(Math.min(1, 1.9e6 / (innerWidth * innerHeight * dpr * dpr))), k = dpr * cap * scale; const w = Math.max(320, Math.round(innerWidth * k)), h = Math.max(240, Math.round(innerHeight * k)); if (w !== canvas.width || h !== canvas.height) { canvas.width = w; canvas.height = h; Scene.resize(w, h); if (phase !== 'load' && phase !== 'intro' && phase !== 'final' && slowT === 1) { const e = shot.ease; frameMain(); shot.ease = e; } } }
  function frame(dt) {
    clock += dt;
    if (typed.length && (typeGap -= dt) <= 0) { type(typed.shift()); typeGap = typed.length > 14 ? .02 : typed.length > 3 ? .04 : 0; }
    if (queue.length && phase !== 'brew') { const q = queue.splice(0); typed.unshift(...q); }
    tickTask(dt); spoonLogic(dt);
    slow += (slowT - slow) * (1 - Math.exp(-dt * (slowT < slow ? 14 : 9))); const d = dt * slow, n = d > .02 ? 2 : 1; for (let i = 0; i < n; i++) Sim.step(d / n);
    // idle heckling
    if (phase === 'speak' && !task && !S.spoon.load.length) { idle += dt; if (idle > 26 && letterCount() && !finished) { idle = -14; const o = opts(); speak(letterCount() > 24 ? Words.idle(o) || Words.small(o) : Words.small(o)); } }
    fx.partT = S.spoken ? 1 : 0; fx.part += (fx.partT - fx.part) * (1 - Math.exp(-dt * 2)); fx.steam = Math.max(0, .04 + .95 * Math.min(1, S.heat)) * Math.min(1, Math.max(0, (S.level - .13) * 9)); fx.scald *= Math.exp(-dt * 1.5); if (fx.scald < .01) fx.scald = 0; fx.gold += (goldT - fx.gold) * (1 - Math.exp(-dt * .8)); fx.fade = Math.min(1, fx.fade + dt * .8);
    Sound.update(Math.min(1, S.heat) * Math.min(1, S.level * 2), S.spoon.blow ? 1 : 0, slow); if (Bill.dirty) { Bill.draw(); Scene.setBill(Bill.canvas); }
    moveCam(dt); Scene.render(S, fx, d);
  }
  function loop(t) {
    requestAnimationFrame(loop); const ms = t - prev; prev = t; const dt = Math.min(.05, Math.max(.001, ms / 1000)); fit(); frame(dt);
    if (ms < 200 && document.visibilityState === 'visible') { sum += ms; if (++frames === 45) { const a = sum / 45; frames = 0; sum = 0; if (a > 23 && scale > .5) { scale = Math.max(.5, scale * (a > 34 ? .76 : .87)); slowFrames = 0; } else if (a < 17.4 && scale < 1 && ++slowFrames > 9 && raised < 2) { raised++; slowFrames = 0; scale = Math.min(1, scale * 1.12); } } }
  }

  /* ---------------------------------------------- go */
  function fail(m) { document.body.classList.add('sad'); $('msg').textContent = m; }
  (async () => {
    try { if (!Scene.init(canvas)) return fail('This soup needs WebGL2 and your browser says it has none. I doubt that, but here we are.'); } catch (e) { return fail('The kitchen is closed: ' + e.message); }
    Bill.touch(matchMedia('(hover: none)').matches);
    const fonts = Promise.all([['Pen', 'fonts/pen.woff2'], ['Print', 'fonts/print.woff2']].map(async ([n, u]) => { try { document.fonts.add(await new FontFace(n, `url(${u})`).load()); } catch (e) { /* falls back to system type */ } }));
    await Promise.race([fonts, new Promise(r => setTimeout(r, 2500))]);
    const wait = () => new Promise((res, rej) => { const f = () => { try { Scene.ready() ? res() : setTimeout(f, 20); } catch (e) { rej(e); } }; f(); });
    try { await wait(); Bill.draw(); Scene.build(Bill.canvas); } catch (e) { console.error(e); return fail('The kitchen is closed: ' + e.message.slice(0, 300)); }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics card dropped the plate. Reload for another.'); });
    Sim.fill(); S.shy = true; fit(); frameMain(); input.value = '\u200b'; input.focus({ preventScroll: true });
    for (let i = 0; i < 160; i++) Sim.step(1 / 60); S.src.length = 0; for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28, r = 1.5 + Math.random() * .8; Sim.stain(Math.cos(a) * r * 1.2, Math.sin(a) * r * .8, .012 + Math.random() * .035); }
    run(arrive()); $('msg').remove(); document.body.classList.add('on'); requestAnimationFrame(t => { prev = t; loop(t); });
  })();
  window.soup = { S, Sim, Scene, fx, shot, cam: now_, frame, fit, type: t => { for (const c of t) type(c); }, serve, press, ptr, erase, get phase() { return phase; }, get task() { return task; }, get scale() { return scale; }, set scale(v) { scale = v; }, run, boilOver, leapUp, finale, emptyPlate, refill, frameMain, get slow() { return slow; } };
})();
