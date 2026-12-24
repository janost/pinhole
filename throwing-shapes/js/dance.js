// The dancer. dance.bin holds real dances (motion capture, see workshop/pack.py), 16 beats each at 120 beats a minute.
// This file turns a beat into a body: joints, then hair and skirt that swing after it, then the flat capsules the pictures are made of.

export const PHRASES = ['stomp', 'lunge', 'krump', 'spread', 'crouch', 'wave', 'point', 'frame', 'tango', 'twirl', 'cross', 'toprock', 'house', 'jack', 'lock', 'bow', 'plie', 'swing', 'leap', 'kick', 'attitude', 'balance', 'reach', 'jete', 'sway', 'solo1', 'solo2', 'solo3', 'solo4', 'street1', 'street2', 'battle'];
const FRAMES = 240, STRIDE = 69, JOINTS = 22;
const PARENT = [-1, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, 12, 13, 14, 16, 17, 18, 19];
const OFFSET = [[0, 0, 0], [.07, -.08, 0], [-.07, -.08, 0], [0, .11, -.02], [.03, -.39, 0], [-.03, -.39, 0], [0, .135, .01], [0, -.41, -.03], [0, -.41, -.03], [0, .055, .01], [.02, -.06, .13], [-.02, -.06, .13], [0, .21, -.03], [.075, .115, -.02], [-.075, .115, -.02], [0, .09, .04], [.11, .04, -.01], [-.11, .04, -.01], [.26, 0, -.02], [-.26, 0, -.02], [.25, 0, 0], [-.25, 0, 0]];

// Points of a pose after the 22 joints.
export const PT = { palmL: 22, palmR: 23, tipL: 24, tipR: 25, thumbL: 26, thumbR: 27, toeL: 28, toeR: 29, heelL: 30, heelR: 31, chin: 32, crown: 33, nose: 34, bun: 35, tail1: 36, tail2: 37, tail3: 38, head: 39, waistL: 40, waistR: 41, back: 42, hem: 43 };
const HEM = 12; export const POINTS = PT.hem + HEM;

let data;
export async function load(url) { data = new Int16Array(await (await fetch(url)).arrayBuffer()); }

// Quaternions live in flat arrays, four numbers each.
const qmul = (o, i, a, j, b, k) => {
  const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
const turn = (q, i, x, y, z, o) => {
  const a = q[i], b = q[i + 1], c = q[i + 2], w = q[i + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
  o[0] = x + w * tx + b * tz - c * ty; o[1] = y + w * ty + c * tx - a * tz; o[2] = z + w * tz + a * ty - b * tx; return o;
};

// The recorded pose at a beat of a phrase: 3 root numbers into r, 22 quaternions into q.
function sample(phrase, beat, r, q) {
  const f = (((beat % 16) + 16) % 16) * 15, f0 = Math.min(FRAMES - 1, f | 0), f1 = Math.min(FRAMES - 1, f0 + 1), t = f - f0;
  const a = (PHRASES.indexOf(phrase) * FRAMES + f0) * STRIDE, b = a + (f1 - f0) * STRIDE;
  for (let k = 0; k < 3; k++) r[k] = (data[a + k] + (data[b + k] - data[a + k]) * t) / 8000;
  for (let j = 0; j < JOINTS; j++) {
    const i = a + 3 + j * 3, l = b + 3 + j * 3, ax = data[i] / 32767, ay = data[i + 1] / 32767, az = data[i + 2] / 32767, aw = Math.sqrt(Math.max(0, 1 - ax * ax - ay * ay - az * az));
    let bx = data[l] / 32767, by = data[l + 1] / 32767, bz = data[l + 2] / 32767, bw = Math.sqrt(Math.max(0, 1 - bx * bx - by * by - bz * bz));
    if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
    const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t, w = aw + (bw - aw) * t, n = 1 / Math.hypot(x, y, z, w), o = j * 4;
    q[o] = x * n; q[o + 1] = y * n; q[o + 2] = z * n; q[o + 3] = w * n;
  }
}

const W = new Float32Array(JOINTS * 4), v3 = [0, 0, 0];
// Forward kinematics: joints and the hard points of head, hands and feet.
function skeleton(r, q, P) {
  for (let j = 0; j < JOINTS; j++) {
    const p = PARENT[j];
    if (p < 0) { for (let k = 0; k < 4; k++) W[k] = q[k]; P[0] = r[0]; P[1] = r[1]; P[2] = r[2]; continue; }
    turn(W, p * 4, ...OFFSET[j], v3); for (let k = 0; k < 3; k++) P[j * 3 + k] = P[p * 3 + k] + v3[k];
    qmul(W, j * 4, W, p * 4, q, j * 4);
  }
  const put = (i, j, x, y, z) => { turn(W, j * 4, x, y, z, v3); for (let k = 0; k < 3; k++) P[i * 3 + k] = P[j * 3 + k] + v3[k]; };
  put(PT.palmL, 20, .075, -.004, 0); put(PT.palmR, 21, -.075, -.004, 0); put(PT.tipL, 20, .165, -.024, .006); put(PT.tipR, 21, -.165, -.024, .006);
  put(PT.thumbL, 20, .085, -.012, .06); put(PT.thumbR, 21, -.085, -.012, .06);
  put(PT.toeL, 7, .03, -.066, .175); put(PT.toeR, 8, -.03, -.066, .175); put(PT.heelL, 7, 0, -.055, -.05); put(PT.heelR, 8, 0, -.055, -.05);
  put(PT.chin, 15, 0, -.005, .045); put(PT.crown, 15, 0, .125, .012); put(PT.nose, 15, 0, .05, .125); put(PT.bun, 15, 0, .12, -.055); put(PT.head, 15, 0, .065, .02); put(PT.back, 15, 0, .085, -.03);
  put(PT.waistL, 0, .1, .075, 0); put(PT.waistR, 0, -.1, .075, 0);
}

// The one dance. It never stops: a change of phrase keeps the pose it was in and lets the difference die away over half a second.
export class Dance {
  constructor(phrase) {
    this.phrase = phrase; this.beat = 0; this.r = [0, 0, 0]; this.q = new Float32Array(JOINTS * 4); this.or = [0, 0, 0]; this.oq = new Float32Array(JOINTS * 4); this.age = 9;
    this.P = new Float32Array(POINTS * 3); this.vel = new Float32Array(POINTS * 3); this.past = []; this.left = 0; sample(phrase, 0, this.r, this.q); skeleton(this.r, this.q, this.P);
    for (let i = PT.tail1; i <= PT.tail3; i++) this.P.set(this.P.subarray(PT.bun * 3, PT.bun * 3 + 3), i * 3);
    for (let i = 0; i < HEM; i++) { const a = i / HEM * 6.283; this.P.set([Math.sin(a) * .3, .45, Math.cos(a) * .3], (PT.hem + i) * 3); }
    this.vel.set(this.P);
  }
  step(beat, dt, next) {
    const r = [0, 0, 0], q = new Float32Array(JOINTS * 4), wrap = Math.floor(beat / 16) !== Math.floor(this.beat / 16);
    if (next !== this.phrase || wrap) {
      sample(next, beat, r, q);
      for (let k = 0; k < 3; k++) this.or[k] = this.r[k] - r[k];
      const inv = new Float32Array(4);
      for (let j = 0; j < JOINTS; j++) { const i = j * 4; inv[0] = -q[i]; inv[1] = -q[i + 1]; inv[2] = -q[i + 2]; inv[3] = q[i + 3]; qmul(this.oq, i, this.q, i, inv, 0); if (this.oq[i + 3] < 0) for (let k = 0; k < 4; k++) this.oq[i + k] *= -1; }
      this.phrase = next; this.age = 0;
    }
    this.beat = beat; sample(this.phrase, beat, r, q); this.age += dt;
    const x = Math.min(1, this.age / .5), w = 1 - x * x * x * (x * (6 * x - 15) + 10);
    if (w > 0) for (let j = 0; j < JOINTS; j++) {
      const i = j * 4, h = Math.acos(Math.min(1, this.oq[i + 3])), s = Math.sin(h), k = s < 1e-4 ? w : Math.sin(h * w) / s, o = [this.oq[i] * k, this.oq[i + 1] * k, this.oq[i + 2] * k, Math.cos(h * w)]; qmul(q, i, o, 0, q, i);
    }
    for (let k = 0; k < 3; k++) r[k] += this.or[k] * w;
    this.r = r; this.q = q; const old = this.P.slice(0, PT.hem * 3); skeleton(r, q, this.P);
    // Hair and skirt catch up in small fixed steps.
    this.left = Math.min(.1, this.left + dt); const n = Math.floor(this.left * 120); this.left -= n / 120;
    const now = this.P.slice(0, PT.hem * 3);
    for (let s = 1; s <= n; s++) { const t = s / n; for (let i = 0; i < now.length; i++) if (i < PT.tail1 * 3 || i >= PT.head * 3) this.P[i] = old[i] + (now[i] - old[i]) * t; this.cloth(1 / 120); }
    if (!n) for (let i = 0; i < now.length; i++) this.P[i] = now[i];
    this.past.push({ beat, P: this.P.slice() }); if (this.past.length > 240) this.past.shift();
  }
  // Verlet: `vel` holds where each loose point was one step ago.
  cloth(h) {
    const P = this.P, O = this.vel, f = [0, 0, 0];
    const move = (i, g, keep) => { for (let k = i * 3; k < i * 3 + 3; k++) { const v = Math.max(-.05, Math.min(.05, P[k] - O[k])); O[k] = P[k]; P[k] += v * keep - (k % 3 === 1 ? g * h * h : 0); } };
    const pull = (i, ax, ay, az, len, much = 1) => { const j = i * 3, x = P[j] - ax, y = P[j + 1] - ay, z = P[j + 2] - az, k = (len / (Math.hypot(x, y, z) || 1e-6) - 1) * much; P[j] += x * k; P[j + 1] += y * k; P[j + 2] += z * k; };
    for (let i = PT.tail1; i <= PT.tail3; i++) { move(i, 9, .985); const u = (i - 1) * 3, c = PT.head * 3; pull(i, P[u], P[u + 1], P[u + 2], i === PT.tail1 ? .07 : .1); if (Math.hypot(P[i * 3] - P[c], P[i * 3 + 1] - P[c + 1], P[i * 3 + 2] - P[c + 2]) < .12) pull(i, P[c], P[c + 1], P[c + 2], .12); }
    for (let i = 0; i < HEM; i++) {
      const n = PT.hem + i, j = n * 3, a = i / HEM * 6.283; turn(W, 0, Math.sin(a), 0, Math.cos(a), f); const l = Math.hypot(f[0], f[2]) || 1; f[0] /= l; f[2] /= l; move(n, 8, .982);
      // Some flare of its own; raised knees lift it; it never turns inside out.
      const ax = P[0] + f[0] * .1, ay = P[1] + .05, az = P[2] + f[2] * .1, out = (P[j] - P[0]) * f[0] + (P[j + 2] - P[2]) * f[2]; if (out < .25) { P[j] += f[0] * (.25 - out) * .12; P[j + 2] += f[2] * (.25 - out) * .12; }
      for (const knee of [12, 15]) { const x = P[j] - P[knee], z = P[j + 2] - P[knee + 2], d = Math.hypot(x, z) || .01; if (d < .17 && P[j + 1] < P[knee + 1] + .04) { P[j] += x * (.17 / d - 1) * .5; P[j + 2] += z * (.17 / d - 1) * .5; if (P[knee + 1] > P[1] - .28) P[j + 1] += (P[knee + 1] + .04 - P[j + 1]) * .3; } }
      if (P[j + 1] > ay - .02) P[j + 1] = ay - .02; if (P[j + 1] < .06) P[j + 1] = .06; pull(n, ax, ay, az, .56);
      for (const s of [1, HEM - 1]) { const m = (PT.hem + (i + s) % HEM) * 3; if (Math.hypot(P[j] - P[m], P[j + 1] - P[m + 1], P[j + 2] - P[m + 2]) > .29) pull(n, P[m], P[m + 1], P[m + 2], .29, .5); }
    }
  }
  // The pose some beats ago, or some beats ahead: the recording already knows.
  at(ago) {
    if (ago < 0) { const r = [0, 0, 0], q = new Float32Array(JOINTS * 4), P = this.P.slice(); sample(this.phrase, this.beat - ago, r, q); skeleton(r, q, P); return P; }
    const t = this.beat - ago; for (let i = this.past.length - 1; i >= 0; i--) if (this.past[i].beat <= t) return this.past[i].P; return this.past[0]?.P ?? this.P;
  }
}

// ---- From points to flat capsules -------------------------------------------------------------------------------------------------------
// [from, to, radius, radius, bulge]. The order is the part number the shaders see.
const SPINE = 9;
export const PARTS = [[PT.chin, PT.crown, .064, .088], [PT.head, PT.nose, .035, .012], [PT.back, PT.bun, .082, .072], [PT.bun, PT.tail1, .036, .034], [PT.tail1, PT.tail2, .034, .03], [PT.tail2, PT.tail3, .03, .008], [12, 15, .046, .04],
  [16, 17, .056, .056], [SPINE, 3, .122, .094], [3, 0, .094, .108], [1, 2, .098, .098],
  [16, 18, .05, .04, .004], [18, 20, .04, .025, .005], [20, PT.palmL, .026, .03], [PT.palmL, PT.tipL, .026, .011], [20, PT.thumbL, .016, .01],
  [17, 19, .05, .04, .004], [19, 21, .04, .025, .005], [21, PT.palmR, .026, .03], [PT.palmR, PT.tipR, .026, .011], [21, PT.thumbR, .016, .01],
  [1, 4, .09, .056, .004], [4, 7, .054, .034, .012], [PT.heelL, PT.toeL, .034, .024], [2, 5, .09, .056, .004], [5, 8, .054, .034, .012], [PT.heelR, PT.toeR, .034, .024]];
export const COLS = 64;

function hull(p) {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length > 1 && c(lo.at(-2), lo.at(-1), q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length > 1 && c(up.at(-2), up.at(-1), q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop(); return lo.concat(up);
}

// Writes one dancer into row `row` of the bones table and returns its joints on the picture plane.
// put: x, y, size, yaw, flip, fat (all radii), head (head size), skirt (0 none to 1 full length), tail (ponytail or not)
export function flatten(P, put, table, row) {
  const { x = 0, y = 0, size = 1, yaw = 0, flip = 1, fat = 1, head = 1, skirt = 0, tail = 1, lift = 0, profile = 0 } = put, c = Math.cos(yaw), s = Math.sin(yaw), out = new Float32Array(POINTS * 4);
  for (let i = 0; i < POINTS; i++) {
    let px = P[i * 3] * flip, py = P[i * 3 + 1], pz = P[i * 3 + 2]; if (i === PT.tail1 && !tail) { px = P[PT.bun * 3] * flip; py = P[PT.bun * 3 + 1]; pz = P[PT.bun * 3 + 2]; }
    const X = px * c + pz * s, Z = pz * c - px * s, f = 6 / (6 - Z) * size; out[i * 4] = x + X * f; out[i * 4 + 1] = y + (py + lift) * f; out[i * 4 + 2] = Z; out[i * 4 + 3] = f;
  }
  if (profile) { // the head in side view, whichever way the dancer really looks
    const h = PT.head * 4, set = (i, dx, dy) => { out[i * 4] = out[h] + dx * profile * size; out[i * 4 + 1] = out[h + 1] + dy * size; }; set(PT.nose, .112, -.012); set(PT.bun, -.045, .04); set(PT.back, -.03, .022); set(PT.chin, .026, -.062); set(PT.crown, -.004, .062);
  }
  let o = row * COLS * 4, x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  PARTS.forEach(([a, b, ra, rb], i) => {
    const m = i < 7 && i !== 6 ? head : fat, hide = !tail && i >= 3 && i <= 5, A = a * 4, B = (hide ? a : b) * 4, r1 = hide ? .001 : ra * m * out[A + 3], r2 = hide ? .001 : rb * m * out[B + 3];
    table.set([out[A], out[A + 1], out[B], out[B + 1], r1, r2, out[A + 2], out[B + 2]], o); o += 8;
    x0 = Math.min(x0, out[A] - r1, out[B] - r2); x1 = Math.max(x1, out[A] + r1, out[B] + r2); y0 = Math.min(y0, out[A + 1] - r1, out[B + 1] - r2); y1 = Math.max(y1, out[A + 1] + r1, out[B + 1] + r2);
  });
  let n = 0;
  if (skirt > 0) {
    const g = i => [out[i * 4], out[i * 4 + 1]], mid = [0, 1].map(k => (out[PT.waistL * 4 + k] + out[PT.waistR * 4 + k]) / 2), pts = [g(PT.waistL), g(PT.waistR)];
    for (const [j, r] of [[1, .11], [2, .11], ...(skirt > .7 ? [[4, .075], [5, .075]] : [])]) for (const k of [-1, 1]) pts.push([g(j)[0] + k * r * size, g(j)[1] + (j > 3 ? .02 : 0)]);
    for (let i = 0; i < HEM; i++) { const h = g(PT.hem + i); pts.push([mid[0] + (h[0] - mid[0]) * skirt, mid[1] + (h[1] - mid[1]) * skirt]); }
    const h = hull(pts).slice(0, 16); n = h.length; const at = (row * COLS + 54) * 4; h.forEach((v, i) => { table[at + i * 2] = v[0]; table[at + i * 2 + 1] = v[1]; x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y0 = Math.min(y0, v[1]); });
  }
  table.set([x0, y0, x1, y1, n, out[2], 0, 0], (row * COLS + 62) * 4);
  return out;
}
