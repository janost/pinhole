// Where we are. Depth u counts halvings: at u the view is S0 / 2^u across. Everything else about the drive follows from u.
import { fix, num } from './fixed.js';

export const S0 = 1.02, R0 = 4;
export const START = { x: fix(-.72), y: 0n };
const PAN = 1.5;

export const scaleAt = u => S0 * 2 ** -u;
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A drive is a list of turnings. Each one leaves the last at u0 and heads for a house. */
export class Drive {
  constructor(start) { this.turns = []; this.start = start; }
  turn(u0, house, yawNow = this.start) {
    const c = this.centre(u0);
    while (this.turns.length && this.turns[this.turns.length - 1].u0 >= u0) this.turns.pop();
    // Turn round slowly on the way, one way or the other, so as to come in with the notch of the heart at the top.
    const end = Math.log2(S0 / (house.size * .098)), want = house.turn;
    const total = (end - u0) * .075 * (house.period % 2 ? 1 : -1);
    const yaw1 = want + Math.round((yawNow + total - want) / (2 * Math.PI)) * 2 * Math.PI;
    this.turns.push({ u0, house, end, dx: num(c.x - house.x), dy: num(c.y - house.y), yaw0: yawNow, yaw1 });
    return this;
  }
  at(u) { let t = null; for (const k of this.turns) if (!t || k.u0 <= u) t = k; return t; }
  get end() { return this.turns.length ? this.turns[this.turns.length - 1].end : 0; }
  get house() { return this.turns.length ? this.turns[this.turns.length - 1].house : null; }
  centre(u) {
    const t = this.at(u); if (!t) return START;
    const d = Math.max(0, u - t.u0), k = 2 ** (-PAN * d * d / (d + 1.2));
    return { x: t.house.x + fix(t.dx * k), y: t.house.y + fix(t.dy * k) };
  }
  yaw(u) { const t = this.at(u); if (!t) return this.start; const k = Math.min(1, Math.max(0, (u - t.u0) / (t.end - t.u0))); return t.yaw0 + (t.yaw1 - t.yaw0) * (k * k * (3 - 2 * k) * .5 + k * .5 * smooth(0, .1, k)); }
}
