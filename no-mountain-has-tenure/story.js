// What happens, and when. Fills in the scene description the engine draws.
'use strict';
const Story = (() => {
  const D = Math.PI / 180, DAWN_AZ = [0.80, -0.60];
  const dirOf = (el) => V.norm([DAWN_AZ[0] * Math.cos(el * D), Math.sin(el * D), DAWN_AZ[1] * Math.cos(el * D)]);

  const LOOKS = {
    night: { sunC: [0.52, 0.68, 1.02], zen: [0.0022, 0.0050, 0.017], hor: [0.011, 0.023, 0.054], glow: [0.026, 0.030, 0.048], ambU: [0.015, 0.027, 0.064], ambD: [0.007, 0.012, 0.028], stars: 1, fog: 0.030, cirrus: 0.25 },
    storm: { sunC: [0.030, 0.042, 0.070], zen: [0.0015, 0.003, 0.009], hor: [0.008, 0.014, 0.028], glow: [0.012, 0.012, 0.018], ambU: [0.012, 0.018, 0.036], ambD: [0.006, 0.009, 0.018], stars: 0.25, fog: 0.060, cirrus: 0.1 },
    first: { sunC: [0.10, 0.04, 0.025], zen: [0.007, 0.014, 0.046], hor: [0.040, 0.044, 0.085], glow: [0.34, 0.115, 0.060], ambU: [0.040, 0.058, 0.120], ambD: [0.030, 0.030, 0.052], stars: 0.55, fog: 0.032, cirrus: 0.6 },
    rise: { sunC: [3.7, 1.25, 0.37], zen: [0.020, 0.044, 0.135], hor: [0.15, 0.095, 0.125], glow: [1.10, 0.36, 0.115], ambU: [0.095, 0.130, 0.27], ambD: [0.16, 0.085, 0.085], stars: 0.0, fog: 0.022, cirrus: 1 },
    gold: { sunC: [3.7, 2.0, 0.86], zen: [0.045, 0.105, 0.28], hor: [0.29, 0.225, 0.23], glow: [1.05, 0.50, 0.21], ambU: [0.17, 0.24, 0.42], ambD: [0.26, 0.185, 0.165], stars: 0, fog: 0.021, cirrus: 1 },
    day: { sunC: [3.3, 2.15, 1.18], zen: [0.050, 0.130, 0.35], hor: [0.27, 0.31, 0.40], glow: [0.80, 0.47, 0.24], ambU: [0.14, 0.22, 0.42], ambD: [0.22, 0.20, 0.23], stars: 0, fog: 0.019, cirrus: 0.9 },
  };
  const mixLook = (a, b, t) => { const r = {}; for (const k in a) r[k] = typeof a[k] === 'number' ? lerp(a[k], b[k], t) : V.mix(a[k], b[k], t); return r; };

  // the herd: size, snow line, tree cover, rock, and what the survey called them
  const CAST = [
    { s: 1.00, snow: 1.13, trees: 0.98, tint: [1.00, 1.00, 1.00], name: 'The Old Grey', alt: '3 071' }, { s: 0.94, snow: 1.30, trees: 1.10, tint: [1.45, 0.86, 0.66], name: 'Red Roan', alt: '2 886' },
    { s: 1.10, snow: 0.84, trees: 0.60, tint: [0.80, 0.94, 1.10], name: 'Grey Mare', alt: '3 240' }, { s: 0.52, snow: 1.90, trees: 1.60, tint: [0.90, 1.02, 0.80], name: 'The Foal', alt: '1 418' },
    { s: 0.97, snow: 1.16, trees: 0.92, tint: [1.10, 0.98, 0.86], name: 'Dun Law', alt: '2 905' }, { s: 1.16, snow: 1.02, trees: 0.80, tint: [0.70, 0.72, 0.84], name: 'Black Shire', alt: '3 377' },
    { s: 0.90, snow: 1.42, trees: 1.22, tint: [1.55, 0.80, 0.52], name: 'Sorrel', alt: '2 512' }, { s: 1.04, snow: 0.70, trees: 0.40, tint: [0.92, 1.02, 1.14], name: 'Cheval Blanc', alt: '3 061' },
    { s: 0.98, snow: 1.22, trees: 1.05, tint: [0.96, 0.96, 0.92], name: 'Percheron', alt: '2 990' }, { s: 1.07, snow: 1.08, trees: 0.90, tint: [0.60, 0.60, 0.68], name: 'Night Mare', alt: '3 120' },
    { s: 0.86, snow: 1.30, trees: 1.12, tint: [1.15, 0.94, 0.78], name: 'Skewbald', alt: '2 433' }];
  const SLOT = [[0, 0], [-1.9, 1.75], [-2.4, -1.7], [-0.7, 1.15], [-0.8, -3.1], [-4.3, 0.5], [-1.2, 3.7], [-4.6, -2.7], [-4.2, 3.1], [1.0, -4.9], [-6.6, -0.6]];
  const BED = [[0, 0, 0], [-7.5, -5.5, 0.5], [6.8, -7.5, -0.35], [4.6, -3.4, 0.9], [-2.5, -11, 0.1], [15, -13, -0.6], [-13, -12, 0.8], [10.5, -16, 0.2], [-5, -20, -0.4], [22, -9, 0.5], [2, -25, 0.3]];
  // where each of them lies down again: x along the way in, z across, turned toward the village
  const NEST = [[-3.3, -0.7, 0.1], [-3.5, -4.3, -0.45], [-0.1, -5.7, -0.7], [-2.05, 0.62, 0.5], [3.3, -4.5, 2.4], [5.7, -1.3, 2.7], [4.6, 1.7, 2.3], [-1.2, -10.4, -0.5], [7.2, -5.6, 2.6], [3.4, -8.3, -0.8], [-6.6, -2.4, -0.3]];
  const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TG = 1.30, SPEED = 4.2, CLIMB = 38;

  const LINES = [[0.04, 'He had eleven doses, packed in straw.'], [0.21, 'The children were on the other side of the range.'], [0.40, 'It was serum. They make it in the blood of horses.'], [0.60, 'He slept an hour in the saddle.'], [0.765, 'He crossed the shoulder, then the crest.'], [0.905, 'Up there the rock was warm.']];

  const S = { t: 0, herd: [], shells: [], props: [], glows: [], splats: [], look: LOOKS.night, sun: V.norm([-0.38, 0.50, 0.78]), dawn: dirOf(-1.5), moon: [...V.norm([0.40, 0.185, -0.86]), 1], lamp: [0, 1, 0, 40], lampC: [0, 0, 0], vein: [0, 0, 0], wind: [-0.5, 0, 0.12], gust: 0.4, flow: [0, 0, 0], shafts: 0, cloudY: 0, exposure: 1, fade: 1, bloom: 0.10, eye: [0, 1, 6], at: [0, 0.6, 0], fov: 32, focus: [0, 0.5, 0], kick: [0, 0], cut: true };
  const MOON = V.norm([0.40, 0.185, -0.86]);
  let E, A, ui, mesh, path, spot, brow, phase, T, climb, hold, herdT, wakeT, waves, trauma, cam, orbit, shotI, shotT, awake, goal, nest, free, freeT, level, landed, lineI, crags, village, villagers, skySun, hero;
  const input = { x: 0, y: 0, down: false, moved: false, seen: false };
  const rnd = (a = 0, b = 1) => a + (b - a) * Math.random();
  const fwd = (yaw) => [Math.cos(yaw), -Math.sin(yaw)], side = (yaw) => [Math.sin(yaw), Math.cos(yaw)];
  const key = (ks, t) => { // piecewise smooth keys: [time, value...]
    if (t <= ks[0][0]) return ks[0].slice(1); for (let i = 0; i + 1 < ks.length; i++) if (t < ks[i + 1][0]) { const u = smooth(ks[i][0], ks[i + 1][0], t); return ks[i].slice(1).map((v, j) => typeof v === 'number' ? lerp(v, ks[i + 1][j + 1], u) : Array.isArray(v) ? V.mix(v, ks[i + 1][j + 1], u) : Horse.mix(v, ks[i + 1][j + 1], u)); }
    return ks[ks.length - 1].slice(1);
  };

  // ---- set dressing ------------------------------------------------------------------------------
  function meshes() {
    const coat = [0.30, 0.055, 0.035], dark = [0.03, 0.03, 0.04], skin = [0.36, 0.22, 0.16], wood = [0.16, 0.09, 0.05], straw = [0.42, 0.30, 0.12], wool = [0.40, 0.36, 0.28];
    const man = (k) => E.solid([
      { c: [0.13 * k, 0.20, 0.07], s: [0.12, 0.44, 0.11], col: dark, rot: [0, 0, 24 * k] }, { c: [-0.13 * k, 0.20, -0.07], s: [0.12, 0.44, 0.11], col: dark, rot: [0, 0, -24 * k] },
      { c: [0.03, 0.58, 0], s: [0.22, 0.44, 0.30], col: coat, rot: [0, 0, -9] }, { c: [0.10, 0.88, 0], s: [0.17, 0.18, 0.17], col: skin }, { c: [0.09, 0.98, 0], s: [0.21, 0.09, 0.21], col: wool },
      { c: [-0.19, 0.62, 0], s: [0.24, 0.40, 0.34], col: wood }, { c: [-0.19, 0.86, 0], s: [0.22, 0.07, 0.30], col: straw },
      { c: [0.20, 0.60, 0.19], s: [0.30, 0.09, 0.09], col: coat, rot: [0, 0, 14] }, { c: [0.37, 0.50, 0.20], s: [0.11, 0.16, 0.11], col: [1, 0.62, 0.22], em: 9 },
      { c: [0.26, 0.42, -0.20], s: [0.035, 0.95, 0.035], col: wood, rot: [0, 0, -8] }, { c: [0.10, 0.62, -0.18], s: [0.26, 0.09, 0.09], col: coat, rot: [0, 0, -12] }]);
    const house = (c, r, em, big = 1) => [{ c: [c[0], c[1] + 0.022 * big, c[2]], s: [0.052 * big, 0.050 * big, 0.040 * big], col: [0.20, 0.13, 0.09], rot: [0, r, 0] }, { c: [c[0], c[1] + 0.062 * big, c[2]], s: [0.064 * big, 0.034 * big, 0.056 * big], col: [0.66, 0.70, 0.78], rot: [0, r, 0], roof: true },
      ...(em ? [-1, 1].map((k) => ({ c: [c[0] + 0.012 * k * big * Math.cos(r * D), c[1] + 0.024 * big, c[2] - 0.012 * k * big * Math.sin(r * D)], s: [0.010 * big, 0.013 * big, 0.0415 * big], col: [1, 0.55, 0.18], em, rot: [0, r, 0] })) : [])];
    const hut = E.solid(house([0, 0, 0], 12, 6, 0.9)), cross = E.solid([{ c: [0, 0.045, 0], s: [0.006, 0.09, 0.006], col: wood }, { c: [0, 0.066, 0], s: [0.006, 0.006, 0.040], col: wood }]);
    // the village: rings of roofs round a church, on whatever ground the hill gives them
    const parts = [], lights = []; let sd = 11; const R = () => (sd = (sd * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 58; i++) {
      const a = i * 2.399 + R() * 0.3, r = 0.10 + 0.075 * Math.sqrt(i) + R() * 0.02, x = 0.15 + Math.cos(a) * r * 1.25, z = Math.sin(a) * r, y = E.height(2, x, z) - 0.004;
      if (y < 0.16) continue; const lit = R() < 0.62; parts.push(...house([x, y, z], R() * 180, lit ? 4 : 0, 0.75 + R() * 0.35)); if (lit) lights.push([x, y + 0.02, z]);
    }
    const y0 = E.height(2, 0.15, 0);
    parts.push(...house([0.15, y0, 0], 90, 5, 1.5), { c: [0.15, y0 + 0.09, -0.055], s: [0.034, 0.18, 0.034], col: [0.62, 0.60, 0.56] }, { c: [0.15, y0 + 0.225, -0.055], s: [0.040, 0.10, 0.040], col: [0.10, 0.12, 0.14], roof: true });
    lights.push([0.15, y0 + 0.05, 0.03]);
    return { man: [man(1), man(-1)], hut, cross, village: E.solid(parts), lights };
  }
  const place = (p, yaw, s, up) => { const c = Math.cos(yaw) * s, d = Math.sin(yaw) * s; return new Float32Array([c, 0, -d, 0, 0, s, 0, 0, d, 0, c, 0, p[0], p[1], p[2], 1]); };
  const onBone = (i, name, rest, s) => { const o = i * Horse.NB * 12 + 12 * Horse.B[name], m = E.bones, k = s, p = Horse.at(m, i * Horse.NB * 12, name, rest); return new Float32Array([m[o] * k, m[o + 4] * k, m[o + 8] * k, 0, m[o + 1] * k, m[o + 5] * k, m[o + 9] * k, 0, m[o + 2] * k, m[o + 6] * k, m[o + 10] * k, 0, ...p, 1]); };

  function init(engine, audio, hooks) {
    E = engine; A = audio; ui = hooks; mesh = meshes();
    // the way up: along the spine of the lying animal, tail to brow
    brow = Horse.at(E.lieM, 0, 'head', [1.135, 2.035, 0]); path = [];
    for (let i = 0; i <= 160; i++) {
      const x = lerp(-1.45, brow[0], i / 160), r = 0.16 * smooth(brow[0], brow[0] - 0.4, x); let bz = 0, bh = -9;
      for (let z = -r; z <= r; z += 0.012) { const h = E.height(0, x, z) - Math.abs(z) * 0.25; if (h > bh) { bh = h; bz = z; } }
      path.push([x, 0, bz]);
    }
    for (let k = 0; k < 6; k++) for (let i = 1; i < 160; i++) path[i][2] = (path[i - 1][2] + 2 * path[i][2] + path[i + 1][2]) / 4;
    for (const p of path) { p[2] += 0.030 * smooth(1.0, 0.7, p[0]) + 0.57 * smooth(-0.70, -1.45, p[0]); p[1] = E.height(0, p[0], p[2]); } // he comes out of the cloud on the near side
    const pick = (a, b, sg) => { let m = 0; path.forEach((p, i) => { if (p[0] > a && p[0] < b && (!m || sg * p[1] > sg * path[m][1])) m = i; }); return m; };
    const roofOf = (x, z) => { const m = E.meshes[0]; let y = 0; for (let v = 0; v < m.nv; v++) if (Math.abs(m.pos[3 * v] - x) < 0.018 && Math.abs(m.pos[3 * v + 2] - z) < 0.018) y = Math.max(y, m.pos[3 * v + 1]); return [x, y - 0.006, z]; };
    spot = { hutR: roofOf(0.03, 0.02), crossR: roofOf(-0.52, 0), hut: pick(-0.3, 0.32, -1), cross: pick(-0.95, -0.35, 1) };
    reset();
  }
  const along = (u) => { const f = clamp(u) * 159.999, i = f | 0; return V.mix(path[i], path[i + 1], f - i); };

  function shellOf(a, x, z, yaw) { return { x, z, yaw, s: a.s, seed: a.seed, snow: a.snow, tint: a.tint, collapse: 0, kind: 0, lift: 0, owner: a.i }; }
  function reset() {
    S.herd = CAST.map((c, i) => ({ ...c, i, seed: i * 1.37 + 0.2, x: BED[i][0], y: 0, z: BED[i][1], yaw: BED[i][2], show: i === 0, pose: Horse.LIE, emit: [0, 0, 0, 0], hoof: [0, 0, 0, 0], vein: i ? 0 : 1, eye: -0.02, wake: 0, gaze: 0, ph: (i * 0.37) % 1, sp: 0, air: null, state: 'asleep', since: 0, run: 0, wk: rnd() }));
    hero = S.herd[0]; S.shells = S.herd.map((a) => (a.shell = shellOf(a, a.x, a.z, a.yaw)));
    crags = []; for (let i = 0; i < 9; i++) { const q = { x: [-10, 12, -18, 26, -24, 8, 32, -6, 18][i], z: [-9.5, -5.5, -19, -20, -7, -11.5, -12, -15.5, -24][i], yaw: i * 1.9, s: 0.9 + (i * 0.37 % 0.8), seed: 5.1 * i + 3, snow: 1.0 + (i % 3) * 0.12, tint: CAST[(i * 3) % 11].tint, collapse: 0, kind: 1, lift: 0 }; crags.push(q); S.shells.push(q); }
    phase = 'title'; T = 0; climb = 0; hold = 0; herdT = 0; wakeT = 0; waves = []; trauma = 0; awake = 1; goal = null; nest = null; free = false; freeT = 0; level = 0; landed = 9; lineI = 0; village = null; shotI = 0; shotT = 0;
    orbit = { az: 0, el: 0, vaz: 0, vel: 0, zoom: 1 }; cam = null; skySun = 'moon';
    Object.assign(S, { splats: [], look: LOOKS.night, sun: MOON, dawn: dirOf(-2), vein: [0, 0, 0], wind: [-0.55, 0.02, 0.16], gust: 0.35, flow: [0, 0, 0], shafts: 0.5, cloudY: -0.10, exposure: 1.25, fade: 0, bloom: 0.14, cut: true });
    S.moon[3] = 1;
    ui.phase('title');
  }
  const enter = (p) => { phase = p; T = 0; ui.phase(p); };

  // ---- things that happen --------------------------------------------------------------------------
  const wave = (x, z, r0, r1, life, h, flash, ring) => { if (waves.length < 250) waves.push({ x, z, r0, r1, life, h, flash, ring, t: 0 }); };
  function footfall(a, leg, big = 0) {
    const n = ['hoofL', 'hoofR', 'hhooL', 'hhooR'][leg], p = Horse.at(E.bones, a.i * Horse.NB * 12, n, [leg < 2 ? 0.52 : -0.665, 0.03, (leg & 1 ? -1 : 1) * 0.145]);
    a.hoof[leg] = 1; const s = a.s, d = Math.hypot(p[0] - hero.x, p[2] - hero.z);
    wave(p[0], p[2], 0.25 * s, (1.5 + big * 2) * s, 1.5 + big, 0.10 * s, (a.i ? 0.35 : 0.8) + big, 0.30 * s * (1 + big));
    if (d < 9) A.hoof((a.i ? 0.35 : 1) * s, clamp((p[0] - S.eye[0]) / 6, -1, 1), a.i, leg);
    if (!a.i) trauma = Math.min(1, trauma + 0.10);
  }
  function leap(a, lv) {
    if (a.air || a.state !== 'run') return; const d = ((0.34 - a.ph) % 1 + 1) % 1; // land on the forefeet
    a.air = { t: 0, T: 2.1 + 0.45 * lv, H: [1.7, 3.0, 4.8][lv] * (a.i ? rnd(0.85, 1.1) : 1), p0: a.ph, dp: d < 0.4 ? d + 1 : d, lv };
    if (!a.i) { A.leap(lv); for (const b of S.herd) if (b.i && b.state === 'run') b.jumpIn = 0.12 + Math.max(0, -SLOT[b.i][0]) * 0.13 + rnd(0, 0.28), b.jumpLv = lv; }
  }
  const LEAP_A = Horse.mix(Horse.LEAP, Horse.LEAP, 0), LEAP_B = Object.assign({}, Horse.LEAP, { pitch: -11, flex: -4, n1: -8, n2: -2, hd: 4, t1: -30, FL: [40, -24, 60, 56, 45, 30], FR: [38, -34, 72, 16, -10, -20], HL: [60, -80, -30, -85, -95], HR: [66, -78, -20, -75, -90] });
  LEAP_A.pitch = 15;

  // One animal on the move: phase, footfalls, flight.
  function gait(a, dt) {
    let q;
    const rate = clamp(0.62 + 0.38 * a.sp / (SPEED * a.s), 0.5, 1.5) / Math.sqrt(a.s) / TG, was = a.ph;
    if (a.air) {
      const f = a.air; f.t += dt; const u = Math.min(1, f.t / f.T); a.y = f.H * 4 * u * (1 - u); a.ph = f.p0 + f.dp * u;
      const L = Horse.mix(LEAP_A, LEAP_B, smooth(0.30, 0.88, u)), w = smooth(0, 0.16, u) * (1 - smooth(0.84, 1, u)); q = Horse.mix(Horse.gallop(a.ph), L, w);
      if (u >= 1) { a.y = 0; a.air = null; const big = a.i ? 0.5 + 0.2 * f.lv : 1.2 + 0.7 * f.lv; footfall(a, 0, big); footfall(a, 1, big); if (!a.i) { wave(a.x + 0.4, a.z, 0.5, 5.5 + 2.5 * f.lv, 2.6, 0.22, 1.2 + 0.6 * f.lv, 0.55 + 0.18 * f.lv); trauma = 1; landed = 0; A.land(f.lv); } }
    } else {
      a.ph += rate * dt * smooth(0, 0.15, a.run); q = Horse.gallop(a.ph);
      if (a.run > 0.6) ['FL', 'FR', 'HL', 'HR'].forEach((n, leg) => { const L = Horse.LAG[n] + 0.05; if (Math.floor(a.ph - L) > Math.floor(was - L)) footfall(a, leg); });
    }
    const near = a.run < 1 ? Horse.mix(Horse.STAND, q, smooth(0, 1, a.run)) : q;
    near.roll += clamp((a.lean || 0) * 14, -9, 9); near.nyaw = clamp((a.lean || 0) * 40, -22, 22); near.tyaw = Math.sin(S.t * 1.7 + a.wk * 9) * 8;
    a.pose = near;
  }
  const WAKE = [[0, Horse.LIE], [0.35, Horse.LIE], [1.3, Horse.PROP], [2.15, Horse.STAND]];

  function rouse(a) { if (a.state !== 'asleep') return; a.state = 'waking'; a.since = 0; a.show = true; a.eye = 0; awake++; wakeT = 0; A.wake(a.s); wave(a.x, a.z, 0.8, 4.5 * a.s, 3, 0.30, 0.5, 0.4); ui.count(awake); }

  function follower(a, dt) {
    a.since += dt;
    if (a.state === 'waking') {
      const t = a.since; a.shell.collapse = smooth(0, 1.5, t) * 1.0 + (t > 1.7 ? 1 : 0); a.pose = key(WAKE, t)[0]; a.x = a.shell.x; a.z = a.shell.z; a.eye = smooth(0.2, 1, t); a.wake = 0.5; a.emit[2] = 0.55 * smooth(0, 0.4, t) * (1 - smooth(1.6, 3.2, t));
      if (t > 2.1) { a.state = 'run'; a.run = 0; a.sp = 0; a.shell.collapse = 1; }
      a.emit[0] = 0.1; a.emit[1] = 0.1; return;
    }
    if (a.state !== 'run' && a.state !== 'halt') return;
    const [fx, fz] = fwd(hero.yaw), [sx, sz] = side(hero.yaw), sl = SLOT[a.i], n = S.t * 0.13 + a.wk * 20;
    let tx = hero.x + fx * (sl[0] + Math.sin(n) * 0.7) + sx * (sl[1] + Math.cos(n * 1.3) * 0.5), tz = hero.z + fz * (sl[0] + Math.sin(n) * 0.7) + sz * (sl[1] + Math.cos(n * 1.3) * 0.5), vx, vz;
    if (nest) {
      const p = nest[a.i], dx = p[0] - a.x, dz = p[1] - a.z, d = Math.hypot(dx, dz), v = Math.min(SPEED * 1.15, d * 0.9 + 0.12); vx = dx / (d + 1e-4) * v; vz = dz / (d + 1e-4) * v;
      if (d < 1.6) a.run = Math.max(0, a.run - dt * 0.55); if (d < 0.25) { a.state = 'halt'; a.sp = 0; vx = vz = 0; }
    } else {
      a.run = Math.min(1, a.run + dt * 0.9); const ex = tx - a.x, ez = tz - a.z, d = Math.hypot(ex, ez), k = Math.min(2.6, d * 0.8) / (d + 1e-4); vx = (fx * hero.sp + ex * k) * smooth(0, 1, a.run); vz = (fz * hero.sp + ez * k) * smooth(0, 1, a.run);
    }
    for (const b of S.herd) { if (b === a || !b.show) continue; const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz), m = 1.05 * (a.s + b.s) * 0.75; if (d < m && a.state === 'run') { const k = (m - d) * 1.8 / (d + 1e-3); vx += dx * k * 0.5; vz += dz * k; } }
    if (!nest && a.state === 'run') { const dx = a.x - S.eye[0], dz = a.z - S.eye[2], d = Math.hypot(dx, dz), m = 1.1 + 1.2 * a.s; if (d < m) { const k = (m - d) * 3 / (d + 1e-3); vx += dx * k; vz += dz * k; } } // and nobody walks into the lens
    if (a.state === 'run') { a.x += vx * dt; a.z += vz * dt; const sp = Math.hypot(vx, vz); a.sp += (sp - a.sp) * Math.min(1, dt * 3); if (sp > 0.5) { let dy = Math.atan2(-vz, vx) - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.yaw += dy * Math.min(1, dt * 2.2); a.lean = lerp(a.lean || 0, dy, Math.min(1, dt * 2)); } }
    if (a.jumpIn !== undefined) { a.jumpIn -= dt; if (a.jumpIn < 0) { leap(a, a.jumpLv); a.jumpIn = undefined; } }
    if (a.state === 'halt') { let dy = nest[a.i][2] - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.yaw += dy * Math.min(1, dt * 1.2); a.run = Math.max(0, a.run - dt); }
    gait(a, dt); settle(a, dt);
    const g = a.run; a.emit[0] = lerp(0.10, 0.65, g); a.emit[1] = lerp(0.08, 0.45, g); a.emit[2] = Math.max(0.010 * g, a.emit[2] - dt * 0.4); a.emit[3] = 0.5; a.eye = blink(a);
  }
  const blink = (a) => { const b = (S.t * 0.23 + a.wk * 7) % 1; return b > 0.965 ? Math.abs((b - 0.9825) / 0.0175) : 1; };

  // Lying back down, and the snow and rock closing over it.
  function settle(a, dt) {
    if (a.bed === undefined) return; a.bed += dt; const t = a.bed;
    if (t > 0) { a.pose = Horse.mix(a.pose, key([[0, Horse.STAND], [2.2, Horse.PROP], [4.4, Horse.LIE]], t)[0], smooth(0, 0.6, t)); a.eye = Math.min(a.eye, 1 - smooth(4, 6, t)); }
    if (t > 4.2) { const q = a.shell; q.x = a.x; q.z = a.z; q.yaw = a.yaw; q.lift = 0; if (!S.shells.includes(q)) S.shells.push(q); q.collapse = 0.98 * (1 - smooth(4.2, 9.5, t)); a.emit[2] = 0.35 * smooth(4, 5, t) * (1 - smooth(8, 10, t)); a.emit[0] = a.emit[1] = 0.12; if (t < 4.3) wave(a.x, a.z, 0.6, 3.6, 3, 0.2, 0, 0.3); if (t > 10.5 && a.i) a.show = false; }
  }

  // ---- the hero ------------------------------------------------------------------------------------
  function steer(dt) {
    let want = 0;
    if (goal) want = Math.atan2(-(goal[1] - hero.z), goal[0] - hero.x);
    else if (input.seen) { const F = V.norm([S.at[0] - S.eye[0], 0, S.at[2] - S.eye[2]]), R = [-F[2], 0, F[0]], kx = input.x * 1.2, ky = input.y + 0.05, x = R[0] * kx + F[0] * ky, z = R[2] * kx + F[2] * ky, m = Math.hypot(x, z); if (m > 0.12) want = clamp(Math.atan2(-z, x), -0.85, 0.85) * smooth(0.12, 0.6, m); }
    want += (input.keyX || 0) * -0.7; const d = clamp(want - hero.yaw, -0.6, 0.6); hero.yaw += d * dt * 0.75; hero.lean = lerp(hero.lean || 0, d, dt * 2);
  }
  function runHero(dt) {
    if (hero.up !== undefined) { // from sleep, without the ceremony this time
      const t = hero.up += dt; hero.shell.collapse = smooth(0, 1.5, t) + (t > 1.7 ? 1 : 0); hero.pose = key(WAKE, t)[0]; hero.eye = smooth(0.2, 1, t); hero.emit = [0.1, 0.1, 0.55 * smooth(0, 0.4, t) * (1 - smooth(1.6, 2.1, t)), 0]; hero.sp = 0;
      if (t > 2.1) hero.up = undefined; return;
    }
    const top = SPEED * (hero.air ? 1.12 : 1); let want = top;
    if (nest) { const d = Math.hypot(nest[0][0] - hero.x, nest[0][1] - hero.z); want = Math.min(top, d * 0.95); if (d < 1.8) hero.run = Math.max(0, hero.run - dt * 0.5); if (d < 0.2) { want = 0; } }
    else hero.run = Math.min(1, hero.run + dt * 0.7);
    hero.sp += (want * smooth(0, 0.8, hero.run) - hero.sp) * Math.min(1, dt * 1.6);
    if (!nest || Math.hypot(nest[0][0] - hero.x, nest[0][1] - hero.z) > 0.9) steer(dt); else { hero.yaw += (nest[0][2] - hero.yaw) * dt; hero.lean = (hero.lean || 0) * (1 - dt * 2); }
    const [fx, fz] = fwd(hero.yaw); hero.x += fx * hero.sp * dt; hero.z += fz * hero.sp * dt; landed += dt;
    gait(hero, dt); settle(hero, dt); hero.eye = Math.min(hero.bed > 4 ? hero.eye : 1, blink(hero));
    const g = hero.run; hero.emit = [lerp(0.12, 0.75, g), lerp(0.10, 0.50, g), Math.max(hero.bed > 4 ? hero.emit[2] : 0.012 * g, hero.emit[2] - dt * 0.4), 0.55];
  }
  // what lies ahead: sleepers one at a time, crags off to the sides
  function road(dt) {
    const [fx, fz] = fwd(hero.yaw), [sx, sz] = side(hero.yaw), rel = (q) => [(q.x - hero.x) * fx + (q.z - hero.z) * fz, (q.x - hero.x) * sx + (q.z - hero.z) * sz];
    herdT += dt; wakeT += dt;
    for (const a of S.herd) {
      if (a.state !== 'asleep') continue; const q = a.shell, [f, l] = rel(q); q.lift = Math.min(0, q.lift + dt * 0.62);
      if (f < 4.2 && f > -4 && Math.abs(l) < 9 && wakeT > 2.6) rouse(a);
      else if (f < -9 || Math.abs(l) > 30) q.parked = true;
      if (q.parked && !nest && herdT > 4.0) { herdT = 0; q.parked = false; const L = (S.eye[0] - hero.x) * sx + (S.eye[2] - hero.z) * sz > 0 ? -1 : 1, d = 22, // across from the camera
         o = L * rnd(2.6, 5.2); q.x = hero.x + fx * d + sx * o; q.z = hero.z + fz * d + sz * o; q.yaw = hero.yaw + rnd(-0.5, 0.5); q.lift = -1.7; q.collapse = 0; }
    }
    for (const q of crags) { const [f, l] = rel(q), close = Math.hypot(S.eye[0] - q.x, S.eye[2] - q.z) < 2.4 * q.s || S.herd.some((a) => a.show && Math.hypot(a.x + fx * 1.6 - q.x, a.z + fz * 1.6 - q.z) < 1.9 + 1.5 * q.s); q.lift = close ? Math.max(-3, q.lift - dt * 1.5) : Math.min(0, q.lift + dt * 0.5); /* rock that is in the way ducks */ if (f < -13 || Math.abs(l) > 34) { if (goal && !free) { q.lift = -3; continue; } const d = rnd(26, 40), o = (Math.random() < 0.5 ? -1 : 1) * rnd(8.5, 20); q.x = hero.x + fx * d + sx * o; q.z = hero.z + fz * d + sz * o; q.lift = -2.0; q.s = rnd(0.7, 1.7); q.yaw = rnd(0, 6.3); } }
  }

  // ---- camera --------------------------------------------------------------------------------------
  // [azimuth, elevation, distance, target ahead/up/side of the animal, lens]
  const SHOTS = [[-16, 4, 5.4, [0.15, 1.0, 0], 33, 9], [-64, 9, 5.0, [0.5, 1.1, 0], 40, 9], [40, 1, 4.3, [-0.2, 0.95, 0], 36, 8], [-34, 24, 12.5, [-1.6, 0.6, 0], 34, 9], [56, 9, 1.35, [1.20, 1.74, 0], 36, 8], [-8, 1, 2.9, [0.2, 0.62, 0], 38, 7], [-48, 3, 7.5, [-0.8, 1.0, 0], 30, 9], [-100, 11, 8.5, [-1.0, 0.9, 0], 40, 8]];
  const tall = () => 1 + 1.3 * Math.max(0, 1 - innerWidth / innerHeight); // step back for a narrow window
  function camera(dt) {
    let g; const h = hero, [fx, fz] = fwd(h.yaw), [sx, sz] = side(h.yaw), rel = (f, u, s) => [h.x + fx * f + sx * s, h.y * 0.96 + u, h.z + fz * f + sz * s];
    let tau = 0.9, yaw = h.yaw / D;
    if (phase === 'title') { g = { az: -9 + Math.sin(S.t * 0.05) * 3, el: 1.8, r: 6.1, at: [0.0, 0.98, 0], fov: 33 }; }
    else if (phase === 'climb') { const p = climber.p, k = key([[0, -9, 1.8, 6.1, 1, 33], [0.08, -26, 7, 2.6, 0, 34], [0.26, 6, 12, 2.0, 0, 34], [0.44, 26, 5, 1.7, 0, 36], [0.62, -24, 3, 1.45, 0, 38], [0.78, -50, 5, 1.8, 0, 40], [0.90, 24, 10, 1.25, 0, 36], [1, 78, 13, 0.95, 0, 34]], climb); g = { az: k[0], el: k[1], r: k[2], at: V.mix([p[0] + 0.05, p[1] + 0.05, p[2]], [0.0, 0.98, 0], k[3]), fov: k[4] }; tau = 1.3; }
    else if (phase === 'dark') { const p = climber.p; g = { az: 86 - T * 0.8, el: 13 - T * 0.4, r: 0.92 - T * 0.03, at: [p[0], p[1] - 0.02 - 0.06 * smooth(5, 9, T), p[2]], fov: 34 }; tau = 1.2; }
    else if (phase === 'eye' && T < 1.7) { const p = climber.p; g = { az: 77, el: 8, r: 0.66, at: [p[0], p[1] - 0.08, p[2]], fov: 34 }; tau = 1.2; } // stand clear until the snow is off his face
    else if (phase === 'eye') { const e = Horse.at(E.bones, 0, 'head', [Horse.EYE[0], Horse.EYE[1], Horse.EYE[2]]); g = { az: key([[1.7, 40], [4, 12], [9, 4]], T)[0], el: 3, r: key([[1.7, 0.50], [3.8, 0.24], [6.8, 0.20], [10.4, 0.27]], T)[0], at: e, fov: 32 }; tau = 0.55; }
    else if (phase === 'rise') { const k = key([[0, 4, 3, 0.30, [1.1, 0.60, 0], 32], [0.5, 8, 5, 0.40, [1.1, 0.62, 0], 34], [2.7, 26, 6, 4.0, [0.55, 0.75, 0], 38], [5.8, 34, 1, 4.6, [0.3, 0.95, 0], 40], [9, 18, 1, 4.9, [0.25, 1.05, 0], 38], [11, -20, 0, 5.4, [0.2, 1.35, 0], 40], [14.5, -44, 1, 5.8, [0.15, 1.5, 0], 40], [17, -30, 4, 6.0, [0.3, 1.1, 0], 38]], T); g = { az: k[0], el: k[1], r: k[2], at: rel(...k[3]), fov: k[4] }; tau = 0.7; }
    else {
      shotT += dt; const s = SHOTS[shotI % SHOTS.length]; if (shotT > s[5] && !nest) { shotT = 0; shotI++; }
      g = { az: s[0] + yaw + Math.sin(S.t * 0.21) * 4, el: s[1], r: s[2] * (h.air ? 1.28 : 1), at: rel(...s[3]), fov: s[4] }; tau = 1.35;
      if (nest) { // round to the sun side of the village, and stay
        const u = smooth(2, 16, T), v = smooth(19, 39, T), w = village; let turn = (-34 - g.az) % 360; if (turn > 180) turn -= 360; if (turn < -180) turn += 360;
        g = { az: g.az + turn * u, el: lerp(g.el, 6.0, v), r: lerp(lerp(g.r, 7.0, u), 7.4, v), at: V.mix(g.at, [lerp(h.x, w.x, 0.45 + 0.45 * v), 0.62 + 0.42 * v, lerp(h.z, w.z, 0.45 + 0.45 * v)], u), fov: 37 }; tau = 1.8;
      }
    }
    const base = [h.x, h.y * 0.96, h.z];
    if (!cam) cam = { az: g.az, el: g.el, r: g.r, off: V.sub(g.at, base), fov: g.fov };
    const k = 1 - Math.exp(-dt / tau); let da = (g.az - cam.az) % 360; if (da > 180) da -= 360; if (da < -180) da += 360;
    cam.az += da * k; cam.el += (g.el - cam.el) * k; cam.r *= Math.pow(g.r / cam.r, k); cam.off = V.mix(cam.off, V.sub(g.at, base), k); cam.fov += (g.fov - cam.fov) * k;
    orbit.az += orbit.vaz * dt; orbit.el = clamp(orbit.el + orbit.vel * dt, -30, 60); if (!input.down) { orbit.vaz *= Math.exp(-dt * 2.5); orbit.vel *= Math.exp(-dt * 2.5); const b = Math.exp(-dt * (S.t - (input.dragT ?? -9) > 5 ? 0.35 : 0)); orbit.az *= b; orbit.el *= b; orbit.zoom = lerp(1, orbit.zoom, b); }
    const calm = phase === 'run' || phase === 'home' ? 0.6 : 1.6, az = (cam.az + orbit.az + input.sx * -calm * 2) * D, el = clamp(cam.el + orbit.el + input.sy * calm, -4, 80) * D, r = cam.r * orbit.zoom * (phase === 'climb' || phase === 'dark' || phase === 'eye' ? 1 : tall());
    S.at = V.add(base, cam.off); S.fov = cam.fov * (innerWidth < innerHeight ? 1.3 : 1); S.eye = [S.at[0] + r * Math.sin(az) * Math.cos(el), S.at[1] + r * Math.sin(el), S.at[2] + r * Math.cos(az) * Math.cos(el)];
    if (phase !== 'climb' && phase !== 'dark' && phase !== 'eye') S.eye[1] = Math.max(S.eye[1], 0.44 + S.cloudY);
    S.near = clamp(r * 0.08, 0.008, 0.08);
    trauma = Math.max(0, trauma - dt * 1.1); const q = STILL ? 0 : trauma * trauma * 0.010, n = S.t * 23; S.kick = [q * Math.sin(n * 1.13), q * Math.sin(n * 1.71 + 2)];
  }

  // ---- light ---------------------------------------------------------------------------------------
  function light(dt) {
    let L = LOOKS.night, el = -2, sun = 1, who = skySun;
    if (phase === 'dark') L = mixLook(LOOKS.night, LOOKS.storm, smooth(0, 3, T));
    else if (phase === 'eye') { L = mixLook(LOOKS.storm, LOOKS.first, smooth(1, 7, T)); el = -1.5; sun = Math.abs(1 - smooth(0, 1, T) * 2) * (T < 0.5 ? 1 : smooth(3, 8, T)); if (T > 0.5) who = 'sun'; }
    else if (phase === 'rise') { L = mixLook(LOOKS.first, LOOKS.rise, smooth(3, 13, T)); el = lerp(-1.5, 3.4, smooth(3, 15, T)); who = 'sun'; }
    else if (phase === 'run') { const u = free ? 0 : smooth(10, 70, T); L = mixLook(LOOKS.rise, LOOKS.gold, u); el = lerp(3.4, 8.5, u); who = 'sun'; }
    else if (phase === 'home' || phase === 'end') { const u = phase === 'end' ? 1 : smooth(6, 30, T); L = mixLook(LOOKS.gold, LOOKS.day, u * 0.55); el = lerp(8.5, 10.5, u); who = 'sun'; }
    if (free) { // round the clock, for as long as anyone is watching
      const c = (freeT / 170) % 1; const ks = [[0, 'day'], [0.16, 'gold'], [0.30, 'rise'], [0.40, 'first'], [0.50, 'night'], [0.72, 'night'], [0.82, 'first'], [0.92, 'rise'], [1, 'day']]; let i = 0; while (ks[i + 1][0] < c) i++;
      L = mixLook(LOOKS[ks[i][1]], LOOKS[ks[i + 1][1]], smooth(ks[i][0], ks[i + 1][0], c)); el = c < 0.45 ? lerp(10.5, -1.5, smooth(0, 0.40, c)) : lerp(-1.5, 10.5, smooth(0.80, 1, c)); who = c > 0.42 && c < 0.80 ? 'moon' : 'sun'; sun = Math.min(smooth(0, 0.03, Math.abs(c - 0.42)), smooth(0, 0.03, Math.abs(c - 0.80)));
    }
    skySun = who; S.dawn = dirOf(el); S.sun = who === 'moon' ? MOON : dirOf(Math.max(el, 1.2)); S.look = sun < 1 ? { ...L, sunC: V.mul(L.sunC, sun) } : L;
    S.moon[3] = lerp(S.moon[3], who === 'moon' && phase !== 'dark' ? 1 : phase === 'dark' ? 0.25 : 0, Math.min(1, dt * 0.8));
    const bright = smooth(0.4, 2, L.sunC[0]); S.exposure = lerp(phase === 'eye' ? 1.5 : 1.35, 0.98, bright); S.bloom = lerp(0.15, 0.085, bright); S.shafts = lerp(0.35, 1, bright) * (phase === 'home' || phase === 'end' ? lerp(1, 0.4, smooth(6, 26, T)) : 1); if (nest) S.exposure *= lerp(1, 0.80, smooth(8, 28, T));
  }

  // ---- the man with the box --------------------------------------------------------------------------
  const climber = { p: [0, 0, 0], m: null, lamp: 1 };
  function carry(dt) {
    const c = climber, u = climb, breath = Math.sin(S.t * (phase === 'title' || phase === 'climb' ? 0.9 : 1.1)) * 0.006 * (phase === 'title' ? 0.4 : 1) * smooth(0.0, 0.8, climb + 0.15);
    hero.shell && phase !== 'home' && (hero.shell.lift = hero.shell.collapse < 1 ? breath : 0);
    const loose = phase === 'rise' || phase === 'eye' ? smooth(0.0, 1.0, phase === 'rise' ? 1 : (T - 0.2) / 1.5) : phase === 'title' || phase === 'climb' || phase === 'dark' ? 0 : 1;
    const a = along(u), b = along(Math.min(1, u + 0.01)), yaw = u > 0.992 ? 0 : Math.atan2(-(b[2] - a[2]), b[0] - a[0]), bob = hold > 0.05 && phase === 'climb' ? Math.abs(Math.sin(climb * 420)) * 0.0016 : 0;
    const P0 = [a[0], a[1] + breath + bob, a[2]]; let M = place(P0, yaw, 0.030);
    const seat = [1.128, 2.012, 0]; if (loose > 0) { const N = onBone(0, 'head', seat, 0.030); M = loose >= 1 ? N : M.map((v, i) => lerp(v, N[i], loose)); }
    let show = true;
    if (phase === 'home' || phase === 'end') { // down off the brow and into the lanes
      const t = (T - 20) / 14, w = village; if (t > 0) { const n = Horse.at(E.bones, 0, 'head', seat), e = [w.x + Math.cos(w.yaw) * -0.35, 0, w.z + Math.sin(w.yaw) * 0.35], k = smooth(0, 1, t), p = [lerp(n[0], e[0], k), 0, lerp(n[2], e[2], k)]; const [lx, lz] = [(p[0] - w.x) * Math.cos(w.yaw) - (p[2] - w.z) * Math.sin(w.yaw), (p[0] - w.x) * Math.sin(w.yaw) + (p[2] - w.z) * Math.cos(w.yaw)]; p[1] = lerp(n[1], Math.max(E.height(2, lx / w.s, lz / w.s) * w.s + w.lift, S.cloudY - 0.1), smooth(0, 0.12, t)); M = place(p, w.yaw, 0.030); show = t < 1; }
    }
    c.p = [M[12], M[13], M[14]]; c.m = M;
    if (show) S.props.push({ mesh: mesh.man[Math.floor(climb * 134) & 1], m: M, ember: c.lamp });
    const fl = c.lamp * (0.88 + 0.12 * Math.sin(S.t * 11) * Math.sin(S.t * 7.3)), amber = phase === 'dark' ? smooth(3, 7, T) : phase === 'eye' ? 1 : phase === 'rise' ? 1 - smooth(3, 8, T) : 0, L = [M[12] + M[0] * 0.35 + M[4] * 0.5 + M[8] * 0.3, M[13] + M[1] * 0.35 + M[5] * 0.5 + M[9] * 0.3, M[14] + M[2] * 0.35 + M[6] * 0.5 + M[10] * 0.3];
    const nite = 1 - smooth(0.3, 2, S.look.sunC[0]);
    S.lamp = [...L, amber > 0 ? 34 : 60]; S.lampC = [2.6 * fl * nite + amber * 1.6 * (0.8 + 0.2 * Math.sin(S.t * 2.4)), 1.25 * fl * nite + amber * 0.40, 0.42 * fl * nite + amber * 0.05];
    if (show) S.glows.push([...L, 0.055 + 0.03 * nite, ...V.mul([1, 0.52, 0.18], (0.35 + 1.25 * nite) * fl + amber * 0.7), 0]);
    // the hut in the saddle, the cross on the croup
    const hx = path[spot.hut], cx = path[spot.cross], away = hero.shell.collapse >= 1 || phase === 'home' || phase === 'end', k = away ? 1 : smooth(0.12, 0.40, hero.shell.collapse);
    for (const [msh, bn, rest, sh, sc, em] of [[mesh.hut, 'chest', spot.hutR, [hx[0], hx[1] - 0.004 + breath, hx[2] + 0.035], 1, 1], [mesh.cross, 'pelvis', spot.crossR, [cx[0], cx[1] - 0.006 + breath, cx[2]], 1.2, 0]]) { const N = onBone(0, bn, rest, sc), M0 = place(sh, 0.3, sc); const m = k >= 1 ? N : M0.map((v, i) => lerp(v, N[i], k)); S.props.push({ mesh: msh, m, ember: 1 }); if (em) S.glows.push([m[12], m[13] + 0.022, m[14] + 0.02, 0.05, ...V.mul([1, 0.45, 0.14], 0.25 + 0.6 * nite), 0]); }
  }

  // ---- one step of the world --------------------------------------------------------------------------
  function update(dt) {
    S.t += dt; T += dt; S.props = []; S.glows = []; S.cut = !cam;
    input.sx = lerp(input.sx || 0, input.x, Math.min(1, dt * 2)); input.sy = lerp(input.sy || 0, input.y, Math.min(1, dt * 2));
    S.fade = phase === 'title' ? smooth(0, 3, T) : 1;
    if (phase === 'title') { hero.emit = [0.05, 0.02, 0.004, 0]; if (T > 1 && input.down) { enter('climb'); A.section('climb'); } }
    if (phase === 'climb') {
      const auto = S.t - (input.lastT ?? -99) > 7 ? 0.55 : 0; hold += ((input.down ? 1 : auto) - hold) * Math.min(1, dt * 3); const was = climb; climb = Math.min(1, climb + hold * dt / CLIMB);
      if (Math.floor(climb * 134) !== Math.floor(was * 134)) A.step(climb);
      while (lineI < LINES.length && climb >= LINES[lineI][0]) ui.line(LINES[lineI++][1], 5.2);
      hero.emit = [0.06 + 0.05 * climb, 0.03, 0.004, 0]; S.wind = [-0.55 - 0.4 * climb, 0.02, 0.16]; S.gust = 0.35 + 0.3 * climb; A.wind(0.35 + 0.5 * climb);
      ui.progress(climb, hold); if (climb >= 1) { enter('dark'); A.section('dark'); }
    }
    if (phase === 'dark') {
      climber.lamp = T < 1.6 ? 1 - 0.6 * Math.abs(Math.sin(T * 17)) * smooth(0.4, 1.4, T) : Math.max(0, 1 - (T - 1.6) * 3); S.wind = [-1.5, 0, 0.5]; S.gust = 1.1; hero.emit = [0.35, 0.1, 0.02, 0]; A.wind(1 - 0.9 * smooth(5, 9, T));
      if (T - dt < 1.4 && T >= 1.4) ui.line('At the brow his lamp went out.', 4.6); if (T - dt < 6.8 && T >= 6.8) ui.line('Something under him smelled the straw.', 4.8);
      if (T > 11.4) { enter('eye'); ui.line('', 0); }
      if (T > 8) beat(dt, 0.55);
    } else if (phase !== 'climb' && phase !== 'title') climber.lamp = Math.min(1, climber.lamp + dt * 0.3 * (phase === 'rise' ? 1 : 0));
    if (phase === 'eye') {
      S.wind = [-0.4, 0, 0.1]; S.gust = 0.4; const t = T - 0.8; beat(dt, 0.6 + 0.4 * smooth(3, 8, t)); hero.shell.collapse = 0.40 * smooth(0, 1.9, T); hero.emit = [0.06, 0.02, 0.30 * smooth(0, 0.5, T) * (1 - smooth(2, 3.4, T)), 0];
      if (T - dt < 0.1 && T >= 0.1) A.slide(0.5);
      hero.eye = key([[0, -0.02], [3.6, -0.02], [4.5, 0.50], [4.9, 0.42], [5.2, 0.02], [5.35, 0.02], [6.2, 1.0]], t)[0]; hero.wake = smooth(4.6, 8, t); hero.gaze = key([[0, 0], [6.4, 0], [6.9, -1], [8.2, -1], [8.7, 0.7]], t)[0];
      S.vein = [Math.max(0, t - 6.6) * 0.42, smooth(6.6, 7.4, t), pulse]; if (t - dt < 5.9 && t >= 5.9) A.eye();
      if (t > 9.6) { enter('rise'); A.section('rise'); trauma = 0.7; }
    }
    if (phase === 'rise') {
      const t = T; hero.shell.collapse = 0.40 + 0.60 * smooth(0, 3.0, t) + (t > 3.2 ? 1 : 0); S.vein = [1.2 + t * 0.62, 1 - smooth(10, 16, t), pulse]; if (t < 9) beat(dt, 1.1);
      const shake = smooth(8.4, 8.9, t) * (1 - smooth(10.2, 10.9, t)), sw = Math.sin(t * 21);
      hero.pose = Horse.mix(key([[0, Horse.LIE], [0.8, Horse.LIE], [2.6, HEADUP], [3.4, HEADUP], [5.4, Horse.PROP], [6.0, Horse.PROP], [7.6, Horse.STAND], [11.0, Horse.STAND], [11.5, CROUCH], [12.8, Horse.REAR], [14.6, REAR2], [15.8, Horse.STAND], [20, Horse.STAND]], t)[0], Horse.STAND, 0);
      hero.pose.roll += shake * sw * 7; hero.pose.nyaw += shake * Math.sin(t * 21 - 0.9) * 26; hero.pose.tyaw += shake * Math.sin(t * 21 + 1) * 30; hero.pose.ear += shake * Math.sin(t * 25) * 20;
      hero.emit = [lerp(0.05, 0.5, smooth(5, 8, t)), lerp(0.02, 0.4, smooth(5, 8, t)), 0.8 * smooth(0, 1, t) * (1 - smooth(5, 7.5, t)) + shake * 0.9 + 0.12 * smooth(11.5, 12.5, t) * (1 - smooth(13, 15, t)), 0]; hero.eye = blink(hero); hero.wake = 1 - 0.6 * smooth(10, 18, t);
      S.wind = [-0.5, 0.05, 0.2]; S.gust = 0.8; trauma = Math.max(trauma, 0.62 * smooth(0, 1, t) * (1 - smooth(5, 7.6, t)) + shake * 0.5);
      if (t < 7 && Math.random() < dt * 7) { const x = hero.x + rnd(-1.5, 1.5), z = hero.z + rnd(-1.4, 1.4); wave(x, z, 0.4, 2.2, 2.4, 0.42, 0, 0.2); }
      for (const [at, f] of [[0.3, () => A.slide(1)], [3.4, () => A.slide(0.8)], [7.3, () => ui.line('So it got up.', 4.2)], [8.4, () => A.shake()], [11.6, () => A.neigh(1)], [15.6, () => { trauma = 1; footfall(hero, 0, 1.4); footfall(hero, 1, 1.4); wave(hero.x + 0.4, hero.z, 0.5, 6, 2.6, 0.2, 1.4, 0.6); A.land(1); }]]) if (t - dt < at && t >= at) f();
      if (t > 16.1) { enter('run'); A.section('run'); hero.state = 'run'; hero.run = 0; hero.sp = 0; hero.ph = 0; hero.shell.collapse = 1; herdT = 1.5; for (const a of S.herd) if (a.i) a.shell.parked = Math.hypot(a.x - hero.x, a.z - hero.z) > 9; ui.hint('run'); }
    }
    if (phase === 'rise' || phase === 'run') S.cloudY = Math.min(0, S.cloudY + dt * 0.01);
    if (phase === 'run') {
      if (free) freeT += dt; if (free && village && (village.lift -= dt * 0.4) < -2.5) { S.shells = S.shells.filter((q) => q !== village); village = null; }
      runHero(dt); road(dt); S.wind = [0, 0, 0.1]; S.gust = 0.5; S.vein = [9, 0, 0]; hero.wake = lerp(hero.wake, 0.25, dt * 0.2); A.wind(0.55 + 0.1 * hero.y);
      if (!free && awake >= 11 && wakeT > 24 && !hero.air) arrive();
    }
    if (phase === 'home' || phase === 'end') {
      runHero(dt); if (!hero.air && nest && hero.run <= 0.02 && hero.bed === undefined && T > 4) { hero.bed = -4.2; for (const a of S.herd) a.i && a.i !== 3 && (a.bedIn = rnd(3, 7)); A.section('home'); }
      for (const a of S.herd) if (a.i && a.bedIn !== undefined && a.state === 'halt' && a.run <= 0.02 && (a.bedIn -= dt) < 0 && a.bed === undefined) a.bed = -0.2;
      S.cloudY = -0.10 * smooth(10, 30, T); village.lift = Math.min(0.12, village.lift + dt * 0.45); S.wind = [-0.3, 0, 0.1]; S.gust = 0.4; A.wind(0.55 - 0.35 * smooth(5, 25, T));
      for (const q of crags) q.lift = Math.min(0, q.lift + dt * 0.4);
      const e = [[22, 'He was down before breakfast.', 5], [29, 'All eleven lived.', 5], [36.5, 'The maps have been wrong ever since.', 6]]; for (const [at, s, d] of e) if (T - dt < at && T >= at) ui.line(s, d);
      if (phase === 'home' && T > 45) { phase = 'end'; ui.phase('end'); }
    }
    for (const a of S.herd) if (a.i) follower(a, dt);
    if (phase !== 'run' && phase !== 'home' && phase !== 'end') for (const a of S.herd) a.i && (a.shell.lift = Math.sin(S.t * 0.7 + a.i) * 0.004);

    if (phase !== 'title' || cam) for (const a of S.herd) if (a.state === 'run' && a.run > 0.5 && !a.air && Math.floor(S.t * 3 + a.wk) !== Math.floor((S.t - dt) * 3 + a.wk)) wave(a.x, a.z, 0.4 * a.s, 1.1 * a.s, 2.0, 0.13 * a.s, 0, 0);
    for (const w of waves) w.t += dt; waves = waves.filter((w) => w.t < w.life);
    S.splats = waves.map((w) => { const a = w.t / w.life, e = 1 - (1 - a) ** 2; return [w.x, w.z, lerp(w.r0, w.r1, e), 0, a, w.h * (1 - a) * smooth(0, 0.12, a), w.flash * Math.exp(-w.t * 9), w.ring]; });
    for (const a of S.herd) for (let l = 0; l < 4; l++) a.hoof[l] = Math.max(0, a.hoof[l] - dt * 6);

    // Bones for this frame are needed before the camera and the climber can hold on to them.
    E.pose(S);
    light(dt); carry(dt); camera(dt);
    if (village) { S.props.push({ mesh: mesh.village, m: place([village.x, village.lift, village.z], village.yaw, village.s), ember: 1 }); const c = Math.cos(village.yaw), s = Math.sin(village.yaw); for (const l of mesh.lights) S.glows.push([village.x + village.s * (c * l[0] + s * l[2]), l[1] * village.s + village.lift, village.z + village.s * (c * l[2] - s * l[0]), 0.035, 0.42, 0.20, 0.06, 0]); }
    const f = hero; S.focus = [f.x + 0.1, 0.75 + f.y * 0.8, f.z]; S.focusR = phase === 'climb' || phase === 'title' || phase === 'dark' ? 2.2 : phase === 'eye' ? 1.5 : 1.8; if (nest) S.focus1 = [lerp(f.x, village.x, smooth(8, 20, T) * 0.6), 0.5, lerp(f.z, village.z, smooth(8, 20, T) * 0.6)]; else S.focus1 = null;
    const [vx, vz] = fwd(f.yaw); S.flow = [vx * f.sp, 0, vz * f.sp];
    labels();
  }
  const HEADUP = Horse.mk({ ...Horse.LIE, n1: -8, n2: 6, hd: -4, pitch: 4, y: -0.75 }), CROUCH = Horse.mk({ ...Horse.STAND, y: -0.10, pitch: -4, n1: -14, hd: 10 }), REAR2 = Horse.mix(Horse.REAR, Object.assign({}, Horse.REAR, { pitch: 50, n1: -4, hd: -30, FL: [60, -8, 66, -60, -95, -100], FR: [66, 12, 102, -20, -60, -80] }), 1);
  let pulse = 0, beatT = 0;
  function beat(dt, rate) { beatT += dt * rate; const u = beatT % 1, was = (beatT - dt * rate) % 1; if (u < was) A.heart(1); if (was < 0.26 && u >= 0.26) A.heart(0.6); pulse = Math.exp(-u * 7) + 0.6 * Math.exp(-Math.max(0, u - 0.26) * 8) * (u > 0.26 ? 1 : 0); if (u < was) trauma = Math.max(trauma, 0.22); }

  function arrive() {
    const fx = 1, fz = 0, c = [hero.x + 34, hero.z]; goal = [c[0] - 3.3, c[1] - 0.7]; // always toward the morning
    village = { x: c[0], z: c[1], yaw: 0, s: 1.4, seed: 2.2, snow: 1.02, tint: [0.9, 1, 0.85], collapse: 0, kind: 2, lift: -1.5 }; S.shells.push(village);
    nest = NEST.map(([x, z, y]) => [c[0] + x, c[1] + z, y]);
    for (const q of crags) { q.lift = -3; }
    crags.forEach((q, i) => { const a = (i / 9) * 6.283 + 0.35, r = 13 + (i * 5.3 % 8); q.x = c[0] + Math.cos(a) * r; q.z = c[1] + Math.sin(a) * r; q.s = 1 + (i * 0.37 % 0.7); if (Math.hypot(q.x - hero.x, q.z - hero.z) < 16) q.x += fx * 24, q.z += fz * 24; });
    enter('home'); shotI = 6; shotT = 0; A.section('arrive');
  }
  function again() { // out of the end, off they go, and nobody stops them this time
    goal = null; nest = null; free = true; freeT = 0; S.cloudY = 0;
    for (const a of S.herd) { a.bed = undefined; a.bedIn = undefined; if (a.i === 3) { a.state = 'run'; a.run = 0; } else if (a.i) { a.state = 'waking'; a.since = rnd(-1.6, 0); a.shell.collapse = 0; a.show = true; } else { a.state = 'run'; a.run = 0; a.up = 0; a.shell.collapse = 0; } wave(a.x, a.z, 0.8, 4, 3, 0.35, 0.4, 0.4); }
    A.slide(1); A.section('run'); enter('run'); shotI = 3; shotT = 0; trauma = 0.8;
  }

  // ---- the survey ------------------------------------------------------------------------------------
  function labels() {
    const on = phase === 'title' ? smooth(3, 5, T) : phase === 'climb' ? 1 - smooth(0.01, 0.05, climb) : phase === 'end' ? smooth(0, 2, T - 45) : phase === 'home' ? 0 : 0;
    if (on <= 0) return ui.labels(null);
    ui.labels(S.herd.map((a) => { const p = a.i && a.state === 'asleep' ? [a.shell.x, 0.94 * a.s, a.shell.z] : [a.x, 0.98 * a.s, a.z]; return { p: [p[0] + 0.42 * a.s * Math.cos(a.yaw), p[1], p[2] - 0.42 * a.s * Math.sin(a.yaw)], name: a.name, alt: a.alt, i: a.i }; }), on);
  }

  // ---- hands -------------------------------------------------------------------------------------------
  function press() {
    input.lastT = S.t;
    if (phase === 'run' && !hero.air) { level = landed < 0.55 && level < 2 ? level + 1 : 0; leap(hero, level); }
    else if (phase === 'run' && hero.air && hero.air.T - hero.air.t < 0.45) { const lv = Math.min(2, hero.air.lv + 1), k = hero.air; setTimeout(() => { if (!hero.air) { level = lv; leap(hero, lv); } }, (k.T - k.t) * 1000 + 60); }
    else if (phase === 'end') again();
  }
  return { S, CAST, init, update, input, press, get phase() { return phase; }, get orbit() { return orbit; } };
})();
