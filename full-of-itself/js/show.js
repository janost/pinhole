// Until somebody takes over, the pointer moves by itself. It shows how the windows work, and then the windows go on on their own.

import { SCENES, ORDER, limb } from './scenes.js';
import { matrix } from './world.js';
import { at, mul } from './affine.js';
import { BAR, BUTTON } from './render.js';
import { curve } from './ink.js';

const ease = t => t * t * (3 - 2 * t), RAD = Math.PI / 180;

export class Show {
  /** stage has: world, camera, ink, colours(name, hue), hover (what the pointer is over), press(name) for sounds, pointer() for where to look, and calm (less movement). */
  constructor(stage) { Object.assign(this, stage); this.hand = [.25, .3]; this.next = 0; this.run = null; this.time = 0; }

  play(from) { this.run = from ?? this.all(); this.run.next(); }
  stop() { this.run = null; for (const w of this.world.slots) if (w) w.held = false; this.hover.fill(0, 2, 3); }
  tick(dt, time) { this.time = time; if (this.run?.next(dt).done) this.run = null; }

  *wait(s) { for (let t = 0; t < s;) t += yield; }
  *move(x, y, s) { const [a, b] = this.hand, bend = .12 * Math.hypot(x - a, y - b); for (let t = 0; t < 1;) { t = Math.min(1, t + (yield) / s); const k = ease(t), arc = Math.sin(Math.PI * k) * bend; this.hand = [a + (x - a) * k + arc * .4, b + (y - b) * k - arc]; } }

  /** Takes a window by its title bar or its corner and carries it to a new place, angle and size. */
  *drag(slot, goal, s, part = 'bar') {
    const { world, camera, hover } = this, w = world.slots[slot]; if (!w) return; const grip = part === 'bar' ? [.3 * world.wide, -1 - BAR / 2] : [world.wide * .985, .97];
    const place = () => at(mul(world.view, matrix(w.now)), ...grip); yield* this.move(...place(), .55); hover.set([slot, part === 'bar' ? 1 : 5, 1, 0]); yield* this.wait(.12);
    const from = { ...w.now }; w.held = true; this.press('take');
    for (let t = 0; t < 1 && w.held;) { t = Math.min(1, t + (yield) / s); const k = ease(t); for (const f in goal) w[f] = from[f] + ((typeof goal[f] === 'function' ? goal[f](t) : goal[f]) - from[f]) * (typeof goal[f] === 'function' ? 1 : k); Object.assign(w.now, { x: w.x, y: w.y, r: w.r, s: w.s }); this.hand = place(); }
    w.held = false; w.pace = 8; hover[2] = 0;
  }
  *click(slot, button) {
    const { world, hover } = this, w = world.slots[slot], p = () => at(mul(world.view, matrix(w.now)), -world.wide + BUTTON.x[button], -1 - BAR / 2);
    yield* this.move(...p(), .6); hover.set([slot, button + 2, 1, 0]); yield* this.wait(.2); this.press('click'); hover[2] = .3; yield* this.wait(.08); hover[2] = 0;
  }
  *draw({ points, width, taper, time: s }) {
    const { ink, world } = this, line = curve(points, Math.max(16, Math.round(s * 60))), pen = ink.begin(width, taper); let n = 0; const m = () => at(world.view, ...line[Math.min(n, line.length - 1)]);
    for (let t = 0; n < line.length;) { t += (yield) / s; const k = ease(Math.min(1, t)); while (n < line.length && n <= k * (line.length - 1) + 1e-6) { ink.add(pen, ...line[n], this.time); n++; } this.hand = m(); }
    ink.end(pen);
  }

  get tall() { return Math.min(1, (this.world.wide + .1) / 1.1); }

  /** Sends the windows to their places in an arrangement, and opens and closes as many as that takes. */
  arrange(scene, pace = 2.1) {
    const { world } = this, wide = world.wide, tight = Math.min(1, wide / 1.25), have = world.windows;
    (scene.grows ? scene.windows.map(w => limb(w, this.tall)) : scene.windows).forEach(([x, y, turn, s, step, m = 1], n) => {
      const goal = { x: x * (scene.fill ? wide : scene.grows ? 1 : tight), y, s, step, m, k: 1, l: 1 }; let slot = have[n]; if (slot === undefined) { slot = world.open({ ...goal, r: turn * RAD }); this.press('open'); }
      const w = world.slots[slot]; if (!w) return; const r = turn * RAD; Object.assign(w, goal, { held: false, pace: pace * (1 - .12 * n), r: r + Math.round((w.now.r - r) / (2 * Math.PI)) * 2 * Math.PI });
    });
    for (const n of have.slice(scene.windows.length)) world.close(n);
    world.swayWant = scene.sway ?? .01; this.camera.aim = [];
  }

  *scene(name) {
    const s = SCENES[name], { world, camera, ink } = this; this.name = name;
    if (ink.strokes.length) ink.wipe(this.time); world.holeWant = 0; world.frameWant = 1;
    camera.rest(.5); for (let t = 0; t < 3 && !camera.home;) t += yield;                    // first the window we are in becomes the desktop, so that everything can be seen to move
    this.colours(s.colours, s.hue, !!s.still); this.arrange(s);
    if (s.draw) {
      yield* this.wait(1.1); for (let t = 0; t < 4 && !camera.home;) t += yield; if (!camera.home) { camera.focus = []; world.view = [1, 0, 0, 1, 0, 0]; }
      const tight = Math.min(1, world.wide / 1.25), fit = ([x, y]) => s.grows ? [x * this.tall, 1 - (1 - y) * this.tall] : [x * tight, y];
      for (const o of s.draw) { const d = { ...o, width: o.width * (s.grows ? this.tall : 1), points: o.points.map(fit) }; yield* this.move(...at(world.view, ...d.points[0]), .32); yield* this.draw(d); }
      if (s.hole) { world.holeWant = 1; world.frameWant = 0; }
    } else yield* this.wait(1.2);
    yield* this.idle(s, s.fall ? 13 + (s.linger ?? 2) : 10);
    if (s.watch) for (const n of world.windows) world.slots[n].l = 1;
  }

  *idle(s, seconds) {
    const { world } = this, home = world.windows.map(n => [n, world.slots[n].x, world.slots[n].y]); let blink = 1.3, falling = false;
    for (let t = 0; t < seconds;) {
      const dt = yield; t += dt; if (s.fall && !falling && !this.calm && t > (s.linger ?? 2)) { falling = true; this.camera.fall(s.fall); } const u = this.time * .35, a = Math.min(1, t / 2);
      this.hand = [this.hand[0] + (world.wide * .62 * Math.sin(u * 1.3) - this.hand[0]) * dt * a, this.hand[1] + (.62 * Math.sin(u * 2.1 + 1) - this.hand[1]) * dt * a];
      if (s.watch) { const p = this.pointer(); for (const [n, x, y] of home) { const w = world.slots[n]; if (w) { w.pace = 9; w.x = x + s.watch * Math.max(-1.5, Math.min(1.5, p[0] - x)); w.y = y + s.watch * (p[1] - y); } } }
      if (s.blink && (blink -= dt) < 0 && (blink > -.5 || !falling && t < s.linger - 1)) { const shut = blink > -.11; for (const [n] of home) { const w = world.slots[n]; if (w) { w.pace = 26; w.l = shut ? .08 : 1; } } if (blink < -.5) blink = .9 + Math.random() * 2; }
    }
  }

  *all() {
    const { world, colours } = this; colours('dusk', .02); world.swayWant = .012; let dt = yield;
    const a = world.open({ x: 0, y: .02, r: 0, s: .86, step: .045 }); this.press('open'); yield* this.wait(1.1);
    const reach = Math.min(1, world.wide / 1.6); yield* this.drag(a, { x: t => .3 * reach * Math.sin(t * 2 * Math.PI) * (1 - t * .3), y: t => .02 + .13 * Math.sin(t * 4 * Math.PI) }, 2.1);
    yield* this.drag(a, { x: -.08, y: .1, r: 21 * RAD, s: .885 }, 1.5, 'corner');
    yield* this.click(a, 2); const b = world.open({ x: .3, y: -.1, r: 0, s: .3, step: .24 }); this.press('open'); yield* this.wait(.7);
    if (b >= 0) { yield* this.drag(b, { x: .62 * Math.min(1, world.wide / 1.25), y: -.3 }, .9); yield* this.drag(b, { r: -38 * RAD, s: .37 }, 1.1, 'corner'); }
    yield* this.wait(.5); yield* this.rest();
  }
  *rest() { for (;;) yield* this.scene(ORDER[this.next++ % ORDER.length]); }
}
