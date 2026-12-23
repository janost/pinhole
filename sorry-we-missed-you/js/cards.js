// The delivery cards: what each one says, the paper version that comes up to be read, and the small one that stays on the floor.
const today = new Date(), when = o => today.toLocaleDateString('en-GB', o);

export const TEXT = [
  { item: '1 × morning', date: when({ weekday: 'long', day: 'numeric', month: 'long' }), time: '06:02', ticks: [[0, 'Too heavy'], [1, 'Too big for your letterbox'], [0, 'Ticking'], [1, 'Put some through the hole in your door']], note: 'Came through upside down. They all do.' },
  { item: 'Weather, assorted', date: 'the day after', time: '13:10', ticks: [[1, 'Left on your step'], [1, 'Left on next door’s washing'], [0, 'Fragile'], [1, 'Smile enclosed']], note: 'There’s a rainbow in with it. Everyone else’s is frowning.' },
  { item: '1 × brass band', date: 'Saturday', time: '11 sharp', ticks: [[1, 'Would not fold'], [1, 'Would not go through'], [1, 'Would not stop'], [0, 'Batteries included']], note: 'They only know the one tune. It’s for you.' },
  { item: 'Snow (1 street)', date: 'the shortest day', time: '15:55', ticks: [[1, 'Perishable'], [0, 'Left with a neighbour'], [1, 'Neighbours all out in it'], [0, 'Return to sender']], note: 'Held on to it for as long as we could.' },
  { item: '1 × year, new', date: '31 December', time: '23:59', ticks: [[1, 'Replaces existing year'], [0, 'Old year left out for collection'], [1, 'Contents may bang']], note: 'Saved you a place at the front. You’d have hated it. You’d have loved it.' },
  { item: 'Spring', date: 'some time in April', time: 'first thing', ticks: [[0, 'Too early'], [1, 'Left with a neighbour: No. 14'], [1, 'Some may have got in']], note: 'She says there’s far too much and could you please come and take some.' },
  { item: 'The rest of it', date: 'Today', time: 'any time', ticks: [[1, 'Can’t be posted'], [1, 'To be collected in person'], [0, 'Final notice']], note: 'No hurry. There’s another one tomorrow, there always is. Your boots are by the chair.', last: true },
];
const SUN = '<svg viewBox="0 0 60 44" fill="none" stroke="#fff3dc" stroke-width="3.4" stroke-linecap="round" aria-hidden="true"><path d="M3 15h54"/><path d="M17 15a13 13 0 0 0 26 0z" fill="#fff3dc"/><path d="M30 35v7M14.500 29.500l-4.500 5M45.500 29.500l4.500 5"/></svg>';
const head = (sub, h = 'Sorry we<br>missed you') => `<header>${SUN}<h2>${h}</h2><small>${sub}</small></header>`;

const desk = document.getElementById('desk');
function show(html, r) { const el = document.createElement('article'); el.className = 'card in'; el.style.setProperty('--r', r + 'deg'); el.innerHTML = html; desk.append(el); el.offsetWidth; requestAnimationFrame(() => el.classList.remove('in')); return el; }
export function dismiss(el) { el.classList.add('off'); setTimeout(() => el.remove(), 900); }

export function readCard(i, done) {
  const t = TEXT[i], el = show(`${head(`The Outside<br>Attempt no. ${i + 1}`)}
    <div class="grid"><dl><dt>We tried to deliver</dt><dd class="in-ink big">${t.item}</dd><dt>On</dt><dd class="in-ink">${t.date}</dd><dt>At</dt><dd class="in-ink">${t.time}</dd></dl>
    <ul>${t.ticks.map(([x, s]) => `<li${x ? ' class="x"' : ''}>${s}</li>`).join('')}</ul></div>
    <p class="note in-ink">${t.note}</p>
    <footer>${i === 0 ? '<span class="way">↑ This way up</span>' : t.last ? '<span>To collect, open the door</span>' : '<span>We’ll try again tomorrow</span>'}<button>${i ? 'Put it with the others' : 'Leave it on the floor'}</button></footer>`, [-1.6, 1.2, -2.1, 1.5, -1.1, 2, -1.4][i]);
  const b = el.querySelector('button'); b.onclick = () => { b.onclick = null; done(); }; b.focus({ preventScroll: true, focusVisible: false }); return el;
}
// The last form: a box to sign in. onSign(card, true) once it is signed, or (card, false) if they would rather not.
export function signCard(sound, onSign) {
  const el = show(`${head('The Outside<br>Proof of delivery', 'Ah, you’re in')}
    <div class="grid" style="padding-bottom:.1em"><dl><dt>Received</dt><dd class="in-ink big">1 × outside</dd></dl><ul><li class="x">Right way up</li><li>Exactly as described</li></ul></div>
    <div class="sign"><span>Sign here: your name, or a bird, or whatever you like</span><canvas></canvas></div><footer><button class="skip">Leave it with a neighbour</button><button class="me" hidden>That’s me</button></footer>`, -1.3);
  const c = el.querySelector('canvas'), b = el.querySelector('.me'), skip = el.querySelector('.skip'), x = c.getContext('2d'); let p = null, len = 0;
  const size = () => { const k = Math.min(3, devicePixelRatio * 1.5); c.width = c.clientWidth * k; c.height = c.clientHeight * k; x.scale(k, k); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#1d3f96'; }; requestAnimationFrame(size);
  const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * c.clientWidth, (e.clientY - r.top) / r.height * c.clientHeight]; };
  c.onpointerdown = e => { p = at(e); try { c.setPointerCapture(e.pointerId); } catch {} };
  c.onpointermove = e => { if (!p) return; const L = e.getCoalescedEvents?.(); for (const q of L?.length ? L : [e]) { const n = at(q), d = Math.hypot(n[0] - p[0], n[1] - p[1]); if (d < 1) continue; x.lineWidth = Math.max(1.3, 3.1 - d * .07); x.beginPath(); x.moveTo(...p); x.lineTo(...n); x.stroke(); p = n; len += d; } if (Math.random() < .25) sound.pen(); if (len > 40) b.hidden = false; };
  c.onpointerup = c.onpointercancel = () => { p = null; };
  skip.onclick = () => { skip.onclick = null; onSign(el, false); };
  b.onclick = () => { b.onclick = null; b.hidden = skip.hidden = true; const s = document.createElement('div'), n = new Date(); s.className = 'stamp'; s.innerHTML = `Delivered<small>${n.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${n.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</small>`; el.append(s); c.style.pointerEvents = 'none'; sound.stamp(); onSign(el, true); };
  return el;
}

// Small versions for the floor, three across in one square picture.
const S = 512, H = 338; export const atlas = document.createElement('canvas'); atlas.width = atlas.height = S * 3;
export const slot = i => [1 / 3, (i % 3) / 3, (i / 3 | 0) * H / (S * 3)];
export function paint() {
  const g = atlas.getContext('2d'); g.fillStyle = '#efe5d0'; g.fillRect(0, 0, S * 3, S * 3);
  TEXT.forEach((t, i) => {
    g.save(); g.translate(i % 3 * S, (i / 3 | 0) * H); g.beginPath(); g.rect(0, 0, S, H); g.clip(); g.fillStyle = '#d8412c'; g.fillRect(0, 0, S, 84); g.fillStyle = '#fff3dc'; g.fillRect(22, 34, 56, 4); g.beginPath(); g.arc(50, 38, 19, 0, Math.PI); g.fill(); g.font = '700 38px Print'; g.fillText('Sorry we', 100, 40); g.fillText('missed you', 100, 74);
    g.fillStyle = '#b3311f'; for (const y of [150, 196, 242]) g.fillRect(22, y, 250, 2); g.strokeStyle = '#b3311f'; g.lineWidth = 3; t.ticks.forEach(([x], k) => { g.strokeRect(300, 108 + k * 36, 20, 20); g.fillRect(332, 116 + k * 36, 130, 3); if (x) { g.save(); g.strokeStyle = '#1d3f96'; g.lineWidth = 5; g.beginPath(); g.moveTo(298, 106 + k * 36); g.lineTo(326, 132 + k * 36); g.moveTo(326, 104 + k * 36); g.lineTo(296, 134 + k * 36); g.stroke(); g.restore(); } });
    g.fillStyle = '#1d3f96'; g.font = '52px Biro'; g.fillText(t.item, 26, 144, 246); g.font = '36px Biro'; g.fillText(t.date, 26, 190, 246); g.fillText(t.time, 26, 236, 246); g.font = '38px Biro'; const w = t.note.split(' '); let l = '', y = 284; for (const q of w) { if (g.measureText(l + q).width > 460) { g.fillText(l, 26, y); y += 34; l = ''; } l += q + ' '; } g.fillText(l, 26, y); g.restore();
  }); return atlas;
}
