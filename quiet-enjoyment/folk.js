'use strict';
// The Tenants, and the only thing they know how to do about anything: put up a handrail.

const TENANTS = 144, POST_GAP = .049, MAX_POSTS = 1100;
const FIRST = ['Osric', 'Maud', 'Percival', 'Ines', 'Horace', 'Wilma', 'Basil', 'Agnes', 'Cuthbert', 'Dorothea', 'Lionel', 'Prudence', 'Edmund', 'Hester', 'Clive', 'Marigold', 'Norbert', 'Una'];
const LAST = ['Plumley', 'Threlfall', 'Ogg', 'Winterbottom', 'Pike', 'Hatherley', 'Smalls', 'Dunnock', 'Crumb', 'Fennimore', 'Tripp', 'Bagshaw', 'Mott', 'Larkin', 'Spode', 'Quill'];

const Folk = {
  people: [], posts: [], loops: [], caravan: null, buf: new Float32Array(TENANTS * 12), railBuf: new Float32Array((MAX_POSTS + 160) * 8), railCount: 0,
  lampN: 0, built: 0, statues: 0, length: 0, events: {}, pending: [],

  reset() {
    this.posts = []; this.loops = []; this.pending = []; this.built = 0; this.statues = 0; this.length = 0; this.lampN = 0;
    // The rim came with a railing.
    const n = 72, ring = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; ring.push({ x: Math.cos(a) * 1.078, z: Math.sin(a) * 1.078, g: 1, r: 1, lamp: i % 3 === 0 ? 1 : 0, lg: 1, built: true, rim: true }); }
    ring.forEach((p, i) => p.next = ring[(i + 1) % n]);
    this.posts.push(...ring);
    const R = Math.random;
    this.people = Array.from({ length: TENANTS }, (_, i) => {
      let a, r; do { a = R() * 6.283; r = Math.sqrt(R()) * .92; } while (Math.hypot(Math.cos(a) * r - .20, Math.sin(a) * r - .56) < .20); // keep the opening shot clear
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: R() * 6.283, hop: 0, vy: 0, ph: R() * 6.283, gait: 0, up: 0, ham: 0, seed: i + 1 + R(), carry: 0, size: .88 + R() * .26, st: 'stroll', t: R() * 4, tx: null, tz: 0, heat: 0, job: null, walk: .040 + R() * .022 };
    });
    // A party of ten crosses the desert with a long handrail, for the opening.
    this.caravan = { s: 0, lift: .0305, n: 10 };
    for (let i = 0; i < 10; i++) { const p = this.people[i]; p.st = 'caravan'; p.k = i; p.carry = 0; }
    this.stepCaravan(0);
  },
  caravanAt(s) { return [.62 - s * .93, .335 + .035 * Math.sin(s * 5.5) - s * .10]; },
  stepCaravan(dt) {
    const c = this.caravan; if (!c) return;
    c.s += dt * .034;
    for (let i = 0; i < c.n; i++) {
      const p = this.people[i]; if (p.st !== 'caravan') { this.caravan = null; for (let k = 0; k < c.n; k++) if (this.people[k].st === 'caravan') { this.people[k].st = 'stroll'; this.people[k].tx = null; } return; }
      const s = c.s + .36 - i * .046, [x, z] = this.caravanAt(s), [x2, z2] = this.caravanAt(s + .01);
      p.x = x; p.z = z; p.yaw = Math.atan2(-(x2 - x), z2 - z); p.gait = damp(p.gait, 1, 6, dt); p.ph += dt * 7.5; p.up = 0;
    }
    if (c.s > 1.15) { this.caravan = null; for (let k = 0; k < c.n; k++) { this.people[k].st = 'stroll'; this.people[k].tx = null; } }
  },

  // Draw up railings for every sizeable shard once the noise has died down.
  survey(plates, probe) {
    const list = plates.filter(p => p.area > .0028 && !p.fenced).sort((a, b) => b.area - a.area);
    for (const p of list) {
      if (this.posts.length > MAX_POSTS) break;
      const q = probe(p.cx, p.cz); if (q.L < .003 || q.C < .25) continue;
      const small = p.area < .009, pts = [];
      let poly = p.poly; for (const e of p.edges) if (poly.length > 2) poly = clipHalf(poly, e.nx, e.nz, e.d - (small ? .009 : .017));
      if (poly.length < 3) continue;
      if (small) { // no room to go round: one length along the longest side
        const e = edgesOf(poly).sort((a, b) => b.l - a.l)[0], n = Math.max(1, Math.round(e.l / POST_GAP)); if (e.l < .018) continue;
        for (let k = 0; k <= n; k++) pts.push(warp(e.a[0] + (e.b[0] - e.a[0]) * k / n, e.a[1] + (e.b[1] - e.a[1]) * k / n));
      } else for (const e of edgesOf(poly)) { const n = Math.max(1, Math.round(e.l / POST_GAP)); if (e.l < .012 && pts.length) continue; for (let k = 0; k < n; k++) pts.push(warp(e.a[0] + (e.b[0] - e.a[0]) * k / n, e.a[1] + (e.b[1] - e.a[1]) * k / n)); }
      if (pts.length < 2) continue;
      const gate = small ? pts.length - 1 : Math.floor(Math.random() * pts.length); p.fenced = true;
      const loop = { plate: p, posts: pts.map(([x, z], i) => ({ x, z, g: 0, gv: 0, r: 0, lamp: (small ? i === 0 && this.lampN++ % 2 : (this.lampN++ % 5) === 0) ? 1 : 0, lg: 0, built: false, plate: p, seq: i, gate: i === gate })), at: 0, crew: 0 };
      loop.posts.forEach((o, i) => { o.next = o.gate ? null : loop.posts[(i + 1) % pts.length]; o.loop = loop; });
      loop.posts = loop.posts.filter(o => Math.hypot(o.x, o.z) < .957);
      for (const o of loop.posts) if (o.next && Math.hypot(o.next.x, o.next.z) >= .957) o.next = null;
      this.posts.push(...loop.posts); this.loops.push(loop);
    }
  },
  // A monument gets a small railing of its own. It stays after the monument has gone home.
  enclose(p, plate) {
    const n = 7, a0 = Math.random() * 6.283, loop = { plate, posts: [], crew: 0 };
    for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283; loop.posts.push({ x: p.x + Math.cos(a) * .036, z: p.z + Math.sin(a) * .036, g: 0, gv: 0, r: 0, lamp: i % 3 === 0 ? 1 : 0, lg: 0, built: false, plate, seq: i, loop }); }
    loop.posts.forEach((o, i) => o.next = loop.posts[(i + 1) % n]);
    this.posts.push(...loop.posts); this.loops.push(loop);
  },
  // Railings on broken shards go with them.
  collapse(broken, fx) {
    let lost = 0;
    for (const o of this.posts) if (o.plate && broken.has(o.plate)) { if (o.built) { lost++; fx(o); } o.gone = true; }
    this.loops = this.loops.filter(l => !broken.has(l.plate)); this.sweep(); return lost;
  },
  sweep() {
    for (const o of this.posts) if (o.next && o.next.gone) { o.next = null; o.r = 0; }
    this.posts = this.posts.filter(o => !o.gone);
    for (const p of this.people) if (p.job && p.job.gone) { p.job = null; p.carry = 0; if (p.st === 'build') { p.st = 'stroll'; p.tx = null; } }
  },
  jolt(x, z, reach) {
    let freed = 0;
    for (const p of this.people) {
      const d = Math.hypot(p.x - x, p.z - z); if (d > reach * 1.3) continue;
      p.vy = Math.max(p.vy, .42 * Math.exp(-d / .35) + .05 * Math.random());
      if (p.st === 'statue' && d < .5) { p.st = 'flee'; p.t = 0; p.tx = null; freed++; this.events.freed && this.events.freed(p); }
      else if (d < .3 && p.st !== 'statue') { p.st = 'flee'; p.t = 0; p.tx = null; p.job && (p.job.claimed = false); p.job = null; p.carry = 0; p.panic = 1.2; }
    }
    return freed;
  },

  update(dt, w) { // w: { probe, torch:{x,z,on}, calm }
    this.stepCaravan(dt);
    const R = Math.random, tor = w.torch;
    this.statues = 0;
    for (const p of this.people) {
      const rr = Math.hypot(p.x, p.z), q = w.probe(p.x, p.z), dT = tor.on ? Math.hypot(p.x - tor.x, p.z - tor.z) : 9;
      p.t += dt; let vx = 0, vz = 0, sp = 0, up = 0, ham = 0;
      if (p.hop > 0 || p.vy > 0) { p.hop += p.vy * dt; p.vy -= 1.7 * dt; if (p.hop <= 0) { p.hop = 0; p.vy = 0; } }
      const onRim = rr > .985;
      if (p.st === 'statue') { this.statues++; if (!p.fenced && w.calm && q.T < .25 && rr < .9) { p.fenced = true; this.enclose(p, w.plateAt(p.x, p.z)); } if (p.t > p.until && q.T < .4) { p.st = 'flee'; p.tx = null; p.t = 0; this.events.freed && this.events.freed(p); } p.gait = 0; continue; }
      if (!onRim && q.T > .62) { p.heat += dt * (dT < .17 ? 2.2 : .5); if (p.heat > .5 && dT < .19 && this.statues < 12) { p.st = 'statue'; p.t = 0; p.fenced = false; p.until = 26 + R() * 30; p.heat = 0; p.carry = 0; if (p.job) { p.job.claimed = false; p.job = null; } this.events.statue && this.events.statue(p); continue; } }
      else p.heat = Math.max(0, p.heat - dt);
      if (!onRim && p.st !== 'flee' && (dT < .36 || q.T > .30)) { p.st = 'flee'; p.tx = null; p.t = 0; if (p.job) { p.job.claimed = false; p.job = null; } p.carry = 0; this.events.flee && this.events.flee(); }
      if (p.st === 'caravan') continue;

      if (p.st === 'flee') {
        if (p.tx === null) {
          let a = Math.atan2(p.z, p.x); if (dT < 1.5) { const b = Math.atan2(tor.z, tor.x); let d = a - b; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.hypot(tor.x, tor.z) > .3) a += Math.sign(d || 1) * .5 * Math.exp(-Math.abs(d)); }
          a += (R() - .5) * .35; const r = 1.028 + R() * .03; p.tx = Math.cos(a) * r; p.tz = Math.sin(a) * r;
        }
        vx = p.tx - p.x; vz = p.tz - p.z; sp = .20 + p.size * .06; up = 1;
        if (dT < .35 && !onRim) { const k = (.35 - dT) * 9; vx = vx / (Math.hypot(vx, vz) + 1e-3) + (p.x - tor.x) / (dT + .02) * k; vz = vz / (Math.hypot(vx, vz) + 1e-3) + (p.z - tor.z) / (dT + .02) * k; }
        if (Math.hypot(p.tx - p.x, p.tz - p.z) < .02) { p.st = 'watch'; p.t = 0; p.until = 2.5 + R() * 5; }
      } else if (p.st === 'watch') {
        up = tor.on ? 0 : 0; p.yaw = turn(p.yaw, Math.atan2(p.x - (tor.on ? tor.x : 0), (tor.on ? tor.z : 0) - p.z), 5 * dt);
        if (p.t > p.until) { p.st = 'stroll'; p.tx = null; p.t = 0; }
      } else if (p.st === 'build') {
        const o = p.job; if (!o || o.gone) { p.st = 'stroll'; p.tx = null; }
        else {
          vx = o.x - p.x; vz = o.z - p.z; const d = Math.hypot(vx, vz);
          if (d < .016) {
            sp = 0; vx = vz = 0; ham = 1; p.yaw = turn(p.yaw, Math.atan2(-(o.x - p.x), o.z - p.z), 8 * dt); p.t2 += dt;
            if (p.t2 > .75) { o.built = true; o.gv = 5; p.carry = 0; p.job = null; this.built++; this.length += POST_GAP; o.loop.crew--; o.loop.left = (o.loop.left || 0); this.events.post && this.events.post(o); if (!this.takeJob(p, w)) { p.st = 'stroll'; p.tx = null; p.t = 0; } }
          } else { sp = .135 * p.size; p.t2 = 0; }
        }
      } else { // stroll
        if (p.t > .6 && w.calm && this.loops.length && this.takeJob(p, w)) { /* off to work */ }
        else if (p.tx === null) {
          if (p.t > (p.wait || 0)) {
            const ring = onRim && R() < .55, along = !ring && w.dusk > .4 && R() < .75 ? this.near(p) : null;
            if (along) this.follow(p, along);
            else if (ring) { const a = Math.atan2(p.z, p.x) + (R() - .5) * .9, r = 1.028 + R() * .03; p.tx = Math.cos(a) * r; p.tz = Math.sin(a) * r; }
            else { const a = R() * 6.283, d = .06 + R() * .32; let x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; const r = Math.hypot(x, z); if (r > .94) { x *= .9 / r; z *= .9 / r; } const h = w.probe(x, z); if (h.T < .22 && !(tor.on && Math.hypot(x - tor.x, z - tor.z) < .4)) { p.tx = x; p.tz = z; } else p.t = 0, p.wait = .5 + R(); }
          }
        } else {
          vx = p.tx - p.x; vz = p.tz - p.z; sp = p.walk; const d = Math.hypot(vx, vz);
          if (d < .012) { const o = p.along; p.along = null; if (o && o.next && !o.next.gone && R() < .93) this.follow(p, o.next); else { p.tx = null; p.t = 0; p.wait = 1 + R() * 5; sp = 0; } }
          else if (onRim && Math.hypot(p.tx, p.tz) > 1) { const k = rr / 1.043; vx -= p.x * (k - 1) * 2; vz -= p.z * (k - 1) * 2; }
          else { const h = w.probe(p.x + vx / d * .05, p.z + vz / d * .05); if (h.T > .28) { p.tx = null; p.t = 0; p.wait = 1; sp = 0; } }
        }
      }
      const l = Math.hypot(vx, vz);
      if (sp > 0 && l > 1e-4) {
        p.sp = damp(p.sp || 0, sp, 8, dt); const st = Math.min(l, p.sp * dt);
        p.x += vx / l * st; p.z += vz / l * st; p.yaw = turn(p.yaw, Math.atan2(-vx, vz), 9 * dt);
        const nr = Math.hypot(p.x, p.z); if (nr > 1.066) { p.x *= 1.066 / nr; p.z *= 1.066 / nr; }
      } else p.sp = damp(p.sp || 0, 0, 10, dt);
      const s = p.sp || 0;
      p.gait = damp(p.gait, clamp(s * 14, 0, 1.15), 9, dt); p.ph += dt * (4 + s * 62) * (s > .004 || ham ? 1 : .25) + (ham ? dt * 12 : 0);
      p.up = damp(p.up, up, 8, dt); p.ham = damp(p.ham, ham, 12, dt);
    }
    // Railings settle, melt, and grow lamps.
    let melted = 0;
    for (const o of this.posts) {
      if (o.rim) continue;
      if (o.built) {
        o.gv += ((1 - o.g) * 260 - o.gv * 15) * dt; o.g = Math.max(.02, o.g + o.gv * dt);
        if (o.next && o.next.built) o.r = damp(o.r, 1, 7, dt);
        if (o.r > .6 || !o.next) o.lg = damp(o.lg, 1, 2, dt);
        if (w.probe(o.x, o.z).T > .8) { o.gone = true; o.plate.fenced = false; melted++; this.length -= POST_GAP; this.events.melt && this.events.melt(o); }
      } else if (w.probe(o.x, o.z).T > .7) o.gone = true;
    }
    if (melted || this.posts.some(o => o.gone)) { for (const l of this.loops) l.posts = l.posts.filter(o => !o.gone); this.sweep(); }
    this.loops = this.loops.filter(l => l.posts.some(o => !o.built));
  },
  // Evening walks keep to the inside of a railing.
  near(p) { let b = null, d = .26; for (let k = 0; k < 24; k++) { const o = this.posts[Math.random() * this.posts.length | 0]; if (!o || !o.built || o.rim) continue; const e = Math.hypot(o.x - p.x, o.z - p.z); if (e < d) { d = e; b = o; } } return b; },
  follow(p, o) { const c = o.plate, dx = c.cx - o.x, dz = c.cz - o.z, l = Math.hypot(dx, dz) + 1e-4; p.along = o; p.tx = o.x + dx / l * .013; p.tz = o.z + dz / l * .013; },
  takeJob(p, w) {
    let best = null, bd = 1e9;
    for (const l of this.loops) {
      if (l.crew > 5) continue;
      const o = l.posts.find(o => !o.built && !o.claimed); if (!o) continue;
      const d = Math.hypot(o.x - p.x, o.z - p.z) - Math.sqrt(l.plate.area) * .8 + l.crew * .05; if (d < bd && w.probe(o.x, o.z).T < .3) { bd = d; best = o; }
    }
    if (!best) return false;
    p.along = null; best.claimed = true; best.loop.crew++; p.job = best; p.st = 'build'; p.carry = 1; p.t2 = 0; return true;
  },
  write() {
    const b = this.buf; let o = 0;
    for (const p of this.people) { b[o] = p.x; b[o + 1] = p.z; b[o + 2] = p.yaw; b[o + 3] = p.hop; b[o + 4] = p.ph; b[o + 5] = p.gait; b[o + 6] = p.up; b[o + 7] = p.ham; b[o + 8] = p.seed; b[o + 9] = p.st === 'statue' ? 1 : 0; b[o + 10] = p.carry; b[o + 11] = p.size; o += 12; }
    const r = this.railBuf; o = 0; let n = 0;
    for (const p of this.posts) { if (!p.built) continue; const q = p.next || p; r[o] = p.x; r[o + 1] = p.z; r[o + 2] = q.x; r[o + 3] = q.z; r[o + 4] = p.g; r[o + 5] = p.next && q.built ? p.r : 0; r[o + 6] = p.lamp * p.lg; r[o + 7] = 0; o += 8; n++; }
    if (this.caravan) for (let i = 0; i + 1 < this.caravan.n; i++) { const p = this.people[i], q = this.people[i + 1]; r[o] = p.x; r[o + 1] = p.z; r[o + 2] = q.x; r[o + 3] = q.z; r[o + 4] = 1; r[o + 5] = 1; r[o + 6] = 0; r[o + 7] = this.caravan.lift; o += 8; n++; }
    this.railCount = n;
  },
};
function turn(a, b, k) { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * Math.min(1, k); }
