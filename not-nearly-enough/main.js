// The director: what the hand does, what the squid feels about it, where the camera stands, what gets written.
(() => {
  const { lerp, clamp, ss, mad, sub, mix3, hash, Type, PL, TRIES, M } = NNE, { sin, cos, exp, min, max, abs, hypot, PI, tan, floor } = Math, TAU = PI * 2;
  const glc = document.getElementById('gl'), tc = document.getElementById('type'), say = document.getElementById('say'), g2 = tc.getContext('2d');
  const fail = why => { const d = document.getElementById('plain'); d.style.display = 'grid'; d.textContent = why; tc.style.display = 'none'; };
  let E; try { E = new NNE.Engine(glc); } catch (e) { console.error(e); fail('This squid needs WebGL2 with floating point targets, and this browser would not give it any.'); return; }
  glc.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics driver took the squid away. Reload to get it back.'); });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const score = new NNE.Score(); E.cookEnv(E.envA, false, 0).forEach(f => f());
  const PEN = 1.62, GS = 1.55; // height of the finished line, size of the linkage

  // ---------- the hand ----------
  // The crank does not read position, it reads curvature: only the turning of the pointer's direction counts. Straight strokes do nothing.
  const hand = { x: .5, y: .5, sx: .5, sy: .5, turn: 0, rate: 0, idle: 0, any: false, trail: [], lx: null, ly: null, dir: null, down: false, key: 0 };
  const move = e => {
    const w = innerWidth, h = innerHeight; hand.x = e.clientX / w; hand.y = e.clientY / h; const t = performance.now(); hand.trail.push([e.clientX, e.clientY, t]); if (hand.trail.length > 160) hand.trail.shift();
    if (hand.lx === null) { hand.lx = e.clientX; hand.ly = e.clientY; return; } const dx = e.clientX - hand.lx, dy = e.clientY - hand.ly, d = hypot(dx, dy); if (d < 7) return; const a = Math.atan2(dy, dx);
    if (hand.dir !== null) { let k = a - hand.dir; k -= Math.round(k / TAU) * TAU; if (abs(k) < 1.5) hand.turn += k; } hand.dir = a; hand.lx = e.clientX; hand.ly = e.clientY; hand.any = true;
  };
  addEventListener('pointermove', move);
  addEventListener('pointerdown', e => { hand.down = true; hand.x = e.clientX / innerWidth; hand.y = e.clientY / innerHeight; if (e.pointerType !== 'mouse') { hand.lx = null; hand.dir = null; } score.start(); click(); });
  addEventListener('pointerup', () => { hand.down = false; }); addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('wheel', e => { e.preventDefault(); zoom = clamp(zoom * exp(clamp(e.deltaY, -60, 60) * .0012), .6, 1.3); }, { passive: false });
  addEventListener('keydown', e => { if (e.repeat && e.key !== ' ') return; if (e.key === ' ') { hand.key = 1; score.start(); e.preventDefault(); } else if (e.key === 'Enter') { score.start(); click(true); } else if (e.key === 'm' || e.key === 'M') score.mute(!score.muted); else if (e.key === 'r' || e.key === 'R') restart(); });
  addEventListener('keyup', e => { if (e.key === ' ') hand.key = 0; });

  document.addEventListener('visibilitychange', () => { if (score.ctx) document.hidden ? score.ctx.suspend() : score.ctx.resume(); });

  // ---------- captions ----------
  const cap = { list: [], big: null };
  const write = (text, hold = 6, o = {}) => { for (const c of cap.list) if (!c.out) c.out = clock; cap.list.push({ text, t: clock, hold, ...o }); say.textContent = text; };
  const hush = () => { for (const c of cap.list) if (!c.out) c.out = clock; };

  // ---------- state ----------
  let S, T, clock = 0, q, line, flood, refusals, stage, done, cam, eyes, sunK, bent, splashT, lastRefuse, envQ, seen, holdBack, act, dwell, guard, pre, bodyY, blush, endT, close, zoom = 1;
  function restart() {
    S = new NNE.Squid(); T = 0; q = 0; line = 0; flood = 0; refusals = 0; stage = 'show'; done = new Set(); cam = null; sunK = 0; bent = 1; splashT = -1; lastRefuse = -99; envQ = []; seen = 0; holdBack = 0; act = 0; dwell = 0; guard = 0; pre = 0; bodyY = 3.35; blush = 0; endT = -1; close = 0; zoom = 1; E.sun = [.30, .012, -1];
    eyes = { m: 'sleep', cur: { u: 0, l: 0, p: .1, t: 0, e: 0 }, blink: 2, sac: 0, off: [0, 0] }; cap.list.length = 0; E.clearInk(); hand.turn = 0; hand.any = false; hand.idle = 0; score.bent = 1; if (score.padBus) score.padBus.gain.value = 0;
  }
  const once = (k, f) => { if (!done.has(k)) { done.add(k); f(); } };
  const MOOD = { sleep: [0, 0, .1, 0, 0], wake: [.80, .62, .42, 0, 0], work: [.62, .85, .32, .06, 0], sad: [.36, .80, .40, -.36, 0], want: [1.12, .95, .95, -.10, .3], love: [.62, 1.12, .96, -.14, .5], awe: [1.25, 1.05, 1, 0, .6], squint: [.20, .22, .14, .34, 0], shut: [.03, .04, .5, -.1, 0] };

  // pointer ray against the plane z = zp
  function ray(zp, x = hand.sx, y = hand.sy) { const c = cam, f = c.fwd, tn = tan(c.fov / 2), nx = (x * 2 - 1 + c.sx) * tn * innerWidth / innerHeight, ny = ((1 - y * 2) + c.shift) * tn; const d = [f[0] + c.right[0] * nx + c.up[0] * ny, f[1] + c.right[1] * nx + c.up[1] * ny, f[2] + c.right[2] * nx + c.up[2] * ny], t = clamp((zp - c.eye[2]) / (d[2] || -1e-3), 0, 60); return [c.eye[0] + d[0] * t, c.eye[1] + d[1] * t, c.eye[2] + d[2] * t]; }
  const project = p => { const m = E.VP; if (!m) return [.5, .5]; const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5, .5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5]; };

  // ---------- asking for it back ----------
  const LINES = [['No!', [[62, .5, -3, 1]]], ['I have not had nearly enough of it.', [[57, .16, 0, .5], [60, .16, 0, .6], [64, .30, -1, 1], [60, .2, 0, .6], [62, .16, 0, .7], [59, .16, 0, .6], [60, .22, -1, .8], [55, .2, 0, .4], [53, .45, -4, .8]]],
    ['It is the most beautiful thing I have ever seen in my life.', [[59, .15, 0, .5], [59, .13, 0, .5], [60, .13, 0, .5], [67, .5, 0, 1], [64, .22, 0, .8], [62, .15, 0, .6], [62, .15, 0, .7], [60, .28, 0, .9], [60, .13, 0, .5], [62, .13, 0, .5], [66, .24, 0, .9], [62, .15, 0, .6], [64, .28, 0, .9], [57, .13, 0, .5], [55, .13, 0, .5], [57, .8, -5, 1]]]];
  function refuse() {
    if (clock - lastRefuse < 1.5) return; lastRefuse = clock; const n = refusals++; guard = 1; holdBack = 2.6; const turn = n % 4;
    if (turn < 3) { write(LINES[turn][0], turn === 2 ? 5.5 : 4, { big: true }); score.speak(LINES[turn][1]); score.shing(false); S.jet = max(S.jet, .5); }
    else { hush(); splashT = 0; E.splashInit(); score.splash(); S.jet = 1.2; holdBack = 5; }
    if (n === 3) endT = clock;
  }
  const near = () => { const a = project(S.cellAt([0, -.55])), k = innerWidth / innerHeight; return hypot((a[0] - hand.x) * k, a[1] - hand.y); };
  function click(force) { if (stage === 'cradle' && flood >= 1 && (force || near() < .22)) refuse(); if (stage === 'gift') pre = max(pre, .001); }

  // ---------- one step of the world ----------
  const speedOf = dt => {
    const w = hand.turn / max(dt, 1e-3) / TAU; hand.turn = 0; hand.rate += (clamp(w, -2.4, 2.4) - hand.rate) * (1 - exp(-dt * 5)); if (abs(hand.rate) > .12) hand.idle = 0; else hand.idle += dt;
    if (hand.key) { hand.idle = 0; return 1; } const drift = (T < .5 && stage === 'show') ? .10 * ss(.5, 3, clock) + .16 * ss(5, 8, hand.idle) : .26 * ss(1.5, 4, hand.idle); return abs(hand.rate) > .1 ? hand.rate : lerp(hand.rate, drift, ss(1, 3, hand.idle));
  };

  function step(dt) {
    clock += dt; hand.sx += (hand.x - hand.sx) * (1 - exp(-dt * 6)); hand.sy += (hand.y - hand.sy) * (1 - exp(-dt * 6));
    const raw = speedOf(dt); act += (abs(raw) - act) * (1 - exp(-dt * 3)); const rate = lerp(.40, 1.55, ss(.2, 1.3, act)) * ss(0, .06, act);
    let speed = raw, draw = 0; const arms = S.arms, tw = (a, n, r) => { for (const k in a.tw) a.tw[k] = k === n ? 1 : 0; if (r) a.rate = r; };
    let mood = 'wake', look = null, C;

    if (stage === 'show') {
      T += dt * rate;
      once('title', () => write('Not Nearly Enough of It', 999, { title: true })); if (T > 3.2) once('t0', hush);
      if (T > 8) once('t1', () => write('This is a squid. It is made of hinges.', 4)); if (T > 12) once('t2', () => write('A hinge can only draw a circle.', 4.5)); if (T > 16) once('t3', () => write('It would like a straight line.', 3.6));
      const er = i => Math.round(1 / TRIES[i].err / 10) * 10;
      if (T > 20) once('c0', () => write(`1784. Mr Watt. Nearly.\nOut by 1 part in ${er(0)}.`, 5, { top: true })); if (T > 25) once('c1', () => write(`1801. Mr Evans. Nearly.\nOut by 1 part in ${er(1)}.`, 5, { top: true })); if (T > 30) once('c2', () => write(`Mr Roberts. Nearly.\nOut by 1 part in ${er(2)}.`, 5, { top: true }));
      if (T > 35) once('c3', () => write('Mr Chebyshev. Nearly, nearly,\nnearly, nearly, nearly.', 5.5, { top: true })); if (T > 42) once('c4', () => write('Eight arms. Eighty years.\nNot one straight line.', 6.5, { top: true }));
      if (T < 6.6) mood = 'sleep'; else if (T < 19) mood = 'wake'; else if (T < 42) mood = 'work'; else mood = 'sad'; if (T > 6.6) once('open', () => score.shing(true));
      for (const a of arms) {
        a.uncurl = ss(1.5, 11, T + (a.tent ? -1 : hash(a.k) * 2)) * .8; a.sway = a.k === 0 || a.k === 8 ? -1.15 * (1 - ss(2.2, 7.5, T)) : 0; const t0 = 14 + a.k * .35;
        if (!a.tent) { if (T > 49.5) tw(a, 'hang', 1.1); else if (T > t0) tw(a, 'reach', 1.5); } else if (T > 13) tw(a, 'hang', .8);
      }
      S.machine.forEach(m => { m.rise = ss(12.5 + m.k * .22, 16 + m.k * .22, T) * (1 - ss(50.5 + m.k * .1, 53.5, T)); if (m.rise > .6 && !m.ghost && m.t.want) { m.ghost = true; const W = p => [m.c[0] + m.x[0] * p[0] + m.o[0] * p[1], m.c[2] + m.x[2] * p[0] + m.o[2] * p[1]], [a, b] = m.t.want, d = [b[0] - a[0], b[1] - a[1]], A = W([a[0] - d[0] * .22, a[1] - d[1] * .22]), B = W([b[0] + d[0] * .22, b[1] + d[1] * .22]); E.stroke(A[0], A[1], B[0], B[1], .0045, .30); } });
      draw = ss(18.5, 20, T) * (1 - ss(47, 49, T));
      bodyY = lerp(lerp(3.35, 3.55, ss(12, 17, T)), 2.95, ss(49, 54, T)); S.wave = lerp(.6, 1, ss(5, 12, T)) * lerp(1, .55, ss(48, 53, T));
      if (T > 6.6 && T < 14) look = null; else if (T >= 18 && T < 42) { const k = floor((T - 18) / 2.4) % 8, m = S.machine[[0, 7, 1, 6, 0, 7, 6, 1][k]]; look = m.P ? [m.P[0], 0, m.P[1]] : null; } else if (T >= 42) look = [sin(clock * .3) * 2, -.4, 4.5];
      C = showCam(T);
      if (T > 55) { stage = 'gift'; q = 0; once('g', () => write('1864. A captain of engineers\nsends this.', 7, { top: true })); }
    }

    if (stage === 'gift') { // the linkage hangs from the pointer until the squid can't bear it
      q += dt; mood = 'want'; bodyY += (3.05 - bodyY) * dt; const at = ray(3.4), g = S.g; const drift = ss(9, 15, q) * (hand.idle > 2 ? 1 : 0); const tx = mix3([at[0], at[1] + .1, 3.4], [.1, 2.5, 3.2], drift);
      g.s = GS * .62 * ss(.4, 2.2, q); if (q < .6) g.p = [tx[0], tx[1] + 2.5, tx[2]]; const pv = g.p.slice(); g.p = mix3(g.p, tx, 1 - exp(-dt * 7)); const vx = (g.p[0] - pv[0]) / max(dt, 1e-3); g.sw = (g.sw || 0) + (-clamp(vx * .16, -.7, .7) - (g.sw || 0)) * (1 - exp(-dt * 4)); const a = g.sw + .10 * sin(clock * 2.1); g.x = [cos(a), sin(a), 0]; g.y = [-sin(a), cos(a), 0]; g.z = [0, 0, 1]; g.f = .35 * sin(clock * 1.7);
      look = g.p; if (q > 5.5) once('g2', () => write('Hold it out.', 99, { top: true })); const dx = hypot(g.p[0], (g.p[1] - 2.6)); for (const ar of arms) if (ar.k === 0 || ar.k === 7) { tw(ar, 'curl', 1.4); ar.uncurl = .42 + .10 * sin(clock * 2.3 + ar.k); }
      if ((q > 4.2 && dx < 1.75) || q > 17 || pre > 0) pre += dt; C = giftCam(); if (pre > .55) { stage = 'take'; q = 0; pre = 0; hush(); g.from = g.p.slice(); g.s0 = g.s; g.x0 = g.x.slice(); once('snap', () => { score.snap(); S.jet = 1; }); }
    }

    if (stage === 'take') { // tentacles strike, then it is drawn in
      q += dt; const g = S.g, k = ss(.28, 2.6, q); const home = [0, PEN + PL.y * GS, 1.55]; g.p = mix3(g.from, home, k); g.p[1] += sin(k * PI) * .25; g.s = lerp(g.s0, GS, k); g.x = M.nrm(mix3(g.x0, [1, 0, 0], k)); g.y = M.cross([0, 0, 1], g.x); g.z = [0, 0, 1]; g.f = lerp(g.f, -PL.max, 1 - exp(-dt * 1.8)); look = S.cellAt([0, -.5]); mood = q < 3 ? 'awe' : 'want'; grips(q < .3 ? .05 : 1);
      bodyY += (PEN + PL.y * GS + .98 - bodyY) * (1 - exp(-dt * 1.4)); C = blendCam(giftCam(), lineCam(), ss(1.2, 5.5, q)); if (q > 3.4) once('turn', () => write('Now turn it.', 5)); if (q > 5.2) { stage = 'line'; q = 0; }
    }

    if (stage === 'line') { // your circles, its line
      q += dt; const g = S.g; const kk = ss(0, 1.2, q); if (line < 1) { line = min(1, line + abs(speed) * dt * .30 * kk); g.f = Math.atan(lerp(-1, 1, line * line * (3 - 2 * line)) * tan(PL.max)); score.scratch(clamp(abs(speed), 0, 1)); } else { score.scratch(0); once('hush', () => { hush(); q = 100; }); }
      look = S.cellAt(PL.solve(g.f).D); mood = line < .55 ? 'want' : 'awe'; grips(1); C = lineCam(); bent = 1; speed *= line < 1 ? 1 : .15;
      if (q > 101.7 && line >= 1) { stage = 'flood'; q = 0; score.straight(); envQ = E.cookEnv(E.envB, true, clock); }
      S.machine.forEach(m => m.rise = 0);
    }

    if (stage === 'flood') {
      q += dt; C = lineCam(); look = q < 3 ? [sin(q * 1.4) * 14, PEN, 12] : [sin(clock * .3) * 6, 3, 14]; mood = 'awe'; grips(1); seen = ss(0, 1.5, q); if (q > 1.9) once('dawn', () => score.dawn()); flood = ss(2.0, 9.5, q) * .999 + (q > 9.5 ? .001 : 0); bent = 1 - ss(0, 2, q); speed *= .35; S.g.f = Math.atan(cos(ss(8, 13, q) * PI * .5) * tan(PL.max)); if (q > 12.5) { stage = 'cradle'; q = 0; S.g.ph = 0; flood = 1; }
    }

    if (stage === 'cradle') {
      q += dt; const g = S.g; g.ph = (g.ph || 0) + speed * dt * .5; const swing = sin(g.ph * TAU); g.f = PL.max * swing * .96 * ss(0, 1, q); bent = 0; if (hand.idle < 1) sunK += abs(speed) * dt * .012; sunK = min(1, sunK + dt * .0022);
      const th = (1 - ss(.16, .34, near())) * (hand.any ? 1 : 0) * (1 - ss(.12, .45, abs(hand.rate))); if (clock - lastRefuse > 1.2) { dwell = th > .8 && hand.idle > .5 ? dwell + dt : 0; if (dwell > 1.6 && refusals < 3 && done.has('c8')) { dwell = 0; refuse(); } } holdBack -= dt; guard += ((holdBack > 0 ? 1 : th * .34) - guard) * (1 - exp(-dt * (holdBack > 0 ? 7 : 2.4)));
      const rock = sin(clock * 1.05), side = hand.sx < .5 ? 1 : -1; g.side = lerp(g.side || 0, side, 1 - exp(-dt * 3)); const home = [rock * .10 + g.side * guard * .55, PEN + PL.y * GS + .06 * sin(clock * 2.1) + guard * .42, 1.55 - guard * .42]; const roll = rock * .085 * ss(0, 4, q) + g.side * guard * .42; g.p = home; g.x = [cos(roll), sin(roll), 0]; const yw = g.side * guard * -.55; g.x = M.nrm([cos(roll) * cos(yw), sin(roll), sin(yw)]); g.z = M.nrm(M.cross(g.x, [0, 1, 0])); g.y = M.cross(g.z, g.x);
      const intimate = q > 5.5 && splashT < 0 && !(endT > 0 && clock - endT > 20); close = clamp(close + (intimate ? .13 : -.22) * dt); grips(1); C = lineCam(); bodyY += (PEN + PL.y * GS + .98 + .10 * sin(clock * .8) + guard * .1 - bodyY) * (1 - exp(-dt * 2)); mood = holdBack > 0 ? 'squint' : th > .25 ? 'squint' : (sin(clock * .37) > .86 ? 'shut' : 'love'); look = th > .25 || holdBack > 0 ? ray(9) : S.cellAt([0, -.5]);
      if (q > 7) once('c6', () => write('It is nursing it as if it were its own child.', 7)); if (q > 16) once('c8', () => { if (!refusals) write('Ask for it back.', 999); });
      if (endT > 0) { const e = clock - endT, f = ss(21, 27, e) * (1 - ss(42, 48, e)); if (f > 0) { C = blendCam(lineCam(), penCam(), f); C.lev = f < .02; } if (e > 11) once('e0', () => write('Sir William Thomson, handed a Peaucellier linkage,\nas told by J. J. Sylvester.', 8)); if (e > 21) once('e1', () => write('There is one straight thing inside every squid.', 6)); if (e > 28.5) once('e2', () => write('It is called the pen.', 5)); if (e > 35) once('e3', () => write('It has never seen it.', 8)); }
    }

    // ---------- everything that follows from the above ----------
    blush += ((stage === 'cradle' ? 1 - guard * .5 : flood) - blush) * (1 - exp(-dt * .9)); score.bent = bent;
    if (sunK > 0 || flood > 0) E.sun = [lerp(.30, .42, sunK), lerp(.012, .20, ss(0, 1, sunK)), -1]; if (stage === 'cradle' && !envQ.length && floor(clock / 6) !== S.ck) { S.ck = floor(clock / 6); envQ = E.cookEnv(E.envB, true, clock); }
    if (envQ.length) envQ.shift()(); if (stage === 'flood') while (envQ.length && q > .8) envQ.shift()();
    const back = stage === 'cradle' || stage === 'flood' || stage === 'line' || stage === 'take', rk = stage === 'cradle' ? sin(clock * 1.05) : 0; const slump = ss(49, 54, T) * (back ? 0 : 1) * (stage === 'gift' ? 1 - ss(1, 4, q) : 1);
    S.p = [rk * .16 + (S.g.side || 0) * guard * .3, bodyY + .07 * sin(clock * .9), back ? -.05 : 0]; const yaw = stage === 'show' ? lerp(.35, 0, ss(5, 13, T)) + .12 * sin(clock * .23) * ss(5, 12, T) * (1 - ss(12, 16, T)) : (hand.sx - .5) * .35 + (S.g.side || 0) * guard * -.55 * (stage === 'cradle' ? 1 : 0); S.yaw = lerp(S.yaw || 0, yaw, 1 - exp(-dt * 2.5));
    const nod = slump * .20 + (back ? .05 : 0) + guard * .06; S.face([sin(S.yaw), -nod, cos(S.yaw)], [rk * -.07 * (stage === 'cradle' ? 1 : 0) + .02 * sin(clock * .6), 1, 0]); S.jet *= exp(-dt * 2.2);
    S.update(dt, { speed: speed * (stage === 'show' ? ss(0, 2, clock) : 1), draw, ink: (a, b, c, d, w, k) => E.stroke(a, b, c, d, w, k) }); E.flushInk(); score.turn(S.crank, speed, stage === 'cradle' ? 1 : 0);
    if (hand.any && score.deep) score.deep.gain.value = lerp(.16, .10, flood);
    face(dt, mood, look); siphon(dt);
    if (splashT >= 0) squirt(dt);
    C.dist *= zoom; const k = 1 - exp(-dt * (stage === 'show' && T < 14 ? 3.2 : 2)), px = (hand.sx - .5) * (calm ? .4 : 1), py = (hand.sy - .5) * (calm ? .4 : 1); C.az += px * (C.para ?? .5); C.el = max(C.el + py * .22 * (C.para ?? .5), C.floor ?? .02); if (!cam) cam = { ...C, tgt: C.tgt.slice() };
    for (const f of ['az', 'el', 'dist', 'fov', 'shift', 'sx', 'focus', 'ap']) cam[f] += (C[f] - cam[f]) * k; cam.tgt = mix3(cam.tgt, C.tgt, k); cam.lev = C.lev; const el = cam.lev ? lerp(cam.el, 0, S.lk = min(1, (S.lk || 0) + dt * .5)) : (S.lk = 0, cam.el);
    const eye = [cam.tgt[0] + cam.dist * sin(cam.az) * cos(el), cam.tgt[1] + cam.dist * sin(el), cam.tgt[2] + cam.dist * cos(cam.az) * cos(el)]; if (cam.lev) { eye[1] = lerp(eye[1], PEN, S.lk); cam.tgt[1] = lerp(cam.tgt[1], PEN, S.lk); } cam.eye = eye; const z = M.nrm(sub(eye, cam.tgt)); cam.right = M.nrm(M.cross([0, 1, 0], z)); cam.up = M.cross(z, cam.right); cam.fwd = [-z[0], -z[1], -z[2]];
  }

  // where each gripping arm takes hold of the linkage
  function grips(k) {
    const g = S.g, c = PL.solve(g.f), A = S.arms, set = (i, p, d1, d2, frac, rad, tight, n) => { const a = A[i]; for (const j in a.tw) a.tw[j] = j === 'hold' ? 1 : 0; a.rate = a.tent ? 14 : 2.2; a.aim = { p, d1, d2, n, rad, tight, frac }; };
    const z = g.z, x = g.x, hug = guard;
    set(8, S.cellAt([c.C[0] + .03, c.C[1] - .02], .10), S.d(.55, -.10, 1), mad(mad([0, 0, 0], x, .9), z, .55), .80, .085, .8, z); set(9, S.cellAt([c.O[0] - .03, c.O[1]], .10), S.d(-.55, -.10, 1), mad(mad([0, 0, 0], x, -.9), z, .55), .80, .085, .8, [-z[0], -z[1], -z[2]]);
    if (k < .5) return;
    set(0, S.cellAt([c.A[0] * .5 + .16 - hug * .1, c.A[1] * .5], -.10 + hug * .34), S.d(1, -.05, .55), mad(mad([0, 0, 0], x, 1), [0, 1, 0], lerp(-.55, .1, hug)), lerp(.62, .72, hug), .17, .42, z); set(7, S.cellAt([c.E[0] * .5 - .16 + hug * .1, c.E[1] * .5], -.10 + hug * .34), S.d(-1, -.05, .55), mad(mad([0, 0, 0], x, -1), [0, 1, 0], lerp(-.55, .1, hug)), lerp(.62, .72, hug), .17, .42, [-z[0], -z[1], -z[2]]);
    for (const i of [1, 6]) { const s = i === 1 ? 1 : -1, a = A[i]; if (hug > .5) { set(i, S.cellAt([s * .12, -.62], .22), S.d(s, .1, .4), mad(mad([0, 0, 0], x, s), z, .5), .74, .2, .5, [z[0] * s, z[1] * s, z[2] * s]); a.rate = 4; } else { const n = flood > .2 ? 'bloom' : 'hang'; for (const j in a.tw) a.tw[j] = j === n ? 1 : 0; a.rate = .9; } }
    for (const i of [2, 3, 4, 5]) { const n = flood > .2 ? 'bloom' : 'hang'; for (const j in A[i].tw) A[i].tw[j] = j === n ? 1 : 0; A[i].rate = .8; }
  }

  function face(dt, mood, look) {
    const m = MOOD[mood], c = eyes.cur, k = 1 - exp(-dt * (mood === 'squint' || mood === 'awe' ? 11 : mood === 'wake' && T < 9 ? 2.6 : 5)); c.u += (m[0] - c.u) * k; c.l += (m[1] - c.l) * k; c.p += (m[2] - c.p) * (1 - exp(-dt * 3)); c.t += (m[3] - c.t) * k; c.e += (m[4] - c.e) * (1 - exp(-dt));
    eyes.blink -= dt; if (eyes.blink < -.24) eyes.blink = 2.2 + hash(clock) * 4.5; const b = eyes.blink < 0 && mood !== 'sleep' && mood !== 'awe' ? sin(clamp(-eyes.blink / .24) * PI) : 0; eyes.sac -= dt; if (eyes.sac < 0) { eyes.sac = .4 + hash(clock * 3) * 1.8; eyes.off = [(hash(clock * 5) - .5) * .5, (hash(clock * 7) - .5) * .35]; }
    const e = S.eye; e.up = [c.u * (1 - b), c.u * (1 - b)]; e.lo = [c.l * (1 - b * .8), c.l * (1 - b * .8)]; e.pupil = c.p + .03 * sin(clock * 3.1) * c.p; e.tilt = c.t; e.ember = c.e;
    const to = look || (cam ? ray(8) : [0, 3, 10]); e.lookT = mix3(e.lookT, [to[0] + eyes.off[0], to[1] + eyes.off[1], to[2]], 1 - exp(-dt * 9));
    for (const k2 of [0, 1]) { const s = k2 ? -1 : 1, ax = M.nrm(S.d(sin(s * NNE.EYE.az), NNE.EYE.up, cos(NNE.EYE.az))), C = mad(S.w(0, .05, 0), ax, NNE.EYE.d), d = M.nrm(sub(e.lookT, C)); const a = clamp(M.dot(ax, d), -1, 1), lim = cos(.62); let v = d; if (a < lim) { const pr = M.nrm(sub(d, mad([0, 0, 0], ax, a))); v = mad(mad([0, 0, 0], ax, lim), pr, sin(.62)); } e.dirs[k2] = M.nrm(mix3(e.dirs[k2], v, 1 - exp(-dt * 14))); }
  }
  function siphon(dt) { const to = splashT >= 0 && splashT < 1.6 || (stage === 'cradle' && holdBack > 0) ? sub(cam.eye, S.w(0, -.24, .5)) : S.d(.25 * sin(clock * .4), -.55, 1); S.siphon = M.nrm(mix3(S.siphon, M.nrm(to), 1 - exp(-dt * 6))); }
  function squirt(dt) {
    const p = project(S.w(0, -.24, .85)), n = max(1, Math.round(dt * 60)); if (splashT < 1.15) for (let i = 0; i < n; i++) { const t = splashT, a = clock * 9 + i * 2.4 + sin(clock * 31) * 1.6, f = (1 - t / 1.3), j = [p[0] + cos(a) * .02 * (1 + t * 3), 1 - p[1] + sin(a) * .02 * (1 + t * 3)]; E.splat(j, [cos(a) * 2.6 * f, (sin(a) * 2.2 + .35) * f], .62 * f, .0016 + t * .004, .0008 + t * .0045); if (t > .15 && t < .9) { const b = a * 1.7, r = .10 + t * .55; E.splat([p[0] + cos(b) * r * .6, 1 - p[1] + sin(b) * r], [cos(b) * 1.1, sin(b) * 1.1], .5 * f, .003, .0012 + .006 * hash(clock * 13 + i)); } }
    splashT += dt; E.splashStep(min(dt, 1 / 40), exp(-dt * (splashT < 2.2 ? .12 : .12 + (splashT - 2.2) * .22))); if (splashT > 12) splashT = -1;
  }

  // ---------- cameras ----------
  const key = (t, ks) => { let i = 0; while (i < ks.length - 2 && t > ks[i + 1][0]) i++; const a = ks[i], b = ks[i + 1], f = ss(a[0], b[0], t), n = (x, y) => lerp(x, y, f); return { tgt: mix3(a[1], b[1], f), az: n(a[2], b[2]), el: n(a[3], b[3]), dist: exp(n(Math.log(a[4]), Math.log(b[4]))), fov: n(a[5], b[5]), ap: n(a[6], b[6]), focus: 0, shift: n(a[7] || 0, b[7] || 0), para: n(a[8] ?? .5, b[8] ?? .5), sx: n(a[9] || 0, b[9] || 0) * clamp((innerWidth / innerHeight - 1) * 1.5) }; };
  const wide = () => { const a = innerWidth / innerHeight; return a < 1.25 ? Math.pow(1.25 / a, .85) : 1; };
  function showCam(t) {
    const a = S.arms[1], c = [0, 0, 0]; let n = 0; if (a.cur) for (let i = floor(a.n * .55); i <= a.n; i++) { for (let j = 0; j < 3; j++) c[j] += a.cur[i * 3 + j]; n++; } const coil = n ? c.map(v => v / n) : [2.5, 2.6, 1]; const w = wide();
    const C = key(t, [
      [0, coil, -.38, .10, 1.85, .62, .080, .04, .2, -.30], [2.6, coil, -.30, .12, 2.0, .62, .070, .04, .25, -.28], [10.5, [0, 4.2, 0], .10, .10, 14.2 * w, .62, 0], [14.5, [0, 3.9, 0], .42, .16, 14 * w, .62, 0, 0, .5, -.12],
      [19, [0, 2.2, 0], .30, .42, 13.6 * w, .62, 0, 0, .5, -.22], [27, [0, 1.6, 0], -.55, .50, 13.4 * w, .62, 0, 0, .5, -.24], [34, [0, 1.2, 0], -1.4, .72, 13.6 * w, .62, 0, 0, .5, -.24], [40.5, [0, 0, 0], -2.2, 1.44, 19.6 * w, .62, 0, -.03, .25, -.22], [48.5, [0, 0, 0], -2.6, 1.47, 19.2 * w, .62, 0, -.03, .25, -.22],
      [54.5, [0, 2.85, .4], -TAU, .06, 9.0 * w, .62, 0, 0, .3]]);
    C.focus = hypot(C.dist) - .02; return C;
  }
  const giftCam = () => ({ tgt: [0, 2.85, .4], az: -TAU, el: .06, dist: 9.0 * wide(), fov: .62, shift: 0, sx: 0, focus: 10, ap: 0, para: .3 });
  const lineCam = () => ({ tgt: [0, PEN, 0], az: -TAU, el: 0, dist: (stage === 'cradle' ? lerp(14.8, 9.0, ss(0, 1, close)) : 14.0) * wide(), fov: .62, shift: .60, sx: 0, focus: 10, ap: 0, para: stage === 'cradle' ? .42 : .10, lev: true, floor: 0 });
  const penCam = () => ({ tgt: [S.p[0], S.p[1] + 2.35, 0], az: -TAU - .35, el: .10, dist: 5.6 * wide(), fov: .62, shift: 0, sx: 0, focus: 10, ap: 0, para: .4 });
  const blendCam = (a, b, f) => { const o = { ...b, tgt: mix3(a.tgt, b.tgt, f), lev: f >= .98, floor: 0 }; for (const k of ['az', 'el', 'dist', 'fov', 'shift', 'sx', 'focus', 'ap', 'para']) o[k] = lerp(a[k], b[k], f); return o; };

  // ---------- drawing ----------
  function scene() {
    E.resetBatches(); S.emit(E, cam.eye);
    if (line > 0 && seen < 1 || stage === 'flood') { // the line itself, at the height of your eye, so it is the horizon
      const D = PL.solve(-PL.max).D, a = -abs(D[0]) * GS, b = line < 1 ? PL.solve(S.g.f).D[0] * GS : abs(D[0]) * GS, far = Math.pow(ss(0, 1, seen), 3) * 900, y = PEN - .004, z = 1.47; const r = .0125 * (1 - .75 * ss(.35, .8, flood)); if (flood < .85) S.pin('rod', [(a - far + b + far) / 2, y, z], [1, 0, 0], (b - a) / 2 + far, r, 8, 0, 0);
    }
    const f = flood; return { eye: cam.eye, tgt: cam.tgt, fov: cam.fov, shift: cam.shift, shiftX: cam.sx, key: [-.55, .80, .36], keyCol: mix3([2.5, 2.3, 2.0], [1.5, 1.05, .85], f), shC: [0, 2.2, 0], shR: 7.6, time: clock, envMix: f >= 1 ? 1 : ss(.15, .95, f), blush: blush, penGlow: endT > 0 ? ss(24, 30, clock - endT) * .85 : 0, floorCol: [.515, .590, .640], bgCol: [.515, .590, .640], flood: f, caustic: .075, swell: .55, drawing: stage === 'show', aoRad: .55, aoK: 1 - .35 * f, focus: max(.3, cam.focus), aperture: cam.ap > .003 ? cam.ap : 0, bloomThr: lerp(1.6, 1.25, f), bloomK: lerp(.10, .13, f), exp: lerp(1, 1.06, f), vig: lerp(.42, .28, f), splash: splashT >= 0 ? 1 - ss(9, 12, splashT) : 0, fade: 1 };
  }

  function letter() {
    const w = innerWidth, h = innerHeight, d = min(devicePixelRatio || 1, 2); if (tc.width !== round(w * d) || tc.height !== round(h * d)) { tc.width = round(w * d); tc.height = round(h * d); } g2.setTransform(d, 0, 0, d, 0, 0); g2.clearRect(0, 0, w, h); g2.lineCap = g2.lineJoin = 'round';
    const shade = (x, y) => ss(.21, .17, E.lumAt(x / w, y / h)), ink = (a, x = m, y = h * .9) => `rgba(${mix3([18, 16, 28], [255, 247, 236], shade(x, y)).map(Math.round)},${a})`, tone = (x, y) => ink(.96, x, y), halo = (x, y) => shade(x, y) > .5 ? 'rgba(24,20,30,.22)' : 'rgba(186,199,207,.34)', m = max(20, w * .05), bow = bent * .22;
    for (let i = cap.list.length - 1; i >= 0; i--) {
      const c = cap.list[i], age = clock - c.t; if (!c.out && age > c.hold) c.out = clock; const er = c.out ? clamp((clock - c.out) / .7) : 0; if (er >= 1) { cap.list.splice(i, 1); continue; }
      let u = c.title ? clamp(w / 118, 4.2, 11.5) : c.big ? clamp(w / 210, 2.7, 6.2) : clamp(w / 290, 2.35, 4.3); const lines = Type.wrap(c.text, (w - 2 * m) / u), lh = 10.4 * u; g2.lineWidth = c.title ? max(2, u * .42) : max(1.5, u * .50); 
      let y = c.top ? max(26, h * .075) + 6 * u : h - max(26, h * .075) - (lines.length - 1) * lh; let at = age * (c.big ? 34 : c.title ? 15 : 26) - 2; for (const l of lines) { if (flood <= 0 && !c.title) { const lw = g2.lineWidth; g2.lineWidth = lw * 3.2; Type.draw(g2, l, m, y, u, clamp(at / l.length), bow, er, halo); g2.lineWidth = lw; } Type.draw(g2, l, m, y, u, clamp(at / l.length), bow, er, tone); at -= l.length; y += lh; }
      if (c.title && age > 1.6 && !er) hint(m, h - max(26, h * .075) - lines.length * lh - 1.2 * u, u, age - 1.6, ink);
    }
    // the pointer's own ink
    const now = performance.now(), tr = hand.trail; while (tr.length && now - tr[0][2] > 620) tr.shift(); for (let i = 1; i < tr.length - 1; i++) { // midpoints as knots, so the stroke stays round
      const a = tr[i - 1], b = tr[i], c = tr[i + 1], k = 1 - (now - b[2]) / 620; g2.strokeStyle = ink(1, b[0], b[1]); g2.globalAlpha = k * .75; g2.lineWidth = .8 + 1.7 * k; g2.beginPath(); g2.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); g2.quadraticCurveTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2); g2.stroke();
    } g2.globalAlpha = 1;
    if (hand.any && stage !== 'gift') { const reach = stage === 'cradle' && near() < .22 && splashT < 0; g2.lineWidth = 1.6; g2.strokeStyle = ink(.9, hand.x * w, hand.y * h); g2.beginPath(); g2.arc(hand.x * w, hand.y * h, reach ? 13 : 4.5, 0, TAU); g2.stroke(); }
  }
  const round = Math.round;
  function hint(x, y, u, t, ink) { const r = 3.2 * u; g2.lineWidth = max(1.5, u * .3); g2.strokeStyle = ink(.9, x, y); const a = t * 2.6; g2.beginPath(); g2.arc(x + r, y - r, r, a - min(a, 5.2), a); g2.stroke(); g2.beginPath(); g2.arc(x + r + cos(a) * r, y - r + sin(a) * r, max(2, u * .5), 0, TAU); g2.fillStyle = ink(1, x, y); g2.fill(); g2.lineWidth = max(1.5, u * .26); Type.draw(g2, 'Draw circles.', x + r * 2 + 3 * u, y - r - 1.6 * u, u * .52, clamp(t / 1.2), bent * .22, 0, (a2, b2) => ink(.96, a2, b2)); if (!score.ctx) Type.draw(g2, 'Click for sound.', x + r * 2 + 3 * u + Type.width('Draw circles.  ') * u * .52 + 2 * u, y - r - 1.6 * u, u * .52, clamp(t / 1.2 - 1.4), bent * .22, 0, (a2, b2) => ink(.96, a2, b2)); }

  // ---------- running, at whatever size this machine can manage ----------
  const base = () => min(devicePixelRatio || 1, 1.5); let lv = 1, slow = 0, fast = 0, wait = 0; const LV = [1, .84, .7, .58, .48, .40];
  let patience = 5000;
  function fit(ms) { // drop resolution quickly when frames are late; climb back rarely, and more warily each time it was a mistake
    if (ms > 200) return; wait -= ms; if (wait > 0) return; slow = slow * .94 + (ms > 25 ? .06 : 0); fast = ms < 19 ? fast + ms : max(0, fast - ms * 6);
    if (slow > .55 && lv < LV.length - 1) { lv++; slow = fast = 0; wait = 1500; patience = min(120000, patience * 2.5); } else if (fast > patience && lv > 0) { lv--; slow = fast = 0; wait = 700; }
  }
  const paint = () => { E.scale = LV[lv] * base(); E.resize(innerWidth, innerHeight); E.render(scene()); letter(); };
  restart(); let last = 0, held = false;
  function frame(t) { requestAnimationFrame(frame); if (held) return; const ms = t - last; last = t; fit(ms); step(min(max(ms, 1), 50) / 1000); paint(); }
  requestAnimationFrame(t => { last = t; frame(t); });
  // for stepping the show by hand from the console; ?hold starts it paused
  NNE.test = { hold: v => { held = v; }, step: (n, dt = 1 / 30) => { for (let i = 0; i < n; i++) step(dt); }, paint, spin: r => { hand.turn = r; }, refuse, get state() { return { T, stage, q, line, flood, clock, refusals, lv }; } };
  if (location.search.includes('hold')) held = true;
})();
