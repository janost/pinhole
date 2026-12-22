'use strict';
// Falls from course to course. u is path time in seconds and never ends in either direction; t is the clock everything else walks to.

const GB = window.GB = { u: 0, t: 40, rate: 1, worlds: new Map(), look: [0, 0], fade: 0, expo: undefined, et: -9 };

const aim = (w, eta) => { w.s0 = w.aim - SPEED * (GB.t + eta) + LAP * 40; };
GB.world = n => {
  let w = GB.worlds.get(n); if (w) return w;
  w = new World(n); GB.worlds.set(n, w);
  // bring the table round so it is broadside when we fall in, and in the light when we look at it
  let best = 0, bs = -1;
  for (let d = -330; d <= 330; d += 15) { let q = -Math.abs(d) / 700; for (const T of [3, 5, 7, 9, 11, 13, 15]) for (const x of [-80, 0, 80]) q += World.lit(LAP / 2 + d + x + SPEED * T) / 3; if (q > bs) { bs = q; best = d; } }
  w.aim = LAP / 2 + best; aim(w, n * LEG - GB.u); w.update(GB.t, 0); w.stamp = GB.t; return w;
};
const live = (n, dt) => { const w = GB.world(n); if (w.stamp !== GB.t) { w.update(GB.t, w.stamp !== undefined && GB.t - w.stamp < .2 ? dt : 0); w.stamp = GB.t; puffs(w, dt); } return w; };
const inner = w => ({ ...w.pieF, s: 1 / PIE.S }); // the next world, hanging in this one

// maps a point from world a into world b's coordinates
function carry(p, a, b) { while (a < b) { p = F.ipt(inner(GB.world(a)), p); a++; } while (a > b) { p = F.pt(inner(GB.world(a - 1)), p); a--; } return p; }
function keyPoint(n, f, p) {
  const w = GB.world(n), H = [HOLE[0], HOLE[1], HOLE[2]];
  if (f === 't') return [w.onTable(p), n];
  if (f === 'd') return [V.mul(V.add(H, V.mul(p, 1 / PIE.S)), PIE.S), n];
  if (f === 'h') return [F.pt(w.pieF, V.add(H, p)), n];
  return [GB.world(n + 1).onTable([0, -40, 0]), n + 1];
}
function camera(u) {
  const n = Math.floor(u / LEG), tau = u - n * LEG; let i = KEYS.length - 1; while (KEYS[i].t > tau) i--;
  const K = [-1, 0, 1, 2].map(d => { let j = i + d, m = n; while (j < 0) { j += KEYS.length; m--; } while (j >= KEYS.length) { j -= KEYS.length; m++; } const k = KEYS[j], [p, a] = keyPoint(m, k.f, k.p), [q, b] = keyPoint(m, k.q[0], k.q.slice(1)); return { T: m * LEG + k.t - n * LEG, p: carry(p, a, n), q: carry(q, b, n), fov: k.fov, dof: k.dof }; });
  const [a, b, c, d] = K, h = c.T - b.T, s = (tau - b.T) / h, s2 = s * s, s3 = s2 * s;
  const sp = f => { const s1 = (f(c) - f(b)) / h, m1 = ((f(b) - f(a)) / (b.T - a.T) * h + s1 * (b.T - a.T)) / (c.T - a.T), m2 = (s1 * (d.T - c.T) + (f(d) - f(c)) / (d.T - c.T) * h) / (d.T - b.T); return (2 * s3 - 3 * s2 + 1) * f(b) + (s3 - 2 * s2 + s) * h * m1 + (3 * s2 - 2 * s3) * f(c) + (s3 - s2) * h * m2; };
  const v = k => [0, 1, 2].map(q => sp(x => x[k][q])), o = v('p'), q = v('q'), w = GB.world(n);
  if (tau > 8 && tau < 34) { const g = terrain(o[0], o[2]) + 9; if (o[1] < g + 12) o[1] = g + 12 * Math.exp((o[1] - g - 12) / 12); } // keep out of the dunes
  let dir = V.norm(V.sub(q, o)); const up0 = V.norm(V.lerp([0, 1, 0], w.pieF.y, sstep(64, 72, tau)));
  let x = V.norm(V.cross(dir, up0)), y = V.cross(x, dir);
  const [ya, pi] = GB.look, cy = Math.cos(ya), sy = Math.sin(ya); dir = V.norm(V.add(V.mul(dir, cy), V.mul(x, sy))); x = V.norm(V.cross(dir, y)); const cp = Math.cos(pi), spn = Math.sin(pi), d2 = V.add(V.mul(dir, cp), V.mul(y, spn)); y = V.cross(x, d2); dir = d2;
  return { n, tau, o, x, y, z: V.mul(dir, -1), fov: mix(b.fov, c.fov, s), dof: mix(b.dof, c.dof, s), focus: tau > 60 ? mix(V.len(V.sub(q, o)), Math.max(.6, V.len(V.sub(o, F.pt(w.pieF, HOLE)))), sstep(63, 69, tau)) : V.len(V.sub(q, o)) * (tau > 38 ? .7 : 1), target: q };
}

function puffs(w, dt) {
  const P = w.puffs; if (!dt) return;
  for (const e of w.events) if (e.kind === 'foot') { const n = e.big ? 7 : (e.c.kind === 'stool' ? 1 : 2), k = e.big ? 1 : .42 * e.c.s; if (P.length < 240) for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = (6 + 9 * Math.random()) * k; P.push({ p: [e.p[0] + Math.cos(a) * 5 * k, e.p[1] + 1, e.p[2] + Math.sin(a) * 5 * k], v: [Math.cos(a) * v, 2 + 5 * Math.random() * k, Math.sin(a) * v], r: 5 * k, g: (6 + 5 * Math.random()) * k, a: .55, l: 0, m: 2.6 + 2 * Math.random(), c: w.c.A, s: Math.random() }); } }
  if (Math.random() < dt * 5) { const f = w.pieF, h = [HOLE[0] * (Math.random() < .5 ? 1 : -1) + (Math.random() - .5) * 2, 8, HOLE[2] * (Math.random() < .5 ? 1 : -1)]; P.push({ p: F.pt(f, h), v: V.mul(f.x, 9), r: .5, g: 1.5, a: .2, l: 0, m: 3.4, c: [1, .97, .92], s: Math.random(), up: 5 }); }
  if (Math.random() < dt * 4) { const it = w.r.pick(w.items); if (it.F && ['goose', 'ham', 'tureen', 'loaf'].includes(it.mesh)) P.push({ p: F.pt(it.F, [0, 6, 0]), v: V.mul(w.pieF.x, 10), r: 1, g: 2, a: .13, l: 0, m: 2.8, c: [1, .97, .92], s: Math.random(), up: 6 }); }
  for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; q.l += dt; if (q.l > q.m) { P[i] = P[P.length - 1]; P.pop(); continue; } const k = Math.exp(-dt * 1.3); for (let j = 0; j < 3; j++) q.p[j] += q.v[j] * dt; if (!q.up) { q.v = V.mul(q.v, k); } else q.v[1] = q.up; q.r += q.g * dt; }
}
function packPuffs(w, cam) {
  const out = []; for (const q of w.puffs) { const r = V.sub(q.p, cam.o), z = -V.dot(r, cam.z); if (z < 0 || z > 1500) continue; const l = q.l / q.m; out.push([z, r[0], r[1], r[2], q.r, q.c[0], q.c[1], q.c[2] * 1, q.a * Math.min(1, l * 9) * (1 - l) ** 1.5 + .0001]); }
  out.sort((a, b) => b[0] - a[0]); return out.flatMap(a => a.slice(1));
}

GB.draw = () => {
  const R = GB.R, cam = camera(GB.u), n = cam.n, tau = cam.tau, w = GB.world(n), lc = F.ipt(w.pieF, cam.o), dh = Math.hypot(lc[0] - HOLE[0], lc[1] - HOLE[1], lc[2] - HOLE[2]); let other = null, mixP = 0, flood = false; R.tris = 0;
  if (tau > 57) { // the next course shows through the crust
    const ch = GB.world(n + 1), f = inner(w), c2 = { ...cam, o: F.ipt(f, cam.o), x: F.idir(f, cam.x), y: F.idir(f, cam.y), z: F.idir(f, cam.z) };
    other = R.scene(ch, c2, { near: Math.max(2, (c2.o[1] - 1500) * .8), far: 14000, target: 1, mix: 0, dish: true, pie: GB.world(n + 2), puffs: packPuffs(ch, c2) }); mixP = sstep(57, 62, tau); flood = dh < .05;
  } else if (tau < 5 && cam.z[1] < Math.sin((cam.fov * .75) * Math.PI / 180) - .25) { // the last one is still overhead
    const pa = GB.world(n - 1), f = inner(pa), c2 = { ...cam, o: F.pt(f, cam.o), x: F.dir(f, cam.x), y: F.dir(f, cam.y), z: F.dir(f, cam.z) };
    other = R.scene(pa, c2, { near: .03, far: 6000, target: 1, mix: 0 }); mixP = 1 - sstep(3, 5, tau); flood = V.len(V.sub(cam.o, V.mul(HOLE, PIE.S))) < 6;
  }
  const alt = cam.o[1] - terrain(cam.o[0], cam.o[2]), near = tau > 50 ? clamp(dh * .22, .0015, .35) : clamp(alt * .02, .35, 3);
  const src = R.scene(w, cam, { near, far: 7000, target: 0, sky: tau < 73.7, pie: GB.world(n + 1), other, mix: mixP, flood, full: true, puffs: packPuffs(w, cam), motes: tau < 32 ? [260, .32, sstep(0, 3, tau) * sstep(32, 29, tau)] : [70, .07, sstep(32, 35, tau) * sstep(72.5, 70, tau)] });
  R.finish(src, w, { dof: cam.dof, focus: cam.focus, expo: GB.expo = GB.expo === undefined || Math.abs(GB.t - GB.et) > .5 ? squint(cam) : GB.expo + (squint(cam) - GB.expo) * .03, fade: GB.fade, next: GB.world(n + 1).c, k: sstep(72.4, 73.95, tau) });
  GB.cam = cam; GB.et = GB.t;
};
// the eye shuts a little when the table walks into the light
const squint = cam => { const w = GB.world(cam.n), l = F.ipt(w.frame(0), cam.o); let q = 0; for (const x of [-30, 0, 30]) q += World.lit(w.sn + clamp(l[0], -150, 150) + x) / 3; return 1 - .58 * q * sstep(33, 40, cam.tau) - .2 * q * sstep(12, 17, cam.tau) * sstep(33, 27, cam.tau); };
GB.step = dt => {
  GB.t += dt; const n = Math.floor(GB.u / LEG), tau = GB.u - n * LEG;
  if (tau > 50 && tau < 69.6) aim(GB.world(n + 1), Math.max(.5, LEG - tau - (GB.slip || 0))); // while it is still a speck, keep the next table on its mark however fast we fall live(n, dt);
  if (tau > 50) { live(n + 1, dt); } if (tau < 12) live(n - 1, dt); if (tau > 68) GB.world(n + 2);
  for (const k of [...GB.worlds.keys()]) if (Math.abs(k - n) > 2) GB.worlds.delete(k);
};
GB.build = async say => {
  const R = GB.R = new Renderer(document.getElementById('c')), jobs = { ...PROPS, pie: pieMesh, dish: dishMesh, portal: portalMesh, board: boardMesh, drawer: drawerMesh, cloth: clothMesh, leg: legMesh, 'leg~': () => legMesh(30, 11), tape: tapeMesh, ground: groundMesh };
  let t = performance.now();
  for (const [k, f] of Object.entries(jobs)) { LOD = 1; R.addMesh(k, f()); if (PROPS[k]) { LOD = .45; R.addMesh(k + '~', f()); LOD = 1; } if (say) { say(k); if (performance.now() - t > 60) { await new Promise(r => setTimeout(r)); t = performance.now(); } } }
};
