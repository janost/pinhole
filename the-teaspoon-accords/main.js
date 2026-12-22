// Main: the sewing clock, the needles, the camera, and everything the visitor can do.
(() => {
'use strict';
const A = window.Art, { C, lerp, rnd } = A, Ch = window.Chronicle, $ = id => document.getElementById(id);
const MUTED = new URLSearchParams(location.search).has('mute');        // ?mute runs the piece silently
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SPEED = .056;                    // cloth sewn per second, in cloth heights
const MINUTES = 1.6;                   // body minutes per second
const KEEP = 46;                       // panels kept; older cloth is rolled away
const PROLOGUE = ['incipit', 'mare', 'insulae', 'sedent', 'satis', 'machina'];
const CALM = ['nihil', 'nomen', 'cochlea', 'venter', 'iterum', 'serpens', 'cerebrum', 'disputant', 'iterumScriba'];
const FOLLOW = { naves: ['portas'], irascitur: ['equites', 'fundunt'] };      // scenes that need their sequel

const canvas = $('cloth');
let loom;
try { loom = new window.Loom(canvas); } catch (e) { document.body.classList.add('broken'); return; }

// ---------------------------------------------------------------- state

const body = new Ch.Body();
const S = {
  T: 0, time: 0, front: -.55, started: false, startT: 0, night: 0, ate: null, ran: false, idleSince: 0, lastMeal: -999, meals: {},
  panels: [], strips: [], chain: [], prologue: PROLOGUE.slice(), used: new Map(), count: 0, sea1: -.54, cur: null, next: 0, splash: [0, 99, 0, 0],
};
const rec = [], RX = -.6, RB = .01;     // blood sugar recorded along the cloth
for (let i = 0; i < 6; i++) rec.push(90);
const recG = x => { const i = (x - RX) / RB, n = rec.length - 1; if (i >= n) return body.G; if (i <= 0) return rec[0]; const k = i | 0; return lerp(rec[k], rec[k + 1], i - k); };
const levelAt = x => Ch.levelOf(recG(x));

// ---------------------------------------------------------------- sewing

/** Hands the jobs of a drawing out to needles and gives every stitch its moment. */
function schedule(b, jobs, lanes, w, dur, lead = .9) {
  const f = b.f, FL = window.STITCH_FLOATS, cost = i => { const k = i * FL; return .45 + Math.hypot(f[k + 2] - f[k], f[k + 3] - f[k + 1]) / .045; };
  let total = 0; for (const j of jobs) { j.c = 0; for (let i = j.i0; i < j.i1; i++) j.c += cost(i); total += j.c; }
  const tau = lanes * dur * .80 / Math.max(1, total), L = Array.from({ length: lanes }, () => ({ at: -lead, seq: [], p: 0 }));
  jobs.sort((a, b) => a.x - b.x);
  for (const j of jobs) {
    let l = L[0]; for (const q of L) if (q.at < l.at) l = q;
    let t = Math.max(l.at, dur * .84 * clamp(j.x / w, 0, 1) - lead); j.t0 = t;
    for (let i = j.i0; i < j.i1; i++) { const k = i * FL, d = cost(i) * tau; f[k + 6] = t; f[k + 7] = Math.max(.02, d); t += d; }
    j.t1 = t; l.at = t + .05; l.seq.push(j);
  }
  return L;
}
function addPanel(p, x0, dur, capAt, sung) {
  const T0 = S.T; p.x0 = x0; p.T0 = T0; p.dur = dur; p.capAt = capAt; p.sung = sung;
  // The quiet panel is about one woman with one needle, so one needle sews it.
  p.lanes = schedule(p.s.b, p.art, p.quiet ? 1 : 7, p.w, p.quiet ? dur * .74 : dur);
  const FL = window.STITCH_FLOATS, f = p.s.b.f; p.voice = { seq: [], p: 0 };
  p.letters.forEach((line, k) => { for (const { job, i } of line) { let t = capAt + sung.letterT[k][i]; const n = job.i1 - job.i0, d = .30 / Math.max(1, n); job.t0 = t; for (let q = job.i0; q < job.i1; q++) { f[q * FL + 6] = t; f[q * FL + 7] = d; t += d; } job.t1 = t; p.voice.seq.push(job); } });
  p.lanes.forEach(l => { l.s = p.s; l.figs = p.s.figs; }); p.voice.s = p.s;
  const bl = schedule(p.bs.b, p.bs.elems, 2, p.w, dur); bl.forEach(l => { l.s = p.bs; });
  if (p.fr) { schedule(p.fr.b, p.fr.elems, 1, p.w, dur, -1.5); p.swim = loom.chunk(p.fr.b, x0, T0); }
  p.main = loom.chunk(p.s.b, x0, T0); p.edge = loom.chunk(p.bs.b, x0, T0); p.all = [...p.lanes, ...bl];
  S.panels.push(p); S.cur = p;
  while (S.panels.length > KEEP) { const o = S.panels.shift(); loom.free(o.main); loom.free(o.edge); if (o.swim) loom.free(o.swim); while (S.strips.length && S.strips[0].x1 < S.panels[0].x0) loom.free(S.strips.shift().c); }
}
/** Sews the sea as far as the needle has come. */
function sewSea() {
  const step = .07;
  while (S.front - S.sea1 > step) {
    const b = new Batch(512), x0 = S.sea1, x1 = x0 + step; Ch.sea(b, x0, x0, x1, levelAt, recG);
    const f = b.f, FL = window.STITCH_FLOATS; for (let i = 0; i < b.n; i++) { f[i * FL + 6] = rnd() * .55 + (f[i * FL] / step) * .5; f[i * FL + 7] = .12; }
    S.strips.push({ x0, x1, c: loom.chunk(b, x0, S.T, false) }); S.sea1 = x1;
  }
}

/** Picks what the clerk records next, from what is going on in the body. */
function nextScene() {
  const seen = id => S.count - (S.used.get(id) ?? -99), g = body.G, tr = body.trend, hour = body.hour;
  if (S.ate && S.ate.fresh) { S.ate.fresh = false; return 'mirant'; }
  if (S.ran) { S.ran = false; return 'currit'; }
  if (S.chain.length) return S.chain.shift();
  const late = hour > 21 || hour < 5;
  const want = [];
  if (g > 104 && tr > .25) want.push('dulce', 'naves');
  if (g > 112) want.push('naves', 'portas', 'hepar');
  if (g > 98 && tr < -.3) want.push('portas', 'hepar', 'descendit');
  if (g < 80) want.push('irascitur', 'equites', 'fundunt');
  else if (g < 87 && tr > .1) want.push('fundunt');
  if (S.time - S.lastMeal < 130 || !S.prologue.length) for (const id of want) if (seen(id) > 7) { S.chain = (FOLLOW[id] || []).slice(); return id; }
  if (S.prologue.length) return S.prologue.shift();
  if (late && seen('nox') > 14) return 'nox';
  if (hour >= 5.6 && hour < 9 && seen('aurora') > 14) return 'aurora';
  if (S.count > 12 && !S.used.has('acu')) return 'acu';
  if (S.used.has('acu') && seen('acu') > 26) return 'acu';
  return CALM.slice().sort((a, b) => seen(b) - seen(a) || rnd() - .5)[rnd() * 3 | 0];
}

/** Opens the next panel over three frames, so that drawing it never costs a visible stutter. */
function openPanel() {
  const d = S.draft;
  if (!d) {
    const x0 = S.next, id = nextScene(); S.count++; S.used.set(id, S.count);
    const p = Ch.compose(id, { level: levelAt(x0), food: S.ate ? S.ate.food : Ch.FOODS[2] }), mode = body.G < 78 ? 'phrygian' : body.G > 118 ? 'mixolydian' : 'dorian';
    S.draft = { x0, id, p, mode, sung: window.Chant.plan(p.cap, mode, p.quiet ? 1.3 : 1.12) }; return;
  }
  const { x0, id, p, mode, sung } = d, capAt = 1.1;
  if (!d.placed) {
    d.placed = true; addPanel(p, x0, Math.max(p.w / SPEED, sung.dur + 3.5) * (S.count === 1 ? .8 : p.quiet ? 1.4 : 1), capAt, sung); S.next = x0 + p.w + .03; S.mode = mode;
    gloss(p.en, capAt * 1000 + 300);
  }
  if (choir) choir.sing(sung, choir.ctx.currentTime + capAt - (S.T - p.T0), body.G > 100 || S.count % 3 === 1);
  S.draft = null;
}

// ---------------------------------------------------------------- needles

const needles = Array.from({ length: 14 }, () => ({ x: 0, y: .5, tx: 0, ty: .5, on: 0, col: C.red, a: rnd() * 6, w: .005 }));
const dyn = loom.dynamic(6000), beads = [];
/** Where a lane's thread enters the cloth right now, in absolute cloth coordinates. */
function laneTip(l, p, t) {
  const q = l.seq; while (l.p < q.length && q[l.p].t1 < t) l.p++;
  const j = q[l.p]; if (!j || j.t0 > t || j.i1 <= j.i0) return null;
  const f = l.s.b.f, FL = window.STITCH_FLOATS; let i = j.i0 + Math.min(j.i1 - j.i0 - 1, ((t - j.t0) / Math.max(1e-6, j.t1 - j.t0) * (j.i1 - j.i0)) | 0);
  while (i < j.i1 - 1 && f[(i + 1) * FL + 6] <= t) i++; while (i > j.i0 && f[i * FL + 6] > t) i--;
  const k = i * FL, g = clamp((t - f[k + 6]) / f[k + 7], 0, 1); let x = lerp(f[k], f[k + 2], g), y = lerp(f[k + 1], f[k + 3], g);
  const u = l.s.b.u, b = i * FL * 4, part = u[b + 36]; if (part) { const m = (l.s === p.s ? p.main : p.edge).parts, o = part * 8; [x, y] = [m[o] * x + m[o + 2] * y + m[o + 4], m[o + 1] * x + m[o + 3] * y + m[o + 5]]; }
  return [x + p.x0, y, [u[b + 32], u[b + 33], u[b + 34]], u[b + 35]];
}
let tickAt = 0;
function drawNeedles(dt, B) {
  let n = 0; const p = S.cur, t = p ? S.T - p.T0 : 0, set = (tip, w) => { const q = needles[n++]; if (!q) return; if (tip) { if (q.on < .02) { q.x = tip[0]; q.y = tip[1]; } q.tx = tip[0]; q.ty = tip[1]; q.col = tip[2]; q.mat = tip[3]; q.live = true; } else q.live = false; };
  if (p) { set(p.voice.seq.length ? laneTip(p.voice, p, t) : null); for (const l of p.all) set(laneTip(l, p, t)); } else n = 10;
  n = 11; for (let k = 0; k < 2; k++) { const u = (S.T * (1.9 + k * .7) + k * .4) % 2, y = lerp(levelAt(S.front), Ch.SEABED + .02, u < 1 ? u : 2 - u); set(S.front > S.sea1 && S.moving && !p.quiet ? [S.front - .03 - .03 * k, y, k ? C.gold : [150, 50, 38], k] : null); }
  const pw = window.MAT.WOOL;
  for (const q of needles) {
    q.on += ((q.live ? 1 : 0) - q.on) * Math.min(1, dt * 7); if (q.on < .02) continue;
    const px = q.x, py = q.y, k = 1 - Math.exp(-dt * 26); q.x += (q.tx - q.x) * k; q.y += (q.ty - q.y) * k; q.a += dt * 17;
    const v = Math.min(1, Math.hypot(q.x - px, q.y - py) / Math.max(dt, .001) * .8), dip = .5 + .5 * Math.sin(q.a), lift = (.006 + .022 * dip) * q.on, ang = .95 + .22 * Math.sin(q.a * .5) - v * .25, len = .068;
    const bx = q.x + .004 * dip, by = q.y + .008 * dip, ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len, sh = lift * 1.5 + .006;
    B.push(bx + sh, by - sh * .8, ex + sh * 1.7, ey - sh * 1.4, .013, 0, C.ink, .42 * q.on, 0, KIND.SHADOW, 9);
    // the thread, from the last stitch up through the eye and down again
    const s0 = [q.x, q.y, .003], e0 = [bx + Math.cos(ang) * len * .91, by + Math.sin(ang) * len * .91, lift + .012], m0 = [(s0[0] + e0[0]) / 2 + .03 * Math.sin(q.a * .23), (s0[1] + e0[1]) / 2 - .035 - .012 * Math.sin(q.a * .31), .02];
    let ox = s0[0], oy = s0[1], oz = s0[2]; for (let i = 1; i <= 7; i++) { const u = i / 7, a = (1 - u) ** 2, b = 2 * u * (1 - u), c = u * u, x = a * s0[0] + b * m0[0] + c * e0[0], y = a * s0[1] + b * m0[1] + c * e0[1], z = a * s0[2] + b * m0[2] + c * e0[2]; B.push(ox + oz * 1.3, oy - oz * 1.1, x + z * 1.3, y - z * 1.1, .0062, 0, C.ink, .30 * q.on, 0, KIND.SHADOW, 9); B.push(ox, oy, x, y, .0036, oz, q.col, q.mat ? 1 : pw, 0, 0, 40); ox = x; oy = y; oz = z; }
    ox = e0[0]; oy = e0[1]; for (let i = 1; i <= 4; i++) { const x = e0[0] + .010 * i, y = e0[1] - .0035 * i * i; B.push(ox, oy, x, y, .0034, .012, q.col, q.mat ? 1 : pw, 0, 0, 90); ox = x; oy = y; }
    B.push(bx, by, ex, ey, .0066, lift + .004, C.steel, 1, 0, KIND.NEEDLE, 9);
    if (choir && S.time > tickAt && dip > .97) { tickAt = S.time + .07 + rnd() * .1; const s = loom.project(view, q.x, q.y); if (s[0] > -.2 && s[0] < 1.2) choir.tick(choir.ctx.currentTime, clamp(s[0] * 2 - 1, -1, 1) * .8); }
  }
}

// ---------------------------------------------------------------- sugar, loose

function spill(x, y, n, vx, vy, spread, z = .03) { for (let i = 0; i < n && beads.length < 420; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * spread; beads.push({ x, y, vx: vx + Math.cos(a) * r, vy: vy + Math.sin(a) * r, z: z * rnd(), r: .0034 + rnd() * .0032, c: rnd() < .8 ? C.gold : C.white, t: 0, in: 0 }); } }
let bellAt = 0;
function drawBeads(dt, B) {
  for (let i = beads.length - 1; i >= 0; i--) {
    const b = beads[i]; b.t += dt; const lv = levelAt(b.x) + window.Loom.sea(b.x, S.time);
    if (!b.in) { b.vy -= .95 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z = Math.max(.002, b.z - dt * .02); if (b.y < lv && b.vy < 0) { b.in = b.t; if (choir && S.time > bellAt) { bellAt = S.time + .035; const s = loom.project(view, b.x, b.y); choir.bell([0, 2, 4, 5, 7, 9, 11][rnd() * 7 | 0], choir.ctx.currentTime, .022, clamp(s[0] * 2 - 1, -1, 1) * .7); } } }
    else { const u = b.t - b.in; b.y = lv - .004 - u * .006; b.x += Math.sin(S.time * 1.3 + i) * .003 * dt; if (u > 6) { beads.splice(i, 1); continue; } b.f = clamp((6 - u) / 1.5, 0, 1); }
    if (!b.in) B.push(b.x + b.z * .8, b.y - b.z * .8, b.x + b.z * .8 + .001, b.y - b.z * .8, b.r * 2.6, 0, C.ink, .3, 0, KIND.SHADOW, 3);
    B.push(b.x, b.y, b.x, b.y, b.r * 2 * (b.f ?? 1), .004 + b.z, b.c, 1, 0, KIND.BEAD, 5);
  }
}
const flights = [];
/** Throws a food over the cloth; it lands in the sea and becomes sugar. */
function throwFood(food) {
  const s = new A.Sewer(), f = s.place(0, 0, .0030), r = f.part(null, 0, 0); s.on(r); food.draw(s);
  for (let i = 0; i < s.b.n; i++) { s.b.f[i * window.STITCH_FLOATS + 6] = -1; }
  const c = loom.chunk(s.b, 0, 0), vis = visibleX(), ex = clamp(Math.min(S.front - .20, lerp(vis[0], vis[1], .56)), vis[0] + .1, Math.max(vis[0] + .1, S.front - .12));
  flights.push({ food, f, r, c, t: 0, d: 1.75, ex, sx: ex + .62 * (rnd() < .3 ? -1 : 1), sy: 1.32, cy: 1.18, spin: (rnd() < .5 ? -1 : 1) * (3.5 + rnd() * 2) });
  if (choir) choir.whoosh(choir.ctx.currentTime, .3);
}
function drawFlights(dt, B, list) {
  for (let i = flights.length - 1; i >= 0; i--) {
    const q = flights[i]; q.t += dt; const u = clamp(q.t / q.d, 0, 1), e = u * u * (1.6 - .6 * u), ey = levelAt(q.ex) - .02, mx = lerp(q.sx, q.ex, .75);
    const x = (1 - e) ** 2 * q.sx + 2 * e * (1 - e) * mx + e * e * q.ex, y = (1 - e) ** 2 * q.sy + 2 * e * (1 - e) * q.cy + e * e * ey, z = .16 * (1 - e) + .008;
    if (rnd() < dt * 40) spill(x, y, 1, 0, .05, .08, z);
    if (u >= 1) {
      loom.free(q.c); flights.splice(i, 1); const big = clamp(q.food.g / 60, .1, 1); S.splash = [q.ex, 0, .022 + .030 * big, 0];
      spill(q.ex, ey + .03, 26 + big * 130, 0, .52 + .2 * big, .20 + .16 * big, .04); if (choir) choir.splash(choir.ctx.currentTime, clamp(loom.project(view, q.ex, ey)[0] * 2 - 1, -1, 1) * .6, big); continue;
    }
    q.f.dx = x; q.f.dy = y; q.r.r = q.spin * (1 - e); q.r.sx = q.r.sy = 1 + .55 * (1 - e); q.f.update(S.time, {}, q.c.parts); q.c.lift = z;
    const a = z * 1.0; B.push(x - .02 + a, y - a * .9, x + .02 + a, y - a * .9, .12 * (1 + z * 2), 0, C.ink, .45 - z * 1.2, 0, KIND.SHADOW, 3);
    list.push(q.c);
  }
}

// ---------------------------------------------------------------- camera

const cam = { x: .74, y: .5, h: 1.25, tilt: .1, yaw: 0, dof: 0, roll: 0 }, vel = {}; let view = loom.camera(cam, 1.6), user = null, aspect = 1.6;
const visibleX = () => { const a = loom.unproject(view, 0, .6), b = loom.unproject(view, 1, .6); return [a[0], b[0]]; };
/** Where the film camera wants to be. Shots change with the progress of the panel being sewn. */
function shot() {
  const p = S.cur, t = S.time, wide = clamp(aspect / 1.6, .42, 1.3), f = S.front;
  if (!S.started || !p) return { x: .74, y: .455, h: Math.max(1.16, 1.62 / aspect), tilt: .16 + .02 * Math.sin(t * .2), yaw: .07 * Math.sin(t * .13), dof: .25 };
  const u = (S.T - p.T0) / p.dur, tt = S.T - p.T0, sw = .03 * Math.sin(t * .17), k = S.count % 4;
  if (S.watch && t < S.watch.until) return { x: S.watch.x + .06, y: .50, h: Math.max(1.16, .95 / aspect), tilt: .14, yaw: .04, dof: .25 };
  const end = p.capAt + (p.sung ? p.sung.dur : 0);
  if (p.voice.seq.length && tt > .5 && tt < Math.min(end * .62, p.dur * (p.quiet ? .25 : .42)) && !calm) { const j = p.voice.seq[Math.min(p.voice.p, p.voice.seq.length - 1)]; return { x: p.x0 + j.x + .15 * Math.min(1, aspect), y: .705 - .20 * Math.max(0, 1 - aspect), h: .46 * (k === 1 ? .8 : 1) / Math.min(1, aspect / 1.2) ** .4, tilt: .50, yaw: k & 1 ? -.24 : .20, dof: .85 }; }
  if (p.quiet) return u < .86 ? { x: p.x0 + p.w * .475, y: .475, h: lerp(.74, .50, ss(.35, .86, u)) / Math.min(1, aspect), tilt: .18, yaw: .08 * Math.sin(t * .1), dof: .45 } : { x: p.x0 + p.w * .5, y: .46, h: 1.3 / Math.min(1, aspect / 1.3), tilt: .1, yaw: 0, dof: .2 };
  if (u < .72 && u > .3) {
    if (k === 2 && !calm) return { x: lerp(p.x0 - .55, p.x0 + p.w * .45, (u - .3) / .42), y: .335, h: .46 / Math.min(1, aspect) ** .5, tilt: .92, yaw: .42, dof: 1 };
    return { x: p.x0 + p.w * lerp(.42, .54, u), y: .485, h: .86 / Math.min(1, aspect / 1.15), tilt: .20 + sw, yaw: .10 * (k === 0 ? 1 : -1), dof: .4 };
  }
  if (k === 3 && u >= .72 && S.panels.length > 3) return { x: f - .95 * wide, y: .46, h: 1.72, tilt: .30, yaw: -.16, dof: .3 };
  return { x: f - .46 * wide, y: .455, h: 1.24, tilt: .13 + sw, yaw: .05 * Math.sin(t * .11), dof: .22 };
}
function moveCamera(dt) {
  let g;
  if (user) { g = { ...user, yaw: 0, dof: user.h < .55 ? .35 : .1 }; if (S.time - user.t > 22 && S.started) release(); }
  else g = shot();
  const w = user ? 9 : S.started ? 1.55 : 2.2;                 // critically damped, slow for the film, quick for the hand
  for (const k of ['x', 'y', 'h', 'tilt', 'yaw', 'dof']) { const v = vel[k] || 0, a = w * w * (g[k] - cam[k]) - 2 * w * v; vel[k] = v + a * dt; cam[k] += vel[k] * dt; }
  view = loom.camera(cam, aspect);
}
function grab() { if (!user) user = { x: cam.x, y: cam.y, h: cam.h, tilt: cam.tilt, t: S.time }; user.t = S.time; $('follow').hidden = !S.started; return user; }
function release() { user = null; $('follow').hidden = true; }

// ---------------------------------------------------------------- light

function light() {
  const h = body.hour, day = S.started ? ss(5.2, 8.2, h) * (1 - ss(18.6, 21, h)) : 0, low = 1 - ss(0, 1, Math.min(Math.abs(h - 5.5), Math.abs(h - 20)) / 3.2);
  S.night += (Math.max(1 - day, S.cur && S.cur.quiet && S.T - S.cur.T0 < S.cur.dur - 2.5 ? .93 : 0) - S.night) * .025; const n = S.night, d = 1 - n, fl = 1 + .05 * Math.sin(S.time * 11.3) * Math.sin(S.time * 7.1) + .035 * Math.sin(S.time * 23.7);
  const up = lerp(.44, .22, low), a = Math.PI * lerp(.80, .60, clamp((h - 6) / 14, 0, 1)), l = Math.hypot(Math.cos(a), Math.sin(a), up), lit = S.lit ?? 0, near = 1 - ss(.12, .75, cam.h);      // close up, the candle comes down to the cloth and rakes it
  const warm = [lerp(1.72, 1.95, low), lerp(1.55, 1.22, low), lerp(1.26, .66, low)];
  return {
    uSun: [Math.cos(a) / l, Math.sin(a) / l, up / l], uSunCol: warm.map(v => v * d * 1.72), uSkyCol: [lerp(.42, .030, n), lerp(.47, .038, n), lerp(.54, .062, n)], uBounce: [lerp(.36, .034, n), lerp(.27, .021, n), lerp(.18, .013, n)],
    uCandle: [candle.x - .06 * near, candle.y + .05 * near, lerp(.19, .055, near) + .012 * (1 - near * .7) * Math.sin(S.time * 6)], uCandleCol: [3.0, 1.50, .52].map(v => v * fl * lit * lerp(.20, 1, n) * lerp(1, .62, near)), exposure: lerp(1.06, 1.14, n), night: n,
  };
}
const candle = { x: .3, y: .7 }, ptr = { x: 0, y: 0, sx: .5, sy: .5, t: -99, down: false, bulge: 0 };
function moveCandle(dt) {
  let gx, gy; if (S.time - ptr.t < 9) [gx, gy] = loom.unproject(view, ptr.sx, ptr.sy); else if (S.started) { gx = S.cur && user === null ? lerp(cam.x, S.front, .4) + .12 * cam.h * Math.sin(S.time * .31) : cam.x; gy = lerp(cam.y, .62, .5) + .10 * cam.h * Math.sin(S.time * .23); } else { gx = .74 + .42 * Math.sin(S.time * .34); gy = .56 + .12 * Math.sin(S.time * .51); }
  gx = clamp(gx, cam.x - cam.h * 2, cam.x + cam.h * 2); gy = clamp(gy, -.3, 1.3); const k = 1 - Math.exp(-dt * 6); candle.x += (gx - candle.x) * k; candle.y += (gy - candle.y) * k;
  const [px, py] = loom.unproject(view, ptr.sx, ptr.sy); ptr.x += (px - ptr.x) * (1 - Math.exp(-dt * 14)); ptr.y += (py - ptr.y) * (1 - Math.exp(-dt * 14)); ptr.bulge += ((S.time - ptr.t < 1.2 ? (ptr.down ? .020 : .009) : 0) - ptr.bulge) * Math.min(1, dt * 6);
}

// ---------------------------------------------------------------- words

let glossT = 0, glossHold = 0;
function gloss(text, delay = 0, hold = '') { clearTimeout(glossT); const el = $('gloss'), go = () => { if (performance.now() < glossHold && hold !== 'now') { glossT = setTimeout(go, glossHold - performance.now() + 50); return; } el.classList.remove('in'); setTimeout(() => { el.textContent = text; el.classList.add('in'); }, 420); }; glossT = setTimeout(go, delay); if (hold === 'now') glossHold = performance.now() + 6200; }
let hudAt = 0;
function hud() {
  if (S.time < hudAt) return; hudAt = S.time + .4; const h = body.hour, g = body.grams;
  $('clock').textContent = `${String(h | 0).padStart(2, '0')}:${String((h % 1) * 12 << 0 ? ((h % 1) * 12 | 0) * 5 : 0).padStart(2, '0')}`;
  $('sea').textContent = `${g.toFixed(1)} g of sugar in the sea`;
}

// ---------------------------------------------------------------- time

let choir = null, pulseN = 0, pulseAt = 0, pulse = 0, motif = [0, 4, 2, 5];
function beat() {
  // One beat is five minutes in the body, about how often the islets really do pulse.
  pulseN++; pulse = 1; if (!choir) return; const hush = S.cur && S.cur.quiet; const t = choir.ctx.currentTime + .02, m = S.mode || 'dorian', q = 5 / MINUTES / 4;
  if (pulseN % 8 === 0) motif = [0, 2, 4, 5, 7, 4].sort(() => rnd() - .5); if (!hush) choir.drum(t, pulseN % 4 === 1 ? .20 : .11); choir.mood(clamp((body.G - 95) / 80, 0, 1), S.night > .6);
  const dens = body.G > 110 ? .85 : hush ? .2 : S.night > .6 ? .3 : .52; for (let i = 0; i < 4; i++) if (rnd() < dens || (i === 0 && pulseN % 2)) choir.pluck(motif[(pulseN + i) % motif.length] + (rnd() < .2 ? 7 : 0), t + i * q + rnd() * .012, .055 + .02 * rnd(), i % 2 ? .45 : -.4, m, 2);
}
function eat(food, auto) {
  if (food.id === 'run') { body.run = 26; S.ran = true; } else { body.eat(food.g); S.lastMeal = S.time; S.ate = { food, fresh: true }; throwFood(food); const v = visibleX(); if (!user) S.watch = { x: flights[flights.length - 1].ex, until: S.time + 3.6 }; }
  gloss(auto ? auto : food.say, 0, 'now'); if (!auto) S.idleSince = S.time;
}
/** Nobody at the table: the body gets its meals anyway. */
function mealtimes() {
  if (S.time - S.idleSince < 75 || S.prologue.length) return; const h = body.hour, key = body.day;
  for (const [n, at, f, say] of [['b', 7.5, 2, 'You have not fed it, so it has made itself some toast.'], ['l', 12.6, 1, 'Still nothing from you. It has found an apple.'], ['d', 18.8, 3, 'It has ordered in.']]) if (h > at && h < at + 1.2 && S.meals[n] !== key) { S.meals[n] = key; if (body.G < 105) eat(Ch.FOODS[f], say); }
}
function step(dt) {
  S.time += dt; S.T += dt;
  if (S.started) { for (let m = dt * MINUTES; m > 0; m -= .25) body.step(Math.min(.25, m)); mealtimes(); S.lit = (S.lit ?? 0) + (1 - (S.lit ?? 0)) * Math.min(1, dt * 1.6); if (S.time > pulseAt) { pulseAt = S.time + 5 / MINUTES; beat(); } } else S.lit = (S.lit ?? 0) + (.42 - (S.lit ?? 0)) * Math.min(1, dt * .8);
  pulse *= Math.exp(-dt * 2.6); S.splash[1] += dt;
  const p = S.cur, u = p ? (S.T - p.T0) / p.dur : 1, x = p ? p.x0 + p.w * Math.min(1, u) : S.front; S.moving = u < 1 && x > S.front; S.front = Math.max(S.front, x);
  while (rec.length * RB + RX < S.front) rec.push(body.G);
  sewSea(); if (S.started && (u >= 1 || S.draft)) openPanel();
}

// ---------------------------------------------------------------- frame

const ctx = { time: 0, dt: 0, ox: 0, levelAt };
function frame(dt) {
  step(dt); moveCamera(dt); moveCandle(dt);
  const pad = cam.h * 1.2 + .4, corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => loom.unproject(view, a, b)[0]).filter(v => Math.abs(v - cam.x) < 9), lo = Math.max(Math.min(...corners), cam.x - 4.5) - .1, hi = Math.min(Math.max(...corners), cam.x + 4.5) + .1;
  const vis = [], sea = [], swim = []; ctx.time = S.time; ctx.dt = Math.min(dt, .05);
  for (const p of S.panels) if (p.x0 < hi && p.x0 + p.w + .1 > lo) { ctx.ox = p.x0; for (const f of p.s.figs) f.update(S.time, ctx, p.main.parts); for (const f of p.bs.figs) f.update(S.time, ctx, p.edge.parts); vis.push(p.edge, p.main); if (p.swim) { for (const f of p.fr.figs) f.update(S.time, ctx, p.swim.parts); swim.push(p.swim); } }
  for (const s of S.strips) if (s.x0 < hi && s.x1 + .03 > lo) sea.push(s.c);
  const B = dyn.batch; B.n = 0; const air = []; drawFlights(dt, B, air); drawBeads(dt, B); drawNeedles(dt, B);
  const L = light(); loom.shadowN = loom.lite ? 4 : cam.h < .6 ? 13 : 7;
  loom.render({ T: S.T, time: S.time, view, chunks: [...vis, ...sea, ...swim, ...air], dyn: [dyn], ptr: [ptr.x, ptr.y, .10, ptr.bulge], pulse, dof: cam.dof * (loom.lite ? 0 : 1), fade: S.fade = Math.min(1, (S.fade ?? 0) + dt * .7), splash: S.splash, ...L });
  if (S.started) hud();
}

// ---------------------------------------------------------------- size and speed

let quality = 1, slow = 0, fast = 0, last = 0;
function fit() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 1.6), px = Math.min(1, Math.sqrt(2.4e6 / (w * h * d * d))); aspect = w / h; loom.resize(Math.max(320, w * d * px * quality | 0), Math.max(240, h * d * px * quality | 0)); }
/** Drops resolution when frames run long, and takes it back carefully. */
function govern(ms) { if (ms > 23) { slow++; fast = 0; } else if (ms < 17.8) { fast++; slow = Math.max(0, slow - 1); } if (slow > 40 && quality > .55) { quality = Math.max(.55, quality * .88); slow = 0; S.capQ = quality * 1.08; fit(); } else if (slow > 40) { slow = 0; loom.lite = true; } if (fast > 900 && quality < 1 && !S.capped) { quality = Math.min(1, quality * 1.08); fast = 0; S.capped = quality >= (S.capQ || 1); fit(); } }
function loop(now) { requestAnimationFrame(loop); const ms = now - last; last = now; if (ms > 0 && ms < 200) govern(ms); frame(clamp(ms / 1000, .001, .05)); }

/** Sews a food into a little square of linen for its button. */
function patch(food) {
  const s = new A.Sewer(); s.place(food.g ? 0 : .012, .5, food.g ? .0030 : .0024); food.draw(s);
  const c = loom.chunk(s.b, 0, 0), v = loom.camera({ x: 0, y: .5, h: .215, tilt: 0, yaw: 0 }, 1), L = [-.55, .62, .5], l = Math.hypot(...L);
  loom.render({ T: 9, time: 0, view: v, chunks: [c], dyn: [], ptr: [9, 9, .1, 0], pulse: 0, dof: 0, fade: 1, uSun: L.map(q => q / l), uSunCol: [1.75, 1.45, 1.08], uSkyCol: [.24, .25, .27], uBounce: [.22, .16, .10], uCandle: [9, 9, 9], uCandleCol: [0, 0, 0], exposure: 1.05, night: 0 });
  const o = document.createElement('canvas'); o.width = o.height = 144; o.getContext('2d').drawImage(canvas, 0, 0, 144, 144); loom.free(c); return o.toDataURL('image/webp', .9);
}

// ---------------------------------------------------------------- hands

function begin() {
  if (S.started) return; S.started = true; S.idleSince = S.time; S.next = 1.53; document.body.classList.add('open'); $('intro').setAttribute('inert', '');
  try { const AC = window.AudioContext || window.webkitAudioContext; choir = new window.Choir(new AC({ latencyHint: 'playback' }), MUTED || document.body.classList.contains('hush')); choir.ctx.resume(); choir.start(); } catch (e) { choir = null; }
  pulseAt = S.time + .6;
}
function hush() { const on = document.body.classList.toggle('hush'); $('sound').setAttribute('aria-pressed', String(!on)); $('sound').textContent = on ? 'Sound off' : 'Sound on'; if (choir && !MUTED) choir.mute(on); }

function wire() {
  const shelf = $('shelf'); loom.resize(288, 288);
  [...Ch.FOODS, Ch.RUN].forEach((f, i) => { const b = document.createElement('button'); b.type = 'button'; b.title = `${f.name}${f.g ? `, ${f.g} g of sugar` : ''}`; b.setAttribute('aria-label', b.title); b.style.setProperty('--r', `${(rnd() - .5) * 5}deg`); const im = new Image(144, 144); im.alt = ''; im.src = patch(f); b.append(im); const l = document.createElement('span'); l.textContent = f.g ? `${f.name}, ${f.g} g` : f.name; b.append(l); b.onclick = () => eat(f); shelf.append(b); });
  $('light').onclick = begin; $('sound').onclick = hush; $('follow').onclick = release;
  const dlg = $('about'); $('info').onclick = () => dlg.showModal(); $('shut').onclick = () => dlg.close(); dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
  const at = e => { ptr.sx = e.clientX / innerWidth; ptr.sy = e.clientY / innerHeight; ptr.t = S.time; };
  let from = null, pinch = null; const pts = new Map();
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); at(e); ptr.down = true; pts.set(e.pointerId, e); from = { x: e.clientX, y: e.clientY, moved: false, t: performance.now() }; });
  addEventListener('pointermove', e => {
    if (e.target !== canvas && !pts.has(e.pointerId)) return; const old = pts.get(e.pointerId);
    if (old && S.started) {
      pts.set(e.pointerId, e);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), u = grab(); if (pinch) u.h = clamp(u.h * pinch / d, .07, 3); pinch = d; from.moved = true; }
      else if (from && (from.moved || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 5)) { from.moved = true; const a = loom.unproject(view, old.clientX / innerWidth, old.clientY / innerHeight), b = loom.unproject(view, e.clientX / innerWidth, e.clientY / innerHeight), u = grab(); u.x = clamp(u.x + a[0] - b[0], (S.panels[0] || { x0: 0 }).x0 - .2, S.front + .5); u.y = clamp(u.y + a[1] - b[1], 0, 1); }
    }
    at(e);
  });
  const up = e => {
    if (pts.delete(e.pointerId) && from && !from.moved && S.started && e.type === 'pointerup') { const p = loom.unproject(view, e.clientX / innerWidth, e.clientY / innerHeight); if (p[1] > levelAt(p[0])) { spill(p[0], p[1], 9, 0, .12, .09, .03); body.eat(.25); S.idleSince = S.time; if (choir) choir.bell(4, choir.ctx.currentTime, .03); } }
    if (!pts.size) { ptr.down = false; pinch = null; } };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (!S.started) return; const u = grab(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { u.x = clamp(u.x + e.deltaX * .001 * u.h, (S.panels[0] || { x0: 0 }).x0 - .2, S.front + .5); return; } const p = loom.unproject(view, e.clientX / innerWidth, e.clientY / innerHeight), k = Math.exp(clamp(e.deltaY, -120, 120) * .0016), h = clamp(u.h * k, .07, 3), q = 1 - h / u.h; u.x += (p[0] - u.x) * q; u.y = clamp(u.y + (p[1] - u.y) * q, 0, 1); u.h = h; u.tilt = h < .5 ? lerp(.42, .16, clamp((h - .1) / .4, 0, 1)) : .12; }, { passive: false });
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || dlg.open) return; const n = +e.key;
    if (!S.started) return;
    if (n >= 1 && n <= 7) return eat([...Ch.FOODS, Ch.RUN][n - 1]);
    if (e.key === 'm' || e.key === 'M') return hush(); if (e.key === 'h' || e.key === 'H') return document.body.classList.toggle('bare'); if (e.key === 'Escape') return release();
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { const u = grab(); u.x = clamp(u.x + d * .22 * u.h, (S.panels[0] || { x0: 0 }).x0 - .2, S.front + .5); e.preventDefault(); }
  });
  addEventListener('resize', fit);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); canvas.addEventListener('webglcontextrestored', () => location.reload()); });
  document.addEventListener('visibilitychange', () => { if (choir) document.hidden ? choir.ctx.suspend() : choir.ctx.resume(); });
}

wire(); fit();
const tp = Ch.title(); addPanel(tp, 0, calm ? 1 : 8.5, 0, null); S.cur.x0 = 0; S.front = -.5; S.cur.w = 1.5;
document.body.classList.add('ready');
requestAnimationFrame(t => { last = t; loop(t); });
})();
