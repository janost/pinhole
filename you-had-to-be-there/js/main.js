import { painter } from './draw.js';
import { HOME, boxFor, paints } from './paint.js';
import { sound } from './sound.js';

const $ = id => document.getElementById(id), canvas = document.querySelector('canvas'), still = matchMedia('(prefers-reduced-motion: reduce)');
const { PI, sin, cos, tan, min, max, hypot, exp, log, abs, floor, round, asin, atan2 } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), ease = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); }, mix = (a, b, t) => a + (b - a) * t;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], along = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const facing = (yaw, pitch) => [cos(pitch) * cos(yaw), cos(pitch) * sin(yaw), sin(pitch)];   // ecliptic: x to the spring point, z to the north

// ---------------------------------------------------------------- loading
const grab = async (file, kind) => { const r = await fetch('data/' + file); if (!r.ok) throw new Error(file); return r[kind](); };
let table, names, xyz, mag, hue, hip;
function unpack(buf, n) {
  const u16 = new Uint16Array(buf, 0, n * 3), low = new Uint8Array(buf, n * 6, n * 2), top = new Uint8Array(buf, n * 8, n); mag = new Uint8Array(buf, n * 9, n); hue = new Uint8Array(buf, n * 10, n);
  xyz = new Float32Array(n * 3); hip = i => low[2 * i] | low[2 * i + 1] << 8 | top[i] << 16;
  for (let i = 0; i < n; i++) {
    let x = u16[i] / 32767.5 - 1, y = u16[n + i] / 32767.5 - 1; const z = 1 - abs(x) - abs(y); if (z < 0) { const a = (1 - abs(y)) * (x >= 0 ? 1 : -1); y = (1 - abs(x)) * (y >= 0 ? 1 : -1); x = a; }
    const d = 2 ** (u16[2 * n + i] / 65535 * 15) / hypot(x, y, z); xyz[3 * i] = x * d; xyz[3 * i + 1] = y * d; xyz[3 * i + 2] = z * d;
  }
}
const spot = i => [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]], called = i => names[i] || (hip(i) ? 'HIP ' + hip(i) : 'A star without a name'), colourOf = i => hue[i] / 90 - .5;
const years = d => d < 9.95 ? d.toFixed(1) : d < 995 ? String(round(d)) : (round(d / 10) * 10).toLocaleString('en-GB');

// ---------------------------------------------------------------- the world
const ORIGIN = [0, 0, 0], START = [2.76, .46];
const see = { yaw: START[0], pitch: START[1], out: 0, outTo: 0, vy: 0, vp: 0, lean: [0, 0, 0], push: [0, 0, 0] };   // `out` 0…1: how far the visitor has stepped back out of the place
let place = { at: ORIGIN, star: -1, box: HOME }, here = null, gone = null, flight = null, near = [], art, worker, asks = 0, waiting = new Map(), spare = [];
let time = 0, last = 0, box = HOME, scale = .7, mouse = null, picked = -1, hot = -1, idle = 0, hum;
const back = o => 2.2 * (exp(o * 7.2) - 1);                                    // light years
const ask = (from, ahead, seed) => new Promise(done => { waiting.set(++asks, done); worker.postMessage({ id: asks, from, ahead, seed }); });

// Colours in a new sky over a few frames and gives it its place.
async function hang(made, colours, seed, from) {
  const gpu = spare.pop() || art.sky(), pixels = paints(colours, table.figures.length, seed % 5); art.fill(gpu, made);
  for (let part = 0; ; part++) { await new Promise(r => requestAnimationFrame(r)); if (!art.colour(gpu, pixels, (seed % 97) / 7, part)) break; }
  const f = made.shown.map(s => ({ ...s, show: 0, hot: 0, wait: 0, mid: along(s.mid, from, 1) }));
  return { gpu, from, box: colours, off: 0, thread: .8, shows: new Float32Array(64), order: f, figures: f, age: 0, leaving: 0 };
}

// The stars that are bright from here are the ones that can be visited.
function look(from, self) {
  near = []; for (let i = 0; i < table.stars; i++) { const x = xyz[3 * i] - from[0], y = xyz[3 * i + 1] - from[1], z = xyz[3 * i + 2] - from[2], d = hypot(x, y, z), m = mag[i] / 9 - 12 + 5 * Math.log10(d / 32.61564); if (m < 5.2 && d > .5 && i !== self) near.push({ i, m, d }); }
}

let been = false;
const calendar = d => { const y = new Date().getFullYear() + new Date().getMonth() / 12 - d; return y >= 1 ? String(floor(y)) : `${(floor(1 - y) + 1).toLocaleString('en-GB')} BC`; };
function say(name, line, hint = '') { const p = $('place'); p.classList.remove('on'); clearTimeout(say.t); say.t = setTimeout(() => { p.querySelector('b').textContent = name; p.querySelector('span').textContent = line; p.querySelector('i').textContent = hint; p.classList.add('on'); }, 350); }
function announce() {
  if (place.star < 0) return say('Home', 'Everyone who ever drew these animals was standing here.', been ? '' : matchMedia('(pointer: coarse)').matches ? 'Tap a star to go there. Pinch to step outside.' : 'Click a star to go there. Scroll to step outside.');
  const d = hypot(...place.at); say(called(place.star), `${years(d)} light years from home. From here you would see the Earth of ${d > 995 ? 'about ' : ''}${calendar(d)}.`);
}

// ---------------------------------------------------------------- travelling
function eye() { const f = facing(see.yaw, see.pitch), r = right(f), u = up(f, r), b = back(see.out); const l = see.lean.map(v => 46 * Math.tanh(v / 46)); return along(along(along(place.at, f, l[2] - b), r, l[0]), u, l[1]); }
const right = f => { const l = hypot(f[0], f[1]) || 1e-6; return [f[1] / l, -f[0] / l, 0]; }, up = (f, r) => [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];

async function go(star) {
  if (flight || !here || here.age < .6) return; const at = star < 0 ? ORIGIN : spot(star), from = eye(), way = sub(at, from), D = hypot(...way); if (D < .05 && star === place.star) return;
  const seed = star < 0 ? 0 : (hip(star) * 2654435761 >>> 8) + 1, colours = star < 0 ? HOME : boxFor(colourOf(star), seed, place.box);
  const yaw = atan2(way[1], way[0]), pitch = asin(clamp(way[2] / (D || 1), -1, 1)); let turn = yaw - see.yaw; turn -= round(turn / (2 * PI)) * 2 * PI;
  // You fly to it face first, and on the way you turn round and look back to where home is. Going home you look where you are going.
  const homeward = star < 0, long = clamp(5.6 + log(1 + D) * .42, 6.4, 9) * (still.matches ? .5 : 1), end = homeward ? START : [atan2(-at[1], -at[0]), clamp(asin(-at[2] / hypot(...at)), -1.1, 1.1)];
  let swing = end[0] - (see.yaw + turn); swing -= round(swing / (2 * PI)) * 2 * PI;
  flight = { from, eye: from, speed: 0, at, star, D, long, t: 0, yaw: see.yaw, pitch: see.pitch, turn, look: clamp(pitch, -1.25, 1.25), swing, end, colours, was: place.box, homeward, made: null, next: { at, star, box: colours } }; if (gone) { drop(gone); gone = null; }
  been = true; see.outTo = see.out = 0; see.vy = see.vp = 0; see.lean = [0, 0, 0]; see.push = [0, 0, 0]; picked = -1; $('home').classList.toggle('on', !homeward); $('place').classList.remove('on'); hum?.leave(D, flight.long, colours.name);
  if (!homeward) say(called(star), `${years(hypot(...sub(at, place.at)))} light years from ${place.star < 0 ? 'home' : called(place.star)}`);
  const f = flight, made = await ask(at, homeward ? null : facing(...end), seed); f.made = await hang(made, colours, seed, at);
}

function fly(dt) {
  const f = flight, ready = f.made; f.t = min(f.t + dt / f.long, ready ? 1 : .8); const t = f.t, s = still.matches ? +(t > .5) : f.homeward ? 1 - ease(clamp(1 - (t - .02) / .95)) ** 1.5 : ease(clamp((t - .02) / .92)) ** 1.5;
  const a = ease(t / .3), b = f.homeward ? ease((t - .3) / .55) : ease((t - .27) / .5); if (!still.matches) { see.yaw = f.yaw + f.turn * a + f.swing * b; see.pitch = mix(mix(f.pitch, f.look, a), f.end[1], b); } else if (s) [see.yaw, see.pitch] = f.end;
  f.eye = along(f.from, sub(f.at, f.from), s); f.speed = max(0, s - (f.s || 0)) / max(dt, 1e-3); f.s = s;
  if (here && t > (still.matches ? 0 : f.homeward ? .22 : .72) && !here.leaving) here.leaving = 1e-3;
  if (t >= 1) {
    place = f.next; if (gone) drop(gone); gone = here; if (gone) gone.leaving ||= 1e-3; here = f.made; flight = null; idle = 0; look(place.at, place.star); announce(); try { history.replaceState(null, '', place.star < 0 ? location.pathname : '#' + (hip(place.star) || '')); } catch {}
    if (!f.homeward) unroll(here, 1.15); hum?.arrive([...here.figures].sort((a, b) => a.wait - b.wait).map((g, i) => ({ wait: f.homeward ? i * .05 : g.wait + .5, pan: dot(g.dir, right(facing(see.yaw, see.pitch))) })));
  }
}
function drop(s) { spare.push(s.gpu); }
const unroll = (s, k) => s.figures.forEach(g => { g.wait = clamp(1 - dot(g.dir, facing(see.yaw, see.pitch)), 0, 2) * k + .25 * Math.random(); });   // what you look at comes first

// ---------------------------------------------------------------- every frame
let frames = 0, slow = 0, quickly = 0, query = null;
function size() {
  const w = innerWidth, h = innerHeight, most = 2.1e6, k = min(scale * min(devicePixelRatio || 1, 2), Math.sqrt(most / (w * h))); const W = max(1, round(w * k)), H = max(1, round(h * k)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
}
function measure(ms) { if (ms > 13.5) { slow++; quickly = 0; } else if (ms < 7.5) { quickly++; slow = 0; } else slow = quickly = 0; if (slow > 5) { scale = max(.45, scale * .86); slow = 0; } if (quickly > 6 && scale < 1) { scale = min(1, scale * 1.12); quickly = 0; } }

function frame(now) {
  requestAnimationFrame(frame); if (document.hidden || art.gl.isContextLost()) { last = now; return; }
  const gap = now - last, dt = min(.05, gap / 1000); last = now; time += dt; idle += dt;
  if (flight) fly(dt); else {
    // the pointer shakes you off the spot; let it be, and you swing back to where everything fits
    for (const k of [0, 1, 2]) { see.push[k] += (-34 * see.lean[k] - 4 * see.push[k]) * dt; see.lean[k] += see.push[k] * dt; }
    if (!held.size) { see.yaw += see.vy * dt; see.pitch = clamp(see.pitch + see.vp * dt, -1.35, 1.35); } const drag = exp(-dt * (held.size ? 12 : 3.2)); see.vy *= drag; see.vp *= drag;
    see.out += (see.outTo - see.out) * (1 - exp(-dt * 3.4)); wander(dt);
  }
  // colours change on the way
  const f = flight, k = f ? ease((f.t - .3) / .5) : 1, tone = key => f ? f.was[key].map((v, i) => mix(v, f.colours[key][i], k)) : place.box[key]; box = { deep: tone('deep'), light: tone('light'), milk: tone('milk'), star: tone('star'), line: tone('line') };
  document.body.style.setProperty('--ink', `rgb(${box.star.map(v => round(v * 255)).join()})`); document.body.style.setProperty('--sky', `rgb(${box.deep.map(v => round(v * 255)).join()})`);

  const cam = f ? f.eye : eye(), dir = facing(see.yaw, see.pitch), r = right(dir), u = up(dir, r), W = innerWidth, H = innerHeight, aspect = W / H, th = 2 * tan((aspect > 1.2 ? 70 : aspect > .8 ? 78 : 88) * PI / 720), tw = th * aspect;
  const project = p => { const q = sub(p, cam), d = hypot(...q), w = (d + dot(q, dir)) / 2; return w > d * .12 ? [(dot(q, r) / w / tw + 1) * W / 2, (1 - dot(q, u) / w / th) * H / 2, d] : null; };
  world.project = project; world.ray = (x, y) => { const a = (x / W * 2 - 1) * tw, b = (1 - y / H * 2) * th, k = (a * a + b * b) / 4; return [0, 1, 2].map(i => (dir[i] * (1 - k) + r[i] * a + u[i] * b) / (1 + k)); };

  const skies = []; for (const s of [gone, here, f?.homeward && f.t > (still.matches ? .5 : .16) ? f.made : null]) {
    if (!s) continue; s.age += dt; const off = hypot(...sub(cam, s.from)); s.off = clamp((off - .4) / 9); let alive = false;
    if (s.leaving) s.leaving += dt; for (const g of s.figures) { if (s.leaving) g.show = min(g.show, max(0, 1.2 - max(0, s.leaving - g.wait * .5) * .85)); else g.show = clamp((s.age - g.wait - .15) / 2.1, 0, 1) * 1.2; g.hot += ((g.n === hot && s === here && !f ? 1 : 0) - g.hot) * (1 - exp(-dt * 9)); s.shows[g.n] = g.show; if (g.show > 0) alive = true; }
    s.thread = (.6 + .35 * clamp(3.2 - s.age, 0, 1)) * mix(1, .35, clamp((off - 60) / 500)) * (s.leaving ? clamp(1.8 - s.leaving * .7) : 1);
    if (s.leaving && !alive) { if (s === gone) { drop(s); gone = null; } else if (s === here) { drop(s); here = null; } continue; }
    for (const g of s.figures) g.far = hypot(...sub(g.mid, cam)); s.order = [...s.figures].sort((a, b) => b.far - a.far); skies.push(s);
  }
  const out = hypot(...cam), first = clamp(time / 2);
  size(); const unit = canvas.height / 950 * (H < 700 || W < 700 ? 1.25 * 950 / max(H, 700) : 1), w = { cam, time, look: new Float32Array([...r, ...u, ...dir]), lens: [tw, th], box, edge: place.box.ink, fog: box.light, skies, unit: max(unit, .45), dark: dot(box.star, [.3, .6, .1]) > .5 ? 1 : 0, sway: still.matches ? 0 : 1.6, globe: { r: max(3, out * .045), k: first * (place.star < 0 || f || see.out > .02 ? .85 : clamp(.85 * 1)), lines: mix(.22, .6, clamp((out - 1) / 8)) } };
  const timed = art.clock && !query && ++frames % 6 === 0; if (timed) { query = art.gl.createQuery(); art.gl.beginQuery(art.clock.TIME_ELAPSED_EXT, query); }
  art.draw(w); if (timed) art.gl.endQuery(art.clock.TIME_ELAPSED_EXT);
  if (query && !timed && art.gl.getQueryParameter(query, art.gl.QUERY_RESULT_AVAILABLE)) { if (!art.gl.getParameter(art.clock.GPU_DISJOINT_EXT)) measure(art.gl.getQueryParameter(query, art.gl.QUERY_RESULT) / 1e6); art.gl.deleteQuery(query); query = null; }
  if (!art.clock && gap < 200) measure(gap > 42 ? 20 : gap < 36 ? 5 : 10);
  mark(project, W, H, out); hum?.live({ off: f ? min(1, .2 + f.speed * 1.2) : clamp(hypot(...see.lean) / 34 + min(1, back(see.out) / 60)), speed: f ? f.speed : 0, out: see.out });
}
const world = {};

// The ring round the star you would go to, and the sign that says where home is.
function mark(project, W, H, out) {
  const star = $('star'), sun = $('sun'); hot = -1; let best = null;
  if (mouse && !flight && here && time > 1.5) {
    for (const s of near) { const p = project(spot(s.i)); if (!p) continue; const d = hypot(p[0] - mouse[0], p[1] - mouse[1]) + max(0, s.m + 1) * 5; if (!best || d < best.d) best = { d, p, s }; }
    if (!best) for (const s of near) best ||= { s, p: null };
    // which animal is under the pointer
    const ray = world.ray(...mouse); let b = .0; for (const g of here.figures) { const c = dot(g.dir, ray) + g.hot * .004; if (c > max(b, .955)) { b = c; hot = g.n; } } if (see.out > .15) hot = -1;
  }
  picked = best ? best.s.i : -1; star.classList.toggle('on', !!best?.p && !held.size);
  if (best?.p) { const [x, y] = best.p; star.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; star.classList.toggle('left', x > W - 300); if (star.dataset.i !== String(picked)) { star.dataset.i = picked; star.querySelector('b').textContent = called(picked); star.querySelector('span').textContent = `${years(best.s.d)} light years`; hum?.touch(best.s.m, x / W * 2 - 1); } }
  const h = out > 4 && (flight || place.star >= 0 || see.out > .16) ? project(ORIGIN) : null; sun.classList.toggle('on', !!h); if (h) sun.style.transform = `translate(${h[0].toFixed(1)}px, ${h[1].toFixed(1)}px)`;
}

// Left alone, it steps back to show what it has done, and after that it goes visiting.
const tour = { step: 0, wait: 9, visits: 0 };
function wander(dt) {
  if (still.matches) return;
  if (idle < tour.wait || !here || here.age < 4) { if (!idle) tour.step = 0; return; }
  if (tour.step === 0) { see.outTo = idle > tour.wait + 7 ? .87 : .74; see.yaw += dt * .10 * ease((idle - tour.wait) / 3); if (idle > tour.wait + 13) { tour.step = 1; idle = tour.wait; } }
  else if (tour.step === 1) { see.outTo = 0; see.yaw += dt * .10 * (1 - ease((idle - tour.wait) / 4)); if (idle > tour.wait + 6.5) {
    const c = facing(see.yaw, see.pitch), able = near.filter(s => names[s.i] && s.d > 60 && s.d < 700 && dot(sub(spot(s.i), place.at), c) / s.d > .8).sort((a, b) => a.m - b.m).slice(0, 14); tour.step = 0; tour.wait = 8; const back = ++tour.visits > 2 || !able.length; if (back) tour.visits = 0; go(back ? -1 : able[floor(Math.random() * able.length)].i); } }
}

// ---------------------------------------------------------------- hands
const held = new Map(); let moved = 0, pinch = 0;
const woke = () => { if (idle > tour.wait && tour.step === 0) see.outTo = see.out; idle = 0; tour.step = 0; tour.wait = 14; };
const shove = (dx, dy, k) => { const s = (still.matches ? 150 : 1500) * k / max(500, min(innerWidth, innerHeight)); see.push[0] = clamp(see.push[0] + dx * s, -330, 330); see.push[1] = clamp(see.push[1] - dy * s, -330, 330); };
canvas.addEventListener('pointerdown', e => { try { canvas.setPointerCapture(e.pointerId); } catch {} woke(); held.set(e.pointerId, [e.clientX, e.clientY, performance.now()]); if (held.size === 1) moved = 0; mouse = e.pointerType === 'mouse' ? [e.clientX, e.clientY] : null; pinch = 0; see.vy = see.vp = 0; });
canvas.addEventListener('pointermove', e => {
  const h = held.get(e.pointerId), was = h || mouse; if (e.pointerType === 'mouse' || h) woke(); if (e.pointerType === 'mouse') mouse = [e.clientX, e.clientY]; if (!was || flight) { if (h) { h[0] = e.clientX; h[1] = e.clientY; } return; }
  const dx = e.clientX - was[0], dy = e.clientY - was[1]; if (!h) return shove(dx, dy, 1);
  h[0] = e.clientX; h[1] = e.clientY; moved += hypot(dx, dy);
  if (held.size === 2) { const [a, b] = [...held.values()], d = hypot(a[0] - b[0], a[1] - b[1]); if (pinch) see.outTo = clamp(see.outTo - log(d / pinch) * .55); pinch = d; moved += 9; return; }
  if (moved < 7 || held.size > 1) return; const k = (e.pointerType === 'mouse' ? .0021 : .0032) * (innerWidth > innerHeight ? 1 : 1.1); see.yaw += dx * k; see.pitch = clamp(see.pitch + dy * k, -1.35, 1.35); const g = .35; see.vy = clamp(mix(see.vy, dx * k * 60, g), -3, 3); see.vp = clamp(mix(see.vp, dy * k * 60, g), -2, 2); shove(-dx, -dy, .55);
});
const lift = e => { const h = held.get(e.pointerId); held.delete(e.pointerId); pinch = 0; if (!h) return; if (e.type === 'pointerup') listen(); if (performance.now() - h[2] > 90 && moved < 7) see.vy = see.vp = 0; if (e.type === 'pointerup' && moved < 7 && !held.size) { tap(e.clientX, e.clientY); } };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('pointerleave', () => { if (!held.size) mouse = null; });
function tap(x, y) { if (flight || !here || !world.project) return; let best = null; for (const s of near) { const p = world.project(spot(s.i)); if (!p) continue; const d = hypot(p[0] - x, p[1] - y) + max(0, s.m + 1) * 5; if (!best || d < best.d) best = { d, i: s.i }; } if (best) go(best.i); }
canvas.addEventListener('wheel', e => { e.preventDefault(); woke(); if (flight) return; const d = e.deltaY * (e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 400 : 1); if (d < 0 && see.outTo === 0) see.push[2] = clamp(see.push[2] - d * 1.6, -330, 330); see.outTo = clamp(see.outTo + clamp(d, -160, 160) * (e.ctrlKey ? .004 : .00085)); }, { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || !$('about').hidden && e.key !== 'Escape') return; const k = e.key; woke();
  const turn = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k]; if (turn) { see.vy = turn[0] * .8 || see.vy; see.vp = turn[1] * .7 || see.vp; shove(turn[0] * 24, -turn[1] * 24, 1); e.preventDefault(); }
  else if (k === '+' || k === '=') see.outTo = clamp(see.outTo - .12); else if (k === '-' || k === '_') see.outTo = clamp(see.outTo + .12); else if (k === 'h' || k === 'H' || k === 'Home') go(-1);
  else if ((k === 'Enter' || k === ' ') && (e.target === document.body || e.target === canvas)) { e.preventDefault(); listen(); if (picked >= 0) go(picked); else tap(innerWidth / 2, innerHeight / 2); } else if (k === 'Escape') about(false);
});
// Browsers only allow sound after a click, a tap or a key.
function listen() { if (!hum && art) { hum = sound($('hush')); hum.begin(place.box.name); } hum?.wake(); }
const about = on => { $('about').hidden = !on; $('what').setAttribute('aria-expanded', on); };
$('what').onclick = () => about($('about').hidden); $('about').onclick = e => { if (!e.target.closest('a')) about(false); };
$('home').onclick = () => { listen(); woke(); go(-1); }; $('hush').onclick = () => { if (hum) hum.toggle(); else listen(); };
addEventListener('visibilitychange', () => hum?.sleep(document.hidden));

// ---------------------------------------------------------------- begin
(async () => {
  try {
    const [t, n, stars, mesh, ink, paint] = await Promise.all([grab('figures.json', 'json'), grab('names.json', 'json'), grab('stars.bin', 'arrayBuffer'), grab('mesh.bin', 'arrayBuffer'), grab('ink.webp', 'blob'), grab('paint.webp', 'blob')]);
    table = t; names = n; unpack(stars, t.stars); const uvp = new Float32Array(mesh, 0, t.verts * 4), index = new Uint16Array(mesh, t.verts * 16), uv = new Float32Array(t.verts * 2), kind = new Uint8Array(t.stars * 2), boxes = [];
    for (let i = 0; i < t.verts; i++) { uv[2 * i] = uvp[4 * i]; uv[2 * i + 1] = uvp[4 * i + 1]; } for (let i = 0; i < t.stars; i++) { kind[2 * i] = mag[i]; kind[2 * i + 1] = hue[i]; }
    for (const f of t.figures) { let a = 1, b = 1, c = 0, d = 0; for (let v = f.v; v < f.v + f.n; v++) { a = min(a, uv[2 * v]); b = min(b, uv[2 * v + 1]); c = max(c, uv[2 * v]); d = max(d, uv[2 * v + 1]); } boxes.push(a - .0008, b - .0008, c + .0008, d + .0008); }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); document.body.classList.add('lost'); });
    art = await painter(canvas, { xyz, kind, uv, index, boxes: new Float32Array(boxes), ink, paint, verts: t.verts, stars: t.stars, figures: t.figures }); if (!art) { document.body.classList.add('sorry'); return; }
    worker = new Worker(new URL('./cast.js', import.meta.url)); worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data); waiting.delete(data.id); };
    const abs = new Float32Array(t.stars); for (let i = 0; i < t.stars; i++) abs[i] = mag[i] / 9 - 12; worker.postMessage({ xyz, abs, figures: t.figures, verts: t.verts, uvp, index });
    if (innerWidth < innerHeight) { START[0] = 2.68; START[1] = .42; } see.yaw = START[0]; see.pitch = START[1];
    const wanted = Number(location.hash.slice(1)); if (wanted > 0) for (let i = 0; i < t.stars; i++) if (hip(i) === wanted) { const at = spot(i), seed = (wanted * 2654435761 >>> 8) + 1; place = { at, star: i, box: boxFor(colourOf(i), seed, HOME) }; see.yaw = atan2(-at[1], -at[0]); see.pitch = clamp(asin(-at[2] / hypot(...at)), -1.1, 1.1); $('home').classList.add('on'); break; }
    look(place.at, place.star); const seed = place.star < 0 ? 0 : (wanted * 2654435761 >>> 8) + 1, made = await ask(place.at, place.star < 0 ? null : facing(see.yaw, see.pitch), seed), first = hang(made, place.box, seed, place.at);
    last = performance.now(); requestAnimationFrame(frame); here = await first; unroll(here, .7); document.body.classList.add('up'); announce();
  } catch (e) { console.error(e); document.body.classList.add('sorry'); }
})();
