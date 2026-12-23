// Who swims where. Free swimmers wander and answer to the visitor's hand; the gala is drilled to the bar.
const BAR = 1.6; // seconds in a bar of three, the same everywhere: strokes, formations and band
const CX = POOL.L / 2, CZ = POOL.W / 2;

const Show = (() => {
  const { Strokes: St, person, dog, ring, ball, blend, arm, leg } = Cast;
  const turnTo = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const ease = x => x * x * (3 - 2 * x);
  const inPool = (x, z, m = .2) => x > m && x < POOL.L - m && z > m && z < POOL.W - m;
  const touch = (x, z, r, h) => { if (inPool(x, z)) World.water.touch(x, z, r, h); };

  // ---- free swimmers ----
  class Swimmer {
    constructor(o) { Object.assign(this, { x: CX, z: CZ, rot: 0, s: 2.3, stroke: 'crawl', p: Math.random(), rate: 1 / BAR, speed: 1, a: 0, want: 1, tuck: 0, idle: 0, kick: 0, look: null, hat: 'cap', turn: 1.1 }, o); this.goal = [this.x, this.z]; this.pushed = 0; }
    update(dt, others) {
      this.a += clamp(this.want - this.a, -dt * .9, dt * .9); if (this.a <= 0) return;
      this.tuck = Math.max(0, this.tuck - dt * .8);
      let dx = this.goal[0] - this.x, dz = this.goal[1] - this.z; const far = Math.hypot(dx, dz);
      if (this.tend && far < this.reach) this.tend();
      // keep out of each other's way
      let ax = dx / (far || 1), az = dz / (far || 1);
      for (const o of others) if (o !== this && o.a > .1) { const ex = this.x - o.x, ez = this.z - o.z, d = Math.hypot(ex, ez), R = (this.s + o.s) * .68; if (d < R) { ax += ex / d * (1 - d / R) * 2.2; az += ez / d * (1 - d / R) * 2.2; } }
      const m = this.s * .55; ax += Math.max(0, m - this.x) * 1.5 - Math.max(0, this.x - POOL.L + m) * 1.5; az += Math.max(0, m - this.z) * 1.5 - Math.max(0, this.z - POOL.W + m) * 1.5;
      const there = this.stay ? smooth(this.stay * 1.9, this.stay, far) : 0; this.idle += (there - this.idle) * Math.min(1, dt * 2.2);
      const d = turnTo(this.rot, there > .6 && this.look ? Math.atan2(this.look[1] - this.z, this.look[0] - this.x) : Math.atan2(az, ax));
      this.rot += clamp(d, -1, 1) * this.turn * dt * (1 - .4 * this.tuck);
      const push = this.stroke === 'breast' ? .45 + 1.7 * Math.exp(-(((this.p % 1) + .12) % 1) * 3) * .6 : .85 + .15 * Math.sin(this.p * 2 * TAU);
      const v = this.speed * push * (1 - this.idle) * (1 - this.tuck) * (1 - .55 * Math.min(1, Math.abs(d))) + this.pushed; this.pushed *= Math.exp(-dt * 2);
      this.x = clamp(this.x + Math.cos(this.rot) * v * dt, .3, POOL.L - .3); this.z = clamp(this.z + Math.sin(this.rot) * v * dt, .3, POOL.W - .3);
      const p0 = this.p; this.p += this.rate * dt * mix(1, .45, this.idle);
      // what the surface would feel if there were anybody there
      const c = Math.cos(this.rot) * this.s, s = Math.sin(this.rot) * this.s, at = (a, b) => [this.x + a * c - b * s, this.z + a * s + b * c];
      if (this.stroke !== 'breast' && this.stroke !== 'float' && Math.floor(p0 * 2) !== Math.floor(this.p * 2) && this.idle < .5) touch(...at(.8, Math.floor(this.p * 2) % 2 ? .17 : -.17), .10, -.018 * this.a);
      this.kick += dt; if (this.kick > .13 && this.stroke !== 'float') { this.kick = 0; const q = at(-1.15, (Math.random() - .5) * .25); touch(q[0], q[1], .08, -.008 * this.a * (1 - .6 * this.idle)); }
    }
    draw(t) {
      if (this.a <= 0) return;
      const o = { x: this.x, z: this.z, rot: this.rot, s: this.s, a: this.a, hat: this.hat, suit: this.suit, build: this.build, t };
      if (this.kind === 'dog') return dog(o, this.p * 1.4);
      if (this.kind === 'ring') ring({ ...o, x: o.x, z: o.z }, .43, .125);
      let pose = St[this.stroke](this.p);
      if (this.idle > .01) {
        const tr = St.tread(this.p * 1.6);
        if (this.look) { const a = turnTo(this.rot, Math.atan2(this.look[1] - this.z, this.look[0] - this.x)), side = a > 0 ? 0 : 1; tr.arms[side] = arm(side ? -1 : 1, clamp(Math.abs(a), .05, 1.2) - .05, .08 * Math.sin(this.p * 5)); }
        pose = blend(pose, tr, ease(clamp(this.idle)));
      }
      if (this.tuck > .01) pose = blend(pose, St.tuck(0), ease(clamp(this.tuck * 1.6)));
      person(o, pose);
    }
  }

  // ---- the drill. A formation places swimmer i of n at time t (in bars) ----
  const place = (r, a, face, s, pose, cx = CX, cz = CZ, al = 1) => ({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, rot: a + face, s, pose, al });
  const beat = (t, sharp = 2.2) => Math.pow(.5 + .5 * Math.cos((t % 1) * TAU), sharp); // 1 on the downbeat
  const off = { x: CX, z: CZ, rot: 0, s: .8, pose: St.show(3, 0, .05, 0), al: 0 };
  const Forms = {
    files(i, n, t) {
      const A = i % 2, k = Math.floor(i / 2), dir = A ? -1 : 1, x = -2.2 - k * 4.1 + t * 3.0;
      return { x: A ? POOL.L - x : x, z: CZ + (A ? 2.05 : -2.05) + .0, rot: A ? Math.PI : 0, s: 1.8, pose: St.fly(t + .001), al: k < 5 ? 1 : 0 };
    },
    star(i, n, t) {
      if (i >= 12) return off; const o = beat(t * .5), a = i / 12 * TAU + t * .10;
      return place(2.35 + .12 * o, a, Math.PI, 1.42, St.show(mix(1.52, .95, o), mix(0, .5, o), mix(.04, .56, o), 0), CX, CZ);
    },
    bloom(i, n, t) {
      if (i >= 12) return off; const a = i / 12 * TAU - t * .08, w = clamp(1.25 * (.5 - .5 * Math.cos((t * .5 - i / 12) * TAU)));
      const shut = St.show(2.75, -2.2, .5, -2.3, .6), open = St.show(.16, 0, .03, 0);
      return place(mix(1.35, 2.15, w), a, 0, 1.5, blend(shut, open, w));
    },
    wheels(i, n, t) {
      if (i < 8) { const a = i / 8 * TAU - t * .22, o = beat(t); return place(1.32, a, Math.PI, .92, St.show(1.45, .15, mix(.08, .62, o), 0)); }
      if (i < 20) { const a = (i - 8) / 12 * TAU + t * .17; return place(3.95, a, Math.PI / 2, 1.18, St.crawl(t)); }
      return off;
    },
    trio(i, n, t) {
      const g = i % 3, k = Math.floor(i / 3), cx = [CX, 3.75, 16.25][g], big = g === 0, m = 8, o = beat(t * .5 + (big ? 0 : .5)), a = k / m * TAU + t * (big ? .12 : -.12);
      return place((big ? 1.95 : 1.5) + .1 * o, a, big ? Math.PI : 0, big ? 1.35 : 1.0, big ? St.show(mix(1.5, .5, o), mix(.2, .2, o), mix(.05, .5, o), 0) : St.show(mix(.1, .9, o), 0, mix(.5, .04, o), 0), cx, CZ);
    },
    spiral(i, n, t) {
      const arm3 = i % 3, k = Math.floor(i / 3), u = k / 7, a = arm3 / 3 * TAU + u * 2.5 + t * .26, r = mix(.75, 4.05, Math.pow(u, .85)), w = Math.sin((t * .5 - u) * TAU);
      return place(r, a, Math.PI / 2 + .42, mix(.62, 1.35, u), St.show(.22 + .18 * w, 0, .12 + .1 * w, 0));
    },
    zip(i, n, t) {
      const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), x = 1.35 + k * (POOL.L - 2.7) / 11 + side * .38, w = .5 + .5 * Math.sin((t * .5 - k / 11) * TAU);
      return { x, z: CZ + side * mix(1.72, 2.12, w), rot: side > 0 ? -Math.PI / 2 : Math.PI / 2, s: 1.42, pose: St.show(mix(.04, .8, w), mix(0, .3, w), mix(.04, .46, w), 0), al: 1 };
    },
    rose(i, n, t) {
      const o = beat(t * .5), q = 1 - o;
      if (i < 6) return place(.82, i / 6 * TAU + t * .20, 0, .78, St.show(mix(.9, .1, o), 0, .03, 0));
      if (i < 18) return place(2.2, (i - 6) / 12 * TAU - t * .13, Math.PI, 1.05, St.show(mix(1.5, .8, q), .2, mix(.05, .5, q), 0));
      return place(3.95, (i - 18) / 18 * TAU + t * .09, 0, 1.12, St.show(mix(1.35, .3, o), .1, mix(.04, .4, q), 0));
    },
    point(i, n, t) { return place(.5, i / 36 * TAU + t * .5, 0, .35, St.tuck(0), CX, CZ, i < 12 ? 1 : 0); },
    burst(i, n, t) { return place(8.5, i / 36 * TAU + .3, 0, 1.6, St.show(.1, 0, .05, 0), CX, CZ, 0); },
  };
  /** list: [bar it starts, formation, bars to get there] */
  // The sun is never straight overhead, so the lit part of the floor is a little off centre and a little short.
  const mid = [0, 0], k_ = .95;
  const centre = lean => { mid[0] = -lean[0] / 2; mid[1] = -lean[1] / 2; };
  function drill(list, n, bar, hat = 'petals') {
    let k = 0; while (k < list.length - 1 && bar >= list[k + 1][0]) k++;
    const [b0, name, go] = list[k], prev = k ? list[k - 1] : null, u = prev ? ease(clamp((bar - b0) / go)) : 1;
    for (let i = 0; i < n; i++) {
      let q = Forms[name](i, n, bar - b0);
      if (u < 1) {
        const p = Forms[prev[1]](i, n, bar - prev[0]), fresh = p.al < .01, gone = q.al < .01;
        if (fresh && gone) continue;
        if (fresh) q = { ...q, al: q.al * smooth(.35, 1, u) };
        else if (gone) q = { ...p, al: p.al * smooth(.65, 0, u) };
        else q = { x: mix(p.x, q.x, u), z: mix(p.z, q.z, u), rot: p.rot + turnTo(p.rot, q.rot) * u, s: mix(p.s, q.s, u), pose: blend(p.pose, q.pose, u), al: mix(p.al, q.al, u) };
      }
      if (q.al > .01) person({ x: CX + (q.x - CX) * k_ + mid[0], z: CZ + (q.z - CZ) * k_ + mid[1], rot: q.rot, s: q.s * k_, a: q.al, hat, spin: bar * .3 }, q.pose);
    }
    return { name, since: bar - b0 };
  }
  return { Swimmer, drill, centre, mid, Forms, place, touch, turnTo, ease, beat };
})();
