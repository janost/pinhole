// The icon in the tab is a picture of the web as it is right now.
const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), link = document.querySelector('link[rel=icon]');
let shown = '';
export function icon(web, spider, frame, phase) {
  if (frame % 110 || phase === shown && phase !== 'spiral' && phase !== 'spokes') return;
  shown = phase; const s = 30 / Math.max(1, web.aspect) * 1.25, X = i => 32 + web.x(i) * s, Y = i => 32 - web.y(i) * s;
  g.fillStyle = phase === 'free' || phase === 'world' || phase === 'sunrise' ? '#d98a4e' : '#0b1222'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#fff'; g.lineWidth = 1.3; g.globalAlpha = .75;
  const line = (a, b) => { g.beginPath(); g.moveTo(X(a), Y(a)); g.lineTo(X(b), Y(b)); g.stroke(); };
  web.spokes.forEach((q, i) => { if (web.live[q.springs[0]] && (i % 3 === 0 || q.corner)) line(web.hub, q.end); if (web.live[q.rim]) line(q.end, web.spokes[(i + 1) % web.N].end); });
  web.spiral.forEach(q => { if (q.l % 4 === 1 && web.live[q.on[0]]) line(q.from, q.at); });
  if (web.live[web.line[0]]) line(web.plumb[0], web.plumb.at(-1));
  g.globalAlpha = 1; g.fillStyle = '#e59a52'; g.beginPath(); g.ellipse(32 + spider.x * s, 32 - spider.y * s, 5, 6.5, 0, 0, 7); g.fill();
  link.href = c.toDataURL();
}
