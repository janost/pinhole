import { Press, loadAnimal } from './press.js';
import { CAST } from './cast.js';
import { Sound } from './sound.js';

const canvas = document.querySelector('#glass'), say = document.querySelector('#say'), $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)');
const stop = text => { say.textContent = text; say.hidden = false; };
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' });
const mod = (a, n) => ((a % n) + n) % n, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), who = k => CAST[mod(k, CAST.length)];

const SLIT = .22, STROKE = 150; // the part of a pitch that is open, and how far a finger moves the bars by one pitch
let press, dpr = 1, size = [0, 0], before = 0;
let coarse = 1, slow = 0; // a machine that cannot keep up gets bigger dots
const animals = new Map(), sheet = [null, null, null]; // sheet: what each of the three inks holds now
const first = Math.max(0, CAST.findIndex(c => c.name === location.hash.slice(1)));
// at: angle of the bars in eighths of a turn. slide: how far they have moved across, in pitches. edge: how far they cover the paper, 0 not at all, 1 all of it
const FASTEST = 1.4;
const bars = { moved: 0, owed: 0, at: first, home: first, slide: 0, speed: 0, edge: 0, on: false, held: false }, idle = { since: 0, turns: 0 };

function load(name) { if (!animals.has(name)) animals.set(name, loadAnimal(gl, name).then(a => (animals.set(name, a), a), () => { animals.set(name, null); setTimeout(() => animals.delete(name), 6000); return null; })); const a = animals.get(name); return a instanceof Promise ? null : a; }
const ready = c => { let all = true; for (const h of c.herd ?? [{}]) if (!load(h.name ?? c.name)) all = false; return all; };

// the camera for this window: the whole animal in a wide one, closer to the head in a tall one
function frame(c) {
  const a = animals.get(c.name), s = c.shot, y = Math.abs(s.yaw) * Math.PI / 180, tall = clamp((1.35 - size[0] / size[1]) / .8, 0, 1), [x, up] = s.shift ?? [0, 0];
  const box = s.box ?? [(a.hi[1] - a.lo[1]) * Math.cos(y) + (a.hi[0] - a.lo[0]) * Math.sin(y), a.hi[2] - a.lo[2]];
  return { floor: a.lo[2], ...s, box, zoom: s.zoom * (1 + (s.tall[0] - 1) * tall), shift: [x + s.tall[1] * tall, up + s.tall[2] * tall] };
}

// keep the film in front of us and its two neighbours on the sheet
function print() {
  if (press.job) { press.run(3); if (!press.job) sheet[press.last].fresh = 0; return; }
  const k = Math.round(bars.at); for (const n of [k, k + 1, k - 1]) { const ink = mod(n, 3); if (sheet[ink]?.film === n || !ready(who(n))) continue;
    const c = who(n); sheet[ink] = { film: n, fresh: -1 }; press.last = ink; press.start(ink, mod(n, 8), (c.herd ?? [{}]).map(h => ({ ...h, animal: animals.get(h.name ?? c.name) })), frame(c)); return; }
  for (let i = 2; i < CAST.length; i++) if (!ready(who(k + i))) return; // fetch the rest one at a time, while there is nothing else to do
}

function resize() {
  const box = canvas.getBoundingClientRect(); dpr = devicePixelRatio || 1; dpr /= coarse; while (box.width * box.height * dpr * dpr > 9e6) dpr /= 2;
  const w = Math.max(2, Math.round(box.width * dpr)), h = Math.max(2, Math.round(box.height * dpr)); if (w === size[0] && h === size[1]) return; size = [w, h]; canvas.width = w; canvas.height = h;
  press.resize(w, h, Math.max(8, Math.round(clamp(box.width / 210, 4.6, 14) * dpr))); sheet.fill(null);
}

const across = () => { const a = bars.at * Math.PI / 4; return [Math.cos(a), Math.sin(a)]; }, reach = () => { const [c, s] = across(); return (Math.abs(c) * size[0] + Math.abs(s) * size[1]) / 2 + 40 * dpr; };
const touch = () => { idle.since = 0; idle.turns = 0; };
function turnTo(k) { bars.home = k; touch(); if (!bars.on) bars.on = true; }
function lift(on = !bars.on) { bars.on = on; touch(); }

// move the bars with a hand at (x, y) from the middle: a pull across them slides them, a pull along them turns them, like a wheel gripped at the rim
function pull(x, y, dx, dy) {
  const [c, s] = across(), arm = x * c + y * s, along = dy * c - dx * s, lever = Math.min(size[0], size[1]) / dpr * .45, grip = Math.max(Math.abs(arm), lever * .4) * (arm < 0 ? -1 : 1);
  bars.at += grip * along / (grip * grip + lever * lever) * 4 / Math.PI; push(dx, dy);
}
function push(dx, dy) { const [c, s] = across(); const d = (dx * c + dy * s) / STROKE; bars.owed += d; }
function settle(way = 0) { // let go: the bars drop into the nearest angle that has something in it, a little ahead of the way they were going
  bars.home = Math.round(bars.at + clamp(way, -1, 1) * .28);
}

const hands = new Map(); let grab = null;
const spot = e => [e.clientX - innerWidth / 2, innerHeight / 2 - e.clientY];
canvas.addEventListener('pointerdown', e => { if (e.button > 0) return; try { canvas.setPointerCapture(e.pointerId); } catch { /* a finger that is already gone */ } hands.set(e.pointerId, spot(e)); if (hands.size === 1) grab = { from: spot(e), at: bars.at, time: performance.now(), far: 0 }; bars.held = true; document.documentElement.classList.add('held'); touch(); });
canvas.addEventListener('pointermove', e => {
  const p = spot(e), q = hands.get(e.pointerId); if (!q) { if (e.pointerType === 'mouse' && !hands.size && last) { push(p[0] - last[0], p[1] - last[1]); idle.since = Math.min(idle.since, 4); } if (e.pointerType === 'mouse') last = p; return; }
  last = p; if (hands.size === 1) { grab.far += Math.hypot(p[0] - q[0], p[1] - q[1]); if (grab.far > 5) pull(q[0], q[1], p[0] - q[0], p[1] - q[1]); }
  else { const o = [...hands].find(([id]) => id !== e.pointerId)[1], a = Math.atan2(q[1] - o[1], q[0] - o[0]), b = Math.atan2(p[1] - o[1], p[0] - o[0]); bars.at += Math.atan2(Math.sin(b - a), Math.cos(b - a)) * 4 / Math.PI; push((p[0] - q[0]) / 2, (p[1] - q[1]) / 2); grab.far = 99; }
  hands.set(e.pointerId, p); touch();
});
let last = null; canvas.addEventListener('pointerleave', () => { last = null; });
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => {
  if (!hands.delete(e.pointerId) || hands.size) return; bars.held = false; document.documentElement.classList.remove('held'); hear();
  if (t === 'pointerup' && grab.far <= 5 && performance.now() - grab.time < 500) lift(); else settle((bars.at - grab.at) * 3); touch();
});
let wheel = 0, notch = 0;
canvas.addEventListener('wheel', e => {
  if (e.ctrlKey) return; e.preventDefault(); touch(); const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1, y = e.deltaY * unit, x = e.deltaX * unit, now = performance.now(); if (Math.abs(x) > Math.abs(y)) { bars.owed -= x / STROKE; return; }
  if (Math.abs(y) >= 90 && y === Math.trunc(y)) { if (now - notch > 160) turnTo(bars.home + Math.sign(y)); notch = now; return; } // a wheel with clicks
  if (!wheel) grab = { at: bars.at }; clearTimeout(wheel); bars.held = true; bars.at += y / 330; wheel = setTimeout(() => { wheel = 0; bars.held = hands.size > 0; settle((bars.at - grab.at) * 3); }, 170);
}, { passive: false });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const t = e.target.closest?.('button'); if (t && (e.key === ' ' || e.key === 'Enter')) return;
  const go = { ArrowUp: () => turnTo(bars.home + 1), ArrowDown: () => turnTo(bars.home - 1), ArrowRight: () => { bars.owed += .12; touch(); }, ArrowLeft: () => { bars.owed -= .12; touch(); }, ' ': () => lift(), Enter: () => lift() }[e.key]; if (go) { go(); hear(); e.preventDefault(); } else if (e.key === 'm') $('sound').click();
});
$('turn').onclick = () => turnTo(bars.home + 1); $('lift').onclick = () => lift();

// It works on paper too. One page is a film with nothing done to hide it, in black ink; the other is its bars, for a sheet of clear film.
const PAPER = [1512, 960, 12, 2]; // dots across, dots down, dots in a pitch, dots in a slit: 150 dots to the inch
function plates() {
  const c = who(Math.round(bars.at)); if (!press || !ready(c)) return false; const [w, h, pitch, open] = PAPER, own = [size, press], g = $('film').getContext('2d'), b = $('bars').getContext('2d');
  size = [w, h]; const p = new Press(gl); p.resize(w, h, pitch); p.start(0, 0, (c.herd ?? [{}]).map(a => ({ ...a, animal: animals.get(a.name ?? c.name) })), frame(c), true); while (p.run(4)); size = own[0];
  const dots = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, p.bed); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, dots); gl.bindFramebuffer(gl.FRAMEBUFFER, null); p.drop();
  $('film').width = $('bars').width = w; $('film').height = $('bars').height = h; const out = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4, v = dots[((h - 1 - y) * w + x) * 4] ? 0 : 255; out.data[o] = out.data[o + 1] = out.data[o + 2] = v; out.data[o + 3] = 255; } g.putImageData(out, 0, 0);
  b.fillStyle = '#fff'; b.fillRect(0, 0, w, h); b.fillStyle = '#000'; for (let x = 0; x < w; x += pitch) b.fillRect(x, 0, pitch - open, h); $('whom').textContent = c.says.toLowerCase(); return true;
}
addEventListener('beforeprint', plates); $('print').onclick = () => window.print();

// browsers only allow sound after a hand has done something, so it starts with the first click or key
let sound = null; const lamp = on => $('sound').setAttribute('aria-pressed', on);
function hear() { if (sound || !window.AudioContext) return; try { sound = new Sound(new AudioContext({ latencyHint: 'interactive' })); sound.ctx.resume(); lamp(true); } catch { /* it stays silent */ } }
$('sound').onclick = () => { if (sound) lamp(sound.toggle()); else hear(); };
document.addEventListener('visibilitychange', () => { sound?.hush(document.hidden); before = performance.now(); });

let clock = 0, told = null; const was = { slide: 0, moved: 0 };
function tick(now) {
  requestAnimationFrame(tick); if (gl.isContextLost()) return; const took = (now - before) / 1000 || 0, dt = Math.min(.05, took); before = now; clock += dt; slow = clamp(slow + (took > .045 && took < .4 ? 1 : -2), 0, 60); if (slow === 60 && coarse < 2.2) { coarse *= 1.5; slow = 0; } resize(); print();
  const here = sheet[mod(Math.round(bars.at), 3)], set = here?.film === Math.round(bars.at) && here.fresh >= 0;
  if (!bars.started && set && clock > 1.4) bars.started = bars.on = true; // first the paper, with nothing on it
  if (bars.started && !bars.held && !calm.matches) { idle.since += dt; if (idle.since > (bars.on ? 10 : 4.5)) { idle.since = 0; if (!bars.on) bars.on = true; else if (++idle.turns % 4 === 0) bars.on = false; else bars.home++; } }
  // turning: a heavy spring
  if (!bars.held) { const d = bars.home - bars.at; bars.turning = (bars.turning ?? 0) + (d * 14 - (bars.turning ?? 0) * 7.2) * dt; bars.turning = clamp(bars.turning, -.9, .9); bars.at += bars.turning * dt; if (Math.abs(d) < 4e-4 && Math.abs(bars.turning) < .004) { bars.at = bars.home; bars.turning = 0; } } else bars.turning = 0;
  // sliding: they drift by themselves, and stand still in a hand
  const beat = who(Math.round(bars.at)).beat * (calm.matches ? .4 : 1); bars.speed += ((bars.held ? 0 : beat) - bars.speed) * (1 - Math.exp(-dt * (bars.held ? 14 : 2.2))); bars.slide += bars.speed * dt;
  // However fast the hand is, the bars follow at no more than FASTEST steps of the walk a second, or the picture would flash. What they can't keep up with is let go.
  const step = clamp(bars.owed, -FASTEST * dt, FASTEST * dt); bars.slide += step; bars.moved += step; bars.owed = clamp(bars.owed - step, -.25, .25);
  // covering the paper: the whole grille comes in from one side, and its slits come with it
  const R = reach(), e0 = bars.edge, want = bars.on ? 1 : 0; bars.edge += (want - bars.edge) * (1 - Math.exp(-dt * 2.6)); if (Math.abs(want - bars.edge) < .002) bars.edge = want; const swept = (bars.edge - e0) * 2 * R / (press.pitch || 9);
  bars.slide += swept; const blur = Math.min(1 - SLIT, Math.abs(bars.slide - was.slide)); was.slide = bars.slide;
  for (const s of sheet) if (s && s.fresh >= 0) s.fresh = Math.min(1, s.fresh + dt * 3);
  const through = [0, 1, 2].map(i => { const s = sheet[i]; if (!s || s.fresh < 0) return 0; const d = Math.abs(s.film - bars.at); return d >= 1 ? 0 : Math.cos(d * Math.PI / 2) ** 2 * s.fresh; });
  const k = Math.round(bars.at), inks = [0, 1, 2].map(i => who(sheet[i] ? sheet[i].film : k + mod(i - k + 1, 3) - 1).ink);
  press.show({ angle: bars.at, slide: mod(bars.slide, 1), slit: SLIT + blur, dim: Math.sqrt(SLIT / (SLIT + blur)), inks, through, edge: (bars.edge * 2 - 1) * R, paper: .47, haze: 1 });
  if (sound) { sound.frame({ slide: bars.slide, edge: bars.edge, pushed: bars.moved - was.moved, voices: sheet.map((s, i) => s && s.fresh >= 0 ? { film: s.film, song: who(s.film).song, level: through[i], off: Math.abs(s.film - bars.at) } : null) }, dt); } was.moved = bars.moved;
  if (told !== k + '' + bars.on) { told = k + '' + bars.on; canvas.setAttribute('aria-label', bars.on ? `${who(k).says}, behind bars` : 'A sheet of paper with nothing on it'); $('turn').style.setProperty('--at', bars.home * -45 + 'deg'); $('lift').setAttribute('aria-pressed', !bars.on); document.documentElement.classList.toggle('bare', !bars.on); }
}

if (!gl) stop('This piece needs WebGL2, and this browser does not have it.');
else {
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stop('The graphics card has let go of the paper. Load the page again to get it back.'); });
  try { press = new Press(gl); requestAnimationFrame(tick); } catch (e) { stop('This piece could not start on this graphics card.'); throw e; }
}
