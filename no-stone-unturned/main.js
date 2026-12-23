import { context, program, texture, target, buffer, view, V } from './gl.js';
import * as G from './shaders.js';
import { colours, spin } from './days/palette.js';
import { Pile } from './stones.js';
import { paint, legends } from './grout.js';
import { Sound } from './sound.js';
import { letters, measure } from './letters.js';

const COUNT = 69000, canvas = document.getElementById('c'), gl = context(canvas), $ = id => document.getElementById(id), TAU = Math.PI * 2;
if (!gl) { document.body.classList.add('none'); throw new Error('WebGL 2 is needed'); }
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── the programs and the meshes
const stone = program(gl, G.stoneVS, G.stoneFS), grout = program(gl, G.groutVS, G.groutFS), drum = program(gl, G.drumVS, G.drumFS), flame = program(gl, G.flameVS, G.flameFS), down = program(gl, G.screenVS, G.downFS), up = program(gl, G.screenVS, G.upFS), last = program(gl, G.screenVS, G.lastFS);
const palette = new Float32Array(256); colours.forEach((c, i) => { for (let j = 0; j < 3; j++) palette[i * 4 + j] = (c[j] / 255) ** 2.2; palette[i * 4 + 3] = c[3]; });

const pile = new Pile(COUNT), slots = buffer(gl, pile.slots.byteLength, gl.DYNAMIC_DRAW), times = buffer(gl, pile.times, gl.DYNAMIC_DRAW);
const cube = (() => {
  const v = [], idx = [];
  for (const [f, a, b] of [[[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]]) {
    const o = v.length / 6; for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) v.push(...f.map((q, i) => q + s * a[i] + t * b[i]), ...f); idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(gl, new Float32Array(v));
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  gl.bindBuffer(gl.ARRAY_BUFFER, slots);
  for (const o of [0, 12]) { const l = o ? 5 : 2; gl.vertexAttribPointer(l, 2, gl.UNSIGNED_SHORT, true, 24, o); gl.vertexAttribPointer(l + 1, 4, gl.UNSIGNED_BYTE, false, 24, o + 4); gl.vertexAttribPointer(l + 2, 4, gl.UNSIGNED_BYTE, false, 24, o + 8); }
  gl.bindBuffer(gl.ARRAY_BUFFER, times); gl.vertexAttribPointer(8, 2, gl.FLOAT, false, 8, 0);
  for (let l = 2; l < 9; l++) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
  buffer(gl, new Uint16Array(idx), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return vao;
})();
const sheet = (na, nb) => { const v = [], idx = []; for (let i = 0; i <= na; i++) for (let j = 0; j <= nb; j++) v.push(i / na, j / nb * TAU); for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) { const a = i * (nb + 1) + j, b = a + nb + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(gl, new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); buffer(gl, new Uint16Array(idx), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return { vao, n: idx.length }; };
const cap = sheet(40, 160), wall = sheet(6, 160), quad = gl.createVertexArray(), blank = gl.createVertexArray();
gl.bindVertexArray(quad); buffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);

// ── the plaster under it all
const plaster = texture(gl, 2048, 2048, gl.RGBA8); let painted = -1;
const plasterFor = n => { if (painted === n) return; painted = n; gl.bindTexture(gl.TEXTURE_2D, plaster); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, paint(n)); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); };

// ── the canvas
let W = 0, H = 0, scale = Math.min(devicePixelRatio || 1, 2), scene, resolved, chain = [];
function resize() {
  const cw = innerWidth, ch = innerHeight, most = Math.sqrt(3.2e6 / (cw * ch)), k = Math.min(scale, most), w = Math.max(2, Math.round(cw * k)), h = Math.max(2, Math.round(ch * k)); if (w === W && h === H) return;
  W = canvas.width = w; H = canvas.height = h; if (scene) { gl.deleteFramebuffer(scene.fbo); gl.deleteRenderbuffer(scene.a); gl.deleteRenderbuffer(scene.b); resolved.free(); chain.forEach(t => t.free()); }
  const n = Math.min(4, ...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.hdr, gl.SAMPLES)), rb = f => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, W, H); return r; };
  scene = { fbo: gl.createFramebuffer(), a: rb(gl.hdr), b: rb(gl.DEPTH_COMPONENT24) }; gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, scene.a); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, scene.b);
  resolved = target(gl, W, H, gl.hdr); chain = []; for (let i = 1, a = W >> 1, b = H >> 1; i <= 6 && Math.min(a, b) > 6; i++, a >>= 1, b >>= 1) chain.push(target(gl, a, b, gl.hdr));
}

// ── what is going on
const days = []; // days[1..6]
const S = { phase: 'bare', day: 0, t: 0, since: 0, spinning: 0, rot: new Float32Array(8), still: new Float32Array(8), bare: 1, lamps: 0, light: 0, votive: .25, fade: 0, sky: [0, 0, 0], zenith: [0, 0, 0], stars: 0, blink: 0, nextBlink: 4, gaze: [0, 0], look: [0, 0], beat: 0 };
const skies = [[[.03, .04, .09], [.01, .01, .03], .4], [[1.1, .52, .30], [.16, .22, .55], 0], [[.42, .58, .74], [.13, .22, .38], 0], [[.95, .88, .50], [.22, .48, .85], 0], [[.07, .13, .36], [.01, .02, .09], 1], [[.45, .85, 1.05], [.08, .32, .95], 0], [[1.25, .50, .18], [.24, .10, .36], .15], [[.09, .13, .32], [.02, .03, .10], .8]];
const sound = new Sound();
const DUR = .5;
// Hints are lettered in stones too: each dash is one.
const hint = (text, hold = 0) => {
  const el = $('hint'); clearTimeout(hint.t); if (!text) { el.classList.remove('on'); return; } if (hint.done.has(text)) return; hint.done.add(text);
  const rows = text.split('/').map((t, i) => { let d = ''; letters(t.trim(), .3, p => d += 'M' + p.map(([x, y]) => (x * 15).toFixed(1) + ' ' + ((1 - y) * 15 + i * 27).toFixed(1)).join('L')); return d; }), w = Math.max(...text.split('/').map(t => measure(t.trim(), .3))) * 15 + 6;
  el.innerHTML = `<svg width="${w}" height="${rows.length * 27}" viewBox="${-w / 2} -3 ${w} ${rows.length * 27}"><path d="${rows.join('')}"/></svg>`; el.classList.add('on'); if (hold) hint.t = setTimeout(() => hint(), hold);
}; hint.done = new Set();
const finger = matchMedia('(pointer: coarse)').matches;
const say = n => { $('said').textContent = legends[n]; };
const next = () => S.day % 7 + 1;
const upload = what => { if (what !== 'times') { gl.bindBuffer(gl.ARRAY_BUFFER, slots); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pile.slots); } gl.bindBuffer(gl.ARRAY_BUFFER, times); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pile.times); };
const enter = (phase) => { S.phase = phase; S.since = S.t; };

function rise() { // out of the dark, up past you, and into place
  const d = days[1]; if (!d) return; S.day = 1; S.rot.fill(0); for (let i = 0; i < COUNT; i++) pile.at[i] = pile.to[i] = i;
  pile.fill(d, d); pile.locate(d, S.rot); pile.hold();
  const list = pile.send(0, 0, S.t + .1, (r, x, y) => { const a = Math.atan2(y, x) / TAU + .5; return r / 140 * 3.6 + ((a * 5 + r * .02) % 1) * 1.1 + Math.random() * .5; });
  upload(); enter('rise'); say(1); sound.rise(list.map(d => d + 2.5));
}
function ready() { // the first stone to be touched settles where all the others will go
  if (S.phase !== 'rest' || S.t - S.since < .25) return S.phase === 'turn' || S.phase === 'fall';
  const n = next();
  if (n === 7) { pile.locate(days[6], S.rot); pile.fill(days[6], days[6]); pile.hold(); upload(); plasterFor(7); enter('fall'); return true; }
  if (!days[n]) return false;
  pile.plan(days[S.day], S.rot, days[n]); upload(); enter('turn'); return true;
}
function rub(x, y, reach, way) {
  if (!ready() || pile.left <= 0) return; const n = pile.rub(x, y, reach, S.t, way); if (!n) return; S.touched = S.t; upload('times'); if (S.phase === 'fall') sound.drop(n); else sound.few(n);
}
function send(x, y) {
  if (S.phase === 'bare') { if (S.t - S.since > 1) rise(); return; }
  if (!ready() || pile.left <= 0) { S.want = [x, y]; return; } S.touched = S.t; S.want = null; hint(); // pressed too early: remembered
  if (S.phase === 'turn') { const list = pile.send(x, y, S.t, d => (Math.sqrt(26 * 26 + 28 * d) - 26) / 14 + Math.random() * .09); sound.wave(list.map(d => d + DUR * .8), next()); say(next()); }
  else { // on the seventh day
    // the stone you pressed lets go. Then, after a while, another.
    const first = [0, 1.15, 1.9, 2.3, 2.55, 2.7]; let near = -1, best = 1e9; for (let s = 0; s < COUNT; s++) { const d = Math.hypot(pile.x[s] - x, pile.y[s] - y); if (d < best && pile.times[s * 2] > 1e8) { best = d; near = s; } }
    first.forEach((t, i) => { let s = near; if (i) for (let n = 0; n < 200; n++) { s = Math.random() * 6000 | 0; if (pile.times[s * 2] > 1e8 && Math.hypot(pile.x[s], pile.y[s]) < 46) break; } if (s >= 0 && pile.times[s * 2] > 1e8) pile.start(s, S.t + t, 0); });
    const list = pile.send(x, y, S.t, d => 2.9 + d / 62 + Math.random() ** 3 * 2.2 + Math.random() * .5); sound.fall(list.map(d => d + 2), first); say(7);
  }
  upload('times');
}
function advance() {
  const since = S.t - S.since;
  if (S.phase === 'bare' && since > (S.day === 7 ? 17 : 2) && days[1]) rise();
  if (S.phase === 'rise' && S.t > pile.end + 2.75) { pile.hold(); upload('times'); enter('rest'); hint('PRESS ANY STONE'); }
  if (S.phase === 'turn' && pile.left <= 0 && S.t > pile.end + DUR + 1.6) { const n = next(); pile.settle(); S.day = n; S.rot.fill(0); pile.fill(days[n], days[n]); upload(); enter('rest'); if (n > 1) hint(finger ? 'RUB THEM / PINCH TO COME CLOSER' : 'DRAG TO RUB THEM / SCROLL TO COME CLOSER', 9000); }
  if (S.phase === 'fall' && pile.left <= 0 && S.t > pile.end + 3) { S.day = 7; enter('bare'); }
  if (S.phase === 'rest' && S.want && since > .4) send(...S.want);
  // nobody there: carry on without them
  if (S.phase === 'rest' && since > 19 && S.t - (S.touched || 0) > 19 && S.t - pointer.at > 9 && S.zoom < 1.2) { const a = Math.random() * TAU; send(100 * Math.cos(a), 70 * Math.sin(a)); }
  if ((S.phase === 'turn' || S.phase === 'fall') && pile.left > 0 && !pointer.down && S.t - S.touched > 20) send(0, 0);
}

// ── the hand and the eye
const pointer = { x: 0, y: 0, sx: -.2, sy: -.5, at: -99, down: false, moved: 0, ever: false };
Object.assign(S, { zoom: 1, wide: 1, focus: [0, 0], flame: [0, 60, 0], speed: [0, 0, 0], ptr: [0, 0], bend: [0, 0], lean: [0, 0] });
let cam, fy = 1, aspect = 1;
const hang = (x, y, h = 0) => { const r = Math.hypot(x, y) || 1e-5, t = r / G.S, k = G.S - h; return [Math.sin(t) * x / r * k, Math.cos(t) * k, Math.sin(t) * y / r * k]; }; // layout to dome
function pick(nx, ny) { // screen to layout
  const d = V.norm(V.add(V.add(cam.f, cam.r, nx * aspect / fy), cam.u, ny / fy)), b = V.dot(cam.eye, d), c = V.dot(cam.eye, cam.eye) - G.S * G.S, q = b * b - c, t = -b + Math.sqrt(Math.max(0, q)), p = V.add(cam.eye, d, t), r = Math.hypot(p[0], p[2]) || 1e-5, l = Math.min(138, Math.atan2(r, p[1]) * G.S); return [p[0] / r * l, p[2] / r * l];
}
function camera(dt) {
  aspect = W / H; fy = Math.min(1 / .555, aspect / .505);
  S.wide = damp(S.wide, S.zoom, 9, dt); const s = Math.log(S.wide) / Math.log(18), P = hang(...S.focus), n = V.norm(P.map(v => -v));
  S.lean = [damp(S.lean[0], pointer.sx || 0, 1.6, dt), damp(S.lean[1], pointer.sy || 0, 1.6, dt)];
  const home = [S.lean[0] * 22 + 3 * Math.sin(S.t * .13), -140, S.lean[1] * 20 + 3 * Math.cos(S.t * .17)], d0 = V.sub(home, P), l0 = V.len(d0), k = ease(clamp(s));
  const dir = V.norm(V.mix(V.norm(d0), V.norm(V.add(n, [S.lean[0] * .5, 0, S.lean[1] * .5 - .25])), k)), eye = V.add(P, dir, l0 * (15 / l0) ** clamp(s)), at = V.mix([S.lean[0] * 5, 130, S.lean[1] * 5], P, 1 - (1 - clamp(s)) ** 3);
  cam = view(eye, at, [0, 0, 1], fy, aspect, 1, 700);
}
const read = e => { const b = canvas.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2]; };
const touches = new Map(); let pinch = 0;
canvas.addEventListener('pointerdown', e => {
  sound.wake(); canvas.setPointerCapture?.(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); const [x, y] = read(e);
  if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); pointer.down = false; return; }
  if (touches.size > 2 || e.button) return;
  Object.assign(pointer, { x, y, at: S.t, down: true, moved: 0, began: S.t, ever: true, last: pick(x, y), rubbed: false });
});
addEventListener('pointermove', e => {
  const [x, y] = read(e); if (touches.has(e.pointerId)) { const o = touches.get(e.pointerId); if (touches.size === 2) { touches.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(d / pinch, ((a[0] + b[0]) / innerWidth) - 1, 1 - (a[1] + b[1]) / innerHeight); pinch = d; pointer.x = ((a[0] + b[0]) / innerWidth) - 1; pointer.y = 1 - (a[1] + b[1]) / innerHeight; pointer.at = S.t; return; } pointer.moved += Math.hypot(e.clientX - o[0], e.clientY - o[1]); touches.set(e.pointerId, [e.clientX, e.clientY]); }
  Object.assign(pointer, { x, y, at: S.t, ever: true });
  if (pointer.down && pointer.moved > 14) { // rub
    const p = pick(x, y), q = pointer.last, l = Math.hypot(p[0] - q[0], p[1] - q[1]), reach = 7.5 / S.wide ** .5, way = Math.atan2(p[1] - q[1], p[0] - q[0]);
    if (l > reach * .35 || !pointer.rubbed) { const n = Math.min(24, Math.ceil(l / reach)); if (ready()) for (let i = 1; i <= n; i++) rub(q[0] + (p[0] - q[0]) * i / n, q[1] + (p[1] - q[1]) * i / n, reach, l > .5 ? way : undefined); pointer.last = p; pointer.rubbed = true; }
  }
});
const release = e => {
  sound.wake(); // touch only counts as a gesture once the finger is up
  touches.delete(e.pointerId); if (touches.size < 2) pinch = 0; if (!pointer.down) return; pointer.down = false;
  if (e.type === 'pointercancel') return;
  if (!pointer.rubbed || pile.left < COUNT * .45) send(...pick(pointer.x, pointer.y));
};
addEventListener('pointerup', release); addEventListener('pointercancel', release);
document.addEventListener('pointerleave', () => { pointer.at = Math.min(pointer.at, S.t - 3); });
function zoom(k, x, y) { const was = S.zoom; S.zoom = clamp(S.zoom * k, 1, 18); if (S.zoom <= 1.001) { S.zoom = 1; } const p = pick(x, y), g = S.zoom > was ? 1 - was / S.zoom : 0; S.focus = [S.focus[0] + (p[0] - S.focus[0]) * Math.min(1, g * 1.6), S.focus[1] + (p[1] - S.focus[1]) * Math.min(1, g * 1.6)]; }
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * .0032), ...read(e)); }, { passive: false });
addEventListener('keydown', e => {
  const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
  if (m) { pointer.x = clamp(pointer.x + m[0] * .07, -1, 1); pointer.y = clamp(pointer.y + m[1] * .1, -1, 1); pointer.at = S.t; e.preventDefault(); }
  else if ((e.key === ' ' || e.key === 'Enter') && e.target.tagName !== 'BUTTON' && !e.repeat) { sound.wake(); send(...pick(pointer.sx, pointer.sy)); e.preventDefault(); }
  else if (e.key === '+' || e.key === '=') zoom(1.4, pointer.sx, pointer.sy); else if (e.key === '-') zoom(1 / 1.4, 0, 0);
});
const mute = $('sound'); mute.onclick = () => { sound.wake(); mute.setAttribute('aria-pressed', sound.toggle()); };

function live(dt) {
  S.t += dt; S.beat += dt * 1.9 * (calm ? .35 : 1); advance();
  // rings slow down before the stones let go of them
  S.spinning = damp(S.spinning, S.phase === 'rest' ? 1 : 0, S.phase === 'rest' ? .8 : 14, dt); const sp = spin[S.day - 1]; if (sp && !calm) for (let i = 0; i < sp.length; i++) S.rot[i] += sp[i] * S.spinning * dt;
  const n = S.phase === 'turn' && pile.left <= 0 ? next() : S.phase === 'bare' && S.day !== 7 ? 0 : S.phase === 'fall' && pile.left <= 0 && S.t > pile.end - 3 ? 7 : S.day, [sky, zen, stars] = skies[n] || skies[0], up = n > 0 && !(S.phase === 'rise' && S.t < pile.end + .8);
  S.sky = V.mix(S.sky, sky, 1 - Math.exp(-dt * .9)); S.zenith = V.mix(S.zenith, zen, 1 - Math.exp(-dt * .9)); S.stars = damp(S.stars, stars, 1, dt);
  S.lamps = clamp(S.lamps + dt * (up && n < 7 ? .42 : n === 7 ? -.3 : -.5), n === 7 ? .25 : 0, 1); S.light = damp(S.light, up ? 1 : .25, .9, dt); S.votive = damp(S.votive, S.phase === 'rise' || S.phase === 'fall' && pile.left <= 0 ? 2.4 : up ? 1 : .3, 1.1, dt); S.fade = Math.min(1, S.fade + dt * .8);
  S.bare = S.phase === 'bare' ? damp(S.bare, 1, 1, dt) : S.phase === 'fall' ? damp(S.bare, pile.left <= 0 && S.t > pile.end - 2.4 ? 1 : .12, 1.2, dt) : S.phase === 'rise' ? damp(S.bare, S.t > pile.end - .6 ? 0 : .6, .9, dt) : damp(S.bare, 0, 1.5, dt);
  // the flame goes where you point; when nobody does, it wanders
  const idle = S.t - pointer.at > 5, wx = idle ? .46 * Math.sin(S.t * .37 - .45) : pointer.x, wy = idle ? -.5 * Math.cos(S.t * .43) : pointer.y; pointer.sx = damp(pointer.sx || 0, wx, idle ? 1.2 : 16, dt); pointer.sy = damp(pointer.sy || 0, wy, idle ? 1.2 : 16, dt);
  if (S.wide > 1.05) { const e = v => Math.sign(v) * Math.max(0, Math.abs(v) - .55) ** 1.5, g = dt * 150 / S.wide * Math.min(1, S.wide - 1); if (!idle) { S.focus[0] += e(pointer.x) * g; S.focus[1] += e(pointer.y) * g; } const l = Math.hypot(...S.focus); if (l > 128) S.focus = S.focus.map(v => v * 128 / l); } else S.focus = S.focus.map(v => damp(v, 0, 2, dt));
  camera(dt); S.ptr = pick(pointer.sx, pointer.sy);
  const on = hang(...S.ptr), back = V.sub(cam.eye, on), far = V.len(back), goal = V.add(on, back, Math.min(46, far * .42) / far), was = S.flame; S.flame = V.mix(S.flame, goal, 1 - Math.exp(-14 * dt));
  const mv = V.sub(S.flame, was).map(v => v / Math.max(dt, .004)), bx = -V.dot(mv, cam.r) * .012, by = -V.dot(mv, cam.u) * .012; S.bend = [damp(S.bend[0], clamp(bx, -1.6, 1.6) + .12 * Math.sin(S.t * 3.1), 9, dt), damp(S.bend[1], clamp(by, -.9, .9), 9, dt)]; sound.near(V.len(mv), S.phase === 'rest' || S.phase === 'turn');
  // the last picture looks at the light, and blinks
  const gx = S.ptr[0], gy = S.ptr[1] - 7, gl2 = Math.hypot(gx, gy) || 1, gm = Math.min(2.3, gl2 * .07), aim = [gx / gl2 * gm, gy / gl2 * gm * .7]; if (Math.hypot(aim[0] - S.look[0], aim[1] - S.look[1]) > .45 || idle) S.look = aim; S.gaze = [damp(S.gaze[0], S.look[0], 20, dt), damp(S.gaze[1], S.look[1], 20, dt)];
  if (S.t > S.nextBlink) S.nextBlink = S.t + 2.6 + Math.random() * 4.5; const b = S.nextBlink - S.t; { const q = Math.sin(S.t * 1.5) > 0; if (q !== S.breath) { S.breath = q; if (S.phase === 'bare' && S.day === 7 && S.t - S.since > 1.5) sound.breath(q); } }
  S.blink = b < .5 ? Math.sin(Math.PI * (1 - b / .5)) : 0;
}

function draw() {
  resize(); const c = 1 + .07 * Math.sin(S.t * 11.3) * Math.sin(S.t * 7.1) + .04 * Math.sin(S.t * 23), lights = { uFlame: S.flame, uCam: cam.eye, uSky: S.sky, uCandle: (.95 + .35 * (S.phase === 'bare' ? 1 : 0)) * c * Math.min(1, S.fade * 1.4), uLamps: ease(S.lamps), uDay: S.light, uTime: S.t, uVotive: S.votive };
  gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  grout.use({ uVP: cam.m, uPaint: plaster, uBare: S.bare, uSnore: S.day === 7 && S.phase === 'bare' ? .5 - .5 * Math.cos(S.t * 1.5) : 0, ...lights }); gl.bindVertexArray(cap.vao); gl.drawElements(gl.TRIANGLES, cap.n, gl.UNSIGNED_SHORT, 0);
  drum.use({ uVP: cam.m, uZenith: S.zenith, uStars: S.stars, ...lights }); gl.bindVertexArray(wall.vao); gl.drawElements(gl.TRIANGLES, wall.n, gl.UNSIGNED_SHORT, 0);
  if (S.phase !== 'bare') {
    const mode = S.phase === 'fall' ? 1 : S.phase === 'rise' ? 2 : 0; gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    stone.use({ uVP: cam.m, uBeat: S.beat, uDur: DUR, uBlink: S.blink, uBreath: S.t * .8, uGaze: S.gaze, uPtr: S.ptr, uDayNo: [S.day, mode ? S.day : next()], 'uRotA[]': S.rot, 'uRotB[]': S.still, 'kColour[]': palette, ...lights }); stoneMode(mode);
    gl.bindVertexArray(cube); gl.drawElementsInstanced(gl.TRIANGLES, S.phase === 'rest' && S.wide < 2.4 ? 6 : 36, gl.UNSIGNED_SHORT, 0, COUNT); gl.disable(gl.CULL_FACE);
  }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); flame.use({ uVP: cam.m, uFlame: S.flame, uRight: cam.r, uUp: cam.u, uBend: S.bend, uLamps: S.lamps, uCandle: c * S.fade, uSize: V.len(V.sub(S.flame, cam.eye)) * .0125 / (fy / 1.8), uTime: S.t }); gl.bindVertexArray(quad); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 33); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolved.fbo); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
  gl.bindVertexArray(blank); const pass = (p, t, u) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null); gl.viewport(0, 0, t ? t.w : W, t ? t.h : H); p.use(u); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  let src = resolved; chain.forEach((t, i) => { pass(down, t, { uTex: src.tex, uPx: [1 / src.w, 1 / src.h], uCut: i ? 0 : 1.5 }); src = t; });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = chain.length - 1; i > 0; i--) pass(up, chain[i - 1], { uTex: chain[i].tex, uPx: [1 / chain[i].w, 1 / chain[i].h], uGain: .8 }); gl.disable(gl.BLEND);
  pass(last, null, { uScene: resolved.tex, uBloom: chain[0].tex, uTime: S.t, uFade: S.fade, uAspect: aspect });
}
const stoneMode = (() => { let p, l; return m => { const q = gl.getParameter(gl.CURRENT_PROGRAM); if (q !== p) { p = q; l = gl.getUniformLocation(p, 'uMode'); } gl.uniform1i(l, m); }; })();

// ── go
const most = () => Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.2e6 / (innerWidth * innerHeight))); let before = 0, slow = 0, frames = 0, good = 0, tries = 3;
function tick(now) {
  requestAnimationFrame(tick); const ms = Math.min(100, now - before); before = now; live(Math.min(.05, ms / 1000)); draw();
  if (document.visibilityState === 'visible' && S.t > 2) { slow += ms; if (++frames === 50) { const avg = slow / 50; if (avg > 27 && scale > .7) { scale = Math.max(.7, Math.min(scale, most()) * .85); good = 0; } else if (avg < 18 && scale < most() && tries && ++good > 5) { scale = Math.min(most(), scale * 1.18); good = 0; tries--; } slow = frames = 0; } }
}
plasterFor(0); say(0); resize(); camera(0);
document.body.classList.add('on'); requestAnimationFrame(t => { before = t; tick(t); });
const quarry = new Worker(new URL('quarry.js', import.meta.url), { type: 'module' }); quarry.onmessage = e => { if (e.data.error) { console.error(e.data.error); if (!days[1]) document.body.classList.add('none'); } else days[e.data.n] = e.data; if (e.data.n === 6) quarry.terminate(); }; quarry.postMessage(COUNT);
