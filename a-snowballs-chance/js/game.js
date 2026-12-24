// The rules: how the snowball rolls, what it does to Hell, and what Hell does to it. Nothing in here draws or makes a sound; it leaves notes in `events`.
import { walls, posts, targets, cast, KNIVES, MOUTH, HOLE, STRINGS, KEY, HEARTHS, WALKERS, lake, steep, LEN } from './table.js';

const { sin, cos, min, max, abs, hypot, random, exp, PI, sign, floor } = Math, clamp = (x, a, b) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const STEP = 1 / 960, PULL = 1.75, CLIFF = 4.2, FASTEST = 4.6;    // table widths and seconds
export const GX = 96, GY = 256, CELL = LEN / GY;                    // the snow lies on a grid
const SMALL = .0150, LARGE = .0200, FROZEN = 26;                    // radius of a ball that is almost gone, what a whole one adds, seconds that the frost holds

export function createGame() {
  const g = {
    balls: [], events: [], snow: new Float32Array(GX * GY), heat: new Float32Array(GX * GY), score: 0, thrown: 0, auto: true, idle: 0, hold: [false, false], clock: 0, shake: 0,
    knives: [0, 1].map(i => ({ side: i ? -1 : 1, x: i ? 1 - KNIVES.x : KNIVES.x, y: KNIVES.y, a: KNIVES.rest, w: 0, wait: 0, aim: .6 })),
    fires: HEARTHS.map(h => ({ ...h, life: 1, near: false, dark: 0 })), prince: { t: -1, ball: null, cold: 0, rest: 0 }, hole: { t: -1, ball: null, rest: 0 }, key: { a: 0, w: 0 },
    mode: 'hell', since: 0, targets, more: 0, wave: 0, cx: .5, cy: 1.2, frost: 0, bag: { fill: 1, w: .35, turn: 0 }, crank: 0, crankSpeed: .5, wakes: 0,
    feel: {}, walkers: WALKERS.map(w => ({ ...w, late: w.late || random() * 9, t: -1, hx: 0, hy: 0, vx: 0, vy: 0, h: 0, spin: 0, snow: 0, face: 1, px: w.x, py: w.y })),
    loose: cast.filter(c => c.loose).map(c => ({ c, x: c.x, y: c.y, vx: 0, vy: 0, a: 0, w: 0, t: 0 })),
  };
  for (const c of cast) g.feel[c.g || c.n] ||= { l: 0, vl: 0, r: 0, vr: 0, snow: 0, x: c.x, y: c.y };
  const say = (type, o = {}) => g.events.push({ type, ...o }), feel = g.feel;
  let beat = 0, stir = 0, next = .4, lost = 0;

  // ---- Snow and heat ----
  const cell = (x, y) => clamp(Math.floor(y / CELL), 0, GY - 1) * GX + clamp(Math.floor(x * GX), 0, GX - 1);
  g.snowAt = (x, y) => g.snow[cell(x, y)]; g.heatAt = (x, y) => g.heat[cell(x, y)];
  const ice = new Uint8Array(GX * GY), soft = Float32Array.from({ length: GX * GY }, (_, n) => { const i = n % GX, j = floor(n / GX); return 1 + .45 * sin(i * .31 + 2 * sin(j * .13)) * sin(j * .27 + 1.7 * sin(i * .11)) + .5 * (random() - .5); }), // some places melt faster
    glow = HEARTHS.map(() => new Float32Array(GX * GY)); // where the lake is, and how far each fire reaches
  for (let j = 0, n = 0; j < GY; j++) for (let i = 0; i < GX; i++, n++) { const x = (i + .5) / GX, y = (j + .5) * CELL; ice[n] = lake(x, y); HEARTHS.forEach((f, k) => { const s = f.size * 1.5 + .05; glow[k][n] = f.power * exp(-((x - f.x) ** 2 + (y - f.y) ** 2) / (s * s)); }); }
  function warm() {
    const cold = 1 - g.frost, H = g.heat; H.fill(.10 * cold);
    g.fires.forEach((f, k) => { const s = f.life * cold, w = glow[k]; if (s > 0) for (let n = 0; n < H.length; n++) H[n] += s * w[n]; });
    for (let n = 0; n < H.length; n++) if (ice[n] && H[n] > .05 * cold) H[n] = .05 * cold;
  }
  // Throws snow about. Fires don't like it.
  function splash(x, y, r, much = 1) {
    const i0 = max(0, Math.floor((x - r) * GX)), i1 = min(GX - 1, Math.ceil((x + r) * GX)), j0 = max(0, Math.floor((y - r) / CELL)), j1 = min(GY - 1, Math.ceil((y + r) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = hypot((i + .5) / GX - x, (j + .5) * CELL - y) / r; if (d < 1) { const n = j * GX + i, k = (1 - d * d) * (.55 + .9 * random()) * much; g.snow[n] = min(1.25, g.snow[n] + k); } }
    for (const f of g.fires) if (f.life > 0) { const d = hypot(f.x - x, f.y - y); if (d < r + f.size * .4) chill(f, .16 * much); }
    for (const w of g.walkers) if (hypot(w.px - x, w.py - y) < r) w.snow = min(1, w.snow + .5 * much);
    for (const k in feel) if (hypot(feel[k].x - x, feel[k].y - y) < r + .03) feel[k].snow = min(1, feel[k].snow + .4 * much);
  }
  function chill(f, much, ball) {
    if (f.life <= 0 || g.mode !== 'hell') return; f.life -= much / (.6 + .8 * f.power); f.dark = 0;
    if (f.life > 0) return; f.life = 0; f.dark = 0; g.score += 2500; say('out', { x: f.x, y: f.y, size: f.size, left: g.fires.filter(q => q.life > 0).length });
    for (let n = 0; n < 6; n++) { const a = random() * 7; splash(f.x + cos(a) * f.size * .5, f.y + sin(a) * f.size * .5, f.size * .55, .6); }
    if (g.fires.every(q => q.life <= 0)) freeze(ball?.x ?? f.x, ball?.y ?? f.y);
  }
  function freeze(x, y) { g.mode = 'freezing'; g.since = 0; g.wave = 0; g.cx = x; g.cy = y; g.shake = 1; g.score += 100000; say('freeze', { x, y }); }
  g.freeze = freeze; g.splash = splash;
  function weather(dt) {
    warm(); const S = g.snow, H = g.heat, frozen = g.mode === 'freezing' || g.mode === 'frozen';
    if (frozen) g.wave += dt * (.15 + .22 * min(4, g.since) + (g.mode === 'frozen' ? 1 : 0)); const refill = g.mode === 'frozen' && g.since > 2 ? .045 : 1.3;
    if (!frozen) { const k = g.mode === 'thaw' ? .95 : .17; for (let n = 0; n < S.length; n++) if (S[n] > 0) S[n] = max(0, S[n] - dt * (.004 + H[n] * k) * soft[n]); }
    else for (let j = 0, n = 0; j < GY; j++) for (let i = 0; i < GX; i++, n++) { const dx = (i + .5) / GX - g.cx, dy = (j + .5) * CELL - g.cy, w = g.wave - .05 * sin(i * .9 + 3 * sin(j * .31)); if (w > 0 && dx * dx + dy * dy < w * w) S[n] = min(ice[n] ? .34 : 1.1, S[n] + dt * (ice[n] ? .25 : refill)); }
  }

  // ---- The ball ----
  const radius = m => SMALL + LARGE * Math.sqrt(clamp(m, 0, 1.6));
  function throwOne(x = .25 + random() * .5) {
    const b = { x, y: 2.30 + random() * .15, vx: (random() - .5) * .5, vy: -.2, m: g.mode === 'hell' ? .62 : 1.1, r: 0, h: 1.05, vh: 0, held: false, rot: [1, 0, 0, 0, 1, 0, 0, 0, 1], slow: 0, seen: {}, age: 0, wet: 0, id: ++g.thrown };
    b.r = radius(b.m); g.balls.push(b); say('fall', { x: b.x, y: b.y }); return b;
  }
  g.throwOne = throwOne;
  function roll(b, dx, dy) { // turns it the way it rolls
    const d = hypot(dx, dy); if (d < 1e-7) return; const a = d / b.r, c = cos(a), s = sin(a), ux = -dy / d, uy = dx / d, t = 1 - c, m = b.rot; // axis lies in the board
    const R = [t * ux * ux + c, t * ux * uy, s * uy, t * ux * uy, t * uy * uy + c, -s * ux, -s * uy, s * ux, c];
    b.rot = [0, 1, 2].flatMap(i => [0, 1, 2].map(j => R[i * 3] * m[j] + R[i * 3 + 1] * m[3 + j] + R[i * 3 + 2] * m[6 + j]));
  }
  function nudge(who, x, y, force) { const f = feel[who]; if (!f) return; f.vl += clamp((f.y > y ? 1 : -1) * force * 2.2, -5, 5); f.vr += clamp((f.x > x ? 1 : -1) * force * 1.8, -5, 5); f.snow = min(1, f.snow + .14 * force); }
  // Bounces it off a point px, py that moves with sx, sy.
  function bounce(b, px, py, reach, o, sx = 0, sy = 0, give) {
    let nx = b.x - px, ny = b.y - py, d = hypot(nx, ny); if (d >= b.r + reach || d < 1e-9) return false; nx /= d; ny /= d; b.x = px + nx * (b.r + reach); b.y = py + ny * (b.r + reach);
    const vx = b.vx - sx, vy = b.vy - sy, vn = vx * nx + vy * ny; if (vn >= 0) return false; const e = -vn < .25 ? .05 : give ?? o.bounce;
    b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; const tx = -ny, ty = nx, vt = (vx * tx + vy * ty) * .015; b.vx -= vt * tx; b.vy -= vt * ty;
    const hard = -vn; if (o.kick && hard > .10 && !(o.target && o.target.down)) { b.vx += nx * o.kick; b.vy += ny * o.kick; }
    if (hard > .12) hit(b, o, px + nx * reach, py + ny * reach, hard); return true;
  }
  function hit(b, o, x, y, hard) {
    if (g.clock - (b.seen[o.who || 'wall'] ?? -9) < .05) return; b.seen[o.who || 'wall'] = g.clock; const temper = o.kick > .6;
    say('hit', { who: o.who || (o.knife ? 'knife' : 'wall'), x, y, hard, kick: temper, h: b.h }); if (o.who) nudge(o.who, b.x, b.y, min(1.6, hard * .5 + (temper ? .7 : 0)));
    if (o.who) splash(x, y, temper ? .085 : .055, temper ? .75 : .4); if (temper) { g.score += 150; g.shake = max(g.shake, .22); b.m -= .010; }
    if (o.target && !o.target.down) { o.target.down = 1e-3; g.score += 500; say('target', { who: o.who, n: targets.filter(t => t.down).length, x, y }); if (targets.every(t => t.down)) { next = min(next, .9); lost = max(lost, 0); g.more = 1; g.score += 5000; say('all', {}); } }
  }
  function step(b, dt) {
    const a = steep(b.y); b.vy -= (PULL * cos(a) + CLIFF * sin(a)) * dt; const drag = 1 - dt * (ice[cell(b.x, b.y)] ? .02 : .10 + .10 * hypot(b.vx, b.vy)); b.vx *= drag; b.vy *= drag;
    const v = hypot(b.vx, b.vy); if (v > FASTEST) { b.vx *= FASTEST / v; b.vy *= FASTEST / v; }
    b.x += b.vx * dt; b.y += b.vy * dt; if (b.x < -.1 || b.x > 1.1 || !(b.y < 3)) { b.x = .5; b.y = 1.9; b.vx = b.vy = 0; }
    for (const w of walls) {
      if (w.target && w.target.down) continue; const ex = w.bx - w.ax, ey = w.by - w.ay, reach = b.r + w.r; if (b.x < min(w.ax, w.bx) - reach || b.x > max(w.ax, w.bx) + reach || b.y < min(w.ay, w.by) - reach || b.y > max(w.ay, w.by) + reach) continue;
      const t = clamp(((b.x - w.ax) * ex + (b.y - w.ay) * ey) / (ex * ex + ey * ey), 0, 1); bounce(b, w.ax + ex * t, w.ay + ey * t, w.r, w);
    }
    for (const p of posts) if (abs(b.x - p.x) < p.r + b.r && abs(b.y - p.y) < p.r + b.r) bounce(b, p.x, p.y, p.r, p);
    for (const k of g.knives) {
      if (b.y > k.y + .2 || b.y < k.y - .2) continue; const dx = cos(k.a) * k.side, dy = sin(k.a), t = clamp(((b.x - k.x) * dx + (b.y - k.y) * dy) / KNIVES.len, 0, 1), px = k.x + dx * t * KNIVES.len, py = k.y + dy * t * KNIVES.len, w = k.w * k.side;
      if (bounce(b, px, py, mix(...KNIVES.wide, t), { knife: true }, -w * (py - k.y), w * (px - k.x), abs(k.w) > 1 ? .22 : .30) && abs(k.w) > 1) b.shot = g.clock;
    }
  }
  function balance() { for (let i = 0; i < g.balls.length; i++) for (let j = i + 1; j < g.balls.length; j++) { const a = g.balls[i], b = g.balls[j]; if (a.held || b.held || a.h > .1 || b.h > .1) continue; let dx = b.x - a.x, dy = b.y - a.y, d = hypot(dx, dy), r = a.r + b.r; if (d >= r || d < 1e-9) continue; dx /= d; dy /= d; const p = (r - d) / 2; a.x -= dx * p; a.y -= dy * p; b.x += dx * p; b.y += dy * p; const v = (b.vx - a.vx) * dx + (b.vy - a.vy) * dy; if (v < 0) { a.vx += v * .85 * dx; a.vy += v * .85 * dy; b.vx -= v * .85 * dx; b.vy -= v * .85 * dy; if (v < -.2) say('hit', { who: 'ball', x: a.x, y: a.y, hard: -v }); } } }

  // What it does on its way: snow left behind, fires, the harp, the key, holes and people.
  function meet(b, dt) {
    const v = hypot(b.vx, b.vy), n = cell(b.x, b.y), H = g.heat[n]; b.age += dt;
    b.m += dt * (ice[n] ? .22 : g.mode !== 'hell' ? .05 : g.snow[n] > .5 ? .004 - H * .10 : -.013 - H * .17); b.m = min(b.m, g.mode === 'hell' ? 1 : 1.6); b.wet = mix(b.wet, clamp(H * 1.4 - .1, 0, 1), min(1, dt * 3));
    b.r += (radius(b.m) - b.r) * min(1, dt * 5);
    const R = b.r * 1.05, i0 = Math.floor((b.x - R) * GX), j0 = Math.floor((b.y - R) / CELL); for (let j = j0; j <= j0 + 6; j++) for (let i = i0; i <= i0 + 6; i++) if (i >= 0 && i < GX && j >= 0 && j < GY && hypot((i + .5) / GX - b.x, (j + .5) * CELL - b.y) < R) { const c = j * GX + i; g.snow[c] = g.mode === 'frozen' ? max(ice[c] ? .10 : .80, g.snow[c] - dt * 6) : min(1.15, g.snow[c] + dt * (3 + 7 * v)); }
    for (const f of g.fires) { const near = hypot(f.x - b.x, f.y - b.y) < f.size * .60 + .050; if (near && f.life > 0) { if (!f.near) { say('hiss', { x: b.x, y: b.y, f }); chill(f, .42, b); b.m -= .035; } chill(f, dt * 1.1, b); } f.near = near; }
    const S = STRINGS; if (b.x > S.x0 && b.x < S.x1 && b.y > S.y0 && b.y < S.y1) { const k = Math.floor((b.y - S.y0) / (S.y1 - S.y0) * 15); if (k !== b.string) { if (b.string !== undefined) { say('string', { k, x: b.x, y: b.y, hard: v }); feel.strings.vr += .12; feel.song.vr += .4; g.score += 10; } b.string = k; } } else b.string = undefined;
    if (hypot(b.x - KEY.x, b.y - KEY.y) < KEY.r + b.r && v > .15) { if (!b.keyed) { g.key.w += sign(b.vy || 1) * (6 + v * 9); say('key', { x: KEY.x, y: KEY.y, hard: v }); b.keyed = true; } } else b.keyed = false;
    if (hypot(b.x - .525, b.y - 1.83) < .10 && !b.under) { b.under = true; g.bag.w = min(7, g.bag.w + 2.2); feel.treeman.vr += .5; say('bag', { x: .56, y: 2.1 }); g.score += 100; } else if (hypot(b.x - .525, b.y - 1.83) > .14) b.under = false;
    if (g.prince.t < 0 && g.clock > g.prince.rest && hypot(b.x - MOUTH.x, b.y - MOUTH.y) < MOUTH.r && v < 3) { g.prince.t = 0; g.prince.ball = b; b.held = true; b.vx = b.vy = 0; say('caught', { x: b.x, y: b.y }); g.score += 1000; return; }
    if (g.hole.t < 0 && g.clock > g.hole.rest && g.mode === 'hell' && hypot(b.x - HOLE.x, b.y - HOLE.y) < HOLE.r && v < 2.6) { g.hole.t = 0; g.hole.ball = b; b.held = true; say('plop', { x: HOLE.x, y: HOLE.y }); g.score += 1000; return; }
    for (const w of g.walkers) if (w.t < 0 && hypot(w.px - b.x, w.py - b.y) < b.r + .026 && v > .2) { w.t = 0; w.hx = w.px; w.hy = w.py; const f = .5 + random() * .5; w.vx = b.vx * f + (random() - .5) * .6; w.vy = b.vy * f + (random() - .5) * .3; w.vh = .8 + .35 * v; w.h = 0; w.spin = (random() < .5 ? -1 : 1) * (4 + 5 * random()); w.snow = 1; b.vx *= .93; b.vy *= .93; b.vx += (random() - .5) * .12; g.score += 250; say('oof', { x: w.px, y: w.py, n: w.n, hard: v }); splash(w.px, w.py, .06, .6); }
    for (const l of g.loose) if (hypot(l.x - b.x, l.y - b.y) < b.r + .03 && v > .1 && l.t < 8.7) { l.vx = b.vx * .7; l.vy = b.vy * .7 + .1; l.w = (random() - .5) * 26; l.t = 9; if (l.c.n === 'mug') { say('mug', { x: l.x, y: l.y }); } else say('card', { x: l.x, y: l.y }); }
    // in the same place for too long: something gives it a push
    if (hypot(b.x - (b.ax ?? 9), b.y - (b.ay ?? 9)) > .07 || b.y < .5) { b.ax = b.x; b.ay = b.y; b.slow = 0; } else if ((b.slow += dt) > 2.2) { b.vx = (.5 - b.x) * 1.5 + (random() - .5) * 1.6; b.vy = 1.1; b.slow = 0; b.ax = 9; say('hit', { who: 'wall', x: b.x, y: b.y, hard: .5 }); }
  }
  function gone(b, how) { g.balls.splice(g.balls.indexOf(b), 1); say(how, { x: b.x, y: b.y, m: b.m }); if (!g.balls.length) next = min(next, how === 'melt' ? 1.5 : 1.0); }

  // ---- Those who hold it for a while ----
  function hold(dt) {
    const p = g.prince, o = g.hole; p.cold = max(0, p.cold - dt * (p.t >= 0 ? 0 : .22));
    if (p.t >= 0) {
      const b = p.ball, was = p.t; p.t += dt; const s = clamp(p.t / .55, 0, 1); b.x = mix(MOUTH.x, .735, s); b.y = mix(MOUTH.y, 1.105, s); b.h = .305 * s + .20 * sin(PI * s); b.lift = s; if (s >= 1) b.gone = true;
      if (was < .55 && p.t >= .55) { say('gulp', { x: .73, y: 1.2 }); feel.chair.vl += 1.4; }
      if (was < 1.15 && p.t >= 1.15) { say('brain', { x: .8, y: 1.0 }); g.score += 5000; for (let i = 0; i < 9; i++) { const a = i * .7; splash(.80 + cos(a) * .08, .98 + sin(a) * .09, .07, .7); } g.shake = max(g.shake, .5); }
      if (p.t > 1.1) p.cold = min(1, p.cold + dt * 3); if (p.t > 1.15 && p.t < 2.9) { feel.chair.vr += (random() - .5) * 46 * dt * 3; feel.chair.vl += (random() - .5) * 40 * dt; }
      if (p.t >= 3) { p.t = -1; p.rest = g.clock + 5; p.ball = null; b.held = b.gone = false; b.lift = 0; b.x = MOUTH.x; b.y = MOUTH.y - .075; b.h = .05; b.vh = 0; b.vx = -.55 - .3 * random(); b.vy = -.35; b.m = max(b.m, .75); say('drop', { x: b.x, y: b.y }); }
    }
    if (o.t >= 0) {
      const b = o.ball; o.t += dt; b.x = mix(b.x, HOLE.x, min(1, dt * 12)); b.y = mix(b.y, HOLE.y, min(1, dt * 12)); b.h = -o.t * .22; b.m = max(b.m, .3); if (b.h < -.05) b.gone = true;
      if (o.t > 1.1) { o.t = -1; o.rest = g.clock + 3; o.ball = null; b.held = b.gone = false; b.h = 0; b.vh = 1.1; b.m = 1; b.vx = (random() - .62) * 1.5; b.vy = 1.0 + random() * .9; say('splash', { x: HOLE.x, y: HOLE.y }); splash(HOLE.x, HOLE.y, .09, .8); }
    }
  }

  // ---- When nobody plays, it plays itself ----
  function play() {
    g.knives.forEach((k, i) => {
      if (k.wait > 0) { k.wait -= STEP * 16; g.hold[i] = k.wait > .10; return; } g.hold[i] = false;
      for (const b of g.balls) {
        if (b.held || b.h > .02 || b.y > .62) continue; const dx = cos(KNIVES.rest) * k.side, dy = sin(KNIVES.rest), rx = b.x - k.x, ry = b.y - k.y, t = (rx * dx + ry * dy) / KNIVES.len, up = (ry * dx * k.side - rx * dy * k.side) - b.r - .013;
        if (t > k.aim && t < 1.12 && up < .012 + max(0, -b.vy) * .040 && up > -.02 && b.vy < .5) { k.wait = .26; k.aim = .42 + .5 * random(); break; }
      }
    });
  }

  function springs(dt) {
    for (const k in feel) { const f = feel[k]; f.vl += (-190 * f.l - 9 * f.vl) * dt; f.vr += (-150 * f.r - 7 * f.vr) * dt; f.l = clamp(f.l + f.vl * dt, -.5, .5); f.r = clamp(f.r + f.vr * dt, -.35, .35); const H = g.heatAt(f.x, f.y); f.snow = clamp(f.snow + dt * (g.snowAt(f.x, max(.02, f.y - .02)) > .5 ? .5 : -.012 - H * .10), 0, 1); }
    g.key.w *= exp(-dt * .9); if (abs(g.key.w) < 2.5) g.key.w += -sin(g.key.a * 2) * dt * 14 - g.key.w * dt * 2; g.key.a += g.key.w * dt; g.bag.w += (.35 - g.bag.w) * dt * .5; g.bag.turn += g.bag.w * dt * .16; g.bag.fill += (1 + .10 * min(3, g.bag.w) - g.bag.fill) * dt * 5;
    g.crankSpeed += (.5 - g.crankSpeed) * dt * .4; g.crank += g.crankSpeed * dt; g.shake = max(0, g.shake - dt * 2.4);
    for (const t of targets) if (t.down) { t.down += dt; if (targets.every(q => q.down) ? t.down > 2.5 : t.down > 24) t.down = 0; }
    if (targets.some(t => !t.down) && targets.some(t => t.down > 2.5 && t.down < 3.2 && g.more === 0)) for (const t of targets) t.down = 0;
    for (const w of g.walkers) {
      const s = g.clock * w.w * (w.t >= 0 ? 0 : 1) + w.late, hurry = g.mode === 'frozen' ? 1.5 : 1;
      if (w.t < 0) { w.phase = (w.phase ?? w.late) + dt * w.w * hurry * (1 + .5 * sin(g.clock * .7 + w.late)); const a = w.phase, x = w.x + w.ax * sin(a), y = w.y + w.ay * sin(a * 2 + .8) * .8 + w.ay * .3 * cos(a), dx = x - w.px, far = hypot(dx, y - w.py), q = min(1, dt * (far > .03 ? 2.2 : 8)); if (abs(dx) > 1e-5) w.face = mix(w.face, sign(dx), min(1, dt * 6)); w.px += dx * q; w.py += (y - w.py) * q; w.a = 0; w.h = w.ice ? 0 : .006 * abs(sin(g.clock * 7 + w.late)); w.snow = max(0, w.snow - dt * .04 * (1 + 4 * g.heatAt(w.px, w.py))); if (g.snowAt(w.px, w.py) > .7 && w.t < 0) w.snow = min(1, w.snow + dt * .1); }
      else { w.t += dt; w.vh -= 5 * dt; w.h += w.vh * dt; if (w.h < 0) { w.h = 0; w.vh *= -.35; w.vx *= .5; w.vy *= .5; w.spin *= .3; } w.px = clamp(w.px + w.vx * dt, .05, .95); w.py = clamp(w.py + w.vy * dt, .45, 2.2); w.vx *= 1 - dt; w.vy *= 1 - dt; w.a = (w.a || 0) + w.spin * dt; if (w.t > 1.7) { w.a = mix(w.a, Math.round(w.a / (2 * PI)) * 2 * PI, min(1, dt * 9)); } if (w.t > 2.4) { w.t = -1; w.a = 0; } }
    }
    for (const l of g.loose) { l.t -= dt; l.x = clamp(l.x + l.vx * dt, .22, .78); l.y = clamp(l.y + l.vy * dt, .55, 2); l.a += l.w * dt; const q = exp(-dt * 2.6); l.vx *= q; l.vy *= q; l.w *= q; if (l.t < 0) { const s = min(1, dt * .8); l.x += (l.c.x - l.x) * s; l.y += (l.c.y - l.y) * s; l.a += (Math.round(l.a / (2 * PI)) * 2 * PI - l.a) * s; } }
  }

  g.update = function (dt) {
    dt = min(dt, .05); g.clock += dt; g.since += dt; g.idle += dt; if (g.auto) play();
    beat += dt; while (beat >= STEP) {
      beat -= STEP;
      for (let i = 0; i < 2; i++) { const k = g.knives[i], up = g.hold[i], to = up ? KNIVES.up : KNIVES.rest, was = k.a; k.a = up ? min(to, k.a + 23 * STEP) : max(to, k.a - 13 * STEP); k.w = (k.a - was) / STEP; if (up && was === KNIVES.rest) say('knife', { side: k.side, x: k.x, y: k.y }); }
      for (const b of g.balls) if (!b.held) { if (b.h > .10) { b.vh -= 4 * STEP; b.h += b.vh * STEP; b.x += b.vx * STEP; b.y += b.vy * STEP * .4; } else { if (b.h > 0 || b.vh > 0) { b.vh -= 4 * STEP; b.h += b.vh * STEP; if (b.h <= 0) { if (b.vh < -.5) { say('land', { x: b.x, y: b.y, hard: -b.vh }); splash(b.x, b.y, .09, .9); g.shake = max(g.shake, -b.vh * .14); } b.h = 0; b.vh = b.vh < -.6 ? -b.vh * .22 : 0; } } step(b, STEP); } }
    }
    balance();
    for (const b of [...g.balls]) { if (b.held) continue; roll(b, b.x - (b.lx ?? b.x), b.y - (b.ly ?? b.y)); b.lx = b.x; b.ly = b.y; if (b.h < .06) meet(b, dt); if (!g.balls.includes(b) || b.held) continue;
      if (b.y < .235 && g.mode !== 'hell' && g.mode !== 'thaw') { b.vy = 3.0 + random() * .5; b.vx = (.5 - b.x) * 1.4 + (random() - .5) * .8; b.y = .24; b.seen.up = g.clock; say('drift', { x: b.x, y: b.y }); splash(b.x, .25, .12, 1); }
      else if (b.y < .10) gone(b, 'drain'); else if (b.m <= 0) gone(b, 'melt'); }
    hold(dt); springs(dt); stir += dt; if (stir > .066) { weather(stir); stir = 0; }
    // the next one
    next -= dt; if (next <= 0 && (!g.balls.length || g.more)) { if (g.more) { g.more = 0; for (const t of targets) t.down = 0; } if (g.balls.length < 8) throwOne(); next = 1e9; } if (!g.balls.length && next > 5) next = 1;
    // Fires recover, but the more of them are out, the harder the cold is on the rest.
    const cold = g.fires.filter(f => f.life <= 0).length; for (const f of g.fires) if (f.life > 0) { if (g.mode === 'hell' && cold > 2) chill(f, dt * (cold - 2) * .0040); else f.life = min(1, f.life + dt * .006); } else f.dark += dt;
    g.frost += ((g.mode === 'freezing' || g.mode === 'frozen' ? 1 : 0) - g.frost) * min(1, dt * (g.mode === 'thaw' ? .5 : .8));
    if (g.mode === 'freezing' && g.since > 7) { g.mode = 'frozen'; g.since = 0; while (g.balls.length < 5) throwOne(.15 + random() * .7); }
    if (g.mode === 'frozen' && g.since > FROZEN) { g.mode = 'thaw'; g.since = 0; say('thaw'); g.fires.forEach(f => { f.life = .05; f.dark = 0; }); }
    if (g.mode === 'thaw') { for (const f of g.fires) f.life = min(1, f.life + dt * .16); if (g.since > 6) { g.mode = 'hell'; g.since = 0; } }
  };
  warm(); return g;
}
