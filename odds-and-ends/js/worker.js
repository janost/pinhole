// Runs the heap, and runs a copy of it a couple of seconds ahead. When the copy knows where a thing is going to lie, it picks the thing whose colours
// belong there. So everything that falls is tumbling about by chance, and still ends up in the right place. Nothing is steered and nothing is swapped later.
let X, mem, off, things, count, seed = 0, W = 0, HI = 0, most = 0, full = 0, picture, pw = 0, ph = 0, perUnit = 1;
let here, there, names, tints, named = 0, until = 0, plannedFrom = 0, target = null, freed = false, done = 0, lastUse, used, uses = 0, heroes, big;
const line = new Float32Array(512), ALL = 22000, view = (k, f, T = Float32Array, n = ALL) => new T(mem.buffer, X.heap(k) + off[f], n);
const SECOND = 60, FASTEST = 1300 /* things a second, in a wide window */, START = 5.4;

// How wide the view has to be to hold n things. It only depends on n, so both heaps agree about it.
export const wide = (n, W, H) => { const tall = H / W, w0 = tall > 1 ? 4 : START; return Math.min(W, Math.sqrt(w0 * w0 + Math.max(0, n - 1) * 4 * Math.max(1, .52 / tall))); };

// Where things are being poured from, how many, and for how long. `s` is the hopper of one of the two heaps.
function control(k, s, aim) {
  const n = X.count(k), top = s.top, columns = Math.ceil(W); s.t++; let rate = 0;
  if (!s.over) {
    if (s.t === 26 || s.t === 128 || s.t === 196) rate = SECOND; else if (s.t > 240) rate = Math.min((aim === null ? FASTEST : 700) * Math.min(1, W / 148), 1.6 * Math.exp((s.t - 240) / SECOND * .4));
    if (n >= most) s.over = 1;
  }
  const vw = wide(n, W, HI), high = vw * HI / W, spread = aim === null ? vw * (.2 + .22 * Math.max(0, Math.min(1, (n - 1500) / 3000))) + .2 : vw * .22 + .2;
  if (s.t % 6 === 0 && vw > W * .55) { // look for the lowest part of the heap
    let low = 1e9, at = W / 2, sum = 0, lacking = 0; const span = Math.max(3, Math.min(columns, W * .1 | 0));
    for (let c = 0; c < columns; c++) { sum += top[c]; if (c >= span) sum -= top[c - span]; if (top[c] < full) lacking++; if (c >= span - 1) { const m = sum / span + Math.abs(c - span / 2 - s.x) * .03; if (m < low) { low = m; at = c - span / 2 + .5; } } }
    s.low = at; if (lacking < columns * .02) s.over = 1;
  }
  const want = aim !== null && !(top[Math.min(columns - 1, Math.max(0, aim | 0))] > HI + 4) ? Math.min(W / 2 + vw / 2, Math.max(W / 2 - vw / 2, aim)) : vw > W * .55 ? s.low : W / 2 + Math.sin(s.t * .021) * vw * .12;
  s.x += Math.max(-vw * .011, Math.min(vw * .011, (want - s.x) * (aim !== null ? .16 : .05))); // it is a heavy hopper
  const speed = Math.min(46, 8 + high * .5), above = Math.max(high, Math.min(HI + 6, top[Math.min(columns - 1, Math.max(0, s.x | 0))]) + 2); if (rate) X.pour(k, rate, s.x, spread, above + 1 + (n > 120 ? high * .3 : 0), speed, seed);
}

// The colour the picture has at a place in the heap
function look(x, y, out) { const u = Math.min(pw - 1, Math.max(0, x * perUnit | 0)), v = Math.min(ph - 1, Math.max(0, ph - 1 - (y * perUnit | 0))), p = (v * pw + u) * 3; out[0] = picture[p]; out[1] = picture[p + 1]; out[2] = picture[p + 2]; }

const want = new Float32Array(48), rgb = [0, 0, 0], first = new Float32Array(4096);
// Picks the thing that looks most like the piece of picture it will cover, the way it will be lying.
function pick(i, x, y, a, r, early) {
  const c = Math.cos(a), s = Math.sin(a); let mr = 0, mg = 0, mb = 0;
  for (let q = 0; q < 16; q++) { const lx = ((q & 3) - 1.5) * .5 * r * 1.5, ly = (1.5 - (q >> 2)) * .5 * r * 1.5; look(x + lx * c - ly * s, y + lx * s + ly * c, rgb); want[q * 3] = rgb[0]; want[q * 3 + 1] = rgb[1]; want[q * 3 + 2] = rgb[2]; mr += rgb[0]; mg += rgb[1]; mb += rgb[2]; }
  mr /= 16; mg /= 16; mb /= 16; let least = 1e9;
  for (let t = 0; t < count; t++) {
    const k = t * 4, dr = big[k] - mr, dg = big[k + 1] - mg, db = big[k + 2] - mb, l = .3 * dr + .6 * dg + .1 * db; let d = l * l * 1.6 + (dr * dr + dg * dg + db * db) * .7;
    // Everything gets its turn: what has just been used, or used a lot, has to be a much better match to be used again.
    const ago = uses - lastUse[t]; if (early) d = d * .12 + Math.random() * 6000 + (heroes[t] ? 0 : 1e5) + (ago < 100 ? 1e5 : 0); else d += used[t] * 70 + (ago < 500 ? (500 - ago) * 14 : 0) + Math.random() * 500; first[t] = d; if (d < least) least = d;
  }
  let best = 0, score = 1e12; const cut = least * 1.25 + 700;
  for (let t = 0; t < count; t++) if (first[t] < cut) {
    let sum = 0; const p = t * 64;
    for (let q = 0; q < 16; q++) { const al = things[p + q * 4 + 3]; if (al < 20) continue; const f = 255 / al, dr = things[p + q * 4] * f - want[q * 3], dg = things[p + q * 4 + 1] * f - want[q * 3 + 1], db = things[p + q * 4 + 2] * f - want[q * 3 + 2], l = .3 * dr + .6 * dg + .1 * db; sum += al * (l * l * 1.6 + (dr * dr + dg * dg + db * db) * .4); }
    sum = sum / big[t * 4 + 3] * .8 + first[t]; if (sum < score) { score = sum; best = t; }
  }
  if (i === 0 && opener >= 0) best = opener;
  lastUse[best] = uses++; used[best]++; names[i] = best;
  light(i, mr, mg, mb, 1);
}
// What light it would take to get the colour exactly right. It is only used from far away; close by, every thing has its own colours.
function light(i, r, g, b, k) { const p = names[i] * 4; for (let q = 0; q < 3; q++) { const t = Math.min(2.4, Math.max(.4, (q ? q === 1 ? g : b : r) / Math.max(6, big[p + q]))) * 100; tints[i * 3 + q] = Math.round(tints[i * 3 + q] + (t - tints[i * 3 + q]) * k); } }

// Names everything in `heap` that has no name yet and has come down, or has to be named now because it can be seen.
let changedFrom = 1e9, pace = 1, ahead = 40, extra = 0, polish = 0, beat = 16, lastGo = 0, poked = false, opener = -1; // beat: how often a frame comes by, in ms
function nameFrom(k, limit, last) {
  const x = view(k, 0), y = view(k, 1), a = view(k, 2), r = view(k, 3), top = k ? there.top : here.top, n = Math.min(X.count(k), last);
  for (let i = named; i < n && i < limit; i++) {
    const X0 = x[i]; let Y0 = y[i]; const floorAt = top[Math.min(top.length - 1, Math.max(0, X0 | 0))]; if (Y0 > floorAt + 2.5) Y0 = floorAt + .3; // still in the air: guess
    pick(i, X0, Y0, a[i], r[i], i < 46); if (i < changedFrom) changedFrom = i;
  }
  named = Math.max(named, Math.min(n, limit));
}

// Whether too many of the things we are waiting for are still on their way down a slope
function rolling() { const s = view(1, 4, Uint8Array), vx = view(1, 8), vy = view(1, 9); let n = 0; for (let i = named; i < plannedFrom; i++) if (s[i] === 1 && vx[i] * vx[i] + vy[i] * vy[i] > 3) n++; return n > (plannedFrom - named) * .12; }

const clone = s => ({ ...s, top: view(1, 5, Float32Array, 512) });
function plan() { X.run_ahead_from_here(); there = clone(here); plannedFrom = X.count(0); extra = 0; const high = wide(plannedFrom, W, HI) * HI / W; until = there.t + 24 + Math.ceil(Math.sqrt(2 * high / 74) * 60 * 1.05); }

function begin(m) {
  W = m.W; HI = m.H; full = HI * m.fill; most = Math.min(ALL - 10, m.most); seed = m.seed; picture = m.picture; pw = m.pw; ph = m.ph; perUnit = pw / W; opener = m.opener; X.start(0, W, HI); X.start(1, W, HI);
  here = { x: W / 2, t: 0, low: W / 2, over: 0, top: view(0, 5, Float32Array, 512) }; names = new Uint16Array(ALL); tints = new Uint8Array(ALL * 3); line.fill(0); lastUse.fill(-1e4); used.fill(0); uses = 0; named = polish = 0; changedFrom = 1e9; freed = poked = false; done = 0; target = null; pace = 1; plan();
}

function go(m) {
  const t0 = performance.now(); beat += (Math.min(50, t0 - lastGo) - beat) * .1; lastGo = t0; target = m.aim; const hits = [], h = view(0, 6, Float32Array, 256);
  if (m.hand) poked = true; if (m.hand) X.hand(1, m.hand[0], m.hand[1], m.hand[2]); else X.hand(0, 0, 0, 0);
  if (m.free && !freed) { freed = 1; X.wake_all(); }
  for (let s = 0; s < m.steps; s++) {
    if (freed) { freed++; X.open_floor(W * Math.min(.6, .045 + .00055 * freed + .0000085 * freed * freed)); } else control(0, here, target); // the hole starts in the middle and gets wider
    X.step(0);
    for (let q = 0, n = Math.min(X.hits(0), 40); q < n; q++) hits.push(h[q * 4], h[q * 4 + 1], h[q * 4 + 2], h[q * 4 + 3]);
  }
  const spent = performance.now() - t0, budget = Math.max(3, beat * .68 - spent); let ran = 0;
  if (!freed && named < X.count(0) || !here.over) {
    // Run ahead as far as there is time for. When a plan is finished, everything that was in the air when it was made gets its name.
    for (let again = 0; again < 24 && performance.now() - t0 - spent < budget; again++) {
      while (there.t < until && performance.now() - t0 - spent < budget) { control(1, there, target); X.step(1); ran++; }
      if (there.t >= until && extra < 160 && rolling()) { until += 20; extra += 20; continue; }
      if (there.t >= until) { nameFrom(1, plannedFrom, 1e9); plan(); }
    }
    // On a slow machine that may not be ready before the first thing without a name comes into view. Then time itself has to go a bit slower.
    ahead += (ran - ahead) * .1; let wanted = 1;
    if (named < X.count(0)) { const y = view(0, 1)[named], v = Math.max(8, -view(0, 9)[named]), high = wide(X.count(0), W, HI) * HI / W, slack = Math.max(0, (y - high * .97) / v * SECOND), need = (until - there.t) / Math.max(1, ahead); wanted = Math.min(1, Math.max(.12, slack / Math.max(.5, need) * .8)); }
    pace += (wanted - pace) * (wanted < pace ? .3 : .06);
  } else pace = 1;
  // The line of the hilltops, a bit lower than it is, for the dark behind the heap
  const top = here.top, low = new Float32Array(512); if (!freed) for (let c = 0; c < W; c++) low[c] = Math.max(0, Math.min(top[Math.max(0, c - 2)], top[Math.max(0, c - 1)], top[c], top[Math.min(W | 0, c + 1)], top[Math.min(W | 0, c + 2)]) - 1.3);
  for (let c = 0; c < 512; c++) line[c] += (low[c] - line[c]) * (freed ? .3 : .15);
  const n = X.count(0), out = m.room && m.room.length >= n * 3 ? m.room : new Float32Array(Math.min(ALL, n + 3000) * 3), x = view(0, 0), y = view(0, 1), a = view(0, 2);
  for (let i = 0; i < n; i++) { out[i * 3] = x[i]; out[i * 3 + 1] = y[i]; out[i * 3 + 2] = a[i]; }
  let fresh = null; if (changedFrom < named) { fresh = { from: changedFrom, names: names.slice(changedFrom, named), tints: tints.slice(changedFrom * 3, named * 3), sizes: view(0, 3).slice(changedFrom, named) }; changedFrom = 1e9; }
  // Now and then something lands a little way off. The light on it is adjusted to where it really is, a few hundred things at a time.
  let lit = null; if (named && !freed && !poked && done < 400) { const from = polish >= named ? 0 : polish, to = Math.min(named, from + 400), st = view(0, 4, Uint8Array), r = view(0, 3); for (let i = from; i < to; i++) if (st[i] === 2) { let R = 0, G = 0, B = 0; for (let q = 0; q < 5; q++) { look(x[i] + (q === 1 ? .6 : q === 2 ? -.6 : 0) * r[i], y[i] + (q === 3 ? .6 : q === 4 ? -.6 : 0) * r[i], rgb); R += rgb[0]; G += rgb[1]; B += rgb[2]; } light(i, R / 5, G / 5, B / 5, .4); } polish = to; lit = { from, to, tints: tints.slice(from * 3, to * 3) }; }
  const calm = here.over && !freed && X.loose(0) < 12 + n * .004; done = calm ? done + m.steps : 0;
  postMessage({ place: out, line: line.slice(), n, named, t: here.t, fresh, lit, hits, loose: X.loose(0), freed, over: here.over, pace, done: done > 20, x: here.x, ms: performance.now() - t0, round: m.round }, [out.buffer]);
}

onmessage = async ({ data: m }) => {
  if (m.do === 'load') {
    const code = await fetch(new URL('heap.wasm', import.meta.url)).then(r => r.arrayBuffer()).catch(() => null); try { X = (await WebAssembly.instantiate(code, {})).instance.exports; } catch { postMessage({ failed: true }); return; } mem = X.memory; off = Array.from({ length: 10 }, (_, k) => X.offset_of(k));
    things = m.things; count = things.length / 64; heroes = m.heroes; lastUse = new Int32Array(count).fill(-1e4); used = new Float32Array(count); big = new Float32Array(count * 4);
    for (let t = 0; t < count; t++) { let r = 0, g = 0, b = 0, a = 0; for (let q = 0; q < 16; q++) { r += things[t * 64 + q * 4]; g += things[t * 64 + q * 4 + 1]; b += things[t * 64 + q * 4 + 2]; a += things[t * 64 + q * 4 + 3]; } big[t * 4] = r / a * 255; big[t * 4 + 1] = g / a * 255; big[t * 4 + 2] = b / a * 255; big[t * 4 + 3] = a; }
    postMessage({ ready: true });
  } else if (m.do === 'begin') begin(m); else go(m);
};
