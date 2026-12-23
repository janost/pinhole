// What happens, and when. Everything while you hold is a function of how long you have held; everything after is a function of how high it got.
import { V, clamp, smooth, lerp, damp, curve } from './gl.js';

const CROWN = [1.15, .012, .75], ASKEW = [.5, .28, -.8];     // where the sea puts the crown down
// seconds held -> ...
const HEIGHT = curve([[0, 0], [.5, .14], [2, 1.1], [4.5, 3.4], [8, 8.5], [12, 17], [17, 32], [24, 56], [31, 78], [38, 91], [52, 98]]);
const FACE = curve([[0, 3.3], [2, 4.4], [4.5, 6.2], [8, 8.5], [12, 11], [17, 13.5], [24, 16], [33, 17], [40, 10], [52, 9.4]]);
const BACK = curve([[0, 5.4], [3.5, 6.4], [8, 9.5], [12, 12.5], [17, 16.5], [24, 20], [32, 21], [39.5, 4.9], [52, 4.4]]);
const WIDE = curve([[0, 34], [4.5, 42], [8, 50], [12, 58], [17, 66], [24, 72], [32, 73], [39.5, 43], [52, 41]]);
const EYEY = curve([[0, 1.75], [12, 1.8], [24, 2], [34, 1.9], [40, 1.35], [52, 1.3]]);
const LEAN = curve([[0, 0], [17, .01], [30, .05], [52, .13]]);
const ARRIVE = 36, OPEN = 43.5, THROUGH = 46.5, FORYOU = 52.5, LIMIT = 70;      // the big one: turns up, opens an eye, looks at him, looks at you. Nobody's arm is that good.

const LINES = [
  [1.2, 'Thank you for holding.'],
  [6.5, 'The sea is experiencing higher than usual volumes.'],
  [13, 'You are behind four thousand herring.'],
  [20, 'Did you know you can also visit the sea in person?'],
  [27, 'Your tide is important to us.'],
  [THROUGH, 'You are through to the sea.'],
  [FORYOU, 'It’s for you.'],
];

export function story(S) {
  Object.assign(S, { aspect: 1.6, mode: 'idle', held: 0, since: 0, press: false, H: 0, D: 3.3, lean: 0, foam: 0, calm: 1, cove: .35, coveW: 40, coveX: 0, crown: 'on', star: false, lift: 0, turn: 0, nod: 0, soak: 0, wet: 0, drops: 0, dusk: 0, under: 0, fade: 1, gain: 1, inner: 1, murk: 1, white: 0, hand: [0, 1, 1, 0], point: [0, 0], floods: 0, eye: [0, 0, 0, .3], wind: 1, quake: 0, say: null, homing: false, company: false, gate: false });
  let peak = 0, cam = null, said = -1, crownV = null, eye = { look: [0, 0], blink: 0, next: 4 };
  const listeners = [];
  const tell = (what, data) => listeners.forEach(f => f(what, data));
  const go = mode => { S.mode = mode; S.since = 0; tell(mode); };

  function press() { if (S.gate) return; S.press = true; if (S.mode === 'idle' || S.mode === 'after' && S.since > 1.2) answer(); }
  function answer() { S.held = 0; said = -1; S.say = null; if (S.crown !== 'on' && !S.company) S.crown = null; go('hold'); }
  function release() { if (!S.press) return; S.press = false; if (S.mode === 'hold') letGo(); }
  function letGo() { peak = S.H; S.peakHeld = S.held; S.from = { D: S.D, lean: S.lean, H: S.H, back: cam.back }; S.say = peak < 3 ? 'You have been disconnected.' : null; go('fall'); }

  function framing(back, fov, y, side, low) {
    const tall = S.aspect < 1, f = tall ? lerp(fov, Math.min(86, fov * 1.45), clamp((1 - S.aspect) * 2)) : fov;
    return { back, fov: f, y, side, low, tilt: 0 };
  }

  function update(dt) {
    S.since += dt; if (S.press && S.mode === 'idle' && S.since > .3) answer();
    const px = S.point[0], py = S.point[1];
    let view = null, lift = 0, gaze = [px * .10, .02 + py * .04];
    S.quake = S.still ? 0 : damp(S.quake, 0, 1.6, dt); S.white = damp(S.white, 0, S.under ? 1.3 : 1.6, dt);

    if (S.mode === 'hold') {
      S.held += dt; const h = S.held;
      S.H = HEIGHT(h); S.D = FACE(h); S.lean = LEAN(h); S.calm = 1 - smooth(0, 2.5, h); S.foam = 0; lift = smooth(0, .7, h);
      S.shake = smooth(10, 39, h) * (1 + .5 * smooth(49, 62, h)); S.cove = .35 * smooth(0, 10, h) * lerp(1, .55, smooth(34, 40, h));
      view = framing(BACK(h), WIDE(h), EYEY(h), lerp(.30, .34, smooth(34, 40, h)), lerp(lerp(.13, .085, smooth(3, 17, h)), .045, smooth(34, 40, h)));
      const line = LINES.findLastIndex(l => l[0] <= h); if (line !== said) { said = line; S.say = line < 0 ? null : LINES[line][1]; }
      if (said >= 0 && h > LINES[said][0] + (h > THROUGH ? 4.6 : 5.2)) S.say = null;
      if (h > LIMIT) { S.press = false; letGo(); }
    } else if (S.mode === 'fall') {
      // it stands there a moment longer than it needs to
      const F = S.from, big = smooth(1.2, 2.4, peak), wait = Math.min(1.3, peak * .02), T = 1.15 + Math.sqrt(peak) * .27, q = clamp((S.since - wait) / T, 0, 1);
      lift = 1 - smooth(0, .5, S.since);
      const back = lerp(F.back, Math.max(F.back, Math.min(15, 3 + peak * .2)), smooth(10, 40, peak)), reach = lerp(-1.4, -(cam.back - 1 - smooth(4, 40, peak) * 3), big);
      S.D = lerp(F.D + 5 * Math.sin(Math.min(1, S.since / (wait + T * .5)) * Math.PI) * smooth(10, 60, peak), reach, q ** 2.6);
      S.H = F.H * lerp(1 - .55 * smooth(5, 40, peak) * smooth(.1, 1.1, q) - .15 * q, 1 - .8 * q, 1 - big); S.lean = F.lean + (big * lerp(.45, 1.15, smooth(5, 40, peak)) + .12) * q ** 1.6;
      S.foam = smooth(.05, 1, q); S.shake = 0; S.calm = 0; S.cove = damp(S.cove, .35 * smooth(3, 20, peak), 1.5, dt);
      S.quake = Math.max(S.quake, Math.min(1, peak / 40) * smooth(.2, 1, q)); S.white = Math.max(S.white, .8 * big * smooth(.80, 1, q));
      view = framing(back, lerp(cam.fov, 76, smooth(10, 40, peak)), lerp(cam.y, 1.7, .1), .28, .09); view.tilt = .50 * smooth(8, 40, peak) * smooth(.22, .8, q);
      if (q >= 1) {
        S.soak = Math.max(S.soak, big); S.white = big;
        if (big > .5) { S.under = 1; S.level = clamp(peak * .55, 3.4, 26); S.stay = clamp(2.2 + peak * .09, 2.4, 10); S.H = S.level; S.D = -500; S.lean = 0; S.cove = 0; S.foam = 0; S.floods++; S.duskTo = S.floods % 2 ? .85 : 0; if (S.crown === 'on') { S.crown = { p: [.02, 1.42, -.02], dir: [0, 0, -1], roll: .2 }; crownV = [.05, .62, -.25]; S.star = peak > 7; } else if (S.company) { S.company = false; crownV = [-.1, .9, -.3]; } go('under'); }
        else { S.H = 0; S.ebb = F.H * .28; go('drain'); }
      }
    } else if (S.mode === 'under') {
      S.dusk = S.duskTo; S.calm = .3; S.H = S.level;
      view = framing(5.2, 40, 1.6, .28, .13);
      S.flood = [-.5 + Math.sin(S.t * .5) * .5, .7 + .5 * Math.sin(S.t * .8), .9 + 6 * Math.exp(-S.since * .8) + .5 * Math.sin(S.t * .63)];
      gaze = [Math.sin(S.t * .4) * .25, .25 * smooth(1.5, 4, S.since)];
      if (S.crown && S.crown !== 'on') { const c = S.crown; crownV = V.mix(crownV, [-.02, -.10, -.13], 1 - Math.exp(-dt * .8)); c.p = V.add(c.p, V.mul(crownV, dt)); if (c.p[1] < .1) c.p[1] = .1; const a = S.since * .8; c.dir = [Math.sin(a), .55 * Math.sin(a * .7), -Math.cos(a)]; c.roll = Math.sin(a * .6) * .7; }
      if (S.since > S.stay) go('drain');
    } else if (S.mode === 'drain') {
      const T = S.under || S.level ? 3.6 : 2.2, from = S.level || S.ebb || .3, q = clamp(S.since / T);
      S.D = -500; S.H = from * (1 - q) ** 1.8; S.calm = lerp(.25, 1, smooth(.5, 1, q)); S.foam = 0;
      view = S.level ? framing(5.2, 40, 1.6, .28, .13) : framing(cam.back, cam.fov, cam.y, cam.side, cam.low);
      if (S.under && S.H - .17 < cam.y - .04) { S.under = 0; S.drops = 1; tell('surface'); }
      S.wet = 1; S.soak = Math.max(S.soak, S.level ? 1 : .3);
      if (q >= 1) {
        const flooded = S.level > 0; S.level = 0; S.H = 0; S.D = 3.3; S.calm = 1; S.ended = flooded;
        if (S.crown && S.crown !== 'on' && !S.company) { S.crown = { p: CROWN, dir: ASKEW, roll: .30 }; S.homing = false; go('after'); }
        else if (!S.crown && flooded) { S.crown = { p: [7, 0, .1], dir: [0, 0, -1] }; S.homing = true; go('after'); }
        else go('idle');
      }
    } else if (S.mode === 'after') {
      // the crown gets up and leaves. Next time the sea has been in, it comes back, and stays.
      const t = S.since, c = S.crown; view = framing(4.3, 34, 1.12, .32, .17); S.H = 0; S.D = 3.3; S.calm = 1;
      S.say = t > 1.6 && t < 6 ? 'The sea has ended the call.' : null;
      let up, x, z, walk, tip = 0;
      if (S.homing) {
        const go1 = clamp((t - 4) / 4.2), go2 = clamp((t - 9.2) / 1.4); up = 1 - smooth(11.2, 11.9, t); walk = go1 > 0 && go1 < 1 || go2 > 0 && go2 < 1; x = lerp(lerp(7, 2.2, go1), 1.25, go2); z = lerp(.1, .62, go1);
        if (t > 14.5) { S.company = true; go('idle'); }
      } else {
        const run = Math.max(0, t - 8.2), on = Math.max(0, run - 3); up = smooth(6.4, 7.2, t); walk = run > 0 && run < 1.6 || on > 0; x = CROWN[0] + .55 * Math.min(run, 1.6) + on * .8; z = CROWN[2] - .10 * Math.min(run, 1.6) - on * .30;
        if (t > 5 && t < 6.4) tip = Math.sin(t * 22) * .05 * smooth(5, 5.3, t);
        if (x > 7) { S.crown = null; go('idle'); }
      }
      c.p = [x, lerp(S.homing ? -.002 : .012, .080, up) + (walk ? Math.abs(Math.sin(t * 13)) * .008 : 0), z]; c.dir = V.norm(V.mix(S.homing ? [.12, 0, -1] : ASKEW, [.12, 0, -1], up)); c.roll = lerp(S.homing ? 0 : .30, walk ? Math.sin(t * 13) * .06 : 0, up) + tip; c.legs = up > .15 ? walk ? 1 : .3 : 0;
      const see = S.homing ? smooth(4.4, 6, t) * (1 - smooth(12.6, 13.8, t)) : smooth(6.6, 8.4, t); gaze = [clamp(Math.atan2(x, -z) * see, 0, 1.5), -.32 * see * smooth(6, 1.5, x)];
    } else { // idle
      view = framing(5.4, 34, 1.75, .30, .13); S.H = 0; S.D = 3.3; S.calm = 1; S.lean = 0; S.cove = 0;
      if (S.since > (S.floods || S.held ? 3.2 : .9)) S.say = S.gate ? 'Tap to be connected.' : S.floods ? 'Please continue to hold.' : 'Please hold.';
    }

    if (S.mode !== 'under' && S.mode !== 'fall') { S.soak = damp(S.soak, 0, .025, dt); S.wet = damp(S.wet, 0, .03, dt); }
    if (!S.under) S.drops = damp(S.drops, 0, .5, dt);
    S.lift = damp(S.lift, lift, 9, dt); S.turn = damp(S.turn, gaze[0], 3, dt); S.nod = damp(S.nod, gaze[1], 3, dt);
    S.wind = damp(S.wind, S.mode === 'hold' ? lerp(1.1, .55, smooth(38, 41.5, S.held)) : S.mode === 'fall' ? 2.4 : .8, 1.2, dt);

    // the whale that has something to say
    S.giant = null;
    if (S.mode === 'hold' && S.held > ARRIVE - 11 || S.mode === 'fall' && S.peakHeld > ARRIVE) {
      const h = S.mode === 'hold' ? S.held : S.peakHeld + S.since * .5, L = 56, k = 1 - (1 - clamp((h - ARRIVE + 1) / 9)) ** 2.6;
      const ex = lerp(66, S.aspect < 1 ? 1.9 : 4.3, k), y = lerp(24, 5.3, smooth(ARRIVE - 5, ARRIVE + 5, h)) + Math.sin(S.t * .45) * .14, z = -FACE(h) - lerp(58, 6.4, smooth(ARRIVE - 7, ARRIVE + 4, h));
      S.giant = [[ex + (.5 - .213) * L, y, z], L, [-1, Math.sin(S.t * .4) * .01 - .05 * (1 - k), .10 * (1 - k)], .06, S.t * .55, lerp(.9, .22, k), 0, 0];
      const op = smooth(OPEN, OPEN + 2.2, h); eye.next -= dt; if (eye.next < 0) { eye.next = 3.5 + Math.random() * 4; eye.blink = 1; } eye.blink = Math.max(0, eye.blink - dt * 1.6);
      const lid = eye.blink > 0 && op > .95 ? 1 - Math.sin(eye.blink * Math.PI) ** 2 * .96 : 1, me = smooth(FORYOU - .3, FORYOU + .8, h);
      const want = [lerp(lerp(-.7, .62, smooth(OPEN + 1.6, OPEN + 2.6, h)), -.10 - px * .30, me), lerp(lerp(0, -.62, smooth(OPEN + 1.6, OPEN + 2.6, h)), -.34 + py * .35, me)];
      eye.look = [damp(eye.look[0], want[0], 7, dt), damp(eye.look[1], want[1], 7, dt)];
      S.eye = [op * lid, eye.look[0], eye.look[1], .35 + .5 * smooth(FORYOU, FORYOU + 2, h)];
    } else if (S.mode === 'under' && S.peakHeld > 26) { // and on its way out, over his head
      const t = S.since, L = 34; S.giant = [[-15 - t * .5, 6.6 + Math.sin(t * .4) * .5 + t * .22, 13 - t * 5.2], L, [-.10, .05, -1], -.15, S.t * 1.0, 1, 0, 0]; S.eye = [1, .3, -.4, .4];
    }

    // where the camera ends up
    if (!cam) cam = { ...view }; const rate = S.mode === 'hold' ? 4 : S.mode === 'fall' ? 2 : S.mode === 'under' ? 6 : 1.4;
    for (const k in view) cam[k] = damp(cam[k], view[k], rate, dt);
    if (S.mode === 'under' && S.since < dt * 1.5) Object.assign(cam, view);
    const q = S.quake * .05, n = (a, b) => S.still ? 0 : Math.sin(S.t * a + b) * Math.sin(S.t * a * .73 + b * 2), sway = [n(.31, 1) * .05 + n(23, 2) * q * cam.back * .2, n(.27, 4) * .03 + n(27, 5) * q * cam.back * .2];
    const x = lerp(1.15, 2.2, clamp((cam.back - 5) / 14)) * (S.aspect < 1 ? .55 : 1) + px * .5 + sway[0], half = cam.fov * Math.PI / 360, foot = Math.atan2(cam.y, cam.back);
    S.cam = [x, cam.y + sway[1] - py * .10, cam.back]; S.fov = cam.fov;
    const pitch = half * (1 - cam.low * 2) - foot + cam.tilt, hx = Math.atan(Math.tan(half) * S.aspect), yaw = Math.atan2(-x, cam.back) + Math.atan(Math.tan(hx) * (S.aspect < 1 ? .16 : cam.side)) ;
    S.look = V.add(S.cam, [Math.sin(yaw + px * .015) * Math.cos(pitch), Math.sin(pitch + py * .012), -Math.cos(yaw + px * .015) * Math.cos(pitch)]);

    // the place on the water you are holding back
    const hold = S.mode === 'hold' ? smooth(.4, 2, S.held) : 0, reach = S.D + S.cam[2], ty = Math.tan(half), f = V.norm(V.sub(S.look, S.cam)), r = V.norm(V.cross(f, [0, 1, 0])), u = V.cross(r, f), d = V.add(f, V.add(V.mul(r, px * ty * S.aspect), V.mul(u, py * ty))), k = reach / Math.max(.2, -d[2]);
    const at = [S.cam[0] + d[0] * k, clamp(S.cam[1] + d[1] * k, S.H * .2, S.H * .9)], R = clamp(S.H * .16, .25, 9) * lerp(1, .5, smooth(34, 39.5, S.held));
    S.hand = [damp(S.hand[0], at[0], 2.5, dt), damp(S.hand[1], at[1], 2.5, dt), R, hold * R * .30]; S.coveX = damp(S.coveX, clamp(S.hand[0] * .4, -14, 14) * hold, 1, dt);
    if (S.under) { // from the side, so we can see how he is taking it
      const z = -.95 + .10 * Math.sin(S.t * .3), w = S.aspect < 1 ? 1.5 : 1, a = S.since * .035;
      S.cam = [4.1 * w, 1.30 + .07 * Math.sin(S.t * .6), (1.9 + a) * w]; S.look = [-.2, 1.66, z + a * .3]; S.fov = S.aspect < 1 ? 56 : 42;
    }
    S.near = S.mode === 'hold' ? smooth(33, 38.5, S.held) : S.mode === 'fall' ? smooth(33, 38.5, S.peakHeld) : 0;
    S.gain = lerp(lerp(.86, .70, S.dusk), .95, clamp(S.H / 6)); S.murk = lerp(1, .46, smooth(8, 50, S.H)); S.inner = S.under ? 1.6 : lerp(lerp(1, .74, smooth(8, 45, S.H)), 1.30, S.near);
  }
  return { update, press, release, on: f => listeners.push(f) };
}
