'use strict';
// Dance figures. Each takes a place number, how many are dancing and the beat, and fills `o` with a
// position, a facing and who (or what) each hand is holding: a place number, or a point.
const HOME = { x: 1.5, y: 0 };                 // middle of the dancing
const WALL = { x: -9.6, y: 5.0 };             // where the one in tan waits
const river = y => -13.4 - 1.5 * Math.sin(y * .17 + .6) - .35 * Math.sin(y * .41);   // centre of the corridor; the floor shader has the same line
const GOLD = Math.PI * (3 - Math.sqrt(5));

// Beats are walked, not slid: most of the ground is covered just after the beat.
const stepped = b => { const f = Math.floor(b), t = b - f; return f + mix(t, smooth(0, .8, t), .6); };
const swing = (b, n) => .5 - .5 * Math.cos(Math.PI * stepped(b) / n);

const RINGS = [[8, 2.1], [15, 3.98], [22, 5.85], [99, 7.9]];
const ringOf = i => { let k = 0; while (i >= RINGS[k][0]) { i -= RINGS[k][0]; k++; } return [k, i]; };

const Figures = {
  // rings inside rings, hands joined, eight beats round and eight beats back
  ronde(i, n, b, o) {
    const [k, j] = ringOf(i), dir = k % 2 ? -1 : 1;
    if (k === 3) return Figures.promenade(j, n - 45, b, o, RINGS[3][1]);
    const [m, R0] = RINGS[k], R = R0 - .12 * Math.sin(b * Math.PI / 8), a = j / m * TAU + dir * swing(b, 8) * 4.8 / R;
    const base = i - j; o.x = HOME.x + Math.cos(a) * R; o.y = HOME.y + Math.sin(a) * R; o.th = a + Math.PI;
    o.l = base + (j + m - 1) % m; o.r = base + (j + 1) % m;
  },
  // couples walking round the outside, turning as they go
  promenade(j, n, b, o, R = 7.9) {
    const c = j >> 1, m = Math.ceil(n / 2), a = c / m * TAU - b * .052, t = stepped(b) * Math.PI / 8 + c * 1.3, s = j & 1 ? Math.PI : 0;
    o.x = HOME.x + Math.cos(a) * R + Math.cos(t + s) * .82; o.y = HOME.y + Math.sin(a) * R + Math.sin(t + s) * .82; o.th = t + s + Math.PI;
    const p = (j ^ 1); o.l = o.r = p < n ? { place: p - j } : null;
  },
  // mills of six, neighbours turning like gears
  mills(i, n, b, o) {
    const g = Math.floor(i / 6), j = i % 6; if (g >= 10) return Figures.wall(i - 60, n, b, o);
    const row = g < 3 ? 0 : g < 7 ? 1 : 2, col = g - [0, 3, 7][row], w = [3, 4, 3][row], dir = (row + col) % 2 ? 1 : -1, way = b % 32 < 16 ? 1 : -1, tr = dir * way, R = 1.72;
    const cx = HOME.x + (col - (w - 1) / 2) * 5.3, cy = HOME.y + (1 - row) * 5, a = j / 6 * TAU + dir * swing(b, 16) * TAU * .9, hub = { x: cx + Math.cos(a) * .12, y: cy + Math.sin(a) * .12, z: 1.36 };
    o.x = cx + Math.cos(a) * R; o.y = cy + Math.sin(a) * R; o.th = a + Math.PI / 2 * tr; if (tr > 0) o.l = hub; else o.r = hub;
  },
  // longways: lines advance, retire, and cross over
  longways(i, n, b, o) {
    const c = i >> 1, s = i & 1 ? 1 : -1, set = Math.floor(c / 10), col = c % 10; if (set >= 3) return Figures.wall(i - 60, n, b, o);
    const u = b % 16, half = Math.floor(b / 16) % 2 ? -1 : 1; let y = 1.95, sx = 0, turn = 0;
    if (u < 8) y = 1.95 - 1.0 * (.5 - .5 * Math.cos(Math.PI * stepped(u) / 4 % TAU)); else { const t = smooth(8, 14, stepped(u)); y = 1.95 * Math.cos(Math.PI * t); sx = Math.sin(Math.PI * t) * .55; turn = Math.PI * smooth(12, 15.5, u); }
    o.x = HOME.x + .2 + (col - 4.5) * 1.86 + sx * s * half; o.y = HOME.y + (1 - set) * 5.5 + s * half * y; o.th = (s * half > 0 ? -Math.PI / 2 : Math.PI / 2) + turn * s;
    if (u < 8 || u > 15) { const e = s * half; o.l = col + e >= 0 && col + e < 10 ? { place: 2 * e } : null; o.r = col - e >= 0 && col - e < 10 ? { place: -2 * e } : null; }
    else if (u < 12) o.r = { place: i & 1 ? -1 : 1 };
  },
  // every couple on its own pivot, the whole floor turning under them
  allemande(i, n, b, o) {
    const c = i >> 1, s = i & 1 ? Math.PI : 0, R = 1.76 * Math.sqrt(c + .6), a = c * GOLD + b * .012, t = stepped(b) * Math.PI / 4 * (c % 2 ? 1 : -1) + c;
    o.x = HOME.x + Math.cos(a) * R * 1.12 + Math.cos(t + s) * .84; o.y = HOME.y + Math.sin(a) * R * .93 + Math.sin(t + s) * .84; o.th = t + s + Math.PI; o.l = o.r = { place: i & 1 ? -1 : 1 };
  },
  // one long chain through its own loops
  chain(i, n, b, o) {
    const L = 74, f = s => { const u = s / L * TAU, r = 5.1 + 3.4 * Math.cos(u * 3); return [HOME.x + Math.cos(u * 2) * r * 1.12, HOME.y + Math.sin(u * 2) * r * .96]; };
    const s = -i * L / Math.max(n, 44) + stepped(b) * .85, p = f(s), q = f(s + .3); o.x = p[0]; o.y = p[1]; o.th = Math.atan2(q[1] - p[1], q[0] - p[0]);
    o.l = i > 0 ? { place: -1 } : null; o.r = i < n - 1 ? { place: 1 } : null;
  },
  // everybody, all one way, much too fast
  vortex(i, n, b, o) {
    const [k, j] = ringOf(i), m = k === 3 ? Math.max(8, n - 45) : RINGS[k][0], R = (RINGS[k][1] + .5) * (1 + .10 * Math.sin(b * Math.PI / 8 - k * .9)), a = j / m * TAU + stepped(b) * (1.15 / R + .035) + k * .4;
    o.x = HOME.x + Math.cos(a) * R * 1.06; o.y = HOME.y + Math.sin(a) * R; o.th = a + Math.PI / 2 + .35; o.l = { x: o.x - Math.cos(a) * .7, y: o.y - Math.sin(a) * .7, z: 1.5 }; o.r = null;
  },
  // stand back and stare, leaving a way in from the corridor
  court(i, n, b, o) {
    let k = 0, j = i; const cap = [15, 20, 99]; while (j >= cap[k]) { j -= cap[k]; k++; } const m = k === 2 ? Math.max(6, n - 35) : cap[k], R = [5.2, 7.0, 8.8][k], gap = .55 / (1 + k * .3);
    const a = Math.PI + gap + (j + .5) / m * (TAU - gap * 2); o.x = HOME.x + Math.cos(a) * R * 1.05; o.y = HOME.y + Math.sin(a) * R * .97; o.th = a + Math.PI + .1 * Math.sin(b * .4 + i);
  },
  // press back to the edges of the room
  back(i, n, b, o) {
    const k = i % 2, m = Math.ceil(n / 2), a = (i >> 1) / m * TAU + k * .05, R = 1 + k * .17; o.x = HOME.x + .3 + Math.cos(a) * 11.2 * R; o.y = HOME.y + Math.sin(a) * 9.4 * R; o.th = Math.atan2(HOME.y - o.y, HOME.x - o.x);
  },
  // the ball going on elsewhere, around two people it is not looking at
  elsewhere(i, n, b, o) { const c = i >> 1, m = Math.ceil(n / 2), a = c / m * TAU + b * .01, R = 7.6 + (c % 2) * 1.9, t = stepped(b) * Math.PI / 6 * (c % 2 ? 1 : -1) + c, s = i & 1 ? Math.PI : 0;
    o.x = DANCE.x + Math.cos(a) * R * 1.25 + Math.cos(t + s) * .84; o.y = DANCE.y + Math.sin(a) * R + Math.sin(t + s) * .84; o.th = t + s + Math.PI; o.l = o.r = { place: i & 1 ? -1 : 1 }; },
  wall(i, n, b, o) { o.x = [-8.4, -8.2, 10.6, 12][i % 4]; o.y = [7.4, -7.6, 7.6, 5.8][i % 4]; o.th = Math.atan2(-o.y, HOME.x - o.x); },
};
const DANCE = { x: 3.4, y: -1.2 };
