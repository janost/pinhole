// The body nobody sees: a skeleton, a catwalk strut locked to the beat, and the collision
// shapes the clothes hang on. Model space: +z is forward, +y up, +x the model's left.

const BPM = 120, BEAT = 60 / BPM, LOOK_BEATS = 64;
const B = { PEL: 0, SPI: 1, CHE: 2, HEA: 3, UAL: 4, FAL: 5, UAR: 6, FAR: 7, THL: 8, SHL: 9, THR: 10, SHR: 11, FOL: 12, FOR: 13, BELL: 14, ROOT: 15 };
const JOINT = {
  hipY: 1.08, hipX: 0.085, spine: 0.12, chest: 0.16, neck: 0.24, egg: 0.235,
  shoulderX: 0.165, shoulderY: 0.17, upper: 0.28, fore: 0.27, armOut: 0.2,
  thigh: 0.49, shin: 0.47, ankle: 0.12,
};

/** Bind pose: upright, arms slightly out. Garment patterns are cut against these frames. */
const BIND = (() => {
  const J = JOINT, m = [];
  m[B.ROOT] = M.id();
  m[B.PEL] = M.t(0, J.hipY, 0);
  m[B.SPI] = M.t(0, J.hipY + J.spine, 0);
  m[B.CHE] = M.t(0, J.hipY + J.spine + J.chest, 0);
  m[B.HEA] = M.t(0, J.hipY + J.spine + J.chest + J.neck, 0);
  for (const [s, ua, fa, th, sh, fo] of [[1, B.UAL, B.FAL, B.THL, B.SHL, B.FOL], [-1, B.UAR, B.FAR, B.THR, B.SHR, B.FOR]]) {
    m[ua] = M.chain(m[B.CHE], M.t(s * J.shoulderX, J.shoulderY, 0), M.rz(s * J.armOut));
    m[fa] = M.mul(m[ua], M.t(0, -J.upper, 0));
    m[th] = M.t(s * J.hipX, J.hipY, 0);
    m[sh] = M.t(s * J.hipX, J.hipY - J.thigh, 0);
    m[fo] = M.t(s * J.hipX, J.ankle, 0);
  }
  m[B.BELL] = M.t(0, J.hipY + J.spine, 0);
  return m;
})();
const BIND_INV = BIND.map(M.rigidInv);

// Pose = offsets from the bind pose. pel: x,y,z,yaw,roll,pitch · spi/che/hea: yaw,roll,pitch ·
// arms: swing,out,twist,elbow · feet: x,y,z,pitch,yaw
const pose = o => ({
  pel: [0, 0, 0, 0, 0, 0], spi: [0, 0, 0], che: [0, 0, 0], hea: [0, 0, 0],
  aL: [0, 0.1, 0, 0.15], aR: [0, 0.1, 0, 0.15], fL: [0.06, 0, 0, 0, 0.12], fR: [-0.06, 0, 0, 0, -0.12], ...o,
});
const POSES = {
  still: pose({}),
  hip: pose({
    pel: [0.07, -0.02, 0, -0.18, 0.17, 0], spi: [0.05, -0.12, -0.02], che: [0.14, -0.14, -0.06], hea: [0.1, 0.1, 0.02],
    aL: [-0.22, 0.62, -1.3, 1.38], aR: [0.05, 0.16, 0, 0.12], fL: [0.05, 0, -0.03, 0, 0.35], fR: [-0.17, 0, 0.17, 0, -0.45],
  }),
  away: pose({
    pel: [-0.075, -0.025, 0, 0.3, -0.17, 0], spi: [-0.1, 0.1, -0.04], che: [-0.2, 0.14, -0.1], hea: [-0.45, -0.1, -0.08],
    aL: [-0.3, 0.2, 0, 0.1], aR: [-0.3, 0.2, 0, 0.1], fL: [0.13, 0.05, 0.2, 0.35, 0.3], fR: [-0.05, 0, -0.04, 0, -0.35],
  }),
  open: pose({
    pel: [0, -0.02, 0.02, 0, 0, 0], che: [0, 0, -0.14], hea: [0, 0, -0.05],
    aL: [0.1, 1.05, 0, 0.25], aR: [0.1, 1.05, 0, 0.25], fL: [0.1, 0, 0.02, 0, 0.3], fR: [-0.1, 0, -0.02, 0, -0.3],
  }),
};
const lerpPose = (a, b, t) => {
  const o = {};
  for (const k in a) o[k] = a[k].map((x, i) => mix(x, b[k][i], t));
  return o;
};

/** One frame of strut. `p` counts steps; a foot lands each time it crosses an integer. */
function strut(p, st, stride) {
  const a = 0.55 * stride * st.step, th = Math.PI * (p + 0.9);
  const s = -Math.sin(th), c = Math.cos(th);
  const foot = side => {
    const cyc = ((p + 0.9 + (side > 0 ? 0 : 1)) % 2 + 2) % 2;
    let z, y = 0, x = side * st.track, pitch;
    if (cyc < 0.9) {
      const u = cyc / 0.9, e = u * u * (3 - 2 * u);
      z = mix(-a, a, mix(u, e, 0.7));
      y = st.lift * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 1.4);
      x += side * 0.055 * Math.sin(Math.PI * u);
      pitch = mix(0.95, -0.2, smooth(0, 0.8, u)) * Math.max(stride, 0.25);
    } else {
      z = a - (cyc - 0.9) * (2 * a / 1.1);
      pitch = (cyc < 1.05 ? mix(-0.2, 0, (cyc - 0.9) / 0.15) : 0.95 * Math.pow(smooth(1.35, 2, cyc), 1.3)) * Math.max(stride, 0.25);
    }
    y += Math.max(0, Math.sin(pitch)) * 0.13;
    z += Math.max(0, 1 - Math.cos(pitch)) * 0.1;
    return [x, y, z, pitch, side * 0.08];
  };
  const S = st.swing * (0.35 + 0.65 * stride);
  return {
    pel: [st.sway * s, -0.035 - st.bounce * Math.cos(2 * th), 0, 0.2 * c * stride, st.hike * s, 0.02],
    spi: [-0.1 * c, -st.hike * 0.55 * s, -st.lean * 0.5],
    che: [-0.24 * c * stride, -st.hike * 0.7 * s, -st.lean * 0.5 + 0.015 * Math.cos(2 * th)],
    hea: [0.13 * c * stride, st.hike * 0.3 * s, st.lean * 0.7],
    aL: [S * c - 0.06, st.armOut, 0, 0.16 + 0.22 * Math.max(0, c)],
    aR: [-S * c - 0.06, st.armOut, 0, 0.16 + 0.22 * Math.max(0, -c)],
    fL: foot(1), fR: foot(-1),
  };
}
const STRUT = { step: 0.6, track: 0.012, lift: 0.1, sway: 0.045, bounce: 0.014, hike: 0.13, lean: 0.12, swing: 0.42, armOut: 0.08 };

// --- choreography: 64 beats per look -------------------------------------------------------

const CUE = { enter: 4, front: 36, turn: 48, leave: 52, dark: 62 };
const START_Z = -20.6;
const strideAt = b => b < 44 ? smooth(CUE.enter - 0.5, CUE.enter + 2, b) * (1 - smooth(CUE.front - 1.5, CUE.front + 0.2, b)) : smooth(CUE.leave - 1, CUE.leave + 1, b);
const gaitAt = b => b < 44 ? smooth(CUE.enter - 0.5, CUE.enter + 1, b) * (1 - smooth(CUE.front - 0.4, CUE.front + 1, b)) : smooth(CUE.turn - 0.6, CUE.turn + 0.4, b);
/** Distance walked (in strides) at each 1/16 beat. */
const TRAVEL = (() => {
  const t = [0];
  for (let i = 1; i <= LOOK_BEATS * 16 + 32; i++) t[i] = t[i - 1] + strideAt((i - 0.5) / 16) / 16;
  return t;
})();
function choreo(b, st) {
  const at = x => { const f = clamp(x, 0, LOOK_BEATS + 1) * 16, i = Math.floor(f); return mix(TRAVEL[i], TRAVEL[i + 1], f - i); };
  const out = at(Math.min(b, 44)), back = b > 44 ? at(b) - at(44) : 0;
  return {
    z: START_Z + (out - back) * st.step, yaw: Math.PI * smooth(CUE.turn, CUE.leave, b),
    stride: strideAt(b), gait: gaitAt(b), away: smooth(CUE.front + 5.4, CUE.front + 7, b) * (1 - smooth(CUE.turn - 1, CUE.turn, b)),
  };
}

// --- skeleton ------------------------------------------------------------------------------

function limb(hip, ankle, l1, l2, fwd) {
  let d = V.sub(ankle, hip), L = V.len(d);
  const max = (l1 + l2) * 0.9995;
  if (L > max) { d = V.mul(d, max / L); ankle = V.add(hip, d); L = max; }
  const n = V.mul(d, 1 / L), a = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1);
  const pole = V.norm(V.sub(fwd, V.mul(n, V.dot(fwd, n))));
  const knee = V.add(hip, V.add(V.mul(n, l1 * a), V.mul(pole, l1 * Math.sqrt(1 - a * a))));
  const bone = (o, from, to) => {
    const y = V.norm(V.sub(from, to)), z = V.norm(V.sub(fwd, V.mul(y, V.dot(fwd, y))));
    return M.frame(o, V.cross(y, z), y, z);
  };
  return [bone(hip, hip, knee), bone(knee, knee, ankle), ankle];
}

class Body {
  constructor() { this.reset({}); }

  reset(style) {
    this.style = { ...STRUT, ...style };
    this.bell = { x: 0, z: 0, vx: 0, vz: 0 };   // crinoline pendulum
    this.fall = null;                           // {t, dir} once she keels over
    this.last = null;
    this.bones = BIND.map(m => m.slice());
    this.caps = [];
    this.skin = new Float32Array(16 * 12);
  }

  /** Advance to look-beat `b`; `h` is the seconds since the previous call. `lean` is a world-space tug on the body. */
  update(b, h, lean = [0, 0]) {
    const st = this.style, J = JOINT, c = choreo(b, st), m = this.bones;
    const front = lerpPose(POSES[st.pose1 || 'hip'], POSES[st.pose2 || 'away'], c.away);
    const base = b < 20 ? POSES[st.pose0 || 'still'] : front;
    let P = lerpPose(base, strut(b, st, c.stride), c.gait);
    const breath = Math.sin(b * 0.9) * 0.012;
    P.che[2] += breath; P.pel[0] += breath * 0.6;
    if (st.arms) for (const k of ['aL', 'aR']) P[k] = P[k].map((x, i) => mix(x, st.arms[i], st.arms[4]));
    const facing = Math.cos(c.yaw); // tugs come in world space
    P.che[1] += clamp(-lean[0] * facing * 0.5, -0.4, 0.4); P.spi[2] += clamp(lean[1] * facing * 0.4, -0.4, 0.4);

    let root = M.mul(M.t(0, 0, c.z), M.ry(c.yaw));
    if (this.fall) {
      const f = this.fall; f.t += h;
      const a = Math.min(Math.PI / 2, 7.5 * f.t * f.t * (0.4 + f.t));
      const hit = f.t - 0.42, bounce = hit > 0 ? 0.13 * Math.exp(-6 * hit) * Math.abs(Math.sin(hit * 13)) : 0;
      root = M.chain(M.t(0, 0, c.z), M.axis(f.axis, a - bounce), M.ry(c.yaw));
    }
    this.z = c.z; this.root = root;
    const rot = (r, q) => M.chain(M.ry(q[0]), M.rz(q[1]), M.rx(q[2]));
    const [px, py, pz, yaw, roll, pitch] = P.pel;
    const pel = M.chain(M.t(px, J.hipY + py, pz), M.ry(yaw), M.rz(roll), M.rx(pitch));
    const spi = M.chain(pel, M.t(0, J.spine, 0), rot(0, P.spi));
    const che = M.chain(spi, M.t(0, J.chest, 0), rot(0, P.che));
    const hea = M.chain(che, M.t(0, J.neck, 0), rot(0, P.hea));
    m[B.ROOT] = root;
    m[B.PEL] = M.mul(root, pel); m[B.SPI] = M.mul(root, spi); m[B.CHE] = M.mul(root, che); m[B.HEA] = M.mul(root, hea);
    for (const [s, a, f, ua, fa, th, sh, fo] of [[1, P.aL, P.fL, B.UAL, B.FAL, B.THL, B.SHL, B.FOL], [-1, P.aR, P.fR, B.UAR, B.FAR, B.THR, B.SHR, B.FOR]]) {
      m[ua] = M.chain(m[B.CHE], M.t(s * J.shoulderX, J.shoulderY, 0), M.rx(-a[0]), M.rz(s * a[1]), M.ry(s * a[2]));
      m[fa] = M.chain(m[ua], M.t(0, -J.upper, 0), M.rx(-a[3]));
      const hip = M.pt(pel, [s * J.hipX, 0, 0]);
      const fwd = V.norm([Math.sin(f[4]) * 0.6, 0, Math.cos(f[4])]);
      const [t, k, ankle] = limb(hip, [f[0], J.ankle + f[1], f[2]], J.thigh, J.shin, fwd);
      m[th] = M.mul(root, t); m[sh] = M.mul(root, k);
      m[fo] = M.chain(root, M.t(...ankle), M.ry(f[4]), M.rx(f[3]));
    }
    this.swingBell(h, P, c);
    this.collide();
    for (let i = 0; i < 16; i++) {
      const k = M.mul(m[i], BIND_INV[i]);
      for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) this.skin[i * 12 + r * 4 + q] = k[q * 4 + r];
    }
    this.pose = P; this.cue = c;
    return this;
  }

  /** The hoop skirt lags behind the hips and gets kicked by the leading leg. */
  swingBell(h, P, c) {
    const J = JOINT, w = [P.pel[0], P.pel[1] + J.hipY + J.spine, P.pel[2]], L = this.last || w, g = this.bell;
    if (h > 0) {
      const kick = Math.max(P.fL[2], P.fR[2]) * 0.55 * c.gait - 0.05 * c.stride;
      const dt = Math.min(h, 1 / 120), k = 42, damp = 4.6;
      const ax = clamp((w[0] - L[0]) / h, -3, 3), tz = kick * 0.7;
      g.vx += (-k * (g.x + P.pel[4] * 0.45) - damp * g.vx - ax * 9) * dt; g.x += g.vx * dt;
      g.vz += (-k * (g.z + tz) - damp * g.vz) * dt; g.z += g.vz * dt;
    }
    this.last = w;
    this.bones[B.BELL] = M.chain(this.root, M.t(...w), M.rz(clamp(g.x, -0.5, 0.5)), M.rx(clamp(g.z, -0.5, 0.5)));
  }

  collide() {
    const m = this.bones, st = this.style, caps = [];
    const soft = this.fall ? mix(1, 0.4, smooth(0.5, 1.6, this.fall.t)) : 1;
    const cap = (ba, a, ra, bb, b, rb) => caps.push([M.pt(m[ba], a), ra * soft, M.pt(m[bb], b), rb * soft]);
    for (const [th, sh, fo] of [[B.THL, B.SHL, B.FOL], [B.THR, B.SHR, B.FOR]]) {
      cap(th, [0, 0, 0], 0.088, th, [0, -JOINT.thigh, 0], 0.056);
      cap(sh, [0, 0, 0], 0.056, sh, [0, -JOINT.shin, 0], 0.042);
      cap(fo, [0, -0.02, -0.02], 0.045, fo, [0, -0.09, 0.12], 0.035);
    }
    cap(B.PEL, [0.05, -0.02, -0.012], 0.105, B.PEL, [-0.05, -0.02, -0.012], 0.105);
    cap(B.PEL, [0, 0.06, 0], 0.085, B.CHE, [0, 0, 0.005], 0.09);
    cap(B.CHE, [0.05, 0.05, 0.02], 0.092, B.CHE, [-0.05, 0.05, 0.02], 0.092);
    cap(B.CHE, [0.13, 0.165, 0], 0.045, B.CHE, [-0.13, 0.165, 0], 0.045);
    cap(B.HEA, [0, -0.05, 0], 0.045, B.HEA, [0, 0.06, 0], 0.045);
    const e = st.eggR || 0.125;
    cap(B.HEA, [0, JOINT.egg - 0.03, 0], e, B.HEA, [0, JOINT.egg + 0.05, 0], e * 0.86);
    const bell = st.bell;
    if (bell) cap(B.BELL, [0, -bell[0], 0], bell[1], B.BELL, [0, -bell[2], bell[4] || 0], bell[3]);
    this.trunk = caps.length; // arms come last: skirts ignore them, capes and sleeves do not
    for (const [ua, fa] of [[B.UAL, B.FAL], [B.UAR, B.FAR]]) {
      cap(ua, [0, 0, 0], 0.046, ua, [0, -JOINT.upper, 0], 0.038);
      cap(fa, [0, 0, 0], 0.038, fa, [0, -JOINT.fore, 0], 0.03);
    }
    this.caps = caps;
  }

  egg() { return M.mul(this.bones[B.HEA], M.t(0, JOINT.egg, 0)); }
}
