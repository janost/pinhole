import { PI, TAU, sin, cos, min, max, abs, clamp, mix, smooth, ease, add, sub, mul, norm, len, cross, dot, lerp3, random } from './math.js';
import { Pieces, shatter, onJar, arcAt, prof } from './jar.js';
import { Dragon, LEN, TAIL } from './dragon.js';
import { Fx, GOLD, WHITE } from './fx.js';
import { studio } from './render.js';
import { Sound } from './sound.js';

const $ = q => document.querySelector(q), canvas = $('canvas'), DEV = location.hash.includes('dev'), small = min(innerWidth, innerHeight) < 500, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
await new Promise(r => setTimeout(r, 30));                                    // let the label paint before the shaders block the thread
// ---- breaking it ----
const NU = small ? 256 : 352, NV = small ? 132 : 184, shop = (() => { try { return new Worker(new URL('fracture.js', import.meta.url), { type: 'module' }); } catch { return null; } })();
const crackAt = (seed, from) => new Promise(done => { const here = () => done(shatter(seed, from, NU, NV)); if (!shop) return here(); shop.onmessage = e => done(e.data); shop.onerror = here; shop.postMessage([seed, from, NU, NV]); });

const FRONT = onJar(0, arcAt(1.2)), first = crackAt(1, FRONT), G = await studio(canvas, small);
if (!G) { document.body.classList.add('none'); throw new Error('WebGL2 is not available'); }

const d = new Dragon(), pieces = new Pieces(), fx = new Fx(), snd = new Sound();
const s = { t: 0, dragon: d, pieces, fx, eye: [0, 1.05, 8.6], look: [0, .62, 0], fov: .56, world: 0, spread: 0, crack: 0, gold: 0, from: FRONT, jar: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], quality: 1, aa: 4, thrift: false, awake: 0, gild: 0, loose: false, lamp: 0, cone: 1, flash: 0, dab: null, glow: [0, 0, 0], pearl: { p: [0, 1.4, 3], r: .16, on: 0 }, torch: { on: 0, p: [7.5, 1.3, 7], d: [0, 0, -1] } };
let f = await first; G.first(f); pieces.load(f, 1);

// ---- the hand ----
const ptr = { x: 0, y: 0, down: false, seen: false, still: 99 };
const ray = (x, y) => { const z = norm(sub(s.look, s.eye)), r = norm(cross(z, [0, 1, 0])), u = cross(r, z), t = Math.tan(s.fov / 2), a = innerWidth / innerHeight; return norm(add(add(z, r, x * t * a), u, y * t)); };
// Where a ray meets the jar, as [angle, arc length].
function hit(x, y) { const o = s.eye, v = ray(x, y); let p = o; for (let i = 0; i < 160; i++) { const R = Math.hypot(p[0], p[2]), k = p[1] < .02 ? .6 : p[1] > 2.17 ? .53 : prof(arcAt(clamp(p[1], .03, 2.16)))[0], e = Math.hypot(max(0, R - k), max(0, -p[1], p[1] - 2.18)); if (e < .004) return [Math.atan2(p[0], p[2]), arcAt(clamp(p[1], .1, 2.16)), p]; p = add(p, v, max(.003, e * .6)); if (len(sub(p, o)) > 24) break; } return null; }

// ---- the card on the wall, and what gets said ----
const label = $('#label'), line = $('#line'), hint = $('#hint'); let lineAt = 0;
const say = (text, sub = '', secs = 5) => { line.textContent = text; hint.textContent = sub; document.body.classList.toggle('saying', !!text); lineAt = text ? secs : 0; };
const TIMES = ['', 'Repaired with gold.', 'Repaired with gold, twice.', 'Repaired with gold, three times.', 'Repaired with gold, four times.', 'Repaired with gold, five times. The trustees have been told.'];
const relabel = n => { $('#made').textContent = 'Porcelain, painted in cobalt blue under a clear glaze. ' + (TIMES[n] ?? 'Gold, repaired with porcelain.'); $('#note').textContent = 'The eye is not by the painter. It appears to be a fingerprint.'; };

// ---- the story ----
// still: the gallery. dab: somebody touched it. wake: the eye. out: it leaves. fly: the other place. call: footsteps. mend: gold. guard: act natural.
let phase = 'still', T = 0, breaks = 0, gather = 0, slow = 1, shake = 0, wobble = 0, ready = null, seed = 1, hop = 0, orbit = 0, bumped = 0, landed = false, said = 0, held = 0;
const go = p => { phase = p; T = 0; document.body.dataset.phase = p; };
const cam = { eye: [0, 1.0, 7.2], look: [0, .62, 0], fov: .56, h: .6 };
const shot = (eye, look, fov, h) => { const a = innerWidth / innerHeight, k = a < 1.25 ? clamp((fov < .45 ? .8 : 1.02) / a, 1, 2.1) : 1; cam.eye = add(look, sub(eye, look), k); cam.look = a < 1 ? add(look, [0, -.28 * k * (1 - a), 0]) : look; cam.fov = fov; cam.h = h; };

function touch(h) {
  if (phase !== 'still') return;
  const a = clamp(h[0], -.55, .55), Y = clamp(h[1], arcAt(.90), arcAt(1.40)); s.dab = [a, Y, .105, breaks ? 0 : 1]; wobble = .5; s.from = onJar(a, Y); say(''); snd.start(); snd.ting(h[1], 1);
  const old = f; ready = null; crackAt(++seed, s.from).then(g => G.load(g, breaks ? old : null, () => { pieces.load(g, seed); f = ready = g; s.gold = s.crack = 0; }));
  d.want = 3.6; d.seek(a, Y); snd.rush(); go('dab');
}
function burst() {
  breaks++; s.loose = true; pieces.burst(11); slow = .10; shake = calm ? 0 : 1; s.flash = calm ? .3 : 1.4; gather = 0; said = 0; orbit = 0;
  for (let i = 0; i < (small ? 200 : 420); i++) { const c = pieces.list[random() * pieces.list.length | 0].home, v = norm(sub(c, [0, 1, 0])); fx.spark(c, mul(add(v, [random() - .5, random() - .3, random() - .5], .9), 2 + 7 * random()), mix(1, 3.4, random()), mix(.004, .012, random()), random() < .3 ? GOLD : WHITE, .9, .3); }
  snd.smash(); snd.music(true); go('fly');
}
const thunder = () => { const a = random() * TAU, R = mix(7, 13, random()), x = [sin(a) * R, mix(7, 10, random()), cos(a) * R]; fx.bolt(x, [x[0] * .8 + random() * 3, -1.9, x[2] * .8 + random() * 3], .6, .07); s.flash = max(s.flash, calm ? .15 : .8); snd.thunder(R); };
const holding = () => ptr.down || T > 18;

function step(dt) {
  dt = clamp(dt, 0, .05); s.t += dt;                                          // the first frame can be stamped earlier than the script that asked for it
  T += dt; slow = ease(slow, 1, .55, dt); const g = dt * slow, t = s.t; let target = s.pearl.p, threads = [];
  s.flash = ease(s.flash, 0, .13, dt); shake = ease(shake, 0, .25, dt); wobble = ease(wobble, 0, .35, dt); s.lamp = ease(s.lamp, t > .7 ? phase === 'guard' && T > .8 && T < 9 ? .16 : 1 : 0, t < 1.2 ? .05 : .3, dt); s.cone = ease(s.cone, phase === 'out' ? 2.2 : 1, .5, dt); d.quick = 1;
  if (s.dab && phase !== 'dab' && phase !== 'wake') s.dab[3] = ease(s.dab[3], 0, .15, dt); if (lineAt && (lineAt -= dt) <= 0) say('');
  s.glow = mul([1, .50, .10], .35 * s.awake * (1 - s.world) * (phase === 'out' || phase === 'wake' ? 1 : .15) + .10 * s.world);

  if (phase === 'still') { const px = ptr.seen && ptr.still < 6 ? ptr.x : 0; ptr.still += dt; { const a = ((d.a + PI) % TAU + TAU) % TAU - PI; d.want = mix(.40, 1.7, smooth(1.1, 2.1, abs(a - .1))); } d.lid = max(0, 1 - abs((t % 5.3) - .12) / .10); shot([.4 * px, 1.0, 7.2], [0, .62, 0], .56, .8); if (s.awake) d.gaze = norm(lerp3(d.gaze, [.25 + .5 * px, .1 + .4 * ptr.y, .9], 1 - 2 ** (-dt / .1)));
    // Left alone, it bumps into the glaze now and then.
    const a = ((d.a % TAU) + TAU) % TAU; if (T > 7 && a < .5 && t - bumped > 9) { bumped = t; wobble = .36; snd.ting(1.7, .25); } }
  if (phase === 'dab') { const p = onJar(s.dab[0], s.dab[1]); shot([s.dab[0] * 1.6, 1.25, 4.3], [p[0] * .75, p[1] * .8 + .22, 0], .40, .5); if (d.mode === 'hold') { d.exit = { q: d.q }; d.rise = 0; T = 0; go('wake'); snd.eye(); if (breaks) T = 1.2; } }
  if (phase === 'wake') { s.awake = max(s.awake, smooth(.1, .8, T)); if (!breaks) s.dab[3] = 1 - smooth(0, .5, T); d.lid = smooth(.9, 1.0, T) * smooth(1.2, 1.08, T); d.gaze = norm(lerp3(d.gaze, T < 1.3 ? [.35, .1, .93] : T < 1.75 ? [.75, .15, .6] : [-.12, .02, 1], 1 - 2 ** (-dt / .035)));
    d.rise = smooth(2.2, 3.5, T); d.jaw = mix(.12, .55, smooth(2.6, 3.5, T)); if (T > 2.2) wobble = max(wobble, .35 * smooth(2.2, 3.5, T)); if (T > 2.2 && T - dt <= 2.2) snd.growl();
    if (T > 3.6 && ready && !G.busy()) { hop = 0; d.leave(); shake = .4; snd.crack(2.8); go('out'); } }
  if (phase === 'out') { const w = [[1.5, 1.7, 3.6], [-2.4, 2.2, 4.0], [-4.6, 1.9, .5], [-2.0, 3.6, -3.2], [3.5, 3.0, -2.0]]; const nx = min(1, innerWidth / innerHeight * 1.1); target = [w[hop][0] * nx, w[hop][1], w[hop][2]]; if (hop < 4 && len(sub(target, d.pos)) < 1.6) hop++; d.quick = 1.7; d.want = mix(2.6, 6.0, smooth(.2, 1.8, T)); d.jaw = ease(d.jaw, 1, .15, dt); d.rise = 1; d.gaze = norm(lerp3(d.gaze, [.5, 0, .8], .1));
    s.crack = smooth(0, 2.8, T); wobble = max(wobble, .8); shake = calm ? 0 : max(shake, .25 * smooth(.6, 2.6, T)); shot([.5, 1.35, 9.4], [.1, 1.25, 0], .66, .5); if (d.exit && d.q - d.exit.q > LEN + TAIL) burst(); }
  if (phase === 'fly' || phase === 'call') {
    if (phase === 'fly') s.world = smooth(0, 1.6, T); s.spread = ease(s.spread, 60, .9, dt * slow ** .4); orbit += dt * (calm ? .04 : .09); const a = -.1 + orbit; shot([sin(a) * 9.8, 1.8 + .9 * sin(orbit * 1.3), cos(a) * 9.8], [0, 1.6, 0], .74, .9); pearl(dt);
    d.want = 5.2; { const h = d.rings[0], to = norm(sub(s.pearl.p, d.at([.3, .2, 0]))), S = cross(h.T, h.D); d.gaze = norm(lerp3(d.gaze, norm([.9 * dot(to, h.T), .8 * dot(to, h.D), .45 + .4 * abs(dot(to, S))]), 1 - 2 ** (-dt / .07))); } d.jaw = ease(d.jaw, .30 + .65 * smooth(2.4, .9, len(sub(s.pearl.p, d.pos))), .2, g); if (random() < dt * .16 && T > 3) thunder();
    if (phase === 'fly') { if (T > 3.2 && said < 1) { said = 1; say('You have the pearl.', '', 5); } if (T > 46) { go('call'); snd.steps(-1); say('Somebody is coming.', 'Hold to put it back', 99); } }
    else { const on = holding(); held = ease(held, on ? 1 : 0, .15, dt); gather = clamp(gather + dt * (on || gather > .82 ? .27 : -.07)); snd.pull(on ? .25 + gather * .75 : 0);
      if (gather >= 1) { gather = 1; pieces.step(.001, t, 1, []); s.loose = false; s.flash = calm ? .2 : 1.1; shake = calm ? 0 : .5; fx.puff([0, 1.2, 0], 220, 5, .012); say(''); snd.gold(); snd.music(false); held = 0; landed = false; s.pearl.on = 0; go('mend'); } } }
  if (held > .02) { const ps = pieces.list; for (let i = 0; i < ps.length; i++) { const q = ps[i]; if (q.mend < .97) { const o = i * 4, p = [q.home[0] + pieces.data[o], q.home[1] + pieces.data[o + 1], q.home[2] + pieces.data[o + 2]]; threads.push([s.pearl.p, p, .010, GOLD, held * .34 * (.6 + .4 * sin(t * 9 + i))]); } } target = [3.6 * cos(t * 1.4), 1.6 + sin(t * .9), 3.6 * sin(t * 1.4)]; }
  if (phase === 'mend') { d.want = 5.6; d.quick = 1.4; s.gold = smooth(0, 1.6, T); s.pearl.on = ease(s.pearl.on, 0, .1, dt); d.jaw = ease(d.jaw, .15, .3, dt); shot([-.9, 1.35, 8.6], [0, .95, 0], .62, .8);
    target = [-4.8, 2.6, -1.2]; if (d.mode === 'fly' && T > .9 && len(sub(target, d.pos)) < 2.2) { d.land(.45, arcAt(1.18)); snd.rush(); }
    if (d.mode === 'swim') { if (!landed) { landed = true; d.home = arcAt(1.13); snd.ting(1.6, .5); wobble = .5; } d.want = 3.4; const inn = d.q - d.entry; if (inn > (LEN + TAIL) * .45) { s.spread = min(s.spread, 34) * 2 ** (-dt / .30); s.world = ease(s.world, 0, .22, dt); if (s.spread < .6) s.spread = 0; } if (inn > LEN + TAIL && !s.spread) { s.world = 0; d.touch = null; d.seek(.12, arcAt(1.18)); relabel(breaks); s.gild = min(1, breaks * .34); snd.steps(1); go('guard'); } } }
  if (phase === 'guard') { // the torch comes round the door
    d.want = 3.4; T < 8.4 ? shot([0, 1.0, 7.2], [0, .62, 0], .56, .9) : shot([.25, 1.2, 4.9], [0, 1.05, 0], .46, .6); d.lid = clamp(ease(d.lid, d.mode === 'hold' && T < 8.6 ? 1 : 0, .04, dt)); d.jaw = ease(d.jaw, .1, .2, dt); const L = s.torch; L.on = smooth(1.4, 2.0, T) * smooth(8.4, 7.6, T);
    const x = T < 3.4 ? mix(9, .1, smooth(1.4, 3.4, T)) : T < 6.6 ? .1 + .10 * sin(T * 5) : mix(.1, 11, smooth(6.6, 8.2, T)), y = 1.0 + .12 * sin(T * 3.1) + (T > 4 && T < 5.6 ? .35 * sin((T - 4) / 1.6 * TAU) : 0); L.p = [7.2, 1.3 + .04 * sin(T * 7), 8.2]; L.d = norm(sub([x, y, x > 1 ? -2 : .8], L.p));
    if (T > 3.9 && T - dt <= 3.9) say('It was like that when I got here.', '', 4.2); if (T > 9.2) { d.gaze = norm(lerp3(d.gaze, [-.1, .05, 1], .2)); } if (T > 10.4) { L.on = 0; d.mode = 'swim'; d.beat = 0; bumped = t; go('still'); } }
  if (s.loose) { const stir = []; for (let i = 0; i < 100; i += 14) { const r = d.rings[i]; if (!r.on) stir.push({ p: r.p, v: mul(r.T, d.speed), r: i ? 1.1 : 1.5 }); } pieces.step(g, t, gather, stir); if (phase !== 'fly' && phase !== 'call') s.loose = false; }
  if (s.world < .5) for (let i = 0; i < 26; i++) { const a = i * 2.399 + t * .02 * (1 + i % 3), R = .9 + (i * .37 % 1) * 1.1, p = [R * sin(a), ((i * .618 + t * .014 * (1 + i % 4)) % 1) * 3.2, R * cos(a) + .5]; threads.push([p, p, .0035, [1, .93, .8], .05 * s.lamp * (1 - s.world) * (1 + sin(t * .7 + i * 5))]); }   // dust in the lamplight
  d.step(g, target); fx.step(g); fx.write(threads); snd.tick(dt, s, d);

  const w = wobble * wobble, ax = .035 * w * sin(t * 31), az = .045 * w * sin(t * 27 + 1); s.jar = [cos(az), sin(az), 0, 0, -sin(az), cos(az) * cos(ax), sin(ax), 0, 0, -sin(ax), cos(ax), 0, 0, (abs(az) + abs(ax)) * .5, 0, 1];
  s.look = s.look.map((v, i) => ease(v, cam.look[i], cam.h, dt));
  { const [x, y, z] = s.eye, [X, Y, Z] = cam.eye, a = Math.atan2(x, z); let turn = Math.atan2(X, Z) - a; if (turn > PI) turn -= TAU; if (turn < -PI) turn += TAU; const A = ease(a, a + turn, cam.h, dt), R = ease(Math.hypot(x, z), Math.hypot(X, Z), cam.h, dt); s.eye = [R * sin(A), ease(y, Y, cam.h, dt), R * cos(A)]; } // round the jar, never through it
  s.fov = ease(s.fov, cam.fov, cam.h, dt); const j = shake * .06, eye = s.eye; s.roll = j * sin(t * 37) * .3; s.eye = add(eye, [sin(t * 41) * j, sin(t * 53 + 2) * j, 0]); G.draw(s); s.eye = eye;
}
// The pearl goes where the pointer is, at a depth of its own. Left alone it wanders.
function pearl(dt) {
  const t = s.t, P = s.pearl; let goal = [3.9 * sin(t * .55), 1.9 + 1.7 * sin(t * .83 + 1), 3.2 * cos(t * .71)];
  if (ptr.seen && ptr.still < 5) { const v = ray(ptr.x, ptr.y), z = norm(sub(s.look, s.eye)), D = len(sub(s.look, s.eye)) + 2.4 * sin(t * .8); goal = add(s.eye, v, D / dot(v, z)); goal[1] = max(goal[1], -.7); }
  goal = lerp3(goal, [0, 1.15, 0], smooth(0, .8, held)); ptr.still += dt; P.p = lerp3(P.p, goal, 1 - 2 ** (-dt / .09)); P.on = ease(P.on, 1, .3, dt);
  if (random() < dt * 40) fx.spark(P.p, mul([random() - .5, random() - .5, random() - .5], 1.6), .7, .007, GOLD, 1, 1.4);
  if (held < .1 && len(sub(d.at([.95, 0, 0]), P.p)) < .8 && P.on > .85) { fx.puff(P.p, 110, 6.5, .014); P.on = 0; s.flash = max(s.flash, calm ? .1 : .5); for (let i = 0; i < 3; i++) { const c = pieces.list[random() * pieces.list.length | 0], q = add(c.home, c.off); fx.bolt(P.p, q, .4, .03, 1); } snd.catch(); }
}

// ---- wiring ----
const at = e => { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = 1 - e.clientY / innerHeight * 2; ptr.seen = true; ptr.still = 0; };
const press = h => { snd.start(); if (h) touch(h); };
canvas.addEventListener('pointermove', e => { at(e); if (phase === 'still') canvas.classList.toggle('over', !!hit(ptr.x, ptr.y)); else canvas.classList.remove('over'); });
canvas.addEventListener('pointerdown', e => { at(e); ptr.down = true; press(phase === 'still' && hit(ptr.x, ptr.y)); try { canvas.setPointerCapture(e.pointerId); } catch { /* the finger has already gone */ } });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => ptr.down = false); addEventListener('blur', () => ptr.down = false); addEventListener('contextmenu', e => { if (e.target === canvas) e.preventDefault(); });
addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && e.target.tagName !== 'BUTTON') { e.preventDefault(); if (!e.repeat) { ptr.down = true; press([.05, arcAt(1.2)]); } } }); addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') ptr.down = false; });
let dead = false; const mute = $('#sound'); mute.onclick = () => { snd.start(); mute.textContent = snd.toggle() ? 'sound on' : 'sound off'; mute.setAttribute('aria-pressed', snd.on); };
document.addEventListener('visibilitychange', () => snd.pause(document.hidden)); canvas.addEventListener('webglcontextlost', () => { dead = true; snd.pause(true); $('#sorry').textContent = 'The graphics driver dropped this. Reload the page to put it back.'; document.body.classList.add('none'); });
// Draw one tiny frame with everything in it, so the driver finishes compiling before anybody is watching.
{ const r0 = d.rings[0], keep = { spread: s.spread, world: s.world, quality: s.quality }; Object.assign(s, { spread: 30, world: .5, quality: .08, loose: true, flash: 1 }); s.pearl.on = 1; r0.k = 1; fx.puff([0, 1, 0], 4, 1); fx.write(); G.draw(s); s.spread = 0; s.world = 0; s.loose = false; G.draw(s); G.gl.finish(); Object.assign(s, keep, { flash: 0 }); s.pearl.on = 0; r0.k = 0; fx.p = []; fx.write(); }
document.body.classList.add('lit'); go('still');

// #dev hands the clock to whoever is testing; #devlive keeps it running as well.
if (DEV) window.D = { G, s, d, step, fx, pieces, touch, ptr, snd, go, get phase() { return phase; }, get T() { return T; }, set T(v) { T = v; }, get gather() { return gather; }, run(sec, k = 1 / 60) { const dr = G.draw; G.draw = G.work; for (let i = 0; i < sec / k - 1; i++) step(k); G.draw = dr; step(k); }, grab: () => canvas.toDataURL('image/jpeg', .9), wait: ms => new Promise(r => setTimeout(r, ms)) };
if (!DEV || location.hash.includes('live')) {
  // Starts small and grows while frames arrive on time. When they run long it shrinks, and at the bottom it also gives up edge samples, the mirror in the floor
  // and half the brush strokes. Two very long frames in a row go straight to the bottom.
  const top = min(devicePixelRatio || 1, small ? 2 : 1.5), low = min(top, small ? .75 : .55); s.quality = low; let last = performance.now(), sum = 0, n = 0, good = 0, eager = true, stuck = 0;
  const bottom = () => { s.quality = low; s.aa = 2; s.thrift = true; eager = false; sum = n = good = stuck = 0; };
  const loop = now => { if (dead) return; const ms = now - last; last = now; step(ms / 1000); if (ms > 0 && ms < 1000 && !document.hidden) { sum += ms; n++; } stuck = ms > 200 && T > 1 && !document.hidden ? stuck + 1 : 0; if (stuck > 1) bottom();
    if (n === (eager ? 24 : 50) || n > 5 && sum > 1200) { const m = sum / n; sum = n = 0; if (m > 21.5) { eager = false; good = 0; if (s.quality <= low) bottom(); else s.quality = max(low, s.quality * (m > 60 ? .6 : m > 30 ? .82 : .92)); } else if (m < 17.8 && s.quality < top && (eager || ++good > 4)) { s.quality = min(top, s.quality * (eager ? 1.25 : 1.08)); good = 0; } } requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
