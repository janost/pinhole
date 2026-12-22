// Every photograph becomes a cover. Composed on a 2D canvas: photo, masthead, her head over the
// masthead, then the cover lines on whichever side she is not.

const COVER_W = 1200, COVER_H = 1560;
const HEADLINES = [
  ['Bin Liner', 'Collected on Thursday. Worn on Wednesday.'], ['Foil Blanket', 'She finished. She is fine.'], ['Hi-Vis', 'Seen, finally.'],
  ['Carrier Bag', 'Ten pence, well spent.'], ['Laundry Bag', 'Everything she owns, in one look.'], ['Cling Film', 'Keeps for up to three days.'],
  ['Tarpaulin', 'Laid down, launched, listing.'], ['Till Receipts', 'What it really cost.'], ['Satsuma Net', 'Caught looking.'],
  ['Video Tape', 'Be kind.'], ['Bubble Wrap', 'Do not touch. All right, once.'], ['The Bride', 'Two-ply, and in love.'],
  ['The Designer', 'Wears nothing. Says less.'],
];
const COVER_LINES = [
  ['We came first', 'The chicken responds, page 40'], ['Hard-boiled', 'She talks. Eventually'], ['Free range at forty', 'And no idea where to go'],
  ['Is your carton holding you back?', 'Take the test'], ['Scrambled', '“Now I’m fine”'], ['Best before', 'How to read your own bottom'],
  ['Double yolk?', 'What the doctors won’t say'], ['Cracks', 'This season, show them'], ['Over easy', 'Leaving him in under four minutes'],
  ['Soft or hard?', '400 readers answer'], ['Rolling', 'A beginner’s guide'], ['Quail', 'Small, spotted, furious'],
  ['Sitting still', 'Twelve exciting new ways'], ['Poached', 'The year’s worst thefts'], ['Sunny side', 'Where to be seen lying down'],
  ['Who sat on you?', 'Tracing your mother'], ['The top shelf', 'Life in the fridge door'], ['Ostrich sizes', 'Now in store. Bring a van'],
  ['Shell care', 'From 49p'], ['Beaten', 'But still standing in peaks'], ['Your other eleven', 'When the box grows apart'], ['Devilled', 'My night with the paprika'],
];

class Covers {
  constructor() { this.issue = 0; this.deck = []; this.rand = seeded(Date.now() & 0xffff); }

  lines(n) {
    const out = [];
    while (out.length < n) {
      if (!this.deck.length) this.deck = COVER_LINES.map(l => [this.rand(), l]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      out.push(this.deck.pop());
    }
    return out;
  }

  /** Share of each half taken up by the model between two heights. */
  static weigh(matte, y0, y1) {
    const s = document.createElement('canvas'); s.width = 24; s.height = 32;
    const c = s.getContext('2d', { willReadFrequently: true }); c.drawImage(matte, 0, 0, 24, 32);
    const d = c.getImageData(0, 0, 24, 32).data; let l = 0, r = 0;
    for (let y = y0 * 32 | 0; y < y1 * 32; y++) for (let x = 0; x < 24; x++) (x < 12 ? l += d[(y * 24 + x) * 4 + 3] * (12 - x) : r += d[(y * 24 + x) * 4 + 3] * (x - 11));
    return [l, r];
  }

  make(photo, matte, look, fallen) {
    const W = COVER_W, H = COVER_H, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), n = ++this.issue, ink = { ink: '#fff', wobble: 0.05 };
    c.drawImage(photo, 0, 0, W, H);
    // masthead, tight to the edges
    const face = (size, weight, it) => `${it ? 'italic ' : ''}${weight} ${size}px "Bodoni Moda", Didot, "Bodoni MT", serif`;
    // display sizes are set small and scaled up: the font's optical sizing would otherwise thin the hairlines away
    const big = (t, x, y, w, max, weight, it, opt, tall = 1) => {
      c.font = face(opt, weight, it); const k = Math.min(w / c.measureText(t).width, max / opt);
      c.save(); c.translate(x, y); c.scale(k, k * tall); c.fillText(t, 0, 0); c.restore();
    };
    const accent = look.accent || '#fff';
    c.textBaseline = 'alphabetic'; c.textAlign = 'center'; c.fillStyle = accent;
    big('PALTRY', W / 2, 342, 1132, 999, 800, false, 34, 1.16);
    dots(c, `NO ${n}`, 44, 28, 4, ink);
    const when = 'DEC 2026'; dots(c, when, W - 44 - dotWidth(when, 4), 28, 4, ink);
    const mid = 'THE EGG ISSUE'; dots(c, mid, (W - dotWidth(mid, 4)) / 2, 28, 4, ink);
    // her, in front of the letters
    const cut = document.createElement('canvas'); cut.width = W; cut.height = H;
    const q = cut.getContext('2d'); q.drawImage(matte, 0, 0, W, H); q.globalCompositeOperation = 'source-in'; q.drawImage(photo, 0, 0, W, H);
    c.drawImage(cut, 0, 0);
    // lower third falls off a little so type holds
    const g = c.createLinearGradient(0, H * 0.70, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.42)'); c.fillStyle = g; c.fillRect(0, H * 0.7, W, H * 0.3);

    const [l, r] = Covers.weigh(matte, 0.28, 0.72), right = l > r, x = right ? W - 48 : 48;
    c.textAlign = right ? 'right' : 'left';
    const wrap = (s, w) => { const out = ['']; for (const t of s.split(' ')) { const z = out.at(-1) ? out.at(-1) + ' ' + t : t; if (c.measureText(z).width > w && out.at(-1)) out.push(t); else out[out.length - 1] = z; } return out; };
    let y = 470;
    c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 18;
    this.lines(4).forEach(([a, b], i) => {
      c.fillStyle = i % 2 ? '#fff' : accent; const z = i ? 50 : 62, k = z / 22, lh = z; c.font = face(22, 750, i % 2);
      for (const t of wrap(a, 340 / k)) { c.save(); c.translate(x, y); c.scale(k, k); c.fillText(t, 0, 0); c.restore(); y += lh; }
      c.fillStyle = '#fff'; c.font = face(29, 550, !(i % 2)); y -= lh - 40;
      for (const t of wrap(b, 325)) { c.fillText(t, x, y); y += 33; }
      y += 52;
    });
    // headline
    const [title, deck] = fallen ? ['Keeled Over', `Look ${look.no} goes down. The pictures.`] : HEADLINES[look.no - 1];
    c.fillStyle = accent; c.textAlign = 'left'; big(title, 40, H - 112, 860, 215, 800, true, 30);
    c.fillStyle = '#fff'; c.font = face(37, 500); c.fillText(deck, 48, H - 52); c.shadowBlur = 0;
    this.barcode(c, W - 44 - 196, H - 44 - 150, n);
    return cv;
  }

  barcode(c, x, y, n) {
    c.fillStyle = '#fff'; c.fillRect(x, y, 196, 150);
    c.fillStyle = '#000'; const r = seeded(n * 91);
    for (let i = 14; i < 180;) { const w = 1 + (r() * 4 | 0); c.fillRect(x + i, y + 12, w, 82); i += w + 1 + (r() * 4 | 0); }
    dots(c, `5 0127 12 ${String(n).padStart(2, '0')}`, x + 12, y + 102, 2.0, { ink: '#000', wobble: 0 }); dots(c, '99P FOR SIX', x + 12, y + 124, 2.5, { ink: '#000', wobble: 0 });
  }
}
