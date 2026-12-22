// Running order, cameras, photographs, accidents.

const $ = id => document.getElementById(id);
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FRAME = COVER_W / COVER_H;
const ALL = [...LOOKS, DESIGNER];
const YOLK = { front: [1.0, 0.36, 0.008], rough: 0.14, metal: 0, coat: 1 }, WHITE = { front: [0.55, 0.56, 0.52], rough: 0.06, metal: 0, coat: 1 };

class Show {
  constructor() {
    this.cloth = new Cloth(); this.scene = new Scene(); this.body = new Body(); this.sound = new Sound(); this.covers = new Covers();
    checkPrograms();
    this.scene.build();
    this.copy = program('copy', FULL_VS, 'in vec2 vUv; out vec4 o; uniform sampler2D uTex; void main(){ o=texture(uTex,vUv); }');
    this.puddle = this.puddleMesh();
    this.beat = 0; this.look = -1; this.phase = 'invite'; this.seen = new Set();
    this.scale = 1; this.pace = []; this.ceiling = 1;
    this.aim = { x: 0.5, y: 0.5, sx: 0, sy: 0, size: 0.8 };
    this.tug = null; this.strain = 0; this.accident = null; this.blow = 0; this.fade = 0;
    this.keeps = Math.min(screen.width, screen.height) > 600; // the line-up costs 10 MB of video memory a look
    this.origin = 0; this.now = 0; this.last = 0; this.wind = [0, 0, 0]; this.gust = [0, 0, 0];
  }

  // --- time ---
  /** The audio clock leads once it runs; before that, or with no sound device, the frame clock. */
  time() { return this.sound.ctx && !this.deaf ? this.sound.ctx.currentTime : performance.now() / 1000; }
  /** Audio time advances in blocks, so the picture follows a smoothed copy of it. */
  keepTime(dt) {
    const raw = this.time(), ctx = this.sound.ctx;
    if (ctx && !this.deaf) {
      this.stall = raw === this.heard ? (this.stall || 0) + dt : 0; this.heard = raw;
      if (this.stall > 1.5) { const b = this.beatAt(this.now); this.deaf = true; this.now = this.time(); this.origin = this.now - b * BEAT; return; }
    }
    this.now += dt; const off = raw - this.now;
    this.now = Math.abs(off) > 0.2 ? raw : this.now + off * Math.min(1, dt * 4);
  }
  beatAt(t) { return (t - this.origin) / BEAT; }
  timeOf(b) { return this.origin + b * BEAT; }

  // --- running order ---
  dress(i) {
    const L = i < 0 ? INVITATION : ALL[i];
    this.look = i; this.L = L; this.accident = null; this.tug = null; this.strain = 0;
    this.body.reset(L.style); this.body.update(this.beat, 0);
    this.cloth.root = null; this.cloth.load(L.built ||= L.patches()); this.cloth.settle(this.body);
    const s = this.scene;
    s.world = L.world; s.gasp = 9; s.pops = []; s.lineup = i === 12 && s.kept.filter(Boolean).length > 1;
    L.stamp ||= stampTexture(i < 0
      ? [['PALTRY', 19.5], ['A DOZEN LOOKS', 8.4], ['ADMIT ONE EGG', 8.4], ['CLICK TO BE', 8.4], ['SEATED', 8.4]]
      : [[`${String(L.no).padStart(2, '0')}PL12`, 13], ['PALTRY', 17], ['BB 22 DEC', 11]]);
    s.star = { look: L, stamp: L.stamp, visible: true };
    this.warm = L.patches && i >= 0 && i < 12 ? 70 : 0;
    this.sound.track = i === 12 ? BOW_TRACK : TRACKS[Math.max(i, 0)];
    this.kept = false;
  }

  /** Start look `i` from the top, now. */
  cue(i, at = 0) {
    this.phase = 'show'; this.origin = this.now - at * BEAT; this.beat = at;
    this.dress(i); this.sound.resume(); this.sound.next = this.origin; this.seen.add(i);
    this.sound.crowd(0.10);
    ui.look(this.L, i);
  }

  seat() {
    if (this.phase !== 'invite') return;
    this.sound.start(); this.sound.shutter();
    this.phase = 'lights'; this.leftAt = performance.now();
    ui.seated();
  }

  invite() { this.phase = 'invite'; this.beat = 0; this.dress(-1); this.fade = 0; ui.invite(); }

  // --- cameras: [from beat, name] ---
  cuts() {
    if (this.look === 12) return [[0, 'portal'], [10, 'tiny'], [18, 'crane'], [26, 'pit'], [35, 'tiny'], [44, 'tinyClose']];
    const A = [[0, 'portal'], [9, 'pit'], [15, 'low'], [20, 'house'], [27, 'detail'], [31, 'pit'], [40, 'orbit'], [48, 'turn'], [54, 'leave']];
    const Z = [[0, 'portal'], [8, 'side'], [14, 'pit'], [20, 'detail'], [24, 'low'], [29, 'crane'], [34, 'pit'], [42, 'orbit'], [49, 'turn'], [55, 'leave']];
    const C = [[0, 'portal'], [9, 'low'], [14, 'house'], [21, 'pit'], [28, 'detail'], [32, 'pit'], [41, 'orbit'], [48, 'leave'], [55, 'crane']];
    return [A, Z, C][this.look % 3];
  }

  camera(b) {
    const z = this.body.z, side = this.look % 2 ? 1 : -1, t = this.scene.time, small = this.look === 12;
    const top = small ? 0.3 : 1.0, sway = [Math.sin(t * 0.7) * 0.012 + Math.sin(t * 1.9) * 0.004, Math.sin(t * 0.9 + 1) * 0.008, 0];
    let shot = 'pit', since = 0;
    if (this.accident) shot = this.accident.broken ? 'yolk' : 'fall';
    else { const c = this.cuts().filter(c => c[0] <= b).at(-1); shot = c[1]; since = b - c[0]; }
    if (this.tug && this.held) { shot = this.held.shot; since = b - this.held.from; }
    if (shot !== this.shot || since < this.since - 1) { this.mark = z; this.newShot = true; }
    this.shot = shot; this.since = since; const m = this.mark;
    const far = (eye, at, half, ap = 0.7) => { const d = V.len(V.sub(eye, at)); return { eye, at, fov: 2 * Math.atan(half / d) * 180 / Math.PI, focus: Math.max(d - 0.1, 0.3), aperture: ap }; };
    let c;
    switch (shot) {
      case 'portal': c = { eye: [0.0, 1.25, -9.5 + since * 0.10], at: [0, 1.95, PORTAL_Z], fov: 31, focus: Math.max(-9.5 - z, 2), aperture: 0.35 }; break;
      case 'low': c = far([side * 1.45, 0.16, m + 4.6], [0, 0.92, z + 0.1], 1.12, 0.9); c.roll = side * 0.05; break;
      case 'house': c = far([side * 5.6, 1.72, z + 1.4], [0, 1.03, z], 1.22, 1.2); break;
      case 'side': c = far([-side * 4.4, 1.1, z + 2.6], [0, 1.02, z], 1.25, 0.9); break;
      case 'detail': c = far([side * 0.7, 1.45, z + 2.6 - since * 0.05], [0, 1.46, z], 0.62, 0.8); break;
      case 'crane': c = far([side * 1.9, 5.2, z + 5.4 - since * 0.1], [0, 0.6, z - 0.7], small ? 2.2 : 2.0, 0.5); break;
      case 'orbit': { const a = side * (0.42 + since * 0.035); c = far([Math.sin(a) * 5, 1.15, z + Math.cos(a) * 5], [0, 1.02, z], 1.18, 0.8); break; }
      case 'turn': { const a = side * (1.0 + since * 0.05); c = far([Math.sin(a) * 4.6, 0.9, z + Math.cos(a) * 4.6], [0, 1.0, z - 0.2], 1.3, 0.8); break; }
      case 'leave': c = far([side * 0.5, 0.95, 1.6], [0, 1.05, Math.min(z, -2.4)], 1.35 + since * 0.03, 0.6); break;
      case 'fall': c = far([this.accident.side * 3.0, 0.8, m + 3.6], [0, 0.7, z], 1.35, 0.8); break;
      case 'yolk': { const e = this.accident.at, k = this.accident.t; c = far([e[0] + this.accident.side * 0.5, 0.34 + k * 0.02, e[2] + 1.5 - k * 0.03], [e[0] - this.accident.side * 0.10, 0.17, e[2] - 0.05], 0.40 + k * 0.022, 0.8); break; }
      case 'tiny': c = far([side * 1.0, 0.13, m + 3.0], [0, 0.16, z], 0.44, 1.0); break;
      case 'tinyClose': c = far([side * 0.35, 0.16, z + 1.5], [0, 0.12, z], 0.24 + since * 0.012, 1.0); break;
      default: c = far([side * 0.12, 1.28, 5.3], [0, top, z], (small ? 0.9 : 1.22) - since * 0.008, 0.75);
    }
    if (small && shot === 'pit') c = far([0, 0.6, 4.4], [0, 0.55, z], 1.5, 0.5);
    // the operator breathes, and leans where you point
    const D = c.focus * 0.045, r = V.norm(V.cross(V.sub(c.at, c.eye), [0, 1, 0]));
    c.eye = V.add(V.add(c.eye, V.mul(sway, c.focus * 0.35)), V.add(V.mul(r, this.aim.sx * D * 2.2), [0, Math.max(-this.aim.sy * D, 0.05 - c.eye[1]), 0]));
    c.eye[1] = Math.max(c.eye[1], 0.08);
    const a = canvas.width / canvas.height;
    if (a < 0.85) c.fov = 2 * Math.atan(Math.tan(c.fov * Math.PI / 360) * Math.min(0.85 / a, 1.7)) * 180 / Math.PI;
    return c;
  }

  // --- the frame ---
  tick(ms) {
    const dt = clamp((ms - this.last) / 1000 || 1 / 60, 0.001, 0.1); this.last = ms;
    const s = this.scene; s.time += dt; this.keepTime(dt); this.adapt(dt);
    const A = this.aim; A.sx += (A.x * 2 - 1 - A.sx) * Math.min(1, dt * 2.5); A.sy += (A.y * 2 - 1 - A.sy) * Math.min(1, dt * 2.5);
    this.gust = V.mul(this.gust, Math.exp(-dt * 3)); this.blow *= Math.exp(-dt * 11); if (this.blow < 0.01) this.blow = 0;
    s.flash.power = s.flash.power > 0.3 ? s.flash.power * Math.exp(-dt * 16) : 0;
    s.pops = s.pops.filter(p => (p.power *= Math.exp(-dt * 15)) > 0.03); s.gasp += dt; s.clap = Math.max(0, s.clap - dt * 0.35);
    if (this.phase === 'invite' || this.phase === 'lights') this.lobby(dt); else this.run(dt);
    this.develop(); ui.frame(this, dt);
  }

  lobby(dt) {
    const s = this.scene, t = s.time;
    if (this.phase === 'lights') { const k = (performance.now() - this.leftAt) / 1000; this.fade = Math.max(0, 1 - k * 2.2); if (k > 1.15) { this.cue(0); return; } } else this.fade = Math.min(1, this.fade + dt * 0.7);
    s.open = 0; s.house = 0.62; s.beat = 0; s.gaze = [0, 1.4, 0];
    this.body.update(0, dt);
    s.star.egg = M.chain(M.t(0, 1.0, 0), M.ry(this.aim.sx * 0.30 + Math.sin(t * 0.5) * 0.05), M.rx(this.aim.sy * 0.12), M.rz(Math.sin(t * 0.8) * 0.045));
    s.star.bare = true; this.body.z = 0;
    const wide = Math.min(1, canvas.width / canvas.height / 0.75);
    const cam = { eye: [this.aim.sx * 0.05, 1.02 - this.aim.sy * 0.02, 0.95 / wide], at: [0, 0.99, 0], fov: 27, focus: 0.84 / wide, aperture: 1.0 };
    this.draw(cam);
  }

  run(dt) {
    const s = this.scene, small = this.look === 12;
    let b = this.beatAt(this.now);
    if (b >= LOOK_BEATS && !this.accident) { if (this.look === 12) { this.invite(); return; } b -= LOOK_BEATS; this.cue(this.look + 1, b); }
    if (this.accident) b = this.beat;
    const prev = this.beat, step = clamp(b - prev, 0, 0.6); b = prev + step; // never let the body jump
    if (this.beatAt(this.now) - b > 1) this.origin = this.now - b * BEAT;

    s.open = b < 40 ? 0.10 * smooth(0.6, 1.8, b) + 0.90 * smooth(2, 5, b) : 1 - smooth(61.4, 63.6, b);
    s.house = 0.06 + 0.94 * (b < 40 ? smooth(2.5, 7, b) : 1 - smooth(61.2, 63.2, b));
    this.fade = 1; s.beat = Math.pow(1 - fract(b), 3) * (b > CUE.enter ? 1 : 0);
    const posing = smooth(CUE.front, CUE.front + 1.5, b) * (1 - smooth(CUE.turn - 1.5, CUE.turn, b)) * (small ? 0 : 1);

    // wind: her own, the machine at the end of the runway, and your hand
    const w = this.L.wind || [0, 0, 0], t = s.time;
    this.wind = V.add(V.add(V.mul(w, 1 - posing * 0.4), V.mul([Math.sin(t * 0.8) * 1.0, 0.55 + 0.35 * Math.sin(t * 1.3), -3.0], posing * (this.L.fan ?? 1))), this.gust);

    if (this.warm > 0) { this.scene.star.visible = true; for (let i = 0; i < 12 && this.warm > 0; i++, this.warm--) this.simulate(1 / 60, this.beat, this.beat); }
    const slow = 1 - 0.62 * posing;
    this.pullOn(dt);
    this.simulate(dt * slow, prev, b); this.beat = b;
    this.cloth.finish();

    if (!small && !this.kept && b > 40.5 && !this.accident) { this.kept = true; if (this.keeps) s.keep(this.look, this.body, this.cloth); }
    if (Math.floor(b) !== Math.floor(prev)) this.onBeat(Math.floor(b));
    this.press(dt, b, posing);
    if (small) this.designer(b); else if (!this.accident) s.star.egg = this.body.egg(); else this.fallen(dt);
    s.gaze = this.accident?.at ? [this.accident.at[0], 0.1, this.accident.at[2]] : [0, small ? 0.2 : 1.3, this.body.z];
    this.draw(this.cam = this.camera(b));
  }

  simulate(dt, b0, b1) {
    if (!this.cloth.patches.length) { this.body.update(b1, dt); return; }
    const n = clamp(Math.round(dt * 660), 6, 24), h = dt / n, lean = this.tug ? this.tug.lean : [0, 0];
    this.cloth.begin();
    for (let i = 1; i <= n; i++) { this.body.update(mix(b0, b1, i / n), h, lean); this.cloth.step(this.body, h, this.wind); }
  }

  draw(cam) {
    const s = this.scene;
    s.shadows(this.body, this.cloth);
    s.view(this.targets, null, cam, this.body, this.cloth, { aspect: canvas.width / canvas.height, fade: this.fade, blow: this.blow, taps: this.scale < 0.6 ? 22 : 32 });
  }

  // --- the house ---
  onBeat(b) {
    const small = this.look === 12, walking = (b > CUE.enter && b <= CUE.front) || (b > CUE.turn && b < CUE.dark);
    if (walking && !this.accident) { const near = clamp(1 - Math.abs(this.body.z + 1) / 20); if (small) this.sound.popBubble(undefined, 0.10); else this.sound.heel(0.05 + 0.20 * near, b % 2 ? 0.15 : -0.15, this.L.shoe.kind === 'clog'); }
    if (b === CUE.leave) { this.sound.applause(4.5, 0.8); this.scene.clap = 1; }
    if (small && b === 8) this.sound.applause(9, 1);
    if (small && b < 44) this.scene.clap = 1;
    if (small && b === 36) this.sound.applause(5, 1);
  }

  /** The press: strobes from the seats, thickest when she stops at the end. */
  press(dt, b, posing) {
    const calm = CALM ? 0 : 1, small = this.look === 12;
    let rate = 0.35 + 9 * posing + (b > CUE.leave ? 1.5 : 0) + (small && b > 6 && b < 44 ? 6 : 0) + (this.accident?.broken && this.accident.t > 0.9 ? 12 * Math.exp(-(this.accident.t - 0.9) * 0.5) : 0);
    if (b < 6 || b > 61) rate = 0;
    if (Math.random() < rate * dt * calm) {
      const near = this.scene.eggs.filter(e => Math.abs(e.at[2] - this.body.z) < 9), e = near[Math.random() * near.length | 0];
      if (e) { this.scene.pops.push({ at: [e.at[0], e.at[1] + 0.24, e.at[2]], power: 0.5 + Math.random() * 0.5 }); this.sound.pressShot(clamp(e.at[0] / 5, -1, 1)); }
    }
  }

  // --- photographs ---
  /** The viewfinder as a sub-rectangle of the screen, 0..1, y up. */
  finder() {
    const W = innerWidth, H = innerHeight, h = Math.min(this.aim.size * H, H - 24, (W - 24) / FRAME), w = h * FRAME;
    const x = clamp(this.aim.x * W, w / 2 + 12, W - w / 2 - 12), y = clamp(this.aim.y * H, h / 2 + 12, H - h / 2 - 12);
    return { x: x - w / 2, y: y - h / 2, w, h, rect: [(x - w / 2) / W, 1 - (y + h / 2) / H, (x + w / 2) / W, 1 - (y - h / 2) / H] };
  }

  shoot() {
    if (this.phase !== 'show' || !this.cam || this.film || performance.now() - (this.shotTime || 0) < 700) return;
    this.shotTime = performance.now();
    const s = this.scene, cam = this.cam, f = this.finder(), W = COVER_W, H = COVER_H, aspect = canvas.width / canvas.height;
    const T = this.photo ||= Object.assign(s.post.targets(W, H, 4), { out: target([texture(W, H, 'rgba8')]) });
    const r = V.norm(V.cross(V.sub(cam.at, cam.eye), [0, 1, 0]));
    s.flash = { at: V.add(cam.eye, V.add(V.mul(r, -0.32), [0, 0.38, 0])), power: 4.6 };
    s.shadows(this.body, this.cloth);
    const house = s.house; s.house *= 0.7;
    s.view(T, T.out, cam, this.body, this.cloth, { aspect, rect: f.rect, taps: 48, grain: 0.03 });
    s.house = house;
    // both images leave the GPU through pixel buffers, so the strut does not miss a step
    const pack = () => {
      const p = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, p); gl.bufferData(gl.PIXEL_PACK_BUFFER, W * H * 4, gl.STREAM_READ);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); return p;
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.out.fb); const photo = pack();
    s.matte(T, cam, this.body, this.cloth, aspect, f.rect);
    gl.disable(gl.DEPTH_TEST); bind(T.out); use(this.copy); set({ uTex: T.color.colors[0] }); fullscreen(); const matte = pack();
    this.film = { photo, matte, look: this.L, fallen: !!this.accident, done: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) }; gl.flush();
    this.blow = CALM ? 0.12 : 0.55; this.sound.shutter();
  }

  /** Once the GPU has finished with the negative, print it. */
  develop() {
    const f = this.film;
    if (!f || gl.getSyncParameter(f.done, gl.SYNC_STATUS) !== gl.SIGNALED) return;
    this.film = null; gl.deleteSync(f.done);
    const W = COVER_W, H = COVER_H, [photo, matte] = [f.photo, f.matte].map(p => {
      const row = W * 4, px = new Uint8ClampedArray(row * H), up = new Uint8ClampedArray(row * H), cv = document.createElement('canvas');
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, p); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(p);
      for (let y = 0; y < H; y++) up.set(px.subarray(y * row, (y + 1) * row), (H - 1 - y) * row);
      cv.width = W; cv.height = H; cv.getContext('2d').putImageData(new ImageData(up, W, H), 0, 0); return cv;
    });
    ui.cover(this.covers.make(photo, matte, f.look, f.fallen), f.look);
  }

  // --- pulling, plucking, popping ---
  ray(x, y) {
    const c = this.cam, a = canvas.width / canvas.height, h = Math.tan(c.fov * Math.PI / 360), f = V.norm(V.sub(c.at, c.eye));
    const up = M.dir(M.axis(f, -(c.roll || 0)), [0, 1, 0]), r = V.norm(V.cross(f, up)), u = V.cross(r, f);
    return [c.eye, V.norm(V.add(f, V.add(V.mul(r, (x * 2 - 1) * h * a), V.mul(u, (1 - y * 2) * h))))];
  }

  grab(x, y) {
    if (this.phase !== 'show' || !this.cam || this.accident || this.look === 12) return;
    const [o, d] = this.ray(x, y), hit = this.cloth.pick(o, d);
    if (!hit) return;
    this.held = { shot: this.shot, from: this.beat - this.since };
    this.tug = { ...hit, z: this.body.z, lean: [0, 0], pull: 0 };
    this.cloth.grab = { patch: hit.patch, i: hit.i, j: hit.j, r: 5, to: hit.at };
  }

  pullOn(dt) {
    const g = this.tug;
    if (!g) { this.strain = Math.max(0, this.strain - dt); return; }
    const home = V.add(g.at, [0, 0, this.body.z - g.z]), [o, d] = this.ray(this.aim.x, this.aim.y), f = V.norm(V.sub(this.cam.at, this.cam.eye));
    const k = V.dot(V.sub(home, o), f) / V.dot(d, f); let to = V.add(o, V.mul(d, k)), off = V.sub(to, home), l = V.len(off);
    if (l > 1.25) { off = V.mul(off, 1.25 / l); to = V.add(home, off); l = 1.25; }
    to[1] = Math.max(to[1], 0.03);
    this.cloth.grab.to = V.mix(this.cloth.grab.to, to, Math.min(1, dt * 14));
    g.lean = V.mix([...g.lean, 0], [off[0], off[2], 0], Math.min(1, dt * 6)).slice(0, 2); g.pull = l; g.off = off;
    this.strain = l > 0.62 ? this.strain + dt * (l / 0.8) : Math.max(0, this.strain - dt * 2);
    if (this.strain > 1.15 && this.beat > 7 && this.beat < 60) this.keel(off);
  }
  letGo() { this.tug = null; this.held = null; this.cloth.grab = null; }

  /** Too much. Over she goes. */
  keel(off) {
    let d = [off[0], 0, off[2]]; if (Math.abs(d[0]) < 0.3) d[0] = Math.sign(d[0] || 1) * 0.6; d = V.norm(d);
    this.letGo(); this.accident = { t: 0, dir: d, side: d[0] > 0 ? 1 : -1, broken: false };
    this.body.fall = { t: 0, axis: [d[2], 0, -d[0]] };
    this.sound.halt(); this.sound.gasp(); this.sound.crowd(0); this.scene.gasp = 0;
    ui.hush();
  }

  fallen(dt) {
    const a = this.accident, s = this.scene, size = this.L.egg.size; a.t += dt;
    this.cloth.pinScale = Math.max(0, 1 - a.t * 1.5);
    const head = this.body.egg();
    if (!a.loose) {
      const p = [head[12], head[13], head[14]]; a.v = a.p ? V.mul(V.sub(p, a.p), 1 / dt) : [0, 0, 0]; a.p = p; s.star.egg = head;
      if (a.t > 0.30) { a.loose = true; a.m = head; a.spin = 0; a.v = V.add(V.mul(a.v, 0.55), [a.dir[0] * 0.5, 0.6, a.dir[2] * 0.5 + 0.5]); }
    } else if (!a.broken) {
      a.v[1] -= 9.81 * dt; a.p = V.add(a.p, V.mul(a.v, dt)); a.spin += dt * 5;
      const R = M.mul(M.axis([a.dir[2], 0, -a.dir[0]], a.spin), a.m); R[12] = a.p[0]; R[13] = a.p[1]; R[14] = a.p[2]; s.star.egg = R;
      if (a.p[1] < size * 1.05) {
        a.broken = true; a.at = [clamp(a.p[0], -1.4, 1.4), 0, a.p[2]]; a.hit = a.t;
        this.sound.crack(); this.sound.thud(); s.gasp = 0;
      }
    } else {
      const k = a.t - a.hit, p = a.at, r = size, g = smooth(0, 0.7, k), rock = Math.exp(-k * 2.2) * Math.sin(k * 11) * 0.22;
      s.star.halves = [
        [M.chain(M.t(p[0] - 0.13 - 0.05 * g, r * 0.60, p[2] - 0.05), M.ry(0.6), M.rz(1.95 + rock)), 1],
        [M.chain(M.t(p[0] + 0.16 + 0.05 * g, r * 0.95, p[2] - 0.09), M.ry(-0.5), M.rz(0.30 - rock)), -1],
      ];
      const spread = 0.35 + 0.65 * g, wob = 1 + Math.exp(-k * 3) * Math.sin(k * 16) * 0.16;
      s.star.extra = [
        [this.puddle, M.chain(M.t(p[0], 0.0015, p[2] + 0.04), M.s(0.21 * spread, 1.15 - 0.25 * g, 0.17 * spread)), WHITE, 2, false],
        [s.egg, M.chain(M.t(p[0] + 0.015, 0.016 * wob, p[2] + 0.06), M.s(0.05 / Math.sqrt(wob), 0.0185 * wob, 0.05 / Math.sqrt(wob))), YOLK, 3, true],
      ];
    }
    if (a.t > 6.4) { const n = this.look + 1; this.cue(n > 12 ? 0 : n); this.sound.applause(3, 0.7); }
  }

  puddleMesh() {
    const P = [], N = [], I = [], A = 96, R = 20, r = seeded(8), ph = [r() * 6, r() * 6, r() * 6];
    const edge = a => 1 + 0.12 * Math.sin(a * 3 + ph[0]) + 0.07 * Math.sin(a * 5 + ph[1]) + 0.05 * Math.sin(a * 9 + ph[2]);
    const at = (i, j) => { const a = i / A * TAU, k = j / R, q = k * edge(a); return [Math.cos(a) * q, 0.022 * Math.pow(Math.max(0, 1 - Math.pow(k, 3)), 0.6) * (0.75 + 0.25 * Math.sin(a * 2 + k * 5)), Math.sin(a) * q]; };
    for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
      const p = at(i, j), u = V.sub(at(i + 1, j), at(i - 1, j)), v = V.sub(at(i, Math.min(j + 1, R)), at(i, Math.max(j - 1, 0)));
      const n = j ? V.norm(V.cross([u[0] * 0.2, u[1], u[2] * 0.2], [v[0] * 0.2, v[1], v[2] * 0.2])) : [0, 1, 0]; P.push(...p); N.push(...(n[1] < 0 ? V.mul(n, -1) : n));
      if (j < R && i < A) { const k = j * (A + 1) + i; I.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); }
    }
    return mesh([[0, 3, P], [1, 3, N]], I);
  }

  /** A very small egg on a very long runway. */
  designer(b) {
    const s = this.scene, r = DESIGNER.egg.size, h = r * 1.32, p = clamp((b - 4) / 32), z = START_Z + 0.6 + (18.2) * mix(p, smooth(0, 1, p), 0.3);
    const go = smooth(3.5, 5, b) * (1 - smooth(35, 36.5, b)), waddle = Math.sin(Math.PI * b) * 0.30 * go, hop = Math.abs(Math.sin(Math.PI * b)) * 0.028 * go;
    const bow = Math.sin(Math.PI * smooth(37, 40, b)) * 0.95 + Math.sin(Math.PI * smooth(40.5, 43, b)) * 0.6;
    const wob = smooth(44, 47.5, b) * (1 - smooth(47.5, 47.6, b)) * Math.sin(b * 5.2) * 0.34;
    const f = b - 47.55, tip = f > 0 ? Math.min(1.52, 4.2 * f * f) - (f > 0.6 ? Math.exp(-(f - 0.6) * 1.5) * Math.sin((f - 0.6) * 5.5) * 0.20 : 0) : 0;
    if (tip > 1.45 && !this.tipped) { this.tipped = true; this.sound.tock(); this.sound.gasp(); s.gasp = 0; this.sound.halt(); }
    if (b < 47) this.tipped = false;
    const roll = waddle + wob + tip, y = Math.hypot(Math.cos(roll) * h, Math.sin(roll) * r) + hop - 0.004;
    this.body.z = z; this.body.cue = { yaw: 0 };
    s.star.egg = M.chain(M.t(-Math.sin(tip) * 0.05, y, z), M.ry(waddle * 0.5), M.rx(bow), M.rz(roll)); s.star.bare = true;
  }

  // --- keeping up ---
  resize() {
    const d = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const want = Math.sqrt(1.05e6 / (w * h)); this.ceiling = Math.min(1, want * 1.35); this.scale = clamp(this.scale === 1 ? want : this.scale, 0.4, this.ceiling);
    this.alloc();
  }
  alloc() {
    const w = canvas.width * this.scale, h = canvas.height * this.scale;
    if (this.targets && Math.abs(this.targets.w - w) < 3 && Math.abs(this.targets.h - h) < 3) return;
    this.scene.post.free(this.targets); this.targets = this.scene.post.targets(w, h, 4);
  }
  /** Trade resolution for frame rate, and only on a cut, where nobody can see it happen. */
  adapt(dt) {
    this.pace.push(dt); if (this.pace.length > 90) this.pace.shift();
    if (!this.newShot) return;
    this.newShot = false; if (this.pace.length < 60) return;
    const mid = [...this.pace].sort((a, b) => a - b)[this.pace.length >> 1]; this.pace.length = 0;
    if (mid > 0.0205 && this.scale > 0.42) { this.scale = Math.max(0.4, this.scale * (mid > 0.03 ? 0.78 : 0.88)); this.ceiling = this.scale * 1.05; this.alloc(); }
    else if (mid < 0.0125 && this.scale < this.ceiling) { this.scale = Math.min(this.ceiling, this.scale * 1.1); this.alloc(); }
  }
}
