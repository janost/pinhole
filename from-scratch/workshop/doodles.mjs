// Makes doodles.json from raw files of the Quick, Draw! dataset (see SOURCES.txt).
// node doodles.mjs <folder with <word>.ndjson> <picks: lines of "word number number ..."> <out.json> [words to begin with, "word:number,..."]
import { readFileSync, writeFileSync } from 'node:fs';
const [dir, picks, out, first = ''] = process.argv.slice(2), STEP = 40, starters = new Set(first.split(',')), all = [];
for (const row of readFileSync(picks, 'utf8').trim().split('\n')) {
  const [word, ...ids] = row.split(' '), lines = readFileSync(`${dir}/${word}.ndjson`, 'utf8').split('\n');
  for (const id of ids) {
    const d = JSON.parse(lines[id]).drawing; let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (const [x, y] of d) x.forEach((v, i) => { a = Math.min(a, v); c = Math.max(c, v); b = Math.min(b, y[i]); e = Math.max(e, y[i]); }); const k = 255 / Math.max(c - a, e - b);
    const s = d.map(([x, y, t]) => { // where the hand was every 40 ms
      const n = Math.max(1, Math.round((t.at(-1) - t[0]) / STEP)), p = []; let i = 0; for (let q = 0; q <= n; q++) { const w = t[0] + (t.at(-1) - t[0]) * q / n; while (i < t.length - 2 && t[i + 1] < w) i++; const j = Math.min(i + 1, t.length - 1), f = t[j] > t[i] ? Math.min(1, Math.max(0, (w - t[i]) / (t[j] - t[i]))) : 0, X = Math.round((x[i] + (x[j] - x[i]) * f - a) * k), Y = Math.round((y[i] + (y[j] - y[i]) * f - b) * k); if (p.length > 1 && p.at(-2) === X && p.at(-1) === Y) continue; p.push(X, Y); }
      if (p.length < 4) p.push(p[0] + 1, p[1] + 1); return p; });
    all.push({ w: word.replaceAll('_', ' '), s, ...(starters.has(`${word}:${id}`) ? { first: 1 } : {}) });
  }
}
writeFileSync(out, '[\n' + all.map(q => JSON.stringify(q)).join(',\n') + '\n]\n'); console.log(all.length, 'doodles');
