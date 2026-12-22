(() => {
  const V = DB.V, M = DB.M, { add, sub, mul, mad, dot, cross, norm, len, mix } = V, { R, ERA_H, ERAS, DIM } = DB, { BOT, GROUND, FIRE } = DIM;
  const $ = id => document.getElementById(id), clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, damp = (a, b, k, dt) => lerp(b, a, Math.exp(-k * dt));
  const A = () => DB.audio; // null until the first gesture
  const sound = (name, ...a) => { const s = A(); if (s && s[name]) s[name](...a); };
  const GLOW = [[1, .16, .52], [.22, .50, .62], [1, .50, .13], [1, .86, .66], [.10, .34, .95], [1, .13, .045], [.02, .035, .09]], GAIN = [1, 1.7, 1, 1.5, 1.5, 1.1, 0];
  const cyl = (a, r, y) => [Math.sin(a) * r, y, -Math.cos(a) * r];

  /* ---------- words ---------- */
  const YEAR = [2026, 1755, 1390, -55, -700, -1500, -4000]; // held through each era, spun through the valve between two
  const yearAt = y => { const e = clamp(-y / ERA_H, 0, ERAS), i = Math.min(Math.floor(e), ERAS - 1), f = e - i; return i === ERAS - 1 ? lerp(YEAR[i], YEAR[i + 1], smooth(0, .9, f)) : lerp(YEAR[i], YEAR[i + 1], smooth(.84, 1, f)); };
  const SAY = {
    title: ['adulatory', 'adj. Full of praise. Usually too full.'],
    1: ['“Flattering; full of compliments.”', 'Johnson’s Dictionary. It is set in lead type, so it reads backwards until somebody prints it.'],
    2: ['“Flatereres been the develes norices.”', 'Flatterers are the devil’s wet-nurses, says Chaucer’s parson, and flattery swells a man’s heart.'],
    3: ['“Longe alio pacto gannitu vocis adulant.”', 'Lucretius, on how speech began. The ones doing the adulating are dogs, whimpering over their pups.'],
    4: ['“οὐρῇ μέν ῥ’ ὅ γ’ ἔσηνε.”', 'He wagged his tail. Argos knows who the beggar is, after twenty years. Later the same verb means “to flatter”.'],
    5: ['*ul-', '“Tail”, perhaps. The asterisk marks a word that nobody ever wrote down.'],
    6: ['asterisk', 'From the Greek for “little star”.'],
    dog: ['The etymology is disputed.', 'The dog is not.'],
    stroke: ['', 'Stroke him with your pointer.'],
    pet: ['Six thousand years of flattery,', 'and at the bottom of it somebody was only glad you came.'],
  };
  let sayT = 0, sayOff = 1e9;
  const say = (k, hold = 9) => { const s = SAY[k]; const el = $('say'); el.classList.remove('on'); clearTimeout(sayT); sayT = setTimeout(() => { el.querySelector('b').textContent = s[0]; el.querySelector('b').style.display = s[0] ? '' : 'none'; el.querySelector('span').textContent = s[1]; el.classList.add('on'); }, 450); sayOff = G.t + hold; };

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const hush = () => { clearTimeout(sayT); $('say').classList.remove('on'); };

  /* ---------- state ---------- */
  const G = DB.game = { t: 0, phase: 'title', phaseT: 0, frame: 0, auto: false, idle: 0, hold: false, mx: 0, my: 0, smx: 0, smy: 0, pointerMoved: false };
  const C = G.c = { y: -3.4, vy: 0, a: 0, va: 0, w: .82, vw: 0, contact: true, crouch: 0, vcr: 0, heldFor: 0, sinceLand: 9, step: 0, spin: 0, lampOn: 1, lampD: [0, -.2, -1], rest: 0 };
  G.valves = new Array(ERAS + 1).fill(0); G.passed = 0; G.pulses = []; G.scroll = new Float32Array(16); G.shake = 0; G.tilt = 0; G.lines = 0; G.glad = 0; G.hole = 1;
  const cam = G.cam = { p: [0, 1.5, 6.5], at: [0, -16, -5], fov: 84, up: 0, y: 0, vy: 0, k: 0 };
  const setPhase = p => { G.phase = p; G.phaseT = 0; document.body.dataset.phase = p; };

  const D = G.dog = { pos: [3.35, GROUND, -7.0], yaw: -.9, ph: .17, pz: -.20, pitch: .8, bend: 0, neckP: 0, headP: 0, lookY: 0, tilt: 0, roll: 0, turn: 0, hop: 0, jaw: 0, ears: 0, twitch: 0, tailP: 0, tailC: 0, wagPhase: 0, wagAmp: .5, wag: 0, wiggle: 0, haunch: 1, lay: 0, lid: 0, paw: [[.075, 0, .16], [.075, 0, .16], [.115, 0, .02], [.115, 0, .02]], time: 0, gait: 0, speed: 0, state: 'sit', stateT: 0 };
  // target poses; everything eases towards these
  const POSE = {
    sit: { ph: .185, pz: -.20, pitch: .82, bend: .06, haunch: 1, lay: 0, paw: [[.070, 0, .150], [.070, 0, .150], [.125, 0, .035], [.125, 0, .035]], tailP: 1.55, tailC: -.05 },
    stand: { ph: .50, pz: -.24, pitch: 0, bend: 0, haunch: 0, lay: 0, paw: [[.086, 0, .178], [.086, 0, .178], [.088, 0, -.29], [.088, 0, -.29]], tailP: 0, tailC: .1 },
    bow: { ph: .50, pz: -.26, pitch: -.42, bend: -.12, haunch: 0, lay: .9, paw: [[.10, 0, .40], [.10, 0, .40], [.098, 0, -.30], [.098, 0, -.30]], tailP: .25, tailC: .1 },
    lie: { ph: .135, pz: -.24, pitch: -.02, bend: 0, haunch: 1, lay: 1, paw: [[.085, 0, .40], [.075, 0, .43], [.145, 0, -.04], [.145, 0, -.04]], tailP: 1.35, tailC: -.12 },
  };

  /* ---------- particles ---------- */
  const live = [];
  const spawn = (kind, p, v, size, life, o = {}) => { if (live.length < DB.parts.max) live.push({ kind, p: p.slice(), v: v.slice(), size, life, t: 0, rot: Math.random() * 6, vr: (Math.random() - .5) * 9, ax: Math.random(), s: Math.random(), ...o }); };
  const R1 = (k = 1) => (Math.random() * 2 - 1) * k;
  const DEBRIS = [0, 1, 2, 3, 4, 5];
  function burst(p, e, n, str) { const k = DEBRIS[e]; if (k == null) return; for (let i = 0; i < n; i++) spawn(k, add(p, [R1(.25), R1(.2), R1(.12)]), [R1(.9) * str, 1.2 * str * Math.random(), (.6 + Math.random() * 1.6) * str], (k === 1 ? .075 : k === 5 ? .022 : k === 0 ? .09 : .045) * (.6 + Math.random() * .8), 6, { g: k === 2 ? 1.2 : 7, drag: k === 2 ? 1.6 : .1, wob: k === 2 ? 1 : 0 }); }
  function stepParts(dt) {
    const P = DB.parts; let n = 0;
    const era = clamp(Math.floor(-C.y / ERA_H), 0, 6);
    if (era === 0 && G.phase !== 'title' || G.phase === 'title') { if (Math.random() < dt * 9) { const a = Math.random() * 6.283; spawn(7, cyl(a, 2 + Math.random() * 5.6, C.y - 9 + R1(6)), [R1(.2), .9 + Math.random() * 1.3, R1(.2)], .05 + Math.random() * .10, 9, { g: 0, vr: R1(.7), rot: R1(.3), wob: 1 }); } }
    if (G.near && Math.random() < dt * 26) spawn(6, add(FIRE, [R1(.2), .1, R1(.2)]), [R1(.35), 1.1 + Math.random() * 1.7, R1(.35)], .010 + Math.random() * .012, 1.6 + Math.random() * 2.2, { g: -.25, drag: .25, wob: 1.6 });
    for (let i = live.length - 1; i >= 0; i--) { const q = live[i]; q.t += dt; if (q.t > q.life) { live.splice(i, 1); continue; } q.v[1] -= q.g * dt; if (q.drag) for (let k = 0; k < 3; k++) q.v[k] *= Math.exp(-q.drag * dt); if (q.wob) { q.v[0] += Math.sin(q.t * 2.3 + q.s * 40) * q.wob * dt * .8; q.v[2] += Math.cos(q.t * 1.9 + q.s * 70) * q.wob * dt * .8; } q.p = mad(q.p, q.v, dt); q.rot += q.vr * dt; if (q.kind < 6) { const r = Math.hypot(q.p[0], q.p[2]); if (r > R - .1 && q.p[1] > BOT) { q.p[0] *= (R - .1) / r; q.p[2] *= (R - .1) / r; q.v[0] *= -.4; q.v[2] *= -.4; } } }
    for (const q of live) { const f = q.kind >= 6 ? smooth(0, .4, q.t) * (1 - smooth(q.life * .5, q.life, q.t)) : 1; P.pos.set([q.p[0], q.p[1], q.p[2], q.size * (q.kind === 7 ? f : 1)], n * 4); P.kind.set([q.kind, q.rot, q.ax * 6, q.kind >= 6 ? f : q.s], n * 4); n++; }
    P.n = n;
  }

  /* ---------- climbing ---------- */
  const thump = (y, amp) => { G.pulses.push({ y, r: 0, a: amp }); if (G.pulses.length > 4) G.pulses.shift(); };
  function kick() { C.vw = 4.9; C.contact = false; C.vcr -= 1.6; sound('kick'); burst(cyl(C.a, R - .15, C.y - .25), clamp(Math.floor(-C.y / ERA_H), 0, 5), 5, .8); }
  function land(v) { C.contact = true; C.sinceLand = 0; C.w = .82; C.vw = 0; C.vcr += Math.min(v, 6) * .75; G.shake = Math.min(1, v * .16); const e = clamp(Math.floor(-C.y / ERA_H), 0, 5); thump(C.y - .3, clamp(v / 5, .25, 1)); sound('land', clamp(v / 5, .2, 1), e); burst(cyl(C.a, R - .15, C.y - .25), e, 4 + Math.round(v * 1.8), .7 + v * .16); }
  function climb(dt) {
    const hold = G.hold || G.autoHold, inShaft = C.y > BOT + .2, slow = G.tilt > .15 ? .62 : 1;
    C.heldFor = hold ? C.heldFor + dt : Math.max(0, C.heldFor - dt * 2);
    const vmax = (inShaft ? lerp(2.6, 3.7, smooth(2, 12, C.heldFor)) : lerp(3.6, 6.8, smooth(1, 7, C.heldFor))) * slow;
    const nearB = Math.min(...G.valves.map((_, i) => Math.abs(C.y + ERA_H * (i + 1))));
    if (inShaft) {
      if (C.contact) {
        C.sinceLand += dt; if (hold && C.sinceLand > .10) kick(); else C.vy = damp(C.vy, 0, 14, dt);
        const aT = clamp(G.smx * .95, -.85, .85) * smooth(1, 8, nearB) * smooth(0, 14, C.y - BOT), d = aT - C.a; if (Math.abs(d) > .02 && C.sinceLand > .3 && !hold) { const s = clamp(d, -1, 1) * 1.1 * dt; C.a += s; C.step += Math.abs(s) * 9; } C.va *= .8;
      } else {
        C.vw -= 5.1 * dt * (hold ? 1 : 1.5); C.w += C.vw * dt; C.vy = damp(C.vy, hold ? -vmax : 0, hold ? 2.6 : 5, dt);
        const aT = clamp(G.smx * .95, -.85, .85) * smooth(1, 8, nearB) * smooth(0, 14, C.y - BOT); C.va = damp(C.va, clamp((aT - C.a) * 1.7, -.7, .7), 3, dt); C.a += C.va * dt;
        if (C.w <= .82 && C.vw < 0) land(-C.vw + Math.abs(C.vy) * .25);
      }
    } else { // nothing left to kick
      if (C.contact) { C.contact = false; C.vw = .5; }
      C.a = damp(C.a, 0, 1.5, dt); C.vw += ((2.0 - C.w) * 1.1 - C.vw * .35) * dt; C.w += C.vw * dt; C.vy = damp(C.vy, hold ? -vmax : -.25, 1.8, dt); C.spin += dt * .16;
      const h = C.y - (GROUND + .97); if (h < 9) C.vy = Math.max(C.vy, -(.5 + h * .62));
      if (h <= .01) { C.y = GROUND + .97; C.vy = 0; sound('touchdown'); setPhase('meet'); D.state = 'greet'; D.stateT = 0; }
    }
    C.y += C.vy * dt; C.crouch += C.vcr * dt; C.vcr += (-C.crouch * 90 - C.vcr * 13) * dt;
    sound('rope', Math.abs(C.vy), hold);
    // the valve above shuts once you are through
    for (let i = 0; i < ERAS; i++) if (G.passed === i && C.y < -ERA_H * (i + 1) - 2.2) {
      G.passed = i + 1;
      if (i < ERAS - 1) { G.shutting = { i, t: 0, lub: false, dub: false }; sound('era', i + 1); hush(); setTimeout(() => say(i + 1, 10), 2900); }
      else { sound('outside'); hush(); setTimeout(() => say(6, 7), 500); }
    }
    if (G.shutting) { const s = G.shutting; s.t += dt; const k = clamp((s.t - .35) / 1.15); G.valves[s.i] = k * k * (3 - 2 * k) * (1 - .05 * Math.exp(-Math.max(s.t - 1.5, 0) * 7) * Math.sin(Math.max(s.t - 1.5, 0) * 30) * (s.t > 1.5 ? 1 : 0)); if (!s.lub && s.t > .95) { s.lub = true; sound('valve', 0); thump(-ERA_H * (s.i + 1), .7); } if (!s.dub && s.t > 1.42) { s.dub = true; sound('valve', 1); thump(-ERA_H * (s.i + 1), 1.2); G.shake = .8; } if (s.t > 3.1) { G.valves[s.i] = 1; G.shutting = null; } }
    G.tilt = damp(G.tilt, G.shutting && G.shutting.t < 2.5 ? 1 : 0, G.shutting && G.shutting.t < 2.5 ? 3.2 : 1.9, dt);
  }

  /* ---------- the man's pose ---------- */
  const man = G.man = { hands: [[0, 0, 0], [0, 0, 0]], feet: [{}, {}], elbow: [[0, 0, 0], [0, 0, 0]], knee: [[0, 0, 0], [0, 0, 0]] };
  function manOnRope() {
    const f = [Math.sin(C.a), 0, -Math.cos(C.a)], x = [Math.cos(C.a), 0, Math.sin(C.a)]; // towards the wall, and to its right
    const P = cyl(C.a, R - C.w, C.y), up = [0, 1, 0], at = (r, u, w) => add(P, add(mul(x, r), add(mul(up, u), mul(f, w))));
    const out = BOT - C.y > 0 ? smooth(0, 5, BOT - C.y) : 0, air = clamp((C.w - .82) / 1.1), spin = C.spin * out;
    man.pos = P; man.yaw = Math.PI - C.a + Math.sin(C.spin * 1.3) * 1.5 * out; man.pitch = lerp(-.42 - air * .16 + C.crouch * .5, -.34, out); man.roll = -C.va * .25; man.chest = lerp(.16, .12, out) + C.crouch * .3; man.twist = .10;
    const Lf = man.lampLocal || [0, 0, 1]; man.headY = clamp(Math.atan2(Lf[0], Lf[2]), -1, 1) * .8; man.headP = clamp(-Math.asin(clamp(Lf[1], -1, 1)) - man.pitch - man.chest, -.7, .9) * .75; man.headR = 0;
    const cr = clamp(C.crouch, -.25, .3);
    // feet: planted while touching, tucked and swinging in the air, dangling outside
    const swing = C.contact ? 1 : clamp(1 - air * 1.5 + (C.vw < 0 ? .25 : 0)), reach = C.w - .085;
    const st = Math.sin(C.step), ct = Math.cos(C.step);
    [1, -1].forEach((s, i) => { // model +x is on the viewer's left when he faces the wall
      const r = -s * (.145 + .02 * s), plant = at(r + (C.contact ? s * st * .05 : 0), -.10 + (i ? .10 : -.06) + (C.contact ? Math.max(0, s * ct) * .07 * clamp(Math.abs(C.va) * 5) : 0), reach);
      const tuck = at(r * 1.1, -.50 + (i ? .07 : 0) + cr, .36 + .10 * Math.sin(G.t * 2 + i)), dang = add(P, M.rot(M.axis(up, man.yaw), [s * .12, -.72 + Math.sin(G.t * 1.1 + i * 2.4) * .06, .30 + Math.sin(G.t * .9 + i * 2) * .10]));
      const p = mix(mix(tuck, plant, swing), dang, out), k = swing * (1 - out); const fw = M.rot(M.axis(up, man.yaw), [0, 0, 1]);
      man.feet[i] = { p, toe: norm(mix(mix(fw, [0, -.35, 0], .4), add(up, mul(f, .12)), k)), up: norm(mix(up, mul(f, -1), k)) }; man.knee[i] = norm(add(mix(fw, [0, .9, 0], .4), mul(x, -s * .22 * (1 - out))));
    });
    const bk = M.axis(up, man.yaw), loc = v => add(P, M.rot(bk, v)); const ropeUp = ropeAt(.62);
    man.hands[0] = mix(ropeUp, loc([.02, .60, .20]), .15); man.hands[1] = loc([-.20, -.12 + .04 * Math.sin(G.t * 9) * clamp(-C.vy * .3), .02 - .06 * clamp(-C.vy * .3)]);
    man.elbow[0] = M.rot(bk, [.7, -.7, .1]); man.elbow[1] = M.rot(bk, [-.8, -.2, -.6]);
    return out;
  }
  const rope = new Float32Array(64 * 4);
  const ropeAt = h => { const P = cyl(C.a, R - C.w, C.y); return add(P, [0, h + .05, 0].map((v, i) => i === 1 ? v : 0)).map((v, i) => i === 1 ? v : v + (cyl(C.a * .97, R - lerp(C.w, .75, .05), 0)[i] - cyl(C.a, R - C.w, 0)[i]) * h); };
  function buildRope() { // tail first, then the harness, then up to the lip, so it is one unbroken strand
    const H = man.harness, run = -C.y, up = Math.min(46, -C.y + .2), h0 = man.palmR; let k = 0; const put = (p, l) => rope.set([p[0], p[1], p[2], l], k++ * 4);
    for (let i = 18; i >= 0; i--) { const l = 30 * Math.pow(i / 18, 3), sw = Math.sin(l * .55 - G.t * 1.9) * .10 * smooth(0, 6, l) + Math.sin(l * 1.3 - G.t * 3.1) * .03 * smooth(0, 2, l); put([h0[0] + sw, Math.max(h0[1] - l, GROUND + .03), h0[2] + sw * .6], run - l - .3); }
    put(H, run);
    for (let i = 1; i < 45; i++) { const h = up * Math.pow(i / 44, 2), e = Math.exp(-h / 16), a = C.a * Math.exp(-h / 30), wv = Math.sin(h * 1.7 - G.t * 7) * .035 * Math.exp(-h * .12) * clamp(Math.abs(C.vy) * .25) * smooth(.2, 1.6, h), w = lerp(.62, C.w - .17, e) + wv; put(mix(H, cyl(a + wv * .05, R - w, H[1] + h), clamp(h / .4)), run + h); }
    return rope;
  }

  /* ---------- on the ground ---------- */
  const FACE = [.90, 0, .43];
  function manOnGround(dt) {
    const t = G.phaseT, kneel = G.kneel = damp(G.kneel || 0, G.phase === 'meet' && t < 3.4 ? 0 : 1, 2.2, dt), base = [0, GROUND, -7.0];
    man.yaw = damp(man.yaw, Math.atan2(FACE[0], FACE[2]) + (G.phase === 'meet' ? clamp(D.lookSide || 0, -.6, .6) : 0), 2.4, dt); const rot = M.axis([0, 1, 0], man.yaw), loc = v => add(base, M.rot(rot, v));
    const br = Math.sin(G.t * 1.6) * .006; man.pos = loc([0, lerp(.955, .50, kneel) + br, 0]); const lean = G.lean = damp(G.lean || 0, G.phase === 'end' && G.phaseT > 2 ? 1 : 0, .9, dt); man.pitch = lerp(0, .12, kneel) + lean * .16; man.roll = 0; man.chest = lerp(.02, .20, kneel) + lean * .30; man.twist = lerp(0, -.05, kneel);
    const L = M.rot({ r: M.axis([0, 1, 0], -man.yaw).r, t: [0, 0, 0] }, norm(sub(G.phase === 'end' && G.lookUp > .5 ? [6, BOT, -20] : D.headAt || [1, GROUND + .6, -7], man.head || base)));
    man.headY = damp(man.headY, clamp(Math.atan2(L[0], L[2]), -.9, .9), 4, dt); man.headP = damp(man.headP, clamp(-Math.asin(L[1]) - man.pitch - man.chest, -.9, .8), 4, dt);
    man.feet[0] = { p: loc(mix([.12, .085, .02], [.13, .085, .36], kneel)), toe: M.rot(rot, [.12, 0, 1]), up: [0, 1, 0] }; man.feet[1] = { p: loc(mix([-.12, .085, .02], [-.12, .11, -.42], kneel)), toe: M.rot(rot, mix([-.12, 0, 1], [0, -.95, -.25], kneel)), up: M.rot(rot, mix([0, 1, 0], [0, .1, -1], kneel)) };
    man.knee[0] = M.rot(rot, [.12, .3, 1]); man.knee[1] = M.rot(rot, [-.1, -.35, 1]);
    // the near hand strokes the dog where the pointer is
    const restL = loc(mix([.30, .84, .06], [.17, .60, .40], kneel)), restR = loc(mix([-.30, .84, .06], [-.16, .52, .30], kneel)); const pet = G.petK = damp(G.petK || 0, G.petting || G.phase === 'end' ? 1 : 0, 5, dt); if (G.phase === 'end' && D.spine) G.petAt = mix(G.petAt || D.spine[3], add(D.spine[3], [0, .02 + .01 * Math.sin(G.t * 1.1), 0]), 1 - Math.exp(-1.5 * dt));
    man.handL = man.handL || restL; man.handR = man.handR || restR; const goal = G.petAt && pet > .01 ? mix(restR, G.petAt, pet) : restR; man.handL = mix(man.handL, restL, 1 - Math.exp(-14 * dt)); man.handR = mix(man.handR, goal, 1 - Math.exp(-14 * dt)); man.hands[0] = man.handL; man.hands[1] = man.handR;
    man.elbow[0] = M.rot(rot, [.7, -.5, -.2]); man.elbow[1] = M.rot(rot, [-.8, -.3, -.5]);
  }

  /* ---------- the dog's mind ---------- */
  function dogThink(dt) {
    D.time = G.t; D.stateT += dt; const h = C.y - GROUND; const mp = man.head || [0, C.y, -7]; let pose = 'sit', gait = 0, wagA = .35, wagF = 7, wig = 0, ears = 0, jaw = 0, hop = 0, lookAt = mp, rate = 5;
    const go = (to, sp, turnK = 6) => { const d = sub(to, D.pos), L = Math.hypot(d[0], d[2]); if (L > .04) { const y = Math.atan2(d[0], d[2]); let dy = ((y - D.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; D.yaw += clamp(dy, -1, 1) * Math.min(1, turnK * dt); D.turn = damp(D.turn, clamp(dy, -1, 1), 6, dt); const s = Math.min(sp, L * 5) * clamp(1 - Math.abs(dy) * .35, .25, 1); D.speed = damp(D.speed, s, 8, dt); D.pos = mad(D.pos, [Math.sin(D.yaw), 0, Math.cos(D.yaw)], D.speed * dt); } else D.speed = damp(D.speed, 0, 10, dt); return L; };
    const face = (y, k) => { let dy = ((y - D.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; D.yaw += dy * Math.min(1, k * dt); D.turn = damp(D.turn, clamp(dy, -1, 1), 6, dt); };
    if (D.state === 'sit') {
      const ex = smooth(34, 12, h); wagA = lerp(.38, 1.0, ex); wagF = lerp(6.5, 13, ex); wig = ex * .6; jaw = ex; D.speed = damp(D.speed, 0, 8, dt);
      if (h < 24) { pose = 'stand'; const k = Math.sin(G.t * 5.2); hop = Math.max(0, k) * .07 * ex; const side = Math.sin(G.t * .9) * .9; go([1.6 + side, GROUND, -6.2 + Math.cos(G.t * .9) * .5], 1.3 * ex, 3); if (Math.sin(G.t * .7) > .2) face(Math.atan2(-D.pos[0], -7 - D.pos[2]), 3); if (!D.barked || G.t - D.barked > 2.4) { if (h < 20) { D.barked = G.t; sound('bark', clamp(1 - h / 26, .2, 1)); D.barkT = .25; } } }
    }
    if (D.state === 'greet') { // two laps round the man, then the bow
      const t = D.stateT; pose = 'stand'; wagA = 1.15; wagF = 14; wig = 1; jaw = 1; ears = .5;
      if (t < 4.1) { const a = 1.2 - t * 2.5, r = 1.25 + .2 * Math.sin(t * 3); go([Math.sin(a) * r, GROUND, -7 + Math.cos(a) * r], 3.3, 9); D.lookSide = Math.atan2(D.pos[0], D.pos[2] + 7) - Math.atan2(FACE[0], FACE[2]); }
      else { const L = go([.80, GROUND, -6.60], 2.0, 7); if (L < .25 || t > 6) face(-.80, 6); if (t > 5.0) { pose = 'bow'; } if (t > 6.6) { D.state = 'front'; D.stateT = 0; setPhase('pet'); say('dog', 8); } }
    }
    if (D.state === 'front') {
      D.speed = damp(D.speed, 0, 10, dt); const to = [.66, GROUND, -6.60]; D.pos = mix(D.pos, to, 1 - Math.exp(-3 * dt)); face(-.80, 5); const g = G.petK || 0;
      pose = G.glad > .25 ? 'sit' : 'stand'; wagA = lerp(.95, 1.15, g); wagF = lerp(9, 14, g); wig = pose === 'sit' ? .35 : .9; ears = lerp(.15, 1, g); jaw = lerp(.9, .35, g); D.lidT = G.petting ? .55 + .45 * smooth(.3, .9, G.glad) : 0;
      if (D.stateT > 7 && G.glad < .2 && !G.told) { G.told = true; say('stroke', 6); }
      if (G.petting) { G.glad += dt / 15; sound('pet', G.glad); } if (G.glad > 1 || D.stateT > 60) { D.state = 'sleep'; D.stateT = 0; G.petting = false; setPhase('end'); say('pet', 11); sound('sleep'); }
    }
    if (D.state === 'sleep') { pose = 'lie'; const t = D.stateT; rate = 2.2; D.pos = mix(D.pos, [.60, GROUND, -6.44], 1 - Math.exp(-1.5 * dt)); face(-.95, 1.6); wagA = lerp(.55, .14, smooth(0, 16, t)); wagF = lerp(6, 2.0, smooth(0, 14, t)); ears = .85; D.lidT = smooth(1.5, 5, t); lookAt = null; }
    const P = POSE[pose]; for (const k of ['ph', 'pz', 'pitch', 'bend', 'haunch', 'lay', 'tailP', 'tailC']) D[k] = damp(D[k], P[k], rate, dt);
    gait = clamp(D.speed / 1.1); D.gait += dt * (4 + D.speed * 5.2) * (gait > .05 ? 1 : 0); const run = clamp((D.speed - 1.6) / 1.2);
    P.paw.forEach((q, i) => { const front = i < 2, left = i % 2 === 0; const ph = D.gait + (run > .5 ? (front ? 0 : 2.4) + (left ? 0 : .6) : (front === left ? 0 : Math.PI)); const s = Math.sin(ph), c = Math.cos(ph); const tx = [q[0], q[1] + Math.max(0, c) * lerp(.07, .13, run) * gait + (hop > 0 && front ? hop * 1.6 : 0), q[2] + s * lerp(.12, .22, run) * gait]; for (let k = 0; k < 3; k++) D.paw[i][k] = damp(D.paw[i][k], tx[k], gait > .1 ? 24 : 9, dt); });
    D.hop = damp(D.hop, hop + Math.abs(Math.sin(D.gait)) * .05 * run + (D.barkT > 0 ? .02 : 0), 16, dt); D.barkT = Math.max(0, (D.barkT || 0) - dt);
    D.wagAmp = damp(D.wagAmp, wagA, 3, dt); D.wagF = damp(D.wagF || 7, wagF, 3, dt); const pw = D.wagPhase; D.wagPhase += D.wagF * dt; D.wag = Math.sin(D.wagPhase + .4); D.wiggle = damp(D.wiggle, wig, 3, dt); if (pose === 'lie' || pose === 'sit') { if (Math.floor(pw / Math.PI) !== Math.floor(D.wagPhase / Math.PI)) sound('tail', D.wagAmp, h); }
    D.ears = damp(D.ears, ears, 5, dt); D.jaw = damp(D.jaw, D.barkT > 0 ? 2.2 : jaw, D.barkT > 0 ? 30 : 6, dt); D.lid = damp(D.lid, Math.max(D.lidT || 0, Math.sin(G.t * .83) > .992 ? 1 : 0), 9, dt); D.twitch = Math.sin(G.t * 1.3) > .93 ? 1 : 0;
    // look at the man
    const pb = -D.pitch - D.bend; if (lookAt) { const o = D.headAt || add(D.pos, [0, .7, 0]), d = norm(sub(lookAt, o)), y = Math.atan2(d[0], d[2]); let dy = ((y - D.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; D.lookY = damp(D.lookY, clamp(dy, -1.25, 1.25), 6, dt); const want = Math.asin(clamp(d[1], -1, 1)); const tot = clamp(want + pb, -1.5, 1.35); D.neckP = damp(D.neckP, tot * .5, 7, dt); D.headP = damp(D.headP, tot * .5, 7, dt); D.tilt = damp(D.tilt, G.tiltT > G.t ? .42 : 0, 6, dt); }
    else { D.lookY = damp(D.lookY, .25, 2, dt); D.neckP = damp(D.neckP, -.62, 1.6, dt); D.headP = damp(D.headP, .50, 1.6, dt); D.tilt = damp(D.tilt, .12, 2, dt); }
  }

  /* ---------- camera ---------- */
  // back, side angle, height, look height, fov
  const RIG = [[8.4, .26, 3.6, -2.3, 56], [6.6, -.66, 1.3, -.7, 52], [7.4, .58, -2.1, .8, 50], [12.4, -.16, 2.4, -1.0, 44], [6.6, .72, .4, -.3, 50], [7.4, -.25, 5.2, -4.6, 60]];
  function rig(y) { const f = clamp(-y / ERA_H - .5, 0, ERAS - 1.001), i = Math.floor(f), t = smooth(.18, .82, f - i); return RIG[i].map((v, k) => lerp(v, RIG[Math.min(i + 1, ERAS - 1)][k], t)); }
  function shaftCam(P) {
    const q = rig(C.y), a = C.a * .55 + q[1] + G.smx * -.10, back = [-Math.sin(a), 0, Math.cos(a)]; let p = mad(cyl(C.a * .8, R - 1.0, 0), back, q[0]); const r = Math.hypot(p[0], p[2]), m = R - 1.5; if (r > m) { p[0] *= m / r; p[2] *= m / r; } p[1] = cam.y + q[2] - G.smy * 1.1;
    return { p, at: [P[0] * .9, cam.y + q[3], P[2] * .9 - .3], fov: q[4] };
  }
  const mixCam = (a, b, k) => ({ p: mix(a.p, b.p, k), at: mix(a.at, b.at, k), fov: lerp(a.fov, b.fov, k) });
  function camera(dt) {
    const P = cyl(C.a, R - C.w, C.y); cam.vy += ((C.y - cam.y) * 14 - cam.vy * 6.2) * dt; cam.y += cam.vy * dt;
    let s; const t = G.t;
    const title = { p: [Math.sin(t * .07) * .7, 1.5 + Math.sin(t * .11) * .3, 6.4], at: [Math.sin(t * .07) * .7 * .3, 1.5 - 13.3, 6.4 - 10.0], fov: 84 };
    if (G.phase === 'title') { s = title; s.p = add(s.p, [G.smx * .5, 0, G.smy * .3]); }
    else {
      s = shaftCam(P); if (G.phase === 'shaft') { const k = smooth(0, 3.2, G.phaseT); if (k < 1) s = mixCam(title, s, k); }
      if (G.tilt > .001 && G.phase === 'shaft') { const yb = -ERA_H * G.passed; const up = { p: [Math.sin(C.a + .5) * 1.2, Math.min(yb - 9.3, C.y - 3.8), 3.6], at: [0, yb, -3.9], fov: 76 }; s = mixCam(s, up, smooth(0, 1, G.tilt)); }
      const out = smooth(4, -13, C.y - BOT); if (out > 0) { // out in the open: swing round below him, then look down at the fire
        const h = C.y - GROUND, k = smooth(74, 30, h), a = .9 - k * 1.5 + G.smx * .35, d = lerp(12.5, 5.2, k); const o = { p: add(P, [Math.sin(a) * d, lerp(-8.5, 7.0, smooth(54, 30, h)) - G.smy * 1.2, Math.cos(a) * d]), at: add(P, [0, lerp(4.4, -6.0, smooth(56, 31, h)), 0]), fov: lerp(70, 56, k) };
        const near = { p: [-1.1 + G.smx * .5, GROUND + 1.5 - G.smy * .2, -1.6], at: [1.0, GROUND + 1.5 + Math.max(0, h - 1) * .78, -7.4], fov: 50 }; const n = smooth(17, 3, h); s = mixCam(s, o, out); if (n > 0) { s = mixCam(s, near, n); s.at[1] += n * (1 - n) * 13; }
      }
      if (G.phase === 'meet' || G.phase === 'pet' || G.phase === 'end') {
        const near = { p: [-1.1 + G.smx * .5, GROUND + 1.5 - G.smy * .2, -1.6], at: [1.0, GROUND + 1.5, -7.4], fov: 50 }, close = { p: [.30 + G.smx * .35, GROUND + .92 - G.smy * .18, -4.05], at: [.66, GROUND + .64, -7.0], fov: 41 }; s = near;
        G.closeK = damp(G.closeK || 0, G.phase === 'meet' && G.phaseT < 3.6 ? 0 : 1, 1.1, dt); s = mixCam(near, close, smooth(0, 1, G.closeK));
        if (G.phase === 'end') { const e = G.phaseT; G.lookUp = smooth(6.5, 10, e) * (1 - smooth(17, 21.5, e)); const sky = { p: [.4, GROUND + .75, -3.7], at: [.35, GROUND + 9, -5.35], fov: 62 }, last = { p: [-.25 + G.smx * .4, GROUND + .80 - G.smy * .15, -3.0], at: [.72, GROUND + 1.52, -7.2], fov: 52 }; s = mixCam(close, last, smooth(16, 22, e)); s = mixCam(s, sky, G.lookUp); }
      }
    }
    G.shake *= Math.exp(-6 * dt); const sh = calm ? 0 : G.shake * .06; s.p = add(s.p, [Math.sin(t * 41) * sh, Math.sin(t * 53) * sh, 0]); G.camNow = s; return s;
  }

  /* ---------- pointer in the world ---------- */
  const ray = (S, x, y) => { const a = innerWidth / innerHeight, m = S.m; return norm(add(add(mul(m[0], x * a * S.tan), mul(m[1], y * S.tan)), m[2])); };
  function aimLamp(S, dt) {
    const d = ray(S, G.smx, G.smy), o = S.cam; let hit;
    if (C.y > BOT + 1) { const a = d[0] * d[0] + d[2] * d[2], b = o[0] * d[0] + o[2] * d[2], c = o[0] * o[0] + o[2] * o[2] - R * R; const t = Math.min(40, (-b + Math.sqrt(Math.max(b * b - a * c, 0))) / Math.max(a, 1e-4)); hit = mad(o, d, t); } else { const t = d[1] < -.02 ? Math.min(90, (GROUND - o[1]) / d[1]) : 60; hit = mad(o, d, t); }
    const L = man.lamp || cyl(C.a, R - C.w, C.y + .7); let w = norm(sub(hit, L)); const f = [Math.sin(C.a), 0, -Math.cos(C.a)]; if (C.y > BOT + 1) { const k = dot(w, f); if (k < .25) w = norm(mad(w, f, .25 - k)); } if (G.tilt > .3) w = norm([w[0] * .3, 1, w[2] * .3 + .25]);
    C.lampD = norm(mix(C.lampD, w, 1 - Math.exp(-9 * dt))); const inv = M.axis([0, 1, 0], -(man.yaw || Math.PI)); man.lampLocal = M.rot(inv, C.lampD); C.lampOn = damp(C.lampOn, G.phase === 'pet' || G.phase === 'end' || (G.phase === 'meet' && G.phaseT > 1.2) ? 0 : 1, 6, dt);
  }
  function petting(S, dt) {
    G.petting = false; if (G.phase !== 'pet' || !D.spine) return; const auto = G.auto || G.idle > 7; const d = auto ? null : ray(S, G.mx, G.my), o = S.cam; let best = 1e9, at = null, tt = 0;
    if (auto) { const u = (.5 + .5 * Math.sin(G.t * 1.5)) * 3.2, i = Math.floor(u); at = mix(D.spine[i], D.spine[i + 1], u - i); best = 0; }
    else for (let i = 0; i < 5; i++) for (let k = 0; k < 6; k++) { const q = mix(D.spine[i], D.spine[i + 1], k / 6), v = sub(q, o), s = dot(v, d), e = len(sub(v, mul(d, s))); if (e < best) { best = e; at = q; } }
    if (best < .27) { G.petting = true; const g = add(at, [0, .045 + .012 * Math.sin(G.t * 9), 0]); G.petAt = G.petAt ? mix(G.petAt, g, 1 - Math.exp(-10 * dt)) : g; }
  }

  /* ---------- step ---------- */
  // Canis Major, from its real coordinates, hung where the last shot can see it
  const STARS = [[6.752, -16.72, -1.46], [6.378, -17.96, 1.98], [7.063, -15.63, 4.1], [7.14, -26.39, 1.83], [6.977, -28.97, 1.5], [7.402, -29.3, 2.45], [7.05, -23.83, 3.0], [6.338, -30.06, 3.0], [6.611, -19.26, 3.95], [7.028, -27.93, 3.5], [6.903, -12.04, 4.1]];
  const starDirs = new Float32Array(44); { const c = [6.87, -21.8], F = norm([.30, .40, -1]), X = norm(cross(F, [0, 1, 0])), Y = cross(X, F); STARS.forEach(([ra, de, m], i) => { const x = -(ra - c[0]) * 15 * Math.cos(de * Math.PI / 180), y = de - c[1], k = Math.PI / 180 * .92; const d = norm(add(F, add(mul(X, Math.tan(x * k)), mul(Y, Math.tan(y * k))))); starDirs.set([...d, clamp((4.4 - m) / 3.2, .12, 1.8)], i * 4); }); }
  const caps = new Float32Array(96), pulse = new Float32Array(16);
  const SCROLL = Array.from({ length: 12 }, (_, i) => ({ o: (i * .381) % 1, v: (i & 1 ? 1 : -1) * (.018 + .02 * ((i * 7) % 5) / 5) }));

  G.step = dt => {
    G.t += dt; G.phaseT += dt; G.frame++; const t = G.t;
    G.idle = G.hold ? 0 : G.idle + dt;
    G.auto = G.idle > 10 && G.phase !== 'title'; G.autoHold = G.auto && (G.phase === 'shaft') && Math.sin(t * .55) > -.45 ;
    if (G.auto) { G.mx = Math.sin(t * .31) * .55; G.my = Math.sin(t * .23) * .3; }
    G.smx = damp(G.smx, G.mx, 5, dt); G.smy = damp(G.smy, G.my, 5, dt);
    if (G.phase === 'shaft') climb(dt); else if (G.phase === 'title') { C.crouch = Math.sin(t * 1.3) * .012; }
    const onRope = G.phase === 'title' || G.phase === 'shaft'; if (onRope) manOnRope(); else manOnGround(dt);
    G.near = C.y < BOT - 8; const manB = DB.poseMan(man);
    const outside = C.y < BOT + 30; if (outside) dogThink(dt); const dogB = outside ? DB.poseDog(D) : null;
    const s = camera(dt); const m = DB.render.look(s.p, s.at), tan = Math.tan(s.fov * Math.PI / 360) * lerp(1.42, 1, smooth(.5, 1.2, innerWidth / innerHeight)); const S = G.S = { cam: s.p, m, tan, time: t, frame: G.frame & 63 };
    aimLamp(S, dt); petting(S, dt); if (G.t > sayOff) { $('say').classList.remove('on'); sayOff = 1e9; }
    if (G.phase === 'end') { const e = G.phaseT; if (e > 11.3 && !G.lastLub) { G.lastLub = true; G.final = 0; sound('valve', 0); } if (e > 11.95 && !G.lastDub) { G.lastDub = true; sound('valve', 1); sound('last'); } if (G.lastLub) { G.final = clamp((e - 10.75) / 1.25); G.valves[ERAS - 1] = smooth(0, 1, G.final); G.hole = 1 - smooth(12.3, 15.2, e); } G.lines = smooth(19.5, 27, e); if (e > 24 && !G.carded) { G.carded = true; document.body.classList.add('card'); } }
    stepParts(dt);
    for (const p of G.pulses) { p.r += dt * 11; p.a *= Math.exp(-dt * 1.25); } pulse.fill(0); G.pulses.forEach((p, i) => pulse.set([p.y, p.r, p.a, 0], i * 4));
    for (let i = 0; i < 16; i++) { const q = SCROLL[DB.rowOf[i]]; G.scroll[i] = Math.floor((q.o + t * q.v) * 256) / 256 % 1; }
    const cl = [...man.caps, ...(dogB ? D.caps : [])].slice(0, 12); cl.forEach(([a, b, r], i) => { caps.set([...a, r], i * 8); caps.set([...b, r], i * 8 + 4); });
    // light on the figures
    const e = clamp(Math.floor(-C.y / ERA_H), 0, 5), inS = C.y > BOT, yt = -ERA_H * e - 1.15, dT = Math.max(yt - C.y, 0), dB = Math.max(C.y + ERA_H * (e + 1) - 1.15, 0), gl_ = GLOW[e], f = [Math.sin(C.a), 0, -Math.cos(C.a)], lit = C.lampOn * clamp(1.6 / (.6 + C.w));
    const o = inS ? 0 : 1, fade = inS ? 1 : Math.exp((C.y - BOT) * .12), flick = 1 + .10 * Math.sin(t * 11) + .08 * Math.sin(t * 17.3 + 1) + .07 * Math.sin(t * 29);
    const vA = G.phase === 'end' && G.lastLub ? ERAS - 1 : G.shutting ? G.shutting.i : Math.min(G.passed, ERAS - 1) - 1;
    const bd = norm([.25, -.80, -.55]), bo = [-4, -3 * ERA_H - 1, 5.5], bv = sub(man.pos, bo), sun = inS && e === 3 ? 1 - smooth(1.7, 2.9, len(sub(bv, mul(bd, dot(bv, bd))))) : 0;
    S.u = {
      uLamp: man.lamp, uLampD: C.lampD, uLampI: C.lampOn, uScroll: G.scroll, uPulse: pulse, uValve: [vA >= 0 ? -ERA_H * (vA + 1) + (vA === ERAS - 1 ? 1.85 : 0) : 0, vA >= 0 ? G.valves[vA] : 0, vA >= 1 ? -ERA_H * vA : 0, vA >= 1 ? G.valves[vA - 1] : 0],
      uCaps: caps, uNCap: cl.length, uMan: man.pos, uDogStar: starDirs, uLines: G.lines, uFire: flick, uHole: G.hole,
      uKeyD: norm(mix(add([0, 1, 0], mul(f, -.35)), mul(bd, -1), sun)), uKeyC: add(mul(gl_, fade * GAIN[e] * 9 / (1 + dT * .30 + dT * dT * .012)), mul([1, .88, .66], sun * 9)), uBncD: norm(add(f, [0, -.15, 0])), uBncC: add(mul([1, .85, .65], lit * 1.5 * (1 - o)), mul(gl_, .9 * fade * GAIN[e])),
      uAmbU: inS ? mul(gl_, .22 * GAIN[e]) : [.070 + .08 * G.hole * fade, .100, .185], uAmbD: inS ? mul(GLOW[Math.min(e + 1, 6)], .10 + .5 / (1 + dB * .2)) : [.020, .014, .012], uOut: o, uLid: D.lid,
    };
    S.man = manB; if (dogB && len(sub(D.pos, s.p)) < 60) { S.dog = dogB; S.fur = len(sub(D.pos, s.p)) < 9 ? 20 : 8; }
    S.rope = onRope ? buildRope() : null; S.zone = s.p[1] < BOT ? 2 : s.p[1] < BOT + 62 ? 1 : 0; S.nearGround = s.p[1] < GROUND + 80; S.exp = 1.0; S.fade = G.fade == null ? 1 : G.fade; S.bloom = .15;
    // year
    let y = yearAt(C.y); y = Math.round(y / (y < -900 ? 100 : 1)) * (y < -900 ? 100 : 1); const ytxt = y >= 0 ? `${y || 1}` : `${-y} BC`; if (ytxt !== G.ytxt) { G.ytxt = ytxt; $('year').textContent = ytxt; }
    sound('tick', dt, C.y, G);
    return S;
  };

  G.start = () => { if (G.phase !== 'title') return; setPhase('shaft'); sound('start'); C.heldFor = 0; cam.y = C.y; cam.vy = 0; say('title', 7); };
  G.jump = y => { C.y = y; cam.y = y; cam.vy = 0; C.vy = 0; G.passed = clamp(Math.floor((-y - 2.2) / ERA_H), 0, ERAS); G.valves.fill(0); for (let i = 0; i < Math.min(G.passed, ERAS - 1); i++) G.valves[i] = 1; G.shutting = null; if (G.phase === 'title') { setPhase('shaft'); G.phaseT = 9; } };

  /* ---------- page ---------- */
  const canvas = $('c'); let W = 0, H = 0, q = 1, cap = 1, slow = 0, fast = 0;
  function size() { const dpr = Math.min(devicePixelRatio || 1, 1.5); W = Math.max(2, Math.round(innerWidth * dpr)); H = Math.max(2, Math.round(innerHeight * dpr)); canvas.width = W; canvas.height = H; DB.render.resize(W * q, H * q); }
  function quality(ms) { // drop resolution when frames are late, creep back when they are not
    if (ms > 24) { slow += ms; fast = 0; } else { fast += ms; slow = Math.max(0, slow - ms * .5); }
    const floor = clamp(Math.sqrt(260000 / (W * H)), .42, 1); if (slow > 500 && q > floor) { cap = Math.max(floor, q - .02); q = Math.max(floor, q * .86); slow = 0; size(); } else if (q < cap - .01) { if (fast > 2200) { fast = 0; q = Math.min(cap, q * 1.15); size(); } } else if (fast > 15000 && cap < 1) { fast = 0; cap = Math.min(1, cap * 1.12); }
  }
  let last = 0; const loop = now => { requestAnimationFrame(loop); const ms = Math.min(now - last, 250); last = now; if (document.hidden || !G.ready) return; quality(ms); let dt = Math.min(ms / 1000, .1); const n = Math.max(1, Math.ceil(dt / .034)); for (let i = 0; i < n - 1; i++) G.step(dt / n); DB.render.frame(G.step(dt / n)); };
  const input = e => { G.idle = 0; if (e && e.clientX != null) { G.mx = e.clientX / innerWidth * 2 - 1; G.my = 1 - e.clientY / innerHeight * 2; } };
  const press = () => { if (!G.ready) return; if (DB.startAudio) DB.startAudio(); sound('unlock'); if (G.phase === 'title') G.start(); G.hold = true; if (C.y < BOT && G.phase !== 'title' && !G.petting && G.t - (G.called || -9) > 2) { G.called = G.t; sound('whistle'); G.tiltT = G.t + 1.7; if (D.state === 'sit') { D.barked = G.t; setTimeout(() => { D.barkT = .25; sound('bark', clamp(1 - (C.y - GROUND) / 90, .12, .8)); }, 1100); } } };
  G.press = press;
  function listen() {
    addEventListener('pointermove', input, { passive: true }); addEventListener('pointerdown', e => { if (e.target.closest('button')) return; input(e); press(); }); const up = () => { G.hold = false; G.idle = 0; }; addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up);
    addEventListener('keydown', e => { if (e.repeat) return; if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'Enter') { if (e.target.closest && e.target.closest('button')) return; e.preventDefault(); input(); press(); } if (e.code === 'KeyM') mute(); }); addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'Enter') up(); });
    addEventListener('contextmenu', e => e.preventDefault()); addEventListener('resize', size); $('mute').onclick = mute; $('again').onclick = () => location.reload();
    document.addEventListener('visibilitychange', () => sound('hidden', document.hidden));
  }
  const mute = () => { const m = !document.body.classList.contains('muted'); document.body.classList.toggle('muted', m); $('mute').textContent = m ? 'sound off' : 'sound on'; $('mute').setAttribute('aria-pressed', m); sound('mute', m); };

  DB.boot = async () => {
    const fail = t => { $('load').textContent = t; };
    if (!DB.initGL(canvas)) return fail('This needs WebGL2 with float render targets, and this browser does not have it.');
    try {
      const bar = v => { $('load').style.setProperty('--p', v); };
      await Promise.all(['DB Fell', 'DB Black', 'DB BlackBold', 'DB Roman', 'DB Greek', 'DB Neon', 'DB Mono', 'DB Garamond'].map(f => document.fonts.load(`40px "${f}"`, 'AΑ')).concat(document.fonts.load('italic 40px "DB Fell"'), document.fonts.load('italic 40px "DB Garamond"')));
      DB.bakeNoise(); DB.render.init(); DB.initBodies(); DB.initOutside(); DB.render.layers = [DB.drawBodies, DB.drawOutside]; Object.assign(DB.render.P, { body: DB.bodyP, fur: DB.furP });
      const bodies = DB.buildBodies(); await DB.bakeStrata(p => bar(p * .8)); await bodies; bar(.92);
      const t0 = performance.now(); while (!DB.render.programsReady() && performance.now() - t0 < 20000) await new Promise(r => setTimeout(r, 40));
      size(); G.warm(); bench(); bar(1); G.ready = true; document.body.classList.add('ready'); document.body.dataset.phase = 'title'; listen(); requestAnimationFrame(n => { last = n; loop(n); });
    } catch (e) { console.error(e); fail('Something broke while carving the walls: ' + String(e.message || e).slice(0, 160)); }
  };
  // time a few frames before showing anything, so slow machines start at a resolution they can keep
  function bench() { const gl = DB.gl, px = new Uint8Array(4), S = G.S, sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); sync(); let best = 1e9; for (let i = 0; i < 4; i++) { const t = performance.now(); DB.render.frame(S); sync(); best = Math.min(best, performance.now() - t); } q = clamp(Math.sqrt(11 / best), clamp(Math.sqrt(400000 / (W * H)), .5, 1), 1); cap = 1; size(); }
  // draw each scene variant once so the first real use does not stall
  G.warm = () => { const S = G.step(.001); for (const z of [0, 1, 2]) DB.render.frame({ ...S, zone: z, nearGround: z > 0, dog: S.man, fur: 1 }); };
})();
