// What happens, and where to stand while it does.
import { TAU, PI, min, max, abs, floor, round, sin, cos, exp, hypot, clamp, mix, mod, ramp, ease, lerp, add, camera } from './gl.js';
import { P } from './shaders.js';
import { PACK } from './crowd.js';
import { NAMES } from './body.js';
import { LINE, TEE } from './shirt.js';

export const BAR = 8 / 3; // seconds: four beats of ninety, eight footsteps
const ACTS = [['label', 2], ['shirt', 4.5], ['drip', 1], ['birth', 3], ['alone', 4], ['few', 4], ['pack', 4], ['above', 4], ['among', 5], ['giants', 9], ['dive', 3], ['last', 2], ['wring', 3], ['line', 7]];
const STRIDE = NAMES.indexOf('stride'), PRANCE = NAMES.indexOf('prance'), wild = Math.random;
const OUT = 90; // metres of land to one unit of the pattern at the end

export function story({ land, paint, crowd, spray, shirt, render }) {
  const S = {
    t: 0, act: 'label', at: 0, u: 0, shirt: true, land: true, label: true, runners: false, others: [], giants: [], shadeAt: [0, 0, 0], shadeR: 30, far: 190, sun: [1.3, 1.16, .95], skyCol: [.41, .48, .65], hor: [1.0, .955, .90], zen: [.50, .70, .97], fog: 1 / 210, heaven: [0, 0, 0, 0], skyTie: [1.1, 11, 34, 1.7], skyTie2: [0, 0, 4.4, 0],
    melt: [0, OUT, 0, 0], tie: [2.7, 5, 44, 1.6], tie2: [0, 0, 2.1, 0], focus: 10, blur: 0, glow: 1.15, gain: 1, white: 1, held: 0, crowd, land_: land, paint, spray, beat: 0, runs: 0, busy: 0, storm: 0, level: 0, pointer: null, said: '', events: [], wet: 0,
  };
  Object.assign(S, { land: true, paint, crowd }); let cam = null, shot = null, before = null, blend = 1, blendFor = 1, act = 0, hero = [0, 0, 0], drop = null, big = [], owed = 0, gust = 0, pace = 0, anchor = [0, 0, 0], shake = 0, dragged = 0;
  const rack = () => { const o = []; let k = 0; for (const r of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, 6, 7, 8]) for (let c = -5; c <= 5; c++) if ((r || c) && o.length < 143) { const h = Math.abs(sin(r * 12.9 + c * 78.2) * 43758) % 1; o.push([c * 48 + (r & 1 ? 24 : 0) , 0, -r * 46, (h < .5 ? 1 : -1) * (1 + (k++ * 5 + c * c) % 8 + .1 + h * .8)]); } return o; };
  const RACK = rack();

  /* where to stand. Each gives [eye, looking at, angle, focus] for the time it has been going (t) and the share of its act (u) */
  const H = () => crowd.count ? [crowd.x[0], hero[1], crowd.z[0]] : [0, 2, 0], A = () => anchor;
  const RIGS = {
    label: (t) => { const L = shirt.labelAt(); return [[L[0] + 3.4 - t * .7, L[1] - 1.2 + t * .15, 22.5 + t * .2], [L[0] + .7 - t * .1, L[1] + .75, 1], .50]; },
    shirt: (t, u) => [[-9 + 13 * u, 24 + 5 * u, 58 - 8 * u], [0, 28 - 1.5 * u, 0], .80],
    drip: () => { const d = drop ? drop.p : shirt.hem(.06); return [[d[0] + 3, d[1] + 1.2, d[2] + 13], [d[0], d[1] - .4, d[2]], .62]; },
    birth: (t, u) => { const h = H(), a = S.side + .25 - u * .35, r = 6.4 - u * 1.4; return [[h[0] + sin(a) * r, h[1] + 1.1, h[2] + cos(a) * r], [h[0], h[1] + .86, h[2]], .60]; },
    alone: (t, u) => { const h = H(); return [[h[0] + 3.4 - 5 * u, h[1] + 1.5 + u, h[2] + 7.5 + 2 * u], [h[0] - .5, h[1] + 2.1 + 3.2 * u, h[2] - 6], .84]; },
    few: (t, u) => { const h = A(); return [[h[0] + 9 - 3 * u, h[1] + 2.4 + u, h[2] - 5 + 12 * u], [h[0] - 1, h[1] + 1.1, h[2] - 3 * u], .72]; },
    pack: (t, u) => { const h = A(), a = 1.1 - 2.6 * u; return [[h[0] + 12 * sin(a + .4), h[1] + 3.4 + 2 * u, h[2] + 12 * cos(a + .4)], [h[0], h[1] + 1.2, h[2]], .84]; },
    above: (t, u) => { const h = A(), a = -1.5 - 2.4 * u; return [[h[0] + 26 * sin(a), h[1] + 13 + 19 * sin(u * PI * .7), h[2] + 26 * cos(a)], [h[0], h[1] - 1, h[2]], .88]; },
    among: (t, u) => { const h = A(); return [[h[0] + 2.5 * sin(t * .3), h[1] + 1.5 + .6 * u, h[2] + 9 - 3 * u], [h[0] + 1.2 * sin(t * .21 + 1), h[1] + 1.9, h[2] - 10], 1.02]; },
    giants: (t, u) => { const h = A(), k = ramp(.42, .72, u); return [[h[0] + mix(-5, 30, k), h[1] + mix(2.6, 34, k) + 3 * u, h[2] + mix(19, 34, k)], [h[0] + mix(0, -10, k), h[1] + mix(22, 17, k), h[2] - mix(48, 44, k)], mix(1.12, 1.02, k)]; },
    dive: (t, u) => { const h = A(); return [[h[0] + 11 - 9 * u, h[1] + 13 - 6 * u, h[2] + 20 - 8 * u], [h[0], h[1] + .4, h[2] - 2], .80]; },
    last: (t, u) => { const h = H(), a = S.side; return [[h[0] + sin(a) * (6.5 + u), h[1] + 1.7 + u * .4, h[2] + cos(a) * (6.5 + u)], [h[0], h[1] + .95, h[2]], .66]; },
    wring: (t, u) => { const h = H(), a = S.side, k = ramp(.12, .5, u), r = 7.5 * (1 - k) ** 2; return [[h[0] + sin(a) * r, mix(h[1] + 2.1, 49, k), h[2] + .02 + cos(a) * r], [h[0], mix(h[1] + .7, 1.5, k), h[2]], .66]; },
    line: (t, u) => { const k = ramp(0, .72, u), m = LINE + .02 * TEE - .324 * TEE, d = mix(0, 1, ramp(0, .16, u)); return [[24 * ramp(.10, .32, k) + 20 * k * k, m + 72 * k ** 2.2 + 3 * d, 11.05 + 14 * d + 215 * k], [mix(0, 8, k), m - 36 * k * k + .5 * d, -60 * k], mix(.66, .84, d)]; },
  };
  /** The bearing with the least cloth in the way of a view of the first runner. */
  const clear = () => { let best = 0, cost = 1e9; const h = H(); for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; let c = .8 * (1 - cos(a - .4)); for (let r = 1; r < 8; r += .8) c += max(0, land.at(h[0] + sin(a) * r, h[2] + cos(a) * r) + .4 - h[1] - r * .2); if (c < cost) { cost = c; best = a; } } return best; };
  const BLEND = { shirt: 4.6, drip: 2.2, birth: 2.4, alone: 3.4, few: 4, pack: 3.6, above: 3.6, among: 3.6, giants: 3.4, dive: 2.6, last: 2.2, wring: .8, line: 0 };

  const SAY = { shirt: 'soak', birth: 'alone', alone: 'chase', few: 'shrink', above: 'alike', giants: 'stretch', dive: 'tumble', wring: 'wring', line: 'line' };
  const enter = n => {
    act = n; S.act = ACTS[n][0]; S.at = 0; const f = RIGS[S.act]; before = shot ? { rig: shot.rig, t: shot.t, u: 1 } : null; shot = { rig: f, t: 0 }; blendFor = BLEND[S.act] ?? 3; blend = before && blendFor ? 0 : 1; S.said = SAY[S.act] || '';
    const go = {
      shirt() { shirt.rain = 0; }, drip() { const p = shirt.hem(.06); drop = { p, v: 0, K: PACK[0] }; S.events.push(['whistle']); },
      birth() { S.runners = true; crowd.waits = true; crowd.clear(); crowd.lonely = false; crowd.home = [drop.p[0], drop.p[2]]; crowd.heading = 0; const i = crowd.rise(drop.p[0], drop.p[2], 0, 1, 0, 1.1); crowd.yaw[i] = .35; hero[1] = crowd.y[i]; S.side = clear(); drop.done = true; },
      alone() { crowd.waits = false; crowd.state[0] = 0; crowd.sink[0] = 0; crowd.speed[0] = .5; crowd.pace = 5.4; crowd.vy[0] = 3; },
      giants() { big = [[-24, -165, 26, STRIDE, 0], [20, -205, 30, PRANCE, .5], [-62, -235, 34, STRIDE, .5], [58, -262, 28, STRIDE, 0], [2, -300, 38, PRANCE, .5]].map(([x, z, s, way, off], i) => ({ x, z, s, way, off, i, foot: -1, K: 10 + i * 1.37 })); },
      dive() { crowd.want = 0; crowd.ending = true; let best = -9; for (let k = 0; k < 300; k++) { const a = wild() * TAU, r = 6 + 8 * wild(), x = crowd.x[0] + sin(a) * r, z = crowd.z[0] + cos(a) * r, h = land.at(x, z), v = land.light(x, z) * 3 + land.light(x + .8, z + 1) + land.light(x - .8, z + 1) - hypot(land.gx, land.gz) * 1.2 + .12 * h - .06 * r; if (v > best) { best = v; S.stage = [x, z]; } } },
      last() { S.side = clear(); crowd.soak(); crowd.sink[0] = 0; if (crowd.state[0] !== 4) { crowd.state[0] = 4; crowd.clock[0] = 0; } },
      wring() { const X = P * round(crowd.x[0] / P), Z = P * round(crowd.z[0] / P); move(-X, -Z); S.tie2[0] = crowd.x[0]; S.tie2[1] = crowd.z[0]; S.melt = [0, OUT, crowd.x[0], crowd.z[0]]; crowd.soak(0); S.events.push(['whistle']); },
      line() { render.hold(); S.held = 1; const own = [S.tie.slice(), S.tie2.slice()]; shirt.dye(...own, null, paint.dye.now); shirt.hang(S.runs % 8, paint.dye.now, own); S.runs++; crowd.clear(); crowd.ending = false; S.runners = false; S.shirt = true; S.label = false; S.others = RACK; S.land = false; S.melt[0] = 0; S.heaven[1] = 0; paint.clean(); shirt.rain = 0; shirt.soak = 0; big = []; S.giants = []; S.clean = true; hero = [0, 2, 0]; anchor = [0, 2, 0]; },
    }[S.act]; go?.();
  };
  const move = (x, z) => { for (let i = 0; i < crowd.count; i++) { crowd.x[i] += x; crowd.z[i] += z; } crowd.home[0] += x; crowd.home[1] += z; crowd.focus[0] += x; crowd.focus[1] += z; anchor[0] += x; anchor[2] += z; for (let i = 0; i < spray.n; i++) { spray.D[i * 12] += x; spray.D[i * 12 + 2] += z; } if (cam) { cam.eye = [cam.eye[0] + x, cam.eye[1], cam.eye[2] + z]; } };
  const is = (...n) => n.includes(S.act), after = n => act >= ACTS.findIndex(a => a[0] === n);
  spray.landed = (x, z, r, K) => { paint.push(x, z, 3 * r + 1, 0, 0, 9); const h = max(0, PACK.findIndex(p => abs(p[0] - K[0]) + abs(p[1] - K[1]) + abs(p[2] - K[2]) < .01)); if (r > .2 && crowd.alive < crowd.want) crowd.rise(x, z, h, .6, 0, .3); if (cam) S.events.push(['drop', h, clamp((x - cam.eye[0]) / 14, -1, 1), min(1, .35 + r) * clamp(1.4 - hypot(x - cam.eye[0], z - cam.eye[2]) / 80)]); };

  S.jump = name => { const n = ACTS.findIndex(a => a[0] === name); if (n < 0) return; for (let i = 1; i <= n; i++) { enter(i); if (i < n) for (let k = 0; k < 40; k++) world(1 / 30, false); } shot && (before = null, blend = 1); S.white = 0; };
  /** One tick of everything that is not a picture. */
  const world = (dt, drawn = true) => {
    S.t += dt; S.at += dt; S.beat += dt * 3; crowd.beat = S.beat; const [name, bars] = ACTS[act], long = bars * BAR; S.u = clamp(S.at / long); const u = S.u;
    // the more you play, the longer they run
    if (S.at >= long && S.beat % 4 < .5 && !(S.busy > 0 && (is('above') && S.storm < 25 || is('among') && S.storm < 85))) { S.level = 0; enter(act + 1 < ACTS.length ? act + 1 : 1); return; } S.busy = max(0, S.busy - dt); if (is('among', 'above') && S.at > long) S.storm += dt; else if (is('label')) S.storm = 0;
    // rain on the shirt
    const wet = is('shirt') ? ramp(.30, .62, u) : after('drip') && !is('line') ? 1 : 0; shirt.rain = wet; shirt.soak = is('shirt') ? ramp(.30, 1.35, u) : after('drip') && !is('line') ? min(1, shirt.soak + dt * .012) : shirt.soak * (is('line') ? 0 : 1); shirt.wind = is('line') ? 1.15 : 1 - .45 * wet; shirt.pace = is('shirt') ? 1 : is('few') ? .5 : .22; S.wet = wet;
    if (S.shirt && drawn) { shirt.step(dt, S.t); shirt.rinse(dt, S.t); }
    if (S.shirt && after('shirt') && !is('line') && wet > .25 && shirt.soak < .995) { owed += dt * (is('shirt') ? 3 + 14 * wet : is('drip', 'birth') ? 9 : 6); while (owed > 1) { owed--; const h = wild() < .8 ? shirt.hem((wild() - .5) * .5) : shirt.hem((wild() < .5 ? -1 : 1) * .39), c = PACK[floor(wild() * 8)]; if (h[1] > 20) continue; spray.add(h[0], h[1] - .3, h[2], (wild() - .5) * .6, -wild() * 2, (wild() - .5) * .6, .16 + .3 * wild() ** 2, c, 1); } }
    if (drop && !drop.done) { if (S.at > .5 || !is('drip')) { drop.v += 7 * dt; drop.p[1] -= drop.v * dt; } else { const h = shirt.hem(.06); drop.p = [h[0], h[1] - .2 - S.at, h[2]]; } const g = land.at(drop.p[0], drop.p[2]); if (drop.p[1] < g) { drop.p[1] = g; if (!drop.hit) { drop.hit = true; paint.splat(drop.p[0], drop.p[2], 2.6, 0, drop.K, 1); paint.push(drop.p[0], drop.p[2], 3, 0, 0, 10); for (let i = 0; i < 40; i++) { const a = wild() * TAU, v = 2 + 4 * wild(); spray.add(drop.p[0], g + .2, drop.p[2], sin(a) * v, 2 + 5 * wild(), cos(a) * v, .04 + .13 * wild() ** 2, drop.K); } S.events.push(['plop']); } } }

    // the runners
    const want = { few: 4 + 96 * u ** 1.3, pack: mix(100, .5 * crowd.most, u ** 1.5), above: mix(.5, .85, u) * crowd.most, among: crowd.most, giants: crowd.most }[name] ?? (is('alone') ? 1 + 2.4 * u : 0); crowd.want = min(crowd.most, want);
    if (S.runners) {
      crowd.wander = is('few') ? .5 : 1; crowd.order = is('few') ? 0 : is('pack') ? u * .5 : 1; crowd.eye = cam && cam.eye[1] < anchor[1] + 7 ? cam.eye : null; crowd.heading = .5 * sin(S.t * .11) + .25 * sin(S.t * .27 + 2); crowd.lead = crowd.count && !is('birth', 'last', 'wring') ? [sin(crowd.heading * .8), cos(crowd.heading * .8)] : null; if (is('dive')) { const a = S.stage[0] - crowd.x[0], b = S.stage[1] - crowd.z[0], d = hypot(a, b); if (d < .5 && crowd.state[0] === 0) { crowd.state[0] = 4; crowd.clock[0] = 0; } crowd.lead = [a / d, b / d]; } if (after('few')) crowd.pace = ease(crowd.pace, is('dive') ? clamp(hypot(S.stage[0] - crowd.x[0], S.stage[1] - crowd.z[0]) * .8, 1.2, 4.5) : is('few', 'pack') ? 4.5 : 5.2, 1.5, dt);
      crowd.pointer = S.pointer && S.pull > .2 ? S.pointer : null; if (is('dive') && S.at > 1.2 && !crowd.gone) { crowd.gone = true; crowd.soak(); } if (!is('dive')) crowd.gone = false;
      crowd.step(dt); if (crowd.noise > 0) { if (wild() < min(1, crowd.noise)) S.events.push(['splash', is('dive') ? .5 : .28, wild() * 1.6 - .8]); crowd.noise = max(0, min(crowd.noise, 6) - 1); } hero = [crowd.x[0], hero[1] + (crowd.y[0] - hero[1]) * (1 - exp(-4 * dt)), crowd.z[0]]; crowd.home = [hero[0], hero[2]]; crowd.focus = crowd.home; anchor = [ease(anchor[0], hero[0], 2.2, dt), ease(anchor[1], hero[1], 1.6, dt), ease(anchor[2], hero[2], 2.2, dt)]; if (!after('few')) anchor = [...hero];
    }
    spray.step(dt);

    // the giants, who are what happens when enough of them run together
    if (big.length) { S.giants = []; crowd.stomps.length = 0; for (const g of big) { const ph = S.beat / 8 + g.off, f = floor(ph * 2 + .06); g.z += dt * (g.i < 2 ? g.s * .72 : clamp((-34 - g.i * 9 - g.z) * .5, -4, g.s * .78)); const x = hero[0] + g.x, z = hero[2] + g.z, y = land.at(x, z); g.y = g.y == null ? y : ease(g.y, y, 1.5, dt); if (g.foot >= 0 && f !== g.foot && abs(g.z) < 120) { const fx = x + (f & 1 ? -.1 : .1) * g.s, fz = z + .45 * g.s; crowd.stomps.push([fx, fz, 13]); const near = hypot(g.x, g.z), first = big.reduce((a, b) => hypot(a.x, a.z) < hypot(b.x, b.z) ? a : b); if (near < 75) land.flick(fx, fz, 1.5); if (g === first) S.events.push(['stomp', clamp(1.25 - near / 170), clamp(g.x / 60, -1, 1)]); shake = max(shake, clamp(1 - hypot(g.x, g.z - 10) / 110)); const c = PACK[floor(wild() * 8)], d = PACK[floor(wild() * 8)]; paint.splat(fx, fz, 6.5, 0, c, 1, 1.7); paint.splat(fx + 2, fz - 1, 3.5, 1, d, 1, 1.3); paint.push(fx, fz, 8, 0, 6, 26); if (hypot(g.x, g.z) < 80) for (let i = 0; i < 70; i++) { const a = wild() * TAU, v = 5 + 11 * wild(); spray.add(fx + sin(a) * 2, land.at(fx, fz) + .5, fz + cos(a) * 2, sin(a) * v, 5 + 11 * wild(), cos(a) * v, .1 + .38 * wild() ** 2, wild() < .6 ? c : d); } } g.foot = f; if (g.z < 90) { if (is('dive', 'last') && S.at > (is('last') ? -9 : g.i * .5)) { if (!g.down) { g.down = 1e-3; for (let k = 0; k < 9; k++) paint.splat(x + (wild() - .5) * 26, z + (wild() - .5) * 26, 5 + 5 * wild(), 0, PACK[floor(wild() * 8)], 1, 1.2); paint.push(x, z, 14, 0, 0, 30); land.flick(x, z, 1.8); shake = max(shake, .5); } g.down = min(1, g.down + dt * .4); } const m = g.down || 0; if (m < 1) S.giants.push([x, g.y - .4, z, 0, mod(ph, 1), g.way, g.way, 1, 0, 0, 0, g.K, g.s, m * m * (3 - 2 * m), .25, 0]); } } }
    const wild_ = is('giants') ? ramp(0, .16, u) * (1 - .0 * u) : is('dive') ? 1 - ramp(0, .8, u) : 0; land.swell = (S.calm ? .4 : 1.15) * wild_; S.level = is('few') ? .25 + .2 * u : is('pack') ? .45 + .2 * u : is('above', 'among') ? .8 : is('giants') ? 1 : 0;
    S.heaven = [is('giants') ? ramp(0, .5, u) * 2.6 : is('dive') ? 2.6 : is('among') ? 0 : S.heaven[0], is('giants') ? ramp(0, .12, u) : is('dive', 'last') ? ease(S.heaven[1], 0, .8, dt) : 0, S.calm ? 0 : S.t * .05, 0];

    // your hand under the sheet
    const on = S.pointer && S.runners && !is('birth', 'last', 'wring'); S.pull = ease(S.pull || 0, on ? 1 : 0, on ? 5 : 2.5, dt); if (on) { const p = S.pointer, dx = p[0] - land.lump[0], dz = p[1] - land.lump[1], wx = dx - P * round(dx / P), wz = dz - P * round(dz / P), k = 1 - exp(-9 * dt), far = hypot(wx, wz); if (S.pull < .1) { land.lump[0] = p[0]; land.lump[1] = p[1]; } else { land.lump[0] += wx * k; land.lump[1] += wz * k; if (far > .2) paint.push(land.lump[0], land.lump[1], 5.5, wx * k / dt * .10, wz * k / dt * .10, 1.2); } } land.lump[2] = 2.7 * S.pull * (S.press ? 1.45 : 1); land.lump[3] = 5.4; land.step(dt);
    if (S.shirt && S.ray && is('label', 'shirt', 'line')) { S.fresh = max(0, (S.fresh || 0) - dt * 2); shirt.poke = S.fresh > 0 ? [...S.ray, S.fresh] : null; } else shirt.poke = null;

    if (is('wring')) { S.melt[0] = ramp(.14, .9, u); if (crowd.state[0] === 5) { S.melt[2] = S.tie2[0] = crowd.x[0]; S.melt[3] = S.tie2[1] = crowd.z[0]; } }
    S.shirt = is('line', 'label', 'shirt', 'drip', 'birth', 'alone') || is('few') && u < .5; S.label = is('label', 'shirt'); if (is('few')) S.others = []; else if (is('drip') && S.others.length > 40) S.others = RACK.filter(o => o[2] <= 0 && o[2] > -190 && abs(o[0]) < 170); S.land = !is('line') || u > .12; S.held = is('line') ? 1 - ramp(0, .055, u) : 0; paint.fade = is('wring', 'last') ? 0 : is('line') ? 0 : .012; paint.dry = is('last', 'wring') ? .8 : .34;
    shake = ease(shake, 0, 4, dt);
  };
  /** The wind takes a hand: a flick of the sheet at (x, z). */
  S.flick = (x, z) => { if (!S.runners || is('last', 'wring', 'line')) return false; S.events.push(['flick']); land.flick(x, z, 2.0); S.busy = 9; for (let i = 0; i < 26; i++) { const a = wild() * TAU, v = 2 + 5 * wild(); spray.add(x + sin(a), land.at(x, z) + .4, z + cos(a), sin(a) * v, 4 + 6 * wild(), cos(a) * v, .05 + .14 * wild() ** 2, PACK[floor(wild() * 8)]); } return true; };

  S.frame = (dt, aspect) => {
    if (cam) S.back = cam; const steps = dt > 1 / 28 ? 2 : 1; for (let i = 0; i < steps; i++) world(dt / steps); shot.t += dt; if (before) before.t += dt; blend = min(1, blend + dt / max(.01, blendFor));
    let r = shot.rig(shot.t, S.u); if (blend < 1 && before) { const b = before.rig(before.t, 1), k = blend * blend * blend * (blend * (blend * 6 - 15) + 10); r = [lerp(b[0], r[0], k), lerp(b[1], r[1], k), mix(b[2], r[2], k)]; }
    if (S.runners && !is('wring', 'line')) { const [e, o] = r; let up = 0; for (let k = .04; k < .8; k += .06) { const h = land.at(mix(e[0], o[0], k), mix(e[2], o[2], k)) + (is('few', 'pack') ? 1.5 : .9), y = mix(e[1], o[1], k); if (h > y) up = max(up, (h - y) / (1 - k)); } S.lift = ease(S.lift || 0, min(up, 14), up > (S.lift || 0) ? 3 : .8, dt); e[1] += S.lift; } else S.lift = 0;
    const flat = is('wring') ? ramp(.12, .42, S.u) : 0, floor_ = is('line') ? -99 : land.at(r[0][0], r[0][2]) + .55; const eye = [r[0][0] + sin(S.t * .43) * .06, max(r[0][1] + sin(S.t * .61) * .04, floor_), r[0][2]]; if (shake > .01 && !S.calm) { eye[1] += shake * .5 * sin(S.t * 41) * shake; eye[0] += shake * .3 * sin(S.t * 33 + 1) * shake; }
    S.lowest = S.lowest == null ? eye[1] : eye[1] < S.lowest || is('line', 'wring') || S.at < .1 ? max(eye[1], ease(S.lowest, eye[1], 5, dt)) : ease(S.lowest, eye[1], 5, dt); if (is('line', 'wring', 'label', 'shirt')) S.lowest = eye[1]; eye[1] = max(S.lowest, floor_);
    cam = S.cam = camera(eye, r[1], r[2], aspect, 0, [0, 1, -.02 - 3 * flat]); const d = hypot(...add(r[1], eye, -1));
    S.focus = d; S.blur = { label: 5, shirt: 3, drip: 7, birth: 5.5, alone: 3.2, few: 4, pack: 4, above: 12, among: 2.6, giants: 1.4, dive: 6, last: 5, wring: 0, line: 2.4 }[S.act]; S.blurNow = ease(S.blurNow ?? S.blur, S.blur, 1.5, dt); S.blur = S.blurNow;
    S.shadeR = ease(S.shadeR, { above: 58, giants: 62, dive: 40, wring: 60, pack: 40, among: 40, few: 34 }[S.act] || 24, 1.5, dt); const ahead = add(eye, cam.z, -S.shadeR * .72); S.shadeAt = [ahead[0], anchor[1], ahead[2]]; S.far = 190;
    const g = is('shirt') ? .0 + S.wet : is('drip', 'birth') ? 1 : is('alone') ? 1 - S.u : 0; gust = ease(gust, g, .8, dt); const fire = S.heaven[1]; S.sun = [mix(1.34, 1.0, gust), mix(1.18, .95, gust), mix(.94, .90, gust)]; S.sun[2] -= .15 * fire; S.zen = lerp([.34, .57, .92], [.50, .58, .74], gust); S.hor = lerp(lerp([.97, .92, .87], [.84, .84, .88], gust), [1.0, .88, .74], fire * .6); S.fog = is('line') || S.runs && is('shirt') ? 1 / 640 : is('giants') ? 1 / 230 : 1 / 200;
    S.fog = mix(S.fog, 1 / 330, fire); S.tint = [mix(1, .80, fire), mix(1, .62, fire), mix(1, .80, fire), 0]; S.white = is('label') ? max(0, 1 - S.t / 1.6) : 0; return S;
  };
  S.reset = () => { act = 0; enter(0); }; S.acts = ACTS.map(a => a[0]); enter(0); return S;
}
