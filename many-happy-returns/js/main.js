// The conductor: where on the clock the wave is, who is in the picture, and what the visitor does about it.
import { makeWave } from './wave.js';
import { cast, words, photo } from './cast.js';
import { makeMusic } from './music.js';

const $ = id => document.getElementById(id), canvas = $('print'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CHORD = .6, TURN = 2 ** 32; // seconds; one whole turn as a 32-bit number
const wave = makeWave(canvas), music = makeMusic(CHORD);
const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), logistic = x => 1 / (1 + Math.exp(-x));
const fail = text => { $('sorry').textContent = text; $('sorry').hidden = false; };

// ---- the size of the print, and how finely it is worked out
// Each step is [cells along the long side, most pixels]. It starts low and goes up while the frames stay quick.
const LEVELS = [[512, 5e5], [512, 9e5], [1024, 9e5], [1024, 2.2e6]];
let level = 1, ceiling = LEVELS.length - 1, box = [2, 1];
function resize() {
  const r = canvas.getBoundingClientRect(), [cells, most] = LEVELS[level], d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(most / (r.width * r.height)));
  canvas.width = Math.max(1, Math.round(r.width * d)); canvas.height = Math.max(1, Math.round(r.height * d)); box = [r.width / r.height, 1];
  const wide = r.width >= r.height; wave.resize(wide ? cells : cells / 2, wide ? cells / 2 : cells);
}
const pace = { best: 1e3, sum: 0, n: 0, skip: 20 };
function measure(ms) {
  if (ms > 400 || pace.skip-- > 0) return; pace.sum += ms; if (++pace.n < 45) return;
  const mean = pace.sum / pace.n; pace.best = Math.min(pace.best, mean); pace.sum = pace.n = 0;
  if (mean > Math.max(26, pace.best * 1.6) && level > 0) { ceiling = level = level - 1; pace.skip = 20; resize(); }
  else if (mean < pace.best * 1.2 && level < ceiling) { level++; pace.skip = 20; resize(); }
}

// ---- the two clocks, one for across and one for down
// A clock stands at a stop p/q, or a little beside it (off). At p/q of the way round there are exactly q pictures.
const clock = () => ({ p: 0, q: 1, off: 0, go: null });
const across = clock(), down = clock();
const at = c => c.p / c.q + c.off;
const moveStop = (c, p, q) => { c.off += c.p / c.q - p / q; c.p = p; c.q = q; };
// Leaves one stop and settles at another. It starts and ends slowly without limit, so that every size of ripple gets its turn.
const travel = (c, p, q, wait, rate) => { const from = [c.p, c.q], same = c.p * q === p * c.q; c.go = { from, to: [p, q], t: -wait, rate, same, far: same ? (p / q > .5 ? -.13 : .13) : p / q - c.p / c.q }; };
function run(c, dt) {
  const g = c.go; if (!g) return; g.t += dt; const x = g.t * g.rate;
  if (g.same) { c.off = g.far / Math.cosh(x * .75) ** 2; }
  else if (x < 0) { c.p = g.from[0]; c.q = g.from[1]; c.off = g.far * logistic(x); }
  else { c.p = g.to[0]; c.q = g.to[1]; c.off = -g.far * logistic(-x); }
  if (x > 20) { c.p = g.to[0]; c.q = g.to[1]; c.off = 0; c.go = null; }
}
// The stop whose stretch of the dial holds x: fractions with a bottom of at most n, each with everything up to the halfway mark (mediant).
function stopAt(x, n) {
  let a = 0, b = 1, c = 1, d = 1; if (x <= 1 / (n + 1)) return [0, 1]; if (x >= n / (n + 1)) return [1, 1];
  while (b + d <= n) { const m = (a + c) / (b + d); if (x === m) return [a + c, b + d]; if (x < m) { c += a; d += b; } else { a += c; b += d; } }
  return x < (a + c) / (b + d) ? [a, b] : [c, d];
}

// ---- pictures
const blank = { move: 0, weight: 0, back: 0, tone: Array(8).fill(0), hue: [0, 0, 0, 0], size: [1, 1, 0, 0], front: null };
let pics = [], swap = null, own = null, turnOf = -1, look = null;
const load = who => who.ready ||= Promise.all([who.file, who.reverse].filter(Boolean).map(async f => { const i = new Image(); await new Promise((yes, no) => { i.onload = yes; i.onerror = () => no(Error('missing ' + f)); i.src = `img/${f}.webp`; }); return i; })).then(([a, b]) => { who.front = wave.picture(a); if (b) who.back_ = wave.picture(b); return who; });
// How big a picture is when there are this many: as large as fits in its share of the print. Loose ones never get very small: they overlap.
function fit(who, columns, rows) {
  const w = box[0] / columns, h = 1 / rows, tall = Math.min((who.large || .9) * h, .93 * w / who.shape), least = who.loose ? .3 / Math.sqrt(who.shape) * Math.min(1, box[0]) : 0;
  const y = Math.max(tall, least); return [y * who.shape, y, who.panel ? w : 0, who.panel ? h : 0];
}
const show = who => ({ who, move: who.move, weight: 1, back: who.back || 0, raw: who.raw, tone: who.tone, hue: who.hue, front: who.front, reverse: who.back_, size: fit(who, across.go ? across.go.to[1] : across.q, down.go ? down.go.to[1] : down.q) });
// One change at a time, half a second each, so that quick pressing does not make it flash. Whoever is asked for in the meantime comes after.
const SWAP = .5;
const change = (who, after) => { if (swap?.show) swap.then = who; else swap = { next: who, t: -after }; };
const current = () => swap ? swap.then || swap.next : pics[0].who;
function next() { // the next one in the cast; the visitor's own word or photo comes back every third time
  turnOf++; const list = cast.filter(c => c.front); if (own && turnOf % 3 === 2 && current() !== own) return own;
  const i = list.indexOf(current()); return list[(i + 1) % list.length] === current() && list.length > 1 ? list[(i + 2) % list.length] : list[(i < 0 ? turnOf : i + 1) % list.length];
}
const blend = (a, b, t) => Object.fromEntries(Object.keys(a).map(k => [k, a[k].map((v, i) => mix(v, b[k][i], t))]));

// ---- what happens when nobody touches it
// Rows, and how far down the list of numerators to go. The columns follow from the shape of the picture and of the window.
const ROUTE = [[2, 0], [1, 0, 1], [3, 1], [2, 1, 1], [4, 1], [1, 0, 1], [2, 0], [5, 2, 1], [3, 0], [1, 1, 1], [2, 1], [4, 0, 1]];
const above = (q, n) => { const all = []; for (let p = 1; p < q; p++) if (gcd(p, q) === 1) all.push(p); return all.length ? all[n % all.length] : 0; };
const gcd = (a, b) => b ? gcd(b, a % b) : a;
let leg = 0, wait = 1.5;
function wander() {
  const [rows, n, another] = ROUTE[leg++ % ROUTE.length], who = another ? next() : current(), rate = calm ? 1.7 : 2.9;
  const tall = innerHeight > innerWidth, r = tall ? Math.max(1, Math.round(rows * 1.6)) : rows, columns = clamp(Math.round(box[0] * r / who.shape * (rows === 1 ? .55 : .92)), 1, 8);
  const single = rows === 1 && !who.panel, q = single ? 1 : columns, lag = .35;
  travel(down, single ? (down.p / down.q > .5 ? 0 : 1) : r === 1 ? 0 : above(r, n), single ? 1 : r, 2.2, rate); travel(across, q === 1 ? (across.p / across.q > .5 ? 0 : 1) : above(q, n), q, 2.2 + lag, rate);
  if (another) change(who, 2.2 + lag / 2);
  wait = 14 * CHORD;
}

// ---- the visitor: the print is a dial, left to right for the columns and top to bottom for the rows
const hand = { x: .5, y: .5, stirX: 0, stirY: 0, still: 1e3, on: false };
const FINE = [8, 5], TOP = .55; // the largest numbers of columns and rows, and how much of the way round the wave goes in a second, at most
function stir(x, y) {
  const dx = Math.abs(x - hand.x), dy = Math.abs(y - hand.y); if (!hand.on) { across.go = down.go = null; hand.stirX = hand.stirY = .6; }
  hand.x = clamp(x, 0, 1); hand.y = clamp(y, 0, 1); hand.stirX = 1 - (1 - hand.stirX) * Math.exp(-dx * 45); hand.stirY = 1 - (1 - hand.stirY) * Math.exp(-dy * 45); hand.on = true; hand.still = 0; $('hint').classList.add('gone');
}
function steer(c, x, stirred, n, dt) {
  const [p, q] = stopAt(x, n); if (p !== c.p || q !== c.q) moveStop(c, p, q);
  c.off += clamp(((x - p / q) * stirred - c.off) * (1 - Math.exp(-dt * 11)), -TOP * dt, TOP * dt);
  if (c.kick) { c.kick.t += dt; const k = 6 * (c.kick.t < 0 ? c.kick.t : Math.max(0, c.kick.t - c.kick.stay)), b = c.kick.far / Math.cosh(k) ** 2; c.off += b - c.kick.was; c.kick.was = b; if (k > 12) c.kick = null; }
}
// Throws the wave up in the air on the spot, and catches somebody else.
function toss(who) {
  if (!who) return; $('hint').classList.add('gone'); const start = .7;
  if (!hand.on) { hand.x = clamp(at(across), 0, 1); hand.y = clamp(at(down), 0, 1); across.go = down.go = null; }
  hand.on = true; hand.still = Math.min(hand.still, 1);
  // pressed again while the wave is still up: it stays up a little longer, or goes up again from where it is
  for (const [c, far] of [[across, .06], [down, .09]]) { const k = c.kick; if (!k) c.kick = { t: -start, stay: 0, far: (c.p / c.q > .5 ? -1 : 1) * far, was: 0 }; else if (k.t > k.stay + .15) { k.t = -Math.min(start, k.t - k.stay); k.stay = 0; } else if (k.t > 0) k.stay = Math.max(k.stay, k.t + .4); }
  if (who !== current()) change(who, Math.max(0, -across.kick.t - .2));
}

const place = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
let press = null;
canvas.addEventListener('pointermove', e => { if (e.pointerType === 'touch' && !press) return; stir(...place(e)); });
canvas.addEventListener('pointerdown', e => { press = { x: e.clientX, y: e.clientY, t: performance.now() }; try { canvas.setPointerCapture(e.pointerId); } catch {} music.start(beat); });
canvas.addEventListener('pointerup', e => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 9 && performance.now() - press.t < 600) { if (e.pointerType === 'touch') stir(...place(e)); toss(next()); } press = null; });
canvas.addEventListener('pointercancel', () => press = null);
canvas.addEventListener('wheel', e => { e.preventDefault(); const k = e.deltaMode ? 30 : 1; stir(hand.x + e.deltaX * k / 2400, hand.y + e.deltaY * k / 2400); }, { passive: false });

const STEPS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('dialog, #name') || (e.key === 'Enter' || e.key === ' ') && e.target.closest?.('button')) return;
  if (STEPS[e.key]) { const [x, y] = STEPS[e.key], q = clamp(across.q + x, 1, FINE[0]), r = clamp(down.q + y, 1, FINE[1]); stir(q > 1 ? 1 / q : 0, r > 1 ? 1 / r : 0); hand.stirX = Math.max(hand.stirX, Math.abs(x)); hand.stirY = Math.max(hand.stirY, Math.abs(y)); }
  else if (e.key === 'Enter') toss(next());
  else if (e.key === 'Escape') write('');
  else if (e.key === 'Backspace') write([...text].slice(0, -1).join(''));
  else if ([...e.key].length === 1 && (e.key !== ' ' || text)) write(text + e.key);
  else if (e.key === ' ') toss(next()); else return;
  e.preventDefault(); music.start(beat);
});

// ---- a word of your own. Red is the phase and green the amplitude: every letter has its own colour, a black edge and a white glint.
let text = ''; const sheet = document.createElement('canvas');
function write(t) {
  t = [...t.replace(/\s+/g, ' ')].slice(0, 36).join(''); const was = text; text = t; $('to').textContent = t.trim() ? ', ' + t.trim() : ''; document.title = 'Many happy returns' + $('to').textContent; $('name').value = t;
  try { history.replaceState(null, '', t.trim() ? '#' + encodeURIComponent(t.trim()) : location.pathname + location.search); } catch {}
  if (!t.trim()) { if (own === words) own = null; if (was.trim() && current() === words) toss(next()); return; }
  const parts = t.trim().split(' '), lines = [], g = sheet.getContext('2d'), F = '200px Plump, "Arial Black", system-ui, sans-serif'; g.font = F; const wide = s => g.measureText(s).width, long = Math.max(...parts.map(wide), Math.sqrt(wide(t.trim()) * 200 * 1.5));
  for (const p of parts) { const l = lines.length - 1; if (l >= 0 && wide(lines[l] + ' ' + p) <= long) lines[l] += ' ' + p; else lines.push(p); }
  const w = Math.max(...lines.map(wide)) + 70, h = lines.length * 205 + 60, k = Math.min(1, 900 / w); sheet.width = w * k; sheet.height = h * k;
  g.setTransform(k, 0, 0, k, 0, 0); g.font = F; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; let n = 0;
  for (const pass of [0, 1]) { n = 0; lines.forEach((l, i) => { let x = (w - wide(l)) / 2; for (const c of l) { const y = 185 + i * 205, phase = Math.round((n * .19 % 1) * 255);
    if (!pass) { g.strokeStyle = g.fillStyle = `rgb(${phase},36,0)`; g.lineWidth = 38; g.strokeText(c, x, y); g.fillText(c, x + 7, y + 9); g.lineWidth = 26; g.strokeText(c, x + 7, y + 9); }
    else { g.fillStyle = `rgb(${phase},150,0)`; g.fillText(c, x, y); g.save(); g.beginPath(); g.rect(x - 9, y - 165, wide(c) + 18, 62); g.clip(); g.fillStyle = `rgb(${phase},196,0)`; g.fillText(c, x, y); g.restore(); }
    x += wide(c); if (c !== ' ') n++; } }); }
  words.front = wave.picture(sheet, words.front); words.shape = sheet.width / sheet.height; words.name = [`“${t.trim()}”`, `times “${t.trim()}”`]; own = words; turnOf = 0;
  if (current() !== words) toss(words);
  hand.still = Math.min(hand.still, 1);
}
// ---- a photo of your own. It stays in the browser.
async function take(file) {
  if (!file || !file.type.startsWith('image/')) return; let i; try { i = await createImageBitmap(file); } catch { return; }
  const k = Math.min(1, 640 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.max(1, i.width * k); c.height = Math.max(1, i.height * k); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, c.width, c.height);
  // stretch the tones so that dark and pale photos both use the whole range
  const d = g.getImageData(0, 0, c.width, c.height), count = new Uint32Array(256), n = c.width * c.height; let lo = 0, hi = 255, s = 0; for (let j = 0; j < d.data.length; j += 4) count[(d.data[j] * 77 + d.data[j + 1] * 151 + d.data[j + 2] * 28) >> 8]++;
  while (lo < 200 && (s += count[lo]) < n * .03) lo++; s = 0; while (hi > lo + 30 && (s += count[hi]) < n * .03) hi--;
  for (let j = 0; j < d.data.length; j++) if (j % 4 < 3) d.data[j] = (d.data[j] - lo) / (hi - lo) * 255; g.putImageData(d, 0, 0);
  const p = { ...photo, front: wave.picture(c), shape: c.width / c.height }; own = p; turnOf = 0; toss(p);
}
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); take(e.dataTransfer.files[0]); });
addEventListener('paste', e => { const f = [...e.clipboardData.files][0]; if (f) take(f); });
$('photo').addEventListener('click', () => $('file').click()); $('file').addEventListener('change', e => { take(e.target.files[0]); e.target.value = ''; });
$('write').addEventListener('click', () => { const n = $('name'); n.hidden = !n.hidden; if (!n.hidden) n.focus(); }); $('name').addEventListener('input', e => { write(e.target.value); music.start(beat); });
$('name').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { $('name').hidden = true; $('write').focus(); } });
$('sound').addEventListener('click', () => { const on = music.toggle(beat); $('sound').textContent = on ? 'quiet' : 'sound'; $('sound').setAttribute('aria-pressed', on); }); music.onstart = () => { $('sound').textContent = 'quiet'; $('sound').setAttribute('aria-pressed', true); };
$('how').addEventListener('click', () => $('about').showModal()); $('about').addEventListener('click', e => { if (e.target === $('about') || e.target.closest('button')) $('about').close(); });

// ---- the pencil in the margin
const NUMBERS = 'no one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' '), TENS = ', , twenty, thirty, forty'.split(', ');
const count = n => NUMBERS[n] || TENS[Math.floor(n / 10)] + (n % 10 ? '-' + NUMBERS[n % 10] : '');
const part = c => Math.abs(c.off) < 4e-4 ? (c.q === 1 ? '1/1' : `${c.p}/${c.q}`) : clamp(at(c), 0, 1).toFixed(3);
let noted = 0;
function note(now) {
  if (now - noted < 90) return; noted = now; const settled = Math.abs(across.off) < 4e-4 && Math.abs(down.off) < 4e-4, n = across.q * down.q, who = (swap?.show || pics[0]).who;
  const edition = `${part(across)} × ${part(down)}`, tally = settled ? `${count(n)} ${who.name[n === 1 ? 0 : 1]}` : ''; if ($('edition').textContent !== edition) $('edition').textContent = edition; if ($('tally').textContent !== tally) $('tally').textContent = tally;
}

// ---- every frame
let beat = 0, last = 0, flow = 0, stopped = false; const shutter = [0, 0];
function frame(now) {
  if (stopped) return; requestAnimationFrame(frame); const ms = last ? now - last : 16, dt = Math.min(ms, 60) / 1000; last = now; measure(ms);
  beat += Math.min(ms, 1000) / 1000 / CHORD; flow += dt * .022; hand.still += dt; const was = [at(across), at(down)];
  if (hand.on && hand.still > 7) { hand.on = false; wait = 0; }
  if (hand.on) {
    hand.stirX *= Math.exp(-dt * 3.4); hand.stirY *= Math.exp(-dt * 3.4); steer(across, hand.x, hand.stirX, FINE[0], dt); steer(down, hand.y, hand.stirY, FINE[1], dt);
  } else { if ((wait -= dt) < 0) wander(); run(across, dt); run(down, dt); }
  // the shutter: a wave that moves on while it is being looked at loses its finest ripples. The faster it goes the fewer are left, or it would flicker.
  [across, down].forEach((c, i) => { const v = Math.abs(at(c) - was[i]) / dt; shutter[i] = Math.max(shutter[i] * Math.exp(-4.2 * dt), Math.min(.15, v * .018 * (1 + (v / (hand.on ? .13 : .6)) ** 2))); });
  if (swap) {
    swap.t += dt; const t = clamp(swap.t / SWAP, 0, 1); if (t > 0 && !swap.show) { swap.show = show(swap.next); swap.turn = -.06 - flow; swap.turn -= Math.round(swap.turn); } // everybody arrives in the colours they were given
    if (t > 0) { flow += swap.turn * Math.min(1, dt / SWAP); pics[1] = swap.show; pics[0].weight = 1 - t; pics[1].weight = t; look = blend(pics[0].who.look, swap.next.look, t); }
    if (t === 1) { const { show: here, then } = swap; pics = [here, blank]; look = here.who.look; swap = then && then !== here.who ? { next: then, t: 0 } : null; }
  }
  const lead = swap ? swap.show : pics[0], aim = c => c.go ? c.go.to[1] : c.q;
  if (lead && !(across.go && across.go.t < -.5)) { const goal = fit(lead.who, aim(across), aim(down)), k = 1 - Math.exp(-dt * 8); lead.size = lead.size.map((v, i) => mix(v, goal[i], k)); }
  const time = [across, down].map(c => Math.round(at(c) * TURN)), dpr = canvas.width / canvas.clientWidth;
  const wet = Math.exp(-dt / (.05 + .14 * Math.min(1, Math.max(...shutter) / .006))); // how much of the last print is still there: more in a storm
  wave.draw({ wet, box, beat, pics: [pics[0], pics[1].front ? pics[1] : { ...blank, front: pics[0].front }], time, shutter, look, flow, dot: 7 * dpr });
  music.at(across, down, beat); note(now);
}

canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stopped = true; music.stop(); fail('The graphics chip has let go of the picture. Reload the page to get it back.'); });
addEventListener('resize', () => { if (pics.length) resize(); }); document.addEventListener('visibilitychange', () => music.pause(document.hidden));

if (!wave) fail('This picture is a wave, and it needs WebGL 2 to move. This browser does not have it, or has it switched off.');
else {
  const first = load(cast[0]);
  (async function begin() {
    while (!wave.check()) await new Promise(requestAnimationFrame);
    await first;
    pics = [show(cast[0]), blank]; look = cast[0].look; resize(); let name = ''; try { name = decodeURIComponent(location.hash.slice(1)); } catch {}
    if (name.trim()) { try { await document.fonts.load('40px Plump'); } catch {} write(name); swap = null; across.kick = down.kick = null; hand.on = false; if (words.front) { pics = [show(words), blank]; look = words.look; } }
    document.fonts.load('40px Plump').then(() => text && write(text), () => {}); document.body.classList.add('ready'); requestAnimationFrame(frame);
    for (const who of cast.slice(1)) await load(who);
  })().catch(e => { console.error(e); fail('This picture did not load. Reload the page to try again.'); });
}
