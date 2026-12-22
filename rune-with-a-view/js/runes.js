// The 24 staves of the Elder Futhark as drivable strokes, the depot's fleet, and a Latin alphabet cut
// the way runes were: uprights and slants only, because a level stroke splits along the grain.
'use strict';

const RUNE_SIZE = 132; // metres from top to bottom on the ice

// [name, meaning, tonight's gritter, strokes]; stroke points are x,y pairs, y down, height 1.
const FUTHARK = [
  ['FEHU', 'CATTLE', 'A FEHU GOOD MEN', [[0, 1, 0, 0], [0, .34, .42, .04], [0, .66, .42, .34]]],
  ['URUZ', 'OX', 'URUZ TRULY', [[0, 1, 0, 0, .5, .3, .5, 1]]],
  ['THURISAZ', 'GIANT', 'THURISAZ GOOD AS IT GETS', [[0, 1, 0, 0], [0, .2, .4, .5, 0, .8]]],
  ['ANSUZ', 'GOD', 'ANSUZ ON A POSTCARD', [[0, 1, 0, 0, .42, .3], [0, .32, .42, .62]]],
  ['RAIDHO', 'RIDE', 'RAIDHO SILENCE', [[0, 1, 0, 0, .44, .25, 0, .5, .5, 1]]],
  ['KENAZ', 'TORCH', 'KENAZ MUSTARD', [[.5, .04, 0, .5, .5, .96]]],
  ['GEBO', 'GIFT', 'GEBO OR GO HOME', [[0, .08, .72, .92], [.72, .08, 0, .92]]],
  ['WUNJO', 'JOY', 'WUNJO UPON A TIME', [[0, 1, 0, 0, .42, .25, 0, .5]]],
  ['HAGALAZ', 'HAIL', 'HAGALAZ RESORT', [[0, 0, 0, 1], [.58, 1, .58, 0], [0, .34, .58, .66]]],
  ['NAUTHIZ', 'NEED', 'NAUTHIZ TIME', [[.28, 0, .28, 1], [0, .34, .56, .66]]],
  ['ISA', 'ICE', 'ISA NEWTON', [[0, 1, 0, 0]]],
  ['JERA', 'YEAR', 'JERA ATTRIC', [[.32, .1, 0, .36, .32, .62], [.36, .38, .68, .64, .36, .9]]],
  ['EIHWAZ', 'YEW', 'EIHWAZ HERE FIRST', [[0, .74, .28, 1, .28, 0, .56, .26]]],
  ['PERTHRO', 'LOT CUP', 'PERTHRO AND KINROSS', [[.56, 0, .28, .24, 0, 0, 0, 1, .28, .76, .56, 1]]],
  ['ALGIZ', 'ELK', 'ALGIZ MY COAT', [[.36, 1, .36, 0], [0, .04, .36, .44, .72, .04]]],
  ['SOWILO', 'SUN', 'SOWILO CAN YOU GO', [[.44, 0, 0, .34, .44, .66, 0, 1]]],
  ['TIWAZ', 'TYR', 'TIWAZ THE NIGHT BEFORE', [[.36, 1, .36, 0], [0, .32, .36, 0, .72, .32]]],
  ['BERKANO', 'BIRCH', 'EXIT, PURSUED BY A BERKANO', [[0, 1, 0, 0, .44, .25, 0, .5, .44, .75, 0, 1]]],
  ['EHWAZ', 'HORSE', 'EHWAZ NEVER HERE', [[0, 1, 0, 0, .36, .28, .72, 0, .72, 1]]],
  ['MANNAZ', 'HUMAN', 'MANNAZ MAKETH MAN', [[0, 1, 0, 0, .7, .44], [.7, 1, .7, 0, 0, .44]]],
  ['LAGUZ', 'LAKE', 'LAGUZ THAN LIFE', [[0, 1, 0, 0, .44, .32]]],
  ['INGWAZ', 'SEED', 'INGWAZ A CLOSE ONE', [[.38, .1, .76, .5, .38, .9, 0, .5, .38, .1]]],
  ['DAGAZ', 'DAY', 'DAGAZ ALL FOLKS', [[0, 1, 0, 0, .76, 1, .76, 0, 0, 1]]],
  ['OTHALA', 'HOME', 'OTHALA WAY HOME', [[0, 1, .64, .36, .32, .03, 0, .36, .64, 1]]],
].map(([name, meaning, truck, strokes], id) => {
  const lines = strokes.map((s) => { const p = []; for (let i = 0; i < s.length; i += 2) p.push([s[i], s[i + 1]]); return p; });
  const w = Math.max(...lines.flat().map((p) => p[0]));
  return { id, name, meaning, truck, lines, w };
});

// Rune strokes in metres on the ice of the current side, top of the rune at -z.
function runePaths(r) {
  return r.lines.map((l) => l.map(([x, y]) => [(x - r.w / 2) * RUNE_SIZE, (y - .5) * RUNE_SIZE]));
}

/* ---- lettering: polylines on a 6-high cell, "advance;x,y x,y|x,y ..." ---- */
const LETTERS = {};
`A 4;0,6 2,0 4,6|.9,3.5 3.3,4.4
B 2.8;0,0 0,6|0,0 2.6,1.6 0,3 2.8,4.5 0,6
C 2.8;2.8,.2 0,3 2.8,5.8
D 3;0,0 0,6|0,0 3,3 0,6
E 2.6;2.6,1 0,0 0,6 2.6,5|0,2.6 2.2,3.4
F 2.6;2.6,1 0,0 0,6|0,2.6 2.2,3.4
G 3.2;3,1 1.4,0 0,2 0,4 1.5,6 3.1,4.7 3.1,3.3 1.7,2.7
H 3;0,0 0,6|3,0 3,6|0,2.5 3,3.5
I 0;0,0 0,6
J 2.2;2.2,0 2.2,4.6 1.1,6 0,4.9
K 2.8;0,0 0,6|2.8,0 0,3.3 2.8,6
L 2.5;0,0 0,6 2.5,5
M 4;0,6 0,0 2,2.7 4,0 4,6
N 3;0,6 0,0 3,6 3,0
O 3.6;1.8,0 3.6,3 1.8,6 0,3 1.8,0
P 2.7;0,6 0,0 2.7,1.7 0,3.4
Q 3.8;1.8,0 3.6,3 1.8,6 0,3 1.8,0|2.2,3.9 3.8,6
R 2.8;0,6 0,0 2.7,1.6 0,3.2 2.8,6
S 2.6;2.6,.3 0,2 2.6,4 0,5.8
T 3.6;0,1.2 1.8,0 3.6,1.2|1.8,0 1.8,6
U 3;0,0 0,4.5 1.5,6 3,4.5 3,0
V 3.6;0,0 1.8,6 3.6,0
W 4.8;0,0 1.2,6 2.4,2 3.6,6 4.8,0
X 3.3;0,0 3.3,6|3.3,0 0,6
Y 3.4;0,0 1.7,2.8 3.4,0|1.7,2.8 1.7,6
Z 3;0,1 3,0 0,6 3,5
, .4;.5,5.3 0,6.9
. .2;0,5.5 .2,6
' .4;.4,0 0,1.4
- 1.6;0,3.4 1.6,2.8
: .2;0,1.8 .2,2.3|0,4.6 .2,5.1`.split('\n').forEach((l) => {
  const c = l[0], [adv, body] = l.slice(2).split(';');
  LETTERS[c] = { w: +adv, l: body.split('|').map((s) => s.split(' ').map((p) => p.split(',').map(Number))) };
});
LETTERS[' '] = { w: 1.1, l: [] };

// Lays a string out as polylines; returns { lines, w } in cell units (height 6).
function layoutText(str, track = 1.55) {
  const lines = []; let x = 0;
  for (const ch of str) {
    const g = LETTERS[ch] || LETTERS[' '];
    for (const l of g.l) lines.push(l.map(([a, b]) => [a + x, b]));
    x += g.w + track;
  }
  return { lines, w: x - track };
}

// SVG of a string, each stroke cut in turn by a CSS animation.
function svgText(str, h, weight = .62) {
  const { lines, w } = layoutText(str), m = weight;
  const k = h / 6, paths = lines.map((l, i) => {
    const d = 'M' + l.map((p) => p.map((v) => +v.toFixed(2)).join(' ')).join('L');
    return `<path d="${d}" pathLength="1" style="--i:${i}"/>`;
  }).join('');
  return `<svg role="img" aria-label="${str}" width="${((w + 2 * m) * k).toFixed(1)}" height="${((7.2 + 2 * m) * k).toFixed(1)}" viewBox="${-m} ${-m} ${w + 2 * m} ${7.2 + 2 * m}" style="--n:${lines.length}" stroke-width="${weight}">${paths}</svg>`;
}

function strokeText(ctx, str, cx, cy, maxW, h, weight = .8, track = 1.6) {
  const { lines, w } = layoutText(str, track);
  const k = Math.min(h / 6, maxW / (w + 1));
  ctx.save(); ctx.translate(cx - w * k / 2, cy - 3 * k); ctx.scale(k, k);
  ctx.lineWidth = weight; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  for (const l of lines) { ctx.beginPath(); l.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.stroke(); }
  ctx.restore();
}

// One canvas holds everything painted on objects: 0-128 name plate, 128-192 LED board, 512-1024 stone runes.
const atlas = document.createElement('canvas');
atlas.width = atlas.height = 1024;
function paintAtlas(name, led) {
  const c = atlas.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 192); c.strokeStyle = '#fff';
  strokeText(c, name, 512, 64, 940, 74, .95, 1.7);
  strokeText(c, led, 170, 160, 310, 42, 1.0, 1.9);
  if (atlas.carved) return;
  atlas.carved = true; c.fillRect(0, 192, 1024, 832);
  for (const r of FUTHARK) {
    const cx = (r.id % 8) * 128 + 64, cy = 512 + Math.floor(r.id / 8) * 170.67 + 85, s = 128;
    c.lineWidth = 11; c.lineJoin = 'miter';
    for (const l of r.lines) { c.beginPath(); l.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](cx + (x - r.w / 2) * s, cy + (y - .5) * s)); c.stroke(); }
  }
}
