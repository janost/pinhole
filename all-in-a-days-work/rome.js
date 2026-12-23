// The works, one by one. Metres east and north of Piazza Venezia, years with BC negative.
import { Works, M, FOREVER } from './build.js';
import { random, clamp } from './gl.js';
const PI = Math.PI;

export function* rome(d, ground) {
  const w = new Works(ground), r = random(1870);
  const S = (name, x, n, deg, r, label, o = {}) => w.site(name, x, n, deg, { r, label, ...o });

  // ---------- the arena ----------
  {
    S('colosseum', 720, -477, 158, 130, 'The Colosseum');
    const N = 64, up = (b, h, o) => w.part(b, 9, h, o), ru = 94, rv = 78;
    const north = { n: 34, a0: PI + .05, a1: 2 * PI + .12, bays: 41, rows: 3 }, south = { n: 30, a0: .12, a1: PI + .05, bays: 39, rows: 3 };
    // the south side came down in the earthquake of 1349
    for (const [o, x] of [[north, {}], [south, { d: 1349, dd: 3 }]]) { up(71, 50, x); w.ring(0, 0, ru, rv, -3, ru, rv, 38, M.ARCADE, o); w.ring(0, 0, ru, rv, 38, ru, rv, 50, M.STONE, { ...o, bays: 0 }); w.ring(0, 0, ru - 3, rv - 3, 0, ru - 3, rv - 3, 50, M.STONE, { ...o, bays: 0, inside: true }); w.ring(0, 0, ru, rv, 50, ru - 3, rv - 3, 50, M.STONE, { ...o, bays: 0 }); }
    up(70, 38); w.ring(0, 0, 81, 65, -3, 81, 65, 25, M.ARCADE, { n: N, bays: 80, rows: 2 });
    up(72, 44, { d: 560, dd: 800, ruin: .52 }); w.bowl(0, 0, 92, 76, .47, 4, 44, { n: N }); w.ring(0, 0, 43, 36, -1, 43, 36, 4.2, M.STONE, { n: N, inside: true });
    up(79, 2, { d: 1874, dd: 4 }); w.disc(0, 0, .6, 43, 36, M.SAND, 40);
    w.part(1874, 6, 4); for (let i = -4; i <= 4; i++) w.box(0, i * 6.5, 0, 74 * Math.sqrt(1 - (i / 5.4) ** 2), 1.6, 4.5, M.BRICK);
    w.part(81, 5, 54, { d: 430, dd: 20 }); w.ring(0, 0, 91, 75, 50.5, 50, 40, 45, M.AWNING, { n: 48, a0: -.4, a1: PI * 1.05 }); for (let i = 0; i < 40; i++) { const t = i / 40 * 2 * PI; w.column(95 * Math.cos(t), 79 * Math.sin(t), 40, .5, 17, M.WOOD, 4); }
    w.cageRing(70, 11, 0, 0, 99, 83, 50);
    // still there, still being cleaned
    w.part(2013, 1.5, 54, { d: 2016.5, dd: 1 }); w.ring(0, 0, 97, 81, -1, 97, 81, 52, M.SCAFFOLD, { n: 14, a0: 4.4, a1: 5.8 });
    S('colossus', 632, -400, 20, 25, 'The Colossus, thirty metres of gilded bronze');
    w.part(66, 6, 40, { d: 440, dd: 6 }); w.box(0, 0, -1, 14, 14, 6); for (const e of [1.6, -1.6]) w.ring(0, e, 1.6, 1.6, 5, 1.9, 1.9, 19, M.GOLD, { n: 8 }); w.ring(0, 0, 3, 3.6, 18, 3.2, 4.6, 29, M.GOLD, { n: 10 }); w.ring(0, 4.6, 1.2, 1.2, 17, 1.2, 1.2, 28, M.GOLD, { n: 6 }); w.ring(1, -6, .9, .9, 27, 1.1, 1.1, 38, M.GOLD, { n: 6 }); w.dome(0, 0, 30, 2.1, 4, M.GOLD, { n: 10, k: 4 }); w.ring(0, 0, 4, 4, 34, 1.8, 1.8, 32.5, M.GOLD, { n: 7 });
  }
  yield w;
  // ---------- the Forum ----------
  {
    const T = (name, x, n, deg, b, dur, label, f, r = 45, o) => { S(name, x, n, deg, r, label); w.part(b, dur, 30, { d: 480 + Math.abs(x * 7 + n * 13) % 160, dd: 60, ruin: .12 + (Math.abs(x * 3 + n) % 7) * .03, ...o }); f(); };
    S('forumfloor', 175, -232, -36, 170, 'The Forum'); w.part(-590, 20, 1, { d: 620, dd: 200 }); w.box(0, 0, -3, 170, 62, 3.4, M.STONE);
    // the cows had it for five hundred years
    S('cows', 175, -235, -36, 150, 'The Cow Field, as the Forum was called for five hundred years'); for (let i = 0; i < 46; i++) { const u = (r() - .5) * 230, v = (r() - .5) * 74, a = r() * 6.28, c = Math.cos(a), q = Math.sin(a), m = r() < .7 ? M.WHITE : M.WOOD; w.part(940 + r() * 60, 3, 6, { d: 1560 + r() * 220 }); w.box(u, v, .8, 4.6, 2, 2.2, m, m, { a }); w.box(u + c * 3, v + q * 3, 1.6, 1.8, 1, 1.4, m, m, { a }); for (const e of [1, -1]) w.box(u + e * c * 1.7, v + e * q * 1.7, -1, .7, 1.4, 2, m, -1, { a }); }
    T('saturn', 60, -215, 45, -497, 14, 'Temple of Saturn', () => w.temple(0, 0, 0, 34, 22, 11, { podium: 6, side: 9 }), 40, { ruin: .7 });
    T('concord', 38, -160, -40, -367, 10, 'Temple of Concord', () => w.temple(0, 0, 0, 26, 42, 11, { podium: 4 }));
    T('castor', 172, -286, 50, -484, 9, 'Temple of Castor', () => w.temple(0, 0, 0, 44, 27, 13, { podium: 6, side: 11, front: 8 }), 45, { ruin: .3 });
    T('vesta', 232, -290, 0, -640, 10, 'Vesta. The fire was not to go out', () => { w.cyl(0, 0, 0, 8, 2.5, M.STONE, 18); w.cyl(0, 0, 2.5, 4.6, 6, M.MARBLE, 14); for (let i = 0; i < 14; i++) w.column(7 * Math.cos(i / 7 * PI), 7 * Math.sin(i / 7 * PI), 2.5, .4, 6); w.ring(0, 0, 8, 8, 8.5, 1.2, 1.2, 12, M.TILE, { n: 18 }); });
    T('caesar', 238, -250, 144, -30, 4, 'Temple of Caesar', () => w.temple(0, 0, 0, 28, 24, 10, { podium: 4 }));
    T('faustina', 290, -212, 234, 141, 6, 'Temple of Antoninus and Faustina, now a church', () => w.temple(0, 0, 0, 34, 20, 14, { podium: 5, deep: 3 }), 40, { d: FOREVER, ruin: 0 });
    T('aemilia', 195, -165, -36, -179, 8, 'Basilica Aemilia', () => { w.hall(0, 0, 0, 92, 30, 20, { m: M.ARCADE, roof: M.TILE }); w.stoa(-46, -17, 46, -17, 6, 9); }, 70, { d: 410 });
    T('julia', 92, -272, -36, -54, 8, 'Basilica Julia', () => w.hall(0, 0, 0, 98, 46, 21, { m: M.ARCADE }), 70, { d: 410 });
    T('curia', 128, -138, -40, -44, 5, 'The Senate', () => { w.box(0, 0, 0, 18, 26, 21, M.BRICK, -1); w.gable(0, 0, 21, 18, 26, 5, M.TILE, M.BRICK, .5, 0); }, 30, { d: FOREVER, ruin: 0 });
    T('tabularium', 5, -185, 50, -78, 5, 'The records office', () => w.box(0, 0, -4, 24, 72, 20, M.ARCADE, M.TILE, { bays: 4, rows: 2 }), 45, { d: 1144, ruin: 0 });
    const arch = { titus: 'Arch of Titus', severus: 'Arch of Septimius Severus', constantine: 'Arch of Constantine' };
    for (const [n, x, y, a, b, l, h, k] of [['titus', 422, -425, 23, 81, 14, 15, 1], ['severus', 103, -185, 54, 203, 23, 21, 3], ['constantine', 595, -526, 77, 315, 26, 21, 3]]) {
      S(n, x, y, a + 90, 25, arch[n]); w.part(b - 2, 3, h);
      const m = M.MARBLE, t = 7; for (const e of k === 1 ? [1, -1] : [-1, -.36, .36, 1]) w.box(e * l * (k === 1 ? .33 : .42), 0, -1, l * (k === 1 ? .34 : Math.abs(e) < 1 ? .12 : .14), t, h * .72, m);
      w.box(0, 0, h * .64, l, t, h * .36, m); for (const e of [-.44, -.16, .16, .44]) for (const f of [1, -1]) w.column(e * l, f * (t / 2 + .6), 0, .5, h * .66);
    }
    S('maxentius', 415, -300, -36, 75, 'Basilica of Maxentius');
    w.part(307, 6, 35, { d: 1349, dd: 3 }); w.box(0, -20, -2, 92, 22, 27, M.BRICKARCH, -1, { bays: 3 }); for (const e of [-1, 0, 1]) w.barrel(e * 30, -20, 24, 26, 22, 4, M.LEAD, PI / 2); w.box(0, 2, -2, 92, 24, 33, M.WINDOWS, -1); for (const e of [-1, 0, 1]) w.gable(e * 30, 2, 31, 25, 30, 7, M.TILE, M.BRICK, 0, PI / 2);
    w.part(307, 6, 30); w.box(0, 30, -2, 92, 3, 27, M.BRICK); for (const e of [-1.5, -.5, .5, 1.5]) w.box(e * 30, 22, -2, 4, 17, 25, M.BRICK); for (const e of [-1, 0, 1]) w.barrel(e * 30, 22, 13, 17, 27, 12, M.LEAD, PI / 2);
    w.cage(306, 7, 0, 5, 98, 62, 34);
    S('venusroma', 540, -416, -28, 95, 'Temple of Venus and Rome, designed by the emperor'); w.part(123, 14, 32, { d: 850, dd: 60, ruin: .22 }); w.box(0, 0, -6, 145, 100, 9, M.STONE); w.temple(0, 0, 3, 105, 50, 17, { front: 10, side: 18, podium: 2, r: .95, roof: M.GOLD }); w.columns(-70, 47, 70, 47, 22, 3, .6, 10); w.columns(-70, -47, 70, -47, 22, 3, .6, 10); w.cage(122, 15, 0, 0, 114, 58, 32);
  }
  yield w;
  // ---------- the emperors' forums ----------
  {
    const court = (l, b, h, o) => { w.part(b, 6, h + 4, o); w.box(0, 0, -3, l[0], l[1], 3.3, M.STONE); w.stoa(-l[0] / 2, l[1] / 2, l[0] / 2, l[1] / 2, -10, h); w.stoa(-l[0] / 2, -l[1] / 2, l[0] / 2, -l[1] / 2, 10, h); };
    S('caesarforum', 116, -100, -43, 85, 'Forum of Caesar'); court([140, 60], -50, 10, { d: 540, dd: 80, ruin: .1 }); w.temple(-46, 0, 0, 34, 24, 12, { front: 8, side: 9, podium: 5 });
    S('augustusforum', 275, -8, 227, 85, 'Forum of Augustus'); court([118, 90], -8, 13, { d: 540, dd: 100, ruin: .12 }); w.temple(-34, 0, 0, 42, 34, 17, { front: 8, side: 8, podium: 4 }); w.box(-60, 0, -2, 3, 104, 32, M.TUFA);
    S('peace', 300, -140, -38, 95, 'Temple of Peace'); court([112, 98], 72, 10, { d: 530, dd: 60, ruin: .1 });
    S('trajan', 126, 74, 137, 170, 'Forum of Trajan');
    court([118, 92], 107, 13, { d: 800, dd: 90, ruin: .1 });
    w.part(108, 6, 34, { d: 801, dd: 40, ruin: .14 }); w.box(76, 0, -2, 30, 150, 14, M.MARBLE, -1); w.box(76, 0, 10, 26, 146, 15, M.WINDOWS, -1); w.gable(76, 0, 25, 146, 27, 7, M.GOLD, M.MARBLE, .6, PI / 2); w.gable(76, 0, 11, 152, 44, 4, M.TILE, M.MARBLE, .6, PI / 2);
    w.part(120, 6, 34, { d: 801, dd: 60, ruin: .1 }); w.temple(140, 0, 0, 44, 36, 18, { front: 8, side: 9, podium: 4, a: PI });
    S('column', 63, 144, 0, 20, 'Trajan’s Column. The whole war, start to finish, on a ribbon'); w.part(110, 3, 42); w.box(0, 0, -2, 7, 7, 8); w.ring(0, 0, 2, 2, 6, 1.8, 1.8, 34, M.MARBLE, { n: 14, bays: 4, rows: 22 }); w.box(0, 0, 34, 4.4, 4.4, 1.5); w.ring(0, 0, .8, .8, 35.5, .5, .5, 40, M.BRONZE, { n: 6 });
    S('markets', 218, 112, 226, 70, 'Trajan’s Markets'); const half = { n: 20, a0: PI * .5, a1: PI * 1.5 }, shops = { ...half, bays: 18, rows: 2, inside: true };
    w.part(106, 6, 30); w.ring(0, 0, 32, 32, -2, 32, 32, 12, M.BRICKARCH, shops); w.ring(0, 0, 38, 38, 12, 38, 38, 22, M.BRICKARCH, shops); w.ring(0, 0, 32, 32, 12, 38, 38, 12, M.STONE, half); w.ring(0, 0, 38, 38, 22, 48, 48, 24, M.TILE, half); w.box(-54, 18, 0, 16, 40, 28, M.BRICKARCH, M.TILE, { bays: 3, rows: 3 });
    w.part(1210, 12, 62); w.box(-50, -14, 0, 11, 11, 46, M.BRICK); w.box(-50, -14, 46, 8.5, 8.5, 9, M.BRICK);  // Torre delle Milizie
    w.cage(105, 9, 0, 0, 118, 100, 20);
  }
  yield w;
  // ---------- the hills ----------
  {
    S('jupiter', -141, -255, -52, 60, 'Jupiter, Best and Greatest'); w.part(-534, 25, 34, { d: 470, dd: 60, ruin: .12, gone: 1000 }); w.temple(0, 0, 0, 62, 54, 17, { front: 6, side: 7, podium: 5, deep: 3, r: 1.3, roof: M.GOLD });
    w.cage(-534, 25, 0, 0, 68, 60, 32);
    S('juno', -15, -62, -40, 40, 'Juno Moneta. The geese lived here'); w.part(-344, 6, 22, { d: 460, dd: 60, ruin: .1, gone: 1200 }); w.temple(0, 0, 0, 34, 22, 11, { podium: 4 });
    S('aracoeli', -18, -62, 20, 45, 'Aracoeli'); w.part(1250, 14, 30); w.hall(0, 0, 0, 62, 26, 24, { m: M.BRICK }); w.part(1348, 3, 20); w.steps(-52, 0, -18, 42, 14, 19, 12, M.STONE, 1);
    S('capitol', -45, -135, 138, 60, 'The Capitol, repaved by Michelangelo'); w.part(1144, 12, 40); w.box(-34, 0, -2, 22, 52, 25, M.WINDOWS, M.TILE); w.part(1546, 30, 40); w.box(-34, 0, 20, 20, 50, 4, M.STONE); w.box(-36, 0, 23, 8, 8, 18, M.STONE); w.box(4, 32, -2, 52, 14, 20, M.WINDOWS, M.TILE); w.part(1603, 40, 24); w.box(4, -32, -2, 52, 14, 20, M.WINDOWS, M.TILE); w.part(1548, 5, 2); w.disc(8, 0, .7, 24, 18, M.WHITE); w.box(8, 0, 0, 3, 1.5, 6, M.BRONZE);
    S('palatine', 330, -690, -40, 190, 'The Palatine, where palaces get their name');
    const pal = { d: 560, dd: 200, ruin: .34 };
    w.part(16, 16, 30, pal); w.box(-60, 60, -8, 90, 70, 26, M.BRICKARCH, M.TILE, { bays: 12, rows: 2 }); w.gable(-60, 60, 18, 90, 34, 7);
    w.part(82, 10, 44, pal); w.box(10, 40, -8, 44, 60, 40, M.BRICK, -1); w.gable(10, 40, 32, 60, 46, 11, M.GOLD, M.MARBLE, .6, PI / 2); w.box(-6, -14, -8, 60, 30, 24, M.MARBLE, M.TILE); w.stoa(-20, 8, 40, 8, -8, 10); w.box(66, -20, -8, 50, 110, 24, M.WINDOWS, -1); w.hip(66, -20, 16, 52, 112, 8, M.TILE, 0, .5); w.box(66, -20, 10, 26, 80, 1, M.EARTH);
    w.part(84, 10, 40, pal); w.box(20, -88, -30, 170, 26, 50, M.BRICKARCH, M.STONE, { bays: 18, rows: 4 }); w.box(110, -10, -10, 34, 140, 16, M.BRICKARCH, M.EARTH, { bays: 3, rows: 1 }); w.columns(96, -76, 96, 56, 18, 6, .6, 8);
    w.part(200, 9, 42, pal); w.box(112, -100, -34, 60, 40, 60, M.BRICKARCH, M.STONE, { bays: 6, rows: 5 });
    w.part(-28, 4, 26, { d: 363, dd: 8, ruin: .1 }); w.temple(-70, -50, 0, 40, 26, 14, { podium: 4, a: -PI / 2 });
    w.cage(82, 12, 40, 0, 120, 130, 40);
    S('claudius', 800, -790, 10, 130, 'Temple of Claudius'); w.part(54, 20, 34, { d: 600, dd: 150, ruin: .3 }); w.box(0, 0, -12, 190, 160, 14, M.ARCADE, M.EARTH, { bays: 22, rows: 1 }); w.temple(-20, 0, 2, 50, 32, 15, { podium: 4 }); w.columns(-90, 74, 90, 74, 26, 2, .6, 8); w.columns(-90, -74, 90, -74, 26, 2, .6, 8);
  }
  yield w;
  // ---------- games and theatres ----------
  {
    const track = (L, W, k, H, m, bays) => {                 // two straight stands and a round end at +u
      const a = L / 2 - W / 2, end = { n: 18, a0: -PI / 2, a1: PI / 2 };
      for (const e of [1, -1]) { const y = e * W / 2, i = e * (W / 2 - k), p = [-L / 2, a], [s, t] = e < 0 ? p : p.reverse(); w.quad([s, y, -4], [t, y, -4], [t, y, H], [s, y, H], m, 0, 0, bays, 3); w.quad([s, y, H], [t, y, H], [t, i, 3], [s, i, 3], M.SEATS, 0, 0, 60, k); }
      w.ring(a, 0, W / 2, W / 2, -4, W / 2, W / 2, H, m, { ...end, bays: Math.round(bays * W / L * 1.4), rows: 3 }); w.ring(a, 0, W / 2 - k, W / 2 - k, 3, W / 2, W / 2, H, M.SEATS, end);
    };
    S('circus', 175, -945, -42, 340, 'Circus Maximus. Room for a quarter of a million');
    w.part(-600, 30, 3, { d: 560, dd: 160 }); w.box(-20, 0, -4, 560, 82, 4.4, M.SAND);
    w.part(-329, 60, 10, { d: 95, dd: 6 }); track(600, 128, 24, 9, M.WOOD, 90);
    w.part(-8, 3, 28, { d: 549, dd: 60 }); w.box(-10, 0, 0, 330, 7, 1.8, M.MARBLE); w.ring(-60, 0, 1.4, 1.4, 1.8, .8, .8, 26, M.STONE, { n: 4 }); w.part(355, 3, 36, { d: 549, dd: 30 }); w.ring(20, 0, 1.6, 1.6, 1.8, .9, .9, 34, M.STONE, { n: 4 });
    w.part(97, 9, 30, { d: 550, dd: 300, ruin: .22, gone: 1400 }); track(620, 138, 28, 27, M.ARCADE, 92); w.box(-310, 0, -3, 12, 120, 12, M.ARCADE, M.STONE, { bays: 2 });
    w.part(1934, 6, 1.5); w.ring(-10, 0, 270, 46, 1.4, 262, 38, 1.4, M.SAND, { n: 60 });
    S('stadium', -855, 500, 95, 150, 'Stadium of Domitian. Its shape is still there: Piazza Navona'); w.part(82, 6, 24, { d: 570, dd: 180, ruin: .25, gone: 1200 }); w.box(0, 0, -3, 240, 56, 3.4, M.SAND); track(275, 106, 26, 20, M.ARCADE, 40);
    w.part(1648, 4, 26); w.ring(0, 0, 1.2, 1.2, 8, .7, .7, 25, M.STONE, { n: 4 }); w.cyl(0, 0, -1, 9, 2, M.WHITE, 16, M.WATER); w.box(0, 0, 0, 5, 5, 8, M.STONE); w.cyl(70, 0, -1, 8, 1.8, M.WHITE, 14, M.WATER); w.cyl(-70, 0, -1, 8, 1.8, M.WHITE, 14, M.WATER);
    const stage = { n: 30, a0: PI / 2, a1: PI * 1.5 };
    const theatre = (R, H, b, dur, bays, o) => { w.part(b, dur, H, o); w.ring(0, 0, R, R, -3, R, R, H, M.ARCADE, { ...stage, bays, rows: 3 }); w.ring(0, 0, R * .3, R * .3, 2, R - 1, R - 1, H, M.SEATS, stage); };
    S('pompey', -795, 92, 5, 150, 'Theatre of Pompey. Caesar was stabbed at the far end of it');
    theatre(76, 34, -61, 6, 44, { d: 560, dd: 200, ruin: .3, gone: 1100 }); w.box(12, 0, -2, 22, 130, 24, M.MARBLE, M.TILE); w.temple(-70, 0, 26, 34, 24, 10, { podium: 3 });
    w.part(-59, 6, 14, { d: 540, dd: 60 }); w.stoa(26, 55, 200, 55, -12, 10); w.stoa(26, -55, 200, -55, 12, 10); w.box(212, 0, -1, 20, 30, 16, M.MARBLE, M.TILE);
    w.cageRing(-61, 7, 0, 0, 80, 80, 32);
    S('marcellus', -322, -292, 215, 85, 'Theatre of Marcellus. Flats now'); theatre(64, 30, -20, 8, 41, { d: 370, dd: 500, ruin: .62 }); w.part(-18, 6, 22, { d: 400, dd: 60 }); w.box(12, 0, -2, 18, 100, 20, M.MARBLE, M.TILE);
    const flats = { n: 24, a0: PI * .62, a1: PI * 1.4 }; w.part(1523, 12, 30); w.ring(0, 0, 60, 60, 17, 60, 60, 29, M.WINDOWS, flats); w.ring(0, 0, 60, 60, 29, 46, 46, 32, M.TILE, flats); w.ring(0, 0, 46, 46, 10, 46, 46, 31, M.WINDOWS, { ...flats, inside: true });
  }
  yield w;
  // ---------- the Pantheon and its neighbours ----------
  {
    S('pantheon', -548, 440, 92, 60, 'The Pantheon. The hole is on purpose'); const o44 = { n: 44 };
    w.part(118, 7, 30); w.ring(0, 0, 28, 28, -2, 28, 28, 29, M.BRICK, o44); for (const y of [13, 22]) w.ring(0, 0, 28.6, 28.6, y, 28.6, 28.6, y + 1, M.STONE, o44);
    w.part(122, 5, 46); for (let i = 0; i < 6; i++) { const a = 28 - i * 1.5, b = a - 1.5, y = 29 + i * 1.1; w.ring(0, 0, a, a, y, b, b, y, M.LEAD, o44); w.ring(0, 0, b, b, y, b, b, y + 1.1, M.LEAD, o44); } w.dome(0, 0, 33, 19.4, 11.5, M.LEAD, { n: 36, k: 6, open: .25 });
    w.part(120, 6, 32); w.box(30, 0, -1, 8, 34, 27, M.BRICK); w.box(43, 0, -1, 20, 35, 2.4, M.STONE); for (const k of [0, 1, 2]) for (let i = 0; i < 8; i++) if (!k || i % 7 === 0 || i === 2 || i === 5) w.column(51.5 - k * 6, -15.5 + i * 4.43, 1.4, .85, 14, M.MARBLE, 8); w.box(43, 0, 15.4, 20, 35, 3, M.MARBLE); w.gable(41, 0, 18.4, 26, 36, 8, M.TILE, M.MARBLE);
    w.part(1626, 3, 38, { d: 1883, dd: 1.5 }); for (const e of [13, -13]) { w.box(30, e, 24, 5, 5, 10, M.ARCADE, M.LEAD, { bays: 1, rows: 1 }); w.dome(30, e, 34, 2.4, 3, M.LEAD, { n: 8, k: 3 }); }
    w.cageRing(117, 9, 0, 0, 33, 33, 44);
    S('agrippa', -530, 330, 0, 60, 'Baths of Agrippa'); w.part(-25, 8, 24, { d: 540, dd: 90, ruin: .2, gone: 1250 }); w.box(0, 0, -1, 90, 80, 14, M.BRICKARCH, M.TILE, { bays: 12, rows: 1 }); w.cyl(0, 0, 0, 13, 17, M.BRICK, 20, -1); w.dome(0, 0, 17, 13, 7);
    S('hadrianeum', -338, 581, 4, 45, 'Temple of Hadrian. The stock exchange, for a while'); w.part(142, 4, 30, { d: 560, dd: 100, ruin: .6 }); w.temple(0, 0, 0, 56, 36, 15, { podium: 4, front: 8, side: 13, deep: 2 });
    S('marcus', -292, 705, 0, 20, 'Column of Marcus Aurelius'); w.part(180, 13, 44); w.box(0, 0, -2, 8, 8, 9); w.ring(0, 0, 2, 2, 7, 1.8, 1.8, 36, M.MARBLE, { n: 14, bays: 4, rows: 21 }); w.box(0, 0, 36, 4.4, 4.4, 1.5); w.ring(0, 0, .8, .8, 37.5, .5, .5, 42, M.BRONZE, { n: 6 });
    S('augustus', -589, 1288, 0, 60, 'Mausoleum of Augustus'); w.part(-28, 5, 13, { d: 500, dd: 500, ruin: .55 }); w.cyl(0, 0, -3, 44, 14, M.MARBLE, 40, M.EARTH); w.part(-27, 5, 40, { d: 500, dd: 300, ruin: .3 }); w.ring(0, 0, 43, 43, 11, 20, 20, 22, M.EARTH, { n: 32 }); w.cyl(0, 0, 18, 17, 14, M.MARBLE, 24, M.EARTH); w.ring(0, 0, 1.2, 1.2, 32, .7, .7, 39, M.GOLD, { n: 6 });
    S('hadrian', -1422, 952, 4, 80, 'Hadrian’s tomb, then a castle, then a prison'); w.part(126, 10, 14); w.box(0, 0, -3, 87, 87, 14, M.STONE, M.STONE); w.part(129, 9, 38); w.cyl(0, 0, 8, 32, 24, M.STONE, 44, M.STONE);
    w.part(134, 5, 62, { d: 420, dd: 60 }); w.ring(0, 0, 31, 31, 32, 12, 12, 40, M.EARTH, { n: 30 }); w.box(0, 0, 36, 15, 15, 12, M.MARBLE); w.box(0, 0, 48, 7, 5, 3, M.GOLD); for (const e of [-2.4, -.8, .8, 2.4]) w.box(5, e, 48, 5, 1, 4.5, M.GOLD); w.ring(-1, 0, .9, .9, 51, .6, .6, 57, M.GOLD, { n: 6 });
    w.part(1277, 25, 50); w.ring(0, 0, 32.6, 32.6, 30, 32.6, 32.6, 35, M.BRICK, { n: 44, bays: 60, rows: 1 }); w.box(0, 0, 30, 27, 24, 15, M.WINDOWS, M.TILE); w.part(1492, 6, 20); for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) w.cyl(i * 45, j * 45, -3, 11, 16, M.BRICK, 12, M.STONE); w.part(1561, 6, 9); w.cyl(0, 0, -5, 100, 7, M.BRICK, 5, M.EARTH);
    w.part(1536, 3, 56); w.box(0, 0, 45, 6, 6, 3, M.STONE); w.ring(0, 0, 1, 1, 48, .6, .6, 53, M.BRONZE, { n: 6 }); for (const e of [1, -1]) w.quad([0, e * .4, 50], [-.4, e * 3.4, 54], [-.4, e * 3, 50.5], [0, e * .4, 48.8], M.BRONZE);
    w.cage(125, 13, 0, 0, 92, 92, 34);
    S('passetto', -1810, 925, 1, 380, 'The way out, for popes in a hurry'); w.part(852, 6, 9); for (let i = 0; i < 16; i++) w.box(-330 + i * 44, 0, -3, 44, 3, 12, M.BRICK);
  }
  yield w;
  // ---------- baths ----------
  {
    const baths = (L, W, H, [p, q], b, dur, ruin, o = {}) => {
      const k = { d: 537, dd: 260, ruin, gone: o.gone };
      w.part(b, dur * .5, 9, { ...k, ruin: ruin * .6, gone: o.pgone || o.gone }); for (const e of [1, -1]) { w.box(0, e * q / 2, -3, p, 8, 11, M.BRICKARCH, M.TILE, { bays: Math.round(p / 9) }); w.box(e * p / 2, 0, -3, 8, q, 11, M.BRICKARCH, M.TILE, { bays: 1 }); w.ring(e * p / 2, 0, 30, 60, -3, 30, 60, 9, M.BRICKARCH, { n: 14, a0: e > 0 ? -PI / 2 : PI / 2, a1: e > 0 ? PI / 2 : PI * 1.5, bays: 14 }); }
      w.part(b, dur, H + 12, k); w.box(0, 0, -3, L, W, H * .55, M.BRICKARCH, M.LEAD, { bays: Math.round(L / 11), rows: 2 });
      w.box(0, W * .1, 0, L * .3, W * .28, H, M.BRICKARCH, -1, { bays: 3 }); for (const e of [-1, 0, 1]) w.barrel(e * L * .1, W * .1, H * .82, W * .28, L * .1, H * .22, M.LEAD, PI / 2);
      for (const e of [1, -1]) { w.box(e * L * .36, 0, 0, L * .17, W * .5, H * .7, M.WINDOWS, -1); w.gable(e * L * .36, 0, H * .7, W * .5, L * .17, 6, M.TILE, M.BRICK, .4, PI / 2); }
      w.cyl(0, -W * .52, -2, W * .17, H * .95, M.BRICKARCH, 26, -1, { bays: 12, rows: 2 }); w.dome(0, -W * .52, H * .93, W * .17, W * .12);
    };
    S('trajanbaths', 1040, -250, 215, 240, 'Baths of Trajan'); baths(190, 150, 34, [310, 280], 104, 5, .24, { gone: 1500 });
    S('caracalla', 738, -1721, 140, 250, 'Baths of Caracalla'); baths(214, 110, 44, [335, 325], 211, 6, .55, { pgone: 1600 }); w.cage(210, 8, 0, 0, 224, 124, 46);
    S('diocletian', 1170, 985, 138, 280, 'Baths of Diocletian. The main hall has been a church since Michelangelo'); baths(244, 144, 40, [376, 361], 298, 8, .3, { gone: 1560 }); w.cage(297, 10, 0, 0, 254, 156, 42);
    S('mariaangeli', 1149, 993, 138, 80, 'Santa Maria degli Angeli'); w.part(1563, 5, 34); w.box(0, 8, -2, 92, 28, 28, M.BRICKARCH, -1, { bays: 3 }); for (const e of [-1, 0, 1]) w.gable(e * 30, 8, 26, 30, 30, 8, M.TILE, M.BRICK, 0, PI / 2);
  }
  yield w;
  // ---------- churches of the first rank ----------
  {
    const st = M.STONE;
    S('oldpeters', -2415, 851, 1, 160, 'Old St Peter’s'); w.part(320, 13, 42, { d: 1506, dd: 8 }); w.hall(-50, 0, 0, 40, 88, 38, { nave: .95, aisles: .6, m: M.BRICK }); w.part(319, 14, 42, { d: 1606, dd: 4 }); w.hall(20, 0, 0, 100, 64, 38, { nave: .38, aisles: .45, m: M.BRICK }); w.part(330, 12, 18, { d: 1608, dd: 4 }); w.stoa(70, 30, 126, 30, -9, 9); w.stoa(70, -30, 126, -30, 9, 9); w.box(130, 0, -1, 10, 70, 14, M.BRICK, M.TILE); w.part(752, 8, 46, { d: 1610, dd: 3 }); w.box(122, 40, -1, 9, 9, 42, M.BRICK, M.TILE);
    w.cage(319, 15, 0, 0, 144, 74, 40);
    // the new one: a hundred and twenty years, a dozen architects
    S('peters', -2500, 851, 1, 260, 'St Peter’s. A hundred and twenty years, and a dozen architects');
    w.part(1506, 34, 50); for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) w.box(i * 24, j * 24, -2, 18, 18, 46, st);
    w.part(1546, 28, 50); w.box(0, 0, -2, 112, 66, 46, M.WINDOWS, M.LEAD); w.box(0, 0, -2, 66, 112, 46, M.WINDOWS, M.LEAD); for (const [i, j] of [[-52, 0], [0, 52], [0, -52]]) w.cyl(i, j, -2, 25, 46, M.WINDOWS, 18, M.LEAD);
    w.gable(0, 0, 44, 116, 28, 7, M.LEAD, st); w.gable(0, 0, 44, 116, 28, 7, M.LEAD, st, .5, PI / 2);
    w.part(1558, 7, 76); w.cyl(0, 0, 44, 30, 9, st, 32, st); w.ring(0, 0, 25, 25, 52, 25, 25, 73, M.ARCADE, { n: 32, bays: 16, rows: 1 }); for (let i = 0; i < 16; i++) for (const e of [-.055, .055]) w.column(28 * Math.cos(i / 8 * PI + e), 28 * Math.sin(i / 8 * PI + e), 53, .95, 15, st, 6); w.ring(0, 0, 29.5, 29.5, 68, 29.5, 29.5, 71, st, { n: 32 }); w.ring(0, 0, 29.5, 29.5, 71, 26, 26, 71.4, st, { n: 32 });
    w.part(1588, 2.2, 134); w.dome(0, 0, 73, 26.5, 37, M.LEAD, { n: 32, k: 9, open: .16 }); w.part(1590.2, 2.5, 142); w.cyl(0, 0, 108.5, 5.6, 13, M.ARCADE, 12, st, { bays: 8, rows: 1 }); w.ring(0, 0, 5, 5, 121, .6, .6, 130, M.LEAD, { n: 12 }); w.dome(0, 0, 130, 1.5, 2.6, M.GOLD, { n: 8, k: 3 }); w.box(0, 0, 132, .5, .5, 5, M.GOLD); w.box(0, 0, 134.4, .5, 2.6, .5, M.GOLD);
    w.part(1580, 8, 66); for (const e of [1, -1]) { w.cyl(34, e * 36, 44, 9, 8, M.ARCADE, 14, -1, { bays: 8 }); w.dome(34, e * 36, 52, 9, 11, M.LEAD, { n: 16, k: 5 }); }
    w.part(1607, 7, 52); w.box(92, 0, -2, 78, 62, 44, M.WINDOWS, M.LEAD); w.gable(92, 0, 42, 78, 28, 7, M.LEAD, st); w.box(138, 0, -2, 14, 115, 46, M.WINDOWS, st); for (let i = 0; i < 8; i++) w.column(146, (i - 3.5) * (Math.abs(i - 3.5) > 1 ? 9.6 : 11), 0, 1.4, 27, st, 8); w.box(146, 0, 28, 5, 62, 5, st); w.gable(146.5, 0, 33, 5, 30, 6, M.LEAD, st); for (let i = 0; i < 13; i++) w.column(146, (i - 6) * 9, 46, .7, 5, st, 5);
    w.cage(1504, 40, 0, 0, 122, 122, 46); w.cage(1586, 7, 0, 0, 66, 66, 108);
    S('square', -2173, 838, 1, 150, 'Bernini’s colonnade. Two hundred and eighty-four columns, four deep');
    w.part(1657, 9, 26); w.box(0, 0, -2, 200, 150, 2.4, st);
    for (const e of [1, -1]) {
      const a0 = e > 0 ? .42 : PI + .42, a1 = e > 0 ? PI - .42 : 2 * PI - .42, o = { n: 28, a0, a1 }, v = -e * 14;
      for (let k = 0; k < 4; k++) for (let i = 0; i <= 34; i++) { const t = a0 + (a1 - a0) * i / 34; w.column((74 + k * 5) * Math.cos(t), (88 + k * 5) * Math.sin(t) + v, 0, .85, 14, st, 5); }
      w.ring(0, v, 72, 86, 14, 72, 86, 18, st, { ...o, inside: true }); w.ring(0, v, 92, 106, 14, 92, 106, 18, st, o); w.ring(0, v, 92, 106, 18, 82, 96, 21, M.TILE, o); w.ring(0, v, 82, 96, 21, 72, 86, 18, M.TILE, o);
      w.box(-122, e * 58, -1, 110, 12, 17, M.WINDOWS, M.TILE, { a: -e * .08 });
    }
    w.part(1586, .8, 40); w.box(0, 0, -1, 9, 9, 6, st); w.ring(0, 0, 1.8, 1.8, 6, 1.1, 1.1, 34, st, { n: 4 }); w.ring(0, 0, .5, .5, 34, .1, .1, 38, M.GOLD, { n: 4 }); w.part(1613, 3, 10); w.cyl(0, 34, 0, 4, 8, st, 12, M.WATER); w.part(1675, 3, 10); w.cyl(0, -34, 0, 4, 8, st, 12, M.WATER);
    S('lateran', 1835, -972, 12, 90, 'St John Lateran. The Pope’s own parish'); w.part(314, 10, 34); w.hall(0, 0, 0, 124, 56, 32, { nave: .34, m: M.BRICK }); w.part(1732, 5, 42); w.box(64, 0, -2, 10, 58, 36, M.ARCADE, st, { bays: 1, rows: 2 }); for (let i = 0; i < 9; i++) w.column(66, (i - 4) * 6.4, 34, .8, 6, st, 5);
    S('mariamaggiore', 1240, 346, 139, 80, 'Santa Maria Maggiore. It snowed here, one August'); w.part(432, 9, 30); w.hall(0, 0, 0, 86, 42, 25, { nave: .44 }); w.part(1377, 5, 74); w.box(-36, 14, -1, 9, 9, 58, M.BRICKARCH, -1, { bays: 2, rows: 7 }); w.hip(-36, 14, 57, 9, 9, 17);
    w.part(1587, 5, 52); for (const e of [1, -1]) { w.box(16, e * 28, -1, 28, 24, 24, M.WINDOWS, M.TILE); w.cyl(16, e * 28, 23, 10, 9, M.ARCADE, 16, -1, { bays: 8 }); w.dome(16, e * 28, 32, 10, 11, M.LEAD, { n: 18, k: 5 }); w.cyl(16, e * 28, 42.5, 2, 5, st, 8, M.LEAD); } w.part(1743, 6, 32); w.box(-46, 0, -1, 8, 60, 27, M.ARCADE, st, { bays: 1, rows: 2 });
    S('paul', -564, -3987, 0, 110, 'St Paul Outside the Walls'); w.part(386, 9, 36, { d: 1823, dd: 1 }); w.hall(0, 0, 0, 130, 64, 34, { nave: .36, m: M.BRICK }); w.part(1831, 20, 60); w.hall(0, 0, 0, 130, 64, 36, { nave: .36, m: M.WHITE }); w.box(70, 0, -1, 14, 14, 58, M.WHITE); w.stoa(-66, 40, -130, 40, 12, 10); w.stoa(-66, -40, -130, -40, -12, 10);
    S('synagogue', -455, -330, 35, 30, 'The synagogue'); w.part(1901, 3, 44); w.box(0, 0, -1, 34, 28, 24, M.WINDOWS, st); w.box(0, 0, 23, 19, 19, 8, M.WINDOWS, st); w.hip(0, 0, 31, 18, 18, 9, M.COPPER, 0, .3);
    S('steps', -20, 1262, 195, 50, 'The Spanish Steps. The French paid'); w.part(1723, 2.5, 22); w.box(8, 0, -22, 87, 27, 20.4, st, st); w.box(20, 0, -22, 57, 41, 20.4, st, st); w.steps(8, 0, -2, 86, 26, 20, 16, st, -1); w.steps(20, 0, -2, 56, 40, 9, 8, st, -1);
    S('trevi', 47, 706, 270, 26, 'The Trevi Fountain'); w.part(1732, 9, 30); w.box(-8, 0, -1, 10, 46, 24, M.WINDOWS, M.TILE); w.box(-2.6, 0, -1, 1.4, 20, 27, M.WHITE); w.box(-1.8, 0, 6, .6, 6, 11, M.DARK, M.DARK); for (const e of [1, -1]) w.box(-1.8, e * 6, 7, .6, 3, 8, M.DARK, M.DARK); for (let i = 0; i < 4; i++) w.column(-.6, (i - 1.5) * 5.6, 5, .8, 15, M.WHITE, 7); w.box(-1.4, 0, 20, 4, 21, 3, M.WHITE); w.box(9, 0, -.5, 20, 36, 1.5, M.WHITE, M.WATER); for (const [u, v, k, h] of [[1, 0, 6, 4.6], [2, 7, 4, 3], [2, -7, 5, 3.4], [5, 3, 3, 2], [5, -4, 3, 2.2]]) w.box(u, v, 0, k, k, h, M.WHITE, st, { a: v });
  }
  yield w;
  // ---------- odds and ends, and the modern city ----------
  {
    const st = M.STONE, wm = M.WHITE;
    S('cestius', -220, -2005, 65, 25, 'Pyramid of Cestius. He had been to Egypt'); w.part(-18, 1.5, 38); w.hip(0, 0, -1, 30, 30, 38, M.MARBLE);
    S('testaccio', -663, -2066, 80, 130, 'Monte Testaccio. A hill made of fifty million broken oil jars'); w.part(-20, 290, 46); w.ring(0, 0, 118, 92, -6, 78, 56, 22, M.EARTH, { n: 28 }); w.ring(0, 0, 78, 56, 22, 34, 22, 40, M.EARTH, { n: 28 }); w.ring(0, 0, 34, 22, 40, .1, .1, 45, M.EARTH, { n: 28 });
    S('vittoriano', -20, 22, 107, 110, 'The Vittoriano. Known locally as the typewriter');
    w.part(1888, 20, 70); w.box(-34, 0, -4, 46, 118, 40, wm, wm); w.steps(26, 0, -6, 70, 42, 22, 10, wm, -1); w.box(0, 0, -4, 24, 118, 21, st, wm); w.box(12, 0, -4, 24, 80, 12, wm, wm);
    for (const y of [8, 17.4, 25, 35.4]) w.box(y < 18 ? 0 : -34, 0, y, y < 18 ? 25.5 : 47.5, 119.5, 1.1, wm, wm); for (let i = -5; i <= 5; i++) { if (i) w.box(12.2, i * 10, 9.6, .4, 5.4, 6, M.DARK, wm); w.box(-10.9, i * 10, 26.6, .4, 5.4, 7, M.DARK, wm); }
    w.part(1900, 10, 76); for (let i = 0; i < 16; i++) w.column(-19 + 5 * Math.cos((i - 7.5) * .13), (i - 7.5) * 5.4, 36, 1.25, 16, wm, 7); w.box(-22, 0, 52, 17, 92, 4, wm); w.box(-26, 0, 56, 9, 90, 3, wm); w.box(-34, 0, 34, 6, 92, 19, M.DARK, wm); w.box(-38, 0, 34, 4, 92, 22, wm);
    for (const e of [1, -1]) { w.box(-24, e * 52, 34, 16, 18, 24, M.DARK, wm); for (const i of [-1.5, -.5, .5, 1.5]) w.column(-14.6, e * 52 + i * 5, 36, 1.2, 16, wm, 7); w.box(-22, e * 52, 52, 19, 21, 6, wm); w.gable(-22, e * 52, 58, 20, 21, 5, wm, wm); w.box(-18, e * 52, 63, 7, 6, 4, M.BRONZE); w.ring(-19, e * 52, 1.2, 1.2, 67, .8, .8, 73, M.BRONZE, { n: 6 }); }
    w.part(1910, 1.5, 34); w.box(14, 0, 17, 11, 6, 6, wm); w.box(14, 0, 23, 9, 2.8, 5, M.BRONZE); w.box(18, 0, 26.5, 2.6, 1.8, 5, M.BRONZE); w.box(13.6, 0, 27, 2, 2.2, 6.4, M.BRONZE); w.cage(1887, 24, -10, 0, 90, 126, 56);
    S('justice', -1084, 1073, 24, 120, 'The law courts. It has been sinking'); w.part(1889, 21, 42); for (const e of [1, -1]) { w.box(e * 62, 0, -2, 40, 148, 34, M.WINDOWS, M.TILE); w.box(0, e * 58, -2, 90, 32, 34, M.WINDOWS, M.TILE); } w.box(0, 0, -2, 22, 90, 30, M.WINDOWS, M.TILE); w.box(0, -72, 30, 30, 10, 12, st); w.box(0, -72, 42, 9, 6, 5, M.BRONZE); w.cage(1888, 22, 0, 0, 176, 160, 34);
    S('termini', 1560, 690, -38, 240, 'Termini'); w.part(1867, 7, 22, { d: 1938, dd: 6 }); for (const e of [1, -1]) w.box(0, e * 34, -1, 200, 14, 16, M.WINDOWS, M.TILE); w.barrel(0, 0, 8, 190, 54, 14, M.GLASS); w.part(1938, 12, 18); for (const e of [1, -1]) w.box(40, e * 66, -1, 340, 18, 17, M.ARCADE, st, { bays: 40, rows: 2 }); w.box(-150, 0, -1, 24, 150, 19, M.GLASS, st); w.box(-172, 0, 13, 26, 130, 1.5, wm); for (let i = -4; i <= 4; i++) w.box(70, i * 12, 5, 260, 6, 1, st);
    S('eur', -1509, -6419, 30, 50, 'The square Colosseum'); w.part(1938, 5, 70); w.box(0, 0, -4, 74, 74, 9, st); w.box(0, 0, 5, 52, 52, 62, M.ARCADE, wm, { bays: 9, rows: 6 });
    S('palaeur', -1180, -7780, 0, 60, 'Palazzo dello Sport'); w.part(1958, 2, 24); w.cyl(0, 0, -1, 50, 10, M.GLASS, 32, -1); w.dome(0, 0, 9, 50, 12, M.LEAD, { n: 32, k: 5 });
    S('gazometro', -490, -2965, 0, 45, 'The gasometer'); w.part(1935, 2.5, 92); for (let k = 0; k < 8; k++) w.ring(0, 0, 31.5, 31.5, k * 11, 31.5, 31.5, k * 11 + 11, M.STEEL, { n: 24, bays: 24, rows: 1 });
    S('olimpico', -2389, 4375, 75, 170, 'Stadio Olimpico'); w.part(1950, 4, 30); w.disc(0, 0, 1.5, 96, 62, M.EARTH, 36); w.bowl(0, 0, 146, 108, .68, 3, 24, { n: 40 }); w.ring(0, 0, 146, 108, -3, 146, 108, 24, st, { n: 40 }); w.part(1989, 1.5, 40); w.ring(0, 0, 158, 120, 34, 104, 70, 28, wm, { n: 40 }); for (let i = 0; i < 12; i++) w.column(152 * Math.cos(i / 6 * PI), 114 * Math.sin(i / 6 * PI), 0, 1.4, 34, st, 4);
    S('auditorium', -730, 3831, 0, 90, 'The Auditorium. They found a villa underneath, and moved the plans'); w.part(1996, 6, 34); for (const [a, l] of [[.4, 30], [1.57, 36], [2.74, 26]]) { const u = 50 * Math.cos(a), v = 50 * Math.sin(a); w.dome(u, v, 5, l, 24, M.LEAD, { n: 18, k: 5, rv: l * .72 }); w.cyl(u, v, -1, l * .8, 7, M.BRICK, 18, -1); }
    S('maxxi', -1370, 3780, 20, 60, 'MAXXI'); w.part(2003, 6, 24); w.box(0, 0, -1, 90, 22, 16, wm); w.box(-20, 24, 5, 80, 16, 12, wm, M.GLASS, { a: .35 }); w.box(26, 14, 9, 60, 14, 12, wm, M.GLASS, { a: -.4 });
    for (const [x, n, b, h] of [[-576, 1822, 1589, 36], [1885, -935, 1588, 45], [1165, 412, 1587, 25], [13, 1290, 1789, 30], [-300, 905, 1792, 33], [261, 507, 1786, 28], [-548, 512, 1711, 14], [330, 1010, 1822, 17]]) { S('obelisk', x, n, 0, 12, 'Another obelisk'); const a = h * .034 + .3, c = h * .022 + .1; w.part(b, 1, h); w.box(0, 0, -1, 5, 5, h * .2, st); w.ring(0, 0, a, a, h * .2, c, c, h * .95, st, { n: 4 }); w.ring(0, 0, c, c, h * .95, .05, .05, h, M.GOLD, { n: 4 }); }
    // the dig for the new underground line, in the middle of everything
    S('metro', -78, 118, 15, 70, 'Metro C. Digging since 2007. Keeps finding Rome'); w.part(2013, 2, 12); w.box(0, 0, .3, 68, 40, .6, M.SAND); for (const e of [1, -1]) { w.box(0, e * 21, 0, 70, 1, 3.4, M.WOOD); w.box(e * 35, 0, 0, 1, 42, 3.4, M.WOOD); w.box(e * 33, e * 18, 0, .7, .7, 11, M.STEEL); w.box(e * 33, e * 18, 11, 2.6, 2.6, 1.6, M.LIGHT); w.box(e * 33, -e * 18, 0, .7, .7, 11, M.STEEL); w.box(e * 33, -e * 18, 11, 2.6, 2.6, 1.6, M.LIGHT); }
    // and there it is again
    w.part(2017, 7, 5); for (const [u, v, l, k] of [[-14, 8, 30, 1.4], [-14, -4, 30, 1.4], [-29, 2, 1.4, 13], [-9, 2, 1.4, 13], [6, 2, 1.4, 22], [14, 12, 17, 1.4], [14, -8, 17, 1.4], [22, 2, 1.4, 20]]) w.box(u, v, .8, l, k, 1.6 + Math.abs(u % 3) * .6, M.BRICK, M.STONE); for (let i = 0; i < 6; i++) w.column(-26 + i * 4.4, -11, .8, .7, 1.6 + i * 37 % 5, M.MARBLE, 7);
    w.part(2014, 1.5, 62); for (const [u, v, h, a] of [[-26, 12, 52, .5], [28, -10, 44, 2.5]]) { const c = Math.cos(a), s = Math.sin(a); w.box(u, v, 0, 1.8, 1.8, h, M.STEEL, M.STEEL, { bays: 1, rows: 14 }); w.box(u + c * 16, v + s * 16, h, 46, 1.6, 1.8, M.STEEL, M.STEEL, { a, bays: 14 }); w.box(u - c * 9, v - s * 9, h - 2.5, 5, 2.4, 3, M.DARK, M.DARK, { a }); w.box(u, v, h + 1.5, 1.4, 1.4, 6, M.STEEL, M.STEEL, { bays: 1, rows: 2 }); w.box(u, v, h + 7.5, 1.5, 1.5, 1.5, M.RED); w.box(u + c * 38, v + s * 38, h + 1.8, 1.3, 1.3, 1.3, M.RED); }
  }
  yield w;
  // ---------- walls, water and bridges ----------
  {
    const old = d.walls.map(q => q.p), nearOld = (x, n) => old.some(p => { for (let i = 0; i < p.length; i += 2) if ((p[i] - x) ** 2 + (p[i + 1] - n) ** 2 < 1600) return true; return false; });
    const along = (line, name, label, step, f, o) => {        // a stretch at a time, each standing on its own bit of hill
      let k = 0;
      for (let i = 0; i < line.length - 1; i++) {
        const [x0, n0] = line[i], [x1, n1] = line[i + 1], L = Math.hypot(x1 - x0, n1 - n0), m = Math.max(1, Math.round(L / step));
        S(name, (x0 + x1) / 2, (n0 + n1) / 2, Math.atan2(n1 - n0, x1 - x0) * 180 / PI, L / 2 + 20, label, o);
        for (let j = 0; j < m; j++, k++) { const t = (j + .5) / m, x = x0 + (x1 - x0) * t, n = n0 + (n1 - n0) * t; w.y0 = ground(x, -n); f(t * L - L / 2, L / m, k, x, n, (i + t) / line.length); }
      }
    };
    along([...d.ring, d.ring[0]], 'wall', 'The Aurelian Wall. Nineteen kilometres, in a hurry', 36, (u, l, k, x, n) => {
      if (w.y0 < 2) return;
      const e = nearOld(x, n) ? {} : { d: 1872 + k * 7 % 40, dd: 4 };
      w.part(271 + (k * 5 % 9) * .4, 2.5, 11, e); w.box(u, 0, -5, l + .5, 4, 14, M.BRICK, M.STONE); w.box(u, 2.5, -5, 7.5, 7.5, 17, M.BRICK, M.STONE);
      w.part(401, 2, 21, e); w.box(u, 0, 9, l + .5, 3.2, 6, M.BRICKARCH, M.STONE, { bays: 8 }); w.box(u, 2.5, 12, 7.5, 7.5, 8, M.BRICKARCH, M.TILE, { bays: 2 });
    });
    yield w;
    const servian = [[-290, -430], [-215, -230], [-70, 130], [70, 330], [300, 860], [700, 1230], [1290, 1230], [1540, 880], [1560, 480], [1480, 140], [1420, -260], [1300, -560], [1180, -900], [746, -1110], [560, -1420], [160, -1700], [-160, -1640], [-330, -1290], [-330, -860], [-270, -600]];
    along(servian, 'servian', 'The old wall, from the time of the Gauls', 30, (u, l, k) => { w.part(-378 + k % 9 * .5, 4, 10, { d: -40 + k * 13 % 60, dd: 60, ruin: .1, gone: 300 }); w.box(u, 0, -5, l + .4, 4, 14.5, M.TUFA, M.STONE); });
    // the aqueducts walk in from the hills in the south-east
    const aqueduct = (line, top, b, cut, label) => along(line, 'aqueduct', label, 48, (u, l, k, x, n, t) => {
      const H = Math.max(9, top - w.y0), stays = Math.hypot(x, n) > 3300 && k % 7 > 2;
      w.part(b + t * 6, 3, H + 3, { d: cut + k * 29 % 110, dd: stays ? 9000 : 60, ruin: stays ? .9 : .25, gone: stays ? FOREVER : 1600 });
      for (const e of [1, -1]) w.quad([u + e * l / 2, e * 1.7, -4], [u - e * l / 2, e * 1.7, -4], [u - e * l / 2, e * 1.7, H], [u + e * l / 2, e * 1.7, H], M.SPAN, 0, -4 / H, 6, 1);
      w.box(u, 0, H, l + .2, 3.6, 2.8, M.STONE);
    });
    aqueduct([[7600, -6600], [6000, -4900], [4700, -3000], [3600, -1500], [2640, -333]], 96, 40, 537, 'Aqua Claudia. Seventy kilometres, downhill all the way');
    aqueduct([[2630, -345], [2150, -640], [1500, -820], [1000, -860], [560, -730]], 92, 58, 537, 'Nero’s branch line, to his own house');
    aqueduct([[5400, -3400], [3900, -1500], [2700, -290], [2160, 320], [1700, 700]], 74, -142, 537, 'Aqua Marcia');
    aqueduct([[4600, -3300], [3500, -1650], [2660, -420]], 60, 1586, 9000, 'Acqua Felice. The popes put one back');
    yield w;
    const bridge = ([x0, n0, x1, n1, W, b, name], o = {}, m = M.STONE) => {
      const L = Math.hypot(x1 - x0, n1 - n0) + 14; S('bridge', (x0 + x1) / 2, (n0 + n1) / 2, Math.atan2(n1 - n0, x1 - x0) * 180 / PI, L / 2 + 15, name, { y: 0 });
      const H = clamp((ground(x0, -n0) + ground(x1, -n1)) / 2 + 3, 9, 13), k = Math.max(3, Math.round(L / 26));
      w.part(b - 2, 2.6, H + 2, { dd: 3, ...o }); for (const e of [1, -1]) { const v = e * W / 2, p = e * L / 2, q = -p; w.quad([p, v, -3], [q, v, -3], [q, v, H], [p, v, H], M.SPAN, 0, -.2, k, 1); w.box(0, v, H, L, .8, 1.3, m); }
      for (let i = 1; i < k; i++) w.box(-L / 2 + i * L / k, 0, -3, 3.4, W * 1.12, H * .7, m); w.box(0, 0, H - 1.2, L, W, 1.2, m, M.DECK);
      if (/Angelo/.test(name)) { w.part(1668, 2, H + 9); for (const e of [1, -1]) for (let i = 0; i < 5; i++) { const u = (i - 2) * L * .17; w.box(u, e * W / 2, H + 1, 2, 2, 3, M.WHITE); w.ring(u, e * W / 2, .8, .8, H + 4, .4, .4, H + 8, M.WHITE, { n: 5 }); } }
    };
    for (const b of d.bridges) bridge([...b.slice(0, 6), b[6] ? b[6][0].toUpperCase() + b[6].slice(1) : 'A bridge']);
    bridge([-262, -640, -372, -610, 9, -620, 'Pons Sublicius. Wood, no nails'], { d: 440, dd: 10 }, M.WOOD); bridge([-245, -560, -372, -552, 9, -142, 'Ponte Rotto, the broken bridge'], { d: 1598, dd: 1.5 }); bridge([-1010, -70, -1120, -190, 9, 150, 'Pons Aurelius'], { d: 791, dd: 4 }); bridge([-1450, 640, -1560, 590, 10, 60, 'Nero’s bridge'], { d: 330, dd: 20 });
    // the embankments, which stopped the floods
    for (const { p } of d.river) for (let i = 0; i < p.length - 2; i += 2) {
      const [x0, n0, x1, n1] = p.subarray(i, i + 4), L = Math.hypot(x1 - x0, n1 - n0), cx = (x0 + x1) / 2, cn = (n0 + n1) / 2; if (L < 4 || L > 400 || Math.abs(cx + 500) > 1900 || cn < -2100 || cn > 3000) continue;
      S('bank', cx, cn, Math.atan2(n1 - n0, x1 - x0) * 180 / PI, L / 2 + 12, '', { y: 0 }); w.part(1876 + (cx + 2400) / 220 + r() * 2, 4, 12); w.box(0, 0, -3, L + 1, 2.4, 14, M.STONE, M.STONE);
    }
  }
  yield w;
  // ---------- three hundred parish churches ----------
  {
    const old = random(12); let c = 0;
    for (const [x, n, L, W, a, b, name] of d.churches) {
      if (Math.abs(x) > 3900 || Math.abs(n) > 3900 || /San Pietro in Vaticano|Laterano|Maggiore$/.test(name) && L > 90) continue;
      const baroque = b < 1800, core = Math.hypot(x + 600, n - 200) < 1700, flip = (Math.imul(Math.round(x), 31) ^ Math.round(n)) & 1, deg = a * 180 / PI + (flip ? 180 : 0), h = clamp(W * .8, 11, 27);
      S('church', x, n, deg, L / 2 + 15, name || 'A church');
      if (baroque) {
        const b0 = 480 + old() * 640 | 0; w.part(b0, 8, h, { d: b - 1, dd: 4 }); w.hall(0, 0, 0, L * .85, W * .7, h * .75, { m: M.BRICK, nave: .5 });
        if (old() < .6) { w.part(1090 + old() * 160, 8, h + 24, { d: old() < .45 ? b + 1 : FOREVER, dd: 4 }); const v = W * .33, H = h + 9 + old() * 12; w.box(-L * .3, v, -1, 6, 6, H, M.BRICKARCH, -1, { bays: 2, rows: Math.round(H / 5) }); w.hip(-L * .3, v, H - 1, 7, 7, 3); }
      }
      const domed = baroque ? core && L > 32 && c++ % 5 < 3 : W > 38 && old() < .5, m = baroque ? M.PLASTER : old() < .5 ? M.BRICK : M.PLASTER;
      w.part(b, 6, h * 1.3); w.box(0, 0, -2, L * .94, W * .5, h, m, -1); w.gable(0, 0, h - 2, L * .94, W * .5, W * .11, M.TILE, m); w.box(-L * .06, 0, -2, L * .72, W * .92, h * .55, m, M.TILE); w.box(-L * .2, 0, -2, W * .42, W * .94, h, m, -1); w.gable(-L * .2, 0, h - 2, W * .94, W * .42, W * .1, M.TILE, m, .3, PI / 2);
      w.box(L * .47, 0, -2, 2.4, W * .66, h * 1.08, M.STONE, M.STONE); w.gable(L * .47, 0, h * 1.06, 2.4, W * .62, W * .12, M.STONE, M.STONE, .4); for (let i = 0; i < 4; i++) w.column(L * .47 + 1.7, (i - 1.5) * W * .17, 0, .6, h * .85, M.STONE, 5);
      if (domed) { const R = W * (baroque ? .235 : .28), u = -L * .2; w.part(b + 5, 5, h + R * 3.4); w.cyl(u, 0, h - 3, R, R * .95 + 3, M.ARCADE, 16, -1, { bays: 8, rows: 1 }); w.ring(u, 0, R * 1.08, R * 1.08, h + R * .9, R, R, h + R * 1.02, M.STONE, { n: 16 }); w.dome(u, 0, h + R * .95, R, R * 1.15, M.LEAD, { n: 18, k: 5 }); w.cyl(u, 0, h + R * 2.05, R * .2, R * .42, M.STONE, 8, -1); w.dome(u, 0, h + R * 2.46, R * .22, R * .3, M.LEAD, { n: 8, k: 2 }); }
      else if (!baroque) { w.part(b + 2, 5, h + 22); w.box(-L * .4, W * .38, -1, 6, 6, h + 14, m, -1); w.hip(-L * .4, W * .38, h + 13, 6.6, 6.6, 6); }
    }
  }
  yield w;
}
