import { Renderer, BAR, BUTTON } from './render.js';
import { World, LAG, matrix } from './world.js';
import { Camera } from './camera.js';
import { Ink } from './ink.js';
import { Show } from './show.js';
import { Sound } from './sound.js';
import { TITLE, WIDTH } from './title.js';
import { mul, inv, at, size } from './affine.js';
import { WHOLE } from './palette.js';

const canvas = document.querySelector('canvas'), hush = document.querySelector('#hush'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const HAND = .088, ARROW = 'M0 0V17L4 13.4L6.700 19.400L9.400 18.200L6.800 12.400L12 12Z';   // the pointer's size in half heights
const PIXELS = 2.3e6;
let R; try { R = new Renderer(canvas); } catch { document.body.classList.add('sorry'); throw Error('This piece needs WebGL 2.'); }

const world = new World(); try { await world.load(fetch(new URL('walk.wasm', import.meta.url)).then(r => r.arrayBuffer())); } catch (e) { document.body.classList.add('sorry'); throw e; }
const camera = new Camera(world), ink = new Ink(R), sound = new Sound(), hover = new Float32Array([-9, 0, 0, 0]), lit = new Float32Array(32);
Object.assign(world, { swayWant: .01, holeWant: 0, frameWant: 1 });

// ---- colours: two sets are loaded at a time, and the picture goes from one to the other

const dye = { name: 'dusk', from: 0, mix: 0, want: 0, next: null, hue: null, slow: false };
function colours(name, hue, slow) { dye.slow = !!slow; dye.hue = hue === undefined ? null : hue; if (name === dye.name || dye.next) return; dye.next = name; R.colours(1, name); dye.want = 1; }
function dyeing(dt) {
  if (dye.next) { dye.mix = Math.min(1, dye.mix + dt / 2.2); if (dye.mix === 1) { R.colours(0, dye.next); dye.name = dye.next; dye.next = null; dye.mix = 0; } }
  if (dye.hue !== null) { const d = dye.hue - world.hue, near = d - Math.round(d); world.hue += near * Math.min(1, dt * 1.6); if (Math.abs(near) < .01) dye.hue = null; } else world.hue -= dt * (dye.slow ? .003 : .011);
}

// ---- the visitor's pointer

const pointer = { at: [.25, .3], here: false, mouse: false, down: null, still: 1e3 }, fingers = new Map(); let show, time = 0, idle = 0, tapped = null, quality = 1;
const place = e => [(e.clientX / innerWidth * 2 - 1) * world.wide, e.clientY / innerHeight * 2 - 1];
const reach = e => (e.pointerType === 'touch' ? 20 : 9) / innerHeight * 2;
const PARTS = { bar: 1, corner: 5, side: 5 };

/** Which of the three buttons on a title bar is there, or -1. They come before the corner that they are next to, and are larger for a finger. */
function button(hit, touch) {
  const px = innerHeight / 2 * size(hit.map), extra = touch ? 14 / px : 0; if (!hit.path.length || Math.abs(hit.v + 1 + BAR / 2) > BAR / 2 + extra) return -1;
  let best = -1, near = Math.max(BUTTON.r * 1.45, touch ? Math.min(.09, 22 / px) : 0);
  BUTTON.x.forEach((x, n) => { const d = Math.abs(hit.u + world.wide - x); if (d < near) { near = d; best = n; } }); return best;
}
function takeOver() { idle = 0; if (show.run) { show.stop(); camera.mode === 'fall' && camera.rest(1.6); } }

/** Holds a window by the point where it was taken, at whatever depth: the window is put where its own reflection meets the pointer. */
function grab(hit) {
  const slot = hit.path.at(-1), w = world.slots[slot], start = { ...w.now }, m0 = matrix(start), local = hit.part.name === 'bar' ? [hit.u, hit.v] : [hit.part.x ? hit.part.x * world.wide : hit.u, hit.part.y < 0 ? -1 - BAR : hit.part.y > 0 ? 1 : hit.v], q0 = at(m0, ...local);
  const pin = [-hit.part.x * world.wide, hit.part.y > 0 ? -1 - BAR : 1], fixed = at(m0, ...pin), way = [q0[0] - fixed[0], q0[1] - fixed[1]], long = Math.hypot(...way), turn = Math.atan2(way[1], way[0]);
  const put = q => {
    if (hit.part.name === 'bar') return { ...start, x: start.x + q[0] - q0[0], y: start.y + q[1] - q0[1] };
    const v = [q[0] - fixed[0], q[1] - fixed[1]]; let r = start.r, s, k = start.k;
    if (hit.part.name === 'corner') { s = start.s * Math.hypot(...v) / long; r += Math.atan2(v[1], v[0]) - turn; const square = Math.round(r / (Math.PI / 2)) * Math.PI / 2; if (Math.abs(r - square) < .03) r = square; s = Math.max(.05, Math.min(.965, s)); }
    else { const f = Math.max(.15, Math.min(4, (v[0] * way[0] + v[1] * way[1]) / long / long)); s = Math.max(.05, Math.min(.95 / Math.max(k, 1 / k), start.s * Math.sqrt(f))); k = start.k * (hit.part.x ? Math.sqrt(f) : 1 / Math.sqrt(f)); if (s * Math.max(k, 1 / k) > .965) s = .965 / Math.max(k, 1 / k); }
    const w = { ...start, r, s, k, x: 0, y: 0 }, p = at(matrix(w), ...pin); w.x = fixed[0] - p[0]; w.y = fixed[1] - p[1]; return w;
  };
  world.raise(slot); w.held = true; pointer.down = { kind: 'grab', slot, put, q: q0, path: hit.path, view: null, local, part: PARTS[hit.part.name] }; hover.set([slot, PARTS[hit.part.name], 1, 1]); sound.take();
}
function carry() {
  const g = pointer.down, w = world.slots[g.slot], p = pointer.at; if (!w) return;
  const where = q => { const M = matrix(g.put(q)); let m = world.view; g.path.forEach((n, d) => { m = mul(m, n === g.slot ? M : world.map(n, d)); }); return at(m, ...g.local); };
  let q = g.q; for (let n = 0; n < 5; n++) {
    const e = 1e-4, a = where(q), b = where([q[0] + e, q[1]]), c = where([q[0], q[1] + e]), j = [(b[0] - a[0]) / e, (b[1] - a[1]) / e, (c[0] - a[0]) / e, (c[1] - a[1]) / e], d = j[0] * j[3] - j[1] * j[2], x = p[0] - a[0], y = p[1] - a[1]; if (Math.abs(d) < 1e-7) break;
    const dx = (j[3] * x - j[2] * y) / d, dy = (j[0] * y - j[1] * x) / d, l = Math.hypot(dx, dy), k = Math.min(1, .5 / (l + 1e-9)); q = [q[0] + dx * k, q[1] + dy * k]; if (l < 1e-5) break;
  }
  if (Math.hypot(...q) > 6 || !q.every(isFinite)) return; const goal = g.put(q), moved = Math.hypot(goal.x - w.now.x, goal.y - w.now.y) + Math.abs(goal.r - w.now.r) + Math.abs(goal.s - w.now.s); g.q = q;
  const { x, y, r, s, k } = goal; Object.assign(w, { x, y, r, s, k }); Object.assign(w.now, { x, y, r, s, k }); sound.drag(moved, p[0] / world.wide, r);
}

/** A new window goes where there is room, a little turned, because that is where it does most. */
function open(x, y) {
  const have = world.windows.map(n => world.slots[n]), wide = world.wide; let best = null;
  if (x === undefined) for (let n = 0; n < 60; n++) {
    const s = have.length ? .24 + Math.random() * .24 : .84, spot = have.length ? [(Math.random() * 2 - 1) * (wide - s * wide * .55), (Math.random() * 2 - 1) * .62] : [0, .03];
    const room = Math.min(1.1, ...have.map(w => Math.hypot(w.now.x - spot[0], w.now.y - spot[1]) - w.now.s * .25)); if (!best || room > best.room) best = { room, spot, s };
  }
  const n = world.open({ x: x ?? best.spot[0], y: y ?? best.spot[1], s: best?.s ?? .34, r: have.length ? (Math.random() < .5 ? -1 : 1) * (.15 + Math.random() * .6) : .12, step: have.length ? .1 + Math.random() * .16 : .045 }); if (n >= 0) sound.open(); else sound.no(); return n;
}
const press = { take: () => sound.take(), click: () => sound.click(), open: () => sound.open() };

function push(hit, n) {
  const slot = hit.path.at(-1); sound.click();
  if (n === 0) { world.close(slot); sound.close(); } else if (n === 1) { world.holeWant = world.holeWant ? 0 : 1; world.frameWant = world.holeWant && ink.live.length ? 0 : 1; } else open();
}

canvas.addEventListener('pointerdown', e => {
  if (e.button) return; sound.start(); fingers.set(e.pointerId, place(e)); try { canvas.setPointerCapture(e.pointerId); } catch {}
  pointer.at = place(e); pointer.here = true; pointer.mouse = e.pointerType !== 'touch'; takeOver();
  if (fingers.size === 2) { if (pointer.down) letGo(true); pointer.down = { kind: 'pinch' }; return; } if (fingers.size > 1) return;
  const hit = camera.probe(...pointer.at, reach(e), 34 / innerHeight), n = button(hit, e.pointerType === 'touch');
  if (n >= 0) { pointer.down = { kind: 'button', hit, n }; hover.set([hit.path.at(-1), n + 2, 1, 1]); return; }
  if (PARTS[hit.part.name]) return grab(hit);
  const p = [hit.u, hit.v]; if (tapped && time - tapped.time < .4 && Math.hypot(tapped.at[0] - pointer.at[0], tapped.at[1] - pointer.at[1]) < .06) { tapped = null; open(...p); pointer.down = { kind: 'none' }; return; }
  pointer.down = { kind: 'draw', map: hit.map, path: hit.path, from: pointer.at, pen: null, last: p, smooth: p };
});
canvas.addEventListener('pointermove', e => {
  const p = place(e), before = pointer.at; pointer.here = true; pointer.mouse = e.pointerType !== 'touch'; if (e.pointerType === 'mouse') pointer.still = 0;
  if (pointer.down?.kind === 'pinch' && fingers.has(e.pointerId)) {
    const [a, b] = [...fingers.values()]; fingers.set(e.pointerId, p); const [c, d] = [...fingers.values()], u = [b[0] - a[0], b[1] - a[1]], v = [d[0] - c[0], d[1] - c[1]], l = u[0] * u[0] + u[1] * u[1]; if (l < 1e-6) return;
    const k = (u[0] * v[0] + u[1] * v[1]) / l, h = (u[0] * v[1] - u[1] * v[0]) / l; camera.move([k, h, -h, k, c[0] - k * a[0] + h * a[1], c[1] - h * a[0] - k * a[1]]); idle = 0; return;
  }
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, p); pointer.at = p; const down = pointer.down;
  if (down) idle = 0;
  if (down?.kind === 'draw') { const all = e.getCoalescedEvents?.() ?? []; for (const f of all.length ? all : [e]) stroke(place(f)); } else if (!down && Math.hypot(p[0] - before[0], p[1] - before[1]) > 0) point(e);
});
function stroke(p) {
  const d = pointer.down; if (!d.pen) { if (Math.hypot(p[0] - d.from[0], p[1] - d.from[1]) < .014) return; if (ink.live.reduce((n, s) => n + s.points.length, 0) > 1400) ink.wipe(time, .5, [ink.live[0]]); d.pen = ink.begin(.018 + .006 * Math.min(2, 1 / size(d.map))); d.pen.mine = true; ink.add(d.pen, ...d.last, time); }
  const to = at(inv(d.map), ...p); d.smooth = [d.smooth[0] + (to[0] - d.smooth[0]) * .5, d.smooth[1] + (to[1] - d.smooth[1]) * .5]; const l = Math.hypot(d.smooth[0] - d.last[0], d.smooth[1] - d.last[1]);
  if (l > .012) { ink.add(d.pen, ...d.smooth, time); d.last = d.smooth; sound.draw(l, p[1], p[0] / world.wide); }
}
function point(e) { if (e.pointerType === 'touch') return; const hit = camera.probe(...pointer.at, reach(e), 34 / innerHeight), n = button(hit), part = n >= 0 ? n + 2 : PARTS[hit.part.name] ?? 0; if (part) { hover[0] = hit.path.at(-1); hover[1] = part; pointer.over = true; } else pointer.over = false; }
function letGo(lost) {
  const d = pointer.down; pointer.down = null; hover[3] = 0; pointer.over = false; if (!d) return;
  if (d.kind === 'grab') { const w = world.slots[d.slot]; if (w) { w.held = false; w.pace = 9; } sound.drop(); }
  if (d.kind === 'button' && !lost) { const hit = camera.probe(...pointer.at, .03, 20 / innerHeight); if (hit.path.at(-1) === d.hit.path.at(-1)) push(d.hit, d.n); }
  if (d.kind === 'draw') { if (d.pen) ink.end(d.pen); else if (!lost) { tapped = { time, at: pointer.at }; sound.tap(pointer.at[1], pointer.at[0] / world.wide); } }
}
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, e => { fingers.delete(e.pointerId); if (pointer.down?.kind === 'pinch' && fingers.size) return; letGo(type === 'pointercancel'); });
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !pointer.down) { pointer.over = false; pointer.still = 1e3; } });
canvas.addEventListener('wheel', e => {
  e.preventDefault(); takeOver(); pointer.at = place(e); const d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1); if (d > 0 && world.hole > .5 && size(world.view) < 1.05) world.holeWant = 0;
  camera.zoom(-Math.max(-240, Math.min(240, d)) * (e.ctrlKey ? .011 : .0021), ...pointer.at);
}, { passive: false });
canvas.addEventListener('contextmenu', e => { if (e.pointerType === 'touch') e.preventDefault(); });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key, top = world.windows.at(-1);
  if (k === ' ' || k === 'ArrowRight' || k === 'Enter') { if (e.target === hush) return; show.stop(); show.play(show.rest()); } else if (k === '+' || k === '=' || k === 'n') { takeOver(); open(); } else if (k === '-' || k === 'x') { takeOver(); if (top !== undefined) { world.close(top); sound.close(); } }
  else if (k === 'g') { takeOver(); push({ path: [top] }, 1); } else if (k === 'Backspace' || k === 'Delete') { takeOver(); ink.wipe(time); } else if (k === 'ArrowUp' || k === 'ArrowDown') { takeOver(); camera.zoom(k === 'ArrowUp' ? .5 : -.5, 0, 0); } else if (k === 'm') hush.click(); else return;
  sound.start(); e.preventDefault();
});
hush.addEventListener('click', () => { sound.start(); const quiet = hush.getAttribute('aria-pressed') !== 'true'; hush.setAttribute('aria-pressed', quiet); sound.mute(quiet); });
document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));

// ---- size and pictures

function fit() {
  const w = innerWidth, h = innerHeight, k = Math.min(devicePixelRatio || 1, Math.sqrt(PIXELS / (w * h))) * quality; canvas.width = Math.max(2, Math.round(w * k)); canvas.height = Math.max(2, Math.round(h * k)); world.wide = w / h; world.effort = quality * quality;
  const s = HAND * h / 2 / 128, d = Math.min(120, Math.ceil(HAND * h / 2)); // the real pointer is the same arrow, so that nobody can tell which one is theirs
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${d}" height="${d}" viewBox="0 0 128 128"><path transform="translate(7 7) scale(5.700)" d="${ARROW}" fill="#111" stroke="#fff" stroke-width="1.600" stroke-linejoin="round"/></svg>`;
  canvas.style.cursor = `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${Math.round(7 * s)} ${Math.round(7 * s)}, default`;
}
function pictures() {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 2048; c.height = 512; g.fillStyle = '#fff'; g.save(); const k = 1.42; g.translate(1024 - WIDTH * k / 2, 128 + 35 * k); g.scale(k, k); g.fill(new Path2D(TITLE)); g.restore();
  g.translate(14, 256 + 14); g.scale(11.4, 11.4); g.lineJoin = 'round'; g.lineWidth = 1.6; g.strokeStyle = '#fff'; const p = new Path2D(ARROW); g.stroke(p); g.fillStyle = '#111'; g.fill(p); R.atlas(c);
}

// ---- every frame

let last = 0, slow = 0, quick = 0, tries = 0, frames = 0, alone = 0;
function frame(ms) {
  requestAnimationFrame(frame); try { if (!R.ready()) return; } catch (e) { document.body.classList.add('sorry'); throw e; } if (!frames++) { last = ms; pictures(); R.colours(0, dye.name); R.colours(1, dye.name); show.play(); document.body.classList.add('on'); }
  const gap = (ms - last) / 1000, dt = Math.min(.05, Math.max(0, gap)); last = ms; time += dt; pointer.still += dt; idle += dt;
  // fewer pixels when the frames come too slowly, and more again, a few times at most, when they don't
  if (gap > .042 && gap < .3) { slow += 1; quick = 0; } else { slow = Math.max(0, slow - .5); quick += gap; }
  if (slow > 45 && quality > .55) { quality *= .85; slow = quick = 0; fit(); } else if (quality < 1 && quick > 9 && tries < 4) { quality = Math.min(1, quality / .85); tries++; quick = 0; fit(); }
  if (!show.run && !pointer.down && idle > 26) { camera.pull = 0; show.play(show.rest()); }
  if (!world.windows.length && !show.run && !pointer.down) { alone += dt; if (alone > 1.3) { alone = 0; open(); } } else alone = 0;      // it can't leave it at that
  show.tick(calm.matches ? dt * .6 : dt, time); if (pointer.down?.kind === 'grab') carry();
  if (camera.mode === 'user' && Math.abs(camera.pull) < .01 && idle > 4 && !pointer.down) camera.rest(2);
  world.sway += ((calm.matches ? 0 : world.swayWant) - world.sway) * Math.min(1, dt * 1.5); const open_ = world.holeWant - world.hole; world.hole += Math.sign(open_) * Math.min(Math.abs(open_), dt * 1.6); const fr = world.frameWant - world.frame; world.frame += Math.sign(fr) * Math.min(Math.abs(fr), dt * 1.6);
  dyeing(dt); world.tick(dt, time); camera.tick(dt); ink.tick(time);
  if (!pointer.down && show.run === null) { const want = pointer.over ? 1 : 0; hover[2] += (want - hover[2]) * Math.min(1, dt * 14); }
  // the pointer belongs to the window on the way down to it that is nearest to the size of the screen
  const ours = pointer.here && (pointer.still < 6 || pointer.down || !show.run), p = ours ? pointer.at : show.hand; let home = world.view; { const hit = camera.probe(...p, 0, .4); let m = world.view; hit.path.forEach((n, d) => { m = mul(m, world.map(n, d)); if (Math.abs(Math.log(size(m))) < Math.abs(Math.log(size(home)))) home = m; }); }
  const h = at(inv(home), ...p); world.hand = [h[0], h[1], 1]; canvas.classList.toggle('bare', !ours || !pointer.mouse);
  const lists = world.list(canvas.width, canvas.height), mark = ink.live[0]?.points; sound.tick(dt, camera.rate, world.windows.length);
  R.frame({ ...lists, wide: world.wide, mix: dye.mix, time, thr: world.thr, hole: world.hole * world.hole * (3 - 2 * world.hole), frame: world.frame, hover, lit: sound.lights(lit, world.windows), back: world.hue, span: 1 - (WHOLE.includes(dye.next ?? dye.name) ? 0 : .8 * world.hole), lag: LAG, lead: world.lead, leaf: mark ? [mark[0].x, mark[0].y, mark.at(-1).x, mark.at(-1).y] : [0, 0, 0, 0], leafWidth: ink.live[0]?.width ?? .02, leafy: mark ? world.hole : 0, hand: world.handAt, handSize: HAND, away: ours && pointer.mouse ? [(p[0] / world.wide * .5 + .5) * canvas.width, (p[1] * .5 + .5) * canvas.height] : [-1e4, 0] });
}
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); document.body.classList.add('lost'); });
show = new Show({ calm: calm.matches, world, camera, ink, colours, hover, press: name => press[name](), pointer: () => pointer.here && pointer.still < 6 ? pointer.at : show.hand });
addEventListener('resize', fit); fit(); requestAnimationFrame(frame);
