// What happens, in order: a field at night, five attempts, one kindness, everybody, one feather.
import { sin, cos, abs, min, max, exp, clamp, mix, smooth, mix3, add, sub, scale, norm, cross, ease, turn, X, Y, Z, STILL, qmul, qmix, bone, apply, perspective, viewFrom, mul4 } from './util.js';
import * as F from './forms.js';
import { lumpAt } from './render.js';
const { P, PIGMENT } = F;

const HEAVEN = [0, 23, -62], SHOWN = bone(STILL, HEAVEN), EYE = 1.62;
// the lie of the hill; the shaders have the same sum
const land = (x, z) => { const d = max(0, -z); return -.0021 * d * d / (1 + d * .03) - .0012 * x * x / (1 + abs(x) * .03) + .10 * sin(x * .31 + 1) * sin(z * .27) + .03 * sin(x * 1.1 + z * .9); };
const CLOUD = 0, GILT = 1, PEARL = 2, FLAME = 3, STAR = 4;
// Six bands of heaven, over and over, for each form: [pigment, pattern]. shape: stretch across, stretch up, lobes, depth of the lobes.
const HEAVENS = {
  first: { bands: [[P.vermilion, CLOUD], [P.ultramarine, STAR], [P.yellow, GILT], [P.azurite, CLOUD], [P.lake, PEARL], [P.minium, FLAME]], shape: [1, 1, 18, .62], light: [1.0, .74, .46], amb: [.30, .28, .34] },
  eye: { bands: [[P.lake, CLOUD], [P.black, PEARL], [P.vermilion, FLAME], [P.lake, GILT], [P.folium, CLOUD], [P.black, STAR]], shape: [1.55, .92, 14, .8], light: [1.0, .50, .34], amb: [.34, .27, .30] },
  sheep: { bands: [[P.sky, CLOUD], [P.malachite, PEARL], [P.pink, CLOUD], [P.yellow, GILT], [P.azurite, CLOUD], [P.verdigris, FLAME]], shape: [1.12, .95, 10, .95], light: [1, .86, .62], amb: [.40, .40, .42] },
  flower: { bands: [[P.folium, CLOUD], [P.yellow, FLAME], [P.pink, CLOUD], [P.verdigris, PEARL], [P.lake, GILT], [P.azurite, CLOUD]], shape: [1, 1, 24, .75], light: [1, .72, .78], amb: [.38, .33, .40] },
  all: { bands: [[P.ultramarine, STAR], [P.vermilion, CLOUD], [P.folium, PEARL], [P.minium, FLAME], [P.azurite, CLOUD], [P.lake, GILT]], shape: [1, 1, 20, .7], light: [1.15, .92, .62], amb: [.40, .37, .38] },
};
// The attempts. open: how wide heaven stands. fits: shrinks it on a screen narrower than one over this. says: [seconds after you look, text]. behind: what it says while your eyes are shut.
const TRIES = [
  { form: 'asItIs', heaven: 'first', open: .80, says: [], behind: 'Too much?' },
  { form: 'oneEye', heaven: 'eye', open: .62, says: [[.9, 'There were too many eyes.'], [4.2, 'Now there is one.'], [8.4, 'The rest are in here.']], behind: 'No. We see that now.' },
  { form: 'theSheep', heaven: 'sheep', open: .74, fits: 1.4, says: [[1, 'You seemed relaxed around these.'], [6.5, 'Baa.']], behind: 'It was the wheels, wasn’t it.' },
  { form: 'flower', heaven: 'flower', open: .92, fits: 2, says: [[1, 'Everyone likes flowers.'], [7.5, 'They are only looking.']], behind: 'Smaller, perhaps.' },
];
const WHO = ['first', 'eye', 'sheep', 'flower', 'small'];
const NOT_YET = ['Not yet.', 'We are not ready.', 'No peeping.'];
const GLORY = .74; // the size of the angel among all the others
const SHUT = 2.3; // seconds that a change takes, with your eyes closed

export function story({ say, sound }) {
  const forms = Object.fromEntries(['asItIs', 'oneEye', 'theSheep', 'flower', 'small'].map(k => [k, F[k]()]));
  // the field sheep: x, z, which way, size
  const flockParts = new F.Parts(6 * 720 + 1, 6 * 2 + 1, 3), STAND = [[2.5, -6.8, 2.65, .98], [-2.7, -7.2, .35, 1.0], [-5.4, -11.5, -.5, 1.02], [4.9, -10.4, 1.0, .96], [.4, -14.5, 2.2, 1], [9.4, -17, -2.6, 1]];
  STAND.forEach((s, i) => F.sheep(flockParts, i * 7, { curls: 520, c: [[P.fleece, P.white], [P.fleece, P.fleece]] })); flockParts.eye([.03, .745, -.335], [.06, .3, -1], [0, 1, 0], { size: .095, bones: [43], lid: P.gold, open: -1, hue: .6 }); flockParts.feather([0, 0, 0], Y, Z, { len: .5, width: .17, bones: [42], bend: .5, c: [P.vermilion, P.yellow], front: 9 }); flockParts.finish();
  const flock = { parts: flockParts, bones: [], lumps: STAND.flatMap((s, i) => F.sheepLumps(i * 7, 1, i === 2 ? P.fleece : P.black)) }, mood = STAND.map((s, i) => ({ graze: 1, yaw: 0, chew: i, next: i * .7 }));

  // what goes on. act: which scene, at: seconds into it, n: which form, lid: how shut your eyes are
  const S = { act: 'night', at: 0, n: 0, lid: 0, morph: 0, held: false, heaven: structuredClone(HEAVENS.first), open: 0, flow: 0, spin: 0, day: 0, root: bone(STILL, add(HEAVEN, [0, 0, -500]), 1), shy: 0, spread: 0, host: 0, wake: 0, blink: 99, poke: 0, pointer: [0, .15], look: [0, 0], aim: [0, 0], gust: 0, bloom: 1, lidOne: 1, dilate: 0, pitch: 0, glow: .5, dark: 0, curtain: 0, smile: 0, passive: 0, flockWake: 0, feather: null, close: 0, ripple: [0, 0, 99], still: false, toward: [0, .3, -.95], peeps: 0, t: 0 };
  let from = forms.asItIs, to = forms.asItIs, lines = [], attempt = TRIES[0];
  const act = (name) => { S.act = name; S.at = 0; }, speak = (text, kind) => { say(text, kind); if (text && (!kind || kind === 'voice' || text === 'Be not afraid.')) sound.event('say', { text, kind, who: WHO[closed() ? S.n - 1 : S.n], closed: closed() }); };
  const later = list => { lines = list.map(l => [...l]); };

  // hold and let go, whatever is doing it: pointer, key, or nobody
  const hold = () => { S.held = S.fresh = true; S.passive = 0; if (S.act === 'glory') { S.ripple = [...S.pointer, 0]; sound.event('ring', S.pointer); } };
  const release = () => { S.held = S.fresh = false; };

  const next = () => { // the parts set off for the next form
    S.n++; from = to; to = S.n < TRIES.length ? forms[TRIES[S.n].form] : forms.small; attempt = TRIES[S.n]; S.morph = .0001;
  };
  const closed = () => S.act === 'hiding' || S.act === 'ready';

  function advance(dt) {
    S.at += dt; S.passive += dt;
    while (lines.length && S.at > lines[0][0]) { const [, text, kind] = lines.shift(); speak(text, kind); }
    const t = S.at;
    if (S.act === 'night') { if (t > 2.6) { act('coming'); sound.event('arrive'); } }
    else if (S.act === 'coming') { if (t > 5.2) { act('first'); later([[0, 'be', 'big'], [.95, 'be not', 'big'], [1.75, 'be not a', 'big'], [2.15, 'be not afraid', 'big'], [6.6, null, 'big'], [7.4, 'hide', 'hint']]); sound.event('loud'); } }
    else if (S.act === 'first' || S.act === 'seen') {
      if (S.fresh && t > (S.act === 'first' ? 3 : 1.2)) shutEyes();
      else if (S.passive > 17 && t > 17) { speak(null); shutEyes(true); }
    } else if (S.act === 'hiding') {
      S.morph = min(.70, S.morph + dt * .70 / SHUT * smooth(.25, .6, t));
      if (S.morph >= .70) { act('ready'); sound.event('ready'); if (!S.auto) later([[.9, 'open', 'hint']]); }
      else if (!S.held && !S.auto && t > .35) { act('caught'); lines = []; speak(NOT_YET[S.peeps++ % 3]); sound.event('caught'); }
    } else if (S.act === 'caught') {
      if (S.held && t > .5) { speak(null); act('hiding'); S.at = .3; }
      else if (t > 4.5 && !S.held) { S.auto = true; speak(null); act('hiding'); S.at = .3; }
    } else if (S.act === 'ready') {
      if (S.auto ? t > .5 : !S.held) open(); // for as long as you like
    } else if (S.act === 'small') {
      if (S.fresh && t > 9 || t > 30) { act('telling'); speak(null); lines = [[.15, 'Be', 'you'], [.75, 'Be not', 'you'], [1.35, 'Be not afraid.', 'you']]; }
    } else if (S.act === 'telling') {
      if (t > 3.4) { act('told'); later([[1.4, null], [3.0, 'Nobody ever says it back.'], [7.6, 'Everyone! Come and see!'], [10.2, null]]); sound.event('told'); }
    } else if (S.act === 'told') { if (t > 9.2) { act('glory'); from = forms.small; to = forms.asItIs; S.morph = .0001; lines = []; later([[1.4, null]]); sound.event('glory'); } }
    else if (S.act === 'glory') { if (t > 46) { act('going'); sound.event('leave'); } }
    else if (S.act === 'going') { if (t > 8) { act('feather'); S.feather = { t: 0 }; sound.event('night'); } }
    else if (S.act === 'feather') { if (S.feather.t < 11.6 && S.feather.t + dt >= 11.6) sound.event('eaten'); S.feather.t += dt; if (t > 27) speakOnce('again', 'hint'); if (t > 27 && S.fresh) restart(); }
  }
  let once = ''; const speakOnce = (a, b) => { if (once !== a) { once = a; speak(a, b); } };
  const shutEyes = auto => { S.auto = !!auto; S.fresh = false; act('hiding'); lines = []; speak(null); say(null, 'big'); later([[.75, attempt.behind]]); next(); S.wake = 0; sound.event('shut'); };
  const open = () => {
    speak(null); S.auto = false; S.passive = 0; S.blink = -.7; sound.event('open', S.n); // you blinked, so they all blink back
    if (S.n < TRIES.length) { act('seen'); later([...attempt.says, [attempt.says.at(-1)[0] + 5, 'hide', 'hint']]); }
    else { act('small'); later([[2.2, 'Is this small enough?'], [6.0, 'Oh. You are very big from here.'], [9.6, 'tell', 'hint']]); }
  };
  const restart = () => { once = ''; say(null, 'big'); Object.assign(S, { act: 'night', at: 0, n: 0, morph: 0, open: 0, day: 0, host: 0, shy: 0, spread: 0, feather: null, flockWake: 0, wake: 0, pitch: 0, root: bone(STILL, add(HEAVEN, [0, 0, -500]), 1) }); from = to = forms.asItIs; attempt = TRIES[0]; speak(null); };

  // jump to a place in the story, for looking at it
  const jump = name => { const i = TRIES.findIndex(t => t.form === name); S.day = 1; S.root = bone(STILL, HEAVEN); if (i >= 0) { S.n = i; from = to = forms[name]; attempt = TRIES[i]; S.open = attempt.open; S.heaven = structuredClone(HEAVENS[attempt.heaven]); act(i ? 'seen' : 'first'); later(attempt.says); S.spread = 1; } else if (name === 'small') { S.n = 4; from = to = forms.small; S.root = bone(STILL, [-.16, 1.6, -2.5], .25); S.open = 0; S.day = 0; act('small'); later([[2.2, 'Is this small enough?'], [6.0, 'Oh. You are very big from here.'], [9.6, 'tell', 'hint']]); } else if (name === 'told') { jump('small'); act('told'); S.at = 8; } else if (name === 'feather') { S.day = 0; act('going'); S.at = 6; } };

  function frame(t, dt, aspect) {
    S.t = t; S.blink += dt; S.ripple[2] += dt; const slow = S.still ? t * .4 : t; advance(dt); const A = S.act, big = A !== 'small' && A !== 'telling' && A !== 'told';
    const settled = A === 'seen' || A === 'small' || A === 'glory';
    if (settled && S.morph > 0) { S.morph = min(1, S.morph + dt / (A === 'glory' ? 6.5 : 4.2)); if (S.morph >= 1) { S.morph = 0; from = to; } }
    // what you look at, and how fast it all follows
    for (const k of [0, 1]) { S.look[k] = ease(S.look[k], S.pointer[k], 5, dt); S.aim[k] = ease(S.aim[k], S.pointer[k], 1.6, dt); }
    S.poke = ease(S.poke, S.touching ? 1 : 0, 6, dt); S.lid = ease(S.lid, closed() ? 1.02 : 0, closed() ? 13 : 7, dt); S.lid = clamp(S.lid);
    const showing = A === 'coming' ? smooth(0, 5, S.at) : A === 'night' || A === 'going' || A === 'feather' ? 0 : big ? 1 : 0;
    S.day = A === 'going' ? min(S.day, 1 - smooth(3.5, 7.4, S.at)) : ease(S.day, showing, A === 'coming' ? 3 : 1.6, dt);
    // heaven
    const near = A === 'glory' ? HEAVENS.all : S.n < TRIES.length ? HEAVENS[attempt.heaven] : HEAVENS.first, H = S.heaven, k = 1 - exp(-dt * (closed() ? 4 : 1.2));
    H.bands.forEach((b, i) => { const c = PIGMENT[near.bands[i][0]]; H.mix ||= H.bands.map(b => [...PIGMENT[b[0]]]); H.mix[i] = mix3(H.mix[i], c, k); if (closed() || A === 'glory' && S.open < .1 || A === 'night') b[1] = near.bands[i][1]; });
    H.shape = H.shape.map((x, i) => i === 2 ? (closed() || S.open < .02 ? near.shape[2] : x) : mix(x, near.shape[i], k)); H.light = mix3(H.light, near.light, k); H.amb = mix3(H.amb, near.amb, k);
    const wide = A === 'night' || A === 'feather' ? 0 : A === 'coming' ? attempt.open * smooth(.2, 4.6, S.at) ** 1.5 : !big ? 0 : A === 'glory' ? 2.6 * smooth(1.5, 13, S.at) : A === 'going' ? 2.6 * (1 - smooth(0, 7.6, S.at)) ** 1.6 : attempt?.open ?? 0;
    S.open = A === 'coming' || A === 'glory' || A === 'going' ? wide : ease(S.open, wide, closed() ? 5 : .8, dt); if (S.open < .002) S.open = 0;
    S.flow += dt * (A === 'glory' ? .42 : .16) * (S.still ? .3 : 1); S.spin += dt * (A === 'glory' ? .22 : .10) * (S.still ? .3 : 1); S.glow = ease(S.glow, A === 'glory' ? 1.25 : A === 'coming' ? 1 : .55, 1, dt);
    // where the angel is
    const goal = big ? { p: HEAVEN, s: min(1, aspect * (attempt?.fits || 9)) } : { p: [-.16 + S.look[0] * .10, 1.60 + sin(t * 1.7) * .04 - S.shy * .10, -2.5 - S.shy * .4], s: .25 }, r = S.root;
    if (A === 'coming') { const e = 1 - (1 - smooth(.8, 5.6, S.at)) ** 3; r.p = add(HEAVEN, S.toward, 420 * (1 - e)); r.s = mix(.02, 1, e); }
    else if (A === 'glory') { const e = smooth(0, 6, S.at); S.small0 ||= { p: r.p, s: r.s }; r.p = mix3(S.small0.p, add(HEAVEN, [0, 9, -10]), e); r.s = mix(S.small0.s, GLORY, e * e); }
    else if (A === 'going') { const e = smooth(0, 7, S.at) ** 2; r.p = add(add(HEAVEN, [0, 9, -10]), S.toward, 900 * e); r.s = GLORY * (1 - e * .5); }
    else if (closed()) { const e = 1 - exp(-dt * 5); r.p = mix3(r.p, goal.p, e); r.s = mix(r.s, goal.s, e); }
    else if (!big) { r.p = mix3(r.p, goal.p, 1 - exp(-dt * 3)); r.s = goal.s; S.small0 = null; } else { r.p = goal.p; r.s = goal.s; }
    r.q = qmix(r.q, turn(X, A === 'glory' ? .38 : big ? .27 : 0), 1 - exp(-dt * (closed() ? 8 : 1.5)));
    S.spread = ease(S.spread, A === 'coming' ? smooth(2.6, 5, S.at) : 1, A === 'coming' ? 6 : 2, dt);
    const fright = A === 'small' ? (S.at > 5.6 ? 1 : 0) : A === 'telling' ? 1 - smooth(1.8, 3.2, S.at) : 0; S.shy = ease(S.shy, fright, 7, dt);
    if (A === 'seen' && S.wake === 0 && S.at > (S.n === 1 ? 7.6 : 6.2)) sound.event('wake');
    S.wake = A === 'seen' ? smooth(S.n === 1 ? 7.6 : 6.2, S.n === 1 ? 11 : 9.5, S.at) : A === 'glory' ? 1 : S.wake < .001 ? 0 : S.wake * exp(-dt * 6);
    S.dilate = ease(S.dilate, A === 'seen' && S.n === 1 && S.at > 6.4 ? 1 : 0, 1.4, dt); S.bloom = ease(S.bloom, A === 'seen' && S.n === 3 ? smooth(.2, 4, S.at) : S.n === 3 ? 1 : 0, closed() ? 9 : 2, dt);
    // a slow blink of the great eye
    const w = (t % 9.7); S.lidOne = 1 - smooth(8.6, 8.85, w) * (1 - smooth(8.95, 9.4, w)); S.gust = ease(S.gust, A === 'coming' ? 1 : A === 'glory' ? .5 : A === 'going' ? .8 : .1, 2, dt); S.smile = ease(S.smile, A === 'told' ? .3 : 0, 2, dt);
    S.host = A === 'glory' ? smooth(4.5, 26, S.at) : A === 'going' ? max(0, S.host - dt * .16) : 0; S.dark = min(1, S.dark + dt * .8);
    S.pitch = ease(S.pitch, A === 'glory' ? .115 : big ? 0 : -.21, A === 'glory' ? .35 : closed() ? 6 : .7, dt);

    /* camera */
    const narrow = aspect < .8, crowd = clamp(aspect * .75, .38, 1); // a phone sees less of the hill, so the flock stands closer together
    S.close = A === 'feather' ? smooth(.5, 10, S.at) : ease(S.close, 0, 1.2, dt);
    const fov = max(1.0, 2 * Math.atan(.335 / aspect)), calm = S.still ? 0 : 1, yaw = S.aim[0] * .10 + sin(t * .11) * .015 * calm + S.close * (narrow ? .62 : .50), pitch = (.262 + (fov - 1) * .28 + S.pitch) * (1 - S.close) - .02 * S.close + S.aim[1] * .05 + sin(t * .13) * .01 * calm;
    const b = norm([-sin(yaw) * cos(pitch), -sin(pitch), cos(yaw) * cos(pitch)]), right = norm(cross(Y, b)), up = cross(b, right), shake = (A === 'coming' ? smooth(2, 4.6, S.at) * .02 : A === 'first' ? .02 * exp(-S.at * .5) : 0) * calm;
    const eye = add([S.aim[0] * .35 + sin(t * 23) * shake, EYE + sin(t * .4) * .015 * calm + cos(t * 27) * shake, 0], [STAND[0][0] * crowd - 1.45, -.6, narrow ? -4.3 : -4.75], S.close), view = mul4(perspective(fov, aspect, .15, 1400), viewFrom(right, up, b, eye)), tan = Math.tan(fov / 2);
    const toward = S.toward = norm(sub(add(HEAVEN, [0, A === 'glory' || A === 'going' ? 9 : 0, 0]), eye)), cx = norm(cross(toward, Y)), cy = cross(cx, toward);
    const project = p => { const x = [0, 1, 3].map(r => view[r] * p[0] + view[4 + r] * p[1] + view[8 + r] * p[2] + view[12 + r]); return [x[0] / x[2], x[1] / x[2]]; };

    /* light */
    const small = !big, tw = 1 + .05 * sin(t * 7.3) * sin(t * 3.1), bright = S.day * (A === 'glory' ? 1.5 : 1.15) * tw; let L = scale(H.light, bright * 1.9), lp = add(r.p, scale([0, 0, 1], r.s * 4)), reach = 62, amb = mix3([.075, .090, .165], H.amb, S.day * .86);
    if (small) { lp = add(r.p, [0, .03, .12]); reach = 2.4; L = scale([1, .80, .52], 1.7 * (1 - .45 * S.shy) * tw); }
    if (A === 'night') L = [0, 0, 0];
    if (A === 'feather') { const f = S.feather.t, swallowed = smooth(12.5, 19, f); lp = add(flock.bones[42].p, [0, .16, .12]); if (f > 12.5) lp = mix3(lp, apply(flock.bones[0], [.1, .95, -.45]), swallowed); reach = .9; L = scale([1, .66, .34], 1.7 * smooth(0, 3, f) * (1 - .62 * swallowed) * tw); }
    if (A === 'glory' && S.at < 6) { const e = smooth(0, 5, S.at); reach = mix(2.1, 62, e * e); L = mix3(scale([1, .8, .52], 1.7), L, e); }
    const glint = norm(add(add(b, right, S.look[0] * .9), up, S.look[1] * .7 + .35)), reachOut = add(add(eye, b, -(small ? 1.2 : 11)), add(scale(right, S.look[0] * tan * aspect * (small ? 1.2 : 11)), up, S.look[1] * tan * (small ? 1.2 : 11)));

    /* poses */
    const bonesA = [], bonesB = [], know = { look: S.look, spread: S.spread, shy: S.shy, shake: S.shy * .8, lid: S.lidOne, dilate: S.dilate }; from.pose(bonesA, slow, know); if (S.morph > 0) to.pose(bonesB, slow, know);
    const e = S.morph > 0 ? smooth(.1, .8, S.morph) : 0, solid = (form, bones, g) => g < .01 ? [] : form.lumps.map(l => { const o = lumpAt(bones, { ...l, colour: l.colour }, r); o.uP[3] *= g; return o; }), rings = (form, bones, g) => g < .01 ? [] : form.wheels.map((w, i) => { const at = lumpAt(bones, { bone: w.bone, at: w.at, size: 1 }, r); at.uP[3] *= g; return { uQ: at.uQ, uP: at.uP, uSize: [w.r, w.wide, w.tall || w.wide], uScript: w.script ? 1 : 0 }; });

    /* the flock */
    const stand = STAND.map(([x, ...rest]) => [x * crowd, ...rest]), x0 = stand[0][0];
    stand.forEach(([x, z, yaw, size], i) => {
      const m = mood[i], lit = S.day > .25 || !big; if (t > m.next) { m.next = t + 2.5 + (i * 37 % 17) / 5 + (sin(t * 91) + 1) * 2; m.up = sin(t * 57 + i) > (lit ? -.75 : .35); m.side = sin(t * 77 + i * 3) * .5; }
      const last = A === 'feather' && i === 0, eat = last ? S.feather.t : 0; let graze = m.up ? 0 : 1, nod = 0, turnTo = m.up ? m.side : 0, chew = m.up ? 0 : sin(t * 6 + i);
      if (lit && m.up) { const want = Math.atan2(HEAVEN[2] - z, x - (big ? 0 : r.p[0])); let d = -yaw + Math.atan2(-((big ? HEAVEN[2] : r.p[2]) - z), (big ? HEAVEN[0] : r.p[0]) - x); d = Math.atan2(sin(d), cos(d)); turnTo = clamp(d, -1.25, 1.25); nod = big ? .35 : .05; }
      if (A === 'glory') { graze = 0; nod = .5; }
      if (last) { graze = eat > 9.4 && eat < 11.5 ? 1 : 0; turnTo = eat > 9 && eat < 13 ? 0 : -.75; chew = eat > 12 && eat < 23 ? sin(t * 7) : 0; nod = eat < 9 ? .3 - eat * .05 : 0; }
      m.graze = ease(m.graze, graze, 2.2, dt); m.yaw = ease(m.yaw, turnTo, 2.4, dt); m.nod = ease(m.nod || 0, nod, 2, dt); m.chewing = ease(m.chewing || 0, chew, 14, dt);
      F.sheepBones(flock.bones, i * 7, bone(turn(Y, yaw), [x, land(x, z) - .01, z], size), 1, { graze: m.graze, yaw: m.yaw, nod: m.nod, chew: m.chewing, bob: sin(t * 1.1 + i * 2) });
    });
    { // the last feather: rocks down out of the sky, lies in the grass, and is eaten
      const f = S.feather, b = flock.bones; if (!f) b[42] = bone(STILL, [0, 0, 0], 0); else {
        const a = clamp(f.t / 9), rock = sin(f.t * 1.9) * (1 - a * .8), lie = [x0 - .52, land(x0 - .52, -7.05) + .07, -7.02], air = add(lie, [rock * .55 - .5 * (1 - a), 5.2 * (1 - a) ** 1.25 + abs(rock) * .12, .8 * (1 - a)]), q = qmul(turn(Z, 1.45 + rock * .7), turn(X, .5 + rock * .3));
        const mouth = apply(b[2], [.60, .635, 0]), held = qmul(b[2].q, qmul(turn(Y, 1.3), turn(X, 1.4))), e = smooth(11.2, 11.5, f.t); b[42] = bone(qmix(q, held, e), add(scale(air, 1 - e), mouth, e), 1 - smooth(13.2, 19, f.t)); }
    }
    S.flockWake = A === 'feather' ? smooth(21.6, 22.6, S.at) : 0; flock.bones[43] = { ...flock.bones[0], s: flock.bones[0].s * (A === 'feather' ? smooth(20.6, 21.5, S.at) : 0) };

    /* everything the renderer needs */
    const sun = project(r.p).map(x => x * .5 + .5), warm = small ? [.16, .10, .07] : scale(H.light, .30 + S.day * .9);
    const out = {
      common: { uVP: view, uCam: eye, uLight: lp, uLightCol: scale(L, small || A === 'feather' ? 1 : .62), uAmb: scale(amb, 1 - .25 * S.day), uReach: reach, uGlint: glint, uT: t, uLook: reachOut, uPoke: [S.look[0], S.look[1], S.poke], uAspect: aspect, uGust: S.gust, uBloom: S.bloom, uDilate: S.dilate, uWide: 2.2 * min(1.3, max(.62, aspect * .62)), uRight: right, uUp: up, uFlock: stand.flatMap(([x, z, , s], i) => [x, z, s, 1]).concat([0, 0, 1, 0, 0, 0, 1, 0]), uFlockWake: S.flockWake },
      // the light as the angel itself gets it
      close: { uLightCol: L, uAmb: amb, uReach: small ? reach : A === 'glory' && S.at < 6 ? reach * .6 : 30 },
      sky: { uRx: scale(right, tan * aspect), uRy: scale(up, tan), uRz: scale(b, -1), uCx: cx, uCy: cy, uCz: toward, uFlow: S.flow, uSpin: S.spin, uOpen: S.open, uDay: .25 + .95 * S.day, uGlow: S.glow, uShape: H.shape, uSet: H.mix.flat(), uKind: H.bands.map(b => b[1]), uGround: scale(H.light, S.day * .7) },
      angel: { visible: A !== 'night' && A !== 'feather' && !(A === 'going' && S.at > 7.2), from, to, morph: S.morph, stir: A === 'glory' ? .55 : 1, root: r, bonesA, bonesB, lumps: [...solid(from, bonesA, 1 - e), ...(S.morph > 0 ? solid(to, bonesB, e) : [])], wheels: [...rings(from, bonesA, 1 - e), ...(S.morph > 0 ? rings(to, bonesB, e) : [])] },
      eyes: { uWake: S.wake, uBlink: S.blink, uPupil: A === 'caught' ? .34 : A === 'told' || A === 'glory' ? .70 : .50 + .06 * sin(t * .8), uSmile: S.smile },
      host: { uHost: S.host, uRipple: S.ripple, uMotes: S.motes || 4000, count: (S.motes || 4000) + 14 * 120 }, flock, grass: S.grass || 16000, flowers: S.flowers || 620,
      post: { uSun: sun, uGaze: S.look, uWarm: warm, uLid: S.lid, uDeep: smooth(.3, 2.8, closed() ? S.at + (A === 'ready' ? SHUT : 0) : 0), uRayGain: S.day * .15 * (A === 'glory' ? 1.5 : 1), uBloomGain: .15, uKnee: .55, uGrain: .022, uDark: smooth(0, 1, S.dark), uSay: [S.big, S.small, 0, 0], uGoldX: S.look[0] },
    };
    // Behind the curtain: everything is drawn once before the lights go up, one new thing in each frame, because drivers do their thinking the first time.
    if (S.curtain < 9) { const n = S.curtain++; S.dark = 0; out.post.uDark = 0; if (n > 0) { out.angel.visible = true; out.angel.root = SHOWN; } if (n > 1) Object.assign(out.angel, { to: forms.oneEye, bonesB: bonesA, morph: .5 }); if (n > 2) out.sky.uOpen = .8; if (n > 3) out.host.uHost = .5; if (n > 4) out.post.uLid = n > 5 ? 1 : .5; if (n > 6) out.post.uLid = 0; }
    return out;
  }
  return {
    S, forms, flock, frame, hold, release, jump,
    // the music that belongs here, for when sound is let in late
    get music() { return { night: 'night', coming: 'coming', caught: 'hush', telling: 'small', told: 'told', glory: 'glory', going: 'going', feather: 'night' }[S.act] || WHO[closed() ? S.n - 1 : S.n]; },
  };
}
