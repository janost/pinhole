// The picture itself: what is shown, in what order, for how long, and what the visitor can do about it.
'use strict';

const FPS = 18; // the outside world runs at silent speed

class Film {
  constructor(canvas) {
    this.cv = canvas;
    this.st = new Stage(canvas); this.bird = this.st.bird; this.sets = this.st.sets;
    this.mind = new Mind(this.st); this.actor = new Actor(this.bird); this.bench = new Bench(); this.cards = new Cards(this.st);
    this.ptr = [0, 0]; this.ptrS = [0, 0]; this.ptrV = [0, 0]; this.stroke = 0; this.ptrIn = false;
    this.hold = 0; this.held = false; this.company = 0; this.frame = 0;
    this.quality = { live: 1, still: 1 }; // resolution scale for the 60 Hz scenes and for the 18 Hz ones
    this.shots = this.script(); this.i = -1; this.cut(0);
    this.size();
  }

  // ---- Light and lenses ----------------------------------------------------------------------------------------------

  court(o) {
    const L = { keyDir: [0.42, 0.62, 0.75], key: [3.0, 2.9, 2.75], sky: [0.40, 0.40, 0.40], gnd: [0.21, 0.20, 0.19], rimDir: [-0.7, 0.4, -0.5], rim: [0.5, 0.5, 0.5], back: [0.1, 0.1, 0.1], ...o.light };
    return {
      cam: { eye: o.eye, at: o.at, fov: o.fov || 0.42, near: o.near || 0.05, far: 80, roll: o.roll || 0 }, light: L, shadow: { depth: 14, ...o.shadow },
      bird: o.noBird ? null : { model: M.id(), film: o.film ?? 0.95, sheen: 0.42, tear: o.tear || 0, irisKeep: o.irisKeep || 0, glow: o.glow || 0, time: this.t, ...this.touch() },
      set: this.sets.court(o.set || {}), over: o.over, mono: 1, keep: o.keep || 0, focus: o.focus, aperture: o.aperture ?? 1.3, caption: o.caption,
      env: 0, envGain: o.envGain ?? 1, reveal: o.reveal, print: { age: 1, exposure: 0.86, bloom: 0.2, ...o.print },
    };
  }

  roof(o) {
    const w = o.warm || 0;
    return {
      cam: { eye: o.eye, at: o.at, fov: o.fov || 0.5, near: 0.05, far: 80 },
      light: { keyDir: [0.55, 0.30, -0.8], key: [2.6 + w, 2.35 + w * 0.6, 2.1], sky: [0.78, 0.80, 0.84], gnd: [0.42, 0.41, 0.40], rimDir: [0.5, 0.25, -1], rim: [1.1, 1.05, 1.0], back: [0.3, 0.3, 0.3] },
      shadow: { c: [0, 1, 0], r: o.sr || 5.5, depth: 18 },
      bird: { model: chain(M.trs(o.bx, 0, 0.02), M.ry(Math.PI / 2 + (o.turn || 0))), film: 1.3, sheen: 0.9, time: this.t, wind: 0.10, irisKeep: w, ...this.touch() },
      set: this.sets.roof(), back: this.sets.city({ t: this.t, warm: w }), over: this.sets.flurry({ t: this.t }), top: this.sets.flurry({ t: this.t + 40 }, true),
      mono: 1 - 0.85 * w, keep: 0.35 + 0.65 * w, focus: V.len(V.sub(o.eye, [o.bx, 1.9, 0])), aperture: 0.75, env: 0, envGain: 0.3,
      print: { age: 1 - 0.55 * w, exposure: 0.98 + 0.12 * w, bloom: 0.24 + 0.08 * w },
    };
  }

  // Plumage under the pointer.
  touch() {
    return { touch: [this.ptrS[0], this.ptrS[1], 0.13, this.ptrIn ? this.stroke : 0], touchDir: this.ptrV };
  }

  eyeCentre() {
    const e = this.bird.eyeMatrix(0), v = this.st.vp; if (!v) return [this.st.w / 2, this.st.h / 2];
    const p = [e[12], e[13], e[14]], w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15];
    return [((v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w * 0.5 + 0.5) * this.st.w, ((v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13]) / w * 0.5 + 0.5) * this.st.h];
  }

  // ---- Script --------------------------------------------------------------------------------------------------------

  script() {
    const S = [], add = (name, dur, frame, o = {}) => S.push({ name, dur, frame, ...o });
    const card = (body, dur, o) => add('card', dur, () => ({ card: { tex: o && o.title ? this.cards.title() : this.cards.text(body, o), gain: 0.92 }, print: { age: 1, exposure: 1, bloom: 0.22 } }));
    const pose = (d, dt) => { Object.assign(this.bird.pose, { unroll: 0, sitting: false, puff: d.puff || 0, neck: d.neck || [0.57, 2.42, 0], lean: d.lean || 0, leanSide: 0, legs: d.legs || [{ dz: 0, lift: 0 }, { dz: 0, lift: 0 }] }); this.actor.step(dt, { ptr: this.ptrS, heed: 0.8, ...d }); this.bird.update(); };
    const bench = o => { this.bench.draw({ t: this.t, blur: 5, ...o }); this.st.bench = this.benchTex = this.st.canvasTexture(this.bench.soft, this.benchTex); };
    const drift = (a, b, k) => V.lerp(a, b, k);
    const HEADLIGHT = { c: [0.6, 2.4, 0], r: 0.46, depth: 12 };

    add('open', 5.4, (t, dt) => {
      bench({}); pose({ range: 0.16, lids: 0.12 }, dt);
      const o = 0.02 + 1.0 * ease(t / 2.6) + (t > 4.9 ? -(ease((t - 4.9) / 0.5)) * 1.02 : 0);
      return this.court({ eye: drift([0.84, 2.56, 1.02], [0.90, 2.57, 1.18], t / 5.4), at: [0.67, 2.49, 0.1], focus: 0.94 + 0.03 * t, shadow: HEADLIGHT, print: { iris: [0.5, 0.5, o] } });
    }, { yaw: 0 });
    card('', 3.6, { title: true });
    add('wide', 5.6, (t, dt) => {
      bench({ talk: [t < 2.6 ? 1 : 0, t > 3 ? 0.9 : 0, t > 1.6 && t < 4 ? 0.8 : 0] }); pose({ range: 0.5, heed: 0.4 }, dt);
      return this.court({ eye: drift([1.2, 2.3, 15.5], [0.9, 2.3, 14.2], t / 5.6), at: [0.3, 3.35, 0], fov: 0.54, focus: 15, aperture: 0.5, shadow: { c: [0, 1.0, -1.5], r: 4.4, depth: 20 }, set: { benchT: [-9.6, -2.3, 19.2, 12], pool: [0.4, 3.4, 6.4, 0.16] } });
    });
    card('The City against a Pigeon, on a charge of idiocy.', 4.0);
    add('stare', 3.8, (t, dt) => {
      bench({ talk: [0, 1, 0] }); pose({ yaw: -1.44, range: t < 0.8 ? 0.2 : 0.03, heed: 0.25, roll: t > 2.3 ? 0.32 : 0, calm: 2 }, dt);
      return this.court({ eye: [0.75, 2.58, 3.0 - t * 0.05], at: [0.63, 2.3, 0], fov: 0.4, focus: 2.8, aperture: 1.5, shadow: { c: [0.5, 2, -0.2], r: 1.1 }, light: { keyDir: [0.42, 0.34, 0.9], sky: [0.55, 0.55, 0.55], gnd: [0.42, 0.41, 0.39] } });
    }, { yaw: -1.44 });
    card('That of a Tuesday it did walk into the same glass door nine times.', 5.0, { head: 'First.' });
    add('glass', 5.0, t => { const z = 1.02 + 0.028 * t; return { card: { tex: this.cards.glass(), gain: 0.95, zoom: z }, caption: t > 0.7 ? this.cards.caption('Exhibit A.') : null, print: { age: 1, exposure: 1.02, bloom: 0.26 } }; });
    card('How doth the accused plead?', 2.8);
    add('plead', 3.3, (t, dt) => {
      bench({}); if (t > 1.5 && !this.once) { this.once = true; this.actor.blinkNow(); } pose({ yaw: 0.05, range: 0.03, heed: 0.2, noBlink: t < 1.4 || t > 2.1 }, dt);
      return this.court({ eye: [1.15, 2.55, 2.1], at: [0.66, 2.38, 0], fov: 0.42, focus: 1.95, aperture: 1.3, shadow: { c: [0.55, 2.2, 0], r: 0.8 } });
    });
    card('The accused hath blinked.', 2.8);
    card('That being bidden to build a nest, it brought one stick.', 4.6, { head: 'Second.' });
    add('stick', 4.4, t => {
      bench({ talk: [0, 0, 1] });
      return this.court({ noBird: true, eye: drift([0.75, 1.75, 3.6], [0.45, 1.62, 3.0], t / 4.4), at: [0, 0.8, 0], fov: 0.42, focus: 3.3 - 0.12 * t, set: { stick: 1, turn: 0.26 }, shadow: { c: [0, 0.7, 0], r: 1.35 }, caption: t > 0.6 ? this.cards.caption('Exhibit B.') : null });
    });
    add('admire', 3.2, (t, dt) => {
      bench({}); const down = t > 0.5 && t < 2.1; pose({ yaw: down ? -0.75 : -0.25, pitch: down ? -0.62 : 0.05, range: 0.05, heed: 0.15, puff: 0.1 }, dt);
      return this.court({ eye: [1.7, 2.35, 4.7], at: [0.12, 1.62, 0.1], fov: 0.46, focus: 4.6, aperture: 1.1, set: { stickBeside: 1 }, shadow: { c: [0.1, 1.5, 0], r: 1.8 } });
    });
    card('The accused is proud of the stick.', 3.0);
    add('proud', 3.6, (t, dt) => {
      bench({ lean: 0.2 }); const u = ease((t - 0.4) / 1.4); pose({ yaw: 0.16, pitch: 0.12 * u, range: 0.03, heed: 0.1, calm: 2, puff: 0.05 + 0.75 * u, neck: [0.55, 2.42 + 0.06 * u, 0] }, dt);
      return this.court({ eye: [2.3, 0.85, 3.6], at: [0.16, 1.86, 0], fov: 0.52, focus: 3.7, aperture: 1.0, set: { stickBeside: 1, pool: [-1.4, 5.2, 4.4, 0.10] }, shadow: { c: [0.1, 1.5, 0], r: 1.9 }, light: { rim: [1.5, 1.5, 1.5] } });
    });
    card('That its mate being four winters dead, it sitteth yet upon their ledge at evening, and leaveth room.', 7.2, { head: 'Third.', size: 70 });
    add('tear', 9.4, (t, dt) => {
      bench({ lean: 0.3 }); const g = smooth(0.6, 3.4, t); pose({ yaw: 0.03, pitch: -0.10 * g, range: 0.02, heed: 0.12, calm: 3, lids: 0.10 + 0.26 * g }, dt);
      return this.court({ eye: drift([0.93, 2.50, 1.16], [0.84, 2.48, 0.86], ease(t / 9)), at: [0.665, 2.445, 0.1], focus: 1.02 - 0.03 * t, aperture: 1.5, shadow: HEADLIGHT, keep: 0.95 * smooth(1.5, 7, t), tear: smooth(1, 3.6, t),
        light: { key: [2.5, 2.45, 2.3], sky: [0.26, 0.26, 0.27], gnd: [0.13, 0.13, 0.13] }, over: this.tearDrop(t - 3.6) });
    });
    card('Is there anything in its head?', 3.2);
    add('lean', 4.8, (t, dt) => {
      bench({ lean: ease(t / 2.4), point: clamp((t - 0.8) / 1.5), talk: [1, 0.4, 0] }); pose({ yaw: -0.6, range: 0.4, heed: 0.4, neck: [0.55, 2.42 - 0.12 * ease(t / 2.4), 0] }, dt);
      return this.court({ eye: drift([1.0, 2.0, 10.6], [0.9, 2.1, 9.2], t / 4.8), at: [0.3, 2.95, 0], fov: 0.56, focus: 10, aperture: 0.6, shadow: { c: [0, 1.0, -1.5], r: 4.4, depth: 20 }, set: { benchT: [-8.2, -1.5, 16.4, 10.2], pool: [0.3, 3.0, 5.0, 0.12] } });
    });
    card('Two grams of brain, the doctors find. It is chiefly for pecking.', 4.8);
    card('Whoso would know more, let him look.', 4.8, { foot: 'press upon the eye, and do not let go' });
    add('gaze', Infinity, (t, dt) => this.gaze(t, dt), { live: true, waits: true });
    add('inside', INSIDE.end, (t, dt) => this.inside(t, dt), { live: true });
    add('back', 4.2, (t, dt) => {
      bench({}); pose({ yaw: 0.02, range: 0.05, lids: 0.12, calm: 2 }, dt);
      return this.court({ eye: drift([0.80, 2.545, 0.70], [0.92, 2.56, 1.2], ease(t / 4)), at: [0.665, 2.50, 0.1], focus: 0.62 + 0.11 * t, shadow: HEADLIGHT });
    });
    card('Let the record show that the court saw nothing.', 4.4);
    card('The accused is found an idiot, and is free to go.', 4.8);
    add('ledge', 14, (t, dt) => this.ledge(t, dt, 0));
    add('ledge2', 7.5, (t, dt) => this.ledge(t, dt, 1));
    add('ledge3', Infinity, (t, dt) => this.ledge(t, dt, 2), { last: true });
    return S;
  }

  // A bead that wells at the lower lid, hesitates, and runs down over the feathers.
  tearDrop(t) {
    if (t < 0) return null;
    return (st, u) => {
      const b = this.bird, path = [[0.052, -0.012], [0.057, -0.026], [0.062, -0.05], [0.064, -0.078], [0.060, -0.105], [0.052, -0.13], [0.05, -0.19]];
      const run = t < 1.1 ? 0.05 * ease(t / 1.1) : 0.05 + 0.95 * Math.pow(clamp((t - 1.1) / 2.9), 1.5) + 0.02 * Math.sin(t * 5), [x, y] = spline(path, run), pr = tableAt(HEAD_PROFILE, x), c = clamp((y - pr[1]) / (y > pr[1] ? pr[2] : pr[3]), -1, 1);
      const z = Math.sqrt(1 - c * c) * pr[4] + mix(0.012, 0.027, smooth(-0.03, -0.09, y)), sw = ease(t / 1.0) * (1 - smooth(0.9, 1, run)), gl = st.gpu.gl;
      const n = V.norm([0.15, -0.35 * c * -1, 1]);
      st.gpu.use(st.pDrop, { ...u, uC: M.point(b.headM, [x, y, z]), uDx: M.dir(b.headM, [1, 0, 0]), uDy: M.dir(b.headM, [0, 1, 0]), uDz: M.dir(b.headM, n), uSize: [0.0112 * sw, 0.0118 * sw, 0.0068 * sw], uAlpha: 1 });
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(b.vPolar); gl.drawElements(gl.TRIANGLES, b.polarN, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.BLEND);
    };
  }

  // The eye waits. Holding draws the lens in, and colour out.
  gaze(t, dt) {
    const h = this.hold = clamp(this.hold + (this.held ? dt / 4.6 : -dt / 1.6));
    const k = ease(h), late = smooth(0.5, 0.95, h);
    this.bench.draw({ t: this.t, blur: 5, lean: 0.8, talk: [0.4, 0, 0.3] }); this.st.bench = this.benchTex = this.st.canvasTexture(this.bench.soft, this.benchTex);
    Object.assign(this.bird.pose, { unroll: 0, sitting: false, puff: 0, neck: [0.57, 2.42, 0], legs: [{ dz: 0, lift: 0 }, { dz: 0, lift: 0 }] });
    this.actor.step(dt, { yaw: 0.02, range: h > 0 ? 0 : 0.09, heed: h > 0 ? 0 : 0.5, ptr: this.ptrS, lids: mix(0.12, 0, k), noBlink: h > 0.02 });
    this.bird.pose.pupil += 0.22 * smooth(0.1, 0.8, h);
    this.bird.update();
    const e = this.bird.eyeMatrix(0), c = [e[12], e[13], e[14]], z = V.norm([e[8], e[9], e[10]]);
    // Approach along the axis of the eye, distance falling geometrically so the plunge never seems to slow.
    const far = [0.86, 2.55, 1.06], dist = 0.98 * Math.pow(0.0145 / 0.98, k), eye = V.lerp(far, V.mad(c, z, dist), smooth(0, 0.35, k)), at = V.lerp([0.675, 2.49, 0.1], c, smooth(0, 0.3, k));
    if (h >= 1) { this.memory(); this.cut(this.i + 1); return null; }
    const [cx, cy] = this.eyeCentre(), rad = h > 0 ? this.st.h * 2.4 * Math.pow(h, 1.5) : 0;
    if (this.sound) { this.sound.ride(this.sound.drone, 0.75 * h, 0.1); this.sound.droneLP.frequency.setTargetAtTime(120 + 900 * h * h, this.sound.c.currentTime, 0.1); }
    this.open = late;
    return this.court({ eye, at, fov: mix(0.42, 0.44, k), near: h > 0.4 ? 0.002 : 0.03, focus: V.len(V.sub(c, eye)), aperture: 1.5 * (1 - smooth(0.6, 0.9, h)), shadow: { c: [0.6, 2.4, 0], r: 0.42, depth: 12 },
      keep: 0.9, irisKeep: 0, glow: 0.35 * k, envGain: 1 - smooth(0.62, 0.82, h), reveal: h > 0 ? [cx, cy, rad, this.st.h * 0.3 * Math.min(1, h * 4)] : null, print: { exposure: mix(0.86, 0.98, k), calm: 1 - k } });
  }

  inside(t, dt) {
    const I = INSIDE, s = this.sound;
    this.open = 1 - smooth(I.dark + 2.2, I.end - 0.4, t);
    if (s) { s.follow(t); s.ride(s.drone, 0.5 * (1 - smooth(1, I.land, t)), 0.3); s.ride(s.wind, t < I.dark ? 0.06 + 0.16 * smooth(I.land - 2, I.land + 1, t) * (1 - 0.6 * smooth(I.whole, I.hush, t)) : 0, 0.4); }
    if (t > I.dark + 0.15) {
      // In the black of her eye there is a small lit room.
      if (!this.kept) this.memory();
      const u = ease((t - I.dark - 0.8) / (I.end - I.dark - 1.0)), z = 0.045 * Math.pow(1 / 0.045, u);
      return { card: { tex: this.kept, gain: 1.0, zoom: z, upright: true }, print: { age: smooth(0.2, 0.9, u), exposure: 0.92, bloom: 0.2, gateSoft: u, calm: u } };
    }
    if (this.ripple) { const a = this.ripple; a[3] += dt; if (a[3] > 3.4) this.ripple = null; }
    return this.mind.journey(t, this.ptrS, { wave: this.ripple && !(t > I.coo - 0.2 && t < I.coo + 5) ? [...this.ripple.slice(0, 3), this.ripple[3] * 0.9 + 0.02] : null, ...this.touch() });
  }

  // A click inside: the nearest feathers to the ray start a shiver that travels.
  strike() {
    const v = this.st.vp, b = this.bird; if (!v) return null;
    let best = 9, at = null;
    for (let i = 4; i < NS; i += 4) for (let j = 0; j < NT; j += 3) {
      const p = b.at(BODY, i / (NS - 1), j / NT), w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15]; if (w < 0.02) continue;
      const x = (v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w - this.ptrS[0], y = (v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13]) / w - this.ptrS[1], d = x * x + y * y + 0.02 * w;
      if (d < best) { best = d; at = p; }
    }
    return at && [...at, 0];
  }

  // Keeps the court's view of him, to be found again in her eye.
  memory() {
    const st = this.st, gl = st.gpu.gl, [x, y, w, h] = this.gate(0);
    if (!this.kept) this.kept = st.gpu.target(960, 720, { internal: gl.R11F_G11F_B10F });
    Object.assign(this.bird.pose, restPose(), { blink: [0.12, 0.12] }); this.bird.update();
    const sc = this.court({ eye: [0.80, 2.545, 0.70], at: [0.665, 2.50, 0.1], focus: 0.62, shadow: { c: [0.6, 2.4, 0], r: 0.46, depth: 12 } });
    sc.cam.zoom = h / st.h; sc.gate = [x, y, w, h];
    st.render(sc);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, st.hdr.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.kept.f);
    gl.blitFramebuffer(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), 0, 0, 960, 720, gl.COLOR_BUFFER_BIT, gl.LINEAR);
  }

  // Evening. It sidesteps, a little at a time, until there is room for two.
  ledge(t, dt, part) {
    const T = part === 0 ? t : part === 1 ? 14 + t : 21.5 + t, from = 0.42, to = -0.78, steps = 5, per = 0.62, u = clamp((T - 3.2) / per / steps) * steps, n = Math.min(steps - 1, Math.floor(u)), f = u >= steps ? 1 : u - n, d = (to - from) / steps;
    const near = part === 2 && this.ptrIn ? Math.exp(-Math.pow((this.ptrS[0] - this.roomX()) / 0.30, 2) - Math.pow((this.ptrS[1] + 0.25) / 0.55, 2)) : 0;
    this.company += ((near > 0.35 ? 1 : 0) - this.company) * (1 - Math.exp(-dt * (near > 0.35 ? 0.55 : 0.4)));
    const w = this.company, sit = smooth(0.4, 0.9, w), bx = from + d * (n + ease(f)) + 0.24 * sit;
    const a = ease(clamp(f * 2)), b = ease(clamp(f * 2 - 1)), e = ease(f), moving = u > 0 && u < steps;
    const legs = moving ? [{ dz: d * (b - e), lift: 0.05 * Math.sin(Math.PI * clamp(f * 2 - 1)) }, { dz: d * (a - e), lift: 0.05 * Math.sin(Math.PI * clamp(f * 2)) }] : [{ dz: 0, lift: 0 }, { dz: 0, lift: 0 }];
    const done = T > 3.2 + per * steps, looks = done && (T < 9.8 || (T > 15.5 && T < 19.5) || w > 0.15 || (part === 2 && Math.sin(T * 0.31) > 0.72));
    Object.assign(this.bird.pose, { unroll: 0, sitting: false, legs, puff: 0.22 + 0.28 * smooth(8, 12, T) + 0.1 * sit, neck: [mix(0.55, 0.50, smooth(8, 12, T)), mix(2.40, 2.27, smooth(8, 12, T)) - 0.05 * sit, 0.17 * sit], lean: 0, leanSide: 0.12 * sit });
    this.actor.step(dt, { yaw: looks ? -1.05 : 0, pitch: looks ? -0.16 : 0.03, roll: -0.18 * sit, range: looks ? 0.05 : 0.3 * (1 - w), heed: 0, calm: 1.8, lids: 0.12 + 0.88 * smooth(0.72, 0.97, w), speed: 20 });
    this.bird.update();
    if (this.sound) { this.sound.ride(this.sound.company, 0.34 * smooth(0.25, 1, w), 0.5); }
    const o = part === 1 ? { eye: [0.95, 2.35, 3.9 - 0.02 * t], at: [-0.25, 1.95, 0], fov: 0.52, sr: 3 } : { eye: V.lerp([0.3, 2.3, 7.9], [0.12, 2.25, 6.7], ease(T / 40)), at: [0.0, 2.0, 0], fov: 0.54 };
    return this.roof({ ...o, bx, warm: w });
  }

  // Where the empty place falls on screen, -1..1.
  roomX() { const v = this.st.vp; if (!v) return 0.2; const p = [0.72, 1.6, 0], w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15]; return (v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w; }

  // ---- Projection ----------------------------------------------------------------------------------------------------

  cut(i) {
    this.i = i; this.s = this.shots[i]; this.t0 = 0; this.once = false; this.ripple = null; this.acc = 1;
    this.actor.reset(this.s.yaw || 0);
    if (this.s.name !== 'gaze') this.hold = 0;
    if (this.s.name === 'inside' && this.sound) { this.sound.wake(); this.sound.rewind(); }
    if (this.s.name === 'back' && this.sound) this.sound.hush();
    if (this.s.name === 'open' && this.sound) this.sound.ride(this.sound.company, 0, 0.8);
    if (this.s.name !== 'gaze' && this.s.name !== 'inside') this.open = 0;
    if (this.onCut) this.onCut(this.s);
  }

  gate(open = this.open || 0) {
    const { w, h } = this.st, m = 0.045 * h, H = Math.min(h - 2 * m, (w * 0.97) * 0.75), W = H * 4 / 3;
    return [mix((w - W) / 2, 0, open), mix((h - H) / 2, 0, open), mix(W, w, open), mix(H, h, open)];
  }

  size() {
    const cap = Math.sqrt(3.2e6 / Math.max(1, innerWidth * innerHeight)), d = Math.min(2, window.devicePixelRatio || 1, cap) * this.quality[this.s.live ? 'live' : 'still'], w = Math.max(64, Math.round(innerWidth * d)), h = Math.max(64, Math.round(innerHeight * d));
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.st.resize(w, h);
  }

  // Advances by dt seconds. Outside, pictures only change eighteen times a second.
  tick(dt) {
    this.t = (this.t || 0) + dt; this.t0 += dt;
    const k = 1 - Math.exp(-dt * 9), px = this.ptrS[0], py = this.ptrS[1];
    this.ptrS[0] += (this.ptr[0] - px) * k; this.ptrS[1] += (this.ptr[1] - py) * k;
    const vx = (this.ptrS[0] - px) / Math.max(dt, 1e-3), vy = (this.ptrS[1] - py) / Math.max(dt, 1e-3), sp = Math.hypot(vx, vy);
    this.stroke += (clamp(sp * 0.9) - this.stroke) * (1 - Math.exp(-dt * (sp * 0.9 > this.stroke ? 10 : 1.6)));
    if (sp > 0.05) this.ptrV = [vx / sp, vy / sp];
    if (this.t0 >= this.s.dur) this.cut(this.i + 1);
    if (this.s.live) { this.frame = Math.floor(this.t * FPS); this.show(this.s.frame(this.t0, dt)); return; }
    this.acc += dt * FPS;
    if (this.acc >= 1) { const n = Math.min(4, Math.floor(this.acc)); this.acc -= Math.floor(this.acc); this.frame += n; this.show(this.s.frame(this.t0, n / FPS)); }
  }

  show(sc) {
    if (!sc) return;
    this.size();
    const g = this.gate(), { h } = this.st;
    sc.gate = g; if (sc.cam) sc.cam.zoom = mix(g[3] / h, Math.min(1, this.st.w / h / 1.15), this.open || 0);
    sc.print = { frame: this.frame, time: this.t, gateSoft: 1 - (this.open || 0), ...sc.print };
    if (sc.card && sc.card.zoom) { const z = sc.card.zoom, G = this.gate(sc.card.upright ? 0 : undefined), W = G[2] * z, H = G[3] * z; sc.card.rect = [G[0] + (G[2] - W) / 2, G[1] + (G[3] - H) / 2, W, H]; }
    this.st.render(sc);
  }
}
