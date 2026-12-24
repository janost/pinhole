// You: where you stand, where you look, and everything that can move you. When nothing does, you are exactly still.
import { PI, TAU, sin, cos, abs, min, max, hypot, sqrt, atan2, clamp, mix, ramp, chase, bend, lens } from './math.js';
import { height, WATER, wrap, fromStream } from './wood.js';
import { Line, around } from './trails.js';
const EYE = 1.18; // sitting height, for whoever is sitting

export class Walker {
  constructor(all, el, { onFoot, onInput }) {
    this.all = all; this.onFoot = onFoot; this.x = 10; this.z = 60; this.yaw = 0; this.v = 0; this.turn = 0; this.lean = [0, 0]; this.leanTo = [0, 0]; this.bob = 0; this.went = 0; this.owed = [0, 0]; this.paid = [0, 0]; this.down = 1; this.keys = new Set(); this.speed = 0; this.auto = null; this.y = EYE + height(10, 60);
    // the first few steps are taken for you: along the stream, across it, and into a glade
    const line = new Line(around(all, [[-.6, 53.9], [1.6, 54.1], [4, 54.4], [6, 55.6], [7.6, 57.2], [9, 58.8], [10.2, 60.2]], .75)), p = line.at(.2); this.auto = { line, s: .2, on: false, end: 1.25 }; [this.x, this.z, this.yaw] = p; this.y = EYE + max(height(p[0], p[1]), WATER - .25);
    const used = e => { this.used = true; if (this.auto) this.auto = null; onInput?.(e); };
    addEventListener('wheel', e => { e.preventDefault(); const u = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1; used('wheel'); this.owe(e.deltaY * u * .0042, e.deltaX * u * .0016); }, { passive: false });
    const walk = { ArrowUp: 1, KeyW: 1, ArrowDown: 1, KeyS: 1, ArrowLeft: 1, KeyA: 1, ArrowRight: 1, KeyD: 1 }; addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || !walk[e.code]) return; e.preventDefault(); this.keys.add(e.code); used('key'); }); addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    let held = null, lastTap = 0; el.addEventListener('pointerdown', e => { if (held || e.button) return; held = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { el.setPointerCapture(e.pointerId); } catch {} });
    addEventListener('pointermove', e => { if (held && e.pointerId === held.id) { const dx = e.clientX - held.x, dy = e.clientY - held.y, k = 1 / min(innerWidth, innerHeight); held.x = e.clientX; held.y = e.clientY; if (dx || dy) { used('drag'); this.owe(-dy * k * 5, -dx * k * 1.9); } } else if (e.pointerType !== 'touch') { this.leanTo = [clamp(e.clientX / innerWidth * 2 - 1, -1, 1), clamp(1 - e.clientY / innerHeight * 2, -1, 1)]; } });
    const up = e => { if (held && e.pointerId === held.id) held = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  owe(metres, angle) { this.owed[0] = clamp(this.owed[0] + metres, -5, 5); this.owed[1] = clamp(this.owed[1] + angle, -1.6, 1.6); }
  thud(amp) { this.jolt = { t: 0, amp }; }
  /** Moves you on by dt and returns what you see from there. */
  step(dt, aspect) {
    const has = (...k) => k.some(c => this.keys.has(c)), x0 = this.x, z0 = this.z, yaw0 = this.yaw;
    if (this.auto?.on) { const A = this.auto, left = A.line.long - A.s; this.v = chase(this.v, 1.5 * clamp(left / 1.3, .0, 1), 2.2, dt); if (left < .05 || this.v < .03 && A.s > 1) { this.auto = null; this.v = 0; } else { A.s += this.v * dt; const p = A.line.at(A.s); this.x = p[0]; this.z = p[1]; const to = mix(p[2], A.end, ramp(4.5, 1.5, left)); this.yaw += bend(to, this.yaw) * (1 - Math.exp(-dt * 1.6)) * clamp(this.v * 1.4); } }
    else {
      const want = (has('ArrowUp', 'KeyW') - has('ArrowDown', 'KeyS')) * 1.45, wt = (has('ArrowRight', 'KeyD') - has('ArrowLeft', 'KeyA')) * .85, O = this.owed, P = this.paid;
      // scrolling and dragging run up a debt in metres and in angle, and it is always paid in full, however small the pushes were
      for (const [i, top, low] of [[0, 2.3, .002], [1, 1.5, .001]]) { P[i] = chase(P[i], clamp(O[i] * 3.6, -top, top), 9, dt); O[i] -= P[i] * dt; if (abs(O[i]) < low && abs(P[i]) < low * 6) O[i] = P[i] = 0; }
      this.walk = chase(this.walk || 0, want, 6, dt); this.swing = chase(this.swing || 0, wt, 8, dt); if (!want && abs(this.walk) < .025) this.walk = 0; if (!wt && abs(this.swing) < .008) this.swing = 0; this.v = this.walk + P[0]; this.turn = this.swing + P[1]; this.yaw += this.turn * dt; this.x += cos(this.yaw) * this.v * dt; this.z += sin(this.yaw) * this.v * dt;
      if (this.v) for (const t of this.all) if (t.r) { const dx = wrap(this.x - t.x), dz = wrap(this.z - t.z), d = hypot(dx, dz) || .01, gap = t.r + .42 - d; if (gap > 0) { this.x += dx / d * gap * min(1, dt * 14); this.z += dz / d * gap * min(1, dt * 14); } }
    }
    if (this.down && (this.v || !this.auto)) this.down = max(0, this.down - dt * .22);
    const go = hypot(this.x - x0, this.z - z0); this.went += go; if (go) { const f = Math.floor(this.went / .68); if (f !== this.foot) { this.foot = f; this.onFoot?.(abs(fromStream(this.x, this.z)) < 1.9); } }
    const gy = max(height(this.x, this.z), WATER - .25) + EYE; if (go) this.y = chase(this.y, gy, 9, dt); this.bob = go ? chase(this.bob, min(1, go / dt), 5, dt) : this.bob;
    // the mouse leans you to one side while you keep looking at the same spot, seven metres off: near things go one way and far things the other
    const L = this.lean, T = this.leanTo; for (const i of [0, 1]) { const d = T[i] - L[i]; L[i] = abs(d) < .0025 ? L[i] : L[i] + d * (1 - Math.exp(-dt * 5.5)); if (abs(T[i] - L[i]) < .0025) L[i] = T[i]; }
    const R = [-sin(this.yaw), cos(this.yaw)], side = L[0] * .7 + this.bob * .018 * sin(this.went / .68 * PI), eye = [this.x + R[0] * side, this.y + L[1] * .26 + this.bob * .022 * cos(this.went / .68 * TAU), this.z + R[1] * side], yaw = this.yaw - L[0] * .085, pitch = .01 - L[1] * .03 - .1 * this.down;
    const shift = this.last ? hypot(eye[0] - this.last[0], eye[2] - this.last[2]) / dt : 0; this.last = [...eye];
    // something heavy has put its foot down: for half a second everything shakes, and so for half a second you can see it
    let tip = 0; if (this.jolt) { const J = this.jolt, e = Math.exp(-J.t * 6) * J.amp; J.t += dt; if (J.t > .75) this.jolt = null; else { eye[1] += .055 * e * sin(J.t * 38); eye[0] += R[0] * .05 * e * sin(J.t * 27); eye[2] += R[1] * .05 * e * sin(J.t * 27); tip = .003 * e * sin(J.t * 33); } }
    const tall = aspect < 1, f = 1 / Math.tan((tall ? .5 : .385)), wide = aspect / f; this.speed = chase(this.speed, hypot(go / dt, abs(this.turn) * .8, 0), 12, dt); if (this.speed < .004) this.speed = 0;
    return { eye, yaw, pitch, wide, tall: 1 / f, speed: max(this.speed, shift * .35), vp: lens(eye, yaw, pitch + tip, f, aspect), x: this.x, z: this.z };
  }
}
