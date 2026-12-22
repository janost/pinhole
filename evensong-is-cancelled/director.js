// The camera. A cut list per act, cross-cutting between the walk and the shoal; dragging takes over.
(() => {
  const { V, M, clamp, mix, smooth, ease, damp, noise1 } = EV, RAD = Math.PI / 180;

  EV.Director = function (sim) {
    const S = sim, me = this; let act = '', idx = -1, shot = null, t = 0, shake = 0, px = 0, py = 0;
    const B = p => M.pt(S.st.body, p), G = (x, z, h) => [x, Math.max(EV.groundH(x, z), -900) + h, z];
    const F = (dx, y, dz) => { const c = Math.cos(S.B.yaw), s = Math.sin(S.B.yaw); return [S.B.x + c * dx + s * dz, y, S.B.z - s * dx + c * dz]; }; // level frame riding with the building
    const v = S.verger, Vg = (dx, y, dz) => { const c = Math.cos(v.yaw), s = Math.sin(v.yaw); return [v.x + c * dx + s * dz, EV.groundH(v.x, v.z) + y, v.z - s * dx + c * dz]; };
    // Let time pass while the camera is elsewhere.
    const skip = z => { let n = 0; const on = S.on, t0 = S.t; S.on = {}; while (S.B.z < z && S.act === 'sea' && n++ < 4000) S.tick(1 / 30); S.on = on; S.t = t0; };
    const shoal = (a, r, y, f, look = 0) => (q, k) => { const c = [-14, -37, 404], an = a + q * 0.035; return { e: [c[0] + Math.cos(an) * r, c[1] + y, c[2] + Math.sin(an) * r], a: [c[0] + 2, c[1] + look, c[2]], f }; };
    const withFish = () => { S.fishOn = true; };

    const STILL = (q) => ({ e: [-60 + Math.sin(q * 0.05) * 2.5, 2.1, 52 + Math.cos(q * 0.04) * 1.5], a: [4, 29.5, -48], f: 50 });
    const CUTS = {
      still: [[0, STILL]],
      wake: [
        [0, (q, k) => { const s = STILL(S.time); return { e: V.lerp(s.e, [-26, 2.0, 16], ease(k) * 0.75), a: V.lerp(s.a, [0, 21, -26], ease(k)), f: mix(50, 42, ease(k)) }; }],
        [4.3, (q, k) => ({ e: F(-45 + q * 0.8, 2.2, -36 + q * 2.4), a: F(-14, 15 + q * 0.6, -20 + q * 3.4), f: 58 })],
        [10, (q, k) => ({ e: F(-34 + q, 1.6, 70 - q * 1.3), a: F(-7, 21, 30), f: 54 })],
        [15.4, (q, k) => ({ e: F(76 - q * 1.6, 2.4, 26 + q * 1.2), a: F(0, 20 + 12 * ease(k), 0), f: 52 })],
        [22.4, (q, k) => ({ e: Vg(-1.9 + q * 0.1, 1.45, -4.6 - q * 0.12), a: V.lerp(Vg(0.6, 2.8, 4), F(0, 32, 30), 0.35 + 0.35 * ease(k * 1.4)), f: 60, near: 1 })],
      ],
      walk: [
        [0, (q, k) => ({ e: F(-104 + q * 1.4, 3.6, 34 - q * 1.6), a: F(0, 30, 6), f: 43 })],
        [9.2, (q, k) => ({ e: Vg(1.4 + q * 0.12, 1.0, 7.2 + q * 0.25), a: V.lerp(Vg(0, 2.4, 0), F(0, 40, 30), 0.42), f: 62, near: 1 })],
        [16.2, (q, k) => ({ e: F(31, 1.8, 15 - q * 0.6), a: F(17, 9, -4 - q * 0.4), f: 62 })],
        [22.5, shoal(0.4, 25, -9, 56, 1), withFish],
        [27.6, (q, k) => ({ e: F(-27 + q * 1.0, 93 - q * 1.2, -8 + q * 1.4), a: F(1, 40 - q, 66 + q * 2.2), f: 56 })],
        [35.0, (q, k) => ({ e: F(1.5 - q * 0.2, 2.0, -30 + q * 2.2), a: F(0, 9.5, 40), f: 70 })],
        [41.6, (q, k) => ({ e: B([0.5 - q * 0.05, 5.4, 4 + q * 0.9]), a: B([0, 11.4 - q * 0.25, 38]), f: 72 })],
        [48.4, (q, k) => ({ e: [S.B.x + 26 - q, 2.6, S.B.z + 236 - q * 2.3], a: F(0, 38, 20), f: 21 })],
        [55.6, (q, k) => ({ e: F(-40 + q * 0.9, 4.2 + q * 0.5, -104 + q * 1.4), a: F(8, 33, 40), f: 50 })],
      ],
      sea: [
        [0, (q, k) => ({ e: [2.8 - q * 0.12, 0.9, S.SHORE + 5.6], a: [0.2, 9 + q * 1.1, S.B.z + 32], f: 60, near: 1 })],
        [9.4, (q, k) => ({ e: F(74, 5 + q * 0.4, 64 - q * 1.5), a: F(0, 33, 14), f: 50 })],
        [15.2, shoal(2.6, 21, -12, 60, 3), withFish],
        [20.2, (q, k) => ({ e: [2.6, 1.25, S.SHORE - 5.5], a: V.lerp([0, 26, S.SHORE + 16], [0, 34, S.SHORE + 58], ease(k * 1.05)), f: 84, near: 1 })],
        [33.4, (q, k) => ({ e: F(-88 + q, 2.4, 44 - q * 1.6), a: F(0, 26, 8), f: 50 })],
        [42.6, (q, k) => ({ e: [-3.0 + q * 0.12, 1.75, S.SHORE - 8.5 - q * 0.1], a: [S.B.x + 1, 24 - q * 0.6, S.B.z], f: 50, near: 1 }), () => skip(209)],
        [54.0, shoal(4.4, 19, -3, 58, 1), () => { withFish(); skip(243); }],
        [59.4, (q, k) => ({ e: F(70 - q, 3.2, 72 - q * 1.2), a: F(0, 34 - q * 0.8, 6), f: 48 }), () => skip(264)],
        [68.0, (q, k) => ({ e: G(S.B.x - 40 + q * 1.2, S.B.z + 98 - q * 0.4, 5 + q * 0.5), a: F(0, S.B.y + 25, 28), f: 58 }), () => skip(312)],
        [79.0, (q, k) => ({ e: F(39 - q * 0.5, S.B.y + 12 + q * 0.6, 30 - q * 5.2), a: F(0, S.B.y + 19, 8 - q * 4.2), f: 64 })],
        [88.0, (q, k) => ({ e: G(S.B.x + 25 - q * 0.6, S.B.z + 22 + q * 1.2, 2.6), a: F(2, S.B.y + 34, 14), f: 74 }), () => skip(388)],
        [96.5, (q, k) => ({ e: G(S.B.x - 86, S.B.z + 58 - q, 14 + q * 0.6), a: F(0, S.B.y + 27, 4), f: 56 })],
      ],
      kneel: [[0, (q, k) => ({ e: G(-66 + q * 1.4, S.B.z + 62 - q * 1.2, 5), a: F(0, S.B.y + 24, 6), f: 58 })]],
      evensong: [
        [0, (q, k) => ({ e: B([-3 + 2.6 * ease(k), 6.2 - 1.6 * ease(k), 84 - 40 * ease(k)]), a: B([0, 11 - 6 * ease(k), 30]), f: 60 })],
        [10.4, (q, k) => ({ e: B([0.55 * Math.sin(q * 0.3), 5.6 + 2.6 * ease(k), 33 - q * 1.75]), a: B([0, 11.5 + 1.5 * ease(k), -14 - q * 1.7]), f: 66 })],
        [23.6, (q, k) => ({ e: B([1.6 - q * 0.2, 2.6 + q * 0.30, -8.5 + q * 0.35]), a: B([0, 11.5, 30]), f: 62 })],
        [34.6, (q, k) => ({ e: B([4.7 - q * 0.05, 1.75 + q * 0.05, 5.2 + q * 0.55]), a: B([-1.2, 1.9, 9.4 + q * 0.45]), f: 40, near: 1 })],
        [44.8, (q, k) => ({ e: B([0, 2.4 + q * 0.5, 9]), a: B([0.01, 25, 8.2 - q * 0.75]), f: 78, r: q * 0.05 })],
        [54.0, (q, k) => ({ e: B([-76 + q * 1.8, 9 + q * 3.2, 74 - q * 2.0]), a: B([0, 25 + q * 1.1, 2]), f: 60 })],
      ],
      after: [
        [0, (q, k) => ({ e: [S.B.x - 58 + q * 0.7, 3.4 + q * 0.12, S.B.z - 72 + q * 0.4], a: [S.B.x - 4, 3.5, S.B.z + 22], f: 46 })],
        [15.4, (q, k) => { const e = ease(q / 24); return { e: [v.sx === undefined ? -2 : v.sx - 1.9 + e * 0.5, 1.15 + e * 0.15, (v.sz === undefined ? 148 : v.sz) - 3.5 - e * 0.8], a: [4.5, 6.2 + e, 300], f: 44, near: 1 }; }],
      ],
    };

    // ---- taking over ----
    const orb = this.orb = { on: false, yaw: 0, pitch: 0.2, r: 120, idle: 0, tr: 120 };
    const focus = () => { const c = B([0, 22, 0]); if (S.act === 'after') return [S.B.x, 4, S.B.z]; return c; };
    this.grab = () => { if (orb.on) return; const f = focus(), d = V.sub(this.eye, f), L = clamp(V.len(d), 22, 260); orb.on = true; orb.r = orb.tr = L; orb.yaw = Math.atan2(d[0], d[2]); orb.pitch = Math.asin(clamp(d[1] / V.len(d), -0.9, 0.95)); orb.k = 0; orb.from = { e: this.eye.slice(), a: this.aim.slice(), f: this.fovD }; };
    this.drag = (dx, dy) => { this.grab(); orb.yaw -= dx * 0.0045; orb.pitch = clamp(orb.pitch + dy * 0.0035, -0.65, 1.35); orb.idle = 0; };
    this.zoom = d => { this.grab(); orb.tr = clamp(orb.tr * Math.exp(d * 0.0011), 18, 300); orb.idle = 0; };
    this.release = () => { orb.on = false; };
    this.point = (x, y) => { this.tx = x; this.ty = y; }; this.tx = this.ty = 0;
    this.kick = (p, s) => { if (this.steady) return; const d = V.dist(p, this.eye); shake = Math.min(1, shake + s * clamp(26 / (d + 12), 0, 1)); };

    this.eye = [0, 5, 60]; this.aim = [0, 20, -60]; this.fovD = 47; this.cuts = 0;
    this.reset = () => { act = ''; idx = -1; orb.on = false; };
    this.update = dt => {
      if (S.act !== act) { act = S.act; idx = -1; }
      const list = CUTS[act], now = act === 'walk' ? S.t % 66 : S.t; let n = 0; while (n < list.length - 1 && now >= list[n + 1][0]) n++;
      if (n !== idx) { idx = n; shot = list[n]; t = 0; this.cuts++; if (shot[2] && !orb.on) shot[2](); if (orb.on && orb.idle > 9) orb.on = false; }
      t = now - shot[0]; const dur = (list[idx + 1] ? list[idx + 1][0] : shot[0] + 14) - shot[0];
      const c = shot[1](act === 'still' ? S.time : t, clamp(t / dur)); let e = c.e, a = c.a, f = c.f, r = c.r || 0;
      if (orb.on) {
        orb.idle += dt; orb.k = Math.min(1, orb.k + dt / 1.2); orb.r = damp(orb.r, orb.tr, 5, dt); const o = focus(), cp = Math.cos(orb.pitch), k = ease(orb.k);
        e = V.lerp(orb.from.e, [o[0] + Math.sin(orb.yaw) * cp * orb.r, o[1] + Math.sin(orb.pitch) * orb.r, o[2] + Math.cos(orb.yaw) * cp * orb.r], k); a = V.lerp(orb.from.a, o, k); f = mix(orb.from.f, 50, k); r = 0;
      }
      px = damp(px, this.tx, 2.2, dt); py = damp(py, this.ty, 2.2, dt);
      const d = V.sub(a, e), L = V.len(d), fw = V.mul(d, 1 / L), rt = V.norm(V.cross(fw, [0, 1, 0])), up = V.cross(rt, fw), sc = c.near ? 0.5 : clamp(L * 0.03, 0.4, 3.2), T = S.time;
      if (!orb.on) e = V.add(e, V.add(V.mul(rt, px * sc), V.mul(up, -py * sc * 0.5)));
      shake = damp(shake, 0, 3.2, dt); const am = Math.min(12, L), j = 0.010, sh = shake * shake * 0.05;
      a = V.add(a, V.mul(rt, am * (j * noise1(T * 0.5) + sh * noise1(T * 13)))); a = V.add(a, V.mul(up, am * (j * noise1(T * 0.43 + 50) + sh * noise1(T * 15 + 9))));
      const g = EV.groundH(e[0], e[2]) + 0.55; if (e[1] < g) e[1] = g; if (Math.abs(e[1]) < 0.35) e[1] = e[1] < 0 ? -0.35 : 0.35;
      this.eye = e; this.aim = a; this.fovD = f;
      const asp = this.aspect || 1.78, fv = asp < 1.5 ? 2 * Math.atan(Math.tan(f * RAD / 2) * Math.min(1.75, 1.5 / asp)) : f * RAD;
      const m = M.mul(M.camera(e, a), M.rotZ(r + shake * 0.004 * noise1(T * 11))); m[12] = e[0]; m[13] = e[1]; m[14] = e[2];
      S.st.cam = { m, fov: fv };
      return S.st.cam;
    };
    // World ray through a point in [-1, 1] screen space.
    this.ray = (x, y) => { const c = S.st.cam, h = Math.tan(c.fov / 2), d = V.norm(M.dir(c.m, [x * h * (this.aspect || 1.78), y * h, -1])); return { o: this.eye, d }; };
  };
})();
