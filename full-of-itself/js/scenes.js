// Arrangements of windows, found by trying a few thousand. Each window is [x, y, turn in degrees, scale, step round the colours, mirror (-1 turns it over)].
// Places are in half heights from the middle, or, in a "fill" arrangement, x is a share of the width, so that it fills the screen whatever its shape.

const face = [
  { width: .034, points: [[-.62, .4], [-.42, .62], [0, .72], [.42, .62], [.62, .4]], time: .9 },             // smile
  { width: .034, points: [[.02, -.12], [-.1, .2], [.08, .25]], time: .5 },                                   // nose
  { width: .034, points: [[-1.1, -.68], [-.78, -.84], [-.42, -.72]], time: .35 },                             // brows
  { width: .034, points: [[.42, -.78], [.78, -.92], [1.1, -.72]], time: .35 },
];

/** A window that stands on the desktop with the middle of its lower edge at a height y, like a branch on a trunk. On a narrow screen the tree is less `tall`. */
export const limb = ([, y, turn, s, step, mirror = 1], tall) => { const r = turn * Math.PI / 180; return [s * Math.sin(r), 1 - (1 - y) * tall - s * Math.cos(r), turn, s, step, mirror]; };

export const SCENES = {
  nautilus:  { colours: 'ember', sway: .01, fall: .3, windows: [[-.06, .13, 22, .91, .03], [.62, -.18, -38, .36, .24]] },
  seahorse:  { colours: 'reef', sway: .012, fall: .28, windows: [[-.09, .05, -33, .86, .04], [-.74, -.58, 26, .5, .25, -1]] },
  sunflower: { colours: 'garden', sway: .004, fall: .34, linger: 6, windows: [[0, 0, 137.508, .955, .012], [0, -.78, 0, .13, .3]] },
  wheels:    { colours: 'garden', sway: .008, fall: .26, windows: [[-.15, .1, 44, .93, .05], [.65, -.34, -40, .4, .23, -1], [-.01, -.21, -73, .3, .12]] },
  horns:     { colours: 'reef', sway: .008, fall: .28, windows: [[-.11, .15, -12, .94, .05], [-1.06, -.36, -30, .44, .13], [-.84, -.28, -7, .2, .25]] },
  shell:     { colours: 'sherbet', sway: .008, fall: .28, windows: [[-.15, .02, 17, .94, .05], [.02, .21, 43, .23, .19]] },
  roses:     { colours: 'ember', sway: .012, fall: .26, windows: [[.07, -.08, -82, .86, .04], [.74, .4, -139, .6, .17]] },
  bed:       { colours: 'dusk', sway: .01, fall: .28, windows: [[.13, .05, -52, .86, .04], [-1.02, -.46, -90, .59, .25], [.55, -.13, -168, .38, .22, -1]] },
  lace:      { colours: 'dusk', hue: .02, fill: true, sway: .02, windows: [[0, -.5, 0, .5, .1], [-.5, .5, 0, .5, .16], [.5, .5, 0, .5, .05]] },
  wings:     { colours: 'sherbet', sway: .03, fall: .3, linger: 5, windows: [[-.55, -.1, -32, .62, .09], [.55, -.1, 32, .62, .09, -1]] },
  face:      { colours: 'sherbet', hue: .02, still: true, fall: .42, linger: 6.5, watch: .07, blink: true, sway: .006, draw: face, windows: [[-.76, -.27, 0, .3, .17], [.76, -.27, 0, .3, .17]] },
  tree:      { colours: 'blossom', hue: .02, still: true, hole: true, sway: .022, draw: [{ width: .052, taper: .72, points: [[0, 1], [.014, .7], [0, .38]], time: .7 }], grows: true, windows: [[0, .385, -30, .735, .062], [0, .385, 27, .7, .055]] },
  fern:      { colours: 'moss', hue: .02, still: true, hole: true, sway: .012, draw: [{ width: .03, taper: .85, points: [[0, 1], [.004, .86], [0, .7]], time: .5 }], grows: true, windows: [[0, .705, 3, .845, .022], [0, .76, -56, .34, .09], [0, .7, 52, .33, .09, -1]] },
};

export const ORDER = ['nautilus', 'face', 'sunflower', 'horns', 'tree', 'bed', 'seahorse', 'lace', 'wings', 'fern', 'shell', 'roses', 'wheels'];
