// The camera films them by itself: wide, close, low, from above. Whoever drags or zooms has it until they have left it alone for a while.
import { sin, cos, tan, hypot, PI, TAU, min, max, exp, mix, smooth, clamp, sub, len, cross, unit, mixv, mul, apply, lens, lookAt, inverse } from './gl.js';
const TAKE = 3.6; // seconds from one shot to the next
export function makeCamera(pair, calm) {
  // A shot: az, r and y place the eye round the middle between them, at is where it looks, both turning with them if held is 1. slide is how fast it goes round.
  const SHOTS = [
    { long: 17, az: .55, r: 4.75, y: .62, at: [0, .85, 0], fov: 28, held: 0, slide: .035, wide: 1 },
    { long: 11, az: -1.72, r: 1.55, y: 1.70, at: [0, 1.665, .02], fov: 27, held: 1, slide: .03 },
    { long: 13, az: 2.6, r: 3.7, y: .20, at: [0, .93, 0], fov: 34, held: 0, slide: -.05, wide: 1 },
    { long: 10, az: 1.15, r: .92, y: 1.60, at: [.44, 1.49, 0], fov: 27, held: 1, slide: -.03 },
    { long: 12, az: .3, r: 1.7, y: 4.9, at: [0, 1.18, 0], fov: 35, held: 0, slide: .06, wide: .8 },
    { long: 11, az: -2.62, r: 1.75, y: 1.90, at: [-.02, 1.58, .06], fov: 27, held: 1, slide: -.02 }];
  let shot = 0, u = 0, first = true, from = null, yaw = null, free = null, idle = 0, now = null;
  // places on them that one can go close to, standing still between them
  const PLACES = [[0, 1.80, -.18], [-.07, 1.67, .21], [.57, 1.48, 0], [0, 1.45, -.27], [0, 1.15, -.28], [-.22, 1.50, -.22], [.27, 1.45, -.25], [-.08, 1.32, .27], [.25, 1.42, .17], [-.42, 1.40, .1], [-.07, .85, .32], [-.07, .45, .42], [.30, .45, .30], [-.42, .45, .30], [.1, .75, -.26], [-.1, .45, -.25], [.1, .30, -.22]];
  const place = (s, aspect) => { // a shot, in numbers
    const half = tan(s.fov * PI / 360), r = s.wide ? max(s.r, .92 * s.wide / (half * min(aspect, 1.6))) : s.r * max(1, .86 / aspect); const az = s.az + (s.held ? yaw : 0) + s.slide * s.u, c = cos(s.held ? yaw : 0), n = sin(s.held ? yaw : 0); return { az, r, y: s.wide && r > s.r ? mix(s.y, .75, .5) : s.y, at: [s.at[0] * c + s.at[2] * n, s.at[1], -s.at[0] * n + s.at[2] * c], fov: s.fov * PI / 180 }; };
  const blend = (a, b, k) => ({ az: a.az + (((b.az - a.az + PI) % TAU + TAU) % TAU - PI) * k, r: mix(a.r, b.r, k), y: mix(a.y, b.y, k), at: mixv(a.at, b.at, k), fov: mix(a.fov, b.fov, k) });
  const cam = {
    // one more place to go close to, given in the world: the visitor's own town
    mark(p) { const s = sin(pair.yaw), c = cos(pair.yaw), x = p[0] - pair.x, z = p[2] - pair.z; PLACES[17] = [x * c - z * s, p[1], x * s + z * c]; },
    drag(dx, dy) { take(); free.az -= dx * .0052; free.tilt = clamp(free.tilt + dy * .0042, .015, 1.45); idle = 0; },
    zoom(k, x, y) { take(); free.want = clamp(free.want * k, .42, 9); idle = 0; if (k < 1 && now) { // towards whatever is nearest under the pointer
        let best = 9, p = null; for (const q of PLACES) { const w = pair.world(q), c = apply(now.view, w); if (c[3] < .1) continue; const d = hypot((c[0] - x) * now.aspect, c[1] - y) + c[3] * .03; if (d < best) { best = d; p = q; } } free.goal = p; } },
    go(dt, clock, aspect) {
      const h = pair; if (yaw === null) yaw = h.yaw; const e = h.yaw - yaw; yaw += e * (1 - exp(-dt * 5)); let k;
      if (free) {
        idle += dt; free.r += (free.want - free.r) * (1 - exp(-dt * 7)); const near = 1 - smooth(1.6, 4.2, free.r); if (free.goal) free.focus = mixv(free.focus, free.goal, 1 - exp(-dt * 4.5)); free.turned += (yaw - free.last) * near; free.last = yaw; const c = cos(h.yaw), n = sin(h.yaw), f = free.focus, w = mixv([0, .92, 0], [f[0] * c + f[2] * n, f[1], -f[0] * n + f[2] * c], near);
        k = { az: free.az + free.turned, r: free.r * cos(free.tilt), y: w[1] + free.r * sin(free.tilt) - .30 * (1 - near), at: w, fov: .489 }; if (idle > 26) { from = { ...k }; free = null; shot = 0; u = 0; SHOTS[0].u = 0; }
      }
      if (!free) {
        const s = SHOTS[shot]; u += dt; s.u = u; if (u > s.long && !calm) { from = { held: s.held, s, was: u }; shot = (shot + 1) % SHOTS.length; u = 0; SHOTS[shot].u = 0; }
        const t = SHOTS[shot]; t.u = u; k = place(t, aspect); if (first) { const q = calm ? 1 : smooth(.5, 9, u); if (q >= 1) first = false; k = blend({ ...k, r: k.r * .70, y: 1.0, at: [0, 1.06, 0] }, k, q); } if (from) { const q = smooth(0, 1, u / TAKE); if (q >= 1) from = null; else { let a = from; if (from.s) { from.s.u = from.was + u; a = place(from.s, aspect); } k = blend(a, k, q); } }
      }
      const eye = [h.x + k.at[0] * .25 + sin(k.az) * k.r, max(.10, k.y), h.z + k.at[2] * .25 + cos(k.az) * k.r], at = [h.x + k.at[0], k.at[1], h.z + k.at[2]], forward = unit(sub(at, eye)), right = unit(cross(forward, [0, 1, 0])), up = cross(right, forward);
      const proj = lens(k.fov, aspect, .06, 60), view = mul(proj, lookAt(eye, at)); return now = { eye, at, forward, right, up, fov: k.fov, aspect, lens: proj, view, back: inverse(view), mid: apply(view, at), k, close: free && free.r < 1.15 };
    } };
  // from the film to the visitor, without a jump
  function take() { if (free || !now) return; const k = now.k, d = sub(now.eye, now.at), r = len(d); first = false; free = { az: k.az, tilt: Math.asin(clamp(d[1] / r, .015, .99)), r, want: r, focus: [0, 1.4, 0], goal: null, turned: 0, last: yaw }; if (r < 3) { let best = 9; for (const q of PLACES) { const l = len(sub(pair.world(q), now.at)); if (l < best) { best = l; free.focus = q; } } } from = null; }
  return cam;
}
