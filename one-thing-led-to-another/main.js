// Time, input, camera and words. One number, u, says how far the falling has got; everything else follows from it.
import { buildWorld } from './world.js';
import { createRenderer, step } from './render.js';
import { createAudio } from './audio.js';
import { LINES, holding, mass, size } from './story.js';
import { height, stand, LAST } from './chain.js';

const $ = id => document.getElementById(id), canvas = document.querySelector('canvas'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);

const view = createRenderer(canvas, buildWorld());
if (!view) { const p = document.createElement('p'); p.id = 'sorry'; p.textContent = 'This needs WebGL 2, and this browser hasn’t got it. The dominoes are still standing, if that is any comfort.'; document.body.replaceChildren(p); throw new Error('no WebGL2'); }
const audio = createAudio();

/* ── camera ── one row per shot: at domino, turn, height, distance, look x, look y, lens */
const SHOTS = [
  [1, -.80, .085, 4.9, 1.25, .92, .62], [3.5, -.76, .11, 5.4, 1.3, .95, .62], [8, -.62, .22, 6.4, 1.0, .80, .62], [11.5, -.72, .13, 6.3, .9, .95, .62], [14, -.98, .055, 6.2, 1.2, 1.15, .66], [17, -.70, .14, 6.8, .9, 1.0, .64],
  [21, -.56, .30, 7.6, .7, .7, .62], [24.5, -.64, .34, 7.6, .7, .6, .62], [27.5, -.92, .10, 6.6, 1.0, 1.25, .68], [31, -.70, .20, 7.2, .7, .9, .64], [35, -.52, .30, 7.6, .6, .8, .62], [39, -.80, .16, 7, .9, 1.0, .64], [43, -.62, .34, 8, .5, .35, .62],
  [47, -.46, .24, 8.2, .3, .3, .64], [51, -.70, .28, 8, .2, .2, .62], [54.5, -.44, .20, 7.6, -.2, .5, .62], [58, -.26, .12, 7.2, -.6, 1.0, .66], [61, -.36, .15, 7.2, -.7, .9, .64], [64.5, -.24, .10, 7.4, -1.2, 1.1, .68], [68, -.42, .16, 7.2, -.3, .8, .64],
  [73, -.60, .32, 7.6, .3, .5, .62], [78, -.50, .58, 8.6, -.2, .1, .62], [83, -.44, .40, 8, -.4, .3, .62], [87, -.30, .20, 7.4, -.7, .8, .64], [92, -.62, .30, 7.4, .3, .7, .62], [97, -.80, .16, 6.8, .4, .9, .66], [102, -.94, .06, 6.2, .9, 1.35, .72], [108, -.58, .05, 6.8, .1, 1.7, .76], [114, -.40, .10, 7.2, -.3, 1.4, .74], [120, -.64, .20, 7, .3, 1.0, .66],
  [126, -.52, .44, 7.8, 0, .4, .62], [131.5, -.30, .92, 8.6, -.5, -.1, .62], [135, -.52, .58, 8, .0, .2, .62], [139.5, -.86, .10, 6.4, .8, 1.3, .72], [146, -.52, .07, 6.8, .1, 1.6, .74], [152, -.70, .20, 7, .5, 1.0, .66], [158, -.42, .30, 7.4, .2, .8, .62], [162.5, -.56, .18, 7, .1, 1.1, .64], [165, -.56, .20, 5.8, .4, .85, .62], [167, -.50, .13, 4.4, .72, .66, .62], [168, -.44, .10, 4.1, .92, .62, .62],
];
function shot(u) { // Catmull-Rom through the table
  let i = 0; while (i < SHOTS.length - 2 && u >= SHOTS[i + 1][0]) i++; const p = k => SHOTS[clamp(k, 0, SHOTS.length - 1)], a = p(i), b = p(i + 1), t = clamp((u - a[0]) / (b[0] - a[0]), 0, 1), z = p(i - 1), c = p(i + 2);
  return a.map((v, k) => { const h = b[0] - a[0], m0 = (b[k] - z[k]) / ((b[0] - z[0]) || 1) * h, m1 = (c[k] - v) / ((c[0] - a[0]) || 1) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * m1; });
}
const table = (x, p) => { if (x <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x < p[i][0]) return mix(p[i - 1][1], p[i][1], (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return p.at(-1)[1]; };
// Dominoes per second.
const pace = u => table(u, [[1, .56], [4, .72], [12, .84], [30, .86], [42, .80], [50, .82], [56, .86], [64, .82], [67, .82], [76, .95], [92, 1.12], [118, 1.1], [127, .92], [134, .88], [142, 1.02], [156, 1.02], [163, .8], [166, .58], [167, .42], [168, .30]]);

/* ── state ── */
let mode = 'idle', u = 1, clock = 0, since = 0, flow = 1, held = false, heldFor = 0, turn = [0, 0], turnV = [0, 0], tilt = 0, scrub = 0, shakeT = 9, shakeK = 0, line = -1, booked = 1, runs = 0, over = [];
const say = text => { // null clears. A new line waits for the old one to fade.
  const p = $('line'), shown = !p.classList.contains('off'); if (text === null) { p.classList.add('off'); return; } if (shown && p.textContent === text) return;
  p.classList.add('off'); clearTimeout(say.t); say.t = setTimeout(() => { p.textContent = text; p.classList.remove('off'); }, shown ? 420 : 30); };
const later = (s, fn) => over.push([clock + s, fn]);

function push() {
  if (mode !== 'idle') return; audio?.start(); mode = 'push'; since = clock; $('title').classList.add('off'); say(null);
}
function begin() { mode = 'run'; since = clock; u = 1.0001; booked = 1; line = -1; audio?.bar(1, audio.now() + .01, 1 / pace(1)); $('count').classList.remove('off'); shakeT = 0; shakeK = 0; }
function finish() { // No. 167 has met something
  mode = 'end'; since = clock; u = LAST + 1; audio?.knock(audio.now() + .01, .9, .42); shakeT = 0; shakeK = 1; say(null); $('count').classList.add('off');
  later(2.6, () => say('That was the last one.')); later(7, () => say('So what is it leaning on?')); later(11.6, () => say(null)); later(13.2, answer);
}
function answer() { mode = 'back'; since = clock; u = LAST + .999; booked = LAST + 1; audio?.knock(audio.now() + .01, 1, .55); shakeT = 0; shakeK = 1.6; $('count').classList.remove('off'); }
function arrive() { // the last and smallest falls back against the one that started it
  mode = 'home'; since = clock; u = 1.0001; audio?.tick(audio.now() + .01, 1); audio?.home(audio.now() + .16); runs++; $('count').classList.add('off');
  later(3.2, () => say('Six boxes of dominoes is a hundred and sixty-eight.')); later(8.2, () => say('A hundred and sixty-seven of them fell over.')); later(13, () => say('The blank one is you.'));
  later(19.5, () => { mode = 'rise'; since = clock; say(null); }); later(21.6, () => { mode = 'idle'; since = clock; u = 1; say('Nobody saw. Go on, again.'); });
}

/* ── input ── */
let ptr = null, mouse = null;
const release = () => { if (!ptr) return; ptr = null; held = false; canvas.classList.remove('held'); if (mode === 'run') { audio?.duck(false); say(null); } };
const grab = () => { if (mode === 'run') { held = true; heldFor = 0; audio?.duck(true); say(holding(mass(height(clamp(Math.floor(u), 1, LAST))))); } };
canvas.addEventListener('pointerdown', e => { if (e.button) return; canvas.setPointerCapture?.(e.pointerId); canvas.focus({ preventScroll: true }); ptr = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.classList.add('held'); if (mode === 'idle') push(); else { audio?.start(); grab(); } });
canvas.addEventListener('pointermove', e => { mouse = [e.clientX, e.clientY]; if (!ptr || e.pointerId !== ptr.id) return; const k = 2.4 / Math.min(innerWidth, 900); turnV = [-(e.clientX - ptr.x) * k, (e.clientY - ptr.y) * k * .7]; turn[0] += turnV[0]; turn[1] += turnV[1]; ptr.x = e.clientX; ptr.y = e.clientY; });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, release);
canvas.addEventListener('pointerleave', () => { mouse = null; }); canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (mode === 'run') scrub = clamp(scrub + clamp(e.deltaY * (e.deltaMode ? 16 : 1), -160, 160) * .012, -9, 9); else if (mode === 'idle' && e.deltaY > 0) push(); }, { passive: true });
addEventListener('keydown', e => { if (e.target === $('mute')) return; if (e.key === 'm') flip(); else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (mode === 'idle') push(); else if (!e.repeat && !ptr) { ptr = { id: -1, x: 0, y: 0 }; grab(); } } else if (mode === 'run' && e.key === 'ArrowRight') scrub = 5; else if (mode === 'run' && e.key === 'ArrowLeft') scrub = -5; });
addEventListener('keyup', e => { if ((e.key === ' ' || e.key === 'Enter') && ptr?.id === -1) release(); });
const flip = () => { const v = $('mute').getAttribute('aria-pressed') !== 'true'; $('mute').setAttribute('aria-pressed', v); audio?.mute(v); }; $('mute').addEventListener('click', flip);
if (!audio) $('mute').remove();
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); canvas.addEventListener('webglcontextrestored', () => location.reload()); });
document.addEventListener('visibilitychange', () => { audio?.sleep(document.hidden); if (document.hidden) release(); then = 0; });

/* ── dust ── a pure function of u, like the rest */
const seed = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); };
function puffs(out, H, max) {
  if (mode !== 'run' && mode !== 'back' && mode !== 'end') return 0; let c = 0; const lvl = step(Math.log(.25), Math.log(5), Math.log(H)) * mix(1, .45, step(Math.log(1e5), Math.log(1e7), Math.log(H))); if (lvl < .01) return 0;
  const n0 = Math.floor(u); for (let m = n0; m > n0 - 4 && m > 1; m--) { if (m > LAST) continue; const back = mode === 'back', a = back ? m + 1 - u : u - m; if (a < 0 || a > 3.2) continue; const [x, z, dx, dz] = stand(m), h = height(m) / H, S = 1 / H, e = 1 - Math.exp(-a * 1.7), al = .30 * lvl * Math.exp(-a * 1.05) * Math.min(1, a * 7);
    for (let i = 0; i < 24 && c < max; i++) { const s1 = seed(i, m), s2 = seed(m, i + 9), s3 = seed(i + 3, m + 5), th = i / 24 * 6.283 + s1, r = h * (.22 + (.35 + .95 * s2) * e), o = c++ * 8; out[o] = x * S + Math.cos(th) * r + dx * h * .25 * e; out[o + 1] = h * (.03 + .20 * s3 * (1 - Math.exp(-a))); out[o + 2] = z * S + Math.sin(th) * r + dz * h * .25 * e; out[o + 3] = h * (.09 + .24 * e) * (.6 + .8 * s1); out[o + 4] = s1; out[o + 5] = a * .3 * (s2 - .5); out[o + 6] = s3; out[o + 7] = al * (.5 + s2); } }
  return c;
}

/* ── quality ── the picture is drawn as large as this machine can manage */
let scale = 1, avg = 16, wait = 0, cap = 1.01, recent = [];
function tune(ms) { // works from the middle one of 40 frames, so that one hiccup means nothing
  if (ms > 200) return; recent.push(ms); if (recent.length < 40) return; avg = recent.sort((a, b) => a - b)[20]; recent = [];
  if (wait > 0) { wait--; return; }
  if (avg > 20) { cap = scale; scale = Math.max(.5, scale * clamp(Math.sqrt(16 / avg), .72, .93)); wait = 1; }
  else if (avg < 17.3 && scale < 1) { const s = Math.min(1, scale * 1.12); if (s < cap) { scale = s; wait = 6; } else { cap += .004; } }
}
const pixels = () => { const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(devicePixelRatio || 1, 2), k = Math.min(d, Math.sqrt(1.9e6 / (w * h))) * scale; return [Math.max(2, Math.round(w * k / 2) * 2), Math.max(2, Math.round(h * k / 2) * 2)]; };

/* ── one frame ── */
let then = 0;
function advance(dt) {
  clock += dt; for (const e of over.filter(e => e[0] <= clock)) { over.splice(over.indexOf(e), 1); e[1](); }
  shakeT += dt; flow += ((held ? 0 : 1) - flow) * Math.min(1, dt * (held ? 12 : 7)); if (held) heldFor += dt;
  if (!ptr) { turn[0] += turnV[0] * dt * 30; turn[1] += turnV[1] * dt * 30; turnV = turnV.map(v => v * Math.exp(-dt * 5)); const k = Math.exp(-dt * (mode === 'idle' ? .3 : .55)); turn = turn.map(v => v * k); } else turnV = turnV.map(v => v * Math.exp(-dt * 12));
  turn[1] = clamp(turn[1], -.5, 1.1);
  if (mode === 'push' && clock - since > .30) begin();
  if (mode === 'run') {
    const v = pace(u) * flow; scrub *= Math.exp(-dt * 2.6); const before = u; u = Math.max(1.0001, u + (v + scrub * (held ? 0 : 1)) * dt);
    const rate = (u - before) / Math.max(dt, 1e-4), next = Math.floor(u) + 1; if (booked > Math.floor(u) + 1 || (scrub < -.3 && booked > Math.floor(u))) booked = Math.floor(u);
    if (audio?.ready() && rate > .2 && next <= LAST && booked < next) { // book the next bar a moment early, so that it lands exactly
      const wait = (next - u) / rate; if (wait < .09) { const t = audio.now() + Math.max(wait, .004); if (rate > pace(u) * 1.7) audio.pass(next, t, .8); else audio.bar(next, t, 1 / Math.max(rate, .3)); booked = next; } }
    if (Math.floor(u) > Math.floor(before)) { shakeT = 0; shakeK = table(u, [[10, 0], [20, .5], [34, 1], [44, .5], [60, .4], [160, .6], [167, 1]]); }
    if (u >= LAST + 1) { finish(); return; }
    if (held) { if (heldFor > 9) say('It is not getting any lighter.'); }
    else { let i = -1; LINES.forEach((l, k) => { if (u >= l[0]) i = k; }); if (i >= 0 && i !== line) { line = i; say(LINES[i][1]); } if (i >= 0 && u - LINES[i][0] > 4.6) say(null); }
  }
  if (mode === 'back') {
    const v = Math.min(15.5, .55 + (LAST + 1 - u) * .95, .85 + (u - 1) * .5), before = Math.floor(u); u = Math.max(1.0001, u - v * dt); const now = Math.floor(u); if (now < before && audio?.ready()) audio.pass(now + 1, audio.now() + .005, v > 3 ? .9 : .7); if (u <= 1.002) arrive();
  }
}
function frame(now) {
  requestAnimationFrame(frame); if (!then) { then = now; return; } const ms = now - then, dt = Math.min(ms / 1000, .05); then = now; tune(ms); advance(dt); draw();
}
function draw() {
  const [w, h] = pixels(), s = shot(u), age = clock - since, thin = Math.max(1, 1.12 / (w / h)), H = height(u);
  let az = s[1] + turn[0], el = clamp(s[2] + turn[1], .02, 1.45), d = s[3] * thin ** .62, look = [s[4], s[5], 0], zoom = 0, veil = 0, blank = 0, blankPush = 0, rise = 0, key = u, exp = 1.12;
  az += .022 * Math.sin(clock * .23); el += .008 * Math.sin(clock * .31);
  if (thin > 1) { look[0] = mix(look[0], .9, .5); look[1] += .25 * (thin - 1); }
  const intro = mode === 'idle' && !runs ? clamp(clock / 5.5, 0, 1) : 1; if (intro < 1) { const k = 1 - ease(intro) ; d *= 1 - .52 * k; look[0] = mix(look[0], .78, k); look[1] = mix(look[1], .42, k); az += .35 * k; veil = 1 - ease(clamp(clock / 1.8, 0, 1)); }
  // the blank tile follows you about, a little
  let want = 0; if (mode === 'idle') { want = .05 + .03 * Math.sin(clock * 1.7); if (mouse) { const q = Math.hypot(mouse[0] / innerWidth - .42, mouse[1] / innerHeight - .62); want += .26 * Math.exp(-q * q * 14); } } if (mode === 'push') want = .66 * Math.min(1, age / .28) ** 1.6; if (mode === 'home') want = age < 2.4 ? -.16 * Math.exp(-age * 2.4) * Math.cos(age * 9) : 0;
  tilt = mode === 'push' || mode === 'home' ? want : mix(tilt, want, .12);
  if (mode === 'end') { blank = .55 * ease(clamp((age - 6.5) / 5, 0, 1)); const k = ease(clamp((age - 5) / 7, 0, 1)); look[0] += .22 * k; look[1] += .10 * k; d += .25 * k; az -= .20 * k; }
  if (mode === 'back') { const k = clamp(1 - age / 1.6, 0, 1); blank = .55 * ease(k) + .5 * Math.exp(-age * 5); blankPush = -.16 * Math.sin(Math.min(1, age / .5) * 1.57); look[0] += .22 * ease(k); look[1] += .10 * ease(k); d += .25 * ease(k); az -= .20 * ease(k); }
  if (mode === 'home') { const k = ease(clamp((age - 1.5) / 6, 0, 1)); d *= 1 - .42 * k; look[0] = mix(look[0], .82, k); look[1] = mix(look[1], .45, k); az += .25 * k; }
  if (mode === 'rise') { rise = ease(clamp(age / 1.7, 0, 1)); d *= .58; look[0] = mix(look[0], .82, 1); look[1] = .45; az += .25; } if (mode === 'idle' && runs) { const k = 1 - ease(clamp(age / 4, 0, 1)); d *= 1 - .42 * k; look[0] = mix(look[0], .82, k); look[1] = mix(look[1], .45, k); az += .25 * k; }
  const held1 = held ? .0016 * Math.sin(clock * 47) * Math.sin(clock * 31) : 0, sh = calm ? 0 : shakeK * .0042 * Math.exp(-shakeT * 7), shake = [sh * Math.sin(shakeT * 71) + held1, sh * Math.cos(shakeT * 83)];
  const eye = [look[0] + d * Math.sin(az) * Math.cos(el), Math.max(.12, look[1] + d * Math.sin(el)), look[2] + d * Math.cos(az) * Math.cos(el)], back = mode === 'back' || mode === 'home' || mode === 'rise';
  const f = u - Math.floor(u), kick = mode === 'run' && u > 2 ? f : 9;
  view.draw({ u, back, t: clock, w, h, eye, look, fov: s[6] * (thin > 1 ? 1.12 : 1), focus: Math.hypot(eye[0] - 1.2, eye[1] - .4, eye[2]), zoom, veil, shake, blank, blankPush, blankLean: Math.abs(tilt) > .001 && u < 3 ? tilt : 0, rise, hop: .05 * Math.exp(-kick * 9) * Math.abs(Math.sin(kick * 13)), puffs, dark: 1, exp });
  if (audio && mode !== 'idle') { const big = step(17, 30, u) * (1 - step(43, 52, u)), sp = mode === 'back' ? clamp(4 - age / 5, 0, 1) * step(0, 3, age) * step(1, 20, u) : 0; audio.air(mode === 'run' ? .10 * big * f * f * flow : .16 * sp, mode === 'back' ? 500 + 2200 * sp : 260 + 500 * f); }
  const n = clamp(Math.floor(u), 1, LAST), num = $('num'); if (num.textContent !== String(n)) { num.textContent = n; $('size').textContent = size(height(n)); }
}

document.fonts?.ready.then(() => { $('title').classList.remove('off'); setTimeout(() => { if (mode === 'idle' && !runs) say('Push the little one.'); }, 3200); });
(window.requestIdleCallback ?? (f => setTimeout(f, 600)))(() => audio?.load());
requestAnimationFrame(frame);

// For looking at one moment: jump(37.4), then draw.
window.piece = { jump(x, m = 'run', at = 20) { mode = m; u = x; clock = at < 20 ? at : Math.max(clock, 20); since = clock - 1; $('title').classList.add('off'); $('count').classList.remove('off'); }, tick(dt) { advance(dt); draw(); }, state: () => ({ mode, u, clock, scale, avg, held }), view, shot, set pin(v) { scale = v; } };
