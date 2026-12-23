import { makeGL } from './gl.js';
import { createDream, N, W, H, P, GX } from './dream.js';
import { paintPrints } from './prints.js';
import { createScene } from './scene.js';
import { ground, wander } from './land.js';
import { STANZAS, createCaption } from './poem.js';
import { createMusic } from './music.js';

const $ = s => document.querySelector(s), canvas = $('#c'), body = document.body, dial = $('#dial input'), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, blend = (a, b, k) => a.map((c, i) => mix(c, b[i], k));
const ramp = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const sorry = text => { body.className = 'sorry'; $('#sorry').textContent = text; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// What each patch keeps thinking it sees, in order: channels of mixed4a. The prints were chosen to give it ideas.
const SEES = [[160, 299, 368, 219], [136, 155, 18, 270], [196, 325, 313, 361], [158, 395, 343, 180], [316, 304, 197, 344], [268, 277, 264, 287], [379, 184, 167, 343], [271, 263, 291, 24], [270, 389, 257, 337], [361, 162, 352, 324], [171, 342, 172, 385], [412, 418, 443, 346],
  [196, 386, 390, 313], [304, 358, 296, 294], [128, 305, 341, 361], [355, 326, 149, 165], [335, 346, 331, 328], [351, 306, 279, 259], [160, 191, 281, 402], [291, 327, 297, 411], [222, 310, 308, 234], [263, 267, 397, 314], [281, 319, 238, 256], [368, 379, 368, 391]];

const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
if (!gl) sorry('This one needs WebGL 2, and your browser does not have it.'); else start().catch(e => { console.error(e); sorry('Something went wrong, and it is not the fever: ' + e.message); });

async function start() {
  const G = makeGL(gl); gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float');
  let lost = false; canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; sorry('The graphics card has fainted. Reload the page to bring it round.'); });

  const prints = paintPrints(), small = document.createElement('canvas'); small.width = W; small.height = H; const sg = small.getContext('2d', { willReadFrequently: true }); sg.imageSmoothingQuality = 'high'; sg.drawImage(prints.canvas, 0, 0, W, H);
  const cotton = G.texture(prints.canvas.width, prints.canvas.height, { min: gl.LINEAR_MIPMAP_LINEAR, levels: 6 }), base = G.texture(W, H, { wrap: gl.REPEAT });
  const send = (t, c) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.id); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); };
  send(cotton, prints.canvas); gl.generateMipmap(gl.TEXTURE_2D); send(base, small);
  const dream = createDream(G, base), scene = createScene(G, cotton, dream ? dream.tex : base), music = createMusic(), caption = createCaption($('#poem'));
  if (dream) fetch('weights.bin').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => dream.load(b)).catch(() => {});

  // The face is one of the patches, so it dreams as well.
  const faceCanvas = document.createElement('canvas'); faceCanvas.width = faceCanvas.height = 256; const faceInk = faceCanvas.getContext('2d', { willReadFrequently: true }); let faceWas = '';
  function setFace(f) {
    const key = [Math.round(f.open * 8), Math.round(f.x * 2), Math.round(f.y * 2), f.mouth > .5, Math.round(f.hot * 6)].join(); if (key === faceWas) return; faceWas = key; prints.face(f);
    const g = faceInk; g.drawImage(prints.canvas, 5 * 256, 3 * 256, 256, 256, 0, 0, 256, 256); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cotton.id); gl.texSubImage2D(gl.TEXTURE_2D, 0, 5 * 256, 3 * 256, gl.RGBA, gl.UNSIGNED_BYTE, faceCanvas);
    g.imageSmoothingQuality = 'high'; g.drawImage(faceCanvas, 0, 0, 256, 256, 0, 0, P, P); const d = g.getImageData(0, 0, P, P); gl.bindTexture(gl.TEXTURE_2D, base.id); gl.texSubImage2D(gl.TEXTURE_2D, 0, 5 * P, 3 * P, P, P, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.data.buffer));
  }

  // T is what the thermometer says, t follows it, phase is where the illness has got to on its own.
  let T = 0, t = 0, phase = 'evening', since = 0, held = 0, manual = 0, dawn = 0, v = 1, bed = 0, time = 0, touched = false, stanza = -1, line = 0, gap = 1.5;
  const start0 = parseFloat(location.hash.slice(1)); if (start0 >= 0 && start0 <= 2) { T = t = start0; phase = 'rising'; }
  const pointer = { x: 0, y: 0, sx: 0, sy: 0, down: false, id: null }, hands = Array.from({ length: 6 }, () => [0, 0, 0, 1]);
  const go = p => { phase = p; since = 0; body.dataset.phase = p; }; go(phase);

  const wake = () => { touched = true; body.classList.add('touched'); music.start(); };
  canvas.addEventListener('pointerdown', e => { if (pointer.down) return; wake(); canvas.setPointerCapture?.(e.pointerId); pointer.down = true; pointer.id = e.pointerId; move(e); });
  const move = e => { pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = 1 - e.clientY / innerHeight * 2; pointer.seen = true; };
  canvas.addEventListener('pointermove', e => { if (!pointer.down || e.pointerId === pointer.id) move(e); });
  const up = e => { if (e.pointerId === pointer.id) { pointer.down = false; pointer.id = null; if (e.pointerType !== 'mouse') pointer.seen = false; } };
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(k, up);
  const set = x => { T = clamp(x, 0, 2); manual = 14; if (phase !== 'rising') go('rising'); };
  dial.addEventListener('input', () => { wake(); set(+dial.value); });
  addEventListener('wheel', e => { if (e.ctrlKey) return; e.preventDefault(); touched = true; body.classList.add('touched'); set(T - clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * .0011); }, { passive: false });
  addEventListener('keydown', e => { if (e.target === dial) return; const d = { ArrowUp: .1, ArrowRight: .1, ArrowDown: -.1, ArrowLeft: -.1 }[e.key]; if (d) { wake(); set(T + d); } });
  $('#sound').addEventListener('click', () => { const on = music.toggle(); $('#sound').setAttribute('aria-pressed', on); $('#sound').textContent = on ? 'Sound on' : 'Sound off'; }); $('#end button').addEventListener('click', () => { wake(); go('evening'); });
  document.addEventListener('visibilitychange', () => music.sleep(document.hidden));

  // ---- the illness ----
  function ail(dt) {
    since += dt; manual = Math.max(0, manual - dt); const before = T;
    if (phase === 'evening' && since > (touched ? 4 : 7)) go('rising');
    if (phase === 'rising') { if (pointer.down) T = Math.max(0, T - dt * .11); else if (!manual) T = Math.min(2, T + dt * (T < .5 ? .021 : .0155)); if (T >= 2 && !manual) go('peak'); }
    if (phase === 'peak') { if (pointer.down) T -= dt * .12; if (T < 1.5) go('breaking'); else if (since > 23) { T = t = 0; white = 1; dawn = 1; v = bed + 1; go('morning'); } }
    if (phase === 'breaking') { T = Math.max(0, T - dt * mix(.14, .36, ramp(0, 3, since))); if (!T && t < .02) go('morning'); }
    if (phase === 'morning' && since > 75) go('evening');
    held = mix(held, +pointer.down, 1 - Math.exp(-dt * 6)); t += (T - t) * (1 - Math.exp(-dt * (Math.abs(T - before) > .2 ? 1.2 : 2.2))); if (Math.abs(T - t) < .002) t = T;
    dawn += ((phase === 'morning' || phase === 'breaking' && T < .3 ? 1 : 0) - dawn) * (1 - Math.exp(-dt * .7));
    dial.value = T; dial.setAttribute('aria-valuetext', T.toFixed(1)); body.style.setProperty('--t', (T / 2).toFixed(4)); body.classList.toggle('top', phase === 'evening' || phase === 'rising' && t < .09 && since < 12); body.classList.toggle('end', phase === 'morning' && since > 27); $('#read').textContent = T.toFixed(1);
  }

  // ---- the poem: the stanza goes with the temperature, except in the morning, when it finally gets the last one right ----
  function recite(dt) {
    if (phase === 'evening' || phase === 'breaking') { if (caption.on && phase === 'breaking' && T < 1.2) caption.hush(); gap = phase === 'breaking' ? 3.4 : 1.2; line = 0; stanza = -1; return; }
    if (phase === 'morning' && !asleep) $('#end p').firstChild.data = $('#end p').firstChild.data.replace(/^.*?cotton/, 'The quilt was meant to dream, but the machine in front of you could not run the network for it');
    const morning = phase === 'morning', want = morning ? 3 : Math.min(3, Math.floor(T / .5));
    if (want !== stanza) { stanza = want; line = 0; if (!morning) gap = Math.min(gap, .6); }
    caption.tick(dt, morning ? 0 : T); if (caption.on) { if (caption.time > (morning ? 5.4 : 6.6)) { caption.hush(); gap = .9; } return; }
    gap -= dt; if (gap > 0 || morning && line > 3) return; caption.say(STANZAS[stanza][line]); line = morning ? line + 1 : (line + 1) % 4;
  }

  // ---- the toys ----
  const soldiers = new Float32Array(8 * 420), ships = new Float32Array(8 * 20), houses = new Float32Array(8 * 90), trees = new Float32Array(8 * 160), rnd = n => { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };
  let march = 0;
  function toys(dt, s) {
    march += dt * .85; let n = 0; const put = (a, ...x) => { a.set(x, n * 8); n++; }, far = v + 62;
    const out = ramp(.5, .72, t) * (1 - ramp(1, 1.12, t)); if (out > .01) for (let k = Math.ceil((v + .4 + march) / 1.25); k * 1.25 - march < v + 50 && n < 416; k++) { const at = k * 1.25 - march, rank = ((k % 9) + 9) % 9; if (rank > 6) continue; const d = at - v, grow = out * ramp(50, 38, d) * ramp(.3, 1.2, d);
      for (const side of [-1, 1]) for (let f = 0; f < 4; f++) { const id = Math.floor(k / 9) * 2 + side, tall = 1.45 * grow; if (tall > .02) put(soldiers, side * (1.55 + f * .95) + Math.sin(k * 9 + f * 5) * .05, at, 0, tall, ((id * 5) % 23 + 23) % 23, march * 7.4 + k * Math.PI, Math.sin(march * 7.4 + k * Math.PI) * .05, Math.abs(Math.cos(march * 7.4 + k * Math.PI)) * .05); } }
    scene.crowd('soldier', soldiers, n); n = 0;
    const afloat = s.sea; if (afloat > .01) for (let k = Math.floor(v / 4.2); k < (v + 66) / 4.2 && n < 19; k++) { const side = k & 1 ? 1 : -1, x = side * (2.9 + rnd(k) * 8), at = k * 4.2 + 1, d = at - v; if (d < -2) continue; put(ships, x, at, side * (.5 + rnd(k + 9) * .8) + Math.sin(time * .5 + k) * .2, afloat * (2.3 + rnd(k + 5) * 1.6) * ramp(66, 52, d), Math.floor(rnd(k + 3) * 23), k, Math.sin(time * 1.5 + k * 2) * .16, Math.sin(time * 1.3 + k) * .12 + .3); }
    scene.crowd('ship', ships, n); n = 0;
    const built = ramp(1.36, 1.5, t) * (1 - ramp(1.68, 1.85, t)), cell = 1.5; let m = 0; if (built > .01) for (let k = Math.floor(v / cell); k * cell < far; k++) { const at = k * cell, d = at - v; if (d < -.5) continue; for (let c = 0; c < 6; c++) { const side = c < 3 ? -1 : 1, h = rnd(k * 7 + c * 31), x = side * (2.9 + (c % 3) * 2.3 + h * .8), pop = clamp(built * 2.4 - rnd(k + c * 13) * 1.2) * ramp(62, 50, d); if (h < .3 || pop < .02) continue; const spring = pop * (1 + .35 * Math.sin(pop * Math.PI) * (1 - pop) * 2);
      if (h > .66) { if (n < 88) put(houses, x, at, side * -1.2 + h, (1 + rnd(k * 3 + c) * 1.1) * spring, Math.floor(rnd(k + c * 5) * 23), 0, Math.sin(time * 1.1 + k + c) * .06 * built, -.04); } else if (m < 158) { const w = n; n = m; put(trees, x, at, h * 6, (.8 + h * 1.6) * spring, Math.floor(rnd(k + c * 3) * 23), 0, Math.sin(time * 1.4 + k * 2 + c) * .1, -.04); m = n; n = w; } } }
    scene.crowd('house', houses, n); scene.crowd('tree', trees, m);
  }

  // ---- everything the picture needs, from the temperature ----
  function state(dt) {
    const land = ramp(.4, .86, t), open = ramp(.36, .74, t), curl = ramp(1.52, 1.93, t), sea = ramp(.98, 1.16, t) * (1 - ramp(1.36, 1.55, t)), breath = Math.sin(time * 1.35 + .4 * Math.sin(time * 1.35)), aspect = innerWidth / innerHeight;
    const was = v; v += dt * land * (1.5 + 1.2 * ramp(.9, 1.3, t) + 3.4 * curl) * (calm ? .5 : 1); if (land > .75) bed = Math.round(v) - 1; else if (land < .3) v += (bed + 1 - v) * (1 - Math.exp(-dt * 1.4));
    const patch = mix(1, 2, ramp(.35, .8, t)); Q += (v - was) / patch;
    const stay = phase === 'morning' ? ramp(14, 20, since) * asleep : 0, dive = phase === 'peak' ? ramp(11, 23.5, since) : 0; white = phase === 'peak' ? ramp(21.6, 23, since) : Math.max(0, white - dt / 3);
    const s = { white, stay, patch, q: Q, land, open, curl, sea, breath, time, bed, v, near: .35, fever: ramp(.08, .34, t) * asleep, hands: hands.flat(), dawn };
    const far = land * land * (3 - 2 * land), D = mix(13, mix(112, mix(56, 5.2, dive), curl), far), big = mix(1, mix(6.6, 5.4, curl), far), cx = wander(v + D, land) - wander(v, land); s.end = v + D; s.big = big;
    s.group = [cx, mix(1.4 * big, mix(1.3 * big, 9.55 - 2 * big, curl), land), -D - .3 * big];
    const lens = mix(mix(35, 60, land), 84, curl) * Math.PI / 180, least = mix(24, 34, land) * Math.PI / 180; s.fov = clamp(Math.max(lens, 2 * Math.atan(Math.tan(least / 2) / aspect)), .2, 1.75); s.spread = Math.tan(s.fov / 2) * aspect * 1.12;
    const sway = calm ? 0 : 1, look = [pointer.sx * .5 + Math.sin(time * .13) * .25 * sway, pointer.sy * .25 + Math.sin(time * .17) * .12 * sway], high = Math.max(ground(0, v, s), ground(0, v + 1.2, s) - .2, ground(0, v + 2.6, s) - .7);
    lift += (high - lift) * (1 - Math.exp(-dt * 2.4)); const eye0 = [look[0] * .9, 5.3 + look[1] * .8 + .03 * breath, .3], eye1 = [look[0] * .8, lift + mix(2.75, 5.6, curl) + sea * .5 + look[1] * .7, 0];
    eye1[1] = mix(eye1[1], 9.55 + look[1] * .7, Math.max(dive, curl * .4)); s.eye = blend(eye0, eye1, land); s.aim = blend([look[0] * .5, 1.75, -13], [cx * .35 + look[0] * 2.4, mix(lift + mix(1.1, 2.1, sea), 9.2, curl) + look[1] * 1.6, -22], land); s.aim = blend(s.aim, [cx, 9.5, -D], Math.min(1, dive * 1.6)); s.eye[0] = mix(s.eye[0], cx, dive); s.roll = sway * land * (.035 * Math.sin(time * .31) + .05 * sea * Math.sin(time * .9) + .25 * curl * Math.sin(time * .23)) * (1 - dive);
    // light: the lamp, which becomes the sun; the screen; the window
    const lamp = [s.group[0] + 8.5 * big, s.group[1] + 2.6 * big + land * 9, s.group[2] - 1.1 * big]; s.glow = [s.group[0], s.group[1] + 1.92 * big, s.group[2] + 3.6 * big]; s.sun = blend(blend(lamp, [-13, 8.5, -8.5], dawn * (1 - land)), [cx, 9.5, -D + 14], curl); s.lamp = mix(4.2, .25, dawn);
    s.sunCol = blend(blend([3.4, 1.8, .74], [7.4, 6, 4.4], dawn), blend([2.3, 1.3, .62], blend([.86, .6, .42], [.34, .2, .2], dive), curl), land); const pulse = 1 + .12 * Math.sin(time * 2.6) * land; s.screen = mix(1, .7, dawn) * pulse;
    s.glowCol = blend([.11, .2, .17], blend([.3, .62, .52], blend([.34, .32, .3], [.24, .2, .22], dive), ramp(1.2, 1.9, t)), land).map(c => c * pulse * mix(1, .3, dawn)); s.sky = blend(blend([.05, .075, .15], [.5, .55, .66], dawn), blend([.07, .085, .18], [.05, .10, .2], ramp(1.4, 1.9, t)), land); s.low = blend(blend([.06, .035, .03], [.3, .24, .2], dawn), [.07, .035, .05], land); s.rim = blend(blend([.07, .11, .22], [.2, .2, .2], dawn), [.05, .07, .14], land);
    s.fog = blend([.02, .02, .04], blend([.11, .07, .16], [.09, .02, .08], ramp(1, 1.8, t)), land); s.haze = [mix(.004, mix(.0095, .017, curl), land), mix(0, .4, land)];
    s.wall = [0, s.group[1] - 1.4 * big, s.group[2] - 4.4 * big, big]; s.focus = blend([0, .6, -7], [cx * .1, mix(1, 5, curl), -12], land); s.reach = mix(8.6, mix(20, 24, curl), land);
    s.mercury = clamp(.12 + T / 2 * .88); s.trail = calm ? 0 : ramp(1.45, 2, t) * .3; s.fringe = .012 * ramp(.6, 2, t); s.exposure = 1; s.vivid = 1 + .28 * ramp(.5, 1.8, t); s.fade = fade; return s;
  }
  let lift = 0, fade = 0, Q = 0, white = 0, asleep = 0; // asleep: 1 once the network has been fetched and compiled

  // Where on the quilt the pointer is: walk the ray until it goes under.
  function feel(s, dt) {
    pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-dt * 2.5)); pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-dt * 2.5));
    for (let i = 1; i < 6; i++) hands[i][2] *= Math.exp(-dt * .55); const h = hands[0]; let aim = 0;
    if (pointer.seen && s.curl < .6) {
      const sub = s.aim.map((c, i) => c - s.eye[i]), l = Math.hypot(...sub), z = sub.map(c => c / l), r = [-z[2], 0, z[0]], rl = Math.hypot(...r), x = r.map(c => c / rl), y = [x[1] * z[2] - x[2] * z[1], x[2] * z[0] - x[0] * z[2], x[0] * z[1] - x[1] * z[0]], k = Math.tan(s.fov / 2), a = innerWidth / innerHeight, d = z.map((c, i) => c + x[i] * pointer.x * k * a + y[i] * pointer.y * k);
      for (let q = .6, step = .12; q < 48; q += step, step *= 1.045) { const p = s.eye.map((c, i) => c + d[i] * q), at = v - p[2], px = p[0] - wander(at, s.land) + wander(v, s.land); if (p[1] < ground(px, at, s)) { aim = 1; if (Math.hypot(px - h[0], at - h[1]) > .8 * s.patch && h[2] > .2) { hands.splice(5, 1); hands.splice(1, 0, [...h]); } const e = h[2] < .05 ? 1 : 1 - Math.exp(-dt * 18); h[0] += (px - h[0]) * e; h[1] += (at - h[1]) * e; h[3] = (.95 + q * .02) * s.patch; break; } }
    }
    h[2] += (aim * (pointer.down ? 1.15 : .75) - h[2]) * (1 - Math.exp(-dt * 7));
  }

  // ---- what the patches are told to look for ----
  const stage = Array.from({ length: N }, (_, i) => ({ k: 0, z: 0, next: 14 + rnd(i) * 10 })); let last = 0;
  function think() {
    const dt = Math.min(1, time - last), warm = ramp(.1, .5, t); last = time;
    for (let i = 0; i < N; i++) {
      const hot = i ? warm : Math.max(warm, phase === 'morning' ? ramp(6, 9, since) : 0), p = stage[i], list = SEES[i]; if (t > .55) { p.next -= dt; if (p.next < 0) { p.z = Math.min(1, p.z + dt / 2.5); if (p.z === 1) { p.k = (p.k + 1) % list.length; p.z = 0; p.next = mix(17, 7, ramp(.6, 2, t)) * (.7 + rnd(i + time) * .6); } } } else if (t < .1) Object.assign(p, { k: 0, z: 0, next: 14 + rnd(i) * 10 });
      dream.want.set([list[p.k], list[(p.k + 1) % list.length], p.z, hot > 0 ? 1 : 0], i * 4);
      const face = i === N - 1; dream.how.set([hot * mix(.026, .036, ramp(.8, 2, t)) * (face ? .8 : 1), mix(.16, mix(.034, .022, ramp(1, 2, t)), hot), 1 - .006 * ramp(.8, 1.6, t) * (face ? 0 : 1), face || calm ? 0 : .010 * ramp(1.2, 2, t) * (i & 1 ? 1 : -1)], i * 4);
    }
  }

  function expression() {
    const blink = Math.sin(time * .9) > .985 || Math.sin(time * 2.3 + 1) > .992, a = pointer.seen ? [pointer.sx, -pointer.sy] : [Math.sin(time * .4), 0];
    if (phase === 'morning') setFace({ open: since < 5 ? 0 : blink ? 0 : ramp(5, 7, since) * .85, x: a[0], y: a[1], hot: 0 });
    else setFace({ open: blink ? 0 : phase === 'evening' ? (pointer.down ? .75 : .3 * ramp(2, 3.5, since)) : mix(.4, 1, ramp(.3, 1.3, t)), x: a[0], y: a[1], hot: ramp(.2, 1.2, t), mouth: t > 1.5 && Math.sin(time * 3) > .2 ? 1 : 0 });
  }

  // ---- the frame, and how much of it this machine can afford ----
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); const query = timer && gl.createQuery(); let waiting = false, cost = 8, scale = .6, budget = 34, settled = 0, slow = 0, usual = 17;
  function afford(ms) {
    if (timer) { if (waiting && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) cost = mix(cost, gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6, .1); waiting = false; } }
    // Without a timer, go by the clock: a frame is late when it takes much longer than this screen's usual one.
    usual = Math.max(6, Math.min(usual * 1.002, ms)); slow = mix(slow, +(ms > Math.max(21, usual * 1.7)), .04);
    if (++settled < 40) return; settled = 0; const bad = timer ? cost > 10.5 : slow > .35, good = timer ? cost < 8 : slow < .06;
    if (bad) { scale = Math.max(.4, scale * .9); budget = Math.max(12, budget * .88); } else if (good) { scale = Math.min(1, scale * 1.08); budget = Math.min(44, budget * 1.08); }
  }
  let before = 0, shown = false;
  function frame(now) {
    if (lost) return; requestAnimationFrame(frame); const ready = G.ready(); if (!scene.done) return;
    const ms = Math.min(100, now - before), dt = Math.min(.05, ms / 1000); before = now; if (!shown) { shown = true; body.classList.add('ready'); return; }
    time += dt; fade = Math.min(1, fade + dt / 1.6); afford(ms); ail(dt); recite(dt); expression();
    const k = Math.min(devicePixelRatio || 1, 2) * scale, most = Math.sqrt(1.9e6 / (innerWidth * innerHeight * k * k)), q = k * Math.min(1, most), w = Math.max(2, Math.round(innerWidth * q / 8) * 8), h = Math.max(2, Math.round(innerHeight * q / 8) * 8), full = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.1e6 / (innerWidth * innerHeight))), cw = Math.round(innerWidth * full), ch = Math.round(innerHeight * full); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; } scene.resize(w, h);
    const measure = timer && !waiting; if (measure) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    if (dream && dream.awake) { if (!asleep) dream.reset(); asleep = Math.min(1, asleep + dt / 1.5); if (t > .06 || phase === 'morning' || dream.thoughts % 4 || rest-- > 0) { if (t > .06) rest = 900; dream.step(budget, think); dream.ease(.35); } }
    const s = state(dt); feel(s, dt); s.hands = hands.flat(); toys(dt, s); scene.draw(s);
    if (measure) { gl.endQuery(timer.TIME_ELAPSED_EXT); waiting = true; }
    music.tick(dt, { T: t, phase, sea: s.sea, curl: s.curl, breath: s.breath, march: ramp(.5, .72, t) * (1 - ramp(1, 1.12, t)) });
  }
  let rest = 0;
  requestAnimationFrame(frame);
}
