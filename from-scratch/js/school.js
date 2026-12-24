// Hands bodies to the workers. Where there are cores to spare every body is learned twice, and the better pupil goes out into the world.
const crew = [], queue = [], open = new Map(); let count = 0;

export function start() { const n = (navigator.hardwareConcurrency || 2) >= 6 ? 2 : 1; for (let i = 0; i < n; i++) { const w = new Worker(new URL('./learn.js', import.meta.url), { type: 'module' }); w.idle = true; w.onmessage = e => tell(w, e.data); w.onerror = e => console.error('learning failed: ' + e.message); crew.push(w); } }

// each(generation) is called for what is tried on the way, end({ brain, mark, pace, ... }) once.
// `first` goes before everybody else.
export function enrol(plan, beat, pose, first, each, end) {
  const id = ++count, small = { x: plan.x, y: plan.y, rods: plan.rods, bends: plan.bends, nerves: plan.nerves, low: plan.low }; open.set(id, { each, end, left: crew.length, best: null });
  for (let i = 0; i < crew.length; i++) queue[first ? 'unshift' : 'push']({ id, plan: small, beat, pose, seed: 1 + Math.floor(Math.random() * 1e6), budget: 2600 }); next();
}
export const busy = () => queue.length + crew.filter(w => !w.idle).length;
function next() { for (const w of crew) if (w.idle && queue.length) { w.idle = false; w.postMessage(queue.shift()); } }
function tell(w, m) {
  const o = open.get(m.id); if (!m.done) return o?.each(m); w.idle = true; if (o) {
    if (!o.best || m.mark > o.best.mark) o.best = m; const finish = () => { if (open.delete(m.id)) o.end(o.best); };
    if (--o.left <= 0) finish(); else { for (let i = queue.length - 1; i >= 0; i--) if (queue[i].id === m.id && queue.length > 1) { queue.splice(i, 1); o.left--; } if (o.left <= 0) finish(); else setTimeout(finish, 1500); }
  }
  next();
}
