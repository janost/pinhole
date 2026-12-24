import { makeRenderer } from './draw.js';
import { makeSound } from './sound.js';
import { FACES, fit, fromPhoto } from './faces.js';

const $ = s => document.querySelector(s), canvas = $('canvas'), tag = $('#tag'), card = $('#card'), say = $('#say'), soundButton = $('#sound'), file = $('#file');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), CAP = 22000, STEP = 1 / 60;
const sorry = text => { say.textContent = text; say.hidden = false; };
const R = makeRenderer(canvas); if (!R) { sorry('This needs WebGL2, and your browser won’t give it any.'); throw Error('no WebGL2'); }
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; sorry('The graphics card has dropped everything. Reload the page to pick it up again.'); });
let lost = false;

// Every thing: [title, place, date, first year, material, how much of its square it fills, whether it may fall early (1), first (2) or first of all (3)]
const [info, patches, atlas] = await Promise.all([fetch('things.json').then(r => r.json()), fetch('things.bin').then(r => r.arrayBuffer()), fetch('things.webp').then(r => r.blob()).then(b => createImageBitmap(b, { premultiplyAlpha: 'premultiply' }))]).catch(() => { sorry('Some of the things didn’t arrive. Try reloading the page.'); throw Error('missing files'); });
R.atlas(atlas); atlas.close();
const spreadOf = Float32Array.from(info, t => Math.sqrt(1.3 * Math.PI / t[5]) / 1.75); // from the radius of the disc to half the width of its cell
const worker = new Worker(new URL('js/worker.js', document.baseURI), { type: 'module' }), sound = makeSound(info);

// ---- one heap

let W = 0, H = 0, face = -1, picture = null, title = null, round = 0, stage = 'load', since = 0, bright = 0, own = null;
let n = 0, shown = 0, place = new Float32Array(CAP * 3), before = 0, busy = false, owed = 0, between = 1, room = null, pace = 1, year = [0, 0], places = new Set(), quiet = false;
const what = new Float32Array(CAP * 4), tint = new Uint8Array(CAP * 3), radius = new Float32Array(CAP);
let dirty = true; const cam = { x: 0, y: 0, w: 6 }; let free = null, paint = [.9, .88, .84], paintTo = paint;

let sharp = 1, slow = 0;
const size = () => { const px = sharp * Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / (innerWidth * innerHeight))), w = Math.max(1, Math.round(innerWidth * px)), h = Math.max(1, Math.round(innerHeight * px)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; dirty = true; } };
addEventListener('resize', size); size();
const wide = k => { const tall = H / W, w0 = tall > 1 ? 4 : 5.4; return Math.min(W, Math.sqrt(w0 * w0 + Math.max(0, k - 1) * 4 * Math.max(1, .52 / tall))); }; // the same as in worker.js

async function begin() {
  stage = 'wait'; const a = innerHeight / innerWidth, area = innerWidth * innerHeight < 5e5 ? 7800 : 11000; W = Math.sqrt(area / a); H = W * a; let got;
  if (own) { got = own; title = own.title; own = null; } else { face = (face < 0 ? (parseInt(location.hash.slice(1)) || 1) - 1 : face + 1) % FACES.length; if (face < 0) face = 0; got = await fit(FACES[face]); title = FACES[face]; }
  const pw = Math.round(W * 2.5), ph = Math.round(H * 2.5); picture = got.at(pw, ph); bright = picture.reduce((s, v) => s + v, 0) / picture.length / 255; round++; n = shown = before = 0; between = 1; pace = 1; free = null; closeUp.clear(); year = [9999, -9999]; places = new Set();
  paintTo = title.wall; if (round === 1) paint = paintTo; cam.w = wide(0); cam.x = W / 2; cam.y = cam.w * a / 2; tag.hidden = true; quiet = false; dirty = true;
  const openers = info.map((t, k) => k).filter(k => info[k][6] >= (round === 1 ? 3 : 2)), opener = openers[Math.random() * openers.length | 0] ?? -1; // the first one of all is always the same
  worker.postMessage({ do: 'begin', W, H, opener, fill: got.fill, most: CAP - 1500, seed: Math.random() * 1e6 | 0, picture, pw, ph }); stage = 'pour'; since = 0; owed = 0; busy = false;
}

worker.onerror = e => sorry('The things have got stuck. Try reloading the page.');
worker.onmessage = ({ data: m }) => {
  if (m.failed) { sorry('The laws of physics didn’t arrive. Try reloading the page.'); return; } if (m.ready) { begin(); return; } if (m.round !== round) return; busy = false; dirty = true; pace = m.pace; quiet = stage === 'whole' && m.done && !m.loose && !m.lit;
  if (m.fresh) { const f = m.fresh, to = f.from + f.names.length; for (let i = f.from, k = 0; i < to; i++, k++) { const id = f.names[k], t = info[id]; radius[i] = f.sizes[k]; what[i * 4] = f.sizes[k] * spreadOf[id]; what[i * 4 + 1] = id; what[i * 4 + 2] = closeUp.slot(id); year[0] = Math.min(year[0], t[3]); year[1] = Math.max(year[1], t[3]); if (t[1]) places.add(t[1]); } tint.set(f.tints, f.from * 3); R.what(what, f.from, to); R.tint(tint, f.from, to); }
  if (m.lit) { tint.set(m.lit.tints, m.lit.from * 3); R.tint(tint, m.lit.from, m.lit.to); }
  R.heap(m.line); { before = Math.min(n, m.n); n = Math.min(m.n, CAP); R.places(m.place, before, n); room = place.length === CAP * 3 ? null : place; place = m.place; between = 0; }
  shown = Math.min(m.named, n); for (let k = 0; k < m.hits.length; k += 4) { const i = m.hits[k]; if (i < shown) sound.hit(what[i * 4 + 1], m.hits[k + 3], radius[i], (m.hits[k + 1] - cam.x) / cam.w * 2, cam.w, i); }
  if (stage === 'pour' && m.done) { stage = 'whole'; since = 0; whole(); } if (stage === 'empty' && (m.freed > 60 && m.loose < 3 || since > 9)) begin();
};

// ---- the photographs from close by

const closeUp = (() => {
  const slots = new Array(64).fill(null), of = new Map(), asked = new Set(); let clock = 0, loading = 0, next = 0; const ready = [];
  const put = (id, image) => { let s = slots.indexOf(null); if (s < 0) { s = 0; for (let k = 1; k < 64; k++) if (slots[k].used < slots[s].used) s = k; const old = slots[s].id; of.delete(old); relabel(old, -1); } slots[s] = { id, used: clock }; of.set(id, s); asked.delete(id); R.close(s, image); relabel(id, s); dirty = true; };
  const relabel = (id, s) => { let lo = 1e9, hi = -1; for (let i = 0; i < n + 40 && i < CAP; i++) if (what[i * 4 + 1] === id && what[i * 4] > 0 && what[i * 4 + 2] !== s) { what[i * 4 + 2] = s; if (i < lo) lo = i; hi = i; } if (hi >= 0) R.what(what, lo, hi + 1); };
  return {
    clear() { what.fill(0); }, slot: id => of.has(id) ? of.get(id) : -1,
    // Asks for whatever is big enough on the screen to need it, biggest first
    look(now) {
      if (ready.length) { const [id, im] = ready.shift(); if (!of.has(id)) put(id, im); im.close(); } // one a frame
      if (now < next) return; next = now + .12; clock++; const px = canvas.width / cam.w, hw = cam.w / 2 + 1, hh = hw * canvas.height / canvas.width + 1; if (px < 30) return; const list = [];
      for (let i = 0; i < shown; i++) { const x = place[i * 3] - cam.x, y = place[i * 3 + 1] - cam.y; if (Math.abs(x) > hw || Math.abs(y) > hh + 2 || what[i * 4] * px * 2 < 56) continue; const id = what[i * 4 + 1], s = of.get(id); if (s !== undefined) slots[s].used = clock; else list.push([Math.abs(x) + Math.abs(y), id]); }
      list.sort((a, b) => a[0] - b[0]);
      for (const [, id] of list.slice(0, 48)) if (loading < 8 && !asked.has(id)) { asked.add(id); loading++; fetch(`big/${id}.webp`).then(r => r.ok ? r.blob() : Promise.reject()).then(b => createImageBitmap(b)).then(im => ready.push([id, im])).catch(() => { setTimeout(() => asked.delete(id), 5000); }).finally(() => { loading--; }); }
    },
  };
})();

// ---- looking, pouring and poking

const pointers = new Map(); let mouse = null, moved = -1e9, hand = null, pinch = null, dragged = 0, held = 0;
const toWorld = (px, py) => [cam.x + (px / innerWidth - .5) * cam.w, cam.y - (py / innerHeight - .5) * cam.w * innerHeight / innerWidth];
const loosely = () => Math.max(1, H / W * innerWidth / innerHeight); // if the window has become wider since the heap was started
const all = () => (stage === 'pour' ? wide(n) : W) * loosely(); // how much there is to see at the moment
function zoom(factor, px, py) {
  const [x, y] = toWorld(px, py), w = clamp(cam.w * factor, 2.4, all() * 1.0001); free = { w, x: x - (px / innerWidth - .5) * w, y: y + (py / innerHeight - .5) * w * innerHeight / innerWidth }; if (w >= all() * .985) free = null; else keep();
}
function keep() { const a = innerHeight / innerWidth, w = free.w, full = all(); free.x = clamp(free.x, W / 2 - full / 2 + w / 2, W / 2 + full / 2 - w / 2); free.y = clamp(free.y, w * a / 2, Math.max(w * a / 2, full * a - w * a / 2)); }
addEventListener('wheel', e => { if (e.target.closest?.('#card')) return; e.preventDefault(); moved = clock; const d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY; zoom(Math.exp(clamp(d, -240, 240) * (e.ctrlKey ? .012 : .0024)), e.clientX, e.clientY); }, { passive: false });
canvas.addEventListener('pointerdown', e => { sound.wake(); try { canvas.setPointerCapture(e.pointerId); } catch { /* it has already been let go */ } pointers.set(e.pointerId, [e.clientX, e.clientY]); moved = clock; dragged = 0; held = clock; mouse = { x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' }; if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); hand = null; } });
canvas.addEventListener('pointermove', e => {
  moved = clock; const p = pointers.get(e.pointerId); mouse = { x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' }; if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; dragged += Math.hypot(dx, dy); pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size === 2) { const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / Math.max(20, d), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; }
  else if (free) { free.x -= dx / innerWidth * cam.w; free.y += dy / innerWidth * cam.w; keep(); cam.x = free.x; cam.y = free.y; }
});
const up = e => { pointers.delete(e.pointerId); pinch = null; if (!pointers.size) hand = null; if (e.pointerType !== 'mouse' && dragged > 12) mouse = null; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); document.addEventListener('pointerleave', () => { if (!pointers.size) mouse = null; });
addEventListener('keydown', e => {
  if (e.key !== 'Tab') sound.wake(); if (e.target.closest?.('button, a, input') && (e.key === 'Enter' || e.key === ' ')) return; moved = clock; const mid = [innerWidth / 2, innerHeight / 2], step = free ? free.w * .12 : 0;
  if (e.key === '+' || e.key === '=') zoom(.7, ...mid); else if (e.key === '-') zoom(1.43, ...mid); else if (e.key === 'Escape') free = null; else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (stage === 'whole') empty(); }
  else if (free && e.key.startsWith('Arrow')) { e.preventDefault(); free.x += e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0; free.y += e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0; keep(); }
});

// The thing under the pointer, if it is big enough to see what it is
function under(px, py) { const [x, y] = toWorld(px, py); let best = -1; for (let i = shown - 1; i >= 0; i--) { const dx = place[i * 3] - x, dy = place[i * 3 + 1] - y, r = radius[i] * 1.12; if (dx * dx + dy * dy < r * r) { best = i; break; } } return best; }
let told = -1;
function label(i) {
  if (i < 0) { if (!tag.hidden) tag.hidden = true; told = -1; return; }
  if (i !== told) { const t = info[what[i * 4 + 1]]; tag.innerHTML = ''; const b = document.createElement('b'), s = document.createElement('span'); b.textContent = t[0]; s.textContent = [t[1], t[2]].filter(Boolean).join(', '); tag.append(b, s); told = i; tag.hidden = false; }
  const k = innerWidth / cam.w, x = (place[i * 3] - cam.x) * k + innerWidth / 2, y = innerHeight / 2 - (place[i * 3 + 1] - cam.y) * k, r = radius[i] * k * 1.15 + 12, w = tag.offsetWidth, h = tag.offsetHeight, right = x + r + w < innerWidth - 10;
  const lx = right ? x + r : x - r - w > 8 ? x - r - w : clamp(x - w / 2, 8, innerWidth - w - 8), ly = right || x - r - w > 8 ? y - h / 2 : y - r - h; tag.style.transform = `translate(${Math.round(lx)}px, ${Math.round(clamp(ly, 8, innerHeight - h - 8))}px)`;
}

// ---- what happens when a heap is finished

const different = () => { const ids = new Set(); for (let i = 0; i < n; i++) ids.add(what[i * 4 + 1]); return ids.size; };
const old = y => y < 0 ? `${-y} BC` : `${y}`;
function whole() {
  $('#who').textContent = title.name; $('#by').textContent = title.by; $('#sum').textContent = `Made of ${different().toLocaleString('en')} things from ${places.size} places, ${old(year[0])} to ${year[1]}. Most of them are in there more than once: ${n.toLocaleString('en')} in all.`; card.classList.add('up'); sound.whole();
}
function empty() { if (stage !== 'whole') return; stage = 'empty'; since = 0; free = null; hand = null; card.classList.remove('up'); label(-1); sound.empty(); }
$('#next').onclick = () => { sound.wake(); empty(); };
$('#yours').onclick = () => { sound.wake(); file.click(); };
const take = async blob => { try { own = await fromPhoto(blob); if (stage === 'whole') empty(); else if (stage === 'pour') { stage = 'whole'; empty(); } } catch { sorry('That didn’t open as a picture. Try a JPEG or a PNG.'); setTimeout(() => say.hidden = true, 4000); } };
file.onchange = () => { if (file.files[0]) take(file.files[0]); file.value = ''; };
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/')); if (f) take(f); });
addEventListener('paste', e => { const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f) take(f); });
soundButton.onclick = () => { const on = sound.toggle(); soundButton.setAttribute('aria-pressed', on); }; sound.changed = on => soundButton.setAttribute('aria-pressed', on);

// ---- every frame

let last = 0, clock = 0, drawn = '';
function frame(now) {
  if (lost) return; requestAnimationFrame(frame); now /= 1000; const dt = Math.min(.14, Math.max(0, now - last)); last = now; clock += dt; since += dt; if (stage === 'load' || stage === 'wait') { R.draw(0, cam, 1, paint); return; }
  owed = Math.min(8, owed + dt / STEP * (stage === 'pour' ? pace : 1)); const over = mouse && !(mouse.touch && !pointers.size), poking = stage === 'whole' && !free && pointers.size === 1 && clock - held > .02;
  if (quiet && !poking && stage === 'whole') owed = 0; else quiet = false;
  if (!busy && owed >= 1) {
    const steps = Math.floor(owed); owed -= steps; busy = true; const aim = stage === 'pour' && over && !free && clock - moved < 5 ? toWorld(mouse.x, 0)[0] : null;
    hand = poking && mouse ? [...toWorld(mouse.x, mouse.y), W * .02 + 1.2] : null;
    worker.postMessage({ do: 'go', steps, aim, hand, free: stage === 'empty', room, round }, room ? [room.buffer] : []); room = null;
  }
  between = Math.min(1, between + dt / STEP * (stage === 'pour' ? pace : 1));
  // The view keeps pulling back to fit the heap, unless somebody is having a closer look.
  const a = innerHeight / innerWidth, full = W * loosely(), w = free ? free.w : stage === 'pour' ? wide(Math.max(1, n * .96)) * (n < 3 ? 1 : 1.04) * loosely() : full, k = 1 - Math.exp(-dt * (free ? 11 : 2.6)); cam.w = Math.exp(Math.log(cam.w) + (Math.log(Math.min(w, full)) - Math.log(cam.w)) * k);
  const tx = free ? free.x : W / 2, ty = free ? free.y : cam.w * a / 2; cam.x += (tx - cam.x) * (free ? k : 1 - Math.exp(-dt * 5)); cam.y = free ? cam.y + (ty - cam.y) * k : cam.y + (ty - cam.y) * (Math.abs(ty - cam.y) < cam.w * .02 ? 1 : 1 - Math.exp(-dt * 8));
  for (let q = 0; q < 3; q++) paint[q] += (paintTo[q] - paint[q]) * (1 - Math.exp(-dt * 1.2));
  closeUp.look(clock); sound.frame(dt, stage);
  const key = `${cam.x.toFixed(3)} ${cam.y.toFixed(3)} ${cam.w.toFixed(3)} ${paint[0].toFixed(3)}`; if (dirty || between < 1 || key !== drawn) R.draw(shown, cam, between, paint, bright); if (between >= 1) dirty = false; drawn = key;
  // Fewer pixels for a machine that can't keep up
  slow += ((dt > .045 && !document.hidden ? 1 : 0) - slow) * .02; if (slow > .6 && sharp > .55) { sharp *= .8; slow = 0; size(); }
  // The first three things introduce themselves. After that you have to ask.
  const k1 = innerWidth / cam.w, hover = over && k1 > 34 && !poking ? under(mouse.x, mouse.y) : -1; label(hover >= 0 ? hover : stage === 'pour' && n && n < 5 && shown >= n && place[(n - 1) * 3 + 1] < cam.w * a * .75 ? n - 1 : -1);
  canvas.style.cursor = free ? (pointers.size ? 'grabbing' : 'grab') : ''; const idle = clock - moved; if (stage === 'whole' && since > 16 && idle > (free ? 40 : 14)) empty();
}
worker.postMessage({ do: 'load', things: new Uint8Array(patches), heroes: Uint8Array.from(info, t => t[6]) }); requestAnimationFrame(frame);
