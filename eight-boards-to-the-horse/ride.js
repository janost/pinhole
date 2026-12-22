'use strict';
/* Who is holding the throttle. When nobody is pointing at anything the rider plays a tune
   of his own, one bar to the turn, and the camera wanders. */

// [row, beats], four beats to the turn.
const TUNE = [
  [0, 4], [2, 2], [4, 2], [5, 3], [4, 1], [4, 4],
  [5, 2], [7, 2], [4, 3], [2, 1], [1, 2], [2, 1], [1, 1], [0, 4],
  [4, 3], [5, 1], [7, 4], [6, 2], [5, 2], [4, 4],
  [3, 3], [4, 1], [5, 2], [3, 2], [2, 2], [1, 2], [6, 8],
  [7, 4], [4, 2], [5, 2], [3, 4], [2, 2], [0, 2], [1, 4], [4, 4],
  // Eight cylinders: a lamp for every row, lit one a bar.
  [7, 4], [4, 4], [0, 4], [2, 4], [5, 4], [3, 4], [1, 4], [6, 4],
  [7, 4], [5, 2], [7, 2], [4, 4], [2, 2], [4, 2], [1, 2], [6, 2], [7, 8]
];
const BEATS = TUNE.reduce((s, n) => s + n[1], 0), LIGHTING = [7, 4, 0, 2, 5, 3, 1, 6], TUTTI = 92, TUTTI_END = BEATS - 2;
// Where the camera wants to be: [bar, view, row to stand beside].
const SHOTS = [[0, .25, 0], [5.4, 0, 0], [8.6, .25, 0], [10, .5, 4], [12.4, 0, 6], [17, .25, 3], [19.5, .5, 3], [22, .72, 3], [25, 1, 0], [30.4, .25, 0], [34.2, .4, 0], [36.4, .25, 0]];
const WHO = [];
{ let b = 0; for (const [row, n] of TUNE) for (let i = 0; i < n; i++) WHO[b++] = row; }

const $ = s => document.querySelector(s);
const ui = { btn: $('#go'), note: $('#note'), hint: $('#hint'), bar: $('#kiln i') };
const me = { x: 0, y: 0, moved: -99, scrolled: -99, over: null, inside: false, down: 0, held: false, user: new Set(), fresh: false };
let sound = null, beat0 = 0;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;   // no swooping about

// The row under the pointer: follow the ray to the far side of the barrel.
function rowAt(px, py) {
  const M = matrices(0, 0, 0, 0), t = Math.tan(cam.f / 2), x = (px / innerWidth * 2 - 1) * t * innerWidth / innerHeight, y = (1 - py / innerHeight * 2) * t;
  const d = [0, 1, 2].map(i => M.f[i] + M.r[i] * x + M.u[i] * y), e = cam.p;
  // Height above the wall and position across it, in the wall's own (flared) coordinates.
  const at = q => {
    const X = e[0] + d[0] * q, Y = e[1] + d[1] * q - R, r = Math.hypot(X, Y), z = e[2] + d[2] * q - ROWS.zMax, { s, c } = bowl;
    const k = Math.max(.05, 1 + ((r - R) * s + z * c) * s / R), L = s > .001 ? -R * Math.log(k) / s : -((r - R) * s + z * c);
    return [((R - r) * c + z * s) / k, ROWS.zMax - L];
  };
  let last = at(.1);
  for (let q = .3; q < 60; q *= 1.02) {
    const now = at(q);
    if (last[0] > .3 && now[0] <= .3) {
      let a = q / 1.02, b = q;
      for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (at(m)[0] > .3) a = m; else b = m; }
      const u = at(b)[1], i = ROWS.findIndex(r => Math.abs(u - r.z) < r.width / 2 + GAP / 2);
      if (i >= 0) return i;
    }
    last = now;
  }
  return null;
}

const WORDS = ['do', 're', 'mi', 'fa', 'so', 'la', 'ti', 'do'];
function caption() {
  const r = ROWS[S.sel], g = gcd(r.n, 48);
  const all = S.pinned.size === 8, id = all ? 'all' : S.sel;
  if (S.lamp < .5 || ui.last === id) return;
  ui.last = id;
  if (all) { ui.note.innerHTML = '<b>tutti</b> 564 figures, eight lamps'; return; }
  ui.note.innerHTML = `<b>${WORDS[S.sel]}</b> ${r.n} ${r.one} to the turn <span>${r.n / g}:${48 / g}</span>`;
  ui.note.classList.add('on');
}

function conduct(now) {
  const beat = (S.th - beat0) * 4, idle = now - me.moved, b = mod(Math.floor(beat), BEATS);
  const steering = me.inside && me.over !== null && idle < (me.held ? 1e9 : 9);
  if (!S.ride || S.rideT < LAMP_AT + 1) { S.sel = 0; if (S.ride) beat0 = Math.ceil(S.th); }
  else if (beat < 0 && !steering) S.sel = 0;
  else S.sel = steering ? me.over : WHO[b];
  const next = new Set(me.user);
  if (S.ride && beat > 0 && idle > 9) for (let i = 0; i < 8; i++) if (b >= TUTTI + i * 4 && b < TUTTI_END) next.add(LIGHTING[i]);
  S.pinned = next;
  // Camera: follows the tune unless somebody has scrolled lately.
  if (steering) cam.row = S.sel;
  cam.pull = steering ? .4 : 1;
  if (!calm && now - me.scrolled > 30 && idle > 9 && S.ride && S.rideT > LAMP_AT + 1) {
    let i = SHOTS.length - 1; while (i && b / 4 < SHOTS[i][0]) i--;
    S.viewT = SHOTS[i][1]; cam.row = SHOTS[i][2];
  }
  cam.dx = idle < 20 && me.inside ? me.x / innerWidth * 2 - 1 : Math.sin(now * .11) * .35;
  cam.dy = idle < 20 && me.inside ? 1 - me.y / innerHeight * 2 : Math.sin(now * .083) * .25;
  if (S.ride && S.rideT > LAMP_AT) S.day += S.lastDt / 165;
}

// ------------------------------------------------------------------ hands

function start() {
  if (S.ride) return;
  document.body.classList.add('riding');
  if (!sound) { try { sound = new Sound(new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' })); } catch (e) { console.warn('no sound', e); } }
  sound && sound.kick();
  setTimeout(() => { S.ride = true; S.rideT = 0; }, 1100);
  setTimeout(() => ui.hint.classList.add('on'), 11000);
  setTimeout(() => ui.hint.classList.remove('on'), 26000);
}
ui.btn.addEventListener('click', start);

const move = e => { me.x = e.clientX; me.y = e.clientY; me.inside = me.fresh = true; me.moved = S.now; };
canvas.addEventListener('pointermove', move);
canvas.addEventListener('pointerleave', () => { if (!me.held) { me.inside = false; me.moved = Math.min(me.moved, S.now - 7); } });
canvas.addEventListener('pointerdown', e => { move(e); if (!S.ride) return; me.down = performance.now(); me.held = true; me.press = rowAt(me.x, me.y); me.over = me.press ?? me.over; try { canvas.setPointerCapture(e.pointerId); } catch {} });
const let_go = e => {
  if (!me.held) return;
  me.held = false;
  if (performance.now() - me.down < 240 && me.press !== null && e.type === 'pointerup') me.user.has(me.press) ? me.user.delete(me.press) : me.user.add(me.press);
  if (e.pointerType === 'touch') me.moved = S.now - 4;
};
canvas.addEventListener('pointerup', let_go);
canvas.addEventListener('pointercancel', let_go);
const pull = d => { me.scrolled = S.now; S.viewT = clamp(S.viewT + d); };
addEventListener('wheel', e => { e.preventDefault(); pull(e.deltaY * (e.deltaMode ? 20 : 1) * .0009); }, { passive: false });
addEventListener('contextmenu', e => e.preventDefault());
// Two fingers do what the wheel does.
let pinch = 0;
canvas.addEventListener('touchmove', e => {
  if (e.touches.length < 2) { pinch = 0; return; }
  const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  if (pinch) pull((pinch - d) * .003);
  pinch = d; me.held = false;
}, { passive: true });
canvas.addEventListener('touchend', () => { pinch = 0; });
const keys = new Set();
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (!S.ride && (k === ' ' || k === 'Enter') && document.activeElement !== ui.btn) { e.preventDefault(); return start(); }
  if (!S.ride) return;
  if (k === ' ') { e.preventDefault(); keys.add(' '); }
  if (k >= '1' && k <= '8' && !e.repeat) { const i = +k - 1; if (me.over === i && me.inside && S.now - me.moved < 9) me.user.has(i) ? me.user.delete(i) : me.user.add(i); me.over = i; me.inside = true; me.moved = S.now; }
  if (k === 'ArrowUp' || k === 'ArrowDown') pull(k === 'ArrowUp' ? .12 : -.12);
  if (k === 'm' && sound) (me.mute = !me.mute) ? sound.hush() : sound.wake();
});
addEventListener('keyup', e => keys.delete(e.key));
addEventListener('blur', () => { keys.clear(); me.held = false; });
document.addEventListener('visibilitychange', () => { if (sound && !me.mute) document.hidden ? sound.hush() : sound.wake(); });

// ------------------------------------------------------------------ frame

function tick(dt) {
  S.lastDt = dt;
  const gas = keys.has(' ') || (me.held && performance.now() - me.down > 240) ? 1 : 0;
  S.gas += (gas - S.gas) * (1 - Math.exp(-dt * (gas ? 1.6 : 2.4)));
  if (S.gas < .002 && !gas) S.gas = 0;
  // Only ask when the hand moves. The camera leans towards the row, and must not talk itself into the next one.
  if (me.fresh && S.ride) { me.fresh = false; me.over = rowAt(me.x, me.y) ?? me.over; }
  conduct(S.now);
  canvas.style.cursor = S.ride && S.now - me.moved > 4 ? 'none' : S.ride ? 'pointer' : '';
  step(dt);
  sound && sound.tick();
  caption();
  if (!ui.ready) {
    ui.bar.style.transform = `scaleX(${kiln.done / kiln.total})`;
    if (kiln.ready) { ui.ready = true; document.body.classList.add('fired'); }
  }
}

// Spend whatever the GPU has left on more flashes per frame, and fewer pixels if it has none.
const pace = { t: 0, n: 0, wait: 0 };
function govern(dt) {
  if (document.hidden || !kiln.ready) return;
  pace.t += dt; pace.n++;
  if (pace.t < 1.2) return;
  const ms = pace.t / pace.n * 1000; pace.t = pace.n = 0;
  if (ms > 21.5) {
    if (Q.subs > 2) Q.subs--; else if (Q.lod > .65) Q.lod = .6; else if (Q.scale > .55) Q.scale *= .86; else Q.subs = 1;
    pace.wait = 14;
  } else if (ms < 17.6 && --pace.wait < 0 && Q.subs < 4) { Q.subs++; pace.wait = 25; }
}

let then = performance.now();
function loop(t) {
  requestAnimationFrame(loop);
  const raw = (t - then) / 1000, dt = clamp(raw, 0, .05); then = t;
  govern(Math.min(raw, .2));
  tick(dt); render(dt);
}
requestAnimationFrame(loop);
