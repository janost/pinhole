// The man: what fills each of his slots, and what his face is doing about it.
import { DIETS, DIET, ROLES } from './menu.js'; import { frame } from './anatomy.js';
import { sin, cos, min, max, abs, exp, hypot, floor, PI, mix, step, add, sub, dot, norm, qmul, qrot, qaxis, qpart, qaxes, qface } from './math.js';
const R = Object.fromEntries(ROLES.map((r, i) => [r, i])), NECK = [0, -1.25, -.15], HINGE = [0, -.10, -.02], X = [1, 0, 0];
/** The slots, unpacked once and shared by every copy of him. */
export function readSlots(f) {
  const out = [];
  for (let i = 0; i < f.length; i += 14) { const p = [...f.slice(i, i + 3)], [r, role, jaw, head, seed] = f.slice(i + 9, i + 14); out.push({ p, n: [...f.slice(i + 3, i + 6)], t: [...f.slice(i + 6, i + 9)], r, role, jaw, head, seed, side: p[0] < 0 ? -1 : 1, far: hypot(p[0], p[1] + .62, p[2] - .9), odd: (seed * 7919) % 1 }); }
  return out;
}
export class Man {
  constructor(slots, diet) {
    this.slots = slots; this.fill = slots.map(() => null); this.fever = 0; this.gen = 0;
    // face: everything here is eased towards `want` each frame
    this.face = { open: 0, side: 0, brow: 0, frown: 0, blink: 0, smile: 0, puffL: 0, puffR: 0, lick: 0, squint: 0, yaw: 0, pitch: 0, roll: 0, lean: 0 };
    this.look = [0, 0, 8]; this.gulp = -1; this.t = 0; this.shake = 0; this.nextBlink = 1.5; this.blinkT = 9;
    if (diet) slots.forEach((s, i) => { this.fill[i] = this.make(i, diet); this.fill[i].g = 1; });
  }
  /** Picks what goes in a slot on a given diet. */
  make(i, diet) {
    const s = this.slots[i], role = ROLES[s.role], D = DIETS[diet]; let spec = D.roles[role], names = spec[0].split(' '), k = names[floor(s.seed * 97 + s.odd * 13) % names.length], eye = role === 'eye';
    // With a temperature, some of him looks back.
    if (!eye && 'big mid hairBig chestBig chestMid crown'.includes(role) && s.odd < this.fever * .16 && diet !== 'himself' && diet !== 'orchard') { spec = D.roles.eye; k = spec[0]; eye = true; }
    const dye = k === 'him' ? this.make(i, 'orchard').kind : null, F = frame(s, spec), hue = (s.odd - .5) * ({ electric: 5.4, garden: 1.1, sweets: 1.4, people: .30, you: 0, tea: .1, clocks: .25 }[diet] ?? .24);
    // Small hims stand up straight and face the front, or nobody could tell.
    const q = k === 'him' ? qface([s.n[0] * .55, s.n[1] * .35, max(.6, s.n[2])], [s.t[0] * s.side * .12 * s.side, 1, 0]) : qaxes(F.x, F.y, F.z);
    return { diet, kind: k, eye, dye, q, s: F.s, hue, lum: eye ? 1.35 : .88 + .24 * s.seed, g: 0, v: 0, at: 0 };
  }
  get headQ() { const f = this.face; return qmul(qaxis([0, 1, 0], f.yaw), qmul(qaxis(X, f.pitch), qaxis([0, 0, 1], f.roll))); }
  /** Moves a point of him the way his face moves it. */
  bend(p, jaw, head, hq) {
    let [x, y, z] = p;
    if (jaw > .001) { const a = this.jawAngle * jaw, c = cos(a), s = sin(a), b = y - HINGE[1], d = z - HINGE[2]; x += this.face.side * .05 * jaw; y = b * c - d * s + HINGE[1]; z = b * s + d * c + HINGE[2]; }
    if (head > .001) { const q = qrot(hq, [x - NECK[0], y - NECK[1], z - NECK[2]]); x = mix(x, q[0] + NECK[0], head); y = mix(y, q[1] + NECK[1], head); z = mix(z, q[2] + NECK[2], head); }
    return [x, y, z];
  }
  get jawAngle() { return this.face.open * .40; }
  mouth() { return this.bend([0, -.63 - this.face.open * .10, .84], 0, 1, this.headQ); }
  /** One step: easing, blinking, growing. `want` holds the expression the story asks for. */
  update(dt, want, target) {
    const f = this.face; this.t += dt;
    for (const k in f) if (k !== 'blink' && want[k] !== undefined) f[k] += (want[k] - f[k]) * (1 - exp(-dt * (k === 'open' || k === 'side' ? 22 : k === 'yaw' || k === 'pitch' || k === 'roll' ? 5 : 11)));
    this.nextBlink -= dt; if (this.nextBlink < 0) { this.blinkT = 0; this.nextBlink = 1.6 + Math.random() * 4; } this.blinkT += dt;
    f.blink = max(this.blinkT < .22 ? sin(PI * this.blinkT / .22) : 0, want.shut || 0);
    for (let i = 0; i < 3; i++) this.look[i] += (target[i] - this.look[i]) * (1 - exp(-dt * 14));
    if (this.gulp >= 0) { this.gulp += dt; if (this.gulp > 1.6) this.gulp = -1; }
    for (const o of this.fill) if (o && (o.g !== 1 || o.v !== 0)) { if (o.at > 0) { o.at -= dt; if (o.at > 0) continue; o.fall = o.was; o.was = null; } const n = dt > .02 ? 3 : 2, h = dt / n; for (let k = 0; k < n; k++) { o.v += ((1 - o.g) * 210 - o.v * 13) * h; o.g += o.v * h; } if (abs(1 - o.g) < .002 && abs(o.v) < .02) { o.g = 1; o.v = 0; } }
  }
  /** Where everything is this instant. base is {p, q, s} for a him that is part of something bigger. */
  draw(emit, base, skip = -1) {
    const f = this.face, hq = this.headQ, T = this.t, fev = this.fever, act = f.open, eyeTo = this.look, breath = sin(T * 1.5) * .5 + .5;
    for (let i = 0; i < this.slots.length; i++) {
      let o = this.fill[i]; const s = this.slots[i]; if (o && o.at > 0) o = o.was; if (!o || o.g <= .01 && !o.fall || skip === s.role) continue;
      let p = s.p, q = o.q, size = o.s * max(0, o.g), dx = 0, dy = 0, dz = 0, tilt = 0; const role = s.role;
      if (role === R.lidU) { const c = max(f.blink, f.squint * .55); dy = -.155 * c + f.brow * .02; dz = .05 * sin(PI * min(1, c)) + .035 * c; tilt = .5 * c; }
      else if (role === R.lidL) { dy = .05 * max(f.blink, f.squint); }
      else if (role === R.brow) { dy = f.brow * .10 - f.frown * .05; dx = -s.side * f.frown * .05; q = qmul(qaxis([0, 0, 1], s.side * (f.brow * .10 - f.frown * .30)), q); }
      else if (role === R.lipU) { dy = f.smile * .05 + act * .02; dx = s.side * f.smile * .05; q = qmul(qaxis([0, 0, 1], s.side * f.smile * .35), q); }
      else if (role === R.lipL) { dy = -f.smile * .02; dz = .02 * f.smile; }
      else if (role === R.tache) { dy = act * .03 + f.smile * .05 + .012 * sin(T * 9) * act; q = qmul(qaxis([0, 0, 1], s.side * (f.smile * .28 + sin(T * 13) * .08 * min(1, this.shake))), q); }
      else if (role === R.cheek) { const u = s.side > 0 ? f.puffR : f.puffL; dx = s.side * .10 * u; dz = .08 * u; dy = f.smile * .05; size *= 1 + .18 * u; }
      else if (role === R.tongue) { dz = f.lick * .42; dy = f.lick * .10; }
      else if (role === R.nose) { dy = f.smile * .015; q = qmul(qaxis([0, 0, 1], .05 * sin(T * 17) * min(1, this.shake)), q); }
      else if (role === R.nostril) size *= 1 + .16 * f.brow;
      if (dx || dy || dz) p = [p[0] + dx, p[1] + dy, p[2] + dz];
      // Swallowing is a bulge that goes down the neck and out across the chest.
      if (this.gulp >= 0) { const y = -.9 - this.gulp * 1.5, b = exp(-(((p[1] - y) * 4) ** 2)) * step(1.6, 1.1, this.gulp); if (b > .01) { p = add(p, s.n, b * .20); size *= 1 + b * .25; } }
      if (s.head < .5) p = add(p, s.n, breath * .022);
      if (this.shake > .01) { const a = T * 31 + s.seed * 99; p = [p[0] + sin(a) * .010 * this.shake, p[1] + cos(a * 1.3) * .012 * this.shake * (1 + s.jaw), p[2]]; }
      if (fev > .01) { const w = sin(s.far * 5.2 - T * 2.6 + s.odd * .8), m = fev * (role < 10 ? 1 : .35); p = add(p, s.n, w * .055 * m); size *= 1 + w * .13 * m; q = qmul(qaxis(s.n, w * .35 * m * (s.odd - .5) * 2), q); if (this.gen > 1) p = add(p, [sin(T * .7 + s.seed * 40), cos(T * .6 + s.seed * 70), 0], .028 * min(4, this.gen - 1)); }
      p = this.bend(p, s.jaw, s.head, hq);
      if (o.eye && o.g > .3) { // eyes are aimed, not placed
        const n0 = qrot(hq, s.n), d = norm(sub(eyeTo, p)), a = max(0, dot(n0, d)), g = norm(add([n0[0] * .55, n0[1] * .55, n0[2] * .55], d, .35 + a * 1.2)); q = role === R.eye || o.diet !== 'people' ? qface(g) : qface(g); if (role === R.eye) p = add(p, g, o.diet === 'himself' ? .09 : .01);
      } else { if (s.jaw > .01) q = qmul(qaxis(X, this.jawAngle * s.jaw), q); if (s.head > .01) q = qmul(s.head > .99 ? hq : qpart(hq, s.head), q); }
      if (tilt) q = qmul(qaxis(X, tilt), q);
      if (o.g !== 1) { size = max(size, .001); p = add(p, s.n, (min(o.g, 1) - 1) * .12); }
      if (base) { p = add(base.p, qrot(base.q, p), base.s); q = qmul(base.q, q); size *= base.s; }
      if (o.fall) { this.fell?.(o.fall, p, q, s); o.fall = null; } emit(o.kind, p, q, size, o.hue, o.lum, s.odd, o.dye);
    }
  }
  /** Out with the old, from the chest up, and in with the new. A few of the old things stay: he never quite gets over them. */
  become(diet, share) {
    this.slots.forEach((s, i) => {
      const was = this.fill[i]; if (s.role < 10 && s.odd > share && was) return;
      const o = this.make(i, diet); o.was = was && was.at > 0 ? was.was : was; o.at = .02 + (s.p[1] < -1 ? max(0, -1 - s.p[1]) * .30 : .30 + s.far * .62) + s.seed * .22; this.fill[i] = o;
    });
  }
  /** What he is made of now, most of it first. */
  recipe() { const c = {}; this.fill.forEach((o, i) => { if (o) c[o.diet] = (c[o.diet] || 0) + this.slots[i].r ** 2; }); const t = Object.values(c).reduce((a, b) => a + b, 0); return Object.entries(c).map(([d, v]) => [d, v / t]).sort((a, b) => b[1] - a[1]); }
}
