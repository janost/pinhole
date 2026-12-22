'use strict';
// Camera, light and props for each beat, and the loop that ties the band, the dancers and the picture together.

// key lists: [beat within the part, values...], eased between keys
const track = (keys, t) => { let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= t) i++; const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)]; if (a === b || t <= a[0]) return a.slice(1); const u = smooth(a[0], b[0], t); return a.slice(1).map((x, k) => mix(x, b[k + 1], u)); };
const H = HOME, Dn = DANCE;

// x, y, distance, tilt, turn
const CAM = {
  slide: [[0, -5.6, 0, 41, 0, 0], [26, -5.0, .4, 37, 0, 0], [32, -.6, 0, 31, 0, 0]],
  ball: [[0, -.6, 0, 31, 0, 0], [10, 1.5, 0, 21, 0, 0], [20, 3.2, .6, 17.5, .12, 0], [31, 1.5, 0, 26, 0, 0], [40, 1.5, 0, 36, 0, 0], [52, 1.5, 0, 25, .30, .25], [63, 1.5, 0, 31, 0, 0], [66, 3, -.5, 27, 0, 0], [73, WALL.x + 1.9, WALL.y - .6, 12.5, .18, 0], [88, WALL.x + .7, WALL.y - .2, 9.5, .50, -.35], [97, 1.5, 0, 34, 0, 0], [107, 1.0, 1.2, 25, 1.04, .22], [115.5, 1.5, .4, 15, .85, -.25], [122.5, 1.5, 0, 24, .04, 0], [128, 1.5, 0, 28, .1, 0]],
  guest: [[0, -7, -8, 20, 0, 0], [6, -9.5, -5.5, 13.5, .15, 0], [13, -4.5, -.5, 15, 0, 0], [18, 1.5, 0, 12, 0, 0], [29, 1.5, 0, 9, .25, 0], [34, 1.5, 0, 17, 0, 0], [48, 1.5, 0, 23, 0, 0], [64, 1.5, 0, 33, 0, 0]],
  fever: [[0, 1.5, 0, 33, 0, 0], [24, 1.5, 0, 24, .35, .4], [40, 1.5, 0, 34, 0, .5], [60, 1.5, 0, 25, .2, .1], [72, 1.5, 0, 37, 0, -.2], [92, 1.5, 0, 22, .45, -.7], [112, 1.5, .4, 13, .80, -.9], [126, 1.5, 0, 28, 0, 0], [128, 2.5, 0, 26, 0, 0]],
  match: [[0, -4, 1.6, 24, 0, 0], [4, -7.6, 3.8, 13, .1, 0], [12, -.6, .8, 10, .30, 0], [16, 1.9, 0, 7.6, .55, .3], [24, 1.5, 0, 11, .1, 0], [40, 1.5, 0, 20, 0, 0], [55, 1.5, 0, 27, 0, 0], [68, 1.5, 0, 17, .25, .2], [80, 1.5, 0, 25, 0, 0]],
  home: [[0, 1.5, 0, 25, 0, 0], [12, -2.0, 3.0, 20, 0, 0], [21, 1, 1, 22, 0, 0], [32, 7.4, -1.5, 11, 0, 0]],
  wait: [[0, 7.4, -1.5, 11, 0, 0], [10, 7.4, -1.6, 13, 0, 0], [24, 7.6, -1.6, 9.5, .35, .2], [40, 7.6, -1.6, 13, 0, 0], [48, 2.5, -1.5, 19, 0, 0]],
dance: [[0, .8, -1.4, 20, 0, 0], [12, 2.6, -1.2, 14, 0, 0], [18, Dn.x, Dn.y, 9.5, 0, 0], [29, Dn.x, Dn.y + .3, 8, .85, .5], [38, Dn.x, Dn.y, 12, .2, .1], [50, Dn.x + 1, Dn.y + .6, 21, 0, 0], [63, Dn.x + .4, Dn.y, 13, 0, 0], [72, Dn.x + .5, Dn.y - 1.0, 10.5, 0, 0], [84, Dn.x + .9, Dn.y - 1.1, 10, 0, 0], [96, Dn.x + .8, Dn.y - .9, 9.5, 0, 0]],
  after: [[0, Dn.x + .8, Dn.y - .9, 9.5, 0, 0], [6, Dn.x + .84, Dn.y, 9, 0, 0], [11, Dn.x + .84, Dn.y, 11, 0, 0], [24, Dn.x - 1, Dn.y, 38, 0, 0]],
};
// the candle: x, y, height, strength
const LAMP = {
  slide: [[0, -18, 9, 2.75, .2], [27, -17, 8, 2.75, .8], [32, -9.5, 5.5, 2.8, 1.3]],
  ball: [[0, -9.5, 5.5, 2.8, 1.3], [9, -3.5, 2.6, 2.9, 1.2], [20, 2.4, -.5, 3.0, 1], [31, 7.5, 3, 3, 1.15], [48, -4, -4, 3, 1.15], [63, 1.5, 3, 3.1, 1.1], [72, WALL.x + 3.6, WALL.y - 1.6, 3, 1.1], [90, WALL.x + 2.0, WALL.y - 2.4, 3, 1], [97, 6, 4, 3, 1.15], [112, -2, 1.5, 3, 1.05], [128, 1.5, 0, 3, 1.15]],
  guest: [[0, -14.6, -13, 3, 1.2], [6, -14.9, -6, 2.9, 1.25], [14, -5.5, -3.2, 3, 1.1], [24, 1.2, 2.6, 3.2, 1.05], [33, 1.5, .2, 3.2, 1.2], [44, -2, -2, 3.0, 1.15], [64, 3, 1.5, 3, 1.15]],
  fever: [[0, 3, 1.5, 3, 1.15], [24, -3, 2, 3, 1.05], [44, 4, -3, 3, 1.05], [64, 1.5, 0, 3.2, 1.1], [92, 1.5, 0, 3.3, 1.15], [128, 1.5, 0, 3.4, 1.25]],
  match: [[0, -6.4, 5.8, 3.1, 1.2], [12, -.4, 2.8, 3.2, 1.15], [18, 1.4, .3, 3.2, 1.2], [56, 1.5, 0, 3.3, 1.1], [76, 1.5, 0, 3.4, 1.35], [80, 1.5, 0, 3.2, 1.1]],
  home: [[0, 1.5, 0, 3.1, 1.2], [10, -.5, .5, 3, 1.1], [20, 4, 1.5, 3, 1], [32, 5.2, .4, 3.1, .9]],
  wait: [[0, 5.2, .4, 3.1, .9]],
  dance: [[0, -14.4, -1.0, 2.62, 2.6], [8, -11, -1.0, 2.62, 2.2], [17, Dn.x - 2.6, Dn.y + 2.6, 3.4, 1.15], [28, Dn.x + 1.6, Dn.y - 2.9, 3.5, 1.3], [34, Dn.x + 2.4, Dn.y - 2.2, 3.5, 1.25], [48, Dn.x + 2.8, Dn.y + 2.0, 3.6, 1.1], [66, Dn.x + .6, Dn.y + 3.1, 3.7, 1.75], [80, Dn.x - 1.6, Dn.y + 2.9, 3.7, 1.75], [96, Dn.x - 1.3, Dn.y + 2.8, 3.6, 1.6]],
  after: [[0, Dn.x - 1.3, Dn.y + 2.8, 3.6, 1.6]],
};
const TEMPO = { slide: [[0, 112]], ball: [[0, 112], [128, 118]], guest: [[0, 102], [48, 108], [64, 116]], fever: [[0, 118], [128, 178]], match: [[0, 64], [15, 64], [17, 116], [56, 138], [75, 138], [77, 84]], home: [[0, 100], [32, 84]], wait: [[0, 80]], dance: [[0, 80], [64, 80], [90, 72], [96, 56]], after: [[0, 60]] };
const TEMP = { slide: [[0, 36.6]], ball: [[0, 36.6]], guest: [[0, 36.6], [64, 37]], fever: [[0, 37], [128, 39.9]], match: [[0, 39.9], [56, 39.6], [80, 38.4]], home: [[0, 38.4], [24, 36.7]], wait: [[0, 36.6]], dance: [[0, 36.6], [40, 36.7], [96, 36.6]], after: [[0, 36.6]] };

// ---- furniture that never moves, written once
const Fixed = { col: null, chand: null, flames: new Float32Array(256), nFl: 0 };
function furnish() {
  const keep = fn => { Limbs.n = 0; fn(); return { n: Limbs.n, a: Stage.l.slice(0, Limbs.n * 16) }; }, GILT = [.95, .62, .26], STONE = [.62, .52, .40];
  Fixed.wall = keep(() => { for (let y = -21; y <= 21; y += 4.2) for (const s of [-1, 1]) { const x = river(y) + s * 2.5, t = (river(y + .4) - river(y - .4)) * .5; Limbs.add(x - t, y - .45, .1, .10, x + t, y + .45, .1, .10, HAIR, 2); } });
  Fixed.col = keep(() => { for (let y = -21; y <= 21; y += 4.2) for (const s of [-1, 1]) { const x = river(y) + s * 2.78; Limbs.add(x, y, 0, .24, x, y, 5, .21, STONE, 7); Limbs.add(x, y, 0, .34, x, y, .08, .32, STONE, 7); Limbs.add(x, y, 5.0, .30, x, y, 5.12, .33, GILT, 3); Limbs.add(x, y, 5.2, .20, x, y, 5.24, .20, STONE, 7); } });
  const fl = Fixed.flames; let nf = 0;
  Fixed.chand = keep(() => {
    [[-7.4, 7.0], [10.6, 6.6], [-6.8, -7.4], [9.4, -8.4], [1.2, 9.6], [2.4, -10.2]].forEach(([x, y], c) => {
      const z = 7.4; Limbs.add(x, y, z, .16, x, y, z + .3, .10, GILT, 3); Limbs.add(x, y, z + .3, .03, x, y, z + 3, .02, GILT, 3);
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * TAU + c * .7 + Math.sin(i * 5.3 + c) * .16, r = .62 + .16 * Math.sin(i * 3.1 + c * 2); let px = x, py = y, pz = z;
        const kx = x + Math.cos(a) * r, ky = y + Math.sin(a) * r; Limbs.add(px, py, pz, .05, x + Math.cos(a) * r * .55, y + Math.sin(a) * r * .55, z - .16, .032, GILT, 3); Limbs.add(x + Math.cos(a) * r * .55, y + Math.sin(a) * r * .55, z - .16, .032, kx, ky, z - .02, .024, GILT, 3);
        for (const s of [-1, 1]) { const b = a + s * .42, q = .38 + .08 * Math.sin(i * 7 + s), ex = kx + Math.cos(b) * q, ey = ky + Math.sin(b) * q; Limbs.add(kx, ky, z - .02, .022, ex, ey, z + .04, .016, GILT, 3); Limbs.add(ex, ey, z + .05, .035, ex, ey, z + .06, .045, GILT, 3); Limbs.add(ex, ey, z + .08, .016, ex, ey, z + .22, .014, [.95, .88, .72], 0); if (nf < 60 && (s > 0 || i % 2 === 0)) { fl.set([ex, ey, z + .27, 1], nf++ * 4); } }
      }
    });
  });
  Fixed.nFl = nf; Limbs.n = 0;
}
const put = f => { const n = Math.min(f.n, MAXL - Limbs.n); Stage.l.set(n === f.n ? f.a : f.a.subarray(0, n * 16), Limbs.n * 16); Limbs.n += n; };

const putScaled = (f, k) => { const n0 = Limbs.n; put(f); if (k < .999) for (let i = n0 * 16; i < Limbs.n * 16; i += 16) { Stage.l[i + 3] *= k; Stage.l[i + 7] *= k; } };

const View = { lampK: 0, sundial: 0, user: { x: 0, y: 0, k: 0, last: -99 }, zoom: 1, ztilt: 0, zturn: 0, zlast: -99, puffA: new Float32Array(96), iris: .47, snuff: 0, eye: [0, 0, 40] };

function man4guest(g) { // the shadow he throws
  if (g.man < .02) return; const k = g.size > .5 || g.fade || !g.plates.some(p => p.on) ? g.man : g.man * g.size, c = [.02, .02, .02], from = Limbs.n, f = g.f || 0, cx = Math.cos(f), cy = Math.sin(f); let hl = null, hr = null;
  if (g.hold) { const p = Ball.pairsOn.find(q => q.g === g); if (p) { const d = p.d; if (d.hlT) { hl = d.hrT; hr = d.hlT; } } else g.hold = null; }
  if (g.bowK > .03) hr = [g.x + cx * (.5 + .1 * g.bowK) + cy * .3, g.y + cy * (.5 + .1 * g.bowK) - cx * .3, 1.25 - .35 * g.bowK];
  else if (!hl && (g.walkIn || g.slow) && g.sp > .2) hr = [g.x + cx * .32 + cy * .45, g.y + cy * .32 - cx * .45, 1.02];
  man(g.x, g.y, f, g.walk, { coat: c, hl, hr, bow: g.bowK || 0, h: 1.06, stride: clamp(g.sp * .28, .04, .3) });
  if (!hr || g.slow || g.walkIn) { const x = g.x + cx * .36 + cy * .48, y = g.y + cy * .36 - cx * .48; if (!g.hold && !(g.bowK > .03)) Limbs.add(x, y, 1.08, .022, x + cx * .1 * Math.sin(g.walk), y + cy * .1 * Math.sin(g.walk), .02, .014, c, 6); }
  if (k < .995) for (let i = from * 16; i < Limbs.n * 16; i += 16) { Stage.l[i + 3] *= k; Stage.l[i + 7] *= k; }
}

function compose(micro, cam, time, beat) {
  const B = Ball; Limbs.n = 0; Stage.beat = beat; Stage.close = cam.dist < 17; const reach = cam.dist * .62 + 7, seen = (x, y) => Math.abs(x - cam.x) < reach * 1.15 && Math.abs(y - cam.y) < reach;
  const by = B.byPlace || [];
  for (const d of B.d) {
    if (!d.on || !seen(d.x, d.y)) continue; if (d.collapse) continue;
    d.hl = d.hlT; d.hr = d.hrT;
    const turning = B.tw && beat - B.tw.at > -.3 && beat - B.tw.at < B.tw.len + .4;
    if (turning && !B.pairsOn.some(p => p.d === d)) { const c = Math.cos(d.hd), s = Math.sin(d.hd); d.hl = [d.x - s * .42 + c * .05, d.y + c * .42 + s * .05, 1.78]; d.hr = [d.x + s * .42 + c * .05, d.y - c * .42 + s * .05, 1.78]; }
    else if (!d.hl && !d.hr && !d.solo && !d.clone && !d.her && !B.freeze && !B.leaving && d.o && d.off < .9) { // take the hand you were offered
      const hand = q => { if (q == null) return null; if (typeof q === 'object' && q.place === undefined) return [q.x, q.y, q.z + d.bob]; const e = by[typeof q === 'number' ? q : d.place + q.place]; if (!e || !e.on || e.solo || e.collapse || e === d) return null; const dx = e.x - d.x, dy = e.y - d.y; if (dx * dx + dy * dy > 6.5) return null; return [d.x + dx * .5, d.y + dy * .5, 1.24 + (d.bob + e.bob) * .5]; };
      d.hl = hand(d.o.l); d.hr = hand(d.o.r);
      if (d.hl && d.hr && d.o.l && d.o.r && d.o.l.place !== undefined && d.o.l.place === d.o.r.place) { const sx = -Math.sin(d.hd) * .24, sy = Math.cos(d.hd) * .24; d.hl = [d.hl[0] + sx, d.hl[1] + sy, d.hl[2]]; d.hr = [d.hr[0] - sx, d.hr[1] - sy, d.hr[2]]; }
    }
    dress(d, micro);
  }
  if (micro > .02) putScaled(Fixed.wall, micro); if (micro < .98) putScaled(Fixed.col, 1 - micro); if (cam.eyeZ > 10.6) put(Fixed.chand);
  // footmen: under every red tray, somebody carrying it
  const trays = [], flow = stepped(beat) * .62 + beat * .30;
  for (let i = 0; i < 34; i++) {
    const y = ((i * 1.33 + flow) % 45.2 + 45.2) % 45.2 - 22.5, lane = (i * 2 % 3) - 1; let x = river(y) + lane * 1.22 + Math.sin(i * 7.7) * .22; for (const g of B.guests) if (g.walkIn && Math.abs(g.y - y) < 2) x += (lane >= 0 ? 1 : -1) * .55 * (1 - Math.abs(g.y - y) / 2); if (!seen(x, y)) continue;
    const hd = Math.atan2(1, (river(y + .5) - river(y)) * 2), h = .97 + .06 * Math.sin(i * 3.3), bob = Math.abs(Math.sin(beat * Math.PI)) * .03, z = 2.06 * h + bob, c = Math.cos(hd), s = Math.sin(hd), tx = Math.sin(beat * .9 + i * 2) * .07, ty = Math.cos(beat * .7 + i) * .07;
    if (micro < .98) man(x, y, hd, beat * Math.PI * .5 + i * 2, { coat: [.30, .03, .035], breeches: [.75, .66, .5], h, hat: false, hl: [x - s * .16, y + c * .16, z - .04], hr: [x + s * .16, y - c * .16, z - .04] });
    trays.push([x, y, z, .58, tx, ty, 1, i * 1.7 + beat * .04, .40, .012, .018, 1]);
  }
  const limbs = Limbs.n; if (micro < .98) for (const g of B.guests) if (seen(g.x, g.y)) man4guest(g);
  const ghosts = Limbs.n - limbs, extraAt = Limbs.n;
  // gold finials on the guest, one for each corner; they are left out of his shadow
  for (const g of B.guests) { if (g.size < .05) continue; let on = 0; for (const p of g.plates) on += p.on; ICO.v.forEach((v, k) => { if (on <= k * 1.55) return; const F = platePoseV(g, v), R = .60 * g.size; Limbs.add(g.x + F[0] * R * .97, g.y + F[1] * R * .97, g.z + F[2] * R * .97, .020 * g.size, g.x + F[0] * R * 1.27, g.y + F[1] * R * 1.27, g.z + F[2] * R * 1.27, .045 * g.size, [1, .70, .32], 3); }); }
  const extras = Limbs.n - extraAt, trayAt = Limbs.n; for (const t of trays) Limbs.raw([...t, 0, 0, 0, 0]);
  const plateAt = Limbs.n, pl = (P, id, glow) => Limbs.raw([P.p[0], P.p[1], P.p[2], P.r, P.x[0], P.x[1], P.x[2], glow || 0, P.n[0], P.n[1], P.n[2], glow ?? .8, ...GUEST[0], id]);
  for (const g of B.guests) if (g.size > .02) g.plates.forEach((p, k) => { if (p.on) { const q = platePose(g, k), br = 1 + .035 * Math.sin(beat * Math.PI + k); q.p = [g.x + (q.p[0] - g.x) * br, g.y + (q.p[1] - g.y) * br, g.z + (q.p[2] - g.z) * br]; pl(q, k * .137 + g.seed, 1); } });
  const lerpPose = (a, b, u, hop, turn) => { const e = smooth(0, 1, u), m = (p, q) => p.map((x, i) => mix(x, q[i], e)); const n = V.norm(m(a.n, b.n).map((x, i) => x + (i === 0 ? Math.sin(e * Math.PI) * turn : 0))); let x = m(a.x, b.x); const k = V.dot(x, n); x = V.norm(x.map((c, i) => c - n[i] * k)); const p = m(a.p, b.p); p[2] += Math.sin(e * Math.PI) * hop; return { p, n, x, r: mix(a.r, b.r, e) }; };
  B.held.forEach((h, k) => { if (!seen(h.d.x, h.d.y)) return; const f = fanPose(h.d), i = B.held.findIndex(q => q.d === h.d) - k; f.r *= Math.max(.02, 1 - (h.drop || 0) / 1.2); if (i) f.p[2] += i * .015; pl(lerpPose(h.from, f, h.t / .9, .5, 1.5), k * .137, .5); });
  B.falling.forEach((f, k) => { const [i, j, d] = f.net, q = tileXY(i, j, d), up = d ? -1 : 1, to = { p: [q[0], q[1], .02], n: [0, 0, 1], x: [up, 0, 0], r: TILE / Math.sqrt(3) * .985 }; pl(lerpPose(f.from, to, clamp(f.t / 1.5), 1.1, 2.5), k * .21, .6); });
  let top = 0; for (const d of B.d) if (d.on) top = Math.max(top, d.slot + 1);
  Stage.count = { gowns: top, limbs, ghosts, extraAt, extras, trayAt, trays: trays.length, plateAt, plates: Limbs.n - plateAt, total: Limbs.n };
}
function platePoseV(g, v) { const ca = Math.cos(g.rot), sa = Math.sin(g.rot), t = g.rot * .37 + g.seed * 6, cb = Math.cos(t), sb = Math.sin(t), x = v[0] * ca - v[1] * sa, y = v[0] * sa + v[1] * ca, z = v[2]; return [x, y * cb - z * sb, y * sb + z * cb]; }

// Everything the renderer needs to know about this instant.
function look(time, dt, running, idle) {
  const B = Ball, P = PARTS[B.part], L = running ? B.beat - P.at : 0, U = View.user, part = B.part;
  let [cx, cy, dist, tilt, turn] = track(CAM[part], L); if (!running) { cx += Math.sin(time * .05) * .6; cy += Math.cos(time * .043) * .5; }
  if (time - View.zlast > 9) { const k = Math.min(1, dt * .5); View.zoom = mix(View.zoom, 1, k); View.ztilt = mix(View.ztilt, 0, k); View.zturn = mix(View.zturn, 0, k); }
  if (part === 'guest' && L < 17 && B.g0) { const g = B.g0, k = smooth(17, 13, L); cx = mix(cx, g.x + 1.6, k); cy = mix(cy, g.y + .4, k); dist = mix(dist, 14.5 - 2.5 * smooth(2, 9, L), k); }
  // narrow screens stand further back so the floor still fits
  const asp = Stage.W / Stage.H, fit = asp < 1.5 ? mix(1, Math.min(1.9, 1.5 / asp), smooth(9, 24, dist)) : 1;
  dist = clamp(dist * View.zoom * fit, 5, 62); tilt = clamp(tilt + View.ztilt, 0, 1.15); turn += View.zturn;
  const shake = .012 * Math.sin(time * .7) , st = Math.sin(tilt + shake), ct = Math.cos(tilt + shake), z0 = .9, eye = [cx + Math.sin(turn) * st * dist, cy - Math.cos(turn) * st * dist, z0 + ct * dist], up = [-Math.sin(turn) * ct, Math.cos(turn) * ct, st];
  const fever = clamp((B.temp - 36.6) / 3.3), lit = B.lamp;
  View.lampK = clamp(View.lampK + (lit ? 1 : -1) * dt / (part === 'slide' ? 2.8 : 2.2)); const lk = smooth(0, 1, View.lampK);
  const eyepiece = !running || part === 'slide' && !lit || part === 'after' && !lit; View.iris = mix(View.iris, eyepiece ? .47 : 1.6, 1 - Math.exp(-dt * (eyepiece ? .9 : .55))); if (lk > .98) View.iris = Math.max(View.iris, 1.3);
  document.body.classList.toggle('slide', lk < .5);
  const dark = part === 'wait' || part === 'dance' || part === 'after'; View.snuff = mix(View.snuff, dark || B.leaving && L > 12 ? 1 : 0, 1 - Math.exp(-dt * .9));
  // whose hand is the candle in?
  let [lx, ly, lz, lp] = track(LAMP[part], L); const mine = part !== 'wait' && running && time - U.last < 5 && lit; U.k = mix(U.k, mine ? 1 : 0, 1 - Math.exp(-dt * (mine ? 5 : 1.2))); if (part === 'wait') U.k = 0;
  lx = mix(lx, U.x, U.k); ly = mix(ly, U.y, U.k); lz = mix(lz, 3.05, U.k); lp = mix(lp, Math.max(1.05, Math.min(lp, 1.6)), U.k);
  let col = [mix(3.7, 4.2, fever), mix(2.18, 1.65, fever), mix(1.05, .50, fever)], sky = [mix(.150, .215, fever), mix(.118, .080, fever), mix(.104, .045, fever)], reachL = 3.7, size = .11;
  const night = View.snuff; sky = sky.map((c, i) => mix(c, [.036, .034, .044][i], night));
  if (part === 'dance' || part === 'after') reachL = mix(3.7, 2.9, smooth(8, 20, part === 'after' ? 99 : L));
  if (part === 'wait') { // years: the sun goes round her like a clock hand
    const u = smooth(4, 45, L), a = 2.4 + TAU * 13 * u, day = .5 + .5 * Math.sin(a * .5 + .5), R = 36, on = smooth(1, 5, L) * (1 - smooth(43, 47, L)), e = .40 + .14 * Math.sin(a * .23), h = B.her;
    lx = mix(lx, h.x + Math.cos(a) * R, on > .01 ? 1 : 0); ly = mix(ly, h.y + Math.sin(a) * R, on > .01 ? 1 : 0); lz = on > .01 ? R * Math.tan(e) : lz; size = on > .01 ? .5 : size; reachL = on > .01 ? 90 : reachL;
    const sun = [2.1, 1.55, .95], moon = [.34, .46, .80]; if (on > .01) { col = sun.map((c, i) => mix(moon[i], c, day) * on); lp = 1; } else lp *= 1 - smooth(0, 1, L); sky = [mix(.03, .075, day), mix(.036, .062, day), mix(.06, .058, day)].map(c => c * mix(.6, 1, on));
  }
  const fl = 1 + .035 * Math.sin(time * 11) * Math.sin(time * 7.3) + .025 * Math.sin(time * 23.1); if (part === 'after') lp *= 1 - smooth(.5, 3.2, L);
  B.puffs.forEach((p, i) => { const q = p.q * smooth(0, .5, p.t) * (1 - smooth(p.life * .4, p.life, p.t)); View.puffA.set([p.x, p.y, .55 + p.t * .5, q], i * 4); }); for (let i = B.puffs.length; i < 24; i++) View.puffA[i * 4 + 3] = 0;
  compose(1 - lk, { x: cx, y: cy, dist, eyeZ: eye[2] }, time, running ? B.beat : idle);
  Stage.draw({
    fov: .48, eye, at: [cx, cy, z0], up, dist, light: [lx + Math.sin(time * 9.1) * .012, ly + Math.cos(time * 7.7) * .012, lz], lightSize: size, lightCol: col.map(c => c * lp * fl), lightReach: reachL, sky, bounce: sky.map((c, i) => c * [.9, .62, .42][i]),
    below: Math.pow(1 - lk, 2.2), above: Math.pow(lk, 1.25), time, fever, beat: B.beat, detail: smooth(34, 14, dist), puffs: View.puffA, puffCol: [1.25, .62, .20], puffOn: B.puffs.length > 0,
    flames: Fixed.flames, nFlames: eye[2] > 10.6 ? Fixed.nFl : 0, flameScale: .85 * (1 - night) * (1 + fever * .3), fade: running ? (part === 'after' ? 1 - smooth(24, 25.6, L) : 1) : smooth(0, 1.4, idle), exposure: mix(1.0, 1.12, fever), iris: View.iris,
  });
  View.eye = eye; View.at = [cx, cy, z0]; View.up = up; View.lens = [asp, Math.tan(.24)];
}
// where on the floor is the pointer?
function floorAt(px, py) {
  const [asp, t] = View.lens, z = V.norm(V.sub(View.eye, View.at)), x = V.norm(V.cross(View.up, z)), y = V.cross(z, x), a = (px / innerWidth * 2 - 1) * asp * t, b = (1 - py / innerHeight * 2) * t;
  const d = [0, 1, 2].map(i => -z[i] + x[i] * a + y[i] * b), k = d[2] < -.02 ? Math.min((View.eye[2] - .3) / -d[2], 90) : 60; return [View.eye[0] + d[0] * k, View.eye[1] + d[1] * k];
}
