// The shingles. Perched, each one is a sprung scale on its form. Startled, they fly as one long ribbon that
// chases a moving path. They come home on Hermite curves so every landing time is known in advance.
(function () {
  'use strict';
  const { sin, cos, exp, sqrt, max, min, abs, floor, PI } = Math, TAU = PI * 2;
  const PERCHED = 0, WAITING = 1, FLYING = 2, LANDING = 3;
  const TB = new Float32Array(4097); for (let i = 0; i <= 4096; i++) TB[i] = sin(i / 4096 * TAU);
  const fsin = x => { x = x / TAU; x -= floor(x); return TB[(x * 4096) | 0]; };
  const smooth = x => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };

  // Catmull-Rom through [t, x, y, z] keys; holds the ends.
  function path(keys) {
    return (t, o) => {
      const n = keys.length; let i = 0; while (i < n - 2 && keys[i + 1][0] < t) i++;
      const b = keys[i], c = keys[i + 1], a = keys[max(0, i - 1)], d = keys[min(n - 1, i + 2)];
      const u = min(1, max(0, (t - b[0]) / (c[0] - b[0])));
      for (let k = 0; k < 3; k++) { const A = a[k + 1], B = b[k + 1], C = c[k + 1], D = d[k + 1]; o[k] = .5 * (2 * B + (C - A) * u + (2 * A - 5 * B + 4 * C - D) * u * u + (3 * B - A - 3 * C + D) * u * u * u); }
      return o;
    };
  }

  function Flock(n, rnd) {
    const P = new Float32Array(n * 3), V = new Float32Array(n * 3), P0 = new Float32Array(n * 3), V0 = new Float32Array(n * 3);
    const F = new Float32Array(n), L = new Float32Array(n), LV = new Float32Array(n), T0 = new Float32Array(n), DU = new Float32Array(n), ST = new Uint8Array(n);
    const Q = new Float32Array(n), S = new Float32Array(n * 4), NY = new Float32Array(n), dyn = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) {
      Q[i] = Math.pow(rnd(), 1.15);
      let x, y, z, r; do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; z = rnd() * 2 - 1; r = x * x + y * y + z * z; } while (r > 1 || r < 1e-4);
      const k = Math.pow(r, .22); S[i * 4] = x * k; S[i * 4 + 1] = y * k; S[i * 4 + 2] = z * k; S[i * 4 + 3] = rnd();
    }
    const fl = {
      n, dyn, form: null, next: null, route: null, routeT: 0, homeAt: Infinity, spread: 5, lag: 2, radius: 6,
      air: 0, perched: false, hit: null, centre: [0, 10, 0], landed: [], launched: 0, near: 0, onLaunch: null, onLand: null, swapped: null,

      setForm(f) { fl.form = f; const r = f.rot; for (let i = 0; i < n; i++) NY[i] = 2 * (r[i * 4 + 1] * r[i * 4 + 2] - r[i * 4] * r[i * 4 + 3]); if (fl.swapped) fl.swapped(f); },
      // everybody up, starting next to `from`
      flush(o) {
        const R = fl.form.pos, t = fl.routeT = 0; fl.route = o.route; fl.next = o.next; fl.homeAt = o.homeAt; fl.spread = o.spread; fl.lag = o.lag; fl.radius = o.radius; fl.gentle = !!o.gentle; fl.perched = false;
        fl.maxWait = 0; fl.homing = false;
        for (let i = 0; i < n; i++) {
          const dx = R[i * 3] - o.from[0], dy = R[i * 3 + 1] - o.from[1], dz = R[i * 3 + 2] - o.from[2];
          T0[i] = sqrt(dx * dx + dy * dy + dz * dz) / o.speed + S[i * 4 + 3] * o.ragged; if (T0[i] > fl.maxWait) fl.maxWait = T0[i];
          ST[i] = WAITING;
        }
        fl.kick = o.kick; fl.from = o.from;
      },
      // start already in the air, somewhere along a route
      scatter(o) {
        fl.route = o.route; fl.routeT = o.at; fl.next = null; fl.homeAt = o.homeAt; fl.spread = o.spread; fl.lag = o.lag; fl.radius = o.radius; fl.perched = false; fl.gentle = false; fl.homing = false; fl.maxWait = 0;
        const c = [0, 0, 0]; for (let i = 0; i < n; i++) { o.route(o.at - Q[i] * fl.lag, c); for (let k = 0; k < 3; k++) { P[i * 3 + k] = c[k] + S[i * 4 + k] * fl.radius * 1.5; V[i * 3 + k] = 0; } F[i] = 1; ST[i] = FLYING; }
      },
      reroute(o) { Object.assign(fl, { route: o.route, routeT: o.at || 0, homeAt: o.homeAt, spread: o.spread, lag: o.lag, radius: o.radius }); },
      step(dt, now, w) {
        const R = fl.form.pos, top = fl.form.top, gentle = fl.gentle; fl.routeT += dt; const t = fl.routeT;
        // path samples along the ribbon, so each shingle only interpolates
        const M = 24, C = fl._c || (fl._c = new Float32Array((M + 2) * 6)), a = [0, 0, 0], b = [0, 0, 0];
        if (fl.route) for (let j = 0; j <= M + 1; j++) { const tt = t - j / M * fl.lag; fl.route(tt, a); fl.route(tt - .05, b); for (let k = 0; k < 3; k++) { C[j * 6 + k] = a[k]; C[j * 6 + 3 + k] = (a[k] - b[k]) * 20; } }
        if (!fl.homing && t >= fl.homeAt) { // assign landings, footing first
          if (fl.next) return fl.setForm(fl.next), fl.next = null;
          fl.homing = true;
          for (let i = 0; i < n; i++) T0[i] = t + Math.pow(R[i * 3 + 1] / top, .85) * fl.spread + S[i * 4 + 3] * .9;
          // somebody is always late
          for (let k = 0; k < 3; k++) T0[(rnd() * n) | 0] = t + fl.spread + 2.2 + k * .55;
        }
        const ro = w.ro, rd = w.rd, H = w.hit, ad = w.fear, touch = w.touch, tb = w.sinceBeat, ringR = tb * 17, ringA = (.035 + .28 * ad) * exp(-tb * 2.2), lamp = fl.form.lamp;
        const hr = 1 / (2 * (1.5 + 3.4 * ad) ** 2), ha = touch * (1.0 + .25 * ad), breath = .035 + .3 * ad;
        const damp = exp(-13 * dt), kdt = 150 * dt, kp = gentle ? 1.1 : 1.9, kd = gentle ? 1.5 : 1.35, fr = fl.radius;
        let air = 0, best = 1e9, bi = -1, waiting = false, cx = 0, cy = 0, cz = 0, cn = 0, near = 0; fl.landed.length = 0; fl.launched = 0;
        for (let i = 0; i < n; i++) {
          const i3 = i * 3, i4 = i * 4, o = i * 8, st = ST[i];
          let x, y, z;
          if (st <= WAITING) {
            x = R[i3]; y = R[i3 + 1]; z = R[i3 + 2];
            // spring
            let g = breath * (.5 + .5 * fsin(x * .55 + y * .8 + z * .45 + now * (1.1 + ad * 9))) * (S[i4 + 3] * .8 + .2);
            const lx = x - lamp[0], ly = y - lamp[1], lz = z - lamp[2], ld = sqrt(lx * lx + ly * ly + lz * lz) - ringR; if (ld > -4 && ld < 4) g += ringA * exp(-ld * ld * .5);
            if (H) { const hx = x - H[0], hy = y - H[1], hz = z - H[2], h2 = (hx * hx + hy * hy + hz * hz) * hr; if (h2 < 6) g += ha * exp(-h2) * (.75 + .5 * S[i4 + 3]); }
            LV[i] = LV[i] * damp + (g - L[i]) * kdt; L[i] += LV[i] * dt; if (L[i] < -.02) { L[i] = -.02; LV[i] *= -.3; }
            // under the pointer?
            const px = x - ro[0], py = y - ro[1], pz = z - ro[2], al = px * rd[0] + py * rd[1] + pz * rd[2];
            if (al > .5 && al < best) { const ex = px - rd[0] * al, ey = py - rd[1] * al, ez = pz - rd[2] * al; if (ex * ex + ey * ey + ez * ez < .09) { best = al; bi = i; } }
            F[i] = max(0, F[i] - dt * 9);
            if (st === WAITING) {
              waiting = true; L[i] = min(1.1, L[i] + dt * 1.5 * (1 - min(1, (T0[i] - t))));
              if (t >= T0[i]) {
                ST[i] = FLYING; P[i3] = x; P[i3 + 1] = y; P[i3 + 2] = z; const k = fl.kick;
                let ax = x - fl.from[0], ay = y - fl.from[1], az = z - fl.from[2]; const al2 = 1 / (sqrt(ax * ax + ay * ay + az * az) + .5); ax *= al2; ay *= al2; az *= al2;
                V[i3] = (ax * .9 + S[i4] * .7) * k; V[i3 + 1] = (.75 + ay * .4 + S[i4 + 1] * .5) * k; V[i3 + 2] = (az * .9 + S[i4 + 2] * .7) * k;
                fl.launched++; if (fl.onLaunch && NY[i] > -2) fl.onLaunch(x, y, z, V[i3], V[i3 + 1], V[i3 + 2], S[i4 + 3]);
              }
            }
          } else if (st === FLYING) {
            const q = Q[i] * M, j = q | 0, f = q - j, j6 = j * 6;
            const gx = C[j6] + (C[j6 + 6] - C[j6]) * f, gy = C[j6 + 1] + (C[j6 + 7] - C[j6 + 1]) * f, gz = C[j6 + 2] + (C[j6 + 8] - C[j6 + 2]) * f;
            const wx = C[j6 + 3], wy = C[j6 + 4], wz = C[j6 + 5];
            // a slab of birds that twists along its length and folds as it goes
            const tw = now * .55 + Q[i] * 4.2, ts = fsin(tw), tc = fsin(tw + PI / 2), sw = fr * (.75 + .45 * fsin(now * .7 + Q[i] * 7));
            const ox = S[i4] * sw * 1.55, oy = S[i4 + 1] * sw * .5, oz = S[i4 + 2] * sw * 1.35;
            let tx = gx + ox * tc - oy * ts + 2.6 * fsin(oz * .42 + now * 1.3), ty = gy + (ox * ts + oy * tc) * .8 + 2.0 * fsin(ox * .4 + now * 1.1 + Q[i] * 3), tz = gz + oz + 2.6 * fsin(ox * .35 - now * .9);
            if (ty < 2.2) ty = 2.2;
            x = P[i3]; y = P[i3 + 1]; z = P[i3 + 2];
            let ax = (tx - x) * kp + (wx - V[i3]) * kd, ay = (ty - y) * kp + (wy - V[i3 + 1]) * kd, az = (tz - z) * kp + (wz - V[i3 + 2]) * kd;
            const am = ax * ax + ay * ay + az * az, lim = gentle ? 9 : 34; if (am > lim * lim) { const k = lim / sqrt(am); ax *= k; ay *= k; az *= k; }
            if (w.hawk > 0) { // the pointer is a hawk
              const px = x - ro[0], py = y - ro[1], pz = z - ro[2], al = px * rd[0] + py * rd[1] + pz * rd[2];
              if (al > 0) { const ex = px - rd[0] * al, ey = py - rd[1] * al, ez = pz - rd[2] * al, e = sqrt(ex * ex + ey * ey + ez * ez) + .01, rr = 3 + al * .11; if (e < rr) { const k = (rr - e) / rr * 95 * w.hawk / e; ax += ex * k; ay += ey * k; az += ez * k; } }
            }
            if (y < 1.6) ay += (1.6 - y) * 30;
            V[i3] += ax * dt; V[i3 + 1] += ay * dt; V[i3 + 2] += az * dt;
            x += V[i3] * dt; y += V[i3 + 1] * dt; z += V[i3 + 2] * dt; if (y < .15) { y = .15; V[i3 + 1] = abs(V[i3 + 1]) * .4; }
            P[i3] = x; P[i3 + 1] = y; P[i3 + 2] = z; F[i] = min(1, F[i] + dt * (gentle ? 1.6 : 4.5)); L[i] *= damp;
            air++; if ((i & 7) === 0) { cx += x; cy += y; cz += z; cn++; const ex = x - w.eye[0], ey = y - w.eye[1], ez = z - w.eye[2], e2 = ex * ex + ey * ey + ez * ez; if (e2 < 900) near += 1 / (1 + e2 * .02); }
            if (fl.homing && t >= T0[i]) {
              ST[i] = LANDING; for (let k = 0; k < 3; k++) { P0[i3 + k] = P[i3 + k]; V0[i3 + k] = V[i3 + k]; }
              const dx = R[i3] - x, dy = R[i3 + 1] - y, dz = R[i3 + 2] - z; T0[i] = t; DU[i] = (gentle ? 2.2 : 1.15) + sqrt(dx * dx + dy * dy + dz * dz) / (gentle ? 13 : 19) + S[i4 + 3] * .5;
            }
          } else {
            const u = min(1, (t - T0[i]) / DU[i]), u2 = u * u, u3 = u2 * u, D = DU[i];
            const h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = -2 * u3 + 3 * u2, h3 = u3 - u2;
            // arrive from outside and above
            const rx = R[i3], ry = R[i3 + 1], rz = R[i3 + 2], rl = 1 / (sqrt(rx * rx + rz * rz) + .1), vx = -rx * rl * 5, vy = -3.5, vz = -rz * rl * 5;
            const nx = h0 * P0[i3] + h1 * D * V0[i3] + h2 * rx + h3 * D * vx, nyy = h0 * P0[i3 + 1] + h1 * D * V0[i3 + 1] + h2 * ry + h3 * D * vy, nz = h0 * P0[i3 + 2] + h1 * D * V0[i3 + 2] + h2 * rz + h3 * D * vz;
            if (dt > 0) { V[i3] = (nx - P[i3]) / dt; V[i3 + 1] = (nyy - P[i3 + 1]) / dt; V[i3 + 2] = (nz - P[i3 + 2]) / dt; }
            x = nx; y = max(.1, nyy); z = nz; P[i3] = x; P[i3 + 1] = y; P[i3 + 2] = z; F[i] = 1 - smooth((u - .72) / .28);
            air++; if (u >= 1) { ST[i] = PERCHED; F[i] = 0; L[i] = .55 + S[i4 + 3] * .4; LV[i] = -2; fl.landed.push(ry / top); if (fl.onLand) fl.onLand(rx, ry, rz, S[i4 + 3]); }
          }
          dyn[o] = x; dyn[o + 1] = y; dyn[o + 2] = z; dyn[o + 3] = F[i]; dyn[o + 4] = V[i3]; dyn[o + 5] = V[i3 + 1]; dyn[o + 6] = V[i3 + 2]; dyn[o + 7] = L[i];
        }
        fl.air = air / n; fl.near = near / n * 8;
        fl.hit = bi >= 0 ? [R[bi * 3], R[bi * 3 + 1], R[bi * 3 + 2]] : null; fl.hitDist = best;
        if (cn > 40) { const k = 1 - exp(-dt * 6), c = fl.centre; c[0] += (cx / cn - c[0]) * k; c[1] += (cy / cn - c[1]) * k; c[2] += (cz / cn - c[2]) * k; }
        if (!waiting && fl.next && t > fl.maxWait + .8) { fl.setForm(fl.next); fl.next = null; }
        if (!air && !waiting) fl.perched = true;
      }
    };
    return fl;
  }
  window.Flock = Flock; window.Flock.path = path;
})();
