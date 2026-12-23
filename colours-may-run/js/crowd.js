// The colours, running. Every runner is a few numbers: place, heading, move, dye. They keep apart, bump, leap off ridges, fall flat, and get up as two.
import { TAU, PI, min, max, abs, floor, round, sin, cos, exp, sqrt, hypot, atan2, clamp, mod, mix, ramp, ease } from './gl.js';
import { P } from './shaders.js';
import { NAMES, MOVES } from './body.js';

const linear = h => [1, 3, 5].map(i => ((parseInt(h.slice(i, i + 2), 16) / 255 + .055) / 1.055) ** 2.4);
/** What a dye must swallow for white cloth to come out this colour. */
export const dyeOf = h => linear(h).map(c => -Math.log(clamp(c, .012, .985)));
export const PACK = ['#ff2438', '#ff6a00', '#ffcc00', '#22c55e', '#00a8ec', '#2a3cff', '#8a1fe6', '#ff2a98'].map(dyeOf);

const G = Object.fromEntries(NAMES.map((n, i) => [n, i])), SPEED = NAMES.map(n => MOVES[n].speed), RATE = NAMES.map(n => n === 'leap' ? .75 : n === 'wheel' ? .75 : 1);
const WAYS = ['sprint', 'sprint', 'sprint', 'jog', 'jog', 'panic', 'panic', 'skip', 'leap', 'leap', 'arrow', 'arrow', 'wheel', 'prance'].map(n => G[n]);
const RUN = 0, AIR = 1, DOWN = 2, UP = 3, STAND = 4, DIVE = 5, GONE = 6, wild = Math.random, CELL = 1.6, C = floor(P / CELL);
export const STATE = { RUN, AIR, DOWN, UP, STAND, DIVE, GONE };

export function crowd(land, paint, most) {
  const f = () => new Float32Array(most), x = f(), y = f(), z = f(), vy = f(), yaw = f(), speed = f(), off = f(), way = new Uint8Array(most), was = new Uint8Array(most), turn = f(), state = new Uint8Array(most).fill(GONE), clock = f(), size = f(), grown = f(), kr = f(), kg = f(), kb = f(), hue = new Uint8Array(most), seed = f(), foot = new Int32Array(most), sink = f(), scare = f(), bump = f(), lane = f();
  const head = new Int16Array(C * C), next = new Int16Array(most), K = [0, 0, 0], dyeAt = i => (K[0] = kr[i], K[1] = kg[i], K[2] = kb[i], K);
  const W = { most, x, y, z, vy, yaw, speed, state, size, sink, way, clock, hue, count: 0, alive: 0, want: 0, beat: 0, heading: 0, wander: 1, pointer: null, stomps: [], drops: null, focus: [0, 0], home: [0, 0], noise: 0, steps: 0, time: 0, laneX: 0, order: 0, eye: null };
  const tint = (i, h) => { hue[i] = h; [kr[i], kg[i], kb[i]] = PACK[h]; };
  const change = (i, w) => { if (way[i] === w) return; was[i] = way[i]; way[i] = w; turn[i] = 0; };
  /** Like colours keep together: lanes, winding, side by side in the order of the rainbow. Says where (px, pz) is across them, from 0 to 1. */
  const lanes = (px, pz) => mod((px - W.laneX) / P + .06 + .11 * sin(TAU / P * pz + W.time * .13) + .055 * sin(TAU / P * (2 * pz - px) - W.time * .21), 1);
  W.hueAt = (px, pz) => floor(lanes(px, pz) * 8);
  /** Somebody gets up out of a puddle at (px, pz). */
  W.rise = (px, pz, h, s = 1, heading = W.heading, wait = 0) => {
    let i = 1; if (W.first) { W.first = false; i = 0; } else { while (i < most && state[i] !== GONE) i++; if (i >= most) return -1; }
    x[i] = px; z[i] = pz; y[i] = land.at(px, pz); vy[i] = 0; yaw[i] = heading + (wild() - .5) * 1.4; tint(i, h); size[i] = s; grown[i] = .72 + .5 * wild() ** 1.5; if (wild() < .05) grown[i] = 1.55; if (!i) grown[i] = 1.0; off[i] = (wild() < .5 ? 0 : .5) + (wild() - .5) * .16; seed[i] = wild(); lane[i] = (wild() - .5) * 2; scare[i] = 0; bump[i] = 1;
    was[i] = way[i] = i ? WAYS[floor(wild() * WAYS.length)] : G.stand; turn[i] = 1; state[i] = UP; clock[i] = -wait; sink[i] = 1; speed[i] = 0; W.count = max(W.count, i + 1); return i;
  };
  /** Falls flat, with a splash. */
  const flat = (i, hard) => {
    state[i] = DOWN; clock[i] = 0; dyeAt(i); const s = size[i]; paint.splat(x[i], z[i], i || !W.ending ? s * (1.1 + .5 * wild()) * hard : 5.5, yaw[i], K, .97); paint.push(x[i], z[i], 1.8 * s, sin(yaw[i]) * 3, cos(yaw[i]) * 3, 7 * s); W.noise += .5;
    const n = W.near(x[i], z[i]) < 60 ? 12 : 3; for (let k = 0; k < n; k++) { const a = wild() * TAU, v = 1.5 + 3.5 * wild(); W.drops?.add(x[i] + sin(a) * .3, y[i] + .2, z[i] + cos(a) * .3, sin(a) * v + sin(yaw[i]) * speed[i] * .5, 2 + 4.5 * wild(), cos(a) * v + cos(yaw[i]) * speed[i] * .5, s * (.05 + .10 * wild() ** 2), K); }
  };
  W.near = (px, pz) => { let dx = px - W.focus[0], dz = pz - W.focus[1]; dx -= P * round(dx / P); dz -= P * round(dz / P); return hypot(dx, dz); };
  /** Everyone jumps in: the end of the wash. The first one goes last. */
  W.soak = (i = -1) => { if (i >= 0) { change(i, G.dive); state[i] = DIVE; vy[i] = 5.2; clock[i] = 0; } else for (let k = 1; k < W.count; k++) if (state[k] !== GONE && state[k] !== DIVE) { clock[k] = -wild() * 3.4; state[k] = DIVE; vy[k] = 0; } };
  W.clear = () => { state.fill(GONE); W.count = 0; W.first = true; W.stomps.length = 0; }; W.first = true;

  W.step = dt => {
    head.fill(-1); let alive = 0; for (let i = 0; i < W.count; i++) { if (state[i] === GONE) continue; alive++; if (state[i] > AIR) continue; const c = floor(mod(z[i], P) / CELL) % C * C + floor(mod(x[i], P) / CELL) % C; next[i] = head[c]; head[c] = i; } W.alive = alive;
    const phi = W.beat / 2, k1 = TAU / P, t = W.time += dt, pt = W.pointer; let room = W.want - alive; if (W.count && state[0] !== GONE) { let e = x[0] - W.laneX; W.laneX += e * min(1, dt * .4); }
    for (let i = 0; i < W.count; i++) {
      const st = state[i]; if (st === GONE) continue; clock[i] += dt; turn[i] = min(1, turn[i] + dt * 5); size[i] = ease(size[i], grown[i], .8, dt); const s = size[i];
      if (i) { const a = x[i] - W.home[0], b = z[i] - W.home[1]; if (abs(a) > P / 2) x[i] -= P * round(a / P); if (abs(b) > P / 2) z[i] -= P * round(b / P); }
      if (st === UP) {
        const c = clock[i]; y[i] = land.at(x[i], z[i]); if (c < 0) { sink[i] = 1; continue; } const u = min(1, c / (i ? .75 : 1.7)); sink[i] = clamp((1 - u) ** 1.7 - .07 * sin(u * PI) * u); if (wild() < dt * 8) paint.push(x[i], z[i], 1.2, 0, 0, 2.5);
        if (u >= 1) { sink[i] = 0; if (i) { state[i] = RUN; speed[i] = 1; } else if (W.waits) { state[i] = STAND; clock[i] = 0; } else { state[i] = RUN; speed[i] = 2; } } continue;
      }
      if (st === DOWN) { const c = clock[i]; y[i] = land.at(x[i], z[i]); sink[i] = min(1, .35 + c * 3.5); if (c > .55) {
        if (W.ending) { state[i] = GONE; continue; } // soaked in for good
        state[i] = UP; clock[i] = -wild() * .3; was[i] = way[i] = way[i] === G.dive || way[i] === G.tumble ? WAYS[floor(wild() * WAYS.length)] : way[i]; const twins = room > 0 ? 1 + (room > 60 && wild() < .7) : 0;
        for (let k = 0; k < twins; k++) { const j = W.rise(x[i] + (wild() - .5) * 1.4, z[i] + (wild() - .5) * 1.4, wild() < .4 ? hue[i] : W.hueAt(x[i], z[i]), .55, yaw[i] + (wild() - .5), wild() * .5); if (j > 0) room--; } if (twins) size[i] *= .7; } continue; }
      if (st === STAND) { speed[i] = 0; y[i] = land.at(x[i], z[i]); change(i, G.stand); continue; }
      if (st === DIVE && clock[i] < 0 && vy[i] === 0) { if (clock[i] + dt >= 0) { change(i, G.dive); vy[i] = 3.6 + 2 * wild(); } }

      // where to
      let a = W.heading; if (i) a += W.wander * (.55 * sin(k1 * (x[i] + 2 * z[i]) + t * .23 + 1.3) + .42 * sin(k1 * (-2 * x[i] + z[i]) - t * .31) + .34 * lane[i] + .3 * sin(t * (.2 + .3 * seed[i]) + seed[i] * 40)); let dx = sin(a), dz = cos(a);
      if (!i && W.lead) { dx = W.lead[0]; dz = W.lead[1]; } else if (i) { let e = (hue[i] + .5) / 8 - lanes(x[i], z[i]); e -= round(e); dx += clamp(e * 9, -1.5, 1.5) * W.order; }
      const ax = x[i] + sin(yaw[i]) * 2.2, az = z[i] + cos(yaw[i]) * 2.2; land.at(ax, az); let g = hypot(land.gx, land.gz); if (g > .35) { const ux = land.gx / g, uz = land.gz / g, up = dx * ux + dz * uz, r = min(1, (g - .35) * 1.1) * (up > 0 ? .62 : .2); dx -= ux * up * r; dz -= uz * up * r; }
      const cx = floor(mod(x[i], P) / CELL), cz = floor(mod(z[i], P) / CELL); let tries = 0;
      if (st === RUN) for (let q = -1; q < 2 && tries < 14; q++) for (let r = -1; r < 2 && tries < 14; r++) for (let j = head[(cz + q + C) % C * C + (cx + r + C) % C]; j >= 0 && tries++ < 14; j = next[j]) { if (j === i) continue; let ex = x[i] - x[j], ez = z[i] - z[j]; ex -= P * round(ex / P); ez -= P * round(ez / P); const d = hypot(ex, ez) + 1e-3, reach = 1.45 * (s + size[j]) * .62;
        if (d < reach) { const w = (reach - d) / reach; dx += ex / d * w * 2.4; dz += ez / d * w * 2.4;
          if (d < reach * .32 && bump[i] > 1.5 && bump[j] > 1.5 && hue[i] !== hue[j]) { bump[i] = bump[j] = 0; const h = dyeAt(i); if (W.near(x[i], z[i]) < 40) for (let k = 0; k < 7; k++) { const q2 = wild() * TAU; W.drops?.add(x[i] - ex / 2, y[i] + s * (.8 + .5 * wild()), z[i] - ez / 2, sin(q2) * 2.4, 1 + 3 * wild(), cos(q2) * 2.4, .04 + .06 * wild(), k & 1 ? h.slice() : [kr[j], kg[j], kb[j]]); } } } }
      bump[i] += dt; let hurry = 1; if (W.eye && i) { let ex = x[i] - W.eye[0], ez = z[i] - W.eye[2]; ex -= P * round(ex / P); ez -= P * round(ez / P); const d = hypot(ex, ez) + 1e-3; if (d < 5) { const w = (1 - d / 5) * 5; dx += ex / d * w; dz += ez / d * w; } }
      if (pt) { let ex = x[i] - pt[0], ez = z[i] - pt[1]; ex -= P * round(ex / P); ez -= P * round(ez / P); const d = hypot(ex, ez) + 1e-3; if (d < 11) { const w = (1 - d / 11) * 3.4; dx += ex / d * w; dz += ez / d * w; scare[i] = 1.6; } }
      for (const m of W.stomps) { let ex = x[i] - m[0], ez = z[i] - m[1]; ex -= P * round(ex / P); ez -= P * round(ez / P); const d = hypot(ex, ez) + 1e-3; if (d < m[2]) { const w = (1 - d / m[2]) * 4; dx += ex / d * w; dz += ez / d * w; scare[i] = 1.2; } }
      if (scare[i] > 0) { scare[i] -= dt; hurry = 1.4; if (st === RUN && i && way[i] !== G.wheel && way[i] !== G.leap) { if (!W.usual) W.usual = new Uint8Array(most).fill(255); if (W.usual[i] === 255) W.usual[i] = way[i]; change(i, G.panic); } } else if (W.usual && W.usual[i] !== 255 && st === RUN) { change(i, W.usual[i]); W.usual[i] = 255; }

      const h = land.at(x[i], z[i]), slope = land.gx * sin(yaw[i]) + land.gz * cos(yaw[i]); let v = speed[i];
      if (st === RUN) { let e = atan2(dx, dz) - yaw[i]; e -= TAU * round(e / TAU); yaw[i] += clamp(e, -4.5 * dt, 4.5 * dt); v = speed[i] = ease(v, (i ? SPEED[way[i]] : W.pace || SPEED[way[i]]) * s ** .3 * hurry * clamp(1 - slope * .32, .45, 1.5), 3.5, dt); if (!i && way[i] !== G.sprint) change(i, G.sprint); }
      const away = 1 / sqrt(1 + slope * slope * .6); x[i] += sin(yaw[i]) * v * away * dt; z[i] += cos(yaw[i]) * v * away * dt;
      const h1 = land.at(x[i], z[i]); if (st === DIVE && clock[i] < 0) { y[i] = h1; continue; }
      vy[i] -= 13 * dt; y[i] += vy[i] * dt;
      if (y[i] <= h1) { const fell = (h1 - h) / dt - vy[i]; if (st === DIVE && vy[i] < 0) { flat(i, 1.45); continue; } y[i] = h1; vy[i] = clamp((h1 - h) / dt, -9, 11); if (st === AIR) { if (i && (fell > 7.5 || room > 0 && wild() < min(.8, room * .004))) { flat(i, 1); continue; } state[i] = RUN; change(i, i ? WAYS[floor(seed[i] * WAYS.length)] : G.sprint); } }
      else if (st === RUN && y[i] - h1 > .55 * s) { state[i] = AIR; change(i, y[i] - h1 > 1 || wild() < .5 ? G.tumble : G.leap); }
      if (st === RUN && i && room > 0 && wild() < dt * min(.5, room * .0035)) { state[i] = DIVE; change(i, G.dive); vy[i] = 3.4; clock[i] = 0; continue; } // trips over its own feet

      // feet
      if (state[i] === RUN && y[i] - h1 < .3) { const n = floor((phi * RATE[way[i]] + off[i]) * 2); if (n !== foot[i]) { foot[i] = n; W.steps++; dyeAt(i); const sd = n & 1 ? -.1 : .1, c = cos(yaw[i]), d = sin(yaw[i]), fx = x[i] + (c * sd + d * .25) * s, fz = z[i] + (-d * sd + c * .25) * s; paint.splat(fx, fz, s * (.34 + .24 * wild()), yaw[i], K, .96, 1.5 + wild(), 0); if (wild() < .5) paint.push(fx, fz, 1.1 * s, d * v * .5, c * v * .5, 1.6);
        if (room > 0 && wild() < room * .012 + (alive < 60 ? i ? .2 : .5 : 0)) { room--; if (wild() < .3) { const a = x[i] + (wild() - .5) * P, b = z[i] + (wild() - .5) * P; if (W.near(a, b) > 28) W.rise(a, b, W.hueAt(a, b), .5); } else W.rise(fx, fz, wild() < .3 ? hue[i] : wild() < 1 - W.order ? floor(wild() * 8) : W.hueAt(fx, fz), .32, yaw[i], .15); } // a footprint gets up and follows
        if (W.near(fx, fz) < 24) for (let k = 0; k < 3; k++) W.drops?.add(fx, y[i] + .06, fz, d * v * (.2 + .7 * wild()) + (wild() - .5) * 2.4, 1 + 2.8 * wild(), c * v * (.2 + .7 * wild()) + (wild() - .5) * 2.4, s * (.018 + .042 * wild() ** 2), K); } }
    }
    while (W.count > 1 && state[W.count - 1] === GONE) W.count--;
  };

  /** Writes out everyone the camera can see, and their copies on the squares of land beside this one, nearest kind first. */
  W.fill = (cam, bins, far) => {
    const n = bins.map(() => 0), [ex, ey, ez] = cam.eye, zx = -cam.z[0], zy = -cam.z[1], zz = -cam.z[2], phi = W.beat / 2, R = floor((far + P / 2) / P); let j = 0;
    for (let i = 0; i < W.count; i++) {
      const st = state[i]; if (st === GONE || sink[i] >= 1) continue; const s = size[i], phase = st === STAND ? clock[i] / 3.4 : st === AIR || st === DIVE ? clock[i] * 1.1 + off[i] : phi * RATE[way[i]] + off[i]; let tilt = 0; if (st === RUN) { land.at(x[i], z[i]); tilt = clamp(land.gx * sin(yaw[i]) + land.gz * cos(yaw[i]), -.9, .9) * -.45; } else if (st === DOWN) tilt = min(1.25, clock[i] * 7); else if (st === DIVE && clock[i] > 0) tilt = clamp(-vy[i] * .12, -.3, .7);
      const bx = x[i] - ex, bz = z[i] - ez, rx = bx - P * round(bx / P), rz = bz - P * round(bz / P), only = i === 0 || W.lonely; const F = mod(phase, 1);
      for (let a = only ? 0 : -R; a <= (only ? 0 : R); a++) for (let b = only ? 0 : -R; b <= (only ? 0 : R); b++) {
        const px = only ? bx : rx + a * P, pz = only ? bz : rz + b * P, py = y[i] + s - ey, d = px * zx + py * zy + pz * zz; if (d < -1.5 || d > far) continue; if (abs(px * cam.x[0] + py * cam.x[1] + pz * cam.x[2]) > d * cam.w + 2.4 * cam.pw || abs(px * cam.y[0] + py * cam.y[1] + pz * cam.y[2]) > d * cam.h + 2.6 * cam.ph) continue;
        const away = hypot(px, py, pz); if (i && away < 2.4 + s) continue; const l = away / s * cam.h / .4, k = l < W.fine ? 0 : l < W.fine * 3.4 ? 1 : 2, o = bins[k]; if (n[k] * 16 >= o.length) continue; j = n[k]++ * 16;
        o[j] = px + ex; o[j + 1] = y[i]; o[j + 2] = pz + ez; o[j + 3] = yaw[i]; o[j + 4] = F; o[j + 5] = was[i]; o[j + 6] = way[i]; o[j + 7] = turn[i]; o[j + 8] = kr[i]; o[j + 9] = kg[i]; o[j + 10] = kb[i]; o[j + 11] = seed[i]; o[j + 12] = s; o[j + 13] = sink[i]; o[j + 14] = st === UP ? .25 : min(.75, speed[i] * .085); o[j + 15] = tilt;
      }
    } return n;
  };
  W.fine = 13; return W;
}

/** Drops in the air. They fly, fall, and leave a mark where they land. */
export function spray(land, paint, most = 1400) {
  const D = new Float32Array(most * 12), T = { D, n: 0, add(x, y, z, vx, vy, vz, r, K, heavy = 0) { if (T.n >= most) return; D.set([x, y, z, r, vx, vy, vz, heavy, K[0], K[1], K[2], wild()], T.n++ * 12); }, out: new Float32Array(most * 12), landed: null,
    step(dt) { for (let i = 0; i < T.n; i++) { const o = i * 12; D[o + 5] -= (D[o + 7] ? 16 : 11) * dt; D[o] += D[o + 4] * dt; D[o + 1] += D[o + 5] * dt; D[o + 2] += D[o + 6] * dt; if (D[o + 1] < land.at(D[o], D[o + 2])) { const r = D[o + 3], K = [D[o + 8], D[o + 9], D[o + 10]]; paint.splat(D[o], D[o + 2], r * (D[o + 7] ? 3.2 : 2.6), 0, K, .95, 1, D[o + 7] || r > .14 ? 0 : 1); if (D[o + 7]) T.landed?.(D[o], D[o + 2], r, K); T.n--; D.copyWithin(o, T.n * 12, T.n * 12 + 12); i--; } } },
    write() { for (let i = 0; i < T.n * 12; i += 12) { const v = hypot(D[i + 4], D[i + 5], D[i + 6]) || 1, w = 1 + min(1.6, v * .07); T.out.set([D[i], D[i + 1], D[i + 2], D[i + 3], D[i + 4] / v, D[i + 5] / v, D[i + 6] / v, w, D[i + 8], D[i + 9], D[i + 10], D[i + 11]], i); } return T.n; } };
  return T;
}
