import * as S from './space.js';
import { Painter } from './gl.js';
import { Creature, pose, around } from './cast.js';
import { LAYERS, PER } from './shaders.js';
import { Band, STEP } from './sound.js';

const $ = q => document.querySelector(q), canvas = $('canvas'), hash = new URLSearchParams(location.hash.slice(1));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, FEW = 3, MANY = 12;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = x => (x = clamp(x), x * x * (3 - 2 * x)), rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const say = t => { const e = $('p'); e.textContent = t; e.hidden = false; canvas.style.display = $('nav').style.display = $('#hush').style.display = 'none'; };

let paint, groups, cast;
try {
  [groups, cast] = await Promise.all(['groups.json', 'creatures.json'].map(f => fetch(f).then(r => r.json())));
  cast = Object.entries(cast).map(([n, d]) => new Creature(n, d)); paint = new Painter(canvas);
} catch (e) { say('This needs a browser with WebGL 2.'); throw e; }
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); paint = null; say('The graphics card let go. Reload the page to put everybody back.'); });

/* ---------- the window ---------- */

let W = 2, H = 2, dpr = 1, share = .7, bend;                       // share: how much of the full resolution is drawn
function size() {
  const w = innerWidth, h = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (w * h))) * share;
  W = canvas.width = Math.max(2, Math.round(w * dpr)); H = canvas.height = Math.max(2, Math.round(h * dpr)); bend = S.rectangle(Math.max(W / H, H / W)); paint?.setBend(bend.table);
}
addEventListener('resize', size); size();

/* ---------- the space ---------- */

const cam = new S.Camera();
let p = clamp(+hash.get('p') || 6, FEW, MANY), k = 0, people = 0, move = null, want = p;       // move: a change of p under way
let unit = 1, half = [1, 1], zoom = 1;
const flip = () => groups[people].flip;

/** Sets the number round a point and everything that follows from it. */
function space(q) {
  p = q; k = S.curvature(p); const P = Math.ceil(p - 1e-4);
  if (people !== P) { cam.state = P === people ? cam.state : Math.min(cam.state % (people || P), P - 1); people = P; paint.setPeople(groups[P]); emblem(P); }
  if (Math.abs(k) < 1e-5) k = 0; cam.settle(k);
  const small = Math.min(W, H), flat = small * (H > W ? .21 : .165); unit = flat;
  if (k < 0) { const R = 1 / Math.sqrt(-k), fit = Math.max(W, H) / 2 / (R * (1 + bend.k) / 2 * bend.K); unit = Math.max(flat, fit); half = [W / 2 * unit / fit, H / 2 * unit / fit]; }
  if (k > 0) unit = Math.max(flat, small * .43 * 2 * Math.sqrt(k));
  unit *= zoom;
}
/** Pixel (from the middle, y up) to view coordinates, with the derivative. Same as lens() on the card. */
function lens([x, y]) {
  if (k < 0) {
    const tall = half[0] < half[1]; if (tall) [x, y] = [y, -x]; const [a, b] = tall ? [half[1], half[0]] : half; x = clamp(x / a, -.985, .985); y = clamp(y / b, -.985, .985);
    const k1 = Math.sqrt(1 - bend.k ** 2), K1 = 2 * bend.K * b / a, [s, c, d] = S.jacobi(Math.abs(x) * bend.K, bend.k), [t, u, v] = S.jacobi((y + 1) / 2 * K1, k1), q = s * Math.sign(x), R = 1 / Math.sqrt(-k), e = Math.sqrt(bend.k);
    const D = u * u + bend.k ** 2 * s * s * t * t, N = [e * q * v, e * c * d * t * u], M = [N[0], N[1] + D], z = S.div([N[0], N[1] - D], M), cn = [c * u, -q * d * t * v], dn = [d * u * v, -(bend.k ** 2) * q * c * t];
    let Z = [-z[1] * R, z[0] * R]; if (tall) Z = [-Z[1], Z[0]]; return { z: Z, d: S.mul([-2 * e * R * bend.K / a, 0], S.div(S.mul(cn, dn), S.mul(M, M))) };
  }
  if (!k) return { z: [x / unit, y / unit], d: [1 / unit, 0] };
  const R = unit / 2 / Math.sqrt(k), r = Math.hypot(x, y) / R, f = r > .97 ? .97 / r : 1, c = Math.sqrt(1 - (r * f) ** 2), m = 1 / (R * (1 + c) * Math.sqrt(k)); return { z: [x * f * m, y * f * m], d: [m, 0] };
}

/** One more round every point, or one fewer. */
function step(d) { want = clamp(want + d, FEW, MANY); if (!move) next(); }
function next() { if (want === p) return; const to = p + Math.sign(want - p); move = { from: p, to, up: to > p, t: 0 }; band?.bend(band.ctx.currentTime, to > p); }
let same = 0;                                                      // while the crowd is recounted everybody wears one colour
function recount(dt) {
  if (!move) { same = Math.max(0, same - dt * 3); return; }
  move.t += dt / (calm ? 2.4 : 1.5); const { from, to, up, t } = move;
  const m = up ? ease((t - .16) / .8) : ease(t / .8); same = up ? (t < .16 ? ease(t / .16) : 1 - ease((t - .16) / .35)) : t < .8 ? ease((t - .62) / .18) : 1 - ease((t - .8) / .2);
  p = m >= 1 ? to : m <= 0 ? from : from + (to - from) * m; if (t >= 1) { p = to; move = null; bar = beatNow(); next(); }
}

/* ---------- the change that goes round ---------- */

let first = Math.max(0, cast.findIndex(c => c.name === hash.get('c')));  // everybody is this animal, and beyond the waves the next
const waves = []; let ring = 0, made = -1;                       // ring, made: see draw()
const who = i => cast[(first + i) % cast.length];
/** Whoever stands at this pixel becomes the next animal. Everybody else has to follow, because it is their outline too. */
function change(px) {
  if (waves.length > 2) return; waves.push({ px: [...px], r: 0 }); band?.change(band.ctx.currentTime, who(waves.length).sound, clamp(px[0] / W * 2, -1, 1), people);
}
function spread(dt) {
  for (const w of waves) { w.r += dt * Math.hypot(W, H) * (.2 + .32 * w.r / Math.hypot(W, H)) * (calm ? .6 : 1); w.far = Math.hypot(Math.abs(w.px[0]) + W / 2, Math.abs(w.px[1]) + H / 2) + width(); }
  while (waves.length && waves[0].r > waves[0].far) { waves.shift(); first = (first + 1) % cast.length; ring = (ring + PER) % LAYERS; made -= PER; }
}
const width = () => Math.min(W, H) * .42;

/* ---------- hands ---------- */

const hands = new Map(); let glide = [0, 0], from = [0, 0], eye = null, stare = 1, still = 0, hush = 99, pinch = 0, wheel = 0, rest = 0;
const at = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left - r.width / 2) * W / r.width, -(e.clientY - r.top - r.height / 2) * H / r.height]; };
/** Shows the controls. Only somebody who does something, and not just moves the pointer, stops the programme for a while. */
const seen = () => { still = 0; document.body.classList.add('on'); }, busy = () => { seen(); hush = 0; };
canvas.addEventListener('pointerdown', e => {
  busy(); listen(); try { canvas.setPointerCapture(e.pointerId); } catch {} const q = at(e); hands.set(e.pointerId, { q, start: q, t: performance.now(), far: 0, v: [0, 0], last: performance.now() }); glide = [0, 0]; eye = q;
  if (hands.size === 2) { const [a, b] = [...hands.values()]; pinch = Math.hypot(...S.sub(a.q, b.q)); a.far = b.far = 99; }
});
addEventListener('pointermove', e => {
  const q = at(e), h = hands.get(e.pointerId); eye = q; seen(); if (!h) return; hush = 0; h.far = Math.max(h.far, Math.hypot(...S.sub(q, h.start)) / dpr);
  if (hands.size === 2) { h.q = q; const [a, b] = [...hands.values()], d = Math.hypot(...S.sub(a.q, b.q)); if (d > pinch * 1.35 || d < pinch / 1.35) { step(d < pinch ? 1 : -1); pinch = d; } return; }
  if (h.far > 6) { cam.drag(lens(h.q).z, lens(q).z, k); const t = performance.now(), dt = Math.max(1, t - h.last); h.v = h.v.map((v, i) => v * .6 + (q[i] - h.q[i]) / dt * .4); h.last = t; } h.q = q;
});
const lift = e => {
  const h = hands.get(e.pointerId); if (!h) return; hands.delete(e.pointerId); if (e.type === 'pointercancel') return;
  if (h.far <= 6 && performance.now() - h.t < 600) change(h.q); else if (performance.now() - h.last < 80) { glide = h.v; from = h.q; }
};
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
document.documentElement.addEventListener('pointerleave', () => { eye = null; });
addEventListener('wheel', e => { e.preventDefault(); busy(); if (move || rest > 0) { rest = .18; return; } wheel += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1); if (Math.abs(wheel) > 50) { step(Math.sign(wheel)); wheel = 0; rest = .18; } }, { passive: false });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const n = { ArrowUp: 1, '+': 1, '=': 1, ArrowDown: -1, '-': -1 }[e.key];
  if (n) { busy(); listen(); step(n); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { busy(); glide = [(e.key === 'ArrowLeft' ? 1 : -1) * W * .0006, 0]; from = [0, 0]; } else if (e.key === ' ' && e.target === document.body) { busy(); listen(); change(eye ?? [0, 0]); } else return; e.preventDefault();
});
$('#more').onclick = () => { busy(); listen(); step(1); }; $('#less').onclick = () => { busy(); listen(); step(-1); };
/** The sign at the bottom: one point, and as many slices as there are creatures round it. */
function emblem(n) {
  $('#pie').innerHTML = Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * (i / n - .25), b = 2 * Math.PI * ((i + 1) / n - .25), q = (r, t) => (r * Math.cos(t)).toFixed(2) + ' ' + (r * Math.sin(t)).toFixed(2); return `<path d="M0 0L${q(15, a)}A15 15 0 0 1 ${q(15, b)}Z"/>`; }).join(''); $('#pie').setAttribute('aria-label', n + ' round every point');
  $('#more').disabled = n >= MANY; $('#less').disabled = n <= FEW;
}

/* ---------- time and sound ---------- */

let clock = 0, bar = 0, band = null, sent = -1, mute = false;       // clock runs in seconds, bar is the beat on which the last count of p began
const beatNow = () => Math.ceil(clock / STEP), beatAt = n => ((n - bar) % people + people) % people;
function listen() { if (band || mute) { band?.ctx.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; band = new Band(new C({ latencyHint: 'interactive' })); sent = beatNow(); band.out.gain.value = 0; band.out.gain.linearRampToValueAtTime(1.1, band.ctx.currentTime + .8); }
$('#hush').onclick = e => { busy(); mute = band ? !mute : false; if (!band) listen(); band?.out.gain.setTargetAtTime(mute ? 0 : 1.1, band.ctx.currentTime, .05); e.currentTarget.setAttribute('aria-pressed', mute); };
document.addEventListener('visibilitychange', () => { if (band) document.hidden ? band.ctx.suspend() : band.ctx.resume(); });
function music() {
  if (!band || band.ctx.state !== 'running') { sent = beatNow() - 1; return; }
  while (sent < Math.floor((clock + .12) / STEP)) { sent++; const t = band.ctx.currentTime + sent * STEP - clock; if (t > band.ctx.currentTime - .02 && clock > 1.2) band.beat(sent - bar + 4 * people, people, Math.max(t, band.ctx.currentTime), who(0).sound, who(Math.min(1, waves.length)).sound, waves[0] ? clamp(waves[0].r / waves[0].far) : 0); }
}

/* ---------- nobody at the controls ---------- */

const PLAN = [7, 0, 8, 0, 0, 10, 0, 7, 0, 6, 0, 5, 0, 4, 0, 3, 0, 5, 0, 6, 0]; let plan = 0, due = 7.6;
function alone(dt) {
  still += dt; hush += dt; if (still > 4) document.body.classList.remove('on'); if (still > 7) eye = null; if (hush < 22) { due = Math.max(due, clock + 1); return; }
  if (clock < due || move) return; const n = PLAN[plan++ % PLAN.length]; if (n) { want = n; next(); } else change([(Math.random() - .5) * W * .6, (Math.random() - .5) * H * .5]); due = clock + (n ? 5.2 : 5.8);
}

/* ---------- every frame ---------- */

const START = .75, FULL = 7; let begun = 0, last = 0, odd = 0, slice = -1; const middle = c => { const z = c.points(0); return z.reduce((s, q) => [s[0] + q[0] / z.length, s[1] + q[1] / z.length], [0, 0]); };
function frame(now) {
  requestAnimationFrame(frame); if (!paint?.ready()) return;
  if (!begun) { begun = 1; last = now; paint.setBend(bend.table); space(p); const m = middle(who(0)); cam.after(S.shift(m, k), k); cam.spin(-who(0).lean, k); }
  const real = (now - last) / 1000, dt = Math.min(.05, real); last = now; clock += dt; rest = Math.max(0, rest - dt); if (!rest) wheel *= .9; tune(real);
  zoom = hash.has('p') ? 1 : 1 + 2.3 * (1 - ease((clock - 1.7) / 4.6)); recount(dt); alone(dt);
  // the places where changes began travel with the crowd
  const held = waves.map(w => cam.at(lens(w.px).z, k)); space(p);
  if (hands.size !== 1) {
    const g = Math.hypot(...glide); if (g > .002 * dpr) { cam.drag(lens(from).z, lens(S.add(from, glide.map(v => v * dt * 1000))).z, k); glide = glide.map(v => v * Math.exp(-dt * 1.7)); from = from.map(v => v * Math.exp(-dt * 1.2)); }
    const v = ease((clock - 5) / 4) * (calm ? .3 : 1) * dt, a = clock * .07 + .4; cam.drag([0, 0], S.polar(.2 * v * (k > 0 ? 1.3 : 1), a), k); cam.spin(.035 * v, k);
  }
  cam.home(p, k, flip(), f => { for (let i = 0; i < held.length; i++) held[i] = f(held[i]); });
  waves.forEach((w, i) => { const l = lens(w.px), d = S.div(S.sub(cam.back(held[i], k), l.z), l.d); if (Math.hypot(...d) < 200) w.px = S.add(w.px, d); });
  spread(dt); music(); stare += ((eye ? 0 : 1) - stare) * Math.min(1, dt * 4);

  const n = waves.length, foot = clock / STEP * Math.PI / 4, strokes = [], boxes = [], old = made; made = n * PER; odd ^= 1;
  const inks = new Float32Array(120), line = [], paper = [];
  for (let l = 0; l <= n * PER; l++) { const i = Math.floor(l / PER), m = l / PER - i; strokes.push(pose(paint.rows, l * paint.width * 4, who(i), who(i + 1), m, foot)); boxes.push(around(who(i), who(m ? i + 1 : i))); }
  for (let i = 0; i < 4; i++) { const c = who(Math.min(i, n)); c.inks.forEach((q, j) => inks.set(rgb(q), (i * 10 + j) * 3)); line.push(...rgb(c.line)); paper.push(...rgb(c.line).map(v => v * .8)); }
  const R = k < 0 ? 1 / Math.sqrt(-k) : 1, reach = clock < START ? .8 * ease(clock / START) : clock < 1.7 ? .8 : .8 + 13 * ((clock - 1.7) / (FULL - 1.7)) ** 2.2, step = clock / STEP, turn = beatAt(Math.floor(step)), pie = $('#pie').children;
  if (turn !== slice) { pie[slice]?.classList.remove('now'); pie[slice = turn]?.classList.add('now'); }
  paint.draw(n * PER + 1, strokes, boxes, i => i > old || i % PER === 0 || (i ^ odd) & 1, ring, [
    ['res', '2f', W, H], ['camA', '2fv', cam.a], ['camB', '2fv', cam.b], ['pointer', '2fv', eye ?? [0, 0]], ['stare', '1f', stare], ['p', '1f', p], ['k', '1f', k], ['unit', '1f', unit], ['coef', '1fv', S.straighten(p)], ['time', '1f', clock],
    ['rect', '4fv', [half[0], half[1], R, R * bend.K / Math.max(...half)]], ['seen', '1f', bend.k ** 2], ['move', '4fv', S.NEAR.flatMap(c => [...c.t, ...c.s])], ['word', '2iv', S.NEAR.flatMap(c => c.word)], ['state0', '1i', cam.state],
    ['waves', '1i', n], ['wave', '4fv', Array.from({ length: 3 }, (_, i) => waves[i] ? [...waves[i].px, waves[i].r, 0] : [0, 0, 0, 0]).flat()], ['waveW', '1f', width()], ['inks', '3fv', inks], ['line', '3fv', line], ['paper', '3fv', paper],
    ['gap', '1f', .017], ['grain', '1f', .025], ['trip', '1f', ease((p - 7.2) / 3.5) * .9], ['same', '1f', same], ['lit', '1f', turn], ['glow', '1f', (1 - step % 1) * ease((clock - 5) / 3)],
    ['reveal', '1f', clock > FULL + 1 || hash.has('p') ? 99 : reach], ['mid', '2fv', middle(who(0))],
  ], W, H);
}
/** Draws finer while the card keeps up and coarser when it does not. If coarser does not help, the card was not the reason: back up again. */
let slow = 0, count = 0, before = 0;
function tune(dt) {
  if (dt > .2 || clock < 2) return; slow += (dt - slow) * (count ? .06 : 1); if (++count < 50) return; const to = q => { share = q; count = 0; size(); };
  if (before) { const helped = slow < before * .85; before = 0; if (!helped) { to(1); count = -1e9; return; } }
  if (slow > .025 && share > .45) { before = slow; to(Math.max(.4, share * .75)); } else if (slow < .0185 && share < 1) to(Math.min(1, share * 1.2)); else count = 1;
}
requestAnimationFrame(frame);
