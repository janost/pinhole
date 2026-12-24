// The sheep. Left to themselves they graze, keep near the others, and run from the dog the way real flocks do: fear is caught from the neighbours,
// frightened sheep copy the direction of the sheep round them and crowd together, calm ones drift apart and put their heads down.
// When they are in a figure, every sheep has a place in it and runs after that instead.
import { wall, HALF } from './field.js';
import { match } from './shapes.js';

const { min, max, floor, hypot, atan2, sin, cos, sqrt, abs, PI, random, exp } = Math, TAU = PI * 2;
export const FREE = 0, STARE = 1, SCATTER = 2, FIGURE = 3, LEAVE = 4, CARRY = 5;
const FINE = 2, FW = floor(HALF[0] * 2 / FINE) + 2, FH = floor(HALF[1] * 2 / FINE) + 2; // to find neighbours
const WIDE = 6, WW = floor(HALF[0] * 2 / WIDE) + 3, WH = floor(HALF[1] * 2 / WIDE) + 3;  // to feel the flock: how many, which way, how frightened

export class Flock {
  constructor(n) {
    this.n = n; const f = () => new Float32Array(n);
    Object.assign(this, { x: f(), y: f(), vx: f(), vy: f(), a: f(), z: f(), vz: f(), step: f(), gait: f(), nod: f(), look: f(), fear: f(), goX: f(), goY: f(), wait: f(), until: f(), seed: f(), mode: new Uint8Array(n), slot: new Int32Array(n).fill(-1) });
    this.start = new Int32Array(FW * FH + 1); this.cell = new Int32Array(n); this.order = new Int32Array(n);
    this.many = new Float32Array(WW * WH); this.flowX = this.many.slice(); this.flowY = this.many.slice(); this.scare = this.many.slice(); this.tmp = this.many.slice();
    this.figure = null; this.moving = 0; this.alarm = 0; this.hops = 0; this.rings = []; this.solo = -1; this.scout = -1;
    for (let i = 0; i < n; i++) { this.seed[i] = random(); this.a[i] = random() * TAU; this.wait[i] = random() * 6; this.step[i] = random(); this.nod[i] = 1; const r = sqrt(random()) * 1.15, b = random() * TAU; this.x[i] = r * cos(b) * 130; this.y[i] = r * sin(b) * 90; }
    this.black = floor(n * .37);
  }

  // Puts a figure round a point: where, how it is turned, how big. The nearest sheep take part; the rest go and eat somewhere else.
  form(shape, { x, y, turn = 0, size = 1, now = false }) {
    this.solo = this.scout = -1;
    const n = min(shape.count, this.n), F = { shape, x, y, turn, size, t: 0, X: new Float32Array(shape.count), Y: new Float32Array(shape.count), F: new Float32Array(shape.count), Z: new Float32Array(shape.count), PX: new Float32Array(shape.count), PY: new Float32Array(shape.count), near: 0 };
    this.figure = F; this.place(0, 0, false);
    const far = Float32Array.from({ length: this.n }, (_, i) => hypot(this.x[i] - x, this.y[i] - y)), who = Int32Array.from({ length: this.n }, (_, i) => i).sort((a, b) => far[a] - far[b]).slice(0, n);
    const ax = Float32Array.from(who, i => this.x[i]), ay = Float32Array.from(who, i => this.y[i]), m = match(ax, ay, F.X, F.Y, n);
    this.slot.fill(-1); for (let i = 0; i < this.n; i++) if (this.mode[i] === FIGURE) this.mode[i] = FREE;
    for (let k = 0; k < n; k++) { const i = who[k]; this.slot[i] = m[k]; this.mode[i] = FIGURE; this.until[i] = now ? 0 : random() * 1.1 + far[i] * .004; if (now) { this.x[i] = F.X[m[k]]; this.y[i] = F.Y[m[k]]; this.a[i] = F.F[m[k]]; } }
    if (this.slot[this.black] < 0 && n) { const i = who[n - 1]; this.slot[this.black] = this.slot[i]; this.mode[this.black] = FIGURE; this.slot[i] = -1; this.mode[i] = FREE; }
    // somewhere outside it, not too far to walk
    const room = 30 * size; let l = x - room, q = x + room, o = y - room, u = y + room; for (let i = 0; i < shape.count; i++) { l = min(l, F.X[i]); q = max(q, F.X[i]); o = min(o, F.Y[i]); u = max(u, F.Y[i]); } const mx = (l + q) / 2, my = (o + u) / 2, hx = (q - l) / 2 + 9, hy = (u - o) / 2 + 9, round = shape.round;
    for (let i = 0; i < this.n; i++) if (this.mode[i] !== FIGURE) {
      let best = 1e9; for (let k = 0; k < 24; k++) { const px = -330 + random() * 660, py = -195 + random() * 390, ex = abs(px - mx) / hx, ey = abs(py - my) / hy; if ((round ? hypot(ex, ey) : max(ex, ey)) < 1 || wall.data[wall.at(px, py)] < 8) continue; const d = hypot(px - this.x[i], py - this.y[i]) * (now ? .3 : 1) + random() * 60 + hypot(ex, ey) * 45; if (d < best) { best = d; this.goX[i] = px; this.goY[i] = py; } }
      this.wait[i] = random() * 3; this.until[i] = -random() * 1.5; this.mode[i] = LEAVE; if (now) { this.x[i] = this.goX[i]; this.y[i] = this.goY[i]; this.mode[i] = FREE; }
    }
  }

  place(t, dt, keep = true) {
    const F = this.figure, { X, Y, PX, PY } = F, c = cos(F.turn) * F.size, s = sin(F.turn) * F.size; if (keep) { PX.set(X); PY.set(Y); }
    F.t = t; F.shape.place(t, X, Y, F.F, F.Z); for (let i = 0; i < X.length; i++) { const x = X[i], y = Y[i]; X[i] = F.x + x * c - y * s; Y[i] = F.y + x * s + y * c; F.F[i] += F.turn; } if (!keep) { PX.set(X); PY.set(Y); } F.dt = dt;
  }

  // The dog has moved. Everybody stops and looks at it.
  freeze(dog) { for (let i = 0; i < this.n; i++) { this.mode[i] = STARE; this.until[i] = hypot(this.x[i] - dog.x, this.y[i] - dog.y) * .0016 + random() * .12; } }
  // The nearest one goes to see whether the dog is really asleep.
  send(dog) { let best = 1e9; for (let i = 0; i < this.n; i++) { const d = hypot(this.x[i] - dog.x, this.y[i] - dog.y); if (d < best && this.mode[i] === FREE) { best = d; this.scout = i; } } }
  // Nine of them get under the dog, to carry it to where it is needed. drop() lets them go back to what they were doing.
  lift(dog) { const far = Array.from({ length: this.n }, (_, i) => i).filter(i => this.mode[i] === FIGURE).sort((a, b) => hypot(this.x[a] - dog.x, this.y[a] - dog.y) - hypot(this.x[b] - dog.x, this.y[b] - dog.y)).slice(0, 9); far.forEach((i, k) => { this.mode[i] = CARRY; this.goX[i] = (k % 3 - 1) * 1.75; this.goY[i] = (floor(k / 3) - 1) * 1.42; }); this.bearers = far; }
  drop() { for (const i of this.bearers || []) if (this.mode[i] === CARRY) { this.mode[i] = FIGURE; this.until[i] = 0; } this.bearers = null; }
  // Nobody was doing anything. Four or so have not noticed that the others have stopped.
  scatter(dog) {
    this.solo = 0; this.scout = -1;
    for (let i = 0; i < this.n; i++) {
      const late = this.slot[i] >= 0 && this.figure && this.seed[i] > 1 - 4.5 / this.n, b = random() * TAU, d = 10 + random() ** 1.6 * 44, x = this.x[i] - dog.x, y = this.y[i] - dog.y, l = hypot(x, y) || 1, out = 26 * exp(-l / 40);
      if (late) { this.mode[i] = FIGURE; this.until[i] = -3; continue; } this.mode[i] = SCATTER; this.slot[i] = -1; this.until[i] = random() * .35;
      this.goX[i] = this.x[i] + cos(b) * d + x / l * out; this.goY[i] = this.y[i] + sin(b) * d + y / l * out;
      const w = wall.at(this.goX[i], this.goY[i]), q = wall.data[w]; if (q < 8) { this.goX[i] += wall.data[w + 1] * (8 - q + random() * 12); this.goY[i] += wall.data[w + 2] * (8 - q + random() * 12); }
    }
  }
  // A bark goes through them as a ring.
  bark(x, y) { this.rings.push({ x, y, r: 0 }); }

  update(dt, dog) {
    if (this.bearers && !dog.carried) this.drop(); const { n, x, y, vx, vy, a, z, vz, step, gait, nod, look, fear, goX, goY, wait, until, seed, mode, slot, start, cell, order, many, flowX, flowY, scare, tmp, figure: F } = this;
    // ---- the flock as a whole, on a coarse grid
    many.fill(0); flowX.fill(0); flowY.fill(0); scare.fill(0);
    for (let i = 0; i < n; i++) { const c = floor((y[i] + HALF[1]) / WIDE + 1) * WW + floor((x[i] + HALF[0]) / WIDE + 1); many[c]++; flowX[c] += vx[i]; flowY[c] += vy[i]; scare[c] += fear[i]; }
    for (const g of [many, flowX, flowY, scare]) for (let pass = 0; pass < 2; pass++) { const s = pass ? WW : 1; for (let c = WW; c < g.length - WW; c++) tmp[c] = (g[c - s] + 2 * g[c] + g[c + s]) / 4; g.set(tmp); }
    // ---- neighbours keep their distance
    start.fill(0); for (let i = 0; i < n; i++) { const c = cell[i] = min(FH - 1, max(0, floor((y[i] + HALF[1]) / FINE))) * FW + min(FW - 1, max(0, floor((x[i] + HALF[0]) / FINE))); start[c + 1]++; }
    for (let c = 0; c < FW * FH; c++) start[c + 1] += start[c]; for (let i = n - 1; i >= 0; i--) order[--start[cell[i] + 1]] = i;
    // (start[c + 1] now holds where cell c begins)
    const push = min(.5, dt * 14), from = c => start[c + 1], to = c => c + 2 <= FW * FH ? start[c + 2] : n;
    for (let c = 0; c < FW * FH - FW - 1; c++) {
      const b0 = from(c), b1 = to(c); if (b0 === b1) continue;
      for (let k = 0; k < 5; k++) {
        const o = k === 0 ? c : k === 1 ? c + 1 : c + FW + k - 3, q0 = from(o), q1 = to(o); if (q0 === q1) continue;
        for (let u = b0; u < b1; u++) { const i = order[u]; for (let v = k ? q0 : u + 1; v < q1; v++) {
          const j = order[v], dx = x[j] - x[i], dy = y[j] - y[i], d2 = dx * dx + dy * dy, need = mode[i] === FIGURE && mode[j] === FIGURE ? 1.24 : fear[i] + fear[j] > .1 || mode[i] !== FREE || mode[j] !== FREE ? 1.42 : 1.42 + .55 * ((seed[i] + seed[j]) % 1); if (d2 > need * need || d2 === 0) continue;
          const d = sqrt(d2), p = (need - d) * push * .5 / d; x[i] -= dx * p; y[i] -= dy * p; x[j] += dx * p; y[j] += dy * p;
        } }
      }
    }
    if (this.solo >= 0) this.solo += dt; for (const r of this.rings) r.r += dt * 95; this.rings = this.rings.filter(r => r.r < 150);

    const scout = this.scout, solo = this.solo, speed = dog.speed, wide = dog.asleep ? 4.4 : dog.lying ? 7 : 11 + min(1, speed / 26) * 17, haste = dog.lying ? 0 : .85 * min(1, speed / 24); let moving = 0, alarm = 0, hops = 0, apart = 0;
    for (let i = 0; i < n; i++) {
      const px = x[i], py = y[i], dx = px - dog.x, dy = py - dog.y, d = hypot(dx, dy) || .01, c = floor((py + HALF[1]) / WIDE + .5 + (seed[i] * 7.3) % 1) * WW + floor((px + HALF[0]) / WIDE + .5 + (seed[i] * 13.7) % 1); let wx = 0, wy = 0, quick = 5, face = null, head = 0, gaze = 0, m = mode[i];
      const near = max(0, 1 - d / wide); until[i] -= dt;
      for (const r of this.rings) { const q = hypot(px - r.x, py - r.y); if (q < r.r && q > r.r - 14 && (m === FREE || m === SCATTER)) { fear[i] = max(fear[i], 1.1 - q / 190); if (z[i] === 0) vz[i] = 5 + seed[i] * 3; } }

      if (m === FIGURE && solo > 2.3 + (seed[i] * 7919) % 1 * 2.6) { m = mode[i] = SCATTER; until[i] = .9; slot[i] = -1; const b = random() * TAU; goX[i] = px + cos(b) * 24; goY[i] = py + sin(b) * 24; }
      if (i === scout && m === FREE) { const e = max(0, d - 3.4); wx = -dx / d * min(8, e * 1.6); wy = -dy / d * min(8, e * 1.6); face = atan2(-dy, -dx); head = d < 6 ? .55 + .45 * sin(px + until[i] * 9) : 0; fear[i] = 0; }
      else if (m === CARRY) { const c = cos(dog.way), q = sin(dog.way), ex = dog.x + goX[i] * c - goY[i] * q - px, ey = dog.y + goX[i] * q + goY[i] * c - py, l = hypot(ex, ey), k = min(1, 19 / (l * 5 + .01)) * 5; apart = max(apart, l); wx = dog.vx + ex * k; wy = dog.vy + ey * k; quick = 12; face = dog.way; fear[i] = 0; }
      else if (m === FIGURE) {
        const s = slot[i]; if (until[i] > 0) { wx = vx[i] * .5; wy = vy[i] * .5; head = 1; } // finishes its mouthful first
        else {
          const ex = F.X[s] - px, ey = F.Y[s] - py, far = hypot(ex, ey), run = min(38, 7 - until[i] * 7), sx = F.dt ? (F.X[s] - F.PX[s]) / F.dt : 0, sy = F.dt ? (F.Y[s] - F.PY[s]) / F.dt : 0; wx = sx + ex * 3.2; wy = sy + ey * 3.2;
          const w = hypot(wx, wy); if (w > run) { wx *= run / w; wy *= run / w; } quick = 9; if (far < 5) { face = F.F[s]; if (far < 2.5 && F.Z[s] > 0 && z[i] === 0) vz[i] = 2 + F.Z[s] * 4.4; }
        }
        if (d < 4.6 && !dog.z) { wx += dx / d * (4.6 - d) * 8; wy += dy / d * (4.6 - d) * 8; }
        fear[i] = 0;
      } else if (m === STARE) {
        quick = 14; if (until[i] < 0) { face = atan2(-dy, -dx); gaze = 1; }
      } else {
        fear[i] = max(fear[i] * exp(-dt * .5), min(1.15, near * (dog.asleep ? .2 : dog.lying ? .35 : .55 + speed * .045)), d < 105 ? haste * (1 - d / 105) ** 1.4 * (.75 + .5 * seed[i]) : 0, min(1, scare[c] / (many[c] + .01) * .985 - .012)); const p = fear[i]; if (p < .02) fear[i] = 0;
        if (m === SCATTER) {
          if (until[i] > 0) { face = atan2(-dy, -dx); quick = 14; } else { const ex = goX[i] - px, ey = goY[i] - py, l = hypot(ex, ey) || 1, v = min(19, 4 + l * .8) * min(1, -until[i] * 2.5); wx = ex / l * v; wy = ey / l * v; quick = 7; if (l < 3 || until[i] < -4) { mode[i] = FREE; wait[i] = 1 + random() * 5; } }
          if (near > .2) { wx += dx / d * 14 * near; wy += dy / d * 14 * near; }
        } else if (p > .1) {
          // flight: away from the dog, with the others, and into the middle of them
          const away = d < 120 ? near * 2.2 + .75 * p * (1 - d / 120) : 0, k = many[c] + .01, gx = (many[c + 1] - many[c - 1]) / 2, gy = (many[c + WW] - many[c - WW]) / 2, crowd = max(-1.1, min(.38, (10.5 - many[c]) * .11)), gl = hypot(gx, gy) + 1.2;
          wx = dx / d * away + flowX[c] / k * .085 + gx / gl * crowd + (seed[i] - .5) * .2; wy = dy / d * away + flowY[c] / k * .085 + gy / gl * crowd; const l = hypot(wx, wy) || 1, v = (1.5 + 18 * min(1, p * 1.15)) / max(.6, l); wx *= v; wy *= v; quick = 4.5; wait[i] = .6 + seed[i] * 3;
        } else {
          // a few steps, a few mouthfuls; now and then a look at the dog
          wait[i] -= dt;
          if (m === LEAVE) { const ex = goX[i] - px, ey = goY[i] - py, l = hypot(ex, ey) || 1, v = min(13, l) * min(1, max(0, .5 - until[i] * .4)); wx = ex / l * v; wy = ey / l * v; if (l < 4) { mode[i] = FREE; wait[i] = 2 + random() * 6; } }
          else if (wait[i] < 0) {
            if (wait[i] < -1 - seed[i] * 2.4) { wait[i] = 2 + random() * 8; goX[i] = random() < .16 && d < 90 ? 1 : 0; } else {
              const gx = (many[c + 1] - many[c - 1]) / 2, gy = (many[c + WW] - many[c - WW]) / 2, k = many[c] > 5.5 ? -.6 : many[c] < .7 ? .4 : 0, gl = hypot(gx, gy) + .5, b = a[i] + sin(wait[i] * 2 + seed[i] * 40) * .7; wx = cos(b) + gx / gl * k * 2; wy = sin(b) + gy / gl * k * 2; const l = hypot(wx, wy) || 1; wx *= 2.2 / l; wy *= 2.2 / l;
            }
          }
          const alert = goX[i] === 1 && !dog.asleep || d < wide * 2.4 && !dog.asleep; if (alert) { gaze = 1; if (d < wide * 2) face = atan2(-dy, -dx); } else if (m === FREE) head = 1;
        }
      }
      const w = wall.at(px, py), q = wall.data[w]; if (q < 9) { const k = (9 - q) * (q < 2 ? 9 : 2.6); wx += wall.data[w + 1] * k; wy += wall.data[w + 2] * k; }

      const k = 1 - exp(-dt * quick); vx[i] += (wx - vx[i]) * k; vy[i] += (wy - vy[i]) * k; x[i] = max(-HALF[0] + 1, min(HALF[0] - 1, px + vx[i] * dt)); y[i] = max(-HALF[1] + 1, min(HALF[1] - 1, py + vy[i] * dt));
      const v = hypot(vx[i], vy[i]); if (v > 1.5) moving++; alarm += fear[i];
      // it faces the way it goes, unless it has been told where to look
      let to = v > .6 ? atan2(vy[i], vx[i]) : a[i]; if (face !== null) { const t = max(0, min(1, (v - 2.2) / 5)); to = t > 0 ? face + turn(to - face) * t : face; }
      const e = turn(to - a[i]), most = dt * (m === STARE ? 11 : 6 + v * .15); a[i] += max(-most, min(most, e * min(1, dt * 12)));
      const g = min(1, v / 5); gait[i] += (g - gait[i]) * min(1, dt * 9); step[i] = (step[i] + dt * (v > .3 ? .55 + v * .19 : 0)) % 1;
      nod[i] += ((v < 4 ? head : 0) - nod[i]) * min(1, dt * (m === STARE ? 14 : 5)); const l = gaze ? max(-1.25, min(1.25, turn(atan2(-dy, -dx) - a[i]))) : 0; look[i] += (l - look[i]) * min(1, dt * 11);
      if (vz[i] !== 0 || z[i] > 0) { z[i] += vz[i] * dt; vz[i] -= 26 * dt; hops++; if (z[i] <= 0) { z[i] = 0; vz[i] = 0; } }
    }
    if (dog.carried) dog.carried.apart = apart; this.moving = moving / n; this.alarm = alarm / n; this.hops = hops / n;
  }
}
export const turn = a => { a %= TAU; return a > PI ? a - TAU : a < -PI ? a + TAU : a; };
