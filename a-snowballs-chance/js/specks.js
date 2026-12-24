// Sparks, steam and snow in the air. They live on the table like everything else: x, y, h.
const { random, sin, cos, PI, min, sqrt } = Math, some = (a, b) => a + (b - a) * random();
export function createSpecks(most = 850) {
  const list = [], add = o => { if (list.length < most) list.push({ vx: 0, vy: 0, vh: 0, fall: 0, slow: 1, grow: 0, a: random() * 7, w: 0, t: 1, kind: 0, fade: .5, ...o, long: o.t }); };
  const snow = (x, y, n, force = 1, h = .02) => { for (let i = 0; i < n; i++) { const a = random() * 2 * PI, v = some(.05, .55) * force, b = some(.55, 1); add({ x, y, h, vx: cos(a) * v, vy: sin(a) * v, vh: some(.15, .9) * force, fall: 2.6, slow: 1.2, size: some(.0022, .0070) * (.7 + force * .4), c: [.86 * b, .92 * b, b, 1], t: some(.35, .9), fade: .25, kind: 2, w: some(-9, 9) }); } };
  const steam = (x, y, n, size = .05, cold = false) => { for (let i = 0; i < n; i++) { const a = random() * 7, b = some(.10, .26), c = cold ? [.70, .85, 1.1] : [1, .90, .82]; add({ x: x + cos(a) * size * .5, y: y + sin(a) * size * .3, h: .02, vx: some(-.05, .05), vy: some(0, .06), vh: some(.10, .30), slow: .7, size: size * some(.5, 1), grow: size * .9, c: [c[0] * b, c[1] * b, c[2] * b, b * .85], t: some(.8, 1.9), fade: 1, kind: 1, in: .12, w: some(-.6, .6) }); } };
  const spark = (x, y, h, n, up = .3, c = [1.6, .62, .14, 0]) => { for (let i = 0; i < n; i++) { const k = some(.4, 1.2); add({ x: x + some(-.02, .02), y: y + some(-.01, .01), h, vx: some(-.10, .10), vy: some(-.05, .05), vh: up * some(.5, 1.4), fall: -.05, slow: .3, size: some(.0012, .0030), c: c.map(v => v * k), t: some(.8, 2.6), fade: .8, wind: some(.5, 2) }); } };
  const smoke = (x, y, size, dark = .30) => add({ x, y, h: .03, vx: some(-.015, .03), vy: .055, vh: .03, slow: 0, size: size * some(.7, 1.2), grow: size * .35, c: [.030, .022, .020, dark], t: some(4, 7), fade: 3, kind: 1, in: 1.6, w: some(-.15, .15) });
  const drop = (x, y, h, n = 1) => { for (let i = 0; i < n; i++) add({ x: x + some(-.012, .012), y: y + some(-.012, .012), h, vx: some(-.12, .12), vy: some(-.12, .12), vh: some(.1, .5), fall: 3, size: some(.0018, .0034), c: [.35, .5, .7, .6], t: .5, fade: .2 }); };
  function update(dt, t) {
    for (let i = list.length - 1; i >= 0; i--) { const s = list[i]; s.t -= dt; if (s.t <= 0) { list[i] = list[list.length - 1]; list.pop(); continue; } const k = Math.exp(-s.slow * dt); s.vx *= k; s.vy *= k; if (s.wind) s.vx += sin(t * 3 * s.wind + s.a) * dt * .25; s.vh = s.vh * (s.fall > 0 ? 1 : k) - s.fall * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.h += s.vh * dt; if (s.h < .002 && s.fall > 0) { s.h = .002; s.vh *= -.3; s.vx *= .6; s.vy *= .6; } s.size += s.grow * dt; s.a += s.w * dt; }
  }
  return { list, snow, steam, spark, smoke, drop, update };
}
