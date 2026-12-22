// HOLD YOUR APPLAUSE, in foil letters. Each glyph is cut from strokes and inflated by the same solver as the Leader.
'use strict';

const Title = {
  GLYPH: (() => {
    const arc = (cx, cy, rx, ry, a0, a1, n = 9) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
    return {
      H: [[[0, 0], [0, 1]], [[.52, 0], [.52, 1]], [[0, .5], [.52, .5]]], O: [arc(.31, .5, .31, .5, 0, 360, 22)], L: [[[0, 1], [0, 0], [.44, 0]]],
      D: [[[0, 0], [0, 1], ...arc(.14, .5, .40, .5, 90, -90, 13), [0, 0]]], Y: [[[0, 1], [.29, .5], [.58, 1]], [[.29, .5], [.29, 0]]],
      U: [[[0, 1], [0, .28], ...arc(.27, .28, .27, .28, 180, 360, 10), [.54, 1]]], R: [[[0, 0], [0, 1], ...arc(.24, .75, .25, .25, 90, -90, 9), [0, .5]], [[.2, .5], [.52, 0]]],
      A: [[[0, 0], [.29, 1], [.58, 0]], [[.11, .32], [.47, .32]]], P: [[[0, 0], [0, 1], ...arc(.25, .74, .26, .26, 90, -90, 9), [0, .48]]],
      S: [[...arc(.25, .745, .25, .255, 35, 265, 12), ...arc(.25, .245, .255, .245, 85, -145, 12)]], E: [[[.45, 1], [0, 1], [0, 0], [.45, 0]], [[0, .5], [.38, .5]]],
    };
  })(),
  WIDTH: { H: .52, O: .62, L: .44, D: .54, Y: .58, U: .54, R: .52, A: .58, P: .51, S: .5, E: .45 },
  build() {
    this.foils = {}; const r0 = .135;
    for (const ch of 'HOLDYURAPSE') {
      const st = this.GLYPH[ch], sdf = (x, y) => { let d = 9; for (const pl of st) for (let i = 0; i + 1 < pl.length; i++) d = Math.min(d, S2.seg(x, y, pl[i][0], pl[i][1], pl[i + 1][0], pl[i + 1][1], r0)); return d; };
      const f = new Foil([{ ...cutPattern({ sdf, box: [-.16, -.16, this.WIDTH[ch] + .16, 1.16], h: .047 }), flange: .018 }]); f.gravity = 0; f.drag = 3; f.bend = .12; f.pressure = 0; f.p = 0; f.pU = 1 / (.866 * .047 * .047); f.age = 0; f.skin(); f.upload(); this.foils[ch] = f;
    }
    // Slots: 16 letters over two lines, in the air between you and the stage.
    this.slots = []; const line = (txt, y, size, gap) => { let w = 0; for (const c of txt) w += c === ' ' ? .42 : this.WIDTH[c] + gap; let x = -(w - gap) / 2; for (const c of txt) { if (c === ' ') { x += .42; continue; } this.slots.push({ c, x: (x + this.WIDTH[c] / 2) * size, y, size, w: this.WIDTH[c] }); x += this.WIDTH[c] + gap; } };
    line('HOLD YOUR', 7.75, 1.56, .36); line('APPLAUSE', 5.3, 1.86, .36);
    this.order = 'HOLDYURAPSE'; this.reset();
  },
  reset() { const R = rng(12); this.t = 0; this.gone = 0; this.slots.forEach((s, i) => { s.i = i; s.r = [R(), R(), R(), R(), R()]; s.rel = -1; }); for (const c in this.foils) { const f = this.foils[c]; f.p = 0; f.age = 0; f.done = false; } this.on = true; this.started = false; },
  // Lays every sheet flat again so a new house can inflate them.
  flatten() { for (const c in this.foils) { const f = this.foils[c]; for (let i = 0; i < f.n; i++) { f.pos[i * 3] = f.prev[i * 3] = f.rest0[i * 2]; f.pos[i * 3 + 1] = f.prev[i * 3 + 1] = f.rest0[i * 2 + 1]; f.pos[i * 3 + 2] = f.prev[i * 3 + 2] = f.side[i] * .007 + Math.sin(f.rest0[i * 2] * 9 + f.rest0[i * 2 + 1] * 6) * .03; } f.vCr.fill(0); f.skin(); f.upload(); } this.reset(); },
  // Lets every letter go at once, like untied balloons.
  release() { if (this.gone) return; this.gone = 1e-3; for (const s of this.slots) s.rel = -.04 - Math.pow(s.r[0], 1.3) * 1.7; },
  update(dt, budget = 3) {
    if (!this.on) return; this.t += dt; let n = 0; this.sound = 0;
    for (const [k, c] of [...this.order].entries()) { const f = this.foils[c]; if (f.done || this.t < .25 + k * .17 || n >= budget) continue; n++; const m = clamp(Math.round(dt * 420), 2, 9), q = m / 420; f.age += q; f.p = Math.min(1, f.age / 1.1); f.pressure = f.pU * 60 * f.p * f.p; this._keep(f); f.step(q, m); f.skin(); f.upload(); this.sound += 1 - f.p * .8; if (f.age > 2.1) f.done = true; }
    if (this.gone) { this.gone += dt; let live = 0; for (const s of this.slots) { s.rel += dt; if (s.rel < 3.2) live++; } if (!live) this.on = false; }
  },
  // Inflating a flat U pulls its arms together; hold each stroke near where it was drawn.
  _keep(f) { const { pos, ext, rest0, n } = f, cx = f.cx ?? (f.cx = rest0.reduce((a, v, i) => a + (i & 1 ? 0 : v), 0) / n); for (let i = 0; i < n; i++) { const q = i * 3; ext[q] = (cx + (rest0[i * 2] - cx) * .95 - pos[q]) * 90; ext[q + 1] = (.5 + (rest0[i * 2 + 1] - .5) * .95 - pos[q + 1]) * 90; ext[q + 2] = -pos[q + 2] * 14; } },
  matrix(s, time) {
    const bob = Math.sin(time * .8 + s.i * .7) * .07, sw = Math.sin(time * .6 + s.i * 1.3) * .05; let p = [s.x * 1.04, s.y + bob, 7.2 - .012 * s.x * s.x], yaw = -s.x * .018 + sw, pitch = Math.sin(time * .5 + s.i) * .04, roll = Math.sin(time * .7 + s.i * 2.1) * .035, k = s.size;
    if (s.rel > 0) { // untied: corkscrews off, shrinking as it empties
      const t = s.rel, [a, b, c, d, e] = s.r, sp = 1 - Math.exp(-t * 3), dir = V.norm([(b - .5) * 2.4, .25 + c * .9, (d - .35) * 1.6]), R = (.5 + 1.6 * e) * sp, w = 7 + 6 * a, ph = a * TAU;
      p = V.add(p, [dir[0] * t * 6.2 + Math.cos(w * t + ph) * R - Math.cos(ph) * R, dir[1] * t * 3.8 - t * t * .55 + Math.sin(w * .83 * t + ph) * R - Math.sin(ph) * R, dir[2] * t * 6 + Math.sin(w * t) * R]);
      yaw += t * (4 + b * 9) * (b > .5 ? 1 : -1); pitch += Math.sin(t * w) * 1.1 * sp; roll += t * (6 + c * 10) * (c > .5 ? 1 : -1); k *= Math.max(0, 1 - Math.pow(t / 3.1, 1.6));
    }
    const m = M.trs(p, yaw, pitch, roll, k), o = [-s.w / 2, -.5, 0]; const q = M.pt(m, o); m[12] = q[0]; m[13] = q[1]; m[14] = q[2]; return m;
  },
  draw(time) { if (!this.on) return; for (const s of this.slots) if (s.rel < 3.1) FoilDraw.plain(this.foils[s.c], this.matrix(s, time), [1, .69, .24], 6); },
  shadow(time, vp) { if (!this.on) return; for (const s of this.slots) if (s.rel < 3.1) FoilDraw.shadow(this.foils[s.c], this.matrix(s, time), vp); },
};
