// The flock. Every moth always has a home for the current formation, and its distance from that home shrinks to nothing while it flies there.
// So a formation only has to say where each moth belongs right now, and it may move those homes on every frame.
import { FLOATS } from './moth.js';

const TAU = Math.PI * 2, { sin, cos, min, max, abs, sqrt, exp, log, floor, atan2, hypot, random } = Math;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const lin = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

// What a formation writes for one moth.
const H = { x: 0, y: 0, z: 0, head: 0, scale: 0, open: 0, r: 0, g: 0, b: 0, mix: 0 };

export class Flock {
  constructor(n, sizes) {
    this.n = n; this.sizes = sizes; this.aspect = 1; this.time = 0;
    for (const k of ['x', 'y', 'z', 'ox', 'oy', 'oz', 'prog', 'dur', 'delay', 'head', 'scale', 'open', 'r', 'g', 'b', 'mix', 'phase', 'freq', 'seed', 'seed2', 'hop', 'hopx', 'hopy', 'gx', 'gy', 'flap', 'spin', 'turn']) this[k] = new Float32Array(n);
    this.sp = new Uint8Array(n); this.next = new Uint8Array(n);
    for (let i = 0; i < n; i++) { this.seed[i] = random(); this.seed2[i] = random(); this.freq[i] = 44 + random() * 26; this.phase[i] = random() * TAU; this.sp[i] = this.next[i] = this.anySpecies(i); this.spin[i] = random() < .5 ? -1 : 1; }
    this.live = 0;                     // how many have arrived
    this.formation = crowd; this.clear = { x: 0, y: -.8, w: 0, h: 0, on: 0 };
    this.pointer = { x: 9, y: 9, on: 0 };
    this.far = -1; this.airborne = 0;
  }
  anySpecies() {
    // mostly brown ones, as in life
    const r = random();
    return r < .5 ? [0, 0, 20, 21, 6, 22, 15, 11, 0, 21][floor(random() * 10)] : floor(random() * 24);
  }
  resize(aspect) {
    this.aspect = aspect;
    // A hexagonal grid that covers the screen and a little more, in a random order.
    const { n } = this, over = .06, w = 2 * (aspect + over), h = 2 * (1 + over), g = sqrt(w * h / n / .866);
    const cols = max(1, Math.round(w / g)), rows = Math.ceil(n / cols); this.grid = g;
    const order = Array.from({ length: n }, (_, i) => i);
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = n - 1; i > 0; i--) { const j = floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    for (let i = 0; i < n; i++) {
      const k = order[i], c = k % cols, r = floor(k / cols);
      this.gx[i] = ((c + .5 + (r & 1 ? .25 : -.25)) / cols * 2 - 1) * (aspect + over); this.gy[i] = ((r + .5) / rows * 2 - 1) * (1 + over);
    }
  }
  // Starts moving everyone who is here to a new formation. plan(i, moth) returns [delay, duration] in seconds.
  to(formation, plan, species) {
    const old = this.formation; this.formation = formation;
    if (formation.enter) formation.enter(this, old);
    for (let i = 0; i < this.live; i++) this.launch(i, plan ? plan(i) : [random() * .6, 1.4 + random() * .8], species ? species(i) : this.sp[i]);
  }
  launch(i, [delay, dur], sp = this.sp[i]) {
    this.home(i);
    this.ox[i] = this.x[i] - H.x; this.oy[i] = this.y[i] - H.y; this.oz[i] = this.z[i] - H.z;
    this.prog[i] = 0; this.delay[i] = delay; this.dur[i] = dur; this.next[i] = sp;
  }
  // Brings the flock up to `count`, flying in from beyond the edges.
  arrive(count, spread = 2.5) {
    count = min(this.n, floor(count));
    for (let i = this.live; i < count; i++) {
      const a = random() * TAU, R = hypot(this.aspect, 1) * (1.15 + random() * .3);
      this.x[i] = cos(a) * R; this.y[i] = sin(a) * R; this.z[i] = .2 + random() * .9; this.open[i] = 1; this.head[i] = a + Math.PI / 2; this.hop[i] = 0;
      this.live = i + 1; this.launch(i, [random() * spread, 1.6 + random() * 1.6]); this.home(i); this.scale[i] = H.scale;
    }
    this.live = max(this.live, count);
  }
  // Someone tapped the glass.
  tap(x, y, radius = .55, force = 1) {
    for (let i = 0; i < this.live; i++) {
      const dx = this.x[i] - x, dy = this.y[i] - y, d = hypot(dx, dy) + 1e-4;
      if (d < radius && this.hop[i] <= 0) { this.hop[i] = 1 + d * .5; const k = force * (.18 + .5 * (radius - d)) * (.6 + random() * .8) / d, t = (random() - .5) * .9; this.hopx[i] = (dx - dy * t) * k; this.hopy[i] = (dy + dx * t) * k; }
    }
  }
  home(i) {
    H.z = 0; H.mix = 0;
    this.formation.home(this, i);
    const c = this.clear;
    if (c.on > 0 && this.formation.polite !== false) {
      // make room for the words: whoever would sit on them sits round them instead
      const room = min(H.scale * .8, .16), w = c.w + room, h = c.h + room, dx = H.x - c.x, dy = H.y - c.y, r = min(w, h) * .8;
      const qx = abs(dx) - w + r, qy = abs(dy) - h + r, d = hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r;
      if (d < 0) {
        let nx, ny;
        if (qx > 0 && qy > 0) { const l = hypot(qx, qy); nx = qx / l * Math.sign(dx); ny = qy / l * Math.sign(dy); } else if (qx > qy) { nx = Math.sign(dx) || 1; ny = 0; } else { nx = 0; ny = Math.sign(dy) || 1; }
        const push = (-d + this.seed[i] * .10 - .01) * c.on;
        H.x += nx * push; H.y += ny * push;
      }
    }
  }
  update(dt, t) {
    const { x, y, z, ox, oy, oz, prog, dur, delay, head, scale, open, r, g, b, mix, phase, freq, seed, seed2, hop, hopx, hopy, flap, sp, next, spin, turn } = this;
    this.time = t; let air = 0;
    const F = this.formation; if (F.frame) F.frame(this, dt);
    const kScale = 1 - exp(-dt * 4), kOpen = 1 - exp(-dt * (F.quick || 9)), kTint = 1 - exp(-dt * (F.dye || 5)), kHead = 1 - exp(-dt * 5);
    for (let i = 0; i < this.live; i++) {
      if (delay[i] > 0) {
        delay[i] -= dt;                                   // still sitting where it was: keep the old place while the new home drifts
        const px = x[i], py = y[i], pz = z[i]; this.home(i); ox[i] = px - H.x; oy[i] = py - H.y; oz[i] = pz - H.z;
        if (F.wake) { open[i] += (H.open - open[i]) * kOpen; }
        phase[i] += dt * 6; flap[i] += (0 - flap[i]) * kOpen;
        continue;
      }
      this.home(i);
      let fly = 0;
      if (prog[i] < 1) {
        prog[i] = min(1, prog[i] + dt / dur[i]);
        const p = prog[i], e = 1 - p * p * p * (p * (p * 6 - 15) + 10);
        fly = sin(Math.PI * min(1, p * 1.04)) ; fly = fly > 0 ? sqrt(fly) : 0;
        const s = seed[i] * 40, wob = (.05 + .09 * seed2[i]) * fly * (F.still || 1), l = min(1, hypot(ox[i], oy[i]) * 1.4 + .15);
        const wx = (sin(t * 3.1 + s) + .7 * sin(t * 7.3 + s * 2.3) + .35 * sin(t * 15.7 + s * 1.7)) * wob * l, wy = (cos(t * 2.7 + s * 1.3) + .7 * sin(t * 8.1 + s * .7) + .35 * sin(t * 17.3 + s * 3.1)) * wob * l;
        const curl = e * (1 - e) * spin[i] * (.5 + seed[i]) * 1.6;
        const nx = H.x + ox[i] * e - oy[i] * curl + wx, ny = H.y + oy[i] * e + ox[i] * curl + wy;
        const vx = nx - x[i], vy = ny - y[i];
        x[i] = nx; y[i] = ny; z[i] = H.z + oz[i] * e + fly * (.05 + .55 * seed2[i] * seed2[i]) * l;
        if (p > .5 && sp[i] !== next[i]) sp[i] = next[i];
        const want = p < .82 ? atan2(-vx, vy) : H.head; turnTo(head, i, want, 1 - exp(-dt * (p < .82 ? 7 : 9)));
        turn[i] += ((p < .82 ? clamp((want - head[i]) * .5, -.7, .7) : 0) - turn[i]) * kHead;
      } else {
        x[i] = H.x; y[i] = H.y; z[i] = H.z; turnTo(head, i, H.head, kHead); turn[i] *= 1 - kHead;
        if (sp[i] !== next[i]) sp[i] = next[i];
      }
      if (hop[i] > 0) {
        hop[i] -= dt * .8;
        const h = clamp(hop[i]), u = sin(Math.PI * h) * (1.25 - .5 * h), s = seed[i] * 50;
        x[i] += hopx[i] * u + .035 * u * sin(t * 9 + s); y[i] += hopy[i] * u + .035 * u * cos(t * 11 + s); z[i] += u * (.1 + .4 * seed2[i]); fly = max(fly, u > .02 ? min(1, u * 3) : 0);
      }
      const amp = F.beat ? max(fly, F.beat) : fly;
      flap[i] += (amp - flap[i]) * (1 - exp(-dt * 16));
      phase[i] += dt * (5 + freq[i] * flap[i]);
      scale[i] += (H.scale - scale[i]) * (F.tight && prog[i] >= 1 ? 1 : kScale);
      const o = max(H.open, flap[i] * .95); open[i] += (o - open[i]) * kOpen;
      r[i] += (H.r - r[i]) * kTint; g[i] += (H.g - g[i]) * kTint; b[i] += (H.b - b[i]) * kTint; mix[i] += (H.mix - mix[i]) * kTint;
      air += flap[i];
    }
    this.airborne = air;
  }
  // Copies the moths that can be seen into the instance buffer.
  write(batch, cam) {
    const { data } = batch, { x, y, z, head, scale, open, r, g, b, mix, phase, flap, sp, turn, seed, aspect } = this;
    let k = 0;
    for (let i = 0; i < this.live; i++) {
      const w = cam - z[i]; if (w < .08) continue;
      const f = cam / w, m = scale[i] * 1.6;
      if (abs(x[i]) * f > aspect + m * f || abs(y[i]) * f > 1 + m * f || scale[i] < 1e-5) continue;
      const o = k * FLOATS, fl = flap[i];
      data[o] = x[i]; data[o + 1] = y[i]; data[o + 2] = z[i]; data[o + 3] = scale[i] / this.sizes[sp[i]] * (.8 + .2 * this.sizes[sp[i]]);
      data[o + 4] = head[i]; data[o + 5] = turn[i] + fl * .3 * sin(phase[i] * .21 + seed[i] * 9); data[o + 6] = fl * (.35 + .3 * sin(phase[i] * .17)); data[o + 7] = open[i];
      data[o + 8] = phase[i]; data[o + 9] = fl; data[o + 10] = sp[i]; data[o + 11] = clamp((f - 1.12) * 5, 0, 4.5);
      data[o + 12] = r[i]; data[o + 13] = g[i]; data[o + 14] = b[i]; data[o + 15] = mix[i];
      k++;
    }
    batch.count = k;
  }
}

function turnTo(head, i, want, k) {
  let d = (want - head[i]) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
  head[i] += d * k;
}

// ---------------------------------------------------------------- formations

// Everyone lands wherever there is light. The first ones are big and pick their spot, the rest fill in.
export const crowd = {
  home(f, i) {
    const s = f.seed[i], s2 = f.seed2[i], t = f.time;
    const size = max(f.grid * (1.55 + .7 * s2), min(1, .5 + f.aspect * .4) * (i < 6 ? .26 : i < 26 ? .17 + .05 * s : i < 140 ? .11 + .04 * s : i < 900 ? .065 + .02 * s : 0));
    H.x = f.gx[i] + (s - .5) * f.grid * .9 + .012 * sin(t * .13 + s * 60); H.y = f.gy[i] + (s2 - .5) * f.grid * .9 + .012 * cos(t * .11 + s2 * 60);
    H.head = (s - .5) * 2.6 + .25 * sin(t * .2 + s2 * 50); H.scale = size;
    // they lean towards the pointer and open up for it
    const p = f.pointer, dx = p.x - H.x, dy = p.y - H.y, near = p.on * smooth(.5, .06, hypot(dx, dy));
    if (near > 0) { let d = (atan2(-dx, dy) - H.head) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; H.head += d * near; }
    H.open = max(near, crowd.restless * (sin(t * .5 + s * 90) > .94 ? 1 : 0), s2 > crowd.tidy ? 1 : .08);
    H.r = .9; H.g = .62; H.b = .3; H.mix = .25 * near;
  },
  restless: 1, tidy: .55,
};

// Pictures. Closed moths are dark and open ones let the light through, so opening the right ones draws anything.
const PX = { open: 0, r: 0, g: 0, b: 0, mix: 0 };
const picture = paint => ({
  quick: 11, dye: 9, wake: true, start: 0, reach: 9,
  enter(f) { this.start = f.time; },
  home(f, i) {
    const a = f.seed[i], b = f.seed2[i]; H.x = f.gx[i] + (a - .5) * f.grid * .4; H.y = f.gy[i] + (b - .5) * f.grid * .4; H.head = (a - .5) * 1.3;
    paint(f, H.x, H.y, f.time - this.start, i);
    // it spreads from the middle
    const on = smooth(0, .12, (f.time - this.start) * this.reach - hypot(H.x, H.y) - f.seed[i] * .25);
    H.open = .03 + PX.open * on; H.scale = f.grid * (2.05 - .72 * H.open + .22 * b); H.r = PX.r; H.g = PX.g; H.b = PX.b; H.mix = PX.mix * (.25 + .75 * on);
  },
});
const px = (open, c, mix) => { PX.open = open; PX.r = c[0]; PX.g = c[1]; PX.b = c[2]; PX.mix = mix; };

const NIGHT = lin('#2c2036'), PALE = lin('#fff4dc'), GOLD = lin('#ffdc5e'), AMBER = lin('#ffae2b'), TAN = lin('#c98a4e'), CREAM = lin('#ffe9c8'), BARK = lin('#5a3418'), INK = lin('#140c08'), BEAK = lin('#e8d6b0');
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// The owl that eyespots are for. It looks at the pointer.
export const owl = Object.assign(picture((f, X, Y, t, i) => {
  const k = min(1, f.aspect / 1.1), x = X / k, y = (Y - .04) / k, ax = abs(x), side = x < 0 ? -1 : 1, n = f.seed[i] - .5;
  const ex = .52, ey = .13, dx = ax - ex, dy = y - ey, d = hypot(dx, dy) + n * .02, a = atan2(dy, dx);
  const lid = owl.blink, R = .36;
  if (d < R + .035) {
    if (d > R || dy > R * (1 - 2.15 * lid) + .06 * (ax - ex)) { d > R ? px(0, INK, .9) : px(.5, lerp3(TAN, BARK, .3 + .5 * (.5 + .5 * sin(dy * 60))), .9); return; }
    const gx = owl.lookX * .1 * side, gy = owl.lookY * .1, p = hypot(dx - gx, dy - gy), pr = .155 * owl.pupil;
    if (hypot(dx - gx + side * -.075, dy - gy - .085) < .042) { px(1, PALE, 1); return; }
    if (p < pr) { px(0, INK, .95); return; }
    const u = (d - .05) / R; px(1, lerp3(lerp3(GOLD, PALE, .25), AMBER, clamp(u * 1.1)), .95); if (sin(a * 34) > .75 && u > .35) PX.open = .7; return;
  }
  // beak, and the pale moustache round it
  const by = y + .1; if (by < .2 && by > -.27 && ax < .1 * sqrt(clamp((by + .27) * 2.2))) { px(ax < .018 && by > -.16 ? .8 : 0, ax < .018 ? CREAM : INK, .95); return; }
  if (ax < .19 - .35 * abs(by + .05) + n * .06) { px(1, CREAM, .92); return; }
  // brows, running up into the ear tufts
  const br = y - (.30 + .62 * (ax - .1)); if (ax > .02 && ax < 1.05 && abs(br) < .08 * (1.25 - ax) + .012 + n * .03) { px(1, CREAM, .92); return; }
  // the facial disc: feathers in rings and rays round each eye
  if (d < .74 && y < .36 + .62 * ax) { const ray = sin(a * 26 + d * 9), ring = sin(d * 42 + n * 3); if (d > .69) { px(0, INK, .85); return; } px(ring > .55 ? .12 : .75 + .2 * ray, lerp3(lerp3(CREAM, TAN, smooth(.36, .6, d)), BARK, ray > .5 ? .55 : .1), .9); return; }
  // breast, flecked, and crown, barred
  if (y < -.5 && hypot(x / 1.05, (y + 1.25) / .85) < 1 + n * .1) { const v = sin(x * 25 + y * 11) * sin(x * 25 - y * 11) + n * .5; px(v > .3 ? .85 : .03, v > .3 ? lerp3(CREAM, TAN, .5) : BARK, .9); return; }
  if (y > .2 && y < .3 + .62 * ax + .75 && hypot(x / .98, (y - .25) / .82) < 1 + n * .08) { const bar = sin(hypot(x * .8, y + .5) * 46 + n * 2); px(bar > .3 ? .5 : .03, bar > .3 ? TAN : BARK, .88); return; }
  px(0, INK, .62);
}), { blink: 0, pupil: 1, lookX: 0, lookY: 0, reach: 7, quick: 16 });

// A portrait, from memory. `map` holds the brightness of the real one, on a square grid.
export const portrait = Object.assign(picture((f, x, y, t, i) => {
  const R = min(.74, f.aspect * .84), cy = .1, u = x / R, v = (y - cy) / R, d = hypot(u, v);
  if (d < 1) {
    const N = portrait.size, j = floor((.5 - v * .497) * N) * N + floor((.5 + u * .497) * N), m = portrait.map ? portrait.map[j] : .6;
    const l = clamp((m - .27) * 2.6), pulse = portrait.pulse * (.5 + .5 * sin(d * 9 - f.time * 4));
    px(clamp(.16 + l * .84 + pulse * .2), lerp3(lin2, PALE, l), .82);
  } else {
    const star = f.seed2[i] > .985 && sin(f.time * .8 + f.seed[i] * 60) > -.2;
    px(star ? 1 : .02, star ? PALE : NIGHT, star ? .9 : .8);
  }
}), { map: null, size: 0, pulse: 0, reach: .62 });
const lin2 = lin('#8f8c9a');

// The dance: rings inside rings, all growing outwards for ever from the light in the middle. Closed wings are the lead of the window and open ones the glass.
// Each note of the music is a ring of wings opening on its way out.
const hues = ['#ffe2a6', '#ffb637', '#ff7426', '#ee2f45', '#c42c8c', '#6f45d8', '#2f6fe6', '#1fb0cc', '#4fd6b2', '#a9c9ff'].map(lin), LAST = hues.length - 1;
const Q = 8;                                              // moths to a petal
export const rose = {
  tight: true, quick: 13, dye: 4, K: 48, rings: 30, flow: 0, spin: 0, twist: 0, speed: .1, swirl: .03, level: 0, colour: 0, spread: 1.6, natural: .5, petals: 0, waves: [], polite: false, wake: true,
  enter(f) {
    this.K = f.aspect < 1 ? 40 : 56; this.dr = .866 * TAU / this.K * 1.02; this.rings = min(floor(f.n / this.K / 2) * 2, Math.ceil(3.5 / this.dr / 2) * 2);
    this.span = this.rings * this.dr; this.top = hypot(f.aspect, 1) * 1.14; this.table = new Float32Array(this.rings * Q * 5); this.waves.length = 0;
  },
  // the table holds, for every ring and every place in a petal, how far the wings are open and in what colour
  frame(f, dt) {
    this.flow += this.speed * dt; this.spin += this.swirl * dt;
    const t = f.time, T = this.table, W = this.waves; while (W.length && t - W[0].t > 6) W.shift();
    for (let j = 0; j < this.rings; j++) {
      const L = (j * this.dr + this.flow) % this.span, l = L / this.span, h = this.colour + (1 - l) * this.spread + .35 * sin(j * 2.4);
      for (let q = 0; q < Q; q++) {
        const mid = 1 - abs(q - (Q - 1) / 2) / (Q / 2);     // 1 in the middle of a petal
        let o = this.level * (.5 + .5 * sin(L * 4.6 - t * 1.1 + mid * 4.2)), c = 0;
        for (const w of W) {
          const age = t - w.t; if (age < 0) continue;
          const e = (L + (w.all ? mid * .32 : 0) - .1 - age * w.v) / w.w; if (e > 2.6 || e < -2.6) continue;
          const a = w.a * exp(-e * e) * (w.all ? 1 : abs(q - w.petal) < 1.1 || abs(Q - 1 - q - w.petal) < 1.1 ? 1 : .08); o += a; c += a * w.hue;
        }
        o = max(o, .95 * smooth(.95, .1, L));               // it is always bright in the middle
        const m = clamp(h + c + (1 - mid) * .5, 0, LAST - .001), n = floor(m), fr = m - n, A = hues[n], B = hues[n + 1], k = (j * Q + q) * 5;
        T[k] = o > 1 ? 1 : o; T[k + 1] = A[0] + (B[0] - A[0]) * fr; T[k + 2] = A[1] + (B[1] - A[1]) * fr; T[k + 3] = A[2] + (B[2] - A[2]) * fr;
      }
    }
  },
  note(n) { this.waves.push(n); },
  home(f, i) {
    const j = floor(i / this.K);
    if (j >= this.rings) {                                // no room in the rings: these fly loose, mostly out of sight
      const s = f.seed[i], a = f.seed2[i] * TAU + f.time * (.1 + .12 * s), R = this.top * (1.12 + .5 * s) - (i % 90 === 0 ? 1.1 : 0);
      H.x = cos(a) * R; H.y = sin(a) * R; H.z = .3 + s * .8; H.head = a; H.scale = f.grid * 1.9; H.open = 1; return;
    }
    const k = i - j * this.K, L = (j * this.dr + this.flow) % this.span, R = this.top * exp(L - this.span), at = k + (j & 1) * .5, th = at / this.K * TAU + this.spin + this.twist * (L - this.span);
    const q = k % Q, n = (j * Q + q) * 5, T = this.table, o = T[n], side = (q - (Q - 1) / 2) / (Q / 2);
    H.x = cos(th) * R; H.y = sin(th) * R; H.z = .16 * o * R; H.head = th - Math.PI / 2 + this.petals * side; H.scale = R * TAU / this.K * (1.62 - .38 * o) * smooth(0, .35, L);
    H.open = .02 + o; H.r = T[n + 1]; H.g = T[n + 2]; H.b = T[n + 3]; H.mix = this.natural;
  },
  species(f, i) { const j = floor(i / this.K), k = (i - j * this.K) % Q; return ROSE[(j >> 1) % ROSE.length][k === 0 || k === Q - 1 ? 0 : 1]; },
};
const ROSE = [[1, 16], [4, 14], [2, 21], [10, 1], [18, 3], [7, 9], [13, 5], [16, 2], [12, 14], [8, 21], [23, 10], [17, 1]];

// Leaving. Everyone spirals into the Moon, taking some of the light with them. `go` runs from 0 to 1.
export const exodus = {
  polite: false, beat: .9, go: 0, moon: [0, 0], cam: 2.4, still: .4,
  enter(f) { this.sx = f.x.slice(); this.sy = f.y.slice(); this.ss = f.scale.slice(); this.sh = f.head.slice(); this.arrived = 0; },
  home(f, i) {
    const [mx, my] = this.moon, dx = this.sx[i] - mx, dy = (this.sy[i] - my) / .82, r0 = hypot(dx, dy), a0 = atan2(dy, dx), s = f.seed[i], s2 = f.seed2[i];
    const p = (this.go - (.015 + .40 * clamp(r0 / 2.3) ** 1.3 + .09 * s)) / .46;
    H.open = 1; H.r = 1; H.g = .66; H.b = .3; H.mix = 0;
    if (p <= 0) { H.x = this.sx[i]; H.y = this.sy[i]; H.head = this.sh[i]; H.scale = this.ss[i]; H.open = p > -.12 ? 1 : .05; f.flap[i] *= p > -.03 ? 1 : .8; return; }
    const k = min(1, p), arm = Math.round(a0 / TAU * 4) / 4 * TAU, m = smooth(0, .6, k);
    const a = a0 + (arm + (s2 - .5) * .85 - a0) * m + 3.4 * k + 2.6 * k * k, r = r0 * (1 - k) ** 1.35 + .02 * s, z = -44 * k ** 1.75 + .5 * sin(Math.PI * min(1, k * 5)) * s2;
    const w = (this.cam - z) / this.cam, wob = .03 * (1 - k) * min(1, k * 12), t = f.time;
    H.x = (mx + cos(a) * r + wob * sin(t * 5 + s * 50)) * w; H.y = (my + sin(a) * r * .82 + wob * cos(t * 6 + s2 * 50)) * w; H.z = z;
    H.head = a + .5 * Math.PI + .9; H.scale = k >= 1 ? 0 : max(this.ss[i], .05) * (1 + 1.2 * k); H.mix = .75 * smooth(0, .22, k);
  },
};

// ---------------------------------------------------------------- the ones that speak

// A single large moth that follows directions.
export class Actor {
  constructor(sp, scale) { Object.assign(this, { sp, scale, x: 0, y: 3, z: .6, head: 0, open: 1, openTo: 1, flap: 0, phase: Math.random() * 9, wing: 27, from: null, on: false, headTo: 0, walk: null, roll: 0, speed: 0 }); }
  // Flies to a point on the glass and lands. Resolves nothing: the story waits by the clock.
  fly(x, y, dur = 2.2, { head = 0, z = 0, loop = 1, from = null } = {}) {
    if (from) [this.x, this.y, this.z] = from;
    this.on = true; this.walk = null; this.path = { x0: this.x, y0: this.y, z0: this.z, x, y, z, t: 0, dur, loop, running: !!from, s: Math.random() * 40, spin: Math.random() < .5 ? -1 : 1 }; this.headTo = head;
  }
  step(x, y, head) { this.walk = { x, y }; this.headTo = head; }
  update(dt, t) {
    if (!this.on) return;
    const px = this.x, py = this.y; let fly = 0;
    if (this.path) {
      const p = this.path; p.t = min(1, p.t + dt / p.dur); const u = p.t, q = p.running ? .3 + .7 * u : u, k = q * q * q * (q * (q * 6 - 15) + 10), e = p.running ? (k - .163) / .837 : k, env = sin(Math.PI * u) ** .7 * p.loop, s = p.s;
      const dx = p.x - p.x0, dy = p.y - p.y0, c = e * (1 - e) * 1.5 * p.spin;
      this.x = p.x0 + dx * e - dy * c + env * (.17 * sin(t * 3.3 + s) + .10 * sin(t * 7.9 + s * 2) + .035 * sin(t * 17 + s));
      this.y = p.y0 + dy * e + dx * c + env * (.15 * cos(t * 2.9 + s) + .10 * sin(t * 8.7 + s * 3) + .035 * cos(t * 19 + s));
      this.z = p.z0 + (p.z - p.z0) * e + env * (.35 + .22 * sin(t * 2.3 + s));
      fly = 1; if (u >= 1) this.path = null; if (u >= 1 && p.z !== 0) fly = 1;
      if (u < .8) { const w = atan2(-(this.x - px), this.y - py); turn1(this, w, 1 - exp(-dt * 5)); } else turn1(this, this.headTo, 1 - exp(-dt * 8));
    } else if (this.walk) {
      const dx = this.walk.x - this.x, dy = this.walk.y - this.y, d = hypot(dx, dy), v = min(d, dt * .09 * (sin(t * 13) > -.3 ? 1 : .1));
      if (d > .003) { this.x += dx / d * v; this.y += dy / d * v; } turn1(this, this.headTo, 1 - exp(-dt * 2.4));
    } else turn1(this, this.headTo, 1 - exp(-dt * 2.4));
    this.speed = hypot(this.x - px, this.y - py) / max(dt, .001);
    this.flap += (fly - this.flap) * (1 - exp(-dt * (fly ? 14 : 9))); this.phase += dt * (4 + this.wing * 2 * this.flap);
    // at rest the wings are never quite still
    const idle = this.openTo * (.93 + .07 * sin(t * 1.3 + this.phase * .02)); this.open += (max(idle, this.flap) - this.open) * (1 - exp(-dt * 5));
    this.roll += ((fly ? .5 * sin(t * 4.4 + this.sp) : 0) - this.roll) * (1 - exp(-dt * 6));
  }
  write(batch, cam, sizes) {
    if (!this.on) return;
    const w = cam - this.z; if (w < .1 || abs(this.x) * cam / w > 4 || abs(this.y) > 3.5) return;
    batch.data.set([this.x, this.y, this.z, this.scale / sizes[this.sp], this.head, this.roll * this.flap, this.flap * .4, this.open, this.phase, this.flap, this.sp, clamp((cam / w - 1.12) * 4, 0, 4), 1, 1, 1, 0], batch.count * FLOATS);
    batch.count++;
  }
}
function turn1(a, want, k) { let d = (want - a.head) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; a.head += d * k; }
