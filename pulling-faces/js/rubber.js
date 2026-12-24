// Skin. Every point of the mesh hangs on a spring from where it belongs and on springs from its neighbours. Bone holds tighter than cheek.
import { POINTS, EYES } from './mesh.js';
const BONE = [[0, 3.2, 2.2, .9], [0, 7, 4, .8], [3, 2.6, 1.6, .35], [-3, 2.6, 1.6, .35]]; // x, y, radius, how much

const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export class Skin {
  constructor(mesh) {
    this.mesh = mesh; this.u = new Float32Array(POINTS * 3); this.v = new Float32Array(POINTS * 3); this.hold = new Float32Array(POINTS); this.want = new Float32Array(POINTS * 3); this.grabs = new Map(); this.energy = 0;
    this.stiff = new Float32Array(POINTS); for (let i = 0; i < POINTS; i++) {
      if (i >= 478) { const r = (i - 478) / 36 | 0; this.stiff[i] = [420, 700, 2600, 1e5][r]; continue; }
      const x = mesh.V[i * 3] || 0, y = mesh.V[i * 3 + 1] || 0; let b = 0; for (const [bx, by, r, k] of BONE) b = Math.max(b, k * Math.exp(-((x - bx) ** 2 + (y - by) ** 2) / r / r)); this.stiff[i] = 330 + 700 * b;
    }
    const n = [], o = [0]; for (let i = 0; i < POINTS; i++) { n.push(...mesh.next[i]); o.push(n.length); } this.near = new Uint16Array(n); this.from = new Uint32Array(o);
  }
  // Takes hold round x, y. P is where all the points are now (x, y, z in fours). The two lips let go of each other.
  grab(id, x, y, P) {
    let best = 1e9, k = 0; for (let i = 0; i < 468; i++) { const d = (P[i * 4] - x) ** 2 + (P[i * 4 + 1] - y) ** 2 - P[i * 4 + 2] * .02; if (d < best) { best = d; k = i; } }
    const S = this.mesh.side, y0 = this.mesh.V[k * 3 + 1], x0 = this.mesh.V[k * 3], mouthy = Math.max(0, 1 - Math.hypot(x0, y0 + 4.6) / 4.2) > .1, side = mouthy ? S[k] : 0, w = new Float32Array(POINTS), R = 2.9;
    for (let i = 0; i < POINTS; i++) {
      if (i >= 468 && i < 478) continue; const d = Math.hypot(P[i * 4] - x, P[i * 4 + 1] - y) / R; let g = 1 - smooth(.42, 1.3, d); if (i >= 478 + 108) g = 0; else if (side && S[i] === -side) g *= .06 + .3 * Math.min(1, Math.max(0, d - .8)); w[i] = g > .004 ? g : 0;
    }
    for (const e of EYES) { const all = [...e.corners, ...e.upper, ...e.lower, ...e.over, ...e.under]; let m = 0; for (const i of all) m += w[i] / all.length; for (const i of all) w[i] = m; } // an eye goes along in one piece
    this.grabs.set(id, { w, x, y, dx: 0, dy: 0, k, side, lift: 0 }); return this.grabs.get(id);
  }
  pull(id, dx, dy) { const g = this.grabs.get(id); if (!g) return; const l = Math.hypot(dx, dy), m = l > 0 ? 11 * (1 - Math.exp(-l / 11)) / l : 0; g.dx = dx * m; g.dy = dy * m; g.lift = l * m * .35; }
  drop(id) { this.grabs.delete(id); }
  poke(x, y, P) { for (let i = 0; i < 478 + 72; i++) { const a = P[i * 4] - x, b = P[i * 4 + 1] - y, d = Math.hypot(a, b) + .3, g = Math.exp(-((d / 3) ** 2)); this.v[i * 3] += a / d * g * 75; this.v[i * 3 + 1] += b / d * g * 75; this.v[i * 3 + 2] -= g * 30; } }
  step(dt) {
    const { u, v, hold, want, stiff, near, from } = this; hold.fill(0); want.fill(0);
    for (const g of this.grabs.values()) for (let i = 0; i < POINTS; i++) { const w = g.w[i]; if (!w) continue; hold[i] += w; want[i * 3] += w * g.dx * w; want[i * 3 + 1] += w * g.dy * w; want[i * 3 + 2] += w * g.lift * w; }
    const N = Math.max(1, Math.min(12, Math.ceil(dt * 240))), h = dt / N, held = this.grabs.size > 0, damp = Math.exp(-h * (held ? 16 : 4)); let e = 0;
    for (let n = 0; n < N; n++) { for (let i = 0; i < 478 + 108; i++) { // first all the speeds, then all the places: anything else blows up
      if (i >= 468 && i < 478) continue; const a = from[i], b = from[i + 1], w = hold[i], o = i * 3;
      for (let c = 0; c < 3; c++) {
        let s = 0; for (let j = a; j < b; j++) s += u[near[j] * 3 + c]; const m = s / (b - a) - u[o + c], pull = w > 0 ? (want[o + c] / w - u[o + c]) * w * 9000 : 0;
        v[o + c] = (v[o + c] + h * (pull + 5200 * m - stiff[i] * u[o + c] * (1 - Math.min(1, w)))) * (w > .02 ? damp * Math.exp(-h * 60 * w) : damp);
      }
    } for (let i = 0; i < 586 * 3; i++) u[i] += h * v[i]; }
    for (let i = 0; i < 468 * 3; i++) e += u[i] * u[i] + v[i] * v[i] * .002; this.energy = e; return e;
  }
}
