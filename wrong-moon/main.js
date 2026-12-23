// The story, and the loop that keeps everything moving.
// To start further in, add one of these to the address: #crowd #owl #song #dance #set #dark #leave #end
import { context } from './gl.js';
import { bake } from './wings.js';
import { mothRenderer } from './moth.js';
import { createStage } from './stage.js';
import { Flock, Actor, crowd, owl, portrait, rose, exodus, smooth } from './flock.js';
import { Sound, orchestras } from './sound.js';

const $ = s => document.querySelector(s), canvas = $('#c'), sayBox = $('#say'), answers = $('#answers'), soundButton = $('#sound');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.min(innerWidth, innerHeight) < 600 || (navigator.hardwareConcurrency || 8) < 4;
const N = small ? 5600 : 9000, CAM = 2.4;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const gl = context(canvas);
if (!gl) { document.body.classList.add('nogl'); throw new Error('no WebGL 2'); }
// The near side of the real one, from NASA's CGI Moon Kit (Lunar Reconnaissance Orbiter), which is in the public domain.
const image = new Image(), loaded = new Promise(r => image.onload = r); image.src = 'moon.jpg';
await Promise.allSettled([loaded, document.fonts.load('italic 30px Rosarivo'), document.fonts.load('30px Rosarivo')]);

const stage = createStage(gl, image), tex = bake(gl, stage.draw, small ? 256 : 512), moths = mothRenderer(gl, tex);
const many = moths.batch(N, false), few = moths.batch(16, true);
const flock = new Flock(N, tex.sizes), sound = new Sound(() => time);

// The Moon as the moths remember it, for the portrait.
{
  const S = portrait.size = 180, c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d'); g.drawImage(image, 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S).data; portrait.map = Float32Array.from({ length: S * S }, (_, i) => (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765);
}

// ---------------------------------------------------------------- state

// Everything that changes slowly: `goal` is where it is heading, `rate` how fast.
const S = { lamp: 1, set: 0, night: 0, moonLight: 0, you: 0, youUp: -.02, gx: 0, gy: .1, exposure: 1, halo: .11, moonR: .165, moonY: .2, carry: 0, front: 1, rustle: 0 };
const goal = { ...S }, rate = { lamp: 1.6, set: 3, night: .55, moonLight: .8, you: 1.5, youUp: .8, gx: 3, gy: 3, exposure: 1.1, halo: 1, moonR: .09, moonY: .09, carry: 1.2, front: 1.5, rustle: 1.5 };
let time = 0, aspect = 1, W = 0, Hh = 0, quality = 1, actors = [], music = null, onMusic = null, count = 0, countTo = 0, growth = 0, held = false, pointerSeen = false, look = [0, 0], run = 0;

function resize() {
  const w = innerWidth, h = innerHeight; aspect = w / h;
  const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt((small ? 1.5e6 : 3.2e6) / (w * h))) * quality;
  W = Math.max(2, Math.round(w * scale)); Hh = Math.max(2, Math.round(h * scale));
  canvas.width = W; canvas.height = Hh; stage.resize(W, Hh);
  if (Math.abs(flock.aspect - aspect) > .001) flock.resize(aspect);
  if (saying) place();
}

// ---------------------------------------------------------------- waiting

// The story is one long async function. Its waits run on the clock of the picture, so it pauses when the tab is hidden.
let waits = [];
const until = (test, limit = Infinity) => { const id = run; return new Promise((ok, no) => waits.push({ id, ok, no, test, end: time + limit })); };
const wait = s => until(() => false, s);
function tickWaits() {
  const now = waits; waits = [];
  for (const w of now) { if (w.id !== run) w.no(STOP); else if (w.test() || time >= w.end) w.ok(); else waits.push(w); }
}
const STOP = Symbol('stop');

// ---------------------------------------------------------------- words

let saying = null;
const toPx = (x, y) => [(x / aspect * .5 + .5) * innerWidth, (.5 - y * .5) * innerHeight], toWorld = (px, py) => [(px / innerWidth * 2 - 1) * aspect, 1 - py / innerHeight * 2];
// Shows a line. `under` is a moth to put it under, or a [x, y] for its top edge. Moths make room for it.
function say(text, who = '', { under = [0, -.66], buttons = [], title = false, clear = true } = {}) {
  sayBox.querySelector('p').textContent = text; sayBox.querySelector('cite').textContent = who; answers.replaceChildren();
  let choice; const chosen = new Promise(r => choice = r);
  for (const b of buttons) answers.append(Object.assign(document.createElement('button'), { type: 'button', textContent: b, onclick: e => { e.stopPropagation(); choice(b); } }));
  sayBox.classList.toggle('title', title); sayBox.classList.toggle('all', !title && !(under instanceof Actor) && !buttons.length && !who); saying = { under, clear }; place(); sayBox.classList.add('on');
  return chosen;
}
function place() {
  const { under, clear } = saying, a = under instanceof Actor ? under : null, reach = a ? a.scale * .95 : 0;
  const r = sayBox.getBoundingClientRect(), w = r.width, h = r.height;
  let [x, y] = a ? toPx(a.goalX ?? a.x, (a.goalY ?? a.y) - a.scale * .8) : toPx(...under);
  x = clamp(x, w / 2 + 14, innerWidth - w / 2 - 14); y = clamp(y, 14, innerHeight - h - Math.max(18, innerHeight * .035));
  sayBox.style.transform = `translate(${Math.round(x - w / 2)}px,${Math.round(y)}px)`;
  const [x0, y0] = toWorld(x - w / 2 - 26, y - 20), [x1, y1] = toWorld(x + w / 2 + 26, y + h + 20);
  let L = x0, R = x1, T = y0, B = y1; if (a) { L = Math.min(L, (a.goalX ?? a.x) - reach); R = Math.max(R, (a.goalX ?? a.x) + reach); T = (a.goalY ?? a.y) + a.scale * .75; }
  if (clear) Object.assign(flock.clear, { want: 1, x: (L + R) / 2, y: (T + B) / 2, w: (R - L) / 2, h: (T - B) / 2 });
}
function hush() { sayBox.classList.remove('on'); answers.replaceChildren(); if (saying && saying.clear) flock.clear.want = 0; saying = null; }
const reading = text => 1.3 + text.length * .052;
async function line(text, who, o = {}) { say(text, who, o); await wait(o.time || reading(text)); hush(); await wait(o.gap ?? .5); }

// ---------------------------------------------------------------- moths with lines

const cast = { uncertain: [0, .5], old: [6, .46], hawk: [3, .44], merveille: [5, .38], setaceous: [20, .4], ghost: [14, .42], tiger: [2, .44], skull: [17, .5] };
function enter(name, x, y, { dur = 2.1, head = 0, open = 1, scale = 1 } = {}) {
  const [sp, sc] = cast[name], a = new Actor(sp, sc * scale * Math.min(1, .55 + aspect * .35)); actors.push(a);
  const s = Math.random() < .5 ? -1 : 1; Object.assign(a, { goalX: x, goalY: y, openTo: open });
  a.fly(x, y, dur, { head, from: [s * (aspect + .25), .3 + Math.random() * .6, .8] });
  setTimeout(() => sound.tap(.34, x / aspect * .7, .8), dur * 1000);
  return a;
}
function leave(a, dur = 1.8) { a.leaving = true; a.fly((Math.random() < .5 ? -1 : 1) * (aspect + 1.2), .9, dur, { z: 1.2 }); }
// Someone lands, says something, and goes to find a place at the side.
async function speak(name, who, text, x, y, o) {
  const a = enter(name, x, y, o); say(text, who, { under: a }); sayBox.classList.remove('on');   // the others make room before it lands
  await wait((o && o.dur || 2.1) + .25); sayBox.classList.add('on'); await wait(reading(text)); hush(); await wait(.25);
  leave(a, 1.9); return a;
}

// ---------------------------------------------------------------- the story

async function story(from) {
  const order = ['', 'crowd', 'owl', 'song', 'dance', 'set', 'dark', 'leave', 'end'], at = Math.max(0, order.indexOf(from)), here = k => at <= order.indexOf(k);
  const X = v => aspect < 1 ? 0 : v * Math.min(1, aspect / 1.6);
  const aside = () => aspect > 1.2 ? -.74 * Math.sign(goal.you) : 0;     // beside your reflection rather than on it

  if (here('')) {
    let u = back; back = null;
    if (u) { u.step(0, .2, 0); Object.assign(u, { goalX: 0, goalY: .2 }); await wait(2.2); } else { await wait(.1); u = enter('uncertain', 0, .2, { dur: 2.7 }); await wait(3); }
    u.step(.02, .23, .1); await wait(1.1);
    const yes = await Promise.race([say('Excuse me. Are you the Moon?', 'the Uncertain', { under: u, buttons: ['Yes', 'No'] }), new Promise((_, no) => stops.push(no))]);
    sound.start(); soundButton.classList.add('on'); hush(); u.openTo = .55; await wait(.5); u.openTo = 1;
    await line(yes === 'Yes' ? 'I thought so. I wasn’t sure.' : 'That is just what the Moon would say.', '', { under: u, time: 2.8 });
    await line('Wait there.', '', { under: u, time: 1.3, gap: .1 }); leave(u, 1.7); sound.tap(.16);
    await wait(3.4);
  } else { sound.start(); soundButton.classList.add('on'); }

  if (here('crowd')) {
    flock.formation = crowd; crowd.tidy = .5; crowd.restless = 1;
    count = 0; countTo = 1; growth = .2; goal.rustle = .35;
    await wait(1.6); countTo = 5; await wait(1.4);
    await speak('old', 'the Old Lady', 'You’re much closer than you used to be.', X(-.5), .3); countTo = 60;
    await speak('hawk', 'an Elephant Hawk-moth', 'I’ve wanted to meet you my whole life. Nine days.', X(.62), .34); countTo = 400;
    await speak('merveille', 'a Merveille du Jour', 'Flatter than I expected.', X(-.7), .1); growth = .34; countTo = 1500;
    await speak('ghost', 'a Ghost', 'My grandmother gave her life to you. It turned out to be a porch.', X(.3), .42); countTo = N;
    await speak('tiger', 'a Garden Tiger', 'Is it true you never show anyone the back?', X(-.35), .3);
    await speak('setaceous', 'a Setaceous Hebrew Character', 'He said he wasn’t sure. I said, look at it.', X(.6), .16);
    await speak('skull', 'a Death’s-head Hawk-moth', 'Don’t mind me.', 0, .3);
    growth = 3; goal.exposure = 1.7; goal.halo = .16; await until(() => flock.live >= N, 8); await wait(2.2);
  } else { count = countTo = N; flock.arrive(N, .1); for (let i = 0; i < N; i++) flock.prog[i] = 1; goal.rustle = .3; }

  if (here('owl')) {
    crowd.tidy = .86; goal.exposure = 1.9;
    tapped = false; asking = true; say('Please don’t tap on the glass.', '', { under: [0, .09] }); await until(() => tapped, 11);
    const you = tapped; asking = false; hush();
    if (!you) { look = [0, 0]; sound.tap(.9); flock.tap(.2, .1, .5); await wait(.35); }
    owl.blink = 0; owl.pupil = .45; goal.exposure = 2.5; goal.front = .3; goal.halo = .2; flock.to(owl, () => [Math.random() * .1, .55 + Math.random() * .35]); goal.gy = .1;
    sound.thud(.9); sound.whoosh(.7, 1.1); staring = true; await wait(1.5); owl.pupil = 1.15; await wait(.5); sound.hoot(.6);
    await wait(2.1); await blink(); await wait(1.7); await blink(); await wait(.12); await blink(); await wait(1.3);
    await line(you ? 'We did ask.' : 'Somebody tapped.', '', { under: [0, -.66] }); await blink();
    await line('It’s only us.', '', { under: [0, -.66], time: 2.2, gap: 0 }); await blink(.5, true);
    staring = false; crowd.tidy = .93; crowd.restless = .4; goal.exposure = 1.5; goal.front = 1; flock.to(crowd, () => [Math.random() * .7, .9 + Math.random() * .6]); sound.whoosh(.25, 1.6); await wait(2.2);
  }

  if (here('song')) {
    await line('We know a song about you.', '', { under: [0, .09], time: 2.6, gap: .2 });
    goal.rustle = .06; await wait(.9);
    portrait.pulse = 0; goal.exposure = 3.2; goal.front = .25; goal.halo = .2; flock.to(portrait, () => [Math.random() * 1.2, 1.1 + Math.random() * .8]);
    onMusic = n => { if (n.part === 2) portrait.pulse = Math.min(1, portrait.pulse + .55); };
    music = sound.play('opening', orchestras.hum); const m = music;
    await until(() => m.time() > 9.2, 14); await line('That’s you.', '', { under: [0, -.7], time: 2.6 });
    await until(() => m.time() > 18, 14); await line('We did it from memory.', '', { under: [0, -.7], time: 2.8 });
    await until(() => m.time() > m.end - .3, 40);
  }

  if (here('dance')) {
    rose.flow = 0; rose.speed = .05; rose.swirl = .02; rose.twist = 0; rose.level = 0; rose.colour = 0; flock.clear.want = 0; goal.rustle = .05;
    goal.exposure = 2; goal.front = .3; goal.halo = .24; goal.gy = 0; rose.enter(flock); flock.to(rose, i => [Math.random() * 1.6, 2 + Math.random() * 1.2], i => rose.species(flock, i));
    onMusic = n => {
      const strong = [.55, .3, 1, .5][n.part] * (.55 + .75 * n.loud), high = clamp((n.midi - 32) / 56, 0, 1);
      rose.note({ t: time, v: .75 + .6 * n.loud, w: [.075, .15, .16, .34][n.part], a: strong, all: n.part >= 2, petal: Math.round(high * 3.4), hue: n.part === 2 ? -.7 : n.part === 0 ? .5 * high : 0 });
      beat = Math.max(beat, strong);
    };
    music = sound.play('dance', orchestras.full); const m = music, P = Math.max(40, m.end);
    // the music leads: speed, twist and colour all follow how far into it we are
    await until(() => {
      const u = m.time() / P, peak = Math.exp(-(((u - .74) / .15) ** 2)), k = calm ? .35 : 1;
      rose.speed = k * (.05 + .13 * smooth(.08, .45, u) + .40 * peak) * (1 - .97 * smooth(.9, 1, u));
      rose.swirl = k * (.025 + .10 * peak) * (u < .47 ? 1 : -1) * smooth(0, .06, Math.abs(u - .47)); rose.twist = .9 * smooth(.25, .45, u) * (1 - smooth(.45, .6, u)) - 1.5 * peak;
      rose.level = .16 * smooth(.02, .1, u) + .16 * smooth(.3, .5, u) * (1 - smooth(.85, 1, u)) + .5 * peak; rose.petals = 1.1 * smooth(.12, .3, u) * (1 - .4 * peak);
      rose.colour = .2 + 1.6 * smooth(.05, .4, u) + 3.0 * smooth(.4, .7, u) + 3.2 * smooth(.8, 1, u); rose.spread = .9 + 1.2 * smooth(.2, .45, u) + 1.8 * peak; rose.natural = .3 + .28 * smooth(.2, .6, u);
      goal.exposure = 1.75 + .35 * peak;
      return u >= 1;
    }, 90);
    onMusic = null; rose.level = 0; await wait(1.6);
  }

  if (here('set')) {
    crowd.tidy = .97; crowd.restless = .25; goal.front = 1; goal.exposure = 1.7; goal.halo = .18; goal.rustle = .12; goal.gy = .1; flock.to(crowd, () => [Math.random() * 1.8, 1.8 + Math.random() * 1.2]); await wait(3.4);
    await line('Well. It’s late.', '', { under: [0, .1], time: 2.4 });
    say('This is about when you go down.', 'press and hold', { under: [0, .1] }); setting = true; const hole = Math.min(.58, aspect * .8); Object.assign(flock.clear, { x: 0, y: .04, w: Math.max(hole, flock.clear.w), h: .5 });
    // It sets while you hold. If nobody does, it sets by itself.
    let idle = 0, hinted = false;
    await until(() => {
      const dt = frameTime; idle = held ? 0 : idle + dt; if (held || idle > 9) { goal.set = Math.min(1, goal.set + dt / (held ? 4.2 : 6)); if (!hinted && goal.set > .1) { hinted = true; sayBox.classList.remove('on'); } flock.clear.y = .04 - 1.45 * smooth(0, 1, S.set); crowd.tidy = .97 - .5 * smooth(0, .4, S.set) * (1 - smooth(.7, 1, S.set)); }
      return goal.set >= 1 && S.set > .985;
    });
    setting = false; hush(); flock.clear.want = 0; goal.rustle = 0; document.body.classList.add('dark'); sound.tap(.5, 0, .55);
  } else { goal.set = S.set = 1; document.body.classList.add('dark'); goal.exposure = 1.7; if (from === 'dark') flock.formation = crowd; }
  S.lamp = goal.lamp = 0; S.exposure = goal.exposure = 1.9; goal.halo = .22;

  if (here('dark')) {
    crowd.tidy = .97; crowd.restless = .1; await wait(2.6);
    await line('Oh.', '', { under: [0, .06], time: 1.7, gap: .9 });
    await line('Is it meant to do that?', '', { under: [0, .06], time: 2.6, gap: .3 });
    // they part, and there is something behind the glass
    S.you = goal.you = 0; S.youUp = goal.youUp = .12; goal.night = 1; goal.moonLight = .55; sound.loop('night', .10, { fade: 2.5 }); sound.whoosh(.16, 2.6);
    Object.assign(flock.clear, { x: 0, y: .16, w: Math.min(aspect * .72, .92), h: .66, want: 1 }); await wait(3.6);
    say('There’s somebody in there.', '', { under: [0, -.62], clear: false }); await wait(3); sayBox.classList.remove('on'); await wait(.6);
    say('They’re in the way of something.', '', { under: [0, -.62], clear: false }); await wait(3.2); sayBox.classList.remove('on'); await wait(.5);
    say('Could you move over a bit?', '', { under: [0, -.62], clear: false }); moved = 0; watching = true; await until(() => Math.abs(moved) > .16, 12); watching = false;
    const side = moved < -.02 ? -1 : 1; rate.you = 1.15; goal.you = side * Math.min(.72, aspect * .86); sayBox.classList.remove('on');
  } else { S.night = 1; goal.night = 1; sound.loop('night', .10, { fade: 1 }); S.youUp = goal.youUp = .12; goal.you = Math.min(.72, aspect * .86); if (here('leave')) flock.formation = crowd; crowd.tidy = .97; Object.assign(flock.clear, { x: 0, y: .16, w: Math.min(aspect * .72, .92), h: .66, want: 1 }); }

  if (here('leave')) {
    goal.moonLight = 1; await wait(1.15); goal.exposure = 1.6; sound.thud(.35, 52); await wait(1.3);
    await line('Ah.', '', { under: [0, -.62], clear: false, time: 1.9, gap: .7 });
    music = sound.play('finale', orchestras.night); const m = music; exodus.moon = [0, S.moonY]; exodus.go = 0; crowd.restless = 0; flock.clear.want = 0; flock.formation = exodus; exodus.enter(flock); for (let i = 0; i < flock.live; i++) { flock.prog[i] = 1; flock.delay[i] = 0; }
    goal.carry = 1; goal.youUp = .0; goal.moonR = .205; goal.moonY = .27; flock.far = small ? 7000 : 18000; sound.whoosh(.3, 6); goal.rustle = .25;
    const length = 37; until(() => { exodus.go = Math.min(1.02, m.time() / length); goal.rustle = .3 * (1 - exodus.go); return exodus.go >= 1.02; }).then(() => { flock.live = 0; count = countTo = 0; flock.far = 0; }, () => {});
    // nobody says anything until most of them have gone
    const at = [aside(), -.5], low = { under: [at[0], -.56], clear: false };
    await until(() => m.time() > 23.5, 30);
    say('Wrong moon.', '', { under: at, clear: false, title: true }); await wait(4.4); hush(); await wait(.8);
    await line('Sorry to have bothered you.', '', { ...low, time: 3.2, gap: .7 });
    await line('We took some of the light. Hope that’s all right.', '', { ...low, time: 4.6 });
    await until(() => m.time() > m.end - 19, 60);
  } else { S.youUp = goal.youUp = 0; flock.live = 0; count = countTo = 0; S.moonR = goal.moonR = .205; S.moonY = goal.moonY = .27; S.moonLight = goal.moonLight = 1; S.you = goal.you; goal.exposure = 1.55; }

  // One of them has come back.
  const u = enter('uncertain', 0, .27, { dur: 3.4 }); goal.exposure = 1.7; await wait(4.6); u.step(.015, .3, -.08); await wait(3.2);
  await line('I’m still not sure.', 'the Uncertain', { under: [aside(), -.4], clear: false, time: 4.4, gap: 1.4 });
  await Promise.race([say('', '', { under: [aside(), -.4], clear: false, buttons: ['Switch the light back on'] }), new Promise((_, no) => stops.push(no))]);
  hush(); back = u; again();
}

let back = null, tapped = false, asking = false, setting = false, staring = false, watching = false, moved = 0, beat = 0, stops = [], frameTime = 0;
async function blink(hold = .09, stay) { for (const v of [.35, .75, 1]) { owl.blink = v; await wait(.035); } await wait(hold); if (stay) return; for (const v of [.7, .3, 0]) { owl.blink = v; await wait(.045); } }

// The light comes back on. The Uncertain is still sitting there, in `back`.
function again() {
  run++; stops.forEach(no => no(STOP)); stops = []; if (music) music.stop(); music = onMusic = null; sound.tap(.8, 0, .5); sound.loop('night', 0, { fade: .1 });
  document.body.classList.remove('dark'); Object.assign(S, { night: 0, set: 0, lamp: 0, carry: 0, moonLight: 0, moonR: .165, moonY: .2, exposure: 1 }); Object.assign(goal, { night: 0, set: 0, lamp: 1, carry: 0, moonLight: 0, moonR: .165, moonY: .2, exposure: 1, halo: .11, youUp: -.02, you: 0, rustle: 0, gy: .1 });
  rate.you = 1.5; flock.far = 0; flock.live = 0; count = countTo = 0; begin('');
}
function begin(from) { story(from).catch(e => { if (e !== STOP) throw e; }); }

// ---------------------------------------------------------------- hands

function point(e) {
  const [x, y] = toWorld(e.clientX, e.clientY), p = flock.pointer; if (watching && pointerSeen) moved += x - p.x;
  p.x = x; p.y = y; p.on = 1; pointerSeen = true; look = [clamp(x / aspect * 1.6, -1, 1), clamp(y * 1.4, -1, 1)];
}
addEventListener('pointermove', point);
addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return; point(e); held = true; tapped = true; if (sound.ctx) sound.ctx.resume();
  const { x, y } = flock.pointer; if (watching) moved = (x >= 0 ? 1 : -1) * Math.max(.2, Math.abs(moved));
  if (asking) { sound.tap(.9, x / aspect * .7, .7); asking = false; }
  else if (flock.live && !setting && flock.formation !== exodus) { flock.tap(x, y, flock.formation === crowd ? .55 : .34); sound.tap(.5, x / aspect * .7, .7); if (flock.live > 60) sound.whoosh(.14, .8); } else if (S.lamp > .5) sound.tap(.35, x / aspect * .7, .7);
  for (const a of actors) if (!a.leaving && !a.path && Math.hypot(a.x - x, a.y - y) < a.scale * .7) { const s = Math.random() < .5 ? -1 : 1; a.fly(a.goalX ?? a.x, a.goalY ?? a.y, 1.5, { head: a.headTo + s * .1, loop: 1.6 }); }
});
for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, () => held = false);
document.addEventListener('pointerleave', () => flock.pointer.on = 0);
addEventListener('keydown', e => {
  if (e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) return;
  if (e.key === ' ' || e.key === 'Enter') { held = true; tapped = true; e.preventDefault(); if (!e.repeat && flock.live && !setting && flock.formation !== exodus) { flock.tap(0, 0, .6); sound.tap(.5); } }
  if (watching && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) moved = e.key === 'ArrowLeft' ? -1 : 1;
  if (e.key === 'm') soundButton.click();
});
addEventListener('keyup', () => held = false);
soundButton.onclick = () => { sound.mute(!sound.muted); soundButton.textContent = sound.muted ? 'sound off' : 'sound on'; };
document.addEventListener('visibilitychange', () => { if (sound.ctx) document.hidden ? sound.ctx.suspend() : sound.ctx.resume(); });
addEventListener('resize', resize);
canvas.addEventListener('contextmenu', e => e.preventDefault());   // a long press is for making the light go down
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });

// ---------------------------------------------------------------- the loop

let last = 0, slow = 0, frames = 0, retries = 2; const seen = { k: 0, m: null };
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000; last = now;
  const dt = Math.min(raw, 1 / 20); frameTime = dt; time += dt;
  // drop the resolution a step if this machine can't keep up, and try the better one again, twice at most, once it has been fine for a while
  if (raw < .5 && ++frames > 60) {
    slow += ((raw > .027 ? 1 : 0) - slow) * .02;
    const to = slow > .7 && quality > .5 ? quality * .8 : slow < .02 && frames > 900 && quality < 1 && retries-- > 0 ? quality / .8 : quality;
    if (to !== quality) { quality = Math.min(1, to); slow = 0; frames = 0; resize(); }
  }

  tickWaits();
  if (count < countTo) { count = Math.min(countTo, count + (count * growth * 2.4 + .9) * dt); flock.arrive(count, 1.2); }
  const p = flock.pointer;
  if (S.lamp > 0 && S.set < .01 && pointerSeen && flock.formation === crowd && p.on) { goal.gx = p.x * .35; goal.gy = .1 + p.y * .3; } else goal.gx = 0;
  for (const k in S) S[k] += (goal[k] - S[k]) * (1 - Math.exp(-dt * rate[k]));
  flock.clear.on += ((flock.clear.want || 0) - flock.clear.on) * (1 - Math.exp(-dt * 3.2));
  if (staring) { const k = 1 - Math.exp(-dt * 9); owl.lookX += (look[0] - owl.lookX) * k; owl.lookY += (look[1] - owl.lookY) * k; }
  if (music && onMusic) { if (seen.m !== music) { seen.m = music; seen.k = 0; } const t = music.time(); while (seen.k < music.notes.length && music.notes[seen.k].t <= t) onMusic(music.notes[seen.k++]); }
  beat *= Math.exp(-dt * 5); portrait.pulse *= Math.exp(-dt * 1.6);

  exodus.moon = [0, S.moonY]; flock.update(dt, time);
  for (const a of actors) { a.update(dt, time); if (a.leaving && !a.path) a.on = false; } actors = actors.filter(a => a.on || !a.leaving);
  flock.write(many, CAM); many.upload();
  few.count = 0; for (const a of actors) a.write(few, CAM, tex.sizes); few.upload();

  if (sound.ctx) {
    const air = Math.min(1, flock.airborne / (N * .35)); sound.loop('crowd', S.rustle * (.25 + .75 * Math.min(1, flock.live / 900)) * .5 + air * .16, { rate: .9 + air * .25 });
    const a = actors.reduce((b, c) => c.flap > (b ? b.flap : 0) ? c : b, null); sound.loop('flutter', a ? a.flap * .34 * Math.min(1.6, CAM / Math.max(.6, CAM - a.z)) * (Math.abs(a.x) > aspect + .3 ? .3 : 1) : 0, { rate: a ? .9 + Math.min(.4, a.speed * .12) : 1, pan: a ? a.x / aspect * .8 : 0, fade: .04 });
  }

  const lit = S.lamp * (1 - S.set) * S.front, ml = S.moonLight * S.night, moon = [0, S.moonY];
  stage.render({
    aspect, cam: CAM, time, lamp: S.lamp, set: S.set, night: S.night, moonLight: S.moonLight, you: S.you + (pointerSeen ? clamp(p.x, -1, 1) * .03 : 0), youUp: S.youUp, glow: [S.gx, S.gy], moon, moonR: S.moonR,
    coarse: lit > .02 && flock.live > 2000, exposure: S.exposure * (1 + .10 * beat), halo: S.halo, far: ml > .3 ? Math.max(0, flock.far) : 0, go: exodus.go,
    uAmbient: [.032 * lit + .006 * ml, .029 * lit + .010 * ml, .027 * lit + .018 * ml], uKey: [.036 * lit + .034 * ml, .034 * lit + .048 * ml, .036 * lit + .078 * ml], uKeyDir: [-.25, .35, .9], uCarry: [S.carry * 1.5, S.carry * .74, S.carry * .24],
  }, { through: v => moths.through([many, few], v), front: (v, l) => moths.front([many, few], v, { uAmbient: l.uAmbient, uKey: l.uKey, uKeyDir: l.uKeyDir, uCarry: l.uCarry }) });
}

resize(); flock.resize(aspect);
begin(location.hash.slice(1));
requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
