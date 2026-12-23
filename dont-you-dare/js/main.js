// You are the cat. This file holds the paws, the globe's few laws of motion, and what is said from the armchair.
import { initGL } from './gl.js';
import * as W from './world.js';
import { LOOSE, LAMP, TABLE } from './room.js';
import { lap, catView, curiosity, REST } from './path.js';
import * as snd from './sound.js';
import { add, sub, mul, mad, dot, cross, len, norm, lerp3, mix, clamp, smooth, qid, qaxis, qmul, qconj, qrot, qnorm, qbasis, qlook, slerp, trs, TAU } from './math.js';

const $ = id => document.getElementById(id), canvas = $('c'), touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const HOME = [-.04, .1, .17], EDGE = TABLE.x1 - .012, BRINK = EDGE - .040;

// ── state shared with the renderer ──
const S = {
  t: 0, lamp: 1, fire: 1, cover: 1, mist: .93, lod: 1, shake: 0, weightless: 0, swirl: [0, 0, 0], gust: [0, 0, 0], jolt: [0, 0], exposure: 1, bubble: [0, 1, 0],
  smudge: new Float32Array(24), smudgeIn: new Float32Array(24), globe: { p: [...HOME], q: qid() }, loose: LOOSE.map(() => ({ d: [0, 0, 0], q: qid() })), hand: { on: false, m: null },
  cat: { p: [0, .135, .6], q: qid(), body: { p: [0, .135, .6], q: qid() }, paws: [-1, 1].map(side => ({ p: [side * .08, 0, .5], q: qid(), on: true, side })), gaze: [[0, 0, 1], [0, 0, 1]], pupil: .3, lid: 1, shine: 0, glow: 0, puff: 0, wind: [0, 0, 0] },
};

// ── what is said ──
const TALK = [
  { first: 'What was that?', push: ['Leave it.', 'I can hear you.', 'No.'], brink: 'Don’t you dare.', caught: ['Got you.', 'I saw that.'] },
  { first: 'Again?', push: ['We’ve talked about this.', 'People live there.'], brink: 'Don’t. You. Dare.', caught: ['Got you.', 'Every single night.'] },
  { first: 'I’m not even looking up.', push: ['It’s somebody’s whole world, you know.', 'And who sweeps up the snow?'], brink: 'I dare you.', caught: ['Got you.', 'One day I won’t be here.'] },
  { first: 'Hello, you.', push: ['Gently, then.', 'They’ve only just settled.'], brink: 'Go on.', caught: ['Got you.', 'Always.'] },
];
const say = $('say'), hint = $('hint'); let sayT = 0, hintT = 0;
function speak(text, big = false, hold = 3.2) { say.textContent = text; say.className = big ? 'on big' : 'on'; sayT = hold; }
function whisper(text, hold = 5) { hint.textContent = text; hint.classList.add('on'); hintT = hold; }

// ── play state ──
let mode = 'play', T0 = 0, round = 0, pushed = 0, touched = false, u = calm ? REST : 0, du = 0, depth = 0, lampOn = true, idle = 0, auto = null, booted = false;
const ptr = { x: 0, y: .2, on: false, down: false, shy: null, look: [0, 0] };
const G = { v: [0, 0], tilt: [0, 0], tv: [0, 0], spin: 0, sv: 0, slip: 0 }, cord = { a: 0, v: 0, b: 0, w: 0 }, hop = { t: 9, k: 0 };
const loose = LOOSE.map(() => ({ x: 0, z: 0, vx: 0, vz: 0, a: 0 }));
let aspect = 1, view, blink = 0, nextBlink = 3, drag = null, active = 1, musicLv = 0, zoomK = 0, lastSmudge = 0;

const rayAt = (x, y, c) => { const t = Math.tan(c.fov / 2); return norm(qrot(c.q, [x * t * aspect, y * t, -1])); };
const hitBall = (o, d, c, r) => { const e = sub(o, c), b = dot(e, d), k = dot(e, e) - r * r, h = b * b - k; return h < 0 ? -1 : -b - Math.sqrt(h); };

// Knock the globe. n points out of the glass towards the paw, v is how hard.
function strike(n, v) {
  const g = S.globe.p; snd.knock(clamp(v)); S.shake = Math.min(1, S.shake + .42 * v); S.cover = Math.max(.25, S.cover - .22 * v); hop.t = 0; hop.k = v; musicLv = 1;
  const side = clamp(.62 - n[0] * 1.2, -.6, 1.15); // it always ends up going towards the edge
  G.v[0] += side * .32 * v; G.v[1] += -n[2] * .10 * v; G.tv[0] += -n[0] * 1.7 * v; G.tv[1] += -n[2] * 1.5 * v; G.sv += (Math.random() - .5) * .5 * v;
  S.swirl = [(Math.random() - .5) * .3, (Math.random() < .5 ? -1 : 1) * (.25 + .3 * v), (Math.random() - .5) * .3];
  const l = n, k = lastSmudge++ % 6; S.smudge.set([...qrot(qconj(S.globe.q), l), 1], k * 4);
  if (!touched) { touched = true; setTimeout(() => mode === 'play' && speak(TALK[round % 4].first), 900); }
}
function lampPull() { lampOn = !lampOn; touched = true; snd.click(); cord.v += 1.2; if (!lampOn && !S.saidDark) { S.saidDark = true; setTimeout(() => mode === 'play' && speak('I was reading.'), 700); } }

// ── input ──
const pos = e => { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = 1 - e.clientY / innerHeight * 2; };
const touches = new Map(); let pinch = 0;
addEventListener('pointermove', e => { if (e.pointerType === 'touch') { if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) dive(Math.log2(d / pinch) * .17); pinch = d; ptr.down = false; return; } } pos(e); if (ptr.shy && Math.hypot((ptr.x - ptr.shy[0]) * aspect, ptr.y - ptr.shy[1]) > .07) ptr.shy = null; ptr.on = true; wake(); });
// After a pat the paw is taken back and hidden until you move again, as if nothing had happened.
addEventListener('pointerdown', e => { if (e.target.closest('button')) return; snd.start(); if (e.pointerType === 'touch') { touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size > 1) { pinch = 0; ptr.down = false; return; } } pos(e); ptr.shy = null; ptr.on = ptr.down = true; wake(); });
const up = e => { if (ptr.down && drag === 'globe') ptr.shy = [ptr.x, ptr.y]; touches.delete(e.pointerId); pinch = 0; ptr.down = false; if (e.pointerType === 'touch') ptr.on = false; };
addEventListener('pointerup', up); addEventListener('pointercancel', up); document.addEventListener('mouseleave', () => { ptr.on = false; ptr.down = false; });
addEventListener('wheel', e => { e.preventDefault(); dive(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) * .00019 * (e.ctrlKey ? -6 : 1)); }, { passive: false });
addEventListener('keydown', e => { if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter')) return; const k = e.key; if (k === 'ArrowUp' || k === '+' || k === '=') dive(.03); else if (k === 'ArrowDown' || k === '-') dive(-.03); else if ((k === ' ' || k === 'Enter' || k === 'ArrowRight') && !e.repeat) { snd.start(); wake(); if (mode === 'play') auto ||= swipe(); } else if (k === 'l' || k === 'L') { snd.start(); if (mode === 'play') lampPull(); } else return; e.preventDefault(); });
document.addEventListener('visibilitychange', () => snd.sleep(document.hidden));
canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => location.reload());
addEventListener('contextmenu', e => e.preventDefault());
$('sound').onclick = e => { snd.start(); const on = snd.toggle(); e.target.textContent = on ? 'Sound on' : 'Sound off'; e.target.setAttribute('aria-pressed', on); };
function dive(d) { if (mode !== 'play') return; wake(); zoomK += d; }
function wake() { idle = 0; if (auto?.idle) auto = null; }
// A pat the cat gives without being asked. It is a cat.
const swipe = idle => ({ t: 0, idle, dir: S.globe.p[0] > BRINK ? 1.25 : .9 + .3 * Math.random(), hit: false });

// ── one step of the room ──
const spring = (o, k, goal, w, z, dt) => { o[k + 'v'] ??= 0; o[k + 'v'] += ((goal - o[k]) * w * w - 2 * z * w * o[k + 'v']) * dt; o[k] += o[k + 'v'] * dt; };
// Turns the paw so that its leg runs from p back to the shoulder and its pads face as nearly along -n as that allows.
const LEG = norm([0, -.42, -.91]), PADS = norm(sub([0, 0, 1], mul(LEG, LEG[2])));
const frame3 = (a, b) => { const y = norm(sub(b, mul(a, dot(a, b)))); return qbasis(a, y, cross(a, y)); };
const LOCAL = qconj(frame3(LEG, PADS));
const pawPose = (p, n, shoulder) => qmul(frame3(norm(sub(shoulder, p)), mul(n, -1)), LOCAL);
const shoulder = (v, s) => add(v.p, [s * .075, -.150, .075]);

function stepPlay(dt, cam) {
  const g = S.globe.p, atRest = Math.abs(u - REST) < .03, hands = S.cat.paws;
  idle += dt; if (!auto && atRest && idle > (touched ? 8 : 6.5) && booted) auto = swipe(true);
  // where the paw wants to be
  let want = null, n = null, onGlobe = false; const cur = curiosity(u); if (!atRest) auto = null;
  if (auto) {
    auto.t += dt; const a = auto.t, e = norm([-.62 * auto.dir, .12, .78]); n = e; active = 0;
    const out = a < .55 ? mix(.09, .055, smooth(0, .55, a)) : a < .68 ? mix(.055, -.004, (a - .55) / .13) : mix(-.004, .10, smooth(.85, 1.5, a));
    want = mad(g, e, W.GLASS + out); onGlobe = true; if (a > .67 && !auto.hit) { auto.hit = true; strike(e, .9); } if (a > 1.6) { auto = null; idle = touched ? 4 : 0; }
  } else if (ptr.on && atRest && !ptr.shy) {
    const d = rayAt(ptr.x, ptr.y, cam), th = hitBall(cam.p, d, g, W.GLASS * 1.14), f = mad(cam.p, d, (g[2] + .05 - cam.p[2]) / Math.min(d[2], -.1)), base = th < 0 && Math.abs(f[0] - g[0]) < .078 && f[1] > 0 && f[1] < g[1], acorn = mad(cam.p, d, (LOOSE[7].p[2] - cam.p[2]) / d[2]);
    const cp = [LOOSE[7].p[0], LOOSE[7].p[1] - .447, LOOSE[7].p[2]], onCord = Math.hypot(acorn[0] - cp[0], acorn[1] - cp[1]) < .030;
    canvas.style.cursor = 'none';
    if (onCord) { want = add(cp, [-.010, .002, ptr.down ? .004 : .035]); n = [0, 0, 1]; if (ptr.down && !drag) { drag = 'cord'; lampPull(); snd.rub(); } }
    else if (th > 0 || base) { n = base ? norm([(f[0] - g[0]) * 13, -.24, 1]) : norm(sub(mad(cam.p, d, th), g)); active = drag === 'globe' ? active : n[0] < -.05 ? 0 : 1; onGlobe = true; const o = ptr.down ? -.004 : .034 + .004 * Math.sin(S.t * 1.7); want = mad(g, n, W.GLASS + o); }
    else { let t = (.012 - cam.p[1]) / Math.min(d[1], -.02); let p = mad(cam.p, d, t); if (p[2] < .10 || t > .55 || d[1] > -.03) { t = (.13 - cam.p[2]) / Math.min(d[2], -.1); p = mad(cam.p, d, Math.min(t, .46)); } p[1] = clamp(p[1], .02, .30); p[2] = clamp(p[2], .07, .43); want = p; n = p[1] < .05 ? norm([0, .75, .6]) : [0, .05, 1]; if (!drag) active = p[0] < g[0] ? 0 : 1; if (ptr.down) { want[1] = Math.max(.012, want[1] - .02); drag ||= 'air'; } }
  }
  if (!ptr.down) drag = null;
  // resting places, either side of the globe on the near edge of the table
  hands.forEach((h, i) => {
    const s = h.side, busy = want && i === active, rest = [cam.p[0] + s * .078, .016 + .0015 * Math.sin(S.t * 2 + i), Math.min(cam.p[2] - .185, TABLE.z1 - .012)], hug = norm([s * .70, -.10, .76]), goal = busy ? want : lerp3(rest, mad(g, hug, W.GLASS - .0012), cur), nn = busy ? n : lerp3(norm([0, .9, .4]), hug, cur);
    const w = busy ? (ptr.down || auto ? 30 : 16) : 9; for (let k = 0; k < 3; k++) spring(h.p, k, goal[k], w, busy && ptr.down ? .8 : .85, dt);
    h.q = slerp(h.q, pawPose(h.p, nn, shoulder(cam, s)), 1 - Math.exp(-dt * 14));
    // the glass is solid
    if (busy && onGlobe && !auto) {
      const e = sub(h.p, g), r = len(e), pen = W.GLASS + .002 - r;
      if (pen > 0) { const c = mul(e, 1 / r), sp = -(h.p['0v'] * c[0] + h.p['1v'] * c[1] + h.p['2v'] * c[2]); if (ptr.down && drag !== 'globe') { drag = 'globe'; G.grab = ptr.x; strike(c, clamp(.45 + sp * .55, .5, 1)); } h.p[0] += c[0] * pen; h.p[1] += c[1] * pen; h.p[2] += c[2] * pen; }
      if (drag === 'globe') { const pull = (ptr.x - G.grab) * Math.tan(cam.fov / 2) * aspect * .42; G.grab += (ptr.x - G.grab) * (1 - Math.exp(-dt * 9)); const f = clamp(pull * 26, -1.6, 1.6); if (Math.abs(f) > .05) { G.v[0] += f * dt * 3.2; G.slip += Math.abs(f) * dt * 9; if (G.slip > 1) { G.slip = 0; snd.scrape(Math.min(1, Math.abs(f))); S.shake = Math.min(1, S.shake + .07); hop.t = .05; hop.k = .25; G.tv[0] += f * .35; } } }
    }
    // everything else on the table can be bothered too
    if (busy) LOOSE.forEach((L, k) => { if (k > 5) return; const o = loose[k], dx = L.p[0] + o.x - h.p[0], dz = L.p[2] + o.z - h.p[2], q = Math.hypot(dx, dz) || 1, m = L.r + .017; if (q < m && h.p[1] < L.p[1] + L.r + .02) { const j = (m - q); o.x += dx / q * j; o.z += dz / q * j; o.vx += dx / q * (.05 + Math.abs(h.p['0v']) * .5); o.vz += dz / q * (.05 + Math.abs(h.p['2v']) * .5); if (S.t - (o.snd || 0) > .3) { o.snd = S.t; k === 1 ? snd.rub() : snd.wood(.3); } } });
  });
  LOOSE.forEach((L, k) => { if (k > 5) return; const o = loose[k], roll = k === 3 || k === 4 ? 1.0 : k === 1 ? 2.4 : 5; o.vx = clamp(o.vx, -.5, .5); o.vz = clamp(o.vz, -.5, .5); o.x += o.vx * dt; o.z += o.vz * dt; o.vx *= Math.exp(-roll * dt); o.vz *= Math.exp(-roll * dt);
    let X = L.p[0] + o.x, Z = L.p[2] + o.z; const r = L.r * .8; if (X < TABLE.x0 + r || X > TABLE.x1 - r) { X = clamp(X, TABLE.x0 + r, TABLE.x1 - r); o.vx *= -.4; } if (Z < .015 + r || Z > TABLE.z1 - r) { Z = clamp(Z, .015 + r, TABLE.z1 - r); o.vz *= -.4; }
    const ex = X - g[0], ez = Z - g[2], q = Math.hypot(ex, ez), m = L.r + .066; if (q < m) { X = g[0] + ex / q * m; Z = g[2] + ez / q * m; o.vx += ex / q * .1; o.vz += ez / q * .1; } o.x = X - L.p[0]; o.z = Z - L.p[2]; o.a += o.vx * dt; });

  // the globe slides, rocks, and comes to rest
  const fr = Math.exp(-dt * 6.5); g[0] += G.v[0] * dt; g[2] += G.v[1] * dt; G.v[0] *= fr; G.v[1] *= fr; G.v[1] += (HOME[2] - g[2]) * dt * .6;
  if (g[2] < .092) { g[2] = .092; if (G.v[1] < -.02) { snd.tink(); S.shake = Math.min(1, S.shake + .15); } G.v[1] = Math.abs(G.v[1]) * .3; } g[2] = Math.min(g[2], .26); if (g[0] < -.20) { g[0] = -.20; G.v[0] = Math.abs(G.v[0]) * .3; }
  const prog = clamp((g[0] - HOME[0]) / (BRINK - HOME[0])), lines = TALK[round % 4];
  if (touched && pushed < lines.push.length && prog > (pushed + 1) / (lines.push.length + 1.2)) speak(lines.push[pushed++]);
  if (g[0] > BRINK && pushed < 9) { pushed = 9; speak(lines.brink, true, 1e9); }
  if (g[0] < BRINK - .02 && pushed === 9) { pushed = lines.push.length; sayT = 0; }
  const over = smooth(BRINK, EDGE, g[0]); G.lean = mix(G.lean || 0, over * .10 + over * .035 * Math.sin(S.t * 5.2), 1 - Math.exp(-dt * 7));
  if (g[0] > EDGE) return fall();
  settleTilt(dt);
}
function settleTilt(dt) { for (let k = 0; k < 2; k++) { G.tv[k] += (-G.tilt[k] * 420 - G.tv[k] * 9) * dt; G.tilt[k] += G.tv[k] * dt; } G.spin += G.sv * dt; G.sv *= Math.exp(-dt * 3); G.spin *= Math.exp(-dt * .25);
  const tx = clamp(G.tilt[0], -.14, .14) + (G.lean || 0), tz = clamp(G.tilt[1], -.12, .12), g = S.globe; g.q = qmul(qmul(qaxis([0, 0, 1], -tx), qaxis([1, 0, 0], tz)), qaxis([0, 1, 0], G.spin)); g.p[1] = .1 + Math.abs(tx) * .055 + Math.abs(tz) * .05 - (G.lean || 0) * .10; }

// ── over the edge ──
let F = null;
function fall() { mode = 'fall'; T0 = S.t; sayT = 0; ptr.down = false; drag = null; auto = null; F = { p: [...S.globe.p], q: [...S.globe.q], laps: 0, u: REST }; musicLv = 1; snd.boom(.4); }
const DRIFT = LOOSE.map((L, i) => { const a = i * 2.4; return { d: [Math.cos(a) * .05 + (i === 0 ? .05 : 0), .10 + .05 * ((i * 7) % 5) / 4, .05 + Math.sin(a) * .04], ax: norm([Math.sin(i * 3.1), Math.cos(i * 1.7), .4]), w: .5 + .13 * i }; });
function stepFall(dt) {
  const t = S.t - T0, g = S.globe; S.weightless = smooth(.35, 1.7, t); S.shake = Math.max(S.shake * Math.exp(-dt), .10); S.swirl = [.02, .05, .03]; S.cover = Math.max(.5, S.cover - dt * .10);
  // it tips, it goes, and then it finds that nothing in here is falling any more
  const a = smooth(0, .9, t), b = smooth(.7, 4.2, t), c = F.p, bob = .008 * Math.sin(t * .8) * b; g.p = [mix(c[0] + .045 * a, .055, b), mix(.1 - .10 * a * a, .162, b) + bob, mix(c[2], .235, b)];
  // one slow turn head over heels, taking the sky with it, and it is the right way up again in time to be looked into
  F.ang = TAU * mix(.17 * a, 1, smooth(.6, 9.2, t)) + .05 * Math.max(0, t - 8); g.q = slerp(qmul(qaxis(norm([.30 * Math.sin(t * .5), .22, -1]), F.ang), F.q), qaxis(norm([.3, .22, -1]), F.ang), b);
  // and down
  if (calm) { F.dark = smooth(5.2, 6, t); if (t > 6) caught(); }
  else if (t > 5.4) { const k = t - 5.4; const first = F.laps ? 1 : .80 - .46 * smooth(.50, .60, u) * (1 - smooth(.70, .76, u)); F.v = F.laps ? Math.min(1.0, (F.v || .1) + dt * .085 * F.laps) : .155 * first; u += F.v * dt * smooth(0, 1.4, k); if (u >= 1) { u -= 1; depth++; F.laps++; snd.wrap(1); } }
  if (!calm) { F.dark = F.laps >= 4 ? smooth(4, 5, F.laps + u) : 0; if (F.laps >= 5) caught(); }
}
function caught() { mode = 'catch'; T0 = S.t; u = 0; F.dark = 1; S.hand.on = true; snd.boom(1); lampOn = true; G.lean = 0; G.tilt = [0, 0]; G.tv = [0, 0]; G.v = [0, 0]; G.spin = 0; hop.t = 9; round++; pushed = 0; }
function stepCatch(dt) {
  const t = S.t - T0, g = S.globe, lines = TALK[(round - 1) % 4].caught; F.dark = 1 - smooth(.7, 1.0, t); u = REST * smooth(.8, 2.3, t); S.weightless = 1 - smooth(.55, .95, t); if (!F.fell && t > .75) { F.fell = true; snd.clatter(); hop.t = 0; hop.k = 1.2; S.shake = 1; }
  if (!F.s1 && t > 1.7) { F.s1 = true; speak(lines[0], false, 2.6); } if (!F.s2 && t > 7.4) { F.s2 = true; speak(lines[1], false, 4); }
  const k = smooth(2.6, 5.0, t), air = [.075, .185, .235]; g.p = lerp3(air, HOME, k); g.p[1] = mix(air[1], .1, smooth(3.0, 5.0, t)) + .003 * Math.sin(t * 2.1) * (1 - k); const wob = .05 * (1 - k); g.q = qmul(qaxis([0, 0, 1], wob * Math.sin(t * 1.7)), qaxis([1, 0, 0], wob * Math.cos(t * 1.3)));
  if (!F.set && t > 4.98) { F.set = true; snd.wood(1); snd.boom(.7); S.shake = Math.min(1, S.shake + .25); hop.t = 0; hop.k = .5; }
  const away = smooth(5.3, 7.2, t), h = add(g.p, [away * .34, away * .05, away * .16]); S.hand.m = trs(h, qmul(g.q, qaxis([0, 1, 0], -away * .25)), .01); S.hand.on = away < 1;
  if (t > 7.6) { mode = 'play'; touched = false; idle = 0; }
}

// ── frame ──
let slit = 0, B = 0;
function step(dt) {
  S.t += dt; B += ((mode === 'fall' ? 1 - smooth(.8, 2.6, S.t - T0) : smooth(.12, EDGE, S.globe.p[0])) - B) * (1 - Math.exp(-dt * 2.2)); view = catView(S.globe.p, ptr.look, aspect, B);
  if (mode === 'play') {
    if (ptr.down && u > REST + .05) zoomK += dt * .045; // hold to keep going
    // drifting down or up through the worlds
    du += zoomK * 9; zoomK = 0; du *= Math.exp(-dt * 4.2); const off = u - REST; let pull = 0; if (Math.abs(off) < .10 && Math.abs(du) < .12) pull = -off * 2.2; else if (idle > 7 && off > .10) pull = .10 * smooth(7, 9, idle); u += (du + pull) * dt; if (Math.abs(du) > .02) hint.classList.remove('on'); if (off > .1) touched = true;
    if (u >= 1) { u -= 1; depth++; snd.wrap(1); } if (u < 0) { u += 1; depth--; snd.wrap(-1); }
    if (u < REST && !booted) { u = Math.min(REST, u + dt * REST / 1.7); if (u >= REST - .001) booted = true; }
    stepPlay(dt, view); if (mode !== 'play') return; if (mode === 'play') S.weightless *= Math.exp(-dt * 4);
  } else if (mode === 'fall') stepFall(dt); else stepCatch(dt);

  // the light
  S.lamp += ((lampOn ? 1 : 0) - S.lamp) * (1 - Math.exp(-dt * (lampOn ? 16 : 20))); if (Math.abs(S.lamp - (lampOn ? 1 : 0)) < .004) S.lamp = lampOn ? 1 : 0;
  S.exposure += (mix(1.75, 1, S.lamp) * mix(1, 1.0, S.weightless) - S.exposure) * (1 - Math.exp(-dt * 1.6)); S.fire = .82 + .12 * Math.sin(S.t * 7.3) * Math.sin(S.t * 3.1) + .08 * Math.sin(S.t * 17);
  S.mist += ((touched || round || mode !== 'play' ? .02 : .92) - S.mist) * (1 - Math.exp(-dt * .9)); S.shake *= Math.exp(-dt * .55); if (S.shake < .004) S.shake = 0; const sw = Math.exp(-dt * .5); S.swirl = S.swirl.map(v => v * sw); S.cover = Math.min(1, S.cover + dt * .022 * (1 - S.shake));
  for (let i = 0; i < 6; i++) S.smudge[i * 4 + 3] *= Math.exp(-dt * .10);
  // cord and hops
  cord.v += (-cord.a * 26 - cord.v * .55) * dt; cord.a += cord.v * dt; cord.w += (-cord.b * 26 - cord.w * .55) * dt; cord.b += cord.w * dt; cord.v += S.shake * (Math.random() - .5) * .06; hop.t += dt;
  const hp = hop.k * Math.exp(-hop.t * 7) * Math.abs(Math.sin(hop.t * 24)); musicLv = Math.max(mode === 'play' && Math.abs(u - REST) < .05 ? 0 : .8, musicLv - dt * .055);
  const w = S.weightless, wt = mode === 'fall' ? S.t - T0 : 4;
  LOOSE.forEach((L, i) => {
    const o = loose[i] ?? { x: 0, z: 0, a: 0 }, D = DRIFT[i], r = S.loose[i];
    if (i === 7) { const a = qaxis([0, 0, 1], cord.a * .35 + w * .5 * Math.sin(S.t * .5)), b = qaxis([1, 0, 0], cord.b * .3 - w * .35); r.q = qmul(a, b); r.d = [0, 0, 0]; return; }
    const f = w * w * (3 - 2 * w); r.d = [o.x + D.d[0] * f + .012 * f * Math.sin(S.t * .6 + i), D.d[1] * f * (1 + .10 * Math.sin(S.t * .45 + i * 2)) + hp * .012 * (.6 + .5 * Math.sin(i * 9)), o.z + D.d[2] * f];
    r.q = qmul(qaxis(D.ax, f * D.w * Math.min(wt, 40) * .8), i === 3 || i === 4 ? qaxis([0, 0, 1], -o.x / L.r) : i === 1 ? qaxis([0, 0, 1], -o.x / L.r * .35) : i === 5 ? qmul(qaxis([0, 1, 0], .5 + o.x * 4), qid()) : i === 2 ? qaxis([0, 1, 0], -.35 + o.x * 3) : qid());
  });
  { const c = S.loose[0], t = S.loose[6]; if (w < .02) { t.d = c.d; } else t.d = add(c.d, [.035 * w, .055 * w, .02 * w]); }
  // the cat
  const c = S.cat, cur = curiosity(u), g = S.globe.p, near = [g[0] + .012, g[1] + .062 + .004 * Math.sin(S.t * .9), g[2] + .205], hp0 = lerp3(view.p, near, cur), q = qmul(slerp(view.q, qlook(sub(add(g, [0, .012, 0]), near)), cur), qaxis([0, 1, 0], Math.PI)); c.p = hp0; c.q = q; c.body.p = add(hp0, [0, -.006, .012]); c.body.q = slerp(q, qaxis([0, 1, 0], Math.PI), .75);
  nextBlink -= dt; if (nextBlink < 0) { blink = 1; nextBlink = 2.5 + Math.random() * 5; } blink = Math.max(0, blink - dt * 5.5); const asleep = mode === 'play' && !touched && round === 0 ? 1 : 0;
  c.sleep = mix(c.sleep ?? 1, asleep, 1 - Math.exp(-dt * 2.6)); c.lid = Math.max(c.sleep, Math.sin(blink * Math.PI) * .98); c.glow = (1 - c.sleep) * .75 * (1 + 1.2 * (1 - S.lamp)); c.shine = (1 - S.lamp) * .46;
  c.puff += ((w > .3 ? 1 : 0) - c.puff) * (1 - Math.exp(-dt * 2)); const hunt = drag || auto || G.lean > .02 ? 1 : 0; c.pupil += (mix(mix(.26, .55, hunt), .95, Math.max(w * .42, 1 - S.lamp)) - c.pupil) * (1 - Math.exp(-dt * 3.5)); c.wind = [.03 * Math.sin(S.t * .9) + w * .12 * Math.sin(S.t * 1.3), w * .25, .02 * Math.cos(S.t * .7)];
  ptr.look[0] += ((ptr.on ? ptr.x : 0) - ptr.look[0]) * (1 - Math.exp(-dt * 3)); ptr.look[1] += ((ptr.on ? ptr.y : 0) - ptr.look[1]) * (1 - Math.exp(-dt * 3));
  if (mode === 'fall') for (const h of c.paws) { const s = h.side, hug = norm([s * .74, .02 + .10 * Math.sin(S.t * 1.3 + s * 2), .72]), goal = lerp3([view.p[0] + s * mix(.085, .150, w), mix(.02, view.p[1] - .082 + .012 * Math.sin(S.t * 1.1 + s), w), view.p[2] - mix(.19, .27, w)], mad(g, hug, W.GLASS + .010), cur); for (let k = 0; k < 3; k++) spring(h.p, k, goal[k], 5, 1, dt); h.q = slerp(h.q, pawPose(h.p, lerp3(norm([s * .25, .15, .9]), hug, cur), shoulder(c, s)), 1 - Math.exp(-dt * 3)); }
  if (mode === 'catch') for (const h of c.paws) { const goal = [view.p[0] + h.side * .078, .016, Math.min(view.p[2] - .185, TABLE.z1 - .012)]; for (let k = 0; k < 3; k++) spring(h.p, k, goal[k], 9, 1, dt); h.q = slerp(h.q, pawPose(h.p, norm([0, .9, .4]), shoulder(view, h.side)), 1 - Math.exp(-dt * 8)); }
  // small shocks that reach the camera
  const j = calm ? 0 : hp * .010; S.jolt = [j * Math.sin(hop.t * 61), j * Math.cos(hop.t * 47)];
  if (sayT > 0) { sayT -= dt; if (sayT <= 0) say.className = say.className.replace('on', ''); } else if (say.classList.contains('on')) say.classList.remove('on');
  if (hintT > 0) { hintT -= dt; if (hintT <= 0) hint.classList.remove('on'); }
  if (booted && !S.h1 && mode === 'play') { S.h1 = true; whisper('You are a cat.', 4.5); }
  if (S.h1 && !S.h2 && touched && mode === 'play' && S.t > 14 && sayT <= 0 && hintT <= 0 && Math.abs(u - REST) < .02) { S.h2 = true; whisper(touch ? 'Pinch to look closer.' : 'Scroll to look closer.', 4.5); }
}
function figures() {
  const w = S.weightless, f = w * w * (3 - 2 * w); W.setLoose(S.loose.map((l, i) => ({ p: add(LOOSE[i].p, l.d), q: l.q })));
  W.setFigs(W.figs().map((g, i) => { const s = g.s * 9, h = hop.k * Math.exp(-hop.t * 5) * Math.abs(Math.sin(hop.t * 17 + s)) * .5; return { p: [(Math.sin(s + S.t * .2) + (i % 5 - 2) * .75) * f, h + f * (1.6 + 2.2 * g.s + .3 * Math.sin(S.t * .5 + s)), Math.cos(s * 2 + S.t * .17) * 1.3 * f], q: qaxis(norm([Math.sin(s), .6, Math.cos(s)]), f * (.5 + S.t * .22 * (i % 2 ? 1 : -1))) }; }));
}
let cam;
function draw() {
  W.setNest(S.globe); figures(); const L = lap(u, view, S); cam = L; slit = L.slit;
  if (mode === 'fall' && !L.down) { const w = S.weightless, r = qaxis([0, 0, 1], .16 * Math.sin(S.t * .4) * w); L.q = qmul(L.q, r); L.p = add(L.p, [0, .012 * w * Math.sin(S.t * .8), 0]); }
  // everyone's eyes follow whoever is flying at them
  const far = L.down ? L.p : null, tg = far && far[2] > -26 ? far : S.globe.p; for (const s of [0, 1]) { const e = add(S.cat.p, mul(qrot(S.cat.q, [s ? .0205 : -.0205, 0, .0102]), 1)); const d = qrot(qconj(S.cat.q), norm(sub(tg, e))); const m = Math.hypot(d[0], d[1]), lim = .36; if (m > lim) { d[0] *= lim / m; d[1] *= lim / m; } S.cat.gaze[s] = norm([d[0], d[1], Math.max(.6, d[2])]); }
  if (u > .9) S.cat.pupil = mix(S.cat.pupil, 1, smooth(.90, .97, u));
  const inQ = W.nested; for (let i = 0; i < 6; i++) { const n = qrot(S.globe.q, [S.smudge[i * 4], S.smudge[i * 4 + 1], S.smudge[i * 4 + 2]]); const v = inQ.downQ ? qrot(qconj(inQ.q), n) : n; S.smudgeW ??= new Float32Array(24); S.smudgeW.set([...n, S.smudge[i * 4 + 3]], i * 4); S.smudgeIn.set([...v, S.smudge[i * 4 + 3]], i * 4); }
  { const up = qrot(qconj(S.globe.q), [0, 1, 0]), b = S.bubble, k = .04; S.bubble = norm(lerp3(b, qrot(qconj(inQ.q), norm(add([0, 1, 0], [.05 * Math.sin(S.t * 5) * S.shake, 0, .05 * Math.cos(S.t * 4) * S.shake]))), k)); }
  const fade = (F?.dark ?? 0) * (mode === 'play' ? 0 : 1), ex = S.exposure; S.exposure = ex * (1 - fade) + 1e-4; W.render(S, L, !!L.down); W.post(S, slit, [canvas.width, canvas.height]); S.exposure = ex;
}

// ── running ──
let scale = 1, last = 0, slow = 0, fast = 0;
function size() { const d = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight, cap = Math.min(1, Math.sqrt(1920 * 1200 / (w * h * d * d))); canvas.width = Math.max(2, Math.round(w * d * cap)); canvas.height = Math.max(2, Math.round(h * d * cap)); aspect = w / h; LOOSE[7].p[0] = Math.min(.168, .036 + .32 * Math.tan(catView(HOME, [0, 0], aspect).fov / 2) * aspect * .80); W.resize(Math.max(2, Math.round(canvas.width * scale)), Math.max(2, Math.round(canvas.height * scale))); }
function frame(now) {
  requestAnimationFrame(frame); const ms = Math.min(250, now - last); last = now; if (document.hidden) return;
  // trade pixels for frames, slowly, and never below a bit over half
  if (S.t > 2) { slow = ms > 25 ? slow + 1 : Math.max(0, slow - .5); fast = ms < 18 ? fast + 1 : 0; if (slow > 24 && scale > .56) { scale = Math.max(.56, scale - .11); S.lod = Math.max(.45, scale); slow = 0; fast = -400; size(); } else if (fast > 500 && scale < 1) { scale = Math.min(1, scale + .11); S.lod = scale; fast = 0; size(); } }
  const dt = Math.min(.05, ms / 1000); tick(dt); draw();
}
function tick(dt) {
  let left = dt; while (left > 1e-4) { const h = Math.min(left, 1 / 90); step(h); left -= h; if (!view) break; }
  W.stepSnow(S, Math.min(dt, .033)); const near = Math.abs(u - REST) < .05;
  snd.music(dt, clamp((u - REST) / (1 - REST)), (mode === 'fall' ? .85 : mode === 'catch' ? .35 : near ? .42 * Math.min(1, musicLv * 1.6) : .7), mode === 'fall' ? 1 : near ? .55 + .45 * Math.min(1, musicLv * 1.5) : 1, curiosity(u));
  snd.mood({ outdoors: cam?.down ? smooth(.34, .4, u) * (1 - smooth(.8, .86, u)) : 0, purr: mode === 'play' && near && !drag && !auto ? (ptr.on ? .8 : .5) : 1.6 * curiosity(u), weightless: S.weightless, shake: S.shake });
}
const plaque = async () => { const c = document.createElement('canvas'); c.width = 512; c.height = 128; await document.fonts.load('54px Averia'); const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 512, 128); x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = 3; x.strokeRect(12, 12, 488, 104); x.font = '58px Averia, Georgia'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('YOU ARE HERE', 256, 68, 440); return c; };
try {
  if (!initGL(canvas)) throw new Error('No WebGL 2 with float targets'); await W.init(touch ? .55 : 1, await plaque()); size(); addEventListener('resize', size); view = catView(S.globe.p, ptr.look, aspect);
  document.body.classList.add('ready'); requestAnimationFrame(t => { last = t; frame(t); });
} catch (e) { document.body.classList.add('none'); console.error(e); }
