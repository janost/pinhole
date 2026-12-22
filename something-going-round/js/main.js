'use strict';
const $ = id => document.getElementById(id);
const UI = {
  say(s) { const e = $('say'); clearTimeout(this.t); e.classList.remove('on'); this.t = setTimeout(() => { e.textContent = s; e.classList.add('on'); this.t = setTimeout(() => e.classList.remove('on'), 2600 + s.length * 62); }, e.textContent ? 420 : 20); },
  clear() { clearTimeout(this.t); $('say').classList.remove('on'); this.year(0); },
  year(y) { const e = $('year'); if (y) e.textContent = y === 1 ? 'one year' : y + ' years'; e.classList.toggle('on', !!y); },
  gauge(t, b, on) { const s = t.toFixed(1) + '°'; if (s !== this.gt) $('temp').textContent = this.gt = s; const q = '♩ = ' + Math.round(b); if (q !== this.gb) $('bpm').textContent = this.gb = q; $('gauge').classList.toggle('on', on); },
};

const Show = { running: false, beat: 0, idle: 0, acc: 0, last: 0, time: 0, slow: 0, hold: false, holdT: 0, manual: false, tier: 1, patience: 200, tiers: [[1, 8], [1, 4], [.86, 4], [.74, 4], [.62, 4]] };

Show.begin = function (at = 0) {
  Music.start(); if (Music.ctx && Music.ctx.state === 'suspended') Music.ctx.resume();
  document.body.classList.add('running'); this.running = true; this.done = false;
  if (at > 0 || Ball.done) Ball.go(at); else { Ball.clearFlags(); Ball.held = []; Ball.falling = []; Ball.part = 'slide'; Ball.ci = 0; Ball.figAt = -(this.idle % 16); }
  Ball.done = false; this.beat = at; Music.seek(at); this.lastA = Music.ctx ? Music.ctx.currentTime : 0;
};
// the evening is over; the drop of blood is still there
Show.finish = function () {
  this.running = false; document.body.classList.remove('running'); document.body.classList.add('over'); $('go').textContent = 'Look again'; Ball.run++;
  const keep = View.lampK; Ball.reset(); Ball.clearFlags(); Ball.held = []; Ball.falling = []; View.lampK = keep; this.idle = 0; Ball.done = false; Ball.part = 'slide'; Ball.beat = 0; Ball.temp = 36.6; UI.clear();
};

Show.tick = function (dt) {
  this.time += dt; const B = Ball; let bpm = 100;
  if (this.running) {
    const L = this.beat - PARTS[B.part].at; bpm = track(TEMPO[B.part], L)[0] * (1 + .03 * B.heat); B.temp = track(TEMP[B.part], L)[0] + B.heat * .55; let da = dt;
    const c = Music.ctx; if (c && c.state === 'running' && !this.manual) { const t = c.currentTime; da = clamp(t - this.lastA, 0, .25); this.lastA = t; }
    this.beat += da * bpm / 60;
    if (c && c.state === 'running' && !this.manual) {
      Music.a4 = 415 + 25 * clamp((B.temp - 36.6) / 3.3); const E = Music.ev, hz = this.beat + .22 * bpm / 60; while (Music.next < E.length && E[Music.next].t < hz) { const e = E[Music.next++], w = (e.t - this.beat) * 60 / bpm; if (w > -.12) Music.play(e, c.currentTime + Math.max(.004, w), 60 / bpm); }
      const f = B.lamp ? 17000 : 420; Music.wall.frequency.setTargetAtTime(f, c.currentTime, B.lamp ? .9 : .6);
    }
    B.advance(this.beat); if (B.done) this.finish();
  } else { this.idle += dt * bpm / 60; B.beat = this.idle; B.temp = 36.6; }
  B.spb = 60 / bpm;
  if (this.hold && this.running) { this.holdT -= dt; if (this.holdT <= 0) { this.holdT = .3; B.gossip(View.user.x + (Math.random() - .5) * .5, View.user.y + (Math.random() - .5) * .5, .9); B.heat = Math.min(1.6, B.heat + .16); } }
  // silk is simulated in fixed steps; a slow machine gets fewer of them, not slower music
  this.acc = Math.min(this.acc + dt, 6 / 60); const want = Math.floor(this.acc * 60 + 1e-3), n = Math.min(want, this.tier > 1 ? 2 : 3);
  for (let i = 0; i < n; i++) { B.step(want / n / 60, this.running ? undefined : this.idle); Stage.simulate(this.time); } this.acc -= want / 60;
};
Show.paint = function (dt) { look(this.time, dt, this.running, this.idle); UI.gauge(Ball.temp, 60 / Ball.spb, this.running && Ball.lamp && Ball.part !== 'wait'); };

Show.frame = function (now) {
  requestAnimationFrame(t => Show.frame(t)); if (this.manual || document.hidden) { this.last = now; return; }
  const raw = (now - this.last) / 1000, dt = clamp(raw, .001, .1); this.last = now;
  this.tick(dt); this.paint(dt);
  // on a slow machine give up shadow samples, then pixels, before giving up frames
  if (raw < .5 && Stage.frame > 90) {
    this.ft = mix(this.ft || .016, raw, .05); const T = this.tiers, i = this.tier; this.slow++;
    if (this.slow > 50 && this.ft > .0225 && i < T.length - 1) this.tier++; else if (this.slow > this.patience && this.ft < .0178 && i > 0) this.tier--;
    if (i !== this.tier) { [Stage.scale, Stage.lights] = T[this.tier]; this.slow = 0; if (this.tier > i) this.patience = Math.min(this.patience * 2, 1e5); }
  }
};

// ---- hands on
function wire() {
  const c = $('c'), U = View.user; let tilt = null; const touches = new Map(); let pinch = 0;
  const at = e => { const p = floorAt(e.clientX, e.clientY); U.x = clamp(p[0], -24, 24); U.y = clamp(p[1], -16, 16); U.last = Show.time; };
  c.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) { touches.set(e.pointerId, e); if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) { View.zoom = clamp(View.zoom * pinch / d, .35, 2); View.zlast = Show.time; } pinch = d; Show.hold = false; return; } }
    if (tilt) { View.ztilt = clamp(tilt.t + (e.clientY - tilt.y) * -.004, -1, 1.1); View.zturn = tilt.a + (e.clientX - tilt.x) * -.005; View.zlast = Show.time; return; } at(e);
  });
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); if (e.pointerType === 'touch') { touches.set(e.pointerId, e); pinch = 0; } if (e.button === 2) { tilt = { x: e.clientX, y: e.clientY, t: View.ztilt, a: View.zturn }; return; } if (!Show.running) return; at(e); Show.hold = true; Show.holdT = 0; });
  const up = e => { touches.delete(e.pointerId); pinch = 0; tilt = null; Show.hold = false; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('contextmenu', e => e.preventDefault());
  c.addEventListener('wheel', e => { e.preventDefault(); View.zoom = clamp(View.zoom * Math.exp(e.deltaY * (e.deltaMode ? .03 : .0011)), .35, 2); View.zlast = Show.time; }, { passive: false });
  $('go').addEventListener('click', () => Show.begin(0));
  const mute = () => { Music.mute(!Music.muted); $('snd').textContent = Music.muted ? 'sound off' : 'sound on'; }; $('snd').addEventListener('click', mute);
  const skip = k => { if (!Show.running) return; const i = ORDER.findIndex(o => o[0] === Ball.part) + k; if (i >= ORDER.length) return Show.finish(); Show.begin(PARTS[ORDER[Math.max(0, i)][0]].at || .001); }; $('next').addEventListener('click', () => skip(1));
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'm' || e.key === 'M') mute(); else if (e.key === 'ArrowRight') skip(1); else if (e.key === 'ArrowLeft') skip(-1); else if (e.key === 'f' || e.key === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } });
  document.addEventListener('visibilitychange', () => { const x = Music.ctx; if (x) document.hidden ? x.suspend() : x.resume().then(() => { Show.lastA = x.currentTime; }); });
}

(function () {
  let ok = false; try { ok = Stage.init($('c')); } catch (e) { console.error(e); window.__err = e.message; }
  if (!ok) { document.body.classList.add('sorry'); return; }
  Ball.held = []; Ball.falling = []; Ball.clearFlags(); furnish(); Ball.reset(); Ball.part = 'slide'; Ball.beat = 0; Ball.temp = 36.6; [Stage.scale, Stage.lights] = Show.tiers[Show.tier]; wire(); Music.string(PARTS);
  $('c').addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
  requestAnimationFrame(t => { Show.last = t; Show.frame(t); });
})();
