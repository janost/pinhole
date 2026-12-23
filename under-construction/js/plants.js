// Everything in the meadow that is drawn once with a pencil: weeds, trees and other people's webs.
import { random, clamp, mix, smooth } from './gl.js';
import { write } from './hand.js';

const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

// Weeds, 6 cells of 256x512. Red is how solid the plant is, green how much sun comes through.
export function weeds() {
  const [c, g] = sheet(1536, 512), R = random(8);
  g.lineCap = 'round';
  const ink = (through, a = 1) => { g.strokeStyle = g.fillStyle = `rgba(255,${through * 255 | 0},0,${a})`; };
  const stalk = (pts, w0, w1) => {
    for (let i = 0; i < 40; i++) {
      const at = t => { const u = 1 - t; return [u * u * pts[0][0] + 2 * u * t * pts[1][0] + t * t * pts[2][0], u * u * pts[0][1] + 2 * u * t * pts[1][1] + t * t * pts[2][1]]; };
      g.lineWidth = w0 + (w1 - w0) * i / 40; g.beginPath(); g.moveTo(...at(i / 40)); g.lineTo(...at((i + 1) / 40)); g.stroke();
    }
  };
  const umbel = (x, y, r, tilt, n = 15) => {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + tilt + (i / (n - 1) - .5) * 2.3, l = r * (.86 + .14 * Math.cos((i / (n - 1) - .5) * 2.6)) * (.92 + R() * .12), ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l * .8;
      ink(.35); g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5, y + Math.sin(a) * l * .3, ex, ey); g.stroke();
      for (let k = 0; k < 9; k++) {
        const b = -Math.PI / 2 + tilt * .5 + (k / 8 - .5) * 2.4, m = r * .2, fx = ex + Math.cos(b) * m, fy = ey + Math.sin(b) * m * .8;
        ink(.6); g.lineWidth = .8; g.beginPath(); g.moveTo(ex, ey); g.lineTo(fx, fy); g.stroke();
        ink(.8); g.beginPath(); g.ellipse(fx, fy, 2.1, 1.5, b, 0, 7); g.fill();
      }
    }
  };
  const cell = (i, f) => { g.save(); g.beginPath(); g.rect(i * 256, 0, 256, 512); g.clip(); g.translate(i * 256 + 128, 512); f(); g.restore(); };
  cell(0, () => { // cow parsley
    ink(.2); stalk([[0, 0], [6, -200], [-4, -410]], 6, 3); umbel(-4, -410, 74, 0, 17);
    ink(.2); stalk([[3, -190], [30, -260], [62, -330]], 3.4, 2); umbel(62, -330, 46, .25, 13);
    ink(.2); stalk([[2, -250], [-26, -300], [-66, -346]], 3.2, 2); umbel(-66, -346, 38, -.3, 12);
    for (const [y, s] of [[-150, 1], [-95, -1]]) for (let k = 0; k < 16; k++) { ink(.6); g.lineWidth = 1.4; g.beginPath(); g.moveTo(s * k * 4.6, y - k * 3); g.lineTo(s * (k * 4.6 + 9 - k * .3), y - k * 3 - 13 + k * .6); g.moveTo(s * k * 4.6, y - k * 3); g.lineTo(s * (k * 4.6 + 13 - k * .4), y - k * 3 + 7); g.stroke(); }
  });
  cell(1, () => { // teasel
    const head = (x, y, w, h) => {
      ink(.25); g.beginPath(); g.ellipse(x, y, w * .8, h, 0, 0, 7); g.fill();
      for (let k = 0; k < 240; k++) { const a = R() * 6.28, q = .75 + R() * .3; ink(.75); g.lineWidth = .9; g.beginPath(); g.moveTo(x + Math.cos(a) * w * .7, y + Math.sin(a) * h * .92); g.lineTo(x + Math.cos(a) * w * (q + .42), y + Math.sin(a) * h * (q + .2) - 3); g.stroke(); }
      for (let k = 0; k < 9; k++) { const a = (k / 8 - .5) * 2.6; ink(.5); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y + h); g.quadraticCurveTo(x + Math.sin(a) * w * 2.4, y + h + 6, x + Math.sin(a) * w * 2.9, y + h * (.1 - Math.cos(a) * .5)); g.stroke(); }
    };
    ink(.1); stalk([[0, 0], [-6, -190], [2, -360]], 6, 4); head(2, -412, 22, 46);
    ink(.1); stalk([[-2, -170], [36, -230], [52, -300]], 3.6, 2.6); head(53, -328, 15, 30);
    ink(.1); stalk([[-2, -215], [-34, -250], [-50, -306]], 3.6, 2.6); head(-51, -330, 13, 25);
    for (const s of [-1, 1]) { ink(.55); g.beginPath(); g.moveTo(-3, -170); g.quadraticCurveTo(s * 40, -215, s * 74, -190); g.quadraticCurveTo(s * 36, -190, -3, -160); g.fill(); }
  });
  cell(2, () => { // thistle
    const head = (x, y, r, open) => {
      ink(.15); g.beginPath(); g.ellipse(x, y, r, r * 1.05, 0, 0, 7); g.fill();
      for (let k = 0; k < 40; k++) { const a = R() * 6.28; ink(.4); g.lineWidth = 1; g.beginPath(); g.moveTo(x + Math.cos(a) * r * .8, y + Math.sin(a) * r * .8); g.lineTo(x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35 - 2); g.stroke(); }
      for (let k = 0; k < 90; k++) { const a = -Math.PI / 2 + (R() - .5) * open, l = r * (1.6 + R() * .9); ink(.95, .8); g.lineWidth = .9; g.beginPath(); g.moveTo(x + Math.cos(a) * r * .5, y - r * .6); g.lineTo(x + Math.cos(a) * l * .8, y - r * .3 + Math.sin(a) * l); g.stroke(); }
    };
    ink(.15); stalk([[0, 0], [10, -200], [0, -390]], 7, 4); head(0, -404, 17, 1.5);
    ink(.15); stalk([[4, -210], [40, -260], [46, -330]], 4, 3); head(46, -342, 13, 2.4);
    ink(.15); stalk([[4, -160], [-44, -220], [-58, -286]], 4, 3); head(-59, -298, 13, 1.7);
    for (let k = 0; k < 9; k++) { const s = k % 2 ? 1 : -1, y = -60 - k * 34, l = 58 - k * 4; ink(.45); g.beginPath(); g.moveTo(4, y); for (let j = 0; j <= 6; j++) { const u = j / 6; g.lineTo(4 + s * l * u, y - 26 * u - (j % 2 ? 11 : 0) * (1 - u)); } for (let j = 6; j >= 0; j--) { const u = j / 6; g.lineTo(4 + s * l * u, y - 26 * u + 6 + (j % 2 ? 10 : 0) * (1 - u)); } g.fill(); }
  });
  cell(3, () => { // grass gone to seed
    for (let q = 0; q < 4; q++) {
      const lean = (q - 1.4) * 38, top = -330 - R() * 120; ink(.45); stalk([[q * 4 - 6, 0], [lean * .2, top * .6], [lean, top]], 2.6, 1);
      for (let k = 0; k < 70; k++) { const u = k / 70, y = top + u * 130, x = lean * (1 - u * .34), s = k % 2 ? 1 : -1, l = 7 + 20 * Math.sin(u * 2.9 + .2) * (.6 + R() * .5); ink(.85, .95); g.lineWidth = .8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * l, y - l * .5); g.stroke(); g.beginPath(); g.ellipse(x + s * l, y - l * .5, 3.6, 1.4, -.6 * s, 0, 7); g.fill(); }
    }
  });
  cell(4, () => { // dock
    ink(.1); stalk([[0, 0], [-8, -220], [10, -470]], 5, 2);
    for (let k = 0; k < 420; k++) { const u = R(), y = -180 - u * 286, w = (1 - u) * 26 + 6, x = 10 * u * u - 6 * (1 - u) + (R() - .5) * w * 1.7 * (.4 + .6 * Math.abs(Math.sin(y * .1))); ink(.35 + R() * .4); g.beginPath(); g.ellipse(x, y, 3.2, 2.4, R() * 3, 0, 7); g.fill(); }
    for (const s of [-1, 1]) { ink(.5); g.beginPath(); g.moveTo(-3, -90); g.bezierCurveTo(s * 30, -150, s * 70, -150, s * 100, -96); g.bezierCurveTo(s * 66, -120, s * 34, -100, -3, -78); g.fill(); }
  });
  cell(5, () => { // blades
    for (let k = 0; k < 15; k++) { const l = 200 + R() * 260, a = (R() - .5) * 150, w = 3 + R() * 3; ink(.75); g.beginPath(); g.moveTo(k * 3 - 24 - w, 0); g.quadraticCurveTo(a * .15, -l * .75, a, -l); g.quadraticCurveTo(a * .15 + w * 1.5, -l * .7, k * 3 - 24 + w, 0); g.fill(); }
  });
  return c;
}

// Hedgerow trees, 4 cells of 512x512.
export function trees() {
  const [c, g] = sheet(2048, 512);
  // half width and half height of the crown, height of its middle, how high the first limb leaves the trunk
  [[205, 158, 268, 110], [128, 200, 262, 90], [214, 122, 214, 84], [168, 172, 262, 104]].forEach(([rx, ry, cy, fork], q) => {
    const R = random(41 + q * 7), leaf = (x, y, z, a) => { const top = clamp((-y - cy) / ry * .5 + .5); g.fillStyle = `rgba(255,${40 + top * 95 + R() * 80 | 0},0,${a})`; g.beginPath(); g.ellipse(x, y, z, z * .62, R() * 3.1, 0, 7); g.fill(); };
    g.save(); g.beginPath(); g.rect(q * 512, 0, 512, 512); g.clip(); g.translate(q * 512 + 256, 512); g.lineCap = 'round';
    // a dome with bites out of it: bumps along the outline, big ones and small ones
    const bump = [0, 1, 2].map(() => R() * 6.28), edge = a => (1 + .10 * Math.sin(a * 5 + bump[0]) + .07 * Math.sin(a * 9 + bump[1]) + .05 * Math.sin(a * 17 + bump[2])) * (Math.sin(a) > 0 ? .80 : 1);
    const holes = []; for (let k = 0; k < 9; k++) { const a = R() * 6.28, r = .45 + R() * .5; holes.push([Math.cos(a) * r * rx, -cy + Math.sin(a) * r * ry * .9, 10 + R() * 22]); }
    const tips = [], limb = (x, y, a, l, w, d) => {
      const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l, k = R() * .5 - .25; g.strokeStyle = 'rgb(255,0,0)'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + k) * l * .5, y + Math.sin(a + k) * l * .5, ex, ey); g.stroke();
      if (d < 3) tips.push([ex, ey]); const dx = ex / rx, dy = (ey + cy) / ry; if (d > 0 && dx * dx + dy * dy < 1) for (let j = 0, n = 2 + (R() < .5); j < n; j++) limb(ex, ey, a + (R() - .5) * 1.5, l * (.68 + R() * .2), w * .62, d - 1);
    };
    g.fillStyle = 'rgb(255,0,0)'; g.beginPath(); g.moveTo(-22, 2); g.quadraticCurveTo(-10, -14, -10, -fork); g.lineTo(9, -fork); g.quadraticCurveTo(10, -14, 23, 2); g.fill();
    for (let k = 0; k < 6; k++) limb(0, -fork + 8 - k * 9, -Math.PI / 2 + (k - 2.5) * .42 + (R() - .5) * .2, 62 + R() * 30, 12 - k * .6, 5);
    for (const [x, y] of tips) for (let k = 0; k < 9; k++) { const a = R() * 6.28, d = Math.sqrt(R()) * 17; leaf(x + Math.cos(a) * d * 1.2, y + Math.sin(a) * d * .8, .9 + R() * 2, .5 + R() * .5); }
    for (let k = 0; k < 13000; k++) {
      const a = R() * 6.28, f = Math.pow(R(), .42), e = edge(a), x = Math.cos(a) * f * rx * e, y = -cy + Math.sin(a) * f * ry * e;
      if (noiseAt(x * .03 + q * 9, y * .038) < .20 + .20 * f * f || holes.some(([hx, hy, r]) => (x - hx) ** 2 + (y - hy) ** 2 < r * r * (.5 + R() * .7))) continue;
      leaf(x, y, .9 + R() * 1.9, .55 + R() * .45);
    }
    g.restore();
  });
  return c;
}
function noiseAt(x, y) {
  const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }, i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v);
}

// Webs belonging to other spiders, 16 cells of 512. Some of them have something to say. Red is silk, green is dew.
export const GREETINGS = ['hello', 'hej', 'ciao', 'hola', 'ahoj', 'salut', 'moin', 'szia', 'merhaba', 'privet', 'kia ora', 'bok'];
export const CELLS = 16;
export function webs() {
  const [c, g] = sheet(2048, 2048);
  for (let q = 0; q < CELLS; q++) {
    const R = random(100 + q), word = GREETINGS[q];
    g.save(); g.beginPath(); g.rect(q % 4 * 512, (q >> 2) * 512, 512, 512); g.clip(); g.translate(q % 4 * 512 + 256, (q >> 2) * 512 + 256);
    // straight frame threads between five to seven corners, each corner tied to something outside the picture
    const n = 22 + (R() * 7 | 0), spokes = [], m = 5 + (R() * 3 | 0), corner = []; for (let i = 0; i < m; i++) corner.push([(i + (R() - .5) * .5) / m * 6.283 + q, 205 + R() * 34]); corner.sort((a, b) => a[0] - b[0]);
    const rim = a => { let i = corner.findLastIndex(k => k[0] <= a); if (i < 0) { i = m - 1; a += 6.283; } const [a0, r0] = corner[i], [a1, r1] = i + 1 < m ? corner[i + 1] : [corner[0][0] + 6.283, corner[0][1]], t = (a - a0) / (a1 - a0); return r0 * r1 * Math.sin(a1 - a0) / (r0 * Math.sin(a - a0) + r1 * Math.sin(a1 - a)) * (1 - .22 * t * (1 - t)); };
    for (let i = 0; i < n; i++) { const a = corner[0][0] + (i + (i ? (R() - .5) * .35 : 0)) / n * 6.283; spokes.push([a, rim(a)]); }
    const at = (i, r) => { const [a, l] = spokes[(i + n) % n]; return [Math.cos(a) * l * r, Math.sin(a) * l * r]; };
    const thread = (p, d, w, dew) => {
      const mx = (p[0] + d[0]) / 2, my = (p[1] + d[1]) / 2, len = Math.hypot(d[0] - p[0], d[1] - p[1]), sag = dew * len * .09;
      g.strokeStyle = 'rgba(255,0,0,.55)'; g.lineWidth = w; g.beginPath(); g.moveTo(...p); g.quadraticCurveTo(mx, my + sag * 2, ...d); g.stroke();
      if (dew) for (let s = R() * 5; s < len; s += 3.4 + R() * 3.2) { const t = s / len, u = 1 - t, x = u * u * p[0] + 2 * u * t * mx + t * t * d[0], y = u * u * p[1] + 2 * u * t * (my + sag * 2) + t * t * d[1]; g.fillStyle = 'rgba(0,255,0,.9)'; g.beginPath(); g.arc(x, y, .55 + R() * R() * 1.7, 0, 7); g.fill(); }
    };
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) { thread([0, 0], at(i, 1), 1, 0); thread(at(i, 1), at(i + 1, 1), 1.4, .3); }
    corner.forEach(([a, l]) => thread([Math.cos(a) * l * .98, Math.sin(a) * l * .98], [Math.cos(a) * 280, Math.sin(a) * 280], 1.4, 0));
    const turns = 17;
    for (let k = 0; k < turns * n; k++) thread(at(k, .17 + .79 * k / (turns * n)), at(k + 1, .17 + .79 * (k + 1) / (turns * n)), .8, 1);
    for (let k = 0; k < 3 * n; k++) thread(at(k, .012 * k / n * 3 + .01), at(k + 1, .012 * k / n * 3 + .02), .9, 0);
    if (word) {
      const { strokes, width } = write(word), s = Math.min(330 / width, 78);
      for (const [w, a] of [[10, .3], [5, 1]]) { g.strokeStyle = `rgba(255,${a * 255 | 0},0,${a})`; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; for (const p of strokes) { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * s, -y * s + s * .6)); g.stroke(); } }
    } else { g.fillStyle = 'rgba(200,0,0,1)'; g.beginPath(); g.ellipse(0, 4, 6, 9, 0, 0, 7); g.fill(); }
    g.restore();
  }
  return c;
}
