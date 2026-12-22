// What is in its head: sky, cloud, the earth's field and everyone who ever flew along it.
'use strict';

// The inside clock, in seconds. Picture and score both hang on these.
const INSIDE = { land: 6.6, fold: 26.6, whole: 41, hush: 60, wake: 61.2, coo: 64, dark: 74, end: 79.5 };

// Cubic through [t, ...values] rows with uneven spacing; tangents are finite differences, so it eases through each key.
function keys(rows, t) {
  const n = rows.length - 1; let i = 0; while (i < n - 1 && rows[i + 1][0] <= t) i++;
  const a = rows[i], b = rows[i + 1], h = b[0] - a[0], u = clamp((t - a[0]) / h), z = rows[Math.max(0, i - 1)], c = rows[Math.min(n, i + 2)];
  const h00 = (1 + 2 * u) * (1 - u) * (1 - u), h10 = u * (1 - u) * (1 - u), h01 = u * u * (3 - 2 * u), h11 = u * u * (u - 1), out = [];
  for (let k = 1; k < a.length; k++) {
    const ma = i === 0 ? 0 : (b[k] - z[k]) / (b[0] - z[0]), mb = i === n - 1 ? 0 : (c[k] - a[k]) / (c[0] - a[0]);
    out.push(h00 * a[k] + h10 * h * ma + h01 * b[k] + h11 * h * mb);
  }
  return out;
}

/** Draws the inside, and journey() decides what there is to draw at each moment. */
class Mind {
  constructor(stage) { this.st = stage; }

  skyUniforms(m) {
    return { uSunDir: V.norm(m.sun), uTop: m.top, uMid: m.mid, uLow: m.low, uSunCol: m.sunCol, uStars: m.stars || 0, uTime: m.t };
  }

  back(m) {
    return (st, u) => {
      const gl = st.gpu.gl, inv = M.inv(st.vp), sky = this.skyUniforms(m);
      gl.depthFunc(gl.LEQUAL);
      st.gpu.use(st.pSky, { ...sky, uInv: inv });
      gl.bindVertexArray(st.gpu.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthFunc(gl.LESS);
      if (m.flock > 0) {
        const e = m.escort || { p: [0, 0, 0], f: [1, 0, 0], u: [0, 1, 0], n: 0 };
        st.gpu.use(st.pFlock, { ...sky, uVP: st.vp, uEye: st.camEye, uAmt: m.flock, uCore: m.core, uBurst: m.burst || 0, uClear: m.clear || 0, uEscort: [...e.p, e.n], uEscF: e.f, uEscU: e.u, uSky: u.uSky, uGnd: u.uGnd, uHaze: u.uHaze, uTint: m.low });
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 24, m.birds || 16000);
      }
      if (m.field > 0) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
        st.gpu.use(st.pField, { uVP: st.vp, uEye: st.camEye, uTime: m.t, uAmt: m.field, uCore: m.core, uBurst: 0 });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 146, 110);
        gl.depthMask(true); gl.disable(gl.BLEND);
      }
    };
  }

  // Clouds go over the resolved frame; the tunnel of irises over the clouds.
  after(m) {
    return (st, u) => {
      const g = st.gpu, gl = g.gl;
      if (m.clouds > 0) {
        g.bind(st.cloud);
        g.blit(st.pCloud, { ...this.skyUniforms(m), uInv: M.inv(st.vp), uDepth: st.res.d, uVol: st.volume, uEye: st.camEye, uTop0: m.cloudTop, uBase0: m.cloudBase, uDens: m.clouds, uJit: 0, uScale: m.cloudScale || 1 });
        this.onto(st, () => g.blit(st.pOver, { uTex: st.cloud, uPx: [0.5 / st.cloud.w, 0.5 / st.cloud.h] }));
      }
      if (m.tunnel != null) this.onto(st, () => g.blit(st.pTunnel, { uRes: [st.w, st.h], uSteer: m.steer || [0, 0], uT: m.tunnel, uOpen: m.lastIris ?? 6, uTime: m.t }));
    };
  }

  // Blends a premultiplied pass over the resolved colour.
  onto(st, draw) {
    const gl = st.gpu.gl;
    st.gpu.bind(st.hdr);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    draw();
    gl.disable(gl.BLEND);
  }

  // Where the lens is while it still skims the ground.
  skim(t) {
    const b = this.st.bird, u = (t - INSIDE.land + 2.4) / (INSIDE.fold - INSIDE.land + 2.4);
    const s = mix(0.05, 0.80, u * 0.82 + 0.18 * u * u), z = 0.16 * Math.sin(u * 7.2 + 0.4), h = keys([[0, 0.75], [0.16, 0.27], [0.36, 0.19], [0.55, 0.14], [0.74, 0.17], [0.9, 0.15], [1, 0.26]], u)[0];
    const p = b.ground(s, z), q = b.ground(Math.min(1, s + 0.22), 0.16 * Math.sin((u + 0.12) * 7.2 + 0.4)), y = Math.max(b.ground(s, z)[1], b.ground(s + 0.04, z)[1], b.ground(s + 0.08, z)[1]);
    const at = V.add(q, [0, h * 0.35 + 0.02, 0]);
    if (s + 0.22 > 1) at[0] += (s + 0.22 - 1) * 3.4;
    return { eye: [p[0], y + h, p[2]], at, roll: -0.16 * Math.cos(u * 7.2 + 0.4) };
  }

  /** Scene for inside time t. ptr is the smoothed pointer in -1..1, o carries touch and ripple state. */
  journey(t, ptr, o) {
    const I = INSIDE, b = this.st.bird, p = b.pose, sm = smooth;
    // Her pose.
    p.legs[0] = p.legs[1] = { dz: 0, lift: 0 }; p.lean = p.leanSide = 0; p.sitting = true;
    p.unroll = 1 - ease((t - I.fold - 0.4) / (I.whole - I.fold - 0.6));
    const wake = sm(I.wake, I.wake + 1.5, t) - 0.35 * Math.exp(-Math.pow((t - I.wake - 1.9) * 4.5, 2)), calling = sm(I.coo - 0.5, I.coo + 0.1, t) * (1 - sm(I.coo + 3.1, I.coo + 4.4, t));
    const slow = 0.05 * Math.sin(t * 0.9), nod = calling * 0.10 * Math.sin((t - I.coo) * 4.2);
    p.puff = 0.34 + slow + 0.75 * calling; p.breath = t * 0.9;
    p.neck = [0.52 + 0.05 * wake, 2.24 + 0.13 * wake - 0.07 * calling + 0.012 * Math.sin(t * 0.9) - nod * 0.3, 0];
    p.yaw = mix(0.0, -0.32, ease((t - I.wake - 0.6) / 1.1)); p.pitch = -0.13 + 0.13 * wake - 0.12 * calling + nod; p.roll = 0;
    p.blink = [1 - wake, 1 - wake]; p.nict = [0, 0];
    p.pupil = keys([[0, 0.5], [I.wake, 0.62], [I.wake + 2.2, 0.34], [I.coo + 2, 0.44], [I.dark - 2.5, 0.40], [I.dark, 0.60], [I.end, 0.6]], t)[0];
    b.update();

    // Camera.
    const pupil = b.eyeMatrix(0), eyeP = [pupil[12], pupil[13], pupil[14]], eyeZ = V.norm([pupil[8], pupil[9], pupil[10]]);
    const f0 = this.skim(I.fold - 1), f1 = this.skim(I.fold), row = (T, f) => [T, ...f.eye, ...f.at, 1.02, f.roll];
    let eye, at, fov = 1.02, roll;
    if (t < I.fold) { const f = this.skim(t); eye = f.eye; at = f.at; roll = f.roll; } else {
      const far = V.mad(eyeP, eyeZ, 1.15), nearr = V.mad(eyeP, eyeZ, 0.30), in1 = V.mad(eyeP, eyeZ, 0.06), in2 = V.mad(eyeP, eyeZ, 0.016), lift = V.mad(eyeP, [0, 1, 0], 0.02);
      const k = keys([
        row(I.fold - 1, f0), row(I.fold, f1),
        [I.fold + 3.4, 0.7, 2.7, 1.45, 1.6, 1.5, -0.1, 1.05, 0.06],
        [I.fold + 7, -1.5, 2.75, 2.9, 0.5, 1.75, 0, 1.02, 0.05],
        [I.whole - 3, -2.1, 1.90, 3.3, 0.1, 1.95, 0, 0.98, 0],
        [I.whole + 1.5, -0.8, 1.56, 3.5, 0.1, 2.05, 0, 0.98, -0.02],
        [I.whole + 6.5, 1.55, 1.50, 3.05, 0.2, 2.2, 0, 1.02, -0.04],
        [I.whole + 12.5, 2.65, 1.56, 1.95, 0.25, 2.18, 0, 1.0, 0],
        [I.hush, 2.05, 2.12, 1.75, 0.5, 2.33, 0.05, 0.80, 0],
        [I.wake + 1.4, ...V.add(far, [0.25, 0.02, 0.2]), ...lift, 0.60, 0],
        [I.coo + 1.4, ...V.add(far, [0.12, 0, 0.05]), ...lift, 0.62, 0.02],
        [I.coo + 4.4, ...far, ...lift, 0.58, 0],
        [I.dark - 2.2, ...nearr, ...eyeP, 0.50, 0],
        [I.dark - 0.8, ...in1, ...eyeP, 0.44, 0], [I.dark, ...in2, ...eyeP, 0.42, 0], [I.end, ...in2, ...eyeP, 0.42, 0],
      ], t);
      eye = k.slice(0, 3); at = k.slice(3, 6); fov = k[6]; roll = k[7];
    }
    // The pointer leans the flight one way or the other.
    const steer = (t < I.fold ? 0.42 : 0.16) * (1 - sm(I.dark - 4, I.dark - 2, t)), d = V.sub(at, eye), dl = V.len(d), fw = V.norm(d), rt = V.norm(V.cross(fw, [0, 1, 0])), up = V.cross(rt, fw);
    at = V.add(eye, V.mul(V.norm(V.add(fw, V.add(V.mul(rt, ptr[0] * steer), V.mul(up, ptr[1] * steer * 0.55)))), dl)); roll += ptr[0] * steer * 0.32;

    // Light. Night lifts over the country of feathers; the sun ends up behind her head like a saint's plate.
    const L3 = (rows, T) => keys(rows, T), day = clamp((t - I.land) / 34);
    const halo = V.norm(V.sub(V.add(V.lerp(at, [0.56, 2.5, 0], 0.8), [0, 0.12, 0]), eye));
    const arc = L3([[0, 0.9, -0.13, 0.45], [I.land + 1, 0.9, -0.09, 0.45], [I.land + 6, 0.9, 0.035, 0.48], [I.land + 13, 0.82, 0.13, 0.62], [I.fold, 0.55, 0.20, 0.85], [I.whole, 0.45, 0.22, 0.8], [I.end, 0.45, 0.22, 0.8]], t);
    const behind = sm(I.whole + 1.5, I.whole + 9, t), front = sm(I.hush - 2, I.wake + 1.5, t);
    let sun = V.norm(V.lerp(arc, halo, behind)); { const f = V.norm(V.sub(at, eye)), r = V.norm(V.cross(f, [0, 1, 0])); sun = V.norm(V.lerp(sun, V.add(f, V.add(V.mul(r, -0.34), [0, 0.24, 0])), front)); }
    const glow = sm(I.land - 2, I.land + 11, t);
    const pal = (a, c, e) => V.lerp(V.lerp(a, c, sm(0.0, 0.42, day)), e, sm(0.5, 1, day));
    const top = pal([0.012, 0.018, 0.075], [0.045, 0.085, 0.29], [0.05, 0.10, 0.36]), mid = pal([0.05, 0.055, 0.2], [0.32, 0.31, 0.62], [0.34, 0.34, 0.70]), low = pal([0.30, 0.13, 0.27], [1.0, 0.52, 0.40], [1.05, 0.60, 0.44]);
    const sunCol = V.mul(pal([1.5, 0.45, 0.28], [2.8, 1.45, 0.72], [2.9, 1.62, 0.88]), 0.22 + 0.78 * glow);
    const flight = t < I.fold, whole = sm(I.whole - 3, I.whole + 3, t);
    const burst = t > I.coo + 0.3 ? 2.1 * (1 - Math.exp(-(t - I.coo - 0.3) * 1.5)) * Math.exp(-(t - I.coo - 0.3) * 0.22) : 0;
    const m = {
      t, sun, top, mid, low, sunCol, stars: 1.2 * (1 - sm(0.1, 0.55, day)) + 0.12, core: [0, 1.6, 0], field: 1.25 * sm(I.whole - 2, I.whole + 6, t) * (1 - 0.65 * front), flock: mix(0.35, 1, sm(I.land + 6, I.whole, t)), burst, clear: front, birds: 17000,
      clouds: 1, cloudTop: mix(1.0, 2.02, whole), cloudBase: -0.7, steer: ptr, cloudScale: 1.6,
      tunnel: t < I.land + 3 ? mix(-1.8, 8.8, Math.pow(clamp(t / (I.land + 1.6)), 1.15)) : null,
    };
    if (t < I.fold + 5) {
      const g = this.skim(Math.min(t, I.fold) + 0.02), f = V.norm(V.sub(g.at, g.eye));
      m.escort = { p: V.add(V.mad(eye, f, 0.05 + 0.5 * Math.pow(Math.max(0, t - I.fold), 1.6)), [0, -0.02, 0]), f: V.norm([f[0], f[1] + 0.05, f[2]]), u: [0, 1, 0], n: 70 };
    }
    const blind = t < I.land * 0.62; // nothing to see yet but irises
    if (blind) { m.flock = m.field = m.clouds = 0; }
    const face = sm(I.hush - 2, I.wake, t), wave = t > I.coo && t < I.coo + 5 ? [0.55, 2.35, 0, (t - I.coo) * 1.05 + 0.02] : null, hazeD = mix(mix(0.20, 0.10, day), 0.028, sm(I.fold + 2, I.whole, t));
    const fill = V.norm(V.sub(eye, [0.2, 1.6, 0])), focus = V.len(V.sub(eyeP, eye));
    const c = flight ? V.add(eye, [0.85, -0.15, 0]) : V.lerp([0, 1.5, 0], eyeP, face), r = flight ? 1.25 : mix(2.3, 0.62, face);
    return {
      cam: { eye, at, fov, roll, near: t > I.dark - 3 ? 0.002 : 0.012, far: 80 },
      light: {
        keyDir: sun, key: V.mul(sunCol, 1.75), sky: V.mul(mid, 1.35), gnd: V.mul(low, 0.36), rimDir: V.add(fill, [0, 0.35, 0]), rim: V.mul(V.lerp(mid, low, 0.35 + 0.15 * front), mix(0.5, 1.5, behind) + 0.9 * front),
        haze: [...V.add(V.mul(low, 0.55), V.mul(mid, 0.38)), hazeD], hazeSun: V.mul(sunCol, 0.32), hazeY: mix(1.25, 1.5, whole),
      },
      shadow: { c, r, depth: 9 },
      bird: blind ? null : { model: M.id(), noFeet: true, film: mix(1.5, 1.4, whole), sheen: 1.0, glow: 0.55 * wake, wind: flight ? 0.42 : 0.22, time: t, gloss: 1.3, wave: o.wave || wave, touch: o.touch, touchDir: o.touchDir },
      env: 1, envGain: 1 - sm(I.dark - 1.6, I.dark - 0.4, t), mono: 0, back: this.back(m), after: this.after(m),
      focus, aperture: t > I.wake && t < I.dark ? 0.42 * sm(I.wake, I.wake + 2, t) : 0,
      print: { age: 0, calm: 0, gateSoft: 0, exposure: 1.0, bloom: 0.2, threshold: 1.15, sat: 1.06 },
    };
  }
}
