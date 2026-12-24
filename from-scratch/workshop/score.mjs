// How well does each doodle learn? node score.mjs ../doodles.json [from] [count]
// Prints the mark, the speed over a minute and how often it got stuck. I left out the doodles that kept falling over.
import { readFileSync } from 'node:fs';
import { build } from '../js/build.js';
import { load, Body, PLANET } from '../js/body.js';
import { learn } from '../js/evolve.js';

await load(readFileSync(new URL('../js/body.wasm', import.meta.url)));
const all = JSON.parse(readFileSync(process.argv[2])), from = +(process.argv[3] ?? 0), count = +(process.argv[4] ?? all.length);
for (const [k, d] of all.entries()) {
  if (k < from || k >= from + count) continue;
  const plan = build(d.s.map(s => Array.from({ length: s.length / 2 }, (_, i) => [s[2 * i], s[2 * i + 1]])), 1.2), g = learn(plan, 1.6, k + 1); let r; do r = g.next(); while (!r.done);
  const b = new Body(plan, 1.6); b.think(0, r.value.brain); let gone = 0, last = Math.PI / 2, mark = 0, stuck = 0;
  for (let f = 1; f <= 3600; f++) { b.frame(); const t = Math.atan2(b.get('cy', 0, 0), b.get('cx', 0, 0)); let a = last - t; if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; last = t; gone += a * PLANET; if (f % 240 === 0) { if (Math.abs(gone - mark) < .5) stuck++; mark = gone; } }
  b.drop(); console.log(k, d.w, 'mark', r.value.mark.toFixed(2), 'speed', (gone / 60).toFixed(2), 'stuck', stuck);
}
