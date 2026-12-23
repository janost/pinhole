// Finds houses. A house is a nucleus: a point c for which 0 -> z*z + c -> ... comes back to 0 exactly, after `period` turnings.
// There is one inside every small copy of the set, and there is a small copy next to every point on the edge.
import { fix, num, step } from './fixed.js';

const hyp = Math.hypot;

/** The first n for which the disc of radius r around c might contain a nucleus of period n, or 0. */
function discPeriod(cx, cy, r, max) {
  let x = 0n, y = 0n, dx = 0, dy = 0;
  for (let n = 1; n <= max; n++) {
    const zx = num(x), zy = num(y);
    [dx, dy] = [2 * (zx * dx - zy * dy) + 1, 2 * (zx * dy + zy * dx)];
    [x, y] = step(x, y, cx, cy);
    const a = hyp(num(x), num(y));
    if (a < r * hyp(dx, dy)) return n;
    if (a > 4) return 0;
  }
  return 0;
}

/** Newton's method on z_period(c) = 0. */
function nucleus(cx, cy, period, r) {
  const x0 = cx, y0 = cy;
  for (let k = 0; k < 40; k++) {
    let x = 0n, y = 0n, dx = 0, dy = 0;
    for (let n = 0; n < period; n++) {
      const zx = num(x), zy = num(y);
      [dx, dy] = [2 * (zx * dx - zy * dy) + 1, 2 * (zx * dy + zy * dx)];
      [x, y] = step(x, y, cx, cy);
      if (hyp(zx, zy) > 1e3) return null;
    }
    const zx = num(x), zy = num(y), q = dx * dx + dy * dy;
    if (!isFinite(q) || !q) return null;
    const sx = (zx * dx + zy * dy) / q, sy = (zy * dx - zx * dy) / q;
    cx -= fix(sx); cy -= fix(sy);
    if (hyp(num(cx - x0), num(cy - y0)) > r * 4) return null;
    if (hyp(sx, sy) < 1e-52) return { x: cx, y: cy };
  }
  return null;
}

/** The orbit of a nucleus as doubles, z_0 = 0 up to z_period = 0. */
export function orbit(c, period) {
  const o = new Float64Array(2 * period + 2);
  let x = 0n, y = 0n;
  for (let n = 1; n < period; n++) {
    [x, y] = step(x, y, c.x, c.y);
    o[2 * n] = num(x); o[2 * n + 1] = num(y);
  }
  return o;
}

/** Size and orientation of the copy round a nucleus: c = nucleus + size * C puts the whole set, in C, on top of it. */
function copySize(o, period) {
  let lx = 1, ly = 0, bx = 1, by = 0;
  for (let n = 1; n < period; n++) {
    const zx = 2 * o[2 * n], zy = 2 * o[2 * n + 1];
    [lx, ly] = [zx * lx - zy * ly, zx * ly + zy * lx];
    const q = lx * lx + ly * ly; bx += lx / q; by -= ly / q;
  }
  const mx = lx * lx - ly * ly, my = 2 * lx * ly;
  const dx = bx * mx - by * my, dy = bx * my + by * mx, q = dx * dx + dy * dy;
  return { x: dx / q, y: -dy / q };
}

function house(cx, cy, r, max) {
  const period = discPeriod(cx, cy, r, max);
  if (period < 2) return null;
  const c = nucleus(cx, cy, period, r);
  if (!c) return null;
  const o = orbit(c, period), s = copySize(o, period), size = hyp(s.x, s.y);
  return size > 0 && isFinite(size) && size < r ? { x: c.x, y: c.y, period, orbit: o, size, turn: Math.atan2(s.y, s.x) } : null;
}

function escapes(cx, cy, max) {
  let x = 0n, y = 0n;
  for (let n = 0; n < max; n++) { [x, y] = step(x, y, cx, cy); if (hyp(num(x), num(y)) > 4) return true; }
  return false;
}

/** Nearest point on the edge of the set from (x, y), by walking down the distance estimate. From indoors, by trying further and further out. */
function toEdge(cx, cy, r, max) {
  for (let q = r * .1, a = 0; q < r * 40 && !escapes(cx, cy, 600); q *= 1.06, a += 2.4) {
    const x = cx + fix(q * Math.cos(a)), y = cy + fix(q * Math.sin(a)); if (escapes(x, y, 600)) { cx = x; cy = y; }
  }
  for (let k = 0; k < 60; k++) {
    let x = 0n, y = 0n, dx = 0, dy = 0, zx = 0, zy = 0, n = 0;
    while (n++ < max && zx * zx + zy * zy < 1e8) {
      [dx, dy] = [2 * (zx * dx - zy * dy) + 1, 2 * (zx * dy + zy * dx)];
      [x, y] = step(x, y, cx, cy); zx = num(x); zy = num(y);
    }
    const a = hyp(zx, zy);
    if (a < 1e4) break;
    // Downhill in potential is along z / z'.
    const q = dx * dx + dy * dy, d = a * Math.log(a) / Math.sqrt(q);
    if (d < r * .02) break;
    const gx = (zx * dx + zy * dy) / q, gy = (zy * dx - zx * dy) / q, g = hyp(gx, gy);
    cx -= fix(gx / g * d * .6); cy -= fix(gy / g * d * .6);
  }
  return [cx, cy];
}

/**
 * Plans a drive from a point the visitor picked, in a view `r` across, to a house at least `depth` deep.
 * Each leg heads for a small copy, then turns off part of the way there, so the scenery of every leg stays round the next.
 */
export function plan(cx, cy, r, depth, seed = 1) {
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 6; i++) rnd();
  let best = null;
  [cx, cy] = toEdge(cx, cy, r, 3000);
  const legs = [];
  for (let leg = 0; leg < 9; leg++) {
    let h = null;
    for (let t = 0, a = rnd() * 7; t < 14 && !h; t++, a += 2.4) {
      const q = t ? r * .12 * Math.sqrt(t) : 0, rr = r * (.09 + .02 * t);
      h = house(cx + fix(q * Math.cos(a)), cy + fix(q * Math.sin(a)), rr, 450);
      if (h && (h.period > 450 || h.size < 1e-31 || h.size > r * .1)) h = null;
    }
    if (!h) break;
    legs.push([h.period, h.size]);
    best = h;
    if (h.size < depth) break;
    // Turn off: somewhere on the ring where the copy's surroundings are at their fanciest.
    const f = .42 + .2 * rnd(), ring = Math.exp(Math.log(r) * (1 - f) + Math.log(h.size) * f), a = rnd() * 6.283;
    r = ring * .3;
    [cx, cy] = toEdge(h.x + fix(ring * Math.cos(a)), h.y + fix(ring * Math.sin(a)), r, 12000);
  }
  return best && { ...best, legs };
}
