// Learning to walk: a population of brains, the better half has the children (CMA-ES).
import { Body, PLANET } from './body.js';

const gauss = r => { let u, v, s; do { u = 2 * r() - 1; v = 2 * r() - 1; s = u * u + v * v; } while (s >= 1 || !s); return u * Math.sqrt(-2 * Math.log(s) / s); };
export const dice = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const PACE = .85; // about how fast a body should go, in planet units a second. Faster than that is hardly worth more
const LIMIT = 1.1, soft = p => LIMIT * Math.tanh(p / LIMIT);
export const brain = genes => genes.map(soft);

// Lets four brains try for some seconds. Gives a mark to each: how far it got, less for falling over, thrashing about and stopping halfway.
// push: a shove at the start and a lean, so that what is learned also works when things are not perfect.
export function trial(body, four, seconds, way, push = null, tumble = false, pose = null) {
  if (pose) body.pose(pose, Math.PI / 2); else body.stand(Math.PI / 2, .02); if (push) body.shove(...push); four.forEach((g, l) => body.think(l, brain(g)));
  const frames = Math.round(seconds * 60), third = Math.floor(frames / 3), a = [0, 0, 0, 0], last = [], gone = [0, 0, 0, 0], worst = [9, 9, 9, 9], before = [0, 0, 0, 0], up = [0, 0, 0, 0], tall = [0, 0, 0, 0], work = [0, 0, 0, 0], air = [0, 0, 0, 0], high = [0, 0, 0, 0], start = [];
  for (let l = 0; l < 4; l++) { last[l] = Math.PI / 2; start[l] = 0; }
  for (let f = 1; f <= frames; f++) {
    body.frame();
    for (let l = 0; l < 4; l++) {
      const x = body.get('cx', 0, l), y = body.get('cy', 0, l), t = Math.atan2(y, x); let d = last[l] - t; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; last[l] = t; gone[l] += d * PLANET;
      const h = Math.hypot(x, y) - PLANET; if (f === 1) start[l] = h; tall[l] += Math.min(1, h / start[l]); high[l] += Math.max(0, h / start[l] - 1.15); if (body.get('load', 0, l) === 0) air[l]++; up[l] += body.get('tiltc', 0, l); work[l] += body.get('work', 0, l);
      if (f % third === 0) { const leg = (gone[l] - before[l]) * way; worst[l] = Math.min(worst[l], leg); before[l] = gone[l]; }
    }
    if (f === third && Math.max(...gone.map(g => g * way)) < .02) return four.map((_, l) => ({ mark: gone[l] * way * .2 - .5, gone: gone[l], up: 0, tall: 0, work: 0 }));
  }
  return four.map((_, l) => {
    const g = gone[l] * way, u = Math.max(0, up[l] / frames), h = tall[l] / frames, w = work[l] / frames, a = air[l] / frames, v = (.3 * g + .7 * Math.max(0, worst[l]) * 3) / seconds, pace = v < PACE ? v / PACE : 1 + .15 * Math.log(v / PACE);
    const mark = Number.isFinite(g) ? pace * (tumble ? .6 : .1 + .9 * u ** 3) * (.2 + .8 * h * h) * (1 - .6 * a) - .03 * w - .5 * high[l] / frames : -9;
    return { mark, gone: g, up: u, tall: h, work: w };
  });
}

export class Evolution {
  constructor(n, seed, sigma = .45, lambda = 16) {
    this.n = n; this.r = dice(seed); this.lambda = lambda; const mu = this.mu = lambda >> 1; let w = Array.from({ length: mu }, (_, i) => Math.log(mu + .5) - Math.log(i + 1)); const t = w.reduce((a, b) => a + b); this.w = w = w.map(q => q / t);
    const m = this.me = 1 / w.reduce((a, b) => a + b * b, 0); this.cs = (m + 2) / (n + m + 5); this.ds = 1 + 2 * Math.max(0, Math.sqrt((m - 1) / (n + 1)) - 1) + this.cs; this.cc = (4 + m / n) / (n + 4 + 2 * m / n);
    // only the diagonal, which learns fast enough to watch
    const sep = (n + 2) / 3; this.c1 = Math.min(1, sep * 2 / ((n + 1.3) ** 2 + m)); this.cm = Math.min(1 - this.c1, sep * 2 * (m - 2 + 1 / m) / ((n + 2) ** 2 + m)); this.chi = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
    this.mean = new Float64Array(n); this.ps = new Float64Array(n); this.pc = new Float64Array(n); this.C = new Float64Array(n).fill(1); this.sigma = sigma; this.age = 0;
  }
  children() { return this.now = Array.from({ length: this.lambda }, () => Array.from(this.mean, (m, i) => m + this.sigma * Math.sqrt(this.C[i]) * gauss(this.r))); }
  learn(marks) {
    const { n, mu, w, me, cs, cc, c1, cm, mean, ps, pc, C } = this, order = marks.map((_, i) => i).sort((a, b) => marks[b] - marks[a]), old = mean.slice(); this.age++;
    mean.fill(0); for (let k = 0; k < mu; k++) for (let i = 0; i < n; i++) mean[i] += w[k] * this.now[order[k]][i];
    let len = 0; for (let i = 0; i < n; i++) { const y = (mean[i] - old[i]) / this.sigma; ps[i] = (1 - cs) * ps[i] + Math.sqrt(cs * (2 - cs) * me) * y / Math.sqrt(C[i]); len += ps[i] ** 2; } len = Math.sqrt(len);
    const h = len / Math.sqrt(1 - (1 - cs) ** (2 * this.age)) < (1.4 + 2 / (n + 1)) * this.chi ? 1 : 0;
    for (let i = 0; i < n; i++) { pc[i] = (1 - cc) * pc[i] + h * Math.sqrt(cc * (2 - cc) * me) * (mean[i] - old[i]) / this.sigma; let s = 0; for (let k = 0; k < mu; k++) s += w[k] * ((this.now[order[k]][i] - old[i]) / this.sigma) ** 2; C[i] = (1 - c1 - cm) * C[i] + c1 * (pc[i] ** 2 + (1 - h) * cc * (2 - cc) * C[i]) + cm * s; }
    this.sigma *= Math.exp(Math.min(1, (cs / this.ds) * (len / this.chi - 1))); return order;
  }
}

// Learns one body. Yields after every generation, so that the caller can show it, or stop it.
// It starts out in four schools: to the right or to the left, on its feet or head over heels. The best school goes on.
// `pose` is where to start from, when that is not standing up. `clock` and `patience` (ms) end it early on slow machines.
export function* learn(plan, beat, seed, budget = 2600, pose = null, clock = null, patience = 6000) {
  const body = new Body(plan, beat), n = plan.nerves * 4, r = dice(seed), pops = [[1, false], [-1, false], [1, true], [-1, true]].map(([way, tumble], k) => ({ way, tumble, e: new Evolution(n, seed * 7 + k), top: -99, kept: [] }));
  let tried = 0, round = 0; const began = clock?.() ?? 0, done = () => Math.max(tried / budget, clock ? (clock() - began) / patience : 0); const push = k => [(r() - .5) * .8 * k, (r() - .5) * .8 * k, (r() - .5) * .3 * k];
  const go = (p, seconds, shove) => {
    const kids = p.e.children(), marks = [], all = []; for (let i = 0; i < kids.length; i += 4) for (const q of trial(body, kids.slice(i, i + 4), seconds, p.way, shove, p.tumble, pose)) { marks.push(q.mark); all.push(q); }
    tried += kids.length; const order = p.e.learn(marks); p.top = Math.max(p.top * .98, marks[order[0]]); p.kept.push(kids[order[0]]); if (p.kept.length > 7) p.kept.shift(); return { way: p.way, kids: order.map(i => brain(kids[i])), marks: order.map(i => marks[i]), gone: order.map(i => all[i].gone) };
  };
  for (; done() < .3; round++) for (const p of pops) if (round < 5 || !p.tumble) yield { round, tried, ...go(p, 3, null) };
  let p = pops.reduce((a, b) => b.top * (b.tumble ? .7 : 1) > a.top ? b : a);
  for (; done() < 1; round++) yield { round, tried, ...go(p, 4.5, round % 3 ? push(Math.min(1, done() * 1.4)) : null) };
  // The final exam: the average of what was learned against the last best ones, over a longer time, in four different weathers.
  const eight = [Array.from(p.e.mean), ...p.kept], sum = eight.map(() => 0), pace = eight.map(() => 0); for (let k = 0; k < 4; k++) { const w = k ? push(1) : null; for (let i = 0; i < 8; i += 4) trial(body, eight.slice(i, i + 4), 8, p.way, w, p.tumble, pose).forEach((q, l) => { sum[i + l] += q.mark / 4; pace[i + l] += q.gone / 32; }); }
  const w = sum.indexOf(Math.max(...sum)); body.drop(); return { brain: brain(eight[w]), way: p.way, tumble: p.tumble, mark: sum[w], pace: pace[w], tried };
}
