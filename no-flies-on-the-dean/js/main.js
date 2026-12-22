/* Loop, pointer, captions. The pointer is the fly; if it moves, everybody stops and looks. */
'use strict';
const Show = {
  mode: 'load', day: 0, sf: 0, real: 0, stareT: 0, still: 0, act: 0, swat: -1, swatAt: [0, 0, 0], miracles: 0, pend: 0, nose: null, fly: [0, 1, 3], lvl: 4, gap: 90, since: 0, okay: 0, climbs: 0, hold: false,
  px: .5, py: .4, lx: 0, ly: 0, sp: 0, yaw: 0, pitch: 0, flat: 0, moved: 0, wing: 1, rest: 0, touched: false, capKey: '',
};
const LV = [[1080, 2], [900, 2], [1080, 1], [900, 1], [720, 1], [600, 1], [500, 1], [400, 1]]; // lines, samples per pixel
const cv = document.getElementById('c'), msg = document.getElementById('m');
const clockNow = () => Music.on && Music.ctx.state === 'running' ? Music.ctx.currentTime : performance.now() / 1000;

function resize() {
  const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; Show.capKey = ''; }
  const [lh, s] = LV[Show.lvl], H = Math.min(lh, h), k = H / h; let W = w * k, HH = H; const cap = lh * lh * 1.9; if (W * HH > cap) { const q = Math.sqrt(cap / (W * HH)); W *= q; HH *= q; } Clay.size(W, HH); Clay.ss = s;
}

// ---- captions: strokes drawn as a height field, lit as clay in the final pass
const capCv = document.createElement('canvas'), cx2 = capCv.getContext('2d', { willReadFrequently: true });
function caption(lines, frac_, color, real, y = .115) {
  const n = lines.reduce((a, l) => a + l.t.length, 0), key = lines.map(l => l.t + l.h).join('|') + Math.round(frac_ * n) + ':' + Math.floor(real / 4) + cv.width; if (key === Show.capKey) return; Show.capKey = key;
  const W = cv.width, H = cv.height; let L = []; for (const l of lines) { let h = l.h * Math.min(H, W * .8), u = h / 6; const max = W * .9 / u; if (textW(l.t) <= max) L.push({ t: l.t, u }); else { let cur = ''; for (const w of l.t.split(' ')) { const nx = cur ? cur + ' ' + w : w; if (textW(nx) > max && cur) { L.push({ t: cur, u }); cur = w; } else cur = nx; } L.push({ t: cur, u }); } }
  const w = Math.ceil(Math.max(...L.map(l => textW(l.t) * l.u + 5 * l.u)) / 4) * 4, h = Math.ceil(L.reduce((a, l) => a + l.u * 10.5, 0) / 4) * 4; capCv.width = w; capCv.height = h; cx2.fillStyle = '#000'; cx2.fillRect(0, 0, w, h); cx2.lineCap = cx2.lineJoin = 'round'; let show = frac_ * n, yy = 0, i = 0; const sd = Math.floor(real / 4);
  for (const l of L) { let x = (w - textW(l.t) * l.u) / 2; const base = yy + l.u * 8.2; for (const c of l.t) { if (c === ' ') { x += 4.1 * l.u; continue; } i++; if (i > show + 1) break; const a = (hash(i * 7.7 + sd) - .5) * .09, gw = glyphW(c) * l.u / 2, dy = (hash(i * 3.3 + sd) - .5) * l.u * .5; cx2.save(); cx2.translate(x + gw, base - 3 * l.u + dy); cx2.rotate(a); if (i > show) cx2.scale(1.25, .55);
      for (let p = 0; p < 9; p++) { const k = 1 - p / 9; cx2.lineWidth = l.u * 1.85 * k; const g = Math.round(255 * Math.sqrt(1 - k * k * .985)); cx2.strokeStyle = `rgb(${g},${g},${g})`; for (const s of FONT[c]) { cx2.beginPath(); for (let j = 0; j < s.length; j += 2) { const X = s[j] * l.u - gw, Y = (3 - s[j + 1]) * l.u; if (!j) cx2.moveTo(X, Y); else cx2.lineTo(X, Y); } cx2.stroke(); } } cx2.restore(); x += (glyphW(c) + 1.7) * l.u; } yy += l.u * 10.5; }
  Clay.setCap(capCv); Clay.capR = [(W - w) / 2, H * y - h * .5 + (L.length - 1) * h * .12, w, h]; Clay.capC = color; Clay.capS = L[0].u * 1.85;
}
const CREAM = [.84, .76, .58], RED = [.74, .15, .10], GOLD = [.90, .58, .10];
function doCaptions() {
  const S = Show, f = S.sf; let c = null;
  if (S.mode === 'title') { if (S.real > 8) { const k = clamp((S.real - 8) / 22); caption([{ t: 'YOU ARE THE FLY.', h: .042 }, { t: 'CLICK TO BEGIN. THEN HOLD PERFECTLY STILL', h: .026 }], k, CREAM, S.real, .12); Clay.capA = 1; } else Clay.capA = 0; return; }
  if (S.stareT > 0) { const m = S.swatDone ? S.swatDone : 0; if (m && S.real - m > 4 && S.real - m < 34) { caption([{ t: ['A MIRACLE', 'ANOTHER MIRACLE', 'A THIRD MIRACLE', 'THEY HAVE STOPPED COUNTING'][Math.min(S.miracles + S.pend, 4) - 1], h: .058 }], clamp((S.real - m - 4) / 7), GOLD, S.real); Clay.capA = 1; return; } if (S.stareT > 28 && S.still < 4) { caption([{ t: 'HOLD STILL', h: .058 }], clamp((S.stareT - 28) / 8), RED, S.real); Clay.capA = 1; return; } Clay.capA = 0; return; }
  for (const [a, b, t] of S.caps) if (f >= a && f < b) c = [a, b, t]; if (!c) { Clay.capA = 0; return; } const n = c[2].length, k = Math.min(clamp((f - c[0]) / Math.max(5, n * .5)), clamp((c[1] - f) / 4)); caption([{ t: c[2], h: .054 }], k, CREAM, S.real); Clay.capA = k > 0 ? 1 : 0;
}

// ---- one exposure
function flyWorld(scene) { if (!scene) return [0, 2, 4]; const c = Clay.camera(scene.cam, 0, 0, Clay.W, Clay.H), x = (Show.px * 2 - 1) * c.uTan[0], y = (1 - Show.py * 2) * c.uTan[1], d = V.norm(V.add(V.add(c.uF, V.mul(c.uR, x)), V.mul(c.uU, y))); return V.mad(c.uRo, d, scene.cam.focus * (scene.flyD || .8)); }
// Where along the line of sight his hand can meet the fly: arm's length from the shoulder, on our side of him
function reach(eye, fly) { const sh = V.add(Show.nose || fly, [0, -.41, .24]), d = V.norm(V.sub(fly, eye)), t = V.dot(V.sub(sh, eye), d), p = V.mad(eye, d, t), r = V.len(V.sub(p, sh)); return V.mad(p, d, -Math.sqrt(Math.max(0, .74 * .74 - r * r))); }
function expose(n, at) { // at: when it will be shown, page time
  const S = Show, due = clockNow() + (at - performance.now()) / 1000; S.real += 1; S.fly = flyWorld(S.scene); const act = S.act; S.act *= Math.pow(.62, n);
  if (S.mode === 'play') {
    if (!S.stareT) { S.sf = Math.max(S.sf, Math.floor((due - S.anchor) * 12 + .02)); if (S.sf >= T.END) nextDay();
      if (act > .075 && S.sf > 12) freeze(); }
    else { S.stareT += n; S.still = act < .012 && S.swat < 0 ? S.still + n : 0; if (S.swat >= 0) { S.swat += n; if (S.swat >= 3 && !S.slapped) { S.slapped = true; S.flat = 12; S.pend++; S.swatDone = S.real; Music.direct('smack', { v: 1 }); Music.direct('gasp', { v: .8 }, .35); } if (S.swat > 13) S.swat = -1; } if (S.want && S.stareT > 11) { S.want = false; S.swat = 0; S.slapped = false; S.swatAt = reach(S.scene.cam.pos, S.fly); }
      if (S.still > 15 && S.stareT > 16 && !S.want) thaw(); }
  }
  if (S.flat > 0) S.flat -= n;
  S.u = { f: S.mode === 'title' ? 0 : S.sf, day: S.day, real: S.real, stareT: S.stareT, fly: S.fly, swat: S.swat, swatAt: S.swatAt, miracles: S.miracles, title: S.mode === 'title', nose: S.nose, sneak: S.mode === 'play' && !S.stareT ? clamp((act - .008) / .05) : 0 };
  S.scene = buildScene(Clay.pen, S.u); S.nose = S.u.nose || S.nose; Clay.shoot(S.scene, at);
}
function freeze() { const S = Show; S.stareT = 1; S.still = 0; S.swatDone = 0; Music.stop(); Music.direct('gasp', { v: .55 }, .16); }
// A click bites. He can only hit back while he is in the picture
function swatMe() { const S = Show; if (S.swat >= 0 || S.want) return; if (!S.stareT) freeze(); S.want = 'ABC'.includes(section(S.sf).k); }
function thaw() {
  const S = Show; S.stareT = 0; S.act = 0; if (S.pend) { S.miracles += S.pend; S.pend = 0; } S.swatDone = 0; const p = section(S.sf), lead = p.k === 'C' ? 1.0 : p.k === 'B' ? 1.0 : .25, t = clockNow();
  if (lead > .5) for (let i = 0; i < 4; i++) Music.direct('stick', { v: .32 }, .02 + i * lead / 4); S.anchor = t + lead - S.sf / 12; Music.seek(S.sf); Music.resume(t + lead, S.sf);
}
function nextDay() { const S = Show; S.day++; S.sf = 0; S.anchor += T.END / 12; S.caps = captions(S.day); Music.day(S.day); }
function begin() { const S = Show; if (S.mode !== 'title') return; S.mode = 'play'; S.sf = 0; S.stareT = 0; S.act = 0; S.caps = captions(S.day); Music.start(S.day); S.anchor = clockNow() + .1; if (Music.ctx) Music.ctx.resume().then(() => { if (S.mode === 'play' && !S.stareT) S.anchor = clockNow() + .1 - S.sf / 12; }); }

// ---- quality: drop a level when exposures arrive late, climb when there is plenty of room
// (a held exposure is part of the look: eight a second is fine, and below 600 lines even five beats blur)
function judge(gap, slack) {
  const S = Show; S.gap += (Math.min(gap, 400) - S.gap) * .12; S.okay = gap < 100 && slack > .7 ? S.okay + 1 : Math.max(0, S.okay - 3); if (++S.since < 18) return;
  if (S.gap > (S.lvl < 5 ? 135 : 230) && S.lvl < LV.length - 1) { S.lvl++; S.climbs++; S.since = S.okay = 0; S.gap = 100; S.dirty = true; } else if (S.okay > 36 + 80 * S.climbs && S.lvl > 0) { S.lvl--; S.since = S.okay = 0; S.dirty = true; }
}

let due = 0, last = 0, iv = 16, fences = [], flipped = 0, cost = 60, t0 = 0; const flyPen = new Pen(); flyPen.a = new Float32Array(3000);
// how many batches the GPU still owes us
const owed = () => { const gl = Clay.gl; while (fences.length && gl.clientWaitSync(fences[0], 0, 0) !== gl.TIMEOUT_EXPIRED) gl.deleteSync(fences.shift()); return fences.length; };
function loop() {
  requestAnimationFrame(loop); const S = Show, now = performance.now(), dt = Math.min(now - last, 100); last = now; iv += (clamp(dt, 4, 50) - iv) * .05;
  if (S.mode === 'load') { if (!Clay.compiled()) return; try { Clay.finish(); } catch (e) { S.mode = 'dead'; msg.textContent = 'The clay would not set: this needs WebGL2.'; console.error(e); return; } resize(); S.mode = 'title'; S.caps = captions(0); msg.remove(); due = now; }
  if (S.mode === 'dead') return; const tick = 1000 / 12; let fresh = false;
  const gl = Clay.gl, ripe = r => { if (r.ready) return true; if (!r.fence || gl.clientWaitSync(r.fence, 0, 0) === gl.TIMEOUT_EXPIRED) return false; gl.deleteSync(r.fence); r.ready = now; cost += (now - r.t0 - cost) * .2; return true; };
  // shoot up to two exposures ahead of the one on screen
  if (!Clay.jobs.length && Clay.reels.length < 2 && (now > due - tick * .75 || Clay.blank)) {
    if (S.dirty || Clay.blank) { for (const r of Clay.reels) if (r.fence) gl.deleteSync(r.fence); S.dirty = false; Clay.reels = []; resize(); }
    let n = 1; while (n < 6 && due + tick * n < now + Math.min(cost, 250) * .7) n++; if (due + tick * n < now) due = now; else due += tick * n; t0 = now; expose(n, due);
    if (Clay.blank) { Clay.work(true); Clay.flip(); fresh = true; }
  } else if (Clay.jobs.length && owed() < 2) {
    const slots = Math.max(1, Math.floor((t0 + tick * .7 - now) / Math.max(iv, 6))), // spread the work so the fly stays smooth
      k = Math.ceil(Clay.jobs.length / slots), had = Clay.reels.length; for (let i = 0; i < k; i++) Clay.work();
    fences.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)); if (Clay.reels.length > had) Object.assign(Clay.reels[had], { fence: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 }); gl.flush();
  }
  if (Clay.reels.length && ripe(Clay.reels[0]) && now >= Clay.reels[0].due - iv * .5) { const r = Clay.reels[0]; judge(now - flipped, (r.due - r.ready) / tick); flipped = now; fresh = true; Clay.flip(); doCaptions(); }
  moveFly(dt / 1000, now / 1000); if (S.mode === 'play' && !S.stareT) Music.pump(S.anchor); if (!Clay.blank && (fresh || !S.rest || S.wing > .02)) Clay.present({ seed: S.real, weave: [(hash(S.real) - .5) * .0011, (hash(S.real + 9) - .5) * .0013], fly: flyDraw(now / 1000) });
}
function moveFly(dt, t) {
  const S = Show; if (!S.touched && S.mode === 'title') { // on its own until someone takes over
    const a = t * .9; if (sin(t * .37) < .55) { S.px = .30 + .13 * sin(a * 1.3) + .03 * sin(a * 7); S.py = .47 + .16 * sin(a * 1.9 + 1) + .02 * sin(a * 9); } }
  const m = Math.min(innerWidth, innerHeight), vx = (S.px - S.lx) * innerWidth / m, vy = (S.py - S.ly) * innerHeight / m, d = Math.hypot(vx, vy); S.lx = S.px; S.ly = S.py; S.sp += (d / Math.max(dt, .004) - S.sp) * .25; if (d > .0006) S.moved = t;
  if (d > .002) { S.yaw = vx >= 0 ? 0 : Math.PI; S.pitch += (clamp(-vy / d * .7, -.7, .7) - S.pitch) * .3; } else S.pitch *= .92; S.rest = t - S.moved > .3 ? 1 : 0; S.wing += ((S.rest ? 0 : 1) - S.wing) * .35; if (S.touched) S.act += d; Music.buzz(S.rest || S.flat > 0 ? 0 : clamp(.25 + S.sp * .5), S.px * 2 - 1);
}
function flyDraw(t) {
  const S = Show, m = Math.min(cv.width, cv.height), z = Math.floor(t * 24) / 24, r = m * .062, c = { x: S.px * cv.width + (S.rest ? 0 : (hash(z * 24) - .5) * m * .008), y: S.py * cv.height + (S.rest ? 0 : (hash(z * 24 + 5) - .5) * m * .008), r, wing: S.flat > 0 ? 0 : S.wing, pen: flyPen, tilt: S.yaw ? -1 : 1 };
  flyFig(flyPen, { yaw: S.yaw ? Math.PI + .35 : -.35, pitch: S.rest ? .05 : S.pitch, rest: S.rest, t: S.rest ? z : t, flat: S.flat > 0 ? 1 : 0, look: [S.yaw ? -.3 : .3, .1, 1] }); return c;
}
function at(e) { const S = Show; if (!S.touched) { S.touched = true; S.lx = e.clientX / innerWidth; S.ly = e.clientY / innerHeight; } S.px = clamp(e.clientX / innerWidth); S.py = clamp(e.clientY / innerHeight); }
addEventListener('pointermove', at, { passive: true });
addEventListener('pointerdown', e => { at(e); const S = Show; if (S.mode === 'title') return begin(); if (S.mode !== 'play' || S.sf < 12) return; if (Music.ctx && Music.ctx.state === 'suspended') Music.ctx.resume(); swatMe(); });
addEventListener('keydown', e => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; const S = Show; if (e.key === 'm' || e.key === 'M') return Music.setMute(!Music.mute); if (S.mode === 'title' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); begin(); } else if (S.mode === 'play' && e.key === ' ') { e.preventDefault(); swatMe(); } });
addEventListener('resize', () => { Show.dirty = true; });
cv.addEventListener('webglcontextlost', () => { Show.mode = 'dead'; Music.stop(); Music.buzz(0, 0); msg.textContent = 'The clay fell off the table. Reload to pick it up.'; document.body.append(msg); });
document.addEventListener('visibilitychange', () => { const S = Show; if (!Music.ctx) return; if (document.hidden) { S.hid = true; Music.ctx.suspend(); } else if (S.hid) { S.hid = false; Music.ctx.resume().then(() => { if (S.mode === 'play' && !S.stareT) { S.anchor = clockNow() + .1 - S.sf / 12; Music.seek(S.sf); } }); } });

if (!Clay.init(cv)) { Show.mode = 'dead'; msg.textContent = 'This needs WebGL2 with float render targets.'; } else requestAnimationFrame(loop);
