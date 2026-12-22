'use strict';
/* Camera, story and controls. */
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches; // no flying about unless you do the flying
const $ = s => document.querySelector(s), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

class Show {
  constructor(pic) {
    this.pic = pic; this.sim = new Sim(pic.radii, (Math.random() * 1e9) | 0); this.t = 0; this.on = false; this.onT = 0; this.lamp = 0; this.pol = .6;
    this.p = [2.7, 2.1, 8.4]; this.look = [0, 1.62, 0]; this.focal = 1.75; this.focus = 6; this.apt = .010; this.shift = [.0, 0]; this.inside = false; this.squeeze = 0;
    this.az = .3; this.el = .05; this.dist = 7.0; this.manual = 0; this.shot = 'wide'; this.shotT = 0; this.star = null; this.scale = .62; this.newAt = 38; this.drops = 0; this.said = {};
    this.cam = { m: new Float32Array(9) };
  }

  begin() { if (this.on) return; this.on = true; this.beatRate = .432; /* half a turn, one full climb of the stripes, every two bars */ this.onT = 0; this.sim.sugarGoal = .10; }

  cast() { // who falls in when
    const s = this.sim, T = this.onT;
    while (this.drops < 6 && T > 5.5 + this.drops * 2.75) { s.drop(false); this.drops++; s.sugarGoal = .22 + .46 * this.drops / 6; }
    if (this.drops === 6 && T > this.newAt && s.raisins.length < GEO.MAXR && !s.raisins.some(r => r.fresh)) { this.newcomer = s.drop(true, .30, .42); this.newAt = 1e9; }
  }

  direct(dt) { // desired camera for the current shot
    const T = this.onT, s = this.sim; this.shotT += dt; const held = this.manual; this.manual = Math.max(0, this.manual - dt);
    const go = n => { this.shot = n; this.shotT = 0; this.star = null; };
    if (held > 0 && !this.manual) { this.az0 = undefined; if (this.inside) { this.fa = this.az; go('follow'); } else { this.wideA = this.az - .32; this.high = false; go('wide'); } } // hand back to the director
    if (this.manual > 0) {
      const inn = this.dist < 1.04, d = this.dist, e = this.el, y0 = inn ? clamp(1.5 + this.lift, .2, 2.8) : 1.62;
      let P = [Math.sin(this.az) * Math.cos(e) * d, y0 + Math.sin(e) * d, Math.cos(this.az) * Math.cos(e) * d]; let L = [0, y0, 0];
      if (inn) { P = [Math.sin(this.az) * d * .93, clamp(y0, .12, 2.86), Math.cos(this.az) * d * .93]; const k = 1.2, tilt = -this.lift * .42; L = [P[0] - Math.sin(this.az) * k, P[1] + tilt * k, P[2] - Math.cos(this.az) * k]; }
      else P[1] = Math.max(-.2, P[1]);
      return { P, L, f: inn ? .92 : mix(1.35, 1.75, ease((d - 1.2) / 4)), F: inn ? .8 : d - .5, k: 5, A: inn ? .012 : .006 };
    }
    if (!this.on) { const a = .32 + .10 * Math.sin(this.t * .09); return { P: [Math.sin(a) * 8.8, 2.5, Math.cos(a) * 8.8], L: [0, 1.78, 0], f: 1.75, F: 8.3, k: .8, A: .005 }; }
    if (this.shot === 'wide') { const a = .32 - this.shotT * .021 + (this.wideA || 0), d = mix(8.6, 6.3, ease(this.shotT / 34)); if (this.shotT > (this.wideLen || 33) && !CALM) go('dive'); this.az = a; const u = ease(this.shotT / 30);
      if (this.high) { const e = mix(4.6, 6.6, u); return { P: [Math.sin(a) * e, mix(5.6, 1.9, u), Math.cos(a) * e], L: [0, mix(2.05, 1.55, u), 0], f: 1.75, F: e - .2, k: .9, A: .006 }; } // from above, coming down
      return { P: [Math.sin(a) * d, mix(2.45, 1.9, u), Math.cos(a) * d], L: [0, mix(1.78, 1.55, u), 0], f: 1.75, F: d - .45, k: .8, A: .006 }; }
    if (this.shot === 'dive') { if (this.az0 === undefined) this.az0 = Math.atan2(this.p[0], this.p[2]); const u = this.shotT / 13, d = mix(6.3, .74, 1 - (1 - ease(u)) ** 1.5), a = this.az0 - this.shotT * .012; if (u > 1.05) { this.az0 = undefined; go('follow'); } this.az = a; return { P: [Math.sin(a) * d, mix(1.9, 1.35, ease(u)), Math.cos(a) * d], L: [0, mix(1.55, 1.35, ease(u)), 0], f: d > 1.04 ? 1.6 : 1.0, F: d > 1.2 ? d - .4 : .9, k: 2.2, A: d > 1.04 ? .006 : .012 }; }
    // inside: keep one dancer in frame, from across the glass
    if (!this.star || this.shotT > this.starLen) { const fresh = s.raisins.find(r => r.fresh), c = s.raisins.filter(r => r !== this.star && r.mode !== 'air'); const best = c.sort((a, b) => (b.mode === 'rise') * (3 - b.p[1]) - (a.mode === 'rise') * (3 - a.p[1])); this.star = fresh && !this.metNew ? (this.metNew = true, fresh) : best[0] || s.raisins[0]; this.shotT = 0; this.starLen = 15; this.count = (this.count || 0) + 1; this.side = this.count % 2 ? 1 : -1; this.near = this.count % 3 === 1 ? .60 : this.count % 3 === 2 ? .95 : 1.25; this.under = !fresh && this.count % 4 === 3; if (this.count > 7 && !fresh) { this.count = 0; this.wideA = this.az - .32; this.wideLen = 32; this.high = true; go('wide'); this.star = null; return this.direct(0); } if (this.count > 7) this.count = 4; }
    if (this.debutT > 0) { this.debutT -= dt; if (this.debutT <= 0) { this.count = 0; this.wideA = this.az - .32; this.wideLen = 38; this.high = false; go('wide'); return this.direct(0); } }
    const r = this.star; if (this.blocked(this.p, r.p)) { if ((this.hidT = (this.hidT || 0) + dt) > .5) { this.hidT = -3; this.side = [.55, -.55, 1.15, -1.15, 1.8, -1.8].find(o => { const a = Math.atan2(r.p[0], r.p[2]) + Math.PI + o; return !this.blocked([Math.sin(a) * .74, r.p[1], Math.cos(a) * .74], r.p); }) / .55 || -this.side; } } else this.hidT = Math.min(0, this.hidT || 0);
    let a = Math.atan2(r.p[0], r.p[2]) + Math.PI + this.side * .55 - this.shotT * .03; if (this.fa === undefined || this.shotT === 0) { this.fa = this.fa ?? this.az; } let da = a - this.fa; da -= Math.round(da / 6.28319) * 6.28319; this.fa += da * dt * (this.hidT < 0 ? 1.1 : .35); a = this.fa; this.az = a;
    const dy = clamp(r.p[1] + .10 + .28 * Math.sin(this.t * .13), .22, 2.74); let P = [Math.sin(a) * .74, dy, Math.cos(a) * .74]; const D = [P[0] - r.p[0], P[1] - r.p[1], P[2] - r.p[2]], l = Math.hypot(...D) || 1, n = Math.max(this.near, .5); if (l > n) P = [r.p[0] + D[0] / l * n, r.p[1] + D[1] / l * n, r.p[2] + D[2] / l * n];
    if (this.under) return { P: [Math.sin(a) * .42, clamp(r.p[1] - 1.05, .16, 1.7), Math.cos(a) * .42], L: [r.p[0] * .7, r.p[1] + .25, r.p[2] * .7], f: .95, F: Math.max(.3, Math.hypot(...[0, 1, 2].map(k => (this.cam.p || this.p)[k] - r.p[k])) - r.s * .8), k: .8, A: .010 };
    return { P, L: lerp3(r.p, [0, r.p[1], 0], .12), f: 1.02, F: Math.max(.2, Math.hypot(...[0, 1, 2].map(k => (this.cam.p || this.p)[k] - r.p[k])) - r.s * .8), k: 1.05, A: .010 };
  }

  blocked(a, b) { // is the straw between two points?
    const s = this.sim.sa, e = this.sim.sb; for (let i = 1; i < 12; i++) { const q = lerp3(a, b, i / 12), t = clamp((q[1] - s[1]) / (e[1] - s[1]), 0, 1); if (Math.hypot(q[0] - mix(s[0], e[0], t), q[2] - mix(s[2], e[2], t)) < .17) return true; } return false; }

  frameCam(dt) {
    const g = this.direct(dt), k = 1 - Math.exp(-dt * g.k), kl = 1 - Math.exp(-dt * g.k * 1.25); this.p = lerp3(this.p, g.P, k); this.look = lerp3(this.look, g.L, kl); this.focal = mix(this.focal, g.f, 1 - Math.exp(-dt * 1.3)); this.focus = mix(this.focus, g.F, 1 - Math.exp(-dt * 3)); this.apt = mix(this.apt, g.A, 1 - Math.exp(-dt * 2));
    const p = [...this.p]; let rad = Math.hypot(p[0], p[2]); const mid = p[1] > .04 && p[1] < GEO.H - .05; const was = this.inside;
    if (rad < 1.10 && p[1] < GEO.RIM && p[1] > GEO.BASE) { const inn = rad < (was ? 1.06 : 1.0); const want = inn ? Math.min(rad, .965) : Math.max(rad, 1.10); p[0] *= want / rad; p[2] *= want / rad; if (inn) p[1] = clamp(p[1], .05, GEO.H - .06); this.inside = inn; } else this.inside = false;
    if (this.inside !== was) { this.focal *= this.inside ? 1.34 : 1 / 1.34; this.squeeze = 1; this.sim.events.push({ type: 'cross', inside: this.inside }); }
    this.squeeze *= Math.exp(-dt * 4);
    if (this.inside) for (const r of this.sim.raisins) { const d = [0, 1, 2].map(i => r.p[i] - p[i]), l = Math.hypot(...d) || 1e-3, m = r.s + .17; if (l < m) for (let i = 0; i < 3; i++) { r.v[i] += d[i] / l * (m - l) * 6 * dt * 10; } }
    if (this.inside) { const a = this.sim.sa, e = this.sim.sb, t = clamp((p[1] - a[1]) / (e[1] - a[1]), 0, 1), dx = p[0] - mix(a[0], e[0], t), dz = p[2] - mix(a[2], e[2], t), l = Math.hypot(dx, dz) || 1e-3; if (l < .30) { p[0] += dx / l * (.30 - l); p[2] += dz / l * (.30 - l); } } // keep off the straw
    let z = [p[0] - this.look[0], p[1] - this.look[1], p[2] - this.look[2]]; let l = Math.hypot(...z) || 1; z = z.map(v => v / l); let x = [z[2], 0, -z[0]]; l = Math.hypot(...x) || 1; x = x.map(v => v / l); const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const c = this.cam; c.p = p; c.m = new Float32Array([...x, ...y, ...z]); c.inside = this.inside; c.focus = this.focus; c.apt = this.apt; const asp = innerWidth / innerHeight; c.focal = this.focal * (asp < 1 && !this.inside ? mix(.62, 1, clamp((asp - .45) / .55, 0, 1)) : 1);
    const k0 = this.t < .1 ? 1 : 1 - Math.exp(-dt * .9); this.shift[0] = mix(this.shift[0], !this.on && asp > 1 ? .17 * asp : 0, k0); this.shift[1] = mix(this.shift[1], !this.on && asp <= 1 ? .20 : 0, k0); c.shift = this.shift;
  }

  advance(dt) {
    this.t += dt; if (this.on) this.onT += dt; const s = this.sim;
    // the lamp: a flicker, then warm-up
    const T = this.onT; let L = this.on ? ease((T - .9) / 2.6) : 0; if (this.on) { if (T > .15 && T < .24) L = .35; if (T > .42 && T < .52) L = .6; if (T > .7 && T < .9) L = .25; } this.lamp += (L - this.lamp) * Math.min(1, dt * 18);
    this.pol += dt * (this.beatRate || .30) * (1 + 1.2 * s.boost); // the polariser turns to the left with the music
    this.cast(); const n = Math.max(1, Math.min(5, Math.round(dt * 90))); for (let i = 0; i < n; i++) s.step(dt / n);
    this.frameCam(dt); const c = this.cam; c.pol = this.pol; c.lamp = this.lamp * (1 + .55 * ease(s.boost)); c.twist = 1.18; c.fill = mix(1.5, 1, this.lamp); c.exp = this.inside ? .95 : 1.0; c.veil = 1 - .25 * this.squeeze;
    for (const e of s.events) this.hear(e); s.events.length = 0;
  }
  hear(e) { if (e.type === 'debut') { if (!CALM) { this.star = e.r; this.shot = 'follow'; this.shotT = 0; this.starLen = 40; this.near = .8; this.under = false; this.debutT = 10; } this.newAt = this.onT + 75; } if (this.band) this.band.hear(e, this); if (this.words) this.words(e, this); }

  render(dt) { this.pic.render(this.sim, this.cam, dt); }

  fit() { const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr), c = this.pic.canvas; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } this.pic.size(W * this.scale, H * this.scale); }

  pick(x, y) { // what is under the pointer: a dancer, or a point in the soda
    const c = this.cam, h = innerHeight, u = [(x - innerWidth / 2) / h - c.shift[0], (h / 2 - y) / h - c.shift[1], -c.focal], m = c.m; let d = [0, 1, 2].map(i => m[i] * u[0] + m[i + 3] * u[1] + m[i + 6] * u[2]); let l = Math.hypot(...d); d = d.map(v => v / l); let o = [...c.p];
    const cyl = (o, d, r, far) => { const a = d[0] ** 2 + d[2] ** 2, b = o[0] * d[0] + o[2] * d[2], q = o[0] ** 2 + o[2] ** 2 - r * r, k = b * b - a * q; return k < 0 ? -1 : (-b + (far ? 1 : -1) * Math.sqrt(k)) / a; };
    if (!c.inside) { const t = cyl(o, d, 1.0, false); if (t < 0) return null; o = o.map((v, i) => v + d[i] * t); if (o[1] < -.2 || o[1] > GEO.RIM) return null; o[1] = clamp(o[1], .05, GEO.H - .05); const n = [o[0], 0, o[2]], ci = -(d[0] * n[0] + d[2] * n[2]), e = 1 / 1.34, k = Math.sqrt(1 - e * e * (1 - ci * ci)); d = d.map((v, i) => e * v + (e * ci - k) * n[i]); }
    let hit = null, best = 9; for (const r of this.sim.raisins) { const q = r.p.map((v, i) => v - o[i]), t = q[0] * d[0] + q[1] * d[1] + q[2] * d[2]; if (t < 0) continue; const m2 = q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - t * t; if (m2 < (r.s * 1.35) ** 2 && t < best) { best = t; hit = r; } }
    if (hit) return { p: [...hit.p], r: hit }; const far = cyl(o, d, .97, true), t = c.inside ? Math.min(.8, far * .6) : far * .45; const p = o.map((v, i) => v + d[i] * t); p[1] = clamp(p[1], .05, GEO.H - .1); return { p, r: null };
  }
}

/* A few lines of commentary, each said once. */
class Words {
  constructor(el) { this.el = el; this.q = []; this.until = 0; this.t = 0; this.done = new Set(); this.waiting = 0; }
  say(id, text, hold = 6) { if (this.done.has(id)) return; this.done.add(id); this.q.push([text, hold]); }
  now(id, text, hold) { if (this.done.has(id)) return; this.q.length = 0; this.until = Math.min(this.until, this.t + .1); this.say(id, text, hold); }
  tick(dt, show) {
    this.t += dt; const T = show.onT, s = show.sim; if (show.on) {
      if (T > 3) this.say('plain', 'Plain soda water. The light goes straight through.', 4.5);
      if (T > 13.5) this.say('left', 'Sultanas are full of fruit sugar, and fruit sugar turns light to the left.', 6.5);
      if (T > 22) this.say('blue', 'Blue turns further than red, so the white comes apart.', 6);
      if (T > 31) this.say('wr', 'Bubbles hold on to wrinkles. Get enough of them and you float.', 6.5);
      const n = show.newcomer; if (n && n.fresh) { if (n.mode !== 'air' && n.t > 0 && n.p[1] < .8) this.say('new', 'This one is new. It has no wrinkles, so nothing sticks.', 7); if (this.done.has('new') && T > show.newAtSaid + 15) this.say('click', 'Click it to give it some fizz. Every bit helps.', 7); if (n.wr > .5) this.say('half', 'It is starting to crease nicely.', 5); }
    }
    if (this.el.classList.contains('show')) { if (this.t > this.until) { this.el.classList.remove('show'); this.waiting = this.t + 1.1; } } else if (this.q.length && this.t > this.waiting) { const [a, h] = this.q.shift(); this.el.textContent = a; this.el.classList.add('show'); this.until = this.t + h; }
  }
  hear(e, show) {
    if (e.type === 'fall' && e.was === 'top' && show.onT > 37) this.say('swoon', 'At the top the bubbles burst. You swoon, and down you go.', 6);
    if (e.type === 'splash' && e.r === show.newcomer) show.newAtSaid = show.onT;
    if (e.type === 'debut') { this.now('debut', 'There it goes.', 4.5); this.say('tune', 'They have had the harmony all evening. It brought the tune.', 7); }
  }
}

function controls(show, canvas) {
  const body = document.body, sim = show.sim; let down = null, idleAt = 0, pinch = 0; const pts = new Map();
  const take = () => { if (show.manual <= 0) { const p = show.p; show.az = Math.atan2(p[0], p[2]); show.dist = clamp(Math.hypot(p[0], p[2]), .25, 10); show.lift = clamp(p[1] - 1.5, -1.3, 1.3); show.el = clamp(Math.asin(clamp((p[1] - 1.62) / Math.max(1.2, Math.hypot(...p)), -1, 1)), -.12, 1); show.az0 = undefined; } show.manual = 16; };
  const wake = () => { idleAt = performance.now() + 3800; body.classList.remove('idle'); }; wake(); setInterval(() => { if (show.on && performance.now() > idleAt && !down && !$('#how').classList.contains('open')) body.classList.add('idle'); }, 500);
  const zoom = k => { take(); const was = show.dist; let d = was * k; if (was > 1.2 && d < 1.45) d = .92; else if (was < 1.04 && d > .97) d = 1.75; show.dist = clamp(d, .22, 10); };
  const stopStir = () => { sim.stirWant = 0; body.classList.remove('stir'); };
  canvas.addEventListener('pointerdown', e => { wake(); if (!show.on || e.button > 0) return; canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size > 1) { if (down) clearTimeout(down.timer); down = null; stopStir(); pinch = 0; return; }
    down = { x: e.clientX, y: e.clientY, moved: false, stir: false }; const d = down; d.timer = setTimeout(() => { if (down === d && !d.moved) { d.stir = true; sim.stirWant = 1.5; body.classList.add('stir'); } }, 300); });
  addEventListener('pointermove', e => { wake(); if (pts.has(e.pointerId)) { const q = pts.get(e.pointerId), dx = e.clientX - q[0], dy = e.clientY - q[1];
      if (pts.size === 2) { pts.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...pts.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / l); pinch = l; return; }
      if (down && !down.stir) { if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) return; if (!down.moved) { down.moved = true; clearTimeout(down.timer); } take(); show.az -= dx * .0052; if (show.dist < 1.04) show.lift = clamp(show.lift + dy * .0042, -1.36, 1.34); else show.el = clamp(show.el + dy * .0034, -.12, 1.05); }
      pts.set(e.pointerId, [e.clientX, e.clientY]); }
    else if (show.on && e.target === canvas) { const h = show.pick(e.clientX, e.clientY); canvas.style.cursor = body.classList.contains('idle') ? '' : h && h.r ? 'pointer' : 'grab'; } });
  const up = e => { if (!pts.delete(e.pointerId) || !down) return; clearTimeout(down.timer); if (down.stir) stopStir(); else if (!down.moved && e.type === 'pointerup') { const h = show.pick(e.clientX, e.clientY); if (h) sim.fizz(h.p, h.r); } down = null; };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); wake(); if (show.on) zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * .0016)); }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => { if (!show.on || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) return; wake(); const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') { take(); show.az += k === 'ArrowLeft' ? -.12 : .12; } else if (k === 'ArrowUp' || k === 'ArrowDown') { take(); const s = k === 'ArrowUp' ? 1 : -1; if (show.dist < 1.04) show.lift = clamp(show.lift + s * .12, -1.36, 1.34); else show.el = clamp(show.el + s * .07, -.12, 1.05); }
    else if (k === '+' || k === '=') zoom(.88); else if (k === '-') zoom(1.14); else if (k === ' ') { e.preventDefault(); const r = sim.raisins.filter(r => r.mode !== 'air'); if (r.length) { const q = r[Math.random() * r.length | 0]; sim.fizz(q.p, q); } } else if (k === 's' && !e.repeat) { sim.stirWant = 1.5; } else if (k === 'Escape') toggle(false); });
  addEventListener('keyup', e => { if (e.key === 's') stopStir(); }); addEventListener('blur', stopStir);
  const how = $('#how'), q = $('#q'), toggle = v => { how.classList.toggle('open', v); q.setAttribute('aria-expanded', how.classList.contains('open')); }; q.onclick = () => { wake(); toggle(); }; canvas.addEventListener('pointerdown', () => toggle(false));
  $('#drop').onclick = () => { wake(); const room = GEO.MAXR - sim.raisins.length - (show.newcomer ? 0 : Math.max(1, 7 - show.drops)); if (room > 0) sim.drop(false); if (room <= 1) { $('#drop').disabled = true; $('#drop').textContent = 'The glass is full'; } };
  $('#snd').onclick = () => { const b = show.band; if (!b) return; b.mute(!b.muted); $('#snd').textContent = b.muted ? 'Sound on' : 'Sound off'; $('#snd').setAttribute('aria-pressed', !b.muted); };
  $('#go').onclick = () => { if (show.on) return; body.classList.add('on'); try { const c = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'balanced' }); c.resume(); show.band = new Band(c); show.band.start(); } catch (e) { console.warn('no sound', e); } show.begin(); canvas.focus({ preventScroll: true }); wake(); };
  document.addEventListener('visibilitychange', () => { const b = show.band; if (b) document.hidden ? b.c.suspend() : b.c.resume(); });
}

async function start() {
  const canvas = $('#c'), fail = e => { console.error(e); document.body.classList.add('nogl'); }; let pic; try { pic = new Picture(canvas); await pic.ready(); } catch (e) { return fail(e); }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(() => location.reload(), 800); });
  const show = window.show = new Show(pic); show.lift = 0; show.fit(); const words = new Words($('#say')); show.words = (e, s) => words.hear(e, s); controls(show, canvas); document.body.classList.add('ready');
  let last = 0; const debug = /debug/.test(location.hash); const tick = dt => { show.advance(dt); words.tick(dt, show); if (show.band) show.band.tick(show); };
  const loop = now => { const dt = clamp((now - last) / 1000, .001, .05); last = now; show.fit(); tick(dt); show.render(dt); tune(show, now, dt); requestAnimationFrame(loop); };
  if (!debug) requestAnimationFrame(t => { last = t; loop(t); });
  else { // step by hand without a visible tab, for checking stills
    window.run = (sec, w, h, fps = 30, tail = 12) => { const n = Math.round(sec * fps); if (w) { canvas.width = w; canvas.height = h; pic.size(w * show.scale, h * show.scale); } for (let i = 0; i < n; i++) { tick(1 / fps); if (i >= n - tail || i % 2 === 0) show.render(1 / fps); } pic.gl.finish(); return show.t; };
    window.macro = (r, d, a, up = .1) => { show.direct = () => ({ P: [r.p[0] + Math.sin(a) * d, r.p[1] + up, r.p[2] + Math.cos(a) * d], L: r.p, f: 1.1, F: d - r.s * .8, k: 60, A: .012 }); };
  }
}
function tune(show, now, dt) { // trade resolution for speed, slowly: watch both the GPU timer and the real frame rate
  show.dtAvg = mix(show.dtAvg || dt, dt, .04); const ms = show.pic.gpuMs; if (now < (show.tuneAt || 2500)) return; show.tuneAt = now + 700;
  const px = innerHeight * Math.min(devicePixelRatio || 1, 2) * show.scale, late = show.dtAvg > .0215;
  if ((ms > 12.5 || late && (ms > 6.5 || !ms)) && px > 400) { show.scale *= ms > 18 ? .85 : .94; show.upAt = now + 15000; } // once it has struggled, wait before trying for more
  else if (!late && ms && ms < 8.5 && show.scale < 1 && px < 1000 && now > (show.upAt || 0)) show.scale = Math.min(1, show.scale * 1.04); }
start();
