// A drawing that came off the sheet: falls on the planet, thinks, walks, gets stuck and thinks again, and in the end sinks into the ground.
import { build } from './build.js';
import { Body, PLANET } from './body.js';
import { enrol } from './school.js';

export const SINK = 22; // seconds in which everything in the ground sinks to 1/e of its distance from the middle
const ECHO = .12, ECHOES = 5, WAVE = 1.05, GHOST = 2.3; // seconds between the after-images, how many, seconds between waves of ghosts, how long a ghost lives

const flat = plan => {
  const n = plan.skin.length, f = { n, x: new Float32Array(n), y: new Float32Array(n), i: new Uint8Array(n * 4), w: new Float32Array(n * 4) };
  plan.skin.forEach((s, k) => { f.x[k] = s[0]; f.y[k] = s[1]; for (let q = 0; q < 4; q++) { f.i[4 * k + q] = s[2 + 2 * q]; f.w[4 * k + q] = s[3 + 2 * q]; } }); return f;
};
const co = new Float32Array(80), si = new Float32Array(80), qx = new Float32Array(80), qy = new Float32Array(80);
// Where the fine line is, given where the points of the body are.
function skin(plan, f, body, lane, out) {
  const n = plan.x.length; for (let i = 0; i < n; i++) { qx[i] = body.get('x', i, lane); qy[i] = body.get('y', i, lane); co[i] = si[i] = 0; }
  for (const [i, j] of plan.bones) { const a = qx[j] - qx[i], b = qy[j] - qy[i], e = plan.x[j] - plan.x[i], g = plan.y[j] - plan.y[i], c = a * e + b * g, s = b * e - a * g; co[i] += c; si[i] += s; co[j] += c; si[j] += s; }
  for (let i = 0; i < n; i++) { const m = Math.hypot(co[i], si[i]) || 1; co[i] /= m; si[i] /= m; }
  for (let k = 0; k < f.n; k++) { let x = 0, y = 0; for (let q = 4 * k; q < 4 * k + 4; q++) { const w = f.w[q]; if (!w) continue; const i = f.i[q], e = f.x[k] - plan.x[i], g = f.y[k] - plan.y[i]; x += w * (qx[i] + co[i] * e - si[i] * g); y += w * (qy[i] + si[i] * e + co[i] * g); } out[2 * k] = x; out[2 * k + 1] = y; }
  return out;
}

export class Creature {
  // strokes are in pixels of the sheet, `see` turns those into places in the world
  constructor(strokes, size, see, angle, hue, mine, beat) {
    this.plan = build(strokes, size); this.flat = flat(this.plan); this.hue = hue; this.mine = mine; this.beat = beat; this.angle = angle; this.state = 'falling'; this.t = 0; this.age = 0; this.seed = Math.random() * 1000;
    const { from } = this.plan, [x, y] = see(from.x, from.y), [x1] = see(from.x + 1 / from.k, from.y); this.from = { x, y, scale: x1 - x };
    this.body = new Body(this.plan, beat); this.body.stand(angle, .015); this.now = new Float32Array(2 * this.flat.n); this.was = new Float32Array(2 * this.flat.n); this.rest = skin(this.plan, this.flat, this.body, 0, new Float32Array(2 * this.flat.n));
    let mx = 0, my = 0; for (let i = 0; i < this.body.n; i++) { mx += this.body.get('x', i, 0) / this.body.n; my += this.body.get('y', i, 0) / this.body.n; } this.to = { x: mx, y: my };
    this.fall(0); this.was.set(this.now); this.echoes = []; this.sinceEcho = 0; this.ghosts = []; this.wave = 0; this.touch = new Float32Array(this.body.n).fill(9); this.lastStep = 0; this.gone = 0; this.markAngle = angle; this.markTime = 0; this.tries = 0;
    this.study(null);
  }
  fall(t) { // from the sheet to the ground: a small hop towards you, then down, smaller and smaller
    const { x, y, scale } = this.from, e = t * t * (1.6 - .6 * t), hop = Math.sin(Math.min(1, t * 1.9) * Math.PI) * .22 * scale, g = scale * Math.pow(1 / scale, Math.min(1, e * 1.02)), turn = (this.angle - Math.PI / 2) * e + Math.sin(t * 9) * .16 * (1 - t) * t * 4, c = Math.cos(turn) * g, s = Math.sin(turn) * g, px = x + (this.to.x - x) * e, py = y + (this.to.y - y) * e + hop;
    const f = this.flat; for (let k = 0; k < f.n; k++) { this.now[2 * k] = px + f.x[k] * c - f.y[k] * s; this.now[2 * k + 1] = py + f.x[k] * s + f.y[k] * c; }
  }
  study(pose) { // the workers find out how to walk. What they try is shown as ghosts
    this.brain = null; this.lesson = null; this.pose = pose; this.rounds = 0; enrol(this.plan, this.beat, pose, this.mine, g => { this.lesson = g; this.rounds++; }, r => { this.brain = r; });
  }
  ghost(count) {
    const g = this.lesson; if (!g) return; const b = new Body(this.plan, this.beat); if (this.pose) b.pose(this.pose, this.angle); else b.stand(this.angle, .015); const n = g.kids.length;
    [0, Math.floor(n * .2), Math.floor(n * .5), n - 1].forEach((k, l) => b.think(l, g.kids[k])); this.ghosts.push({ body: b, t: 0, hue: count * .13, pts: [0, 1, 2, 3].map(() => new Float32Array(2 * this.flat.n)) });
  }
  // One sixtieth of a second. `beat` is true once every stride. tell(angle, strength, what) for every foot that comes down, print(angle, strength) for every one that is down,
  // thread(from, to, strength) for every part that moved over the ground.
  tick(beat, tell, print, thread) {
    const dt = 1 / 60; this.t += dt; this.age += dt; const swap = this.was; this.was = this.now; this.now = swap; const s = this.state;
    if (s === 'falling') { this.fall(Math.min(1, this.t / 1.05)); if (this.t >= 1.05) { this.state = 'thinking'; this.t = 0; this.wave = WAVE; tell(this.angle, 1.4, 'land'); } }
    else if (s === 'thinking') {
      const q = this.pose ? 0 : Math.max(0, 1 - this.t * 3.2) * Math.sin(this.t * 34) * .10, breathe = 1 + q + .012 * Math.sin(this.t * 7), c = Math.cos(this.angle), n = Math.sin(this.angle), gx = c * PLANET, gy = n * PLANET;
      for (let k = 0; k < this.flat.n; k++) { const x = this.rest[2 * k] - gx, y = this.rest[2 * k + 1] - gy, up = x * c + y * n, side = x * n - y * c; this.now[2 * k] = gx + c * up * breathe + n * side / breathe; this.now[2 * k + 1] = gy + n * up * breathe - c * side / breathe; }
      this.wave += dt; if (!this.brain && this.wave >= WAVE && this.lesson && this.ghosts.length < 4) { this.wave = 0; this.ghost(this.tries * 3 + this.ghosts.length); }
      if (this.brain && this.t > 1.2 && beat) { this.go(); tell(this.angle, 1, 'go'); } // on the beat, like everybody else
    }
    else if (s === 'walking' || s === 'resting') {
      this.body.frame(); skin(this.plan, this.flat, this.body, 0, this.now); this.feet(tell, print, thread); this.lastStep += dt; this.sinceEcho += dt; const a = Math.atan2(this.body.get('cy', 0, 0), this.body.get('cx', 0, 0)); let d = a - this.angle; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; this.angle = a; this.gone += d * PLANET;
      if (this.sinceEcho > ECHO) { this.sinceEcho = 0; const e = this.echoes.length >= ECHOES ? this.echoes.pop() : new Float32Array(2 * this.flat.n); e.set(this.now); this.echoes.unshift(e); }
      if (s === 'walking') { this.markTime += dt; if (this.markTime > 4) { const stuck = Math.abs(this.gone - this.markGone) < .5; this.markGone = this.gone; this.markTime = 0; if (stuck && !this.old) { this.state = 'resting'; this.t = 0; this.body.think(0, new Array(4 * this.plan.nerves).fill(0)); } } }
      else if (this.t > 1.1) { if (this.tries >= 4) { this.old = true; this.t = 0; } else { this.tries++; this.state = 'thinking'; this.t = 0; this.wave = WAVE; this.rest.set(this.now); this.study(this.body.keep()); } }
      if (!Number.isFinite(this.now[0])) this.dead = true;
    }
    else if (s === 'sinking') { const k = Math.exp(-dt / SINK); for (let i = 0; i < this.now.length; i++) this.now[i] = this.was[i] * k; this.deep = (this.deep ?? 1) * k; if (this.deep < .09) this.dead = true; for (let i = this.echoes.length; i--;) if (this.t > .1 * i) this.echoes.length = Math.min(this.echoes.length, i); }
    for (const g of this.ghosts) { g.t += dt; g.body.frame(); g.pts.forEach((p, l) => skin(this.plan, this.flat, g.body, l, p)); } while (this.ghosts.length && this.ghosts[0].t > GHOST) this.ghosts.shift().body.drop();
  }
  go() { const b = this.body; if (this.pose) b.pose(this.pose, this.angle); else b.stand(this.angle, .015); b.think(0, this.brain.brain); b.time = 0; this.state = 'walking'; this.t = 0; this.markGone = this.gone; this.markTime = 0; this.went = true; for (const g of this.ghosts) g.t = Math.max(g.t, GHOST - .7); }
  feet(tell, print, thread) {
    for (let i = 0; i < this.body.n; i++) { const a = Math.atan2(this.body.get('y', i, 0), this.body.get('x', i, 0)); if (this.over?.[i] !== undefined) thread(this.over[i], a, .34, this.hue + .1); (this.over ??= [])[i] = a; }
    for (let i = 0; i < this.body.n; i++) { const p = this.body.get('press', i, 0); if (p > 1.5e-5) { const a = Math.atan2(this.body.get('y', i, 0), this.body.get('x', i, 0)); print(a, Math.min(1, .35 + p * 300), this.hue); if (this.touch[i] > .14 && this.lastStep > .085) { tell(a, Math.min(1.2, .35 + p * 90), 'step'); this.lastStep = 0; } this.touch[i] = 0; } else this.touch[i] += 1 / 60; }
  }
  retire() { if (this.state === 'sinking') return; this.state = 'sinking'; this.t = 0; for (const g of this.ghosts) g.body.drop(); this.ghosts = []; this.body.drop(); this.body = null; }
  ghostStrength(g) { return Math.min(1, g.t * 5) * Math.min(1, Math.max(0, (GHOST - g.t) / .7)); }
}
