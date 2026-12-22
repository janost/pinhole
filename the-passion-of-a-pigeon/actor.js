// How a pigeon carries its head: it does not turn smoothly, it is simply looking somewhere else.
'use strict';

class Actor {
  constructor(bird) { this.b = bird; this.R = rng(Date.now() & 0xffff); this.reset(); }

  reset(yaw = 0, pitch = 0) {
    this.t = 0; this.next = 0.6; this.goal = [yaw, pitch, 0]; this.now = [yaw, pitch, 0];
    this.blinkAt = 1.4 + this.R() * 1.5; this.blinkFull = false; this.tween = 0;
  }

  /**
   * d: { yaw, pitch, roll: base attitude; range: how far glances stray; calm: slows the glances; heed: pointer interest;
   *      ptr: [x, y] in -1..1; lids: resting droop 0..1; noBlink }
   */
  step(dt, d) {
    const p = this.b.pose, R = this.R, rg = d.range ?? 0.22;
    this.t += dt;
    if (this.t > this.next) {
      const g = () => (R() - 0.5) * 2;
      this.glance = [g() * rg, g() * rg * 0.5, g() * rg * 0.7];
      if (R() < 0.25) this.glance = [0, 0, 0];
      this.next = this.t + (0.28 + R() * R() * 2.2) * (d.calm ?? 1);
    }
    const gl = this.glance || [0, 0, 0], h = d.heed ?? 0, ptr = d.ptr || [0, 0];
    const want = [(d.yaw || 0) + gl[0] - ptr[0] * h * 0.55, (d.pitch || 0) + gl[1] + ptr[1] * h * 0.32, (d.roll || 0) + gl[2]];
    // The goal itself only updates in little decisions, never continuously.
    for (let i = 0; i < 3; i++) if (Math.abs(want[i] - this.goal[i]) > 0.07) this.goal[i] = want[i];
    const k = 1 - Math.exp(-dt * (d.speed ?? 24));
    for (let i = 0; i < 3; i++) this.now[i] += (this.goal[i] - this.now[i]) * k;
    [p.yaw, p.pitch, p.roll] = this.now;
    p.breath = this.t * 4.2;

    let nict = 0, lids = d.lids ?? 0.07;
    if (!d.noBlink && this.t > this.blinkAt) {
      const u = (this.t - this.blinkAt) / 0.3;
      if (u < 1) { const w = Math.sin(u * Math.PI); nict = clamp(w * 1.35); if (this.blinkFull) lids = Math.max(lids, clamp(w * 1.5)); }
      else { this.blinkAt = this.t + 1.6 + R() * 3.4; this.blinkFull = R() < 0.45; }
    }
    p.nict[0] = p.nict[1] = nict; p.blink[0] = p.blink[1] = lids;
    p.pupil = 0.40 + 0.03 * Math.sin(this.t * 1.7) + 0.02 * Math.sin(this.t * 4.1);
  }

  blinkNow() { this.blinkAt = this.t; this.blinkFull = true; }
}
