// A single-stroke alphabet, bent the way a neon tube would be. Grid is 4 wide, 6 tall, y down.
// Written as a plain function because the painting worker needs its own copy.
BU.makeNeon = function () {
  const G = {
    A: 'M0 6L2 0L4 6M.75 4H3.25', B: 'M0 0V6H2.4A1.6 1.6 0 0 0 2.4 2.8H0M0 0H2.1A1.4 1.4 0 0 1 2.1 2.8', C: 'M4 1.6A2 2 0 0 0 0 2V4A2 2 0 0 0 4 4.4',
    D: 'M0 0V6H1.8A2.2 2.2 0 0 0 4 3.8V2.2A2.2 2.2 0 0 0 1.8 0Z', E: 'M3.6 0H0V6H3.6M0 2.9H2.9', F: 'M3.6 0H0V6M0 2.9H2.9',
    G: 'M4 1.6A2 2 0 0 0 0 2V4A2 2 0 0 0 4 4V3.2H2.4', H: 'M0 0V6M4 0V6M0 3H4', I: 'M0 0V6', J: 'M3 0V4.5A1.5 1.5 0 0 1 0 4.5', K: 'M0 0V6M3.8 0L0 3.7M1.4 2.4L4 6',
    L: 'M0 0V6H3.4', M: 'M0 6V0L2.4 4L4.8 0V6', N: 'M0 6V0L4 6V0', O: 'M2 0A2 2 0 0 0 0 2V4A2 2 0 0 0 4 4V2A2 2 0 0 0 2 0Z',
    P: 'M0 6V0H2.3A1.6 1.6 0 0 1 2.3 3.2H0', Q: 'M2 0A2 2 0 0 0 0 2V4A2 2 0 0 0 4 4V2A2 2 0 0 0 2 0ZM2.5 4.3L4.2 6.3', R: 'M0 6V0H2.3A1.6 1.6 0 0 1 2.3 3.2H0M2 3.2L4 6',
    S: 'M3.9 1.4A1.9 1.5 0 0 0 .1 1.5C.1 3.3 3.9 2.6 3.9 4.5A1.9 1.5 0 0 1 .1 4.6', T: 'M0 0H4M2 0V6', U: 'M0 0V4A2 2 0 0 0 4 4V0', V: 'M0 0L2 6L4 0',
    W: 'M0 0L1.3 6L2.6 1.2L3.9 6L5.2 0', X: 'M0 0L4 6M4 0L0 6', Y: 'M0 0L2 3L4 0M2 3V6', Z: 'M0 0H4L0 6H4', '.': 'M0 5.9V6', ',': 'M.3 5.7L0 6.7', "'": 'M0 0V1.4', '-': 'M0 3H2',
  };
  const W = { M: 4.8, W: 5.2, I: 0, E: 3.6, F: 3.6, L: 3.4, J: 3, '.': 0, ',': 0.3, "'": 0, '-': 2, ' ': 1.6 };
  const width = (c) => W[c] ?? 4;
  const measure = (text, gap = 1.7) => [...text].reduce((x, c) => x + width(c) + gap, -gap);

  function draw(ctx, text, x, y, size, gap = 1.7) {
    const s = size / 6;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineWidth /= s;
    for (const c of text) { if (G[c]) ctx.stroke(new Path2D(G[c])); ctx.translate(width(c) + gap, 0); }
    ctx.restore();
  }

  function svg(text, gap = 2) {
    let x = 0, d = '';
    for (const c of text.toUpperCase()) { if (G[c]) d += `<path transform="translate(${x.toFixed(2)} 0)" d="${G[c]}"/>`; x += width(c) + gap; }
    return `<svg viewBox="-.6 -.6 ${(x - gap + 1.2).toFixed(2)} 7.4" aria-hidden="true">${d}</svg>`;
  }
  return { draw, measure, svg };
};
BU.neon = BU.makeNeon();
