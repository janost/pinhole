// Driving, the night's route, and rune coverage. No rendering here, so it can run headless.
'use strict';

const shoreR = (a) => 110 + 6 * Math.sin(a * 2 + 1) + 4 * Math.sin(a * 3 + 2.1) + 2.5 * Math.sin(a * 5 + .7);

// The gritter, in the frame of whichever side it is on. Forward is (sin yaw, cos yaw).
class Truck {
  constructor() { Object.assign(this, { x: 0, z: 0, y: 0, yaw: 0, vx: 0, vz: 0, steer: 0, speed: 0, gas: 0, pitch: 0, roll: 0, tumble: 0, wheel: 0, spin: 0, leanV: 0, bobV: 0 }); }
  drive(dt, steer, gas, side, wet) {
    this.steer += (steer - this.steer) * Math.min(1, dt * 7);
    this.gas = gas;
    const f = [Math.sin(this.yaw), Math.cos(this.yaw)], top = 17.5;
    const fwd = this.vx * f[0] + this.vz * f[1];
    this.yaw = wrapPi(this.yaw + this.steer * 1.62 * dt * clamp(Math.abs(fwd) / 5) * Math.sign(fwd || 1));
    const acc = gas > 0 ? 11 * gas * (1 - fwd / top) : gas < 0 ? -9 * (1 + Math.min(0, fwd) / 6) : -fwd * .9;
    const g = [Math.sin(this.yaw), Math.cos(this.yaw)];
    this.vx += g[0] * acc * dt; this.vz += g[1] * acc * dt;
    // tyres (or the hull) bleed sideways speed; ice lets the tail hang out a little
    const lat = this.vx * g[1] - this.vz * g[0], grip = Math.min(1, dt * (wet ? 2.2 : 3.6));
    this.vx -= g[1] * lat * grip; this.vz += g[0] * lat * grip;
    // stay on the loch; the shore is in world coordinates
    const r = Math.hypot(this.x, this.z), lim = shoreR(Math.atan2(this.z, side * this.x)) - 9;
    if (r > lim) { const nx = this.x / r, nz = this.z / r, o = this.vx * nx + this.vz * nz; const k = Math.min(1, (r - lim) * .35); if (o > 0) { this.vx -= nx * o * k * 1.3; this.vz -= nz * o * k * 1.3; } this.x -= nx * (r - lim) * dt * 2.5; this.z -= nz * (r - lim) * dt * 2.5; }
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.speed = Math.hypot(this.vx, this.vz);
    this.wheel += fwd * dt / .52;
    const lean = clamp(-this.steer * this.speed * .0055, -.12, .12), nose = clamp(-acc * .0032, -.05, .05);
    this.leanV += ((lean - this.roll) * 90 - this.leanV * 9) * dt; this.roll += this.leanV * dt;
    this.pitch += (nose - this.pitch) * Math.min(1, dt * 5);
  }
  point(ahead, right = 0) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return [this.x + s * ahead - c * right, this.z + c * ahead + s * right]; }
}

const REACH = 5.4; // the spinner's working radius for coverage, metres

class Job {
  constructor(rune) {
    this.rune = rune; this.paths = runePaths(rune); this.samples = [];
    this.paths.forEach((p, stroke) => {
      let arc = 0;
      for (let i = 0; i < p.length - 1; i++) {
        const [a, b] = [p[i], p[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 3);
        for (let k = 0; k <= n; k++) this.samples.push({ x: lerp(a[0], b[0], k / n), z: lerp(a[1], b[1], k / n), stroke, seg: i, done: false, arc: arc + l * k / n });
        arc += l;
      }
    });
    this.count = 0; this.route = []; this.at = 0;
  }
  // Marks what the spinner reached; returns newly covered samples.
  cover(x, z) {
    const hit = [];
    for (const s of this.samples) if (!s.done && Math.hypot(s.x - x, s.z - z) < REACH) { s.done = true; this.count++; hit.push(s); }
    return hit;
  }
  get progress() { return this.count / this.samples.length; }
  get complete() { return this.progress > .965; }
  // Night shift: plan the nearest untreated straight, entering it from either end.
  plan(t) {
    const runs = []; let cur = null;
    for (const s of this.samples) {
      if (s.done) { cur = null; continue; }
      if (!cur || cur[0].stroke !== s.stroke || cur[0].seg !== s.seg) runs.push(cur = []);
      cur.push(s);
    }
    let best = null, bc = 1e9;
    for (const run of runs) for (const rev of [0, 1]) {
      const r = rev ? run.slice().reverse() : run, a = r[0], b = r[r.length - 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      const d = l > 1 ? [(b.x - a.x) / l, (b.z - a.z) / l] : [Math.sin(t.yaw), Math.cos(t.yaw)];
      const e = [a.x - d[0] * 15, a.z - d[1] * 15], to = Math.hypot(a.x - t.x, a.z - t.z);
      const turn = Math.abs(wrapPi(Math.atan2(a.x - t.x, a.z - t.z) - t.yaw)) + Math.abs(wrapPi(Math.atan2(d[0], d[1]) - (to > 6 ? Math.atan2(a.x - t.x, a.z - t.z) : t.yaw)));
      const cost = to + turn * 13 - Math.min(r.length, 6) * 2;
      if (cost < bc) { bc = cost; best = { r, d, e, to, turn }; }
    }
    if (!best) return;
    this.route = [];
    if (best.turn > .7 && best.to > 7) this.route.push({ x: best.e[0], z: best.e[1], near: 7 });
    for (const s of best.r) this.route.push({ x: s.x, z: s.z, near: 5.5 });
    const b = best.r[best.r.length - 1]; this.route.push({ x: b.x + best.d[0] * 7, z: b.z + best.d[1] * 7, near: 5.5 });
    this.at = 0; this.age = 0;
  }
  autopilot(t, dt) {
    this.age = (this.age || 0) + dt;
    if (this.at >= this.route.length || this.age > 22) this.plan(t);
    while (this.at < this.route.length && Math.hypot(this.route[this.at].x - t.x, this.route[this.at].z - t.z) < this.route[this.at].near) this.at++;
    const p = this.route[this.at]; if (!p) return [0, .6];
    const e = wrapPi(Math.atan2(p.x - t.x, p.z - t.z) - t.yaw), d = Math.hypot(p.x - t.x, p.z - t.z);
    // too tight to turn onto: ease off and swing round
    const hot = Math.abs(e) > .9 && d < 24;
    return [clamp(e * 2.6, -1, 1), hot ? (t.speed > 8 ? -.5 : .5) : Math.abs(e) > .5 ? .55 : 1];
  }
}
