import { makeGL } from './gl.js';
import * as S from './shaders.js';
import { POTS, ROAR, SWITCH, DONE, WORDS } from './score.js';
import { DREAMS, PAL, LIGHTS } from './dreams.js';
import { makeTelly } from './telly.js';
import { makeSound } from './sound.js';

const $ = s => document.querySelector(s), canvas = $('canvas'), sub = $('#sub'), body = document.body;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const keys = list => t => { let i = 1; while (i < list.length - 1 && list[i][0] < t) i++; const [t0, a] = list[i - 1], [t1, b] = list[i]; return a + (b - a) * smooth((t - t0) / (t1 - t0)); };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sorry = text => { $('#sorry').textContent = text; body.className = 'sorry'; };

// His eyelids, how badly he is seeing, and how far the hat has slipped, second by second.
const LIDS = keys([[0, 1], [4, 1], [5.4, .5], [6.6, .4], [7.4, .97], [11, .85], [14, .36], [16, .28], [17, .78], [20, .62], [22.6, .22], [24, .18], [25.4, .42], [27, .2], [29.6, 0], [SWITCH + .25, 0], [SWITCH + .7, .35], [SWITCH + 1, .22], [SWITCH + 1.7, 1]]);
const BLUR = keys([[0, 0], [2.5, .001], [5.6, .014], [7.4, .002], [12, .010], [15, .030], [17.2, .010], [22, .036], [29, .05], [SWITCH, .04], [SWITCH + 2.6, .0008]]);
const DOUBLE = keys([[0, 0], [9, 0], [14, .022], [17, .004], [22, .03], [29, .05], [SWITCH, .03], [SWITCH + 1.8, 0]]);
const NOD = keys([[0, 0], [4, 0], [6.4, .05], [7.3, -.012], [8, 0], [12, .012], [15.6, .07], [16.8, 0], [21, .02], [24.4, .09], [25.4, .05], [29, .13], [SWITCH, .06], [SWITCH + 1.2, 0]]);
const HAT = keys([[0, .06], [6.4, .10], [16, .17], [25, .28], [29, .36], [SWITCH, .30], [SWITCH + 2, .24]]);

const load = async (name, o = {}) => { const r = await fetch(`img/${name}.webp`); if (!r.ok) throw new Error(name); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY', ...o }); };

const start = async () => {
  const G = makeGL(canvas);
  if (!G) return sorry('This dream needs WebGL 2, which this browser does not have switched on.');
  const { gl } = G; let lost = false;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; sorry('The graphics card has nodded off. Reload the page to wake it.'); });

  const P = { room: G.program(S.ROOM), eye: G.program(S.EYE), post: G.program(S.POST), touch: G.program(S.TOUCH), down: G.program(S.DOWN), up: G.program(S.UP), bulb: G.program(S.BULB_F, S.BULB_V),
    discs: G.program(S.DISCS), balls: G.program(S.BALLS), things: G.program(S.THINGS), droste: G.program(S.DROSTE), black: G.program(S.BLACK) };
  const place = await (await fetch('img/room.json')).json(), telly = makeTelly(), sound = makeSound();
  const T = {};
  const roomParts = ['telly', 'dusk', 'lamp', 'tree', 'fire'].map(async n => { T[n] = G.fromImage(await load('room-' + n)); });
  const rest = (async () => {
    for (const [k, o] of [['wallpaper', { wrap: gl.REPEAT }], ['carpet', { wrap: gl.REPEAT }], ['grain', { wrap: gl.REPEAT }], ['him', {}], ['face', {}], ['near', {}]]) T[k] = G.fromImage(await load(k), o);
    const n = 512, cv = new OffscreenCanvas(n, n), g = cv.getContext('2d', { willReadFrequently: true }), pause = () => new Promise(r => setTimeout(r));
    const cut = (img, x, y) => { g.globalCompositeOperation = 'copy'; g.setTransform(1, 0, 0, -1, 0, n); g.drawImage(img, x * n, y * n, n, n, 0, 0, n, n); return g.getImageData(0, 0, n, n).data; };
    const things = await load('things', { imageOrientation: 'none' }), forms = await load('forms', { imageOrientation: 'none' }), skin = [], form = [];
    for (let i = 0; i < 12; i++) {
      const x = i % 4, y = i >> 2, c = cut(things, x, y), f = new Uint8Array(n * n * 4);
      for (let p = 0; p < 3; p++) { const d = cut(forms, x, y + p * 3); for (let j = 0; j < n * n; j++) f[j * 4 + p] = d[j * 4]; }
      for (let j = 0; j < n * n * 4; j += 4) { const a = c[j + 3]; f[j + 3] = a; c[j] = c[j] * a / 255; c[j + 1] = c[j + 1] * a / 255; c[j + 2] = c[j + 2] * a / 255; }
      skin.push(new Uint8Array(c.buffer)); form.push(f); await pause();
    }
    T.skin = G.array(n, skin); await pause(); T.form = G.array(n, form);
  })();
  rest.catch(() => sorry('Part of the dream did not arrive. Reload the page to try again.'));
  await Promise.all(roomParts);

  // bulbs: position in the photograph, a random number, colour
  const hex = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
  const bulbs = new Float32Array(place.bulbs.flatMap(([x, y, c], i) => [x, y, (i * .618) % 1, 0, ...hex(c)])), vao = gl.createVertexArray(), buf = gl.createBuffer();
  const plain = gl.getParameter(gl.VERTEX_ARRAY_BINDING); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, bulbs, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16); gl.bindVertexArray(plain);

  const show = G.texture(512, 384, { internal: gl.RGBA8 }), roomT = G.target(1280, 720, { mips: 8 }), touch = [0, 1].map(() => G.target(256, 144));
  const xs = place.screen.map(p => p[0]), ys = place.screen.map(p => p[1]), mid = a => (Math.min(...a) + Math.max(...a)) / 2, half = a => (Math.max(...a) - Math.min(...a)) / 2;
  const glass = [mid(xs), mid(ys), half(xs), half(ys)]; let big = null;

  // screen and quality
  let W = 0, H = 0, q = .6, scene = null, chain = [], w = 0, h = 0;
  const fit = () => {
    const d = Math.min(devicePixelRatio || 1, 2), cap = Math.min(1, Math.sqrt(2.6e6 / (innerWidth * innerHeight * d * d)));
    W = canvas.width = Math.max(2, Math.round(innerWidth * d * cap)); H = canvas.height = Math.max(2, Math.round(innerHeight * d * cap)); size();
  };
  const size = () => {
    [scene, ...chain].forEach(t => t?.free()); w = Math.round(W * q); h = Math.round(H * q); scene = G.target(w, h); chain = [];
    for (let i = 1, a = w, b = h; i <= 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); chain.push(G.target(a, b), G.target(a, b)); }
  };
  addEventListener('resize', fit); fit();
  // The GPU's own clock decides the resolution. Without one, the frame rate does, and a size that was too much is not tried again.
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let query = null, waiting = false, cost = 0, changed = 0, top = 1;
  const judge = (ms, now) => { cost = cost ? cost + (ms - cost) * .12 : ms; if (now - changed < 1200) return; const to = cost > 11.5 ? q - .1 : cost < 6 && q < .95 ? q + .1 : q, n = clamp(to, timer ? .3 : .5, top); if (Math.abs(n - q) > .01) { if (n < q && !timer) top = n; q = n; changed = now; cost = 0; size(); } };

  // state
  let t = 0, on = false, last = 0, slide = [0, 0], push = [0, 0], lift = 0, breath = 0, rubbed = 0, said = -1, done = false, dreamt = false, fadeIn = 0;
  const from = +(new URLSearchParams(location.search).get('t') || 0); // ?t=125 starts at the yellow
  const hand = { down: false, x: 0, y: 0, px: 0, py: 0, press: 0 };

  const speak = i => { const s = WORDS[i]; sub.className = s.who; sub.firstElementChild.textContent = s.text; sub.hidden = false; };
  const words = () => {
    let i = WORDS.length - 1; while (i >= 0 && WORDS[i].t > t) i--;
    if (i !== said) { said = i; if (i >= 0 && !(WORDS[i].tag === 'rub' && rubbed > .4)) speak(i); }
    if (i >= 0 && t > WORDS[i].t + WORDS[i].d + (WORDS[i].tag === 'rub' && rubbed < .4 ? 5 : 0)) sub.hidden = true;
  };

  const drawRoom = () => {
    const back = t > SWITCH - .1, avg = telly.draw(t, SWITCH);
    gl.bindTexture(gl.TEXTURE_2D, show.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, telly.cv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const f = .9 + .1 * Math.sin(t * 7.3) * Math.sin(t * 3.1);
    G.draw(roomT); P.room.use({ uRes: [1280, 720], uT: t, uTelly: T.telly, uDusk: T.dusk, uLamp: T.lamp, uTree: T.tree, uFire: T.fire, uShow: show, uShowAvg: avg, uLine: 1, uScreen: glass, uMix: back ? [1.3, .06, .95, 1.7, .7 * f] : [1.1, .9, 1.05, 1.5, .9 * f] }); G.full();
    gl.bindTexture(gl.TEXTURE_2D, roomT.tex); gl.generateMipmap(gl.TEXTURE_2D);
  };

  const frameDream = (d, now, front, back, spin) => {
    const s = t - d.at, pulse = (() => { let p = 9; for (const o of POTS) if (o.t <= t) p = t - o.t; if (t > ROAR) p = (t - ROAR) % 1.1; return -4.5 + 6.6 * p; })();
    const pole = d.pole(t), far = d.far?.(t) ?? [0, 0], px = 2 / Math.min(w, h);
    const u = { uRes: [w, h], uT: t, uPx: px, uTouch: touch[0], uPole: pole, uFar: far, uVec: d.vec ?? [1, 0], uSlide: slide, uBreath: calm ? 0 : 1, uFront: front, uBack: back, uPulse: pulse, uFold: d.fold ?? 0,
      uCloth: d.cloth, uKey: d.key, uSky: d.sky, uRim: d.rim, uCentre: d.centre, uPano: T.him, uPanoGain: d.pano ?? 1.2, uCanopy: d.canopy ?? .7, uFloor: T[d.floor], uFloorN: [d.floorN ?? 5, d.pat ?? 0], uSkin: T.skin, uForm: T.form };
    if (d.kind === 'discs') P.discs.use({ ...u, uPal: LIGHTS, uMess: 1.1 * (1 - smooth((t - 48.5) / 7)), uOrder: t > SWITCH ? 0 : smooth((t - 49.5) / 7), uFill: t > SWITCH ? 0 : clamp((t - 27) / 20, 0, 1.2) ** 1.5 + .02, uLid: t < 40 ? 1 : 1 - .75 * smooth((t - 48) / 14), uGain: .85 * smooth((t - 26) / 6), uGlow: [.10 + .04 * Math.sin(t * 2.1), .012, .004] });
    if (d.kind === 'balls') { const i = Math.min(d.looks.length - 1, Math.floor(Math.max(0, s) / 4)); P.balls.use({ ...u, uPal: PAL, uSlope: d.slope, uGlass: d.glass ?? 0, uLace: d.lace ?? 0, uLift: d.lift * (calm ? .4 : 1), uLook: d.looks[i], uWas: d.looks[Math.max(0, i - 1)], uFlood: 1.2 * Math.exp(-Math.max(0, t - ROAR) * 1.5) * (t > ROAR ? 1 : 0) }); }
    if (d.kind === 'things') { const c = d.tints ?? [1, 1, 1, 1, 1, 1]; P.things.use({ ...u, uSet: d.set, uPart: d.part ?? 0, uMix: d.mix ?? 0, uCell: d.cell, uTilt: d.tilt, uTurn: d.turn * s, uGloss: d.gloss, uGrow: 1, uSing: sound.sing(t), uTintA: c.slice(0, 3), uTintB: c.slice(3) }); }
    if (d.kind === 'droste') P.droste.use({ uRes: [w, h], uT: t, uPx: px, uRoom: big, uNear: T.near, uTouch: touch[0], uCentreAt: glass.slice(0, 2), uHalf: glass.slice(2), uRatio: 4, uNearZoom: place.near, uSpin: spin, uTwist: 1, uLight: 1, uFront: front, uTintNow: [1, 1, 1] });
    if (d.kind === 'black') { const k = clamp(s / (ROAR - d.at)); P.black.use({ uClose: .34 + .42 * smooth((k - .58) / .34), uLens: 2.1 + 3.2 * smooth((k - .60) / .34) ** 1.5, uEye: .62 + .38 * smooth((k - .15) / .4), uHim: T.face, uSeen: .05 + .6 * smooth((k - .22) / .45), uRes: [w, h], uT: t, uPx: px, uNear: 2.02 * smooth((k - .28) / .62) - 2.2 * (1 - smooth(k / .3)), uDark: 1 - .8 * smooth((k - .4) / .4), uPano: T.him, uPanoGain: 2.2, uCanopy: 1 - .9 * smooth((k - .35) / .35), uGrain: T.grain, uFront: front, uKey: [1, 1, 1], uSky: [1, 1, 1], uRim: [0, 0, 0] }); }
    G.full();
  };

  const frame = now => {
    if (lost) return; requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || 0); if (!timer && now - last < 200) judge((now - last) > 24 ? 14 : (now - last) < 17.5 ? 5 : 9, now); last = now;
    if (on && (t < 60 || dreamt)) t += dt; fadeIn = Math.min(1, fadeIn + dt / 1.6);
    if (waiting && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) { const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6; waiting = false; if (!gl.getParameter(timer.GPU_DISJOINT_EXT) && ms > .05) judge(ms, now); }
    const timing = timer && !waiting; if (timing) { query ??= gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, query); }

    // rubbing: ripples for the picture, and a push for the spiral
    const vx = (hand.x - hand.px), vy = (hand.y - hand.py), moving = hand.down ? Math.min(1, Math.hypot(vx, vy) * 14) : 0;
    hand.press += ((hand.down ? .25 + .9 * moving : 0) - hand.press) * .4; if (hand.down) rubbed += dt * (moving > .1 ? 1 : .15);
    G.draw(touch[1]); P.touch.use({ uRes: [256, 144], uPrev: touch[0], uStroke: [hand.px, hand.py, hand.x, hand.y], uPress: hand.press * (hand.down || hand.press > .05 ? 1 : 0), uDt: dt, uAspect: [Math.max(1, W / H), Math.max(1, H / W)] }); G.full(); touch.reverse();
    let i = DREAMS.length - 1; while (DREAMS[i].at > t) i--; const d = DREAMS[i], prev = DREAMS[i - 1], s = t - d.at;
    if (hand.down) { const a = Math.max(1, W / H), b = Math.max(1, H / W), o = d.pole(t), rx = (hand.x * 2 - 1) * a - o[0], ry = (hand.y * 2 - 1) * b - o[1], r2 = rx * rx + ry * ry + .08, mx = vx * 2 * a, my = vy * 2 * b; push[0] -= (rx * mx + ry * my) / r2 * .55; push[1] += (rx * my - ry * mx) / r2 * -.55; if (t < 30) lift = clamp(lift + vy * 1.8, 0, .9); }
    hand.px = hand.x; hand.py = hand.y; const drag = Math.exp(-dt * 1.7); push[0] = clamp(push[0] * drag, -3, 3); push[1] = clamp(push[1] * drag, -3, 3); lift *= Math.exp(-dt * .9);
    breath = t * Math.PI / 2; const pace = (calm ? .35 : 1) * d.speed(t) * (1 + .55 * Math.sin(breath)); slide[0] -= dt * pace - push[0] * dt; slide[1] += dt * .05 + push[1] * dt;

    // the dream
    const full = d.far ? 5 : 1.9, open_ = (d.at === ROAR ? -2.6 : -5) + s * 5.6, front = i && open_ < full ? open_ : 9, awake = t > SWITCH, spin = [-(t - (DREAMS.find(o => o.kind === 'droste').at)) * .55 + push[0] * .2, .12 * Math.sin(t * .5)];
    G.draw(scene); gl.disable(gl.BLEND);
    if (awake) frameDream(DREAMS[0], now, 9, -9, spin);
    else { if (prev && front < 8) if (prev.kind === 'black') { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } else frameDream(prev, now, 9, d.far || prev.far ? -9 : front - .1, spin); frameDream(d, now, front, -9, spin); }
    // the room, if his eyes are at all open
    const open = clamp(LIDS(t) + (t < 29 && t > 4 ? lift * (1 - smooth((t - 25) / 4)) : 0)), eyes = on ? open : 1;
    if ((t < 30 || awake) && eyes > .001) {
      drawRoom(); const ar = w / h, cover = ar > 16 / 9 ? [1, 16 / 9 / ar] : [ar * 9 / 16, 1], blur = BLUR(t) * (1 - .6 * lift), sat = on ? 1 - Math.exp(-t * 2.6) * Math.cos(t * 5) : 0, nod = [.004 * Math.sin(t * .7), .045 * (1 - sat) - NOD(t) * .8 + .003 * Math.sin(t * 1.57)], zoom = 1.05 + .05 * sat, focus = [glass[0], glass[1]];
      const view = { uRes: [w, h], uT: t, uCover: cover, uNod: nod, uZoom: zoom, uFocus: focus, uOpen: eyes }; G.draw(scene); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      P.eye.use({ ...view, uRoom: roomT, uBlur: blur, uDouble: DOUBLE(t), uHat: HAT(t) }); G.full();
      gl.blendFunc(gl.ONE, gl.ONE); const sz = 2 * blur * zoom / cover[0] * w / Math.min(w, h) * .8;
      gl.bindVertexArray(vao); P.bulb.use({ ...view, uSize: sz, uBright: clamp(.0009 / (sz * sz + .0004), .10, 1.6) * smooth(sz * 60) * 2.2 }); gl.drawArrays(gl.POINTS, 0, place.bulbs.length); gl.bindVertexArray(plain); gl.disable(gl.BLEND);
    }

    // bloom, grade
    P.down.use({ uRes: [chain[0].w, chain[0].h], uTex: scene, uStep: [.75 / chain[0].w, .75 / chain[0].h], uKnee: 1.1 }); G.draw(chain[0]); G.full();
    for (let k = 1; k < 5; k++) { G.draw(chain[k * 2]); P.down.use({ uRes: [chain[k * 2].w, chain[k * 2].h], uTex: chain[k * 2 - 2], uStep: [.75 / chain[k * 2].w, .75 / chain[k * 2].h], uKnee: 0 }); G.full(); }
    for (let k = 3; k >= 0; k--) { const to = chain[k * 2 + 1]; G.draw(to); P.up.use({ uRes: [to.w, to.h], uTex: k === 3 ? chain[8] : chain[k * 2 + 3], uAdd: chain[k * 2], uStep: [.6 / to.w * 2, .6 / to.h * 2], uK: .85 }); G.full(); }
    const roar = t > ROAR && !awake ? Math.exp(-(t - ROAR) * 1.6) : 0, hold = t > ROAR - 1.4 && t < ROAR ? smooth((ROAR - .9 - t) / .5) : 1;
    G.draw(null, W, H); P.post.use({ uRes: [W, H], uT: t, uScene: scene, uBloom: chain[1], uTouch: touch[0], uGlow: (awake || t < 30 ? .13 : .085) + .2 * roar, uExp: d.kind === 'balls' || d.kind === 'things' ? 1.25 : 1.2, uFade: smooth(fadeIn) * hold, uRub: t < 27 || awake || d.kind === 'black' ? 0 : t < pot(14) ? 1.5 : .55, uFringe: awake || t < 27 ? .0006 : .0018, uPunch: awake || t < 30 ? .25 : .5, uSat: awake ? .95 : t > 60 ? 1.12 : 1.04, uWhite: roar * roar, uFlash: t > ROAR && !awake ? smooth((t - ROAR - .5) / 1.5) : 0, uPole: d.pole(t) }); G.full();
    if (timing) { gl.endQuery(timer.TIME_ELAPSED_EXT); waiting = true; }

    if (on) { sound.at(t, { rub: hand.press, eyes }); words(); }
    if (t > DONE && !done) { done = true; body.className = 'done'; sub.hidden = true; $('#end button').focus({ preventScroll: true }); }
  };
  const pot = n => POTS[n].t;

  // the hand
  const at = e => { hand.x = e.clientX / innerWidth; hand.y = 1 - e.clientY / innerHeight; };
  canvas.addEventListener('pointerdown', e => { at(e); hand.px = hand.x; hand.py = hand.y; hand.down = true; try { canvas.setPointerCapture(e.pointerId); } catch {} });
  canvas.addEventListener('pointermove', at);
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(k, () => { hand.down = false; });
  addEventListener('wheel', e => { push[0] -= clamp(e.deltaY, -120, 120) * .004; rubbed += .02; }, { passive: true });
  addEventListener('keydown', e => { const k = { ArrowUp: [0, -.5], ArrowDown: [0, .5], ArrowLeft: [1, -.5], ArrowRight: [1, .5] }[e.key]; if (k && on) { push[k[0]] += k[1]; e.preventDefault(); } });
  document.addEventListener('visibilitychange', () => sound.pause(document.hidden));

  const sit = () => { t = from; said = -1; done = false; on = true; rubbed = 0; slide = [0, 0]; body.className = 'on'; canvas.focus?.({ preventScroll: true }); sound.start(t); };
  for (const b of document.querySelectorAll('button.sit')) b.addEventListener('click', sit);
  const mute = $('#sound'); mute.addEventListener('click', () => { const m = mute.getAttribute('aria-pressed') === 'true'; mute.setAttribute('aria-pressed', !m); mute.textContent = m ? 'Sound off' : 'Sound on'; sound.mute(m); });

  const ready = async (...ps) => { while (!ps.every(p => p.ready())) await new Promise(r => setTimeout(r, 40)); };
  await ready(P.room, P.eye, P.post, P.touch, P.down, P.up, P.bulb, P.discs);
  body.className = 'ready'; requestAnimationFrame(frame);
  // everything else can arrive while he is still pretending to be awake
  await rest;
  // the picture for the endless room, mixed once
  big = G.target(2048, 1152, { mips: 12 }); G.draw(big); P.room.use({ uRes: [2048, 1152], uT: 0, uTelly: T.telly, uDusk: T.dusk, uLamp: T.lamp, uTree: T.tree, uFire: T.fire, uShow: show, uShowAvg: [.8, .9, 1], uLine: 0, uScreen: glass, uMix: [.9, 1, 1.2, 1.6, 1.1] }); G.full(); gl.bindTexture(gl.TEXTURE_2D, big.tex); gl.generateMipmap(gl.TEXTURE_2D);
  await ready(P.balls, P.things, P.droste, P.black); dreamt = true;
};
start().catch(e => { console.error(e); sorry('Something woke him up. Reload the page to try again.'); });
