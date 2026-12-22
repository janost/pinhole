'use strict';
// The herd: houses with stepping legs, the people running after them, crows, smoke, prints.
const BEAT = 60 / 126;           // footfalls land on the music's beat
const VIEW_D = 96;               // how far the painter stands from the square
const MID = 34;                  // the middle of the herd lies this far behind the square
const siteAxes = phi => ({ f: [Math.sin(phi), Math.cos(phi)], r: [-Math.cos(phi), Math.sin(phi)] });
const _o = [0, 0, 0], _p = [0, 0, 0];

class Sim {
  constructor(town, rnd) {
    this.r = rngFrom(1565); this.rnd = rnd; this.t = 0; this.events = []; this.nDyn = 0; this.nBlobs = 0; this.printAt = 0; this.nPrints = 0; this.printsDirty = true; this.shake = 0; this.dist = 0;
    this.houses = town.map((m, id) => ({
      ...m, id, x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, roll: 0, up: 0, upV: 0, upT: 0, sq: 1, sqV: 0, jx: 0, jv: 0, air: false, sx: 0, sz: 0, shx: 0, shz: 0, svx: 0, svz: 0, nudge: 0,
      period: m.beats * BEAT, off: this.r.pick([0, 0, .25, .5]), go: 0, lamp: 0, lampT: 0, sailA: this.r() * 6, sailV: .3, q: [0, 0, 0, 1], dust: 0, tint: this.r(), slot: { x: 0, z: 0, yaw: 0 }, sat: true, bare: 0,
      legs: m.hips.map((h, i) => ({ hx: h[0], hz: h[1], off: ((i % 2) * .5 + Math.floor(i / 2) * (m.hips.length > 5 ? .27 : .5)) % 1, x: 0, y: 0, z: 0, ax: 0, az: 0, ay: 0, sw: -1, seed: this.r() })),
      rad: { church: .46, hall: .46, barn: .34, mill: .36, row: .32, privy: .13, cote: .2 }[m.kind] || .26,
    }));
    this.people = []; for (let i = 0; i < 76; i++) this.people.push(this.newPerson(i));
    this.crows = []; for (let i = 0; i < 64; i++) this.crows.push({ x: 0, y: 40, z: 0, vx: 0, vy: 0, vz: 0, ph: this.r() * 6, R: this.r.range(18, 70), h: this.r.range(20, 46), w: this.r.range(.16, .34) * this.r.sign(), a: this.r() * 6, s: this.r(), perch: null });
    this.parts = []; this.treeCache = new Map(); this.herd = { x: 0, z: 0, th: 0, v: 0, vT: 0 }; this.mode = 'sit'; this.season = 0; this.wind = [.6, .3];
  }
  newPerson(i) {
    const r = this.r, dog = i % 9 === 8;
    return { i, dog, x: 0, z: 0, vx: 0, vz: 0, tx: 0, tz: 0, wait: r() * 5, ph: r(), s: r.range(.92, 1.14) * (i % 7 === 3 ? .72 : 1), wake: 0, seed: r(), skirt: r() < .4, sled: i % 11 === 2, lag: r.range(-1, 1), side: r.range(-1, 1), fell: 0, jump: 0,
      coat: r.pick([[.13, .11, .11], [.2, .14, .1], [.42, .15, .11], [.29, .23, .15], [.2, .25, .3], [.16, .13, .1], [.5, .33, .16]]), hat: r.pick([[.1, .09, .09], [.55, .16, .1], [.83, .79, .7], [.3, .2, .12], [.15, .18, .22]]) };
  }

  // ---- choosing ground and composing the town on it ------------------------------------------
  siteAt(cx, cz, phi) {
    const { f, r } = siteAxes(phi), ex = cx - f[0] * VIEW_D, ez = cz - f[1] * VIEW_D, gy = height(cx, cz), ey = Math.max(height(ex, ez) + 10, gy + 27);
    return { cx, cz, phi, f, r, ex, ey, ez, gy };
  }
  toWorld(s, x, z) { return [s.cx + s.r[0] * x + s.f[0] * z, s.cz + s.r[1] * x + s.f[1] * z]; }
  score(s) {
    let sc = 0, wetTown = 0, n = 0, pond = 0, m = 0, lo = 1e9, hi = -1e9;
    for (let z = -20; z <= 70; z += 15) for (let x = -30; x <= 30; x += 12) { const [wx, wz] = this.toWorld(s, x, z), h = height(wx, wz); n++; if (h <= WATER) wetTown++; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    for (let z = -35; z <= 60; z += 12) for (let x = 18; x <= 50; x += 8) { if (x > .36 * (z + VIEW_D)) continue; for (const q of [-1, 1]) { const [wx, wz] = this.toWorld(s, x * q, z); m++; if (isWater(wx, wz)) pond++; } }
    sc -= Math.max(0, wetTown / n - .12) * 14; const pf = pond / m; sc += Math.min(pf, .32) * 9 - Math.max(0, pf - .5) * 8; sc -= Math.max(0, hi - lo - 14) * .16;
    for (let z = -80; z < 40; z += 10) for (const x of [-12, 0, 12]) { const [wx, wz] = this.toWorld(s, x, z), line = mix(s.ey, s.gy + 1, (z + VIEW_D) / (VIEW_D + 40)); sc -= Math.max(0, height(wx, wz) - line + 1.5) * .9; }
    return sc;
  }
  findSite(cx, cz, phi, spread, turn, tries = 160) {
    let best = null, bs = -1e9;
    for (let i = 0; i < tries; i++) { const a = this.r() * TAU, d = Math.sqrt(this.r()) * spread, s = this.siteAt(cx + Math.cos(a) * d, cz + Math.sin(a) * d, phi + this.r.range(-turn, turn)), v = this.score(s) - d / spread * .6; if (v > bs) { bs = v; best = s; } }
    return best;
  }
  compose(site, first) {
    const order = this.houses.slice().sort((a, b) => b.R - a.R), done = [], flip = first ? 1 : this.r.sign();
    const fixed = { church: [-15 * flip, 34], hall: [11 * flip, 6] }; let mills = 0;
    for (const h of order) {
      let want = fixed[h.kind]; if (h.kind === 'mill') want = [[34 * flip, 62], [-37 * flip, 74]][mills++];
      if (!want) want = first ? [this.r.range(-34, 34), -22 + 100 * Math.pow(this.r(), .85)] : [clamp(-h.sx * this.r.range(.85, 1.2), -44, 44), clamp(MID - h.sz + this.r.range(-8, 8), -22, 84)];
      let ok = null, spread = 0, relax = 1;
      for (let k = 0; k < 260 && !ok; k++) {
        spread += .28; relax = k > 180 ? .8 : 1; const x = want[0] + this.r.range(-spread, spread), z = want[1] + this.r.range(-spread, spread) * .9;
        if (z < -26 || z > 96 || Math.abs(x) > .335 * (z + VIEW_D) + (z > 10 ? 6 : 0)) continue;
        if (h.kind !== 'hall' && Math.hypot((x - 9 * flip) / 1.25, z + 12) < 11 + h.R * .5) continue; // the square
        if (z < -4 && h.R > 6) continue;
        const [wx, wz] = this.toWorld(site, x, z); if (k < 200 && (isWater(wx, wz) || isWater(wx + h.R, wz) || isWater(wx - h.R, wz) || isWater(wx, wz + h.R) || isWater(wx, wz - h.R))) continue;
        if (done.some(o => Math.hypot(o[0] - x, o[1] - z) < (o[2] + h.R) * .84 * relax + .7)) continue;
        ok = [x, z];
      }
      ok ||= [want[0] + this.r.range(-20, 20), 100 + this.r() * 30]; done.push([ok[0], ok[1], h.R]);
      const [wx, wz] = this.toWorld(site, ok[0], ok[1]), face = Math.atan2(site.ex - wx, site.ez - wz);
      h.nx = ok[0]; h.nz = ok[1]; h.slot = { x: wx, z: wz, yaw: face + (h.R > 8 ? this.r.range(-.5, .5) + .35 * flip : this.r() < .24 ? this.r.sign() * this.r.range(.9, 1.5) : this.r.range(-.6, .6)) };
    }
    this.site = site; this.clearTrees(site); this.placePeopleHomes(site);
    const big = (x, z, s, k) => { let [wx, wz] = this.toWorld(site, x * flip, z); if (isWater(wx, wz)) [wx, wz] = this.toWorld(site, -x * flip, z); return { x: wx, z: wz, y: height(wx, wz) - .5, kind: k, s, yaw: this.r() * 6, seed: this.r(), bx: 0, bz: 0, vx: 0, vz: 0, fall: 0, grow: first ? 1 : 0, special: true, gone: isWater(wx, wz) }; };
    this.old = this.specials; this.specials = [big(-25.5, -31, 1.95, 0), big(-19, -20, 1.55, 1), big(-30, -10, 1.6, 0)];
  }
  settleNow() { for (const h of this.houses) { h.x = h.slot.x; h.z = h.slot.z; h.yaw = h.slot.yaw; h.sx = h.nx; h.sz = h.nz; h.y = this.ground(h); h.up = h.upT = 0; h.vx = h.vz = 0; h.sat = true; this.resetLegs(h); } this.herd.x = this.site.cx; this.herd.z = this.site.cz; this.herd.th = this.site.phi; for (const p of this.people) this.spawnPerson(p); }
  clearTrees(site) {
    const R = 9; for (let i = Math.floor((site.cx - 130) / TREE_CELL); i <= (site.cx + 130) / TREE_CELL; i++) for (let j = Math.floor((site.cz - 130) / TREE_CELL); j <= (site.cz + 130) / TREE_CELL; j++) {
      const t = this.tree(i, j); if (!t) continue; const dx = t.x - site.cx, dz = t.z - site.cz, x = dx * site.r[0] + dz * site.r[1], z = dx * site.f[0] + dz * site.f[1];
      if (z < 0 && z > -VIEW_D - 12 && Math.abs(x) < .5 * (z + VIEW_D) + 9) t.gone = true;
      else for (const h of this.houses) if (Math.hypot(h.slot.x - t.x, h.slot.z - t.z) < h.R + 1.4) { t.doom = true; break; }
    }
  }
  tree(i, j) { const k = i * 73856093 ^ j * 19349663; let t = this.treeCache.get(k); if (t === undefined) { t = treeAt(i, j); if (t) Object.assign(t, { bx: 0, bz: 0, vx: 0, vz: 0, fall: 0, grow: 1 }); if (this.treeCache.size > 60000) this.treeCache.clear(); this.treeCache.set(k, t); } return t; }

  ground(h) { const c = Math.cos(h.yaw), s = Math.sin(h.yaw), a = h.w * .35, b = h.d * .35; return (height(h.x + c * a + s * b, h.z - s * a + c * b) + height(h.x - c * a + s * b, h.z + s * a + c * b) + height(h.x + c * a - s * b, h.z - s * a - c * b) + height(h.x - c * a - s * b, h.z + s * a - c * b)) * .25; }
  resetLegs(h) { h.q = quatYPR(h.yaw, 0, 0); for (const l of h.legs) { qrot(h.q, l.hx * 1.1, 0, l.hz * 1.1, _o); l.x = h.x + _o[0]; l.z = h.z + _o[2]; l.y = height(l.x, l.z); l.sw = -1; } }

  // ---- calls from the director ----------------------------------------------------------------
  hut(n) { // first call: everyone flinches. second: they crouch on their piles and shake.
    for (const h of this.houses) { const d = Math.hypot(h.x - this.site.ex, h.z - this.site.ez); h.go = this.t + d * .0022 * (n === 1 ? 1 : .8) + this.r() * .12; h.act = n; }
    for (const p of this.people) p.jump = 1; this.startle(n === 1 ? .25 : .5);
  }
  hike() {
    const s = this.site; this.mode = 'run'; Object.assign(this.herd, { x: s.cx + s.f[0] * MID, z: s.cz + s.f[1] * MID, th: s.phi + Math.PI, v: 0, vT: 17 }); this.runT = 0; this.startle(1);
    for (const h of this.houses) { h.sx = -h.nx; h.sz = MID - h.nz; const d = Math.hypot(h.x - s.ex, h.z - s.ez); h.go = this.t + Math.max(0, (d - 70) * .011) + this.r() * .25; h.act = 3; h.sat = h.arrived = false; h.near = 0; }
    for (const p of this.people) { p.wake = this.t + this.r.range(.9, 3.2); p.jump = 1; }
  }
  settle(site) { this.mode = 'settle'; this.settleT = 0; this.compose(site, false); this.herd.vT = 12; for (const h of this.houses) h.arrived = false; }
  jump() { if (this.mode !== 'run') return false; let any = false; const f = siteAxes(this.herd.th).f; for (const h of this.houses) if (!h.air && h.up > .7) { const lead = (h.x - this.herd.x) * f[0] + (h.z - this.herd.z) * f[1]; h.jumpAt = this.t + clamp(.32 - lead * .006, 0, .8); any = true; } return any; }
  startle(k) { for (const c of this.crows) if (c.perch && this.r() < k) { c.perch = null; c.vy = this.r.range(7, 13); c.vx = this.r.range(-9, 9); c.vz = this.r.range(-9, 9); if (this.r() < .3) this.events.push({ type: 'caw', x: c.x, y: c.y, z: c.z }); } }
  surface(x, z) { if (isWater(x, z)) return SEASONS[this.season].snow > .5 ? 'ice' : 'water'; const s = SEASONS[this.season]; return s.snow > .5 ? 'snow' : s.wheat > .5 ? 'corn' : 'mud'; }

  step(dt) {
    this.t += dt; const { t, herd } = this, S = SEASONS[this.season]; this.shake *= Math.exp(-dt * 5);
    if (this.mode !== 'sit') {
      this.runT += dt; herd.v += clamp(herd.vT - herd.v, -9 * dt, 11 * dt); const f = siteAxes(herd.th).f; herd.x += f[0] * herd.v * dt; herd.z += f[1] * herd.v * dt; this.dist += herd.v * dt;
      if (this.mode === 'settle') { this.settleT += dt; if (this.settleT > 3) for (const t of this.specials) t.grow = Math.min(1, t.grow + dt * .3); const dx = this.site.cx + this.site.f[0] * MID - herd.x, dz = this.site.cz + this.site.f[1] * MID - herd.z, d = Math.hypot(dx, dz); herd.th += clamp(angDiff(Math.atan2(dx, dz), herd.th), -1.6 * dt, 1.6 * dt) * smooth(4, 30, d); herd.vT = Math.min(13.5, d * .55); if (d < 3) herd.vT = 0; }
    }
    for (const h of this.houses) this.stepHouse(h, dt, S);
    this.separate(dt); for (const p of this.people) this.stepPerson(p, dt, S); this.stepCrows(dt); this.stepParts(dt); this.stepTrees(dt);
    if (this.mode === 'settle' && this.houses.every(h => h.arrived && h.up < .02 && Math.abs(h.upV) < .05)) { this.mode = 'sit'; for (const h of this.houses) { h.sx = h.nx; h.sz = h.nz; h.sat = true; } }
  }

  stepHouse(h, dt, S) {
    const { t, herd } = this, moving = this.mode !== 'sit' && t > h.go; let tx, tz, dvx = 0, dvz = 0, wantYaw = h.yaw, up = 0;
    if (h.act === 1 && t > h.go) { h.upV += 3.4; h.act = 0; h.lampT = 1; h.svx += this.r.range(-3, 3); h.svz += this.r.range(-3, 3); this.fallDust(h, 5); this.events.push({ type: 'creak', x: h.x, y: h.y, z: h.z, w: h.R }); }
    if (h.act === 2 && t > h.go) { h.act = 0; h.crouch = true; h.svx += this.r.range(-3, 3); this.fallDust(h, 9); this.events.push({ type: 'rise', x: h.x, y: h.y, z: h.z, w: h.R }); }
    if (h.act === 3 && t > h.go) { h.act = 0; h.crouch = false; h.upV += 3; h.bare = 0; this.fallDust(h, 16); this.events.push({ type: 'rise', x: h.x, y: h.y, z: h.z, w: h.R }); }
    if (h.crouch) { up = .3 + .025 * Math.sin(t * 31 + h.id) + .04 * Math.sin(t * 5 + h.id * 2); }
    if (moving && h.act !== 3) {
      up = 1; const ax = siteAxes(herd.th);
      if (this.mode === 'run') { const o = smooth(5, 13, this.runT), sl = mix(.9, 1.4, o) + .13 * Math.sin(t * .5 + h.id * 1.7), sw = mix(1.28, 1.36, o) + .08 * Math.sin(t * .37 + h.id * 2.3); tx = herd.x + ax.r[0] * h.sx * sw + ax.f[0] * h.sz * sl; tz = herd.z + ax.r[1] * h.sx * sw + ax.f[1] * h.sz * sl; dvx = ax.f[0] * herd.v + (tx - h.x) * .7; dvz = ax.f[1] * herd.v + (tz - h.z) * .7; const m = Math.hypot(dvx, dvz), mx = herd.v * 1.4 + 3; if (m > mx) { dvx *= mx / m; dvz *= mx / m; } }
      else { const dx = h.slot.x - h.x, dz = h.slot.z - h.z, d = Math.hypot(dx, dz); const v = Math.min(15, d * 1.3); if (d > .25) { dvx = dx / d * v; dvz = dz / d * v; } if (d < 2.2) { wantYaw = h.slot.yaw; h.near = (h.near || 0) + dt; } else h.near = 0; if ((d < .7 || h.near > 3.5) && Math.abs(angDiff(h.slot.yaw, h.yaw)) < .12) h.arrived = true; }
      if (h.arrived) { up = 0; dvx = dvz = 0; wantYaw = h.slot.yaw; h.vx *= Math.exp(-dt * 6); h.vz *= Math.exp(-dt * 6); }
    }
    const acc = h.R > 8 ? 9 : 17, ax0 = clamp(dvx - h.vx, -acc * dt, acc * dt), az0 = clamp(dvz - h.vz, -acc * dt, acc * dt); h.vx += ax0; h.vz += az0; h.x += h.vx * dt; h.z += h.vz * dt; const sp = Math.hypot(h.vx, h.vz);
    if (moving && !h.arrived && sp > 1.5 && !(h.near > 0)) wantYaw = Math.atan2(h.vx, h.vz) + Math.sin(t * 1.1 + h.id) * .06;
    const dy = angDiff(wantYaw, h.yaw), yr = (h.R > 8 ? 1.5 : 3) * dt; const turn = clamp(dy * 5 * dt, -yr, yr); h.yaw += turn;
    // spring legs
    const k = h.R > 8 ? 46 : 70, c = h.R > 8 ? 8.5 : 9; h.upV += ((up + (h.nudge * .16) - h.up) * k - h.upV * c) * dt; h.up += h.upV * dt; if (h.up < -.02) { h.up = -.02; if (h.upV < -1.2) { this.thump(h, .8); this.fallDust(h, 6); } h.upV *= -.25; }
    h.nudge *= Math.exp(-dt * 3.2);
    // leap
    if (h.jumpAt && t > h.jumpAt) { h.jumpAt = 0; h.jv = Math.max(7.4, 9.8 - h.R * .14); h.air = true; h.sqV += 4; this.events.push({ type: 'leap', x: h.x, y: h.y, z: h.z, w: h.R }); }
    if (h.air) { h.jv -= 15 * dt; h.jx += h.jv * dt; if (h.jx <= 0 && h.jv < 0) { h.jx = 0; h.air = false; h.sqV -= 5.5; h.svx += h.vx * .12; h.svz += h.vz * .12; this.thump(h, 1); for (const l of h.legs) { l.sw = -1; this.rest(h, l, 0); l.x = _p[0]; l.z = _p[2]; l.y = height(l.x, l.z); this.print(h, l, 1); } } }
    h.sqV += ((1 - h.sq) * 190 - h.sqV * 9) * dt; h.sq = clamp(h.sq + h.sqV * dt, .62, 1.35);
    // whip of the upper storeys, in the house's own frame
    const cy = Math.cos(h.yaw), sy = Math.sin(h.yaw), alx = (ax0 * cy - az0 * sy) / dt, alz = (ax0 * sy + az0 * cy) / dt, soft = h.R > 8 ? .55 : 1;
    h.svx += (-h.shx * 62 - h.svx * 4.2 - alx * .55 * soft - turn / dt * sp * .12) * dt; h.svz += (-h.shz * 62 - h.svz * 4.2 - alz * .4 * soft) * dt; h.shx = clamp(h.shx + h.svx * dt, -.6, .6); h.shz = clamp(h.shz + h.svz * dt, -.6, .6);
    const ph = t / h.period + h.off, gait = clamp(sp / 9, 0, 1) * clamp(h.up, 0, 1), bob = Math.abs(Math.sin(ph * TAU)) * .1 * gait * h.H, g = this.ground(h); h.g = g;
    h.y = mix(h.y, g, h.sat ? 1 : 1 - Math.exp(-dt * 14)); 
    let over = 0; if (this.over) { const d = Math.hypot(h.x - this.over[0], h.z - this.over[2]); over = smooth(h.R + 9, h.R + 2, d) * Math.max(0, 4.6 - h.H); } h.lift = mix(h.lift || 0, over, 1 - Math.exp(-dt * 7)); // hitch up the skirts over the painter's head
    h.by = h.y + Math.max(0, h.up) * (h.H + .9) + bob + h.jx + h.lift;
    const pr = clamp(h.up, 0, 1), e = 2.2, slope = (height(h.x + sy * e, h.z + cy * e) - height(h.x - sy * e, h.z - cy * e)) / (2 * e);
    h.pitch = mix(h.pitch, pr * (-slope * .6 + sp * .006 - alz * .004) + (h.air ? -h.jv * .018 : 0), 1 - Math.exp(-dt * 9)); h.roll = pr * Math.sin(ph * TAU + .6) * .035 * gait + (h.crouch ? Math.sin(t * 27 + h.id * 3) * .008 : 0);
    h.q = quatYPR(h.yaw, h.pitch, h.roll);
    h.lamp += clamp(h.lampT - h.lamp, -dt * .7, dt * 2.5); if (this.mode === 'sit' && !h.crouch) h.lampT = S.lamps;
    h.sailV += ((sp * .22 + .25 + Math.hypot(...this.wind) * .2) - h.sailV) * dt; h.sailA += h.sailV * dt; h.bare = Math.min(.55, h.bare + (moving ? dt * .06 : -dt * .02)); if (h.bare < 0) h.bare = 0;
    this.gait(h, ph, dt, sp, S);
    if (h.smoke.length && this.parts.length < 1500 && this.r() < dt * (sp > 3 ? 7 : 2.3)) { const m = this.r.pick(h.smoke); qrot(h.q, m[0], m[1] * h.sq, m[2], _o); this.parts.push({ k: 0, x: h.x + _o[0], y: h.by + _o[1], z: h.z + _o[2], vx: h.vx * .3 + this.r.range(-.3, .3), vy: this.r.range(1.3, 2.2), vz: h.vz * .3 + this.r.range(-.3, .3), life: 0, max: sp > 3 ? 3.4 : 6.5, w: .2, s: this.r(), tone: this.r.range(.75, 1) }); }
  }
  rest(h, l, lead) { qrot(h.q, l.hx * 1.16, 0, l.hz * 1.16, _p); _p[0] += h.x + h.vx * lead; _p[2] += h.z + h.vz * lead; return _p; }
  gait(h, ph, dt, sp, S) {
    const SW = .42; h.speed = sp; const active = h.up > .22;
    for (const l of h.legs) {
      if (h.air) { this.rest(h, l, -.08); const k = 1 - Math.exp(-dt * 13); l.x = mix(l.x, _p[0], k); l.z = mix(l.z, _p[2], k); l.y = mix(l.y, h.by - h.H * .72, k); l.sw = -1; continue; }
      if (!active) { if (h.up < .03) { this.rest(h, l, 0); l.x = _p[0]; l.z = _p[2]; l.y = height(l.x, l.z); } l.sw = -1; continue; }
      const p = (ph + l.off) % 1, ice = S.snow > .5 && isWater(l.x, l.z) && sp > 4;
      if (l.sw < 0 && p < SW * .5) { this.rest(h, l, 0); const off = Math.hypot(_p[0] - l.x, _p[2] - l.z); if (off > (sp > 1 ? .25 : .5) || off > h.H) { l.ax = l.x; l.az = l.z; l.ay = l.y; l.sw = p; } }
      if (l.sw >= 0) {
        const u = clamp((p - l.sw) / (SW - l.sw), 0, 1), done = p >= SW || p < l.sw - .01; this.rest(h, l, h.period * ((1 - SW) * .5 + (1 - u) * SW * .5)); const e = done ? 1 : u * u * (3 - 2 * u);
        l.x = mix(l.ax, _p[0], e); l.z = mix(l.az, _p[2], e); const gy = height(l.x, l.z); l.y = mix(l.ay, gy, e) + Math.sin(Math.min(u, 1) * Math.PI) * h.H * mix(.16, .4, clamp(sp / 12, 0, 1));
        if (done) { l.y = gy; l.sw = -1; this.print(h, l, clamp(sp / 12, .25, 1)); }
      } else if (ice) { l.x += h.vx * dt * .8; l.z += h.vz * dt * .8; if (this.r() < dt * 9) this.scratch(l, h); }
    }
  }
  separate(dt) {
    const H = this.houses, n = H.length;
    if (this.mode === 'sit') return;
    if (this.part) { // go round the painter, not through him
      const { f, r } = siteAxes(this.herd.th); for (const h of H) { if (h.arrived) continue; const dx = h.x - this.part[0], dz = h.z - this.part[2], a = dx * f[0] + dz * f[1], b = dx * r[0] + dz * r[1], R = Math.min(h.w, 12) * .5 + 5; if (a < h.R && a > -60 && Math.abs(b) < R) { const k = (b < 0 ? -1 : 1) * (R - Math.abs(b)) * Math.min(1, dt * (a > -24 ? 6 : 2.4)); h.x += r[0] * k; h.z += r[1] * k; } }
    }
    if (this.mode === 'settle' && this.settleT > 7) return; // no more after-you: everyone just squeezes past
    for (let i = 0; i < n; i++) { const a = H[i]; if (a.arrived) continue; for (let j = 0; j < n; j++) { if (i === j) continue; const b = H[j]; if (j < i && !b.arrived) continue; const dx = a.x - b.x, dz = a.z - b.z, R = (a.R + b.R) * (b.arrived && this.mode === 'settle' ? .62 : .92) + .5, d2 = dx * dx + dz * dz; if (d2 > R * R || d2 < 1e-4) continue; const d = Math.sqrt(d2), k = (R - d) / d * Math.min(1, dt * 5), wa = b.arrived ? 1 : b.R / (a.R + b.R), wb = b.arrived ? 0 : 1 - wa; a.x += dx * k * wa; a.z += dz * k * wa; b.x -= dx * k * wb; b.z -= dz * k * wb; }
}
  }

  // ---- marks and mess -------------------------------------------------------------------------
  print(h, l, k) {
    const surf = this.surface(l.x, l.z), d = this.rnd.prints, rr = h.rad * 1.9 + .12, c = Math.cos(h.yaw), s = Math.sin(h.yaw); const S = SEASONS[this.season];
    const put = (x, z, w, L, tone) => { const i = this.printAt * 16; d.set([x, height(x, z) + .03, z, w, s * L, 0, c * L, this.r(), 0, 1, 0, MAT.PRINT, tone, 0, 0, -1], i); this.printAt = (this.printAt + 1) % PRINT_MAX; this.nPrints = Math.min(PRINT_MAX, this.nPrints + 1); this.printsDirty = true; };
    if (surf !== 'water') { put(l.x, l.z, rr * .8, rr * 1.15, 0); if (surf === 'snow' || surf === 'mud') put(l.x - S.dir[0] * rr * .9, l.z - S.dir[2] * rr * .9, rr * .3, rr * .8, 1); }
    this.events.push({ type: 'step', x: l.x, y: l.y, z: l.z, w: h.R, surf, k });
    const n = Math.round(clamp(h.rad * 14 * k, 1, 7)); if (this.parts.length < 1700) for (let i = 0; i < n; i++) { const a = this.r() * TAU, v = this.r.range(.8, 2.6) * (.6 + h.rad); this.parts.push({ k: surf === 'water' ? 2 : 1, surf, x: l.x + Math.cos(a) * rr * .6, y: l.y + .1, z: l.z + Math.sin(a) * rr * .6, vx: Math.cos(a) * v + h.vx * .22, vy: this.r.range(1.6, 4.4) * (.5 + k * .6), vz: Math.sin(a) * v + h.vz * .22, life: 0, max: 1.1, w: this.r.range(.05, .13) * (surf === 'water' ? 1.1 : 1), s: this.r(), tone: this.r() }); }
    if (this.eye) { const dd = Math.hypot(l.x - this.eye[0], l.z - this.eye[2]); this.shake = Math.min(1, this.shake + h.rad * k * 1.1 / (1 + dd * .16)); }
  }
  scratch(l, h) { const i = this.printAt * 16, s = Math.hypot(h.vx, h.vz) || 1; this.rnd.prints.set([l.x, WATER + .04, l.z, .05, h.vx / s * 1.1, 0, h.vz / s * 1.1, this.r(), 0, 1, 0, MAT.PRINT, 1, 0, 0, -1], i); this.printAt = (this.printAt + 1) % PRINT_MAX; this.nPrints = Math.min(PRINT_MAX, this.nPrints + 1); this.printsDirty = true; }
  thump(h, k) { this.events.push({ type: 'thump', x: h.x, y: h.y, z: h.z, w: h.R, k }); const surf = this.surface(h.x, h.z); if (this.parts.length < 1500) for (let i = 0; i < 12; i++) { const a = this.r() * TAU, R = h.R * .8; this.parts.push({ k: surf === 'water' ? 2 : 1, surf, x: h.x + Math.cos(a) * R, y: h.y + .2, z: h.z + Math.sin(a) * R, vx: Math.cos(a) * 4, vy: this.r.range(1.5, 4), vz: Math.sin(a) * 4, life: 0, max: 1.2, w: this.r.range(.1, .24), s: this.r(), tone: this.r() }); } if (this.eye) this.shake = Math.min(1, this.shake + .5 * k * h.R / 8 / (1 + Math.hypot(h.x - this.eye[0], h.z - this.eye[2]) * .05)); }
  fallDust(h, n) { const snow = SEASONS[this.season].snow > .5; for (let i = 0; i < n * 1.6; i++) { qrot(h.q, this.r.range(-.5, .5) * h.w, 0, this.r.range(-.5, .5) * h.d, _o); this.parts.push({ k: 1, surf: snow ? 'snow' : 'mud', x: h.x + _o[0], y: h.y + this.r.range(.3, 1) * Math.min(h.top, 12), z: h.z + _o[2], vx: _o[0] * .5, vy: this.r.range(-.5, 2), vz: _o[2] * .5, life: 0, max: 1.8, w: this.r.range(.08, .22), s: this.r(), tone: this.r() }); } }
  stepParts(dt) {
    const w = this.wind; let j = 0;
    for (const p of this.parts) { p.life += dt; if (p.life > p.max) continue; if (p.k === 0) { p.vx += (w[0] * 1.6 - p.vx) * dt * .9; p.vz += (w[1] * 1.6 - p.vz) * dt * .9; p.vy *= Math.exp(-dt * .25); } else p.vy -= 9.5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.k && p.vy < 0 && p.y < height(p.x, p.z)) continue; this.parts[j++] = p; }
    this.parts.length = j;
  }

  // ---- householders ---------------------------------------------------------------------------
  placePeopleHomes(site) {
    this.spots = []; const ice = SEASONS[this.nextSeason ?? this.season].snow > .5;
    for (let k = 0; k < 900 && this.spots.length < 90; k++) { const z = -26 + 80 * Math.pow(this.r(), 1.4), x = this.r.range(-1, 1) * (.3 * (z + VIEW_D)), [wx, wz] = this.toWorld(site, x, z), wet = isWater(wx, wz); if (wet && !ice) continue; if (!wet && this.houses.some(h => Math.hypot(h.slot.x - wx, h.slot.z - wz) < h.R + .6)) continue; if (!wet && ice && this.r() < .35) continue; this.spots.push([wx, wz, wet]); }
    if (!this.spots.length) this.spots.push([site.cx, site.cz, false]);
  }
  spawnPerson(p) { const s = this.r.pick(this.spots); p.x = s[0]; p.z = s[1]; p.tx = s[0]; p.tz = s[1]; p.vx = p.vz = 0; p.state = 'idle'; }
  stepPerson(p, dt, S) {
    const { t, herd } = this; p.jump = Math.max(0, p.jump - dt * 1.7); p.fell = Math.max(0, p.fell - dt); const onIce = S.snow > .5 && isWater(p.x, p.z); let vx = 0, vz = 0;
    if (this.mode === 'sit') {
      p.panic = Math.max(0, (p.panic || 0) - dt); const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz), far = d > 14; if (d < 1 || (p.wait -= dt) < -14) { if (p.wait < 0) { p.wait = this.r.range(1, 7); const near = this.spots.filter(s => Math.hypot(s[0] - p.x, s[1] - p.z) < 22 && (!onIce || s[2] || this.r() < .1)); const s = this.r.pick(near.length ? near : this.spots); p.tx = s[0]; p.tz = s[1]; } } else { p.far = far; const v = far ? 10 : onIce ? 3.4 : p.dog ? 3 : 1.15; vx = dx / d * v; vz = dz / d * v; }
    } else if (t > p.wake) {
      p.panic = 1; const ax = siteAxes(herd.th); let tx, tz;
      if (this.mode === 'run') { const back = -78 - 20 * p.lag - (p.dog ? -22 : 0); tx = herd.x + ax.f[0] * back + ax.r[0] * p.side * 38; tz = herd.z + ax.f[1] * back + ax.r[1] * p.side * 38; } else { if (!p.sp || p.spSite !== this.site) { p.sp = this.r.pick(this.spots); p.spSite = this.site; } tx = p.sp[0]; tz = p.sp[1]; p.tx = tx; p.tz = tz; }
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), v = Math.min(this.mode === 'run' ? 19 : 14, d * .9); if (d > .4) { vx = dx / d * v; vz = dz / d * v; }
      if (!p.dog && !p.fell && this.r() < dt * .03) p.fell = 1.1; if (p.fell > .2) { vx *= .3; vz *= .3; }
    }
    const k = 1 - Math.exp(-dt * (onIce ? 1.4 : 5)); p.vx += (vx - p.vx) * k; p.vz += (vz - p.vz) * k;
    if (this.mode === 'sit' && !p.far) for (const h of this.houses) { const dx = p.x - h.x, dz = p.z - h.z, R = h.R * .72 + .4; if (h.up < .3 && Math.abs(dx) < R && Math.abs(dz) < R) { const d = Math.hypot(dx, dz) || 1; if (d < R) { p.x += dx / d * (R - d) * .2; p.z += dz / d * (R - d) * .2; } } }
    p.x += p.vx * dt; p.z += p.vz * dt; const sp = Math.hypot(p.vx, p.vz); p.ph += dt * (onIce ? .7 : Math.min(3.6, .9 + sp * .28)) * (sp > .3 ? 1 : 0); if (sp > .3) p.yaw = Math.atan2(p.vx, p.vz); p.ice = onIce; p.sp2 = sp;
  }
  stepCrows(dt) {
    const c0 = this.mode === 'sit' ? [this.site.cx, this.site.cz] : [this.herd.x, this.herd.z], gy = height(c0[0], c0[1]), hv = this.mode === 'sit' ? 0 : this.herd.v, f = siteAxes(this.herd.th).f;
    for (const c of this.crows) {
      if (c.perch) { const p = c.perch; c.x = p.x; c.y = p.y; c.z = p.z; if (p.h && p.h.up > .12) { c.perch = null; c.vy = 8; } continue; }
      c.a += c.w * dt; const R = c.R * (1 + .25 * Math.sin(this.t * .13 + c.ph)), near = c.s < .16 && this.mode === 'sit'; let tx = c0[0] + Math.cos(c.a) * R, tz = c0[1] + Math.sin(c.a) * R * .8, ty = gy + c.h + 4 * Math.sin(this.t * .4 + c.ph);
      if (near) { const s = this.site, a = c.a * 1.6; tx = s.ex + s.f[0] * (50 + 16 * Math.sin(a)) + s.r[0] * 34 * Math.cos(a); tz = s.ez + s.f[1] * (50 + 16 * Math.sin(a)) + s.r[1] * 34 * Math.cos(a); ty = s.ey - 5 + 7 * Math.sin(a * 1.7 + c.ph); }
      const ax = (tx - c.x) * .8 - (c.vx - f[0] * hv) * 1.1 + Math.sin(this.t * 1.3 + c.ph * 9) * 3, ay = (ty - c.y) * .9 - c.vy * 1.3, az = (tz - c.z) * .8 - (c.vz - f[1] * hv) * 1.1 + Math.cos(this.t * 1.1 + c.ph * 7) * 3; if (this.eye) { const ex = c.x - this.eye[0], ey = c.y - this.eye[1], ez = c.z - this.eye[2], d = Math.hypot(ex, ey, ez); c.far = d; if (d < 34) { const k = (34 - d) * 2.2 / (d + .1); c.vx += ex * k * dt; c.vy += (Math.abs(ey) + 4) * k * dt; c.vz += ez * k * dt; } } const m = Math.hypot(ax, ay, az), q = m > 26 ? 26 / m : 1;
      c.vx += ax * q * dt; c.vy += ay * q * dt; c.vz += az * q * dt; c.x += c.vx * dt; c.y = Math.max(c.y + c.vy * dt, height(c.x, c.z) + 2); c.z += c.vz * dt; c.flap = (c.flap || c.ph) + dt * (9 + clamp(c.vy, 0, 6) * 1.6);
    }
  }
  perchCrows() { // on ridges and treetops, for the still picture
    const roofs = this.houses.filter(h => h.top > 6 && h.kind !== 'mill'); for (const c of this.crows) { if (c.s > .55) { if (this.r() < .55) { const h = this.r.pick(roofs), along = h.kind === 'church' ? 0 : this.r.range(-.35, .35); c.perch = { x: h.x + Math.sin(h.yaw) * along * h.d, y: h.y + Math.min(h.top, h.kind === 'church' ? 14.4 : h.top) + .35, z: h.z + Math.cos(h.yaw) * along * h.d, h }; if (h.kind === 'church' || h.kind === 'hall') c.perch = null; } else { const t = this.r.pick(this.specials), k = TREES[t.kind].strokes[Math.floor(this.r.range(8, 46))][0], cy = Math.cos(t.yaw), sy = Math.sin(t.yaw); c.perch = { x: t.x + (cy * k.p[0] - sy * k.p[2]) * t.s, y: t.y + (k.p[1] + k.t[1]) * t.s + .2, z: t.z + (sy * k.p[0] + cy * k.p[2]) * t.s }; } } if (c.perch) Object.assign(c, { x: c.perch.x, y: c.perch.y, z: c.perch.z, vx: 0, vy: 0, vz: 0 }); }
  }
  stepTrees(dt) {
    const near = this.nearTrees; if (!near) return;
    for (const t of near) {
      let fx = 0, fz = 0; if (t.doom && this.mode !== 'run') t.fall += (1 - t.fall) * Math.min(1, dt * (this.mode === 'sit' ? 9 : 1.6));
      if (this.mode !== 'sit' && Math.hypot(t.x - this.herd.x, t.z - this.herd.z) < 130) for (const h of this.houses) { const dx = t.x - h.x, dz = t.z - h.z, R = h.R + 1.8, d2 = dx * dx + dz * dz; if (d2 < R * R && h.up > .3) { const d = Math.sqrt(d2) || 1, k = (1 - d / R) * 46; fx += dx / d * k + h.vx * .9; fz += dz / d * k + h.vz * .9; } }
      t.vx += (fx * .1 - t.bx * 30 - t.vx * 2.6) * dt; t.vz += (fz * .1 - t.bz * 30 - t.vz * 2.6) * dt; t.bx = clamp(t.bx + t.vx * dt, -.62, .62); t.bz = clamp(t.bz + t.vz * dt, -.62, .62);
    }
  }

  // Poke the house nearest the pointer's spot on the ground.
  poke(x, z) { let best = null, bd = 6; for (const h of this.houses) { const d = Math.hypot(h.x - x, h.z - z) - h.R * .6; if (d < bd) { bd = d; best = h; } } if (best && best !== this.poked && best.up < .2) { best.nudge = Math.min(1.1, best.nudge + .9); best.svx += this.r.range(-2.4, 2.4); best.svz += this.r.range(-1.5, 1.5); best.lampT = 1; this.events.push({ type: 'creak', x: best.x, y: best.y, z: best.z, w: best.R }); this.fallDust(best, 3); } this.poked = best; }

  // ---- hand everything to the renderer ---------------------------------------------------------
  write(cam) {
    const D = this.rnd.dyn, H = this.rnd.houseData; let n = 0; const S = SEASONS[this.season], ey = cam.eye;
    const put = (x, y, z, w, tx, ty, tz, seed, nx, ny, nz, mat, r, g, b) => { if (n >= DYN_MAX) return; const i = n++ * 16; D[i] = x; D[i + 1] = y; D[i + 2] = z; D[i + 3] = w; D[i + 4] = tx; D[i + 5] = ty; D[i + 6] = tz; D[i + 7] = seed; D[i + 8] = nx; D[i + 9] = ny; D[i + 10] = nz; D[i + 11] = mat; D[i + 12] = r; D[i + 13] = g; D[i + 14] = b; D[i + 15] = -1; };
    const seg = (a, b, w, seed, mat, c, k = 1) => put((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, w, (b[0] - a[0]) / 2 * k, (b[1] - a[1]) / 2 * k, (b[2] - a[2]) / 2 * k, seed, 0, .3, 1, mat, c[0], c[1], c[2]);
    const now = new Date(), mins = now.getMinutes() + now.getSeconds() / 60, hrs = now.getHours() % 12 + mins / 60;
    for (const h of this.houses) {
      const i = h.id * 20; H[i] = h.x; H[i + 1] = h.by ?? h.y; H[i + 2] = h.z; H[i + 3] = h.sq; H[i + 4] = h.q[0]; H[i + 5] = h.q[1]; H[i + 6] = h.q[2]; H[i + 7] = h.q[3]; H[i + 8] = h.shx; H[i + 9] = h.shz; H[i + 10] = h.sailA; H[i + 11] = h.lamp; H[i + 12] = -mins / 60 * TAU; H[i + 13] = -hrs / 12 * TAU; H[i + 14] = h.tint; H[i + 15] = h.bare;
      const hub = h.hub || h.clock; if (hub) { H[i + 16] = hub[0]; H[i + 17] = hub[1]; H[i + 18] = hub[2]; }
      if (h.up < .03) continue;
      for (const l of h.legs) {
        qrot(h.q, l.hx, BASE + .1, l.hz, _o); const a = [h.x + _o[0], h.by + _o[1], h.z + _o[2]], b = [l.x, l.y, l.z], d = V.sub(b, a), L = V.len(d) || .01, seglen = h.H * .6, hg = Math.sqrt(Math.max(.02, seglen * seglen - L * L / 4));
        const ox = _o[0], oz = _o[2], om = Math.hypot(ox, oz) || 1, sp = Math.hypot(h.vx, h.vz) || 1; let kn = V.norm([ox / om * .8 + h.vx / sp * .55, .55, oz / om * .8 + h.vz / sp * .55]); const dn = V.mul(d, 1 / L); kn = V.norm(V.mad(kn, dn, -V.dot(kn, dn))); const m = V.mad(V.mix(a, b, .5), kn, hg);
        const R = h.rad, c1 = [.27, .2, .14], c2 = [.2, .145, .105], sx = S.dir[0] * R * .45, sz = S.dir[2] * R * .45, near = Math.hypot(h.x - ey[0], h.z - ey[2]) < 90;
        seg(a, m, R, l.seed, MAT.POLE, c1); seg(m, b, R * .86, l.seed * .7 + .1, MAT.POLE, c2);
        if (near) { const s = [sx, 0, sz]; seg(V.add(a, s), V.add(m, s), R * .34, l.seed * .5 + .2, MAT.POLE, [.5, .39, .27], .9); seg(V.add(m, s), V.add(b, s), R * .3, l.seed * .3 + .4, MAT.POLE, [.42, .32, .22], .9); seg(V.add(m, [0, R * .5, 0]), V.add(m, [0, -R * .5, 0]), R * 1.2, l.seed * .9, MAT.POLE, [.14, .11, .09]); }
        put(b[0], b[1] + R * .4, b[2], R * .8, Math.sin(h.yaw) * R * 1.3, 0, Math.cos(h.yaw) * R * 1.3, l.seed * .6 + .3, 0, 1, 0, MAT.POLE, .13, .1, .08);
      }
    }
    for (const p of this.people) {
      const g = height(p.x, p.z), dd = Math.hypot(p.x - ey[0], p.z - ey[2]); if (dd > 330) continue; const k = p.s * 1.12, sy = Math.sin(p.yaw || 0), cy = Math.cos(p.yaw || 0), a = p.ph * TAU, run = clamp(p.sp2 / 6, 0, 1), sd = p.seed, hop = p.jump > 0 ? Math.sin(p.jump * Math.PI) * .7 : 0;
      const at = (r, u, f) => [p.x + (-cy * r + sy * f) * k, g + u * k + hop, p.z + (sy * r + cy * f) * k];
      if (p.dog) { const c = p.coat, b = Math.abs(Math.sin(a)) * .12 * run, d = at; seg(d(0, .42 + b, -.34), d(0, .46 + b, .3), .13, sd, 6, c); seg(d(0, .5 + b, .3), d(0, .62 + b, .52), .1, sd * .7, 6, c); seg(d(0, .5 + b, -.34), d(0, .78 + b, -.55), .04, sd * .4, 6, c); for (const s of [-1, 1]) { seg(d(s * .08, .36 + b, .22), d(s * .08, 0, .22 + Math.sin(a + s * .4) * .34 * run), .045, sd * .3, 6, c); seg(d(s * .08, .36 + b, -.26), d(s * .08, 0, -.26 - Math.sin(a + s * .4) * .34 * run), .045, sd * .2, 6, c); } continue; }
      if (p.fell > .15) { seg(at(0, .16, -.5), at(0, .2, .5), .22, sd, 6, p.coat); seg(at(0, .2, .55), at(0, .2, .75), .13, sd * .5, 6, [.8, .6, .46]); for (const s of [-1, 1]) { seg(at(s * .15, .2, -.5), at(s * .3, .55 + .2 * Math.sin(this.t * 14 + s), -.95), .07, sd * .4, 6, [.14, .11, .1]); seg(at(s * .2, .2, .3), at(s * .6, .3, .7), .06, sd * .3, 6, p.coat); } continue; }
      const lean = p.ice ? .22 : run * .24, sw = p.ice ? Math.sin(a) * .28 : Math.sin(a) * (.12 + run * .42), bob = Math.abs(Math.cos(a)) * .07 * run, dark = [.13, .1, .09];
      for (const s of [-1, 1]) seg(at(s * .08, .84 + bob, 0), at(s * (p.ice ? .2 : .1), .02 + Math.max(0, s * Math.cos(a)) * .3 * run, s * sw), .075, sd * (s > 0 ? .3 : .6), 6, dark);
      if (p.skirt) { seg(at(0, .3 + bob, sw * .15), at(0, .95 + bob, lean * .35), .27, sd * .77, 6, p.coat); seg(at(0, .5 + bob, .13), at(0, .95 + bob, .16 + lean * .3), .15, sd * .27, 6, [.88, .85, .77]); }
      seg(at(0, .78 + bob, 0), at(0, 1.42 + bob, lean), .215, sd, 6, p.coat); seg(at(0, 1.5 + bob, lean * 1.1), at(0, 1.68 + bob, lean * 1.25), .115, sd * .5, 6, [.82, .62, .48]); seg(at(-.12, 1.74 + bob, lean * 1.3 - .03), at(.12, 1.74 + bob, lean * 1.3 - .03), .1, sd * .9, 6, p.hat);
      const up = p.panic || p.jump > 0 ? 1 : 0; for (const s of [-1, 1]) seg(at(s * .2, 1.34 + bob, lean * .9), up && (s > 0 || sd > .4) ? at(s * (.36 + .1 * Math.sin(this.t * 11 + sd * 9)), 1.92 + bob + .1 * Math.sin(this.t * 13 + s + sd * 20), lean + .1) : at(s * .28, .86 + bob, lean * .5 - s * sw * .8), .062, sd * (s > 0 ? .8 : .45), 6, p.coat);
      if (S.night > .5 && p.i % 3 === 0) { const h = up ? at(.5, 1.95 + bob, lean + .1) : at(.36, .72 + bob, lean * .5); seg(V.add(h, [0, .12, 0]), V.add(h, [0, -.12, 0]), .11, sd * .33, MAT.GLOW, [1, .78, .34]); }
      if (p.sled && !p.panic) { seg(at(0, .22, -1.9), at(0, .22, -.95), .2, sd * .37, 6, [.4, .27, .17]); seg(at(0, .42, -1.7), at(0, .42, -1.15), .2, sd * .17, 6, [.55, .43, .25]); seg(at(0, .25, -.95), at(0, .8, -.1), .02, sd * .57, 6, dark); }
    }
    for (const c of this.crows) {
      if (!c.perch && c.far < 17) continue; const k = 1.15, b = [.07, .07, .09]; if (c.perch) { put(c.x, c.y, c.z, .15 * k, .12, .2, .06, c.s, 0, .4, 1, 6, ...b); put(c.x + .12, c.y + .28, c.z, .08, .1, .02, 0, c.s * .5, 0, .4, 1, 6, ...b); continue; }
      const m = Math.hypot(c.vx, c.vy, c.vz) || 1, f = [c.vx / m, c.vy / m, c.vz / m], r = V.norm([f[2], 0, -f[0]]), fl = Math.sin(c.flap || 0) * .75 + .15; put(c.x, c.y, c.z, .13 * k, f[0] * .38 * k, f[1] * .38 * k, f[2] * .38 * k, c.s, 0, .4, 1, 6, ...b);
      for (const s of [-1, 1]) { const w = [r[0] * s, fl, r[2] * s]; put(c.x + w[0] * .48 * k, c.y + w[1] * .4 * k, c.z + w[2] * .48 * k, .17 * k, w[0] * .5 * k, w[1] * .42 * k, w[2] * .5 * k, c.s * (s > 0 ? .7 : .4), 0, .4, 1, 6, ...b); }
    }
    const G = hex(S.light), GD = hex(S.dark), WL = hex(S.waterL);
    for (const p of this.parts) {
      const u = p.life / p.max; if (p.k === 0) { const w = mix(.25, 1.1, Math.sqrt(u)) * smooth(1, .6, u) * smooth(0, .06, u), c = p.tone * .86, m = Math.hypot(p.vx, p.vy, p.vz) || 1, a = p.s * 6 + this.t * .9; put(p.x, p.y, p.z, w * .3, (p.vx / m + Math.cos(a) * .5) * w, (p.vy / m + Math.sin(a) * .4) * w, (p.vz / m + Math.sin(a * 1.3) * .5) * w, p.s, Math.sin(p.s * 50) * .5, .6, Math.cos(p.s * 50) * .5, 5, c, c * .98, c * .95); continue; }
      const w = p.w * smooth(1, .6, u), c = p.k === 2 ? WL : p.surf === 'corn' ? [mix(GD[0], 1, p.tone), mix(GD[1], .85, p.tone), mix(GD[2], .4, p.tone)] : p.surf === 'snow' || p.surf === 'ice' ? G : [mix(GD[0], G[0], p.tone * .5), mix(GD[1], G[1], p.tone * .5), mix(GD[2], G[2], p.tone * .5)]; const m = Math.hypot(p.vx, p.vy, p.vz) || 1, L = w * (1.2 + m * .1); put(p.x, p.y, p.z, w, p.vx / m * L, p.vy / m * L, p.vz / m * L, p.s, 0, .7, .5, 6, ...c);
    }
    this.nDyn = n; this.writeBlobs(cam);
  }
  writeBlobs(cam) {
    const B = this.rnd.blobs; let n = 0; const f = cam.focus, put = (x, z, a, b, r, g, bl, al) => { if (n >= 9000) return; const i = n++ * 8; B[i] = x; B[i + 1] = z; B[i + 2] = a; B[i + 3] = b; B[i + 4] = r; B[i + 5] = g; B[i + 6] = bl; B[i + 7] = al; };
    for (const h of this.houses) { const u = clamp(h.up, 0, 1.2); if (h.R > 9) { const s = Math.sin(h.yaw), c = Math.cos(h.yaw); for (const o of [-.34, 0, .34]) put(h.x + s * h.d * o, h.z + c * h.d * o, h.w * .95, h.w * .95, u < .3 ? .8 : 0, .65 - u * .3, 0, .4); } else put(h.x, h.z, h.R * 1.45, h.R * 1.45, u < .3 ? 1 : 0, .95 - u * .5, 0, .5); if (h.lamp > .02) { const s = h.R * 2.3 + 4; put(h.x + Math.sin(h.yaw) * h.d * .4, h.z + Math.cos(h.yaw) * h.d * .4, s, s, 0, 0, h.lamp * .34, 0); } }
    if (SEASONS[this.season].night > .5) for (const p of this.people) if (!p.dog && p.i % 3 === 0) put(p.x, p.z, 4.2, 4.2, 0, 0, .3, 0);
    const P = this.rnd.prints; for (let i = 0; i < this.nPrints; i += 1) { const j = i * 16; if (P[j + 12] > .5 || Math.abs(P[j] - f[0]) > 155 || Math.abs(P[j + 2] - f[2]) > 155) continue; const s = P[j + 3] * 2.6 + .55; put(P[j], P[j + 2], s, s, .8, 0, 0, .8); }
    this.nBlobs = n;
  }
  gatherTrees(cam) {
    const near = [], far = [], [ex, , ez] = cam.eye, hx = cam.fwd[0], hz = cam.fwd[2], hl = Math.hypot(hx, hz) || 1, cone = Math.cos(Math.min(1.5, Math.atan(cam.th * cam.asp * (1 + Math.abs(cam.ox))) + .16)), R = 430, c = Math.ceil(R / TREE_CELL), i0 = Math.floor(ex / TREE_CELL), j0 = Math.floor(ez / TREE_CELL);
    const add = t => { if (t.gone || t.grow <= 0) return; const dx = t.x - ex, dz = t.z - ez, d = Math.hypot(dx, dz); if (d > R) return; if (d > 26 && (dx * hx + dz * hz) / (d * hl) < cone) return; (d < 95 || t.special ? near : far).push([d, t]); };
    for (const s of this.specials || []) add(s); for (const s of this.old || []) add(s);
    for (let i = -c; i <= c; i++) for (let j = -c; j <= c; j++) { const t = this.tree(i0 + i, j0 + j); if (t) add(t); }
    far.sort((a, b) => a[0] - b[0]); near.sort((a, b) => a[0] - b[0]); const cut = near.splice(110); const all = near.concat(cut, far).slice(0, TREE_MAX), d = this.rnd.treeData;
    all.forEach(([dist, t], i) => { const j = i * 12; d[j] = t.x; d[j + 1] = t.y; d[j + 2] = t.z; d[j + 3] = t.s; d[j + 4] = t.yaw; d[j + 5] = t.kind; d[j + 6] = t.bx; d[j + 7] = t.bz; d[j + 8] = t.seed; d[j + 9] = t.fall; d[j + 10] = t.special || this.mode === 'sit' ? t.grow : t.grow * smooth(9, 19, dist); });
    this.nearTrees = all.slice(0, 260).map(a => a[1]); this.nTrees = all.length; this.nNear = near.length;
  }
}
