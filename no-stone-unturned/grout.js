// What is on the plaster: compass lines, a line of lettering, and on the seventh day whoever did all this.
import { spline, limb, letters, TAU } from './letters.js';
export const legends = ['In the beginning there was grout.', 'Let there be light. I cannot work in the dark.', 'Sky above, sea below. It leaks.', 'I only asked for grass.', 'Sun and moon. The stars are offcuts.', 'Fish and fowl. None of them keeps still.', 'Beasts of every kind, and you, looking up.', 'On the seventh day I ran out of sides.'];
const SIZE = 2048, K = SIZE / 284;

export function paint(n) {
  const c = document.createElement('canvas'); c.width = c.height = SIZE; const x = c.getContext('2d'); x.setTransform(K, 0, 0, -K, SIZE / 2, SIZE / 2); x.lineJoin = x.lineCap = 'round';
  let seed = 7 + n; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  // snapped cords and compass
  x.strokeStyle = 'rgba(120,52,30,.34)'; x.lineWidth = .26;
  for (const r of [16, 30, 45, 66, 82, 121, 126, 138]) { x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); }
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; x.beginPath(); x.moveTo(Math.cos(a) * (i % 6 ? 16 : 0), Math.sin(a) * (i % 6 ? 16 : 0)); x.lineTo(Math.cos(a) * 140, Math.sin(a) * 140); x.stroke(); }
  // a brush loaded with red ochre: heavier in the middle of a stroke, thin where it runs dry
  const fill = p => { x.beginPath(); p.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.closePath(); x.fill(); };
  const brush = (pts, w = 1.5, tone = .95) => {
    w *= 1.12;
    const s = pts.length > 2 ? spline(pts, false, 6) : [pts[0], pts[0].map((v, i) => (v + pts[1][i]) / 2), pts[1]], p = s.map((q, i) => { const t = i / (s.length - 1); return [q[0] + (rand() - .5) * .16, q[1] + (rand() - .5) * .16, w * (.45 + .75 * Math.sin(Math.PI * Math.min(1, t * .8 + .12))) * (.9 + rand() * .2)]; });
    x.fillStyle = `rgba(128,38,18,${tone * .55})`; fill(limb(p, 2)); x.fillStyle = `rgba(92,20,9,${tone})`; fill(limb(p.map(q => [q[0] + .08, q[1] - .06, q[2] * .62]), 2));
  };
  const wash = (pts, a = .2) => { x.fillStyle = `rgba(150,66,34,${a})`; fill(spline(pts)); };
  const legend = (t, h = 8.4) => letters(t, .3, p => { const q = p.map(([u, v]) => { const r = 135.9 - v * h, a = -Math.PI / 2 + u * h / 132; return [r * Math.cos(a), r * Math.sin(a)]; }), o = []; q.forEach((e, i) => { if (i) o.push([(e[0] + q[i - 1][0]) / 2, (e[1] + q[i - 1][1]) / 2]); o.push(e); }); const s = o.map((e, i) => [...e, 1.25 + .3 * Math.sin(i * 1.7)]); x.fillStyle = 'rgba(118,30,14,.95)'; fill(limb(s, 2)); });
  legend(n === 7 ? 'ON THE SEVENTH DAY I RAN OUT OF SIDES' : 'IN THE BEGINNING THERE WAS GROUT');
  if (n !== 7) return c;

  x.scale(1.16, 1.16); x.translate(2, 5);
  // the plank, hung from the crown of the dome
  brush([[-80, -21], [0, -21.6], [82, -20.6]], 1.7); brush([[-80, -26], [0, -26.8], [82, -25.8]], 1.6); brush([[-80, -21], [-80.4, -26]], 1.4); brush([[82, -20.6], [82.2, -25.8]], 1.4); wash([[-79, -21.5], [0, -22], [81, -21], [81, -25.6], [0, -26.4], [-79, -25.6]], .28);
  for (const s of [-1, 1]) { brush([[s * 72, -21], [s * 62, 40], [s * 53, 88]], .9, .7); brush([[s * 72, -19], [s * 74.5, -28], [s * 70, -28.4], [s * 71.4, -19]], 1); }
  // bucket for a pillow
  brush([[-60, -20.6], [-63, -7.4]], 1.4); brush([[-41, -20.8], [-38.4, -7.6]], 1.4); brush([[-63, -7.4], [-51, -5.4], [-38.4, -7.6]], 1.2); brush([[-62, -12], [-51, -10.4], [-39.4, -12]], .8, .7); wash([[-60, -20], [-62.6, -8], [-39, -8], [-41, -20]], .22);
  // head thrown back, hat over the eyes, beard pointing at the ceiling
  brush([[-59, 9], [-61.6, 4], [-60.4, -2], [-55.4, -5.6], [-49, -5.4], [-43.6, -3.4], [-40, -4.6]], 1.8); brush([[-55.4, 2.6], [-57.6, 1], [-56.6, -2], [-54, -1.6], [-53.6, .8], [-55.2, 1]], 1); // ear
  brush([[-65, 8.4], [-58, 10.6], [-50, 14], [-41, 20.4], [-37.4, 25]], 2.3); brush([[-65, 8.4], [-60, 13.4], [-52, 18.6], [-44, 23], [-37.4, 25]], 1.4);
  brush([[-59.6, 13.8], [-63.4, 21], [-60.6, 27.6], [-53.4, 30.4], [-47.6, 28], [-46, 22.4]], 2); brush([[-60.8, 17.6], [-54, 20.4], [-47.2, 25.4]], 1.1, .8); wash([[-59, 14], [-62.8, 21], [-60, 27], [-53, 29.6], [-48, 27], [-46.4, 22]], .34); wash([[-64, 9], [-58, 11], [-50, 14.6], [-39, 24], [-46, 21.6], [-56, 16]], .22);
  for (let i = 0; i < 6; i++) brush([[-60.6 + i * 2.2, 20 + i * 1.1], [-59.4 + i * 2, 27 + i * .2 - Math.abs(i - 3) * .5]], .5, .6);
  brush([[-47.6, 15.2], [-44.8, 17], [-42.2, 15.8], [-42.4, 12.6], [-43.4, 11.4]], 1.5); brush([[-43.4, 11.4], [-40.8, 11.8], [-39.8, 10]], 1.1); brush([[-41.6, 8.4], [-39, 9.2], [-38.2, 7.4]], 1.1); // nose; the mouth is open
  brush([[-52, 9.4], [-48, 11], [-43.8, 9.8]], 1.4); brush([[-38.2, 7.4], [-34, 11], [-29.4, 16], [-27, 20.6]], 1.6); brush([[-53, 3], [-48, .4], [-42, .4], [-36, 4.6], [-31, 12], [-27, 20.6]], 1.5);
  for (let i = 0; i < 8; i++) brush([[-50 + i * 1.7, 7.6 - i * .1], [-43.4 + i * 1.3, 4 + i * .3], [-36.6 + i * .7, 8 + i * .8]], .6, .75); wash([[-52, 4], [-48, 10], [-41, 7.6], [-34, 11], [-28, 19], [-33, 8], [-41, 1.4]], .3);
  // a comfortable man
  brush([[-40, -4.6], [-36, -1], [-32, 4.4], [-27, 9], [-18, 14.4], [-7, 16.4], [4, 13.6], [11, 7.4], [15, 3]], 2.2); brush([[-40, -20.4], [-37, -14], [-38, -6]], 1.6);
  brush([[15, 3], [23, 12], [32, 23.6], [37, 25], [40.6, 21], [43, 8], [46.6, -10]], 2.1); brush([[18, -12], [25, -2], [33, 9.6], [34.6, 1], [36.4, -12]], 1.6); // the knee that is up
  brush([[46.6, -10], [46, -14.4], [50, -14.6], [57, -17.6], [57.4, -20], [36, -20.4], [36.4, -12]], 1.8); brush([[46, -14.4], [36.4, -13]], .9); // boot
  brush([[30, -19.6], [36, -19.4]], 1); brush([[57, -12.4], [64, -11.6], [69, -10], [70.6, -1.6], [75, -1.8], [75.6, -12], [73.4, -20]], 1.7); brush([[50, -10.6], [57, -12.4]], 1.5); brush([[70.6, -4], [75, -4.6]], .7); x.fillStyle = 'rgba(104,26,12,.8)'; fill(spline([[72, -12], [74, -10.6], [74.4, -13.6], [72.6, -14.8]])); // the other, with a hole in it
  brush([[2, 14], [6, 5], [7, -8], [4, -20]], 1.1, .75); brush([[-24, 10.4], [-19, 0], [-18, -12], [-20, -20]], .9, .6); wash([[-24, 10], [-8, 15.6], [3, 13], [6.6, 4], [7, -10], [4, -20], [-19, -20], [-18, -6]], .2); // apron
  for (const [a, b] of [[-14, -3], [-12, -9], [-2, -5]]) brush([[a, b], [a + 6, b + 1.4], [a + 11, b - .4]], .6, .5);
  brush([[24, 8], [28, 11.6], [31, 18]], .7, .6); brush([[39, 4], [41, 12]], .7, .6);
  // one arm over the edge, still holding the trowel
  brush([[-34, 1.4], [-37, -6], [-37, -16], [-35.6, -28], [-33.6, -40]], 1.9); brush([[-26, 3], [-26.6, -8], [-27.4, -20], [-27.4, -30], [-27.6, -40]], 1.9); brush([[-35, -30], [-31, -31.6], [-27.4, -30]], 1.1); wash([[-34, 0], [-36.6, -12], [-35, -29], [-27.6, -29], [-26.6, -8], [-27, 2]], .16);
  brush([[-33.6, -40], [-35, -44.6], [-33.6, -49.6], [-31.4, -49.4], [-31.4, -45]], 1.3); brush([[-31.4, -49.4], [-29.4, -50.4], [-28.8, -45]], 1.1); brush([[-29.4, -50.4], [-27, -49], [-26.6, -44], [-27.6, -40]], 1.3);
  brush([[-35.6, -51.6], [-25, -47.4]], 2.4); brush([[-35.6, -51.6], [-39, -54], [-39.6, -58]], 1.3); brush([[-39.6, -58], [-47, -60], [-51.4, -76], [-34.6, -66], [-39.6, -58]], 1.5); wash([[-40, -59], [-46.6, -61], [-50.6, -75], [-35.6, -66]], .34);
  // the cat, on the warm part
  brush([[-19, 17.4], [-20.6, 23], [-15, 28.6], [-6, 29], [2, 25], [4.4, 18.6], [1, 15.4]], 1.9); brush([[-19, 17.4], [-13, 16], [-4, 17.4], [1, 15.4]], 1.2); brush([[-15.6, 28.2], [-20, 27.4], [-24, 23.4], [-23, 18.6], [-18.6, 16.8], [-14, 19]], 1.6); brush([[-23.2, 25], [-25.4, 29.6], [-20.8, 27.4]], 1.3); brush([[-19.4, 28], [-17.6, 32], [-15, 28.6]], 1.3);
  brush([[-22.4, 21.8], [-21.2, 21], [-20, 21.8]], .8); brush([[-18, 22.4], [-16.8, 21.6], [-15.6, 22.6]], .8); brush([[4, 18], [6, 12], [1.6, 8.4], [-1, 11]], 1.8); wash([[-23, 19], [-20, 27], [-12, 29], [-2, 27.6], [4, 20], [-4, 17], [-16, 16.6]], .5);
  // six, and one to go
  for (let i = 0; i < 4; i++) brush([[44 + i * 4, 54 + i % 2], [43.4 + i * 4, 44 - i % 2]], 1.2); brush([[41, 45], [59.4, 53]], 1.2); brush([[65, 54.4], [64.4, 43.6]], 1.2);
  return c;
}
