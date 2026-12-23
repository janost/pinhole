// The angel's forms. Each is the same parts in a different arrangement: feathers, eyes, wheels and a few solid lumps, all hung on bones.
import { PI, TAU, GOLDEN, sin, cos, sqrt, abs, min, max, floor, clamp, mix, smooth, add, sub, scale, norm, cross, random, turn, X, Y, Z, STILL, qmul, qrot, facing, bone, apply, join, pivot } from './util.js';

export const FEATHERS = 4300, EYES = 420, BONES = 44, WHEELS = 5, LUMPS = 14;
// pigments, by their place in the palette
export const P = { ultramarine: 0, azurite: 1, vermilion: 2, lake: 3, minium: 4, yellow: 5, malachite: 6, verdigris: 7, folium: 8, white: 9, black: 10, pink: 11, gold: 12, blush: 13, sky: 14, fleece: 15 };
// Ground pigments of about 1100, as linear light, in the same order.
export const PIGMENT = [[.012, .028, .30], [.035, .20, .52], [.72, .045, .018], [.30, .008, .055], [.88, .17, .018], [.90, .52, .045], [.025, .25, .09], [.05, .45, .34], [.17, .035, .33], [.88, .80, .62], [.012, .009, .011], [.86, .30, .36], [.83, .47, .09], [.80, .42, .30], [.26, .53, .74], [.80, .68, .47]];
export const KIND = { feather: 0, scale: 1, flame: 2, curl: 3, petal: 4 };

// A builder for one arrangement of parts.
export class Parts {
  constructor(feathers = FEATHERS, eyes = EYES, seed = 1) { this.f = new Float32Array(feathers * 20); this.e = new Float32Array(eyes * 16); this.front = new Float32Array(feathers); this.nf = this.ne = 0; this.maxF = feathers; this.maxE = eyes; this.rnd = random(seed); }
  // at: where it is rooted. y: the way it points. z: the way its face looks.
  feather(at, y, z, { len = 1, width = .2, kind = 0, bones = [0], bend = 0, hinge = 0, c = [0, 0], ao = 1, phase = this.rnd(), roll = 0, front = at[2] } = {}) {
    if (this.nf >= this.maxF) return; let q = facing(y, z); if (roll) q = qmul(q, turn(Y, roll));
    this.f.set([...at, len, ...q, bones[0], bones[1] ?? bones[0], bones[2] ?? 0, kind, phase, bend, hinge, width, c[0], c[1] ?? c[0], ao, this.rnd()], this.nf * 20); this.front[this.nf++] = front;
  }
  // z: the way it looks out. y: its upper lid.
  eye(at, z, y, { size = 1, bones = [0], kind = 0, open = 1, hue = this.rnd(), lid = P.gold, phase = this.rnd() } = {}) {
    if (this.ne >= this.maxE) return; const x = norm(cross(y, z)), up = cross(norm(z), x);
    this.e.set([...at, size, ...facing(up, z), bones[0], bones[1] ?? bones[0], bones[2] ?? 0, kind, phase, open, hue, lid], this.ne++ * 16);
  }
  // Spare parts wait at the size of nothing in the middle, so they have somewhere to come from.
  // The nearest feathers are drawn first, so that the ones behind them cost nothing.
  finish(at = [0, 0, 0], b = 0) {
    const order = Array.from({ length: this.nf }, (_, i) => i).sort((i, j) => this.front[j] - this.front[i]), old = this.f.slice(0, this.nf * 20); order.forEach((from, i) => this.f.set(old.subarray(from * 20, from * 20 + 20), i * 20));
    for (let i = this.nf; i < this.maxF; i++) this.f.set([...at, 0, 0, 0, 0, 1, b, b, 0, 0, this.rnd(), 0, 0, .2, 5, 4, 1, this.rnd()], i * 20);
    for (let i = this.ne; i < this.maxE; i++) this.e.set([...at, 0, 0, 0, 0, 1, b, b, 0, 0, this.rnd(), 1, this.rnd(), 12], i * 16);
    return this;
  }
}

/* ── wings ── */

// The arm of a wing one unit long, spread flat: shoulder, elbow, wrist, fingertip.
const ARM = [[0, 0, 0], [.27, .13, 0], [.56, .31, 0], [.83, .3, 0]], REACH = [0, .3, .64, 1];
const along = s => { const i = s < REACH[1] ? 0 : s < REACH[2] ? 1 : 2, t = (s - REACH[i]) / (REACH[i + 1] - REACH[i]); return { p: add(ARM[i], sub(ARM[i + 1], ARM[i]), t), t, i }; };

// Hangs the feathers of one wing on three bones. side: 1 is to the right as you look at it. Colours run from the flight feathers up to the leading edge.
export function wing(parts, first, { side = 1, size = 1, colours, n = 30, rows = 5, eyes = 0, eyeSize = .035, back = true, longest = 1, lid = P.gold, front = 0 } = {}) {
  const flip = v => [v[0] * side, v[1], v[2]], put = v => scale(flip(v), size);
  const skin = s => { const { i, t } = along(s); return i === 0 ? [first, first + 1, smooth(.6, 1.2, t)] : i === 1 ? (t < .5 ? [first, first + 1, .5 + t] : [first + 1, first + 2, smooth(.4, 1.3, t)]) : [first + 1, first + 2, smooth(-.6, .3, t)]; };
  const heading = s => -PI * .56 + PI * .6 * s ** 1.5;
  const reach = s => longest * (.34 + .5 * smooth(0, .8, s) - .16 * smooth(.86, 1, s));
  // flight feathers, then coverts in rows, each row shorter and nearer the edge
  for (let row = 0; row <= rows; row++) {
    const r = row / rows, count = Math.round(n * (1 + r * .7)), short = row ? .5 * (1 - r) ** 1.1 + .085 : 1, up = row ? .02 + r * .035 : 0;
    for (const face of row && back ? [1, -1] : [1]) for (let k = 0; k < count; k++) {
      const s = .035 + .965 * (k + .5 * (row & 1) * .9) / (count - .5), { p } = along(min(s, 1)), a = heading(s) - r * .16, L = reach(s) * short;
      const y = [cos(a), sin(a), 0], z = [0, 0, face], deep = face * (.004 + r * .03) + k * 4e-5;
      parts.feather(put(add(p, [0, up, deep])), flip(y), z, { len: L * size, width: row ? .2 + r * .26 : .115, kind: row > 1 ? KIND.scale : KIND.feather, bones: skin(s), bend: face * (row ? -.35 : .22), hinge: row ? .4 : 1, c: colours[min(row, colours.length - 1)], ao: row ? .62 + .38 * r : .8, phase: s, roll: side * face * .16, front: front + deep * size + s * .1 });
    }
  }
  for (let k = 0; k < eyes; k++) {
    const s = mix(.1, .97, (k + .5) / eyes), { p } = along(s), a = heading(s), d = reach(s) * [.1, .3, .19][k % 3];
    for (const face of back ? [1, -1] : [1]) parts.eye(put([p[0] + cos(a) * d, p[1] + sin(a) * d, face * .05]), [0, 0, face], flip([0, 1, 0]), { size: eyeSize * size * (1.2 - .5 * (k % 3) / 2), bones: skin(s), lid });
  }
}
// Three bones for a wing: where the shoulder is, which way it is held, and how far it is folded, lifted and beaten.
export function wingBones(out, first, root, { side = 1, size = 1, fold = 0, beat = 0, lag = beat, lift = 0 }) {
  const j = i => scale([ARM[i][0] * side, ARM[i][1], 0], size), z = a => turn(Z, a * side), y = a => turn(Y, a * side);
  const a = join(root, bone(qmul(y(beat), z(lift + fold * .5)))), b = join(a, pivot(qmul(y(lag * .7), z(lift * .5 - fold * 1.1)), j(1))), c = join(b, pivot(qmul(y(lag * 1.1), z(lift * .4 - fold * .9)), j(2)));
  out[first] = a; out[first + 1] = b; out[first + 2] = c;
}

const RAINBOW = [[P.ultramarine, P.sky], [P.vermilion, P.yellow], [P.malachite, P.yellow], [P.lake, P.pink], [P.yellow, P.white], [P.gold, P.gold]];
const DAWN = [[P.vermilion, P.yellow], [P.ultramarine, P.azurite], [P.yellow, P.white], [P.verdigris, P.white], [P.lake, P.minium], [P.gold, P.gold]];
const DUSK = [[P.folium, P.pink], [P.minium, P.yellow], [P.azurite, P.white], [P.lake, P.pink], [P.verdigris, P.yellow], [P.gold, P.gold]];

/* ── 1. As it is ── */

export const WHEEL_SIZE = [7.4, 10.2, 13.6, 17.6];
export function asItIs() {
  const parts = new Parts(FEATHERS, EYES, 7);
  // bones: 0 heart, 1-4 wheels, 5-22 six wings, 23 crown of fire
  const palettes = [RAINBOW, DAWN, DUSK];
  for (let w = 0; w < 6; w++) wing(parts, 5 + w * 3, { side: w & 1 ? -1 : 1, size: [40, 46, 37][w >> 1], colours: palettes[w >> 1], n: 34, rows: 6, eyes: 13, eyeSize: .031, longest: 1.05, back: false, front: [-1.5, -3.5, -2.5][w >> 1] }); // nobody sees the backs of these
  // the heart: one great eye in a ruff
  parts.eye([0, 0, 3.6], Z, Y, { size: 5, hue: .12, lid: P.gold, open: 1.05, phase: .5 });
  for (let r = 0; r < 4; r++) for (let k = 0; k < 44; k++) {
    const a = (k + r * .5) / 44 * TAU, d = [cos(a), sin(a), 0];
    parts.feather(add(scale(d, 3.1 - r * .1), [0, 0, 2.4 - r * .5]), add(d, [0, 0, .5 - r * .2]), [-d[0] * .4, -d[1] * .4, 1], { len: 2.2 + r * 1.15, width: .26 - r * .03, kind: r === 3 ? KIND.flame : KIND.scale, bones: [r === 3 ? 23 : 0], bend: -.5, hinge: .8, c: [[P.gold, P.yellow], [P.vermilion, P.yellow], [P.ultramarine, P.white], [P.vermilion, P.yellow]][r], ao: 1 - r * .1, phase: k / 44 });
  }
  // the wheels, full of eyes round about, with fire on the rims
  WHEEL_SIZE.forEach((R, w) => {
    const n = [20, 26, 34, 44][w], wide = R * .062;
    for (let k = 0; k < n; k++) {
      const a = k / n * TAU, d = [cos(a), sin(a), 0], t = [-sin(a), cos(a), 0], b = [w + 1];
      parts.eye(scale(d, R + wide * .62), d, k & 1 ? Z : [0, 0, -1], { size: R * .098, bones: b, lid: k % 4 ? P.gold : P.vermilion });
      if (k % 2) for (const f of [1, -1]) parts.eye(add(scale(d, R), [0, 0, f * wide * 1.02]), [0, 0, f], d, { size: R * .072, bones: b, lid: P.gold });
      else if (w < 3) parts.eye(scale(d, R - wide * .6), scale(d, -1), Z, { size: R * .05, bones: b });
    }
    const fires = n * 2; for (let k = 0; k < fires; k++) {
      const a = (k + .5) / fires * TAU, d = [cos(a), sin(a), 0], t = [-sin(a), cos(a), 0], f = (k % 3 - 1);
      parts.feather(add(scale(d, R + wide * .5), [0, 0, f * wide * .7]), add(add(d, t, .7), [0, 0, f * .35]), k & 1 ? t : [0, 0, 1], { len: R * (.09 + .1 * parts.rnd()), width: .22, kind: KIND.flame, bones: [w + 1], hinge: 1, bend: .5, c: [P.vermilion, P.yellow] });
    }
  });
  parts.finish();
  return {
    parts, wheels: [...WHEEL_SIZE.map((r, i) => ({ r, bone: i + 1, wide: r * .062 })), { r: 22.4, bone: 24, wide: .22, tall: 1.5, script: true }], lumps: [{ bone: 0, at: [0, 0, .3], size: [3.4, 3.4, 3], colour: P.lake }],
    // fear: 0 to 1, how much it spreads itself
    pose(out, t, { look, spread = 1 }) {
      const breath = sin(t * .5), heart = bone(qmul(turn(Y, look[0] * .35), turn(X, -look[1] * .3)));
      out[24] = bone(qmul(qmul(turn(Y, sin(t * .21) * .28), turn(X, sin(t * .17 + 1) * .22)), turn(Z, t * .07))); out[0] = heart; out[23] = join(heart, bone(turn(Z, t * .13)));
      const tilt = [[1, .2, 0, .33], [.1, 1, 0, -.27], [.8, -.7, 0, .21], [-.5, .9, 0, -.16]];
      for (let w = 0; w < 4; w++) { const [x, y, z, v] = tilt[w], a = t * v + w * 1.7; out[w + 1] = bone(qmul(turn(norm([x, y, z]), sin(a) * (1.05 - w * .16)), turn(Z, t * [.42, -.3, .22, -.15][w]))); }
      const holds = [[-1.5, 1.6, 1.02], [-3.5, 0, .1], [-2.5, -1.6, -1.12]];
      for (let w = 0; w < 6; w++) {
        const side = w & 1 ? -1 : 1, [back, up, angle] = holds[w >> 1], late = t * .5 - (w >> 1) * .8, beat = sin(late) * .2 + .08, shut = 1 - spread;
        wingBones(out, 5 + w * 3, bone(turn(Z, side * (angle + shut * [.4, 1, -.35][w >> 1])), [side * 2, up, back]), { side, size: [40, 46, 37][w >> 1], beat, lag: sin(late - .7) * .24 + .08, lift: sin(late + .3) * .1, fold: shut * .9 + .06 * breath });
      }
    },
  };
}

/* ── 2. There were too many eyes ── */

export function oneEye() {
  const parts = new Parts(FEATHERS, EYES, 8), R = 17;
  // bones: 0 the ball, 1 the edge of the pupil, 2 upper lid, 3 lower lid, 4 the halo, 5 halo the other way, 6 behind the pupil
  const on = (lon, lat, r) => [sin(lon) * cos(lat) * r, sin(lat) * r, cos(lon) * cos(lat) * r];
  // the iris: rows of feathers laid towards the pupil. Rolled out to the rim they are blue, and gold inside.
  const rows = [[.62, 5.2, [P.ultramarine, P.azurite]], [.545, 4.7, [P.azurite, P.verdigris]], [.46, 4.2, [P.malachite, P.yellow]], [.375, 3.6, [P.verdigris, P.yellow]], [.3, 2.9, [P.yellow, P.minium]], [.235, 2.2, [P.gold, P.vermilion]]];
  rows.forEach(([tilt, L, c], r) => { const n = 132 - r * 13; for (let k = 0; k < n; k++) {
    const a = (k + r * .5) / n * TAU, d = [cos(a), sin(a), 0], out = [d[0] * sin(tilt), d[1] * sin(tilt), cos(tilt)], inward = add([-d[0] * cos(tilt), -d[1] * cos(tilt), sin(tilt)], out, .1 + r * .012);
    parts.feather(scale(out, R * (1.012 + r * .008)), inward, out, { len: L * (.86 + .28 * parts.rnd()), width: .13 + r * .012, kind: r > 3 ? KIND.scale : KIND.feather, bones: [0, 1, clamp((r - 1) / 4)], bend: -.1, hinge: r > 1 ? 2.25 : .25, c, ao: .7 + r * .06, phase: k / n });
  } });
  // the lids: scales in rows on a shell just outside the ball, and long lashes
  for (const lid of [1, -1]) {
    const b = lid > 0 ? 2 : 3, rowsUp = lid > 0 ? 15 : 9;
    for (let r = 0; r < rowsUp; r++) { const n = 48; for (let k = 0; k <= n; k++) {
      const lon = (k + .5 * (r & 1)) / n * PI * 1.06 - PI * .53, lat = lid * (.03 + r * .125 * (1 - .28 * (r / rowsUp))), z = on(lon, lat, 1), down = norm(sub(on(lon, lat - lid * .1, 1), z));
      const c = [[P.gold, P.gold], [P.vermilion, P.yellow], [P.vermilion, P.yellow], [P.ultramarine, P.sky], [P.ultramarine, P.sky], [P.malachite, P.yellow], [P.malachite, P.yellow], [P.lake, P.pink]][r % 8];
      parts.feather(scale(z, R * (1.075 + .004 * (r % 2) + r * .004)), add(down, z, .08), z, { len: r ? 3.5 : 2, width: .34, kind: KIND.scale, bones: [b], hinge: .3, bend: .25, c, ao: .85, phase: k / n });
    } }
    const n = 74; for (let k = 0; k <= n; k++) {
      const lon = k / n * PI * .9 - PI * .45, z = on(lon, lid * .02, 1), side = sin(lon), d = add([side * .9, lid * (1 - .25 * side * side), 0], Z, .75);
      parts.feather(scale(z, R * 1.09), d, add(z, [0, -lid * .8, 0]), { len: (lid > 0 ? 13 : 7.5) * (1 - .45 * side * side) * (.85 + .3 * parts.rnd()), width: .075, kind: KIND.feather, bones: [b], bend: lid * -.8, hinge: .8, c: k % 3 ? [P.black, P.ultramarine] : [P.lake, P.vermilion], ao: 1, phase: k / n });
    }
  }
  // halo of feathers, layer on layer
  for (let r = 0; r < 6; r++) { const n = 120 + r * 26; for (let k = 0; k < n; k++) {
    const a = (k + .5 * (r & 1)) / n * TAU, d = [cos(a), sin(a), 0], c = [[P.gold, P.white], [P.vermilion, P.yellow], [P.ultramarine, P.sky], [P.folium, P.pink], [P.verdigris, P.yellow], [P.vermilion, P.yellow]][r];
    parts.feather(add(scale(d, 19 + r * 4), [0, 0, -7 - r * 1.6]), add(d, Z, .22), [-d[0] * .2, -d[1] * .2, 1], { len: 7 + r * 2.1, width: .17, kind: r === 5 ? KIND.flame : KIND.feather, bones: [r & 1 ? 5 : 4], bend: -.4, hinge: 1.2, c, ao: 1 - r * .05, phase: r * .13 + 3 * k / n });
  } }
  // and all the small eyes, waiting in the pupil
  const small = 190; for (let k = 0; k < small; k++) {
    const d = sqrt((k + .5) / small), a = k * GOLDEN, r = d * 6.5, z = sqrt(R * R - r * r) * 1.012;
    parts.eye([cos(a) * r, sin(a) * r, z], [cos(a) * r, sin(a) * r, z * 1.6], [sin(a * 5) * .5, 1, 0], { size: .44 + .2 * parts.rnd(), bones: [6], open: -1, lid: [P.black, P.lake, P.gold][k % 3], phase: parts.rnd() });
  }
  parts.finish([0, 0, -6]);
  return {
    parts, wheels: [[17.9, 4], [22.5, 5], [28, 4], [34, 5]].map(([r, b], i) => ({ r, bone: b, wide: [.28, .5, .55, .6][i], at: [0, 0, [-4, -6, -9, -12][i]] })), lumps: [{ bone: 0, size: [R, R, R], colour: P.white, kind: 1 }],
    pose(out, t, { look, lid = 1, dilate = 0 }) {
      const q = qmul(turn(Y, clamp(look[0] * .75, -.62, .62)), turn(X, clamp(-look[1] * .75, -.4, .45)));
      out[0] = bone(q); out[1] = pivot(q, [0, 0, 0]); out[1].s = 1;
      // the pupil opens: its edge swells about the point the eye looks from
      const grow = 1 + dilate * .72 + .05 * sin(t * .9), c = scale(qrot(q, Z), R * .985);
      out[1] = { q, p: sub(c, scale(c, grow)), s: grow };
      const blink = 1 - lid;
      out[2] = bone(turn(X, -(.62 + .02 * sin(t * .7)) * (1 - blink) + blink * .16 - look[1] * -.12)); out[3] = bone(turn(X, .47 * (1 - blink) + blink * .1));
      out[4] = bone(turn(Z, t * .05)); out[5] = bone(turn(Z, -t * .04)); out[6] = bone(q);
    },
  };
}

/* ── 3. You seemed relaxed around these ── */

// One sheep, a unit long, looking along +x with its flank to +z. The flock and the angel wear the same pattern.
export const SHEEP = { body: [0, .62, 0], neck: [.42, .74, 0], legs: [[.27, .4, .13], [.29, .4, -.13], [-.3, .4, .13], [-.28, .4, -.13]] };
const DYES = [[P.fleece, P.white], [P.pink, P.white], [P.minium, P.yellow], [P.yellow, P.white], [P.verdigris, P.white], [P.azurite, P.sky], [P.folium, P.pink]];
export function sheep(parts, first, { size = 1, curls = 520, holy = false, c = [[P.fleece, P.white]], eyes = 0, shift = [0, 0, 0] } = {}) {
  const put = v => scale(add(v, shift), size), rnd = parts.rnd;
  for (let k = 0; k < curls; k++) {
    const y = 1 - 2 * (k + .5) / curls, a = k * GOLDEN, r = sqrt(1 - y * y), n = [cos(a) * r, y, sin(a) * r];
    if (!holy && n[0] > .82 && n[1] < .55) continue;
    const lump = 1 + .05 * sin(n[0] * 9 + n[1] * 7) * cos(n[2] * 8), at = [n[0] * .47 * lump, n[1] * .285 * lump * (n[1] < 0 ? .86 : 1), n[2] * .255 * lump], z = norm([n[0] / .47, n[1] / .285, n[2] / .255]);
    const down = norm([-.75 - z[0] * .3, -.75, 0]), y2 = sub(down, scale(z, down[0] * z[0] + down[1] * z[1]));
    parts.feather(put(add(SHEEP.body, at)), add(norm(y2), z, .28 + .25 * rnd()), z, { len: size * (.105 + .05 * rnd()) * sqrt(520 / curls) ** .8, width: .42, kind: KIND.curl, bones: [first], bend: 1.1, hinge: .3, c: holy ? DYES[floor(abs((n[1] * 1.6 + n[0] * 1.1 + .5 * sin(n[0] * 5 + n[1] * 3) + 6) * 1.7)) % DYES.length] : c[floor(rnd() * c.length)], ao: .55 + .45 * smooth(-.8, .5, n[1]), phase: rnd() });
  }
  // topknot and ears
  const nTop = floor(curls * .07); for (let k = 0; k < nTop; k++) { const y = 1 - (k + .5) / nTop * 1.05, a = k * GOLDEN, r = sqrt(max(0, 1 - y * y)), n = [cos(a) * r, y, sin(a) * r]; parts.feather(put(add(SHEEP.neck, [.02 + n[0] * .085, .075 + n[1] * .065, n[2] * .08])), add(n, [.5, -.5, 0]), n, { len: size * .08, width: .45, kind: KIND.curl, bones: [first + 1], bend: 1, c: c[0], ao: .9 }); }
  // and a woolly neck, half on the body and half on the head
  const nNeck = floor(curls * .16); for (let k = 0; k < nNeck; k++) { const t = (k + .5) / nNeck, a = k * GOLDEN, d = [0, cos(a), sin(a)]; parts.feather(put([mix(.3, .43, t), mix(.67, .73, t) + d[1] * mix(.19, .1, t), d[2] * mix(.18, .1, t)]), add([-.6, -.4, 0], d, .35), d, { len: size * .1, width: .42, kind: KIND.curl, bones: [first, first + 1, t], bend: 1, c: c[floor(rnd() * c.length)], ao: .7 }); }
  for (const s of [1, -1]) parts.feather(put(add(SHEEP.neck, [.035, .065, s * .07])), [-.25, -.05, s], [.4, 1, 0], { len: size * .15, width: .34, kind: KIND.petal, bones: [first + 1], bend: .6, hinge: 1.5, c: holy ? [P.pink, P.lake] : [P.black, P.lake], ao: .9 });
  for (const s of [1, -1]) parts.eye(put(add(SHEEP.neck, holy ? [.118, .03, s * .056] : [.105, .022, s * .066])), [holy ? .95 : .42, .12, s], [0, 1, 0], { size: size * (holy ? .052 : .036), bones: [first + 1], kind: 1, hue: .13, lid: holy ? P.gold : P.black, phase: .5 });
  if (holy) parts.eye(put(add(SHEEP.neck, [.118, .098, 0])), [1, .55, 0], [-.4, 1, 0], { size: size * .042, bones: [first + 1], hue: .6, lid: P.vermilion, phase: .8 });
  if (eyes) for (let k = 0; k < eyes; k++) { const y = .92 - 1.5 * (k + .5) / eyes, a = k * GOLDEN + .7, r = sqrt(1 - y * y), n = [cos(a) * r, y, sin(a) * r]; if (n[0] > .7) continue; const z = norm([n[0] / .47, n[1] / .285, n[2] / .255]); parts.eye(put(add(SHEEP.body, [n[0] * .52, n[1] * .33, n[2] * .3])), z, Y, { size: size * (.026 + .022 * rnd()), bones: [first], kind: 1, lid: P.gold, open: -1 }); }
}
// lumps under the wool; the face is several, so that it can chew
export const sheepLumps = (first, size, dark, holy) => [
  { bone: first, at: scale(SHEEP.body, size), size: scale([.45, .27, .24], size), colour: holy ? P.fleece : P.fleece },
  { bone: first + 1, at: scale(add(SHEEP.neck, [.045, .02, 0]), size), size: scale([.1, .088, .075], size), colour: dark },
  { bone: first + 1, at: scale(add(SHEEP.neck, [.13, -.03, 0]), size), size: scale([.105, .055, .05], size), colour: dark, turn: turn(Z, -.42) },
  { bone: first + 2, at: scale(add(SHEEP.neck, [.115, -.068, 0]), size), size: scale([.085, .026, .038], size), colour: dark, turn: turn(Z, -.42) },
  ...(holy ? [1, -1].map(z => ({ bone: first + 1, at: scale(add(SHEEP.neck, [.215, -.052, z * .022]), size), size: scale([.012, .008, .012], size), colour: P.black })) : []),
  ...SHEEP.legs.map((l, i) => ({ bone: first + 3 + i, at: scale(add(l, [0, -.2, 0]), size), size: scale([.034, .235, .034], size), colour: dark })),
];
// seven bones: body, head, jaw, four legs. graze: 0 looks up, 1 has its nose in the grass.
export function sheepBones(out, first, root, size, { graze = 0, yaw = 0, nod = 0, chew = 0, stride = 0, walk = 0, bob = 0 }) {
  const at = v => scale(v, size), body = join(root, bone(turn(Z, bob * .03), at([0, bob * .012, 0])));
  out[first] = body;
  const head = join(body, pivot(qmul(turn(Y, yaw), turn(Z, -graze * 1.25 + nod)), at([.33, .68, 0]))), drop = scale([graze * .03, -graze * .2, 0], size); head.p = add(head.p, qrot(body.q, drop), body.s);
  out[first + 1] = head; out[first + 2] = join(head, pivot(qmul(turn(Z, -abs(chew) * .1), turn(Y, chew * .16)), at(add(SHEEP.neck, [.04, -.05, 0]))));
  SHEEP.legs.forEach((l, i) => { out[first + 3 + i] = join(root, pivot(turn(Z, sin(stride + [0, PI, PI * .5, PI * 1.5][i]) * .4 * walk), at(l))); });
}

export function theSheep() {
  const parts = new Parts(FEATHERS, EYES, 9), S = 40;
  // bones: 0-6 sheep, 7-10 wheels for feet, 11-16 two small wings, 17 halo
  sheep(parts, 0, { size: S, curls: 2500, holy: true, eyes: 210, c: [[P.fleece, P.white], [P.fleece, P.pink], [P.white, P.sky], [P.fleece, P.yellow]], shift: [0, -.62, 0] });
  for (const side of [1, -1]) wing(parts, side > 0 ? 11 : 14, { side, size: 36, colours: RAINBOW, n: 30, rows: 5, eyes: 10, eyeSize: .036, back: false, front: -40 });
  // little feathers down the legs
  SHEEP.legs.forEach((l, i) => { for (let k = 0; k < 90; k++) { const a = k * GOLDEN, y = .02 - .34 * (k / 90), d = [cos(a), 0, sin(a)]; parts.feather(scale(add(add(l, [0, -.62 + y, 0]), d, .034), S), add([0, -1, 0], d, .22), d, { len: S * .06, width: .32, kind: KIND.scale, bones: [3 + i], hinge: .3, bend: .4, c: [[P.ultramarine, P.sky], [P.vermilion, P.yellow], [P.verdigris, P.white]][floor(k / 9) % 3], ao: .9 }); } });
  // wheels for feet, with fire
  for (let w = 0; w < 4; w++) { for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, d = [cos(a), sin(a), 0]; for (const f of [1, -1]) parts.eye(add(scale(d, 3.2), [0, 0, f * .62]), [0, 0, f], d, { size: .42, bones: [7 + w] }); }
    for (let k = 0; k < 40; k++) { const a = k / 40 * TAU, d = [cos(a), sin(a), 0], t = [sin(a), -cos(a), 0]; parts.feather(scale(d, 3.5), add(d, t, 1.1), k & 1 ? Z : t, { len: 1.6 + 1.2 * parts.rnd(), width: .2, kind: KIND.flame, bones: [7 + w], hinge: 1, bend: .5, c: [P.vermilion, P.yellow] }); } }
  for (let k = 0; k < 84; k++) { const a = k / 84 * TAU, d = [cos(a), 0, sin(a)]; parts.feather(scale(d, 6.4), add(d, Y, .5), Y, { len: 3.4, width: .2, kind: KIND.flame, bones: [17], hinge: 1, c: [P.vermilion, P.yellow] }); }
  parts.finish();
  return {
    parts, wheels: [...[0, 1, 2, 3].map(i => ({ r: 3.2, bone: 7 + i, wide: .5 })), { r: 6, bone: 17, wide: .4 }], lumps: sheepLumps(0, S, P.blush, true).map(l => ({ ...l, at: add(l.at, [0, -.62 * S, 0]) })),
    pose(out, t, { look, chew = 1 }) {
      const root = bone(qmul(turn(Y, -.62 + look[0] * .12 + sin(t * .3) * .05), turn(Z, .03 * sin(t * .5))), [-3, -3 + sin(t * .6) * .8, 0]), low = join(root, bone(STILL, [0, -.62 * S, 0]));
      const seven = []; sheepBones(seven, 0, low, S, { yaw: -.55 + look[0] * .5, nod: look[1] * .3 + .06 + .04 * sin(t * .8), chew: sin(t * 3.4) * chew, bob: sin(t * 1.1) });
      for (const i of [1, 2]) { const at = apply(seven[0], scale([.36, .70, 0], S)); seven[i] = { q: seven[i].q, p: add(at, sub(seven[i].p, at), 1.45), s: seven[i].s * 1.45 }; }
      // the pattern was cut with its belly at the origin, so the bones move it back
      seven.forEach((b, i) => { out[i] = join(b, bone(STILL, [0, .62 * S, 0])); });
      SHEEP.legs.forEach((l, i) => { out[7 + i] = join(low, bone(turn(Z, -t * .8 - i), scale([l[0], .015, l[2]], S))); });
      const flap = sin(t * .9) * .2, back = apply(low, scale([.05, .74, -.1], S));
      for (const side of [1, -1]) wingBones(out, side > 0 ? 11 : 14, bone(turn(Z, side * (.62 + .1 * sin(t * .9 - .5))), [back[0] + side * 3, back[1], back[2] - 7]), { side, size: 36, beat: flap + .1, lag: sin(t * .9 - .7) * .26 + .1, lift: sin(t * .9 + .4) * .1 });
      out[17] = join(out[1], bone(qmul(turn(Z, .2 + .08 * sin(t)), turn(Y, t * .4)), scale([SHEEP.neck[0] + .02, SHEEP.neck[1] - .62 + .27, 0], S)));
    },
  };
}

/* ── 4. Everyone likes flowers ── */

export function flower() {
  const parts = new Parts(FEATHERS, EYES, 10);
  // bones: 0 the flower, 1 its corona, 2-3 slow haloes. Petals open on their hinges; phase is how far out they grow.
  const n = 330, bands = [[P.yellow, P.white], [P.vermilion, P.yellow], [P.yellow, P.minium], [P.white, P.pink], [P.pink, P.vermilion], [P.pink, P.folium], [P.sky, P.ultramarine], [P.white, P.azurite], [P.yellow, P.verdigris], [P.yellow, P.vermilion]];
  const petal = k => { const t = (k + .5) / n, a = k * GOLDEN, d = [cos(a), sin(a), 0], lie = mix(.98, .06, t ** .7); return { t, d, at: add(scale(d, 4.6 + 12 * t), [0, 0, 4 - 13 * t]), y: add(scale(d, cos(lie)), Z, sin(lie)), z: add(scale(d, -sin(lie)), Z, cos(lie)), L: 3.4 + 23 * t ** 1.15 }; }; // the eye shader knows this length too, and the bend and hinge below
  for (let k = 0; k < n; k++) { const { t, at, y, z, L } = petal(k); parts.feather(at, y, z, { len: L, width: mix(.24, .25, t), kind: KIND.petal, bones: [0], bend: mix(.9, -.5, t), hinge: 1 + t * .8, c: bands[min(9, floor(t * 10))], ao: .62 + .5 * t + .2 * parts.rnd(), phase: t }); }
  // filaments, like a passion flower's
  for (let r = 0; r < 4; r++) { const m = 150; for (let k = 0; k < m; k++) { const a = (k + r * .25) / m * TAU, d = [cos(a), sin(a), 0]; parts.feather(add(scale(d, 4.4 + r * .3), [0, 0, 4.6 - r * .4]), add(d, Z, 1.1 - r * .3), [-d[0], -d[1], 1], { len: 4 + r * 1.7, width: .055, kind: KIND.feather, bones: [1], bend: -1 + r * .2, hinge: 1.4, c: [[P.folium, P.white], [P.ultramarine, P.white], [P.white, P.folium], [P.lake, P.yellow]][r], ao: 1, phase: .1 + r * .02 + 6 * k / m }); } }
  for (let k = 0; k < 300; k++) { const t = k / 300, a = k * GOLDEN, d = [cos(a), sin(a), 0]; parts.feather(add(scale(d, 3.4 + t * 1.2), [0, 0, 5.2 - t]), add(d, Z, .9), [-d[0], -d[1], 1], { len: 1.6, width: .3, kind: KIND.scale, bones: [0], bend: -.4, hinge: .5, c: k % 2 ? [P.gold, P.gold] : [P.vermilion, P.yellow], phase: t }); }
  // the middle is an eye, of course
  parts.eye([0, 0, 6.2], Z, Y, { size: 4.2, bones: [0], hue: .55, lid: P.gold, phase: .5 });
  for (let k = 0; k < 34; k++) { const a = k / 34 * TAU, d = [cos(a), sin(a), 0]; parts.eye(add(scale(d, 9.2), [0, 0, 8.2]), add(d, Z, 2), d, { size: .62, bones: [1], lid: P.yellow }); }
  // and there is one on every petal, shut for now. The shader makes them ride (kind 2).
  for (let k = 30; k < n; k++) { const { t, at, y, z } = petal(k); parts.eye(at, z, y, { size: .5 + t * 2.1, bones: [0], open: -1, lid: [P.gold, P.lake, P.gold, P.ultramarine][k % 4], phase: t, kind: 2, hue: k * .137 % 1 }); }
  parts.finish();
  return {
    parts, wheels: [{ r: 44, bone: 2, wide: .7, at: [0, 0, -16] }, { r: 50, bone: 3, wide: .5, at: [0, 0, -20] }], lumps: [{ bone: 0, at: [0, 0, 1.5], size: [5, 5, 4], colour: P.lake }],
    pose(out, t, { look }) {
      const q = qmul(turn(Y, look[0] * .4), turn(X, -look[1] * .35));
      out[0] = bone(qmul(q, turn(Z, sin(t * .11) * .3))); out[1] = bone(qmul(q, turn(Z, -t * .09))); out[2] = bone(turn(Z, t * .04)); out[3] = bone(turn(Z, -t * .03));
    },
  };
}

/* ── 5. Is this small enough? ── */

export function small() {
  const parts = new Parts(FEATHERS, EYES, 11);
  // bones: 0 body, 5-22 six wings. A wren, more or less: everything here is in tenths of a metre.
  for (let w = 0; w < 6; w++) wing(parts, 5 + w * 3, { side: w & 1 ? -1 : 1, size: [1.7, 2, 1.45][w >> 1], colours: [[P.sky, P.white], [P.yellow, P.white], [P.pink, P.white], [P.verdigris, P.white], [P.gold, P.gold]], n: 13, rows: 4, longest: .95 });
  for (let k = 0; k < 420; k++) { const y = 1 - 2 * (k + .5) / 420, a = k * GOLDEN, r = sqrt(1 - y * y), n = [cos(a) * r, sin(a) * r, y]; if (n[2] > .72) continue; parts.feather(scale(n, .56), add(add(n, Z, -1.1), [0, -.5, 0]), n, { len: .3, width: .36, kind: KIND.scale, bones: [0], bend: .7, hinge: .6, c: [[P.white, P.yellow], [P.white, P.pink], [P.pink, P.white], [P.white, P.sky]][k % 4], ao: .85, phase: y }); }
  for (let k = 0; k < 15; k++) { const a = k / 15 * TAU, d = [cos(a), sin(a), 0]; parts.feather(add(scale(d, .4), [0, 0, .42]), add(d, Z, .3), [-d[0], -d[1], 1], { len: .26, width: .3, kind: KIND.scale, bones: [0], bend: -.4, c: [P.gold, P.yellow], phase: k / 15 }); }
  parts.eye([0, 0, .5], Z, Y, { size: .5, bones: [0], hue: .55, lid: P.gold, phase: .5 });
  parts.finish();
  return {
    parts, wheels: [{ r: .52, bone: 2, wide: .035 }], lumps: [{ bone: 0, at: [0, 0, 0], size: [.56, .56, .52], colour: P.white }],
    // shy: 1 hides behind its wings
    pose(out, t, { look, shy = 0, shake = 0 }) {
      const q = qmul(turn(Y, look[0] * .5 * (1 - shy)), turn(X, -look[1] * .4 * (1 - shy) + shy * .25)), jig = [sin(t * 31) * .02 * shake, sin(t * 37 + 1) * .02 * shake, 0];
      out[0] = bone(q, jig); out[2] = join(out[0], bone(qmul(turn(X, PI / 2 - .25), turn(Z, t * .7)), [0, .95 - shy * .16, 0]));
      for (let w = 0; w < 6; w++) {
        const side = w & 1 ? -1 : 1, row = w >> 1, fast = t * 9 - row * .9, busy = row === 1 ? 1 : .35 * (1 - shy);
        const open = [[.12, .35, .95], [.1, .05, .12], [.12, -.3, -1]][row], hide = row === 1 ? 0 : shy;
        // the upper and lower pairs swing round to the front and cross over the eye
        const root = join(out[0], bone(qmul(turn(Y, side * -hide * 1.1), turn(Z, side * mix(open[2], row ? .5 : -.12, hide))), [side * mix(.3, .42, hide), open[1], mix(-.12, .5, hide)]));
        wingBones(out, 5 + w * 3, root, { side, size: [1.7, 2, 1.45][row], beat: sin(fast) * .6 * busy - hide * .9, lag: sin(fast - .8) * .6 * busy - hide * .75, lift: cos(fast) * .16 * busy, fold: hide * .5 + (row === 1 ? shy * .25 : 0) });
      }
    },
  };
}
