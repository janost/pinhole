'use strict';
/* State, camera, input, the ending, and the per-frame description handed to the renderer. */
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('c');
  const Q = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));

  const S = { s: +(Q.get('t') || 0), power: 0, held: false, brick: false, time: 0, cloudT: 0, dayT: 0, mode: 'play', endT: 0, cycle: 0, everHeld: false, mx: 0, my: 0, tx: 0, ty: 0, frame: 0, letGoAt: 0 };
  let dancer, scale = 1, ready = false;

  /* ---------- camera ---------- */
  function camera(s, mx, my, aspect) {
    let fov = track('fov', s) * RAD;
    const minH = 40 * RAD * Math.min(1, track('fov', s) / 44);
    const hf = 2 * Math.atan(Math.tan(fov / 2) * aspect);
    if (hf < minH) fov = 2 * Math.atan(Math.tan(minH / 2) / aspect);
    const tele = Math.min(1, fov / (40 * RAD));
    const dist = track('camDist', s), az = (track('camAz', s) + mx * 5 * tele) * RAD, h = Math.max(s > 168 && s < 190 ? -3 : .35, track('camH', s) - my * .55 * Math.min(2.5, dist / 14) * tele);
    const pos = [Math.sin(az) * dist, h, Math.cos(az) * dist], tgt = [0, S.mode === 'ending' ? lerp(track('lookH', s), 1.9, smooth(.2, 3.2, S.endT)) : track('lookH', s), 0];
    const fwd = V3.norm(V3.sub(tgt, pos)), right = V3.norm(V3.cross(fwd, [0, 1, 0])), up = V3.cross(right, fwd);
    const nearP = Math.max(.2, dist * .02);
    const view = M4.look(pos, tgt), proj = M4.persp(fov, aspect, nearP, 30000);
    return { pos, fwd, right, up, fov, aspect, near: nearP, viewProj: M4.mul(proj, view), az };
  }

  /* ---------- slogans stand at a fixed place, sized to fill the shot they belong to ---------- */
  const CARD_DIST = [70, 9, 60, 62, 13, 170, 420, 330, 520, 40, 70];
  const CARD_INK = [[.012, .045, .36], [1.15, .92, .55], [.62, .98, 1.15], [1.2, .90, .48], [2.6, 1.5, 1.2], [1.2, 1.0, .72], [1.15, .92, .72], [.11, .011, .005], [1.15, 1.02, .92], [.60, .48, .34], [.55, .012, .02]];
  function placeCard(i, s0, aspect) {
    const c = camera(s0, 0, 0, aspect), D = CARD_DIST[i];
    const f = V3.norm([c.fwd[0], 0, c.fwd[2]]), P = [c.pos[0] + f[0] * (D + Math.hypot(c.pos[0], c.pos[2])), 0, c.pos[2] + f[2] * (D + Math.hypot(c.pos[0], c.pos[2]))];
    const d = D + Math.hypot(c.pos[0], c.pos[2]), pitch = Math.asin(c.fwd[1]), halfH = Math.tan(c.fov / 2) * d, halfW = halfH * aspect;
    const w = Math.min(halfW * 1.78, halfH * 1.80 * 2), h = w / 2, cy = c.pos[1] + Math.tan(pitch) * d + halfH * [.27, .24, .22, .36, .16, .30, .20, .10, .16, .14, .32][i];
    return { rect: [-w / 2, cy - h / 2, w, h], base: [P[0], 0, P[2], -c.az] };
  }

  /* ---------- the seasons turn a few times, then autumn holds for the slogan ---------- */
  const seasonAt = s => s < 38 ? Math.max(0, (s - 25) * 14 / 13) : s < 47 ? 14 + (s - 38) * .055 : Math.min(15.2, 14.5 + (s - 47) * .16);

  function describe(aspect) {
    const s = S.s, t = n => track(n, s), cam = camera(s, S.mx, S.my, aspect), cw = COLORWAYS[S.cycle % COLORWAYS.length];
    const arc = t('arc'), p = S.dayT, season = seasonAt(s), decl = .40 * Math.cos((season - 1) * Math.PI / 2);
    const lapse = smooth(14.5, 14.8, s) * (1 - smooth(48, 53, s));
    const hour = sunOnArc(p, decl * arc), noon = sunOnArc(.25 + .13 * Math.sin(s * .5), decl), fixed = dirAzEl(t('sunAz'), t('sunEl'));
    const ray = t('ray'), mie = t('mie'), du = t('dust'), dust = V3.mix([1, 1, 1], [1.25, .95, .58], du);

    const suns = new Float32Array(20);
    const put = (i, d, w) => suns.set([...d, w], i * 4);
    let sky, air = 1 - smooth(167, 171, s) * .55;
    if (s < 14.6) sky = fixed; else if (s < 50) sky = hour; else sky = fixed;
    const back = smooth(48, 53, s);
    if (arc < 1 || back) put(0, sky, (1 - arc) * air * (s > 172 ? 1 - smooth(172, 177, s) : 1));
    if (arc > 0) [.07, .19, .33, .45].forEach((a, i) => put(i + 1, sunOnArc(a, decl), arc * .22));

    // the key light: sun, average of a day, moon, galaxy, giant, or white dwarf
    let key = V3.norm(V3.mix(sky, noon, arc)), Tr = transmittance(key, ray, mie, dust), up = smooth(-.025, .03, key[1]);
    let sun = Tr.map(v => v * 20 * up * lerp(1, .52, arc));
    const moonD = dirAzEl(-27, s < 30 ? 24 : 27);
    // while the days are still separate, night comes and goes with the sun
    const flick = smooth(17, 17.6, s) * (1 - smooth(24, 25.5, s)), dusk = smooth(.05, -.12, sky[1]) * (1 - arc);
    const nightK = lerp(t('night'), dusk, flick), moonK = t('moon'), expo = lerp(t('exposure'), lerp(1.0, 2.7, dusk), smooth(16, 16.8, s) * (1 - smooth(24, 25.5, s)));
    const androD = dirAzEl(lerp(-15, 4, smooth(150, 168, s)), lerp(20, 33, smooth(150, 168, s)));
    const giantEl = lerp(7, 1.75, smooth(168, 177, s)) + smooth(184, 188.5, s) * 9, giantD = dirAzEl(lerp(-3, 0, smooth(168, 177, s)), giantEl);
    const dwarfD = dirAzEl(-13, 33);
    const swap = (d, c, k) => { if (k <= 0) return; key = k > .5 ? d : key; sun = sun.map((v, i) => v * (1 - k) + c[i] * k); };
    if (nightK > 0 && up < .02) {
      if (moonK > 0) swap(moonD, [1.5, 1.95, 2.7].map(v => v * moonK), 1);
      else if (s > 112 && s < 126) swap(dirAzEl(-14, 20), [.03, .04, .06], 1);
    }
    const aG = smooth(151, 156, s) * (1 - smooth(167, 170, s)); if (aG > 0) swap(androD, V3.mul([.30, .27, .30], t('androGlow') * (.5 + t('androSize'))), aG);
    const gG = smooth(168, 171, s) * (1 - smooth(189, 190, s)); if (gG > 0) swap(V3.norm([giantD[0], giantD[1] + .12, giantD[2]]), V3.mul([9.5, 2.1, .36], t('giantGlow')), gG);
    const dw = t('dwarf'); if (dw > 0) swap(dwarfD, V3.mul([1.9, 2.5, 3.5], dw), 1);

    // ambient, from the same ingredients
    const lum = V3.dot(sun, [.3, .5, .2]);
    let ambUp, ambDn;
    {
      const dayC = [.30, .46, .80].map((v, i) => v * lerp(1, .8, du)), warm = [.95, .52, .30];
      const e = Math.max(0, sky[1]), hi = smooth(.05, .5, arc > .5 ? .5 : e), vis = arc > .5 ? 1 : smooth(-.26, .08, sky[1]);
      const k = V3.mix(V3.mul(warm, .85), V3.mul(dayC, 2.3), hi);
      ambUp = V3.mul(k, vis * air * lerp(1, .85, arc)); ambUp = V3.mix(ambUp, V3.mul([1.5, 1.0, .58], .95 * vis), du * .6 * (s < 160 ? 1 : 0));
      ambUp = V3.add(ambUp, V3.mul([.036, .062, .150], nightK * (1 - smooth(204, 219, s))));
      ambUp = V3.add(ambUp, V3.mul([.008, .070, .048], t('aurora')));
      ambUp = V3.add(ambUp, V3.mul([.075, .062, .070], aG * t('androGlow')));
      ambUp = V3.add(ambUp, V3.mul([1.2, .20, .028], gG * t('giantGlow')));
      ambUp = V3.add(ambUp, V3.mul([.20, .15, .19], t('nebula')));
      ambDn = V3.add(V3.mul(ambUp, .35), V3.mul(sun, .035 * (key[1] + .2)));
      if (t('snow') > 0) ambDn = V3.add(ambDn, V3.mul(ambUp, .4 * t('snow')));
      if (t('heat') > 0) ambDn = V3.add(ambDn, V3.mul([1.1, .13, .015], t('heat')));
      if (t('sea') > 0) { const u = V3.mul([.12, .50, .66], .55 + lum * .02); ambUp = V3.mix(ambUp, u, smooth(88, 91, s)); ambDn = V3.mix(ambDn, V3.mul(u, .35), smooth(88, 91, s)); }
    }

    const box = t('shadowBox'), ctr = box > 20 ? [0, 3, -7] : [0, 3.4, 0];
    const sunProj = M4.mul(M4.ortho(-box, box, -box, box, 1, 140), M4.look(V3.add(ctr, V3.mul(key, 70)), ctr, Math.abs(key[1]) > .98 ? [0, 0, 1] : [0, 1, 0]));
    const lampK = t('lamp') * S.lampMul, canyon = t('canyon'), sea = t('sea');
    const fovx = 2 * Math.atan(Math.tan(cam.fov / 2) * aspect);
    const lights = Math.max(smooth(6, 13, s) * .8 + .28, 0) * (1 - smooth(20, 27, s)) * lerp(1, .35 + .65 * (key[1] < .1 ? 1 : 0), smooth(16, 18, s));

    const cards = [];
    CARDS.forEach((c, i) => {
      if (s < c.s || s > c.e || S.mode === 'reopen') return;
      const a = Math.min(1, (s - c.s) / 1.5), b = Math.max(0, (s - (c.e - 1.6)) / 1.6);
      cards.push({ i, ...placeCard(i, (c.s + c.e) / 2, aspect), ink: [...CARD_INK[i], 1], mode: [a, b, i, i === 4 ? .10 : i === 3 ? .12 : 0] });
    });
    if (S.mode === 'reopen') { const u = S.endT - RE.open - .9; if (u > 0) cards.push({ i: CARDS.length, ...placeCard(CARDS.length, 5, aspect), ink: [...CARD_INK[CARDS.length], 1], mode: [Math.min(1, u / 1.2), Math.max(0, (u - 6.2) / 1.6), 0, 0] }); }

    const born = S.mode === 'reopen' ? S.endT - RE.open : -1, bang = born >= 0 && born < 3 ? [Math.pow(born / 2.6, 2.1) * 2.6 + .004, 1 - smooth(1.3, 2.9, born), 0, 0] : [-1, 0, 0, 0];
    const D = [], T0 = S.time, gust = t('windX');
    const dl = (kind, count, box_, vel, size, tint) => { count = Math.round(count); if (count > 4) D.push({ kind: [kind, 0, 0, T0], count, box: box_, vel, size, tint }); };
    const storm = t('storm');
    if (storm > 0) { dl(1, 4200 * storm, [70, 22, 60, 0], [9 + gust * 5, -.5, 2.2, .35], [.016, 16, .55, 0], [1.0, .62, .32, 1]); }
    const snowF = smooth(48, 52, s) * (1 - smooth(65, 68.5, s)); dl(2, 3600 * snowF, [44, 20, 44, 0], [gust * 1.1, -2.1, .4, .5], [.022, 1, .9, 0], [1, 1.05, 1.15, 1]);
    const lf = smooth(35.5, 38, s) * (1 - smooth(47, 50, s)); dl(3, 520 * lf, [40, 16, 34, 0], [1.1 + gust, -1.35, .5, .7], [.085, .62, 1, 0], [1, 1, 1, 1]);
    const sw = smooth(88.5, 92, s) * (1 - smooth(109, 111, s)); dl(4, 520 * sw, [30, 16, 30, 0], [.10, .22, .05, .4], [.020, 1, .32, 0], [.55, .85, .85, 1]);
    const em = smooth(170, 176, s) * (1 - smooth(196, 203, s)); dl(5, 1100 * em, s > 172 && s < 189 ? [70, 40, 90, -8] : [44, 24, 44, -4], [gust * 1.6, 2.6, .3, 1.1], [.030, 1, .9, 0], [7, 1.5, .18, 1]);
    const bl = smooth(189.6, 190.6, s) * (1 - smooth(193, 199, s)); dl(1, 2600 * bl, [60, 26, 60, -6], [14, 1.5, 8, .8], [.02, 22, .5, 0], [2.4, 1.7, 1.5, 1]);
    const cf = S.mode === 'reopen' ? smooth(RE.open + .3, RE.open + 1.2, S.endT) * (1 - smooth(RE.open + 7, RE.open + 10, S.endT)) : 0; dl(6, 1500 * cf, [30, 17, 26, 0], [.5, -1.7, .2, .6], [.065, .6, 1, 0], [1, 1, 1, 1]);

    const f = {
      camPos: cam.pos, time: S.time, sunDir: key, sNow: s, sunCol: sun, arc, ambUp, night: nightK, ambDn, exposure: .40 * expo,
      fogTint: [1, 1, 1], fogDen: t('fog'), lampPos: [.34, .62, .62], lamp: lampK, dcol: cw.d, dfade: t('dfade'), hcol: cw.h, cloudT: S.cloudT,
      lot: t('lot'), soil: t('soil'), snow: t('snow'), sand: t('sand'), ice: t('ice'), dune: t('dune'), duneT: Math.max(0, s - 64) * .42, bed: t('bed'),
      canyon, heat: t('heat'), charr: t('charr'), salt: t('salt'), grassy: t('grassy'), season, hills: t('hills'), lavaY: s > 164 ? t('lavaY') : -999,
      seaY: t('seaY'), sea, mirror: t('mirror'), wet: t('wet'), clouds: t('clouds'), cloudDark: t('cloudDark'), cirrus: t('cirrus'), aurora: t('aurora'),
      stars: t('stars'), trail: t('trail'), starRot: S.dayT * 2 * Math.PI, starDead: t('starDead'),
      androSize: s > 147 && s < 175 ? t('androSize') : 0, androTwist: t('androTwist'), milky: t('milky'), androGlow: t('androGlow'), androDir: androD,
      giantDir: giantD, giantR: s > 166 ? t('giantR') : 0, giantGlow: t('giantGlow'), nebula: t('nebula'), nebZoom: t('nebZoom'), dwarfDir: dwarfD, dwarf: dw,
      arcDecl: decl, sunDisc: (1 - arc) * (s < 167 ? 1 : 0) * smooth(-.03, 0, sky[1]), moon: moonK, moonDir: moonD, cloudShadow: t('cloudShadow'),
      camFwd: cam.fwd, tanY: Math.tan(cam.fov / 2), camRight: cam.right, tanX: Math.tan(cam.fov / 2) * aspect, camUp: cam.up, camNear: cam.near,
      lotLit: lights * (s < 30 ? 1 : 0), airGlow: 1 - smooth(204, 219, s), storm, wreck: t('wreck'), ground: s < 60 ? [.05, .05, .052] : [.42, .27, .15], caustic: t('caustic') * sea,
      shadowBox: box, shadowOn: key[1] > -.02 && lum > .002 ? 1 : 0, decay: t('decay'),
    };
    const nearR = canyon > .1 ? 6 : Math.max(.35, cam.pos[1] * .55);
    return {
      f, suns, ray, mie, dust, viewProj: cam.viewProj, sunProj, frame: S.frame, still: S.still,
      land: t('dune') + t('ice') + canyon + t('soil') + t('bed') > 0, sink: t('sink'), lights, lotOn: s < 47, blower: true, trees: t('trees'),
      fish: smooth(90, 93, s) * (1 - smooth(107, 110, s)), whale: s > 95 && s < 110 ? [1, lerp(-62, 60, (s - 95) / 14), -21, 0] : null,
      reflect: t('wet') > .02 || t('salt') > .05, ground: s < 214, grid: [-cam.az, Math.min(3.1, fovx * .58 + .06), nearR, 26000], cards, dustLayers: D, dancer: true,
      shadowTint: [...cw.d.map(v => .10 + .55 * Math.sqrt(v)), 1],
      grade: [s > 150 && s < 236 ? .30 : .20, t('flash'), S.black, gG * .8 + t('dune') * .12], bang,
    };
  }

  /* ---------- the ending ---------- */
  const RE = { roll: 5.2, open: 7.4, done: 17.5 };
  S.lampMul = 1; S.black = 0;

  function advance(dt) {
    const want = S.held || S.brick;
    S.time += dt;
    S.mx += (S.tx - S.mx) * (1 - Math.exp(-dt * 2.2)); S.my += (S.ty - S.my) * (1 - Math.exp(-dt * 2.2));

    if (S.mode === 'play') {
      if (want) { S.power = Math.min(1, S.power + dt / .7); S.everHeld = true; } else S.power = Math.max(0, S.power - dt / .55);
      if (want && S.s >= END - 9) S.letGoAt = Math.max(S.letGoAt, 1);
      if (!want && S.s >= END - 8) { S.mode = 'ending'; S.endT = 0; }
      S.lampMul = S.s < 221 ? 1 : 1 - .30 * smooth(.62, .9, Math.sin(S.time * 2.3) * Math.sin(S.time * 5.9 + 1)) * smooth(221, 227, S.s);
      S.s = Math.min(END, S.s + dt * S.power);
      if (S.s >= END) S.letGoAt += dt;
    } else if (S.mode === 'ending') {
      S.endT += dt; S.power = Math.max(0, S.power - dt / .8);
      S.lampMul = (1 - smooth(1.2, 4.2, S.endT)) * (.82 + .18 * Math.sin(S.time * 31) * smooth(1.0, 2.5, S.endT));
      S.black = smooth(3.4, 4.8, S.endT);
      if (S.endT >= RE.open) {
        S.mode = 'reopen'; S.cycle++; S.s = 0; S.lampMul = 1; S.dayT = 0; S.black = 0; S.letGoAt = 0;
      }
    } else {
      S.endT += dt;
      const u = S.endT - RE.open;
      if (u > .3) S.power = Math.min(1, S.power + dt / .7);
      if (S.endT > RE.done || (u > 3 && want)) { S.mode = 'play'; S.brick = false; $('brick').classList.remove('on'); }
    }

    const run = S.mode === 'play' ? S.power : S.mode === 'reopen' ? 1 : 0;
    S.cloudT += dt * (.12 + track('cloudRate', S.s) * run);
    S.dayT = S.s < 14.6 ? S.dayT + dt * .002 : dayPhase(Math.min(S.s, 60)) + Math.max(0, S.s - 112) * .012;

    const d = dancer, t = n => track(n, S.s);
    const vigor = S.mode === 'reopen' ? 1 : t('power');
    d.power = S.power * vigor * (1 + .10 * Math.sin(S.time * .7));
    d.beat = Sound.beat();
    d.gravity = 9.81 * t('gravity'); d.dragMul = t('drag');
    d.wind = [t('windX') + S.mx * 2.1, 0, Math.sin(S.time * .37) * .8 - S.my * 1.2];
    d.step(Math.min(dt, 1 / 30));
  }

  /* ---------- words and numbers ---------- */
  const DIG = 13, cols = [];
  function buildOdo() {
    const o = $('odo');
    for (let i = DIG - 1; i >= 0; i--) {
      const w = document.createElement('span'); w.className = 'd' + (i === 0 ? ' tenth' : '');
      const r = document.createElement('i'); r.textContent = '01234567890'; w.appendChild(r); o.appendChild(w); cols[i] = r;
      if (i > 1 && (i - 1) % 3 === 0) { const g = document.createElement('b'); o.appendChild(g); }
    }
  }
  function drawOdo() {
    let v = Math.min(yearsAt(S.s) * 10, 9999999999999);
    if (S.mode === 'ending') v = 9999999999999 + 1.0 * smooth(RE.roll, RE.roll + 1.5, S.endT);
    if (S.mode === 'reopen') v = 0;
    let carry = v - Math.floor(v), n = Math.floor(v);
    for (let i = 0; i < DIG; i++) {
      const dgt = n % 10; n = Math.floor(n / 10);
      cols[i].style.transform = `translateY(${-(dgt + carry) * 100 / 11}%)`;
      carry = dgt === 9 ? carry : 0;
      if (i === 0 && dgt === 9) carry = v - Math.floor(v);
    }
  }
  let fineNow = null;
  function words() {
    let fine = '';
    if (S.mode === 'play') { const c = CARDS.find(k => S.s >= k.s + .9 && S.s <= k.e + .6); if (c) fine = c.fine; if (!S.held && !S.brick && S.power < .4 && S.s < END - 8) fine = '*Mouse button, finger or space bar.'; }
    if (S.mode === 'reopen' && S.endT > RE.open + 2.4 && S.endT < RE.open + 9.5) fine = REOPEN.fine;
    if (fine !== fineNow) { fineNow = fine; const e = $('fine'); if (fine) e.textContent = fine; e.classList.toggle('on', !!fine); }
    const want = S.held || S.brick, idle = S.mode === 'play' && !want && S.s < END - 8;
    $('hold').classList.toggle('on', idle && S.power < .4);
    $('brick').classList.toggle('show', S.mode === 'play' && (idle || S.brick));
    const last = S.mode === 'play' && S.s >= END - 8;
    let msg = '';
    if (last) msg = S.brick ? 'You can take the brick off now.' : S.letGoAt < 16 ? 'You can let go now.' : S.letGoAt < 34 ? 'Really.' : "It's all right.";
    const l = $('last'); if (msg && l.textContent !== msg) l.textContent = msg; l.classList.toggle('on', !!msg);
    document.body.classList.toggle('dancing', S.power > .5 && !S.brick);
    document.body.classList.toggle('dark', S.mode === 'ending' && S.endT > 4.5);
  }

  /* ---------- sizing ---------- */
  const CAP = 1.45e6;
  function fit() {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = innerWidth * dpr, h = innerHeight * dpr;
    const k = Math.min(1, Math.sqrt(CAP * scale / (w * h)));
    const cw = Math.max(320, Math.round(w * k / 8) * 8), ch = Math.max(200, Math.round(h * k / 8) * 8);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    Renderer.resize(cw, ch);
  }
  /* Drops internal resolution when frames run long, raises it when there is room. */
  let acc = 0, cnt = 0, calm = 0;
  function govern(dt) {
    if (document.hidden || dt > .2) return;
    acc += dt; cnt++;
    if (cnt < 45) return;
    const avg = acc / cnt; acc = cnt = 0;
    if (avg > 1 / 47 && scale > .30) { scale = Math.max(.30, scale * .80); calm = 0; fit(); }
    else if (avg < 1 / 57 && scale < 1 && ++calm > 6) { scale = Math.min(1, scale * 1.12); calm = 0; fit(); }
  }

  let last = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
    govern(dt);
    advance(Math.min(dt, 1 / 20));
    S.frame++; S.still = false;
    Sound.update(S, dancer, dt);
    Renderer.render(describe(canvas.width / canvas.height), dancer);
    drawOdo(); words();
  }

  /* ---------- input: anything held down is the switch ---------- */
  function press(on) { if (!ready) return; if (on) Sound.start(); if (on !== S.held) Sound.switch(on); S.held = on; if (on && S.brick) setBrick(false, true); }
  function setBrick(on, quiet) { S.brick = on; $('brick').classList.toggle('on', on); if (on) { Sound.start(); if (!quiet) Sound.thud(); } }
  function wire() {
    const move = e => { S.tx = (e.clientX / innerWidth) * 2 - 1; S.ty = (e.clientY / innerHeight) * 2 - 1; };
    addEventListener('pointermove', move, { passive: true });
    canvas.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); move(e); try { canvas.setPointerCapture(e.pointerId); } catch (_) { } if (S.brick) { setBrick(false); return; } press(true); });
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => press(false));
    addEventListener('blur', () => press(false));
    addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') { if (document.activeElement === $('brick') && e.code === 'Enter') return; e.preventDefault(); if (!e.repeat) { if (S.brick) setBrick(false); else press(true); } } if (e.code === 'KeyB' && !e.repeat) setBrick(!S.brick); if (e.code === 'KeyM' && !e.repeat) Sound.mute(!Sound.muted); });
    addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'Enter') press(false); });
    $('brick').addEventListener('pointerdown', e => e.stopPropagation());
    $('brick').addEventListener('click', e => { e.stopPropagation(); setBrick(!S.brick); $('brick').blur(); });
    addEventListener('resize', fit);
  }

  async function boot() {
    if (!Renderer.init(canvas)) { $('fail').hidden = false; return; }
    await Promise.all([document.fonts.load('100px Shrikhand'), document.fonts.load('500 100px "Barlow Condensed"')]);
    const breathe = ms => new Promise(r => setTimeout(r, ms));
    while (!Renderer.compiled()) await breathe(40);
    dancer = new Dancer();
    dancer.settle(2.6);
    await breathe(0);
    Renderer.build(dancer);
    // draw every era once, tiny, so nothing hitches on first sight
    Renderer.resize(96, 56); canvas.width = 96; canvas.height = 56;
    const at = S.s; S.still = true;
    for (const s of [5, 15, 32, 44, 60, 78, 100, 118, 137, 162, 178, 191, 198, 226]) { S.s = s; Renderer.render(describe(96 / 56), dancer); Renderer.gl.finish(); await breathe(0); }
    S.s = at; S.still = false;
    buildOdo(); fit(); wire();
    ready = true;
    document.body.classList.add('ready');
    if (Q.has('mute')) Sound.muted = true;
    if (!Q.has('still')) requestAnimationFrame(loop);
    /* #t=130 starts there. #dev exposes stills, benchmarks and stepping to the console. */
    if (Q.has('dev')) window.EMG = {
      S, get dancer() { return dancer; }, Renderer, Sound,
      /* step the piece without the animation loop */
      tick(secs) { for (let i = 0; i < secs * 60; i++) advance(1 / 60); drawOdo(); words(); fit(); Renderer.render(describe(canvas.width / canvas.height), dancer); return { mode: S.mode, s: S.s, endT: S.endT, cycle: S.cycle, power: S.power, last: $('last').textContent, u: canvas.toDataURL('image/jpeg', .85) }; },
      bench(s, n = 16) {
        S.s = s; const d = describe(canvas.width / canvas.height), g = Renderer.gl, px = new Uint8Array(4), sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
        Renderer.render(d, dancer); sync(); const t = performance.now(); for (let i = 0; i < n; i++) { d.frame = i; Renderer.render(d, dancer); } sync(); return (performance.now() - t) / n;
      },
      still(s, sim = 2.5, w = 1280, h = 720, q = .85, opt = {}) {
        Object.assign(S, { s, mode: 'play', power: 1, still: true, frame: 0, mx: opt.mx || 0, my: opt.my || 0, tx: opt.mx || 0, ty: opt.my || 0 }, opt.S || {});
        canvas.width = w; canvas.height = h; Renderer.resize(w, h);
        S.dayT = dayPhase(Math.min(s, 60)); S.cloudT = opt.cloudT === undefined ? s * 6 : opt.cloudT;
        const d = dancer; d.power = opt.power === undefined ? track('power', s) : opt.power; d.gravity = 9.81 * track('gravity', s); d.dragMul = track('drag', s); d.wind = [track('windX', s), 0, 0];
        for (let i = 0; i < sim * 60; i++) { d.beat = Math.max(0, Math.sin(i / 60 * 13)); d.step(1 / 60); S.time += 1 / 60; }
        const g = Renderer.gl, t0 = performance.now();
        Renderer.render(describe(w / h), d); Renderer.render(describe(w / h), d);
        const e = g.getError();
        const u = canvas.toDataURL('image/jpeg', q);
        return { ms: performance.now() - t0, err: e, u };
      },
    };
  }
  boot().catch(e => { console.error(e); $('fail').hidden = false; $('fail').textContent = String(e.message || e).slice(0, 1200); });
})();
