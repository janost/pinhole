// The collection: twelve looks, each cut from something nobody would keep.
// world: portal core and edge, wall, ambient, key light, floor (all linear light).

/** Tileable print drawn on a small canvas. */
function print(w, h, paint) {
  let t;
  return () => t ||= (() => {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    paint(cv.getContext('2d'), w, h); return canvasTexture(cv);
  })();
}
const thankYou = print(1024, 1024, (c, w, h) => {
  c.fillStyle = '#d3121f'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = 'italic 700 20px "Bodoni Moda", Didot, serif'; // fattened with a stroke, the way cheap ink spreads on polythene
  c.strokeStyle = '#d3121f'; c.lineWidth = 0.95; c.lineJoin = 'round';
  const k = w * 0.94 / c.measureText('THANK YOU').width;
  for (let i = 0; i < 5; i++) { c.save(); c.translate(w / 2, 92 + i * 156); c.scale(k, k * 0.98); c.fillText('THANK YOU', 0, 0); c.strokeText('THANK YOU', 0, 0); c.restore(); }
  dots(c, 'HAVE A NICE DAY', 122, 850, 8.8, { ink: '#d3121f', wobble: 0 });
});
const receipt = print(256, 2048, (c, w, h) => {
  const r = seeded(77), items = ['EGGS X12', 'BIN BAGS', 'MILK 2L', 'FOIL', 'CARRIER BAG', 'EGGS X12', 'BREAD', 'CLING FILM', 'LOO ROLL X9', 'EGGS X6', 'TWINE', 'TAPE', 'SATSUMAS', 'EGG', 'EGG', 'EGG'];
  let y = 24;
  while (y < h - 260) {
    dots(c, 'PALTRY', 62, y, 3.7, { ink: '#26232e' }); y += 46;
    dots(c, 'NO REFUNDS', 40, y, 2.9, { ink: '#3a3644' }); y += 44;
    let sum = 0;
    for (let i = 0; i < 9 + r() * 6; i++) {
      const p = 0.1 + r() * 4, t = p.toFixed(2); sum += p;
      dots(c, items[r() * items.length | 0], 10, y, 2.05, { ink: '#3a3644' }); dots(c, t, w - 10 - dotWidth(t, 2.05), y, 2.05, { ink: '#3a3644' }); y += 23;
    }
    y += 12; dots(c, 'TOTAL', 10, y, 3.2, { ink: '#26232e' }); dots(c, sum.toFixed(2), w - 10 - dotWidth(sum.toFixed(2), 3.2), y, 3.2, { ink: '#26232e' }); y += 46;
    for (let x = 24; x < w - 24;) { const b = 1 + (r() * 4 | 0); c.fillStyle = '#26232e'; c.fillRect(x, y, b, 52); x += b + 1 + (r() * 4 | 0); }
    y += 100;
  }
});

const EGG = {
  hen: { size: 0.125, shell: [0.52, 0.27, 0.15], speck: [0.2, 0.08, 0.04], scale: 9, amount: 0.33, gloss: 0.36, pearl: 0 },
  white: { size: 0.125, shell: [0.82, 0.78, 0.72], speck: [0.5, 0.4, 0.3], scale: 9, amount: 0.12, gloss: 0.34, pearl: 0 },
  duck: { size: 0.128, shell: [0.36, 0.58, 0.55], speck: [0.2, 0.3, 0.28], scale: 5, amount: 0.2, gloss: 0.3, pearl: 0.1 },
  quail: { size: 0.112, shell: [0.72, 0.64, 0.48], speck: [0.05, 0.025, 0.015], scale: 5, amount: 0.47, gloss: 0.32, pearl: 0 },
  emu: { size: 0.13, shell: [0.012, 0.055, 0.05], speck: [0.05, 0.14, 0.12], scale: 24, amount: 0.46, gloss: 0.3, pearl: 0.1 },
  pearl: { size: 0.125, shell: [0.88, 0.84, 0.80], speck: [0.9, 0.86, 0.82], scale: 9, amount: 0, gloss: 0.14, pearl: 1 },
};

const LATEX = (r, g, b) => material({ front: [r, g, b], rough: 0.24, coat: 0.8, crump: [1.2, 1.2, 0.05, 0.02] });
const BLACK_PATENT = material({ front: [0.012, 0.012, 0.013], rough: 0.14, coat: 1, crump: [1, 1, 0.06, 0.02] });
/** Long rubber gloves: a pair of hands plus tubes up to `top` metres from the shoulder. */
const longGloves = (mat, top = 0.16) => [1, -1].map(s => sleeve(s, {
  t0: top, t1: 0.505, r: t => mix(0.052, 0.036, smooth(top, 0.42, t)) + 0.012 * smooth(top + 0.03, top, t), pin: () => 0.5, nu: 28, nv: 40, mat, phys: { bend: 0.1, drag: 0.1, arms: true, nograb: true }, th: 0.004,
}));

const LOOKS = [
  {
    title: 'BIN LINER', accent: '#ff4d8d', note: '90 LITRE, BONED. KITCHEN GLOVE.',
    world: { core: [1.25, 0.62, 0.24], edge: [0.95, 0.055, 0.012], wall: [0.42, 0.03, 0.012], amb: [0.10, 0.018, 0.012], key: [1.0, 0.93, 0.84], floor: [0.018, 0.012, 0.012], gloss: 0.95 },
    egg: EGG.hen, style: { bell: [0.20, 0.10, 1.15, 0.50, -0.04], lift: 0.09 },
    shoe: { kind: 'stiletto', mat: BLACK_PATENT }, glove: LATEX(0.86, 0.13, 0.28),
    patches() {
      const mat = material({ front: [0.012, 0.012, 0.014], thru: [0.05, 0.022, 0.014], rough: 0.3, coat: 0.9, crump: [1.1, 0.5, 0.5, 0.25] });
      return [
        gown({ name: 'bodice', nu: 112, nv: 40, mat, phys: { bend: 0.1 }, top: a => 0.05 * Math.cos(a * 2) - 0.035 * Math.exp(-Math.pow(Math.sin(a / 2) * 7, 2)),
          stations: [{ y: 1.44, pin: 0.8, ease: 0.012 }, { y: 1.38, pin: 0.35, ease: 0.006 }, { y: 1.27, pin: 0.35 }, { y: 1.19, pin: 0.8, ease: 0.006 }, { y: 1.13, pin: 0.3, ease: 0.02 }] }),
        gown({ name: 'skirt', nu: 288, nv: 112, pleats: 26, mat, bell: true, phys: { bend: 0.03, drag: 1.3, damp: 0.7, friction: 0.2, shear: 0.2 },
          stations: [{ y: 1.205, pin: 1, ease: 0.004 }, { y: 1.18, pin: 0.6, ease: 0.02, pl: 0.008 }, { y: 1.08, rx: 0.27, rz: 0.24, cz: -0.02, pl: 0.03 }, { y: 0.75, rx: 0.48, rz: 0.47, cz: -0.04, pl: 0.05 },
            { y: 0.35, rx: 0.74, rz: 0.76, cz: -0.08, pl: 0.065 }, { y: 0.03, rx: 0.98, rz: 1.12, cz: -0.26, pl: 0.075 }, { y: 0.02, rx: 1.25, rz: 1.95, cz: -1.0, pl: 0.06 }] }),
        ...longGloves(this.glove, 0.04),
      ];
    },
  },
  {
    title: 'FOIL BLANKET', accent: '#ffd27a', note: 'AS ISSUED AT THE FINISH LINE.',
    world: { core: [0.30, 0.50, 1.35], edge: [0.02, 0.045, 0.80], wall: [0.006, 0.014, 0.24], amb: [0.012, 0.018, 0.075], key: [1.0, 0.95, 0.88], floor: [0.008, 0.010, 0.025], gloss: 0.95 },
    egg: EGG.white, style: { pose1: 'open', pose2: 'hip', sway: 0.05, armOut: 0.62, swing: 0.2, bell: [0.12, 0.1, 0.9, 0.2, -0.02] }, wind: [0.2, 0.25, -1.2],
    shoe: { kind: 'stiletto', mat: material({ front: [0.95, 0.64, 0.25], rough: 0.16, metal: 1 }) },
    patches() {
      const gold = { rough: 0.17, metal: 1, crump: [0.8, 0.55, 0.36, 0.08] };
      const mat = material({ ...gold, front: [1.0, 0.68, 0.26], back: [0.86, 0.88, 0.92] }), gilt = { ...mat, crump: [1.1, 0.8, 0.34, 0.08] };
      return [
        gown({ name: 'column', nu: 192, nv: 104, pleats: 12, mat: gilt, phys: { bend: 0.05, drag: 0.9, damp: 0.8, shear: 0.3 }, top: a => 0.03 * Math.cos(a * 2),
          stations: [{ y: 1.47, pin: 0.9, ease: 0.008 }, { y: 1.38, pin: 0.3, ease: 0.008 }, { y: 1.2, pin: 0.6, ease: 0.008 }, { y: 1.08, pin: 0.05, ease: 0.02, pl: 0.006 }, { y: 0.8, rx: 0.21, rz: 0.17, pl: 0.012 }, { y: 0.4, rx: 0.25, rz: 0.22, pl: 0.02 }, { y: 0.03, rx: 0.33, rz: 0.36, cz: -0.06, pl: 0.03 }] }),
        gown({ name: 'cape', nu: 240, nv: 120, arc: [0.75, TAU - 0.75], pleats: 15, mat, phys: { bend: 0.03, drag: 3.2, damp: 0.5, arms: true, friction: 0.15, shear: 0.25 },
          stations: [{ y: 1.585, rx: 0.095, rz: 0.09, pin: 1, cz: -0.01 }, { y: 1.55, rx: 0.17, rz: 0.12, pin: 0.6, pl: 0.004, cz: -0.01 }, { y: 1.42, rx: 0.30, rz: 0.24, cz: -0.05, pl: 0.02 }, { y: 0.9, rx: 0.55, rz: 0.55, cz: -0.2, pl: 0.05 }, { y: 0.1, rx: 0.85, rz: 1.1, cz: -0.6, pl: 0.07 }, { y: 0.02, rx: 1.15, rz: 1.9, cz: -1.3, pl: 0.06 }] }),
        gown({ name: 'collar', nu: 128, nv: 30, arc: [0.6, TAU - 0.6], pleats: 13, mat, phys: { bend: 0.1, gravity: 0.4, nograb: true },
          stations: [{ y: 1.56, rx: 0.12, rz: 0.10, pin: 1, cz: -0.01 }, { y: 1.68, rx: 0.19, rz: 0.17, pin: 0.12, cz: -0.02, pl: 0.008 }, { y: 1.88, rx: 0.33, rz: 0.27, pin: 0.09, cz: -0.05, pl: 0.022 }, { y: 1.98, rx: 0.44, rz: 0.36, pin: 0.07, cz: -0.08, pl: 0.03 }] }),
      ];
    },
  },
  {
    title: 'HI-VIS', accent: '#dcff1f', note: 'TO BE SEEN IN. FLASH ENCOURAGED.',
    world: { core: [0.62, 0.42, 1.15], edge: [0.16, 0.05, 0.52], wall: [0.045, 0.012, 0.15], amb: [0.022, 0.014, 0.055], key: [0.95, 0.97, 1.0], floor: [0.012, 0.010, 0.018], gloss: 0.9 },
    egg: EGG.emu, style: { step: 0.64, lift: 0.2, swing: 0.6, armOut: 0.24, sway: 0.035, hike: 0.09, pose1: 'away', pose2: 'hip' },
    shoe: { kind: 'clog', mat: BLACK_PATENT },
    patches() {
      const vis = p => material({ front: [0.62, 0.92, 0.02], back: [0.25, 0.27, 0.27], thru: [0.05, 0.1, 0.0], rough: 0.55, crump: [1.6, 1.1, 0.34, 0.16], sheen: 0.25, pat: 6, patP: p });
      return [
        gown({ name: 'cocoon', nu: 224, nv: 88, pleats: 9, mat: vis([0.36, 0.56, 9, 0.034]), phys: { bend: 0.09, drag: 1.2, pressure: 9, damp: 1.2, shear: 0.35 },
          stations: [{ y: 1.565, rx: 0.13, rz: 0.11, pin: 1 }, { y: 1.52, rx: 0.24, rz: 0.17, pin: 0.4, cz: -0.01 }, { y: 1.4, rx: 0.33, rz: 0.29, pin: 0.02, pl: 0.01 }, { y: 1.15, rx: 0.42, rz: 0.40, pl: 0.018, pin: 0.004 }, { y: 0.88, rx: 0.36, rz: 0.35, pl: 0.022, pin: 0.004 }, { y: 0.76, rx: 0.2, rz: 0.2, pl: 0.018, pin: 0.05 }, { y: 0.79, rx: 0.15, rz: 0.14, pl: 0.01, pin: 0.2 }] }),
        gown({ name: 'collar', nu: 112, nv: 26, flip: true, mat: vis([0.58, 9, 9, 0.10]), pleats: 5, phys: { bend: 0.15, gravity: 0.5, pressure: 3, nograb: true },
          stations: [{ y: 1.55, rx: 0.12, rz: 0.10, pin: 1 }, { y: 1.64, rx: 0.165, rz: 0.15, pin: 0.12, pl: 0.004 }, { y: 1.76, rx: 0.19, rz: 0.18, pin: 0.09, pl: 0.008 }, { y: 1.80, rx: 0.17, rz: 0.16, pin: 0.12, pl: 0.006 }] }),
        ...[1, -1].map(s => sleeve(s, { t0: 0.0, t1: 0.56, nu: 80, nv: 60, pleats: 6, pl: t => 0.012 * Math.sin(Math.PI * clamp(t / 0.56)), r: t => 0.055 + 0.105 * Math.pow(Math.sin(Math.PI * clamp((t + 0.03) / 0.60)), 0.7), pin: t => t < 0.02 ? 1 : t > 0.54 ? 0.9 : 0, mat: vis([0.40, 0.66, 9, 0.05]), phys: { bend: 0.08, pressure: 11, damp: 1.2, arms: true, drag: 1 } })),
        ...[1, -1].map(s => boot(s, { top: 0.98, mat: LATEX(0.012, 0.012, 0.014), ease: 0.008 })),
      ];
    },
  },
  {
    title: 'CARRIER BAG', accent: '#fff', note: 'THANK YOU, THANK YOU, THANK YOU.',
    world: { core: [1.25, 0.56, 0.60], edge: [1.05, 0.15, 0.28], wall: [0.55, 0.06, 0.13], amb: [0.13, 0.03, 0.05], key: [1.0, 0.96, 0.92], floor: [0.05, 0.010, 0.018], gloss: 0.85 },
    egg: EGG.white, style: { bell: [0.10, 0.12, 0.42, 0.34, 0], sway: 0.05, hike: 0.15 }, wind: [0, 0, -0.4],
    shoe: { kind: 'stiletto', mat: LATEX(0.62, 0.012, 0.02) },
    patches() {
      const mat = material({ front: [0.86, 0.85, 0.84], thru: [0.62, 0.50, 0.48], rough: 0.36, coat: 0.5, crump: [1.2, 0.9, 0.42, 0.2], pat: 2, patP: [1 / 0.40, 1 / 0.40, 1, 0.55], print: thankYou() });
      const wide = { ...mat, patP: [1 / 0.95, 1 / 0.46, 1, 0.55] }; // the pleats swallow half the width, so the type starts twice as wide
      const tier = (y, r, len, k) => gown({ name: 'tier', nu: 256, nv: 30, pleats: 22 + k * 3, mat: wide, bell: true, th: 0.012 + 0.006 * (3 - k), phys: { bend: 0.05, drag: 1.3, damp: 0.8, shear: 0.25 },
        stations: [{ y, rx: r, rz: r, pin: 1, cz: -0.01 }, { y: y - 0.015, rx: r + 0.03, rz: r + 0.03, pin: 0.3, pl: 0.012, cz: -0.01 }, { y: y - len * 0.55, rx: r + 0.12, rz: r + 0.12, pl: 0.032, cz: -0.01 }, { y: y - len, rx: r + 0.17, rz: r + 0.17, pl: 0.045, cz: -0.01 }] });
      const strap = s => sheet({ name: 'strap', nu: 10, nv: 56, mat, phys: { bend: 0.2, nograb: true }, T: (u, v) => { // the bag's own handles, over the shoulders
        const a = v * Math.PI, w = (u - 0.5) * 0.075; return { p: [s * (0.105 + w * 0.9), 1.44 + 0.165 * Math.sin(a), 0.10 * Math.cos(a) + 0.012], pin: 0.6, th: 0.004, b: B.CHE }; } });
      return [
        gown({ name: 'bodice', nu: 112, nv: 44, mat, phys: { bend: 0.08 }, top: a => 0.02 * Math.cos(a * 2),
          stations: [{ y: 1.465, pin: 0.8, ease: 0.012 }, { y: 1.38, pin: 0.2, ease: 0.012 }, { y: 1.2, pin: 0.7, ease: 0.008 }, { y: 1.12, pin: 0.2, ease: 0.015 }] }),
        tier(1.17, 0.125, 0.30, 0), tier(1.02, 0.225, 0.30, 1), tier(0.86, 0.295, 0.32, 2),
        strap(1), strap(-1),
        ...[1, -1].map(s => boot(s, { top: 0.60, mat: LATEX(0.62, 0.012, 0.02), ease: 0.005 })),
      ];
    },
  },
  {
    title: 'LAUNDRY BAG', accent: '#fff36b', note: 'MARKET CHECK. ZIP STILL BROKEN.',
    world: { core: [1.25, 1.02, 0.42], edge: [1.05, 0.62, 0.06], wall: [0.55, 0.30, 0.02], amb: [0.11, 0.07, 0.018], key: [1.0, 0.97, 0.9], floor: [0.05, 0.030, 0.008], gloss: 0.7 },
    egg: EGG.duck, style: { step: 0.62, lift: 0.12, armOut: 0.44, swing: 0.5, hike: 0.09 },
    shoe: { kind: 'clog', mat: LATEX(0.02, 0.06, 0.32) },
    patches() {
      const mat = material({ front: [0.8, 0.8, 0.8], thru: [0.25, 0.25, 0.3], rough: 0.42, coat: 0.25, crump: [1.4, 1.2, 0.36, 0.14], pat: 1, patP: [6.2, 0, 0, 0] });
      return [
        ...[1, -1].map(s => trouser(s, { mat, r1: 0.30, pl: 0.028, nu: 104, nv: 96, phys: { bend: 0.05, shear: 0.4, drag: 1.1 } })),
        gown({ name: 'jacket', nu: 176, nv: 72, sq: 1, pleats: 5, mat, phys: { bend: 0.12, shear: 0.5, damp: 1 }, th: 0.014,
          stations: [{ y: 1.60, rx: 0.10, rz: 0.10, pin: 1 }, { y: 1.585, rx: 0.24, rz: 0.13, pin: 0.5, sq: 2 }, { y: 1.55, rx: 0.31, rz: 0.17, pin: 0.4, sq: 3 }, { y: 1.45, rx: 0.31, rz: 0.19, pin: 0.05, sq: 3 }, { y: 1.2, rx: 0.29, rz: 0.22, pin: 0.004, sq: 2, pl: 0.008 }, { y: 0.93, rx: 0.30, rz: 0.24, sq: 1, pl: 0.015 }] }),
        ...[1, -1].map(s => sleeve(s, { t0: 0.09, t1: 0.70, nu: 72, nv: 60, r: t => mix(0.12, 0.165, t / 0.6), pin: t => t < 0.12 ? 0.7 : 0, mat, phys: { bend: 0.12, shear: 0.5, arms: true, damp: 1 } })),
      ];
    },
  },
  {
    title: 'CLING FILM', accent: '#d9fff4', note: 'NOTHING TO HIDE. HOOPS SHOWN.',
    world: { core: [0.62, 1.15, 0.92], edge: [0.05, 0.50, 0.42], wall: [0.010, 0.12, 0.12], amb: [0.016, 0.05, 0.055], key: [1.0, 0.98, 1.0], floor: [0.006, 0.018, 0.02], gloss: 0.95 },
    egg: EGG.pearl, style: { bell: [0.16, 0.10, 1.12, 0.56, -0.02], sway: 0.05 }, wind: [0, 0.1, -0.7],
    shoe: { kind: 'stiletto', mat: material({ front: [0.8, 0.84, 0.86], rough: 0.08, metal: 1 }) },
    patches() {
      const film = material({ front: [0.8, 0.9, 0.95], thru: [0.10, 0.12, 0.12], rough: 0.1, coat: 1, film: 0.55, alpha: 0.10, crump: [1.5, 0.7, 0.5, 0.26] });
      const cage = material({ front: [0.85, 0.80, 0.74], rough: 0.4, coat: 0.4, crump: [1, 1, 0, 0], pat: 9, patP: [7, 12, 0.055, 0.02] });
      const hoop = [{ y: 1.2, ease: 0.0, pin: 1 }, { y: 1.12, rx: 0.2, rz: 0.19, pin: 0.6 }, { y: 0.9, rx: 0.40, rz: 0.40, pin: 0.4 }, { y: 0.55, rx: 0.545, rz: 0.545, cz: -0.01, pin: 0.35 }, { y: 0.14, rx: 0.61, rz: 0.63, cz: -0.02, pin: 0.3 }];
      return [
        gown({ name: 'cage', nu: 128, nv: 72, mat: cage, bell: true, phys: { bend: 0.4, nograb: true }, stations: hoop, th: 0.003 }),
        gown({ name: 'bodice', nu: 112, nv: 48, mat: { ...film, alpha: 0.24 }, phys: { bend: 0.05 }, stations: [{ y: 1.575, pin: 0.9 }, { y: 1.5, pin: 0.5, ease: 0.006 }, { y: 1.38, pin: 0.25, ease: 0.008 }, { y: 1.2, pin: 0.7, ease: 0.008 }, { y: 1.1, pin: 0.1, ease: 0.02 }] }),
        gown({ name: 'skirt', nu: 256, nv: 104, pleats: 22, mat: film, bell: true, th: 0.02, phys: { bend: 0.02, drag: 2.4, damp: 0.6, shear: 0.2 },
          stations: [{ y: 1.205, pin: 1, ease: 0.008 }, { y: 1.17, rx: 0.17, rz: 0.16, pin: 0.3, pl: 0.012 }, { y: 0.9, rx: 0.45, rz: 0.45, pl: 0.035 }, { y: 0.5, rx: 0.64, rz: 0.66, cz: -0.05, pl: 0.05 }, { y: 0.03, rx: 0.8, rz: 1.0, cz: -0.35, pl: 0.06 }, { y: 0.02, rx: 1.0, rz: 1.6, cz: -0.95, pl: 0.05 }] }),
        ...[1, -1].map(s => sleeve(s, { t0: 0.0, t1: 0.6, nu: 64, nv: 48, pleats: 7, pl: () => 0.01, r: t => 0.05 + 0.10 * Math.sin(Math.PI * clamp(t / 0.62)), pin: t => t < 0.03 ? 1 : 0, mat: film, phys: { bend: 0.03, pressure: 6, arms: true, drag: 1.5 } })),
      ];
    },
  },
  {
    title: 'TARPAULIN', accent: '#7fb2ff', note: 'LAID ON THE KEEL. EYELETS IN BRASS.',
    world: { core: [1.15, 0.98, 0.78], edge: [0.80, 0.50, 0.28], wall: [0.27, 0.14, 0.07], amb: [0.05, 0.035, 0.025], key: [1.0, 0.96, 0.9], floor: [0.022, 0.016, 0.012], gloss: 0.8 },
    egg: EGG.quail, style: { pose1: 'open', pose2: 'open', armOut: 0.5, swing: 0.25, step: 0.6 }, wind: [0.4, 0.5, -2.6],
    shoe: { kind: 'clog', mat: material({ front: [0.45, 0.36, 0.22], rough: 0.7 }) },
    patches() {
      const mat = material({ front: [0.012, 0.13, 0.62], back: [0.010, 0.10, 0.50], thru: [0.01, 0.10, 0.45], rough: 0.36, coat: 0.35, crump: [1.2, 1.0, 0.42, 0.18], pat: 7, patP: [3.2, 0, 0, 0] });
      // a hull stood on end: sections come to a point along the front
      const hull = gown({ name: 'hull', nu: 224, nv: 104, mat, bell: false, phys: { bend: 0.15, shear: 0.5, damp: 1.4, drag: 0.8 },
        stations: [{ y: 1.52, rx: 0.20, rz: 0.10, pin: 0.8 }, { y: 1.4, rx: 0.19, rz: 0.13, cz: 0.02, pin: 0.4 }, { y: 1.2, rx: 0.135, rz: 0.12, cz: 0.01, pin: 0.5 }, { y: 1.0, rx: 0.22, rz: 0.17, cz: 0.0, pin: 0.06 }, { y: 0.6, rx: 0.30, rz: 0.27, cz: 0.02, pin: 0.03 }, { y: 0.16, rx: 0.33, rz: 0.36, cz: 0.05, pin: 0.02 }] });
      const T = hull.T;
      hull.T = (u, v) => { const r = T(u, v), a = u * TAU, k = Math.exp(-Math.pow(Math.sin(a / 2) * 3.4, 2)) * (Math.cos(a) > 0 ? 1 : 0); r.p[2] += k * mix(0.05, 0.24, v); r.p[0] *= 1 - k * 0.55; return r; };
      const J = JOINT, sh = [J.shoulderX, J.hipY + J.spine + J.chest + J.shoulderY], reach = J.upper + J.fore + 0.02;
      const sail = sheet({ name: 'sail', nu: 200, nv: 112, mat, phys: { bend: 0.03, drag: 3.4, damp: 0.5, shear: 0.4, friction: 0.2, arms: true }, T(u, v) {
        const s = (u - 0.5) * 2, side = Math.sign(s) || 1, span = Math.abs(s) * (sh[0] + reach), t = Math.max(0, span - sh[0]), an = J.armOut;
        const x = side * (Math.min(span, sh[0]) + Math.sin(an) * t), y = sh[1] + 0.05 - Math.cos(an) * t, len = mix(1.9, 1.15, Math.pow(Math.abs(s), 1.6));
        const back = 0.075 + 0.02, drop = Math.min(v * len, Math.max(y - 0.02, 0)), out = v * len - drop;
        const wrist = smooth(J.upper - 0.05, J.upper + 0.05, t);
        return { p: [x * (1 + v * 0.25), y - drop + 0.0, -back - v * 0.30 - out + 0.02 * Math.sin(u * 40) * v], pin: v < 0.015 ? 1 : 0, th: 0.012, ...(t > 0 ? { b: side > 0 ? B.UAL : B.UAR, b1: side > 0 ? B.FAL : B.FAR, w: wrist } : { b: B.CHE }) };
      } });
      return [hull, sail, ruff({ y: 1.57, r0: 0.075, r1: 0.19, n: 9, amp: 0.03, rise: 0.04, nu: 160, nv: 12, mat: { ...mat, pat: 0 } })];
    },
  },
  {
    title: 'TILL RECEIPTS', accent: '#d4ffb0', note: 'ITEMISED. NO REFUNDS.',
    world: { core: [0.42, 1.10, 0.36], edge: [0.03, 0.46, 0.10], wall: [0.006, 0.12, 0.03], amb: [0.012, 0.04, 0.016], key: [1.0, 0.98, 0.94], floor: [0.006, 0.018, 0.008], gloss: 0.9 },
    egg: EGG.hen, style: { sway: 0.055, hike: 0.16, swing: 0.5 }, wind: [0.1, 0.1, -0.7],
    shoe: { kind: 'stiletto', mat: LATEX(0.62, 0.012, 0.02) },
    patches() {
      const mat = material({ front: [0.80, 0.79, 0.76], back: [0.70, 0.69, 0.67], thru: [0.42, 0.42, 0.38], rough: 0.55, coat: 0.12, crump: [1.5, 1.5, 0.10, 0.05], pat: 2, patP: [1, 1 / 0.62, 1, 0.12], print: receipt(), strip: 1 });
      const layer = (y0, y1, ry, rad, hem, n, tilt = 0, th = 0.01) => gown({ name: 'fringe', nu: n * 4, nv: 72, strip: 4, cut: 2, mat: { ...mat, patP: [1, 1 / 0.62, n, 0.12] }, th, phys: { bend: 0.06, drag: 1.7, damp: 0.5, shear: 0.5, friction: 0.2 },
        stations: [{ y: y0, ease: ry, pin: 1 }, { y: y0 - 0.03, ease: ry + 0.012, pin: 0.5 }, { y: mix(y0, y1, 0.4), rx: rad * 0.7, rz: rad * 0.65 }, { y: y1, rx: rad, rz: rad, cz: -tilt * 0.4 }, ...hem] });
      return [
        layer(1.10, 0.05, 0.006, 0.34, [{ y: 0.02, rx: 0.55, rz: 1.05, cz: -0.75 }, { y: 0.02, rx: 0.8, rz: 1.9, cz: -1.55 }], 60, 0.3, 0.008),
        layer(1.26, 0.35, 0.010, 0.29, [], 60, 0, 0.018), layer(1.42, 0.75, 0.012, 0.27, [], 56, 0, 0.028),
        layer(1.56, 1.12, 0.016, 0.25, [], 52, 0, 0.036),
      ];
    },
  },
  {
    title: 'SATSUMA NET', accent: '#ff8a2b', note: 'SOLD BY THE BAG. PEEL TO OPEN.',
    world: { core: [1.25, 0.36, 0.92], edge: [0.78, 0.03, 0.44], wall: [0.24, 0.006, 0.13], amb: [0.05, 0.010, 0.035], key: [1.0, 0.95, 0.95], floor: [0.022, 0.006, 0.016], gloss: 0.9 },
    egg: { ...EGG.white, shell: [0.85, 0.24, 0.02], speck: [0.7, 0.16, 0.01], scale: 30, amount: 0.42, gloss: 0.36 }, style: { sway: 0.055, hike: 0.17, armOut: 0.1 }, wind: [0, 0, -0.5],
    shoe: { kind: 'stiletto', mat: LATEX(0.80, 0.16, 0.0) }, glove: LATEX(0.80, 0.16, 0.0),
    patches() {
      const net = p => material({ front: [0.95, 0.15, 0.005], thru: [0.3, 0.05, 0.0], rough: 0.4, coat: 0.3, crump: [1, 1, 0, 0], pat: 4, patP: [p, 0.10, 0, 0] });
      const latex = LATEX(0.80, 0.16, 0.0);
      return [
        gown({ name: 'sheath', nu: 160, nv: 112, mat: latex, phys: { bend: 0.1, damp: 1.5, shear: 0.4 }, top: a => 0.03 * Math.cos(a * 2),
          stations: [{ y: 1.46, pin: 0.8, ease: 0.004 }, { y: 1.34, pin: 0.5 }, { y: 1.2, pin: 0.6 }, { y: 1.05, pin: 0.4, ease: 0.004 }, { y: 0.8, rx: 0.165, rz: 0.125, pin: 0.03 }, { y: 0.45, rx: 0.15, rz: 0.13 }, { y: 0.2, rx: 0.2, rz: 0.2, cz: -0.03 }, { y: 0.03, rx: 0.34, rz: 0.42, cz: -0.14, pl: 0.02 }] }),
        gown({ name: 'sack', nu: 256, nv: 128, pleats: 11, mat: net(17), phys: { bend: 0.04, drag: 0.8, damp: 0.8, arms: true, shear: 0.05, pressure: 0.8 }, th: 0.016,
          stations: [{ y: 2.24, rx: 0.10, rz: 0.10, pin: 0.12, pl: 0.03 }, { y: 2.12, rx: 0.02, rz: 0.02, pin: 1 }, { y: 2.06, rx: 0.06, rz: 0.06, pin: 0.2, pl: 0.01 }, { y: 1.9, rx: 0.24, rz: 0.24, pin: 0.02, pl: 0.02 }, { y: 1.6, rx: 0.40, rz: 0.36, pin: 0.012, pl: 0.03 }, { y: 1.1, rx: 0.56, rz: 0.50, pin: 0.006, pl: 0.045 }, { y: 0.5, rx: 0.54, rz: 0.52, cz: -0.04, pin: 0.003, pl: 0.045 }, { y: 0.15, rx: 0.40, rz: 0.42, cz: -0.06, pin: 0.003, pl: 0.03 }, { y: 0.03, rx: 0.45, rz: 0.6, cz: -0.15, pl: 0.03 }] }),
        ...longGloves(latex, 0.06),
      ];
    },
  },
  {
    title: 'VIDEO TAPE', accent: '#ffffff', note: 'FINGERBOARD BODICE. PLEASE PLAY.', touch: 'strings',
    world: { core: [1.05, 1.10, 1.20], edge: [0.52, 0.60, 0.74], wall: [0.16, 0.19, 0.25], amb: [0.035, 0.042, 0.055], key: [1.0, 0.98, 0.96], floor: [0.020, 0.022, 0.026], gloss: 0.95 },
    egg: EGG.emu, style: { sway: 0.055, hike: 0.15, swing: 0.45 }, wind: [0.5, 0.2, -1.1],
    shoe: { kind: 'stiletto', mat: BLACK_PATENT },
    patches() {
      const tape = material({ front: [0.035, 0.020, 0.013], back: [0.012, 0.011, 0.012], rough: 0.16, metal: 0.35, coat: 1, crump: [2, 0.6, 0.08, 0.03] });
      const ebony = material({ front: [0.022, 0.016, 0.013], rough: 0.24, coat: 0.7, crump: [1, 1, 0.02, 0.01], pat: 10, patP: [16, 0, 0, 0] });
      const fall = (y0, ease, stations, n, nv, th, phys = {}) => gown({ name: 'tape', nu: n * 2, nv, strip: 2, cut: 1, mat: tape, th, phys: { bend: 0.03, drag: 1.5, damp: 0.35, shear: 0.4, friction: 0.1, ...phys }, stations: [{ y: y0, ease, pin: 1 }, ...stations] });
      return [
        gown({ name: 'fingerboard', nu: 112, nv: 48, mat: ebony, phys: { bend: 0.3, nograb: true }, top: a => 0.10 * Math.exp(-Math.pow(Math.sin(a / 2) * 3, 2)) + 0.02 * Math.cos(2 * a),
          stations: [{ y: 1.46, pin: 0.95, ease: 0.006 }, { y: 1.34, pin: 0.9, ease: 0.006 }, { y: 1.2, pin: 0.95, ease: 0.006 }, { y: 1.12, pin: 0.9, ease: 0.008 }] }),
        fall(1.17, 0.012, [{ y: 1.1, rx: 0.22, rz: 0.19, pin: 0.1 }, { y: 0.75, rx: 0.36, rz: 0.34 }, { y: 0.3, rx: 0.46, rz: 0.46 }, { y: 0.02, rx: 0.6, rz: 0.75, cz: -0.25 }, { y: 0.02, rx: 1.0, rz: 2.1, cz: -1.55 }], 208, 72, 0.010),
        fall(1.185, 0.016, [{ y: 1.12, rx: 0.24, rz: 0.21, pin: 0.1 }, { y: 0.75, rx: 0.40, rz: 0.38 }, { y: 0.25, rx: 0.5, rz: 0.52, cz: -0.04 }], 208, 48, 0.018),
        fall(1.545, 0.01, [{ y: 1.5, rx: 0.2, rz: 0.13, pin: 0.05 }, { y: 1.3, rx: 0.27, rz: 0.2 }, { y: 0.9, rx: 0.3, rz: 0.25, cz: -0.02 }], 144, 40, 0.026, { arms: true }),
      ];
    },
  },
  {
    title: 'BUBBLE WRAP', accent: '#ff5c8f', note: 'DO NOT POP THE GARMENT.', touch: 'pops',
    world: { core: [0.78, 1.05, 1.25], edge: [0.20, 0.55, 1.0], wall: [0.05, 0.17, 0.40], amb: [0.03, 0.06, 0.11], key: [1.0, 0.97, 0.94], floor: [0.012, 0.028, 0.05], gloss: 0.85 },
    egg: EGG.duck, style: { step: 0.52, lift: 0.13, sway: 0.03, hike: 0.07, armOut: 0.55, swing: 0.35 },
    shoe: { kind: 'clog', mat: LATEX(0.85, 0.10, 0.30) }, glove: LATEX(0.85, 0.10, 0.30),
    patches() {
      const mat = material({ front: [0.92, 0.26, 0.42], thru: [0.30, 0.08, 0.12], rough: 0.16, coat: 1, alpha: 0.34, crump: [1.2, 1, 0.12, 0.06], pat: 5, patP: [30, 0, 0, 0] });
      const lump = (y0, y1, r, k) => gown({ name: 'lump', nu: 176, nv: 48, pleats: 9 + k, mat, phys: { bend: 0.06, pressure: 26, damp: 1.6, drag: 0.8, arms: false }, th: 0.012,
        stations: [{ y: y0, ease: 0.012, pin: 1 }, { y: y0 - 0.015, rx: r * 0.72, rz: r * 0.7, pin: 0.05, pl: 0.006 }, { y: (y0 + y1) / 2, rx: r, rz: r * 0.97, pin: 0.012, pl: 0.012 }, { y: y1 + 0.015, rx: r * 0.72, rz: r * 0.7, pin: 0.05, pl: 0.006 }, { y: y1, ease: 0.016, pin: 1 }] });
      return [
        lump(1.57, 1.26, 0.34, 0), lump(1.25, 0.90, 0.43, 1), lump(0.89, 0.56, 0.40, 2),
        ...[1, -1].map(s => sleeve(s, { t0: 0.02, t1: 0.52, nu: 72, nv: 52, pleats: 5, pl: t => 0.008, r: t => 0.05 + 0.10 * Math.pow(Math.abs(Math.sin(TAU * clamp(t / 0.52))), 0.6), pin: t => t < 0.04 || t > 0.5 || Math.abs(t - 0.26) < 0.012 ? 0.9 : 0, mat, phys: { bend: 0.06, pressure: 24, damp: 1.6, arms: true } })),
        ...[1, -1].map(s => boot(s, { top: 0.86, mat: LATEX(0.85, 0.10, 0.30), ease: 0.006 })),
      ];
    },
  },
  {
    title: 'THE BRIDE', accent: '#fff6e6', note: 'TWO-PLY. QUILTED. UNREPEATABLE.',
    world: { core: [1.30, 1.16, 0.98], edge: [1.02, 0.70, 0.50], wall: [0.46, 0.27, 0.17], amb: [0.11, 0.085, 0.075], key: [1.0, 0.96, 0.90], floor: [0.055, 0.042, 0.036], gloss: 0.8 },
    egg: EGG.pearl, style: { step: 0.5, bell: [0.18, 0.11, 1.15, 0.52, -0.05], sway: 0.03, hike: 0.08, swing: 0.15, lean: 0.05, arms: [0.42, 0.02, -0.55, 0.95, 0.85] }, wind: [0, 0.05, -0.5],
    shoe: { kind: 'stiletto', mat: material({ front: [0.85, 0.83, 0.8], rough: 0.3, coat: 0.6 }) }, glove: material({ front: [0.86, 0.85, 0.83], rough: 0.5, coat: 0.2 }),
    props(scene, body) { return [[scene.roll, M.chain(body.bones[B.CHE], M.t(0.02, -0.29, 0.365), M.ry(Math.PI / 2)), this.paper ||= material({ front: [0.88, 0.86, 0.84], rough: 0.9 })]]; },
    patches() {
      const mat = material({ front: [0.88, 0.86, 0.84], thru: [0.48, 0.43, 0.40], rough: 0.85, sheen: 0.35, crump: [1.4, 1.2, 0.16, 0.08], pat: 8 });
      const veil = material({ front: [0.92, 0.94, 0.96], thru: [0.12, 0.12, 0.12], rough: 0.14, coat: 0.9, film: 0.1, alpha: 0.10, crump: [1.2, 0.6, 0.35, 0.18] });
      return [
        gown({ name: 'bodice', nu: 112, nv: 44, mat, phys: { bend: 0.08 }, stations: [{ y: 1.57, pin: 0.9, ease: 0.004 }, { y: 1.5, pin: 0.4, ease: 0.008 }, { y: 1.38, pin: 0.3, ease: 0.008 }, { y: 1.2, pin: 0.7, ease: 0.008 }, { y: 1.13, pin: 0.3, ease: 0.015 }] }),
        gown({ name: 'skirt', nu: 288, nv: 120, pleats: 24, mat, bell: true, phys: { bend: 0.05, drag: 1.0, damp: 0.9, friction: 0.12, shear: 0.3 },
          stations: [{ y: 1.205, pin: 1, ease: 0.006 }, { y: 1.18, pin: 0.6, ease: 0.02, pl: 0.008 }, { y: 1.08, rx: 0.32, rz: 0.28, cz: -0.02, pl: 0.03 }, { y: 0.7, rx: 0.56, rz: 0.54, cz: -0.06, pl: 0.05 }, { y: 0.03, rx: 0.80, rz: 0.95, cz: -0.28, pl: 0.06 }, { y: 0.02, rx: 1.0, rz: 1.75, cz: -1.05, pl: 0.05 }, { y: 0.02, rx: 1.1, rz: 2.4, cz: -1.75, pl: 0.045 }] }),
        gown({ name: 'veil', nu: 192, nv: 72, pleats: 10, mat: veil, phys: { bend: 0.02, drag: 2.6, damp: 0.5, shear: 0.2, arms: true }, th: 0.014,
          stations: [{ y: 2.06, rx: 0.01, rz: 0.01, pin: 1 }, { y: 2.03, rx: 0.10, rz: 0.10, pin: 0.5, cz: -0.01 }, { y: 1.9, rx: 0.18, rz: 0.19, pin: 0.02, pl: 0.008 }, { y: 1.55, rx: 0.32, rz: 0.31, cz: -0.02, pl: 0.025 }, { y: 1.12, rx: 0.42, rz: 0.42, cz: -0.06, pl: 0.035 }] }),
        gown({ name: 'streamers', nu: 40, nv: 128, strip: 5, cut: 1, arc: [Math.PI - 0.9, Math.PI + 0.9], mat, phys: { bend: 0.05, drag: 1.8, damp: 0.5, shear: 0.5, friction: 0.08 }, th: 0.03,
          stations: [{ y: 1.17, ease: 0.03, pin: 1 }, { y: 1.1, rx: 0.32, rz: 0.30, cz: -0.02, pin: 0.1 }, { y: 0.7, rx: 0.60, rz: 0.60, cz: -0.08 }, { y: 0.05, rx: 0.85, rz: 1.05, cz: -0.30 }, { y: 0.03, rx: 1.2, rz: 3.6, cz: -2.0 }] }),
        sheet({ name: 'ply', nu: 7, nv: 72, mat, phys: { bend: 0.08, drag: 1.4, shear: 0.5, damp: 0.6 }, T: (u, v) => { // running off the roll she carries
          const w = (u - 0.5) * 0.10; return { p: [w + 0.02, Math.max(1.02 - v * 1.7, 0.03), 0.42 + Math.max(0, v * 1.7 - 0.99) * 0.9], pin: v < 0.02 ? 1 : 0, th: 0.02, b: B.CHE }; } }),
        ...longGloves(this.glove, 0.02),
      ];
    },
  },
];
LOOKS.forEach((L, i) => { L.no = i + 1; });

/** The designer takes a bow: one small, plain, undressed egg. */
const DESIGNER = {
  no: 13, title: 'THE DESIGNER', note: 'WEARS NOTHING.', accent: '#fff',
  world: { core: [1.35, 1.02, 0.34], edge: [1.10, 0.52, 0.03], wall: [0.50, 0.21, 0.012], amb: [0.11, 0.065, 0.02], key: [1.0, 0.95, 0.86], floor: [0.05, 0.026, 0.008], gloss: 0.85 },
  egg: { ...EGG.hen, size: 0.10, amount: 0.24 }, style: {}, patches: () => [],
};

/** Before the show the front egg is the invitation. */
const INVITATION = {
  no: 0, title: '', note: '', world: { core: [0.5, 0.42, 0.3], edge: [0.2, 0.12, 0.05], wall: [0.03, 0.018, 0.01], amb: [0.030, 0.022, 0.016], key: [1.0, 0.93, 0.84], floor: [0.016, 0.012, 0.010], gloss: 0.95 },
  egg: { ...EGG.white, shell: [0.72, 0.62, 0.50], speck: [0.46, 0.30, 0.18], amount: 0.17, scale: 13, stamp: 0.86 }, style: {}, patches: () => [],
};
