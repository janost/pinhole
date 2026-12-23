// The pile of stones: which one sits where today, where it goes tomorrow, and when it sets off.

// Sorts places by cutting the set in half along its longer side, then each half in half, and so on. Cut two sets
// the same way and places with the same rank lie close together, however unevenly either set is spread.
export function halve(px, py, axes) {
  const X = Float32Array.from(px), Y = Float32Array.from(py), n = X.length, order = new Uint32Array(n), first = !axes; axes ||= new Uint8Array(1 << 18); for (let i = 0; i < n; i++) order[i] = i;
  const cut = (lo, hi, node, x0, x1, y0, y1) => {
    if (lo >= hi) return; const mid = lo + hi >> 1; if (first) axes[node] = x1 - x0 > y1 - y0 ? 1 : 0; const across = axes[node], V = across ? X : Y;
    for (let l = lo, r = hi; r > l;) { const p = V[l + r >> 1]; let i = l, j = r; while (i <= j) { while (V[i] < p) i++; while (V[j] > p) j--; if (i <= j) { let t = X[i]; X[i] = X[j]; X[j] = t; t = Y[i]; Y[i] = Y[j]; Y[j] = t; t = order[i]; order[i] = order[j]; order[j] = t; i++; j--; } } if (mid <= j) r = j; else if (mid >= i) l = i; else break; }
    const c = V[mid]; if (across) { cut(lo, mid, node * 2, x0, c, y0, y1); cut(mid + 1, hi, node * 2 + 1, c, x1, y0, y1); } else { cut(lo, mid, node * 2, x0, x1, y0, c); cut(mid + 1, hi, node * 2 + 1, x0, x1, c, y1); }
  };
  cut(0, n - 1, 1, -142, 142, -142, 142); return { order, axes };
}

export class Pile {
  constructor(count) {
    this.count = count; this.at = new Uint32Array(count); this.to = new Uint32Array(count);
    this.slots = new Uint32Array(count * 6); this.times = new Float32Array(count * 2).fill(1e9); this.left = count; this.end = 0;
    this.x = new Float32Array(count); this.y = new Float32Array(count);
    for (let i = 0; i < count; i++) this.at[i] = i;
  }
  // Where every stone is right now, with the rings turned as they are.
  locate(day, rot, at = this.at) { for (let s = 0; s < this.count; s++) { const k = at[s], a = day.a[k] + rot[day.ring[k]]; this.x[s] = day.r[k] * Math.cos(a); this.y[s] = day.r[k] * Math.sin(a); } }
  // Give every stone a place in the next picture close to its place in this one.
  plan(day, rot, next) { this.locate(day, rot); const { order } = halve(this.x, this.y, next.axes); for (let i = 0; i < this.count; i++) this.to[order[i]] = next.order[i]; this.fill(day, next); this.hold(); }
  fill(day, next) { const { slots, at, to, count } = this; for (let s = 0, o = 0; s < count; s++) { const a = at[s] * 3, b = to[s] * 3; for (let j = 0; j < 3; j++) { slots[o + j] = day.words[a + j]; slots[o + 3 + j] = next.words[b + j]; } o += 6; } }
  hold() { this.times.fill(1e9); this.left = this.count; this.end = 0; }
  settle() { this.at.set(this.to); this.hold(); }
  start(s, t, way) { this.times[s * 2] = t; this.times[s * 2 + 1] = way; this.left--; if (t > this.end) this.end = t; }
  // Rub: everything still waiting within reach of the hand goes. Returns how many went.
  rub(x, y, reach, t, way) { let n = 0; for (let s = 0; s < this.count; s++) { if (this.times[s * 2] < 1e8) continue; const d = Math.hypot(this.x[s] - x, this.y[s] - y); if (d < reach) { this.start(s, t + d * .008 + Math.random() * .05, way ?? Math.atan2(this.y[s] - y, this.x[s] - x)); n++; } } return n; }
  // Send everything still waiting. when(distance, angle, radius) gives the delay.
  send(x, y, t, when) { const list = new Float32Array(this.left); let n = 0; for (let s = 0; s < this.count; s++) { if (this.times[s * 2] < 1e8) continue; const dx = this.x[s] - x, dy = this.y[s] - y, d = when(Math.hypot(dx, dy), this.x[s], this.y[s]); this.start(s, t + d, Math.atan2(dy, dx)); list[n++] = d; } return list; }
}
