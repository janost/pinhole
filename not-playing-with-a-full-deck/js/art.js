// Draws the pack. Every card is printed from four plates, one per ink: red, gold, blue and black. The shaders decide what colour each
// ink is, so a card can be reprinted in other colours, or have its plates slip, without being drawn again.
// Card space is 716 wide and 1000 high with the origin in the middle and y pointing down.
export const W = 716, H = 1000, SUITS = { s: '♠', h: '♥', d: '♦', c: '♣' };
const { PI, sin, cos, min, max, round, hypot } = Math, TAU = PI * 2;

const PLATE = { paper: [0, 0, 0], red: [1, 0, 0], gold: [0, 1, 0], blue: [0, 0, 1], orange: [1, 1, 0], green: [0, 1, 1], violet: [1, 0, 1], brown: [1, 1, 1] };
/** 'red', or 'red.4' for a 40% tint. 'black' goes on the key plate. */
const inkOf = name => { const [n, t] = name.split('.'), k = t ? +('.' + t) : 1; return n === 'black' ? ['#000', k] : [`rgb(${PLATE[n].map(v => round(v * k * 255))})`, 0]; };

/** Three canvases that are always drawn on together: colour inks, black, and the relief (height, eyeball, gold leaf, outline). */
export class Plate {
  constructor(w, h, relief = false) {
    this.w = w; this.h = h; this.all = [0, 1, 2].slice(0, relief ? 3 : 2).map(() => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); });
    [this.c, this.k, this.r] = this.all; this.up = .1; this.leaf = 0;
  }
  clear(paper = true) { for (const x of this.all) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.w, this.h); if (x !== this.r) { x.fillStyle = '#000'; x.fillRect(0, 0, this.w, this.h); } const s = this.w / W; x.setTransform(s, 0, 0, s, this.w / 2, this.h / 2); x.lineJoin = 'round'; x.lineCap = 'round'; } this.up = .1; this.leaf = 0; return this; }
  each(f) { for (const x of this.all) f(x); return this; }
  in(f, clip) { this.each(x => { x.save(); if (clip) x.clip(clip); }); const { up, leaf } = this; f(); this.up = up; this.leaf = leaf; this.each(x => x.restore()); return this; }
  move(x, y, a = 0, sx = 1, sy = sx) { return this.each(c => { c.translate(x, y); if (a) c.rotate(a); if (sx !== 1 || sy !== 1) c.scale(sx, sy); }); }
  style(ink, d = 0) { const [c, k] = inkOf(ink); this.c.fillStyle = this.c.strokeStyle = c; this.k.fillStyle = this.k.strokeStyle = `rgb(${[0, 0, 0].fill(round(k * 255))})`; if (this.r) this.r.fillStyle = this.r.strokeStyle = `rgb(${round(max(0, this.up + d) * 255)},0,${this.leaf ? 255 : 0})`; }
  fill(p, ink, line = 0) { this.style(ink); this.each(x => x.fill(p)); if (line) this.line(p, line); return this; }
  line(p, w = 5, ink = 'black', d = -.035) { const l = this.leaf; this.leaf = 0; this.style(ink, d); this.leaf = l; this.each(x => { x.lineWidth = w; x.stroke(p); }); return this; }
  text(t, x, y, size, ink, font = 'Pasteboard') { this.style(ink); return this.each(c => { c.font = `${size}px ${font}, 'Abril Fatface', Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(t, x, y); }); }
  /** The four plates as one RGBA image: red, gold, blue, black. */
  plates(out = new Uint8Array(this.w * this.h * 4)) { const a = this.c.getImageData(0, 0, this.w, this.h).data, b = this.k.getImageData(0, 0, this.w, this.h).data; for (let i = 0; i < a.length; i += 4) { out[i] = a[i]; out[i + 1] = a[i + 1]; out[i + 2] = a[i + 2]; out[i + 3] = b[i]; } return out; }
  /** Height, eyeball, gold leaf, outline. */
  relief() {
    const soft = document.createElement('canvas'); soft.width = this.w; soft.height = this.h; const s = soft.getContext('2d'), k = this.w / W; s.filter = `blur(${7 * k}px)`; s.drawImage(this.r.canvas, 0, 0);
    const a = this.r.getImageData(0, 0, this.w, this.h).data, b = s.getImageData(0, 0, this.w, this.h).data, out = new Uint8Array(a.length);
    for (let i = 0; i < a.length; i += 4) { out[i] = a[i + 3] ? (a[i] * .45 + (b[i] || a[i]) * .55) : b[i]; out[i + 1] = a[i + 1]; out[i + 2] = a[i + 2]; out[i + 3] = a[i + 3]; } return out;
  }
}

const path = d => new Path2D(d), disc = (x, y, r, ry = r) => { const p = new Path2D(); p.ellipse(x, y, r, ry, 0, 0, TAU); return p; }, box = (x, y, w, h, r = 0) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };
const poly = (pts, close = true) => { const p = new Path2D(); pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); if (close) p.closePath(); return p; };
/** Mirrored left to right. */
const flip = p => { const q = new Path2D(); q.addPath(p, new DOMMatrix([-1, 0, 0, 1, 0, 0])); return q; };
const both = p => { const q = new Path2D(p); q.addPath(p, new DOMMatrix([-1, 0, 0, 1, 0, 0])); return q; };

// Pips fit a box from -50 to 50.
const PIP = {
  h: path('M0,48 C-14,26 -50,4 -50,-22 C-50,-40 -38,-50 -25,-50 C-11,-50 -3,-41 0,-29 C3,-41 11,-50 25,-50 C38,-50 50,-40 50,-22 C50,4 14,26 0,48Z'),
  d: path('M0,-52 C10,-32 24,-14 40,0 C24,14 10,32 0,52 C-10,32 -24,14 -40,0 C-24,-14 -10,-32 0,-52Z'),
  s: path('M0,-52 C12,-30 48,-10 48,15 C48,31 37,39 26,39 C15,39 7,33 4,23 C5,36 10,45 19,50 L-19,50 C-10,45 -5,36 -4,23 C-7,33 -15,39 -26,39 C-37,39 -48,31 -48,15 C-48,-10 -12,-30 0,-52Z'),
  c: path('M0,-51 C14,-51 24,-41 24,-28 C24,-20 20,-13 13,-6 C18,-9 23,-10 27,-10 C40,-10 50,0 50,13 C50,27 40,36 27,36 C16,36 7,30 4,20 C5,34 10,44 19,50 L-19,50 C-10,44 -5,34 -4,20 C-7,30 -16,36 -27,36 C-40,36 -50,27 -50,13 C-50,0 -40,-10 -27,-10 C-23,-10 -18,-9 -13,-6 C-20,-13 -24,-20 -24,-28 C-24,-41 -14,-51 0,-51Z'),
  duck: path('M-50,-4 C-44,4 -38,6 -30,4 C-24,2 -22,-4 -24,-12 C-30,-34 -14,-46 2,-44 C-0,-44 12,-44 17,-31 L36,-25 C40,-23 38,-17 34,-17 L17,-16 C16,-6 22,0 32,6 C46,16 42,38 20,42 L-14,42 C-38,42 -50,20 -50,-4Z')
};
const inkFor = s => s === 'h' || s === 'd' ? 'red' : 'black';
const pip = (P, s, x, y, size, ink = inkFor(s), turned = false, line = 0) => P.in(() => { P.move(x, y, turned ? PI : 0, size / 100); P.fill(PIP[s], ink, line * 100 / size); if (s === 'duck') { P.fill(disc(4, -29, 4), 'paper'); P.line(path('M-24,16 C-12,26 6,24 14,10'), 4, 'paper'); } });
const corners = (P, f) => { for (const a of [0, PI]) P.in(() => { P.move(0, 0, a); f(); }); };
const index = (P, rank, s) => corners(P, () => { const wide = rank.length > 1; P.in(() => { P.move(-301, -396, 0, wide ? .72 : 1, 1); P.text(rank, 0, 0, 82, inkFor(s)); }); pip(P, s, -301, -342, 54); });

/* patterns: each fills whatever it is clipped to */
const R = 270;
const pat = {
  stripes: (P, a, b, w = 22, turn = 0) => P.in(() => { P.move(0, -200, turn); P.fill(box(-600, -600, 1200, 1200), a); for (let x = -600; x < 600; x += w * 2) { P.fill(box(x, -600, w, 1200), b); P.line(path(`M${x},-600V600M${x + w},-600V600`), 2.4); } }),
  checks: (P, a, b, w = 30, turn = 0) => P.in(() => { P.move(0, -200, turn); P.fill(box(-600, -600, 1200, 1200), a); const q = new Path2D(); for (let i = -14; i < 14; i++) for (let j = -14; j < 14; j++) if ((i + j) & 1) q.rect(i * w, j * w, w, w); P.fill(q, b, 2); }),
  scales: (P, a, b, w = 34) => { P.fill(box(-300, -460, 600, 500), a); for (let j = Math.ceil(480 / (w * .62)); j >= -1; j--) { const y = -450 + j * w * .62; for (let i = -9; i < 9; i++) { const x = (i + (j & 1) * .5) * w; P.up += .012; P.fill(disc(x, y, w * .56, w * .72), (i + j * 2) % 3 ? a : b, 3); P.fill(disc(x, y + w * .3, w * .14, w * .22), b === 'paper' ? 'black' : b); P.up -= .012; } } },
  chevrons: (P, a, b, w = 24) => { P.fill(box(-300, -460, 600, 500), a); for (let j = -2; j < 26; j += 2) { const y = -460 + j * w, q = []; for (let x = -300; x <= 300; x += 30) q.push([x, y + (x / 30 & 1 ? w : 0)]); for (let x = 300; x >= -300; x -= 30) q.push([x, y + w + (x / 30 & 1 ? w : 0)]); P.fill(poly(q), b, 2.4); } },
  dots: (P, a, b, w = 32) => { P.fill(box(-300, -460, 600, 500), a); for (let j = 0; j < 20; j++) for (let i = -10; i < 10; i++) { const x = (i + (j & 1) * .5) * w, y = -450 + j * w * .86; P.fill(disc(x, y, w * .3), b, 2.4); P.fill(disc(x, y, w * .11), 'black'); } },
  pips: (P, a, b, s, w = 46) => { P.fill(box(-300, -460, 600, 500), a); for (let j = 0; j < 14; j++) for (let i = -7; i < 7; i++) pip(P, s, (i + (j & 1) * .5) * w, -450 + j * w * .8, w * .62, b, false, 2); },
  eyes: (P, a, b, w = 62) => { P.fill(box(-300, -460, 600, 500), a); for (let j = 0; j < 18; j++) for (let i = -6; i < 6; i++) { const x = (i + (j & 1) * .5) * w, y = -450 + j * w * .44; P.fill(path(`M${x - w * .42},${y} Q${x},${y - w * .42} ${x + w * .42},${y} Q${x},${y + w * .42} ${x - w * .42},${y}Z`), 'paper', 3); P.fill(disc(x, y, w * .16), b, 2.4); P.fill(disc(x, y, w * .07), 'black'); } },
  waves: (P, a, b, w = 26) => { P.fill(box(-300, -460, 600, 500), a); for (let j = 0; j < 22; j++) { let d = ''; for (let x = -300; x <= 300; x += 12) d += (d ? 'L' : 'M') + x + ',' + (-460 + j * w + 9 * sin(x / 21 + (j & 1) * 1.6)); P.line(path(d), w * .5 + 4, 'black'); P.line(path(d), w * .5, j % 3 ? b : 'paper'); } },
  diamonds: (P, a, b, w = 44) => { P.fill(box(-300, -460, 600, 500), a); for (let j = 0; j < 18; j++) for (let i = -8; i < 8; i++) { const x = i * w, y = -450 + j * w * 1.3; if ((i + j) & 1) continue; P.fill(poly([[x, y - w * 1.3], [x + w, y], [x, y + w * 1.3], [x - w, y]]), b, 2.4); P.fill(disc(x, y, w * .16), 'paper', 2); } },
  rings: (P, a, b, w = 15, x = 0, y = -120) => { for (let r = 32; r > 0; r--) P.fill(disc(x, y, r * w), r % 2 ? a : b, 2.4); }
};
const weave = (P, clip, [name, ...args], line = 6) => { P.in(() => pat[name](P, ...args), clip); P.line(clip, line); };

/** A curl of hair: a disc with a spiral cut in it. */
const curl = (P, x, y, r, dir, ink, thin = 1) => { P.fill(disc(x, y, r), ink, 4.5 * thin); let d = ''; for (let a = 0; a < 11; a += .35) d += (d ? 'L' : 'M') + (x + dir * cos(a) * r * (.86 - a * .072)).toFixed(1) + ',' + (y + sin(a) * r * (.86 - a * .072)).toFixed(1); P.line(path(d), 3.2 * thin); };
const strand = (P, d, n, dx, dy = 0, w = 2.6) => { for (let i = 0; i < n; i++) P.in(() => { P.move(dx * i, dy * i); P.line(path(d), w); }); };

/* the court. x from -240 to 240, y from -425 at the top of the frame down to 0 at the waist */
export const EYES = { K: [27, 265, 19, 12.5], Q: [27, 261, 21, 14], J: [27, 263, 19, 13.5], '*': [28, 262, 21, 15] };   // centre x, centre y above the waist, half width, half height
const FACE = path('M-60,-306 C-66,-250 -58,-206 0,-180 C58,-206 66,-250 60,-306 C46,-342 -46,-342 -60,-306Z');
const TORSO = path('M-58,-176 C-120,-172 -196,-146 -226,-78 C-236,-52 -240,-26 -240,0 L240,0 C240,-26 236,-52 226,-78 C196,-146 120,-172 58,-176 Q0,-150 -58,-176Z');
const LEFT = path('M-46,-168 C-120,-172 -196,-146 -226,-78 C-236,-52 -240,-26 -240,0 L-46,0Z'), RIGHT = flip(LEFT), STOLE = path('M-46,-172 L46,-172 L54,0 L-54,0Z');

const LOOK = {
  Kh: { a: ['scales', 'red', 'gold'], b: ['stripes', 'blue', 'paper', 20, .5], c: ['pips', 'gold', 'red', 'h', 44], hair: 'gold', cap: 'red', crown: 'gold', band: 'blue', collar: 'paper' },
  Ks: { a: ['eyes', 'blue', 'red'], b: ['chevrons', 'gold', 'red'], c: ['checks', 'paper', 'black', 27], hair: 'blue.4', cap: 'blue', crown: 'gold', band: 'red', collar: 'paper' },
  Kd: { a: ['diamonds', 'orange', 'gold'], b: ['waves', 'blue', 'green'], c: ['dots', 'red', 'gold', 30], hair: 'orange', cap: 'green', crown: 'gold', band: 'red', collar: 'paper' },
  Kc: { a: ['checks', 'green', 'gold', 32, .785], b: ['scales', 'violet', 'red'], c: ['stripes', 'gold', 'black', 9], hair: 'black.55', cap: 'violet', crown: 'gold', band: 'blue', collar: 'paper' },
  Qh: { a: ['pips', 'paper', 'red', 'h', 50], b: ['waves', 'red', 'gold'], c: ['scales', 'gold', 'blue', 27], hair: 'gold', cap: 'blue', crown: 'gold', band: 'red', collar: 'red' },
  Qs: { a: ['stripes', 'black.75', 'violet', 22, -.45], b: ['eyes', 'gold', 'blue'], c: ['chevrons', 'red', 'paper', 20], hair: 'black.8', cap: 'red', crown: 'gold', band: 'blue', collar: 'gold' },
  Qd: { a: ['checks', 'red', 'paper', 30, .4], b: ['diamonds', 'blue', 'gold', 36], c: ['dots', 'gold', 'red', 26], hair: 'orange', cap: 'green', crown: 'gold', band: 'red', collar: 'blue' },
  Qc: { a: ['scales', 'green', 'gold', 40], b: ['stripes', 'red', 'orange', 16, .7], c: ['pips', 'paper', 'black', 'c', 40], hair: 'red', cap: 'blue', crown: 'gold', band: 'green', collar: 'gold' },
  Jh: { a: ['stripes', 'red', 'gold', 24, .6], b: ['stripes', 'gold', 'blue', 24, -.6], c: ['dots', 'paper', 'red', 30], hair: 'gold', cap: 'red', crown: 'gold', band: 'blue', collar: 'blue' },
  Js: { a: ['diamonds', 'violet', 'blue', 38], b: ['checks', 'red', 'black', 28], c: ['waves', 'gold', 'red', 22], hair: 'black.7', cap: 'violet', crown: 'gold', band: 'gold', collar: 'paper' },
  Jd: { a: ['chevrons', 'blue', 'orange', 20], b: ['dots', 'green', 'gold', 40], c: ['checks', 'red', 'gold', 18], hair: 'orange', cap: 'blue', crown: 'gold', band: 'red', collar: 'gold' },
  Jc: { a: ['waves', 'gold', 'green'], b: ['diamonds', 'red', 'orange', 40], c: ['stripes', 'paper', 'blue', 9], hair: 'gold', cap: 'green', crown: 'gold', band: 'red', collar: 'red' },
  '**': { a: ['diamonds', 'red', 'gold', 40], b: ['diamonds', 'blue', 'violet', 40], c: ['dots', 'gold', 'red', 27], hair: 'orange', cap: 'red', crown: 'gold', band: 'gold', collar: 'paper' }
};

const face = (P, rank, L) => {
  const [ex, ey, ew, eh] = EYES[rank]; P.up = .56; P.fill(path('M-26,-200 L26,-200 L30,-150 Q0,-132 -30,-150Z'), 'paper', 5); strand(P, 'M-20,-176 Q0,-162 20,-176', 2, 0, 9, 2.4);
  P.up = .66; P.fill(FACE, 'paper', 6);
  if (P.r) { const g = P.r.createRadialGradient(0, -246, 6, 0, -252, 86); g.addColorStop(0, 'rgba(70,0,0,1)'); g.addColorStop(.35, 'rgba(38,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,1)'); P.r.save(); P.r.clip(FACE); P.r.globalCompositeOperation = 'lighter'; P.r.fillStyle = g; P.r.fillRect(-100, -350, 200, 200); P.r.restore(); }
  P.up = .72;
  for (const s of [-1, 1]) {
    P.fill(disc(s * 41, -224, rank === 'K' ? 11 : 13), 'red.45');   // rouge
    const x = s * ex, eye = path(`M${x - s * ew},${-ey + 2} Q${x - s * 4},${-ey - eh * 1.5} ${x + s * ew},${-ey - 1} Q${x + s * 2},${-ey + eh * 1.35} ${x - s * ew},${-ey + 2}Z`);
    P.fill(eye, 'paper'); if (P.r) { P.r.fillStyle = `rgb(${round(.76 * 255)},255,0)`; P.r.fill(eye); }
    P.line(path(`M${x - s * ew},${-ey + 2} Q${x + s * 2},${-ey + eh * 1.35} ${x + s * ew},${-ey - 1}`), 2.6); P.line(path(`M${x - s * (ew + 2)},${-ey + 3} Q${x - s * 4},${-ey - eh * 1.55} ${x + s * (ew + 5)},${-ey - 3}`), 5.4);
    P.line(path(`M${x - s * ew * .7},${-ey - eh * 1.55} Q${x},${-ey - eh * 2.05} ${x + s * ew},${-ey - eh * 1.1}`), 2.4);   // the lid
    if (rank === 'Q' || rank === '*') for (const [a, b] of [[.72, 9], [.98, 10], [.4, 8]]) P.line(path(`M${x + s * ew * a},${-ey - eh * (1.15 - a * .9)} l${s * b * .8},${-b * .75}`), 2.6);
    P.line(path(`M${x - s * ew * 1.15},${-ey - 21} Q${x + s * 2},${-ey - 38} ${x + s * ew * 1.55},${-ey - 20}`), rank === 'K' ? 7.5 : 5);
  }
  P.line(path('M-9,-280 Q-6,-262 -10,-240 Q-17,-226 -6,-225 Q0,-219 6,-225 Q17,-226 10,-240'), 4);
  if (rank === 'Q') { P.fill(path('M-15,-207 Q-7,-216 0,-210 Q7,-216 15,-207 Q0,-192 -15,-207Z'), 'red', 2.6); P.line(path('M-13,-206 Q0,-202 13,-206'), 2.4); P.fill(disc(33, -205, 3), 'black'); }
  else if (rank === 'J') { P.fill(path('M-15,-205 Q-6,-211 0,-207 Q6,-211 15,-205 Q0,-195 -15,-205Z'), 'red', 2.4); P.line(path('M-1,-216 C-10,-213 -20,-216 -27,-223 M1,-216 C10,-213 20,-216 27,-223'), 4.5); }
  else if (rank === '*') { P.fill(path('M-36,-219 Q0,-206 36,-219 Q26,-190 0,-188 Q-26,-190 -36,-219Z'), 'red', 4.5); P.fill(path('M-30,-214 Q0,-203 30,-214 L26,-206 Q0,-196 -26,-206Z'), 'paper', 2.4); strand(P, 'M-20,-212 l1,8', 6, 8, .2, 2); P.line(path('M-42,-225 Q-36,-222 -34,-216 M42,-225 Q36,-222 34,-216'), 3.5); }
};

const pearls = (P, d, n, r, ink) => { const el = document.createElementNS('http://www.w3.org/2000/svg', 'path'); el.setAttribute('d', d); const l = el.getTotalLength(); for (let i = 0; i <= n; i++) { const { x, y } = el.getPointAtLength(l * i / n); P.fill(disc(x, y, r), typeof ink === 'string' ? ink : ink[i % ink.length], 3); } };
const fist = (P, x, y, s = 1, cuff = 'red') => P.in(() => { P.move(x, y, 0, s, 1); P.up = .74; P.fill(path('M-34,26 L-40,70 L34,74 L32,28Z'), cuff, 5); P.line(path('M-36,42 L33,46'), 3); P.up = .8; P.fill(path('M-30,30 C-38,6 -32,-26 -8,-29 C16,-32 32,-20 31,4 C31,20 28,30 24,34Z'), 'paper', 5); P.line(path('M-27,-9 Q-6,-17 14,-12 M-31,6 Q-8,-2 16,3 M-30,20 Q-8,13 14,17'), 3.4); P.fill(path('M8,-30 C26,-32 36,-16 26,-6 C18,2 8,-6 10,-14Z'), 'paper', 4); });

function crown(P, L, suit) {
  P.up = .62; P.fill(path('M-62,-330 C-78,-392 -30,-404 0,-404 C30,-404 78,-392 62,-330Z'), L.cap, 5); strand(P, 'M-34,-332 Q-46,-372 -20,-398', 3, 26, 0, 3);
  P.up = .74; P.leaf = 1; const q = path('M-76,-322 L-92,-402 L-58,-366 L-40,-418 L-18,-370 L0,-426 L18,-370 L40,-418 L58,-366 L92,-402 L76,-322 Q0,-344 -76,-322Z'); P.fill(q, L.crown, 6);
  for (const [x, y] of [[-92, -404], [-40, -419], [0, -424], [40, -419], [92, -404]]) P.fill(disc(x, y, 9), L.crown, 4); P.leaf = 0;
  P.up = .8; P.fill(path('M-78,-326 Q0,-350 78,-326 L75,-302 Q0,-326 -75,-302Z'), L.band, 5); for (const x of [-52, -26, 0, 26, 52]) { const y = -329 + x * x / 340 + 4; x % 52 ? P.fill(disc(x, y + 2, 7), 'gold', 3) : x ? P.fill(poly([[x, y - 8], [x + 9, y + 2], [x, y + 12], [x - 9, y + 2]]), 'red', 3) : pip(P, suit, 0, y + 1, 21, 'paper', false, 3); }
}

/** The top half of a court card. The other half is this one again, turned round. */
export function half(P, rank, suit) {
  const L = LOOK[rank + suit], s = suit === '*' ? 'h' : suit;
  if (rank === 'Q') {   // a veil and long hair behind everything
    P.up = .2; P.fill(path('M0,-398 C-96,-404 -132,-330 -126,-262 C-122,-210 -150,-180 -176,-120 L176,-120 C150,-180 122,-210 126,-262 C132,-330 96,-404 0,-398Z'), L.cap, 6); for (const k of [.9, .8]) P.in(() => { P.move(0, -262, 0, k, k); P.line(path('M0,-136 C-96,-142 -132,-68 -126,0 C-122,52 -150,82 -176,142'), 3); P.line(path('M0,-136 C96,-142 132,-68 126,0 C122,52 150,82 176,142'), 3); });
    P.up = .34; for (const f of [p => p, flip]) { const lock = f(path('M-6,-338 C-70,-344 -96,-300 -88,-250 C-82,-214 -112,-200 -108,-168 C-104,-138 -74,-132 -60,-152 C-50,-170 -62,-200 -56,-236Z')); P.fill(lock, L.hair, 5); P.in(() => { for (let i = 1; i < 7; i++) P.line(f(path(`M${-6 - i * 2},-336 C${-70 + i * 6},${-342 + i * 5} ${-96 + i * 6},-300 ${-88 + i * 6},-250 C${-82 + i * 5},-214 ${-112 + i * 9},-200 ${-108 + i * 8},-150`)), 2.6); }, lock); }
  }
  if (rank === 'J') { P.up = .34; for (const f of [p => p, flip]) { const lock = f(path('M-30,-342 C-88,-340 -104,-290 -98,-240 C-96,-216 -100,-204 -96,-196 L-46,-196 L-46,-330Z')); P.fill(lock, L.hair, 5); P.in(() => { for (let i = 1; i < 8; i++) P.line(f(path(`M${-34},-342 C${-88 + i * 6},-338 ${-104 + i * 7},-290 ${-98 + i * 7},-196`)), 2.6); }, lock); } for (const d of [-1, 1]) { curl(P, d * 88, -190, 25, d, L.hair); curl(P, d * 56, -182, 17, d, L.hair); } }
  if (rank === 'K') { P.up = .3; for (const d of [-1, 1]) for (const [x, y, r] of [[78, -298, 24], [90, -258, 27], [84, -214, 24], [66, -184, 18]]) curl(P, d * x, y, r, d, L.hair); }
  if (rank === '*') { P.up = .3; for (const d of [-1, 1]) for (const [x, y, r] of [[72, -290, 20], [80, -256, 22], [72, -222, 19]]) curl(P, d * x, y, r, d, L.hair); }

  P.up = .36; P.fill(TORSO, 'paper', 6); weave(P, LEFT, L.a); weave(P, RIGHT, L.b); P.up = .44; weave(P, STOLE, L.c); P.leaf = 1; for (const x of [-1, 1]) P.line(path(`M${x * 50},-168 L${x * 54},0`), 11, 'black'), P.line(path(`M${x * 50},-168 L${x * 54},0`), 6, 'gold'); P.leaf = 0;
  P.up = .5;
  if (rank === '*') {   // a ruff
    for (let i = 0; i < 15; i++) { const a = PI * (i / 14), x = -cos(a) * 128, y = -178 + sin(a) * 60; P.fill(poly([[-cos(a) * 30, -182 + sin(a) * 14], [-cos(a - .1) * 128, -178 + sin(a - .1) * 58], [x * 1.12, y + 16 * sin(a) - 2], [-cos(a + .1) * 128, -178 + sin(a + .1) * 58]]), i & 1 ? 'gold' : 'red', 4); P.leaf = 1; P.fill(disc(x * 1.16, y + 20 * sin(a), 8), 'gold', 3); P.leaf = 0; }
  } else {
    const ring = path('M-92,-178 Q-128,-168 -152,-150 Q-96,-72 0,-68 Q96,-72 152,-150 Q128,-168 92,-178 Q60,-116 0,-112 Q-60,-116 -92,-178Z'); P.fill(ring, L.collar, 5);
    if (L.collar === 'paper') P.in(() => { for (const [n, wide, y0, y1] of [[6, 98, -152, -98], [7, 122, -156, -82]]) for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, x = u * wide, y = y0 + (y1 - y0) * (1 - u * u) - 6; P.fill(path(`M${x},${y} q-6,13 0,16 q6,-3 0,-16Z M${x - 5},${y + 6} l-3,9 l5,-4Z M${x + 5},${y + 6} l3,9 l-5,-4Z`), 'black'); } }, ring);
    else P.in(() => { for (let i = 0; i < 30; i++) { const x = -145 + i * 10; P.line(path(`M${x * .62},-180 L${x * 1.1},-60`), 2.6); } }, ring);
    P.leaf = 1; pearls(P, rank === 'Q' ? 'M-34,-158 Q0,-122 34,-158' : 'M-78,-160 Q-50,-100 0,-96 Q50,-100 78,-160', rank === 'Q' ? 11 : 16, rank === 'Q' ? 6 : 8, rank === 'Q' ? 'paper' : ['gold', L.band]); P.leaf = 0; P.up = .6; if (rank !== 'Q') { P.fill(disc(0, -78, 24), 'gold', 5); pip(P, s, 0, -78, 28, inkFor(s) === 'red' ? 'red' : 'black'); } else { P.fill(disc(0, -128, 13), 'gold', 4); P.fill(disc(0, -128, 6), 'red', 2); }
  }
  face(P, rank, L);
  if (rank === 'K') {
    const beard = path('M-59,-244 C-72,-190 -56,-132 0,-104 C56,-132 72,-190 59,-244 C50,-214 30,-206 0,-208 C-30,-206 -50,-214 -59,-244Z'); P.up = .74; P.in(() => { P.fill(box(-90, -260, 180, 170), L.hair); for (let j = 0; j < 9; j++) for (let i = -5; i < 6; i++) curl(P, (i + (j & 1) * .5) * 25, -112 - j * 18, 14, i < 0 ? -1 : 1, L.hair, .55); }, beard); P.line(beard, 5);
    P.up = .8; for (const f of [p => p, flip]) P.fill(f(path('M0,-218 C-14,-226 -30,-218 -42,-208 C-50,-202 -58,-208 -54,-216 C-66,-210 -58,-190 -42,-192 C-22,-194 -8,-204 0,-212Z')), L.hair, 4); P.fill(path('M-13,-203 Q0,-208 13,-203 Q0,-191 -13,-203Z'), 'red', 3);
  }
  if (rank === 'K') crown(P, L, s);
  if (rank === 'Q') {
    P.up = .74; P.leaf = 1; P.fill(path('M-60,-338 C-84,-364 -74,-392 -60,-392 C-52,-392 -50,-380 -38,-374 C-34,-398 -16,-424 0,-424 C16,-424 34,-398 38,-374 C50,-380 52,-392 60,-392 C74,-392 84,-364 60,-338 Q0,-362 -60,-338Z'), L.crown, 5); P.leaf = 0; pip(P, s, 0, -385, 34, inkFor(s), false, 3); for (const x of [-52, 52]) P.fill(disc(x, -366, 7), 'red', 3);
    P.up = .8; P.fill(path('M-64,-342 Q0,-366 64,-342 L62,-324 Q0,-348 -62,-324Z'), L.band, 4.5); P.leaf = 1; pearls(P, 'M-54,-334 Q0,-356 54,-334', 8, 5.4, 'paper'); for (const x of [-68, 68]) { P.fill(disc(x, -222, 7), 'gold', 3); P.fill(path(`M${x},-214 q-9,18 0,22 q9,-4 0,-22Z`), 'blue', 3); } P.leaf = 0;
    const [fx, fy] = [-172, -226]; P.up = .56; P.line(path(`M-150,-66 C-164,-130 -160,-170 ${fx},${fy}`), 11); P.line(path(`M-150,-66 C-164,-130 -160,-170 ${fx},${fy}`), 6, 'green'); P.fill(path('M-160,-140 C-190,-150 -204,-134 -210,-116 C-190,-110 -170,-118 -158,-130Z'), 'green', 4); P.up = .72;
    for (let r = 2; r--;) for (let i = 0; i < 8; i++) P.in(() => { P.move(fx, fy, i * TAU / 8 + r * .39); P.fill(path(r ? 'M0,0 C-22,-16 -20,-50 0,-54 C20,-50 22,-16 0,0Z' : 'M0,0 C-13,-10 -13,-32 0,-34 C13,-32 13,-10 0,0Z'), r ? (s === 'h' || s === 'd' ? 'red' : 'violet') : 'paper', 3.6); }); P.up = .8; P.fill(disc(fx, fy, 13), 'gold', 4); fist(P, -146, -62, .9, L.band);
  }
  if (rank === 'J') {
    P.up = .78; P.fill(path('M50,-364 C110,-420 190,-424 214,-372 C196,-392 170,-384 158,-364 C178,-370 190,-356 186,-344 C160,-352 110,-350 62,-334Z'), 'paper', 5); P.line(path('M60,-346 C110,-384 170,-396 206,-378'), 3.4); for (let i = 0; i < 9; i++) P.line(path(`M${84 + i * 12},${-362 - i * 3} q10,-10 ${14},${-20 + i} M${84 + i * 12},${-360 - i * 3} q14,2 18,${10 + i * .4}`), 2.4);
    P.up = .74; P.fill(path('M-82,-318 C-116,-372 -58,-418 8,-412 C70,-408 104,-372 84,-318 Q0,-350 -82,-318Z'), L.cap, 6); P.in(() => { for (let i = -4; i < 5; i++) P.line(path(`M${i * 9},-410 C${i * 26},-390 ${i * 26},-350 ${i * 19},-326`), 3); }, path('M-82,-318 C-116,-372 -58,-418 8,-412 C70,-408 104,-372 84,-318 Q0,-350 -82,-318Z')); P.up = .82; P.fill(path('M-86,-324 Q0,-358 86,-324 L82,-302 Q0,-334 -82,-302Z'), L.band, 5); P.leaf = 1; pearls(P, 'M-72,-316 Q0,-346 72,-316', 10, 5.4, 'gold'); P.fill(disc(62, -336, 14), 'gold', 4); P.leaf = 0; P.fill(disc(62, -336, 6), 'red', 2.4);
    P.up = .56; P.line(path('M-166,0 L-176,-250'), 17); P.line(path('M-166,0 L-176,-250'), 10, 'gold'); P.line(path('M-171,-120 L-176,-250'), 2.4); P.up = .76; pip(P, s, -178, -278, 84, inkFor(s) === 'red' ? 'red' : 'blue', false, 5); pip(P, s, -178, -278, 42, 'gold', false, 4); fist(P, -168, -70, .95, L.band);
  }
  if (rank === 'K') { P.up = .6; P.leaf = 1; const blade = path('M160,-96 L156,-372 L174,-414 L192,-372 L188,-96Z'); P.fill(blade, 'blue.25', 5); P.line(path('M174,-104 L174,-396'), 3); P.up = .78; P.fill(path('M126,-104 Q174,-126 222,-104 L220,-86 Q174,-104 128,-86Z'), 'gold', 5); P.fill(disc(126, -96, 11), 'gold', 4); P.fill(disc(222, -96, 11), 'gold', 4); P.leaf = 0; fist(P, 172, -56, .95, L.band); }
  if (rank === '*') {
    P.up = .72; const horn = (d, ink, bx, by) => { P.fill(path(d), ink, 6); P.leaf = 1; P.up = .84; P.fill(disc(bx, by, 17), 'gold', 5); P.leaf = 0; P.up = .72; P.line(path(`M${bx - 9},${by + 3} H${bx + 9} M${bx},${by + 4} V${by + 13}`), 3.4); };
    horn('M-58,-318 C-72,-376 -120,-404 -168,-372 C-190,-356 -196,-318 -188,-292 C-176,-322 -150,-334 -128,-318 C-108,-302 -86,-296 -72,-300Z', 'red', -188, -282); horn('M58,-318 C72,-376 120,-404 168,-372 C190,-356 196,-318 188,-292 C176,-322 150,-334 128,-318 C108,-302 86,-296 72,-300Z', 'blue', 188, -282); horn('M-56,-322 C-50,-372 -34,-402 6,-420 C-2,-396 30,-372 56,-322 Q0,-346 -56,-322Z', 'gold', 10, -412);
    P.up = .8; P.fill(path('M-72,-326 Q0,-350 72,-326 L70,-304 Q0,-328 -70,-304Z'), 'violet', 5); for (let i = -3; i < 4; i++) P.fill(poly([[i * 19, -334 + i * i * 1.6], [i * 19 + 7, -324 + i * i * 1.6], [i * 19, -314 + i * i * 1.6], [i * 19 - 7, -324 + i * i * 1.6]]), 'gold', 2.4);
  }
  P.up = .62; P.leaf = 1; P.fill(box(-240, -17, 480, 34), 'gold', 5); P.leaf = 0; for (let x = -224; x <= 224; x += 32) P.fill(poly([[x, -13], [x + 13, 0], [x, 13], [x - 13, 0]]), (x / 32 + 7) & 1 ? 'red' : 'blue', 3);
}

const FRAME = box(-240, -425, 480, 850, 6);
function court(P, rank, suit) {
  const s = suit === '*' ? 'h' : suit, L = LOOK[rank + suit];
  P.in(() => { corners(P, () => { for (let i = -5; i < 31; i++) { const a = PI + (i + .5) * PI / 26; P.fill(poly([[0, -250], [cos(a - .03) * 700, -250 + sin(a - .03) * 700], [cos(a + .03) * 700, -250 + sin(a + .03) * 700]]), 'gold.55'); } }); }, FRAME);
  corners(P, () => { P.in(() => half(P, rank, suit), box(-240, -425, 480, 425)); if (suit !== '*') pip(P, s, -190, -372, 74, inkFor(s), false, 0); });
  P.line(FRAME, 5, 'blue'); P.line(box(-248, -433, 496, 866, 9), 2.4, 'blue');
}

const COL = 150, SPOT = { 1: [[0, 0]], 2: [[0, -1], [0, 1]], 3: [[0, -1], [0, 0], [0, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]] };
SPOT[5] = [...SPOT[4], [0, 0]]; SPOT[6] = [...SPOT[4], [-1, 0], [1, 0]]; SPOT[7] = [...SPOT[6], [0, -.5]]; SPOT[8] = [...SPOT[7], [0, .5]];
SPOT[9] = [-1, 1].flatMap(x => [-1, -1 / 3, 1 / 3, 1].map(y => [x, y])).concat([[0, 0]]); SPOT[10] = SPOT[9].slice(0, 8).concat([[0, -2 / 3], [0, 2 / 3]]);
function spots(P, n, suit) { for (const [x, y] of SPOT[n]) pip(P, suit, x * COL, y * 330, 158, undefined, y > 0); }

function ace(P, suit) {
  const ink = inkFor(suit), big = PIP[suit], size = suit === 's' ? 5.4 : 4.4;
  P.in(() => { P.move(0, 0, 0, size); P.fill(big, ink); });
  P.in(() => { P.each(x => { x.scale(size * .82, size * .82); x.clip(big); x.scale(1 / (size * .82), 1 / (size * .82)); }); for (let r = 13; r > 0; r--) { const n = 16, q = new Path2D(), y = suit === 'd' ? 0 : -14; for (let i = 0; i <= 160; i++) { const a = i / 160 * TAU, k = r * 21 * (1 + .1 * cos(a * n)); q[i ? 'lineTo' : 'moveTo'](cos(a) * k, y + sin(a) * k); } P.fill(q, r % 3 === 0 ? ink : r % 3 === 1 ? 'paper' : ink === 'red' ? 'gold' : 'blue', 2.4); } });
  const y = suit === 'd' ? 0 : -14; P.fill(path(`M-74,${y} Q0,${y - 74} 74,${y} Q0,${y + 74} -74,${y}Z`), 'paper', 6); P.fill(disc(0, y, 32), ink === 'red' ? 'blue' : 'red', 4); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; P.line(path(`M${cos(a) * 17},${y + sin(a) * 17} L${cos(a) * 29},${y + sin(a) * 29}`), 2.4); } P.fill(disc(0, y, 15), 'black'); P.fill(disc(6, y - 7, 5), 'paper');
}

/** The back that every card in the pack shares. */
function back(P) {
  const petal = (n, r, d, ink, line = 3) => { const q = new Path2D(); for (let i = 0; i <= 360; i++) { const a = i / 360 * TAU, k = r + d * cos(a * n); q[i ? 'lineTo' : 'moveTo'](cos(a) * k, sin(a) * k); } P.fill(q, ink, line); };
  P.fill(box(-326, -468, 652, 936, 30), 'red'); P.line(box(-312, -454, 624, 908, 22), 4, 'paper');
  P.in(() => {
    for (let j = -9; j <= 9; j++) for (let i = -6; i <= 6; i++) { const x = i * 56, y = j * 56 + (i & 1) * 28; P.in(() => { P.move(x, y); P.fill(poly([[0, -26], [26, 0], [0, 26], [-26, 0]]), (i + j) & 1 ? 'blue' : 'red'); P.line(poly([[0, -26], [26, 0], [0, 26], [-26, 0]]), 3.5, 'paper'); P.fill(disc(0, 0, 8), 'gold', 2); }); }
    for (const s of [-1, 1]) for (const x of [-1, 1]) P.in(() => { P.move(x * 292, s * 434); for (let r = 9; r > 0; r--) petal(12, r * 19, r * 2, ['red', 'paper', 'blue', 'gold'][r & 3], 2.6); });
    for (let r = 14; r > 0; r--) petal(18, r * 17.5, r * 1.3, ['red', 'paper', 'blue', 'gold', 'paper'][r % 5], 2.6);
    for (const s of [-1, 1]) P.in(() => { P.move(0, s * 318); for (let r = 7; r > 0; r--) petal(10, r * 16, r * 1.7, ['blue', 'paper', 'red', 'gold'][r & 3], 2.6); });
  }, box(-304, -446, 608, 892, 18));
  P.fill(path('M-88,0 Q0,-86 88,0 Q0,86 -88,0Z'), 'paper', 6); P.fill(disc(0, 0, 38), 'blue', 4); for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; P.line(path(`M${cos(a) * 20},${sin(a) * 20} L${cos(a) * 34},${sin(a) * 34}`), 2.6, 'gold'); } P.fill(disc(0, 0, 17), 'black'); P.fill(disc(-7, -8, 5.5), 'paper');
}

/** Draws one card. `id` is '7d', 'Qh', 'joker', 'ducks', 'back', or '=N' for a letter in black ('+N' in red). */
export function card(P, id) {
  P.clear(); if (id === 'back') return back(P);
  if (id === 'joker') { court(P, '*', '*'); return corners(P, () => [...'JOKER'].forEach((l, i) => P.text(l, -302, -404 + i * 56, 54, 'black'))); }
  if (id === 'ducks') { index(P, '4', 'duck'); for (const [x, y] of SPOT[4]) pip(P, 'duck', x * COL * .85, y * 300, 230, 'black', y > 0); return; }
  if (id[0] === '=' || id[0] === '+') { const ink = id[0] === '=' ? 'black' : 'red', g = id.slice(1); P.line(box(-300, -442, 600, 884, 26), 5, ink); P.line(box(-286, -428, 572, 856, 18), 2, ink); if (PIP[g]) return pip(P, g, 0, 0, 430, ink); const w = P.c.font = `600px Pasteboard`, m = P.c.measureText(g).width, k = min(1, 520 / m); P.in(() => { P.move(0, 212, 0, k, 1); P.text(g, 0, 0, 600, ink); }); return; }
  const s = id.at(-1), r = id.slice(0, -1); index(P, r, s); if ('KQJ'.includes(r)) court(P, r, s); else if (r === 'A') ace(P, s); else spots(P, +r, s);
}
/** A court figure cut out of its card, with its relief, for the ones in the sea. Drawn with both halves. */
export function figure(P, id) { P.clear(); const s = id.at(-1), r = id[0]; corners(P, () => half(P, r, s)); }
