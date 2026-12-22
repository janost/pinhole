'use strict';
// The drover is a dust devil. It has a hat, a neckerchief and a rope, and very poor balance.
const Drover = {
  x: -.35, z: -1.45, vx: 0, vz: 0, y: 0, H: .84, tx: -.35, tz: -1.45, pts: [], hop: 0, hopV: 0, tilt: 0, tiltV: 0, spin: 0, face: 0, pres: 1,
  lasso: { st: 0, t: 0, cow: null, ang: 0 }, bolts: [], puffs: [], spine: new Float32Array(40), hatM: new Float32Array(16), scarfM: new Float32Array(16), hat: [0, 0, 0],
};
Drover.init = function () { for (let i = 0; i < 10; i++) this.pts.push({ x: this.x, z: this.z, vx: 0, vz: 0 }); this.y = World.heightAt(this.x, this.z); };
Drover.rad = h => .028 + .158 * Math.pow(h, 1.25);

Drover.step = function (dt, t, maxV) {
  const dx = this.tx - this.x, dz = this.tz - this.z, d = Math.hypot(dx, dz); const want = Math.min(maxV, d * .75); const k = d > 1e-4 ? want / d : 0;
  this.vx += (dx * k - this.vx) * Math.min(1, dt * 2.1); this.vz += (dz * k - this.vz) * Math.min(1, dt * 2.1);
  // the unsteadiness: it never quite walks where it is looking
  const s = .030 + .10 * Math.hypot(this.vx, this.vz); this.x += (this.vx + wob(t * 1.9, 1) * s) * dt; this.z += (this.vz + wob(t * 1.7 + 4, 2) * s) * dt;
  for (const b of World.buttes) { const ex = this.x - b[0], ez = this.z - b[1], r = Math.hypot(ex, ez), q = b[2] * Math.max(1, b[4] * .8) + .16; if (r < q) { this.x += ex / r * (q - r) * Math.min(1, dt * 4); this.z += ez / r * (q - r) * Math.min(1, dt * 4); } }
  this.y += (World.heightAt(this.x, this.z) - this.y) * Math.min(1, dt * 5);
  const P = this.pts; P[0].x = this.x; P[0].z = this.z;
  for (let i = 1; i < 10; i++) {
    const h = i / 9, kS = lerp(90, 9, Math.pow(h, .7)), kD = 2 * Math.sqrt(kS) * lerp(.8, .30, h), a = .018 + .055 * h; const gx = this.x + Math.cos(t * 2.1 - h * 4.4) * a * h + wob(t * .9 - h * .8, 5) * .11 * h, gz = this.z + Math.sin(t * 2.1 - h * 4.4) * a * h + wob(t * .8 - h * .8, 8) * .11 * h; const p = P[i];
    const n = Math.max(1, Math.ceil(dt / .012)), q = dt / n; for (let j = 0; j < n; j++) { p.vx += ((gx - p.x) * kS - p.vx * kD) * q; p.vz += ((gz - p.z) * kS - p.vz * kD) * q; p.x += p.vx * q; p.z += p.vz * q; }
  }
  for (let i = 0; i < 10; i++) { const h = i / 9; this.spine[i * 4] = P[i].x; this.spine[i * 4 + 1] = this.y + h * this.H; this.spine[i * 4 + 2] = P[i].z; this.spine[i * 4 + 3] = this.rad(h) * (1 + .08 * Math.sin(t * 3 + i)); }
  // hat physics
  this.hopV += (-this.hop * 42 - this.hopV * 5.2) * dt; this.hop += this.hopV * dt; if (this.hop < -.012) { this.hop = -.012; this.hopV *= -.4; }
  this.tiltV += (-this.tilt * 30 - this.tiltV * 4) * dt; this.tilt += this.tiltV * dt; this.spin += dt * (.55 + 5 * Math.max(0, this.hop) * 6);
  if (Math.hypot(this.vx, this.vz) > .01) this.face += wrapPi(Math.atan2(this.vz, this.vx) - this.face) * Math.min(1, dt * 1.3);
  this.place(this.hatM, 9, 7, .262, .012 + this.hop, this.face + .35 * Math.sin(this.spin), this.tilt + .10 * Math.sin(t * 2.1)); this.place(this.scarfM, 7, 6, this.rad(.8) * 1.0, .0, this.face + .2 * Math.sin(t * 1.3), .05 * Math.sin(t * 2.6)); this.hat = [this.hatM[12], this.hatM[13], this.hatM[14]];
  this.rope(dt, t);
  this.air(dt, t);
};
Drover.place = function (m, i, j, scale, lift, yaw, tilt) {
  const P = this.pts, a = P[i], b = P[j], dh = this.H * (i - j) / 9; let up = V.norm([(a.x - b.x) * .75, dh, (a.z - b.z) * .75]); const fw0 = [Math.cos(yaw), 0, Math.sin(yaw)]; up = V.norm(V.add(up, V.mul(fw0, -tilt))); const rt = V.norm(V.cross(fw0, up)), fw = V.cross(up, rt); const p = [a.x, this.y + this.H * i / 9, a.z]; const q = V.add(p, V.mul(up, lift));
  m.set([fw[0] * scale, fw[1] * scale, fw[2] * scale, 0, up[0] * scale, up[1] * scale, up[2] * scale, 0, rt[0] * scale, rt[1] * scale, rt[2] * scale, 0, q[0], q[1], q[2], 1]);
};
Drover.hopHat = function (v) { this.hopV += v; this.tiltV += rnd(-2, 2) * v * 2; };
Drover.at = function (h) { const x = clamp(h, 0, .999) * 9, i = x | 0, f = x - i, a = this.pts[i], b = this.pts[i + 1]; return [lerp(a.x, b.x, f), this.y + h * this.H, lerp(a.z, b.z, f)]; };

// ---- rope ------------------------------------------------------------------
Drover.throwAt = function (cow) { const L = this.lasso; if (L.st || !cow) return false; L.st = 1; L.t = 0; L.cow = cow; this.hopHat(.35); return true; };
Drover.rope = function (dt, t) {
  const L = this.lasso; this.ropePts = null; if (!L.st) return; L.t += dt; L.ang += dt * (L.st === 1 ? 11 : 6); const c = L.cow; if (!c || c.gone) { L.st = 0; return; }
  const hand = V.add(this.at(.66), [Math.cos(L.ang * .5) * .10, 0, Math.sin(L.ang * .5) * .10]); const top = V.add(this.hat, [.05 * Math.cos(L.ang), .22, .05 * Math.sin(L.ang)]);
  const [nx, nz] = c.toWorld(.62, 0), neck = [nx, c.y + (1.0 - c.headLow * .3) * c.scale, nz]; const D = V.sub(neck, this.at(.7)); const dist = V.len(D); let ctr, r, nrm, sag = .1;
  const twirl = .85, fly = clamp(dist * .22, .35, .9), hold = 2.6;
  if (L.st === 1) { const g = smooth(0, .35, L.t); ctr = top; r = .24 * g; nrm = V.norm([.18 * Math.cos(L.ang * .3), 1, .18 * Math.sin(L.ang * .3)]); if (L.t > twirl) { L.st = 2; L.t = 0; L.from = top; App.sound && App.sound.whip(); } }
  else if (L.st === 2) { const q = clamp(L.t / fly, 0, 1), e = q * (2 - q) * .5 + q * .5; ctr = V.lerp(L.from, neck, e); ctr[1] += Math.sin(q * Math.PI) * (.18 + dist * .10); r = lerp(.24, .21 * c.scale / .6, q); nrm = V.norm(V.lerp([0, 1, 0], [Math.cos(c.yaw) * .8, .6, Math.sin(c.yaw) * .8], q)); if (q >= 1) { L.st = 3; L.t = 0; App.strike(c); } }
  else if (L.st === 3) { ctr = neck; r = .20 * c.scale / .6; nrm = V.norm([Math.cos(c.yaw) * .8, .6, Math.sin(c.yaw) * .8]); sag = .02 + .05 * L.t; if (L.t > hold) { L.st = 4; L.t = 0; } }
  else { const q = clamp(L.t / .6, 0, 1); ctr = V.lerp(neck, hand, q * q); r = .2 * (1 - q); nrm = [0, 1, 0]; sag = .1 * (1 - q); if (q >= 1) { L.st = 0; return; } }
  let u = V.norm(V.cross(nrm, [.31, .2, .9])), w = V.cross(nrm, u); const pts = []; const a0 = L.st < 3 ? L.ang : 2.2; const ent = V.add(ctr, V.add(V.mul(u, Math.cos(a0) * r), V.mul(w, Math.sin(a0) * r)));
  for (let i = 0; i <= 26; i++) { const q = i / 26, p = V.lerp(hand, ent, q); p[1] -= Math.sin(q * Math.PI) * sag * dist * .5; const a = q * 9 + t * 7; p[0] += Math.sin(a) * .008; p[2] += Math.cos(a) * .008; pts.push(p); }
  for (let i = 1; i <= 34; i++) { const a = a0 + i / 34 * TAU; const p = V.add(ctr, V.add(V.mul(u, Math.cos(a) * r), V.mul(w, Math.sin(a) * r))); p[1] += Math.sin(a * 3 + t * 9) * .006; pts.push(p); }
  this.ropePts = pts;
};

// ---- lightning ---------------------------------------------------------------
Drover.bolt = function (a, b, seed) {
  const seg = []; const grow = (p, q, n, amp, br, w) => { let L = [p, q]; for (let k = 0; k < n; k++) { const M = [L[0]]; for (let i = 0; i < L.length - 1; i++) { const l = V.len(V.sub(L[i + 1], L[i])); const m = V.lerp(L[i], L[i + 1], rnd(.38, .62)); M.push([m[0] + rnd(-1, 1) * l * amp, m[1] + rnd(-.5, .5) * l * amp, m[2] + rnd(-1, 1) * l * amp], L[i + 1]); } L = M; } seg.push({ p: L, w }); if (br) for (let i = 0; i < br; i++) { const s = L[(rnd(.1, .8) * L.length) | 0]; const l = V.len(V.sub(q, s)) * rnd(.3, .7); grow(s, [s[0] + rnd(-1, 1) * l * .8, s[1] - l * rnd(.5, .9), s[2] + rnd(-1, 1) * l * .8], n - 1, amp, br > 2 ? 1 : 0, w * .5); } };
  grow(a, b, 6, .23, 5, .0075); this.bolts.push({ seg, t: 0, life: rnd(.42, .6), f: rnd(9) });
};

// ---- dust and spray ------------------------------------------------------------
Drover.puff = function (x, y, z, r, vx, vy, vz, life, wet, a) { if (this.puffs.length > 190) this.puffs.shift(); this.puffs.push({ x, y, z, r, vx, vy, vz, t: 0, life, wet, a, s: rnd(9) }); };
Drover.air = function (dt, t) {
  for (const b of this.bolts) b.t += dt; this.bolts = this.bolts.filter(b => b.t < b.life);
  for (const p of this.puffs) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const d = Math.exp(-dt * 1.3); p.vx *= d; p.vz *= d; p.vy = p.vy * d - (p.wet ? .035 * dt : -.001 * dt); p.r += dt * (p.wet ? .012 : .030) * Math.exp(-p.t); } this.puffs = this.puffs.filter(p => p.t < p.life);
  if (Math.random() < dt * 9 * this.pres) { const a = rnd(TAU), w = World.waterAt(this.x, this.z) > .05 ? 1 : 0; this.puff(this.x + Math.cos(a) * .05, this.y + .012, this.z + Math.sin(a) * .05, rnd(.025, .05), -Math.sin(a) * .09 + this.vx * .3, rnd(.01, .05), Math.cos(a) * .09 + this.vz * .3, rnd(1.2, 2.6), w, .5); }
};
Drover.hoof = function (e) { const wet = World.waterAt(e.x, e.z) > .05 ? 1 : 0; const n = 5; for (let i = 0; i < n; i++) { const a = i / n * TAU + rnd(1), v = rnd(.02, .05); this.puff(e.x + Math.cos(a) * .03 * e.k, e.y + .008, e.z + Math.sin(a) * .03 * e.k, rnd(.022, .04) * (e.k + .3), Math.cos(a) * v, rnd(.008, .03) + (wet ? .012 : 0), Math.sin(a) * v, rnd(1.4, 2.8), wet, wet ? .5 : .62); } };
