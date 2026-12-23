// The dominoes. Number n is 5 mm x 1.5^(n-1) tall and stands on a ray from the origin, C times its own height out,
// so the chain looks the same at every scale. Everything about it is a pure function of u, the number being hit now.

export const RATIO = 1.5, H1 = 0.005, LAST = 167;
export const W = .5, T = .15, C = 1.5;
export const height = n => H1 * RATIO ** (n - 1);

// Six boxes of double six, laid by the rules: touching ends match, and each box goes round once and closes on the double blank.
export const tiles = (() => {
  const left = new Set();
  for (let a = 0; a < 7; a++) for (let b = a; b < 7; b++) if (a + b) left.add(a + '' + b);
  const key = (a, b) => a < b ? a + '' + b : b + '' + a;
  const path = [], order = [3, 5, 1, 6, 4, 2, 0];
  const walk = at => {
    if (!left.size) return at === 0;
    for (let i = 0; i < 7; i++) {
      const b = order[(i + path.length * 3) % 7], k = key(at, b);
      if (!left.has(k)) continue;
      left.delete(k); path.push([at, b]);
      if (walk(b)) return true;
      path.pop(); left.add(k);
    }
    return false;
  };
  left.delete('01'); path.push([0, 1]); walk(1);
  path.push([0, 0]);
  return n => path[((n - 1) % 28 + 28) % 28];
})();

// The line of march wanders a little.
export const bend = n => .16 * Math.sin(n * .37 + 1.1) + .10 * Math.sin(n * .171 + .4) - .02;
const place = n => { const a = bend(n), r = C * height(n); return [r * Math.cos(a), r * Math.sin(a)]; };
const yaw = n => {
  const a = place(n - 1), b = place(n), c = place(n + 1);
  const d = (p, q) => { const x = q[0] - p[0], z = q[1] - p[1], l = Math.hypot(x, z); return [x / l, z / l]; };
  const i = d(a, b), o = d(b, c);
  return Math.atan2(i[1] + o[1], i[0] + o[0]);
};

export const stand = n => { const [x, z] = place(n), w = yaw(n); return [x, z, Math.cos(w), Math.sin(w)]; };

// Oriented box of domino n leaning by `lean` (forward positive), in units of S metres.
// axes: x = the way it falls, y = up its height, z = across. c = centre, base = pivot foot.
export function box(n, lean, S) {
  const h = height(n) / S, [px, pz] = place(n), w = yaw(n), cy = Math.cos(w), sy = Math.sin(w), s = Math.sin(lean), c = Math.cos(lean);
  const f = [cy, 0, sy], ax = [cy * c, -s, sy * c], ay = [cy * s, c, sy * s], az = [-sy, 0, cy];
  const side = lean >= 0 ? 1 : -1, foot = [px / S + f[0] * side * T / 2 * h, 0, pz / S + f[2] * side * T / 2 * h];
  const cen = [0, 1, 2].map(i => foot[i] - ax[i] * side * T / 2 * h + ay[i] * h / 2);
  return { n, h, lean, c: cen, ax, ay, az, e: [T / 2 * h, h / 2, W / 2 * h], foot };
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function touch(A, B) { // separating axis test
  const d = [B.c[0] - A.c[0], B.c[1] - A.c[1], B.c[2] - A.c[2]], P = [A.ax, A.ay, A.az], Q = [B.ax, B.ay, B.az];
  const apart = l => {
    const m = dot(l, l); if (m < 1e-6) return false;
    let r = 0;
    for (let i = 0; i < 3; i++) r += Math.abs(dot(P[i], l)) * A.e[i] + Math.abs(dot(Q[i], l)) * B.e[i];
    return Math.abs(dot(d, l)) > r;
  };
  for (const l of P) if (apart(l)) return false;
  for (const l of Q) if (apart(l)) return false;
  for (const p of P) for (const q of Q) if (apart(cross(p, q))) return false;
  return true;
}

// How far n can lean towards `dir` before it meets the box `on`.
function rest(n, on, S, dir = 1, from = 0) {
  const step = .06, max = 1.5;
  let a = from;
  while (a < max && !touch(box(n, dir * (a + step), S), on)) a += step;
  if (a >= max) return dir * max;
  let b = a + step;
  for (let i = 0; i < 9; i++) { const m = (a + b) / 2; touch(box(n, dir * m, S), on) ? b = m : a = m; }
  return dir * a;
}

const fall = s => .42 * s + .58 * s ** 2.6;

// Forward: every box with number in [lo, hi] at time u.
export function forward(u, S, lo, hi) {
  const out = [], head = Math.floor(u);
  let next = null, settled = null;
  for (let n = Math.min(hi, LAST); n >= lo; n--) {
    let lean = 0;
    if (n >= 1 && n <= head && u > 1) {
      if (n === head) lean = rest(n, box(n + 1, 0, S), S) * fall(u - head);
      else if (settled !== null && head - n > 9) lean = settled;
      else { lean = rest(n, next ?? box(n + 1, 0, S), S); if (head - n === 9) settled = lean; }
    }
    next = box(n, lean, S);
    if (n >= 0) out.push(next);
  }
  return out;
}

// Coming back: the big ones are pushed upright and over onto the small ones. u falls from 168 to 0.
export function backward(u, S, lo, hi) {
  const down = forward(LAST + 1, S, Math.max(lo - 1, 0), hi), by = new Map(down.map(b => [b.n, b])), out = [];
  const front = Math.floor(u), s = 1 - (u - front); // domino `front` is swinging over
  let prev = null, settled = null;
  const a0 = by.get(front)?.lean ?? 0;
  for (let n = Math.max(lo, 0); n <= Math.min(hi, LAST); n++) {
    let lean;
    if (n === 0) lean = 0;
    else if (n < front) lean = by.get(n)?.lean ?? 0;
    else if (n === front) { const end = rest(n, box(n - 1, 0, S), S, -1); lean = s < .45 ? a0 * (1 - (s / .45) ** 1.5) : end * fall((s - .45) / .55); }
    else if (settled !== null && n - front > 7) lean = settled;
    else { lean = prev ? rest(n, prev, S, -1) : -1.3; if (n - front === 7) settled = lean; }
    prev = box(n, lean, S);
    out.push(prev);
  }
  // Whoever is still lying on the one that is getting up gets pushed up with it.
  for (let i = out.length - 2; i >= 0; i--) {
    const b = out[i];
    if (b.n < front && b.n > front - 5 && b.n > 0) out[i] = box(b.n, rest(b.n, out[i + 1], S), S);
  }
  return out;
}
