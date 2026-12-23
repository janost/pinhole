// Lettering. The angel speaks in gold uncials when it forgets itself, and in a quieter hand when it remembers.
const HAND = { big: 'Uncial', voice: 'Almendra', you: 'Almendra', hint: 'Almendra' };
export const HINTS = { hide: 'Hold to hide your eyes', open: 'You can look now', tell: 'Hold to say it back', again: 'Hold to begin again' };

export function lettering(R, aloud) {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), slot = { big: { now: null, want: null, a: 0 }, small: { now: null, want: null, a: 0 } }; let W = 1, H = 1, k = 1, stale = true;
  const paint = () => {
    c.width = W; c.height = H; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter'; const tall = H > W;
    const put = (text, x, y, size, font, fill, halo) => { g.font = `${size}px ${font}`; for (const [wide, dark] of [[1.7, 38], [1.4, 52], [1.15, 70], [.9, 95]]) { g.strokeStyle = `rgb(0 0 ${dark})`; g.lineWidth = size * halo * wide; g.strokeText(text, x, y); } g.fillStyle = fill; g.fillText(text, x, y); };
    if (slot.big.now) { // the whole width, struck a word at a time
      const said = slot.big.now, rows = tall ? ['Be', 'not', 'afraid'] : ['Be not', 'afraid'], all = 'be not afraid'; let start = 0; g.font = '100px Uncial'; const size = Math.min(W * (tall ? .80 : .74) / Math.max(...rows.map(r => g.measureText(r).width)) * 100, H * (tall ? .22 : .40)), gap = size * .86, y0 = H * (tall ? .5 : .47) - gap * (rows.length - 1) / 2 + size * .34;
      rows.forEach((row, i) => { const shown = Math.max(0, Math.min(row.length, said.length - start)); start += row.length + 1; if (!shown) return; g.font = `${size}px Uncial`; const x = W / 2 - g.measureText(row).width / 2; g.textAlign = 'left'; put(row.slice(0, shown), x, y0 + i * gap, size, 'Uncial', '#f00', .10); g.textAlign = 'center'; });
    }
    if (slot.small.now) {
      const [text, kind] = slot.small.now, words = (HINTS[text] || text).split(' '), base = Math.min(W / (tall ? 13.5 : 24), H / 13, 46 * k) * (kind === 'hint' ? .8 : kind === 'you' ? 1.5 : 1.12), size = Math.max(base, (kind === 'hint' ? 21 : 23) * k); g.font = `${size}px Almendra`;
      const lay = most => { const lines = ['']; for (const w of words) { const next = (lines.at(-1) + ' ' + w).trim(); if (lines.at(-1) && g.measureText(next).width > most) lines.push(w); else lines[lines.length - 1] = next; } return lines; };
      let lines = lay(W * .88); if (lines.length > 1) { let most = W * .88; while (most > W * .3 && lay(most * .95).length === lines.length) most *= .95; lines = lay(most); } // as even as they will go
      lines.forEach((l, i) => put(l, W / 2, H * (kind === 'you' ? .84 : kind === 'hint' ? .925 : .86) + (i - lines.length + 1) * size * 1.15, size, 'Almendra', '#0f0', .30));
    }
    R.write(c);
  };
  return {
    resize(w, h, dpr) { W = c.width = w; H = c.height = h; k = dpr; stale = true; },
    say(text, kind) { const s = kind === 'big' ? slot.big : slot.small; s.want = text ? kind === 'big' ? text : [text, kind || 'voice'] : null; if (kind === 'big' && text) { s.now = text; s.a = 1; stale = true; } if (text && kind !== 'big') aloud(HINTS[text] || text); if (text === 'be not afraid') aloud('Be not afraid'); if (kind === 'you' && slot.small.now?.[1] === 'you') { slot.small.now = s.want; stale = true; } },
    redraw() { stale = true; },
    // fades one line out before it writes the next, and returns how strongly each hand shows
    step(dt) { for (const s of Object.values(slot)) { if (s.now !== s.want) { s.a -= dt / .45; if (s.a <= 0 || !s.now) { s.a = 0; s.now = s.want; stale = true; } } else if (s.now) s.a = Math.min(1, s.a + dt / .7); } if (stale) { stale = false; paint(); } return [slot.big.a, slot.small.a]; },
  };
}
// The words round the outer wheel.
export function inscription() {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 4096; c.height = 64; g.fillStyle = '#000'; g.fillRect(0, 0, 4096, 64); g.fillStyle = '#fff'; g.font = '50px Uncial'; g.textBaseline = 'middle';
  const all = ['noli timere', 'be not afraid', 'n’aie pas peur', 'ne félj', 'fürchte dich nicht', 'no temas', 'non temere', 'nie bój się', 'frykt ikke', 'não temas', 'vrees niet', 'nenda na amani'].slice(0, 11), widths = all.map(t => g.measureText(t).width), gap = (4096 - widths.reduce((a, b) => a + b, 0)) / all.length; let x = gap / 2;
  all.forEach((t, i) => { g.fillText(t, x, 35); x += widths[i]; g.beginPath(); g.arc(x + gap / 2, 33, 7, 0, 7); g.fill(); x += gap; }); return c;
}
