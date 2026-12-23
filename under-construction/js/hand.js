// Her handwriting: one continuous thread. Each letter is a list of points for a smooth curve; '|' makes a corner.
// Units are x-heights, y up, baseline 0. The last point of a letter leads into the first point of the next one.
const c = '|';
const LETTERS = {
  a: [[.62,.86],[.34,1],[.04,.55],[.2,.04],[.5,.28],[.66,.95],c,[.66,.45],[.74,.06],[1.0,.2]],
  b: [[.0,.12],[.32,.8],[.5,1.7],[.36,2.1],[.2,1.6],[.17,.55],[.3,.03],[.6,.2],[.66,.75],[.52,.98],[.62,.8],[1.0,.86]],
  c: [[.6,.78],[.4,1],[.08,.6],[.18,.08],[.5,.02],[.85,.24]],
  d: [[.62,.84],[.34,1],[.04,.55],[.2,.04],[.5,.3],[.68,1.1],[.74,2.1],c,[.68,1.0],[.72,.14],[.92,.04],[1.12,.24]],
  e: [[.0,.14],[.34,.4],[.56,.78],[.38,1.02],[.12,.68],[.18,.16],[.48,.0],[.86,.24]],
  g: [[.62,.86],[.34,1],[.04,.55],[.2,.04],[.5,.28],[.66,.95],c,[.64,.0],[.56,-.8],[.32,-1.02],[.16,-.72],[.5,-.24],[1.0,.22]],
  h: [[.0,.12],[.36,.8],[.56,1.7],[.42,2.1],[.25,1.6],[.2,.8],[.2,.0],c,[.3,.6],[.58,1],[.78,.72],[.8,.22],[.98,.02],[1.22,.24]],
  i: [[.0,.2],[.24,.95],c,[.24,.4],[.36,.04],[.64,.22]],
  j: [[.0,.2],[.3,.95],c,[.28,.0],[.2,-.8],[-.02,-1.0],[-.14,-.7],[.2,-.2],[.62,.22]],
  k: [[.0,.12],[.34,.8],[.5,1.7],[.38,2.1],[.22,1.6],[.18,.8],[.18,.0],c,[.26,.55],[.52,.98],[.66,.74],[.3,.5],c,[.5,.3],[.72,.02],[1.0,.22]],
  l: [[.0,.12],[.32,.8],[.5,1.7],[.36,2.1],[.2,1.6],[.18,.5],[.32,.02],[.64,.22]],
  m: [[.0,.3],[.16,.96],c,[.18,.0],c,[.26,.6],[.48,1],[.62,.7],[.62,.0],c,[.7,.6],[.92,1],[1.08,.7],[1.1,.2],[1.26,.02],[1.5,.24]],
  n: [[.0,.3],[.16,.96],c,[.18,.0],c,[.28,.6],[.54,1],[.7,.7],[.72,.2],[.88,.02],[1.12,.24]],
  o: [[.52,.98],[.24,.94],[.04,.5],[.26,.02],[.6,.2],[.66,.68],[.46,.98],[.6,.82],[1.0,.88]],
  p: [[.0,.3],[.18,.96],c,[.14,-1.0],c,[.2,.4],[.46,1],[.76,.72],[.66,.14],[.36,.02],[.62,.02],[1.0,.22]],
  r: [[.0,.62],[.14,1.06],[.24,.86],[.52,.9],c,[.5,.4],[.62,.03],[.92,.22]],
  s: [[.0,.14],[.3,.62],[.42,1.02],c,[.46,.7],[.62,.3],[.4,.0],[.12,.12],c,[.5,.03],[.86,.22]],
  t: [[.0,.2],[.3,1.0],[.38,1.7],c,[.32,.8],[.36,.12],[.54,.02],[.8,.24]],
  u: [[.0,.3],[.14,.95],c,[.14,.35],[.34,.02],[.58,.3],[.7,.95],c,[.7,.35],[.82,.04],[1.08,.24]],
  v: [[.0,.7],[.16,.95],[.26,.5],[.42,.02],[.66,.5],[.7,.96],[.82,.82],[1.1,.88]],
  w: [[.02,.86],[.12,.94],[.14,.4],[.34,.02],[.56,.3],[.64,.9],c,[.66,.35],[.86,.02],[1.1,.36],[1.12,.96],[1.24,.82],[1.52,.86]],
  y: [[.0,.3],[.14,.95],c,[.14,.4],[.32,.04],[.56,.3],[.68,.95],c,[.62,.0],[.52,-.8],[.28,-1.02],[.12,-.72],[.48,-.24],[1.0,.22]],
  z: [[.0,.7],[.2,.98],[.46,.86],[.5,.6],[.12,.02],c,[.4,.16],[.7,.02],[.98,.2]],
};
const DOTS = { i: [.3, 1.42], j: [.36, 1.42] };
const CROSS = { t: [[.08, 1.18], [.7, 1.26]] };
// Letters that leave from the top; the next one skips its entry stroke.
const HIGH = 'bovw';

function curve(p, step, out) {
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i], b = p[i], d = p[i + 1], e = p[i + 2] ?? d;
    const n = Math.max(2, Math.ceil(Math.hypot(d[0] - b[0], d[1] - b[1]) / step));
    for (let k = i || !out.length ? 0 : 1; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(j => .5 * (2 * b[j] + (d[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * d[j] - e[j]) * t2 + (3 * b[j] - a[j] - 3 * d[j] + e[j]) * t3)));
    }
  }
  out.push(p[p.length - 1]);
}

// Returns strokes in x-heights: the word itself first, then any dots and crosses. Centred on x, baseline at 0.
// stroke.corners lists the points where the thread turns sharply.
export function write(word, step = .06, slant = .14) {
  const strokes = [], extra = [];
  let runs = [[]], x = 0, prev = '';
  const flush = () => {
    const s = []; s.corners = []; runs.filter(r => r.length > 1).forEach(r => { if (s.length) s.corners.push(s.length - 1); curve(r, step, s); });
    for (let i = 1; i < s.length - 1; i++) { const a = Math.atan2(s[i][1] - s[i - 1][1], s[i][0] - s[i - 1][0]), b = Math.atan2(s[i + 1][1] - s[i][1], s[i + 1][0] - s[i][0]); if (Math.cos(a - b) < .55 && !s.corners.includes(i)) s.corners.push(i); }
    if (s.length) strokes.push(s);
    runs = [[]];
  };
  for (const ch of word) {
    if (ch === ' ') { flush(); x += .7; prev = ''; continue; }
    const pts = LETTERS[ch], at = x;
    pts.forEach((p, i) => {
      if (p === c) { const last = runs.at(-1).at(-1); runs.push([last]); return; }
      if (i === 0 && prev && !HIGH.includes(prev) && !'acdgo'.includes(ch)) return;
      if (i === 0 && prev && HIGH.includes(prev) && !'acdgorvwz'.includes(ch)) return;
      runs.at(-1).push([at + p[0], p[1]]);
    });
    if (DOTS[ch]) { const [dx, dy] = DOTS[ch]; extra.push([[at + dx - .05, dy], [at + dx + .05, dy + .04]]); }
    if (CROSS[ch]) { const s = []; curve(CROSS[ch].map(p => [at + p[0], p[1]]), step, s); extra.push(s); }
    x += pts.at(-1)[0] - .02; prev = ch;
  }
  flush();
  const all = strokes.concat(extra).map(s => Object.assign(s.map(([a, b]) => [a + b * slant, b]), { corners: s.corners ?? [] }));
  const xs = all.flat().map(p => p[0]), lo = Math.min(...xs), hi = Math.max(...xs);
  return { width: hi - lo, strokes: all.map(s => Object.assign(s.map(([a, b]) => [a - (lo + hi) / 2, b]), { corners: s.corners })) };
}
