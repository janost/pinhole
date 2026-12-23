// Runs the show: the dark, the days and their cards, the door, and then the street.
import * as G from './gl.js';
import { gl, canvas, clamp, mix, smooth } from './gl.js';
import { createWorld, EYE } from './world.js';
import { createRoom, MAIN, WIDE, HOLE, MAXH } from './room.js';
import { createCast, DAYS, DELIVER, base, sunAt, mixState } from './story.js';
import { createSound } from './sound.js';
import { readCard, signCard, dismiss, paint, atlas, slot } from './cards.js';
import { ground } from './town.js';

const $ = id => document.getElementById(id), hush = $('hush'), hintEl = $('hint'), nextB = $('next'), soundB = $('sound'), daysNav = $('days');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!gl || !G.HDR) { $('sorry').hidden = false; hush.classList.remove('on'); throw new Error('no WebGL 2 with float targets'); }
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!sessionStorage.swmyLost) { sessionStorage.swmyLost = 1; setTimeout(() => location.reload(), 600); } });

// ---- picture sizes. Starts high and steps down if frames come late.
const TIERS = [{ px: 1, main: 1152, wide: 576, ms: 4, every: 1 }, { px: .85, main: 1024, wide: 512, ms: 4, every: 2 }, { px: .72, main: 832, wide: 448, ms: 2, every: 2 }, { px: .56, main: 640, wide: 320, ms: 0, every: 3 }];
const phone = Math.min(screen.width, screen.height) < 600; let tier = phone ? 1 : 0, rt = null, main, wide, out = null;
const world = createWorld({ shadow: phone ? 1536 : 2048 }), room = createRoom(), sound = createSound(), cast = Object.assign(createCast(world, sound), { snd: sound, folk: world.folk, boom: world.boom });
function pictures() { main?.free(); wide?.free(); const t = TIERS[tier]; main = G.target(t.main, Math.round(t.main * (MAIN[3] - MAIN[2]) / (MAIN[1] - MAIN[0])), 'r11', { depth: true, samples: t.ms, mips: true }); wide = G.target(t.wide, t.wide, 'r11', { depth: true, samples: t.ms, mips: true }); wideAt = -9; }
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.max(1, Math.round(innerWidth * dpr)), H = Math.max(1, Math.round(innerHeight * dpr)), cap = Math.min(1, Math.sqrt((phone ? 1.3e6 : 2.6e6) / (W * H))), k = cap * TIERS[tier].px;
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const w = Math.max(64, Math.round(W * k)), h = Math.max(64, Math.round(H * k));
  if (!rt || rt.w !== w || rt.h !== h || !!out !== rt.out) { rt?.free(); rt = G.target(w, h, out ? 'r11' : 'rgba16f', { mips: true, depth: !!out, samples: out ? TIERS[tier].ms : 0 }); rt.out = !!out; }
}
let wideAt = -9; addEventListener('resize', resize);

// ---- where we are in the story
let time = 0, last = 0, frame = 0, phase = 'dark', day = 0, t = 0, e = -99, S = null, S0, S1, nt = 0, card = null, cardDue = false, handAt = Infinity, wind = 0, eyes = 0, snap = true, op = 0, dk = 0, white = 0, slow = 0, warm = false;
let press = null, held = false, drags = 0, ptr = [0, 0], pan = [0, 0], poked = 0, lifted = 0, look = [0, 0], lookTo = [0, 0], walk = 0, pace = 0, gallery = -1, signed = false;
const NIGHT = calm ? 3 : 5.2, mute = new Proxy({}, { get: () => () => {} }), nobody = { snd: mute, folk: mute, boom() {}, fleet() {}, crowd() {}, postman() {}, band() {}, greet() {}, cue() {}, out: false };
const stateOf = (d, tt, ee, c = nobody) => { const s = base(); DAYS[d].run(s, tt, ee, c, time, sound.beat()); if (s.sunEl === undefined) Object.assign(s, sunAt(s.h)); return s; };

let hintT = 0; function hint(s, secs = 7) { hintEl.textContent = s; hintEl.classList.add('on'); clearTimeout(hintT); if (secs) hintT = setTimeout(() => hintEl.classList.remove('on'), secs * 1000); }
const unhint = () => hintEl.classList.remove('on');

function begin(d) { day = d; t = 0; e = -99; phase = 'day'; cardDue = true; cast.reset(); nextB.hidden = true; }
function drop() { // the card goes on the floor with the others
  dismiss(card); card = null; setTimeout(floor, 380); e = -1; if (phase !== 'day') return; wake(); sound.card(); nextB.hidden = day >= DAYS.length - 1; canvas.focus?.();
  if (day === DAYS.length - 1) hint('Press and hold to open the door', 0); else if (day === 0) hint('Hold to lift the letterbox. Tap a wall to poke another hole.', 9); else if (day === 1 && !lifted) hint('Press and hold to lift the letterbox', 7); else if (day === 2 && !poked) hint('Tap a wall to poke another hole', 7);
}
const coarse = () => matchMedia('(pointer: coarse)').matches;
function deliver() { // a card slides in from under the door
  const i = day, spots = [[.86, 3.42, -.28], [.72, 3.08, .22], [1.12, 3.22, -.62], [.62, 3.62, .5], [1.02, 3.62, .12], [.80, 3.26, -.08], [.98, 3.02, .34]][i]; const c = { x: spots[0] - .5, y: 1.2, r: spots[2] - 1.4, w: .40, uv: slot(i), from: [spots[0] - .5, 1.2, spots[2] - 1.4], to: spots, born: time }; room.cards.push(c); sound.card();
  handAt = time + 1.15;
}
const floor = () => { for (const c of room.cards) c.w = .40; };
function night(to) { nextB.hidden = true; handAt = Infinity; unhint(); if (card) { dismiss(card); card = null; floor(); } sound.calm(); S0 = S; day = to; S1 = stateOf(to, 0, -99); phase = 'night'; nt = 0; }
nextB.onclick = () => { wake(); if (phase === 'day' && day < DAYS.length - 1) night(day + 1); };
soundB.onclick = () => { if (sound.started) { sound.toggle(); label(); } else wake(); };
// Browsers keep a page quiet until it has been touched, so the label says off until then.
const label = () => { const on = sound.started && sound.on; soundB.textContent = on ? 'Sound on' : 'Sound off'; soundB.setAttribute('aria-pressed', on); }, wake = () => { sound.start(); label(); };

// ---- hands
canvas.tabIndex = 0; canvas.style.outline = 'none';
canvas.addEventListener('pointerdown', ev => { wake(); try { canvas.setPointerCapture(ev.pointerId); } catch {} press = { x: ev.clientX, y: ev.clientY, t: performance.now(), id: ev.pointerId, look: [...lookTo] }; drags = 0; });
addEventListener('pointermove', ev => { ptr = [ev.clientX / innerWidth * 2 - 1, 1 - ev.clientY / innerHeight * 2]; if (press && press.id === ev.pointerId) { const dx = ev.clientX - press.x, dy = ev.clientY - press.y; drags = Math.max(drags, Math.hypot(dx, dy)); if (phase === 'out') { const k = 2.0 / innerHeight; lookTo = [clamp(press.look[0] - dx * k, -1.5, 1.5), clamp(press.look[1] + dy * k, -.45, .62)]; } } });
const release = ev => { if (!press) return; const dt = performance.now() - press.t; if (ev.type === 'pointerup' && dt < 260 && drags < 12) tap(ev.clientX / innerWidth, 1 - ev.clientY / innerHeight); press = null; };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release); canvas.addEventListener('contextmenu', ev => ev.preventDefault());
let key = false; addEventListener('keydown', ev => { if (ev.key === ' ' && ev.target.tagName !== 'BUTTON') { key = true; wake(); ev.preventDefault(); } if (phase === 'out' && ev.key === 'ArrowUp') key = true; if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { const s = ev.key === 'ArrowRight' ? 1 : -1; if (phase === 'out') lookTo[0] = clamp(lookTo[0] + s * .25, -1.5, 1.5); } }); addEventListener('keyup', ev => { if (ev.key === ' ' || ev.key === 'ArrowUp') key = false; }); addEventListener('blur', () => { key = false; press = null; });
function tap(u, v) {
  if (phase === 'out' || phase === 'dark' || phase === 'exit') return; const p = room.at(u, v), hx = clamp(p[0], -1.75, 1.75), hz = clamp(p[2], .35, 2.4);
  if (room.holes.length >= MAXH) room.holes.splice(1, 1); room.holes.push([hx, hz, .02]); poked++; sound.punch(); if (poked === 1) hint('Every hole has the whole street in it', 6);
}

// ---- the frame
function advance(dt) {
  wind += dt * (13 + (phase === 'night' ? 700 * Math.sin(Math.PI * clamp(nt / NIGHT)) : 0)); world.folk.clear();
  const holding = (key || (press && performance.now() - press.t > 260 && (phase === 'out' ? drags < 26 : true))) && !card; const last_ = day === DAYS.length - 1 && phase === 'day' && e > -1;
  if (holding && !held && phase === 'day') { lifted++; last_ ? sound.creak() : sound.punch(); } held = holding;
  if (phase === 'dark' && warm) { begin(startDay); eyes = -.1; }
  if (phase === 'day') {
    t += dt; if (e > -90) e += dt; cast.age = Math.min(t, 80); cast.fill = smooth(0, 4, t); S = stateOf(day, t, e, cast); if (cardDue && t > DELIVER) { cardDue = false; deliver(); } if (time > handAt) { handAt = Infinity; card = readCard(day, drop); room.cards.at(-1).w = 0; }
    if (day === DAYS.length - 1) cast.cue('piano', e > -.5, () => sound.piano());
    if (e > DAYS[day].dur) night(day + 1); else if (last_) { dk = clamp(dk + dt * (holding ? 1 / 3.5 : -1 / 1.6)); if (dk >= 1) { phase = 'exit'; nt = 0; unhint(); sound.creak(1.3); sound.swell(); } }
  } else if (phase === 'night') {
    nt += dt; const k = clamp(nt / NIGHT), q = smooth(0, 1, k), h1 = S1.h + 24 * (S1.h < S0.h + 4 ? 1 : (S1.h - S0.h > 6 ? 0 : 1)), h = mix(S0.h, h1, q), un = x => { const s = sunAt(x); return [s.sunEl, s.sunAz + 360 * Math.floor((x - 6) / 24)]; }, a = un(h), b = un(S0.h), c = un(h1), f0 = 1 - smooth(0, .22, k), f1 = smooth(.78, 1, k), z1 = S1.sunAz + 360 * Math.round((c[1] - S1.sunAz) / 360);
    S = mixState(S0, S1, smooth(.25, .8, k)); S.h = h; S.sunEl = a[0] + (S0.sunEl - b[0]) * f0 + (S1.sunEl - c[0]) * f1; S.sunAz = a[1] + (S0.sunAz - b[1]) * f0 + (z1 - c[1]) * f1; S.rain *= 1 - Math.sin(Math.PI * k); S.confetti = 0; S.jump = true; S.lit = undefined; S.flash = null; cast.dusk(time, k, sound.beat(), day === 3); if (k >= 1) begin(day);
    for (let i = 1; i < room.holes.length; i++) room.holes[i][2] = Math.min(room.holes[i][2], .55 * (1 - q)); if (q > .97) room.holes.length = 1;
  } else if (phase === 'exit') { nt += dt; t += dt; e += dt; S = stateOf(day, t, e, cast); white = smooth(0, .9, nt) ** 2 * 3; if (nt > .95) { phase = 'out'; nt = 0; out = true; resize(); cast.out = true; cast.age = 99; cast.fill = 1; cast.reset(); e = 0; sound.band(true); sound.bandNear(1); sound.gulls(3); nextB.hidden = true; } }
  else if (phase === 'out') street(dt, holding);
  // letterbox, holes, eyes
  op += ((phase === 'day' && holding && !last_ ? 1 : 0) - op) * (1 - Math.exp(-dt * (holding ? 5 : 9))); if (phase === 'day' && t > SLOT && t < SLOT + .55) op = Math.max(op, .55 * Math.sin((t - SLOT) / .55 * Math.PI));
  for (const h of room.holes.slice(1)) if (phase !== 'night') h[2] += (.5 - h[2]) * (1 - Math.exp(-dt * 7)); if (phase !== 'dark') { eyes += dt; if (eyes > 5.2 && !arrived) hush.classList.remove('on'); }
  for (const c of room.cards) { const k = clamp((time - c.born) / .75), q = 1 - (1 - k) ** 3; c.x = mix(c.from[0], c.to[0], q); c.y = mix(c.from[1], c.to[1], q); c.r = mix(c.from[2], c.to[2], q); }
  sound.open(phase === 'out' ? 1 : Math.max(op * .5, dk * .9)); sound.tick(); if (S) S.wind = wind;
}
// ?day=band and so on starts the story part way through.
const SLOT = DELIVER - .75, startDay = clamp(DAYS.findIndex(d => d.key === new URLSearchParams(location.search).get('day')), 0, 9);

// ---- out of doors
const eye = [0, 1.55, .5];
cast.greet = tm => { if (gallery < 0) world.folk.add({ x: 1.95, y: ground(4.7), z: -4.7, turn: -.38, arm: signed ? 2.5 + .3 * Math.sin(tm * 7) : 1.05, prop: signed ? 0 : 5, coat: 1, legs: 1, skin: .55, hat: 1, kind: 1, id: 77, amp: .02, phase: 1.57 }); };
const bandAt = d => Math.max(10.5, d + 6.5), bandWas = cast.band; cast.band = (d, b, m) => cast.out && gallery < 0 ? (walk > .3 ? leadBand(b) : bandWas(10.5, b, false)) : bandWas(d, b, m);
function leadBand(b) { // they march on ahead of you, and at the bottom they turn round and play by the water
  const n0 = world.folk.n, q = smooth(82, 93, walk), D = world.folk.data; bandWas(Math.min(bandAt(walk), 98.6), b, pace > .08 && q < 1);
  if (pace > .08 || walk > 3) for (let i = n0; i < world.folk.n; i++) { D[i * 16] += q * 5.2; D[i * 16 + 14] = Math.PI * (1 - q) - .75 * q; }
}
let sign = null, S_ = null, arrived = false;
function street(dt, holding) {
  nt += dt; e += dt; t += dt; pace += ((holding && !sign && nt > 4 ? 1 : 0) - pace) * (1 - Math.exp(-dt * 3)); walk = clamp(walk + pace * dt * 3.4, 0, 96); if (walk > 91 && !arrived) { arrived = true; unhint(); hush.textContent = 'There you are.'; hush.classList.add('on', 'there'); setTimeout(() => hush.classList.remove('on'), 7000); }
  const d = gallery < 0 ? DAYS.length - 1 : gallery; if (gallery >= 0 && e > DAYS[d].dur) { e = d === 2 ? 14 : 4; cast.reset(); } let n = stateOf(d, 60, e, cast); if (gallery >= 0) { n.indoors = 0; }
  S = S_ ? mixState(S_, n, 1 - Math.exp(-dt * 1.6)) : n; S.flash = n.flash; const az = S_ ? ((n.sunAz - S_.sunAz + 540) % 360 + 360) % 360 - 180 : 0; if (S_) S.sunAz = S_.sunAz + az * (1 - Math.exp(-dt * 1.6)); S_ = { ...S }; S.focus = [0, ground(walk + 30) - 1, -(walk + 34)];
  white = 3 * (1 - smooth(0, 1.3, nt)) ** 2; if (nt > 6.5 && !signed && !sign) { sign = signCard(sound, (el, ok) => { signed = true; setTimeout(() => { dismiss(el); sign = null; hint('Drag to look round. Hold to walk down to the sea.', 9); gall(); }, ok ? 2600 : 0); }); }
  if (gallery >= 0 && (gallery !== 1)) sound.rain(0); if (gallery >= 0) { const b = gallery === 2; if (b) sound.bandNear(1); }
}
function gall() { daysNav.hidden = false; daysNav.innerHTML = ''; const set = i => { gallery = i === DAYS.length - 1 ? -1 : i; e = i === 2 ? 5 : 0; cast.reset(); sound.calm(); if (i === DAYS.length - 1) { sound.band(true); sound.bandNear(1); } [...daysNav.children].forEach((b, j) => b.classList.toggle('on', j === i)); }; DAYS.forEach((d, i) => { const b = document.createElement('button'); b.textContent = d.name; b.onclick = () => set(i); daysNav.append(b); }); const b = document.createElement('button'); b.textContent = 'Back indoors'; b.onclick = () => location.reload(); daysNav.append(b); daysNav.children[DAYS.length - 1].classList.add('on'); }

const V0 = G.view(EYE, [0, 0, -1]);
function draw(dt) {
  world.update(S, dt, time); world.prepare();
  if (phase === 'out') {
    const asp = rt.w / rt.h, open_ = smooth(.2, 3.6, nt), fv = mix(.60, .50, open_) * (asp < 1 ? 1.45 : 1), idle = press ? 0 : 1; look[0] += (lookTo[0] + ptr[0] * -.10 * idle * (coarse() ? 0 : -1) - look[0]) * (1 - Math.exp(-dt * 6)); look[1] += (lookTo[1] + ptr[1] * .05 * idle * (coarse() ? 0 : 1) - look[1]) * (1 - Math.exp(-dt * 6));
    const d = mix(-.4, 1.3, open_) + walk, bob = pace * .035, x = mix(0, -.15, smooth(0, 6, walk)) + Math.sin(walk * 2.2) * bob * .6, y = ground(Math.min(d, 91)) + 1.62 + Math.abs(Math.sin(walk * 2.2)) * bob; eye[0] = x; eye[1] = y; eye[2] = -d; const slope = -.10 * smooth(2, 10, walk) * smooth(92, 76, walk);
    const yaw = look[0], pit = look[1] - .03 + slope, roll = (calm ? 0 : Math.PI) * (1 - smooth(.5, 3.5, nt)), f = [Math.sin(yaw) * Math.cos(pit), Math.sin(pit), -Math.cos(yaw) * Math.cos(pit)], r = [Math.cos(yaw), 0, Math.sin(yaw)], u = G.cross(r, f), up = u.map((v, i) => v * Math.cos(roll) + r[i] * Math.sin(roll));
    world.view(rt, G.frustum(-fv * asp, fv * asp, -fv, fv, .12, 9000), G.view(eye, f, up), eye, rt.h / fv / 2); room.post(rt, { uTime: time % 97, uBloom: .13 + .5 * (1 - smooth(0, 3, nt)), uVig: .35, uRod: 0, uFade: (1.0 + 4 * (1 - smooth(.2, 3.2, nt)) ** 2) * S.bias * outdoors(), uWhite: white, uGrain: .22, uSat: 1.12 });
    return;
  }
  world.view(main, G.frustum(...MAIN, .2, 9000), V0, EYE, main.h / (MAIN[3] - MAIN[2])); G.mipmap(main.tex);
  if (frame - wideAt >= TIERS[tier].every) { wideAt = frame; world.view(wide, G.frustum(-WIDE, WIDE, -WIDE, WIDE, .2, 9000), V0, EYE, wide.h / WIDE / 2); G.mipmap(wide.tex); }
  pan[0] += (ptr[0] - pan[0]) * (1 - Math.exp(-dt * 2.5)); pan[1] += (ptr[1] - pan[1]) * (1 - Math.exp(-dt * 2.5)); room.frame(rt.w / rt.h, pan[0] + .25 * Math.sin(time * .21), pan[1] * .8 + .3 * Math.sin(time * .17), 1 + .02 * smooth(0, 40, time));
  const k = dk * dk, bl = [Math.max(op * .045, k * .16), Math.max(op * .020, k * .34)], area = 1 + op * 9 + k * 110;
  room.draw(rt, main.tex, wide.tex, { door: Math.max(op * .25, smooth(.1, .8, dk)), area, blur: bl[0] > .0012 ? bl : [0, 0], dt: dt * (phase === 'night' ? 1.8 : 1), time, snap, bias: 5.6 * S.bias, level: smooth(-.1, 2.6, eyes) ** 1.6 * (1 + 1.5 * k * k), haze: .0055, dust: 1, petals: S.indoors, you: [-.12 + pan[0] * .10, 1.02, mix(.10, .035, dk), smooth(.25, .8, dk)] }); snap = false;
  room.post(rt, { uTime: time % 97, uBloom: .10 + .20 * k, uVig: .75, uRod: 1 - smooth(1.2, 5.6, eyes), uFade: 1, uWhite: white, uGrain: .5, uSat: 1.14 });
}
// The eye outdoors: opens up at night, a little.
const outdoors = () => mix(1, 2.7, smooth(4, -12, S.sunEl)) * mix(1, 1.25, smooth(.6, 1, S.cov));

function step(raw) {
  const dt = Math.min(.05, raw || .016); time += dt; frame++;
  if (!warm && phase === 'dark') { if (!room.ready || !warmer) return; const a = performance.now(); while (performance.now() - a < 9) if (warmer.next().done) { warm = true; pictures(); resize(); room.setCards(atlas); break; } return; }
  advance(dt); if (S) draw(dt);
  // step the picture size down when a second's worth of frames comes late, and never back up
  if (raw > .004 && raw < .3 && frame > 60) { slow = raw > .0215 ? slow + 1 : Math.max(0, slow - .7); if (slow > 45 && tier < TIERS.length - 1) { tier++; slow = 0; pictures(); resize(); } }
}
function loop(now) { requestAnimationFrame(loop); now /= 1000; const raw = now - last; last = now; step(raw); }
let warmer = null;
document.fonts.load('38px Biro').catch(() => {}); 
Promise.all([room.load(), Promise.allSettled([document.fonts.load('38px Biro'), document.fonts.load('700 38px Print')])]).then(() => { paint(); warmer = world.warm(); }).catch(err => { console.error(err); hush.textContent = 'The street didn’t load. Try the page again.'; });
label(); requestAnimationFrame(loop);
