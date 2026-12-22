'use strict';
// The blog is ordinary HTML. This file measures it as the browser laid it out and redraws it
// onto two canvases, so the page you were reading is the object that sinks.

const BLOG_W = 760;

const PIXEL = {
  '3x5': { 0: '757557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71111', 8: '75757', 9: '75717' },
};
PIXEL['3x5'][0] = '75557';

const DOVE = [
  '..........kkkk..............................',
  '.........kggggk.............................',
  '........kggggggk............................',
  '.......kgggoogggk...........................',
  '......kkgggoogggk...........................',
  '....kkbkgggggggggk..........................',
  '...kbbkkpggggggggk..........................',
  '....kk..kppgggggggk.........................',
  '........kpppgwbwbgk.........................',
  '........kppppbwbwbgkk.......................',
  '........kppppwbwbwggrkkk....................',
  '.......kpppppbwbwbgrrrrrkkk.................',
  '.......kpppppppggggrbrrbrrrkkk..............',
  '.......kppppppppggrrrrrrrrrrrrkkk...........',
  '.......kpppppppppgrbrrbrrbrrbrrrrkkk........',
  '........kppppppppprrrrrrrrrrrrrrrrbbkkk.....',
  '........kpppppppppprbrrbrrbrrbrrrbbbbbbkkk..',
  '.........kpppppppppprrrrrrrrrrrrbbbbbbbbbbkk',
  '..........kpppppppppprbrrbrrbrrbbbbbkkkkkkk.',
  '...........kppppppwwwwrrrrrrrbbbbbkkttttwwk.',
  '............kkpppwwwwwwwwwwwbbbkkktttttwwk..',
  '..............kkwwwwwwwwwwwkkkk..kttttwwk...',
  '................kkkwwwwwkkk.......kkkkkk....',
  '...................klkkl....................',
  '...................l...l....................',
  '...................l...l....................',
  '.................lll.lll....................',
];
const DOVE_INK = { k: '#12282f', g: '#93a7ae', o: '#e08a2c', b: '#1b1f22', w: '#f6f2e4', p: '#d9a9a0', r: '#b8733c', t: '#4a565b', l: '#b8433c' };

function drawDove(c) {
  const g = c.getContext('2d');
  DOVE.forEach((row, y) => [...row].forEach((ch, x) => { if (DOVE_INK[ch]) { g.fillStyle = DOVE_INK[ch]; g.fillRect(x, y + 1, 1, 1); } }));
}

function drawCount(c, n) {
  const g = c.getContext('2d'), s = String(n).padStart(6, '0');
  g.fillStyle = '#6f8a86'; g.fillRect(0, 0, 78, 17);
  [...s].forEach((d, i) => {
    const x = 1 + i * 13;
    g.fillStyle = '#0a0f10'; g.fillRect(x, 1, 11, 15);
    g.fillStyle = '#23302f'; g.fillRect(x, 8, 11, 1);
    g.fillStyle = '#f3efe0';
    [...PIXEL['3x5'][d]].forEach((bits, r) => { for (let b = 0; b < 3; b++) if (+bits & (4 >> b)) g.fillRect(x + 1 + b * 3, 2 + r * 2.6 | 0, 3, 3); });
  });
}

function drawBadge(c) {
  const g = c.getContext('2d'), k = c.dataset.badge;
  const box = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  box('#f6f2e4', 0, 0, 88, 31); box('#12282f', 1, 1, 87, 30);
  g.textBaseline = 'alphabetic';
  if (k === 'view') {
    box('#1d3f49', 1, 1, 86, 29);
    box('#93a7ae', 5, 6, 22, 16); box('#12282f', 7, 8, 18, 12); box('#0000ee', 8, 14, 16, 5); box('#93a7ae', 11, 23, 10, 3);
    g.fillStyle = '#f3efe0'; g.font = 'bold 9px Verdana, "DejaVu Sans", sans-serif';
    g.fillText('800x600', 32, 13); g.font = '9px Verdana, "DejaVu Sans", sans-serif'; g.fillText('or a porch', 32, 24);
  } else {
    box('#d9a9a0', 1, 1, 86, 29); box('#f6f2e4', 5, 5, 17, 21); box('#0000ee', 5, 5, 17, 3);
    for (let y = 11; y < 25; y += 3) box('#93a7ae', 8, y, 11 - (y * 5) % 4, 1);
    g.fillStyle = '#12282f'; g.font = 'bold 9px Verdana, "DejaVu Sans", sans-serif';
    g.fillText('made with', 27, 13); g.fillText('notepad', 27, 24);
  }
}

// Repeating background tile: a 2003 idea of the sea.
function makeTile() {
  const c = document.createElement('canvas'); c.width = c.height = 24;
  const g = c.getContext('2d');
  g.fillStyle = '#2f5f6b'; g.fillRect(0, 0, 24, 24);
  const wave = (ox, oy, col) => {
    g.fillStyle = col;
    [[0, 2], [1, 1], [2, 0], [3, 0], [4, 0], [5, 1], [6, 2], [7, 3], [8, 3], [9, 3], [10, 2], [11, 2]].forEach(([x, y]) => g.fillRect((ox + x) % 24, (oy + y) % 24, 1, 1));
  };
  wave(0, 4, '#4a7c86'); wave(12, 16, '#4a7c86'); wave(0, 5, '#28525d'); wave(12, 17, '#28525d');
  return c;
}

/**
 * Redraw #blog at `scale` texels per CSS pixel.
 * color: what it looks like. map: R = height of boxes and borders, G = link lettering, B = all lettering.
 * chars: one box per visible character, in page pixels. links: one box per <a>.
 */
function rasterizeBlog(blog, scale) {
  const o = blog.getBoundingClientRect();
  const W = Math.round(o.width), H = Math.round(o.height);
  const mk = () => { const c = document.createElement('canvas'); c.width = W * scale; c.height = H * scale; const g = c.getContext('2d', { willReadFrequently: false }); g.scale(scale, scale); return [c, g]; };
  const [color, cg] = mk(), [map, mg] = mk();
  cg.textBaseline = mg.textBaseline = 'alphabetic';
  mg.fillStyle = 'rgb(70,0,0)'; mg.fillRect(0, 0, W, H);
  const chars = [], links = [];

  const depthOf = { head: 60, nav: 90, posts: 70, side: 96, foot: 60 };
  const drawBox = el => {
    const s = getComputedStyle(el), r = el.getBoundingClientRect(), x = r.left - o.left, y = r.top - o.top;
    const lift = el.id in depthOf ? depthOf[el.id] : el.tagName === 'A' ? 170 : 130;
    if (s.backgroundColor !== 'rgba(0, 0, 0, 0)') {
      cg.fillStyle = s.backgroundColor; cg.fillRect(x, y, r.width, r.height);
      mg.fillStyle = `rgb(${lift},0,0)`; mg.fillRect(x, y, r.width, r.height);
    }
    const bt = parseFloat(s.borderTopWidth), bb = parseFloat(s.borderBottomWidth), bl = parseFloat(s.borderLeftWidth), br = parseFloat(s.borderRightWidth);
    const edge = (w, col, a, b, c, d) => { if (!w) return; cg.fillStyle = col; cg.fillRect(a, b, c, d); mg.fillStyle = 'rgb(215,0,0)'; mg.fillRect(a, b, c, d); };
    edge(bt, s.borderTopColor, x, y, r.width, bt); edge(bb, s.borderBottomColor, x, y + r.height - bb, r.width, bb);
    edge(bl, s.borderLeftColor, x, y, bl, r.height); edge(br, s.borderRightColor, x + r.width - br, y, br, r.height);
  };

  const drawText = (node, el, linkId) => {
    const s = getComputedStyle(el), text = node.data, range = document.createRange();
    const font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    cg.font = mg.font = font; cg.fillStyle = s.color;
    mg.globalCompositeOperation = 'lighter';
    mg.fillStyle = linkId < 0 ? 'rgb(0,0,255)' : 'rgb(0,255,255)';
    const ascent = cg.measureText('x').fontBoundingBoxAscent;
    const size = parseFloat(s.fontSize), lines = [];
    for (let i = 0; i < text.length; i++) {
      if (/\s/.test(text[i])) continue;
      range.setStart(node, i); range.setEnd(node, i + 1);
      const r = range.getClientRects()[0];
      if (!r || !r.width) continue;
      const x = r.left - o.left, y = r.top - o.top, base = y + ascent;
      cg.fillText(text[i], x, base); mg.fillText(text[i], x, base);
      chars.push({ c: text[i], x: x - .5, y: base - size * .86, w: r.width + 1, h: size * 1.14, size, link: linkId });
      const l = lines[lines.length - 1];
      if (l && Math.abs(l.y - base) < 2) l.x1 = x + r.width; else lines.push({ y: base, x0: x, x1: x + r.width });
    }
    if (linkId >= 0) for (const l of lines) {
      const t = Math.max(1, Math.round(size / 14)), y = Math.round(l.y) + 1;
      cg.fillRect(l.x0, y, l.x1 - l.x0, t); mg.fillRect(l.x0, y, l.x1 - l.x0, t);
      links[linkId].boxes.push({ x: l.x0, y: l.y - size, w: l.x1 - l.x0, h: size * 1.3 });
    }
    mg.globalCompositeOperation = 'source-over';
  };

  const drawCanvas = el => {
    const r = el.getBoundingClientRect(), x = r.left - o.left, y = r.top - o.top;
    cg.imageSmoothingEnabled = mg.imageSmoothingEnabled = false;
    cg.drawImage(el, x, y, r.width, r.height);
    // Height from brightness, so the counter digits and the badges stand up from the plate.
    const t = document.createElement('canvas'); t.width = el.width; t.height = el.height;
    const g = t.getContext('2d'); g.drawImage(el, 0, 0);
    const d = g.getImageData(0, 0, t.width, t.height), a = d.data;
    for (let i = 0; i < a.length; i += 4) { a[i] = 110 + (a[i] * .3 + a[i + 1] * .6 + a[i + 2] * .1) * .5; a[i + 1] = a[i + 2] = 0; }
    g.putImageData(d, 0, 0);
    mg.drawImage(t, x, y, r.width, r.height);
  };

  const walk = (el, linkId) => {
    if (el.tagName === 'CANVAS') return drawCanvas(el);
    if (el.tagName === 'A') { linkId = links.length; links.push({ id: linkId, text: el.textContent, boxes: [] }); }
    drawBox(el);
    for (const n of el.childNodes) n.nodeType === 3 ? drawText(n, el, linkId) : n.nodeType === 1 && walk(n, linkId);
  };
  walk(blog, -1);

  const at = sel => { const r = blog.querySelector(sel).getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; };
  const layout = {
    head: at('#head'), turtle: at('#head h1 span:first-child'), dove: at('#head h1 span:last-child'), nav: at('#nav'), side: at('#side'), foot: at('#foot'), count: at('#count'), ring: at('#ring'),
    posts: [...blog.querySelectorAll('article')].map(a => { const r = a.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; }),
  };
  for (const l of links) {
    const x0 = Math.min(...l.boxes.map(b => b.x)), y0 = Math.min(...l.boxes.map(b => b.y));
    l.x = x0; l.y = y0; l.w = Math.max(...l.boxes.map(b => b.x + b.w)) - x0; l.h = Math.max(...l.boxes.map(b => b.y + b.h)) - y0;
  }
  return { W, H, scale, color, map, cg, mg, chars, links, layout, repaint: el => drawCanvas(el), origin: o };
}
