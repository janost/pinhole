'use strict';
// Wiring: simulation step, camera, the two tools (hold = torch, tap = spoon), render passes, and what gets written down.

const N = 512, PN = 64, KEY = V.norm([-.52, .50, -.70]), FOV = 32 * Math.PI / 180, YREF = .016;
const P = {}, G = {}, T_ = {}, STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = {
  time: 0, real: 0, slow: 1, slowT: 9, slowLen: 1, dusk: 0, flash: 0, shake: 0, share: 0, cracked: 0, boil: 0, fade: 0,
  quality: 1, ended: false, lastNoise: -99, surveys: [], seen: {}, noises: 0, frame: 0, ready: false, started: false, paused: false,
};

// ---------------- setup ----------------
function buildMeshes() {
  // Dish: up the inside wall, over the rim, down the fluted outside.
  const prof = [[.998, -.12], [.999, .0], [1.0, .066], [1.006, .098], [1.022, .112], [1.045, .115], [1.068, .112], [1.084, .098], [1.09, .07], [1.088, .045], [1.078, .03], [1.082, .005], [1.085, -.08], [1.08, -.3], [1.07, -.5], [1.06, -.66], [1.045, -.74], [1.02, -.775], [.99, -.79], [.9, -.8]];
  const flute = (th, y, r) => r < 1.04 ? 0 : -.030 * Math.pow(Math.abs(Math.sin(th * 28)), .7) * smooth(.012, -.06, y) * smooth(-.77, -.70, y);
  G.dish = new Mesh().lathe(prof, 336, 0, flute).build();
  // Custard disc, finer towards nothing in particular.
  G.custard = new Mesh().grid(120, 48, (u, v) => { const a = u * Math.PI * 2, r = v * 1.004; return [Math.cos(a) * r, 0, Math.sin(a) * r]; }, 0).build();
  const tb = new Mesh(); tb.vert([-16, -.8, -16], [0, 1, 0], 0); tb.vert([16, -.8, -16], [0, 1, 0], 0); tb.vert([16, -.8, 16], [0, 1, 0], 0); tb.vert([-16, -.8, 16], [0, 1, 0], 0); tb.i.push(0, 1, 2, 0, 2, 3); G.table = tb.build();
  // Spoon, along +x from the tip of the bowl, hollow side up.
  const sw = s => s < .30 ? .185 * Math.pow(Math.sin(Math.PI * Math.pow(s / .30 * .985 + .008, .85)), .62) + .012 * smooth(.2, .30, s) : lerp(.022, .046, smooth(.34, .95, s)) * Math.sqrt(Math.max(0, 1 - Math.pow(smooth(.93, 1, s), 2)) + 1e-3);
  const sc = s => (s < .30 ? -.085 * Math.pow(Math.sin(Math.PI * Math.min(1, s / .30)), .8) : 0) + .075 * smooth(.26, .42, s) - .055 * smooth(.45, 1, s);
  const sheet = off => (u, v) => { const s = clamp(u, .0005, .9995), t = v * 2 - 1, w = sw(s), dep = s < .30 ? .075 * Math.pow(Math.sin(Math.PI * s / .30), .8) : -.006; return [s * 1.9, sc(s) + dep * t * t + off * (1 - t * t * t * t), t * w]; };
  G.spoon = new Mesh().grid(90, 14, sheet(0), 0).grid(90, 14, sheet(-.011), 0).build();
  // Torch, mouth at the origin, body going up +y. Lathe runs top to bottom so normals face out.
  const tr = new Mesh();
  tr.lathe([[.001, .06], [.020, .055], [.030, .02], [.034, .0]], 28, 0);
  tr.lathe([[.034, .52], [.034, .34], [.036, .30], [.030, .28], [.030, .16], [.034, .10], [.040, .06], [.045, .02], [.044, .003], [.036, -.002], [.033, .001]], 36, 1);
  tr.lathe([[.052, .74], [.056, .70], [.056, .56], [.046, .53], [.034, .515]], 30, 2);
  tr.lathe([[.001, 1.72], [.09, 1.715], [.145, 1.68], [.155, 1.60], [.155, .96], [.145, .86], [.10, .79], [.052, .745]], 40, 3);
  G.torch = tr.build();
  const wx = new Mesh().lathe([[.001, .034], [.05, .031], [.078, .028], [.088, .040], [.108, .046], [.13, .036], [.142, .012], [.144, 0]], 60, 0, (th, y, r) => r * (.05 * Math.sin(th * 3 + 1) + .035 * Math.sin(th * 7)) * smooth(.08, .13, r));
  G.wax = wx.build();
  // Crystal: a plain cube; the fragment shader rounds its edges.
  const cube = new Mesh();
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const n = [0, 0, 0]; n[a] = s; const b = (a + 1) % 3, c = (a + 2) % 3, k = cube.n; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0]; p[a] = s; p[b] = i; p[c] = j; cube.vert(p, n, 0); } if (s > 0) cube.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else cube.i.push(k, k + 2, k + 1, k, k + 3, k + 2); }
  G.cube = cube;
  // A tenant, one unit tall, facing +z.
  const m = new Mesh();
  m.tube([-.075, .07, 0], [-.07, .42, 0], .058, .075, 3).tube([.075, .07, 0], [.07, .42, 0], .058, .075, 4);
  m.ball([-.078, .035, .03], [.062, .045, .10], 3, 8, 5).ball([.078, .035, .03], [.062, .045, .10], 4, 8, 5);
  m.tube([0, .43, 0], [0, .72, 0], .135, .115, 0, 10);
  m.tube([-.165, .47, 0], [-.145, .73, 0], .040, .050, 5, 6).tube([.165, .47, 0], [.145, .73, 0], .040, .050, 6, 6);
  m.ball([-.167, .42, 0], [.045, .05, .045], 5, 7, 5).ball([.167, .42, 0], [.045, .05, .045], 6, 7, 5);
  m.ball([0, .86, 0], [.098, .108, .102], 1, 12, 8);
  m.ball([0, .895, 0], [.125, .118, .13], 2, 14, 6, 0, .5).lathe([[.12, .905], [.165, .895], [.168, .885], [.10, .885]], 14, 2);
  m.tube([-.20, 1.02, -.42], [-.20, 1.02, .42], .028, .028, 7, 6);
  G.man = m;
  // Post, ball finial, top rail, mid rail. Rail parts run 0..1 along y and are stretched in the shader.
  const r = new Mesh(), pr = .00105;
  r.grid(7, 3, (u, v) => { const a = u * 6.2832, k = v * 3, h = k < 1 ? .0014 * k : k < 2 ? .0014 + .0008 * (k - 1) : .0022 + .0213 * (k - 2), q = pr * (k < 1 ? 2.1 : k < 2 ? 2.1 - 1.1 * (k - 1) : 1); return [Math.cos(a) * q, h, Math.sin(a) * q]; }, 1, -1);
  r.ball([0, .0245, 0], [pr * 1.9, pr * 1.9, pr * 1.9], 2, 7, 5);
  for (const tag of [3, 4]) r.grid(6, 1, (u, v) => { const a = u * 6.2832; return [Math.cos(a) * .00095, v, Math.sin(a) * .00095]; }, tag, -1);
  G.rail = r;
  G.dome = new Mesh().ball([0, 0, 0], [1, 1, 1], 0, 14, 6, 0, .52);
}

function buildInstances(seedFn) {
  // Two loose layers of sugar, sorted into tiles so only the visible ones are drawn.
  const R = rng(7), tiles = Array.from({ length: 64 }, () => []);
  const add = (sp, layer, lo, hi) => {
    for (let x = -1; x < 1; x += sp) for (let z = -1; z < 1; z += sp) {
      const a = x + (R() + R() - 1) * sp * .8, b = z + (R() + R() - 1) * sp * .8, r = Math.hypot(a, b); if (r > .992) continue;
      const s = lo + (hi - lo) * Math.pow(R(), 1.6), q = [R() - .5, R() - .5, R() - .5, R() - .5], l = Math.hypot(...q);
      tiles[Math.min(7, (a + 1) * 4 | 0) * 8 + Math.min(7, (b + 1) * 4 | 0)].push([a, b, s, layer, q[0] / l, q[1] / l, q[2] / l, q[3] / l, .02, R(), .75 + R() * .5, .6 + R() * .5]);
    }
  };
  add(.0165, 0, .014, .021); add(.0118, 1, .0085, .0165);
  let o = 0; G.tiles = tiles.map((t, i) => { const e = { start: o, n: t.length, x: ((i >> 3) + .5) / 4 - 1, z: ((i & 7) + .5) / 4 - 1, live: 1 }; o += t.length; return e; });
  G.order = G.tiles.slice();
  G.sugarData = new Float32Array(tiles.flat().flat());
  G.sugarBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, G.sugarBuf); gl.bufferData(gl.ARRAY_BUFFER, G.sugarData, gl.STATIC_DRAW);
  G.sugar = G.cube.build(() => instanced(G.sugarBuf, 3));

  const dyn = bytes => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW); return b; };
  G.folkBuf = dyn(Folk.buf.byteLength); G.folk = G.man.build(() => instanced(G.folkBuf, 3));
  G.railBuf = dyn(Folk.railBuf.byteLength); G.rails = G.rail.build(() => instanced(G.railBuf, 2));
  G.chipBuf = dyn(Fx.chipBuf.byteLength); G.chips = G.cube.build(() => instanced(G.chipBuf, 3));
  const quad = attrs => { const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); if (attrs) attrs(); gl.bindVertexArray(null); return vao; };
  G.lampQuad = quad(() => instanced(G.railBuf, 2)); G.quad = quad();
  G.dustBuf = dyn(Fx.dustBuf.byteLength); G.dustQuad = quad(() => instanced(G.dustBuf, 2));
  const nb = 4200, bb = new Float32Array(nb * 4); for (let i = 0; i < nb; i++) { const a = R() * 6.2832, r = Math.sqrt(R()) * .985; bb.set([Math.cos(a) * r, Math.sin(a) * r, R(), R()], i * 4); }
  const bub = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bub); gl.bufferData(gl.ARRAY_BUFFER, bb, gl.STATIC_DRAW); G.nb = nb; G.domes = G.dome.build(() => instanced(bub, 1));
  G.blank = gl.createVertexArray();
}

// ---------------- loose bits: amber chips, sugar, sparks, smoke ----------------
const Fx = {
  chips: [], dust: [], chipBuf: new Float32Array(320 * 12), dustBuf: new Float32Array(260 * 8),
  chip(x, y, z, vx, vy, vz, size, B) { if (this.chips.length > 310) this.chips.shift(); const R = Math.random, q = [R() - .5, R() - .5, R() - .5, R() - .5], l = Math.hypot(...q); this.chips.push({ p: [x, y, z], v: [vx, vy, vz], q: q.map(k => k / l), ax: V.norm([R() - .5, R() - .5, R() - .5]), w: (R() - .5) * 40, s: size, B, k: [R(), .3 + R() * .5, .5 + R() * .6], life: 4 + R() * 5 }); },
  puff(x, y, z, vx, vy, vz, size, grow, life, rgb, a, drag = 1.5) { if (this.dust.length > 250) return; this.dust.push({ p: [x, y, z], v: [vx, vy, vz], s: size, g: grow, life, t: 0, rgb, a, drag }); },
  update(dt) {
    for (const c of this.chips) {
      c.life -= dt; if (c.rest) { if (c.life < .6) c.s *= 1 - Math.min(1, dt * 5); continue; }
      c.v[1] -= 1.9 * dt; for (let k = 0; k < 3; k++) c.p[k] += c.v[k] * dt;
      const h = c.w * dt / 2, s = Math.sin(h), [ax, ay, az] = c.ax, bw = Math.cos(h), [x, y, z, w] = c.q; const bx = ax * s, by = ay * s, bz = az * s;
      c.q = [bw * x + bx * w + by * z - bz * y, bw * y - bx * z + by * w + bz * x, bw * z + bx * y - by * x + bz * w, bw * w - bx * x - by * y - bz * z];
      const r = Math.hypot(c.p[0], c.p[2]), g = r < .99 ? ground(c.p[0], c.p[2]) : r < 1.09 ? .115 : -.8;
      if (c.p[1] < g + c.s * .2 && c.v[1] < 0) { if (Math.abs(c.v[1]) > .22) { c.v[1] *= -.35; c.v[0] *= .6; c.v[2] *= .6; c.w *= .6; c.p[1] = g + c.s * .2; } else { c.rest = true; c.p[1] = g + c.s * .15; } }
    }
    this.chips = this.chips.filter(c => c.life > 0);
    for (const d of this.dust) { d.t += dt; const k = Math.exp(-d.drag * dt); for (let i = 0; i < 3; i++) { d.v[i] *= k; d.p[i] += d.v[i] * dt; } d.s += d.g * dt; if (d.a < 0) d.v[1] -= .5 * dt; }
    this.dust = this.dust.filter(d => d.t < d.life);
  },
  write() {
    let o = 0; for (const c of this.chips) { this.chipBuf.set([...c.p, c.s, ...c.q, c.B, ...c.k], o); o += 12; }
    o = 0; for (const d of this.dust) { const k = d.t / d.life, a = d.a < 0 ? d.a * (1 - k) : d.a * Math.min(1, k * 6) * (1 - k); this.dustBuf.set([...d.p, d.s, ...d.rgb, a], o); o += 8; }
  },
};

// ---------------- reading the simulation back ----------------
const Probe = {
  a: new Float32Array(PN * PN * 4), wait: null,
  init() { this.buf = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, PN * PN * 16, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); },
  request(force) {
    if (this.wait) { const s = force ? gl.clientWaitSync(this.wait, gl.SYNC_FLUSH_COMMANDS_BIT, 0) : gl.clientWaitSync(this.wait, 0, 0); if (s === gl.TIMEOUT_EXPIRED) return; gl.deleteSync(this.wait); this.wait = null; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.a); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.stats(); }
    this.render(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buf); gl.readPixels(0, 0, PN, PN, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.wait = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  },
  render() { bindTo(T_.probe); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); P.probe.use(); full(); },
  now() { this.render(); gl.readPixels(0, 0, PN, PN, gl.RGBA, gl.FLOAT, this.a); this.stats(); },
  at: (x, z) => { const i = clamp((x / 1.04 * .5 + .5) * PN | 0, 0, PN - 1), j = clamp((z / 1.04 * .5 + .5) * PN | 0, 0, PN - 1), o = (j * PN + i) * 4, a = Probe.a; return { S: a[o], L: a[o + 1], T: a[o + 2], C: a[o + 3] }; },
  stats() {
    let glass = 0, n = 0, cr = 0, boil = 0, hot = 0; const a = this.a, tile = new Float32Array(64), tn = new Float32Array(64);
    for (let j = 0; j < PN; j++) for (let i = 0; i < PN; i++) {
      const x = (i + .5) / PN * 2.08 - 1.04, z = (j + .5) / PN * 2.08 - 1.04; if (x * x + z * z > .94) continue; const o = (j * PN + i) * 4; n++;
      if (a[o + 1] > .0045 && a[o] < .008) glass++; if (a[o + 3] > .05) cr++; if (a[o + 2] > 1.1 && a[o + 1] > .003) boil++; if (a[o + 2] > .5) hot++;
      const k = clamp((x + 1) * 4 | 0, 0, 7) * 8 + clamp((z + 1) * 4 | 0, 0, 7); tile[k] = Math.max(tile[k], a[o]);
    }
    state.share = glass / n; state.cracked = cr / n; state.boil = Math.min(1, boil / 60); state.hot = hot / n;
    G.tiles && G.tiles.forEach((t, k) => t.live = tile[k] > .0004 || t.n < 60 ? 1 : 0);
  },
};
function ground(x, z) { const q = Probe.at(x, z); return Math.max(q.S * .95 + q.L * .8, q.S * .4 + q.L); }

// ---------------- camera ----------------
const Cam = {
  t: [.10, .040, .30], d: .40, yaw: .42, pitch: .09, goal: null, intro: 0, eye: [0, 0, 0], userPitch: 0,
  home() { const k = clamp(1.45 / (canvas.width / canvas.height), 1, 2.1); return { t: [0, -.16, .84], d: 5.05 * k, yaw: 0 }; },
  basePitch(d) { return lerp(.25, .80, Math.pow(smooth(.2, 2.9, d), .72)); },
  begin() { this.t = [.10, .044, .29]; this.d = .44; this.yaw = .46; this.pitch = .085; this.goal = { t: this.t.slice(), d: this.d, yaw: this.yaw }; this.intro = 0; this.userPitch = 0; },
  update(dt) {
    const g = this.goal;
    if (this.intro >= 0) {
      this.intro += dt * (this.hurry ? 5 : 1);
      const k = clamp((this.intro - 7) / 11), e = k * k * k * (k * (k * 6 - 15) + 10), h = this.home();
      if (k > 0 && !state.seen.reveal) { state.seen.reveal = 1; Deed.say('The desert is the top of a pudding (hereinafter ‘the Premises’).', false); }
      const ld = Math.exp(lerp(Math.log(.44), Math.log(h.d), e)); this.d = ld * (1 + .0);
      const m = smooth(.0, .9, (this.d - .44) / (h.d - .44) * 1.3);
      this.t = V.mix([.10 - this.intro * .0045, .044, .29], h.t, m); this.yaw = lerp(.46 - this.intro * .010, 0, smooth(0, 1, e)); this.pitch = lerp(.085 + this.intro * .002, this.basePitch(h.d), smooth(.1, 1, e));
      if (k >= 1) { this.intro = -1; this.goal = { ...h, t: h.t.slice() }; state.started = true; Deed.say('You are holding a torch (hereinafter ‘the Weather’).'); document.getElementById('how').classList.add('on'); Input.resume(); }
    } else {
      const s = 1 - Math.exp(-6 * dt), idle = state.real - Input.last > 14 ? 1 : 0; this.drift = damp(this.drift || 0, idle, .5, dt);
      g.yaw += dt * .022 * this.drift;
      this.d = Math.exp(lerp(Math.log(this.d), Math.log(g.d), s)); this.t = V.mix(this.t, g.t, s); this.yaw = lerp(this.yaw, g.yaw, s);
      this.pitch = lerp(this.pitch, clamp(this.basePitch(g.d) + this.userPitch, .055, 1.45), s);
    }
    const cp = Math.cos(this.pitch); let e = [this.t[0] + Math.sin(this.yaw) * cp * this.d, this.t[1] + Math.sin(this.pitch) * this.d, this.t[2] + Math.cos(this.yaw) * cp * this.d];
    // Stay above the dunes and the rim.
    const r = Math.hypot(e[0], e[2]), floor = r < .98 ? ground(e[0], e[2]) + .028 : r < 1.13 ? .155 : -.6; this.lift = damp(this.lift || 0, Math.max(0, floor - e[1]), 7, dt); e[1] += this.lift;
    this.eye = e;
  },
  matrices(w, h) {
    const near = clamp(this.d * .06, .012, .4), far = this.d + 14, sh = STILL ? 0 : state.shake;
    const tgt = [this.t[0] + (Math.random() - .5) * sh * this.d, this.t[1] + (Math.random() - .5) * sh * this.d, this.t[2]];
    const v = M.look(this.eye, tgt, [0, 1, 0]), p = M.persp(FOV, w / h, near, far); this.near = near; this.far = far;
    this.vp = M.mul(p, v); const t = Math.tan(FOV / 2); this.right = [v[0], v[4], v[8]]; this.up = [v[1], v[5], v[9]]; this.fwd = [-v[2], -v[6], -v[10]];
    this.rx = V.mul(this.right, t * w / h); this.ry = V.mul(this.up, t);
    // Mirror the scene in the glass.
    this.mvp = M.mul(this.vp, M.mirrorY(YREF)); this.meye = [this.eye[0], 2 * YREF - this.eye[1], this.eye[2]];
  },
  ray(px, py) { const nx = px / innerWidth * 2 - 1, ny = 1 - py / innerHeight * 2; return V.norm(V.add(this.fwd, V.add(V.mul(this.rx, nx), V.mul(this.ry, ny)))); },
  pick(px, py, y = .02) { const d = this.ray(px, py); if (d[1] > -.004) return null; const t = (y - this.eye[1]) / d[1]; return [this.eye[0] + d[0] * t, this.eye[2] + d[2] * t]; },
};

// ---------------- hands ----------------
const Torch = {
  at: [.3, .2], pos: [.3, .02, .2], power: 0, lit: false, out: 1, tip: [0, .4, 0], axis: [0, 1, 0], glow: 0,
  update(dt) {
    const want = Input.over && state.started && Spoon.t > .5 ? 0 : 1; this.out = damp(this.out, this.lit ? 0 : want, 5, dt);
    const k = 1 - Math.exp(-(this.lit ? 16 : 11) * dt); this.pos[0] += (this.at[0] - this.pos[0]) * k; this.pos[2] += (this.at[1] - this.pos[2]) * k;
    this.pos[1] = damp(this.pos[1], ground(this.pos[0], this.pos[2]) + .002, 8, dt);
    this.power = damp(this.power, this.lit ? 1 : 0, this.lit ? 9 : 14, dt); if (this.power < .004) this.power = 0;
    this.glow = damp(this.glow, this.lit ? 1 : 0, this.lit ? .8 : .35, dt);
    const f = V.norm([Cam.fwd[0], 0, Cam.fwd[2]]), r = Cam.right; this.axis = V.norm([r[0] * .62 + f[0] * .42, 1.0, r[2] * .62 + f[2] * .42]);
    const o = this.out * this.out, wob = this.power * .0025; const len = lerp(.36, .30, this.power) + o * 2.1;
    this.tip = V.add(this.pos, V.mul(this.axis, len)); this.tip[0] += r[0] * o * 1.4 + (Math.random() - .5) * wob; this.tip[2] += r[2] * o * 1.4 + (Math.random() - .5) * wob;
  },
  matrix() { const y = this.axis, x = V.norm(V.cross(y, [0, 0, 1])), z = V.cross(x, y); return M.frame(x, y, z, this.tip, 1.4); },
};
const Spoon = {
  t: 9, hit: [0, 0, 0], struck: true,
  strike(x, z) { if (this.t < .42) return; this.t = 0; this.struck = false; this.hit = [x, ground(x, z), z]; const f = V.norm([Cam.fwd[0], 0, Cam.fwd[2]]), r = Cam.right; this.hx = V.norm([r[0] * .55 + f[0] * .40, .72, r[2] * .55 + f[2] * .40]); },
  rest() { const x = V.norm([-.16, .012, -1]), y = [0, 1, 0], z = V.norm(V.cross(x, y)); return { x, y: V.cross(z, x), z, p: [2.20, -.8 + .099, 1.95] }; },
  update(dt) { this.t += dt; if (!this.struck && this.t > .13) { this.struck = true; impact(this.hit[0], this.hit[2]); } },
  matrix() {
    const a = this.rest(); let k = 0, back = 0;
    if (this.t < .13) k = Math.pow(this.t / .13, 2.2); else if (this.t < .30) k = 1; else { const u = clamp((this.t - .30) / .75); k = 1 - u * u * (3 - 2 * u); back = Math.sin(u * Math.PI) * .7; }
    if (k <= 0) return M.frame(a.x, a.y, a.z, a.p);
    const x = this.hx, z0 = V.norm(V.cross(x, [0, 1, 0])), y0 = V.cross(z0, x);
    // The bowl's underside meets the crust: its lowest point sits .27 along and .096 below the spoon's axis.
    const p1 = V.sub(this.hit, V.add(V.mul(x, .20), V.mul(y0, -.088)));
    const X = V.norm(V.mix(a.x, x, k)), Y0 = V.norm(V.mix(a.y, y0, k)), Z = V.norm(V.cross(X, Y0)), Y = V.cross(Z, X), p = V.mix(a.p, p1, k); p[1] += Math.sin(k * Math.PI) * .7 + back * .4;
    return M.frame(X, Y, Z, p);
  },
};

function impact(x, z) {
  const q = Probe.at(x, z), near = [[0, 0], [.03, 0], [-.03, 0], [0, .03], [0, -.03]].map(([a, b]) => Probe.at(x + a, z + b)), glass = Math.max(...near.map(p => p.L)) > .004 && q.T < .62, R = Math.random, pan = V.dot([x, 0, z], Cam.right) * .8;
  state.shake = Math.max(state.shake, .008);
  if (!glass) {
    Sound.thud(pan); T_.dent = [x, z, .016, .11]; Folk.jolt(x, z, .35);
    if (q.S > .004) for (let i = 0; i < 46; i++) { const a = R() * 6.283, s = .10 + R() * .34; Fx.chip(x + Math.cos(a) * .05, ground(x, z) + .008, z + Math.sin(a) * .05, Math.cos(a) * s, .25 + R() * .5, Math.sin(a) * s, .007 + R() * .008, 0); }
    say('thud', q.T >= .62 ? 'A spoon was put into the lake. Nothing came of it.' : 'A spoon has been set down on the desert. Sand was displaced.'); return;
  }
  const big = state.share > .80 && state.cracked < .35, reach = big ? 2.3 : .60;
  state.slowT = 0; state.slowLen = big ? 2.4 : 1.0; state.slowMin = big ? .07 : .14; state.flash = 1; state.shake = big ? .035 : .018; T_.dent = [x, z, big ? .034 : .026, big ? .13 : .10];
  const res = Crust.crack(x, z, reach, state.time, state.cracked < .004);
  const lost = Folk.collapse(res.broken, o => { for (let i = 0; i < 3; i++) Fx.chip(o.x, ground(o.x, o.z) + .012, o.z, (R() - .5) * .3 + (o.x - x) * .5, .25 + R() * .3, (R() - .5) * .3 + (o.z - z) * .5, .007, 0); });
  Folk.jolt(x, z, reach); Sound.crack(pan, big, state.dusk);
  const B = .45, n = big ? 150 : 70; for (let i = 0; i < n; i++) { const a = R() * 6.283, s = .08 + R() * (big ? .8 : .5), r = R() * .10; Fx.chip(x + Math.cos(a) * r, ground(x, z) + .01, z + Math.sin(a) * r, Math.cos(a) * s, .25 + R() * (big ? 1.0 : .7), Math.sin(a) * s, .005 + R() * R() * .022, B); }
  state.surveys.push({ at: state.time + 1.9, hit: res.hit }); state.lastNoise = state.time; state.noises++;
  if (big && Cam.goal.d > 2.4) { Cam.goal.d = 1.9; Cam.goal.t = [x * .5, .03, z * .5]; } // lean in for this one
  const line = big ? 'The whole of the Premises has made a noise (hereinafter ‘the Noise’).' : [null, 'A noise was heard (hereinafter ‘the Noise’).', 'There has been further noise (hereinafter ‘the Further Noise’).', 'The Tenants have asked whether the Noise lives here now.', 'The Noise has been given a chair at meetings.'][Math.min(4, state.noises)];
  if (state.noises < 5 || big) Deed.say(line); else if (state.noises % 6 === 0) Deed.say('Noise no. ' + state.noises + '. The Tenants no longer look up.');
  if (lost > 12) say('lost', 'Some of the Handrail was standing on the Noise. It will be replaced.');
}
function say(key, text, record) { if (state.seen[key]) return; state.seen[key] = 1; Deed.say(text, record); }

// ---------------- input ----------------
const Input = {
  last: 0, over: false, down: null, pts: new Map(), pinch: null,
  init() {
    const c = canvas; c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('pointerdown', e => {
      this.last = state.real; Sound.start(); try { c.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ } this.pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (!state.started) { Cam.hurry = true; return; }
      if (this.pts.size === 2) { this.release(false); this.pinch = this.span(); return; }
      const h = Cam.pick(e.clientX, e.clientY), on = h && Math.hypot(...h) < 1.0 && e.button === 0;
      this.down = { x: e.clientX, y: e.clientY, t: state.real, on, moved: 0, px: e.clientX, py: e.clientY }; if (on) { this.over = true; Torch.at = h; if (Torch.out > .5) { Torch.pos[0] = h[0]; Torch.pos[2] = h[1]; } }
    });
    c.addEventListener('pointermove', e => {
      this.last = state.real; const p = [e.clientX, e.clientY], q = this.pts.get(e.pointerId); if (q) this.pts.set(e.pointerId, p);
      if (!state.started) return;
      if (this.pinch && this.pts.size === 2) { const s = this.span(), a = this.pinch; this.zoom(a.d / s.d, s.x, s.y); this.orbit(s.x - a.x, s.y - a.y); this.pinch = s; return; }
      const h = Cam.pick(...p), on = h && Math.hypot(...h) < 1.0;
      const d = this.down;
      if (d) { d.moved += Math.hypot(p[0] - d.px, p[1] - d.py); if (!d.on) this.orbit(p[0] - d.px, p[1] - d.py); d.px = p[0]; d.py = p[1]; }
      if (d && d.on && h) { const r = Math.hypot(...h), k = r > .975 ? .975 / r : 1; Torch.at = [h[0] * k, h[1] * k]; }
      else if (!d) { this.over = !!on && e.pointerType !== 'touch'; if (on) Torch.at = h; c.style.cursor = on ? 'none' : 'grab'; }
    });
    const up = e => { this.pts.delete(e.pointerId); if (this.pts.size < 2) this.pinch = null; this.release(e.type === 'pointerup'); if (e.pointerType === 'touch') this.over = false; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', () => { if (!this.down) this.over = false; });
    c.addEventListener('wheel', e => { e.preventDefault(); this.last = state.real; if (!state.started) { Cam.hurry = true; return; } this.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * .0016), e.clientX, e.clientY); }, { passive: false });
    addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (k === 'm') toggleSound(); else if (k === 'r') another(); else if (k === 'h') document.body.classList.toggle('bare'); else if (!state.started) { Cam.hurry = true; } });
    addEventListener('blur', () => this.release(false));
  },
  // Someone who pressed during the opening and is still holding gets their torch.
  resume() { const p = [...this.pts.values()][0], h = p && Cam.pick(...p); if (h && Math.hypot(...h) < 1) { this.over = true; Torch.at = h; this.down = { x: p[0], y: p[1], t: state.real, on: true, moved: 0, px: p[0], py: p[1] }; } },
  span() { const [a, b] = [...this.pts.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) + 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; },
  orbit(dx, dy) { Cam.goal.yaw -= dx * .0055; Cam.userPitch = clamp(Cam.userPitch + dy * .004, -.75, .75); },
  zoom(f, px, py) {
    const g = Cam.goal, h = Cam.home(), d0 = g.d, d1 = clamp(d0 * f, .24, h.d * 1.25), p = Cam.pick(px, py, .03); g.d = d1;
    if (d1 < d0 && p) { const r = Math.hypot(...p), k = r > 1.02 ? 1.02 / r : 1, a = 1 - d1 / d0; g.t[0] += (p[0] * k - g.t[0]) * a; g.t[2] += (p[1] * k - g.t[2]) * a; g.t[1] += (.030 - g.t[1]) * a; }
    else if (d1 > d0) { const a = clamp((d1 - d0) / Math.max(.05, h.d - d0)); g.t = V.mix(g.t, h.t, a); if (d1 > h.d * .95) Cam.userPitch *= .6; }
  },
  release(tap) {
    const d = this.down; this.down = null; const was = Torch.lit; Torch.lit = false;
    if (d && d.on && tap && !was && d.moved < 14) Spoon.strike(Torch.at[0], Torch.at[1]);
  },
  update() { const d = this.down; if (d && d.on && !Torch.lit && (state.real - d.t > .16 || d.moved > 14)) { Torch.lit = true; Sound.ignite(); } },
};
function toggleSound() { Sound.start(); Sound.mute(Sound.on); document.getElementById('mute').textContent = Sound.on ? 'Mute' : 'Unmute'; }
function another() {
  seedPudding(); Crust.reset(); Folk.reset(); Folk.caravan = null; for (const p of Folk.people) if (p.st === 'caravan') p.st = 'stroll'; Fx.chips = []; Fx.dust = []; Object.assign(state, { dusk: 0, share: 0, cracked: 0, ended: false, surveys: [], seen: { reveal: 1 }, noises: 0, fade: 0 });
  Cam.goal = Cam.home(); Cam.userPitch = 0; Cam.yaw = Math.atan2(Math.sin(Cam.yaw), Math.cos(Cam.yaw));
  Deed.reset(); Deed.say('A new pudding has been brought. The Tenants have the same names.', false); document.getElementById('more').classList.remove('on');
}

// ---------------- simulation ----------------
function seedPudding(s = Math.random() * 90 + 3) {
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  for (const t of T_.sim) { bindTo(t); P.seed.use({ uSeed: s }); full(); }
  T_.cur = 0; T_.dent = null; bindSim(); Probe.wait && gl.deleteSync(Probe.wait); Probe.wait = null;
  // Crystals remember how deep the sugar was where they started, so they know when to go.
  bindTo(T_.sim[0]); gl.readBuffer(gl.COLOR_ATTACHMENT0); const a = new Float32Array(N * N * 4); gl.readPixels(0, 0, N, N, gl.RGBA, gl.FLOAT, a);
  const d = G.sugarData; for (let o = 0; o < d.length; o += 12) { const i = clamp((d[o] / 2.08 + .5) * N | 0, 0, N - 1), j = clamp((d[o + 1] / 2.08 + .5) * N | 0, 0, N - 1); d[o + 8] = Math.max(.004, a[(j * N + i) * 4]); }
  gl.bindBuffer(gl.ARRAY_BUFFER, G.sugarBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); Probe.now();
}
function bindSim() { const t = T_.sim[T_.cur]; bindTex('s0', t.t[0]); bindTex('s1', t.t[1]); }
function full() { gl.bindVertexArray(G.blank); gl.drawArrays(gl.TRIANGLES, 0, 3); }

function simulate(dt) {
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  const steps = 3, h = Math.min(dt, .034) / steps, dent = T_.dent || [0, 0, 0, .1]; T_.dent = null;
  for (let i = 0; i < steps; i++) {
    const to = T_.sim[1 - T_.cur]; bindTo(to); bindSim(); P.sim.use({ uHeat: [Torch.pos[0], Torch.pos[2], Torch.power, h], uDent: dent }); full(); T_.cur = 1 - T_.cur;
  }
  bindSim();
  if (Crust.woke.length) {
    bindTo(T_.stamp[T_.cur]); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.bindVertexArray(Crust.vao);
    for (const p of Crust.woke) { P.stamp.use({ uC: p.cv }); gl.drawArrays(gl.TRIANGLES, p.start, p.count); }
    gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
  }
  bindTo(T_.height); P.height.use(); full(); bindTex('sH', T_.height.t[0]);
  bindTo(T_.disp); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); P.disp.use(); gl.bindVertexArray(Crust.vao); gl.drawArrays(gl.TRIANGLES, 0, Crust.total); bindTex('sDisp', T_.disp.t[0]);
}

function step(real) {
  state.real += real; state.slowT += real;
  state.slow = state.slowT < state.slowLen ? lerp(state.slowMin, 1, smooth(.25, 1, state.slowT / state.slowLen)) : 1;
  const dt = real * state.slow; state.time += dt; state.frame++;
  Input.update(); Cam.update(real); Cam.matrices(T_.w, T_.h); Torch.update(real); Spoon.update(real);
  state.flash = damp(state.flash, 0, 3.2, dt); state.shake = damp(state.shake, 0, 7, real); state.fade = damp(state.fade, 1, .9, real);
  Crust.update(dt, state.time); simulate(dt);
  const calm = !Torch.lit && state.time - state.lastNoise > 1.2;
  for (const s of state.surveys) if (state.time > s.at && !Torch.lit) { s.done = true; Folk.survey(s.hit.filter(p => Crust.plates.includes(p)), Probe.at); if (Folk.loops.length) say('proposed', 'The Tenants have assessed the Noise. A handrail is proposed (hereinafter ‘the Handrail’).'); }
  state.surveys = state.surveys.filter(s => !s.done);
  Folk.update(dt, { probe: Probe.at, torch: { x: Torch.pos[0], z: Torch.pos[2], on: Torch.power > .3 }, calm, dusk: state.dusk, plateAt: (x, z) => Crust.at(x, z) || Crust.plates[0] });
  emit(dt); Fx.update(dt); chronicle(real); Deed.update(real);
  const live = Folk.built, goal = smooth(30, 330, live); if (goal > state.dusk) state.dusk = damp(state.dusk, goal, .25, real);
  Sound.tick(Torch.power, state.boil, state.dusk, state.slow);
  if (state.frame % 3 === 0) Probe.request();
}

function emit(dt) {
  const R = Math.random, t = Torch; if (t.power < .3) return; const q = Probe.at(t.pos[0], t.pos[2]);
  if (R() < dt * 26) { const a = R() * 6.283, r = .04 + R() * .13; Fx.puff(t.pos[0] + Math.cos(a) * r, t.pos[1] + .01, t.pos[2] + Math.sin(a) * r, Math.cos(a) * .12, .10 + R() * .18, Math.sin(a) * .12, .02 + R() * .02, .07, 1.4 + R(), q.T > 1.6 ? [.30, .27, .25] : [.55, .54, .55], q.T > 1.6 ? .16 : .07); }
  if (R() < dt * (q.S > .003 ? 60 : 18)) { const a = R() * 6.283, s = .15 + R() * .5; Fx.puff(t.pos[0] + Math.cos(a) * .05, t.pos[1] + .01, t.pos[2] + Math.sin(a) * .05, Math.cos(a) * s, .12 + R() * .45, Math.sin(a) * s, .0016 + R() * .0016, 0, .3 + R() * .7, [9, 4.2, 1.1], -1, 1.2); }
}

// What the Tenants write down, and when.
function chronicle() {
  const s = state; if (!s.started) return;
  if (Torch.power > .8 && s.boil > 0) say('warm', 'The Tenants report a warm spell (hereinafter ‘Summer’).');
  if (s.boil > 0 && !Torch.lit) document.getElementById('how').classList.remove('on');
  if (s.share > .03) say('lake', 'Part of the desert is now a lake (hereinafter ‘the Improvements’).');
  const t = Torch, k = s.dwell || (s.dwell = { x: 9, z: 9, since: 0 });
  if (!t.lit || Math.hypot(t.pos[0] - k.x, t.pos[2] - k.z) > .08) Object.assign(k, { x: t.pos[0], z: t.pos[2], since: s.time }); else if (s.time - k.since > 6) say('burnt', 'One area has been overdone. The Tenants will use it as a car park.');
  if (s.share > .42) say('half', 'More than half of the desert is lake. The Tenants have begun to call it the front.');
  if (s.share > .86 && s.hot < .1) say('all', 'There is no desert left. It is all one window, and the Tenants are standing round the edge of it.');
  const inches = Folk.length * 50 / 25.4;
  if (inches > 20) say('r1', 'Twenty inches of Handrail have been fitted, at the Tenants’ expense.');
  if (s.dusk > .35) say('lamps', 'It is getting dark. The Tenants have put lamps on the Handrail so that people can see where not to fall.');
  if (Folk.built > 330 && s.dusk > .86 && !Folk.loops.length && !s.ended) {
    s.ended = true; Deed.say('In the evenings they walk along it.'); Deed.say('This is recorded as quiet enjoyment.'); setTimeout(() => document.getElementById('more').classList.add('on'), 9000);
  }
}
Folk.events = {
  flee: () => say('flee', 'The Tenants have gone to stand by the edge, where there is a handrail.'),
  statue: p => { const n = FIRST[p.seed * 7 % FIRST.length | 0] + ' ' + LAST[p.seed * 13 % LAST.length | 0]; p.name = n; state.stat = (state.stat || 0) + 1; if (!state.seen.st1) say('st1', n + ' was slow to leave (hereinafter ‘the Monument’).'); else if (!state.seen.st2) say('st2', n + ' was also slow to leave (hereinafter ‘the Other Monument’).'); else if (state.stat === 6) say('st6', 'There are now enough monuments for a tour.'); },
  freed: p => { for (let i = 0; i < 16; i++) { const a = Math.random() * 6.283, s = .05 + Math.random() * .2; Fx.chip(p.x, ground(p.x, p.z) + .01 + Math.random() * .025, p.z, Math.cos(a) * s, .1 + Math.random() * .3, Math.sin(a) * s, .003 + Math.random() * .008, .4); } if (p.name) say('freed', p.name + ' has come out of the caramel and gone home without comment.'); },
  post: o => Sound.post(o, state.dusk),
  melt: () => say('melt', 'Some of the Handrail has become part of the lake. A further handrail is proposed (hereinafter ‘the Handrail’, as before).'),
};

// ---------------- frame ----------------
const ubo = { b: null, d: new Float32Array(16 + 7 * 4) };
function resize() {
  const q = state.quality, dpr = Math.min(devicePixelRatio || 1, 2), cap = Math.sqrt(Math.min(1, 2.3e6 / (innerWidth * innerHeight * dpr * dpr)));
  const w = Math.max(320, Math.round(innerWidth * dpr * cap * q)), h = Math.max(240, Math.round(innerHeight * dpr * cap * q));
  if (T_.w === w && T_.h === h) return; T_.w = w; T_.h = h; canvas.width = w; canvas.height = h;
  if (T_.flat) gl.deleteFramebuffer(T_.flat.f);
  for (const t of T_.screen || []) { gl.deleteFramebuffer(t.f); t.t.forEach(x => gl.deleteTexture(x)); if (t.d) gl.deleteTexture(t.d); }
  if (T_.ms) { gl.deleteFramebuffer(T_.ms.f); gl.deleteRenderbuffer(T_.ms.c); gl.deleteRenderbuffer(T_.ms.z); }
  const rb = fmt => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, T_.samples, fmt, w, h); return r; };
  const c = rb(gl.RGBA16F), z = rb(gl.DEPTH_COMPONENT24), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z); T_.ms = { f, w, h, c, z };
  const hw = w >> 1, hh = h >> 1;
  T_.scene = target(w, h, [tex(w, h, 'rgba16f')], tex(w, h, 'depth', gl.NEAREST));
  T_.flat = target(w, h, [T_.scene.t[0]]);
  T_.refl = target(hw, hh, [tex(hw, hh, 'rgba16f', gl.LINEAR)], tex(hw, hh, 'depth', gl.NEAREST)); bindTex('sRefl', T_.refl.t[0]); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  T_.coc = target(hw, hh, [tex(hw, hh, 'rgba16f')]); T_.bok = target(hw, hh, [tex(hw, hh, 'rgba16f')]);
  T_.bloom = []; for (let i = 1; i <= 5; i++) { const bw = Math.max(4, hw >> i), bh = Math.max(4, hh >> i); T_.bloom.push(target(bw, bh, [tex(bw, bh, 'r11')])); }
  T_.screen = [T_.scene, T_.refl, T_.coc, T_.bok, ...T_.bloom];
}

function shadowMatrix() {
  const wide = smooth(.8, 3.2, Cam.d), S = lerp(clamp(Cam.d * 1.05, .42, 1.2), 2.25, wide), c = V.mix([Cam.t[0], .02, Cam.t[2]], [.25, -.35, .30], wide);
  const v = M.look(V.add(c, V.mul(KEY, 4)), c, [0, 1, 0]), px = 2 * S / T_.shadow.w; v[12] = Math.round(v[12] / px) * px; v[13] = Math.round(v[13] / px) * px;
  T_.shR = S; T_.shC = c; T_.shPx = px; T_.shM = M.mul(M.ortho(S, S, 1, 7), v);
}
function drawSugar(prog, vp, shadowPass) {
  prog.use({ uVP: vp, uEye: Cam.eye }); gl.bindVertexArray(G.sugar.vao); gl.enable(gl.CULL_FACE);
  // Nearest tiles first, so the depth test throws away most of what is behind them.
  const e = shadowPass ? V.mul(KEY, 4) : Cam.eye; for (const t of G.tiles) t.d = Math.hypot(t.x - e[0], t.z - e[2]);
  for (const t of G.order.sort((a, b) => a.d - b.d)) {
    if (!t.live) continue;
    if (shadowPass) { if (Math.hypot(t.x - T_.shC[0], t.z - T_.shC[2]) > T_.shR * 1.5 + .2) continue; }
    else { const w = vp[3] * t.x + vp[7] * .02 + vp[11] * t.z + vp[15], x = vp[0] * t.x + vp[4] * .02 + vp[8] * t.z + vp[12], y = vp[1] * t.x + vp[5] * .02 + vp[9] * t.z + vp[13], m = .22 / Math.tan(FOV / 2); if (w < -.2 || Math.abs(x) > w + m * 1.2 || Math.abs(y) > w + m * 1.2) continue; }
    instanced(G.sugarBuf, 3, t.start * 48); gl.drawElementsInstanced(gl.TRIANGLES, G.sugar.count, gl.UNSIGNED_INT, 0, t.n);
  }
  gl.disable(gl.CULL_FACE);
}
const ID = M.frame([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]);
function solids(prog, vp, eye, clip, mirror) {
  const u = { uVP: vp, uEye: eye, uClip: clip };
  prog.use({ ...u, uM: ID, uKind: 0 }); draw(G.dish);
  prog.use({ uM: T_.mSpoon, uKind: 1 }); draw(G.spoon);
  if (Torch.out < .97) { prog.use({ uM: T_.mTorch, uKind: 2 }); draw(G.torch); }
  if (!mirror) { prog.use({ uM: T_.mWax, uKind: 3 }); draw(G.wax); }
}
function lamps(vp, eye, clip, mode = 0) {
  P.lamp.use({ uVP: vp, uEye: eye, uRx: Cam.rx, uRy: Cam.ry, uMode: mode, uClip: clip, uLens: T_.lens }); gl.bindVertexArray(G.lampQuad); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Folk.railCount);
}

function render() {
  const w = T_.w, h = T_.h, dk = state.dusk;
  Folk.write(); Fx.write();
  gl.bindBuffer(gl.ARRAY_BUFFER, G.folkBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Folk.buf);
  gl.bindBuffer(gl.ARRAY_BUFFER, G.railBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Folk.railBuf, 0, Folk.railCount * 8);
  gl.bindBuffer(gl.ARRAY_BUFFER, G.chipBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Fx.chipBuf, 0, Math.max(12, Fx.chips.length * 12));
  gl.bindBuffer(gl.ARRAY_BUFFER, G.dustBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Fx.dustBuf, 0, Math.max(8, Fx.dust.length * 8));
  T_.lens = [Cam.near, Cam.far, Math.hypot(...V.sub(Cam.eye, Cam.t)), lerp(20, 4.5, smooth(.35, 2.0, Cam.d)) * h / 800];
  T_.mSpoon = Spoon.matrix(); T_.mTorch = Torch.matrix(); T_.mWax = M.frame([1, 0, 0], [0, 1, 0], [0, 0, 1], [-1.66, -.8, 2.30]);
  const shadowNow = state.frame % (state.quality < .8 ? 3 : 2) === 0 || !T_.shM; if (shadowNow) shadowMatrix();
  const d = ubo.d, key = V.mix([3.8, 2.95, 1.98], [.29, .29, .60], smooth(0, 1, dk)); d.set(T_.shM, 0);
  d.set([...Cam.eye, state.time, ...KEY, 1, ...key, T_.shPx, ...Torch.pos, Torch.power, ...Torch.tip, Torch.glow, dk, 2 * Math.tan(FOV / 2) / h, w, h, YREF, state.flash * (STILL ? .25 : 1), 1, state.share], 16);
  gl.bindBuffer(gl.UNIFORM_BUFFER, ubo.b); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d);

  // Pools of lamplight.
  bindTo(T_.lamp); gl.disable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  P.lamp.use({ uMode: 1, uVP: Cam.vp, uEye: Cam.eye, uRx: Cam.rx, uRy: Cam.ry, uClip: -9 }); gl.bindVertexArray(G.lampQuad); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Folk.railCount); gl.disable(gl.BLEND); bindTex('sLamp', T_.lamp.t[0]);

  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  if (shadowNow) {
    bindTex('sShadow', null); bindTo(T_.shadow); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    drawSugar(P.shSugar, T_.shM, true); solids(P.shSolid, T_.shM, Cam.eye, -9);
    P.shFolk.use({ uVP: T_.shM }); draw(G.folk, TENANTS); P.shRail.use({ uVP: T_.shM, uEye: Cam.eye }); draw(G.rails, Folk.railCount); gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  bindTex('sShadow', T_.shadow.d);

  // Mirror image for the glass.
  bindTo(T_.refl); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  if (state.share > .004 || state.boil > 0) {
    solids(P.solid, Cam.mvp, Cam.meye, YREF, true);
    P.folk.use({ uVP: Cam.mvp, uEye: Cam.meye, uClip: YREF - .002 }); draw(G.folk, TENANTS); P.rail.use({ uVP: Cam.mvp, uEye: Cam.meye, uClip: YREF - .002 }); draw(G.rails, Folk.railCount);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); lamps(Cam.mvp, Cam.meye, YREF - .01); gl.depthMask(true); gl.disable(gl.BLEND);
  }

  // Opaque world.
  bindTo(T_.ms); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const eye = { uVP: Cam.vp, uEye: Cam.eye, uClip: -9 };
  drawSugar(P.sugar, Cam.vp, false);
  P.folk.use(eye); draw(G.folk, TENANTS); P.rail.use(eye); draw(G.rails, Folk.railCount); P.chip.use(eye); draw(G.chips, Fx.chips.length);
  solids(P.solid, Cam.vp, Cam.eye, -9); P.custard.use(eye); draw(G.custard);
  P.table.use({ ...eye, uPage: [...Deed.half, Deed.z, Deed.turn] }); draw(G.table);
  P.sky.use({ uEye: Cam.eye, uRx: Cam.rx, uRy: Cam.ry, uRz: Cam.fwd }); full();
  const resolve = bits => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T_.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T_.scene.f); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, bits, gl.NEAREST); };
  bindTex('sBg', null); resolve(gl.COLOR_BUFFER_BIT); bindTex('sBg', T_.scene.t[0]); bindTex('sRefl', T_.refl.t[0]); gl.generateMipmap(gl.TEXTURE_2D);

  // Caramel, looking through to what has just been drawn.
  bindTo(T_.ms); P.crust.use(eye); gl.bindVertexArray(Crust.vao); gl.drawArrays(gl.TRIANGLES, 0, Crust.total);
  gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  if (state.boil > 0 || state.hot > 0) { P.bubble.use(eye); draw(G.domes, G.nb); }
  P.dust.use({ ...eye, uRx: Cam.rx, uRy: Cam.ry }); gl.bindVertexArray(G.dustQuad); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Fx.dust.length);
  gl.blendFunc(gl.ONE, gl.ONE); lamps(Cam.vp, Cam.eye, -9);
  if (Torch.out < .9) { gl.disable(gl.DEPTH_TEST); P.flame.use({ ...eye, uRx: Cam.rx, uRy: Cam.ry, uPilot: .22 * (1 - Torch.out) }); gl.bindVertexArray(G.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
  bindTex('sBg', null); resolve(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  // Lens.
  bindTo(T_.coc); bindTex('sA', T_.scene.t[0]); bindTex('sB', T_.scene.d); P.coc.use({ uLens: T_.lens }); full();
  bindTo(T_.bok); bindTex('sA', T_.coc.t[0]); P.bokeh.use(); full(); bindTo(T_.coc); bindTex('sA', T_.bok.t[0]); P.fill.use(); full();
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (const t of [T_.coc, T_.flat]) { bindTo(t); lamps(Cam.vp, Cam.eye, -9, -1); } gl.disable(gl.BLEND);
  let src = T_.coc.t[0]; T_.bloom.forEach((b, i) => { bindTo(b); bindTex('sA', src); P.down.use({ uFirst: i ? 0 : 1 }); full(); src = b.t[0]; });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = 4; i > 0; i--) { bindTo(T_.bloom[i - 1]); bindTex('sA', T_.bloom[i].t[0]); P.up.use({ uK: .85 }); full(); } gl.disable(gl.BLEND);
  bindTo(null); bindTex('sA', T_.scene.t[0]); bindTex('sB', T_.coc.t[0]); bindTex('sC', T_.bloom[0].t[0]);
  P.final.use({ uG: [state.real, lerp(.80, 1.25, dk), state.fade, 0], uShake: [0, 0] }); full();
}

// ---------------- start ----------------
function init() {
  gl.getExtension('EXT_float_blend');
  for (const k in SH) { try { P[k] = prog(SH[k][0], SH[k][1]); } catch (e) { throw new Error('shader ' + k + ': ' + e.message); } }
  T_.samples = Math.min(4, Math.max(...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)));
  ubo.b = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, ubo.b); gl.bufferData(gl.UNIFORM_BUFFER, ubo.d.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo.b);
  T_.sim = [0, 1].map(() => target(N, N, [tex(N, N, 'rgba32f'), tex(N, N, 'rgba16f')])); T_.stamp = T_.sim.map(t => target(N, N, [t.t[1]]));
  T_.height = target(N, N, [tex(N, N, 'rgba16f')]); T_.disp = target(N, N, [tex(N, N, 'rgba16f')]); T_.lamp = target(256, 256, [tex(256, 256, 'rgba16f')]); T_.probe = target(PN, PN, [tex(PN, PN, 'rgba32f')]);
  const SM = 1536, sd = tex(SM, SM, 'depth'); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); T_.shadow = target(SM, SM, [], sd);
  Folk.reset(); buildMeshes(); buildInstances(); Probe.init(); seedPudding(26.22); Crust.init(); bindTex('sPlate', Crust.tex); Deed.init(); resize(); Cam.begin(); Input.init(); Cam.matrices(T_.w, T_.h);
  Deed.say('This desert is let to one hundred and forty-four persons (hereinafter ‘the Tenants’).', false);
  addEventListener('resize', resize); state.ready = true;
}
let prev = 0;
// Trade resolution for smoothness: jump straight to the size this machine can hold, and creep back up if it turns out to be idle.
const Pace = {
  a: [], cap: 1,
  frame(ms) { // the median, so that one stutter does not cost resolution
    this.a.push(ms); if (this.a.length < 45) return;
    const avg = this.a.sort((x, y) => x - y)[22], q = state.quality; this.a = [];
    if (avg > 21 && q > .5) { this.cap = Math.min(this.cap, q - .02); state.quality = clamp(q * Math.sqrt(17 / avg), .5, 1); resize(); }
    else if (avg < 17.6 && q < this.cap - .04 && (this.idle = (this.idle || 0) + 1) > 7) { this.idle = 0; state.quality = Math.min(this.cap, q + .08); resize(); }
  },
};
function loop(t) {
  requestAnimationFrame(loop); if (state.paused) { prev = t; return; }
  const raw = t - prev; prev = t; step(clamp(raw / 1000, .001, .05)); render(); Pace.frame(raw);
}
function fail(msg) { document.body.classList.add('sorry'); document.getElementById('sorry').textContent = msg; }
(async () => {
  if (!GL_OK) return fail('This pudding needs WebGL 2 with float textures, and this browser has not got them.');
  await Promise.all(['132px "Fell DP SC"', '31px "Fell"', 'italic 34px "Fell"', '50px "Fell SC"'].map(f => document.fonts.load(f).catch(() => 0)));
  try { init(); } catch (e) { console.error(e); return fail('The pudding did not set. ' + String(e.message).slice(0, 300)); }
  document.getElementById('mute').onclick = toggleSound; document.getElementById('more').onclick = another;
  document.body.classList.add('ready'); requestAnimationFrame(t => { prev = t; loop(t); });
})();
