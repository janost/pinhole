// The show. A state machine walks through one regime: a silent house, an ovation, somebody stops, and what follows.
'use strict';

const Show = {
  sub: 12, phase: 'boot', t: 0, time: 0, regime: 0, mx: 0, my: 0, sx: 0, sy: 0, lastClap: -99, claps: 0, down: false, nextAuto: 0, clapA: 9, handUp: 0, shake: 0, thump: 0, spotAim: [0, 3, -2.6], spotR: .05,
  cam: { pos: [0, 3, 19], yaw: 0, pitch: 0, roll: 0, fov: 1.0, near: .06, far: 90 }, hole: 0, breachT: -1, fat: 0, sag: 0, light: 1, bulbs: 1, sign: 0, confT: -1, medalN: 0, snd: {}, captions: {}, look: 1,

  calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
  start() {
    const c = document.getElementById('stage'); Render.init(c); House.build(); Crowd.buildMesh(); Crowd.programs(); FoilDraw.init(); Hands.build(); FX.build(); Title.build();
    this.newRegime(0); City.build(this.L); this.enter('title');
  },
  newRegime(i) {
    this.regime = i; const g = REGIMES[i % REGIMES.length]; if (this.L) { GLX.gl.deleteTexture(this.L.texId); this.L.foil.buf.forEach(b => GLX.gl.deleteBuffer(b)); }
    this.L = new Leader(g); this.L.tex(); this.L.collapse(); this.L.foil.upload(); this.L.scale = 3.4; this.L.originZ = -2.6;
    if (!this.coin) { const f = this.coin = new Foil([{ ...cutPattern({ sdf: (x, y) => { const a = Math.atan2(x, y), r = Math.hypot(x, y); return r - .40 - .07 * Math.cos(a * 5); }, box: [-.55, -.55, .55, .55], h: .075 }), flange: .03 }]); f.gravity = 0; f.drag = 4; f.pressure = 60 / (.866 * .075 * .075); for (let k = 0; k < 80; k++) f.step(1 / 60, 6); f.skin(); f.upload(); }
    this.L.medals = []; for (let k = 0; k < 14; k++) { const row = Math.floor(k / 4), x = .052 + (k % 4) * .037 - row * .003, y = .575 - row * .046; const s = k >= 12 ? -1 : 1; const X = s < 0 ? -.075 - (k - 12) * .04 : x, Y = s < 0 ? .56 : y; this.L.medals.push({ a: this.L.foil.near(X, Y), b: this.L.foil.near(X + .02, Y), c: this.L.foil.near(X, Y + .02), s: 0, col: k % 3 }); }
    Crowd.seat([.9, 19.2], 11 + i * 7); this.seat = Crowd.yourSeat; this.eye = [this.seat[0], this.seat[1] + 1.42, this.seat[2]];
    for (let k = 0; k < Crowd.n; k++) { Crowd.stand[k] = Crowd.standT[k] = 0; }
    Object.assign(this, { claps: 0, lastClap: -99, hole: 0, breachT: -1, fat: 0, sag: 0, confT: -1, medalN: 0, spotAim: [0, 6.7, 7], spotR: .285, chandL: .3, handUp: 0, shake: 0, light: 1, bulbs: 1, sign: 0, stare: 0, captions: {}, musicOn: 0, chandHang: [0, 0], chandV: [0, 0], envAll: 3, dissent: false, look: 1 });
    House.chandOn = true; const c = this.cam; c.pos = this.eye.slice(); c.yaw = -.045; c.pitch = .12; c.roll = 0; c.fov = 1.02; Render.fade = 0; Render.white = 0; Render.zoomBlur = 0;
    Crowd.showHeir(false); F.set('uMisc', 0, 0, 1, 0);
  },
  enter(p) { this.phase = p; this.t = 0; this.captions = {}; },
  say(key, at, text, dur = 4) { if (this.t >= at && !this.captions[key]) { this.captions[key] = 1; this.caption(text, dur); } },
  caption(text, dur = 4) { const e = document.getElementById('cc'); e.textContent = text; e.classList.toggle('on', !!text); this.ccEnd = this.time + dur; },

  // Input: one press is one clap; holding claps for you.
  press() { Sound.start(); this.down = true; this.nextAuto = this.time + .46; this.clap(); },
  release() { this.down = false; },
  clap() {
    const p = this.phase; if (p === 'boot') return; if (p === 'reign') { this.wave = 1; this.roar = 1; return; } if (!['title', 'spark', 'ovation', 'stare', 'hush'].includes(p)) return;
    if (p === 'title') { if (this.time < 1.2) return; Title.release(); this.enter('spark'); this.caption(''); }
    this.lastClap = this.time; this.claps++; this.clapA = 0; const alone = Crowd.level < .1; Sound.ev({ k: 'clap', pan: 0, g: alone ? 1.0 : .75, tone: .42 + Math.random() * .2, wet: alone ? 1.6 : .7, at: .03 });
    if (this.phase === 'spark') { // people glance round at the noise
      const r = 1.6 + this.claps * 1.5; for (let i = 0; i < Crowd.n; i++) if (Crowd.P[i].far < r && Crowd.ampT[i] === 0) { Crowd.lookT[i] = 1; Crowd.delay[i] = 0; } this.glance = this.time + 1.3;
      const rec = Math.max(0, this.claps - 1) * 1.25; for (let i = 0; i < Crowd.n; i++) if (Crowd.P[i].far < rec) this.join(i, Math.random() * .5);
    }
  },
  join(i, d) { if (Crowd.ampT[i] < .5) { Crowd.ampT[i] = 1; Crowd.standT[i] = 1; Crowd.delay[i] = d; } },
  quit(i, d) { if (Crowd.ampT[i] > .5) { Crowd.ampT[i] = 0; Crowd.delay[i] = d; } },
  aim(target, k, dt) { const c = this.cam, d = V.sub(target, c.pos), y = Math.atan2(d[0], -d[2]), p = Math.atan2(d[1], Math.hypot(d[0], d[2])), a = 1 - Math.exp(-k * dt); let dy = y - c.yaw; dy -= Math.round(dy / TAU) * TAU; c.yaw += dy * a; c.pitch += (p - c.pitch) * a; },
  ease(o, k, v, r, dt) { o[k] += (v - o[k]) * (1 - Math.exp(-r * dt)); },

  update(dt) {
    this.time += dt; this.t += dt; const t = this.t, L = this.L, c = this.cam, C = Crowd, S = this.snd, clapping = this.time - this.lastClap < (this.down ? 9 : 1.5), P = this.phase;
    if (this.down && this.time > this.nextAuto && ['title', 'spark', 'ovation', 'stare', 'hush'].includes(P)) { const beat = C.r > .5 && C.level > .3; if (!beat || Math.cos(C.psi) > .55) { this.clap(); this.nextAuto = this.time + (beat ? .33 : .30 + Math.random() * .06); } }
    if (this.ccEnd && this.time > this.ccEnd) { this.ccEnd = 0; document.getElementById('cc').classList.remove('on'); }
    this.sx += (this.mx - this.sx) * (1 - Math.exp(-dt * 5)); this.sy += (this.my - this.sy) * (1 - Math.exp(-dt * 5)); this.clapA += dt; this.stare = this.stare || 0;
    Object.assign(S, { level: 0, freq: 3.3, spread: .36, sync: 0, hiss: 0, crinkle: 0, rumble: 0, wood: 0, buzz: 0, wind: 0, music: 0, bend: 1, debris: 0, fizz: 0, muffle: 0 });
    let freq = 3.4, spread = .34, K = 0, euph = 1, handT = 0, shakeT = 0, focus = 18, dofk = 1; if (this.glance && P === 'spark') focus = 4;
    const eyeStand = [this.seat[0], this.seat[1] + 1.88, this.seat[2]], headW = L.headAt ? [L.headAt[0] * L.scale, 1.1 + L.headAt[1] * L.scale, L.originZ + L.headAt[2] * L.scale] : [0, 2, -2.6]; if (L.mode === 'stand') L.originZ = mix(-2.6, .9, smooth(7.6, 12, L.scale));
    if (this.fadeIn !== false) Render.fade = Math.min(1, Render.fade + dt * .55);

    if (P === 'title') {
      this.say('a', 2.2, 'Click to clap.', 1e9); Title.update(dt); S.crinkle = .5 * (Title.sound || 0);
      this.ease(c, 'pitch', .135, 1, dt); this.ease(this, 'sign', 0, 3, dt); this.bulbs = .5; this.light = .55; this.spotAt([0, 6.7, 7], .285, 1.5, dt, .30);
    }
    if (P === 'spark') {
      Title.update(dt); S.crinkle = Title.on ? .8 * Math.max(0, 1 - Math.abs(t - 1.2) / 2) : 0; if (Title.on && t < 2.2 && Math.random() < dt * 9) Sound.ev({ k: 'fizz', pan: Math.random() * 2 - 1, g: .35 });
      this.say('one', .5, '[one person clapping]', 3); this.say('b', 3.4, 'You may stop whenever you like.', 5);
      if (this.glance && this.time > this.glance) { this.glance = 0; for (let i = 0; i < C.n; i++) C.lookT[i] = 0; }
      // Nobody wants to be last to join, so it starts with or without you.
      const auto = t > 4.2 ? (t - 4.2) : 0, r = Math.max(0, this.claps - 1) * 1.1 + auto * auto * 1.1; if (r > .8) for (let i = 0; i < C.n; i++) if (C.P[i].far < r) this.join(i, Math.random() * .7);
      this.spotAt([0, 1.5, -2.6], .055, 2.2, dt); this.ease(this, 'light', .85, 1, dt); this.ease(this, 'bulbs', .8, 1, dt); this.ease(this, 'chandL', .62, 1, dt); this.sign = t > 3 ? (Math.sin(t * 40) > -.3 || t > 3.6 ? 1 : .1) : 0; if (t > 3 && !this.captions.buz) { this.captions.buz = 1; Sound.ev({ k: 'tone', w: 'pop', f: 1, g: .5, d: .05 }); }
      this.ease(c, 'pitch', .10, 1.2, dt); const st = smooth(5, 8, t); c.pos = V.mix(this.eye, eyeStand, st); if (C.level > .62) { this.enter('ovation'); C.lookT.fill(0); } this.oT = 0;
    }
    if (P === 'ovation' || P === 'stare') {
      this.oT += dt; const o = this.oT, sync = smooth(15, 21, o); if (P === 'ovation') for (let k = 0; k < 40; k++) this.join(Math.floor(Math.random() * C.n), Math.random() * .3);
      c.pos = V.mix(c.pos, eyeStand, 1 - Math.exp(-dt * 2)); freq = mix(3.6, 2.02, sync); spread = mix(.32, .035, sync); K = sync * 9; S.sync = sync; this.musicOn = smooth(19, 22, o); S.music = this.musicOn * .8; this.sign = 1;
      this.ease(this, 'bulbs', 1, 1, dt); this.ease(this, 'light', 1, 1, dt); this.ease(this, 'chandL', .74, 1, dt); const zeal = clapping ? 1 : .8; L.mode = 'stand'; L.p = Math.max(L.p, Math.min(1, smooth(.5, 9, o) * (.8 + .2 * C.level)));
      const grow = smooth(0, 9, o) * 2.4 + smooth(6, 38, o) * 6.8 + smooth(36, 90, o) * 1.4; L.scale += (3.4 + grow * (.9 + .1 * zeal) - L.scale) * (1 - Math.exp(-dt * .8)); L.fat += (smooth(10, 46, o) * 1.05 - L.fat) * (1 - Math.exp(-dt * .7));
      if (o > 16) this.confT = this.confT < 0 ? 0 : this.confT + dt; this.medalN = Math.floor(smooth(8, 50, o) * 14.2); shakeT = smooth(16, 46, o); S.rumble = shakeT * 1.0; S.debris = shakeT * .25; S.hiss = .35 * smooth(0, 3, o) * (1 - smooth(6, 12, o)) + .06; S.crinkle = .7 * smooth(0, 3, o) * (1 - smooth(8, 14, o)) + .10 + .15 * shakeT;
      this.poseLeader(P === 'stare', o);
      if (P === 'ovation') {
        if (o > 2 && o < 3) this.sayO('c1', '[applause]'); if (o > 14.5) this.sayO('c2', '[applause continues]'); if (o > 23) this.sayO('c3', '[applause, 2.3 on the Richter scale]', 5); if (o > 34) this.sayO('c4', '[applause, 3.8 on the Richter scale]', 5); if (o > 44) this.sayO('c5', 'You may stop whenever you like.', 6); if (o > 58) this.sayO('c6', '[applause, minute eleven]', 6); if (o > 76) this.sayO('c7', '[applause. Your hands hurt.]', 7); if (o > 105) this.sayO('c8', 'You may stop whenever you like.', 12);
        this.aim([0, mix(4, 1.1 + L.scale * .56, .75), -2.6], 1.1, dt); this.spotAt([0, 1.1 + L.scale * .53, L.originZ], .032 + L.scale * .0142, 2, dt); this.ease(this, 'tense', 0, 2, dt); this.still = clapping || o < 17 ? 0 : (this.still || 0) + dt; focus = V.dist(c.pos, [0, 4, 0]);
        if (this.still > 1.2) { this.enter('stare'); this.radius = 0; }
      } else { // everyone nearby has noticed that your hands are still
        const s = t; this.radius = 1 + s * 1.7 + s * s * .55; for (let i = 0; i < C.n; i++) { const p = C.P[i]; if (C.lookT[i] < .5 && p.far * (.75 + .5 * p.s) < this.radius) { C.lookT[i] = 1; if (p.far < 16) Sound.ev({ k: 'wood', pan: clamp((p.x - this.seat[0]) / 6, -1, 1), g: .5 / (1 + p.far * .25) }); } }
        S.wood = smooth(1.5, 4, s) * (1 - smooth(6, 9, s)) * .5; this.ease(this, 'tense', smooth(0, 6, s), 3, dt); this.say('s1', .7, '[someone has stopped clapping]', 4); this.say('s2', 5.4, '[applause, looking at you]', 4);
        this.spotAt(V.mix([0, 1.1 + L.scale * .5, L.originZ], [this.seat[0], this.seat[1] + 1.2, this.seat[2] - .4], smooth(2.4, 5.2, s)), mix(.032 + L.scale * .0142, .10, smooth(2.4, 5, s)), 3, dt); focus = mix(14, 2.6, smooth(.6, 3, s)); this.ease(c, 'fov', .90, .6, dt); S.music = mix(.8, .5, smooth(2, 5, s)); this.aim([.2, mix(1.1 + L.scale * .5, 3.7, smooth(.6, 4, s)), -1], .9, dt);
        if (clapping && t > .3) { this.enter('ovation'); this.still = 0; this.captions = {}; this.caption('[applause resumes]', 3); for (let i = 0; i < C.n; i++) { C.lookT[i] = 0; } }
        else if (s > 10.5) { this.enter('hush'); this.hR = 0; this.hOrigin = this.seat; }
      }
      if (P === 'ovation') this.ease(c, 'fov', 1.02, .8, dt);
    }
    if (P === 'hush') {
      const s = t, w = Math.max(0, s - .4), rad = .9 + w * .75 + w * w * .34; freq = 2.02; spread = .04; K = 9; S.sync = 1; let left = 0, last = -1;
      for (let i = 0; i < C.n; i++) { const p = C.P[i]; if (C.ampT[i] > .5) { if (p.far * (.7 + .6 * p.r) < rad && i !== this.lastOne) { this.quit(i, Math.random() * .4); C.lookT[i] = 1; } else { left++; } } if (C.ampT[i] < .5 && C.amp[i] < .3 && Math.random() < dt * .7) C.lookT[i] = 0; }
      if (this.lastOne === undefined || this.lastOne < 0) { let b = -1, bd = 1e9; for (let i = 0; i < C.n; i++) { const p = C.P[i], d = Math.abs(p.x + 9.8) * 3 + Math.abs(p.z - 7.5) + (p.tier === 2 ? 0 : 50); if (d < bd) { bd = d; b = i; } } this.lastOne = b; }
      const dying = smooth(1, 9.5, s); this.say('h1', 1.0, '[someone else has stopped clapping]', 3.6); this.say('h2', 7.0, '[one person clapping]', 3.4); if (s > 11.2) this.quit(this.lastOne, 0); this.say('h3', 12.2, '[silence]', 3);
      this.ease(this, 'tense', .55 * (1 - dying), 1, dt); this.unease = dying; S.music = .75 * (1 - smooth(6.5, 9, s)); S.bend = 1 - .55 * smooth(2, 9, s); if (s > 4) freq = mix(2.02, 1.15, smooth(4, 10.5, s)); shakeT = .5 * (1 - smooth(1, 6, s)); S.rumble = shakeT;
      L.p = mix(1, .46, smooth(2.5, 11.5, s)); L.slack = smooth(3, 11, s); L.scale += (Math.min(L.scale, 9) - L.scale) * dt * .1; S.crinkle = .15 + .5 * dying * (1 - smooth(11, 12, s)); S.hiss = .22 * dying; this.sag = dying; this.poseLeader(false, this.oT, dying);
      this.sign = s < 10 ? (Math.sin(s * (8 + s * 5)) > -.4 ? 1 : .06) : (s < 11.4 ? (Math.random() < .3 ? .7 : .05) : 0); if (s > 11.4 && !this.captions.sp) { this.captions.sp = 1; Sound.ev({ k: 'tone', w: 'pop', g: .7, d: .05 }); }
      const lastP = C.P[this.lastOne]; this.spotAt(s < 7 ? [0, 1.1 + L.scale * .4, L.originZ] : s < 11.6 ? [lastP.x, lastP.y + 1.2, lastP.z] : [0, 1.1 + L.scale * .3, L.originZ], s >= 7 && s < 11.6 ? .035 : .022 + L.scale * .012, 2.2, dt);
      this.aim(s > 7.4 && s < 11.6 ? [lastP.x * .55, lastP.y, lastP.z - 2] : [0, 1.1 + L.scale * mix(.52, .34, dying), -2.6], 1.0, dt); focus = mix(4, 17, smooth(0, 4, s)); this.ease(c, 'fov', .98, .5, dt); this.confT += dt;
      if (s > 13.2 && !this.captions.sq) { this.captions.sq = 1; Sound.ev({ k: 'tone', w: 'squeak', f: 420, d: .55, g: .5 }); L.pulse = 2.5; } if (s > 14.5) { this.enter('flight'); this.flyFrom = L.scale; this.lastOne = -1; for (let i = 0; i < C.n; i++) C.lookT[i] = 0; }
    }
    if (P === 'flight') this.flight(dt, t, S, C, L, c);
    if (P === 'dawn') {
      const s = t; this.aim(s < 3.2 ? [this.seat[0] - .3, 12, 14.2] : [this.seat[0] - .5, 3.6, 8], s < 3.2 ? 1.6 : .75, dt); focus = mix(12, 5, smooth(3, 6, s)); dofk = 1; S.debris = .5 * (1 - smooth(0, 5, s)); this.unease = 1 - smooth(6, 9, s); this.sag = 0; this.spotAt([0, 2, -2.6], .02, 2, dt); this.light = mix(this.light, .0, dt); S.wind = .05 * smooth(1, 4, s);
      if (s > 2.4 && !this.captions.b1) { this.captions.b1 = 1; for (let k = 0; k < 7; k++) Sound.ev({ k: 'tone', w: 'bird', f: 3300 + Math.random() * 1400, d: .10 + .08 * Math.random(), at: k * .17 + (k > 3 ? .8 : 0), g: .10, pan: .3 }); } if (s > 5 && !this.captions.co) { this.captions.co = 1; Sound.ev({ k: 'tone', w: 'cough', d: .42, g: .5, pan: -.6 }); }
      this.say('d1', 1.2, '[birdsong]', 3); this.lookPt = s < 4.6 ? [0, 15.5, 12.5] : null; if (s > 5.4) { const r = (s - 5.4) * (s - 5.4) * 1.6; for (let i = 0; i < C.n; i++) if (C.lookT[i] < .5 && C.P[i].far * (.7 + .6 * C.P[i].s) < r) { C.lookT[i] = 1; if (C.P[i].far < 9) Sound.ev({ k: 'wood', pan: clamp((C.P[i].x - this.seat[0]) / 5, -1, 1), g: .35 }); } }
      if (s > 9.2) { this.enter('yours'); let b = 0; for (let i = 0; i < C.n; i++) { const p = C.P[i], d = Math.hypot(p.x - this.seat[0] + .7, p.z - this.seat[2] + 1.6); if (d < Math.hypot(C.P[b].x - this.seat[0] + .7, C.P[b].z - this.seat[2] + 1.6)) b = i; } this.first = b; this.oT = 0; }
    }
    if (P === 'yours') { // they need somebody to clap for
      const s = t; this.unease = 0; for (let i = 0; i < C.n; i++) C.lookT[i] = 1; if (s > .3) this.join(this.first, 0); const r = Math.max(0, s - 2.6); if (r > 0) for (let i = 0; i < C.n; i++) if (C.P[i].far < .8 + r * r * 2.2) this.join(i, Math.random() * .6);
      this.say('y1', .5, '[one person clapping]', 2.6); this.say('y2', 4.2, '[applause]', 3); this.say('y3', 9.5, 'Oh no.', 3); this.sign = s > 4 ? (s > 4.5 || Math.sin(s * 50) > 0 ? 1 : .1) : 0; const sync = smooth(9, 14, s); freq = mix(3.5, 2.05, sync); spread = mix(.32, .035, sync); K = sync * 9; S.sync = sync;
      handT = 2; this.fat = smooth(6, 12, s); S.crinkle = .8 * smooth(6, 8, s) * (1 - smooth(11.5, 13, s)) + .06; S.hiss = .4 * smooth(6, 8, s) * (1 - smooth(11, 13, s)); this.light = 1; this.bulbs = 1;
      const u = smooth(10.5, 21, s), A = eyeStand, path = [A, [A[0], A[1] + 3.2, A[2] - .5], [-1.6, 8.6, 11], [0, 6.0, .5], [0, 5.2, -2.4]], k = u * 4, i = Math.min(3, Math.floor(k)), f = k - i, g = q => path[clamp(q, 0, 4)]; c.pos = u > 0 ? [0, 1, 2].map(q => .5 * (2 * g(i)[q] + (g(i + 1)[q] - g(i - 1)[q]) * f + (2 * g(i - 1)[q] - 5 * g(i)[q] + 4 * g(i + 1)[q] - g(i + 2)[q]) * f * f + (3 * g(i)[q] - g(i - 1)[q] - 3 * g(i + 1)[q] + g(i + 2)[q]) * f * f * f)) : A;
      const yT = mix(0, Math.PI, smooth(.26, .78, u)); if (s < 10.4) this.aim([A[0] - .5, 3.2, 8], .7, dt); else { this.ease(c, 'yaw', yT, 3, dt); this.ease(c, 'pitch', mix(-.32, -.10, smooth(.5, 1, u)), 1.6, dt); } c.roll = Math.sin(s * .8) * .03 * u; this.ease(c, 'fov', mix(1.0, 1.08, u), 1, dt); focus = s < 6 ? 3.2 : mix(6, 15, u); this.spotAt(c.pos, .085, s > 4 ? 5 : 1, dt, s < 4 ? 0 : 1);
      if (u > .3 && !this.captions.h) { this.captions.h = 1; C.showHeir(true); C.ampT[C.heir] = 1; C.standT[C.heir] = 1; } this.musicOn = smooth(15, 18, s); S.music = this.musicOn * .75; if (s > 22.5) { this.enter('reign'); this.wave = 0; this.reignY = 5.2; }
    }
    if (P === 'reign') this.reign(dt, t, S, C, c);
    if (P === 'topple') this.topple(dt, t, S, C, c);
    if (P === 'sky') this.sky(dt, t, S, c);
    if (P === 'reign') { euph = 1 + 1.2 * (this.roar || 0); freq = 2.05; spread = .035; K = 9; S.sync = 1; shakeT = .4 + .5 * smooth(0, 14, t); handT = 3; focus = this.dissent ? 18 : 13; }
    if (P === 'topple') { freq = mix(2.05, 1.1, smooth(3, 9, t)); spread = .04; K = 9; S.sync = 1; handT = t < 11 ? 3 : 4; focus = 16; }
    if (P === 'flight' || P === 'sky') focus = 14;

    if (!['sky', 'boot'].includes(this.phase)) {
      C.update(dt, { freq, spread, K, euph, ear: P !== 'reign', earR: 3.4 }); S.level = C.level * (P === 'title' ? 0 : 1) * (C.clapping < 3 ? 0 : 1); S.freq = freq; S.spread = spread;
      if (P !== 'topple') { const n = Math.min(6, C.events.length); for (let k = 0; k < n; k++) { const p = C.P[C.events[k]], dx = p.x - c.pos[0], dz = p.z - c.pos[2], d = Math.hypot(dx, dz), a = Math.atan2(dx, -dz) - c.yaw; Sound.ev({ k: 'clap', pan: Math.sin(a) * .9, g: .34 / (1 + d * .8), tone: p.r }); } }
      if (P === 'hush' && this.lastOne >= 0 && C.level < .02 && C.amp[this.lastOne] > .4) { const ph = C.phase[this.lastOne]; if (ph < (this.lp || 0)) Sound.ev({ k: 'clap', pan: -.75, g: .42, tone: .5, wet: 1.8 }); this.lp = ph; }
      const ps = C.psi / TAU, pf = ps - Math.floor(ps); if (C.r > .55 && C.level > .25 && this.pf > .75 && pf < .25) { this.thump = Math.min(1, C.level * 1.1); L.pulse += .55 * C.level; this.chandV[0] += (Math.random() - .5) * .10 * shakeT; this.chandV[1] += (Math.random() - .5) * .10 * shakeT; } this.pf = pf;
    }
    if (this.breachT >= 0) { this.breachT += dt; this.hole = 3.5 * (1 - Math.exp(-this.breachT * 14)); }
    this.thump *= Math.exp(-dt * 11); this.shake += (shakeT - this.shake) * dt; this.unease = this.unease || 0;
    if (L.p > 0 && P !== 'dawn' && P !== 'yours' && P !== 'reign' && P !== 'topple' && P !== 'sky' && !this.gone) { L.update(dt, this.sub); L.foil.skin(); L.foil.upload(); }
    for (let k = 0; k < L.medals.length; k++) { const m = L.medals[k]; const T = k < this.medalN ? 1 : 0; m.v = (m.v || 0) + ((T - m.s) * 120 - (m.v || 0) * 10) * dt; m.s += m.v * dt; if (T && !m.on) { m.on = 1; Sound.ev({ k: 'tone', w: 'pop', g: .25, d: .05 }); } }
    // Hands: 0 ready or lowered, 2 held up to look at, 3 on show from the stage, 4 trailing.
    this.handT = handT; this.ease(this, 'handUp', handT ? 1 : clapping || (P === 'spark' && t < 5) ? 1 : 0, handT ? 1.6 : clapping ? 9 : 2.4, dt); this.ease(this, 'wave', 0, 1.1, dt); this.roar = (this.roar || 0) * Math.exp(-dt * 1.1);
    { const g = this.chandHang, v = this.chandV; for (const k of [0, 1]) { v[k] += (-g[k] * 5.5 - v[k] * .22) * dt; g[k] += v[k] * dt; } }
    S.level *= 1 + .5 * this.roar; if (this.phase !== P) S.freq = freq; Sound.set({ ...S }, C.r > .4 ? ((C.psi / TAU) % 1 + 1) % 1 : undefined);
    this.focus = this.focus === undefined ? focus : this.focus + (focus - this.focus) * (1 - Math.exp(-dt * 2.2)); this.dofk = dofk;
  },
  sayO(k, text, dur = 4) { this.oc = this.oc || {}; const id = this.regime + k; if (!this.oc[id]) { this.oc[id] = 1; this.caption(text, dur); } },
  spotAt(p, r, k, dt, on = 1) { const a = 1 - Math.exp(-k * dt); this.spotAim = V.mix(this.spotAim, p, a); this.spotR += (r - this.spotR) * a; this.spotGain = (this.spotGain ?? 1) + (on - (this.spotGain ?? 1)) * a; },

  // The Leader's manners: a wave, a bow, arms wide; when you stop he leans out and points.
  poseLeader(stare, o, dying = 0) {
    const L = this.L, q = L.pose, a = this.time, big = smooth(5, 11, L.scale), wv = Math.sin(a * 2.6), slow = Math.sin(a * .7); let hl, hr, head;
    const mode = Math.floor(o / 7) % 3; if (mode === 0) { hr = [.36 + .06 * wv, .80, .14]; hl = [-.33, .42, .10]; } else if (mode === 1) { hr = [.43, .62 + .03 * wv, .2]; hl = [-.43, .62 - .03 * wv, .2]; } else { hr = [.18, .50, .24]; hl = [-.40, .74 + .05 * wv, .12]; }
    head = [.03 * slow, .755 - .035 * big - .10 * Math.exp(-Math.pow((L.scale - 9.6) / 1.3, 2)), .04 + .15 * big + .02 * Math.sin(a * 1.3)]; if (stare) { const k = smooth(.5, 4.5, this.t); head = V.mix(head, [.03, .62, .40], k); hr = V.mix(hr, [.10, .60, .62], k); hl = V.mix(hl, [-.30, .42, .12], k); }
    if (dying > 0) { const w = Math.sin(a * 9) * (1 - dying) * .1; hr = V.mix(hr, [.16 + w, .48, .3], .8); hl = V.mix(hl, [-.16 - w, .48, .3], .8); head = [.10 * Math.sin(a * 1.1) * dying, mix(.70, .42, dying), mix(.22, .30, dying)]; }
    const k = .06; for (const [n, v] of [['hl', hl], ['hr', hr], ['head', head]]) q[n] = V.mix(q[n], v, k);
  },
  face() { const c = this.cam, L = this.L, T = this.tense || 0, a = this.time, bl = (a * .23) % 1 > .97 ? 1 : 0; const dx = (c.pos[0] / 20) * T, idle = Math.sin(a * .5) + Math.sin(a * 1.3) * .5; return [mix(idle * .006, dx * .02, T), mix(.002, -.008, T), Math.max(bl, mix(.34, .40, T) + this.sag * .30), T]; },

  FLY: [[0, 3.4, -2.6], [3.4, 6.2, 5], [-6.6, 7.2, 11.5], [-1.9, 6.4, 16.6], [5.6, 7.4, 21.0], [7.2, 10.2, 12.5], [-1.5, 12.4, 7], [-5.6, 10.0, 13], [-.6, 11.2, 14.6], [0, 15.4, 12.6], [0, 30, 12.5], [0, 60, 12.5]],
  spline(P, u) { const n = P.length - 1, k = clamp(u) * n, i = Math.min(n - 1, Math.floor(k)), f = k - i, g = q => P[clamp(q, 0, n)]; return [0, 1, 2].map(q => .5 * (2 * g(i)[q] + (g(i + 1)[q] - g(i - 1)[q]) * f + (2 * g(i - 1)[q] - 5 * g(i)[q] + 4 * g(i + 1)[q] - g(i + 2)[q]) * f * f + (3 * g(i)[q] - g(i - 1)[q] - 3 * g(i + 1)[q] + g(i + 2)[q]) * f * f * f)); },
  flight(dt, t, S, C, L, c) {
    const D = 7.4, u = Math.pow(clamp(t / D), .92) * (9.4 / 11) + Math.max(0, t - D) * .16, p = this.spline(this.FLY, u), q = this.spline(this.FLY, u + .006), v = V.norm(V.sub(q, p)), sp = V.dist(p, q) / .006 / 11 / D; L.mode = 'fly'; const s = mix(this.flyFrom * .95, 6.4, smooth(0, .16, u)) * mix(1, .66, u); L.slack = .55 + .3 * Math.sin(t * 9); L.scale = s; L.p = mix(.72, .30, u) + .06 * Math.sin(t * 31);
    const y = V.norm(V.mix([0, 1, 0], v, smooth(0, .5, t))), sp2 = t * 5 + Math.sin(t * 3) * 1.5; let x = V.norm(V.cross(y, [Math.sin(sp2), .12, Math.cos(sp2)])), z = V.cross(x, y); this.flyM = M.model(V.mad(p, y, -.5 * s), x, y, z, s); this.flyP = p;
    // In his own frame he is falling upward: legs and arms stream behind.
    L.wind = [Math.sin(t * 17) * 3, -5 - sp * .4, Math.cos(t * 13) * 3]; this.lookPt = p; const gone = u > 9.6 / 11; this.aim(p[1] > 15 ? [0, 17, 12.6] : p, p[1] > 12 ? 4 : 5.5, dt); this.ease(c, 'fov', 1.12, 2, dt); this.spotAt(p, .05, 14, dt); this.sag = mix(.6, 1, u); this.tense = 0; this.unease = 1 - smooth(0, 1, t) * .3;
    S.buzz = gone ? 0 : .66 * smooth(0, .08, t); S.buzzF = 95 + 120 * u + 40 * Math.sin(t * 7) + 60 * Math.max(0, v[1]); const dx = p[0] - c.pos[0], dz = p[2] - c.pos[2]; S.buzzP = clamp(Math.sin(Math.atan2(dx, -dz) - c.yaw), -.95, .95); S.crinkle = .8; S.hiss = .35; this.sign = Math.random() < .1 ? .4 : 0; this.shake = Math.max(this.shake, .5 * Math.exp(-V.dist(p, c.pos) * .2));
    if (!this.captions.f) { this.captions.f = 1; this.caption('[air]', 3); } if (p[1] > 10.6 && u > .78) { this.chandGrab = 1; } if (this.chandGrab) { this.chandLift = Math.max(0, p[1] - 11.8); this.chandV[0] += Math.sin(t * 20) * dt * 9; }
    if (p[1] > 14.6 && this.breachT < 0) { this.breachT = 0; this.shake = 2.2; this.envAll = 2; Sound.ev({ k: 'crash' }, { k: 'tone', w: 'boom', d: 1.2, g: .9 }); this.caption('[the roof]', 3); this.confT = -1; }
    if (this.breachT >= 0) S.debris = 1; if (t > D + 1.6) { this.gone = true; House.chandOn = false; this.chandGrab = 0; this.sag = 0; this.lookPt = [0, 15.5, 12.5]; this.enter('dawn'); }
  },
  reign(dt, t, S, C, c) {
    this.oT += dt; this.reignY = (this.reignY || 5.2) + dt * (.16 + .5 * this.roar) * (this.dissent ? .1 : 1); this.reignY = Math.min(this.reignY, 9.0); const yy = this.reignY; c.pos = [Math.sin(t * .35) * .5, yy + Math.sin(t * .9) * .10 + this.thump * .08, mix(-2.4, 1.6, smooth(5.2, 9, yy))]; S.music = .8; S.rumble = .8; S.debris = .2; S.crinkle = .10 + .4 * this.wave; S.level = 1; this.sign = 1; this.fat = 1; this.light = 1; this.bulbs = 1;
    this.confT = this.confT < 0 ? 0 : this.confT + dt; const D = 12, hp = [this.seat[0], this.seat[1] + 1.3, this.seat[2]];
    if (t < D) { this.ease(c, 'yaw', Math.PI, 1.5, dt); this.ease(c, 'pitch', -.14 - (yy - 5.2) * .035, 1, dt); this.ease(c, 'fov', 1.1, .7, dt); this.spotAt(c.pos, .085, 5, dt); this.say('w1', .8, '[applause, 4.4 on the Richter scale]', 3.6); this.say('w2', 4.6, 'You may wave.', 4); for (let i = 0; i < C.n; i++) C.lookT[i] = 1; }
    else { const s = t - D, H = C.heir; if (!this.dissent) { this.dissent = true; C.lookT.fill(0); C.look.fill(0); C.lookV.fill(0); } this.quit(H, 0); C.lookT[H] = 0; this.say('w3', D + .8, '[someone has stopped clapping]', 5); const r = Math.max(0, s - 1.4), rad = r * 1.8 + r * r * .7; for (let i = 0; i < C.n; i++) if (i !== H && C.lookT[i] < .5 && C.P[i].far * (.75 + .5 * C.P[i].s) < rad) { C.lookT[i] = 1; } S.wood = smooth(1.5, 3, s) * (1 - smooth(6, 8, s)) * .6;
      this.sunK = mix(1, .3, smooth(2, 5, s)); this.lf = (this.lf ?? 1) * (1 - dt); this.aim(hp, 1.6, dt); this.ease(c, 'fov', mix(.8, .185, smooth(1.2, 5.5, s)), 1.1, dt); this.spotAt(hp, .032, s > 2 ? 2 : .01, dt); this.sag = smooth(4, 10, s) * .3; if (s > 9.5) { this.enter('topple'); C.lookT.fill(1); } }
  },
  topple(dt, t, S, C, c) {
    const s = t, w = Math.max(0, s - .3), rad = .8 + w * .8 + w * w * .42, hp = [this.seat[0], this.seat[1] + 1.3, this.seat[2]]; for (let i = 0; i < C.n; i++) { if (C.ampT[i] > .5 && C.P[i].far * (.7 + .6 * C.P[i].r) < rad) { this.quit(i, Math.random() * .4); } if (C.ampT[i] < .5 && C.amp[i] < .4) C.lookT[i] = 0; }
    const dy = smooth(1, 9, s); S.music = .8 * (1 - smooth(5, 8, s)); S.bend = 1 - .55 * smooth(1, 8, s); S.crinkle = .5 * dy * (s < 11 ? 1 : .8); S.hiss = .3 * dy; this.sign = s < 8 ? (Math.sin(s * (8 + s * 5)) > -.4 ? 1 : .06) : 0; this.fat = 1; this.sag = dy; this.unease = dy; S.rumble = .5 * (1 - dy); this.say('t1', 1.2, '[someone else has stopped clapping]', 4); this.say('t2', 8.8, '[silence]', 2.6);
    if (s < 11.2) { const yy = mix(this.reignY, 3.3, smooth(2, 10.5, s)); c.pos = [Math.sin(s * 1.3) * .5 * dy, yy + Math.sin(s * 2.1) * .06, mix(c.pos[2], -.6, dt * .4)]; c.roll = Math.sin(s * 1.05) * .10 * dy; this.aim(V.mix(hp, [0, 3.5, 14], dy), 1, dt); this.ease(c, 'fov', mix(.185, 1.0, smooth(2.5, 8.5, s)), 1.2, dt); this.sunK = mix(.3, 1, smooth(3, 8, s)); this.spotAt(s < 6 ? hp : c.pos, s < 6 ? .035 : .06, 1.5, dt); if (s > 10.2 && !this.captions.sq) { this.captions.sq = 1; Sound.ev({ k: 'tone', w: 'squeak', f: 380, d: .6, g: .6 }); } this.f0 = c.pos.slice(); this.y0 = c.yaw; }
    else { // your turn to be untied
      const q = s - 11.2, D = 8.2, PTH = this.myPath || (this.myPath = [this.f0, [2.8, 4.6, 5], [-4.8, 5.2, 11], [-3.6, 6.4, 19], [2.2, 6.0, 23.2], [7.0, 9.4, 17], [5.2, 12.2, 8], [-3.6, 10.6, 7.5], [-1.8, 11.2, 13], [0, 15.6, 12.5], [0, 27, 12.5]]), u = Math.pow(clamp(q / D), 1.05), p = this.spline(PTH, u), n = this.spline(PTH, Math.min(1, u + .035)), v = V.sub(n, p); c.pos = V.add(p, [Math.sin(q * 23) * .05, Math.cos(q * 19) * .05, 0]);
      const yt = Math.atan2(v[0], -v[2]), pt = Math.atan2(v[1], Math.hypot(v[0], v[2])), a = 1 - Math.exp(-dt * 6); let d = yt - c.yaw; d -= Math.round(d / TAU) * TAU; if (Math.hypot(v[0], v[2]) > .3) c.yaw += d * a; c.pitch += (clamp(pt, -.9, 1.35) - c.pitch) * a; c.roll += (clamp(-d * 1.6, -1.1, 1.1) + Math.sin(q * 5) * .22 - c.roll) * (1 - Math.exp(-dt * 4)); this.ease(c, 'fov', 1.5, 1.6, dt); Render.zoomBlur = .09 * smooth(0, .8, q); this.shake = .35;
      S.buzz = .68; S.buzzF = 110 + 70 * u + 35 * Math.sin(q * 6.1) + 50 * Math.sin(q * 2.3); S.buzzP = Math.sin(q * 5) * .3; S.wind = .5 * smooth(0, 1, q); if (!this.captions.a) { this.captions.a = 1; this.caption('[air]', 3); C.lookT.fill(0); } this.spotAt(c.pos, .06, 12, dt); if (u > .93) Render.white = smooth(.93, 1, u); if (u >= 1) { this.myPath = null; this.enter('sky'); this.envOnce = true; Sound.ev({ k: 'tone', w: 'boom', d: .8, g: .5 }); Crowd.ampT.fill(0); Crowd.amp.fill(0); } }
  },
  sky(dt, t, S, c) {
    const up = 1 - Math.exp(-t * .55), fall = smooth(15, 23.5, t), T = City.th; if (!this.next) { let b = null, bd = 1e9; for (const q of T) { const d = Math.abs(Math.hypot(q[0] - 55, q[1] + 70)); if (d < bd && Math.hypot(q[0], q[1] - 12.5) > 30) { bd = d; b = q; } } this.next = b; }
    const n = this.next, apex = [22, 22 + 118 * up + 3 * Math.sin(t * .4), 60 * up + 12.5]; c.pos = V.mix(apex, [n[0], 30, n[1]], fall * fall * (3 - 2 * fall)); if (fall > .0) c.pos[1] = mix(apex[1], 26, Math.pow(fall, 1.7)); c.pos[0] = mix(mix(0, 22, smooth(0, 4, t)), n[0], smooth(0, 1, fall));
    Render.white = Math.max(0, 1 - t * .9); Render.zoomBlur = .09 * Math.exp(-t * 1.6) + .05 * smooth(.6, 1, fall); const sunA = [c.pos[0] + City.SUN[0] * 100, c.pos[1] - 26, c.pos[2] + City.SUN[2] * 100]; if (t < .3) { c.yaw = Math.atan2(City.SUN[0], -City.SUN[2]) - 1.7; c.pitch = -.9; } this.aim(fall > .02 ? V.mix(sunA, [n[0], 12, n[1]], smooth(.02, .35, fall)) : sunA, fall > .02 ? 1.4 : .55, dt); c.roll = mix(c.roll, Math.sin(t * .35) * .07 + fall * .3 * Math.sin(t * 1.7), 1 - Math.exp(-dt * 2)); this.ease(c, 'fov', mix(1.05, 1.2, fall), .9, dt); this.shake = .05;
    S.wind = .55 * (1 - .5 * smooth(3, 7, t)) + .5 * fall; S.fizz = smooth(2, 5, t) * (1 - fall); S.level = .30 * smooth(1, 4, t) * (1 - .5 * fall); S.freq = 2; S.sync = .6; S.muffle = .985; S.rumble = .25; S.buzz = .5 * Math.exp(-t * 1.1); S.buzzF = 190 + 40 * Math.sin(t * 9); this.fat = 1; this.sag = 1; this.handT = 0;
    this.say('k1', 2.4, '[applause, everywhere]', 5); this.fadeIn = false; Render.fade = 1 - smooth(22, 23.6, t); if (t > 24) { this.fadeIn = true; Render.zoomBlur = 0; this.next = null; this.gone = false; this.sunK = 1; this.lookPt = null; this.spotGain = 1; this.tense = 0; this.unease = 0; this.newRegime(this.regime + 1); this.oc = {}; Title.flatten(); this.enter('title'); }
  },

  render() {
    const L = this.L, c = this.cam, t = this.time, gl = GLX.gl; let pos = c.pos, sk = (this.shake * .012 + this.thump * (.012 + .022 * this.shake)) * (this.calm ? .15 : 1); if (this.calm) Render.zoomBlur = 0; const nz = (a, b) => Math.sin(t * a) * .6 + Math.sin(t * b) * .4;
    if (this.phase === 'title') this.look = 1; const free = { title: 1, spark: 1, ovation: 1, stare: 1, hush: 1, dawn: .8, yours: .7, reign: this.dissent ? .1 : .8, sky: .6 }[this.phase] ?? .25; this.lf = (this.lf ?? 1) + (free - (this.lf ?? 1)) * .04;
    const yaw = c.yaw + this.sx * .62 * this.lf + nz(31, 47) * sk * .35, pitch = clamp(c.pitch - this.sy * .30 * this.lf + nz(37, 29) * sk * .5, -1.45, 1.45), roll = c.roll * (this.calm ? .25 : 1) + nz(23, 41) * sk * .3; pos = V.add(pos, [nz(27, 43) * sk, nz(33, 51) * sk + (this.phase !== 'sky' ? Math.sin(t * 1.1) * .004 : 0), 0]);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), b = [-sy * cp, -sp, cy * cp]; let r = V.norm(V.cross([0, 1, 0], b)), u = V.cross(b, r); if (roll) { const cr = Math.cos(roll), sr = Math.sin(roll), r2 = V.add(V.mul(r, cr), V.mul(u, sr)); u = V.add(V.mul(u, cr), V.mul(r, -sr)); r = r2; }
    const aspect = Render.rw / Render.rh, fov = aspect < 1.2 ? Math.min(1.75, 2 * Math.atan(Math.tan(c.fov / 2) * 1.35 / Math.max(.45, aspect) ** .6)) : c.fov, cam = { pos, r, u, b, fov, near: c.near, far: 90 };
    const flick = 1 + .04 * Math.sin(t * 71) * Math.sin(t * 13), q = 1 - .35 * this.shake * (hash(Math.floor(t * 11)) > .82 ? 1 : 0), foil = [[1, .16, .12], [1, .72, .25]];
    function hash(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }
    Render.focus = this.focus || 15; Render.dof = 1.15; const outdoor = this.phase === 'sky';
    if (outdoor) {
      for (const k of ['uFoot', 'uChC', 'uLeadC', 'uBulb', 'uSign']) F.set(k, 0, 0, 0, 0); F.set('uSpotP', 0, 1e5, 0, 0); F.set('uSpotD', 0, 1, 0, 2); F.set('uSpotC', 0, 0, 0, 3); F.set('uSky', 0, 0, 0, 1.0); F.set('uHole', 0, 12.5, 4000, 0); F.set('uSunD', ...City.SUN, 0); F.set('uSunC', 6.4, 3.5, 1.6, 0); F.set('uEnvP', 0, 0, 0, .5); F.set('uFog', .27, .185, .25, .00085); F.set('uMisc', 0, Math.random(), 0, 0); F.set('uChP', 0, 1e4, 0, 0); F.set('uLead', 0, 1e4, 0, 1);
      const ctr = V.mad(pos, [-b[0], 0, -b[2]], 150); ctr[1] = 0; const sv = M.mul(M.ortho(520, 520, 10, 1400), M.look(V.mad(ctr, City.SUN, 700), ctr)); F.set('uSunVP', sv); cam.near = .35; cam.far = 2600; this.handT = 5; const hs = this.t < 21 ? this.handPose(cam) : null; Render.dof = 0; Render.exposure = 1.0; Render.bloom = .8; Render.vig = .5; const ct = this.t;
      Render.frame({ outdoor: true, sunVP: sv, cam, time: t, sky: true, envOnce: this.envOnce, drawDepth: vp => City.drawDepth(vp, ct), draw: () => { if (hs) Hands.draw(cam, hs[0], hs[1], 1, 1, FoilDraw.hex(L.g.coat), FoilDraw.hex(L.g.trim)); City.draw(ct, L); }, blend: () => City.blend(ct) }); this.envOnce = false; return;
    }
    // House lighting.
    F.set('uWall', ...L.g.wall, 0); F.set('uCurt', ...L.g.curtain, 0);
    const H = this.light, sg = this.sign, bl = this.bulbs * (.9 + .1 * q), hole = this.hole, lead = this.gone ? 0 : 1, lp = this.phase === 'flight' ? this.flyP : [0, 1.1 + L.scale * .5, L.originZ + L.scale * .10], spotOn = (this.spotGain ?? 1), dawn = hole > .1 ? 1 : 0;
    F.set('uFoot', 2.5 * H * q, 1.42 * H * q, .66 * H * q, 0); const cm = this.chandLift && this.chandGrab ? this.chandLift : 0; F.set('uChP', this.chandHang[0] * 2, 12.6 + cm, 12.5 + this.chandHang[1] * 2, 0); const ch = House.chandOn ? this.chandL * q : 0; F.set('uChC', .95 * ch, .64 * ch, .39 * ch, 0);
    const mine = this.gone ? this.fat * (1 - .75 * this.sag) * (this.phase === 'yours' ? smooth(11, 19, this.t) : 1) : 0;
    if (mine > .01) { F.set('uLead', c.pos[0], c.pos[1] - 1, c.pos[2] - 1.5, 4.2); F.set('uLeadC', 1.55 * mine, 1.05 * mine, .74 * mine, 0); } // now you are the one throwing light back at them
    else { F.set('uLead', ...lp, L.scale * .33); const lb = .55 * lead * L.p; F.set('uLeadC', 1.0 * lb, .30 * lb, .2 * lb, 0); } F.set('uBulb', .36 * bl, .205 * bl, .09 * bl, 0); F.set('uSign', 3.4 * sg, .40 * sg, .20 * sg, 0); const pz = 5 + Math.max(0, L.originZ + L.scale * .42 * lead - 1.6) * (this.phase === 'flight' ? 0 : 1); const probe = this.fat > .5 ? [pos[0], pos[1], pos[2]] : [0, 6, pz]; if (this.phase === 'yours' || this.phase === 'reign' || this.phase === 'topple') probe[2] += .6; F.set('uEnvP', ...probe, 1);
    F.set('uFog', .055 + .02 * dawn, .038 + .03 * dawn, .032 + .034 * dawn, .006); F.set('uMisc', this.shake, Math.random(), 1, this.unease); const sc = 5.0 * spotOn * flick * mix(1, .52, smooth(.07, .20, this.spotR)) * mix(.5, 1, smooth(.034, .055, this.spotR)); F.set('uSky', .42 * dawn, .58 * dawn, .85 * dawn, .55);
    const A = this.phase === 'reign' || this.phase === 'topple' || this.phase === 'yours'; const la = this.lookPt || (A ? c.pos : this.phase === 'title' || this.phase === 'spark' ? [0, 2.2, -2.6] : [0, 1.1 + L.scale * .72, -2]); F.set('uLookA', ...la, 0); const hp = [this.seat[0], this.seat[1] + 1.45, this.seat[2]]; F.set('uLookB', ...(this.dissent ? hp : c.pos), 0);
    Render.spot([0, 13, 31.2], this.spotAim, Math.max(.02, this.spotR), [sc, sc * .955, sc * .90]); const sd = V.norm(V.sub([0, 15.9, 12.5], [this.seat[0], 2.6, this.seat[2] - .3])); Render.sun(sd, [0, 12.5, hole, 1.7], [4.6, 3.5, 2.25].map(v => v * dawn * (this.sunK ?? 1)));
    House.bulbCol = [6 * bl, 3.6 * bl, 1.5 * bl]; const cb = House.chandOn ? 1 : 0; { const k = cb * q * (.35 + .9 * this.chandL); House.chandCol = [7 * k, 4.4 * k, 2.1 * k]; }; House.chandM = M.trs([0, 14.7 + cm, 12.5], 0, this.chandHang[1], this.chandHang[0]); const top = V.sub([0, 17.6 + cm, 12.5], M.pt(M.trs([0, 0, 0], 0, this.chandHang[1], this.chandHang[0]), [0, 2.9, 0])); House.chandM[12] = top[0]; House.chandM[13] = top[1]; House.chandM[14] = top[2];
    const LM = this.phase === 'flight' && this.flyM ? this.flyM : M.model([0, 1.1, L.originZ], [1, 0, 0], [0, 1, 0], [0, 0, 1], L.scale); const face = this.face(), showL = !this.gone; Crowd.cull(M.mul(M.persp(fov, aspect, .06, 90), M.view(pos, r, u, b)), cam);
    const hands = this.handPose(cam), coat = FoilDraw.hex(this.L.g.coat), trim = FoilDraw.hex(this.L.g.trim); const bt = this.breachT, conf = this.confT;
    Render.exposure = 1.05; Render.bloom = .8; Render.vig = .6;
    Render.frame({
      indoor: true, cam, time: t, probe, envAll: this.envAll > 0, sky: hole > .05, dofk: this.dofk,
      drawDepth: (vp, w) => { House.drawDepth(vp); if (w || this.spotAim[2] > 4 || Title.on) Crowd.drawDepth(vp); // the crowd only shades itself when the light is on it
        if (showL) FoilDraw.shadow(L.foil, LM, vp); if (Title.on && !w) Title.shadow(t, vp); },
      draw: (env, face_) => {
        if (!env && hands) Hands.draw(cam, hands[0], hands[1], this.fat, this.sag, coat, trim); if (showL) { FoilDraw.leader(L, LM, face); if (!env) this.medals(L, LM); } if (Title.on) Title.draw(t); if (!env || (face_ !== 2 && face_ !== 5)) Crowd.draw(env); House.draw(env); if (!env) { FX.flake(0, conf, conf >= 0 ? 1 : 0, coat, trim); FX.flake(1, t, Math.min(1, this.shake * .35 + (bt >= 0 ? .5 * Math.exp(-bt * .12) : 0)), coat, trim, 900); if (bt >= 0) FX.chunks(bt); }
      },
      blend: p => { if (bt >= 0) FX.dust(bt, p[0], p[5], [.52, .43, .34]); House.drawHalos(p[0], p[5]); FX.flake(2, t, 1, coat, trim, 700); },
    }); if (this.envAll > 0) this.envAll--;
  },
  medals(L, LM) {
    const f = L.foil, p = f.pos, cols = [[1, .70, .22], [.85, .86, .9], [1, .70, .22]]; for (const m of L.medals) { if (m.s < .02) continue; const a = m.a * 3, b = m.b * 3, d = m.c * 3, P = [p[a], p[a + 1], p[a + 2]], x = V.norm([p[b] - P[0], p[b + 1] - P[1], p[b + 2] - P[2]]), y0 = V.norm([p[d] - P[0], p[d + 1] - P[1], p[d + 2] - P[2]]); let n = V.norm(V.cross(x, y0)); if (n[2] < 0) n = V.mul(n, -1); const y = V.cross(n, x), S = .036 * m.s; FoilDraw.plain(this.coin, M.mul(LM, M.model(V.mad(P, n, .012), x, y, n, S)), cols[m.col], 1.6); }
  },
  // Camera-space poses for the two gloves.
  handPose(cam) {
    const t = this.time, up = this.handUp, k = this.handT, a = this.clapA; if (up < .02 && !k) return null; const mk = (sg, p, rx, ry, rz, s) => ({ p: [p[0] * sg, p[1], p[2]], rx, ry: ry * sg, rz: rz * sg, s });
    if (k === 2) { const s = this.t, rise = smooth(4.4, 6.4, s), f = this.fat, away = smooth(11, 15, s), w = Math.sin(t * 1.3) * .012; const p = [mix(.115, .165, f) + away * .30, mix(-.62, -.10, rise) - away * .10 + w, mix(-.44, -.60, f) - away * .3]; const o = (sg) => mk(sg, p, -.05 + .1 * Math.sin(t * .9 + sg), mix(1.25, -1.0, away) + .10 * Math.sin(t * .8), mix(-.10, .12, away), 1 + f * .42 + away * .7); return [o(-1), o(1)]; }
    if (k === 3) { const wv = .06 + .5 * this.wave, e = Math.sin(t * 7) * wv, sag = this.sag; const o = sg => mk(sg, [.86 - .10 * this.sx * sg - .1 * this.wave, -.30 - this.sy * .16 + .10 * Math.sin(t * 1.7 + sg) + this.wave * .22 - sag * .32, -1.22], -.10 + .1 * Math.sin(t * 1.1 + sg * 2) + sag * .5, -1.15 + sag * .6, .10 + e * sg - sag * .6, 2.05); return [o(-1), o(1)]; }
    if (k === 4) { const o = sg => mk(sg, [.80 + .12 * Math.sin(t * 13 + sg), -.30 + .16 * Math.sin(t * 11 + sg * 2), -1.05], .5 + .5 * Math.sin(t * 17 + sg), -1.1, .2 + .5 * Math.sin(t * 15 + sg * 3), 1.9); return [o(-1), o(1)]; }
    if (k === 5) { const q = this.t, lim = smooth(0, 4, q); const o = sg => mk(sg, [.62 + .05 * Math.sin(t * 1.3 + sg), -.44 + .05 * Math.sin(t * 1.7 + sg * 2) + (1 - lim) * .1 * Math.sin(t * 12 + sg), -1.05], -.55 + .22 * Math.sin(t * 2.1 + sg), -.8, .30 + .16 * Math.sin(t * 2.6 + sg * 2), 1.5); return [o(-1), o(1)]; } // limp, drifting over the city
    // Clapping: snap together, hold a moment, spring apart.
    const c = a < .035 ? smooth(0, .035, a) : a < .075 ? 1 : 1 - smooth(.075, .24, a), y = mix(-.56, -.215, up) + .012 * c, x = mix(.036 + .085 * (1 - c), .05, 1 - up), j = a < .2 ? Math.sin(a * 60) * .004 * (1 - a / .2) : 0;
    const o = sg => mk(sg, [x, y + j + sg * .004, -.47 - .02 * c + sg * .004], -.62 - .10 * (1 - c), -.30 * (1 - c), .14 + .16 * (1 - c), 1); return [o(-1), o(1)];
  },
};
