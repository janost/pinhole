// What the visitor and the cat do to the strings: which ones are touched, how far they are pulled, how they swing back, and which ones break.
const NODES = 14, PIECES = 150; // a broken string is two loose threads

export function createHarp(strings, { calm = false } = {}) {
  const N = strings.count, L = strings.live, data = strings.liveData, slot = new Int16Array(N).fill(-1), ids = new Int32Array(L), amp = new Float32Array(L), age = new Float32Array(L), freq = new Float32Array(L), fade = new Float32Array(L), hook = new Array(L).fill(null);
  const lit = new Float32Array(N), colour = new Float32Array(N * 3), grown = new Float32Array(N).fill(0), wait = new Float32Array(N).fill(1e9); let live = 0, w = 1, h = 1, changed = false, order = null, opening = -1, oldest = 0;
  const loose = [], P = new Float32Array(N * 4); // pixels
  const hooks = new Map(); // one per finger

  function drop(k) { // the last one takes its place
    const id = ids[k]; slot[id] = -1; strings.alive[id * 2 + 1] = 0; changed = true; if (hook[k]) { hook[k].held--; hook[k] = null; } const z = --live; if (k === z) return;
    ids[k] = ids[z]; amp[k] = amp[z]; age[k] = age[z]; freq[k] = freq[z]; fade[k] = fade[z]; hook[k] = hook[z]; hook[z] = null; data.copyWithin(k * 12, z * 12, z * 12 + 12); slot[ids[k]] = k;
  }
  function take(id) {
    if (slot[id] >= 0) return slot[id];
    if (live >= L) { let k = -1; for (let n = 0; n < 24; n++) { oldest = (oldest + 1) % L; if (!hook[oldest] && (k < 0 || amp[oldest] < amp[k])) k = oldest; } if (k < 0) return -1; drop(k); }
    const k = live++; ids[k] = id; slot[id] = k; hook[k] = null; strings.alive[id * 2 + 1] = 255; changed = true; data.set(strings.ends.subarray(id * 4, id * 4 + 4), k * 12); data[k * 12 + 7] = id; return k;
  }
  const seen = id => grown[id] >= 1 && lit[id] > .02;
  function pull(k, c, dx, dy) { const o = k * 12; data[o + 4] = dx; data[o + 5] = dy; data[o + 8] = c; }
  function swing(k, a) { amp[k] = a; age[k] = 0; data[k * 12 + 9] = 0; freq[k] = 3.2 + 900 / (strings.length[ids[k]] + 130); fade[k] = .32 + strings.length[ids[k]] / 2600; hook[k] = null; }

  // Lets go of a string that is off its line by d at c.
  function pluck(id, c, dx, dy) { const k = take(id); if (k < 0) return; pull(k, Math.min(.97, Math.max(.03, c)), dx, dy); swing(k, Math.hypot(dx, dy)); }

  function snap(k, x, y) {
    const id = ids[k], o = id * 4; for (const e of [0, 2]) if (loose.length < PIECES && lit[id] > .02) {
      const ax = P[o + e], ay = P[o + e + 1], p = new Float32Array(NODES * 4), back = 5 + Math.random() * 9; // x, y, and where it was a moment ago
      for (let n = 0; n < NODES; n++) { const t = n / (NODES - 1), px = ax + (x - ax) * t, py = ay + (y - ay) * t, kick = t * t * back / 60; p.set([px, py, px - (ax - x) * kick * .5 + (Math.random() - .5) * 3 * t, py - (ay - y) * kick * .5 + (Math.random() - .5) * 3 * t], n * 4); }
      loose.push({ p, part: Math.hypot(ax - x, ay - y) / (NODES - 1) * .92, colour: [0, 1, 2].map(q => colour[id * 3 + q]), hang: 1 + Math.random() * 3.5, age: 0 });
    }
    drop(k); grown[id] = 0; strings.alive[id * 2] = 0; changed = true; wait[id] = 5 + Math.random() * 9;
  }

  const self = {
    lit, colour, loose, get live() { return live; }, get broken() { let b = 0; for (let n = 0; n < strings.n; n++) b += grown[n] < 1; return b; }, NODES, hooks,
    layout(cw, ch) { w = cw; h = ch; while (live) drop(live - 1); hooks.clear(); loose.length = 0; for (let n = 0; n < strings.n * 4; n += 2) { P[n] = strings.ends[n] * w; P[n + 1] = strings.ends[n + 1] * h; } },
    // Winds every string on again, a few at first and then in a rush.
    restring(seconds) { opening = 0; self.windFor = seconds; order ||= Uint32Array.from({ length: N }, (_, i) => i); for (let i = N - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0, t = order[i]; order[i] = order[j]; order[j] = t; }
      for (let n = 0; n < strings.n; n++) { grown[n] = 0; wait[n] = 1e9; strings.alive[n * 2] = 0; } let k = 0; for (let i = 0; i < N; i++) if (order[i] < strings.n) wait[order[i]] = seconds * Math.cbrt(++k / strings.n); changed = true; },

    // Something moves over the strings from one point to another and catches each one it meets for a moment. Returns how many.
    strum(x0, y0, x1, y1, strength) {
      const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy); if (d < .5) return 0; const a = Math.min(26, 3 + strength) * (calm ? .4 : 1); let hit = 0;
      for (let n = 0, o = 0; n < strings.n; n++, o += 4) {
        const ax = P[o], ay = P[o + 1], bx = P[o + 2] - ax, by = P[o + 3] - ay, s0 = bx * (y0 - ay) - by * (x0 - ax), s1 = bx * (y1 - ay) - by * (x1 - ax); if (s0 > 0 === s1 > 0 || !seen(n)) continue; const k = slot[n]; if (k >= 0 && hook[k]) continue;
        const t = s0 / (s0 - s1), px = x0 + dx * t, py = y0 + dy * t, len = strings.length[n], c = ((px - ax) * bx + (py - ay) * by) / (len * len), side = Math.sign(s1), m = a * (.6 + .8 * Math.random()); pluck(n, c, -by / len * side * m, bx / len * side * m); hit++;
      }
      return hit;
    },
    // The visible strings that pass closest to a point are struck.
    tap(x, y, radius, strength, most = 40) {
      let hit = 0; for (let n = Math.random() * strings.n | 0, i = 0; i < strings.n && hit < most; i++, n = (n + 1) % strings.n) { if (!seen(n)) continue; const o = n * 4, ax = P[o], ay = P[o + 1], bx = P[o + 2] - ax, by = P[o + 3] - ay, len = strings.length[n], off = (bx * (y - ay) - by * (x - ax)) / len; if (Math.abs(off) > radius || slot[n] >= 0 && hook[slot[n]]) continue; const c = ((x - ax) * bx + (y - ay) * by) / (len * len), m = strength * (.5 + Math.random()) * (calm ? .4 : 1) * (off < 0 ? -1 : 1); pluck(n, c, -by / len * m, bx / len * m); hit++; }
      return hit;
    },
    grab(finger, x, y, radius) {
      const H = { x, y, held: 0, snapped: 0, far: 0 }; hooks.set(finger, H);
      for (let n = 0, o = 0; n < strings.n; n++, o += 4) { if (!seen(n)) continue; const ax = P[o], ay = P[o + 1], bx = P[o + 2] - ax, by = P[o + 3] - ay, off = (bx * (y - ay) - by * (x - ax)) / strings.length[n]; if (Math.abs(off) < radius) self.catch(H, n, x, y); }
      return H;
    },
    catch(H, n, x, y) { const o = n * 4, ax = P[o], ay = P[o + 1], bx = P[o + 2] - ax, by = P[o + 3] - ay, len = strings.length[n], c = ((x - ax) * bx + (y - ay) * by) / (len * len); if (c < .02 || c > .98 || slot[n] >= 0 && hook[slot[n]]) return; const k = take(n); if (k < 0) return; hook[k] = H; H.held++; amp[k] = 1; data[k * 12 + 9] = -1; data[k * 12 + 8] = c; },
    // The finger takes along what it has and whatever it meets on the way. Strings that are stretched too far break; their number comes back.
    drag(finger, x, y) {
      const H = hooks.get(finger); if (!H) return 0; const x0 = H.x, y0 = H.y; H.x = x; H.y = y; let snapped = 0;
      if (Math.hypot(x - x0, y - y0) > .5) for (let n = 0, o = 0; n < strings.n; n++, o += 4) { const ax = P[o], ay = P[o + 1], bx = P[o + 2] - ax, by = P[o + 3] - ay; if (bx * (y0 - ay) - by * (x0 - ax) > 0 !== bx * (y - ay) - by * (x - ax) > 0 && seen(n)) self.catch(H, n, x, y); }
      H.far = 0; for (let k = live - 1; k >= 0; k--) if (hook[k] === H) { const n = ids[k], o = n * 4, c = data[k * 12 + 8], cx = P[o] + (P[o + 2] - P[o]) * c, cy = P[o + 1] + (P[o + 3] - P[o + 1]) * c, long = (Math.hypot(P[o] - x, P[o + 1] - y) + Math.hypot(P[o + 2] - x, P[o + 3] - y)) / strings.length[n] - 1; pull(k, c, x - cx, y - cy); H.far = Math.max(H.far, long);
        if (long > .15 + (n * 7919 % 100) * .0011 && snapped < 14) { snap(k, x, y); snapped++; } }
      H.snapped += snapped; return snapped;
    },
    release(finger) { const H = hooks.get(finger); if (!H) return null; hooks.delete(finger); let count = 0, far = 0; for (let k = live - 1; k >= 0; k--) if (hook[k] === H) { const o = k * 12, a = Math.hypot(data[o + 4], data[o + 5]); far = Math.max(far, a); if (a < .6) drop(k); else { swing(k, a); count++; } } return { count, far, snapped: H.snapped }; },

    step(dt) {
      for (let k = live - 1; k >= 0; k--) { const o = k * 12; if (hook[k]) { data[o + 6] = 1.5; continue; } const g = Math.exp(-dt / fade[k]); amp[k] *= g; age[k] += dt; data[o + 4] *= g; data[o + 5] *= g; data[o + 9] = (data[o + 9] + 2 * freq[k] * dt) % 2; data[o + 6] = 1 + Math.min(1.2, amp[k] * .07); if (amp[k] < .35) drop(k); }
      if (opening >= 0 && (opening += dt) > self.windFor + .5) opening = -1;
      for (let n = 0; n < strings.n; n++) if (grown[n] < 1 && (wait[n] -= dt) <= 0) { grown[n] = Math.min(1, grown[n] + dt / .22); strings.alive[n * 2] = 255 * grown[n]; changed = true; }
      if (changed) { strings.markAlive(); changed = false; }
      for (let q = loose.length - 1; q >= 0; q--) { const t = loose[q], p = t.p; t.age += dt; let low = 0; const steps = 2;
        for (let r = 0; r < steps; r++) { for (let n = t.age < t.hang ? 1 : 0; n < NODES; n++) { const o = n * 4, vx = (p[o] - p[o + 2]) * .985, vy = (p[o + 1] - p[o + 3]) * .985; p[o + 2] = p[o]; p[o + 3] = p[o + 1]; p[o] += vx + Math.sin(t.age * 5 + n * .8 + q) * .03; p[o + 1] += vy + 1500 * (dt / steps) ** 2; }
          for (let i = 0; i < 5; i++) for (let n = 1; n < NODES; n++) { const a = n * 4 - 4, b = n * 4, ex = p[b] - p[a], ey = p[b + 1] - p[a + 1], l = Math.hypot(ex, ey) || 1; if (l <= t.part) continue; const f = (l - t.part) / l, pin = n === 1 && t.age < t.hang ? 0 : .5; p[a] += ex * f * pin; p[a + 1] += ey * f * pin; p[b] -= ex * f * (1 - pin); p[b + 1] -= ey * f * (1 - pin); } }
        low = 1e9; for (let n = 0; n < NODES; n++) low = Math.min(low, p[n * 4 + 1]); if (low > h + 20 || t.age > 12) loose.splice(q, 1); }
    },
    get windFor() { return self._w || 1; }, set windFor(v) { self._w = v; },
  };
  return self;
}
