// Turns the strokes of a drawing into a body: points, rods between them, and bends with muscles. Used by the page and by the learning worker.
const MOST = 46;          // points in a body, about
const NERVES = 20;        // muscle groups a body can have, at most 24
const hyp = Math.hypot;

const long = s => { let l = 0; for (let i = 1; i < s.length; i++) l += hyp(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); return l; };

// Points at even steps along a stroke, first and last included.
export function even(s, step, least = 1) {
  const l = long(s), n = Math.max(least, Math.round(l / step)), out = [[...s[0]]]; let at = 0, i = 1;
  for (let k = 1; k < n; k++) {
    const want = l * k / n;
    for (;;) { const d = hyp(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); if (at + d >= want || i === s.length - 1) { const t = d ? Math.min(1, (want - at) / d) : 0; out.push([s[i - 1][0] + (s[i][0] - s[i - 1][0]) * t, s[i - 1][1] + (s[i][1] - s[i - 1][1]) * t]); break; } at += d; i++; }
  }
  out.push([...s[s.length - 1]]); return out;
}

export function box(strokes) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const s of strokes) for (const [x, y] of s) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return { x: a, y: b, w: c - a, h: d - b, size: Math.max(c - a, d - b) }; }

const inside = (ring, x, y) => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) odd = !odd; } return odd; };

// strokes: lists of [x, y] with y down, in any unit. size: how large the longest side of the body will be on the planet.
export function build(strokes, size) {
  strokes = strokes.filter(s => s.length > 1 && long(s) > 0);
  const b = box(strokes), k = size / (b.size || 1);
  const placed = strokes.map(s => s.map(([x, y]) => [(x - b.x - b.w / 2) * k, (b.y + b.h / 2 - y) * k])), grain = Math.max(size / 110, placed.reduce((l, s) => l + long(s), 0) / 900); let fine = placed.map(s => even(s, grain, 2));
  const lens = fine.map(long), rings = fine.map((s, i) => { const a = s[0], z = s[s.length - 1]; return hyp(a[0] - z[0], a[1] - z[1]) < Math.min(.16 * size, .22 * lens[i]); });

  // Small marks, and marks inside an outline that touch nothing, are painted on: they ride along. The rest is flesh.
  const near = (s, t) => { let m = 1e9; for (let i = 0; i < s.length; i += 2) for (let j = 0; j < t.length; j += 2) m = Math.min(m, hyp(s[i][0] - t[j][0], s[i][1] - t[j][1])); return m; };
  const longest = lens.indexOf(Math.max(...lens));
  const paint = fine.map((s, i) => { if (i === longest) return false; const q = box([s]).size; if (q < .1 * size) return true;
    return fine.some((t, j) => j !== i && rings[j] && lens[j] > lens[i] && s.every(([x, y]) => inside(t, x, y)) && near(s, t) > .035 * size && lens[i] < .7 * lens[j]); });

  // No more flesh than there is room for: of a hundred little strokes the smallest are painted on too.
  for (;;) { const left = lens.map((l, i) => i).filter(i => !paint[i]), step = Math.max(left.reduce((l, i) => l + lens[i], 0) / MOST, .06 * size); if (left.reduce((n, i) => n + Math.max(1, Math.round(lens[i] / step)) + 2, 0) <= 70 || left.length < 2) break; paint[left.reduce((a, c) => lens[c] < lens[a] ? c : a)] = true; }

  // Points along the flesh.
  const flesh = fine.map((_, i) => i).filter(i => !paint[i]), total = flesh.reduce((l, i) => l + lens[i], 0), step = Math.max(total / MOST, .06 * size);
  let X = [], Y = [], strand = [];
  for (const i of flesh) { const p = even(fine[i], step, lens[i] > step * 1.3 ? 2 : 1), ids = p.map(([x, y]) => (X.push(x), Y.push(y), X.length - 1)); if (rings[i] && ids.length > 4) { ids.ring = true; } ids.of = i; strand.push(ids); }

  // Points that lie on each other become one, and loose ends hold on to what is near.
  const root = X.map((_, i) => i), find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  const home = []; strand.forEach((s, a) => s.forEach((id, n) => home[id] = [a, n]));
  const apart = (i, j) => { const [a, n] = home[i], [c, m] = home[j]; if (a !== c) return 99; const d = Math.abs(n - m), l = strand[a].length; return strand[a].ring ? Math.min(d, l - 1 - d) : d; };
  const gap = (i, j) => hyp(X[i] - X[j], Y[i] - Y[j]);
  for (const s of strand) if (s.ring) root[find(s[s.length - 1])] = find(s[0]);
  const pairs = []; for (let i = 0; i < X.length; i++) for (let j = 0; j < i; j++) if (apart(i, j) > 3) { const d = gap(i, j); if (d < .5 * step) pairs.push([d, i, j]); }
  pairs.sort((p, q) => p[0] - q[0]);
  const joins = new Set(); // no two strands are welded at neighbouring points, or they would become one thick line
  for (const [, i, j] of pairs) { const [a, n] = home[i], [c, m] = home[j]; let clash = false; for (const e of [-1, 0, 1]) for (const f of [-1, 0, 1]) if ((e || f) && joins.has(a + ':' + (n + e) + '/' + c + ':' + (m + f))) clash = true; if (clash) continue; joins.add(a + ':' + n + '/' + c + ':' + m); joins.add(c + ':' + m + '/' + a + ':' + n); root[find(i)] = find(j); }
  strand.forEach((s, a) => { if (!s.ring) for (const e of [s[0], s[s.length - 1]]) {
    let best = -1, d = Math.max(.1 * size, .9 * step); for (let j = 0; j < X.length; j++) if (apart(e, j) > 3 && find(j) !== find(e)) { const g = gap(e, j); if (g < d) { d = g; best = j; } }
    if (best >= 0 && !s.some(i => i !== e && find(i) === find(best))) root[find(e)] = find(best); } });

  const name = new Map(), px = [], py = [], cnt = [], id = i => { const r = find(i); if (!name.has(r)) { name.set(r, px.length); px.push(0); py.push(0); cnt.push(0); } return name.get(r); };
  for (const s of strand) for (let n = 0; n < s.length; n++) { const m = id(s[n]); px[m] += X[s[n]]; py[m] += Y[s[n]]; cnt[m]++; }
  for (let i = 0; i < px.length; i++) { px[i] /= cnt[i]; py[i] /= cnt[i]; }
  const N = px.length, chains = strand.map(s => { const c = s.map(id); c.ring = s.ring; c.of = s.of; return c; });

  const rods = [], bends = [], seen = new Set(), D = (i, j) => hyp(px[i] - px[j], py[i] - py[j]);
  const rod = (a, c, soft) => { const q = a < c ? a * 999 + c : c * 999 + a; if (a === c || seen.has(q)) return; seen.add(q); rods.push({ a, b: c, l: D(a, c), soft }); };
  const bend = (a, m, c, n0, n1, share, reach, soft) => { if (a === m || m === c || a === c) return; const dx = px[m] - px[a], dy = py[m] - py[a], ex = px[c] - px[m], ey = py[c] - py[m], q = hyp(dx, dy) * hyp(ex, ey) || 1; bends.push({ a, b: m, c, cos: (dx * ex + dy * ey) / q, sin: (dx * ey - dy * ex) / q, n0, n1, share, reach, soft }); };
  for (const c of chains) for (let n = 1; n < c.length; n++) rod(c[n - 1], c[n], 1e-7);

  // Bodies that are not joined get a small truss between them.
  for (;;) {
    const part = px.map((_, i) => i), top = i => { while (part[i] !== i) i = part[i]; return i; }; for (const r of rods) part[top(r.a)] = top(r.b);
    let best = null; for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) if (top(i) !== top(j) && (!best || D(i, j) < best[0])) best = [D(i, j), i, j];
    if (!best) break; const [, i, j] = best, beside = m => rods.filter(r => (r.a === m || r.b === m) && !r.truss).map(r => r.a === m ? r.b : r.a), bi = beside(i), bj = beside(j);
    rod(i, j, 1e-6); for (const q of bi) rod(q, j, 1e-6); for (const q of bj) rod(i, q, 1e-6); if (bi[0] != null && bj[0] != null) rod(bi[0], bj[0], 1e-6);
  }

  // How many strands meet in each point.
  const meet = px.map(() => []); chains.forEach((c, a) => c.forEach((m, n) => { if (c.ring && n === c.length - 1) return; const l = c.length; meet[m].push({ a, prev: c.ring ? c[(n + l - 2) % (l - 1)] : c[n - 1], next: c.ring ? c[(n + 1) % (l - 1)] : c[n + 1], end: !c.ring && (n === 0 || n === l - 1) }); }));
  // Nerves: a few along each strand, and one at each joint.
  let want = []; chains.forEach((c, a) => { const m = c.ring ? c.length - 1 : c.length - 2; want.push(m < 1 ? 0 : c.ring ? Math.min(12, Math.max(3, Math.round(m / 4))) : Math.min(12, Math.max(1, Math.round(m / 3)))); });
  const hips = []; meet.forEach((list, m) => { if (list.length < 2) return; list.sort((p, q) => p.end - q.end || chains[q.a].length - chains[p.a].length); for (const e of list.slice(1)) hips.push([m, list[0], e]); });
  let hipN = Math.min(hips.length, 10); while (want.reduce((p, q) => p + q, 0) + hipN > NERVES) { const q = Math.max(...want); if (q <= 1) break; want[want.indexOf(q)]--; }
  let nerves = 0; const take = () => nerves < NERVES ? nerves++ : (nerves++, nerves - 1) % NERVES;
  const STIFF = 5e-4 * (step / .08);
  chains.forEach((c, a) => {
    const l = c.length, m = c.ring ? l - 1 : l - 2, K = want[a]; if (m < 1) return; const ids = Array.from({ length: Math.max(1, K) }, take), all = Math.min(c.ring ? .3 : .55, Math.max((c.ring ? 2.2 : 4) * step / size, 1.2 / m));
    for (let n = 0; n < m; n++) {
      const at = c.ring ? n / m * K : m > 1 ? n / (m - 1) * (K - 1) : 0, f = Math.floor(at), n0 = ids[f % ids.length], n1 = ids[c.ring ? (f + 1) % ids.length : Math.min(f + 1, ids.length - 1)];
      const i = c.ring ? n : n + 1, p = c.ring ? c[(i + l - 2) % (l - 1)] : c[i - 1], q = c.ring ? c[(i + 1) % (l - 1)] : c[i + 1];
      bend(p, c[i], q, n0, n1, at - f, all, STIFF);
    }
  });
  hips.forEach(([m, trunk, e]) => { const n = take(), others = [e.prev, e.next].filter(q => q != null); for (const q of others) { let made = 0; for (const t of [trunk.prev, trunk.next]) if (t != null && t !== q) { bend(t, m, q, n, n, 0, .75, STIFF * .7); made++; } } });
  nerves = Math.min(nerves, NERVES);

  // Closed outlines are filled with something springy.
  for (const c of chains) {
    const l = c.length - (c.ring ? 1 : 0); if (l < 6) continue; const ring = fine[c.of]; if (!c.ring && hyp(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) > .35 * lens[c.of]) continue;
    for (let i = 0; i < l; i++) {
      const ok = []; for (let j = 0; j < l; j++) { const g = Math.min(Math.abs(i - j), l - Math.abs(i - j)); if (g < 3) continue; const a = c[i], z = c[j]; if ([.15, .35, .5, .65, .85].every(t => inside(ring, px[a] + (px[z] - px[a]) * t, py[a] + (py[z] - py[a]) * t))) ok.push([D(a, z), z, g]); }
      ok.sort((p, q) => p[0] - q[0]); if (ok[0]) rod(c[i], ok[0][1], 6e-5); ok.sort((p, q) => q[2] - p[2]); if (ok[0] && ok[0][0] < .6 * size) rod(c[i], ok[0][1], 2.5e-4);
    }
  }

  // The centre of the points is the centre of the body.
  const cx = px.reduce((p, q) => p + q, 0) / N, cy = py.reduce((p, q) => p + q, 0) / N; for (let i = 0; i < N; i++) { px[i] -= cx; py[i] -= cy; } fine = fine.map(s => s.map(([x, y]) => [x - cx, y - cy]));

  // The fine line hangs on the points: each of its points follows up to four, with how much.
  const skin = [], parts = []; fine.forEach((s, i) => {
    const from = skin.length, c = chains.find(q => q.of === i);
    if (c) s.forEach(([x, y], n) => { const at = n / (s.length - 1) * (c.length - 1), f = Math.min(c.length - 2, Math.floor(at)), t = at - f, e = t * t * (3 - 2 * t); skin.push([x, y, c[f], 1 - e, c[f + 1], e, 0, 0, 0, 0]); });
    else { const mx = s.reduce((p, q) => p + q[0], 0) / s.length, my = s.reduce((p, q) => p + q[1], 0) / s.length, o = px.map((_, j) => [hyp(px[j] - mx, py[j] - my), j]).sort((p, q) => p[0] - q[0]).slice(0, 4); while (o.length < 4) o.push([1e9, 0]); let w = o.map(q => 1 / (q[0] + .04 * size) ** 2); const t = w.reduce((p, q) => p + q, 0); w = w.map(q => q / t); s.forEach(([x, y]) => skin.push([x, y, o[0][1], w[0], o[1][1], w[1], o[2][1], w[2], o[3][1], w[3]])); }
    parts.push({ from, to: skin.length, ring: rings[i], flesh: !!c, size: box([s]).size });
  });
  // The pieces of line between the points: a point turns with the pieces that meet in it.
  const bones = []; for (const c of chains) for (let n = 1; n < c.length; n++) if (c[n] !== c[n - 1]) bones.push([c[n - 1], c[n]]);
  // Where the middle of the body was on the sheet, and how much smaller it has become.
  const from = { x: b.x + b.w / 2 + cx / k, y: b.y + b.h / 2 - cy / k, k };
  return { x: px, y: py, rods, bends, nerves, skin, parts, bones, size, low: Math.min(...py), high: Math.max(...py), from };
}
