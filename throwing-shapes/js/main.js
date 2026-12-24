// The stage: keeps the beat, moves the bands of the picture, listens to the visitor, and plays the whole alphabet by itself when nobody does.
import { load, Dance, flatten, PT } from './dance.js';
import { start, COMMON } from './gl.js';
import one from './pictures-1.js';
import two from './pictures-2.js';
import three from './pictures-3.js';
import four from './pictures-4.js';
import { Band } from './music.js';

const PICTURES = [...one, ...two, ...three, ...four], BY = Object.fromEntries(PICTURES.map(s => [s.key, s])), $ = s => document.querySelector(s);
const canvas = $('canvas'), stage = start(canvas), say = t => { $('#say').textContent = t; $('#say').hidden = false; document.body.classList.add('out'); }; // only ever the last word
if (!stage) { say('This one needs WebGL2, and this browser would rather not.'); throw new Error('no WebGL2'); }
const { gl } = stage;
let gone = false; canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); gone = true; music.stop(); say('The graphics card sat down. Reload to get it dancing again.'); });

// ---- Pictures compile one after another, the wanted ones first ----------------------------------------------------------------------------
const HEAD = '\nvoid main(){ vec2 f = gl_FragCoord.xy * uScale; O = ', scaled = COMMON + 'uniform vec2 uScale;\n';
function build(s) { if (s.prog) return; s.prog = stage.program(scaled + s.main + HEAD + 'vec4(pic((f - uView.xy) / uView.z, f), 1); }'); if (s.ground) s.floor = stage.program(scaled + s.ground + HEAD + 'pic((f - uView.xy) / uView.z, f); }'); if (s.scene) s.plan = stage.program(scaled + 'layout(location = 1) out vec4 O2;\n' + s.scene + '\nvoid main(){ scene((gl_FragCoord.xy * uScale - uView.xy) / uView.z, O, O2); }'); }
const ready = s => s.prog && s.prog.ready() && (!s.floor || s.floor.ready()) && (!s.plan || s.plan.ready());

// ---- Sizes --------------------------------------------------------------------------------------------------------------------------------
let W, H, view, fields, ages, half, plan, quality = 1, grounds = [], blank;
function size() {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, cap = Math.min(1, Math.sqrt(1.95e6 / (w * h * dpr * dpr))), k = dpr * cap * quality;
  const nw = Math.max(2, Math.round(w * k)), nh = Math.max(2, Math.round(h * k)); if (nw === W && nh === H) return; W = canvas.width = nw; H = canvas.height = nh;
  const m = Math.min(H / 2.62, W / 1.62), spare = Math.max(0, H - 2.62 * m); view = [W / 2, H * .125 + spare * .52, m];
  for (const f of [fields, half, plan, ...(ages || [])]) f?.free(); grounds.forEach(g => g.t.free()); job?.t.free(); grounds = []; job = null;
  const F = [[gl.RGBA16F, gl.LINEAR], [gl.RGBA16F, gl.NEAREST], [gl.RG16F, gl.NEAREST]]; fields = stage.target(W, H, F, true); half = stage.target(Math.ceil(W / 2), Math.ceil(H / 2), F, true);
  plan = stage.target(Math.ceil(W / 3), Math.ceil(H / 3), [[gl.RGBA16F, gl.LINEAR], [gl.RGBA16F, gl.NEAREST]]);
  ages = [0, 1].map(() => { const t = stage.target(Math.ceil(W / 3), Math.ceil(H / 3), [[gl.R16F, gl.LINEAR]]); gl.clearBufferfv(gl.COLOR, 0, [60, 0, 0, 0]); return t; });
  blank ||= stage.tex(1, 1, gl.RGBA8);
}
const mapAge = stage.program(COMMON + 'uniform float uDt; void main(){ vec2 s = gl_FragCoord.xy / uRes; float a = textureLod(uAge, s, 0.).x; O = vec4(textureLod(uA, s, 0.).x < 0. ? 0. : min(60., a + uDt)); }');

// ---- Time ---------------------------------------------------------------------------------------------------------------------------------
const t0 = performance.now(), BEAT = 500, beatNow = () => (performance.now() - t0) / BEAT; // 120 beats a minute, for ever
let beat = 0, last = 0, crowd = 1, dance, phrase = 'stomp', turn = { yaw: 0, v: 0, held: null }, mouse = [.6, 1.4], light = [.6, 1.4], touched = -1e9, moved = -1e9;
const music = new Band(beatNow);

// ---- Bands: the pictures on stage from left to right, each with a share of the width -------------------------------------------------------
let bands = [], held = new Set(), waiting = null, lastCut = -1e9;
const labels = new Map();
function show(keys, solo) { // solo: these and nothing else
  keys = keys.filter(k => BY[k]); keys.forEach(k => build(BY[k]));
  for (const b of bands) if (solo && !keys.includes(b.s.key)) b.to = 0;
  for (const k of keys) { const b = bands.find(b => b.s.key === k); if (b) b.to = 1; else bands.push({ s: BY[k], w: 0, to: 1, since: beat }); }
  bands.sort((a, b) => a.s.key < b.s.key ? -1 : 1);
  const on = bands.filter(b => b.to).map(b => b.s); music.play(on.map(s => s.key));
  const lead = BY[keys.at(-1)]; if (solo || on.length === 1) phrase = lead.dance[0]; lead.from = Math.floor(beat);
  for (const b of $('#keys').children) { b.classList.toggle('on', on.some(s => s.key === b.dataset.key)); b.classList.toggle('lead', b.dataset.key === lead.key); } $('#keys').classList.toggle('many', on.length > 4); $('#all').classList.toggle('on', on.length === PICTURES.length);
}
function press(k) {
  touched = performance.now(); if (!BY[k]) return; const others = [...held].filter(x => x !== k), on = bands.filter(b => b.to); held.add(k); learned(others.length ? 'chord' : 'letter');
  if (others.length) return show([k]);
  if (on.length === 1 && on[0].s.key === k) { BY[k].from -= 16; return; }                       // the same letter again: another dance
  const t = performance.now(); if (t - lastCut < 360) { waiting = k; return; } lastCut = t; show([k], true);   // never more than three cuts a second
}
function everything() { if (performance.now() - lastCut < 360) return; lastCut = touched = performance.now(); show([...ALL], true); }
function release(k) { held.delete(k); touched = performance.now(); }

// ---- The run: what plays when nobody is playing [letters, beats, dancers] -----------------------------------------------------------------
const ALL = PICTURES.map(s => s.key).join(''), RUN = [['A', 12], ['B', 8], ['C', 8], ['D', 8], ['E', 8], ['F', 8], ['G', 8], ['H', 8], ['I', 8], ['J', 8], ['K', 8], ['L', 8], ['M', 8], ['N', 8], ['O', 8], ['P', 8], ['Q', 8], ['R', 8], ['S', 8], ['T', 8], ['U', 8], ['V', 8], ['W', 8], ['X', 8], ['Y', 8], ['Z', 8], ['CPW', 8], ['BGJRX', 8], ['ADFHKNQTVY', 8], [ALL, 16], ['Z', 4]];
let step = -1, stepAt = 0;
function run() {
  if (performance.now() - touched < 16000) { step = -1; return; }
  if (step < 0) { const at = bands.filter(b => b.to).at(-1)?.s.key ?? 'A', i = RUN.findIndex(r => r[0] === at); if (touched > 0) { step = i; stepAt = Math.ceil(beat / 4) * 4 - RUN[i][1]; crowd = 1; } else { step = 0; stepAt = 0; return; } }
  if (beat - stepAt >= RUN[step][1]) { stepAt += RUN[step][1]; if (beat - stepAt > 4) stepAt = Math.floor(beat / 4) * 4; step = (step + 1) % RUN.length; const [k, , n = 1] = RUN[step]; crowd = n; show([...k], true); }
}

// ---- Drawing one band ---------------------------------------------------------------------------------------------------------------------
function uniforms(o, scale, b) {
  gl.uniform3f(o.at('uView'), ...view); gl.uniform2f(o.at('uRes'), W, H); gl.uniform2f(o.at('uScale'), scale, scale); gl.uniform2f(o.at('uMouse'), ...light); gl.uniform1f(o.at('uT'), beat / 2 % 3600); gl.uniform1f(o.at('uBeat'), beat % 7200); gl.uniform1f(o.at('uHit'), Math.exp(-(beat % 1) * 4)); if (b) { gl.uniform4fv(o.at('uJ'), b.J); gl.uniform4fv(o.at('uD'), b.D); }
}
// Eight pictures stand on a still ground. Each is painted once, a strip at a time. A band waits for its ground before it opens.
let job = null; const STRIPS = 32, laid = s => !s.floor || grounds.some(g => g.s === s);
function paintGround(strips) {
  const { s, t } = job; gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.viewport(0, 0, W, H); uniforms(stage.use(s.floor), 1); gl.enable(gl.SCISSOR_TEST);
  while (strips-- && job.i < STRIPS) { gl.scissor(0, Math.floor(H * job.i / STRIPS), W, Math.ceil(H / STRIPS) + 1); stage.full(); gl.flush(); job.i++; } gl.disable(gl.SCISSOR_TEST); if (job.i === STRIPS) { grounds.push(job); job = null; }
}
const lay = s => { job = { s, t: stage.target(W, H, [[gl.RGBA8, gl.LINEAR]]), i: 0 }; };
function floorOf(s) { let g = grounds.find(g => g.s === s); if (!g) { if (job && job.s !== s) paintGround(STRIPS); if (!job) lay(s); paintGround(STRIPS); g = grounds.at(-1); } return g.t.t[0]; }
function layAhead() { // the one somebody is waiting for first, and faster
  const want = bands.find(b => b.to && ready(b.s) && !laid(b.s))?.s, next = want || PICTURES.find(s => s.floor && ready(s) && !laid(s)); if (!next) return;
  if (job && want && job.s !== want) { job.t.free(); job = null; } if (!job) lay(next); paintGround(want ? 6 : frames % 2 ? 1 : 0);
}
const wide = () => W / view[2];
function castOf(s, several) { // a split stage gets a whole line of dancers, so that every band has somebody to draw
  let c = s.cast ? s.cast(wide(), beat) : [{ x: 0 }]; const n = several ? Math.max(crowd, Math.min(5, Math.round(wide() / .95))) : crowd; if (n > 1 && !s.alone) { const base = c[0], gap = Math.min(1.05, wide() / (n + .2)); c = Array.from({ length: n }, (_, i) => { const k = (i + 1) >> 1; return i ? { ...base, x: (i % 2 ? 1 : -1) * k * gap, ago: .04 * k } : base; }); } return c;
}
// Everything one band needs this frame: its dancers in the table, its vector shapes in the list.
function prepare(b, x0, x1, row, several) {
  const s = b.s, x = Math.round(x0 * W), w = Math.round(x1 * W) - x; if (w < 1) return null;
  // Some pictures were never quick: they hold each drawing for a moment.
  if (s.fps) { const n = Math.floor(beat * s.fps / 2); if (n !== s.held) { s.held = n; s.P = dance.P.slice(); } }
  const cast = castOf(s, several), joints = cast.map((c, i) => {
    const P = s.fps ? s.P : c.ago ? dance.at(c.ago) : dance.P, put = { yaw: turn.yaw, ...c }, sides = s.sides ||= [], d = (P[PT.nose * 3] - P[PT.head * 3]) * (c.flip || 1) * Math.cos(put.yaw) + (P[PT.nose * 3 + 2] - P[PT.head * 3 + 2]) * Math.sin(put.yaw); if (Math.abs(d) > .035) sides[i] = Math.sign(d); const side = sides[i] ||= 1;
    if (c.profile) put.profile = side; const o = flatten(P, put, stage.table, row + i); return { o, size: c.size || 1, side, head: [o[PT.head * 4], o[PT.head * 4 + 1]], p: j => [o[j * 4], o[j * 4 + 1], o[j * 4 + 2], o[j * 4 + 3]] };
  });
  const o = joints[0].o, J = new Float32Array(96); J.set(o.subarray(0, 88)); J.set(o.subarray(PT.head * 4, PT.head * 4 + 4), 88); J.set(o.subarray(PT.nose * 4, PT.nose * 4 + 4), 92);
  const D = new Float32Array(128); joints.slice(0, 16).forEach(({ o }, i) => { const at = (j, k) => o[j * 4 + k]; D.set([at(PT.head, 0), at(PT.head, 1), at(PT.nose, 0), at(PT.nose, 1), at(12, 0), at(12, 1), at(6, 0), at(6, 1)], i * 8); }); const from = stage.mark(); if (s.shapes) s.shapes(stage.draw, { beat, joints, x0: -W / 2 / view[2], x1: W / 2 / view[2], y0: -view[1] / view[2], y1: (H - view[1]) / view[2], dance, hit: Math.exp(-(beat % 1) * 4) });
  // Soft or tiled pictures and big crowds can do with a body field of half the size, if the stage is theirs alone.
  return { s, x, w, row, n: cast.length, J, D, from, to: stage.mark(), F: !several && (s.plan || cast.length > 5) ? half : fields, margin: (s.margin || .12) / (s.margin < 1 && cast.length > 3 ? 2 : 1) };
}
function draw(list) {
  let at; gl.enable(gl.SCISSOR_TEST);
  for (const b of list) { const { F } = b, k = F.w / W; if (at !== F) { at = F; gl.bindFramebuffer(gl.FRAMEBUFFER, F.f); gl.viewport(0, 0, F.w, F.h); gl.disable(gl.SCISSOR_TEST); gl.clearBufferfv(gl.COLOR, 0, [9, 9, -9, 9]); gl.clearBufferfv(gl.COLOR, 1, [-1, -1, 0, 0]); gl.clearBufferfv(gl.COLOR, 2, [0, 1, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]); gl.enable(gl.SCISSOR_TEST); } gl.scissor(Math.floor(b.x * k), 0, Math.ceil(b.w * k) + 1, F.h); stage.bodies(b.row, b.n, view, [W, H], b.margin); }
  gl.disable(gl.SCISSOR_TEST); for (const b of list) b.ground = b.s.floor ? floorOf(b.s) : blank; gl.enable(gl.SCISSOR_TEST);
  const paint = (b, o, scale) => { const { t } = b.F; stage.use(o); uniforms(o, scale, b); stage.bind(o, 'uA', 0, t[0]); stage.bind(o, 'uB', 1, t[1]); stage.bind(o, 'uC', 2, t[2]); stage.bind(o, 'uAge', 3, ages[0].t[0]); stage.bind(o, 'uGround', 4, b.ground); if (scale === 1) { stage.bind(o, 'uS0', 5, b.s.plan ? plan.t[0] : blank); stage.bind(o, 'uS1', 6, b.s.plan ? plan.t[1] : blank); } stage.full(); };
  // Neighbours overlap a little here, so that strokes at a seam have colours on both sides. Painted right to left, each band keeps its own left edge.
  const plans = list.filter(b => b.s.plan); if (plans.length) { gl.bindFramebuffer(gl.FRAMEBUFFER, plan.f); gl.viewport(0, 0, plan.w, plan.h); }
  const main = b => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.scissor(b.x, 0, b.w, H); paint(b, b.s.prog, 1); stage.shapes(b.from, b.to, view, [W, H]); };
  for (const b of plans) { gl.bindFramebuffer(gl.FRAMEBUFFER, plan.f); gl.viewport(0, 0, plan.w, plan.h); gl.scissor(Math.floor(b.x / 3) - 30, 0, Math.ceil(b.w / 3) + 60, plan.h); paint(b, b.s.plan, W / plan.w); main(b); }
  for (const b of list) if (!b.s.plan) main(b); gl.disable(gl.SCISSOR_TEST);
}
function keepAge(dt) { // how long ago the main dancer last covered each spot
  gl.bindFramebuffer(gl.FRAMEBUFFER, half.f); gl.viewport(0, 0, half.w, half.h); gl.clearBufferfv(gl.COLOR, 0, [9, 9, -9, 9]); gl.clearBufferfv(gl.DEPTH, 0, [1]); stage.bodies(0, 1, view, [W, H], .05);
  const [a, b] = ages; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); const o = stage.use(mapAge); gl.uniform2f(o.at('uRes'), b.w, b.h); gl.uniform1f(o.at('uDt'), dt); stage.bind(o, 'uA', 0, half.t[0]); stage.bind(o, 'uAge', 3, a.t[0]); stage.full(); ages.reverse();
}

// ---- Every frame --------------------------------------------------------------------------------------------------------------------------
let slow = 0, frames = 0;
function frame() {
  if (gone) return; requestAnimationFrame(frame); const now = beatNow(), dt = Math.min(.1, Math.max(0, (now - beat) / 2)); beat = now; size(); frames++;
  slow = slow * .95 + Math.min(120, (now - last) * BEAT) * .05; last = now; if (frames > 90 && slow > 42 && quality > .5 && !document.hidden) { quality *= .8; slow = 16; frames = 0; }
  for (const s of PICTURES) if (!ready(s)) { build(s); break; }
  if (waiting && performance.now() - lastCut > 360) { const k = waiting; waiting = null; lastCut = performance.now(); show([k], true); }
  run(); music.tick();
  // A dance lasts 16 beats, then the picture's next one starts.
  const lead = bands.filter(b => b.to).at(-1)?.s; if (lead?.from !== undefined) phrase = lead.dance[Math.floor((Math.floor(beat / 16) - Math.floor(lead.from / 16))) % lead.dance.length];
  dance.step(beat, dt, phrase);
  if (!turn.held) { turn.yaw += turn.v * dt; turn.v *= Math.exp(-dt * 1.6); if (performance.now() - moved > 4000) { const r = turn.yaw - Math.round(turn.yaw / 6.28319) * 6.28319; turn.yaw -= r * (1 - Math.exp(-dt * 1.2)); } }
  if (performance.now() - moved > 5000) mouse = [Math.sin(now * .11) * wide() * .3, 1.35 + .45 * Math.sin(now * .17)]; for (const i of [0, 1]) light[i] += (mouse[i] - light[i]) * (1 - Math.exp(-dt * 6));
  if (!stage.ready() || !mapAge.ready() || !ready(BY.A)) return;
  const go = 1 - Math.exp(-dt * 9); layAhead(); for (const b of bands) if (b.w || ready(b.s) && laid(b.s)) b.w += ((b.to ? 1 : 0) - b.w) * go; bands = bands.filter(b => b.to || b.w > .004);
  const sum = bands.reduce((n, b) => n + b.w, 0); if (!sum) return; flatten(dance.P, { yaw: turn.yaw, tail: 1 }, stage.table, 0); let x = 0, row = 1; const several = bands.filter(b => b.to).length > 1, list = [];
  for (const b of bands) { if (!b.w) continue; const e = x + b.w / sum, r = prepare(b, x, e, row, several); x = e; if (r) { list.push(r); row += r.n; } if (row > 180) break; }
  stage.upload(row); stage.send(); keepAge(dt); draw(list);
  if (!document.body.classList.contains('up')) document.body.classList.add('up'); keys.style.setProperty('--hit', Math.exp(-(beat % 1) * 5).toFixed(3));
}

// ---- Hands --------------------------------------------------------------------------------------------------------------------------------
const keys = $('#keys');
for (const s of PICTURES) { const b = document.createElement('button'); b.dataset.key = s.key; b.type = 'button'; b.innerHTML = `<b>${s.key}</b><i>${s.when}<br>${s.where}</i>`; b.ariaLabel = `${s.key}: ${s.when}, ${s.where}`; keys.append(b); }
const sound = $('#sound'), lamp = () => { sound.classList.toggle('playing', music.playing); sound.ariaPressed = String(music.playing); };
{ const b = document.createElement('button'); b.id = 'all'; b.type = 'button'; b.innerHTML = '<b>&amp;</b><i>every one of them<br>at the same time</i>'; b.ariaLabel = 'All twenty-six at once'; keys.append(b); b.addEventListener('pointerdown', e => { e.preventDefault(); wake(); everything(); }); }
const wake = () => { music.start(); lamp(); };
// One lesson at a time, and each one goes when it has been learned.
const touch = matchMedia('(pointer: coarse)').matches, TIPS = touch ? [['Tap letters.', 'letter'], ['Hold two or three.', 'chord'], ['Drag to turn her.', 'turn']] : [['Press letters.', 'letter'], ['Hold two or three.', 'chord'], ['Press 5.', 'number'], ['Drag to turn her.', 'turn']], tip = $('#tip');
const learned = what => { const i = TIPS.findIndex(t => t[1] === what); if (i < 0) return; TIPS.splice(i, 1); if (i) return; tip.classList.add('done'); setTimeout(() => { if (TIPS[0]) { tip.textContent = TIPS[0][0]; tip.classList.remove('done'); } }, 1600); }; tip.textContent = TIPS[0][0];
const under = e => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#keys button')?.dataset.key, fingers = new Map();
keys.addEventListener('pointerdown', e => { const k = under(e); if (!k) return; e.preventDefault(); wake(); fingers.set(e.pointerId, k); try { e.target.releasePointerCapture(e.pointerId); } catch {} press(k); });
addEventListener('pointermove', e => {
  if (fingers.has(e.pointerId)) { const k = under(e), was = fingers.get(e.pointerId); if (k && k !== was) { release(was); fingers.set(e.pointerId, k); press(k); } return; }
  const r = canvas.getBoundingClientRect(), k = W / r.width; mouse = [((e.clientX - r.left) * k - view[0]) / view[2], (H - (e.clientY - r.top) * k - view[1]) / view[2]]; moved = performance.now();
  if (turn.held === e.pointerId) { const d = (e.clientX - turn.x) * .0085; turn.x = e.clientX; turn.far += Math.abs(d); if (turn.far > .6) learned('turn'); turn.yaw += d; turn.v = turn.v * .6 + d * 24 * .4; touched = Math.max(touched, performance.now() - 9000); }
});
const up = e => { if (fingers.has(e.pointerId)) { release(fingers.get(e.pointerId)); fingers.delete(e.pointerId); } if (turn.held === e.pointerId) { turn.held = null; if (turn.far < .05 && e.type === 'pointerup') { const on = bands.filter(b => b.to).at(-1)?.s.key ?? 'A', i = PICTURES.findIndex(s => s.key === on); const k = PICTURES[(i + 1) % PICTURES.length].key; press(k); release(k); } } };
addEventListener('pointerup', up); addEventListener('pointercancel', up);
addEventListener('wheel', e => { const d = Math.max(-60, Math.min(60, (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 30 : 1))); turn.yaw += d * .003; moved = performance.now(); if (Math.abs(turn.yaw) > .6) learned('turn'); }, { passive: true });
canvas.addEventListener('pointerdown', e => { if (turn.held !== null) return; wake(); turn.held = e.pointerId; turn.x = e.clientX; turn.far = 0; turn.v = 0; });
// The letter a key makes, or, on a keyboard with another alphabet, the one that sits in its place.
const typed = e => { const k = e.key.toUpperCase(); return BY[k] || !/^(Key|Digit)/.test(e.code || '') || k === '&' ? k : e.code.at(-1); };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const k = typed(e); if ((k === ' ' || k === 'ENTER') && e.target.closest?.('button')) return;
  if (BY[k] && k.length === 1) { wake(); if (!e.repeat) press(k); }
  else if (/^[1-9]$/.test(k)) { wake(); crowd = +k; touched = performance.now(); learned('number'); }
  else if (k === ' ') { e.preventDefault(); wake(); if (!e.repeat) everything(); }
  else if (k === '&') { wake(); everything(); }
  else if (k === 'ARROWRIGHT' || k === 'ARROWLEFT') { wake(); const on = bands.filter(b => b.to).at(-1)?.s.key ?? 'A', i = PICTURES.findIndex(s => s.key === on), n = PICTURES[(i + (k === 'ARROWRIGHT' ? 1 : PICTURES.length - 1)) % PICTURES.length].key; press(n); release(n); }
});
addEventListener('keyup', e => release(typed(e)));
keys.addEventListener('click', e => { if (e.detail) return; const b = e.target.closest('button'); wake(); if (b.id === 'all') everything(); else { press(b.dataset.key); release(b.dataset.key); } }); // Enter or space on a focused letter for (const t of ['blur', 'visibilitychange']) addEventListener(t, () => held.clear());
sound.addEventListener('click', () => { music.toggle(); lamp(); });

(async () => { try { await load(new URL('../dance.bin', import.meta.url)); } catch { say('The dancer did not arrive. Try reloading.'); return; } dance = new Dance('stomp'); size(); build(BY.A); show(['A'], true); frame(); })();
