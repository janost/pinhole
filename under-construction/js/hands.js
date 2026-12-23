// Mouse, finger and pen. A moving mouse strums, a pressed one pulls. A finger strums; held still first, it pulls.
export function listen(el, on) {
  const air = { on: false, x: 0, y: 0, vx: 0, vy: 0 }, me = { air, x: 0, y: 0 };
  let last = null, held = null, wait = 0, px = 0, py = 0;
  const at = e => { const r = el.getBoundingClientRect(); px = (e.clientX - r.left) / r.width; py = (e.clientY - r.top) / r.height; me.x = px * 2 - 1; me.y = 1 - py * 2; return on.place(px, py); };
  const wake = on.first;
  const move = e => {
    if (e.isPrimary === false) return;
    const p = at(e), t = performance.now();
    if (held === 'pull') on.pull(p);
    else if (last && t - last.t < 400) {
      const dt = Math.max(8, t - last.t) / 1000, vx = (p[0] - last.p[0]) / dt, vy = (p[1] - last.p[1]) / dt; on.move(last.p, p, Math.hypot(vx, vy));
      Object.assign(air, { on: true, x: p[0], y: p[1], vx: Math.max(-6, Math.min(6, vx)), vy: Math.max(-6, Math.min(6, vy)) });
    }
    if (e.pointerType !== 'mouse' && wait && last && Math.hypot(e.clientX - last.sx, e.clientY - last.sy) > 9) { clearTimeout(wait); wait = 0; }
    last = { p, t, sx: last?.sx ?? e.clientX, sy: last?.sy ?? e.clientY };
  };
  const pull = p => { if (on.grab(p)) { held = 'pull'; el.style.cursor = 'grabbing'; } };
  el.addEventListener('pointerdown', e => {
    if (e.isPrimary === false) return; wake(); const p = at(e); try { el.setPointerCapture(e.pointerId); } catch {}
    last = { p, t: performance.now(), sx: e.clientX, sy: e.clientY };
    if (e.pointerType === 'mouse') pull(p); else { const r = .035; on.move([p[0] - r, p[1] - r], [p[0] + r, p[1] + r], 1.4); wait = setTimeout(() => { wait = 0; pull(p); }, 260); }
  });
  const up = e => { wake(); clearTimeout(wait); wait = 0; if (held) on.drop(); held = null; el.style.cursor = ''; if (e.pointerType !== 'mouse') last = null; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointermove', move); el.addEventListener('pointerleave', () => { last = null; air.on = false; });
  addEventListener('keydown', e => { wake(); if (e.key === ' ' || e.key === 'Enter') { const y = Math.random() * 1.2 - .6; on.move([-1.6, y], [1.6, -y * .5], 2); } });
  // the air calms down
  setInterval(() => { air.vx *= .6; air.vy *= .6; }, 40);
  el.addEventListener('contextmenu', e => e.preventDefault());
  return me;
}
