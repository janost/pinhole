// The table. Everything is measured in table widths: x from left to right, y from the drain up the board, h off the board.
// The painting is one long sheet: the ground lies flat, and the burning city at the far end bends up like the back of a stage.
export const PX = 1709, LEN = 4556 / PX, FOLD = 1.93, BEND = .42, TOP = 1.36; // PX: pixels of the painting in one table width
export const at = (px, py) => [px / PX, (4556 - py) / PX];
export const steep = y => y < FOLD ? 0 : Math.min(TOP, (y - FOLD) / BEND);

// Where a point of the table is in the room.
export function room(x, y, h = 0) {
  if (y <= FOLD) return [x - .5, h, -y];
  const a = steep(y), s = Math.sin(a), c = Math.cos(a), over = y - FOLD - a * BEND;
  return [x - .5, BEND * (1 - c) + over * s + h * c, -(FOLD + BEND * s + over * c) + h * s];
}

// ---- What the ball can hit ----
// bounce: how much speed comes back. kick: speed added by things with a temper. who: the name of the figure that feels it.
export const walls = [], posts = [];
const wall = (points, o = {}) => { for (let i = 1; i < points.length; i++) walls.push({ ax: points[i - 1][0], ay: points[i - 1][1], bx: points[i][0], by: points[i][1], r: .008, bounce: .45, kick: 0, ...o }); };
const post = (x, y, r, o = {}) => posts.push({ x, y, r, bounce: .5, kick: 0, ...o });

wall([[.012, .50], [.012, 2.42], [.05, 2.54], [.14, 2.62], [.86, 2.62], [.95, 2.54], [.988, 2.42], [.988, .50]], { r: .012 });
wall([[.012, .50], [.23, .19]]); wall([[.988, .50], [.77, .19]]);
// the two lanes at each side, down to the knives
export const RAILS = [[[.112, .715], [.112, .535], [.278, .402]], [[.888, .715], [.888, .535], [.722, .402]]];
for (const r of RAILS) wall(r);
// the two that push back
for (const [m, who] of [[x => x, 'gambler'], [x => 1 - x, 'pignun']]) {
  wall([[m(.192), .715], [m(.192), .585]], { r: .010 }); wall([[m(.192), .585], [m(.297), .500]], { r: .010 });
  wall([[m(.192), .715], [m(.297), .500]], { r: .010, kick: 1.15, who, sling: true });
}

export const KNIVES = { x: .295, y: .380, len: .172, rest: -.50, up: .50, wide: [.019, .010] };

post(.510, 1.040, .064, { kick: 1.25, who: 'drum', bumper: true });
post(.355, 1.245, .052, { kick: 1.15, who: 'monster', bumper: true });
post(.320, 1.560, .064, { kick: 1.20, who: 'ears', bumper: true });
post(.440, 1.780, .026, { who: 'treeman' }); post(.608, 1.752, .034, { who: 'treeman' });
post(.660, 1.165, .028, { who: 'shawm', kick: .55 });
wall([[.175, 1.090], [.255, 1.068]], { r: .022, who: 'gurdy', kick: .2 });
wall([[.012, 1.780], [.160, 1.630]], { r: .014, who: 'skull', kick: .3 });
wall([[.745, 1.690], [.985, 1.800]], { r: .012, who: 'platter', kick: .5 });
wall([[.988, 1.600], [.915, 1.520], [.905, 1.465], [.988, 1.410]], { r: .012, who: 'jug', kick: .2 }); wall([[.988, 2.110], [.915, 2.040], [.915, 1.990], [.988, 1.940]], { r: .010, who: 'lantern', kick: .3 });
post(.737, .925, .012, { who: 'chair' }); post(.862, .945, .012, { who: 'chair' });
// three to knock down on the left, and one on the right that pushes
export const targets = [['hare', .840], ['dicewoman', .925], ['wimple', 1.010]].map(([who, y]) => ({ who, y, down: 0 }));
for (const t of targets) wall([[.092, t.y - .032], [.092, t.y + .032]], { who: t.who, target: t, bounce: .35 });
wall([[.915, .770], [.915, .850]], { r: .010, who: 'seated', kick: .5 });

export const MOUTH = { x: .800, y: .955, r: .042 };  // under the Prince's chair
export const HOLE = { x: .565, y: 1.375, r: .042 };  // in the ice
export const STRINGS = { x0: .012, x1: .165, y0: 1.13, y1: 1.44 }; // the harp and the lute stand over the left lane
export const KEY = { x: .125, y: 1.520, r: .05 };
export const lake = (x, y) => { const u = (x - .70) / .28, v = (y - 1.425) / (.155 + .02 * Math.sin(x * 9)); return u * u + v * v < 1; };

// The fires. When the last one is out, that is it.
export const HEARTHS = [
  { x: .128, y: 1.915, size: .185, power: 1.0 }, { x: .040, y: 2.300, size: .095, power: .7 }, { x: .335, y: 2.330, size: .085, power: .7 }, { x: .480, y: 2.330, size: .105, power: .8 },
  { x: .757, y: 2.440, size: .085, power: .7 }, { x: .930, y: 2.440, size: .075, power: .6 }, { x: .900, y: 2.140, size: .080, power: .7 }, { x: .945, y: 1.120, size: .090, power: .8 }, { x: .040, y: 1.100, size: .080, power: .7 },
];

// ---- Who is there ----
// n: the cut-out. x, y: where it stands. k: its size (1 is as painted). lean: degrees up from the board. from: the point of the painting that stands at x, y.
// order: nearer to the viewer than others standing at the same place. sway, breathe: how much it moves by itself.
const TREE = [840, 2150], CHAIR = [1440, 3470], BAND = [940, 2960], CRANK = [672, 3120];
const tree = { g: 'treeman', x: .530, y: 1.735, k: 1.02, lean: 58, from: TREE, sway: .035 }, chair = { g: 'chair', x: .800, y: .915, k: .80, lean: 58, from: CHAIR, sway: .015 };
const band = { g: 'shawm', x: .662, y: 1.135, k: .66, lean: 55, from: BAND, sway: .05 }, gurdy = { g: 'gurdy', x: .215, y: 1.055, k: .80, lean: 58, from: CRANK, sway: .02 };
export const cast = [
  { n: 'lantern', x: .930, y: 1.990, k: .95, lean: 64, sway: .02 },
  { n: 'skull', x: .090, y: 1.625, k: .95, lean: 44, sway: .02 }, { n: 'spearman', x: .125, y: 1.735, k: 1.1, lean: 50, sway: .10 },
  { n: 'platter', x: .860, y: 1.685, k: .92, lean: 46, sway: .03 },
  { n: 'ears', x: .320, y: 1.510, k: 1.05, lean: 58, sway: .05, breathe: .03 },
  { n: 'key', x: KEY.x, y: 1.490, k: .95, lean: 60, sway: .10, spin: true },
  { n: 'jug', x: .945, y: 1.425, k: .95, lean: 60, sway: .01 },
  { n: 'treeman', ...tree, breathe: .012 }, { n: 'disc', ...tree, order: 1 }, { n: 'bagpipe', ...tree, order: 3, bag: true },
  ...['blueman', 'nude1', 'birdman', 'greenlady'].map((n, i) => ({ n, ...tree, ride: i / 4 })),
  { n: 'canoe', x: HOLE.x, y: 1.350, k: 1.0, lean: 36, sway: .08 },
  { n: 'strings', x: .105, y: 1.150, k: .72, lean: 56, sway: .02 }, { n: 'song', x: .165, y: 1.135, k: .85, lean: 30, sway: .06 },
  { n: 'gurdy', ...gurdy }, { n: 'cranker', ...gurdy, order: 1 },
  { n: 'monster', x: .355, y: 1.200, k: 1.02, lean: 56, sway: .04, breathe: .04 },
  { n: 'weeper', ...band }, { n: 'piper', ...band, order: 1 }, { n: 'shawm', ...band, order: 2 },
  { n: 'drum', x: .510, y: .985, k: 1.22, lean: 50, sway: .02, breathe: .02 },
  { n: 'bubble', ...chair, breathe: .05 }, { n: 'chair', ...chair, order: 1 }, { n: 'prince', ...chair, order: 2, breathe: .02 },
  { n: 'messenger', x: .950, y: .985, k: .70, lean: 58, sway: .05 },
  { n: 'wimple', x: .066, y: .978, k: 1.0, lean: 56, sway: .05 }, { n: 'dicewoman', x: .060, y: .888, k: .82, lean: 58, sway: .04 }, { n: 'hare', x: .058, y: .800, k: .80, lean: 58, sway: .05 },
  { n: 'seated', x: .935, y: .765, k: .68, lean: 54, sway: .03 },
  { n: 'gambler', x: .206, y: .512, k: .52, lean: 28, sway: .015 }, { n: 'pignun', x: .800, y: .505, k: .76, lean: 40, sway: .015 },
  { n: 'mug', x: .440, y: .640, k: .90, lean: 24, sway: .03, loose: true }, { n: 'cards', x: .610, y: .690, k: .85, lean: 6, loose: true }, { n: 'card5', x: .380, y: .800, k: 1, lean: 5, loose: true }, { n: 'card6', x: .560, y: .900, k: 1, lean: 5, loose: true },
];

// People with nothing to do. They walk about, get knocked over, and come back. On the ice they skate.
export const WALKERS = [
  { n: 'helmet', k: .90, x: .58, y: .78, ax: .10, ay: .05, w: .42 }, { n: 'walker', k: 1.0, x: .28, y: .90, ax: .09, ay: .06, w: .36 }, { n: 'spoonbill', k: 1.0, x: .47, y: 1.50, ax: .07, ay: .04, w: .33 },
  { n: 'reader', k: 1.0, x: .70, y: 1.80, ax: .09, ay: .05, w: .27 }, { n: 'moth', k: .95, x: .47, y: 2.00, ax: .20, ay: .05, w: .45 }, { n: 'frog', k: 1.0, x: .22, y: 1.98, ax: .10, ay: .04, w: .38 },
  { n: 'critter', k: .52, x: .37, y: .70, ax: .07, ay: .04, w: .30 }, { n: 'lizards', k: .52, x: .64, y: .96, ax: .05, ay: .03, w: .25 }, { n: 'eggman', k: 1.0, x: .52, y: 1.20, ax: .06, ay: .03, w: .30 },
  { n: 'sledge', k: .82, x: .70, y: 1.43, ax: .17, ay: .07, w: .55, ice: true }, { n: 'skater', k: .95, x: .69, y: 1.44, ax: .22, ay: .09, w: .80, ice: true, late: 2.1 }, { n: 'archer', k: .95, x: .72, y: 1.44, ax: .14, ay: .05, w: -.75, ice: true, late: 4 },
];
