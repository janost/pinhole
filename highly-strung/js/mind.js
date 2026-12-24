// What goes on in the cat: where it looks, what it makes of being stroked or pulled about, and where its paws are. It only ever changes a pose.
import { pose, CAMERA } from './cat.js';

export const ORDER = ['ginger', 'black', 'silver', 'siamese', 'tortie', 'white'];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const spring = x => ({ x, v: 0 }), go = (s, to, w, z, dt) => { const n = Math.max(1, Math.ceil(w * dt / .4)), d = dt / n; for (let i = 0; i < n; i++) { s.v += (w * w * (to - s.x) - 2 * z * w * s.v) * d; s.x += s.v * d; } return s.x; };
// A point of the picture, moved towards the visitor by z.
export const plane = (u, v, z) => { const k = (CAMERA[2] - z) / CAMERA[2]; return [CAMERA[0] + (u - CAMERA[0]) * k, CAMERA[1] + (v - CAMERA[1]) * k, z]; };

export function createMind({ strike, onLeave, onArrive, calm = false }) {
  const s = pose(), look = [0, 0, 6].map(spring), head = [0, 0, 0].map(spring), yaw = spring(0), pitch = spring(0), roll = spring(0), pupil = spring(.35), lid = [spring(0), spring(0)], ears = [0, 0, 0, 0].map(spring), shift = spring(0), mouth = spring(0), happy = spring(0), puff = spring(0);
  const paws = [0, 1].map(i => ({ at: [(i ? 1 : -1) * .62, -3.55, .75].map(spring), up: spring(0), taps: [], swat: null })); let coat = 0, state = 'here', since = 0, bliss = 0, fright = 0, anger = 0, arousal = 0, tilt = 0, tiltFor = 0, blink = 3, blinking = 0, wander = [0, .1, 9], wanderFor = 1, cooldown = 1, yawn = 0, tail = 0, awake = 0, twitch = [0, 0], twitchFor = 2, turn = 0, bowing = 0;
  const to = (name) => { state = name; since = 0; };
  const self = {
    pose: s, get coat() { return ORDER[coat % ORDER.length]; }, set coat(c) { coat = Math.max(0, ORDER.indexOf(c)); }, get state() { return state; }, get bliss() { return bliss; }, get fright() { return fright; }, get anger() { return anger; }, get ready() { return state === 'here' && awake > .9 && fright < .3; },
    wake(v) { awake = v; },
    startle(k) { fright = Math.min(1.3, fright + k); bliss *= .2; for (const p of paws) p.taps.length = 0; }, annoy(k) { if (state === 'here') anger += k; }, hear(u) { turn = clamp(u / 3, -1, 1); if (Math.random() < .12 && tiltFor < -2) { tilt = Math.random() < .5 ? -.32 : .32; tiltFor = 1.1; } },
    // It has finished playing: a yawn, and the next one can have a go.
    bow() { yawn = 1; bowing = 3.2; },
    // Asks for a paw to come down at a point at a certain time. Says whether one of them will.
    tap(u, v, when, now) {
      const near = u < 0 ? 0 : 1; for (const i of [near, 1 - near]) { const last = paws[i].taps.at(-1); if (!last || when - last.when > (i === near ? .24 : .36)) { if (i !== near && Math.abs(u) > 1.2) continue; paws[i].taps.push({ u, v, when }); return true; } } return false;
    },
    step(dt, now, { u, v, on, still, speed, down, playing, view }) {
      since += dt; if (bowing > 0 && (bowing -= dt) <= 0 && state === 'here' && !on) to('drop'); const [hw, V, , Y] = view, bottom = Y - V, hx = head[0].x, hy = head[1].x + shift.x, over = on && !down && Math.hypot((u - hx) / 1.15, (v - hy - .15) / 1.25) < 1 && state === 'here';
      // Being stroked
      if (over && still < .25 && speed > .15 && speed < 9 && fright < .4) bliss = Math.min(1, bliss + dt * .30); else bliss = Math.max(0, bliss - dt * (over ? .05 : .16)); if (down) bliss = Math.max(0, bliss - dt * 2);
      fright = Math.max(0, fright - dt * (down ? .15 : .75)); anger = Math.max(0, anger - dt * .035); arousal += ((on && still < .4 && !over ? clamp(speed / 9, 0, 1) : 0) - arousal) * dt * 3;
      // Coming and going
      if (state === 'here' && anger >= 1) { to('cross'); onLeave(); }
      if (state === 'cross' && since > .75) to('drop'); if (state === 'drop' && since > .7) { to('away'); coat++; anger = fright = bliss = 0; onArrive(); } if (state === 'away' && since > 2.1) to('peek'); if (state === 'peek' && since > 2.4) to('here');
      const low = bottom - 2.5, eyes = bottom + .02; go(shift, state === 'drop' || state === 'away' ? low : state === 'peek' ? eyes : 0, state === 'drop' ? 13 : state === 'peek' ? 4.5 : 6, state === 'drop' ? 1 : .8, dt);
      // Where to look
      wanderFor -= dt; if (wanderFor < 0) { wanderFor = 1.2 + Math.random() * 3.2; wander = Math.random() < .45 ? [0, .1, 9] : [(Math.random() * 2 - 1) * hw * .8, Y + (Math.random() * 1.6 - .8) * V * .8, 3]; }
      let L = plane(u, v, 2.6), care = 1; const busy = paws.flatMap(p => p.taps).filter(t => t.when > now - .15).sort((a, b) => a.when - b.when)[0];
      if (state === 'peek') L = [since < 1 ? -4 : since < 1.7 ? 4 : 0, bottom + .6, 5]; else if (playing && busy) L = plane(busy.u, busy.v + .1, 2.2); else if (!on || still > 5) { L = playing ? plane(Math.sin(now * .4) * 1.2, -.6, 3) : [wander[0], wander[1], wander[2]]; care = .8; }
      look.forEach((q, i) => go(q, L[i], 24, .9, dt)); s.look = look.map(q => q.x);
      const tx = L[0] - hx, ty = L[1] - hy - .05, far = Math.max(1.5, 8.6 - L[2]); let toYaw = clamp(Math.atan2(tx, far) * .85, -.62, .62) * care, toPitch = clamp(Math.atan2(ty, far) * .8, -.42, .36) * care, toRoll = 0; tiltFor -= dt; if (tiltFor > 0) toRoll = tilt;
      const lean = [0, 0, 0]; if (bliss > .05) { const k = smooth(.05, .5, bliss), dx = clamp(u - hx, -1, 1); lean[0] = dx * .22 * k * (over ? 1 : 0); toRoll += dx * .30 * k * (over ? 1 : 0) + Math.sin(now * 1.3) * .07 * k; toYaw *= 1 - .75 * k; toPitch = toPitch * (1 - k) + .16 * k; lean[1] = .06 * k * Math.sin(now * 1.9); }
      if (playing && busy) { toRoll += clamp(busy.u * -.05, -.1, .1); lean[1] -= .05; }
      const f = clamp(fright, 0, 1); lean[1] -= .28 * f; lean[2] -= .7 * f; toPitch -= .06 * f; if (state === 'cross') { lean[2] += .7; lean[1] -= .15; toPitch = -.05; }
      s.yaw = go(yaw, toYaw, 7.5, .85, dt); s.pitch = go(pitch, toPitch, 7.5, .85, dt); s.roll = go(roll, toRoll, 6, .75, dt); s.head = head.map((q, i) => go(q, lean[i], f > .2 ? 16 : 7, .8, dt));
      // Eyes
      blink -= dt; if (blink < 0) { blinking = .16; blink = Math.random() < .2 ? .3 : 1.6 + Math.random() * 4.2; } blinking -= dt; yawn = Math.max(0, yawn - dt / 2.6); const gape = yawn > 0 ? Math.sin(Math.PI * (1 - yawn)) ** 1.5 : 0;
      let open = (.98 + .22 * f + .12 * arousal) * (1 - .66 * smooth(.18, .62, bliss)) * (1 - .92 * smooth(.2, .7, gape)) * smooth(0, 1, awake); if (state === 'cross') open = .62; if (blinking > 0 && f < .5) open = 0; lid.forEach((q, i) => go(q, open, blinking > 0 ? 55 : 26, 1, dt)); s.lids = lid.map(q => clamp(q.x, 0, 1.25)); s.happy = go(happy, smooth(.15, .6, bliss) + .3 * gape, 6, 1, dt);
      s.pupil = clamp(go(pupil, state === 'cross' ? .12 : clamp(.48 + .45 * arousal + .7 * f + (down ? .35 : 0) + (playing ? .12 : 0) + .03 * Math.sin(now * .9), .1, 1), 9, .8, dt), .03, 1);
      // Ears, mouth, tail
      twitchFor -= dt; if (twitchFor < 0) { twitchFor = .8 + Math.random() * 4; twitch = [0, 1].map(() => Math.random() < .5 ? (Math.random() - .3) * .5 : 0); } if (twitchFor < .4) twitch = [0, 0]; turn *= Math.exp(-dt * .9); const flat = clamp(f * 1.05 + (state === 'cross' ? 1 : 0) + .22 * smooth(.2, .7, bliss) + anger * .25 + gape * .35, 0, 1.05);
      s.ears = ears.map((q, i) => go(q, i < 2 ? flat : twitch[i - 2] + (i === 2 ? -turn : turn) * .45, 17, .7, dt)); s.mouth = Math.max(0, go(mouth, state === 'cross' ? .75 : gape, 13, .9, dt)); s.puff = Math.max(0, go(puff, state === 'cross' ? 1 : f * .8, 8, .8, dt));
      tail += dt * (.8 + 4.5 * Math.min(1, anger + f) + 1.2 * arousal); s.tail = [tail, .5 + .25 * f, 1]; s.breath += dt * (bliss > .3 ? 2.6 : 1.7 + 2 * f); s.trip = calm ? 0 : smooth(.45, 1, bliss) * .95; s.shift = [0, shift.x, 0];
      // Paws
      cooldown -= dt; const reach = on && !playing && state === 'here' && !over && fright < .5 && bliss < .1 && still > .5 && still < 20 && v < Y + V * .35 && Math.abs(u) < 2.5 && v > bottom + .1;
      if (reach && cooldown < 0 && !down || down && state === 'here' && cooldown < -1.2 && fright < .6 && Math.abs(u) < 2.6 && v < .9) { const i = u < s.head[0] ? 0 : 1; if (!paws[i].swat) { paws[i].swat = { t: 0, hit: false }; cooldown = 1.1 + Math.random() * 2.6; if (Math.random() < .4) cooldown = .25; } }
      paws.forEach((p, i) => {
        const side = i ? 1 : -1; let at = [side * .62, -3.55, .75], up = 0, w = 11; while (p.taps.length && p.taps[0].when < now - .09) p.taps.shift(); const t = p.taps[0];
        if (state === 'here' && playing) { at = plane(side * .92, bottom + .46 + .05 * Math.sin(now * 2 + i), 2.1); up = .9; if (t && t.when - now < .62) { const hit = t.when - now < .13; at = plane(t.u, t.v - (hit ? 0 : .30), hit ? 2.35 : 1.8); at[1] -= .12; up = 1; w = hit ? 38 : 17; } }
        if (p.swat) { const q = p.swat; q.t += dt; const hit = q.t > .22 && q.t < .36; at = plane(u + side * (hit ? -.05 : .25), v - (hit ? .05 : .45), hit ? 2.5 : 1.7); up = 1; w = hit ? 40 : 20; if (q.t > .30 && !q.hit) { q.hit = true; strike(u, v, i); } if (q.t > .62) p.swat = null; }
        s.paws[i] = p.at.map((q, k) => go(q, at[k], w, .85, dt)); s.up[i] = clamp(go(p.up, up, 16, .9, dt), 0, 1);
      });
      return s;
    },
  };
  return self;
}
