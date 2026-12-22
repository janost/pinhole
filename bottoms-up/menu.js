// The drinks. Each round has a sign, a colour of neon, a residue and the way that residue crystallises.
BU.menu = (() => {
  const habit = (o) => ({ seeds: 26, spread: 120, passes: 420, axial: false, tip: 0.9, sharp: 10, side: 0.004, fan: 0, jitter: 0.12, branch: 0,
    branchAngle: 0.5, patch: 0, thick: 5.0, grain: 0.6, band: 0, bandFreq: 0.1, fibre: 0.4, soft: 0.35, ...o });

  const sheaves = habit({ seeds: 26, axial: true, sharp: 14, side: 0.006, jitter: 0.1, thick: 6.5, grain: 0.9 });
  const rosettes = habit({ seeds: 14, sharp: 10, branch: 0.01, branchAngle: 0.45, thick: 8.7, patch: 0.7 });
  const rings = habit({ seeds: 11, spread: 60, jitter: 0.12, sharp: 6, band: 0.42, bandFreq: 0.13, thick: 5.5, grain: 0.3, fibre: 0.2 });
  const blades = habit({ seeds: 46, axial: true, sharp: 26, side: 0.0015, jitter: 0.03, thick: 8, grain: 1, tip: 1 });
  const ferns = habit({ seeds: 13, axial: true, sharp: 20, side: 0, jitter: 0.02, branch: 0.012, branchAngle: 1.047, thick: 7, tip: 1 });
  const panes = habit({ seeds: 44, axial: true, sharp: 1.2, side: 0.3, jitter: 0, passes: 300, thick: 8, grain: 1.4, fibre: 0 });
  const suns = habit({ seeds: 8, spread: 60, sharp: 6, jitter: 0.14, thick: 7, grain: 0.6 });

  // plate = a clear film under the slide, in 100 nm. 0 leaves the background black, 5.5 makes it magenta.
  // tint = what a centimetre of the drink lets through. eye = the regular you will meet in it.
  return [
    { name: 'NEGRONI', residue: 'citric acid, sugar', ml: '0.3', sign: ['BOTTOMS', 'UP'], neon: [1, 0.16, 0.10], neon2: [0.15, 0.75, 1],
      tint: [0.93, 0.16, 0.05], a: sheaves, b: rosettes, plate: 0, who: { wheels: 1, legs: 0, tash: 0, plump: 1, tail: 1, shape: 0 } },
    { name: 'FLAT CHAMPAGNE', residue: 'tartaric acid', ml: '1.1', sign: ['SAME', 'AGAIN'], neon: [1, 0.40, 0.05], neon2: [1, 0.2, 0.5],
      tint: [0.96, 0.78, 0.36], a: blades, b: suns, plate: 0, who: { wheels: 0, legs: 1, tash: 0, plump: 1.15, tail: 0, shape: 1 } },
    { name: 'COUGH SYRUP', residue: 'dextromethorphan', ml: '4.0', sign: ['FEELING', 'BETTER'], neon: [0.35, 1, 0.45], neon2: [0.8, 0.3, 1],
      tint: [0.55, 0.05, 0.62], a: panes, b: ferns, plate: 0, who: { wheels: 0, legs: 0, tash: 1, plump: 0.95, tail: 1, shape: 2 } },
    { name: 'COLD COFFEE', residue: 'caffeine', ml: '2.2', sign: ['STILL', 'UP'], neon: [0.2, 0.62, 1], neon2: [1, 0.35, 0.1],
      tint: [0.62, 0.30, 0.09], a: suns, b: blades, plate: 5.5, who: { wheels: 1, legs: 1, tash: 0, plump: 0.85, tail: 0, shape: 1 } },
    { name: 'SEA, NEAT', residue: 'gypsum, everything else', ml: '0.7', sign: ['NO', 'LIFEGUARD'], neon: [0.1, 0.95, 0.85], neon2: [1, 0.3, 0.25],
      tint: [0.25, 0.75, 0.72], a: rings, b: sheaves, plate: 0, who: { wheels: 0, legs: 1, tash: 1, plump: 1.25, tail: 1, shape: 0 } },
    { name: "SOMEONE ELSE'S TEARS", residue: 'salt, lysozyme', ml: '0.05', sign: ['HAPPY', 'HOUR'], neon: [1, 0.25, 0.62], neon2: [0.3, 0.6, 1],
      tint: [0.72, 0.84, 0.95], a: ferns, b: panes, plate: 6.4, who: { wheels: 1, legs: 0, tash: 1, plump: 0.9, tail: 1, shape: 2 } },
    { name: 'HOLY WATER', residue: 'calcite', ml: '0.4', sign: ['NO', 'MIRACLES'], neon: [0.75, 0.55, 1], neon2: [1, 0.75, 0.3],
      tint: [0.80, 0.86, 0.90], a: rosettes, b: rings, plate: 0, who: { wheels: 0, legs: 1, tash: 0, plump: 1.3, tail: 1, shape: 1 } },
  ];
})();
