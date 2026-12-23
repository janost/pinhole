// The moths. All of these are real species, and so are their names.
// Wings are described on the plan every moth wing shares: veins that fan out from the hinge, and bands that cross them.
//
// Outlines are in wing coordinates: the hinge is at 0,0, x runs out along the leading edge, y points to the head, and a forewing is 1 long.
// fw/hw = { shape, base: [colour near hinge, middle, margin], bands, spots, lines, cells, ... }, see wing() in wings.js for every field.

// Outline: points clockwise from the hinge. `apex` and `tornus` are the indices of the two outer corners.
const S = {
  noctuid: { pts: [[0, .03], [.3, .075], [.62, .085], [.9, .05], [1, -.01], [1, -.14], [.95, -.3], [.86, -.43], [.76, -.5], [.55, -.43], [.3, -.29], [.1, -.14], [0, -.05]], apex: 4, tornus: 8 },
  broad: { pts: [[0, .03], [.25, .1], [.55, .14], [.85, .1], [.99, .02], [1.01, -.12], [.97, -.32], [.89, -.5], [.76, -.6], [.5, -.52], [.25, -.34], [.08, -.15], [0, -.05]], apex: 4, tornus: 8 },
  hooked: { pts: [[0, .03], [.25, .11], [.55, .19], [.83, .2], [1.03, .1], [1.07, -.03], [.98, -.14], [.92, -.3], [.88, -.48], [.78, -.6], [.5, -.5], [.25, -.33], [.08, -.15], [0, -.05]], apex: 4, tornus: 9 },
  hawk: { pts: [[0, .03], [.35, .06], [.7, .05], [.95, -.02], [1.04, -.09], [.98, -.17], [.85, -.27], [.7, -.37], [.58, -.42], [.46, -.33], [.25, -.21], [.08, -.12], [0, -.05]], apex: 4, tornus: 8 },
  narrow: { pts: [[0, .03], [.35, .07], [.7, .07], [.92, .02], [.99, -.06], [.97, -.18], [.9, -.3], [.78, -.4], [.62, -.41], [.35, -.29], [.12, -.14], [0, -.05]], apex: 4, tornus: 7 },
  hind: { pts: [[0, .03], [.2, .15], [.45, .17], [.65, .09], [.74, -.04], [.75, -.2], [.68, -.38], [.54, -.53], [.36, -.62], [.18, -.55], [.06, -.32], [0, -.08]], apex: 4, tornus: 8 },
  hindBroad: { pts: [[0, .03], [.22, .2], [.5, .24], [.74, .14], [.84, -.02], [.85, -.22], [.77, -.44], [.6, -.62], [.38, -.71], [.17, -.6], [.05, -.34], [0, -.08]], apex: 4, tornus: 8 },
  hindHawk: { pts: [[0, .03], [.18, .12], [.4, .12], [.56, .03], [.6, -.08], [.55, -.2], [.45, -.32], [.33, -.42], [.22, -.42], [.1, -.28], [.03, -.14], [0, -.05]], apex: 4, tornus: 7 },
  hindTail: { pts: [[0, .03], [.22, .19], [.48, .21], [.68, .1], [.76, -.08], [.73, -.28], [.62, -.48], [.55, -.68], [.56, -.92], [.62, -1.12], [.64, -1.26], [.57, -1.34], [.48, -1.27], [.44, -1.08], [.36, -.84], [.24, -.62], [.12, -.4], [.03, -.16], [0, -.05]], apex: 4, tornus: 6 },
  hindPoint: { pts: [[0, .03], [.2, .16], [.46, .18], [.66, .1], [.76, -.06], [.77, -.22], [.82, -.36], [.7, -.44], [.55, -.56], [.36, -.63], [.17, -.54], [.05, -.32], [0, -.08]], apex: 4, tornus: 9 },
};

// Marks nearly every noctuid carries: two crosslines, an oval, a kidney, and a pale line before the edge.
const noctuidMarks = (dark, pale, a = 1) => ({
  bands: [
    { u: .13, w: .012, c: dark, a: .6 * a, wave: .015, freq: 2.2, jit: .02 },
    { u: .33, w: .011, c: dark, a: .8 * a, wave: .018, freq: 2.6, jit: .015 },
    { u: .352, w: .01, c: pale, a: .5 * a, wave: .018, freq: 2.6, jit: .015 },
    { u: .56, w: .045, c: dark, a: .32 * a, soft: .05, wave: .02, freq: 1.2, jit: .03 },
    { u: .71, w: .01, c: dark, a: .85 * a, scallop: .035, slant: -.06, curve: .1 },
    { u: .73, w: .01, c: pale, a: .55 * a, scallop: .035, slant: -.06, curve: .1 },
    { u: .885, w: .013, c: pale, a: .7 * a, soft: .012, jit: .05, slant: .02 },
  ],
  spots: [
    { at: [.42, -.05], r: [.042, .034], rot: .3, rings: [.55, .78, 1], c: [pale, pale, dark, dark], a: .8 * a },
    { at: [.585, -.085], r: [.042, .066], rot: .12, rings: [.45, .74, 1], c: [dark, pale, dark, dark], a: .9 * a, bean: .5 },
  ],
});

export const species = [
  { name: 'the Uncertain', size: .92,
    fw: { shape: S.noctuid, base: ['#a5764a', '#b0814f', '#96683f'], ...noctuidMarks('#4a2c17', '#e3bf8d'), mottle: ['#7a5231', .5, 7], speck: ['#3b2413', .35], vein: ['#6b452a', .35], fringe: ['#8a6242', '#5b3b24', .03], cells: { u: .965, size: .016, c: '#3a2212', a: .8 } },
    hw: { shape: S.hind, base: ['#d9c2a2', '#c9ab86', '#8f6d4e'], stop: [.3, .95], vein: ['#6f5138', .6], bands: [{ u: .62, w: .02, c: '#8a684a', a: .4, soft: .03 }], spots: [{ at: [.34, -.1], r: [.03, .035], rings: [.5, .8, 1], c: ['#7d5d42', '#7d5d42', '#7d5d42', '#7d5d42'], a: .6 }], fringe: ['#e6d3b6', '#c5a884', .035] },
    body: { fur: ['#a87c50', '#7d5735'], ab: ['#b5916a', '#80603f'], len: .72, w: .095, ant: 'thread', antC: '#6b4a2e' } },

  { name: 'the Emperor', size: 1.35,
    fw: { shape: S.broad, base: ['#a08585', '#d6c6c2', '#a48f92'], stop: [.35, .85], mottle: ['#7c5d63', .45, 6], speck: ['#4c363e', .3],
      bands: [{ u: .2, w: .03, c: '#8e2f3a', a: .75, wave: .02, freq: 1.5, soft: .02 }, { u: .27, w: .012, c: '#f5ece4', a: .9, wave: .02, freq: 1.5 }, { u: .735, w: .01, c: '#5c3640', a: .9, scallop: .04, wave: .015 }, { u: .77, w: .01, c: '#6e4a50', a: .8, scallop: .04, wave: .015 }, { u: .845, w: .035, c: '#efe4dc', a: .85, scallop: .03, soft: .02 }, { u: .93, w: .035, c: '#6b4a4a', a: .85, soft: .02 }],
      spots: [{ at: [.56, -.1], r: [.105, .1], rings: [.42, .52, .74], c: ['#0c0a10', '#e9dff0', '#c98a2c', '#1a1016'], a: 1 }, { at: [.93, .0], r: [.09, .05], rings: [.4, .7, 1], c: ['#b3263a', '#b3263a', '#c96a6e', '#c96a6e'], a: .8, soft: .4 }], vein: ['#7a5a5c', .5], fringe: ['#cdbdb5', '#8c7672', .03] },
    hw: { shape: S.hindBroad, base: ['#e08a2a', '#ee9c32', '#d26f22'], mottle: ['#c4641c', .4, 6], bands: [{ u: .68, w: .012, c: '#6e2d14', a: .9, scallop: .04 }, { u: .8, w: .035, c: '#5a2718', a: .75, soft: .02, scallop: .03 }, { u: .9, w: .025, c: '#f3c98a', a: .8, soft: .02 }], spots: [{ at: [.42, -.14], r: [.1, .1], rings: [.42, .52, .74], c: ['#0c0a10', '#efe3f0', '#d08a24', '#1a1016'], a: 1 }], vein: ['#a5521c', .45], fringe: ['#d9b48c', '#93593a', .03] },
    body: { fur: ['#94736c', '#5e4243'], ab: ['#b79c90', '#6f5250'], bands: ['#e8dacc', 6, .6], len: .66, w: .1, ant: 'comb', antC: '#7e5233', antL: .3 } },

  { name: 'a Garden Tiger', size: 1.15,
    fw: { shape: S.noctuid, base: ['#5a3018', '#4e2813', '#5a3018'], net: ['#f6e6c8', 4.3, .1, 1], vein: ['#3a1d0d', .2], mottle: ['#33190b', .4, 8], fringe: ['#6a3a1f', '#4a2614', .03] },
    hw: { shape: S.hind, base: ['#f0702a', '#f2641f', '#ee5a1c'], mottle: ['#d8480f', .35, 6], spots: [{ at: [.36, -.02], r: [.075, .06], rings: [.72, .86, 1], c: ['#14284f', '#0c1226', '#0c1226', '#f7b45a'], a: 1 }, { at: [.56, -.2], r: [.085, .075], rings: [.72, .86, 1], c: ['#1a3468', '#0c1226', '#0c1226', '#f7b45a'], a: 1 }, { at: [.38, -.4], r: [.09, .07], rings: [.72, .86, 1], c: ['#1a3468', '#0c1226', '#0c1226', '#f7b45a'], a: 1 }, { at: [.6, .02], r: [.06, .045], rings: [.72, .86, 1], c: ['#14284f', '#0c1226', '#0c1226', '#f7b45a'], a: 1 }], vein: ['#b8400f', .4], fringe: ['#f7b066', '#ee8a40', .03] },
    body: { fur: ['#5c2f18', '#3a1c0d'], collar: '#d8321c', ab: ['#ee5e20', '#c84412'], bands: ['#14182c', 6, .9], len: .7, w: .115, ant: 'thread', antC: '#f3e6d0' } },

  { name: 'an Elephant Hawk-moth', size: 1.2,
    fw: { shape: S.hawk, base: ['#8f8a45', '#a89c52', '#c56d86'], stop: [.5, .97], mottle: ['#7d7a3c', .3, 8], lines: [{ p: [0, .02, 1, .0], c: '#e0708f', a: .95, w: [.035, .02], soft: .014, bow: .05 }, { p: [1.02, -.09, .3, -.24], c: '#df6d8e', a: .95, w: [.012, .03], soft: .014, bow: .01 }, { p: [.93, -.02, .16, -.16], c: '#d98a92', a: .5, w: [.008, .016], soft: .02, bow: .015 }], spots: [{ at: [.43, -.02], r: [.014, .014], rings: [.6, .8, 1], c: ['#fff3e6', '#fff3e6', '#fff3e6', '#fff3e6'], a: 1 }], vein: ['#7a6f38', .35], fringe: ['#f0b9c4', '#d98a9c', .02] },
    hw: { shape: S.hindHawk, base: ['#241a1c', '#5f3038', '#e0708f'], stop: [.42, .72], vein: ['#a14a60', .3], fringe: ['#fbe9ea', '#f3c6cf', .04] },
    body: { fur: ['#a59a50', '#7c7638'], stripe: '#e0708f', ab: ['#a89c52', '#7e7639'], bands: ['#df6d8e', 5, .4], len: .82, w: .11, taper: 1.5, ant: 'thread', antC: '#f0dcd6', antL: .34 } },

  { name: 'a Moon Moth', size: 1.5,
    fw: { shape: S.broad, base: ['#d2efc4', '#c0e8b4', '#cdeeb6'], mottle: ['#a5d8a0', .3, 4], lines: [{ p: [0, .05, .98, .03], c: '#7d2c45', a: 1, w: [.022, .016], soft: .008, bow: .075 }], bands: [{ u: .8, w: .008, c: '#86b98a', a: .7, wave: .012, freq: 1.4 }], spots: [{ at: [.52, -.03], r: [.045, .036], rot: -.2, rings: [.4, .6, .85], c: ['#f6f3dc', '#2a2030', '#e6b84e', '#7d2c45'], a: 1 }], vein: ['#8ccb94', .75], fringe: ['#f3e08e', '#e6cf78', .018] },
    hw: { shape: S.hindTail, base: ['#d8f2c8', '#c0e8b4', '#bfe6ac'], mottle: ['#a5d8a0', .3, 4], bands: [{ u: .8, w: .008, c: '#86b98a', a: .6, wave: .012, freq: 1.4 }], spots: [{ at: [.4, -.1], r: [.042, .036], rings: [.4, .6, .85], c: ['#f6f3dc', '#2a2030', '#e6b84e', '#7d2c45'], a: 1 }, { at: [.53, -1.05], r: [.07, .3], rings: [.3, .6, 1], c: ['#efc4c0', '#e6cfae', '#d5e6b4', '#d5e6b4'], a: .7, soft: .6 }], vein: ['#8ccb94', .75], fringe: ['#f3e08e', '#e6cf78', .016] },
    body: { fur: ['#fbf8ea', '#e3e2c8'], collar: '#7d2c45', ab: ['#fdfaf0', '#e2dfc6'], len: .5, w: .1, ant: 'comb', antC: '#c49a4c', antL: .26 } },

  { name: 'a Merveille du Jour', size: .95,
    fw: { shape: S.noctuid, base: ['#a3d3ac', '#b2dcb4', '#9acca6'], mottle: ['#f1f8ea', .75, 6], speck: ['#27382c', .3], bands: [{ u: .1, w: .02, c: '#16211a', a: .9, wave: .03, freq: 2.4, jit: .04 }, { u: .32, w: .017, c: '#141e18', a: .95, wave: .03, freq: 3, jit: .04 }, { u: .355, w: .014, c: '#f7faf0', a: .9, wave: .03, freq: 3, jit: .04 }, { u: .7, w: .017, c: '#141e18', a: .95, scallop: .05, jit: .03, curve: .1 }, { u: .735, w: .015, c: '#f7faf0', a: .9, scallop: .05, jit: .03, curve: .1 }, { u: .88, w: .02, c: '#1b2a20', a: .7, scallop: .06, jit: .05, soft: .01 }], spots: noctuidMarks('#18231b', '#eef7e8').spots, cells: { u: .965, size: .02, c: '#141e18', a: .95 }, vein: ['#6fa67e', .3], fringe: ['#eaf4e2', '#1d2a21', .035] },
    hw: { shape: S.hind, base: ['#b0aea2', '#8b897f', '#5b5a55'], vein: ['#4b4a46', .5], bands: [{ u: .8, w: .02, c: '#d9d8cc', a: .5, soft: .02 }], fringe: ['#f1f1e6', '#6d6b64', .035] },
    body: { fur: ['#a9d3ae', '#24332a'], ab: ['#a7a598', '#6f6d64'], len: .7, w: .105, ant: 'thread', antC: '#5b5a4c' } },

  { name: 'the Old Lady', size: 1.3,
    fw: { shape: S.broad, scallop: .02, base: ['#4a3a30', '#57463a', '#44352c'], mottle: ['#2b201a', .6, 5], speck: ['#a08a70', .25], bands: [{ u: .27, w: .012, c: '#1b130f', a: .9, scallop: .05, wave: .02 }, { u: .295, w: .009, c: '#a28a70', a: .55, scallop: .05, wave: .02 }, { u: .5, w: .14, c: '#231a15', a: .5, soft: .04, wave: .02 }, { u: .72, w: .012, c: '#1b130f', a: .9, scallop: .07 }, { u: .745, w: .01, c: '#b09a80', a: .6, scallop: .07 }, { u: .89, w: .014, c: '#a89278', a: .55, scallop: .06, soft: .012 }], spots: [{ at: [.55, -.1], r: [.05, .07], rings: [.5, .8, 1], c: ['#3a2c24', '#8f7a64', '#1b130f', '#1b130f'], a: .8, bean: .4 }], vein: ['#2a1f19', .5], fringe: ['#6a5647', '#2a1f19', .03] },
    hw: { shape: S.hindBroad, scallop: .025, base: ['#4c3c32', '#4a3a30', '#352820'], mottle: ['#2b201a', .4, 5], bands: [{ u: .45, w: .012, c: '#1b130f', a: .6, scallop: .05 }, { u: .7, w: .014, c: '#a08a72', a: .6, scallop: .06 }, { u: .9, w: .014, c: '#8d775f', a: .5, scallop: .05 }], vein: ['#2a1f19', .5], fringe: ['#6a5647', '#2a1f19', .03] },
    body: { fur: ['#5a483b', '#2e231c'], ab: ['#54443a', '#2e241e'], len: .74, w: .12, ant: 'thread', antC: '#4a3a30' } },

  { name: 'a Clifden Nonpareil', size: 1.45,
    fw: { shape: S.broad, base: ['#aeaaa4', '#c9c6c0', '#a5a19c'], mottle: ['#6e6a68', .65, 6], speck: ['#2c2a2c', .4], bands: [{ u: .13, w: .014, c: '#2a282a', a: .8, scallop: .05, jit: .03 }, { u: .34, w: .016, c: '#262426', a: .9, scallop: .05, jit: .03 }, { u: .37, w: .012, c: '#ecebe6', a: .8, scallop: .05, jit: .03 }, { u: .72, w: .014, c: '#262426', a: .95, scallop: .09, jit: .03, slant: -.05 }, { u: .745, w: .013, c: '#efeee9', a: .8, scallop: .09, jit: .03, slant: -.05 }, { u: .88, w: .018, c: '#4a474a', a: .7, scallop: .07 }], spots: [{ at: [.58, -.09], r: [.05, .07], rings: [.5, .75, 1], c: ['#e9e4da', '#6e6a68', '#262426', '#262426'], a: .85, bean: .5 }], cells: { u: .965, size: .018, c: '#262426', a: .8 }, vein: ['#5c5858', .35], fringe: ['#efeee9', '#aba7a2', .035] },
    hw: { shape: S.hindBroad, base: ['#1a1a26', '#12121c', '#14141e'], bands: [{ u: .59, w: .085, c: '#8f9ff0', a: 1, soft: .014, wave: .03, freq: .8 }], vein: ['#0a0a12', .5], fringe: ['#fbfbf6', '#d8d8d2', .045] },
    body: { fur: ['#b8b4ae', '#6d6968'], ab: ['#8d8a92', '#4d4a54'], bands: ['#c9cbe0', 6, .5], len: .74, w: .12, ant: 'thread', antC: '#6a6664' } },

  { name: 'a Cinnabar', size: .8,
    fw: { shape: S.narrow, base: ['#3a3b42', '#33343b', '#2a2b31'], mottle: ['#1b1b20', .4, 6], lines: [{ p: [.03, .035, .86, .02], c: '#f0243c', a: 1, w: [.018, .02], soft: .008, bow: .035 }, { p: [.05, -.09, .56, -.36], c: '#f0243c', a: .95, w: [.012, .016], soft: .008, bow: -.02 }], spots: [{ at: [.9, -.09], r: [.045, .045], rings: [.7, .85, 1], c: ['#f0243c', '#f0243c', '#f0243c', '#f0243c'], a: 1 }, { at: [.8, -.3], r: [.045, .04], rings: [.7, .85, 1], c: ['#f0243c', '#f0243c', '#f0243c', '#f0243c'], a: 1 }], vein: ['#1a1a1f', .5], fringe: ['#2a2a30', '#18181c', .02] },
    hw: { shape: S.hind, base: ['#ee2a44', '#f0243c', '#e81f38'], mottle: ['#c4122a', .3, 5], bands: [{ u: .985, w: .03, c: '#26262c', a: .95, soft: .01 }], lines: [{ p: [.05, .1, .7, .02], c: '#26262c', a: .9, w: [.02, .03], soft: .01, bow: .08 }], vein: ['#b00f26', .5], fringe: ['#2a2a30', '#18181c', .02] },
    body: { fur: ['#2e2f35', '#18181c'], ab: ['#2a2b30', '#151518'], len: .62, w: .08, ant: 'thread', antC: '#1c1c20' } },

  { name: 'a Magpie', size: .95,
    fw: { shape: S.broad, base: ['#fbfaf4', '#fffef8', '#fbfaf4'], bands: [{ u: .1, w: .03, c: '#f2c230', a: .95, soft: .012 }, { u: .66, w: .026, c: '#f4bf26', a: 1, soft: .012, wave: .02, freq: 1 }], rows: [{ u: .035, size: .05, c: '#17171c', a: 1 }, { u: .2, size: .055, c: '#17171c', a: 1 }, { u: .42, size: .06, c: '#17171c', a: .9 }, { u: .6, size: .042, c: '#17171c', a: 1 }, { u: .73, size: .045, c: '#17171c', a: 1 }, { u: .95, size: .058, c: '#17171c', a: 1 }], vein: ['#c9c8c0', .4], fringe: ['#fffef8', '#33333a', .025] },
    hw: { shape: S.hindBroad, base: ['#fbfaf4', '#fffef8', '#fbfaf4'], rows: [{ u: .3, size: .04, c: '#17171c', a: .8 }, { u: .64, size: .042, c: '#17171c', a: 1 }, { u: .94, size: .055, c: '#17171c', a: 1 }], vein: ['#c9c8c0', .4], fringe: ['#fffef8', '#33333a', .025] },
    body: { fur: ['#f4c02c', '#2a2620'], ab: ['#f5c22e', '#dca51c'], dots: '#17171c', len: .66, w: .075, ant: 'thread', antC: '#1c1c20' } },

  { name: 'a Brimstone', size: .9,
    fw: { shape: S.hooked, base: ['#ffe23a', '#ffe84a', '#ffdf30'], mottle: ['#f2c818', .4, 5], bands: [{ u: .3, w: .008, c: '#b98a1c', a: .5, wave: .02, freq: 2, jit: .03 }, { u: .7, w: .008, c: '#b98a1c', a: .5, wave: .02, freq: 2, jit: .03 }], spots: [{ at: [1.0, .06], r: [.09, .08], rings: [.6, .85, 1], c: ['#a3532a', '#a3532a', '#7a3a1c', '#7a3a1c'], a: 1, soft: .15 }, { at: [.6, .12], r: [.055, .075], rings: [.5, .8, 1], c: ['#fff6d8', '#8a4320', '#8a4320', '#8a4320'], a: 1 }, { at: [.24, .08], r: [.03, .04], rings: [.5, .8, 1], c: ['#a3532a', '#a3532a', '#a3532a', '#a3532a'], a: .9 }], vein: ['#e2b81c', .5], fringe: ['#ffe95a', '#b96a30', .025] },
    hw: { shape: S.hindBroad, base: ['#fff08a', '#ffec62', '#ffe23a'], mottle: ['#f2cc2a', .3, 5], bands: [{ u: .6, w: .008, c: '#c79a28', a: .5, wave: .02, jit: .03 }], vein: ['#e2b81c', .5], fringe: ['#ffe95a', '#d99a38', .025] },
    body: { fur: ['#ffe03a', '#dba816'], ab: ['#ffe45a', '#e6b624'], len: .62, w: .075, ant: 'thread', antC: '#b98a1c' } },

  { name: 'a Burnished Brass', size: .92,
    fw: { shape: S.noctuid, base: ['#c9a83c', '#e8cf62', '#b98f34'], mottle: ['#a88a2c', .35, 7], bands: [{ u: .04, w: .08, c: '#6b4426', a: .9, soft: .03 }, { u: .49, w: .085, c: '#6e4428', a: .95, soft: .012, wave: .05, freq: .9, jit: .02 }, { u: .93, w: .06, c: '#7a5030', a: .9, soft: .025, wave: .02 }, { u: .3, w: .012, c: '#f6eaa0', a: .7, soft: .02 }, { u: .72, w: .014, c: '#f8f0b4', a: .7, soft: .02 }], spots: [{ at: [.58, -.08], r: [.035, .055], rings: [.5, .8, 1], c: ['#4e2e1a', '#c49a5a', '#4e2e1a', '#4e2e1a'], a: .8, bean: .5 }], vein: ['#8a6a2a', .35], fringe: ['#b78c5c', '#6b4426', .035] },
    hw: { shape: S.hind, base: ['#b89c78', '#9d7e5a', '#6d5038'], vein: ['#5b4230', .5], fringe: ['#e0caa8', '#8d6e4e', .035] },
    body: { fur: ['#b8793c', '#6e4424'], crest: '#e0a050', ab: ['#b39470', '#7d6146'], len: .7, w: .1, ant: 'thread', antC: '#8a6038' } },

  { name: 'a White Ermine', size: .95,
    fw: { shape: S.noctuid, base: ['#fff8e6', '#fffdf4', '#fffaec'], dots: ['#1c1814', 7.5, .15, .95], vein: ['#dcd0b4', .5], fringe: ['#fffdf4', '#eadfc8', .03] },
    hw: { shape: S.hind, base: ['#fffaf0', '#fffef8', '#fffaf0'], dots: ['#1c1814', 5, .1, .9], vein: ['#dcd0b4', .5], fringe: ['#fffdf4', '#eadfc8', .03] },
    body: { fur: ['#fffaf0', '#dfd2ba'], ab: ['#ffcf3a', '#eeac1c'], dots: '#1c1814', len: .64, w: .105, ant: 'thread', antC: '#1c1814' } },

  { name: 'a Large Emerald', size: 1.15,
    fw: { shape: S.broad, base: ['#5cba7c', '#4fae72', '#62bf82'], mottle: ['#3d9a60', .35, 5], bands: [{ u: .3, w: .012, c: '#f2fbe8', a: .9, scallop: .05, wave: .015 }, { u: .64, w: .014, c: '#f6fdee', a: .95, scallop: .06, slant: -.04 }, { u: .62, w: .008, c: '#277a48', a: .6, scallop: .06, slant: -.04 }, { u: .84, w: .012, c: '#dff4d4', a: .8, scallop: .1, soft: .01 }], spots: [{ at: [.5, -.06], r: [.016, .03], rings: [.5, .8, 1], c: ['#22703f', '#22703f', '#22703f', '#22703f'], a: .8 }], vein: ['#358c55', .45], fringe: ['#f0fae6', '#4fae72', .03] },
    hw: { shape: S.hindBroad, scallop: .012, base: ['#6ac58a', '#52b276', '#62bf82'], mottle: ['#3d9a60', .35, 5], bands: [{ u: .56, w: .014, c: '#f6fdee', a: .95, scallop: .06 }, { u: .8, w: .012, c: '#dff4d4', a: .8, scallop: .1, soft: .01 }], vein: ['#358c55', .45], fringe: ['#f0fae6', '#4fae72', .03] },
    body: { fur: ['#6cc48c', '#3b9a5e'], ab: ['#e4f2d4', '#b9d8a8'], len: .56, w: .075, ant: 'comb', antC: '#b89a60', antL: .24 } },

  { name: 'a Ghost', size: 1.05,
    fw: { shape: S.narrow, base: ['#fffdf6', '#ffffff', '#fffaf0'], mottle: ['#efe9dc', .3, 5], vein: ['#e4dccb', .6], fringe: ['#f2dcb0', '#e6c890', .022] },
    hw: { shape: S.hind, base: ['#fdf9ee', '#ffffff', '#fffaf0'], vein: ['#e4dccb', .6], fringe: ['#f2dcb0', '#e6c890', .022] },
    body: { fur: ['#f6d690', '#d6a850'], ab: ['#f3cf86', '#d2a654'], len: .8, w: .08, ant: 'none', antC: '#c89a4a' } },

  { name: 'a Peach Blossom', size: .92,
    fw: { shape: S.noctuid, base: ['#5b4130', '#664a37', '#5b4130'], mottle: ['#3d2a1e', .5, 7], spots: [{ at: [.13, -.02], r: [.12, .085], rings: [.45, .8, 1], c: ['#c98a7c', '#f7c9c4', '#fff0ea', '#fff0ea'], a: 1, soft: .08 }, { at: [.56, .035], r: [.05, .042], rings: [.45, .75, 1], c: ['#e59a98', '#f7c9c4', '#fff0ea', '#fff0ea'], a: 1 }, { at: [.88, .0], r: [.09, .08], rings: [.45, .75, 1], c: ['#c98a7c', '#f7c9c4', '#fff0ea', '#fff0ea'], a: 1, soft: .08 }, { at: [.76, -.42], r: [.085, .075], rings: [.45, .75, 1], c: ['#c98a7c', '#f7c9c4', '#fff0ea', '#fff0ea'], a: 1, soft: .08 }, { at: [.42, -.3], r: [.045, .035], rings: [.45, .75, 1], c: ['#e59a98', '#f7c9c4', '#fff0ea', '#fff0ea'], a: 1 }], vein: ['#3a281c', .4], fringe: ['#e8cbb4', '#5b4130', .035] },
    hw: { shape: S.hind, base: ['#c0ab98', '#a28a76', '#7a6250'], vein: ['#6a5444', .5], bands: [{ u: .68, w: .02, c: '#dcccba', a: .6, soft: .02 }], fringe: ['#f0e2d2', '#b8a08a', .035] },
    body: { fur: ['#8a6a54', '#4b3526'], ab: ['#a48c78', '#6c5644'], len: .68, w: .095, ant: 'thread', antC: '#7a6250' } },

  { name: 'an Atlas', size: 1.75,
    fw: { shape: S.hooked, base: ['#b1491f', '#c65a26', '#cf8a4a'], stop: [.5, .92], mottle: ['#8c3414', .4, 5], speck: ['#f1c08a', .2], bands: [{ u: .27, w: .014, c: '#f6e6cc', a: 1, wave: .025, freq: .8 }, { u: .295, w: .01, c: '#3a140a', a: .9, wave: .025, freq: .8 }, { u: .68, w: .012, c: '#3a140a', a: .9, wave: .03, freq: 1.1 }, { u: .705, w: .013, c: '#fbeed8', a: 1, wave: .03, freq: 1.1 }, { u: .755, w: .03, c: '#e6a08a', a: .7, soft: .03, wave: .03, freq: 1.1 }, { u: .94, w: .012, c: '#5a2410', a: .8, scallop: .06 }], spots: [{ at: [.53, -.06], r: [.1, .07], rot: -.5, rings: [.74, .84, 1], c: ['#fff6ea', '#fff6ea', '#3a140a', '#3a140a'], a: 1, tri: 1 }, { at: [1.0, .05], r: [.05, .04], rings: [.5, .75, 1], c: ['#1c0c08', '#f6d9a8', '#d0422a', '#d0422a'], a: 1 }], vein: ['#7a2c12', .4], fringe: ['#e0a868', '#7a3216', .02] },
    hw: { shape: S.hindBroad, base: ['#a9421c', '#c25624', '#d29452'], stop: [.5, .92], mottle: ['#8c3414', .4, 5], bands: [{ u: .3, w: .012, c: '#f6e6cc', a: .9, wave: .025, freq: .8 }, { u: .66, w: .012, c: '#3a140a', a: .9, wave: .03, freq: 1.1 }, { u: .685, w: .013, c: '#fbeed8', a: 1, wave: .03, freq: 1.1 }, { u: .94, w: .012, c: '#5a2410', a: .8, scallop: .06 }], rows: [{ u: .85, size: .035, c: '#4a1a0c', a: .9 }], spots: [{ at: [.42, -.12], r: [.085, .065], rot: -.5, rings: [.74, .84, 1], c: ['#fff6ea', '#fff6ea', '#3a140a', '#3a140a'], a: 1, tri: 1 }], vein: ['#7a2c12', .4], fringe: ['#e0a868', '#7a3216', .02] },
    body: { fur: ['#b04a20', '#6e2810'], collar: '#f3dcc0', ab: ['#c87a48', '#8c4820'], bands: ['#fbeed8', 6, .8], len: .42, w: .085, ant: 'comb', antC: '#a8702e', antL: .2 } },

  { name: 'a Death’s-head Hawk-moth', size: 1.45,
    fw: { shape: S.hawk, base: ['#231a17', '#35261f', '#2a1e1a'], mottle: ['#8a6236', .5, 5], speck: ['#d9b27a', .35], bands: [{ u: .24, w: .014, c: '#c99a58', a: .7, wave: .03, freq: 1.8, jit: .05 }, { u: .66, w: .016, c: '#d2a566', a: .75, wave: .03, freq: 1.8, scallop: .03, jit: .04 }, { u: .72, w: .025, c: '#120c0a', a: .8, wave: .03, freq: 1.8, scallop: .03, jit: .04 }, { u: .88, w: .02, c: '#a87848', a: .5, jit: .06, soft: .02 }], spots: [{ at: [.42, -.035], r: [.016, .016], rings: [.6, .8, 1], c: ['#ffe9b8', '#ffe9b8', '#ffe9b8', '#ffe9b8'], a: 1 }], vein: ['#0f0a08', .5], fringe: ['#6a4c32', '#1b1310', .02] },
    hw: { shape: S.hindHawk, base: ['#f3b62e', '#f6bc34', '#f0ac22'], bands: [{ u: .6, w: .035, c: '#1c1411', a: .95, soft: .01 }, { u: .84, w: .07, c: '#1c1411', a: .95, soft: .01, scallop: .06 }], vein: ['#3a2818', .7], fringe: ['#f6c85a', '#3a2818', .03] },
    body: { fur: ['#3a2c26', '#17110f'], skull: '#e8c078', ab: ['#f0b02c', '#d8921c'], bands: ['#1c1411', 6, .95], stripe: '#6d84b8', len: .92, w: .16, taper: 1.2, ant: 'thread', antC: '#1c1411', antL: .22 } },

  { name: 'a Rosy Maple', size: .95,
    fw: { shape: S.noctuid, base: ['#ff6f9c', '#ffe27a', '#ff6f9c'], bands: [{ u: .12, w: .16, c: '#fb6a98', a: 1, soft: .05, wave: .03, freq: .7 }, { u: .5, w: .17, c: '#ffe58a', a: 1, soft: .06 }, { u: .9, w: .12, c: '#fb6a98', a: 1, soft: .05, wave: .03, freq: .7 }], vein: ['#f39ab0', .4], fringe: ['#ffb0c4', '#fb7ba2', .03] },
    hw: { shape: S.hind, base: ['#fff0b8', '#ffeaa0', '#ff9ab4'], stop: [.6, .95], vein: ['#f6cf80', .5], fringe: ['#ffc4d2', '#ff9ab4', .03] },
    body: { fur: ['#ffdc5a', '#f0b830'], ab: ['#ffe48a', '#f3c04a'], len: .56, w: .105, ant: 'comb', antC: '#f08a9c', antL: .18 } },

  { name: 'a Blood-vein', size: .95,
    fw: { shape: S.hooked, base: ['#f3e2c4', '#f7e8cd', '#efd8b4'], mottle: ['#dcbf96', .35, 7], speck: ['#a87c58', .35], lines: [{ p: [1.03, .09, .34, -.4], c: '#c4283c', a: 1, w: [.014, .02], soft: .008, bow: 0 }], bands: [{ u: .9, w: .006, c: '#b06a5a', a: .6, wave: .012 }], vein: ['#d8b890', .4], fringe: ['#e0566a', '#d23a50', .025] },
    hw: { shape: S.hindPoint, base: ['#f3e2c4', '#f7e8cd', '#efd8b4'], mottle: ['#dcbf96', .35, 7], speck: ['#a87c58', .35], lines: [{ p: [.36, .2, .3, -.62], c: '#c4283c', a: 1, w: [.02, .014], soft: .008, bow: .02 }], bands: [{ u: .86, w: .006, c: '#b06a5a', a: .6, wave: .012 }], vein: ['#d8b890', .4], fringe: ['#e0566a', '#d23a50', .025] },
    body: { fur: ['#f1dfc2', '#c9a884'], ab: ['#efdcc0', '#cbb08c'], len: .55, w: .065, ant: 'comb', antC: '#b98a60', antL: .22 } },

  { name: 'a Setaceous Hebrew Character', size: .92,
    fw: { shape: S.noctuid, base: ['#8d7468', '#836a60', '#6e574e'], ...noctuidMarks('#2b1c18', '#c8ad98', .8), mottle: ['#54403a', .5, 7], speck: ['#2b1c18', .35], spots: [{ at: [.47, .02], r: [.115, .07], rings: [.6, .85, 1], c: ['#120b0a', '#120b0a', '#120b0a', '#120b0a'], a: 1, soft: .06 }, { at: [.455, .055], r: [.07, .065], rings: [.6, .85, 1], c: ['#f3dcae', '#f3dcae', '#ecd0a0', '#ecd0a0'], a: 1, soft: .06 }, { at: [.61, -.07], r: [.04, .06], rings: [.5, .8, 1], c: ['#a58c7c', '#c8ad98', '#2b1c18', '#2b1c18'], a: .8, bean: .5 }], vein: ['#4a3731', .35], fringe: ['#a58c7e', '#54403a', .035] },
    hw: { shape: S.hind, base: ['#efe6d6', '#e4d8c6', '#a89482'], stop: [.5, 1], vein: ['#8d7a69', .55], fringe: ['#f8f1e4', '#d5c6b2', .035] },
    body: { fur: ['#8a7064', '#4f3b34'], collar: '#d8c0a0', ab: ['#b3a08e', '#7d6a5c'], len: .7, w: .1, ant: 'thread', antC: '#6e574e' } },

  { name: 'the Drinker', size: 1.2,
    fw: { shape: S.broad, base: ['#d98a3a', '#e69a48', '#b4602a'], stop: [.4, .95], mottle: ['#a8541e', .45, 6], speck: ['#6a3010', .35], lines: [{ p: [.99, .0, .32, -.42], c: '#6e2f12', a: .95, w: [.011, .013], soft: .008, bow: .01 }], bands: [{ u: .84, w: .012, c: '#7a3614', a: .6, wave: .03, freq: 1.2 }, { u: .3, w: .012, c: '#7a3614', a: .5, wave: .02 }], spots: [{ at: [.56, -.05], r: [.028, .022], rings: [.6, .8, 1], c: ['#fff6e4', '#fff6e4', '#6e2f12', '#6e2f12'], a: 1 }, { at: [.53, .03], r: [.016, .014], rings: [.6, .8, 1], c: ['#fff6e4', '#fff6e4', '#6e2f12', '#6e2f12'], a: 1 }], vein: ['#96481a', .45], fringe: ['#e8b070', '#8c4218', .03] },
    hw: { shape: S.hind, base: ['#d98a3a', '#cc7a34', '#a85a28'], mottle: ['#94481a', .4, 6], bands: [{ u: .62, w: .014, c: '#7a3614', a: .6, wave: .02 }], vein: ['#8c4218', .45], fringe: ['#e8b070', '#8c4218', .03] },
    body: { fur: ['#e69a48', '#a8581f'], ab: ['#d48c44', '#97511f'], len: .72, w: .13, ant: 'comb', antC: '#8c4a1c', antL: .22 } },

  { name: 'a Buff-tip', size: 1.1,
    fw: { shape: S.noctuid, base: ['#a9a7ae', '#c6c4c8', '#9c9aa2'], mottle: ['#77757e', .6, 8], speck: ['#3f3d45', .35], bands: [{ u: .28, w: .011, c: '#3a2320', a: .95, wave: .015, freq: 1.3 }, { u: .305, w: .012, c: '#8f5a3c', a: .7, wave: .015, freq: 1.3 }, { u: .69, w: .011, c: '#3a2320', a: .95, scallop: .02, curve: .12 }, { u: .667, w: .012, c: '#8f5a3c', a: .7, scallop: .02, curve: .12 }], spots: [{ at: [.95, -.045], r: [.155, .15], rings: [.8, .9, 1], c: ['#f6dfa0', '#f0cd84', '#6a3a22', '#3a2320'], a: 1 }], vein: ['#6a6870', .4], cells: { u: .965, size: .014, c: '#3a2320', a: .7 }, fringe: ['#d9c49a', '#54423c', .03] },
    hw: { shape: S.hind, base: ['#fbf4e4', '#f6ecd8', '#e0d2ba'], vein: ['#c4b498', .6], bands: [{ u: .66, w: .02, c: '#c9b99e', a: .5, soft: .03 }], fringe: ['#fbf4e4', '#d9c8ac', .03] },
    body: { fur: ['#f0cf88', '#a9844c'], collar: '#7a4426', ab: ['#e8d2a8', '#b59a6c'], len: .76, w: .12, ant: 'thread', antC: '#8c6238' } },

  { name: 'a Swallow-tailed Moth', size: 1.25,
    fw: { shape: S.broad, base: ['#fffbd0', '#fffcc4', '#fff9b8'], mottle: ['#f0e890', .3, 4], bands: [{ u: .33, w: .008, c: '#b8a848', a: .8, slant: -.05 }, { u: .66, w: .008, c: '#b8a848', a: .8, slant: .06 }], vein: ['#e4da90', .5], speck: ['#c8b858', .25], fringe: ['#e8b070', '#c98a48', .018] },
    hw: { shape: S.hindPoint, base: ['#fffbd0', '#fffcc4', '#fff9b8'], mottle: ['#f0e890', .3, 4], lines: [{ p: [.72, .06, .2, -.52], c: '#b8a848', a: .8, w: [.008, .008], soft: .006, bow: 0 }], spots: [{ at: [.78, -.35], r: [.045, .035], rings: [.5, .8, 1], c: ['#c4482c', '#3a2418', '#3a2418', '#3a2418'], a: 1 }], vein: ['#e4da90', .5], fringe: ['#e8b070', '#c98a48', .018] },
    body: { fur: ['#fffac8', '#d9cf88'], ab: ['#fffbd6', '#ddd494'], len: .56, w: .07, ant: 'thread', antC: '#c8b060' } },
];
