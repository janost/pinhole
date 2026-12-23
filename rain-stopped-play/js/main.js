import { gl, canvas, floatOK, noiseTexture } from './gl.js';
import { EYE, BELL } from './world.js';
import { Bake, TOWER } from './bake.js';
import { bowTexture } from './bow.js';
import { Rain } from './drops.js';
import { View } from './view.js';
import { Match } from './match.js';
import { Globe } from './globe.js';
import { Ball, makeBolt, titlePoints, Board } from './props.js';
import { Sound } from './sound.js';

const $ = id => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ease = t => (t = clamp(t), t * t * (3 - 2 * t)), mix3 = (a, b, t) => a.map((x, i) => mix(x, b[i], t)), unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
// ?phone forces the small settings, ?lab leaves the insides on window.rsp so that it can be stepped by hand
const flags = new URLSearchParams(location.search), phone = flags.has('phone') || matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 700, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const STOP = 1.35;   // seconds it takes the rain to stop
const FULL = .13;    // radius of a drop you can climb into
const FLY = 5.6;     // seconds from bat to bell

/** Everything that changes. Lengths in metres, angles in radians, screen positions in pixels from the middle. */
const S = {
  mode: 'load', t: 0, round: 0, said: '',
  ts: 1, fall: 0, wave: -1, gust: .5, remain: 0,           // time, outside
  cam: { pos: [...EYE], yaw: 0, pitch: .10, roll: 0, m: new Float32Array(9) }, vel: [0, 0, 0], fov: 55,
  base: [0, 0, 0], look: [0, .10], spin: [0, 0], drift: 0,
  ptr: { x: 0, y: 0, lx: 0, ly: 0, down: false, held: 0, far: 0, seen: false },
  focus: 60, aper: .0008, fair: 0, bow: .12, bolt: 0, flash: 0, black: 0, seed: 0, wet: 1, sunAmt: 1, to: 0, swing: 0, shake: 0,
  pull: 0, hush: 0, clearK: 0, idle: 0, baked: 0, dim: 0, quality: 1, scale: 1, w: 0, h: 0, K: 1,
};
let bake, rain, view, match, globe, ball, bow, bolt, board, noise;
const sound = new Sound();

/** One line at the bottom of the screen. big is for the two that are not instructions. */
function say(text, big = false) {
  if (S.said === text) return; S.said = text; const p = $('say'), show = () => { p.textContent = text; p.className = big ? 'on big' : 'on'; };
  if (!text) p.classList.remove('on'); else if (p.classList.contains('on')) { p.classList.remove('on'); setTimeout(() => S.said === text && show(), 420); } else show();
}

function resize() {
  const cap = phone ? .95e6 : 2.1e6, dpr = Math.min(devicePixelRatio || 1, 2), W = S.size?.[0] || innerWidth || 1280, H = S.size?.[1] || innerHeight || 720;
  const k = Math.min(dpr, Math.sqrt(cap / (W * H))) * S.scale, w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k));
  S.css = W / w; S.fov = W / H < 1 ? 70 : 55;
  if (w === S.w && h === S.h) return;
  canvas.width = w; canvas.height = h; S.w = w; S.h = h; view.resize(w, h);
}

function aim(c) {
  const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), cr = Math.cos(c.roll), sr = Math.sin(c.roll), m = c.m, r = [cy, 0, -sy], u = [sy * sp, cp, cy * sp];
  for (let i = 0; i < 3; i++) { m[i] = r[i] * cr + u[i] * sr; m[3 + i] = u[i] * cr - r[i] * sr; }
  m[6] = sy * cp; m[7] = -sp; m[8] = cy * cp;
}
const angles = d => { d = unit(d); return [Math.atan2(-d[0], -d[2]), Math.asin(d[1])]; };
const turnTo = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
/** The world direction through a pixel. */
const ray = (x, y) => { const m = S.cam.m, X = x / S.K, Y = y / S.K; return unit([0, 1, 2].map(i => m[i] * X + m[3 + i] * Y - m[6 + i])); };

function to(m) { S.mode = m; S.t = 0; S.idle = 0; states[m].in?.(); }

/** The visitor's head: a slow drift, plus whatever the pointer adds. */
function head(dt, k) {
  const c = S.cam, p = S.ptr, px = p.x / S.w * 2, py = p.y / S.h * 2, e = 1 - Math.exp(-dt * 2.6); S.drift += dt * k;
  if (!p.down || S.pull) { S.look[0] += S.spin[0] * dt; S.look[1] = clamp(S.look[1] + S.spin[1] * dt, -.7, .9); const f = Math.exp(-dt * 3); S.spin[0] *= f; S.spin[1] *= f; }
  const go = [S.base[0] + Math.sin(S.drift * .13) * .45 + px * .15 * k, clamp(EYE[1] + S.base[1] + Math.sin(S.drift * .17) * .07 - py * .05 * k, .5, 3), S.base[2] - Math.min(S.drift * .035, 2.6)];
  c.pos = mix3(c.pos, go, e); c.yaw += (S.look[0] - px * .05 * k - c.yaw) * (e * 2); c.pitch += (S.look[1] + py * .03 * k - c.pitch) * (e * 2); c.roll *= 1 - e;
}

/** Passing a hand through the drops. */
function sweep() {
  const p = S.ptr, dx = p.x - p.lx, dy = p.y - p.ly; if (dx * dx + dy * dy < 4 || !p.seen) return;
  const rung = rain.brush(p.lx, p.ly, dx, dy, S.h * .055, S, []); p.lx = p.x; p.ly = p.y; if (rung.length) { S.idle = 0; S.touched = (S.touched || 0) + rung.length; }
  for (const i of rung.slice(0, 5)) sound.drop(rain.rT[i], rain.sx[i] / S.w * 2, Math.min(1, .5 + Math.hypot(dx, dy) / 90));
}

const states = {
  load: {},

  rain: {
    in() { Object.assign(S, { ts: 1, wave: -1, to: 0, bolt: 0, focus: 60, aper: .0008, fair: 0, hush: 0, clearK: 0, swing: 0, drift: 0, base: [0, 0, 0], look: [0, .10], spin: [0, 0] }); Object.assign(S.cam, { pos: [...EYE], yaw: 0, pitch: .10, roll: 0 }); globe.reset(); ball.on = false; sound.setRain(.8, 1, 1); sound.setStill(0, 1); sound.setClap(0, 3); sound.setDay(0, 1); },
    run(dt, t) { S.bow += (.12 - S.bow) * dt; head(dt, .35); if (t > 1.3) say(S.round ? 'Press to stop it again.' : 'Press anywhere to stop the rain.'); if (t > (S.round ? 12 : 10) && !bake.left) states.rain.press(); },
    press() {
      if (S.t < .4) return; const c = S.cam; c.yaw = S.look[0]; c.pitch = S.look[1]; c.roll = 0; aim(c); S.vel = [0, 0, 0]; say('');
      bolt = makeBolt(S.round); S.boltDir = bolt.dir; const f = Math.tan(S.fov * Math.PI / 360), words = titlePoints(S.w, S.h, S.round, rain.titleN); S.clear = words.box; rain.setTitle(words, c, f * S.w / S.h, f); S.remain = STOP / 4; to('stop');
    },
  },

  // The stroke lands, and that is the last thing that happens.
  stop: {
    in() { S.bolt = 1.6; S.flash = calm ? .25 : .9; sound.thunder(.8); sound.setStill(1, 3); },
    run(dt, t) {
      const x = clamp(t / STOP); S.ts = (1 - x) ** 3; S.remain = STOP / 4 * (1 - x) ** 4; sound.setRain(.85 * S.ts ** .5, .05, S.ts);
      S.bolt = t < .02 ? 1.5 : t < .07 ? .3 : mix(S.bolt, 1, 1 - Math.exp(-dt * 9));
      S.focus = mix(60, 1.15, ease((t - .1) / 1.2)); S.aper = mix(.0008, .0026, ease(t / 1.2)); S.bow = mix(.12, 1, ease(t / 1.6)); S.fair = ease((t - .75) / 1.3); S.clearK = ease((t - .5) / .8);
      if (t > STOP) to('title');
    },
  },
  title: { in() { sound.setRain(0, .05, .02); }, run(dt, t) { S.ts = 0; S.fair = ease((t + .6) / 1.3); if (t > (S.round ? 1.7 : 2.7)) { rain.scatterTitle(); to('still'); } } },

  still: {
    in() { S.ptr.lx = S.ptr.x; S.ptr.ly = S.ptr.y; S.drift = 0; S.t0 = S.touched || 0; },
    run(dt, t) {
      S.fair = 1; S.idle += dt; S.clearK = 1 - ease((t - .2) / 2.5); head(dt, ease(t / 2.5)); sweep();
      const p = S.ptr; if (p.down && p.far < 12) { p.held += dt; if (p.held > .17) return to('gather'); }
      if (t > .9) say(t < 6 && !S.round ? 'Run your hand through it.' : 'Press and hold to gather some.');
      if (S.idle > (S.round ? 9 : 14)) { S.robot = true; to('gather'); }
    },
  },

  // Hold, and it comes to you. Every drop that lands brings its share of the afternoon.
  gather: {
    in() { if (globe.R < .004) { globe.reset(); match.next(); const d = ray(S.robot ? 0 : S.ptr.x, S.robot ? 0 : S.ptr.y); globe.pos = S.cam.pos.map((x, i) => x + d[i] * .62); } S.pull = .3; },
    run(dt, t) {
      const p = S.ptr; head(dt, .5); if (S.robot && p.down) S.robot = false;
      if (!p.down && !S.robot) { S.pull = 0; return to('still'); }
      match.clock = Math.min(match.clock, -5.4); /* he waits for you */ S.pull = Math.min(1.75, S.pull + dt * .55); if (t > 1.2) globe.vol += dt * FULL ** 3 * .10; // and it never takes for ever
      const d = ray(S.robot ? 0 : p.x, S.robot ? 0 : p.y), goal = S.cam.pos.map((x, i) => x + d[i] * (.58 + globe.R)); goal[1] = Math.max(goal[1], globe.R + .1); globe.pos = mix3(globe.pos, goal, 1 - Math.exp(-dt * 4));
      const k = globe.R / FULL; S.focus = mix(S.focus, .62 + globe.R * .4, dt * 3); sound.setDay(k * .7, .4); sound.setStill(1 - .5 * k, .4);
      if (k < .5) say('Keep holding.'); else say('It is never raining inside a raindrop.', true);
      if (k > .985) { S.pull = 0; S.robot = false; to('lean'); }
    },
  },

  // Everything in a drop is upside down, so to watch you have to be as well.
  lean: {
    in() { S.from = { pos: [...S.cam.pos], yaw: S.cam.yaw, pitch: S.cam.pitch, roll: S.cam.roll }; const d = unit([globe.pos[0] - S.cam.pos[0], 0, globe.pos[2] - S.cam.pos[2]]); S.axis = d; match.clock = -5.4; match.auto = false; match.balls = match.misses = 0; match.live = true; sound.setDay(1, 1.5); sound.setStill(.25, 2); },
    run(dt, t) {
      const c = S.cam, f = S.from, k = ease(t / 2.6), want = .455 * Math.min(S.h, S.w * .98), D = globe.R * Math.sqrt(1 + (S.K / want) ** 2), end = globe.pos.map((x, i) => x - S.axis[i] * D), [y, p] = angles(S.axis);
      c.pos = mix3(f.pos, end, k); c.yaw = turnTo(f.yaw, y, k); c.pitch = mix(f.pitch, p, k); c.roll = calm ? (t < 1.3 ? f.roll : Math.PI) : mix(f.roll, Math.PI, ease((t - .25) / 2.3)); if (calm) S.black = clamp(Math.abs(t - 1.3) * 3); S.hush = D * 1.1 * k; S.focus = mix(S.focus, D, dt * 3); S.aper = mix(.0026, .0020, k);
      if (t > 2.7) to('play');
    },
  },
  play: {
    in() { S.wait = 0; },
    run(dt, t) {
      const c = S.cam; c.pos[0] += Math.sin(t * .7) * dt * .0012; c.pos[1] += Math.cos(t * .9) * dt * .0012; S.idle += dt;
      if (match.hit?.six) { say(''); if (match.hit.t > .62) to('burst'); return; }
      if (match.hit) say('Four.'); else if (match.outAt >= 0) say(['Bowled. There are plenty of other drops.', 'Bowled again. A little later.', 'Bowled. Watch the ball, not the church.'][Math.min(match.misses - 1, 2)]); else say(match.balls ? 'Tap as it reaches the bat.' : 'Tap when the ball reaches him.');
      if (match.balls >= 2 && S.idle > 14) match.auto = true; // nobody is coming, so he sees to it himself
    },
    press() { S.idle = 0; match.tap(); },
  },

  // He has hit it out of the drop.
  burst: {
    in() { S.from = { pos: [...S.cam.pos], yaw: S.cam.yaw, pitch: S.cam.pitch, roll: S.cam.roll }; S.popped = false; sound.whoosh(1); },
    run(dt, t) {
      const c = S.cam, f = S.from, F = S.axis, { Rt, U } = globe.frame({ cam: { pos: globe.pos.map((x, i) => x - F[i]) } }), R = globe.R;
      const q = S.popped ? S.q : S.q = match.ballInLens() || [0, .5], z = Math.sqrt(Math.max(.05, 1 - q[0] * q[0] - q[1] * q[1])), k = ease(t / .95), D = mix(Math.hypot(...globe.pos.map((x, i) => x - f.pos[i])), z * R * 1.12, k); // slide across until the ball is dead ahead
      c.pos = globe.pos.map((x, i) => x - F[i] * D - (Rt[i] * q[0] + U[i] * q[1]) * R * ease(t / .7));
      S.focus = mix(S.focus, 1.6, dt * 4); const o = clamp((t - .72) / .5); globe.hole = [0, 0, o ? .02 + 3.2 * o * o : 0, t * 5]; S.hush = .5;
      if (o && !S.popped) { S.popped = true; sound.pop(); sound.setDay(0, .3); sound.setStill(.8, .5); rain.burst(globe.pos, globe.R * .9, 620, F.map(x => x * 1.2)); ball.launch(c.pos, S.axis, BELL); board.add(6); S.round++; }
      if (ball.on) ball.step(dt * .25, FLY);
      if (o >= 1) { globe.R = globe.vol = 0; globe.hole = [0, 0, 0, 0]; to('chase'); }
    },
  },

  // After it, through the rain.
  chase: {
    in() { S.from = { pos: [...S.cam.pos], yaw: S.cam.yaw, pitch: S.cam.pitch, roll: S.cam.roll }; S.note = 0; S.hush = 0; S.lag = 0; },
    run(dt, t) {
      ball.step(dt, FLY); const u = ball.u, c = S.cam, f = S.from, dir = ball.dir(), back = mix(.5, 1.5, ease(t / 1.5)), near = ease((u - .74) / .24);
      const chase = ball.pos.map((x, i) => x - dir[i] * back + (i === 1 ? .16 : 0)), want = mix3(chase, TOWER, near); c.pos = mix3(c.pos, mix3(f.pos, want, ease(t / .9)), ease(t / .5));
      const look = angles(ball.pos.map((x, i) => mix(x, BELL[i], near) - c.pos[i])), e = 1 - Math.exp(-dt * 7); c.yaw = turnTo(c.yaw, look[0], e); c.pitch += (look[1] - c.pitch) * e; const roll = calm ? 0 : Math.PI * (1 - ease(t / 1.7)) + Math.sin(u * Math.PI * 2) * .16; c.roll = roll; if (calm) S.black = clamp(t * 3);
      S.to = ease((u - .5) / .3); S.focus = mix(1.5, 9, near); S.aper = mix(.0022, .0016, near); S.bow = mix(1, .7, u);
      rain.wake(ball.pos, dir, .34); const n = Math.floor(ball.u * 27); if (n > S.note && n < 27) { S.note = n; sound.step(Math.floor(n * .62), Math.sin(n * 1.9) * .7); }
      if (u >= 1) to('bell');
    },
  },

  // Bronze. The note goes out across the field, and where it has been it is raining again.
  bell: {
    in() { S.wave = 0; S.shake = 1; S.flash = .12; ball.on = false; sound.bell(); sound.setStill(0, 4); S.from = { yaw: S.cam.yaw, pitch: S.cam.pitch }; say('Six.', true); S.rang = 0; },
    run(dt, t) {
      const c = S.cam, f = S.from; S.bolt = Math.max(0, 1 - t * 1.6); S.swing = Math.sin(t * 2.6) * .42 * Math.exp(-t * .22) * ease(t * 4); if (t > .45 && !S.rang) { S.rang = 1; sound.thunder(.5); }
      const k = ease((t - 1.0) / 1.9); c.yaw = f.yaw + (Math.PI + .02 - f.yaw) * k; c.pitch = mix(f.pitch, -.12, k) + Math.sin(k * Math.PI) * .03; c.pos = mix3(c.pos, [TOWER[0] + .6, TOWER[1] + .7, TOWER[2] + .8], dt * .8);
      S.focus = mix(S.focus, 14, dt); S.aper = .0012; S.fair = 1 - ease((t - 5) / 3); S.bow = mix(S.bow, .5, dt); const wet = ease((t - .15) / 1.2); sound.setRain(mix(.6, .26, ease((t - 3) / 3)) * wet, .2, 1); sound.setClap(1.7 * ease((t - 1.8) / 3), .3);
      if (t > 2.6 && t < 5) say(''); if (t > 5.6) say('The crowd goes wild.', true);
      if (t > 11.5) to('fall');
    },
  },

  // Down again the way everything else is going. For a moment the rain is standing still, because you are falling with it.
  fall: {
    in() { say(''); S.v = 0; S.landed = false; S.from = { pitch: S.cam.pitch }; S.fall += S.wave; S.wave = -1; },
    run(dt, t) {
      const c = S.cam; S.ts = 1; S.v = Math.min(8, S.v + dt * 14); if (!S.landed) { c.pos[1] -= S.v * dt; c.pitch = mix(S.from.pitch, -.34, ease(t / 1.6)); c.pos[2] += dt * 1.2; } S.focus = mix(S.focus, .8, dt * 2); S.aper = .003; S.expo = mix(1 / 90, 1 / 60, ease(t));
      if (c.pos[1] < .16 && !S.landed) { S.landed = true; S.v = 0; S.t = 0; sound.splash(); sound.setClap(0, 2.5); }
      if (S.landed) { S.black = Math.max(0, 1 - t * 9); if (t > .55) { S.expo = 0; to('rain'); } }
    },
  },
};

function events() {
  match.on = e => {
    if (S.mode !== 'play' && S.mode !== 'gather' && S.mode !== 'lean') return; const v = S.mode === 'play' ? 1 : .3;
    if (e === 'six') { sound.crack(); sound.crowd(.9, 2.2); } else if (e === 'four') { sound.crack(); sound.crowd(.7, 2); board.add(4); } else if (e === 'bowled') { sound.bails(); sound.ohh(); sound.crowd(.25 * v, 1); } else if (e === 'bounce') sound.thud();
  };
  const p = S.ptr, at = e => { p.x = (e.clientX - innerWidth / 2) / S.css; p.y = (innerHeight / 2 - e.clientY) / S.css; if (!p.seen) { p.lx = p.x; p.ly = p.y; p.seen = true; } };
  canvas.addEventListener('pointerdown', e => { at(e); p.lx = p.x; p.ly = p.y; p.down = true; p.held = 0; p.far = 0; p.touch = e.pointerType !== 'mouse'; S.spin = [0, 0]; sound.start(); try { canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has nothing to capture */ } states[S.mode].press?.(); });
  canvas.addEventListener('pointermove', e => {
    const x = p.x, y = p.y; at(e); if (!p.down || S.mode !== 'still') return; p.far += Math.hypot(p.x - x, p.y - y) * S.css;
    if (p.far > 12) { const k = 1 / S.K; S.look[0] += (p.x - x) * k; S.look[1] = clamp(S.look[1] - (p.y - y) * k, -.7, .9); S.spin = [(p.x - x) * k * 18, -(p.y - y) * k * 18]; }
  });
  const up = () => { p.down = false; p.held = 0; if (p.touch) p.seen = false; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('contextmenu', e => e.preventDefault());
  const walk = d => { if (S.mode !== 'still') return; const y = S.cam.yaw; S.base[0] = clamp(S.base[0] - Math.sin(y) * d, -4, 4); S.base[2] = clamp(S.base[2] - Math.cos(y) * d, -3.6, 5); S.idle = 0; };
  canvas.addEventListener('wheel', e => { e.preventDefault(); walk(-Math.sign(e.deltaY) * Math.min(.35, Math.abs(e.deltaY) * .003)); }, { passive: false });
  addEventListener('keydown', e => {
    if (e.target === $('sound') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (e.repeat) return; sound.start(); states[S.mode].press?.(); if (S.mode === 'still') { Object.assign(p, { x: 0, y: 0, lx: 0, ly: 0, down: true, held: 1, far: 0 }); } }
    const w = { ArrowUp: .3, w: .3, ArrowDown: -.3, s: -.3 }[e.key]; if (w) walk(w); const t = { ArrowLeft: 1, a: 1, ArrowRight: -1, d: -1 }[e.key]; if (t && S.mode === 'still') S.spin[0] += t * .5;
  });
  addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') up(); }); addEventListener('blur', up);
  const b = $('sound'); b.onclick = () => { const on = !sound.on; sound.start(); sound.mute(on); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Sound on' : 'Sound off'; };
  document.addEventListener('visibilitychange', () => { const c = sound.ctx; if (c) document.hidden ? c.suspend() : c.resume(); });
}

function step(dt) {
  dt = Math.min(dt, .05); S.t += dt; S.seed = (S.seed + .618) % 1; if (S.black < 1 && !(S.mode === 'fall' && S.landed)) S.black = Math.min(1, S.black + dt * .9); S.flash *= Math.exp(-dt * 7); S.shake *= Math.exp(-dt * 5);
  const was = [...S.cam.pos]; states[S.mode].run?.(dt, S.t); const jump = Math.hypot(...S.cam.pos.map((x, i) => x - was[i])) > 3; S.vel = jump ? [0, 0, 0] : S.cam.pos.map((x, i) => (x - was[i]) / dt);
  const dim = { stop: 1, title: 1, still: .75, gather: .75, lean: .8, play: .8, burst: .5, chase: .3 }[S.mode] || 0; S.dim += (dim - S.dim) * Math.min(1, dt * (dim > .9 ? 2.2 : 1.1));
  S.fall += dt * S.ts; if (S.wave >= 0) S.wave += dt;
  const c = S.cam, pitch = c.pitch; if (S.shake > .01 && !calm) c.pitch += Math.sin(S.t * 71) * .012 * S.shake; aim(c); c.pitch = pitch; S.K = S.h / 2 / Math.tan(S.fov * Math.PI / 360);
  if (bake.fairDone) S.baked = Math.min(1, S.baked + dt); S.globe = globe; if (globe.R > .002 || S.pull) { globe.step(dt, S.mode === 'gather' ? 1.7 : 3.2); match.step(dt); }
  rain.step(dt, S); rain.upload(S);
}

function draw() {
  const f = Math.tan(S.fov * Math.PI / 360), asp = S.w / S.h, m = S.cam.m;
  if (globe.R > .01) match.draw(globe.px(S) * 2, bake, noise, board);
  const U = {
    tNoise: noise, tStorm: bake.storm, tFair: bake.fair, tTower: bake.tower, tGround: bake.ground, tBow: bow, tBoard: board,
    uCam: S.cam.pos, uCamM: m, uView: new Float32Array([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]), uTan: [f * asp, f], uProj: [1 / (f * asp), 1 / f], uRes: [S.w, S.h],
    uCamVel: S.vel, uFocus: S.focus, uAper: S.aper, uExpo: S.expo || 1 / 90, uTs: S.ts, uFall: S.fall % 5000, uWave: S.wave, uGust: S.gust, uClear: S.clear || [0, 0, 0, 0], uClearK: S.clearK,
    uFair: S.fair * S.baked, uBowAmt: S.bow, uSunAmt: S.sunAmt, uBolt: S.bolt, uBoltDir: S.boltDir, uTower: TOWER, uTo: S.to, uWet: S.wet, uBoardOn: 1, uSwing: S.swing,
  };
  view.drawWorld(U, bolt, S.aper * Math.abs(1 / 80 - 1 / S.focus) * S.K * .5, S.dim);
  if (ball.on) ball.draw(U, S);
  rain.draw(U, S);
  if (globe.R > .002) globe.draw(U, S, match.lens || bake.plate, match.sub);
  view.finish(S, canvas);
}

let last = 0, slow = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame); if (S.manual) return;
  const dt = (now - last) / 1000; last = now; resize(); step(dt || 1 / 60); draw();
  if (bake.left) return void bake.step(); // the rest of the scenery gets painted while it rains
  // give up pixels, then drops, rather than frames
  if (dt < .25) { slow += ((dt > .0235 ? 1 : 0) - slow) * .03; if (++frames > 90 && slow > .6) { frames = 0; slow = 0; if (S.scale > .62) S.scale *= .85; else S.quality = Math.max(.35, S.quality * .75); } }
}

/** Resolves when the GPU has caught up. A hidden tab has slow timers, so there it just waits. */
function settled() {
  if (document.hidden) { gl.finish(); return Promise.resolve(); }
  const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  return new Promise(done => { const look = () => gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED ? setTimeout(look, 3) : (gl.deleteSync(f), done()); setTimeout(look, 1); });
}

async function boot() {
  if (!gl || !floatOK) { $('load').className = 'off'; $('sorry').hidden = false; return; }
  noise = noiseTexture(); view = new View(); bake = new Bake(noise, phone); bow = bowTexture(); match = new Match(); globe = new Globe(); ball = new Ball();
  rain = new Rain(phone ? { near: 34000, far: 26000, splash: 900, hand: 2200, title: 2000 } : { near: 90000, far: 70000, splash: 2400, hand: 3200, title: 3600 });
  S.swallow = (i, r, x, y, z) => { globe.take(r, [x, y, z], 13); if (S.mode === 'gather') sound.gulp(Math.min(1, globe.R / FULL), clamp(-x)); };
  await document.fonts.load('40px Bowlby'); board = new Board(); bolt = makeBolt(0); S.boltDir = bolt.dir;
  const need = bake.left - bake.first; while (bake.left > need) { bake.step(); await settled(); }
  resize(); events(); to('rain'); $('load').className = 'off';
  if (flags.has('lab')) window.rsp = Object.assign(S, { gl, noise, board, bake, match, globe, ball, rain, view, sound, step, draw, resize, states, ready: true });
  requestAnimationFrame(t => { last = t; frame(t); });
}
boot().catch(e => { console.error(e); window.rsp = { err: String(e.message || e) }; $('load').className = 'off'; $('sorry').hidden = false; });
