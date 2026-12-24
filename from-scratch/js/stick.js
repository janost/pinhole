// The wooden stick that comes with scratch paper. One lies in the visitor's hand, the other in somebody else's.
export class Stick {
  constructor(el, canvas) { this.el = el; this.canvas = canvas; this.up = 1; this.show = 0; this.x = this.y = 0; this.lean = 0; }
  // x, y is where the point is, in CSS pixels
  put(x, y, down, here, dt) {
    const e = 1 - Math.exp(-dt * 22), vx = (x - this.x) / Math.max(dt, .004); this.x = x; this.y = y; this.up += ((down ? 0 : 1) - this.up) * e; this.show += ((here ? 1 : 0) - this.show) * (1 - Math.exp(-dt * 9)); this.lean += (Math.max(-9, Math.min(9, vx * .012)) - this.lean) * (1 - Math.exp(-dt * 8));
    const s = this.el.style; if (this.show < .02) { if (s.visibility !== 'hidden') s.visibility = 'hidden'; return; } s.visibility = 'visible'; s.opacity = this.show.toFixed(3);
    s.transform = `translate3d(${x.toFixed(1)}px,${(y - this.up * 7).toFixed(1)}px,0) rotate(${(34 + this.lean).toFixed(2)}deg)`; s.setProperty('--up', this.up.toFixed(3));
  }
}
