// The bell rope, the notices, and the pointer.
(() => {
  const { clamp, damp, mix, smooth } = EV, $ = s => document.querySelector(s);

  EV.ui = {
    start(sim, dir) {
      const cv = $('#rope'), x = cv.getContext('2d'), stage = $('#c'), body = document.body, N = 30;
      dir.steady = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let W = 0, H = 0, D = 1, P = [], grab = null, ext = 0, ev = 0, rung = false, auto = 0, seen = 1, idle = 0, hide = 0, hover = false, started = false;
      const X0 = () => innerWidth - clamp(innerWidth * 0.13, 58, 210), LEN = () => clamp(innerHeight * 0.66, 300, 760);
      const fit = () => { D = Math.min(devicePixelRatio || 1, 2); W = 260; H = innerHeight; cv.width = W * D; cv.height = H * D; cv.style.width = W + 'px'; cv.style.height = H + 'px'; cv.style.left = X0() - W / 2 + 'px'; P = Array.from({ length: N }, (_, i) => ({ x: W / 2, y: -40 + i * LEN() / (N - 1), px: W / 2, py: -40 + i * LEN() / (N - 1) })); };
      fit(); addEventListener('resize', fit);

      const toll = p => { EV.sound.start(); sim.toll(p); if (!started) { started = true; body.classList.add('begun'); $('#ring').textContent = 'Ring the bell'; } };
      const pull = () => { EV.sound.start(); if (!grab && auto <= 0) auto = 0.62; };
      const local = e => ({ x: e.clientX - (X0() - W / 2), y: e.clientY });
      const near = q => { let b = 1e9, k = 0; P.forEach((p, i) => { if (i < 4) return; const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < b) { b = d; k = i; } }); return b < 34 ? k : -1; };
      cv.addEventListener('pointerdown', e => { const q = local(e), k = near(q); if (k < 0) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); grab = { k, x: q.x, y: q.y, y0: q.y, e0: ext, t: performance.now(), far: 0 }; rung = false; EV.sound.start(); });
      cv.addEventListener('pointermove', e => { const q = local(e); hover = near(q) >= 0; cv.style.cursor = grab ? 'grabbing' : hover ? 'grab' : ''; wake(); if (grab) { grab.x = q.x; grab.y = q.y; grab.far = Math.max(grab.far, Math.abs(q.y - grab.y0)); } });
      const drop = () => { if (!grab) return; EV.sound.start(); const tap = grab.far < 8 && performance.now() - grab.t < 400; grab = null; if (tap && !rung) pull(); };
      cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop); cv.addEventListener('pointerleave', () => { hover = false; });
      // Only the rope itself takes the pointer; the rest of its canvas lets clicks through.
      addEventListener('pointermove', e => { if (!grab) cv.style.pointerEvents = near(local(e)) >= 0 ? 'auto' : 'none'; }, true);
      addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && !grab) cv.style.pointerEvents = near(local(e)) >= 0 ? 'auto' : 'none'; }, true);

      const wake = () => { idle = 0; body.classList.remove('idle'); };
      $('#ring').addEventListener('click', pull);
      $('#mute').addEventListener('click', () => { const m = !EV.sound.muted; EV.sound.mute(m); $('#mute').textContent = m ? 'sound on' : 'sound off'; });
      $('#again').addEventListener('click', () => { $('#load').textContent = 'Waiting for low water'; body.classList.remove('ready'); setTimeout(() => { body.classList.remove('done', 'begun', 'told'); started = false; sim.restart(); dir.reset(); EV.R.clearTrail(); EV.R.newSky(); $('#ring').textContent = 'Ring it anyway'; body.classList.add('ready'); }, 2200); });
      if (matchMedia('(pointer: coarse)').matches) $('#hint').textContent = 'Tap the sand to lead it somewhere. Drag to look round.';

      // Looking round, and leading the way.
      const T = new Map(); let down = null, pinch = 0;
      stage.addEventListener('pointerdown', e => { T.set(e.pointerId, e); stage.setPointerCapture(e.pointerId); down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, far: 0 }; wake(); });
      stage.addEventListener('pointermove', e => {
        wake(); dir.point(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); if (!T.has(e.pointerId)) return; T.set(e.pointerId, e);
        if (T.size === 2) { const [a, b] = [...T.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch && started) dir.zoom((pinch - d) * 4); pinch = d; down.far = 99; return; }
        const dx = e.clientX - down.lx, dy = e.clientY - down.ly; down.far += Math.hypot(dx, dy); down.lx = e.clientX; down.ly = e.clientY; if (down.far > 8 && started) { dir.drag(dx, dy); stage.style.cursor = 'grabbing'; }
      });
      const up = e => { const was = T.delete(e.pointerId); pinch = 0; stage.style.cursor = ''; if (!was || !down || down.far > 8 || e.type === 'pointercancel') return; const r = dir.ray(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); if (r.d[1] < -0.004) { const t = (0.2 - r.o[1]) / r.d[1], p = [r.o[0] + r.d[0] * t, r.o[2] + r.d[2] * t]; if (t > 0 && t < 700) sim.lead(p[0], p[1]); } };
      stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
      stage.addEventListener('wheel', e => { e.preventDefault(); if (started) dir.zoom(e.deltaY); }, { passive: false });
      addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; wake(); const k = e.key; if ((k === ' ' || k === 'Enter') && !/BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); pull(); } else if (k === 'm') $('#mute').click(); else if (started && k.startsWith('Arrow')) { e.preventDefault(); dir.drag(k === 'ArrowLeft' ? 40 : k === 'ArrowRight' ? -40 : 0, k === 'ArrowUp' ? 40 : k === 'ArrowDown' ? -40 : 0); } else if (k === 'Escape') dir.release(); });

      const COL = ['#a5142c', '#efe6d2', '#1d3f8f'];
      this.frame = dt => {
        idle += dt; if (started && idle > 3.2) body.classList.add('idle');
        const show = !started || idle < 3.2 || grab || auto > 0 ? 1 : 0; seen = damp(seen, show, show ? 6 : 2.2, dt); hide = damp(hide, started ? 1 : 0, 1.6, dt);
        if (sim.act === 'walk' && sim.t > 1.5) body.classList.add('told'); if (sim.act === 'after' && sim.t > 25) body.classList.add('done');
        // Rope: Verlet, hung from a wheel that pays out when pulled.
        const L = LEN(), seg = L / (N - 1), up = -hide * (L - clamp(innerHeight * 0.30, 170, 300));
        if (auto > 0) { auto -= dt; ext = damp(ext, 150, 9, dt); ev = 0; } else if (grab) { const want = clamp(grab.e0 + grab.y - grab.y0, -20, 210); ext = damp(ext, want, 16, dt); ev = 0; } else { ev += (-ext * 26 - ev * 3.4) * dt; ext += ev * dt; }
        if (ext > 92 && !rung) { rung = true; toll(clamp(0.75 + (ext - 92) / 160, 0.75, 1.25)); } if (ext < 30 && !grab) rung = false;
        const st = 1 / 120; for (let s = 0, n = Math.min(6, Math.max(1, Math.round(dt / st))); s < n; s++) {
          for (let i = 1; i < N; i++) { const p = P[i], vx = (p.x - p.px) * 0.992, vy = (p.y - p.py) * 0.992; p.px = p.x; p.py = p.y; p.x += vx + Math.sin(sim.time * 0.9 + i * 0.12) * 0.004 * i / N; p.y += vy + 0.16; }
          P[0].x = W / 2; P[0].y = -40 + up + ext; if (grab) { const g = P[grab.k]; g.x += (grab.x - g.x) * 0.5; g.y += (grab.y - g.y) * 0.12; }
          for (let r = 0; r < 14; r++) for (let i = 1; i < N; i++) { const a = P[i - 1], b = P[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, k = (d - seg) / d; if (i === 1) { b.x -= dx * k; b.y -= dy * k; } else { a.x += dx * k * 0.5; a.y += dy * k * 0.5; b.x -= dx * k * 0.5; b.y -= dy * k * 0.5; } }
        }
        x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, W, H); if (seen < 0.01) return; x.globalAlpha = clamp(seen);
        const dark = mix(1, 0.42, smooth(0.35, 0.95, sim.dusk)), sh = c => { const n = parseInt(c.slice(1), 16); return `rgb(${(n >> 16) * dark | 0},${(n >> 8 & 255) * dark | 0},${(n & 255) * dark * (1 + 0.12 * (1 - dark)) | 0})`; };
        const at = t => { const f = clamp(t) * (N - 1), i = Math.min(N - 2, Math.floor(f)), u = f - i, a = P[i], b = P[i + 1], p = P[Math.max(0, i - 1)], q = P[Math.min(N - 1, i + 2)], c = (k0, k1, k2, k3) => 0.5 * (2 * k1 + (k2 - k0) * u + (2 * k0 - 5 * k1 + 4 * k2 - k3) * u * u + (3 * k1 - k0 - 3 * k2 + k3) * u * u * u); return [c(p.x, a.x, b.x, q.x), c(p.y, a.y, b.y, q.y)]; };
        x.lineCap = 'round'; x.lineJoin = 'round';
        const path = (a, b, w, c) => { x.beginPath(); for (let i = 0; i <= 40; i++) { const p = at(a + (b - a) * i / 40); i ? x.lineTo(...p) : x.moveTo(...p); } x.lineWidth = w; x.strokeStyle = c; x.stroke(); };
        path(0, 1, 6.5, sh('#6f5a3c')); path(0, 1, 4.2, sh('#b79a6b')); // hemp, then its lay
        x.lineWidth = 1.1; x.strokeStyle = sh('#7d6644'); x.beginPath(); for (let i = 0; i < 150; i++) { const p = at(i / 150), q = at((i + 0.7) / 150); x.moveTo(p[0] - 2, p[1]); x.lineTo(q[0] + 2, q[1]); } x.stroke();
        // The sally: tufted wool, barber-striped.
        const s0 = 0.60, s1 = 0.86, n = 120; for (let i = 0; i <= n; i++) { const u = i / n, p = at(s0 + (s1 - s0) * u), q = at(s0 + (s1 - s0) * u + 0.004), a = Math.atan2(q[1] - p[1], q[0] - p[0]), r = 11.5 * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * u)), 0.42); for (let k = -5; k <= 5; k++) { const v = k / 5, c = COL[Math.floor(((u * 7.5 + v * 0.42) % 3 + 3) % 3)], j = Math.sin(i * 12.9 + k * 78.2) * 1.3, X = p[0] + Math.cos(a + 1.5708) * v * r, Y = p[1] + Math.sin(a + 1.5708) * v * r; x.strokeStyle = sh(c); x.globalAlpha = clamp(seen) * (1 - 0.34 * v * v); x.lineWidth = 2.6; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(a + 1.5708 * v * 0.8) * 3 + j, Y + Math.sin(a) * 3.4 + 1.4); x.stroke(); } }
        x.globalAlpha = clamp(seen); const e = at(1), e2 = at(0.95); path(0.95, 1, 8.5, sh('#8d754d')); x.beginPath(); x.ellipse(e[0] + 7, e[1] - 16, 6, 19, -0.12 + (e[0] - e2[0]) * 0.02, 0, 6.3); x.lineWidth = 5; x.strokeStyle = sh('#6f5a3c'); x.stroke(); x.lineWidth = 3; x.strokeStyle = sh('#b79a6b'); x.stroke();
      };
    },
  };
})();
