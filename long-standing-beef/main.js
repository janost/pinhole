/* The saw, the camera and the paperwork. */
(() => {
  const $ = id => document.getElementById(id), { clamp, lerp, smooth, track, when, who, T0, T1 } = FILM, Z = GLASS.Z;
  const canvas = $('glass'), stick = $('stick'), say = $('say'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const END = 76.7, FIRST = -1.5;             // where the saw stops, where the film starts
  const REUNION = 9.5;                        // film seconds per radius of tilt at which the toast is answered
  const slope = a => Math.tan(a) / Z, angle = s => Math.atan(s * Z), DEG = Math.PI / 180;

  /* how fast the cut travels: slow at the punch, slower at the end */
  const pace = track([[-2, 1], [14, 1], [15, .8], [16.8, .7], [17.6, .42], [19.4, .42], [20.8, 1], [22, 1.1], [57, 1.1], [62, .9], [66, .85], [70.4, .6], [71.3, .30], [73.2, .28], [74.6, .55], [END, .5]]);
  const linear = c => c.map(v => Math.pow(v / 255, 2.2));
  const PAPER = [[0, linear([255, 239, 204])], [21, linear([255, 237, 204])], [30, linear([250, 231, 219])], [46, linear([249, 231, 216])], [60, linear([254, 222, 180])], [71, linear([250, 224, 192])], [73.6, linear([206, 222, 238])]];
  function paper(t, warm) {
    let i = 0; while (i < PAPER.length - 2 && t >= PAPER[i + 1][0]) i++;
    const u = smooth(PAPER[i][0], PAPER[i + 1][0], t), w = linear([255, 222, 172]);
    return PAPER[i][1].map((v, j) => lerp(lerp(v, PAPER[i + 1][1][j], u), w[j], warm));
  }

  let mode = 'load', modeT = 0, playing = false, tc = T0, tcWant = null, rate = 0, across = 0, up = 0, piv = 0, warm = 0, together = 0, met = false, side = false, holdStill = 0, idle = 0, time = 0;
  const ptr = { x: 0, y: 0, in: false, drag: null, touch: false };
  const cam = { az: -1.25, el: .20, dist: 8.2, ct: T0, sx: 0, sy: 0, ap: 1.6, fov: 28 };
  const was = [null, null]; let kick = 0;
  const setMode = m => { mode = m; modeT = 0; };

  /* ---- words ---- */
  let said = '', sayTimer = 0;
  function speak(big, small = '') {
    const k = big + '|' + small; if (k === said) return; said = k; clearTimeout(sayTimer);
    say.classList.add('off'); if (!big) return;
    sayTimer = setTimeout(() => { say.children[0].textContent = big; say.children[1].textContent = small; say.classList.remove('off'); }, 260);
  }
  const local = (n, y = -.15) => tc + slope(across) * (who(tc, n) - piv) + slope(up) * y;
  function caption() {
    if (mode === 'load' || mode === 'intro') return [''];
    if (mode === 'cut') return modeT > .9 ? ['Cut it anywhere and there is a picture.'] : [''];
    if (mode === 'rewind') return [''];
    if (side) return ['Both of them are still in there.', 'Drag along the stick to move the cut.'];
    if (mode === 'end') {
      if (met && together < .4) return ['They never did share it.', 'Except at one angle.'];
      if (met) return modeT < 4 ? ['From this angle, they did.'] : ['From this angle, they did.', 'One cut through both of them, five years apart. Nobody is liable.'];
      if (modeT < 1.2) return [''];
      return ['They never did share it.', modeT > 4 ? (ptr.touch ? 'But you are holding the saw. Drag left across the glass and tilt it back to him.' : 'But you are holding the saw. Move left and tilt it back to him.') : ''];
    }
    const t = tc;
    if (t > -.5 && t < 6.4) return ['Murray is on the left. Dale is on the right.', ptr.touch ? 'Drag across the glass to tilt the saw. A tilted cut is earlier on one side than the other.' : 'Move the mouse to tilt the saw. A tilted cut is earlier on one side than the other.'];
    if (t > 7.9 && t < 13.9) return ['One cheeseburger.'];
    if (t > 15.4 && t < 20.7) {
      const d = local(1) - local(0);
      return Math.abs(d) < .28 ? ['They swung at the same moment.', 'Cut square, nobody is liable. Tilt the saw.']
        : d > 0 ? ['Dale swung first.', 'At this angle Dale is liable. Tilt the other way.'] : ['Murray swung first.', 'At this angle Murray is liable. Tilt the other way.'];
    }
    if (t > 23 && t < 31.5) return ['This went on for some time.'];
    if (t > 34.5 && t < 41) return ['In all weathers.'];
    if (t > 47.5 && t < 56) return ['Past retirement.'];
    if (t > 58.6 && t < 62.2) return ['Then they sat down.'];
    if (t > 64 && t < 67.2) return ['Murray broke it in half.'];
    if (t > 67.7 && t < 70.6) return ['Dale pretended not to see.'];
    if (t > 72.9) return ['Dale turned round too late.'];
    return [''];
  }

  /* ---- the stick along the bottom: the same rod from above, with the cut drawn on it ---- */
  const sc = stick.getContext('2d'); let plan = null, SW = 0, SH = 0, dpr = 1;
  const A = -3, B = 84, sx = t => (t - A) / (B - A) * SW, sy = x => SH * (.5 + x * .47);
  function drawPlan() {
    dpr = Math.min(2, devicePixelRatio || 1); SW = stick.clientWidth; SH = stick.clientHeight; if (!SW) return;
    stick.width = SW * dpr; stick.height = SH * dpr; plan = document.createElement('canvas'); plan.width = stick.width; plan.height = stick.height;
    const c = plan.getContext('2d'); c.scale(dpr, dpr); c.lineCap = c.lineJoin = 'round';
    for (const [n, col] of [[1, '#1d50c4'], [0, '#cc1b30']]) {
      c.strokeStyle = col; const stop = n ? B : 72; let px = null, py;
      for (let t = A; t <= stop; t += .08) { const x = sx(t), y = sy(who(t, n)); if (px !== null) { c.lineWidth = lerp(1.2, 5.5, smooth(-1, 24, t)) * (n ? 1 : 1 - smooth(71, 72, t) * .8); c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke(); } px = x; py = y; }
    }
  }
  function drawStick() {
    if (!plan) return; const W = stick.width, H = stick.height, s = slope(across), t = x => tc + s * (x - piv);
    sc.setTransform(1, 0, 0, 1, 0, 0); sc.clearRect(0, 0, W, H); sc.scale(dpr, dpr);
    const cut = () => { sc.beginPath(); sc.moveTo(0, 0); sc.lineTo(sx(t(-1.06)), 0); sc.lineTo(sx(t(1.06)), SH); sc.lineTo(0, SH); sc.closePath(); };
    sc.save(); sc.globalAlpha = .28; sc.drawImage(plan, 0, 0, SW, SH); sc.globalAlpha = 1;
    cut(); sc.clip(); sc.fillStyle = 'rgba(255,255,255,.55)'; sc.fillRect(0, 0, SW, SH); sc.drawImage(plan, 0, 0, SW, SH); sc.restore();
    sc.strokeStyle = 'rgba(42,26,44,.55)'; sc.lineWidth = 1.2; sc.beginPath(); sc.moveTo(0, .6); sc.lineTo(SW, .6); sc.moveTo(0, SH - .6); sc.lineTo(SW, SH - .6); sc.stroke();
    sc.strokeStyle = '#2a1a2c'; sc.lineWidth = 2.6; sc.beginPath(); sc.moveTo(sx(t(-1.06)), 0); sc.lineTo(sx(t(1.06)), SH); sc.stroke();
    for (const [n, col] of [[0, '#cc1b30'], [1, '#1d50c4']]) { const x = who(t(who(tc, n)), n), tt = t(x); if (!n && tt > 72.2) continue; sc.fillStyle = '#fff'; sc.strokeStyle = col; sc.lineWidth = 3; sc.beginPath(); sc.arc(sx(tt), sy(x), 5, 0, 7); sc.fill(); sc.stroke(); }
  }
  const spanM = $('dm').querySelector('span'), spanD = $('dd').querySelector('span'); let lastM = '', lastD = '';
  function dates() {
    const a = local(0), b = local(1), m = a > 72.2 ? (when(b).text === when(72.2).text ? '' : '1949 to 2019') : when(a).text, d = when(b).text;
    if (m !== lastM) spanM.textContent = lastM = m; if (d !== lastD) { spanD.textContent = lastD = d; stick.setAttribute('aria-valuenow', new Date(when(tc).ms).getUTCFullYear()); stick.setAttribute('aria-valuetext', d); }
  }

  /* ---- hands ---- */
  const centre = () => { const w = innerWidth, h = innerHeight; return [w / 2 + cam.sx * h / 2, h / 2 - cam.sy * h / 2]; };
  function point(e) {
    const [cx, cy] = centre(); ptr.touch = e.pointerType === 'touch';
    ptr.x = clamp((e.clientX - cx) / (innerWidth * .42), -1, 1); ptr.y = clamp((e.clientY - cy) / (innerHeight * .46), -1, 1); ptr.in = true; idle = 0;
  }
  addEventListener('pointermove', e => {
    if (ptr.drag && ptr.drag.id === e.pointerId && !ptr.touch) { idle = 0; ptr.drag.go = ptr.drag.go || Math.abs(e.clientX - ptr.drag.x0) > 4; if (ptr.drag.go) scrub(ptr.drag.t0 + (e.clientX - ptr.drag.x0) * .022); return; }
    if (e.pointerType === 'touch' && !ptr.drag) return;
    point(e);
  });
  canvas.addEventListener('pointerdown', e => { if (mode === 'load' || mode === 'intro') return; canvas.setPointerCapture(e.pointerId); ptr.touch = e.pointerType === 'touch'; ptr.drag = { id: e.pointerId, x0: e.clientX, t0: tc }; if (ptr.touch) point(e); else canvas.classList.add('held'); });
  const release = () => { ptr.drag = null; canvas.classList.remove('held'); if (ptr.touch && mode !== 'end') ptr.in = false; };
  addEventListener('pointerup', release); addEventListener('pointercancel', release);
  document.documentElement.addEventListener('pointerleave', () => { if (mode !== 'end') ptr.in = false; });
  function scrub(t) { if (mode === 'load' || mode === 'intro' || (mode === 'end' && t >= END)) return; tcWant = clamp(t, FIRST, END); holdStill = .9; idle = 0; if (mode !== 'play') { met = false; begin(); } playing = true; }
  function begin() { setMode('play'); $('desk').classList.remove('off'); $('tools').classList.remove('off'); if (!plan) drawPlan(); }
  canvas.addEventListener('wheel', e => { e.preventDefault(); scrub((tcWant ?? tc) + clamp(e.deltaY + e.deltaX, -160, 160) * .012); }, { passive: false });
  const stickAt = e => { const r = stick.getBoundingClientRect(); scrub(A + (e.clientX - r.left) / r.width * (B - A)); };
  let onStick = false;
  stick.addEventListener('pointerdown', e => { onStick = true; stick.setPointerCapture(e.pointerId); stickAt(e); e.stopPropagation(); });
  stick.addEventListener('pointermove', e => { if (onStick) stickAt(e); });
  stick.addEventListener('pointerup', () => { onStick = false; });
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.key === ' ' || e.key === 'Enter') && e.target instanceof HTMLButtonElement) return;
    if (mode === 'load' || mode === 'intro') return;
    if (e.key === ' ') { e.preventDefault(); if (mode === 'play') playing = !playing; }
    else if (e.key === 'ArrowRight') scrub((tcWant ?? tc) + .5); else if (e.key === 'ArrowLeft') scrub((tcWant ?? tc) - .5);
    else if (e.key === 'Home') scrub(FIRST); else if (e.key === 'End') scrub(END);
    else if (e.key === 'm') $('hush').click(); else if (e.key === 's') $('side').click();
  });
  $('hush').onclick = () => { const m = SOUND.isOn(); SOUND.mute(m); $('hush').setAttribute('aria-pressed', m); $('hush').textContent = m ? 'Sound on' : 'Sound off'; };
  $('side').onclick = () => { side = !side; $('side').setAttribute('aria-pressed', side); $('side').textContent = side ? 'Back to the cut' : 'See the whole stick'; };
  $('go').onclick = () => {
    SOUND.start(); $('title').classList.add('off'); $('start').classList.add('off'); setMode('cut'); tc = FIRST_CUT + 15; ptr.in = false;
  };
  const FIRST_CUT = 48.2; // Dale in mid-air, aged fifty-odd
  let rewindFrom = FIRST_CUT;
  document.addEventListener('visibilitychange', () => SOUND.rest(document.hidden));

  /* ---- one frame ---- */
  function think(dt) {
    modeT += dt; time += dt; idle += dt; const tc0 = tc, a0 = across; rate = 0;
    const live = mode === 'play' || mode === 'end';
    if (mode === 'cut') {
      const k = clamp(modeT / 1.25); tc = FIRST_CUT + 15 * (1 - k) ** 3;
      if (modeT > 4.9) { rewindFrom = tc; setMode('rewind'); }
    } else if (mode === 'rewind') {
      const L = calm ? .01 : 3.4, k = clamp(modeT / L); tc = lerp(rewindFrom, FIRST, k * k * (3 - 2 * k));
      if (k >= 1) { playing = true; begin(); }
    } else if (mode === 'play') {
      if (tcWant !== null) {
        tc += (tcWant - tc) * (1 - Math.exp(-dt * 9)); holdStill -= dt; if (ptr.drag && ptr.drag.go || onStick) holdStill = .9;
        if (holdStill < 0 && Math.abs(tcWant - tc) < .05) tcWant = null;
      } else if (playing) { rate = pace(tc) * clamp((END - tc) * 1.6 + .04); tc = Math.min(END, tc + rate * dt); }
      if (tc >= END - .02) { tc = END; tcWant = null; setMode('end'); met = false; idle = 0; }
    }
    /* the tilt */
    const fin = smooth(73.2, 75.5, tc); let wantA = 0, wantU = 0;
    if (live && ptr.in && !(ptr.drag && !ptr.touch)) {
      const mag = Math.abs(ptr.x), best = angle(REUNION);
      const free = Math.sign(-ptr.x) * 60 * DEG * Math.max(0, (mag - .05) / .95) ** 1.35;
      const last = ptr.x < 0 ? best * Math.min(1, (Math.max(0, mag - .05) / .62) ** 1.2) : -46 * DEG * mag ** 1.5;
      wantA = lerp(free, last, fin); wantU = Math.sign(ptr.y) * (Math.max(0, Math.abs(ptr.y) - .3) / .7) ** 1.4 * 34 * DEG * (1 - fin);
    } else if (live && ptr.drag) { wantA = across; wantU = up; }
    else if (mode === 'play' && !calm) wantA = Math.sin(time * .5) * 6 * DEG * (1 - fin);
    /* nobody touching it: the saw knows where to go */
    if (mode === 'end' && (idle > 15 || (met && side))) wantA = angle(REUNION);
    if (mode === 'cut') wantA = Math.sin(clamp((modeT - 2.6) / 2) * Math.PI * 2) * 24 * DEG * (calm ? 0 : 1);
    const k = 1 - Math.exp(-dt * (mode === 'end' ? 3.2 : 7)); across += (wantA - across) * k; up += (wantU - up) * k; piv = .38 * smooth(72.5, 75, tc);
    const ok = mode === 'end' ? smooth(7.9, 9.2, slope(across)) : 0; together += (ok - together) * (1 - Math.exp(-dt * 3)); warm += ((met ? ok * .72 : 0) - warm) * (1 - Math.exp(-dt * .9));
    if (mode === 'end' && !met && together > .8) { met = true; modeT = 0; SOUND.chime(); }

    /* a blow is felt when the cut reaches the person it lands on */
    for (const n of [0, 1]) { const l = local(n); if (live && was[n] !== null && (was[n] - 18.5) * (l - 18.5) <= 0 && Math.abs(l - was[n]) > 1e-5 && Math.abs(l - was[n]) < .6) kick = 1; was[n] = l; }
    if (live) for (const [t] of FILM.clashes) if (tc0 < t && tc >= t) kick = Math.max(kick, .32);
    kick *= Math.exp(-dt * 7);

    /* the camera */
    const sl = slope(across), port = innerWidth / innerHeight, narrow = port < 1; let c;
    if (mode === 'load') c = { az: -1.12, el: .24, dist: 8.6, ct: tc - 3, sx: .1, sy: -.26, ap: 1.4, k: 2 };
    else if (mode === 'intro') c = { az: -1.22 + .1 * Math.sin(time * .13), el: .22, dist: 7.0, ct: 52 - 5 * Math.sin(modeT * .1), sx: 0, sy: -.26, ap: 1.7, k: .8 };
    else if (side) c = { az: -1.24, el: .30, dist: narrow ? 21 : 12.5, ct: tc - 9, sx: 0, sy: .02, ap: .8, k: 2.2 };
    else {
      const right = clamp(-across / (60 * DEG)), left = clamp(across / (72 * DEG));
      const long = left * fin; /* a steep cut is only undistorted seen along the stick */
      c = { az: -.62 + .50 * right + .41 * long, el: .20 - .07 * long, dist: 5.95 + .3 * left + 6.0 * long, fov: 28 - 11.5 * long, ct: tc - sl * piv * .8, sx: narrow ? 0 : -.36 - .13 * long - .05 * left * (1 - fin), sy: narrow ? .22 : .09, ap: 2, k: mode === 'cut' ? 2.6 : 3.2 };
      c.az += .035 * Math.sin(time * .31); c.el += .015 * Math.sin(time * .23);
    }
    c.fov = c.fov || 28; if (narrow && !side) c.dist *= clamp(1.02 / port, 1, 2.1);
    const m = 1 - Math.exp(-dt * c.k); for (const n of ['az', 'el', 'dist', 'sx', 'sy', 'ap', 'fov']) cam[n] += (c[n] - cam[n]) * m;
    /* follow the cut exactly once it is ours; drift towards it before that */
    if (mode === 'load' || mode === 'intro') cam.ct += (c.ct - cam.ct) * (mode === 'load' ? 1 - Math.exp(-dt * 5) : 1 - Math.exp(-dt * .7));
    else { cam.off = (cam.off ?? cam.ct - tc); const d = c.ct - tc; if (mode === 'cut' && modeT < 1.3) cam.off = cam.ct - tc; cam.off += (d - cam.off) * m; cam.ct = tc + cam.off; }

    if (live || mode === 'cut' || mode === 'rewind') {
      const speed = Math.abs(tc - tc0) / Math.max(dt, .001), turn = Math.abs(across - a0) / Math.max(dt, .001);
      const w = { M: local(0), D: local(1), C: tc }; if (mode === 'cut' && modeT < 1.3) w.M = w.D = w.C;
      SOUND.sweep(w, rate, { M: who(tc, 0) * .8, D: who(tc, 1) * .8, C: 0 });
      SOUND.grind(speed * .25 + turn * 1.4, Math.abs(across) / DEG, smooth(34, 35, tc) * (1 - smooth(40.5, 42, tc)));
      SOUND.coda(mode === 'end', together);
    }
    speak(...caption()); say.classList.toggle('up', side);
    if (live) { dates(); drawStick(); }
  }

  /* resolution follows what the machine can do */
  let scale = 1, patience = 90, sinceUp = 1e9, slow = 0, quick = 0;
  const need = () => { const p = Math.min(devicePixelRatio || 1, 1.5), px = innerWidth * innerHeight * p * p; return p * Math.min(1, Math.sqrt(2.1e6 / px)); };
  function size() {
    const p = need(), w = Math.round(innerWidth * p), h = Math.round(innerHeight * p); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    GLASS.resize(w * scale, h * scale);
  }
  function pacing(ms) {
    if (ms > 250) return;
    sinceUp++;
    if (ms > 23) { slow += ms > 40 ? 2 : 1; quick = 0; } else { slow = Math.max(0, slow - .5); quick++; }
    if (slow > 16 && scale > .5) {
      if (sinceUp < 150) patience = Math.min(1400, patience * 2); // that was too much to ask; ask less often
      scale = Math.max(.5, scale * (ms > 40 ? .8 : .9)); slow = quick = 0; size();
    } else if (quick > patience && scale < 1) { scale = Math.min(1, scale * 1.12); quick = 0; sinceUp = 0; size(); }
  }

  function view() {
    const ce = Math.cos(cam.el), d = [Math.sin(cam.az) * ce, Math.sin(cam.el), Math.cos(cam.az) * ce], r = [Math.cos(cam.az), 0, -Math.sin(cam.az)];
    const u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]], tz = (cam.ct - tc) * Z;
    return { pos: [d[0] * cam.dist, Math.max(-.7, d[1] * cam.dist), tz + d[2] * cam.dist], view: new Float32Array([...r, ...u, ...d]), foc: 1 / Math.tan(cam.fov / 2 * DEG), shift: calm ? [cam.sx, cam.sy] : [cam.sx + kick * .016 * Math.sin(time * 71), cam.sy + kick * .012 * Math.sin(time * 93)], focus: cam.dist - (mode === 'load' || mode === 'intro' || side ? .8 : .1), ap: cam.ap };
  }
  function paint() {
    const shown = mode === 'load' || mode === 'intro' ? cam.ct : tc;
    GLASS.draw({ tc, sig: slope(across), tau: slope(up), piv, cam: view(), paper: paper(shown, warm), time, steps: maker ? 60 : 90 });
  }

  let prev = 0, maker = null, chunk = 10;
  function frame(now) {
    const ms = now - prev, dt = clamp(ms / 1000, 0, .05); prev = now;
    if (maker) {
      const r = maker.next(chunk);
      if (r.done) { maker = null; tc = T1; setMode('intro'); $('year').classList.add('off'); $('year').style.display = 'none'; $('go').classList.remove('off'); scale = small ? .8 : 1; size(); slow = 0; }
      else if (r.value !== null) { if (!GLASS.size()[0]) size(); tc = Math.max(T0 + .05, r.value); chunk = clamp(Math.round(chunk * (ms < 34 ? 1.15 : ms > 60 ? .85 : 1)), 6, 48); $('year').textContent = `Drawing the glass: ${new Date(when(tc).ms).getUTCFullYear()}`; }
      if (r.value === null) { requestAnimationFrame(frame); return; }
      think(dt); paint(); requestAnimationFrame(frame); return;
    }
    think(dt); paint(); pacing(ms); requestAnimationFrame(frame);
  }
  function fail(text) { maker = null; $('lede').textContent = text; $('title').classList.remove('off'); $('start').classList.add('off'); }
  addEventListener('resize', () => { if (GLASS.size()[0]) size(); drawPlan(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The glass broke. Reload the page to pull another stick.'); });
  $('year').textContent = 'Drawing the glass';
  const guard = f => now => { try { f(now); } catch (e) { console.error(e); fail(e.message === 'no-webgl2' ? 'This stick needs WebGL 2, and this browser does not have it.' : 'The glass cracked in the kiln. Reload the page to try again.'); } };
  const small = Math.min(innerWidth, innerHeight) < 560 || matchMedia('(pointer: coarse)').matches; scale = .6;
  maker = GLASS.make(canvas, small); frame = guard(frame); requestAnimationFrame(frame);
})();
