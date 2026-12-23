// What happens, in order. Each trial is a generator: it changes numbers in S over time and yields when it wants to wait
// (a number of seconds, or a function that returns true when the wait is over).
'use strict';
function Story(C, snd, ui) {
  const S = {
    h: -.1, hx: 0, hz: 0, pos: [0, 0, 0], yaw: 0, yawTo: 0, pitch: 0, bend: 0, swayX: 0, swayY: 0, back: 1, zoom: 1, zx: 0, zy: 0,
    fin: .05, finW: 2, finPh: 0, breath: 0, flat: 1, pap: 1, raise: 0, curl: .1, spread: 1, twitch: 1,
    mimic: 1, guess: 0, blur: 0, rate: 8, cloud: 0, cloudPh: 0, cloudW: 3, pale: 0, feed: 0, dream: 0, poke: new Float32Array(24),
    hide: 1, wet: .1, iri: .2, glow: 0, lid: 0, lidTo: 0, pupil: .1, gaze: [0, 0], eyeAt: [.3, .5], grain: .55,
    caustics: 1, dark: 0, shadow: 0, shadowSoft: 1, ink: 0, vision: 0, exposure: 1, fade: 1, lagT: 1.3, sheets: [null, null],
  };
  const st = { now: 0, last: -99, trial: 0, run: null, wait: 0, wrong: false, stroking: false, mouse: null, held: false, eyeBtn: false, inkT: 0, blink: 3, near: -1, spread: 0, cover: 0, pokes: [] };
  const tw = {}, ease = { io: x => x * x * (3 - 2 * x), out: x => 1 - (1 - x) ** 3, in: x => x * x * x, lin: x => x };
  // Moves S[k] to v over d seconds. A new move replaces the old one; a delayed move waits its turn and then takes over.
  const to = (k, v, d = 1, e = 'io', delay = 0) => { if (d <= 0) { S[k] = v; delete tw[k]; return; } const w = { a: null, v, d, e: ease[e], t: -delay }; if (delay > 0 && tw[k]) tw[k].push(w); else tw[k] = [w]; };
  const say = (a, b) => ui.say(a, b);

  // ── moods ──
  const settle = (d = 2.4) => { to('h', -.12, d); to('flat', 1, d); to('fin', .05, d); to('raise', 0, d * .6); to('curl', .08, d); to('shadow', 0, d); to('wet', .08, d); to('iri', .15, d); to('shadowSoft', .2, d); to('spread', 1.15, d); S.finW = 1.6; };
  const rise = (h = 1.2, d = 1.8) => { to('h', h, d); to('flat', 0, d); to('fin', 1, d); to('curl', .45, d); to('shadow', 1, d); to('wet', 1, d); to('iri', 1, d); to('shadowSoft', 1, d); to('spread', 1, d); to('hide', 0, d * .8); S.finW = 3.4; };
  const startle = (p = 1) => { to('pale', p, .12, 'out'); to('pap', .12, .4); S.lidTo = 1; to('pupil', .75, .15, 'out'); to('raise', .9, .5, 'out'); to('curl', 1, .4); S.finW = 8; st.kick = 1; snd.startle(); };
  const calm = () => { to('pale', 0, .9); to('pupil', .12, 1.6); to('raise', .15, 2); to('curl', .4, 2); S.finW = 3.2; };
  // copies what is behind it: first a blur, then the pattern, then the corrections
  const copy = (d = 3.4) => { S.rate = 7; to('cloud', .75, .5); to('mimic', 1, d * .75, 'lin'); S.blur = 1; to('blur', 0, d * 1.35, 'out', d * .25); to('hide', .97, d, 'io', d * .3); to('pap', st.trial === 1 ? .12 : st.trial === 2 ? .5 : .15, d); snd.crackle(d * 1.3); };
  const doubt = d => { to('cloud', 0, d); to('rate', 14, 1, 'io', 2.5); };
  const uncopy = (d = 1.6) => { S.rate = 9; to('mimic', 0, d, 'lin'); to('hide', 0, d); to('blur', 0, .3); snd.crackle(d); };

  // ── how much of the skin has been put right: a coarse map that grows from wherever it is stroked ──
  const KW = 64, KH = 28, K = new Float32Array(KW * KH), K2 = new Float32Array(KW * KH), cell = [];
  for (let j = 0; j < KH; j++) for (let i = 0; i < KW; i++) {
    const px = (i + .5) / KW * PELT.w - PELT.x, pz = (j + .5) / KH * PELT.h - PELT.z, on = Math.hypot(px / (px > 0 ? 3.9 : 5.7), pz / 2.8) < 1.3 && px < 4.75 || Math.hypot((px - 6.55) / 2, pz / 1.9) < 1.05 || px > 8 && px < 14 && Math.abs(pz) < 2.9;
    cell.push({ l: Anatomy.unpelt(px, pz), on });
  }
  const onN = cell.filter(c => c.on).length;
  const resetK = v => { K.fill(v); C.kGrid.fill(v * 255); st.cover = v; st.spread = 0; };
  const world = l => { const c = Math.cos(S.yaw), s = Math.sin(S.yaw); return [c * l[0] + s * l[2] + S.pos[0], l[1] + S.pos[1], -s * l[0] + c * l[2] + S.pos[2]]; };
  const local = w => { const c = Math.cos(S.yaw), s = Math.sin(S.yaw), x = w[0] - S.pos[0], z = w[2] - S.pos[2]; return [c * x - s * z, w[1] - S.pos[1], s * x + c * z]; };
  const hit = d => { const e = C.cam.eye, y = S.pos[1] + .75, t = (y - e[1]) / d[1]; return local([e[0] + d[0] * t, y, e[2] + d[2] * t]); };
  const bodyAt = l => { const [x, , z] = l; if (x < 4.2 && Math.hypot(x / (x > 0 ? 4.4 : 7), z / 4.1) < 1) return 'body'; if (Math.hypot((x - 5) / 2.1, z / 2.2) < 1) return 'head'; if (x > 6 && x < 11.5 && Math.abs(z) < 2.6 + (x - 6) * .25) return 'arms'; return ''; };
  const eyeW = sd => world([5.18 + .05, .46 + .42, sd * (1.34 + .68)]);
  const rayDist = (p, d) => { const e = C.cam.eye, v = V.sub(p, e), t = V.dot(v, d); return Math.hypot(...V.sub(v, V.mul(d, t))); };

  // ── things sliding underneath ──
  const cache = {}, build = n => cache[n] || (cache[n] = C.load(Sheets[n]()));
  function* slide(d, dir = 1) {
    const from = S.sheets[1] || (S.sheets[0] === st.title ? null : S.sheets[0]), k = d ? ui.fit(d) : 1;
    if (d) Object.assign(d, { k, r: ui.turn(d), x: dir * 44, y: d.z });
    S.sheets = [from || S.sheets[0], d]; if (d) snd.slide(); let t = 0; const T0 = 2.1, z = d ? d.z : 0;
    if (!d) { S.sheets = [null, from]; if (!from) return; snd.slide(); }
    while (t < T0) { t += st.dt; const u = clamp(t / T0), e = 1 - (1 - u) ** 3.2; if (d) { d.x = dir * 44 * (1 - e) - .2; d.r = ui.turn(d) + (1 - e) * .10 * dir; d.y = z + (1 - e) * 1.4; } else { from.x = -.2 - dir * 46 * u * u * u; from.r = ui.turn(from) + u * u * .12; } yield 0; }
    if (d) S.sheets = [null, d]; else S.sheets = [null, null]; if (from && from.own) C.unload(from);
  }
  const idle = s => { const a = st.now; return () => st.now - Math.max(a, st.last) > s && S.zoom < 1.05 && !st.held; };
  const until = (f, s) => { const a = st.now; return () => f() || st.now - Math.max(a, st.last) > s; };

  function* arrive(sheet, line) {
    st.wrong = false; to('vision', 0, .4); to('feed', 0, .5); to('dream', 0, .5); to('glow', 0, .8); to('dark', 0, 1.2); to('ink', 0, 1); to('back', 1, 2);
    if (S.hide > .3) { uncopy(1.1); rise(1.5, 1.2); S.lidTo = 1; yield .7; }
    say(line); snd.trial(st.trial);
    st.sheet = slide(sheet); let first = true;
    for (const r of st.sheet) { if (first && sheet && sheet.x < 14 || first && !sheet) { first = false; startle(); to('h', 2.3, .5, 'out'); } yield r; }
    resetK(0);
    yield 1.0; calm(); rise(1.1, 1.4); yield 1.3;
  }

  const wake = () => { S.lidTo = 1; to('pupil', .12, 1.5); snd.blink(); };
  function* sand(first) {
    st.trial = 0; ui.mark(0);
    if (first) {
      S.guess = 0; resetK(0); Object.assign(S, { mimic: 1, hide: 1, lid: 0 }); S.lidTo = 0; settle(0.01);
      yield 1.4; say('There is a cuttlefish in this picture.'); snd.trial(0);
      yield until(() => st.touched, 4.2);
      wake(); yield 1.9; S.lidTo = 0; yield .16; S.lidTo = 1; yield .9; say('');
    } else {
      yield* arrive(null, 'Trial 1. Sand.');
      S.guess = 0; copy(); yield 1.6; settle(); doubt(2); yield 3.2; S.lidTo = 0; say('Where?'); yield 3.4; wake(); yield 1.6;
    }
    uncopy(1.9); rise(1.3, 2.2); to('cloud', .55, 1.5, 'io', 1); to('pap', .3, 2); snd.reveal(); yield 2.4;
    if (first) st.fadeTitle = 1;
    say('That is the cuttlefish.', first ? 'Touch it. Pinch or scroll to go closer.' : ''); to('cloud', .25, 4);
    yield idle(first ? 6.5 : 8); say('');
  }
  function* chess() {
    st.trial = 1; ui.mark(1);
    yield* arrive(build('chess'), 'Trial 2. A chessboard.');
    S.guess = 0; copy(3); yield 1.6; settle(); doubt(2); yield 3.2; C.remember(0); S.lidTo = 0; snd.hidden(); yield 1.5; say('Very good.'); yield idle(4.5); say('');
  }
  // rug, paper, screensaver and anything of yours: it makes a mistake it cannot see, and somebody has to help
  function* flawed(i, sheet, L) {
    st.trial = i; ui.mark(i);
    yield* arrive(sheet, L.line);
    S.guess = 1; st.wrong = true; copy(3.2); yield 1.6; settle(); doubt(1.5); yield 3.6; S.lidTo = 0; snd.proud(); yield 1.2;
    say(L.flaw); yield idle(3.6);
    if (L.look) { say('Hold its eye to see what it sees.'); S.lidTo = 1; yield until(() => st.seenAt > st.now - .5 || st.cover > .25, 7);
      if (st.cover > .25) yield .1; else if (!(st.seenAt > st.now - .5)) { st.auto = 1; to('vision', 1, 1.5); snd.vision(true); yield 4.4; to('vision', 0, 1); snd.vision(false); st.auto = 0; yield 1.2; } else { yield () => !st.held && !st.eyeBtn; yield 1.2; } }
    if (st.cover < .4) say(L.help, L.how); S.lidTo = 1;
    yield until(() => st.cover > .10, 6.5);
    if (st.cover <= .10) for (let k = 0; k < 7; k++) { const c = cell.map((c, i) => c.on ? i : -1).filter(i => i >= 0); K[c[Math.random() * c.length | 0]] = 2.5; yield .35; }
    { const a = st.now; yield () => st.cover > .5 || st.now - a > 8; } st.spread = 1; say('');
    { const a = st.now; yield () => st.cover > .985 || st.now - a > 6; } K.fill(1); yield .4; C.remember(i === 7 ? 0 : i - 1); st.wrong = false; to('hide', .99, 1); S.lidTo = 0; snd.hidden(); yield 1.6; say(L.done); yield idle(4.6); say('');
  }
  const rug = () => flawed(2, build('rug'), { line: 'Trial 3. A rug.', flaw: 'It is colour-blind. It thinks that went well.', look: true, help: 'Nobody has told it.', how: 'Stroke it where it is wrong.', done: 'There. Now you have lost it.' });
  const paper = () => flawed(3, build('paper'), { line: 'Trial 4. The morning paper.', flaw: 'It cannot read either.', help: 'You could correct the proofs.', how: 'Stroke out the mistakes.', done: 'Still missing.' });
  const saver = () => flawed(4, build('saver'), { line: 'Trial 5. A screensaver.', flaw: 'It is always one second behind.', help: 'It needs to get ahead of itself.', how: 'Stroke it up to speed.', done: 'We may never get the computer back.' });
  const yours = () => flawed(7, st.yours, { line: 'Trial 8. Something of yours.', flaw: 'It is sure this is what it looks like.', help: 'You know this one better than it does.', how: 'Stroke it where it is wrong.', done: 'Lovely. It wants to know if you have any more.' });

  function* mirror() {
    st.trial = 5; ui.mark(5);
    yield* arrive(build('mirror'), 'Trial 6. A mirror.');
    S.guess = 0; say(''); S.rate = 7; to('h', 2.5, 3); to('pap', .1, 2); st.look = 'down'; to('back', .86, 14); yield 1.2;
    to('mimic', .6, 1.4, 'lin'); snd.crackle(2); yield 1.8; to('mimic', 0, .5, 'lin'); to('pale', .5, .15, 'out', .3); yield .9; to('pale', 0, .8); yield .6; // sees somebody
    say('There is nothing to copy but the copy.'); to('mimic', 1, 2); to('feed', 1, 5); S.rate = 13; to('raise', .8, 4); to('curl', .9, 4); to('iri', 1.1, 6); S.finW = 5; snd.feedback(1); yield 6.5; say('');
    yield 8.5; to('cloud', .3, 3); S.finW = 9; to('h', 2.9, 3); yield 2.4;
  }
  function* nothing(jump) {
    st.trial = 6; ui.mark(6); say(''); st.look = '';
    if (jump) { if (S.hide > .3) { uncopy(.8); rise(1.5, .8); S.lidTo = 1; yield .5; } snd.trial(6); }
    startle(.8); snd.ink(); to('ink', 1, .1); st.inkT = 2.6; to('h', 2.2, 1); yield 1.6; to('ink', 5, 2.2, 'in'); to('dark', 1, 1.8); to('back', 1, .2, 'io', 2); yield 2.6;
    S.sheets = [null, null]; to('feed', 0, .1); to('mimic', 0, .1); to('pale', 0, .4); to('cloud', 0, .2); S.guess = 0; S.rate = 2.4; S.lidTo = 0; S.lid = 0; to('raise', 0, 1); to('curl', .5, 2); to('hide', 0, .1); to('wet', 0, .1); to('iri', .5, 1); to('dream', 1, .4); to('caustics', 0, .1); snd.night(); yield 1.8;
    S.finW = 1.7; to('fin', .7, 2); to('h', 1.5, 3); to('ink', 0, 7, 'io'); to('glow', 2.1, 7); say('Trial 7. Nothing.'); yield 6; say('');
    yield 3; say('It is asleep. Cuttlefish dream, and they do it on their skin.'); yield idle(7); say(''); yield 5;
    say('It has never seen a colour.'); yield idle(6); say(''); yield 1.4; say('It has only been them.'); yield idle(7); say(''); yield idle(5);
  }
  function* morning() { // it could be anywhere by now
    st.trial = 0; ui.mark(-1);
    if (S.dark > .5) { to('glow', 0, 3.5); yield 3; } to('fade', 0, 2.4); yield 2.6; for (const s of S.sheets) if (s && s.own) C.unload(s); S.sheets = [null, null];
    st.place = (st.place || 0) + 1; ui.place(st.place); S.dream = 0; S.guess = 0; S.mimic = 1; S.blur = 0; S.hide = 1; S.dark = 0; S.ink = 0; S.caustics = 1; S.glow = 0; S.rate = 60; C.inkStop(); settle(.01); to('pap', 1, .01); S.lid = 0; S.lidTo = 0; snd.trial(0);
    yield .5; S.rate = 8; to('fade', 1, 3); yield 3.2; say('There is a cuttlefish in this picture.', 'Find it, or put something else underneath.'); st.found = false;
    yield until(() => st.found, 45); say(''); wake(); yield 1.2; uncopy(1.6); rise(1.3, 1.8); to('pap', .3, 2); snd.reveal(); yield 3; say(st.found ? 'It was hoping you would not.' : 'It got bored.'); yield 5; say('');
    yield idle(16); ui.place(0);
  }

  const order = [sand, chess, rug, paper, saver, mirror, nothing, yours];
  function* all(from) { for (let i = from; ; ) { const f = order[i]; yield* f(i === from && i === 0 && !st.began ? true : i === 6 && i === from); st.began = true; if (i === 7) { yield* morning(); i = 0; } else if (i === 6) { yield* morning(); i = 0; } else i++; if (i === 0) i = 1; } }
  const go = i => { if (i < 0 || i > 7 || i === 7 && !st.yours) return; st.look = ''; st.began = st.began || i > 0; if (st.title) st.fadeTitle = 1; S.fade < 1 && to('fade', 1, .8); if (S.dark > .5) { to('caustics', 1, 1); S.rate = 8; } if (st.place) { ui.place(0); st.place = 0; }
    if (st.sheet) { const s = S.sheets[1] || (S.sheets[0] === st.title ? null : S.sheets[0]); S.sheets = [null, s]; if (s) { s.x = -.2; s.r = ui.turn(s); s.y = s.z; } } st.run = all(i); st.wait = 0; };
  const start = () => { st.run = all(0); };

  // ── hands ──
  const press = (d, isEye) => {
    st.last = st.now; st.touched = true; if (isEye) { st.held = true; st.seenAt = st.now; snd.vision(true); return 'eye'; }
    const l = hit(d), b = bodyAt(l); if (!b) return ''; if (st.trial === 0 && S.hide > .5) st.found = true; st.stroking = true; st.ray = d; poke(l, 1); return b;
  };
  const poke = (l, s) => { let o = 0, m = -1; for (let i = 0; i < 6; i++) { const a = S.poke[i * 4 + 3] <= 0 ? 99 : S.poke[i * 4 + 2]; if (a > m) { m = a; o = i; } } S.poke.set([l[0], l[2], 0, s], o * 4); snd.touch(s); st.pokes.push(st.now); st.pokes = st.pokes.filter(t => st.now - t < 2.5);
    if (st.pokes.length > 7 && st.trial !== 6 && S.ink < .1) { st.pokes = []; st.inkT = .7; to('ink', 1, .1); startle(.9); snd.ink(); to('h', 2.2, .4, 'out'); to('pale', 0, 1.2, 'io', 1); to('raise', 0, 1.5, 'io', 1); to('pupil', .12, 2, 'io', 1); to('h', S.hide > .5 ? -.12 : 1.2, 2, 'io', 1.4); to('ink', 0, 5, 'io', 2.5); } };
  const drag = d => { st.last = st.now; st.ray = d; const l = hit(d); if (st.stroking && !st.wrong && bodyAt(l) && (!st.lp || Math.hypot(l[0] - st.lp[0], l[2] - st.lp[2]) > 1.3)) { st.lp = l; poke(l, .6); } };
  const release = () => { if (st.held) { st.held = false; snd.vision(false); } st.stroking = false; st.lp = null; snd.purr(0); };

  const step = dt => {
    st.now += dt; st.dt = dt;
    // run the script
    let guard = 0; while (st.run && guard++ < 20) { if (typeof st.wait === 'function') { if (!st.wait()) break; } else if (st.wait > 0) { st.wait -= dt; if (st.wait > 0) break; } const r = st.run.next(); if (r.done) { st.run = null; break; } st.wait = r.value; if (r.value === 0) break; }
    for (const k in tw) { const q = tw[k]; for (const w of q) w.t += dt; while (q.length > 1 && q[1].t >= 0) q.shift(); const w = q[0]; if (w.t < 0) continue; if (w.a === null) w.a = S[k]; const u = clamp(w.t / w.d); S[k] = w.a + (w.v - w.a) * w.e(u); if (u >= 1) { q.shift(); if (!q.length) delete tw[k]; } }
    // vision, by hand
    if (!st.auto) { const v = st.held || st.eyeBtn ? 1 : 0; if (v) { st.last = st.now; st.seenAt = st.now; } if (v || S.vision > 0 && !tw.vision) S.vision = clamp(S.vision + (v ? dt / 1.1 : -dt / .7)); }
    if (st.fadeTitle && st.title) { st.title.guess -= dt / 2.6; if (st.title.guess <= 0) { if (S.sheets[0] === st.title) S.sheets[0] = null; C.unload(st.title); st.title = null; } }
    // life
    const t = st.now, live = 1 - S.flat;
    st.kick = (st.kick || 0) * Math.exp(-dt * 2.2); S.finPh += dt * (S.finW + st.kick * 9); S.cloudPh += dt * S.cloudW;
    S.breath = Math.sin(t * 1.7) * (.6 + .4 * live) + st.kick * 1.5; S.pitch = live * (.015 * Math.sin(t * .8) - .10 * st.kick);
    S.pos[0] = S.hx + live * (.22 * Math.sin(t * .43) + .15 * Math.sin(t * .91)) + st.kick * .9 * Math.sin(t * 9) * .3; S.pos[1] = S.h + live * .13 * Math.sin(t * 1.1); S.pos[2] = S.hz + live * .16 * Math.sin(t * .57 + 1);
    S.yaw = S.yawTo + live * (.05 * Math.sin(t * .37) + .03 * Math.sin(t * .83)); S.bend = live * .5 * Math.sin(t * .6);
    for (let i = 0; i < 6; i++) if (S.poke[i * 4 + 3] > 0) { S.poke[i * 4 + 2] += dt; if (S.poke[i * 4 + 2] > 1.8) S.poke[i * 4 + 3] = 0; }
    // the eye nearest to you, and where it is pointing
    const a = eyeW(1), b = eyeW(-1); st.near = V.dot(V.sub(a, b), V.sub(C.cam.eye, S.pos)) > 0 ? 1 : -1; const E = st.near > 0 ? a : b; st.E = E;
    const e2 = C.project(E); S.eyeAt = [e2[0] * .5 + .5, e2[1] * .5 + .5];
    let target = C.cam.eye; if (st.mouse && st.now - st.mouseAt < 5) { const d = st.mouse, k = (1.2 - C.cam.eye[1]) / d[1]; target = V.add(C.cam.eye, V.mul(d, k * .93)); } if (st.look === 'down') target = [E[0] - 1, -6, E[2] + 1.5];
    const v = local(target), eL = local(E), dv = V.norm(V.sub(v, eL)), az = V.norm([.06, .52, st.near]), ax = V.norm(V.sub([1, 0, 0], V.mul(az, az[0]))), ay = V.mul(V.cross(az, ax), st.near);
    const f = 1 - Math.exp(-dt * 14); const jx = .05 * Math.sin(Math.floor(t * 1.3) * 7.7), gx = clamp(V.dot(dv, ax) * 1.15 + jx, -1, 1), gy = clamp(V.dot(dv, ay) * 1.15, -.8, .9); if (S.lid > .1) { S.gaze[0] += (gx - S.gaze[0]) * f; S.gaze[1] += (gy - S.gaze[1]) * f; }
    st.blink -= dt; if (st.blink < 0) st.blink = 2.5 + Math.random() * 5; const bl = st.blink < .16 ? 0 : 1; S.lid += (S.lidTo * bl - S.lid) * (1 - Math.exp(-dt * (bl ? 9 : 40)));
    // putting it right
    if (st.stroking && st.wrong && st.ray) { let g = 0; for (let i = 0; i < K.length; i++) { const c = cell[i]; if (!c.on) continue; const d = rayDist(world(c.l), st.ray); if (d < 2) { const w = dt * 16 * (1 - d / 2); if (K[i] < 1) g += w; K[i] = Math.min(1.6, K[i] + w); } } snd.purr(clamp(g * 3)); }
    if (st.wrong) { const gr = .6 + 1.9 * st.spread; let n = 0; for (let j = 0; j < KH; j++) for (let i = 0; i < KW; i++) { const k = j * KW + i, c = K[k], s = (K[j * KW + Math.max(0, i - 1)] + K[j * KW + Math.min(KW - 1, i + 1)] + K[Math.max(0, j - 1) * KW + i] + K[Math.min(KH - 1, j + 1) * KW + i]) * .25; K2[k] = Math.min(1.6, c + dt * ((s - c) * (2 + 4.2 * st.spread) + gr * Math.max(0, Math.min(s, 1) - .22) * (1.15 - Math.min(1, c)) * 3)); if (cell[k].on && c > .5) n++; } K.set(K2); st.cover = n / onN; snd.right(st.cover); }
    for (let i = 0; i < K.length; i++) C.kGrid[i] = clamp(K[i]) * 255;
    // ink
    const jets = []; if (st.inkT > 0) { st.inkT -= dt; const p = C.project(world([6.2, -.2, 0])), q = C.project(world([10, .3, 0])), as = C.cam.a, dx = (q[0] - p[0]) * as, dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; for (let i = 0; i < 3; i++) { const an = (Math.random() - .5) * 1.9, c = Math.cos(an), s = Math.sin(an), ux = dx / l * c - dy / l * s, uy = dx / l * s + dy / l * c; jets.push({ x: p[0] * .5 + .5 + (Math.random() - .5) * .03, y: p[1] * .5 + .5 + (Math.random() - .5) * .03, vx: ux * 15 * dt, vy: uy * 15 * dt, r: .03 + Math.random() * .045, d: 17 * dt }); }
      if (st.trial === 6) for (let i = 0; i < 2; i++) { const an = Math.random() * TAU; jets.push({ x: Math.random(), y: Math.random(), vx: Math.cos(an) * 9 * dt, vy: Math.sin(an) * 9 * dt, r: .10 + Math.random() * .08, d: 3.4 * dt * (2.6 - st.inkT) }); } }
    if (S.ink > .002 || jets.length) C.inkStep(Math.min(dt, .033), jets, Math.exp(-dt * .10), t); else if (C.ink.on) C.inkStop();
  };
  return { S, st, step, go, start, press, drag, release, hit, bodyAt, rayDist, build, cache, to };
}
