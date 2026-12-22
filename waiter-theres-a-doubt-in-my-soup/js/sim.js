/* What moves: the broth's flow (a small CPU fluid), letters, bubbles, droplets, fat. No rendering in here. */
'use strict';
const D = 1.15, CAP = .165;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

/* Stable fluids on a small grid covering [-D, D]^2. Letters and textures read the same velocities. */
const Flow = (() => {
  const N = 64, S = N * N, h = 2 * D / N;
  let u = new Float32Array(S), v = new Float32Array(S), u0 = new Float32Array(S), v0 = new Float32Array(S);
  const p = new Float32Array(S), div = new Float32Array(S), mask = new Uint8Array(S), tex = new Float32Array(S * 2);
  const out = [0, 0];
  let R = 1;
  const toG = x => (x + D) / h - .5;
  function setRadius(r) { R = r; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + .5) * h - D, z = (j + .5) * h - D; mask[j * N + i] = x * x + z * z < r * r ? 1 : 0; } }
  function bil(f, gx, gy) {
    gx = clamp(gx, 0, N - 1.001); gy = clamp(gy, 0, N - 1.001);
    const i = gx | 0, j = gy | 0, a = gx - i, b = gy - j, k = j * N + i;
    return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + N] * (1 - a) + f[k + N + 1] * a) * b;
  }
  /* fn(dx, dz, falloff) adds to out */
  function splat(x, z, r, fx, fz, swirl = 0, radial = 0) {
    const i0 = Math.max(0, Math.floor(toG(x - r * 2))), i1 = Math.min(N - 1, Math.ceil(toG(x + r * 2))), j0 = Math.max(0, Math.floor(toG(z - r * 2))), j1 = Math.min(N - 1, Math.ceil(toG(z + r * 2)));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i + .5) * h - D - x, dz = (j + .5) * h - D - z, q = (dx * dx + dz * dz) / (r * r); if (q > 4) continue;
      const w = Math.exp(-q * 1.5), k = j * N + i;
      u[k] += w * (fx + (-dz * swirl + dx * radial) / r); v[k] += w * (fz + (dx * swirl + dz * radial) / r);
    }
  }
  function step(dt) {
    const damp = Math.exp(-dt * .55);
    [u, u0] = [u0, u];[v, v0] = [v0, v];
    const k0 = dt / h;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i; if (!mask[k]) { u[k] = v[k] = 0; continue; }
      const x = i - u0[k] * k0, y = j - v0[k] * k0;
      u[k] = bil(u0, x, y) * damp; v[k] = bil(v0, x, y) * damp;
    }
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; div[k] = mask[k] ? -.5 * (u[k + 1] - u[k - 1] + v[k + N] - v[k - N]) : 0; }
    for (let it = 0; it < 12; it++) for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = j * N + i; if (!mask[k]) continue; const c = p[k];
      p[k] = (div[k] + (mask[k - 1] ? p[k - 1] : c) + (mask[k + 1] ? p[k + 1] : c) + (mask[k - N] ? p[k - N] : c) + (mask[k + N] ? p[k + N] : c)) * .25;
    }
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (!mask[k]) continue; const c = p[k]; u[k] -= .5 * ((mask[k + 1] ? p[k + 1] : c) - (mask[k - 1] ? p[k - 1] : c)); v[k] -= .5 * ((mask[k + N] ? p[k + N] : c) - (mask[k - N] ? p[k - N] : c)); }
    for (let k = 0; k < S; k++) { tex[k * 2] = u[k]; tex[k * 2 + 1] = v[k]; }
  }
  function at(x, z) { const gx = toG(x), gy = toG(z); out[0] = bil(u, gx, gy); out[1] = bil(v, gx, gy); return out; }
  return { N, tex, setRadius, splat, step, at };
})();

const Sim = (() => {
  const S = {
    level: .5, levelT: .5, R: 1, tide: .5, heat: .35, heatT: .35, vortex: 0, vortexT: 0, swell: 0, swellT: 0,
    letters: [], bubbles: [], drops: [], dots: [], src: [], stains: [], time: 0, spoken: null,
    spoon: { x: 1.4, y: 1.1, z: 1.0, vx: 0, vy: 0, vz: 0, tx: 1.4, ty: 1.1, tz: 1.0, yaw: -.9, roll: 0, mode: 'rest', heat: 0, load: [], liquid: 0, blow: 0, inSoup: 0, t: 0 },
    fly: { mode: 'away', x: 0, y: 0, z: 0, yaw: 0, t: 0, wait: 24, size: 1.55, rub: 0 },
    on: {},   // event hooks: plop(size), pop(size), tick, landed(letter)
  };
  const metric = Shapes.letters().metric;
  const emit = (n, ...a) => S.on[n] && S.on[n](...a);

  /* ---------------------------------------------- letters */
  function letter(c, o = {}) {
    return Object.assign({ c, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: rnd(-3, 3), pitch: 0, roll: 0, wy: 0, wp: 0, wr: 0, scale: rnd(.96, 1.05), stain: rnd(.35, .9), mode: 'float', sink: 1, sinkT: 0, target: null, delay: 0, claim: 0, pull: 0, drift: rnd(100), self: false }, o);
  }
  const adv = c => c === ' ' ? .115 : c === '_' ? .15 : (metric[c] + Shapes.HALF * 2 + (c === 'I' || c === '!' ? .22 : .17)) * CAP;
  const wordW = w => { let s = 0; for (const c of w) s += adv(c); return s; };
  const PITCH = CAP * 1.46;

  /* Break text into lines that suit a round bowl. Returns [{c, x, z}] or null when it cannot fit. */
  function layout(text, R = S.R) {
    const words = [];
    for (const w of text.replace(/,/g, '').split(' ').filter(Boolean)) { // very long words get broken
      let cur = ''; for (const c of w) { if (wordW(cur + c) > R * 1.72) { words.push(cur); cur = ''; } cur += c; } words.push(cur);
    }
    if (!words.length) return [];
    const ws = words.map(wordW), n = words.length, sp = adv(' ');
    let best = null, bestCost = 1e9;
    for (let L = 1; L <= Math.min(n, 8); L++) {
      const cap = []; let bad = false;
      for (let i = 0; i < L; i++) { const z = Math.abs((i - (L - 1) / 2) * PITCH) + CAP * .5, q = (R - .085) ** 2 - z * z; if (q <= .002) bad = true; cap.push(2 * Math.sqrt(Math.max(q, 0))); }
      if (bad) break;
      // minimise the fullest line
      const memo = new Map();
      const go = (i, l) => {
        if (l === L) return i === n ? [0, []] : [1e9, []];
        const key = i * 16 + l; if (memo.has(key)) return memo.get(key);
        let w = -sp, r = [1e9, []];
        for (let j = i; j < n - (L - l - 1); j++) { w += sp + ws[j]; const k = w / cap[l]; if (k > 1.0) break; const nx = go(j + 1, l + 1), c = Math.max(k, nx[0]); if (c < r[0]) r = [c, [j + 1, ...nx[1]]]; }
        memo.set(key, r); return r;
      };
      const [m, cuts] = go(0, 0);
      const cost = m > 1 ? 1e9 : m * .55 + L * .11;
      if (cost < bestCost) { bestCost = cost; best = { L, cuts }; }
    }
    if (!best) return null;
    const out = []; let i = 0;
    best.cuts.forEach((j, l) => {
      const line = words.slice(i, j).join(' '); let x = -wordW(line) / 2; if (line.includes(' ')) x = -[...line].reduce((s, c) => s + adv(c), 0) / 2;
      const z = (l - (best.L - 1) / 2) * PITCH;
      for (const c of line) { const a = adv(c); if (c !== ' ') out.push({ c, x: x + a / 2, z, line: l }); x += a; }
      i = j;
    });
    return out;
  }
  const fits = t => !!layout(t);

  const alive = () => S.letters.filter(l => !l.gone && l.mode !== 'spoon' && l.mode !== 'out');
  const pool = (list = alive()) => { const m = {}; for (const l of list) if (l.c !== '.') m[l.c] = (m[l.c] || 0) + 1; return m; };

  /* Choose which piece of pasta takes which place. Exact letters first, then ones that pass when turned. */
  function cast(items, from) {
    const free = new Set(from), got = new Array(items.length).fill(null);
    const take = (i, c, turn) => {
      let b = null, bd = 1e9; const it = items[i];
      for (const l of free) if (l.c === c) { const d = Math.hypot(l.x - it.x, l.z - it.z) + l.stain * .5 - (l.self && it.c === 'I' ? 9 : 0) + (l.self && it.c !== 'I' ? 9 : 0); if (d < bd) { bd = d; b = l; } }
      if (b) { free.delete(b); got[i] = { l: b, turn }; } return !!b;
    };
    items.forEach((it, i) => take(i, it.c, 0));
    items.forEach((it, i) => { if (!got[i] && it.c !== '_') for (const [g, q] of (Words.FAKES[it.c] || [])) if (take(i, g, q * Math.PI / 2)) break; });
    return got;
  }

  /* Bring words to the surface. Everything in the way goes under. */
  function say(text, o = {}) {
    const items = layout(text, o.R || S.R); if (!items) return false;
    const got = cast(items, o.from || alive().filter(l => l.mode === 'float'));
    release();
    const used = new Set();
    got.forEach((g, i) => {
      if (!g) return; const l = g.l; used.add(l);
      l.target = { x: items[i].x, z: items[i].z, yaw: g.turn, k: o.k || 16 }; l.delay = (o.stagger === undefined ? .022 : o.stagger) * i + (o.wait || 0); l.sinkT = 0;
    });
    S.spoken = { text, items, used, box: bounds(items) };
    for (const l of S.letters) if (!used.has(l) && l.mode === 'float') l.sinkT = 1;
    return used.size;
  }
  function bounds(items) { let x = 0, z = 0; for (const i of items) { x = Math.max(x, Math.abs(i.x)); z = Math.max(z, Math.abs(i.z)); } return [x + .12, z + .13]; }
  function release() { for (const l of S.letters) if (l.target) { l.target = null; l.drift = rnd(100); } S.spoken = null; }

  function drop(c, x, z, claim) { // a typed letter falls in
    const T = Math.sqrt(2 * 2.4 / 9), l = letter(c, { mode: 'air', x: x + rnd(-.25, .25), y: S.level + 2.4, z: z + rnd(-.1, .35), stain: 0, claim, sink: 0, yaw: rnd(-2, 2), pitch: rnd(-3, 3), roll: rnd(-3, 3) });
    l.fall = { x, z, x0: l.x, z0: l.z, yaw0: l.yaw, p0: l.pitch, r0: l.roll, t: 0, T, y0: l.y }; l.target = { x, z, yaw: rnd(-.08, .08), k: 30 };
    S.letters.push(l); return l;
  }

  function splash(x, z, s, n = 5) {
    S.src.push([x, z, .05 + s * .05, -.016 * s]);
    Flow.splat(x, z, .16, 0, 0, 0, .5 * s);
    for (let i = 0; i < n; i++) { const a = rnd(6.28), v = rnd(.15, .55) * s; droplet(x + Math.cos(a) * .05, S.level + .02, z + Math.sin(a) * .05, Math.cos(a) * v, rnd(.6, 1.9) * Math.sqrt(s), Math.sin(a) * v, rnd(.006, .017) * (.6 + s * .5)); }
  }
  function droplet(x, y, z, vx, vy, vz, r) { if (S.drops.length < 420) S.drops.push({ x, y, z, vx, vy, vz, r }); }

  /* ---------------------------------------------- one tick */
  function step(dt) {
    S.time += dt;
    const k = (a, r) => 1 - Math.exp(-dt * r);
    S.heat = lerp(S.heat, S.heatT, k(0, S.heatT > S.heat ? 2.2 : .22));
    S.level = lerp(S.level, S.levelT, k(0, 2.6)); S.R = Shapes.plateR(S.level); S.tide = Math.max(S.tide, S.level);
    S.vortex = lerp(S.vortex, S.vortexT, k(0, S.vortexT > S.vortex ? 2.6 : 3.6)); S.swell = lerp(S.swell, S.swellT, k(0, 2.4));
    S.spin = (S.spin || 0) + dt * (2 + 9 * S.vortex); Flow.setRadius(S.R);
    if (S.vortex > .01) Flow.splat(0, 0, S.R * .62, 0, 0, dt * 15 * S.vortex, -dt * 2.6 * S.vortex);
    // slow convection so nothing is ever quite still
    const t = S.time, cv = dt * (.10 + .5 * S.heat * S.heat) * clamp((S.level - .16) * 5, 0, 1);
    for (let i = 0; i < 4; i++) { const a = t * .06 * (i % 2 ? 1 : -1) + i * 1.9, r = S.R * (.35 + .25 * Math.sin(t * .11 + i * 2)); Flow.splat(Math.cos(a) * r, Math.sin(a) * r, .34, 0, 0, cv * (i % 2 ? 1.6 : -1.4)); }
    Flow.step(dt);
    stepLetters(dt); stepSpoon(dt); stepBubbles(dt); stepDrops(dt); stepDots(dt); stepFly(dt);
  }

  function stepLetters(dt) {
    const L = S.letters, R = S.R, sp = S.spoon, drag = 1 - Math.exp(-dt * 5);
    let afloat = 0; for (const l of L) if (l.mode === 'float' && l.sinkT < .5) afloat++;
    const room = R * R * 38;
    for (const l of L) {
      if (l.mode === 'air') {
        const f = l.fall; f.t += dt; const q = Math.min(1, f.t / f.T), e = ease(q);
        l.x = lerp(f.x0, f.x, e); l.z = lerp(f.z0, f.z, e); l.y = f.y0 - 4.5 * f.t * f.t;
        l.yaw = lerp(f.yaw0, 0, e); l.pitch = f.p0 * (1 - e); l.roll = f.r0 * (1 - e);
        if (l.y <= S.level + .01) { l.mode = 'float'; l.y = S.level; l.pitch = rnd(-.2, .2); l.roll = rnd(-.2, .2); splash(l.x, l.z, 1, 5); l.vx = rnd(-.1, .1); l.vz = rnd(-.1, .1); emit('plop', 1, l.x); emit('landed', l); }
        continue;
      }
      if (l.mode === 'leap') { stepLeap(l, dt); continue; }
      if (l.mode === 'up') { l.vy += dt * 7; l.y += l.vy * dt; l.yaw += dt * 4; l.pitch += dt * 5; if (l.y > 4) l.gone = true; continue; } // taken back
      if (l.mode !== 'float') continue;
      l.stain = Math.min(1, l.stain + dt * .012 * (l.self ? .0 : 1));
      if (l.delay > 0) l.delay -= dt;
      const busy = l.target && l.delay <= 0;
      if (!l.target && !l.dying) {
        l.drift -= dt; if (l.drift < 0) { l.drift = rnd(2.5, 8); { const a = rnd(6.28), q = S.spoken ? rnd(.84, .95) : Math.sqrt(rnd(.02, .8)); l.wx = Math.cos(a) * q * R; l.wz = Math.sin(a) * q * R; } if (!S.spoken) l.sinkT = afloat > room * (.75 + .25 * Math.random()) ? 1 : Math.random() < .22 ? 1 : 0; }
        if (S.spoken) { const r = Math.hypot(l.x, l.z); const inside = Math.abs(l.x) < S.spoken.box[0] && Math.abs(l.z) < S.spoken.box[1]; if (inside) l.sinkT = 1; else if (r > R * .8 && l.drift < 1) l.sinkT = 0; }
      }
      const f = Flow.at(l.x, l.z), dive = 1 - l.sink * .25;
      l.vx += (f[0] * dive - l.vx) * drag; l.vz += (f[1] * dive - l.vz) * drag;
      if (!l.target && l.wx !== undefined && S.vortex < .15) { l.vx += (l.wx - l.x) * dt * .55; l.vz += (l.wz - l.z) * dt * .55; }
      if (busy) {
        const T = l.target, dx = T.x - l.x, dz = T.z - l.z, K = T.k; T.age = (T.age || 0) + dt; const g = Math.min(1, T.age * 1.6);
        l.vx += (dx * K * g - l.vx * 5.5 * g) * dt * 1.4; l.vz += (dz * K * g - l.vz * 5.5 * g) * dt * 1.4;
        l.wy += (wrap(T.yaw - l.yaw) * 22 * g - l.wy * 7) * dt;
      } else l.wy += ((f[0] * Math.sin(l.drift * 7) + f[1] * Math.cos(l.drift * 5)) * 2 - l.wy * 1.2) * dt;
      l.yaw += l.wy * dt; l.pitch *= Math.exp(-dt * 4); l.roll *= Math.exp(-dt * 4);
      if (l.self && S.shy) { // it does not want to be eaten
        const dx = l.x - sp.x, dz = l.z - sp.z, d = Math.hypot(dx, dz); if (d < .42 && sp.y < S.level + .5) { l.vx += dx / (d + .01) * dt * 7 * (.42 - d) * 6; l.vz += dz / (d + .01) * dt * 7 * (.42 - d) * 6; }
      }
      l.x += l.vx * dt; l.z += l.vz * dt;
      l.sink += (l.sinkT - l.sink) * (1 - Math.exp(-dt * (l.sinkT < l.sink ? 3.4 : 2.6)));
      const deep = Math.min(.14, S.level - Shapes.plateY(Math.hypot(l.x, l.z)) - .02); // do not go through the plate
      l.up = lerp(l.up || 0, l.stand ? 1 : 0, 1 - Math.exp(-dt * 2.2)); if (l.up > .01) l.pitch = l.up * 1.38;
      l.y = S.level + lerp(.0045, -Math.max(deep, .0), l.sink) + l.up * .082;
      const r = Math.hypot(l.x, l.z), rm = R - .085; if (r > rm) { const q = rm / r; l.x *= q; l.z *= q; const vn = (l.vx * l.x + l.vz * l.z) / (rm * rm); if (vn > 0) { l.vx -= vn * l.x * 1.3; l.vz -= vn * l.z * 1.3; } }
      if (l.dying) { l.dying -= dt; l.scale *= Math.exp(-dt * .5); if (l.dying <= 0) l.gone = true; }
    }
    // elbow room
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (a.mode !== 'float') continue;
      for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (b.mode !== 'float' || Math.abs(a.sink - b.sink) > .4) continue; if (a.target && b.target) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz, m = (a.c === '.' || b.c === '.') ? .085 : a.sink > .5 ? .09 : .15; if (d2 > m * m || d2 < 1e-8) continue;
        const d = Math.sqrt(d2), o = (m - d) / d * .5 * Math.min(1, dt * 14), wa = a.target ? 0 : b.target ? 2 : 1, wb = b.target ? 0 : a.target ? 2 : 1;
        a.x -= dx * o * wa; a.z -= dz * o * wa; b.x += dx * o * wb; b.z += dz * o * wb; } }
    if (L.some(l => l.gone)) S.letters = L.filter(l => !l.gone);
  }

  /* The word jumps out of the bowl, hangs, and falls back. */
  function leap(text, o) {
    const items = layout(text, 1.25); if (!items) return false;
    const from = alive().filter(l => l.mode === 'float'), got = cast(items, from); if (got.some((g, i) => !g && items[i].c !== '_')) return false;
    release();
    got.forEach((g, i) => { if (!g) return; const l = g.l, it = items[i], s = o.scale;
      l.mode = 'leap'; l.leap = { t: -i * .012 - rnd(.02), T: o.T, x0: l.x, z0: l.z, y0: S.level, yaw0: l.yaw, turn: g.turn, spin: rnd(-1, 1) * 5, spin2: rnd(-1, 1) * 4, sc: l.scale, s,
        X: o.at[0] + it.x * s, Y: o.at[1] - it.z * s * Math.sin(o.pitch), Z: o.at[2] + it.z * s * Math.cos(o.pitch), pitch: o.pitch, out: false }; });
    for (const l of from) if (l.mode === 'float') l.sinkT = 1;
    return true;
  }
  function stepLeap(l, dt) {
    const q = l.leap; q.t += dt; if (q.t < 0) { l.y = S.level; return; }
    if (!q.out) { q.out = true; splash(l.x, l.z, 1.8, 9); emit('burst', l.x); for (let i = 0; i < 7; i++) droplet(l.x + rnd(-.04, .04), S.level + rnd(.1), l.z + rnd(-.04, .04), rnd(-.25, .25) + (q.X - q.x0) * 1.2, rnd(1.6, 4.4), rnd(-.25, .25) + (q.Z - q.z0) * 1.2, rnd(.008, .024)); }
    const a = Math.min(1, q.t / q.T), up = 1 - (1 - a) * (1 - a);
    if (a < 1) {
      const e = 1 - Math.pow(1 - a, 2.2); l.x = lerp(q.x0, q.X, e); l.z = lerp(q.z0, q.Z, e); l.y = lerp(q.y0, q.Y, up);
      const w = 1 - ease(Math.min(1, a * 1.12)); l.yaw = lerp(q.turn, q.yaw0 + q.spin, w); l.pitch = lerp(q.pitch, 0, w) + w * a * q.spin2 * 3; l.roll = w * a * q.spin * 2; l.scale = lerp(q.sc, q.s, e);
      const lift = l.y - S.level; l.pull = clamp(Math.min(lift * .95, .62) * (1 - ease(clamp((a - .35) / .5, 0, 1))), 0, .62);
      if (Math.random() < dt * 30) droplet(l.x, l.y - .06, l.z, rnd(-.1, .1), rnd(.2, 1.2), rnd(-.1, .1), rnd(.005, .014));
    } else {
      const f = q.t - q.T; l.pull = 0; l.y = q.Y - 4.5 * f * f; l.pitch = q.pitch * Math.exp(-f * 4) + f * q.spin2 * .3; l.roll = f * q.spin * .3; l.scale = lerp(q.s, q.sc, Math.min(1, f * 2)); const r = Math.hypot(l.x, l.z), m = S.R - .12; if (r > m) { l.x -= l.x / r * dt * 2.4; l.z -= l.z / r * dt * 2.4; }
      if (l.y <= S.level) { l.mode = 'float'; l.y = S.level; l.pitch = 0; l.roll = 0; l.scale = q.sc; l.sink = 0; l.sinkT = 0; l.vx = rnd(-.2, .2); l.vz = rnd(-.2, .2); splash(l.x, l.z, 1.7, 7); emit('plop', 1.6, l.x); emit('landed', l); }
    }
  }

  /* ---------------------------------------------- the spoon (you) */
  function stepSpoon(dt) {
    const s = S.spoon; s.t += dt;
    const ox = s.x, oz = s.z, stiff = s.mode === 'eat' ? 7 : 13, e = 1 - Math.exp(-dt * stiff);
    s.x += (s.tx - s.x) * e; s.y += (s.ty - s.y) * e; s.z += (s.tz - s.z) * e;
    s.vx = lerp(s.vx, (s.x - ox) / Math.max(dt, 1e-3), .5); s.vz = lerp(s.vz, (s.z - oz) / Math.max(dt, 1e-3), .5);
    s.roll = lerp(s.roll, clamp(-s.vx * .05, -.2, .2) + (s.mode === 'eat' ? -.25 : 0), 1 - Math.exp(-dt * 8));
    const wet = s.y - .1 < S.level && Math.hypot(s.x, s.z) < S.R + .05; s.inSoup = wet ? 1 : 0;
    if (wet) {
      const sp = Math.hypot(s.vx, s.vz); s.wet = 1;
      Flow.splat(s.x, s.z, .2, s.vx * dt * 9, s.vz * dt * 9);
      if (sp > .15) { const nx = s.vx / sp, nz = s.vz / sp, a = Math.min(sp, 4) * .0022; S.src.push([s.x + nx * .2, s.z + nz * .2, .10, a], [s.x - nx * .18, s.z - nz * .18, .11, -a * .8]); emit('stir', sp); }
      for (const l of S.letters) if (l.mode === 'float' && !l.target) { const dx = l.x - s.x, dz = l.z - s.z, d = Math.hypot(dx, dz); if (d < .3 && s.mode === 'stir') { const w = (1 - d / .3); l.vx += (s.vx * 5 + dx / (d + .02) * sp * 3) * w * dt; l.vz += (s.vz * 5 + dz / (d + .02) * sp * 3) * w * dt; } }
      for (const l of S.letters) if (l.mode === 'float' && l.target && s.mode === 'stir' && sp > .3) { const d = Math.hypot(l.x - s.x, l.z - s.z); if (d < .28) { l.vx += s.vx * dt * 6 * (1 - d / .28); l.vz += s.vz * dt * 6 * (1 - d / .28); l.wy += rnd(-1, 1) * sp * dt * 8; } }
    }
    for (const l of s.load) { // cargo rides along
      const c = Math.cos(s.yaw), n = Math.sin(s.yaw); l.x = s.x + c * l.ox + n * l.oz; l.z = s.z - n * l.ox + c * l.oz; l.y = s.y - .026 + l.oy; l.yaw += s.vx * dt * .3;
    }
  }
  const SLOTS = [[0, 0], [-.14, .01], [.12, -.02], [-.06, .1], [-.05, -.1], [.08, .1], [.1, -.11]];
  function scoop() { // whatever is within reach ends up in the spoon
    const s = S.spoon, reach = .30, c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    const near = alive().filter(l => l.mode === 'float' && !(l.self && !S.selfEdible)).map(l => [l, Math.hypot(l.x - s.x, l.z - s.z)]).filter(q => q[1] < reach).sort((a, b) => a[1] + a[0].sink * .1 + (a[0].c === '.' ? .1 : 0) - b[1] - b[0].sink * .1 - (b[0].c === '.' ? .1 : 0)).slice(0, 7);
    s.load = near.map(([l], i) => { l.mode = 'spoon'; l.target = null; l.ox = SLOTS[i][0]; l.oz = SLOTS[i][1]; l.oy = i * .007; l.pitch = rnd(-.12, .12); l.roll = rnd(-.10, .10); l.sink = 0; l.up = 0; l.stand = false; return l; });
    s.liquid = 1; if (S.spoken) near.forEach(([l]) => S.spoken && S.spoken.used.delete(l));
    return s.load;
  }
  function unscoop() { const s = S.spoon; for (const l of s.load) { l.mode = 'air'; const r = rnd(S.R * .55), a = rnd(6.28); l.fall = { x: Math.cos(a) * r, z: Math.sin(a) * r, x0: l.x, z0: l.z, yaw0: l.yaw, p0: rnd(-4, 4), r0: rnd(-4, 4), t: 0, T: Math.sqrt(2 * Math.max(.1, l.y - S.level) / 9), y0: l.y }; } s.load = []; s.liquid = 0; }

  /* ---------------------------------------------- froth and fat and flying things */
  function stepBubbles(dt) {
    const boil = clamp((S.heat - .45) / .5, 0, 1), depth = clamp((S.level - .2) / .15, 0, 1), rate = (1.2 * clamp(S.heat * 2, 0, 1) + 70 * boil * boil) * depth;
    if (Math.random() < rate * dt || (rate * dt > 1)) {
      const n = Math.max(1, rate * dt | 0);
      for (let i = 0; i < n && S.bubbles.length < 90; i++) {
        let r = Math.sqrt(Math.random()) * (S.R - .1), a = rnd(6.28); if (boil < .3) { r = .55 + rnd(-.16, .16); a = 2.2 + rnd(-.3, .3); }
        S.bubbles.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: 0, m: rnd(.018, .035) + rnd() * rnd() * .085 * (.3 + boil), t: 0, life: rnd(.25, .9) * (1.2 - .5 * boil), a: 1 });
      }
    }
    for (const b of S.bubbles) {
      b.t += dt; const f = Flow.at(b.x, b.z); b.x += f[0] * dt; b.z += f[1] * dt; b.r = b.m * Math.min(1, Math.pow(b.t / (b.life * .8), .55));
      if (b.t >= b.life) { b.dead = true; const s = b.m / .06; S.src.push([b.x, b.z, b.m * .9 + .012, .010 * s]); Flow.splat(b.x, b.z, .12, 0, 0, 0, .22 * s); emit('pop', s, b.x);
        for (let i = 0, n = 1 + s * 2.5 | 0; i < n; i++) { const a = rnd(6.28); droplet(b.x + Math.cos(a) * b.m, S.level + b.m * .5, b.z + Math.sin(a) * b.m, Math.cos(a) * rnd(.1, .45), rnd(.5, 1.7) * (.5 + s * .6), Math.sin(a) * rnd(.1, .45), rnd(.003, .010) * (.7 + s * .4)); }
        for (let i = 0; i < 3 + s * 3; i++) dot(b.x + rnd(-.03, .03), b.z + rnd(-.03, .03)); }
    }
    S.bubbles = S.bubbles.filter(b => !b.dead);
  }
  function stepDrops(dt) {
    for (const d of S.drops) {
      d.vy -= 9 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; const r = Math.hypot(d.x, d.z);
      if (d.vy < 0) {
        if (r < S.R && d.y < S.level) { d.dead = true; if (S.src.length < 60) S.src.push([d.x, d.z, .018 + d.r, -.10 * d.r]); }
        else { const g = r < 1.06 ? Shapes.plateY(r) : r < 1.44 ? .61 + (r - 1.06) * .28 : 0; if (d.y < g + d.r * .5) { d.dead = true; if (r > 1.085) stain(d.x, d.z, d.r * rnd(1.4, 2.6), d.vx, d.vz, rnd(.7, 1)); if (r > 1.44) emit('drip'); } }
      }
    }
    if (S.drops.length) S.drops = S.drops.filter(d => !d.dead);
  }
  function stain(x, z, r, dx = 0, dz = 0, k = 1) { const l = Math.hypot(dx, dz) || 1; S.stains.push([x, z, r, rnd(100), dx / l, dz / l, k]); }
  const FROTH = 480; let froth = 0; // the oldest froth gives way once there is too much
  function dot(x, z) { if (froth >= FROTH) { const i = S.dots.findIndex(d => !d.kind); if (i >= 0) S.dots.splice(i, 1); } S.dots.push({ x, z, r: rnd(.005, .013) + rnd() * rnd() * .010, kind: 0, life: rnd(3, 16), vx: 0, vz: 0 }); froth++; }
  function stepDots(dt) {
    const L = S.letters.filter(l => l.mode === 'float' && l.sink < .4), R = S.R, dr = 1 - Math.exp(-dt * 8);
    for (const d of S.dots) {
      const f = Flow.at(d.x, d.z); d.vx += (f[0] - d.vx) * dr; d.vz += (f[1] - d.vz) * dr;
      const r = Math.hypot(d.x, d.z) || 1e-3; if (!d.kind) { d.vx += d.x / r * dt * .10; d.vz += d.z / r * dt * .10; d.life -= dt; if (d.life < 0) continue; }
      d.x += d.vx * dt; d.z += d.vz * dt; const m = R - d.r - .012; if (r > m) { d.x *= m / r; d.z *= m / r; }
      if (d.kind) for (const l of L) { const dx = d.x - l.x, dz = d.z - l.z, q = dx * dx + dz * dz, w = .075 + d.r; if (q < w * w && q > 1e-6) { const s = Math.sqrt(q), o = (w - s) / s * Math.min(1, dt * 6); d.x += dx * o; d.z += dz * o; } }
    }
    S.dots = S.dots.filter(d => d.kind || d.life > 0); froth = 0; for (const d of S.dots) if (!d.kind) froth++;
  }

  /* Waiter. */
  function stepFly(dt) {
    const f = S.fly; f.t += dt; f.rub -= dt;
    const go = (x, y, z, T, next) => { f.mode = 'air'; f.from = [f.x, f.y, f.z]; f.to = [x, y, z]; f.q = 0; f.T = T; f.next = next; f.ph = rnd(9); };
    if (f.mode === 'away') { if ((f.wait -= dt) > 0 || S.heat > .7) return; Object.assign(f, { x: -4.2, y: 1.7, z: -2.6 }); f.a = rnd(-.2, 1.1); f.spot = Math.random() < .72 ? 'rim' : 'bill'; f.spot === 'rim' ? go(Math.cos(f.a) * 1.37, .700, -Math.sin(f.a) * 1.37, 2.6, 'sit') : go(-1.95, .02, -.42, 2.3, 'sit'); return; }
    if (f.mode === 'air') {
      const ox = f.x, oz = f.z; f.q = Math.min(1, f.q + dt / f.T); const e = ease(f.q), w = Math.sin(f.q * Math.PI) * .42, p = f.ph + f.t;
      f.x = lerp(f.from[0], f.to[0], e) + Math.sin(p * 7.1) * w + Math.sin(p * 17) * w * .25; f.z = lerp(f.from[2], f.to[2], e) + Math.cos(p * 6.3) * w + Math.sin(p * 19) * w * .22; f.y = lerp(f.from[1], f.to[1], e) + Math.sin(f.q * Math.PI) * .5 + Math.sin(p * 11) * w * .3;
      if (Math.hypot(f.x - ox, f.z - oz) > 1e-5) f.yaw += wrap(Math.atan2(-(f.z - oz), f.x - ox) - f.yaw) * Math.min(1, dt * 14);
      emit('buzz', f.x, 1); if (f.q >= 1) { emit('buzz', 0, 0); if (f.next === 'gone') { f.mode = 'away'; f.wait = rnd(28, 60); } else { f.mode = 'sit'; f.stay = rnd(9, 20); f.walk = 0; f.pause = 1.2; } } return;
    }
    // sitting: a few steps, a stop, rub the hands together
    f.stay -= dt; if ((f.pause -= dt) < 0) { f.pause = rnd(.7, 2.4); const k = Math.random(); if (k < .5) f.walk = rnd(.15, .5); else if (k < .85) f.rub = rnd(.5, 1.1); f.turn = rnd(-1, 1) * 2.2; f.dir = Math.random() < .5 ? 1 : -1; }
    if (f.walk > 0) { f.walk -= dt; if (f.spot === 'rim') { f.a += f.dir * dt * .16; f.x = Math.cos(f.a) * 1.37; f.z = -Math.sin(f.a) * 1.37; f.yaw += wrap(f.a + f.dir * Math.PI / 2 + f.turn * .15 - f.yaw) * Math.min(1, dt * 12); } else { f.yaw += f.turn * dt; f.x = clamp(f.x + Math.cos(f.yaw) * dt * .16, -2.3, -1.7); f.z = clamp(f.z - Math.sin(f.yaw) * dt * .16, -.7, .5); } }
    const s = S.spoon, near = Math.hypot(s.x - f.x, (s.y - f.y) * .7, s.z - f.z) < .45; if (near || f.stay < 0 || S.heat > .88 || S.vortex > .4) go(rnd(3.6, 4.6) * (Math.random() < .5 ? -1 : 1), 2.0, rnd(-3.4, -1.5), near ? .9 : 1.7, 'gone');
  }

  /* ---------------------------------------------- a fresh plate */
  /* Enough to say nearly everything in words.js at least once. The last I is added separately. */
  const STOCK = 'AAAAABBCCCDDDEEEEEEFFFGGGHHHHIIIJKKKLLLLLMMNNNNOOOOOPPQRRRRSSSSTTTTTTUUUVVWWXYY???!!';
  /* Overcooked pasta falls apart. Spares go first, so the soup keeps its vocabulary. */
  function thin(keep, max = 128) {
    const base = {}; for (const c of STOCK) base[c] = (base[c] || 0) + 1; const have = pool(), old = alive().filter(l => l.mode === 'float' && !l.self && !l.dying && l.c !== '.' && !keep.includes(l)).sort((a, b) => b.stain - a.stain);
    let n = alive().filter(l => l.c !== '.' && !l.dying).length; for (const l of old) { if (n <= max) break; if (have[l.c] <= (base[l.c] || 0)) continue; have[l.c]--; n--; l.dying = rnd(1, 3); l.sinkT = 1; l.target = null; }
  }
  function fill() {
    S.letters = []; S.dots = []; S.bubbles = []; S.drops = [];
    const put = (c, o) => { const r = Math.sqrt(Math.random()) * .88, a = rnd(6.28); S.letters.push(letter(c, Object.assign({ x: Math.cos(a) * r, z: Math.sin(a) * r, drift: rnd(5), sink: 1, sinkT: Math.random() < .5 ? 1 : 0 }, o))); };
    for (const c of STOCK) put(c); put('I', { self: true, stain: 0 }); for (let i = 0; i < 13; i++) put('.', { stain: 0, sinkT: 0, scale: rnd(.8, 1.15) });
    for (let i = 0; i < 46; i++) { const r = Math.sqrt(Math.random()) * .92, a = rnd(6.28); S.dots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: .018 + Math.pow(Math.random(), 2.2) * .062, kind: 1, vx: 0, vz: 0 }); }
    for (let i = 0; i < 170; i++) { const r = .75 + rnd(.25), a = rnd(6.28); dot(Math.cos(a) * r, Math.sin(a) * r); }
  }

  return { S, step, layout, fits, pool, alive, say, release, drop, splash, droplet, stain, leap, scoop, unscoop, fill, thin, letter };
})();
