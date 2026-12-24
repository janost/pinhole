// The drawing on the desktop: a few pen strokes. Every point knows when it was drawn, and a window shows the desktop a moment late, so a line that is being
// drawn runs on into all the windows, one depth after another.

const NEVER = 1e9, SLACK = [.0005, .004, .02];   // how far a simplified line may stray, for large, middling and small windows, in half heights

export class Ink {
  constructor(renderer) { this.r = renderer; this.strokes = []; this.changed = false; }

  begin(width = .02, taper = 0) { const s = { width, taper, points: [], open: true }; this.strokes.push(s); return s; }
  add(s, x, y, time) { s.points.push({ x, y, born: time, dies: NEVER }); this.changed = true; }
  end(s) { s.open = false; this.changed = true; }

  /** Takes strokes away again, each from the end it was started at. */
  wipe(time, seconds = .7, some = this.strokes) { for (const s of some) { s.open = false; s.points.forEach((p, n) => { p.dies = Math.min(p.dies, time + seconds * n / s.points.length); }); } this.changed = true; }
  get live() { return this.strokes.filter(s => s.points.length > 1 && s.points.at(-1).dies >= NEVER); }

  tick(time) {
    const kept = this.strokes.filter(s => s.open || (s.points.length > 1 && s.points.at(-1).dies > time - 8)); if (kept.length !== this.strokes.length) { this.strokes = kept; this.changed = true; }
    if (!this.changed) return; this.changed = false;
    SLACK.forEach((slack, level) => {
      const out = [];
      for (const s of this.strokes) {
        const p = s.points, keep = simplify(p, slack), n = p.length - 1;
        const end = i => Math.min(1, i / 5), wide = i => s.width * (s.taper ? 1 + (s.taper - 1) * i / n : .7 + .3 * Math.sin(Math.PI / 2 * end(i)) * (s.open ? 1 : Math.sin(Math.PI / 2 * end(n - i))));
        for (let i = 1; i < keep.length; i++) { const a = p[keep[i - 1]], b = p[keep[i]], v = wide(keep[i - 1]), w = wide(keep[i]); for (const [x, y] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) out.push(a.x, a.y, b.x, b.y, v, w, a.born, b.dies, x, y); }
      }
      this.r.drawing(level, new Float32Array(out.length > 360000 ? out.slice(0, 360000) : out));
    });
  }
}

/** The points of a line that matter (Douglas and Peucker), as indices. */
function simplify(p, slack) {
  if (p.length < 3) return p.map((_, n) => n);
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const todo = [[0, p.length - 1]];
  while (todo.length) {
    const [i, j] = todo.pop(), a = p[i], b = p[j], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy; let far = slack, at = -1;
    for (let n = i + 1; n < j; n++) { const t = l ? Math.max(0, Math.min(1, ((p[n].x - a.x) * dx + (p[n].y - a.y) * dy) / l)) : 0, d = Math.hypot(p[n].x - a.x - t * dx, p[n].y - a.y - t * dy); if (d > far) { far = d; at = n; } }
    if (at >= 0) { keep[at] = 1; todo.push([i, at], [at, j]); }
  }
  return [...keep.keys()].filter(n => keep[n]);
}

/** A smooth line through a few points, for the hand that draws by itself. */
export function curve(points, count = 60) {
  const out = [], n = points.length - 1, at = i => points[Math.max(0, Math.min(n, i))];
  for (let k = 0; k <= count; k++) {
    const u = k / count * n, i = Math.min(n - 1, Math.floor(u)), t = u - i, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([0, 1].map(e => .5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t)));
  }
  return out;
}
