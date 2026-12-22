// The Leader: a supermarket balloon of a head of state. Pattern, printed artwork, and the forces that pose him.
'use strict';

// Each house has its own. Colours are print colours on silver foil; wall and curtain are linear.
const REGIMES = [
  { name: 'general', coat: '#c8102e', coat2: '#8e0b22', trim: '#ffc72c', legs: '#22305c', skin: '#ff9f86', cap: 1, hair: '#141414', tache: 1, band: '#101014', wall: [.33, .135, .15], curtain: [.010, .085, .098] },
  { name: 'reformer', coat: '#1f5fd6', coat2: '#143f99', trim: '#ffffff', legs: '#143f99', skin: '#ffb08f', cap: 0, hair: '#7a3b12', tache: 0, band: '#143f99', wall: [.33, .21, .075], curtain: [.115, .012, .040] },
  { name: 'bishop', coat: '#6a1b9a', coat2: '#46116b', trim: '#ffc72c', legs: '#46116b', skin: '#f59a86', cap: 2, hair: '#d9d9d9', tache: 2, band: '#ffc72c', wall: [.095, .17, .20], curtain: [.20, .105, .012] },
];

const LeaderPattern = {
  sdf(cap) {
    const { ellipse: el, circle: ci, seg, box, smin } = S2;
    return (x, y) => {
      const ax = Math.abs(x);
      let d = smin(el(x, y, 0, .748, .115, .098), ci(ax, y, .052, .708, .072), .04);
      d = Math.min(d, el(ax, y, .121, .758, .022, .032));
      if (cap === 1) { d = smin(d, box(x, y, 0, .838, .108, .026, .01), .012); d = smin(d, el(x, y, 0, .912, .195, .066), .03); }
      else if (cap === 0) { d = smin(d, el(x, y, -.02, .855, .115, .05), .03); d = smin(d, el(x, y, .07, .885, .06, .045), .05); }
      else { d = smin(d, box(x, y, 0, .835, .1, .03, .01), .01); const t = Math.max(ax * .80 + (y - 1.02) * .6, Math.abs(y - .92) - .10); d = Math.min(d, Math.max(t, ax - .13)); }
      let b = smin(el(x, y, 0, .425, .205, .19), el(x, y, 0, .55, .192, .098), .07);
      b = Math.min(b, box(x, y, 0, .655, .078, .035, .01));
      b = smin(b, Math.min(seg(ax, y, .165, .585, .292, .470, .056, .048), seg(ax, y, .292, .470, .362, .365, .048, .040)), .02);
      let h = smin(ci(ax, y, .385, .325, .047), seg(ax, y, .385, .32, .412, .262, .026, .023), .02);
      h = smin(h, seg(ax, y, .375, .31, .37, .255, .024, .021), .012); h = smin(h, seg(ax, y, .37, .335, .325, .305, .019, .017), .012);
      b = Math.min(b, h);
      let l = Math.min(seg(ax, y, .095, .25, .098, .09, .074, .056), el(ax, y, .112, .215, .092, .062));
      l = Math.min(l, el(ax, y, .118, .036, .088, .036)); l = Math.max(l, .012 - ax);
      return Math.min(d, b, l);
    };
  },
  welds: cap => [
    ...(cap === 1 ? [[-.104, .812, .104, .812]] : cap === 2 ? [[-.1, .806, .1, .806]] : []),
    [-.074, .652, .074, .652], [.172, .505, .150, .640], [-.172, .505, -.150, .640],
    [.028, .238, .17, .285], [-.028, .238, -.17, .285], [.042, .1, .155, .1], [-.042, .1, -.155, .1],
    [.325, .345, .40, .385], [-.325, .345, -.40, .385],
  ],
  // Paints the front (0) or back (1) sheet. The canvas covers x in [-.5,.5], y in [0,1.04] with y up.
  paint(g, m, back) {
    const c = document.createElement('canvas'), k = document.createElement('canvas'), S = 2048; c.width = c.height = k.width = k.height = S;
    const X = c.getContext('2d'), K = k.getContext('2d'), all = f => { f(X, 0); f(K, 1); };
    for (const q of [X, K]) { q.setTransform(S, 0, 0, -S / 1.04, S / 2, S); q.lineCap = 'round'; q.lineJoin = 'round'; }
    // `metal` 1 = translucent ink over foil, 0 = opaque ink.
    const fill = (col, metal, path) => all((q, mm) => { q.fillStyle = mm ? `rgb(${metal * 255},0,0)` : col; q.beginPath(); path(q); q.fill(); });
    const line = (col, metal, w, path) => all((q, mm) => { q.strokeStyle = mm ? `rgb(${metal * 255},0,0)` : col; q.lineWidth = w; q.beginPath(); path(q); q.stroke(); });
    const both = f => { f(1); f(-1); };
    const E = (q, x, y, a, b, r = 0) => q.ellipse(x, y, a, b, r, 0, TAU);
    fill(g.coat, 1, q => q.rect(-.5, 0, 1, 1.04));
    fill(g.legs, 1, q => q.rect(-.5, 0, 1, .262));
    fill(g.coat, 1, q => q.rect(-.22, .24, .44, .06));
    fill('#17171b', 1, q => q.rect(-.5, 0, 1, .102));
    both(s => line(g.trim, 1, .012, q => { q.moveTo(s * .168, .26); q.lineTo(s * .152, .1); }));
    // Coat: skirt shade, front panel, belt, buttons, collar, cuffs.
    if (!back) {
      fill(g.coat2, 1, q => { q.moveTo(-.075, .64); q.lineTo(.075, .64); q.lineTo(.05, .25); q.lineTo(-.05, .25); });
      both(s => line(g.trim, 1, .008, q => { q.moveTo(s * .075, .64); q.lineTo(s * .05, .25); }));
      for (let i = 0; i < 6; i++) both(s => { fill('#fff2c0', 1, q => E(q, s * (.085 - i * .0045), .60 - i * .057, .0125, .0125)); line(g.trim, 1, .005, q => { q.moveTo(s * (.072 - i * .0045), .60 - i * .057); q.lineTo(-s * 0, .592 - i * .057); }); });
      if (g.cap !== 2) { // sash
        fill(g.trim === '#ffffff' ? '#e33' : g.trim, 1, q => { q.moveTo(.118, .655); q.lineTo(.175, .655); q.lineTo(-.155, .285); q.lineTo(-.2, .32); });
        line('#1a7f4b', 1, .014, q => { q.moveTo(.148, .66); q.lineTo(-.178, .3); });
      } else { fill(g.trim, 1, q => { q.rect(-.018, .33, .036, .24); q.rect(-.07, .47, .14, .034); }); }
    }
    fill('#1b1b20', 1, q => q.rect(-.24, .335, .48, .034));
    if (!back) { fill(g.trim, 1, q => q.rect(-.034, .328, .068, .048)); fill('#1b1b20', 1, q => q.rect(-.02, .341, .04, .022)); }
    fill(g.trim, 1, q => q.rect(-.09, .636, .18, .03)); fill(g.coat2, 1, q => q.rect(-.09, .642, .18, .018));
    // Gloves and cuffs.
    both(s => {
      all((q, mm) => { q.save(); q.translate(s * .3655, .362); q.rotate(s * .52); q.fillStyle = mm ? '#000' : '#f4f1ea'; q.fillRect(-.2, -.3, .4, .3); q.fillStyle = mm ? '#f00' : g.trim; q.fillRect(-.09, 0, .18, .018); q.fillStyle = mm ? '#f00' : g.coat2; q.fillRect(-.09, .018, .18, .03); q.restore(); });
      for (const o of [.383, .395]) line('#b9b4a8', 0, .003, q => { q.moveTo(s * o, .33); q.lineTo(s * (o + .004), .30); });
    });
    // Repaint what the glove boxes overran.
    fill(g.legs, 1, q => q.rect(-.22, .104, .44, .13)); both(s => line(g.trim, 1, .012, q => { q.moveTo(s * .17, .235); q.lineTo(s * .152, .106); }));
    fill('#17171b', 1, q => q.rect(-.24, 0, .48, .102)); both(s => line('#4a4a55', 1, .006, q => { q.moveTo(s * .05, .098); q.lineTo(s * .16, .098); }));
    // Head.
    fill(back ? g.hair : g.skin, back ? 1 : .55, q => q.rect(-.16, .656, .32, .16));
    if (back) { fill(g.skin, .55, q => q.rect(-.16, .656, .32, .055)); both(s => fill(g.skin, .55, q => E(q, s * .121, .758, .026, .036))); }
    else {
      both(s => { fill('#ff5a4f', .55, q => E(q, s * .07, .712, .031, .026)); });
      both(s => fill('#e97b66', .55, q => E(q, s * .125, .758, .011, .02)));
      fill('#6d1420', .5, q => { q.moveTo(-.045, .690); q.quadraticCurveTo(0, .668, .045, .690); q.quadraticCurveTo(0, .648, -.045, .690); });
      fill('#fff', 0, q => { q.moveTo(-.036, .687); q.quadraticCurveTo(0, .672, .036, .687); q.quadraticCurveTo(0, .664, -.036, .687); });
      line('#d86a58', .5, .004, q => { q.moveTo(-.03, .660); q.quadraticCurveTo(0, .650, .03, .660); });
    }
    // Hat or hair.
    if (g.cap === 1) {
      fill('#f4eee0', .5, q => q.rect(-.22, .81, .44, .2)); fill(g.coat, 1, q => q.rect(-.13, .812, .26, .042)); line(g.trim, 1, .007, q => { q.moveTo(-.13, .857); q.lineTo(.13, .857); });
      line(g.trim, 1, .007, q => { q.moveTo(-.19, .905); q.quadraticCurveTo(0, .875, .19, .905); });
      if (!back) { fill(g.trim, 1, q => { for (let i = 0; i < 16; i++) { const r = i & 1 ? .02 : .046, a = i / 16 * TAU + .196; q.lineTo(Math.sin(a) * r, .915 + Math.cos(a) * r); } }); fill('#fff6d8', 1, q => E(q, 0, .915, .017, .017)); fill(g.coat, 1, q => E(q, 0, .915, .009, .009)); }
    } else if (g.cap === 0) { fill(g.hair, 1, q => { q.moveTo(-.2, 1); q.lineTo(.2, 1); q.lineTo(.2, .82); q.quadraticCurveTo(.02, .845, -.10, .79); q.lineTo(-.2, .79); }); for (let i = 0; i < 6; i++) line('#a65a24', 1, .004, q => { q.moveTo(-.1 + i * .03, .82 + i * .004); q.quadraticCurveTo(-.02 + i * .03, .87, .09 + i * .008, .885 + i * .005); }); }
    else { fill('#f3ead2', .3, q => q.rect(-.2, .806, .4, .24)); fill(g.trim, 1, q => { q.rect(-.2, .806, .4, .045); q.rect(-.018, .82, .036, .2); q.rect(-.06, .92, .12, .03); }); }
    const a = X.getImageData(0, 0, S, S), b = K.getImageData(0, 0, S, S).data; for (let i = 0; i < a.data.length; i += 4) a.data[i + 3] = b[i];
    return new Uint8Array(a.data.buffer);
  },
};

class Leader {
  constructor(regime) {
    this.g = regime; const cap = regime.cap, h = .0135;
    const P = [cutPattern({ sdf: LeaderPattern.sdf(cap), box: [-.45, 0, .45, 1.03], h, welds: LeaderPattern.welds(cap) })];
    const { ellipse: el, circle: ci, seg, box, smin } = S2, T = regime.tache;
    // 1 nose, 2 visor, 3 moustache, 4-5 epaulettes.
    P.push({ ...cutPattern({ sdf: (x, y) => el(x, y, 0, 0, .025, .024), box: [-.03, -.03, .03, .03], h: .0092 }), offset: [0, .732, .05] });
    P.push({ ...cutPattern({ sdf: (x, y) => cap === 1 ? Math.max(el(x, y, 0, .0, .122, .044), y - .004) : el(x, y, 0, 0, .02, .02), box: [-.13, -.07, .13, .02], h: .012 }), offset: [0, .822, .055] });
    P.push({ ...cutPattern({ sdf: (x, y) => { const ax = Math.abs(x); if (T === 1) return Math.min(smin(seg(ax, y, .018, 0, .062, -.012, .026, .020), seg(ax, y, .062, -.012, .112, .030, .019, .007), .02)); if (T === 2) return smin(el(x, y, 0, -.05, .07, .075), ci(ax, y, .04, 0, .025), .03); return el(x, y, 0, 0, .012, .008); }, box: [-.13, -.14, .13, .05], h: .0105 }), offset: [0, .706, .05] });
    for (const s of [-1, 1]) P.push({ ...cutPattern({ sdf: (x, y) => box(x * .96 + y * .28 * s, y * .96 - x * .28 * s, 0, 0, .068, .034, .026), box: [-.09, -.07, .09, .07], h: .0125 }), offset: [s * .182, .622, .04] });
    const f = this.foil = new Foil(P); this.h = h; this.pU = 1 / (.866 * h * h);
    // Attach the extras to the body sheet.
    const link = (part, px, py, bx, by, off, k = .5, side = -1) => { const a = f.near(px, py, side, part), b = f.near(bx, by, 1, 0); f.links.push({ a, b, off, k }); };
    link(1, 0, .732, 0, .734, .012, .7); link(1, -.015, .732, -.015, .734, .008, .5); link(1, .015, .732, .015, .734, .008, .5); link(1, 0, .745, 0, .747, .008, .5); link(1, 0, .72, 0, .722, .008, .5);
    if (cap === 1) for (let i = -4; i <= 4; i++) link(2, i * .024, .820, i * .024, .832, .010, .8, 0);
    if (T === 1) for (const x of [-.05, -.025, 0, .025, .05]) link(3, x, .702, x, .706, .012, .6);
    if (T === 2) for (const x of [-.045, 0, .045]) { link(3, x, .712, x, .712, .01, .6); link(3, x, .68, x, .682, .01, .3); }
    for (const [p, s] of [[4, -1], [5, 1]]) for (const [dx, dy] of [[0, 0], [-.03, 0], [.03, 0], [0, .018], [0, -.018]]) link(p, s * .182 + dx, .622 + dy, s * .176 + dx * .8, .612 + dy, .010, .6);
    // Particle groups the poser can pull on.
    const grp = (fn, part = 0) => { const o = []; for (let i = 0; i < f.n; i++) if (f.part[i] === part && fn(f.rest0[i * 2], f.rest0[i * 2 + 1])) o.push(i); return o; };
    this.hands = [grp((x, y) => Math.hypot(x + .39, y - .315) < .05), grp((x, y) => Math.hypot(x - .39, y - .315) < .05)];
    const pair = (x, y, r) => [-1, 1].map(s => grp((X, Y) => Math.hypot(X - s * x, Y - y) < r));
    this.head = grp((x, y) => y > .67 && y < .80 && Math.abs(x) < .13); this.hips = grp((x, y) => y > .24 && y < .34 && Math.abs(x) < .2);
    this.feet = pair(.105, .04, .06); this.hip2 = pair(.12, .29, .05); this.shoulders = pair(.155, .575, .045); this.ears = pair(.112, .75, .035); this.capTop = grp((x, y) => y > .86);
    this.p = 0; this.scale = 2; this.fat = 0; this.fatSet = -1; this.t = 0; this.pulse = 0; this.mode = 'heap';
    this.pose = { hl: [-.36, .36, .06], hr: [.36, .36, .06], head: [0, .75, 0] };
    f.collide = F0 => this._collide(F0);
    f.drag = 1.2; f.bend = .10;
  }

  _collide(f) {
    const { pos, prev, rough, n } = f, s = this.scale, soft = this.p < .5 ? .055 * (1 - this.p * 2) : 0;
    if (this.mode === 'fly') return;
    const w = 6.45 / s, oz = this.originZ || -2.6, z0 = (-1.1 - oz) / s, z1 = (.95 - oz) / s, lip = (1.35 - oz) / s, crowd = .25 / s;
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      const z = pos[k + 2], fl = z > lip ? crowd * Math.min(1, (z - lip) * 4) * -1 : 0, y0 = fl + rough[i] * soft;
      if (pos[k + 1] < y0) { pos[k + 1] = y0; const fr = z > lip ? .1 : .5; prev[k] += (pos[k] - prev[k]) * fr; prev[k + 2] += (pos[k + 2] - prev[k + 2]) * fr; }
      if (z > z0 && z < z1) { // inside the proscenium wall: slide back to the opening
        const x = pos[k], top = (6.3 + 3 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) * s / 6.6, 2.8)), .36) - .1) / s;
        if (x > w) pos[k] += (w - x) * .5; else if (x < -w) pos[k] += (-w - x) * .5;
        if (pos[k + 1] > top) pos[k + 1] += (top - pos[k + 1]) * .5;
      } else if (z <= z0) { const back = (-7.1 - oz) / s; if (z < back) pos[k + 2] = back; const side = 8.6 / s; if (pos[k] > side) pos[k] = side; else if (pos[k] < -side) pos[k] = -side; }
    }
  }

  // Lets the empty sheet fall in a heap, once, before the house opens.
  collapse(steps = 150) {
    const f = this.foil; this.p = 0; f.pressure = 0; f.gravity = 2.2; f.lift.fill(0); f.drag = 2.5; const r = rng(3);
    for (let i = 0; i < f.n; i++) { f.ext[i * 3] = (r() - .5) * 1.6; f.ext[i * 3 + 2] = (r() - .5) * 1.5 + Math.sin(f.rest0[i * 2 + 1] * 9) * 3.2; f.ext[i * 3 + 1] = 0; }
    for (let i = 0; i < steps; i++) { if (i === 40) f.ext.fill(0); f.step(1 / 60, 6); }
    f.ext.fill(0); f.skin();
  }

  // Pulls a group's centroid toward a target with a force, so the sheet still finds its own way there.
  _pull(ids, tx, ty, tz, k, damp = .12) {
    const { pos, prev, ext } = this.foil; let x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0;
    for (const i of ids) { const q = i * 3; x += pos[q]; y += pos[q + 1]; z += pos[q + 2]; vx += pos[q] - prev[q]; vy += pos[q + 1] - prev[q + 1]; vz += pos[q + 2] - prev[q + 2]; }
    const n = 1 / ids.length, d = damp / this.subdt, fx = (tx - x * n) * k - vx * n * d * Math.sqrt(k), fy = (ty - y * n) * k - vy * n * d * Math.sqrt(k), fz = (tz - z * n) * k - vz * n * d * Math.sqrt(k);
    for (const i of ids) { const q = i * 3; ext[q] += fx; ext[q + 1] += fy; ext[q + 2] += fz; }
    return [x * n, y * n, z * n];
  }

  // dt in seconds; `p` inflation 0..1.2; `pose` targets in balloon units. The solver only stays stable at a
  // constant substep, so slow frames get more substeps up to `max`, after which he simply moves in slow motion.
  update(dt, max = 10) {
    const h = this.subdt = 1 / 480, f = this.foil, p = this.p, S = this.scale; this.owed = Math.min((this.owed || 0) + dt, max * h); const n = Math.floor(this.owed / h); if (!n) return; this.owed -= n * h; this.t += dt;
    if (Math.abs(this.fat - this.fatSet) > .01) {
      this.fatSet = this.fat; const a = this.fat;
      f.grow((x, y, part) => part === 0 ? 1 + a * (.36 * Math.exp(-Math.pow((y - .43) / .115, 2)) * smooth(.25, .10, Math.abs(x)) + .12 * smooth(.62, .70, y) * smooth(.83, .78, y)) : 1 + a * .15);
    }
    f.pressure = this.pU * (Math.pow(p, 1.5) * 95 * (1 - .965 * (this.slack || 0)) + this.pulse * 26 * p);
    f.gravity = 2.4 / Math.pow(S / 2, .5); f.drag = mix(3, 1.1, clamp(p));
    f.ext.fill(0);
    const up = smooth(.12, .6, p), g = f.gravity;
    for (let i = 0; i < f.n; i++) f.lift[i] = g * up * (.9 + .9 * f.rest0[i * 2 + 1]);
    if (this.mode === 'stand') { // no skeleton, but shoulders, hips, ears and feet are each steered so he keeps facing the house
      const k = 60 * up, q = this.pose, w = 1 + .30 * this.fat, lean = q.head[2], bow = 1 - .5 * clamp((.755 - q.head[1]) / .4), T = y => mix(.1, y, up); let head = [0, 0, 0];
      [-1, 1].forEach((s, i) => {
        this._pull(this.feet[i], s * .11 * w, .035, 0, 60 + 220 * up); this._pull(this.hip2[i], s * .12 * w, T(.285), lean * .12, k * 1.2);
        this._pull(this.shoulders[i], s * .155 * w + q.head[0] * .45, T(mix(.40, .57, bow)), lean * .55 + (q.twist || 0) * s, k * 1.3);
        const e = this._pull(this.ears[i], s * .112 + q.head[0], T(q.head[1]), lean + (q.twist || 0) * s * .5, k * 1.5); head = V.mad(head, e, .5);
      });
      this._pull(this.capTop, q.head[0] * 1.1, T(q.head[1] + .15), lean * 1.12, k * .5); this.headAt = head;
      this._pull(this.hands[0], q.hl[0] * w, q.hl[1], q.hl[2], k * 2.4); this._pull(this.hands[1], q.hr[0] * w, q.hr[1], q.hr[2], k * 2.4);
    }
    if (this.mode === 'fly') { // loose in the air: no floor, a wind down his length, hips held at the centre
      f.gravity = 0; f.lift.fill(0); const w = this.wind || [0, 0, 0]; for (let i = 0; i < f.n; i++) { const q = i * 3, y = f.rest0[i * 2 + 1], fl = Math.sin(this.t * 24 + y * 11) * 7 * Math.abs(y - .45); f.ext[q] = w[0] + fl; f.ext[q + 1] = w[1] * (1.1 - y); f.ext[q + 2] = w[2] + fl * .6; }
      this._pull(this.hips, 0, .32, 0, 260); this._pull(this.head, 0, .72, 0, 60);
    }
    f.step(n * h, n);
    this.pulse *= Math.exp(-dt * 9);
  }

  tex() {
    const gl = GLX.gl; this.texId = gl.createTexture(); GLX.tex(5, gl.TEXTURE_2D_ARRAY, this.texId);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 12, gl.SRGB8_ALPHA8, 2048, 2048, 2);
    for (const i of [0, 1]) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 2048, 2048, 1, gl.RGBA, gl.UNSIGNED_BYTE, LeaderPattern.paint(this.g, 0, i));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (GLX.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, GLX.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
}
