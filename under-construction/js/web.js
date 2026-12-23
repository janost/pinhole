// Her web: where every thread goes, the order she lays them in, and the physics that holds it up.
// The web hangs from the edges of the window. Units: the window is 2 high, the hub is near 0,0.
import { random, clamp, mix } from './gl.js';
import { write } from './hand.js';

const G = 5, STEPS = 8, DT = 1 / 480;
// tension, stretch at rest: how hard each kind of thread pulls and how far it gives
const PLUMB = 62, TOP = 1.9;
export const FRAME = 0, RADIUS = 1, SPIRAL = 2, HUB = 3, LETTER = 4, LINE = 5;
const PULL = [1300, 170, 34, 60, 0, 420], GIVE = [.05, .14, .3, .2, 0, .06];

export function makeWeb(aspect, seed, words, rich = 1) {
  const R = random(seed), jit = k => (R() - .5) * k;
  const X = [], M = [], spring = [], curve = [];
  const node = (x, y, m = 1, fixed = 0) => { X.push(x, y, 0); M.push(fixed ? 0 : 1 / m); return M.length - 1; };
  const dist = (a, b) => Math.hypot(X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1]);
  // a spring is [a, b, kind, note]; a curve is what gets drawn: [a, through, b, kind, first spring]
  const tie = (a, b, kind) => spring.push([a, b, kind]) - 1;
  const draw = (a, m, b, kind, s0, s1) => curve.push([a, m, b, kind, s0, s1]) - 1;

  // --- frame
  const wide = aspect > 1, hx = jit(.06), hy = .05, hub = node(hx, hy, 24);
  const rim = wide
    ? [[-1.01, .66], [-.42, 1.01], [.36, 1.01], [1.01, .74], [1.01, -.3], [.52, -1.01], [-.2, -1.01], [-1.01, -.68]]
    : [[-1.01, .6], [-.25, 1.01], [1.01, .8], [1.01, .02], [.8, -1.01], [-.4, -1.01], [-1.01, -.5]];
  const corners = rim.map(([x, y]) => {
    x *= aspect; Math.abs(x) > aspect ? y += jit(.12) : x += jit(.12 * aspect);
    return { x, y, a: Math.atan2(y - hy, x - hx), l: Math.hypot(x - hx, y - hy) };
  }).sort((p, q) => p.a - q.a);
  corners.forEach(c => { c.r = c.l * (.83 + jit(.05)); });
  const reach = (a, i) => { // distance from the hub to the frame at angle a, between corners i and i+1
    const p = corners[i], q = corners[(i + 1) % corners.length], px = Math.cos(p.a) * p.r, py = Math.sin(p.a) * p.r, qx = Math.cos(q.a) * q.r - px, qy = Math.sin(q.a) * q.r - py;
    const cx = Math.cos(a), cy = Math.sin(a), d = cx * qy - cy * qx, l = (px * qy - py * qx) / d, t = (px * cy - py * cx) / d;
    return l * (1 - .3 * t * (1 - t));
  };
  const spokes = [];
  corners.forEach((c, i) => {
    const q = corners[(i + 1) % corners.length], da = (q.a - c.a + 6.2832) % 6.2832, n = Math.max(1, Math.round(da * 5.1));
    for (let k = 0; k < n; k++) { const a = c.a + da * (k + (k ? jit(.3) : 0)) / n; spokes.push({ a, l: k ? reach(a, i) : c.r, corner: k ? null : c }); }
  });
  const N = spokes.length, mean = spokes.reduce((s, q) => s + q.l, 0) / N;
  const pitch = .05, rIn = .125;
  spokes.forEach((s, i) => {
    const at = r => node(hx + Math.cos(s.a) * r, hy + Math.sin(s.a) * r);
    s.p = pitch * Math.pow(s.l / mean, .45);
    s.n = Math.max(3, Math.floor((s.l * .93 - rIn) / s.p));
    s.core = [.026, .044, .062].map(r => at(r + .006 * i / N));
    s.turn = []; for (let l = 0; l <= s.n; l++) s.turn.push(at(rIn + (l + 1 - i / N) * s.p));
    s.end = node(hx + Math.cos(s.a) * s.l, hy + Math.sin(s.a) * s.l, 3);
    s.chain = [hub, ...s.core, ...s.turn, s.end];
    s.springs = []; for (let k = 1; k < s.chain.length; k++) { const q = tie(s.chain[k - 1], s.chain[k], RADIUS); s.springs.push(q); draw(s.chain[k - 1], -1, s.chain[k], RADIUS, q, q); }
    if (s.corner) {
      const c = s.corner, m = 5; let prev = s.end; s.moor = [];
      for (let k = 1; k <= m; k++) { const x = mix(hx + Math.cos(s.a) * s.l, c.x, k / m), y = mix(hy + Math.sin(s.a) * s.l, c.y, k / m), q = node(x, y, 2, k === m), sp = tie(prev, q, FRAME); draw(prev, -1, q, FRAME, sp, sp); s.moor.push([sp, q]); prev = q; }
    }
  });
  spokes.forEach((s, i) => { const q = spokes[(i + 1) % N]; s.rim = tie(s.end, q.end, FRAME); draw(s.end, -1, q.end, FRAME, s.rim, s.rim); });
  for (let k = 0; k < 3; k++) spokes.forEach((s, i) => { const q = spokes[(i + 1) % N], j = i + 1 === N ? k + 1 : k; if (j < 3) { const h = tie(s.core[k], q.core[j], HUB); draw(s.core[k], -1, q.core[j], HUB, h, h); (s.hubs ??= []).push(h); } });

  // the first line, straight down the middle of the window, from somewhere above it
  const plumb = []; for (let k = 0; k <= PLUMB; k++) plumb.push(node(hx, TOP - (TOP + 1.02) * k / PLUMB, .9, k === 0 || k === PLUMB));
  const line = []; for (let k = 1; k < plumb.length; k++) { const q = tie(plumb[k - 1], plumb[k], LINE); line.push(q); draw(plumb[k - 1], -1, plumb[k], LINE, q, q); }

  // --- the sticky spiral, in the order she lays it: { from, at: nodes, on: springs, mid: node between them, i: spoke, l: lap }
  const across = (i, l) => { // sticky thread from spoke i to the next at turn l
    const a = spokes[i], b = spokes[(i + 1) % N], m = i + 1 === N ? l - 1 : l;
    return l <= a.n && m >= 0 && m <= b.n ? [a.turn[l], b.turn[m]] : null;
  };
  const maxTurn = Math.max(...spokes.map(s => s.n)), full = Math.min(...spokes.map(s => s.n));
  const runs = [];
  for (let l = maxTurn; l >= 0; l--) {
    let run = null; const row = [];
    for (let i = 0; i < N; i++) { const s = across(i, l); if (s) { run ??= (row.push([]), row.at(-1)); run.push([i, ...s]); } else run = null; }
    if (l > full && row.length > 1 && row[0][0][0] === 0 && row.at(-1).at(-1)[0] === N - 1) row[0].unshift(...row.pop());
    row.forEach(r => { const mid = spokes[r[r.length >> 1][0]].a; runs.push({ l, r, side: l <= full ? 2 : (wide ? Math.cos(mid) : Math.sin(mid)) < 0 ? 0 : 1 }); });
  }
  runs.sort((a, b) => a.side - b.side || b.l - a.l);
  const spiral = []; let flip = false;
  runs.forEach(({ r, l, side }) => {
    if (side < 2) flip = !flip; else flip = false;
    (flip ? [...r].reverse() : r).forEach(([i, a, b], k) => {
      const p = flip ? b : a, q = flip ? a : b, len = dist(a, b);
      const m = node((X[a * 3] + X[b * 3]) / 2, (X[a * 3 + 1] + X[b * 3 + 1]) / 2, .8), s0 = tie(a, m, SPIRAL), s1 = tie(m, b, SPIRAL);
      spiral.push({ from: p, at: q, on: [s0, s1], mid: m, i, l, len, first: k === 0 }); draw(a, m, b, SPIRAL, s0, s1);
    });
  });

  const nn = M.length, ns = spring.length, nc = curve.length;
  const P = new Float32Array(X), V = new Float32Array(nn * 3), F = new Float32Array(nn * 3), W = new Float32Array(M), live = new Uint8Array(ns), placed = new Uint8Array(nn);
  const A = new Uint16Array(ns), B = new Uint16Array(ns), rest = new Float32Array(ns), K = new Float32Array(ns), kind = new Uint8Array(ns), load = new Float32Array(nn), age = new Float32Array(ns);
  // short stiff threads would shake themselves apart at this time step, so they get softer, and stretched more to pull as hard
  spring.forEach(([a, b, k], i) => {
    A[i] = a; B[i] = b; kind[i] = k; const l = dist(a, b), most = .28 * l / ((W[a] + W[b]) * DT * DT);
    K[i] = Math.min(PULL[k] / GIVE[k], most); rest[i] = l / (1 + PULL[k] / K[i]);
  });
  for (let i = 0; i < nn; i++) { load[i] = .35; if (!M[i] || i === hub) placed[i] = 1; }
  spiral.forEach(s => { load[s.mid] = 1; });
  // which spoke each drawn thread belongs to: that decides its note
  const spokeOf = new Int16Array(ns).fill(-1), turnOf = new Float32Array(ns);
  spokes.forEach((s, i) => { s.springs.forEach((q, k) => { spokeOf[q] = i; turnOf[q] = k / s.springs.length; }); s.moor?.forEach(([q]) => { spokeOf[q] = i; turnOf[q] = 1; }); spokeOf[s.rim] = i; turnOf[s.rim] = 1; s.hubs?.forEach(q => { spokeOf[q] = i; }); });
  spiral.forEach(s => s.on.forEach(q => { spokeOf[q] = s.i; turnOf[q] = s.l / maxTurn; }));

  // --- dew. A bead sits on a drawn thread at t and has its own size and moment of arrival
  const bead = [];
  const RD = random(seed + 9);
  curve.forEach(([a, , b, k], c) => {
    const len = dist(a, b); if (k === LINE || k === HUB) return;
    let s = RD() * .01;
    while (s < len) {
      const u = RD(), big = k === SPIRAL ? (u > .93 ? .0075 + RD() * .0055 : u > .7 ? .0042 + RD() * .0028 : .0018 + RD() * .0018) : (u > .97 ? .005 + RD() * .004 : .0013 + RD() * .0015);
      const gap = k === SPIRAL ? .0022 + RD() * RD() * .010 : .008 + RD() * .03; s += big;
      if (s + big * .5 < len) bead.push({ c, t: s / len, r: big, born: clamp(RD() * .75 + (big < .004 ? .0 : .12)), ph: RD(), drop: 0 });
      s += big + gap / rich;
    }
  });

  const api = {
    aspect, N, spokes, spiral, hub, plumb, line, curve, bead, P, V, placed, live, spokeOf, turnOf, kind, A, B, nn, ns, nc, corners,
    dew: 0, letters: [], free: false,
    x: i => P[i * 3], y: i => P[i * 3 + 1], z: i => P[i * 3 + 2],
    // how far down the first line height y is, counted in nodes
    down: y => clamp((TOP - y) / (TOP + 1.02) * PLUMB, 0, PLUMB - .01),
    where: i => placed[i] ? [P[i * 3], P[i * 3 + 1]] : [X[i * 3], X[i * 3 + 1]],
    put(i, x, y, z = 0) { P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; V[i * 3] = V[i * 3 + 1] = V[i * 3 + 2] = 0; placed[i] = 1; },
    lay(s) { live[s] = 1; age[s] = 0; }, // it takes up the strain over the next moment
    cut(s) { live[s] = 0; },
    // A thread laid between two points that already exist: the nodes in between start on the straight line.
    span(list, t = 1) {
      const a = list[0], b = list.at(-1), ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
      const bx = placed[b] ? P[b * 3] : X[b * 3], by = placed[b] ? P[b * 3 + 1] : X[b * 3 + 1];
      const L = Math.hypot(X[b * 3] - X[a * 3], X[b * 3 + 1] - X[a * 3 + 1]);
      list.forEach(i => { if (placed[i]) return; const f = Math.hypot(X[i * 3] - X[a * 3], X[i * 3 + 1] - X[a * 3 + 1]) / L; if (f <= t) api.put(i, ax + (bx - ax) * f, ay + (by - ay) * f, az * (1 - f)); });
    },
    hit(i, fx, fy, fz) { if (!M[i]) return; V[i * 3] += fx; V[i * 3 + 1] += fy; V[i * 3 + 2] += fz; },
    // Everything at once, for a window that has just been turned round.
    finish() { api.free = true; for (let i = 0; i < nn; i++) placed[i] = 1; for (let s = 0; s < ns; s++) { live[s] = kind[s] === LINE ? 0 : 1; age[s] = 1; } },

    // wind: { x, z, t }, hand: { x, y, vx, vy, on } moving air,
    // grab: { x, y, x0, y0, list: [{ i, x, y, w }] } a handful of threads being pulled
    step(dt, wind, hand, grab) {
      const n = Math.min(STEPS, Math.max(1, Math.round(dt / DT))), h = Math.min(dt / n, DT * 1.05), g = G * (.12 + api.dew), damp = Math.exp(-1.5 * h), dampZ = Math.exp(-1.15 * h);
      for (let s = 0; s < ns; s++) if (age[s] < 1) age[s] = Math.min(1, age[s] + dt * 1.6);
      for (let q = 0; q < n; q++) {
        F.fill(0);
        for (let s = 0; s < ns; s++) {
          if (!live[s]) continue;
          const a = A[s] * 3, b = B[s] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = Math.sqrt(x * x + y * y + z * z) + 1e-9, e = l / rest[s] - 1;
          if (e <= 0) continue;
          const along = ((V[b] - V[a]) * x + (V[b + 1] - V[a + 1]) * y + (V[b + 2] - V[a + 2]) * z) / l, f = (K[s] * Math.min(e, 1.5) * age[s] + along * 22 / (W[A[s]] + W[B[s]])) / l, fx = f * x, fy = f * y, fz = f * z;
          F[a] += fx; F[a + 1] += fy; F[a + 2] += fz; F[b] -= fx; F[b + 1] -= fy; F[b + 2] -= fz;
        }
        if (grab) for (const { i, x, y, w } of grab.list) { const j = i * 3, k = 2400 * w; F[j] += (x + (grab.x - grab.x0) * w - P[j]) * k - V[j] * 40 * w; F[j + 1] += (y + (grab.y - grab.y0) * w - P[j + 1]) * k - V[j + 1] * 40 * w; F[j + 2] += (.10 * w - P[j + 2]) * k * .3; }
        for (let i = 0, j = 0; i < nn; i++, j += 3) {
          const w = W[i]; if (!w || !placed[i] || i === hub && !api.free) continue;
          const x = P[j], y = P[j + 1], ph = x * 2.1 + y * 1.3, gust = Math.sin(wind.t * 1.1 + ph) + .5 * Math.sin(wind.t * 2.3 - ph * 1.9);
          let ax = (F[j] + wind.x * gust) * w, ay = F[j + 1] * w - g * load[i], az = (F[j + 2] + wind.z * (gust + .6)) * w;
          if (hand.on) { const dx = x - hand.x, dy = y - hand.y, d = dx * dx + dy * dy; if (d < .09) { const k = Math.exp(-d * 60); ax += hand.vx * k * 5; ay += hand.vy * k * 5; az -= (Math.abs(hand.vx) + Math.abs(hand.vy)) * k * 6; } }
          V[j] = (V[j] + ax * h) * damp; V[j + 1] = (V[j + 1] + ay * h) * damp; V[j + 2] = (V[j + 2] + az * h) * dampZ;
          P[j] += V[j] * h; P[j + 1] += V[j + 1] * h; P[j + 2] += V[j + 2] * h;
        }
      }
    },
    settle(seconds) { const w = { x: 0, z: 0, t: 0 }, h = { on: false }; for (let t = 0; t < seconds; t += 1 / 60) { api.step(1 / 60, w, h); for (let i = 0; i < V.length; i++) V[i] *= .9; } },

    // The window changed shape: stretch the web with it.
    stretch(to) {
      const k = to / api.aspect, before = new Float32Array(ns);
      for (let s = 0; s < ns; s++) { const a = A[s] * 3, b = B[s] * 3; before[s] = Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1]); }
      for (let i = 0; i < nn; i++) { P[i * 3] *= k; X[i * 3] *= k; V[i * 3 + 2] += (R() - .5) * 6 * Math.min(1, Math.abs(k - 1) * 8); }
      for (let s = 0; s < ns; s++) { const a = A[s] * 3, b = B[s] * 3; rest[s] *= Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1]) / (before[s] || 1); }
      api.aspect = to;
    },

    // Point on the web near design position x,y, as spoke pair + distance, so that lettering moves with the threads.
    pin(x, y) {
      let qx = x, qy = y, pin;
      for (let k = 0; k < 6; k++) {
        const hx = P[hub * 3], hy = P[hub * 3 + 1], a = Math.atan2(qy - hy, qx - hx); let i = 0;
        for (let j = 0; j < N; j++) { const p = spokes[j].a, w = (spokes[(j + 1) % N].a - p + 12.566) % 6.2832; if ((a - p + 12.566) % 6.2832 <= w) { i = j; break; } }
        const s = spokes[i], t = spokes[(i + 1) % N], ex = Math.cos(s.a), ey = Math.sin(s.a), fx = Math.cos(t.a), fy = Math.sin(t.a), d = ex * fy - ey * fx, dx = qx - hx, dy = qy - hy;
        const u = (dx * fy - dy * fx) / d, v = (ex * dy - ey * dx) / d; pin = [i, u + v, v / (u + v)];
        const o = api.unpin(pin); qx += x - o[0]; qy += y - o[1];
      }
      return pin;
    },
    along(i, r) {
      const c = spokes[i].chain, d = spokes[i]; let k;
      const at = q => q === 0 ? 0 : q <= 3 ? [.026, .044, .062][q - 1] + .006 * i / N : q <= 3 + d.turn.length ? rIn + (q - 4 + 1 - i / N) * d.p : d.l;
      k = r < .062 ? 3 : 3 + Math.floor((r - rIn) / d.p + i / N); k = clamp(k, 0, c.length - 2);
      while (k > 0 && at(k) > r) k--; while (k < c.length - 2 && at(k + 1) < r) k++;
      const a = c[k] * 3, b = c[k + 1] * 3, t = (r - at(k)) / (at(k + 1) - at(k));
      return [P[a] + (P[b] - P[a]) * t, P[a + 1] + (P[b + 1] - P[a + 1]) * t, P[a + 2] + (P[b + 2] - P[a + 2]) * t];
    },
    unpin([i, r, u]) { const p = api.along(i, r), q = api.along((i + 1) % N, r); return [mix(p[0], q[0], u), mix(p[1], q[1], u), mix(p[2], q[2], u)]; },

    // words: the first goes above the hub, the second below
    letter() {
      const hy = P[hub * 3 + 1], hx = P[hub * 3];
      words.forEach((w, k) => {
        const { strokes, width } = write(w, .13), s = Math.min(.18, api.aspect * 1.3 / width), base = k ? hy - .155 - s * 2.1 : hy + .2;
        strokes.forEach(p => {
          let len = 0; const pts = p.map(([x, y], i) => { if (i) len += Math.hypot(x - p[i - 1][0], y - p[i - 1][1]) * s; return { pin: api.pin(hx + x * s, base + y * s), s: len, p: [0, 0, 0], sharp: p.corners.includes(i) }; }); const beads = [];
          for (let i = 0; i < pts.length - 1; i++) { const L = pts[i + 1].s - pts[i].s; for (let q = RD() * .008; q < L; q += .0055 + RD() * .009) beads.push({ i, t: q / L, x: (RD() - .5) * .011, y: (RD() - .5) * .011, r: .0011 + RD() * RD() * .0034, born: RD() * .8, ph: RD() }); }
          api.letters.push({ pts, beads, k, done: 0 });
        });
      });
    },
  };
  return api;
}
