// The visit: hauling on the thread, what is said, and the squeeze that comes all the way back.
import { build } from './scene.js';
import { onPath, height, lightAt } from './world.js';
import { LAST } from './rig.js';
import { line as said, count } from './story.js';
import { write, hang } from './letters.js';
import { sound } from './sound.js';
import { V, sin, cos, tan, atan2, floor, round, max, min, abs, exp, hypot, sign, PI, mix, clamp, smooth, damp, M } from './maths.js';

const $ = (s) => document.querySelector(s), canvas = $('canvas'), line = $('#line'), tag = $('#tag'), hint = $('#hint'), mute = $('#mute'), root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const soon = (f) => { const c = new MessageChannel(); c.port1.onmessage = f; c.port2.postMessage(0); }; // timers are held back in hidden tabs, messages are not

async function start() {
  const making = build(canvas); let W, last = performance.now();
  for (;;) { const r = making.next(); if (r.done) { W = r.value; break; } $('#winding path').style.strokeDashoffset = 1 - r.value; if (performance.now() - last > 24) { await new Promise(document.hidden ? soon : requestAnimationFrame); last = performance.now(); } }
  document.body.classList.add('ready');
  visit(W);
}

function visit(W) {
  const S = { u: 1, v: 0, t: 0, phase: 'walk', since: 0, squeezeAt: -99, from: 1, taut: 0, met: false, px: 0, py: 0, mx: 0, my: 0, hauled: 0, idle: 0, came: false };
  let A = null, w = 0, h = 0, level = matchMedia('(pointer: coarse)').matches ? 3 : 5, spell = 0, ms = 16, tried = 0, title, aspect = 1;
  const go = (phase) => { S.phase = phase; S.since = 0; };

  // ---- size and quality ----
  const LEVELS = [[0.5, 0.15], [0.62, 0.3], [0.75, 0.45], [0.85, 0.7], [1, 0.85], [1, 1]];
  function size() { const d = min(devicePixelRatio || 1, 2), most = 2300 / max(innerWidth, innerHeight); w = round(innerWidth * min(d, max(1, most))); h = round(innerHeight * min(d, max(1, most))); canvas.width = w; canvas.height = h; aspect = w / h; title = null; }
  addEventListener('resize', size); size();
  function govern(dt) {
    if (dt > 0.2) return; ms = mix(ms, dt * 1000, 0.06); spell += dt; if (spell < 1.4) return;
    if (ms > 23 && level > 0) { level--; spell = 0; tried = S.t; ms = 17; } else if (ms < 17.6 && level < LEVELS.length - 1 && spell > 6 && S.t - tried > 25) { level++; spell = 0; ms = 17; }
  }

  // ---- hands ----
  const gain = () => mix(1, 4.4, smooth(4, 44, S.u)) * (S.u > 300 ? 0.75 : 1);
  function haul(d) {
    if (S.phase !== 'walk' && S.phase !== 'home') return; if (S.phase === 'home') { go('walk'); S.met = true; }
    const was = S.u; S.u = clamp(S.u + d, 1, LAST); S.hauled += abs(S.u - was); S.idle = 0; if (S.hauled > 0.7) hint.classList.add('off');
  }
  function squeeze() {
    if (S.phase === 'walk' && S.u > LAST - 1.2) return fly();
    if (S.phase !== 'walk' && S.phase !== 'home') return; S.squeezeAt = S.t; S.from = S.u; S.answered = false; if (A) A.squeeze(S.u, false);
  }
  const wake = () => { if (!A) { try { A = sound(); } catch { return; } if (mute.dataset.off) A.mute(true); } A.resume(); };
  let hold = null;
  canvas.addEventListener('pointerdown', (e) => { if (e.button) return; wake(); hold = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, way: 0, t: performance.now() }; try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer has gone already */ } S.v = 0; canvas.classList.add('held'); });
  canvas.addEventListener('pointermove', (e) => {
    S.mx = e.clientX / innerWidth * 2 - 1; S.my = 1 - e.clientY / innerHeight * 2; S.came = true; if (!hold || e.pointerId !== hold.id) return;
    const dx = e.clientX - hold.x, dy = e.clientY - hold.y; hold.x = e.clientX; hold.y = e.clientY; hold.far += hypot(dx, dy);
    // Sideways hauls the thread, upwards scrolls the page. At the very end of the line any direction will do.
    if (!hold.way && hold.far > 6) { hold.way = abs(dx) >= abs(dy) ? 1 : 2; const d = hold.way === 1 ? dx : -dy; hold.flip = S.u < 1.05 && d < 0 ? -1 : 1; }
    if (!hold.way) return; const d = (hold.way === 1 ? dx : -dy) * hold.flip / min(150, innerWidth * 0.24) * gain(), now = performance.now(); haul(d); S.v = mix(S.v, d / max(0.008, (now - hold.t) / 1000), 0.35); hold.t = now;
  });
  const drop = (e) => { if (!hold || e.pointerId !== hold.id) return; wake(); if (e.type === 'pointerup' && hold.far < 8) squeeze(); if (performance.now() - hold.t > 90) S.v = 0; hold = null; canvas.classList.remove('held'); };
  canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
  addEventListener('wheel', (e) => { if (e.ctrlKey) return; e.preventDefault(); const d = (abs(e.deltaY) > abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1); if (!A || !A.running && navigator.userActivation?.hasBeenActive) wake(); if (S.phase === 'walk' || S.phase === 'home') { S.rolled = performance.now(); S.v += clamp(d, -240, 240) * 0.021 * gain() * (S.u < 1.05 && d < 0 ? 0 : 1); haul(0.0001 * sign(d)); } }, { passive: false });
  addEventListener('keydown', (e) => { if (e.target !== document.body && e.target !== canvas) return; const k = { ArrowLeft: 1, ArrowUp: -1, PageDown: 3, ArrowRight: -1, ArrowDown: 1, PageUp: -3 }[e.key]; wake(); if (k) { e.preventDefault(); if (S.phase === 'walk' || S.phase === 'home') { S.v += k * 2.6 * gain(); haul(0.0001 * k); } } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) squeeze(); } });
  mute.addEventListener('click', () => { const off = !mute.dataset.off; if (off) mute.dataset.off = 1; else delete mute.dataset.off; mute.textContent = off ? 'sound off' : 'sound on'; mute.setAttribute('aria-pressed', String(!off)); wake(); if (A) A.mute(off); });
  document.addEventListener('visibilitychange', () => { if (A) A.sleep(document.hidden); });

  // ---- the squeeze from the far end ----
  let flight = 24;
  function fly() { flight = calm ? 6 : 24.6; if (A && A.running) { flight = calm ? 6 : A.BAR * 10; A.cue(flight); } go('fly'); S.met = true; hint.classList.add('off'); if (A) A.squeeze(300, false); S.v = 0; }
  const quint = (x) => x * x * x * (x * (6 * x - 15) + 10);

  // Views are kept as an eye, a heading and a pitch, so that the camera can turn round on its way.
  const face = (v) => { const d = V.sub(v.aim, v.eye), l = V.len(d); return { ...v, yaw: atan2(d[0], d[2]), pitch: Math.asin(d[1] / l), l }; };
  const back = (v) => ({ ...v, aim: V.add(v.eye, V.mul([sin(v.yaw) * cos(v.pitch), sin(v.pitch), cos(v.yaw) * cos(v.pitch)], v.l)) });
  const between = (a, b, k) => { let turn = b.yaw - a.yaw; while (turn > 0) turn -= 2 * PI; while (turn < -2 * PI) turn += 2 * PI; if (turn < -PI * 1.6) turn += 2 * PI; const o = {}; for (const key of ['fov', 'size', 'focus', 'pitch', 'l']) o[key] = mix(a[key], b[key], k); return { ...o, eye: V.mix(a.eye, b.eye, k), yaw: a.yaw + turn * k }; };
  function along(u) { // flying towards today, beside the line
    const s = W.at(u, 'S'), [x, z] = onPath(u + 5), [ax, az] = onPath(u - 9), l = hypot(ax - x, az - z), d = [(ax - x) / l, (az - z) / l], n = [-d[1], d[0]]; if (n[1] < 0) { n[0] *= -1; n[1] *= -1; }
    const eye = [x + n[0] * 2.3 * s, 0, z + n[1] * 2.3 * s]; eye[1] = max(W.at(u + 3, 'y') + 1.55 * s, height(eye[0], eye[2]) + 0.6 * s); const y = W.at(max(1, u - 9), 'y') + 0.75 * s; return face({ eye, aim: [ax, y, az], fov: aspect < 1 ? 0.95 : 0.74, size: s, focus: 5 * s });
  }
  const high = (k) => { const wide = clamp((aspect - 0.5) / 1.1); return face({ eye: [mix(20, 27, wide) - k * 0.75, mix(38, 31, wide) - k * 0.2, 17 - k * 0.2], aim: [-70, -6, -11], fov: mix(1, 0.7, wide), size: 1, focus: 60 }); };

  // ---- the end of the thread, in your hand ----
  const rope = Array.from({ length: 13 }, () => ({ p: [0, 0, 0], q: [0, 0, 0] })); let ropeOn = false;
  function dangle(a, b, dt) {
    if (!ropeOn) { rope.forEach((k, i) => { k.p = V.mix(a, b, i / 12); k.q = [...k.p]; }); ropeOn = true; } const len = max(0.06, V.len(V.sub(a, b)) * 1.14 / 12), step = min(dt, 0.033);
    for (const k of rope) { const v = V.mul(V.sub(k.p, k.q), 0.965); k.q = k.p; k.p = V.add(k.p, V.add(v, [0, -5 * step * step, 0])); }
    for (let n = 0; n < 14; n++) { rope[0].p = [...a]; rope[12].p = [...b]; for (let i = 0; i < 12; i++) { const p = rope[i].p, q = rope[i + 1].p, d = V.sub(q, p), l = V.len(d) || 1e-6, k = (l - len) / l * 0.5; if (l < len) continue; rope[i].p = V.add(p, V.mul(d, k)); rope[i + 1].p = V.sub(q, V.mul(d, k)); } }
    rope[0].p = [...a]; rope[12].p = [...b];
  }
  const toWorld = (view, x, y, dist) => { const cam = M.look(view.eye, view.aim), half = dist * tan(view.fov / 2); return V.add(V.add(V.add(view.eye, V.mul([-cam[2], -cam[6], -cam[10]], dist)), V.mul([cam[0], cam[4], cam[8]], x * half * aspect)), V.mul([cam[1], cam[5], cam[9]], y * half)); };

  // ---- words ----
  let shown = null, tagged = '', inkAt = 1, change = 0;
  function speak(text) { if (text === shown) return; shown = text; clearTimeout(change); line.classList.add('off'); change = setTimeout(() => { line.textContent = text; line.classList.toggle('off', !text); }, line.textContent ? 420 : 30); }
  function label(u, on) { const [a, b] = count(u), key = on ? a + b : ''; if (key === tagged) return; tagged = key; tag.classList.toggle('off', !on); if (on) { tag.firstElementChild.textContent = a; tag.lastElementChild.textContent = b; } }

  function frame(dt) {
    S.t += dt; S.since += dt; S.idle += dt; const { phase, t } = S; let view, state = { you: true }, words = '', full = 0, speed = 0;
    if (phase === 'walk' || phase === 'home') {
      if (!hold) {
        const was = S.u; S.u = clamp(S.u + S.v * dt, 1, LAST); if (S.u === 1 && was !== 1 || S.u === LAST) S.v = 0; S.v *= exp(-dt * (abs(S.v) > 3 ? 1.5 : 3.2));
        // Settle on the nearest one, but not in the middle of a slow scroll, which this would cancel out.
        if (abs(S.v) < 0.7 && !(performance.now() - S.rolled < 250)) { const to = clamp(round(S.u + S.v * 0.25), 1, LAST), pull = (to - S.u) * 5.5; S.v = damp(S.v, pull, 6, dt); }
      }
      speed = abs(S.v); S.taut = damp(S.taut, clamp(speed / (6 * gain()) + (hold ? 0.35 : 0)), 7, dt); view = W.stand(S.u, aspect);
      if (S.u > LAST - 9) view = back(between(face(view), face(end()), smooth(LAST - 9, LAST - 1, S.u)));
      words = phase === 'home' ? (S.since > 1.6 ? 'You have one hand free.' : '') : S.met && S.u < 1.5 ? 'You have one hand free.' : said(S.u);
      // A squeeze runs off down the line. A little later it comes back.
      const q = t - S.squeezeAt; if (q < 5.6) { const out = q < 2.8, d = out ? q * 13 : (5.6 - q) * 13; state.pulse = S.from + d; state.heat = 0.85 * exp(-d / 26) * smooth(0, 0.12, q) * smooth(5.6, 5.45, q); if (!out && d < 1.5 && !S.answered) { S.answered = true; S.winkAt = t; if (A) A.squeeze(S.u, true); } } if (t - (S.winkAt ?? -9) < 0.42) state.wink = round(S.u);
    } else if (phase === 'fly' && calm) {
      // No flying for anyone who has asked for less movement: a fade, and she is there.
      const k = clamp(S.since / flight); S.u = k < 0.5 ? LAST : 1; view = k < 0.5 ? face(end()) : W.stand(1, aspect); state.fade = smooth(0.1, 0.45, k) * smooth(0.9, 0.55, k); full = smooth(0.2, 0.8, k); state.pulse = S.u; state.heat = 1 - k; words = 'It goes from hand to hand.'; if (k >= 1) { go('arrive'); if (A) A.squeeze(1, true); }
    } else if (phase === 'fly') {
      const k = clamp(S.since / flight), u = mix(LAST, 1, quint(k) * 0.9 + 0.1 * k); speed = abs(u - S.u) / max(dt, 1e-3); S.u = u; full = smooth(0.12, 0.75, k); state.heat = smooth(0, 0.03, k); state.pulse = u - 3.2 * smooth(0, 0.1, k) * smooth(1, 0.9, k);
      const a = face(end()), b = along(u); view = back(k < 0.5 ? between(k < 0.12 ? between(a, face(W.stand(u, aspect)), smooth(0.02, 0.12, k)) : face(W.stand(u, aspect)), b, smooth(0.04, 0.2, k)) : between(face(W.stand(u, aspect)), b, 1 - smooth(0.84, 0.99, k)));
      state.behind = 95; state.ahead = mix(20, 110, max(smooth(0.2, 0.06, k), smooth(0.84, 0.95, k))); S.taut = damp(S.taut, 0.55, 3, dt); words = k > 0.3 && k < 0.62 ? 'It goes from hand to hand.' : k > 0.66 && k < 0.95 ? 'Every one of them passes it on.' : ''; if (S.since > flight) { go('arrive'); S.winkAt = t; if (A) A.squeeze(1, true); }
    } else if (phase === 'arrive') {
      S.u = 1; view = W.stand(1, aspect); full = 1; state.pulse = 1; state.heat = 1 - smooth(0, 1.6, S.since); S.taut = damp(S.taut, 0, 1.5, dt); if (S.since < 0.45) state.wink = 1; words = 'There.'; if (S.since > 3.2) go('crane');
    } else {
      S.u = 1; const k = S.since, up = quint(clamp(k / 8)) * (1 - quint(clamp((k - 15) / 7.5))), a = face(W.stand(1, aspect)); view = back(between(a, high(k), calm ? step(up) : up)); full = mix(1, 0.25, smooth(6, 20, k)); state.pulse = -20; Object.assign(state, { ahead: LAST, behind: 3, sea: up > 0.05 ? 330 * up + 70 : 0, haze: mix(1, 0.16, up), blur: mix(1, 0.4, up), wideShadow: mix(1, 5, up) });
      words = k > 4 && k < 10.5 ? 'Four billion years, and not one of them died before she had a daughter.' : k > 11.2 && k < 16.5 ? 'Nobody in this line ever let go.' : ''; if (k > 22.6) { go('home'); S.met = true; }
    }

    // A breath of movement in the camera, and a little of the visitor's own.
    S.px = damp(S.px, S.mx, 3, dt); S.py = damp(S.py, S.my, 3, dt); { const s = view.size, cam = M.look(view.eye, view.aim), r = [cam[0], cam[4], cam[8]], a = (calm ? 0 : 1) * s; view.eye = V.add(view.eye, V.add(V.mul(r, a * (0.05 * S.px + 0.012 * sin(t * 0.41))), [0, a * (0.035 * S.py + 0.01 * sin(t * 0.53)), 0])); }

    const mum = W.body[1], hand = [mum.x + cos(mum.yaw) * mum.palm[0] + sin(mum.yaw) * mum.palm[2], mum.y + mum.palm[1] + 0.012 * sin(t * 0.9), mum.z - sin(mum.yaw) * mum.palm[0] + cos(mum.yaw) * mum.palm[2]];
    if (S.u < 9 && phase !== 'fly') {
      if (!S.met) {
        // The title is the near end of the thread. Hauling on it pulls the letters out one by one.
        if (!title) { const tallish = aspect < 1.05; title = hang(write(tallish ? ['The distaff', 'side'] : ['The distaff side']), W.stand(1, aspect), aspect, tallish ? -0.86 : -0.9, tallish ? 0.88 : 0.87, tallish ? 0.88 : 0.56 * min(1, 1.95 / aspect)); }
        state.thread = (Y) => {
          const p = title.line, gone = clamp((S.u - 1) / 2.4), n = p.length, r = title.k * 0.062, first = floor(gone * (n + 8)), far = p[n - 1], over = V.add(V.mix(far, hand, 0.62), [0.1, 0.62 - 0.3 * S.taut, 0.1]); let s = -first * 0.2;
          for (let i = first; i < n; i++) { const j = 0.35 * title.k * gone * (1 - gone) * sin(i * 0.7 + t * 9) * S.taut; Y.add(p[i][0], p[i][1] + j + 0.004 * sin(t * 1.1 + i * 0.05), p[i][2], i * 0.22 - gone * 90, r); s = i * 0.22; if (title.breaks.includes(i)) Y.cut(); }
          for (let i = max(1, first - n + 1); i <= 7; i++) { const f = i / 8; Y.add(...[0, 1, 2].map((c) => (1 - f) * (1 - f) * far[c] + 2 * f * (1 - f) * over[c] + f * f * hand[c]), s + i * 0.8 - gone * 90, mix(r, 0.0125, f)); } Y.add(...hand, s + 7 - gone * 90, 0.0125); Y.cut();
          title.bits.forEach((b, k) => { const fall = clamp((gone - 0.12 - k * 0.09) * 3.5); if (fall < 1) { b.forEach((q, i) => Y.add(q[0] + fall * 0.2, q[1] - fall * fall * 1.6, q[2], i * 0.22, r * 0.95 * (1 - fall))); Y.cut(); } });
        };
      } else if (phase === 'home' || phase === 'walk') {
        const free = toWorld(view, S.came ? S.px : 0.66, S.came ? S.py : -1.15, view.focus * 0.6), lean = V.sub(free, hand), l = V.len(lean) || 1; state.free = V.add(hand, V.mul(lean, 0.13 / max(l, 0.6))); dangle(state.free, free, dt); state.look = phase === 'home' && S.since < 4 ? null : free;
        state.thread = (Y) => { rope.forEach((k, i) => Y.add(...k.p, i * 1.4, 0.0125)); Y.cut(); };
      }
    } else ropeOn = false;

    // The rock. Going back, it climbs out of its own fire and hangs in the sky for as long as you stand there.
    const u = S.u; if (u > 184 && u < 196) {
      const k = (u - 188.4) / 5.6; if (k > 0) { const f = face(view), yaw = f.yaw + 0.24 * (aspect < 1 ? 0.4 : 1) + k * 0.12, up = 0.02 + 0.2 * k ** 0.8, dir = [sin(yaw) * cos(up), sin(up), cos(yaw) * cos(up)], side = [cos(yaw), 0, -sin(yaw)]; state.rock = [...dir, 0.05 * smooth(1.35, 1, k)]; const tail = V.add([0, 0.86, 0], V.mul(side, -0.5)); state.tail = V.norm(V.sub(tail, V.mul(dir, V.dot(tail, dir)))); }
      const heat = u < 188.4 ? exp(-(188.4 - u) / 1.1) : exp(-(u - 188.4) / 0.35); state.flash = V.mul([1.7, 0.75, 0.25], heat * (0.62 + 0.1 * sin(t * 23)));
    }
    if (A && (S.was ?? u) > 188.4 !== u > 188.4) A.boom(); S.was = u;

    root.classList.toggle('late', S.u > 326 && phase === 'walk'); speak(words); label(S.u, (phase === 'walk' && S.u > 1.6) || phase === 'fly'); hint.classList.toggle('squeeze', S.u > LAST - 1.5); if (phase === 'walk' && S.idle > (S.u > LAST - 1.5 ? 1 : 14) && !hold && (!S.met || S.u > 2)) hint.classList.remove('off'); else if (S.u > LAST - 1.5 && phase !== 'walk') hint.classList.add('off');
    const L = lightAt(S.u), sky = V.mix(L.mid, L.top, 0.45), lum = 0.3 * sky[0] + 0.6 * sky[1] + 0.1 * sky[2], dark = S.u > 266 || lum < (inkAt ? 0.23 : 0.27) ? 0 : 1; if (dark !== inkAt) { inkAt = dark; root.classList.toggle('night', !dark); }
    if (A) A.follow(S.u, speed, full, t);
    const [scale, detail] = LEVELS[level]; if (S.u > 338) state.blur = mix(1, 0.3, smooth(338, 344, S.u)); Object.assign(state, { u: S.u, view, t, w, h, scale, detail, slack: 1 - S.taut, lamp: S.u > 320 ? 2.5 + 1.2 * sin(t * 0.8) : 0 }); W.render(state);
  }
  const step = (x) => (x > 0.5 ? 1 : 0);
  // The last place to stand: the oldest mother, and what the thread is spun from.
  function end() {
    const b = W.body[LAST], o = W.things.origin, tall = 1 - clamp((aspect - 0.5) / 1.1), mid = V.mix([b.x, b.y, b.z], o, 0.5);
    return { eye: V.mix([mid[0] + 0.75, b.y + 0.5, mid[2] + 1.95], [b.x + 1.15, b.y + 0.78, b.z + 0.72], tall), aim: V.mix([mid[0] + 0.1, b.y + 0.72, mid[2]], [o[0] + 0.25, b.y + 0.52, o[2] + 0.12], tall), fov: mix(0.66, 0.9, tall), size: 0.42, focus: mix(2.05, 2, tall) };
  }

  let before = performance.now();
  const loop = (now) => { const dt = min(0.1, max(0, (now - before) / 1000)); before = now; govern(dt); frame(dt); requestAnimationFrame(loop); };
  hint.classList.remove('off'); requestAnimationFrame(loop);
}

// If the graphics card is taken away and given back, begin again.
canvas.addEventListener('webglcontextlost', (e) => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => location.reload());

start().catch((e) => { console.error(e); document.body.classList.add('ready', 'failed'); });
