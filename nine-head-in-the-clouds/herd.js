'use strict';
// Cloud cattle: rig, gait, and what little they have in the way of plans.
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
// Smooth 1D noise for sway and wander.
const wob = (t, s) => Math.sin(t * .73 + s * 7.1) * .5 + Math.sin(t * 1.31 + s * 3.7) * .3 + Math.sin(t * 2.17 + s * 1.9) * .2;

const LEGS = [ // rest x, rest z, hip y, phase, front
  { x: -.56, z: -.15, h: .74, ph: 0, f: 0 }, { x: .36, z: -.15, h: .72, ph: .25, f: 1 },
  { x: -.56, z: .15, h: .74, ph: .5, f: 0 }, { x: .36, z: .15, h: .72, ph: .75, f: 1 },
];
// Real cloud species and varieties, one per animal.
const KINDS = ['humilis', 'mediocris', 'congestus', 'fractus', 'castellanus', 'pileus', 'calvus', 'stratiformis', 'undulatus'];

class Cow {
  constructor(i, x, z, yaw, o = {}) {
    this.i = i; this.seed = i * .618 + .13; this.x = x; this.z = z; this.yaw = yaw; this.v = 0;
    this.scale = o.scale || .62; this.full = this.scale; this.water = o.water ?? .8; this.rain = 0; this.rainT = 0; this.flash = 0; this.pres = o.pres ?? 1; this.dark = o.dark || 0;
    this.phase = rnd(); this.headLow = 0; this.headYaw = 0; this.hx = 0; this.ataxia = o.ataxia || 0; this.stand = o.stand ?? 1; this.gone = false; this.dying = 0; this.age = 100; this.mood = 'walk'; this.moodT = rnd(8, 20); this.spook = 0; this.dvx = 0; this.dvz = 0; this.vx = 0; this.vz = 0; this.buck = 0; this.tail = rnd(9);
    this.y = World.heightAt(x, z); this.kind = KINDS[i]; this.moo = 0; this.yawRate = 0; this.life = rnd(520, 1000);
    this.placeLegs();
  }
  toWorld(lx, lz) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = this.scale; return [this.x + (lx * c - lz * s) * k, this.z + (lx * s + lz * c) * k]; }
  placeLegs() { this.legs = LEGS.map((L, i) => { const [x, z] = this.toWorld(L.x + rnd(-.1, .1), L.z); return { x, z, y: World.heightAt(x, z), s: -1, fx: x, fz: z, T: 1, jx: 0, jz: 0, last: this.phase }; }); }

  step(dt, t, herd, events) {
    const k = this.scale;
    // steer toward the desired velocity
    const want = Math.hypot(this.dvx, this.dvz); let turn = 0;
    if (want > .004) { const err = wrapPi(Math.atan2(this.dvz, this.dvx) - this.yaw); turn = clamp(err * .7, -.42, .42) * (.5 + .5 * Math.min(1, want / .05)); this.err = err; }
    this.yawRate += (turn - this.yawRate) * Math.min(1, dt * 1.4); this.yaw += this.yawRate * dt;
    const facing = Math.max(.12, Math.cos(Math.min(1.5, Math.abs(this.err || 0)))); const tv = this.stand < .95 ? 0 : want * facing; this.v += (tv - this.v) * Math.min(1, dt * .9);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.vx = c * this.v; this.vz = s * this.v; this.x += this.vx * dt; this.z += this.vz * dt;
    let gy = 0; for (const [a, b] of [[.35, 0], [-.55, 0], [0, 0]]) { const [px, pz] = this.toWorld(a, b); gy += World.heightAt(px, pz) / 3; } this.y += (gy - this.y) * Math.min(1, dt * 1.6);

    // gait: lateral-sequence walk, each hoof planted in the world until its turn
    const stride = 1.02 * k, f = Math.max(this.v / stride, 0); this.phase += f * dt; const swingT = clamp(.36 / Math.max(f, .16), .5, 2.1), stance = .64 / Math.max(f, .16);
    let air = 0; for (const l of this.legs) if (l.s >= 0) air++;
    this.legs.forEach((l, i) => {
      const L = LEGS[i]; const p = this.phase - L.ph, n = Math.floor(p); const [rx, rz] = this.toWorld(L.x, L.z);
      if (l.s < 0) {
        const far = Math.hypot(l.x - rx, l.z - rz) / k; const due = n !== l.n && f > .02; l.n = n;
        if (this.stand > .5 && ((due && air < 3) || (far > .46 && air < 2) || (far > .17 && f < .03 && air < 1))) { l.s = 0; air++; l.fx = l.x; l.fz = l.z; l.fy = l.y; l.T = swingT * (1 + this.ataxia * rnd(-.35, .3)); l.jx = this.ataxia * rnd(-.20, .20); l.jz = this.ataxia * rnd(-.16, .16); l.up = .13 + this.ataxia * rnd(0, .16) + Math.min(.05, this.v * .3); }
      }
      if (l.s >= 0) {
        l.s += dt / l.T; const e = clamp(l.s, 0, 1), rem = (1 - e) * l.T, q = f > .02 ? stance * .5 : 0; const tx = rx + this.vx * (rem + q) + l.jx * k, tz = rz + this.vz * (rem + q) + l.jz * k; const m = e * e * (3 - 2 * e);
        l.x = lerp(l.fx, tx, m); l.z = lerp(l.fz, tz, m); const g = World.heightAt(l.x, l.z); l.y = g + Math.sin(Math.PI * Math.pow(e, .85)) * l.up * k;
        if (l.s >= 1) { l.s = -1; l.y = g; events.push({ type: 'hoof', x: l.x, z: l.z, y: g, k, cow: this }); }
      }
    });
    if (this.ataxia > .05 && Math.random() < dt * .22 * this.ataxia && this.buck <= 0) this.buck = 1;
    this.buck = Math.max(0, this.buck - dt * .9);
    this.tail += dt * (1 + this.spook * 3);
    this.flash *= Math.exp(-dt * 5.5); this.spook = Math.max(0, this.spook - dt * .35);
    // head
    const low = this.mood === 'drink' ? 1 : this.mood === 'graze' ? .82 : clamp(.12 - this.spook * .5 + (1 - this.water) * .30, -.3, .5); this.headLow += (low - this.headLow) * Math.min(1, dt * .8);
    const look = clamp((this.look || 0) * .6 + this.yawRate * 1.2 + wob(t * .35, this.seed) * .28, -.62, .62); this.headYaw += (look - this.headYaw) * Math.min(1, dt * 1.1);
    this.scale += (this.full - this.scale) * Math.min(1, dt * .05); this.age += dt; this.moo = Math.max(0, this.moo - dt * .5);
  }

  // Emit round cones into `o` (vec4 pairs) in local space.
  prims(o, at, t) {
    let k = at; const P = (a, ra, b, rb) => { o[k++] = a[0]; o[k++] = a[1]; o[k++] = a[2]; o[k++] = ra; o[k++] = b[0]; o[k++] = b[1]; o[k++] = b[2]; o[k++] = rb; };
    const f = clamp(this.water, 0, 1), w = this.phase * TAU, mv = clamp(this.v / .06, 0, 1), ax = this.ataxia, S = this.stand; const sw = wob(t * 1.7, this.seed), sw2 = wob(t * 1.3 + 9, this.seed + 3);
    const low = Math.max(0, this.headLow); const bob = .016 * Math.sin(w * 2) * mv + .004 * Math.sin(t * 1.1 + this.seed) - this.buck * .10 * Math.sin(this.buck * 3.1); const pitch = -.10 * low + .018 * Math.sin(w * 2 + 1.2) * mv + ax * .10 * sw2 + this.buck * .16 * Math.sin(this.buck * 3.1); const roll = .035 * Math.sin(w) * mv + ax * .20 * sw; const bend = clamp(this.yawRate * .34, -.16, .16); const drop = (1 - S) * .50; const side = ax * .05 * sw2;
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    const B = (x, y, z) => { y -= .8; const y1 = y * cr - z * sr, z1 = y * sr + z * cr; const x2 = x * cp - y1 * sp, y2 = x * sp + y1 * cp; return [x2, y2 + .8 + bob - drop, z1 + bend * x * x * (x > 0 ? 1 : -.6) + side]; };
    const g = .74 + .36 * f, br = 1 + .012 * Math.sin(t * .9 + this.seed * 5);
    // trunk
    P(B(-.40, .82, 0), .245 * g * br, B(.26, .82, 0), .265 * g * br); P(B(-.24, .82 - .13 * g, 0), .215 * g, B(.18, .81 - .13 * g, 0), .225 * g); P(B(-.55, .91, -.085), .165 * (.8 + .2 * f), B(-.55, .91, .085), .165 * (.8 + .2 * f)); P(B(.33, .90, -.075), .20 * (.82 + .18 * f), B(.33, .90, .075), .20 * (.82 + .18 * f)); P(B(.20, 1.04, 0), .125, B(.36, 1.06, 0), .150);
    // cumulus towers along the back, slow to build
    for (let i = 0; i < 3; i++) { const a = this.seed * 9 + i * 2.1, h = f * f * (.5 + .5 * Math.sin(t * .05 + a)); const c = B(-.46 + i * .27 + .05 * Math.sin(a * 3), .98 + .07 * h, .05 * Math.sin(a)); P(c, .06 + .10 * h, B(-.40 + i * .27, .90, 0), .11); }
    // neck and head
    const n0 = B(.43, .96, 0), hy = this.headYaw, na = lerp(.30, -1.10, low) + (this.headLow < 0 ? -this.headLow * .5 : 0) + .05 * Math.sin(w * 2 + .6) * mv + ax * .12 * sw, nl = lerp(.36, .50, low), ha = lerp(-.74, -1.36, low) + (this.headLow < 0 ? .5 : 0) + this.moo * .75;
    const dir = (a, y, l) => [Math.cos(a) * Math.cos(y) * l, Math.sin(a) * l, Math.cos(a) * Math.sin(y) * l]; const h0 = V.add(n0, dir(na, hy * .55 + bend, nl)); const hd = dir(ha, hy, 1), h1 = V.add(h0, V.mul(hd, .325)); h1[1] = Math.max(h1[1], .04);
    const rt = [-Math.sin(hy), .10 * sw * ax, Math.cos(hy)], up = V.norm(V.cross(rt, hd)); if (up[1] < 0 && low < .9) { up[0] *= -1; up[1] *= -1; up[2] *= -1; }
    this.eh = h0; this.ed = hd; P(n0, .215 * (.85 + .15 * f), h0, .122); P(h0, .130, V.add(h0, V.mul(hd, .17)), .104); P(V.add(h0, V.mul(hd, .15)), .098, h1, .088); const pol = V.add(h0, V.mul(up, .055)); P(V.add(pol, V.mul(rt, -.05)), .068, V.add(pol, V.mul(rt, .05)), .068);
    const hf = V.norm([hd[0], hd[1] * .35, hd[2]]), hu = V.norm(V.lerp(up, [0, 1, 0], .7));
    for (const s of [-1, 1]) {
      const H = (a, b, c) => V.add(pol, V.add(V.mul(rt, a * s), V.add(V.mul(hu, b), V.mul(hf, c)))); const gr = lerp(.45, 1, smooth(.34, .56, this.scale)); const a = H(.07, .035, 0), b = H(.07 + .27 * gr, .045, .05 * gr), c = H(.07 + .47 * gr, .06 + .05 * gr, .16 * gr), d = H(.07 + .60 * gr, .10 + .19 * gr, .23 * gr);
      for (const q of [b, c, d]) { q[2] = clamp(q[2], -.77, .77); q[1] = Math.min(q[1], 1.54); } P(a, .055, b, .048); P(b, .048, c, .039); P(c, .039, d, .017);
      const fl = .03 * Math.sin(t * 2.3 + s + this.seed * 4); P(H(.085, -.045, -.02), .034, H(.225, -.100 + fl, -.03), .028);
    }
    // legs, two bones each
    const inv = 1 / this.scale, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.legs.forEach((l, i) => {
      const L = LEGS[i], dx = (l.x - this.x) * inv, dz = (l.z - this.z) * inv; const hoof = [dx * c + dz * s, (l.y - this.y) * inv + .035, -dx * s + dz * c]; const hip = B(L.x, L.h + .02, L.z * .85); let d = V.sub(hoof, hip), len = V.len(d); const A = L.f ? .35 : .37, C = L.f ? .345 : .36, mx = (A + C) * .995; if (len > mx) { d = V.mul(d, mx / len); len = mx; hoof[0] = hip[0] + d[0]; hoof[1] = hip[1] + d[1]; hoof[2] = hip[2] + d[2]; } len = Math.max(len, .06);
      const ca = clamp((A * A + len * len - C * C) / (2 * A * len), -1, 1), h = A * Math.sqrt(1 - ca * ca); const dn = V.mul(d, 1 / len); let pole = V.sub([L.f ? 1 : -1, 0, 0], V.mul(dn, dn[0] * (L.f ? 1 : -1))); pole = V.norm(pole); const kn = V.add(V.add(hip, V.mul(dn, A * ca)), V.mul(pole, h)); const th = .84 + .16 * f;
      P(hip, (L.f ? .108 : .135) * th, kn, .062 * th); P(kn, .060 * th, hoof, .050); P(hoof, .056, [hoof[0] + .035, Math.max(hoof[1] - .012, .02), hoof[2]], .058);
    });
    // tail, udder, dewlap
    const ts = Math.sin(this.tail * 1.3) * (.10 + .12 * this.spook), t0 = B(-.70, .99, 0), t1 = B(-.82, .82, ts * .4), t2 = B(-.85, .58, ts), t3 = B(-.84, .40, ts * 1.5); P(t0, .045, t1, .040); P(t1, .040, t2, .038); P(t2, .042, t3, .054);
    P(B(-.34, .57 - .02 * f, 0), .085 * (.6 + .6 * f), B(-.24, .56 - .02 * f, 0), .080 * (.6 + .6 * f)); P(B(.46, .70, 0), .095, V.add(V.lerp(n0, h0, .6), [0, -.13, 0]), .06);
    while (k < at + GL.NP * 8) o[k++] = 0;
  }
}

const Herd = { cows: [], events: [], cx: 0, cz: 0, calfT: 12, rained: 0, wetPts: [], goal: null };
Herd.init = function () {
  // Opening formation: a loose string crossing the flat.
  const set = [[.15, .10, .70, .95, .25], [-1.25, .75, .66, .82, 0], [-1.05, -.85, .60, .88, 0], [-3.1, -2.1, .62, .75, 0], [-2.45, -.10, .68, 1, .8], [1.25, 1.05, .56, .60, 0], [-2.35, 1.45, .60, .7, 0], [2.45, .45, .36, .85, 0], [-3.45, .85, .58, .22, 0]];
  Herd.cows = set.map(([x, z, s, w, d], i) => new Cow(i, x, z, .12 + rnd(-.12, .12), { scale: s, water: w, dark: d, ataxia: i === 7 ? .55 : i === 8 ? .3 : 0 }));
  for (const c of Herd.cows) { c.dvx = .05; c.v = .05; }
  // staggered ages, so that somebody is always on the way out
  [560, 210, 660, 300, 460, 760, 380, 860, 0].forEach((s, i) => { Herd.cows[i].life = 100 + s; });
};
Herd.alive = () => Herd.cows.filter(c => !c.gone);

Herd.think = function (dt, t, dev, sunny) {
  const A = Herd.alive(); let cx = 0, cz = 0, ax = 0, az = 0; for (const c of A) { cx += c.x; cz += c.z; ax += c.vx; az += c.vz; } const n = A.length || 1; cx /= n; cz /= n; ax /= n; az /= n; Herd.cx = cx; Herd.cz = cz;
  for (const c of A) {
    let fx = Math.cos(c.yaw + wob(t * .11, c.seed * 5) * .9) * .5, fz = Math.sin(c.yaw + wob(t * .11, c.seed * 5) * .9) * .5, sp = .042;
    for (const d of A) if (d !== c) { const dx = c.x - d.x, dz = c.z - d.z, r = Math.hypot(dx, dz) + 1e-3, q = (c.scale + d.scale) * 1.12; if (r < q * 1.35) { const w = Math.pow(1.35 - r / q, 1) * 2.6; fx += dx / r * w; fz += dz / r * w; } }
    { const dx = cx - c.x, dz = cz - c.z, r = Math.hypot(dx, dz) + 1e-3, w = smooth(1.4, 3.6, r) * 1.1; fx += dx / r * w; fz += dz / r * w; }
    fx += ax * 7; fz += az * 7;
    if (Herd.goal) { const gx = Herd.goal[0] - cx, gz = Herd.goal[1] - cz, r = Math.hypot(gx, gz) + .3; fx += gx / r * 1.15; fz += gz / r * 1.15; }
    // keep away from the weather with the hat on
    const dx = c.x - dev.x, dz = c.z - dev.z, dr = Math.hypot(dx, dz) + 1e-3; const fear = (1 - smooth(.7, 2.3, dr)) * (.12 + .88 * smooth(.01, .07, Math.hypot(dev.vx, dev.vz)) + (dr < .7 ? .6 : 0)); if (fear > 0) { fx += dx / dr * fear * 4.2; fz += dz / dr * fear * 4.2; sp += .062 * fear; c.spook = Math.max(c.spook, fear * .5); if (fear > .25 && c.mood !== 'walk') { c.mood = 'walk'; c.moodT = rnd(14, 30); } }
    c.look = clamp(wrapPi(Math.atan2(-dz, -dx) - c.yaw), -1, 1) * (1 - smooth(1.2, 2.6, dr));
    for (const b of World.buttes) { const ex = c.x - b[0], ez = c.z - b[1], r = Math.hypot(ex, ez), q = b[2] * Math.max(1, b[4] * .85) + c.scale * 1.15; if (r < q * 1.35) { const w = (1.35 - r / q) * 6; fx += ex / r * w; fz += ez / r * w; } }
    { const r = Math.hypot(c.x - .2, c.z - .4); const w = smooth(5.0, 7.0, r) * 6; fx -= (c.x - .2) / r * w; fz -= (c.z - .4) / r * w; }
    // thirst
    c.moodT -= dt; const here = World.waterAt(...c.toWorld(.95, 0)); 
    const old = c.age > c.life; if (!old && c.water < .30 && fear < .2 && Herd.wetPts.length && c.mood !== 'drink') { let bd = 1e9, bp = null; for (const p of Herd.wetPts) { const r = Math.hypot(p[0] - c.x, p[1] - c.z); if (r < bd) { bd = r; bp = p; } } if (here > .06) { c.mood = 'drink'; c.moodT = 16; } else if (bp) { fx += (bp[0] - c.x) / bd * 2.4; fz += (bp[1] - c.z) / bd * 2.4; } }
    if (c.moodT < 0) { if (c.mood === 'walk' && c.rainT <= 0 && c.ataxia < .5) { c.mood = here > .06 && c.water < .85 && !old ? 'drink' : 'graze'; c.moodT = rnd(6, 13); } else { c.mood = 'walk'; c.moodT = rnd(16, 40); } }
    if (c.mood === 'drink' && here > .03 && c.headLow > .7) c.water = Math.min(1, c.water + dt * .055);
    if (c.mood !== 'walk') sp = 0;
    const l = Math.hypot(fx, fz) || 1; sp *= Math.min(1.25, l) * (c.rainT > 0 ? .55 : 1) * (1 - .35 * c.ataxia); c.dvx = fx / l * sp; c.dvz = fz / l * sp;
    // weather
    c.rainT = Math.max(0, c.rainT - dt); const want = c.rainT > 0 && c.water > .05 ? 1 : 0; c.rain += (want - c.rain) * Math.min(1, dt * (want ? .9 : .7)); if (c.rain < .004) c.rain = 0;
    if (c.rain > 0) { const q = c.rain * dt * .046; c.water = Math.max(0, c.water - q); Herd.rained += q * c.scale * c.scale; }
    c.water = Math.max(0, c.water - dt * (.0022 * sunny + (old ? .0045 : 0))); c.dark = lerp(c.dark, smooth(.65, 1, c.water) * .55 + (c.rainT > 0 ? .45 : 0), Math.min(1, dt * .25));
    if (c.age > 60 || c.water < .2) c.ataxia = lerp(c.ataxia, smooth(.22, .02, c.water) * .75, Math.min(1, dt * .06)); else c.ataxia = lerp(c.ataxia, .25, Math.min(1, dt * .02));
    if (c.water < .035) c.dying += dt; else c.dying = Math.max(0, c.dying - dt * 2); if (c.dying > 7) { c.pres -= dt * .11; if (c.pres <= .03) { c.gone = true; c.pres = 0; Herd.calfT = Math.max(Herd.calfT, 5); Herd.events.push({ type: 'gone', cow: c }); } } else c.pres = Math.min(1, c.pres + dt * .16);
    c.stand = Math.min(1, c.stand + dt * (c.pres > .7 ? .13 + .06 * Math.sin(t * 2) : 0));
  }
  // sun on standing water: something small gets up
  Herd.calfT -= dt * (A.length < 7 ? 1.6 : 1) * (.5 + sunny); const slot = Herd.cows.find(c => c.gone);
  if (Herd.calfT < 0 && slot && Herd.wetPts.length) { let p = null; for (let k = 0; k < 24; k++) { const q = Herd.wetPts[Math.random() * Herd.wetPts.length | 0]; if (A.every(c => Math.hypot(c.x - q[0], c.z - q[1]) > 1.1) && Math.hypot(q[0] - cx, q[1] - cz) < 3.6) { p = q; break; } } if (p) { const c = new Cow(slot.i, p[0], p[1], Math.atan2(cz - p[1], cx - p[0]), { scale: .27, water: .55, pres: .03, ataxia: 1, stand: .05 }); c.age = 0; c.full = rnd(.52, .68); c.mood = 'walk'; c.moodT = 40; Herd.cows[slot.i] = c; Herd.calfT = 26; Herd.events.push({ type: 'born', cow: c }); } }
  for (const c of A) c.step(dt, t, Herd, Herd.events);
};
Herd.nearest = function (x, z, max = 9) { let b = null, d = max; for (const c of Herd.alive()) { const r = Math.hypot(c.x - x, c.z - z); if (r < d && c.pres > .6) { d = r; b = c; } } return b; };
