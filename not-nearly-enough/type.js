// Single-stroke lettering, drawn the way a pen would. Every glyph is a chain of points; a third number is the
// bulge (tan of a quarter of the arc angle) of the segment arriving there. Straight segments take their bulge
// from `bow`: until somebody invents the straight line, no letter has one.
window.NNE = window.NNE || {};
NNE.Type = (() => {
  const G = {
    a: '4,2 0,2,1 4,2,1;4,4 4,0', b: '0,6 0,0;0,2 4,2,-1 0,2,-1', c: '3.41,3.41 3.41,.59,2.41', d: '4,6 4,0;4,2 0,2,1 4,2,1', e: '0,2 4,2;4,2 0,2,1 3.41,.59,.67', f: '2.5,5.8 .9,4.6,.6 .9,0;0,4 2.2,4',
    g: '4,2 0,2,1 4,2,1;4,4 4,-.3 .4,-1.5,-.75', h: '0,6 0,0;0,2.2 3.6,2.2,-1 3.6,0', i: '0,4 0,0;0,5.5 0,5.7', j: '1,4 1,-.8 -.5,-1.9,-.5;1,5.5 1,5.7', k: '0,6 0,0;3,4 0,1.5;1.1,2.4 3.2,0', l: '0,6 0,.8 .9,0,.41',
    m: '0,4 0,0;0,2.5 3,2.5,-1 3,0;3,2.5 6,2.5,-1 6,0', n: '0,4 0,0;0,2.2 3.6,2.2,-1 3.6,0', o: '0,2 4,2,-1 0,2,-1', p: '0,4 0,-2;0,2 4,2,-1 0,2,-1', q: '4,4 4,-2;4,2 0,2,1 4,2,1', r: '0,4 0,0;0,2 2.2,3.8,-.6',
    s: '2.44,3.34 1.5,2,1.92 .56,.66,-1.92', t: '1,5.4 1,.9 2.1,0,.45;0,4 2.2,4', u: '0,4 0,1.8 3.6,1.8,1;3.6,4 3.6,0', v: '0,4 1.7,0 3.4,4', w: '0,4 1.4,0 2.8,4 4.2,0 5.6,4', x: '0,4 3.2,0;3.2,4 0,0', y: '0,4 1.8,0;3.4,4 .9,-2', z: '0,4 3,4 0,0 3.1,0',
    A: '0,0 2.3,6 4.6,0;.8,2 3.8,2', B: '0,0 0,6 2,6 2,3.2,-1 0,3.2;2,3.2 2,0,-1 0,0', C: '5.12,5.12 5.12,.88,2.41', D: '0,0 0,6 1.6,6 1.6,0,-1 0,0', E: '3.4,6 0,6 0,0 3.5,0;0,3.1 2.9,3.1', F: '3.4,6 0,6 0,0;0,3.1 2.8,3.1', G: '5.12,5.12 6,3,5.03 3.6,3',
    H: '0,6 0,0;4.2,6 4.2,0;0,3.1 4.2,3.1', I: '0,6 0,0', J: '2.6,6 2.6,1.3 0,1.3,-1', K: '0,6 0,0;3.8,6 0,2.4;1.3,3.7 4,0', L: '0,6 0,0 3.2,0', M: '0,0 .5,6 2.9,1.4 5.3,6 5.8,0', N: '0,0 0,6 4.2,0 4.2,6', O: '0,3 6,3,-1 0,3,-1', P: '0,0 0,6 2,6 2,2.9,-1 0,2.9',
    Q: '0,3 6,3,-1 0,3,-1;3.8,1.8 5.8,-.2', R: '0,0 0,6 2,6 2,2.9,-1 0,2.9;1.9,2.9 3.9,0', S: '3.41,5.01 2,3,1.92 .59,.99,-1.92', T: '0,6 4.4,6;2.2,6 2.2,0', U: '0,6 0,2.1 4.2,2.1,1 4.2,6', V: '0,6 2.2,0 4.4,6', W: '0,6 1.7,0 3.4,5.4 5.1,0 6.8,6', X: '0,6 4,0;4,6 0,0', Y: '0,6 2,3 4,6;2,3 2,0', Z: '0,6 4,6 0,0 4.1,0',
    0: '0,4 3.4,4,-1 3.4,2 0,2,-1 0,4', 1: '0,4.7 1.4,6 1.4,0', 2: '.1,4.6 3.1,3.6,-1.25 0,0 3.5,0', 3: '.3,5.2 1.6,3.2,-1.6;1.6,3.2 .1,.9,-1.7', 4: '2.7,0 2.7,6 0,1.7 3.8,1.7', 5: '3.1,6 .5,6 .3,3.3;.3,3.3 .1,.7,-1.9', 6: '3,6 .2,2.7,.18;0,1.8 3.6,1.8,-1 0,1.8,-1', 7: '0,6 3.5,6 1.2,0', 8: '1.7,3.2 1.7,6,1 1.7,3.2,1;1.7,3.2 1.7,0,-1 1.7,3.2,-1', 9: '3.6,4.2 0,4.2,1 3.6,4.2,1;3.55,3.9 .6,0,-.18',
    '.': '0,0 0,.16', ',': '.2,.1 -.25,-1', '!': '0,6 0,1.8;0,.1 0,.3', '’': '.2,6 -.1,4.9', ':': '0,.1 0,.3;0,3.4 0,3.6', '-': '0,2.3 2,2.3',
  };
  const sampled = {}, wid = { ' ': 1.9 };
  const parse = ch => {
    if (sampled[ch]) return sampled[ch]; const st = (G[ch] || '').split(';').filter(Boolean).map(s => s.split(' ').map(p => p.split(',').map(Number)));
    let hi = 0; for (const s of st) for (const p of s) hi = Math.max(hi, p[0]); if (ch in G) wid[ch] = hi; return sampled[ch] = st;
  };
  // polyline of one segment with bulge b
  function arc(out, p, q, b) {
    const dx = q[0] - p[0], dy = q[1] - p[1], c = Math.hypot(dx, dy) || 1e-6; if (Math.abs(b) < .004) { out.push(q); return; }
    const th = 4 * Math.atan(b), r = c / (2 * Math.sin(th / 2)), h = r * Math.cos(th / 2), cx = (p[0] + q[0]) / 2 - dy / c * h, cy = (p[1] + q[1]) / 2 + dx / c * h, a0 = Math.atan2(p[1] - cy, p[0] - cx), n = Math.max(3, Math.ceil(Math.abs(th) / .22));
    for (let i = 1; i <= n; i++) { const a = a0 + th * i / n; out.push([cx + Math.cos(a) * Math.abs(r), cy + Math.sin(a) * Math.abs(r)]); }
  }
  const width = (s, gap = 1.35) => { let x = 0; for (const c of s) { parse(c); x += (wid[c] || 0) + gap; } return x - gap; };

  // draw `s` with its first `frac` of ink. cap height = 6 units * u pixels
  // `tone(x, y)` gives the colour for a letter standing there
  function draw(g, s, x, y, u, frac, bow, erase = 0, tone = null) {
    const runs = []; let total = 0, k = 0;
    for (const ch of s) {
      for (const st of parse(ch)) { const pts = [[st[0][0], st[0][1]]]; for (let i = 1; i < st.length; i++) { const b = st[i][2], sg = NNE.hash(++k * 3.7) > .5 ? 1 : -1; arc(pts, st[i - 1], st[i], b === undefined ? sg * bow * (.6 + .7 * NNE.hash(k)) : b * (1 + bow * .35 * sg)); }
        let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); runs.push([pts, x, l, wid[ch] || 0]); total += l + .8; }
      x += ((wid[ch] || 0) + 1.35) * u;
    }
    let left = total * frac, skip = total * erase, pen = null, lx = null; g.beginPath();
    for (const [pts, ox, l, wd] of runs) {
      if (left <= 0) break; if (tone && ox !== lx) { if (lx !== null) { g.stroke(); g.beginPath(); } lx = ox; g.strokeStyle = tone(ox + wd * u * .5, y - 2.5 * u); } if (skip >= l + .8) { skip -= l + .8; left -= l + .8; continue; }
      let on = false; for (let i = 1; i < pts.length && left > 0; i++) { let a = pts[i - 1], b = pts[i]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (skip > 0) { if (skip >= d) { skip -= d; left -= d; continue; } const f = skip / d; a = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; skip = 0; } const f = Math.min(1, left / d); if (!on) { g.moveTo(ox + a[0] * u, y - a[1] * u); on = true; } pen = [ox + (a[0] + (b[0] - a[0]) * f) * u, y - (a[1] + (b[1] - a[1]) * f) * u]; g.lineTo(pen[0], pen[1]); left -= d; }
      left -= .8;
    }
    g.stroke(); return pen;
  }
  const wrap = (s, max) => { const out = []; for (const para of s.split('\n')) { let line = ''; for (const w of para.split(' ')) { const t = line ? line + ' ' + w : w; if (width(t) > max && line) { out.push(line); line = w; } else line = t; } out.push(line); } return out; };
  return { draw, width, wrap };
})();
