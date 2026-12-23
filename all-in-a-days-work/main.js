import { start, gl, clamp, mix, smooth, random } from './gl.js';
import { load } from './data.js';
import { makeRenderer } from './render.js';
import { LOG, SHOTS, AFTER, PEOPLE } from './log.js';
import { LENGTH, hourOf, secondOf, yearAt, hourAt, yearLabel, clock, light, PER_HOUR } from './time.js';
import { Sound } from './sound.js';

const $ = q => document.querySelector(q), body = document.body.classList, view = $('#view'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
start(view);
const pause = () => new Promise(r => setTimeout(r, 0)), done = v => $('#on').style.setProperty('--done', v);
view.width = 640; view.height = Math.round(640 * innerHeight / innerWidth); done(.05);
const city = await load(); done(.2); await pause();
const R = await makeRenderer(view, city, pause, done);
const sound = new Sound();

// ---------- where we are ----------
// sec runs along the day at the pace of the diary; after midnight it carries on for the epilogue
const EPILOGUE = AFTER[AFTER.length - 1][0];
let sec = 0, mode = 'wait', shown = -1, tick = 0;               // wait, play, stop, back
const hour = () => sec >= LENGTH ? 24 : hourOf(sec);

const D = Math.PI / 180;
const path = [...SHOTS.map(s => [secondOf(s[0]), ...s.slice(1)]), ...AFTER.map(s => [LENGTH + s[0], ...s.slice(1)])].map(([t, x, n, d, b, p]) => { const y = R.maps.ground(x, -n); return [t, x, -n, y, Math.log(d), b * D, p * D]; });
/** A smooth line through the camera positions. */
function shot(t) {
  t = clamp(t, 0, path[path.length - 1][0]); let i = 0; while (i < path.length - 2 && path[i + 1][0] <= t) i++;
  const a = path[Math.max(0, i - 1)], b = path[i], c = path[i + 1], d = path[Math.min(path.length - 1, i + 2)], w = c[0] - b[0], u = (t - b[0]) / w, u2 = u * u, u3 = u2 * u;
  // tangents that never overshoot, so the camera arrives where it was sent
  const soft = (p, q) => p * q > 0 ? 2 * p * q / (p + q) : 0, rise = (p, q, k) => (q[k] - p[k]) / (q[0] - p[0]);
  const v = k => { const s = rise(b, c, k), m0 = i ? soft(rise(a, b, k), s) : s, m1 = d !== c ? soft(s, rise(c, d, k)) : 0; return (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * w * m0 + (3 * u2 - 2 * u3) * c[k] + (u3 - u2) * w * m1; };
  return { at: [v(1), v(3), v(2)], dist: Math.exp(v(4)), yaw: v(5), pitch: v(6) };
}

// ---------- the visitor's hand on the camera ----------
let aside = 0;
const hand = { x: 0, z: 0, yaw: 0, pitch: 0, zoom: 0, idle: 99 };
function camera(dt) {
  const c = shot(sec); hand.idle += dt;
  if (mode === 'play' && !holding.size && hand.idle > 7) { const k = Math.exp(-dt * smooth(7, 16, hand.idle) * .45); for (const q of ['x', 'z', 'yaw', 'pitch', 'zoom']) hand[q] *= k; }   // drift back to the tour
  c.yaw += Math.sin(tick * .07) * .07 * (1 - smooth(0, 1, aside)); if (mode !== 'wait') aside = held ? 1 : Math.min(1, aside + dt * .3);
  const dist = clamp(c.dist * Math.exp(hand.zoom), 140, 11000); hand.zoom = Math.log(dist / c.dist);
  const pitch = clamp(c.pitch + hand.pitch, .05, 1.45); hand.pitch = pitch - c.pitch;
  const x = clamp(c.at[0] + hand.x, -9000, 9000), z = clamp(c.at[2] + hand.z, -9000, 9000), y = hand.x || hand.z ? mix(c.at[1], R.maps.ground(x, z), clamp(Math.hypot(hand.x, hand.z) / 200)) : c.at[1];
  return { at: [x, y, z], dist, yaw: c.yaw + hand.yaw, pitch, blur: mix(.62, .3, smooth(700, 4000, dist)), off: innerWidth > innerHeight ? [aside * .17, aside * .07] : [(1 - aside) * .42, aside * .2 - (1 - aside) * .1] };
}

// ---------- the card in the corner ----------
const digits = [...'00:00'].map(c => { const i = document.createElement('i'); i.textContent = c; if (c === ':') i.className = 'c'; $('#clock').append(i); return i; });
const put = (el, t) => { if (el.textContent !== t) el.textContent = t; };
let noteTimer;
function card(h) {
  const c = h >= 24 ? '24:00' : clock(h); [...c].forEach((d, i) => put(digits[i], d)); put($('#year'), yearLabel(h));
  let i = LOG.length - 1; while (i > 0 && LOG[i].h > h + 1e-6) i--;
  if (mode === 'back') i = -1;
  if (i === shown) return; shown = i;
  clearTimeout(noteTimer); const n = $('#note'); n.classList.add('gone'); if (i >= 0) noteTimer = setTimeout(() => { put(n, LOG[i].text); n.classList.remove('gone'); }, 300);
}

// ---------- the day, along the bottom: how many people were on site ----------
const rule = $('#rule'), rg = rule.getContext('2d'), range = $('#time'); let strip, RW, RH, X0, X1, base;
function drawStrip() {
  const k = Math.min(2, devicePixelRatio), w = rule.clientWidth, h = rule.clientHeight; if (!w) return; rule.width = w * k; rule.height = h * k; RW = w; RH = h;
  const st = getComputedStyle($('#card')).left; X0 = parseFloat(st) || 28; X1 = w - X0; const small = h < 80 + 0; base = h - (small ? 24 : 30) - parseFloat(getComputedStyle(range).bottom || 0);
  strip = document.createElement('canvas'); strip.width = rule.width; strip.height = rule.height; const g = strip.getContext('2d'); g.scale(k, k);
  const x = t => X0 + (X1 - X0) * t / 24, top = v => base - 3 - Math.sqrt(v / 2850) * (base - 14);
  const sh = g.createLinearGradient(0, 0, 0, h); sh.addColorStop(0, '#05080f00'); sh.addColorStop(1, '#05080fb0'); g.fillStyle = sh; g.fillRect(0, 0, w, h);
  const grad = g.createLinearGradient(X0, 0, X1, 0); for (const [t, c] of [[0, '#2c3f7d'], [4.4, '#33468a'], [5.5, '#8a62a4'], [6.3, '#ff9467'], [7.1, '#ffcf8e'], [9, '#a5d2ee'], [13, '#8cc4ea'], [17, '#b5d6e6'], [18.7, '#ffd08a'], [19.8, '#ff8a58'], [20.5, '#8d5f9c'], [21.6, '#3a4a8c'], [22.7, '#3d4d8f'], [22.95, '#ffcb78'], [23.24, '#ffcb78'], [23.262, '#26345f'], [23.29, '#26345f'], [23.31, '#ffb95c'], [24, '#fff0cf']]) grad.addColorStop(t / 24, c);
  g.fillStyle = grad; g.beginPath(); g.moveTo(X0, base);
  for (const [y, v] of PEOPLE) g.lineTo(x(hourAt(y)), top(v)); g.lineTo(X1, base); g.fill();
  g.fillStyle = '#fff'; g.font = '14px Marcellus, serif'; g.textBaseline = 'top'; g.shadowColor = '#000'; g.shadowBlur = 4;
  for (let i = 0; i <= 24; i++) { const big = i % 6 === 0; g.globalAlpha = big ? .9 : .4; g.fillRect(x(i) - .5, base + 2, 1, big ? 6 : 3); if (big) { g.textAlign = i === 0 ? 'left' : i === 24 ? 'right' : 'center'; g.fillText(String(i).padStart(2, '0') + (w > 480 ? ':00' : ''), x(i) + (i === 0 ? -1 : i === 24 ? 1 : 0), base + 10); } }
  g.globalAlpha = 1;
}
function drawRule(h, L) {
  if (!strip) return; const k = rule.width / RW, x = X0 + (X1 - X0) * h / 24; rg.setTransform(1, 0, 0, 1, 0, 0); rg.clearRect(0, 0, rule.width, rule.height);
  rg.globalAlpha = .42; rg.drawImage(strip, 0, 0); rg.globalAlpha = 1; rg.save(); rg.beginPath(); rg.rect(0, 0, x * k, base * k); rg.clip(); rg.drawImage(strip, 0, 0); rg.restore();
  rg.setTransform(k, 0, 0, k, 0, 0); const day = L.alt > -1, y = base; rg.shadowColor = day ? '#ffb45e' : '#9db8ff'; rg.shadowBlur = 14 * k; rg.fillStyle = day ? '#ffe2ae' : '#eef2ff'; rg.beginPath(); rg.arc(x, y, 7.5, 0, 7); rg.fill(); rg.shadowBlur = 0; rg.shadowColor = '#0000';
}

// ---------- hands on ----------
const holding = new Map(); let grabbed = null, last = null, moved = 0, wasPlaying = false, frameInfo = null;
const project = (x, y, z, w = 1) => { const m = frameInfo.VP, c = [0, 1, 3].map(i => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i] * w); return c[2] <= 0 ? null : [(c[0] / c[2] * .5 + .5) * innerWidth, (.5 - c[1] / c[2] * .5) * innerHeight, c[2]]; };
const lampAt = h => { const L = light(h), d = L.byMoon ? L.moon : L.sun; return d[1] < -.02 ? null : project(...d, 0); };
const go = s => { sec = clamp(s, 0, LENGTH); shown = -2; $('#again').hidden = true; body.remove('over'); sparks.length = 0; };
view.addEventListener('pointerdown', e => {
  if (!frameInfo || !body.contains('started')) return; view.setPointerCapture(e.pointerId); holding.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; body.add('held');
  const s = lampAt(hour()); if (holding.size === 1 && s && Math.hypot(s[0] - e.clientX, s[1] - e.clientY) < 44) { grabbed = true; wasPlaying = mode === 'play'; mode = 'stop'; } else grabbed = null;
  if (e.pointerType !== 'mouse') label(e.clientX, e.clientY);
});
view.addEventListener('pointermove', e => {
  const p = holding.get(e.pointerId);
  if (!p) { if (e.pointerType === 'mouse') { last = [e.clientX, e.clientY]; const s = frameInfo && lampAt(hour()); body.toggle('sky', !!s && Math.hypot(s[0] - e.clientX, s[1] - e.clientY) < 44); } return; }
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); if (moved > 8) last = null;
  if (grabbed) {                                             // pulling the sun along pulls the day along
    const h = hour(), a = lampAt(h), b = lampAt(Math.min(24, h + .02)), v = a && b ? (b[0] - a[0]) / .02 : 0; if (Math.abs(v) > 20) go(secondOf(clamp(h + clamp(dx / v, -.6, .6), 0, 23.99)));
  } else if (holding.size > 1) {
    const [q] = [...holding].filter(([id]) => id !== e.pointerId).map(x => x[1]), d0 = Math.hypot(p[0] - q[0], p[1] - q[1]), d1 = Math.hypot(e.clientX - q[0], e.clientY - q[1]); hand.zoom -= Math.log(Math.max(d1, 10) / Math.max(d0, 10)); pan(dx / 2, dy / 2);
    hand.yaw -= Math.atan2((p[0] - q[0]) * (e.clientY - q[1]) - (p[1] - q[1]) * (e.clientX - q[0]), (p[0] - q[0]) * (e.clientX - q[0]) + (p[1] - q[1]) * (e.clientY - q[1]));
  } else if (e.shiftKey || e.buttons & 6) pan(dx, dy);
  else { hand.yaw -= dx * .0042; hand.pitch += dy * .0032; }
  hand.idle = 0; holding.set(e.pointerId, [e.clientX, e.clientY]);
});
const drop = e => { holding.delete(e.pointerId); if (!holding.size) { body.remove('held'); if (grabbed) { grabbed = null; mode = wasPlaying ? 'play' : 'stop'; } } };
view.addEventListener('pointerup', drop); view.addEventListener('pointercancel', drop); view.addEventListener('lostpointercapture', drop);
view.addEventListener('pointerleave', () => { last = null; }); view.addEventListener('contextmenu', e => e.preventDefault());
function pan(dx, dy) { const c = frameInfo.cam, k = c.dist * .54 / innerHeight, s = Math.sin(c.yaw), q = Math.cos(c.yaw); hand.x -= (dx * q + dy * s * 1.6) * k; hand.z -= (-dx * s + dy * q * 1.6) * k; }
view.addEventListener('wheel', e => { e.preventDefault(); if (!body.contains('started')) return; const u = e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? 400 : 1; hand.zoom += clamp(e.deltaY * u, -160, 160) * (e.ctrlKey ? .008 : .0016); hand.idle = 0; }, { passive: false });

// names of things under the pointer
const tag = $('#tag');
function label(x, y) {
  let best = null, score = 1e9; const year = yearAt(hour());
  if (mode !== 'back') for (const s of R.works.sites) {
    if (!s.label || year < s.b || year > s.e || s.name === 'bank') continue; const p = project(s.x, s.y + Math.min(s.top * .4, 24), s.z); if (!p) continue;
    const r = clamp(s.r * innerHeight / (p[2] * .54) * .55, 9, 150), d = Math.hypot(p[0] - x, p[1] - y); if (d < r && d / r + r / 300 + (s.r > 200) < score) { score = d / r + r / 300 + (s.r > 200); best = [s, p]; }
  }
  const c = $('#card').getBoundingClientRect(); if (x < c.right * .7 && y > c.top - 50) best = null;      // never on top of the clock
  tag.classList.toggle('up', !!best); if (!best) return;
  const [s] = best, up = s.b < 9000 ? clock(hourAt(s.b)) : ''; put(tag.firstChild, up); put(tag.lastChild, s.label);
  const w = tag.offsetWidth, l = x + 18 + w > innerWidth - 12 ? x - 18 - w : x + 18; tag.style.transform = `translate(${Math.max(12, l)}px, ${clamp(y - 12, 8, innerHeight - 80)}px)`;
}

range.addEventListener('input', () => { if (mode === 'back') return; go(secondOf(range.value / 60)); if (range.value === '1440') sec = LENGTH; });
let rangeHeld = false; range.addEventListener('pointerdown', () => { rangeHeld = mode === 'play'; if (mode !== 'back') mode = 'stop'; }); for (const t of ['pointerup', 'pointercancel']) range.addEventListener(t, () => { if (rangeHeld) mode = 'play'; rangeHeld = false; });
const toggle = () => { if (mode === 'back' || mode === 'wait') return; mode = mode === 'play' ? 'stop' : 'play'; if (mode === 'play' && sec >= LENGTH + EPILOGUE) again(); };
const again = () => { if (mode === 'back') return; mode = 'back'; backFrom = Math.min(sec, LENGTH); back = 0; $('#again').hidden = true; body.remove('over'); sparks.length = 0; sound.rewind(); };
let back = 0, backFrom = LENGTH; const BACK = calm ? 3 : 10;
$('#play').onclick = toggle; $('#again').onclick = again;
$('#mute').onclick = () => { const m = $('#mute').getAttribute('aria-pressed') !== 'true'; $('#mute').setAttribute('aria-pressed', m); sound.mute(m); };
$('#on').onclick = () => { mode = 'play'; body.add('started'); sound.start(); view.focus({ preventScroll: true }); requestAnimationFrame(drawStrip); };
addEventListener('keydown', e => {
  if (!body.contains('started') || e.metaKey || e.ctrlKey || e.altKey) return; const t = e.target;
  if (e.key === ' ' && t.tagName !== 'BUTTON') { e.preventDefault(); toggle(); }
  if (e.key === 'm') $('#mute').click();
  if (t === range || mode === 'back') return;
  if (e.key === 'ArrowRight') { const n = LOG.find(l => l.h > hour() + .001); if (n) go(secondOf(n.h) + .05); if (n === LOG[LOG.length - 1]) sec = LENGTH; }
  if (e.key === 'ArrowLeft') { const h = hour() - .02, p = [...LOG].reverse().find(l => l.h < h); go(p ? secondOf(p.h) + .02 : 0); }
});
document.addEventListener('visibilitychange', () => sound.hush(document.hidden));

// ---------- fireworks ----------
const sparks = [], dice = random(1481), SHOW = secondOf(hourAt(1481)) + .4; let nextRocket = 0;
function rockets(h, t) {
  for (let i = sparks.length; i--;) if (t - sparks[i].t > 4.6) sparks.splice(i, 1);
  if (mode !== 'play') return sparks;
  const late = sec - LENGTH;
  if (sec > SHOW && sec < SHOW + 7.5 && t > nextRocket) { nextRocket = t + 1.0; sparks.push({ x: -1422, y: 104, z: -952, t, kind: 1, seed: dice() * 50, tint: [2.2, 1.15, .35] }); sound.bang(.8, -.1, true); }
  if (late > 2.2 && late < EPILOGUE && t > nextRocket && sparks.length < 9) {
    nextRocket = t + .25 + dice() * .7; const a = dice() * 6.28, r = Math.sqrt(dice()) * 700, tints = [[2.4, .5, .3], [.6, 1.7, .7], [2.2, 1.5, .5], [.7, .9, 2.6], [2.2, .8, 1.9], [2, 2, 1.9]];
    const x = -150 + Math.cos(a) * r, z = -250 + Math.sin(a) * r; sparks.push({ x, y: R.maps.ground(x, z) + 260 + dice() * 220, z, t, kind: 0, seed: dice() * 50, tint: tints[dice() * tints.length | 0] }); sound.bang(.5 + dice() * .4, Math.cos(a) * .6);
  }
  return sparks;
}

// ---------- keeping up: start small, get sharper while the machine can take it ----------
let scale = .55, quality = .55, slow = 0, frames = 0, lastSize = '', settle = 0;
function size() {
  const d = Math.min(devicePixelRatio, 2), w = Math.max(2, Math.round(innerWidth * d * scale / 2) * 2), h = Math.max(2, Math.round(innerHeight * d * scale / 2) * 2), k = w + 'x' + h; if (k === lastSize) return; lastSize = k; view.width = w; view.height = h; R.resize(w, h);
}
function govern(ms) {
  slow = mix(slow || ms, Math.min(ms, 120), .06); if (++frames < 50 + settle) return; frames = 0;
  const cap = Math.min(1, 1.35 / Math.min(devicePixelRatio, 2) * (innerWidth * innerHeight > 2.4e6 ? .8 : 1));
  if (slow > 23) { if (quality > .5) quality = Math.max(.5, quality - .15); else scale = Math.max(.34, scale * .86); settle = Math.min(400, settle + 60); }
  else if (slow < 17.6) { if (scale < cap) scale = Math.min(cap, scale * 1.12); else quality = Math.min(1, quality + .1); }
}

let then = 0, T = 0, held = false;
function loop(now) {
  requestAnimationFrame(loop); if (held) return;
  step(now);
}
function step(now, still) {
  const ms = now - then, dt = Math.min(.1, ms / 1000 || 0); then = now; T += dt; if (mode === 'wait') tick += dt;
  if (mode === 'play' && !document.hidden) { const was = sec; sec = Math.min(sec + dt, LENGTH + EPILOGUE); if (was < LENGTH + 9 && sec >= LENGTH + 9) { $('#again').hidden = false; body.add('over'); } }
  if (mode === 'back') { back += dt / BACK; const u = clamp(back), k = u * u * (3 - 2 * u); sec = secondOf(hourOf(backFrom) * (1 - k)); if (back >= 1) { sec = 0; mode = 'play'; shown = -2; } }
  const resting = mode === 'stop' && !rangeHeld && !grabbed; if (body.contains('paused') !== resting) { body.toggle('paused', resting); $('#play').setAttribute('aria-label', resting ? 'Play' : 'Pause'); }
  const h = hour(), s = Math.min(sec, LENGTH - .05), rate = mode === 'back' ? 200 : (hourOf(s + .05) - hourOf(s)) / .05 * PER_HOUR;
  size(); const cam = camera(dt), list = rockets(h, T);
  frameInfo = { ...R.draw({ h, t: T, cam, rate: Math.max(rate, 1.5), quality, still, fireworks: list.map(b => ({ ...b, age: T - b.t })) }), cam };
  if (body.contains('started')) { card(h); drawRule(h, frameInfo.L); if (document.activeElement !== range || !rangeHeld) range.value = Math.round(h * 60); range.setAttribute('aria-valuetext', `${clock(h)}, ${yearLabel(h)}`); if (last && !holding.size) label(...last); else if (!last && !holding.size) tag.classList.remove('up'); }
  sound.follow({ h, year: yearAt(h), sec, rate, mode, night: frameInfo.L.night, dist: cam.dist, late: Math.max(0, sec - LENGTH) });
  if (!document.hidden && ms < 400 && !still) govern(ms);
}
addEventListener('resize', () => { lastSize = ''; drawStrip(); });
document.fonts?.ready.then(drawStrip); document.fonts?.load('20px Marcellus').then(drawStrip);

view.addEventListener('webglcontextlost', e => { e.preventDefault(); held = true; }); view.addEventListener('webglcontextrestored', () => location.reload());

// an address like #07:03 opens at that minute
const jump = location.hash.match(/^#(\d\d?):(\d\d)$/); if (jump) { sec = secondOf(clamp(+jump[1] + jump[2] / 60, 0, 24)); }
done(1); size(); requestAnimationFrame(t => { then = t; loop(t); body.add('ready'); $('#on').disabled = false; });
/** For the workshop: holds the clock and draws one frame at any second. */
export const desk = { R, hand, get sec() { return sec; }, get mode() { return mode; }, sound, path, set hold(v) { held = v; }, at(v, sharp = 1, cam) { held = true; mode = 'stop'; sec = v; shown = -2; scale = sharp; quality = 1; if (cam) path.forEach(p => cam.forEach((c, i) => p[i + 1] = c)); then += 16; step(then, true); }, fire(list) { sparks.push(...list.map(b => ({ ...b, t: T - b.age }))); } };
