// One day, 21 April, the city's birthday. Midnight is 753 BC and the next midnight is 2026, so an hour is 116 years.
import { clamp, mix, smooth, norm } from './gl.js';
import { LOG } from './log.js';
export const YEARS = 2779, PER_HOUR = YEARS / 24;
export const yearAt = h => -753 + h * PER_HOUR;      // negative is BC
export const hourAt = y => (y + 753) / PER_HOUR;
export const yearLabel = h => { const y = yearAt(clamp(h, 0, 24)); return y < 0 ? `${Math.ceil(-y - 1e-6)} BC` : `AD ${Math.max(1, Math.floor(y + 1e-6))}`; };
export const clock = h => { const m = Math.min(1440, Math.floor(h * 60 + 1e-4)); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

// Seconds of running time against the clock. Each entry stays up long enough to read; empty hours go by quickly.
const PACE = [[0, 0]];
LOG.forEach((e, i) => { const n = LOG[i + 1]; if (n) PACE.push([PACE[i][0] + 2.3 + e.text.length * .052 + e.extra + 2.2 * (n.h - e.h), n.h]); });
export const LENGTH = PACE[PACE.length - 1][0];
// monotone cubic through the points, so the clock changes pace without a jolt
const slope = PACE.map((p, i) => {
  const d = j => (PACE[j + 1][1] - PACE[j][1]) / (PACE[j + 1][0] - PACE[j][0]);
  if (i === 0) return d(0); if (i === PACE.length - 1) return d(i - 1) * .5;
  const a = d(i - 1), b = d(i); return 2 * a * b / (a + b);
});
export function hourOf(sec) {
  sec = clamp(sec, 0, LENGTH);
  let i = 0; while (i < PACE.length - 2 && PACE[i + 1][0] <= sec) i++;
  const [x0, y0] = PACE[i], [x1, y1] = PACE[i + 1], w = x1 - x0, t = (sec - x0) / w, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * w * slope[i] + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * w * slope[i + 1];
}
export function secondOf(h) { let a = 0, b = LENGTH; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; hourOf(m) < h ? a = m : b = m; } return (a + b) / 2; }

// Sun over Rome on that day, summer time. x is east, y is up, z is south.
const LAT = 41.9 * Math.PI / 180;
function body(h, decl) {
  const H = (h - 13.15) * Math.PI / 12, d = decl * Math.PI / 180;
  const e = -Math.cos(d) * Math.sin(H), u = Math.sin(LAT) * Math.sin(d) + Math.cos(LAT) * Math.cos(d) * Math.cos(H), n = Math.cos(LAT) * Math.sin(d) - Math.sin(LAT) * Math.cos(d) * Math.cos(H);
  return norm([e, u, -n]);
}
export const sunAt = h => body(h, 11.8);
export const moonAt = h => body(h + 13.55, -24);    // a full moon, low in the south at midnight

const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
// sun altitude in degrees: [sunlight, zenith, horizon, glow round the sun, exposure]
const SKY = [
  [-16, [0, 0, 0], [.013, .023, .056], [.030, .048, .098], [.0, .0, .0], 1.0],
  [-9, [0, 0, 0], [.024, .046, .120], [.085, .092, .170], [.26, .09, .06], 1.12],
  [-4, [0, 0, 0], [.060, .118, .300], [.320, .225, .300], [1.4, .42, .14], 1.35],
  [-.6, [2.8, .80, .20], [.115, .205, .460], [.440, .320, .350], [2.9, .95, .27], 1.22],
  [3, [11.6, 5.1, 1.8], [.135, .260, .560], [.420, .390, .420], [2.8, 1.28, .48], 1.14],
  [9, [12.8, 7.9, 4.1], [.130, .285, .620], [.430, .490, .570], [1.6, 1.0, .54], 1.10],
  [24, [11.6, 9.1, 6.5], [.115, .295, .690], [.430, .580, .780], [.65, .55, .42], 1.04],
  [60, [12.0, 10.4, 8.4], [.100, .280, .690], [.400, .570, .800], [.45, .42, .36], 1.02],
];
export function light(h) {
  const sun = sunAt(h), moon = moonAt(h), alt = Math.asin(sun[1]) * 180 / Math.PI;
  let i = 0; while (i < SKY.length - 2 && SKY[i + 1][0] < alt) i++;
  const a = SKY[i], b = SKY[i + 1], t = clamp((alt - a[0]) / (b[0] - a[0]));
  const night = 1 - smooth(-9, -1, alt), moonUp = smooth(-.02, .18, moon[1]) * smooth(-4, -9, alt);
  const byMoon = alt < -2.5;
  const col = byMoon ? [.40, .56, .90].map(x => x * moonUp * 1.15) : lerp3(a[1], b[1], t);
  // the light never quite touches the horizon, or the shadows would run to the sea
  const dir = byMoon ? moon : sun, el = Math.max(dir[1], byMoon ? .16 : .035), k = Math.sqrt((1 - el * el) / Math.max(1e-6, dir[0] ** 2 + dir[2] ** 2));
  return { sun, moon, alt, night, moonUp, byMoon, dir: [dir[0] * k, el, dir[2] * k], col, zenith: lerp3(a[2], b[2], t), horizon: lerp3(a[3], b[3], t), glow: lerp3(a[4], b[4], t), exposure: mix(a[5], b[5], t) };
}
